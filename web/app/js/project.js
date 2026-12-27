// Research project data model and dataset construction.
//  Project      {id, name, objective, methodology, description, variables[], observations[], created, updated}
//  Recording    {id, projectId, name, size, mime, sha256, info, category, label, description, calId, recorded, added}
//  Observation  {id, recId, seg:[start,end]|null, participant, session, order, condition, group, baseline,
//                volume, listen_s, equipment, environment, notes, custom{varId: value}}
//  Result       {id, recId, seg, paramsKey, ...analysis without heavy visual data}
// Raw audio, derived features and statistics are stored separately.
import { db, uid } from './db.js';
import { S, params } from './app.js';
import { flatten, units, anyLabel } from './catalog.js';

export const CATEGORIES = ['Human speech', 'Poetry and recitation', 'Music', 'Classical music', 'Chanting', 'Meditation sounds', 'Birdsong', 'Rainfall', 'Flowing water', 'Wind', 'Forest sounds', 'Mechanical sounds', 'Urban noise', 'Synthetic tones'];
export const OBS_FIELDS = [
  ['participant', 'Participant ID', 'text'], ['session', 'Session', 'number'], ['order', 'Presentation order', 'number'], ['condition', 'Experimental condition', 'text'],
  ['group', 'Experimental group', 'text'], ['baseline', 'Baseline measurement', 'bool'], ['volume', 'Playback volume', 'text'], ['listen_s', 'Listening duration (s)', 'number'],
  ['equipment', 'Playback equipment', 'text'], ['environment', 'Environment', 'text'], ['notes', 'Notes', 'text'],
];
export const VAR_KINDS = [['rating', 'Subjective rating'], ['physiological', 'Externally measured physiological'], ['condition', 'Experimental condition'], ['other', 'Other measurement']];
export const PRESET_VARS = [
  ['Pleasantness', 'rating', '1-7'], ['Relaxation', 'rating', '1-7'], ['Emotional valence', 'rating', '1-9'], ['Arousal', 'rating', '1-9'], ['Perceived stress', 'rating', '0-10'],
  ['Alertness', 'rating', '1-7'], ['Attention', 'rating', '1-7'], ['Mental energy', 'rating', '1-7'], ['Mood', 'rating', '1-7'],
  ['Heart rate', 'physiological', 'bpm'], ['Heart rate variability (RMSSD)', 'physiological', 'ms'], ['Systolic blood pressure', 'physiological', 'mmHg'], ['Diastolic blood pressure', 'physiological', 'mmHg'],
  ['Respiratory rate', 'physiological', 'breaths/min'], ['Skin conductance', 'physiological', 'µS'],
];

export async function listProjects() { return (await db.all('projects')).sort((a, b) => b.updated.localeCompare(a.updated)); }
export async function newProject(name) {
  const p = { id: uid('prj'), name, objective: '', hypotheses: '', methodology: '', description: '', variables: [], observations: [], created: new Date().toISOString(), updated: new Date().toISOString() };
  await db.put('projects', p); return p;
}
export async function saveProject(p) { p.updated = new Date().toISOString(); await db.put('projects', p); return p; }
export async function projectRecordings(pid) { return db.byIndex('recordings', 'project', pid); }
export async function addRecording(p, item, fields = {}) {
  const rec = {
    id: uid('rec'), projectId: p.id, name: item.name, size: item.size, mime: item.mime, sha256: item.info.sha256, info: item.info,
    category: fields.category || item.category || '', label: '', description: '', calId: item.calId || null, recorded: item.recorded || null, added: new Date().toISOString(),
  };
  await db.put('audio', item.bytes.buffer.slice(item.bytes.byteOffset, item.bytes.byteOffset + item.bytes.byteLength), rec.id);
  await db.put('recordings', rec);
  p.observations.push(newObs(rec.id, item.seg || null));
  return rec;
}
export function newObs(recId, seg) { return { id: uid('obs'), recId, seg: seg || null, participant: '', session: null, order: null, condition: '', group: '', baseline: false, volume: '', listen_s: null, equipment: '', environment: '', notes: '', custom: {} }; }
export async function deleteRecording(p, recId) {
  p.observations = p.observations.filter((o) => o.recId !== recId);
  await db.del('recordings', recId); await db.del('audio', recId);
  for (const r of await db.byIndex('results', 'recording', recId)) await db.del('results', r.id);
}
export function paramsKey(seg, cal) { return JSON.stringify([params({ segStart: seg ? seg[0] : 0, segEnd: seg ? seg[1] : 0, cal }), S.eng ? S.eng.kind : '']); }
export function slimResult(res) {
  const { viz, ...rest } = res; // visual data is recomputed on demand
  return rest;
}
export async function resultFor(rec, obs) {
  const cal = rec.calId ? await db.get('calibrations', rec.calId) : null;
  const key = paramsKey(obs.seg, cal);
  const list = await db.byIndex('results', 'recording', rec.id);
  return list.find((r) => r.paramsKey === key) || null;
}

