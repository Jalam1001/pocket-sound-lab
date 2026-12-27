// Self-contained interactive HTML research report. Statistics come from the
// shared C engine; the report embeds its data, charts (inline SVG) and a
// small explorer script, so it works offline and on GitHub Pages.
import { S, OP, APP_VERSION, paramsRecord } from './app.js';
import * as P from './project.js';
import { db } from './db.js';
import * as G from './report-svg.js';

const E = G.rsvgEsc, F = G.rsvgFmt;
const REPORT_FEATS = ['loudness.integrated_lufs', 'levels.rms_dbfs', 'levels.crest_factor_db', 'loudness.loudness_range_lu', 'spectral.centroid_hz', 'spectral.bandwidth_hz',
  'spectral.entropy_norm', 'spectral.flatness', 'spectral.rolloff85_hz', 'spectral.slope_db_oct', 'pitch.hnr_db', 'pitch.f0_median_hz', 'temporal.onset_rate_per_s',
  'temporal.rhythm_regularity', 'temporal.envelope_cv', 'temporal.zcr_per_s', 'bands.low_high_db', 'weighted.laeq_db'];
const REFS = ['itu1770', 'ebu3342', 'iec61672', 'welch1967', 'decheveigne2002', 'bello2005', 'peeters2011', 'spearman1904', 'fisher1915', 'benjamini1995', 'welch1947', 'mann1947', 'kruskal1952', 'brown1974', 'jolliffe2016', 'lakens2013', 'wasserstein2016', 'button2013', 'bakdash2017', 'hernan2020'];
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const pf = (p) => (p == null || !Number.isFinite(p) ? '—' : p < 0.0001 ? '< 0.0001' : p.toFixed(4));
const PAL = ['#4c9bff', '#ff9d3c', '#b58cff', '#3ccf8e', '#ff6b6b', '#f2c94c', '#7fd6ff', '#e38ad6'];

