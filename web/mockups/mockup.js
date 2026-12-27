// Static mock-up of the six screens for layout approval. Sample numbers only.
import { ICON, LOGO } from '../app/js/icons.js';
const q = new URLSearchParams(location.search);
const view = q.get('view') || 'live';
if (q.get('theme')) document.documentElement.dataset.theme = q.get('theme');

const NAV = [['live', 'Live'], ['file', 'Files'], ['lab', 'Lab'], ['projects', 'Projects'], ['knowledge', 'Knowledge'], ['settings', 'Settings']];
const TITLES = { live: 'Live Sound', file: 'File Analysis', lab: 'Research Laboratory', projects: 'Saved Projects', knowledge: 'Knowledge Database', settings: 'Settings and Calibration' };

function shell(body) {
  return `<div class="app">
  <nav class="nav" aria-label="Sections">${NAV.map(([k, l]) => `<button ${k === view ? 'aria-current="page"' : ''}><span class="ind"></span>${ICON[k]}<span>${l}</span></button>`).join('')}</nav>
  <div class="content">
   <header class="topbar"><div class="brand">${LOGO}<div style="min-width:0"><h1>${TITLES[view]}</h1><div class="sub">Pocket Sound Lab 0.1</div></div></div>
   <span class="chip warn"><span class="dot"></span>Uncalibrated</span></header>
   <main class="main">${body}</main>
  </div></div><div class="mockflag">MOCK-UP · sample data</div>`;
}
const sel = (label, opts, wide) => `<label class="field ${wide ? 'grow' : ''}"><span>${label}</span><select>${opts.map(o => `<option>${o}</option>`).join('')}</select></label>`;
const kv = (rows) => `<div class="kv">${rows.map(([k, v, u, na]) => `<div class="k">${k}<button class="info-btn" aria-label="Explain">i</button></div><div class="val ${na ? 'na' : ''}">${v}${u ? `<span class="u">${u}</span>` : ''}</div>`).join('')}</div>`;

const V = {};
V.live = () => `<div class="cols two"><div class="stack">
 <section class="card">
  <div class="row" style="justify-content:space-between"><span class="label">DIGITAL LEVEL · FAST 125 ms</span><span class="chip"><span class="dot" style="color:var(--bad)"></span>00:01:24</span></div>
  <div class="big-readout"><span class="value">−31.6</span><span class="unit">dBFS</span></div>
  <div class="meterbar" style="margin:8px 0 12px"><i style="width:62%"></i></div>
  <div class="stats">
   <div class="stat"><span class="label">MIN</span><div class="v">−58.2 <span class="u">dBFS</span></div></div>
   <div class="stat"><span class="label">MAX</span><div class="v">−12.4 <span class="u">dBFS</span></div></div>
   <div class="stat"><span class="label">Leq</span><div class="v">−29.8 <span class="u">dBFS</span></div></div>
   <div class="stat"><span class="label">DOMINANT</span><div class="v">1240 <span class="u">Hz</span></div></div>
  </div>
  <div class="row nowrap" style="margin-top:12px"><button class="btn go grow">${ICON.play}Start</button><button class="btn grow">${ICON.pause}Pause</button><button class="btn icon stop" aria-label="Stop">${ICON.stop}</button><button class="btn icon" aria-label="Reset">${ICON.reset}</button></div>
  <p class="hint" style="margin:10px 0 0">dB SPL appears after calibration in Settings.</p>
 </section>
 <section class="card chart-card"><div class="chart-head">${sel('View', ['Scrolling spectrogram', 'Spectrum (FFT)', 'Waveform', 'Level over time'], true)}
   <button class="btn icon ghost" aria-label="Save picture">${ICON.image}</button></div>
  <div class="chart-box"><canvas data-draw="spectrogram"></canvas></div>
  <div class="readline">Cursor: 0:48.2 · 2480 Hz · −71 dB</div></section>
 </div><div class="stack">
 <section class="card"><h2>Recording and display</h2>
  <div class="row" style="align-items:flex-end"><button class="btn rec" aria-pressed="false"><span class="recdot"></span>Record</button>${sel('Record length', ['30 seconds', '1 minute', '5 minutes', 'Until stopped'], true)}</div>
  <div class="row" style="margin-top:10px">${sel('Updates', ['10 a second', '4 a second', '1 a second'], true)}${sel('FFT size', ['4096', '2048', '8192'], true)}</div>
 </section>
 <section class="card"><h2>Microphone</h2>
  <p class="small" style="margin:0">Unprocessed source, 48000 Hz, mono, 16-bit. Echo cancellation off, noise suppression off, automatic gain off.</p>
  <p class="hint" style="margin:8px 0 0">The app reports what the phone actually grants. A phone microphone is not equally sensitive at all frequencies, so levels stay digital until calibrated.</p></section>
 </div></div>`;

