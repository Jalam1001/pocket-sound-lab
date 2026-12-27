// Drives Pocket Sound Lab inside the Android emulator through the WebView's
// DevTools connection (opened only on an emulator with a test flag), with the
// native C engine. Also runs the same files through the WebAssembly engine
// in the same WebView, and compares both with the host build of the engine.
import { _android as android } from 'playwright';
import { execSync, execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
const OUT = process.argv[2] || 'evidence/android';
const log = { checks: [], errors: [] };
const check = (name, ok, detail = '') => { log.checks.push({ name, result: ok ? 'PASS' : 'FAIL', detail: String(detail).slice(0, 400) }); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? ' · ' + String(detail).slice(0, 200) : '')); };
async function step(name, fn) { try { await fn(); } catch (e) { check(name, false, e.message.split('\n')[0]); shot('fail_' + name.replace(/\W+/g, '_')); } }
const shot = (n) => { try { writeFileSync(`${OUT}/shots/${n}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 64e6 })); } catch (e) { /* ignore */ } };

// Every step of connecting to the WebView has its own time limit, because a
// stuck DevTools connection on a slow emulator otherwise hangs with no output.
const within = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${what}: no answer in ${ms / 1000} s`)), ms))]);
console.log('NOTE  looking for the emulator');
const [device] = await within(android.devices(), 120000, 'adb device list');
if (!device) { console.log('FAIL  no emulator found by adb'); process.exit(1); }
let page = null;
for (let i = 0; i < 4 && !page; i++) {
  try {
    console.log(`NOTE  attaching to the app WebView (try ${i + 1})`);
    const webview = await within(device.webView({ pkg: 'org.pocketlab.soundlab' }, { timeout: 90000 }), 100000, 'WebView attach');
    page = await within(webview.page(), 60000, 'WebView page');
    await within(page.evaluate(() => document.readyState), 30000, 'page script');
  } catch (e) {
    page = null; console.log('NOTE  ' + e.message.split('\n')[0] + '; restarting the app');
    try { await within(device.shell('am force-stop org.pocketlab.soundlab'), 30000, 'stop'); await within(device.shell('am start -n org.pocketlab.soundlab/.MainActivity --ez ci_debug true'), 30000, 'start'); } catch { /* next try */ }
    await new Promise((r) => setTimeout(r, 8000));
  }
}
if (!page) { console.log('FAIL  could not attach to the app WebView'); process.exit(1); }
console.log('NOTE  attached');
page.setDefaultTimeout(60000);
page.on('pageerror', (e) => log.errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') log.errors.push('console: ' + m.text()); });
const nav = async (v) => { await page.click(`#nav button[data-v="${v}"]`); await page.waitForTimeout(700); };
// Scroll the control to the middle of the screen first, clear of the bottom bar.
// Tap: a real click; if the emulator's WebView does not deliver it within 25 s
// (seen on slow software-rendered emulators), fall back to a DOM click and note it.
const tap = async (sel) => {
  const l = page.locator(sel).first(); await l.waitFor({ timeout: 60000 });
  await l.evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
  try { await l.click({ timeout: 25000 }); }
  catch (e) { console.log(`NOTE  click on ${sel} not delivered (${e.message.split('\n')[0]}); used a DOM click`); await l.evaluate((x) => x.click()); }
};

await step('app starts', async () => {
  await page.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
  const info = await page.evaluate(() => ({ kind: window.__psl.S.eng.kind, dev: JSON.parse(window.PSLNative.deviceInfo()), ua: navigator.userAgent }));
  log.device = info;
  check(`app starts with the native C engine (${info.dev.manufacturer} ${info.dev.model}, Android ${info.dev.android}, ${info.dev.abi}, WebView ${info.dev.webview})`, info.kind === 'native');
  shot('01_live_idle');
});

// ---- engine consistency on this device: native (NDK) and WebAssembly in the WebView
await step('engine consistency', async () => {
  const idx = await page.evaluate(async () => (await (await fetch('samples/index.json')).json()).files.map((f) => f.file));
  const res = await page.evaluate(async (files) => {
    const { getEngine, OP } = await import('./js/engine.js');
    const out = {};
    for (const kind of ['native', 'wasm']) {
      const e = getEngine(kind); await e.ready; out[kind] = {};
      for (const f of files) {
        const b = new Uint8Array(await (await fetch('samples/' + f)).arrayBuffer());
        const o = await e.call(OP.DECODE_OPEN, 0, [], b);
        const t = performance.now(); const r = await e.call(OP.ANALYZE, o.handle, []); const ms = performance.now() - t;
        await e.call(OP.DECODE_CLOSE, o.handle);
        delete r.viz.spectrogram.b64;
        out[kind][f] = { ms, engine: r.engine, features: r.features, bands: r.bands, viz: r.viz, peaks: r.peaks, harmonics: r.harmonics, onsets: r.onsets, sha: r.source.sha256, len: JSON.stringify(r).length };
      }
    }
    return out;
  }, idx);
  writeFileSync(`${OUT}/device-results.json`, JSON.stringify(res));
  // host build of the same engine
  const flat = (r) => { const o = {}; for (const [g, x] of Object.entries(r.features)) for (const [k, v] of Object.entries(x)) o[g + '.' + k] = v.v; for (const b of r.bands.preset || []) o['band.' + b.name] = b.dbfs ?? b.db ?? null; return o; };
  const cmp = (A, B) => { let n = 0, same = 0, big = []; for (const k of Object.keys(A)) { const a = A[k], b = B[k]; if (typeof a !== 'number' || typeof b !== 'number') { if (a !== b) big.push([k, a, b]); continue; } n++; if (a === b) same++; else if (Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))) big.push([k, a, b]); } return { n, same, big }; };
  const walk = (a, b, path, acc) => { if (a && typeof a === 'object') { for (const k of Object.keys(a)) if (b && k in b) walk(a[k], b[k], path + '.' + k, acc); } else if (typeof a === 'number' && typeof b === 'number') { acc.n++; if (a === b) acc.same++; else if (Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))) acc.big.push([path, a, b]); } };
  const all = { n: 0, same: 0, big: [] };
  for (const f of idx) walk({ v: res.native[f].viz, p: res.native[f].peaks, h: res.native[f].harmonics, o: res.native[f].onsets }, { v: res.wasm[f].viz, p: res.wasm[f].peaks, h: res.wasm[f].harmonics, o: res.wasm[f].onsets }, f, all);
  const report = { files: [], chart_and_list_numbers: { numbers: all.n, identical: all.same, beyond_rounding: all.big.length, examples: all.big.slice(0, 20) } }; let tot = 0, totSame = 0, totBig = 0, totNW = 0, totNWsame = 0, totNWbig = 0;
  for (const f of idx) {
    const host = existsSync('build/psl_cli') ? JSON.parse(execFileSync('build/psl_cli', ['analyze', 'samples/audio/' + f], { maxBuffer: 64e6 }).toString()) : null;
    const N = flat(res.native[f]), W = flat(res.wasm[f]);
    const nw = cmp(N, W), nh = host ? cmp(N, flat(host)) : null;
    report.files.push({ file: f, native_vs_wasm: nw, native_vs_host: nh, native_ms: res.native[f].ms, wasm_ms: res.wasm[f].ms, build: res.native[f].engine.build });
    totNW += nw.n; totNWsame += nw.same; totNWbig += nw.big.length;
    if (nh) { tot += nh.n; totSame += nh.same; totBig += nh.big.length; }
  }
  report.summary = { native_vs_wasm: { numbers: totNW, identical: totNWsame, beyond_rounding: totNWbig }, native_vs_host: { numbers: tot, identical: totSame, beyond_rounding: totBig } };
  writeFileSync(`${OUT}/engine-consistency.json`, JSON.stringify(report, null, 1));
  check(`Android native engine (${res.native[idx[0]].engine.build}) and WebAssembly agree on ${idx.length} files: ${totNWsame} of ${totNW} feature values identical, ${totNWbig} beyond rounding`, totNWbig === 0, JSON.stringify(report.files.filter((x) => x.native_vs_wasm.big.length).slice(0, 3).map((x) => [x.file, x.native_vs_wasm.big.slice(0, 3)])));
  check(`Android native and WebAssembly chart data, peaks, harmonics and onsets: ${all.same} of ${all.n} numbers identical, ${all.big.length} beyond rounding`, all.big.length === 0, JSON.stringify(all.big.slice(0, 3)));
  check(`Android native engine and the host build agree: ${totSame} of ${tot} identical, ${totBig} beyond rounding`, tot > 0 && totBig === 0, JSON.stringify(report.files.filter((x) => x.native_vs_host && x.native_vs_host.big.length).slice(0, 3).map((x) => [x.file, x.native_vs_host.big.slice(0, 3)])));
});

