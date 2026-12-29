/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The garden a crop is picked in (#1379): its beds as the Map draws them, the ones to pick from in front, and a bed opened to its rows, where the
 * grower marks which are picked and how far.
 *
 *   LRFHarvestBed.garden(o)     the garden across a computer's page: every bed side by side, with its day under it
 *   LRFHarvestBed.strips(o)     the beds to pick from under each other: on a phone, and for beds that lie level, towers and crates
 *      o: { line, others: the other lines of the stop, start: the planting to begin with, date, part, press(planting), other(line), moved(), room: [w, h] }
 *   LRFHarvestBed.part(x, stands, share)   the rows of a planting as the grower has them in hand: { x, rows, feet, done: [feet a row], to: [feet a row, 0
 *                               where it is not picked now] }. stands: LRFHarvestDay.ground's. share: how much of what is left there to begin with
 *   LRFHarvestBed.told(part)    { list: the rows as a harvest keeps them, share: of what was left, words: "3 rows to 8 ft" }
 *
 * Rows that end together have one white handle, which moves them together; a row pulled by itself has its own.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, P = root.LRFParts, { $, h, clear, num, day: said } = root.LRFUI;
  const FOOT = 64, PAD = 20;   // under the beds, for their names and days; round them
  const HALF = { true: 33, false: 28 };   // half the handle along its row, lying and upright (--np-half in css/page-harvest.css): it never hangs over an end
  const untilOf = x => (x.last ? 'Last day' : `Until ${said(x.until).replace(' ', '\u00a0')}`);
  const nameOf = x => App.state.engine.variety(x.p.varietyId)?.name || '';
  const numberOf = bed => String(bed.bed || '').replace(/\s*\(\d{4}\)$/, '');

  // ── the Map's reader and its pen ──
  let kept = null, pen = null;
  function ground() {
    const eng = App.seenEngine();
    if (!kept || kept.eng !== eng) {
      const lay = root.LRFMapLay.read(eng, App.shows(eng), root.LRFMapSay.several(eng, App.shows(eng)));
      kept = { eng, lay, say: root.LRFMapSay.of(eng, lay) };
    }
    if (!pen) pen = root.LRFMapDraw.make(root.LRFTowerPic.make(), root.LRFMapCrates);
    const css = root.getComputedStyle($('mapPage'));
    pen.wear(Object.fromEntries(pen.COLORS.map(name => [name, css.getPropertyValue(`--np-map-${name}`).trim()])));
    pen.photos(id => (pictures.get(root.LRFThumbs.pic(id)) || {}).image);
    return kept;
  }
  const pictures = new Map();   // a photo's address: { image }, once it is read
  async function readPictures(ids) {
    const fresh = [...new Set(ids.map(id => root.LRFThumbs.pic(id)).filter(uri => uri && !pictures.has(uri)))];
    for (const uri of fresh) pictures.set(uri, {});
    // one that can't be read is a bed without a picture
    await Promise.all(fresh.map(async uri => {
      pictures.get(uri).image = await root.fetch(uri).then(r => r.blob()).then(b => root.createImageBitmap(b)).catch(() => null);
    }));
    return fresh.length > 0;
  }
  const picking = () => pen.fill(pen.tones.crop({ pick: true })), growing = () => pen.fill(pen.tones.crop({ grown: 1 }));

  // ── a bed's rows in hand ──
  const stepOf = feet => (feet >= 10 ? 1 : 0.5);
  function part(x, stands, share = 1) {
    const { rows, feet, done } = stands, step = stepOf(feet), left = done.reduce((n, d) => n + feet - d, 0);
    let ends = feet;
    // as far along every row as gives what is wanted: rows already picked further stay as they are
    if (share < 1) for (ends = step; ends < feet && done.reduce((n, d) => n + Math.max(0, ends - d), 0) < left * share - 1e-6;) ends += step;
    ends = Math.min(feet, ends);
    return { x, rows, feet, step, done, ends, to: done.map(d => (ends > d ? ends : 0)) };
  }
  function told(p) {
    const list = p.to.flatMap((to, i) => (to > p.done[i] ? [{ row: i + 1, from: p.done[i], to }] : [])), left = p.done.reduce((n, d) => n + p.feet - d, 0), feet = list.reduce((n, r) => n + r.to - r.from, 0);
    const n = `${list.length} ${list.length === 1 ? 'row' : 'rows'}`, ends = new Set(list.map(r => r.to));
    return { list, share: left > 0 ? feet / left : 0, words: !list.length ? 'No row chosen' : ends.size > 1 ? `${n}, ${num(feet, 1)} ft` : list[0].to >= p.feet ? `${n}, all ${num(p.feet, 1)} ft` : `${n} to ${num(list[0].to, 1)} ft` };
  }
  /** Neighboring rows that end together, by their places: one handle each. */
  function runs(p) {
    const out = [];
    p.to.forEach((to, i) => {
      if (!(to > p.done[i])) return;
      const last = out[out.length - 1];
      if (last && last.z === i - 1 && last.to === to) last.z = i;
      else out.push({ a: i, z: i, to });
    });
    return out;
  }
  /**
   * The rows as keys that fill as far as they are picked. lie: they run from left to right. p null: only what is picked already (stands), nothing to
   * press. A press picks a row or leaves it; a pull along it, or on the handle, says how far.
   */
  function rows(p, stands, lie, moved) {
    const shown = p || { ...stands, to: stands.done.map(() => 0) }, el = h('div.np-hv-rows', { dataset: { lie: String(!!lie) }, style: { '--np-rows': shown.rows } });
    const pills = shown.done.map((_, i) => h(p ? 'button.np-hv-row' : 'span.np-hv-row', p ? { type: 'button', role: 'checkbox', dataset: { row: String(i + 1) }, disabled: shown.done[i] >= shown.feet } : {}, h('i'), h('b', P.icon('check'))));
    let grips = [];
    const half = HALF[!!lie], at = (e, box) => (lie ? (e.clientX - box.left - half) / (box.width - 2 * half) : (e.clientY - box.top - half) / (box.height - 2 * half)) * shown.feet;
    const near = (feet, least) => Math.max(least, Math.min(p.feet, feet >= p.feet - p.step / 2 ? p.feet : Math.round(feet / p.step) * p.step));
    function put(list, feet) {
      const most = Math.max(...list.map(i => p.done[i])), to = near(feet, Math.min(p.feet, Math.floor(most / p.step + 1) * p.step));
      p.ends = to;
      for (const i of list) p.to[i] = to;
      draw();
      moved();
    }
    /** A pull that began on the handle moves by as much as the finger does; one that began on a row takes it to the finger. */
    function pull(e, list, from, tap) {
      if (e.button) return;
      const box = pills[list[0]].getBoundingClientRect(), start = at(e, box), away = from == null ? 0 : from - start;
      let far = false;
      const move = m => {
        if (m.pointerId !== e.pointerId) return;
        if (!far && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 6) return;
        far = true;
        put(list, at(m, box) + away);
      }, end = m => {
        if (m.pointerId !== e.pointerId) return;
        for (const [name, act] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) root.removeEventListener(name, act);
        if (!far && tap && m.type === 'pointerup') tap();
      };
      for (const [name, act] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) root.addEventListener(name, act);
    }
    function turn(i) {
      p.to[i] = p.to[i] > p.done[i] ? 0 : p.ends > p.done[i] ? p.ends : p.feet;
      draw();
      moved();
    }
    function grip({ a, z, to }) {
      const list = Array.from({ length: z - a + 1 }, (_, i) => a + i), many = z - a + 1, whole = to >= p.feet;
      const g = h('div.np-hv-grip', { role: 'slider', tabindex: '0', 'aria-label': many > 1 ? `Rows ${a + 1} to ${z + 1}, picked how far` : `Row ${a + 1}, picked how far`, 'aria-valuemin': '0', 'aria-valuemax': String(p.feet), 'aria-valuenow': String(to), 'aria-valuetext': `${num(to, 1)} of ${num(p.feet, 1)} feet`,
        'aria-orientation': lie ? 'horizontal' : 'vertical', dataset: { hook: 'pick-grip', wide: String(Math.min(3, many)), rows: `${a}-${z}` }, style: { [lie ? 'gridRow' : 'gridColumn']: `${a + 1} / ${z + 2}`, '--np-at': to / p.feet } },
      h('span', h('b', num(to, 1)), h('small', many > 1 || lie ? (whole ? 'ft, all' : `of ${num(p.feet, 1)} ft`) : 'ft')), h('u', { 'aria-hidden': 'true' }));
      g.addEventListener('pointerdown', e => {
        e.preventDefault();
        g.focus({ preventScroll: true });
        pull(e, list, p.to[a]);
      });
      g.addEventListener('keydown', e => {
        const by = { ArrowRight: 1, ArrowDown: lie ? -1 : 1, ArrowUp: lie ? 1 : -1, ArrowLeft: -1 }[e.key];
        if (!by && e.key !== 'Home' && e.key !== 'End') return;
        e.preventDefault();
        put(list, by ? p.to[a] + by * p.step : e.key === 'End' ? p.feet : 0);
      });
      return g;
    }
    function draw() {
      pills.forEach((pill, i) => {
        const on = shown.to[i] > shown.done[i], share = Math.max(shown.done[i], shown.to[i]) / shown.feet;
        pill.style.setProperty('--np-picked', `${share * 100}%`);
        pill.toggleAttribute('data-on', share > 0);
        if (!p) return;
        pill.setAttribute('aria-checked', String(on || p.done[i] >= p.feet));
        pill.setAttribute('aria-label', `Row ${i + 1}${share > 0 ? `, picked to ${num(share * p.feet, 1)} ft` : ''}`);
      });
      if (!p) return;
      const held = grips.find(g => g === document.activeElement), a = held && held.dataset.rows.split('-')[0];
      for (const g of grips) g.remove();
      grips = runs(p).map(grip);
      el.append(...grips);
      if (held) (grips.find(g => g.dataset.rows.split('-')[0] === a) || grips[0] || pills[0]).focus({ preventScroll: true });
    }
    el.append(...pills);
    if (p) pills.forEach((pill, i) => {
      pill.addEventListener('pointerdown', e => pull(e, [i], null, () => turn(i)));
      pill.addEventListener('keydown', e => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        turn(i);
      });
    });
    draw();
    return el;
  }
  const photo = (x, cls) => h(`span.np-hv-pic${cls || ''}`, root.LRFThumbs.el({ cropId: x.p.cropId, varietyId: x.p.varietyId || undefined, label: nameOf(x) || '?', size: 48 }));
  const standsOf = (x, date) => root.LRFHarvestDay.ground(App.harvestRows(x.p.id), x, date);

  // ── across a computer's page ──
  function garden(o) {
    const { line, others, start, part: open, room: [W, H] } = o, { lay, say } = ground(), room = lay.bed(line.plantings[0].bed.id).opens, L = root.LRFMapLay.open(room, W, H - FOOT), day = say.dayOf(o.date);
    const at = new Map(L.boxes), longest = Math.max(...L.boxes.map(b => b[1][3])), n = L.order.length, gaps = L.order.map((id, i) => (i && L.blocks[id] !== L.blocks[L.order[i - 1]] ? 28 : 0)), spread = gaps.reduce((a, b) => a + b, 0);
    const pill = open ? Math.max(20, Math.min(40, (W * 0.5 - 40) / open.rows - 8)) : 0, wide = open ? Math.max(124, open.rows * (pill + 8) - 8 + 40) : 0, free = W - 2 * PAD - spread - (open ? wide + 12 : 0);
    const pitch = Math.min(118, free / Math.max(1, open ? n - 1 : n)), thick = Math.min(74, Math.max(Math.round(pitch * 0.68), Math.min(30, pitch - 6))), high = H - PAD - FOOT;
    const long = pitch * (open ? n - 1 : n) + spread + (open ? wide + 12 : 0) - (pitch - thick), boxes = new Map();
    let x = (W - long) / 2;
    L.order.forEach((id, i) => {
      x += gaps[i];
      const w = open && open.x.bed.id === id ? wide : thick, len = w === thick ? high * Math.max(0.6, at.get(id)[3] / longest) : high;
      boxes.set(id, [x, PAD + high - len, w, len]);
      x += w === thick ? pitch : wide + 12;
    });
    const mine = byBed(line), theirs = new Map(others.flatMap(l => l.plantings.map(p => [p.bed.id, l]))), all = [...mine.keys(), ...theirs.keys()];
    const front = { lit: new Set(start && !open && mine.size > 1 ? [start.bed.id] : []), show: new Set(all), words: new Map(), coming: new Map() }, spec = say.opened(room, day, 'name', front).spec.beds;
    const dpr = Math.min(3, root.devicePixelRatio || 1), canvas = h('canvas', { width: Math.round(W * dpr), height: Math.round(H * dpr), style: { width: `${W}px`, height: `${H}px` }, 'aria-hidden': 'true' });
    function paint() {
      const g = canvas.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.scale(dpr, dpr);
      for (const b of spec) {
        if (open && open.x.bed.id === b.id) continue;
        const q = boxes.get(b.id);
        // what is picked is marked on the rows themselves, so there the head of the bed stays free of its photo
        pen.kit.bed(g, q, { ...b, level: false, follow: null, dim: !b.lit && !b.show });
        if (!open) for (const x of mine.get(b.id) || []) marks(g, q, b, x);
      }
    }
    /** How far each row is picked, on the rows as they lie in the bed, from its far end. */
    function marks(g, [left, top, w, high], b, x) {
      const stands = standsOf(x, o.date), own = b.parts[say.partOf(lay.bed(b.id), day, x.p.id)?.at];
      if (!stands || !stands.done.some(Boolean) || !own || own.rows.length !== stands.rows) return;
      const { feet, done } = stands, [f0, f1] = b.parts.length > 1 ? [own.f0, own.f1] : [0, 1], q = [left, top + high * (1 - f1), w, high * (f1 - f0)];
      const tape = pen.tape(q, { level: false, number: f1 > 0.99 && b.number, photo: own.photos.length > 0, across: own.across || 42, at: own.rows }, dpr);
      const thick = Math.max(4, Math.min(w * 0.19, ...tape.slice(1).map(([at], i) => Math.abs(at - tape[i][0]) * 0.62)));
      g.fillStyle = pen.C.go;
      tape.forEach(([at, y, thin, len], i) => {
        if (!done[i]) return;
        pen.kit.box(g, [at + thin / 2 - thick / 2, y, thick, Math.max(thick, len * done[i] / feet)], thick / 2);
        g.fill();
      });
    }
    paint();
    const names = spec.filter(b => all.includes(b.id)).flatMap(b => b.parts.flatMap(p => p.photos));
    readPictures(names).then(fresh => fresh && canvas.isConnected && paint());
    const keys = L.order.filter(id => all.includes(id) && !(open && open.x.bed.id === id)).map(id => {
      const [left, top, w, len] = boxes.get(id), [p] = mine.get(id) || [], l = p ? line : theirs.get(id), side = Math.max(0, (pitch - w) / 2);
      return h('button.np-hv-bed', { type: 'button', dataset: { bed: id }, 'aria-label': `Bed ${numberOf(App.state.engine.bedOf(id))}, ${p ? nameOf(p) || line.name : l.name}${l.done ? ', picked' : ''}`, style: { left: `${left - side}px`, top: `${top}px`, width: `${w + 2 * side}px`, height: `${len}px` }, onclick: () => (p ? o.press(p) : o.other(l)) },
        l.done ? h('b', P.icon('check')) : null);
    });
    return h('div.np-hv-ground', { style: { height: `${H}px` } }, canvas, keys, open ? opened(o, boxes.get(open.x.bed.id), pill) : null, feet(L, line, boxes, W, H));
  }
  /** Its plantings by their beds, the one that ends first at the head of each. */
  function byBed(line) {
    const out = new Map();
    for (const x of line.plantings) out.set(x.bed.id, [...(out.get(x.bed.id) || []), x].sort((a, b) => a.until - b.until));
    return out;
  }
  /** Under its beds: which and until when. Neighbors that say the same say it once. */
  function feet(L, line, boxes, W, H) {
    const mine = byBed(line), runs = [];
    for (const id of L.order.filter(id => mine.has(id))) {
      const list = mine.get(id), [x] = list, i = L.order.indexOf(id), last = runs[runs.length - 1], names = [...new Set(list.map(nameOf))].filter(Boolean).join(', '), says = names + untilOf(x);
      if (last && last.i === i - 1 && last.says === says) Object.assign(last, { i, z: x });
      else runs.push({ i, says, names, a: x, z: x });
    }
    for (const r of runs) r.at = (boxes.get(r.a.bed.id)[0] + boxes.get(r.z.bed.id)[0] + boxes.get(r.z.bed.id)[2]) / 2;
    const wide = runs.map((r, i) => {
      const near = [runs[i - 1], runs[i + 1]].filter(Boolean).map(s => Math.abs(s.at - r.at)), own = boxes.get(r.z.bed.id)[0] + boxes.get(r.z.bed.id)[2] - boxes.get(r.a.bed.id)[0], w = Math.max(own, Math.min(148, 2 * r.at - 8, 2 * (W - r.at) - 8, ...near.map(n => n - 4)));
      return { r, w };
    }), narrow = Math.min(...wide.map(x => x.w)), tight = narrow < 88;
    return wide.map(({ r, w }) => h('p.np-hv-foot', { dataset: { tight: String(tight) }, style: { left: `${r.at - w / 2}px`, width: `${w}px`, top: `${H - FOOT + 8}px` } }, h('b', r.a.last ? { dataset: { hot: '' } } : null, untilOf(r.a)), narrow < 64 ? null : h('small', r.names)));   // where the days take two lines there is no room for names: a bed that is pressed says its own
  }
  function opened(o, [left, top, w, len], pill) {
    const p = o.part, there = byBed(o.line).get(p.x.bed.id);
    // two plantings of the crop in one bed are opened one at a time, by their photos
    const pics = there.length < 2 ? photo(p.x) : h('div.np-hv-both', there.map(x => h('button', { type: 'button', 'aria-pressed': String(x === p.x), 'aria-label': [nameOf(x), untilOf(x)].join(', '), onclick: () => o.press(x) }, photo(x))));
    return h('div.np-hv-open', { style: { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${len}px`, background: picking(), '--np-pill': `${pill}px` } }, h('b', numberOf(p.x.bed)), rows(p, null, false, o.moved), pics);
  }

  // ── under each other ──
  /** Towers, crates and pots that say the same are one line: "1 to 4". */
  function gathered(line) {
    const out = [];
    for (const x of line.plantings) {
      const soil = App.state.engine.isSoilBed(x.bed), same = !soil && out.find(g => !g.soil && g.says === nameOf(x) + untilOf(x));
      if (same) same.list.push(x);
      else out.push({ soil, says: nameOf(x) + untilOf(x), list: [x] });
    }
    return out;
  }
  function strips(o) {
    ground();
    return h('div.np-hv-strips', gathered(o.line).map(({ list }) => {
      const [x] = list, open = o.part && o.part.x === x, stands = standsOf(x, o.date), begun = !open && !!stands && stands.done.some(Boolean), says = root.LRFHarvestDay.numbers(list.map(x => x.bed));
      const head = [h('i', says), photo(x), h('b', nameOf(x) || o.line.name), h('small', x.last ? { dataset: { hot: '' } } : null, untilOf(x))];
      if (!open && !begun) return h('button.np-hv-strip', { type: 'button', dataset: { bed: x.bed.id }, style: { background: o.start === x && o.line.plantings.length > 1 ? picking() : growing() }, onclick: () => o.press(x) }, head);
      const shell = { dataset: { bed: x.bed.id, open: '' }, style: { background: picking() } };
      return open ? h('div.np-hv-strip', shell, h('div', head), rows(o.part, null, true, o.moved)) : h('button.np-hv-strip', { type: 'button', ...shell, onclick: () => o.press(x) }, h('div', head), rows(null, stands, true));
    }));
  }
  /** Do the beds of this line stand side by side in one part of a garden, as the Map draws them? Those that lie level, towers and crates are listed under each other. */
  function sides(line) {
    const { lay } = ground(), at = line.plantings.length ? lay.bed(line.plantings[0].bed.id) : null;
    return !!at && !at.level && at.opens.kind === 'beds' && line.plantings.every(x => App.state.engine.isSoilBed(x.bed) && lay.bed(x.bed.id)?.opens === at.opens);
  }

  root.LRFHarvestBed = { garden, strips, sides, part, told, numberOf, untilOf, nameOf };
})(window);