V.file = () => `<div class="stack">
 <div class="row nowrap"><button class="btn primary grow">${ICON.open}Open MP3 or WAV</button><button class="btn icon" aria-label="Analysis settings">${ICON.tune}</button><button class="btn icon" aria-label="Export">${ICON.download}</button></div>
 ${sel('File (3 open)', ['rain_on_roof.wav · 1:30 · stereo 44.1 kHz', 'birdsong_dawn.mp3', 'tone_440.wav'], true)}
 <section class="card"><div class="player"><button class="btn icon primary" aria-label="Play">${ICON.play}</button>
   <input type="range" value="34" aria-label="Seek"><span class="timecode">0:31 / 1:30</span></div>
  <div class="row" style="margin-top:8px"><span class="chip">Segment 0:20.0 – 0:40.0</span><label class="switch"><input type="checkbox" checked> Loop segment</label><button class="btn ghost" style="margin-left:auto">Analyse segment</button></div></section>
 <div class="cols two"><section class="card chart-card"><div class="chart-head">${sel('Chart', ['Spectrogram', 'Waveform', 'FFT spectrum', 'Power spectral density', 'Band energy', 'Amplitude envelope', 'Autocorrelation', 'Pitch over time', 'Loudness over time', 'Stereo comparison', 'Harmonics', 'Spectral features over time'], true)}
   <button class="btn icon ghost" aria-label="Zoom in">${ICON.zoomin}</button><button class="btn icon ghost" aria-label="Zoom out">${ICON.zoomout}</button><button class="btn icon ghost" aria-label="Fit">${ICON.fit}</button></div>
   <div class="chart-box tall"><canvas data-draw="spectrogram2"></canvas></div><div class="readline">Cursor: 0:24.6 · 3 150 Hz · −64.2 dB</div></section>
 <div>
  <details class="group" open><summary>Levels and loudness</summary>${kv([['Integrated loudness', '−23.4', 'LUFS'], ['Loudness range', '6.2', 'LU'], ['True peak', '−3.1', 'dBTP'], ['RMS level', '−26.0', 'dBFS'], ['Crest factor', '13.2', 'dB'], ['Sound pressure level', 'Needs calibration', '', 1]])}</details>
  <details class="group"><summary>Spectrum</summary></details>
  <details class="group"><summary>Frequency bands</summary></details>
  <details class="group"><summary>Pitch and harmonics</summary></details>
  <details class="group"><summary>Time and rhythm</summary></details>
  <details class="group"><summary>Stereo</summary></details>
  <details class="group"><summary>File details</summary></details>
 </div></div></div>`;