// ---- Live with the native microphone
await step('live', async () => {
  await nav('live');
  await page.selectOption('#view-live select >> nth=2', '4');
  await tap('#view-live button:has-text("Start")');
  await page.waitForTimeout(5000);
  const big = await page.textContent('#view-live .big-readout .value');
  const mic = await page.textContent('#view-live .card:has(h2:text("Microphone")) p');
  shot('02_live_running');
  check(`native microphone runs and reports its configuration: ${mic}`, /AudioRecord/.test(mic) && /Hz/.test(mic), big);
  check(`live level updates (${big})`, !!big && big.trim() !== '—', big);
  for (const v of ['spectrum', 'waveform', 'level']) { await page.selectOption('#view-live .chart-head select', v); await page.waitForTimeout(900); shot('03_live_' + v); }
  await page.selectOption('#view-live .chart-head select', 'spectrogram');
  await tap('#view-live button[aria-label="Stop"]');
  // record
  await tap('#view-live button.rec'); await tap('#view-live button:has-text("Start")'); await page.waitForTimeout(3500);
  await tap('#view-live button[aria-label="Stop"]');
  await page.waitForFunction(() => location.hash === '#file', null, { timeout: 20000 });
  await page.waitForSelector('#view-file .kv', { timeout: 30000 });
  const opt = await page.textContent('#view-file select[aria-label="Open file"]');
  check(`recording saved as WAV and opened in File Analysis (${opt.trim()})`, /recording_/.test(opt));
  shot('04_recording');
});

