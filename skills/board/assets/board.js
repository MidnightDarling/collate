/* 板上的图：谁从谁那里接过来。点、关系、句子、年份范围都写在 HTML 里，换一段历史不用改这个文件。 */
(() => {
  'use strict';
  const root = document.documentElement, board = document.querySelector('.board'), plot = document.querySelector('.plot'), svg = plot.querySelector('svg'), tank = document.querySelector('.tank'), ends = document.querySelector('.ends'), row = document.querySelector('.row'), years = document.querySelector('.years');
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), NS = svg.namespaceURI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const el = (n, c, to) => { const e = document.createElementNS(NS, n); if (c) e.setAttribute('class', c); to.append(e); return e; };

  /* 没有公元 0 年：前 1 年的下一年就是公元 1 年 */
  const words = (s) => (s || '').trim().split(/\s+/).filter(Boolean), flat = (y) => (y < 0 ? y + 1 : y);
  const pts = [...document.querySelectorAll('[data-id]')].map((b) => ({ b, id: b.dataset.id, year: +b.dataset.year || 0, at: 'at' in b.dataset ? +b.dataset.at : null, atSmall: +(b.dataset.atSmall ?? b.dataset.at), h: +b.dataset.h || 0, from: words(b.dataset.from), maybe: words(b.dataset.maybe), top: 'top' in b.dataset }));
  const by = Object.fromEntries(pts.map((p) => [p.id, p])), END = pts.filter((p) => p.b.closest('.ends')), [HEAD, TAIL] = END, links = []; for (const p of END) p.top = true;
  const { since, until, step, ten, label } = plot.dataset, S0 = +since, S1 = +until, early = pts.filter((p) => p.at !== null && p.year), GAP = flat(TAIL.year) - flat(HEAD.year);
  for (const p of pts) for (const [list, m] of [[p.from, ''], [p.maybe, ' maybe']]) for (const id of list) { const g = el('g', '', svg); links.push({ a: by[id], b: p, g, bead: !!m, dim: 1, lit: 0, base: el('path', `base${m}`, g), shine: el('path', `lit${m}`, g) }); }
  /* 写了 data-long 的是长历史，能滑动和缩放，见 long.js */
  const far = 'long' in plot.dataset ? window.LONG({ board, plot, years, flat, since: S0, until: S1 }) : null; if (far) board.classList.add('is-long');
  pts.forEach((p, i) => { p.tag = END.includes(p) ? p.b : p.b.querySelector('span'); p.flip = 'end' in p.b.dataset; p.rank = i + (END.includes(p) ? 0 : 'big' in p.b.dataset ? 100 : 200); });
  /* 长历史里每个标签量两回：整条的，和只剩年份、人名的短条 */
  const measure = () => { if (far) for (const p of pts) { const was = p.tag.classList.contains('is-short'); p.tag.classList.remove('is-short'); p.w = p.tag.offsetWidth; p.hgt = p.tag.offsetHeight; p.tag.classList.add('is-short'); p.sw = p.tag.offsetWidth; p.sh = p.tag.offsetHeight; p.tag.classList.toggle('is-short', was); } };
  const gap = el('g', '', svg), bridge = ['base', 'lit'].map((c) => { const p = el('path', c, gap); p.setAttribute('pathLength', 1); return p; });
  for (const p of pts) { p.g = el('g', '', svg); p.pip = el('circle', 'pip', p.g); p.ring = el('circle', 'pip-lit', p.g); }

  let picked = null;
  /* ---------- 摆：data-since 以后是真实比例，之前的刻度断开 ---------- */
  const EDGE = 64, REACH = 30, metal = window.METAL(plot.querySelector('canvas'), EDGE, (alive) => { root.classList.toggle('is-metal', alive); if (alive) lay(); });
  const curve = ([a, b, c, d], n = 72) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); });
  let long = [], W = 0, H = 0, X0 = 0, R = 20, top = 0, sheen = document.querySelector('#sheen');
  const X = (y) => far ? far.x(y) : X0 + (flat(y) - flat(S0)) / (flat(S1) - flat(S0)) * (W - X0 - R);
  const lay = () => {
    const small = innerWidth <= 700; W = plot.clientWidth; H = plot.clientHeight; X0 = W * (small ? .235 : .20); R = small ? 17 : clamp(W * .0215, 18, 25); top = small ? 62 : 66; const side = far ? parseFloat(getComputedStyle(board).paddingLeft) : 0; far?.size(W, side);
    const x1 = X(HEAD.year), x2 = X(TAIL.year), line = top + R, y0 = top + R * 2, y1 = H - 4;
    tank.style.cssText = `width:${x2 - x1 + REACH * 2}px;height:56px;transform:translate(${x1 - REACH}px,${line - 28}px)`; if (!far) ends.style.cssText = `width:${x2 - x1 + 12}px;height:${top - 10}px;transform:translate(${x1 - 6}px,0)`; if (!far) row.style.top = `${top - 31}px`; else for (const r of document.querySelectorAll('.row')) { r.style.left = `${side}px`; r.style.top = r.classList.contains('under') ? `${H - 30}px` : `${line + 16}px`; }
    for (const p of pts) {
      p.p = p === HEAD ? [x1, line] : p === TAIL ? [x2, line] : [p.year ? (p.at !== null ? W * (small ? p.atSmall : p.at) : X(p.year)) : 5, p.top ? line : mix(y0, y1, p.h)];
      const r = END.includes(p) ? 6 : 'big' in p.b.dataset ? 7 : 4.5; for (const c of [p.pip, p.ring]) { c.setAttribute('cx', p.p[0]); c.setAttribute('cy', p.p[1]); c.setAttribute('r', r); }
      if (!END.includes(p)) p.b.style.transform = `translate(${p.p[0]}px,${p.p[1]}px)`;
    }
    for (const k of links) {
      const [a, b] = [k.a.p, k.b.p], dx = b[0] - a[0], turn = small ? 17 : 27, low = [b[0], b[1] + turn * 2], o = turn * 4 / 3;
      /* 每条线是一段或几段曲线；到对岸的那条，最后拐一个半圆的弯；长历史里改成从下面升上来 */
      k.under = far && k.a.top && k.b.top && k.a.year <= HEAD.year && k.b.year >= TAIL.year; /* 断口上面不能有别的线，要过去就从底下绕 */
      k.c = k.under ? [[a, [a[0] + dx * .3, mix(y0, y1, .66)], [b[0] - dx * .3, mix(y0, y1, .66)], b]] : far && k.b.top && !k.a.top ? [[a, [a[0] + dx * .55, a[1]], [b[0], mix(b[1], a[1], .55)], b]] : k.b === TAIL ? [[a, [a[0] + dx * .5, a[1]], [low[0] - dx * .45, low[1]], low], [low, [low[0] + o, low[1]], [b[0] + o, b[1]], b]] : [[a, [a[0] + dx * .5, a[1]], [b[0] - dx * .5, b[1]], b]];
      const d = k.c.map(([p, q, r, s], i) => `${i ? '' : `M${p}`}C${q} ${r} ${s}`).join(''); k.base.setAttribute('d', d); k.shine.setAttribute('d', d);
    }
    /* 每条关系是一根金属；最后一根是断着的那一段，平时没有，拉了才有 */
    const over = Array.from({ length: 121 }, (_, i) => [mix(x1, x2, i / 120), line + (small ? 9 : 17) * Math.sin(Math.PI * i / 120) ** 2]);
    long = metal?.lines([...links.map((k) => k.c.flatMap((c, i) => (far ? far.curve(c) : curve(c)).slice(i ? 1 : 0))), over]) ?? []; for (const p of bridge) p.setAttribute('d', `M${over.join('L')}`);
    if (far) { far.label(pts, picked, links); far.ruler(); return; }
    years.replaceChildren(); const tick = (x, c) => { const i = document.createElement('i'); if (c) i.className = c; i.style.left = `${x}px`; years.append(i); }; for (const p of early) tick(p.p[0], 'ten');
    for (let y = Math.ceil(S0 / step) * step; y < S1; y += +step) tick(X(y), y % ten ? '' : 'ten'); tick(X(S1), 'ten');
    for (const [y, x] of [...(small ? [] : early.map((p) => [p.year, p.p[0]])), ...words(label).map((y) => [+y, X(+y)])]) { const s = document.createElement('span'); s.textContent = y < 0 ? `前 ${-y}` : y; s.style.left = `${x}px`; years.append(s); }
  };

  /* ---------- 左上角只有一处读数，看谁就读谁 ---------- */
  const num = document.querySelector('.sum b'), unit = document.querySelector('.unit'), side = document.querySelector('.side'), tale = document.querySelector('.tale'), say = document.querySelector('.read').dataset, open = side.textContent, range = tank.querySelector('input'), rest = tale.textContent;
  let fill = 0, speed = 0, more = 0, goal = 0, held = false, done = false, near = false, poke = 0;
  const read = () => {
    let v; if (picked) v = [picked.b.dataset.when, '', picked.b.dataset.who, picked.b.dataset.tale]; else { const left = Math.round(GAP * (1 - clamp(fill))); v = done ? ['0', '年', say.done, say.doneTale] : left < GAP ? [String(left), '年', say.wait, rest] : [String(GAP), '年', open, rest]; }
    [num, unit, side, tale].forEach((n, i) => { if (n.textContent !== v[i]) n.textContent = v[i]; });
  };
  const pick = (p) => {
    picked = p; const set = new Set(); if (p) { const go = (q, k, j) => { set.add(q); links.forEach((l) => { if (l[k] === q && !set.has(l[j])) go(l[j], k, j); }); }; go(p, 'b', 'a'); set.delete(p); go(p, 'a', 'b'); }
    root.classList.toggle('is-reading', !!p); for (const q of pts) { q.b.classList.toggle('is-kin', set.has(q)); q.g?.setAttribute('class', set.has(q) ? 'is-kin' : ''); } for (const l of links) l.g.setAttribute('class', set.has(l.a) && set.has(l.b) ? 'is-kin' : ''); read(); if (far) far.label(pts, picked, links);
  };
  let pin = null, keys = false, after = null; addEventListener('keydown', (e) => { keys = true; if (e.key === 'Escape') { pin = null; pick(null); } }, true); addEventListener('pointerdown', () => { keys = false; }, true);
  /* 拉完松手时，手常常正好停在旁边的点上；先不读它，等手挪开一点再说，别把拉出来的那句话盖掉 */
  addEventListener('pointermove', (e) => { if (after && Math.hypot(e.clientX - after[0], e.clientY - after[1]) > 12) after = null; });
  for (const p of pts) { p.b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !held && !after) pick(p); }); p.b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !held) pick(pin); }); p.b.addEventListener('click', () => { pin = pin === p ? null : p; pick(pin); }); p.b.addEventListener('focus', () => { if (keys) { pick(p); if (far && p.year) far.show(p.year); } }); p.b.addEventListener('blur', () => { if (keys) pick(pin); }); }
  board.addEventListener('click', (e) => { if (!e.target.closest('[data-id], .zoom')) { pin = null; pick(null); } });

  /* 从断口往外拉。越拉越细；不拉到头，它会自己缩回去 */
  let hand = null; const pullTo = (e) => { const b = tank.getBoundingClientRect(); goal = clamp((e.clientX - b.left - REACH) / (b.width - REACH * 2)); done = goal > .985; if (done) goal = 1; range.value = Math.round(goal * GAP); };
  tank.addEventListener('pointerdown', (e) => { if (held || (far && (far.busy() || !far.sees(HEAD.year, TAIL.year)))) return; held = true; hand = e.pointerId; far?.pull(() => { held = done = false; goal = range.value = 0; }); pin = null; pick(null); tank.setPointerCapture(e.pointerId); pullTo(e); }); tank.addEventListener('pointermove', (e) => { if (held && e.pointerId === hand) pullTo(e); });
  for (const t of ['pointerup', 'pointercancel']) tank.addEventListener(t, (e) => { if (e.pointerId !== hand || !held) return; held = false; after = [e.clientX, e.clientY]; if (!done) goal = range.value = 0; });
  tank.addEventListener('pointerenter', () => { near = true; }); tank.addEventListener('pointerleave', () => { near = false; });
  range.addEventListener('focus', () => { if (keys) far?.show(HEAD.year, TAIL.year); });
  range.addEventListener('input', () => { goal = range.value / GAP; done = goal >= 1; });

  let lamp = [.5, .4], want = null, clock = 3, before = 0; board.addEventListener('pointermove', (e) => { const b = plot.getBoundingClientRect(); want = [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; }); board.addEventListener('pointerleave', () => { want = null; });
  const tick = (now) => {
    const dt = Math.min(.05, (now - before) / 1000 || .016); before = now; if (!calm.matches) clock += dt;
    if (far?.step(dt, calm.matches)) lay();
    const last = fill;
    if (calm.matches) { fill = goal; more = done ? 1 : 0; } else {
      if (more > .02 && !done) more = mix(more, 0, 1 - Math.exp(-dt * 9)); else { if (!done) more = 0; const k = held ? 420 : 90, c = held ? 38 : 15; for (let i = 0; i < 4; i++) { speed += ((goal - fill) * k - speed * c) * dt / 4; fill += speed * dt / 4; } }
      if (done && fill > .97) more = mix(more, 1, 1 - Math.exp(-dt * 1.7)); if (Math.abs(fill - goal) < .0006 && Math.abs(speed) < .004) { fill = goal; speed = 0; }
    }
    if (!picked && last !== fill) read();
    const to = want || [.5 + .52 * Math.sin(clock * .34), .42 + .36 * Math.sin(clock * .53 + 1)]; lamp = lamp.map((v, i) => mix(v, to[i], 1 - Math.exp(-dt * (want ? 9 : 2)))); const lx = lamp[0] * W, ly = lamp[1] * H; sheen.setAttribute('cx', lx); sheen.setAttribute('cy', ly); sheen.setAttribute('fx', lx); sheen.setAttribute('fy', ly); board.style.setProperty('--lx', `${lx + plot.offsetLeft}px`); board.style.setProperty('--ly', `${ly + plot.offsetTop}px`);
    for (const p of bridge) p.style.strokeDasharray = `${clamp(fill)} 2`;
    /* 断口的线头：平时隔一会儿往外探一下，手靠近了就伸过来 */
    const reach = calm.matches ? 10 : held || done || goal ? 0 : near ? 30 : 15 * Math.max(0, Math.sin(clock * .95)) ** 4; poke = mix(poke, reach, 1 - Math.exp(-dt * 7));
    const ease = calm.matches ? 1 : 1 - Math.exp(-dt * 8), wave = Math.sin(Math.PI * clamp(more * 1.02)), end = long.length - 1;
    for (const k of links) { const kin = k.g.classList.contains('is-kin'), way = k.b === HEAD || (k.b === TAIL && !k.bead) || (far && !k.bead && !k.under && k.a.top && k.b.top), early = k.b === HEAD || (way && !k.under && k.b.year < HEAD.year); k.dim = mix(k.dim, picked && !kin ? .26 : 1, ease); k.lit = mix(k.lit, picked ? (kin ? .62 : 0) : early ? mix(.62, .8, more) : way ? more * .8 : 0, ease); }
    metal?.draw([...links.map((k, i) => ({ dim: k.dim, lit: k.lit, bead: k.bead, surge: k.b === TAIL && !k.bead ? wave : 0, surgeAt: long[i] * (1 - more) })), { front: Math.max(0, fill * long[end]) + poke * (1 - more), thin: mix(1.15, .72, clamp(fill) * (1 - more)), lit: picked ? .3 : mix(.95, .8, more), dim: picked ? .5 : 1, tip: !done || fill < .97 }], { lamp: [lx, ly], time: clock });
    tank.style.setProperty('--tip', `${fill * (tank.clientWidth - REACH * 2)}px`); tank.style.setProperty('--dip', `${(innerWidth <= 700 ? 9 : 17) * Math.sin(Math.PI * clamp(fill)) ** 2}px`);
    requestAnimationFrame(tick);
  };
  const book = document.querySelector('dialog'); document.querySelector('.tag:not(.zoom *)').addEventListener('click', () => book.showModal()); book.addEventListener('click', (e) => { if (e.target === book) book.close(); });
  root.classList.add('is-on'); root.classList.toggle('is-metal', !!metal); measure(); lay(); read(); const again = () => { measure(); lay(); }; addEventListener('resize', again); document.fonts.ready.then(again); if (far) { let soon = 0; const eye = new ResizeObserver(() => { soon ||= requestAnimationFrame(() => { soon = 0; again(); }); }); for (const p of pts) eye.observe(p.tag); } /* 字体晚到，标签的宽窄会变；标签换成短条也会变，所以等到下一帧再摆 */
  /* 少见的文字靠网上的字体；几秒内没到，先写 data-plain 里的汉字，到了再换回来 */
  const rare = [...document.querySelectorAll('[data-plain]')], link = document.querySelector('link[onload]'), own = rare.map((b) => [b.textContent, b.lang]);
  const write = (plain) => { rare.forEach((b, i) => { b.textContent = plain ? b.dataset.plain : own[i][0]; b.lang = plain ? 'zh-Hans' : own[i][1]; }); root.classList.remove('is-fetching'); measure(); lay(); };
  const fetched = async () => { if (link.media !== 'all') await new Promise((ok, no) => { link.addEventListener('load', ok); link.addEventListener('error', no); }); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); const f = await document.fonts.load(`20px ${getComputedStyle(root).getPropertyValue('--rare')}`, own[0][0]); if (!f.length) throw new Error('font'); };
  if (rare.length) { root.classList.add('is-fetching'); const late = setTimeout(write, 3500, true); fetched().then(() => { clearTimeout(late); write(false); }, () => { clearTimeout(late); write(true); }); }
  requestAnimationFrame(tick);
  window.board = { far, pull: (v) => { goal = v; done = v >= 1; held = v > 0 && v < 1; }, pick: (id) => pick(by[id] || null), state: () => ({ fill, more, done, picked: picked?.id }) };
})();