V.lab = () => `<div class="stack">
 <div class="row" style="align-items:flex-end">${sel('Project', ['Nature and city sounds (24 recordings)', 'Poetry recitation study'], true)}<button class="btn icon" aria-label="More">${ICON.more}</button></div>
 <div class="row nowrap"><button class="btn grow">${ICON.plus}Add recordings</button><button class="btn primary grow">Analyse all</button></div>
 <section class="card"><div class="row nowrap"><span class="grow"><b>Analysing 9 of 24</b><br><span class="small muted">birdsong_07.mp3</span></span><button class="btn ghost">Cancel</button></div><div class="progress" style="margin-top:8px"><i style="width:37%"></i></div></section>
 <section class="card"><h2>Dataset <span class="small muted" style="font-weight:500">24 rows · 8 variables</span></h2><div class="row" style="margin-bottom:10px;align-items:flex-end">${sel('Show', ['All categories', 'Rainfall', 'Birdsong', 'Urban noise'], true)}<button class="btn icon" aria-label="Add variable">${ICON.plus}</button><button class="btn icon" aria-label="Import CSV">${ICON.upload}</button></div>
  <div class="table-wrap"><table class="data"><thead><tr><th>Recording</th><th>Category</th><th>Condition</th><th>Integrated<span class="vt">LUFS · acoustic</span></th><th>Spectral entropy<span class="vt">bits · acoustic</span></th><th>Centroid<span class="vt">Hz · acoustic</span></th><th>Relaxation<span class="vt">1–7 · rating</span></th><th>Heart rate<span class="vt">bpm · external</span></th></tr></thead><tbody>
  ${[['rain_01', 'Rainfall', 'A', -28.1, 7.42, 2310, 6, 64], ['rain_02', 'Rainfall', 'A', -26.4, 7.38, 2475, 6, 66], ['birds_01', 'Birdsong', 'A', -31.2, 5.11, 3840, 5, 68], ['street_01', 'Urban noise', 'B', -19.8, 6.95, 1220, 2, 77], ['street_02', 'Urban noise', 'B', -21.0, 6.80, 1105, null, 75]].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td>${r.slice(3).map(v => v === null ? '<td class="miss">missing</td>' : `<td class="n">${v}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div></section>
 <div class="cols half"><section class="card chart-card"><div class="chart-head">${sel('Analysis', ['Correlation matrix', 'Scatter and regression', 'Compare groups', 'PCA', 'Describe variables'], true)}${sel('Method', ['Spearman', 'Pearson'])}</div>
   <div class="chart-box tall"><canvas data-draw="heatmap"></canvas></div><div class="readline">Spectral entropy × Relaxation: ρ = 0.61, n = 22, p (Holm) = 0.018</div></section>
  <section class="card chart-card"><div class="chart-head">${sel('X', ['Spectral entropy'], true)}${sel('Y', ['Relaxation'], true)}</div><div class="chart-box tall"><canvas data-draw="scatter"></canvas></div>
   <div class="readline">y = 1.84 x − 7.9 · R² = 0.37 · n = 22</div></section></div>
 <div class="notice">Correlation is not causation. 6 of 24 recordings come from the same participant, so observations are not independent.</div>
 <div class="row"><button class="btn primary">${ICON.report}Make HTML report</button><button class="btn">${ICON.download}Export dataset CSV</button></div>