// Build the dataset: one row per observation with its fields, acoustic
// features (from the result for the current settings) and custom variables.
export async function buildDataset(p) {
  const recs = Object.fromEntries((await projectRecordings(p.id)).map((r) => [r.id, r]));
  const rows = [], featKeys = new Set(), featUnits = {};
  for (const o of p.observations) {
    const rec = recs[o.recId];
    if (!rec) continue;
    const res = await resultFor(rec, o);
    const f = res ? flatten(res) : {};
    if (res) { Object.assign(featUnits, units(res)); Object.keys(f).forEach((k) => featKeys.add(k)); }
    rows.push({ obs: o, rec, res, feats: f });
  }
  const keys = [...featKeys].filter((k) => rows.some((r) => typeof r.feats[k] === 'number' && Number.isFinite(r.feats[k])));
  return { rows, featKeys: keys, featUnits };
}
export function obsLabel(r) {
  const o = r.obs, seg = o.seg ? ` [${o.seg[0].toFixed(1)}-${o.seg[1].toFixed(1)} s]` : '';
  return r.rec.name.replace(/\.[^.]+$/, '') + seg + (o.participant ? ` · ${o.participant}` : '') + (o.session != null && o.session !== '' ? ` · s${o.session}` : '');
}
// Variables available for analysis
export function variableList(p, ds) {
  const out = [];
  for (const k of ds.featKeys) out.push({ id: 'f:' + k, name: anyLabel(k), unit: ds.featUnits[k] || '', type: 'numeric', kind: 'acoustic', get: (r) => r.feats[k] });
  for (const v of p.variables) out.push({ id: 'v:' + v.id, name: v.name, unit: v.unit || '', type: v.type, kind: v.kind, get: (r) => r.obs.custom[v.id] });
  out.push({ id: 'o:session', name: 'Session', unit: '', type: 'numeric', kind: 'condition', get: (r) => r.obs.session });
  out.push({ id: 'o:order', name: 'Presentation order', unit: '', type: 'numeric', kind: 'condition', get: (r) => r.obs.order });
  out.push({ id: 'o:listen_s', name: 'Listening duration', unit: 's', type: 'numeric', kind: 'condition', get: (r) => r.obs.listen_s });
  out.push({ id: 'o:duration', name: 'Recording duration', unit: 's', type: 'numeric', kind: 'acoustic', get: (r) => (r.res ? r.res.segment.duration_s : r.rec.info.duration_s) });
  return out;
}
export function groupingList(p) {
  const g = [
    { id: 'g:category', name: 'Sound category', get: (r) => r.rec.category },
    { id: 'g:condition', name: 'Experimental condition', get: (r) => r.obs.condition },
    { id: 'g:group', name: 'Experimental group', get: (r) => r.obs.group },
    { id: 'g:participant', name: 'Participant', get: (r) => r.obs.participant },
    { id: 'g:session', name: 'Session', get: (r) => (r.obs.session == null ? '' : String(r.obs.session)) },
    { id: 'g:baseline', name: 'Baseline or not', get: (r) => (r.obs.baseline ? 'baseline' : 'listening') },
  ];
  for (const v of p.variables) if (v.type === 'categorical') g.push({ id: 'v:' + v.id, name: v.name, get: (r) => r.obs.custom[v.id] ?? '' });
  return g;
}
export function isRepeated(rows) {
  const parts = rows.map((r) => r.obs.participant).filter(Boolean);
  const recs = rows.map((r) => r.obs.recId);
  return new Set(parts).size < parts.length || new Set(recs).size < recs.length;
}
