#!/usr/bin/env python3
"""Scientific validation of the Pocket Sound Lab engine.

Every check compares the engine's output with an independent reference:
an analytic value, NumPy/SciPy computed from the same WAV file, or FFmpeg's
ebur128 filter. The engine is called through a command-line front end that
uses the same dispatcher as the apps:

  python3 tests/validate.py --engine "build/psl_cli"              # native C
  python3 tests/validate.py --engine "node tests/wasm_cli.mjs"     # WebAssembly

Results: tests/results/validation-<label>.json and .md
"""
import argparse, json, math, os, shlex, subprocess, sys, tempfile, time
import numpy as np
from scipy import signal, stats
from scipy.io import wavfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument("--engine", default=os.path.join(ROOT, "build", "psl_cli"))
ap.add_argument("--label", default="native")
ap.add_argument("--out", default=os.path.join(ROOT, "tests", "results"))
ap.add_argument("--signals", default=os.path.join(ROOT, "tests", "signals"))
args = ap.parse_args()
ENG = shlex.split(args.engine)
os.makedirs(args.out, exist_ok=True)
os.makedirs(args.signals, exist_ok=True)
checks = []


def run(*a):
    r = subprocess.run(ENG + [str(x) for x in a], capture_output=True, text=True)
    if r.returncode != 0 and not r.stdout.strip():
        raise RuntimeError(f"engine failed: {' '.join(map(str, a))}: {r.stderr}")
    return r.stdout


def analyze(path, *params):
    return json.loads(run("analyze", path, *params))


def check(area, cid, desc, expected, actual, tol, ref, rel=False):
    ok = actual is not None and expected is not None and isinstance(actual, (int, float)) and math.isfinite(actual)
    if ok:
        err = abs(actual - expected)
        lim = tol * abs(expected) if rel else tol
        ok = err <= lim + 1e-12
    checks.append(dict(area=area, id=cid, description=desc, expected=expected, actual=actual,
                       tolerance=(f"{tol*100:g}% relative" if rel else f"±{tol:g}"), reference=ref,
                       result="PASS" if ok else "FAIL"))


def check_bool(area, cid, desc, cond, detail, ref):
    checks.append(dict(area=area, id=cid, description=desc, expected=True, actual=detail, tolerance="condition",
                       reference=ref, result="PASS" if cond else "FAIL"))


def feat(d, g, k):
    return d["features"][g][k]["v"]


def status(d, g, k):
    return d["features"][g][k]["s"]


def gen(name, typ, fs, dur, ch, fmt, *p):
    path = os.path.join(args.signals, name + ".wav")
    run("gen", typ, fs, dur, ch, fmt, path, *p)
    return path


def load(path):
    fs, x = wavfile.read(path)
    if x.dtype == np.int16:
        x = x.astype(np.float64) / 32768.0
    elif x.dtype == np.int32:
        x = x.astype(np.float64) / 2147483648.0
    else:
        x = x.astype(np.float64)
    return fs, x


def ebur128(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True)
    out = r.stderr.split("Summary:")[-1]
    def grab(label):
        for line in out.splitlines():
            if line.strip().startswith(label):
                try:
                    return float(line.split(":")[1].split()[0])
                except Exception:
                    return None
        return None
    return dict(I=grab("I:"), LRA=grab("LRA:"), TP=grab("Peak:"))


t_start = time.time()
# ---------------------------------------------------------------- signals
S = {}
S["sine1k"] = gen("sine_1000Hz_-6dBFS_48k", 0, 48000, 10, 1, 24, 1000, 0.5)
S["sine997fs"] = gen("sine_997Hz_0dBFS_48k", 0, 48000, 10, 1, 32, 997, 1.0)
S["sine100"] = gen("sine_100Hz_48k", 0, 48000, 10, 1, 32, 100, 0.5)
S["sine10k"] = gen("sine_10kHz_48k", 0, 48000, 10, 1, 32, 10000, 0.5)
S["multi"] = gen("multitone_440_1000_3000_44k", 1, 44100, 10, 1, 32, 440, 0.3, 1000, 0.2, 3000, 0.1)
S["harm"] = gen("harmonic_220Hz_8_44k", 2, 44100, 10, 1, 32, 220, 0.5, 8, 1)
S["white"] = gen("white_noise_rms0.1_44k", 3, 44100, 20, 1, 32, 0.1, 1)
S["pink"] = gen("pink_noise_rms0.1_44k", 4, 44100, 30, 1, 32, 0.1, 2)
S["chirp"] = gen("chirp_100-8000Hz_44k", 5, 44100, 10, 1, 32, 100, 8000, 0.5, 1)
S["am"] = gen("am_1000Hz_4Hz_44k", 6, 44100, 10, 1, 32, 1000, 4, 0.5, 0.5)
S["fm"] = gen("fm_1000Hz_5Hz_100dev_44k", 7, 44100, 10, 1, 32, 1000, 5, 100, 0.5)
S["silence"] = gen("silence_44k", 8, 44100, 5, 1, 16)
S["clipped"] = gen("clipped_sine_440Hz_44k", 9, 44100, 5, 1, 16, 440, 2.0)
S["st90"] = gen("stereo_500Hz_phase90_48k", 10, 48000, 10, 2, 32, 500, 0.5, 90, 0)
S["stdelay"] = gen("stereo_noise_delay_1ms_48k", 10, 48000, 10, 2, 32, 800, 0.5, 0, 1.0)
S["clicks"] = gen("clicks_120bpm_44k", 11, 44100, 20, 1, 16, 120, 0.8, 5)
S["sine16"] = gen("sine_1000Hz_16bit_44k", 0, 44100, 5, 1, 16, 1000, 0.5)

