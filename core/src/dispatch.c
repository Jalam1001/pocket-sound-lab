/* Single entry point shared by the JNI and WebAssembly bindings. */
#include "psl_internal.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#define MAXH 256
typedef struct { int kind; void *p; } slot_t; /* kind 1 = decoder, 2 = live */
static slot_t slots[MAXH];
static void (*progress_hook)(double) = NULL;
static volatile int cancel_flag = 0;

void psl_set_progress_hook(void (*fn)(double)) { progress_hook = fn; }
void psl_request_cancel(int on) { cancel_flag = on; }
void psl_free(void *p) { free(p); }

/* On Android the microphone thread and the analysis thread call in at the
 * same time, so the handle table is guarded by a lock there. */
#ifndef __wasm__
#include <pthread.h>
static pthread_mutex_t slot_lock = PTHREAD_MUTEX_INITIALIZER;
#define LOCK() pthread_mutex_lock(&slot_lock)
#define UNLOCK() pthread_mutex_unlock(&slot_lock)
#else
#define LOCK()
#define UNLOCK()
#endif
static int64_t put_slot(int kind, void *p) {
  int64_t r = -1;
  LOCK();
  for (int i = 1; i < MAXH; i++) if (!slots[i].kind) { slots[i].kind = kind; slots[i].p = p; r = i; break; }
  UNLOCK();
  return r;
}
static void *get_slot(int64_t h, int kind) {
  void *p = NULL;
  LOCK();
  if (h > 0 && h < MAXH && slots[h].kind == kind) p = slots[h].p;
  UNLOCK();
  return p;
}
static char *err(const char *m) {
  jw_t w; jw_init(&w); jw_obj(&w); jw_kb(&w, "ok", 0); jw_ks(&w, "error", m); jw_end_obj(&w); return jw_finish(&w);
}
static void write_info(jw_t *w, const psl_audio_info *I) {
  jw_obj(w);
  jw_ks(w, "format", I->format); jw_ks(w, "codec", I->codec); jw_ki(w, "sample_rate", I->sample_rate);
  jw_ki(w, "channels", I->channels); jw_ki(w, "bits_per_sample", I->bits_per_sample); jw_kb(w, "float", I->is_float);
  jw_ki(w, "total_frames", (long long)I->total_frames); jw_knf(w, "duration_s", I->duration_s, 6);
  jw_knf(w, "bitrate_kbps", I->bitrate_kbps, 2); jw_ki(w, "file_bytes", (long long)I->file_bytes);
  jw_ks(w, "timestamp", I->timestamp); jw_ks(w, "title", I->title); jw_ks(w, "artist", I->artist);
  jw_ks(w, "sha256", I->sha256);
  jw_end_obj(w);
}
static char *open_result(int64_t h, psl_decoder *d) {
  jw_t w; jw_init(&w); jw_obj(&w); jw_kb(&w, "ok", 1); jw_ki(&w, "handle", h);
  jw_key(&w, "info"); write_info(&w, psl_decoder_info(d)); jw_end_obj(&w); return jw_finish(&w);
}
static void prog_adapter(double f, void *u) { (void)u; if (progress_hook) progress_hook(f); }

#ifdef __wasm__
/* In WebAssembly the clock comes from the page (performance.now()), so the
   module imports nothing with a 64-bit integer in its signature: WebViews and
   browsers older than Chrome 85 cannot pass those to JavaScript. */
