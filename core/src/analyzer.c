/* Streaming acoustic analysis. The whole recording is never held in memory
 * as floats: samples are decoded in chunks and every feature is computed
 * from running sums, frame-by-frame results or small stored series.
 * Definitions, units and limits of every feature: docs/FEATURES.md. */
#include "psl_internal.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>

#define CHUNK 8192
#define MAXCH 8

void psl_params_default(psl_params *p) {
  memset(p, 0, sizeof(*p));
  p->fft_size = 4096; p->window = PSL_WIN_HANN; p->overlap = 0.5;
  p->fmin = 20; p->fmax = 0; p->channel_mode = 0;
  p->seg_start = 0; p->seg_end = 0; p->viz_cols = 600;
  p->silence_db = -60; p->pitch_min = 50; p->pitch_max = 2000;
  p->cal_offset_db = 0; p->calibrated = 0; p->spec_rows = 512;
}
/* array order is part of the public interface (docs/ENGINE-API.md) */
void psl_params_from_array(psl_params *p, const double *a, int n) {
  psl_params_default(p);
  if (n > 0 && a[0] > 0) p->fft_size = (int)a[0];
  if (n > 1) p->window = (int)a[1];
  if (n > 2) p->overlap = a[2];
  if (n > 3) p->fmin = a[3];
  if (n > 4) p->fmax = a[4];
  if (n > 5) p->channel_mode = (int)a[5];
  if (n > 6) p->seg_start = a[6];
  if (n > 7) p->seg_end = a[7];
  if (n > 8 && a[8] > 0) p->viz_cols = (int)a[8];
  if (n > 9) p->silence_db = a[9];
  if (n > 10 && a[10] > 0) p->pitch_min = a[10];
  if (n > 11 && a[11] > 0) p->pitch_max = a[11];
  if (n > 12) p->cal_offset_db = a[12];
  if (n > 13) p->calibrated = (int)a[13];
  if (n > 14 && a[14] > 0) p->spec_rows = (int)a[14];
  if (n > 15) {
    int nb = (int)a[15];
    if (nb > 16) nb = 16;
    if (nb < 0) nb = 0;
    p->n_custom_bands = 0;
    for (int i = 0; i < nb && 16 + 2 * i + 1 < n; i++) {
      p->custom_bands[2 * i] = a[16 + 2 * i];
      p->custom_bands[2 * i + 1] = a[16 + 2 * i + 1];
      p->n_custom_bands++;
    }
  }
  if (!psl_is_pow2(p->fft_size) || p->fft_size < 256) p->fft_size = 4096;
  if (p->fft_size > 65536) p->fft_size = 65536;
  if (p->window < 0 || p->window > 5) p->window = PSL_WIN_HANN;
  if (!(p->overlap >= 0 && p->overlap <= 0.95)) p->overlap = 0.5;
  if (p->viz_cols < 50) p->viz_cols = 50;
  if (p->viz_cols > 4000) p->viz_cols = 4000;
  if (p->spec_rows < 32) p->spec_rows = 32;
  if (p->spec_rows > 2048) p->spec_rows = 2048;
  if (p->pitch_min < 20) p->pitch_min = 20;
  if (p->pitch_max <= p->pitch_min) p->pitch_max = p->pitch_min * 4;
}

/* ---------- growable double arrays ---------- */
typedef struct { double *v; size_t n, cap; } dvec;
static int dv_push(dvec *a, double x) {
  if (a->n == a->cap) {
    size_t nc = a->cap ? a->cap * 2 : 256;
    double *nv = (double *)realloc(a->v, nc * sizeof(double));
    if (!nv) return -1;
    a->v = nv; a->cap = nc;
  }
  a->v[a->n++] = x;
  return 0;
}
static void dv_free(dvec *a) { free(a->v); a->v = NULL; a->n = a->cap = 0; }

/* ---------- ring buffer of the analysed (channel-selected) signal ---------- */
typedef struct { float *b; size_t mask; uint64_t written; } ring_t;
static int ring_init(ring_t *r, size_t minsize) {
  size_t s = 1;
  while (s < minsize) s <<= 1;
  r->b = (float *)calloc(s, sizeof(float));
  r->mask = s - 1; r->written = 0;
  return r->b ? 0 : -1;
}
static void ring_push(ring_t *r, float x) { r->b[r->written & r->mask] = x; r->written++; }
static void ring_copy(const ring_t *r, uint64_t start, size_t n, double *out) {
  for (size_t i = 0; i < n; i++) {
    uint64_t k = start + i;
    out[i] = (k < r->written) ? r->b[k & r->mask] : 0.0;
  }
}

/* ---------- true-peak interpolator (4x, windowed sinc) ---------- */
#define TP_L 4
#define TP_T 24
static double tp_h[TP_L * TP_T];
static int tp_ready = 0;
static double bessel_i0(double x) {
  double s = 1, t = 1;
  for (int k = 1; k < 40; k++) { t *= (x / (2 * k)) * (x / (2 * k)); s += t; if (t < 1e-17 * s) break; }
  return s;
}
static void tp_design(void) {
  if (tp_ready) return;
  int N = TP_L * TP_T;
  double beta = 9.0, fc = 0.5 / TP_L; /* cutoff at the original Nyquist */
  double c = (N - 1) / 2.0;
  for (int n = 0; n < N; n++) {
    double x = n - c;
    double s = (fabs(x) < 1e-12) ? 2 * fc : sin(2 * M_PI * fc * x) / (M_PI * x);
    double r = x / c;
    double w = bessel_i0(beta * sqrt(fmax(0.0, 1 - r * r))) / bessel_i0(beta);
    tp_h[n] = TP_L * s * w;
  }
  tp_ready = 1;
}
typedef struct { double hist[TP_T]; int pos; double peak; int primed; } tp_state;
static void tp_feed(tp_state *s, double x) {
  if (!s->primed) { for (int k = 0; k < TP_T; k++) s->hist[k] = x; s->primed = 1; } /* signal assumed held before its first sample */
  s->hist[s->pos] = x;
  for (int p = 0; p < TP_L; p++) {
    double y = 0;
    for (int k = 0; k < TP_T; k++) {
      int idx = s->pos - k; if (idx < 0) idx += TP_T;
      y += tp_h[k * TP_L + p] * s->hist[idx];
    }
    if (fabs(y) > s->peak) s->peak = fabs(y);
  }
  s->pos = (s->pos + 1) % TP_T;
}

/* ---------- spectral features of one power spectrum ---------- */
typedef struct { double centroid, spread, entropy_bits, entropy_norm, flatness, rolloff85, rolloff95, slope, total; } specf;
static void spec_features(const double *P, int nb, double df, int k0, int k1, specf *o) {
  double tot = 0, m1 = 0;
  for (int k = k0; k <= k1; k++) { tot += P[k]; m1 += P[k] * k * df; }
  o->total = tot;
  if (!(tot > 0)) {
    o->centroid = o->spread = o->entropy_bits = o->entropy_norm = o->flatness = o->rolloff85 = o->rolloff95 = o->slope = NAN;
    return;
  }
  double c = m1 / tot, m2 = 0, H = 0, lg = 0;
  int cnt = 0;
  for (int k = k0; k <= k1; k++) {
    double f = k * df, p = P[k] / tot;
    m2 += (f - c) * (f - c) * P[k];
    if (p > 0) H -= p * log2(p);
    lg += log(P[k] + 1e-30);
    cnt++;
  }
  o->centroid = c;
  o->spread = sqrt(m2 / tot);
  o->entropy_bits = H;
  o->entropy_norm = cnt > 1 ? H / log2((double)cnt) : NAN;
  o->flatness = exp(lg / cnt) / (tot / cnt);
  double acc = 0; o->rolloff85 = o->rolloff95 = NAN;
  for (int k = k0; k <= k1; k++) {
    acc += P[k];
    if (isnan(o->rolloff85) && acc >= 0.85 * tot) o->rolloff85 = k * df;
    if (isnan(o->rolloff95) && acc >= 0.95 * tot) { o->rolloff95 = k * df; break; }
  }
  /* slope: least squares of level (dB) against log2(frequency), dB per octave */
  double sx = 0, sy = 0, sxx = 0, sxy = 0; int m = 0;
  for (int k = (k0 > 0 ? k0 : 1); k <= k1; k++) {
    if (!(P[k] > 0)) continue;
    double x = log2(k * df), y = 10 * log10(P[k]);
    sx += x; sy += y; sxx += x * x; sxy += x * y; m++;
  }
  o->slope = (m > 2 && (m * sxx - sx * sx) > 0) ? (m * sxy - sx * sy) / (m * sxx - sx * sx) : NAN;
  (void)nb;
}

static double band_power(const double *psd, int nb, double df, double lo, double hi);
/* ---------- analyzer state ---------- */
typedef struct {
  const psl_params *p;
  double fs;
  int ch;
  uint64_t seg_frames, done_frames;
  /* sample statistics on the analysed signal */
  double peak, minv, maxv, sum, sum2, sumabs;
  uint64_t n;
  uint64_t zc; double last_sign;
  /* per channel raw */
  double ch_peak[MAXCH], ch_sum2[MAXCH];
  uint64_t clip_samples, clip_runs; int clip_run_len[MAXCH];
  tp_state tp[MAXCH];
  /* stereo */
  double sLL, sRR, sLR, sMM, sSS;
  double blkLL, blkRR, blkLR; uint64_t blk_n;
  dvec corr_series, bal_series;
  /* K-weighting */
  psl_biquad ksh[MAXCH], khp[MAXCH];
  double kacc[MAXCH]; uint64_t kcnt; uint64_t sub_len;
  double gch[MAXCH];
  dvec sub_all, sub_ch[2];
  /* envelope 10 ms */
  uint64_t env_len, env_cnt; double env_acc;
  dvec env; /* mean square per 10 ms block */
  /* ring */
  ring_t ring, ringL, ringR;
  /* main STFT */
  int N, H; psl_fft *fft; double *win, wsum, w2sum;
  double *fr, *wr, *wi, *P, *Pacc, *Macc, *prevmag, *PL, *PR, *PLacc, *PRacc, *Sre, *Sim;
  double *wr2, *wi2;
  uint64_t next_main; uint64_t nframes;
  double Aacc, Cacc;
  dvec s_centroid, s_spread, s_flat, s_entropy, s_roll, s_flux, s_slope, s_rms, s_A, s_C;
  int have_prev;
  /* spectrogram */
  int sg_cols, sg_rows, sg_group, sg_binsper; uint64_t sg_frames_expected;
  float *sg; double *sg_acc; int sg_acc_n, sg_col;
  /* waveform viz */
  int wf_cols; uint64_t wf_bucket; float *wf_min, *wf_max; int wf_col; uint64_t wf_cnt; float wmn[2], wmx[2];
  /* pitch (YIN) */
  int W, Wh; psl_fft *pfft; double *pre, *pim, *pre2, *pim2, *pbuf, *cum;
  uint64_t next_pitch; uint64_t phop;
  dvec pitch, pitch_t, hnr; uint64_t pitch_frames, voiced;
  double *acfw; uint64_t acfw_n;
  /* onset STFT (1024, 10 ms hop) */
  int On; psl_fft *offt; double *owin, *ofr, *owr, *owi, *oP, *oprev; uint64_t next_on, ohop; int ohave;
  dvec onset;
  int cancelled;
} an_t;

