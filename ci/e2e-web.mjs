// End-to-end test of the web app in Chromium (phone and tablet sizes).
// Serves dist/ (tools/stage_web.py), drives every section, saves
// screenshots, downloads and a JSON log to evidence/web/.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';

const DIST = process.argv[2] || 'dist';
const OUT = process.argv[3] || 'evidence/web';
mkdirSync(OUT + '/shots', { recursive: true }); mkdirSync(OUT + '/downloads', { recursive: true }); mkdirSync(OUT + '/site', { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const srv = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = join(DIST, p);
  if (!existsSync(f)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(readFileSync(f));
}).listen(8123);
const BASE = 'http://localhost:8123/app/';
const log = { started: new Date().toISOString(), checks: [], errors: [] };
const check = (name, ok, detail = '') => { log.checks.push({ name, result: ok ? 'PASS' : 'FAIL', detail: String(detail).slice(0, 400) }); console.log(ok ? 'PASS' : 'FAIL', name, detail ? '· ' + String(detail).slice(0, 200) : ''); };
async function step(name, fn) { try { await fn(); } catch (e) { check(name, false, e.message); } }

const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${process.cwd()}/samples/audio/birds_chorus.wav`, '--autoplay-policy=no-user-gesture-required'] });

for (const [dev, vp, dpr] of [['phone', { width: 412, height: 915 }, 2], ['tablet', { width: 1280, height: 800 }, 1.5]]) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dpr, acceptDownloads: true, permissions: ['microphone'] });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => log.errors.push(`${dev} pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') log.errors.push(`${dev} console: ${m.text()}`); });
  const siteShot = async (canvasSel, name) => {
    if (dev !== 'phone') return;
    await page.locator(canvasSel).first().evaluate((c) => { const card = c.closest('.card') || c; window.scrollTo(0, card.getBoundingClientRect().top + window.scrollY - 76); });
    await page.waitForTimeout(500); await page.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove())); await page.screenshot({ path: `${OUT}/site/${name}.png` });
  };
  const shot = async (n) => { await page.waitForTimeout(250); await page.screenshot({ path: `${OUT}/shots/${dev}_${n}.png`, fullPage: dev === 'tablet' }); };
  const nav = (v) => page.click(`#nav button[data-v="${v}"]`);
  const dl = async (fn, name, timeout = 60000) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout }), fn()]); const p = `${OUT}/downloads/${dev}_${name || d.suggestedFilename()}`; await d.saveAs(p); return p; };

  await step(`${dev}: app starts`, async () => {
    await page.goto(BASE); await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
    const kind = await page.evaluate(() => window.__psl.S.eng.kind);
    check(`${dev}: app starts with the ${kind} engine`, true); await shot('01_live_idle');
  });

  // ---- Live ----
  await step(`${dev}: live measurement`, async () => {
    await page.click('#view-live button:has-text("Start")');
    await page.waitForTimeout(4000);
    const big = await page.textContent('#view-live .big-readout .value');
    const v = parseFloat(String(big).replace('−', '-'));
    check(`${dev}: live level shows a number (${big} dBFS) from Chromium's fake microphone`, Number.isFinite(v) && v < 0 && v > -160, big);
    const mic = await page.textContent('#view-live .card:has(h2:text("Microphone")) p');
    check(`${dev}: microphone configuration is reported`, /Hz/.test(mic), mic);
    await shot('02_live_running');
    for (const v2 of ['spectrum', 'waveform', 'level']) { await page.selectOption('#view-live .chart-head select', v2); await page.waitForTimeout(800); await shot('03_live_' + v2); }
    await page.selectOption('#view-live .chart-head select', 'spectrogram');
    await page.click('#view-live button[aria-label="Pause"], #view-live button:has-text("Pause")');
    await page.waitForTimeout(500); await page.click('#view-live button:has-text("Resume"), #view-live button:has-text("Start")').catch(() => {});
    await page.click('#view-live button[aria-label="Stop"]');
    check(`${dev}: live start, pause and stop work`, true);
  });
  await step(`${dev}: live recording`, async () => {
    await page.selectOption('#view-live select >> nth=1', '30');
    await page.click('#view-live button.rec');
    await page.click('#view-live button:has-text("Start")');
    await page.waitForTimeout(3500);
    await page.click('#view-live button[aria-label="Stop"]');
    await page.waitForFunction(() => location.hash === '#file', null, { timeout: 15000 });
    await page.waitForSelector('#view-file .kv', { timeout: 30000 });
    const opt = await page.textContent('#view-file select[aria-label="Open file"]');
    check(`${dev}: a 3.5 s recording was saved as WAV and opened in File Analysis`, /wav/i.test(opt), opt);
    await shot('04_recording_in_files');
  });

  // ---- File Analysis ----
  await step(`${dev}: open and analyse files`, async () => {
    await nav('file');
    await page.setInputFiles('#view-file input[type=file]', ['samples/audio/stereo_birds_wind.wav', 'samples/audio/rhythm_120.mp3']);
    await page.waitForFunction(() => document.querySelectorAll('#view-file select[aria-label="Open file"] option').length >= 3, null, { timeout: 60000 });
    await page.waitForSelector('#view-file details.group', { timeout: 60000 });
    const groups = await page.$$eval('#view-file details.group > summary', (s) => s.map((x) => x.textContent));
    check(`${dev}: MP3 analysed, result groups shown`, groups.length >= 5, groups.join(' | '));
    await shot('05_files_mp3');
    await page.selectOption('#view-file select[aria-label="Open file"]', { index: 1 });
    await page.waitForTimeout(3000);
    const kinds = await page.$$eval('#view-file select[aria-label="Chart"] option', (o) => o.map((x) => x.value));
    for (const k of kinds) { await page.selectOption('#view-file select[aria-label="Chart"]', k); await page.waitForTimeout(400); await shot('06_chart_' + k); }
    check(`${dev}: all ${kinds.length} chart kinds drawn for a stereo WAV`, kinds.length >= 12, kinds.join(','));
    await page.selectOption('#view-file select[aria-label="Chart"]', 'spectrogram'); await page.waitForTimeout(600); await siteShot('#view-file canvas', 'phone-file');
    const cv = page.locator('#view-file .chart-box canvas');
    await cv.scrollIntoViewIfNeeded();
    let box = await cv.boundingBox();
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    const rl = await page.textContent('#view-file .readline');
    check(`${dev}: cursor reading`, /Cursor/.test(rl), rl);
    await page.click('#view-file button[aria-label="Zoom in"]'); await page.click('#view-file button[aria-label="Show all"]');
    await page.selectOption('#view-file select[aria-label="Chart"]', 'waveform');
    await page.click('#view-file button:has-text("Select segment")');
    await cv.scrollIntoViewIfNeeded(); box = await cv.boundingBox();
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5); await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 8 }); await page.mouse.up();
    const seg = await page.textContent('#view-file .chip');
    check(`${dev}: segment selected by dragging (${seg})`, /Segment/.test(seg), seg);
    await page.click('#view-file button:has-text("Analyse segment")');
    await page.waitForTimeout(3000);
    await shot('07_segment');
    const png = await dl(() => page.click('#view-file button[aria-label="Save chart as PNG"]'), 'chart.png');
    check(`${dev}: chart PNG export`, readFileSync(png).subarray(1, 4).toString() === 'PNG');
    // expand a group and an explanation
    await page.click('#view-file details.group > summary >> nth=1');
    const info = page.locator('#view-file details[open] .info-btn').first(); await info.click();
    check(`${dev}: feature explanation opens`, await page.locator('#view-file .explain').count() > 0);
    await shot('08_results_open');
    await page.click('#view-file button[aria-label="Export and more"]');
    const csv = await dl(() => page.click('.menu button:has-text("CSV")'), 'analysis.csv');
    check(`${dev}: analysis CSV export`, readFileSync(csv, 'utf8').split('\n').length > 20);
    await page.click('#view-file button[aria-label="Export and more"]');
    const js = await dl(() => page.click('.menu button:has-text("JSON")'), 'analysis.json');
    const J = JSON.parse(readFileSync(js, 'utf8'));
    check(`${dev}: analysis JSON export with reproducibility record`, !!(J.source && J.source.sha256 && J.run && J.run.parameters && J.engine), Object.keys(J).join(','));
  });
  await step(`${dev}: test signal`, async () => {
    await page.click('#view-file button[aria-label="Export and more"]');
    await page.click('.menu button:has-text("test signal")');
    await page.click('.sheet button.primary');
    await page.waitForTimeout(3000);
    const dom = await page.evaluate(() => { const r = window.__psl && document.querySelector('#view-file'); return r ? r.textContent : ''; });
    check(`${dev}: test signal generated and analysed`, /1000|Hz/.test(dom));
    await shot('09_test_signal');
  });

  // ---- Knowledge ----
  await step(`${dev}: knowledge`, async () => {
    await nav('knowledge'); await page.waitForSelector('#view-knowledge .card');
    const n = await page.locator('#view-knowledge .card').count();
    check(`${dev}: knowledge topics listed (${n} in first area)`, n >= 5);
    await shot('10_knowledge');
    await page.fill('#view-knowledge input[type=search]', 'cochlea');
    const hits = await page.locator('#view-knowledge .card').count();
    check(`${dev}: knowledge search finds cochlea topics (${hits})`, hits >= 1);
    await page.click('#view-knowledge .card button:has-text("Read more")');
    check(`${dev}: topic opens with references`, await page.locator('#view-knowledge ol li a').count() > 0);
    await shot('11_knowledge_open');
    await page.fill('#view-knowledge input[type=search]', '');
    for (const t of ['Sound and health', 'Research methods']) { await page.click(`#view-knowledge .tabs button:has-text("${t}")`); await shot('12_knowledge_' + t.split(' ')[0]); }
  });

  // ---- Lab with the demonstration study ----
  await step(`${dev}: demonstration study`, async () => {
    await nav('lab');
    await page.evaluate(() => window.__psl.go('lab'));
    const demoBtn = page.locator('#view-lab button:has-text("demonstration")');
    if (await demoBtn.count()) await demoBtn.first().click(); else { await page.click('#view-lab button[aria-label*="project"]'); await page.click('.menu button:has-text("demonstration")'); }
    await page.waitForFunction(() => /Analysing/.test(document.querySelector('#view-lab').textContent), null, { timeout: 120000 });
    await page.waitForFunction(() => !/Analysing \d+ of/.test(document.querySelector('#view-lab').textContent), null, { timeout: 300000 });
    const rows = await page.locator('#view-lab table.data tbody tr').count();
    check(`${dev}: demo study built and analysed (${rows} rows)`, rows >= 18);
    await shot('13_lab_dataset');
    const ana = page.locator('#view-lab select').filter({ has: page.locator('option[value="pca"]') });
    const EXPECT = { corr: 'All pairs, strongest first', scatter: 'Linear regression', groups: 'Kruskal-Wallis (rank)', pca: 'Explained variance by component', describe: 'Descriptive statistics' };
    for (const a of ['corr', 'scatter', 'groups', 'pca', 'describe']) {
      await ana.selectOption(a); await page.waitForTimeout(1500);
      const bad = await page.locator('#view-lab .notice.bad').count();
      const shown = await page.waitForFunction((t) => document.querySelector('#view-lab').textContent.includes(t), EXPECT[a], { timeout: 60000 }).then(() => true, () => false);
      check(`${dev}: statistics "${a}" shows its result (${EXPECT[a]})`, shown, shown ? '' : (await page.locator('#view-lab .notice').allTextContents()).join(' | ').slice(0, 600) + ' || controls: ' + ((await page.locator('#view-lab button:has-text("Variables")').allTextContents()).join(',')));
      check(`${dev}: statistics "${a}" ran without error`, bad === 0, bad ? await page.locator('#view-lab .notice.bad').first().textContent() : '');
      if (a === 'corr') await siteShot('#view-lab canvas', 'phone-lab');
      await page.locator('#view-lab h2').last().scrollIntoViewIfNeeded().catch(() => {}); await shot('14_stats_' + a);
    }
    const rep = await dl(() => page.click('#view-lab button:has-text("HTML report")'), 'report.html');
    const html = readFileSync(rep, 'utf8');
    check(`${dev}: HTML report made (${(html.length / 1024).toFixed(0)} KB) with all sections`, ['Research objective', 'Experimental methodology', 'Descriptive statistics', 'Correlation analysis', 'Regression analysis', 'Group comparisons', 'Statistical interpretation', 'Scientific limitations', 'Analysis settings', 'References'].every((s) => html.includes(s)));
    const ds = await dl(() => page.click('#view-lab button:has-text("Dataset CSV")'), 'dataset.csv');
    check(`${dev}: dataset CSV export`, readFileSync(ds, 'utf8').split('\n').length >= 19);
    // open the report
    const rp = await ctx.newPage(); const errs = []; rp.on('pageerror', (e) => errs.push(e.message));
    await rp.goto('file://' + process.cwd() + '/' + rep); await rp.waitForTimeout(800);
    await rp.screenshot({ path: `${OUT}/shots/${dev}_15_report_top.png` });
    await rp.locator('#explore').scrollIntoViewIfNeeded(); await rp.selectOption('#ex-y', { index: 3 }); await rp.waitForTimeout(300);
    const read = await rp.textContent('#ex-read');
    check(`${dev}: report opens on its own, explorer works`, errs.length === 0 && /Pearson r/.test(read), errs.join('; ') || read);
    await rp.screenshot({ path: `${OUT}/shots/${dev}_16_report_explore.png` });
    if (dev === 'tablet') await rp.screenshot({ path: `${OUT}/shots/${dev}_17_report_full.png`, fullPage: true });
    await rp.close();
  });
  await step(`${dev}: human-response CSV import`, async () => {
    writeFileSync('/tmp/ratings.csv', 'recording,Pleasantness\nrain_light.wav,6\nbirds_chorus.wav,7\nmachine_drill.wav,2\ntraffic_heavy.wav,2\nwind_soft.wav,5\n');
    await page.setInputFiles('#view-lab input[type=file][accept*="csv"]', '/tmp/ratings.csv');
    await page.waitForTimeout(800); await shot('18_csv_import_sheet');
    const prim = page.locator('.sheet button.primary'); if (await prim.count()) await prim.click();
    await page.waitForTimeout(1500);
    const txt = await page.textContent('#view-lab');
    check(`${dev}: CSV of ratings imported as a variable`, /Pleasantness/.test(txt));
    await shot('19_after_import');
    await page.setInputFiles('#view-lab input[type=file][accept*="csv"]', 'samples/datasets/human-responses-template.csv');
    await page.waitForTimeout(600);
    const prim2 = page.locator('.sheet button.primary'); if (await prim2.count()) await prim2.click();
    const toastTxt = await page.locator('.toast').last().textContent({ timeout: 5000 }).catch(() => '');
    await page.waitForTimeout(1200);
    check(`${dev}: sample template samples/datasets/human-responses-template.csv imports (${toastTxt.trim()})`, /Imported 20 rows/.test(toastTxt) && /heart_rate_bpm/.test(await page.textContent('#view-lab')), toastTxt);
  });

  // ---- Projects ----
  await step(`${dev}: projects`, async () => {
    await nav('projects'); await page.waitForSelector('#view-projects .list-item');
    await shot('20_projects');
    await page.click('#view-projects .list-item button[aria-label^="More"]');
    const z = await dl(() => page.click('.menu button:has-text("ZIP")'), 'project.zip');
    const b = readFileSync(z); check(`${dev}: project ZIP export (${(b.length / 1e6).toFixed(1)} MB)`, b[0] === 0x50 && b[1] === 0x4b);
    await page.setInputFiles('#view-projects input[type=file]', z); await page.waitForTimeout(4000);
    const n = await page.locator('#view-projects .list-item').count();
    check(`${dev}: project ZIP import adds a project (${n} listed)`, n >= 2);
  });

  // ---- Settings ----
  await step(`${dev}: calibration offset`, async () => {
    await nav('settings');
    await page.click('#view-settings button:has-text("Enter an offset by hand")');
    await page.fill('.sheet input[type=number]', '100'); await page.fill('.sheet input[type=text]', 'Test offset');
    await page.click('.sheet button.primary'); await page.waitForTimeout(800);
    const chip = await page.textContent('header');
    check(`${dev}: calibration profile with an offset typed by hand becomes active (${(chip.match(/Calibrated [+\u2212-]?[\d.]+ dB/) || [''])[0]})`, /Calibrated \+100\.0 dB/.test(chip), chip);
    await nav('live'); await page.click('#view-live button:has-text("Start")'); await page.waitForTimeout(2500);
    const big = await page.textContent('#view-live .big-readout');
    check(`${dev}: live level is shown in dB SPL when calibrated (${big.replace(/\s+/g, ' ').trim()})`, /dB SPL/.test(big), big);
    await shot('23_live_calibrated');
    await page.click('#view-live button[aria-label="Stop"]'); await page.waitForTimeout(500);
    await nav('settings');
    await page.click('#view-settings button:has-text("Delete profile")');
    await page.click('.sheet button.danger, .sheet button:has-text("Delete")'); await page.waitForTimeout(800);
    const chip2 = await page.textContent('header');
    check(`${dev}: deleting the profile returns to uncalibrated (dBFS)`, /Uncalibrated/.test(chip2), chip2);
  });
  await step(`${dev}: settings`, async () => {
    await nav('settings'); await shot('21_settings');
    const theme = page.locator('#view-settings select').filter({ has: page.locator('option[value="light"]') });
    await theme.selectOption('light'); await page.waitForTimeout(300);
    check(`${dev}: light theme`, await page.evaluate(() => document.documentElement.dataset.theme) === 'light');
    for (const v of ['live', 'file', 'lab', 'knowledge', 'settings']) { await nav(v); await shot('22_light_' + v); }
    await theme.selectOption('dark');
  });
  if (dev === 'tablet') await step('benchmark in the browser', async () => {
    await nav('settings');
    const p = await dl(async () => { await page.click('#view-settings button:has-text("benchmark")'); await page.waitForSelector('#view-settings button:has-text("Save benchmark")', { timeout: 240000 }); await page.click('#view-settings button:has-text("Save benchmark")'); }, 'benchmark.json', 300000);
    const B = JSON.parse(readFileSync(p, 'utf8')); log.benchmark = B;
    check('browser benchmark ran (WebAssembly in headless Chromium on the CI runner)', !!B.results, JSON.stringify(B.results).slice(0, 300));
    await shot('23_benchmark');
  });
  await ctx.close();
}

// ---- offline (service worker) needs https or localhost: localhost counts as secure
await step('offline after first visit', async () => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
  const page = await ctx.newPage();
  await page.goto(BASE); await page.waitForSelector('body[data-ready="1"]');
  const reg = await page.evaluate(async () => { if (!('serviceWorker' in navigator)) return 'no sw'; await navigator.serviceWorker.register('sw.js'); const r = await navigator.serviceWorker.ready; return r.active ? 'active' : 'none'; });
  await page.waitForTimeout(3000);
  await ctx.setOffline(true);
  await page.reload(); await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  check('web app reloads and starts with the network off', true, reg);
  await ctx.close();
});

await browser.close(); srv.close();
log.finished = new Date().toISOString();
log.summary = { pass: log.checks.filter((c) => c.result === 'PASS').length, fail: log.checks.filter((c) => c.result === 'FAIL').length, page_errors: log.errors.length };
writeFileSync(`${OUT}/e2e-results.json`, JSON.stringify(log, null, 1));
console.log('SUMMARY', JSON.stringify(log.summary)); if (log.errors.length) console.log('ERRORS', log.errors.slice(0, 30).join('\n'));
process.exitCode = log.summary.fail || log.errors.length ? 1 : 0;
