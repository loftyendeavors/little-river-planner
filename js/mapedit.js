/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — editing the layout of the farm.
 *
 * "Edit layout" is a drawing of the ground. Nothing here plans a crop: plantings stay with their beds, and nothing in the plan changes until
 * Save. Every change goes to a draft (js/layoutdraft.js), which the ground is drawn from while the page is open (js/map.js, lock); Save puts
 * the difference into the plan as one step with one Undo, and Cancel leaves the plan as it was.
 *
 *   press a bed to pick it · Shift-click picks more · Shift-drag picks a box · a garden's name picks all of it
 *   drag what is picked to move it · Alt-drag leaves it and moves a copy · arrow keys nudge half a foot
 *   one bed picked: drag an end or a side to change its real length or width · the round handle turns
 *   a whole garden picked: its side adds beds or takes them out, its foot makes them longer
 *   Odd shape: eight grips set the garden's own ground in real feet (Shift on a corner fits the drawing to the photo instead)
 *
 * Guard rails, not flags: a change that would lay one space on top of another does not happen (an overlap that came with the plan may stay),
 * a bed with a crop that is sown stays until its last pick, and a bed cannot be made shorter than what is planted in it (that one is the
 * planner's own rule, in rails.js).
 *
 * Everything is worked out in the beds' own lines, not the photo's: see mapgeo.js. This file is what is picked, the handles, the guide lines
 * and the changes; the keys and figures round the ground are js/layoutpanel.js, and a new garden is js/gardenmaker.js.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, Lib = root.LRFLibrary, E = root.LRFEngine, M = root.LRFMap, Geo = root.LRFMapGeo, BL = root.LRFBedLines, Draft = root.LRFLayoutDraft, Block = root.LRFGardenBlock;
  const { h, s, clear, num, toast } = UI;
  const $ = UI.$;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const round2 = n => Math.round(n * 100) / 100;
  /** What the drawing lies on, for the words: the farm photo, or just the map when there is no photo. */
  const ph = () => (App.state.mapImageUrl ? 'photo' : 'map');

  // on: the page is open. draft, now: the layout as it is wanted, and what that comes to (workOut). past, ahead: the steps taken here, for Undo
  // and Redo. notes: what a change on another device left out of the draft.
  // picked: ids of the spaces picked, the first being the one the others are lined up to. tool: null | 'make' | 'tape' | 'outline'.
  // odd: the garden picked shows its own ground, with its grips. drag: the gesture in hand. tape: a measured line.
  // propose: a length offered and not yet set ({ l, why, ids }), when the layout is opened from a fix that wants beds another length
  const S = { on: false, draft: null, now: null, past: [], ahead: [], notes: [], picked: [], tool: null, odd: false, drag: null, tape: null, nudge: null, propose: null, returnBed: null, returnPlanting: null, returnView: null };
  let layer = null, ghosts = null, read = null;

  // ── the draft ──
  const still = () => ({ plan: App.state.plan, engine: App.state.engine, held: [], ask: [], moved: [], gone: [], over: [], ops: [], lines: [], refused: '', no: null });
  /** What a draft comes to: the plan and its engine to draw, the lines of what is changed, the step a save would make, and why it can't be. */
  function workOut(draft) {
    const own = App.state.engine, x = Draft.settle(draft, own, { today: E.today(), lib: Lib }), ops = Draft.step(draft.base, x.plan);
    if (!ops.length && !x.held.length && !x.ask.length) return still();
    const got = ops.length ? App.judge(ops, { ask: true }) : { engine: own };
    if (got.refused) return { ...still(), refused: got.refused, no: got.no || null };
    return { ...x, plan: got.engine.plan, engine: got.engine, ops, lines: Draft.lines(draft, x, { was: own, now: got.engine }), refused: '', no: null };
  }
  const waiting = () => S.on && S.now.lines.length > 0;
  const making = () => S.on && S.tool === 'make' && root.LRFGardenMaker.waiting();
  function take(draft, now = workOut(draft)) {
    S.draft = draft;
    S.now = now;
    M.redraw();   // drawn, and the page round it with it (the watch below)
    App.emit('layout');
  }
  /** A draft with nothing changed, from the plan as it is. */
  function begin() {
    Object.assign(S, { past: [], ahead: [], notes: [] });
    take(Draft.start(App.state.plan), still());
  }
  /**
   * One step on the draft, or a refusal said with nothing changed. The planner's own guard rails judge it, as they will the save.
   * back: it puts something back where it was, so what has been moved there since is looked for too.
   */
  function put(label, draft, back = false) {
    const now = workOut(draft);
    if (now.refused) return App.refuse(now.refused);
    const on = back ? Draft.clashes(S.now.engine, now.engine) : [];
    if (on.length) return App.refuse(`${(now.plan.gardens.find(g => g.id === on[0]) || {}).name || 'That garden'} would lie on what has been moved there since. Undo that first.`);
    S.past.push({ label, draft: S.draft });
    if (S.past.length > 100) S.past.shift();
    S.ahead = [];
    S.notes = [];
    take(draft, now);
    return true;
  }
  const commit = (label, ops) => ops.length > 0 && put(label, Draft.apply(S.draft, ops));
  /** Undo and Redo of the steps taken here. False where there is none: then they are the plan's. */
  function goBack(from, to) {
    settleNudge();
    const step = S.on && from.pop();
    if (!step) return false;
    to.push({ label: step.label, draft: S.draft });
    take(step.draft);
    return true;
  }
  /** One line of what is changed, taken back by itself. */
  const revert = key => put('Take back a change', Draft.revert(S.draft, key), true);
  /** The plan has changed underneath, on another device or by an Undo: the draft goes on from it, and what can no longer stand is left out and said. */
  function follow(now) {
    const { draft, lost } = Draft.rebase(S.draft, now), notes = lost.map(x => `${x.name} was taken out of the plan meanwhile, so your change to it is left out.`), tried = new Set();
    let on = draft, x = workOut(on);
    for (;;) {
      const at = x.no && x.no.p && App.state.engine.bedOf(x.no.p.bedId), bad = x.refused ? [at && at.gardenId] : Draft.clashes(App.state.engine, x.engine);
      const id = bad.find(g => g && !tried.has(g) && now.gardens.some(o => o.id === g));
      if (!id) break;
      tried.add(id);
      on = Draft.revert(on, `${id}|lie`);
      x = workOut(on);
      notes.push(`${now.gardens.find(g => g.id === id).name} was changed in the plan meanwhile, and your change to where it lies no longer fits. It is left out.`);
    }
    const older = list => list.map(step => ({ ...step, draft: Draft.rebase(step.draft, now).draft }));
    Object.assign(S, { past: older(S.past), ahead: older(S.ahead) });
    if (x.refused) {   // nothing of it can stand on the new plan
      on = Draft.start(now);
      x = still();
      notes.push('The plan was changed meanwhile, and your changes no longer fit it. They are left out.');
    }
    S.notes = notes.length ? notes : S.notes;
    take(on, x);
  }
  const counted = () => S.now.lines.filter(l => l.counts);
  /** Everything that waits, into the plan as one step. quiet: the page round it says so itself. */
  function save({ quiet } = {}) {
    settleNudge();
    const lines = counted(), { ops, engine, held, ask } = S.now;
    if (!lines.length) return false;
    const on = Draft.clashes(App.state.engine, engine);
    if (on.length) return App.refuse(`${(plan().gardens.find(g => g.id === on[0]) || {}).name || 'A garden'} lies on another space. Move it to open ground first.`);
    const words = root.LRFLayoutPanel.say, stay = [...held, ...ask].flatMap(x => x.ids), many = lines.length > 1;
    S.saving = true;
    const done = App.commit(many ? `Layout: ${lines.length} changes` : words(lines[0]).title, ops);
    S.saving = false;
    if (!done) return false;
    begin();
    if (!quiet) toast(`${many ? `${lines.length} changes saved` : 'Saved'}.${stay.length ? ` ${root.LRFLayoutPanel.named(stay)} ${stay.length === 1 ? 'stays' : 'stay'}.` : ''}`, { label: 'Undo', run: App.undo });
    return true;
  }
  /** Everything that waits, let go. The plan never knew of it. */
  function drop() {
    dropDrag();
    const was = S.draft, past = S.past, n = S.now.lines.length;
    if (!n) return;
    begin();
    toast(n === 1 ? 'Your change is dropped.' : `Your ${n} changes are dropped.`, { label: 'Undo', run: () => {
      if (!S.on || waiting()) return;
      S.past = past;
      S.draft = was;
      follow(App.state.plan);
    } });
  }
  let next = [], asking = false;
  /** Going elsewhere with changes waiting asks once, whatever was pressed. True: what comes next waits for the answer. */
  function askFirst(go) {
    const Maker = root.LRFGardenMaker;
    if (S.on) settleNudge();   // arrow presses a moment ago wait to be saved like any other change
    if (!S.on || !(waiting() || making())) return false;
    next.push(go);
    if (asking) return true;
    asking = true;
    root.LRFLayoutPanel.askLeave().then(how => {
      asking = false;
      const then = next;
      next = [];
      if (how === 'stay' || (how === 'save' && !((!Maker.waiting() || Maker.keep()) && (!counted().length || save())))) {
        Maker.stays();
        return;
      }
      Maker.stop();
      S.tool = null;
      begin();   // nothing waits any more, so what comes next goes ahead
      for (const act of then) act();
    });
    return true;
  }

  /** To another page: asked first where something waits. */
  const leave = go => {
    if (!askFirst(go)) go();
  };

  // ── the plan, read as ground: while the page is open, the draft's ──
  const plan = () => (S.on ? S.now.plan : App.state.plan), eng = () => (S.on ? S.now.engine : App.state.engine);
  const bedOf = id => eng().bedOf(id);
  const gardenOf = bed => eng().gardenOf(bed) || {};
  const kindOf = bed => eng().spaceKind(bed);
  const { scaleOf } = Draft;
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
  /** A space where it lies, also one that is not drawn because what it holds is switched off. */
  const shapeOfAny = id => M.shapeOf(id) || Draft.shape(eng(), bedOf(id));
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
      if (x) out.set(b.id, carriedAlong(x, before.get(ref), after.get(ref)));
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
  const carriedAlong = (box, b, a) => { const by = (a.rot ?? b.rot) - b.rot, [rx, ry] = Geo.outOf(by, box.x - b.x, box.y - b.y); return { ...box, x: a.x + rx, y: a.y + ry, rot: Geo.turn((box.rot || 0) + by) }; };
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
    const shape = carriedAlong(g, before.get(id), after.get(id));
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
  /** The one grid, centred in the ground, a group set to the count its ground holds is drawn as; and whether a traced outline holds it wholly. */
  function groundGrid(garden, bed, fit) {
    const g = M.groundOf(garden), k = pxPerFt(bed), rows = fit.traced ? Math.ceil(fit.count / fit.columns) : fit.rows;
    if (!g) return { shape: null, rows, fits: true };
    const grid = Geo.crateGrid({ count: fit.count, columns: fit.columns, across: fit.across, cw: fit.cw, cl: fit.cl, gap: fit.gap, aisle: fit.aisle });
    const shape = { x: g.x, y: g.y, rot: g.rot, W: grid.W * k, L: (rows * fit.cl + (rows - 1) * fit.gap) * k };
    const on = fit.traced && M.outlineOf(garden);
    return { shape, rows, fits: !on || Geo.outlineHoldsShape(on, Geo.corners(shape)) };
  }
  /** Set a group to as many containers as its garden's ground holds, centred in the ground at its turn: one step, asked for, never by itself. */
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
  /** The bed the farm has most of, and the path it mostly keeps: what a new garden starts from. */
  function typical() {
    const sizes = new Map(), paths = new Map(), count = (m, v, n) => m.set(v, (m.get(v) || 0) + n);
    for (const g of plan().gardens) {
      const own = inGarden(g.id).filter(b => kindOf(b) === 'bed');
      for (const b of own) {
        count(sizes, `${+b.w} ${+b.l}`, 1);
      }
      if (own.length < 2) continue;
      // the path is the narrower of the strips a garden keeps: side by side, or end to end where its beds lie that way
      const lie = shapes(own.map(b => b.id)), frame = Geo.frameOf(lie), k = pxPerFt(own[0]), boxes = lie.map(x => Geo.box(x, frame));
      const gaps = [...Geo.pathsOf(boxes, 'u', 12 * k).slice(0, 1), ...Geo.pathsOf(boxes, 'v', 12 * k).slice(0, 1)].map(gap => Math.round(gap / k * 2) / 2).filter(ft => ft > 0);
      if (gaps.length) count(paths, Math.min(...gaps), own.length);
    }
    const top = (m, d) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0] || d, [bedFt, longFt] = top(sizes, '2.5 50').split(' ').map(Number);
    return { bedFt, longFt, pathFt: top(paths, 1.5) };
  }

  // ── guard rails ──
  /**
   * Would this change lay a space on top of another? after: Map id -> shape as it would be drawn. Returns the first
   * clash as { id, on } or null. Spaces that already overlapped are left alone, and so are spaces moving together. reshaped: the spaces of a
   * whole garden are set out anew, and stay on its own ground.
   */
  function clash(after, together = true, copy = false, reshaped = false) {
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
      const whole = !reshaped && (!copy || after.size > 1) && ratios.length > 0 && ratios.every(Boolean) && ratios.flat().every(r => Math.abs(r - ratios[0][0]) < 1e-6);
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

  // ── changes, each one step on the draft ──
  const spot = (x, y, rot) => ({ x: round2(x), y: round2(y), rot: round2(Geo.turn(rot || 0)) });
  /** Move, turn, size or rename spaces. changes: Map id -> { x?, y?, rot?, and any bed field }. */
  function change(label, changes, more = []) {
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
    return commit(label, ops);
  }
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
    if (!made.length || !commit(whole ? `Copy ${whole.name}` : `Copy ${describe(ids)}`, ops)) return false;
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
    if (commit(`Add ${nameOf(after)} to ${gardenOf(last).name}`, [{ kind: 'bed', before: null, after }])) pick([after.id]);
  }
  /** Spaces to be taken out. What stands in each says whether it goes, stays, or has to be asked about (js/layoutdraft.js, settle). */
  function remove(ids = S.picked) {
    const beds = ids.map(bedOf).filter(Boolean);
    if (!beds.length) return false;
    return put(`Take out ${describe(ids)}`, Draft.takeOut(S.draft, beds.map(b => b.id)));
  }
  const keepBeds = ids => put('Keep the beds', Draft.putBack(S.draft, ids), true);
  const moveThem = gardenId => put('Move them there', Draft.moveThem(S.draft, gardenId));

  // ── a whole garden by its figures ──
  /** A garden's spaces of the kind its first one is, in their order, with those to be taken out: { id, bed, at, out }. */
  function rowOf(garden) {
    const beds = S.draft.want.beds.filter(b => b.gardenId === garden.id && b.active !== false && !eng().isPool(b)), kind = beds.length && kindOf(beds[0]), mine = beds.filter(b => kindOf(b) === kind);
    const at = new Map(mine.map(b => [b.id, M.shapeOf(b.id) || Draft.shape(eng(), b)])), placed = mine.filter(b => at.get(b.id));
    const numbered = placed.every(b => /^\d+$/.test(String(b.bed).trim()));
    const order = numbered ? [...placed].sort((a, b) => +a.bed - +b.bed) : Geo.reading(placed.map(b => at.get(b.id))).map(x => placed.find(b => b.id === x.id));
    return order.map(b => ({ id: b.id, bed: b, at: at.get(b.id), out: S.draft.out.includes(b.id) }));
  }
  /** The spaces that would follow a garden's last one, `more` of them, a step on each; bad: what the first that finds no room would lie on. */
  function further(garden, row, more) {
    const lined = row.map(x => x.at), made = [], path = typical().pathFt * pxPerFt(row[0].bed), standing = allPlacedShapes(), slack = 0.15 / M.feetPerPx();
    while (made.length < more) {
      const shape = { ...lined[lined.length - 1], id: 'new', ...Geo.nextInRow(lined, path) }, on = standing.find(x => Geo.overlaps(shape, x, slack)), out = groundHit(shape, garden.id, null);
      if (on || out) return { made, bad: out || { on: on.id } };
      lined.push(shape);
      made.push(shape);
    }
    return { made, bad: null };
  }
  /** So many beds: the last ones go, or the ones taken out come back, and more are set a step on from the last. */
  function setCount(garden, n) {
    const row = rowOf(garden), live = row.filter(x => !x.out), { least, most } = Block.LIMITS.beds, want = Math.round(n);
    if (!live.length || want === live.length) return false;
    if (!(want >= least && want <= most)) {
      App.refuse(Block.limit('beds'));
      refresh();
      return false;
    }
    const last = row[row.length - 1].bed, label = `${garden.name}: ${plural(want, WORD[kindOf(last)].toLowerCase())}`;
    if (want < live.length) return put(label, Draft.takeOut(S.draft, live.slice(want).map(x => x.id)));
    const back = row.filter(x => x.out).slice(0, want - live.length), { made, bad } = further(garden, row, want - live.length - back.length);
    const names = Geo.nextNames(S.draft.want.beds.filter(b => b.gardenId === garden.id).map(b => String(b.bed)), made.length + 1, String(last.bed));
    if (bad) return App.refuse(`${clashText({ ...bad, name: nameOf({ ...last, bed: names[made.length] }) })}: nothing was changed.`);
    const ops = made.map((x, i) => ({ kind: 'bed', before: null, after: { ...last, id: App.uid(), bed: names[i], px: spot(x.x, x.y, x.rot), orient: orient(x.rot) } }));
    if (!put(label, Draft.apply(back.length ? Draft.putBack(S.draft, back.map(x => x.id)) : S.draft, ops), back.length > 0)) return false;
    pickGarden(garden.id);
    return true;
  }
  /** Another width, length or path for all of a garden's beds, in feet. Its first bed keeps its corner and the paths stay as they are. */
  function setRow(garden, to) {
    const beds = inGarden(garden.id).filter(b => kindOf(b) === 'bed'), k = beds.length && pxPerFt(beds[0]), lie = shapes(beds.map(b => b.id)), wrong = Object.keys(to).find(f => !(to[f] >= Block.LIMITS[f].least && to[f] <= Block.LIMITS[f].most));
    if (!beds.length) return false;
    if (wrong) {
      App.refuse(Block.limit(wrong));
      refresh();
      return false;
    }
    const px = Object.fromEntries(Object.entries(to).map(([f, ft]) => [f, ft * k])), at = Block.set(lie, px, rowOf(garden)[0].id), after = new Map(lie.map(x => [x.id, { ...x, ...at.get(x.id) }])), bad = clash(after, false, false, true);
    if (bad) {
      App.refuse(`${clashText(bad)}: nothing was changed.`);
      refresh();
      return false;
    }
    const said = to.path != null ? `${Block.feet(to.path)} paths` : to.w != null ? `beds ${Block.feet(to.w)} wide` : `beds ${Block.feet(to.l)} long`, { path, ...size } = to;
    const done = change(`${garden.name}: ${said}`, new Map([...after].map(([id, x]) => [id, { x: x.x, y: x.y, rot: x.rot, ...size }])));
    if (!done) refresh();
    return done;
  }
  /** The path a garden keeps between its beds, in feet: { ft } where all are one, { mixed: true } where they aren't, null where there is none. */
  function pathOf(garden) {
    const beds = inGarden(garden.id).filter(b => kindOf(b) === 'bed'), k = beds.length && pxPerFt(beds[0]), all = [...new Set(Block.paths(shapes(beds.map(b => b.id))).map(p => Math.round(p / k * 48) / 48))];
    return !all.length ? null : all.length === 1 ? { ft: all[0] } : { mixed: true };
  }
  /** Do its beds stand in one line, side by side? Then its side and its foot can be pulled. */
  function inLine(garden) {
    const row = rowOf(garden).map(x => x.at), frame = row.length && row[0].rot;
    return row.length > 1 && !row[0].round && Block.paths(row).length === row.length - 1 && row.every(x => Geo.offAxis(x.rot, frame) < 1 && Math.abs(Geo.into(frame, x.x - row[0].x, x.y - row[0].y)[1]) < x.L / 4);
  }
  const bedSize = ({ w, l }) => `${num(w * 12, 1)} in by ${num(l, 2)} ft`;
  const sizeText = bed => kindOf(bed) === 'bed' ? bedSize(bed) : kindOf(bed) === 'containers' ? plural(+bed.count || 0, 'container') : plural(eng().capOf(bed), 'site');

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
    if (!wholeGarden()) S.odd = false;
    refresh();
  }
  const pickGarden = (gardenId, how) => pick(inGarden(gardenId).map(b => b.id), how);
  /** Odd shape: the garden picked shows its own ground, with the grips that size and trace it. */
  function setOdd(on) {
    S.odd = on;
    S.dot = null;
    refresh();
  }

  // ── on and off ──
  function open(focus = {}) {
    if (document.body.classList.contains('phone')) root.LRFSowView.leavePhone();   // beds are drawn on the full planner's page
    const view = App.state.view;
    if (!S.on) {
      const returnPlanting = focus.returnToPlanting || null;
      Object.assign(S, { on: true, draft: Draft.start(App.state.plan), now: still(), past: [], ahead: [], notes: [], picked: [], tool: null, odd: false, tape: null, returnPlanting, returnView: view,
        returnBed: focus.returnToBed ? focus.bedId : returnPlanting ? (focus.bedId || (eng().planting(returnPlanting) || {}).bedId || true) : null });
      App.arm(null);
      App.select(null);   // with the page already on: what is being settled bed by bed goes on once it closes (js/card.js)
      document.body.dataset.layout = 'on';
      S.opening = true;
      App.setView('map');   // the ground comes, and the Map's own page goes while it is edited (js/mappage.js)
      S.opening = false;
      root.LRFLayoutPanel.open();
      M.lock(true, () => S.now, () => boxes);
      App.onLeave(askFirst);
    } else if (focus.returnToPlanting) {
      S.returnPlanting = focus.returnToPlanting;
      if (!S.returnBed) S.returnBed = focus.bedId || (eng().planting(focus.returnToPlanting) || {}).bedId || true;
    }
    if (focus.bedIds && focus.bedIds.some(id => bedOf(id))) {
      // several beds at once, and perhaps a length for them: offered in the length field, and set only when the grower sets it
      pick(focus.bedIds);
      const l = focus.propose && +focus.propose.l;
      if (l > 0 && S.picked.length) {
        S.propose = { l, why: String(focus.propose.why || ''), ids: S.picked.slice() };
        refresh();
      }
      M.fitSpaces(S.picked, true);
      if (S.propose && !focus.field) focus = { ...focus, field: 'fLayL' };
    } else if (focus.bedId && bedOf(focus.bedId)) {
      pick([focus.bedId]);
      M.fitSpaces(inGarden(bedOf(focus.bedId).gardenId).map(b => b.id), true);
    } else refresh();
    if (focus.make) setTool('make');
    App.emit('layout');
    if (focus.field) root.LRFLayoutPanel.show(focus.field);
  }
  /** The page closes, asking first where something waits. back: to what the grower came from. */
  function close(back = false) {
    if (S.on && !askFirst(() => end(back === true ? 'back' : 'view'))) end(back === true ? 'back' : 'view');
  }
  /** how: 'back' to the bed or planting the page was opened from, 'view' to the page it was opened on, 'none' where another page is on its way. */
  function end(how) {
    if (!S.on) return;
    dropNudge();
    dropDrag();
    const planting = how === 'back' && S.returnPlanting, bedId = how === 'back' && typeof S.returnBed === 'string' && S.returnBed, to = S.returnView;
    root.LRFGardenMaker.stop();
    Object.assign(S, { on: false, draft: null, now: null, past: [], ahead: [], notes: [], picked: [], tool: null, odd: false, tape: null, propose: null, returnBed: null, returnPlanting: null, returnView: null });
    App.offLeave(askFirst);
    delete document.body.dataset.layout;
    M.lock(false);
    refresh();
    App.emit('layout');
    if (how !== 'none' && App.state.view === 'map') App.setView(to || 'map');   // the page the grower came from; the ground goes
    if (planting && eng().planting(planting)) App.select({ type: 'planting', id: planting });
    else if (bedId && bedOf(bedId)) App.select({ type: 'bed', id: bedId });
  }
  function setTool(tool) {
    settleNudge();
    if (S.tool === 'make') root.LRFGardenMaker.stop();
    S.tool = S.tool === tool ? null : tool;
    S.tape = null;
    if (S.tool) S.picked = [];
    document.body.dataset.leTool = S.tool || '';   // the ground takes the room the tool gives it before anything is set in its middle
    if (S.tool === 'make') root.LRFGardenMaker.start();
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
    if (S.tool === 'make') start = root.LRFGardenMaker.press(e, grip && grip.dataset.le);
    else if (grip) start = grip.dataset.le === 'turn' ? beginTurn(e) : grip.dataset.le.startsWith('row-') ? beginRow(grip.dataset.le.slice(4)) : /^[om]-/.test(grip.dataset.le) ? beginDot(grip.dataset.le) : grip.dataset.le.startsWith('g-') ? beginGround(e, grip.dataset.le.slice(2)) : beginStretch(e, grip.dataset.le);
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
    S.drag = { ...start, px: e.clientX, py: e.clientY, live: false };
    root.addEventListener('pointermove', move, true);
    root.addEventListener('pointerup', up, true);
    root.addEventListener('pointercancel', cancel, true);
  }
  function move(e) {
    const d = S.drag;
    if (!d) return;
    if (!d.live && Math.hypot(e.clientX - d.px, e.clientY - d.py) < 4) return;
    d.live = true;
    e.preventDefault();
    if (d.kind === 'move') dragMove(e);
    else if (d.kind === 'turn') dragTurn(e);
    else if (d.kind === 'stretch') dragStretch(e);
    else if (d.kind === 'ground') dragGround(e);
    else if (d.kind === 'fit') dragFit(e);
    else if (d.kind === 'dot') dragDot(e);
    else if (d.kind === 'box') { d.b = [e.clientX, e.clientY]; paint(); }
    else if (d.kind === 'row') dragRow(e);
    else if (d.kind === 'make') root.LRFGardenMaker.drag(e, d);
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
    if (d.kind === 'make') root.LRFGardenMaker.letGo(d, false);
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
    else if (d.kind === 'row') endRow(d);
    else if (d.kind === 'make') root.LRFGardenMaker.letGo(d, true);
    else if (d.kind === 'tape') { if (!S.tape || Math.hypot(S.tape.a[0] - S.tape.b[0], S.tape.a[1] - S.tape.b[1]) * M.zoom() < 6) S.tape = null; refresh(); const el = S.tape && $('leReal'); if (el) el.focus(); }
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
  function startTrace(garden) { settleNudge(); S.tool = 'outline'; S.picked = []; S.tape = null; S.dot = null; S.trace = { gardenId: garden.id, pts: [], hover: null }; refresh(); }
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
    pts.push(p); refresh();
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
  const outlineSig = id => { const g = plan().gardens.find(x => x.id === id); return g && g.ground && g.ground.outline ? JSON.stringify(g.ground.outline) : ''; };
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
    say(e, d.bad ? [h('strong.bad', clashText(d.bad))] : [h('strong', bedSize({ w, l })), h('small', `${same ? `The same as ${nameOf(same)} · ` : ''}was ${along ? `${num(d.bed.l, 2)} ft` : `${num(d.bed.w * 12, 1)} in`}${n ? ` · ${plural(n, 'planting')} follow${n === 1 ? 's' : ''}` : ''}`)]);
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

  // ── a garden's side and its foot: how many beds, and how long ──
  function beginRow(what) {
    const garden = wholeGarden(), row = garden ? rowOf(garden) : [], first = row[0] && row[0].at;
    if (!first) return null;
    const frame = first.rot, boxes = row.map(x => Geo.box(x.at, frame)), last = boxes[boxes.length - 1], way = last.u >= boxes[0].u ? 1 : -1, live = row.filter(x => !x.out).length;
    const step = Math.abs(last.u - boxes[0].u) / (row.length - 1), wide = boxes[0].u1 - boxes[0].u0, k = pxPerFt(row[0].bed);
    return { kind: 'row', what, garden, row, frame, way, step, wide, k, from: way > 0 ? boxes[0].u0 : boxes[0].u1, head: Math.min(...boxes.map(b => b.v0)), live, n: live, l: +row[0].bed.l, bad: null };
  }
  function dragRow(e) {
    const d = S.drag, [u, v] = Geo.into(d.frame, ...world(e)), { beds, l } = Block.LIMITS, own = d.row.map(x => x.at);
    if (d.what === 'beds') {
      d.n = clamp(Math.round((d.way * (u - d.from) - d.wide) / d.step) + 1, beds.least, beds.most);
      const { made, bad } = further(d.garden, d.row, Math.max(0, d.n - own.length));
      d.bad = bad;
      d.shapes = [...own.slice(0, d.n), ...made];
      say(e, bad ? [h('strong.bad', clashText({ ...bad, name: 'One more' })), h('small', `Room for ${num(d.shapes.length)}`)] : [h('strong', plural(d.n, 'bed')), h('small', `${num(d.live)} now`)]);
    } else {
      const unit = e.altKey ? 0.1 : 1;
      d.l = clamp(round2(Math.round((v - d.head) / d.k / unit) * unit), l.least, l.most);
      const at = Block.set(own, { l: d.l * d.k }, own[0].id);
      d.shapes = own.map(x => ({ ...x, ...at.get(x.id) }));
      d.bad = clash(new Map(d.shapes.filter(x => bedOf(x.id)).map(x => [x.id, x])), false, false, true);
      say(e, d.bad ? [h('strong.bad', clashText(d.bad))] : [h('strong', `${Block.feet(d.l)} long`), h('small', `${Block.feet(+d.row[0].bed.l)} now · Alt: tenths`)]);
    }
    document.body.classList.add('le-dragging');
    paint();
  }
  function endRow(d) {
    const beds = d.what === 'beds';
    if (!(beds ? d.n !== d.live && setCount(d.garden, d.bad ? d.shapes.length : d.n) : d.l !== +d.row[0].bed.l && setRow(d.garden, { l: d.l }))) refresh();
  }

  // ── measuring, and the photo's scale ──
  const feetBetween = t => `${num(Math.hypot(t.a[0] - t.b[0], t.a[1] - t.b[1]) * M.feetPerPx(), 1)} ft`;
  function setScale(feet) {
    const now = M.feetPerPx(), next = S.tape && Geo.scaleFrom(S.tape.a, S.tape.b, +feet);
    if (!next || !(next > 0.001 && next < 100)) { toast('Type the real distance in feet, more than nothing.'); return; }
    const before = plan().map || {}, share = now / next;
    if (!commit(`Set the ${ph()}’s scale`, [{ kind: 'map', before, after: { ...before, ftPerPx: next } }])) return;
    toast(`The ${ph()}’s scale is set: that line is ${num(+feet, 1)} ft. Every space is drawn ${share >= 1 ? `${num((share - 1) * 100, 1)}% larger` : `${num((1 - share) * 100, 1)}% smaller`}; middles stay where they were on the ${ph()}.`);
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
  function dropNudge() {
    if (S.nudge) clearTimeout(S.nudge.timer);
    S.nudge = null;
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
    for (const x of list) {
      const b = bedOf(x.id);
      if (!b) continue;
      const n = startOf(b.gardenId);
      nextByGarden.set(b.gardenId, n + 1);
      changes.set(x.id, { bed: String(n) });
    }
    if (!change(`Number ${describe(S.picked)} in order`, changes)) toast('They are numbered in order already.');
  }
  function turnTo(angle) {
    const first = M.shapeOf(S.picked[0]);
    if (!first || !Number.isFinite(angle)) return;
    const list = shapes(S.picked), [cx, cy] = middle(list, Geo.upright(first.rot));
    tidy(`Turn ${describe(S.picked)}`, Geo.turnAbout(list, cx, cy, angle - first.rot), true, true);
  }
  /** Sizes typed in the panel: real feet, for every bed picked. */
  function resize(field, value) {
    const whole = S.picked.length > 1 && wholeGarden();
    if (whole) {
      if (setRow(whole, { [field]: value }) && field === 'l') S.propose = null;
      return;
    }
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
    if (!commit(clean == null ? 'Bed tops as wide as the beds' : `Every bed top ${num(clean, 1)} in`, [{ kind: 'settings', before, after }])) refresh();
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
  function renameBed(bed, name) {
    const text = String(name || '').trim();
    if (!text || text === String(bed.bed)) { refresh(); return; }
    if (plan().beds.some(b => b.id !== bed.id && b.gardenId === bed.gardenId && String(b.bed) === text)) { toast(`${gardenOf(bed).name} already has a ${text}.`); refresh(); return; }
    change(`Rename ${describe([bed.id])}`, new Map([[bed.id, { bed: text }]]));
  }
  /** Whom a garden or its beds are grown for. A bed follows its garden, so the word is kept only where it differs (as App.setUse). */
  function setUse(kind, ids, use) {
    const F = root.LRFForecast, ops = [];
    for (const id of ids) {
      const before = kind === 'bed' ? bedOf(id) : plan().gardens.find(g => g.id === id), { use: _, ...after } = before;
      if (use !== F.follows(eng(), kind, after)) after.use = use;
      if ((before.use || null) !== (after.use || null)) ops.push({ kind, before, after });
    }
    return commit(`${kind === 'garden' ? plan().gardens.find(g => g.id === ids[0]).name : describe(ids)}: ${use === 'personal' ? 'personal use' : 'commercial'}`, ops);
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
      // the same guard rail as Lay out under nets: never fewer containers than the plantings stand in at their busiest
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
    if (e.type !== 'keydown' || !S.on || document.querySelector('dialog[open]')) return;
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '');
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape') {
      stop();
      if (root.LRFLayoutPanel.escape()) return;   // what is open over the page closes first
      if (S.drag) cancel();
      else if (S.tool) {   // a form half filled in is left without doing anything
        if (typing) e.target.blur();
        if (S.tool !== 'make' || !root.LRFGardenMaker.escape()) setTool(S.tool);
      } else if (typing) e.target.blur();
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
      if (copyTo(S.picked, new Map([...at].map(([id, x]) => [id, { x: x.x, y: x.y, rot: x.rot }])))) toast('Copied beside it. Drag the copy where it belongs.');
      return;
    }
    toast(groundRefusal ? `${clashText(groundRefusal)}: nothing was changed.` : 'No open ground beside it for a copy. Alt-drag it to where the copy should go.');
  }

  // ── what is drawn over the ground, in the screen's own measure so that lines stay crisp at any zoom ──
  const P = (x, y) => M.toScreen(x, y);
  let boxes = [];   // what stands over the ground now, on the screen: the gardens' names keep clear of it
  const outline = (x, cls) => {
    if (x.round) { const [cx, cy] = P(x.x, x.y); return s('circle.' + cls, { cx, cy, r: x.W / 2 * M.zoom() }); }
    return s('polygon.' + cls, { points: Geo.corners(x).map(([px, py]) => P(px, py).join(',')).join(' ') });
  };
  /** A figure on the ground, on a plate of its own. look: 'on' the green one, 'small', or none. */
  function figure(text, [x, y], look = '', data = {}) {
    const words = s('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }, text), plate = s('rect'), tall = look === 'small' ? 24 : 32;
    layer.append(s('g.le-word' + (look ? '.' + look : ''), { transform: `translate(${x} ${y})`, dataset: data }, plate, words));
    const wide = words.getComputedTextLength() + (look === 'small' ? 16 : 24);
    for (const [name, n] of Object.entries({ x: -wide / 2, y: -tall / 2, width: wide, height: tall, rx: tall / 2 })) plate.setAttribute(name, n);
    boxes.push({ l: x - wide / 2, r: x + wide / 2, t: y - tall / 2, b: y + tall / 2 });
  }
  const PULL = 'M-7 0H7M-7 0l4-4M-7 0l4 4M7 0 3-4M7 0 3 4', TURN = 'M6.5 0a6.5 6.5 0 1 1-2-4.7M6.7-7.2v3.2H3.5';
  /** A round grip on a block's line. angle: the way it is pulled; none: it turns. */
  function knob(name, [x, y], { angle, on, small, title }) {
    const r = small ? 16 : 20;
    boxes.push({ l: x - r, r: x + r, t: y - r, b: y + r });
    return s('g.le-knob' + (on ? '.on' : '') + (angle == null ? '.le-turn' : ''), { transform: `translate(${x} ${y})`, 'data-le': name, style: { cursor: angle == null ? 'grab' : cursorFor(angle) } },
      s('title', title), s('circle', { r }), s('path', { d: angle == null ? TURN : PULL, transform: `rotate(${angle || 0})` }));
  }
  /** A box in map pixels round some spaces, in the first one's lines, with room about them: across and along. */
  function boxRound(list, across, along = across) {
    const frame = list[0].rot, b = Geo.boxAll(list, frame), [x, y] = Geo.outOf(frame, b.u, b.v);
    return { x, y, rot: frame, W: b.u1 - b.u0 + 2 * across, L: b.v1 - b.v0 + 2 * along };
  }
  /** A block's line on the screen, its corners as round as its garden's. */
  function rounded(x, cls) {
    const z = M.zoom(), [cx, cy] = P(x.x, x.y), wide = x.W * z, long = x.L * z;
    return s('rect.' + cls, { x: -wide / 2, y: -long / 2, width: wide, height: long, rx: M.roundOf(x) * z, transform: `translate(${cx} ${cy}) rotate(${x.rot})` });
  }
  /** A place on a block, on the screen: lu and lv from -1 to 1 across and along it, and so many pixels further out. */
  const placeOn = (x, lu, lv, du = 0, dv = 0) => {
    const [a, b] = Geo.outOf(x.rot, lu * x.W / 2, lv * x.L / 2), [px, py] = P(x.x + a, x.y + b), [ox, oy] = Geo.outOf(x.rot, du, dv);
    return [px + ox, py + oy];
  };
  /**
   * A block of beds with what it measures and its round grips. beds: { text, side, above } the grip that adds beds, on its right side (1) or its left (-1);
   * made: it is none of the farm's yet, so no name may stand on it. foot: the grip that lengthens it; path: { at, text } the grip between two beds, at a place on the screen. A block too small on the
   * screen keeps its line and the grip that turns it.
   */
  function drawBlock(x, { wide, long, beds, foot, path, turn = true, bad, made } = {}) {
    const z = M.zoom(), roomy = x.W * z >= 88 && x.L * z >= 88;
    layer.append(rounded(x, 'le-block' + (bad ? '.bad' : '')));
    if (made) {
      const at = Geo.corners(x).map(p => P(...p)), xs = at.map(p => p[0]), ys = at.map(p => p[1]);
      boxes.push({ l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) });
    }
    const side = beds ? beds.side : 1, tight = x.W * z < 230;
    if (turn) {
      const a = placeOn(x, side, -1), b = placeOn(x, side, -1, side * 24, -24);
      layer.append(s('line.le-stem', { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }), knob('turn', b, { small: true, title: 'Drag to turn' }));
    }
    if (wide) figure(wide, placeOn(x, tight ? 0 : beds ? -0.28 * side : 0, -1, 0, -24));
    const above = beds && beds.above && !tight;   // the ground at its side is taken: its count stands over it
    if (!roomy) return;
    if (long) figure(long, placeOn(x, -side, 0, -side * 40));
    if (beds) {
      layer.append(knob('row-beds', placeOn(x, side, 0), { angle: x.rot, on: true, title: 'Drag to add beds or take them out' }));
      if (beds.text) figure(beds.text, above ? placeOn(x, 0.42 * side, -1, 0, -24) : placeOn(x, side, 0, side * 68), 'on');
    }
    if (foot) layer.append(knob('row-length', placeOn(x, 0, 1), { angle: x.rot + 90, title: 'Drag to change how long the beds are' }));
    if (path) {
      layer.append(knob('row-path', path.at, { angle: x.rot, small: true, title: 'Drag to change the path' }));
      figure(path.text, [path.at[0], path.at[1] + 36]);
    }
  }
  /** The garden picked, all of it: its line, its figures, and the grips its shape has. */
  function drawWhole(garden, list, busy) {
    const d = S.drag, k = pxPerFt(bedOf(S.picked[0])), pad = 1.6 / M.feetPerPx(), rowDrag = busy && d.kind === 'row', still = !busy && !S.nudge;
    const stay = new Set([...S.now.held, ...S.now.ask].flatMap(x => x.ids)), kept = rowDrag ? d.shapes : list.filter(x => !stay.has(x.id)), shown = kept.length ? kept : list, gaps = Block.paths(shown);
    const box = boxRound(shown, stay.size && gaps.length ? Math.min(pad, Math.min(...gaps) / 2) : pad, pad), lined = inLine(garden), n = rowDrag && d.what === 'beds' ? d.n : shown.length;
    if (rowDrag) for (const x of shown) layer.append(outline(x, 'le-pick' + (d.bad ? '.bad' : '')));
    const row = lined && rowOf(garden), way = lined && Geo.into(row[0].at.rot, row[row.length - 1].at.x - row[0].at.x, row[row.length - 1].at.y - row[0].at.y)[0] < 0 ? -1 : 1, shows = still || rowDrag;
    drawBlock(box, { bad: (rowDrag && d.bad) || (d && d.live && d.bad), turn: still || (busy && d.kind === 'turn'),
      wide: shows && Block.feet(round2((box.W - 2 * (stay.size && gaps.length ? Math.min(pad, Math.min(...gaps) / 2) : pad)) / k)), long: shows && Block.feet(round2((box.L - 2 * pad) / k)),
      beds: lined && shows ? { side: way, text: plural(n, 'bed'), above: stay.size > 0 } : null, foot: lined && shows });
  }
  /** The garden's own ground: its box with eight grips, and its traced outline with a dot at each corner. */
  function drawGround(whole, live, busy) {
    const d = S.drag, z = M.zoom(), k = groundK(whole), id = S.picked.find(i => live && live.has(i));
    let box = busy && (d.kind === 'ground' || d.kind === 'fit') && d.shape ? d.shape : groundBox(whole);
    if (id) box = carriedAlong(box, M.shapeOf(id), live.get(id));
    layer.append(s('polygon.le-box' + (busy && d.kind === 'ground' && d.problem ? '.bad' : ''), { points: Geo.corners(box).map(p => P(...p).join(',')).join(' ') }));
    if (!S.nudge && (!busy || d.kind === 'ground' || d.kind === 'fit')) {
      const wide = box.W * z, long = box.L * z;
      for (const [side, lu, lv] of [['v0', 0, -1], ['v1', 0, 1], ['u0', -1, 0], ['u1', 1, 0], ['u0v0', -1, -1], ['u1v0', 1, -1], ['u1v1', 1, 1], ['u0v1', -1, 1]]) {
        const [x, y] = placeOn(box, lu, lv), corner = lu && lv;
        if (!corner && (lu ? long : wide) < 40) continue;   // a side too short on the screen keeps only its corners
        const size = corner ? 12 : clamp((lu ? long : wide) * 0.3, 12, 32);
        layer.append(s('rect.le-grip', { x: -size / 2, y: corner ? -6 : -4, width: size, height: corner ? 12 : 8, rx: 4, transform: `translate(${x} ${y}) rotate(${box.rot + (lu && !lv ? 90 : 0)})`,
          'data-le': 'g-' + side, dataset: { hook: 'ground-grip' }, style: { cursor: corner ? cursorFor(box.rot + (lu * lv > 0 ? 45 : 135)) : cursorFor(box.rot + (lu ? 0 : 90)) } },
          s('title', corner ? `Drag to set the garden’s size; Shift fits the drawing to the ${ph()}` : 'Drag to set the garden’s size')));
      }
    }
    if (!busy) figure(`${num(box.W / k, 2)} × ${num(box.L / k, 2)} ft`, placeOn(box, 0, 1, 0, 28));
    // a traced outline: its dots to drag or pick, a dot to add at each side's middle, each side's length
    const traced = !S.nudge && (!busy || d.kind === 'dot') && M.outlineOf(whole);
    if (!traced) return;
    const pts = busy ? d.pts : traced, sp = pts.map(p => P(...p));
    layer.append(s('polygon.le-outline', { points: sp.map(p => p.join(',')).join(' ') }));
    sp.forEach(([x, y], i) => {
      const [x2, y2] = sp[(i + 1) % sp.length], a = pts[i], b = pts[(i + 1) % pts.length];
      figure(`${num(Math.hypot(b[0] - a[0], b[1] - a[1]) / k, 1)} ft`, [(x + x2) / 2, (y + y2) / 2 - 20], 'small', { hook: 'outline-side' });
      if (!busy) layer.append(s('circle.le-mid', { cx: (x + x2) / 2, cy: (y + y2) / 2, r: 5, 'data-le': 'm-' + i, dataset: { hook: 'outline-mid' } }, s('title', 'Click to add a dot here')));
    });
    sp.forEach(([x, y], i) => layer.append(s('circle.le-dot' + (S.dot && S.dot.gardenId === whole.id && S.dot.i === i ? '.on' : ''), { cx: x, cy: y, r: 7, 'data-le': 'o-' + i, dataset: { hook: 'outline-dot' } }, s('title', 'Drag to move it; click it, then Delete to remove it'))));
  }
  /** One space: what it measures, and for a bed an end or a side to drag. */
  function drawOne(x, busy) {
    const d = S.drag, bed = bedOf(x.id), z = M.zoom(), soil = kindOf(bed) === 'bed', small = Math.min(x.W, x.L) * z < 46, sized = busy && d.kind === 'stretch' && d.size;
    // a bed drawn narrow has no grips on its sides: they would leave nothing in the middle to take it by, and stand on the beds beside it
    const sides = x.L * z >= 46 && x.W * z >= 20;
    if (soil && !S.nudge && (!busy || d.kind === 'stretch') && x.L * z >= 30) {
      for (const [side, lu, lv] of [['v0', 0, -1], ['v1', 0, 1], ['u0', -1, 0], ['u1', 1, 0]]) {
        if (lu && !sides) continue;
        const [px, py] = placeOn(x, lu, lv), long = clamp((lu ? x.L : x.W) * z * 0.6, 12, 32);
        layer.append(s('rect.le-grip', { x: -long / 2, y: -4, width: long, height: 8, rx: 4, transform: `translate(${px} ${py}) rotate(${x.rot + (lu ? 90 : 0)})`, 'data-le': side, style: { cursor: cursorFor(x.rot + (lu ? 0 : 90)) } },
          s('title', lu ? 'Drag to change the width' : 'Drag to change the length')));
      }
    }
    if (busy && d.kind === 'stretch' && !sized) return;
    // a bed drawn too small for its grips says why it has none
    const closer = soil && !busy ? (x.L * z < 30 ? ', zoom in to drag an end' : !sides ? ', zoom in to drag a side' : '') : '';
    figure((sized ? bedSize({ ...bed, ...d.size }) : sizeText(bed)) + closer, placeOn(x, 0, 1, 0, small ? 32 : 28));
  }
  function paint() {
    if (!layer) return;
    clear(layer);
    clear(ghosts);
    boxes = [];
    if (ghosts.parentNode !== $('mapOver')) $('mapOver').append(ghosts);   // the ground clears its overlays when it is drawn again
    if (S.tool === 'make' || !S.on) root.LRFGardenMaker.paint();
    if (!S.on) return;
    const d = S.drag, busy = !!d && d.live, live = (busy && d.after) || (S.nudge && S.nudge.after) || null;
    const now = id => (live && live.get(id)) || M.shapeOf(id), list = S.picked.map(now).filter(Boolean), pad = 1.6 / M.feetPerPx();
    // spaces the grower takes out and that have to stay, or have to be asked about
    for (const { ids } of [...S.now.held, ...S.now.ask]) {
      const on = ids.map(now).filter(Boolean), gaps = Block.paths(shapes(inGarden(bedOf(ids[0]).gardenId).map(b => b.id)));
      if (on.length) layer.append(rounded(boxRound(on, gaps.length ? Math.min(pad, Math.min(...gaps) / 2) : pad, pad), 'le-held'));
    }
    // a copy in the air leaves the original where it is
    if (busy && d.kind === 'move' && d.copy) for (const x of d.before.values()) layer.append(outline(x, 'le-from'));
    const rowDrag = busy && d.kind === 'row', copying = busy && d.kind === 'move' && d.copy, whole = list.length > 1 || S.odd ? wholeGarden() : null;
    if (!rowDrag && (!whole || S.odd || copying || busy)) for (const x of list) layer.append(outline(x, 'le-pick' + (busy && d.bad ? '.bad' : '')));   // a whole garden at rest has its line round it, and its beds keep their own look
    if (list.length && whole && S.odd) drawGround(whole, live, busy);
    else if (list.length > 1 && whole && !copying) drawWhole(whole, list, busy);
    else if (list.length) {
      const box = list.length > 1 ? boxRound(list, pad) : list[0];
      if (list.length > 1) {
        layer.append(outline(box, 'le-box'));
        if (!busy) figure(plural(list.length, list.every(x => kindOf(bedOf(x.id)) === 'bed') ? 'bed' : 'space'), placeOn(box, 0, 1, 0, 28));
      } else drawOne(list[0], busy);
      if (!S.nudge && (!busy || d.kind === 'turn') && !(list.length === 1 && list[0].round)) {
        const a = placeOn(box, 1, -1), b = placeOn(box, 1, -1, 20, -20);
        layer.append(s('line.le-stem', { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }), knob('turn', b, { small: true, title: 'Drag to turn' }));
      }
    }
    // guide lines: what a drag has lined up with
    if (busy && d.lines && !d.bad) {
      const k = pxPerFt(bedOf(d.ids[0])), mv = Geo.boxAll([...d.after.values()], d.frame);
      for (const line of d.lines) {
        const at = (a, b) => P(...(line.axis === 'u' ? Geo.outOf(d.frame, a, b) : Geo.outOf(d.frame, b, a)));
        const [x1, y1] = at(line.at, line.lo), [x2, y2] = at(line.at, line.hi);
        layer.append(s('line.le-guide', { x1, y1, x2, y2 }));
        if (line.kind !== 'path') continue;
        const mid = line.axis === 'u' ? mv.v : mv.u, [px, py] = at(line.from, mid), [qx, qy] = at(line.at, mid);
        layer.append(s('line.le-gap', { x1: px, y1: py, x2: qx, y2: qy }));
        figure(`${num(line.gap / k, 1)} ft`, [(px + qx) / 2, (py + qy) / 2 - 20], 'small');
      }
    }
    if (busy && d.kind === 'box' && d.b) {
      const rect = $('map').getBoundingClientRect(), x = Math.min(d.a[0], d.b[0]) - rect.left, y = Math.min(d.a[1], d.b[1]) - rect.top;
      layer.append(s('rect.le-lasso', { x, y, width: Math.abs(d.b[0] - d.a[0]), height: Math.abs(d.b[1] - d.a[1]) }));
    }
    // an outline being traced: its dots, the side to the pointer, and each side's length in feet
    const tg = S.tool === 'outline' && traceGarden();
    if (tg && S.trace.pts.length) {
      const k = groundK(tg), pts = S.trace.hover ? [...S.trace.pts, S.trace.hover] : S.trace.pts, sp = pts.map(p => P(...p));
      layer.append(s('polyline.le-outline', { points: sp.map(p => p.join(',')).join(' ') }));
      for (let i = 1; i < pts.length; i++) figure(`${num(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / k, 1)} ft`, [(sp[i][0] + sp[i - 1][0]) / 2, (sp[i][1] + sp[i - 1][1]) / 2 - 20], 'small', { hook: 'outline-side' });
      S.trace.pts.forEach((p, i) => layer.append(s('circle.le-trace' + (i === 0 && S.trace.pts.length >= 3 ? '.first' : ''), { cx: sp[i][0], cy: sp[i][1], r: i === 0 ? 7 : 5, dataset: { hook: 'trace-dot' } })));
    }
    // a measured line
    if (S.tape) {
      const [x1, y1] = P(...S.tape.a), [x2, y2] = P(...S.tape.b), len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len * 6, ny = (x2 - x1) / len * 6;
      layer.append(s('line.le-tape.under', { x1, y1, x2, y2 }), s('line.le-tape', { x1, y1, x2, y2 }),
        s('line.le-tape', { x1: x1 - nx, y1: y1 - ny, x2: x1 + nx, y2: y1 + ny }), s('line.le-tape', { x1: x2 - nx, y1: y2 - ny, x2: x2 + nx, y2: y2 + ny }));
      figure(feetBetween(S.tape), [(x1 + x2) / 2 + nx * 4, (y1 + y2) / 2 + ny * 4]);
    }
  }
  const cursorFor = angle => ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][Math.round((((angle % 180) + 180) % 180) / 45) % 4];
  /** The small card that follows the pointer during a drag. */
  function say(e, nodes) {
    clear(read).append(...nodes);
    read.hidden = false;
    const host = read.parentNode.getBoundingClientRect(), { right } = host;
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

  // ── pots and crates ──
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
  /** The most crates a group's plantings stand in at any one time (a stand kept over several plantings, and crates that several flowers share, counted once). */
  function peakNeed(bed) {
    const e = eng(), stands = new Map();
    for (const p of e.plantingsIn(bed.id)) {
      const r = e.calc(p);
      if (!r) continue;
      const key = e.standKey(p) || p.id, from = +e.occupancyFrom(p, r), to = e.occupancyThrough(p, r), n = Math.max(1, Math.round(r.len)), had = stands.get(key);
      const end = to === Infinity ? Infinity : +to;
      if (had) { had.from = Math.min(had.from, from); had.to = Math.max(had.to, end); had.n = Math.max(had.n, n); } else stands.set(key, { p, from, to: end, n });
    }
    const all = [...stands.values()];
    return all.reduce((most, a) => Math.max(most, e.lengthTogether(bed, all.filter(b => b.from <= a.from && a.from <= b.to).map(b => ({ p: b.p, len: b.n })))), 0);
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

  function refresh() {
    document.body.dataset.leTool = S.tool || '';
    paint();
    const picked = S.on && S.picked.length ? bedOf(S.picked[0]) : null;
    M.mark(S.tool === 'make' ? '' : picked ? picked.gardenId : null);   // a garden being made is none of the farm's yet
    root.LRFLayoutPanel.draw();
  }

  // ── start ──
  function init() {
    const svg = $('map');
    layer = s('g', { id: 'mapEdit' });
    svg.append(layer);
    ghosts = s('g.le-ghosts');
    $('mapOver').append(ghosts);
    read = h('div.np-lay-read.le-read', { hidden: true });
    svg.parentNode.append(read);
    svg.addEventListener('pointerdown', down, true);
    svg.addEventListener('dblclick', e => {   // a double click on a bed picks its whole garden
      const bedEl = S.on && !S.tool && e.target.closest && e.target.closest('#mapBeds [data-bed]');
      if (!bedEl) return;
      e.stopImmediatePropagation();
      pickGarden(bedOf(bedEl.dataset.bed).gardenId);
    }, true);
    // which space is under the pointer, and what it measures: read before anything is picked
    svg.addEventListener('pointermove', e => {
      if (S.on && S.tool === 'outline' && S.trace && !S.drag) {
        S.trace.hover = world(e);
        paint();
        return;
      }
      if (!S.on || S.drag || S.tool || e.buttons) return;
      const el = e.target.closest && e.target.closest('#mapBeds [data-bed]'), bed = el && bedOf(el.dataset.bed);
      if (!bed) {
        hush();
        return;
      }
      const n = eng().plantingsIn(bed.id).length;
      say(e, [h('strong', `${gardenOf(bed).name || 'Garden'} · ${nameOf(bed)}`), h('small', `${sizeText(bed)}${n ? ` · ${plural(n, 'planting')} this season` : ' · nothing planted'}`)]);
    });
    svg.addEventListener('pointerleave', hush);
    root.addEventListener('keydown', key, true);
    root.addEventListener('keyup', key, true);
    M.watch((what, detail) => {
      if (what === 'view' || (what === 'build' && !S.on)) paint();
      if (!S.on) return;
      if (what === 'tap') tapped(detail);
      else if (what === 'build') {
        const known = new Set(M.spaces());
        S.picked = S.picked.filter(id => known.has(id));
        dropNudge();
        refresh();
      }
    });
    App.on('plan', () => {
      if (S.on && !S.saving) follow(App.state.plan);
    });
    // Another page, or a planting or crop picked from elsewhere, ends the editing. What waits has been asked about by then (App.onLeave).
    App.on('view', () => {
      if (!S.on || S.opening) return;
      end('none');
      if (App.state.view === 'map') App.emit('view');   // the Map's own page comes back in place of the ground
    });
    App.on('sel', () => {
      if (S.on && App.state.sel) end('view');
    });
    App.on('armed', () => {
      if (S.on && App.state.armed) end('view');
    });
    // Two rows of Loose ends open a list in a side panel (the ground's, and the plantings with no bed), and those panels are not on this
    // page. So a press on its button leaves the layout first. (In the capture phase, to run ahead of the button's own listener.)
    $('settleBadge').addEventListener('click', e => {
      if (!S.on) return;
      if (askFirst(() => $('settleBadge').click())) e.stopImmediatePropagation();
      else end('view');
    }, true);
    root.addEventListener('beforeunload', e => {
      if (waiting() || S.nudge || root.LRFGardenMaker.waiting()) e.preventDefault();   // the browser asks in its own words
    });
  }
  init();

  root.LRFMapEdit = {
    open, close, leave, refresh, on: () => S.on, picked: () => [...S.picked], pick, pickGarden, tool: () => S.tool, setTool, odd: () => S.odd, setOdd, typical, addNext, remove, duplicate, lineUp, spaceOut, inRows, numberInOrder, resize, setTop, setFarmTop, turnTo, drawAt, setScale, setMedia, clash,
    waiting: () => waiting() || making() || !!S.nudge, save, drop, undo: () => {
      settleNudge();
      return making() ? root.LRFGardenMaker.undo() : goBack(S.past, S.ahead);
    }, redo: () => (making() ? root.LRFGardenMaker.redo() : goBack(S.ahead, S.past)),
    steps: () => (making() ? root.LRFGardenMaker.steps() : { undo: S.past, redo: S.ahead }), now: () => S.now, revert, keepBeds, moveThem, setCount, setRow, paint,
    // what the panel beside the ground (js/layoutpanel.js) and the maker of gardens (js/gardenmaker.js) read and draw with
    tools: { state: S, plan, eng, scaleOf, pxPerFt, settleBox, bedOf, gardenOf, kindOf, nameOf, plural, ph, shapes, inGarden, allInGarden, wholeGarden, describe, groundBox, groundK, typeGround, setGround, potsOf, groundGrid, fillGround, change, commit, rowOf, pathOf, inLine, sizeText, setUse, mediaChoices, mediaOf, setGroup, rowsOf, layUnderNets, setRows, netFit, shortOf, peakNeed, farmTop, renameBed, startTrace, feetBetween, frameNow,
      nextOrder, uniqueGarden, orient, spot, clashText, allPlacedShapes, groundHit, drawBlock, placeOn, figure, outline, boxes: () => boxes, world, say, layer: () => layer, ghosts: () => ghosts }
  };
})(window);
