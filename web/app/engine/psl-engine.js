// Loads the WebAssembly build of the shared C engine and exposes the same
// single entry point (psl_dispatch) that the Android app reaches through JNI.
export const OP = {
  VERSION: 0, DECODE_OPEN: 1, DECODE_CLOSE: 2, ANALYZE: 3, INFO: 4, LIVE_CREATE: 5, LIVE_FEED: 6,
  LIVE_SNAPSHOT: 7, LIVE_RESET: 8, LIVE_DESTROY: 9, STATS_DESCRIBE: 10, STATS_CORR: 11,
  STATS_REGRESS: 12, STATS_GROUPS: 13, STATS_PCA: 14, SIGNAL: 15, GET_BYTES: 16, BENCH: 17, WAV_ENCODE: 18,
};

export async function createEngine(wasmBytes, onProgress) {
  let mem;
  const imports = {
    env: { js_progress: (f) => { if (onProgress) onProgress(f); } },
    wasi_snapshot_preview1: {
      clock_time_get: (id, prec, out) => {
        const ns = BigInt(Math.round((globalThis.performance ? performance.now() : Date.now()) * 1e6));
        new DataView(mem.buffer).setBigUint64(out, ns, true);
        return 0;
      },
    },
  };
  const { instance } = await WebAssembly.instantiate(wasmBytes, imports);
  const ex = instance.exports;
  mem = ex.memory;
  ex._initialize();
  ex.psl_init();
  const dec = new TextDecoder();
  function call(op, handle = 0, args = [], data = null) {
    const na = args.length;
    let pa = 0, pd = 0;
    if (na) { pa = ex.malloc(na * 8); new Float64Array(mem.buffer, pa, na).set(args); }
    let nd = 0;
    if (data) {
      const u8 = data instanceof Uint8Array ? data : new Uint8Array(data.buffer || data, data.byteOffset || 0, data.byteLength);
      nd = u8.byteLength;
      pd = ex.malloc(nd || 1);
      if (!pd) { if (pa) ex.free(pa); return { ok: false, error: 'out of memory: file too large for the browser engine' }; }
      new Uint8Array(mem.buffer, pd, nd).set(u8);
    }
    const pr = ex.psl_dispatch(op, BigInt(handle), pa, na, pd, nd);
    if (pa) ex.free(pa);
    if (pd) ex.free(pd);
    const bytes = new Uint8Array(mem.buffer, pr);
    let end = 0;
    while (bytes[end] !== 0) end++;
    const s = dec.decode(bytes.subarray(0, end));
    ex.psl_free(pr);
    return JSON.parse(s);
  }
  return { call, memoryBytes: () => mem.buffer.byteLength };
}
