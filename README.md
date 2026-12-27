# Pocket Sound Lab

Offline scientific sound analysis and research laboratory, for Android and the browser.

- Web app: https://jalam1001.github.io/pocket-sound-lab/app/
- Site: https://jalam1001.github.io/pocket-sound-lab/
- Android APK: https://github.com/Jalam1001/pocket-sound-lab/releases/latest

Measure live sound, analyse MP3 and WAV recordings (levels, loudness in LUFS, true peak, spectrum, pitch, harmonics, rhythm, bands, stereo), build research datasets from many recordings, add measured human responses, and compute descriptive statistics, correlation matrices, regression, group comparisons and PCA. Export CSV, JSON, PNG, WAV, ZIP and self-contained interactive HTML reports. Everything runs on the device; nothing is uploaded.

One C engine does every calculation. It is compiled natively for Android (NDK) and to WebAssembly for the browser, and both builds are validated against analytic results, NumPy, SciPy and FFmpeg.

## Documents

- docs/USER-GUIDE.md — how to use each section
- docs/FEATURES.md — every measured variable with its definition and unit
- docs/STATISTICS.md — statistical methods
- docs/TECHNICAL.md — architecture, engine interface, building
- docs/VALIDATION.md — scientific validation results
- docs/BENCHMARKS.md — native versus WebAssembly study
- docs/VERIFICATION-0.1.0.md — release verification report
- knowledge/ — the knowledge database and its references
- samples/audio/ — 27 synthetic sample recordings (index.json describes each)
- samples/datasets/ — the demonstration study dataset, an import template for ratings and physiological measurements, and the statistical validation datasets
- Example research report: https://jalam1001.github.io/pocket-sound-lab/reports/demo-report.html

## Licence

MIT, see LICENSE. MP3 decoding uses minimp3 (CC0).
