// Settings and Calibration.
import { S, setSettings, updateCalChip, APP_VERSION } from '../app.js';
import { ICON } from '../icons.js';
import { h, toast, sheet, confirmBox, saveFile, stamp, prompt } from '../util.js';
import { db, uid } from '../db.js';
import { Mic } from '../mic.js';
import { OP, engineChoices, getEngine } from '../engine.js';
import { isRunning } from './live.js';

let el = {};
export function init(root) {
  el.ref = h('input', { type: 'number', step: '0.1', value: '94.0' });
  el.freq = h('input', { type: 'number', step: '1', value: '1000' });
  el.measure = h('button', { class: 'btn primary grow', onclick: calibrate }, 'Measure for 5 seconds and calibrate');
  el.calOut = h('p', { class: 'small', style: { margin: '10px 0 0' } });
  el.prof = h('select', { onchange: () => setActive(el.prof.value) });
  el.profBtns = h('div', { class: 'row', style: { marginTop: '8px' } },
    h('button', { class: 'btn', onclick: manualCal }, 'Enter an offset by hand'),
    h('button', { class: 'btn ghost', onclick: deleteProfile, html: `${ICON.trash}Delete profile` }));
  const sel = (lbl, key, opts, after) => h('label', { class: 'field' }, h('span', {}, lbl), h('select', { 'data-k': key, onchange: async (e) => { await setSettings({ [key]: isNaN(+e.target.value) ? e.target.value : +e.target.value }); if (after) after(); } }, ...opts.map(([v, l]) => h('option', { value: v }, l))));
  el.engineInfo = h('p', { class: 'small muted', style: { margin: '8px 0 0' } });
  el.bench = h('div', { class: 'stack' });
  root.append(h('div', { class: 'cols half' },
    h('div', { class: 'stack' },
      h('section', { class: 'card' }, h('h2', {}, 'Microphone calibration'),
        h('div', { class: 'notice info' }, 'Play a steady sound, measure it with a sound level meter or an acoustic calibrator held right next to the phone microphone, and type that reading here. Then keep the sound playing and press Measure.'),
        h('div', { class: 'row', style: { marginTop: '12px', alignItems: 'flex-end' } }, h('label', { class: 'field' }, h('span', {}, 'Reference level (dB SPL)'), el.ref), h('label', { class: 'field' }, h('span', {}, 'Reference frequency (Hz)'), el.freq)),
        h('div', { class: 'row', style: { marginTop: '10px' } }, el.measure), el.calOut,
        h('p', { class: 'hint' }, 'One-point calibration sets the level at one frequency only. It does not correct the microphone\'s frequency response, and it does not make the phone a certified sound level meter (IEC 61672). A calibration is valid only for the same phone, microphone setting and sample rate.'),
        h('label', { class: 'field' }, h('span', {}, 'Active calibration profile'), el.prof), el.profBtns),
      h('section', { class: 'card' }, h('h2', {}, 'Your data'),
        h('p', { class: 'small', style: { margin: '0 0 10px' } }, 'Everything stays on this device: recordings, projects, results and calibrations. The app has no account, no advertising, no tracking and sends nothing anywhere.'),
        h('div', { class: 'row', style: { marginBottom: '10px' } }, sel('Save exported files to', 'saveTo', window.PSLNative ? [['downloads', 'Download/SoundLab folder'], ['pick', 'A folder I choose each time']] : [['downloads', "The browser's downloads"], ['pick', 'A folder I choose each time']])),
        h('div', { class: 'row' }, h('button', { class: 'btn', style: { color: 'var(--bad)', borderColor: 'var(--bad)' }, onclick: wipe, html: `${ICON.trash}Delete all data…` })))),
    h('div', { class: 'stack' },
      h('section', { class: 'card' }, h('h2', {}, 'Analysis defaults'),
        h('div', { class: 'row' }, sel('FFT size', 'fft', [1024, 2048, 4096, 8192, 16384, 32768].map((v) => [v, v])), sel('Window', 'window', [[1, 'Hann'], [2, 'Hamming'], [3, 'Blackman'], [0, 'Rectangular'], [4, 'Blackman-Harris'], [5, 'Flat top']])),
        h('div', { class: 'row', style: { marginTop: '10px' } }, sel('Overlap', 'overlap', [[0.5, '50 %'], [0.75, '75 %'], [0.25, '25 %'], [0, '0 %']]), sel('Channel', 'channel', [[0, 'Mono mix'], [1, 'Left'], [2, 'Right']])),
        h('p', { class: 'hint', style: { margin: '8px 0 0' } }, 'More settings (frequency range, pitch range, silence threshold, custom bands) are in File Analysis under the settings button.')),
      h('section', { class: 'card' }, h('h2', {}, 'Display'),
        h('div', { class: 'row' }, sel('Theme', 'theme', [['dark', 'Dark, high contrast'], ['light', 'Light, high contrast']]), sel('Text size', 'size', [['normal', 'Normal'], ['large', 'Large'], ['xlarge', 'Extra large']]))),
      h('section', { class: 'card' }, h('h2', {}, 'Engine'),
        el.engSel = sel('Computation engine', 'engine', engineChoices(), engineInfo), el.engineInfo,
        h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn grow', onclick: runBench }, 'Run benchmark on this device')), el.bench),
      h('section', { class: 'card' }, h('h2', {}, 'About'),
        h('p', { class: 'small', style: { margin: 0 } }, `Pocket Sound Lab ${APP_VERSION}. Open source. Scientific methods, validation results and the native-versus-WebAssembly comparison are documented in the project repository.`)))));
}
export async function show() {
  for (const e of document.querySelectorAll('#view-settings [data-k]')) e.value = String(S.settings[e.dataset.k]);
  await fillProfiles(); engineInfo();
}
async function engineInfo() {
  const v = await S.eng.call(OP.VERSION);
  el.engineInfo.textContent = `Running: ${S.eng.label} · engine build ${v.build} · algorithm version ${v.algorithm_version} · statistics version ${v.stats_version}. Both engines compile the same C code.`;
}
async function fillProfiles() {
  const list = (await db.all('calibrations')).sort((a, b) => b.date.localeCompare(a.date));
  el.prof.innerHTML = '';
  el.prof.append(h('option', { value: '' }, 'None (uncalibrated)'));
  for (const c of list) el.prof.append(h('option', { value: c.id }, `${c.name} · ${c.offset >= 0 ? '+' : ''}${c.offset.toFixed(1)} dB · ${new Date(c.date).toLocaleDateString()}`));
  el.prof.value = S.cal ? S.cal.id : '';
}
async function setActive(id) {
  S.cal = id ? await db.get('calibrations', id) : null;
  await setSettings({ activeCal: id || null });
  updateCalChip();
  toast(S.cal ? `Calibration "${S.cal.name}" is active` : 'Uncalibrated: levels shown in dBFS');
}
async function calibrate() {
  if (isRunning()) return toast('Stop the live measurement first.');
  const ref = Number(el.ref.value), freq = Number(el.freq.value);
  if (!(ref > 20 && ref < 150)) return toast('Enter the reference level in dB SPL (for example 94).');
  const m = new Mic();
  let lastSnap = null;
  el.measure.disabled = true;
  try {
    const cfg = await m.start({ fft: 4096, updateHz: 10, onSnap: (s) => { lastSnap = s; el.calOut.textContent = `Measuring… ${s.duration_s.toFixed(1)} s, level ${s.leq_dbfs?.toFixed(1)} dBFS`; }, engine: S.settings.engine });
    await new Promise((r) => setTimeout(r, 1500));
    await m.reset();
    await new Promise((r) => setTimeout(r, 5000));
    await m.stop();
    if (!lastSnap || !Number.isFinite(lastSnap.leq_dbfs)) throw new Error('no signal measured');
    const meas = lastSnap.leq_dbfs, off = ref - meas;
    const near = lastSnap.dominant_hz;
    let warn = '';
    if (lastSnap.clipped > 0) warn = ' The input clipped: lower the sound and calibrate again.';
    else if (meas < -70) warn = ' The level is very low: the reference sound may be too quiet or too far away.';
    else if (freq && near && Math.abs(Math.log2(near / freq)) > 0.25) warn = ` The strongest frequency measured was ${Math.round(near)} Hz, not ${freq} Hz: check the reference sound.`;
    const name = await prompt('Save calibration profile', 'Profile name', `${(window.PSLNative && window.PSLNative.deviceInfo) ? JSON.parse(window.PSLNative.deviceInfo()).model : 'This device'} · ${cfg.sample_rate} Hz`);
    if (!name) { el.calOut.textContent = 'Not saved.'; return; }
    const prof = { id: uid('cal'), name, offset: off, refSpl: ref, freq, measuredDbfs: meas, dominantHz: near, date: new Date().toISOString(), input: cfg, method: 'single-point, unweighted Leq over 5 s' };
    await db.put('calibrations', prof);
    el.calOut.textContent = `Measured ${meas.toFixed(2)} dBFS for ${ref.toFixed(1)} dB SPL → offset ${off >= 0 ? '+' : ''}${off.toFixed(2)} dB.${warn}`;
    await fillProfiles(); await setActive(prof.id);
  } catch (e) { el.calOut.textContent = 'Calibration failed: ' + e.message; try { await m.stop(); } catch { /* ignore */ } }
  el.measure.disabled = false;
}
async function manualCal() {
  const off = h('input', { type: 'number', step: '0.01', value: '120' }), nm = h('input', { type: 'text', value: 'Manual offset' });
  const r = await sheet('Enter a calibration offset', h('div', { class: 'stack' }, h('label', { class: 'field' }, h('span', {}, 'Offset (dB SPL = dBFS + offset)'), off), h('label', { class: 'field' }, h('span', {}, 'Profile name'), nm),
    h('p', { class: 'hint', style: { margin: 0 } }, 'Use this only with an offset you measured yourself for this phone and microphone setting.')), [['Cancel', null], ['Save', 'ok', 'primary']]);
  if (r !== 'ok' || !Number.isFinite(+off.value)) return;
  const prof = { id: uid('cal'), name: nm.value || 'Manual offset', offset: +off.value, refSpl: null, freq: null, date: new Date().toISOString(), input: null, method: 'offset entered by hand' };
  await db.put('calibrations', prof); await fillProfiles(); await setActive(prof.id);
}
async function deleteProfile() {
  if (!el.prof.value) return;
  if (!(await confirmBox('Delete calibration profile?', 'Recordings already analysed keep their stored results.', 'Delete', true))) return;
  await db.del('calibrations', el.prof.value); await setActive(''); await fillProfiles();
}
async function wipe() {
  if (!(await confirmBox('Delete all data?', 'This deletes every project, recording, result, calibration and setting stored by Pocket Sound Lab on this device. It cannot be undone.', 'Delete everything', true))) return;
  await db.clearAll(); toast('All data deleted'); setTimeout(() => location.reload(), 800);
}

// Benchmark: identical workload on the selected engine(s); timings measured
// on this device. Results can be exported for the native-versus-WASM study.
async function runBench() {
  el.bench.innerHTML = '';
  const kinds = engineChoices().map((c) => c[0]);
  const N = window.PSLNative;
  const info = N && N.deviceInfo ? JSON.parse(N.deviceInfo()) : { userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency, memory_gb: navigator.deviceMemory || null };
  const perf = () => (N && N.perfStats ? JSON.parse(N.perfStats()) : (performance.memory ? { js_heap_mb: performance.memory.usedJSHeapSize / 1048576 } : {}));
  const line = h('p', { class: 'small' }, 'Running…'); const bar = h('i');
  el.bench.append(line, h('div', { class: 'progress' }, bar));
  let idx = null, mp3 = null, demo = [];
  try {
    idx = await (await fetch('samples/index.json')).json();
    mp3 = new Uint8Array(await (await fetch('samples/birds_chorus.mp3')).arrayBuffer());
    for (const f of idx.files.filter((x) => x.demo)) demo.push(new Uint8Array(await (await fetch('samples/' + f.file)).arrayBuffer()));
  } catch (e) { line.textContent = 'Sample files missing: ' + e.message; }
  const steps = kinds.length * 7; let done = 0; const tick = () => { bar.style.width = (++done / steps * 100).toFixed(0) + '%'; };
  const results = [];
  for (const k of kinds) {
    const eng = getEngine(k); await eng.ready;
    const r = { engine: eng.label, kind: k }; const p0 = perf(), w0 = performance.now();
    line.textContent = `Measuring ${eng.label}…`;
    let o = await eng.call(OP.BENCH, 0, [0, 4096, 5000]); r.fft4096_us = o.per_rep_ms * 1000; tick();
    o = await eng.call(OP.BENCH, 0, [1, 200, 10]); r.corr_200x20_ms = o.per_rep_ms; tick();
    o = await eng.call(OP.BENCH, 0, [2, 60, 1]); r.analysis_60s_ms = o.per_rep_ms; r.analysis_checksum = o.checksum; tick();
    o = await eng.call(OP.BENCH, 0, [3, 60, 1]); r.live_60s_ms = o.per_rep_ms; tick();
    if (mp3) { o = await eng.call(OP.BENCH, 0, [4, 0, 50], mp3); r.mp3_decode_4s_ms = o.per_rep_ms; } tick();
    if (demo.length) {
      const t = performance.now();
      for (const b of demo) { const d = await eng.call(OP.DECODE_OPEN, 0, [], b); await eng.call(OP.ANALYZE, d.handle, []); await eng.call(OP.DECODE_CLOSE, d.handle); }
      r.batch_ms = performance.now() - t; r.batch_files = demo.length;
    } tick();
    // whole round trip of one analysis through the app's bridge (includes copying results to the interface)
    const t2 = performance.now(); const sig = await eng.call(OP.SIGNAL, 0, [4, 48000, 10, 1, 16, 0.1, 7]); const an = await eng.call(OP.ANALYZE, sig.handle, []); await eng.call(OP.DECODE_CLOSE, sig.handle);
    r.roundtrip_10s_ms = performance.now() - t2; r.result_json_kb = JSON.stringify(an).length / 1024; tick();
    r.wall_ms = performance.now() - w0;
    const p1 = perf();
    // On Android the app process runs the native engine; WebAssembly runs in the
    // WebView's own renderer process, whose CPU time the app cannot read.
    if (k === 'native' && p1.cpu_ms != null && p0.cpu_ms != null) { r.process_cpu_ms = p1.cpu_ms - p0.cpu_ms; r.cpu_utilisation_pct = r.process_cpu_ms / r.wall_ms * 100; }
    if (k === 'native' && p1.native_heap_mb != null) r.native_heap_mb = p1.native_heap_mb;
    if (k === 'wasm' && eng.memoryBytes) { const m = await eng.memoryBytes(); if (m) r.wasm_memory_mb = m / 1048576; }
    if (p1.js_heap_mb != null) r.js_heap_mb = p1.js_heap_mb;
    if (p1.charge_uah != null && p0.charge_uah != null) r.battery_charge_used_uah = p0.charge_uah - p1.charge_uah;
    if (p1.battery_pct != null) r.battery_pct_after = p1.battery_pct;
    results.push(r);
  }
  S.eng = getEngine(S.settings.engine);
  const rowsDef = [['analysis_60s_ms', 'Decode and analyse 60 s of 48 kHz audio (ms)'], ['batch_ms', `Batch: ${demo.length} demonstration files (ms)`], ['live_60s_ms', 'Live analysis of 60 s of audio (ms)'], ['mp3_decode_4s_ms', 'Decode a 4 s MP3 (ms)'],
    ['fft4096_us', 'One 4096-point FFT (µs)'], ['corr_200x20_ms', 'Correlation matrix, 200 × 20 (ms)'], ['roundtrip_10s_ms', 'Analyse 10 s including results to screen (ms)'], ['process_cpu_ms', 'Process CPU time (ms)'], ['cpu_utilisation_pct', 'CPU use during the test (% of one core)'],
    ['native_heap_mb', 'Native engine memory in use after (MB)'], ['wasm_memory_mb', 'WebAssembly engine memory (MB)'], ['js_heap_mb', 'JavaScript memory in use after (MB)'], ['battery_charge_used_uah', 'Battery charge used (µAh)'], ['analysis_checksum', 'Size of the 60 s result (characters)']];
  const tb = h('table', { class: 'data' }, h('thead', {}, h('tr', {}, h('th', {}, 'Measure'), ...results.map((r) => h('th', {}, r.engine)))),
    h('tbody', {}, ...rowsDef.filter(([k]) => results.some((r) => Number.isFinite(r[k]))).map(([k, l]) => h('tr', {}, h('td', {}, l), ...results.map((r) => h('td', { class: 'n' }, Number.isFinite(r[k]) ? r[k].toFixed(k === 'analysis_checksum' ? 0 : 2) : '—'))))));
  line.textContent = 'Measured on this device just now. Timings vary between runs; repeat a few times. Battery figures need a phone that reports its charge counter, and a short test uses very little. CPU time is shown for the native engine only: WebAssembly runs in the browser engine's own process, which the app cannot measure.';
  bar.parentElement.remove();
  el.bench.append(h('div', { class: 'table-wrap' }, tb), h('button', { class: 'btn', onclick: () => saveFile(`benchmark_${stamp()}.json`, 'application/json', JSON.stringify({ app: APP_VERSION, measured_at: new Date().toISOString(), device: info, results }, null, 1)) }, 'Save benchmark as JSON'));
}
