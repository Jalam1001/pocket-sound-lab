// Checks the deployed GitHub Pages site from outside: every page and file
// answers, the web app starts with its WebAssembly engine, and it starts
// again with the network off. Usage: node ci/check-live.mjs BASE_URL
import { chromium } from 'playwright';
const BASE = (process.argv[2] || 'https://jalam1001.github.io/pocket-sound-lab/').replace(/\/?$/, '/');
let fails = 0;
const res = (ok, what) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + what); if (!ok) fails++; };
for (const [path, marker] of [['', 'Pocket Sound Lab'], ['app/', 'Pocket Sound Lab'], ['app/engine/psl.wasm', null], ['app/sw.js', 'caches.open'], ['app/manifest.webmanifest', 'Pocket Sound Lab'],
  ['app/knowledge/knowledge.json', 'references'], ['app/samples/index.json', 'rain_light'], ['reports/demo-report.html', 'Demonstration study'], ['img/phone-file.png', null], ['img/phone-lab.png', null]]) {
  const r = await fetch(BASE + path); const b = Buffer.from(await r.arrayBuffer());
  res(r.status === 200 && (!marker || b.toString('utf8').includes(marker)), `${BASE + path} → HTTP ${r.status}, ${b.length} bytes, ${r.headers.get('content-type')}`);
}
const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(BASE + 'app/'); await page.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
const kind = await page.evaluate(() => window.__psl.S.eng.kind);
res(kind === 'wasm' || kind === 'page', `web app starts with the WebAssembly engine (${kind})`);
await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 30000 }).catch(() => page.reload().then(() => page.waitForTimeout(3000)));
const sw = await page.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller));
res(sw, 'service worker controls the page (offline use)');
await ctx.setOffline(true); await page.reload(); const ok = await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 }).then(() => true, () => false);
res(ok, 'web app starts again with the network off');
res(errs.length === 0, `no script errors${errs.length ? ': ' + errs.join('; ') : ''}`);
await browser.close();
console.log(`SUMMARY live site: ${fails} failed`); process.exit(fails ? 1 : 0);
