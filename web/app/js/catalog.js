// Catalogue of every measured variable: label, group and a plain explanation.
// The same list drives the result cards, the research dataset columns, the
// exports and the HTML report. Full definitions: docs/FEATURES.md.
export const GROUPS = [
  ['levels', 'Levels'],
  ['loudness', 'Loudness'],
  ['weighted', 'Weighted levels and exposure'],
  ['spectral', 'Spectrum'],
  ['pitch', 'Pitch and harmonics'],
  ['temporal', 'Time and rhythm'],
  ['stereo', 'Stereo'],
  ['bands', 'Frequency bands'],
];

export const F = {
  'levels.peak': ['Peak amplitude', 'Largest absolute sample value, as a fraction of full scale (1.0 = the largest value the file can hold).'],
  'levels.peak_dbfs': ['Peak level', 'Peak amplitude in decibels relative to full scale: 20·log10(peak). 0 dBFS is the digital maximum.'],
  'levels.true_peak_dbtp': ['True peak', 'Estimated peak of the continuous waveform between samples, found by 4× oversampling (ITU-R BS.1770 method). Can be above the sample peak.'],
  'levels.rms': ['RMS amplitude', 'Root mean square of the samples, a measure of average signal power, as a fraction of full scale.'],
  'levels.rms_dbfs': ['RMS level', '20·log10(RMS). A full-scale sine wave reads −3.01 dBFS on this scale.'],
  'levels.min': ['Minimum sample', 'Most negative sample value.'],
  'levels.max': ['Maximum sample', 'Most positive sample value.'],
  'levels.peak_to_peak': ['Peak-to-peak', 'Maximum minus minimum sample value.'],
  'levels.mean': ['Mean (DC offset)', 'Average of the signed samples. Should be close to zero; a large value means a DC offset in the recording chain.'],
  'levels.mean_abs': ['Mean absolute amplitude', 'Average of the absolute sample values.'],
  'levels.crest_factor': ['Crest factor', 'Peak divided by RMS. A sine wave is 1.41; speech and percussive sounds are much higher.'],
  'levels.crest_factor_db': ['Crest factor (dB)', 'Crest factor in decibels: peak level minus RMS level.'],
  'levels.dynamic_range_db': ['Dynamic range', 'Difference between loud and quiet passages: 95th minus 10th percentile of the 10 ms RMS envelope.'],
  'levels.clipped_samples': ['Clipped samples', 'Samples at or above 99.99% of full scale in any channel.'],
  'levels.clipped_runs': ['Clipping events', 'Runs of 3 or more consecutive full-scale samples, a sign that the recording was overloaded.'],
  'loudness.integrated_lufs': ['Integrated loudness', 'Perceived loudness of the whole recording in LUFS (ITU-R BS.1770 / EBU R 128): K-weighted, with absolute (−70 LUFS) and relative (−10 LU) gates.'],
  'loudness.momentary_max_lufs': ['Momentary loudness (max)', 'Highest loudness over any 400 ms window.'],
  'loudness.short_term_max_lufs': ['Short-term loudness (max)', 'Highest loudness over any 3 s window.'],
  'loudness.loudness_range_lu': ['Loudness range (LRA)', 'Spread of short-term loudness (10th to 95th percentile after gating), EBU Tech 3342. Meant for recordings of a minute or more.'],
  'weighted.leq_dbfs': ['Leq (digital)', 'Equivalent continuous level of the digital signal, unweighted.'],
  'weighted.laeq_dbfs': ['LAeq (digital)', 'A-weighted equivalent level of the digital signal. A-weighting follows the ear\'s lower sensitivity to low and very high frequencies at moderate levels (IEC 61672-1).'],
  'weighted.lceq_dbfs': ['LCeq (digital)', 'C-weighted equivalent level of the digital signal (flatter than A, used for loud and low-frequency sound).'],
  'weighted.leq_db_spl': ['Leq', 'Equivalent continuous sound pressure level. Needs calibration.'],
  'weighted.laeq_db': ['LAeq', 'A-weighted equivalent sound pressure level. Needs calibration.'],
  'weighted.lceq_db': ['LCeq', 'C-weighted equivalent sound pressure level. Needs calibration.'],
  'weighted.lae_db': ['Sound exposure level', 'LAeq plus 10·log10(duration in seconds): the level that 1 second would need to hold the same energy. Needs calibration.'],
  'weighted.exposure_pa2h': ['Sound exposure', 'A-weighted sound exposure in pascal-squared hours. Needs calibration.'],
  'weighted.niosh_dose_pct': ['Noise dose (NIOSH)', 'Share of the NIOSH recommended daily limit: 85 dB(A) for 8 hours with a 3 dB exchange rate. Needs calibration; a phone is not a dosimeter.'],
  'spectral.dominant_hz': ['Dominant frequency', 'Frequency with the most power in the averaged spectrum (Welch PSD), refined by parabolic interpolation.'],
  'spectral.dominant_db': ['Dominant level', 'Power spectral density at the dominant frequency.'],
  'spectral.centroid_hz': ['Spectral centroid', 'Power-weighted mean frequency of the spectrum; higher values sound brighter.'],
  'spectral.bandwidth_hz': ['Spectral bandwidth', 'Spread of the spectrum around the centroid (power-weighted standard deviation).'],
  'spectral.entropy_bits': ['Spectral entropy', 'Shannon entropy of the normalised spectrum in bits. Low for tones, high for noise.'],
  'spectral.entropy_norm': ['Spectral entropy (0-1)', 'Spectral entropy divided by its maximum for this FFT size, so recordings with different settings can be compared.'],
  'spectral.flatness': ['Spectral flatness', 'Geometric divided by arithmetic mean of the spectrum (Wiener entropy). Near 0 for tones, near 1 for white noise.'],
  'spectral.rolloff85_hz': ['Roll-off (85%)', 'Frequency below which 85% of the spectral power lies.'],
  'spectral.rolloff95_hz': ['Roll-off (95%)', 'Frequency below which 95% of the spectral power lies.'],
  'spectral.slope_db_oct': ['Spectral slope', 'Least-squares slope of the spectrum level against log frequency, in dB per octave. Pink noise is −3, white noise 0.'],
  'spectral.flux_mean': ['Spectral flux', 'Average frame-to-frame change of the normalised magnitude spectrum; high for changing sounds.'],
  'spectral.centroid_sd_hz': ['Centroid variation', 'Standard deviation of the spectral centroid across FFT frames.'],
  'spectral.entropy_sd': ['Entropy variation', 'Standard deviation of the normalised spectral entropy across frames.'],
  'spectral.flatness_frame_mean': ['Flatness (frame mean)', 'Mean of the spectral flatness of each frame.'],
  'pitch.voiced_fraction': ['Periodic fraction', 'Share of 10 ms frames where a repeating period was found (YIN method).'],
  'pitch.f0_median_hz': ['Fundamental frequency', 'Median pitch over periodic frames (YIN, de Cheveigné and Kawahara 2002). Not reported for sounds without a stable pitch.'],
  'pitch.pitch_sd_cents': ['Pitch variation', 'Standard deviation of pitch in cents (100 cents = one semitone).'],
  'pitch.pitch_range_st': ['Pitch range', 'Range between the 5th and 95th percentile of pitch, in semitones.'],
  'pitch.hnr_db': ['Harmonics-to-noise ratio', 'Periodic energy relative to noise, from the normalised autocorrelation at the pitch period. Higher is cleaner.'],
  'pitch.harmonic_count': ['Harmonics found', 'Number of harmonics (of the first 10) standing at least 10 dB above the surrounding spectrum.'],
  'pitch.odd_even_ratio_db': ['Odd/even harmonic ratio', 'Energy of odd harmonics relative to even harmonics. Clarinet-like tones are high.'],
  'temporal.zcr_per_s': ['Zero-crossing rate', 'How often the waveform changes sign per second; rises with noisiness and brightness.'],
  'temporal.envelope_cv': ['Amplitude variability', 'Coefficient of variation of the 10 ms RMS envelope.'],
  'temporal.envelope_sd_db': ['Level variability', 'Standard deviation of the 10 ms envelope in dB.'],
  'temporal.silence_fraction': ['Silence fraction', 'Share of time below the silence threshold, counted in runs of at least 100 ms.'],
  'temporal.silent_segments': ['Silent segments', 'Number of silent runs of at least 100 ms.'],
  'temporal.silence_mean_s': ['Mean silence length', 'Average duration of the silent runs.'],
  'temporal.silence_max_s': ['Longest silence', 'Longest silent run.'],
  'temporal.onset_count': ['Onsets', 'Number of detected note or event starts (spectral-flux peaks).'],
  'temporal.onset_rate_per_s': ['Onset rate', 'Onsets per second.'],
  'temporal.transient_count': ['Transients', 'Onsets with a sharp attack: the level rises at least 10 dB within 20 ms.'],
  'temporal.tempo_bpm': ['Tempo', 'Beats per minute from the autocorrelation of onset strength (40-240 BPM). Marked unreliable when there is no clear beat.'],
  'temporal.tempo_confidence': ['Tempo confidence', 'Height of the onset-strength autocorrelation at the tempo lag (0-1).'],
  'temporal.ioi_cv': ['Inter-onset variability', 'Coefficient of variation of the intervals between onsets; lower means more regular timing.'],
  'temporal.rhythm_regularity': ['Rhythm regularity', '1 / (1 + inter-onset variability). 1 for a metronome.'],
  'temporal.periodicity_s': ['Periodicity', 'Strongest repetition period of the amplitude envelope between 0.25 and 4 s.'],
  'temporal.periodicity_strength': ['Periodicity strength', 'Envelope autocorrelation at that period (−1 to 1).'],
  'temporal.modulation_hz': ['Modulation frequency', 'Strongest rate of loudness fluctuation between 0.5 and 20 Hz (speech syllables are near 4 Hz).'],
  'temporal.modulation_depth': ['Modulation depth', 'Standard deviation of the envelope divided by its mean.'],
  'stereo.correlation': ['Inter-channel correlation', 'Pearson correlation of left and right samples: 1 = identical, 0 = unrelated or 90° apart, −1 = opposite.'],
  'stereo.balance_db': ['Balance', 'Left level minus right level in dB; positive means louder on the left.'],
  'stereo.left_rms_dbfs': ['Left RMS level', 'RMS level of the left channel.'],
  'stereo.right_rms_dbfs': ['Right RMS level', 'RMS level of the right channel.'],
  'stereo.left_peak_dbfs': ['Left peak', 'Peak level of the left channel.'],
  'stereo.right_peak_dbfs': ['Right peak', 'Peak level of the right channel.'],
  'stereo.left_lufs': ['Left loudness', 'Integrated loudness of the left channel measured on its own.'],
  'stereo.right_lufs': ['Right loudness', 'Integrated loudness of the right channel measured on its own.'],
  'stereo.side_mid_ratio_db': ['Side/mid ratio', 'Energy of the difference signal (L−R)/2 relative to the sum (L+R)/2: a measure of stereo width.'],
  'stereo.coherence': ['Coherence', 'Power-weighted magnitude-squared coherence between channels (0-1).'],
  'stereo.phase_at_peak_deg': ['Phase difference', 'Phase of left relative to right at the strongest shared frequency.'],
  'stereo.phase_peak_hz': ['Phase frequency', 'Frequency at which the phase difference was read.'],
  'stereo.lag_ms': ['Time offset', 'Delay between the channels from the cross-correlation peak (within ±5 ms); positive means the left channel arrives later.'],
  'bands.low_high_db': ['Low/high energy ratio', 'Energy at 20-250 Hz relative to 2-20 kHz.'],
  'bands.low_mid_db': ['Low/mid energy ratio', 'Energy at 20-250 Hz relative to 250-2000 Hz.'],
  'bands.mid_high_db': ['Mid/high energy ratio', 'Energy at 250-2000 Hz relative to 2-20 kHz.'],
};

