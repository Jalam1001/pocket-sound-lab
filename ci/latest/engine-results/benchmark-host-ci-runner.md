# Host benchmark: ci-runner

Measured 2026-12-27 07:09 UTC on AMD EPYC 7763 64-Core Processor (2 cores), Linux-7.0.0-1020-azure-x86_64-with-glibc2.39; cc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0; Node v22.23.5. Median of 5 runs, each in a new process.

| Workload | Unit | Native C | WebAssembly | WebAssembly / native | Peak memory native / WebAssembly (MB) |
|---|---|---|---|---|---|
| One 4096-point FFT power spectrum | µs per FFT | 57.565 | 79.447 | 1.38 | 16 / 54 |
| Correlation matrix 200 x 20 with p-values and FDR | ms | 3.021 | 10.021 | 3.32 | 16 / 67 |
| Decode and fully analyse 60 s of 48 kHz WAV | ms | 2150.175 | 2930.565 | 1.36 | 27 / 96 |
| Live analysis of 60 s audio, 600 snapshots | ms per 60 s of audio | 285.277 | 617.639 | 2.17 | 19 / 76 |
| Decode a 4 s 192 kbit/s MP3 | ms | 3.195 | 5.974 | 1.87 | 16 / 61 |
| Batch: open and analyse the 20 demonstration WAV files (4 s each) | ms total | 2433.746 | 3397.953 | 1.40 | 16 / 74 |

Checksums are equal between the two builds when both computed the same results. WebAssembly memory includes the Node.js runtime.