static void free_an(an_t *a) {
  dv_free(&a->corr_series); dv_free(&a->bal_series); dv_free(&a->sub_all); dv_free(&a->sub_ch[0]); dv_free(&a->sub_ch[1]);
  dv_free(&a->env); dv_free(&a->s_centroid); dv_free(&a->s_spread); dv_free(&a->s_flat); dv_free(&a->s_entropy);
  dv_free(&a->s_roll); dv_free(&a->s_flux); dv_free(&a->s_slope); dv_free(&a->s_rms); dv_free(&a->s_A); dv_free(&a->s_C);
  dv_free(&a->pitch); dv_free(&a->pitch_t); dv_free(&a->hnr); dv_free(&a->onset);
  free(a->ring.b); free(a->ringL.b); free(a->ringR.b);
  psl_fft_destroy(a->fft); psl_fft_destroy(a->pfft); psl_fft_destroy(a->offt);
  free(a->win); free(a->fr); free(a->wr); free(a->wi); free(a->P); free(a->Pacc); free(a->Macc); free(a->prevmag);
  free(a->PL); free(a->PR); free(a->PLacc); free(a->PRacc); free(a->Sre); free(a->Sim); free(a->wr2); free(a->wi2);
  free(a->sg); free(a->sg_acc); free(a->wf_min); free(a->wf_max);
  free(a->pre); free(a->pim); free(a->pre2); free(a->pim2); free(a->pbuf); free(a->cum); free(a->acfw);
  free(a->owin); free(a->ofr); free(a->owr); free(a->owi); free(a->oP); free(a->oprev);
}

#define ALLOC(ptr, cnt) do { (ptr) = calloc((size_t)(cnt), sizeof(*(ptr))); if (!(ptr)) return -1; } while (0)

static int init_an(an_t *a, const psl_params *p, double fs, int ch, uint64_t seg_frames) {
  memset(a, 0, sizeof(*a));
  a->p = p; a->fs = fs; a->ch = ch > MAXCH ? MAXCH : ch; a->seg_frames = seg_frames;
  a->minv = INFINITY; a->maxv = -INFINITY; a->last_sign = 0;
  tp_design();
  for (int c = 0; c < a->ch; c++) {
    psl_kweight_design(fs, &a->ksh[c], &a->khp[c]);
    a->gch[c] = 1.0;
  }
  if (a->ch == 6) { a->gch[3] = 0.0; a->gch[4] = 1.41; a->gch[5] = 1.41; }
  a->sub_len = (uint64_t)floor(fs * 0.1 + 0.5);
  a->env_len = (uint64_t)floor(fs * 0.01 + 0.5);
  if (a->env_len < 1) a->env_len = 1;
  /* main STFT */
  a->N = p->fft_size;
  a->H = (int)floor(a->N * (1.0 - p->overlap) + 0.5);
  if (a->H < 1) a->H = 1;
  a->fft = psl_fft_create(a->N);
  if (!a->fft) return -1;
  int nb = a->N / 2 + 1;
  ALLOC(a->win, a->N); ALLOC(a->fr, a->N); ALLOC(a->wr, a->N); ALLOC(a->wi, a->N); ALLOC(a->wr2, a->N); ALLOC(a->wi2, a->N);
  ALLOC(a->P, nb); ALLOC(a->Pacc, nb); ALLOC(a->Macc, nb); ALLOC(a->prevmag, nb);
  if (a->ch >= 2) { ALLOC(a->PL, nb); ALLOC(a->PR, nb); ALLOC(a->PLacc, nb); ALLOC(a->PRacc, nb); ALLOC(a->Sre, nb); ALLOC(a->Sim, nb); }
  psl_window_make(p->window, a->N, a->win);
  for (int i = 0; i < a->N; i++) { a->wsum += a->win[i]; a->w2sum += a->win[i] * a->win[i]; }
  /* pitch */
  int need = (int)ceil(2.0 * fs / p->pitch_min) + 2;
  a->W = 256; while (a->W < need) a->W <<= 1;
  if (a->W > 16384) a->W = 16384;
  a->Wh = a->W / 2;
  a->pfft = psl_fft_create(2 * a->W);
  if (!a->pfft) return -1;
  ALLOC(a->pre, 2 * a->W); ALLOC(a->pim, 2 * a->W); ALLOC(a->pre2, 2 * a->W); ALLOC(a->pim2, 2 * a->W);
  ALLOC(a->pbuf, a->W); ALLOC(a->cum, a->W + 1); ALLOC(a->acfw, a->Wh);
  a->phop = (uint64_t)floor(fs * 0.01 + 0.5);
  /* onset STFT */
  a->On = 1024; while (a->On < (int)(fs * 0.023)) a->On <<= 1;
  a->offt = psl_fft_create(a->On);
  if (!a->offt) return -1;
  ALLOC(a->owin, a->On); ALLOC(a->ofr, a->On); ALLOC(a->owr, a->On); ALLOC(a->owi, a->On); ALLOC(a->oP, a->On / 2 + 1); ALLOC(a->oprev, a->On / 2 + 1);
  psl_window_make(PSL_WIN_HANN, a->On, a->owin);
  a->ohop = a->phop;
  /* rings */
  size_t maxlen = (size_t)a->N;
  if ((size_t)a->W > maxlen) maxlen = (size_t)a->W;
  if ((size_t)a->On > maxlen) maxlen = (size_t)a->On;
  if (ring_init(&a->ring, 2 * (maxlen + CHUNK))) return -1;
  if (a->ch >= 2) { if (ring_init(&a->ringL, 2 * (maxlen + CHUNK)) || ring_init(&a->ringR, 2 * (maxlen + CHUNK))) return -1; }
  /* spectrogram layout */
  uint64_t F = seg_frames >= (uint64_t)a->N ? (seg_frames - (uint64_t)a->N) / (uint64_t)a->H + 1 : 1;
  a->sg_frames_expected = F;
  a->sg_group = (int)((F + (uint64_t)p->viz_cols - 1) / (uint64_t)p->viz_cols);
  if (a->sg_group < 1) a->sg_group = 1;
  a->sg_cols = (int)((F + (uint64_t)a->sg_group - 1) / (uint64_t)a->sg_group);
  a->sg_rows = p->spec_rows < nb ? p->spec_rows : nb;
  a->sg_binsper = (nb + a->sg_rows - 1) / a->sg_rows;
  a->sg_rows = (nb + a->sg_binsper - 1) / a->sg_binsper;
  ALLOC(a->sg, (size_t)a->sg_cols * a->sg_rows); ALLOC(a->sg_acc, a->sg_rows);
  /* waveform */
  a->wf_cols = p->viz_cols;
  a->wf_bucket = (seg_frames + (uint64_t)a->wf_cols - 1) / (uint64_t)a->wf_cols;
  if (a->wf_bucket < 1) a->wf_bucket = 1;
  int wch = a->ch >= 2 ? 2 : 1;
  ALLOC(a->wf_min, (size_t)a->wf_cols * wch); ALLOC(a->wf_max, (size_t)a->wf_cols * wch);
  for (int i = 0; i < 2; i++) { a->wmn[i] = INFINITY; a->wmx[i] = -INFINITY; }
  return 0;
}

static void process_main_frame(an_t *a) {
  const psl_params *p = a->p;
  int N = a->N, nb = N / 2 + 1;
  double df = a->fs / N;
  ring_copy(&a->ring, a->next_main, (size_t)N, a->fr);
  double fsum2 = 0;
  for (int i = 0; i < N; i++) { fsum2 += a->fr[i] * a->fr[i]; a->fr[i] *= a->win[i]; }
  psl_fft_power(a->fft, a->fr, a->P, a->wr, a->wi);
  /* frame mean square estimates from the spectrum (Parseval, window-corrected) */
  double ms = 0, msA = 0, msC = 0;
  for (int k = 0; k < nb; k++) {
    double m = (k == 0 || k == nb - 1) ? 1.0 : 2.0;
    double f = k * df;
    ms += m * a->P[k];
    msA += m * a->P[k] * psl_a_weight_gain2(f);
    msC += m * a->P[k] * psl_c_weight_gain2(f);
  }
  double norm = 1.0 / ((double)N * a->w2sum);
  msA *= norm; msC *= norm;
  a->Aacc += msA; a->Cacc += msC;
  dv_push(&a->s_A, msA); dv_push(&a->s_C, msC);
  dv_push(&a->s_rms, fsum2 / N);
  for (int k = 0; k < nb; k++) { a->Pacc[k] += a->P[k]; a->Macc[k] += sqrt(a->P[k]); }
  /* frame features */
  double fmax = (p->fmax > 0 && p->fmax < a->fs / 2) ? p->fmax : a->fs / 2;
  int k0 = (int)ceil(p->fmin / df), k1 = (int)floor(fmax / df);
  if (k0 < 0) k0 = 0;
  if (k1 > nb - 1) k1 = nb - 1;
  if (k1 < k0) k1 = k0;
  specf sf;
  spec_features(a->P, nb, df, k0, k1, &sf);
  dv_push(&a->s_centroid, sf.centroid); dv_push(&a->s_spread, sf.spread); dv_push(&a->s_flat, sf.flatness);
  dv_push(&a->s_entropy, sf.entropy_norm); dv_push(&a->s_roll, sf.rolloff85); dv_push(&a->s_slope, sf.slope);
  /* flux on L2-normalised magnitude spectra */
  double nrm = 0;
  for (int k = k0; k <= k1; k++) nrm += a->P[k];
  nrm = sqrt(nrm);
  double flux = NAN;
  if (nrm > 0) {
    double s = 0;
    for (int k = k0; k <= k1; k++) {
      double m = sqrt(a->P[k]) / nrm;
      if (a->have_prev) { double d = m - a->prevmag[k]; s += d * d; }
      a->prevmag[k] = m;
    }
    if (a->have_prev) flux = sqrt(s);
    a->have_prev = 1;
  } else a->have_prev = 0;
  dv_push(&a->s_flux, flux);
  /* spectrogram column accumulation (amplitude-normalised power) */
  double an = 4.0 / (a->wsum * a->wsum);
  for (int r = 0; r < a->sg_rows; r++) {
    double s = 0; int c = 0;
    for (int k = r * a->sg_binsper; k < (r + 1) * a->sg_binsper && k < nb; k++) { s += a->P[k]; c++; }
    a->sg_acc[r] += c ? s / c * an : 0;
  }
  a->sg_acc_n++;
  if (a->sg_acc_n >= a->sg_group) {
    if (a->sg_col < a->sg_cols)
      for (int r = 0; r < a->sg_rows; r++) a->sg[(size_t)a->sg_col * a->sg_rows + r] = (float)(a->sg_acc[r] / a->sg_acc_n);
    a->sg_col++; a->sg_acc_n = 0;
    memset(a->sg_acc, 0, sizeof(double) * (size_t)a->sg_rows);
  }
  /* stereo cross spectrum */
  if (a->ch >= 2) {
    ring_copy(&a->ringL, a->next_main, (size_t)N, a->wr);
    ring_copy(&a->ringR, a->next_main, (size_t)N, a->wr2);
    for (int i = 0; i < N; i++) { a->wr[i] *= a->win[i]; a->wr2[i] *= a->win[i]; a->wi[i] = 0; a->wi2[i] = 0; }
    psl_fft_complex(a->fft, a->wr, a->wi);
    psl_fft_complex(a->fft, a->wr2, a->wi2);
    for (int k = 0; k < nb; k++) {
      a->PLacc[k] += a->wr[k] * a->wr[k] + a->wi[k] * a->wi[k];
      a->PRacc[k] += a->wr2[k] * a->wr2[k] + a->wi2[k] * a->wi2[k];
      /* L * conj(R) */
      a->Sre[k] += a->wr[k] * a->wr2[k] + a->wi[k] * a->wi2[k];
      a->Sim[k] += a->wi[k] * a->wr2[k] - a->wr[k] * a->wi2[k];
    }
  }
  a->nframes++;
  a->next_main += (uint64_t)a->H;
}

