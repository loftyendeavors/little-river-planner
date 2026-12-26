/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — editing the layout of the farm.
 *
 * "Edit layout" on the map turns the map from a plan into a drawing of the ground. Nothing here plans a crop: plantings
 * stay with their beds and are shown faintly, and every change is one step that Undo takes back.
 *
 *   click a bed to pick it · Shift-click picks more · Shift-drag picks a box · a garden's name picks all of it
 *   drag what is picked to move it · Alt-drag leaves it and moves a copy · arrow keys nudge half a foot
 *   one bed picked: drag an end or a side to change its real length or width · the round handle turns
 *   a whole garden picked: its box has eight grips that set the garden's own ground in real feet (Shift on a corner fits the
 *   drawing to the photo instead); its spaces, paths and plant counts stay as they are
 *   New garden: drag a block on the map and beds fill it · Measure: a distance on the photo, and the photo's scale
 *
 * Guard rails, not flags: a change that would lay one space on top of another does not happen (an overlap that came
 * with the plan may stay), a space that holds plantings cannot be removed, and a bed cannot be made shorter than what
 * is planted in it (that one is the planner's own rule, in rails.js).
 *
 * Everything is worked out in the beds' own lines, not the photo's: see mapgeo.js. This file is the page side of it:
 * what is picked, the handles, the guide lines, the panel and the list of gardens.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, Lib = root.LRFLibrary, M = root.LRFMap, Geo = root.LRFMapGeo, BL = root.LRFBedLines;
  const { h, s, clear, num, toast } = UI;
  const $ = UI.$;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const round2 = n => Math.round(n * 100) / 100;
  /** What the drawing lies on, for the words: the farm photo, or just the map when there is no photo. */
  const ph = () => (App.state.mapImageUrl ? 'photo' : 'map');

  // on: the mode. picked: ids of the spaces picked, the first being the one the others are lined up to.
  // tool: null | 'block' | 'tape'. drag: the gesture in hand. draft: a garden drawn and not yet made. tape: a measured line.
  // propose: a length offered and not yet set ({ l, why, ids }), when the layout is opened from a fix that wants beds another length
  const S = { on: false, picked: [], tool: null, drag: null, draft: null, tape: null, nudge: null, propose: null, returnBed: null, returnPlanting: null, returnView: null, shortening: null, addedGarden: false };
  let layer = null, ghosts = null, read = null, pill = null, side = null, panel = null, button = null;

  // ── the plan, read as ground ──
  const plan = () => App.state.plan, eng = () => App.state.engine;
  const bedOf = id => eng().bedOf(id);
  const gardenOf = bed => eng().gardenOf(bed) || {};
  const kindOf = bed => eng().spaceKind(bed);
  const scaleOf = garden => { const k = garden && garden.mapScale; return typeof k === 'number' && Number.isFinite(k) && k >= 0.05 && k <= 20 ? k : 1; };
  /** Map pixels to a real foot, for a space: the photo's scale, and the garden's own where its drawing was matched to the photo. */
  const pxPerFt = bed => scaleOf(gardenOf(bed)) / M.feetPerPx();
  const shapes = ids => ids.map(id => M.shapeOf(id)).filter(Boolean);
  const drawn = () => shapes(M.spaces());
  const WORD = { bed: 'Bed', tower: 'Tower', containers: 'Group', bench: 'Bench' };
  const nameOf = bed => /^\d+$/.test(String(bed.bed).trim()) ? `${WORD[kindOf(bed)]} ${bed.bed}` : String(bed.bed);
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const inGarden = gardenId => M.spaces().map(bedOf).filter(b => b && b.gardenId === gardenId);
  const allInGarden = gardenId => plan().beds.filter(b => b && b.gardenId === gardenId && b.active !== false && !eng().isPool(b));
  const hiddenInGarden = gardenId => allInGarden(gardenId).filter(b => !M.shapeOf(b.id));
  function shapeOfAny(id) {
    const m = M.shapeOf(id);
    if (m) return m;
    const b = bedOf(id);
    if (!b || !b.px || !Number.isFinite(+b.px.x) || !Number.isFinite(+b.px.y)) return null;
    const k = pxPerFt(b);
    const rot = +b.px.rot || 0;
    if (kindOf(b) === 'tower') {
      const w = Math.max(1, 3 * k);
      const round = (plan().map || {}).towerShape !== 'square';
      return { id: b.id, x: +b.px.x, y: +b.px.y, rot, W: w, L: w, placed: true, round };
    }
    if (kindOf(b) === 'containers') {
      const layout = b.potLayout || {};
      const [cw, cl] = eng().ctDims(eng().ctOf(b));
      const count = Math.max(1, Math.floor(+b.count || 1));
      const gap = typeof layout.gapFt === 'number' && layout.gapFt >= 0 && layout.gapFt <= 100 ? layout.gapFt : 0;
      const columns = Number.isInteger(layout.columns) && layout.columns > 0 ? layout.columns : 0;
      const grid = Geo.crateGrid({ count, columns, across: layout.across, cw, cl, gap, aisle: Geo.aisleOf(layout) });
      return { id: b.id, x: +b.px.x, y: +b.px.y, rot, W: Math.max(1, grid.W * k), L: Math.max(1, grid.L * k), placed: true, round: false };
    }
    return { id: b.id, x: +b.px.x, y: +b.px.y, rot, W: Math.max(1, (+b.w || 1) * k), L: Math.max(1, (+b.l || 1) * k), placed: true, round: false };
  }
  const shapesAny = ids => ids.map(shapeOfAny).filter(Boolean);
  function allPlacedShapes() {
    const out = [...drawn()];
    const seen = new Set(out.map(x => x.id));
    for (const b of plan().beds) {
      if (!b || b.active === false || eng().isPool(b) || seen.has(b.id)) continue;
      const x = shapeOfAny(b.id);
      if (x) out.push(x);
    }
    return out;
  }
  function withCarried(ids, before, after) {
    const garden = wholeGarden(ids);
    const ref = ids.find(i => before.get(i) && after.get(i));
    if (!garden || !ref) return after;
    const out = new Map(after);
    for (const b of hiddenInGarden(garden.id)) {
      const x = shapeOfAny(b.id);
      if (x) out.set(b.id, follow(x, before.get(ref), after.get(ref)));
    }
    return out;
  }
  /** The garden, when what is picked is exactly all of one garden's spaces. */
  function wholeGarden(ids = S.picked) {
    const beds = ids.map(bedOf).filter(Boolean);
    if (!beds.length || beds.some(b => b.gardenId !== beds[0].gardenId)) return null;
    return inGarden(beds[0].gardenId).length === beds.length ? gardenOf(beds[0]) : null;
  }
  function describe(ids) {
    const beds = ids.map(bedOf).filter(Boolean), g = wholeGarden(ids);
    if (g && beds.length > 1) return g.name;
    if (beds.length === 1) return `${gardenOf(beds[0]).name || 'Garden'} · ${nameOf(beds[0])}`;
    return plural(beds.length, 'space');
  }
  // ── a garden's own ground: garden.ground = { x, y, rot, w, l }, its middle and turn in map pixels as a bed's px, its size in real feet ──
  const groundK = garden => scaleOf(garden) / M.feetPerPx();
  /** The box a whole garden is stretched by: its ground where it has one (own: true), else the box round its spaces in their own frame. */
  function groundBox(garden) {
    const set = M.groundOf(garden);
    if (set) return { ...set, own: true };
    const own = shapes(inGarden(garden.id).map(b => b.id)), frame = Geo.frameOf(own), b = Geo.boxAll(own, frame), [x, y] = Geo.outOf(frame, b.u, b.v);
    return { x, y, rot: frame, W: b.u1 - b.u0, L: b.v1 - b.v0, own: false };
  }
  /** A box carried along with a space that moved or turned from `b` to `a`. */
  const follow = (box, b, a) => { const by = (a.rot ?? b.rot) - b.rot, [rx, ry] = Geo.outOf(by, box.x - b.x, box.y - b.y); return { ...box, x: a.x + rx, y: a.y + ry, rot: Geo.turn((box.rot || 0) + by) }; };
  /**
   * What keeps a ground from being set: { small } when it would not hold all of its garden's own spaces, { on } the first space
   * of another garden it would newly cover, or null. ownIds: the garden's spaces; small: false where only covering is asked.
   */
  function groundBad(shape, before, ownIds, small = true) {
    const slack = 0.15 / M.feetPerPx();
    const own = new Set(ownIds);
    if (small && !Geo.holds(shape, shapesAny(ownIds), slack)) return { small: true };
    const hit = Geo.newOverlaps(shape, before, allPlacedShapes().filter(x => !own.has(x.id)), slack);
    return hit.length ? { on: hit[0].id } : null;
  }
  const groundText = (garden, bad) => {
    if (bad.small) return `The ground has to hold all of ${garden.name}’s spaces`;
    const b = bedOf(bad.on);
    if (!b) return 'The ground would cover another space';
    const g = gardenOf(b);
    if (M.shapeOf(b.id)) return `The ground would cover ${g.name} · ${nameOf(b)}`;
    return App.shows().garden(g) ? `The ground would cover another space in ${g.name}` : 'The ground would cover another space';
  };
  const groundRecord = (shape, k) => ({ x: round2(shape.x), y: round2(shape.y), rot: round2(Geo.turn(shape.rot || 0)), w: round2(shape.W / k), l: round2(shape.L / k) });
  /** A whole garden's ground carried along when all its spaces move or turn together (before, after: id -> shape): its garden step, or null. */
  function carried(ids, before, after) {
    const garden = wholeGarden(ids);
    const g = garden && M.groundOf(garden);
    const id = ids.find(i => before.get(i) && after.get(i));
    if (!g || !id) return null;
    const shape = follow(g, before.get(id), after.get(id));
    const ownIds = allInGarden(garden.id).map(b => b.id);
    return { garden, before: g, shape, ownIds, op: { kind: 'garden', before: garden, after: { ...garden, ground: { ...garden.ground, x: round2(shape.x), y: round2(shape.y), rot: round2(shape.rot) } } } };
  }
  /** Set a garden's ground to a shape in map pixels, or clear it (null): one step, or refused with nothing changed. */
  function setGround(garden, shape, label, tell = toast) {
    const next = { ...garden };
    if (shape) {
      const bad = groundBad(shape, groundBox(garden), allInGarden(garden.id).map(b => b.id));
      if (bad) { tell(`${groundText(garden, bad)}: nothing was changed.`); refresh(); return false; }
      next.ground = groundRecord(shape, groundK(garden));
      const o = garden.ground && garden.ground.outline;   // a traced outline is stretched with its box (#213)
      if (Array.isArray(o) && +garden.ground.w > 0 && +garden.ground.l > 0) next.ground = Geo.outlineAbout(next.ground, o.map(([u, v]) => [round2(u * next.ground.w / garden.ground.w), round2(v * next.ground.l / garden.ground.l)]), groundK(garden));   // its w and l read from the dots kept
      const on = next.ground.outline && M.outlineOf(next);   // the stretched outline has to hold the spaces too, not its box alone
      const crossed = next.ground.outline && Geo.outlineFault(next.ground.outline);   // a stretch so thin that two dots meet would store an outline its own check refuses
      if (crossed) { tell(`Stretched that way, ${garden.name}’s outline would cross itself (${crossed.toLowerCase()}): nothing was changed.`); refresh(); return false; }
      if (on && !holdsAll(garden, on)) { tell(`Stretched that way, ${garden.name}’s outline would leave some of its spaces outside it: nothing was changed.`); refresh(); return false; }
    } else delete next.ground;
    if (JSON.stringify(next) === JSON.stringify(garden) || !change(label, new Map(), [{ kind: 'garden', before: garden, after: next }])) { refresh(); return false; }
    return true;
  }
  /** A width or length typed for a garden's ground: about its middle. */
  function typeGround(garden, field, value) {
    if (!(value >= 0.5 && value <= 5000)) { App.refuse('A garden’s ground is between half a foot and 5,000 ft.'); refresh(); return; }
    const box = groundBox(garden), shape = { ...box, [field === 'w' ? 'W' : 'L']: value * groundK(garden) };
    setGround(garden, shape, `Set ${garden.name}’s ground ${field === 'w' ? 'width' : 'length'} to ${num(value, 2)} ft`, App.refuse);
  }
  /** How many of a group's containers the garden's ground holds, in a grid square to it, at the group's gap. */
  function potsOf(garden, bed) {
    const g = garden.ground;
    if (!M.groundOf(garden)) return null;
    const [cw, cl] = eng().ctDims(eng().ctOf(bed)), cfg = bed.potLayout || {}, gap = typeof cfg.gapFt === 'number' && cfg.gapFt >= 0 && cfg.gapFt <= 100 ? cfg.gapFt : 0;
    const o = M.outlineOf(garden) && g.outline;
    const across = Number.isInteger(cfg.across) && cfg.across > 0 ? cfg.across : 0, aisle = Geo.aisleOf(cfg);
    if (across && !o) return { ...Geo.netRowsFit(+g.w, +g.l, cw, cl, gap, across, aisle), cw, cl, gap, across, aisle, traced: false };
    // a traced ground is counted as a plain grid; a group in netted rows is drawn wider than that, and the outline's own check
    // (groundGrid) then refuses what would reach past it
    return { ...(o ? Geo.potsFitIn(o, cw, cl, gap) : Geo.potsFit(+g.w, +g.l, cw, cl, gap)), cw, cl, gap, across, aisle, traced: !!o };
  }
  /** Set a group to as many containers as its garden's ground holds, centred in the ground at its turn: one step, asked for, never by itself. */
  /** The one grid, centred in the ground, a group set to the count its ground holds is drawn as; and whether a traced outline holds it wholly. */
  function groundGrid(garden, bed, fit) {
    const g = M.groundOf(garden), k = pxPerFt(bed), rows = fit.traced ? Math.ceil(fit.count / fit.columns) : fit.rows;
    if (!g) return { shape: null, rows, fits: true };
    const grid = Geo.crateGrid({ count: fit.count, columns: fit.columns, across: fit.across, cw: fit.cw, cl: fit.cl, gap: fit.gap, aisle: fit.aisle });
    const shape = { x: g.x, y: g.y, rot: g.rot, W: grid.W * k, L: (rows * fit.cl + (rows - 1) * fit.gap) * k };
    const on = fit.traced && M.outlineOf(garden);
    return { shape, rows, fits: !on || Geo.outlineHoldsShape(on, Geo.corners(shape)) };
  }
  function fillGround(garden, bed) {
    const fit = potsOf(garden, bed), g = M.groundOf(garden);
    if (!fit || !g || fit.tooMany || !(fit.count >= 1)) return;
    if (fit.count > 5000) { App.refuse('Between 1 and 5,000 containers.'); refresh(); return; }
    // a group is drawn as one grid, centred: where that grid reaches past a traced outline (across a U's gap too) it is refused, not saved outside its ground
    const { shape, rows, fits } = groundGrid(garden, bed, fit);
    if (!fits) { App.refuse(`Set out as one grid of ${num(fit.columns)} × ${num(rows)} centred in ${garden.name}, ${num(fit.count)} pots would reach past its outline: nothing was changed.`); refresh(); return; }
    const bad = clash(new Map([[bed.id, shape]]));
    if (bad) { App.refuse(`${clashText(bad)} set out that way: nothing was changed.`); refresh(); return; }
    if (!change(`Set ${describe([bed.id])} to ${num(fit.count)} to fill ${garden.name}`, new Map([[bed.id, { x: g.x, y: g.y, rot: g.rot, count: fit.count, potLayout: { ...(bed.potLayout || {}), columns: fit.columns } }]]))) refresh();
  }
  /** The bed width and path the farm mostly uses: what a new garden starts from. */
  function typical() {
    const widths = new Map(), paths = new Map();
    for (const g of plan().gardens) {
      const own = inGarden(g.id).filter(b => kindOf(b) === 'bed');
      for (const b of own) widths.set(+b.w, (widths.get(+b.w) || 0) + 1);
      if (own.length < 2) continue;
      // the path is the narrower of the strips a garden keeps: side by side, or end to end where its beds lie that way
      const frame = Geo.frameOf(shapes(own.map(b => b.id))), k = pxPerFt(own[0]), boxes = shapes(own.map(b => b.id)).map(x => Geo.box(x, frame));
      const gaps = [...Geo.pathsOf(boxes, 'u', 12 * k).slice(0, 1), ...Geo.pathsOf(boxes, 'v', 12 * k).slice(0, 1)].map(gap => Math.round(gap / k * 2) / 2).filter(ft => ft > 0);
      if (gaps.length) { const ft = Math.min(...gaps); paths.set(ft, (paths.get(ft) || 0) + own.length); }
    }
    const top = (m, d) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0] || d;
    return { bedFt: top(widths, 4), pathFt: top(paths, 2) };
  }

  // ── guard rails ──
  /**
   * Would this change lay a space on top of another? after: Map id -> shape as it would be drawn. Returns the first
   * clash as { id, on } or null. Spaces that already overlapped are left alone, and so are spaces moving together.
   */
  function clash(after, together = true, copy = false) {
    const moving = new Set(after.keys()), still = allPlacedShapes().filter(x => !moving.has(x.id)), slack = 0.15 / M.feetPerPx();
    for (const [id, shape] of after) {
      const hit = Geo.newOverlaps(shape, shapeOfAny(id), still, slack);
      if (hit.length) return { id, on: hit[0].id };
    }
    // a garden's own ground holds its spaces and keeps other gardens' out (#186); a whole garden moved together carries its ground,
    // and a space already outside its ground, or already on another's, may stay where it was
    for (const g of plan().gardens) {
      const ground = M.groundOf(g);
      if (!ground) continue;
      // the whole garden moved, turned or drawn at another size as one piece (every space kept in proportion) carries its ground with it
      const own = new Set(allInGarden(g.id).map(b => b.id));
      const placedOwn = [...own].filter(id => shapeOfAny(id));
      const ratios = placedOwn.map(id => {
        const a = after.get(id);
        const b = shapeOfAny(id);
        return a && b ? [a.W / b.W, a.L / b.L] : null;
      });
      const whole = (!copy || after.size > 1) && ratios.length > 0 && ratios.every(Boolean) && ratios.flat().every(r => Math.abs(r - ratios[0][0]) < 1e-6);
      for (const [id, shape] of after) {
        const was = copy ? null : shapeOfAny(id);
        if (own.has(id)) { if (!whole && !Geo.holds(ground, [shape], slack) && (!was || Geo.holds(ground, [was], slack))) return { id, ground: g.id, out: true }; }
        else if (Geo.overlaps(ground, shape, slack) && !(was && Geo.overlaps(ground, was, slack))) return { id, ground: g.id };
      }
    }
    if (together) return null;
    const list = [...after];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const [a, sa] = list[i], [b, sb] = list[j], wa = shapeOfAny(a), wb = shapeOfAny(b);
      if (Geo.overlaps(sa, sb, slack) && !(wa && wb && Geo.overlaps(wa, wb, slack))) return { id: a, on: b };
    }
    return null;
  }
  /** Would a new or copied space land outside its garden's ground or on another garden's ground? */
  function groundHit(shape, gardenId, id) {
    const slack = 0.15 / M.feetPerPx();
    for (const g of plan().gardens) {
      const ground = M.groundOf(g);
      if (!ground) continue;
      if (g.id === gardenId) {
        if (!Geo.holds(ground, [shape], slack)) {
          return { id, ground: g.id, out: true };
        }
      } else if (Geo.overlaps(ground, shape, slack)) {
        return { id, ground: g.id };
      }
    }
    return null;
  }
  const clashText = c => {
    const a = bedOf(c.id);
    const ga = a ? gardenOf(a) : null;
    const name = a ? (M.shapeOf(a.id) ? nameOf(a) : App.shows().garden(ga) ? `A space in ${ga.name}` : 'A space') : c.name || 'That';
    if (c.ground) {
      const g = plan().gardens.find(x => x.id === c.ground) || {};
      const gName = g.name && App.shows().garden(g) ? `${g.name}’s ground` : c.out ? 'its garden’s ground' : 'another garden’s ground';
      return c.out ? `${name} would go outside ${gName}` : `${name} would lie on ${gName}`;
    }
    const b = bedOf(c.on);
    if (!b) return `${name} would lie on another space`;
    const gb = gardenOf(b);
    if (M.shapeOf(b.id)) return `${name} would lie on ${gb.name} · ${nameOf(b)}`;
    return `${name} would lie on ${App.shows().garden(gb) ? `another space in ${gb.name}` : 'another space'}`;
  };

  // ── changes, each one undoable step ──
  const spot = (x, y, rot) => ({ x: round2(x), y: round2(y), rot: round2(Geo.turn(rot || 0)) });
  /** Move, turn, size or rename spaces. changes: Map id -> { x?, y?, rot?, and any bed field }. */
  function change(label, changes, more = []) {
    const beforeEngine = eng();
    const ops = [...more];
    for (const [id, c] of changes) {
      const before = bedOf(id);
      const at = shapeOfAny(id);
      if (!before) continue;
      const after = { ...before }, moved = c.x !== undefined || c.y !== undefined || c.rot !== undefined;
      if (moved && at) after.px = spot(c.x ?? at.x, c.y ?? at.y, c.rot ?? at.rot);
      for (const [key, value] of Object.entries(c)) if (!['x', 'y', 'rot'].includes(key)) { if (value == null) delete after[key]; else after[key] = value; }
      if (JSON.stringify(after) !== JSON.stringify(before)) ops.push({ kind: 'bed', before, after });
    }
    if (!ops.length || !App.commit(label, ops)) return false;
    if (ops.some(({ kind, before, after }) => kind === 'bed' && before && after && +after.l < +before.l)) {
      const worth = engine => root.LRFForecast.kept(engine).rows.reduce((sum, row) => sum + row.worth, 0);
      S.shortening = { step: App.state.undo[App.state.undo.length - 1], before: worth(beforeEngine), after: worth(eng()) };
      renderPanel();
    }
    return true;
  }
  const undoable = message => toast(message, { label: 'Undo', run: App.undo });
  const uniqueGarden = name => { const taken = new Set(plan().gardens.map(g => g.name)); if (!taken.has(name)) return name; for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`)) return `${name} ${n}`; };
  const nextOrder = () => Math.max(0, ...plan().gardens.map(g => +g.order || 0)) + 1;
  const orient = rot => { const a = Geo.turn(rot) % 180; return a > 45 && a < 135 ? 'EW' : 'NS'; };

  /** Copies of spaces, set down at `at` (Map id -> { x, y, rot }). A whole garden copied is a new garden. */
  function copyTo(ids, at) {
    const whole = ids.length > 1 ? wholeGarden(ids) : null, ops = [], made = [];
    let gardenId = null;
    if (whole) {
      const g = { ...whole, id: App.uid(), name: uniqueGarden(whole.name), order: nextOrder() };
      delete g.mapLayout; delete g.bedOrder; delete g.onMap;   // the copy finds a place of its own on the Map
      // its ground goes with the copy, set down where the copy is
      const c = carried(ids, new Map(shapes(ids).map(x => [x.id, x])), at);
      if (c) {
        const bad = groundBad(c.shape, null, [], false);
        if (bad) { toast(`${groundText(whole, bad)} where the copy would go: nothing was changed.`); return false; }
        g.ground = c.op.after.ground;
      }
      ops.push({ kind: 'garden', before: null, after: g }); gardenId = g.id;
    }
    const names = new Map();
    for (const id of ids) {
      const bed = bedOf(id), p = at.get(id);
      if (!bed || !p) continue;
      const orig = M.shapeOf(id);
      if (orig) {
        const targetGarden = whole ? gardenId : bed.gardenId;
        const bad = groundHit({ ...orig, x: p.x, y: p.y, rot: p.rot }, targetGarden, id);
        if (bad) {
          toast(`${clashText(bad)}: nothing was changed.`);
          return false;
        }
      }
      let name = bed.bed;
      if (!whole) {
        const taken = names.get(bed.gardenId) || names.set(bed.gardenId, plan().beds.filter(b => b.gardenId === bed.gardenId).map(b => String(b.bed))).get(bed.gardenId);
        name = Geo.nextNames(taken, 1, String(bed.bed))[0]; taken.push(name);
      }
      const after = { ...bed, id: App.uid(), bed: name, gardenId: gardenId || bed.gardenId, px: spot(p.x, p.y, p.rot), orient: orient(p.rot) };
      ops.push({ kind: 'bed', before: null, after }); made.push(after.id);
    }
    if (!made.length || !App.commit(whole ? `Copy ${whole.name}` : `Copy ${describe(ids)}`, ops)) return false;
    pick(made);
    return true;
  }
  /** One more bed past the end of a row, a step on from the last, the same size. */
  function addNext(ids = S.picked) {
    const picked = ids.map(bedOf).filter(Boolean);
    if (!picked.length) return;
    const row = (picked.length > 1 ? picked : inGarden(picked[0].gardenId).filter(b => kindOf(b) === kindOf(picked[0])));
    const numbered = row.every(b => /^\d+$/.test(String(b.bed).trim()));
    const ordered = numbered ? [...row].sort((a, b) => +a.bed - +b.bed) : Geo.reading(shapes(row.map(b => b.id))).map(x => bedOf(x.id));
    const last = ordered[ordered.length - 1], lined = shapes(ordered.map(b => b.id)), k = pxPerFt(last);
    const at = Geo.nextInRow(lined, typical().pathFt * k), shape = { ...lined[lined.length - 1], id: 'new', ...at };
    const still = allPlacedShapes(), hit = still.find(x => Geo.overlaps(shape, x, 0.15 / M.feetPerPx()));
    if (hit) {
      const b = bedOf(hit.id);
      const g = b && gardenOf(b);
      const on = !b ? 'another space' : M.shapeOf(b.id) ? `${g.name} · ${nameOf(b)}` : App.shows().garden(g) ? `another space in ${g.name}` : 'another space';
      toast(`No room past ${nameOf(last)}: the next one would lie on ${on}. Move it there by hand: Alt-drag a bed to copy it.`);
      return;
    }
    const name = Geo.nextNames(plan().beds.filter(b => b.gardenId === last.gardenId).map(b => String(b.bed)), 1, String(last.bed))[0];
    const after = { ...last, id: App.uid(), bed: name, px: spot(at.x, at.y, at.rot), orient: orient(at.rot) };
    const bad = groundHit(shape, last.gardenId, null);
    if (bad) {
      toast(`${clashText({ ...bad, name: nameOf(after) })}: nothing was changed.`);
      return;
    }
    if (App.commit(`Add ${nameOf(after)} to ${gardenOf(last).name}`, [{ kind: 'bed', before: null, after }])) { pick([after.id]); undoable(`${nameOf(after)} added to ${gardenOf(last).name}, ${sizeText(after)}.`); }
  }
  async function remove(ids = S.picked) {
    const beds = ids.map(bedOf).filter(Boolean);
    if (!beds.length) return;
    const held = beds.map(b => ({ b, n: eng().plantingsIn(b.id).length })).filter(x => x.n);
    if (held.length) {
      const { b, n } = held[0];
      toast(`${gardenOf(b).name} · ${nameOf(b)} holds ${plural(n, 'planting')} this season${held.length > 1 ? `, and ${plural(held.length - 1, 'other space')} picked hold some too` : ''}. Move or remove them first: a space with plantings stays.`);
      return;
    }
    const whole = wholeGarden(ids), what = whole && beds.length > 1 ? whole.name : beds.length === 1 ? `${gardenOf(beds[0]).name} · ${nameOf(beds[0])}` : plural(beds.length, 'space');
    if (beds.length > 1 && !(await UI.confirm({ title: `Remove ${what}?`, body: `${plural(beds.length, 'space')} come off the map and out of the plan. Nothing is planted in them. One Undo puts them back.`, confirmLabel: 'Remove', danger: true }))) return;
    const ops = beds.map(before => ({ kind: 'bed', before, after: null })), going = new Set(beds.map(b => b.id));
    // a garden left with no space at all goes with its last one
    for (const g of plan().gardens) if (beds.some(b => b.gardenId === g.id) && !plan().beds.some(b => b.gardenId === g.id && !going.has(b.id))) ops.push({ kind: 'garden', before: g, after: null });
    if (App.commit(`Remove ${what}`, ops)) { pick([]); undoable(`${what} removed.`); }
  }
  const sizeText = bed => kindOf(bed) === 'bed' ? `${num(bed.w, 2)} × ${num(bed.l, 2)} ft` : kindOf(bed) === 'containers' ? plural(+bed.count || 0, 'container') : plural(eng().capOf(bed), 'site');

  // ── picking ──
  function pick(ids, how = {}) {
    const known = new Set(M.spaces()), next = how.add ? [...S.picked] : [];
    for (const id of ids) {
      if (!known.has(id)) continue;
      const i = next.indexOf(id);
      if (i < 0) next.push(id); else if (how.toggle) next.splice(i, 1);
    }
    S.picked = next;
    S.propose = null; S.dot = null;
    refresh();
  }
  const pickGarden = (gardenId, how) => pick(inGarden(gardenId).map(b => b.id), how);

  // ── on and off ──
  function open(focus = {}) {
    const view = App.state.view;
    if (!S.on) {
      if (App.endMixing) App.endMixing();   // a bed that was being mixed is done with when the layout opens
      S.on = true;
      App.arm(null); App.select(null);
      const season = M.wholeSeason();   // Through the season, if chosen, is put away while the layout is edited and comes back after it (js/map.js, seasonOn)
      S.picked = []; S.tool = null; S.draft = null; S.tape = null; S.addedGarden = false;
      const returnPlanting = focus.returnToPlanting || null;
      S.returnBed = focus.returnToBed ? focus.bedId : returnPlanting ? (focus.bedId || (eng().planting(returnPlanting) || {}).bedId || true) : null;
      S.returnPlanting = returnPlanting;
      S.returnView = view;
      document.body.dataset.layout = 'on';
      App.setView('map');   // the ground comes, and the Map's own page goes while it is edited (js/mappage.js)
      if (season) M.repaint();
      M.lock(true);
      button.setAttribute('aria-pressed', 'true');
    } else if (focus.returnToPlanting) {
      S.returnPlanting = focus.returnToPlanting;
      if (!S.returnBed) S.returnBed = focus.bedId || (eng().planting(focus.returnToPlanting) || {}).bedId || true;
    }
    if (focus.bedIds && focus.bedIds.some(id => bedOf(id))) {
      // several beds at once, and perhaps a length for them: offered in the length field, and set only when he sets it
      pick(focus.bedIds);
      const l = focus.propose && +focus.propose.l;
      if (l > 0 && S.picked.length) { S.propose = { l, why: String(focus.propose.why || ''), ids: S.picked.slice() }; refresh(); }
      M.fitSpaces(S.picked, true);
      if (S.propose && !focus.field) focus = { ...focus, field: 'fLayL' };
    }
    else if (focus.bedId && bedOf(focus.bedId)) { pick([focus.bedId]); M.fitSpaces(inGarden(bedOf(focus.bedId).gardenId).map(b => b.id), true); }
    else refresh();
    if (focus.field) { const el = $(focus.field); if (el) { el.focus(); if (el.select) el.select(); } }
  }
  function close(returnToBed = false) {
    if (!S.on) return;
    settleNudge(); dropDrag();
    const returnBack = returnToBed === true;
    const planting = returnBack && S.returnPlanting;
    const backView = S.returnView;
    const bedId = returnBack && typeof S.returnBed === 'string' && S.returnBed;
    const addedGarden = S.addedGarden;
    S.on = false; S.picked = []; S.tool = null; S.draft = null; S.tape = null; S.propose = null;
    S.returnBed = null; S.returnPlanting = null; S.returnView = null; S.shortening = null; S.addedGarden = false;
    delete document.body.dataset.layout;
    if (M.wholeSeason()) M.repaint();
    M.lock(false);
    button.setAttribute('aria-pressed', 'false');
    refresh();
    if (!planting && !bedId && M.spaces().length && (!M.isFitted() || (addedGarden && !M.allInView()))) {
      M.fit();
    }
    if (App.state.view === 'map') App.setView((planting && backView) || 'map');   // the page he came from, or the Map: the ground goes
    if (planting && eng().planting(planting)) {
      App.select({ type: 'planting', id: planting });
    } else if (bedId && bedOf(bedId)) {
      App.select({ type: 'bed', id: bedId });
    }
  }
  function setTool(tool) {
    settleNudge();
    S.tool = S.tool === tool ? null : tool; S.draft = null; S.tape = null;
    if (S.tool) S.picked = [];
    refresh();
  }

  // ── the pointer ──
  const world = e => M.toWorld(e.clientX, e.clientY);
  let spaceDown = false;
  function down(e) {
    S.press = null;
    if (!S.on || e.button !== 0 || spaceDown || e.pointerType === 'touch') return;
    const grip = e.target.closest && e.target.closest('[data-le]');
    const bedEl = e.target.closest && e.target.closest('#mapBeds [data-bed]'), label = e.target.closest && e.target.closest('.garden-label, .plate');
    let start = null;
    if (grip) start = grip.dataset.le === 'turn' ? beginTurn(e) : /^[om]-/.test(grip.dataset.le) ? beginDot(grip.dataset.le) : grip.dataset.le.startsWith('g-') ? beginGround(e, grip.dataset.le.slice(2)) : beginStretch(e, grip.dataset.le);
    else if (S.tool === 'block') start = beginBlock(e);
    else if (S.tool === 'tape') start = { kind: 'tape', a: world(e) };
    else if (S.tool === 'outline') start = { kind: 'trace' };
    else if (bedEl) {
      const id = bedEl.dataset.bed;
      if (e.shiftKey) { pick([id], { add: true, toggle: true }); start = { kind: 'none' }; }
      else { if (!S.picked.includes(id)) pick([id]); else if (S.picked[0] !== id) { S.picked = [id, ...S.picked.filter(x => x !== id)]; }
        // a whole garden picked: a click on one of its beds picks that bed, a drag still moves the garden
        const wasWhole = S.picked.length > 1 && !!wholeGarden();
        start = beginMove(e); if (start && wasWhole) start.pickBed = id; }
    } else if (label) {
      const gardenId = label.dataset.garden, all = inGarden(gardenId).map(b => b.id), whole = all.length && all.every(id => S.picked.includes(id));
      if (e.shiftKey) { pickGarden(gardenId, { add: true }); start = { kind: 'none' }; }
      else if (whole || label.classList.contains('garden-label')) { if (!whole) pickGarden(gardenId); start = beginMove(e); }
      else start = { kind: 'press', gardenId };   // open ground inside a garden: a click picks the garden, a drag still moves the map
    } else if (e.shiftKey) start = { kind: 'box', a: [e.clientX, e.clientY] };
    if (!start) return;                            // open ground: the map pans, and a click there is told to tapped()
    if (start.kind === 'press') { S.press = { ...start, x: e.clientX, y: e.clientY }; return; }
    e.stopImmediatePropagation(); e.preventDefault();
    settleNudge();
    S.drag = { ...start, x: e.clientX, y: e.clientY, live: false };
    root.addEventListener('pointermove', move, true);
    root.addEventListener('pointerup', up, true);
    root.addEventListener('pointercancel', cancel, true);
  }
  function move(e) {
    const d = S.drag;
    if (!d) return;
    if (!d.live && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
    d.live = true;
    e.preventDefault();
    if (d.kind === 'move') dragMove(e);
    else if (d.kind === 'turn') dragTurn(e);
    else if (d.kind === 'stretch') dragStretch(e);
    else if (d.kind === 'ground') dragGround(e);
    else if (d.kind === 'fit') dragFit(e);
    else if (d.kind === 'dot') dragDot(e);
    else if (d.kind === 'box') { d.b = [e.clientX, e.clientY]; paint(); }
    else if (d.kind === 'block') dragBlock(e);
    else if (d.kind === 'tape') { S.tape = { a: d.a, b: world(e) }; paint(); say(e, [h('strong', feetBetween(S.tape))]); }
  }
  function dropDrag() {
    root.removeEventListener('pointermove', move, true);
    root.removeEventListener('pointerup', up, true);
    root.removeEventListener('pointercancel', cancel, true);
    const d = S.drag; S.drag = null;
    hush();
    document.body.classList.remove('le-dragging');
    return d;
  }
  function cancel() {
    const d = dropDrag();
    if (!d) return;
    if (d.kind === 'block') S.draft = null;
    if (d.kind === 'tape') S.tape = null;
    restore(); refresh();
  }
  /** Put every space back where the plan has it: a drag only ever moves the drawing. */
  function restore() { for (const id of M.spaces()) { const el = M.element(id), x = M.shapeOf(id); if (el && x) el.setAttribute('transform', `translate(${x.x} ${x.y}) rotate(${x.rot})`); } }
  function show(after) { for (const [id, x] of after) { const el = M.element(id); if (el) el.setAttribute('transform', `translate(${x.x} ${x.y}) rotate(${x.rot})`); } }
  function up(e) {
    const d = dropDrag();
    if (d && d.kind === 'trace') { if (!d.live) traceAt(e); return; }
    if (d && (d.kind === 'dot' || d.kind === 'mid')) { endDot(d); return; }
    if (d && !d.live && d.pickBed && bedOf(d.pickBed)) { pick([d.pickBed]); return; }   // a click on a bed of the garden picked: that bed alone
    if (!d || !d.live) { refresh(); return; }
    if (d.kind === 'move') endMove(d, e);
    else if (d.kind === 'turn') endShape(d, `Turn ${describe(d.ids)}`);
    else if (d.kind === 'stretch') endStretch(d);
    else if (d.kind === 'ground') endGround(d);
    else if (d.kind === 'fit') endFit(d);
    else if (d.kind === 'box') endBox(d, e);
    else if (d.kind === 'block') { if (S.draft && Math.min(S.draft.block.W, S.draft.block.L) * M.feetPerPx() < 2) S.draft = null; refresh(); if (S.draft) { const el = $('leName'); if (el) { el.focus(); el.select(); } } }
    else if (d.kind === 'tape') { if (!S.tape || Math.hypot(S.tape.a[0] - S.tape.b[0], S.tape.a[1] - S.tape.b[1]) * M.zoom() < 6) S.tape = null; refresh(); if (S.tape) { const el = $('leReal'); if (el) el.focus(); } }
  }
  /** A click on open ground, passed on by the map. */
  function tapped(e) {
    if (!S.on) return;
    const press = S.press; S.press = null;
    if (S.tool) return;
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) { pickGarden(press.gardenId); return; }
    // beds are thin targets: a click just beside one still picks it
    const id = M.nearest(e.clientX, e.clientY, 8);
    if (id) pick([id], { add: e.shiftKey, toggle: e.shiftKey }); else if (S.picked.length && !e.shiftKey) pick([]);
  }

  // ── moving ──
  function beginMove(e) {
    const ids = [...S.picked], before = new Map(shapes(ids).map(x => [x.id, x]));
    return before.size ? { kind: 'move', ids, before, at: world(e), frame: Geo.upright(before.get(ids[0]).rot), after: null, bad: null } : null;
  }
  /** What a moving box could line up with: spaces on the same lines, near enough to matter. */
  function nearby(box, frame, moving) {
    const far = 80 / M.feetPerPx();
    return drawn().filter(x => !moving.has(x.id) && (x.round || Geo.offAxis(x.rot, frame) < 2)).map(x => Geo.box(x, frame))
      .filter(b => b.u1 > box.u0 - far && b.u0 < box.u1 + far && b.v1 > box.v0 - far && b.v0 < box.v1 + far);
  }
  function settleBox(box, frame, moving, edges) {
    const still = nearby(box, frame, moving), most = 30 / M.feetPerPx();
    return Geo.snap(box, still, 7 / M.zoom(), { u: Geo.pathsOf(still, 'u', most), v: Geo.pathsOf(still, 'v', most) }, edges);
  }
  function dragMove(e) {
    const d = S.drag, [wx, wy] = world(e);
    let dx = wx - d.at[0], dy = wy - d.at[1];
    const shifted = (ax, ay) => new Map([...d.before].map(([id, x]) => [id, { ...x, x: x.x + ax, y: x.y + ay }]));
    d.lines = [];
    if (!e.ctrlKey && !e.metaKey) {
      const found = settleBox(Geo.boxAll([...shifted(dx, dy).values()], d.frame), d.frame, new Set(d.ids));
      const [sx, sy] = Geo.outOf(d.frame, found.du, found.dv);
      dx += sx; dy += sy; d.lines = found.lines;
    }
    d.after = shifted(dx, dy); d.copy = e.altKey;
    d.bad = clash(d.copy ? d.after : withCarried(d.ids, d.before, d.after), true, d.copy);
    document.body.classList.add('le-dragging');
    show(d.copy ? d.before : d.after);
    paint();
    const k = pxPerFt(bedOf(d.ids[0])), ft = Math.hypot(dx, dy) / k, path = d.lines.find(l => l.kind === 'path');
    say(e, d.bad ? [h('strong.bad', clashText(d.bad)), h('small', 'It will go back where it was')] : [h('strong', `${d.copy ? 'Copy' : 'Move'} ${num(ft, 1)} ft`), h('small', path ? `${num(path.gap / k, 1)} ft path, as its neighbours keep` : d.lines.length ? 'Lined up' : e.ctrlKey ? 'Free' : 'Ctrl moves freely · Alt copies')]);
  }
  function endMove(d, e) {
    restore();
    if (!d.after) { refresh(); return; }
    if (d.bad) { toast(`${clashText(d.bad)}: it stays where it was. Spaces cannot lie on top of each other.`); refresh(); return; }
    const c = d.copy ? null : carried(d.ids, d.before, d.after);
    const cover = c && groundBad(c.shape, c.before, c.ownIds || d.ids, false);
    if (cover) { toast(`${groundText(c.garden, cover)}: it stays where it was.`); refresh(); return; }
    const after = d.copy ? d.after : withCarried(d.ids, d.before, d.after);
    const hit = !d.copy && after !== d.after ? clash(after) : null;
    if (hit) { toast(`${clashText(hit)}: it stays where it was.`); restore(); refresh(); return; }
    const done = d.copy ? copyTo(d.ids, d.after) : change(`Move ${describe(d.ids)}`, new Map([...after].map(([id, x]) => [id, { x: x.x, y: x.y, rot: x.rot }])), c ? [c.op] : []);
    if (!done) refresh();
  }

  // ── turning ──
  function middle(list, frame) { const b = Geo.boxAll(list, frame); return Geo.outOf(frame, b.u, b.v); }
  function beginTurn(e) {
    const ids = [...S.picked], before = new Map(shapes(ids).map(x => [x.id, x]));
    if (!before.size) return null;
    const frame = Geo.upright(before.get(ids[0]).rot), [cx, cy] = middle([...before.values()], frame), [wx, wy] = world(e);
    return { kind: 'turn', ids, before, cx, cy, from: Math.atan2(wy - cy, wx - cx) * 180 / Math.PI, after: null, bad: null };
  }
  function dragTurn(e) {
    const d = S.drag, [wx, wy] = world(e), first = d.before.get(d.ids[0]);
    let by = Math.atan2(wy - d.cy, wx - d.cx) * 180 / Math.PI - d.from;
    const others = e.ctrlKey ? [] : drawn().filter(x => !d.before.has(x.id) && !x.round).map(x => x.rot);
    const to = e.ctrlKey ? { angle: Geo.turn(first.rot + by), snapped: false } : Geo.snapTurn(first.rot + by, [...new Set(others.map(a => Math.round(a * 10) / 10))]);
    by = to.angle - first.rot;
    d.after = new Map([...Geo.turnAbout([...d.before.values()], d.cx, d.cy, by)].map(([id, p]) => [id, { ...d.before.get(id), ...p }]));
    d.bad = clash(withCarried(d.ids, d.before, d.after));
    document.body.classList.add('le-dragging');
    show(d.after); paint();
    say(e, d.bad ? [h('strong.bad', clashText(d.bad))] : [h('strong', `${num(Geo.turn(to.angle), 1)}°`), h('small', to.snapped ? 'On a neighbour’s line' : 'Ctrl turns freely')]);
  }
  /** The end of a turn or any other drag that leaves spaces somewhere new. */
  function endShape(d, label) {
    restore();
    if (!d.after) { refresh(); return; }
    if (d.bad) { toast(`${clashText(d.bad)}: nothing was changed. Spaces cannot lie on top of each other.`); refresh(); return; }
    const c = carried(d.ids, d.before, d.after);
    const cover = c && groundBad(c.shape, c.before, c.ownIds || d.ids, false);
    if (cover) { toast(`${groundText(c.garden, cover)}: nothing was changed.`); refresh(); return; }
    const after = withCarried(d.ids, d.before, d.after);
    const hit = after !== d.after ? clash(after) : null;
    if (hit) { toast(`${clashText(hit)}: nothing was changed.`); restore(); refresh(); return; }
    if (!change(label, new Map([...after].map(([id, x]) => [id, { x: x.x, y: x.y, rot: x.rot }])), c ? [c.op] : [])) refresh();
  }

  // ── a whole garden's ground: eight grips on its box ──
  function beginGround(e, side) {
    const garden = wholeGarden();
    if (!garden) return null;
    const box = groundBox(garden);
    if (e.shiftKey && side.length === 4) {
      // Shift on a corner: the drawing is fitted to the photo, every real size kept (as "Fit to the photo")
      const own = shapes(inGarden(garden.id).map(b => b.id)), [cx, cy] = middle(own, Geo.frameOf(own)), [wx, wy] = world(e);
      const allOwn = shapesAny(allInGarden(garden.id).map(b => b.id));
      return { kind: 'fit', garden, box, own, allOwn, cx, cy, from: Math.hypot(wx - cx, wy - cy) || 1, was: scaleOf(garden), after: null, bad: null };
    }
    return { kind: 'ground', garden, side, box, shape: null, problem: null };
  }
  function dragGround(e) {
    const d = S.drag, step = e.altKey ? 0.1 : 0.5;
    d.shape = Geo.pullGround(d.box, d.side, world(e), groundK(d.garden), step, step);
    d.problem = groundBad(d.shape, d.box, allInGarden(d.garden.id).map(b => b.id));
    document.body.classList.add('le-dragging');
    paint();
    say(e, d.problem ? [h('strong.bad', groundText(d.garden, d.problem)), h('small', 'It will stay as it was')]
      : [h('strong', `${num(d.shape.w, 2)} × ${num(d.shape.l, 2)} ft`), h('small', `${num(d.shape.w * d.shape.l)} sq ft · ${d.box.own ? 'the garden’s ground' : 'a ground of its own'} · beds stay as they are · Alt: tenths`)]);
  }
  function endGround(d) {
    if (!d.shape) { refresh(); return; }
    setGround(d.garden, d.shape, `Set ${d.garden.name}’s ground to ${num(d.shape.w, 2)} × ${num(d.shape.l, 2)} ft`);
  }
  function dragFit(e) {
    const d = S.drag, [wx, wy] = world(e), pct = clamp(Math.round(d.was * Math.hypot(wx - d.cx, wy - d.cy) / d.from * 200) / 2, 50, 200), by = pct / 100 / d.was;
    const moves = Geo.scaleAbout(d.allOwn, d.cx, d.cy, by);
    const allAfter = new Map(d.allOwn.map(x => [x.id, { ...x, ...moves.get(x.id), W: x.W * by, L: x.L * by }]));
    d.after = new Map(d.own.map(x => [x.id, allAfter.get(x.id)]));
    d.shape = { ...d.box, x: d.cx + (d.box.x - d.cx) * by, y: d.cy + (d.box.y - d.cy) * by, W: d.box.W * by, L: d.box.L * by };
    d.pct = pct;
    d.bad = clash(allAfter);
    document.body.classList.add('le-dragging');
    paint();
    const k = groundK(d.garden);
    say(e, d.bad ? [h('strong.bad', clashText(d.bad))] : [h('strong', `Drawn at ${num(pct, 1)}%`), h('small', `Fit to the ${ph()} · real size stays ${num(d.box.W / k, 2)} × ${num(d.box.L / k, 2)} ft`)]);
  }
  // ── a ground traced dot by dot (#213): a dot where each click lands, sticking to nothing; the first dot closes it ──
  function startTrace(garden) { settleNudge(); S.tool = 'outline'; S.picked = []; S.draft = null; S.tape = null; S.dot = null; S.trace = { gardenId: garden.id, pts: [], hover: null }; refresh(); }
  const traceGarden = () => S.trace && plan().gardens.find(g => g.id === S.trace.gardenId);
  function traceAt(e) {
    const garden = traceGarden();
    if (!garden) return;
    const p = world(e), pts = S.trace.pts, a = pts[0] && M.toScreen(...pts[0]), b = M.toScreen(...p);
    if (a && pts.length >= 3 && Math.hypot(a[0] - b[0], a[1] - b[1]) <= 9) {
      if (setOutline(garden, pts, `Trace ${garden.name}’s outline (${pts.length} dots)`)) { S.tool = null; S.trace = null; pickGarden(garden.id); }
      else { S.trace.pts = []; refresh(); }
      return;
    }
    pts.push(p); paint(); renderPanel();
  }
  /** Do all of a garden's spaces lie wholly inside an outline (dots in map pixels)? */
  function holdsAll(garden, on) { return shapesAny(allInGarden(garden.id).map(b => b.id)).every(x => Geo.outlineHoldsShape(on, Geo.corners(x))); }
  /** An outline (dots in map pixels) set as a garden's ground, its box the rectangle: one step, or refused in words with nothing changed. */
  function setOutline(garden, pts, label) {
    return setOutlineRec(garden, Geo.outlineFrom(pts, groundBox(garden).rot || 0, groundK(garden)), label);
  }
  /** A ground record with its outline in feet set as the garden's ground: one step, or refused in words with nothing changed. */
  function setOutlineRec(garden, rec, label) {
    const k = groundK(garden), fault = Geo.outlineFault(rec.outline);
    if (fault) { toast(`${fault}: nothing was changed.`); refresh(); return false; }
    const box = { x: rec.x, y: rec.y, rot: rec.rot, W: rec.w * k, L: rec.l * k }, on = Geo.outlineOn(box, rec.outline, k), own = allInGarden(garden.id).map(b => b.id);
    if (!holdsAll(garden, on)) { toast(`The outline has to hold all of ${garden.name}’s spaces: nothing was changed.`); refresh(); return false; }
    const bad = groundBad(box, M.groundOf(garden), own, false);
    if (bad) { toast(`${groundText(garden, bad)}: nothing was changed.`); refresh(); return false; }
    const next = { ...garden, ground: rec };
    if (JSON.stringify(next) === JSON.stringify(garden) || !change(label, new Map(), [{ kind: 'garden', before: garden, after: next }])) { refresh(); return false; }
    return true;
  }
  function beginDot(le) { const garden = wholeGarden(), pts = garden && M.outlineOf(garden), i = +le.slice(2); return pts && pts[i] ? { kind: le[0] === 'o' ? 'dot' : 'mid', garden, i, pts } : null; }
  function dragDot(e) {
    const d = S.drag, k = groundK(d.garden);
    d.pts = d.pts.slice(); d.pts[d.i] = world(e);
    document.body.classList.add('le-dragging'); paint();
    const ft = d.pts.map(([x, y]) => [x / k, y / k]);
    say(e, [h('strong', `${num(Geo.outlineArea(ft))} sq ft`), h('small', Geo.outlineFault(ft) || 'Drop it where the corner is')]);
  }
  /** The garden's outline in feet with a change to its dots, set about its box's middle again: only the dots changed move (#213). */
  const outlineWith = (garden, f) => Geo.outlineAbout(M.groundOf(garden), f(garden.ground.outline.map(p => [+p[0], +p[1]])), groundK(garden));
  /** What a picked dot belongs to: the outline as it stood when the dot was picked. An Undo or any other change of the outline
   *  makes the pick stale, so Delete never removes a dot the grower did not pick (#242). */
  const outlineSig = id => { const g = (App.state.plan.gardens || []).find(x => x.id === id); return g && g.ground && g.ground.outline ? JSON.stringify(g.ground.outline) : ''; };
  const pickDot = (id, i) => { S.dot = { gardenId: id, i, sig: outlineSig(id) }; };
  function endDot(d) {
    const g = d.garden;
    if (d.kind === 'mid') {
      const rec = outlineWith(g, p => { const a = p[d.i], b = p[(d.i + 1) % p.length]; return [...p.slice(0, d.i + 1), [round2((a[0] + b[0]) / 2), round2((a[1] + b[1]) / 2)], ...p.slice(d.i + 1)]; });
      if (setOutlineRec(g, rec, `Add a dot to ${g.name}’s outline`)) pickDot(g.id, d.i + 1);
      paint(); return;
    }
    if (!d.live) { pickDot(g.id, d.i); refresh(); return; }
    const at = Geo.feetOn(M.groundOf(g), d.pts[d.i], groundK(g));
    setOutlineRec(g, outlineWith(g, p => p.map((q, j) => j === d.i ? at : q)), `Move a dot of ${g.name}’s outline`);
  }
  /** Delete with a dot picked: that dot goes. True when the key was the outline's. */
  function dropDot() {
    const garden = wholeGarden(), pts = garden && garden.id === S.dot.gardenId && M.outlineOf(garden);
    if (!pts || !pts[S.dot.i]) { S.dot = null; toast('That dot is gone: the outline changed. Nothing was removed.'); paint(); return true; }   // never fall through to removing the picked spaces
    if (S.dot.sig !== outlineSig(garden.id)) { S.dot = null; toast('The outline changed since that dot was picked: click the dot again.'); paint(); return true; }
    if (pts.length <= 3) { toast('An outline keeps at least three dots.'); return true; }
    const i = S.dot.i; S.dot = null;
    setOutlineRec(garden, outlineWith(garden, p => p.filter((_, j) => j !== i)), `Remove a dot from ${garden.name}’s outline`);
    return true;
  }
  function endFit(d) {
    if (!d.pct) { refresh(); return; }
    if (d.bad) { toast(`${clashText(d.bad)} drawn that size: nothing was changed.`); refresh(); return; }
    drawAt(d.garden, d.pct);
  }

  // ── stretching one bed: its real length or width ──
  function beginStretch(e, side) {
    const id = S.picked[0], before = M.shapeOf(id), bed = bedOf(id);
    return before && bed && kindOf(bed) === 'bed' ? { kind: 'stretch', id, side, before, bed, after: null, bad: null } : null;
  }
  function dragStretch(e) {
    const d = S.drag, x = d.before, k = pxPerFt(d.bed), along = d.side[0] === 'v', sign = d.side[1] === '1' ? 1 : -1;
    const [wx, wy] = world(e), [lu, lv] = Geo.into(x.rot, wx - x.x, wy - x.y), size = along ? x.L : x.W;
    const step = e.altKey ? 0.1 : 0.5, least = along ? 1 : 0.5, most = along ? 2000 : 30;
    let ft = clamp(Math.round(((sign * (along ? lv : lu) + size / 2) / k) / step) * step, least, most), same = null;
    if (!e.ctrlKey) {
      // the same as a neighbour, when it comes close: rows are usually one length
      const mates = inGarden(d.bed.gardenId).filter(b => b.id !== d.id && kindOf(b) === 'bed').map(b => ({ b, v: +(along ? b.l : b.w) }));
      const hit = mates.filter(m => Math.abs(m.v - ft) <= (e.altKey ? 0.15 : 0.74)).sort((p, q) => Math.abs(p.v - ft) - Math.abs(q.v - ft))[0];
      if (hit) { ft = hit.v; same = hit.b; }
    }
    ft = round2(ft);
    const grown = Geo.stretch(x, d.side, ft * k - size);
    d.after = new Map([[d.id, grown]]); d.size = along ? { l: ft } : { w: ft }; d.same = same;
    d.bad = clash(d.after);
    document.body.classList.add('le-dragging');
    paint();
    const w = along ? d.bed.w : ft, l = along ? ft : d.bed.l, n = eng().plantingsIn(d.id).length;
    say(e, d.bad ? [h('strong.bad', clashText(d.bad))] : [h('strong', `${num(w, 2)} × ${num(l, 2)} ft`), h('small', `${same ? `The same as ${nameOf(same)} · ` : ''}was ${num(along ? d.bed.l : d.bed.w, 2)} ft${n ? ` · ${plural(n, 'planting')} follow${n === 1 ? 's' : ''}` : ''}`)]);
  }
  function endStretch(d) {
    if (!d.after) { refresh(); return; }
    if (d.bad) { toast(`${clashText(d.bad)}: the bed keeps its size. Spaces cannot lie on top of each other.`); refresh(); return; }
    const x = d.after.get(d.id), along = d.side[0] === 'v';
    if (!change(`Change ${describe([d.id])} ${along ? 'length' : 'width'}`, new Map([[d.id, { x: x.x, y: x.y, rot: x.rot, ...d.size }]]))) refresh();
  }

  // ── picking a box ──
  function endBox(d, e) {
    const [ax, ay] = M.toWorld(d.a[0], d.a[1]), [bx, by] = M.toWorld(e.clientX, e.clientY);
    const box = { x: (ax + bx) / 2, y: (ay + by) / 2, rot: 0, W: Math.abs(bx - ax), L: Math.abs(by - ay) };
    pick(drawn().filter(x => Geo.overlaps(box, x)).map(x => x.id), { add: true });
  }

  // ── a new garden: draw a block, beds fill it ──
  function beginBlock(e) {
    const [wx, wy] = world(e), far = 250 / M.feetPerPx();
    // new ground usually lies the way the ground beside it does: the block takes the lines of the nearest space
    const near = e.ctrlKey ? null : drawn().filter(x => !x.round).map(x => ({ x, d: Math.hypot(x.x - wx, x.y - wy) })).filter(o => o.d < far).sort((p, q) => p.d - q.d)[0];
    const frame = near ? Geo.upright(near.x.rot) : 0;
    return { kind: 'block', frame, a: Geo.into(frame, wx, wy) };
  }
  function dragBlock(e) {
    const d = S.drag, [u0, v0] = Geo.into(d.frame, ...world(e));
    // a block drawn by hand lands on whole feet (Alt: tenths); the corner where the drag began stays put
    const unit = (e.altKey ? 0.1 : 1) / M.feetPerPx(), foot = 1 / M.feetPerPx(), pull = (a, b) => a + (Math.sign(b - a) || 1) * Math.max(foot, Math.round(Math.abs(b - a) / unit) * unit);   // never less than 1 ft a side once the drag has moved
    const u = pull(d.a[0], u0), v = pull(d.a[1], v0), [x, y] = Geo.outOf(d.frame, (d.a[0] + u) / 2, (d.a[1] + v) / 2);
    const block = { x, y, rot: d.frame, W: Math.abs(u - d.a[0]), L: Math.abs(v - d.a[1]) };
    if (!S.draft) { const t = typical(); S.draft = { what: 'beds', name: uniqueGarden('New garden'), type: 'field', bedFt: t.bedFt, pathFt: t.pathFt, runs: 'long', ct: ((plan().containers || [])[0] || {}).id || '' }; }
    S.draft.block = block;
    paint();
    const made = drafted();
    say(e, [h('strong', made.text), h('small', `${num(block.W * M.feetPerPx(), 0)} × ${num(block.L * M.feetPerPx(), 0)} ft of ground`)]);
  }
  /** What the block drawn would become: the spaces, in words, and whether it lies on something. */
  function drafted() {
    const D = S.draft, k = 1 / M.feetPerPx(), out = { beds: [], shapes: [], text: '', on: null };
    if (!D || !D.block) return out;
    if (D.what === 'pots') {
      const type = (plan().containers || []).find(c => c.id === D.ct), [cw, cl] = type ? eng().ctDims(type) : [1, 1];
      const columns = Math.floor(D.block.W / k / cw + 1e-9), rows = Math.floor(D.block.L / k / cl + 1e-9), count = Math.min(2000, columns * rows);
      if (type && count > 0) {
        out.beds.push({ kind: 'pots', x: D.block.x, y: D.block.y, rot: D.block.rot, count, columns });
        out.shapes.push({ id: 'new0', x: D.block.x, y: D.block.y, rot: D.block.rot, W: columns * cw * k, L: Math.ceil(count / columns) * cl * k });
      }
      out.text = type && count > 0 ? `${plural(count, 'container')} · ${num(columns)} side by side · ${plural(rows, 'row')}` : 'Too small for one container';
    } else {
      out.beds = Geo.fillBlock(D.block, { bedFt: +D.bedFt, pathFt: +D.pathFt, pxPerFt: k, runs: D.runs });
      out.shapes = out.beds.map((b, i) => ({ id: 'new' + i, x: b.x, y: b.y, rot: b.rot, W: b.w * k, L: b.l * k }));
      const b = out.beds[0];
      out.text = b ? `${plural(out.beds.length, 'bed')} · ${num(b.w, 2)} × ${num(b.l, 1)} ft · ${num(+D.pathFt, 1)} ft paths` : 'Too small for one bed';
    }
    const still = allPlacedShapes(), slack = 0.15 * k, hit = out.shapes.map(x => still.find(o => Geo.overlaps(x, o, slack))).find(Boolean);
    if (hit) {
      const b = bedOf(hit.id);
      const g = b && gardenOf(b);
      out.on = g && App.shows().garden(g) ? g.name : 'another space';
    }
    return out;
  }
  function createGarden() {
    const D = S.draft, made = drafted();
    if (!D || !D.block || !(D.block.W > 0 && D.block.L > 0) || !made.beds.length || made.on) return;
    const name = uniqueGarden(String(D.name || '').trim() || 'New garden'), type = Lib.gardenTypes[D.type] ? D.type : 'field';
    const garden = { id: App.uid(), name, type, active: true, order: nextOrder(), ...Lib.gardenTypes[type], notes: '' };
    const beds = made.beds.map((b, i) => b.kind === 'pots'
      ? { id: App.uid(), bed: '1', gardenId: garden.id, type: 'CT', orient: orient(b.rot), note: '', active: true, ct: D.ct, count: b.count, w: 0, l: 0, potLayout: { columns: b.columns, gapFt: 0 }, px: spot(b.x, b.y, b.rot) }
      : { id: App.uid(), bed: String(i + 1), gardenId: garden.id, type: 'IG', orient: orient(b.rot), w: b.w, l: b.l, note: '', active: true, px: spot(b.x, b.y, b.rot) });
    if (!App.commit(`New garden: ${name}`, [{ kind: 'garden', before: null, after: garden }, ...beds.map(after => ({ kind: 'bed', before: null, after }))])) return;
    S.tool = null; S.draft = null; S.addedGarden = true;
    pick(beds.map(b => b.id));
    undoable(`${name} made: ${made.text}. It is picked: drag it, or turn it with the round handle.`);
  }

  // ── measuring, and the photo's scale ──
  const feetBetween = t => `${num(Math.hypot(t.a[0] - t.b[0], t.a[1] - t.b[1]) * M.feetPerPx(), 1)} ft`;
  function setScale(feet) {
    const now = M.feetPerPx(), next = S.tape && Geo.scaleFrom(S.tape.a, S.tape.b, +feet);
    if (!next || !(next > 0.001 && next < 100)) { toast('Type the real distance in feet, more than nothing.'); return; }
    const before = plan().map || {}, share = now / next;
    if (!App.commit(`Set the ${ph()}’s scale`, [{ kind: 'map', before, after: { ...before, ftPerPx: next } }])) return;
    undoable(`The ${ph()}’s scale is set: that line is ${num(+feet, 1)} ft. Every space is drawn ${share >= 1 ? `${num((share - 1) * 100, 1)}% larger` : `${num((1 - share) * 100, 1)}% smaller`}; middles stay where they were on the ${ph()}.`);
  }

  // ── nudging with the arrow keys ──
  // Arrow presses move the drawing at once and become one step when the keys rest, so a run of presses is one Undo.
  function nudge(dx, dy) {
    if (!S.picked.length) return;
    const n = S.nudge || (S.nudge = { ids: [...S.picked], before: new Map(shapes(S.picked).map(x => [x.id, x])), dx: 0, dy: 0, timer: 0 });
    n.dx += dx; n.dy += dy;
    n.after = new Map([...n.before].map(([id, x]) => [id, { ...x, x: x.x + n.dx, y: x.y + n.dy }]));
    show(n.after); paint();
    clearTimeout(n.timer); n.timer = setTimeout(settleNudge, 650);
  }
  function settleNudge() {
    const n = S.nudge;
    if (!n) return;
    clearTimeout(n.timer); S.nudge = null;
    restore();
    const after = withCarried(n.ids, n.before, n.after);
    const bad = clash(after);
    if (bad) { toast(`${clashText(bad)}: it stays where it was.`); refresh(); return; }
    const c = carried(n.ids, n.before, n.after);
    const cover = c && groundBad(c.shape, c.before, c.ownIds || n.ids, false);
    if (cover) { toast(`${groundText(c.garden, cover)}: it stays where it was.`); refresh(); return; }
    if (!change(`Nudge ${describe(n.ids)}`, new Map([...after].map(([id, x]) => [id, { x: x.x, y: x.y, rot: x.rot }])), c ? [c.op] : [])) refresh();
  }

  // ── tidying what is picked ──
  const frameNow = () => { const first = M.shapeOf(S.picked[0]); return first ? Geo.upright(first.rot) : 0; };
  function tidy(label, moves, together, carry = false, extra = null) {
    const after = new Map();
    for (const [id, p] of moves) { const x = M.shapeOf(id); if (x) after.set(id, { ...x, ...p }); }
    const ids = [...after.keys()];
    const before = new Map(shapes(ids).map(x => [x.id, x]));
    const full = carry ? withCarried(ids, before, after) : after;
    const bad = clash(full, together === true);
    if (bad) { toast(`${clashText(bad)}: nothing was changed.`); return false; }
    // a whole garden turned as one carries its ground
    const c = carry ? carried(ids, before, after) : null;
    const cover = c && groundBad(c.shape, c.before, c.ownIds || ids, false);
    if (cover) { toast(`${groundText(c.garden, cover)}: nothing was changed.`); return false; }
    return change(label, new Map([...full].map(([id, x]) => [id, { x: x.x, y: x.y, rot: x.rot, ...((extra && extra[id]) || {}) }])), c ? [c.op] : []);
  }
  const lineUp = where => tidy(`Line up ${describe(S.picked)}`, Geo.align(shapes(S.picked), where, frameNow()));
  function spaceOut(axis, pathFt) {
    const first = bedOf(S.picked[0]), k = first ? pxPerFt(first) : 1;
    const { moves } = Geo.spread(shapes(S.picked), axis, pathFt == null ? null : pathFt * k, frameNow());
    return tidy(`Space ${describe(S.picked)} ${pathFt == null ? 'evenly' : `${num(pathFt, 2)} ft apart`}`, moves);
  }
  function inRows({ columns, pathFt, endFt }) {
    const first = bedOf(S.picked[0]), k = first ? pxPerFt(first) : 1, list = ordered(S.picked);
    return tidy(`Set ${describe(S.picked)} out in rows`, Geo.arrange(shapes(list), { columns, path: pathFt * k, endGap: endFt * k }, frameNow()));
  }
  /** Picked spaces in the order they are numbered, or as they read where they are not. */
  function ordered(ids) {
    const beds = ids.map(bedOf).filter(Boolean);
    return beds.every(b => /^\d+$/.test(String(b.bed).trim())) && new Set(beds.map(b => b.gardenId)).size === 1 ? [...beds].sort((a, b) => +a.bed - +b.bed).map(b => b.id) : Geo.reading(shapes(ids), frameNow()).map(x => x.id);
  }
  function numberInOrder() {
    const list = Geo.reading(shapes(S.picked), frameNow()), changes = new Map();
    if (!list.length) return;
    const pickedIds = new Set(list.map(x => x.id));
    const nextByGarden = new Map();
    const startOf = gardenId => {
      if (nextByGarden.has(gardenId)) return nextByGarden.get(gardenId);
      let high = 0;
      for (const b of allInGarden(gardenId)) {
        if (pickedIds.has(b.id)) continue;
        const text = String(b.bed).trim();
        if (/^\d+$/.test(text)) high = Math.max(high, +text);
      }
      nextByGarden.set(gardenId, high + 1);
      return high + 1;
    };
    const firstGarden = (bedOf(list[0].id) || {}).gardenId;
    const firstStart = startOf(firstGarden);
    for (const x of list) {
      const b = bedOf(x.id);
      if (!b) continue;
      const n = startOf(b.gardenId);
      nextByGarden.set(b.gardenId, n + 1);
      changes.set(x.id, { bed: String(n) });
    }
    const range = nextByGarden.size === 1 ? `${firstStart} to ${firstStart + list.length - 1}` : 'in order';
    if (change(`Number ${describe(S.picked)} in order`, changes)) {
      undoable(`Numbered ${range}, as they read on the map. Plantings stay with their beds.`);
    }
  }
  function turnTo(angle) {
    const first = M.shapeOf(S.picked[0]);
    if (!first || !Number.isFinite(angle)) return;
    const list = shapes(S.picked), [cx, cy] = middle(list, Geo.upright(first.rot));
    tidy(`Turn ${describe(S.picked)}`, Geo.turnAbout(list, cx, cy, angle - first.rot), true, true);
  }
  /** Sizes typed in the panel: real feet, for every bed picked. */
  function resize(field, value) {
    const beds = S.picked.map(bedOf).filter(b => b && kindOf(b) === 'bed'), least = field === 'w' ? 0.5 : 1, most = field === 'w' ? 30 : 2000;
    if (!beds.length || !(value >= least && value <= most)) { toast(`A bed’s ${field === 'w' ? 'width is between half a foot and 30 ft' : 'length is between 1 and 2,000 ft'}.`); refresh(); return; }
    const after = new Map(), changes = new Map();
    for (const b of beds) { const x = M.shapeOf(b.id), k = pxPerFt(b); if (x) { after.set(b.id, { ...x, [field === 'w' ? 'W' : 'L']: value * k }); changes.set(b.id, { [field]: value }); } }
    const bad = clash(after, false);
    if (bad) { App.refuse(`${clashText(bad)} at that size: nothing was changed.`); refresh(); return; }
    if (!change(`Change ${describe(beds.map(b => b.id))} ${field === 'w' ? 'width' : 'length'}`, changes)) refresh();
    else if (field === 'l') S.propose = null;
  }
  // ── the bed's top, in inches: where the crops stand. One for every bed, and a bed's own where it differs; never wider than the bed (#1122) ──
  const farmTop = () => BL.farmTop(plan());
  function setTop(n) {
    const beds = S.picked.map(bedOf).filter(b => b && kindOf(b) === 'bed');
    if (!beds.length) return;
    const clean = n == null ? null : round2(n);
    const small = clean != null && beds.find(b => clean > b.w * 12 + 1e-6);
    if (small || (clean != null && !(clean >= BL.MIN_TOP))) {
      App.refuse(small ? `${describe([small.id])} is ${num(small.w * 12, 1)} in wide: its top is no wider.` : `A bed’s top is ${BL.MIN_TOP} in or more.`);
      refresh();
      return;
    }
    const label = clean == null ? `${describe(beds.map(b => b.id))}: bed top as every bed` : `${describe(beds.map(b => b.id))}: bed top ${num(clean, 1)} in`;
    if (!change(label, new Map(beds.map(b => [b.id, { topIn: clean }])))) refresh();
  }
  function setFarmTop(n) {
    const before = plan().settings || {};
    if (n != null && !(n >= BL.MIN_TOP && n <= BL.MAX_TOP)) {
      App.refuse(`A bed’s top is between ${BL.MIN_TOP} and ${BL.MAX_TOP} in.`);
      refresh();
      return;
    }
    const clean = n == null ? null : round2(n);
    const after = { ...before };
    if (clean == null) delete after.bedTopIn; else after.bedTopIn = clean;
    if ((before.bedTopIn ?? null) === clean) { refresh(); return; }
    App.commit(clean == null ? 'Bed tops as wide as the beds' : `Every bed top ${num(clean, 1)} in`, [{ kind: 'settings', before, after }], { unchecked: true });
    refresh();
  }
  function topField(soil) {
    const own = [...new Set(soil.map(b => BL.ownTop(b) || 0))], one = own.length === 1;
    const now = [...new Set(soil.map(b => BL.topOf(b, plan())))], F = farmTop();
    return field('Bed top (in)', number('leTop', one && own[0] ? own[0] : null, setTop, { min: BL.MIN_TOP, max: BL.MAX_TOP, step: 0.5, allowBlank: true, placeholder: one && now.length === 1 ? num(now[0], 1) : 'mixed' }),
      !one ? 'Mixed. A width typed here is set on each.'
        : own[0] ? `Set here. Emptied, ${soil.length === 1 ? 'it follows' : 'they follow'} every bed${F ? `, ${num(F, 1)} in` : ''}.`
          : F ? `As every bed, ${num(F, 1)} in${soil.some(b => F > b.w * 12) ? ', or the bed’s own width where it is narrower' : ''}.`
            : 'Where the crops stand. As wide as the bed until it is set.');
  }
  function topsPart() {
    const soil = M.spaces().map(bedOf).filter(b => b && kindOf(b) === 'bed');
    if (!soil.length) return null;
    const odd = soil.filter(b => BL.ownTop(b) != null);
    return h('div.le-tops',
      h('label', 'Bed tops (in)', number('leTopFarm', farmTop(), setFarmTop, { min: BL.MIN_TOP, max: BL.MAX_TOP, step: 0.5, allowBlank: true, placeholder: 'bed width' })),
      h('small', 'The width the crops stand on. A bed picked on the map can have its own.'),
      odd.length ? h('button.btn.small', { type: 'button', id: 'leTopOdd', onclick: () => { pick(odd.map(b => b.id)); M.fitSpaces(S.picked, true); } }, odd.length === 1 ? 'Show the one that differs' : `Show the ${num(odd.length)} that differ`) : null);
  }
  /** How large a garden is drawn against its real size: the way a whole garden is matched to the photo. */
  function drawAt(garden, percent) {
    const k = percent / 100, was = scaleOf(garden);
    if (!(k >= 0.5 && k <= 2)) { toast('Between 50% and 200% of true size.'); refresh(); return; }
    const own = shapes(inGarden(garden.id).map(b => b.id));
    const hidden = shapesAny(hiddenInGarden(garden.id).map(b => b.id));
    const [cx, cy] = middle(own, Geo.frameOf(own));
    const moves = Geo.scaleAbout([...own, ...hidden], cx, cy, k / was);
    const after = new Map();
    for (const x of [...own, ...hidden]) after.set(x.id, { ...x, ...moves.get(x.id), W: x.W * k / was, L: x.L * k / was });
    const bad = clash(after);
    if (bad) { App.refuse(`${clashText(bad)} at that size: nothing was changed.`); refresh(); return; }
    const next = { ...garden }; if (Math.abs(k - 1) < 1e-9) delete next.mapScale; else next.mapScale = k;
    // its ground keeps its real size: its middle moves with the drawing, and it is drawn at the new scale
    const g = M.groundOf(garden);
    if (g) {
      const shape = { ...g, x: cx + (g.x - cx) * k / was, y: cy + (g.y - cy) * k / was, W: g.W * k / was, L: g.L * k / was }, cover = groundBad(shape, g, allInGarden(garden.id).map(b => b.id), false);
      if (cover) { App.refuse(`${groundText(garden, cover)} at that size: nothing was changed.`); refresh(); return; }
      next.ground = { ...garden.ground, x: round2(shape.x), y: round2(shape.y) };
    }
    if (!change(`Draw ${garden.name} at ${num(percent, 1)}%`, new Map([...moves].map(([id, p]) => [id, p])), [{ kind: 'garden', before: garden, after: next }])) refresh();
  }
  function renameGarden(garden, name) {
    const text = String(name || '').trim();
    if (!text || text === garden.name) { refresh(); return; }
    if (plan().gardens.some(g => g.id !== garden.id && g.name === text)) { toast(`Another garden is already called ${text}.`); refresh(); return; }
    App.commit(`Rename ${garden.name} to ${text}`, [{ kind: 'garden', before: garden, after: { ...garden, name: text } }]);
  }
  function renameBed(bed, name) {
    const text = String(name || '').trim();
    if (!text || text === String(bed.bed)) { refresh(); return; }
    if (plan().beds.some(b => b.id !== bed.id && b.gardenId === bed.gardenId && String(b.bed) === text)) { toast(`${gardenOf(bed).name} already has a ${text}.`); refresh(); return; }
    change(`Rename ${describe([bed.id])}`, new Map([[bed.id, { bed: text }]]));
  }
  const MEDIA = [
    ['soil', 'Soil', 'leMediaSoil', null],
    ['bag', 'Grow bags', 'leMediaBag', 'water'],
    ['container', 'Containers', 'leMediaContainer', 'crates'],
  ];
  /** Growing media offered in Edit layout: Grow bags follow Water and feed (#450), Containers follow Crates and containers (#355, #912). */
  function mediaChoices() {
    return MEDIA.filter(m => !m[3] || App.feature(m[3]));
  }
  function houseLinkOf(bed) {
    if (!bed) {
      return null;
    }
    const wf = (plan().lrfNext && plan().lrfNext.waterFeed) || {};
    const links = wf.links || null;
    if (links && typeof links === 'object' && links[bed.gardenId]) {
      return links[bed.gardenId];
    }
    const garden = gardenOf(bed);
    return garden && garden.link && typeof garden.link === 'object' ? garden.link : null;
  }
  function mediaOf(bed, opts) {
    if (!bed) {
      return 'soil';
    }
    const link = opts && opts.link !== undefined ? opts.link : houseLinkOf(bed);
    const Core = root.LRFCore;
    if (Core && typeof Core.methodOf === 'function') {
      return Core.methodOf(bed, link);
    }
    const raw = typeof bed.media === 'string' ? bed.media.trim().toLowerCase() : '';
    if (raw === 'soil' || raw === 'bag' || raw === 'container') {
      return raw;
    }
    return 'soil';
  }
  function fallbackMediaOf(bed, opts) {
    const bare = { ...bed };
    delete bare.media;
    return mediaOf(bare, opts);
  }
  /** How picked beds are grown ('soil' | 'bag' | 'container'; clears media when absent already yields soil, stores 'soil' when legacy use or house link would yield otherwise, #450). */
  function setMedia(value, opts) {
    const choice = mediaChoices().find(m => m[0] === value);
    if (!choice) {
      return false;
    }
    const beds = S.picked.map(bedOf).filter(b => b && kindOf(b) === 'bed');
    if (!beds.length) {
      return false;
    }
    const changes = new Map();
    for (const b of beds) {
      if (mediaOf(b, opts) !== value) {
        const stored = value === 'soil' && fallbackMediaOf(b, opts) === 'soil' ? null : value;
        changes.set(b.id, { media: stored });
      }
    }
    if (!changes.size) {
      return false;
    }
    const word = choice[1].toLowerCase();
    const ok = change(`Set ${describe([...changes.keys()])} to ${word}`, changes);
    if (!ok) {
      refresh();
    }
    return ok;
  }
  /** Pots and crates: how many, of what kind, how many side by side, how far apart. */
  function setGroup(bed, patch) {
    const layout = { ...(bed.potLayout || {}) }, next = {};
    if (patch.count !== undefined) {
      if (!(patch.count >= 1 && patch.count <= 5000)) { toast('Between 1 and 5,000 containers.'); refresh(); return; }
      // the same guard rail as Lay out under nets: never fewer containers than the plantings stand in at their busiest (owner's word, Dec 9)
      const need = peakNeed(bed);
      if (Math.round(patch.count) < need) { App.refuse(`Its plantings stand in ${plural(need, 'container')} at their busiest: nothing was changed.`); refresh(); return; }
      next.count = Math.round(patch.count);
    }
    if (patch.ct !== undefined) next.ct = patch.ct;
    if (patch.columns !== undefined) { if (!(patch.columns >= 1)) { refresh(); return; } layout.columns = Math.round(patch.columns); next.potLayout = layout; }
    if (patch.gapFt !== undefined) { if (!(patch.gapFt >= 0 && patch.gapFt <= 100)) { refresh(); return; } layout.gapFt = +patch.gapFt; next.potLayout = layout; }
    if (patch.aisleFt !== undefined) { if (!(patch.aisleFt >= 0 && patch.aisleFt <= 100)) { refresh(); return; } layout.aisleFt = +patch.aisleFt; next.potLayout = layout; }
    if (patch.netIn !== undefined) { if (!(patch.netIn >= 6 && patch.netIn <= 600)) { refresh(); return; } layout.netIn = +patch.netIn; next.potLayout = layout; }
    if (patch.across !== undefined) { if (patch.across === 0) delete layout.across; else if (!(patch.across >= 1)) { refresh(); return; } else { layout.across = Math.round(patch.across); if (typeof layout.aisleFt !== 'number') layout.aisleFt = Geo.aisleOf(layout); } next.potLayout = layout; }
    // what the group would then cover on the map, to keep it off its neighbours
    const type = (plan().containers || []).find(c => c.id === (next.ct || bed.ct)) || eng().ctOf(bed), [cw, cl] = eng().ctDims(type), count = next.count || Math.max(1, Math.floor(+bed.count || 1));
    const grid = Geo.crateGrid({ count, columns: Number.isInteger(layout.columns) ? layout.columns : 0, across: layout.across, cw, cl, gap: +layout.gapFt || 0, aisle: Geo.aisleOf(layout) }), k = pxPerFt(bed), x = M.shapeOf(bed.id);
    const bad = x && clash(new Map([[bed.id, { ...x, W: grid.W * k, L: grid.L * k }]]));
    if (bad) { toast(`${clashText(bad)} set out that way: nothing was changed.`); refresh(); return; }
    if (!change(`Set out ${describe([bed.id])}`, new Map([[bed.id, next]]))) refresh();
  }

  // ── keys ──
  const hasOtherPicks = () => S.picked.some(id => id !== S.returnBed);

  function key(e) {
    if (e.code === 'Space') spaceDown = e.type === 'keydown';
    if (e.type !== 'keydown' || !S.on || App.state.view !== 'map' || document.querySelector('dialog[open]')) return;
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '');
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape') {
      stop();
      const hint = pill && pill.querySelector('.help-btn[aria-expanded="true"]');
      if (hint) { hint.click(); hint.focus(); return; }   // Escape closes the bar's hint first; the next one does what it did before
      if (S.drag) cancel();
      else if (S.tool || S.draft || S.tape) { if (typing) e.target.blur(); S.tool = null; S.draft = null; S.tape = null; refresh(); }   // a form half filled in is left without doing anything
      else if (typing) e.target.blur();
      else if (hasOtherPicks()) pick([]);
      else close(!!S.returnBed);
      return;
    }
    if (typing) return;
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrows) {
      stop();   // while the layout is being edited the arrows move ground, not the planning date
      const ft = e.shiftKey ? 5 : e.altKey ? 0.1 : 0.5;
      nudge(arrows[0] * ft / M.feetPerPx(), arrows[1] * ft / M.feetPerPx());
      return;
    }
    settleNudge();
    const mod = e.ctrlKey || e.metaKey;
    if ((e.key === 'Delete' || e.key === 'Backspace') && S.dot && dropDot()) { stop(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && S.picked.length) { stop(); remove(); }
    else if (mod && e.key.toLowerCase() === 'd' && S.picked.length) { stop(); duplicate(); }
    else if (mod && e.key.toLowerCase() === 'a') { stop(); const gardens = new Set(S.picked.map(id => (bedOf(id) || {}).gardenId)); pick(M.spaces().filter(id => !gardens.size || gardens.has(bedOf(id).gardenId))); }
  }
  /** A copy beside what is picked: one step along the row for a bed, clear of the garden for a whole garden. */
  function duplicate() {
    const list = shapes(S.picked);
    if (!list.length) return;
    // a whole garden with a ground of its own is copied clear of that ground, and its copy's ground clear of every space
    const whole = S.picked.length > 1 ? wholeGarden() : null, ground = whole && M.groundOf(whole);   // one space alone is copied as a space, into its own garden
    const frame = Geo.upright(list[0].rot), box = Geo.boxAll(ground ? [...list, ground] : list, frame), first = bedOf(S.picked[0]), gap = typical().pathFt * pxPerFt(first);
    const tries = [[box.u1 - box.u0 + gap, 0], [0, box.v1 - box.v0 + gap], [-(box.u1 - box.u0 + gap), 0], [0, -(box.v1 - box.v0 + gap)]];
    let groundRefusal = null;
    for (const [du, dv] of tries) {
      const [dx, dy] = Geo.outOf(frame, du, dv), at = new Map(list.map(x => [x.id, { ...x, id: 'copy-' + x.id, x: x.x + dx, y: x.y + dy }]));
      if ([...at.values()].some(x => allPlacedShapes().some(o => Geo.overlaps(x, o, 0.15 / M.feetPerPx())))) continue;
      if (ground && groundBad({ ...ground, x: ground.x + dx, y: ground.y + dy }, null, [], false)) continue;
      const gBad = [...at].map(([id, x]) => {
        const b = bedOf(id);
        return groundHit(x, whole ? null : (b && b.gardenId), id);
      }).find(Boolean);
      if (gBad) {
        if (!groundRefusal) groundRefusal = gBad;
        continue;
      }
      if (copyTo(S.picked, new Map([...at].map(([id, x]) => [id, { x: x.x, y: x.y, rot: x.rot }])))) undoable(`Copied beside the original. Drag the copy where it belongs.`);
      return;
    }
    toast(groundRefusal ? `${clashText(groundRefusal)}: nothing was changed.` : 'No open ground beside it for a copy. Alt-drag it to where the copy should go.');
  }

  // ── what is drawn over the map ──
  const P = (x, y) => M.toScreen(x, y);
  const outline = (x, cls) => {
    if (x.round) { const [cx, cy] = P(x.x, x.y); return s('circle.' + cls, { cx, cy, r: x.W / 2 * M.zoom() }); }
    return s('polygon.' + cls, { points: Geo.corners(x).map(([px, py]) => P(px, py).join(',')).join(' ') });
  };
  const word = (text, x, y, cls = 'le-word', more = {}) => s('text.' + cls, { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', ...more }, text);
  function paint() {
    if (!layer) return;
    clear(layer); clear(ghosts);
    if (!S.on) return;
    const z = M.zoom(), d = S.drag, live = (d && d.live && d.after) || (S.nudge && S.nudge.after) || null;
    const now = id => (live && live.get(id)) || M.shapeOf(id), list = S.picked.map(now).filter(Boolean);
    const bad = d && d.bad ? d.bad.id : null;
    // a copy in the air leaves the original where it is
    if (d && d.live && d.kind === 'move' && d.copy) for (const x of d.before.values()) layer.append(outline(x, 'le-from'));
    for (const x of list) layer.append(outline(x, 'le-pick' + (bad ? '.bad' : '')));
    if (list.length) {
      const first = list[0], frame = Geo.upright(first.rot), box = Geo.boxAll(list, frame), corner = (u, v) => P(...Geo.outOf(frame, u, v));
      const busy = d && d.live;
      // a whole garden: its ground, or the box round its spaces, with eight grips (not for a garden of one soil bed, whose own grips size it)
      const whole = !(busy && d.kind === 'move' && d.copy) ? wholeGarden() : null, firstBed = bedOf(first.id);
      const sized = whole && !(list.length === 1 && firstBed && kindOf(firstBed) === 'bed');
      let gbox = null;
      if (sized) {
        if (busy && (d.kind === 'ground' || d.kind === 'fit') && d.shape) gbox = d.shape;
        else { gbox = groundBox(whole); const id = S.picked.find(i => live && live.has(i)); if (id) gbox = follow(gbox, M.shapeOf(id), live.get(id)); }
      }
      // a point of the box, lu and lv from -1 to 1 across and along it
      const at = gbox ? (lu, lv) => P(...(([x, y]) => [gbox.x + x, gbox.y + y])(Geo.outOf(gbox.rot, lu * gbox.W / 2, lv * gbox.L / 2)))
        : (lu, lv) => corner(box.u + lu * (box.u1 - box.u0) / 2, box.v + lv * (box.v1 - box.v0) / 2);
      if (gbox) layer.append(s('polygon.le-box' + (busy && d.kind === 'ground' && d.problem ? '.bad' : ''), { points: [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)].map(p => p.join(',')).join(' ') }));
      else if (list.length > 1) layer.append(s('polygon.le-box', { points: [corner(box.u0, box.v0), corner(box.u1, box.v0), corner(box.u1, box.v1), corner(box.u0, box.v1)].map(p => p.join(',')).join(' ') }));
      if (gbox && !S.nudge && (!busy || d.kind === 'ground' || d.kind === 'fit')) {
        const wide = gbox.W * z, long = gbox.L * z;
        for (const [side, lu, lv] of [['v0', 0, -1], ['v1', 0, 1], ['u0', -1, 0], ['u1', 1, 0], ['u0v0', -1, -1], ['u1v0', 1, -1], ['u1v1', 1, 1], ['u0v1', -1, 1]]) {
          const [x, y] = at(lu, lv), corner4 = lu && lv;
          if (!corner4 && (lu ? long : wide) < 40) continue;   // a side too short on screen keeps only its corners
          const size = corner4 ? 9 : clamp((lu ? long : wide) * 0.3, 12, 30);
          layer.append(s('rect.le-grip', { x: -size / 2, y: corner4 ? -4.5 : -3.5, width: size, height: corner4 ? 9 : 7, rx: corner4 ? 2 : 3.5, transform: `translate(${x} ${y}) rotate(${gbox.rot + (lu && !lv ? 90 : 0)})`,
            'data-le': 'g-' + side, dataset: { hook: 'ground-grip' }, style: { cursor: corner4 ? cursorFor(gbox.rot + (lu * lv > 0 ? 45 : 135)) : cursorFor(gbox.rot + (lu ? 0 : 90)) } },
            s('title', corner4 ? `Drag to set the garden’s size; Shift fits the drawing to the ${ph()}` : 'Drag to set the garden’s size')));
        }
      }
      // a traced outline: its dots to drag or pick, a dot to add at each side's middle, each side's length (#213)
      const traced = gbox && !S.nudge && (!busy || d.kind === 'dot') && M.outlineOf(whole);
      if (traced) {
        const pts = busy ? d.pts : traced, k = groundK(whole), sp = pts.map(p => P(...p));
        layer.append(s('polygon.le-outline', { points: sp.map(p => p.join(',')).join(' ') }));
        sp.forEach(([x, y], i) => {
          const [x2, y2] = sp[(i + 1) % sp.length], a = pts[i], b = pts[(i + 1) % pts.length];
          layer.append(word(`${num(Math.hypot(b[0] - a[0], b[1] - a[1]) / k, 1)} ft`, (x + x2) / 2, (y + y2) / 2 - 12, 'le-word.small', { dataset: { hook: 'outline-side' } }));
          if (!busy) layer.append(s('circle.le-mid', { cx: (x + x2) / 2, cy: (y + y2) / 2, r: 4, 'data-le': 'm-' + i, dataset: { hook: 'outline-mid' } }, s('title', 'Click to add a dot here')));
        });
        sp.forEach(([x, y], i) => layer.append(s('circle.le-dot' + (S.dot && S.dot.gardenId === whole.id && S.dot.i === i ? '.on' : ''), { cx: x, cy: y, r: 5.5, 'data-le': 'o-' + i, dataset: { hook: 'outline-dot' } }, s('title', 'Drag to move it; click it, then Delete to remove it'))));
      }
      // one bed: an end or a side to drag
      const bed = list.length === 1 ? bedOf(first.id) : null;
      if (bed && kindOf(bed) === 'bed' && !S.nudge && (!busy || d.kind === 'stretch') && first.L * z >= 30) {
        for (const [side, lu, lv] of [['v0', 0, -1], ['v1', 0, 1], ['u0', -1, 0], ['u1', 1, 0]]) {
          if (lu && first.L * z < 46) continue;
          const [wx, wy] = Geo.outOf(first.rot, lu * first.W / 2, lv * first.L / 2), [x, y] = P(first.x + wx, first.y + wy), long = clamp((lu ? first.L : first.W) * z * 0.6, 12, 30);
          layer.append(s('rect.le-grip', { x: -long / 2, y: -3.5, width: long, height: 7, rx: 3.5, transform: `translate(${x} ${y}) rotate(${first.rot + (lu ? 90 : 0)})`, 'data-le': side, style: { cursor: cursorFor(first.rot + (lu ? 0 : 90)) } },
            s('title', lu ? 'Drag to change the width' : 'Drag to change the length')));
        }
      }
      // the round handle, off the corner that reads as top right: clear of the garden's name, which sits over the middle
      if (!S.nudge && (!busy || d.kind === 'turn') && !(list.length === 1 && first.round)) {
        const [ax, ay] = at(1, -1), [bx, by] = at(0, 0), len = Math.hypot(ax - bx, ay - by) || 1, ux = (ax - bx) / len, uy = (ay - by) / len, out = gbox ? 26 : 20;
        layer.append(s('line.le-stem', { x1: ax, y1: ay, x2: ax + ux * out, y2: ay + uy * out }), s('circle.le-turn', { cx: ax + ux * out, cy: ay + uy * out, r: 6.5, 'data-le': 'turn' }, s('title', 'Drag to turn')));
      }
      // what it measures, under it and clear of the beds' own numbers
      const [fx, fy] = at(0, 1), [mx, my] = at(0, 0), len = Math.hypot(fx - mx, fy - my) || 1;
      // a bed drawn too small for its grips says why it has none (the ends under 30 px of length, the sides under 46)
      const closer = bed && kindOf(bed) === 'bed' ? (first.L * z < 30 ? ' · zoom in to drag an end' : first.L * z < 46 ? ' · zoom in to drag a side' : '') : '';
      const gk = gbox && groundK(whole), text = d && d.live && d.kind === 'stretch' && d.size ? `${num(d.size.w ?? bed.w, 2)} × ${num(d.size.l ?? bed.l, 2)} ft`
        : gbox ? `${num(gbox.W / gk, 2)} × ${num(gbox.L / gk, 2)} ft · ${plural(list.length, 'space')}` : bed ? sizeText(bed) + closer : plural(list.length, 'space');
      if (!(d && d.live && ['stretch', 'ground', 'fit'].includes(d.kind))) layer.append(word(text, fx + (fx - mx) / len * 27, fy + (fy - my) / len * 27));   // while an end is dragged the card by the pointer says it
    }
    // guide lines: what a drag has lined up with
    if (d && d.live && d.lines && !d.bad) {
      const k = pxPerFt(bedOf(d.ids[0])), mv = Geo.boxAll([...d.after.values()], d.frame);
      for (const line of d.lines) {
        const at = (a, b) => P(...(line.axis === 'u' ? Geo.outOf(d.frame, a, b) : Geo.outOf(d.frame, b, a)));
        const [x1, y1] = at(line.at, line.lo), [x2, y2] = at(line.at, line.hi);
        layer.append(s('line.le-guide', { x1, y1, x2, y2 }));
        if (line.kind !== 'path') continue;
        const mid = line.axis === 'u' ? mv.v : mv.u, [px, py] = at(line.from, mid), [qx, qy] = at(line.at, mid);
        layer.append(s('line.le-gap', { x1: px, y1: py, x2: qx, y2: qy }), word(`${num(line.gap / k, 1)} ft`, (px + qx) / 2, (py + qy) / 2 - 9, 'le-word.small'));
      }
    }
    if (d && d.live && d.kind === 'box' && d.b) {
      const rect = $('map').getBoundingClientRect(), x = Math.min(d.a[0], d.b[0]) - rect.left, y = Math.min(d.a[1], d.b[1]) - rect.top;
      layer.append(s('rect.le-lasso', { x, y, width: Math.abs(d.b[0] - d.a[0]), height: Math.abs(d.b[1] - d.a[1]) }));
    }
    // a garden drawn and not yet made
    if (S.draft && S.draft.block) {
      const made = drafted(), b = S.draft.block;
      ghosts.append(s('rect.le-block' + (made.on ? '.bad' : ''), { x: -b.W / 2, y: -b.L / 2, width: b.W, height: b.L, transform: `translate(${b.x} ${b.y}) rotate(${b.rot})` }));
      for (const x of made.shapes) ghosts.append(s('rect.le-new' + (made.on ? '.bad' : ''), { x: -x.W / 2, y: -x.L / 2, width: x.W, height: x.L, rx: Math.min(x.W, x.L) * 0.1, transform: `translate(${x.x} ${x.y}) rotate(${x.rot})` }));
    }
    // an outline being traced: its dots, the side to the pointer, and each side's length in feet
    const tg = S.tool === 'outline' && traceGarden();
    if (tg && S.trace.pts.length) {
      const k = groundK(tg), pts = S.trace.hover ? [...S.trace.pts, S.trace.hover] : S.trace.pts, sp = pts.map(p => P(...p));
      layer.append(s('polyline.le-outline', { points: sp.map(p => p.join(',')).join(' ') }));
      for (let i = 1; i < pts.length; i++) layer.append(word(`${num(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / k, 1)} ft`, (sp[i][0] + sp[i - 1][0]) / 2, (sp[i][1] + sp[i - 1][1]) / 2 - 12, 'le-word.small', { dataset: { hook: 'outline-side' } }));
      S.trace.pts.forEach((p, i) => layer.append(s('circle.le-trace' + (i === 0 && S.trace.pts.length >= 3 ? '.first' : ''), { cx: sp[i][0], cy: sp[i][1], r: i === 0 ? 6.5 : 4.5, dataset: { hook: 'trace-dot' } })));
    }
    // a measured line
    if (S.tape) {
      const [x1, y1] = P(...S.tape.a), [x2, y2] = P(...S.tape.b), len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len * 6, ny = (x2 - x1) / len * 6;
      layer.append(s('line.le-tape.under', { x1, y1, x2, y2 }), s('line.le-tape', { x1, y1, x2, y2 }),
        s('line.le-tape', { x1: x1 - nx, y1: y1 - ny, x2: x1 + nx, y2: y1 + ny }), s('line.le-tape', { x1: x2 - nx, y1: y2 - ny, x2: x2 + nx, y2: y2 + ny }),
        word(feetBetween(S.tape), (x1 + x2) / 2 + nx * 2.4, (y1 + y2) / 2 + ny * 2.4));
    }
  }
  const cursorFor = angle => ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][Math.round((((angle % 180) + 180) % 180) / 45) % 4];
  /** The small card that follows the pointer during a drag. */
  function say(e, nodes) {
    clear(read).append(...nodes);
    read.hidden = false;
    const host = $('mapView').getBoundingClientRect();
    const card = document.querySelector('.stage > .lrf-card:not(.leaving)');
    const cr = card ? card.getBoundingClientRect() : null;
    const right = cr && cr.width > 0 && cr.left - host.left >= 160 ? Math.min(host.right, cr.left) : host.right;
    const room = Math.max(120, right - host.left - 16);
    read.style.left = '8px';
    read.style.maxWidth = Math.min(360, room) + 'px';
    read.style.whiteSpace = 'normal';
    read.style.overflowWrap = 'anywhere';
    const w = read.offsetWidth;
    const hgt = read.offsetHeight;
    const maxX = Math.max(8, right - host.left - w - 8);
    const wantX = e.clientX - host.left + 16;
    const flipX = e.clientX - host.left - w - 16;
    const left = wantX <= maxX ? wantX : flipX >= 8 ? flipX : maxX;
    read.style.left = clamp(left, 8, maxX) + 'px';
    read.style.top = clamp(e.clientY - host.top + 18, 8, Math.max(8, host.height - hgt - 8)) + 'px';
  }
  const hush = () => { if (read) read.hidden = true; };

  // ── the panel on the right ──
  const field = (label, control, help) => h('label.field', h('span', label), control, help ? h('small', help) : null);
  const stat = (label, value, id) => h('div.stat', id ? { id } : {}, h('span', label), h('b', value));
  const number = (id, value, onset, attrs = {}) => {
    const { allowBlank, ...rest } = attrs;
    return h('input', {
      type: 'number',
      id,
      value: value == null ? '' : value,
      step: 0.5,
      ...rest,
      onchange: e => {
        if (e.target.validity && e.target.validity.badInput) {
          refresh();
          return;
        }
        if (e.target.value === '') {
          if (allowBlank) onset(null);
          else refresh();
          return;
        }
        const n = +e.target.value;
        if (!Number.isFinite(n)) refresh();
        else onset(n);
      },
    });
  };
  const act = (id, title, small, run, cls = '') => h('button.fix-btn' + cls, { type: 'button', id, onclick: run }, h('b', title), small ? h('small', small) : null);
  const head = (eyebrow, title, onClose, closeLabel) => h('header.insp-head', h('p.eyebrow', eyebrow), h('h2', title), h('button.icon-btn.close', { type: 'button', id: 'leClose', 'aria-label': closeLabel, title: closeLabel, onclick: onClose }, '×'));
  /** Six small pictures for lining up: three bars against a line. */
  function glyph(where) {
    const along = where[0] === 'v', at = where.length === 1 ? 9 : where[1] === '0' ? 2 : 16, bars = [[4, 10], [8, 6], [12, 13]];
    const g = s('svg.le-glyph', { viewBox: '0 0 18 18', width: 18, height: 18, 'aria-hidden': 'true' });
    g.append(along ? s('line', { x1: 1, y1: at, x2: 17, y2: at }) : s('line', { x1: at, y1: 1, x2: at, y2: 17 }));
    bars.forEach(([pos, len], i) => {
      const from = where.length === 1 ? at - len / 2 : where[1] === '0' ? at + 1 : at - 1 - len;
      g.append(along ? s('rect', { x: 2.5 + i * 5, y: from, width: 3, height: len, rx: 1 }) : s('rect', { x: from, y: 2.5 + i * 5, width: len, height: 3, rx: 1 }));
    });
    return g;
  }
  function renderPanel() {
    if (!panel) return;
    const focused = document.activeElement && panel.contains(document.activeElement) ? document.activeElement.id : '', keep = panel.scrollTop;
    clear(panel);
    if (!S.on) return;
    if (S.draft && S.draft.block) panelDraft();
    else if (S.tool === 'block') panel.append(head('New ground', 'New garden', () => setTool('block'), 'Stop'), h('section.insp-section', h('p.note', 'Drag a block on the map where the garden goes. Beds fill it as you drag; it takes the lines of the ground beside it.'), h('p.help', `Hold Ctrl to draw it square to the ${ph()}. Escape stops.`)));
    else if (S.tool === 'tape') panelTape();
    else if (S.tool === 'outline') panel.append(head('Garden outline', (traceGarden() || {}).name || 'Outline', () => setTool('outline'), 'Stop tracing'),
      h('section.insp-section', h('p.note', `Click on the map at each corner of the ground, tracing the ${ph()}. Dots stick to nothing. Click the first dot to close the outline.`),
        h('p.help', { dataset: { hook: 'trace-said' } }, `${plural(S.trace ? S.trace.pts.length : 0, 'dot')} · each side’s length shows in feet, from the ${ph()}’s scale. Escape stops.`)));
    else if (!S.picked.length) panelFarm();
    else panelPicked();
    const headEl = panel.querySelector('header.insp-head');
    if (headEl && root.LRFPanels && root.LRFPanels.savedLine) {
      if (!S.draft && S.tool !== 'block') {
        const saved = root.LRFPanels.savedLine(), impact = S.shortening;
        if (impact && impact.step === App.state.undo[App.state.undo.length - 1] && saved.dataset.state === 'saved') {
          const undo = saved.querySelector('button');
          if (undo) {
            const dollars = value => '$' + num(Math.round(value));
            const from = dollars(impact.before), to = dollars(impact.after);
            undo.before(h('span', { dataset: { hook: 'layout-shorten-impact' } }, from === to ? ` · projected revenue stays ${to}` : ` · projected revenue goes from ${from} to ${to}`));
            undo.dataset.hook = 'layout-shorten-undo';
          }
        }
        headEl.after(saved);
      }
    }
    panel.scrollTop = keep;
    const again = focused && $(focused);
    if (again && again !== document.activeElement) again.focus();
  }
  function panelFarm() {
    const beds = M.spaces().map(bedOf).filter(Boolean), ground = beds.filter(b => kindOf(b) === 'bed').reduce((n, b) => n + (+b.w || 0) * (+b.l || 0), 0), gardens = new Set(beds.map(b => b.gardenId)).size;
    panel.append(head('Editing the layout', 'The farm’s ground', close, 'Done editing'),
      h('div.stats', stat('Gardens', num(gardens), 'leGardens'), stat('Growing spaces', num(beds.length), 'leSpaces'), stat('Beds (sq ft)', num(ground), 'leGround')),
      h('section.insp-section', h('h3', 'How it works'),
        h('dl.le-keys',
          h('dt', 'Click'), h('dd', 'a bed to pick it; a garden’s name for all of it'),
          h('dt', 'Shift'), h('dd', 'click to pick more; drag to pick a box'),
          h('dt', 'Drag'), h('dd', 'what is picked to move it. It lines up with its neighbours and keeps their path'),
          h('dt', 'Handles'), h('dd', 'an end or a side changes the real size; the round one turns'),
          h('dt', 'Arrows'), h('dd', 'nudge half a foot (Shift 5 ft, Alt a tenth)'),
          h('dt', 'Alt'), h('dd', 'drag to leave it and move a copy'),
          h('dt', 'Ctrl'), h('dd', 'drag freely, with no lining up')),
        h('p.help', 'Plantings stay with their beds. Every change is one Undo (Ctrl+Z).')),
      h('section.insp-section', h('h3', `The ${ph()}`), h('p.note', { id: 'leScaleNow' }, `One pixel of the ${ph()} is ${num(M.feetPerPx(), 3)} ft.`),
        h('button.btn.small', { type: 'button', id: 'leTapeLink', dataset: { hook: 'layout-tape' }, onclick: () => setTool('tape') }, 'Measure a distance, or set the scale…')));
  }
  function panelPicked() {
    const beds = S.picked.map(bedOf).filter(Boolean), first = beds[0], garden = wholeGarden(), soil = beds.filter(b => kindOf(b) === 'bed'), one = beds.length === 1 ? first : null;
    const gardens = [...new Set(beds.map(b => gardenOf(b).name))], label = Lib.gardenTypeLabels || {};
    const plantings = beds.reduce((n, b) => n + eng().plantingsIn(b.id).length, 0), x = M.shapeOf(first.id);
    const closeEditor = S.returnBed && !hasOtherPicks();
    panel.append(head(one ? `${gardenOf(one).name || 'Garden'} · ${label[gardenOf(one).type] || ''}` : garden ? `${label[garden.type] || 'Garden'} · ${plural(beds.length, 'space')}` : gardens.length === 1 ? gardens[0] : plural(gardens.length, 'garden'),
      one ? nameOf(one) : garden ? garden.name : plural(beds.length, 'space'), closeEditor ? () => close() : () => pick([]), closeEditor ? 'Close' : 'Let go of what is picked'));
    // what it measures, to be read at a glance
    const same = key => soil.length && soil.every(b => +b[key] === +soil[0][key]) ? soil[0][key] : null, w = same('w'), l = same('l');
    if (soil.length) panel.append(h('div.stats.dims', { id: 'leDims' }, stat('Width (ft)', w == null ? 'mixed' : num(w, 2), 'leWidth'), stat('Length (ft)', l == null ? 'mixed' : num(l, 2), 'leLength'),
      stat(soil.length > 1 ? 'Beds (sq ft)' : 'Area (sq ft)', num(soil.reduce((n, b) => n + b.w * b.l, 0)), 'leArea')));
    if (garden) panel.append(groundPanel(garden, beds));
    if (one && kindOf(one) === 'containers') { panel.append(crateCard(one, garden, plantings)); return; }
    const form = h('section.insp-section.form', { id: 'leForm' });
    if (garden && beds.length > 1) {
      form.append(field('Garden', h('input', { type: 'text', id: 'leGarden', value: garden.name, maxLength: 60, onchange: e => renameGarden(garden, e.target.value) })));
      if (['field', 'tunnel', 'greenhouse'].includes(garden.type)) form.append(field('Kind of place', h('select', { id: 'leType', onchange: async e => { const type = e.target.value; await App.setGardenType(garden.id, type); refresh(); } },
        ['field', 'tunnel', 'greenhouse'].map(t => h('option', { value: t, selected: garden.type === t }, { field: 'Field', tunnel: 'Unheated tunnel', greenhouse: 'Heated greenhouse' }[t]))), 'Growing conditions follow the kind of place: changing it can move harvest dates, and says so first.'));
    }
    if (one) form.append(field('Name or number', h('input', { type: 'text', id: 'leBed', value: one.bed, maxLength: 40, onchange: e => renameBed(one, e.target.value) })));
    const same2 = (a, b) => a.length === b.length && a.every(id => b.includes(id));
    const offer = S.propose && soil.length === beds.length && same2(S.propose.ids, S.picked) && +l !== S.propose.l ? S.propose : null;
    if (soil.length) form.append(h('div.field-pair',
      field('Width (ft)', number('fLayW', w, n => resize('w', n), { min: 0.5, max: 30, placeholder: 'mixed' })),
      field('Length (ft)', number('fLayL', offer ? offer.l : l, n => resize('l', n), { min: 1, max: 2000, placeholder: 'mixed', dataset: offer ? { proposed: String(offer.l) } : {},
        onkeydown: e => { if (offer && e.key === 'Enter' && +e.target.value === offer.l) { e.preventDefault(); resize('l', offer.l); } } }))));
    if (soil.length) form.append(topField(soil));
    // A length asked for elsewhere (To settle) is offered here and set here, under the same guard rail as any other size.
    if (offer) form.append(h('div.le-offer', { id: 'leOffer' },
      h('p', h('b', 'Not set yet. '), `${offer.why ? offer.why.charAt(0).toUpperCase() + offer.why.slice(1) + '; ' : ''}${beds.length === 1 ? 'the bed is' : 'the beds are'} ${l == null ? 'of mixed lengths' : `${num(l, 2)} ft`} now.`),
      h('div.le-offer-acts',
        h('button.btn.primary', { type: 'button', id: 'leOfferSet', onclick: () => resize('l', offer.l) }, `Set ${beds.length === 1 ? 'it' : `all ${beds.length}`} to ${num(offer.l, 1)} ft`),
        h('button.btn', { type: 'button', id: 'leOfferDrop', onclick: () => { S.propose = null; refresh(); } }, beds.length === 1 ? 'Leave it as it is' : 'Leave them as they are'))));
    const choices = soil.length ? mediaChoices() : [];
    if (choices.length > 1) {
      const mediaSet = [...new Set(soil.map(b => mediaOf(b)))];
      const mediaNow = mediaSet.length === 1 ? mediaSet[0] : '';
      const mediaSwitch = h('div.seg', {
        id: 'leMedia',
        role: 'group',
        'aria-labelledby': 'leMediaLabel',
        dataset: { hook: 'bed-media', media: mediaNow },
      }, choices.map(([value, text, id]) => h('button', {
        type: 'button',
        id,
        'aria-pressed': String(mediaNow === value),
        dataset: { media: value },
        onclick: () => setMedia(value),
      }, text)));
      form.append(h('div.field', { id: 'leMediaField' },
        h('span', { id: 'leMediaLabel' }, 'Grown in'),
        mediaSwitch,
        mediaNow ? null : h('small', 'Mixed across picked beds.')));
    }
    if (x && !x.round) {
      // turned a step at a press: a quarter turn for containers, 15° for beds; the box stays for an exact angle (owner's word, Dec 9)
      const step = beds.every(b => kindOf(b) === 'containers') ? 90 : 15;
      const spin = (dir, title, glyphText) => h('button.le-icon', { type: 'button', title, 'aria-label': title, dataset: { hook: dir < 0 ? 'turn-left' : 'turn-right' }, onclick: () => turnTo(x.rot + dir * step) }, glyphText);
      form.append(field('Turned (°)', h('div.le-turnrow', spin(-1, `Turn ${step}° to the left`, '⟲'), number('leTurn', round2(Geo.turn(x.rot)), n => turnTo(n), { min: 0, max: 360, step: 1 }), spin(1, `Turn ${step}° to the right`, '⟳')),
        beds.length > 1 ? 'The whole group turns about its middle.' : `Clockwise from the top of the ${ph()}.`));
    }
    if (garden && beds.length > 1) form.append(field(`Fit to the ${ph()} (%)`, number('leDrawn', round2(scaleOf(garden) * 100), n => drawAt(garden, n), { min: 50, max: 200, step: 0.5 }), `How large the garden is drawn, as a percent of its true size, to match it to the ${ph()}. The beds’ real sizes do not change.`));
    const F = root.LRFForecast;
    if (F && F.useOfBed && App.setUse) {
      const whole = !!(garden && beds.length > 1), uses = whole ? [garden.use === 'personal' ? 'personal' : 'commercial'] : [...new Set(beds.map(b => F.useOfBed(eng(), b).use))], now = uses.length === 1 ? uses[0] : '';
      const by = one ? F.useOfBed(eng(), one).by : '';
      const pickUse = h('select', { id: 'leUse', dataset: { scope: whole ? 'garden' : 'bed', use: now }, onchange: e => { if (!App.setUse(whole ? 'garden' : 'bed', whole ? [garden.id] : beds.map(b => b.id), e.target.value)) refresh(); } },
        now ? null : h('option', { value: '', selected: true, disabled: true }, 'mixed'),
        h('option', { value: 'commercial', selected: now === 'commercial' }, 'Commercial'), h('option', { value: 'personal', selected: now === 'personal' }, 'Personal use'));
      // what the two words mean is behind "?" beside the label (his choice of Nov 18, 09:20), as in a planting's panel; under the box,
      // only what is so of these spaces
      const words = root.LRFPanels && root.LRFPanels.useWords;
      form.append(h('div.field', { id: 'leUseField' }, h('div.field-head', h('label', { for: 'leUse', dataset: { hook: 'use-label' } }, whole ? 'Grown for (the whole garden)' : 'Grown for'),
        words ? UI.help(null, null, words, { label: 'What Grown for means', hook: 'use-help', card: { hook: 'use-help-card' } }) : null), pickUse,
        h('small', { dataset: { hook: 'use-said' } }, whole ? 'Every bed here follows, unless one says otherwise.'
          : `${by === 'garden' ? `Follows ${gardenOf(one).name || 'its garden'}. ` : by === 'bed' ? 'Set on this space. ' : ''}Plantings follow their bed unless one says otherwise.`)));
    }
    form.append(h('p.help', { id: 'leFollow' }, plantings ? `${plural(plantings, 'planting')} this season ${plantings === 1 ? 'follows' : 'follow'} ${beds.length === 1 ? 'this space' : 'these spaces'}: moving and turning change nothing in the plan; a new size works rows and plant counts out again.` : 'Nothing is planted here this season.'));
    panel.append(form);
    if (beds.length > 1) {
      const t = typical(), k = pxPerFt(first), frame = frameNow(), boxes = shapes(S.picked).map(o => Geo.box(o, frame));
      const pathNow = Geo.pathsOf(boxes, 'u', 30 * k)[0], endNow = Geo.pathsOf(boxes, 'v', 60 * k)[0];
      // how many stand side by side now: those level with the first one
      const top = Math.min(...boxes.map(b => b.v)), tall = Math.max(...boxes.map(b => b.v1 - b.v0)), level = boxes.filter(b => b.v - top < tall / 2).length;
      const across = number('lePath', round2(pathNow ? pathNow / k : t.pathFt), () => {}, { min: 0, max: 100, step: 0.5 }), cols = number('leCols', level, () => {}, { min: 1, max: 200, step: 1 });
      const ends = number('leEnd', round2(endNow ? endNow / k : Math.max(t.pathFt, 3)), () => {}, { min: 0, max: 200, step: 0.5 });
      panel.append(h('section.insp-section', { id: 'leTidy' }, h('h3', 'Line up'),
        h('div.le-row', [['u0', 'Left sides'], ['u', 'Middles, side to side'], ['u1', 'Right sides'], ['v0', 'Top ends'], ['v', 'Middles, end to end'], ['v1', 'Bottom ends']].map(([where, title]) =>
          h('button.le-icon', { type: 'button', title, 'aria-label': title, dataset: { align: where }, onclick: () => lineUp(where) }, glyph(where)))),
        h('h3', 'Space'),
        h('div.field-pair', field('Path between (ft)', across), field('Side by side', cols)),
        field('Between rows, end to end (ft)', ends),
        h('div.fix-actions',
          act('leSpread', 'Space them this far apart', 'Side by side, each a path from the last; the first one stays', () => spaceOut('u', +across.value)),
          act('leEven', 'Even out the paths', 'The two outer ones stay; the paths between come out equal', () => spaceOut('u', null)),
          act('leRows', 'Set out in rows', 'So many side by side, then the next row', () => inRows({ columns: +cols.value, pathFt: +across.value, endFt: +ends.value })))));
    }
    const numbered = beds.length > 1 && beds.every(b => /^\d+$/.test(String(b.bed).trim())) && gardens.length === 1;
    panel.append(h('section.insp-section', { id: 'leActions' }, h('h3', one ? 'This space' : 'These spaces'), h('div.fix-actions',
      one || garden ? act('leAdd', garden && beds.length > 1 ? 'Add a bed' : 'Add the next one', 'One step past the end of the row, the same size', () => addNext(garden && beds.length > 1 ? inGarden(garden.id).filter(b => kindOf(b) === kindOf(first)).map(b => b.id) : [first.id])) : null,
      act('leCopy', garden && beds.length > 1 ? 'Copy the garden' : 'Copy', 'Set down beside it (Ctrl+D), or Alt-drag it anywhere', duplicate),
      numbered ? act('leNumber', 'Number in order', 'As they read on the map. Plantings stay with their beds.', numberInOrder) : null,
      !garden && gardens.length === 1 ? act('leWhole', 'Pick the whole garden', `All of ${gardens[0]}`, () => pickGarden(first.gardenId)) : null,
      act('leRemove', 'Remove', plantings ? 'Not while plantings stand here' : 'Off the map and out of the plan (Delete)', () => remove(), '.danger'))));
  }
  /**
   * One group of pots or crates, picked in Edit layout (owner's drawing, Dec 9): a picture of the group as the map stands, its
   * crops in their colours on the map's date; one line of what it comes to; then the settings one to a line, label left and value
   * right, in two groups (what it is; how its rows are set out); then one button and three small ones. "Lines side by side" is
   * asked only of a plain grid: in netted rows it follows from the count and the crates across.
   */
  function crateCard(one, garden, plantings) {
    const e = eng(), cells = M.cellsOf(one.id) || { columns: 1, count: one.count }, layout = one.potLayout || {}, x = M.shapeOf(one.id);
    const [cw] = e.ctDims(e.ctOf(one)), gap = +layout.gapFt || 0, net = +layout.netIn > 0 ? +layout.netIn : 36, aisle = Geo.aisleOf(layout);
    const most = Geo.acrossUnder(net / 12, cw, gap), across = Number.isInteger(layout.across) && layout.across > 0 ? layout.across : 0;
    const wide = across ? across * cw + (across - 1) * gap : 0, over = across && wide * 12 > net + 1e-6, dir = rowsOf(one);
    const word = /pot/i.test(String((e.ctOf(one) || {}).name || '')) ? 'pot' : 'crate';
    const short = shortOf(one), wrap = h('div.crate-card', { id: 'leForm', dataset: { hook: 'net-rows' } });
    if (short.length) wrap.append(h('p.cc-short', { dataset: { hook: 'net-short' }, title: short.map(s => `${s.name} is up to ${plural(s.n, word)} short at its busiest`).join('; ') },
      short.length === 1 ? `${short[0].name} ${num(short[0].n)} short` : `${plural(short.length, 'crop')} short of ${word}s`));
    // the picture: the group's own grid, turned as it stands on the map, each container in the colour of the crop standing in it
    const grid = cells.grid, inUse = new Map();
    if (grid) {
      const seats = M.seatsOf(one.id), standing = (e.bedStatus(one, App.state.date) || {}).crops || [];
      for (const r of standing) for (const i of seats.get(r.planting.id) || []) inUse.set(i, e.cropColor(r.c));
      const k = 1 / Math.max(cells.w, cells.l), W = grid.W, L = grid.L, rot = x ? x.rot : 0, rad = rot * Math.PI / 180;
      const bw = Math.abs(W * Math.cos(rad)) + Math.abs(L * Math.sin(rad)), bl = Math.abs(W * Math.sin(rad)) + Math.abs(L * Math.cos(rad)), pad = Math.max(cells.w, cells.l) * 0.6;
      const svg = s('svg.cc-pic', { viewBox: `${-bw / 2 - pad} ${-bl / 2 - pad} ${bw + 2 * pad} ${bl + 2 * pad}`, role: 'img', 'aria-label': `${plural(cells.count, word)}, ${num(inUse.size)} in use on this date` });
      const g = s('g', { transform: `rotate(${rot})` });
      for (let i = 0; i < cells.count; i++) {
        const [gx, gy] = grid.pos(i), fill = inUse.get(i), r = Math.min(cells.w, cells.l) * 0.12;
        const at = { x: -W / 2 + gx + cells.w * 0.05, y: -L / 2 + gy + cells.l * 0.05, width: cells.w * 0.9, height: cells.l * 0.9, rx: r };
        g.append(cells.round ? s('circle', { cx: at.x + at.width / 2, cy: at.y + at.height / 2, r: at.width / 2, class: fill ? '' : 'free', fill: fill || 'none' }) : s('rect', { ...at, class: fill ? '' : 'free', fill: fill || 'none' }));
      }
      svg.append(g); void k;
      const shape = across && grid.bands > 1 ? `${plural(grid.bands, 'row')} of ${num(grid.across)} across` : `${num(grid.columns)} × ${num(grid.rows)}`;
      wrap.append(h('figure.cc-fig', svg, h('figcaption', h('span', shape), h('span', `${plural(cells.count, word)} · ${num(inUse.size)} in use`))));
    }
    // one setting a line: label at the left, the value at the right, typed in place
    const unit = u => u ? h('i.cc-unit', u) : null;
    const line = (label, control, u, hook) => h('label.cc-line', hook ? { dataset: { hook } } : {}, h('span', label), h('span.cc-val', control, unit(u)));
    const val = (id, value, onset, attrs = {}) => number(id, value, onset, { class: 'cc-in', ...attrs });
    const what = h('div.cc-group',
      h('label.cc-line', h('span', 'Name'), h('span.cc-val', h('input.cc-in.cc-text', { type: 'text', id: 'leBed', value: one.bed, maxLength: 40, onchange: ev => renameBed(one, ev.target.value) }))),
      line('Container', h('select.cc-in', { id: 'leCt', onchange: ev => setGroup(one, { ct: ev.target.value }) }, (plan().containers || []).map(c => h('option', { value: c.id, selected: c.id === one.ct }, c.name)))),
      line('How many', val('leCount', one.count, n => setGroup(one, { count: n }), { min: 1, max: 5000, step: 1, dataset: { hook: 'group-count' } })));
    const F = root.LRFForecast;
    if (F && F.useOfBed && App.setUse) {
      const now = F.useOfBed(e, one).use, words = root.LRFPanels && root.LRFPanels.useWords;
      what.append(h('div.cc-line', { id: 'leUseField' }, h('span', h('label', { for: 'leUse', dataset: { hook: 'use-label' } }, 'Grown for'), words ? UI.help(null, null, words, { label: 'What Grown for means', hook: 'use-help', card: { hook: 'use-help-card' } }) : null),
        h('span.cc-val', h('select.cc-in', { id: 'leUse', dataset: { scope: 'bed', use: now }, onchange: ev => { if (!App.setUse('bed', [one.id], ev.target.value)) refresh(); } },
          h('option', { value: 'commercial', selected: now === 'commercial' }, 'Commercial'), h('option', { value: 'personal', selected: now === 'personal' }, 'Personal use')))));
    }
    const flip = to => { if (to !== dir) setRows(one, to, most, aisle); };
    const seg = h('span.seg.cc-seg', { role: 'group', dataset: { hook: 'rows-run' } },
      ...[['ew', 'E–W', 'East–west'], ['ns', 'N–S', 'North–south']].map(([k, t, full]) => h('button', { type: 'button', title: full, 'aria-label': full, 'aria-pressed': String(dir === k), dataset: { rows: k }, onclick: () => flip(k) }, t)));
    const turn = x && !x.round ? (() => {
      const spin = (d, title, t, dataset) => h('button.cc-spin', { type: 'button', title, 'aria-label': title, dataset, onclick: () => turnTo(x.rot + d * 90) }, t);
      return h('div.cc-line', h('span', 'Turned'), h('span.cc-val', spin(-1, 'Turn 90° to the left', '⟲', { hook: 'turn-left' }), val('leTurn', round2(Geo.turn(x.rot)), n => turnTo(n), { min: 0, max: 360, step: 1 }), unit('°'), spin(1, 'Turn 90° to the right', '⟳', { hook: 'turn-right' })));
    })() : null;
    const rows = h('div.cc-group', h('div.cc-line', h('span', 'Rows run'), seg),
      line('Crates across', val('leAcross', across || null, n => setGroup(one, { across: n != null && n > 0 ? n : 0 }), { min: 0, max: 50, step: 1, placeholder: '—', title: 'Crates under one net; blank for one plain grid', allowBlank: true })),
      across ? null : line('Side by side', val('leColumns', cells.columns, n => setGroup(one, { columns: n }), { min: 1, max: 500, step: 1 })),
      line('Net width', val('leNetIn', net, n => setGroup(one, { netIn: n }), { min: 6, max: 600, step: 1 }), 'in'),
      line('In-row spacing', val('leGap', gap, n => setGroup(one, { gapFt: n }), { min: 0, max: 100, step: 0.25 }), 'ft'),
      line('Aisle', h('select.cc-in', { id: 'leAisle', onchange: ev => setGroup(one, { aisleFt: +ev.target.value }) },
        [1.5, 2, 2.5, 3, 4].concat([1.5, 2, 2.5, 3, 4].includes(aisle) ? [] : [aisle]).sort((a, b) => a - b).map(v => h('option', { value: v, selected: v === aisle }, num(v, 1)))), 'ft'),
      turn);
    wrap.append(what, rows);
    if (over) wrap.append(h('p.cc-note', { dataset: { hook: 'net-over' } }, `${num(across)} across is ${num(wide * 12, 1)}": wider than the ${num(net)}" net.`));
    if (!most) wrap.append(h('p.cc-note', `One ${word} is wider than the ${num(net)}" net.`));
    // the foot: one button, three small ones
    const fit = most ? netFit(one, most, aisle) : null, now = Math.max(1, Math.floor(+one.count || 1));
    const said = fit ? (fit.count === now ? `${num(most)} across, ${num(aisle, 1)} ft aisles: ${plural(now, word)}, as now` : `${num(most)} across, ${num(aisle, 1)} ft aisles: ${num(now)} → ${num(fit.count)} ${word}s`)
      : `${num(most)} across each row, ${num(aisle, 1)} ft aisles`;
    const small = (id, title, glyphText, run, cls = '') => h('button.cc-icon' + cls, { type: 'button', id, title, 'aria-label': title, onclick: run }, glyphText);
    wrap.append(h('div.cc-foot', { id: 'leActions' },
      most ? h('button.btn.cc-main', { type: 'button', id: 'leNetLay', title: said, onclick: () => layUnderNets(one, most, aisle) }, 'Lay out under nets') : h('span'),
      small('leAdd', 'Add the next one', '＋', () => addNext([one.id])),
      small('leCopy', 'Copy (Ctrl+D)', '⧉', duplicate),
      !garden ? small('leWhole', `Pick the whole garden`, '▢', () => pickGarden(one.gardenId)) : null,
      small('leRemove', plantings ? 'Not while plantings stand here' : 'Remove (Delete)', '✕', () => remove(), '.danger')));
    wrap.append(h('p.help.cc-follow', { id: 'leFollow' }, plantings ? `${plural(plantings, 'planting')} this season follow this group: moving and turning change nothing in the plan.` : 'Nothing is planted here this season.'));
    return wrap;
  }
  /** Set a group into rows of `across`, `aisle` apart, as many as its garden's ground holds (or its count, laid out that way). */
  /** keep: a flip of the rows, which keeps the number of containers (review of #282); Lay out under nets fills the ground. */
  function layUnderNets(bed, across, aisle, dirIn, keep = false) {
    const dir = dirIn || rowsOf(bed), layout = { ...(bed.potLayout || {}), across, aisleFt: aisle }, garden = gardenOf(bed), g = M.groundOf(garden);
    delete layout.rows;   // which way rows run is read from the map, never kept (review of #282)
    if (g && !(garden.ground && garden.ground.outline)) {
      // east–west and north–south are the map's, as the buttons say: the group is laid square to its ground, whichever of the two
      // ways of lying on it is nearer the way asked for (review of #282)
      const [cw, cl] = eng().ctDims(eng().ctOf(bed)), ew = dir === 'ew', swap = swapFor(g.rot, dir), gw = +garden.ground.w, gl = +garden.ground.l;
      const fit = Geo.netRowsFit(swap ? gl : gw, swap ? gw : gl, cw, cl, +layout.gapFt || 0, across, aisle), rot = Geo.turn(g.rot + (swap ? 90 : 0));
      if (!(fit.count >= 1)) { App.refuse(`${garden.name}’s ground holds no row of ${num(across)}.`); refresh(); return; }
      const now = Math.max(1, Math.floor(+bed.count || 1));
      if (keep && fit.count < now) { App.refuse(`Rows ${ew ? 'east–west' : 'north–south'}, ${garden.name}’s ground holds ${plural(fit.count, 'crate')} under nets; the group has ${num(now)}: nothing was changed.`); refresh(); return; }
      const count = keep ? now : fit.count;
      const need = peakNeed(bed);
      if (count < need) { App.refuse(`Under nets ${garden.name}’s ground holds ${plural(fit.count, 'crate')}; its plantings stand in ${num(need)} at their busiest: nothing was changed.`); refresh(); return; }
      const grid = Geo.crateGrid({ count, columns: fit.columns, across, cw, cl, gap: +layout.gapFt || 0, aisle }), k = pxPerFt(bed);
      const bad = clash(new Map([[bed.id, { x: g.x, y: g.y, rot, W: grid.W * k, L: grid.L * k }]]));
      if (bad) { App.refuse(`${clashText(bad)} set out that way: nothing was changed.`); refresh(); return; }
      if (!change(`Lay ${describe([bed.id])} out under nets, rows ${ew ? 'east–west' : 'north–south'}`, new Map([[bed.id, { x: g.x, y: g.y, rot, count, potLayout: { ...layout, columns: fit.columns } }]]))) refresh();
      return;
    }
    const count = Math.max(1, Math.floor(+bed.count || 1)), cols = Math.ceil(Math.max(1, (layout.columns || Math.ceil(Math.sqrt(count)))) / across) * across;
    setGroup(bed, { across, aisleFt: aisle, columns: Math.min(count, cols) });
  }
  /**
   * Which way a group's rows run on the map, read from how it stands, never kept: rows run down the group's length, so a group
   * square to its ground (or, without one, to the top of the map) runs north–south, and a quarter turn from that east–west.
   * A turn by ⟲, ⟳ or the box is so always shown as it is (review of #282).
   */
  function rowsOf(bed) {
    const x = M.shapeOf(bed.id), a = x ? Geo.turn(x.rot) % 180 : 0;
    return a > 45 && a < 135 ? 'ew' : 'ns';
  }
  /** Laid square to a ground turned `groundRot`, whether the group lies across it (a quarter turned) to run as `dir` on the map. */
  function swapFor(groundRot, dir) {
    const want = dir === 'ew' ? 90 : 0, off = a => { const d = Math.abs(Geo.turn(a) % 180 - want); return Math.min(d, 180 - d); };
    return off(groundRot + 90) < off(groundRot);
  }
  /** Turn a whole group's rows the other way: over its own rectangle ground it is laid out again; otherwise it turns a quarter about its middle. */
  function setRows(bed, dir, most, aisle) {
    const garden = gardenOf(bed), ground = M.groundOf(garden), layout = bed.potLayout || {};
    if (ground && !(garden.ground && garden.ground.outline) && Number.isInteger(layout.across) && layout.across > 0 && most) { layUnderNets(bed, layout.across, aisle, dir, true); return; }
    const x = M.shapeOf(bed.id);
    if (!x) return;
    const base = ground ? ground.rot : 0, to = base + (swapFor(base, dir) ? 90 : 0), list = shapes([bed.id]), [cx, cy] = middle(list, Geo.upright(x.rot));
    if (!tidy(`Rows of ${describe([bed.id])} ${dir === 'ew' ? 'east–west' : 'north–south'}`, Geo.turnAbout(list, cx, cy, to - x.rot), true, false)) refresh();
  }
  /** The most crates a group's plantings stand in at any one time (a stand kept over several plantings counted once). */
  function peakNeed(bed) {
    const e = eng(), stands = new Map();
    for (const p of e.plantingsIn(bed.id)) {
      const r = e.calc(p);
      if (!r) continue;
      const key = e.standKey(p) || p.id, from = +e.occupancyFrom(p, r), to = e.occupancyThrough(p, r), n = Math.max(1, Math.round(r.len)), had = stands.get(key);
      const end = to === Infinity ? Infinity : +to;
      if (had) { had.from = Math.min(had.from, from); had.to = Math.max(had.to, end); had.n = Math.max(had.n, n); } else stands.set(key, { from, to: end, n });
    }
    const all = [...stands.values()];
    return all.reduce((most, a) => Math.max(most, all.reduce((sum, b) => sum + (b.from <= a.from && a.from <= b.to ? b.n : 0), 0)), 0);
  }
  /** What Lay out under nets would make of a group over its garden's rectangle ground: the count, or null without such a ground. */
  function netFit(bed, across, aisle) {
    const garden = gardenOf(bed);
    const g = M.groundOf(garden);
    if (!g || (garden.ground && garden.ground.outline)) return null;
    const [cw, cl] = eng().ctDims(eng().ctOf(bed));
    const swap = swapFor(g.rot, rowsOf(bed));
    const gw = +garden.ground.w;
    const gl = +garden.ground.l;
    return Geo.netRowsFit(swap ? gl : gw, swap ? gw : gl, cw, cl, +((bed.potLayout || {}).gapFt) || 0, across, aisle);
  }
  /** The crops of a group that, at their busiest, have fewer crates than they need. */
  function shortOf(bed) {
    const seats = M.seatsOf(bed.id), out = new Map();
    for (const p of eng().plantingsIn(bed.id)) {
      const r = eng().calc(p), got = (seats.get(p.id) || []).length, want = r ? Math.max(1, Math.round(r.len)) : 0;
      if (r && want > got) { const name = (r.c && r.c.name) || 'A crop'; out.set(name, Math.max(out.get(name) || 0, want - got)); }   // its worst moment, not a sum over successions (#250 review)
    }
    return [...out].map(([name, n]) => ({ name, n }));
  }
  /** A whole garden's own size: read, typed, cleared; and for a garden of one group of containers, how many its ground holds. */
  function groundPanel(garden, beds) {
    const box = groundBox(garden), k = groundK(garden), w = box.W / k, l = box.L / k, set = box.own, o = set && M.outlineOf(garden) ? garden.ground.outline : null;
    const sec = h('section.insp-section.form', { id: 'leGround' }, h('h3', 'Garden size'),
      h('div.stats.dims', stat('Width (ft)', num(w, 2), 'leGroundW'), stat('Length (ft)', num(l, 2), 'leGroundL'), stat('Area (sq ft)', num(o ? Geo.outlineArea(o) : w * l), 'leGroundA')),
      h('p.help', { dataset: { hook: 'ground-said' } }, set ? 'The garden’s own ground: drag its grips on the map or type a size. Beds, paths and plant counts stay as they are.'
        : 'Measured round its spaces: it has no ground of its own. Type a size or drag a grip on the map to set one.'),
      h('div.field-pair',
        field('Ground width (ft)', number('leGroundWIn', round2(w), n => typeGround(garden, 'w', n), { min: 0.5, max: 5000, dataset: { hook: 'ground-width' } })),
        field('Ground length (ft)', number('leGroundLIn', round2(l), n => typeGround(garden, 'l', n), { min: 0.5, max: 5000, dataset: { hook: 'ground-length' } }))));
    if (o) sec.append(h('p.note', { dataset: { hook: 'outline-sides' } }, `Traced in ${num(o.length)} dots. Sides: ${Geo.outlineSides(o).map(x => num(x, 2)).join(' · ')} ft`));
    const acts = [], tr = act('leTrace', o ? 'Trace it again' : 'Trace its outline…', `Dots on the map where you click, tracing the ${ph()}; click the first to close`, () => startTrace(garden));
    tr.dataset.hook = 'outline-start'; acts.push(tr);
    if (o) { const b = act('leUntrace', 'Back to a rectangle', 'The box round the outline stays its ground', () => { const { outline, ...rect } = garden.ground; change(`${garden.name} back to a rectangle`, new Map(), [{ kind: 'garden', before: garden, after: { ...garden, ground: rect } }]); }); b.dataset.hook = 'outline-clear'; acts.push(b); }
    if (set) { const b = act('leGroundClear', 'Draw round its spaces', 'Clears its ground: the size is read from its spaces again', () => setGround(garden, null, `Draw ${garden.name} round its spaces`)); b.dataset.hook = 'ground-clear'; acts.push(b); }
    const groups = beds.filter(b => kindOf(b) === 'containers'), fit = set && groups.length === 1 ? potsOf(garden, groups[0]) : null;
    if (fit) {
      sec.append(h('p.note', { id: 'leGroundPots', dataset: { hook: 'ground-pots' } }, fit.tooMany ? `Too many to count: a grid of ${num(fit.columns)} × ${num(fit.rows)} places over the ground. Use larger containers or a smaller ground.` : fit.count ? (fit.traced ? `This outline holds ${plural(fit.count, 'pot')} (a grid of ${num(fit.columns)} × ${num(fit.rows)}, the places wholly inside it)` : `This ground holds ${plural(fit.count, 'pot')} (${num(fit.columns)} across × ${num(fit.rows)} down)`) : 'This ground holds none of these containers'));
      const grid = fit.count && !fit.tooMany ? groundGrid(garden, groups[0], fit) : null;
      if (grid && !grid.fits) sec.append(h('p.note', { dataset: { hook: 'ground-fill-no' } }, `${num(fit.count)} would fit, but the group is laid as a rectangle: it would cross the outline`));
      if (grid && grid.fits) {
        const held = eng().plantingsIn(groups[0].id).length, now = Math.max(1, Math.floor(+groups[0].count || 1));
        // what pressing it changes, said before it is pressed: the count now and then, and the plantings that follow the group
        const b = act('leGroundFill', `Set the group to ${num(fit.count)}`, `${num(now)} now, ${num(fit.count)} after, centred in the ground${held ? `. ${plural(held, 'planting')} follow${held === 1 ? 's' : ''} the group and keep${held === 1 ? 's' : ''} its containers where there is room` : ''}`, () => fillGround(garden, groups[0]));
        b.dataset.hook = 'ground-fill'; acts.push(b);
      }
    }
    if (acts.length) sec.append(h('div.fix-actions', acts));
    return sec;
  }
  function panelDraft() {
    if (S.draft.what === 'pots' && !App.shows().crates) S.draft.what = 'beds';
    const D = S.draft, made = drafted(), set = patch => { Object.assign(D, patch); paint(); renderPanel(); };
    // with Crates and containers off (#355) a new garden is of beds only; the container types are kept, not offered
    const kinds = { field: 'Field', tunnel: 'Unheated tunnel', greenhouse: 'Heated greenhouse' }, pots = App.shows().crates ? (plan().containers || []) : [];
    panel.append(head('New ground', 'New garden', () => { S.tool = null; S.draft = null; refresh(); }, 'Leave without making it'),
      h('section.insp-section.form', { id: 'leDraft' },
        field('Name', h('input', { type: 'text', id: 'leName', value: D.name, maxLength: 60, oninput: e => { D.name = e.target.value; } })),
        field('Kind of place', h('select', { id: 'leKind', onchange: e => set({ type: e.target.value }) }, Object.entries(kinds).map(([v, text]) => h('option', { value: v, selected: D.type === v }, text)))),
        pots.length ? h('div.seg', { role: 'group', 'aria-label': 'What stands here' },
          h('button', { type: 'button', id: 'leWhatBeds', 'aria-pressed': String(D.what === 'beds'), onclick: () => set({ what: 'beds' }) }, 'Beds'),
          h('button', { type: 'button', id: 'leWhatPots', 'aria-pressed': String(D.what === 'pots'), onclick: () => set({ what: 'pots' }) }, 'Pots or crates')) : null,
        D.what === 'pots'
          ? field('Kind of container', h('select', { id: 'leNewCt', onchange: e => set({ ct: e.target.value }) }, pots.map(c => h('option', { value: c.id, selected: c.id === D.ct }, c.name))))
          : [h('div.field-pair', field('Bed width (ft)', number('leBedFt', D.bedFt, n => set({ bedFt: clamp(n, 0.5, 30) }), { min: 0.5, max: 30 })), field('Path (ft)', number('lePathFt', D.pathFt, n => set({ pathFt: clamp(n, 0, 50) }), { min: 0, max: 50 }))),
            h('div.field', h('span', 'Beds run'), h('div.seg', { role: 'group', 'aria-label': 'Which way the beds run' },
              h('button', { type: 'button', id: 'leRunLong', 'aria-pressed': String(D.runs === 'long'), onclick: () => set({ runs: 'long' }) }, 'The long way'),
              h('button', { type: 'button', id: 'leRunShort', 'aria-pressed': String(D.runs === 'short'), onclick: () => set({ runs: 'short' }) }, 'The short way')))],
        h('p.le-made' + (made.on || !made.beds.length ? '.bad' : ''), { id: 'leMade' }, made.on ? `This block lies on ${made.on}. Draw it on open ground.` : made.text),
        h('div.dialog-actions',
          h('button.btn', { type: 'button', id: 'leCancel', onclick: () => { S.tool = null; S.draft = null; refresh(); } }, 'Cancel'),
          h('button.btn.primary', { type: 'button', id: 'leCreate', disabled: !made.beds.length || !!made.on, onclick: createGarden }, D.what === 'pots' ? 'Make the garden' : `Make ${made.beds.length ? plural(made.beds.length, 'bed') : 'the garden'}`)),
        h('p.help', 'Drag on the map again to draw the block afresh. Once made it is picked, ready to move or turn.')));
  }
  function panelTape() {
    const t = S.tape, real = h('input', { type: 'number', id: 'leReal', min: 0.1, step: 0.5, placeholder: 'feet', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); setScale(e.target.value); } } });
    panel.append(head(`The ${ph()}`, 'Measure', () => setTool('tape'), 'Stop measuring'),
      h('section.insp-section', t ? [h('div.stats', stat('This line', feetBetween(t), 'leMeasured'), stat('Scale', `${num(M.feetPerPx(), 3)} ft a pixel`)),
        h('p.help', 'Drag again to measure something else.')] : h('p.note', `Drag between two points on the map. The distance is read in feet from the ${ph()}’s scale.`)),
      t ? h('section.insp-section.form', { id: 'leScale' }, h('h3', `Set the ${ph()}’s scale`),
        h('p.note', 'If you know what this line really measures (a house, a bed you have taped), type it. Every space is then drawn to that scale.'),
        field('This line is really (ft)', real),
        h('button.btn', { type: 'button', id: 'leSetScale', onclick: () => setScale(real.value) }, 'Set the scale'),
        h('p.help', `Spaces keep their middles on the ${ph()} and change size about them. One Undo puts the scale back.`)) : null);
  }

  // ── the list of gardens on the left ──
  function renderSide() {
    if (!side) return;
    const focused = document.activeElement && side.contains(document.activeElement) ? document.activeElement.id : '';
    clear(side);
    if (!S.on) return;
    const list = h('div.le-list', { id: 'leList' }), picked = new Set(S.picked);
    const gardens = [...plan().gardens].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(String(b.name)));
    for (const g of gardens) {
      const own = inGarden(g.id);
      if (!own.length) continue;
      const soil = own.filter(b => kindOf(b) === 'bed'), towers = own.filter(b => kindOf(b) === 'tower'), pots = own.filter(b => kindOf(b) === 'containers');
      const uniform = soil.length && soil.every(b => +b.w === +soil[0].w && +b.l === +soil[0].l);
      const what = [soil.length ? `${plural(soil.length, 'bed')}${uniform ? ` · ${num(soil[0].w, 2)} × ${num(soil[0].l, 1)} ft` : ''}` : '', towers.length ? plural(towers.length, 'tower') : '', pots.length ? plural(pots.reduce((n, b) => n + (+b.count || 0), 0), 'container') : ''].filter(Boolean).join(' · ');
      const n = own.filter(b => picked.has(b.id)).length, loose = own.some(b => !(M.shapeOf(b.id) || {}).placed);
      list.append(h('button.le-garden' + (n === own.length ? '.on' : n ? '.part' : ''), { type: 'button', dataset: { garden: g.id }, title: `Pick all of ${g.name} and bring it into view`,
        onclick: e => { pickGarden(g.id, { add: e.shiftKey }); M.fitSpaces(S.picked, true); } },
        h('b', g.name), h('small', what + (loose ? ` · not on the ${ph()} yet` : ''))));
    }
    side.append(h('header', h('h2', 'Layout'), h('p.le-lead', 'The ground itself: where each bed lies and what it measures.')),
      h('div.le-tools',
        h('button.le-tool', { type: 'button', id: 'leNew', 'aria-pressed': String(S.tool === 'block'), onclick: () => setTool('block') }, h('b', 'New garden…'), h('small', 'Drag a block on the map; beds fill it')),
        h('button.le-tool', { type: 'button', id: 'leTape', 'aria-pressed': String(S.tool === 'tape'), onclick: () => setTool('tape') }, h('b', 'Measure…'), h('small', `A distance on the ${ph()}, and its scale`))),
      topsPart() || '',   // null with no soil bed, which a plain append writes out as a word
      h('p.lib-meta', 'Gardens'), list,
      h('p.lib-hint', 'Click a garden to pick all of it. Shift-click adds another.'));
    // what is picked is kept in sight in the list, as it is on the map
    const on = list.querySelector('.le-garden.on, .le-garden.part');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    const again = focused && $(focused);
    if (again && again !== document.activeElement) again.focus();
  }
  function renderPill() {
    if (!pill) return;
    const hint = pill.querySelector('.help-btn[aria-expanded="true"]');
    if (hint) hint.click();   // its hint goes with the bar it was opened from
    pill.hidden = !S.on;
    if (!S.on) return;
    const text = S.tool === 'block' ? (S.draft ? 'Name the new garden on the right, or drag again' : 'Drag a block where the new garden goes') : S.tool === 'tape' ? 'Drag between two points to measure' : S.tool === 'outline' ? 'Click to drop dots; click the first one to close' : S.picked.length ? `${describe(S.picked)} picked` : 'Click a bed, or a garden’s name';
    clear(pill).append(h('b', 'Editing the layout'), h('span', { id: 'lePillText' }, text), ...farmLine(), h('button.btn.primary', { type: 'button', id: 'leDone', onclick: () => close(true) }, 'Done'));
  }
  /** With the card tried and nothing picked there is no side panel: the farm's ground stands on one line in this bar, and how it
   *  works and the photo's scale behind a "?" here (#130). Off, nothing. */
  function farmLine() {
    if (!(root.LRFCard && root.LRFCard.on()) || boxes()) return [];
    const beds = M.spaces().map(bedOf).filter(Boolean), ground = beds.filter(b => kindOf(b) === 'bed').reduce((n, b) => n + (+b.w || 0) * (+b.l || 0), 0), gardens = new Set(beds.map(b => b.gardenId)).size;
    const tape = h('button.btn.small', { type: 'button', dataset: { hook: 'layout-tape' }, onclick: () => setTool('tape') }, 'Measure a distance, or set the scale…');
    const help = UI.help('Plantings stay with their beds. Every change is one Undo (Ctrl+Z).', null, [
        ['Click', 'a bed to pick it; a garden’s name for all of it'], ['Shift', 'click to pick more; drag to pick a box'],
        ['Drag', 'what is picked to move it. It lines up with its neighbours and keeps their path'], ['Handles', 'an end or a side changes the real size; the round one turns'],
        ['Arrows', 'nudge half a foot (Shift 5 ft, Alt a tenth)'], ['Alt', 'drag to leave it and move a copy'], ['Ctrl', 'drag freely, with no lining up'],
        [`The ${ph()}`, `One pixel of the ${ph()} is ${num(M.feetPerPx(), 3)} ft.`], ['Measure', tape]], { id: 'leHelp', label: 'How Edit layout works', hook: 'layout-help', card: { hook: 'layout-help-card' } });
    // the bar stands at the map's foot: its hint opens above it, inside the window
    help.addEventListener('click', () => {
      const box = $('leHelpCard'), r = help.getBoundingClientRect();
      if (!box) return;
      box.style.maxHeight = Math.round(Math.max(120, r.top - 24)) + 'px';
      box.style.top = Math.round(Math.max(12, r.top - 6 - box.offsetHeight)) + 'px';
    });
    return [h('span.le-figs', { dataset: { hook: 'layout-figures' } }, `${plural(gardens, 'garden')} · ${plural(beds.length, 'growing space')} · ${num(ground)} sq ft of beds`), help];
  }
  /** Whether Edit layout has boxes to show: a space picked, a new garden drawn, a distance measured. */
  const boxes = () => !!(S.on && (S.picked.length || S.tool || S.draft));
  function refresh() {
    document.body.dataset.leTool = S.tool || '';
    if (ghosts && ghosts.parentNode !== $('mapOver')) $('mapOver').append(ghosts);   // the map clears its overlays when it is drawn again
    if (button) button.title = `Move, size, add and remove beds and gardens; measure; set the ${ph()}’s scale. Plantings stay with their beds.`;
    paint(); renderPanel(); renderSide(); renderPill();
    if (root.LRFCard && root.LRFCard.on()) root.LRFCard.layout();   // with the card tried, its boxes stand in the card (#130)
  }

  // ── start ──
  function init() {
    const svg = $('map'), tools = document.querySelector('.map-tools');
    button = h('button.tool-btn', { type: 'button', id: 'mapEditToggle', 'aria-pressed': 'false', title: `Move, size, add and remove beds and gardens; measure; set the ${ph()}’s scale. Plantings stay with their beds.`, onclick: () => (S.on ? close() : open()) }, 'Edit layout');
    tools.prepend(button);
    layer = s('g', { id: 'mapEdit' }); svg.append(layer);
    ghosts = s('g.le-ghosts'); $('mapOver').append(ghosts);
    read = h('div.tip.le-read', { hidden: true }); pill = h('div.le-pill', { id: 'lePill', hidden: true });
    $('mapView').append(read, pill);
    side = h('div', { id: 'layoutSide' }); document.querySelector('.library').append(side);
    panel = h('div.inspector-body', { id: 'layoutPanel' }); document.querySelector('.inspector').append(panel);
    svg.addEventListener('pointerdown', down, true);
    svg.addEventListener('dblclick', e => {   // a double click on a bed picks its whole garden
      const bedEl = S.on && !S.tool && e.target.closest && e.target.closest('#mapBeds [data-bed]');
      if (!bedEl) return;
      e.stopImmediatePropagation(); pickGarden(bedOf(bedEl.dataset.bed).gardenId);
    }, true);
    // which space is under the pointer, and what it measures: read before anything is picked
    svg.addEventListener('pointermove', e => {
      if (S.on && S.tool === 'outline' && S.trace && !S.drag) { S.trace.hover = world(e); paint(); return; }
      if (!S.on || S.drag || S.tool || e.buttons) return;
      const el = e.target.closest && e.target.closest('#mapBeds [data-bed]'), bed = el && bedOf(el.dataset.bed);
      if (!bed) { hush(); return; }
      const n = eng().plantingsIn(bed.id).length;
      say(e, [h('strong', `${gardenOf(bed).name || 'Garden'} · ${nameOf(bed)}`), h('small', `${sizeText(bed)}${n ? ` · ${plural(n, 'planting')} this season` : ' · nothing planted'}`)]);
    });
    svg.addEventListener('pointerleave', hush);
    root.addEventListener('keydown', key, true);
    root.addEventListener('keyup', key, true);
    M.watch((what, detail) => {
      if (!S.on) return;
      if (what === 'tap') tapped(detail);
      else if (what === 'build') { const known = new Set(M.spaces()); S.picked = S.picked.filter(id => known.has(id)); $('mapOver').append(ghosts); if (S.nudge) { clearTimeout(S.nudge.timer); S.nudge = null; } refresh(); }
      else if (what === 'view') paint();
    });
    // leaving the map, or picking a planting or a crop from elsewhere, ends the editing
    App.on('view', () => { if (S.on && App.state.view !== 'map') close(); });
    App.on('sel', () => { if (S.on && App.state.sel) close(); });
    App.on('armed', () => { if (S.on && App.state.armed) close(); });
    // Two rows of Loose ends open a list in a side panel (the ground's, and the plantings with no bed); while the layout is edited those
    // panels are the layout's own. So a press on its button leaves the layout first: what it opens is then there to see. (In the
    // capture phase, to run ahead of the button's own listener, wherever in it the press lands.)
    $('settleBadge').addEventListener('click', () => { if (S.on) close(); }, true);
  }
  init();

  root.LRFMapEdit = { open, close, on: () => S.on, boxes, redrawBar: () => renderPill(), picked: () => [...S.picked], pick, pickGarden, tool: () => S.tool, setTool, draft: () => S.draft, drafted, typical, addNext, remove, duplicate, lineUp, spaceOut, inRows, numberInOrder, resize, setTop, setFarmTop, turnTo, drawAt, setScale, setMedia, clash };
})(window);
