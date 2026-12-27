// Live Sound: real-time level, spectrum, spectrogram and recording.
import { S, setSettings } from '../app.js';
import { ICON } from '../icons.js';
import { h, toast, saveFile, stamp, fmtTime } from '../util.js';
import { Chart, heatColor, b64ToBytes } from '../charts.js';
import { Mic } from '../mic.js';
import { openBytes } from '../audio.js';
import { openItem } from './files.js';

const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
let el = {}, mic = null, chart, last = null, history = [], view = 'spectrogram', sg = null, recording = false, started = 0;

export function init(root) {
  const stat = (k, lab) => { const v = h('div', { class: 'v' }, '—'); el[k] = v; return h('div', { class: 'stat' }, h('span', { class: 'label' }, lab), v); };
  el.big = h('span', { class: 'value', 'aria-live': 'off' }, '—');
  el.unit = h('span', { class: 'unit' }, 'dBFS');
  el.kind = h('span', { class: 'label' }, 'DIGITAL LEVEL · FAST 125 ms');
  el.clock = h('span', { class: 'chip' }, h('span', { class: 'dot', style: { color: 'var(--muted)' } }), h('span', {}, 'Stopped'));
  el.bar = h('i', { style: { width: '0%' } });
  el.start = h('button', { class: 'btn go grow', onclick: start, html: `${ICON.play}Start` });
  el.pause = h('button', { class: 'btn grow', disabled: true, onclick: pause, html: `${ICON.pause}Pause` });
  el.stop = h('button', { class: 'btn icon stop', disabled: true, 'aria-label': 'Stop', onclick: () => stop(), html: ICON.stop });
  el.reset = h('button', { class: 'btn icon', disabled: true, 'aria-label': 'Reset statistics', onclick: () => { mic && mic.reset(); history = []; sg = null; }, html: ICON.reset });
  el.hint = h('p', { class: 'hint', style: { margin: '10px 0 0' } });
  el.view = h('select', { onchange: () => { view = el.view.value; sg = null; drawView(); } }, ...[['spectrogram', 'Scrolling spectrogram'], ['spectrum', 'Spectrum (FFT)'], ['waveform', 'Waveform'], ['level', 'Level over time']].map(([v, l]) => h('option', { value: v }, l)));
  el.canvas = h('canvas', { 'aria-label': 'Live chart' });
  el.read = h('div', { class: 'readline' }, ' ');
  el.rec = h('button', { class: 'btn rec', 'aria-pressed': 'false', onclick: toggleRecord, html: '<span class="recdot"></span><span>Record</span>' });
  el.recLen = h('select', { onchange: () => setSettings({ recordLen: +el.recLen.value }) }, ...[[30, '30 seconds'], [60, '1 minute'], [300, '5 minutes'], [900, '15 minutes'], [0, 'Until stopped']].map(([v, l]) => h('option', { value: v }, l)));
  el.rate = h('select', { onchange: () => setSettings({ liveRate: +el.rate.value }) }, ...[[20, '20 a second'], [10, '10 a second'], [4, '4 a second'], [1, '1 a second']].map(([v, l]) => h('option', { value: v }, l)));
  el.fft = h('select', { onchange: () => setSettings({ liveFft: +el.fft.value }) }, ...[1024, 2048, 4096, 8192, 16384].map((v) => h('option', { value: v }, String(v))));
  el.micInfo = h('p', { class: 'small', style: { margin: 0 } }, 'Start measuring to see what the microphone allows.');
  el.extra = h('div', { class: 'kv', style: { marginTop: '10px', display: 'none' } });
  root.append(h('div', { class: 'cols two' },
    h('div', { class: 'stack' },
      h('section', { class: 'card' },
        h('div', { class: 'row', style: { justifyContent: 'space-between' } }, el.kind, el.clock),
        h('div', { class: 'big-readout' }, el.big, el.unit),
        h('div', { class: 'meterbar', style: { margin: '8px 0 12px' }, role: 'meter', 'aria-label': 'Level' }, el.bar),
        h('div', { class: 'stats' }, stat('mn', 'MIN'), stat('mx', 'MAX'), stat('leq', 'Leq'), stat('dom', 'DOMINANT')),
        h('div', { class: 'row nowrap', style: { marginTop: '12px' } }, el.start, el.pause, el.stop, el.reset),
        el.hint, el.extra),
      h('section', { class: 'card chart-card' },
        h('div', { class: 'chart-head' }, h('label', { class: 'field grow' }, h('span', {}, 'View'), el.view),
          h('button', { class: 'btn icon ghost', 'aria-label': 'Save picture', onclick: savePng, html: ICON.image })),
        h('div', { class: 'chart-box' }, el.canvas), el.read)),
    h('div', { class: 'stack' },
      h('section', { class: 'card' }, h('h2', {}, 'Recording and display'),
        h('div', { class: 'row', style: { alignItems: 'flex-end' } }, el.rec, h('label', { class: 'field grow' }, h('span', {}, 'Record length'), el.recLen)),
        h('div', { class: 'row', style: { marginTop: '10px' } }, h('label', { class: 'field' }, h('span', {}, 'Updates'), el.rate), h('label', { class: 'field' }, h('span', {}, 'FFT size'), el.fft)),
        el.recInfo = h('p', { class: 'hint', style: { margin: '10px 0 0' } }, 'Recordings are saved as WAV files and opened in File Analysis.')),
      h('section', { class: 'card' }, h('h2', {}, 'Microphone'), el.micInfo,
        h('p', { class: 'hint', style: { margin: '8px 0 0' } }, 'A phone microphone is not equally sensitive at all frequencies, and phones may filter very low or very high frequencies. Levels stay digital (dBFS) until you calibrate in Settings.')))));
  chart = new Chart(el.canvas, { onCursor: (c) => { if (c.x !== undefined) el.read.textContent = `Cursor: ${c.x.toFixed(view === 'spectrum' ? 0 : 2)} ${chart.spec.x.unit} · ${c.y.toFixed(1)} ${chart.spec.y.unit}`; } });
  hintText();
}
export function show() {
  el.recLen.value = S.settings.recordLen; el.rate.value = S.settings.liveRate; el.fft.value = S.settings.liveFft;
  hintText(); drawView();
}
function hintText() {
  el.hint.textContent = S.cal ? `Calibrated with "${S.cal.name}" (offset ${S.cal.offset >= 0 ? '+' : ''}${S.cal.offset.toFixed(1)} dB). Readings in dB SPL are valid only for this phone, microphone setting and sample rate.` : 'dB SPL appears after calibration in Settings.';
}
const f1 = (v) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(1).replace('-', '−'));

