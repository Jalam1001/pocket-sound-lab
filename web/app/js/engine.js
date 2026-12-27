// One asynchronous interface to the shared C engine.
//  - In the Android app, calls go to the native C library through the
//    PSLNative JavaScript bridge (JNI), unless the user picked WebAssembly.
//  - In a browser, calls go to the WebAssembly build running in a Web Worker,
//    so long analyses never block the screen.
// Both run the same psl_dispatch() with the same arguments.
import { OP } from '../engine/psl-engine.js';
export { OP };

const hasNative = typeof window !== 'undefined' && !!window.PSLNative;

function b64FromBytes(u8) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(s);
}

class WorkerEngine {
  constructor() { this.kind = 'wasm'; this.label = 'WebAssembly'; this._start(); }
  _start() {
    this.w = new Worker(new URL('./engine-worker.js', import.meta.url), { type: 'module' });
    this.seq = 0; this.pending = new Map(); this.epoch = (this.epoch || 0) + 1;
    this.ready = new Promise((res, rej) => {
      this._readyRes = res;
      this.w.onerror = (e) => rej(new Error('engine failed to start: ' + (e.message || e)));
    });
    this.w.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === 'ready') { this.version = m.version; this._readyRes(); return; }
      const p = this.pending.get(m.id);
      if (!p) return;
      if (m.type === 'progress') { p.onProgress && p.onProgress(m.f); return; }
      if (m.type === 'mem') { this.pending.delete(m.id); p.res(m.bytes); return; }
      this.pending.delete(m.id);
      if (m.type === 'error') p.rej(new Error(m.error)); else p.res(m.result);
    };
  }
  async call(op, handle = 0, args = [], data = null, opts = {}) {
    await this.ready;
    const id = ++this.seq;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej, onProgress: opts.onProgress });
      const msg = { id, op, handle, args };
      if (data) {
        const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
        const copy = u8.slice();
        msg.data = copy.buffer;
        this.w.postMessage(msg, [copy.buffer]);
      } else this.w.postMessage(msg);
    });
  }
  async memoryBytes() { await this.ready; const id = ++this.seq; return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.w.postMessage({ type: 'mem', id }); }); }
  // Cancelling a computation inside WebAssembly is done by restarting the
  // worker; open files are reopened on demand from their stored bytes.
  cancel() {
    this.w.terminate();
    for (const p of this.pending.values()) p.rej(Object.assign(new Error('cancelled'), { cancelled: true }));
    this._start();
  }
}

class NativeEngine {
  constructor() {
    this.kind = 'native'; this.label = 'Native C (Android NDK)'; this.epoch = 1;
    this.seq = 0; this.pending = new Map();
    // The app calls __pslNativeResolve(id) when a result is ready; the JSON is
    // then fetched with take(), which avoids passing megabytes through script.
    window.__pslNativeResolve = (id) => {
      const p = this.pending.get(id);
      const json = window.PSLNative.take(id);
      if (!p) return;
      this.pending.delete(id);
      try { p.res(JSON.parse(json)); } catch (e) { p.rej(e); }
    };
    window.__pslNativeProgress = (id, f) => { const p = this.pending.get(id); if (p && p.onProgress) p.onProgress(f); };
    this.ready = Promise.resolve();
  }
  async call(op, handle = 0, args = [], data = null, opts = {}) {
    const id = ++this.seq;
    let dataId = '';
    if (data) {
      const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
      dataId = 'd' + id;
      window.PSLNative.dataBegin(dataId);
      const CH = 3 * 256 * 1024; // multiple of 3 keeps base64 chunks independent
      for (let i = 0; i < u8.length; i += CH) window.PSLNative.dataAppend(dataId, b64FromBytes(u8.subarray(i, i + CH)));
    }
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej, onProgress: opts.onProgress });
      window.PSLNative.callAsync(id, op, String(handle), JSON.stringify(args.map((v) => (Number.isFinite(v) ? v : null))), dataId);
    });
  }
  cancel() { window.PSLNative.cancel(); }
}

// Used only if Web Workers cannot start (some embedded browsers): the same
// WebAssembly engine on the page itself. Long analyses then pause the screen.
class PageEngine {
  constructor() {
    this.kind = 'wasm'; this.label = 'WebAssembly (no worker)'; this.epoch = 1; this._p = null;
    this.ready = (async () => {
      const { createEngine } = await import('../engine/psl-engine.js');
      const bytes = await (await fetch(new URL('../engine/psl.wasm', import.meta.url))).arrayBuffer();
      this.eng = await createEngine(bytes, (f) => this._p && this._p(f));
    })();
  }
  async call(op, handle = 0, args = [], data = null, opts = {}) {
    await this.ready; this._p = opts.onProgress;
    await new Promise((r) => setTimeout(r, 0));
    return this.eng.call(op, handle, args, data ? (data instanceof Uint8Array ? data : new Uint8Array(data)) : null);
  }
  async memoryBytes() { await this.ready; return this.eng.memoryBytes(); }
  cancel() { /* cannot interrupt work on the page thread */ }
}
function wasmEngine() {
  const w = new WorkerEngine();
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('worker timeout')), 8000));
  const fallback = new Promise((res) => {
    Promise.race([w.ready, timeout]).then(() => res(w), () => { try { w.w.terminate(); } catch { /* ignore */ } const p = new PageEngine(); p.ready.then(() => res(p)); });
  });
  // a proxy that becomes whichever engine started
  const proxy = { kind: 'wasm', label: 'WebAssembly', epoch: 1 };
  proxy.ready = fallback.then((e) => { proxy.impl = e; proxy.label = e.label; });
  proxy.call = async (...a) => { await proxy.ready; const r = await proxy.impl.call(...a); proxy.epoch = proxy.impl.epoch; return r; };
  proxy.memoryBytes = async () => { await proxy.ready; return proxy.impl.memoryBytes ? proxy.impl.memoryBytes() : null; };
  proxy.cancel = () => { if (proxy.impl) { proxy.impl.cancel(); proxy.epoch = proxy.impl.epoch; } };
  Object.defineProperty(proxy, 'epoch', { get: () => (proxy.impl ? proxy.impl.epoch : 1), set: () => {} });
  return proxy;
}

const pool = {};
export function engineChoices() {
  return hasNative ? [['native', 'Native C (Android NDK)'], ['wasm', 'WebAssembly (in this app)']] : [['wasm', 'WebAssembly']];
}
export function getEngine(pref) {
  const want = hasNative && pref !== 'wasm' ? 'native' : 'wasm';
  if (!pool[want]) pool[want] = want === 'native' ? new NativeEngine() : wasmEngine();
  return pool[want];
}
export const isAndroidApp = hasNative;
