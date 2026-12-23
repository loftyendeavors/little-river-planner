/* Scout next: a drawing of the two halves (Dec 22, 2026). Every bed, date and count is the planner's own; nothing goes to an AI. */
(function (root) {
  'use strict';
  const A = root.LRFApp, E = root.LRFEngine, M = root.LRFMap, Geo = root.LRFMapGeo, Lib = root.LRFLibrary, PH = root.SN_PH || {}, h = root.LRFUI.h;
  const $ = id => document.getElementById(id), phone = () => innerWidth <= 700, eng = () => A.state.engine, plan = () => A.state.plan;
  const day = d => (d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''), n0 = v => Math.round(v).toLocaleString('en-US'), many = (n, one, more) => `${n0(n)} ${n === 1 ? one : more || one + 's'}`;
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstChild; };
  const X = () => svg('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>');
  const crestSvg = () => { const c = document.querySelector('#pmark svg').cloneNode(true); c.removeAttribute('width'); c.removeAttribute('height'); return c; };
  const S = root.SN = { open: false, step: 'farm', farm: { name: '', last: '', first: '', year: root.LRFPlanIO.seasonYear() }, place: null, crops: [], share: {}, find: '', turns: [], subj: null, intent: null, undo: null };
  const box = h('aside.sn', { hidden: true, 'aria-label': 'Scout' }), cover = h('div', { id: 'snCover', hidden: true });
  document.body.append(cover, box);
  const pic = (c, cls = '') => { const u = PH[c.id]; return u ? h('img.sn-pic' + cls, { src: u, alt: '' }) : h('span.sn-pic' + cls, { style: { background: E.shade ? eng().cropColor(c) + '55' : '#dfe6e1' } }, c.name[0]); };
  const key = (text, fn, cls = '', o = {}) => h('button.sn-key' + cls, { type: 'button', onclick: fn, ...o }, text);
  const go = step => { S.step = step; draw(); };

  // ── pictures ──
  const yr = () => (A.isSample() ? S.farm.year : A.planYear()), at = d => { const y0 = new Date(yr(), 0, 1), y1 = new Date(yr() + 1, 0, 1); return Math.max(0, Math.min(100, ((d - y0) / (y1 - y0)) * 100)); };
  const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), months = every => MON.map((m, i) => (i % every ? null : h('span.m', { style: { left: at(new Date(yr(), i, 15)) + '%' } }, m)));
  function bar(r, tall, now) {
    const c = eng().cropColor(r.c), seg = (a, b, css, cls = '') => (a && b && b > a ? h('i' + cls, { style: { left: at(a) + '%', width: Math.max(0.6, at(b) - at(a)) + '%', background: c, ...css } }) : null);
    return h('div.sn-bar' + (tall ? '.tall' : ''), seg(r.sow, r.field, {}, '.line'), seg(r.field, r.first, { opacity: 0.4 }), seg(r.first, r.last, {}), now && now.getFullYear() === yr() ? h('i.now', { style: { left: at(now) + '%' } }) : null, tall ? months(phone() ? 2 : 1) : null);
  }
  const meter = (have, need) => h('div.sn-meter', { role: 'img', 'aria-label': `${n0(have)} of ${n0(need)}` }, h('i', { style: { width: Math.min(100, (have / need) * 100) + '%' } }));
  const KIND = {
    field: ['Field', 'Open ground', '<rect width="96" height="64" fill="#cfe0ee"/><path d="M0 26q24-10 48-4t48-4v46H0z" fill="#9dbb84"/><path d="M8 64 38 28M34 64l12-36M62 64 54 28M88 64 62 28" stroke="#7a5c40" stroke-width="5"/>'],
    tunnel: ['Unheated tunnel', 'Covered, no heat', '<rect width="96" height="64" fill="#cfe0ee"/><path d="M0 46h96v18H0z" fill="#9dbb84"/><path d="M18 54V38a20 20 0 0 1 40 0v16z" fill="#fff" stroke="#8b9a91" stroke-width="2"/><path d="M38 18h26a20 20 0 0 1 20 20v16H58" fill="#f3f7f4" stroke="#8b9a91" stroke-width="2"/><path d="M30 54V40h16v14" fill="#9dbb84"/>'],
    greenhouse: ['Heated greenhouse', 'Heat when it is cold', '<rect width="96" height="64" fill="#cfe0ee"/><path d="M0 48h96v16H0z" fill="#9dbb84"/><path d="M14 54V32l22-14 22 14v22z" fill="#fff" stroke="#8b9a91" stroke-width="2"/><path d="M36 18h26l22 14v22H58" fill="#f3f7f4" stroke="#8b9a91" stroke-width="2"/><path d="M36 48c-7-4-4-9 0-14 4 5 7 10 0 14z" fill="#e4521b"/>'],
  };
  const kindPic = t => svg(`<svg viewBox="0 0 96 64" aria-hidden="true">${KIND[t][2]}</svg>`);

  // ── the garden, before it is kept ──
  const NS = 'http://www.w3.org/2000/svg', el = (t, a, ...kids) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a || {})) e.setAttribute(k, v); e.append(...kids.filter(k => k != null)); return e; };
  let ghost = null, raf = 0, last = '';
  const px = () => 1 / M.feetPerPx(), size = p => ({ W: p.n * p.w + (p.n - 1) * p.path, L: p.l });
  const bedsOf = p => { const k = px(), s = size(p), a = (p.rot * Math.PI) / 180; return Array.from({ length: p.n }, (_, i) => { const u = (-s.W / 2 + p.w / 2 + i * (p.w + p.path)) * k; return { x: p.x + u * Math.cos(a), y: p.y + u * Math.sin(a) }; }); };
  function free() { const r = $('map').getBoundingClientRect(), right = phone() ? r.right : Math.min(r.right, box.getBoundingClientRect().left); return { cx: (r.left + right) / 2, cy: (Math.max(r.top, 74) + r.bottom) / 2, w: right - r.left, h: r.bottom - Math.max(r.top, 74) }; }
  function aim(first) {
    const p = S.place; if (!p) return;
    const solid = plan().beds.map(b => M.shapeOf(b.id)).filter(Boolean);
    if (p.moved) return;
    if (solid.length) { const k = px(), x1 = Math.max(...solid.map(s => s.x + s.W / 2)), y0 = Math.min(...solid.map(s => s.y - s.L / 2)); p.x = x1 + (20 + size(p).W / 2) * k; p.y = y0 + (p.l / 2) * k; }
    else if (first || !p.x) { const f = free(); [p.x, p.y] = M.toWorld(f.cx, f.cy); }
  }
  /** Bring the farm, and the garden not yet kept, into the part of the map Scout leaves free. One turn of the wheel about the right point does it. */
  function frame() {
    if (phone() || !S.open) return;
    const on = !S.place && S.step === 'farmview' && A.state.sel && S.subj?.b, k = px(), solid = plan().beds.filter(b => !on || b.gardenId === on.gardenId).map(b => M.shapeOf(b.id)).filter(Boolean).map(s => ({ x: s.x, y: s.y, W: s.W, L: s.L, rot: s.rot || 0 }));
    if (S.place) { const s = size(S.place); solid.push({ x: S.place.x, y: S.place.y, W: s.W * k, L: s.L * k, rot: S.place.rot }); }
    if (!solid.length) return;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const s of solid) { const a = (s.rot * Math.PI) / 180, w = Math.abs(s.W * Math.cos(a)) + Math.abs(s.L * Math.sin(a)), l = Math.abs(s.W * Math.sin(a)) + Math.abs(s.L * Math.cos(a)); x0 = Math.min(x0, s.x - w / 2); x1 = Math.max(x1, s.x + w / 2); y0 = Math.min(y0, s.y - l / 2); y1 = Math.max(y1, s.y + l / 2); }
    const f = free(), r = $('map').getBoundingClientRect(), v = M.view(); let z = Math.min((f.w * 0.72) / (x1 - x0), (f.h * 0.66) / (y1 - y0), (on ? 5 : 9) / k); if (Math.abs(z / v.z - 1) < 0.03) z = v.z * 0.97;
    const q = z / v.z, X = f.cx - r.left - ((x0 + x1) / 2) * z, Y = f.cy - r.top - ((y0 + y1) / 2) * z;
    $('map').dispatchEvent(new WheelEvent('wheel', { clientX: r.left + (X - v.x * q) / (1 - q), clientY: r.top + (Y - v.y * q) / (1 - q), deltaY: -Math.log(q) / 0.01, ctrlKey: true, bubbles: true, cancelable: true }));
  }
  function paint() {
    raf = requestAnimationFrame(paint);
    const on = S.open && !phone() && ((S.step === 'size' && S.place) || S.step === 'plan'); if (!on) { ghost?.replaceChildren(); last = ''; return; }
    if (!ghost) { ghost = el('svg', { id: 'snGhost' }); $('mapView').append(ghost); }
    const v = M.view(), now = JSON.stringify([v, S.place, S.step, S.draft && S.draft.map(d => d.beds)]); if (now === last) return; last = now;
    if (S.step === 'plan') {
      ghost.replaceChildren(...S.draft.flatMap(d => d.beds.map(id => { const s = M.shapeOf(id), [x, y] = M.toScreen(s.x, s.y); return el('g', { transform: `translate(${x} ${y}) rotate(${s.rot || 0})` }, el('rect', { x: (-s.W / 2) * v.z, y: (-s.L / 2) * v.z, width: s.W * v.z, height: s.L * v.z, rx: 4, fill: eng().cropColor(d.c), opacity: 0.82 }), el('text', { 'text-anchor': 'middle', transform: `rotate(${s.L > s.W ? -90 : 0})`, y: 4, style: 'fill:#fff;font-size:11px' }, d.c.name)); })));
      return;
    }
    const p = S.place, s = size(p), k = px() * v.z, [x, y] = M.toScreen(p.x, p.y), W = s.W * k, L = s.L * k, pad = 12;
    const kids = [el('rect', { class: 'grab', x: -W / 2 - pad, y: -L / 2 - pad, width: W + 2 * pad, height: L + 2 * pad, rx: 12, fill: '#fff', 'fill-opacity': 0.72, stroke: '#e4521b', 'stroke-width': 2 })];
    for (let i = 0; i < p.n; i++) kids.push(el('rect', { x: -W / 2 + i * (p.w + p.path) * k, y: -L / 2, width: p.w * k, height: L, rx: Math.min(4, p.w * k * 0.2), fill: '#e3d3bf', stroke: '#b99f80', 'stroke-width': 1, 'pointer-events': 'none' }));
    const flat = el('g', { transform: `rotate(${-p.rot})` });
    kids.push(el('line', { x1: 0, x2: 0, y1: -L / 2 - pad, y2: -L / 2 - pad - 28, stroke: '#e4521b', 'stroke-width': 2 }), el('circle', { class: 'turn', cx: 0, cy: -L / 2 - pad - 28, r: 9, fill: '#fff', stroke: '#e4521b', 'stroke-width': 3 }),
      el('text', { 'text-anchor': 'middle', x: 0, y: L / 2 + pad + 20 }, `${+s.W.toFixed(1)} ft`), el('text', { 'text-anchor': 'middle', transform: `translate(${-W / 2 - pad - 12} 0) rotate(-90)` }, `${p.l} ft`), flat);
    ghost.replaceChildren(el('g', { transform: `translate(${x} ${y}) rotate(${p.rot})` }, ...kids));
    ghost.querySelector('.grab').onpointerdown = e => drag(e, (a, b) => { const [x0, y0] = M.toWorld(a.clientX, a.clientY), [x1, y1] = M.toWorld(b.clientX, b.clientY); p.x = from.x + x1 - x0; p.y = from.y + y1 - y0; p.moved = true; });
    ghost.querySelector('.turn').onpointerdown = e => drag(e, (a, b) => { const r = $('map').getBoundingClientRect(), [cx, cy] = M.toScreen(p.x, p.y); let t = (Math.atan2(b.clientX - r.left - cx, -(b.clientY - r.top - cy)) * 180) / Math.PI; p.rot = Math.abs(((t + 540) % 90) - 0) < 4 ? Math.round(t / 90) * 90 : Math.round(t); p.moved = true; });
  }
  let from = null;
  function drag(e, fn) { e.preventDefault(); e.stopPropagation(); from = { ...S.place }; const mv = b => fn(e, b), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); frame(); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); }
  function plot(p) {   // the same garden, small, where there is no room for the map
    const s = size(p), k = Math.min(300 / s.W, 128 / s.L), g = el('svg', { class: 'sn-plot', viewBox: '0 0 360 168', 'aria-hidden': 'true' });
    g.append(el('rect', { x: 180 - (s.W * k) / 2 - 8, y: 84 - (s.L * k) / 2 - 8, width: s.W * k + 16, height: s.L * k + 16, rx: 8, fill: '#fff', opacity: 0.75 })); for (let i = 0; i < p.n; i++) g.append(el('rect', { x: 180 - (s.W * k) / 2 + i * (p.w + p.path) * k, y: 84 - (s.L * k) / 2, width: p.w * k, height: s.L * k, rx: 2, fill: '#e3d3bf', stroke: '#b99f80' })); return g;
  }

  // ── setting a farm up ──
  const ORDER = ['farm', 'kind', 'size', 'more', 'crops', 'plan', 'done'], stage = { farm: 1, kind: 2, size: 2, more: 2, crops: 3, plan: 4, done: 4 };
  const FIRST = ['tomato', 'tomato_cherry', 'pepper', 'cucumber', 'lettuce_head', 'kale', 'carrot', 'radish', 'basil', 'bean_bush', 'onion', 'potato'];
  const sold = () => { const f = eng().crops, c = typeof f === 'function' ? f() : f, l = Array.isArray(c) ? c : c instanceof Map ? [...c.values()] : Object.values(c); return l.filter(x => x && x.name && !/Microgreens|Cover/.test(x.family || '') && !eng().isPerennial(x)); };
  const cropOf = id => eng().crop(id), openBeds = () => plan().beds.filter(b => b.active !== false && eng().isSoilBed(b) && !plan().plantings.some(p => p.bedId === b.id));
  function firstDay(c, b) { const e = eng(), y = A.planYear(); let d = null; try { d = e.firstFieldDate(c, b, y); } catch {} return d || E.s2d(`${y}-${e.fieldSeasonFor(c) === 'warm' ? plan().settings.firstWarmField : plan().settings.firstCoolField}`); }
  function allot() {
    const warm = c => (c.frostTender ? 0 : 1), cover = b => (eng().gardenOf(b).type === 'field' ? 1 : 0), beds = openBeds().sort((a, b) => cover(a) - cover(b)), all = S.crops.map(cropOf).sort((a, b) => warm(a) - warm(b)), even = Math.max(1, Math.floor(beds.length / Math.max(1, all.length))); let i = 0;
    S.draft = all.map(c => { const n = Math.min(S.share[c.id] ?? even, beds.length - i), mine = beds.slice(i, i + n); i += n; const b = mine[0]; if (!b) return { c, beds: [], r: null };
      const made = mine.map(x => { const res = A.preview({ cropId: c.id }, { bedId: x.id, date: firstDay(c, x) }); return res && res.state !== 'blocked' ? res.p : null; }).filter(Boolean); return { c, beds: mine.map(x => x.id), plants: made, r: made[0] ? eng().calc(made[0]) : null }; });
    S.left = beds.length - i;
  }
  const step = (label, k, unit, o = {}) => { const p = S.place, set = v => { p[k] = Math.max(o.min || 1, Math.min(o.max || 300, Math.round(v * 2) / 2 || o.min || 1)); aim(); if (!root.SN_STILL) frame(); draw(); };
    return h('div.sn-step', h('span', label), h('div.sn-pm', h('button', { type: 'button', 'aria-label': `Less: ${label}`, onclick: () => set(p[k] - (o.by || 1)) }, '−'), h('input', { type: 'number', inputmode: 'decimal', value: p[k], 'aria-label': label, onchange: e => set(+e.target.value) }), h('button', { type: 'button', 'aria-label': `More: ${label}`, onclick: () => set(p[k] + (o.by || 1)) }, '+')), h('span.sn-unit', { style: { flex: 'none' } }, unit)); };
  const setup = {
    farm() {
      const f = S.farm, md = v => v.slice(5), strip = () => { const a = f.last && new Date(f.last + 'T12:00'), b = f.first && new Date(f.first + 'T12:00'), ok = a && b && b > a; return h('div.sn-season', ok ? h('div.free', { style: { left: at(a) + '%', width: at(b) - at(a) + '%' } }, `${Math.round((b - a) / 864e5)} days without frost`) : h('div.none', 'Your season draws itself here'), months(phone() ? 2 : 1)); };
      const name = h('input.sn-in', { value: f.name, placeholder: 'Hollow Oak Farm', 'aria-label': 'Farm name', oninput: e => { f.name = e.target.value; ready(); } }), dt = k => h('input.sn-in', { type: 'date', value: f[k], 'aria-label': k === 'last' ? 'Last spring frost' : 'First fall frost', onchange: e => { f[k] = e.target.value; const s = box.querySelector('.sn-season'); s.replaceWith(strip()); ready(); } });
      const check = () => A.startPlanCheck({ farm: f.name, year: f.year, frostLast: md(f.last), frostFirst: md(f.first) }), next = key('Next', async () => { const ok = await A.startPlan({ farm: f.name, year: f.year, frostLast: md(f.last), frostFirst: md(f.first) }); if (ok) go('kind'); }, '.ink'), why = h('p.d', { role: 'status' });
      const ready = () => { const c = check(); next.disabled = !c.ok; why.textContent = !c.ok && f.name && f.last && f.first ? c.why : 'Your extension office lists both.'; }; ready();
      return { title: null, body: [h('h2', 'Let’s set up your farm'), h('label.sn-f', 'What is it called?', name), h('div.sn-two', h('label.sn-f', 'Last spring frost', dt('last')), h('label.sn-f', 'First fall frost', dt('first'))), strip(), why], foot: [key('I have a plan already', () => { close(); }, '.quiet'), h('span.g'), next] };
    },
    kind: () => ({ body: [h('h2', plan().gardens.length ? 'And the next one?' : 'Where do you grow?'), h('p.d', plan().gardens.length ? '' : 'Start with one. You can add the rest after.'), h('div.sn-kinds', ['field', 'tunnel', 'greenhouse'].map(t => h('button.sn-kind', { type: 'button', onclick: () => { const same = plan().gardens.filter(g => g.type === t).length; S.place = { type: t, name: `${t === 'field' ? 'Field' : t === 'tunnel' ? 'Tunnel' : 'Greenhouse'} ${same + 1}`, n: t === 'field' ? 8 : 4, l: 50, w: 4, path: 2, rot: 0 }; go('size'); aim(true); frame(); } }, kindPic(t), h('span', h('b', KIND[t][0]), h('span.d', KIND[t][1])))))], foot: plan().gardens.length ? [key('Back', () => go('more'), '.quiet')] : null }),
    size() {
      const p = S.place, sq = p.n * p.l * p.w;
      return { body: [h('h2', 'How many beds, and how big?'), plot(p), h('label.sn-f', 'Name', h('input.sn-in', { value: p.name, onchange: e => { p.name = e.target.value.trim() || p.name; } })), h('div.sn-rows', step('Beds', 'n', '', { max: 60 }), step('Bed length', 'l', 'ft', { by: 5, min: 4 }), step('Bed width', 'w', 'ft', { by: 0.5 }), step('Path between', 'path', 'ft', { by: 0.5, min: 0.5 })), h('div.sn-sum', h('b', `${many(p.n, 'bed')} · ${n0(sq)} sq ft`), h('span.d', phone() ? 'Say where it lies on the map later, at a computer.' : 'Drag it to where it lies. Turn it by the round handle.'))],
        foot: [key('Back', () => { S.place = null; go('kind'); }, '.quiet'), h('span.g'), key(`Keep ${p.name}`, keep, '.ink')] };
    },
    more() { const g = plan().gardens, beds = plan().beds.length; return { body: [h('h2', `${g.at(-1).name} is on the map`), h('p', `${many(g.length, 'garden')}, ${many(beds, 'bed')}.`), h('div.sn-kinds', g.map(x => h('div.sn-kind', { style: { boxShadow: 'none', background: '#eef2ef' } }, kindPic(x.type), h('span', h('b', x.name), h('span.d', many(plan().beds.filter(b => b.gardenId === x.id).length, 'bed'))))))], foot: [key('Undo', () => { A.undo(); go(plan().gardens.length ? 'more' : 'kind'); }, '.quiet'), h('span.g'), key('Add another', () => go('kind')), key('Choose crops', () => go('crops'), '.ink')] }; },
    crops() {
      const q = S.find.trim().toLowerCase(), all = sold(), list = q ? all.filter(c => c.name.toLowerCase().includes(q)) : [...new Set([...FIRST, ...S.crops])].map(cropOf).filter(Boolean), room = openBeds().length;
      const find = h('input.sn-find', { value: S.find, placeholder: `Find any of ${all.length} crops`, 'aria-label': 'Find a crop', oninput: e => { S.find = e.target.value; const at = e.target.selectionStart; draw(); const i = box.querySelector('.sn-find'); i.focus(); i.setSelectionRange(at, at); } });
      return { body: [h('h2', 'What will you grow?'), find, h('div.sn-crops', list.slice(0, 16).map(c => h('button.sn-crop', { type: 'button', 'aria-pressed': String(S.crops.includes(c.id)), onclick: () => { S.crops = S.crops.includes(c.id) ? S.crops.filter(x => x !== c.id) : S.crops.length < room ? [...S.crops, c.id] : S.crops; draw(); } }, pic(c), h('span', c.name))))], foot: [h('span.d', S.crops.length ? `${many(S.crops.length, 'crop')} for ${many(room, 'bed')}` : `${many(room, 'bed')} to fill`), h('span.g'), key('Draw me a plan', () => { S.share = {}; allot(); go('plan'); }, '.ink', { disabled: !S.crops.length })] };
    },
    plan() {
      const ok = S.draft.filter(d => d.r), total = ok.reduce((n, d) => n + d.plants.length, 0);
      return { body: [h('div', h('h2', 'A first plan'), h('p.d', { style: { marginTop: '4px' } }, `${plan().gardens.some(g => g.type !== 'field') ? 'Warm crops go under cover first. ' : ''}Each goes in on the first day your frosts allow. Nothing is in the plan yet.`)), h('div', h('div.sn-mon', months(2)), S.draft.map(d => h('div.sn-row', pic(d.c), h('div.t', h('b', d.c.name), h('div.d', d.r ? `In ${day(d.r.field)}, picking from ${day(d.r.first)}` : 'No bed left')), h('div.sn-pm.small', h('button', { type: 'button', 'aria-label': `Fewer beds of ${d.c.name}`, onclick: () => { S.share = Object.fromEntries(S.draft.map(x => [x.c.id, x.beds.length])); S.share[d.c.id] = Math.max(0, d.beds.length - 1); if (!S.share[d.c.id]) S.crops = S.crops.filter(x => x !== d.c.id); if (!S.crops.length) return go('crops'); allot(); draw(); } }, '−'), h('b', String(d.beds.length)), h('button', { type: 'button', 'aria-label': `More beds of ${d.c.name}`, disabled: !S.left, onclick: () => { S.share = Object.fromEntries(S.draft.map(x => [x.c.id, x.beds.length])); S.share[d.c.id]++; allot(); draw(); } }, '+')), d.r ? h('div.wide', bar(d.r)) : null))), S.left ? h('p.d', `${many(S.left, 'bed')} left open.`) : null], foot: [key('Back', () => go('crops'), '.quiet'), h('span.g'), key(`Plant ${many(total, 'bed')}`, () => { const list = S.draft.flatMap(d => d.plants || []); if (A.addPlantings(list, `Scout: plant ${many(list.length, 'bed')}`)) { S.made = list.length; go('done'); M.repaint(); frame(); } }, '.ink', { disabled: !total })] };
    },
    done() {
      const t = open(), first = t[0], kinds = new Set(plan().plantings.map(p => p.cropId)).size;
      return { body: [h('h2', `${plan().settings.farm} is planted`), h('p', `${many(S.made, 'bed')} of ${many(kinds, 'crop')}, all yours to move.`), h('div', first ? row({ c: first.line.members?.[0]?.r?.c, name: `First job: ${first.title.toLowerCase()}`, why: day(E.s2d(first.due)), act: ['Tasks', () => { close(); A.setView('sow'); }] }) : null, row({ c: cropOf(plan().plantings[0].cropId), name: 'Choose varieties and buy seed', why: `${many(kinds, 'crop')}, no seed counted yet`, act: ['Seeds', () => { close(); A.setView('seeds'); }] }), row({ mark: '+', name: 'Another garden', why: 'A tunnel, a greenhouse, more field', act: ['Add', () => go('kind')] }))], foot: [key('Undo the planting', () => { A.undo(); allot(); go('plan'); }, '.quiet'), h('span.g'), key('Look around', () => { S.step = 'farmview'; close(); }, '.ink')] };
    },
  };
  function keep() {
    const p = S.place; aim(); const k = Geo.turn(p.rot) % 180, gid = A.uid(), g = { id: gid, name: p.name, type: p.type, active: true, order: plan().gardens.length + 1, ...Lib.gardenTypes[p.type], notes: '' }, r2 = v => Math.round(v * 100) / 100;
    const beds = bedsOf(p).map((b, i) => ({ id: A.uid(), bed: String(i + 1), gardenId: gid, type: 'IG', orient: k > 45 && k < 135 ? 'EW' : 'NS', w: p.w, l: p.l, note: '', active: true, px: { x: r2(b.x), y: r2(b.y), rot: r2(Geo.turn(p.rot)) } }));
    if (A.commit(`New garden: ${p.name}`, [{ kind: 'garden', before: null, after: g }, ...beds.map(after => ({ kind: 'bed', before: null, after }))])) { S.place = null; go('more'); frame(); }
  }

  // ── a farm that is running ──
  const today = () => E.s2d(A.today()), open = () => root.LRFSowView.tasks().filter(t => ['open', 'part'].includes(t.state) && t.items().length).sort((a, b) => a.due.localeCompare(b.due));
  const label = b => `${eng().gardenOf(b).name}${/^\d/.test(b.bed) ? ' · ' : ', '}${b.bed}`;
  function row(o) { return h('div.sn-row', o.c ? pic(o.c) : h('span.sn-pic', { style: { background: '#eef2ef' } }, o.mark || ''), h('div.t', h('b', o.name), h('div.d' + (o.late ? '.late' : ''), o.why)), o.act ? key(o.act[0], o.act[1], '.sm') : h('span'), o.pic ? h('div.wide', o.pic) : null); }
  function short() {
    const out = []; for (const r of root.LRFSeedLib.required(eng()).rows) { if (!r.variety) continue; let x = root.LRFFind.river.call('seed_stock', { variety: r.variety.name });
      if (x.status === 'variety' && r.plantings === 1 && r.first) { const lots = A.inventoryNow().lots.filter(l => l.key === 'v:' + r.variety.id && l.usable && l.unit === r.unit), have = lots.reduce((q, l) => q + l.quantity, 0); if (lots.length) x = { status: 'stock', summary: [{ unit: r.unit, onHand: have, next: { day: E.d2s(r.first), need: r.toSow, short: Math.max(0, r.toSow - have) } }] }; }   // two varieties of one name: counted by the row itself
      if (x.status !== 'stock') continue; for (const s of x.summary) if (s.next && s.next.short > 0 && s.unit !== 'g') out.push({ c: r.crop, v: r.variety, ...s.next, have: s.onHand || 0 }); }
    return out.sort((a, b) => String(a.day).localeCompare(String(b.day)));
  }
  function gaps() {
    const out = [], T = today(), y = A.planYear(), a = E.s2d(`${y}-05-15`), z = E.s2d(`${y}-09-15`);
    for (const b of plan().beds) { if (b.active === false || !eng().isSoilBed(b)) continue; const g = eng().gardenOf(b); if (!g || g.active === false) continue; let run = 0, best = 0, from = null, start = null; for (let d = new Date(Math.max(a, T)); d <= z; d = E.addDays(d, 5)) { if (!eng().bedStatus(b, d).crops.length) { if (!run) start = d; run += 5; if (run > best) { best = run; from = start; } } else run = 0; } if (best >= 30) out.push({ b, days: best, from }); }
    return out.sort((p, q) => q.days - p.days);
  }
  /** Plantings the engine says go out before their first safe day: its own warning, with the day it gives. */
  function early(p, r) { const w = (eng().warnings(p, r) || []).find(x => (x.k === 'frost' && /^Goes out/.test(x.t)) || (x.k === 'field' && /planting starts/.test(x.t))), d = w && /(?:planning date|planting starts) (\d{4}-\d\d-\d\d)/.exec(w.t); return d && r.field > today() ? { to: E.s2d(d[1]), days: Math.round((E.s2d(d[1]) - r.field) / 864e5), frost: w.k === 'frost' || /Warm/.test(w.t) } : null; }
  function earlies() { const out = new Map(); for (const p of plan().plantings) { const r = eng().calc(p), e = r && early(p, r); if (!e) continue; const g = eng().gardenOf(r.b || eng().bedOf(p.bedId)), k = `${g.id}|${E.d2s(e.to)}|${E.d2s(r.field)}`, o = out.get(k) || { g, e, r, ps: [], names: new Set() }; o.ps.push(p); o.names.add(r.c.name.replace(/ \(.*/, '').replace(/es$/, '')); out.set(k, o); } return [...out.values()]; }
  /** The bed's own year: what it holds, in the crops' colours, and the ground left open between. */
  function yearbar(b) { const y = A.planYear(), z = d => clamp(((d - new Date(y, 0, 1)) / 864e5 / 365) * 100, 0, 100); return h('div.sn-bar.gap', plan().plantings.filter(p => p.bedId === b.id).map(p => eng().calc(p)).filter(Boolean).map(r => h('i', { style: { left: z(r.field) + '%', width: Math.max(1, z(r.last) - z(r.field)) + '%', background: eng().cropColor(r.c) } }))); }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const openFor = x => (x.days >= 120 ? 'Open all summer' : `${x.days} days from ${day(x.from)}`);
  let cache = null;
  function needs() {
    if (cache && cache.plan === plan()) return cache;
    const T = today(), jobs = open(), late = jobs.filter(t => t.due < A.today()), sh = short(), gp = gaps(), list = [], n = root.LRFPanels.settleCount();
    if (late.length) list.push({ hot: true, late: true, c: late[0].line.members?.[0]?.r?.c, name: `${many(late.length, 'job')} late`, why: `${late[0].title}, due ${day(E.s2d(late[0].due))}`, act: ['Tasks', () => { close(); A.setView('sow'); }] });
    if (n) list.push({ hot: true, late: true, mark: '!', name: `${many(n, 'spot')} to settle on the map`, why: 'Booked twice, or longer than the bed', act: ['Show', () => { close(); root.LRFPanels.showSettle(); }] });
    const rest = []; for (const s of sh) rest.push({ day: s.day, hot: E.s2d(s.day) <= E.addDays(T, 28), c: s.c, name: `${s.v.name}: ${many(s.short, 'seed')} short`, why: `${day(E.s2d(s.day))} needs ${n0(s.need)}, you have ${n0(s.have)}`, pic: meter(s.have, s.need), act: ['Order', () => { close(); A.setView('seeds'); }], from: 'Your seed count and that sowing' });
    for (const o of earlies()) rest.push({ day: E.d2s(o.r.field), hot: o.r.field <= E.addDays(T, 28), c: o.r.c, name: `${many(o.ps.length, `${[...o.names].join(' and ').toLowerCase()} bed`)} ${o.ps.length === 1 ? 'goes' : 'go'} in ${many(o.e.days, 'day')} early`, why: `${o.g.name}, ${day(o.r.field)}. ${o.e.frost ? 'Last frost there' : 'Safe from'} ${day(o.e.to)}`, act: ['Show', () => { A.setView('map'); A.select({ type: 'planting', id: o.ps[0].id }); }] });
    rest.sort((a, b) => a.day.localeCompare(b.day)); list.push(...rest);
    if (gp.length) list.push({ mark: String(gp.length), name: gp.length === 1 ? `${label(gp[0].b)} stands open` : `${gp.length} beds stand open in summer`, why: `Longest: ${label(gp[0].b)}, ${many(gp[0].days, 'day')}`, act: ['Show', () => { close(); A.setView('map'); A.setDate(E.d2s(gp[0].from)); A.select({ type: 'bed', id: gp[0].b.id }); }], from: 'The season as planned' });
    const next = jobs.filter(t => t.due >= A.today()), d0 = next[0]?.due, same = next.filter(t => t.due === d0);
    return (cache = { plan: plan(), list, hot: list.some(x => x.hot), late: late.length, next: same, d0 });
  }
  function lead(k) { if (k.late) return `${many(k.late, 'job')} late. Start there.`; const f = k.next[0]; return `Nothing is late.${f ? ` Next is ${f.title.replace(/^./, c => c.toLowerCase())}, ${day(E.s2d(k.d0))}.` : ''}`; }

  // what is open on screen, and the last few things said
  function seen() { const s = A.state.sel; if (!s) return null; if (s.type === 'planting') { const p = eng().planting(s.id); return p ? subj(p) : null; } if (s.type === 'bed') return bedSubj(eng().bedOf(s.id)); return null; }
  const subj = p => { const r = eng().calc(p), b = eng().bedOf(p.bedId); return { p, r, b, name: `${label(b)} · ${eng().variety(p.varietyId)?.name || r.c.name}` }; };
  function bedSubj(b) { if (!b) return null; const d = A.state.date, ps = plan().plantings.filter(p => p.bedId === b.id).map(p => ({ p, r: eng().calc(p) })).sort((x, y) => x.r.field - y.r.field), now = ps.find(x => x.r.field <= d && x.r.last >= d) || ps.find(x => x.r.field > d) || ps.at(-1); return now ? subj(now.p) : { b, name: label(b) }; }
  const WORDS = { a: 1, one: 1, two: 2, three: 3, four: 4 };
  function read(text) {
    const q = text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').trim(); let on = null;
    const bed = /(?:what about |and |in |on )?(?:the )?([a-z ()-]*?) ?(?:bed )?(\d+)$/.exec(q), nx = /\bnext bed\b/.test(q);
    if (nx && S.subj?.b) { const l = plan().beds.filter(b => b.gardenId === S.subj.b.gardenId).sort((a, b) => a.bed - b.bed); on = bedSubj(l[l.findIndex(b => b.id === S.subj.b.id) + 1]); }
    else if (bed && !/week|day/.test(q) && !/(to|on) [a-z]{3,9} \d+$/.test(q)) { const nm = bed[1].replace(/^(what about|and|in|on|the)\b */g, '').trim(), g = nm ? plan().gardens.find(x => x.name.toLowerCase().replace(/[^a-z0-9 ]/g, '') === nm) : S.subj?.b && eng().gardenOf(S.subj.b); const b = g && plan().beds.find(x => x.gardenId === g.id && String(x.bed) === bed[2]); if (b) on = bedSubj(b); }
    const mv = /(\d+|a|one|two|three|four) (week|day)s? (later|earlier)/.exec(q);
    const MO = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' '), dt = /(?:to|on) ([a-z]{3})[a-z]* (\d{1,2})$/.exec(q);
    const it = dt && MO.includes(dt[1]) ? { to: { m: MO.indexOf(dt[1]), d: +dt[2] } } : mv ? { move: (WORDS[mv[1]] || +mv[1]) * (mv[2] === 'week' ? 7 : 1) * (mv[3] === 'later' ? 1 : -1) } : /seed/.test(q) ? 'seed' : /ready|harvest|pick|when/.test(q) ? 'ready' : /how many|plants\b/.test(q) ? 'plants' : /after|comes next|follow/.test(q) ? 'after' : /whats next|^next|jobs/.test(q) ? 'next' : /need|do first|do next|late|start|order|hello|^hi$|briefing/.test(q) ? 'needs' : /open|empty/.test(q) ? 'gaps' : null;
    return { on, it };
  }
  function answer(it, s) {
    if (it === 'needs') { const k = needs(); return [h('h3', lead(k)), h('div', k.list.slice(0, 3).map(row))]; }
    if (it === 'gaps') { const g = gaps(); return [h('h3', g.length ? `${many(g.length, 'bed')} stand open a month or more this summer` : 'No bed stands open a month this summer.'), h('div', g.slice(0, 4).map(x => row({ mark: String(x.b.bed), pic: plan().plantings.some(p => p.bedId === x.b.id) ? yearbar(x.b) : null, name: eng().gardenOf(x.b).name, why: openFor(x), act: ['Show', () => { A.setView('map'); A.setDate(E.d2s(x.from)); A.select({ type: 'bed', id: x.b.id }); }] })))]; }
    if (it === 'next') { const by = new Map(); for (const t of open()) { const k = t.due + '|' + t.title, o = by.get(k) || { t, n: 0 }; o.n++; by.set(k, o); } const l = [...by.values()].slice(0, 5); return [h('h3', l.length ? `Next is ${day(E.s2d(l[0].t.due))}` : 'No jobs are planned.'), h('div', l.map(o => row({ c: o.t.line?.members?.[0]?.r?.c || o.t.items()[0]?.r?.c, mark: String(o.n), name: o.t.title, why: `${day(E.s2d(o.t.due))}${o.n > 1 ? `, ${o.n} sowings` : ''}` }))), h('div', key('Tasks', () => { close(); A.setView('sow'); }, '.sm'))]; }
    if (!s?.r) return [h('p', s ? `Nothing is planted in ${s.name}.` : 'Press a bed or a crop first, or name one: “Front Field South 4”.')];
    const r = s.r, v = eng().variety(s.p.varietyId), T = today();
    if (it === 'ready') return [h('h3', `First picking ${day(r.first)}, until ${day(r.last)}`), bar(r, true, T), h('p.d', `Goes in ${day(r.field)}${r.sow && r.sow < r.field ? `, sown ${day(r.sow)}` : ''}.`)];
    if (it === 'plants') return [h('h3', `${n0(r.plants || 0)} plants`), h('p.d', `${s.b.l} ft of bed, ${r.c.inRow} in. apart in the row.`)];
    if (it === 'seed') { if (!v) return [h('p', 'No variety is chosen for this planting, so there is no seed to count.')]; const x = short().find(q => q.v.id === v.id), st = root.LRFFind.river.call('seed_stock', { variety: v.name }).summary?.[0]; if (!st) return [h('h3', 'I don’t have a seed count for it'), h('p.d', `${v.name} has no lot on Seeds.`), h('div', key('Add a lot', () => { close(); A.setView('seeds'); }, '.sm'))]; return x ? [h('h3', `Not quite: ${many(x.short, 'seed')} short`), meter(x.have, x.need), h('p.d', `${day(E.s2d(x.day))} needs ${n0(x.need)}. You have ${n0(x.have)}.`), h('div', key('Order sheet', () => { close(); A.setView('seeds'); }, '.sm'))] : [h('h3', 'Yes, enough'), h('p.d', `${n0(st.onHand)} seeds of ${v.name} on hand.`)]; }
    if (it === 'after') { const nx = plan().plantings.filter(p => p.bedId === s.b.id && p.id !== s.p.id).map(p => eng().calc(p)).filter(q => q.field > r.last).sort((a, b) => a.field - b.field)[0]; return nx ? [h('h3', `${nx.c.name}, in ${day(nx.field)}`), bar(nx, true, T), h('p.d', `${Math.round((nx.field - r.last) / 864e5)} days after the last picking.`)] : [h('h3', 'Nothing yet'), h('p.d', `The bed is free from ${day(E.addDays(r.last, 1))}.`)]; }
    if (it?.move || it?.to) {
      const to = it.to ? new Date(it.to.y || r.field.getFullYear(), it.to.m, it.to.d) : E.addDays(E.s2d(s.p.date), it.move); it = { move: Math.round((to - E.s2d(s.p.date)) / 864e5) }; if (!it.move) return [h('h3', `It goes in ${day(to)} already`)];
      const res = A.preview({ plantingId: s.p.id }, { bedId: s.p.bedId, date: to, noSwap: true });
      if (!res || res.state === 'blocked') return [h('h3', 'It does not fit there'), h('p.d', (res && res.text) || '')];
      const q = eng().calc(res.p), line = (l, a, b) => [h('span', l), h('s', day(a)), h('span', '→'), h('b', day(b))];
      const nb = h('p.d', 'Nothing changes until you press.'), act = h('div.sn-pills', key('Move it', () => { if (A.place({ plantingId: s.p.id }, s.p.bedId, to, { noSwap: true })) { nb.hidden = true; const n = eng().planting(s.p.id); S.subj = subj(n); cache = null; setTimeout(draw); act.replaceChildren(h('b', { style: { alignSelf: 'center' } }, 'Moved.'), key('Undo', () => { A.undo(); S.subj = subj(eng().planting(s.p.id)); cache = null; act.replaceChildren(h('b', 'Put back.')); draw(); }, '.sm')); chip(); } }, '.ink.sm'), key('Leave it', () => { S.turns.pop(); draw(); }, '.quiet.sm'));
      return [h('h3', `${Math.abs(it.move) % 7 ? many(Math.abs(it.move), 'day') : many(Math.abs(it.move) / 7, 'week')} ${it.move > 0 ? 'later' : 'earlier'}`), h('div', bar(r), h('div', { style: { height: '4px' } }), bar(q)), h('div.sn-chg', line('Goes in', r.field, q.field), line('First picking', r.first, q.first), line('Last picking', r.last, q.last)), act, nb];
    }
    return null;
  }
  const RESTS = { needs: 'Seed counts, jobs and the season as planned', gaps: 'The season as planned', ready: 'This planting’s own dates', plants: 'This planting’s spacing', seed: 'Your seed count and that sowing', after: 'The plan for this bed' };
  function say(text) {
    const { on, it } = read(text), subject = on || S.subj || seen(); S.subj = subject;
    const kind = it || (on && S.intent) || (on ? 'ready' : null); let body = kind ? answer(kind, S.subj) : null;
    if (kind && kind !== 'needs' && kind !== 'gaps' && kind !== 'next' && typeof kind === 'string') S.intent = kind;
    if (!body) body = [h('p', 'The planner can’t settle that by itself, so it goes to Scout’s AI. The AI is not connected in this drawing.')];
    S.turns = [...S.turns.map(t => ({ ...t, shut: true })), { q: text, body, rests: kind ? (RESTS[kind] || '') : '' }].slice(-4); if (on?.p && A.state.view === 'map' && !phone()) A.select({ type: 'planting', id: on.p.id });   // what is talked about is what is open
    draw(true);
  }
  function chip() { const c = box.querySelector('.sn-about'), n = about(); if (c && n) c.replaceWith(n); }
  function about() { const s = S.subj; return s ? h('div.sn-about', h('i', { style: { background: s.r ? eng().cropColor(s.r.c) : '#c5d1c9' } }), h('b', s.name), h('button', { type: 'button', 'aria-label': 'Not about this', onclick: () => { S.subj = null; S.intent = null; if (A.state.sel) A.select(null); draw(); } }, X())) : null; }
  function farmview() {
    const now = seen(); if (now && !S.turns.length) S.subj = now; const s = S.subj, k = needs(), soon = s?.r && early(s.p, s.r), pills = s?.r ? ['When is it ready?', 'Enough seed?', 'What comes after?', soon ? `Move to ${day(soon.to)}` : 'A week later'] : S.turns.length ? ['What needs me?', 'Which beds are open?'] : ['Which beds are open?', 'What’s next?'];
    const talk = S.turns.map(t => t.shut ? h('button.sn-was', { type: 'button', onclick: () => { t.shut = false; draw(); } }, h('span', t.q), '›') : h('div.sn-turn', h('div.sn-said', t.q), h('div', { style: { display: 'grid', gap: '12px' } }, t.body), t.rests ? h('div.sn-rest', t.rests) : null));
    const input = h('input.sn-find', { placeholder: s ? 'Ask, or say what to change' : 'Ask Scout', 'aria-label': 'Ask Scout', enterkeyhint: 'send', onkeydown: e => { if (e.key === 'Enter' && e.target.value.trim()) say(e.target.value.trim()); } });
    const asked = S.turns.at(-1)?.q.toLowerCase(); return { body: [...(S.turns.length ? talk : s ? [h('h3', s.r ? `${s.r.c.name}, ${s.r.field > today() ? `in ${day(s.r.field)}` : `in since ${day(s.r.field)}`}` : 'Nothing planted here'), s.r ? bar(s.r, true, today()) : null, soon ? row({ mark: '!', late: true, name: `${many(soon.days, 'day')} early`, why: soon.frost ? `Last frost in ${eng().gardenOf(s.b).name} is ${day(soon.to)}` : `Safe there from ${day(soon.to)}` }) : null] : [h('h3', lead(k)), h('div', k.list.slice(0, 3).map(row)), k.list.length > 3 ? h('p.d', `${k.list.length - 3} more, all later.`) : null]), h('div.sn-pills', pills.filter(p => p.toLowerCase() !== asked).map(p => h('button.sn-pill', { type: 'button', onclick: () => say(p) }, p)))], ask: input };
  }

  function draw(end) {
    const running = !A.isSample() && plan().plantings.length && !['done', 'kind', 'size', 'more', 'crops', 'plan'].includes(S.step), hold = box.querySelector('.sn-body')?.scrollTop || 0;
    const v = running ? farmview() : setup[S.step](), n = running ? 0 : stage[S.step], k = running ? needs() : null;
    document.body.classList.toggle('sn-setup', !running && S.open); cover.hidden = !(S.open && !running && S.step === 'farm');
    box.className = 'sn' + (!running && S.step === 'farm' ? ' mid' : running && A.state.sel && document.querySelector('.stage > .lrf-card:not(.leaving)') && innerWidth > 1180 ? ' beside' : '');
    const d = today();
    box.replaceChildren(h('div.sn-top', h('span.sn-crest' + (k?.hot ? '.hot' : ''), crestSvg()), h('div.g', h('b', 'Scout'), h('small', running ? d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : ['', 'Your farm', 'Your ground', 'Your crops', 'Your season'][n])), h('button.sn-x', { type: 'button', 'aria-label': 'Close Scout', onclick: close }, X())),
      running ? about() || '' : h('div.sn-steps', { role: 'img', 'aria-label': `Step ${n} of 4` }, [1, 2, 3, 4].map(i => h('i' + (i <= n ? '.on' : '')))), h('div.sn-body', v.body), v.foot ? h('div.sn-foot', v.foot) : v.ask ? h('div.sn-ask', v.ask) : '');
    const b = box.querySelector('.sn-body'); b.scrollTop = end ? b.scrollHeight : hold;
  }
  function openIt() { S.open = true; document.body.classList.add('sn-on'); box.hidden = false; cache = null; if (A.isSample()) S.step = 'farm'; else if (!plan().gardens.length) S.step = 'kind'; else if (!plan().plantings.length && !['size', 'more', 'plan', 'kind'].includes(S.step)) S.step = 'crops'; else if (plan().plantings.length && S.step !== 'done') S.step = 'farmview'; S.turns = []; S.subj = null; S.intent = null; draw(); if (S.step === 'farmview' && A.state.view === 'map' && !A.state.sel) setTimeout(frame, 400); if (S.step === 'farm' && !phone()) box.querySelector('.sn-in')?.focus(); }
  function close() { S.open = false; box.hidden = true; cover.hidden = true; document.body.classList.remove('sn-setup', 'sn-on'); if (S.step === 'done') S.step = 'farmview'; }
  Object.assign(S, { openIt, close, say, draw, go, needs, frame });
  document.addEventListener('click', e => { if (e.target.closest('#pmark,#pvoice')) { e.preventDefault(); e.stopImmediatePropagation(); S.open ? close() : openIt(); } }, true);
  document.addEventListener('keydown', e => { if (e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopImmediatePropagation(); S.open ? close() : openIt(); } }, true);
  A.on('sel', () => { if (S.open && S.step === 'farmview') { const s = seen(); if (s && s.name !== S.subj?.name) { S.subj = s; S.turns = []; draw(); } if (s && A.state.view === 'map') setTimeout(() => { draw(); setTimeout(frame, 60); }, 450); } });
  paint();
  (function wait(n) { if (A.state.ready) { if (A.isSample()) openIt(); else { $('pmark').classList.toggle('hot', needs().hot); if (root.SN_OPEN) openIt(); } } else if (n < 200) setTimeout(() => wait(n + 1), 80); })(0);
})(window);