async function start() {
  if (mic && mic.running) return;
  mic = new Mic();
  try {
    el.start.disabled = true;
    const cfg = await mic.start({ fft: S.settings.liveFft, updateHz: S.settings.liveRate, record: recording, recordSeconds: S.settings.recordLen, cal: S.cal, onSnap, onAutoStop, engine: S.settings.engine });
    started = Date.now(); history = []; sg = null;
    el.micInfo.textContent = describeMic(cfg);
    setRunning(true);
  } catch (e) {
    el.start.disabled = false;
    toast(e.name === 'NotAllowedError' ? 'Microphone permission was refused. Allow it in the app or browser settings to measure.' : 'Microphone: ' + e.message, 7000);
    mic = null;
  }
}
function describeMic(c) {
  const yn = (v) => (v === true ? 'on' : v === false ? 'off' : String(v));
  return [`${c.source}${c.device ? ' (' + c.device + ')' : ''}, ${c.sample_rate} Hz, ${c.channels === 1 ? 'mono' : c.channels + ' channels'}, ${c.encoding}.`,
    `Echo cancellation ${yn(c.echo_cancellation)}, noise suppression ${yn(c.noise_suppression)}, automatic gain ${yn(c.auto_gain)}.`, c.note || ''].join(' ');
}
function setRunning(on) {
  el.start.disabled = on; el.pause.disabled = !on; el.stop.disabled = !on; el.reset.disabled = !on;
  el.clock.firstChild.style.color = on ? 'var(--bad)' : 'var(--muted)';
  if (!on) el.clock.lastChild.textContent = 'Stopped';
  el.rate.disabled = on; el.fft.disabled = on;
}
function pause() {
  if (!mic) return;
  mic.pause(!mic.paused);
  el.pause.innerHTML = mic.paused ? `${ICON.play}Resume` : `${ICON.pause}Pause`;
  el.clock.lastChild.textContent = mic.paused ? 'Paused' : el.clock.lastChild.textContent;
}
async function stop(auto) {
  if (!mic) return;
  const m = mic; mic = null;
  const rec = await m.stop();
  setRunning(false);
  el.pause.innerHTML = `${ICON.pause}Pause`;
  if (rec && rec.bytes && rec.bytes.length > 44) {
    const name = `recording_${stamp()}.wav`;
    const it = await openBytes(name, rec.bytes, 'audio/wav');
    it.category = ''; it.recorded = { at: new Date().toISOString(), mic: m.config, calibrated: !!S.cal };
    if (S.cal) it.calId = S.cal.id;
    toast(`Recorded ${rec.seconds.toFixed(1)} s (${rec.format}). Opening it in File Analysis.`, 4000);
    await openItem(it);
  }
  recording = false; recUi();
}
function onAutoStop(r) { if (r && r.recordFull) stop(true); else if (r && r.error) { toast(r.error, 6000); setRunning(false); mic = null; } }
function toggleRecord() {
  if (mic && mic.running) { toast('Stop the measurement first, then switch recording on before starting.'); return; }
  recording = !recording; recUi();
}
function recUi() {
  el.rec.setAttribute('aria-pressed', String(recording));
  el.rec.lastChild.textContent = recording ? 'Will record' : 'Record';
  el.recInfo.textContent = recording ? `Start will measure and record up to ${S.settings.recordLen ? fmtTime(S.settings.recordLen) : 'until you press Stop'}. Stop saves the WAV and opens it in File Analysis.` : 'Recordings are saved as WAV files and opened in File Analysis.';
}