A = {k: analyze(v) for k, v in S.items()}

# ---------------------------------------------------------------- amplitude
for k in ["sine1k", "multi", "white", "pink", "clipped", "sine16", "harm"]:
    fs, x = load(S[k])
    d = A[k]
    check("amplitude", f"{k}.rms", f"RMS of {k}", float(np.sqrt(np.mean(x ** 2))), feat(d, "levels", "rms"), 1e-5, "NumPy sqrt(mean(x^2))", rel=True)
    check("amplitude", f"{k}.peak", f"Peak of {k}", float(np.max(np.abs(x))), feat(d, "levels", "peak"), 1e-6, "NumPy max|x|")
    check("amplitude", f"{k}.mean", f"Mean (DC) of {k}", float(np.mean(x)), feat(d, "levels", "mean"), 1e-6, "NumPy mean")
    check("amplitude", f"{k}.crest", f"Crest factor of {k}", float(np.max(np.abs(x)) / np.sqrt(np.mean(x ** 2))), feat(d, "levels", "crest_factor"), 1e-3, "NumPy peak/RMS", rel=True)
    zc = np.sum(np.diff(np.sign(x[x != 0])) != 0) / (len(x) / fs)
    check("temporal", f"{k}.zcr", f"Zero-crossing rate of {k}", float(zc), feat(d, "temporal", "zcr_per_s"), 1e-3, "NumPy sign changes per second", rel=True)
check("amplitude", "sine1k.rms_dbfs", "RMS level of a 0.5 amplitude sine", 20 * math.log10(0.5 / math.sqrt(2)), feat(A["sine1k"], "levels", "rms_dbfs"), 0.01, "analytic: 20 log10(A/sqrt 2)")
check("amplitude", "sine1k.crest_db", "Crest factor of a sine", 20 * math.log10(math.sqrt(2)), feat(A["sine1k"], "levels", "crest_factor_db"), 0.01, "analytic: 3.01 dB")
check_bool("amplitude", "clipped.detect", "Clipping is detected in a clipped sine", feat(A["clipped"], "levels", "clipped_runs") > 0 and any("Clipping" in w for w in A["clipped"]["warnings"]),
           feat(A["clipped"], "levels", "clipped_runs"), "generator clips at full scale")
check_bool("amplitude", "sine1k.noclip", "No clipping reported for an unclipped sine", feat(A["sine1k"], "levels", "clipped_runs") == 0, feat(A["sine1k"], "levels", "clipped_runs"), "generator")
check_bool("amplitude", "silence.na", "Levels of digital silence are marked not available", status(A["silence"], "levels", "rms_dbfs") == "na" and status(A["silence"], "spectral", "centroid_hz") == "na",
           [status(A["silence"], "levels", "rms_dbfs"), status(A["silence"], "spectral", "centroid_hz")], "definition")

# ---------------------------------------------------------------- loudness
check("loudness", "sine997.lufs", "Integrated loudness of a full-scale 997 Hz mono sine", -3.01, feat(A["sine997fs"], "loudness", "integrated_lufs"), 0.05, "ITU-R BS.1770 (full-scale 1 kHz sine = -3.01 LKFS in one channel)")
for k in ["sine1k", "pink", "white", "multi", "clicks", "st90", "am", "chirp"]:
    e = ebur128(S[k])
    if e["I"] is not None:
        check("loudness", f"{k}.lufs_ffmpeg", f"Integrated loudness of {k} vs FFmpeg ebur128", e["I"], feat(A[k], "loudness", "integrated_lufs"), 0.15, "FFmpeg ebur128 (shown to 0.1 LU)")
    if e["TP"] is not None and k in ("sine1k", "multi", "chirp", "st90", "clicks"):
        check("loudness", f"{k}.truepeak_ffmpeg", f"True peak of {k} vs FFmpeg ebur128", e["TP"], feat(A[k], "levels", "true_peak_dbtp"), 0.25, "FFmpeg ebur128 peak=true (shown to 0.1 dB)")
    if e["LRA"] is not None and k in ("pink", "am", "chirp"):
        check("loudness", f"{k}.lra_ffmpeg", f"Loudness range of {k} vs FFmpeg ebur128", e["LRA"], feat(A[k], "loudness", "loudness_range_lu"), 0.6, "FFmpeg ebur128 (histogram method, 0.1 LU display)")

