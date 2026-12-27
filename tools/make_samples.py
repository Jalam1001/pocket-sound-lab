#!/usr/bin/env python3
"""Makes the sample recordings in samples/audio/. Every sound is synthesised
from a fixed random seed, so the files are identical on every run and contain
no real recordings of anyone. Names say what each imitates; they are models
for testing and demonstration, not field recordings.

Needs NumPy and SciPy (developer machine or CI only, not the app).
"""
import json, os, wave, hashlib, subprocess, shutil
import numpy as np
from scipy import signal

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "samples", "audio")
FS = 44100
DUR = 4.0
N = int(FS * DUR)
t = np.arange(N) / FS

def bp(x, lo, hi, order=4):
    sos = signal.butter(order, [lo / (FS / 2), hi / (FS / 2)], "band", output="sos")
    return signal.sosfilt(sos, x)
def lp(x, f, order=4):
    return signal.sosfilt(signal.butter(order, f / (FS / 2), "low", output="sos"), x)
def hp(x, f, order=4):
    return signal.sosfilt(signal.butter(order, f / (FS / 2), "high", output="sos"), x)
def pink(rng, n):
    w = rng.standard_normal(n); X = np.fft.rfft(w); f = np.arange(len(X)); f[0] = 1
    return np.fft.irfft(X / np.sqrt(f), n)
def smooth_env(rng, n, rate_hz, depth):
    k = max(2, int(DUR * rate_hz) + 2)
    pts = rng.uniform(1 - depth, 1, k)
    return np.interp(np.linspace(0, k - 1, n), np.arange(k), pts)
def fade(x, ms=30):
    m = int(FS * ms / 1000); w = np.ones(len(x)); w[:m] = np.linspace(0, 1, m); w[-m:] = np.linspace(1, 0, m)
    return x * (w if x.ndim == 1 else w[:, None])
def norm(x, dbfs):
    rms = np.sqrt(np.mean(x ** 2)); return x * (10 ** (dbfs / 20) / rms)

# ---------- sound models ----------
def rain(rng, density, tone):
    x = 0.25 * hp(pink(rng, N), 300)
    drops = rng.poisson(density * DUR)
    for _ in range(drops):
        i = rng.integers(0, N - 2000); L = rng.integers(200, 1500); f = rng.uniform(tone * 0.6, tone * 1.6)
        tt = np.arange(L) / FS
        x[i:i + L] += rng.uniform(0.2, 1.0) * np.sin(2 * np.pi * f * tt * (1 + 3 * tt)) * np.exp(-tt * rng.uniform(40, 120))
    return x
def water(rng, center, mod):
    x = bp(rng.standard_normal(N), center * 0.3, center * 2.5)
    x *= smooth_env(rng, N, mod, 0.6)
    for _ in range(int(25 * DUR)):  # bubbles: short rising tones
        i = rng.integers(0, N - 3000); L = rng.integers(400, 2500); f0 = rng.uniform(400, 1800); tt = np.arange(L) / FS
        x[i:i + L] += 0.15 * np.sin(2 * np.pi * f0 * tt * (1 + 8 * tt)) * np.exp(-tt * 60)
    return x
def wind(rng, cutoff, gust):
    x = lp(pink(rng, N), cutoff, 2) * smooth_env(rng, N, gust, 0.85)
    return x + 0.02 * bp(rng.standard_normal(N), 600, 1200) * smooth_env(rng, N, 1.2, 0.9)
