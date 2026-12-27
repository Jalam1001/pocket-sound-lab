// Application shell: navigation, settings, calibration state and engine.
import { ICON, LOGO } from './icons.js';
import { getEngine, OP, isAndroidApp } from './engine.js';
import { db, setting, saveSetting } from './db.js';
import { $, h, toast } from './util.js';

export const APP_VERSION = '0.1.0';
export const DEFAULTS = {
  theme: 'dark', size: 'normal', fft: 4096, window: 1, overlap: 0.5, channel: 0, fmin: 20, fmax: 0,
  pitchMin: 50, pitchMax: 2000, silenceDb: -60, vizCols: 800, specRows: 512, engine: 'native',
  liveFft: 4096, liveRate: 10, recordLen: 30, freqLog: true, activeCal: null, saveTo: 'downloads',
};
export const S = { settings: { ...DEFAULTS }, cal: null, eng: null, views: {}, current: null, android: isAndroidApp };

const TITLES = { live: 'Live Sound', file: 'File Analysis', lab: 'Research Laboratory', projects: 'Saved Projects', knowledge: 'Knowledge Database', settings: 'Settings and Calibration' };
const NAV = [['live', 'Live'], ['file', 'Files'], ['lab', 'Lab'], ['projects', 'Projects'], ['knowledge', 'Knowledge'], ['settings', 'Settings']];

// Parameter array for psl_dispatch(ANALYZE). Order: docs/ENGINE-API.md.
// over.cal: a calibration profile to apply (only for recordings made with it).
export function params(over = {}) {
  const s = { ...S.settings, ...over };
  const cal = over.cal || null;
  const a = [s.fft, s.window, s.overlap, s.fmin, s.fmax, s.channel, over.segStart || 0, over.segEnd || 0, s.vizCols, s.silenceDb,
    s.pitchMin, s.pitchMax, cal ? cal.offset : 0, cal ? 1 : 0, s.specRows];
  const bands = s.customBands || [];
  a.push(bands.length);
  for (const [lo, hi] of bands) a.push(lo, hi);
  return a;
}
export function paramsRecord(over = {}) {
  const s = { ...S.settings, ...over };
  return { fft_size: s.fft, window: ['rectangular', 'hann', 'hamming', 'blackman', 'blackmanharris', 'flattop'][s.window], overlap: s.overlap, fmin: s.fmin, fmax: s.fmax || 'Nyquist', channel: ['mono mix', 'left', 'right'][s.channel], silence_db: s.silenceDb, pitch_min: s.pitchMin, pitch_max: s.pitchMax, segment: [over.segStart || 0, over.segEnd || 0] };
}

export function applyTheme() {
  document.documentElement.dataset.theme = S.settings.theme;
  document.documentElement.dataset.size = S.settings.size;
  document.querySelector('meta[name="theme-color"]').content = S.settings.theme === 'light' ? '#ffffff' : '#05080c';
  if (window.PSLNative && window.PSLNative.setDarkBars) window.PSLNative.setDarkBars(S.settings.theme !== 'light');
}
export async function setSettings(patch) {
  Object.assign(S.settings, patch);
  await saveSetting('settings', S.settings);
  if ('theme' in patch || 'size' in patch) applyTheme();
  if ('engine' in patch) { S.eng = getEngine(S.settings.engine); await S.eng.ready; document.dispatchEvent(new CustomEvent('psl-engine')); }
}
export function updateCalChip() {
  const chip = $('#calchip');
  const on = !!S.cal;
  chip.className = 'chip ' + (on ? 'good' : 'warn');
  chip.lastElementChild.textContent = on ? `Calibrated ${S.cal.offset >= 0 ? '+' : ''}${S.cal.offset.toFixed(1)} dB` : 'Uncalibrated';
}
export function go(view) {
  for (const [k] of NAV) {
    $('#view-' + k).classList.toggle('active', k === view);
    const b = $(`#nav button[data-v="${k}"]`);
    if (k === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  $('#brand h1').textContent = TITLES[view];
  S.current = view;
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
  const v = S.views[view];
  if (v && v.show) v.show();
  window.scrollTo(0, 0);
}

// Flexbox gap arrived in Chrome 84; older WebViews (Android 80-83) get margins instead.
function flexGapFallback() {
  const d = document.createElement('div');
  d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
  d.append(document.createElement('div'), document.createElement('div'));
  document.body.append(d); const ok = d.scrollHeight === 1; d.remove();
  if (!ok) document.documentElement.classList.add('no-flex-gap');
}
async function boot() {
  flexGapFallback();
  S.settings = { ...DEFAULTS, ...(await setting('settings', {})) };
  applyTheme();
  if (S.settings.activeCal) S.cal = (await db.get('calibrations', S.settings.activeCal)) || null;
  $('#brand').innerHTML = `${LOGO}<div style="min-width:0"><h1></h1><div class="sub">Pocket Sound Lab ${APP_VERSION}</div></div>`;
  const nav = $('#nav');
  for (const [k, l] of NAV) nav.append(h('button', { 'data-v': k, onclick: () => go(k), html: `<span class="ind"></span>${ICON[k]}<span>${l}</span>` }));
  $('#calchip').addEventListener('click', () => go('settings'));
  updateCalChip();
  S.eng = getEngine(S.settings.engine);
  try { await S.eng.ready; } catch (e) { toast('Engine failed to load: ' + e.message, 8000); }
  const mods = await Promise.all(['live', 'files', 'lab', 'projects', 'knowledge', 'settings'].map((m) => import(`./views/${m}.js`)));
  const ids = ['live', 'file', 'lab', 'projects', 'knowledge', 'settings'];
  mods.forEach((m, i) => { S.views[ids[i]] = m; m.init($('#view-' + ids[i])); });
  const start = (location.hash || '').slice(1);
  go(TITLES[start] ? start : 'live');
  if ('serviceWorker' in navigator && !isAndroidApp && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  window.__psl = { S, go };
  document.body.dataset.ready = '1';
}
// Android back button: close a dialog or menu first, then go back to Live.
window.__pslBack = () => {
  const sh = document.querySelector('.sheet-backdrop, .menu.popup');
  if (sh) { sh.remove(); return true; }
  if (S.current && S.current !== 'live') { go('live'); return true; }
  return false;
};
// Files opened in Pocket Sound Lab from another Android app.
window.__pslOpenUrl = async (url, name) => {
  try {
    await new Promise((r) => { const t = () => (document.body.dataset.ready ? r() : setTimeout(t, 100)); t(); });
    const b = new Uint8Array(await (await fetch(url)).arrayBuffer());
    const { openBytes } = await import('./audio.js');
    const it = await openBytes(name, b);
    await S.views.file.openItem(it);
  } catch (e) { toast('Could not open ' + name + ': ' + e.message, 6000); }
};
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (TITLES[v] && v !== S.current) go(v); });
boot();
export { OP };
