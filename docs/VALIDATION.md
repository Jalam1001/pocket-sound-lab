# Scientific validation

Every check compares the engine's output with an independent reference: an analytic value, NumPy or SciPy computed from the same file, or FFmpeg. The suite (`tests/validate.py`) runs the native build and the WebAssembly build with the same files and settings. Results below are from GitHub Actions; the result files are in the ci-evidence branch and in `tests/results/`.

- Native build: 284 of 284 checks passed.
- WebAssembly build (Node.js): 284 of 284 checks passed.
- References used: NumPy 2.5.3, SciPy 1.18.1, ffmpeg version 6.1.1-3ubuntu5, Python 3.13.18.

| Area | Checks | Native passed | WebAssembly passed |
|---|---|---|---|
| amplitude | 33 | 33 | 33 |
| temporal | 14 | 14 | 14 |
| loudness | 17 | 17 | 17 |
| weighting | 9 | 9 | 9 |
| spectral | 43 | 43 | 43 |
| bands | 4 | 4 | 4 |
| pitch | 8 | 8 | 8 |
| stereo | 6 | 6 | 6 |
| statistics | 142 | 142 | 142 |
| decoding | 6 | 6 | 6 |
| reproducibility | 2 | 2 | 2 |

## Native and WebAssembly give the same numbers

`tests/compare_engines.py` ran both builds on 44 audio files (the sample recordings and the validation signals) and the statistics datasets, and compared every number in the output: 447,693 numbers, 445,374 identical (99.48%). 1 differ by more than rounding (more than 1e-9 relative). The other differences are in the last digits of values that are practically zero, from the two maths libraries (glibc and WASI libc).

On Android emulators the NDK build was compared, on the same device, with the WebAssembly build running in the app's WebView, and with the host build:

| Emulator | Files | Feature values: native = WebAssembly | Chart data, peaks, onsets: native = WebAssembly | Native = host build |
|---|---|---|---|---|
| phone-api26 | — | not run: WebView too old or missing, see below | | |
| phone-api29 | — | not run: WebView too old or missing, see below | | |
| phone-api30 | 27 | 1635 of 1635 identical, 0 beyond rounding | 227,854 of 227,854 identical, 0 beyond rounding | 1635 of 1635 identical, 0 beyond rounding |
| phone-api34 | 27 | 1635 of 1635 identical, 0 beyond rounding | 227,854 of 227,854 identical, 0 beyond rounding | 1635 of 1635 identical, 0 beyond rounding |
| phone-api35 | 27 | 1635 of 1635 identical, 0 beyond rounding | 227,854 of 227,854 identical, 0 beyond rounding | 1635 of 1635 identical, 0 beyond rounding |
| tablet-api34 | 27 | 1635 of 1635 identical, 0 beyond rounding | 227,854 of 227,854 identical, 0 beyond rounding | 1635 of 1635 identical, 0 beyond rounding |

## Statistical validation datasets

Generated with fixed seeds by `tests/validate.py` into `tests/data/stats/`: known positive and negative correlations, uncorrelated variables, a monotone curved relation (Spearman 1, Pearson below 1), known regression coefficients, missing values, an outlier, a constant variable, three groups with known means, and a dataset for descriptive statistics and PCA. Each statistic was compared with SciPy (pearsonr, spearmanr, linregress, ttest_ind with unequal variances, mannwhitneyu, f_oneway, kruskal, levene with median centre, describe, linalg.eigh) and with the false-discovery-rate and Holm adjustments.

## Reference check of the knowledge database

74 of 74 references passed (checked 2026-12-27 07:04 UTC). DOIs were looked up in Crossref and the registered title and year compared; five official pages that refuse automated requests (EBU, ISO and NIOSH) were checked separately and are listed in `knowledge/manual-checks.json`.

## Browser test of the web app

Headless Chromium on GitHub Actions, phone (412 × 915) and tablet (1280 × 800) sizes: 80 of 80 checks passed, 0 script errors.

- PASS: phone: app starts with the wasm engine
- PASS: phone: live level shows a number (−106.8 dBFS) from Chromium's fake microphone
- PASS: phone: microphone configuration is reported
- PASS: phone: live start, pause and stop work
- PASS: phone: a 3.5 s recording was saved as WAV and opened in File Analysis
- PASS: phone: MP3 analysed, result groups shown
- PASS: phone: all 13 chart kinds drawn for a stereo WAV
- PASS: phone: cursor reading
- PASS: phone: segment selected by dragging (Segment 0:00.8 – 0:02.2)
- PASS: phone: chart PNG export
- PASS: phone: feature explanation opens
- PASS: phone: analysis CSV export
- PASS: phone: analysis JSON export with reproducibility record
- PASS: phone: test signal generated and analysed
- PASS: phone: knowledge topics listed (8 in first area)
- PASS: phone: knowledge search finds cochlea topics (3)
- PASS: phone: topic opens with references
- PASS: phone: demo study built and analysed (20 rows)
- PASS: phone: statistics "corr" shows its result (All pairs, strongest first)
- PASS: phone: statistics "corr" ran without error
- PASS: phone: statistics "scatter" shows its result (Linear regression)
- PASS: phone: statistics "scatter" ran without error
- PASS: phone: statistics "groups" shows its result (Kruskal-Wallis (rank))
- PASS: phone: statistics "groups" ran without error
- PASS: phone: statistics "pca" shows its result (Explained variance by component)
- PASS: phone: statistics "pca" ran without error
- PASS: phone: statistics "describe" shows its result (Descriptive statistics)
- PASS: phone: statistics "describe" ran without error
- PASS: phone: HTML report made (194 KB) with all sections
- PASS: phone: dataset CSV export
- PASS: phone: report opens on its own, explorer works
- PASS: phone: CSV of ratings imported as a variable
- PASS: phone: sample template samples/datasets/human-responses-template.csv imports (Imported 20 rows, 5 new observations.)
- PASS: phone: project ZIP export (7.6 MB)
- PASS: phone: project ZIP import adds a project (2 listed)
- PASS: phone: calibration profile with an offset typed by hand becomes active (Calibrated +100.0 dB)
- PASS: phone: live level is shown in dB SPL when calibrated (77.5dB SPL)
- PASS: phone: deleting the profile returns to uncalibrated (dBFS)
- PASS: phone: light theme
- PASS: tablet: app starts with the wasm engine
- PASS: tablet: live level shows a number (−106.8 dBFS) from Chromium's fake microphone
- PASS: tablet: microphone configuration is reported
- PASS: tablet: live start, pause and stop work
- PASS: tablet: a 3.5 s recording was saved as WAV and opened in File Analysis
- PASS: tablet: MP3 analysed, result groups shown
- PASS: tablet: all 13 chart kinds drawn for a stereo WAV
- PASS: tablet: cursor reading
- PASS: tablet: segment selected by dragging (Segment 0:00.9 – 0:02.3)
- PASS: tablet: chart PNG export
- PASS: tablet: feature explanation opens
- PASS: tablet: analysis CSV export
- PASS: tablet: analysis JSON export with reproducibility record
- PASS: tablet: test signal generated and analysed
- PASS: tablet: knowledge topics listed (8 in first area)
- PASS: tablet: knowledge search finds cochlea topics (3)
- PASS: tablet: topic opens with references
- PASS: tablet: demo study built and analysed (20 rows)
- PASS: tablet: statistics "corr" shows its result (All pairs, strongest first)
- PASS: tablet: statistics "corr" ran without error
- PASS: tablet: statistics "scatter" shows its result (Linear regression)
- PASS: tablet: statistics "scatter" ran without error
- PASS: tablet: statistics "groups" shows its result (Kruskal-Wallis (rank))
- PASS: tablet: statistics "groups" ran without error
- PASS: tablet: statistics "pca" shows its result (Explained variance by component)
- PASS: tablet: statistics "pca" ran without error
- PASS: tablet: statistics "describe" shows its result (Descriptive statistics)
- PASS: tablet: statistics "describe" ran without error
- PASS: tablet: HTML report made (194 KB) with all sections
- PASS: tablet: dataset CSV export
- PASS: tablet: report opens on its own, explorer works
- PASS: tablet: CSV of ratings imported as a variable
- PASS: tablet: sample template samples/datasets/human-responses-template.csv imports (Imported 20 rows, 5 new observations.)
- PASS: tablet: project ZIP export (7.6 MB)
- PASS: tablet: project ZIP import adds a project (2 listed)
- PASS: tablet: calibration profile with an offset typed by hand becomes active (Calibrated +100.0 dB)
- PASS: tablet: live level is shown in dB SPL when calibrated (77.5dB SPL)
- PASS: tablet: deleting the profile returns to uncalibrated (dBFS)
- PASS: tablet: light theme
- PASS: browser benchmark ran (WebAssembly in headless Chromium on the CI runner)
- PASS: web app reloads and starts with the network off

