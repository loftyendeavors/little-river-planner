/* Map call-outs, prototype (issue #184). Words never sit in a bed unless they fit there whole and level.
   - Garden names: one size, level, just above the garden's left edge.
   - A bed or a run of beds whose name fits inside, level, shows it inside.
   - Pointing at a garden (garden zoom): its other beds are listed beside it on hairline leaders, routed so none cross.
   - Pointing at the farm from far out (farm zoom): a lens round the pointer lists what is under it (excentric labelling).
   Reads the map as drawn and the plan as it is; writes nothing. */
(() => {
  'use strict';
  const root = window;
  if (root.LRFCallouts) root.LRFCallouts.off();
  const App = root.LRFApp || root.App, NS = 'http://www.w3.org/2000/svg', $ = id => document.getElementById(id);
  const map = $('map'), host = $('mapView');
  if (!App || !map || !host) return;
  const ov = document.createElementNS(NS, 'svg');
  ov.id = 'mapCallouts';
  ov.setAttribute('aria-hidden', 'true');
  ov.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;overflow:visible;z-index:2';
  host.appendChild(ov);
  const css = document.createElement('style');
  css.textContent = `
    body.co-focus #tip { display: none !important; }
    body.callouts #map .bed-label, body.callouts #map .bed-tag, body.callouts #mapGardens { display: none !important; }
    #mapCallouts text { font: 600 12px var(--body); paint-order: stroke; stroke-linejoin: round; }
    #mapCallouts .lt { font-weight: 400; }
    #mapCallouts .n { font-size: 11px; }`;
  document.head.appendChild(css);
  document.body.classList.add('callouts');

  // ── measures ──
  const INK = '#13241c', INK2 = '#56675e', PAPER = '#f4f6f3', LINE = 'rgba(19,36,28,.55)', LH = 18, FONT = getComputedStyle(document.body).fontFamily;
  const cv = document.createElement('canvas').getContext('2d');
  const mw = (t, w = 600, size = 12) => { cv.font = `${w} ${size}px ${FONT}`; return cv.measureText(t).width; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lum = h => { const m = /#?([0-9a-f]{6})/i.exec(h || ''); if (!m) return 1; const n = parseInt(m[1], 16), f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
  const hit = (a, b, m = 2) => a.l < b.r + m && b.l < a.r + m && a.t < b.b + m && b.t < a.b + m;
  const scale = () => { const m = /scale\(([-\d.e]+)\)/.exec($('mapWorld').getAttribute('transform') || ''); return m ? +m[1] : 1; };
  const ftPx = () => scale() / ((App.state.plan.map || {}).ftPerPx || 0.1);

  const PER = {'Potato':'#a98b63','Cabbage':'#3f7f6a','Pepper':'#d9772f','Snap pea':'#8cc7a4','Cucumber (Vining)':'#4f9cb4','Radish':'#c9506e','Bush bean':'#7a9a4a','Onion (bulb)':'#8c6bb1','Seasoning Pepper':'#e0a13a','Carrots':'#ea8f4e','Tomatoes (Indeterminate)':'#b5332e','Lettuce':'#7dbb57','Tomato (Cherry)':'#df5a43','Tomatoes (Grape)':'#8e2236','Parsley':'#4e8f3a','Daucus':'#e7dfc9','Black Eyed Susan':'#c99a1e','Yarrow':'#e3a7b0','Bachelor’s Button':'#5b7fc7','Fennel':'#c9cf86','Kale':'#2f5d4c','Asian Eggplant':'#5b3a68','Blackberry':'#3c2a4d','Raspberry':'#b0406e','Pickling cucumber':'#2f7d8f','Dahlia':'#c43f86','Marigold':'#f0a030','Zinnia':'#ef6f5a','Sunflower (Branching)':'#f2c53d','Strawflower':'#e9a37a','Cosmos':'#ef93b8','Tomato (Determinate)':'#c8643c','Lily':'#e8718f','Lisianthus':'#9d86cf','Gladiolus':'#f28c6a','Calla':'#efe0a3','Snapdragon':'#d2477a','Sunflower (Single)':'#e6b422','Stock':'#c3a2d8','Bok Choy':'#9fc48a','Turnips':'#d7c3e0','Basil':'#2e7a4f','Kohlrabi':'#a5c9b8'};
  // ── what the map shows, in the map's screen space ──
  function read() {
    const plan = App.state.plan, eng = App.state.engine, M = map.getBoundingClientRect();
    const rel = r => ({ l: r.left - M.left, t: r.top - M.top, r: r.right - M.left, b: r.bottom - M.top, w: r.width, h: r.height, cx: r.left - M.left + r.width / 2, cy: r.top - M.top + r.height / 2 });
    const bedOf = new Map(plan.beds.map(b => [String(b.id), b])), plOf = new Map(plan.plantings.map(p => [String(p.id), p]));
    const gardens = new Map();
    for (const el of document.querySelectorAll('#mapPlates .plate')) {
      const g = plan.gardens.find(x => String(x.id) === el.dataset.garden); if (!g) continue;
      gardens.set(String(g.id), { g, name: g.name, box: rel(el.getBoundingClientRect()), beds: [] });
    }
    const beds = [];
    for (const el of document.querySelectorAll('#mapBeds g.bed')) {
      const bed = bedOf.get(el.dataset.bed); if (!bed || el.style.display === 'none') continue;
      const box = rel((el.querySelector('.bed-base') || el).getBoundingClientRect());
      const fills = [...el.querySelectorAll('.bed-fill')].map(f => {
        const p = plOf.get(String(f.dataset.planting)), r = p && eng.calc(p);
        const pc = r && PER[r.c.name]; if (pc && f.getAttribute('fill') !== pc) f.setAttribute('fill', pc);
        return { box: rel(f.getBoundingClientRect()), fill: f.getAttribute('fill') || '#888', crop: r ? r.c.name : '', cropId: r ? r.c.id : '', variety: r ? (r.c.vname || '') : '' };
      }).filter(f => f.crop);
      const cells = fills.length > new Set(fills.map(f => f.crop + '|' + f.variety)).size;
      const b = { bed, n: String(bed.bed), box, fills, cells, up: box.h >= box.w, garden: String(bed.gardenId) };
      beds.push(b);
      const G = gardens.get(b.garden); if (G) G.beds.push(b);
    }
    return { M, gardens, beds };
  }
  // A garden's lines: runs of neighbouring beds that hold the same thing; containers once per crop.
  function items(G) {
    const out = [], plain = G.beds.filter(b => !b.cells || new Set(b.fills.map(f => f.crop)).size === 1);
    for (const b of G.beds) {
      if (!b.cells || new Set(b.fills.map(f => f.crop)).size === 1) continue;
      const by = new Map();
      for (const f of b.fills) (by.get(f.crop) || by.set(f.crop, []).get(f.crop)).push(f);
      for (const [crop, fs] of by) {
        const vs = new Set(fs.map(f => f.variety));
        out.push({ kind: 'cells', crop, variety: vs.size === 1 ? [...vs][0] : `${vs.size} varieties`, count: fs.length, fill: fs[0].fill, pts: fs.map(f => [f.box.cx, f.box.cy]), beds: [b] });
      }
    }
    const up = plain.filter(b => b.up).length >= plain.length / 2;
    plain.sort((a, b) => up ? a.box.cx - b.box.cx || a.box.cy - b.box.cy : a.box.cy - b.box.cy || a.box.cx - b.box.cx);
    const sig = b => [...new Set(b.fills.map(f => f.crop + '|' + f.variety))].join('+');
    let cur = null;
    for (const b of plain) {
      const k = sig(b), last = cur && cur.beds[cur.beds.length - 1], near = last && (up ? b.box.l - last.box.r < last.box.w * 1.6 && Math.abs(b.box.cy - last.box.cy) < last.box.h * 0.3 : b.box.t - last.box.b < last.box.h * 1.6 && Math.abs(b.box.cx - last.box.cx) < last.box.w * 0.3);
      if (cur && cur.k === k && near) { cur.beds.push(b); continue; }
      const crops = [...new Set(b.fills.map(f => f.crop))], vs = [...new Set(b.fills.map(f => f.variety).filter(Boolean))];
      cur = { kind: 'beds', k, beds: [b], up, empty: !crops.length, crop: crops.length ? crops.join(' + ') : 'Empty', variety: crops.length === 1 ? vs.join(', ') : '', fill: b.fills[0] ? b.fills[0].fill : null };
      out.push(cur);
    }
    for (const it of out) if (it.kind === 'beds') { const ns = it.beds.map(b => b.n), nn = ns.map(Number); it.num = ns.length === 1 ? ns[0] : nn.every((x, i) => Number.isFinite(x) && (!i || x === nn[i - 1] + 1)) ? `${ns[0]}–${ns[ns.length - 1]}` : ns.join(', '); if (ns.some(x => x.length > 4)) it.num = ns.length > 1 ? '' : ''; it.title = it.beds.length === 1 && it.beds[0].n.length > 4 ? it.beds[0].n : ''; }
    return out;
  }
  const union = bs => ({ l: Math.min(...bs.map(b => b.box.l)), t: Math.min(...bs.map(b => b.box.t)), r: Math.max(...bs.map(b => b.box.r)), b: Math.max(...bs.map(b => b.box.b)) });

  // ── one line of text, one style: number grey, crop ink, variety grey ──
  let hot = null, NUMW = 0;
  function row(it, x, y, anchor = 'start', halo = PAPER) {
    const parts = [];
    if (it.kind === 'cells') parts.push([`${it.crop} ×${it.count}`, '', INK], [`  ${it.variety}`, 'lt', INK2]);
    else { if (it.num && NUMW) parts.push([it.num, 'n', INK2, NUMW]); else if (it.num) parts.push([`${it.num}  `, 'n', INK2]); if (it.title) parts.push([`${it.title}  `, 'lt', INK2]); parts.push([it.crop, '', it.empty ? INK2 : INK]); if (it.variety && !(it.title || '').includes(it.variety)) parts.push([`  ${it.variety}`, 'lt', INK2]); }
    const w = parts.reduce((s, [t, c]) => s + mw(t, c === 'lt' ? 400 : 600, c === 'n' ? 11 : 12), 0);
    const sw = it.fill ? `<rect x="${(anchor === 'end' ? x - w - 16 : x).toFixed(1)}" y="${(y - 5).toFixed(1)}" width="10" height="10" rx="2.5" fill="${esc(it.fill)}"/>` : `<rect x="${(anchor === 'end' ? x - w - 16 : x).toFixed(1)}" y="${(y - 5).toFixed(1)}" width="10" height="10" rx="2.5" fill="none" stroke="${INK2}" stroke-opacity=".5"/>`;
    const tx = anchor === 'end' ? x - w : x + 16;
    const lit = hot && (it.kind === 'cells' ? hot.crop === it.crop && it.beds.includes(hot.b) : it.beds.includes(hot.b));
    const band = lit ? `<rect x="${((anchor === 'end' ? x - w - 16 : x) - 5).toFixed(1)}" y="${(y - LH / 2 + 1).toFixed(1)}" width="${(w + 26).toFixed(1)}" height="${LH - 2}" rx="5" fill="#fde7dc"/>` : '';
    const fixed = parts[0] && parts[0][3] ? parts.shift() : null, gap = fixed ? fixed[3] + 8 : 0, rest = parts.reduce((a, [t, c]) => a + mw(t, c === 'lt' ? 400 : 600, c === 'n' ? 11 : 12), 0);
    const W2 = fixed ? gap + rest : w;
    const num = fixed ? `<text x="${(tx + fixed[3]).toFixed(1)}" y="${y.toFixed(1)}" text-anchor="end" dominant-baseline="central" class="n" fill="${INK2}" stroke="${halo}" stroke-width="4">${esc(fixed[0])}</text>` : '';
    return { w: W2 + 16, svg: band + sw + num + `<text x="${(tx + gap).toFixed(1)}" y="${y.toFixed(1)}" dominant-baseline="central" stroke="${halo}" stroke-width="4">${parts.map(([t, c, col]) => `<tspan class="${c}" fill="${col}">${esc(t)}</tspan>`).join('')}</text>` };
  }
  const widthOf = it => row(it, 0, 0).w;

  // ── painting ──
  let pointer = null, raf = 0, focus = null, GARDENS = new Map();
  function paint() {
    raf = 0;
    const M = map.getBoundingClientRect(), H = host.getBoundingClientRect();
    ov.style.left = (M.left - H.left) + 'px'; ov.style.top = (M.top - H.top) + 'px'; ov.setAttribute('width', M.width); ov.setAttribute('height', M.height);
    const labelsOn = ($('mapLabelToggle') || {}).getAttribute ? $('mapLabelToggle').getAttribute('aria-pressed') !== 'false' : true;
    if (!labelsOn || document.body.dataset.layout || App.state.view !== 'map') { ov.innerHTML = ''; return; }
    const { gardens, beds } = read(); GARDENS = gardens; const W = M.width, Hh = M.height, kept = [];
    let s = '';
    const bedBoxes = beds.map(b => b.box);
    // where the pointer is, and what it is over
    let over = null;
    if (pointer) for (const G of gardens.values()) { const b = G.box; if (pointer.x >= b.l && pointer.x <= b.r && pointer.y >= b.t && pointer.y <= b.b && (!over || b.w * b.h < over.box.w * over.box.h)) over = G; }
    hot = null;
    if (pointer) for (const b of beds) { if (pointer.x >= b.box.l && pointer.x <= b.box.r && pointer.y >= b.box.t && pointer.y <= b.box.b) { const f = b.fills.find(f => pointer.x >= f.box.l && pointer.x <= f.box.r && pointer.y >= f.box.t && pointer.y <= f.box.b); hot = { b, crop: f && f.crop }; } }
    const far = ftPx() < 2.4;
    focus = far ? null : over;
    document.body.classList.toggle('co-focus', !!focus);
    // 1. garden names
    const gs = [...gardens.values()].sort((a, b) => b.beds.length - a.beds.length);
    for (const G of gs) {
      if (G === focus) continue;
      const b = G.box; if (b.r < 0 || b.l > W || b.b < 0 || b.t > Hh) continue;
      const w = mw(G.name);
      for (const [x, y] of [[b.l + 2, b.t - 9], [b.l + 2, b.b + 10]]) {
        const bx = { l: x - 2, r: x + w + 2, t: y - 7, b: y + 7 };
        if (bx.l < 2 || bx.r > W - 2 || bx.t < 2 || bx.b > Hh - 2) continue;
        if (bedBoxes.some(o => hit(bx, o, 1)) || kept.some(o => hit(bx, o, 6))) continue;
        kept.push(bx); s += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" dominant-baseline="central" fill="${INK}" stroke="${PAPER}" stroke-width="4">${esc(G.name)}</text>`; break;
      }
    }
    // 2. names inside, where they fit whole and level
    const inside = new Set();
    for (const G of gardens.values()) {
      for (const it of items(G)) {
        if (it.kind !== 'beds' || it.empty) continue;
        const u = union(it.beds), w = u.r - u.l, h = u.b - u.t, single = it.beds.length === 1 ? it.beds[0].box : null;
        if (!single && it.beds.some(b => b.box.w < 4)) continue;
        const name = it.crop + (it.beds.length > 1 ? ` ×${it.beds.length}` : ''), full = it.variety ? `${name}  ${it.variety}` : name;
        const fits = t => mw(t) + 12 <= w && h >= 20;
        const t = fits(full) && (ftPx() >= 9 || G === focus) ? full : fits(name) ? name : null;
        if (!t) continue;
        const cx = (u.l + u.r) / 2, cy = (u.t + u.b) / 2, dark = lum(it.fill) > 0.3;
        s += `<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${dark ? INK : '#fff'}" stroke="${dark ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.25)'}" stroke-width="3">${esc(t)}</text>`;
        it.beds.forEach(b => inside.add(b));
      }
    }
    // 3. the garden pointed at: its other lines beside it
    if (focus) s += boundary(focus, inside, W, Hh);
    // 4. far out: a lens round the pointer
    else if (far && pointer) s += lens(gardens, W, Hh);
    ov.innerHTML = s;
  }
  function boundary(G, inside, W, Hh) {
    const its = items(G).filter(it => it.kind === 'cells' || it.beds.some(b => !inside.has(b)));
    if (!its.length) return '';
    NUMW = Math.max(0, ...its.filter(it => it.num).map(it => mw(it.num, 600, 11)));
    let right = true; const b = G.box, need = Math.max(...its.map(widthOf)) + 40, RS = 4, MAX = 12;
    let s = '';
    const ups = its.filter(it => it.kind === 'beds' && it.up), side = its.filter(it => !(it.kind === 'beds' && it.up));
    const rows = [];
    right = W - b.r >= need || W - b.r >= b.l;
    const n0 = Math.min(ups.length, MAX);
    let colX = right ? b.r + 14 + n0 * RS + 10 : b.l - 14 - n0 * RS - 10;
    if (n0) {
      // each line rises from its beds to a rail, runs out past the garden, and turns down to its row: nested, so none cross
      // the rails go where nothing else stands: above the garden unless another garden or the edge is there
      const room = (y0, y1) => y0 > 0 && y1 < Hh && ![...GARDENS.values()].some(o => o !== G && o.box.r > b.l && o.box.l < b.r && o.box.b > y0 && o.box.t < y1);
      const upOK = room(b.t - n0 * RS - 16, b.t - 1), downOK = room(b.b + 1, b.b + n0 * RS + 16), above = upOK || !downOK;
      // under the garden the list reads 1 first only from its left side
      if (!above && b.l >= need) { right = false; colX = b.l - 14 - n0 * RS - 10; }
      const ord = ups.slice(0, n0).map(it => ({ it, ends: it.beds.map(x => [x.box.cx, above ? x.box.t : x.box.b]) })).map(o => ({ ...o, x: o.ends.reduce((a, p) => a + p[0], 0) / o.ends.length })).sort((p, q) => right ? q.x - p.x : p.x - q.x);
      const edge = above ? b.t : b.b, dir = above ? -1 : 1, y0 = edge + dir * (8 + (n0 - 1) * RS);
      ord.forEach((o, k) => {
        const ry = edge + dir * (8 + k * RS), tx = right ? b.r + 14 + k * RS : b.l - 14 - k * RS, ly = above ? y0 + (n0 - 1 - k) * LH : y0 - (n0 - 1 - k) * LH;
        let d = ''; const xs = o.ends.map(p => p[0]);
        for (const p of o.ends) d += `M${p[0].toFixed(1)} ${(p[1] + dir).toFixed(1)}V${ry.toFixed(1)}`;
        d += `M${(right ? Math.min(...xs) : Math.max(...xs)).toFixed(1)} ${ry.toFixed(1)}H${tx.toFixed(1)}V${ly.toFixed(1)}H${(right ? colX - 3 : colX + 3).toFixed(1)}`;
        rows.push({ it: o.it, y: ly, d });
      });
      if (!above) rows.reverse();
    }
    if (side.length) {
      const ex = right ? b.r + 8 : b.l - 8, base = rows.length ? Math.max(...rows.map(r => r.y)) + LH : null;
      const anc = side.slice(0, Math.max(0, MAX - rows.length)).map(it => {
        const pts = it.kind === 'cells' ? [it.pts.slice().sort((p, q) => right ? q[0] - p[0] : p[0] - q[0])[0]] : it.beds.map(x => [right ? x.box.r : x.box.l, x.box.cy]);
        return { it, pts, y: pts.reduce((a, p) => a + p[1], 0) / pts.length, dot: it.kind === 'cells' };
      }).sort((p, q) => p.y - q.y);
      // spread to a line apart, each kept as near its own height as it can be
      let start = base !== null ? base : anc.length ? Math.max(8, Math.min(anc[0].y, (b.t + b.b) / 2 - (anc.length - 1) * LH / 2)) : 0;
      for (const a of anc) { a.ly = Math.max(start, a.y); start = a.ly + LH; }
      const cx = right ? colX : colX;
      for (const a of anc) {
        let d = ''; for (const p of a.pts) d += `M${p[0].toFixed(1)} ${p[1].toFixed(1)}H${ex.toFixed(1)}`;
        const my = a.pts.reduce((t, p) => t + p[1], 0) / a.pts.length;
        d += `M${ex.toFixed(1)} ${my.toFixed(1)}L${(right ? cx - 10 : cx + 10).toFixed(1)} ${a.ly.toFixed(1)}H${(right ? cx - 3 : cx + 3).toFixed(1)}`;
        rows.push({ it: a.it, y: a.ly, d, dot: a.dot && a.pts[0] });
      }
    }
    const more = its.length - rows.length;
    // keep the column on the screen: slide it, lines and all, if it runs off the foot
    const lo = Math.min(...rows.map(r => r.y)), hi = Math.max(...rows.map(r => r.y)) + (more > 0 ? LH : 0), shift = hi > Hh - 60 ? Math.max(-lo + 10, Hh - 60 - hi) : 0;
    const pw = Math.max(...rows.map(r => widthOf(r.it))) + 28;
    { const top = lo + shift - LH / 2 - 4, bot = hi + shift + LH / 2 + 4 - (more > 0 ? 0 : 0);
      s += `<rect x="${(right ? colX - 8 : colX - pw + 8).toFixed(1)}" y="${top.toFixed(1)}" width="${pw.toFixed(1)}" height="${(bot - top).toFixed(1)}" rx="8" fill="rgba(250,251,249,.94)" style="filter:drop-shadow(0 2px 6px rgba(0,0,0,.18))"/>`;
      s += `<rect x="${(right ? colX - 8 : colX - pw + 8).toFixed(1)}" y="${(top - LH - 2).toFixed(1)}" width="${pw.toFixed(1)}" height="${LH + 6}" rx="8" fill="rgba(250,251,249,.94)"/><text x="${(right ? colX : colX - pw + 16).toFixed(1)}" y="${(top - LH / 2 + 1).toFixed(1)}" dominant-baseline="central" fill="#d04510" stroke="none">${esc(G.name)}</text>`; }
    for (const r of rows) {
      const y = r.y + shift, d = shift ? r.d.replace(/V([-\d.]+)H([-\d.]+)$/, (m0, v, h) => `V${(+v + shift).toFixed(1)}H${h}`).replace(/L([-\d.]+) ([-\d.]+)H([-\d.]+)$/, (m0, x, yy, h) => `L${x} ${(+yy + shift).toFixed(1)}H${h}`) : r.d;
      s += `<path d="${d}" fill="none" stroke="rgba(8,18,14,.45)" stroke-width="2.6" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="1" stroke-linejoin="round"/>`;
      if (r.dot) s += `<circle cx="${r.dot[0].toFixed(1)}" cy="${r.dot[1].toFixed(1)}" r="2" fill="${INK}"/>`;
      s += row(r.it, right ? colX : colX - pw + 18, y, 'start').svg;
    }
    NUMW = 0;
    if (more > 0) s += `<text x="${(right ? colX : colX - pw + 18).toFixed(1)}" y="${(hi + shift).toFixed(1)}" dominant-baseline="central" class="lt" fill="${INK2}" stroke="${PAPER}" stroke-width="4">and ${more} more: open the garden</text>`;
    return s;
  }
  function lens(gardens, W, Hh) {
    const R = 44, P = pointer, found = [];
    for (const G of gardens.values()) for (const it of items(G)) {
      if (it.kind === 'cells') { const pts = it.pts.filter(p => Math.hypot(p[0] - P.x, p[1] - P.y) <= R); if (pts.length) { const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]); found.push({ it: { ...it, count: it.count }, at: c, G }); } continue; }
      if (it.empty) continue;
      const pts = it.beds.map(b => [Math.max(b.box.l, Math.min(P.x, b.box.r)), Math.max(b.box.t, Math.min(P.y, b.box.b))]).filter(p => Math.hypot(p[0] - P.x, p[1] - P.y) <= R);
      if (pts.length) found.push({ it, at: pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]), G });
    }
    let s = `<circle cx="${P.x}" cy="${P.y}" r="${R}" fill="rgba(255,255,255,.08)" stroke="${INK}" stroke-opacity=".35" stroke-width="1"/>`;
    if (!found.length) return s;
    const MAXS = 7, L = found.filter(f => f.at[0] < P.x).sort((a, b) => a.at[1] - b.at[1]), Rt = found.filter(f => f.at[0] >= P.x).sort((a, b) => a.at[1] - b.at[1]);
    const place = (list, right) => {
      const shown = list.slice(0, MAXS), x = right ? P.x + R + 22 : P.x - R - 22, top = P.y - (shown.length - 1) * LH / 2;
      shown.forEach((f, k) => {
        const y = top + k * LH, it = f.G && f.it.kind === 'beds' && !f.it.num ? f.it : f.it;
        s += `<path d="M${f.at[0].toFixed(1)} ${f.at[1].toFixed(1)}L${(right ? x - 10 : x + 10).toFixed(1)} ${y.toFixed(1)}H${(right ? x - 3 : x + 3).toFixed(1)}" fill="none" stroke="${LINE}" stroke-width="1"/><circle cx="${f.at[0].toFixed(1)}" cy="${f.at[1].toFixed(1)}" r="1.8" fill="${INK}"/>`;
        s += row(it, x, y, right ? 'start' : 'end').svg;
      });
      if (list.length > MAXS) s += `<text x="${x}" y="${(top + MAXS * LH).toFixed(1)}" text-anchor="${right ? 'start' : 'end'}" dominant-baseline="central" class="lt" fill="${INK2}" stroke="${PAPER}" stroke-width="4">and ${list.length - MAXS} more</text>`;
    };
    place(L, false); place(Rt, true);
    return s;
  }
  const later = () => { if (!raf) raf = requestAnimationFrame(paint); };
  const onMove = e => { const M = map.getBoundingClientRect(); pointer = { x: e.clientX - M.left, y: e.clientY - M.top }; later(); };
  const onLeave = () => { pointer = null; later(); };
  map.addEventListener('pointermove', onMove);
  map.addEventListener('pointerleave', onLeave);
  const mo = new MutationObserver(later);
  mo.observe($('mapWorld'), { attributes: true, attributeFilter: ['transform'] });
  mo.observe($('mapBeds'), { childList: true, subtree: true });
  mo.observe(document.body, { attributes: true, attributeFilter: ['data-layout', 'data-view'] });
  const lt = $('mapLabelToggle'); if (lt) mo.observe(lt, { attributes: true, attributeFilter: ['aria-pressed'] });
  addEventListener('resize', later);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(later);
  later();
  root.LRFCallouts = {
    off() { document.body.classList.remove('co-focus'); map.removeEventListener('pointermove', onMove); map.removeEventListener('pointerleave', onLeave); mo.disconnect(); removeEventListener('resize', later); ov.remove(); css.remove(); document.body.classList.remove('callouts'); delete root.LRFCallouts; },
    paint
  };
})();
