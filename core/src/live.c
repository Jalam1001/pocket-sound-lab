/* Real-time measurement from a microphone stream (mono). The same code runs
 * on Android (fed from AudioRecord) and in the browser (fed from an
 * AudioWorklet). Levels are digital (dBFS) unless a calibration offset is
 * supplied, in which case dB SPL values are added. */
#include "psl_internal.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>

#define LBLK_MAX 4096
struct psl_live {
  psl_params p;
  double fs;
  int N, H;
  psl_fft *fft;
  double *win, w2sum, wsum, *fr, *wr, *wi, *P;
  float *ring; size_t rmask; uint64_t written, next_frame;
  /* 10 ms energy blocks for fast (125 ms) and slow (1 s) levels */
  int blk_len, blk_cnt; double blk_acc;
  double hist[100]; int hist_pos, hist_n; /* last 1 s of 10 ms blocks */
  double fast_min, fast_max; int have_fast;
  double sum2; uint64_t n; double peak; uint64_t clipped;
  double Aacc, Cacc; uint64_t frames;
  /* new spectrogram columns since the last snapshot */
  int rows, binsper; uint8_t *cols; int ncols, maxcols;
  double last_dom;
  double update_s;
};

psl_live *psl_live_create(double fs, const psl_params *p, double update_s) {
  psl_live *L = (psl_live *)calloc(1, sizeof(*L));
  if (!L) return NULL;
  L->p = *p; L->fs = fs; L->update_s = update_s > 0 ? update_s : 0.1;
  L->N = p->fft_size > 16384 ? 16384 : p->fft_size;
  L->H = L->N / 2;
  L->fft = psl_fft_create(L->N);
  int nb = L->N / 2 + 1;
  L->win = (double *)calloc((size_t)L->N, sizeof(double)); L->fr = (double *)calloc((size_t)L->N, sizeof(double));
  L->wr = (double *)calloc((size_t)L->N, sizeof(double)); L->wi = (double *)calloc((size_t)L->N, sizeof(double));
  L->P = (double *)calloc((size_t)nb, sizeof(double));
  size_t rs = 1; while (rs < (size_t)(2 * L->N + LBLK_MAX)) rs <<= 1;
  L->ring = (float *)calloc(rs, sizeof(float)); L->rmask = rs - 1;
  L->rows = nb < 256 ? nb : 256;
  L->binsper = (nb + L->rows - 1) / L->rows;
  L->rows = (nb + L->binsper - 1) / L->binsper;
  L->maxcols = 64;
  L->cols = (uint8_t *)calloc((size_t)L->maxcols * L->rows, 1);
  if (!L->fft || !L->win || !L->fr || !L->wr || !L->wi || !L->P || !L->ring || !L->cols) { psl_live_destroy(L); return NULL; }
  psl_window_make(p->window, L->N, L->win);
  for (int i = 0; i < L->N; i++) { L->w2sum += L->win[i] * L->win[i]; L->wsum += L->win[i]; }
  L->blk_len = (int)floor(fs * 0.01 + 0.5);
  psl_live_reset(L);
  return L;
}
void psl_live_reset(psl_live *L) {
  L->written = 0; L->next_frame = 0; L->blk_cnt = 0; L->blk_acc = 0; L->hist_pos = 0; L->hist_n = 0;
  L->fast_min = INFINITY; L->fast_max = -INFINITY; L->have_fast = 0;
  L->sum2 = 0; L->n = 0; L->peak = 0; L->clipped = 0; L->Aacc = 0; L->Cacc = 0; L->frames = 0; L->ncols = 0; L->last_dom = NAN;
}
void psl_live_destroy(psl_live *L) {
  if (!L) return;
  psl_fft_destroy(L->fft); free(L->win); free(L->fr); free(L->wr); free(L->wi); free(L->P); free(L->ring); free(L->cols); free(L);
}
static double fast_level(psl_live *L, int nblk) {
  if (L->hist_n < nblk) return NAN;
  double s = 0;
  for (int i = 0; i < nblk; i++) { int k = (L->hist_pos - 1 - i + 100) % 100; s += L->hist[k]; }
  return psl_db10(s / nblk);
}
static void frame(psl_live *L) {
  int N = L->N, nb = N / 2 + 1;
  for (int i = 0; i < N; i++) L->fr[i] = L->ring[(L->next_frame + (uint64_t)i) & L->rmask] * L->win[i];
  psl_fft_power(L->fft, L->fr, L->P, L->wr, L->wi);
  double df = L->fs / N, msA = 0, msC = 0;
  double fmax = (L->p.fmax > 0 && L->p.fmax < L->fs / 2) ? L->p.fmax : L->fs / 2;
  int k0 = (int)ceil(L->p.fmin / df), k1 = (int)floor(fmax / df), kd = k0 > 1 ? k0 : 1;
  if (k1 > nb - 1) k1 = nb - 1;
  for (int k = 0; k < nb; k++) {
    double m = (k == 0 || k == nb - 1) ? 1 : 2, f = k * df;
    msA += m * L->P[k] * psl_a_weight_gain2(f);
    msC += m * L->P[k] * psl_c_weight_gain2(f);
    if (k >= k0 && k <= k1 && L->P[k] > L->P[kd]) kd = k;
  }
  double norm = 1.0 / ((double)N * L->w2sum);
  L->Aacc += msA * norm; L->Cacc += msC * norm; L->frames++;
  if (kd > 0 && kd < nb - 1 && L->P[kd] > 0) {
    double a = 10 * log10(L->P[kd - 1] + 1e-300), b = 10 * log10(L->P[kd]), c = 10 * log10(L->P[kd + 1] + 1e-300);
    double den = a - 2 * b + c, sh = fabs(den) > 1e-12 ? 0.5 * (a - c) / den : 0;
    if (sh > 0.5) sh = 0.5;
    if (sh < -0.5) sh = -0.5;
    L->last_dom = (kd + sh) * df;
  } else L->last_dom = NAN;
  if (L->ncols < L->maxcols) {
    double an = 4.0 / (L->wsum * L->wsum);
    for (int r = 0; r < L->rows; r++) {
      double s = 0; int c = 0;
      for (int k = r * L->binsper; k < (r + 1) * L->binsper && k < nb; k++) { s += L->P[k]; c++; }
      double db = (c && s > 0) ? 10 * log10(s / c * an) : -150;
      int q = (int)floor((db + 150) / (160.0 / 255.0) + 0.5);
      L->cols[(size_t)L->ncols * L->rows + r] = (uint8_t)(q < 0 ? 0 : q > 255 ? 255 : q);
    }
    L->ncols++;
  }
  L->next_frame += (uint64_t)L->H;
}
void psl_live_feed(psl_live *L, const float *x, size_t n) {
  for (size_t i = 0; i < n; i++) {
    double v = x[i], a = fabs(v);
    if (a > L->peak) L->peak = a;
    if (a >= 0.9999) L->clipped++;
    L->sum2 += v * v; L->n++;
    L->ring[L->written & L->rmask] = (float)v; L->written++;
    L->blk_acc += v * v;
    if (++L->blk_cnt == L->blk_len) {
      L->hist[L->hist_pos] = L->blk_acc / L->blk_len;
      L->hist_pos = (L->hist_pos + 1) % 100;
      if (L->hist_n < 100) L->hist_n++;
      L->blk_acc = 0; L->blk_cnt = 0;
      double f = fast_level(L, 13); /* 125 ms ~ 13 blocks of 10 ms (130 ms) */
      if (isfinite(f)) { if (f < L->fast_min) L->fast_min = f; if (f > L->fast_max) L->fast_max = f; L->have_fast = 1; }
    }
    while (L->next_frame + (uint64_t)L->N <= L->written) frame(L);
  }
}
char *psl_live_snapshot(psl_live *L) {
  jw_t w; jw_init(&w);
  int N = L->N, nb = N / 2 + 1;
  double off = L->p.calibrated ? L->p.cal_offset_db : NAN;
  double fast = fast_level(L, 13), slow = fast_level(L, 100);
  double leq = L->n ? psl_db10(L->sum2 / L->n) : NAN;
  double la = L->frames ? psl_db10(L->Aacc / L->frames) : NAN, lc = L->frames ? psl_db10(L->Cacc / L->frames) : NAN;
  double dur = L->n / L->fs;
  jw_obj(&w);
  jw_kb(&w, "ok", 1);
  jw_knf(&w, "duration_s", dur, 3); jw_knf(&w, "fs", L->fs, 1);
  jw_knf(&w, "fast_dbfs", fast, 2); jw_knf(&w, "slow_dbfs", slow, 2);
  jw_knf(&w, "min_dbfs", L->have_fast ? L->fast_min : NAN, 2); jw_knf(&w, "max_dbfs", L->have_fast ? L->fast_max : NAN, 2);
  jw_knf(&w, "leq_dbfs", leq, 2); jw_knf(&w, "laeq_dbfs", la, 2); jw_knf(&w, "lceq_dbfs", lc, 2);
  jw_knf(&w, "peak_dbfs", psl_db20(L->peak), 2);
  jw_ki(&w, "clipped", (long long)L->clipped);
  jw_knf(&w, "dominant_hz", L->last_dom, 1);
  jw_kb(&w, "calibrated", L->p.calibrated);
  if (L->p.calibrated) {
    jw_knf(&w, "fast_db_spl", fast + off, 2); jw_knf(&w, "slow_db_spl", slow + off, 2);
    jw_knf(&w, "min_db_spl", L->have_fast ? L->fast_min + off : NAN, 2); jw_knf(&w, "max_db_spl", L->have_fast ? L->fast_max + off : NAN, 2);
    jw_knf(&w, "leq_db_spl", leq + off, 2);
    double LA = la + off;
    jw_knf(&w, "laeq_db", LA, 2); jw_knf(&w, "lceq_db", lc + off, 2);
    jw_knf(&w, "lae_db", dur > 0 ? LA + 10 * log10(dur) : NAN, 2);
    jw_knf(&w, "exposure_pa2h", 4e-10 * pow(10, LA / 10) * dur / 3600.0, 8);
    jw_knf(&w, "niosh_dose_pct", 100.0 * (dur / 3600.0) / (8.0 / pow(2.0, (LA - 85.0) / 3.0)), 5);
  }
  /* latest spectrum, grouped to at most 1024 points */
  int g = nb > 1024 ? (nb + 1023) / 1024 : 1;
  double an = 4.0 / (L->wsum * L->wsum);
  jw_knf(&w, "spec_df", L->fs / N * g, 5);
  jw_key(&w, "spectrum"); jw_arr(&w);
  if (L->frames) for (int k = 0; k < nb; k += g) { double m = 0; for (int j = k; j < k + g && j < nb; j++) if (L->P[j] > m) m = L->P[j]; jw_numf(&w, m > 0 ? 10 * log10(m * an) : -150, 1); }
  jw_end_arr(&w);
  /* last 2048 samples as min/max pairs (256 buckets) */
  jw_key(&w, "wave"); jw_arr(&w);
  {
    int span = 2048, bk = 8;
    uint64_t st = L->written > (uint64_t)span ? L->written - (uint64_t)span : 0;
    for (uint64_t i = st; i + (uint64_t)bk <= L->written; i += (uint64_t)bk) {
      float mn = 1e9f, mx = -1e9f;
      for (int j = 0; j < bk; j++) { float v = L->ring[(i + (uint64_t)j) & L->rmask]; if (v < mn) mn = v; if (v > mx) mx = v; }
      jw_numf(&w, mn, 4); jw_numf(&w, mx, 4);
    }
  }
  jw_end_arr(&w);
  jw_ki(&w, "spec_rows", L->rows); jw_knf(&w, "spec_row_df", L->fs / N * L->binsper, 5);
  jw_ki(&w, "new_cols", L->ncols); jw_knf(&w, "col_dt", (double)L->H / L->fs, 6);
  jw_knf(&w, "db_min", -150, 1); jw_knf(&w, "db_step", 160.0 / 255.0, 8);
  jw_key(&w, "cols_b64"); jw_b64(&w, L->cols, (size_t)L->ncols * L->rows);
  L->ncols = 0;
  jw_end_obj(&w);
  return jw_finish(&w);
}
