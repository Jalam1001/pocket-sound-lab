// SVG drawing for the HTML research report. These functions are also
// copied as source text into the report, so they must stay self-contained
// (no imports, no outside variables).

export function rsvgFmt(v) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  const s = a === 0 ? '0' : a >= 10000 ? v.toFixed(0) : a >= 100 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : a >= 0.001 ? v.toFixed(4) : v.toExponential(2);
  return s.replace('-', '−');
}
export function rsvgEsc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// Nice axis ticks
export function rsvgTicks(a, b, n) {
  if (!(b > a)) { a -= 1; b += 1; }
  const step0 = (b - a) / n, mag = Math.pow(10, Math.floor(Math.log10(step0))), f = step0 / mag;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  const out = [];
  for (let t = Math.ceil(a / step) * step; t <= b + step * 1e-9; t += step) out.push(Math.abs(t) < step * 1e-9 ? 0 : t);
  return out;
}

// Scatter plot with optional regression line. pts: [{x, y, label, color}]
export function rsvgScatter(pts, xl, yl, fit, W, H) {
  W = W || 640; H = H || 400;
  const E = rsvgEsc, F = rsvgFmt, L = 70, R = 16, T = 14, B = 54;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x0 === x1) { x0 -= 1; x1 += 1; } if (y0 === y1) { y0 -= 1; y1 += 1; }
  const px = (x1 - x0) * 0.07, py = (y1 - y0) * 0.07; x0 -= px; x1 += px; y0 -= py; y1 += py;
  const sx = (x) => L + (x - x0) / (x1 - x0) * (W - L - R), sy = (y) => H - B - (y - y0) / (y1 - y0) * (H - T - B);
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${E(yl)} against ${E(xl)}">`;
  for (const t of rsvgTicks(x0, x1, 6)) s += `<line x1="${sx(t)}" x2="${sx(t)}" y1="${T}" y2="${H - B}" class="grid"/><text x="${sx(t)}" y="${H - B + 18}" text-anchor="middle" class="tick">${F(t)}</text>`;
  for (const t of rsvgTicks(y0, y1, 5)) s += `<line x1="${L}" x2="${W - R}" y1="${sy(t)}" y2="${sy(t)}" class="grid"/><text x="${L - 6}" y="${sy(t) + 4}" text-anchor="end" class="tick">${F(t)}</text>`;
  s += `<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" class="frame"/>`;
  if (fit && Number.isFinite(fit.slope)) {
    const a = Math.max(x0, Math.min(...xs)), b = Math.min(x1, Math.max(...xs));
    s += `<line x1="${sx(a)}" y1="${sy(fit.intercept + fit.slope * a)}" x2="${sx(b)}" y2="${sy(fit.intercept + fit.slope * b)}" class="fit"/>`;
  }
  for (const p of pts) s += `<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="5.5" class="pt" style="fill:${p.color || 'var(--c1)'}"><title>${E(p.label)}: ${F(p.x)}, ${F(p.y)}</title></circle>`;
  s += `<text x="${(L + W - R) / 2}" y="${H - 12}" text-anchor="middle" class="axl">${E(xl)}</text><text transform="translate(16 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle" class="axl">${E(yl)}</text></svg>`;
  return s;
}

// Correlation heatmap. M: matrix of r (null = not computed), P: adjusted p.
export function rsvgHeat(labels, M, P, N) {
  const E = rsvgEsc, F = rsvgFmt, n = labels.length, c = Math.max(22, Math.min(46, Math.floor(560 / n))), L = 210, T = 8;
  const W = L + n * c + 10, H = T + n * c + 150;
  const col = (r) => {
    if (r === null || r === undefined || !Number.isFinite(r)) return 'var(--na)';
    const t = Math.max(-1, Math.min(1, r)), a = Math.abs(t);
    return t >= 0 ? `rgba(70,150,255,${0.15 + 0.85 * a})` : `rgba(255,90,70,${0.15 + 0.85 * a})`;
  };
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart heat" role="img" aria-label="Correlation matrix">`;
  for (let i = 0; i < n; i++) {
    s += `<text x="${L - 6}" y="${T + i * c + c / 2 + 4}" text-anchor="end" class="tick">${E(labels[i].slice(0, 30))}</text>`;
    s += `<text transform="translate(${L + i * c + c / 2 + 4} ${T + n * c + 6}) rotate(60)" class="tick">${E(labels[i].slice(0, 22))}</text>`;
    for (let j = 0; j < n; j++) {
      const r = M[i][j], p = P ? P[i][j] : null, sig = i !== j && p !== null && p < 0.05;
      s += `<rect x="${L + j * c}" y="${T + i * c}" width="${c - 1}" height="${c - 1}" style="fill:${col(r)}" class="${sig ? 'sig' : ''}"><title>${E(labels[i])} × ${E(labels[j])}: r = ${F(r)}${p !== null && i !== j ? `, adjusted p = ${F(p)}` : ''}${N ? `, n = ${N[i][j]}` : ''}</title></rect>`;
      if (c >= 34 && Number.isFinite(r)) s += `<text x="${L + j * c + c / 2}" y="${T + i * c + c / 2 + 4}" text-anchor="middle" class="cell">${r.toFixed(2).replace('-', '−')}</text>`;
    }
  }
  return s + '</svg>';
}