__attribute__((import_module("env"), import_name("js_now_ms"))) double js_now_ms(void);
static double now_ms(void) { return js_now_ms(); }
#else
static double now_ms(void) {
  struct timespec ts;
  clock_gettime(CLOCK_MONOTONIC, &ts);
  return ts.tv_sec * 1000.0 + ts.tv_nsec / 1e6;
}
#endif
static char *bench(const double *a, int n, const uint8_t *data, size_t dlen) {
  int kind = n > 0 ? (int)a[0] : 0, size = n > 1 ? (int)a[1] : 4096, reps = n > 2 ? (int)a[2] : 100;
  if (reps < 1) reps = 1;
  if (reps > 100000) reps = 100000;
  jw_t w; jw_init(&w); jw_obj(&w); jw_kb(&w, "ok", 1);
  double t0 = now_ms(), chk = 0;
  if (kind == 0) { /* real FFT power spectrum */
    if (!psl_is_pow2(size)) size = 4096;
    psl_fft *f = psl_fft_create(size);
    double *x = calloc((size_t)size, sizeof(double)), *pw = calloc((size_t)size / 2 + 1, sizeof(double)),
           *r = calloc((size_t)size, sizeof(double)), *im = calloc((size_t)size, sizeof(double));
    if (!f || !x || !pw || !r || !im) { psl_fft_destroy(f); free(x); free(pw); free(r); free(im); jw_free(&w); return err("out of memory"); }
    for (int i = 0; i < size; i++) x[i] = sin(i * 0.1) + 0.5 * sin(i * 0.37);
    t0 = now_ms();
    for (int k = 0; k < reps; k++) { psl_fft_power(f, x, pw, r, im); chk += pw[k % (size / 2)]; }
    psl_fft_destroy(f); free(x); free(pw); free(r); free(im);
    jw_ks(&w, "kind", "fft");
  } else if (kind == 1) { /* correlation matrix of size x 20 random variables */
    int p = 20, m = size < 10 ? 10 : size;
    double *X = malloc(sizeof(double) * (size_t)m * p);
    if (!X) { jw_free(&w); return err("out of memory"); }
    uint32_t s = 12345;
    for (int i = 0; i < m * p; i++) { s = s * 1664525u + 1013904223u; X[i] = (s >> 8) / 16777216.0; }
    t0 = now_ms();
    for (int k = 0; k < reps; k++) { char *o = psl_stats_corr(X, (size_t)m, (size_t)p, k % 2, 0, 3, 0); chk += o ? strlen(o) : 0; free(o); }
    free(X);
    jw_ks(&w, "kind", "correlation");
  } else if (kind == 2 || kind == 3) {
    /* 2: decode + full analysis of `size` seconds of 48 kHz pink noise as a
     *    16-bit WAV (default settings); 3: live analysis of the same audio fed
     *    in 4800-sample (100 ms) blocks with one snapshot per block. */
    double secs = size < 1 ? 1 : size > 600 ? 600 : size, sp[2] = { 0.1, 7 };
    size_t frames = 0; char desc[128];
    float *pcm = psl_signal_generate(4, 48000, secs, 1, sp, 2, &frames, desc, sizeof desc);
    size_t wl = 0; uint8_t *wav = pcm ? psl_wav_write(pcm, frames, 1, 48000, 16, &wl) : NULL;
    if (!pcm || !wav) { free(pcm); free(wav); jw_free(&w); return err("out of memory"); }
    psl_params P; psl_params_default(&P);
    t0 = now_ms();
    for (int k = 0; k < reps; k++) {
      if (kind == 2) {
        char e[128]; psl_decoder *d = psl_decoder_open(wav, wl, e, sizeof e);
        if (!d) break;
        char *o = psl_analyze(d, &P, NULL, NULL, NULL); chk += o ? strlen(o) : 0; free(o); psl_decoder_close(d);
      } else {
        psl_live *L = psl_live_create(48000, &P, 0.1);
        for (size_t i = 0; i + 4800 <= frames; i += 4800) { psl_live_feed(L, pcm + i, 4800); char *o = psl_live_snapshot(L); chk += o ? strlen(o) : 0; free(o); }
        psl_live_destroy(L);
      }
    }
    free(pcm); free(wav);
    jw_ks(&w, "kind", kind == 2 ? "analysis" : "live"); jw_knf(&w, "audio_seconds", secs, 3);
    if (kind == 3) jw_ki(&w, "snapshots_per_rep", (long long)(frames / 4800));
  } else if (kind == 4) { /* decode the given file (MP3 or WAV) to float PCM, reps times */
    if (!data || !dlen) { jw_free(&w); return err("benchmark 4 needs a file"); }
    float *buf = malloc(sizeof(float) * 8192 * 8); size_t total = 0;
    t0 = now_ms();
    for (int k = 0; k < reps; k++) {
      char e[128]; psl_decoder *d = psl_decoder_open(data, dlen, e, sizeof e);
      if (!d) { free(buf); jw_free(&w); return err(e); }
      size_t got; while ((got = psl_decoder_read(d, buf, 8192)) > 0) { total += got; chk += buf[0]; }
      psl_decoder_close(d);
    }
    free(buf);
    jw_ks(&w, "kind", "decode"); jw_ki(&w, "frames_per_rep", (long long)(total / (size_t)reps));
  } else {
    jw_free(&w); return err("unknown benchmark kind");
  }
  double el = now_ms() - t0;
  jw_ki(&w, "size", size); jw_ki(&w, "reps", reps); jw_knf(&w, "total_ms", el, 4); jw_knf(&w, "per_rep_ms", el / reps, 6);
  jw_knf(&w, "checksum", chk, 3);
  jw_end_obj(&w);
  return jw_finish(&w);
}

