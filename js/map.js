/* Little River Farm Planner — the farm map.
 *
 * Every growing space is drawn from its saved position, rotation and real
 * dimensions over the farm photo. Inside a bed each planting is drawn where it
 * actually sits: its feet along the bed and its rows across it. Colour is the
 * crop; the pale tint is a crop still growing, the full colour one being picked.
 *
 * On the map you can
 *   drop a crop from the library on a bed (it goes in on the planning date),
 *   pick a planting up and move it to other ground (Alt leaves a copy),
 *   drag the ends of the selected planting to lengthen or shorten it.
 * A drag on open ground pans; the wheel zooms; hold Space to pan from anywhere.
 *
 * Moves of the view that the grower asks for with a button, a garden's name or a double click are eased. The wheel is not:
 * every turn of it zooms at once, about the pointer. A move asked for by another part of the planner (fit, fitGarden) lands at once too.
 * Pots and crates: each crop keeps the same containers for as long as it stands (see seatsOf).
 * Editing the layout itself (moving, sizing, adding beds) lives in mapedit.js, which borrows this map through
 * lock(), watch() and the small readers at the foot of this file.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, Rails = root.LRFRails, Geo = root.LRFMapGeo, Draw = root.LRFMapDraw;
  const { s, h, clear, day, span, num } = UI;
  const $ = UI.$;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  let fitIds = new Set();   // the spaces Fit farm last framed
  const view = { x: 0, y: 0, z: 1, home: 1, fitted: false, moved: false };   // moved: the grower has panned or zoomed since the farm was last fitted
  // the view a pick moved the map away from, to glide back to when nothing is picked; forgotten as soon as the grower moves the map
  // revealDue: a pick asked to be kept clear while the view was gliding, looked at again where the glide lands (Codex on #146)
  let returnTo = null, revealRaf = 0, revealDue = false;
  let photoSeen = null;   // the photo the view was last fitted to: one that arrives after the first fit is fitted to in its turn
  const beds = new Map();       // bedId -> { bed, geo, g, base, fills, tag, parts, status, drop }
  const gardenSize = new Map(); // gardenId -> number of spaces drawn
  const gardenBoxes = new Map(); // gardenId -> { id, name, count, box, items }
  let plateWorld = [];           // [{ id, x0, x1, y0, y1 }] in world coordinates, filled by build()
  let bedList = [];              // plain array mirror of beds.values() for zero-allocation frame rendering
  let plateDraw = [];            // plain plate geometry for js/mapdraw.js
  let gardenDraw = [];           // plain garden label entries for js/mapdraw.js
  let photoInfo = { w: 2000, h: 1200 };
  let canvasEl = null;
  let useCanvas = false;
  let mapFocused = false;
  let hoveredGardenId = null;
  let cachedMapRect = null;
  let svgViewDirty = false;
  let svgLabelsDirty = false;
  let wasMoving = false;
  let editObserver = null;
  let zRows = false;
  let zTags = false;
  let photoOpacity = 1;
  let notesEl = null, lastNoteKey = '', paintGen = 0, lastLabelState = '', hoveredBedId = null;
  const DIM_KEY = 'lrf.map.dimPhoto';
  // Labels: Off, Names, or Names and call-outs (the owner's word, Dec 10, #294), kept in this browser. Call-outs come only once the
  // beds are big enough on screen to work on: the middle bed's long side in view at CALLOUT_PX or more (the issue's "about 60";
  // 48 lets a block of 4 ft beds seen whole have its call-outs), never at Fit farm or wider.
  const LABELS_KEY = 'lrf.map.labels', CALLOUT_PX = 48;
  const LABEL_CHOICES = [['off', 'Off', 'No names on the map'], ['names', 'Names', 'Garden and bed names, and the crops that fit'], ['callouts', 'Names and call-outs', 'Call-outs name crop and variety once you zoom in to work']];
  let labelMode = 'callouts';
  let layers = { photo: true, dim: false, labels: true }, highlightCrop = null, highlightGroup = null, feetPerPx = 0.1, raf = 0, spaceDown = false;
  // While the layout is being edited this map only moves the view: picking, dragging and hover cards are the editor's.
  let locked = false;
  const watchers = [];
  const tell = (what, detail) => { for (const fn of watchers) fn(what, detail); };
  const isMoving = () => !!(gliding || chase.raf || (gesture && (gesture.kind === 'pan' || gesture.kind === 'pinch')));

  function drawCanvas() {
    if (!useCanvas || !canvasEl || !Draw || App.state.view !== 'map') {
      return;
    }
    const moving = isMoving();
    if (!moving || !cachedMapRect) {
      cachedMapRect = $('map').getBoundingClientRect();
    }
    if (!cachedMapRect || !(cachedMapRect.width > 0) || !(cachedMapRect.height > 0)) {
      return;
    }
    const map = $('map');
    const Lens = root.LRFMapLens;
    const onPhoto = !!(App.state.mapImageUrl && layers.photo);
    const scene = {
      mapRect: cachedMapRect,
      cardOn: document.body.dataset.card === 'on',
      view,
      photo: {
        w: photoInfo.w,
        h: photoInfo.h,
        opacity: photoOpacity,
      },
      plates: plateDraw,
      beds: bedList,
      gardens: gardenDraw,
      flags: {
        onPhoto,
        dim: layers.dim,
        labels: layers.labels,
        layout: !!document.body.dataset.layout,
        lensOn: !!Lens && Lens.lens() !== 'crop',
        armed: document.body.classList.contains('armed'),
        dropping: map.classList.contains('dropping'),
        wholeSeason: seasonOn(),
        zRows,
        zTags,
        hoveredBedId,
        hoveredGardenId,
        mapFocused,
        keyBed,
        moving,
      },
    };
    Draw.render(canvasEl, scene);
  }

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
    return root.LRFMapGeo.outlineOn(box, o.map(p => [+p[0], +p[1]]), scaleOf(garden) / feetPerPx);
  }
  function geometry(bed, slot) {
    const eng = App.state.engine, g = eng.gardenOf(bed) || {}, map = App.state.plan.map || {};
    const pxPerFt = scaleOf(g) / feetPerPx;
    let w, l, shape = 'rect', ft = 0, cells = null;
    if (eng.isCt(bed)) {
      const type = eng.ctOf(bed), [cw, cl] = eng.ctDims(type), count = Math.max(1, Math.floor(+bed.count || 1)), cfg = bed.potLayout || {};
      const gap = typeof cfg.gapFt === 'number' && cfg.gapFt >= 0 && cfg.gapFt <= 100 ? cfg.gapFt : 0, aisle = root.LRFMapGeo.aisleOf(cfg);
      const grid = root.LRFMapGeo.crateGrid({ count, columns: Number.isInteger(cfg.columns) && cfg.columns > 0 ? cfg.columns : 0, across: cfg.across, cw, cl, gap, aisle }), columns = grid.columns;
      w = grid.W; l = grid.L; shape = 'cells';
      const px = root.LRFMapGeo.crateGrid({ count, columns, across: cfg.across, cw: cw * pxPerFt, cl: cl * pxPerFt, gap: gap * pxPerFt, aisle: aisle * pxPerFt });
      cells = { count, columns, w: cw * pxPerFt, l: cl * pxPerFt, gap: gap * pxPerFt, round: type.shape === 'round', grid: px, band: px.bands > 1 ? px.across * px.rows : 0 };
    } else if (eng.isTower(bed)) { w = l = 3; shape = map.towerShape === 'square' ? 'rect' : 'circle'; }
    else { w = +bed.w || 1; l = +bed.l || 1; ft = eng.isSoilBed(bed) ? eng.capOf(bed) : 0; }
    const px = bed.px && Number.isFinite(+bed.px.x) && Number.isFinite(+bed.px.y) ? bed.px : slot;
    return { x: +px.x, y: +px.y, rot: +px.rot || 0, W: Math.max(1, w * pxPerFt), L: Math.max(1, l * pxPerFt), shape, ft, cells, placed: px === bed.px };
  }
  /** Rotation that keeps text readable: `base` is the text direction inside the bed (0 across, -90 along). */
  function upright(rot, base) {
    let a = ((rot + base) % 360 + 540) % 360 - 180;
    return a > 90 || a < -90 ? base + 180 : base;
  }
  const bedTransform = geo => `translate(${geo.x} ${geo.y}) rotate(${geo.rot})`;

  let mapStale = false;
  let paintStale = false;
  let selStale = false;
  let ghostsStale = false;
  function ensureBuilt() {
    if (!mapStale) return;
    build();
  }

  function build() {
    mapStale = false;
    paintStale = false;
    selStale = false;
    ghostsStale = false;
    const plan = App.state.plan, eng = App.state.engine, map = plan.map || {}, world = $('mapBeds'), labels = $('mapGardens'), plates = $('mapPlates');
    const hasPhoto = !!App.state.mapImageUrl;
    feetPerPx = +map.ftPerPx > 0 ? +map.ftPerPx : eng.lib.blankFeetPerPx;
    clear(world); clear(labels); clear(plates); clear($('mapOver')); beds.clear(); gardenSize.clear(); gardenBoxes.clear(); plateWorld = []; bedList = []; plateDraw = []; gardenDraw = []; seated.clear(); lastNoteKey = ''; lastLabelState = ''; lastTipKey = ''; hoveredBedId = null; hoveredGardenId = null; paintGen++;
    const photo = $('mapPhoto');
    photoInfo = { w: +(map.imgW || 2000), h: +(map.imgH || 1200) };
    if (hasPhoto) { photo.setAttribute('href', App.state.mapImageUrl); photo.setAttribute('width', photoInfo.w); photo.setAttribute('height', photoInfo.h); }
    photo.style.display = hasPhoto && layers.photo ? '' : 'none';
    if (useCanvas && Draw) {
      Draw.setPhoto(hasPhoto && layers.photo ? App.state.mapImageUrl : '', () => {
        if (App.state.view === 'map') {
          drawCanvas();
        }
      });
    }
    // the photo lies on the page as a sheet: a crisp edge with a soft shadow under it, the planner's own paper around it (his word, Dec 3)
    $('mapSheet').style.display = photo.style.display;
    $('map').classList.toggle('on-photo', hasPhoto && layers.photo);
    $('map').classList.toggle('photo-dim', hasPhoto && layers.photo && layers.dim);
    $('mapPhotoToggle').hidden = !hasPhoto;

    const slots = unplacedSlots(plan, eng), shows = App.shows(eng);
    for (const bed of plan.beds) {
      if (bed.active === false || (eng.gardenOf(bed) || {}).active === false || eng.isPool(bed)) continue;
      if (!shows.bed(bed) || !shows.garden(eng.gardenOf(bed))) continue;   // Towers or Crates and containers off (#355): not drawn, still kept
      const geo = geometry(bed, slots.get(bed.id) || { x: 0, y: 0, rot: 0 });
      const g = s('g.bed', { transform: bedTransform(geo), 'data-bed': bed.id });
      const shape = cls => geo.shape === 'circle' ? s('circle.' + cls, { r: geo.W / 2 }) : s('rect.' + cls, { x: -geo.W / 2, y: -geo.L / 2, width: geo.W, height: geo.L, rx: Math.min(geo.W, geo.L) * (geo.shape === 'cells' ? 0.04 : 0.1) });
      const base = shape('bed-base'), fills = s('g.bed-fills'), edge = shape('bed-edge');
      const tag = s('text.bed-tag', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }, String(bed.bed));
      g.append(base, fills, edge, tag);
      world.append(g);
      const item = {
        id: bed.id,
        bed,
        geo,
        halfDiag: Math.hypot(geo.W, geo.L) / 2,
        g,
        base,
        fills,
        tag,
        parts: [],
        shapes: [],
        rows: [],
        tagDraw: null,
        lensDraw: null,
        liveGeo: null,
      };
      beds.set(bed.id, item);
      bedList.push(item);
    }
    // A plate under each garden lifts its beds off the photo; the name sits cleanly above its plate.
    for (const garden of plan.gardens) {
      const own = [...beds.values()].filter(x => x.bed.gardenId === garden.id);
      if (!own.length) continue;
      gardenSize.set(garden.id, own.length);
      const rots = own.map(x => ((x.geo.rot % 180) + 180) % 180).sort((a, b) => a - b), theta = rots[Math.floor(rots.length / 2)], t = -theta * Math.PI / 180;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const { geo } of own) for (const [cx, cy] of corners(geo)) {
        const px = cx * Math.cos(t) - cy * Math.sin(t), py = cx * Math.sin(t) + cy * Math.cos(t);
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      const pad = 1.6 / feetPerPx, ground = groundOf(garden);
      let plateTopY, plateBotY, plateLeftX, plateRightX;
      // a garden with a ground of its own is drawn to it; any other round its spaces, a margin out
      const traced = ground && outlineOf(garden);
      if (traced) {
        plates.append(s('polygon.plate', { points: traced.map(p => p.map(n => n.toFixed(2)).join(',')).join(' '), 'data-garden': garden.id, 'data-outline': traced.length }));
        plateLeftX = Math.min(...traced.map(p => p[0]));
        plateRightX = Math.max(...traced.map(p => p[0]));
        plateTopY = Math.min(...traced.map(p => p[1]));
        plateBotY = Math.max(...traced.map(p => p[1]));
        plateDraw.push({ id: garden.id, kind: 'poly', pts: traced, x0: plateLeftX, x1: plateRightX, y0: plateTopY, y1: plateBotY });
      } else if (ground) {
        const rxCorner = Math.min(pad * 0.9, ground.W / 4, ground.L / 4);
        plates.append(s('rect.plate', { transform: `translate(${ground.x} ${ground.y}) rotate(${ground.rot})`, x: -ground.W / 2, y: -ground.L / 2, width: ground.W, height: ground.L, rx: rxCorner, 'data-garden': garden.id }));
        const gPts = corners(ground);
        plateLeftX = Math.min(...gPts.map(p => p[0]));
        plateRightX = Math.max(...gPts.map(p => p[0]));
        plateTopY = Math.min(...gPts.map(p => p[1]));
        plateBotY = Math.max(...gPts.map(p => p[1]));
        plateDraw.push({ id: garden.id, kind: 'rect', tx: ground.x, ty: ground.y, rot: ground.rot, x: -ground.W / 2, y: -ground.L / 2, w: ground.W, h: ground.L, rxCorner, x0: plateLeftX, x1: plateRightX, y0: plateTopY, y1: plateBotY });
      } else {
        const rxCorner = pad * 0.9;
        plates.append(s('rect.plate', { transform: `rotate(${theta})`, x: x0 - pad, y: y0 - pad, width: x1 - x0 + 2 * pad, height: y1 - y0 + 2 * pad, rx: rxCorner, 'data-garden': garden.id }));
        const c = Math.cos(theta * Math.PI / 180), sn = Math.sin(theta * Math.PI / 180);
        const platePts = [[x0 - pad, y0 - pad], [x1 + pad, y0 - pad], [x0 - pad, y1 + pad], [x1 + pad, y1 + pad]].map(([u, v]) => [u * c - v * sn, u * sn + v * c]);
        plateLeftX = Math.min(...platePts.map(p => p[0]));
        plateRightX = Math.max(...platePts.map(p => p[0]));
        plateTopY = Math.min(...platePts.map(p => p[1]));
        plateBotY = Math.max(...platePts.map(p => p[1]));
        plateDraw.push({ id: garden.id, kind: 'rect', tx: 0, ty: 0, rot: theta, x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad, rxCorner, x0: plateLeftX, x1: plateRightX, y0: plateTopY, y1: plateBotY });
      }
      plateWorld.push({ id: garden.id, x0: plateLeftX, x1: plateRightX, y0: plateTopY, y1: plateBotY });
      const box = bounds(own);
      gardenBoxes.set(garden.id, { id: garden.id, name: garden.name, count: own.length, box, items: own });
      const gx = (box.x0 + box.x1) / 2;
      const gl = s('g.garden-label', { 'data-garden': garden.id, 'data-gx': gx.toFixed(2), 'data-gy': plateTopY.toFixed(2), 'data-gb': plateBotY.toFixed(2) },
        s('title', `Zoom to ${garden.name}`),
        s('rect.garden-pill'),
        s('text', { 'text-anchor': 'middle' }, garden.name));
      labels.append(gl);
      gardenDraw.push({
        id: garden.id,
        name: garden.name,
        count: own.length,
        gx,
        gy: plateTopY,
        gb: plateBotY,
        ty: plateTopY,
        sw: 80,
        sh: 18,
        show: false,
        el: gl,
      });
    }
    gardenDraw.sort((a, b) => b.count - a.count);
    // The photo kept in the browser is read after the plan is ready: the first fit frames the spaces alone. When it comes (or goes,
    // or changes shape) the farm is framed again with it, unless the grower has moved the map since; then it is only held to it.
    const photoNow = hasPhoto ? `${map.imgW || 2000}x${map.imgH || 1200}` : '', photoCame = view.fitted && photoSeen !== null && photoNow !== photoSeen;
    photoSeen = photoNow;
    // With no photo nothing else brings the farm into view when it arrives after the first fit (an empty or sample plan, then the grower's
    // own): a farm whose spaces are none of those fitted is framed as Fit farm frames it, unless the grower has moved the map since.
    const strange = !hasPhoto && !view.moved && !locked && beds.size > 0 && ![...beds.keys()].some(id => fitIds.has(id));
    if ((!view.fitted && !locked) || strange || (photoCame && !view.moved && !cardOnMap())) {
      fit();
      if (strange && ![...beds.keys()].some(id => fitIds.has(id))) view.fitted = false;   // the map is not on the page yet: fitted when it is
    }
    paint(); applyView();
    if (photoCame) rebound(false);
    tell('build');
  }
  function corners(geo) {
    const r = geo.rot * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), out = [];
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const bx = dx * geo.W / 2, by = dy * geo.L / 2; out.push([geo.x + bx * c - by * sn, geo.y + bx * sn + by * c]); }
    return out;
  }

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
  function bounds(items) {
    const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const { geo } of items) for (const [x, y] of corners(geo)) { box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y); }
    return box;
  }

  // ── what stands where on the planning date ──
  /** A planting's rectangle in the bed's own drawing space. */
  const boxOf = (geo, f) => { const k = geo.L / geo.ft, a1 = Math.min(f.a1, geo.ft); return { x: geo.W * (f.x0 - 0.5), y: geo.L / 2 - a1 * k, w: geo.W * (f.x1 - f.x0), h: Math.max(0, a1 - f.a0) * k }; };
  // a colour made deeper: every part of it brought toward black by the share k
  const shade = (hex, k) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); return m ? '#' + [1, 2, 3].map(i => Math.round(parseInt(m[i], 16) * (1 - k)).toString(16).padStart(2, '0')).join('') : hex; };
  // relative luminance (0..1) so bed labels pick crisp white ink on dark/picking fills and forest ink on pale fills
  const lum = hex => {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return 1;
    const f = h2 => { const c = parseInt(h2, 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(m[1]) + 0.7152 * f(m[2]) + 0.0722 * f(m[3]);
  };
  const shortName = name => String(name || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const PICK = 0.3, ROWS = 0.22;   // a bed being picked is this much deeper than one still growing; row lines this much deeper than their bed
  // which spaces grow each crop: a space counts once for a crop, however many plantings of it it holds
  const tally = (counts, cropId, bedId) => { let set = counts.get(cropId); if (!set) counts.set(cropId, set = new Set()); set.add(bedId); };
  // with one group, or one crop of it, shown alone: does a bed that grows these crops stay clear?
  const shownAlone = crops => highlightCrop ? crops.some(c => c.id === highlightCrop) : !highlightGroup || crops.some(c => App.state.engine.colorGroup(c).id === highlightGroup);

  // ── pots and crates: a crop keeps its containers ──
  // Which containers of a group each planting stands in is worked out for the whole season at once (Geo.seats): first in,
  // first seated, side by side where there is room. So a crop is drawn in the same crates from the day it goes in to the
  // day its ground is free again, and nothing shuffles when the planning date moves. A planting may carry `seat`, the
  // first container chosen for it by hand; it is kept whenever those containers are free.
  const seated = new Map();   // bedId -> Map(planting id -> [container index]); forgotten whenever the plan changes
  const EPOCH = new Date(2000, 0, 1);
  /** Every crop of a group for the season, as Geo.seats takes them. `trial` tries one planting in another place: { id, seat }. */
  function seatsFor(bed, count, trial) {
    const eng = App.state.engine, byKey = new Map();
    for (const p of eng.plantingsIn(bed.id)) {
      const r = eng.calc(p);
      if (!r) continue;
      const key = eng.standKey(p) || p.id, through = eng.occupancyThrough(p, r), seat = trial && trial.id === p.id ? trial.seat : p.seat;
      const item = { id: key, ids: [p.id], from: E.dayDiff(eng.occupancyFrom(p, r), EPOCH), to: through === Infinity ? 1e9 : E.dayDiff(through, EPOCH), n: Math.max(1, Math.round(r.len)), crop: p.cropId, pin: Number.isInteger(seat) ? seat : undefined };
      const had = byKey.get(key);   // one stand kept over several plantings takes one place
      if (had) { had.ids.push(p.id); had.from = Math.min(had.from, item.from); had.to = Math.max(had.to, item.to); had.n = Math.max(had.n, item.n); if (had.pin === undefined || (trial && trial.id === p.id)) had.pin = item.pin; }
      else byKey.set(key, item);
    }
    const cells = (beds.get(bed.id) || {}).geo, band = cells && cells.cells ? cells.cells.band : 0;
    const byStand = Geo.seats([...byKey.values()], count, { band }), out = new Map();
    for (const item of byKey.values()) for (const id of item.ids) out.set(id, byStand.get(item.id) || []);
    return out;
  }
  function seatsOf(bed, count) {
    if (!seated.has(bed.id)) seated.set(bed.id, seatsFor(bed, count));
    return seated.get(bed.id);
  }
  /** The container of a group under a screen point, or null between or beyond them. */
  function cellAt(item, cx, cy) {
    const { geo } = item, c = geo.cells, rect = $('map').getBoundingClientRect(), a = -geo.rot * Math.PI / 180;
    const wx = (cx - rect.left - view.x) / view.z - geo.x, wy = (cy - rect.top - view.y) / view.z - geo.y;
    const bx = wx * Math.cos(a) - wy * Math.sin(a) + geo.W / 2, by = wx * Math.sin(a) + wy * Math.cos(a) + geo.L / 2;
    return c.grid.at(bx, by);
  }
  /**
   * Where a crop picked up in its own group of containers would stand if set down at `cell`: it moves as far as the
   * pointer has, stays whole inside the group, and is `free` when no crop that goes in before it holds those containers.
   * (Crops that go in later make room: their places are worked out after it.)
   */
  function reseat(held, cell) {
    const eng = App.state.engine, p = held && eng.planting(held.plantingId), item = p && beds.get(p.bedId);
    if (!item || !item.geo.cells || cell == null || held.cell == null) return null;
    const count = item.geo.cells.count, now = seatsOf(item.bed, count).get(p.id) || [];
    if (!now.length) return null;
    const start = clamp(now[0] + cell - held.cell, 0, Math.max(0, count - now.length)), got = seatsFor(item.bed, count, { id: p.id, seat: start }).get(p.id) || [];
    return { p, item, start, n: now.length, same: start === now[0] && got.length === now.length, free: got.length === now.length && got[0] === start && got[got.length - 1] === start + now.length - 1 };
  }
  /** The longest unbroken run of a crop's containers along a line or down a row (never across an aisle): where its name is written. */
  function longestRun(indexes, c) {
    if (!indexes || !indexes.length) return null;
    const g = c.grid, set = new Set(indexes), cell = new Map(indexes.map(i => [g.rc(i).join(','), i]));
    let best = null;
    // every run along a line first, then down a row, each from the lowest container: ties go as they always have
    const byLine = [...indexes].sort((a, b) => a - b), byRow = [...indexes].sort((a, b) => g.rc(a)[1] - g.rc(b)[1] || g.rc(a)[0] - g.rc(b)[0]);
    for (const [dir, list] of [['row', byLine], ['col', byRow]]) for (const i of list) {
      const [r, col] = g.rc(i);
      {
        const prev = dir === 'row' ? cell.get(`${r},${col - 1}`) : cell.get(`${r - 1},${col}`);
        if (prev != null && g.band(prev) === g.band(i)) continue;   // not the start of a run
        let last = i, n = 1;
        for (;;) {
          const [lr, lc] = g.rc(last), next = dir === 'row' ? cell.get(`${lr},${lc + 1}`) : cell.get(`${lr + 1},${lc}`);
          if (next == null || !set.has(next) || g.band(next) !== g.band(last)) break;
          last = next; n++;
        }
        const px = dir === 'row' ? n * c.w + (n - 1) * c.gap : n * c.l + (n - 1) * c.gap;
        if (!best || px > best.px) best = { dir, n, px, first: i, last };
      }
    }
    return best;
  }
  /** Where a run's name sits in its group, about the group's middle. */
  const runPart = (geo, c, run) => { const [x0, y0] = c.grid.pos(run.first), [x1, y1] = c.grid.pos(run.last);
    return run.dir === 'row' ? { w: run.px, l: c.l, cx: -geo.W / 2 + (x0 + x1 + c.w) / 2, cy: -geo.L / 2 + y0 + c.l / 2, along: false }
      : { w: c.w, l: run.px, cx: -geo.W / 2 + x0 + c.w / 2, cy: -geo.L / 2 + (y0 + y1 + c.l) / 2, along: true }; };

  // ── the whole season at once ──
  // "Whole season" shows, in every space, everything it grows this year: one band per crop, first crop
  // first, each band as large as its share of the ground and the days it holds it. A tower is a pie; pots and crates are counted out.
  // It is one of the four choices of the key's heading (js/maplens.js), so it and a lens can never both be on.
  // While the layout is edited the map draws the ground as always, and the bands come back after it.
  const seasonOn = () => !document.body.dataset.layout && !!root.LRFMapLens && root.LRFMapLens.choice() === 'season';
  /** What a space grows over the plan's year: runs of one crop in the order they go in (pots and crates: one entry per crop). */
  function seasonOf(eng, bed) {
    const y0 = new Date(App.planYear(), 0, 1), y1 = new Date(App.planYear(), 11, 31), cap = eng.capOf(bed) || 1, byCrop = eng.isCt(bed) || eng.isRack(bed), runs = [];
    const items = eng.plantingsIn(bed.id).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r).sort((a, b) => a.r.field - b.r.field || String(a.p.id).localeCompare(String(b.p.id)));
    for (const { p, r } of items) {
      const through = eng.occupancyThrough(p, r), from = eng.occupancyFrom(p, r) < y0 ? y0 : eng.occupancyFrom(p, r), to = through === Infinity || through > y1 ? y1 : through, days = E.dayDiff(to, from) + 1;
      if (days <= 0) continue;
      const share = r.tw ? 1 : Math.min(1, Math.max(0.02, (r.len || cap) / cap));
      let run = byCrop ? runs.find(x => x.c.id === r.c.id) : runs.length && runs[runs.length - 1].c.id === r.c.id ? runs[runs.length - 1] : null;
      if (!run) runs.push(run = { c: r.c, weight: 0, list: [], from: r.field, first: r.first, last: r.last, varieties: new Set() });
      run.weight += days * share; run.list.push(p);
      if (r.c.vname) run.varieties.add(r.c.vname);
      if (r.first < run.first) run.first = r.first;
      if (r.last > run.last) run.last = r.last;
    }
    const total = runs.reduce((n, x) => n + x.weight, 0) || 1;
    for (const run of runs) run.part = run.weight / total;
    return runs;
  }
  const wedge = (r, a0, a1) => { const at = a => `${r * Math.sin(a)} ${-r * Math.cos(a)}`; return `M0 0L${at(a0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${at(a1)}Z`; };
  function paintSeason() {
    const eng = App.state.engine, counts = new Map(), sel = App.state.sel, selPlanting = sel && sel.type === 'planting' ? sel.id : null;
    for (const item of beds.values()) {
      const { bed, geo, g, fills } = item, runs = seasonOf(eng, bed);
      clear(fills); item.parts = []; item.shapes = []; item.rows = []; item.resting = false; item.status = eng.bedStatus(bed, App.state.date); item.season = runs;
      const holdsSel = !!selPlanting && runs.some(x => x.list.some(p => p.id === selPlanting));
      // where the bed's own starting end points on the page: down or right means the bands run from the other end
      const turn = (geo.rot || 0) * Math.PI / 180, flip = -Math.sin(turn) + Math.cos(turn) > 0;
      for (const run of runs) tally(counts, run.c.id, bed.id);   // a space counts once for a crop, however often it returns
      let at = 0;
      runs.forEach((run, k) => {
        const color = eng.cropColor(run.c), attrs = { fill: color, class: 'bed-fill pick season', 'data-crop': run.c.id };
        const crop = run.c.name, shortCrop = shortName(crop), dark = lum(color) < 0.31;
        const a0 = at, a1 = k === runs.length - 1 ? 1 : at + run.part;
        at = a1;
        if (geo.shape === 'circle') {
          if (runs.length === 1) {
            fills.append(s('circle', { ...attrs, r: geo.W / 2 }));
            item.shapes.push({ kind: 'circle', fill: color, r: geo.W / 2 });
            item.parts.push({ id: `season-${k}`, crop, shortCrop, variety: '', short: String(bed.bed), dark, w: geo.W, l: geo.L, cx: 0, cy: 0, along: false });
          } else {
            fills.append(s('path', { ...attrs, d: wedge(geo.W / 2, a0 * 2 * Math.PI, a1 * 2 * Math.PI) }));
            item.shapes.push({ kind: 'wedge', fill: color, r: geo.W / 2, a0: a0 * 2 * Math.PI, a1: a1 * 2 * Math.PI });
          }
          return;
        }
        if (geo.cells) {
          const c = geo.cells, i0 = Math.round(a0 * c.count), i1 = Math.max(i0 + (k === runs.length - 1 ? 0 : 1), Math.round(a1 * c.count)), group = s('g', { 'data-crop': run.c.id });
          const idxs = [];
          const pts = [];
          for (let i = i0; i < Math.min(c.count, i1); i++) {
            idxs.push(i);
            const [gx, gy] = c.grid.pos(i), x = -geo.W / 2 + gx, y = -geo.L / 2 + gy;
            if (c.round) {
              group.append(s('circle', { ...attrs, cx: x + c.w / 2, cy: y + c.l / 2, r: c.w * 0.46 }));
              pts.push([x + c.w / 2, y + c.l / 2]);
            } else {
              group.append(s('rect', { ...attrs, x: x + c.w * 0.04, y: y + c.l * 0.04, width: c.w * 0.92, height: c.l * 0.92, rx: c.w * 0.08 }));
              pts.push([x + c.w * 0.04, y + c.l * 0.04]);
            }
          }
          fills.append(group);
          if (pts.length) {
            item.shapes.push({ kind: 'cells', fill: color, round: c.round, cells: pts, cw: c.w * 0.92, ch: c.l * 0.92, r: c.round ? c.w * 0.46 : c.w * 0.08 });
          }
          const singleVar = run.varieties.size === 1 ? [...run.varieties][0] : '';
          if (runs.length === 1) item.parts.push({ id: `season-${k}`, crop, shortCrop, variety: singleVar, color, dark, w: geo.W, l: geo.L, cx: 0, cy: 0, along: geo.L >= geo.W });
          else {
            const lr = longestRun(idxs, c);
            if (lr && lr.n >= 2) {
              item.parts.push({ id: `season-${k}`, crop, shortCrop, variety: '', color, dark, ...runPart(geo, c, lr) });
            }
          }
          return;
        }
        // a band along the bed: the first crop at the end nearer the top or left of the page, so every bed reads the same way
        const hgt = geo.L * (a1 - a0), y = flip ? -geo.L / 2 + geo.L * a0 : geo.L / 2 - geo.L * a1;
        fills.append(s('rect', { ...attrs, x: -geo.W / 2, y, width: geo.W, height: hgt }));
        item.shapes.push({ kind: 'rect', fill: color, x: -geo.W / 2, y, w: geo.W, h: hgt });
        item.parts.push({ id: `season-${k}`, crop, shortCrop, variety: '', color, dark, w: geo.W, l: hgt, cx: 0, cy: y + hgt / 2, along: hgt >= geo.W });
      });
      for (const part of item.parts) {
        const base = geo.shape === 'circle' ? -geo.rot : upright(geo.rot, part.along ? -90 : 0);
        part.el = s('text.bed-label' + (part.dark ? '.light' : ''), { transform: `translate(${part.cx} ${part.cy}) rotate(${base})`, 'text-anchor': 'middle', 'dominant-baseline': 'central', dataset: { hook: 'bed-label' } });
        fills.append(part.el);
      }
      const isDim = !shownAlone(runs.map(x => x.c));
      const isSel = !!(sel && ((sel.type === 'bed' && sel.id === bed.id) || (sel.type === 'opening' && sel.bedId === bed.id)));
      const isSettle = !!(root.LRFCard && root.LRFCard.ringed(bed.id));
      item.planted = runs.length > 0;
      item.dim = isDim;
      item.sel = isSel;
      item.hasSel = holdsSel;
      item.willPlant = false;
      item.named = false;
      item.toSettle = isSettle;
      item.mixing = g.hasAttribute('data-mixing');
      g.setAttribute('class', ['bed', geo.shape === 'circle' ? 'tower' : geo.shape === 'cells' ? 'pots' : '', runs.length ? 'is-planted' : 'is-empty',
        isDim ? 'dim' : '', isSel ? 'sel' : '', holdsSel ? 'has-sel' : '', item.drop || '',
        isSettle ? 'to-settle' : ''].filter(Boolean).join(' '));
    }
    paintLens();
    if (root.LRFCard) root.LRFCard.keyFigure(true);   // the plan's figure in the key, with the card tried (#130)
    paintLegend(counts);
    paintHandles();
    paintGen++;
    drawCanvas();
    scheduleLabels();
  }
  /** Once the "Whole season" button; kept for its callers: on chooses Whole season, off goes to On this date. */
  function setWholeSeason(on) {
    const L = root.LRFMapLens;
    if (!L) return;
    if (on) L.set('season'); else if (L.choice() === 'season') L.set('crop');
  }
  /** Another of the key's four chosen (js/maplens.js): a crop shown alone is let go, and the map is drawn in it. */
  function chosen() { highlightCrop = highlightGroup = null; hideTip(); paint(); }

  function paint() {
    if (!App.state.ready) return;
    paintStale = false;
    selStale = false;
    ghostsStale = false;
    $('mapView').classList.toggle('whole-season', seasonOn());
    if (seasonOn()) { paintSeason(); return; }
    const eng = App.state.engine, date = App.state.date, counts = new Map(), sel = App.state.sel, selPlanting = sel && sel.type === 'planting' ? sel.id : null;
    // a run being planned on the Successions page, after "See them on the Timeline": the spaces it would plant
    const Runs = root.LRFSuccessions, ghosts = Runs ? Runs.ghosts() : null, willPlant = new Set(((ghosts && ghosts.placed) || []).map(x => x.bed.id)), named = new Set((ghosts && ghosts.named) || []);
    for (const item of beds.values()) {
      const { bed, geo, g, fills } = item, status = eng.bedStatus(bed, date), cap = status.cap || 1;
      clear(fills); item.parts = []; item.shapes = []; item.rows = []; item.resting = !!status.resting; item.status = status;
      const here = [...status.crops].sort((a, b) => a.field - b.field || String(a.planting.id).localeCompare(String(b.planting.id)));
      let used = 0, picking = false, holdsSel = false;
      for (const r of here) {
        // picking on the days what it is grown for is picked: something else it sells may be picked on days of its own (E2c part 2)
        const color = eng.cropColor(r.c), ripe = eng.pickingOn(r.planting, r, date), id = r.planting.id;
        const crop = r.c.name, shortCrop = shortName(crop), variety = r.c.vname || '';
        const fill = ripe ? shade(color, PICK) : color, dark = lum(fill) < 0.31;
        const attrs = { fill, 'data-planting': id, class: `bed-fill ${ripe ? 'pick' : 'grow'}${id === selPlanting ? ' sel' : ''}` };
        picking = picking || ripe; holdsSel = holdsSel || id === selPlanting;
        tally(counts, r.c.id, bed.id);
        if (r.tw) {   // a tower is held whole
          if (geo.shape === 'circle') {
            fills.append(s('circle', { ...attrs, r: geo.W / 2 }));
            item.shapes.push({ kind: 'circle', fill, r: geo.W / 2 });
          } else {
            fills.append(s('rect', { ...attrs, x: -geo.W / 2, y: -geo.L / 2, width: geo.W, height: geo.L }));
            item.shapes.push({ kind: 'rect', fill, x: -geo.W / 2, y: -geo.L / 2, w: geo.W, h: geo.L });
          }
          item.parts.push({ id, crop, shortCrop, variety, short: String(bed.bed), dark, w: geo.W, l: geo.L, cx: 0, cy: 0, along: false }); break;
        }
        if (geo.cells) {
          // each crop in the containers that are its own for the season
          const c = geo.cells, mine = seatsOf(bed, c.count).get(id) || [], group = s('g', { 'data-planting': id });
          const pts = [];
          for (const i of mine) {
            const [gx, gy] = c.grid.pos(i), x = -geo.W / 2 + gx, y = -geo.L / 2 + gy;
            if (c.round) {
              group.append(s('circle', { ...attrs, cx: x + c.w / 2, cy: y + c.l / 2, r: c.w * 0.46 }));
              pts.push([x + c.w / 2, y + c.l / 2]);
            } else {
              group.append(s('rect', { ...attrs, x: x + c.w * 0.04, y: y + c.l * 0.04, width: c.w * 0.92, height: c.l * 0.92, rx: c.w * 0.08 }));
              pts.push([x + c.w * 0.04, y + c.l * 0.04]);
            }
          }
          fills.append(group); used += mine.length;
          if (pts.length) {
            item.shapes.push({ kind: 'cells', fill, round: c.round, cells: pts, cw: c.w * 0.92, ch: c.l * 0.92, r: c.round ? c.w * 0.46 : c.w * 0.08 });
          }
          const run = longestRun(mine, c);
          if (mine.length >= c.count) item.parts.push({ id, crop, shortCrop, variety, color: fill, dark, seats: mine, w: geo.W, l: geo.L, cx: 0, cy: 0, along: geo.L >= geo.W });
          else if (run) {
            // its name goes on the longest contiguous run of its containers (horizontal row or vertical column)
            item.parts.push({ id, crop, shortCrop, variety, color: fill, dark, seats: mine, ...runPart(geo, c, run) });
          }
          continue;
        }
        const f = eng.footprint(r.planting, r) || { a0: used, a1: Math.min(cap, used + r.len), x0: 0, x1: 1 };   // benches fill by count
        if (!geo.ft) { used = f.a1; }
        const b = geo.ft ? boxOf(geo, f) : { x: -geo.W / 2, y: geo.L / 2 - geo.L * f.a1 / cap, w: geo.W, h: geo.L * (f.a1 - f.a0) / cap };
        if (b.h <= 0) continue;
        fills.append(s('rect', { ...attrs, x: b.x, y: b.y, width: b.w, height: b.h }));
        item.shapes.push({ kind: 'rect', fill, x: b.x, y: b.y, w: b.w, h: b.h });
        // Rows, as they run down the bed.
        const rows = geo.ft && r.rows >= 1 && r.rows <= 16 ? r.rows : 0;
        if (rows) {
          let d = '';
          const xs = [];
          const rowStroke = shade(fill, ROWS);
          for (let i = 0; i < rows; i++) {
            const x = b.x + (i + 0.5) / rows * b.w;
            d += `M${x} ${b.y}V${b.y + b.h}`;
            xs.push(x);
          }
          fills.append(s('path.bed-rows', { d, stroke: rowStroke }));
          item.rows.push({ stroke: rowStroke, xs, y0: b.y, y1: b.y + b.h });
        }
        item.parts.push({ id, crop, shortCrop, variety, color: fill, dark, w: b.w, l: b.h, cx: b.x + b.w / 2, cy: b.y + b.h / 2, along: b.h >= b.w, f });
      }
      // Containers: one name a crop, not one a planting (owner's word, Dec 9). Its successions and varieties share the crop's largest
      // run; the line under it is the variety when there is one, else how many containers the crop stands in.
      if (geo.cells && item.parts.length > 1) {
        const byCrop = new Map();
        for (const part of item.parts) {
          const had = byCrop.get(part.crop);
          // the containers a crop stands in, each once: successions in the same crates are not counted twice (review of #282)
          if (!had) { byCrop.set(part.crop, { keep: part, seats: new Set(part.seats || []), vars: new Set(part.variety ? [part.variety] : []) }); continue; }
          for (const i of part.seats || []) had.seats.add(i);
          if (part.variety) had.vars.add(part.variety);
          if (part.w * part.l > had.keep.w * had.keep.l) had.keep = part;
        }
        const word = /pot/i.test(String((eng.ctOf(bed) || {}).name || '')) ? 'pots' : 'crates';
        item.parts = [...byCrop.values()].map(({ keep, seats, vars }) => ({ ...keep, variety: vars.size === 1 ? [...vars][0] : '', sub: vars.size === 1 ? '' : `${seats.size} ${word}` }));
      }
      // Names are drawn after the fills so they sit on top.
      for (const part of item.parts) {
        const base = geo.shape === 'circle' ? -geo.rot : upright(geo.rot, part.along ? -90 : 0);
        part.el = s('text.bed-label' + (part.dark ? '.light' : ''), { transform: `translate(${part.cx} ${part.cy}) rotate(${base})`, 'text-anchor': 'middle', 'dominant-baseline': 'central', dataset: { hook: 'bed-label' } });
        fills.append(part.el);
      }
      const planted = here.length > 0;
      const isDim = !shownAlone(here.map(r => r.c));
      const isSel = !!(sel && ((sel.type === 'bed' && sel.id === bed.id) || (sel.type === 'opening' && sel.bedId === bed.id)));
      const isWill = willPlant.has(bed.id);
      const isNamed = named.has(bed.id);
      const isSettle = !!(root.LRFCard && root.LRFCard.ringed(bed.id));
      item.planted = planted;
      item.dim = isDim;
      item.sel = isSel;
      item.hasSel = holdsSel;
      item.willPlant = isWill;
      item.named = isNamed;
      item.toSettle = isSettle;
      item.mixing = g.hasAttribute('data-mixing');
      g.setAttribute('class', ['bed', geo.shape === 'circle' ? 'tower' : geo.shape === 'cells' ? 'pots' : '', planted ? 'is-planted' : status.resting ? 'is-resting' : 'is-empty', picking ? 'is-picking' : '',
        isDim ? 'dim' : '', isSel ? 'sel' : '', holdsSel ? 'has-sel' : '',
        isWill ? 'will-plant' : '', isNamed ? 'named' : '', item.drop || '', isSettle ? 'to-settle' : ''].filter(Boolean).join(' '));
    }
    paintLens();
    if (root.LRFCard) root.LRFCard.keyFigure(false);   // the plan's figure in the key, with the card tried (#130)
    paintLegend(counts);
    paintHandles();
    paintGen++;
    drawCanvas();
    scheduleLabels();
  }
  /**
   * A lens, Projected revenue or In use (js/maplens.js): each space's ground takes the lens's colour and its figure is written on it. What
   * stands in it is still drawn, unseen, so a planting is picked, dragged and stretched as before; while a crop is carried the
   * style sheet shows the crops again (#map.dropping, body.armed), and the map is the map of every day.
   */
  function paintLens() {
    const Lens = root.LRFMapLens, on = !!Lens && Lens.lens() !== 'crop';
    $('map').classList.toggle('lens-on', on);
    for (const item of beds.values()) {
      if (item.lensEl) { item.lensEl.remove(); item.lensEl = null; }
      item.lensFill = null;
      item.lensPersonal = false;
      item.lensLight = false;
      item.lensDraw = null;
      if (!on) { item.g.style.removeProperty('--lens'); continue; }
      const look = Lens.look(item.bed);
      if (!look) continue;
      item.g.style.setProperty('--lens', look.fill);
      item.g.setAttribute('class', item.g.getAttribute('class') + ' lensed ' + look.cls);
      item.lensText = look.label;
      item.lensFill = look.fill;
      item.lensPersonal = /\blens-personal\b/.test(look.cls);
      item.lensLight = /\blens-(rev-5|use-4|use-5|for-sale)\b/.test(look.cls);
      item.lensEl = s('text.lens-fig', { 'text-anchor': 'middle', 'dominant-baseline': 'central' });
      item.g.append(item.lensEl);
    }
  }
  /**
   * The key to the map's colours: the groups of crops in the ground, most spaces first, as one quiet line. A click on a
   * group shows it alone and lists its crops beside it; a click on one of those shows that crop alone. What does not fit
   * waits behind "+n". The group shown alone stays in the line when nothing of it is in the ground, so it can be let go.
   */
  let legendOpen = false, legendStale = false;
  function paintLegend(counts) {
    const eng = App.state.engine, host = clear($('mapLegend')), groups = new Map(), Lens = root.LRFMapLens;
    // a lens: its own key, its scale and what the figure is, in the bar's place (js/maplens.js). The key's heading names the choice in hand
    if (Lens && Lens.lens() !== 'crop') { $('mapBar').querySelector('.bar-title').textContent = Lens.legend(host); $('mapBar').classList.remove('empty'); fitLegend(); return; }
    $('mapBar').querySelector('.bar-title').textContent = seasonOn() ? 'Whole season' : 'On this date';
    const rowOf = g => { let row = groups.get(g.id); if (!row) groups.set(g.id, row = { g, beds: new Set(), crops: [] }); return row; };
    for (const [id, beds] of counts) {
      const c = eng.crop(id);
      if (!c) continue;
      const row = rowOf(eng.colorGroup(c));
      for (const bedId of beds) row.beds.add(bedId);   // a space counts once for a group, however many of its crops it grows
      row.crops.push({ c, n: beds.size });
    }
    if (highlightGroup && !groups.has(highlightGroup)) { const g = ((eng.lib.colorGroups || {}).groups || []).find(x => x.id === highlightGroup); if (g) rowOf(g); else highlightGroup = highlightCrop = null; }
    const rows = [...groups.values()].sort((a, b) => (b.g.id === highlightGroup) - (a.g.id === highlightGroup) || b.beds.size - a.beds.size || a.g.name.localeCompare(b.g.name));
    $('mapBar').classList.toggle('empty', !rows.length);
    if (!rows.length) { host.append(h('span.legend-empty', seasonOn() ? 'Nothing planted this season' : 'Nothing on this date')); fitLegend(); return; }
    const spaces = n => `${n} space${n === 1 ? '' : 's'}${seasonOn() ? ' this season' : ''}`;
    for (const { g, beds, crops } of rows) {
      const on = highlightGroup === g.id, n = beds.size;
      crops.sort((a, b) => b.n - a.n || a.c.name.localeCompare(b.c.name));
      host.append(h('button.legend-chip.group' + (on ? '.on' : ''), { type: 'button', dataset: { group: g.id, hook: 'legend-chip' }, 'aria-pressed': String(on),
        title: on ? `Showing only ${g.name}. Click to show everything.` : `${g.name}: ${spaces(n)}. ${crops.map(x => `${x.c.name} ${x.n}`).join(', ')}. Click to show only these.`,
        onclick: () => { highlightGroup = on ? null : g.id; highlightCrop = null; paint(); } },
        h('i', { style: { background: g.color } }), h('span', g.name), h('b', n)));
      if (on) for (const { c, n: m } of crops) {
        const one = highlightCrop === c.id;
        host.append(h('button.legend-chip.crop' + (one ? '.on' : ''), { type: 'button', dataset: { crop: c.id, hook: 'legend-chip' }, 'aria-pressed': String(one),
          title: one ? `Showing only ${c.name}. Click to show all of ${g.name}.` : `${c.name}: ${spaces(m)}. Click to show only this crop.`,
          onclick: () => { highlightCrop = one ? null : c.id; paint(); } },
          h('span', c.name), h('b', m)));
      }
    }
    fitLegend();
  }
  function fitLegend() {
    // it measures the key where it stands, which makes the browser lay the page out: while another page shows it waits for the Map
    if (App.state.view !== 'map') { legendStale = true; return; }
    legendStale = false;
    const host = $('mapLegend'), more = $('legendMore'), bar = $('mapBar'), chips = [...host.querySelectorAll('.legend-chip')];
    for (const chip of chips) chip.hidden = false;
    bar.classList.toggle('open', legendOpen && chips.length > 0);
    more.hidden = !chips.length; more.textContent = legendOpen ? 'Less' : '+00'; more.title = ''; more.setAttribute('aria-expanded', String(legendOpen));
    if (legendOpen || !chips.length) return;
    // the line wraps once before anything waits behind "+n" (L3): what does not fit in two lines is hidden. The key stands over the
    // map, so a second line moves nothing on it
    const top = chips[0].offsetTop, step = chips[0].offsetHeight;
    let hidden = 0;
    for (const chip of chips) { if (chip.offsetTop - top > step * 1.5) { chip.hidden = true; hidden++; } }
    more.textContent = hidden ? `+${hidden}` : 'Key'; more.title = hidden ? `${hidden} more, and how beds are drawn` : 'How beds are drawn';
  }

  // ── the selected planting: an outline and two ends to drag ──
  function selected() {
    const sel = App.state.sel, p = sel && sel.type === 'planting' ? App.state.engine.planting(sel.id) : null, item = p && beds.get(p.bedId);
    const part = !seasonOn() && item && item.parts.find(x => x.id === p.id);
    return part && part.f && item.geo.ft ? { p, item, part } : null;
  }
  function paintHandles(preview) {
    const over = $('mapOver');
    for (const el of over.querySelectorAll('.sel-layer')) el.remove();
    const cur = selected();
    if (!cur) return;
    const { item, part } = cur, geo = item.geo, f = preview || part.f, b = boxOf(geo, f), t = 7 / view.z, layer = s('g.sel-layer', { transform: bedTransform(geo) });
    layer.append(s('rect.sel-box' + (preview ? '.live' : ''), { x: b.x, y: b.y, width: b.w, height: b.h }));
    if (b.h * view.z >= 34 && b.w * view.z >= 9) {
      const grip = edge => s('rect.sel-grip', { x: b.x + b.w * 0.15, y: (edge === 'start' ? b.y + b.h : b.y) - t / 2, width: b.w * 0.7, height: t, rx: t / 2, 'data-handle': edge, dataset: { hook: 'planting-end' } }, s('title', 'Drag to change the length'));
      layer.append(grip('start'), grip('end'));
    }
    over.append(layer);
  }

  // ── fast selection update (avoids rebuilding every bed on click) ──
  function paintSelection() {
    selStale = false;
    const sel = App.state.sel, selPlanting = sel && sel.type === 'planting' ? sel.id : null;
    const selBed = sel && (sel.type === 'bed' ? sel.id : sel.type === 'opening' ? sel.bedId : null);
    for (const item of beds.values()) {
      const { bed, g, fills } = item;
      let holdsSel = false;
      for (const el of fills.querySelectorAll('[data-planting]')) {
        const on = !!selPlanting && el.dataset.planting === selPlanting;
        el.classList.toggle('sel', on);
        if (on) holdsSel = true;
      }
      if (!holdsSel && selPlanting && item.season) holdsSel = item.season.some(x => x.list.some(p => p.id === selPlanting));
      const isSel = !!selBed && selBed === bed.id;
      const isSettle = !!(root.LRFCard && root.LRFCard.ringed(bed.id));
      item.sel = isSel;
      item.hasSel = holdsSel;
      item.toSettle = isSettle;
      g.classList.toggle('sel', isSel);
      g.classList.toggle('has-sel', holdsSel);
      g.classList.toggle('to-settle', isSettle);
    }
    paintHandles();
    drawCanvas();
  }

  // ── view transform ──
  let lastZ = 0, lastPillZ = 0, lastSvgZ = 0;
  function syncSvgView(forceZ) {
    const map = $('map');
    const zDiff = forceZ || view.z !== lastSvgZ;
    lastSvgZ = view.z;
    svgViewDirty = false;
    $('mapWorld').setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.z})`);
    const sheet = $('mapSheet'), photo = $('mapPhoto');
    if (sheet.style.display !== 'none') {
      const sheetKey = `${photo.getAttribute('width')}x${photo.getAttribute('height')}@${view.z}`;   // a new photo at the same zoom is sized too
      if (sheet.dataset.size !== sheetKey) {
        sheet.dataset.size = sheetKey;
        sheet.style.width = (+photo.getAttribute('width') * view.z) + 'px';
        sheet.style.height = (+photo.getAttribute('height') * view.z) + 'px';
      }
      sheet.style.transform = `translate(${view.x}px, ${view.y}px)`;   // the map's svg stands at the sheet's own origin, the view's top left
    }
    if (zDiff) {
      map.style.setProperty('--label-size', (10.5 / view.z) + 'px');
      map.style.setProperty('--tag-size', (9 / view.z) + 'px');
      map.style.setProperty('--garden-size', (11 / view.z) + 'px');
      map.style.setProperty('--sheet-corner', (8 / view.z) + 'px');   // the sheet's corner (css/app.css, .map-sheet) in the map's own measure
      map.classList.toggle('z-rows', zRows);
      map.classList.toggle('z-tags', zTags);
      // Close in, the photo is only a blur: let it fall back so the beds read.
      photo.style.opacity = photoOpacity;
    }
  }
  function setMovingState(moving) {
    if (!useCanvas || moving === wasMoving) {
      return;
    }
    wasMoving = moving;
    $('map').classList.toggle('canvas-moving', moving);
    if (moving) {
      cachedMapRect = $('map').getBoundingClientRect();
      return;
    }
    if (svgViewDirty) {
      syncSvgView(true);
    }
    if (svgLabelsDirty) {
      syncSvgLabels();
    }
    drawCanvas();
  }
  function applyView() {
    const ftPx = view.z / feetPerPx, rel = view.z / (view.home || view.z);
    const zChanged = view.z !== lastZ;
    lastZ = view.z;
    zRows = ftPx >= 4.2;
    zTags = ftPx >= 2.6;
    photoOpacity = clamp(1 - (rel - 1.6) * 0.16, 0.34, 1);
    if (zChanged) {
      const bar = $('mapScale'), nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(n => n * ftPx >= 64) || 1000;   // 1 and 2 ft zoomed right in (#252)
      bar.style.width = (nice * ftPx) + 'px'; bar.textContent = `${nice} ft`;
      paintHandles();
    }
    if (useCanvas) {
      const moving = isMoving();
      if (moving !== wasMoving) {
        setMovingState(moving);
      }
      if (!moving) {
        syncSvgView(zChanged);
      } else {
        svgViewDirty = true;
        $('mapWorld').setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.z})`);
      }
      drawCanvas();
    } else {
      syncSvgView(zChanged);
    }
    scheduleLabels();
    tell('view');
  }
  // While the view is in motion (a glide, the wheel's chase, a drag pan) the names keep their size but are not fitted and set against each other
  // on every frame: once in a while, and once when it stops.
  let labelsLater = 0, labelsAt = 0;
  function scheduleLabels() {
    cancelAnimationFrame(raf); clearTimeout(labelsLater);
    const now = performance.now();
    if (isMoving() && now - labelsAt < 120) { labelsLater = setTimeout(scheduleLabels, 120); return; }
    labelsAt = now; raf = requestAnimationFrame(updateLabels);
  }
  const fitStr = (str, room) => (str.length <= room ? str : str.slice(0, Math.max(1, room - 1)) + '…');
  const measureCache = new Map();
  let measureCtx = null, measureBodyFont = '';
  function bodyFontFamily() {
    if (measureBodyFont) return measureBodyFont;
    const cs = root.getComputedStyle && root.getComputedStyle(document.documentElement);
    const val = cs && cs.getPropertyValue('--body');
    measureBodyFont = (val && val.trim()) || (root.getComputedStyle && document.body && root.getComputedStyle(document.body).fontFamily) || 'sans-serif';
    return measureBodyFont;
  }
  function measureBodyEm(text, weight = 600) {
    const str = String(text || '');
    if (!str) return 0;
    const key = `${weight}|${str}`;
    if (measureCache.has(key)) return measureCache.get(key);
    if (!measureCtx && typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      measureCtx = cv.getContext && cv.getContext('2d');
    }
    let em;
    if (measureCtx) {
      measureCtx.font = `${weight} 100px ${bodyFontFamily()}`;
      em = measureCtx.measureText(str).width / 100;
    } else {
      em = str.length * 0.56;
    }
    measureCache.set(key, em);
    return em;
  }
  /** Whole-name fit only: never return a partial word from a multi-word crop name (Sweet Potato / Sweet Corn must never both read "Sweet"). */
  function wholeWordFit(str, maxPx, px, weight = 600) {
    if (!str || maxPx <= 0) return '';
    return measureBodyEm(str, weight) * px <= maxPx ? str : '';
  }
  function fitPxFor(str, pxMax, pxMin, avail, weight = 600) {
    const em = measureBodyEm(str, weight);
    if (!(em > 0) || avail <= 0) return 0;
    if (em * pxMax <= avail) return pxMax;
    if (em * pxMin <= avail) return Math.max(pxMin, Math.floor((avail / em) * 4) / 4);
    return 0;
  }
  function fitPairPxFor(a, b, pxMax, pxMin, avail) {
    const em = measureBodyEm(a, 600) + measureBodyEm(' · ' + b, 400);
    if (!(em > 0) || avail <= 0) return 0;
    if (em * pxMax <= avail) return pxMax;
    if (em * pxMin <= avail) return Math.max(pxMin, Math.floor((avail / em) * 4) / 4);
    return 0;
  }
  function pickedBedId() {
    const sel = App.state.sel;
    if (!sel) return null;
    if (sel.type === 'bed') return sel.id;
    if (sel.type === 'opening') return sel.bedId;
    if (sel.type === 'planting') { const p = App.state.engine.planting(sel.id); return p ? p.bedId : null; }
    return null;
  }
  const overlaps = (a, b, px = 0, py = 0) => a.l < b.r + px && b.l < a.r + px && a.t < b.b + py && b.t < a.b + py;
  function boxHitsGeo(box, geo, z, pad = 2) {
    const cx = geo.x * z + view.x, cy = geo.y * z + view.y;
    if (geo.shape === 'circle') {
      const r = geo.W * z / 2 + pad;
      return Math.hypot(cx - clamp(cx, box.l, box.r), cy - clamp(cy, box.t, box.b)) < r;
    }
    const rad = -geo.rot * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const hw = geo.W * z / 2 + pad, hl = geo.L * z / 2 + pad;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [sx, sy] of [[box.l, box.t], [box.r, box.t], [box.r, box.b], [box.l, box.b]]) {
      const dx = sx - cx, dy = sy - cy;
      const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
      minX = Math.min(minX, lx); maxX = Math.max(maxX, lx);
      minY = Math.min(minY, ly); maxY = Math.max(maxY, ly);
    }
    return minX < hw && maxX > -hw && minY < hl && maxY > -hl;
  }
  function bedEdgePoint(geo, ax, ay, ex, ey, side, z) {
    const cx = geo.x * z + view.x, cy = geo.y * z + view.y;
    const dxS = side === 'r' ? 1 : side === 'l' ? -1 : 0, dyS = side === 'b' ? 1 : side === 't' ? -1 : 0;
    if (geo.shape === 'circle') {
      const r = geo.W * z / 2, len = Math.hypot(ex - cx, ey - cy);
      if (len > 0.5) return [cx + (ex - cx) / len * r, cy + (ey - cy) / len * r];
      return [cx + dxS * r, cy + dyS * r];
    }
    const hw = geo.W * z / 2, hl = geo.L * z / 2;
    const a = -geo.rot * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const toLocal = (px, py) => [(px - cx) * cos - (py - cy) * sin, (px - cx) * sin + (py - cy) * cos];
    const fromLocal = (lx, ly) => [cx + lx * cos + ly * sin, cy - lx * sin + ly * cos];
    const [oxRaw, oyRaw] = toLocal(ax, ay);
    const [txRaw, tyRaw] = toLocal(ex, ey);
    const ox = clamp(oxRaw, -hw + 1, hw - 1), oy = clamp(oyRaw, -hl + 1, hl - 1);
    let dlx = txRaw - ox, dly = tyRaw - oy;
    if (Math.hypot(dlx, dly) < 0.5) { dlx = dxS * cos - dyS * sin; dly = dxS * sin + dyS * cos; }
    let t = Infinity;
    if (dlx > 1e-6) t = Math.min(t, (hw - ox) / dlx);
    else if (dlx < -1e-6) t = Math.min(t, (-hw - ox) / dlx);
    if (dly > 1e-6) t = Math.min(t, (hl - oy) / dly);
    else if (dly < -1e-6) t = Math.min(t, (-hl - oy) / dly);
    if (!Number.isFinite(t) || t < 0) t = 0;
    return fromLocal(ox + dlx * t, oy + dly * t);
  }
  function fitPillText(str, maxChars = 24) {
    if (!str || str.length <= maxChars) return str;
    const plus = str.match(/(\s+\+\d+)$/);
    if (plus) {
      const head = str.slice(0, str.length - plus[1].length), room = maxChars - plus[1].length;
      if (room >= 6) return fitPillText(head, room) + plus[1];
    }
    const cut = str.slice(0, maxChars);
    const sep = cut.lastIndexOf(' · ');
    if (sep >= 4) return cut.slice(0, sep);
    const sp = cut.lastIndexOf(' ');
    if (sp >= 4) return cut.slice(0, sp) + '…';
    return fitStr(str, maxChars);
  }
  function syncSvgLabels() {
    const z = view.z;
    svgLabelsDirty = false;
    for (const item of bedList) {
      for (const part of item.parts) {
        if (!part.el) {
          continue;
        }
        const d = part.draw;
        const k = d && d.show ? `${d.mode}|${Math.round(d.px * 4)}|${Math.round(z * 1000)}|${d.line1}|${d.line2}` : '0';
        if (part._svgK === k) {
          continue;
        }
        part._svgK = k;
        if (!d || !d.show) {
          part.el.style.display = 'none';
          continue;
        }
        part.el.style.display = '';
        part.el.style.setProperty('--label-size', (d.px / z) + 'px');
        if (d.mode === '2') {
          clear(part.el);
          part.el.append(s('tspan', { x: 0, dy: '-0.46em' }, d.line1), s('tspan.lbl-var', { x: 0, dy: '1.14em' }, d.line2));
        } else if (d.mode === 'cv') {
          clear(part.el);
          part.el.append(s('tspan', {}, d.line1), s('tspan.lbl-var', {}, ' · ' + d.line2));
        } else {
          part.el.textContent = d.line1;
        }
      }
      if (item.lensEl) {
        const lf = item.lensDraw;
        const show = !!(lf && lf.show);
        item.lensEl.style.display = show ? '' : 'none';
        if (show) {
          item.lensEl.textContent = lf.text;
          item.lensEl.setAttribute('transform', `rotate(${lf.rot})`);
        }
      }
      const td = item.tagDraw;
      if (td && td.show) {
        item.tag.style.display = '';
        item.tag.setAttribute('text-anchor', td.anchor);
        item.tag.setAttribute('transform', td.xform);
      } else {
        item.tag.style.display = 'none';
      }
    }
    $('mapGardens').style.display = layers.labels ? '' : 'none';
    if (layers.labels) {
      const rePill = z !== lastPillZ;
      lastPillZ = z;
      for (const g of gardenDraw) {
        const el = g.el;
        if (!el) {
          continue;
        }
        if (el._ty !== g.ty) {
          el.setAttribute('transform', `translate(${g.gx} ${g.ty})`);
          el._ty = g.ty;
        }
        const vis = g.show ? '' : 'hidden';
        if (el.style.visibility !== vis) {
          el.style.visibility = vis;
        }
        if (rePill || !el._pillSized) {
          const pill = el.querySelector('.garden-pill');
          if (pill) {
            const pw = g.sw / z;
            const ph = g.sh / z;
            pill.setAttribute('x', (-pw / 2).toFixed(2));
            pill.setAttribute('y', (-ph / 2).toFixed(2));
            pill.setAttribute('width', pw.toFixed(2));
            pill.setAttribute('height', ph.toFixed(2));
            pill.setAttribute('rx', (4 / z).toFixed(2));
            el._pillSized = true;
          }
        }
      }
    }
  }
  function updateBedTags(gardenPills, uiObs) {
    const z = view.z, tagsOn = useCanvas ? zTags : $('map').classList.contains('z-tags'), farZoom = view.home > 0 && z < view.home * 1.25;
    const picked = pickedBedId(), hoverId = hoveredBedId, eng = App.state.engine;
    const TAG_PX = 9, TAG_H = 10.5, GAP = 3, CLEAR = 2;
    const shownTagBoxes = [];
    const allBeds = [];
    for (const item of beds.values()) {
      const pts = corners(item.geo);
      let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
      for (const [wx, wy] of pts) {
        const sx = wx * z + view.x, sy = wy * z + view.y;
        l = Math.min(l, sx); r = Math.max(r, sx); t = Math.min(t, sy); b = Math.max(b, sy);
      }
      allBeds.push({ item, box: { l, r, t, b } });
    }
    const hitsObstacle = tBox => gardenPills.some(p => overlaps(tBox, p, CLEAR, CLEAR)) || uiObs.some(o => overlaps(tBox, o, CLEAR, CLEAR));
    const hitsAnyBed = tBox => allBeds.some(b => overlaps(tBox, b.box, CLEAR, CLEAR) && boxHitsGeo(tBox, b.item.geo, z, CLEAR));
    for (const { items } of gardenBoxes.values()) {
      if (!layers.labels || !items.length) {
        for (const it of items) {
          it.tagDraw = null;
          if (!useCanvas) it.tag.style.display = 'none';
        }
        continue;
      }
      const rects = items.filter(it => it.geo.shape !== 'circle');
      let dir;
      if (rects.length) {
        const angles = rects.map(it => {
          const rot = it.geo.rot + (eng.isSoilBed(it.bed) && it.geo.W > it.geo.L ? -90 : 0);
          return ((rot % 180) + 180) % 180;
        }).sort((a, b) => a - b);
        const theta = angles[Math.floor(angles.length / 2)] * Math.PI / 180;
        dir = { x: -Math.sin(theta), y: Math.cos(theta) };
      } else if (items.length >= 2) {
        let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
        for (const it of items) { bx0 = Math.min(bx0, it.geo.x); bx1 = Math.max(bx1, it.geo.x); by0 = Math.min(by0, it.geo.y); by1 = Math.max(by1, it.geo.y); }
        const pts = [...items].sort((a, b) => (bx1 - bx0 >= by1 - by0 ? a.geo.x - b.geo.x : a.geo.y - b.geo.y));
        const ax = pts[pts.length - 1].geo.x - pts[0].geo.x, ay = pts[pts.length - 1].geo.y - pts[0].geo.y;
        const len = Math.hypot(ax, ay) || 1;
        dir = { x: -ay / len, y: ax / len };
      } else {
        dir = { x: 0, y: 1 };
      }
      if (Math.abs(dir.y) >= Math.abs(dir.x)) { if (dir.y < 0) dir = { x: -dir.x, y: -dir.y }; }
      else if (dir.x > 0) dir = { x: -dir.x, y: -dir.y };
      const perp = { x: -dir.y, y: dir.x };
      const anchor = Math.abs(dir.y) >= Math.abs(dir.x) ? 'middle' : (dir.x < 0 ? 'end' : 'start');
      const spans = items.map(it => {
        const { geo } = it;
        let pMin = Infinity, pMax = -Infinity;
        if (geo.shape === 'circle') {
          const p = geo.x * dir.x + geo.y * dir.y;
          pMin = p - geo.W / 2; pMax = p + geo.W / 2;
        } else {
          for (const [wx, wy] of corners(geo)) {
            const p = wx * dir.x + wy * dir.y;
            pMin = Math.min(pMin, p); pMax = Math.max(pMax, p);
          }
        }
        return { it, pMin, pMax, cPerp: geo.x * perp.x + geo.y * perp.y };
      }).sort((a, b) => a.pMin - b.pMin);
      const rows = [];
      for (const sp of spans) {
        const cur = rows[rows.length - 1];
        if (cur && sp.pMin <= cur.pMax - 0.5) {
          cur.items.push(sp);
          cur.pMax = Math.max(cur.pMax, sp.pMax);
        } else {
          rows.push({ items: [sp], pMax: sp.pMax });
        }
      }
      const placed = [];
      for (const row of rows) {
        let maxBack = 0;
        const meta = row.items.map(sp => {
          const label = String(sp.it.bed.bed || '');
          const tagW = Math.max(5, measureBodyEm(label, 500) * TAG_PX);
          const lOff = anchor === 'middle' ? -tagW / 2 : anchor === 'end' ? -tagW : 0;
          const rOff = anchor === 'middle' ? tagW / 2 : anchor === 'end' ? 0 : tagW;
          const minProj = Math.min(lOff * dir.x, rOff * dir.x) + Math.min((-TAG_H / 2) * dir.y, (TAG_H / 2) * dir.y);
          const back = -minProj;
          maxBack = Math.max(maxBack, back);
          return { sp, tagW, lOff, rOff };
        });
        const baseProj = row.pMax + (GAP + maxBack) / z;
        for (const m of meta) {
          const { it, cPerp } = m.sp, { geo } = it;
          const wx = baseProj * dir.x + cPerp * perp.x, wy = baseProj * dir.y + cPerp * perp.y;
          const sx = wx * z + view.x, sy = wy * z + view.y;
          const tBox = { l: sx + m.lOff, r: sx + m.rOff, t: sy - TAG_H / 2, b: sy + TAG_H / 2 };
          const a = -geo.rot * Math.PI / 180, dxW = wx - geo.x, dyW = wy - geo.y;
          const lx = dxW * Math.cos(a) - dyW * Math.sin(a), ly = dxW * Math.sin(a) + dyW * Math.cos(a);
          const xform = `translate(${lx.toFixed(2)} ${ly.toFixed(2)}) rotate(${-geo.rot})`;
          placed.push({ it, tBox, lx, ly, xform, focus: it.bed.id === picked || it.bed.id === hoverId, tiny: Math.min(geo.W, geo.L) * z < 8 });
        }
      }
      let gardenFits = !farZoom && tagsOn && placed.every(e => !e.tiny && !hitsAnyBed(e.tBox));
      if (gardenFits) {
        outer: for (let i = 0; i < placed.length; i++) {
          for (let j = i + 1; j < placed.length; j++) {
            if (overlaps(placed[i].tBox, placed[j].tBox, CLEAR, CLEAR)) { gardenFits = false; break outer; }
          }
          if (shownTagBoxes.some(o => overlaps(placed[i].tBox, o, CLEAR, CLEAR))) { gardenFits = false; break; }
        }
      }
      for (const e of placed) {
        const show = e.focus ? !hitsObstacle(e.tBox) : (gardenFits && !hitsObstacle(e.tBox));
        e.it.tagDraw = show ? { show: true, text: String(e.it.bed.bed || ''), lx: e.lx, ly: e.ly, anchor, xform: e.xform } : null;
        if (!useCanvas) {
          e.it.tag.style.display = show ? '' : 'none';
          if (show) {
            e.it.tag.setAttribute('text-anchor', anchor);
            e.it.tag.setAttribute('transform', e.xform);
          }
        }
        if (show) {
          shownTagBoxes.push(e.tBox);
        }
      }
    }
    return shownTagBoxes;
  }
  function updateLabels() {
    const z = view.z, tagsOn = useCanvas ? zTags : $('map').classList.contains('z-tags');
    // pots give their names to call-outs only while call-outs can stand; otherwise they keep them, as with Names
    const potting = notesCanShow();
    const labelState = `${z}|${layers.labels ? 1 : 0}|${tagsOn ? 1 : 0}|${paintGen}|${potting ? 1 : 0}`;
    if (labelState !== lastLabelState) {
      lastLabelState = labelState;
      for (const item of bedList) {
        const { geo, parts, lensEl, lensText } = item;
        // a row of pots drawn one by one: a name written across the pots cannot be read, so with call-outs chosen it is a call-out
        const potted = potting && !!geo.cells;
        for (const part of parts) {
          const along = (part.along ? part.l : part.w) * z, across = (part.along ? part.w : part.l) * z;
          const room = layers.labels && ((across >= 8.2 && along >= 22) || (tagsOn && across >= 7.2 && along >= 42));
          if (!room) {
            part._shown = false; part._varShown = false; part._canClip = false; part._fallback = false; part.draw = null;
            if (!useCanvas && part._k !== '0') { part.el.style.display = 'none'; part._k = '0'; }
            continue;
          }
          const crop = part.crop || '', shortCrop = part.shortCrop || crop, variety = part.variety || part.sub || '';
          const twoLine = across >= 28 && along >= 36 && !!variety && !!crop;
          const px = twoLine ? clamp(across * 0.36, 9.8, 12.0) : across < 8.2 ? clamp(across * 0.78, 6.4, 7.2) : clamp(across * 0.60, 8.0, 12.5);
          const minPx = across < 8.2 ? 6.4 : 8.0;
          const avail = Math.max(0, along - (geo.shape === 'circle' ? 6 : 8));
          if (potted) {
            part._shown = false;
            part._varShown = false;
            part._canClip = true;
            part._clipPx = minPx;
            part._clipAvail = avail;
            part._clipCrop = shortCrop || crop;
            part._fallback = false;
            part.draw = null;
            if (!useCanvas && part._k !== '0') {
              part.el.style.display = 'none';
              part._k = '0';
            }
            continue;
          }
          let modeKey = '', mode = '1', line1 = '', line2 = '', usePx = px, varShown = false;
          if (twoLine) {
            const cPx = fitPxFor(crop, px, minPx, avail, 600);
            const sPx = !cPx ? fitPxFor(shortCrop, px, minPx, avail, 600) : 0;
            if (cPx) { line1 = crop; usePx = cPx; }
            else if (sPx) { line1 = shortCrop; usePx = sPx; }
            else {
              line1 = wholeWordFit(shortCrop, avail, px, 600);
              usePx = line1 ? px : minPx;
              if (!line1) line1 = wholeWordFit(shortCrop, avail, minPx, 600);
            }
            if (line1) {
              const vPx = variety ? fitPxFor(variety, usePx, minPx, avail, 400) : 0;
              if (vPx && measureBodyEm(line1, 600) * vPx <= avail) {
                line2 = variety; usePx = vPx; varShown = true;
              }
              mode = line2 ? '2' : '1';
              modeKey = line2 ? `2|${Math.round(usePx * 4)}|${line1}|${line2}` : `1|${Math.round(usePx * 4)}|${line1}`;
            }
          } else {
            const cvPx = variety ? fitPairPxFor(crop, variety, px, minPx, avail) : 0;
            const scvPx = !cvPx && variety && shortCrop ? fitPairPxFor(shortCrop, variety, px, minPx, avail) : 0;
            if (cvPx) {
              line1 = crop; line2 = variety; usePx = cvPx; varShown = true; mode = 'cv';
              modeKey = `cv|${Math.round(usePx * 4)}|${line1}|${line2}`;
            } else if (scvPx) {
              line1 = shortCrop; line2 = variety; usePx = scvPx; varShown = true; mode = 'cv';
              modeKey = `cv|${Math.round(usePx * 4)}|${line1}|${line2}`;
            } else {
              const cPx = fitPxFor(crop, px, minPx, avail, 600);
              const sPx = !cPx ? fitPxFor(shortCrop, px, minPx, avail, 600) : 0;
              if (cPx) { line1 = crop; usePx = cPx; }
              else if (sPx) { line1 = shortCrop; usePx = sPx; }
              else {
                line1 = wholeWordFit(shortCrop, avail, px, 600);
                usePx = line1 ? px : minPx;
                if (!line1) line1 = wholeWordFit(shortCrop, avail, minPx, 600);
              }
              mode = '1';
              if (line1) modeKey = `1|${Math.round(usePx * 4)}|${line1}`;
            }
          }
          if (!line1) {
            part._shown = false; part._varShown = false; part.draw = null;
            part._canClip = true; part._clipPx = minPx; part._clipAvail = avail; part._clipCrop = shortCrop || crop; part._fallback = false;
            if (!useCanvas && part._k !== '0') { part.el.style.display = 'none'; part._k = '0'; }
            continue;
          }
          part._shown = true; part._varShown = varShown; part._canClip = false; part._fallback = false;
          part._rot = geo.shape === 'circle' ? -geo.rot : upright(geo.rot, part.along ? -90 : 0);
          part._wPx = twoLine && line2 ? Math.max(measureBodyEm(line1, 600), measureBodyEm(line2, 400)) * usePx
            : line2 ? (measureBodyEm(line1, 600) + measureBodyEm(' · ' + line2, 400)) * usePx
            : measureBodyEm(line1, 600) * usePx;
          part._hPx = (twoLine && line2 ? 2.25 : 1.15) * usePx;
          part.draw = { show: true, mode, line1, line2, px: usePx, rot: part._rot };
          if (!useCanvas && part._k !== modeKey) {
            part._k = modeKey;
            part.el.style.display = '';
            part.el.style.setProperty('--label-size', (usePx / z) + 'px');
            if (twoLine && line2) {
              clear(part.el);
              part.el.append(s('tspan', { x: 0, dy: '-0.46em' }, line1), s('tspan.lbl-var', { x: 0, dy: '1.14em' }, line2));
            } else if (line2) {
              clear(part.el);
              part.el.append(s('tspan', {}, line1), s('tspan.lbl-var', {}, ' · ' + line2));
            } else {
              part.el.textContent = line1;
            }
          }
        }
        if (lensEl) {
          const along = Math.max(geo.W, geo.L) * z, across = Math.min(geo.W, geo.L) * z, show = layers.labels && !!lensText && across >= 12 && along >= lensText.length * 6.6 + 6;
          const lRot = geo.shape === 'circle' ? -geo.rot : upright(geo.rot, geo.L >= geo.W ? -90 : 0);
          item.lensDraw = show ? { show: true, text: lensText, rot: lRot, light: item.lensLight } : null;
          if (!useCanvas) {
            lensEl.style.display = show ? '' : 'none';
            if (show) { lensEl.textContent = lensText; lensEl.setAttribute('transform', `rotate(${lRot})`); }
          }
        }
      }
    }
    const { m, top, foot } = overlays(), obs = document.body.dataset.layout ? [] : [...top, ...foot];
    const kept = [];
    const plateBoxes = plateWorld.map(p => ({ id: p.id, l: p.x0 * z + view.x, r: p.x1 * z + view.x, t: p.y0 * z + view.y, b: p.y1 * z + view.y }));
    if (useCanvas) {
      const PILL_TEXT_H = 13.75;
      if (layers.labels) {
        for (const g of gardenDraw) {
          g.sw = measureBodyEm(g.name, 650) * 11 + 12;
          g.sh = PILL_TEXT_H + 5;
          const cx = g.gx * z + view.x;
          const at = cy => ({ cy, l: cx - g.sw / 2, r: cx + g.sw / 2, t: cy - g.sh / 2, b: cy + g.sh / 2 });
          const crosses = box => kept.some(k => box.l < k.r + 6 && k.l < box.r + 6 && box.t < k.b + 4 && k.t < box.b + 4) ||
            obs.some(o => box.l < o.r + 4 && o.l < box.r + 4 && box.t < o.b + 4 && o.t < box.b + 4) ||
            plateBoxes.some(p => p.id !== g.id && box.l < p.r && p.l < box.r && box.t < p.b && p.t < box.b);
          const above = at(g.gy * z - 12 + view.y), below = at(g.gb * z + 12 + view.y);
          const box = !crosses(above) ? above : !crosses(below) ? below : null, shown = box || above;
          const off = shown.r < 0 || shown.l > m.width || shown.b < 0 || shown.t > m.height;
          g.ty = shown === below ? g.gb + 12 / z : g.gy - 12 / z;
          g.show = !!(box || off);
          if (box && !off) kept.push(box);
        }
      } else {
        for (const g of gardenDraw) {
          g.show = false;
        }
      }
    } else {
      $('mapGardens').style.display = layers.labels ? '' : 'none';
      const names = [...$('mapGardens').children].sort((a, b) => (gardenSize.get(b.dataset.garden) || 0) - (gardenSize.get(a.dataset.garden) || 0));
      const rePill = z !== lastPillZ;
      if (layers.labels) {
        lastPillZ = z;
        for (const el of names) {
          const gx = +el.dataset.gx || 0, gy = +el.dataset.gy || 0;
          if (rePill || !el.getAttribute('transform')) { el.setAttribute('transform', `translate(${gx} ${gy - 12 / z})`); el._ty = gy - 12 / z; }
          const pill = el.querySelector('.garden-pill'), txt = el.querySelector('text');
          if (pill && txt && (rePill || !el._sw)) {
            const bb = txt.getBBox(), px = 6 / z, py = 2.5 / z, pw = bb.width + 2 * px, ph = bb.height + 2 * py;
            pill.setAttribute('x', (bb.x - px).toFixed(2));
            pill.setAttribute('y', (bb.y - py).toFixed(2));
            pill.setAttribute('width', pw.toFixed(2));
            pill.setAttribute('height', ph.toFixed(2));
            pill.setAttribute('rx', (4 / z).toFixed(2));
            el._sw = pw * z;
            el._sh = ph * z;
          }
        }
        for (const el of names) {
          const gx = +el.dataset.gx || 0, gy = +el.dataset.gy || 0, gb = el.dataset.gb ? +el.dataset.gb : gy;
          const sw = el._sw || 80, sh = el._sh || 18, cx = gx * z + view.x;
          const at = cy => ({ cy, l: cx - sw / 2, r: cx + sw / 2, t: cy - sh / 2, b: cy + sh / 2 });
          const crosses = box => kept.some(k => box.l < k.r + 6 && k.l < box.r + 6 && box.t < k.b + 4 && k.t < box.b + 4) ||
            obs.some(o => box.l < o.r + 4 && o.l < box.r + 4 && box.t < o.b + 4 && o.t < box.b + 4) ||
            plateBoxes.some(p => p.id !== el.dataset.garden && box.l < p.r && p.l < box.r && box.t < p.b && p.t < box.b);
          // a name sits over its garden; where that would cross another garden or name it steps under its own garden, and where both would it is left out
          const above = at(gy * z - 12 + view.y), below = at(gb * z + 12 + view.y);
          const box = !crosses(above) ? above : !crosses(below) ? below : null, shown = box || above;
          const off = shown.r < 0 || shown.l > m.width || shown.b < 0 || shown.t > m.height;
          const ty = shown === below ? gb + 12 / z : gy - 12 / z;
          if (el._ty !== ty) { el.setAttribute('transform', `translate(${gx} ${ty})`); el._ty = ty; }
          const vis = box || off ? '' : 'hidden';
          if (el.style.visibility !== vis) el.style.visibility = vis;
          if (box && !off) kept.push(box);
        }
      }
    }
    const tagBoxes = updateBedTags(kept, obs);
    if (!layers.labels) {
      if (notesEl) { notesEl.hidden = true; lastNoteKey = ''; }
      if (useCanvas) {
        if (!isMoving()) syncSvgLabels();
        else svgLabelsDirty = true;
        drawCanvas();
      }
      return;
    }
    const bedLabelBoxes = [];
    for (const { geo, parts } of beds.values()) {
      const hasShown = parts.some(p => p._shown && p._wPx);
      if (!hasShown) continue;
      const rad = geo.rot * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
      for (const p of parts) {
        if (!p._shown || !p._wPx) continue;
        const wx = geo.x + p.cx * cos - p.cy * sin, wy = geo.y + p.cx * sin + p.cy * cos;
        const sx = wx * z + view.x, sy = wy * z + view.y;
        const ar = ((geo.rot + (p._rot || 0)) * Math.PI) / 180, hw = p._wPx / 2, hh = p._hPx / 2;
        const ex = hw * Math.abs(Math.cos(ar)) + hh * Math.abs(Math.sin(ar));
        const ey = hw * Math.abs(Math.sin(ar)) + hh * Math.abs(Math.cos(ar));
        const box = { l: sx - ex, r: sx + ex, t: sy - ey, b: sy + ey };
        if (Object.values(box).every(Number.isFinite)) bedLabelBoxes.push(box);   // a part without a finite box must not blind the overlap test
      }
    }
    updateNotes(kept, tagBoxes, bedLabelBoxes);
    if (useCanvas) {
      if (!isMoving()) {
        syncSvgLabels();
      } else {
        svgLabelsDirty = true;
      }
      drawCanvas();
    }
  }
  /**
   * Zoomed in to work: past Fit farm, and the middle soil bed in view at least CALLOUT_PX long on screen. Where no soil bed is in
   * view (zoomed in on pots or crates, the places call-outs are most wanted) the containers in view are measured instead.
   */
  function workingZoom() {
    if (!(view.home > 0) || view.z <= view.home * 1.001) return false;
    const m = $('map').getBoundingClientRect(), eng = App.state.engine;
    return workingSides(m, bed => eng.isSoilBed(bed)) ?? workingSides(m, bed => eng.isCt(bed)) ?? false;
  }
  /** Whether the middle of the beds in view that pass `kind` is CALLOUT_PX long or more; null when none of them is in view. */
  function workingSides(m, kind) {
    const sides = [];
    for (const { bed, geo } of beds.values()) {
      if (!kind(bed)) continue;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [wx, wy] of corners(geo)) {
        const sx = wx * view.z + view.x, sy = wy * view.z + view.y;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      if (x1 < 0 || x0 > m.width || y1 < 0 || y0 > m.height) continue;
      sides.push(Math.max(geo.W, geo.L) * view.z);
    }
    if (!sides.length) return null;
    sides.sort((a, b) => a - b);
    return sides[Math.floor(sides.length / 2)] >= CALLOUT_PX;
  }
  function ensureNotes() {
    if (notesEl) return notesEl;
    const svg = $('map');
    if (!svg || !svg.parentElement) return null;
    notesEl = h('div.map-notes', { id: 'mapNotes', dataset: { hook: 'call-outs' } });
    notesEl.addEventListener('click', e => {
      const btn = e.target.closest('.note-pill[data-bed]');
      if (!btn) return;
      e.stopPropagation();
      const bedId = btn.dataset.bed, pid = btn.dataset.planting || '';
      const item = beds.get(bedId);
      if (item && root.LRFCard && root.LRFCard.bedSeasonOn(item.bed)) root.LRFCard.openBedFromMap(bedId, pid || undefined);
      else if (pid && !seasonOn()) App.select({ type: 'planting', id: pid });
      else App.select({ type: 'bed', id: bedId });
    });
    svg.after(notesEl);
    return notesEl;
  }
  function syncClipFallback(allowBeds, noted) {
    const z = view.z;
    for (const { bed, geo, parts } of beds.values()) {
      const wantBed = allowBeds && allowBeds.has(bed.id);
      for (const part of parts) {
        if (part._shown) continue;
        const cropKey = `${bed.id}|${part.shortCrop || part.crop || ''}`;
        if (wantBed && !noted.has(cropKey) && part._canClip && part._clipCrop) {
          const chars = Math.max(2, Math.floor(part._clipAvail / (part._clipPx * 0.56)));
          const text = fitStr(part._clipCrop, chars);
          const k = `clip|${Math.round(part._clipPx * 4)}|${text}`;
          part._fallback = true;
          const rot = geo.shape === 'circle' ? -geo.rot : upright(geo.rot, part.along ? -90 : 0);
          part.draw = { show: true, mode: 'clip', line1: text, line2: '', px: part._clipPx, rot };
          if (!useCanvas && part._k !== k) {
            part._k = k;
            part.el.style.display = '';
            part.el.style.setProperty('--label-size', (part._clipPx / z) + 'px');
            part.el.textContent = text;
          }
        } else if (part._fallback) {
          part._fallback = false;
          part.draw = null;
          if (!useCanvas && part._k !== '0') { part.el.style.display = 'none'; part._k = '0'; }
        }
      }
    }
  }
  // ── the keyboard: one tab stop for the map; arrows walk the beds, garden by garden; Enter opens a bed; Escape comes back (#252) ──
  let keyBed = null, openedByKeys = false;
  function keyOrder() {
    const eng = App.state.engine, items = [...beds.values()].filter(x => !x.g.classList.contains('dim'));
    const gardenRank = x => { const g = eng.gardenOf(x.bed) || {}; return [+g.order || 0, String(g.name || '')]; };
    return items.sort((a, b) => {
      const [ao, an] = gardenRank(a), [bo, bn] = gardenRank(b);
      return ao - bo || an.localeCompare(bn) || String(a.bed.bed).localeCompare(String(b.bed.bed), undefined, { numeric: true });
    });
  }
  function sayBed(item) {
    const eng = App.state.engine, g = eng.gardenOf(item.bed) || {}, status = eng.bedStatus(item.bed, App.state.date);
    const what = status.crops.length ? [...new Set(status.crops.map(r => r.c.name))].join(', ') : status.resting ? 'turning over' : 'free';
    return `${g.name || 'Garden'} · bed ${item.bed.bed} · ${what}`;
  }
  function focusBed(item) {
    for (const x of beds.values()) x.g.classList.remove('key-focus');
    keyBed = item ? item.bed.id : null;
    if (!item) {
      drawCanvas();
      return;
    }
    item.g.classList.add('key-focus');
    $('mapSay').textContent = sayBed(item);
    drawCanvas();
    const r = $('map').getBoundingClientRect(), box = item.g.getBoundingClientRect();
    if (box.right < r.left || box.left > r.right || box.bottom < r.top || box.top > r.bottom) reveal(item.bed.id);
  }
  function keyWalk() {
    const svg = $('map');
    svg.setAttribute('tabindex', '0');
    svg.setAttribute('aria-label', 'Farm map. Arrow keys go from bed to bed, Enter opens a bed, Escape comes back to the map.');
    svg.after(h('p.map-say', { id: 'mapSay', 'aria-live': 'polite' }));
    svg.addEventListener('focus', () => {
      mapFocused = true;
      if (!keyBed) {
        const first = keyOrder()[0];
        if (first) focusBed(first);
      } else if (beds.get(keyBed)) {
        focusBed(beds.get(keyBed));
      }
      drawCanvas();
    });
    svg.addEventListener('blur', () => {
      mapFocused = false;
      for (const x of beds.values()) x.g.classList.remove('key-focus');
      drawCanvas();
    });
    svg.addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (step) {
        e.preventDefault();
        e.stopPropagation();   // on the map the arrows walk the beds; elsewhere Left and Right still move the date
        const order = keyOrder();
        if (!order.length) return;
        const i = order.findIndex(x => x.bed.id === keyBed);
        focusBed(order[i < 0 ? 0 : (i + step + order.length) % order.length]);
        return;
      }
      if (e.key === 'Enter' && keyBed && beds.get(keyBed)) {
        e.preventDefault();
        openedByKeys = true;
        App.select({ type: 'bed', id: keyBed });
      }
    });
    // Escape closes the card (the page's own Escape) and the focus comes back to the bed it was opened from
    root.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !openedByKeys) return;
      setTimeout(() => {
        if (App.state.sel) return;
        openedByKeys = false;
        svg.focus({ preventScroll: true });
      }, 0);
    });
  }
  // ── Labels: a small menu among the map's tools, as "In the ground" is ──
  let labelPop = null;
  function setLabelMode(mode) {
    labelMode = mode;
    layers.labels = mode !== 'off';
    try { root.localStorage.setItem(LABELS_KEY, mode); } catch (_) { /* a browser that keeps nothing still works */ }
    lastLabelState = '';
    updateLabels();
  }
  function closeLabels(focus) {
    if (!labelPop) return;
    labelPop.remove();
    labelPop = null;
    $('mapLabelToggle').setAttribute('aria-expanded', 'false');
    if (focus) $('mapLabelToggle').focus({ preventScroll: true });
  }
  function openLabels() {
    if (labelPop) { closeLabels(true); return; }
    const btn = $('mapLabelToggle');
    labelPop = h('div.menu-pop.lens-menu', { id: 'mapLabelsMenu', role: 'menu', 'aria-labelledby': 'mapLabelToggle', dataset: { hook: 'labels-menu-list' } },
      LABEL_CHOICES.map(([key, label, says]) => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(key === labelMode), tabIndex: -1, dataset: { labels: key, hook: 'labels-choice' },
        onclick: () => { closeLabels(true); setLabelMode(key); } }, h('span.lens-menu-name', label), h('small', says))));
    labelPop.addEventListener('keydown', e => {
      const items = [...labelPop.querySelectorAll('button')], i = items.indexOf(document.activeElement), n = items.length;
      const to = { ArrowDown: (i + 1) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); items[to].focus(); return; }
      if (e.key === 'Tab') closeLabels(true);
    });
    document.body.append(labelPop);
    const r = btn.getBoundingClientRect();
    labelPop.style.left = Math.round(Math.max(8, Math.min(r.right - labelPop.offsetWidth, root.innerWidth - labelPop.offsetWidth - 8))) + 'px';
    labelPop.style.top = Math.round(r.bottom + 6) + 'px';
    btn.setAttribute('aria-expanded', 'true');
    const items = [...labelPop.querySelectorAll('button')];
    (items.find(el => el.dataset.labels === labelMode) || items[0]).focus({ preventScroll: true });
  }
  function labelsMenu() {
    const btn = $('mapLabelToggle');
    try {
      const kept = root.localStorage.getItem(LABELS_KEY);
      if (LABEL_CHOICES.some(([key]) => key === kept)) labelMode = kept;
    } catch (_) { /* as above */ }
    layers.labels = labelMode !== 'off';
    btn.addEventListener('click', () => openLabels());
    btn.addEventListener('keydown', e => { if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !labelPop) { e.preventDefault(); openLabels(); } });
    root.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !labelPop || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeLabels(true);
    }, true);
    document.addEventListener('pointerdown', e => { if (labelPop && !labelPop.contains(e.target) && !btn.contains(e.target)) closeLabels(false); }, true);
    App.on('view', () => { if (App.state.view !== 'map') closeLabels(false); });
  }
  /**
   * Local call-outs: at working zoom or closer, places whisper-quiet tags right beside
   * short beds, narrow container strips (e.g. potted berry varieties), or dense blocks whose crop or variety name
   * could not fit natively—strictly avoiding every bed. Only with "Names and call-outs" chosen under Labels, and only zoomed in to
   * work (workingZoom): never at Fit farm or wider, and gone again on zooming back out.
   */
  /** Whether call-outs may stand on the map now: chosen, names on, nothing over the map, the crop colours, zoomed in to work, room. */
  function notesCanShow() {
    const lensActive = root.LRFMapLens && root.LRFMapLens.lens() !== 'crop';
    if (labelMode !== 'callouts' || !layers.labels || locked || document.body.dataset.layout || cardOnMap() || lensActive) return false;
    const m = $('map').getBoundingClientRect();
    return m.width >= 520 && m.height >= 260 && workingZoom();
  }
  function updateNotes(gardenPills = [], tagBoxes = [], bedLabelBoxes = []) {
    const host = ensureNotes();
    if (!host) return;
    const hide = (clearFallback = true) => {
      if (clearFallback) syncClipFallback(null, new Set());
      host.hidden = true; lastNoteKey = '';
    };
    if (!notesCanShow()) { hide(); return; }
    // zoomed out, only the crowded places and beds short in fact (not merely small at this zoom) get call-outs (owner's word, Dec 8)
    const far = view.z < (view.home || 0) * 1.25 || (view.z / feetPerPx) < 2.6;
    const { m, top, foot } = overlays();
    const area = clearArea();
    const L = 12, R = m.width - 12, T = Math.max(area.t + 2, 12), B = Math.min(area.b - 2, m.height - 12);
    const eng = App.state.engine, z = view.z;
    const bedObs = [], visible = [], cropByGarden = new Map();
    for (const item of beds.values()) {
      const { bed, geo, g, parts } = item;
      const pts = corners(geo);
      let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
      for (const [wx, wy] of pts) {
        const sx = wx * z + view.x, sy = wy * z + view.y;
        bx0 = Math.min(bx0, sx); bx1 = Math.max(bx1, sx); by0 = Math.min(by0, sy); by1 = Math.max(by1, sy);
      }
      if (bx1 < -20 || bx0 > m.width + 20 || by1 < -20 || by0 > m.height + 20) continue;
      bedObs.push({ item, box: { l: bx0, r: bx1, t: by0, b: by1 } });
      const isSoil = eng.isSoilBed(bed), isCt = eng.isCt(bed);
      if ((!isSoil && !isCt) || !parts.length || g.classList.contains('dim')) continue;
      const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
      if (cx < L || cx > R || cy < T || cy > B) continue;
      visible.push({ item, isSoil, isCt, bx0, bx1, by0, by1 });
      const seen = new Set();
      for (const p of parts) {
        const nm = p.shortCrop || p.crop;
        if (!nm || seen.has(nm)) continue;
        seen.add(nm);
        const key = `${bed.gardenId}|${nm}`;
        cropByGarden.set(key, (cropByGarden.get(key) || 0) + 1);
      }
    }
    const visibleIds = new Set(visible.map(v => v.item.bed.id));
    const candidates = [];
    let unlabeledCount = 0;
    const longSides = [...beds.values()].filter(x => eng.isSoilBed(x.bed)).map(x => Math.max(x.geo.W, x.geo.L)).sort((a, b) => a - b);
    const shortFt = (longSides[Math.floor(longSides.length / 2)] || 0) * 0.4;
    for (const { item, isCt, bx0, bx1, by0, by1 } of visible) {
      if (far && !isCt && !(Math.max(item.geo.W, item.geo.L) < shortFt)) continue;
      const { bed, geo, parts } = item;
      const shownParts = parts.filter(p => p._shown);
      const hiddenAll = parts.filter(p => !p._shown);
      const hiddenNovel = hiddenAll.filter(p => !shownParts.some(s => (s.shortCrop || s.crop) === (p.shortCrop || p.crop) && (!p.variety || s.variety === p.variety)));
      const varMissing = shownParts.filter(p => p.variety && !p._varShown);
      const shortBed = Math.max(geo.W, geo.L) * z < 72;
      let target = null, priority = 1, crops = [], vars = [], full = '', named = false;
      if (hiddenNovel.length) {
        if (!geo.cells) unlabeledCount++;   // a row of pots hands its names over on purpose: it does not make a block crowded
        target = hiddenNovel; priority = 0;
        const uniqCrops = [], uniqFull = [];
        for (const p of hiddenNovel) {
          const nm = p.shortCrop || p.crop;
          if (nm && !uniqCrops.includes(nm)) uniqCrops.push(nm);
          const fl = p.variety ? `${nm} · ${p.variety}` : nm;
          if (fl && !uniqFull.includes(fl)) uniqFull.push(fl);
        }
        crops = uniqCrops; vars = [...new Set(hiddenNovel.map(p => p.variety).filter(Boolean))];
        full = uniqFull.slice(0, 4).join(', ');
      } else if (varMissing.length) {
        const sameCropInGarden = varMissing.some(p => (cropByGarden.get(`${bed.gardenId}|${p.shortCrop || p.crop}`) || 0) >= 2);
        if (!isCt && !sameCropInGarden && !shortBed) continue;
        target = varMissing; priority = isCt ? 0 : 1;
        const p0 = varMissing[0], nm = p0.shortCrop || p0.crop;
        const uniqVars = [];
        for (const p of varMissing) if (p.variety && !uniqVars.includes(p.variety)) uniqVars.push(p.variety);
        crops = [nm]; vars = uniqVars; named = true;   // the crop already stands in the bed: the call-out adds its variety
        full = `${nm} · ${uniqVars.join(', ')}`;
      }
      if (!target || !crops.length) continue;
      const rad = geo.rot * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
      const add = (list, cs, vs, isNamed, fullText) => {
        let ax = 0, ay = 0;
        for (const p of list) {
          const wx = geo.x + p.cx * cos - p.cy * sin, wy = geo.y + p.cx * sin + p.cy * cos;
          ax += wx * z + view.x;
          ay += wy * z + view.y;
        }
        ax /= list.length;
        ay /= list.length;
        const pid = list.length === 1 && !String(list[0].id || '').startsWith('season-') ? list[0].id : '';
        candidates.push({ bedId: bed.id, gardenId: bed.gardenId || '', geo, pid, priority, crops: cs, vars: vs, named: isNamed, full: fullText, color: list[0].color || 'var(--ink)', ax, ay, bx0, bx1, by0, by1 });
      };
      // a row of pots or crates holding several crops: one call-out for each crop, pointing at its own pots, so each crop is named
      if (geo.cells && !named && crops.length > 1) {
        for (const nm of crops) {
          const own = target.filter(p => (p.shortCrop || p.crop) === nm);
          const ownVars = [...new Set(own.map(p => p.variety).filter(Boolean))];
          add(own, [nm], ownVars, false, ownVars.length ? `${nm} · ${ownVars.join(', ')}` : nm);
        }
        continue;
      }
      add(target, crops, vars, named, full);
    }
    // what a call-out says: the name that tells it apart from its neighbours (the owner's word, Dec 8). One crop with a call-out of the
    // same crop close by: its variety; otherwise the crop. No variety set: the crop. Three crops or more (a mixed crate): the crops.
    const NEAR = 120, near = (a, b) => a.bx0 < b.bx1 + NEAR && b.bx0 < a.bx1 + NEAR && a.by0 < b.by1 + NEAR && b.by0 < a.by1 + NEAR;
    const joined = (list, most) => list.length <= 2 ? list.join(' · ') : fitPillText(`${list[0]} · ${list[1]} +${list.length - 2}`, most);
    const hNote = 22, GAP = 8, LEAD_MIN = 18, STUB = 8, MAX_NOTES = 8;   // #230: at most 8 call-outs, none in a crowded block
    for (const c of candidates) {
      const twin = c.crops.length === 1 && c.vars.length && (c.named || candidates.some(o => o !== c && o.crops.includes(c.crops[0]) && near(c, o)));
      c.text = fitPillText(twin ? joined(c.vars, 26) : joined(c.crops, 26), 26);
      c.wNote = clamp(Math.ceil(measureBodyEm(c.text, 600) * 11) + 35, 52, 210);
    }
    if (!candidates.length) { syncClipFallback(far ? null : visibleIds, new Set()); hide(false); return; }
    if (unlabeledCount > 8 && unlabeledCount > visible.length * 0.45) { syncClipFallback(far ? null : visibleIds, new Set()); hide(false); return; }   // #230: a crowded block gets no call-outs; its beds keep a clipped name
    const sample = $('mapSample'), sr = sample && !sample.hidden ? sample.getBoundingClientRect() : null;
    const uiObs = [...top, ...foot, ...gardenPills, ...tagBoxes, ...bedLabelBoxes];
    if (sr && sr.height) uiObs.push({ l: sr.left - m.left, r: sr.right - m.left, t: sr.top - m.top, b: sr.bottom - m.top });
    const placedNotes = [], items = [], colAlign = new Map();
    const blocked = box => box.l < L || box.r > R || box.t < T || box.b > B ||
      uiObs.some(o => overlaps(box, o, 6, 4)) ||
      bedObs.some(b => overlaps(box, b.box, 4, 4) && boxHitsGeo(box, b.item.geo, z, 4)) ||
      placedNotes.some(o => overlaps(box, o, 6, 6));
    const stemHitsOtherBed = (spot, bedId) => {
      const { sx, sy, ex, ey, side } = spot;
      const pts = [];
      let mx = ex, my = ey;
      if (side === 'r' || side === 'l') {
        if (Math.abs(ey - sy) > 1.5 && Math.abs(ex - sx) >= STUB + 2) mx = side === 'r' ? ex - STUB : ex + STUB;
      } else if (Math.abs(ex - sx) > 1.5 && Math.abs(ey - sy) >= STUB + 2) {
        my = side === 't' ? ey + STUB : ey - STUB;
      }
      for (const t of [0.2, 0.35, 0.5, 0.65, 0.8]) pts.push([sx + (mx - sx) * t, sy + (my - sy) * t]);
      if (mx !== ex || my !== ey) pts.push([(mx + ex) / 2, (my + ey) / 2]);
      return pts.some(([px, py]) => {
        const pBox = { l: px, r: px, t: py, b: py };
        return bedObs.some(b => b.item.bed.id !== bedId && overlaps(pBox, b.box, 0, 0) && boxHitsGeo(pBox, b.item.geo, z, 0));
      });
    };
    const endAnchor = (c, box, side) => {
      let sx, sy, ex, ey;
      if (side === 'r' || side === 'l') {
        ex = side === 'r' ? box.l : box.r;
        ey = (box.t + box.b) / 2;
        const targetY = ey >= c.by0 + 3 && ey <= c.by1 - 3 ? ey : clamp(c.ay, c.by0 + 2, c.by1 - 2);
        [sx, sy] = bedEdgePoint(c.geo, c.ax, targetY, ex, ey, side, z);
      } else {
        ex = clamp(c.ax, box.l + 8, box.r - 8);
        ey = side === 't' ? box.b : box.t;
        const targetX = ex >= c.bx0 + 3 && ex <= c.bx1 - 3 ? ex : clamp(c.ax, c.bx0 + 2, c.bx1 - 2);
        [sx, sy] = bedEdgePoint(c.geo, targetX, c.ay, ex, ey, side, z);
      }
      return { box, sx, sy, ex, ey, side };
    };
    const placeSingle = mb => {
      const wNote = mb.wNote;
      const sides = [
        { k: 'l', d: Math.abs(mb.ax - mb.bx0) },
        { k: 'r', d: Math.abs(mb.bx1 - mb.ax) },
        { k: 't', d: Math.abs(mb.ay - mb.by0) },
        { k: 'b', d: Math.abs(mb.by1 - mb.ay) }
      ].sort((a, b) => a.d - b.d);
      const aligned = colAlign.get(mb.gardenId);
      if (aligned) {
        const ex = aligned.side === 'r' ? aligned.colLeft : aligned.colLeft + wNote;
        const hitGap = Math.abs(ex - (aligned.side === 'r' ? mb.bx1 : mb.bx0));
        if (hitGap <= 96) {
          for (const off of [0, 30, -30, 60, -60]) {
            const x0 = Math.round(aligned.colLeft), y0 = Math.round(mb.ay - hNote / 2 + off);
            const box = { l: x0, r: x0 + wNote, t: y0, b: y0 + hNote };
            const spot = endAnchor(mb, box, aligned.side);
            if (!blocked(box) && Math.hypot(spot.ex - spot.sx, spot.ey - spot.sy) >= 16 && !stemHitsOtherBed(spot, mb.bedId)) return spot;
          }
        }
      }
      for (const reach of [18, 28, 38]) {
        for (const { k } of sides) {
          for (const off of [0, 30, -30, 60, -60]) {
            let x0, y0;
            if (k === 'r') { x0 = mb.bx1 + reach; y0 = mb.ay - hNote / 2 + off; }
            else if (k === 'l') { x0 = mb.bx0 - reach - wNote; y0 = mb.ay - hNote / 2 + off; }
            else if (k === 't') { x0 = mb.ax - wNote / 2 + off; y0 = mb.by0 - reach - hNote; }
            else { x0 = mb.ax - wNote / 2 + off; y0 = mb.by1 + reach; }
            const box = { l: Math.round(x0), r: Math.round(x0) + wNote, t: Math.round(y0), b: Math.round(y0) + hNote };
            const spot = endAnchor(mb, box, k);
            if (!blocked(box) && Math.hypot(spot.ex - spot.sx, spot.ey - spot.sy) >= 16 && !stemHitsOtherBed(spot, mb.bedId)) {
              if ((k === 'r' || k === 'l') && !colAlign.has(mb.gardenId)) colAlign.set(mb.gardenId, { side: k, colLeft: box.l });
              return spot;
            }
          }
        }
      }
      return null;
    };
    const byGroup = new Map();
    for (const c of candidates) {
      const gk = `${c.priority}|${c.gardenId}`;
      let arr = byGroup.get(gk);
      if (!arr) byGroup.set(gk, arr = []);
      arr.push(c);
    }
    const groups = [...byGroup.values()].map(arr => {
      arr.sort((a, b) => a.ay - b.ay);
      const inView = arr.every(c => c.bx0 >= L && c.bx1 <= R && c.by0 >= T && c.by1 <= B) ? 1 : 0;
      return { pri: arr[0].priority, inView, ay: arr[0].ay, arr };
    }).sort((a, b) => a.pri - b.pri || b.inView - a.inView || a.ay - b.ay);
    let tried = 0;
    for (const grp of groups) {
      if (items.length >= MAX_NOTES || tried > 60) break;
      const todo = grp.arr.slice(0, MAX_NOTES - items.length);
      const clusters = [];
      for (const c of todo) {
        const cur = clusters[clusters.length - 1], prev = cur && cur[cur.length - 1];
        if (prev && Math.abs(c.ay - prev.ay) >= 12 && Math.abs(c.ay - prev.ay) <= 76 &&
          Math.abs(c.ax - prev.ax) <= Math.max(c.bx1 - c.bx0, prev.bx1 - prev.bx0) + 28) cur.push(c);
        else clusters.push([c]);
      }
      for (const cluster of clusters) {
        if (items.length >= MAX_NOTES || tried > 60) break;
        const cl = cluster.slice(0, MAX_NOTES - items.length);
        let stacked = false;
        if (cl.length >= 2) {
          tried += cl.length;
          const gMinX = Math.min(...cl.map(c => c.bx0)), gMaxX = Math.max(...cl.map(c => c.bx1));
          const maxW = Math.max(...cl.map(c => c.wNote)), k = cl.length;
          const pitch = clamp(Math.round((cl[k - 1].ay - cl[0].ay) / (k - 1)), hNote + GAP, 48);
          const meanAy = cl.reduce((sum, c) => sum + c.ay, 0) / k;
          const totalH = (k - 1) * pitch + hNote;
          const baseTop = clamp(Math.round(meanAy - totalH / 2), T + 2, Math.max(T + 2, B - 2 - totalH));
          const sideOrder = (R - gMaxX >= maxW + LEAD_MIN && R - gMaxX >= gMinX - L) || gMinX - L < maxW + LEAD_MIN ? ['r', 'l'] : ['l', 'r'];
          const aligned = colAlign.get(cl[0].gardenId);
          if (aligned && sideOrder[0] !== aligned.side) sideOrder.reverse();
          tryCol: for (const side of sideOrder) {
            const xTries = [];
            if (aligned && aligned.side === side) xTries.push(aligned.colLeft);
            for (const reach of [LEAD_MIN, 28, 38]) xTries.push(side === 'r' ? gMaxX + reach : gMinX - reach - maxW);
            for (const xCand of xTries) {
              const colLeft = Math.round(xCand);
              for (const dy of [0, -10, 10, -22, 22, -36, 36]) {
                const spots = [];
                let ok = true;
                for (let i = 0; i < k; i++) {
                  const y0 = baseTop + i * pitch + dy;
                  const box = { l: colLeft, r: colLeft + cl[i].wNote, t: y0, b: y0 + hNote };
                  if (blocked(box)) { ok = false; break; }
                  const spot = endAnchor(cl[i], box, side);
                  if (Math.hypot(spot.ex - spot.sx, spot.ey - spot.sy) < 16 || stemHitsOtherBed(spot, cl[i].bedId)) { ok = false; break; }
                  spots.push(spot);
                }
                if (ok) {
                  for (let i = 0; i < k; i++) {
                    placedNotes.push(spots[i].box);
                    items.push({ ...cl[i], ...spots[i] });
                  }
                  if (!colAlign.has(cl[0].gardenId)) colAlign.set(cl[0].gardenId, { side, colLeft });
                  stacked = true;
                  break tryCol;
                }
              }
            }
          }
        }
        if (!stacked) {
          for (const mb of cl) {
            if (items.length >= MAX_NOTES || ++tried > 60) break;
            const spot = placeSingle(mb);
            if (!spot) continue;
            placedNotes.push(spot.box);
            items.push({ ...mb, ...spot });
          }
        }
      }
    }
    const noted = new Set();
    for (const it of items) {
      for (const crop of it.crops || []) noted.add(`${it.bedId}|${crop}`);
    }
    syncClipFallback(far ? null : visibleIds, noted);
    if (!items.length) { hide(false); return; }
    const key = items.map(it => `${it.bedId}:${it.text}:${Math.round(it.box.l)},${Math.round(it.box.t)}:${Math.round(it.sx)},${Math.round(it.sy)}:${Math.round(it.ex)},${Math.round(it.ey)}:${it.side}`).join('|');
    host.hidden = false;
    if (key === lastNoteKey) return;
    lastNoteKey = key;
    clear(host);
    const lines = s('svg.note-lines', { 'aria-hidden': 'true' });
    for (const it of items) {
      const sx = +it.sx.toFixed(1), sy = +it.sy.toFixed(1), ex = +it.ex.toFixed(1), ey = +it.ey.toFixed(1);
      let d;
      if (it.side === 'r' || it.side === 'l') {
        d = Math.abs(ey - sy) <= 1.5 || Math.abs(ex - sx) < STUB + 2
          ? `M${sx} ${sy}L${ex} ${ey}`
          : `M${sx} ${sy}L${(it.side === 'r' ? ex - STUB : ex + STUB).toFixed(1)} ${ey}L${ex} ${ey}`;
      } else {
        d = Math.abs(ex - sx) <= 1.5 || Math.abs(ey - sy) < STUB + 2
          ? `M${sx} ${sy}L${ex} ${ey}`
          : `M${sx} ${sy}L${ex} ${(it.side === 't' ? ey + STUB : ey - STUB).toFixed(1)}L${ex} ${ey}`;
      }
      lines.append(
        s('path.note-stem', { d }),
        s('circle.note-dot', { cx: String(sx), cy: String(sy), r: '2.2' })
      );
      const btn = h('button.note-pill', { type: 'button', title: it.full && it.full !== it.text ? it.full : null, dataset: { bed: it.bedId, planting: it.pid, hook: 'call-out' } },
        h('i', { style: { background: it.color } }),
        h('span', it.text));
      btn.style.left = `${Math.round(it.box.l)}px`;
      btn.style.top = `${Math.round(it.box.t)}px`;
      host.append(btn);
    }
    host.prepend(lines);
  }
  /** Bounding box of spaces together with the garden plates of their gardens so no plate touches or hides behind a panel (#487). */
  function plateBounds(items) {
    const box = bounds(items);
    const gids = new Set(items.map(it => it.bed && it.bed.gardenId).filter(Boolean));
    let { x0, y0, x1, y1 } = box;
    for (const p of plateWorld) {
      if (!gids.has(p.id)) continue;
      if (p.x0 < x0) x0 = p.x0;
      if (p.y0 < y0) y0 = p.y0;
      if (p.x1 > x1) x1 = p.x1;
      if (p.y1 > y1) y1 = p.y1;
    }
    return { x0, y0, x1, y1 };
  }
  /** Whether every garden plate sits cleanly inside the visible map area. */
  function allInView() {
    const rect = $('map').getBoundingClientRect();
    if (!rect.width || !beds.size) return true;
    const box = plateBounds([...beds.values()]);
    const x0 = box.x0 * view.z + view.x;
    const x1 = box.x1 * view.z + view.x;
    const y0 = box.y0 * view.z + view.y;
    const y1 = box.y1 * view.z + view.y;
    return x0 >= 8 && x1 <= rect.width - 8 && y0 >= 20 && y1 <= rect.height - 36;
  }
  /** The view that frames some spaces, with room for the tools above and the legend below. Nothing is moved here. */
  function framed(items, pad, top = 30, most = 60, wholeFarm = false) {
    const rect = $('map').getBoundingClientRect();
    if (!rect.width || !items.length) return null;
    // with a card open on the map, framed in the part left of it (the reviewer of #146)
    const card = cardOnMap(), wide = card && card.offsetWidth ? Math.max(120, cardLeft(card) - rect.left - 12 - 16) : rect.width;   // 16 more: a bed's end grip reaches past the bed
    const box = wholeFarm ? plateBounds(items) : bounds(items), w = (box.x1 - box.x0) || 100, hgt = (box.y1 - box.y0) || 100;
    const inset = wholeFarm && pad > 0 ? 16 : 0;
    const usableW = Math.max(120, wide - 2 * inset);
    const z = Math.min(60, most, usableW / (w * (1 + 2 * pad)), (rect.height - top - 46) / (hgt * (1 + 2 * pad)));
    return { z, x: wide / 2 - (box.x0 + w / 2) * z, y: (rect.height - 46 + top) / 2 - (box.y0 + hgt / 2) * z };
  }
  // ── moving the view smoothly ──
  const calm = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let gliding = 0;
  // the wheel's chase: where the zoom is headed, and the point of the map held under the pointer on the way
  const WHEEL = { step: 1.25, tau: 90, fine: 40, idle: 140, give: 0.9 };
  const chase = { raf: 0, tz: 1, px: 0, py: 0, wx: 0, wy: 0, t: 0, tau: 0, last: 0 };
  function settle(keepChase) {
    if (gliding) { cancelAnimationFrame(gliding); gliding = 0; }
    if (!keepChase && chase.raf) {
      cancelAnimationFrame(chase.raf); chase.raf = 0;
      // cut short while the wheel had it past the floor (a press, a drag): it is not left there (Codex on #173)
      const held = bounded(view);
      if (held.z !== view.z) { view.x = held.x; view.y = held.y; view.z = held.z; applyView(); }
    }
    if (useCanvas && !isMoving()) {
      setMovingState(false);
    }
  }
  /**
   * Take the view to `to` in one eased motion. The point in the middle of the map is carried in a straight line while the
   * zoom changes by equal ratios, so near and far moves both read as one movement and not a slide followed by a jump.
   */
  function glide(to, ms = 280) {
    settle();
    to = bounded(to);
    const rect = $('map').getBoundingClientRect();
    if (calm() || !(ms > 0) || !rect.width) { view.x = to.x; view.y = to.y; view.z = to.z; applyView(); return; }
    const mid = v => [(rect.width / 2 - v.x) / v.z, (rect.height / 2 - v.y) / v.z], from = { x: view.x, y: view.y, z: view.z }, a = mid(from), b = mid(to);
    let t0 = 0;
    const step = now => {
      // the clock starts at the motion's first frame: a heavy frame before it (a card drawn on a large map) cannot eat the motion
      if (!t0) t0 = now;
      const k = clamp((now - t0) / ms, 0, 1), e = 1 - Math.pow(1 - k, 3);
      const z = Math.exp(Math.log(from.z) + (Math.log(to.z) - Math.log(from.z)) * e), cx = a[0] + (b[0] - a[0]) * e, cy = a[1] + (b[1] - a[1]) * e;
      view.z = z; view.x = rect.width / 2 - cx * z; view.y = rect.height / 2 - cy * z;
      if (k >= 1) { view.x = to.x; view.y = to.y; view.z = to.z; gliding = 0; } else gliding = requestAnimationFrame(step);
      applyView();
      if (!gliding && reboundDue) { reboundDue = false; rebound(false); }
      if (!gliding && revealDue) { revealDue = false; revealPick(); }   // a window resized mid-glide: the pick against the card as it now stands
    };
    gliding = requestAnimationFrame(step);
  }
  /** The view after zooming by `factor` about a point on the screen. */
  function zoomed(cx, cy, factor) {
    const rect = $('map').getBoundingClientRect(), px = cx - rect.left, py = cy - rect.top, z = clamp(view.z * factor, 0.05, 60);
    return { z, x: px - (px - view.x) * (z / view.z), y: py - (py - view.y) * (z / view.z) };
  }
  /**
   * The beds are framed; the farm photo is then settled under them. On a screen wider than the photo the whole photo sits in
   * the middle, with the same margin either side. Where the photo is the wider, it is slid just far enough that no empty strip
   * shows beside it while its other side runs off the screen. Either way every bed stays in view.
   */
  function settlePhoto(v) {
    const photo = $('mapPhoto'), whole = $('map').getBoundingClientRect(), w = +photo.getAttribute('width') * v.z;
    // with a card open on the map, the photo is settled in the part left of it, as the beds were framed there (the reviewer of #146)
    const card = cardOnMap(), rect = card && card.offsetWidth ? { width: Math.max(120, cardLeft(card) - whole.left - 12) } : whole;
    if (!App.state.mapImageUrl || !layers.photo || !(w > 0) || !beds.size) return v;
    const box = plateBounds([...beds.values()]), lo = 12 - box.x0 * v.z, hi = rect.width - 12 - box.x1 * v.z;
    if (lo > hi) return v;
    return { ...v, x: clamp(w <= rect.width ? (rect.width - w) / 2 : clamp(v.x, rect.width - w, 0), lo, hi) };
  }
  /**
   * A strip of paper beside the photo is either absent or generous. Where framing the spaces leaves the photo a little short of the
   * map's width or height, the view is drawn in until the photo meets the map, as long as every space still fits.
   */
  function noSliver(v) {
    const photo = $('mapPhoto'), m = $('map').getBoundingClientRect(), pw = +photo.getAttribute('width'), ph = +photo.getAttribute('height');
    if (!App.state.mapImageUrl || !layers.photo || !(pw > 0) || !(ph > 0) || !beds.size || cardOnMap()) return v;
    const thin = gap => gap > 0.5 && gap < 2 * SLIVER, gx = m.width - pw * v.z, gy = m.height - ph * v.z;
    if (!thin(gx) && !thin(gy)) return v;
    const z = Math.max(thin(gx) ? m.width / pw : 0, thin(gy) ? m.height / ph : 0), most = framed([...beds.values()], 0, 30, 60, true);
    if (!most || z > most.z) return v;
    const tight = framed([...beds.values()], 0.05, 30, 60, true), k = z / tight.z, box = plateBounds([...beds.values()]), cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
    return { z, x: tight.x + cx * tight.z * (1 - k), y: tight.y + cy * tight.z * (1 - k) };
  }
  const SLIVER = 56, MARGIN = 48;   // the narrowest strip of paper left beside the photo; the paper about the whole photo, zoomed all the way out
  /** Take the view somewhere: at once, or eased when the grower asked for it by hand. */
  function go(to, eased) { if (eased) glide(to); else { settle(); view.x = to.x; view.y = to.y; view.z = to.z; applyView(); } }
  /** The full-farm overview view (every space + settled photo). */
  function homeView() {
    const to = framed([...beds.values()], 0.05, 30, 60, true);
    return to ? bounded(settlePhoto(noSliver(to))) : null;
  }
  function fit(later, eased) {
    if (later === true) { view.fitted = false; return; }
    ensureBuilt();
    const home = homeView();
    if (!home) return;
    fitIds = new Set(beds.keys());   // the spaces this framed (#216)
    view.home = home.z; view.fitted = true; view.moved = false; returnTo = null;
    go(home, eased === true);
  }
  function fitFarm(eased) {
    ensureBuilt();
    const home = homeView();
    if (!home) return;
    fitIds = new Set(beds.keys());
    view.home = home.z; view.fitted = true; view.moved = true; returnTo = null;
    go(home, eased === true);
  }
  function fitGarden(id, eased) {
    ensureBuilt();
    const to = framed([...beds.values()].filter(x => x.bed.gardenId === id), 0.22, 54);
    if (to) { view.moved = true; returnTo = null; go(to, eased === true); }
  }
  /** Frame some spaces by id: the layout editor brings what is being worked on into view. It never zooms closer than is useful. */
  function fitSpaces(ids, eased, pad = 0.3) {
    ensureBuilt();
    const to = framed(ids.map(id => beds.get(id)).filter(Boolean), pad, 54, Math.max(view.z, 22));
    if (to) { view.moved = true; go(to, eased === true); }
  }
  function zoomAt(cx, cy, factor) {
    const to = bounded(zoomed(cx, cy, factor));
    view.x = to.x; view.y = to.y; view.z = to.z; view.moved = true; returnTo = null; revealDue = false;
    applyView();
  }

  // ── the view's bounds, and a pick brought into view ──
  /** The card on the Map, when one stands there (not one on its way out). */
  const cardOnMap = () => (App.state.view === 'map' ? document.querySelector('.stage > .lrf-card:not(.leaving)') : null);
  /** Where the card stands once it has come: its place in the page, not where its entrance has it this frame. */
  const cardLeft = c => c.parentElement.getBoundingClientRect().left + c.offsetLeft;
  /** The part of the map a space can be seen in, in the map's own pixels: below its tools, above its key, left of the card. */
  /** What stands over the map, in the map's own pixels: at its top (the tools, the scale) and at its foot (the key, or
   *  Edit layout's bar). */
  function overlays() {
    const m = $('map').getBoundingClientRect(), at = el => { const r = el && !el.hidden && el.getBoundingClientRect(); return r && r.height ? { l: r.left - m.left, r: r.right - m.left, t: r.top - m.top, b: r.bottom - m.top } : null; };
    return { m, top: [document.querySelector('.map-tools'), $('mapScale')].map(at).filter(Boolean), foot: [$('mapBar'), $('lePill')].map(at).filter(Boolean) };
  }
  /** The part of the map a space from x0 to x1 can be seen in: below whatever stands over the map's top above that stretch, above
   *  whatever stands at its foot below it, left of the card. */
  function clearArea(x0 = -Infinity, x1 = Infinity, y0 = -Infinity, y1 = Infinity) {
    const { m, top, foot } = overlays(), a = { l: 12, t: 12, r: m.width - 12, b: m.height - 12 }, over = o => o.l < x1 && o.r > x0;
    for (const o of top) if (over(o)) a.t = Math.max(a.t, o.b + 8);
    for (const o of foot) if (over(o)) a.b = Math.min(a.b, o.t - 8);
    // the card only where it stands: a space above or below a short card is not under it (Codex on #146)
    const c = cardOnMap();
    if (c && c.offsetWidth) {
      const ct = c.parentElement.getBoundingClientRect().top + c.offsetTop - m.top, cb = ct + c.offsetHeight;
      if (y0 < cb + 12 && y1 > ct - 12) a.r = Math.min(a.r, cardLeft(c) - m.left - 12);
    }
    return a;
  }
  /** What the map can show: the farm photo and every space drawn on it. With no photo, the spaces with a quarter of their size about them. */
  function contentBox() {
    const photo = $('mapPhoto'), b = beds.size ? bounds([...beds.values()]) : null;
    if (App.state.mapImageUrl && layers.photo) {
      const w = +photo.getAttribute('width'), hgt = +photo.getAttribute('height');
      return b ? { x0: Math.min(0, b.x0), y0: Math.min(0, b.y0), x1: Math.max(w, b.x1), y1: Math.max(hgt, b.y1) } : { x0: 0, y0: 0, x1: w, y1: hgt };
    }
    if (!b) return null;
    const px = Math.max(40, (b.x1 - b.x0) * 0.25), py = Math.max(40, (b.y1 - b.y0) * 0.25);
    return { x0: b.x0 - px, y0: b.y0 - py, x1: b.x1 + px, y1: b.y1 + py };
  }
  /**
   * A view held to the farm: where the photo is larger than the map it covers it, edge to edge; where it is smaller it stays wholly
   * on the map, in the middle of it. Never zoomed out past the whole photo with a margin of paper about it. A card open
   * on the Map adds room at the right, enough to slide a space out from under it. While the layout is edited the view is free: a new
   * garden can be drawn past the photo.
   */
  function zoomFloor() {
    const m = $('map').getBoundingClientRect(), c = contentBox();
    if (!m.width || !m.height || !c || locked) return 0;
    // never zoomed out past the whole photo with a margin of paper about it, nor kept from Fit farm's own view of every space (the reviewer of #146)
    const all = beds.size ? framed([...beds.values()], 0.05) : null, edge = App.state.mapImageUrl && layers.photo ? 2 * MARGIN : 0;
    return Math.min(Math.max(120, m.width - edge) / (c.x1 - c.x0), Math.max(120, m.height - edge) / (c.y1 - c.y0), all ? all.z : Infinity);
  }
  function bounded(v, give = 1) {
    const m = $('map').getBoundingClientRect(), c = contentBox();
    if (!m.width || !m.height || !c || locked) return v;
    const z = Math.max(v.z, zoomFloor() * give);   // give: the wheel may pass the floor a little on its way, and is brought back
    const card = cardOnMap(), room = card && card.offsetWidth ? Math.max(0, m.right - cardLeft(card) + 12) : 0;
    // while something is picked, room above and below too, so a space under the tools or the key can be brought clear of them
    // (Codex on #146); with nothing picked the map glides back, or is held to the farm again
    let up = 0, down = 0;
    if (App.state.sel) { const o = overlays(); for (const r of o.top) up = Math.max(up, r.b + 8); for (const r of o.foot) down = Math.max(down, m.height - r.t + 8); }
    // the content's near edge on screen: larger than the map, from where its far edge meets the part clear of the card (or the key)
    // to where its near edge meets the map's (or the tools'); smaller, anywhere that leaves it wholly on the map, or clear of them
    const axis = (at, lo, hi, size, far, near) => {
      // smaller than the map it sits in the middle of it, and moves from there only as far as the card, the tools or the key ask
      const w = (hi - lo) * z, mid = Math.max(0, (size - w) / 2), from = Math.min(mid, size - far - w), to = mid + near;
      return clamp(at, from - lo * z, to - lo * z);
    };
    const k = z / v.z, cx = m.width / 2, cy = m.height / 2;   // a zoom raised to the floor is raised about the middle of the map
    return { ...v, z, x: axis(cx - (cx - v.x) * k, c.x0, c.x1, m.width, room, 0), y: axis(cy - (cy - v.y) * k, c.y0, c.y1, m.height, down, up) };
  }
  /**
   * A space just picked, on the map or anywhere else. Left exactly where it is when it is in plain view: the grower just clicked it.
   * Otherwise moved the least distance that clears the card, the tools and the key, eased, as the card comes; a space wholly out of
   * sight (picked in Find, on the Timeline, from Loose ends) is brought to the middle of the part that is clear. The zoom never
   * changes. A planting picked is kept clear itself, not the whole of its bed; a space larger than the clear part is in view
   * enough and is not moved. The view it left is kept, and given back when nothing is picked, unless the grower has moved the map since.
   */
  function reveal(bedId, plantingId) {
    cancelAnimationFrame(revealRaf);
    revealRaf = requestAnimationFrame(() => {
      revealRaf = 0;
      const g = beds.get(bedId)?.g, fill = plantingId && g ? g.querySelector(`[data-planting="${CSS.escape(plantingId)}"]`) : null;
      const shape = fill && fill.getBoundingClientRect().width ? fill : g && g.querySelector('.bed-base');
      if (!shape || locked || gesture || root.LRFDrag.active() || App.state.view !== 'map') return;
      if (gliding) { revealDue = true; return; }   // the view is still moving: looked at where it lands, not where it is now
      const m = $('map').getBoundingClientRect(), r = shape.getBoundingClientRect(), pad = 24;
      const x0 = r.left - m.left, x1 = r.right - m.left, y0 = r.top - m.top, y1 = r.bottom - m.top, a = clearArea(x0, x1, y0, y1);
      if (!m.width || a.r <= a.l || a.b <= a.t) return;   // a narrow clear part still takes a space that fits it (GPT Zoom Out on #146: 720 wide)
      const away = x1 < 0 || x0 > m.width || y1 < 0 || y0 > m.height;   // off the map altogether, not merely under the card
      // a space that fits the clear part only with less than the whole gap is still brought clear, with what gap there is (GPT Zoom Out on #146: 720 wide)
      const need = (lo, hi, A, B) => { if (away) return (A + B - lo - hi) / 2; const room = B - A - (hi - lo); if (room < 0) return 0; const p = Math.min(pad, room / 2); return lo < A + p ? A + p - lo : hi > B - p ? B - p - hi : 0; };
      // the move worked out where the space will land, not where it stands: clearing the tools by moving down must not put it
      // behind the card, nor clearing the card by moving left put it under the tools (Codex on #146). Twice settles it.
      let dx = need(x0, x1, a.l, a.r), dy = need(y0, y1, a.t, a.b);
      for (let k = 0; k < 2; k++) {
        const ax = clearArea(x0, x1, y0 + dy, y1 + dy); dx = need(x0, x1, ax.l, ax.r);
        const ay = clearArea(x0 + dx, x1 + dx, y0, y1); dy = need(y0, y1, ay.t, ay.b);
      }
      // where the two undo each other (the move left that clears the card takes the space from under the tools, so the move down is
      // dropped, and it lands behind the card), each keeps the move it needed on its own (Codex on #146, 86b4ab5)
      const clearAt = (mx, my) => { const c = clearArea(x0 + mx, x1 + mx, y0 + my, y1 + my); return x0 + mx >= c.l - 0.5 && x1 + mx <= c.r + 0.5 && y0 + my >= c.t - 0.5 && y1 + my <= c.b + 0.5; };
      if (!away && !clearAt(dx, dy)) { const sy = need(y0, y1, a.t, a.b), ax = clearArea(x0, x1, y0 + sy, y1 + sy), sx = need(x0, x1, ax.l, ax.r); if (clearAt(sx, sy)) { dx = sx; dy = sy; } }
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      if (!returnTo) returnTo = { x: view.x, y: view.y, z: view.z };
      view.moved = true;
      glide({ x: view.x + dx, y: view.y + dy, z: view.z }, 240);
    });
  }
  /** Nothing picked: the map glides back to where the pick found it, if the grower has not moved it since. Asked while another
   *  view is shown, the way back is kept, and taken when the Map is shown again with still nothing picked (Codex on #146). */
  let backDue = false;
  function goBack() {
    if (!returnTo && !locked && App.state.view === 'map') { rebound(true); return; }   // the card's room gone: held to the farm again (Codex on #146)
    if (!returnTo || locked) { returnTo = null; backDue = false; return; }
    if (App.state.view !== 'map') { backDue = true; return; }
    const to = returnTo; returnTo = null; backDue = false; glide(to, 240);
  }
  /** What is picked, brought into view: a space, an opening's space, or a planting in its space. */
  function revealPick() {
    const sel = App.state.sel, p = sel && sel.type === 'planting' ? App.state.engine.planting(sel.id) : null;
    if (sel && App.state.view === 'map') reveal(p ? p.bedId : sel.type === 'opening' ? sel.bedId : sel.id, p && p.id);
  }
  /** The view held to the bounds as they stand now, moved only as far as they require: after the card's room has gone or the map
   *  has changed size. A view that is still within them is left exactly where it is (Codex on #146). */
  let reboundDue = false;
  function rebound(eased) {
    if (locked) return;
    // a glide on its way is not cut short: the bounds are taken again when it lands, as they stand then (Codex on #146)
    if (gliding) { reboundDue = true; return; }
    const held = bounded(view);
    if (Math.abs(held.x - view.x) < 0.5 && Math.abs(held.y - view.y) < 0.5 && Math.abs(held.z - view.z) < 1e-9) return;
    if (eased) glide(held, 240); else { settle(); Object.assign(view, { x: held.x, y: held.y, z: held.z }); applyView(); }
  }
  /** Asked by the card as it comes or turns to a space (js/card.js): the space is brought clear of it. */
  function revealBed(id, plantingId) {
    ensureBuilt();
    reveal(id, plantingId);
  }
  /** A screen point in a bed's own terms: feet along it and 0..1 across it. */
  function inBed(item, cx, cy) {
    const { geo } = item, rect = $('map').getBoundingClientRect(), a = -geo.rot * Math.PI / 180;
    const wx = (cx - rect.left - view.x) / view.z - geo.x, wy = (cy - rect.top - view.y) / view.z - geo.y;
    const bx = wx * Math.cos(a) - wy * Math.sin(a), by = wx * Math.sin(a) + wy * Math.cos(a);
    return { along: (geo.L / 2 - by) / geo.L * (geo.ft || 1), across: bx / geo.W + 0.5 };
  }
  /** Aim inside a bed only counts when the bed is drawn big enough to aim at. */
  function aimAt(bedId, cx, cy) {
    const item = beds.get(bedId);
    if (!item || !item.geo.ft || item.geo.L * view.z < 110) return {};
    const at = inBed(item, cx, cy);
    return { along: clamp(at.along, 0, item.geo.ft), across: item.geo.W * view.z >= 26 ? clamp(at.across, 0, 1) : undefined };
  }

  /** How far the map gives when pulled `over` past a bound on a map `size` across: nearly all of a small pull, ever less of a long one. */
  const rubber = (over, size) => Math.sign(over) * (1 - 1 / (Math.abs(over) * 0.55 / size + 1)) * size;
  /**
   * A drag let go: the map coasts a short way at the speed it was moving and comes to rest, and anything past a bound is drawn
   * back to it. It counts as a glide: a pick or a resize in the meantime waits for it to land. Reduced motion: at once.
   */
  function coast(trail) {
    settle();
    let sx = 0, sy = 0;
    const a = trail && trail[0], b = trail && trail[trail.length - 1];
    if (a && b && b.t - a.t > 12 && performance.now() - b.t < 60 && !calm()) {
      sx = (b.x - a.x) / (b.t - a.t); sy = (b.y - a.y) / (b.t - a.t);
      const speed = Math.hypot(sx, sy), most = 2.4;
      if (speed < 0.15) sx = sy = 0; else if (speed > most) { sx *= most / speed; sy *= most / speed; }
    }
    const first = bounded(view);
    if (!sx && !sy && Math.abs(first.x - view.x) < 0.5 && Math.abs(first.y - view.y) < 0.5) return;
    if (calm()) { view.x = first.x; view.y = first.y; applyView(); return; }
    let last = 0;
    const step = now => {
      const dt = last ? Math.min(50, now - last) : 16; last = now;
      view.x += sx * dt; view.y += sy * dt;
      const slow = Math.exp(-dt / 230); sx *= slow; sy *= slow;
      const held = bounded(view), ox = view.x - held.x, oy = view.y - held.y, pull = 1 - Math.exp(-dt / 70);
      if (ox) { sx *= Math.exp(-dt / 45); view.x -= ox * pull; }
      if (oy) { sy *= Math.exp(-dt / 45); view.y -= oy * pull; }
      if (Math.hypot(sx, sy) < 0.01 && Math.abs(ox) < 0.6 && Math.abs(oy) < 0.6) { view.x = held.x; view.y = held.y; gliding = 0; } else gliding = requestAnimationFrame(step);
      applyView();
      if (!gliding && reboundDue) { reboundDue = false; rebound(false); }
      if (!gliding && revealDue) { revealDue = false; revealPick(); }
    };
    gliding = requestAnimationFrame(step);
  }

  // ── pointer: pan, pinch, click, pick up, stretch ──
  const pointers = new Map();
  let gesture = null;
  function onDown(e) {
    if (e.button > 1) return;
    if (e.button === 1) e.preventDefault();   // no browser auto-scroll on a middle-button pan
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    $('map').setPointerCapture(e.pointerId);
    const movingBefore = isMoving();
    hideTip(); settle(); revealDue = false;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; gesture = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), z: view.z }; return; }
    if (pointers.size !== 1) return;
    const hit = movingBefore && useCanvas ? (document.elementFromPoint(e.clientX, e.clientY) || e.target) : e.target;
    const start = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, target: hit }, mouse = e.pointerType !== 'touch', free = e.button === 0 && !spaceDown && !locked;
    const grip = free && hit.closest('[data-handle]'), fill = free && mouse && !App.state.armed && hit.closest('#mapBeds [data-planting]');
    const cur = grip && selected();
    if (cur) { gesture = { ...start, kind: 'stretch', edge: grip.dataset.handle, cur, result: null }; $('map').classList.add('stretching'); return; }
    if (fill) {
      const p = App.state.engine.planting(fill.dataset.planting), r = p && App.state.engine.calc(p);
      if (r) {
        const own = beds.get(p.bedId);
        gesture = { ...start, kind: 'hold', plantingId: p.id, cell: own && own.geo.cells ? cellAt(own, e.clientX, e.clientY) : null };
        root.LRFDrag.watch(e, { payload: { plantingId: p.id }, label: App.cropLabel(p), color: App.state.engine.cropColor(r.c) }); return;
      }
    }
    gesture = { ...start, kind: e.button === 1 || spaceDown ? 'pan' : 'tap' };
    if (gesture.kind === 'pan') $('map').classList.add('panning');
  }
  function onMove(e) {
    if (!pointers.has(e.pointerId)) { if (!root.LRFDrag.active()) hover(e); return; }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesture) return;
    if (gesture.kind === 'pinch' && pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (gesture.z * d / gesture.d) / view.z);
    } else if (gesture.kind === 'stretch') {
      // pulled back, an end gives up feet; pushed on against a neighbour, the line between the two moves and the neighbour gives them up
      const { cur } = gesture, res = Rails.slide(App.state.engine, cur.p, gesture.edge, inBed(cur.item, e.clientX, e.clientY).along);
      if (!res) return;
      gesture.result = res;
      paintHandles(res);
      const r = App.state.engine.calc(cur.p), plants = r.rows * Math.floor(res.len * 12 / r.inRow);
      showTip(e, [h('strong', `${num(res.len, 1)} ft`), h('span.tip-spec', `${num(res.a0, 1)}–${num(res.a1, 1)} ft of ${num(r.cap, 1)} · ${num(plants)} plants`), res.other ? h('span.tip-spec', { id: 'tipOther' }, `${App.cropLabel(res.other.p)} keeps ${num(res.other.len, 1)} ft`) : null]);
    } else if (gesture.kind === 'tap' || gesture.kind === 'pan') {
      const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
      if (gesture.kind === 'tap' && Math.hypot(dx, dy) > 4) { gesture.kind = 'pan'; $('map').classList.add('panning'); }
      if (gesture.kind === 'pan') {
        // past the photo's edge the map gives under the hand, less the further it is pulled, and comes back when let go, as a photo does on a phone
        const want = { x: gesture.vx + dx, y: gesture.vy + dy, z: view.z }, held = bounded(want), m = $('map').getBoundingClientRect();
        view.x = held.x + rubber(want.x - held.x, m.width); view.y = held.y + rubber(want.y - held.y, m.height); view.moved = true; returnTo = null;
        const now = performance.now(), trail = gesture.trail || (gesture.trail = []);
        trail.push({ t: now, x: e.clientX, y: e.clientY }); while (trail.length > 2 && now - trail[0].t > 90) trail.shift();
        applyView();
      }
    }
  }
  function onUp(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    const done = gesture; if (!pointers.size) gesture = null;
    $('map').classList.remove('panning', 'stretching');
    if (done && done.kind === 'pan') coast(e.type === 'pointercancel' ? null : done.trail);   // let go or cancelled alike (Codex on #146)
    if (useCanvas && !isMoving()) {
      setMovingState(false);
      if (done && (done.kind === 'pan' || done.kind === 'pinch')) {
        scheduleLabels();
      }
    }
    if (!done || e.type === 'pointercancel') { paintHandles(); return; }
    if (done.kind === 'stretch') {
      hideTip();
      const res = done.result, label = res && !res.same ? stretchSaid(done.cur, res) : '';
      const moved = !!label && (res.ops ? App.commit(label, res.ops) : App.updatePlanting(done.cur.p.id, res.change, label));
      // what it did is said by the step's own label, in the planting's panel or card, with its Undo: the one answer (Codex on #93)
      if (!moved) paintHandles();
      return;
    }
    if (done.kind === 'hold' && root.LRFDrag.active() && !e.altKey) {
      // a crop set down in its own group of containers: other containers, nothing else about it changes
      const spot = targetAt(e.clientX, e.clientY), to = spot && spot.cell != null ? reseat(done, spot.cell) : null;
      if (to && spot.bedId === to.p.bedId) {
        root.LRFDrag.cancel();
        if (to.same) return;
        if (!to.free) { UI.toast(`Those containers are taken while ${App.cropLabel(to.p)} stands: a crop that goes in before it keeps its place.`); return; }
        if (App.updatePlanting(to.p.id, { seat: to.start }, `Move ${App.cropLabel(to.p)} to other containers`)) UI.toast(`${App.cropLabel(to.p)} moved within ${App.bedLabel(to.item.bed)}. Later crops make room for it.`, { label: 'Undo', run: App.undo });
        return;
      }
    }
    if (done.kind === 'hold' ? root.LRFDrag.active() : done.kind !== 'tap') return;
    if (locked) { tell('tap', e); return; }   // a click on open ground while the layout is being edited: the editor's to answer
    const at = done.target.closest ? done.target : done.target.parentNode, label = at.closest('.garden-label');
    if (label) { fitGarden(label.dataset.garden, true); return; }
    const fill = at.closest('#mapBeds [data-planting]'), bedEl = at.closest('[data-bed]');
    const bedId = bedEl ? bedEl.dataset.bed : nearest(e.clientX, e.clientY, 10);
    if (App.state.armed) { if (bedId) App.place(App.state.armed, bedId, App.state.date, { ...aimAt(bedId, e.clientX, e.clientY), putDown: !e.shiftKey }); return; }   // Shift keeps the crop carried for the next bed
    if (bedId && root.LRFCard.bedSeasonOn(beds.get(bedId)?.bed)) {
      root.LRFCard.openBedFromMap(bedId, fill?.dataset.planting);
    } else if (fill) App.select({ type: 'planting', id: fill.dataset.planting });
    else if (bedId) App.select({ type: 'bed', id: bedId });
    else if (App.state.sel) App.select(null);
  }
  // The wheel sets where the zoom is headed, and the view closes a share of what is left on every frame, the first of them at once:
  // no timed motion begun again at each notch (that was tried and taken out: it lagged the hand). More notches move the target.
  // The point of the map under the pointer is held, and kept while the pointer rests, so out and in again lands where it began.
  // A trackpad, a pinch and a free-spinning wheel send many small moves and are followed almost directly. A glide still on its
  // way, from a button or a double click, gives way to it. Reduced motion: at once.
  function onWheel(e) {
    e.preventDefault(); settle(true);
    const rect = $('map').getBoundingClientRect(), px = e.clientX - rect.left, py = e.clientY - rect.top, now = performance.now();
    const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * rect.height : e.deltaY, fine = e.ctrlKey || Math.abs(d) < 50;
    if (!chase.raf || now - chase.t > 400 || Math.hypot(px - chase.px, py - chase.py) > 3) {
      chase.px = px; chase.py = py; chase.wx = (px - view.x) / view.z; chase.wy = (py - view.y) / view.z;
      if (!chase.raf) chase.tz = view.z;
    }
    const floor = zoomFloor();
    chase.tz = clamp(chase.tz * Math.exp(-d * (e.ctrlKey ? 0.01 : Math.log(WHEEL.step) / 100)), floor ? floor * WHEEL.give : 0.05, 60);
    chase.t = now; chase.tau = calm() ? 0 : fine ? Math.min(WHEEL.tau, WHEEL.fine) : WHEEL.tau;
    view.moved = true; returnTo = null; revealDue = false;
    cancelAnimationFrame(chase.raf); chase.raf = 0; chase.last = 0;
    chaseStep(now);
  }
  function chaseStep(now) {
    const dt = chase.last ? Math.min(50, now - chase.last) : 16, floor = zoomFloor(), idle = performance.now() - chase.t > WHEEL.idle;
    chase.last = now;
    // past the floor it gives a little while the wheel turns, and is taken back when the wheel rests
    if ((idle || !chase.tau) && floor && chase.tz < floor) { chase.tz = floor; if (chase.tau) chase.tau = Math.max(chase.tau, 110); }
    // a share of what is left, and never slower than a steady least pace: the last few per cent arrive, they do not creep
    const a = chase.tau > 0 ? 1 - Math.exp(-dt / chase.tau) : 1, lz = Math.log(view.z), lt = Math.log(chase.tz), gap = lt - lz;
    const share = gap * a, least = Math.sign(gap) * Math.min(Math.abs(gap), 0.0006 * dt);
    let z = Math.exp(lz + (Math.abs(share) > Math.abs(least) ? share : least));
    if (Math.abs(lt - Math.log(z)) < 0.0006) z = chase.tz;
    const to = bounded({ x: chase.px - chase.wx * z, y: chase.py - chase.wy * z, z }, WHEEL.give);
    view.x = to.x; view.y = to.y; view.z = to.z;
    const done = z === chase.tz && (idle || !chase.tau) && (!floor || chase.tz >= floor);
    chase.raf = done ? 0 : requestAnimationFrame(chaseStep);
    applyView();
    if (done && reboundDue) { reboundDue = false; rebound(false); }
  }

  // ── hover card ──
  /** What an end dragged along its bed did, from the feet it held to the feet it holds: the step's label and its answer (L3). */
  function stretchSaid(cur, res) {
    const eng = App.state.engine, held = p => { const r = eng.calc(p), f = r && eng.footprint(p, r); return f ? Math.min(f.a1, r.cap) - f.a0 : 0; };
    const cap = eng.calc(cur.p).cap, ft = n => num(n, 1), was = held(cur.p);
    if (res.ops) return `Move the line between ${App.cropLabel(cur.p)} and ${App.cropLabel(res.other.p)}: ${App.cropLabel(cur.p)} ${ft(was)} → ${ft(res.len)} ft, ${App.cropLabel(res.other.p)} ${ft(held(res.other.p))} → ${ft(res.other.len)} ft`;
    return `Resize ${App.cropLabel(cur.p)}: ${ft(was)} → ${ft(res.len)} ft, feet ${ft(res.a0)}–${ft(res.a1)} of ${ft(cap)}`;
  }
  let lastTipKey = '';
  function placeTip(e) {
    const tip = $('tip');
    const host = $('mapView').getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = clamp(e.clientX - host.left + 14, 8, host.width - tw - 8) + 'px';
    tip.style.top = clamp(e.clientY - host.top + 14, 8, host.height - th - 8) + 'px';
  }
  function showTip(e, nodes, key = '') {
    const tip = $('tip');
    UI.add(clear(tip), nodes);   // a part left out is left out, never printed as "null" (L3)
    tip.hidden = false;
    lastTipKey = key;
    placeTip(e);
  }
  /** When a planting comes out and what is next (via LRFWeek.nextHere; benches and containers never say what is next). */
  function comesOutText(eng, p, r) {
    if (!p || !r || !eng.removalOf) return '';
    const rem = eng.removalOf(p, r);
    if (!rem || rem.kind === 'never-in-ground' || !E.validDate(rem.out)) return '';
    const next = root.LRFWeek && root.LRFWeek.nextHere ? root.LRFWeek.nextHere(eng, p, r, { rem }) : '';
    return next ? `Comes out ${day(rem.out)} · ${next}` : `Comes out ${day(rem.out)}`;
  }
  function hover(e) {
    const gEl = !locked && e.target.closest && e.target.closest('.garden-label');
    const nextGarden = gEl ? gEl.dataset.garden || null : null;
    if (nextGarden !== hoveredGardenId) {
      hoveredGardenId = nextGarden;
      drawCanvas();
    }
    const el = !locked && e.target.closest && e.target.closest('[data-bed]');
    if (!el) {
      hideTip(!!nextGarden);
      return;
    }
    const nextHover = el.dataset.bed || null;
    if (nextHover !== hoveredBedId) {
      hoveredBedId = nextHover;
      drawCanvas();
      scheduleLabels();
    }
    const item = beds.get(el.dataset.bed), eng = App.state.engine;
    if (!item || !item.status) return;
    const { bed, status } = item, date = App.state.date, unit = eng.capUnit(bed), over = e.target.closest('[data-planting]');
    const onCrop = seasonOn() ? e.target.closest('[data-crop]') : null;
    const tipKey = `${bed.id}|${over ? over.dataset.planting : ''}|${onCrop ? onCrop.dataset.crop : ''}|${seasonOn() ? 'S' : +date}|${root.LRFMapLens ? root.LRFMapLens.choice() : ''}|${e.pointerType}`;
    if (tipKey === lastTipKey && !$('tip').hidden) { placeTip(e); return; }
    const nodes = [h('strong', App.bedLabel(bed)), h('span.tip-spec', eng.isSoilBed(bed) ? `${num(bed.w, 1)} × ${num(bed.l, 1)} ft` : `${num(status.cap)} ${unit}`), root.LRFMapLens ? root.LRFMapLens.tip(bed) : null];
    if (seasonOn()) {
      // everything this space grows this year, in the order it goes in
      const runs = item.season || [], on = onCrop;
      for (const run of runs.slice(0, 8)) {
        const n = run.list.length, kinds = [...run.varieties], first = run.list[0];
        const outs = [...new Set(run.list.map(p => comesOutText(eng, p, eng.calc(p))).filter(Boolean))];
        const outLine = outs.length === 1 ? outs[0] : '';
        nodes.push(h('div.tip-crop' + (on && on.dataset.crop === run.c.id ? '.on' : ''), root.LRFThumbs.el({ varietyId: kinds.length === 1 ? first.varietyId : null, cropId: run.c.id, color: eng.cropColor(run.c), label: run.c.name, size: 30, cls: 'key' }),
          h('span', `${run.c.name}${kinds.length === 1 ? ' · ' + kinds[0] : kinds.length > 1 ? ` · ${kinds.length} varieties` : ''}`),
          h('small', `${n > 1 ? `${n} plantings · ` : ''}in ${day(run.from)} · harvest ${span(run.first, run.last)}`),
          outLine ? h('small.tip-out', { dataset: { hook: 'map-tip-out' } }, outLine) : null));
      }
      if (runs.length > 8) nodes.push(h('div.tip-free', `and ${runs.length - 8} more`));
      if (!runs.length) nodes.push(h('div.tip-free', 'Nothing planned here this season'));
      showTip(e, nodes, tipKey);
      return;
    }
    const listed = status.crops.length > 6 && over ? status.crops.filter(r => r.planting.id === over.dataset.planting) : status.crops.slice(0, 6);
    for (const r of listed) {
      const f = eng.footprint(r.planting, r), where = f && r.partial ? ` · ${num(f.a0, 1)}–${num(Math.min(f.a1, r.cap), 1)} ft${f.rows && f.rows.count < f.rows.total ? `, ${f.rows.count} of ${f.rows.total} rows` : ''}` : r.partial ? ` · ${num(r.len, 1)} ${unit}` : '';
      const outLine = comesOutText(eng, r.planting, r);
      nodes.push(h('div.tip-crop' + (over && over.dataset.planting === r.planting.id ? '.on' : ''), root.LRFThumbs.el({ varietyId: r.planting.varietyId, cropId: r.planting.cropId, color: eng.cropColor(r.c), label: r.c.vname || r.c.name, size: 30, cls: 'key' }),
        h('span', `${r.c.vname ? r.c.vname + ' · ' : ''}${r.c.name}`),
        h('small', `in ${day(r.field)} · harvest ${span(r.first, r.last)}${where}`),
        outLine ? h('small.tip-out', { dataset: { hook: 'map-tip-out' } }, outLine) : null));
    }
    if (status.crops.length > listed.length) nodes.push(h('div.tip-free', `${status.crops.length} plantings here`));
    if (!status.crops.length) {
      const shared = eng.isRack(bed) || eng.isCt(bed);
      const next = shared ? null : eng.nextPlanting(bed.id, date);
      nodes.push(h('div.tip-free', status.resting ? 'Turning over' : 'Free', shared ? '' : next ? ` · next ${next.c.name} ${day(next.field)}` : ' for the rest of the plan'));
    } else if (over && e.pointerType !== 'touch') nodes.push(h('div.tip-hint', 'Drag to move · Alt-drag to copy'));
    showTip(e, nodes, tipKey);
  }
  const hideTip = keepGarden => {
    $('tip').hidden = true;
    lastTipKey = '';
    let changed = false;
    if (hoveredBedId) {
      hoveredBedId = null;
      changed = true;
      scheduleLabels();
    }
    if (keepGarden !== true && hoveredGardenId) {
      hoveredGardenId = null;
      changed = true;
    }
    if (changed) {
      drawCanvas();
    }
  };

  // ── drop targets (used by the drag controller) ──
  /** The bed under a screen point, or the closest one within `reach` pixels: beds are thin targets. */
  function nearest(cx, cy, reach = 16) {
    const [wx, wy] = toWorld(cx, cy), reachW = reach / view.z;
    let best = null, bestD = reachW;
    for (const [id, { geo }] of beds) {
      const rx = wx - geo.x, ry = wy - geo.y;
      let d;
      if (geo.shape === 'circle') {
        d = Math.max(0, Math.hypot(rx, ry) - geo.W / 2);
      } else {
        const a = -geo.rot * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
        const lx = rx * c - ry * sn, ly = rx * sn + ry * c;
        const dx = Math.max(Math.abs(lx) - geo.W / 2, 0), dy = Math.max(Math.abs(ly) - geo.L / 2, 0);
        d = Math.hypot(dx, dy);
      }
      if (d < bestD) { bestD = d; best = id; }
    }
    return best;
  }
  function targetAt(cx, cy) {
    const rect = $('map').getBoundingClientRect();
    if (cx < rect.left || cx > rect.right || cy < rect.top || cy > rect.bottom) return null;
    const el = document.elementFromPoint(cx, cy);
    // A drag can start on a row in the floating card. Ground under the card is not a visible drop target.
    if (el?.closest('.lrf-card')) return null;
    const bedEl = el?.closest('#map [data-bed]');
    const bedId = bedEl ? bedEl.dataset.bed : nearest(cx, cy);
    if (!bedId) return null;
    const item = beds.get(bedId);
    return item && item.geo.cells ? { bedId, cell: cellAt(item, cx, cy) } : { bedId, ...aimAt(bedId, cx, cy) };
  }
  /** While something is in the air: mark what each space would do, and draw where the drop would land. */
  function showDrop(states, target) {
    const targetId = target && target.bedId;
    for (const [id, item] of beds) {
      const st = states ? states.get(id) : null;
      item.drop = st ? `drop-${st}${id === targetId ? ' drop-target' : ''}` : '';
      item.dropOk = st === 'ok';
      item.dropPartial = st === 'partial';
      item.dropSwap = st === 'swap';
      item.dropSplit = st === 'split';
      item.dropBlocked = st === 'blocked';
      item.dropTarget = !!st && id === targetId;
      const base = item.g.getAttribute('class').split(' ').filter(c => !c.startsWith('drop-'));
      item.g.setAttribute('class', base.concat(item.drop ? item.drop.split(' ') : []).join(' '));
    }
    $('map').classList.toggle('dropping', !!states);
    drawCanvas();
    const over = $('mapOver');
    for (const el of over.querySelectorAll('.drop-layer')) el.remove();
    const item = target && beds.get(targetId), res = target && target.preview;
    const to = item && item.geo.cells && gesture && gesture.kind === 'hold' && target.cell != null ? reseat(gesture, target.cell) : null;
    if (to && to.p.bedId === targetId) {
      // within its own group: the containers it would take, drawn one by one
      const c = item.geo.cells, layer = s('g.drop-layer', { transform: bedTransform(item.geo) });
      for (let i = to.start; i < to.start + to.n; i++) layer.append(s('rect.drop-ghost.cell', { x: -item.geo.W / 2 + c.grid.pos(i)[0], y: -item.geo.L / 2 + c.grid.pos(i)[1], width: c.w, height: c.l, rx: c.w * 0.08, 'data-state': to.free ? 'ok' : 'blocked' }));
      over.append(layer);
      return;
    }
    if (!item || !res || res.state === 'blocked') return;
    const geo = item.geo, layer = s('g.drop-layer', { transform: bedTransform(geo) });
    if (geo.ft && res.rect) { const b = boxOf(geo, res.rect); layer.append(s('rect.drop-ghost', { x: b.x, y: b.y, width: b.w, height: b.h, 'data-state': res.state })); }
    else layer.append(geo.shape === 'circle' ? s('circle.drop-ghost', { r: geo.W / 2, 'data-state': res.state }) : s('rect.drop-ghost', { x: -geo.W / 2, y: -geo.L / 2, width: geo.W, height: geo.L, 'data-state': res.state }));
    over.append(layer);
  }

  // ── a bed being mixed: varieties dropped into it one after another split it again without asking (app.js, shareDrop) ──
  let mixPill = null;
  function drawMixing() {
    const m = App.mixing && App.mixing(), eng = App.state.engine, bed = m && eng.bedOf(m.bedId), on = !!bed && App.state.view === 'map' && !document.body.dataset.layout;
    for (const item of bedList) {
      item.mixing = false;
    }
    if (!mixPill) {
      if (!on) {
        return;
      }
      mixPill = h('div.le-pill.mix-pill', { id: 'mixPill' });
      $('mapView').append(mixPill);
    }
    mixPill.hidden = !on;
    for (const el of document.querySelectorAll('#mapBeds .bed[data-mixing]')) el.removeAttribute('data-mixing');   // an attribute, not a class: the map writes a bed's classes afresh each time it is painted
    if (!on) {
      drawCanvas();
      return;
    }
    const item = beds.get(bed.id);
    if (item) {
      item.g.setAttribute('data-mixing', '');
      item.mixing = true;
    }
    drawCanvas();
    const here = eng.cropsAt(bed.id, App.state.date), n = here.length, same = n > 1 && here.every(r => Math.abs(r.physicalLength - here[0].physicalLength) < 0.01);
    UI.clear(mixPill).append(h('b', 'Mixing'), h('span', { id: 'mixPillText' }, `${App.bedLabel(bed)} · ${num(n)} planting${n === 1 ? '' : 's'}${m.by === 'rows' ? ' · sharing the rows' : same ? ` · ${num(here[0].physicalLength, 1)} ft each` : ''} · drop the next one in`),
      h('button.btn.primary', { type: 'button', id: 'mixDone', title: 'Stop mixing this bed: the next drop on it asks again (Escape)', onclick: () => App.endMixing() }, 'Done'));
  }
  function init() {
    const svg = $('map');
    if (Draw) {
      canvasEl = document.createElement('canvas');
      canvasEl.id = 'mapCanvas';
      canvasEl.className = 'map-canvas';
      canvasEl.setAttribute('aria-hidden', 'true');
      const sheet = $('mapSheet');
      if (sheet) {
        sheet.before(canvasEl);
      } else {
        svg.before(canvasEl);
      }
      useCanvas = !!(canvasEl.getContext && canvasEl.getContext('2d'));
      svg.classList.toggle('canvas-on', useCanvas);
    }
    svg.addEventListener('pointerdown', onDown);
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', onUp);
    svg.addEventListener('pointerleave', hideTip);
    svg.addEventListener('wheel', onWheel, { passive: false });
    svg.addEventListener('dblclick', e => { if (!e.target.closest('.garden-label')) { view.moved = true; returnTo = null; glide(zoomed(e.clientX, e.clientY, 1.8), 220); } });
    svg.addEventListener('auxclick', e => e.preventDefault());
    // text selected on the page (a double-click's word, a label swept over) is never dragged off the map: the browser would take the
    // pointer from the pan, which then stops part way (found by the check at 3440, Dec 3)
    svg.addEventListener('dragstart', e => e.preventDefault());
    const typing = e => /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test((e.target && e.target.tagName) || '');
    root.addEventListener('keydown', e => { if (e.code === 'Space' && !typing(e) && App.state.view === 'map') { spaceDown = true; svg.classList.add('pan-ready'); e.preventDefault(); } });
    root.addEventListener('keyup', e => { if (e.code === 'Space') { spaceDown = false; svg.classList.remove('pan-ready'); } });
    const center = () => { const r = svg.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    $('mapZoomIn').addEventListener('click', () => { view.moved = true; returnTo = null; glide(zoomed(...center(), 1.5), 200); });
    $('mapZoomOut').addEventListener('click', () => { view.moved = true; returnTo = null; glide(zoomed(...center(), 1 / 1.5), 200); });
    $('mapFit').addEventListener('click', () => fitFarm(true));
    // the photo shown or hidden changes what the map can show: the view is held to it again at once (Codex on #146)
    $('mapPhotoToggle').addEventListener('click', e => { layers.photo = !layers.photo; e.currentTarget.setAttribute('aria-pressed', layers.photo); build(); rebound(false); });
    // "Dim photo" is how this computer likes to see the map, not part of the plan: it is kept in the browser and nowhere else
    try { layers.dim = root.localStorage.getItem(DIM_KEY) === '1'; } catch (_) { /* a browser that keeps nothing still works */ }
    $('mapDimToggle').checked = layers.dim;
    $('mapDimToggle').addEventListener('change', e => { layers.dim = e.currentTarget.checked; try { root.localStorage.setItem(DIM_KEY, layers.dim ? '1' : '0'); } catch (_) { /* as above */ } build(); });
    labelsMenu();
    keyWalk();
    // What can be done on the map is behind "?" at the end of its tools, as a card of two columns (DESIGN.md, rule 1: the
    // explanation is behind "?"). It stood as a list in the side panel. The tools that carry words of their own are listed under it.
    const tools = document.querySelector('.map-tools');
    tools.append(UI.help(null, () => tools, () => [
      ['Plant', 'Drag a crop from the library onto a bed. It takes the date under the map.'],
      ['Plan a succession', ['Use “succession” beside a crop in the library. ', h('button.btn.quiet.small', { type: 'button', id: 'ovSuccession', dataset: { hook: 'map-help-succession' }, onclick: () => App.openAhead({ mode: 'succession' }) }, 'Plan a succession…')]],
      ['Move', 'Drag a planting to another bed. Its date stays.'],
      ['Copy', 'Hold Alt while dragging.'],
      ['Trade', 'Drop a planting on a bed that is taken. The two swap when both fit.'],
      ['Share a bed', 'Drop a crop from the library on a bed that is taken, then split it or replace what is there. Push a planting’s end into its neighbour to move the line.'],
      ['Zoom and pan', 'Wheel · drag · Space and drag · click a garden’s name.'],
      ['Colours', 'Pale: growing · Full: being picked · Hatched: turnover. Click a group in the bar under the map to show only that group.'],
      ['Labels ▾', 'Off, Names, or Names and call-outs. Call-outs naming crop and variety appear once you zoom in to work on a few beds. Kept in this browser.'],
      ['Whole season ▾', 'Chooses what the map shows: the Whole season (the default), On this date, Projected revenue or In use. Moving the date shows that day. Kept in this browser.'],
      ...(root.LRFCard ? [['Floating card', root.LRFCard.tick()]] : [])
    ], { id: 'mapHelp', label: 'What can be done on the map', cols: true }));
    // A window that changes size (dragged to the other monitor, made full screen) is fitted again, unless the grower has moved the view since.
    // Untouched by hand, the map frames the farm again when its size changes. A card open on the map is work in hand: while it stands
    // the map holds its zoom and place as after a move by hand, only held to the farm's bounds, and the card moves a space it would
    // cover (revealBed). Fit farm frames it again.
    new ResizeObserver(() => {
      cachedMapRect = null;
      if (root.LRFCard && (root.LRFCard.docked() || cardOnMap())) view.moved = true;
      if (App.state.ready && App.state.view === 'map' && (!view.fitted || !view.moved)) fit();
      else if (App.state.ready && App.state.view === 'map') rebound(false);   // moved by hand: kept, only held to the farm (Codex on #146)
      if (App.state.ready && cardOnMap()) revealPick();   // a window made larger or smaller keeps what is picked clear of the card
      if (App.state.ready) fitLegend();
      if (App.state.ready && App.state.view === 'map') {
        drawCanvas();
      }
    }).observe(svg);
    root.addEventListener('resize', () => {
      cachedMapRect = null;
      if (App.state.ready && App.state.view === 'map') {
        drawCanvas();
      }
    });
    $('legendMore').addEventListener('click', () => { legendOpen = !legendOpen; fitLegend(); scheduleLabels(); });
    const repaintIfShown = () => {
      if (App.state.view !== 'map') {
        paintStale = true;
        return;
      }
      if (mapStale) {
        ensureBuilt();
        return;
      }
      paint();
    };
    App.on('plan', () => { $('mapSample').hidden = !App.isSample(); });
    App.on('plan', () => {
      if (App.state.view !== 'map') {
        mapStale = true;
        return;
      }
      build();
    });
    App.on('view', () => {
      if (App.state.view !== 'map') return;
      cachedMapRect = null;
      if (mapStale) {
        ensureBuilt();
      } else if (paintStale || ghostsStale) {
        paintStale = false;
        ghostsStale = false;
        if (!seasonOn()) paint();
        else paintSelection();
      } else if (selStale) {
        paintSelection();
        scheduleLabels();
      } else {
        drawCanvas();
      }
      if (legendStale) fitLegend();
    });
    App.on('armed', () => {
      if (App.state.view === 'map') {
        drawCanvas();
      }
    });
    // after the map is built again, not before: building draws every bed afresh, and the bed being mixed must keep its outline
    App.on('plan', drawMixing); App.on('mixing', drawMixing); App.on('date', drawMixing); App.on('view', drawMixing);
    // drawn at once, not on the next frame: what reads the map straight after a change of day (the checks, revealBed) sees that day
    // the whole season does not depend on the day: a date moved shows that day, for this visit (the choice kept is not changed)
    App.on('date', detail => {
      if (seasonOn() && detail && detail.moved && root.LRFMapLens) root.LRFMapLens.toDate();   // from any page: "Show on the map" sets the day, then opens the map
      else if (!seasonOn()) {
        lastTipKey = '';
        if (App.state.view !== 'map') {
          paintStale = true;
          return;
        }
        paint();
      }
    });
    // what the series tool would plant is marked while it is open; drawn when the map is next looked at, if it is not on the page now
    App.on('ghost', () => { if (App.state.view !== 'map') { ghostsStale = true; return; } if (!seasonOn()) paint(); });
    App.on('sel', () => {
      if (App.state.sel) backDue = false;
      else requestAnimationFrame(goBack);
      if (App.state.view !== 'map') {
        selStale = true;
        return;
      }
      paintSelection();
      scheduleLabels();
      if (App.state.sel) revealPick();
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        measureCache.clear();
        measureBodyFont = '';
        lastPillZ = 0;
        lastLabelState = '';
        lastNoteKey = '';
        if (Draw) {
          Draw.resetTheme();
        }
        if (App.state.view === 'map') {
          scheduleLabels();
          drawCanvas();
        }
      });
    }
    App.on('view', () => { if (App.state.view === 'map' && backDue && !App.state.sel) requestAnimationFrame(goBack); });
    App.on('view', () => { if (App.state.view === 'map' && !view.fitted) requestAnimationFrame(() => fit()); });
    if (root.LRFMapLens) root.LRFMapLens.init();   // the key's heading as a menu, and Year beside the map's date (js/maplens.js)
    root.LRFMap.repaint = repaintIfShown;
  }

  // ── what the layout editor borrows ──
  /** A space as plain geometry: centre, turn and drawn size in map pixels (see mapgeo.js). */
  const shapeOf = id => { const item = beds.get(id); return item ? { id, x: item.geo.x, y: item.geo.y, rot: item.geo.rot, W: item.geo.W, L: item.geo.L, round: item.geo.shape === 'circle', placed: item.geo.placed } : null; };
  const toWorld = (cx, cy) => { const rect = $('map').getBoundingClientRect(); return [(cx - rect.left - view.x) / view.z, (cy - rect.top - view.y) / view.z]; };
  /** A map point on the page, measured from the map's own top left corner. */
  const toScreen = (x, y) => [x * view.z + view.x, y * view.z + view.y];
  function syncEditTransform(el) {
    const id = el && el.dataset ? el.dataset.bed : '';
    const item = id ? beds.get(id) : null;
    if (!item) {
      return false;
    }
    const tr = el.getAttribute('transform') || '';
    const m = tr.match(/translate\(\s*([-\d.eE+]+)[\s,]+([-\d.eE+]+)\s*\)(?:\s*rotate\(\s*([-\d.eE+]+)\s*\))?/);
    if (!m) {
      return false;
    }
    const x = +m[1];
    const y = +m[2];
    const rot = m[3] !== undefined ? +m[3] : 0;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(rot)) {
      return false;
    }
    item.liveGeo = { ...item.geo, x, y, rot };
    return true;
  }
  function lock(on) {
    locked = !!on;
    hideTip();
    $('map').classList.toggle('locked', locked);
    if (useCanvas) {
      if (locked && !editObserver && typeof MutationObserver !== 'undefined') {
        editObserver = new MutationObserver(list => {
          let moved = false;
          for (const rec of list) {
            if (syncEditTransform(rec.target)) {
              moved = true;
            }
          }
          if (moved) {
            drawCanvas();
          }
        });
        editObserver.observe($('mapBeds'), { attributes: true, attributeFilter: ['transform'], subtree: true });
      } else if (!locked) {
        if (editObserver) {
          editObserver.disconnect();
          editObserver = null;
        }
        for (const item of bedList) {
          item.liveGeo = null;
        }
      }
    }
    if (!locked) {
      rebound(true);
    }
    scheduleLabels();
    drawCanvas();
  }   // Done in Edit layout: held to the farm again (the reviewer of #146)

  root.LRFMap = { init, targetAt, showDrop, fit, fitFarm, fitGarden, revealBed, repaint: () => paint(), chosen, wholeSeason: on => { if (on !== undefined) setWholeSeason(on); return seasonOn(); }, seasonOf,
    lock, watch: fn => { watchers.push(fn); }, shapeOf, spaces: () => [...beds.keys()], element: id => (beds.get(id) || {}).g || null, toWorld, toScreen, nearest, fitSpaces,
    zoom: () => view.z, view: () => ({ x: view.x, y: view.y, z: view.z }), isFitted: () => view.fitted, allInView, feetPerPx: () => feetPerPx, seatsOf: bedId => { const item = beds.get(bedId); return item && item.geo.cells ? seatsOf(item.bed, item.geo.cells.count) : new Map(); },
    cellsOf: bedId => { const item = beds.get(bedId); return item ? item.geo.cells : null; }, groundOf, outlineOf };
})(window);
