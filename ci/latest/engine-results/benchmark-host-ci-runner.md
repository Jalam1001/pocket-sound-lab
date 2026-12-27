# Host benchmark: ci-runner

Measured 2026-12-27 05:32 UTC on AMD EPYC 7763 64-Core Processor (2 cores), Linux-7.0.0-1020-azure-x86_64-with-glibc2.39; cc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0; Node v22.23.5. Median of 5 runs, each in a new process.

| Workload | Unit | Native C | WebAssembly | WebAssembly / native | Peak memory native / WebAssembly (MB) |
|---|---|---|---|---|---|
| One 4096-point FFT power spectrum | µs per FFT | 112.944 | 87.066 | 0.77 | 16 / 52 |
| Correlation matrix 200 x 20 with p-values and FDR | ms | 3.197 | 10.917 | 3.41 | 16 / 64 |
| Decode and fully analyse 60 s of 48 kHz WAV | ms | 2408.264 | 4827.027 | 2.00 | 27 / 95 |
| Live analysis of 60 s audio, 600 snapshots | ms per 60 s of audio | 325.935 | 674.292 | 2.07 | 19 / 76 |
| Decode a 4 s 192 kbit/s MP3 | ms | 3.290 | 6.434 | 1.96 | 16 / 61 |
| Batch: open and analyse the 20 demonstration WAV files (4 s each) | ms total | 3025.572 | 4388.357 | 1.45 | 16 / 74 |

Checksums are equal between the two builds when both computed the same results. WebAssembly memory includes the Node.js runtime.