def birds(rng, f0, calls, trill):
    x = 0.01 * bp(pink(rng, N), 200, 8000)
    for _ in range(calls):
        i = rng.integers(0, N - FS // 2); L = int(FS * rng.uniform(0.08, 0.3)); tt = np.arange(L) / FS
        f = f0 * rng.uniform(0.8, 1.25) * (1 + 0.25 * np.sin(2 * np.pi * trill * tt)) * (1 + rng.uniform(-0.3, 0.4) * tt / tt[-1])
        ph = 2 * np.pi * np.cumsum(f) / FS
        env = np.sin(np.pi * tt / tt[-1]) ** 2
        x[i:i + L] += env * (np.sin(ph) + 0.25 * np.sin(2 * ph))
    return x
def machine(rng, f0, clicks_hz, roughness):
    x = sum((1 / k) * np.sin(2 * np.pi * f0 * k * t + rng.uniform(0, 6.28)) for k in range(1, 12))
    x *= 1 + 0.15 * np.sin(2 * np.pi * (f0 / 7) * t)
    period = int(FS / clicks_hz)
    for i in range(0, N - 600, period):
        L = 500; tt = np.arange(L) / FS
        x[i:i + L] += 1.5 * bp(rng.standard_normal(L), 2000, 9000, 2) * np.exp(-tt * 300)
    return x + roughness * bp(rng.standard_normal(N), 100, 6000)
def traffic(rng, cars, hum):
    x = 0.6 * lp(pink(rng, N), 900, 2)
    for _ in range(cars):
        c = rng.uniform(0, DUR); w = rng.uniform(0.6, 1.5)
        x += 1.5 * lp(rng.standard_normal(N), rng.uniform(400, 1500), 2) * np.exp(-((t - c) / w) ** 2)
    return x + hum * np.sin(2 * np.pi * 60 * t) + 0.5 * hum * np.sin(2 * np.pi * 120 * t)
def fan(rng, blade_hz, f_noise):
    x = bp(pink(rng, N), 80, f_noise)
    x += 0.3 * sum(np.sin(2 * np.pi * blade_hz * k * t) / k for k in range(1, 6))
    return x * (1 + 0.05 * np.sin(2 * np.pi * 0.5 * t))
def hum(rng, mains, h):
    x = sum((h ** (k - 1)) * np.sin(2 * np.pi * mains * k * t + rng.uniform(0, 6.28)) for k in range(1, 15))
    return x + 0.05 * pink(rng, N)
def chant(rng, f0):
    vib = f0 * (1 + 0.004 * np.sin(2 * np.pi * 5 * t)); ph = 2 * np.pi * np.cumsum(vib) / FS
    src = sum(np.sin(k * ph) / k ** 1.2 for k in range(1, 40))
    y = np.zeros(N)
    for fc, bw, g in ((500, 80, 1.0), (850, 90, 0.6), (2600, 160, 0.2)):  # vowel "o"-like formants
        b, a = signal.iirpeak(fc / (FS / 2), fc / bw); y += g * signal.lfilter(b, a, src)
    return y * (0.8 + 0.2 * smooth_env(rng, N, 0.5, 0.4))
def rhythm(rng, bpm):
    x = np.zeros(N); beat = 60 / bpm
    for k, tb in enumerate(np.arange(0, DUR, beat / 2)):
        i = int(tb * FS); L = min(6000, N - i); tt = np.arange(L) / FS
        if k % 2 == 0: x[i:i + L] += np.sin(2 * np.pi * 70 * tt * np.exp(-tt * 8)) * np.exp(-tt * 18)  # kick
        else: x[i:i + L] += 0.35 * hp(rng.standard_normal(L), 6000, 2) * np.exp(-tt * 60)  # hat
    return x
def bell(rng, f0):
    x = np.zeros(N)
    for start in (0.1, 2.1):
        i = int(start * FS); tt = np.arange(N - i) / FS
        for r, a, d in ((1, 1, 1.2), (2.76, 0.6, 2.0), (5.40, 0.4, 3.0), (8.93, 0.25, 4.5), (0.5, 0.3, 0.8)):
            x[i:] += a * np.sin(2 * np.pi * f0 * r * tt) * np.exp(-tt * d)
    return x

SPEC = [  # file, category, label, description, generator, level dBFS
    ("rain_light", "Rainfall", "Light rain", "Model of light rain: filtered pink noise with sparse droplet transients.", lambda r: rain(r, 120, 2500), -30),
    ("rain_steady", "Rainfall", "Steady rain", "Model of steady rain with denser droplets.", lambda r: rain(r, 600, 3000), -26),
    ("rain_heavy", "Rainfall", "Heavy rain", "Model of heavy rain: dense droplets over broadband noise.", lambda r: rain(r, 2000, 3500), -22),
    ("stream_small", "Flowing water", "Small stream", "Model of a small stream: band-limited noise with bubbling tones.", lambda r: water(r, 900, 3), -30),
    ("stream_fast", "Flowing water", "Fast stream", "Model of fast-flowing water with stronger modulation.", lambda r: water(r, 1400, 6), -25),
    ("river_low", "Flowing water", "River", "Model of a river: lower, broader flow noise.", lambda r: water(r, 500, 1.5), -27),
    ("wind_soft", "Wind", "Soft wind", "Model of soft wind: low-passed pink noise with slow gusts.", lambda r: wind(r, 500, 0.6), -32),
    ("wind_gusty", "Wind", "Gusty wind", "Model of gusty wind with stronger, faster gusts.", lambda r: wind(r, 900, 1.5), -26),
    ("wind_strong", "Wind", "Strong wind", "Model of strong wind with more high-frequency energy.", lambda r: wind(r, 1600, 1.0), -23),
    ("birds_sparse", "Birdsong", "Sparse birdsong", "Model of a few bird calls: frequency-modulated tones over faint background.", lambda r: birds(r, 3200, 8, 25), -30),
    ("birds_chorus", "Birdsong", "Dawn chorus", "Model of many overlapping bird calls.", lambda r: birds(r, 2800, 40, 35), -24),
    ("birds_trill", "Birdsong", "Trilling bird", "Model of fast trilling calls.", lambda r: birds(r, 4200, 18, 60), -27),
    ("machine_motor", "Mechanical sounds", "Electric motor", "Model of an electric motor: harmonic hum with a regular click.", lambda r: machine(r, 100, 8, 0.05), -24),
    ("machine_pump", "Mechanical sounds", "Pump", "Model of a pump: lower hum with slower regular knocks.", lambda r: machine(r, 60, 3, 0.1), -22),
    ("machine_drill", "Mechanical sounds", "Drill", "Model of a drill: higher-pitched motor with rough noise.", lambda r: machine(r, 220, 20, 0.3), -20),
    ("traffic_light", "Urban noise", "Light traffic", "Model of light road traffic: passing cars over low-frequency rumble.", lambda r: traffic(r, 2, 0.02), -28),
    ("traffic_heavy", "Urban noise", "Heavy traffic", "Model of heavy road traffic with many passing vehicles.", lambda r: traffic(r, 8, 0.05), -21),
    ("city_hum", "Urban noise", "City hum", "Model of city background: low rumble with mains-frequency hum.", lambda r: traffic(r, 1, 0.4), -27),
    ("fan_desk", "Mechanical sounds", "Desk fan", "Model of a desk fan: blade-pass tone with airflow noise.", lambda r: fan(r, 45, 3000), -28),
    ("hum_mains", "Mechanical sounds", "Transformer hum", "Model of a transformer hum at 60 Hz and its harmonics.", lambda r: hum(r, 60, 0.6), -26),
    ("chant_drone", "Chanting", "Chanted vowel", "Model of a sustained chanted vowel at 110 Hz with vowel formants.", lambda r: chant(r, 110), -22),
    ("rhythm_120", "Music", "Drum rhythm 120 BPM", "Synthetic kick and hi-hat pattern at 120 beats per minute.", lambda r: rhythm(r, 120), -20),
    ("bell_strike", "Synthetic tones", "Struck bell", "Model of a bell: inharmonic decaying partials, struck twice.", lambda r: bell(r, 440), -22),
    ("tone_440", "Synthetic tones", "Sine tone 440 Hz", "Pure 440 Hz sine tone.", lambda r: np.sin(2 * np.pi * 440 * t), -18),
]
DEMO = [s[0] for s in SPEC if s[1] in ("Rainfall", "Flowing water", "Wind", "Birdsong", "Mechanical sounds", "Urban noise")]

def write_wav(path, x, ch=1):
    y = np.clip(np.round(x * 32767), -32768, 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(ch); w.setsampwidth(2); w.setframerate(FS); w.writeframes(y.tobytes())

def main():
    os.makedirs(OUT, exist_ok=True)
    meta = []
    for i, (name, cat, label, desc, gen, lvl) in enumerate(SPEC):
        rng = np.random.default_rng(1000 + i)
        x = fade(norm(gen(rng), lvl))
        assert np.max(np.abs(x)) < 0.99, (name, np.max(np.abs(x)))
        p = os.path.join(OUT, name + ".wav"); write_wav(p, x)
        meta.append(dict(file=name + ".wav", category=cat, label=label, description=desc, demo=name in DEMO, sample_rate=FS, channels=1, bits=16, seconds=DUR, synthetic=True,
                         sha256=hashlib.sha256(open(p, "rb").read()).hexdigest()))
    # one stereo file: birds left-of-centre over wind, delayed right channel
    rng = np.random.default_rng(77)
    b = birds(rng, 3000, 20, 30); w = wind(rng, 800, 1.0)
    L = norm(0.8 * b / np.std(b) + 0.6 * w / np.std(w), -26); d = int(0.0004 * FS)
    R = np.concatenate([np.zeros(d), 0.6 * L[:-d]])
    st = fade(np.stack([L, R], 1)); p = os.path.join(OUT, "stereo_birds_wind.wav"); write_wav(p, st.reshape(-1), 2)
    meta.append(dict(file="stereo_birds_wind.wav", category="Birdsong", label="Stereo birds and wind", description="Stereo model: birdsong and wind, right channel 4 dB lower and 0.4 ms later.", demo=False, sample_rate=FS, channels=2, bits=16, seconds=DUR, synthetic=True, sha256=hashlib.sha256(open(p, "rb").read()).hexdigest()))
    # two MP3 copies for decoder testing
    if shutil.which("ffmpeg"):
        for src in ("birds_chorus", "rhythm_120"):
            p = os.path.join(OUT, src + ".mp3")
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(OUT, src + ".wav"), "-codec:a", "libmp3lame", "-b:a", "192k", "-map_metadata", "-1", "-id3v2_version", "3", "-metadata", "title=" + src, "-metadata", "artist=Pocket Sound Lab (synthetic)", p], check=True)
            m = dict(next(x for x in meta if x["file"] == src + ".wav")); m.update(file=src + ".mp3", demo=False, bits=None, description=m["description"] + " MP3 at 192 kbit/s.", sha256=hashlib.sha256(open(p, "rb").read()).hexdigest())
            meta.append(m)
    json.dump(dict(note="All sounds are synthetic models made by tools/make_samples.py with fixed seeds; none is a field recording.", files=meta), open(os.path.join(OUT, "index.json"), "w"), indent=1)
    print(len(meta), "files,", sum(os.path.getsize(os.path.join(OUT, m["file"])) for m in meta) // 1024, "KB")

if __name__ == "__main__":
    main()
