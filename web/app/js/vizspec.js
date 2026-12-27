// Turns an analysis result into chart specifications (see charts.js).
import { b64ToBytes } from './charts.js';
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

export const CHARTS = [
  ['spectrogram', 'Spectrogram'],
  ['waveform', 'Waveform'],
  ['spectrum', 'FFT spectrum'],
  ['psd', 'Power spectral density'],
  ['bands', 'Band energy'],
  ['octaves', 'Octave and third-octave bands'],
  ['envelope', 'Amplitude envelope'],
  ['acf', 'Autocorrelation'],
  ['pitch', 'Pitch over time'],
  ['loudness', 'Loudness over time'],
  ['stereo', 'Stereo channel comparison'],
  ['harmonics', 'Harmonic distribution'],
  ['features', 'Spectral features over time'],
];
export const FEATURE_SERIES = [
  ['centroid_hz', 'Spectral centroid', 'Hz'], ['bandwidth_hz', 'Spectral bandwidth', 'Hz'], ['rolloff85_hz', 'Roll-off 85%', 'Hz'],
  ['flatness', 'Spectral flatness', ''], ['entropy_norm', 'Spectral entropy (0-1)', ''], ['flux', 'Spectral flux', ''],
  ['frame_rms_dbfs', 'Frame RMS level', 'dBFS'], ['frame_laeq_dbfs', 'Frame A-weighted level', 'dBFS(A)'], ['onset_strength', 'Onset strength', ''],
];
const arr = (v) => v.map((x) => (x === null ? NaN : x));
function rangeOf(vals, pad = 0.05) {
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!Number.isFinite(lo)) return [0, 1];
  if (hi === lo) { lo -= 1; hi += 1; }
  const p = (hi - lo) * pad;
  return [lo - p, hi + p];
}
export function timeSpan(res) { return [res.segment.start_s, res.segment.end_s]; }

