// Web Worker that hosts the WebAssembly engine.
import { createEngine, OP } from '../engine/psl-engine.js';
let current = 0;
const eng = await createEngine(await (await fetch(new URL('../engine/psl.wasm', import.meta.url))).arrayBuffer(),
  (f) => postMessage({ type: 'progress', id: current, f }));
postMessage({ type: 'ready', version: eng.call(OP.VERSION) });
self.onmessage = (ev) => {
  if (ev.data && ev.data.type === 'mem') { postMessage({ type: 'mem', id: ev.data.id, bytes: eng.memoryBytes() }); return; }
  const { id, op, handle, args, data } = ev.data;
  current = id;
  try {
    const result = eng.call(op, handle, args || [], data ? new Uint8Array(data) : null);
    postMessage({ type: 'result', id, result });
  } catch (e) {
    postMessage({ type: 'error', id, error: String(e && e.message || e) });
  }
};
