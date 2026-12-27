// Saved Projects: open, rename, duplicate, delete, export and import ZIP.
import { go } from '../app.js';
import { ICON } from '../icons.js';
import { h, toast, menu, prompt, confirmBox, saveFile, safeName, stamp, fmtBytes } from '../util.js';
import { db, uid } from '../db.js';
import * as P from '../project.js';
import { zip, unzip } from '../zip.js';

let el = {};
export function init(root) {
  el.list = h('section', { class: 'card', style: { padding: 0 } });
  el.zip = h('input', { type: 'file', accept: '.zip,application/zip', class: 'sr', onchange: (e) => importZip(e.target.files[0]) });
  el.store = h('p', { class: 'small muted', style: { margin: 0 } });
  root.append(h('div', { class: 'stack' },
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: newP, html: `${ICON.plus}New project` }), h('button', { class: 'btn', onclick: () => el.zip.click(), html: `${ICON.upload}Import ZIP` }), el.zip),
    el.list, el.store));
}
export async function show() {
  const list = await P.listProjects();
  el.list.innerHTML = '';
  if (!list.length) el.list.append(h('p', { style: { padding: '14px', margin: 0 } }, 'No projects yet. Create one here or in the Research Lab.'));
  for (const p of list) {
    const recs = await P.projectRecordings(p.id);
    const parts = new Set(p.observations.map((o) => o.participant).filter(Boolean)).size;
    el.list.append(h('div', { class: 'list-item' },
      h('div', { class: 'grow' }, h('b', {}, p.name), h('div', { class: 'small muted' }, `${recs.length} recordings · ${p.observations.length} observations · ${p.variables.length} variables${parts ? ` · ${parts} participants` : ''} · changed ${new Date(p.updated).toLocaleDateString()}`)),
      h('button', { class: 'btn', onclick: async () => { await db.put('settings', p.id, 'lastProject'); go('lab'); } }, 'Open'),
      h('button', { class: 'btn icon', 'aria-label': 'More for ' + p.name, onclick: (e) => projMenu(e.currentTarget, p), html: ICON.more })));
  }
  const est = await db.estimate();
  el.store.textContent = est ? `Stored on this device: ${fmtBytes(est.usage || 0)} of about ${fmtBytes(est.quota || 0)} available to the app. Nothing is uploaded.` : 'All data is stored on this device only.';
}
async function newP() { const n = await prompt('New research project', 'Project name', 'My sound study'); if (!n) return; const p = await P.newProject(n); await db.put('settings', p.id, 'lastProject'); go('lab'); }
function projMenu(btn, p) {
  menu(btn, [
    { label: 'Rename…', run: async () => { const n = await prompt('Rename project', 'Name', p.name); if (n) { p.name = n; await P.saveProject(p); show(); } } },
    { label: 'Duplicate', run: () => duplicate(p) },
    { label: 'Export as ZIP', run: () => exportZip(p) },
    '-',
    { label: 'Delete…', danger: true, run: async () => {
      const recs = await P.projectRecordings(p.id);
      if (!(await confirmBox('Delete project?', `Delete "${p.name}" with its ${recs.length} recordings, results and measurements from this device? Export it as ZIP first if you may need it. This cannot be undone.`, 'Delete', true))) return;
      for (const r of recs) await P.deleteRecording(p, r.id);
      await db.del('projects', p.id); toast('Project deleted'); show();
    } },
  ]);
}
async function duplicate(p) {
  const q = JSON.parse(JSON.stringify(p));
  q.id = uid('prj'); q.name = p.name + ' (copy)'; q.created = new Date().toISOString();
  const map = {};
  for (const r of await P.projectRecordings(p.id)) {
    const nr = { ...r, id: uid('rec'), projectId: q.id }; map[r.id] = nr.id;
    await db.put('audio', await db.get('audio', r.id), nr.id); await db.put('recordings', nr);
    for (const res of await db.byIndex('results', 'recording', r.id)) await db.put('results', { ...res, id: res.id + '-c' + q.id.slice(-6), recordingId: nr.id });
  }
  q.observations = q.observations.map((o) => ({ ...o, id: uid('obs'), recId: map[o.recId] }));
  await P.saveProject(q); toast('Project duplicated'); show();
}
export async function projectZip(p) {
  const recs = await P.projectRecordings(p.id), files = [];
  const results = [];
  for (const r of recs) {
    files.push({ name: `audio/${r.id}_${safeName(r.name)}`, data: new Uint8Array(await db.get('audio', r.id)) });
    results.push(...(await db.byIndex('results', 'recording', r.id)));
  }
  const ds = await P.buildDataset(p);
  const { datasetCsv } = await import('./lab.js');
  files.unshift({ name: 'project.json', data: JSON.stringify({ format: 'pocket-sound-lab-project', version: 1, exported_at: new Date().toISOString(), project: p, recordings: recs }, null, 1) },
    { name: 'results.json', data: JSON.stringify(results) }, { name: 'dataset.csv', data: await datasetCsv(p, ds) },
    { name: 'README.txt', data: 'Pocket Sound Lab project export.\nproject.json: project, variables, observations and recording metadata.\nresults.json: acoustic analysis results with their settings.\ndataset.csv: the research dataset.\naudio/: original recordings, unchanged (check with the SHA-256 in project.json).\n' });
  try { const { makeReport } = await import('../report.js'); files.push({ name: 'report.html', data: await makeReport(p, ds, ds.rows, {}) }); } catch { /* report optional */ }
  return zip(files);
}
async function exportZip(p) { toast('Packing the project…'); await saveFile(`${safeName(p.name)}_${stamp()}.zip`, 'application/zip', await projectZip(p)); }
async function importZip(file) {
  el.zip.value = '';
  if (!file) return;
  try {
    const f = await unzip(new Uint8Array(await file.arrayBuffer()));
    if (!f['project.json']) throw new Error('this ZIP has no project.json');
    const meta = JSON.parse(new TextDecoder().decode(f['project.json']));
    if (meta.format !== 'pocket-sound-lab-project') throw new Error('not a Pocket Sound Lab project');
    const p = meta.project, oldId = p.id;
    p.id = uid('prj'); if (await db.get('projects', oldId)) p.name += ' (imported)';
    const map = {};
    for (const r of meta.recordings) {
      const key = Object.keys(f).find((k) => k.startsWith(`audio/${r.id}_`));
      if (!key) continue;
      const nr = { ...r, id: uid('rec'), projectId: p.id }; map[r.id] = nr.id;
      await db.put('audio', f[key].slice().buffer, nr.id); await db.put('recordings', nr);
    }
    if (f['results.json']) for (const res of JSON.parse(new TextDecoder().decode(f['results.json']))) if (map[res.recordingId]) await db.put('results', { ...res, id: res.id + '-i' + p.id.slice(-6), recordingId: map[res.recordingId] });
    p.observations = p.observations.filter((o) => map[o.recId]).map((o) => ({ ...o, recId: map[o.recId] }));
    await P.saveProject(p);
    toast(`Imported ${p.name} with ${Object.keys(map).length} recordings`); show();
  } catch (e) { toast('Import failed: ' + e.message, 6000); }
}
