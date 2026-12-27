// Animated sound waves behind the title (paused for reduced motion).
(() => {
  const c = document.getElementById('wave'); if (!c) return;
  const g = c.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cols = ['#5cd3ff', '#ffb85c', '#c4adff', '#63e6a0'];
  let w, h, t = 0;
  const size = () => { const d = devicePixelRatio || 1; w = c.clientWidth; h = c.clientHeight; c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); };
  addEventListener('resize', size); size();
  function frame() {
    g.clearRect(0, 0, w, h);
    cols.forEach((col, k) => {
      g.beginPath(); g.lineWidth = 2; g.strokeStyle = col; g.globalAlpha = 0.5 - k * 0.08;
      for (let x = 0; x <= w; x += 4) {
        const u = x / w, env = Math.sin(Math.PI * u);
        const y = h * (0.62 + k * 0.06) + env * 40 * Math.sin(u * (9 + k * 3) * Math.PI + t * (1 + k * 0.3)) * Math.sin(t * 0.4 + k);
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    });
    g.globalAlpha = 1; t += 0.02;
    if (!still) requestAnimationFrame(frame);
  }
  frame();
})();