</div>`;

V.projects = () => `<div class="stack"><div class="row"><button class="btn primary">${ICON.plus}New project</button><button class="btn">${ICON.upload}Import ZIP</button></div>
 <section class="card" style="padding:0">${[['Nature and city sounds', '24 recordings · 8 variables · changed 27 Dec 2026'], ['Poetry recitation study', '12 recordings · 3 participants · changed 20 Dec 2026'], ['Synthetic tone checks', '11 test signals · changed 18 Dec 2026']].map(([t, s]) => `<div class="list-item"><div class="grow"><b>${t}</b><div class="small muted">${s}</div></div><button class="btn">Open</button><button class="btn icon" aria-label="More">${ICON.more}</button></div>`).join('')}</section>
 <div class="menu" style="position:relative;max-width:300px;margin-left:auto"><button>Rename</button><button>Duplicate</button><button>Export as ZIP</button><hr><button style="color:var(--bad)">Delete…</button></div></div>`;

V.knowledge = () => `<div class="stack"><input type="search" placeholder="Search topics, e.g. loudness, cochlea, HRV" aria-label="Search">
 <div class="tabs" role="tablist">${['Physics of sound', 'Auditory physiology', 'Cognition and emotion', 'Sound and health', 'Research methods'].map((t, i) => `<button role="tab" aria-selected="${i === 3}">${t}</button>`).join('')}</div>
 <section class="card"><div class="row"><h2 class="grow" style="margin:0">Noise exposure and hearing</h2><span class="badge est">Established</span></div>
  <p>Long exposure to loud sound damages the hair cells of the inner ear. Damage depends on level and duration together: each 3 dB rise halves the safe time in the NIOSH method.</p>
  <h3 style="font-size:.95em;margin:12px 0 6px">References</h3><ol class="small" style="margin:0;padding-left:20px"><li>Basner M. et al. (2014). Auditory and non-auditory effects of noise on health. The Lancet. doi:10.1016/S0140-6736(13)61613-X</li><li>NIOSH (1998). Criteria for a Recommended Standard: Occupational Noise Exposure. Publication 98-126.</li></ol></section>
 <section class="card"><div class="row"><h2 class="grow" style="margin:0">Music for stress and anxiety</h2><span class="badge pre">Preliminary</span></div><p class="small muted" style="margin:6px 0 0">Meta-analyses find moderate average effects with wide variation between studies…</p></section>
 <section class="card"><div class="row"><h2 class="grow" style="margin:0">Specific frequencies that heal</h2><span class="badge hyp">Unverified hypothesis</span></div><p class="small muted" style="margin:6px 0 0">No controlled evidence supports claims about single "healing" tones…</p></section></div>`;

V.settings = () => `<div class="cols half"><div class="stack"><section class="card"><h2>Microphone calibration</h2>
 <div class="notice info">Play a steady sound, measure it with a sound level meter or acoustic calibrator held next to the phone, then type that reading here.</div>
 <div class="row" style="margin-top:12px;align-items:flex-end"><label class="field grow"><span>Reference level (dB SPL)</span><input type="number" value="94.0"></label><label class="field grow"><span>Reference frequency (Hz)</span><input type="number" value="1000"></label></div>
 <div class="row" style="margin-top:10px"><button class="btn primary grow">Measure and calibrate</button></div>
 <p class="small" style="margin:10px 0 0">Measured: −35.8 dBFS → offset +129.8 dB</p>
 <p class="hint">One-point calibration sets the level at one frequency only. It does not correct the phone microphone's frequency response, and it does not make the phone a certified sound level meter.</p>
 ${sel('Saved profile', ['OnePlus 8 Pro · 48 kHz · unprocessed · 27 Dec 2026', 'Uncalibrated'])}</section></div>
 <div class="stack"><section class="card"><h2>Analysis defaults</h2><div class="row">${sel('FFT size', ['4096', '1024', '2048', '8192', '16384'], true)}${sel('Window', ['Hann', 'Hamming', 'Blackman', 'Rectangular'], true)}</div><div class="row" style="margin-top:10px">${sel('Overlap', ['50 %', '75 %', '0 %'], true)}${sel('Channel', ['Mono mix', 'Left', 'Right'], true)}</div></section>
 <section class="card"><h2>Display</h2><div class="row">${sel('Theme', ['Dark, high contrast', 'Light, high contrast'], true)}${sel('Text size', ['Normal', 'Large', 'Extra large'], true)}</div></section>
 <section class="card"><h2>Engine</h2>${sel('Computation engine', ['Native C (Android NDK)', 'WebAssembly'])}<div class="row" style="margin-top:10px"><button class="btn grow">Run benchmark on this device</button></div></section>
 <section class="card"><h2>Your data</h2><p class="small" style="margin:0 0 10px">Everything stays on this device. No uploads, no account, no tracking.</p><button class="btn" style="color:var(--bad);border-color:var(--bad)">${ICON.trash}Delete all data…</button></section></div></div>`;

document.body.innerHTML = shell(V[view]());

// ---- sample drawings (deterministic) ----
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function setup(c) { const r = c.getBoundingClientRect(); c.width = r.width * 2; c.height = r.height * 2; const g = c.getContext('2d'); g.scale(2, 2); return [g, r.width, r.height]; }
function axes(g, w, h, xl, yl) {
  g.strokeStyle = css('--grid'); g.lineWidth = 1; g.font = '12px system-ui'; g.fillStyle = css('--text-2');
  for (let i = 0; i <= 4; i++) { const y = 10 + (h - 40) * i / 4; g.beginPath(); g.moveTo(48, y); g.lineTo(w - 8, y); g.stroke(); }
  g.fillText(yl, 4, 14); g.fillText(xl, w - 70, h - 6);
}
function heat(v) { // perceptual dark-to-bright map
  const s = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]];
  const x = Math.max(0, Math.min(1, v)) * (s.length - 1), i = Math.floor(x), f = x - i, a = s[i], b = s[Math.min(i + 1, s.length - 1)];
  return `rgb(${a[0] + (b[0] - a[0]) * f | 0},${a[1] + (b[1] - a[1]) * f | 0},${a[2] + (b[2] - a[2]) * f | 0})`;
}
const D = {
  spectrogram(g, w, h) {
    const cols = 120, rows = 60, cw = (w - 56) / cols, rh = (h - 40) / rows;
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) {
      const f = 1 - y / rows; let v = 0.25 + 0.35 * Math.exp(-f * 3) + 0.1 * rnd();
      if (Math.abs(y - 40 + 6 * Math.sin(x / 9)) < 1.5) v += 0.5; if (Math.abs(y - 20 + 3 * Math.sin(x / 9)) < 1) v += 0.35;
      g.fillStyle = heat(v); g.fillRect(48 + x * cw, 10 + y * rh, cw + 1, rh + 1);
    }
    axes(g, w, h, 'time (s)', 'kHz'); g.fillStyle = css('--text-2'); ['8', '4', '2', '1', '0.5'].forEach((t, i) => g.fillText(t, 20, 18 + i * (h - 40) / 4));
  },
  spectrogram2(g, w, h) { this.spectrogram(g, w, h); },
  heatmap(g, w, h) {
    const n = 6, L = ['LUFS', 'Entropy', 'Centroid', 'Flatness', 'Relax', 'HR'], s = Math.min(w - 90, h - 50) / n;
    const M = [[1, .2, .5, .3, -.6, .55], [.2, 1, -.1, .8, .61, -.3], [.5, -.1, 1, .2, -.2, .3], [.3, .8, .2, 1, .4, -.1], [-.6, .61, -.2, .4, 1, -.7], [.55, -.3, .3, -.1, -.7, 1]];
    g.font = '12px system-ui';
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const r = M[i][j]; g.fillStyle = r >= 0 ? `rgba(92,211,255,${Math.abs(r)})` : `rgba(255,123,123,${Math.abs(r)})`;
      g.fillRect(80 + j * s, 8 + i * s, s - 2, s - 2); g.fillStyle = Math.abs(r) > .5 ? '#000' : css('--text'); g.fillText(r.toFixed(2), 84 + j * s, 8 + i * s + s / 2 + 4);
    }
    g.fillStyle = css('--text-2'); L.forEach((l, i) => { g.fillText(l, 6, 8 + i * s + s / 2 + 4); g.save(); g.translate(80 + i * s + s / 2, 8 + n * s + 6); g.fillText(l, -16, 10); g.restore(); });
  },
  scatter(g, w, h) {
    axes(g, w, h, 'entropy (bits)', 'rating');
    g.fillStyle = css('--chart-1');
    for (let i = 0; i < 22; i++) { const x = rnd(), y = 0.2 + 0.6 * x + 0.25 * (rnd() - .5); g.beginPath(); g.arc(56 + x * (w - 80), h - 34 - y * (h - 50), 5, 0, 7); g.fill(); }
    g.strokeStyle = css('--chart-2'); g.lineWidth = 3; g.beginPath(); g.moveTo(56, h - 34 - .2 * (h - 50)); g.lineTo(w - 24, h - 34 - .8 * (h - 50)); g.stroke();
  },
};
document.querySelectorAll('canvas[data-draw]').forEach(c => { const [g, w, h] = setup(c); D[c.dataset.draw](g, w, h); });
document.body.dataset.ready = '1';
