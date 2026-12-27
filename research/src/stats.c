/* Research statistics engine: descriptive statistics, correlation (Pearson,
 * Spearman) with confidence intervals and multiple-comparison correction,
 * simple linear regression with diagnostics, group comparisons (Welch t,
 * Mann-Whitney U, one-way ANOVA, Kruskal-Wallis, Brown-Forsythe) with effect
 * sizes, and principal component analysis. Missing values are NaN.
 * Methods and references: docs/STATISTICS.md. */
#include "../../core/src/psl_internal.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>

/* ---------- special functions ---------- */
static double betacf(double a, double b, double x) {
  const double FPMIN = 1e-300, EPS = 1e-15;
  double qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
  if (fabs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  double h = d;
  for (int m = 1; m <= 1000; m++) {
    int m2 = 2 * m;
    double aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (fabs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (fabs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (fabs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (fabs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    double del = d * c;
    h *= del;
    if (fabs(del - 1) < EPS) break;
  }
  return h;
}
static double ibeta(double a, double b, double x) { /* regularised incomplete beta I_x(a,b) */
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  double lbt = lgamma(a + b) - lgamma(a) - lgamma(b) + a * log(x) + b * log1p(-x);
  double bt = exp(lbt);
  if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
  return 1 - bt * betacf(b, a, 1 - x) / b;
}
static double gammaq(double a, double x) { /* regularised upper incomplete gamma Q(a,x) */
  if (x <= 0) return 1;
  if (x < a + 1) {
    double ap = a, sum = 1 / a, del = sum;
    for (int n = 0; n < 2000; n++) { ap += 1; del *= x / ap; sum += del; if (fabs(del) < fabs(sum) * 1e-15) break; }
    return 1 - sum * exp(-x + a * log(x) - lgamma(a));
  }
  double b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
  for (int i = 1; i < 2000; i++) {
    double an = -i * (i - a);
    b += 2;
    d = an * d + b; if (fabs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (fabs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    double del = d * c;
    h *= del;
    if (fabs(del - 1) < 1e-15) break;
  }
  return exp(-x + a * log(x) - lgamma(a)) * h;
}
double psl_t_sf2(double t, double df) {
  if (!isfinite(t)) return isnan(t) ? NAN : 0.0;
  if (df <= 0) return NAN;
  return ibeta(df / 2, 0.5, df / (df + t * t));
}
static double t_cdf(double t, double df) {
  double p = 0.5 * psl_t_sf2(t, df);
  return t >= 0 ? 1 - p : p;
}
double psl_f_sf(double f, double d1, double d2) {
  if (!(f > 0)) return isnan(f) ? NAN : 1.0;
  if (!isfinite(f)) return 0;
  return ibeta(d2 / 2, d1 / 2, d2 / (d2 + d1 * f));
}
double psl_chi2_sf(double x, double k) { return x > 0 ? gammaq(k / 2, x / 2) : 1.0; }
double psl_norm_cdf(double z) { return 0.5 * erfc(-z / sqrt(2.0)); }
double psl_norm_ppf(double p) { /* Acklam's rational approximation + one Newton step */
  if (p <= 0) return -INFINITY;
  if (p >= 1) return INFINITY;
  static const double a[] = {-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00};
  static const double b[] = {-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01};
  static const double c[] = {-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00};
  static const double d[] = {7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00};
  double q, r, x;
  if (p < 0.02425) { q = sqrt(-2 * log(p)); x = (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
  else if (p > 1 - 0.02425) { q = sqrt(-2 * log(1 - p)); x = -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
  else { q = p - 0.5; r = q * q; x = (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1); }
  double e = psl_norm_cdf(x) - p, u = e * sqrt(2 * M_PI) * exp(x * x / 2);
  return x - u / (1 + x * u / 2);
}
double psl_t_ppf(double p, double df) {
  if (!(p > 0 && p < 1) || !(df > 0)) return NAN;
  double lo = -1e3, hi = 1e3;
  for (int i = 0; i < 200; i++) { double m = 0.5 * (lo + hi); if (t_cdf(m, df) < p) lo = m; else hi = m; if (hi - lo < 1e-12) break; }
  return 0.5 * (lo + hi);
}

/* ---------- helpers ---------- */
typedef struct { double v; size_t i; } vi_t;
static int cmp_vi(const void *a, const void *b) { double x = ((const vi_t *)a)->v, y = ((const vi_t *)b)->v; return (x > y) - (x < y); }
/* average ranks (1-based), returns tie correction sum of (t^3 - t) */
static double rankdata(const double *x, size_t n, double *r) {
  vi_t *t = (vi_t *)malloc(n * sizeof(vi_t));
  if (!t) return NAN;
  for (size_t i = 0; i < n; i++) { t[i].v = x[i]; t[i].i = i; }
  qsort(t, n, sizeof(vi_t), cmp_vi);
  double tie = 0;
  for (size_t i = 0; i < n;) {
    size_t j = i;
    while (j + 1 < n && t[j + 1].v == t[i].v) j++;
    double avg = (i + j) / 2.0 + 1;
    for (size_t k = i; k <= j; k++) r[t[k].i] = avg;
    double c = (double)(j - i + 1);
    tie += c * c * c - c;
    i = j + 1;
  }
  free(t);
  return tie;
}
static double mean_of(const double *x, size_t n) { double s = 0; for (size_t i = 0; i < n; i++) s += x[i]; return n ? s / n : NAN; }
static double var_of(const double *x, size_t n, double m) { double s = 0; for (size_t i = 0; i < n; i++) s += (x[i] - m) * (x[i] - m); return n > 1 ? s / (n - 1) : NAN; }
static void adjust_p(const double *p, size_t m, int method, double *out) {
  if (method == 0 || m == 0) { for (size_t i = 0; i < m; i++) out[i] = p[i]; return; }
  if (method == 1) { for (size_t i = 0; i < m; i++) out[i] = isfinite(p[i]) ? fmin(1, p[i] * m) : NAN; return; }
  vi_t *t = (vi_t *)malloc(m * sizeof(vi_t));
  size_t k = 0;
  for (size_t i = 0; i < m; i++) { out[i] = NAN; if (isfinite(p[i])) { t[k].v = p[i]; t[k].i = i; k++; } }
  qsort(t, k, sizeof(vi_t), cmp_vi);
  if (method == 2) { /* Holm */
    double run = 0;
    for (size_t j = 0; j < k; j++) { double a = fmin(1, (k - j) * t[j].v); if (a > run) run = a; out[t[j].i] = run; }
  } else { /* Benjamini-Hochberg */
    double run = 1;
    for (size_t j = k; j-- > 0;) { double a = fmin(1, t[j].v * k / (j + 1)); if (a < run) run = a; out[t[j].i] = run; }
  }
  free(t);
}
static const char *corr_name(int m) { return m == 1 ? "Holm" : m == 2 ? "Holm" : m == 3 ? "Benjamini-Hochberg" : "none"; }
static const char *adj_name(int m) { return m == 1 ? "Bonferroni" : m == 2 ? "Holm" : m == 3 ? "Benjamini-Hochberg (FDR)" : "none"; }

/* ---------- descriptive ---------- */
static void describe_into(jw_t *w, const double *x, size_t n_all) {
  size_t n = 0, miss = 0;
  double *v = (double *)malloc((n_all + 1) * sizeof(double));
  for (size_t i = 0; i < n_all; i++) { if (isfinite(x[i])) v[n++] = x[i]; else miss++; }
  jw_ki(w, "n", (long long)n); jw_ki(w, "missing", (long long)miss);
  if (n == 0) { jw_key(w, "warnings"); jw_arr(w); jw_str(w, "No values."); jw_end_arr(w); free(v); return; }
  double m = mean_of(v, n), var = var_of(v, n, m), sd = sqrt(var);
  qsort(v, n, sizeof(double), psl_cmp_double);
  double m2 = 0, m3 = 0, m4 = 0;
  for (size_t i = 0; i < n; i++) { double d = v[i] - m; m2 += d * d; m3 += d * d * d; m4 += d * d * d * d; }
  m2 /= n; m3 /= n; m4 /= n;
  double g1 = m2 > 0 ? m3 / pow(m2, 1.5) : NAN, g2 = m2 > 0 ? m4 / (m2 * m2) - 3 : NAN;
  double G1 = (n > 2 && isfinite(g1)) ? sqrt((double)n * (n - 1)) / (n - 2) * g1 : NAN;
  double G2 = (n > 3 && isfinite(g2)) ? ((double)(n - 1) / ((n - 2) * (n - 3))) * ((n + 1) * g2 + 6) : NAN;
  double q1 = psl_percentile_sorted(v, n, 25), q3 = psl_percentile_sorted(v, n, 75), iqr = q3 - q1;
  jw_knf(w, "mean", m, -1); jw_knf(w, "sd", sd, -1); jw_knf(w, "variance", var, -1);
  jw_knf(w, "se", n > 1 ? sd / sqrt((double)n) : NAN, -1);
  double tc = n > 1 ? psl_t_ppf(0.975, n - 1) : NAN;
  jw_knf(w, "ci95_lo", m - tc * sd / sqrt((double)n), -1); jw_knf(w, "ci95_hi", m + tc * sd / sqrt((double)n), -1);
  jw_knf(w, "min", v[0], -1); jw_knf(w, "max", v[n - 1], -1); jw_knf(w, "range", v[n - 1] - v[0], -1);
  jw_knf(w, "median", psl_percentile_sorted(v, n, 50), -1);
  static const double P[] = {5, 10, 25, 75, 90, 95};
  jw_key(w, "percentiles"); jw_obj(w);
  for (int i = 0; i < 6; i++) { char k[8]; snprintf(k, sizeof k, "p%d", (int)P[i]); jw_knf(w, k, psl_percentile_sorted(v, n, P[i]), -1); }
  jw_end_obj(w);
  jw_knf(w, "iqr", iqr, -1);
  jw_knf(w, "skewness", G1, -1); jw_knf(w, "excess_kurtosis", G2, -1);
  size_t out = 0;
  for (size_t i = 0; i < n; i++) if (v[i] < q1 - 1.5 * iqr || v[i] > q3 + 1.5 * iqr) out++;
  jw_ki(w, "outliers_tukey", (long long)out);
  jw_kb(w, "constant", !(sd > 0));
  /* histogram: Freedman-Diaconis width, 5 to 40 bins */
  int bins = 10;
  if (iqr > 0) { double h = 2 * iqr / cbrt((double)n); bins = (int)ceil((v[n - 1] - v[0]) / h); }
  if (bins < 5) bins = 5;
  if (bins > 40) bins = 40;
  jw_key(w, "histogram"); jw_obj(w);
  double lo = v[0], hi = v[n - 1];
  if (hi == lo) { lo -= 0.5; hi += 0.5; }
  jw_knf(w, "lo", lo, -1); jw_knf(w, "hi", hi, -1); jw_ki(w, "bins", bins);
  jw_key(w, "counts"); jw_arr(w);
  int *cnt = (int *)calloc((size_t)bins, sizeof(int));
  for (size_t i = 0; i < n; i++) { int b = (int)((v[i] - lo) / (hi - lo) * bins); if (b >= bins) b = bins - 1; if (b < 0) b = 0; cnt[b]++; }
  for (int b = 0; b < bins; b++) jw_int(w, cnt[b]);
  free(cnt);
  jw_end_arr(w); jw_end_obj(w);
  jw_key(w, "warnings"); jw_arr(w);
  if (n < 10) jw_str(w, "Fewer than 10 values: summary statistics are imprecise.");
  if (!(sd > 0)) jw_str(w, "All values are the same (constant variable).");
  if (miss) { char b[96]; snprintf(b, sizeof b, "%zu missing values were left out.", miss); jw_str(w, b); }
  if (out) { char b[128]; snprintf(b, sizeof b, "%zu values lie outside 1.5 x IQR (possible outliers).", out); jw_str(w, b); }
  if (isfinite(G1) && fabs(G1) > 1) jw_str(w, "Strongly skewed distribution: prefer medians and rank-based methods.");
  jw_end_arr(w);
  free(v);
}
char *psl_stats_describe(const double *x, size_t n) {
  jw_t w; jw_init(&w); jw_obj(&w); jw_kb(&w, "ok", 1); jw_ks(&w, "method", "descriptive statistics; sd uses n-1; percentiles by linear interpolation (Hyndman-Fan type 7)");
  describe_into(&w, x, n);
  jw_end_obj(&w); return jw_finish(&w);
}

/* ---------- correlation ---------- */
static void pair_corr(const double *x, const double *y, size_t n, int spearman, double *r, size_t *nn, int *const_flag) {
  double *a = (double *)malloc((n + 1) * sizeof(double)), *b = (double *)malloc((n + 1) * sizeof(double));
  size_t k = 0;
  for (size_t i = 0; i < n; i++) if (isfinite(x[i]) && isfinite(y[i])) { a[k] = x[i]; b[k] = y[i]; k++; }
  *nn = k; *r = NAN; *const_flag = 0;
  if (k >= 3) {
    if (spearman) {
      double *ra = (double *)malloc(k * sizeof(double)), *rb = (double *)malloc(k * sizeof(double));
      rankdata(a, k, ra); rankdata(b, k, rb);
      memcpy(a, ra, k * sizeof(double)); memcpy(b, rb, k * sizeof(double));
      free(ra); free(rb);
    }
    double ma = mean_of(a, k), mb = mean_of(b, k), sab = 0, saa = 0, sbb = 0;
    for (size_t i = 0; i < k; i++) { double da = a[i] - ma, db = b[i] - mb; sab += da * db; saa += da * da; sbb += db * db; }
    if (saa > 0 && sbb > 0) { *r = sab / sqrt(saa * sbb); if (*r > 1) *r = 1; if (*r < -1) *r = -1; }
    else *const_flag = 1;
  }
  free(a); free(b);
}
char *psl_stats_corr(const double *X, size_t n, size_t p, int method, int listwise, int correction, int repeated) {
  if (p < 2) return strdup("{\"ok\":false,\"error\":\"choose at least two variables\"}");
  if (p > 200) return strdup("{\"ok\":false,\"error\":\"at most 200 variables\"}");
  /* column-major copies; listwise deletion blanks incomplete rows */
  double *C = (double *)malloc(n * p * sizeof(double) + 1);
  size_t complete = 0;
  for (size_t i = 0; i < n; i++) {
    int ok = 1;
    for (size_t j = 0; j < p; j++) if (!isfinite(X[i * p + j])) ok = 0;
    complete += ok;
    for (size_t j = 0; j < p; j++) C[j * n + i] = (listwise && !ok) ? NAN : X[i * p + j];
  }
  size_t m = p * (p - 1) / 2, idx = 0;
  double *r = (double *)calloc(p * p, sizeof(double)), *pr = (double *)calloc(m + 1, sizeof(double)), *pa = (double *)calloc(m + 1, sizeof(double));
  size_t *nn = (size_t *)calloc(p * p, sizeof(size_t));
  int *cst = (int *)calloc(p, sizeof(int));
  double *lo = (double *)calloc(p * p, sizeof(double)), *hi = (double *)calloc(p * p, sizeof(double));
  size_t minn = (size_t)-1;
  for (size_t a = 0; a < p; a++) {
    r[a * p + a] = 1; lo[a * p + a] = hi[a * p + a] = 1;
    for (size_t b = a + 1; b < p; b++) {
      double rv; size_t k; int cf;
      pair_corr(C + a * n, C + b * n, n, method == 1, &rv, &k, &cf);
      if (cf) { double s = 0; size_t c2 = 0; (void)s; (void)c2; cst[a] |= 1; cst[b] |= 1; }
      r[a * p + b] = r[b * p + a] = rv;
      nn[a * p + b] = nn[b * p + a] = k;
      if (k < minn) minn = k;
      double pv = NAN;
      if (isfinite(rv) && k >= 3) {
        if (fabs(rv) >= 1) pv = 0;
        else { double t = rv * sqrt((k - 2) / (1 - rv * rv)); pv = psl_t_sf2(t, (double)k - 2); }
      }
      pr[idx++] = pv;
      double cl = NAN, ch = NAN;
      if (isfinite(rv) && k > 3 && fabs(rv) < 1) {
        double z = atanh(rv), se = (method == 1) ? sqrt(1.06 / (k - 3)) : 1.0 / sqrt((double)k - 3);
        cl = tanh(z - 1.959963984540054 * se); ch = tanh(z + 1.959963984540054 * se);
      }
      lo[a * p + b] = lo[b * p + a] = cl; hi[a * p + b] = hi[b * p + a] = ch;
    }
  }
  adjust_p(pr, m, correction, pa);
  jw_t w; jw_init(&w); jw_obj(&w); jw_kb(&w, "ok", 1);
  jw_ks(&w, "method", method == 1 ? "Spearman rank correlation (average ranks for ties)" : "Pearson product-moment correlation");
  jw_ks(&w, "p_value", method == 1 ? "t approximation with n-2 degrees of freedom" : "exact t test with n-2 degrees of freedom");
  jw_ks(&w, "ci", method == 1 ? "95% Fisher z interval with Fieller-Hartley-Pearson SE sqrt(1.06/(n-3))" : "95% Fisher z interval");
  jw_ks(&w, "missing", listwise ? "listwise deletion" : "pairwise deletion");
  jw_ks(&w, "correction", adj_name(correction));
  (void)corr_name;
  jw_ki(&w, "p", (long long)p); jw_ki(&w, "rows", (long long)n); jw_ki(&w, "complete_rows", (long long)complete);
  jw_ki(&w, "comparisons", (long long)m);
  jw_key(&w, "r"); jw_arr(&w); for (size_t a = 0; a < p; a++) jw_num_array(&w, r + a * p, p, -1); jw_end_arr(&w);
  jw_key(&w, "n"); jw_arr(&w); for (size_t a = 0; a < p; a++) { jw_arr(&w); for (size_t b = 0; b < p; b++) jw_int(&w, a == b ? 0 : (long long)nn[a * p + b]); jw_end_arr(&w); } jw_end_arr(&w);
  jw_key(&w, "ci_lo"); jw_arr(&w); for (size_t a = 0; a < p; a++) jw_num_array(&w, lo + a * p, p, -1); jw_end_arr(&w);
  jw_key(&w, "ci_hi"); jw_arr(&w); for (size_t a = 0; a < p; a++) jw_num_array(&w, hi + a * p, p, -1); jw_end_arr(&w);
  /* p matrices */
  double *Pm = (double *)calloc(p * p, sizeof(double)), *PAm = (double *)calloc(p * p, sizeof(double));
  idx = 0;
  for (size_t a = 0; a < p; a++) for (size_t b = a + 1; b < p; b++) { Pm[a * p + b] = Pm[b * p + a] = pr[idx]; PAm[a * p + b] = PAm[b * p + a] = pa[idx]; idx++; }
  for (size_t a = 0; a < p; a++) { Pm[a * p + a] = NAN; PAm[a * p + a] = NAN; }
  jw_key(&w, "p_raw"); jw_arr(&w); for (size_t a = 0; a < p; a++) jw_num_array(&w, Pm + a * p, p, -1); jw_end_arr(&w);
  jw_key(&w, "p_adj"); jw_arr(&w); for (size_t a = 0; a < p; a++) jw_num_array(&w, PAm + a * p, p, -1); jw_end_arr(&w);
  jw_key(&w, "constant"); jw_arr(&w); for (size_t a = 0; a < p; a++) jw_bool(&w, cst[a]); jw_end_arr(&w);
  jw_key(&w, "warnings"); jw_arr(&w);
  if (minn < 10) { char b[160]; snprintf(b, sizeof b, "Some pairs have fewer than 10 observations (smallest n = %zu): correlations are very uncertain.", minn == (size_t)-1 ? 0 : minn); jw_str(&w, b); }
  for (size_t a = 0; a < p; a++) if (cst[a]) { jw_str(&w, "At least one variable has no variation in some pairs; its correlations are undefined."); break; }
  if (repeated) jw_str(&w, "Several observations come from the same participant or recording, so they are not independent; p-values assume independence and are too small.");
  if (correction == 0 && m > 1) jw_str(&w, "No multiple-comparison correction: with many pairs some will look significant by chance.");
  jw_str(&w, "Correlation shows association, not cause. Check scatter plots for curved relationships and outliers.");
  jw_end_arr(&w);
  jw_end_obj(&w);
  free(C); free(r); free(pr); free(pa); free(nn); free(cst); free(lo); free(hi); free(Pm); free(PAm);
  return jw_finish(&w);
}

/* ---------- regression ---------- */
char *psl_stats_regress(const double *x0, const double *y0, size_t n0, int repeated) {
  double *x = (double *)malloc((n0 + 1) * sizeof(double)), *y = (double *)malloc((n0 + 1) * sizeof(double));
  long *rows = (long *)malloc((n0 + 1) * sizeof(long));
  size_t n = 0;
  for (size_t i = 0; i < n0; i++) if (isfinite(x0[i]) && isfinite(y0[i])) { x[n] = x0[i]; y[n] = y0[i]; rows[n] = (long)i; n++; }
  jw_t w; jw_init(&w); jw_obj(&w);
  if (n < 3) { jw_kb(&w, "ok", 0); jw_ks(&w, "error", "regression needs at least 3 complete pairs"); jw_end_obj(&w); free(x); free(y); free(rows); return jw_finish(&w); }
  double mx = mean_of(x, n), my = mean_of(y, n), sxx = 0, sxy = 0, syy = 0;
  for (size_t i = 0; i < n; i++) { sxx += (x[i] - mx) * (x[i] - mx); sxy += (x[i] - mx) * (y[i] - my); syy += (y[i] - my) * (y[i] - my); }
  if (!(sxx > 0)) { jw_kb(&w, "ok", 0); jw_ks(&w, "error", "the X variable is constant"); jw_end_obj(&w); free(x); free(y); free(rows); return jw_finish(&w); }
  double b1 = sxy / sxx, b0 = my - b1 * mx, sse = 0;
  for (size_t i = 0; i < n; i++) { double e = y[i] - (b0 + b1 * x[i]); sse += e * e; }
  double df = (double)n - 2, s2 = df > 0 ? sse / df : NAN, s = sqrt(s2);
  double se1 = sqrt(s2 / sxx), se0 = sqrt(s2 * (1.0 / n + mx * mx / sxx));
  double t1 = se1 > 0 ? b1 / se1 : INFINITY, t0 = se0 > 0 ? b0 / se0 : INFINITY;
  double tc = psl_t_ppf(0.975, df);
  double R2 = syy > 0 ? 1 - sse / syy : NAN, r = (syy > 0) ? sxy / sqrt(sxx * syy) : NAN;
  jw_kb(&w, "ok", 1);
  jw_ks(&w, "method", "ordinary least squares, y = intercept + slope * x; 95% intervals from the t distribution");
  jw_ki(&w, "n", (long long)n); jw_ki(&w, "missing", (long long)(n0 - n));
  jw_knf(&w, "slope", b1, -1); jw_knf(&w, "slope_se", se1, -1); jw_knf(&w, "slope_t", t1, -1); jw_knf(&w, "slope_p", psl_t_sf2(t1, df), -1);
  jw_knf(&w, "slope_ci_lo", b1 - tc * se1, -1); jw_knf(&w, "slope_ci_hi", b1 + tc * se1, -1);
  jw_knf(&w, "intercept", b0, -1); jw_knf(&w, "intercept_se", se0, -1); jw_knf(&w, "intercept_t", t0, -1); jw_knf(&w, "intercept_p", psl_t_sf2(t0, df), -1);
  jw_knf(&w, "intercept_ci_lo", b0 - tc * se0, -1); jw_knf(&w, "intercept_ci_hi", b0 + tc * se0, -1);
  jw_knf(&w, "r", r, -1); jw_knf(&w, "r2", R2, -1); jw_knf(&w, "adj_r2", n > 2 ? 1 - (1 - R2) * (n - 1) / df : NAN, -1);
  jw_knf(&w, "residual_se", s, -1); jw_knf(&w, "f", t1 * t1, -1); jw_knf(&w, "df_resid", df, 0);
  /* diagnostics */
  double m2 = 0, m3 = 0, m4 = 0, dw_num = 0;
  size_t nout = 0, ninf = 0;
  jw_key(&w, "rows"); jw_arr(&w); for (size_t i = 0; i < n; i++) jw_int(&w, rows[i]); jw_end_arr(&w);
  jw_key(&w, "fitted"); jw_arr(&w); for (size_t i = 0; i < n; i++) jw_numf(&w, b0 + b1 * x[i], -1); jw_end_arr(&w);
  jw_key(&w, "residuals"); jw_arr(&w); for (size_t i = 0; i < n; i++) jw_numf(&w, y[i] - b0 - b1 * x[i], -1); jw_end_arr(&w);
  jw_key(&w, "std_residuals"); jw_arr(&w);
  for (size_t i = 0; i < n; i++) {
    double e = y[i] - b0 - b1 * x[i], h = 1.0 / n + (x[i] - mx) * (x[i] - mx) / sxx;
    double sr = (s > 0 && h < 1) ? e / (s * sqrt(1 - h)) : NAN;
    jw_numf(&w, sr, -1);
    if (isfinite(sr) && fabs(sr) > 3) nout++;
    double cook = (isfinite(sr) && h < 1) ? sr * sr / 2 * h / (1 - h) : NAN;
    if (isfinite(cook) && cook > 4.0 / n) ninf++;
    m2 += e * e; m3 += e * e * e; m4 += e * e * e * e;
    if (i > 0) { double e0 = y[i - 1] - b0 - b1 * x[i - 1]; dw_num += (e - e0) * (e - e0); }
  }
  jw_end_arr(&w);
  jw_key(&w, "cooks_distance"); jw_arr(&w);
  for (size_t i = 0; i < n; i++) {
    double e = y[i] - b0 - b1 * x[i], h = 1.0 / n + (x[i] - mx) * (x[i] - mx) / sxx;
    double sr = (s > 0 && h < 1) ? e / (s * sqrt(1 - h)) : NAN;
    jw_numf(&w, (isfinite(sr) && h < 1) ? sr * sr / 2 * h / (1 - h) : NAN, -1);
  }
  jw_end_arr(&w);
  m2 /= n; m3 /= n; m4 /= n;
  double sk = m2 > 0 ? m3 / pow(m2, 1.5) : NAN, ku = m2 > 0 ? m4 / (m2 * m2) - 3 : NAN;
  double jb = n / 6.0 * (sk * sk + ku * ku / 4);
  jw_knf(&w, "residual_skewness", sk, -1); jw_knf(&w, "residual_excess_kurtosis", ku, -1);
  jw_knf(&w, "jarque_bera", jb, -1); jw_knf(&w, "jarque_bera_p", psl_chi2_sf(jb, 2), -1);
  jw_knf(&w, "durbin_watson", sse > 0 ? dw_num / sse : NAN, -1);
  jw_ki(&w, "outliers", (long long)nout); jw_ki(&w, "influential", (long long)ninf);
  jw_key(&w, "warnings"); jw_arr(&w);
  if (n < 10) jw_str(&w, "Fewer than 10 pairs: the fitted line is very uncertain.");
  if (nout) jw_str(&w, "Some points have standardised residuals beyond 3: check for outliers.");
  if (ninf) jw_str(&w, "Some points have Cook's distance above 4/n and pull the line strongly.");
  if (n >= 8 && psl_chi2_sf(jb, 2) < 0.05) jw_str(&w, "Residuals do not look normal (Jarque-Bera p < 0.05): p-values and intervals may be off.");
  if (repeated) jw_str(&w, "Observations are not independent (repeated participants or recordings): p-values are too small.");
  jw_str(&w, "A straight-line fit describes association, not cause.");
  jw_end_arr(&w);
  jw_end_obj(&w);
  free(x); free(y); free(rows);
  return jw_finish(&w);
}

/* ---------- group comparison ---------- */
char *psl_stats_groups(const double *y0, const double *g0, size_t n0, int repeated) {
  /* collect complete cases and distinct group codes (sorted) */
  double *y = (double *)malloc((n0 + 1) * sizeof(double)), *g = (double *)malloc((n0 + 1) * sizeof(double)), *codes = (double *)malloc((n0 + 1) * sizeof(double));
  size_t n = 0, k = 0;
  for (size_t i = 0; i < n0; i++) if (isfinite(y0[i]) && isfinite(g0[i])) { y[n] = y0[i]; g[n] = g0[i]; n++; }
  for (size_t i = 0; i < n; i++) { int f = 0; for (size_t j = 0; j < k; j++) if (codes[j] == g[i]) f = 1; if (!f && k < 64) codes[k++] = g[i]; }
  qsort(codes, k, sizeof(double), psl_cmp_double);
  jw_t w; jw_init(&w); jw_obj(&w);
  if (k < 2) { jw_kb(&w, "ok", 0); jw_ks(&w, "error", "need at least two groups with values"); jw_end_obj(&w); free(y); free(g); free(codes); return jw_finish(&w); }
  jw_kb(&w, "ok", 1); jw_ki(&w, "n", (long long)n); jw_ki(&w, "groups_count", (long long)k); jw_ki(&w, "missing", (long long)(n0 - n));
  double *gm = calloc(k, sizeof(double)), *gv = calloc(k, sizeof(double)), *gmed = calloc(k, sizeof(double));
  size_t *gn = calloc(k, sizeof(size_t));
  double *buf = malloc((n + 1) * sizeof(double));
  int small = 0;
  jw_key(&w, "groups"); jw_arr(&w);
  for (size_t j = 0; j < k; j++) {
    size_t c = 0;
    for (size_t i = 0; i < n; i++) if (g[i] == codes[j]) buf[c++] = y[i];
    gn[j] = c; gm[j] = mean_of(buf, c); gv[j] = var_of(buf, c, gm[j]);
    if (c < 5) small = 1;
    jw_obj(&w); jw_knf(&w, "code", codes[j], -1);
    describe_into(&w, buf, c);
    qsort(buf, c, sizeof(double), psl_cmp_double);
    gmed[j] = psl_percentile_sorted(buf, c, 50);
    jw_end_obj(&w);
  }
  jw_end_arr(&w);
  double grand = mean_of(y, n), ssb = 0, ssw = 0, sst = 0;
  for (size_t j = 0; j < k; j++) ssb += gn[j] * (gm[j] - grand) * (gm[j] - grand);
  for (size_t i = 0; i < n; i++) { sst += (y[i] - grand) * (y[i] - grand); for (size_t j = 0; j < k; j++) if (g[i] == codes[j]) ssw += (y[i] - gm[j]) * (y[i] - gm[j]); }
  double dfb = (double)k - 1, dfw = (double)n - k, msw = dfw > 0 ? ssw / dfw : NAN;
  double F = (msw > 0) ? (ssb / dfb) / msw : NAN;
  jw_key(&w, "anova"); jw_obj(&w);
  jw_ks(&w, "method", "one-way ANOVA (equal variances assumed)");
  jw_knf(&w, "f", F, -1); jw_knf(&w, "df_between", dfb, 0); jw_knf(&w, "df_within", dfw, 0);
  jw_knf(&w, "p", psl_f_sf(F, dfb, dfw), -1);
  jw_knf(&w, "eta_squared", sst > 0 ? ssb / sst : NAN, -1);
  jw_knf(&w, "omega_squared", (sst + msw) > 0 ? (ssb - dfb * msw) / (sst + msw) : NAN, -1);
  jw_end_obj(&w);
  /* Kruskal-Wallis */
  {
    double *r = malloc((n + 1) * sizeof(double));
    double tie = rankdata(y, n, r), H = 0;
    for (size_t j = 0; j < k; j++) { double rs = 0; for (size_t i = 0; i < n; i++) if (g[i] == codes[j]) rs += r[i]; H += rs * rs / gn[j]; }
    H = 12.0 / (n * (n + 1.0)) * H - 3 * (n + 1.0);
    double cf = 1 - tie / ((double)n * n * n - n);
    if (cf > 0) H /= cf;
    jw_key(&w, "kruskal"); jw_obj(&w);
    jw_ks(&w, "method", "Kruskal-Wallis H with tie correction, chi-square approximation");
    jw_knf(&w, "h", H, -1); jw_knf(&w, "df", dfb, 0); jw_knf(&w, "p", psl_chi2_sf(H, dfb), -1);
    jw_knf(&w, "epsilon_squared", n > 1 ? H / ((n * n - 1.0) / (n + 1.0)) : NAN, -1);
    jw_end_obj(&w);
    free(r);
  }
  /* Brown-Forsythe test of equal variances */
  double lev_p = NAN;
  {
    double *z = malloc((n + 1) * sizeof(double)), *zm = calloc(k, sizeof(double));
    for (size_t i = 0; i < n; i++) for (size_t j = 0; j < k; j++) if (g[i] == codes[j]) z[i] = fabs(y[i] - gmed[j]);
    double zg = mean_of(z, n), sb = 0, sw = 0;
    for (size_t j = 0; j < k; j++) { double s = 0; for (size_t i = 0; i < n; i++) if (g[i] == codes[j]) s += z[i]; zm[j] = s / gn[j]; sb += gn[j] * (zm[j] - zg) * (zm[j] - zg); }
    for (size_t i = 0; i < n; i++) for (size_t j = 0; j < k; j++) if (g[i] == codes[j]) sw += (z[i] - zm[j]) * (z[i] - zm[j]);
    double Fl = (sw > 0 && dfw > 0) ? (sb / dfb) / (sw / dfw) : NAN;
    lev_p = psl_f_sf(Fl, dfb, dfw);
    jw_key(&w, "levene"); jw_obj(&w); jw_ks(&w, "method", "Brown-Forsythe (median-centred Levene) test of equal variances");
    jw_knf(&w, "f", Fl, -1); jw_knf(&w, "p", lev_p, -1); jw_end_obj(&w);
    free(z); free(zm);
  }
  if (k == 2) {
    double v1 = gv[0] / gn[0], v2 = gv[1] / gn[1], se = sqrt(v1 + v2);
    double t = se > 0 ? (gm[0] - gm[1]) / se : NAN;
    double dfw2 = (v1 + v2) * (v1 + v2) / (v1 * v1 / (gn[0] - 1) + v2 * v2 / (gn[1] - 1));
    double sp = sqrt(((gn[0] - 1) * gv[0] + (gn[1] - 1) * gv[1]) / (gn[0] + gn[1] - 2.0));
    double d = sp > 0 ? (gm[0] - gm[1]) / sp : NAN, J = 1 - 3.0 / (4 * (gn[0] + gn[1]) - 9.0);
    jw_key(&w, "welch_t"); jw_obj(&w); jw_ks(&w, "method", "Welch's t test (unequal variances), group 1 minus group 2");
    jw_knf(&w, "t", t, -1); jw_knf(&w, "df", dfw2, -1); jw_knf(&w, "p", psl_t_sf2(t, dfw2), -1);
    jw_knf(&w, "mean_diff", gm[0] - gm[1], -1);
    double tc = psl_t_ppf(0.975, dfw2);
    jw_knf(&w, "diff_ci_lo", gm[0] - gm[1] - tc * se, -1); jw_knf(&w, "diff_ci_hi", gm[0] - gm[1] + tc * se, -1);
    jw_knf(&w, "cohens_d", d, -1); jw_knf(&w, "hedges_g", d * J, -1);
    jw_end_obj(&w);
    /* Mann-Whitney U, normal approximation with tie and continuity correction */
    double *r = malloc((n + 1) * sizeof(double));
    double tie = rankdata(y, n, r), R1 = 0;
    for (size_t i = 0; i < n; i++) if (g[i] == codes[0]) R1 += r[i];
    double n1 = gn[0], n2 = gn[1], U1 = R1 - n1 * (n1 + 1) / 2, mu = n1 * n2 / 2;
    double sU = sqrt(n1 * n2 / 12.0 * ((n1 + n2 + 1) - tie / ((n1 + n2) * (n1 + n2 - 1))));
    double z = sU > 0 ? (fabs(U1 - mu) - 0.5) / sU : NAN;
    if (z < 0) z = 0;
    jw_key(&w, "mann_whitney"); jw_obj(&w); jw_ks(&w, "method", "Mann-Whitney U (normal approximation, tie and continuity corrected)");
    jw_knf(&w, "u", U1, -1); jw_knf(&w, "z", z, -1); jw_knf(&w, "p", isfinite(z) ? 2 * (1 - psl_norm_cdf(z)) : NAN, -1);
    jw_knf(&w, "rank_biserial", 2 * U1 / (n1 * n2) - 1, -1);
    jw_end_obj(&w);
    free(r);
  }
  jw_key(&w, "warnings"); jw_arr(&w);
  if (small) jw_str(&w, "At least one group has fewer than 5 values: tests have little power and approximations are rough.");
  if (isfinite(lev_p) && lev_p < 0.05) jw_str(&w, "Group variances differ (Brown-Forsythe p < 0.05): prefer Welch's t test or the rank-based test over ANOVA.");
  if (repeated) jw_str(&w, "Observations repeat participants or recordings; these tests assume independent observations.");
  if (k > 2) jw_str(&w, "With more than two groups, a significant result says some groups differ, not which ones.");
  jw_end_arr(&w);
  jw_end_obj(&w);
  free(y); free(g); free(codes); free(gm); free(gv); free(gmed); free(gn); free(buf);
  return jw_finish(&w);
}

/* ---------- PCA ---------- */
static void jacobi(double *A, int n, double *V, double *e) {
  for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) V[i * n + j] = (i == j);
  for (int sweep = 0; sweep < 100; sweep++) {
    double off = 0;
    for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) off += A[i * n + j] * A[i * n + j];
    if (off < 1e-24) break;
    for (int p = 0; p < n; p++) for (int q = p + 1; q < n; q++) {
      double apq = A[p * n + q];
      if (fabs(apq) < 1e-300) continue;
      double th = (A[q * n + q] - A[p * n + p]) / (2 * apq);
      double t = (th >= 0 ? 1 : -1) / (fabs(th) + sqrt(th * th + 1));
      double c = 1 / sqrt(t * t + 1), s = t * c;
      for (int k = 0; k < n; k++) {
        double akp = A[k * n + p], akq = A[k * n + q];
        A[k * n + p] = c * akp - s * akq; A[k * n + q] = s * akp + c * akq;
      }
      for (int k = 0; k < n; k++) {
        double apk = A[p * n + k], aqk = A[q * n + k];
        A[p * n + k] = c * apk - s * aqk; A[q * n + k] = s * apk + c * aqk;
      }
      for (int k = 0; k < n; k++) {
        double vkp = V[k * n + p], vkq = V[k * n + q];
        V[k * n + p] = c * vkp - s * vkq; V[k * n + q] = s * vkp + c * vkq;
      }
    }
  }
  for (int i = 0; i < n; i++) e[i] = A[i * n + i];
}
char *psl_stats_pca(const double *X, size_t n0, size_t p, int standardize) {
  if (p < 2) return strdup("{\"ok\":false,\"error\":\"PCA needs at least two variables\"}");
  if (p > 100) return strdup("{\"ok\":false,\"error\":\"at most 100 variables\"}");
  double *Z = malloc((n0 * p + 1) * sizeof(double));
  long *rows = malloc((n0 + 1) * sizeof(long));
  size_t n = 0;
  for (size_t i = 0; i < n0; i++) {
    int ok = 1;
    for (size_t j = 0; j < p; j++) if (!isfinite(X[i * p + j])) ok = 0;
    if (ok) { memcpy(Z + n * p, X + i * p, p * sizeof(double)); rows[n++] = (long)i; }
  }
  jw_t w; jw_init(&w); jw_obj(&w);
  if (n < 3) { jw_kb(&w, "ok", 0); jw_ks(&w, "error", "PCA needs at least 3 complete rows"); jw_end_obj(&w); free(Z); free(rows); return jw_finish(&w); }
  double *mu = calloc(p, sizeof(double)), *sd = calloc(p, sizeof(double));
  int *keep = calloc(p, sizeof(int));
  int q = 0;
  for (size_t j = 0; j < p; j++) {
    double s = 0; for (size_t i = 0; i < n; i++) s += Z[i * p + j];
    mu[j] = s / n;
    double v = 0; for (size_t i = 0; i < n; i++) v += (Z[i * p + j] - mu[j]) * (Z[i * p + j] - mu[j]);
    sd[j] = sqrt(v / (n - 1));
    keep[j] = sd[j] > 0; q += keep[j];
  }
  if (q < 2) { jw_kb(&w, "ok", 0); jw_ks(&w, "error", "fewer than two variables vary"); jw_end_obj(&w); free(Z); free(rows); free(mu); free(sd); free(keep); return jw_finish(&w); }
  int *map = malloc(q * sizeof(int)); int c = 0;
  for (size_t j = 0; j < p; j++) if (keep[j]) map[c++] = (int)j;
  double *Y = malloc(n * q * sizeof(double));
  for (size_t i = 0; i < n; i++) for (int j = 0; j < q; j++) { int jj = map[j]; double v = Z[i * p + jj] - mu[jj]; Y[i * q + j] = standardize ? v / sd[jj] : v; }
  double *A = calloc((size_t)q * q, sizeof(double)), *V = calloc((size_t)q * q, sizeof(double)), *e = calloc(q, sizeof(double));
  for (int a = 0; a < q; a++) for (int b = a; b < q; b++) { double s = 0; for (size_t i = 0; i < n; i++) s += Y[i * q + a] * Y[i * q + b]; A[a * q + b] = A[b * q + a] = s / (n - 1); }
  jacobi(A, q, V, e);
  int *ord = malloc(q * sizeof(int));
  for (int i = 0; i < q; i++) ord[i] = i;
  for (int i = 0; i < q; i++) for (int j = i + 1; j < q; j++) if (e[ord[j]] > e[ord[i]]) { int t = ord[i]; ord[i] = ord[j]; ord[j] = t; }
  /* sign: largest absolute coefficient of each component is positive */
  for (int k = 0; k < q; k++) {
    int ck = ord[k], bi = 0;
    for (int j = 0; j < q; j++) if (fabs(V[j * q + ck]) > fabs(V[bi * q + ck])) bi = j;
    if (V[bi * q + ck] < 0) for (int j = 0; j < q; j++) V[j * q + ck] = -V[j * q + ck];
  }
  double tot = 0; for (int i = 0; i < q; i++) tot += e[i] > 0 ? e[i] : 0;
  jw_kb(&w, "ok", 1);
  jw_ks(&w, "method", standardize ? "PCA of the correlation matrix (variables standardised to mean 0, SD 1)" : "PCA of the covariance matrix (variables centred)");
  jw_ki(&w, "n", (long long)n); jw_ki(&w, "rows_dropped", (long long)(n0 - n)); jw_ki(&w, "components", q);
  jw_key(&w, "variables_used"); jw_arr(&w); for (int j = 0; j < q; j++) jw_int(&w, map[j]); jw_end_arr(&w);
  jw_key(&w, "eigenvalues"); jw_arr(&w); for (int k = 0; k < q; k++) jw_numf(&w, e[ord[k]], -1); jw_end_arr(&w);
  jw_key(&w, "explained_pct"); jw_arr(&w); for (int k = 0; k < q; k++) jw_numf(&w, tot > 0 ? 100 * e[ord[k]] / tot : NAN, -1); jw_end_arr(&w);
  jw_key(&w, "cumulative_pct"); jw_arr(&w); { double s = 0; for (int k = 0; k < q; k++) { s += e[ord[k]]; jw_numf(&w, tot > 0 ? 100 * s / tot : NAN, -1); } } jw_end_arr(&w);
  jw_key(&w, "eigenvectors"); jw_arr(&w); /* rows = variables, cols = components */
  for (int j = 0; j < q; j++) { jw_arr(&w); for (int k = 0; k < q; k++) jw_numf(&w, V[j * q + ord[k]], -1); jw_end_arr(&w); }
  jw_end_arr(&w);
  jw_key(&w, "loadings"); jw_arr(&w);
  for (int j = 0; j < q; j++) { jw_arr(&w); for (int k = 0; k < q; k++) { double ev = e[ord[k]]; double l = V[j * q + ord[k]] * sqrt(ev > 0 ? ev : 0); if (!standardize) l /= sd[map[j]]; jw_numf(&w, l, -1); } jw_end_arr(&w); }
  jw_end_arr(&w);
  int ks = q < 5 ? q : 5;
  jw_key(&w, "rows"); jw_arr(&w); for (size_t i = 0; i < n; i++) jw_int(&w, rows[i]); jw_end_arr(&w);
  jw_key(&w, "scores"); jw_arr(&w);
  for (size_t i = 0; i < n; i++) { jw_arr(&w); for (int k = 0; k < ks; k++) { double s = 0; for (int j = 0; j < q; j++) s += Y[i * q + j] * V[j * q + ord[k]]; jw_numf(&w, s, -1); } jw_end_arr(&w); }
  jw_end_arr(&w);
  int kaiser = 0; for (int k = 0; k < q; k++) if (e[ord[k]] > 1) kaiser++;
  jw_ki(&w, "kaiser_components", kaiser);
  jw_key(&w, "warnings"); jw_arr(&w);
  if (n < 5 * (size_t)q) { char b[160]; snprintf(b, sizeof b, "Only %zu complete rows for %d variables; PCA is usually considered stable with at least 5 rows per variable.", n, q); jw_str(&w, b); }
  if (q < (int)p) jw_str(&w, "Constant variables were left out.");
  if (n0 > n) jw_str(&w, "Rows with any missing value were left out (listwise deletion).");
  if (!standardize) jw_str(&w, "Without standardisation, variables with large units dominate the components.");
  jw_end_arr(&w);
  jw_end_obj(&w);
  free(Z); free(rows); free(mu); free(sd); free(keep); free(map); free(Y); free(A); free(V); free(e); free(ord);
  return jw_finish(&w);
}
