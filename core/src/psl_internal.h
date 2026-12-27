/* Pocket Sound Lab - shared scientific engine (internal declarations).
 * The same C sources are compiled for Android (NDK, through JNI) and for the
 * browser (WebAssembly). Nothing here depends on the platform. */
#ifndef PSL_INTERNAL_H
#define PSL_INTERNAL_H
#include <stddef.h>
#include <stdint.h>
#include "../include/psl.h"

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

/* ---------- JSON writer ---------- */
typedef struct {
  char *s;
  size_t len, cap;
  int need_comma; /* bit stack would be nicer; we track with explicit calls */
  int depth;
  unsigned char first[64];
  int oom;
} jw_t;

void jw_init(jw_t *w);
char *jw_finish(jw_t *w); /* returns malloc'd string; w invalid after */
void jw_free(jw_t *w);
void jw_obj(jw_t *w);           /* { */
void jw_end_obj(jw_t *w);       /* } */
void jw_arr(jw_t *w);           /* [ */
void jw_end_arr(jw_t *w);       /* ] */
void jw_key(jw_t *w, const char *k);
void jw_num(jw_t *w, double v);  /* NaN/Inf -> null */
void jw_numf(jw_t *w, double v, int decimals);
void jw_int(jw_t *w, long long v);
void jw_str(jw_t *w, const char *v);
void jw_bool(jw_t *w, int v);
void jw_null(jw_t *w);
void jw_raw(jw_t *w, const char *raw);
/* key + value helpers */
void jw_kn(jw_t *w, const char *k, double v);
void jw_knf(jw_t *w, const char *k, double v, int decimals);
void jw_ki(jw_t *w, const char *k, long long v);
void jw_ks(jw_t *w, const char *k, const char *v);
void jw_kb(jw_t *w, const char *k, int v);
void jw_knull(jw_t *w, const char *k);
/* array of numbers with fixed decimals (NaN -> null) */
void jw_num_array(jw_t *w, const double *v, size_t n, int decimals);
void jw_float_array(jw_t *w, const float *v, size_t n, int decimals);
void jw_b64(jw_t *w, const uint8_t *data, size_t n); /* string value */

/* A feature entry: {"v":value,"u":"unit","s":"ok|unreliable|na","why":"..."} */
void jw_feature(jw_t *w, const char *key, double v, const char *unit,
                const char *status, const char *why, int decimals);

/* ---------- FFT ---------- */
typedef struct psl_fft psl_fft;
psl_fft *psl_fft_create(int n); /* n power of two, 16..65536 */
void psl_fft_destroy(psl_fft *f);
/* in-place complex FFT on interleaved re,im arrays of length n */
void psl_fft_complex(psl_fft *f, double *re, double *im);
/* real input x[n] -> power |X_k|^2 for k=0..n/2 (unnormalised) */
void psl_fft_power(psl_fft *f, const double *x, double *power, double *work_re, double *work_im);
int psl_is_pow2(int n);

/* ---------- windows ---------- */
enum { PSL_WIN_RECT = 0, PSL_WIN_HANN = 1, PSL_WIN_HAMMING = 2, PSL_WIN_BLACKMAN = 3,
       PSL_WIN_BLACKMAN_HARRIS = 4, PSL_WIN_FLATTOP = 5 };
void psl_window_make(int type, int n, double *w); /* periodic (DFT-even) windows */
const char *psl_window_name(int type);

/* ---------- filters / weighting ---------- */
typedef struct { double b0, b1, b2, a1, a2, z1, z2; } psl_biquad;
double psl_biquad_run(psl_biquad *q, double x);
void psl_kweight_design(double fs, psl_biquad *shelf, psl_biquad *hp);
double psl_a_weight_gain2(double f); /* |A(f)|^2, normalised to 1 at 1 kHz */
double psl_c_weight_gain2(double f);

/* ---------- small numeric helpers ---------- */
int psl_cmp_double(const void *a, const void *b);
double psl_percentile_sorted(const double *sorted, size_t n, double p); /* p in [0,100], linear (type 7) */
double psl_median(double *v, size_t n); /* sorts v in place */
double psl_db10(double power);  /* 10 log10, -inf -> NaN guarded to -INFINITY */
double psl_db20(double amp);

/* ---------- SHA-256 ---------- */
void psl_sha256(const uint8_t *data, size_t n, uint8_t out[32]);
void psl_sha256_hex(const uint8_t *data, size_t n, char out[65]);

