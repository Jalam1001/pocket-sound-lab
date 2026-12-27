// Small canvas charting library for scientific plots: lines, min/max
// envelopes, spectrogram images, bars, scatter with regression line,
// correlation matrices, box plots and histograms. Supports zoom and pan
// (wheel, pinch, drag, buttons), a numeric cursor read-out, segment
// selection and PNG export. Colours come from the page's CSS variables so
// dark and light themes keep their contrast.
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const C = (c) => (typeof c === 'string' && c.startsWith('var(') ? css(c.slice(4, -1)) : c);
const MAG = [[0, 0, 4], [28, 16, 68], [79, 18, 123], [129, 37, 129], [181, 54, 122], [229, 80, 100], [251, 135, 97], [254, 194, 135], [252, 253, 191]];
export function heatColor(v) {
  const x = Math.max(0, Math.min(1, v)) * (MAG.length - 1), i = Math.floor(x), f = x - i;
  const a = MAG[i], b = MAG[Math.min(i + 1, MAG.length - 1)];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
export function divergingColor(r) { // -1 red .. 0 neutral .. +1 blue
  const t = Math.max(-1, Math.min(1, r));
  const neg = [214, 60, 60], pos = [40, 140, 230], mid = document.documentElement.dataset.theme === 'light' ? [245, 245, 245] : [26, 36, 48];
  const c = t < 0 ? neg : pos, a = Math.abs(t);
  return `rgb(${mid[0] + (c[0] - mid[0]) * a | 0},${mid[1] + (c[1] - mid[1]) * a | 0},${mid[2] + (c[2] - mid[2]) * a | 0})`;
}
export function b64ToBytes(b64) {
  const s = atob(b64), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
function niceTicks(a, b, n = 6) {
  if (!(b > a)) return [a];
  const span = b - a, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) || mag * 10;
  const out = [];
  for (let v = Math.ceil(a / step) * step; v <= b + step * 1e-9; v += step) out.push(+v.toPrecision(12));
  return out;
}
function logTicks(a, b) {
  const out = [];
  for (let e = Math.floor(Math.log10(a)); e <= Math.ceil(Math.log10(b)); e++)
    for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= a && v <= b) out.push(v); }
  return out;
}
export function fmtTick(v, unit) {
  const a = Math.abs(v);
  if (unit === 'Hz' && a >= 1000) return (v / 1000).toFixed(a >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k';
  if (unit === 's' && a >= 60) { const m = Math.floor(v / 60), s = v - m * 60; return `${m}:${s.toFixed(0).padStart(2, '0')}`; }
  if (a === 0) return '0';
  if (a >= 1000) return v.toFixed(0);
  if (a >= 10) return v.toFixed(0);
  if (a >= 1) return v.toFixed(1).replace(/\.0$/, '');
  return v.toPrecision(2);
}

export class Chart {
  constructor(canvas, opts = {}) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.o = opts; this.spec = null;
    this.view = null; this.sel = null; this.selectMode = false; this.cursor = null;
    this._bind();
    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(canvas);
  }
  set(spec) { this.spec = spec; this.view = null; this.sel = spec.selection || null; this.draw(); }
  setSelection(s) { this.sel = s; this.draw(); }
  // plotting area
  _layout() {
    const r = this.c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const W = Math.max(50, r.width), H = Math.max(50, r.height);
    if (this.c.width !== Math.round(W * dpr) || this.c.height !== Math.round(H * dpr)) { this.c.width = Math.round(W * dpr); this.c.height = Math.round(H * dpr); }
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const fs = Math.max(12, Math.min(15, W / 34));
    this.fs = fs;
    const sp = this.spec || {};
    const left = sp.type === 'matrix' ? 0 : fs * 4.2, bottom = sp.type === 'matrix' ? 0 : fs * 2.9;
    this.area = { x: left, y: fs * 0.9, w: W - left - fs * (sp.colorbar ? 3.6 : 0.8), h: H - bottom - fs * 0.9, W, H };
  }
  _xr() {
    const s = this.spec;
    const base = [s.x.min, s.x.max];
    return this.view ? this.view : base;
  }
  _yr() { return this.viewY || [this.spec.y.min, this.spec.y.max]; }
  _px(x) { const [a, b] = this._xr(), A = this.area; if (this.spec.x.log) return A.x + (Math.log10(x) - Math.log10(a)) / (Math.log10(b) - Math.log10(a)) * A.w; return A.x + (x - a) / (b - a) * A.w; }
  _py(y) { const [a, b] = this._yr(), A = this.area; if (this.spec.y.log) return A.y + A.h - (Math.log10(y) - Math.log10(a)) / (Math.log10(b) - Math.log10(a)) * A.h; return A.y + A.h - (y - a) / (b - a) * A.h; }
  _ix(px) { const [a, b] = this._xr(), A = this.area, f = (px - A.x) / A.w; return this.spec.x.log ? 10 ** (Math.log10(a) + f * (Math.log10(b) - Math.log10(a))) : a + f * (b - a); }
  _iy(py) { const [a, b] = this._yr(), A = this.area, f = (A.y + A.h - py) / A.h; return this.spec.y.log ? 10 ** (Math.log10(a) + f * (Math.log10(b) - Math.log10(a))) : a + f * (b - a); }

  draw() {
    if (!this.spec) return;
    this._layout();
    const g = this.g, A = this.area, sp = this.spec;
    g.clearRect(0, 0, A.W, A.H);
    g.font = `${this.fs}px system-ui, sans-serif`;
    if (sp.type === 'matrix') return this._matrix();
    if (sp.empty) { g.fillStyle = css('--muted'); g.textAlign = 'center'; g.fillText(sp.empty, A.W / 2, A.H / 2); return; }
    g.save(); g.beginPath(); g.rect(A.x, A.y, A.w, A.h); g.clip();
    if (sp.image) this._image();
    this._grid();
    for (const s of sp.series || []) this._series(s);
    if (sp.boxes) this._boxes();
    if (sp.lines) for (const l of sp.lines) this._lineSeg(l);
    if (this.sel) {
      const x0 = this._px(this.sel[0]), x1 = this._px(this.sel[1]);
      g.fillStyle = 'rgba(255, 224, 102, 0.22)'; g.fillRect(x0, A.y, x1 - x0, A.h);
      g.strokeStyle = css('--focus'); g.lineWidth = 2; g.beginPath(); g.moveTo(x0, A.y); g.lineTo(x0, A.y + A.h); g.moveTo(x1, A.y); g.lineTo(x1, A.y + A.h); g.stroke();
    }
    if (this.marker != null) { const xm = this._px(this.marker); g.strokeStyle = css('--good'); g.lineWidth = 2; g.beginPath(); g.moveTo(xm, A.y); g.lineTo(xm, A.y + A.h); g.stroke(); }
    if (this.cursor) {
      g.strokeStyle = css('--text'); g.setLineDash([4, 4]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(this.cursor.px, A.y); g.lineTo(this.cursor.px, A.y + A.h); g.moveTo(A.x, this.cursor.py); g.lineTo(A.x + A.w, this.cursor.py); g.stroke(); g.setLineDash([]);
    }
    g.restore();
    this._axes();
    if (sp.colorbar) this._colorbar();
    if (sp.legend) this._legend();
  }
  _grid() {
    const g = this.g, A = this.area, sp = this.spec;
    g.strokeStyle = css('--grid'); g.lineWidth = 1;
    const [xa, xb] = this._xr(), [ya, yb] = this._yr();
    this.xt = sp.categories ? [] : (sp.x.log ? logTicks(xa, xb) : niceTicks(xa, xb, Math.max(3, Math.floor(A.w / (this.fs * 5)))));
    this.yt = sp.y.log ? logTicks(ya, yb) : niceTicks(ya, yb, Math.max(3, Math.floor(A.h / (this.fs * 2.6))));
    g.beginPath();
    for (const t of this.xt) { const x = this._px(t); g.moveTo(x, A.y); g.lineTo(x, A.y + A.h); }
    for (const t of this.yt) { const y = this._py(t); g.moveTo(A.x, y); g.lineTo(A.x + A.w, y); }
    g.stroke();
  }
  _axes() {
    const g = this.g, A = this.area, sp = this.spec;
    g.strokeStyle = css('--line'); g.lineWidth = 1.5; g.strokeRect(A.x, A.y, A.w, A.h);
    g.fillStyle = css('--text-2'); g.textBaseline = 'top'; g.textAlign = 'center';
    if (sp.categories) {
      // Shorten each label to fit its slot (with an ellipsis), so neighbours never overlap.
      const slot = A.w / sp.categories.length - 6;
      sp.categories.forEach((c, i) => {
        const x = A.x + (i + 0.5) * A.w / sp.categories.length; let t = String(c);
        if (g.measureText(t).width > slot) { while (t.length > 1 && g.measureText(t + '…').width > slot) t = t.slice(0, -1); t += '…'; }
        g.fillText(t, x, A.y + A.h + 4);
      });
    }
    else for (const t of this.xt) { const x = this._px(t); if (x >= A.x - 1 && x <= A.x + A.w + 1) g.fillText(fmtTick(t, sp.x.unit), x, A.y + A.h + 4); }
    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (const t of this.yt) { const y = this._py(t); if (y >= A.y - 1 && y <= A.y + A.h + 1) g.fillText(fmtTick(t, sp.y.unit), A.x - 5, y); }
    g.fillStyle = css('--muted'); g.textAlign = 'center'; g.textBaseline = 'bottom';
    g.font = `600 ${this.fs * 0.92}px system-ui, sans-serif`;
    g.fillText(sp.x.label + (sp.x.unit ? ` (${sp.x.unit})` : ''), A.x + A.w / 2, A.H - 2);
    g.save(); g.translate(this.fs * 0.95, A.y + A.h / 2); g.rotate(-Math.PI / 2); g.textBaseline = 'middle';
    g.fillText(sp.y.label + (sp.y.unit ? ` (${sp.y.unit})` : ''), 0, 0); g.restore();
  }
  _legend() {
    const g = this.g, A = this.area; let x = A.x + 8;
    g.font = `600 ${this.fs * 0.85}px system-ui, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left';
    for (const s of this.spec.series) {
      if (!s.name) continue;
      const w = g.measureText(s.name).width;
      g.fillStyle = css('--surface'); g.fillRect(x - 4, A.y + 4, w + 30, this.fs * 1.5);
      g.fillStyle = C(s.color) || css('--chart-1'); g.fillRect(x, A.y + 4 + this.fs * 0.6, 16, 4);
      g.fillStyle = css('--text'); g.fillText(s.name, x + 20, A.y + 4 + this.fs * 0.75);
      x += w + 40;
    }
  }
  _colorbar() {
    const g = this.g, A = this.area, cb = this.spec.colorbar, x = A.x + A.w + this.fs * 0.6, w = this.fs * 0.8;
    for (let i = 0; i < A.h; i++) { const [r, gg, b] = heatColor(1 - i / A.h); g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`; g.fillRect(x, A.y + i, w, 1.5); }
    g.fillStyle = css('--text-2'); g.textAlign = 'left'; g.textBaseline = 'top'; g.font = `${this.fs * 0.8}px system-ui`;
    g.fillText(String(cb.max), x - 2, A.y - this.fs * 0.9 < 0 ? A.y : A.y - this.fs * 0.0); g.textBaseline = 'bottom'; g.fillText(String(cb.min), x - 2, A.y + A.h);
  }
  _image() {
    const im = this.spec.image, g = this.g, A = this.area;
    if (!im._canvas) {
      const off = document.createElement('canvas'); off.width = im.cols; off.height = im.rows;
      const ctx = off.getContext('2d'), id = ctx.createImageData(im.cols, im.rows);
      const lo = im.lo, hi = im.hi;
      for (let c = 0; c < im.cols; c++) for (let r = 0; r < im.rows; r++) {
        const db = im.dbMin + im.data[c * im.rows + r] * im.dbStep;
        const [R, G, B] = heatColor((db - lo) / (hi - lo));
        const o = ((im.rows - 1 - r) * im.cols + c) * 4;
        id.data[o] = R; id.data[o + 1] = G; id.data[o + 2] = B; id.data[o + 3] = 255;
      }
      ctx.putImageData(id, 0, 0); im._canvas = off;
    }
    g.imageSmoothingEnabled = false;
    const [xa, xb] = this._xr(), [ya, yb] = this._yr();
    if (!this.spec.y.log) {
      const sx = (xa - im.x0) / im.dx, sw = (xb - xa) / im.dx;
      const sy = im.rows - (yb - im.y0) / im.dy, sh = (yb - ya) / im.dy;
      g.drawImage(im._canvas, sx, sy, sw, sh, A.x, A.y, A.w, A.h);
    } else { // log frequency axis: draw row by row
      const sx = (xa - im.x0) / im.dx, sw = (xb - xa) / im.dx;
      for (let r = 0; r < im.rows; r++) {
        const f0 = im.y0 + (r - 0.5) * im.dy, f1 = im.y0 + (r + 0.5) * im.dy;
        if (f1 <= ya || f0 >= yb) continue;
        const y0 = this._py(Math.max(f1, ya)), y1 = this._py(Math.max(f0, ya));
        if (y1 - y0 < 0.01) continue;
        g.drawImage(im._canvas, sx, im.rows - 1 - r, sw, 1, A.x, y0, A.w, Math.max(1, y1 - y0));
      }
    }
  }
  _series(s) {
    const g = this.g, A = this.area, sp = this.spec;
    const n = s.y ? s.y.length : 0;
    const X = (i) => (s.x ? s.x[i] : s.t0 + i * s.dt);
    g.strokeStyle = C(s.color) || css('--chart-1'); g.fillStyle = C(s.color) || css('--chart-1');
    g.lineWidth = s.width || 2;
    const [xa, xb] = this._xr();
    if (s.kind === 'minmax') {
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const x = X(i); if (x < xa - s.dt || x > xb + s.dt) continue;
        const px = this._px(x);
        g.moveTo(px, this._py(s.ymax[i])); g.lineTo(px, this._py(s.y[i]) + 0.5);
      }
      g.lineWidth = Math.max(1, A.w / Math.max(1, n) * 1.1 * (s.dt ? (sp.x.max - sp.x.min) / ((xb - xa) || 1) : 1));
      g.stroke(); return;
    }
    if (s.kind === 'bar') {
      const k = sp.categories ? sp.categories.length : n, bw = A.w / k;
      for (let i = 0; i < n; i++) {
        const v = s.y[i]; if (v == null || !Number.isFinite(v)) continue;
        const y0 = this._py(Math.max(this._yr()[0], sp.y.base ?? this._yr()[0])), y1 = this._py(v);
        g.fillStyle = C((s.colors && s.colors[i]) || s.color) || css('--chart-1');
        g.fillRect(A.x + i * bw + bw * 0.12, Math.min(y0, y1), bw * 0.76, Math.abs(y1 - y0));
      }
      return;
    }
    if (s.kind === 'points') {
      const r = s.r || 4.5; let placed = null;
      for (let i = 0; i < n; i++) {
        const x = X(i), y = s.y[i];
        if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) continue;
        g.fillStyle = C((s.colors && s.colors[i]) || s.color) || css('--chart-1');
        g.beginPath(); g.arc(this._px(x), this._py(y), r, 0, 7); g.fill();
        if (s.labels && s.labels[i]) {
          // Draw a point's name only where it does not cover another name.
          g.font = `${this.fs * 0.75}px system-ui`;
          const lx = this._px(x) + 6, ly = this._py(y) - 2, lw = g.measureText(s.labels[i]).width, lh = this.fs * 0.8;
          const box = [lx, ly - lh, lx + lw, ly];
          placed = placed || [];
          if (box[2] <= A.x + A.w && !placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) {
            placed.push(box); g.fillStyle = css('--text-2'); g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(s.labels[i], lx, ly);
          }
        }
      }
      return;
    }
    if (s.kind === 'arrows') {
      g.lineWidth = 2;
      for (let i = 0; i < n; i++) {
        const x = s.x[i], y = s.y[i], px = this._px(x), py = this._py(y), ox = this._px(0), oy = this._py(0);
        g.beginPath(); g.moveTo(ox, oy); g.lineTo(px, py); g.stroke();
        g.fillStyle = css('--text'); g.font = `600 ${this.fs * 0.78}px system-ui`; g.textAlign = px >= ox ? 'left' : 'right'; g.textBaseline = 'middle';
        g.fillText(s.labels[i], px + (px >= ox ? 5 : -5), py);
      }
      return;
    }
    g.beginPath();
    let pen = false;
    const step = Math.max(1, Math.floor(n / (A.w * 2)));
    for (let i = 0; i < n; i += step) {
      const x = X(i), y = s.y[i];
      if (y == null || !Number.isFinite(y) || (sp.y.log && y <= 0) || (sp.x.log && x <= 0)) { pen = false; continue; }
      const px = this._px(x), py = this._py(y);
      if (!pen) { g.moveTo(px, py); pen = true; } else g.lineTo(px, py);
    }
    g.stroke();
  }
  _lineSeg(l) {
    const g = this.g; g.strokeStyle = C(l.color) || css('--chart-2'); g.lineWidth = l.width || 3; if (l.dash) g.setLineDash(l.dash);
    g.beginPath(); g.moveTo(this._px(l.x0), this._py(l.y0)); g.lineTo(this._px(l.x1), this._py(l.y1)); g.stroke(); g.setLineDash([]);
  }
  _boxes() {
    const g = this.g, A = this.area, B = this.spec.boxes, k = B.length, bw = A.w / k;
    B.forEach((b, i) => {
      if (!b) return;
      const cx = A.x + (i + 0.5) * bw, w = bw * 0.45;
      g.strokeStyle = C(b.color) || css('--chart-1'); g.fillStyle = 'rgba(92,211,255,0.18)'; g.lineWidth = 2;
      const q1 = this._py(b.q1), q3 = this._py(b.q3), md = this._py(b.median);
      g.fillRect(cx - w / 2, q3, w, q1 - q3); g.strokeRect(cx - w / 2, q3, w, q1 - q3);
      g.lineWidth = 3; g.beginPath(); g.moveTo(cx - w / 2, md); g.lineTo(cx + w / 2, md); g.stroke(); g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx, q3); g.lineTo(cx, this._py(b.hi)); g.moveTo(cx, q1); g.lineTo(cx, this._py(b.lo));
      g.moveTo(cx - w / 4, this._py(b.hi)); g.lineTo(cx + w / 4, this._py(b.hi)); g.moveTo(cx - w / 4, this._py(b.lo)); g.lineTo(cx + w / 4, this._py(b.lo)); g.stroke();
      g.fillStyle = css('--text'); for (const o of b.out || []) { g.beginPath(); g.arc(cx, this._py(o), 3.5, 0, 7); g.fill(); }
      if (b.mean != null) { g.fillStyle = css('--chart-2'); g.beginPath(); g.arc(cx, this._py(b.mean), 5, 0, 7); g.fill(); }
    });
  }
  _matrix() {
    const g = this.g, A = this.area, m = this.spec.matrix, n = m.labels.length;
    const lab = Math.min(A.W * 0.32, this.fs * 9), size = Math.min((A.W - lab - 6) / n, (A.H - lab - 6) / n);
    this._mx = { lab, size, n };
    g.textBaseline = 'middle';
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = m.values[i][j], x = lab + j * size, y = 4 + i * size;
      g.fillStyle = v == null ? css('--surface-2') : divergingColor(v); g.fillRect(x, y, size - 1.5, size - 1.5);
      if (m.mark && m.mark[i][j]) { g.strokeStyle = css('--focus'); g.lineWidth = 2.5; g.strokeRect(x + 1.5, y + 1.5, size - 4.5, size - 4.5); }
      if (size > this.fs * 2.4) {
        g.fillStyle = v != null && Math.abs(v) > 0.55 ? '#fff' : css('--text');
        g.font = `600 ${Math.min(this.fs, size / 3.4)}px ui-monospace, monospace`; g.textAlign = 'center';
        g.fillText(v == null ? '—' : v.toFixed(2), x + size / 2, y + size / 2);
      }
    }
    g.fillStyle = css('--text-2'); g.font = `${Math.min(this.fs * 0.85, size * 0.45)}px system-ui`;
    // Labels are shortened with an ellipsis to the room they have, so none is cut off at the edge.
    const fit = (t, w) => { if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; };
    const ang = Math.PI / 3.2, below = A.H - (8 + n * size) - 4;
    for (let i = 0; i < n; i++) {
      g.textAlign = 'right'; g.fillText(fit(m.labels[i], lab - 10), lab - 6, 4 + i * size + size / 2);
      const x0 = lab + i * size + size / 2, room = Math.max(20, Math.min(below / Math.sin(ang), (A.W - x0 - 4) / Math.cos(ang)));
      g.save(); g.translate(x0, 8 + n * size); g.rotate(ang); g.textAlign = 'left'; g.fillText(fit(m.labels[i], room), 0, 0); g.restore();
    }
  }
  // ---------- interaction ----------
  _bind() {
    const c = this.c;
    let drag = null, pinch = null;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const zoomable = () => this.spec && this.spec.type !== 'matrix' && !this.spec.categories && this.spec.zoom !== false;
    c.addEventListener('pointerdown', (e) => {
      if (!this.spec) return;
      c.setPointerCapture(e.pointerId);
      const [x, y] = pos(e);
      drag = { x0: x, y0: y, view: this._xr().slice(), moved: false, id: e.pointerId };
      this._touches = this._touches || new Map(); this._touches.set(e.pointerId, [x, y]);
      if (this._touches.size === 2) { const p = [...this._touches.values()]; pinch = { d: Math.abs(p[0][0] - p[1][0]) || 1, view: this._xr().slice(), cx: (p[0][0] + p[1][0]) / 2 }; drag = null; }
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.spec) return;
      const [x, y] = pos(e);
      if (this._touches && this._touches.has(e.pointerId)) this._touches.set(e.pointerId, [x, y]);
      if (pinch && this._touches.size === 2 && zoomable()) {
        const p = [...this._touches.values()], d = Math.abs(p[0][0] - p[1][0]) || 1;
        const k = pinch.d / d, cx = this._ixWith(pinch.view, pinch.cx);
        this._setView([cx - (cx - pinch.view[0]) * k, cx + (pinch.view[1] - cx) * k]);
        return;
      }
      if (drag) {
        if (Math.abs(x - drag.x0) > 4) drag.moved = true;
        if (drag.moved && (this.selectMode || e.shiftKey)) { const a = this._ix(drag.x0), b = this._ix(x); this.sel = [Math.min(a, b), Math.max(a, b)]; this.draw(); return; }
        if (drag.moved && zoomable()) {
          const dx = (x - drag.x0) / this.area.w, [a, b] = drag.view;
          if (this.spec.x.log) { const la = Math.log10(a), lb = Math.log10(b), sh = dx * (lb - la); this._setView([10 ** (la - sh), 10 ** (lb - sh)]); }
          else { const sh = dx * (b - a); this._setView([a - sh, b - sh]); }
          return;
        }
      }
      this._cursorAt(x, y);
    });
    const end = (e) => {
      if (this._touches) this._touches.delete(e.pointerId);
      if (this._touches && this._touches.size < 2) pinch = null;
      if (drag && drag.moved && (this.selectMode || e.shiftKey) && this.sel && this.o.onSelect) this.o.onSelect(this.sel);
      if (drag && !drag.moved && this.o.onTap) { const [x] = pos(e); this.o.onTap(this._ix(x)); }
      drag = null;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => { this.cursor = null; this.draw(); });
    c.addEventListener('wheel', (e) => {
      if (!zoomable()) return;
      e.preventDefault();
      const [x] = pos(e), k = e.deltaY > 0 ? 1.25 : 0.8;
      this.zoom(k, this._ix(x));
    }, { passive: false });
  }
  _ixWith(view, px) { const sv = this.view; this.view = view; const r = this._ix(px); this.view = sv; return r; }
  _setView(v) {
    const s = this.spec, lo = s.x.min, hi = s.x.max;
    let [a, b] = v;
    const minSpan = s.x.minSpan || (hi - lo) / 2000;
    if (b - a < minSpan) { const m = (a + b) / 2; a = m - minSpan / 2; b = m + minSpan / 2; }
    if (s.x.log) { a = Math.max(a, lo); b = Math.min(b, hi); }
    else { if (b - a > hi - lo) { a = lo; b = hi; } if (a < lo) { b += lo - a; a = lo; } if (b > hi) { a -= b - hi; b = hi; } }
    this.view = [a, b]; this.draw();
    if (this.o.onView) this.o.onView(this.view);
  }
  zoom(k, center) {
    if (!this.spec) return;
    const [a, b] = this._xr();
    const c = center ?? (this.spec.x.log ? Math.sqrt(a * b) : (a + b) / 2);
    if (this.spec.x.log) { const lc = Math.log10(c); this._setView([10 ** (lc - (lc - Math.log10(a)) * k), 10 ** (lc + (Math.log10(b) - lc) * k)]); }
    else this._setView([c - (c - a) * k, c + (b - c) * k]);
  }
  fit() { this.view = null; this.draw(); if (this.o.onView) this.o.onView(this._xr()); }
  _cursorAt(px, py) {
    const A = this.area, sp = this.spec;
    if (!sp || sp.type === 'matrix') {
      if (sp && sp.type === 'matrix' && this._mx && this.o.onCursor) {
        const j = Math.floor((px - this._mx.lab) / this._mx.size), i = Math.floor((py - 4) / this._mx.size);
        if (i >= 0 && j >= 0 && i < this._mx.n && j < this._mx.n) this.o.onCursor({ i, j });
      }
      return;
    }
    if (px < A.x || px > A.x + A.w || py < A.y || py > A.y + A.h) { this.cursor = null; this.draw(); return; }
    const x = this._ix(px), y = this._iy(py);
    this.cursor = { px, py, x, y };
    this.draw();
    if (this.o.onCursor) this.o.onCursor({ x, y, value: this.valueAt(x, y) });
  }
  valueAt(x, y) {
    const sp = this.spec;
    if (sp.image) {
      const im = sp.image, c = Math.round((x - im.x0) / im.dx), r = Math.round((y - im.y0) / im.dy);
      if (c >= 0 && c < im.cols && r >= 0 && r < im.rows) return im.dbMin + im.data[c * im.rows + r] * im.dbStep;
      return null;
    }
    const s = (sp.series || [])[0];
    if (!s || !s.y || s.kind === 'points') return null;
    let i;
    if (s.x) { let best = 0, bd = Infinity; for (let k = 0; k < s.x.length; k++) { const d = Math.abs(s.x[k] - x); if (d < bd) { bd = d; best = k; } } i = best; }
    else i = Math.round((x - s.t0) / s.dt);
    if (i < 0 || i >= s.y.length) return null;
    return s.kind === 'minmax' ? [s.y[i], s.ymax[i]] : s.y[i];
  }
  async png(name) {
    // re-render at 2x for a crisp picture with a solid background
    const off = document.createElement('canvas');
    const r = this.c.getBoundingClientRect();
    off.width = r.width * 2; off.height = r.height * 2;
    const g = off.getContext('2d');
    g.fillStyle = css('--bg'); g.fillRect(0, 0, off.width, off.height);
    g.drawImage(this.c, 0, 0, off.width, off.height);
    if (name) { g.fillStyle = css('--muted'); g.font = '22px system-ui'; g.textAlign = 'right'; g.fillText(name, off.width - 10, off.height - 10); }
    return new Promise((res) => off.toBlob(res, 'image/png'));
  }
}