// Features shown first in File Analysis (the rest are behind "Show all").
export const KEY_FEATURES = {
  levels: ['rms_dbfs', 'peak_dbfs', 'true_peak_dbtp', 'crest_factor_db', 'dynamic_range_db', 'clipped_runs'],
  loudness: ['integrated_lufs', 'short_term_max_lufs', 'momentary_max_lufs', 'loudness_range_lu'],
  weighted: ['laeq_dbfs', 'lceq_dbfs', 'leq_db_spl', 'laeq_db', 'lae_db', 'niosh_dose_pct'],
  spectral: ['dominant_hz', 'centroid_hz', 'bandwidth_hz', 'entropy_norm', 'flatness', 'rolloff85_hz', 'slope_db_oct', 'flux_mean'],
  pitch: ['f0_median_hz', 'voiced_fraction', 'pitch_sd_cents', 'hnr_db', 'harmonic_count'],
  temporal: ['onset_rate_per_s', 'tempo_bpm', 'rhythm_regularity', 'modulation_hz', 'silence_fraction', 'zcr_per_s', 'envelope_cv'],
  stereo: ['correlation', 'balance_db', 'lag_ms', 'phase_at_peak_deg', 'side_mid_ratio_db', 'left_lufs', 'right_lufs'],
};

export function label(key) { return (F[key] || [key])[0]; }
export function explain(key) { return (F[key] || [, ''])[1]; }