export function buildSpec(kind, res, opt = {}) {
  const V = res.viz, t0 = res.segment.start_s, [ta, tb] = timeSpan(res), fs = res.source.sample_rate, ny = fs / 2;
  const fLo = Math.max(20, opt.fmin || 20), fHi = Math.min(ny, opt.fmax || ny);
  const logF = opt.logFreq !== false;
  switch (kind) {
    case 'waveform': {
      const w = V.waveform, series = [];
      const names = w.ch.length > 1 ? ['Left', 'Right'] : [null];
      w.ch.forEach((c, i) => series.push({ kind: 'minmax', t0: t0 + w.dt / 2, dt: w.dt, y: arr(c.min), ymax: arr(c.max), color: i ? css('--chart-2') : css('--chart-1'), name: names[i] }));
      return { x: { label: 'Time', unit: 's', min: ta, max: tb }, y: { label: 'Amplitude', unit: 'FS', min: -1.05, max: 1.05 }, series, legend: w.ch.length > 1, time: true };
    }
    case 'spectrogram': {
      const s = V.spectrogram;
      const data = b64ToBytes(s.b64);
      let mx = 0; for (let i = 0; i < data.length; i++) if (data[i] > mx) mx = data[i];
      const hi = s.db_min + mx * s.db_step, lo = hi - (opt.range || 90);
      return {
        x: { label: 'Time', unit: 's', min: ta, max: tb }, y: { label: 'Frequency', unit: 'Hz', min: logF ? fLo : 0, max: fHi, log: logF },
        image: { cols: s.cols, rows: s.rows, data, x0: t0 + s.t0, dx: s.dt, y0: 0, dy: s.df, dbMin: s.db_min, dbStep: s.db_step, lo, hi },
        colorbar: { min: Math.round(lo) + ' dB', max: Math.round(hi) + ' dB' }, time: true, valueUnit: 'dB',
      };
    }
    case 'spectrum': case 'psd': {
      const P = kind === 'psd' ? V.psd : V.spectrum, y = arr(P.db);
      const ys = y.filter((v, i) => i * P.df >= fLo && i * P.df <= fHi && v > -290);
      const [a, b] = rangeOf(ys);
      return {
        x: { label: 'Frequency', unit: 'Hz', min: logF ? fLo : 0, max: fHi, log: logF },
        y: { label: kind === 'psd' ? 'Power spectral density' : 'Magnitude', unit: kind === 'psd' ? 'dB/Hz' : 'dB', min: Math.max(a, b - 140), max: b + 3 },
        series: [{ t0: 0, dt: P.df, y: y.map((v) => (v < -290 ? NaN : v)), color: css('--chart-1') }], valueUnit: kind === 'psd' ? 'dB/Hz' : 'dB',
      };
    }
    case 'bands': {
      const B = res.bands.preset, vals = B.map((b) => b.share_pct);
      return {
        categories: B.map((b) => b.name.replace('midrange', 'mid').replace('Upper mid', 'Up. mid')), x: { label: 'Band', min: 0, max: B.length }, y: { label: 'Share of energy', unit: '%', min: 0, max: Math.max(5, ...vals.filter(Number.isFinite)) * 1.1, base: 0 },
        series: [{ kind: 'bar', y: vals, colors: B.map((b) => (b.s === 'ok' ? css('--chart-1') : css('--muted'))) }], zoom: false,
        table: B.map((b) => [b.name, `${b.lo}-${b.hi} Hz`, b.dbfs, b.share_pct, b.s]),
      };
    }
    case 'octaves': {
      const B = (opt.third ? res.bands.third_octave : res.bands.octave).filter((b) => b.s !== 'na');
      const vals = B.map((b) => b.dbfs);
      const [a, b] = rangeOf(vals.filter((v) => v > -200));
      return {
        categories: B.map((b) => b.name.replace(' Hz', '')), x: { label: opt.third ? 'Third-octave band centre' : 'Octave band centre', unit: 'Hz', min: 0, max: B.length },
        y: { label: 'Band level', unit: 'dBFS', min: Math.min(a, b - 60), max: b + 3, base: -300 },
        series: [{ kind: 'bar', y: vals, colors: B.map((x) => (x.s === 'ok' ? css('--chart-1') : css('--muted'))) }], zoom: false,
      };
    }
    case 'envelope': {
      const e = V.series.envelope_dbfs, y = arr(e.v);
      const [a, b] = rangeOf(y.filter((v) => v > -150));
      return { x: { label: 'Time', unit: 's', min: ta, max: tb }, y: { label: 'RMS level (10 ms)', unit: 'dBFS', min: Math.max(a, b - 100), max: b + 2 }, series: [{ t0: t0 + e.t0, dt: e.dt, y, color: css('--chart-1') }], time: true, valueUnit: 'dBFS' };
    }
    case 'acf': {
      if (opt.short) {
        const a = V.acf_wave, n = a.v.length;
        return { x: { label: 'Lag', unit: 'ms', min: 0, max: n * a.dt * 1000 }, y: { label: 'Waveform autocorrelation', unit: '', min: -1.05, max: 1.05 }, series: [{ t0: 0, dt: a.dt * 1000, y: arr(a.v), color: css('--chart-1') }] };
      }
      const a = V.acf_envelope, n = a.v.length;
      if (n < 3) return { x: { label: 'Lag', unit: 's', min: 0, max: 1 }, y: { label: '', min: 0, max: 1 }, empty: 'Recording too short for envelope autocorrelation' };
      return { x: { label: 'Lag', unit: 's', min: 0, max: n * a.dt }, y: { label: 'Envelope autocorrelation', unit: '', min: -1.05, max: 1.05 }, series: [{ t0: 0, dt: a.dt, y: arr(a.v), color: css('--chart-1') }] };
    }
    case 'pitch': {
      const p = V.series.pitch_hz, y = arr(p.v);
      const valid = y.filter(Number.isFinite);
      if (!valid.length) return { x: { label: 'Time', unit: 's', min: ta, max: tb }, y: { label: 'Pitch', unit: 'Hz', min: 50, max: 1000 }, empty: 'No stable pitch found in this sound', time: true };
      const [a, b] = rangeOf(valid, 0.15);
      return { x: { label: 'Time', unit: 's', min: ta, max: tb }, y: { label: 'Pitch (YIN)', unit: 'Hz', min: Math.max(20, a), max: b, log: b / Math.max(20, a) > 4 }, series: [{ t0: t0 + p.t0, dt: p.dt, y, color: css('--chart-1'), kind: valid.length < y.length * 0.7 ? 'points' : undefined, r: 2.2 }], time: true, valueUnit: 'Hz' };
    }
    case 'loudness': {
      const m = V.series.momentary_lufs, s = V.series.short_term_lufs;
      const all = [...arr(m.v), ...arr(s.v)].filter((v) => v > -100);
      if (!all.length) return { x: { label: 'Time', unit: 's', min: ta, max: tb }, y: { label: 'Loudness', unit: 'LUFS', min: -60, max: 0 }, empty: 'Needs at least 400 ms of sound above -70 LUFS', time: true };
      const [a, b] = rangeOf(all);
      return {
        x: { label: 'Time', unit: 's', min: ta, max: tb }, y: { label: 'Loudness', unit: 'LUFS', min: Math.max(a, b - 60), max: b + 2 }, legend: true, time: true, valueUnit: 'LUFS',
        series: [{ t0: t0 + m.t0, dt: m.dt, y: arr(m.v).map((v) => (v < -100 ? NaN : v)), color: css('--chart-1'), name: 'Momentary (400 ms)' }, { t0: t0 + s.t0, dt: s.dt, y: arr(s.v).map((v) => (v < -100 ? NaN : v)), color: css('--chart-2'), name: 'Short-term (3 s)', width: 3 }],
      };
    }
    case 'stereo': {
      if (!V.psd_left) return { x: { label: 'Frequency', unit: 'Hz', min: fLo, max: fHi, log: true }, y: { label: '', min: 0, max: 1 }, empty: 'This recording has one channel' };
      if (opt.overTime) {
        const c = V.stereo_correlation;
        return { x: { label: 'Time', unit: 's', min: ta, max: tb }, y: { label: 'Inter-channel correlation (100 ms)', unit: '', min: -1.05, max: 1.05 }, series: [{ t0: t0 + c.t0, dt: c.dt, y: arr(c.v), color: css('--chart-3') }], time: true };
      }
      const L = arr(V.psd_left.db), R = arr(V.psd_right.db), df = V.psd_left.df;
      const [a, b] = rangeOf([...L, ...R].filter((v, i) => v > -290));
      return {
        x: { label: 'Frequency', unit: 'Hz', min: logF ? fLo : 0, max: fHi, log: logF }, y: { label: 'Power spectral density', unit: 'dB/Hz', min: Math.max(a, b - 140), max: b + 3 }, legend: true,
        series: [{ t0: 0, dt: df, y: L.map((v) => (v < -290 ? NaN : v)), color: css('--chart-1'), name: 'Left' }, { t0: 0, dt: df, y: R.map((v) => (v < -290 ? NaN : v)), color: css('--chart-2'), name: 'Right' }],
      };
    }
    case 'harmonics': {
      const H = res.harmonics || [];
      if (!H.length) return { categories: ['—'], x: { label: 'Harmonic', min: 0, max: 1 }, y: { label: '', min: 0, max: 1 }, empty: 'No stable pitch, so no harmonic series', zoom: false };
      const vals = H.map((x) => x.rel_db);
      const lo = Math.min(-60, ...vals.filter(Number.isFinite));
      return {
        categories: H.map((x) => x.k), x: { label: 'Harmonic number', min: 0, max: H.length }, y: { label: 'Level relative to the fundamental', unit: 'dB', min: lo - 3, max: Math.max(3, ...vals) + 3, base: lo - 3 },
        series: [{ kind: 'bar', y: vals, colors: H.map((x) => (x.present ? css('--chart-1') : css('--muted'))) }], zoom: false,
      };
    }
    case 'features': {
      const key = opt.feature || 'centroid_hz', meta = FEATURE_SERIES.find((f) => f[0] === key), s = V.series[key], y = arr(s.v);
      const [a, b] = rangeOf(y);
      return { x: { label: 'Time', unit: 's', min: ta, max: tb }, y: { label: meta[1], unit: meta[2], min: a, max: b }, series: [{ t0: t0 + s.t0, dt: s.dt, y, color: css('--chart-1') }], time: true, valueUnit: meta[2] };
    }
  }
  return { x: { label: '', min: 0, max: 1 }, y: { label: '', min: 0, max: 1 }, empty: 'Unknown chart' };
}
