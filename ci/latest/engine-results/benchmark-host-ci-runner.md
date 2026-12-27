# Host benchmark: ci-runner

Measured 2026-12-27 06:07 UTC on AMD EPYC 9V45 96-Core Processor (2 cores), Linux-7.0.0-1020-azure-x86_64-with-glibc2.39; cc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0; Node v22.23.5. Median of 5 runs, each in a new process.

| Workload | Unit | Native C | WebAssembly | WebAssembly / native | Peak memory native / WebAssembly (MB) |
|---|---|---|---|---|---|
| One 4096-point FFT power spectrum | µs per FFT | 29.689 | 39.754 | 1.34 | 16 / 52 |
| Correlation matrix 200 x 20 with p-values and FDR | ms | 1.893 | 5.059 | 2.67 | 16 / 65 |
| Decode and fully analyse 60 s of 48 kHz WAV | ms | 1199.176 | 1583.275 | 1.32 | 27 / 96 |
| Live analysis of 60 s audio, 600 snapshots | ms per 60 s of audio | 156.847 | 342.946 | 2.19 | 19 / 77 |
| Decode a 4 s 192 kbit/s MP3 | ms | 2.168 | 4.067 | 1.88 | 16 / 64 |
| Batch: open and analyse the 20 demonstration WAV files (4 s each) | ms total | 1362.487 | 1824.248 | 1.34 | 16 / 74 |

Checksums are equal between the two builds when both computed the same results. WebAssembly memory includes the Node.js runtime.
