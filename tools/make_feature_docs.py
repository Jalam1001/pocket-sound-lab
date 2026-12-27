#!/usr/bin/env python3
"""Writes docs/FEATURES.md from the app's feature catalogue
(web/app/js/catalog.js) and the units the engine reports, so the
documentation always matches what the app shows."""
import json, os, re, subprocess
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(ROOT, "web", "app", "js", "catalog.js"), encoding="utf-8").read()
F = dict((m.group(1), (m.group(2), m.group(3).replace("\\'", "'"))) for m in re.finditer(r"'([a-z_]+\.[a-z0-9_]+)': \['((?:[^'\\]|\\.)*)', '((?:[^'\\]|\\.)*)'\]", src))
groups = re.findall(r"\['([a-z]+)', '([^']+)'\]", src.split("export const F")[0])
r = json.loads(subprocess.run([os.path.join(ROOT, "build", "psl_cli"), "analyze", os.path.join(ROOT, "samples", "audio", "stereo_birds_wind.wav")], capture_output=True, text=True, check=True).stdout)
units = {f"{g}.{k}": v.get("u", "") for g, o in r["features"].items() for k, v in o.items()}
out = ["# Measured variables", "", "Every number the app reports, with its definition and unit. Generated from the app's own catalogue (`web/app/js/catalog.js`) and the units the engine returns, so it matches the screens, exports and reports.", "",
       "Conventions used throughout:", "",
       "- Levels in dBFS use 20·log10 of the amplitude relative to full scale (1.0). A full-scale sine wave has an RMS level of −3.01 dBFS.",
       "- dB SPL, LAeq and exposure values appear only for recordings made with a calibration profile; otherwise they are reported as not available, never estimated.",
       "- A value the engine cannot measure reliably for a particular sound (for example pitch of noise, tempo with fewer than four onsets) is reported as not available with the reason, or marked unreliable. Nothing is filled in.",
       "- The analysis uses the decoded samples as they are: no resampling, normalisation or filtering is applied unless shown under preprocessing in the analysis record.",
       "- The channel used is recorded in every result (mono mix, left or right; stereo measures use both channels).", ""]
for g, title in groups:
    keys = [k for k in F if k.startswith(g + ".")]
    if not keys: continue
    out += [f"## {title}", "", "| Variable | Key | Unit | Definition |", "|---|---|---|---|"]
    for k in keys:
        lab, ex = F[k]
        out.append(f"| {lab} | `{k}` | {units.get(k, '') or '—'} | {ex.replace('|', '/')} |")
    out.append("")
out += ["## Frequency bands", "", "Band power is the integral of the averaged power spectrum (Welch) over the band, with partial bins weighted by their overlap. Bands above the Nyquist frequency of a recording are reported as not available.", "",
        "- Presets: sub-bass 20–60 Hz, bass 60–250 Hz, low midrange 250–500 Hz, midrange 500–2000 Hz, upper midrange 2000–4000 Hz, presence 4000–6000 Hz, brilliance 6000–20000 Hz. Each has its level in dBFS and its share of the total power in percent.",
        "- Octave bands (31.5 Hz to 16 kHz) and one-third-octave bands (25 Hz to 20 kHz), base-10 centre frequencies as in IEC 61260-1, band edges at fc·10^(±0.05) for thirds and fc·10^(±0.15) for octaves.",
        "- Custom bands: any number of low/high pairs set in the analysis settings.",
        "- Ratios: low-to-high (20–250 Hz over 2–20 kHz), low-to-mid and mid-to-high power ratios in dB.", ""]
open(os.path.join(ROOT, "docs", "FEATURES.md"), "w").write("\n".join(out))
print(len(F), "variables documented")
