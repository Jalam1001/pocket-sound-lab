// Microphone input for live measurement, recording and calibration.
// Android app: AudioRecord in native code feeds the C live analyser directly
// and pushes snapshots here. Browser: getUserMedia + AudioWorklet feed the
// WebAssembly live analyser. In both, automatic gain control, noise
// suppression and echo cancellation are switched off where the platform
// allows, and the settings actually granted are reported.
import { S } from './app.js';
import { OP } from './engine.js';
import { nativePermission } from './util.js';

export class Mic {
  constructor() { this.running = false; this.paused = false; this.config = null; }
  async start({ fft = 4096, updateHz = 10, record = false, recordSeconds = 0, onSnap, onAutoStop, cal = null, engine = 'native' }) {
    this.onSnap = onSnap; this.onAutoStop = onAutoStop; this.record = record; this.recordSeconds = recordSeconds;
    const calOff = cal ? cal.offset : 0, calOn = cal ? 1 : 0;
    const pArr = [fft, S.settings.window, 0.5, S.settings.fmin, S.settings.fmax, 0, 0, 0, 400, -60, 50, 2000, calOff, calOn, 256];
    if (window.PSLNative && window.PSLNative.micStart && engine !== 'wasm') {
      const obj = (x) => (typeof x === 'string' ? JSON.parse(x) : x);
      window.__pslLive = (snap) => { if (this.onSnap && !this.paused) this.onSnap(obj(snap)); };
      window.__pslLiveStopped = (json) => { const r = obj(json); if (this.onAutoStop) this.onAutoStop(r); };
      const req = JSON.stringify({ params: pArr, updateMs: Math.round(1000 / updateHz), record, recordSeconds });
      let r = JSON.parse(window.PSLNative.micStart(req));
      if (!r.ok && r.needPermission) {
        if (!(await nativePermission('mic'))) throw Object.assign(new Error('permission refused'), { name: 'NotAllowedError' });
        r = JSON.parse(window.PSLNative.micStart(req));
      }
      if (!r.ok) throw new Error(r.error || 'microphone could not start');
      this.native = true; this.running = true; this.config = r.config;
      return this.config;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('this browser has no microphone access (it needs HTTPS)');
    const want = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 };
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: want, video: false });
    const track = this.stream.getAudioTracks()[0];
    const ts = track.getSettings ? track.getSettings() : {};
    this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    await this.ctx.audioWorklet.addModule(new URL('./capture-worklet.js', import.meta.url));
    this.src = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, 'psl-capture', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
    this.src.connect(this.node);
    const fs = this.ctx.sampleRate;
    const c = await S.eng.call(OP.LIVE_CREATE, 0, [fs, 1 / updateHz, ...pArr]);
    if (!c.ok) throw new Error(c.error);
    this.lh = c.handle; this.fs = fs; this.chunks = []; this.recFrames = 0;
    this.config = {
      source: 'Web Audio getUserMedia', sample_rate: fs, device_rate: ts.sampleRate || null, channels: 1,
      echo_cancellation: ts.echoCancellation ?? 'not reported', noise_suppression: ts.noiseSuppression ?? 'not reported', auto_gain: ts.autoGainControl ?? 'not reported',
      device: track.label || 'default microphone', encoding: '32-bit float',
      note: ts.sampleRate && ts.sampleRate !== fs ? `The browser resamples the microphone from ${ts.sampleRate} Hz to ${fs} Hz.` : '',
    };
    this.queue = Promise.resolve();
    this.node.port.onmessage = (ev) => {
      if (this.paused) return;
      const f32 = ev.data;
      if (this.record) {
        this.chunks.push(f32); this.recFrames += f32.length;
        if (this.recordSeconds > 0 && this.recFrames >= this.recordSeconds * fs) { this.record = false; if (this.onAutoStop) this.onAutoStop({ recordFull: true }); }
      }
      this.queue = this.queue.then(() => S.eng.call(OP.LIVE_FEED, this.lh, [], new Uint8Array(f32.buffer)));
    };
    this.running = true;
    this.timer = setInterval(async () => {
      if (this.paused) return;
      await this.queue;
      const snap = await S.eng.call(OP.LIVE_SNAPSHOT, this.lh);
      if (this.onSnap && this.running) this.onSnap(snap);
    }, 1000 / updateHz);
    return this.config;
  }
  pause(on) {
    this.paused = on;
    if (this.native) window.PSLNative.micPause(on);
  }
  async reset() {
    if (this.native) { window.PSLNative.micReset(); return; }
    if (this.lh) { await this.queue; await S.eng.call(OP.LIVE_RESET, this.lh); }
  }
  // Stops and returns the recording as WAV bytes (or null).
  async stop() {
    if (!this.running && !this.native && !this.stream) return null;
    this.running = false;
    if (this.native) {
      const r = JSON.parse(window.PSLNative.micStop());
      this.native = false;
      if (r.url) { const b = new Uint8Array(await (await fetch(r.url)).arrayBuffer()); return { bytes: b, rate: r.rate, seconds: r.seconds, format: r.format || 'PCM' }; }
      return null;
    }
    clearInterval(this.timer);
    try { this.src.disconnect(); this.node.disconnect(); } catch { /* ignore */ }
    this.stream.getTracks().forEach((t) => t.stop());
    await this.ctx.close().catch(() => {});
    await this.queue;
    if (this.lh) await S.eng.call(OP.LIVE_DESTROY, this.lh);
    this.lh = 0; this.stream = null;
    if (!this.chunks || !this.chunks.length) return null;
    const out = { bytes: wavFloat32(this.chunks, this.fs), rate: this.fs, seconds: this.recFrames / this.fs, format: '32-bit float' };
    this.chunks = [];
    return out;
  }
}
function wavFloat32(chunks, fs) {
  const n = chunks.reduce((a, c) => a + c.length, 0), b = new ArrayBuffer(44 + n * 4), v = new DataView(b);
  const str = (o, s) => { for (let i = 0; i < 4; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, 1, true);
  v.setUint32(24, fs, true); v.setUint32(28, fs * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 32, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  let o = 44;
  for (const c of chunks) { new Float32Array(b, o, c.length).set(c); o += c.length * 4; }
  return new Uint8Array(b);
}
