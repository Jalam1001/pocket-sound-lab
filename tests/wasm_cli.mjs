// Same commands as tools/psl_cli.c, but running the WebAssembly engine in
// Node.js, so tests/validate.py can check the browser build with the same
// files and settings as the native build.
import { readFileSync, writeFileSync } from 'node:fs';
import { createEngine, OP } from '../web/app/engine/psl-engine.js';
const here = new URL('.', import.meta.url);
const eng = await createEngine(readFileSync(new URL('../web/app/engine/psl.wasm', here)));
const [cmd, ...a] = process.argv.slice(2);
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
function csv(path) {
  const rows = readFileSync(path, 'utf8').split(/\r?\n/).filter((l) => l.length).map((l) => l.split(',').map((v) => (v === '' || /^nan$/i.test(v) ? NaN : Number(v))));
  return rows;
}
if (cmd === 'analyze' || cmd === 'info') {
  const o = eng.call(OP.DECODE_OPEN, 0, [], readFileSync(a[0]));
  if (!o.ok || cmd === 'info') { out(o); process.exit(o.ok ? 0 : 1); }
  out(eng.call(OP.ANALYZE, o.handle, a.slice(1).map(Number)));
} else if (cmd === 'gen') {
  const args = [...a.slice(0, 5), ...a.slice(6)].map(Number);
  const o = eng.call(OP.SIGNAL, 0, args);
  const b = eng.call(OP.GET_BYTES, o.handle);
  writeFileSync(a[5], Buffer.from(b.b64, 'base64'));
} else if (cmd === 'stats') {
  const [op, file, ...opt] = a;
  const R = csv(file), n = R.length, p = R[0].length, flat = R.flat();
  const o = opt.map(Number);
  if (op === 'describe') out(eng.call(OP.STATS_DESCRIBE, 0, flat));
  else if (op === 'corr') out(eng.call(OP.STATS_CORR, 0, [n, p, o[0] || 0, o[1] || 0, o[2] || 0, o[3] || 0, ...flat]));
  else if (op === 'regress' || op === 'groups') out(eng.call(op === 'regress' ? OP.STATS_REGRESS : OP.STATS_GROUPS, 0, [n, o[0] || 0, ...R.map((r) => r[0]), ...R.map((r) => r[1])]));
  else if (op === 'pca') out(eng.call(OP.STATS_PCA, 0, [n, p, o.length ? o[0] : 1, ...flat]));
} else if (cmd === 'decodebench') {
  out(eng.call(OP.BENCH, 0, [4, 0, Number(a[1] || 10)], readFileSync(a[0])));
} else if (cmd === 'batch') {
  const files = []; let od = 0, an = 0;
  for (const f of a) {
    const b = readFileSync(f); let t0 = performance.now();
    const o = eng.call(OP.DECODE_OPEN, 0, [], b); const t1 = performance.now();
    const r = eng.call(OP.ANALYZE, o.handle, []); const t2 = performance.now();
    eng.call(OP.DECODE_CLOSE, o.handle);
    files.push({ file: f, open_ms: t1 - t0, analyze_ms: t2 - t1, json_bytes: JSON.stringify(r).length }); od += t1 - t0; an += t2 - t1;
  }
  out({ ok: true, files, open_ms: od, analyze_ms: an });
} else if (cmd === 'bench') out(eng.call(OP.BENCH, 0, a.map(Number)));
else if (cmd === 'version') out(eng.call(OP.VERSION));
else { console.error('unknown command'); process.exit(1); }
