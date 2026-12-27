/* FFT, windows, weighting curves, K-weighting filters, helpers, SHA-256. */
#include "psl_internal.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>

int psl_is_pow2(int n) { return n > 0 && (n & (n - 1)) == 0; }

struct psl_fft {
  int n, logn;
  double *cs, *sn; /* twiddles for k < n/2 */
  int *rev;
};

psl_fft *psl_fft_create(int n) {
  if (!psl_is_pow2(n) || n < 4 || n > (1 << 20)) return NULL;
  psl_fft *f = (psl_fft *)calloc(1, sizeof(*f));
  if (!f) return NULL;
  f->n = n;
  while ((1 << f->logn) < n) f->logn++;
  f->cs = (double *)malloc(sizeof(double) * (size_t)(n / 2));
  f->sn = (double *)malloc(sizeof(double) * (size_t)(n / 2));
  f->rev = (int *)malloc(sizeof(int) * (size_t)n);
  if (!f->cs || !f->sn || !f->rev) { psl_fft_destroy(f); return NULL; }
  for (int k = 0; k < n / 2; k++) {
    double a = -2.0 * M_PI * (double)k / (double)n;
    f->cs[k] = cos(a);
    f->sn[k] = sin(a);
  }
  for (int i = 0; i < n; i++) {
    int r = 0, x = i;
    for (int b = 0; b < f->logn; b++) { r = (r << 1) | (x & 1); x >>= 1; }
    f->rev[i] = r;
  }
  return f;
}
void psl_fft_destroy(psl_fft *f) {
  if (!f) return;
  free(f->cs); free(f->sn); free(f->rev); free(f);
}
void psl_fft_complex(psl_fft *f, double *re, double *im) {
  int n = f->n;
  for (int i = 0; i < n; i++) {
    int j = f->rev[i];
    if (j > i) {
      double t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (int size = 2; size <= n; size <<= 1) {
    int half = size >> 1, step = n / size;
    for (int start = 0; start < n; start += size) {
      for (int k = 0; k < half; k++) {
        double wr = f->cs[k * step], wi = f->sn[k * step];
        int a = start + k, b = a + half;
        double tr = re[b] * wr - im[b] * wi;
        double ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}
void psl_fft_power(psl_fft *f, const double *x, double *power, double *wr, double *wi) {
  int n = f->n;
  memcpy(wr, x, sizeof(double) * (size_t)n);
  memset(wi, 0, sizeof(double) * (size_t)n);
  psl_fft_complex(f, wr, wi);
  for (int k = 0; k <= n / 2; k++) power[k] = wr[k] * wr[k] + wi[k] * wi[k];
}

const char *psl_window_name(int t) {
  switch (t) {
    case PSL_WIN_RECT: return "rectangular";
    case PSL_WIN_HANN: return "hann";
    case PSL_WIN_HAMMING: return "hamming";
    case PSL_WIN_BLACKMAN: return "blackman";
    case PSL_WIN_BLACKMAN_HARRIS: return "blackmanharris";
    case PSL_WIN_FLATTOP: return "flattop";
  }
  return "hann";
}
void psl_window_make(int t, int n, double *w) {
  for (int i = 0; i < n; i++) {
    double x = 2.0 * M_PI * (double)i / (double)n;
    double v;
    switch (t) {
      case PSL_WIN_RECT: v = 1.0; break;
      case PSL_WIN_HAMMING: v = 0.54 - 0.46 * cos(x); break;
      case PSL_WIN_BLACKMAN: v = 0.42 - 0.5 * cos(x) + 0.08 * cos(2 * x); break;
      case PSL_WIN_BLACKMAN_HARRIS: v = 0.35875 - 0.48829 * cos(x) + 0.14128 * cos(2 * x) - 0.01168 * cos(3 * x); break;
      case PSL_WIN_FLATTOP:
        v = 0.21557895 - 0.41663158 * cos(x) + 0.277263158 * cos(2 * x) - 0.083578947 * cos(3 * x) + 0.006947368 * cos(4 * x);
        break;
      case PSL_WIN_HANN:
      default: v = 0.5 - 0.5 * cos(x); break;
    }
    w[i] = v;
  }
}

double psl_biquad_run(psl_biquad *q, double x) {
  /* transposed direct form II */
  double y = q->b0 * x + q->z1;
  q->z1 = q->b1 * x - q->a1 * y + q->z2;
  q->z2 = q->b2 * x - q->a2 * y;
  return y;
}
/* ITU-R BS.1770 K-weighting for any sample rate. The two analogue-matched
 * stages (high-shelf and RLB high-pass) are re-derived for the sample rate
 * with the bilinear transform, giving the standard's coefficients at 48 kHz. */
void psl_kweight_design(double fs, psl_biquad *shelf, psl_biquad *hp) {
  double f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  double K = tan(M_PI * f0 / fs);
  double Vh = pow(10.0, G / 20.0), Vb = pow(Vh, 0.4996667741545416);
  double a0 = 1.0 + K / Q + K * K;
  memset(shelf, 0, sizeof(*shelf));
  shelf->b0 = (Vh + Vb * K / Q + K * K) / a0;
  shelf->b1 = 2.0 * (K * K - Vh) / a0;
  shelf->b2 = (Vh - Vb * K / Q + K * K) / a0;
  shelf->a1 = 2.0 * (K * K - 1.0) / a0;
  shelf->a2 = (1.0 - K / Q + K * K) / a0;
  f0 = 38.13547087602444; Q = 0.5003270373238773;
  K = tan(M_PI * f0 / fs);
  memset(hp, 0, sizeof(*hp));
  hp->b0 = 1.0; hp->b1 = -2.0; hp->b2 = 1.0;
  hp->a1 = 2.0 * (K * K - 1.0) / (1.0 + K / Q + K * K);
  hp->a2 = (1.0 - K / Q + K * K) / (1.0 + K / Q + K * K);
}

/* IEC 61672-1 frequency weightings (analogue definitions), as power gains
 * normalised to exactly 0 dB at 1 kHz. */
static const double F1 = 20.598997, F2 = 107.65265, F3 = 737.86223, F4 = 12194.217;
static double ra2(double f) {
  double f2 = f * f;
  double num = F4 * F4 * f2 * f2;
  double den = (f2 + F1 * F1) * sqrt((f2 + F2 * F2) * (f2 + F3 * F3)) * (f2 + F4 * F4);
  double r = num / den;
  return r * r;
}
static double rc2(double f) {
  double f2 = f * f;
  double r = F4 * F4 * f2 / ((f2 + F1 * F1) * (f2 + F4 * F4));
  return r * r;
}
double psl_a_weight_gain2(double f) {
  static double n1k = 0;
  if (n1k == 0) n1k = ra2(1000.0);
  if (f <= 0) return 0;
  return ra2(f) / n1k;
}
double psl_c_weight_gain2(double f) {
  static double n1k = 0;
  if (n1k == 0) n1k = rc2(1000.0);
  if (f <= 0) return 0;
  return rc2(f) / n1k;
}

int psl_cmp_double(const void *a, const void *b) {
  double x = *(const double *)a, y = *(const double *)b;
  return (x > y) - (x < y);
}
double psl_percentile_sorted(const double *s, size_t n, double p) {
  if (n == 0) return NAN;
  if (n == 1) return s[0];
  double pos = p / 100.0 * (double)(n - 1);
  size_t lo = (size_t)floor(pos);
  if (lo >= n - 1) return s[n - 1];
  double fr = pos - (double)lo;
  return s[lo] + fr * (s[lo + 1] - s[lo]);
}
double psl_median(double *v, size_t n) {
  if (n == 0) return NAN;
  qsort(v, n, sizeof(double), psl_cmp_double);
  return psl_percentile_sorted(v, n, 50.0);
}
double psl_db10(double p) { return p > 0 ? 10.0 * log10(p) : -INFINITY; }
double psl_db20(double a) { return a > 0 ? 20.0 * log10(a) : -INFINITY; }

/* ---- SHA-256 (FIPS 180-4) ---- */
static const uint32_t K256[64] = {
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2};
#define ROR(x, n) (((x) >> (n)) | ((x) << (32 - (n))))
static void sha_block(uint32_t h[8], const uint8_t *p) {
  uint32_t w[64];
  for (int i = 0; i < 16; i++) w[i] = ((uint32_t)p[4*i] << 24) | ((uint32_t)p[4*i+1] << 16) | ((uint32_t)p[4*i+2] << 8) | p[4*i+3];
  for (int i = 16; i < 64; i++) {
    uint32_t s0 = ROR(w[i-15], 7) ^ ROR(w[i-15], 18) ^ (w[i-15] >> 3);
    uint32_t s1 = ROR(w[i-2], 17) ^ ROR(w[i-2], 19) ^ (w[i-2] >> 10);
    w[i] = w[i-16] + s0 + w[i-7] + s1;
  }
  uint32_t a=h[0],b=h[1],c=h[2],d=h[3],e=h[4],f=h[5],g=h[6],hh=h[7];
  for (int i = 0; i < 64; i++) {
    uint32_t S1 = ROR(e,6) ^ ROR(e,11) ^ ROR(e,25);
    uint32_t ch = (e & f) ^ (~e & g);
    uint32_t t1 = hh + S1 + ch + K256[i] + w[i];
    uint32_t S0 = ROR(a,2) ^ ROR(a,13) ^ ROR(a,22);
    uint32_t mj = (a & b) ^ (a & c) ^ (b & c);
    uint32_t t2 = S0 + mj;
    hh=g; g=f; f=e; e=d+t1; d=c; c=b; b=a; a=t1+t2;
  }
  h[0]+=a;h[1]+=b;h[2]+=c;h[3]+=d;h[4]+=e;h[5]+=f;h[6]+=g;h[7]+=hh;
}
void psl_sha256(const uint8_t *data, size_t n, uint8_t out[32]) {
  uint32_t h[8] = {0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19};
  size_t i = 0;
  for (; i + 64 <= n; i += 64) sha_block(h, data + i);
  uint8_t tail[128];
  size_t r = n - i;
  memcpy(tail, data + i, r);
  tail[r++] = 0x80;
  size_t tl = (r <= 56) ? 64 : 128;
  memset(tail + r, 0, tl - r);
  uint64_t bits = (uint64_t)n * 8;
  for (int k = 0; k < 8; k++) tail[tl - 1 - k] = (uint8_t)(bits >> (8 * k));
  sha_block(h, tail);
  if (tl == 128) sha_block(h, tail + 64);
  for (int k = 0; k < 8; k++) {
    out[4*k] = (uint8_t)(h[k] >> 24); out[4*k+1] = (uint8_t)(h[k] >> 16);
    out[4*k+2] = (uint8_t)(h[k] >> 8); out[4*k+3] = (uint8_t)h[k];
  }
}
void psl_sha256_hex(const uint8_t *data, size_t n, char out[65]) {
  uint8_t d[32];
  psl_sha256(data, n, d);
  for (int i = 0; i < 32; i++) snprintf(out + 2 * i, 3, "%02x", d[i]);
}
