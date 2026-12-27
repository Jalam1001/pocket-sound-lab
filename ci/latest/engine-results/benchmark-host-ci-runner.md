# Host benchmark: ci-runner

Measured 2026-12-27 05:15 UTC on INTEL(R) XEON(R) PLATINUM 8573C (2 cores), Linux-7.0.0-1020-azure-x86_64-with-glibc2.39; cc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0; Node v22.23.5. Median of 5 runs, each in a new process.

| Workload | Unit | Native C | WebAssembly | WebAssembly / native | Peak memory native / WebAssembly (MB) |
|---|---|---|---|---|---|
| One 4096-point FFT power spectrum | µs per FFT | 53.442 | 71.390 | 1.34 | 16 / 52 |
| Correlation matrix 200 x 20 with p-values and FDR | ms | 3.470 | 7.847 | 2.26 | 16 / 65 |
| Decode and fully analyse 60 s of 48 kHz WAV | ms | 1989.516 | 2714.014 | 1.36 | 27 / 96 |
| Live analysis of 60 s audio, 600 snapshots | ms per 60 s of audio | 244.462 | 524.605 | 2.15 | 19 / 76 |
| Decode a 4 s 192 kbit/s MP3 | ms | 3.293 | 5.391 | 1.64 | 16 / 61 |
| Batch: open and analyse the 20 demonstration WAV files (4 s each) | ms total | 2379.293 | 2975.633 | 1.25 | 16 / 74 |

Checksums are equal between the two builds when both computed the same results. WebAssembly memory includes the Node.js runtime.
