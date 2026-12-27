# Host benchmark: ci-runner

Measured 2026-12-27 04:57 UTC on AMD EPYC 9V45 96-Core Processor (2 cores), Linux-7.0.0-1020-azure-x86_64-with-glibc2.39; cc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0; Node v22.23.5. Median of 5 runs, each in a new process.

| Workload | Unit | Native C | WebAssembly | WebAssembly / native | Peak memory native / WebAssembly (MB) |
|---|---|---|---|---|---|
| One 4096-point FFT power spectrum | µs per FFT | 29.074 | 38.172 | 1.31 | 16 / 52 |
| Correlation matrix 200 x 20 with p-values and FDR | ms | 1.830 | 4.911 | 2.68 | 16 / 65 |
| Decode and fully analyse 60 s of 48 kHz WAV | ms | 1178.062 | 1525.320 | 1.29 | 27 / 96 |
| Live analysis of 60 s audio, 600 snapshots | ms per 60 s of audio | 149.332 | 329.340 | 2.21 | 19 / 76 |
| Decode a 4 s 192 kbit/s MP3 | ms | 2.044 | 3.805 | 1.86 | 16 / 62 |
| Batch: open and analyse the 20 demonstration WAV files (4 s each) | ms total | 1285.652 | 1676.002 | 1.30 | 16 / 74 |

Checksums are equal between the two builds when both computed the same results. WebAssembly memory includes the Node.js runtime.