static void process_pitch_frame(an_t *a) {
  int W = a->W, Wh = a->Wh, M = 2 * W;
  ring_copy(&a->ring, a->next_pitch, (size_t)W, a->pbuf);
  double t = ((double)a->next_pitch + W / 2.0) / a->fs;
  a->pitch_frames++;
  /* r(tau) = sum_{j<Wh} x_j x_{j+tau} via FFT cross-correlation */
  for (int i = 0; i < M; i++) { a->pre[i] = (i < Wh) ? a->pbuf[i] : 0; a->pim[i] = 0; a->pre2[i] = (i < W) ? a->pbuf[i] : 0; a->pim2[i] = 0; }
  psl_fft_complex(a->pfft, a->pre, a->pim);
  psl_fft_complex(a->pfft, a->pre2, a->pim2);
  for (int i = 0; i < M; i++) {
    double re = a->pre[i] * a->pre2[i] + a->pim[i] * a->pim2[i];
    double im = a->pre[i] * a->pim2[i] - a->pim[i] * a->pre2[i];
    a->pre[i] = re; a->pim[i] = -im; /* conj for inverse via forward FFT */
  }
  psl_fft_complex(a->pfft, a->pre, a->pim);
  /* r[tau] = pre[tau]/M (real part, conj again ignored for real) */
  a->cum[0] = 0;
  for (int i = 0; i < W; i++) a->cum[i + 1] = a->cum[i] + a->pbuf[i] * a->pbuf[i];
  double e0 = a->cum[Wh];
  double frame_ms = a->cum[W] / W;
  int tmin = (int)floor(a->fs / a->p->pitch_max), tmax = (int)ceil(a->fs / a->p->pitch_min);
  if (tmin < 2) tmin = 2;
  if (tmax > Wh - 1) tmax = Wh - 1;
  /* average normalised waveform autocorrelation for the ACF plot */
  if (e0 > 0 && psl_db10(frame_ms) > a->p->silence_db) {
    for (int tau = 0; tau < Wh; tau++) a->acfw[tau] += (a->pre[tau] / M) / e0;
    a->acfw_n++;
  }
  double f0 = NAN, hnr = NAN;
  if (e0 > 0 && psl_db10(frame_ms) > a->p->silence_db && tmax > tmin + 2) {
    /* difference function and cumulative mean normalised difference */
    double run = 0, best = 1e9; int bt = -1;
    double prev = 1.0;
    double *dn = a->pre2; /* reuse as scratch, length >= tmax+2 */
    dn[0] = 1.0;
    for (int tau = 1; tau <= tmax + 1; tau++) {
      double et = a->cum[tau + Wh] - a->cum[tau];
      double d = e0 + et - 2.0 * (a->pre[tau] / M);
      if (d < 0) d = 0;
      run += d;
      dn[tau] = run > 0 ? d * tau / run : 1.0;
    }
    (void)prev;
    for (int tau = tmin; tau <= tmax; tau++) {
      if (dn[tau] < 0.15) {
        while (tau + 1 <= tmax && dn[tau + 1] < dn[tau]) tau++;
        bt = tau; break;
      }
      if (dn[tau] < best) best = dn[tau];
    }
    if (bt > 0) {
      double a0 = dn[bt - 1], b0 = dn[bt], c0 = dn[bt + 1];
      double den = a0 - 2 * b0 + c0, sh = 0;
      if (fabs(den) > 1e-12) sh = 0.5 * (a0 - c0) / den;
      if (sh > 1) sh = 1;
      if (sh < -1) sh = -1;
      double T = bt + sh;
      f0 = a->fs / T;
      double rr[3];
      for (int q = -1; q <= 1; q++) {
        int tq = bt + q;
        double etq = a->cum[tq + Wh] - a->cum[tq];
        rr[q + 1] = (e0 > 0 && etq > 0) ? (a->pre[tq] / M) / sqrt(e0 * etq) : 0;
      }
      double rden = rr[0] - 2 * rr[1] + rr[2], rn = rr[1];
      if (fabs(rden) > 1e-12) { double sh2 = 0.5 * (rr[0] - rr[2]) / rden; if (fabs(sh2) <= 1) rn = rr[1] - 0.25 * (rr[0] - rr[2]) * sh2; }
      if (rn > 0.999999) rn = 0.999999;
      if (rn > 1e-6) hnr = 10 * log10(rn / (1 - rn));
      a->voiced++;
      dv_push(&a->hnr, hnr);
    }
  }
  dv_push(&a->pitch, f0);
  dv_push(&a->pitch_t, t);
  a->next_pitch += a->phop;
}

static void process_onset_frame(an_t *a) {
  int N = a->On, nb = N / 2 + 1;
  ring_copy(&a->ring, a->next_on, (size_t)N, a->ofr);
  for (int i = 0; i < N; i++) a->ofr[i] *= a->owin[i];
  psl_fft_power(a->offt, a->ofr, a->oP, a->owr, a->owi);
  double s = 0;
  for (int k = 1; k < nb; k++) {
    double L = log1p(1000.0 * sqrt(a->oP[k]) * 2.0 / (N / 2.0));
    if (a->ohave) { double d = L - a->oprev[k]; if (d > 0) s += d; }
    a->oprev[k] = L;
  }
  dv_push(&a->onset, a->ohave ? s / (nb - 1) : 0.0);
  a->ohave = 1;
  a->next_on += a->ohop;
}

static void feed(an_t *a, const float *x, size_t nf) {
  int ch = a->ch, mode = a->p->channel_mode;
  int wch = ch >= 2 ? 2 : 1;
  for (size_t f = 0; f < nf; f++) {
    const float *fr = x + f * (size_t)ch;
    double s;
    if (mode == 1 || ch == 1) s = fr[0];
    else if (mode == 2 && ch >= 2) s = fr[1];
    else { s = 0; for (int c = 0; c < ch; c++) s += fr[c]; s /= ch; }
    /* sample stats */
    double as = fabs(s);
    if (as > a->peak) a->peak = as;
    if (s < a->minv) a->minv = s;
    if (s > a->maxv) a->maxv = s;
    a->sum += s; a->sum2 += s * s; a->sumabs += as; a->n++;
    double sg = (s > 0) - (s < 0);
    if (sg != 0) { if (a->last_sign != 0 && sg != a->last_sign) a->zc++; a->last_sign = sg; }
    /* per channel raw: peaks, clipping, true peak, K-weighting */
    for (int c = 0; c < ch; c++) {
      double v = fr[c], av = fabs(v);
      if (av > a->ch_peak[c]) a->ch_peak[c] = av;
      a->ch_sum2[c] += v * v;
      if (av >= 0.9999) { a->clip_samples++; a->clip_run_len[c]++; if (a->clip_run_len[c] == 3) a->clip_runs++; }
      else a->clip_run_len[c] = 0;
      tp_feed(&a->tp[c], v);
      double y = psl_biquad_run(&a->khp[c], psl_biquad_run(&a->ksh[c], v));
      a->kacc[c] += y * y;
    }
    a->kcnt++;
    if (a->kcnt == a->sub_len) {
      double z = 0;
      for (int c = 0; c < ch; c++) z += a->gch[c] * a->kacc[c] / (double)a->sub_len;
      dv_push(&a->sub_all, z);
      if (ch >= 2) { dv_push(&a->sub_ch[0], a->kacc[0] / (double)a->sub_len); dv_push(&a->sub_ch[1], a->kacc[1] / (double)a->sub_len); }
      memset(a->kacc, 0, sizeof a->kacc);
      a->kcnt = 0;
    }
    /* stereo correlations on the first two channels */
    if (ch >= 2) {
      double L = fr[0], R = fr[1], M = 0.5 * (L + R), S = 0.5 * (L - R);
      a->sLL += L * L; a->sRR += R * R; a->sLR += L * R; a->sMM += M * M; a->sSS += S * S;
      a->blkLL += L * L; a->blkRR += R * R; a->blkLR += L * R; a->blk_n++;
      if (a->blk_n == a->sub_len) {
        double den = sqrt(a->blkLL * a->blkRR);
        dv_push(&a->corr_series, den > 0 ? a->blkLR / den : NAN);
        dv_push(&a->bal_series, (a->blkLL > 0 && a->blkRR > 0) ? 10 * log10(a->blkLL / a->blkRR) : NAN);
        a->blkLL = a->blkRR = a->blkLR = 0; a->blk_n = 0;
      }
      ring_push(&a->ringL, (float)L); ring_push(&a->ringR, (float)R);
    }
    /* envelope */
    a->env_acc += s * s; a->env_cnt++;
    if (a->env_cnt == a->env_len) { dv_push(&a->env, a->env_acc / a->env_len); a->env_acc = 0; a->env_cnt = 0; }
    /* waveform buckets (first two channels, or the single channel) */
    for (int c = 0; c < wch; c++) {
      float v = fr[c];
      if (v < a->wmn[c]) a->wmn[c] = v;
      if (v > a->wmx[c]) a->wmx[c] = v;
    }
    a->wf_cnt++;
    if (a->wf_cnt == a->wf_bucket) {
      if (a->wf_col < a->wf_cols)
        for (int c = 0; c < wch; c++) { a->wf_min[(size_t)c * a->wf_cols + a->wf_col] = a->wmn[c]; a->wf_max[(size_t)c * a->wf_cols + a->wf_col] = a->wmx[c]; }
      a->wf_col++; a->wf_cnt = 0;
      for (int c = 0; c < 2; c++) { a->wmn[c] = INFINITY; a->wmx[c] = -INFINITY; }
    }
    ring_push(&a->ring, (float)s);
    /* frame-based analyses whenever a complete frame is available */
    uint64_t w = a->ring.written;
    while (a->next_main + (uint64_t)a->N <= w) process_main_frame(a);
    while (a->next_pitch + (uint64_t)a->W <= w) process_pitch_frame(a);
    while (a->next_on + (uint64_t)a->On <= w) process_onset_frame(a);
  }
}

/* zero-padded final frames so short segments still produce one spectrum */
static void flush(an_t *a) {
  if (a->wf_cnt > 0 && a->wf_col < a->wf_cols) {
    int wch = a->ch >= 2 ? 2 : 1;
    for (int c = 0; c < wch; c++) { a->wf_min[(size_t)c * a->wf_cols + a->wf_col] = a->wmn[c]; a->wf_max[(size_t)c * a->wf_cols + a->wf_col] = a->wmx[c]; }
    a->wf_col++;
  }
  if (a->nframes == 0 && a->n > 0) process_main_frame(a); /* ring_copy pads with zeros */
  if (a->sg_acc_n > 0 && a->sg_col < a->sg_cols) {
    for (int r = 0; r < a->sg_rows; r++) a->sg[(size_t)a->sg_col * a->sg_rows + r] = (float)(a->sg_acc[r] / a->sg_acc_n);
    a->sg_col++;
  }
  if (a->env_cnt > a->env_len / 2) dv_push(&a->env, a->env_acc / a->env_cnt);
}

/* ---------- loudness from 100 ms sub-blocks ---------- */
static double lk(double z) { return z > 0 ? -0.691 + 10 * log10(z) : -INFINITY; }
static double integrated_loudness(const dvec *sub, dvec *mom_out) {
  size_t nb = sub->n >= 4 ? sub->n - 3 : 0;
  if (nb == 0) return NAN;
  double *z = (double *)malloc(nb * sizeof(double));
  if (!z) return NAN;
  for (size_t j = 0; j < nb; j++) {
    z[j] = (sub->v[j] + sub->v[j + 1] + sub->v[j + 2] + sub->v[j + 3]) / 4.0;
    if (mom_out) dv_push(mom_out, lk(z[j]));
  }
  double s = 0; size_t c = 0;
  for (size_t j = 0; j < nb; j++) if (lk(z[j]) > -70) { s += z[j]; c++; }
  double out = NAN;
  if (c > 0) {
    double gr = lk(s / c) - 10.0;
    double s2 = 0; size_t c2 = 0;
    for (size_t j = 0; j < nb; j++) { double l = lk(z[j]); if (l > -70 && l > gr) { s2 += z[j]; c2++; } }
    out = c2 ? lk(s2 / c2) : NAN;
  } else out = -INFINITY;
  free(z);
  return out;
}
static void short_term(const dvec *sub, dvec *st) {
  if (sub->n < 30) return;
  double acc = 0;
  for (size_t j = 0; j < 30; j++) acc += sub->v[j];
  dv_push(st, lk(acc / 30));
  for (size_t j = 30; j < sub->n; j++) { acc += sub->v[j] - sub->v[j - 30]; if (acc < 0) acc = 0; dv_push(st, lk(acc / 30)); }
}
static double loudness_range(const dvec *st) {
  if (st->n < 2) return NAN;
  double s = 0; size_t c = 0;
  for (size_t i = 0; i < st->n; i++) if (st->v[i] > -70) { s += pow(10, (st->v[i] + 0.691) / 10); c++; }
  if (!c) return NAN;
  double gr = lk(s / c) - 20.0;
  double *v = (double *)malloc(st->n * sizeof(double));
  if (!v) return NAN;
  size_t m = 0;
  for (size_t i = 0; i < st->n; i++) if (st->v[i] > -70 && st->v[i] > gr) v[m++] = st->v[i];
  double r = NAN;
  if (m >= 2) {
    qsort(v, m, sizeof(double), psl_cmp_double);
    r = psl_percentile_sorted(v, m, 95) - psl_percentile_sorted(v, m, 10);
  }
  free(v);
  return r;
}

