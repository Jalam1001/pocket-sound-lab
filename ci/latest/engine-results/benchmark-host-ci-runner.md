# Host benchmark: ci-runner

Measured 2026-12-27 06:29 UTC on AMD EPYC 9V74 80-Core Processor (2 cores), Linux-7.0.0-1020-azure-x86_64-with-glibc2.39; cc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0; Node v22.23.5. Median of 5 runs, each in a new process.

| Workload | Unit | Native C | WebAssembly | WebAssembly / native | Peak memory native / WebAssembly (MB) |
|---|---|---|---|---|---|
| One 4096-point FFT power spectrum | µs per FFT | 45.722 | 64.422 | 1.41 | 16 / 52 |
| Correlation matrix 200 x 20 with p-values and FDR | ms | 2.115 | 6.509 | 3.08 | 16 / 64 |
| Decode and fully analyse 60 s of 48 kHz WAV | ms | 1690.261 | 2427.219 | 1.44 | 27 / 95 |
| Live analysis of 60 s audio, 600 snapshots | ms per 60 s of audio | 211.438 | 457.582 | 2.16 | 19 / 76 |
| Decode a 4 s 192 kbit/s MP3 | ms | 2.682 | 5.182 | 1.93 | 16 / 60 |
| Batch: open and analyse the 20 demonstration WAV files (4 s each) | ms total | 1932.830 | 2696.061 | 1.39 | 16 / 75 |

Checksums are equal between the two builds when both computed the same results. WebAssembly memory includes the Node.js runtime.
