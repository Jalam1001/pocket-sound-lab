// Research Laboratory: projects of recordings, batch feature extraction,
// custom experimental variables, statistics and research charts.
import { S, go } from '../app.js';
import { ICON } from '../icons.js';
import { h, toast, sheet, menu, prompt, confirmBox, saveFile, safeName, stamp, csvCell, parseCSV, fmtTime } from '../util.js';
import { Chart } from '../charts.js';
import { OP } from '../engine.js';
import { db } from '../db.js';
import { fmt, anyLabel, explain } from '../catalog.js';
import { rsvgBars } from '../report-svg.js';
import { openBytes, analyze, closeItem, loadRecordingBytes } from '../audio.js';
import * as P from '../project.js';

const st = { sort: null, project: null, ds: null, filter: { cat: '', cond: '', part: '' }, analysis: 'corr', method: 1, correction: 3, x: null, y: null, gvar: 'g:category', vars: null, standardize: 1, describeVar: null, lastStats: null, sel: null, cols: null, running: false };
let el = {}, chart, chart2;
const DEFAULT_COLS = ['loudness.integrated_lufs', 'levels.rms_dbfs', 'spectral.centroid_hz', 'spectral.entropy_norm', 'spectral.flatness', 'pitch.f0_median_hz', 'temporal.rhythm_regularity', 'bands.low_high_db'];

export function init(root) {
  el.proj = h('select', { 'aria-label': 'Project', onchange: () => openProject(el.proj.value) });
  el.files = h('input', { type: 'file', multiple: true, accept: '.mp3,.wav,audio/*', class: 'sr', onchange: (e) => addFiles([...e.target.files]) });
  el.csv = h('input', { type: 'file', accept: '.csv,text/csv,text/plain', class: 'sr', onchange: (e) => importCsv(e.target.files[0]) });
  el.prog = h('div');
  el.fcat = h('select', { onchange: () => { st.filter.cat = el.fcat.value; render(); } });
  el.fcond = h('select', { onchange: () => { st.filter.cond = el.fcond.value; render(); } });
  el.fpart = h('select', { onchange: () => { st.filter.part = el.fpart.value; render(); } });
  el.table = h('div', { class: 'table-wrap' });
  el.dsInfo = h('span', { class: 'small muted', style: { fontWeight: 500 } });
  el.anaSel = h('select', { onchange: () => { st.analysis = el.anaSel.value; renderControls(); runStats(); } },
    ...[['corr', 'Correlation matrix'], ['scatter', 'Scatter and regression'], ['groups', 'Compare groups'], ['pca', 'Principal components (PCA)'], ['describe', 'Describe a variable']].map(([v, l]) => h('option', { value: v }, l)));
  el.controls = h('div', { class: 'stack' });
  el.c1 = h('canvas'); el.c2 = h('canvas');
  el.read = h('div', { class: 'readline' }, ' ');
  el.out = h('div', { class: 'stack' });
  el.empty = h('section', { class: 'card' }, h('h2', {}, 'Start a research project'),
    h('p', { style: { margin: '0 0 10px' } }, 'A project holds recordings, the acoustic variables measured from each one, and any measurements you add, such as ratings or heart rate. Everything stays on this device.'),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: createProject, html: `${ICON.plus}New project` }), h('button', { class: 'btn', onclick: demoProject }, 'Open the demonstration study')));
  el.main = h('div', { class: 'stack' },
    h('div', { class: 'row nowrap' }, h('button', { class: 'btn grow', onclick: () => el.files.click(), html: `${ICON.plus}Add files` }), h('button', { class: 'btn primary grow', onclick: () => batch(false) }, 'Analyse all')),
    el.prog,
    h('section', { class: 'card' },
      h('h2', {}, 'Dataset ', el.dsInfo),
      h('div', { class: 'row', style: { marginBottom: '10px', alignItems: 'flex-end' } },
        h('label', { class: 'field' }, h('span', {}, 'Category'), el.fcat), h('label', { class: 'field' }, h('span', {}, 'Condition'), el.fcond), h('label', { class: 'field' }, h('span', {}, 'Participant'), el.fpart),
        h('button', { class: 'btn icon', 'aria-label': 'Add a variable', onclick: addVariable, html: ICON.plus }),
        h('button', { class: 'btn icon', 'aria-label': 'Import measurements from CSV', onclick: () => el.csv.click(), html: ICON.upload }),
        h('button', { class: 'btn icon', 'aria-label': 'Choose columns', onclick: chooseColumns, html: ICON.table })),
      el.table,
      h('p', { class: 'hint', style: { margin: '8px 0 0' } }, 'Tap a row to edit its category, experimental conditions and your measurements. Acoustic values are measured by the app; ratings and physiological values come from you or a CSV file.')),
    h('section', { class: 'card' },
      h('div', { class: 'row', style: { alignItems: 'flex-end' } }, h('label', { class: 'field grow' }, h('span', {}, 'Analysis'), el.anaSel)),
      el.controls),
    h('div', { class: 'cols half' },
      h('section', { class: 'card chart-card' }, h('div', { class: 'chart-head' }, el.c1title = h('b', { class: 'grow' }, ''), h('button', { class: 'btn icon ghost', 'aria-label': 'Save chart as PNG', onclick: () => png(chart, 'chart'), html: ICON.image })), h('div', { class: 'chart-box tall' }, el.c1), el.read),
      el.c2card = h('section', { class: 'card chart-card' }, h('div', { class: 'chart-head' }, el.c2title = h('b', { class: 'grow' }, ''), h('button', { class: 'btn icon ghost', 'aria-label': 'Save chart as PNG', onclick: () => png(chart2, 'chart2'), html: ICON.image })), h('div', { class: 'chart-box tall' }, el.c2))),
    el.out,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: report, html: `${ICON.report}Make HTML report` }), h('button', { class: 'btn', onclick: exportDataset, html: `${ICON.download}Dataset CSV` }), h('button', { class: 'btn', onclick: exportStats }, 'Statistics CSV and JSON')));
  root.append(h('div', { class: 'stack' },
    h('div', { class: 'row', style: { alignItems: 'flex-end' } }, h('label', { class: 'field grow' }, h('span', {}, 'Project'), el.proj), h('button', { class: 'btn icon', 'aria-label': 'Project menu', onclick: (e) => projMenu(e.currentTarget), html: ICON.more })),
    el.empty, el.main, el.files, el.csv));
  chart = new Chart(el.c1, { onCursor: cursor });
  chart2 = new Chart(el.c2, {});
}
export async function show() { await refreshProjects(); }