/* ---------- helpers for output ---------- */
static double vec_mean(const dvec *a) { double s = 0; size_t c = 0; for (size_t i = 0; i < a->n; i++) if (isfinite(a->v[i])) { s += a->v[i]; c++; } return c ? s / c : NAN; }
static double vec_std(const dvec *a) {
  double m = vec_mean(a), s = 0; size_t c = 0;
  for (size_t i = 0; i < a->n; i++) if (isfinite(a->v[i])) { s += (a->v[i] - m) * (a->v[i] - m); c++; }
  return c > 1 ? sqrt(s / (c - 1)) : NAN;
}
/* decimate a series to at most maxn points by averaging groups (optionally in the power domain) */
static void write_series(jw_t *w, const char *key, const dvec *a, double dt, double t0, size_t maxn, int decimals, int to_db, int power_avg) {
  jw_key(w, key); jw_obj(w);
  size_t g = a->n > maxn ? (a->n + maxn - 1) / maxn : 1;
  jw_knf(w, "dt", dt * g, 6);
  jw_knf(w, "t0", t0 + (g > 1 ? dt * (g - 1) / 2.0 : 0), 6);
  jw_key(w, "v"); jw_arr(w);
  for (size_t i = 0; i < a->n; i += g) {
    double s = 0; size_t c = 0;
    for (size_t j = i; j < i + g && j < a->n; j++) {
      double v = a->v[j];
      if (!isfinite(v) && !(power_avg && v == 0)) continue;
      s += power_avg ? v : v; c++;
    }
    double v = c ? s / c : NAN;
    if (to_db) v = v > 0 ? 10 * log10(v) : NAN;
    jw_numf(w, v, decimals);
  }
  jw_end_arr(w); jw_end_obj(w);
}

static double interp_peak(const double *db, int k, int n, double *amp) {
  if (k <= 0 || k >= n - 1) { *amp = db[k]; return k; }
  double a = db[k - 1], b = db[k], c = db[k + 1];
  double den = a - 2 * b + c;
  double sh = fabs(den) > 1e-12 ? 0.5 * (a - c) / den : 0;
  if (sh > 0.5) sh = 0.5;
  if (sh < -0.5) sh = -0.5;
  *amp = b - 0.25 * (a - c) * sh;
  return k + sh;
}

/* band power from the one-sided PSD with partial-bin weighting */
static double band_power(const double *psd, int nb, double df, double lo, double hi) {
  double s = 0;
  for (int k = 0; k < nb; k++) {
    double fl = (k - 0.5) * df, fh = (k + 0.5) * df;
    if (fl < 0) fl = 0;
    double ov = fmin(fh, hi) - fmax(fl, lo);
    if (ov > 0) s += psd[k] * ov;
  }
  return s;
}
static void write_band(jw_t *w, const char *name, double lo, double hi, const double *psd, int nb, double df, double fs, double total, const psl_params *p) {
  jw_obj(w);
  jw_ks(w, "name", name);
  jw_knf(w, "lo", lo, 2); jw_knf(w, "hi", hi, 2);
  double ny = fs / 2;
  if (lo >= ny) { jw_knull(w, "dbfs"); jw_knull(w, "share_pct"); jw_ks(w, "s", "na"); jw_ks(w, "why", "band lies above the Nyquist frequency of this recording"); jw_end_obj(w); return; }
  double h2 = fmin(hi, ny);
  double pw = band_power(psd, nb, df, lo, h2);
  jw_knf(w, "dbfs", pw > 0 ? 10 * log10(pw) : -INFINITY, 2);
  jw_knf(w, "share_pct", total > 0 ? 100 * pw / total : NAN, 3);
  if (p->calibrated) jw_knf(w, "db_spl", pw > 0 ? 10 * log10(pw) + p->cal_offset_db : NAN, 2);
  const char *st = "ok", *why = NULL;
  if (hi > ny) { st = "partial"; why = "band extends above the Nyquist frequency; only the part below it is counted"; }
  if ((h2 - lo) < 2 * df) { st = "unreliable"; why = "band is narrower than two FFT bins; use a larger FFT size"; }
  jw_ks(w, "s", st);
  if (why) jw_ks(w, "why", why);
  jw_end_obj(w);
}

static void percentile_db_env(const dvec *env, double floor_db, double *p10, double *p95, double *cv, double *sd_db, size_t *n_used) {
  double *v = (double *)malloc((env->n + 1) * sizeof(double));
  double *lin = (double *)malloc((env->n + 1) * sizeof(double));
  size_t m = 0;
  if (!v || !lin) { free(v); free(lin); *p10 = *p95 = *cv = *sd_db = NAN; *n_used = 0; return; }
  for (size_t i = 0; i < env->n; i++) {
    double d = env->v[i] > 0 ? 10 * log10(env->v[i]) : -INFINITY;
    if (d > floor_db) { v[m] = d; lin[m] = sqrt(env->v[i]); m++; }
  }
  *n_used = m;
  if (m < 2) { *p10 = *p95 = *cv = *sd_db = NAN; free(v); free(lin); return; }
  double mu = 0, s = 0, md = 0, sd = 0;
  for (size_t i = 0; i < m; i++) { mu += lin[i]; md += v[i]; }
  mu /= m; md /= m;
  for (size_t i = 0; i < m; i++) { s += (lin[i] - mu) * (lin[i] - mu); sd += (v[i] - md) * (v[i] - md); }
  *cv = sqrt(s / (m - 1)) / mu;
  *sd_db = sqrt(sd / (m - 1));
  qsort(v, m, sizeof(double), psl_cmp_double);
  *p10 = psl_percentile_sorted(v, m, 10);
  *p95 = psl_percentile_sorted(v, m, 95);
  free(v); free(lin);
}

static const char *channel_label(int mode, int ch) {
  if (ch == 1) return "mono (single channel)";
  if (mode == 1) return "left (channel 1)";
  if (mode == 2) return "right (channel 2)";
  return "mono mix (mean of all channels)";
}