// Flatten an analysis result into {key: value} for the research dataset.
export function flatten(res) {
  const out = {};
  if (!res || !res.features) return out;
  for (const [g, obj] of Object.entries(res.features)) for (const [k, v] of Object.entries(obj)) out[`${g}.${k}`] = v.v ?? null;
  if (res.bands) {
    for (const [k, v] of Object.entries(res.bands.ratios || {})) out[`bands.${k}`] = v.v ?? null;
    for (const b of res.bands.preset || []) out[`bands.${b.name.toLowerCase().replace(/[^a-z]+/g, '_')}_pct`] = b.share_pct ?? null;
  }
  return out;
}
export function units(res) {
  const out = {};
  if (!res || !res.features) return out;
  for (const [g, obj] of Object.entries(res.features)) for (const [k, v] of Object.entries(obj)) out[`${g}.${k}`] = v.u || '';
  for (const k of Object.keys(res.bands?.ratios || {})) out[`bands.${k}`] = 'dB';
  for (const b of res.bands?.preset || []) out[`bands.${b.name.toLowerCase().replace(/[^a-z]+/g, '_')}_pct`] = '%';
  return out;
}
export function bandLabel(key) {
  const m = key.match(/^bands\.(.+)_pct$/);
  if (!m) return label(key);
  return m[1].replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) + ' band share';
}
export function anyLabel(key) { return F[key] ? F[key][0] : bandLabel(key); }

export function fmt(v, u) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  let s;
  if (u === 'count') s = String(Math.round(v));
  else if (a === 0) s = '0';
  else if (a >= 10000) s = v.toFixed(0);
  else if (a >= 100) s = v.toFixed(1);
  else if (a >= 1) s = v.toFixed(2);
  else if (a >= 0.001) s = v.toFixed(4);
  else s = v.toExponential(2);
  return s.replace('-', '−');
}
