// Knowledge Database: offline topics with evidence labels and references.
import { h } from '../util.js';
import { anyLabel, explain } from '../catalog.js';

const TAB = { physics: 'Physics of sound', auditory: 'Auditory physiology', cognition: 'Cognition and emotion', health: 'Sound and health', methods: 'Research methods' };
const EV = { established: ['est', 'Established'], preliminary: ['pre', 'Preliminary'], hypothesis: ['hyp', 'Unverified hypothesis'] };
let K = null, el = {}, cur = 'physics', open = new Set();

export function init(root) {
  el.q = h('input', { type: 'search', placeholder: 'Search topics, e.g. loudness, cochlea, HRV', 'aria-label': 'Search the knowledge database', oninput: render });
  el.tabs = h('div', { class: 'tabs', role: 'tablist' });
  el.list = h('div', { class: 'stack' });
  el.foot = h('p', { class: 'hint', style: { margin: 0 } });
  root.append(h('div', { class: 'stack' }, el.q, el.tabs, el.list, el.foot));
}
export async function show() {
  if (!K) {
    try { K = await (await fetch('knowledge/knowledge.json')).json(); }
    catch (e) { el.list.append(h('div', { class: 'notice bad' }, 'The knowledge database could not be loaded: ' + e.message)); return; }
    el.tabs.innerHTML = '';
    for (const d of K.domains) el.tabs.append(h('button', { role: 'tab', 'data-d': d.id, onclick: () => { cur = d.id; el.q.value = ''; render(); } }, TAB[d.id] || d.title));
    const n = K.domains.reduce((a, d) => a + d.topics.length, 0);
    el.foot.textContent = `${n} topics and ${Object.keys(K.references).length} references, version ${K.version}. Everything here works offline. Summaries are written for this app; follow the references for the full evidence. This is not medical advice.`;
  }
  render();
}
function refLine(r) {
  const li = h('li', {}, `${r.authors} (${r.year}). ${r.title}. ${r.venue}. `);
  if (r.doi) li.append(h('a', { href: 'https://doi.org/' + r.doi, target: '_blank', rel: 'noopener' }, 'doi:' + r.doi));
  else if (r.url) li.append(h('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.url.replace(/^https?:\/\//, '')));
  return li;
}
function card(t, dom) {
  const [cls, lab] = EV[t.evidence];
  const isOpen = open.has(t.id);
  const c = h('section', { class: 'card', id: 'kn-' + t.id });
  const head = h('button', { class: 'row nowrap', 'aria-expanded': String(isOpen), style: { width: '100%', background: 'none', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left', minHeight: '44px' },
    onclick: () => { isOpen ? open.delete(t.id) : open.add(t.id); render(); } },
    h('h2', { class: 'grow', style: { margin: 0 } }, t.title), h('span', { class: 'badge ' + cls }, lab));
  c.append(head);
  if (dom) c.append(h('div', { class: 'small muted', style: { marginTop: '2px' } }, dom));
  c.append(h('p', { style: { margin: '8px 0 0' } }, t.summary));
  if (!isOpen) { c.append(h('button', { class: 'btn ghost', style: { marginTop: '8px' }, onclick: () => { open.add(t.id); render(); } }, 'Read more and references')); return c; }
  for (const p of t.body) c.append(h('p', { style: { margin: '10px 0 0' } }, p));
  if (t.in_app) c.append(h('div', { class: 'notice info', style: { marginTop: '12px' } }, h('b', {}, 'In this app: '), `${anyLabel(t.in_app)}. ${explain(t.in_app)}`));
  c.append(h('h3', { style: { fontSize: '.95em', margin: '14px 0 6px' } }, 'References'));
  c.append(h('ol', { class: 'small', style: { margin: 0, paddingLeft: '20px' } }, t.refs.map((k) => refLine(K.references[k]))));
  c.append(h('button', { class: 'btn ghost', style: { marginTop: '8px' }, onclick: () => { open.delete(t.id); render(); } }, 'Show less'));
  return c;
}
function render() {
  if (!K) return;
  const q = el.q.value.trim().toLowerCase();
  for (const b of el.tabs.children) b.setAttribute('aria-selected', String(!q && b.dataset.d === cur));
  el.list.innerHTML = '';
  if (q) {
    const words = q.split(/\s+/);
    const hits = [];
    for (const d of K.domains) for (const t of d.topics) {
      const text = [t.title, t.summary, ...t.body, ...t.refs.map((k) => K.references[k].title + ' ' + K.references[k].authors)].join(' ').toLowerCase();
      if (words.every((w) => text.includes(w))) hits.push([t, TAB[d.id]]);
    }
    el.list.append(h('p', { class: 'small muted', style: { margin: 0 } }, hits.length ? `${hits.length} topic${hits.length > 1 ? 's' : ''} match "${el.q.value.trim()}"` : `Nothing matches "${el.q.value.trim()}". Try a shorter word.`));
    for (const [t, dn] of hits) el.list.append(card(t, dn));
    return;
  }
  const d = K.domains.find((x) => x.id === cur);
  el.list.append(h('p', { class: 'muted', style: { margin: 0 } }, d.intro));
  for (const t of d.topics) el.list.append(card(t));
}
export function openTopic(id) {
  if (!K) return;
  for (const d of K.domains) if (d.topics.some((t) => t.id === id)) { cur = d.id; open.add(id); el.q.value = ''; render(); document.getElementById('kn-' + id)?.scrollIntoView(); }
}