function onSnap(s) {
  last = s;
  const cal = s.calibrated;
  const lvl = cal ? s.fast_db_spl : s.fast_dbfs;
  el.big.textContent = lvl == null && s.duration_s > 0 && !cal ? '−∞' : f1(lvl); // digital silence
  el.unit.textContent = cal ? 'dB SPL' : 'dBFS';
  el.kind.textContent = cal ? 'SOUND LEVEL · FAST 125 ms · Z' : 'DIGITAL LEVEL · FAST 125 ms';
  const u = cal ? 'dB' : 'dBFS';
  el.mn.innerHTML = `${f1(cal ? s.min_db_spl : s.min_dbfs)} <span class="u">${u}</span>`;
  el.mx.innerHTML = `${f1(cal ? s.max_db_spl : s.max_dbfs)} <span class="u">${u}</span>`;
  el.leq.innerHTML = `${f1(cal ? s.leq_db_spl : s.leq_dbfs)} <span class="u">${u}</span>`;
  el.dom.innerHTML = `${s.dominant_hz != null ? Math.round(s.dominant_hz) : '—'} <span class="u">Hz</span>`;
  const pct = Math.max(0, Math.min(100, ((s.fast_dbfs ?? -100) + 90) / 90 * 100));
  el.bar.style.width = pct + '%';
  el.clock.lastChild.textContent = fmtTime(s.duration_s).replace(/\.\d$/, '');
  el.extra.style.display = '';
  const rows = [['Slow level (1 s)', f1(cal ? s.slow_db_spl : s.slow_dbfs) + ' ' + u], ['LAeq', f1(cal ? s.laeq_db : s.laeq_dbfs) + (cal ? ' dB(A)' : ' dBFS(A)')], ['Peak', f1(s.peak_dbfs) + ' dBFS'], ['Duration', fmtTime(s.duration_s)]];
  if (cal) rows.push(['Exposure (LAE)', f1(s.lae_db) + ' dB(A)'], ['Noise dose (NIOSH)', s.niosh_dose_pct != null ? s.niosh_dose_pct.toFixed(3) + ' %' : '—']);
  if (s.clipped > 0) rows.push(['Clipped samples', h('span', { style: { color: 'var(--bad)' } }, `${s.clipped} — input overloaded`)]);
  el.extra.innerHTML = '';
  for (const [k, v] of rows) el.extra.append(h('div', { class: 'k' }, k), h('div', { class: 'val' }, v));
  history.push([s.duration_s, s.fast_dbfs]); if (history.length > 3000) history.shift();
  if (s.new_cols) pushSpectrogram(s);
  if (S.current === 'live') drawView();
}
function pushSpectrogram(s) {
  const W = 480, rows = s.spec_rows;
  if (!sg || sg.rows !== rows) { sg = { c: document.createElement('canvas'), rows, df: s.spec_row_df, dt: s.col_dt }; sg.c.width = W; sg.c.height = rows; const g = sg.c.getContext('2d'); g.fillStyle = '#000004'; g.fillRect(0, 0, W, rows); }
  const g = sg.c.getContext('2d'), data = b64ToBytes(s.cols_b64), n = s.new_cols;
  g.drawImage(sg.c, -n, 0);
  const id = g.createImageData(n, rows);
  const hi = Math.max(-20, (s.peak_dbfs ?? -20) + 0), lo = hi - 100;
  for (let c = 0; c < n; c++) for (let r = 0; r < rows; r++) {
    const db = s.db_min + data[c * rows + r] * s.db_step, [R, G, B] = heatColor((db - lo) / (hi - lo)), o = ((rows - 1 - r) * n + c) * 4;
    id.data[o] = R; id.data[o + 1] = G; id.data[o + 2] = B; id.data[o + 3] = 255;
  }
  g.putImageData(id, W - n, 0);
}
function drawView() {
  const s = last;
  if (view === 'spectrogram') {
    chart.spec = null;
    const c = el.canvas, r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    c.width = r.width * dpr; c.height = r.height * dpr;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = css('--bg'); g.fillRect(0, 0, r.width, r.height);
    const L = 52, B = 30, T = 8, w = r.width - L - 8, hh = r.height - B - T;
    g.font = '13px system-ui'; g.fillStyle = css('--text-2'); g.textAlign = 'right'; g.textBaseline = 'middle';
    if (sg) {
      const fmax = sg.rows * sg.df, flo = 50;
      // logarithmic frequency axis
      g.imageSmoothingEnabled = false;
      for (let y = 0; y < hh; y++) {
        const f = flo * Math.pow(fmax / flo, 1 - y / hh), row = Math.min(sg.rows - 1, Math.round(f / sg.df));
        g.drawImage(sg.c, 0, sg.rows - 1 - row, sg.c.width, 1, L, T + y, w, 1.2);
      }
      for (const f of [100, 200, 500, 1000, 2000, 5000, 10000, 20000]) {
        if (f > fmax) continue;
        const y = T + hh * (1 - Math.log(f / flo) / Math.log(fmax / flo));
        g.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), L - 6, y);
        g.strokeStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(L, y); g.lineTo(L + w, y); g.stroke();
      }
      g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillStyle = css('--muted');
      g.fillText(`last ${(sg.c.width * sg.dt).toFixed(0)} s · frequency (Hz, log)`, L + w / 2, r.height - 4);
    } else { g.textAlign = 'center'; g.fillStyle = css('--muted'); g.fillText('Press Start to see the spectrogram', r.width / 2, r.height / 2); }
    g.strokeStyle = css('--line'); g.strokeRect(L, T, w, hh);
    return;
  }
  if (!s) { chart.set({ x: { label: '', min: 0, max: 1 }, y: { label: '', min: 0, max: 1 }, empty: 'Press Start to measure' }); return; }
  if (view === 'spectrum') {
    const y = s.spectrum, df = s.spec_df, ny = df * (y.length - 1);
    const pk = Math.max(...y);
    chart.set({ x: { label: 'Frequency', unit: 'Hz', min: 20, max: ny, log: true }, y: { label: 'Level', unit: 'dB', min: Math.max(-150, pk - 110), max: Math.max(pk + 5, -40) }, series: [{ t0: 0, dt: df, y, color: css('--chart-1') }] });
  } else if (view === 'waveform') {
    const w = s.wave, mn = [], mx = [];
    for (let i = 0; i < w.length; i += 2) { mn.push(w[i]); mx.push(w[i + 1]); }
    const a = Math.max(0.01, ...mx.map(Math.abs), ...mn.map(Math.abs)) * 1.1;
    const span = mn.length * 8 / s.fs * 1000;
    chart.set({ x: { label: 'Time (latest samples)', unit: 'ms', min: 0, max: span || 1 }, y: { label: 'Amplitude', unit: 'FS', min: -a, max: a }, series: [{ kind: 'minmax', t0: 0, dt: (span || 1) / Math.max(1, mn.length), y: mn, ymax: mx, color: css('--chart-1') }], zoom: false });
  } else if (view === 'level') {
    const x = history.map((p) => p[0]), y = history.map((p) => p[1]);
    const t1 = x.length ? x[x.length - 1] : 1, t0 = Math.max(0, t1 - 120);
    chart.set({ x: { label: 'Time', unit: 's', min: t0, max: Math.max(t1, t0 + 1) }, y: { label: 'Fast level', unit: 'dBFS', min: -100, max: 0 }, series: [{ x, y, color: css('--chart-1') }], zoom: false });
  }
}
async function savePng() {
  if (view === 'spectrogram') { const b = await new Promise((r) => el.canvas.toBlob(r, 'image/png')); return saveFile(`live_spectrogram_${stamp()}.png`, 'image/png', b); }
  const b = await chart.png('Pocket Sound Lab · live'); saveFile(`live_${view}_${stamp()}.png`, 'image/png', b);
}
export function isRunning() { return !!(mic && mic.running); }