export async function makeReport(p, ds, rowsIn, filter, opts = {}) {
  const eng = S.eng;
  const ver = await eng.call(OP.VERSION, 0, []);
  let K = null; try { K = await (await fetch('knowledge/knowledge.json')).json(); } catch (e) { /* references section says so */ }
  const R = rowsIn.filter((r) => r.res);
  const notAnalysed = rowsIn.length - R.length;
  const all = P.variableList(p, ds).filter((v) => v.type === 'numeric');
  const usable = (v) => { const x = R.map((r) => num(v.get(r))).filter(Number.isFinite); return x.length >= 3 && Math.max(...x) > Math.min(...x); };
  const acoustic = REPORT_FEATS.map((k) => all.find((v) => v.id === 'f:' + k)).filter((v) => v && usable(v));
  const human = all.filter((v) => ['rating', 'physiological', 'other'].includes(v.kind) && v.id.startsWith('v:') && usable(v));
  const V = [...acoustic, ...human];
  const rep = P.isRepeated(R) ? 1 : 0;
  const parts = new Set(R.map((r) => r.obs.participant).filter(Boolean));
  const cats = [...new Set(R.map((r) => r.rec.category || 'Uncategorised'))].sort();
  const catColor = (c) => PAL[cats.indexOf(c) % PAL.length];
  const sec = []; const toc = [];
  const add = (id, title, html) => { toc.push([id, title]); sec.push(`<section id="${id}"><h2>${E(title)}</h2>${html}</section>`); };
  const limits = [];

  // 1. objective, 2. methodology
  add('objective', 'Research objective', `<p>${E(p.objective || 'No objective was written for this project.')}</p>${p.hypotheses ? `<h3>Research questions and hypotheses</h3><p>${E(p.hypotheses)}</p>` : ''}`);
  add('methods', 'Experimental methodology', `<p>${E(p.methodology || 'No methodology was written for this project.')}</p>
   <p>Acoustic variables were extracted automatically by Pocket Sound Lab ${E(APP_VERSION)} (algorithm version ${E(ver.algorithm_version)}, statistics version ${E(ver.stats_version || '')}, engine ${E(eng.kind)}). Each recording or defined segment is one observation. Subjective ratings and physiological values were entered by the researcher or imported from CSV; the app does not measure physiology through the microphone.</p>`);

  // 3. dataset
  const cnt = {}; for (const r of R) { const c = r.rec.category || 'Uncategorised'; cnt[c] = (cnt[c] || 0) + 1; }
  const fdesc = [filter && filter.cat && `category "${filter.cat}"`, filter && filter.cond && `condition "${filter.cond}"`, filter && filter.part && `participant "${filter.part}"`].filter(Boolean).join(', ');
  add('dataset', 'Dataset', `<p>${E(p.description || '')}</p>
   <table class="data"><tbody>
   <tr><th>Observations in report</th><td>${R.length}${notAnalysed ? ` (${notAnalysed} more not yet analysed were left out)` : ''}</td></tr>
   <tr><th>Recordings</th><td>${new Set(R.map((r) => r.rec.id)).size}</td></tr>
   <tr><th>Participants</th><td>${parts.size || 'none recorded'}</td></tr>
   <tr><th>Sound categories</th><td>${Object.entries(cnt).map(([c, n]) => `${E(c)} (${n})`).join(', ')}</td></tr>
   <tr><th>Variables analysed</th><td>${acoustic.length} acoustic, ${human.length} human-response or other measured</td></tr>
   <tr><th>Filter</th><td>${fdesc ? E(fdesc) : 'none (all observations)'}</td></tr></tbody></table>
   ${human.length ? `<p>Measured variables: ${human.map((v) => `${E(v.name)}${v.unit ? ` (${E(v.unit)})` : ''}, ${v.kind === 'rating' ? 'subjective rating' : v.kind === 'physiological' ? 'externally measured physiological' : 'other measurement'}`).join('; ')}.</p>` : '<p>No human-response variables were entered; the analysis covers acoustic variables only.</p>'}`);
  if (opts.demo) limits.push('This is a demonstration study on synthetic sounds made by the app. It contains no human data; it shows how the analysis works and its results say nothing about real sounds or people.');

  if (R.length < 3 || V.length < 1) {
    add('none', 'Results', '<p class="warn">Fewer than 3 analysed observations with usable variables: no statistics were computed. Add and analyse more recordings, then make the report again.</p>');
    return page(p, toc, sec, limits, K, R, V, catColor, opts, ver);
  }

  // 4. acoustic measurements table
  const head = `<tr><th>Observation</th><th>Category</th>${V.map((v) => `<th>${E(v.name)}${v.unit ? `<span class="u">${E(v.unit)}</span>` : ''}</th>`).join('')}</tr>`;
  const body = R.map((r) => `<tr><td>${E(P.obsLabel(r))}</td><td>${E(r.rec.category || '')}</td>${V.map((v) => { const x = num(v.get(r)); return Number.isFinite(x) ? `<td class="n" data-v="${x}">${F(x)}</td>` : '<td class="miss" data-v="">missing</td>'; }).join('')}</tr>`).join('');
  add('measurements', 'Acoustic and measured values', `<p class="hint">Tap a column heading to sort. Missing means the value could not be measured reliably for that sound or was not entered; nothing was filled in.</p><div class="wrap"><table class="data sortable"><thead>${head}</thead><tbody>${body}</tbody></table></div>`);

  // 5. descriptive
  const desc = [];
  for (const v of V) desc.push([v, await eng.call(OP.STATS_DESCRIBE, 0, R.map((r) => num(v.get(r))))]);
  add('descriptive', 'Descriptive statistics', `<div class="wrap"><table class="data"><thead><tr><th>Variable</th><th>n</th><th>Missing</th><th>Mean</th><th>95% CI of mean</th><th>SD</th><th>Median</th><th>IQR</th><th>Min</th><th>Max</th><th>Skewness</th></tr></thead><tbody>
   ${desc.map(([v, d]) => `<tr><td>${E(v.name)}${v.unit ? ` <span class="u">${E(v.unit)}</span>` : ''}</td><td class="n">${d.n}</td><td class="n">${d.missing}</td><td class="n">${F(d.mean)}</td><td class="n">${F(d.ci95_lo)} to ${F(d.ci95_hi)}</td><td class="n">${F(d.sd)}</td><td class="n">${F(d.median)}</td><td class="n">${F(d.iqr)}</td><td class="n">${F(d.min)}</td><td class="n">${F(d.max)}</td><td class="n">${F(d.skewness)}</td></tr>`).join('')}</tbody></table></div>
   <p class="hint">${E(desc[0][1].method || '')}</p>`);

  // 6. correlation
  const X = []; for (const r of R) for (const v of V) X.push(num(v.get(r)));
  const sp = await eng.call(OP.STATS_CORR, 0, [R.length, V.length, 1, 0, 3, rep, ...X]);
  const pe = await eng.call(OP.STATS_CORR, 0, [R.length, V.length, 0, 0, 3, rep, ...X]);
  const pairs = [];
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) if (sp.r[i][j] != null) pairs.push([i, j]);
  pairs.sort((a, b) => Math.abs(sp.r[b[0]][b[1]]) - Math.abs(sp.r[a[0]][a[1]]));
  const isH = (i) => V[i].id.startsWith('v:');
  const shown = pairs.filter(([i, j]) => isH(i) || isH(j)).concat(pairs.filter(([i, j]) => !isH(i) && !isH(j))).slice(0, 40);
  const sig = pairs.filter(([i, j]) => sp.p_adj[i][j] != null && sp.p_adj[i][j] < 0.05);
  add('correlation', 'Correlation analysis', `<p>Spearman rank correlation between every pair of variables, with pairwise deletion of missing values, 95% confidence intervals (Fisher z) and Benjamini-Hochberg false-discovery-rate correction over all ${pairs.length} pairs. Pearson r is shown for comparison. Outlined cells have adjusted p below 0.05.</p>
   <div class="chartbox">${G.rsvgHeat(V.map((v) => v.name), sp.r, sp.p_adj, sp.n)}</div>
   <p class="legend"><span class="sw" style="background:rgba(70,150,255,.9)"></span>positive <span class="sw" style="background:rgba(255,90,70,.9)"></span>negative · stronger colour, stronger association</p>
   <h3>Pairs${pairs.length > shown.length ? ` (the ${shown.length} listed first involve measured variables, then the strongest)` : ''}</h3>
   <div class="wrap"><table class="data sortable"><thead><tr><th>Pair</th><th>Spearman ρ</th><th>95% CI</th><th>p</th><th>Adjusted p</th><th>Pearson r</th><th>n</th></tr></thead><tbody>
   ${shown.map(([i, j]) => `<tr${sp.p_adj[i][j] < 0.05 ? ' class="hl"' : ''}><td>${E(V[i].name)} × ${E(V[j].name)}</td><td class="n" data-v="${sp.r[i][j]}">${F(sp.r[i][j])}</td><td class="n">${F(sp.ci_lo[i][j])} to ${F(sp.ci_hi[i][j])}</td><td class="n" data-v="${sp.p_raw[i][j]}">${pf(sp.p_raw[i][j])}</td><td class="n" data-v="${sp.p_adj[i][j]}">${pf(sp.p_adj[i][j])}</td><td class="n" data-v="${pe.r[i][j]}">${F(pe.r[i][j])}</td><td class="n">${sp.n[i][j]}</td></tr>`).join('')}</tbody></table></div>
   ${(sp.warnings || []).map((w) => `<p class="warn">${E(w)}</p>`).join('')}`);

  // 7. regression
  let regPairs = [];
  if (human.length) {
    for (const hv of human) {
      const hi = V.indexOf(hv); let best = null;
      for (let ai = 0; ai < acoustic.length; ai++) { const r = sp.r[hi][ai]; if (r != null && sp.n[hi][ai] >= 3 && (!best || Math.abs(r) > Math.abs(sp.r[hi][best]))) best = ai; }
      if (best !== null) regPairs.push([best, hi]);
    }
  } else regPairs = pairs.filter(([i, j]) => Math.abs(sp.r[i][j]) < 0.98).slice(0, 3).map(([i, j]) => [i, j]);
  let regHtml = human.length ? '<p>For each measured variable, a straight line was fitted against the acoustic variable most strongly associated with it. Picking the strongest of many candidates inflates the apparent strength; treat these as leads to test in a new study.</p>' : '<p>No measured variables were entered, so regression is shown for the most strongly associated acoustic pairs (excluding near-duplicates).</p>';
  for (const [xi, yi] of regPairs) {
    const xv = V[xi], yv = V[yi];
    const rr = R.filter((r) => Number.isFinite(num(xv.get(r))) && Number.isFinite(num(yv.get(r))));
    const g = await eng.call(OP.STATS_REGRESS, 0, [R.length, rep, ...R.map((r) => num(xv.get(r))), ...R.map((r) => num(yv.get(r)))]);
    if (!g.ok) { regHtml += `<p class="warn">${E(yv.name)} against ${E(xv.name)}: ${E(g.error)}</p>`; continue; }
    const pts = rr.map((r) => ({ x: num(xv.get(r)), y: num(yv.get(r)), label: P.obsLabel(r), color: catColor(r.rec.category || 'Uncategorised') }));
    regHtml += `<h3>${E(yv.name)} against ${E(xv.name)}</h3><div class="chartbox">${G.rsvgScatter(pts, xv.name + (xv.unit ? ` (${xv.unit})` : ''), yv.name + (yv.unit ? ` (${yv.unit})` : ''), g)}</div>
     <table class="data"><tbody><tr><th>Equation</th><td>${E(yv.name)} = ${F(g.intercept)} + ${F(g.slope)} × ${E(xv.name)}</td></tr>
     <tr><th>Slope (95% CI), p</th><td>${F(g.slope)} (${F(g.slope_ci_lo)} to ${F(g.slope_ci_hi)}), p = ${pf(g.slope_p)}</td></tr>
     <tr><th>R²</th><td>${F(g.r2)}</td></tr><tr><th>n</th><td>${g.n}</td></tr>
     <tr><th>Residual checks</th><td>Durbin-Watson ${F(g.durbin_watson)}; Jarque-Bera p = ${pf(g.jarque_bera_p)}; ${g.outliers} outlier(s) (|standardised residual| > 3); ${g.influential} influential point(s) (Cook's distance > 4/n)</td></tr></tbody></table>
     ${(g.warnings || []).map((w) => `<p class="warn">${E(w)}</p>`).join('')}`;
  }
  add('regression', 'Regression analysis', regHtml);

  // 8. group comparisons: by sound category, then by experimental group
  const gvars = [...human, ...['loudness.integrated_lufs', 'spectral.centroid_hz', 'spectral.entropy_norm', 'temporal.rhythm_regularity', 'spectral.flatness', 'pitch.hnr_db'].map((k) => acoustic.find((v) => v.id === 'f:' + k)).filter(Boolean)].slice(0, 6);
  let grpHtml = '';
  for (const [gname, gget] of [['sound category', (r) => r.rec.category || 'Uncategorised'], ['experimental group', (r) => r.obs.group || '']]) {
    const c2 = {}; for (const r of R) { const k = gget(r); if (k) c2[k] = (c2[k] || 0) + 1; }
    const big = Object.keys(c2).filter((k) => c2[k] >= 2).sort();
    if (big.length < 2) { if (gname === 'sound category') grpHtml += '<p>Comparison by sound category needs at least two categories with two or more observations each.</p>'; continue; }
    const codes = R.map((r) => { const i = big.indexOf(gget(r)); return i < 0 ? NaN : i + 1; });
    grpHtml += `<h3>By ${gname}</h3><p>Groups with at least two observations: ${big.map((k) => `${E(k)} (${c2[k]})`).join(', ')}. One-way ANOVA with η² and ω², and the rank-based Kruskal-Wallis test with ε²${big.length === 2 ? "; with two groups also Welch's t test with Cohen's d and Hedges' g, and the Mann-Whitney U test" : ''}.</p>`;
    for (const v of gvars) {
      const g = await eng.call(OP.STATS_GROUPS, 0, [R.length, rep, ...R.map((r) => num(v.get(r))), ...codes]);
      if (!g.ok) { grpHtml += `<p class="warn">${E(v.name)}: ${E(g.error)}</p>`; continue; }
      const boxes = g.groups.map((gr) => {
        const vals = R.filter((r, i) => codes[i] === gr.code).map((r) => num(v.get(r))).filter(Number.isFinite).sort((a, b) => a - b);
        const lo = vals.find((x) => x >= gr.percentiles.p25 - 1.5 * gr.iqr), hi = [...vals].reverse().find((x) => x <= gr.percentiles.p75 + 1.5 * gr.iqr);
        return { label: big[gr.code - 1], n: gr.n, q1: gr.percentiles.p25, q3: gr.percentiles.p75, median: gr.median, mean: gr.mean, lo, hi, out: vals.filter((x) => x < lo || x > hi) };
      });
      grpHtml += `<h4>${E(v.name)}${v.unit ? ` (${E(v.unit)})` : ''} by ${gname}</h4><div class="chartbox">${G.rsvgBoxes(boxes, v.name)}</div>
       <table class="data"><tbody><tr><th>Group means (SD)</th><td>${g.groups.map((gr) => `${E(big[gr.code - 1])}: ${F(gr.mean)} (${F(gr.sd)})`).join('; ')}</td></tr>
       <tr><th>ANOVA</th><td>F(${g.anova.df_between}, ${g.anova.df_within}) = ${F(g.anova.f)}, p = ${pf(g.anova.p)}, η² = ${F(g.anova.eta_squared)}, ω² = ${F(g.anova.omega_squared)}</td></tr>
       <tr><th>Kruskal-Wallis</th><td>H = ${F(g.kruskal.h)}, p = ${pf(g.kruskal.p)}, ε² = ${F(g.kruskal.epsilon_squared)}</td></tr>
       <tr><th>Equal variances (Brown-Forsythe)</th><td>F = ${F(g.levene.f)}, p = ${pf(g.levene.p)}</td></tr>
       ${g.welch_t ? `<tr><th>Welch t (${E(big[0])} minus ${E(big[1])})</th><td>t(${F(g.welch_t.df)}) = ${F(g.welch_t.t)}, p = ${pf(g.welch_t.p)}, Cohen's d = ${F(g.welch_t.cohens_d)}, Hedges' g = ${F(g.welch_t.hedges_g)}</td></tr><tr><th>Mann-Whitney U</th><td>U = ${F(g.mann_whitney.u)}, p = ${pf(g.mann_whitney.p)}, rank-biserial r = ${F(g.mann_whitney.rank_biserial)}</td></tr>` : ''}</tbody></table>
       ${(g.warnings || []).map((w) => `<p class="warn">${E(w)}</p>`).join('')}`;
    }
  }
  grpHtml += gvars.length ? '<p class="hint">Several variables were compared without correcting for the number of tests; read single p-values near 0.05 with caution.</p>' : '';
  add('groups', 'Group comparisons', grpHtml);

  // 9. PCA
  let pcaHtml = '';
  if (acoustic.length >= 3) {
    const XA = []; for (const r of R) for (const v of acoustic) XA.push(num(v.get(r)));
    const pc = await eng.call(OP.STATS_PCA, 0, [R.length, acoustic.length, 1, ...XA]);
    if (pc.ok) {
      const Vu = pc.variables_used.map((i) => acoustic[i]), used = pc.rows.map((i) => R[i]);
      const pts = pc.scores.map((s, i) => ({ x: s[0], y: s[1] ?? 0, label: P.obsLabel(used[i]), color: catColor(used[i].rec.category || 'Uncategorised') }));
      const k = Math.min(5, Vu.length);
      pcaHtml += `<p>${E(pc.method)}, n = ${pc.n} complete observations. Components with eigenvalue above 1: ${pc.kaiser_components}.</p>
       <div class="chartbox">${G.rsvgBars(pc.explained_pct.slice(0, Math.min(8, pc.explained_pct.length)), pc.explained_pct.slice(0, 8).map((_, i) => 'PC' + (i + 1)), 'Explained variance (%)')}</div>
       <h3>Scores on the first two components</h3><div class="chartbox">${G.rsvgScatter(pts, `PC1 (${F(pc.explained_pct[0])}%)`, `PC2 (${F(pc.explained_pct[1])}%)`, null)}</div>
       <div class="wrap"><table class="data"><thead><tr><th>Loading</th>${Array.from({ length: k }, (_, i) => `<th>PC${i + 1}</th>`).join('')}</tr></thead><tbody>
       ${Vu.map((v, i) => `<tr><td>${E(v.name)}</td>${pc.loadings[i].slice(0, k).map((x) => `<td class="n${Math.abs(x) >= 0.7 ? ' strong' : ''}">${F(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
       ${(pc.warnings || []).map((w) => `<p class="warn">${E(w)}</p>`).join('')}`;
    } else pcaHtml = `<p class="warn">${E(pc.error)}</p>`;
  } else pcaHtml = '<p>PCA needs at least three usable acoustic variables.</p>';
  add('pca', 'Multivariate analysis (PCA)', pcaHtml);

  // 10. explorer (interactive)
  add('explore', 'Explore any two variables', `<p class="hint">Pick two variables to draw their scatter plot. r, ρ and the line here are computed by the report itself with the standard formulas, without p-values; the tables above come from the app's validated engine.</p>
   <div class="ctl"><label>Horizontal <select id="ex-x">${V.map((v, i) => `<option value="${i}">${E(v.name)}</option>`).join('')}</select></label><label>Vertical <select id="ex-y">${V.map((v, i) => `<option value="${i}"${i === Math.min(1, V.length - 1) ? ' selected' : ''}>${E(v.name)}</option>`).join('')}</select></label></div>
   <div class="chartbox" id="ex-chart"></div><p id="ex-read" class="num"></p>`);

  // 11. interpretation
  const interp = [];
  interp.push(`${sig.length} of ${pairs.length} variable pairs had a Benjamini-Hochberg adjusted p below 0.05.`);
  const hsig = sig.filter(([i, j]) => isH(i) || isH(j));
  if (human.length) {
    if (hsig.length) for (const [i, j] of hsig.slice(0, 8)) interp.push(`${V[i].name} and ${V[j].name}: Spearman ρ = ${F(sp.r[i][j])} (95% CI ${F(sp.ci_lo[i][j])} to ${F(sp.ci_hi[i][j])}, adjusted p = ${pf(sp.p_adj[i][j])}, n = ${sp.n[i][j]}), a ${sp.r[i][j] > 0 ? 'positive' : 'negative'} association in this dataset.`);
    else interp.push('No measured variable was associated with an acoustic variable after correction for multiple comparisons. This does not show that no relationship exists; the study may be too small to detect it.');
  }
  const redundant = pairs.filter(([i, j]) => !isH(i) && !isH(j) && Math.abs(sp.r[i][j]) >= 0.9);
  if (redundant.length) interp.push(`Strongly interdependent acoustic variables (|ρ| ≥ 0.9), which probably describe the same property of the sounds: ${redundant.slice(0, 6).map(([i, j]) => `${V[i].name} and ${V[j].name}`).join('; ')}.`);
  interp.push('All results are associations. They do not show that a sound property causes a response; other differences between the sounds, the listeners or the sessions could explain them.');
  add('interpretation', 'Statistical interpretation', `<ul>${interp.map((t) => `<li>${E(t)}</li>`).join('')}</ul>`);

  // limitations
  if (R.length < 30) limits.push(`Small sample (${R.length} observations): estimates are uncertain and only strong associations can be detected reliably.`);
  if (rep) limits.push('Some observations share a participant or a recording, so they are not independent. The p-values assume independence and are too optimistic; consider averaging per participant or a repeated-measures method.');
  if (R.some((r) => !r.rec.calId)) limits.push('Levels are digital (dBFS or LUFS), not sound pressure, for recordings without calibration. They depend on recording gain and playback settings.');
  else limits.push('Calibrated levels use a single-point calibration; they are not certified sound level meter readings and the phone microphone frequency response is not corrected.');
  if (R.some((r) => r.rec.info && r.rec.info.codec && /mp3/i.test(r.rec.info.codec))) limits.push('Some recordings are MP3. Lossy coding removes or alters high-frequency content, which affects spectral measurements.');
  limits.push(`Many pairs were tested (${pairs.length}); the correction controls the false discovery rate at 5%, so some of the listed associations may still be false positives.`);
  if (human.length) limits.push('Subjective ratings are ordinal; rank-based results (Spearman, Kruskal-Wallis, Mann-Whitney) are the more suitable ones for them.');
  return page(p, toc, sec, limits, K, R, V, catColor, opts, ver, { paramsKey: R[0].res ? R[0].res.settings : null });
}

async function page(p, toc, sec, limits, K, R, V, catColor, opts, ver, extra = {}) {
  // settings and reproducibility
  const s = R[0] && R[0].res ? R[0].res.settings : null;
  const cals = {}; for (const r of R) if (r.rec.calId && !cals[r.rec.calId]) cals[r.rec.calId] = await db.get('calibrations', r.rec.calId);
  const recs = [...new Map(R.map((r) => [r.rec.id, r.rec])).values()];
  const set = `<table class="data"><tbody>
   <tr><th>Report made</th><td>${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC</td></tr>
   <tr><th>Application</th><td>Pocket Sound Lab ${E(APP_VERSION)}; algorithm ${E(ver.algorithm_version)}; statistics ${E(ver.stats_version || '')}; engine ${E(S.eng.kind)} (${E(R[0] && R[0].res ? R[0].res.engine.build : '')})</td></tr>
   ${s ? `<tr><th>Spectral analysis</th><td>FFT ${s.fft_size} points, ${E(s.window)} window, ${Math.round(s.overlap * 100)}% overlap, ${F(s.freq_resolution_hz)} Hz resolution at the first file's sample rate, ${F(s.fmin)} Hz to ${s.fmax ? F(s.fmax) + ' Hz' : 'Nyquist'}</td></tr>
   <tr><th>Channel</th><td>${E(s.channel_mode)}</td></tr><tr><th>Pitch range</th><td>${F(s.pitch_min)} to ${F(s.pitch_max)} Hz</td></tr><tr><th>Silence threshold</th><td>${F(s.silence_db)} dBFS</td></tr>
   <tr><th>Preprocessing</th><td>${E(s.preprocessing || 'none')}</td></tr>` : ''}
   <tr><th>Missing values</th><td>Pairwise deletion: each statistic uses the observations that have both values. Nothing was imputed.</td></tr>
   <tr><th>Calibration</th><td>${Object.values(cals).filter(Boolean).map((c) => `${E(c.name)}: offset ${F(c.offset)} dB (${E(c.method)})${c.refSpl != null ? `, reference ${F(c.refSpl)} dB SPL${c.freq ? ` at ${F(c.freq)} Hz` : ''}` : ''}${c.input ? `, input ${E(typeof c.input === 'string' ? c.input : JSON.stringify(c.input))}` : ''}, ${E((c.date || '').slice(0, 10))}`).join('; ') || 'none (digital levels only)'}</td></tr></tbody></table>
   <h3>Recordings</h3><div class="wrap"><table class="data"><thead><tr><th>Recording ID</th><th>File</th><th>Category</th><th>Format</th><th>Sample rate</th><th>Channels</th><th>Duration</th><th>SHA-256</th></tr></thead><tbody>
   ${recs.map((r) => `<tr><td class="mono">${E(r.id)}</td><td>${E(r.name)}</td><td>${E(r.category)}</td><td>${E(r.info.codec || r.info.format)}</td><td class="n">${r.info.sample_rate}</td><td class="n">${r.info.channels}</td><td class="n">${F(r.info.duration_s)} s</td><td class="mono small">${E(r.sha256)}</td></tr>`).join('')}</tbody></table></div>`;
  toc.push(['limitations', 'Scientific limitations'], ['settings', 'Analysis settings and reproducibility'], ['references', 'References']);
  sec.push(`<section id="limitations"><h2>Scientific limitations</h2><ul>${limits.map((t) => `<li>${E(t)}</li>`).join('')}</ul></section>`);
  sec.push(`<section id="settings"><h2>Analysis settings and reproducibility</h2>${set}</section>`);
  const refs = K ? REFS.map((k) => K.references[k]).filter(Boolean) : [];
  sec.push(`<section id="references"><h2>References</h2>${refs.length ? `<ol class="refs">${refs.map((r) => `<li>${E(r.authors)} (${r.year}). ${E(r.title)}. ${E(r.venue)}. ${r.doi ? `<a href="https://doi.org/${E(r.doi)}">doi:${E(r.doi)}</a>` : `<a href="${E(r.url)}">${E(r.url)}</a>`}</li>`).join('')}</ol>` : '<p>The reference list could not be loaded.</p>'}</section>`);

  const data = { vars: V.map((v) => ({ name: v.name, unit: v.unit })), rows: R.map((r) => ({ label: P.obsLabel(r), color: catColor(r.rec.category || 'Uncategorised'), cat: r.rec.category || '', v: V.map((v) => { const x = num(v.get(r)); return Number.isFinite(x) ? x : null; }) })) };
  const cats = [...new Set(R.map((r) => r.rec.category || 'Uncategorised'))].sort();
  const legend = cats.map((c) => `<span class="sw" style="background:${catColor(c)}"></span>${E(c)}`).join(' ');
  const fns = [G.rsvgFmt, G.rsvgEsc, G.rsvgTicks, G.rsvgScatter, G.rsvgStats].map((f) => f.toString()).join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${E(p.name)} · research report</title>
<meta name="generator" content="Pocket Sound Lab ${E(APP_VERSION)}">
<style>${CSS}</style></head><body>
<header><div class="top"><span class="kicker">Research report · Pocket Sound Lab ${E(APP_VERSION)}</span><button id="theme" type="button">Light / dark</button></div>
<h1>${E(p.name)}</h1>${opts.demo ? '<p class="demo">Demonstration study with synthetic sounds and no human data.</p>' : ''}
<p class="meta">${new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })} · ${R.length} observations · category colours: ${legend}</p>
<nav><ol>${toc.map(([id, t]) => `<li><a href="#${id}">${E(t)}</a></li>`).join('')}</ol></nav></header>
<main>${sec.join('\n')}</main>
<footer><p>Made with Pocket Sound Lab, an offline sound analysis and research laboratory. All analysis was done on the researcher's own device. This report is self-contained and works without a network connection.</p></footer>
<script type="application/json" id="psl-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script>${fns}
${EXPLORER}</script></body></html>`;
}

const EXPLORER = `(function(){
var D=JSON.parse(document.getElementById('psl-data').textContent);
var xs=document.getElementById('ex-x'),ys=document.getElementById('ex-y'),box=document.getElementById('ex-chart'),rd=document.getElementById('ex-read');
function draw(){if(!xs)return;var i=+xs.value,j=+ys.value,pts=[];D.rows.forEach(function(r){if(r.v[i]!==null&&r.v[j]!==null)pts.push({x:r.v[i],y:r.v[j],label:r.label,color:r.color});});
 var V=D.vars,st=rsvgStats(pts.map(function(p){return p.x}),pts.map(function(p){return p.y}));
 if(pts.length<2){box.innerHTML='<p>Not enough values.</p>';rd.textContent='';return;}
 box.innerHTML=rsvgScatter(pts,V[i].name+(V[i].unit?' ('+V[i].unit+')':''),V[j].name+(V[j].unit?' ('+V[j].unit+')':''),st);
 rd.textContent=st?('n = '+st.n+' · Pearson r = '+rsvgFmt(st.r)+' · Spearman ρ = '+rsvgFmt(st.rho)+' · line: y = '+rsvgFmt(st.intercept)+' + '+rsvgFmt(st.slope)+' x'):'n = '+pts.length;}
if(xs){xs.onchange=draw;ys.onchange=draw;draw();}
document.querySelectorAll('table.sortable').forEach(function(t){t.querySelectorAll('th').forEach(function(th,c){th.tabIndex=0;th.title='Sort';th.onclick=function(){var b=t.tBodies[0],rows=[].slice.call(b.rows),dir=th.dataset.d==='a'?-1:1;th.dataset.d=dir>0?'a':'d';rows.sort(function(p,q){var a=p.cells[c],z=q.cells[c],x=a.dataset.v,y=z.dataset.v;if(x!==undefined&&y!==undefined){if(x==='')return 1;if(y==='')return -1;return (parseFloat(x)-parseFloat(y))*dir;}return a.textContent.localeCompare(z.textContent)*dir;});rows.forEach(function(r){b.appendChild(r)});};});});
var root=document.documentElement,tb=document.getElementById('theme');try{var m=localStorage.getItem('psl-report-theme');if(m)root.dataset.theme=m;}catch(e){}
tb.onclick=function(){root.dataset.theme=root.dataset.theme==='light'?'dark':'light';try{localStorage.setItem('psl-report-theme',root.dataset.theme)}catch(e){}};
document.querySelectorAll('svg.chart').forEach(function(s){s.addEventListener('click',function(e){var t=e.target.querySelector&&e.target.querySelector('title');if(t)rd&&(rd.textContent=t.textContent);});});
})();`;

const CSS = `:root{--bg:#05080c;--fg:#fff;--fg2:#d6dee8;--mut:#b4c0cd;--line:#3b4a5c;--grid:#2a3644;--surf:#111821;--acc:#5cd3ff;--warn:#ffd166;--c1:#5cd3ff;--na:#2a3644;color-scheme:dark}
:root[data-theme=light]{--bg:#fff;--fg:#000;--fg2:#1b2530;--mut:#33414f;--line:#8494a5;--grid:#c9d3dd;--surf:#f2f5f8;--acc:#00488a;--warn:#6b4700;--c1:#00488a;--na:#e3e9ef;color-scheme:light}
@media print{:root{--bg:#fff;--fg:#000;--fg2:#1b2530;--mut:#33414f;--line:#8494a5;--grid:#c9d3dd;--surf:#fff;--acc:#00488a;--warn:#6b4700;--na:#eee}#theme,nav{display:none}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans",sans-serif}
header,main,footer{max-width:1100px;margin:0 auto;padding:0 18px}header{padding-top:22px;border-bottom:2px solid var(--line)}
.top{display:flex;justify-content:space-between;align-items:center;gap:10px}.kicker{color:var(--acc);font-weight:700;letter-spacing:.03em;text-transform:uppercase;font-size:.8em}
#theme{min-height:44px;padding:0 14px;border-radius:10px;border:2px solid var(--line);background:var(--surf);color:var(--fg);font:inherit;font-weight:650;cursor:pointer}
h1{font-size:2em;line-height:1.2;margin:10px 0 6px}h2{font-size:1.35em;margin:34px 0 10px;padding-top:8px;border-top:1px solid var(--grid)}h3{font-size:1.1em;margin:24px 0 8px}h4{font-size:1em;margin:18px 0 6px}
.meta{color:var(--fg2)}.demo{color:var(--warn);font-weight:700}nav ol{columns:2 240px;padding-left:22px;margin:10px 0 20px}nav a,a{color:var(--acc)}
.hint{color:var(--mut);font-size:.9em}.warn{border-left:5px solid var(--warn);background:var(--surf);padding:8px 12px;border-radius:6px}
.wrap{overflow:auto;border:1px solid var(--line);border-radius:10px;max-height:70vh}table.data{border-collapse:collapse;width:100%;font-size:.92em}
table.data th,table.data td{padding:7px 10px;border-bottom:1px solid var(--grid);text-align:left;vertical-align:top}table.data thead th{position:sticky;top:0;background:var(--surf);cursor:pointer;white-space:nowrap}
table.data tbody th{width:32%;color:var(--fg2);font-weight:600}td.n{text-align:right;font-family:ui-monospace,Menlo,monospace;white-space:nowrap}td.miss{color:var(--mut);text-align:center}
td.strong{font-weight:800;color:var(--acc)}tr.hl td{background:color-mix(in srgb,var(--acc) 16%,transparent)}.u{display:block;font-size:.78em;color:var(--mut);font-weight:600}
.mono{font-family:ui-monospace,Menlo,monospace}.small{font-size:.78em;word-break:break-all}.num{font-family:ui-monospace,Menlo,monospace;color:var(--fg2)}
.chartbox{background:var(--surf);border:1px solid var(--line);border-radius:12px;padding:8px;margin:8px 0}svg.chart{width:100%;height:auto;display:block}
svg .grid{stroke:var(--grid);stroke-width:1}svg .frame{fill:none;stroke:var(--line)}svg .tick{fill:var(--fg2);font-size:12px}svg .axl{fill:var(--fg);font-size:13px;font-weight:650}
svg .pt{stroke:var(--bg);stroke-width:1.5}svg .fit{stroke:var(--fg);stroke-width:2.5;stroke-dasharray:8 5}svg .cell{fill:#fff;font-size:11px;font-weight:700;paint-order:stroke;stroke:#000;stroke-width:2.5px}
svg rect.sig{stroke:var(--fg);stroke-width:2.5}svg .box{fill:color-mix(in srgb,var(--acc) 35%,transparent);stroke:var(--acc);stroke-width:2}svg .med{stroke:var(--fg);stroke-width:3}svg .whisk{stroke:var(--fg2);stroke-width:1.5}svg .out{fill:var(--warn)}svg .bar{fill:var(--acc)}
.legend .sw,.meta .sw{display:inline-block;width:14px;height:14px;border-radius:3px;margin:0 4px -2px 10px}
.ctl{display:flex;gap:14px;flex-wrap:wrap}.ctl label{display:flex;flex-direction:column;font-weight:650;color:var(--fg2);flex:1 1 220px}
.ctl select{min-height:48px;font:inherit;color:var(--fg);background:var(--surf);border:2px solid var(--line);border-radius:10px;padding:0 10px;margin-top:4px}
.refs li{margin-bottom:6px}footer{color:var(--mut);font-size:.85em;padding:30px 18px 50px;border-top:2px solid var(--line);margin-top:40px}`;