// ---- File Analysis with the native engine
await step('files', async () => {
  await page.evaluate(() => window.__pslOpenUrl(location.origin + '/app/samples/stereo_birds_wind.wav', 'stereo_birds_wind.wav'));
  await page.waitForFunction(() => /stereo_birds_wind/.test(document.querySelector('#view-file select[aria-label="Open file"]').textContent), null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  const kinds = await page.$$eval('#view-file select[aria-label="Chart"] option', (o) => o.map((x) => x.value));
  for (const k of ['spectrogram', 'spectrum', 'bands', 'stereo', 'pitch']) { await page.selectOption('#view-file select[aria-label="Chart"]', k); await page.waitForTimeout(600); shot('05_chart_' + k); }
  check(`stereo WAV analysed, ${kinds.length} chart kinds`, kinds.length >= 12);
  await tap('#view-file button[aria-label="Export and more"]'); await page.click('.menu button:has-text("CSV")'); await page.waitForTimeout(1500);
  await tap('#view-file button[aria-label="Export and more"]'); await page.click('.menu button:has-text("JSON")'); await page.waitForTimeout(1500);
  const t = await page.evaluate(() => [...document.querySelectorAll('.toast')].map((x) => x.textContent).join(' | '));
  check(`analysis CSV and JSON saved (${t})`, /Download\/SoundLab/.test(t), t);
  await page.evaluate(() => window.scrollTo(0, 600)); shot('06_results');
});

// ---- Research lab: demonstration study, statistics, report
await step('lab', async () => {
  await nav('lab');
  const b = page.locator('#view-lab button:has-text("demonstration")');
  if (await b.count()) await b.first().click(); else { await page.click('#view-lab button[aria-label*="project"]'); await page.click('.menu button:has-text("demonstration")'); }
  await page.waitForFunction(() => /Analysing/.test(document.querySelector('#view-lab').textContent), null, { timeout: 120000 });
  const t0 = Date.now();
  await page.waitForFunction(() => !/Analysing \d+ of/.test(document.querySelector('#view-lab').textContent), null, { timeout: 600000 });
  log.batch_seconds = (Date.now() - t0) / 1000;
  const rows = await page.locator('#view-lab table.data tbody tr').count();
  check(`demonstration study: 20 recordings analysed with the native engine in ${log.batch_seconds.toFixed(1)} s (${rows} rows)`, rows >= 18);
  shot('07_lab');
  const ana = page.locator('#view-lab select').filter({ has: page.locator('option[value="pca"]') });
  const EXPECT = { corr: 'All pairs, strongest first', scatter: 'Linear regression', groups: 'Kruskal-Wallis (rank)', pca: 'Explained variance by component', describe: 'Descriptive statistics' };
    for (const a of ['corr', 'scatter', 'groups', 'pca', 'describe']) {
    await ana.selectOption(a); await page.waitForTimeout(2000);
    const bad = await page.locator('#view-lab .notice.bad').count();
      const shown = await page.waitForFunction((t) => document.querySelector('#view-lab').textContent.includes(t), EXPECT[a], { timeout: 60000 }).then(() => true, () => false);
      check(`statistics "${a}" shows its result (${EXPECT[a]})`, shown);
    check(`statistics "${a}" on the device`, bad === 0, bad ? await page.locator('#view-lab .notice.bad').first().textContent() : '');
    await page.locator('#view-lab canvas').first().scrollIntoViewIfNeeded(); shot('08_stats_' + a);
  }
  await tap('#view-lab button:has-text("HTML report")'); await page.waitForTimeout(6000);
  await tap('#view-lab button:has-text("Dataset CSV")'); await page.waitForTimeout(2000);
});

await step('knowledge and settings', async () => {
  await nav('knowledge'); shot('09_knowledge');
  await page.fill('#view-knowledge input[type=search]', 'noise'); await page.waitForTimeout(500);
  check('knowledge search on the device', (await page.locator('#view-knowledge .card').count()) >= 2);
  await nav('projects'); shot('10_projects');
  await nav('settings'); shot('11_settings');
  const theme = page.locator('#view-settings select').filter({ has: page.locator('option[value="light"]') });
  await theme.selectOption('light'); await page.waitForTimeout(500); shot('12_settings_light');
  await nav('live'); shot('13_live_light'); await nav('settings'); await theme.selectOption('dark');
});

await step('benchmark', async () => {
  await nav('settings');
  await tap('#view-settings button:has-text("benchmark")');
  await page.waitForSelector('#view-settings button:has-text("Save benchmark")', { timeout: 600000 });
  const table = await page.$$eval('#view-settings .table-wrap table tr', (tr) => tr.map((r) => [...r.children].map((c) => c.textContent)));
  log.benchmark_table = table;
  check('native and WebAssembly benchmark measured on this device', table.length > 5 && table[0].length === 3, JSON.stringify(table.slice(0, 4)));
  await tap('#view-settings button:has-text("Save benchmark")'); await page.waitForTimeout(1500);
  await page.locator('#view-settings .table-wrap').scrollIntoViewIfNeeded(); shot('14_benchmark');
});

log.summary = { pass: log.checks.filter((c) => c.result === 'PASS').length, fail: log.checks.filter((c) => c.result === 'FAIL').length, page_errors: log.errors.length };
writeFileSync(`${OUT}/e2e-results.json`, JSON.stringify(log, null, 1));
console.log('SUMMARY', JSON.stringify(log.summary)); if (log.errors.length) console.log(log.errors.slice(0, 20).join('\n'));
await device.close().catch(() => {});
process.exit(log.summary.fail ? 1 : 0);
