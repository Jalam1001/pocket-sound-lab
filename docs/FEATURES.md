# Measured variables

Every number the app reports, with its definition and unit. Generated from the app's own catalogue (`web/app/js/catalog.js`) and the units the engine returns, so it matches the screens, exports and reports.

Conventions used throughout:

- Levels in dBFS use 20·log10 of the amplitude relative to full scale (1.0). A full-scale sine wave has an RMS level of −3.01 dBFS.
- dB SPL, LAeq and exposure values appear only for recordings made with a calibration profile; otherwise they are reported as not available, never estimated.
- A value the engine cannot measure reliably for a particular sound (for example pitch of noise, tempo with fewer than four onsets) is reported as not available with the reason, or marked unreliable. Nothing is filled in.
- The analysis uses the decoded samples as they are: no resampling, normalisation or filtering is applied unless shown under preprocessing in the analysis record.
- The channel used is recorded in every result (mono mix, left or right; stereo measures use both channels).

## Levels

| Variable | Key | Unit | Definition |
|---|---|---|---|
| Peak amplitude | `levels.peak` | FS | Largest absolute sample value, as a fraction of full scale (1.0 = the largest value the file can hold). |
| Peak level | `levels.peak_dbfs` | dBFS | Peak amplitude in decibels relative to full scale: 20·log10(peak). 0 dBFS is the digital maximum. |
| True peak | `levels.true_peak_dbtp` | dBTP | Estimated peak of the continuous waveform between samples, found by 4× oversampling (ITU-R BS.1770 method). Can be above the sample peak. |
| RMS amplitude | `levels.rms` | FS | Root mean square of the samples, a measure of average signal power, as a fraction of full scale. |
| RMS level | `levels.rms_dbfs` | dBFS | 20·log10(RMS). A full-scale sine wave reads −3.01 dBFS on this scale. |
| Minimum sample | `levels.min` | FS | Most negative sample value. |
| Maximum sample | `levels.max` | FS | Most positive sample value. |
| Peak-to-peak | `levels.peak_to_peak` | FS | Maximum minus minimum sample value. |
| Mean (DC offset) | `levels.mean` | FS | Average of the signed samples. Should be close to zero; a large value means a DC offset in the recording chain. |
| Mean absolute amplitude | `levels.mean_abs` | FS | Average of the absolute sample values. |
| Crest factor | `levels.crest_factor` | ratio | Peak divided by RMS. A sine wave is 1.41; speech and percussive sounds are much higher. |
| Crest factor (dB) | `levels.crest_factor_db` | dB | Crest factor in decibels: peak level minus RMS level. |
| Dynamic range | `levels.dynamic_range_db` | dB | Difference between loud and quiet passages: 95th minus 10th percentile of the 10 ms RMS envelope. |
| Clipped samples | `levels.clipped_samples` | count | Samples at or above 99.99% of full scale in any channel. |
| Clipping events | `levels.clipped_runs` | count | Runs of 3 or more consecutive full-scale samples, a sign that the recording was overloaded. |

## Loudness

| Variable | Key | Unit | Definition |
|---|---|---|---|
| Integrated loudness | `loudness.integrated_lufs` | LUFS | Perceived loudness of the whole recording in LUFS (ITU-R BS.1770 / EBU R 128): K-weighted, with absolute (−70 LUFS) and relative (−10 LU) gates. |
| Momentary loudness (max) | `loudness.momentary_max_lufs` | LUFS | Highest loudness over any 400 ms window. |
| Short-term loudness (max) | `loudness.short_term_max_lufs` | LUFS | Highest loudness over any 3 s window. |
| Loudness range (LRA) | `loudness.loudness_range_lu` | LU | Spread of short-term loudness (10th to 95th percentile after gating), EBU Tech 3342. Meant for recordings of a minute or more. |

## Weighted levels and exposure

| Variable | Key | Unit | Definition |
|---|---|---|---|
| Leq (digital) | `weighted.leq_dbfs` | dBFS | Equivalent continuous level of the digital signal, unweighted. |
| LAeq (digital) | `weighted.laeq_dbfs` | dBFS(A) | A-weighted equivalent level of the digital signal. A-weighting follows the ear's lower sensitivity to low and very high frequencies at moderate levels (IEC 61672-1). |
| LCeq (digital) | `weighted.lceq_dbfs` | dBFS(C) | C-weighted equivalent level of the digital signal (flatter than A, used for loud and low-frequency sound). |
| Leq | `weighted.leq_db_spl` | dB SPL | Equivalent continuous sound pressure level. Needs calibration. |
| LAeq | `weighted.laeq_db` | dB(A) | A-weighted equivalent sound pressure level. Needs calibration. |
| LCeq | `weighted.lceq_db` | dB(C) | C-weighted equivalent sound pressure level. Needs calibration. |
| Sound exposure level | `weighted.lae_db` | dB(A) | LAeq plus 10·log10(duration in seconds): the level that 1 second would need to hold the same energy. Needs calibration. |
| Sound exposure | `weighted.exposure_pa2h` | Pa²h | A-weighted sound exposure in pascal-squared hours. Needs calibration. |
| Noise dose (NIOSH) | `weighted.niosh_dose_pct` | % | Share of the NIOSH recommended daily limit: 85 dB(A) for 8 hours with a 3 dB exchange rate. Needs calibration; a phone is not a dosimeter. |