# ---------------------------------------------------------------- weighting
for k, f, aw, cw in [("sine1k", 1000, 0.0, 0.0), ("sine100", 100, -19.1, -0.3), ("sine10k", 10000, -2.5, -4.4)]:
    leq = feat(A[k], "weighted", "leq_dbfs")
    check("weighting", f"{k}.A", f"A-weighting at {f} Hz", aw, feat(A[k], "weighted", "laeq_dbfs") - leq, 0.15, "IEC 61672-1 table (0.1 dB rounding)")
    check("weighting", f"{k}.C", f"C-weighting at {f} Hz", cw, feat(A[k], "weighted", "lceq_dbfs") - leq, 0.15, "IEC 61672-1 table (0.1 dB rounding)")
cal = analyze(S["sine1k"], 4096, 1, 0.5, 20, 0, 0, 0, 0, 600, -60, 50, 1000, 100.0, 1)
check("weighting", "cal.spl", "Calibrated level = digital level + offset", feat(A["sine1k"], "levels", "rms_dbfs") + 100.0, feat(cal, "weighted", "leq_db_spl"), 1e-3, "definition of the calibration offset")
check_bool("weighting", "uncal.spl", "SPL is not reported without calibration", feat(A["sine1k"], "weighted", "leq_db_spl") is None and status(A["sine1k"], "weighted", "leq_db_spl") == "na", status(A["sine1k"], "weighted", "leq_db_spl"), "PRD section 6")
la = feat(cal, "weighted", "laeq_db")
check("weighting", "cal.dose", "NIOSH dose for 10 s at the measured LAeq", 100 * (10 / 3600) / (8 / 2 ** ((la - 85) / 3)), feat(cal, "weighted", "niosh_dose_pct"), 1e-3, "NIOSH 1998 formula", rel=True)

