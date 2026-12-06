/* The map's words (issue #184). The owner's word of Dec 6, 2026: words never crowd a bed; what a bed holds is said beside the
   garden, on fine lines, when the garden is pointed at.
   - A garden's name: level, one size, just above its left edge (below it when above is taken). Never on a bed.
   - A bed, or a run of neighbouring beds holding the same, shows its crop inside only when the whole name fits there, level.
   - Pointing at a garden lists it beside the garden: the swatch, the bed numbers, the crop, the variety, one line to a run of
     the same planting, containers once per crop. Its lines run out on the side of the garden that is clear, nested so that
     none cross, and the bed under the pointer lights its line. The list stands in for the hover hint while it shows.
   - From far out, where a bed is a sliver, pointing lists what lies in a small circle round the pointer.
   It reads the map as drawn and the plan as it is, and writes nothing to either. */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg', $ = id => document.getElementById(id);
  const RAIL = 4, MOST = 12, LENS = 44, LENS_MOST = 7, FAR = 2.4;   // rail spacing (px); lines in a list; the lens's radius and lines a side; feet a pixel below which the lens serves
  let map, host, layer, list, lens, words, App, pointer = null, raf = 0, ROW = 24, pressed = false;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hit = (a, b, m = 2) => a.l < b.r + m && b.l < a.r + m && a.t < b.b + m && b.t < a.b + m;
  const lum = hex => { const m = /#?([0-9a-f]{6})/i.exec(hex || ''); if (!m) return 1; const n = parseInt(m[1], 16), f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
  const scale = () => { const m = /scale\(([-\d.e]+)\)/.exec(($('mapWorld') && $('mapWorld').getAttribute('transform')) || ''); return m ? +m[1] : 1; };
  const ftPx = () => scale() / (((App.state.plan || {}).map || {}).ftPerPx || 0.1);
  const measured = new Map();
  function width(text, cls) {
    const k = cls + '|' + text;
    if (!measured.has(k)) { words.setAttribute('class', cls); words.textContent = text; measured.set(k, words.getComputedTextLength()); }
    return measured.get(k);
  }

  // ── the map as drawn, in the map's own screen space ──
  function read() {
    const plan = App.state.plan, eng = App.state.engine, M = map.getBoundingClientRect();
    const rel = r => ({ l: r.left - M.left, t: r.top - M.top, r: r.right - M.left, b: r.bottom - M.top, w: r.width, h: r.height, cx: r.left - M.left + r.width / 2, cy: r.top - M.top + r.height / 2 });
    const bedOf = new Map(plan.beds.map(b => [String(b.id), b])), plOf = new Map(plan.plantings.map(p => [String(p.id), p]));
    const gardens = new Map();
    for (const el of document.querySelectorAll('#mapPlates .plate')) {
      const g = plan.gardens.find(x => String(x.id) === el.dataset.garden);
      if (g) gardens.set(String(g.id), { g, name: g.name, box: rel(el.getBoundingClientRect()), beds: [] });
    }
    const beds = [];
    for (const el of document.querySelectorAll('#mapBeds g.bed')) {
      const bed = bedOf.get(el.dataset.bed);
      if (!bed || el.style.display === 'none') continue;
      const fills = [...el.querySelectorAll('.bed-fill')].map(f => {
        const p = plOf.get(String(f.dataset.planting)), r = p && eng.calc(p);
        return r ? { box: rel(f.getBoundingClientRect()), fill: f.getAttribute('fill') || '', crop: r.c.name, variety: r.c.vname || '' } : null;
      }).filter(Boolean);
      const b = { bed, n: String(bed.bed), box: rel((el.querySelector('.bed-base') || el).getBoundingClientRect()), fills, garden: String(bed.gardenId) };
      b.cells = fills.length > new Set(fills.map(f => f.crop + '|' + f.variety)).size && new Set(fills.map(f => f.crop)).size > 1;
      b.up = b.box.h >= b.box.w;
      beds.push(b);
      const G = gardens.get(b.garden);
      if (G) G.beds.push(b);
    }
    return { gardens, beds };
  }
  // A garden's lines: runs of neighbouring beds holding the same thing, in the order they stand; containers once per crop.
  function lines(G) {
    const out = [];
    for (const b of G.beds.filter(x => x.cells)) {
      const by = new Map();
      for (const f of b.fills) (by.get(f.crop) || by.set(f.crop, []).get(f.crop)).push(f);
      for (const [crop, fs] of by) {
        const vs = new Set(fs.map(f => f.variety));
        out.push({ kind: 'cells', crop, variety: vs.size === 1 ? [...vs][0] : `${vs.size} varieties`, count: fs.length, fill: fs[0].fill, pts: fs.map(f => [f.box.cx, f.box.cy]), beds: [b] });
      }
    }
    const plain = G.beds.filter(x => !x.cells), up = plain.filter(b => b.up).length >= plain.length / 2;
    plain.sort((a, b) => up ? a.box.cx - b.box.cx || a.box.cy - b.box.cy : a.box.cy - b.box.cy || a.box.cx - b.box.cx);
    const sig = b => [...new Set(b.fills.map(f => f.crop + '|' + f.variety))].join('+');
    let cur = null;
    for (const b of plain) {
      const last = cur && cur.beds[cur.beds.length - 1];
      const near = last && (up ? b.box.l - last.box.r < last.box.w * 1.6 && Math.abs(b.box.cy - last.box.cy) < last.box.h * 0.3
        : b.box.t - last.box.b < last.box.h * 1.6 && Math.abs(b.box.cx - last.box.cx) < last.box.w * 0.3);
      if (cur && cur.k === sig(b) && near) { cur.beds.push(b); continue; }
      const crops = [...new Set(b.fills.map(f => f.crop))], vs = [...new Set(b.fills.map(f => f.variety).filter(Boolean))];
      cur = { kind: 'beds', k: sig(b), beds: [b], up, empty: !crops.length, crop: crops.length ? crops.join(' + ') : 'Empty', variety: crops.length === 1 ? vs.join(', ') : '', fill: b.fills[0] ? b.fills[0].fill : '' };
      out.push(cur);
    }
    for (const it of out) {
      if (it.kind !== 'beds') continue;
      const ns = it.beds.map(b => b.n), nn = ns.map(Number), long = ns.some(x => x.length > 4);
      // a bed named rather than numbered keeps its name, and a variety its name already says is not said twice
      it.num = long ? '' : ns.length === 1 ? ns[0] : nn.every((x, i) => Number.isFinite(x) && (!i || x === nn[i - 1] + 1)) ? `${ns[0]}–${ns[ns.length - 1]}` : ns.join(', ');
      it.title = long && ns.length === 1 ? ns[0] : '';
      if (it.title && it.variety && it.title.includes(it.variety)) it.variety = '';
    }
    return out;
  }
  const union = bs => ({ l: Math.min(...bs.map(b => b.box.l)), t: Math.min(...bs.map(b => b.box.t)), r: Math.max(...bs.map(b => b.box.r)), b: Math.max(...bs.map(b => b.box.b)) });

  // ── one line of a list: swatch, numbers, crop, variety ──
  function rowHtml(it, lit) {
    const sw = `<i class="co-sw${it.fill ? '' : ' co-none'}"${it.fill ? ` style="background:${esc(it.fill)}"` : ''}></i>`;
    const num = `<span class="co-num">${esc(it.kind === 'cells' ? '' : it.num || '')}</span>`;
    const name = it.kind === 'cells' ? `${esc(it.crop)} ×${it.count}` : `${it.title ? `<span class="co-var">${esc(it.title)}</span> ` : ''}${esc(it.crop)}`;
    return `<li class="co-row${lit ? ' on' : ''}${it.empty ? ' co-blank' : ''}">${sw}${num}<span class="co-crop">${name}</span><span class="co-var">${esc(it.variety || '')}</span></li>`;
  }

  // ── painting ──
  function paint() {
    raf = 0;
    const M = map.getBoundingClientRect(), H = host.getBoundingClientRect();
    layer.style.left = (M.left - H.left) + 'px'; layer.style.top = (M.top - H.top) + 'px';
    layer.setAttribute('width', M.width); layer.setAttribute('height', M.height);
    const on = $('mapLabelToggle') ? $('mapLabelToggle').getAttribute('aria-pressed') !== 'false' : true;
    const clearAll = () => { layer.querySelector('.co-ink').innerHTML = ''; list.hidden = true; lens.hidden = true; document.body.classList.remove('co-focus'); };
    if (!on || document.body.dataset.layout || App.state.view !== 'map' || !App.state.plan) return clearAll();
    const { gardens, beds } = read(); gardensNow = gardens;
    const W = M.width, Hh = M.height, kept = [], bedBoxes = beds.map(b => b.box);
    let over = null, hot = null;
    if (pointer) {
      for (const G of gardens.values()) { const b = G.box; if (pointer.x >= b.l && pointer.x <= b.r && pointer.y >= b.t && pointer.y <= b.b && (!over || b.w * b.h < over.box.w * over.box.h)) over = G; }
      for (const b of beds) if (pointer.x >= b.box.l && pointer.x <= b.box.r && pointer.y >= b.box.t && pointer.y <= b.box.b) { const f = b.fills.find(f => pointer.x >= f.box.l && pointer.x <= f.box.r && pointer.y >= f.box.t && pointer.y <= f.box.b); hot = { b, crop: f && f.crop }; }
    }
    // while a button is held (a drag of a bed, a planting or the map) the list keeps out of the way and the hint says what the drag does
    const far = ftPx() < FAR, focus = far || pressed ? null : over;
    document.body.classList.toggle('co-focus', !!focus);
    let s = '';
    // 1. garden names
    for (const G of [...gardens.values()].sort((a, b) => b.beds.length - a.beds.length)) {
      const b = G.box;
      if (G === focus || b.r < 0 || b.l > W || b.b < 0 || b.t > Hh) continue;
      const w = width(G.name, 'co-garden');
      for (const [x, y] of [[b.l + 2, b.t - 10], [b.l + 2, b.b + 11]]) {
        const bx = { l: x - 2, r: x + w + 2, t: y - 8, b: y + 8 };
        if (bx.l < 2 || bx.r > W - 2 || bx.t < 2 || bx.b > Hh - 2 || bedBoxes.some(o => hit(bx, o, 1)) || kept.some(o => hit(bx, o, 6))) continue;
        kept.push(bx); s += `<text class="co-garden" data-garden="${esc(G.g.id)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}"><title>Zoom to ${esc(G.name)}</title>${esc(G.name)}</text>`; break;
      }
    }
    // 2. a name inside its bed, or across its run, where it fits whole and level
    const inside = new Set(), deep = ftPx() >= 9;
    for (const G of gardens.values()) for (const it of lines(G)) {
      if (it.kind !== 'beds' || it.empty || it.beds.some(b => b.box.w < 4)) continue;
      const u = union(it.beds), w = u.r - u.l, h = u.b - u.t, name = it.crop + (it.beds.length > 1 ? ` ×${it.beds.length}` : ''), full = it.variety ? `${name} · ${it.variety}` : name;
      const fits = t => width(t, 'co-in') + 16 <= w && h >= 22, t = (deep || G === focus) && fits(full) ? full : fits(name) ? name : null;
      if (!t) continue;
      s += `<text class="co-in${lum(it.fill) > 0.3 ? '' : ' light'}" x="${((u.l + u.r) / 2).toFixed(1)}" y="${((u.t + u.b) / 2).toFixed(1)}">${esc(t)}</text>`;
      it.beds.forEach(b => inside.add(b));
    }
    layer.querySelector('.co-ink').innerHTML = s;
    if (focus) besideGarden(focus, inside, hot, W, Hh); else list.hidden = true;
    if (far && pointer) underPointer(gardens, W, Hh); else lens.hidden = true;
  }
  // The pointed garden's list, its lines routed out on the clear side so that none cross.
  function besideGarden(G, inside, hot, W, Hh) {
    const its = lines(G).filter(it => it.kind === 'cells' || it.beds.some(b => !inside.has(b)));
    if (!its.length) { list.hidden = true; return; }
    const b = G.box, ups = its.filter(it => it.kind === 'beds' && it.up), side = its.filter(it => !(it.kind === 'beds' && it.up));
    const others = [...gardensNow.values()].filter(o => o !== G);
    const clear = (y0, y1) => y0 > 0 && y1 < Hh && !others.some(o => o.box.r > b.l && o.box.l < b.r && o.box.b > y0 && o.box.t < y1);
    const n0 = Math.min(ups.length, MOST), above = clear(b.t - n0 * RAIL - 16, b.t - 1) || !clear(b.b + 1, b.b + n0 * RAIL + 16);
    // the list's own width, read from the page: it is laid out before it is placed
    const lit = it => !!hot && (it.kind === 'cells' ? hot.crop === it.crop && it.beds.includes(hot.b) : it.beds.includes(hot.b));
    let right = true;
    const routes = [];   // { it, y, d, dot }
    // upright beds: each line rises (or drops) from its beds to a rail, runs out past the garden, turns to its row
    const place = () => {
      routes.length = 0;
      const colX = right ? b.r + 14 + n0 * RAIL + 10 : b.l - 14 - n0 * RAIL - 10;
      if (n0) {
        const ord = ups.slice(0, n0).map(it => { const ends = it.beds.map(x => [x.box.cx, above ? x.box.t : x.box.b]); return { it, ends, x: ends.reduce((a, p) => a + p[0], 0) / ends.length }; })
          .sort((p, q) => right ? q.x - p.x : p.x - q.x);
        const edge = above ? b.t : b.b, dir = above ? -1 : 1, y0 = edge + dir * (8 + (n0 - 1) * RAIL);
        ord.forEach((o, k) => {
          const ry = edge + dir * (8 + k * RAIL), tx = right ? b.r + 14 + k * RAIL : b.l - 14 - k * RAIL, ly = above ? y0 + (n0 - 1 - k) * ROW : y0 - (n0 - 1 - k) * ROW, xs = o.ends.map(p => p[0]);
          let d = '';
          for (const p of o.ends) d += `M${p[0].toFixed(1)} ${(p[1] + dir).toFixed(1)}V${ry.toFixed(1)}`;
          d += `M${(right ? Math.min(...xs) : Math.max(...xs)).toFixed(1)} ${ry.toFixed(1)}H${tx.toFixed(1)}V${ly.toFixed(1)}H${colX.toFixed(1)}`;
          routes.push({ it: o.it, y: ly, d });
        });
        routes.sort((p, q) => p.y - q.y);
      }
      // beds lying across, and containers: out to the garden's edge, then a bend to the row; the rows packed a line apart
      const room = MOST - routes.length, rest = side.slice(0, Math.max(0, room)).map(it => {
        const pts = it.kind === 'cells' ? [it.pts.slice().sort((p, q) => right ? q[0] - p[0] : p[0] - q[0])[0]] : it.beds.map(x => [right ? x.box.r : x.box.l, x.box.cy]);
        return { it, pts, y: pts.reduce((a, p) => a + p[1], 0) / pts.length, dot: it.kind === 'cells' };
      }).sort((p, q) => p.y - q.y);
      if (rest.length) {
        const mid = rest.reduce((a, r) => a + r.y, 0) / rest.length, start = routes.length ? routes[routes.length - 1].y + ROW : mid - (rest.length - 1) * ROW / 2;
        const ex = right ? b.r + 8 : b.l - 8;
        rest.forEach((r, k) => {
          const ly = start + k * ROW, my = r.pts.reduce((a, p) => a + p[1], 0) / r.pts.length;
          let d = '';
          for (const p of r.pts) d += `M${p[0].toFixed(1)} ${p[1].toFixed(1)}H${ex.toFixed(1)}`;
          d += `M${ex.toFixed(1)} ${my.toFixed(1)}L${(right ? colX - 10 : colX + 10).toFixed(1)} ${ly.toFixed(1)}H${colX.toFixed(1)}`;
          routes.push({ it: r.it, y: ly, d, dot: r.dot && r.pts[0] });
        });
      }
      return colX;
    };
    // fill the list, read its width, then choose its side: right if it fits there, left when the lines run under the garden
    list.innerHTML = `<p class="co-head">${esc(G.name)}</p><ol>${its.slice(0, MOST).map(it => rowHtml(it, lit(it))).join('')}</ol>`;
    list.hidden = false;
    const lw = list.offsetWidth;
    right = W - b.r >= lw + 40 + n0 * RAIL || W - b.r >= b.l;
    if (!above && b.l >= lw + 40 + n0 * RAIL) right = false;
    const colX = place();
    const more = its.length - routes.length;
    list.innerHTML = `<p class="co-head">${esc(G.name)}</p><ol>${routes.map(r => rowHtml(r.it, lit(r.it))).join('')}</ol>${more > 0 ? `<p class="co-more">and ${more} more: pick a bed to see it</p>` : ''}`;
    const head = list.querySelector('.co-head').offsetHeight, padTop = list.querySelector('ol').offsetTop - head;
    // the list's first row sits on the first route's height; slid as a whole if it would run off the map
    let top = routes[0].y - ROW / 2 - head - padTop;
    const tall = list.offsetHeight, shift = top + tall > Hh - 56 ? Math.max(8 - top, Hh - 56 - tall - top) : top < 8 ? 8 - top : 0;
    top += shift;
    const left = right ? colX - 4 : colX - list.offsetWidth + 4;
    const M = map.getBoundingClientRect(), Hs = host.getBoundingClientRect();
    list.style.left = (M.left - Hs.left + left) + 'px'; list.style.top = (M.top - Hs.top + top) + 'px';
    let s = '';
    for (const r of routes) {
      const d = shift ? r.d.replace(/V([-\d.]+)H([-\d.]+)$/, (m, v, h) => `V${(+v + shift).toFixed(1)}H${h}`).replace(/L([-\d.]+) ([-\d.]+)H([-\d.]+)$/, (m, x, y, h) => `L${x} ${(+y + shift).toFixed(1)}H${h}`) : r.d;
      s += `<path class="co-lead-under" d="${d}"/><path class="co-lead" d="${d}"/>`;
      if (r.dot) s += `<circle class="co-dot" cx="${r.dot[0].toFixed(1)}" cy="${r.dot[1].toFixed(1)}" r="2"/>`;
    }
    layer.querySelector('.co-ink').insertAdjacentHTML('beforeend', s);
  }
  // Far out: what lies in a small circle round the pointer, in two short columns either side of it.
  function underPointer(gardens, W, Hh) {
    const P = pointer, found = [];
    for (const G of gardens.values()) for (const it of lines(G)) {
      if (it.kind !== 'cells' && it.empty) continue;
      const pts = it.kind === 'cells' ? it.pts.filter(p => Math.hypot(p[0] - P.x, p[1] - P.y) <= LENS)
        : it.beds.map(b => [Math.max(b.box.l, Math.min(P.x, b.box.r)), Math.max(b.box.t, Math.min(P.y, b.box.b))]).filter(p => Math.hypot(p[0] - P.x, p[1] - P.y) <= LENS);
      if (pts.length) found.push({ it: it.kind === 'beds' ? { ...it, num: `${G.name} ${it.num}`.trim() === G.name ? '' : it.num } : it, at: pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]) });
    }
    let s = `<circle class="co-lens" cx="${P.x}" cy="${P.y}" r="${LENS}"/>`;
    lens.hidden = !found.length;
    if (found.length) {
      const L = found.filter(f => f.at[0] < P.x).sort((a, b) => a.at[1] - b.at[1]).slice(0, LENS_MOST), R = found.filter(f => f.at[0] >= P.x).sort((a, b) => a.at[1] - b.at[1]).slice(0, LENS_MOST);
      lens.innerHTML = `<ol class="co-l">${L.map(f => rowHtml(f.it)).join('')}</ol><ol class="co-r">${R.map(f => rowHtml(f.it)).join('')}</ol>`;
      const M = map.getBoundingClientRect(), Hs = host.getBoundingClientRect(), ox = M.left - Hs.left, oy = M.top - Hs.top;
      const lo = lens.querySelector('.co-l'), ro = lens.querySelector('.co-r');
      const put = (el, list0, right) => {
        if (!list0.length) { el.hidden = true; return; }
        el.hidden = false;
        const w = el.offsetWidth, h = el.offsetHeight, x = right ? P.x + LENS + 18 : P.x - LENS - 18 - w, y = P.y - h / 2;
        el.style.left = (ox + x) + 'px'; el.style.top = (oy + y) + 'px';
        const first = y + (h - list0.length * ROW) / 2;
        list0.forEach((f, k) => { const ly = first + k * ROW + ROW / 2, ex = right ? x : x + w; s += `<path class="co-lead-under" d="M${f.at[0].toFixed(1)} ${f.at[1].toFixed(1)}L${ex.toFixed(1)} ${ly.toFixed(1)}"/><path class="co-lead" d="M${f.at[0].toFixed(1)} ${f.at[1].toFixed(1)}L${ex.toFixed(1)} ${ly.toFixed(1)}"/><circle class="co-dot" cx="${f.at[0].toFixed(1)}" cy="${f.at[1].toFixed(1)}" r="2"/>`; });
      };
      put(lo, L, false); put(ro, R, true);
    }
    layer.querySelector('.co-ink').insertAdjacentHTML('beforeend', s);
  }
  let gardensNow = new Map();
  function later() { if (!raf) raf = requestAnimationFrame(paint); }

  function start() {
    App = root.LRFApp || root.App; map = $('map'); host = $('mapView');
    if (!App || !map || !host || layer) return;
    layer = document.createElementNS(NS, 'svg');
    layer.setAttribute('class', 'co-layer'); layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = '<g class="co-ink"></g><text class="co-measure" visibility="hidden"></text>';
    words = layer.querySelector('.co-measure');
    list = document.createElement('div'); list.className = 'co-list'; list.hidden = true; list.setAttribute('aria-hidden', 'true');
    lens = document.createElement('div'); lens.className = 'co-lensrows'; lens.hidden = true; lens.setAttribute('aria-hidden', 'true');
    host.append(layer, list, lens);
    // a garden's name, pressed, brings the garden into view, as the planner's own name did
    layer.addEventListener('click', e => { const t = e.target.closest && e.target.closest('.co-garden'); if (t && root.LRFMap && root.LRFMap.fitGarden) root.LRFMap.fitGarden(t.dataset.garden, true); });
    document.body.classList.add('callouts');
    map.addEventListener('pointermove', e => { const M = map.getBoundingClientRect(); pointer = { x: e.clientX - M.left, y: e.clientY - M.top }; pressed = e.pointerType !== 'touch' && e.buttons > 0; later(); });
    root.addEventListener('pointerup', () => { if (pressed) { pressed = false; later(); } });
    map.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { pointer = null; later(); } });
    // a touch has no hover: a tap points, and the list stays until the next tap
    let down = null;
    map.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') down = [e.clientX, e.clientY]; });
    map.addEventListener('pointerup', e => {
      if (e.pointerType !== 'touch' || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
      const M = map.getBoundingClientRect(); pointer = { x: e.clientX - M.left, y: e.clientY - M.top }; down = null; later();
    });
    const mo = new MutationObserver(later);
    mo.observe($('mapWorld'), { attributes: true, attributeFilter: ['transform'] });
    mo.observe($('mapBeds'), { childList: true, subtree: true, attributes: true, attributeFilter: ['fill'] });
    mo.observe(document.body, { attributes: true, attributeFilter: ['data-layout', 'data-view'] });
    if ($('mapLabelToggle')) mo.observe($('mapLabelToggle'), { attributes: true, attributeFilter: ['aria-pressed'] });
    root.addEventListener('resize', later);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measured.clear(); later(); });
    later();
  }
  root.LRFCallouts = { start, paint: later };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
