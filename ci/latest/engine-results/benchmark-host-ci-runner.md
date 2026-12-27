# Host benchmark: ci-runner

Measured 2026-12-27 05:52 UTC on Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz (2 cores), Linux-7.0.0-1020-azure-x86_64-with-glibc2.39; cc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0; Node v22.23.5. Median of 5 runs, each in a new process.

| Workload | Unit | Native C | WebAssembly | WebAssembly / native | Peak memory native / WebAssembly (MB) |
|---|---|---|---|---|---|
| One 4096-point FFT power spectrum | µs per FFT | 67.116 | 76.389 | 1.14 | 16 / 52 |
| Correlation matrix 200 x 20 with p-values and FDR | ms | 3.184 | 9.100 | 2.86 | 16 / 65 |
| Decode and fully analyse 60 s of 48 kHz WAV | ms | 2304.001 | 2847.512 | 1.24 | 27 / 96 |
| Live analysis of 60 s audio, 600 snapshots | ms per 60 s of audio | 282.963 | 631.562 | 2.23 | 19 / 76 |
| Decode a 4 s 192 kbit/s MP3 | ms | 3.270 | 5.877 | 1.80 | 16 / 61 |
| Batch: open and analyse the 20 demonstration WAV files (4 s each) | ms total | 2724.460 | 3272.349 | 1.20 | 16 / 74 |

Checksums are equal between the two builds when both computed the same results. WebAssembly memory includes the Node.js runtime.
