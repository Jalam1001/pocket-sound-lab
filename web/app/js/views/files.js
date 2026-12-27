// File Analysis: open MP3/WAV files, play, select segments, analyse, plot, export.
import { S, go } from '../app.js';
import { ICON } from '../icons.js';
import { h, $, toast, sheet, menu, saveFile, fmtTime, fmtBytes, safeName, stamp, csvCell, esc } from '../util.js';
import { Chart, fmtTick } from '../charts.js';
import { CHARTS, FEATURE_SERIES, buildSpec } from '../vizspec.js';
import { GROUPS, KEY_FEATURES, label, explain, fmt, flatten } from '../catalog.js';
import { openBytes, closeItem, analyze, AudioItem } from '../audio.js';
import { OP } from '../engine.js';
import { db } from '../db.js';
import { addItemsToProject } from './lab.js';

const st = { items: [], cur: null, chartKind: 'spectrogram', feature: 'centroid_hz', third: false, acfShort: false, stereoTime: false, showAll: false, busy: false };
let root, chart, audio, el = {};

export function init(r) {
  root = r;
  const fileInput = h('input', { type: 'file', accept: '.mp3,.wav,audio/mpeg,audio/wav,audio/x-wav,audio/*', multiple: true, class: 'sr', onchange: (e) => openFiles([...e.target.files]) });
  el.fileSel = h('select', { 'aria-label': 'Open file', onchange: () => select(st.items.find((i) => i.id === el.fileSel.value)) });
  el.play = h('button', { class: 'btn icon primary', 'aria-label': 'Play', onclick: togglePlay, html: ICON.play });
  el.seek = h('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Playback position', oninput: () => { if (audio.duration) audio.currentTime = el.seek.value / 1000 * audio.duration; } });
  el.time = h('span', { class: 'timecode' }, '0:00.0 / 0:00.0');
  el.segChip = h('span', { class: 'chip' }, 'Whole file');
  el.loop = h('input', { type: 'checkbox' });
  el.selBtn = h('button', { class: 'btn', 'aria-pressed': 'false', onclick: toggleSelectMode }, 'Select segment');
  el.anaSeg = h('button', { class: 'btn', disabled: true, onclick: () => runAnalysis(true) }, 'Analyse segment');
  el.anaAll = h('button', { class: 'btn ghost', disabled: true, onclick: () => { st.cur.seg = null; runAnalysis(false); } }, 'Whole file');
  el.chartSel = h('select', { 'aria-label': 'Chart', onchange: () => { st.chartKind = el.chartSel.value; drawChart(); } }, ...CHARTS.map(([k, l]) => h('option', { value: k }, l)));
  el.chartOpt = h('div', { class: 'row', style: { marginBottom: '8px' } });
  el.canvas = h('canvas', { 'aria-label': 'Chart' });
  el.read = h('div', { class: 'readline', 'aria-live': 'polite' }, ' ');
  el.results = h('div');
  el.meta = h('div');
  el.empty = h('section', { class: 'card' },
    h('h2', {}, 'Analyse a recording'),
    h('p', { style: { margin: '0 0 10px' } }, 'Open one or more MP3 or WAV files. They are read on this device only; the original files are never changed.'),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => fileInput.click(), html: `${ICON.open}Open MP3 or WAV` }), h('button', { class: 'btn', onclick: genSignal }, 'Make a test signal')));
  el.main = h('div', { class: 'stack', style: { display: 'none' } },
    h('section', { class: 'card' },
      h('div', { class: 'player' }, el.play, el.seek, el.time),
      h('div', { class: 'row', style: { marginTop: '10px' } }, el.segChip, h('label', { class: 'switch' }, el.loop, 'Loop segment')),
      h('div', { class: 'row', style: { marginTop: '8px' } }, el.selBtn, el.anaSeg, el.anaAll)),
    h('div', { class: 'cols two' },
      h('section', { class: 'card chart-card' },
        h('div', { class: 'chart-head' }, h('label', { class: 'field grow' }, h('span', {}, 'Chart'), el.chartSel),
          h('button', { class: 'btn icon ghost', 'aria-label': 'Zoom in', onclick: () => chart.zoom(0.6), html: ICON.zoomin }),
          h('button', { class: 'btn icon ghost', 'aria-label': 'Zoom out', onclick: () => chart.zoom(1.6), html: ICON.zoomout }),
          h('button', { class: 'btn icon ghost', 'aria-label': 'Show all', onclick: () => chart.fit(), html: ICON.fit }),
          h('button', { class: 'btn icon ghost', 'aria-label': 'Save chart as PNG', onclick: savePng, html: ICON.image })),
        el.chartOpt,
        h('div', { class: 'chart-box tall' }, el.canvas), el.read,
        h('p', { class: 'hint', style: { margin: '6px 0 0' } }, 'Drag to pan, pinch or use the buttons to zoom. Tap a time chart to move playback there. Use Select segment, then drag across the chart, to choose a part to analyse.')),
      h('div', {}, el.warn = h('div'), el.results, el.meta)));
  el.progress = h('div');
  root.append(
    h('div', { class: 'stack' },
      h('div', { class: 'row nowrap' }, h('button', { class: 'btn primary grow', onclick: () => fileInput.click(), html: `${ICON.open}Open MP3 or WAV` }),
        h('button', { class: 'btn icon', 'aria-label': 'Analysis settings', onclick: settingsSheet, html: ICON.tune }),
        el.exportBtn = h('button', { class: 'btn icon', 'aria-label': 'Export and more', onclick: (e) => exportMenu(e.currentTarget), html: ICON.download }), fileInput),
      el.fileRow = h('label', { class: 'field', style: { display: 'none' } }, h('span', {}, 'File'), el.fileSel),
      el.progress, el.empty, el.main));
  audio = new Audio();
  audio.preload = 'auto';
  audio.addEventListener('timeupdate', onTime);
  audio.addEventListener('play', () => { el.play.innerHTML = ICON.pause; el.play.setAttribute('aria-label', 'Pause'); });
  audio.addEventListener('pause', () => { el.play.innerHTML = ICON.play; el.play.setAttribute('aria-label', 'Play'); });
  chart = new Chart(el.canvas, {
    onCursor: (c) => cursorText(c),
    onSelect: (s) => { if (st.cur) { st.cur.seg = [Math.max(0, s[0]), Math.min(st.cur.info.duration_s, s[1])]; segUi(); } },
    onTap: (x) => { const sp = chart.spec; if (sp && sp.time && audio.duration) { audio.currentTime = Math.max(0, Math.min(audio.duration, x)); onTime(); } },
  });
  document.addEventListener('psl-engine', () => { if (st.cur && st.cur.result) toast('Engine changed: analyse again to use it'); });
}
export function show() { if (chart) chart.draw(); }
export function current() { return st.cur; }

