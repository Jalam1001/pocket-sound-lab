# Validation results: native

284 of 284 checks passed (0 failed) in 12.6 s.

Engine: `/home/claude/pocket-sound-lab/build/psl_cli`, {'ok': True, 'app_version': '0.1.0', 'algorithm_version': '1.0.0', 'stats_version': '1.0.0', 'build': 'native'}

References: NumPy 2.5.3, SciPy 1.18.1, ffmpeg version 6.1.1-3ubuntu5 Copyright (c) 2000-2023 the FFmpeg developers, Python 3.13.18 on Linux x86_64.

| Result | Area | Check | Expected | Actual | Tolerance | Reference |
|---|---|---|---|---|---|---|
| PASS | amplitude | RMS of sine1k | 0.353553 | 0.353553 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of sine1k | 0.5 | 0.5 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of sine1k | 0 | 0 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of sine1k | 1.41421 | 1.4142 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of sine1k | 1999.9 | 1999.9 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of multi | 0.264575 | 0.264575 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of multi | 0.515114 | 0.515114 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of multi | -1.817e-14 | -1.817e-14 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of multi | 1.94695 | 1.9469 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of multi | 1839.9 | 1839.9 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of white | 0.1 | 0.1 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of white | 0.477483 | 0.477483 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of white | 5.00361e-05 | 5.00361e-05 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of white | 4.77483 | 4.7748 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of white | 22032.2 | 22032.2 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of pink | 0.1 | 0.1 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of pink | 0.512829 | 0.512829 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of pink | -0.0017841 | -0.0017841 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of pink | 5.12829 | 5.1283 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of pink | 8436.97 | 8436.97 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of clipped | 0.884299 | 0.884299 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of clipped | 1 | 1 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of clipped | -1.01725e-05 | -1.01725e-05 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of clipped | 1.13084 | 1.1308 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of clipped | 879.8 | 879.8 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of sine16 | 0.353555 | 0.353555 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of sine16 | 0.5 | 0.5 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of sine16 | 0 | 0 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of sine16 | 1.41421 | 1.4142 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of sine16 | 1999.8 | 1999.8 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS of harm | 0.160771 | 0.160771 | 0.001% relative | NumPy sqrt(mean(x^2)) |
| PASS | amplitude | Peak of harm | 0.30799 | 0.30799 | ±1e-06 | NumPy max|x| |
| PASS | amplitude | Mean (DC) of harm | 6.73475e-14 | 6.73475e-14 | ±1e-06 | NumPy mean |
| PASS | amplitude | Crest factor of harm | 1.9157 | 1.9157 | 0.1% relative | NumPy peak/RMS |
| PASS | temporal | Zero-crossing rate of harm | 439.9 | 439.9 | 0.1% relative | NumPy sign changes per second |
| PASS | amplitude | RMS level of a 0.5 amplitude sine | -9.0309 | -9.031 | ±0.01 | analytic: 20 log10(A/sqrt 2) |
| PASS | amplitude | Crest factor of a sine | 3.0103 | 3.01 | ±0.01 | analytic: 3.01 dB |
| PASS | amplitude | Clipping is detected in a clipped sine | True | 4400 | condition | generator clips at full scale |
| PASS | amplitude | No clipping reported for an unclipped sine | True | 0 | condition | generator |
| PASS | amplitude | Levels of digital silence are marked not available | True | ['na', 'na'] | condition | definition |
| PASS | loudness | Integrated loudness of a full-scale 997 Hz mono sine | -3.01 | -3.01 | ±0.05 | ITU-R BS.1770 (full-scale 1 kHz sine = -3.01 LKFS in one channel) |
| PASS | loudness | Integrated loudness of sine1k vs FFmpeg ebur128 | -9 | -9.024 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | True peak of sine1k vs FFmpeg ebur128 | -6 | -6.021 | ±0.25 | FFmpeg ebur128 peak=true (shown to 0.1 dB) |
| PASS | loudness | Integrated loudness of pink vs FFmpeg ebur128 | -20.5 | -20.485 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | Loudness range of pink vs FFmpeg ebur128 | 0.1 | 0.081 | ±0.6 | FFmpeg ebur128 (histogram method, 0.1 LU display) |
| PASS | loudness | Integrated loudness of white vs FFmpeg ebur128 | -16.9 | -16.877 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | Integrated loudness of multi vs FFmpeg ebur128 | -11.6 | -11.625 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | True peak of multi vs FFmpeg ebur128 | -5.8 | -5.762 | ±0.25 | FFmpeg ebur128 peak=true (shown to 0.1 dB) |
| PASS | loudness | Integrated loudness of clicks vs FFmpeg ebur128 | -31.9 | -31.862 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | True peak of clicks vs FFmpeg ebur128 | -3 | -2.989 | ±0.25 | FFmpeg ebur128 peak=true (shown to 0.1 dB) |
| PASS | loudness | Integrated loudness of st90 vs FFmpeg ebur128 | -6.7 | -6.669 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | True peak of st90 vs FFmpeg ebur128 | -6 | -6.02 | ±0.25 | FFmpeg ebur128 peak=true (shown to 0.1 dB) |
| PASS | loudness | Integrated loudness of am vs FFmpeg ebur128 | -12 | -12.032 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | Loudness range of am vs FFmpeg ebur128 | 0 | 2.171e-11 | ±0.6 | FFmpeg ebur128 (histogram method, 0.1 LU display) |
| PASS | loudness | Integrated loudness of chirp vs FFmpeg ebur128 | -7.9 | -7.901 | ±0.15 | FFmpeg ebur128 (shown to 0.1 LU) |
| PASS | loudness | True peak of chirp vs FFmpeg ebur128 | -6 | -6.021 | ±0.25 | FFmpeg ebur128 peak=true (shown to 0.1 dB) |
| PASS | loudness | Loudness range of chirp vs FFmpeg ebur128 | 4 | 3.958 | ±0.6 | FFmpeg ebur128 (histogram method, 0.1 LU display) |
| PASS | weighting | A-weighting at 1000 Hz | 0 | 0 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | C-weighting at 1000 Hz | 0 | 0 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | A-weighting at 100 Hz | -19.1 | -19.087 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | C-weighting at 100 Hz | -0.3 | -0.304 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | A-weighting at 10000 Hz | -2.5 | -2.492 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | C-weighting at 10000 Hz | -4.4 | -4.405 | ±0.15 | IEC 61672-1 table (0.1 dB rounding) |
| PASS | weighting | Calibrated level = digital level + offset | 90.969 | 90.97 | ±0.001 | definition of the calibration offset |
| PASS | weighting | SPL is not reported without calibration | True | na | condition | PRD section 6 |
| PASS | weighting | NIOSH dose for 10 s at the measured LAeq | 0.13793 | 0.1379 | 0.1% relative | NIOSH 1998 formula |
| PASS | spectral | Welch PSD of multi: largest difference over bins within 60 dB of the maximum (dB) | 0 | 0.000478806 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of multi | 782.857 | 782.857 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of multi | 663.477 | 663.477 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of multi (bits) | 2.44959 | 2.4496 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of multi | 2.04437e-14 | 2.04437e-14 | 100% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of multi | 1001.29 | 1001.29 | ±10.7666 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Welch PSD of white: largest difference over bins within 60 dB of the maximum (dB) | 0 | 0.000499793 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of white | 11034.4 | 11034.4 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of white | 6365.6 | 6365.6 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of white (bits) | 10.9974 | 10.9974 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of white | 0.998646 | 0.998646 | 0.1% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of white | 18744.7 | 18744.7 | ±10.7666 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Welch PSD of pink: largest difference over bins within 60 dB of the maximum (dB) | 0 | 0.000499959 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of pink | 3024.3 | 3024.3 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of pink | 4925.67 | 4925.67 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of pink (bits) | 8.59359 | 8.5936 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of pink | 0.370413 | 0.370413 | 0.1% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of pink | 7385.89 | 7385.89 | ±10.7666 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Welch PSD of harm: largest difference over bins within 60 dB of the maximum (dB) | 0 | 0.000499073 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of harm | 391.463 | 391.463 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of harm | 316.693 | 316.693 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of harm (bits) | 2.93248 | 2.9325 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of harm | 1.92389e-14 | 1.92389e-14 | 100% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of harm | 656.763 | 656.763 | ±10.7666 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Welch PSD of chirp: largest difference over bins within 60 dB of the maximum (dB) | 0 | 0.000498417 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of chirp | 1782.96 | 1782.96 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of chirp | 1980.72 | 1980.72 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of chirp (bits) | 8.49606 | 8.4961 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of chirp | 4.83682e-10 | 4.83682e-10 | 100% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of chirp | 4091.31 | 4091.31 | ±10.7666 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Welch PSD of sine1k: largest difference over bins within 60 dB of the maximum (dB) | 0 | 0.000465271 | ±0.01 | scipy.signal.welch(hann, 4096, 50%, no detrend) |
| PASS | spectral | Spectral centroid of sine1k | 1000 | 1000 | 0.01% relative | SciPy Welch PSD, sum(f P)/sum(P) |
| PASS | spectral | Spectral bandwidth of sine1k | 6.76582 | 6.766 | 0.01% relative | SciPy Welch PSD, second central moment |
| PASS | spectral | Spectral entropy of sine1k (bits) | 1.24797 | 1.248 | 0.01% relative | Shannon entropy of the normalised Welch PSD |
| PASS | spectral | Spectral flatness of sine1k | 1.60029e-15 | 1.60029e-15 | 100% relative | geometric / arithmetic mean of the Welch PSD |
| PASS | spectral | Spectral roll-off 85% of sine1k | 1007.81 | 1007.81 | ±11.7188 | cumulative Welch PSD (one bin tolerance) |
| PASS | spectral | Dominant frequency of a 1000 Hz sine | 1000 | 1000.18 | ±1 | analytic (bin width 11.7 Hz, parabolic interpolation) |
| PASS | spectral | Dominant frequency of a 10 kHz sine | 10000 | 10000.2 | ±2 | analytic |
| PASS | spectral | Spectral peak at 440 Hz in a three-tone signal | 440 | 439.891 | ±2 | analytic |
| PASS | spectral | Spectral peak at 1000 Hz in a three-tone signal | 1000 | 999.9 | ±2 | analytic |
| PASS | spectral | Spectral peak at 3000 Hz in a three-tone signal | 3000 | 2999.84 | ±2 | analytic |
| PASS | spectral | Spectral slope of pink noise (dB/octave) | -3.01 | -3.0076 | ±0.3 | analytic: pink noise falls 3 dB per octave |
| PASS | spectral | Spectral slope of white noise (dB/octave) | 0 | -0.0034 | ±0.3 | analytic: flat |
| PASS | bands | Pink noise: spread of octave-band levels 63 Hz-8 kHz (dB) | 0 | 0.09 | ±1 | equal energy per octave |
| PASS | bands | White noise: 500-2000 Hz band power (dBFS) | -31.6801 | -31.67 | ±0.05 | integral of the SciPy Welch PSD |
| PASS | bands | 1 kHz sine: share of energy in the 500-2000 Hz band (%) | 100 | 100 | ±0.01 | analytic |
| PASS | bands | Bands above Nyquist are marked not available | True | [] | condition | PRD section 8 |
| PASS | pitch | Fundamental of a 220 Hz harmonic tone | 220 | 220.001 | ±0.5 | analytic (YIN) |
| PASS | pitch | Fundamental of a 1000 Hz sine | 1000 | 1000.21 | ±2 | analytic (YIN) |
| PASS | pitch | Number of harmonics in an 8-harmonic tone | 8 | 8 | ±0 | generator |
| PASS | pitch | Second harmonic level relative to the first (1/k amplitudes) | -6.0206 | -6.019 | ±0.1 | analytic: -6.02 dB |
| PASS | pitch | Fourth harmonic level relative to the first | -12.0412 | -12.04 | ±0.1 | analytic: -12.04 dB |
| PASS | pitch | White noise is reported as having no stable pitch | True | na | condition | PRD section 9: do not force numbers |
| PASS | pitch | Pitch variation of an FM tone (1000 +- 100 Hz, cents) | 122.757 | 120.01 | 10% relative | analytic SD of the instantaneous frequency in cents |
| PASS | pitch | Harmonics-to-noise ratio of a clean harmonic tone is at least 30 dB | True | 56.663 | condition | clean synthetic tone |
| PASS | temporal | Tempo of a 120 BPM click train | 120 | 120 | ±1.5 | generator |
| PASS | temporal | Onsets in 20 s at 120 BPM | 40 | 39 | ±1 | generator (first click at t=0 may be missed) |
| PASS | temporal | Rhythm regularity of a metronome | 1 | 1 | ±0.02 | generator: equal intervals |
| PASS | temporal | Modulation frequency of a 4 Hz AM tone | 4 | 3.9062 | ±0.15 | generator |
| PASS | temporal | A steady tone reports no tempo | True | na | condition | PRD section 9 |
| PASS | temporal | Silence fraction of digital silence | 1 | 1 | ±0 | definition |
| PASS | temporal | Centroid of a rising chirp increases over time (Spearman rho) | 1 | 1 | ±0.02 | generator |
| PASS | stereo | Phase difference of a 90 degree stereo pair | 90 | 90 | ±1 | generator |
| PASS | stereo | Correlation of channels 90 degrees apart | 0 | -1.47066e-14 | ±0.001 | analytic cos(90 deg) |
| PASS | stereo | Balance of equal-level channels | 0 | 1.929e-15 | ±0.01 | generator |
| PASS | stereo | Correlation of a 800 Hz pair delayed by 1 ms | 0.309017 | 0.30902 | ±0.0001 | NumPy corrcoef |
| PASS | stereo | Phase of left relative to right for a 1 ms delay at 800 Hz | -72 | -72 | ±2 | analytic: 360*800*0.001 = 288 deg = -72 deg |
| PASS | stereo | Per-channel loudness is 3 dB below the two-channel total | -9.6793 | -9.679 | ±0.02 | BS.1770 channel sum |
| PASS | statistics | Pearson r, variables x x positive (pairwise missing) | 0.824413 | 0.824413 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, x x positive | 3.27006e-15 | 3.27006e-15 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson 95% CI lower bound (Fisher z) | 0.718105 | 0.718105 | ±1e-06 | scipy pearsonr().confidence_interval |
| PASS | statistics | Pearson 95% CI upper bound (Fisher z) | 0.893124 | 0.893124 | ±1e-06 | scipy pearsonr().confidence_interval |
| PASS | statistics | Pearson r, variables x x negative (pairwise missing) | -0.739797 | -0.739797 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, x x negative | 1.45198e-11 | 1.45198e-11 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables x x uncorrelated (pairwise missing) | -0.0199412 | -0.0199412 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, x x uncorrelated | 0.880836 | 0.880836 | ±8.80836e-07 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables x x exp_x (pairwise missing) | 0.862368 | 0.862368 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, x x exp_x | 8.60942e-19 | 8.60942e-19 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables x x x_squared (pairwise missing) | -0.258595 | -0.258595 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, x x x_squared | 0.046042 | 0.046042 | ±4.6042e-08 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables positive x negative (pairwise missing) | -0.62333 | -0.62333 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, positive x negative | 2.233e-07 | 2.233e-07 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables positive x uncorrelated (pairwise missing) | -0.0156209 | -0.0156209 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, positive x uncorrelated | 0.909026 | 0.909026 | ±9.09026e-07 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables positive x exp_x (pairwise missing) | 0.658004 | 0.658004 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, positive x exp_x | 2.66848e-08 | 2.66848e-08 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables positive x x_squared (pairwise missing) | -0.338601 | -0.338601 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, positive x x_squared | 0.00998528 | 0.00998528 | ±9.98528e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables negative x uncorrelated (pairwise missing) | 0.197009 | 0.197009 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, negative x uncorrelated | 0.134764 | 0.134764 | ±1.34764e-07 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables negative x exp_x (pairwise missing) | -0.635526 | -0.635526 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, negative x exp_x | 4.8922e-08 | 4.8922e-08 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables negative x x_squared (pairwise missing) | 0.249143 | 0.249143 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, negative x x_squared | 0.0549029 | 0.0549029 | ±5.49029e-08 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables uncorrelated x exp_x (pairwise missing) | -0.125169 | -0.125169 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, uncorrelated x exp_x | 0.344869 | 0.344869 | ±3.44869e-07 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables uncorrelated x x_squared (pairwise missing) | -0.126398 | -0.126398 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, uncorrelated x x_squared | 0.340114 | 0.340114 | ±3.40114e-07 | scipy.stats.pearsonr |
| PASS | statistics | Pearson r, variables exp_x x x_squared (pairwise missing) | 0.229112 | 0.229112 | ±1e-09 | scipy.stats.pearsonr |
| PASS | statistics | Pearson p, exp_x x x_squared | 0.0782607 | 0.0782607 | ±7.82607e-08 | scipy.stats.pearsonr |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p x x positive | 2.45255e-14 | 2.45255e-14 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p x x negative | 7.25988e-11 | 7.25988e-11 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p x x uncorrelated | 0.909026 | 0.909026 | ±9.10026e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p x x exp_x | 1.29141e-17 | 1.29141e-17 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p x x x_squared | 0.0863288 | 0.0863288 | ±8.73288e-08 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p positive x negative | 5.5825e-07 | 5.5825e-07 | ±1.00056e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p positive x uncorrelated | 0.909026 | 0.909026 | ±9.10026e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p positive x exp_x | 1.00068e-07 | 1.00068e-07 | ±1.0001e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p positive x x_squared | 0.021397 | 0.021397 | ±2.2397e-08 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p negative x uncorrelated | 0.183769 | 0.183769 | ±1.84769e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p negative x exp_x | 1.46766e-07 | 1.46766e-07 | ±1.00015e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p negative x x_squared | 0.0915048 | 0.0915048 | ±9.25048e-08 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p uncorrelated x exp_x | 0.397925 | 0.397925 | ±3.98925e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p uncorrelated x x_squared | 0.397925 | 0.397925 | ±3.98925e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Pearson Benjamini-Hochberg adjusted p exp_x x x_squared | 0.117391 | 0.117391 | ±1.18391e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman r, variables x x positive (pairwise missing) | 0.79615 | 0.79615 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, x x positive | 1.33341e-13 | 1.33341e-13 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables x x negative (pairwise missing) | -0.661017 | -0.661017 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, x x negative | 9.02118e-09 | 9.02118e-09 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables x x uncorrelated (pairwise missing) | 0.00531853 | 0.00531853 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, x x uncorrelated | 0.96811 | 0.96811 | ±9.6811e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables x x exp_x (pairwise missing) | 1 | 1 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, x x exp_x | 0 | 0 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables x x x_squared (pairwise missing) | 0.000222284 | 0.000222284 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, x x x_squared | 0.998655 | 0.998655 | ±9.98655e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables positive x negative (pairwise missing) | -0.504148 | -0.504148 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, positive x negative | 6.37971e-05 | 6.37971e-05 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables positive x uncorrelated (pairwise missing) | -0.00526316 | -0.00526316 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, positive x uncorrelated | 0.969291 | 0.969291 | ±9.69291e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables positive x exp_x (pairwise missing) | 0.79615 | 0.79615 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, positive x exp_x | 1.33341e-13 | 1.33341e-13 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables positive x x_squared (pairwise missing) | -0.162108 | -0.162108 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, positive x x_squared | 0.228296 | 0.228296 | ±2.28296e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables negative x uncorrelated (pairwise missing) | 0.11502 | 0.11502 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, negative x uncorrelated | 0.385685 | 0.385685 | ±3.85685e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables negative x exp_x (pairwise missing) | -0.661017 | -0.661017 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, negative x exp_x | 9.02118e-09 | 9.02118e-09 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables negative x x_squared (pairwise missing) | 0.105029 | 0.105029 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, negative x x_squared | 0.424493 | 0.424493 | ±4.24493e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables uncorrelated x exp_x (pairwise missing) | 0.00531853 | 0.00531853 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, uncorrelated x exp_x | 0.96811 | 0.96811 | ±9.6811e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables uncorrelated x x_squared (pairwise missing) | -0.233431 | -0.233431 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, uncorrelated x x_squared | 0.0751868 | 0.0751868 | ±7.51868e-08 | scipy.stats.spearmanr |
| PASS | statistics | Spearman r, variables exp_x x x_squared (pairwise missing) | 0.000222284 | 0.000222284 | ±1e-09 | scipy.stats.spearmanr |
| PASS | statistics | Spearman p, exp_x x x_squared | 0.998655 | 0.998655 | ±9.98655e-07 | scipy.stats.spearmanr |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p x x positive | 6.66707e-13 | 6.66707e-13 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p x x negative | 2.70635e-08 | 2.70635e-08 | ±1.00003e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p x x uncorrelated | 0.998655 | 0.998655 | ±9.99655e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p x x exp_x | 0 | 0 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p x x x_squared | 0.998655 | 0.998655 | ±9.99655e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p positive x negative | 0.000159493 | 0.000159493 | ±1.15949e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p positive x uncorrelated | 0.998655 | 0.998655 | ±9.99655e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p positive x exp_x | 6.66707e-13 | 6.66707e-13 | ±1e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p positive x x_squared | 0.428054 | 0.428054 | ±4.29054e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p negative x uncorrelated | 0.636739 | 0.636739 | ±6.37739e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p negative x exp_x | 2.70635e-08 | 2.70635e-08 | ±1.00003e-09 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p negative x x_squared | 0.636739 | 0.636739 | ±6.37739e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p uncorrelated x exp_x | 0.998655 | 0.998655 | ±9.99655e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p uncorrelated x x_squared | 0.161115 | 0.161115 | ±1.62115e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman Benjamini-Hochberg adjusted p exp_x x x_squared | 0.998655 | 0.998655 | ±9.99655e-07 | scipy.stats.false_discovery_control(bh) |
| PASS | statistics | Spearman rho of a monotone curved relation is 1 | 1 | 1 | ±1e-12 | definition |
| PASS | statistics | Pearson r of y = x^2 (non-monotone) vs SciPy | -0.258595 | -0.258595 | ±1e-09 | scipy pearsonr (near 0 although y depends on x) |
| PASS | statistics | Holm-adjusted p x x positive | 1.00721e-14 | 1.00721e-14 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p x x negative | 1.88757e-10 | 1.88757e-10 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p x x uncorrelated | 1 | 1 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p x x exp_x | 1.29141e-17 | 1.29141e-17 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p x x x_squared | 0.368336 | 0.368336 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p positive x negative | 1.50881e-06 | 1.50881e-06 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p positive x uncorrelated | 1 | 1 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p positive x exp_x | 1.43038e-07 | 1.43038e-07 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p positive x x_squared | 0.0725897 | 0.0725897 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p negative x uncorrelated | 0.651934 | 0.651934 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p negative x exp_x | 5.38142e-07 | 5.38142e-07 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p negative x x_squared | 0.38432 | 0.38432 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p uncorrelated x exp_x | 1 | 1 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p uncorrelated x x_squared | 1 | 1 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | Holm-adjusted p exp_x x x_squared | 0.469564 | 0.469564 | ±1e-12 | Holm (1979) step-down, computed in NumPy |
| PASS | statistics | A constant variable gives no correlation and a warning | True | None | condition | definition |
| PASS | statistics | Linear regression slope | 2.00869 | 2.00869 | ±2.01869e-07 | scipy.stats.linregress |
| PASS | statistics | Linear regression intercept | 0.947653 | 0.947653 | ±9.57653e-08 | scipy.stats.linregress |
| PASS | statistics | Linear regression r | 0.97009 | 0.97009 | ±9.8009e-08 | scipy.stats.linregress |
| PASS | statistics | Linear regression slope_p | 9.73652e-37 | 9.73652e-37 | ±1e-09 | scipy.stats.linregress |
| PASS | statistics | Linear regression slope_se | 0.0665753 | 0.0665753 | ±7.65753e-09 | scipy.stats.linregress |
| PASS | statistics | Linear regression intercept_se | 0.0615626 | 0.0615626 | ±7.15626e-09 | scipy.stats.linregress |
| PASS | statistics | Recovered slope of y = 2x + 1 + noise | 2 | 2.00869 | ±0.25 | known generating model |
| PASS | statistics | An injected outlier is flagged | True | 1 | condition | point at 40 on a line near 0 |
| PASS | statistics | Descriptive mean | 0.031337 | 0.031337 | ±1.03134e-09 | NumPy / scipy.stats |
| PASS | statistics | Descriptive sd | 1.03681 | 1.03681 | ±2.03681e-09 | NumPy / scipy.stats |
| PASS | statistics | Descriptive median | 0.223444 | 0.223444 | ±1.22344e-09 | NumPy / scipy.stats |
| PASS | statistics | Descriptive skewness | -0.696491 | -0.696491 | ±1.69649e-09 | NumPy / scipy.stats |
| PASS | statistics | Descriptive excess_kurtosis | 1.40117 | 1.40117 | ±2.40117e-09 | NumPy / scipy.stats |
| PASS | statistics | Descriptive iqr | 1.45116 | 1.45116 | ±2.45116e-09 | NumPy / scipy.stats |
| PASS | statistics | 90th percentile | 1.27313 | 1.27313 | ±1e-12 | numpy.percentile (linear) |
| PASS | statistics | Missing-value count | 3 | 3 | ±0 | dataset has 3 missing values |
| PASS | statistics | Welch t | -4.04112 | -4.04112 | ±1e-08 | scipy.stats.ttest_ind(equal_var=False) |
| PASS | statistics | Welch p | 0.00025945 | 0.00025945 | ±1.25945e-09 | scipy.stats.ttest_ind(equal_var=False) |
| PASS | statistics | Mann-Whitney U | 67 | 67 | ±1e-09 | scipy.stats.mannwhitneyu(asymptotic) |
| PASS | statistics | Mann-Whitney p | 0.000338195 | 0.000338195 | ±1.33819e-09 | scipy.stats.mannwhitneyu(asymptotic) |
| PASS | statistics | Cohen's d (pooled SD) | -1.27791 | -1.27791 | ±1e-09 | textbook formula in NumPy |
| PASS | statistics | One-way ANOVA F | 21.4034 | 21.4034 | ±1e-08 | scipy.stats.f_oneway |
| PASS | statistics | One-way ANOVA p | 1.16509e-07 | 1.16509e-07 | ±1.00012e-09 | scipy.stats.f_oneway |
| PASS | statistics | Kruskal-Wallis H | 25.5318 | 25.5318 | ±1e-08 | scipy.stats.kruskal |
| PASS | statistics | Kruskal-Wallis p | 2.85653e-06 | 2.85653e-06 | ±1.00286e-09 | scipy.stats.kruskal |
| PASS | statistics | Brown-Forsythe F | 1.5659 | 1.5659 | ±1e-08 | scipy.stats.levene(center='median') |
| PASS | statistics | PCA eigenvalue 1 (correlation matrix) | 3.23081 | 3.23081 | ±1e-09 | numpy.linalg.eigvalsh |
| PASS | statistics | PCA eigenvalue 2 (correlation matrix) | 1.27606 | 1.27606 | ±1e-09 | numpy.linalg.eigvalsh |
| PASS | statistics | PCA eigenvalue 3 (correlation matrix) | 0.935466 | 0.935466 | ±1e-09 | numpy.linalg.eigvalsh |
| PASS | statistics | PCA explained variance of component 1 (%) | 53.8468 | 53.8468 | ±1e-06 | numpy.linalg.eigvalsh |
| PASS | statistics | PCA first eigenvector, largest absolute difference | 0 | 5.27356e-16 | ±1e-07 | numpy.linalg.eigh (same sign rule) |
| PASS | statistics | PCA scores on component 1, largest absolute difference | 0 | 6.21725e-15 | ±1e-07 | NumPy projection |
| PASS | decoding | MP3: RMS of decoded audio vs FFmpeg's decoder | 0.256644 | 0.256644 | 0.2% relative | FFmpeg mp3 decoder |
| PASS | decoding | MP3: number of decoded samples vs FFmpeg (encoder delay may differ) | 441000 | 441000 | ±2400 | FFmpeg mp3 decoder |
| PASS | decoding | MP3: dominant frequency of the 440 Hz component | 440 | 439.891 | ±2 | analytic |
| PASS | decoding | MP3 metadata: format, 44.1 kHz, 1 channel, bitrate near 192 kbps | True | {'format': 'MP3', 'sample_rate': 44100, 'channels': 1, 'bitrate_kbps': 192.6} | condition | FFmpeg encode settings |
| PASS | decoding | File checksum matches SHA-256 of the file bytes | True | c5a7562612d1140b | condition | Python hashlib |
| PASS | decoding | WAV metadata: PCM 16-bit, 44.1 kHz, 5 s | True | {'codec': 'PCM signed 16-bit', 'sample_rate': 44100, 'duration_s': 5} | condition | generator |
| PASS | reproducibility | Re-running the same analysis gives byte-identical results | True | 314126 | condition | determinism |
| PASS | reproducibility | Segment 2.0-6.0 s is exactly 4 s long | 4 | 4 | ±1e-09 | segment boundaries |