## Spectrum

| Variable | Key | Unit | Definition |
|---|---|---|---|
| Dominant frequency | `spectral.dominant_hz` | Hz | Frequency with the most power in the averaged spectrum (Welch PSD), refined by parabolic interpolation. |
| Dominant level | `spectral.dominant_db` | dB/Hz | Power spectral density at the dominant frequency. |
| Spectral centroid | `spectral.centroid_hz` | Hz | Power-weighted mean frequency of the spectrum; higher values sound brighter. |
| Spectral bandwidth | `spectral.bandwidth_hz` | Hz | Spread of the spectrum around the centroid (power-weighted standard deviation). |
| Spectral entropy | `spectral.entropy_bits` | bits | Shannon entropy of the normalised spectrum in bits. Low for tones, high for noise. |
| Spectral entropy (0-1) | `spectral.entropy_norm` | 0-1 | Spectral entropy divided by its maximum for this FFT size, so recordings with different settings can be compared. |
| Spectral flatness | `spectral.flatness` | 0-1 | Geometric divided by arithmetic mean of the spectrum (Wiener entropy). Near 0 for tones, near 1 for white noise. |
| Roll-off (85%) | `spectral.rolloff85_hz` | Hz | Frequency below which 85% of the spectral power lies. |
| Roll-off (95%) | `spectral.rolloff95_hz` | Hz | Frequency below which 95% of the spectral power lies. |
| Spectral slope | `spectral.slope_db_oct` | dB/oct | Least-squares slope of the spectrum level against log frequency, in dB per octave. Pink noise is −3, white noise 0. |
| Spectral flux | `spectral.flux_mean` | 0-1.41 | Average frame-to-frame change of the normalised magnitude spectrum; high for changing sounds. |
| Centroid variation | `spectral.centroid_sd_hz` | Hz | Standard deviation of the spectral centroid across FFT frames. |
| Entropy variation | `spectral.entropy_sd` | 0-1 | Standard deviation of the normalised spectral entropy across frames. |
| Flatness (frame mean) | `spectral.flatness_frame_mean` | 0-1 | Mean of the spectral flatness of each frame. |

## Pitch and harmonics

| Variable | Key | Unit | Definition |
|---|---|---|---|
| Periodic fraction | `pitch.voiced_fraction` | 0-1 | Share of 10 ms frames where a repeating period was found (YIN method). |
| Fundamental frequency | `pitch.f0_median_hz` | Hz | Median pitch over periodic frames (YIN, de Cheveigné and Kawahara 2002). Not reported for sounds without a stable pitch. |
| Pitch variation | `pitch.pitch_sd_cents` | cents | Standard deviation of pitch in cents (100 cents = one semitone). |
| Pitch range | `pitch.pitch_range_st` | semitones | Range between the 5th and 95th percentile of pitch, in semitones. |
| Harmonics-to-noise ratio | `pitch.hnr_db` | dB | Periodic energy relative to noise, from the normalised autocorrelation at the pitch period. Higher is cleaner. |
| Harmonics found | `pitch.harmonic_count` | count | Number of harmonics (of the first 10) standing at least 10 dB above the surrounding spectrum. |
| Odd/even harmonic ratio | `pitch.odd_even_ratio_db` | dB | Energy of odd harmonics relative to even harmonics. Clarinet-like tones are high. |

## Time and rhythm