async function refreshProjects(selectId) {
  const list = await P.listProjects();
  el.proj.innerHTML = '';
  for (const p of list) el.proj.append(h('option', { value: p.id }, `${p.name} (${p.observations.length})`));
  el.proj.append(h('option', { value: '__new' }, '+ New project…'));
  const want = selectId || (st.project && st.project.id) || (await db.get('settings', 'lastProject')) || (list[0] && list[0].id);
  if (want && list.find((p) => p.id === want)) { el.proj.value = want; await openProject(want); }
  else { st.project = null; el.proj.value = list.length ? list[0].id : '__new'; if (list.length) await openProject(list[0].id); else layout(); }
}
async function openProject(id) {
  if (id === '__new') { await createProject(); return; }
  st.project = await db.get('projects', id);
  await db.put('settings', id, 'lastProject');
  st.cols = st.project.columns || null; st.vars = null; st.varsChosen = false; st.x = st.y = null; st.xChosen = st.yChosen = false;
  await rebuild();
}
function layout() { el.empty.style.display = st.project ? 'none' : ''; el.main.style.display = st.project ? '' : 'none'; }
async function rebuild() { layout(); if (!st.project) return; st.ds = await P.buildDataset(st.project); render(); }
function rows() {
  const f = st.filter;
  return st.ds.rows.filter((r) => (!f.cat || r.rec.category === f.cat) && (!f.cond || r.obs.condition === f.cond) && (!f.part || r.obs.participant === f.part));
}
function fillSel(sel, label, values, cur) { sel.innerHTML = ''; sel.append(h('option', { value: '' }, label)); for (const v of values) sel.append(h('option', { value: v, selected: v === cur }, v)); }
function render() {
  const ds = st.ds, all = ds.rows;
  fillSel(el.fcat, 'All', [...new Set(all.map((r) => r.rec.category).filter(Boolean))].sort(), st.filter.cat);
  fillSel(el.fcond, 'All', [...new Set(all.map((r) => r.obs.condition).filter(Boolean))].sort(), st.filter.cond);
  fillSel(el.fpart, 'All', [...new Set(all.map((r) => r.obs.participant).filter(Boolean))].sort(), st.filter.part);
  const R = rows(), analysed = R.filter((r) => r.res).length;
  el.dsInfo.textContent = `${R.length} observations · ${analysed} analysed · ${st.project.variables.length} own variables`;
  const cols = (st.cols || DEFAULT_COLS).filter((k) => ds.featKeys.includes(k));
  const t = h('table', { class: 'data' });
  // Sorting: tap a column heading (again to reverse). Display order only.
  const sortKeys = [['rec', (r) => P.obsLabel(r)], ['cat', (r) => r.rec.category], ['cond', (r) => r.obs.condition], ['part', (r) => r.obs.participant],
    ...cols.map((k) => ['f:' + k, (r) => r.feats[k]]), ...st.project.variables.map((v) => ['v:' + v.id, (r) => r.obs.custom[v.id]])];
  const getter = new Map(sortKeys);
  const th = (key, ...kids) => h('th', { class: 'sortable', tabindex: '0', 'aria-sort': st.sort && st.sort.key === key ? (st.sort.dir > 0 ? 'ascending' : 'descending') : 'none',
    onclick: () => { st.sort = st.sort && st.sort.key === key ? { key, dir: -st.sort.dir } : { key, dir: 1 }; render(); },
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } } }, ...kids, st.sort && st.sort.key === key ? (st.sort.dir > 0 ? ' ▲' : ' ▼') : '');
  const head = h('tr', {}, th('rec', 'Recording'), th('cat', 'Category'), th('cond', 'Condition'), th('part', 'Participant'),
    ...cols.map((k) => th('f:' + k, anyLabel(k), h('span', { class: 'vt' }, `${ds.featUnits[k] || ''} · acoustic`))),
    ...st.project.variables.map((v) => th('v:' + v.id, v.name, h('span', { class: 'vt' }, `${v.unit || v.type} · ${v.kind === 'rating' ? 'rating' : v.kind === 'physiological' ? 'external' : v.kind}`))));
  if (st.sort && getter.has(st.sort.key)) {
    const g = getter.get(st.sort.key), d = st.sort.dir;
    const empty = (v) => v === null || v === undefined || v === '' || (typeof v === 'number' && !Number.isFinite(v));
    R.sort((a, b) => { const x = g(a), y = g(b); if (empty(x)) return empty(y) ? 0 : 1; if (empty(y)) return -1; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * d; });
  }
  t.append(h('thead', {}, head));
  const tb = h('tbody');
  for (const r of R) {
    const cell = (v, num) => (v === null || v === undefined || v === '' || (typeof v === 'number' && !Number.isFinite(v)) ? h('td', { class: 'miss' }, 'missing') : h('td', { class: num ? 'n' : '' }, num ? fmt(v) : String(v)));
    tb.append(h('tr', { onclick: () => editObs(r), style: { cursor: 'pointer' } },
      h('td', {}, P.obsLabel(r), r.res ? '' : h('span', { class: 'small', style: { color: 'var(--warn)' } }, ' · not analysed')),
      cell(r.rec.category), cell(r.obs.condition), cell(r.obs.participant),
      ...cols.map((k) => cell(r.feats[k], true)),
      ...st.project.variables.map((v) => cell(r.obs.custom[v.id], v.type === 'numeric'))));
  }
  t.append(tb);
  el.table.innerHTML = ''; el.table.append(R.length ? t : h('p', { style: { padding: '14px' } }, 'No observations yet. Add MP3 or WAV files.'));
  renderControls();
  runStats();
}
async function createProject() {
  const name = await prompt('New research project', 'Project name', 'My sound study');
  if (!name) { if (st.project) el.proj.value = st.project.id; return; }
  const p = await P.newProject(name);
  await refreshProjects(p.id);
}
function projMenu(btn) {
  menu(btn, [
    { label: 'New project…', run: createProject },
    { label: 'Project description and method…', run: editProject },
    { label: 'Add measurement variable…', run: addVariable },
    { label: 'Import measurements from CSV…', run: () => el.csv.click() },
    { label: 'Re-analyse all with current settings', run: () => batch(true) },
    '-',
    { label: 'Export dataset as CSV', run: exportDataset },
    { label: 'Export project metadata as JSON', run: exportMeta },
    { label: 'Manage projects (rename, ZIP, delete)', run: () => go('projects') },
  ]);
}
async function editProject() {
  const p = st.project;
  const f = (lbl, key, area) => h('label', { class: 'field' }, h('span', {}, lbl), area ? h('textarea', { 'data-k': key, rows: 3 }, p[key] || '') : h('input', { type: 'text', 'data-k': key, value: p[key] || '' }));
  const body = h('div', { class: 'stack' }, f('Title', 'name'), f('Research objective', 'objective', 1), f('Research questions and hypotheses', 'hypotheses', 1), f('Experimental methodology', 'methodology', 1), f('Dataset description', 'description', 1));
  if ((await sheet('Project description', body, [['Cancel', null], ['Save', 'ok', 'primary']])) !== 'ok') return;
  for (const e of body.querySelectorAll('[data-k]')) p[e.dataset.k] = e.value;
  await P.saveProject(p); await refreshProjects(p.id);
}