char *psl_dispatch(int op, int64_t handle, const double *a, int na, const uint8_t *data, size_t nd) {
  char e[256] = "";
  switch (op) {
    case PSL_OP_VERSION: {
      jw_t w; jw_init(&w); jw_obj(&w); jw_kb(&w, "ok", 1);
      jw_ks(&w, "app_version", PSL_APP_VERSION); jw_ks(&w, "algorithm_version", PSL_ALGO_VERSION); jw_ks(&w, "stats_version", PSL_STATS_VERSION);
#ifdef __wasm__
      jw_ks(&w, "build", "wasm32");
#elif defined(__ANDROID__)
      jw_ks(&w, "build", "android-ndk");
#else
      jw_ks(&w, "build", "native");
#endif
      jw_end_obj(&w); return jw_finish(&w);
    }
    case PSL_OP_DECODE_OPEN: {
      psl_decoder *d = psl_decoder_open(data, nd, e, sizeof e);
      if (!d) return err(e[0] ? e : "could not open file");
      int64_t h = put_slot(1, d);
      if (h < 0) { psl_decoder_close(d); return err("too many open files; close some first"); }
      return open_result(h, d);
    }
    case PSL_OP_DECODE_CLOSE: {
      psl_decoder *d = get_slot(handle, 1);
      if (!d) return err("no such file handle");
      LOCK(); slots[handle].kind = 0; slots[handle].p = NULL; UNLOCK(); psl_decoder_close(d);
      return strdup("{\"ok\":true}");
    }
    case PSL_OP_INFO: {
      psl_decoder *d = get_slot(handle, 1);
      if (!d) return err("no such file handle");
      return open_result(handle, d);
    }
    case PSL_OP_ANALYZE: {
      psl_decoder *d = get_slot(handle, 1);
      if (!d) return err("no such file handle");
      psl_params p; psl_params_from_array(&p, a, na);
      cancel_flag = 0;
      return psl_analyze(d, &p, prog_adapter, NULL, &cancel_flag);
    }
    case PSL_OP_GET_BYTES: {
      psl_decoder *d = get_slot(handle, 1);
      if (!d) return err("no such file handle");
      size_t n; const uint8_t *b = psl_decoder_bytes(d, &n);
      jw_t w; jw_init(&w); jw_obj(&w); jw_kb(&w, "ok", 1); jw_ki(&w, "bytes", (long long)n); jw_key(&w, "b64"); jw_b64(&w, b, n); jw_end_obj(&w);
      return jw_finish(&w);
    }
    case PSL_OP_SIGNAL: {
      if (na < 5) return err("signal needs type, fs, duration, channels, format");
      size_t frames; char desc[64];
      float *x = psl_signal_generate((int)a[0], a[1], a[2], (int)a[3], a + 5, na - 5, &frames, desc, sizeof desc);
      if (!x) return err("out of memory");
      int ch = ((int)a[0] == 10) ? 2 : ((int)a[3] == 2 ? 2 : 1);
      size_t len; uint8_t *wav = psl_wav_write(x, frames, ch, (int)a[1], (int)a[4], &len);
      free(x);
      if (!wav) return err("out of memory");
      psl_decoder *d = psl_decoder_open(wav, len, e, sizeof e);
      free(wav);
      if (!d) return err(e);
      int64_t h = put_slot(1, d);
      if (h < 0) { psl_decoder_close(d); return err("too many open files"); }
      return open_result(h, d);
    }
    case PSL_OP_WAV_ENCODE: {
      if (na < 3) return err("wav encode needs fs, channels, format");
      int ch = (int)a[1];
      if (ch < 1) ch = 1;
      size_t frames = nd / sizeof(float) / (size_t)ch, len;
      float *x = (float *)malloc(frames * (size_t)ch * sizeof(float) + 1);
      if (!x) return err("out of memory");
      memcpy(x, data, frames * (size_t)ch * sizeof(float));
      uint8_t *wav = psl_wav_write(x, frames, ch, (int)a[0], (int)a[2], &len);
      free(x);
      if (!wav) return err("out of memory");
      jw_t w; jw_init(&w); jw_obj(&w); jw_kb(&w, "ok", 1); jw_key(&w, "b64"); jw_b64(&w, wav, len); jw_end_obj(&w);
      free(wav);
      return jw_finish(&w);
    }
    case PSL_OP_LIVE_CREATE: {
      if (na < 2) return err("live needs fs and update interval");
      psl_params p; psl_params_from_array(&p, a + 2, na - 2);
      psl_live *L = psl_live_create(a[0], &p, a[1]);
      if (!L) return err("out of memory");
      int64_t h = put_slot(2, L);
      if (h < 0) { psl_live_destroy(L); return err("too many handles"); }
      char b[64]; snprintf(b, sizeof b, "{\"ok\":true,\"handle\":%lld}", (long long)h); return strdup(b);
    }
    case PSL_OP_LIVE_FEED: {
      psl_live *L = get_slot(handle, 2);
      if (!L) return err("no such live handle");
      psl_live_feed(L, (const float *)(const void *)data, nd / sizeof(float));
      return strdup("{\"ok\":true}");
    }
    case PSL_OP_LIVE_SNAPSHOT: { psl_live *L = get_slot(handle, 2); if (!L) return err("no such live handle"); return psl_live_snapshot(L); }
    case PSL_OP_LIVE_RESET: { psl_live *L = get_slot(handle, 2); if (!L) return err("no such live handle"); psl_live_reset(L); return strdup("{\"ok\":true}"); }
    case PSL_OP_LIVE_DESTROY: {
      psl_live *L = get_slot(handle, 2); if (!L) return err("no such live handle");
      LOCK(); slots[handle].kind = 0; slots[handle].p = NULL; UNLOCK(); psl_live_destroy(L); return strdup("{\"ok\":true}");
    }
    case PSL_OP_STATS_DESCRIBE: return psl_stats_describe(a, (size_t)(na > 0 ? na : 0));
    case PSL_OP_STATS_CORR: {
      if (na < 6) return err("correlation needs n, p, method, listwise, correction, repeated");
      size_t n = (size_t)a[0], p = (size_t)a[1];
      if ((size_t)na < 6 + n * p) return err("not enough data values");
      return psl_stats_corr(a + 6, n, p, (int)a[2], (int)a[3], (int)a[4], (int)a[5]);
    }
    case PSL_OP_STATS_REGRESS: {
      if (na < 2) return err("regression needs n");
      size_t n = (size_t)a[0];
      if ((size_t)na < 2 + 2 * n) return err("not enough data values");
      return psl_stats_regress(a + 2, a + 2 + n, n, (int)a[1]);
    }
    case PSL_OP_STATS_GROUPS: {
      if (na < 2) return err("group comparison needs n");
      size_t n = (size_t)a[0];
      if ((size_t)na < 2 + 2 * n) return err("not enough data values");
      return psl_stats_groups(a + 2, a + 2 + n, n, (int)a[1]);
    }
    case PSL_OP_STATS_PCA: {
      if (na < 3) return err("PCA needs n, p, standardize");
      size_t n = (size_t)a[0], p = (size_t)a[1];
      if ((size_t)na < 3 + n * p) return err("not enough data values");
      return psl_stats_pca(a + 3, n, p, (int)a[2]);
    }
    case PSL_OP_BENCH: return bench(a, na, data, nd);
    case PSL_OP_LIVE_WAV: return err("recording is written by the host app, not the engine");
  }
  return err("unknown operation");
}