| Variable | Key | Unit | Definition |
|---|---|---|---|
| Zero-crossing rate | `temporal.zcr_per_s` | 1/s | How often the waveform changes sign per second; rises with noisiness and brightness. |
| Amplitude variability | `temporal.envelope_cv` | ratio | Coefficient of variation of the 10 ms RMS envelope. |
| Level variability | `temporal.envelope_sd_db` | dB | Standard deviation of the 10 ms envelope in dB. |
| Silence fraction | `temporal.silence_fraction` | 0-1 | Share of time below the silence threshold, counted in runs of at least 100 ms. |
| Silent segments | `temporal.silent_segments` | count | Number of silent runs of at least 100 ms. |
| Mean silence length | `temporal.silence_mean_s` | s | Average duration of the silent runs. |
| Longest silence | `temporal.silence_max_s` | s | Longest silent run. |
| Onsets | `temporal.onset_count` | count | Number of detected note or event starts (spectral-flux peaks). |
| Onset rate | `temporal.onset_rate_per_s` | 1/s | Onsets per second. |
| Transients | `temporal.transient_count` | count | Onsets with a sharp attack: the level rises at least 10 dB within 20 ms. |
| Tempo | `temporal.tempo_bpm` | BPM | Beats per minute from the autocorrelation of onset strength (40-240 BPM). Marked unreliable when there is no clear beat. |
| Tempo confidence | `temporal.tempo_confidence` | 0-1 | Height of the onset-strength autocorrelation at the tempo lag (0-1). |
| Inter-onset variability | `temporal.ioi_cv` | ratio | Coefficient of variation of the intervals between onsets; lower means more regular timing. |
| Rhythm regularity | `temporal.rhythm_regularity` | 0-1 | 1 / (1 + inter-onset variability). 1 for a metronome. |
| Periodicity | `temporal.periodicity_s` | s | Strongest repetition period of the amplitude envelope between 0.25 and 4 s. |
| Periodicity strength | `temporal.periodicity_strength` | -1..1 | Envelope autocorrelation at that period (−1 to 1). |
| Modulation frequency | `temporal.modulation_hz` | Hz | Strongest rate of loudness fluctuation between 0.5 and 20 Hz (speech syllables are near 4 Hz). |
| Modulation depth | `temporal.modulation_depth` | ratio | Standard deviation of the envelope divided by its mean. |

## Stereo

| Variable | Key | Unit | Definition |
|---|---|---|---|
| Inter-channel correlation | `stereo.correlation` | -1..1 | Pearson correlation of left and right samples: 1 = identical, 0 = unrelated or 90° apart, −1 = opposite. |
| Balance | `stereo.balance_db` | dB | Left level minus right level in dB; positive means louder on the left. |
| Left RMS level | `stereo.left_rms_dbfs` | dBFS | RMS level of the left channel. |
| Right RMS level | `stereo.right_rms_dbfs` | dBFS | RMS level of the right channel. |
| Left peak | `stereo.left_peak_dbfs` | dBFS | Peak level of the left channel. |
| Right peak | `stereo.right_peak_dbfs` | dBFS | Peak level of the right channel. |
| Left loudness | `stereo.left_lufs` | LUFS | Integrated loudness of the left channel measured on its own. |
| Right loudness | `stereo.right_lufs` | LUFS | Integrated loudness of the right channel measured on its own. |
| Side/mid ratio | `stereo.side_mid_ratio_db` | dB | Energy of the difference signal (L−R)/2 relative to the sum (L+R)/2: a measure of stereo width. |
| Coherence | `stereo.coherence` | 0-1 | Power-weighted magnitude-squared coherence between channels (0-1). |
| Phase difference | `stereo.phase_at_peak_deg` | deg | Phase of left relative to right at the strongest shared frequency. |
| Phase frequency | `stereo.phase_peak_hz` | Hz | Frequency at which the phase difference was read. |
| Time offset | `stereo.lag_ms` | ms | Delay between the channels from the cross-correlation peak (within ±5 ms); positive means the left channel arrives later. |

## Frequency bands

| Variable | Key | Unit | Definition |
|---|---|---|---|
| Low/high energy ratio | `bands.low_high_db` | — | Energy at 20-250 Hz relative to 2-20 kHz. |
| Low/mid energy ratio | `bands.low_mid_db` | — | Energy at 20-250 Hz relative to 250-2000 Hz. |
| Mid/high energy ratio | `bands.mid_high_db` | — | Energy at 250-2000 Hz relative to 2-20 kHz. |

## Frequency bands

Band power is the integral of the averaged power spectrum (Welch) over the band, with partial bins weighted by their overlap. Bands above the Nyquist frequency of a recording are reported as not available.

- Presets: sub-bass 20–60 Hz, bass 60–250 Hz, low midrange 250–500 Hz, midrange 500–2000 Hz, upper midrange 2000–4000 Hz, presence 4000–6000 Hz, brilliance 6000–20000 Hz. Each has its level in dBFS and its share of the total power in percent.
- Octave bands (31.5 Hz to 16 kHz) and one-third-octave bands (25 Hz to 20 kHz), base-10 centre frequencies as in IEC 61260-1, band edges at fc·10^(±0.05) for thirds and fc·10^(±0.15) for octaves.
- Custom bands: any number of low/high pairs set in the analysis settings.
- Ratios: low-to-high (20–250 Hz over 2–20 kHz), low-to-mid and mid-to-high power ratios in dB.