// ---------- recordings ----------
async function addFiles(files) {
  if (!st.project) await createProject();
  if (!st.project) return;
  const cat = await chooseCategory(files.length);
  if (cat === null) return;
  for (const f of files) {
    try {
      const it = await openBytes(f.name, new Uint8Array(await f.arrayBuffer()), f.type);
      await P.addRecording(st.project, it, { category: cat });
      await closeItem(it);
    } catch (e) { toast(`${f.name}: ${e.message}`, 6000); }
  }
  await P.saveProject(st.project); el.files.value = '';
  await rebuild();
  batch(false);
}
export async function addItemsToProject(items) {
  const list = await P.listProjects();
  const sel = h('select', {}, ...list.map((p) => h('option', { value: p.id }, p.name)), h('option', { value: '__new' }, '+ New project…'));
  const cat = h('select', {}, h('option', { value: '' }, 'No category'), ...P.CATEGORIES.map((c) => h('option', { value: c, selected: items[0].category === c }, c)));
  const r = await sheet('Add to a research project', h('div', { class: 'stack' }, h('label', { class: 'field' }, h('span', {}, 'Project'), sel), h('label', { class: 'field' }, h('span', {}, 'Sound category'), cat),
    items[0].seg ? h('p', { class: 'small' }, 'The selected segment becomes the observation.') : null), [['Cancel', null], ['Add', 'ok', 'primary']]);
  if (r !== 'ok') return;
  let p = sel.value === '__new' ? await P.newProject((await prompt('New research project', 'Project name', 'My sound study')) || 'My sound study') : await db.get('projects', sel.value);
  for (const it of items) await P.addRecording(p, it, { category: cat.value });
  await P.saveProject(p);
  toast(`Added to ${p.name}`);
  st.project = p; go('lab'); await refreshProjects(p.id);
}
async function chooseCategory(n) {
  const cat = h('select', {}, h('option', { value: '' }, 'Decide later'), ...P.CATEGORIES.map((c) => h('option', { value: c }, c)), h('option', { value: '__own' }, 'My own category…'));
  const r = await sheet(`Add ${n} recording${n > 1 ? 's' : ''}`, h('label', { class: 'field' }, h('span', {}, 'Sound category for these files'), cat), [['Cancel', null], ['Add', 'ok', 'primary']]);
  if (r !== 'ok') return null;
  if (cat.value === '__own') return (await prompt('Own category', 'Category name', '')) || '';
  return cat.value;
}
async function editObs(r) {
  const o = r.obs, rec = r.rec;
  const catSel = h('select', { 'data-r': 'category' }, h('option', { value: '' }, '—'), ...[...new Set([...P.CATEGORIES, ...st.ds.rows.map((x) => x.rec.category).filter(Boolean)])].map((c) => h('option', { value: c, selected: rec.category === c }, c)));
  const obsF = P.OBS_FIELDS.map(([k, l, t]) => t === 'bool' ? h('label', { class: 'switch' }, h('input', { type: 'checkbox', 'data-o': k, checked: !!o[k] }), l)
    : h('label', { class: 'field' }, h('span', {}, l), h('input', { type: t === 'number' ? 'number' : 'text', step: 'any', 'data-o': k, value: o[k] ?? '' })));
  const vars = st.project.variables.map((v) => h('label', { class: 'field' }, h('span', {}, `${v.name}${v.unit ? ' (' + v.unit + ')' : ''}`), h('input', { type: v.type === 'numeric' ? 'number' : 'text', step: 'any', 'data-v': v.id, value: o.custom[v.id] ?? '' })));
  const segIn = [h('input', { type: 'number', step: 'any', 'data-s': '0', value: o.seg ? o.seg[0] : '' }), h('input', { type: 'number', step: 'any', 'data-s': '1', value: o.seg ? o.seg[1] : '' })];
  const body = h('div', { class: 'stack' },
    h('p', { class: 'small muted', style: { margin: 0 } }, `${rec.name} · ${fmtTime(rec.info.duration_s)} · ${rec.info.sample_rate} Hz · SHA-256 ${rec.sha256.slice(0, 12)}…`),
    h('div', { class: 'label' }, 'RECORDING (shared by all its observations)'),
    h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'Sound category'), catSel), h('label', { class: 'field' }, h('span', {}, 'Or a new category'), h('input', { type: 'text', 'data-r': 'newcat' }))),
    h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'Label'), h('input', { type: 'text', 'data-r': 'label', value: rec.label || '' })), h('label', { class: 'field' }, h('span', {}, 'Description'), h('input', { type: 'text', 'data-r': 'description', value: rec.description || '' }))),
    h('div', { class: 'label' }, 'THIS OBSERVATION'),
    h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'Segment start (s, empty = whole file)'), segIn[0]), h('label', { class: 'field' }, h('span', {}, 'Segment end (s)'), segIn[1])),
    h('div', { class: 'row' }, ...obsF),
    vars.length ? h('div', { class: 'label' }, 'YOUR MEASUREMENTS') : null, vars.length ? h('div', { class: 'row' }, ...vars) : h('p', { class: 'small muted' }, 'No measurement variables yet. Add them with the + button above the table.'));
  const act = await sheet('Observation', body, [['Delete recording', 'delrec', 'ghost'], ['Duplicate for another session', 'dup', 'ghost'], ['Open in File Analysis', 'open', 'ghost'], ['Cancel', null], ['Save', 'ok', 'primary']]);
  if (act === 'open') { const { openItem } = await import('./files.js'); const it = await openBytes(rec.name, await loadRecordingBytes(rec), rec.mime); it.seg = o.seg; it.calId = rec.calId; it.category = rec.category; await openItem(it); return; }
  if (act === 'delrec') { if (await confirmBox('Delete recording?', `Delete ${rec.name}, its audio, its results and all ${st.project.observations.filter((x) => x.recId === rec.id).length} of its observations from this project? This cannot be undone.`, 'Delete', true)) { await P.deleteRecording(st.project, rec.id); await P.saveProject(st.project); await rebuild(); } return; }
  if (act !== 'ok' && act !== 'dup') return;
  const nc = body.querySelector('[data-r="newcat"]').value.trim();
  rec.category = nc || catSel.value; rec.label = body.querySelector('[data-r="label"]').value; rec.description = body.querySelector('[data-r="description"]').value;
  const target = act === 'dup' ? P.newObs(rec.id, o.seg) : o;
  for (const e of body.querySelectorAll('[data-o]')) { const t = P.OBS_FIELDS.find((f) => f[0] === e.dataset.o)[2]; target[e.dataset.o] = t === 'bool' ? e.checked : t === 'number' ? (e.value === '' ? null : Number(e.value)) : e.value.trim(); }
  for (const e of body.querySelectorAll('[data-v]')) { const v = st.project.variables.find((x) => x.id === e.dataset.v); target.custom[v.id] = e.value === '' ? null : v.type === 'numeric' ? Number(e.value) : e.value.trim(); }
  const s0 = segIn[0].value, s1 = segIn[1].value;
  target.seg = s0 !== '' && s1 !== '' && Number(s1) > Number(s0) ? [Math.max(0, Number(s0)), Math.min(rec.info.duration_s, Number(s1))] : null;
  if (act === 'dup') st.project.observations.push(target);
  await db.put('recordings', rec); await P.saveProject(st.project);
  await rebuild();
  if (!(await P.resultFor(rec, target))) batch(false);
}
async function addVariable() {
  if (!st.project) return;
  const preset = h('select', {}, h('option', { value: '' }, 'My own variable'), ...P.PRESET_VARS.map(([n, k, u], i) => h('option', { value: i }, `${n} (${u})`)));
  const name = h('input', { type: 'text' }), unit = h('input', { type: 'text', placeholder: 'e.g. 1-7, bpm, ms' });
  const type = h('select', {}, h('option', { value: 'numeric' }, 'Number'), h('option', { value: 'categorical' }, 'Category (text)'));
  const kind = h('select', {}, ...P.VAR_KINDS.map(([v, l]) => h('option', { value: v }, l)));
  preset.onchange = () => { const p = P.PRESET_VARS[preset.value]; if (p) { name.value = p[0]; unit.value = p[2]; kind.value = p[1]; type.value = 'numeric'; } };
  const r = await sheet('Add a measurement variable', h('div', { class: 'stack' }, h('label', { class: 'field' }, h('span', {}, 'Start from'), preset), h('label', { class: 'field' }, h('span', {}, 'Name'), name),
    h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'Unit or rating scale'), unit), h('label', { class: 'field' }, h('span', {}, 'Type'), type)), h('label', { class: 'field' }, h('span', {}, 'Kind'), kind),
    h('p', { class: 'hint', style: { margin: 0 } }, 'Ratings and physiological values are entered by you or imported from CSV. The microphone does not measure heart rate, blood pressure or any other body signal.')),
  [['Cancel', null], ['Add', 'ok', 'primary']]);
  if (r !== 'ok' || !name.value.trim()) return;
  st.project.variables.push({ id: 'var' + Date.now().toString(36), name: name.value.trim(), unit: unit.value.trim(), type: type.value, kind: kind.value });
  await P.saveProject(st.project); await rebuild();
}
async function chooseColumns() {
  const cur = new Set(st.cols || DEFAULT_COLS);
  const boxes = st.ds.featKeys.map((k) => h('label', { class: 'switch', style: { minHeight: '40px' } }, h('input', { type: 'checkbox', value: k, checked: cur.has(k) }), anyLabel(k)));
  if ((await sheet('Acoustic columns to show', h('div', { style: { columns: '2 220px' } }, ...boxes), [['Cancel', null], ['Show', 'ok', 'primary']])) !== 'ok') return;
  st.cols = boxes.map((b) => b.firstChild).filter((c) => c.checked).map((c) => c.value);
  st.project.columns = st.cols; await P.saveProject(st.project); render();
}