## Android emulator tests

### phone-api26

```
android 8.0.0 (API 26)
device Android SDK built for x86_64, abi x86_64
screen Physical size: 1080x2400 density Physical density: 420
  Current WebView package is null
```

- PASS APK installs (adb install, permissions granted at install)
- PASS App has no internet permission
- PASS App opens and keeps running (pid 3023)
- NOTE This emulator's built-in WebView is older than version 80; the app shows its update message instead of the interface.
- PASS Old WebView detected and the update message shown (no crash)

### phone-api29

```
android 10 (API 29)
device Android SDK built for x86_64, abi x86_64
screen Physical size: 1080x2400 density Physical density: 420
  Current WebView package (name, version): (com.android.webview, 74.0.3729.185)
    Valid package com.android.webview (versionName: 74.0.3729.185, versionCode: 373018565, targetSdkVersion: 29) is  installed/enabled for all users
```

- PASS APK installs (adb install, permissions granted at install)
- PASS App has no internet permission
- PASS App opens and keeps running (pid 3415)
- NOTE This emulator's built-in WebView is older than version 80; the app shows its update message instead of the interface.
- PASS Old WebView detected and the update message shown (no crash)

### phone-api30

```
android 11 (API 30)
device sdk_gphone_x86_64, abi x86_64
screen Physical size: 1080x2400 density Physical density: 420
  Current WebView package (name, version): (com.google.android.webview, 83.0.4103.106)
    Valid package com.google.android.webview (versionName: 83.0.4103.106, versionCode: 410410686, targetSdkVersion: 30) is  installed/enabled for all users
```

