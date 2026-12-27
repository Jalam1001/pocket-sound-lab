# Native C and WebAssembly: comparative study

Both builds compile the same C sources with the same flags. Every figure below was measured; the result files are named with each table. Timings on emulators and shared CI machines are indicative only: they vary between runs, and real phones will differ. Real-phone measurements are not yet available (see the end).

## 1. Numerical accuracy and consistency

See VALIDATION.md: both builds pass the same validation checks, and their outputs match bit for bit except for last-digit rounding of values that are practically zero.

## 2. Host machine (GitHub Actions runner)

AMD EPYC 7763 64-Core Processor, 2 cores, Linux-7.0.0-1020-azure-x86_64-with-glibc2.39; cc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0; Node.js v22.23.5. Median of 5 runs, each in a new process (`tests/benchmark_host.py`, results `benchmark-host-ci-runner.json`).

| Workload | Unit | Native C | WebAssembly | WebAssembly ÷ native | Peak memory native / WebAssembly incl. Node (MB) |
|---|---|---|---|---|---|
| One 4096-point FFT power spectrum | µs per FFT | 112.944 | 87.066 | 0.77 | 16 / 52 |
| Correlation matrix 200 x 20 with p-values and FDR | ms | 3.197 | 10.917 | 3.41 | 16 / 64 |
| Decode and fully analyse 60 s of 48 kHz WAV | ms | 2408.264 | 4827.027 | 2.00 | 27 / 95 |
| Live analysis of 60 s audio, 600 snapshots | ms per 60 s of audio | 325.935 | 674.292 | 2.07 | 19 / 76 |
| Decode a 4 s 192 kbit/s MP3 | ms | 3.290 | 6.434 | 1.96 | 16 / 61 |
| Batch: open and analyse the 20 demonstration WAV files (4 s each) | ms total | 3025.572 | 4388.357 | 1.45 | 16 / 74 |

## 3. Browser (headless Chromium on the CI runner, WebAssembly in a Web Worker)

Measured with the app's own benchmark in Settings. User agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.6778.33 Safari/537.36.

| Measure | WebAssembly |
|---|---|
| Decode and analyse 60 s of 48 kHz audio (ms) | 2230.50 |
| Batch: 20 demonstration files (ms) | 2686.60 |
| Live analysis of 60 s of audio (ms) | 449.70 |
| Decode a 4 s MP3 (ms) | 5.19 |
| One 4096-point FFT (µs) | 66.40 |
| Correlation matrix 200 × 20 (ms) | 5.62 |
| Analyse 10 s including results to the page (ms) | 399.50 |
| JavaScript memory after (MB) | 16.31 |
| WebAssembly engine memory (MB) | 77.69 |

## 4. Android emulators (same device, native engine and WebAssembly in the app's WebView)

Measured with the app's benchmark in Settings, which runs the identical workload on both engines in turn. Emulators run x86_64 Android on the CI machine with software graphics, so absolute times say little about phones; the ratio between the engines on the same device is the useful part.

### tablet-api34: Google sdk_gphone64_x86_64, Android 14, x86_64, 2 cores, 4.1 GB, WebView com.google.android.webview 113.0.5672.136

| Measure | Native C (NDK) | WebAssembly | WebAssembly ÷ native |
|---|---|---|---|
| Decode and analyse 60 s of 48 kHz audio (ms) | 2271.32 | 3867.5 | 1.70 |
| Batch: 20 demonstration files (ms) | 3725.3 | 5416.9 | 1.45 |
| Live analysis of 60 s of audio (ms) | 728.11 | 830.3 | 1.14 |
| Decode a 4 s MP3 (ms) | 17.72 | 19.25 | 1.09 |
| One 4096-point FFT (µs) | 250.73 | 237.7 | 0.95 |
| Correlation matrix 200 × 20 (ms) | 3.22 | 55.36 | 17.22 |
| Analyse 10 s including results to the screen (ms) | 909.3 | 1186.5 | 1.30 |
| App process CPU time (ms), native only | 8632 | — |  |
| CPU use, % of one core, native only | 79.17 | — |  |
| Native memory in use after (MB) | 28.17 | — |  |
| WebAssembly engine memory (MB) | — | 73.31 |  |
| Battery charge used (µAh) | 0 | 0 |  |

Analysis of the 27 sample files on this emulator, total: native 15.6 s, WebAssembly 16.2 s.
Demonstration study through the interface (20 files, native engine): 45.7 s.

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