// ---------- batch analysis ----------
async function batch(force) {
  if (st.running || !st.project) return;
  const R = st.ds.rows.filter((r) => force || !r.res);
  if (!R.length) { toast('All observations are analysed with the current settings.'); return; }
  st.running = true;
  let cancelled = false, done = 0, failed = 0;
  const bar = h('i'), lbl = h('b');
  el.prog.innerHTML = '';
  el.prog.append(h('section', { class: 'card' }, h('div', { class: 'row nowrap' }, h('span', { class: 'grow' }, lbl), h('button', { class: 'btn ghost', onclick: () => { cancelled = true; S.eng.cancel(); } }, 'Cancel')), h('div', { class: 'progress', style: { marginTop: '8px' } }, bar)));
  for (const r of R) {
    if (cancelled) break;
    lbl.textContent = `Analysing ${done + 1} of ${R.length} · ${r.rec.name}`;
    try {
      const it = await openBytes(r.rec.name, await loadRecordingBytes(r.rec), r.rec.mime);
      const cal = r.rec.calId ? await db.get('calibrations', r.rec.calId) : null;
      const res = await analyze(it, { segStart: r.obs.seg ? r.obs.seg[0] : 0, segEnd: r.obs.seg ? r.obs.seg[1] : 0, cal }, (f) => { bar.style.width = ((done + f) / R.length * 100).toFixed(1) + '%'; });
      await closeItem(it);
      const slim = P.slimResult(res);
      slim.id = `${r.rec.id}|${r.obs.seg ? r.obs.seg.join('-') : 'all'}|${Date.now()}`; slim.recordingId = r.rec.id; slim.paramsKey = P.paramsKey(r.obs.seg, cal);
      const old = (await db.byIndex('results', 'recording', r.rec.id)).filter((x) => x.paramsKey === slim.paramsKey);
      for (const o of old) await db.del('results', o.id);
      await db.put('results', slim);
    } catch (e) {
      if (cancelled || e.cancelled || /cancel/.test(e.message)) break;
      failed++; toast(`${r.rec.name}: ${e.message}`, 5000);
    }
    done++;
    bar.style.width = (done / R.length * 100).toFixed(1) + '%';
  }
  st.running = false; el.prog.innerHTML = '';
  toast(cancelled ? `Stopped after ${done} of ${R.length}` : `Analysed ${done - failed} of ${R.length}${failed ? `, ${failed} failed` : ''}`);
  await rebuild();
}

// ---------- CSV import ----------
async function importCsv(file) {
  if (!file || !st.project) return;
  const rowsIn = parseCSV(await file.text());
  el.csv.value = '';
  if (rowsIn.length < 2) return toast('The CSV file needs a header row and at least one data row.');
  const hdr = rowsIn[0].map((x) => x.trim()), lower = hdr.map((x) => x.toLowerCase());
  const idx = (names) => lower.findIndex((x) => names.includes(x));
  const iObs = idx(['observation_id', 'observation', 'obs_id']), iRec = idx(['recording', 'file', 'filename', 'recording_name', 'name']);
  const iPart = idx(['participant', 'participant_id', 'subject']), iSess = idx(['session', 'session_number']);
  if (iObs < 0 && iRec < 0) return toast('The CSV needs a column named observation_id or recording (the file name).', 7000);
  const reserved = new Set([iObs, iRec, iPart, iSess]);
  const fieldCols = {}; P.OBS_FIELDS.forEach(([k]) => { const i = lower.indexOf(k); if (i >= 0) { fieldCols[k] = i; reserved.add(i); } });
  const recs = await P.projectRecordings(st.project.id);
  const byName = new Map(recs.map((r) => [r.name.toLowerCase(), r])); recs.forEach((r) => byName.set(r.name.replace(/\.[^.]+$/, '').toLowerCase(), r));
  const varCols = hdr.map((n, i) => (reserved.has(i) ? null : { i, name: n })).filter(Boolean);
  for (const vc of varCols) {
    let v = st.project.variables.find((x) => x.name.toLowerCase() === vc.name.toLowerCase());
    if (!v) {
      const vals = rowsIn.slice(1).map((r) => (r[vc.i] || '').trim()).filter((x) => x !== '' && !/^(na|nan|null)$/i.test(x));
      const numeric = vals.every((x) => Number.isFinite(Number(x)));
      v = { id: 'var' + Math.random().toString(36).slice(2, 9), name: vc.name, unit: '', type: numeric ? 'numeric' : 'categorical', kind: /heart|hr|hrv|pressure|resp|skin|eda|gsr|bpm/i.test(vc.name) ? 'physiological' : numeric ? 'rating' : 'condition' };
      st.project.variables.push(v);
    }
    vc.v = v;
  }
  let matched = 0, created = 0, skipped = 0;
  for (const r of rowsIn.slice(1)) {
    let o = null;
    if (iObs >= 0) o = st.project.observations.find((x) => x.id === (r[iObs] || '').trim());
    if (!o && iRec >= 0) {
      const rec = byName.get((r[iRec] || '').trim().toLowerCase());
      if (rec) {
        const part = iPart >= 0 ? (r[iPart] || '').trim() : '', sess = iSess >= 0 && r[iSess] !== '' ? Number(r[iSess]) : null;
        o = st.project.observations.find((x) => x.recId === rec.id && (iPart < 0 || x.participant === part) && (iSess < 0 || x.session === sess));
        if (!o) {
          const blank = st.project.observations.find((x) => x.recId === rec.id && !x.participant && x.session == null && !Object.keys(x.custom).length);
          if (blank) o = blank; else { o = P.newObs(rec.id, null); st.project.observations.push(o); created++; }
          o.participant = part; o.session = sess;
        }
      }
    }
    if (!o) { skipped++; continue; }
    matched++;
    for (const [k, i] of Object.entries(fieldCols)) { const t = P.OBS_FIELDS.find((f) => f[0] === k)[2], x = (r[i] || '').trim(); o[k] = t === 'number' ? (x === '' ? null : Number(x)) : t === 'bool' ? /^(1|true|yes|y)$/i.test(x) : x; }
    for (const vc of varCols) {
      const x = (r[vc.i] || '').trim();
      o.custom[vc.v.id] = x === '' || /^(na|nan|null)$/i.test(x) ? null : vc.v.type === 'numeric' ? Number(x) : x;
    }
  }
  await P.saveProject(st.project); await rebuild();
  toast(`Imported ${matched} rows${created ? `, ${created} new observations` : ''}${skipped ? `, ${skipped} rows did not match a recording` : ''}.`, 6000);
}

