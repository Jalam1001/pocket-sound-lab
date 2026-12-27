# Host benchmark: ci-runner

Measured 2026-12-27 10:13 UTC on Intel(R) Xeon(R) 6975P-C (4 cores), Linux-7.0.0-1018-aws-x86_64-with-glibc2.39; cc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0; Node v22.23.5. Median of 5 runs, each in a new process.

| Workload | Unit | Native C | WebAssembly | WebAssembly / native | Peak memory native / WebAssembly (MB) |
|---|---|---|---|---|---|
| One 4096-point FFT power spectrum | µs per FFT | 40.057 | 55.582 | 1.39 | 16 / 51 |
| Correlation matrix 200 x 20 with p-values and FDR | ms | 2.613 | 5.372 | 2.06 | 16 / 63 |
| Decode and fully analyse 60 s of 48 kHz WAV | ms | 1505.121 | 1962.318 | 1.30 | 27 / 95 |
| Live analysis of 60 s audio, 600 snapshots | ms per 60 s of audio | 181.753 | 397.186 | 2.19 | 19 / 76 |
| Decode a 4 s 192 kbit/s MP3 | ms | 2.537 | 4.016 | 1.58 | 16 / 62 |
| Batch: open and analyse the 20 demonstration WAV files (4 s each) | ms total | 1760.093 | 2289.280 | 1.30 | 16 / 74 |

Checksums are equal between the two builds when both computed the same results. WebAssembly memory includes the Node.js runtime.
