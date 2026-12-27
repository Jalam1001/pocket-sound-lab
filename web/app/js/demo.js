// Demonstration correlation study built from the app's synthetic sample
// recordings. Acoustic variables only: no human responses are invented.
import * as P from './project.js';
import { openBytes, closeItem } from './audio.js';

export const DEMO_NAME = 'Demonstration study: natural and mechanical sounds';
export async function loadDemo(say = () => {}) {
  const idx = await (await fetch('samples/index.json')).json();
  const files = idx.files.filter((f) => f.demo);
  const existing = (await P.listProjects()).find((p) => p.demo && p.name === DEMO_NAME);
  if (existing) return existing;
  const p = await P.newProject(DEMO_NAME);
  Object.assign(p, {
    demo: true,
    objective: 'Show, with synthetic sounds, how acoustic variables differ between natural sound models (rain, water, wind, birdsong) and mechanical or urban sound models (motors, pumps, fans, traffic, hum), and which acoustic variables are strongly related to each other.',
    hypotheses: 'Natural models have higher spectral entropy and spectral centroid than mechanical models. Mechanical models are more regular in rhythm and more harmonic. Several spectral variables are strongly interdependent.',
    methodology: `${files.length} synthetic recordings (4 s, 44.1 kHz, 16-bit mono WAV) made by the app's sample generator with fixed random seeds were analysed with the default settings (FFT 4096, Hann window, 50% overlap, whole file). Each recording is one observation. Sounds are grouped as Natural or Mechanical and urban in the Experimental group field.`,
    description: 'Synthetic sound models only; there are no participants and no human-response measurements. Results describe these models and say nothing about real environments or people.',
  });
  let n = 0;
  for (const f of files) {
    say(`Adding sample ${++n} of ${files.length}`);
    const bytes = new Uint8Array(await (await fetch('samples/' + f.file)).arrayBuffer());
    const it = await openBytes(f.file, bytes, 'audio/wav');
    const rec = await P.addRecording(p, it, { category: f.category });
    rec.label = f.label; rec.description = f.description;
    await (await import('./db.js')).db.put('recordings', rec);
    await closeItem(it);
    const o = p.observations[p.observations.length - 1];
    o.group = ['Mechanical sounds', 'Urban noise'].includes(f.category) ? 'Mechanical and urban' : 'Natural';
    o.condition = 'Synthetic model'; o.equipment = 'None (generated)'; o.notes = f.description;
  }
  await P.saveProject(p);
  return p;
}