// ---------- statistics ----------
function numVars() { return P.variableList(st.project, st.ds).filter((v) => v.type === 'numeric'); }
function selOf(list, cur, on) { return h('select', { onchange: (e) => on(e.target.value) }, ...list.map((v) => h('option', { value: v.id, selected: v.id === cur }, v.name + (v.unit ? ` (${v.unit})` : '')))); }
function renderControls() {
  const C = el.controls; C.innerHTML = '';
  if (!st.ds) return;
  const nv = numVars();
  if (!nv.length) { C.append(h('p', { class: 'small muted' }, 'Analyse the recordings first; the measured variables then appear here.')); return; }
  // Default choices only among variables that have values (at least 3).
  const R0 = rows(), has = (v) => { const x = R0.map((r) => num(v.get(r))).filter(Number.isFinite); return x.length >= 3 && Math.max(...x) > Math.min(...x); };
  const good = nv.filter(has), pool = good.length ? good : nv;
  const pick = (cur, prefs, i, chosen) => {
    if (cur && chosen && pool.find((v) => v.id === cur)) return cur;
    for (const p of prefs) if (p && pool.find((v) => v.id === p)) return p;
    return pool[Math.min(i, pool.length - 1)].id;
  };
  const own = st.project.variables.filter((v) => v.type === 'numeric').map((v) => 'v:' + v.id);
  st.x = pick(st.x, ['f:spectral.entropy_norm', 'f:loudness.integrated_lufs'], 0, st.xChosen);
  st.y = pick(st.y, [...own, 'f:spectral.centroid_hz', 'f:levels.rms_dbfs'], 1, st.yChosen);
  const a = st.analysis;
  if (a === 'corr' || a === 'pca') {
    if (!st.varsChosen || !st.vars || !st.vars.length) {
      // Default (recomputed until the user picks variables, because more
      // observations may have been analysed since): the usual acoustic variables that most observations have
      // (a variable missing for many sounds, like pitch for noise, would
      // remove those observations from PCA), plus the user's own variables.
      const an = R0.filter((r) => r.res).length || 1;
      const mostly = (v) => has(v) && R0.filter((r) => Number.isFinite(num(v.get(r)))).length >= 0.8 * an;
      const pref = DEFAULT_COLS.map((k) => nv.find((v) => v.id === 'f:' + k)).filter((v) => v && mostly(v)).map((v) => v.id);
      st.vars = [...pref, ...nv.filter((v) => v.id.startsWith('v:') && has(v)).map((v) => v.id)];
      if (st.vars.length < 2) st.vars = good.slice(0, 6).map((v) => v.id);
    }
    C.append(h('div', { class: 'row', style: { alignItems: 'flex-end' } },
      a === 'corr' ? h('label', { class: 'field' }, h('span', {}, 'Method'), h('select', { onchange: (e) => { st.method = +e.target.value; runStats(); } }, h('option', { value: 1, selected: st.method === 1 }, 'Spearman (rank)'), h('option', { value: 0, selected: st.method === 0 }, 'Pearson (linear)'))) : null,
      a === 'corr' ? h('label', { class: 'field' }, h('span', {}, 'Multiple-comparison correction'), h('select', { onchange: (e) => { st.correction = +e.target.value; runStats(); } }, ...[[3, 'Benjamini-Hochberg (FDR)'], [2, 'Holm'], [1, 'Bonferroni'], [0, 'None']].map(([v, l]) => h('option', { value: v, selected: st.correction === v }, l)))) : null,
      a === 'pca' ? h('label', { class: 'field' }, h('span', {}, 'Scaling'), h('select', { onchange: (e) => { st.standardize = +e.target.value; runStats(); } }, h('option', { value: 1, selected: st.standardize === 1 }, 'Standardise (correlation matrix)'), h('option', { value: 0, selected: st.standardize === 0 }, 'Centre only (covariance)'))) : null,
      h('button', { class: 'btn', onclick: pickVars }, `Variables (${st.vars.length})`)));
  } else if (a === 'scatter') {
    C.append(h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'X'), selOf(nv, st.x, (v) => { st.x = v; st.xChosen = true; runStats(); })), h('label', { class: 'field' }, h('span', {}, 'Y'), selOf(nv, st.y, (v) => { st.y = v; st.yChosen = true; runStats(); }))));
  } else if (a === 'groups') {
    const gl = P.groupingList(st.project);
    C.append(h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'Variable'), selOf(nv, st.y, (v) => { st.y = v; st.yChosen = true; runStats(); })), h('label', { class: 'field' }, h('span', {}, 'Compare by'), selOf(gl, st.gvar, (v) => { st.gvar = v; runStats(); }))));
  } else if (a === 'describe') {
    st.describeVar = st.describeVar && nv.find((v) => v.id === st.describeVar) ? st.describeVar : st.x;
    C.append(h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'Variable'), selOf(nv, st.describeVar, (v) => { st.describeVar = v; runStats(); }))));
  }
}
async function pickVars() {
  const nv = numVars(), cur = new Set(st.vars);
  const groups = [['Acoustic (measured by the app)', nv.filter((v) => v.kind === 'acoustic')], ['Your measurements and conditions', nv.filter((v) => v.kind !== 'acoustic')]];
  const body = h('div', {}, ...groups.map(([t, list]) => h('div', {}, h('div', { class: 'label', style: { margin: '8px 0' } }, t.toUpperCase()), h('div', { style: { columns: '2 220px' } }, ...list.map((v) => h('label', { class: 'switch', style: { minHeight: '40px' } }, h('input', { type: 'checkbox', value: v.id, checked: cur.has(v.id) }), v.name))))));
  if ((await sheet('Variables to analyse', body, [['Cancel', null], ['Use these', 'ok', 'primary']])) !== 'ok') return;
  st.vars = [...body.querySelectorAll('input:checked')].map((i) => i.value); st.varsChosen = true;
  renderControls(); runStats();
}
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
async function runStats() {
  el.out.innerHTML = ''; st.lastStats = null; if (el.read) el.read.textContent = '';
  if (!st.ds) return;
  const R = rows(), nv = numVars(), find = (id) => nv.find((v) => v.id === id);
  const rep = P.isRepeated(R) ? 1 : 0;
  el.c2card.style.display = '';
  const note = (t, cls = '') => el.out.append(h('div', { class: 'notice ' + cls }, t));
  const warns = (w) => (w || []).forEach((x) => note(x));
  if (!nv.length || R.filter((r) => r.res).length < 2) {
    chart.set({ x: { label: '', min: 0, max: 1 }, y: { label: '', min: 0, max: 1 }, empty: 'Needs at least 2 analysed observations' }); chart2.set({ x: { label: '', min: 0, max: 1 }, y: { label: '', min: 0, max: 1 }, empty: '' });
    el.c1title.textContent = ''; el.c2title.textContent = ''; return;
  }
  const a = st.analysis;
  try {
    if (a === 'corr') {
      const V = st.vars.map(find).filter(Boolean);
      if (V.length < 2) return note('Choose at least two variables.');
      const X = []; for (const r of R) for (const v of V) X.push(num(v.get(r)));
      const res = await S.eng.call(OP.STATS_CORR, 0, [R.length, V.length, st.method, 0, st.correction, rep, ...X]);
      if (!res.ok) return note(res.error, 'bad');
      st.lastStats = { type: 'correlation', variables: V.map((v) => v.name), result: res };
      el.c1title.textContent = `${st.method ? 'Spearman' : 'Pearson'} correlation matrix`;
      const mark = res.p_adj.map((row) => row.map((p) => p != null && p < 0.05));
      chart.set({ type: 'matrix', matrix: { labels: V.map((v) => v.name), values: res.r, mark } });
      chart._meta = { V, res };
      el.read.textContent = 'Tap or hover a cell to read r, p and n. Outlined cells: adjusted p < 0.05.';
      const pairs = [];
      for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) if (res.r[i][j] != null) pairs.push([i, j]);
      pairs.sort((p, q) => Math.abs(res.r[q[0]][q[1]]) - Math.abs(res.r[p[0]][p[1]]));
      el.c2title.textContent = pairs.length ? `Strongest pair: ${V[pairs[0][0]].name} × ${V[pairs[0][1]].name}` : '';
      if (pairs.length) scatterInto(chart2, V[pairs[0][0]], V[pairs[0][1]], R);
      const tb = h('table', { class: 'data' }, h('thead', {}, h('tr', {}, h('th', {}, 'Variable pair'), h('th', {}, 'r'), h('th', {}, '95% CI'), h('th', {}, 'p'), h('th', {}, 'p adjusted'), h('th', {}, 'n'), h('th', {}, 'Direction'))),
        h('tbody', {}, ...pairs.map(([i, j]) => { const r = res.r[i][j]; return h('tr', { onclick: () => { st.analysis = 'scatter'; st.x = V[i].id; st.y = V[j].id; st.xChosen = st.yChosen = true; el.anaSel.value = 'scatter'; renderControls(); runStats(); }, style: { cursor: 'pointer' } }, h('td', {}, `${V[i].name} × ${V[j].name}`), h('td', { class: 'n' }, fmt(r)), h('td', { class: 'n' }, `${fmt(res.ci_lo[i][j])} to ${fmt(res.ci_hi[i][j])}`), h('td', { class: 'n' }, pfmt(res.p_raw[i][j])), h('td', { class: 'n' }, pfmt(res.p_adj[i][j])), h('td', { class: 'n' }, res.n[i][j]), h('td', {}, r > 0 ? 'positive' : r < 0 ? 'negative' : 'none')); })));
      el.out.append(h('section', { class: 'card' }, h('h2', {}, 'All pairs, strongest first'), h('p', { class: 'small muted', style: { margin: '0 0 8px' } }, `${res.method}; ${res.p_value}; ${res.ci}; correction: ${res.correction}; ${res.missing}. Tap a pair for its scatter plot.`), h('div', { class: 'table-wrap' }, tb)));
      const redundant = pairs.filter(([i, j]) => Math.abs(res.r[i][j]) >= 0.9 && V[i].kind === 'acoustic' && V[j].kind === 'acoustic');
      if (redundant.length) note(`Strongly related acoustic variables (|r| ≥ 0.9), probably measuring the same property: ${redundant.slice(0, 8).map(([i, j]) => `${V[i].name} and ${V[j].name}`).join('; ')}.`, 'info');
      warns(res.warnings);
    } else if (a === 'scatter') {
      const X = find(st.x), Y = find(st.y);
      const res = await S.eng.call(OP.STATS_REGRESS, 0, [R.length, rep, ...R.map((r) => num(X.get(r))), ...R.map((r) => num(Y.get(r)))]);
      const cr = await S.eng.call(OP.STATS_CORR, 0, [R.length, 2, 1, 0, 0, rep, ...R.flatMap((r) => [num(X.get(r)), num(Y.get(r))])]);
      el.c1title.textContent = `${Y.name} against ${X.name}`;
      scatterInto(chart, X, Y, R, res.ok ? res : null);
      if (!res.ok) { chart2.set({ x: { label: '', min: 0, max: 1 }, y: { label: '', min: 0, max: 1 }, empty: '' }); return note(res.error, 'bad'); }
      st.lastStats = { type: 'regression', x: X.name, y: Y.name, result: res, spearman: cr.ok ? { rho: cr.r[0][1], p: cr.p_raw[0][1], n: cr.n[0][1] } : null };
      el.c2title.textContent = 'Residuals';
      const fit = res.fitted, rs = res.std_residuals;
      const [a0, b0] = ext(fit);
      chart2.set({ x: { label: 'Fitted value', unit: Y.unit, min: a0, max: b0 }, y: { label: 'Standardised residual', unit: '', min: Math.min(-3.5, ...rs.filter(Number.isFinite)), max: Math.max(3.5, ...rs.filter(Number.isFinite)) }, series: [{ kind: 'points', x: fit, y: rs, color: 'var(--chart-3)' }], lines: [{ x0: a0, y0: 0, x1: b0, y1: 0, dash: [6, 4], width: 1.5 }], zoom: false });
      kvCard('Linear regression', [['Equation', `${Y.name} = ${fmt(res.intercept)} + ${fmt(res.slope)} × ${X.name}`], ['Slope (95% CI)', `${fmt(res.slope)} (${fmt(res.slope_ci_lo)} to ${fmt(res.slope_ci_hi)})`], ['Slope p', pfmt(res.slope_p)], ['Intercept (95% CI)', `${fmt(res.intercept)} (${fmt(res.intercept_ci_lo)} to ${fmt(res.intercept_ci_hi)})`], ['R²', fmt(res.r2)], ['Pearson r', fmt(res.r)], ['Spearman ρ (p)', cr.ok ? `${fmt(cr.r[0][1])} (${pfmt(cr.p_raw[0][1])})` : '—'], ['n (missing)', `${res.n} (${res.missing})`], ['Residual SE', fmt(res.residual_se)], ['Durbin-Watson', fmt(res.durbin_watson)], ['Residual normality (Jarque-Bera p)', pfmt(res.jarque_bera_p)], ['Outliers / influential points', `${res.outliers} / ${res.influential}`]], res.method);
      warns(res.warnings);
    } else if (a === 'groups') {
      const Y = find(st.y), G = P.groupingList(st.project).find((g) => g.id === st.gvar);
      const labels = [...new Set(R.map((r) => G.get(r)).filter((x) => x !== '' && x != null))].sort();
      if (labels.length < 2) { chart.set({ x: { label: '', min: 0, max: 1 }, y: { label: '', min: 0, max: 1 }, empty: `Fill in ${G.name.toLowerCase()} for at least two groups` }); chart2.set({ x: { label: '', min: 0, max: 1 }, y: { label: '', min: 0, max: 1 }, empty: '' }); return; }
      const codes = R.map((r) => { const i = labels.indexOf(G.get(r)); return i < 0 ? NaN : i + 1; });
      const res = await S.eng.call(OP.STATS_GROUPS, 0, [R.length, rep, ...R.map((r) => num(Y.get(r))), ...codes]);
      if (!res.ok) return note(res.error, 'bad');
      st.lastStats = { type: 'groups', variable: Y.name, by: G.name, labels, result: res };
      el.c1title.textContent = `${Y.name} by ${G.name.toLowerCase()}`;
      const boxes = res.groups.map((g) => { const v = R.filter((r, i) => codes[i] === g.code).map((r) => num(Y.get(r))).filter(Number.isFinite).sort((p, q) => p - q); const iqr = g.iqr; const lo = v.find((x) => x >= g.percentiles.p25 - 1.5 * iqr), hi = [...v].reverse().find((x) => x <= g.percentiles.p75 + 1.5 * iqr); return { q1: g.percentiles.p25, q3: g.percentiles.p75, median: g.median, mean: g.mean, lo, hi, out: v.filter((x) => x < lo || x > hi) }; });
      const allv = R.map((r) => num(Y.get(r))).filter(Number.isFinite), [ya, yb] = ext(allv);
      chart.set({ categories: res.groups.map((g) => labels[g.code - 1]), x: { label: G.name, min: 0, max: labels.length }, y: { label: Y.name, unit: Y.unit, min: ya, max: yb }, boxes, zoom: false });
      el.c2title.textContent = 'Group means with 95% confidence intervals';
      const means = res.groups.map((g) => g.mean);
      chart2.set({ categories: res.groups.map((g) => labels[g.code - 1]), x: { label: G.name, min: -0.5, max: labels.length - 0.5 }, y: { label: 'Mean ' + Y.name, unit: Y.unit, min: Math.min(...res.groups.map((g) => g.ci95_lo ?? g.mean)) - Math.abs(yb - ya) * 0.05, max: Math.max(...res.groups.map((g) => g.ci95_hi ?? g.mean)) + Math.abs(yb - ya) * 0.05 }, series: [{ kind: 'points', x: means.map((_, i) => i), y: means, r: 7, color: 'var(--chart-2)' }], lines: res.groups.map((g, i) => ({ x0: i, x1: i, y0: g.ci95_lo ?? g.mean, y1: g.ci95_hi ?? g.mean, color: 'var(--chart-2)' })), zoom: false });
      const gt = h('table', { class: 'data' }, h('thead', {}, h('tr', {}, h('th', {}, 'Group'), h('th', {}, 'n'), h('th', {}, 'Mean'), h('th', {}, 'SD'), h('th', {}, 'Median'), h('th', {}, 'IQR'))),
        h('tbody', {}, ...res.groups.map((g) => h('tr', {}, h('td', {}, labels[g.code - 1]), h('td', { class: 'n' }, g.n), h('td', { class: 'n' }, fmt(g.mean)), h('td', { class: 'n' }, fmt(g.sd)), h('td', { class: 'n' }, fmt(g.median)), h('td', { class: 'n' }, fmt(g.iqr))))));
      el.out.append(h('section', { class: 'card' }, h('h2', {}, 'Groups'), h('div', { class: 'table-wrap' }, gt)));
      const rowsK = [['One-way ANOVA', `F(${res.anova.df_between}, ${res.anova.df_within}) = ${fmt(res.anova.f)}, p = ${pfmt(res.anova.p)}`], ['Effect size', `η² = ${fmt(res.anova.eta_squared)}, ω² = ${fmt(res.anova.omega_squared)}`], ['Kruskal-Wallis (rank)', `H = ${fmt(res.kruskal.h)}, p = ${pfmt(res.kruskal.p)}, ε² = ${fmt(res.kruskal.epsilon_squared)}`], ['Equal variances (Brown-Forsythe)', `F = ${fmt(res.levene.f)}, p = ${pfmt(res.levene.p)}`]];
      if (res.welch_t) rowsK.unshift(['Welch t test', `t(${fmt(res.welch_t.df)}) = ${fmt(res.welch_t.t)}, p = ${pfmt(res.welch_t.p)}`], ['Mean difference (95% CI)', `${fmt(res.welch_t.mean_diff)} (${fmt(res.welch_t.diff_ci_lo)} to ${fmt(res.welch_t.diff_ci_hi)})`], ["Cohen's d / Hedges' g", `${fmt(res.welch_t.cohens_d)} / ${fmt(res.welch_t.hedges_g)}`], ['Mann-Whitney U', `U = ${fmt(res.mann_whitney.u)}, p = ${pfmt(res.mann_whitney.p)}, rank-biserial r = ${fmt(res.mann_whitney.rank_biserial)}`]);
      kvCard('Tests', rowsK, res.welch_t ? 'Group 1 minus group 2, in the order listed above.' : '');
      warns(res.warnings);
    } else if (a === 'pca') {
      const V = st.vars.map(find).filter(Boolean);
      if (V.length < 2) return note('Choose at least two variables.');
      const X = []; for (const r of R) for (const v of V) X.push(num(v.get(r)));
      const res = await S.eng.call(OP.STATS_PCA, 0, [R.length, V.length, st.standardize, ...X]);
      if (!res.ok) {
        el.c1title.textContent = 'Principal component analysis'; el.c2title.textContent = '';
        const few = V.map((v) => [v, R.filter((r) => Number.isFinite(num(v.get(r)))).length]).filter(([, k]) => k < R.length).sort((a, b) => a[1] - b[1]);
        note(`${res.error}. PCA uses only observations that have every chosen variable.${few.length ? ' Variables with missing values: ' + few.slice(0, 6).map(([v, k]) => `${v.name} (${k} of ${R.length})`).join(', ') + '. Remove them under Variables to include more observations.' : ''}`, 'bad');
        chart.set({ x: { label: '', min: 0, max: 1 }, y: { label: '', min: 0, max: 1 }, empty: res.error }); chart2.set({ x: { label: '', min: 0, max: 1 }, y: { label: '', min: 0, max: 1 }, empty: '' }); return; }
      const Vu = res.variables_used.map((i) => V[i]);
      st.lastStats = { type: 'pca', variables: Vu.map((v) => v.name), result: res };
      el.c1title.textContent = 'Scores on the first two components';
      const used = res.rows.map((i) => R[i]), cats = [...new Set(used.map((r) => r.rec.category || 'none'))];
      const pal = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', '#ff7b7b', '#ffd166', '#9ad1ff', '#c8a2ff'];
      const sx = res.scores.map((s) => s[0]), sy = res.scores.map((s) => s[1] ?? 0), [xa, xb] = ext(sx), [ya, yb] = ext(sy);
      chart.set({ x: { label: `PC1 (${fmt(res.explained_pct[0])}%)`, min: xa, max: xb }, y: { label: `PC2 (${fmt(res.explained_pct[1])}%)`, min: ya, max: yb }, series: [{ kind: 'points', x: sx, y: sy, colors: used.map((r) => pal[cats.indexOf(r.rec.category || 'none') % pal.length]), labels: used.length <= 12 ? used.map((r) => r.rec.name.replace(/\.[^.]+$/, '').slice(0, 14)) : null }], zoom: false });
      el.read.textContent = 'Colours: ' + cats.map((c, i) => `${c} = ${['blue', 'orange', 'purple', 'green', 'red', 'yellow', 'light blue', 'lilac'][i % 8]}`).join(', ');
      el.c2title.textContent = 'Loadings on PC1 and PC2';
      const lx = res.loadings.map((l) => l[0]), ly = res.loadings.map((l) => l[1] ?? 0);
      chart2.set({ x: { label: 'Loading on PC1', min: -1.1, max: 1.1 }, y: { label: 'Loading on PC2', min: -1.1, max: 1.1 }, series: [{ kind: 'arrows', x: lx, y: ly, labels: Vu.map((v) => v.name.slice(0, 18)), color: 'var(--chart-2)' }], zoom: false });
      const k = Math.min(Vu.length, 5);
      const lt = h('table', { class: 'data' }, h('thead', {}, h('tr', {}, h('th', {}, 'Variable'), ...Array.from({ length: k }, (_, i) => h('th', {}, `PC${i + 1}`)))),
        h('tbody', {}, h('tr', {}, h('td', {}, h('b', {}, 'Explained variance %')), ...res.explained_pct.slice(0, k).map((v) => h('td', { class: 'n' }, fmt(v)))), h('tr', {}, h('td', {}, h('b', {}, 'Eigenvalue')), ...res.eigenvalues.slice(0, k).map((v) => h('td', { class: 'n' }, fmt(v)))),
          ...Vu.map((v, i) => h('tr', {}, h('td', {}, v.name), ...res.loadings[i].slice(0, k).map((x) => h('td', { class: 'n', style: Math.abs(x) >= 0.7 ? { fontWeight: 800, color: 'var(--accent)' } : null }, fmt(x)))))));
      el.out.append(h('section', { class: 'card' }, h('h2', {}, 'Explained variance by component'), h('div', { class: 'svgchart', html: rsvgBars(res.explained_pct.slice(0, Math.min(10, res.explained_pct.length)), res.explained_pct.slice(0, 10).map((_, i) => 'PC' + (i + 1)), 'Explained variance (%)') })));
      el.out.append(h('section', { class: 'card' }, h('h2', {}, 'Explained variance and loadings'), h('p', { class: 'small muted', style: { margin: '0 0 8px' } }, `${res.method}. n = ${res.n}. Components with eigenvalue above 1 (Kaiser rule): ${res.kaiser_components}. Loadings of 0.7 or more are highlighted.`), h('div', { class: 'table-wrap' }, lt)));
      warns(res.warnings);
    } else if (a === 'describe') {
      const Vd = find(st.describeVar);
      const res = await S.eng.call(OP.STATS_DESCRIBE, 0, R.map((r) => num(Vd.get(r))));
      st.lastStats = { type: 'describe', variable: Vd.name, result: res };
      el.c1title.textContent = `Distribution of ${Vd.name}`;
      if (res.n) {
        const hg = res.histogram, w = (hg.hi - hg.lo) / hg.bins;
        chart.set({ categories: hg.counts.map((_, i) => fmt(hg.lo + (i + 0.5) * w)), x: { label: Vd.name, unit: Vd.unit, min: 0, max: hg.bins }, y: { label: 'Count', min: 0, max: Math.max(...hg.counts) + 1, base: 0 }, series: [{ kind: 'bar', y: hg.counts }], zoom: false });
        const byCat = [...new Set(R.map((r) => r.rec.category || 'none'))];
        el.c2title.textContent = 'Values by sound category';
        const pts = R.map((r) => [byCat.indexOf(r.rec.category || 'none'), num(Vd.get(r))]).filter((p) => Number.isFinite(p[1]));
        const [ya, yb] = ext(pts.map((p) => p[1]));
        chart2.set({ categories: byCat, x: { label: 'Category', min: -0.5, max: byCat.length - 0.5 }, y: { label: Vd.name, unit: Vd.unit, min: ya, max: yb }, series: [{ kind: 'points', x: pts.map((p) => p[0] + (Math.random() - 0.5) * 0.3), y: pts.map((p) => p[1]), color: 'var(--chart-1)' }], zoom: false });
      }
      kvCard(`Descriptive statistics: ${Vd.name}`, [['n (missing)', `${res.n} (${res.missing})`], ['Mean (95% CI)', `${fmt(res.mean)} (${fmt(res.ci95_lo)} to ${fmt(res.ci95_hi)})`], ['Standard deviation', fmt(res.sd)], ['Variance', fmt(res.variance)], ['Median', fmt(res.median)], ['Min / max', `${fmt(res.min)} / ${fmt(res.max)}`], ['5th / 95th percentile', `${fmt(res.percentiles?.p5)} / ${fmt(res.percentiles?.p95)}`], ['Quartiles (IQR)', `${fmt(res.percentiles?.p25)} – ${fmt(res.percentiles?.p75)} (${fmt(res.iqr)})`], ['Skewness / excess kurtosis', `${fmt(res.skewness)} / ${fmt(res.excess_kurtosis)}`], ['Possible outliers (Tukey)', String(res.outliers_tukey ?? '—')]], explain(Vd.id.slice(2)) || '');
      warns(res.warnings);
    }
  } catch (e) { note('Statistics failed: ' + e.message, 'bad'); }
  if (rep && a !== 'describe') note('Some observations share a participant or recording. Treat p-values with caution: the tests assume independent observations.', '');
  if (a === 'corr' || a === 'scatter') note('These are associations in this dataset, not evidence of cause. Other differences between the sounds (for example loudness or familiarity) may explain a correlation.', 'info');
}
const pfmt = (p) => (p == null || !Number.isFinite(p) ? '—' : p < 0.0001 ? '< 0.0001' : p.toFixed(4));
function ext(v) { const f = v.filter(Number.isFinite); if (!f.length) return [0, 1]; let a = Math.min(...f), b = Math.max(...f); if (a === b) { a -= 1; b += 1; } const p = (b - a) * 0.08; return [a - p, b + p]; }
function scatterInto(c, X, Y, R, reg) {
  const xs = R.map((r) => num(X.get(r))), ys = R.map((r) => num(Y.get(r)));
  const [xa, xb] = ext(xs), [ya, yb] = ext(ys);
  const spec = { x: { label: X.name, unit: X.unit, min: xa, max: xb }, y: { label: Y.name, unit: Y.unit, min: ya, max: yb }, series: [{ kind: 'points', x: xs, y: ys, color: 'var(--chart-1)', labels: R.length <= 25 ? R.map((r) => r.rec.name.replace(/\.[^.]+$/, '').slice(0, 12)) : null }], zoom: false };
  if (reg) spec.lines = [{ x0: xa, y0: reg.intercept + reg.slope * xa, x1: xb, y1: reg.intercept + reg.slope * xb, color: 'var(--chart-2)' }];
  c.set(spec);
}
function kvCard(title, pairs, sub) {
  el.out.append(h('section', { class: 'card' }, h('h2', {}, title), sub ? h('p', { class: 'small muted', style: { margin: '0 0 8px' } }, sub) : null,
    h('div', { class: 'kv wide' }, ...pairs.flatMap(([k, v]) => [h('div', { class: 'k' }, k), h('div', { class: 'val', style: { whiteSpace: 'normal' } }, v)]))));
}
function cursor(c) {
  if (c.i !== undefined && chart._meta && chart.spec && chart.spec.type === 'matrix') {
    const { V, res } = chart._meta, i = c.i, j = c.j;
    el.read.textContent = i === j ? V[i].name : `${V[i].name} × ${V[j].name}: r = ${fmt(res.r[i][j])}, p adj = ${pfmt(res.p_adj[i][j])}, n = ${res.n[i][j]}`;
  } else if (c.x !== undefined) el.read.textContent = `x ${fmt(c.x)} · y ${fmt(c.y)}`;
}
async function png(c, name) { const b = await c.png(`Pocket Sound Lab · ${st.project ? st.project.name : ''}`); saveFile(`${safeName(st.project ? st.project.name : 'lab')}_${name}_${stamp()}.png`, 'image/png', b); }