/* ---------- main entry ---------- */
char *psl_analyze(psl_decoder *d, const psl_params *p, psl_progress_fn prog, void *user, volatile int *cancel) {
  const psl_audio_info *I = psl_decoder_info(d);
  double fs = I->sample_rate;
  int ch = I->channels;
  uint64_t total = I->total_frames;
  uint64_t s0 = (uint64_t)floor(fmax(0, p->seg_start) * fs + 0.5);
  uint64_t s1 = p->seg_end > 0 ? (uint64_t)floor(p->seg_end * fs + 0.5) : total;
  if (s1 > total) s1 = total;
  if (s0 >= s1) s0 = 0, s1 = total;
  uint64_t segn = s1 - s0;
  an_t A;
  if (init_an(&A, p, fs, ch, segn)) { free_an(&A); return strdup("{\"ok\":false,\"error\":\"out of memory while setting up the analysis; try a smaller FFT size or a shorter segment\"}"); }
  float *buf = (float *)malloc(sizeof(float) * CHUNK * (size_t)ch);
  if (!buf) { free_an(&A); return strdup("{\"ok\":false,\"error\":\"out of memory\"}"); }
  psl_decoder_seek(d, s0);
  uint64_t left = segn, lastp = 0;
  while (left > 0) {
    size_t want = left < CHUNK ? (size_t)left : CHUNK;
    size_t got = psl_decoder_read(d, buf, want);
    if (got == 0) break;
    if (ch > MAXCH) { /* keep the first MAXCH channels only */
      for (size_t f = 0; f < got; f++) for (int c = 0; c < MAXCH; c++) buf[f * MAXCH + c] = buf[f * (size_t)ch + c];
    }
    feed(&A, buf, got);
    left -= got;
    A.done_frames += got;
    if (cancel && *cancel) { A.cancelled = 1; break; }
    if (prog && (A.done_frames - lastp) * 100 >= segn) { lastp = A.done_frames; prog((double)A.done_frames / segn, user); }
  }
  free(buf);
  if (A.cancelled) { free_an(&A); return strdup("{\"ok\":false,\"cancelled\":true,\"error\":\"analysis cancelled\"}"); }
  flush(&A);
  if (prog) prog(1.0, user);

  int N = A.N, nb = N / 2 + 1;
  double df = fs / N, dur = (double)A.n / fs;
  double fhi = (p->fmax > 0 && p->fmax < fs / 2) ? p->fmax : fs / 2;
  int k0 = (int)ceil(p->fmin / df), k1 = (int)floor(fhi / df);
  if (k0 < 0) k0 = 0;
  if (k1 > nb - 1) k1 = nb - 1;
  if (k1 < k0) k1 = k0;
  /* Welch PSD (one-sided density, V^2/Hz with V = full scale) */
  double *psd = (double *)calloc((size_t)nb, sizeof(double));
  double *psd_db = (double *)calloc((size_t)nb, sizeof(double));
  double *mag_db = (double *)calloc((size_t)nb, sizeof(double));
  if (!psd || !psd_db || !mag_db) { free(psd); free(psd_db); free(mag_db); free_an(&A); return strdup("{\"ok\":false,\"error\":\"out of memory\"}"); }
  double scale = 1.0 / (fs * A.w2sum * (double)A.nframes);
  double total_pow = 0;
  for (int k = 0; k < nb; k++) {
    double m = (k == 0 || k == nb - 1) ? 1.0 : 2.0;
    psd[k] = A.Pacc[k] * scale * m;
    psd_db[k] = psd[k] > 0 ? 10 * log10(psd[k]) : -300;
    double amp = A.Macc[k] / A.nframes * m / A.wsum; /* peak amplitude of a sinusoid at bin k */
    mag_db[k] = amp > 0 ? 20 * log10(amp) : -300;
    total_pow += psd[k] * df;
  }
  specf G;
  spec_features(psd, nb, df, k0, k1, &G);
  /* dominant frequency and peaks */
  int kd = k0;
  for (int k = k0; k <= k1; k++) if (psd[k] > psd[kd]) kd = k;
  double dom_amp, dom_bin = interp_peak(psd_db, kd, nb, &dom_amp);
  double dom_f = (G.total > 0) ? dom_bin * df : NAN;

  jw_t w; jw_init(&w);
  jw_obj(&w);
  jw_kb(&w, "ok", 1);
  jw_key(&w, "engine"); jw_obj(&w);
  jw_ks(&w, "app_version", PSL_APP_VERSION); jw_ks(&w, "algorithm_version", PSL_ALGO_VERSION);
#ifdef __wasm__
  jw_ks(&w, "build", "wasm32");
#elif defined(__ANDROID__)
  jw_ks(&w, "build", "android-ndk");
#else
  jw_ks(&w, "build", "native");
#endif
  jw_end_obj(&w);
  jw_key(&w, "source"); jw_obj(&w);
  jw_ks(&w, "format", I->format); jw_ks(&w, "codec", I->codec); jw_ki(&w, "sample_rate", I->sample_rate);
  jw_ki(&w, "channels", I->channels); jw_ki(&w, "bits_per_sample", I->bits_per_sample); jw_kb(&w, "float", I->is_float);
  jw_ki(&w, "total_frames", (long long)I->total_frames); jw_knf(&w, "duration_s", I->duration_s, 6);
  jw_knf(&w, "bitrate_kbps", I->bitrate_kbps, 2); jw_ki(&w, "file_bytes", (long long)I->file_bytes);
  jw_ks(&w, "sha256", I->sha256);
  jw_end_obj(&w);
  jw_key(&w, "settings"); jw_obj(&w);
  jw_ki(&w, "fft_size", N); jw_ks(&w, "window", psl_window_name(p->window)); jw_knf(&w, "overlap", p->overlap, 4);
  jw_ki(&w, "hop", A.H); jw_knf(&w, "freq_resolution_hz", df, 6);
  jw_knf(&w, "fmin", p->fmin, 3); jw_knf(&w, "fmax", fhi, 3);
  jw_ki(&w, "channel_mode", p->channel_mode); jw_ks(&w, "channel_used", channel_label(p->channel_mode, ch));
  jw_ks(&w, "loudness_channels", "all channels, ITU-R BS.1770 weighting");
  jw_knf(&w, "silence_db", p->silence_db, 2); jw_knf(&w, "pitch_min", p->pitch_min, 2); jw_knf(&w, "pitch_max", p->pitch_max, 2);
  jw_ki(&w, "pitch_frame", A.W); jw_knf(&w, "pitch_hop_s", (double)A.phop / fs, 6); jw_ki(&w, "onset_fft", A.On);
  jw_kb(&w, "calibrated", p->calibrated); jw_knf(&w, "cal_offset_db", p->calibrated ? p->cal_offset_db : NAN, 3);
  jw_ks(&w, "preprocessing", "none (no resampling, normalisation, filtering or detrending)");
  jw_end_obj(&w);
  jw_key(&w, "segment"); jw_obj(&w);
  jw_knf(&w, "start_s", (double)s0 / fs, 6); jw_knf(&w, "end_s", (double)(s0 + A.n) / fs, 6);
  jw_ki(&w, "start_frame", (long long)s0); jw_ki(&w, "frames", (long long)A.n); jw_knf(&w, "duration_s", dur, 6);
  jw_ki(&w, "stft_frames", (long long)A.nframes);
  jw_end_obj(&w);

  int silent = !(A.sum2 > 0);
  const char *silwhy = "the signal is digital silence";
  jw_key(&w, "features"); jw_obj(&w);
  /* ---- levels ---- */
  jw_key(&w, "levels"); jw_obj(&w);
  double rms = A.n ? sqrt(A.sum2 / A.n) : NAN;
  jw_feature(&w, "peak", A.peak, "FS", "ok", NULL, 6);
  jw_feature(&w, "peak_dbfs", psl_db20(A.peak), "dBFS", silent ? "na" : "ok", silent ? silwhy : NULL, 3);
  double tp = 0;
  for (int c = 0; c < A.ch; c++) if (A.tp[c].peak > tp) tp = A.tp[c].peak;
  for (int c = 0; c < A.ch; c++) if (A.ch_peak[c] > tp) tp = A.ch_peak[c];
  jw_feature(&w, "true_peak_dbtp", psl_db20(tp), "dBTP", silent ? "na" : "ok", silent ? silwhy : "4x oversampled estimate over all channels", 3);
  jw_feature(&w, "rms", rms, "FS", "ok", NULL, 6);
  jw_feature(&w, "rms_dbfs", psl_db20(rms), "dBFS", silent ? "na" : "ok", silent ? silwhy : NULL, 3);
  jw_feature(&w, "min", A.n ? A.minv : NAN, "FS", "ok", NULL, 6);
  jw_feature(&w, "max", A.n ? A.maxv : NAN, "FS", "ok", NULL, 6);
  jw_feature(&w, "peak_to_peak", A.n ? A.maxv - A.minv : NAN, "FS", "ok", NULL, 6);
  jw_feature(&w, "mean", A.n ? A.sum / A.n : NAN, "FS", "ok", "signed mean (DC offset)", 8);
  jw_feature(&w, "mean_abs", A.n ? A.sumabs / A.n : NAN, "FS", "ok", NULL, 6);
  jw_feature(&w, "crest_factor", rms > 0 ? A.peak / rms : NAN, "ratio", silent ? "na" : "ok", silent ? silwhy : NULL, 4);
  jw_feature(&w, "crest_factor_db", rms > 0 ? psl_db20(A.peak / rms) : NAN, "dB", silent ? "na" : "ok", silent ? silwhy : NULL, 3);
  double p10, p95, cv, sddb; size_t envn;
  percentile_db_env(&A.env, -100, &p10, &p95, &cv, &sddb, &envn);
  jw_feature(&w, "dynamic_range_db", p95 - p10, "dB", envn > 20 ? "ok" : "unreliable", envn > 20 ? "95th minus 10th percentile of the 10 ms RMS envelope" : "too few 10 ms blocks above -100 dBFS", 3);
  jw_feature(&w, "clipped_samples", (double)A.clip_samples, "count", "ok", "samples at or above 0.9999 of full scale, all channels", 0);
  jw_feature(&w, "clipped_runs", (double)A.clip_runs, "count", "ok", "runs of 3 or more consecutive full-scale samples", 0);
  jw_end_obj(&w);
  /* ---- loudness ---- */
  dvec mom = {0}, st = {0};
  double I_lufs = integrated_loudness(&A.sub_all, &mom);
  short_term(&A.sub_all, &st);
  double lra = loudness_range(&st);
  double mmax = -INFINITY, smax = -INFINITY;
  for (size_t i = 0; i < mom.n; i++) if (mom.v[i] > mmax) mmax = mom.v[i];
  for (size_t i = 0; i < st.n; i++) if (st.v[i] > smax) smax = st.v[i];
  jw_key(&w, "loudness"); jw_obj(&w);
  int shortf = A.sub_all.n < 4;
  jw_feature(&w, "integrated_lufs", I_lufs, "LUFS", shortf ? "na" : (isfinite(I_lufs) ? "ok" : "na"), shortf ? "needs at least 400 ms of audio" : (isfinite(I_lufs) ? "ITU-R BS.1770 gated loudness" : "every block is below the -70 LUFS absolute gate"), 3);
  jw_feature(&w, "momentary_max_lufs", mmax, "LUFS", shortf ? "na" : "ok", "highest 400 ms loudness", 3);
  jw_feature(&w, "short_term_max_lufs", smax, "LUFS", st.n ? "ok" : "na", st.n ? "highest 3 s loudness" : "needs at least 3 s of audio", 3);
  jw_feature(&w, "loudness_range_lu", lra, "LU", (st.n >= 100) ? "ok" : (st.n ? "unreliable" : "na"), st.n >= 100 ? "EBU Tech 3342" : (st.n ? "recording shorter than about 13 s; LRA is meant for longer programme" : "needs at least 3 s of audio"), 3);
  jw_end_obj(&w);
  /* ---- weighted levels / SPL / exposure ---- */
  double msA = A.nframes ? A.Aacc / A.nframes : NAN, msC = A.nframes ? A.Cacc / A.nframes : NAN;
  jw_key(&w, "weighted"); jw_obj(&w);
  jw_feature(&w, "leq_dbfs", psl_db20(rms), "dBFS", silent ? "na" : "ok", "equivalent continuous level of the digital signal (same as RMS level)", 3);
  jw_feature(&w, "laeq_dbfs", psl_db10(msA), "dBFS(A)", silent ? "na" : "ok", "A-weighted equivalent level of the digital signal", 3);
  jw_feature(&w, "lceq_dbfs", psl_db10(msC), "dBFS(C)", silent ? "na" : "ok", "C-weighted equivalent level of the digital signal", 3);
  if (p->calibrated) {
    double off = p->cal_offset_db;
    double LA = psl_db10(msA) + off;
    jw_feature(&w, "leq_db_spl", psl_db20(rms) + off, "dB SPL", "ok", "Z (unweighted), from the single-point calibration offset", 2);
    jw_feature(&w, "laeq_db", LA, "dB(A)", "ok", "from the single-point calibration offset", 2);
    jw_feature(&w, "lceq_db", psl_db10(msC) + off, "dB(C)", "ok", "from the single-point calibration offset", 2);
    jw_feature(&w, "lae_db", LA + 10 * log10(dur), "dB(A)", "ok", "sound exposure level, re 1 s", 2);
    double E = 4e-10 * pow(10, LA / 10) * dur / 3600.0;
    jw_feature(&w, "exposure_pa2h", E, "Pa²h", "ok", "A-weighted sound exposure", 8);
    double dose = 100.0 * (dur / 3600.0) / (8.0 / pow(2.0, (LA - 85.0) / 3.0));
    jw_feature(&w, "niosh_dose_pct", dose, "%", "ok", "share of the NIOSH daily limit (85 dB(A) for 8 h, 3 dB exchange rate)", 4);
  } else {
    const char *why = "needs microphone calibration; digital levels cannot be turned into sound pressure";
    jw_feature(&w, "leq_db_spl", NAN, "dB SPL", "na", why, 2);
    jw_feature(&w, "laeq_db", NAN, "dB(A)", "na", why, 2);
    jw_feature(&w, "lceq_db", NAN, "dB(C)", "na", why, 2);
    jw_feature(&w, "lae_db", NAN, "dB(A)", "na", why, 2);
    jw_feature(&w, "exposure_pa2h", NAN, "Pa²h", "na", why, 8);
    jw_feature(&w, "niosh_dose_pct", NAN, "%", "na", why, 4);
  }
  jw_end_obj(&w);
  /* ---- spectral ---- */
  int shortseg = A.n < (uint64_t)N;
  const char *sst = silent ? "na" : (shortseg ? "unreliable" : "ok");
  const char *swhy = silent ? silwhy : (shortseg ? "segment shorter than one FFT frame (zero-padded)" : NULL);
  jw_key(&w, "spectral"); jw_obj(&w);
  jw_feature(&w, "dominant_hz", dom_f, "Hz", sst, swhy, 3);
  jw_feature(&w, "dominant_db", silent ? NAN : dom_amp, "dB/Hz", sst, swhy, 3);
  jw_feature(&w, "centroid_hz", G.centroid, "Hz", sst, swhy, 3);
  jw_feature(&w, "bandwidth_hz", G.spread, "Hz", sst, swhy, 3);
  jw_feature(&w, "entropy_bits", G.entropy_bits, "bits", sst, swhy, 4);
  jw_feature(&w, "entropy_norm", G.entropy_norm, "0-1", sst, swhy, 5);
  jw_feature(&w, "flatness", G.flatness, "0-1", sst, swhy, 6);
  jw_feature(&w, "rolloff85_hz", G.rolloff85, "Hz", sst, swhy, 3);
  jw_feature(&w, "rolloff95_hz", G.rolloff95, "Hz", sst, swhy, 3);
  jw_feature(&w, "slope_db_oct", G.slope, "dB/oct", sst, swhy, 4);
  int fewf = A.nframes < 3;
  jw_feature(&w, "flux_mean", silent ? NAN : vec_mean(&A.s_flux), "0-1.41", fewf ? "na" : sst, fewf ? "needs at least 3 FFT frames" : swhy, 5);
  jw_feature(&w, "centroid_sd_hz", vec_std(&A.s_centroid), "Hz", fewf ? "na" : sst, fewf ? "needs at least 3 FFT frames" : "frame-to-frame variation", 3);
  jw_feature(&w, "entropy_sd", vec_std(&A.s_entropy), "0-1", fewf ? "na" : sst, fewf ? "needs at least 3 FFT frames" : "frame-to-frame variation", 5);
  jw_feature(&w, "flatness_frame_mean", vec_mean(&A.s_flat), "0-1", sst, swhy, 6);
  jw_end_obj(&w);
  /* ---- pitch and harmonics ---- */
  double vf = A.pitch_frames ? (double)A.voiced / A.pitch_frames : 0;
  double f0 = NAN, pv = NAN, prange = NAN, hnr_m = vec_mean(&A.hnr);
  {
    double *v = (double *)malloc((A.pitch.n + 1) * sizeof(double));
    size_t m = 0;
    if (v) {
      for (size_t i = 0; i < A.pitch.n; i++) if (isfinite(A.pitch.v[i])) v[m++] = A.pitch.v[i];
      if (m) {
        qsort(v, m, sizeof(double), psl_cmp_double);
        f0 = psl_percentile_sorted(v, m, 50);
        double s = 0, mu = 0;
        for (size_t i = 0; i < m; i++) mu += 1200 * log2(v[i] / f0);
        mu /= m;
        for (size_t i = 0; i < m; i++) { double c = 1200 * log2(v[i] / f0) - mu; s += c * c; }
        pv = m > 1 ? sqrt(s / (m - 1)) : NAN;
        prange = 12 * log2(psl_percentile_sorted(v, m, 95) / psl_percentile_sorted(v, m, 5));
      }
      free(v);
    }
  }
  int pitched = vf >= 0.2 && isfinite(f0);
  const char *pwhy = pitched ? NULL : "no stable pitch: fewer than 20% of 10 ms frames are periodic";
  jw_key(&w, "pitch"); jw_obj(&w);
  jw_feature(&w, "voiced_fraction", vf, "0-1", "ok", "share of 10 ms frames with a detected period (YIN)", 4);
  jw_feature(&w, "f0_median_hz", pitched ? f0 : NAN, "Hz", pitched ? "ok" : "na", pwhy, 3);
  jw_feature(&w, "pitch_sd_cents", pitched ? pv : NAN, "cents", pitched ? "ok" : "na", pwhy, 2);
  jw_feature(&w, "pitch_range_st", pitched ? prange : NAN, "semitones", pitched ? "ok" : "na", pitched ? "5th to 95th percentile" : pwhy, 3);
  jw_feature(&w, "hnr_db", pitched ? hnr_m : NAN, "dB", pitched ? "ok" : "na", pitched ? "mean over periodic frames" : pwhy, 3);
  /* harmonics from the PSD */
  double hp[11]; double hf[11]; int hpres[11] = {0}; int nh = 0;
  if (pitched && isfinite(f0) && f0 > 2 * df) {
    for (int h = 1; h <= 10; h++) {
      double fc = h * f0;
      if (fc >= fs / 2) break;
      int a0 = (int)floor(fc * 0.97 / df), a1 = (int)ceil(fc * 1.03 / df);
      if (a0 < 1) a0 = 1;
      if (a1 > nb - 2) a1 = nb - 2;
      int kb = a0;
      for (int k = a0; k <= a1; k++) if (psd[k] > psd[kb]) kb = k;
      double amp, bin = interp_peak(psd_db, kb, nb, &amp);
      { double pw = band_power(psd, nb, df, (kb - 2.5) * df, (kb + 2.5) * df); amp = pw > 0 ? 10 * log10(pw) : -300; }
      /* local floor: median level within +-f0/2 of the harmonic */
      int w0 = (int)floor((fc - f0 / 2) / df), w1 = (int)ceil((fc + f0 / 2) / df), m = 0;
      if (w0 < 1) w0 = 1;
      if (w1 > nb - 1) w1 = nb - 1;
      double tmp[4096];
      for (int k = w0; k <= w1 && m < 4096; k++) tmp[m++] = psd_db[k];
      double floor_db = m ? psl_median(tmp, (size_t)m) : -300;
      double pkdb = psd_db[kb];
      hp[h] = amp; hf[h] = bin * df; hpres[h] = (pkdb > floor_db + 10 && pkdb > psd_db[kd] - 90); nh = h;
    }
  }
  double odd = 0, even = 0; int npres = 0, neven = 0;
  for (int h = 1; h <= nh; h++) if (hpres[h]) { double pw = pow(10, hp[h] / 10); npres++; if (h % 2) odd += pw; else { even += pw; neven++; } }
  jw_feature(&w, "harmonic_count", pitched ? (double)npres : NAN, "count", pitched ? "ok" : "na", pitched ? "harmonics 1-10 standing at least 10 dB above the local spectrum" : pwhy, 0);
  jw_feature(&w, "odd_even_ratio_db", (neven > 0 && odd > 0) ? 10 * log10(odd / even) : NAN, "dB", (pitched && neven > 0) ? "ok" : "na", pitched ? (neven > 0 ? "energy of odd harmonics relative to even harmonics" : "no even harmonics found") : pwhy, 3);
  jw_end_obj(&w);
  /* ---- temporal ---- */
  jw_key(&w, "temporal"); jw_obj(&w);
  jw_feature(&w, "zcr_per_s", dur > 0 ? A.zc / dur : NAN, "1/s", "ok", "sign changes per second", 3);
  jw_feature(&w, "envelope_cv", cv, "ratio", envn > 20 ? "ok" : "unreliable", "coefficient of variation of the 10 ms RMS envelope", 5);
  jw_feature(&w, "envelope_sd_db", sddb, "dB", envn > 20 ? "ok" : "unreliable", NULL, 4);
  /* silence distribution */
  {
    size_t run = 0, nseg = 0, tot = 0, mx = 0;
    size_t minrun = 10; /* 100 ms */
    for (size_t i = 0; i <= A.env.n; i++) {
      int sil = i < A.env.n && !(A.env.v[i] > 0 && 10 * log10(A.env.v[i]) > p->silence_db);
      if (sil) run++;
      else { if (run >= minrun) { nseg++; tot += run; if (run > mx) mx = run; } run = 0; }
    }
    double blk = (double)A.env_len / fs;
    jw_feature(&w, "silence_fraction", A.env.n ? (double)tot / A.env.n : NAN, "0-1", "ok", "time below the silence threshold, in runs of at least 100 ms", 4);
    jw_feature(&w, "silent_segments", (double)nseg, "count", "ok", NULL, 0);
    jw_feature(&w, "silence_mean_s", nseg ? tot * blk / nseg : NAN, "s", nseg ? "ok" : "na", nseg ? NULL : "no silent runs", 3);
    jw_feature(&w, "silence_max_s", nseg ? mx * blk : NAN, "s", nseg ? "ok" : "na", nseg ? NULL : "no silent runs", 3);
  }
  /* onsets */
  dvec ons = {0};
  double onset_rate = NAN, tempo = NAN, tconf = NAN, ioi_cv = NAN, period_s = NAN, period_str = NAN;
  size_t ntrans = 0;
  {
    size_t n = A.onset.n;
    double odt = (double)A.ohop / fs, mu = 0, sd = 0;
    for (size_t i = 0; i < n; i++) mu += A.onset.v[i];
    if (n) mu /= n;
    for (size_t i = 0; i < n; i++) sd += (A.onset.v[i] - mu) * (A.onset.v[i] - mu);
    sd = n > 1 ? sqrt(sd / (n - 1)) : 0;
    int half = 10, loc = 3; /* +-100 ms mean, +-30 ms maximum, 50 ms separation */
    double last = -1e9;
    for (size_t i = 0; i < n; i++) {
      double v = A.onset.v[i];
      int ismax = 1;
      for (size_t j = (i >= (size_t)loc ? i - loc : 0); j <= i + loc && j < n; j++) if (A.onset.v[j] > v) { ismax = 0; break; }
      if (!ismax) continue;
      double lm = 0; int c = 0;
      for (size_t j = (i >= (size_t)half ? i - half : 0); j <= i + half && j < n; j++) { lm += A.onset.v[j]; c++; }
      lm /= c;
      double t = (i + 0.5) * odt + (double)A.On / 2 / fs;
      if (v > lm + 0.5 * sd && v > 0.01 && t - last >= 0.05) {
        dv_push(&ons, t); last = t;
        /* transient: envelope rises at least 10 dB within 20 ms */
        size_t e = (size_t)(t / ((double)A.env_len / fs));
        if (e >= 3 && e + 1 < A.env.n) {
          double before = A.env.v[e - 3], after = fmax(A.env.v[e], A.env.v[e + 1]);
          if (before >= 0 && after > 0 && 10 * log10((after + 1e-20) / (before + 1e-20)) >= 10) ntrans++;
        }
      }
    }
    onset_rate = dur > 0 ? ons.n / dur : NAN;
    if (ons.n >= 3) {
      double m = 0, s = 0;
      for (size_t i = 1; i < ons.n; i++) m += ons.v[i] - ons.v[i - 1];
      m /= (ons.n - 1);
      for (size_t i = 1; i < ons.n; i++) { double dd = ons.v[i] - ons.v[i - 1] - m; s += dd * dd; }
      ioi_cv = ons.n > 2 ? sqrt(s / (ons.n - 2)) / m : NAN;
    }
    /* tempo from the autocorrelation of the onset strength, 40-240 BPM */
    if (n > 400) {
      int lmin = (int)floor(60.0 / 240 / odt), lmax = (int)ceil(60.0 / 40 / odt);
      if ((size_t)lmax < n / 2) {
        double r0 = 0, best = -1; int bl = 0;
        for (size_t i = 0; i < n; i++) { double x = A.onset.v[i] - mu; r0 += x * x; }
        for (int L = lmin; L <= lmax; L++) {
          double r = 0;
          for (size_t i = 0; i + L < n; i++) r += (A.onset.v[i] - mu) * (A.onset.v[i + L] - mu);
          r /= (double)(n - L) / n;
          if (r > best) { best = r; bl = L; }
        }
        if (r0 > 0 && bl > 0) { tempo = 60.0 / (bl * odt); tconf = best / r0; }
      }
    }
    /* periodicity of the amplitude envelope, lags 0.25-4 s */
    size_t en = A.env.n;
    if (en > 100) {
      double eb = (double)A.env_len / fs;
      int lmin = (int)ceil(0.25 / eb), lmax = (int)floor(4.0 / eb);
      if ((size_t)lmax > en / 2) lmax = (int)(en / 2);
      double emu = 0, r0 = 0;
      for (size_t i = 0; i < en; i++) emu += sqrt(A.env.v[i]);
      emu /= en;
      for (size_t i = 0; i < en; i++) { double x = sqrt(A.env.v[i]) - emu; r0 += x * x; }
      double best = -2; int bl = 0;
      if (r0 > 0) for (int L = lmin; L <= lmax; L++) {
        double r = 0;
        for (size_t i = 0; i + L < en; i++) r += (sqrt(A.env.v[i]) - emu) * (sqrt(A.env.v[i + L]) - emu);
        r = r / r0 * (double)en / (en - L);
        /* only accept local maxima of the ACF */
        if (r > best) { best = r; bl = L; }
      }
      if (bl > 0 && bl < lmax) { period_s = bl * eb; period_str = best; }
    }
  }
  if (ons.n < 4) { tempo = NAN; tconf = NAN; }
  int rhythmic = ons.n >= 8 && isfinite(tconf) && tconf >= 0.2;
  jw_feature(&w, "onset_count", (double)ons.n, "count", "ok", "spectral-flux peaks", 0);
  jw_feature(&w, "onset_rate_per_s", onset_rate, "1/s", "ok", NULL, 4);
  jw_feature(&w, "transient_count", (double)ntrans, "count", "ok", "onsets where the level rises by 10 dB or more within 20 ms", 0);
  jw_feature(&w, "tempo_bpm", tempo, "BPM", isfinite(tempo) ? (rhythmic ? "ok" : "unreliable") : "na", isfinite(tempo) ? (rhythmic ? NULL : "no clear regular beat (few onsets or weak periodicity)") : (ons.n < 4 ? "fewer than 4 onsets, so there is no beat to measure" : "needs more than 4 s of audio"), 2);
  jw_feature(&w, "tempo_confidence", tconf, "0-1", isfinite(tconf) ? "ok" : "na", "normalised autocorrelation of onset strength at the tempo lag", 4);
  jw_feature(&w, "ioi_cv", ioi_cv, "ratio", isfinite(ioi_cv) ? (ons.n >= 8 ? "ok" : "unreliable") : "na", isfinite(ioi_cv) ? "variability of inter-onset intervals; lower means more regular" : "needs at least 3 onsets", 4);
  jw_feature(&w, "rhythm_regularity", isfinite(ioi_cv) ? 1.0 / (1.0 + ioi_cv) : NAN, "0-1", isfinite(ioi_cv) ? (ons.n >= 8 ? "ok" : "unreliable") : "na", "1 / (1 + IOI CV)", 4);
  if (!(cv > 0.05)) { period_s = NAN; period_str = NAN; }
  jw_feature(&w, "periodicity_s", period_s, "s", isfinite(period_s) ? (period_str > 0.3 ? "ok" : "unreliable") : "na", isfinite(period_s) ? "envelope autocorrelation peak, 0.25-4 s" : (cv > 0.05 ? "no periodicity found in 0.25-4 s" : "the level is steady, so there is no envelope periodicity"), 4);
  jw_feature(&w, "periodicity_strength", period_str, "-1..1", isfinite(period_str) ? "ok" : "na", NULL, 4);
  /* temporal modulation: Welch spectrum of the 10 ms envelope, 0.5-20 Hz */
  {
    double mf = NAN, mdepth = NAN;
    size_t en = A.env.n;
    int Mn = 1024;
    while (Mn > 64 && (size_t)Mn > en) Mn >>= 1;
    if (en >= 128) {
      psl_fft *mf_fft = psl_fft_create(Mn);
      double *x = (double *)calloc((size_t)Mn, sizeof(double)), *pw = (double *)calloc((size_t)Mn / 2 + 1, sizeof(double)),
             *acc = (double *)calloc((size_t)Mn / 2 + 1, sizeof(double)), *r1 = (double *)calloc((size_t)Mn, sizeof(double)),
             *i1 = (double *)calloc((size_t)Mn, sizeof(double)), *wn = (double *)calloc((size_t)Mn, sizeof(double));
      if (mf_fft && x && pw && acc && r1 && i1 && wn) {
        psl_window_make(PSL_WIN_HANN, Mn, wn);
        double emu = 0;
        for (size_t i = 0; i < en; i++) emu += sqrt(A.env.v[i]);
        emu /= en;
        int segs = 0;
        for (size_t s = 0; s + (size_t)Mn <= en; s += (size_t)Mn / 2) {
          for (int i = 0; i < Mn; i++) x[i] = (sqrt(A.env.v[s + i]) - emu) * wn[i];
          psl_fft_power(mf_fft, x, pw, r1, i1);
          for (int k = 0; k <= Mn / 2; k++) acc[k] += pw[k];
          segs++;
        }
        double edt = (double)A.env_len / fs, mdf = 1.0 / (Mn * edt);
        int ka = (int)ceil(0.5 / mdf), kb2 = (int)floor(20.0 / mdf);
        if (kb2 > Mn / 2) kb2 = Mn / 2;
        int kk = ka; for (int k = ka; k <= kb2; k++) if (acc[k] > acc[kk]) kk = k;
        if (segs > 0 && kb2 > ka && acc[kk] > 0) mf = kk * mdf;
        double esd = 0;
        for (size_t i = 0; i < en; i++) { double d0 = sqrt(A.env.v[i]) - emu; esd += d0 * d0; }
        mdepth = emu > 0 ? sqrt(esd / en) / emu : NAN;
      }
      psl_fft_destroy(mf_fft); free(x); free(pw); free(acc); free(r1); free(i1); free(wn);
    }
    if (!(mdepth > 0.01)) mf = NAN;
    jw_feature(&w, "modulation_hz", mf, "Hz", isfinite(mf) ? "ok" : "na", isfinite(mf) ? "strongest envelope modulation, 0.5-20 Hz" : (isfinite(mdepth) ? "the envelope barely changes (depth below 0.01)" : "needs at least 1.3 s of audio"), 4);
    jw_feature(&w, "modulation_depth", mdepth, "ratio", isfinite(mdepth) ? "ok" : "na", "standard deviation / mean of the envelope amplitude", 5);
  }
  jw_end_obj(&w);
  /* ---- stereo ---- */
  double lag_ms = NAN, phase_dom = NAN, coh_mean = NAN;
  if (ch >= 2) {
    jw_key(&w, "stereo"); jw_obj(&w);
    double rLR = (A.sLL > 0 && A.sRR > 0) ? A.sLR / sqrt(A.sLL * A.sRR) : NAN;
    int same = isfinite(rLR) && rLR > 0.99999;
    jw_feature(&w, "correlation", rLR, "-1..1", "ok", same ? "channels are practically identical (mono stored as stereo)" : "Pearson correlation of left and right samples", 5);
    jw_feature(&w, "balance_db", (A.sLL > 0 && A.sRR > 0) ? 10 * log10(A.sLL / A.sRR) : NAN, "dB", "ok", "left minus right level; positive = louder left", 3);
    jw_feature(&w, "left_rms_dbfs", A.n ? psl_db10(A.ch_sum2[0] / A.n) : NAN, "dBFS", "ok", NULL, 3);
    jw_feature(&w, "right_rms_dbfs", A.n ? psl_db10(A.ch_sum2[1] / A.n) : NAN, "dBFS", "ok", NULL, 3);
    jw_feature(&w, "left_peak_dbfs", psl_db20(A.ch_peak[0]), "dBFS", "ok", NULL, 3);
    jw_feature(&w, "right_peak_dbfs", psl_db20(A.ch_peak[1]), "dBFS", "ok", NULL, 3);
    jw_feature(&w, "left_lufs", integrated_loudness(&A.sub_ch[0], NULL), "LUFS", A.sub_ch[0].n >= 4 ? "ok" : "na", "left channel measured on its own", 3);
    jw_feature(&w, "right_lufs", integrated_loudness(&A.sub_ch[1], NULL), "LUFS", A.sub_ch[1].n >= 4 ? "ok" : "na", "right channel measured on its own", 3);
    jw_feature(&w, "side_mid_ratio_db", (A.sMM > 0) ? psl_db10(A.sSS / A.sMM) : NAN, "dB", "ok", "energy of (L-R)/2 relative to (L+R)/2", 3);
    /* coherence and phase */
    double cs = 0, cw = 0;
    int kdom = k0; double bestc = -1;
    for (int k = (k0 > 1 ? k0 : 1); k <= k1; k++) {
      double sxy2 = A.Sre[k] * A.Sre[k] + A.Sim[k] * A.Sim[k];
      double den = A.PLacc[k] * A.PRacc[k];
      if (den > 0) { cs += sxy2 / den * (A.PLacc[k] + A.PRacc[k]); cw += A.PLacc[k] + A.PRacc[k]; }
      if (sqrt(sxy2) > bestc) { bestc = sqrt(sxy2); kdom = k; }
    }
    coh_mean = cw > 0 ? cs / cw : NAN;
    phase_dom = (bestc > 0) ? atan2(A.Sim[kdom], A.Sre[kdom]) * 180.0 / M_PI : NAN;
    jw_feature(&w, "coherence", coh_mean, "0-1", A.nframes >= 8 ? "ok" : "unreliable", A.nframes >= 8 ? "power-weighted magnitude-squared coherence" : "needs at least 8 FFT frames", 5);
    jw_feature(&w, "phase_at_peak_deg", phase_dom, "deg", bestc > 0 ? "ok" : "na", bestc > 0 ? "phase of left relative to right at the strongest shared frequency" : NULL, 3);
    jw_feature(&w, "phase_peak_hz", bestc > 0 ? kdom * df : NAN, "Hz", bestc > 0 ? "ok" : "na", NULL, 3);
    /* GCC lag: inverse transform of the cross spectrum */
    {
      double *re = (double *)calloc((size_t)N, sizeof(double)), *im = (double *)calloc((size_t)N, sizeof(double));
      if (re && im) {
        for (int k = 0; k < nb; k++) { re[k] = A.Sre[k]; im[k] = -A.Sim[k]; }
        for (int k = 1; k < nb - 1; k++) { re[N - k] = A.Sre[k]; im[N - k] = A.Sim[k]; }
        psl_fft_complex(A.fft, re, im); /* forward of conj = conj of inverse; real part is what we need */
        int maxlag = (int)(0.005 * fs);
        if (maxlag > N / 2 - 1) maxlag = N / 2 - 1;
        int bl = 0; double bv = -INFINITY;
        for (int L = -maxlag; L <= maxlag; L++) { double v = re[(L + N) % N]; if (v > bv) { bv = v; bl = L; } }
        lag_ms = bl / fs * 1000.0;
      }
      free(re); free(im);
    }
    jw_feature(&w, "lag_ms", lag_ms, "ms", isfinite(lag_ms) ? "ok" : "na", "time offset of left relative to right (cross-correlation peak within +-5 ms; positive = left later)", 4);
    jw_end_obj(&w);
  }
  jw_end_obj(&w); /* features */

  /* ---- bands ---- */
  jw_key(&w, "bands"); jw_obj(&w);
  jw_knf(&w, "total_dbfs", total_pow > 0 ? 10 * log10(total_pow) : -INFINITY, 3);
  static const char *pn[] = {"Sub-bass", "Bass", "Low midrange", "Midrange", "Upper midrange", "Presence", "Brilliance"};
  static const double pe[] = {20, 60, 250, 500, 2000, 4000, 6000, 20000};
  jw_key(&w, "preset"); jw_arr(&w);
  for (int i = 0; i < 7; i++) write_band(&w, pn[i], pe[i], pe[i + 1], psd, nb, df, fs, total_pow, p);
  jw_end_arr(&w);
  jw_key(&w, "octave"); jw_arr(&w);
  for (int k = -5; k <= 4; k++) {
    double fm = 1000 * pow(10, 0.3 * k);
    char nm[32]; snprintf(nm, sizeof nm, "%.4g Hz", fm);
    write_band(&w, nm, fm * pow(10, -0.15), fm * pow(10, 0.15), psd, nb, df, fs, total_pow, p);
  }
  jw_end_arr(&w);
  jw_key(&w, "third_octave"); jw_arr(&w);
  for (int k = -16; k <= 13; k++) {
    double fm = 1000 * pow(10, 0.1 * k);
    char nm[32]; snprintf(nm, sizeof nm, "%.4g Hz", fm);
    write_band(&w, nm, fm * pow(10, -0.05), fm * pow(10, 0.05), psd, nb, df, fs, total_pow, p);
  }
  jw_end_arr(&w);
  jw_key(&w, "custom"); jw_arr(&w);
  for (int i = 0; i < p->n_custom_bands; i++) {
    char nm[48]; snprintf(nm, sizeof nm, "%g-%g Hz", p->custom_bands[2 * i], p->custom_bands[2 * i + 1]);
    write_band(&w, nm, p->custom_bands[2 * i], p->custom_bands[2 * i + 1], psd, nb, df, fs, total_pow, p);
  }
  jw_end_arr(&w);
  {
    double lo = band_power(psd, nb, df, 20, 250), hi = band_power(psd, nb, df, 2000, fmin(20000, fs / 2)), mid = band_power(psd, nb, df, 250, 2000);
    jw_key(&w, "ratios"); jw_obj(&w);
    jw_feature(&w, "low_high_db", (lo > 0 && hi > 0) ? 10 * log10(lo / hi) : NAN, "dB", "ok", "20-250 Hz energy relative to 2-20 kHz", 3);
    jw_feature(&w, "low_mid_db", (lo > 0 && mid > 0) ? 10 * log10(lo / mid) : NAN, "dB", "ok", "20-250 Hz relative to 250-2000 Hz", 3);
    jw_feature(&w, "mid_high_db", (mid > 0 && hi > 0) ? 10 * log10(mid / hi) : NAN, "dB", "ok", "250-2000 Hz relative to 2-20 kHz", 3);
    jw_end_obj(&w);
  }
  jw_end_obj(&w);

  /* ---- peaks and harmonics ---- */
  jw_key(&w, "peaks"); jw_arr(&w);
  {
    int cand[64]; double cv2[64]; int nc = 0;
    int span = (int)ceil(20.0 / df); if (span < 2) span = 2;
    for (int k = (k0 > 1 ? k0 : 1); k < k1 && k < nb - 1; k++) {
      if (!(psd_db[k] > psd_db[k - 1] && psd_db[k] >= psd_db[k + 1])) continue;
      double lmin = psd_db[k], rmin = psd_db[k];
      for (int j = k - 1; j >= 0 && j >= k - span; j--) if (psd_db[j] < lmin) lmin = psd_db[j];
      for (int j = k + 1; j < nb && j <= k + span; j++) if (psd_db[j] < rmin) rmin = psd_db[j];
      double prom = psd_db[k] - fmax(lmin, rmin);
      if (prom < 6 || psd_db[k] < psd_db[kd] - 90) continue;
      if (nc < 64) { cand[nc] = k; cv2[nc] = psd_db[k]; nc++; }
      else { int mi = 0; for (int i = 1; i < 64; i++) if (cv2[i] < cv2[mi]) mi = i; if (psd_db[k] > cv2[mi]) { cand[mi] = k; cv2[mi] = psd_db[k]; } }
    }
    for (int i = 0; i < nc; i++) for (int j = i + 1; j < nc; j++) if (cv2[j] > cv2[i]) { double t = cv2[i]; cv2[i] = cv2[j]; cv2[j] = t; int tk = cand[i]; cand[i] = cand[j]; cand[j] = tk; }
    for (int i = 0; i < nc && i < 12; i++) {
      double amp, bin = interp_peak(psd_db, cand[i], nb, &amp);
      jw_obj(&w); jw_knf(&w, "hz", bin * df, 3); jw_knf(&w, "db", amp, 3); jw_end_obj(&w);
    }
  }
  jw_end_arr(&w);
  jw_key(&w, "harmonics"); jw_arr(&w);
  for (int h = 1; h <= nh; h++) { jw_obj(&w); jw_ki(&w, "k", h); jw_knf(&w, "hz", hf[h], 3); jw_knf(&w, "db", hp[h], 3); jw_knf(&w, "rel_db", hp[h] - hp[1], 3); jw_kb(&w, "present", hpres[h]); jw_end_obj(&w); }
  jw_end_arr(&w);
  jw_key(&w, "onsets"); jw_num_array(&w, ons.v, ons.n < 5000 ? ons.n : 5000, 4);

  /* ---- visualisation data ---- */
  jw_key(&w, "viz"); jw_obj(&w);
  {
    int wch = ch >= 2 ? 2 : 1, cols = A.wf_col < A.wf_cols ? A.wf_col : A.wf_cols;
    jw_key(&w, "waveform"); jw_obj(&w);
    jw_ki(&w, "cols", cols); jw_knf(&w, "dt", (double)A.wf_bucket / fs, 8);
    jw_key(&w, "ch"); jw_arr(&w);
    for (int c = 0; c < wch; c++) {
      jw_obj(&w);
      jw_key(&w, "min"); jw_float_array(&w, A.wf_min + (size_t)c * A.wf_cols, (size_t)cols, 4);
      jw_key(&w, "max"); jw_float_array(&w, A.wf_max + (size_t)c * A.wf_cols, (size_t)cols, 4);
      jw_end_obj(&w);
    }
    jw_end_arr(&w); jw_end_obj(&w);
  }
  {
    int cols = A.sg_col < A.sg_cols ? A.sg_col : A.sg_cols, rows = A.sg_rows;
    uint8_t *q = (uint8_t *)malloc((size_t)cols * rows + 1);
    jw_key(&w, "spectrogram"); jw_obj(&w);
    jw_ki(&w, "cols", cols); jw_ki(&w, "rows", rows);
    jw_knf(&w, "dt", (double)A.H * A.sg_group / fs, 8);
    jw_knf(&w, "t0", (double)N / 2 / fs, 8);
    jw_knf(&w, "df", df * A.sg_binsper, 6);
    jw_knf(&w, "db_min", -150, 1); jw_knf(&w, "db_step", 160.0 / 255.0, 8);
    jw_ks(&w, "layout", "column-major, row 0 = lowest frequency; value = db_min + byte*db_step (dB re full-scale sine amplitude)");
    if (q) {
      for (int c = 0; c < cols; c++) for (int r = 0; r < rows; r++) {
        double v = A.sg[(size_t)c * rows + r];
        double db = v > 0 ? 10 * log10(v) : -150;
        int b = (int)floor((db + 150) / (160.0 / 255.0) + 0.5);
        if (b < 0) b = 0;
        if (b > 255) b = 255;
        q[(size_t)c * rows + r] = (uint8_t)b;
      }
      jw_key(&w, "b64"); jw_b64(&w, q, (size_t)cols * rows);
      free(q);
    }
    jw_end_obj(&w);
  }
  {
    int g = nb > 4097 ? (nb + 4096) / 4097 : 1;
    jw_key(&w, "psd"); jw_obj(&w);
    jw_knf(&w, "df", df * g, 6); jw_ks(&w, "unit", "dBFS/Hz (one-sided Welch density)");
    jw_ki(&w, "group", g);
    jw_key(&w, "db"); jw_arr(&w);
    for (int k = 0; k < nb; k += g) { double m = -300; for (int j = k; j < k + g && j < nb; j++) if (psd_db[j] > m) m = psd_db[j]; jw_numf(&w, m, 3); }
    jw_end_arr(&w); jw_end_obj(&w);
    jw_key(&w, "spectrum"); jw_obj(&w);
    jw_knf(&w, "df", df * g, 6); jw_ks(&w, "unit", "dB re full-scale sine amplitude (mean magnitude spectrum)");
    jw_key(&w, "db"); jw_arr(&w);
    for (int k = 0; k < nb; k += g) { double m = -300; for (int j = k; j < k + g && j < nb; j++) if (mag_db[j] > m) m = mag_db[j]; jw_numf(&w, m, 3); }
    jw_end_arr(&w); jw_end_obj(&w);
    if (ch >= 2) {
      jw_key(&w, "psd_left"); jw_obj(&w); jw_knf(&w, "df", df * g, 6); jw_key(&w, "db"); jw_arr(&w);
      for (int k = 0; k < nb; k += g) { double m = 0; for (int j = k; j < k + g && j < nb; j++) if (A.PLacc[j] > m) m = A.PLacc[j]; double mm = (k == 0 || k == nb - 1) ? 1 : 2; jw_numf(&w, m > 0 ? 10 * log10(m * scale * mm) : -300, 3); }
      jw_end_arr(&w); jw_end_obj(&w);
      jw_key(&w, "psd_right"); jw_obj(&w); jw_knf(&w, "df", df * g, 6); jw_key(&w, "db"); jw_arr(&w);
      for (int k = 0; k < nb; k += g) { double m = 0; for (int j = k; j < k + g && j < nb; j++) if (A.PRacc[j] > m) m = A.PRacc[j]; double mm = (k == 0 || k == nb - 1) ? 1 : 2; jw_numf(&w, m > 0 ? 10 * log10(m * scale * mm) : -300, 3); }
      jw_end_arr(&w); jw_end_obj(&w);
      write_series(&w, "stereo_correlation", &A.corr_series, (double)A.sub_len / fs, 0, 1500, 4, 0, 0);
      write_series(&w, "stereo_balance", &A.bal_series, (double)A.sub_len / fs, 0, 1500, 3, 0, 0);
    }
  }
  double hop_s = (double)A.H / fs, t0f = (double)N / 2 / fs;
  jw_key(&w, "series"); jw_obj(&w);
  write_series(&w, "momentary_lufs", &mom, 0.1, 0.4, 1500, 2, 0, 0);
  write_series(&w, "short_term_lufs", &st, 0.1, 3.0, 1500, 2, 0, 0);
  write_series(&w, "envelope_dbfs", &A.env, (double)A.env_len / fs, 0, 2000, 2, 1, 1);
  write_series(&w, "frame_rms_dbfs", &A.s_rms, hop_s, t0f, 1500, 2, 1, 1);
  write_series(&w, "frame_laeq_dbfs", &A.s_A, hop_s, t0f, 1500, 2, 1, 1);
  write_series(&w, "pitch_hz", &A.pitch, (double)A.phop / fs, (double)A.W / 2 / fs, 2000, 2, 0, 0);
  write_series(&w, "centroid_hz", &A.s_centroid, hop_s, t0f, 1500, 1, 0, 0);
  write_series(&w, "bandwidth_hz", &A.s_spread, hop_s, t0f, 1500, 1, 0, 0);
  write_series(&w, "flatness", &A.s_flat, hop_s, t0f, 1500, 5, 0, 0);
  write_series(&w, "entropy_norm", &A.s_entropy, hop_s, t0f, 1500, 4, 0, 0);
  write_series(&w, "rolloff85_hz", &A.s_roll, hop_s, t0f, 1500, 1, 0, 0);
  write_series(&w, "flux", &A.s_flux, hop_s, t0f, 1500, 5, 0, 0);
  write_series(&w, "onset_strength", &A.onset, (double)A.ohop / fs, (double)A.On / 2 / fs, 2000, 5, 0, 0);
  jw_end_obj(&w);
  {
    jw_key(&w, "acf_wave"); jw_obj(&w); jw_knf(&w, "dt", 1.0 / fs, 9);
    jw_key(&w, "v"); jw_arr(&w);
    for (int t = 0; t < A.Wh; t++) jw_numf(&w, A.acfw_n ? A.acfw[t] / A.acfw_n : NAN, 5);
    jw_end_arr(&w); jw_end_obj(&w);
    /* envelope autocorrelation up to 4 s */
    size_t en = A.env.n; double eb = (double)A.env_len / fs;
    size_t lmax = (size_t)(4.0 / eb); if (lmax > en / 2) lmax = en / 2;
    jw_key(&w, "acf_envelope"); jw_obj(&w); jw_knf(&w, "dt", eb, 6);
    jw_key(&w, "v"); jw_arr(&w);
    if (en > 4) {
      double emu = 0, r0 = 0;
      for (size_t i = 0; i < en; i++) emu += sqrt(A.env.v[i]);
      emu /= en;
      for (size_t i = 0; i < en; i++) { double x = sqrt(A.env.v[i]) - emu; r0 += x * x; }
      for (size_t L = 0; L <= lmax; L++) {
        double r = 0;
        for (size_t i = 0; i + L < en; i++) r += (sqrt(A.env.v[i]) - emu) * (sqrt(A.env.v[i + L]) - emu);
        jw_numf(&w, r0 > 0 ? r / r0 * (double)en / (en - L) : NAN, 5);
      }
    }
    jw_end_arr(&w); jw_end_obj(&w);
  }
  jw_end_obj(&w); /* viz */

  /* warnings */
  jw_key(&w, "warnings"); jw_arr(&w);
  if (A.clip_runs > 0) { char b[160]; snprintf(b, sizeof b, "Clipping: %llu runs of full-scale samples. Peaks were cut off during recording, so levels and spectra above the clip point are wrong.", (unsigned long long)A.clip_runs); jw_str(&w, b); }
  if (silent) jw_str(&w, "The selected audio is digital silence.");
  if (A.peak > 0 && psl_db20(A.peak) < -50) jw_str(&w, "Very low level (peak below -50 dBFS): results are dominated by noise.");
  if (shortseg) jw_str(&w, "Segment is shorter than one FFT frame; spectral values come from a zero-padded frame.");
  if (strcmp(I->format, "MP3") == 0) jw_str(&w, "MP3 is lossy: content above about 16 kHz and quiet details may have been removed by the encoder.");
  if (ch >= 2 && A.sLL > 0 && A.sRR > 0 && A.sLR / sqrt(A.sLL * A.sRR) > 0.99999) jw_str(&w, "Left and right channels are practically identical.");
  if (fabs(A.n ? A.sum / A.n : 0) > 0.01) jw_str(&w, "DC offset above 0.01 of full scale.");
  jw_end_arr(&w);
  jw_end_obj(&w);

  dv_free(&mom); dv_free(&st); dv_free(&ons);
  free(psd); free(psd_db); free(mag_db);
  free_an(&A);
  return jw_finish(&w);
}
