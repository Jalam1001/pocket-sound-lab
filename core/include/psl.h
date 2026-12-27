/* Pocket Sound Lab - public engine interface.
 * One entry point, psl_dispatch, is wrapped by JNI on Android and exported
 * from the WebAssembly module in the browser, so both apps call exactly the
 * same code with the same arguments. */
#ifndef PSL_H
#define PSL_H
#include <stddef.h>
#include <stdint.h>

#define PSL_APP_VERSION "0.1.0"
#define PSL_ALGO_VERSION "1.0.0"   /* bump when any numeric definition changes */
#define PSL_STATS_VERSION "1.0.0"

enum psl_op {
  PSL_OP_VERSION = 0,
  PSL_OP_DECODE_OPEN = 1,     /* data = file bytes -> {"handle":..,"info":{..}} */
  PSL_OP_DECODE_CLOSE = 2,    /* handle */
  PSL_OP_ANALYZE = 3,         /* handle, args = params array */
  PSL_OP_INFO = 4,            /* handle */
  PSL_OP_LIVE_CREATE = 5,     /* args = [fs, update_s, params...] */
  PSL_OP_LIVE_FEED = 6,       /* handle, data = float32 mono samples */
  PSL_OP_LIVE_SNAPSHOT = 7,   /* handle */
  PSL_OP_LIVE_RESET = 8,      /* handle */
  PSL_OP_LIVE_DESTROY = 9,    /* handle */
  PSL_OP_STATS_DESCRIBE = 10, /* args = values (NaN = missing) */
  PSL_OP_STATS_CORR = 11,     /* args = [n,p,method,listwise,correction,repeated, X row-major] */
  PSL_OP_STATS_REGRESS = 12,  /* args = [n,repeated, x..., y...] */
  PSL_OP_STATS_GROUPS = 13,   /* args = [n,repeated, y..., g...] */
  PSL_OP_STATS_PCA = 14,      /* args = [n,p,standardize, X row-major] */
  PSL_OP_SIGNAL = 15,         /* args = [type, fs, dur, channels, wavfmt, p...] -> decoder handle */
  PSL_OP_GET_BYTES = 16,      /* handle -> {"b64":...} original file bytes */
  PSL_OP_BENCH = 17,          /* args = [kind, n, reps] -> timing measured inside the engine */
  PSL_OP_WAV_ENCODE = 18,     /* args = [fs, channels, fmt], data = float32 interleaved -> {"b64"} */
  PSL_OP_LIVE_WAV = 19        /* handle -> recorded samples as WAV (if recording enabled) */
};

#ifdef __cplusplus
extern "C" {
#endif
/* Returns a malloc'd, NUL-terminated JSON string. Free with psl_free. */
char *psl_dispatch(int op, int64_t handle, const double *args, int nargs,
                   const uint8_t *data, size_t ndata);
void psl_free(void *p);
/* Optional progress hook (set by the host). fraction in [0,1]. */
void psl_set_progress_hook(void (*fn)(double fraction));
/* Cooperative cancel flag checked by long loops. */
void psl_request_cancel(int on);
#ifdef __cplusplus
}
#endif
#endif
