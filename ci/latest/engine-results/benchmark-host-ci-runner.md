# Host benchmark: ci-runner

Measured 2026-12-27 05:59 UTC on Intel(R) Xeon(R) 6975P-C (2 cores), Linux-7.0.0-1018-aws-x86_64-with-glibc2.39; cc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0; Node v22.23.5. Median of 5 runs, each in a new process.

| Workload | Unit | Native C | WebAssembly | WebAssembly / native | Peak memory native / WebAssembly (MB) |
|---|---|---|---|---|---|
| One 4096-point FFT power spectrum | µs per FFT | 41.026 | 55.628 | 1.36 | 16 / 54 |
| Correlation matrix 200 x 20 with p-values and FDR | ms | 2.619 | 6.275 | 2.40 | 16 / 67 |
| Decode and fully analyse 60 s of 48 kHz WAV | ms | 1505.885 | 1997.531 | 1.33 | 27 / 96 |
| Live analysis of 60 s audio, 600 snapshots | ms per 60 s of audio | 182.215 | 401.226 | 2.20 | 19 / 76 |
| Decode a 4 s 192 kbit/s MP3 | ms | 2.538 | 4.106 | 1.62 | 16 / 63 |
| Batch: open and analyse the 20 demonstration WAV files (4 s each) | ms total | 1768.324 | 2326.224 | 1.32 | 16 / 73 |

Checksums are equal between the two builds when both computed the same results. WebAssembly memory includes the Node.js runtime.
