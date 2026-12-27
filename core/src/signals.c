/* Deterministic test signals for validation and for the in-app generator.
 * Noise uses a fixed-seed xorshift generator so every build produces the
 * identical sample sequence. */
#include "psl_internal.h"
#include <math.h>
#include <stdlib.h>
#include <stdio.h>
#include <string.h>

enum { SIG_SINE = 0, SIG_MULTI = 1, SIG_HARMONIC = 2, SIG_WHITE = 3, SIG_PINK = 4, SIG_CHIRP = 5,
       SIG_AM = 6, SIG_FM = 7, SIG_SILENCE = 8, SIG_CLIPPED = 9, SIG_STEREO_PHASE = 10, SIG_CLICKS = 11 };

static uint64_t rs;
static double urand(void) { /* xorshift64*, uniform in (0,1) */
  rs ^= rs >> 12; rs ^= rs << 25; rs ^= rs >> 27;
  return ((rs * 2685821657736338717ULL) >> 11) * (1.0 / 9007199254740992.0) + 1e-300;
}
static double grand(void) { return sqrt(-2 * log(urand())) * cos(2 * M_PI * urand()); }

/* p (defaults in brackets):
 * sine:      [freq 1000, amp 0.5]
 * multi:     [f1 440, a1 0.3, f2 1000, a2 0.2, f3 3000, a3 0.1]
 * harmonic:  [f0 220, amp 0.5, n 8, decay 1 (amplitude 1/k^decay)]
 * white:     [rms 0.1, seed 1]
 * pink:      [rms 0.1, seed 1]
 * chirp:     [f0 100, f1 8000, amp 0.5, log 1]
 * am:        [carrier 1000, mod 4, depth 0.5, amp 0.5]
 * fm:        [carrier 1000, mod 5, dev 100, amp 0.5]
 * silence:   []
 * clipped:   [freq 440, amp 2.0 (clipped at 1.0)]
 * stereo:    [freq 500, amp 0.5, phase_deg 90, delay_ms 0]
 * clicks:    [bpm 120, amp 0.8, click_ms 5] */
float *psl_signal_generate(int type, double fs, double dur, int ch, const double *p, int np, size_t *frames, char *desc, size_t dl) {
#define P(i, d) ((np > (i)) ? p[i] : (d))
  if (fs < 1000) fs = 1000;
  if (dur <= 0) dur = 1;
  if (dur > 600) dur = 600;
  if (ch < 1) ch = 1;
  if (ch > 2) ch = 2;
  if (type == SIG_STEREO_PHASE) ch = 2;
  size_t n = (size_t)floor(fs * dur + 0.5);
  float *x = (float *)calloc(n * (size_t)ch, sizeof(float));
  if (!x) return NULL;
  *frames = n;
  rs = 0x9E3779B97F4A7C15ULL ^ (uint64_t)(P(1, 1) * 1000003);
  double b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  double sumsq = 0;
  for (size_t i = 0; i < n; i++) {
    double t = i / fs, v = 0, v2 = NAN;
    switch (type) {
      case SIG_SINE: v = P(1, 0.5) * sin(2 * M_PI * P(0, 1000) * t); break;
      case SIG_MULTI: v = P(1, 0.3) * sin(2 * M_PI * P(0, 440) * t) + P(3, 0.2) * sin(2 * M_PI * P(2, 1000) * t) + P(5, 0.1) * sin(2 * M_PI * P(4, 3000) * t); break;
      case SIG_HARMONIC: {
        int K = (int)P(2, 8);
        double f0 = P(0, 220), dec = P(3, 1), s = 0, norm = 0;
        for (int k = 1; k <= K; k++) { if (k * f0 >= fs / 2) break; double a = 1.0 / pow(k, dec); s += a * sin(2 * M_PI * k * f0 * t); norm += a; }
        v = P(1, 0.5) * s / (norm > 0 ? norm : 1);
        break;
      }
      case SIG_WHITE: v = grand(); break;
      case SIG_PINK: { /* Paul Kellet's refined pink filter on white noise */
        double w = grand();
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856; b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
        v = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
        break;
      }
      case SIG_CHIRP: {
        double f0 = P(0, 100), f1 = P(1, 8000), A = P(2, 0.5), ph;
        if (P(3, 1) > 0.5 && f0 > 0 && f1 > 0) { double k = log(f1 / f0) / dur; ph = 2 * M_PI * f0 * (exp(k * t) - 1) / k; }
        else ph = 2 * M_PI * (f0 * t + 0.5 * (f1 - f0) / dur * t * t);
        v = A * sin(ph);
        break;
      }
      case SIG_AM: v = P(3, 0.5) * (1 + P(2, 0.5) * sin(2 * M_PI * P(1, 4) * t)) / (1 + P(2, 0.5)) * sin(2 * M_PI * P(0, 1000) * t); break;
      case SIG_FM: v = P(3, 0.5) * sin(2 * M_PI * P(0, 1000) * t + P(2, 100) / P(1, 5) * sin(2 * M_PI * P(1, 5) * t)); break;
      case SIG_SILENCE: v = 0; break;
      case SIG_CLIPPED: v = P(1, 2.0) * sin(2 * M_PI * P(0, 440) * t); if (v > 1) v = 1; if (v < -1) v = -1; break;
      case SIG_STEREO_PHASE: {
        double f = P(0, 500), A = P(1, 0.5), ph = P(2, 90) * M_PI / 180, dl = P(3, 0) / 1000.0;
        v = A * sin(2 * M_PI * f * t);
        v2 = A * sin(2 * M_PI * f * (t - dl) - ph);
        break;
      }
      case SIG_CLICKS: {
        double per = 60.0 / P(0, 120), A = P(1, 0.8), cl = P(2, 5) / 1000.0;
        double ph = fmod(t, per);
        v = ph < cl ? A * exp(-ph / (cl / 5)) * sin(2 * M_PI * 2000 * ph) : 0;
        break;
      }
      default: v = 0;
    }
    x[i * (size_t)ch] = (float)v;
    if (ch == 2) x[i * 2 + 1] = (float)(isnan(v2) ? v : v2);
    sumsq += v * v;
  }
  if (type == SIG_WHITE || type == SIG_PINK) { /* scale to the requested RMS */
    double r = sqrt(sumsq / n), want = P(0, 0.1);
    if (r > 0) for (size_t i = 0; i < n * (size_t)ch; i++) x[i] = (float)(x[i] * want / r);
  }
  static const char *names[] = {"sine", "multi-tone", "harmonic", "white noise", "pink noise", "chirp", "AM tone", "FM tone", "silence", "clipped sine", "stereo phase", "click train"};
  if (desc) snprintf(desc, dl, "%s", (type >= 0 && type <= 11) ? names[type] : "unknown");
  return x;
#undef P
}