async function openFiles(files) {
  if (!files.length) return;
  for (const f of files) {
    try {
      busy(`Opening ${f.name}`);
      const it = await openBytes(f.name, new Uint8Array(await f.arrayBuffer()), f.type);
      it.lastModified = f.lastModified;
      st.items.push(it);
    } catch (e) { toast(`${f.name}: ${e.message}`, 6000); }
  }
  busy(null);
  refreshList();
  if (st.items.length) await select(st.items[st.items.length - 1]);
}
export async function openItem(it) { st.items.push(it); refreshList(); await select(it); go('file'); }
function refreshList() {
  el.fileSel.innerHTML = '';
  for (const it of st.items) el.fileSel.append(h('option', { value: it.id }, `${it.name} · ${fmtTime(it.info.duration_s)} · ${it.info.channels === 1 ? 'mono' : it.info.channels === 2 ? 'stereo' : it.info.channels + ' ch'} ${(it.info.sample_rate / 1000).toFixed(1)} kHz`));
  if (st.cur) el.fileSel.value = st.cur.id;
  el.fileRow.style.display = st.items.length ? '' : 'none';
  el.fileRow.firstChild.textContent = `File (${st.items.length} open)`;
  el.empty.style.display = st.items.length ? 'none' : '';
  el.main.style.display = st.items.length ? '' : 'none';
}
async function select(it) {
  if (!it) return;
  audio.pause();
  st.cur = it; el.fileSel.value = it.id;
  audio.src = it.url; audio.load();
  segUi(); renderMeta();
  if (!it.result) await runAnalysis(false); else { renderResults(); drawChart(); }
}
function segUi() {
  const it = st.cur, s = it && it.seg;
  el.segChip.textContent = s ? `Segment ${fmtTime(s[0])} – ${fmtTime(s[1])}` : 'Whole file';
  el.anaSeg.disabled = !s || st.busy; el.anaAll.disabled = st.busy;
  chart.setSelection(s || null);
}
function toggleSelectMode() {
  chart.selectMode = !chart.selectMode;
  el.selBtn.setAttribute('aria-pressed', String(chart.selectMode));
  el.selBtn.classList.toggle('primary', chart.selectMode);
  el.selBtn.textContent = chart.selectMode ? 'Selecting: drag on chart' : 'Select segment';
  if (chart.selectMode && !(chart.spec && chart.spec.time)) { el.chartSel.value = st.chartKind = 'waveform'; drawChart(); }
}
function togglePlay() { if (audio.paused) { const s = st.cur && st.cur.seg; if (s && (audio.currentTime < s[0] || audio.currentTime >= s[1])) audio.currentTime = s[0]; audio.play().catch((e) => toast('Cannot play: ' + e.message)); } else audio.pause(); }
function onTime() {
  const d = audio.duration || (st.cur && st.cur.info.duration_s) || 0, t = audio.currentTime;
  const s = st.cur && st.cur.seg;
  if (s && el.loop.checked && !audio.paused && t >= s[1]) audio.currentTime = s[0];
  el.time.textContent = `${fmtTime(t)} / ${fmtTime(d)}`;
  if (document.activeElement !== el.seek) el.seek.value = d ? Math.round(t / d * 1000) : 0;
  if (chart.spec && chart.spec.time) { chart.marker = t; chart.draw(); } else chart.marker = null;
}
function busy(text, frac, cancel) {
  st.busy = !!text;
  el.progress.innerHTML = '';
  if (!text) { segUi(); return; }
  const bar = h('i', { style: { width: (frac != null ? Math.round(frac * 100) : 0) + '%' } });
  el.progress.append(h('section', { class: 'card' }, h('div', { class: 'row nowrap' }, h('span', { class: 'grow' }, h('b', {}, text)), cancel ? h('button', { class: 'btn ghost', onclick: cancel }, 'Cancel') : null), h('div', { class: 'progress', style: { marginTop: '8px' } }, bar)));
  el.bar = bar;
}
async function runAnalysis(segment) {
  const it = st.cur;
  if (!it) return;
  const over = segment && it.seg ? { segStart: it.seg[0], segEnd: it.seg[1] } : {};
  if (it.calId) over.cal = await db.get('calibrations', it.calId);
  busy(`Analysing ${it.name}`, 0, () => { S.eng.cancel(); });
  try {
    it.result = await analyze(it, over, (f) => { if (el.bar) el.bar.style.width = Math.round(f * 100) + '%'; });
    renderResults(); drawChart();
  } catch (e) {
    if (e.cancelled || /cancel/.test(e.message)) toast('Analysis cancelled'); else toast('Analysis failed: ' + e.message, 6000);
  }
  busy(null);
}

