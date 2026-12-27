# Native C and WebAssembly: comparative study

Both builds compile the same C sources with the same flags. Every figure below was measured; the result files are named with each table. Timings on emulators and shared CI machines are indicative only: they vary between runs, and real phones will differ. Real-phone measurements are not yet available (see the end).

## 1. Numerical accuracy and consistency

See VALIDATION.md: both builds pass the same validation checks, and their outputs match bit for bit except for last-digit rounding of values that are practically zero.

## 2. Host machine (GitHub Actions runner)

AMD EPYC 7763 64-Core Processor, 2 cores, Linux-7.0.0-1020-azure-x86_64-with-glibc2.39; cc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0; Node.js v22.23.5. Median of 5 runs, each in a new process (`tests/benchmark_host.py`, results `benchmark-host-ci-runner.json`).

| Workload | Unit | Native C | WebAssembly | WebAssembly ÷ native | Peak memory native / WebAssembly incl. Node (MB) |
|---|---|---|---|---|---|
| One 4096-point FFT power spectrum | µs per FFT | 57.565 | 79.447 | 1.38 | 16 / 54 |
| Correlation matrix 200 x 20 with p-values and FDR | ms | 3.021 | 10.021 | 3.32 | 16 / 67 |
| Decode and fully analyse 60 s of 48 kHz WAV | ms | 2150.175 | 2930.565 | 1.36 | 27 / 96 |
| Live analysis of 60 s audio, 600 snapshots | ms per 60 s of audio | 285.277 | 617.639 | 2.17 | 19 / 76 |
| Decode a 4 s 192 kbit/s MP3 | ms | 3.195 | 5.974 | 1.87 | 16 / 61 |
| Batch: open and analyse the 20 demonstration WAV files (4 s each) | ms total | 2433.746 | 3397.953 | 1.40 | 16 / 74 |

## 3. Browser (headless Chromium on the CI runner, WebAssembly in a Web Worker)

Measured with the app's own benchmark in Settings. User agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.6778.33 Safari/537.36.

| Measure | WebAssembly |
|---|---|
| Decode and analyse 60 s of 48 kHz audio (ms) | 2711.40 |
| Batch: 20 demonstration files (ms) | 3291.30 |
| Live analysis of 60 s of audio (ms) | 609.90 |
| Decode a 4 s MP3 (ms) | 6.20 |
| One 4096-point FFT (µs) | 84.44 |
| Correlation matrix 200 × 20 (ms) | 8.76 |
| Analyse 10 s including results to the page (ms) | 487.40 |
| JavaScript memory after (MB) | 17.36 |
| WebAssembly engine memory (MB) | 77.69 |

## 4. Android emulators (same device, native engine and WebAssembly in the app's WebView)

Measured with the app's benchmark in Settings, which runs the identical workload on both engines in turn. Emulators run x86_64 Android on the CI machine with software graphics, so absolute times say little about phones; the ratio between the engines on the same device is the useful part.

### phone-api30: Google sdk_gphone_x86_64, Android 11, x86_64, 2 cores, 4.1 GB, WebView com.google.android.webview 83.0.4103.106

| Measure | Native C (NDK) | WebAssembly | WebAssembly ÷ native |
|---|---|---|---|
| Decode and analyse 60 s of 48 kHz audio (ms) | 2221.82 | 6889.7 | 3.10 |
| Batch: 20 demonstration files (ms) | 3577.3 | 8449.4 | 2.36 |
| Live analysis of 60 s of audio (ms) | 483.47 | 1428 | 2.95 |
| Decode a 4 s MP3 (ms) | 11.26 | 11.36 | 1.01 |
| One 4096-point FFT (µs) | 161.16 | 214.64 | 1.33 |
| Correlation matrix 200 × 20 (ms) | 5.47 | 19.96 | 3.65 |
| Analyse 10 s including results to the screen (ms) | 773.0 | 1366.8 | 1.77 |
| App process CPU time (ms), native only | 10196 | — |  |
| CPU use, % of one core, native only | 112.62 | — |  |
| Native memory in use after (MB) | 38.56 | — |  |
| WebAssembly engine memory (MB) | — | 73.31 |  |
| Battery charge used (µAh) | 0 | 0 |  |

Analysis of the 27 sample files on this emulator, total: native 15.2 s, WebAssembly 25.8 s.
Demonstration study through the interface (20 files, native engine): 24.2 s.

### phone-api34: Google sdk_gphone64_x86_64, Android 14, x86_64, 2 cores, 4.1 GB, WebView com.google.android.webview 113.0.5672.136

| Measure | Native C (NDK) | WebAssembly | WebAssembly ÷ native |
|---|---|---|---|
| Decode and analyse 60 s of 48 kHz audio (ms) | 2198.44 | 3826.1 | 1.74 |
| Batch: 20 demonstration files (ms) | 3524.9 | 6010.7 | 1.71 |
| Live analysis of 60 s of audio (ms) | 363.87 | 806.1 | 2.22 |
| Decode a 4 s MP3 (ms) | 13.26 | 17.6 | 1.33 |
| One 4096-point FFT (µs) | 205.29 | 202.8 | 0.99 |
| Correlation matrix 200 × 20 (ms) | 2.83 | 53.08 | 18.76 |
| Analyse 10 s including results to the screen (ms) | 908.9 | 1167.6 | 1.28 |
| App process CPU time (ms), native only | 8064 | — |  |
| CPU use, % of one core, native only | 80.7 | — |  |
| Native memory in use after (MB) | 23.4 | — |  |
| WebAssembly engine memory (MB) | — | 73.31 |  |
| Battery charge used (µAh) | 0 | 0 |  |

