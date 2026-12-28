/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the ground as it lies: every growing space at its saved place, turn and real size, over the farm photo.
 *
 * Edit layout (js/mapedit.js) draws on it: it opens the ground with lock(true, its draft) and answers what is pressed there. Here are the photo, a plate
 * under each garden with its name, the beds with their numbers, and the view: a drag on open ground pans, the wheel and a pinch zoom, a double
 * click comes nearer. It is drawn only while the layout is edited; the farm's own Map is js/mappage.js.
 *
 * Other pages measure by it at any time (shapeOf, places, spaces, groundOf, outlineOf, feetPerPx, seatsOf, cellsOf): the crew's sheet, Dosatrons,
 * Scout's pictures, water. That is worked out from the plan and draws nothing.
 *
 * Pots and crates: each crop keeps the same containers for as long as it stands (see seatsOf).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, Geo = root.LRFMapGeo;
  const { s, clear } = UI;
  const $ = UI.$;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const view = { x: 0, y: 0, z: 1, home: 1, moved: false };   // moved: the grower has panned or zoomed since the farm was last fitted
  const beds = new Map();        // bed's id -> { bed, geo, and once drawn g, tag }
  const seated = new Map();      // bed's id -> Map(planting's id -> [container index])
  const layers = { photo: true, dim: true };
  const watchers = [];
  const tell = (what, detail) => {
    for (const fn of watchers) fn(what, detail);
  };
  /** What is measured and drawn: the plan, or the layout as the grower is changing it, which is no plan until it is saved (lock). */
  let source = null, over = () => [];
  const from = () => (source ? source() : App.state);
  let measured = null;           // the engine the beds were measured from
  let drawn = null;              // the engine they were drawn from
  let on = false, plates = [], feetPerPx = 0.1, photoSeen = '';

  // ── geometry: saved map pixels, real feet ──
  /** How large a garden is drawn against its real size: 1, or its own scale where its drawing was matched to the photo. */
  const scaleOf = g => typeof (g || {}).mapScale === 'number' && Number.isFinite(g.mapScale) && g.mapScale >= 0.05 && g.mapScale <= 20 ? g.mapScale : 1;
  /** A garden's own ground (garden.ground: its middle and turn in map pixels, its size in real feet), as a shape in map pixels; null where it has none. */
  function groundOf(garden) {
    const g = garden && garden.ground;
    if (!g || ![g.x, g.y, g.w, g.l].every(v => Number.isFinite(+v)) || !(+g.w > 0 && +g.l > 0)) return null;
    const k = scaleOf(garden) / feetPerPx;
    return { x: +g.x, y: +g.y, rot: +g.rot || 0, W: +g.w * k, L: +g.l * k };
  }
  /** A ground traced dot by dot (ground.outline, in feet about its middle, #213): its dots in map pixels; null where it has none. */
  function outlineOf(garden) {
    const box = groundOf(garden), o = box && garden.ground.outline;
    if (!Array.isArray(o) || o.length < 3 || !o.every(p => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1]))) return null;
    return Geo.outlineOn(box, o.map(p => [+p[0], +p[1]]), scaleOf(garden) / feetPerPx);
  }
  function geometry(bed, slot) {
    const { engine: eng, plan } = from(), g = eng.gardenOf(bed) || {}, map = plan.map || {};
    const pxPerFt = scaleOf(g) / feetPerPx;
    let w, l, shape = 'rect', cells = null;
    if (eng.isCt(bed)) {
      const type = eng.ctOf(bed), [cw, cl] = eng.ctDims(type), count = Math.max(1, Math.floor(+bed.count || 1)), cfg = bed.potLayout || {};
      const gap = typeof cfg.gapFt === 'number' && cfg.gapFt >= 0 && cfg.gapFt <= 100 ? cfg.gapFt : 0, aisle = Geo.aisleOf(cfg);
      const grid = Geo.crateGrid({ count, columns: Number.isInteger(cfg.columns) && cfg.columns > 0 ? cfg.columns : 0, across: cfg.across, cw, cl, gap, aisle }), columns = grid.columns;
      w = grid.W; l = grid.L; shape = 'cells';
      const px = Geo.crateGrid({ count, columns, across: cfg.across, cw: cw * pxPerFt, cl: cl * pxPerFt, gap: gap * pxPerFt, aisle: aisle * pxPerFt });
      cells = { count, columns, w: cw * pxPerFt, l: cl * pxPerFt, gap: gap * pxPerFt, round: type.shape === 'round', grid: px, band: px.bands > 1 ? px.across * px.rows : 0 };
    } else if (eng.isTower(bed)) { w = l = 3; shape = map.towerShape === 'square' ? 'rect' : 'circle'; }
    else { w = +bed.w || 1; l = +bed.l || 1; }
    const px = bed.px && Number.isFinite(+bed.px.x) && Number.isFinite(+bed.px.y) ? bed.px : slot;
    return { x: +px.x, y: +px.y, rot: +px.rot || 0, W: Math.max(1, w * pxPerFt), L: Math.max(1, l * pxPerFt), shape, cells, placed: px === bed.px };
  }
  const bedTransform = geo => `translate(${geo.x} ${geo.y}) rotate(${geo.rot})`;

  /**
   * Positions for spaces the farm has not placed on a map yet: each garden as a
   * tidy block, gardens flowing left to right. Display only; nothing is saved.
   */
  function unplacedSlots(plan, eng) {
    const slots = new Map(), ft = 1 / feetPerPx, placed = plan.beds.filter(b => b.px && Number.isFinite(+b.px.x) && Number.isFinite(+b.px.y));
    const top = placed.length ? Math.max(...placed.map(b => +b.px.y)) + 60 * ft : 0, wrapAt = 420 * ft, gap = 26 * ft, path = 2 * ft;
    let x = 0, y = top, rowHeight = 0;
    const gardens = [...plan.gardens].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    for (const garden of gardens) {
      const todo = plan.beds.filter(b => b.gardenId === garden.id && b.active !== false && !placed.includes(b) && !eng.isPool(b));
      if (!todo.length) continue;
      const sized = todo.map(b => eng.isTower(b) ? { b, w: 3, l: 3 } : eng.isSoilBed(b) ? { b, w: +b.w || 3, l: +b.l || 20 } : { b, w: 4, l: 8 });
      const across = sized.every(z => z.b.orient === 'EW'), towers = sized.every(z => eng.isTower(z.b)), perRow = towers ? 11 : sized.length;
      const cells = sized.map((z, i) => {
        const col = i % perRow, row = Math.floor(i / perRow), pitch = (z.w * ft) + (towers ? ft : path);
        return across ? { z, cx: (z.l * ft) / 2, cy: i * pitch + (z.w * ft) / 2, rot: 90 } : { z, cx: col * pitch + (z.w * ft) / 2, cy: row * (z.l * ft + path) + (z.l * ft) / 2, rot: 0 };
      });
      const width = Math.max(...cells.map(c => c.cx + (c.rot ? c.z.l : c.z.w) * ft / 2)), height = Math.max(...cells.map(c => c.cy + (c.rot ? c.z.w : c.z.l) * ft / 2));
      if (x > 0 && x + width > wrapAt) { x = 0; y += rowHeight + gap * 1.6; rowHeight = 0; }
      for (const c of cells) slots.set(c.z.b.id, { x: x + c.cx, y: y + c.cy, rot: c.rot });
      x += width + gap; rowHeight = Math.max(rowHeight, height);
    }
    return slots;
  }
  /** The beds as the plan has them now. Worked out once for a plan; nothing is drawn. */
  function measure() {
    const { plan, engine } = from();
    if (!engine || measured === engine) return;
    measured = engine;
    beds.clear();
    seated.clear();
    feetPerPx = +(plan.map || {}).ftPerPx > 0 ? +plan.map.ftPerPx : engine.lib.blankFeetPerPx;
    const free = unplacedSlots(plan, engine), shows = App.shows(engine);
    for (const bed of plan.beds) {
      const garden = engine.gardenOf(bed) || {};
      if (bed.active === false || garden.active === false || engine.isPool(bed)) continue;
      if (!shows.bed(bed) || !shows.garden(engine.gardenOf(bed))) continue;   // Towers or Crates and containers off (#355): not drawn, still kept
      beds.set(bed.id, { bed, geo: geometry(bed, free.get(bed.id) || { x: 0, y: 0, rot: 0 }) });
    }
  }
  const listed = () => {
    measure();
    return beds;
  };
  const boundsOf = (shapes, angle = 0) => Geo.boxAll(shapes, angle);

  // ── pots and crates: a crop keeps its containers ──
  // Which containers of a group each planting stands in is worked out for the whole season at once (Geo.seats): first in, first seated, side by
  // side where there is room, so nothing shuffles from one day to the next. A planting may carry `seat`, the first container chosen for it by
  // hand; it is kept whenever those containers are free.
  const EPOCH = new Date(2000, 0, 1);
  function seatsOf(id) {
    const item = listed().get(id), cells = item && item.geo.cells;
    if (!cells) return new Map();
    if (seated.has(id)) return seated.get(id);
    const { engine } = from(), stands = new Map();
    for (const p of engine.plantingsIn(id)) {
      const r = engine.calc(p);
      if (!r) continue;
      const key = engine.standKey(p) || (engine.sharedCrates(p) || p).id, through = engine.occupancyThrough(p, r), had = stands.get(key);
      const from = E.dayDiff(engine.occupancyFrom(p, r), EPOCH), to = through === Infinity ? 1e9 : E.dayDiff(through, EPOCH), n = Math.max(1, Math.round(r.len)), pin = Number.isInteger(p.seat) ? p.seat : undefined;
      if (!had) stands.set(key, { id: key, ids: [p.id], from, to, n, crop: p.cropId, pin });
      else Object.assign(had, { ids: [...had.ids, p.id], from: Math.min(had.from, from), to: Math.max(had.to, to), n: Math.max(had.n, n), pin: had.pin === undefined ? pin : had.pin });   // one stand kept over several plantings takes one place
    }
    const found = Geo.seats([...stands.values()], cells.count, { band: cells.band }), out = new Map();
    for (const stand of stands.values()) for (const p of stand.ids) out.set(p, found.get(stand.id) || []);
    seated.set(id, out);
    return out;
  }

  // ── the drawing ──
  /** How round a garden's corners are, in map pixels: the same on its plate and on the line round it. */
  const roundOf = at => Math.min(1.4 / feetPerPx, at.W / 8, at.L / 8);
  /** A garden's plate: the ground traced for it, its own ground, or its spaces with a margin round them. */
  function plateOf(garden, items) {
    const pad = 1.6 / feetPerPx, ground = groundOf(garden), traced = ground && outlineOf(garden), data = { 'data-garden': garden.id };
    let el, corners;
    if (traced) {
      corners = traced;
      el = s('polygon.plate', { points: traced.map(p => p.map(n => n.toFixed(2)).join(',')).join(' '), 'data-outline': traced.length, ...data });
    } else {
      const angle = Geo.frameOf(items.map(x => x.geo)), box = boundsOf(items.map(x => x.geo), angle), [x, y] = Geo.outOf(angle, box.u, box.v);
      const at = ground || { x, y, rot: angle, W: box.u1 - box.u0 + 2 * pad, L: box.v1 - box.v0 + 2 * pad };
      corners = Geo.corners(at);
      el = s('rect.plate', { transform: bedTransform(at), x: -at.W / 2, y: -at.L / 2, width: at.W, height: at.L, rx: roundOf(at), ...data });
    }
    const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
    return { el, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }
  /**
   * What stands in a bed on the day shown: { word, picked } the crop there longest, and whether it is being picked. null for open ground.
   * The words are the Map's (js/mapsay.js).
   */
  function standing(engine, bed) {
    if (!engine.isSoilBed(bed)) return null;
    const day = App.state.date, on = [];
    for (const p of engine.plantingsIn(bed.id)) {
      const r = engine.calc(p);
      if (!r || engine.occupancyFrom(p, r) > day || engine.occupancyThrough(p, r) < day) continue;
      on.push({ from: +engine.occupancyFrom(p, r), word: root.LRFMapSay.cropWord((engine.crop(p.cropId) || {}).name), picked: r.first <= day });
    }
    return on.sort((a, b) => a.from - b.from)[0] || null;
  }
  function draw() {
    const { plan, engine } = from(), url = App.state.mapImageUrl, map = plan.map || {}, photo = $('mapPhoto'), width = map.imgW || 2000, height = map.imgH || 1200;
    const came = drawn !== null && photoSeen !== (url ? `${width}x${height}` : ''), strange = drawn !== null && beds.size > 0 && !plan.beds.some(b => beds.has(b.id));
    measure();
    drawn = engine;
    photoSeen = url ? `${width}x${height}` : '';
    for (const id of ['mapBeds', 'mapGardens', 'mapPlates', 'mapOver']) clear($(id));
    if (url) for (const [name, value] of [['href', url], ['width', width], ['height', height]]) photo.setAttribute(name, value);
    drawPhoto();
    for (const item of beds.values()) {
      const { bed, geo } = item, round = geo.shape === 'circle';
      const shape = cls => (round ? s('circle.' + cls, { r: geo.W / 2 }) : s('rect.' + cls, { x: -geo.W / 2, y: -geo.L / 2, width: geo.W, height: geo.L, rx: Math.min(geo.W, geo.L) * (geo.shape === 'cells' ? 0.04 : 0.1) }));
      const crop = standing(engine, bed);
      item.tag = s('text.bed-tag', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }, String(bed.bed));
      item.crop = crop && s('text.bed-crop', { 'dominant-baseline': 'central' }, crop.word);
      item.g = s('g.bed', { transform: bedTransform(geo), 'data-bed': bed.id, 'data-on': marked === bed.gardenId, 'data-grows': crop ? (crop.picked ? 'picked' : 'growing') : null }, shape('bed-base'), shape('bed-edge'), item.tag, item.crop);
      $('mapBeds').append(item.g);
    }
    plates = [];
    for (const garden of plan.gardens) {
      const items = [...beds.values()].filter(x => x.bed.gardenId === garden.id);
      if (!items.length) continue;
      const plate = plateOf(garden, items), box = boundsOf(items.map(x => x.geo)), pill = s('rect.garden-pill'), text = s('text', { 'text-anchor': 'middle' }, garden.name);
      const name = s('g.garden-label', { 'data-garden': garden.id, 'data-on': marked === garden.id }, pill, text);
      plate.el.toggleAttribute('data-on', marked === garden.id);
      $('mapPlates').append(plate.el);
      $('mapGardens').append(name);
      plates.push({ ...plate, id: garden.id, items, name, pill, text, x: box.u });
    }
    plates.sort((a, b) => b.items.length - a.items.length);   // the largest garden's name has the first say in where it stands
    if (!view.moved && (came || strange)) fit();
    applyView();
    tell('build');
  }
  function drawPhoto() {
    const url = App.state.mapImageUrl, shows = !!url && layers.photo, map = $('map');
    $('mapPhoto').style.display = shows ? '' : 'none';
    $('mapSheet').style.display = shows ? '' : 'none';   // the photo lies on the page as a sheet: a crisp edge with a soft shadow under it
    map.classList.toggle('on-photo', shows);
    map.classList.toggle('photo-dim', shows && layers.dim);
    $('mapPhotoToggle').hidden = !url;
    $('mapDimToggle').hidden = !shows;
    $('mapPhotoToggle').setAttribute('aria-pressed', String(layers.photo));
    $('mapDimToggle').setAttribute('aria-pressed', String(layers.dim));
  }

  // ── gardens' names and beds' numbers ──
  let pen = null;
  function penOf(px) {
    if (!pen) pen = document.createElement('canvas').getContext('2d');
    pen.font = `500 ${px}px ${root.getComputedStyle(document.body).fontFamily}`;
    return text => pen.measureText(text).width;
  }
  const overlaps = (a, b, px, py) => a.l < b.r + px && b.l < a.r + px && a.t < b.b + py && b.t < a.b + py;
  const onScreen = (x, y) => [x * view.z + view.x, y * view.z + view.y];
  /** The garden that is picked, or made: the rest of the farm steps back. */
  let marked = null;
  function mark(id) {
    $('map').toggleAttribute('data-pale', id != null);
    if (marked !== id) {
      marked = id;
      for (const { g, bed } of beds.values()) if (g) g.toggleAttribute('data-on', bed.gardenId === id);
      for (const p of plates) for (const el of [p.el, p.name]) el.toggleAttribute('data-on', p.id === id);
    }
    labels();
  }
  /**
   * A garden's name stands over it; where that would cross another garden, a name or a figure drawn over the ground, under it; where both
   * would, it is left out. The garden picked has its figures and grips there: its name goes to a corner, clear of them.
   */
  function names() {
    const z = view.z, kept = over(), places = plates.map(p => ({ p, l: p.x0 * z + view.x, r: p.x1 * z + view.x, t: p.y0 * z + view.y, b: p.y1 * z + view.y }));
    for (const p of plates) {
      const { x, y, width, height } = p.text.getBBox(), px = 6 / z, py = 2.5 / z;
      for (const [name, value] of [['x', x - px], ['y', y - py], ['width', width + 2 * px], ['height', height + 2 * py], ['rx', 4 / z]]) p.pill.setAttribute(name, value.toFixed(2));
      const w = (width + 2 * px) * z / 2, tall = (height + 2 * py) * z / 2;
      const at = (edge, x = p.x) => {
        const [cx, cy] = onScreen(x, edge);
        return { edge, x, l: cx - w, r: cx + w, t: cy - tall, b: cy + tall };
      };
      const free = box => !kept.some(k => overlaps(box, k, 6, 4)) && !places.some(o => o.p !== p && overlaps(box, o, 0, 0)), top = p.y0 - 14 / z, foot = p.y1 + 14 / z;
      const box = [at(top), at(foot), ...(p.id === marked ? [at(top, p.x0 + w / z), at(foot, p.x0 + w / z), at(foot, p.x1 - w / z)] : [])].find(free);
      p.name.style.visibility = box ? '' : 'hidden';
      if (!box) continue;
      p.name.setAttribute('transform', `translate(${box.x} ${box.edge})`);
      kept.push(box);
    }
  }
  /** How thick a bed's line is drawn: thin where the bed itself is only a few pixels wide, or a whole garden would be nothing but lines. */
  const lineOf = wide => clamp(wide / 6, 0.4, 1.6);
  /** Which end of a bed lying so is the upper one: -1 its head, 1 its foot. Its number stands there. */
  const upperEnd = rot => (Math.cos(rot * Math.PI / 180) >= -0.01 ? -1 : 1);
  /**
   * A garden's beds have their numbers in them as soon as every one of them has room for its own, as large as the beds allow. A long bed has
   * it at the end that is the upper one, and what grows there along the bed, where that has room too.
   */
  function numbers() {
    const z = view.z, wide = penOf(10);
    for (const { items } of plates) {
      const room = Math.min(...items.map(({ geo, tag }) => Math.min(geo.W, geo.L) * z / (wide(tag.textContent) + 2))), size = clamp(Math.floor(10 * room), 9, 14);
      for (const { g, geo, tag, crop } of items) {
        g.style.setProperty('--edge', `${lineOf(Math.min(geo.W, geo.L) * z)}px`);
        tag.style.display = room >= 0.9 ? '' : 'none';
        if (crop) crop.style.display = 'none';
        if (room < 0.9) continue;
        const long = geo.L * z >= 3.2 * size && geo.L > geo.W, up = upperEnd(geo.rot), y = long ? up * (geo.L / 2 - 0.95 * size / z) : 0;
        tag.style.setProperty('--tag-size', size);
        tag.setAttribute('transform', `translate(0 ${y}) rotate(${-geo.rot})`);
        const from = 2.1 * size, words = crop && long && geo.W * z >= size + 4 && geo.L * z - from - 8 >= wide(crop.textContent) * size / 10;
        if (!words) continue;
        // it reads up the bed, from its foot
        crop.style.display = '';
        crop.style.setProperty('--tag-size', size);
        crop.setAttribute('transform', `translate(0 ${-up * (geo.L / 2 - 8 / z)}) rotate(${up < 0 ? -90 : 90})`);
      }
    }
  }
  // while the view is in motion the names keep their size, and are set against each other once in a while and when it stops
  let labelsLater = 0, labelsNext = 0, labelsAt = 0;
  function labels() {
    clearTimeout(labelsLater);
    root.cancelAnimationFrame(labelsNext);
    if (moving && performance.now() - labelsAt < 120) {
      labelsLater = root.setTimeout(labels, 120);
      return;
    }
    labelsAt = performance.now();
    labelsNext = root.requestAnimationFrame(() => {
      if (!on) return;
      names();
      numbers();
    });
  }

  // ── the view ──
  function applyView() {
    if (!on) return;
    const map = $('map'), feet = view.z / feetPerPx, sheet = $('mapSheet'), photo = $('mapPhoto'), bar = $('mapScale');
    $('mapWorld').setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.z})`);
    sheet.style.width = `${+photo.getAttribute('width') * view.z}px`;
    sheet.style.height = `${+photo.getAttribute('height') * view.z}px`;
    sheet.style.transform = `translate(${view.x}px, ${view.y}px)`;
    map.style.setProperty('--screen-px', `${1 / view.z}px`);   // a pixel of the screen on the ground: words and corners are sized by it, so they keep their size while the view moves
    // close in, the photo is only a blur: it falls back so the beds read
    photo.style.opacity = clamp(1 - (view.z / view.home - 1.6) * 0.16, 0.34, 1);
    const length = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(n => n * feet >= 64) || 1000;
    bar.style.width = `${length * feet}px`;
    bar.textContent = `${length} ft`;
    labels();
    tell('view');
  }
  /** The view that frames a box of the map, below the keys and above the scale: top and foot, the pixels they take. */
  function framed(box, { top = 54, foot = 46, pad = 0, edge = 0, most = 60 } = {}) {
    const rect = $('map').getBoundingClientRect(), wide = rect.width;
    if (!rect.width) return null;
    const w = box.x1 - box.x0 || 100, tall = box.y1 - box.y0 || 100, z = Math.min(most, Math.max(120, wide - 2 * edge) / (w * (1 + 2 * pad)), (rect.height - top - foot) / (tall * (1 + 2 * pad)));
    return { z, x: wide / 2 - (box.x0 + w / 2) * z, y: (rect.height - foot + top) / 2 - (box.y0 + tall / 2) * z };
  }
  const around = list => ({ x0: Math.min(...list.map(b => b.x0)), x1: Math.max(...list.map(b => b.x1)), y0: Math.min(...list.map(b => b.y0)), y1: Math.max(...list.map(b => b.y1)) });
  /** A farm with nothing on it yet and no photo: 200 feet about the middle, which is a small garden and the ground beside it. */
  const aroundMiddle = b => {
    const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, far = 100 / feetPerPx;
    return { x0: x - far, x1: x + far, y0: y - far * 0.6, y1: y + far * 0.6 };
  };
  /** Every garden in view, and the photo settled under them: in the middle where it is the narrower, else slid so that no bare strip stands beside it. */
  function farmView() {
    const photo = $('mapPhoto'), whole = { x0: 0, y0: 0, x1: +photo.getAttribute('width') || 2000, y1: +photo.getAttribute('height') || 1200 };
    if (!plates.length) return framed(App.state.mapImageUrl ? whole : aroundMiddle(whole));
    const box = around(plates), to = framed(box, { top: 30, pad: 0.05, edge: 16 });
    if (!to || !App.state.mapImageUrl || !layers.photo) return to;
    const wide = $('map').getBoundingClientRect().width, w = +$('mapPhoto').getAttribute('width') * to.z, lo = 12 - box.x0 * to.z, hi = wide - 12 - box.x1 * to.z;
    return lo > hi ? to : { ...to, x: clamp(w <= wide ? (wide - w) / 2 : clamp(to.x, wide - w, 0), lo, hi) };
  }
  /** The whole farm in view. */
  function fit(eased) {
    if (!on) return;
    const to = farmView();
    if (!to) return;
    view.home = to.z;
    view.moved = false;
    go(to, eased === true);
  }
  /** Some spaces brought into view: what is being worked on. Never closer than is useful. */
  const fitSpaces = (ids, eased, pad) => fitShapes(ids.map(id => beds.get(id)).filter(Boolean).map(x => x.geo), eased, pad);
  function fitShapes(shapes, eased, pad = 0.3, room = {}) {
    if (!on || !shapes.length) return;
    const b = boundsOf(shapes), to = framed({ x0: b.u0, x1: b.u1, y0: b.v0, y1: b.v1 }, { pad, most: Math.max(view.z, 22), ...room });
    if (!to) return;
    view.moved = true;
    go(to, eased === true);
  }
  /** The photo over the whole of its frame, with no bare strip, and a place as near its middle as that allows. False without a photo. */
  function cover([x, y]) {
    const photo = $('mapPhoto'), { width, height } = $('map').getBoundingClientRect(), w = +photo.getAttribute('width'), tall = +photo.getAttribute('height');
    if (!on || !App.state.mapImageUrl || !layers.photo || !w || !tall || !width) return false;
    const z = Math.max(width / w, height / tall);
    view.home = z;   // the photo is clear here, and falls back only closer in
    view.moved = true;
    go({ z, x: clamp(width / 2 - x * z, width - w * z, 0), y: clamp(height / 2 - y * z, height - tall * z, 0) });
    return true;
  }

  // ── moving it: one motion at a time ──
  const calm = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let moving = 0;
  function halt() {
    root.cancelAnimationFrame(moving);
    moving = 0;
    wheel.on = false;
  }
  /** `step` is asked on every frame, with the time since the last, until it says that it is done. */
  function run(step) {
    let last = 0;
    const frame = now => {
      const done = step(last ? Math.min(50, now - last) : 16);
      last = now;
      moving = done ? 0 : root.requestAnimationFrame(frame);
      applyView();
    };
    moving = root.requestAnimationFrame(frame);
  }
  /** To another view, eased: the middle of the map in a straight line, the zoom by equal ratios, so near and far read as one movement. */
  function go(to, eased, ms = 280) {
    halt();
    const rect = $('map').getBoundingClientRect();
    if (!eased || calm() || !rect.width) {
      Object.assign(view, to);
      applyView();
      return;
    }
    const mid = v => [(rect.width / 2 - v.x) / v.z, (rect.height / 2 - v.y) / v.z], from = view.z, a = mid(view), b = mid(to);
    let t = 0;
    run(dt => {
      t += dt;
      const k = clamp(t / ms, 0, 1), e = 1 - (1 - k) ** 3, z = from * (to.z / from) ** e;
      Object.assign(view, k === 1 ? to : { z, x: rect.width / 2 - (a[0] + (b[0] - a[0]) * e) * z, y: rect.height / 2 - (a[1] + (b[1] - a[1]) * e) * z });
      return k === 1;
    });
  }
  /** The view after a zoom about a point of the screen. */
  function zoomed(cx, cy, factor) {
    const rect = $('map').getBoundingClientRect(), px = cx - rect.left, py = cy - rect.top, z = clamp(view.z * factor, 0.05, 60);
    return { z, x: px - (px - view.x) * (z / view.z), y: py - (py - view.y) * (z / view.z) };
  }
  function closer(factor, cx, cy) {
    const r = $('map').getBoundingClientRect();
    view.moved = true;
    go(zoomed(cx ?? r.left + r.width / 2, cy ?? r.top + r.height / 2, factor), true, 200);
  }
  // The wheel sets where the zoom is headed and the view closes a share of what is left on every frame, about the point under the pointer.
  // A trackpad and a pinch send many small moves and are followed almost directly.
  const wheel = { on: false, to: 1, px: 0, py: 0, wx: 0, wy: 0, tau: 0 };
  function turned(e) {
    e.preventDefault();
    const rect = $('map').getBoundingClientRect(), px = e.clientX - rect.left, py = e.clientY - rect.top, d = e.deltaY * [1, 33, rect.height][e.deltaMode], fine = e.ctrlKey || Math.abs(d) < 50, going = wheel.on;
    halt();
    Object.assign(wheel, { px, py, wx: (px - view.x) / view.z, wy: (py - view.y) / view.z, tau: fine ? 40 : 90 });
    wheel.to = clamp((going ? wheel.to : view.z) * Math.exp(-d * (e.ctrlKey ? 0.01 : Math.log(1.25) / 100)), 0.05, 60);
    wheel.on = true;
    view.moved = true;
    const step = dt => {
      const gap = Math.log(wheel.to / view.z), by = calm() ? gap : gap * (1 - Math.exp(-dt / wheel.tau)), done = Math.abs(gap - by) < 0.0006, z = done ? wheel.to : view.z * Math.exp(by);
      Object.assign(view, { z, x: wheel.px - wheel.wx * z, y: wheel.py - wheel.wy * z });
      wheel.on = !done;
      return done;
    };
    step(16);
    applyView();
    if (wheel.on) run(step);
  }
  /** A drag let go goes on a short way at the speed it had. */
  function coast(trail) {
    const a = trail[0], b = trail[trail.length - 1];
    if (!a || b.t - a.t < 12 || performance.now() - b.t > 60 || calm()) return;
    let vx = (b.x - a.x) / (b.t - a.t), vy = (b.y - a.y) / (b.t - a.t);
    const speed = Math.hypot(vx, vy), most = Math.min(1, 2.4 / speed);
    if (speed < 0.15) return;
    vx *= most;
    vy *= most;
    run(dt => {
      view.x += vx * dt;
      view.y += vy * dt;
      vx *= Math.exp(-dt / 230);
      vy *= Math.exp(-dt / 230);
      return Math.hypot(vx, vy) < 0.01;
    });
  }

  // ── the pointer: pan, pinch, press ──
  const pointers = new Map();
  let hand = null, space = false;
  function down(e) {
    if (e.button > 1) return;
    if (e.button === 1) e.preventDefault();   // no scrolling by the browser on the middle button
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    $('map').setPointerCapture(e.pointerId);
    halt();
    const [a, b] = [...pointers.values()];
    if (b) hand = { d: Math.hypot(a.x - b.x, a.y - b.y) };
    else hand = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, pans: e.button === 1 || space, trail: [] };
    $('map').classList.toggle('panning', !!hand.pans);
  }
  function drag(e) {
    if (!pointers.has(e.pointerId) || !hand) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a, b] = [...pointers.values()];
    if (hand.d) {
      if (!b) return;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      Object.assign(view, zoomed((a.x + b.x) / 2, (a.y + b.y) / 2, d / hand.d), { moved: true });
      hand.d = d;
      applyView();
      return;
    }
    const dx = e.clientX - hand.x, dy = e.clientY - hand.y;
    if (!hand.pans && Math.hypot(dx, dy) <= 4) return;
    hand.pans = true;
    $('map').classList.add('panning');
    Object.assign(view, { x: hand.vx + dx, y: hand.vy + dy, moved: true });
    const now = performance.now();
    hand.trail = [...hand.trail.filter(p => now - p.t <= 90), { t: now, x: e.clientX, y: e.clientY }];
    applyView();
  }
  function up(e) {
    if (!pointers.delete(e.pointerId)) return;
    const was = hand;
    if (pointers.size) return;
    hand = null;
    $('map').classList.remove('panning');
    if (!was || was.d || e.type === 'pointercancel') return;
    if (was.pans) coast(was.trail);
    else tell('tap', e);
  }

  function init() {
    const svg = $('map');
    for (const [name, act] of [['pointerdown', down], ['pointermove', drag], ['pointerup', up], ['pointercancel', up]]) svg.addEventListener(name, act);
    svg.addEventListener('wheel', turned, { passive: false });
    svg.addEventListener('dblclick', e => closer(1.8, e.clientX, e.clientY));
    for (const name of ['auxclick', 'dragstart']) svg.addEventListener(name, e => e.preventDefault());   // text swept over is never dragged off the map: the pan would lose the pointer
    root.addEventListener('keydown', e => {
      if (!on || e.code !== 'Space' || /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName || '')) return;
      space = true;
      svg.classList.add('pan-ready');
      e.preventDefault();
    });
    root.addEventListener('keyup', e => {
      if (e.code !== 'Space') return;
      space = false;
      svg.classList.remove('pan-ready');
    });
    $('mapZoomIn').addEventListener('click', () => closer(1.5));
    $('mapZoomOut').addEventListener('click', () => closer(1 / 1.5));
    $('mapFit').addEventListener('click', () => fit(true));
    $('mapPhotoToggle').addEventListener('click', () => {
      layers.photo = !layers.photo;
      drawPhoto();
    });
    // how the grower likes to see the photo is this computer's, not the plan's
    layers.dim = kept() !== '0';
    $('mapDimToggle').addEventListener('click', () => {
      layers.dim = !layers.dim;
      keep(layers.dim ? '1' : '0');
      drawPhoto();
    });
    new ResizeObserver(() => {
      if (on && !view.moved) fit();
    }).observe(svg);
    App.on('plan', () => {
      if (on && !source) draw();   // the layout being edited takes the new plan in first, and has it drawn (redraw)
    });
  }
  const DIM = 'lrf.layout.dimPhoto';
  const kept = () => {
    try {
      return root.localStorage.getItem(DIM);
    } catch (_) {
      return null;   // a browser that keeps nothing still works
    }
  };
  const keep = value => {
    try {
      root.localStorage.setItem(DIM, value);
    } catch (_) { /* as above */ }
  };

  // ── what Edit layout asks ──
  /**
   * The ground comes on the page (Edit layout opens) and goes. It comes as it was left, or whole where it was never moved.
   * of: a function that gives the { plan, engine } to measure and draw in place of the farm's own, for as long as it is open.
   * figures: a function that gives the boxes of what is drawn over the ground, { l, r, t, b } on the screen, for the names to keep clear of.
   */
  function lock(open, of = null, figures = null) {
    on = !!open;
    source = on ? of : null;
    over = (on && figures) || (() => []);
    marked = null;
    $('map').removeAttribute('data-pale');
    halt();
    if (!on) return;
    draw();
    const r = $('map').getBoundingClientRect(), inView = p => p.x1 * view.z + view.x > 0 && p.x0 * view.z + view.x < r.width && p.y1 * view.z + view.y > 0 && p.y0 * view.z + view.y < r.height;
    if (!view.moved || (plates.length && !plates.some(inView))) fit();
  }
  const toWorld = (cx, cy) => {
    const rect = $('map').getBoundingClientRect();
    return [(cx - rect.left - view.x) / view.z, (cy - rect.top - view.y) / view.z];
  };
  /** The bed under a point of the screen, or the closest within `reach` pixels: beds are thin. */
  function nearest(cx, cy, reach) {
    const [wx, wy] = toWorld(cx, cy);
    let best = null, least = reach / view.z;
    for (const [id, { geo }] of beds) {
      const [x, y] = Geo.into(geo.rot, wx - geo.x, wy - geo.y), d = geo.shape === 'circle' ? Math.max(0, Math.hypot(x, y) - geo.W / 2) : Math.hypot(Math.max(Math.abs(x) - geo.W / 2, 0), Math.max(Math.abs(y) - geo.L / 2, 0));
      if (d < least) [least, best] = [d, id];
    }
    return best;
  }

  // ── what is measured by it: worked out from the plan as it is now, drawn or not ──
  const plain = (id, geo) => ({ id, x: geo.x, y: geo.y, rot: geo.rot, W: geo.W, L: geo.L, round: geo.shape === 'circle', placed: geo.placed });
  /** A space as plain geometry: its middle, its turn and its size in map pixels (js/mapgeo.js). */
  function shapeOf(id) {
    const item = listed().get(id);
    return item ? plain(id, item.geo) : null;
  }
  /** Those of these beds that have a place of their own on the map. */
  function places(list) {
    measure();
    return list.map(b => plain(b.id, geometry(b, {}))).filter(x => x.placed);
  }
  const now = act => (...args) => {
    measure();
    return act(...args);
  };

  /** Drawn again from its source, which has changed. */
  const redraw = () => {
    if (on) draw();
  };

  root.LRFMap = { init, lock, redraw, mark, watch: fn => watchers.push(fn), shapeOf, places, spaces: () => [...listed().keys()], groundOf: now(groundOf), outlineOf: now(outlineOf), feetPerPx: now(() => feetPerPx), seatsOf,
    cellsOf: id => (listed().get(id) || { geo: { cells: null } }).geo.cells, element: id => (beds.get(id) || { g: null }).g, toWorld, toScreen: onScreen, lineOf, roundOf, upperEnd, nearest, fit, fitSpaces, fitShapes, cover, zoom: () => view.z };
})(window);
