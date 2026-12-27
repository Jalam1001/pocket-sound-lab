/* Command-line front end to the engine (host build), used by the validation
 * suite and benchmarks. Every command goes through psl_dispatch, exactly as
 * the apps do.
 *   psl_cli analyze FILE [param ...]       -> analysis JSON
 *   psl_cli info FILE                      -> metadata JSON
 *   psl_cli gen TYPE FS DUR CH FMT OUT [p] -> writes a test-signal WAV
 *   psl_cli stats OP CSV [opts ...]        -> statistics JSON (numeric CSV, NaN/empty = missing)
 *   psl_cli bench KIND SIZE REPS            */
#include "../core/include/psl.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <time.h>
static uint8_t *slurp(const char *f, size_t *n) {
  FILE *fp = fopen(f, "rb"); if (!fp) { perror(f); exit(2); }
  fseek(fp, 0, SEEK_END); long l = ftell(fp); fseek(fp, 0, SEEK_SET);
  uint8_t *b = malloc((size_t)l + 1); if (fread(b, 1, (size_t)l, fp) != (size_t)l) { perror("read"); exit(2); } fclose(fp); *n = (size_t)l; return b;
}
static int64_t handle_of(const char *json) { const char *h = strstr(json, "\"handle\":"); return h ? atoll(h + 9) : -1; }
static int b64v(int c) { if (c >= 'A' && c <= 'Z') return c - 'A'; if (c >= 'a' && c <= 'z') return c - 'a' + 26; if (c >= '0' && c <= '9') return c - '0' + 52; if (c == '+') return 62; if (c == '/') return 63; return -1; }
int main(int argc, char **argv) {
  if (argc < 2) { fprintf(stderr, "usage: see source\n"); return 1; }
  const char *cmd = argv[1];
  if (!strcmp(cmd, "analyze") || !strcmp(cmd, "info")) {
    size_t n; uint8_t *b = slurp(argv[2], &n);
    char *o = psl_dispatch(PSL_OP_DECODE_OPEN, 0, NULL, 0, b, n); free(b);
    int64_t h = handle_of(o);
    if (h < 0 || !strcmp(cmd, "info")) { puts(o); return h < 0; }
    psl_free(o);
    double a[64]; int na = 0;
    for (int i = 3; i < argc && na < 64; i++) a[na++] = atof(argv[i]);
    o = psl_dispatch(PSL_OP_ANALYZE, h, a, na, NULL, 0);
    puts(o); psl_free(o); return 0;
  }
  if (!strcmp(cmd, "decodebench")) { /* decodebench FILE REPS */
    size_t n; uint8_t *b = slurp(argv[2], &n); double a[3] = { 4, 0, argc > 3 ? atof(argv[3]) : 10 };
    char *o = psl_dispatch(PSL_OP_BENCH, 0, a, 3, b, n); puts(o); psl_free(o); free(b); return 0;
  }
  if (!strcmp(cmd, "batch")) { /* batch FILE... : open + analyse each file in this process, report times */
    struct timespec a0, a1, a2; double dec = 0, ana = 0;
    printf("{\"ok\":true,\"files\":[");
    for (int i = 2; i < argc; i++) {
      size_t n; uint8_t *b = slurp(argv[i], &n);
      clock_gettime(CLOCK_MONOTONIC, &a0);
      char *o = psl_dispatch(PSL_OP_DECODE_OPEN, 0, NULL, 0, b, n); free(b);
      int64_t h = handle_of(o); psl_free(o);
      clock_gettime(CLOCK_MONOTONIC, &a1);
      o = psl_dispatch(PSL_OP_ANALYZE, h, NULL, 0, NULL, 0); size_t L = strlen(o); psl_free(o);
      clock_gettime(CLOCK_MONOTONIC, &a2);
      o = psl_dispatch(PSL_OP_DECODE_CLOSE, h, NULL, 0, NULL, 0); psl_free(o);
      double d1 = (a1.tv_sec - a0.tv_sec) * 1e3 + (a1.tv_nsec - a0.tv_nsec) / 1e6, d2 = (a2.tv_sec - a1.tv_sec) * 1e3 + (a2.tv_nsec - a1.tv_nsec) / 1e6;
      dec += d1; ana += d2;
      printf("%s{\"file\":\"%s\",\"open_ms\":%.3f,\"analyze_ms\":%.3f,\"json_bytes\":%zu}", i > 2 ? "," : "", argv[i], d1, d2, L);
    }
    printf("],\"open_ms\":%.3f,\"analyze_ms\":%.3f}\n", dec, ana); return 0;
  }
  if (!strcmp(cmd, "gen")) {
    double a[64]; int na = 0;
    for (int i = 2; i < 7; i++) a[na++] = atof(argv[i]);
    for (int i = 8; i < argc && na < 64; i++) a[na++] = atof(argv[i]);
    char *o = psl_dispatch(PSL_OP_SIGNAL, 0, a, na, NULL, 0);
    int64_t h = handle_of(o); if (h < 0) { puts(o); return 1; } psl_free(o);
    o = psl_dispatch(PSL_OP_GET_BYTES, h, NULL, 0, NULL, 0);
    char *s = strstr(o, "\"b64\":\"") + 7; FILE *fp = fopen(argv[7], "wb");
    int acc = 0, bits = 0;
    for (; *s && *s != '"'; s++) { int v = b64v(*s); if (v < 0) continue; acc = (acc << 6) | v; bits += 6; if (bits >= 8) { bits -= 8; fputc((acc >> bits) & 255, fp); } }
    fclose(fp); psl_free(o); return 0;
  }
  if (!strcmp(cmd, "stats")) {
    const char *op = argv[2]; size_t n; uint8_t *b = slurp(argv[3], &n);
    /* parse CSV of numbers: rows x cols */
    double *v = malloc(sizeof(double) * (n + 8)); size_t cnt = 0, rows = 0, cols = 0, cur = 0;
    char *t = (char *)b; t[n] = 0; char *p = t;
    while (*p) {
      char *e = p; while (*e && *e != ',' && *e != '\n' && *e != '\r') e++;
      char c = *e; *e = 0;
      v[cnt++] = (*p == 0 || !strcmp(p, "NaN") || !strcmp(p, "nan")) ? NAN : atof(p); cur++;
      if (c == ',') p = e + 1;
      else { if (cur) { rows++; cols = cur; cur = 0; } p = e + (c ? 1 : 0); while (*p == '\n' || *p == '\r') p++; }
    }
    double *a = malloc(sizeof(double) * (cnt + 16)); int na = 0; int opn;
    if (!strcmp(op, "describe")) { opn = PSL_OP_STATS_DESCRIBE; for (size_t i = 0; i < cnt; i++) a[na++] = v[i]; }
    else if (!strcmp(op, "corr")) { opn = PSL_OP_STATS_CORR; a[na++] = rows; a[na++] = cols; for (int i = 4; i < 8; i++) a[na++] = argc > i ? atof(argv[i]) : 0; for (size_t i = 0; i < cnt; i++) a[na++] = v[i]; }
    else if (!strcmp(op, "regress") || !strcmp(op, "groups")) {
      opn = !strcmp(op, "regress") ? PSL_OP_STATS_REGRESS : PSL_OP_STATS_GROUPS; a[na++] = rows; a[na++] = argc > 4 ? atof(argv[4]) : 0;
      for (size_t i = 0; i < rows; i++) a[na++] = v[i * cols];
      for (size_t i = 0; i < rows; i++) a[na++] = v[i * cols + 1];
    } else if (!strcmp(op, "pca")) { opn = PSL_OP_STATS_PCA; a[na++] = rows; a[na++] = cols; a[na++] = argc > 4 ? atof(argv[4]) : 1; for (size_t i = 0; i < cnt; i++) a[na++] = v[i]; }
    else { fprintf(stderr, "unknown stats op\n"); return 1; }
    char *o = psl_dispatch(opn, 0, a, na, NULL, 0); puts(o); psl_free(o); return 0;
  }
  if (!strcmp(cmd, "bench")) { double a[3] = {atof(argv[2]), atof(argv[3]), atof(argv[4])}; char *o = psl_dispatch(PSL_OP_BENCH, 0, a, 3, NULL, 0); puts(o); psl_free(o); return 0; }
  if (!strcmp(cmd, "version")) { char *o = psl_dispatch(0, 0, NULL, 0, NULL, 0); puts(o); return 0; }
  fprintf(stderr, "unknown command\n"); return 1;
}