function chartOptions() {
  el.chartOpt.innerHTML = '';
  const k = st.chartKind, r = st.cur.result;
  const sw = (lbl, key, on) => h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => { st[key] = e.target.checked; drawChart(); } }), lbl);
  if (['spectrogram', 'spectrum', 'psd', 'stereo'].includes(k) && !(k === 'stereo' && st.stereoTime))
    el.chartOpt.append(h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: S.settings.freqLog, onchange: (e) => { S.settings.freqLog = e.target.checked; drawChart(); } }), 'Logarithmic frequency'));
  if (k === 'octaves') el.chartOpt.append(sw('Third-octave bands', 'third', st.third));
  if (k === 'acf') el.chartOpt.append(sw('Short lags (pitch period)', 'acfShort', st.acfShort));
  if (k === 'stereo' && r.viz.psd_left) el.chartOpt.append(sw('Correlation over time', 'stereoTime', st.stereoTime));
  if (k === 'features') el.chartOpt.append(h('label', { class: 'field grow' }, h('span', {}, 'Feature'), h('select', { onchange: (e) => { st.feature = e.target.value; drawChart(); } }, ...FEATURE_SERIES.map(([v, l]) => h('option', { value: v, selected: v === st.feature }, l)))));
  el.chartOpt.style.display = el.chartOpt.children.length ? '' : 'none';
}
function drawChart() {
  const r = st.cur && st.cur.result;
  if (!r) return;
  chartOptions();
  const spec = buildSpec(st.chartKind, r, { logFreq: S.settings.freqLog, feature: st.feature, third: st.third, short: st.acfShort, overTime: st.stereoTime, fmin: S.settings.fmin, fmax: S.settings.fmax });
  spec.selection = st.cur.seg || null;
  chart.set(spec);
  el.read.textContent = ' ';
}
function cursorText(c) {
  const sp = chart.spec; if (!sp) return;
  if (c.i !== undefined) return;
  const xs = fmtTick(c.x, sp.x.unit) + (sp.x.unit ? ' ' + sp.x.unit : '');
  const xv = sp.x.unit === 's' ? fmtTime(c.x) : (sp.x.unit === 'Hz' ? (c.x >= 100 ? c.x.toFixed(0) : c.x.toFixed(1)) + ' Hz' : xs);
  let v = c.value;
  let vs;
  if (Array.isArray(v)) vs = `min ${v[0]?.toFixed(3)}, max ${v[1]?.toFixed(3)}`;
  else if (v != null && Number.isFinite(v)) vs = `${v.toFixed(Math.abs(v) >= 100 ? 1 : 2)} ${sp.valueUnit || sp.y.unit || ''}`;
  else vs = `${sp.y.label}: ${c.y.toFixed(Math.abs(c.y) >= 100 ? 0 : 2)} ${sp.y.unit || ''}`;
  if (sp.image) vs = `${c.y.toFixed(0)} Hz · ${v != null ? v.toFixed(1) + ' dB' : ''}`;
  el.read.textContent = `Cursor: ${xv} · ${vs}`;
}
async function savePng() {
  if (!chart.spec) return;
  const b = await chart.png(`Pocket Sound Lab · ${st.cur.name}`);
  await saveFile(`${safeName(st.cur.name)}_${st.chartKind}_${stamp()}.png`, 'image/png', b);
}

