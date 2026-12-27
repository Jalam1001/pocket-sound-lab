// DOM helpers, dialogs, and saving files (browser download or Android
// Download/SoundLab/ through the app bridge).
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
}
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function toast(msg, ms = 3200) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}
export function sheet(title, body, actions = []) {
  return new Promise((resolve) => {
    const close = (v) => { bd.remove(); resolve(v); };
    const bd = h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === bd) close(null); } },
      h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('h2', {}, title), body,
        h('div', { class: 'row', style: { marginTop: '16px', justifyContent: 'flex-end' } },
          ...actions.map(([label, val, cls]) => h('button', { class: 'btn ' + (cls || ''), onclick: () => close(typeof val === 'function' ? val() : val) }, label)))));
    document.body.append(bd);
    const f = bd.querySelector('input, select, textarea, button'); if (f) f.focus();
  });
}
export async function confirmBox(title, text, yes = 'Yes', danger = false) {
  return (await sheet(title, h('p', {}, text), [['Cancel', false], [yes, true, danger ? 'stop' : 'primary']])) === true;
}
export async function prompt(title, label, value = '') {
  const inp = h('input', { type: 'text', value });
  const r = await sheet(title, h('label', { class: 'field' }, h('span', {}, label), inp), [['Cancel', null], ['OK', () => inp.value, 'primary']]);
  return r === null ? null : String(r).trim();
}
export function menu(anchor, items) {
  document.querySelectorAll('.menu.popup').forEach((m) => m.remove());
  const m = h('div', { class: 'menu popup', role: 'menu' });
  for (const it of items) {
    if (it === '-') { m.append(h('hr')); continue; }
    m.append(h('button', { role: 'menuitem', style: it.danger ? { color: 'var(--bad)' } : null, onclick: () => { m.remove(); it.run(); } }, it.label));
  }
  document.body.append(m);
  const r = anchor.getBoundingClientRect();
  const left = Math.min(window.innerWidth - m.offsetWidth - 8, Math.max(8, r.right - m.offsetWidth));
  let top = r.bottom + 6 + window.scrollY;
  if (r.bottom + m.offsetHeight + 80 > window.innerHeight) top = r.top + window.scrollY - m.offsetHeight - 6;
  m.style.left = left + 'px'; m.style.top = top + 'px';
  setTimeout(() => document.addEventListener('click', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', off); } }), 0);
  const f = m.querySelector('button'); if (f) f.focus();
}
export function bytesToB64(u8) {
  let s = ''; const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(s);
}
export function stamp() { return new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19); }
export function safeName(s) { return String(s || 'file').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'file'; }

// Android permission prompts are answered asynchronously by the app, which
// calls __pslPermission(kind, granted).
const permWait = {};
window.__pslPermission = (kind, granted) => { const r = permWait[kind]; delete permWait[kind]; if (r) r(!!granted); };
export function nativePermission(kind) {
  return new Promise((res) => { permWait[kind] = res; window.PSLNative.requestPermission(kind); });
}

// Save a file. On Android it goes to Download/SoundLab/ (or a folder the
// user picks); in a browser it is downloaded. Existing files are never
// overwritten without asking.
export async function saveFile(name, mime, data, { pick = !!(window.__psl && window.__psl.S.settings.saveTo === 'pick') } = {}) {
  const u8 = typeof data === 'string' ? new TextEncoder().encode(data) : data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : new Uint8Array(data);
  if (window.PSLNative && window.PSLNative.exportBegin) {
    const id = window.PSLNative.exportBegin(name, mime);
    const CH = 3 * 256 * 1024;
    for (let i = 0; i < u8.length; i += CH) window.PSLNative.exportAppend(id, bytesToB64(u8.subarray(i, i + CH)));
    if (pick) return new Promise((res) => { window.__pslExportDone = (json) => { const r = JSON.parse(json); toast(r.ok ? 'Saved' : r.error); res(r); }; window.PSLNative.exportFinishPick(id); });
    let r = JSON.parse(window.PSLNative.exportFinish(id, false));
    if (!r.ok && r.needPermission) {
      if (!(await nativePermission('storage'))) { window.PSLNative.exportDiscard(id); toast('Saving to Download/SoundLab needs storage permission. Use "Save to a folder I choose" instead.', 6000); return { ok: false }; }
      r = JSON.parse(window.PSLNative.exportFinish(id, false));
    }
    if (!r.ok && r.exists) {
      const yes = await confirmBox('Replace file?', `${name} already exists in Download/SoundLab. Replace it?`, 'Replace', true);
      if (!yes) { window.PSLNative.exportDiscard(id); toast('Not saved'); return { ok: false }; }
      r = JSON.parse(window.PSLNative.exportFinish(id, true));
    }
    toast(r.ok ? `Saved to ${r.path}` : r.error, 4500);
    return r;
  }
  if (pick && window.showSaveFilePicker) {
    try {
      const fh = await window.showSaveFilePicker({ suggestedName: name });
      const w = await fh.createWritable(); await w.write(u8); await w.close(); toast('Saved'); return { ok: true };
    } catch (e) { if (e.name === 'AbortError') return { ok: false }; }
  }
  const url = URL.createObjectURL(new Blob([u8], { type: mime }));
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast(`Downloaded ${name}`);
  return { ok: true };
}
export function fmtTime(s) {
  if (!Number.isFinite(s)) return '—';
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
}
export function fmtBytes(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : n >= 1e3 ? (n / 1e3).toFixed(0) + ' kB' : n + ' B'; }
export function csvCell(v) { if (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v))) return ''; const s = String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
export function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
    if (c === '"') q = true;
    else if (c === ',' || c === ';' || c === '\t') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}
