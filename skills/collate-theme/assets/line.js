/* 给任何页面加一条液态金属线。写法：
 *   <div class="c-line"><svg viewBox="0 0 100 40" preserveAspectRatio="none"><path data-metal d="M0 20 C 40 20, 60 8, 100 8"/></svg></div>
 * 再依次载入 metal.js 和 line.js。data-maybe 画成断开的小珠（没查实的关系），data-tip 让线头收成一颗圆。
 * 显卡用不了时什么也不做，留下 svg 里的细线。板上那盏跟着指针的灯不依赖金属线，也由这里挂上。
 * 每条线占一个 WebGL 上下文，一页放几条就够了。 */
(() => {
  'use strict';
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), EDGE = 64;
  /* 把路径按屏幕上的样子取点：点的多少按屏幕上的长度算，坐标换成相对这条线的盒子 */
  const sample = (path, box) => {
    const len = path.getTotalLength(), m = path.getScreenCTM(), r = box.getBoundingClientRect();
    const k = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)), n = Math.max(24, Math.ceil(len * k / 6));
    return Array.from({ length: n + 1 }, (_, i) => { const p = path.getPointAtLength(len * i / n).matrixTransform(m); return [p.x - r.left, p.y - r.top]; });
  };
  const lampOn = (board) => board.addEventListener('pointermove', (e) => {
    const h = board.getBoundingClientRect(); board.style.setProperty('--lx', `${e.clientX - h.left}px`); board.style.setProperty('--ly', `${e.clientY - h.top}px`);
  });
  const start = (box) => {
    const paths = [...box.querySelectorAll('svg path[data-metal]')];
    if (!paths.length || !window.METAL) return;
    const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); box.append(canvas);
    let metal = null, lamp = null, want = null, clock = 0, before = 0, raf = 0, W = 0, H = 0;
    const lay = () => { W = box.clientWidth; H = box.clientHeight; metal.lines(paths.map((p) => sample(p, box))); };
    const go = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); };
    try {
      metal = window.METAL(canvas, EDGE, (alive) => { box.classList.toggle('is-metal', alive); if (alive) { lay(); go(); } });
    } catch (err) {
      console.error('line.js: 液态金属起不来，留下细线', err); canvas.remove(); return;
    }
    if (!metal) { canvas.remove(); return; }
    box.classList.add('is-metal');
    /* 没有指针时，灯自己慢慢游；减弱动态效果时，灯停在原处，只跟着指针重画 */
    function frame(now) {
      const dt = before ? Math.min(0.05, (now - before) / 1000) : 0; before = now;
      if (!calm.matches) clock += dt;
      const to = want || [W * (0.5 + 0.45 * Math.sin(clock * 0.34)), H * (0.45 + 0.4 * Math.sin(clock * 0.53 + 1))];
      const k = calm.matches || !lamp ? 1 : 1 - Math.exp(-dt * (want ? 9 : 2));
      lamp = lamp ? lamp.map((v, i) => v + (to[i] - v) * k) : to;
      metal.draw(paths.map((p) => ({ bead: 'maybe' in p.dataset, tip: 'tip' in p.dataset })), { lamp, time: clock });
      if (calm.matches) before = 0; else raf = requestAnimationFrame(frame);
    }
    const host = box.closest('.c-board') || box;
    host.addEventListener('pointermove', (e) => { const r = box.getBoundingClientRect(); want = [e.clientX - r.left, e.clientY - r.top]; if (calm.matches) go(); });
    host.addEventListener('pointerleave', () => { want = null; if (calm.matches) go(); });
    calm.addEventListener('change', go);
    lay();
    new ResizeObserver(() => { lay(); go(); }).observe(box);
    go();
  };
  const all = () => { document.querySelectorAll('.c-board').forEach(lampOn); document.querySelectorAll('.c-line').forEach(start); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', all); else all();
})();
