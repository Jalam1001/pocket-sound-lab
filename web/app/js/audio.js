// Audio items shared by File Analysis and the Research Lab: original bytes,
// decoder handle in the engine, last analysis.
import { S, params, paramsRecord, APP_VERSION } from './app.js';
import { OP } from './engine.js';
import { db } from './db.js';

let nextId = 1;
export class AudioItem {
  constructor(name, bytes, mime) {
    this.id = 'a' + nextId++; this.name = name; this.bytes = bytes; this.mime = mime || guessMime(name);
    this.size = bytes.byteLength; this.handle = 0; this.epoch = -1; this.engKind = null; this.info = null; this.result = null; this.recordingId = null;
  }
  get url() { if (!this._url) this._url = URL.createObjectURL(new Blob([this.bytes], { type: this.mime })); return this._url; }
  release() { if (this._url) URL.revokeObjectURL(this._url); this._url = null; }
}
export function guessMime(name) { return /\.mp3$/i.test(name) ? 'audio/mpeg' : /\.wav$/i.test(name) ? 'audio/wav' : 'application/octet-stream'; }

export async function ensureOpen(item) {
  const e = S.eng;
  if (item.handle && item.epoch === e.epoch && item.engKind === e.kind) return item;
  const r = await e.call(OP.DECODE_OPEN, 0, [], item.bytes);
  if (!r.ok) throw new Error(r.error || 'could not open the file');
  item.handle = r.handle; item.epoch = e.epoch; item.engKind = e.kind; item.info = r.info;
  return item;
}
export async function openBytes(name, bytes, mime) {
  const it = new AudioItem(name, bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), mime);
  await ensureOpen(it);
  return it;
}
export async function closeItem(item) {
  if (item.handle && item.epoch === S.eng.epoch && item.engKind === S.eng.kind) { try { await S.eng.call(OP.DECODE_CLOSE, item.handle); } catch { /* ignore */ } }
  item.handle = 0; item.release();
}
// Analyse an item. over: segStart, segEnd, cal (profile) and setting overrides.
export async function analyze(item, over = {}, onProgress) {
  await ensureOpen(item);
  const t0 = performance.now();
  const res = await S.eng.call(OP.ANALYZE, item.handle, params(over), null, { onProgress });
  const ms = performance.now() - t0;
  if (!res.ok) throw Object.assign(new Error(res.error || 'analysis failed'), { cancelled: !!res.cancelled });
  res.run = {
    analysed_at: new Date().toISOString(), app_version: APP_VERSION, engine: S.eng.label, elapsed_ms: Math.round(ms),
    parameters: paramsRecord(over), parameter_array: params(over), calibration: over.cal ? { profile: over.cal.name, offset_db: over.cal.offset, date: over.cal.date, frequency_hz: over.cal.freq, input: over.cal.input } : null,
  };
  return res;
}
export async function loadRecordingBytes(rec) {
  const b = await db.get('audio', rec.id);
  if (!b) throw new Error('audio for ' + rec.name + ' is missing from storage');
  return new Uint8Array(b);
}