// Box plots by group. groups: [{label, q1, q3, median, mean, lo, hi, out[]}]
export function rsvgBoxes(groups, yl, W, H) {
  W = W || 640; H = H || 340;
  const E = rsvgEsc, F = rsvgFmt, L = 70, R = 12, T = 12, B = 70;
  const all = groups.flatMap((g) => [g.lo, g.hi, g.q1, g.q3, ...g.out]).filter(Number.isFinite);
  let y0 = Math.min(...all), y1 = Math.max(...all); if (y0 === y1) { y0 -= 1; y1 += 1; } const py = (y1 - y0) * 0.08; y0 -= py; y1 += py;
  const sy = (y) => H - B - (y - y0) / (y1 - y0) * (H - T - B), bw = (W - L - R) / groups.length;
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${E(yl)} by group">`;
  for (const t of rsvgTicks(y0, y1, 5)) s += `<line x1="${L}" x2="${W - R}" y1="${sy(t)}" y2="${sy(t)}" class="grid"/><text x="${L - 6}" y="${sy(t) + 4}" text-anchor="end" class="tick">${F(t)}</text>`;
  groups.forEach((g, i) => {
    const cx = L + bw * (i + 0.5), w = Math.min(60, bw * 0.5);
    s += `<line x1="${cx}" x2="${cx}" y1="${sy(g.lo)}" y2="${sy(g.hi)}" class="whisk"/><rect x="${cx - w / 2}" y="${sy(g.q3)}" width="${w}" height="${Math.max(1, sy(g.q1) - sy(g.q3))}" class="box"><title>${E(g.label)}: median ${F(g.median)}, quartiles ${F(g.q1)} to ${F(g.q3)}, n = ${g.n}</title></rect><line x1="${cx - w / 2}" x2="${cx + w / 2}" y1="${sy(g.median)}" y2="${sy(g.median)}" class="med"/>`;
    for (const o of g.out) s += `<circle cx="${cx}" cy="${sy(o)}" r="3.5" class="out"/>`;
    s += `<text transform="translate(${cx} ${H - B + 16}) rotate(20)" class="tick">${E(String(g.label).slice(0, 18))} (${g.n})</text>`;
  });
  s += `<text transform="translate(16 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle" class="axl">${E(yl)}</text></svg>`;
  return s;
}

// Bar chart (explained variance). vals: numbers, labels: strings
export function rsvgBars(vals, labels, yl, W, H) {
  W = W || 640; H = H || 260;
  const E = rsvgEsc, F = rsvgFmt, L = 60, R = 12, T = 12, B = 40, mx = Math.max(...vals, 1e-9) * 1.1;
  const sy = (y) => H - B - y / mx * (H - T - B), bw = (W - L - R) / vals.length;
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${E(yl)}">`;
  for (const t of rsvgTicks(0, mx, 4)) s += `<line x1="${L}" x2="${W - R}" y1="${sy(t)}" y2="${sy(t)}" class="grid"/><text x="${L - 6}" y="${sy(t) + 4}" text-anchor="end" class="tick">${F(t)}</text>`;
  vals.forEach((v, i) => { s += `<rect x="${L + bw * i + bw * 0.15}" y="${sy(v)}" width="${bw * 0.7}" height="${H - B - sy(v)}" class="bar"><title>${E(labels[i])}: ${F(v)}</title></rect><text x="${L + bw * (i + 0.5)}" y="${H - B + 18}" text-anchor="middle" class="tick">${E(labels[i])}</text>`; });
  s += `<text transform="translate(14 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle" class="axl">${E(yl)}</text></svg>`;
  return s;
}

// Simple statistics used by the report's interactive explorer.
export function rsvgStats(x, y) {
  const n = x.length; if (n < 3) return null;
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; sxy += (x[i] - mx) * (y[i] - my); }
  const rank = (v) => { const o = v.map((a, i) => [a, i]).sort((p, q) => p[0] - q[0]), r = new Array(v.length); for (let i = 0; i < o.length;) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; };
  const rx = rank(x), ry = rank(y), mr = (n + 1) / 2;
  let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { a += (rx[i] - mr) * (ry[i] - mr); b += (rx[i] - mr) ** 2; c += (ry[i] - mr) ** 2; }
  const slope = sxx > 0 ? sxy / sxx : NaN;
  return { n, r: sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN, rho: b > 0 && c > 0 ? a / Math.sqrt(b * c) : NaN, slope, intercept: my - slope * mx };
}