- PASS APK installs (adb install, permissions granted at install)
- PASS App has no internet permission
- PASS App opens and keeps running (pid 3235)
- PASS app starts with the native C engine (Google sdk_gphone_x86_64, Android 11, x86_64, WebView com.google.android.webview 83.0.4103.106)
- PASS Android native engine (android-ndk) and WebAssembly agree on 27 files: 1635 of 1635 feature values identical, 0 beyond rounding: []
- PASS Android native and WebAssembly chart data, peaks, harmonics and onsets: 227854 of 227854 numbers identical, 0 beyond rounding: []
- PASS Android native engine and the host build agree: 1635 of 1635 identical, 0 beyond rounding: []
- PASS native microphone runs and reports its configuration: Android AudioRecord, VOICE_RECOGNITION source (this phone reports no unprocessed source) (sdk_gphone_x86_64 (built-in microphone)), 48000 Hz, mono, 32-bit float. Echo cancellation not present, noise suppression not present, automatic gain not present. Android may apply its own filtering on this source.: −87.4
- PASS live level updates (−87.4): −87.4
- PASS recording saved as WAV and opened in File Analysis (recording_2026-12-27-07-08-58.wav: 0:04.4 · mono 48.0 kHz)
- PASS stereo WAV analysed, 13 chart kinds
- PASS analysis CSV and JSON saved (Saved to Download/SoundLab/stereo_birds_wind_analysis_2026-12-27-07-09-17.json): Saved to Download/SoundLab/stereo_birds_wind_analysis_2026-12-27-07-09-17.json
- PASS demonstration study: 20 recordings analysed with the native engine in 24.2 s (20 rows)
- PASS statistics "corr" shows its result (All pairs, strongest first)
- PASS statistics "corr" on the device
- PASS statistics "scatter" shows its result (Linear regression)
- PASS statistics "scatter" on the device
- PASS statistics "groups" shows its result (Kruskal-Wallis (rank))
- PASS statistics "groups" on the device
- PASS statistics "pca" shows its result (Explained variance by component)
- PASS statistics "pca" on the device
- PASS statistics "describe" shows its result (Descriptive statistics)
- PASS statistics "describe" on the device
- PASS knowledge search on the device
- PASS native and WebAssembly benchmark measured on this device: [["Measure","Native C (Android NDK)","WebAssembly (no worker)"],["Decode and analyse 60 s of 48 kHz audio (ms)","2221.82","6889.70"],["Batch: 20 demonstration files (ms)","3577.30","8449.40"],["Live a
- PASS Exports are in Download/SoundLab (report, dataset, analysis, benchmark)
- PASS No crash of the app in the log

### phone-api34

```
android 14 (API 34)
device sdk_gphone64_x86_64, abi x86_64
screen Physical size: 1080x2400 density Physical density: 420
  Current WebView package (name, version): (com.google.android.webview, 113.0.5672.136)
    Valid package com.google.android.webview (versionName: 113.0.5672.136, versionCode: 567263637, targetSdkVersion: 34) is  installed/enabled for all users
```

- PASS APK installs (adb install, permissions granted at install)
- PASS App has no internet permission
- PASS App opens and keeps running (pid 2739)
- PASS app starts with the native C engine (Google sdk_gphone64_x86_64, Android 14, x86_64, WebView com.google.android.webview 113.0.5672.136)
- PASS Android native engine (android-ndk) and WebAssembly agree on 27 files: 1635 of 1635 feature values identical, 0 beyond rounding: []
- PASS Android native and WebAssembly chart data, peaks, harmonics and onsets: 227854 of 227854 numbers identical, 0 beyond rounding: []
- PASS Android native engine and the host build agree: 1635 of 1635 identical, 0 beyond rounding: []
- PASS native microphone runs and reports its configuration: Android AudioRecord, VOICE_RECOGNITION source (this phone reports no unprocessed source) (sdk_gphone64_x86_64 (built-in microphone)), 48000 Hz, mono, 32-bit float. Echo cancellation not present, noise suppression not present, automatic gain not present. Android may apply its own filtering on this source.: −78.2
- PASS live level updates (−78.2): −78.2
- PASS recording saved as WAV and opened in File Analysis (recording_2026-12-27-07-08-49.wav: 0:04.3 · mono 48.0 kHz)
- PASS stereo WAV analysed, 13 chart kinds
- PASS analysis CSV and JSON saved (Saved to Download/SoundLab/stereo_birds_wind_analysis_2026-12-27-07-09-11.json): Saved to Download/SoundLab/stereo_birds_wind_analysis_2026-12-27-07-09-11.json
- PASS demonstration study: 20 recordings analysed with the native engine in 63.9 s (20 rows)
- PASS statistics "corr" shows its result (All pairs, strongest first)
- PASS statistics "corr" on the device
- PASS statistics "scatter" shows its result (Linear regression)
- PASS statistics "scatter" on the device
- PASS statistics "groups" shows its result (Kruskal-Wallis (rank))
- PASS statistics "groups" on the device
- PASS statistics "pca" shows its result (Explained variance by component)
- PASS statistics "pca" on the device
- PASS statistics "describe" shows its result (Descriptive statistics)
- PASS statistics "describe" on the device
- PASS knowledge search on the device
- PASS native and WebAssembly benchmark measured on this device: [["Measure","Native C (Android NDK)","WebAssembly"],["Decode and analyse 60 s of 48 kHz audio (ms)","2198.44","3826.10"],["Batch: 20 demonstration files (ms)","3524.90","6010.70"],["Live analysis of 6
- PASS Exports are in Download/SoundLab (report, dataset, analysis, benchmark)
- PASS No crash of the app in the log

### phone-api35

```
android 15 (API 35)
device sdk_gphone64_x86_64, abi x86_64
screen Physical size: 1080x2400 density Physical density: 420
  Current WebView package (name, version): (com.google.android.webview, 124.0.6367.219)
    Valid package com.google.android.webview (versionName: 124.0.6367.219, versionCode: 636771938, targetSdkVersion: 34) is  installed/enabled for all users
```

- PASS APK installs (adb install, permissions granted at install)
- PASS App has no internet permission
- PASS App opens and keeps running (pid 2220)
- PASS app starts with the native C engine (Google sdk_gphone64_x86_64, Android 15, x86_64, WebView com.google.android.webview 124.0.6367.219)
- PASS Android native engine (android-ndk) and WebAssembly agree on 27 files: 1635 of 1635 feature values identical, 0 beyond rounding: []
- PASS Android native and WebAssembly chart data, peaks, harmonics and onsets: 227854 of 227854 numbers identical, 0 beyond rounding: []
- PASS Android native engine and the host build agree: 1635 of 1635 identical, 0 beyond rounding: []
- PASS native microphone runs and reports its configuration: Android AudioRecord, VOICE_RECOGNITION source (this phone reports no unprocessed source) (sdk_gphone64_x86_64 (built-in microphone)), 48000 Hz, mono, 32-bit float. Echo cancellation not present, noise suppression not present, automatic gain not present. Android may apply its own filtering on this source.: −∞
- PASS live level updates (−∞): −∞
- PASS recording saved as WAV and opened in File Analysis (recording_2026-12-27-07-08-46.wav: 0:04.6 · mono 48.0 kHz)
- PASS stereo WAV analysed, 13 chart kinds
- PASS analysis CSV and JSON saved (Saved to Download/SoundLab/stereo_birds_wind_analysis_2026-12-27-07-09-05.json): Saved to Download/SoundLab/stereo_birds_wind_analysis_2026-12-27-07-09-05.json
- PASS demonstration study: 20 recordings analysed with the native engine in 30.1 s (41 rows)
- PASS statistics "corr" shows its result (All pairs, strongest first)
- PASS statistics "corr" on the device
- PASS statistics "scatter" shows its result (Linear regression)
- PASS statistics "scatter" on the device
- PASS statistics "groups" shows its result (Kruskal-Wallis (rank))
- PASS statistics "groups" on the device
- PASS statistics "pca" shows its result (Explained variance by component)
- PASS statistics "pca" on the device
- PASS statistics "describe" shows its result (Descriptive statistics)
- PASS statistics "describe" on the device
- PASS knowledge search on the device
- PASS native and WebAssembly benchmark measured on this device: [["Measure","Native C (Android NDK)","WebAssembly"],["Decode and analyse 60 s of 48 kHz audio (ms)","1818.84","2616.50"],["Batch: 20 demonstration files (ms)","2981.10","3660.60"],["Live analysis of 6
- PASS Exports are in Download/SoundLab (report, dataset, analysis, benchmark)
- PASS No crash of the app in the log

### tablet-api34

```
android 14 (API 34)
device sdk_gphone64_x86_64, abi x86_64
screen Physical size: 2560x1600 density Physical density: 320
  Current WebView package (name, version): (com.google.android.webview, 113.0.5672.136)
    Valid package com.google.android.webview (versionName: 113.0.5672.136, versionCode: 567263637, targetSdkVersion: 34) is  installed/enabled for all users
```

- PASS APK installs (adb install, permissions granted at install)
- PASS App has no internet permission
- PASS App opens and keeps running (pid 3153)
- PASS app starts with the native C engine (Google sdk_gphone64_x86_64, Android 14, x86_64, WebView com.google.android.webview 113.0.5672.136)
- PASS Android native engine (android-ndk) and WebAssembly agree on 27 files: 1635 of 1635 feature values identical, 0 beyond rounding: []
- PASS Android native and WebAssembly chart data, peaks, harmonics and onsets: 227854 of 227854 numbers identical, 0 beyond rounding: []
- PASS Android native engine and the host build agree: 1635 of 1635 identical, 0 beyond rounding: []
- PASS native microphone runs and reports its configuration: Android AudioRecord, VOICE_RECOGNITION source (this phone reports no unprocessed source) (sdk_gphone64_x86_64 (built-in microphone)), 48000 Hz, mono, 32-bit float. Echo cancellation not present, noise suppression not present, automatic gain not present. Android may apply its own filtering on this source.: −80.5
- PASS live level updates (−80.5): −80.5
- PASS recording saved as WAV and opened in File Analysis (recording_2026-12-27-07-09-50.wav: 0:15.0 · mono 48.0 kHz)
- PASS stereo WAV analysed, 13 chart kinds
- PASS analysis CSV and JSON saved (Saved to Download/SoundLab/stereo_birds_wind_analysis_2026-12-27-07-10-21.json): Saved to Download/SoundLab/stereo_birds_wind_analysis_2026-12-27-07-10-21.json
- PASS demonstration study: 20 recordings analysed with the native engine in 77.2 s (20 rows)
- PASS statistics "corr" shows its result (All pairs, strongest first)
- PASS statistics "corr" on the device
- PASS statistics "scatter" shows its result (Linear regression)
- PASS statistics "scatter" on the device
- PASS statistics "groups" shows its result (Kruskal-Wallis (rank))
- PASS statistics "groups" on the device
- PASS statistics "pca" shows its result (Explained variance by component)
- PASS statistics "pca" on the device
- PASS statistics "describe" shows its result (Descriptive statistics)
- PASS statistics "describe" on the device
- PASS knowledge search on the device
- PASS native and WebAssembly benchmark measured on this device: [["Measure","Native C (Android NDK)","WebAssembly"],["Decode and analyse 60 s of 48 kHz audio (ms)","2589.39","3915.20"],["Batch: 20 demonstration files (ms)","3673.50","5443.90"],["Live analysis of 6
- PASS Exports are in Download/SoundLab (report, dataset, analysis, benchmark)
- PASS No crash of the app in the log

## Tolerances and every check

Tolerances are stated per check: absolute (±) or relative (%). The full list from the native run:

| Result | Area | Check | Expected | Actual | Tolerance | Reference |
|---|---|---|---|---|---|---|
| PASS | amplitude | RMS of sine1k | 0.3535533867076709 | 0.353553 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of sine1k | 0.5 | 0.5 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of sine1k | 0.0 | 0 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of sine1k | 1.4142135779155067 | 1.4142 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of sine1k | 1999.9 | 1999.9 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of multi | 0.26457513078371553 | 0.264575 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of multi | 0.5151141285896301 | 0.515114 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of multi | -1.817004999471184e-14 | -1.8170044e-14 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of multi | 1.946948403894865 | 1.9469 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of multi | 1839.9 | 1839.9 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of white | 0.09999999999546673 | 0.1 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of white | 0.47748327255249023 | 0.477483 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of white | 5.003613516304173e-05 | 5.00361352e-05 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of white | 4.7748327257413585 | 4.7748 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of white | 22032.15 | 22032.15 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of pink | 0.09999999999799161 | 0.1 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of pink | 0.5128293633460999 | 0.512829 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of pink | -0.0017840994287456355 | -0.0017841 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of pink | 5.128293633563994 | 5.1283 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of pink | 8436.966666666667 | 8436.967 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of clipped | 0.884298631563478 | 0.884299 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of clipped | 1.0 | 1 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of clipped | -1.0172526041666666e-05 | -1.0172526e-05 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of clipped | 1.1308397008733995 | 1.1308 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of clipped | 879.8 | 879.8 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of sine16 | 0.3535549296666776 | 0.353555 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of sine16 | 0.5 | 0.5 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of sine16 | 0.0 | 0 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of sine16 | 1.4142074061062788 | 1.4142 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of sine16 | 1999.8 | 1999.8 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of harm | 0.16077107294992263 | 0.160771 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of harm | 0.30798962712287903 | 0.30799 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of harm | 6.734751632666715e-14 | 6.73475002e-14 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of harm | 1.9157030022360577 | 1.9157 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of harm | 439.9 | 439.9 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS level of a 0.5 amplitude sine | -9.030899869919436 | -9.031 | ±0.01 | analytic: 20 log10(A/sqrt 2) |
| PASS | amplitude | Crest factor of a sine | 3.010299956639812 | 3.01 | ±0.01 | analytic: 3.01 dB |
| PASS | amplitude | Clipping is detected in a clipped sine | True | 4400 | condition | generator clips at full scale |
| PASS | amplitude | No clipping reported for an unclipped sine | True | 0 | condition | generator |
| PASS | amplitude | Levels of digital silence are marked not available | True | ['na', 'na'] | condition | definition |
| PASS | loudness | Integrated loudness of a full-scale 997 Hz mono sine | -3.01 | -3.01 | ±0.05 | ITU-R BS.1770 (full-scale 1 kHz sine = -3.01 LKFS in one channel) |
| PASS | loudness | Integrated loudness of sine1k vs FFmpeg ebur128 | -9.0 | -9.024 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | True peak of sine1k vs FFmpeg ebur128 | -6.0 | -6.021 | ±0.25 | FFmpeg ebur128 peak=true (shown to 0.1 dB) |
| PASS | loudness | Integrated loudness of pink vs FFmpeg ebur128 | -20.5 | -20.485 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | Loudness range of pink vs FFmpeg ebur128 | 0.1 | 0.081 | ±0.6 | FFmpeg ebur128 (histogram method, 0.1 LU display) |
| PASS | loudness | Integrated loudness of white vs FFmpeg ebur128 | -16.9 | -16.877 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | Integrated loudness of multi vs FFmpeg ebur128 | -11.6 | -11.625 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | True peak of multi vs FFmpeg ebur128 | -5.8 | -5.762 | ±0.25 | FFmpeg ebur128 peak=true (shown to 0.1 dB) |
| PASS | loudness | Integrated loudness of clicks vs FFmpeg ebur128 | -31.9 | -31.862 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | True peak of clicks vs FFmpeg ebur128 | -3.0 | -2.989 | ±0.25 | FFmpeg ebur128 peak=true (shown to 0.1 dB) |
| PASS | loudness | Integrated loudness of st90 vs FFmpeg ebur128 | -6.7 | -6.669 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | True peak of st90 vs FFmpeg ebur128 | -6.0 | -6.02 | ±0.25 | FFmpeg ebur128 peak=true (shown to 0.1 dB) |
| PASS | loudness | Integrated loudness of am vs FFmpeg ebur128 | -12.0 | -12.032 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | Loudness range of am vs FFmpeg ebur128 | 0.0 | 2.171e-11 | ±0.6 | FFmpeg ebur128 (histogram method, 0.1 LU display) |
| PASS | loudness | Integrated loudness of chirp vs FFmpeg ebur128 | -7.9 | -7.901 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | True peak of chirp vs FFmpeg ebur128 | -6.0 | -6.021 | ±0.25 | FFmpeg ebur128 peak=true (shown to 0.1 dB) |
| PASS | loudness | Loudness range of chirp vs FFmpeg ebur128 | 4.0 | 3.958 | ±0.6 | FFmpeg ebur128 (histogram method, 0.1 LU display) |
| PASS | weighting | A-weighting at 1000 Hz | 0.0 | 0.0 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | C-weighting at 1000 Hz | 0.0 | 0.0 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | A-weighting at 100 Hz | -19.1 | -19.086999999999996 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | C-weighting at 100 Hz | -0.3 | -0.30400000000000027 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | A-weighting at 10000 Hz | -2.5 | -2.491999999999999 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | C-weighting at 10000 Hz | -4.4 | -4.404999999999999 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | Calibrated level = digital level + offset | 90.969 | 90.97 | ±0.001 | definition of the calibration offset |
| PASS | weighting | SPL is not reported without calibration | True | na | condition | PRD section 6 |
| PASS | weighting | NIOSH dose for 10 s at the measured LAeq | 0.13792951325514385 | 0.1379 | 0.1% relative | NIOSH 1998 formula |
| PASS | spectral | Welch PSD of multi: largest difference over bins within 60 dB of the maximum (dB) | 0.0 | 0.0004788064955931759 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of multi | 782.8571415938454 | 782.857 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of multi | 663.4771302768736 | 663.477 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of multi (bits) | 2.4495945197176208 | 2.4496 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of multi | 2.044374633123507e-14 | 2.044375e-14 | 100% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of multi | 1001.2939453125 | 1001.294 | ±10.7666 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Welch PSD of white: largest difference over bins within 60 dB of the maximum (dB) | 0.0 | 0.0004997927019232407 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of white | 11034.400898041997 | 11034.401 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of white | 6365.604694276023 | 6365.605 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of white (bits) | 10.997362972165858 | 10.9974 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of white | 0.9986455599110916 | 0.998646 | 0.1% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of white | 18744.6533203125 | 18744.653 | ±10.7666 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Welch PSD of pink: largest difference over bins within 60 dB of the maximum (dB) | 0.0 | 0.0004999590200043258 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of pink | 3024.3011927670555 | 3024.301 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of pink | 4925.668859949101 | 4925.669 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of pink (bits) | 8.593592604136475 | 8.5936 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of pink | 0.37041255488301256 | 0.370413 | 0.1% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of pink | 7385.888671875 | 7385.889 | ±10.7666 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Welch PSD of harm: largest difference over bins within 60 dB of the maximum (dB) | 0.0 | 0.0004990733384531154 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of harm | 391.4625765118329 | 391.463 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of harm | 316.6934081196461 | 316.693 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of harm (bits) | 2.932478757348479 | 2.9325 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of harm | 1.9238931880055162e-14 | 1.923893e-14 | 100% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of harm | 656.7626953125 | 656.763 | ±10.7666 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Welch PSD of chirp: largest difference over bins within 60 dB of the maximum (dB) | 0.0 | 0.0004984171525492798 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of chirp | 1782.9621742437805 | 1782.962 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of chirp | 1980.716842149877 | 1980.717 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of chirp (bits) | 8.496059477080538 | 8.4961 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of chirp | 4.836820461516419e-10 | 4.83682e-10 | 100% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of chirp | 4091.30859375 | 4091.309 | ±10.7666 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Welch PSD of sine1k: largest difference over bins within 60 dB of the maximum (dB) | 0.0 | 0.00046527112654004554 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of sine1k | 1000.0000000016082 | 1000 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of sine1k | 6.7658234374639425 | 6.766 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of sine1k (bits) | 1.2479742452332019 | 1.248 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of sine1k | 1.600294697760044e-15 | 1.600295e-15 | 100% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of sine1k | 1007.8125 | 1007.812 | ±11.7188 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Dominant frequency of a 1000 Hz sine | 1000.0 | 1000.181 | ±1 | analytic (bin width 11.7 Hz, parabolic interpolation) |
| PASS | spectral | Dominant frequency of a 10 kHz sine | 10000.0 | 10000.181 | ±2 | analytic |
| PASS | spectral | Spectral peak at 440 Hz in a three-tone signal | 440 | 439.891 | ±2 | analytic |
| PASS | spectral | Spectral peak at 1000 Hz in a three-tone signal | 1000 | 999.9 | ±2 | analytic |
| PASS | spectral | Spectral peak at 3000 Hz in a three-tone signal | 3000 | 2999.844 | ±2 | analytic |
| PASS | spectral | Spectral slope of pink noise (dB/octave) | -3.01 | -3.0076 | ±0.3 | analytic: pink noise falls 3 dB per octave |
| PASS | spectral | Spectral slope of white noise (dB/octave) | 0.0 | -0.0034 | ±0.3 | analytic: flat |
| PASS | bands | Pink noise: spread of octave-band levels 63 Hz-8 kHz (dB) | 0.0 | 0.08999999999999986 | ±1 | equal energy per octave |
| PASS | bands | White noise: 500-2000 Hz band power (dBFS) | -31.680052561465253 | -31.67 | ±0.05 | integral of the SciPy Welch PSD |
| PASS | bands | 1 kHz sine: share of energy in the 500-2000 Hz band (%) | 100.0 | 100 | ±0.01 | analytic |
| PASS | bands | Bands above Nyquist are marked not available | True | [] | condition | PRD section 8 |
| PASS | pitch | Fundamental of a 220 Hz harmonic tone | 220.0 | 220.001 | ±0.5 | analytic (YIN) |
| PASS | pitch | Fundamental of a 1000 Hz sine | 1000.0 | 1000.208 | ±2 | analytic (YIN) |
| PASS | pitch | Number of harmonics in an 8-harmonic tone | 8 | 8 | ±0 | generator |
| PASS | pitch | Second harmonic level relative to the first (1/k amplitudes) | -6.020599913279624 | -6.019 | ±0.1 | analytic: -6.02 dB |
| PASS | pitch | Fourth harmonic level relative to the first | -12.041199826559248 | -12.04 | ±0.1 | analytic: -12.04 dB |
| PASS | pitch | White noise is reported as having no stable pitch | True | na | condition | PRD section 9: do not force numbers |
| PASS | pitch | Pitch variation of an FM tone (1000 +- 100 Hz, cents) | 122.75676600560169 | 120.01 | 10% relative | analytic SD of the instantaneous frequency in cents |
| PASS | pitch | Harmonics-to-noise ratio of a clean harmonic tone is at least 30 dB | True | 56.663 | condition | clean synthetic tone |
| PASS | temporal | Tempo of a 120 BPM click train | 120.0 | 120 | ±1.5 | generator |
| PASS | temporal | Onsets in 20 s at 120 BPM | 40 | 39 | ±1 | generator (first click at t=0 may be missed) |
| PASS | temporal | Rhythm regularity of a metronome | 1.0 | 1 | ±0.02 | generator: equal intervals |
| PASS | temporal | Modulation frequency of a 4 Hz AM tone | 4.0 | 3.9062 | ±0.15 | generator |
| PASS | temporal | A steady tone reports no tempo | True | na | condition | PRD section 9 |
| PASS | temporal | Silence fraction of digital silence | 1.0 | 1 | ±0 | definition |
| PASS | temporal | Centroid of a rising chirp increases over time (Spearman rho) | 1.0 | 1.0 | ±0.02 | generator |
| PASS | stereo | Phase difference of a 90 degree stereo pair | 90.0 | 90 | ±1 | generator |
| PASS | stereo | Correlation of channels 90 degrees apart | 0.0 | -1.47066e-14 | ±0.001 | analytic cos(90 deg) |
| PASS | stereo | Balance of equal-level channels | 0.0 | 1.929e-15 | ±0.01 | generator |
| PASS | stereo | Correlation of a 800 Hz pair delayed by 1 ms | 0.30901699437494307 | 0.30902 | ±0.0001 | NumPy corrcoef |
| PASS | stereo | Phase of left relative to right for a 1 ms delay at 800 Hz | -72.0 | -72 | ±2 | analytic: 360*800*0.001 = 288 deg = -72 deg |
| PASS | stereo | Per-channel loudness is 3 dB below the two-channel total | -9.6793 | -9.679 | ±0.02 | BS.1770 channel sum |
| PASS | statistics | Pearson r, variables x x positive (pairwise missing) | 0.8244128076499607 | 0.824412807649961 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, x x positive | 3.2700625260334903e-15 | 3.27006252603339e-15 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson 95% CI lower bound (Fisher z) | 0.7181051296026955 | 0.718105129602696 | ±1e-06 | scipy pearsonr().confidence_interval |
| PASS | statistics | Pearson 95% CI upper bound (Fisher z) | 0.8931237960581032 | 0.893123796058103 | ±1e-06 | scipy pearsonr().confidence_interval |
| PASS | statistics | Pearson r, variables x x negative (pairwise missing) | -0.7397969363250445 | -0.739796936325044 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, x x negative | 1.4519758672608866e-11 | 1.45197586726091e-11 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables x x uncorrelated (pairwise missing) | -0.01994120884797128 | -0.0199412088479712 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, x x uncorrelated | 0.8808364803426645 | 0.88083648034267 | ±8.80836e-07 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables x x exp_x (pairwise missing) | 0.8623678750662958 | 0.862367875066296 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, x x exp_x | 8.609416612106809e-19 | 8.60941661210715e-19 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables x x x_squared (pairwise missing) | -0.2585951111817503 | -0.25859511118175 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, x x x_squared | 0.04604201998599495 | 0.0460420199859949 | ±4.6042e-08 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables positive x negative (pairwise missing) | -0.6233304553990534 | -0.623330455399053 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, positive x negative | 2.2330005791923588e-07 | 2.23300057919237e-07 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables positive x uncorrelated (pairwise missing) | -0.015620919751869515 | -0.0156209197518695 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, positive x uncorrelated | 0.9090264154780024 | 0.909026415478006 | ±9.09026e-07 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables positive x exp_x (pairwise missing) | 0.6580038374790074 | 0.658003837479007 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, positive x exp_x | 2.6684757347453625e-08 | 2.66847573474532e-08 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables positive x x_squared (pairwise missing) | -0.338600967855579 | -0.338600967855579 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, positive x x_squared | 0.009985276590854329 | 0.00998527659085413 | ±9.98528e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables negative x uncorrelated (pairwise missing) | 0.19700907862200157 | 0.197009078622002 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, negative x uncorrelated | 0.13476362675391956 | 0.134763626753914 | ±1.34764e-07 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables negative x exp_x (pairwise missing) | -0.6355259860748111 | -0.635525986074811 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, negative x exp_x | 4.89219963386933e-08 | 4.89219963386938e-08 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables negative x x_squared (pairwise missing) | 0.24914258711841403 | 0.249142587118414 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, negative x x_squared | 0.05490290485450645 | 0.0549029048545063 | ±5.49029e-08 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables uncorrelated x exp_x (pairwise missing) | -0.12516865808145847 | -0.125168658081458 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, uncorrelated x exp_x | 0.3448685010008408 | 0.344868501000835 | ±3.44869e-07 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables uncorrelated x x_squared (pairwise missing) | -0.12639789522385625 | -0.126397895223856 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, uncorrelated x x_squared | 0.340113609962168 | 0.340113609962164 | ±3.40114e-07 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables exp_x x x_squared (pairwise missing) | 0.22911218383023194 | 0.229112183830232 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, exp_x x x_squared | 0.07826073674577708 | 0.0782607367457769 | ±7.82607e-08 | scipy.stats.pearsonr |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p x x positive | 2.4525468945251178e-14 | 2.45254689452505e-14 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p x x negative | 7.259879336304433e-11 | 7.25987933630454e-11 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p x x uncorrelated | 0.9090264154780024 | 0.909026415478006 | ±9.10026e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p x x exp_x | 1.2914124918160214e-17 | 1.29141249181607e-17 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p x x x_squared | 0.08632878747374052 | 0.0863287874737405 | ±8.73288e-08 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p positive x negative | 5.582501447980897e-07 | 5.58250144798092e-07 | ±1.00056e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p positive x uncorrelated | 0.9090264154780024 | 0.909026415478006 | ±9.10026e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p positive x exp_x | 1.000678400529511e-07 | 1.00067840052949e-07 | ±1.0001e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p positive x x_squared | 0.02139702126611642 | 0.021397021266116 | ±2.2397e-08 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p negative x uncorrelated | 0.18376858193716303 | 0.183768581937155 | ±1.84769e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p negative x exp_x | 1.467659890160799e-07 | 1.46765989016081e-07 | ±1.00015e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p negative x x_squared | 0.09150484142417742 | 0.0915048414241772 | ±9.25048e-08 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p uncorrelated x exp_x | 0.3979251934625086 | 0.397925193462502 | ±3.98925e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p uncorrelated x x_squared | 0.3979251934625086 | 0.397925193462502 | ±3.98925e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p exp_x x x_squared | 0.11739110511866561 | 0.117391105118665 | ±1.18391e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman r, variables x x positive (pairwise missing) | 0.7961498574021261 | 0.796149857402126 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, x x positive | 1.3334130055883546e-13 | 1.33341300558835e-13 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables x x negative (pairwise missing) | -0.6610169491525425 | -0.661016949152542 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, x x negative | 9.021176621929084e-09 | 9.02117662192909e-09 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables x x uncorrelated (pairwise missing) | 0.005318527177089422 | 0.00531852717708942 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, x x uncorrelated | 0.9681102165797598 | 0.968110216579735 | ±9.6811e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables x x exp_x (pairwise missing) | 1.0 | 1 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, x x exp_x | 0.0 | 0 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables x x x_squared (pairwise missing) | 0.00022228396776882473 | 0.000222283967768825 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, x x x_squared | 0.9986550995711686 | 0.998655099571605 | ±9.98655e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables positive x negative (pairwise missing) | -0.5041483017889552 | -0.504148301788955 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, positive x negative | 6.379707016624637e-05 | 6.3797070166246e-05 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables positive x uncorrelated (pairwise missing) | -0.005263157894736842 | -0.00526315789473684 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, positive x uncorrelated | 0.9692907946088704 | 0.969290794608899 | ±9.69291e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables positive x exp_x (pairwise missing) | 0.7961498574021261 | 0.796149857402126 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, positive x exp_x | 1.3334130055883546e-13 | 1.33341300558835e-13 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables positive x x_squared (pairwise missing) | -0.16210785584651285 | -0.162107855846513 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, positive x x_squared | 0.22829567235696938 | 0.228295672356977 | ±2.28296e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables negative x uncorrelated (pairwise missing) | 0.11502045587375805 | 0.115020455873758 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, negative x uncorrelated | 0.3856846998035317 | 0.385684699803527 | ±3.85685e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables negative x exp_x (pairwise missing) | -0.6610169491525425 | -0.661016949152542 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, negative x exp_x | 9.021176621929084e-09 | 9.02117662192909e-09 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables negative x x_squared (pairwise missing) | 0.10502917477076969 | 0.10502917477077 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, negative x x_squared | 0.4244927851522863 | 0.424492785152289 | ±4.24493e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables uncorrelated x exp_x (pairwise missing) | 0.005318527177089422 | 0.00531852717708942 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, uncorrelated x exp_x | 0.9681102165797598 | 0.968110216579735 | ±9.6811e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables uncorrelated x x_squared (pairwise missing) | -0.23343074225599067 | -0.233430742255991 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, uncorrelated x x_squared | 0.07518681717672758 | 0.0751868171767278 | ±7.51868e-08 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables exp_x x x_squared (pairwise missing) | 0.00022228396776882473 | 0.000222283967768825 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, exp_x x x_squared | 0.9986550995711686 | 0.998655099571605 | ±9.98655e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p x x positive | 6.667065027941773e-13 | 6.66706502794173e-13 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p x x negative | 2.706352986578725e-08 | 2.70635298657873e-08 | ±1.00003e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p x x uncorrelated | 0.9986550995711686 | 0.998655099571605 | ±9.99655e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p x x exp_x | 0.0 | 0 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p x x x_squared | 0.9986550995711686 | 0.998655099571605 | ±9.99655e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p positive x negative | 0.00015949267541561594 | 0.000159492675415615 | ±1.15949e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p positive x uncorrelated | 0.9986550995711686 | 0.998655099571605 | ±9.99655e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p positive x exp_x | 6.667065027941773e-13 | 6.66706502794173e-13 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p positive x x_squared | 0.4280543856693176 | 0.428054385669333 | ±4.29054e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p negative x uncorrelated | 0.6367391777284295 | 0.636739177728433 | ±6.37739e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p negative x exp_x | 2.706352986578725e-08 | 2.70635298657873e-08 | ±1.00003e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p negative x x_squared | 0.6367391777284295 | 0.636739177728433 | ±6.37739e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p uncorrelated x exp_x | 0.9986550995711686 | 0.998655099571605 | ±9.99655e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p uncorrelated x x_squared | 0.1611146082358448 | 0.161114608235845 | ±1.62115e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p exp_x x x_squared | 0.9986550995711686 | 0.998655099571605 | ±9.99655e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman rho of a monotone curved relation is 1 | 1.0 | 1 | ±1e-12 | definition |
| PASS | statistics | Pearson r of y = x^2 (non-monotone) vs SciPy | -0.2585951111817503 | -0.25859511118175 | ±1e-09 | scipy pearsonr (near 0 although y depends on x) |
| PASS | statistics | Holm-adjusted p x x positive | 1.007214051902982e-14 | 1.00721405190298e-14 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p x x negative | 1.887568627439183e-10 | 1.88756862743918e-10 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p x x uncorrelated | 1.0 | 1 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p x x exp_x | 1.2914124918160725e-17 | 1.29141249181607e-17 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p x x x_squared | 0.3683361598879592 | 0.36833615988796 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p positive x negative | 1.5088135138966e-06 | 1.5088135138966e-06 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p positive x uncorrelated | 1.0 | 1 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p positive x exp_x | 1.4303831631239398e-07 | 1.43038316312393e-07 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p positive x x_squared | 0.0725897187223434 | 0.0725897187223434 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p negative x uncorrelated | 0.6519344558554251 | 0.651934455855426 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p negative x exp_x | 5.381419597256318e-07 | 5.38141959725632e-07 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p negative x x_squared | 0.3843203339815441 | 0.384320333981544 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p uncorrelated x exp_x | 1.0 | 1 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p uncorrelated x x_squared | 1.0 | 1 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p exp_x x x_squared | 0.4695644204746614 | 0.469564420474661 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | A constant variable gives no correlation and a warning | True | None | condition | definition |
| PASS | statistics | Linear regression slope | 2.0086854163199286 | 2.00868541631993 | ±2.01869e-07 | scipy.stats.linregress |
| PASS | statistics | Linear regression intercept | 0.9476532685404172 | 0.947653268540418 | ±9.57653e-08 | scipy.stats.linregress |
| PASS | statistics | Linear regression r | 0.970090105150369 | 0.970090105150369 | ±9.8009e-08 | scipy.stats.linregress |
| PASS | statistics | Linear regression slope_p | 9.736523994163194e-37 | 9.73652399416425e-37 | ±1e-09 | scipy.stats.linregress |
| PASS | statistics | Linear regression slope_se | 0.06657526622443741 | 0.0665752662244375 | ±7.65753e-09 | scipy.stats.linregress |
| PASS | statistics | Linear regression intercept_se | 0.06156258638791456 | 0.0615625863879146 | ±7.15626e-09 | scipy.stats.linregress |
| PASS | statistics | Recovered slope of y = 2x + 1 + noise | 2.0 | 2.00868541631993 | ±0.25 | known generating model |
| PASS | statistics | An injected outlier is flagged | True | 1 | condition | point at 40 on a line near 0 |
| PASS | statistics | Descriptive mean | 0.031336963327439724 | 0.0313369633274397 | ±1.03134e-09 | NumPy / scipy.stats |
| PASS | statistics | Descriptive sd | 1.0368116978067414 | 1.03681169780674 | ±2.03681e-09 | NumPy / scipy.stats |
| PASS | statistics | Descriptive median | 0.2234439627746277 | 0.223443962774628 | ±1.22344e-09 | NumPy / scipy.stats |
| PASS | statistics | Descriptive skewness | -0.6964913369247581 | -0.696491336924758 | ±1.69649e-09 | NumPy / scipy.stats |
| PASS | statistics | Descriptive excess_kurtosis | 1.4011706302355353 | 1.40117063023553 | ±2.40117e-09 | NumPy / scipy.stats |
| PASS | statistics | Descriptive iqr | 1.4511602009381652 | 1.45116020093817 | ±2.45116e-09 | NumPy / scipy.stats |
| PASS | statistics | 90th percentile | 1.2731260564340374 | 1.27312605643404 | ±1e-12 | numpy.percentile (linear) |
| PASS | statistics | Missing-value count | 3 | 3 | ±0 | dataset has 3 missing values |
| PASS | statistics | Welch t | -4.041120549611575 | -4.04112054961158 | ±1e-08 | scipy.stats.ttest_ind(equal_var=False) |
| PASS | statistics | Welch p | 0.00025945011520554843 | 0.000259450115205547 | ±1.25945e-09 | scipy.stats.ttest_ind(equal_var=False) |
| PASS | statistics | Mann-Whitney U | 67.0 | 67 | ±1e-09 | scipy.stats.mannwhitneyu(asymptotic) |
| PASS | statistics | Mann-Whitney p | 0.0003381948100293378 | 0.000338194810029391 | ±1.33819e-09 | scipy.stats.mannwhitneyu(asymptotic) |
| PASS | statistics | Cohen's d (pooled SD) | -1.2779145236084046 | -1.2779145236084 | ±1e-09 | textbook formula in NumPy |
| PASS | statistics | One-way ANOVA F | 21.40344578228685 | 21.4034457822868 | ±1e-08 | scipy.stats.f_oneway |
| PASS | statistics | One-way ANOVA p | 1.1650868058208261e-07 | 1.16508680582084e-07 | ±1.00012e-09 | scipy.stats.f_oneway |
| PASS | statistics | Kruskal-Wallis H | 25.53180327868853 | 25.5318032786885 | ±1e-08 | scipy.stats.kruskal |
| PASS | statistics | Kruskal-Wallis p | 2.8565337624231137e-06 | 2.85653376242311e-06 | ±1.00286e-09 | scipy.stats.kruskal |
| PASS | statistics | Brown-Forsythe F | 1.5658966781698038 | 1.5658966781698 | ±1e-08 | scipy.stats.levene(center='median') |
| PASS | statistics | PCA eigenvalue 1 (correlation matrix) | 3.2308064207125744 | 3.23080642071258 | ±1e-09 | numpy.linalg.eigvalsh |
| PASS | statistics | PCA eigenvalue 2 (correlation matrix) | 1.27606490168758 | 1.27606490168758 | ±1e-09 | numpy.linalg.eigvalsh |
| PASS | statistics | PCA eigenvalue 3 (correlation matrix) | 0.9354659115097796 | 0.93546591150978 | ±1e-09 | numpy.linalg.eigvalsh |
| PASS | statistics | PCA explained variance of component 1 (%) | 53.84677367854291 | 53.8467736785429 | ±1e-06 | numpy.linalg.eigvalsh |
| PASS | statistics | PCA first eigenvector, largest absolute difference | 0.0 | 4.718447854656915e-16 | ±1e-07 | numpy.linalg.eigh (same sign rule) |
| PASS | statistics | PCA scores on component 1, largest absolute difference | 0.0 | 5.329070518200751e-15 | ±1e-07 | NumPy projection |
| PASS | decoding | MP3: RMS of decoded audio vs FFmpeg's decoder | 0.2566437617514056 | 0.256644 | 0.2% relative | FFmpeg mp3 decoder |
| PASS | decoding | MP3: number of decoded samples vs FFmpeg (encoder delay may differ) | 441000 | 441000 | ±2400 | FFmpeg mp3 decoder |
| PASS | decoding | MP3: dominant frequency of the 440 Hz component | 440.0 | 439.891 | ±2 | analytic |
| PASS | decoding | MP3 metadata: format, 44.1 kHz, 1 channel, bitrate near 192 kbps | True | {'format': 'MP3', 'sample_rate': 44100, 'channels': 1, 'bitrate_kbps': 192.6} | condition | FFmpeg encode settings |
| PASS | decoding | File checksum matches SHA-256 of the file bytes | True | 10bf0220d511c25e | condition | Python hashlib |
| PASS | decoding | WAV metadata: PCM 16-bit, 44.1 kHz, 5 s | True | {'codec': 'PCM signed 16-bit', 'sample_rate': 44100, 'duration_s': 5} | condition | generator |
| PASS | reproducibility | Re-running the same analysis gives byte-identical results | True | 314126 | condition | determinism |
| PASS | reproducibility | Segment 2.0-6.0 s is exactly 4 s long | 4.0 | 4 | ±1e-09 | segment boundaries |

## Not tested

- Real phones and tablets: not tested by the developer. Final acceptance on the owner's devices (OnePlus 8 Pro, Galaxy S26, Galaxy Tab A9/A9+) is still to be done.
- Microphone accuracy: emulators have no real microphone, and a phone is not a calibrated instrument; calibrated levels depend on the user's reference.
- Android 8 and 10 with the full interface: the emulator images there ship no WebView or one older than version 80, so only installing, opening and the WebView message were checked.