# ---------------------------------------------------------------- spectral (vs SciPy Welch on the same file)
for k in ["multi", "white", "pink", "harm", "chirp", "sine1k"]:
    fs, x = load(S[k])
    N = 4096
    f, P = signal.welch(x, fs, window="hann", nperseg=N, noverlap=N // 2, detrend=False, scaling="density")
    d = A[k]
    psd = np.array([v if v is not None else -300 for v in d["viz"]["psd"]["db"]])
    ref_db = 10 * np.log10(np.maximum(P, 1e-30))
    mask = ref_db > ref_db.max() - 60
    err = float(np.max(np.abs(psd[: len(ref_db)][mask] - ref_db[mask])))
    check("spectral", f"{k}.welch", f"Welch PSD of {k}: largest difference over bins within 60 dB of the maximum (dB)", 0.0, err, 0.01, "scipy.signal.welch(hann, 4096, 50%, no detrend)")
    sel = (f >= 20) & (f <= fs / 2)
    ps, fsel = P[sel], f[sel]
    c = np.sum(fsel * ps) / np.sum(ps)
    check("spectral", f"{k}.centroid", f"Spectral centroid of {k}", float(c), feat(d, "spectral", "centroid_hz"), 1e-4, "SciPy Welch PSD, sum(f P)/sum(P)", rel=True)
    bw = math.sqrt(np.sum((fsel - c) ** 2 * ps) / np.sum(ps))
    check("spectral", f"{k}.bandwidth", f"Spectral bandwidth of {k}", bw, feat(d, "spectral", "bandwidth_hz"), 1e-4, "SciPy Welch PSD, second central moment", rel=True)
    pn = ps / ps.sum()
    H = float(-np.sum(pn[pn > 0] * np.log2(pn[pn > 0])))
    check("spectral", f"{k}.entropy", f"Spectral entropy of {k} (bits)", H, feat(d, "spectral", "entropy_bits"), 1e-4, "Shannon entropy of the normalised Welch PSD", rel=True)
    fl = float(np.exp(np.mean(np.log(ps + 1e-30))) / np.mean(ps))
    check("spectral", f"{k}.flatness", f"Spectral flatness of {k}", fl, feat(d, "spectral", "flatness"), 1e-3 if fl > 1e-6 else 1.0, "geometric / arithmetic mean of the Welch PSD", rel=True)
    cs = np.cumsum(ps)
    r85 = float(fsel[np.searchsorted(cs, 0.85 * cs[-1])])
    check("spectral", f"{k}.rolloff", f"Spectral roll-off 85% of {k}", r85, feat(d, "spectral", "rolloff85_hz"), fs / N + 1e-9, "cumulative Welch PSD (one bin tolerance)")
check("spectral", "sine1k.dominant", "Dominant frequency of a 1000 Hz sine", 1000.0, feat(A["sine1k"], "spectral", "dominant_hz"), 1.0, "analytic (bin width 11.7 Hz, parabolic interpolation)")
check("spectral", "sine10k.dominant", "Dominant frequency of a 10 kHz sine", 10000.0, feat(A["sine10k"], "spectral", "dominant_hz"), 2.0, "analytic")
pk = sorted(p["hz"] for p in A["multi"]["peaks"][:3])
for want, got in zip([440, 1000, 3000], pk + [None] * 3):
    check("spectral", f"multi.peak{want}", f"Spectral peak at {want} Hz in a three-tone signal", want, got, 2.0, "analytic")
check("spectral", "pink.slope", "Spectral slope of pink noise (dB/octave)", -3.01, feat(A["pink"], "spectral", "slope_db_oct"), 0.3, "analytic: pink noise falls 3 dB per octave")
check("spectral", "white.slope", "Spectral slope of white noise (dB/octave)", 0.0, feat(A["white"], "spectral", "slope_db_oct"), 0.3, "analytic: flat")
# ---------------------------------------------------------------- bands
oct_ = [b for b in A["pink"]["bands"]["octave"] if b["s"] == "ok" and 60 < b["lo"] and b["hi"] < 18000]
lv = [b["dbfs"] for b in oct_]
check("bands", "pink.octaves", "Pink noise: spread of octave-band levels 63 Hz-8 kHz (dB)", 0.0, float(max(lv) - min(lv)), 1.0, "equal energy per octave")
fs, x = load(S["white"])
f, P = signal.welch(x, fs, window="hann", nperseg=4096, noverlap=2048, detrend=False)
mid = [b for b in A["white"]["bands"]["preset"] if b["name"] == "Midrange"][0]
ref = np.sum(P[(f >= 500) & (f < 2000)]) * (f[1] - f[0])
check("bands", "white.mid", "White noise: 500-2000 Hz band power (dBFS)", 10 * math.log10(ref), mid["dbfs"], 0.05, "integral of the SciPy Welch PSD")
mid1 = [b for b in A["sine1k"]["bands"]["preset"] if b["name"] == "Midrange"][0]
check("bands", "sine1k.share", "1 kHz sine: share of energy in the 500-2000 Hz band (%)", 100.0, mid1["share_pct"], 0.01, "analytic")
hb = [b for b in A["white"]["bands"]["third_octave"] if b["lo"] > 22050]
check_bool("bands", "nyquist", "Bands above Nyquist are marked not available", all(b["s"] == "na" for b in hb), [b["s"] for b in hb], "PRD section 8")
# ---------------------------------------------------------------- pitch
check("pitch", "harm.f0", "Fundamental of a 220 Hz harmonic tone", 220.0, feat(A["harm"], "pitch", "f0_median_hz"), 0.5, "analytic (YIN)")
check("pitch", "sine1k.f0", "Fundamental of a 1000 Hz sine", 1000.0, feat(A["sine1k"], "pitch", "f0_median_hz"), 2.0, "analytic (YIN)")
check("pitch", "harm.count", "Number of harmonics in an 8-harmonic tone", 8, feat(A["harm"], "pitch", "harmonic_count"), 0, "generator")
hr = {h["k"]: h["rel_db"] for h in A["harm"]["harmonics"]}
check("pitch", "harm.h2", "Second harmonic level relative to the first (1/k amplitudes)", 20 * math.log10(0.5), hr.get(2), 0.1, "analytic: -6.02 dB")
check("pitch", "harm.h4", "Fourth harmonic level relative to the first", 20 * math.log10(0.25), hr.get(4), 0.1, "analytic: -12.04 dB")
check_bool("pitch", "white.unpitched", "White noise is reported as having no stable pitch", status(A["white"], "pitch", "f0_median_hz") == "na", status(A["white"], "pitch", "f0_median_hz"), "PRD section 9: do not force numbers")
fmsd = feat(A["fm"], "pitch", "pitch_sd_cents")
ref_sd = float(np.std(1200 * np.log2((1000 + 100 * np.sin(np.linspace(0, 2 * np.pi, 10000))) / 1000)))
check("pitch", "fm.sd", "Pitch variation of an FM tone (1000 +- 100 Hz, cents)", ref_sd, fmsd, 0.1, "analytic SD of the instantaneous frequency in cents", rel=True)
check_bool("pitch", "harm.hnr", "Harmonics-to-noise ratio of a clean harmonic tone is at least 30 dB", (feat(A["harm"], "pitch", "hnr_db") or 0) >= 30, feat(A["harm"], "pitch", "hnr_db"), "clean synthetic tone")
# ---------------------------------------------------------------- temporal
check("temporal", "clicks.tempo", "Tempo of a 120 BPM click train", 120.0, feat(A["clicks"], "temporal", "tempo_bpm"), 1.5, "generator")
check("temporal", "clicks.onsets", "Onsets in 20 s at 120 BPM", 40, feat(A["clicks"], "temporal", "onset_count"), 1, "generator (first click at t=0 may be missed)")
check("temporal", "clicks.regularity", "Rhythm regularity of a metronome", 1.0, feat(A["clicks"], "temporal", "rhythm_regularity"), 0.02, "generator: equal intervals")
check("temporal", "am.modulation", "Modulation frequency of a 4 Hz AM tone", 4.0, feat(A["am"], "temporal", "modulation_hz"), 0.15, "generator")
check_bool("temporal", "sine.notempo", "A steady tone reports no tempo", status(A["sine1k"], "temporal", "tempo_bpm") == "na", status(A["sine1k"], "temporal", "tempo_bpm"), "PRD section 9")
check("temporal", "silence.fraction", "Silence fraction of digital silence", 1.0, feat(A["silence"], "temporal", "silence_fraction"), 0.0, "definition")
cser = [v for v in A["chirp"]["viz"]["series"]["centroid_hz"]["v"] if v is not None]
rho = stats.spearmanr(np.arange(len(cser)), cser).statistic
check("temporal", "chirp.rising", "Centroid of a rising chirp increases over time (Spearman rho)", 1.0, float(rho), 0.02, "generator")
# ---------------------------------------------------------------- stereo
st = A["st90"]["features"]["stereo"]
check("stereo", "st90.phase", "Phase difference of a 90 degree stereo pair", 90.0, st["phase_at_peak_deg"]["v"], 1.0, "generator")
check("stereo", "st90.corr", "Correlation of channels 90 degrees apart", 0.0, st["correlation"]["v"], 0.001, "analytic cos(90 deg)")
check("stereo", "st90.balance", "Balance of equal-level channels", 0.0, st["balance_db"]["v"], 0.01, "generator")
std = A["stdelay"]["features"]["stereo"]
fs, xx = load(S["stdelay"])
check("stereo", "delay.corr", "Correlation of a 800 Hz pair delayed by 1 ms", float(np.corrcoef(xx[:, 0], xx[:, 1])[0, 1]), std["correlation"]["v"], 1e-4, "NumPy corrcoef")
check("stereo", "delay.phase", "Phase of left relative to right for a 1 ms delay at 800 Hz", 288.0 - 360.0, st_ph if (st_ph := std["phase_at_peak_deg"]["v"]) is not None else None, 2.0, "analytic: 360*800*0.001 = 288 deg = -72 deg")
check("stereo", "st90.lufs_ch", "Per-channel loudness is 3 dB below the two-channel total", feat(A["st90"], "loudness", "integrated_lufs") - 3.0103, st["left_lufs"]["v"], 0.02, "BS.1770 channel sum")

# ---------------------------------------------------------------- statistics vs SciPy
rng = np.random.default_rng(20261227)
n = 60
x1 = rng.normal(size=n)
pos = 0.8 * x1 + 0.6 * rng.normal(size=n)
neg = -0.7 * x1 + 0.7 * rng.normal(size=n)
unc = rng.normal(size=n)
nonlin = np.exp(x1)            # monotone, curved
quad = x1 ** 2                  # symmetric, Pearson ~ 0
reg_y = 2.0 * x1 + 1.0 + 0.5 * rng.normal(size=n)
M = np.column_stack([x1, pos, neg, unc, nonlin, quad])
Mm = M.copy()
Mm[[3, 17, 40], 1] = np.nan     # missing values
Mm[[8], 3] = np.nan
ddir = os.path.join(ROOT, "tests", "data", "stats")
os.makedirs(ddir, exist_ok=True)


def save_csv(name, arr, header):
    p = os.path.join(ddir, name)
    with open(p, "w") as fh:
        fh.write(",".join(header) + "\n")
        for row in arr:
            fh.write(",".join("" if (isinstance(v, float) and math.isnan(v)) else repr(float(v)) for v in row) + "\n")
    q = p + ".nohdr"
    with open(q, "w") as fh:
        for row in arr:
            fh.write(",".join("NaN" if (isinstance(v, float) and math.isnan(v)) else repr(float(v)) for v in row) + "\n")
    return q


hdr = ["x", "positive", "negative", "uncorrelated", "exp_x", "x_squared"]
pM = save_csv("correlation_known.csv", M, hdr)
pMm = save_csv("correlation_missing.csv", Mm, hdr)
for method, name in [(0, "pearson"), (1, "spearman")]:
    out = json.loads(run("stats", "corr", pMm, method, 0, 3, 0))
    pairs = []
    for a in range(6):
        for b in range(a + 1, 6):
            ok = ~np.isnan(Mm[:, a]) & ~np.isnan(Mm[:, b])
            r = stats.pearsonr(Mm[ok, a], Mm[ok, b]) if method == 0 else stats.spearmanr(Mm[ok, a], Mm[ok, b])
            check("statistics", f"{name}.r[{a},{b}]", f"{name.title()} r, variables {hdr[a]} x {hdr[b]} (pairwise missing)", float(r.statistic), out["r"][a][b], 1e-9, f"scipy.stats.{name}r")
            check("statistics", f"{name}.p[{a},{b}]", f"{name.title()} p, {hdr[a]} x {hdr[b]}", float(r.pvalue), out["p_raw"][a][b], max(1e-9, 1e-6 * r.pvalue), f"scipy.stats.{name}r")
            pairs.append(((a, b), float(r.pvalue)))
            if method == 0 and a == 0 and b == 1:
                ci = r.confidence_interval(0.95)
                check("statistics", "pearson.ci_lo", "Pearson 95% CI lower bound (Fisher z)", float(ci.low), out["ci_lo"][0][1], 1e-6, "scipy pearsonr().confidence_interval")
                check("statistics", "pearson.ci_hi", "Pearson 95% CI upper bound (Fisher z)", float(ci.high), out["ci_hi"][0][1], 1e-6, "scipy pearsonr().confidence_interval")
    pv = np.array([p for _, p in pairs])
    bh = stats.false_discovery_control(pv, method="bh")
    for (ab, _), want in zip(pairs, bh):
        check("statistics", f"{name}.bh[{ab[0]},{ab[1]}]", f"{name.title()} Benjamini-Hochberg adjusted p {hdr[ab[0]]} x {hdr[ab[1]]}", float(want), out["p_adj"][ab[0]][ab[1]], 1e-9 + 1e-6 * want, "scipy.stats.false_discovery_control(bh)")
check("statistics", "nonlinear.spearman", "Spearman rho of a monotone curved relation is 1", 1.0, json.loads(run("stats", "corr", pM, 1, 0, 0, 0))["r"][0][4], 1e-12, "definition")
qr = json.loads(run("stats", "corr", pM, 0, 0, 0, 0))["r"][0][5]
check("statistics", "quadratic.pearson", "Pearson r of y = x^2 (non-monotone) vs SciPy", float(stats.pearsonr(x1, quad).statistic), qr, 1e-9, "scipy pearsonr (near 0 although y depends on x)")
# holm on a constructed p set via a correlation of uncorrelated noise
out = json.loads(run("stats", "corr", pM, 0, 0, 2, 0))
pairs = [(a, b) for a in range(6) for b in range(a + 1, 6)]
praw = np.array([out["p_raw"][a][b] for a, b in pairs])
order = np.argsort(praw)
m = len(praw)
holm = np.empty(m)
run_max = 0
for i, j in enumerate(order):
    run_max = max(run_max, min(1, (m - i) * praw[j]))
    holm[j] = run_max
for (a, b), want in zip(pairs, holm):
    check("statistics", f"holm[{a},{b}]", f"Holm-adjusted p {hdr[a]} x {hdr[b]}", float(want), out["p_adj"][a][b], 1e-12, "Holm (1979) step-down, computed in NumPy")
# constant variable
Mc = np.column_stack([x1, np.full(n, 3.0)])
pc = save_csv("constant_variable.csv", Mc, ["x", "constant"])
oc = json.loads(run("stats", "corr", pc, 0, 0, 0, 0))
check_bool("statistics", "constant.warn", "A constant variable gives no correlation and a warning", oc["r"][0][1] is None and any("no variation" in w for w in oc["warnings"]), oc["r"][0][1], "definition")
# regression
R = np.column_stack([x1, reg_y])
R[5, 1] = np.nan
pr = save_csv("regression_known.csv", R, ["x", "y"])
og = json.loads(run("stats", "regress", pr, 0))
ok = ~np.isnan(R[:, 1])
lr = stats.linregress(R[ok, 0], R[ok, 1])
for key, want in [("slope", lr.slope), ("intercept", lr.intercept), ("r", lr.rvalue), ("slope_p", lr.pvalue), ("slope_se", lr.stderr), ("intercept_se", lr.intercept_stderr)]:
    check("statistics", f"regress.{key}", f"Linear regression {key}", float(want), og[key], 1e-9 + 1e-7 * abs(want), "scipy.stats.linregress")
check("statistics", "regress.true_slope", "Recovered slope of y = 2x + 1 + noise", 2.0, og["slope"], 0.25, "known generating model")
# outlier
Ro = R.copy(); Ro[10, 1] = 40.0
po = save_csv("regression_outlier.csv", Ro, ["x", "y"])
oo = json.loads(run("stats", "regress", po, 0))
check_bool("statistics", "regress.outlier", "An injected outlier is flagged", oo["outliers"] >= 1, oo["outliers"], "point at 40 on a line near 0")
# describe
dv = Mm[:, 1]
od = json.loads(run("stats", "describe", save_csv("describe.csv", dv.reshape(-1, 1), ["v"])))
vv = dv[~np.isnan(dv)]
for key, want in [("mean", np.mean(vv)), ("sd", np.std(vv, ddof=1)), ("median", np.median(vv)), ("skewness", stats.skew(vv, bias=False)), ("excess_kurtosis", stats.kurtosis(vv, bias=False)), ("iqr", stats.iqr(vv))]:
    check("statistics", f"describe.{key}", f"Descriptive {key}", float(want), od[key], 1e-9 + 1e-9 * abs(want), "NumPy / scipy.stats")
check("statistics", "describe.p90", "90th percentile", float(np.percentile(vv, 90)), od["percentiles"]["p90"], 1e-12, "numpy.percentile (linear)")
check("statistics", "describe.missing", "Missing-value count", 3, od["missing"], 0, "dataset has 3 missing values")
# groups
g = np.repeat([1.0, 2.0, 3.0], 20)
yv = np.concatenate([rng.normal(0, 1, 20), rng.normal(0.8, 1, 20), rng.normal(1.5, 2, 20)])
G2 = np.column_stack([yv[:40], g[:40]])
pg2 = save_csv("groups_two.csv", G2, ["y", "group"])
o2 = json.loads(run("stats", "groups", pg2, 0))
a1, a2 = yv[:20], yv[20:40]
tt = stats.ttest_ind(a1, a2, equal_var=False)
check("statistics", "welch.t", "Welch t", float(tt.statistic), o2["welch_t"]["t"], 1e-8, "scipy.stats.ttest_ind(equal_var=False)")
check("statistics", "welch.p", "Welch p", float(tt.pvalue), o2["welch_t"]["p"], 1e-9 + 1e-6 * tt.pvalue, "scipy.stats.ttest_ind(equal_var=False)")
mw = stats.mannwhitneyu(a1, a2, method="asymptotic", use_continuity=True)
check("statistics", "mw.u", "Mann-Whitney U", float(mw.statistic), o2["mann_whitney"]["u"], 1e-9, "scipy.stats.mannwhitneyu(asymptotic)")
check("statistics", "mw.p", "Mann-Whitney p", float(mw.pvalue), o2["mann_whitney"]["p"], 1e-9 + 1e-6 * mw.pvalue, "scipy.stats.mannwhitneyu(asymptotic)")
sp = math.sqrt(((19) * np.var(a1, ddof=1) + 19 * np.var(a2, ddof=1)) / 38)
check("statistics", "cohen.d", "Cohen's d (pooled SD)", float((a1.mean() - a2.mean()) / sp), o2["welch_t"]["cohens_d"], 1e-9, "textbook formula in NumPy")
G3 = np.column_stack([yv, g])
o3 = json.loads(run("stats", "groups", save_csv("groups_three.csv", G3, ["y", "group"]), 0))
fo = stats.f_oneway(yv[:20], yv[20:40], yv[40:])
kw = stats.kruskal(yv[:20], yv[20:40], yv[40:])
lv = stats.levene(yv[:20], yv[20:40], yv[40:], center="median")
check("statistics", "anova.f", "One-way ANOVA F", float(fo.statistic), o3["anova"]["f"], 1e-8, "scipy.stats.f_oneway")
check("statistics", "anova.p", "One-way ANOVA p", float(fo.pvalue), o3["anova"]["p"], 1e-9 + 1e-6 * fo.pvalue, "scipy.stats.f_oneway")
check("statistics", "kruskal.h", "Kruskal-Wallis H", float(kw.statistic), o3["kruskal"]["h"], 1e-8, "scipy.stats.kruskal")
check("statistics", "kruskal.p", "Kruskal-Wallis p", float(kw.pvalue), o3["kruskal"]["p"], 1e-9 + 1e-6 * kw.pvalue, "scipy.stats.kruskal")
check("statistics", "levene.f", "Brown-Forsythe F", float(lv.statistic), o3["levene"]["f"], 1e-8, "scipy.stats.levene(center='median')")
# PCA
op = json.loads(run("stats", "pca", pM, 1))
Z = (M - M.mean(0)) / M.std(0, ddof=1)
ev = np.sort(np.linalg.eigvalsh(np.corrcoef(Z.T)))[::-1]
for i in range(3):
    check("statistics", f"pca.eig{i+1}", f"PCA eigenvalue {i+1} (correlation matrix)", float(ev[i]), op["eigenvalues"][i], 1e-9, "numpy.linalg.eigvalsh")
check("statistics", "pca.explained1", "PCA explained variance of component 1 (%)", float(100 * ev[0] / ev.sum()), op["explained_pct"][0], 1e-6, "numpy.linalg.eigvalsh")
w_, V_ = np.linalg.eigh(np.corrcoef(Z.T))
v1 = V_[:, np.argmax(w_)]
v1 = v1 if v1[np.argmax(np.abs(v1))] > 0 else -v1
check("statistics", "pca.vec1", "PCA first eigenvector, largest absolute difference", 0.0, float(np.max(np.abs(np.array([r[0] for r in op["eigenvectors"]]) - v1))), 1e-7, "numpy.linalg.eigh (same sign rule)")
sc1 = Z @ v1
check("statistics", "pca.score1", "PCA scores on component 1, largest absolute difference", 0.0, float(np.max(np.abs(np.array([r[0] for r in op["scores"]]) - sc1))), 1e-7, "NumPy projection")

# ---------------------------------------------------------------- MP3 decoding vs FFmpeg
mp3 = os.path.join(args.signals, "multitone_44k_192kbps.mp3")
subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", S["multi"], "-b:a", "192k", mp3], check=True)
dm = analyze(mp3)
ref_wav = os.path.join(tempfile.gettempdir(), "psl_mp3_ref.wav")
subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", mp3, "-c:a", "pcm_f32le", ref_wav], check=True)
fs, xr = load(ref_wav)
check("decoding", "mp3.rms", "MP3: RMS of decoded audio vs FFmpeg's decoder", float(np.sqrt(np.mean(xr ** 2))), feat(dm, "levels", "rms"), 0.002, "FFmpeg mp3 decoder", rel=True)
check("decoding", "mp3.frames", "MP3: number of decoded samples vs FFmpeg (encoder delay may differ)", len(xr), dm["source"]["total_frames"], 2400, "FFmpeg mp3 decoder")
check("decoding", "mp3.dominant", "MP3: dominant frequency of the 440 Hz component", 440.0, feat(dm, "spectral", "dominant_hz"), 2.0, "analytic")
info = json.loads(run("info", mp3))["info"]
check_bool("decoding", "mp3.meta", "MP3 metadata: format, 44.1 kHz, 1 channel, bitrate near 192 kbps", info["format"] == "MP3" and info["sample_rate"] == 44100 and info["channels"] == 1 and abs(info["bitrate_kbps"] - 192) < 15,
           {k: info[k] for k in ("format", "sample_rate", "channels", "bitrate_kbps")}, "FFmpeg encode settings")
import hashlib
check_bool("decoding", "sha256", "File checksum matches SHA-256 of the file bytes", info["sha256"] == hashlib.sha256(open(mp3, "rb").read()).hexdigest(), info["sha256"][:16], "Python hashlib")
info16 = json.loads(run("info", S["sine16"]))["info"]
check_bool("decoding", "wav.meta", "WAV metadata: PCM 16-bit, 44.1 kHz, 5 s", info16["bits_per_sample"] == 16 and info16["sample_rate"] == 44100 and abs(info16["duration_s"] - 5) < 1e-9, {k: info16[k] for k in ("codec", "sample_rate", "duration_s")}, "generator")
# reproducibility: same file, same settings -> identical output
r1 = run("analyze", S["pink"]); r2 = run("analyze", S["pink"])
check_bool("reproducibility", "identical", "Re-running the same analysis gives byte-identical results", r1 == r2, len(r1), "determinism")
seg = analyze(S["clicks"], 4096, 1, 0.5, 20, 0, 0, 2.0, 6.0)
check("reproducibility", "segment", "Segment 2.0-6.0 s is exactly 4 s long", 4.0, seg["segment"]["duration_s"], 1e-9, "segment boundaries")

# ---------------------------------------------------------------- report
el = time.time() - t_start
npass = sum(c["result"] == "PASS" for c in checks)
summary = dict(engine=args.label, engine_command=" ".join(ENG), checks=len(checks), passed=npass, failed=len(checks) - npass,
               seconds=round(el, 2), numpy=np.__version__, scipy=__import__("scipy").__version__,
               ffmpeg=subprocess.run(["ffmpeg", "-version"], capture_output=True, text=True).stdout.splitlines()[0],
               python=sys.version.split()[0], platform=os.uname().sysname + " " + os.uname().machine,
               version=json.loads(run("version")))
json.dump(dict(summary=summary, checks=checks), open(os.path.join(args.out, f"validation-{args.label}.json"), "w"), indent=1)
with open(os.path.join(args.out, f"validation-{args.label}.md"), "w") as fh:
    fh.write(f"# Validation results: {args.label}\n\n{npass} of {len(checks)} checks passed ({len(checks)-npass} failed) in {el:.1f} s.\n\n")
    fh.write(f"Engine: `{' '.join(ENG)}`, {summary['version']}\n\nReferences: NumPy {np.__version__}, SciPy {summary['scipy']}, {summary['ffmpeg']}, Python {summary['python']} on {summary['platform']}.\n\n")
    fh.write("| Result | Area | Check | Expected | Actual | Tolerance | Reference |\n|---|---|---|---|---|---|---|\n")
    fmt = lambda v: (f"{v:.6g}" if isinstance(v, float) else str(v)).replace("|", "/")
    for c in checks:
        fh.write(f"| {c['result']} | {c['area']} | {c['description']} | {fmt(c['expected'])} | {fmt(c['actual'])} | {c['tolerance']} | {c['reference']} |\n")
print(f"{args.label}: {npass}/{len(checks)} passed")
for c in checks:
    if c["result"] != "PASS":
        print("FAIL", c["id"], "expected", c["expected"], "actual", c["actual"], c["tolerance"])
sys.exit(0 if npass == len(checks) else 1)
