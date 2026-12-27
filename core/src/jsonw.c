/* Minimal streaming JSON writer. Non-finite numbers are written as null. */
#include "psl_internal.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>


static void grow(jw_t *w, size_t add) {
  if (w->oom) return;
  if (w->len + add + 1 > w->cap) {
    size_t nc = w->cap ? w->cap : 1024;
    while (nc < w->len + add + 1) nc *= 2;
    char *ns = (char *)realloc(w->s, nc);
    if (!ns) { w->oom = 1; return; }
    w->s = ns; w->cap = nc;
  }
}
static void put(jw_t *w, const char *s, size_t n) {
  grow(w, n);
  if (w->oom) return;
  memcpy(w->s + w->len, s, n);
  w->len += n;
  w->s[w->len] = 0;
}
static void putc_(jw_t *w, char c) { put(w, &c, 1); }

void jw_init(jw_t *w) {
  memset(w, 0, sizeof(*w));
  grow(w, 1024);
  if (w->s) w->s[0] = 0;
  w->first[0] = 1;
}
char *jw_finish(jw_t *w) {
  if (w->oom) { free(w->s); w->s = NULL; return strdup("{\"error\":\"out of memory while writing result\"}"); }
  char *s = w->s; w->s = NULL; return s;
}
void jw_free(jw_t *w) { free(w->s); w->s = NULL; }

/* need_comma is used as "after key" flag for this writer */
static void pre_value(jw_t *w) {
  if (w->need_comma) { w->need_comma = 0; return; } /* value follows key */
  if (w->depth > 0) {
    if (!w->first[w->depth]) putc_(w, ',');
    w->first[w->depth] = 0;
  }
}
void jw_obj(jw_t *w) { pre_value(w); putc_(w, '{'); if (w->depth < 63) w->depth++; w->first[w->depth] = 1; }
void jw_end_obj(jw_t *w) { putc_(w, '}'); if (w->depth > 0) w->depth--; }
void jw_arr(jw_t *w) { pre_value(w); putc_(w, '['); if (w->depth < 63) w->depth++; w->first[w->depth] = 1; }
void jw_end_arr(jw_t *w) { putc_(w, ']'); if (w->depth > 0) w->depth--; }

static void put_str(jw_t *w, const char *v) {
  putc_(w, '"');
  for (const unsigned char *p = (const unsigned char *)v; *p; p++) {
    unsigned char c = *p;
    if (c == '"') put(w, "\\\"", 2);
    else if (c == '\\') put(w, "\\\\", 2);
    else if (c == '\n') put(w, "\\n", 2);
    else if (c == '\r') put(w, "\\r", 2);
    else if (c == '\t') put(w, "\\t", 2);
    else if (c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); put(w, b, 6); }
    else putc_(w, (char)c);
  }
  putc_(w, '"');
}
void jw_key(jw_t *w, const char *k) {
  if (!w->first[w->depth]) putc_(w, ',');
  w->first[w->depth] = 0;
  put_str(w, k);
  putc_(w, ':');
  w->need_comma = 1;
}
void jw_null(jw_t *w) { pre_value(w); put(w, "null", 4); }
void jw_numf(jw_t *w, double v, int decimals) {
  if (!isfinite(v)) { jw_null(w); return; }
  pre_value(w);
  char b[64];
  int n;
  if (decimals < 0) n = snprintf(b, sizeof b, "%.10g", v);
  else {
    double a = fabs(v);
    if (a != 0 && (a < 1e-4 || a >= 1e12)) n = snprintf(b, sizeof b, "%.*e", decimals > 2 ? decimals : 3, v);
    else n = snprintf(b, sizeof b, "%.*f", decimals, v);
    /* trim trailing zeros for compactness */
    if (strchr(b, '.') && !strchr(b, 'e')) {
      while (n > 1 && b[n - 1] == '0') b[--n] = 0;
      if (n > 1 && b[n - 1] == '.') b[--n] = 0;
    }
    if (strcmp(b, "-0") == 0) { b[0] = '0'; b[1] = 0; n = 1; }
  }
  put(w, b, (size_t)n);
}
void jw_num(jw_t *w, double v) { jw_numf(w, v, -1); }
void jw_int(jw_t *w, long long v) { pre_value(w); char b[32]; int n = snprintf(b, sizeof b, "%lld", v); put(w, b, (size_t)n); }
void jw_str(jw_t *w, const char *v) { pre_value(w); put_str(w, v ? v : ""); }
void jw_bool(jw_t *w, int v) { pre_value(w); if (v) put(w, "true", 4); else put(w, "false", 5); }
void jw_raw(jw_t *w, const char *raw) { pre_value(w); put(w, raw, strlen(raw)); }
void jw_kn(jw_t *w, const char *k, double v) { jw_key(w, k); jw_num(w, v); }
void jw_knf(jw_t *w, const char *k, double v, int d) { jw_key(w, k); jw_numf(w, v, d); }
void jw_ki(jw_t *w, const char *k, long long v) { jw_key(w, k); jw_int(w, v); }
void jw_ks(jw_t *w, const char *k, const char *v) { jw_key(w, k); jw_str(w, v); }
void jw_kb(jw_t *w, const char *k, int v) { jw_key(w, k); jw_bool(w, v); }
void jw_knull(jw_t *w, const char *k) { jw_key(w, k); jw_null(w); }
void jw_num_array(jw_t *w, const double *v, size_t n, int d) {
  jw_arr(w);
  for (size_t i = 0; i < n; i++) jw_numf(w, v[i], d);
  jw_end_arr(w);
}
void jw_float_array(jw_t *w, const float *v, size_t n, int d) {
  jw_arr(w);
  for (size_t i = 0; i < n; i++) jw_numf(w, (double)v[i], d);
  jw_end_arr(w);
}
void jw_b64(jw_t *w, const uint8_t *data, size_t n) {
  static const char T[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  pre_value(w);
  putc_(w, '"');
  grow(w, (n + 2) / 3 * 4 + 2);
  if (w->oom) return;
  char *o = w->s + w->len;
  size_t i = 0;
  for (; i + 2 < n; i += 3) {
    uint32_t v = ((uint32_t)data[i] << 16) | ((uint32_t)data[i + 1] << 8) | data[i + 2];
    *o++ = T[v >> 18]; *o++ = T[(v >> 12) & 63]; *o++ = T[(v >> 6) & 63]; *o++ = T[v & 63];
  }
  if (i < n) {
    uint32_t v = (uint32_t)data[i] << 16;
    if (i + 1 < n) v |= (uint32_t)data[i + 1] << 8;
    *o++ = T[v >> 18]; *o++ = T[(v >> 12) & 63];
    *o++ = (i + 1 < n) ? T[(v >> 6) & 63] : '=';
    *o++ = '=';
  }
  w->len = (size_t)(o - w->s);
  w->s[w->len] = 0;
  putc_(w, '"');
}
void jw_feature(jw_t *w, const char *key, double v, const char *unit, const char *status,
                const char *why, int decimals) {
  jw_key(w, key);
  jw_obj(w);
  jw_knf(w, "v", v, decimals);
  if (unit && *unit) jw_ks(w, "u", unit);
  if (!isfinite(v) && (!status || strcmp(status, "ok") == 0)) status = "na";
  jw_ks(w, "s", status ? status : "ok");
  if (why && *why) jw_ks(w, "why", why);
  jw_end_obj(w);
}