Analysis of the 27 sample files on this emulator, total: native 12.6 s, WebAssembly 18.0 s.
Demonstration study through the interface (20 files, native engine): 63.9 s.

### phone-api35: Google sdk_gphone64_x86_64, Android 15, x86_64, 2 cores, 4.1 GB, WebView com.google.android.webview 124.0.6367.219

| Measure | Native C (NDK) | WebAssembly | WebAssembly ÷ native |
|---|---|---|---|
| Decode and analyse 60 s of 48 kHz audio (ms) | 1818.84 | 2616.5 | 1.44 |
| Batch: 20 demonstration files (ms) | 2981.1 | 3660.6 | 1.23 |
| Live analysis of 60 s of audio (ms) | 253.56 | 595.3 | 2.35 |
| Decode a 4 s MP3 (ms) | 10.97 | 15.56 | 1.42 |
| One 4096-point FFT (µs) | 176.49 | 158.48 | 0.90 |
| Correlation matrix 200 × 20 (ms) | 6.09 | 23.44 | 3.85 |
| Analyse 10 s including results to the screen (ms) | 799.9 | 935.8 | 1.17 |
| App process CPU time (ms), native only | 6692 | — |  |
| CPU use, % of one core, native only | 78.89 | — |  |
| Native memory in use after (MB) | 22.67 | — |  |
| WebAssembly engine memory (MB) | — | 73.31 |  |
| Battery charge used (µAh) | 0 | 0 |  |

Analysis of the 27 sample files on this emulator, total: native 9.9 s, WebAssembly 14.9 s.
Demonstration study through the interface (20 files, native engine): 30.1 s.

### tablet-api34: Google sdk_gphone64_x86_64, Android 14, x86_64, 2 cores, 4.1 GB, WebView com.google.android.webview 113.0.5672.136

| Measure | Native C (NDK) | WebAssembly | WebAssembly ÷ native |
|---|---|---|---|
| Decode and analyse 60 s of 48 kHz audio (ms) | 2589.39 | 3915.2 | 1.51 |
| Batch: 20 demonstration files (ms) | 3673.5 | 5443.9 | 1.48 |
| Live analysis of 60 s of audio (ms) | 360.61 | 948.1 | 2.63 |
| Decode a 4 s MP3 (ms) | 15.52 | 16.47 | 1.06 |
| One 4096-point FFT (µs) | 88.04 | 242.54 | 2.75 |
| Correlation matrix 200 × 20 (ms) | 15.61 | 49.13 | 3.15 |
| Analyse 10 s including results to the screen (ms) | 1045 | 1366.9 | 1.31 |
| App process CPU time (ms), native only | 8387 | — |  |
| CPU use, % of one core, native only | 77.32 | — |  |
| Native memory in use after (MB) | 25.18 | — |  |
| WebAssembly engine memory (MB) | — | 73.31 |  |
| Battery charge used (µAh) | 0 | 0 |  |

Analysis of the 27 sample files on this emulator, total: native 15.4 s, WebAssembly 20.1 s.
Demonstration study through the interface (20 files, native engine): 77.2 s.

## 5. What the measurements do not cover yet

- Real phones and tablets: not measured. Run Settings > Run benchmark on this device on each phone (it measures both engines) and save the JSON; the numbers then go here.
- Battery: the emulators report no charge counter, so battery use was not measured. On a phone the benchmark records the charge counter before and after; a short run uses very little, so a longer live session gives a better figure.
- CPU use of WebAssembly on Android: it runs in the WebView's renderer process, whose CPU time the app cannot read.
- Real-time display: the drawing rate of the live charts was not measured. The tables give the processing cost of live analysis (time to analyse 60 s of audio with 10 snapshots a second); well below 60 s means the engine keeps up in real time.

## 6. Other differences between the two implementations

| Aspect | Android app (native C) | Web app (WebAssembly) |
|---|---|---|
| Microphone | AudioRecord: UNPROCESSED source where the phone supports it, otherwise VOICE_RECOGNITION; platform gain control, noise suppression and echo cancellation switched off where present; 48 kHz, 32-bit float where available | getUserMedia with echo cancellation, noise suppression and automatic gain control requested off; the browser decides and reports what it granted, and may resample |
| Offline | Always: the app has no internet permission | After the first visit (service worker) |
| Files | System file picker; exports to Download/SoundLab or a chosen folder | Browser file picker; downloads or a chosen file |
| Installation | APK from GitHub Releases (allow installing from that source) | Open the address; optionally install from the browser menu |
| Portability | Android 8 and newer with WebView 80 or newer | Current Chrome, Edge, Firefox and Safari on phones and computers |
| Long computations | Background thread, cancellable | Web Worker, cancellable (the worker is restarted) |