/* ---------- decoder ---------- */
typedef struct psl_decoder psl_decoder;
typedef struct {
  char format[8];        /* "WAV" or "MP3" */
  char codec[48];        /* e.g. "PCM signed 16-bit", "MPEG-1 Layer III" */
  int sample_rate;
  int channels;
  int bits_per_sample;   /* 0 if not applicable */
  int is_float;
  uint64_t total_frames; /* sample frames (per channel) */
  double duration_s;
  double bitrate_kbps;   /* file average (MP3) or PCM bitrate */
  size_t file_bytes;
  char timestamp[40];    /* recording date if present in file metadata, else "" */
  char title[128];
  char artist[128];
  char sha256[65];
} psl_audio_info;

psl_decoder *psl_decoder_open(const uint8_t *bytes, size_t n, char *err, size_t errlen);
const psl_audio_info *psl_decoder_info(const psl_decoder *d);
/* read up to max_frames interleaved float frames (range nominally [-1,1]). */
size_t psl_decoder_read(psl_decoder *d, float *out, size_t max_frames);
int psl_decoder_seek(psl_decoder *d, uint64_t frame);
void psl_decoder_close(psl_decoder *d);
const uint8_t *psl_decoder_bytes(const psl_decoder *d, size_t *n);

/* ---------- WAV writer ---------- */
/* fmt: 16 = PCM16, 24 = PCM24, 32 = float32 */
uint8_t *psl_wav_write(const float *interleaved, size_t frames, int channels, int fs, int fmt, size_t *out_len);

/* ---------- test signals ---------- */
/* returns interleaved float buffer (malloc) and frame count */
float *psl_signal_generate(int type, double fs, double dur, int channels, const double *p, int np,
                           size_t *frames, char *desc, size_t desclen);

/* ---------- analysis ---------- */
typedef struct {
  int fft_size;        /* power of two */
  int window;          /* PSL_WIN_* */
  double overlap;      /* 0..0.95 */
  double fmin, fmax;   /* feature frequency range, Hz (fmax<=0 -> Nyquist) */
  int channel_mode;    /* 0 = mono mix (mean), 1 = left/ch1, 2 = right/ch2 */
  double seg_start, seg_end; /* seconds; seg_end<=0 -> end */
  int viz_cols;        /* waveform/spectrogram columns */
  double silence_db;   /* silence threshold dBFS (frame RMS) */
  double pitch_min, pitch_max; /* Hz */
  double cal_offset_db;/* dB SPL = dBFS + offset, only if calibrated */
  int calibrated;
  int n_custom_bands;
  double custom_bands[32]; /* pairs lo,hi */
  int log_freq;        /* hint for spectrogram rows */
  int spec_rows;       /* spectrogram rows (<= fft/2) */
} psl_params;

void psl_params_default(psl_params *p);
void psl_params_from_array(psl_params *p, const double *a, int n);

typedef void (*psl_progress_fn)(double fraction, void *user);
/* Analyse [seg_start, seg_end) of the decoder's audio. Returns malloc'd JSON. */
char *psl_analyze(psl_decoder *d, const psl_params *p, psl_progress_fn prog, void *user, volatile int *cancel);

/* ---------- live ---------- */
typedef struct psl_live psl_live;
psl_live *psl_live_create(double fs, const psl_params *p, double update_s);
void psl_live_feed(psl_live *L, const float *mono, size_t n);
char *psl_live_snapshot(psl_live *L); /* JSON */
void psl_live_reset(psl_live *L);
void psl_live_destroy(psl_live *L);

/* ---------- statistics (research engine) ---------- */
char *psl_stats_describe(const double *x, size_t n);
char *psl_stats_corr(const double *X, size_t n, size_t p, int method, int listwise, int correction, int repeated);
char *psl_stats_regress(const double *x, const double *y, size_t n, int repeated);
char *psl_stats_groups(const double *y, const double *g, size_t n, int repeated);
char *psl_stats_pca(const double *X, size_t n, size_t p, int standardize);

/* distributions (exported for tests) */
double psl_t_sf2(double t, double df);  /* two-sided p for t */
double psl_f_sf(double f, double d1, double d2);
double psl_chi2_sf(double x, double k);
double psl_norm_cdf(double z);
double psl_norm_ppf(double p);
double psl_t_ppf(double p, double df);

#endif
