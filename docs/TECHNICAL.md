# Technical documentation

## Architecture

    core/       shared C engine: decoding, analysis, live analysis, test signals
    research/   statistics engine (C)
    web/app/    the interface (HTML, CSS, JavaScript), used by the browser and the Android app
    android/    Android app: WebView host, JNI bridge, microphone, file saving (Java)
    knowledge/  knowledge database source and its build script
    samples/    synthetic sample recordings and their index
    tests/      validation suite, engine comparison, benchmarks, results
    tools/      build scripts and helpers
    ci/         browser and emulator test drivers
    signing/    the fixed APK signing key

One engine, three builds. The C sources in `core/` and `research/` are compiled
- for the host (`make`, used by the validation suite),
- to WebAssembly (`tools/build-wasm.sh`, Zig's clang targeting wasm32-wasi), loaded in a Web Worker by the web app,
- with the Android NDK for arm64-v8a, armeabi-v7a, x86_64 and x86 (`tools/build-android.sh`), called through JNI.

All builds use `-O2 -ffp-contract=off` (no fused multiply-add, so the order of rounding is the same everywhere) and the MP3 decoder's scalar code path (`MINIMP3_NO_SIMD`), so the three builds produce the same numbers: on the 44 test and sample files, 99.5% of 447,693 output numbers are bit-identical between the host and WebAssembly builds, and all other differences are rounding in the last digits of values that are practically zero (tests/results/compare-native-wasm.md). The Android emulator runs compare the NDK build with both.

The interface is the same HTML/JavaScript in the browser and on Android. In the browser it calls the WebAssembly engine in a worker; on Android it calls the native library through the `PSLNative` bridge (and can be switched to WebAssembly in Settings for the side-by-side benchmark).

## Engine interface

Everything goes through one function:

    char *psl_dispatch(int op, int64_t handle, const double *args, int nargs, const uint8_t *data, size_t ndata);

It returns a JSON string (free with `psl_free`). Operations (`core/include/psl.h`):

| Op | Name | Arguments | Returns |
|---|---|---|---|
| 0 | VERSION | | app, algorithm and statistics versions, build |
| 1 | DECODE_OPEN | data = file bytes (WAV or MP3) | handle and file information |
| 2 | DECODE_CLOSE | handle | |
| 3 | ANALYZE | handle, parameter array | full analysis |
| 4 | INFO | handle | file information |
| 5 | LIVE_CREATE | [sample rate, update interval s, parameters…] | live handle |
| 6 | LIVE_FEED | handle, data = float32 mono samples | |
| 7 | LIVE_SNAPSHOT | handle | current live readings, spectrum, waveform, spectrogram columns |
| 8 / 9 | LIVE_RESET / LIVE_DESTROY | handle | |
| 10 | STATS_DESCRIBE | values | descriptive statistics |
| 11 | STATS_CORR | [n, p, method, listwise, correction, repeated, X row-major] | correlation matrix |
| 12 | STATS_REGRESS | [n, repeated, x…, y…] | regression |
| 13 | STATS_GROUPS | [n, repeated, y…, group codes…] | group comparison |
| 14 | STATS_PCA | [n, p, standardise, X row-major] | PCA |
| 15 | SIGNAL | [type, rate, seconds, channels, WAV format, parameters…] | decoder handle of a generated test signal |
| 16 | GET_BYTES | handle | original bytes, base64 |
| 17 | BENCH | [kind, size, repetitions], data for kind 4 | timing measured inside the engine |
| 18 | WAV_ENCODE | [rate, channels, format], data = float32 | WAV bytes, base64 |

Analysis parameter array: `[fft_size, window, overlap, fmin, fmax, channel_mode, segment_start, segment_end, viz_columns, silence_db, pitch_min, pitch_max, calibration_offset_db, calibrated, spectrogram_rows, n_custom_bands, low1, high1, …]`. Windows: 0 rectangular, 1 Hann, 2 Hamming, 3 Blackman, 4 Blackman-Harris, 5 flat-top. Channel: 0 mono mix, 1 left, 2 right. Missing or zero values take the defaults (4096, Hann, 50%, 20 Hz, Nyquist, mono, whole file, 600, −60 dBFS, 50–2000 Hz, uncalibrated, 512).

The analysis JSON contains `engine` (versions and build), `source` (file facts and SHA-256), `settings` (every setting actually used, the channel, the frequency resolution and the preprocessing applied, which is always "none"), `segment`, `features` (each value with unit, status and, when not available or unreliable, the reason), `bands`, `peaks`, `harmonics`, `onsets`, `viz` (data for the charts) and `warnings`. The app adds `run` (date, app version, engine, elapsed time, parameters, calibration profile).

Long files are processed in blocks: the decoder streams frames and the analysis keeps running sums and per-frame series, so memory use depends on the number of analysis frames, not on holding the whole audio file in decoded form. Analyses report progress and can be cancelled.

## Building

Host engine and validation (developer machine or CI, needs a C compiler, Python with NumPy and SciPy, and FFmpeg):

    make
    python3 tests/validate.py --engine build/psl_cli --label native
    python3 tests/validate.py --engine "node tests/wasm_cli.mjs" --label wasm
    python3 tests/compare_engines.py
    python3 tests/benchmark_host.py --label my-machine

WebAssembly: `bash tools/build-wasm.sh` (needs Zig; CI installs it).

Android APK: `bash tools/build-android.sh` with the Android SDK (build tools, platform 34 or newer) and NDK. It compiles the engine for four ABIs, packs the web interface and samples as assets, builds the Java code with javac and d8, and signs with `signing/pocket-sound-lab.keystore`. No Gradle. The `android` workflow runs this on GitHub Actions, tests the APK on emulators and commits the tested APK to `apk/`. The `Release assets` workflow attaches that same file to a published release.

Web site: `python3 tools/stage_web.py dist` assembles the landing page, the app (with its offline file list) and the reports; the `pages` workflow publishes it.

## Android app

- `MainActivity` shows the interface in a WebView from the APK's own files, served at `https://appassets.androidplatform.net/app/`. The app has no INTERNET permission. Links to references open in the phone's browser.
- `Engine` loads `libpsl.so`. Calls from the page run on a background thread; results are fetched by id, so large results do not pass through script evaluation.
- `MicEngine` records with AudioRecord: the UNPROCESSED source when the phone supports it, otherwise VOICE_RECOGNITION; 48 kHz (44.1 kHz fallback); 32-bit float when available, else 16-bit. Any automatic gain control, noise suppressor or echo canceller attached by the phone is switched off where possible, and what was actually granted is reported to the page. Samples go straight to the C live analyser; recordings are written as WAV.
- `Exporter` saves to `Download/SoundLab/` through MediaStore (Android 10 and newer) or the public Downloads folder with storage permission (Android 8 and 9). An existing file is replaced only after the user confirms. A folder chosen each time can be set in Settings (system file picker).
- The app needs Android System WebView 80 or newer (current on any Android 8+ phone that gets Play Store updates); with an older or missing WebView it shows a message instead of failing. WebView 80 to 83 lacks flexbox gap, so the page then adds margins instead (`no-flex-gap` class).

## Web app

Browser support: Chrome, Edge and Samsung Internet based on Chromium 80 or newer, Firefox 79 or newer, Safari 15 or newer (only Chromium was tested). The WebAssembly module uses only features those versions have: no multi-value returns, no reference types, and no 64-bit integers in any function that JavaScript calls or provides (the clock comes from `js_now_ms`, and the page calls `psl_dispatch_d`, which takes the handle as a double).

ES modules, no build step. The engine runs in a module Web Worker; if workers are unavailable it falls back to the page thread. Live input uses getUserMedia with echo cancellation, noise suppression and automatic gain control requested off, and an AudioWorklet. Data are kept in IndexedDB. A service worker caches the app after the first visit, so it works offline. Exports are downloads, or a file chosen with the File System Access API where the browser has it.
