// Local storage in IndexedDB. Nothing leaves the device.
// Stores: projects, recordings (original file bytes + metadata), results
// (analysis outputs), calibrations, settings.
const NAME = 'pocket-sound-lab', VERSION = 1;
let dbp = null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('recordings')) { const s = d.createObjectStore('recordings', { keyPath: 'id' }); s.createIndex('project', 'projectId'); }
      if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio');
      if (!d.objectStoreNames.contains('results')) { const s = d.createObjectStore('results', { keyPath: 'id' }); s.createIndex('recording', 'recordingId'); }
      if (!d.objectStoreNames.contains('calibrations')) d.createObjectStore('calibrations', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('settings')) d.createObjectStore('settings');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function tx(store, mode, fn) {
  return open().then((d) => new Promise((res, rej) => {
    const t = d.transaction(store, mode), s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then((v) => { out = v; });
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('storage transaction aborted (the device may be out of space)'));
  }));
}
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const db = {
  get: (store, key) => tx(store, 'readonly', (s) => req(s.get(key))),
  put: (store, value, key) => tx(store, 'readwrite', (s) => req(key === undefined ? s.put(value) : s.put(value, key))),
  del: (store, key) => tx(store, 'readwrite', (s) => req(s.delete(key))),
  all: (store) => tx(store, 'readonly', (s) => req(s.getAll())),
  byIndex: (store, index, key) => tx(store, 'readonly', (s) => req(s.index(index).getAll(key))),
  clearAll: async () => { for (const s of ['projects', 'recordings', 'audio', 'results', 'calibrations', 'settings']) await tx(s, 'readwrite', (st) => req(st.clear())); },
  async estimate() { try { return await navigator.storage.estimate(); } catch { return null; } },
};
export function uid(prefix) {
  const r = crypto.getRandomValues(new Uint8Array(6));
  return prefix + '-' + Date.now().toString(36) + '-' + Array.from(r, (b) => b.toString(16).padStart(2, '0')).join('');
}
export async function setting(key, fallback) { const v = await db.get('settings', key); return v === undefined ? fallback : v; }
export async function saveSetting(key, v) { await db.put('settings', v, key); }
