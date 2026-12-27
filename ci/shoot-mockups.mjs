// Renders the static mock-up pages in Chromium and saves PNGs (phone + tablet).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const base = process.argv[2] || 'http://127.0.0.1:8099/web/mockups/index.html';
const out = process.argv[3] || 'evidence/mockups';
mkdirSync(out, { recursive: true });
const views = ['live', 'file', 'lab', 'projects', 'knowledge', 'settings'];
const b = await chromium.launch();
const sizes = [['phone', { width: 412, height: 915 }, 2], ['tablet', { width: 1280, height: 800 }, 1.5]];
for (const [name, vp, dpr] of sizes) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: dpr });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  for (const v of views) for (const theme of (v === 'live' || v === 'file' ? ['dark', 'light'] : ['dark'])) {
    await p.goto(`${base}?view=${v}&theme=${theme}`);
    await p.waitForSelector('body[data-ready="1"]', { timeout: 15000 });
    if (name === 'phone') {
      const H = await p.evaluate(() => document.documentElement.scrollHeight);
      let i = 1;
      for (let y = 0; ; y += vp.height - 160, i++) {
        await p.evaluate(yy => window.scrollTo(0, yy), y); await p.waitForTimeout(150);
        await p.screenshot({ path: `${out}/${name}_${v}_${theme}_${i}.png` });
        if (y + vp.height >= H) break;
      }
    } else await p.screenshot({ path: `${out}/${name}_${v}_${theme}.png` });
    console.log('SHOT', name, v, theme);
  }
  if (errs.length) { console.log('PAGE ERRORS', errs); process.exitCode = 1; }
  await ctx.close();
}
await b.close();
