/* 长历史：左右滑动，放大缩小。只有写了 data-long 的板子才用它。
 * 手势、标签让位和刻度都在这里；点、线和断口仍由 board.js 来摆。 */
(() => {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const STEPS = [500, 200, 100, 50, 20, 10, 5], CLOSEST = 60; /* 最近能看到六十年 */

  window.LONG = ({ board, plot, years, flat, since, until }) => {
    const A = flat(since), B = flat(until), opening = (plot.dataset[innerWidth <= 700 ? 'openSmall' : 'open'] || `${since} ${until}`).trim().split(/\s+/).map((y) => flat(+y));
    let W = 1, L = 0, w = 1, view = [...opening], goal = [...opening], dirty = true, drift = 0;
    const span = (v) => v[1] - v[0];
    const keep = ([a, b]) => { const s = clamp(b - a, CLOSEST, B - A), m = clamp((a + b - s) / 2, A, B - s); return [m, m + s]; };
    const aim = (v) => { goal = keep(v); dirty = true; tools(); };
    const zoom = (f, px = L + w / 2) => { const s = clamp(span(goal) / f, CLOSEST, B - A), t = (px - L) / w, at = goal[0] + t * span(goal); aim([at - t * s, at - t * s + s]); };
    const slide = (px) => { const d = px / w * span(goal); aim([goal[0] + d, goal[1] + d]); };
    const x = (y) => L + (flat(y) - view[0]) / span(view) * w;
    const show = (...ys) => { const v = ys.map(flat), lo = Math.min(...v), hi = Math.max(...v), s = Math.max(span(goal), (hi - lo) * 1.25); if (lo < goal[0] + s * .04 || hi > goal[1] - s * .04 || s > span(goal)) aim([(lo + hi - s) / 2, (lo + hi + s) / 2]); };

    /* 按钮给鼠标和键盘用，触屏和触控板直接捏 */
    const [out, into] = document.querySelectorAll('.zoom button');
    const tools = () => { const s = span(goal); out.disabled = s > B - A - 1; into.disabled = s < CLOSEST + 1; };
    out.addEventListener('click', () => zoom(1 / 1.9)); into.addEventListener('click', () => zoom(1.9));

    /* 滚轮和触控板：横着滑是走，竖着滑和捏合是远近 */
    let axis = '', quiet = 0;
    const here = (e) => e.clientX - plot.getBoundingClientRect().left;
    for (const zone of [plot, years]) zone.addEventListener('wheel', (e) => {
      e.preventDefault(); clearTimeout(quiet); quiet = setTimeout(() => { axis = ''; }, 140);
      const unit = e.deltaMode === 1 ? 16 : 1, dx = e.deltaX * unit, dy = e.deltaY * unit;
      if (e.ctrlKey) { zoom(Math.exp(-clamp(dy, -40, 40) * .011), here(e)); return; }
      axis ||= Math.abs(dx) > Math.abs(dy) || e.shiftKey ? 'x' : 'y';
      if (axis === 'x') slide(dx || dy); else zoom(Math.exp(-clamp(dy, -120, 120) * .0028), here(e));
    }, { passive: false });

    /* 一根手指拖着走，两根手指捏。正在拉断口时先不动，第二根手指落下来，就改成捏 */
    const still = matchMedia('(prefers-reduced-motion: reduce)'), held = new Map(); let from = null, dragged = false, letGo = null;
    const spread = () => { const [p, q] = [...held.values()]; return q ? { mid: (p.px + q.px) / 2, wide: Math.max(24, Math.hypot(p.px - q.px, p.py - q.py)) } : { mid: p.px, wide: 1 }; };
    const grip = () => { const s = spread(); from = { span: span(view), year: view[0] + (s.mid - L) / w * span(view), wide: s.wide }; };
    const jump = (v) => { goal = keep(v); view = [...goal]; dirty = true; tools(); };
    const start = (id) => { dragged = true; plot.setPointerCapture(id); plot.classList.add('is-held'); grip(); };
    const press = (e) => {
      if (e.button || e.ctrlKey) return; held.set(e.pointerId, { px: here(e), py: e.clientY, start: here(e), t: e.timeStamp }); drift = 0; goal = [...view]; grip();
      if (held.size > 1) { letGo?.(); letGo = null; start(e.pointerId); }
    };
    const move = (e) => {
      const p = held.get(e.pointerId); if (!p) return; if (e.pointerType === 'mouse' && !e.buttons) { lift(e); return; }
      const px = here(e), dt = Math.max(1, e.timeStamp - p.t); if (letGo || (!dragged && Math.abs(px - p.start) < 5)) return;
      if (!dragged) { p.px = p.start; start(e.pointerId); } drift = mix(drift, (p.px - px) / dt, .4); p.px = px; p.py = e.clientY; p.t = e.timeStamp;
      const now = spread(), s = clamp(from.span * from.wide / now.wide, CLOSEST, B - A), v = from.year - (now.mid - L) / w * s; jump([v, v + s]);
    };
    const lift = (e) => {
      const p = held.get(e.pointerId); if (!p) return; held.delete(e.pointerId); if (held.size) { drift = 0; grip(); return; }
      letGo = null; plot.classList.remove('is-held'); if (dragged && !still.matches && e.timeStamp - p.t < 60) slide(clamp(drift, -4, 4) * 190); setTimeout(() => { if (!held.size) dragged = false; });
    };
    addEventListener('pointerdown', () => { if (!held.size) dragged = false; }, true); for (const zone of [plot, years]) zone.addEventListener('pointerdown', press);
    addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, lift);
    /* 拖完松手不算点 */
    board.addEventListener('click', (e) => { if (dragged) { dragged = false; e.stopPropagation(); e.preventDefault(); } }, true);
    plot.addEventListener('dblclick', (e) => zoom(2.4, here(e)));
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || e.target.matches?.('input')) return;
      const act = { ArrowLeft: () => slide(-w * .18), ArrowRight: () => slide(w * .18), '+': () => zoom(1.5), '=': () => zoom(1.5), '-': () => zoom(1 / 1.5), 0: () => aim([A, B]) }[e.key]; if (act) { e.preventDefault(); act(); }
    });

    /* 标签先来先坐：要紧的先占位置，坐不下的先收起来，放大了再出来 */
    const hit = (a, b, g = 0) => a[0] < b[2] + g && a[2] > b[0] - g && a[1] < b[3] && a[3] > b[1];
    const inside = (box, [x0, y0]) => x0 > box[0] && x0 < box[2] && y0 > box[1] && y0 < box[3];
    const label = (pts, picked, links) => {
      const wires = links.flatMap((k) => k.c.flatMap(([a, b, c, d]) => Array.from({ length: 49 }, (_, i) => { const t = i / 48, u = 1 - t; return [0, 1].map((n) => u * u * u * a[n] + 3 * u * u * t * b[n] + 3 * u * t * t * c[n] + t * t * t * d[n]); }))).filter(([px]) => px > -20 && px < W + 20);
      const order = [...pts].sort((a, b) => (b === picked) - (a === picked) || a.rank - b.rank), taken = [];
      for (const p of order) {
        const [px, py] = p.p, seen = px > -8 && px < W + 8; let best = null;
        const spots = p.top ? [[0, -1], [1, -1]] : [[0, 1], [1, 1], [0, -1], [1, -1]]; if (p.flip) spots.unshift(...spots.splice(1, 1));
        let least = Infinity; /* 线少的那一边优先；已经坐下的，差得不多就不挪 */
        if (seen) for (const s of spots) {
          const left = s[0] ? px - p.w + 6 : px - 6, topY = s[1] > 0 ? py + 13 : py - p.hgt - 13, box = [left, topY, left + p.w, topY + p.hgt];
          if (p !== picked && (box[0] < 4 || box[2] > W - 4)) continue; if (taken.some((t) => hit(box, t, 14)) || pts.some((q) => q !== p && hit(box, [q.p[0] - 7, q.p[1] - 7, q.p[0] + 7, q.p[1] + 7]))) { if (p !== picked) continue; }
          const cost = wires.filter((q) => inside(box, q)).length + spots.indexOf(s) * .5 - (p.spot && p.spot[0] === s[0] && p.spot[1] === s[1] ? 3 : 0); if (cost < least) { least = cost; best = { s, box }; }
        }
        p.spot = best?.s ?? null; p.tag.classList.toggle('is-away', !best); if (best) { taken.push(best.box); const own = p.tag !== p.b, nudge = p === picked ? clamp(best.box[0], 8, Math.max(8, W - p.w - 8)) - best.box[0] : 0; p.tag.classList.toggle('is-left', !!best.s[0]); p.tag.style.transform = `translate(${best.box[0] + nudge - (own ? px : 0)}px,${best.box[1] - (own ? py : 0)}px)`; }
      }
      for (const r of document.querySelectorAll('.row')) { const box = [r.offsetLeft, r.offsetTop, r.offsetLeft + r.offsetWidth, r.offsetTop + r.offsetHeight]; r.classList.toggle('is-away', wires.some((q) => inside(box, q)) || taken.some((t) => hit(box, t, 8)) || pts.some((q) => hit(box, [q.p[0] - 8, q.p[1] - 8, q.p[0] + 8, q.p[1] + 8]))); }
    };

    /* 刻度跟着远近换：看全部时五百年一格，凑近了五年一格 */
    const ruler = () => {
      const per = w / span(view), step = [...STEPS].reverse().find((s) => s * per > (innerWidth <= 700 ? 74 : 96)) ?? STEPS[0], small = step / 5, out = document.createDocumentFragment();
      const lo = view[0] - L / per, hi = Math.min(B, view[1] + (W - L - w) / per);
      for (let y = Math.max(since, Math.ceil(lo / small) * small); y <= hi; y = (Math.floor(y / small) + 1) * small) {
        const main = y % step === 0, i = document.createElement('i'), px = x(y || 1); i.style.left = `${px}px`; if (main) i.className = 'ten'; out.append(i);
        if (main) { const s = document.createElement('span'); s.textContent = y < 0 ? `前 ${-y}` : y || '公元'; s.style.left = `${px}px`; out.append(s); }
      }
      years.replaceChildren(out);
    };

    /* 放大以后一条线会很长：屏幕里取得密，屏幕外取得疏 */
    const curve = ([a, b, c, d]) => {
      const at = (t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); };
      const n = 72, out = []; let last = at(0); out.push(last);
      for (let i = 1; i <= n; i++) { const p = at(i / n), gone = Math.max(p[0], last[0]) < -90 || Math.min(p[0], last[0]) > W + 90, cut = gone ? 1 : clamp(Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) / 14), 1, 60); for (let j = 1; j <= cut; j++) out.push(j === cut ? p : at((i - 1 + j / cut) / n)); last = p; }
      return out;
    };

    return {
      x, show, curve, label, ruler, view: () => [...view], aim,
      size: (width, pad) => { W = width; L = pad; w = Math.max(1, W - pad * 2); tools(); },
      busy: () => held.size > 0, pull: (cancel) => { letGo = cancel; },
      sees: (...ys) => ys.every((y) => x(y) > 0 && x(y) < W),
      step: (dt, calm) => {
        if (!dirty) return false; const k = calm ? 1 : 1 - Math.exp(-dt * 11); view = view.map((v, i) => mix(v, goal[i], k));
        if (Math.max(...view.map((v, i) => Math.abs(v - goal[i]))) < span(goal) * .0002) { view = [...goal]; dirty = false; } return true;
      },
    };
  };
})();