// ---------- exports ----------
export async function datasetCsv(p, ds) {
  const vars = P.variableList(p, ds);
  const head = ['observation_id', 'recording_id', 'recording', 'sha256', 'category', 'label', 'segment_start_s', 'segment_end_s', ...P.OBS_FIELDS.map((f) => f[0]), 'analysed', ...vars.map((v) => (v.id.startsWith('f:') ? v.id.slice(2) : v.id.startsWith('v:') ? p.variables.find((x) => 'v:' + x.id === v.id).name : v.id.slice(2)))];
  const lines = [head.map(csvCell).join(',')];
  for (const r of ds.rows) {
    const o = r.obs;
    lines.push([o.id, r.rec.id, r.rec.name, r.rec.sha256, r.rec.category, r.rec.label, o.seg ? o.seg[0] : 0, o.seg ? o.seg[1] : r.rec.info.duration_s, ...P.OBS_FIELDS.map((f) => o[f[0]]), r.res ? 'yes' : 'no', ...vars.map((v) => v.get(r))].map(csvCell).join(','));
  }
  return lines.join('\n');
}
async function exportDataset() { if (!st.project) return; await saveFile(`${safeName(st.project.name)}_dataset_${stamp()}.csv`, 'text/csv', await datasetCsv(st.project, st.ds)); }
async function exportMeta() { if (!st.project) return; const recs = await P.projectRecordings(st.project.id); await saveFile(`${safeName(st.project.name)}_project_${stamp()}.json`, 'application/json', JSON.stringify({ format: 'pocket-sound-lab-project', version: 1, project: st.project, recordings: recs }, null, 1)); }
async function exportStats() {
  if (!st.lastStats) return toast('Run an analysis first');
  const s = st.lastStats, base = `${safeName(st.project.name)}_${s.type}_${stamp()}`;
  await saveFile(base + '.json', 'application/json', JSON.stringify({ ...s, filter: st.filter, exported_at: new Date().toISOString() }, null, 1));
  let csv = '';
  if (s.type === 'correlation') {
    const V = s.variables, r = s.result;
    csv = ['matrix,' + V.map(csvCell).join(',')];
    for (const [nm, M] of [['r', r.r], ['p_raw', r.p_raw], ['p_adjusted', r.p_adj], ['n', r.n], ['ci_lo', r.ci_lo], ['ci_hi', r.ci_hi]]) { csv.push(''); csv.push(nm + ',' + V.map(csvCell).join(',')); M.forEach((row, i) => csv.push([V[i], ...row].map(csvCell).join(','))); }
    csv = csv.join('\n');
  } else {
    const flat = []; const walk = (o, pre) => { for (const [k, v] of Object.entries(o)) { if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, pre + k + '.'); else if (!Array.isArray(v) || v.length < 12) flat.push([pre + k, Array.isArray(v) ? v.join(' ') : v]); } };
    walk(s.result, ''); csv = 'statistic,value\n' + flat.map((r) => r.map(csvCell).join(',')).join('\n');
  }
  await saveFile(base + '.csv', 'text/csv', csv);
}
async function report() {
  if (!st.project) return;
  const { makeReport } = await import('../report.js');
  const html = await makeReport(st.project, st.ds, rows(), st.filter, { demo: !!st.project.demo });
  await saveFile(`${safeName(st.project.name)}_report_${stamp()}.html`, 'text/html', html);
}
async function demoProject() {
  const { loadDemo } = await import('../demo.js');
  const p = await loadDemo((t) => toast(t));
  if (p) { await refreshProjects(p.id); batch(false); }
}
export { st as labState };