function valueCell(f) {
  if (!f) return h('div', { class: 'val na' }, '—');
  if (f.s === 'na' || f.v === null || f.v === undefined) return h('div', { class: 'val na' }, f.why ? cap(f.why) : 'Not available');
  const v = h('div', { class: 'val' }, fmt(f.v, f.u), f.u && f.u !== 'count' && f.u !== 'ratio' ? h('span', { class: 'u' }, f.u) : null);
  if (f.s === 'unreliable' || f.s === 'partial') v.append(h('div', { class: 'small', style: { color: 'var(--warn)', whiteSpace: 'normal', fontFamily: 'var(--font)' } }, 'Unreliable: ' + (f.why || '')));
  return v;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function kvRows(group, keys, feats) {
  const box = h('div', { class: 'kv' });
  for (const k of keys) {
    const f = feats[k]; if (!f) continue;
    const key = `${group}.${k}`;
    const ex = h('div', { class: 'explain', style: { display: 'none' } }, explain(key) || '', f.why && f.s === 'ok' ? h('div', { class: 'muted', style: { marginTop: '4px' } }, cap(f.why) + '.') : null);
    const btn = h('button', { class: 'info-btn', 'aria-label': 'Explain ' + label(key), 'aria-expanded': 'false', onclick: () => { const on = ex.style.display === 'none'; ex.style.display = on ? '' : 'none'; btn.setAttribute('aria-expanded', String(on)); } }, 'i');
    box.append(h('div', { class: 'k' }, label(key), btn), valueCell(f), ex);
  }
  return box;
}
function renderResults() {
  const r = st.cur.result;
  el.results.innerHTML = ''; el.warn.innerHTML = '';
  if (r.warnings && r.warnings.length) el.warn.append(h('div', { class: 'notice', style: { marginBottom: '10px' } }, ...r.warnings.map((w) => h('div', {}, w))));
  const segTxt = r.segment.start_s > 0 || r.segment.end_s < r.source.duration_s - 1e-6 ? `Segment ${fmtTime(r.segment.start_s)} – ${fmtTime(r.segment.end_s)}` : 'Whole file';
  el.results.append(h('p', { class: 'small muted', style: { margin: '0 0 8px' } }, `${segTxt} · ${r.settings.channel_used} · FFT ${r.settings.fft_size}, ${r.settings.window}, ${Math.round(r.settings.overlap * 100)}% overlap · ${r.run.engine}, ${r.run.elapsed_ms} ms`));
  GROUPS.forEach(([g, title], gi) => {
    if (g === 'bands') { el.results.append(bandsGroup(r)); return; }
    const feats = r.features[g];
    if (!feats) return;
    const keys = st.showAll ? Object.keys(feats) : (KEY_FEATURES[g] || Object.keys(feats));
    const d = h('details', { class: 'group', open: gi < 2 }, h('summary', {}, title), kvRows(g, keys, feats));
    el.results.append(d);
  });
  el.results.append(h('div', { class: 'row', style: { margin: '10px 0' } }, h('button', { class: 'btn ghost', onclick: () => { st.showAll = !st.showAll; renderResults(); } }, st.showAll ? 'Show key values only' : 'Show all values')));
  const peaks = r.peaks || [];
  if (peaks.length) el.results.append(h('details', { class: 'group' }, h('summary', {}, 'Spectral peaks'),
    h('div', { class: 'kv' }, ...peaks.slice(0, 10).flatMap((p, i) => [h('div', { class: 'k' }, `Peak ${i + 1}`), h('div', { class: 'val' }, fmt(p.hz), h('span', { class: 'u' }, 'Hz'), ' · ', fmt(p.db), h('span', { class: 'u' }, 'dB/Hz'))]))));
  el.results.append(h('details', { class: 'group' }, h('summary', {}, 'Analysis record'), h('pre', { class: 'small', style: { whiteSpace: 'pre-wrap', padding: '0 14px 12px', margin: 0 } },
    `File SHA-256: ${r.source.sha256}\nAnalysed: ${r.run.analysed_at}\nApp ${r.engine.app_version}, algorithm ${r.engine.algorithm_version}, build ${r.engine.build}\nSample rate ${r.source.sample_rate} Hz, channel: ${r.settings.channel_used}\nSegment ${r.segment.start_s.toFixed(6)} – ${r.segment.end_s.toFixed(6)} s (${r.segment.frames} samples)\nFFT ${r.settings.fft_size}, ${r.settings.window} window, overlap ${r.settings.overlap}, hop ${r.settings.hop}, resolution ${r.settings.freq_resolution_hz.toFixed(3)} Hz\nFrequency range ${r.settings.fmin}–${r.settings.fmax} Hz\nCalibration: ${r.settings.calibrated ? 'offset ' + r.settings.cal_offset_db + ' dB' : 'none (uncalibrated)'}\nPreprocessing: ${r.settings.preprocessing}`)));
}
function bandsGroup(r) {
  const rows = (list) => h('div', { class: 'table-wrap', style: { margin: '0 10px 10px', maxHeight: 'none' } }, h('table', { class: 'data' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Band'), h('th', {}, 'Range (Hz)'), h('th', {}, 'Level', h('span', { class: 'vt' }, 'dBFS')), h('th', {}, 'Share', h('span', { class: 'vt' }, '%')), r.settings.calibrated ? h('th', {}, 'Level', h('span', { class: 'vt' }, 'dB SPL')) : null)),
    h('tbody', {}, ...list.map((b) => h('tr', {}, h('td', {}, b.name), h('td', { class: 'n' }, `${fmt(b.lo)}–${fmt(b.hi)}`), h('td', { class: b.s === 'na' ? 'miss' : 'n' }, b.s === 'na' ? 'above Nyquist' : fmt(b.dbfs)), h('td', { class: 'n' }, fmt(b.share_pct)), r.settings.calibrated ? h('td', { class: 'n' }, fmt(b.db_spl)) : null)))));
  const ratios = r.bands.ratios;
  return h('details', { class: 'group' }, h('summary', {}, 'Frequency bands'),
    h('p', { class: 'small muted', style: { margin: '0 14px 8px' } }, `Total ${fmt(r.bands.total_dbfs)} dBFS. Bands are summed from the averaged FFT spectrum, not an IEC 61260 filter bank.`),
    rows(r.bands.preset), kvRows('bands', Object.keys(ratios), ratios),
    h('details', { style: { margin: '8px 10px' } }, h('summary', { class: 'small', style: { cursor: 'pointer', minHeight: '44px' } }, 'Octave bands'), rows(r.bands.octave)),
    h('details', { style: { margin: '8px 10px' } }, h('summary', { class: 'small', style: { cursor: 'pointer', minHeight: '44px' } }, 'Third-octave bands'), rows(r.bands.third_octave)),
    r.bands.custom.length ? rows(r.bands.custom) : null);
}
function renderMeta() {
  const it = st.cur, I = it.info;
  el.meta.innerHTML = '';
  const kv = (pairs) => h('div', { class: 'kv' }, ...pairs.flatMap(([k, v]) => [h('div', { class: 'k' }, k), h('div', { class: 'val', style: { whiteSpace: 'normal' } }, v)]));
  el.meta.append(h('details', { class: 'group' }, h('summary', {}, 'File details'),
    h('div', { class: 'label', style: { padding: '0 14px 4px' } }, 'ORIGINAL FILE'),
    kv([['Name', it.name], ['Format', I.format], ['Codec', I.codec], ['File size', fmtBytes(I.file_bytes)], ['Bitrate', `${fmt(I.bitrate_kbps)} kbps${I.format === 'MP3' ? ' (average)' : ''}`], ['Recorded', I.timestamp || 'not in the file'], ['Title / artist', [I.title, I.artist].filter(Boolean).join(' · ') || '—'], ['Modified', it.lastModified ? new Date(it.lastModified).toLocaleString() : '—'], ['SHA-256', h('span', { class: 'small', style: { wordBreak: 'break-all' } }, I.sha256)]]),
    h('div', { class: 'label', style: { padding: '10px 14px 4px' } }, 'DECODED AUDIO'),
    kv([['Sample rate', `${I.sample_rate} Hz`], ['Channels', String(I.channels)], ['Bit depth', I.bits_per_sample ? `${I.bits_per_sample}-bit${I.float ? ' float' : ''}` : (I.format === 'MP3' ? 'not applicable (decoded to 32-bit float)' : '—')], ['Duration', `${I.duration_s.toFixed(3)} s`], ['Total samples', `${I.total_frames} per channel`]])));
}

function settingsSheet() {
  const s = S.settings;
  const sel = (lbl, key, opts) => h('label', { class: 'field' }, h('span', {}, lbl), h('select', { 'data-k': key }, ...opts.map(([v, l]) => h('option', { value: v, selected: String(s[key]) === String(v) }, l))));
  const num = (lbl, key) => h('label', { class: 'field' }, h('span', {}, lbl), h('input', { type: 'number', 'data-k': key, value: s[key], step: 'any' }));
  const body = h('div', { class: 'stack' },
    h('div', { class: 'row' }, sel('FFT size', 'fft', [256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536].map((v) => [v, v])), sel('Window', 'window', [[0, 'Rectangular'], [1, 'Hann'], [2, 'Hamming'], [3, 'Blackman'], [4, 'Blackman-Harris'], [5, 'Flat top']])),
    h('div', { class: 'row' }, sel('Overlap', 'overlap', [[0, '0 %'], [0.25, '25 %'], [0.5, '50 %'], [0.75, '75 %'], [0.875, '87.5 %']]), sel('Channel', 'channel', [[0, 'Mono mix'], [1, 'Left / channel 1'], [2, 'Right / channel 2']])),
    h('div', { class: 'row' }, num('Lowest frequency (Hz)', 'fmin'), num('Highest frequency (Hz, 0 = Nyquist)', 'fmax')),
    h('div', { class: 'row' }, num('Pitch search from (Hz)', 'pitchMin'), num('Pitch search to (Hz)', 'pitchMax')),
    h('div', { class: 'row' }, num('Silence threshold (dBFS)', 'silenceDb'), sel('Chart detail', 'vizCols', [[400, 'Standard (400 columns)'], [800, 'High (800)'], [1600, 'Very high (1600)']])),
    h('label', { class: 'field' }, h('span', {}, 'Custom bands, e.g. 100-300, 1000-4000 (Hz)'), h('input', { type: 'text', 'data-k': 'customBandsText', value: (s.customBands || []).map((b) => b.join('-')).join(', ') })),
    h('p', { class: 'hint', style: { margin: 0 } }, 'A larger FFT gives finer frequency detail but blurs timing. These settings are saved with every result so the analysis can be repeated exactly.'));
  sheet('Analysis settings', body, [['Cancel', null], ['Apply and analyse', 'ok', 'primary']]).then(async (r) => {
    if (r !== 'ok') return;
    const patch = {};
    for (const e of body.querySelectorAll('[data-k]')) {
      const k = e.dataset.k;
      if (k === 'customBandsText') { patch.customBands = e.value.split(',').map((x) => x.trim().split(/\s*-\s*/).map(Number)).filter((b) => b.length === 2 && b[0] >= 0 && b[1] > b[0]).slice(0, 16); continue; }
      patch[k] = Number(e.value);
    }
    const { setSettings } = await import('../app.js');
    await setSettings(patch);
    if (st.cur) runAnalysis(!!st.cur.seg);
  });
}

function analysisRows(r, name) {
  const rows = [['file', 'group', 'variable', 'label', 'value', 'unit', 'status', 'note']];
  for (const [g, obj] of Object.entries(r.features)) for (const [k, f] of Object.entries(obj)) rows.push([name, g, k, label(`${g}.${k}`), f.v, f.u || '', f.s, f.why || '']);
  for (const set of ['preset', 'octave', 'third_octave', 'custom']) for (const b of r.bands[set]) rows.push([name, 'bands.' + set, b.name, `${b.lo}-${b.hi} Hz`, b.dbfs, 'dBFS', b.s, `share ${b.share_pct}%`]);
  for (const [k, f] of Object.entries(r.bands.ratios)) rows.push([name, 'bands', k, label('bands.' + k), f.v, f.u, f.s, f.why || '']);
  rows.push([], ['setting', 'value']);
  const rec = { sha256: r.source.sha256, analysed_at: r.run.analysed_at, app_version: r.engine.app_version, algorithm_version: r.engine.algorithm_version, engine: r.run.engine, sample_rate: r.source.sample_rate, channel: r.settings.channel_used, segment_start_s: r.segment.start_s, segment_end_s: r.segment.end_s, fft_size: r.settings.fft_size, window: r.settings.window, overlap: r.settings.overlap, fmin: r.settings.fmin, fmax: r.settings.fmax, calibrated: r.settings.calibrated, cal_offset_db: r.settings.cal_offset_db, preprocessing: r.settings.preprocessing };
  for (const [k, v] of Object.entries(rec)) rows.push([k, v]);
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}
function exportMenu(btn) {
  const r = st.cur && st.cur.result, n = st.cur ? safeName(st.cur.name.replace(/\.[^.]+$/, '')) : '';
  const need = (fn) => () => (r ? fn() : toast('Open and analyse a file first'));
  menu(btn, [
    { label: 'Save analysis as CSV', run: need(() => saveFile(`${n}_analysis_${stamp()}.csv`, 'text/csv', analysisRows(r, st.cur.name))) },
    { label: 'Save analysis as JSON', run: need(() => { const o = { ...r }; saveFile(`${n}_analysis_${stamp()}.json`, 'application/json', JSON.stringify(o, null, 1)); }) },
    { label: 'Save chart as PNG', run: need(savePng) },
    '-',
    { label: 'Add to a research project…', run: () => (st.cur ? addItemsToProject([st.cur]) : toast('Open a file first')) },
    { label: 'Make a test signal…', run: genSignal },
    { label: 'Close this file', run: () => { if (!st.cur) return; const it = st.cur; closeItem(it); st.items = st.items.filter((x) => x !== it); st.cur = null; refreshList(); if (st.items.length) select(st.items[0]); else { audio.removeAttribute('src'); } } },
  ]);
}

// Synthetic signals from the engine's generator (also used for validation).
const SIGNALS = [
  [0, 'Sine wave', [['Frequency (Hz)', 1000], ['Amplitude (0-1)', 0.5]]],
  [1, 'Three tones', [['Tone 1 (Hz)', 440], ['Amplitude 1', 0.3], ['Tone 2 (Hz)', 1000], ['Amplitude 2', 0.2], ['Tone 3 (Hz)', 3000], ['Amplitude 3', 0.1]]],
  [2, 'Harmonic tone', [['Fundamental (Hz)', 220], ['Amplitude', 0.5], ['Harmonics', 8], ['Decay exponent', 1]]],
  [3, 'White noise', [['RMS (0-1)', 0.1], ['Seed', 1]]],
  [4, 'Pink noise', [['RMS (0-1)', 0.1], ['Seed', 1]]],
  [5, 'Chirp (sweep)', [['Start (Hz)', 100], ['End (Hz)', 8000], ['Amplitude', 0.5], ['Logarithmic (1/0)', 1]]],
  [6, 'Amplitude-modulated tone', [['Carrier (Hz)', 1000], ['Modulation (Hz)', 4], ['Depth (0-1)', 0.5], ['Amplitude', 0.5]]],
  [7, 'Frequency-modulated tone', [['Carrier (Hz)', 1000], ['Modulation (Hz)', 5], ['Deviation (Hz)', 100], ['Amplitude', 0.5]]],
  [8, 'Silence', []],
  [9, 'Clipped sine', [['Frequency (Hz)', 440], ['Drive (above 1 clips)', 2]]],
  [10, 'Stereo with phase difference', [['Frequency (Hz)', 500], ['Amplitude', 0.5], ['Phase (degrees)', 90], ['Delay (ms)', 0]]],
  [11, 'Click train', [['Tempo (BPM)', 120], ['Amplitude', 0.8], ['Click length (ms)', 5]]],
];
async function genSignal() {
  const typeSel = h('select', {}, ...SIGNALS.map(([v, l]) => h('option', { value: v }, l)));
  const pbox = h('div', { class: 'row' });
  const fill = () => { pbox.innerHTML = ''; for (const [l, v] of SIGNALS[+typeSel.value][2]) pbox.append(h('label', { class: 'field' }, h('span', {}, l), h('input', { type: 'number', step: 'any', value: v }))); };
  typeSel.onchange = fill; fill();
  const fsSel = h('select', {}, ...[[48000, '48 000 Hz'], [44100, '44 100 Hz'], [96000, '96 000 Hz'], [22050, '22 050 Hz']].map(([v, l]) => h('option', { value: v }, l)));
  const dur = h('input', { type: 'number', value: 10, min: 0.1, max: 600, step: 'any' });
  const fmtSel = h('select', {}, h('option', { value: 32 }, '32-bit float'), h('option', { value: 24 }, '24-bit PCM'), h('option', { value: 16 }, '16-bit PCM'));
  const chSel = h('select', {}, h('option', { value: 1 }, 'Mono'), h('option', { value: 2 }, 'Stereo (same in both)'));
  const body = h('div', { class: 'stack' }, h('label', { class: 'field' }, h('span', {}, 'Signal'), typeSel), pbox,
    h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'Sample rate'), fsSel), h('label', { class: 'field' }, h('span', {}, 'Duration (s)'), dur)),
    h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'Format'), fmtSel), h('label', { class: 'field' }, h('span', {}, 'Channels'), chSel)),
    h('p', { class: 'hint', style: { margin: 0 } }, 'Signals are exact and repeatable (noise uses a fixed seed), so they can be used to check the measurements.'));
  const ok = await sheet('Make a test signal', body, [['Cancel', null], ['Make', 'ok', 'primary']]);
  if (ok !== 'ok') return;
  const t = +typeSel.value, pars = [...pbox.querySelectorAll('input')].map((i) => Number(i.value));
  const o = await S.eng.call(OP.SIGNAL, 0, [t, +fsSel.value, +dur.value, +chSel.value, +fmtSel.value, ...pars]);
  if (!o.ok) return toast(o.error);
  const b = await S.eng.call(OP.GET_BYTES, o.handle);
  await S.eng.call(OP.DECODE_CLOSE, o.handle);
  const bin = atob(b.b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const name = `${SIGNALS[t][1].toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${pars.join('_')}.wav`.replace(/_+/g, '_');
  const it = await openBytes(name, u8, 'audio/wav');
  it.category = 'Synthetic tones';
  st.items.push(it); refreshList(); await select(it);
}
export { st as fileState };
