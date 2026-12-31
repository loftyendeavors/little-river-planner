/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Making a garden: a block of beds with paths between them, set by one line of words, by its numbers, or by its grips on the ground.
 *
 * On a computer it is a part of Edit layout (js/mapedit.js): the panel at the right has its numbers, and the block on the ground can be moved,
 * turned and pulled. On a phone it is two pages of its own over the ground (js/map.js): its numbers, then where it lies. Either way the garden
 * is the grower's own until they keep it, and the plan gets it as one step: the same beds in the same places from both.
 *
 *   LRFGardenMaker.start(), stop()        begun and let go, on the ground of Edit layout
 *   LRFGardenMaker.phone(back)            the two pages on a phone; back: where its Back key leads
 *   LRFGardenMaker.waiting(), name()      something of it was set and is not kept yet; what it is called
 *   LRFGardenMaker.keep()                 it goes into the layout, and is saved at once where nothing else waits there
 *   LRFGardenMaker.draw(panel), paint()   the panel, and the block on the ground
 *   LRFGardenMaker.press, drag, letGo     a gesture on the ground, from js/mapedit.js
 *   LRFGardenMaker.undo, redo, steps      what was set, one step back or on
 *   LRFGardenMaker.guide(by), line(hint), leave, redraw  a new farm's setup (js/farmsetup.js) leads it: by is { title, back, stay, kept, line, top }, or null
 *   LRFGardenMaker.take(), give(it)       the garden in hand from one layout to the other, as a phone is turned
 *
 * The block's arithmetic and the reader of words are js/gardenblock.js.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, M = root.LRFMap, Geo = root.LRFMapGeo, Block = root.LRFGardenBlock, Parts = root.LRFParts, Lib = root.LRFLibrary, Edit = root.LRFMapEdit, Panel = root.LRFLayoutPanel, T = Edit.tools;
  const { h, s, num } = UI, { $ } = UI, { plural } = T;
  const KINDS = [['field', 'Field'], ['tunnel', 'Tunnel'], ['greenhouse', 'Greenhouse']];
  const PAD = 1.6;   // feet of ground about the beds: what a garden's plate has on the map
  const LITTLE = 5;  // degrees
  const CLOSE = [0.06, { top: 12, foot: 28 }];   // the phone's small picture is filled by the garden, with room for its size under it
  const LIMITS = { count: { least: 1, most: 5000 } };

  // G: the garden in hand: { spec, at: { x, y, rot } its middle in map pixels, laid: the grower has put it there, type, name, named, pots: null | { ct, count, columns }, touched, why, said }
  // past, ahead: what it was before each change, for Undo and Redo. page: the phone's page, { el, step, back }
  // guide: what a new farm's setup says and does round it: { title, small: its title on a phone; back(); stay() the grower stays after all; kept(garden) once it is in the plan; line: the
  //        line of words stands outside the panel; top(): the keys over the phone's page }
  let G = null, past = [], ahead = [], page = null, guide = null;

  // ── the garden in hand ──
  const perFoot = () => 1 / M.feetPerPx();
  /** The kinds a new garden can be: with Greenhouses switched off, one made as a tunnel would be gone from the Map as it is kept. */
  const kindsNow = () => KINDS.filter(([type]) => type === 'field' || App.shows().greenhouses);
  const kindName = type => KINDS.find(k => k[0] === type)[1];
  const taken = () => new Set(T.plan().gardens.map(g => String(g.name).trim().toLowerCase()));
  function freshName(type) {
    const names = taken();
    let n = 1;
    while (names.has(`${kindName(type)} ${n}`.toLowerCase())) n++;
    return `${kindName(type)} ${n}`;
  }
  const potType = id => (T.plan().containers || []).find(c => c.id === id);
  /** Its size in feet: across, along, and the ground its beds cover. */
  function sizeOf(g) {
    if (!g.pots) return Block.size(g.spec);
    const [cw, cl] = T.eng().ctDims(potType(g.pots.ct)), rows = Math.ceil(g.pots.count / g.pots.columns);
    return { wide: g.pots.columns * cw, long: rows * cl, sqft: 0 };
  }
  /** Its spaces on the ground, in map pixels. */
  function shapesOf(g) {
    const k = perFoot(), { wide, long } = sizeOf(g);
    if (g.pots) return [{ id: 'new0', ...g.at, W: wide * k, L: long * k }];
    return Block.lay(g.spec, g.at, k).map((b, i) => ({ id: `new${i}`, x: b.x, y: b.y, rot: b.rot, W: b.w * k, L: b.l * k }));
  }
  function boxOf(g, pad = 0) {
    const k = perFoot(), { wide, long } = sizeOf(g);
    return { ...g.at, W: (wide + 2 * pad) * k, L: (long + 2 * pad) * k };
  }
  /** What it would lie on, by name; '' on open ground. */
  function liesOn(g) {
    const others = T.allPlacedShapes(), slack = 0.15 * perFoot();
    for (const x of shapesOf(g)) {
      const hit = others.find(o => Geo.overlaps(x, o, slack)), ground = hit ? null : T.groundHit(x, null, null), garden = hit ? T.gardenOf(T.bedOf(hit.id)) : ground && T.plan().gardens.find(o => o.id === ground.ground);
      if (garden) return App.shows().garden(garden) ? garden.name : 'another space';
    }
    return '';
  }
  /** Open ground for it near a place: there, or on the nearest of the rings about it. In the photo, where there is one. */
  function openGround(g, [x, y]) {
    const k = perFoot(), map = T.plan().map || {}, photo = !!App.state.mapImageUrl, all = T.allPlacedShapes(), box = boxOf(g, PAD + 1), step = 8 * k;
    const free = at => {
      const here = { ...box, ...at }, corners = Geo.corners(here);
      return !(photo && corners.some(([cx, cy]) => cx < 0 || cy < 0 || cx > map.imgW || cy > map.imgH)) && !all.some(o => Geo.overlaps(here, o, 0)) && !T.groundHit(here, null, null);
    };
    for (let ring = 0; ring < 60; ring++) {
      const n = Math.max(1, ring * 6);
      for (let i = 0; i < n; i++) {
        const a = i / n * 2 * Math.PI, at = { x: x + Math.cos(a) * ring * step, y: y + Math.sin(a) * ring * step, rot: g.at.rot };
        if (free(at)) return at;
      }
    }
    return { ...g.at, x, y };
  }
  /** New ground usually lies the way the ground beside it does: the lines of the nearest space, within 250 feet. */
  function linesNear([x, y]) {
    const near = T.allPlacedShapes().filter(o => !o.round).map(o => ({ o, d: Math.hypot(o.x - x, o.y - y) })).filter(o => o.d < 250 * perFoot()).sort((a, b) => a.d - b.d)[0];
    return near ? Geo.upright(near.o.rot) : 0;
  }
  const BESIDE = 20;   // feet between a new farm's gardens: a tractor turns there
  /** Beside the garden made last, its heads in line, so that a farm set up garden by garden lies in a row. Null where none lies there yet. */
  function besideLast(g) {
    const [last] = T.plan().gardens.toSorted((a, b) => b.order - a.order), beds = last ? T.allPlacedShapes().filter(x => T.bedOf(x.id).gardenId === last.id) : [];
    if (!beds.length) return null;
    const k = perFoot(), rot = Geo.upright(beds[0].rot || 0), box = Geo.boxAll(beds, rot), { wide, long } = sizeOf(g);
    const [x, y] = Geo.outOf(rot, box.u1 + (BESIDE + wide / 2) * k, box.v0 + long / 2 * k);
    return { x, y, rot };
  }
  function begin() {
    const t = Edit.typical(), rect = $('map').getBoundingClientRect(), middle = M.toWorld(rect.left + rect.width / 2, rect.top + rect.height / 2), first = !T.plan().gardens.length;
    G = { spec: Block.fit({ beds: 12, w: t.bedFt, l: t.longFt, path: t.pathFt }), at: { x: middle[0], y: middle[1], rot: linesNear(middle) }, laid: false, type: 'field', name: '', named: false, pots: null, touched: false, why: '', said: '', first };
    G.name = freshName(G.type);
    const beside = guide && besideLast(G);
    G.at = openGround(beside ? Object.assign(G, { at: beside }) : G, beside ? [beside.x, beside.y] : middle);
    past = [];
    ahead = [];
  }
  const keepOf = g => ({ spec: g.spec, at: g.at, laid: g.laid, type: g.type, name: g.name, named: g.named, pots: g.pots, touched: g.touched });
  /** One change to it. The same figure pressed again and again is one step for Undo. */
  function set(change, label, run = '') {
    const last = past.at(-1);
    if (!run || !last || last.run !== run) past.push({ label, run, was: keepOf(G) });
    ahead = [];
    Object.assign(G, { why: '', touched: true }, change);
    if (!G.named) G.name = freshName(G.type);
    redraw();
  }
  function goBack(from, to) {
    const step = G && from.pop();
    if (!step) return false;
    to.push({ label: step.label, run: '', was: keepOf(G) });
    Object.assign(G, step.was);
    redraw();
    return true;
  }
  /**
   * Another size: its first bed's near corner stays where it is, so it grows away from it. Until the grower has laid it somewhere, one
   * that no longer fits goes to the nearest open ground by itself.
   */
  function resized(change) {
    const next = { ...G, ...change }, a = sizeOf(G), b = sizeOf(next), k = perFoot(), [x, y] = Geo.outOf(G.at.rot, (b.wide - a.wide) / 2 * k, (b.long - a.long) / 2 * k);
    next.at = { ...G.at, x: G.at.x + x, y: G.at.y + y };
    return { ...change, at: !G.laid && liesOn(next) ? openGround(next, [next.at.x, next.at.y]) : next.at };
  }
  /** Brought into view, where a change has taken a part of it out. */
  function showIt() {
    if (page && page.step !== 'size') return;
    const { width, height } = $('map').getBoundingClientRect(), corners = Geo.corners(boxOf(G, PAD)).map(([x, y]) => M.toScreen(x, y));
    if (page) M.fitShapes([boxOf(G, PAD)], true, ...CLOSE);
    else if (corners.some(([x, y]) => x < 24 || y < 40 || x > width - 24 || y > height - 24)) M.fitShapes([boxOf(G, PAD)], true, 0.3);
  }
  function setSpec(part, label) {
    set(resized({ spec: Block.fit({ ...G.spec, ...part }) }), label, `spec ${Object.keys(part)}`);
    showIt();
  }
  const turnBy = by => set({ at: { ...G.at, rot: Geo.turn(G.at.rot + by) }, laid: true }, 'Turn it', `turn ${by}`);
  function setType(type) {
    set({ type }, kindName(type));
  }
  /** One line of words, written or said: what it names is set, and the rest stays. */
  function hearWords(text) {
    const got = Block.read(text);
    G.said = text;
    const why = got.why || (kindsNow().some(k => k[0] === (got.spec.type || 'field')) ? '' : 'Greenhouses are left out of this farm. Its page brings them back.');
    if (why) {
      G.why = why;
      redraw();
      return;
    }
    const { type = G.type, ...part } = got.spec, next = Block.fit({ ...G.spec, ...part });
    set({ ...resized({ spec: next, pots: null }), type }, 'What was said');
    showIt();
  }

  // ── keeping it ──
  const nameNow = () => T.uniqueGarden(String(G.name || '').trim() || freshName(G.type));
  function records() {
    const id = App.uid(), k = perFoot(), garden = { id, name: nameNow(), type: G.type, active: true, order: T.nextOrder(), ...Lib.gardenTypes[G.type], notes: '' };
    const place = b => ({ gardenId: id, orient: T.orient(b.rot), note: '', active: true, px: T.spot(b.x, b.y, b.rot) });
    const beds = G.pots ? [{ id: App.uid(), bed: '1', type: 'CT', ct: G.pots.ct, count: G.pots.count, w: 0, l: 0, potLayout: { columns: G.pots.columns, gapFt: 0 }, ...place(G.at) }]
      : Block.lay(G.spec, G.at, k).map((b, i) => ({ id: App.uid(), bed: String(i + 1), type: 'IG', w: b.w, l: b.l, ...place(b) }));
    return { garden, ops: [{ kind: 'garden', before: null, after: garden }, ...beds.map(after => ({ kind: 'bed', before: null, after }))] };
  }
  function keep() {
    if (!G || liesOn(G)) return false;
    const { garden, ops } = records(), alone = !Edit.now().lines.length;
    if (!T.commit(`Make ${garden.name}`, ops)) return false;
    G = null;
    if (T.state.tool === 'make') Edit.setTool('make');
    if (alone) Edit.save({ quiet: !!guide });
    Edit.pickGarden(garden.id);
    if (guide) guide.kept(garden);
    else M.fitSpaces(Edit.picked(), true, 0.28);
    return true;
  }
  /** Let go: the whole farm comes back. */
  function cancel() {
    Edit.setTool('make');
    M.fit(true);
  }

  // ── on the ground ──
  /** The block with its beds, its numbers and its grips. On the phone's two pages it has its size, or its name, and no grips. */
  function paint() {
    if (!G) return;
    const z = M.zoom(), ghosts = T.ghosts(), layer = T.layer(), box = boxOf(G, PAD), beds = shapesOf(G), bad = !!liesOn(G), { wide, long } = sizeOf(G);
    const rect = (x, cls, rx) => s('rect.' + cls, { x: -x.W / 2, y: -x.L / 2, width: x.W, height: x.L, rx, transform: `translate(${x.x} ${x.y}) rotate(${x.rot})` });
    ghosts.append(rect(box, 'le-floor', M.roundOf(box)));
    for (const x of beds) {
      const el = rect(x, 'le-new' + (bad ? '.bad' : ''), Math.min(x.W, x.L) * 0.1);
      el.style.setProperty('--edge', `${M.lineOf(Math.min(x.W, x.L) * z)}px`);
      ghosts.append(el);
    }
    if (!G.pots && beds.length && beds[0].W * z >= 16 && beds[0].L * z >= 48) {
      beds.forEach((x, i) => {
        const end = M.upperEnd(x.rot), [px, py] = T.placeOn(x, 0, end, 0, -16 * end);
        layer.append(s('text.le-number', { x: px, y: py, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, String(i + 1)));
      });
    }
    if (page) {
      T.drawBlock(box, { turn: false, bad, made: true });
      if (page.step === 'size') T.figure(`${Block.feet(wide)} by ${Block.feet(long)}`, T.placeOn(box, 0, 1, 0, 14));
      else T.figure(G.name, T.placeOn(box, 0, -1, 0, -24));
      return;
    }
    const first = beds[0], second = beds[1], gap = second && T.placeOn({ ...first, x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }, 0, 0.3);
    T.drawBlock(box, { bad, made: true, wide: Block.feet(wide), long: Block.feet(long), beds: G.pots ? null : { side: 1, text: plural(G.spec.beds, 'bed') }, foot: !G.pots, path: gap && !G.pots ? { at: gap, text: `${num(G.spec.path * 12, 1)} in path` } : null });
  }
  /** What a press on the ground takes hold of: a grip, the block itself, or with Shift open ground for another block. */
  function press(e, grip) {
    if (!G) return null;
    const at = T.world(e), was = keepOf(G), k = perFoot(), size = sizeOf(G), box = boxOf(G, PAD), [u, v] = Geo.into(G.at.rot, at[0] - G.at.x, at[1] - G.at.y);
    const corner = Geo.outOf(G.at.rot, -size.wide / 2 * k, -size.long / 2 * k), from = { kind: 'make', was, at, corner: [G.at.x + corner[0], G.at.y + corner[1]] };
    if (grip) return { ...from, what: grip };
    if (e.shiftKey && !G.pots) return { ...from, what: 'draw', rot: linesNear(at) };
    return Math.abs(u) <= box.W / 2 && Math.abs(v) <= box.L / 2 ? { ...from, what: 'move' } : null;
  }
  /** The block with its near corner where it was, at another size. */
  function fromCorner(corner, rot, spec) {
    const k = perFoot(), { wide, long } = Block.size(spec), [x, y] = Geo.outOf(rot, wide / 2 * k, long / 2 * k);
    return { spec, at: { x: corner[0] + x, y: corner[1] + y, rot } };
  }
  const SAID = {
    'row-beds': () => [plural(G.spec.beds, 'bed'), 'Pull it for more, push it for fewer'], 'row-length': () => [`${Block.feet(G.spec.l)} long`, 'Alt: tenths of a foot'], 'row-path': () => [`${num(G.spec.path * 12, 1)} in path`, 'Alt: an inch at a time'],
    turn: d => [`${num(Geo.turn(G.at.rot), 1)}°`, d.on ? 'On a neighbor’s line' : 'Ctrl turns freely'], move: d => ['Move', d.on ? 'Lined up' : 'Ctrl moves freely'], draw: () => [plural(G.spec.beds, 'bed'), `${Block.feet(G.spec.l)} long`]
  };
  function drag(e, d) {
    const k = perFoot(), at = T.world(e), { spec, at: place } = d.was, { rot } = place, [u, v] = Geo.into(rot, at[0] - d.corner[0], at[1] - d.corner[1]).map(n => n / k), pull = part => fromCorner(d.corner, rot, Block.fit({ ...spec, ...part }));
    const to = (n, unit) => Math.round(n / unit) * unit;
    if (d.what === 'row-beds') Object.assign(G, pull({ beds: Math.round((u - PAD + spec.path) / (spec.w + spec.path)) }));
    else if (d.what === 'row-length') Object.assign(G, pull({ l: to(v - PAD, e.altKey ? 0.1 : 1) }));
    else if (d.what === 'row-path') Object.assign(G, pull({ path: to(2 * (u - spec.w), e.altKey ? 1 / 12 : 0.5) }));
    else if (d.what === 'turn') {
      const angle = ([x, y]) => Math.atan2(y - place.y, x - place.x) * 180 / Math.PI, want = rot + angle(at) - angle(d.at), lines = T.allPlacedShapes().filter(x => !x.round).map(x => Math.round(x.rot * 10) / 10);
      const found = e.ctrlKey ? { angle: Geo.turn(want), snapped: false } : Geo.snapTurn(want, [...new Set(lines)]);
      d.on = found.snapped;
      G.at = { ...place, rot: found.angle };
    } else if (d.what === 'draw') {
      // a block drawn by hand: as many beds as it holds, as long as it is, the corner where the drag began in place
      const [a, b] = Geo.into(d.rot, at[0] - d.at[0], at[1] - d.at[1]), next = Block.fit({ ...spec, beds: Math.floor((Math.abs(a) / k + spec.path) / (spec.w + spec.path)), l: Math.round(Math.abs(b) / k) }), { wide, long } = Block.size(next);
      const [x, y] = Geo.outOf(d.rot, Math.sign(a || 1) * wide / 2 * k, Math.sign(b || 1) * long / 2 * k);
      Object.assign(G, { spec: next, at: { x: d.at[0] + x, y: d.at[1] + y, rot: d.rot } });
    } else {
      G.at = { ...place, x: place.x + at[0] - d.at[0], y: place.y + at[1] - d.at[1] };
      d.on = false;
      if (!e.ctrlKey && !e.metaKey) {
        const found = T.settleBox(Geo.box(boxOf(G), rot), rot, new Set()), [x, y] = Geo.outOf(rot, found.du, found.dv);
        G.at = { ...G.at, x: G.at.x + x, y: G.at.y + y };
        d.on = !!found.lines.length;
      }
    }
    const on = liesOn(G), [lead, small] = SAID[d.what](d);
    document.body.classList.add('le-dragging');
    Edit.paint();
    T.say(e, on ? [h('strong.bad', `It would lie on ${on}`), h('small', 'Let go on open ground')] : [h('strong', lead), h('small', small)]);
  }
  function letGo(d, done) {
    if (!G) return;
    const now = keepOf(G);
    Object.assign(G, d.was);
    if (done && d.live) set({ spec: now.spec, at: now.at, laid: true }, SAID[d.what](d)[0]);
    else redraw();
  }

  // ── the panel ──
  const { beds: COUNT, l: LONG } = Block.LIMITS;
  const stepped = (name, limit, now, change, unit = '', id) => Panel.figure(name, { id, unit, by: limit.by, least: limit.least, most: limit.most, now, set: change });
  const inch = (name, field, id) => Panel.inchFigure(name, id, Block.LIMITS[field], () => G.spec[field], n => setSpec({ [field]: n }, name));
  const rows = small => [['Beds', stepped('Beds', COUNT, () => G.spec.beds, n => setSpec({ beds: n }, 'Beds'), '', 'gmBeds')], [small ? 'Width' : 'Bed width', inch('Bed width', 'w', 'gmWidth')],
    [small ? 'Length' : 'Bed length', stepped('Bed length', LONG, () => G.spec.l, n => setSpec({ l: n }, 'Bed length'), 'ft', 'gmLength')], ['Path', inch('Path', 'path', 'gmPath')]].map(([name, el]) => Panel.row(name, el));
  /** The line to write or say it in. The key to speak stands there only where the browser can hear. */
  let stopEar = null, hears = false;
  const Speech = () => root.SpeechRecognition || root.webkitSpeechRecognition;
  function listen(field) {
    if (stopEar) {
      stopEar();
      return;
    }
    const over = () => {
      stopEar = null;
      redraw();
    };
    stopEar = root.LRFRiverWalk.listen(Speech(), text => {
      if (G) hearWords(text);
    }, over);
    field.placeholder = 'Listening…';
    redraw();
  }
  /** Two rows where its words need them. */
  function grow(input) {
    input.rows = 1;
    if (input.scrollHeight > input.clientHeight + 4) input.rows = 2;
  }
  function sayLine(hint) {
    const input = h('textarea', { id: 'gmSay', rows: 1, value: G.said, placeholder: stopEar ? 'Listening…' : hint, maxlength: 200, autocomplete: 'off', 'aria-label': 'Say it in words', oninput: () => grow(input), onchange: () => {
      if (input.value.trim()) hearWords(input.value);
    }, onkeydown: e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();   // one line of words: Enter sets it
      input.blur();
    } });
    root.requestAnimationFrame(() => grow(input));
    return [h('div.np-lay-say', { dataset: { hook: 'maker-say' } }, Parts.icon('pen'), input, hears ? Panel.key('', () => listen(input), { icon: 'mic', look: 'white', label: stopEar ? 'Stop listening' : 'Say it', on: !!stopEar, hook: 'maker-mic' }) : null),
      G.why ? h('p.np-lay-why', { role: 'status', dataset: { hook: 'maker-why' } }, G.why) : null];
  }
  /** What it comes to, or what is in its way. */
  function sum() {
    const { wide, long, sqft } = sizeOf(G), on = liesOn(G), what = G.pots ? plural(G.pots.count, 'container') : `${plural(G.spec.beds, 'bed')}, ${num(sqft)} sq ft`;
    return h('div.np-lay-sum', { id: 'gmSum', role: 'status', 'data-bad': !!on }, h('b', what), h('small', on ? `It lies on ${on}. Drag it to open ground.` : `A block ${Block.feet(wide)} by ${Block.feet(long)}`));
  }
  function potRows() {
    const types = T.plan().containers || [], next = part => set(resized({ pots: { ...G.pots, ...part } }), 'Pots or crates', `pots ${Object.keys(part)}`), most = LIMITS.count;
    return [Panel.row('Container', h('label.np-lay-pick', h('select', { id: 'gmCt', 'aria-label': 'Container', onchange: e => next({ ct: e.target.value }) }, types.map(c => h('option', { value: c.id, selected: c.id === G.pots.ct }, c.name))), Parts.icon('down'))),
      Panel.row('How many', Panel.figure('How many', { id: 'gmCount', by: 1, ...most, now: () => G.pots.count, set: n => next({ count: Math.min(most.most, Math.max(1, Math.round(n))) }) })),
      Panel.row('Side by side', Panel.figure('Side by side', { id: 'gmColumns', by: 1, least: 1, most: 500, now: () => G.pots.columns, set: n => next({ columns: Math.min(500, Math.max(1, Math.round(n))) }) }))];
  }
  function flipPots() {
    set(resized({ pots: G.pots ? null : { ct: T.plan().containers[0].id, count: 24, columns: 4 } }), G.pots ? 'Beds' : 'Pots or crates');
  }
  /** Field, tunnel or greenhouse; null where a farm has only fields. */
  function kindKeys() {
    const offered = kindsNow(), kinds = offered.length > 1 ? Parts.segment('What it is', offered, G.type, setType) : null;
    if (!kinds) return null;
    kinds.id = 'gmKind';
    [...kinds.children].forEach((b, i) => {
      b.dataset.value = offered[i][0];
    });
    return kinds;
  }
  function draw(panel) {
    if (!G) return;
    const alone = !Edit.now().lines.length, bad = !!liesOn(G), kinds = kindKeys(), pots = App.shows().crates && (T.plan().containers || []).length > 0;
    if (G.pots && !pots) G.pots = null;
    const name = h('label.np-lay-word', h('input', { type: 'text', id: 'gmName', value: G.name, maxlength: 60, autocomplete: 'off', spellcheck: false, 'aria-label': 'Name', onchange: e => set({ name: e.target.value.trim(), named: !!e.target.value.trim() }, 'Its name') }));
    Panel.refill(panel, [h('div.np-lay-body', { dataset: { hook: 'maker' } }, h('header.np-lay-title', h('p', h('b', guide ? guide.title : G.first ? 'Your first garden' : 'A new garden'))), G.pots || guide ? null : sayLine(Block.EXAMPLE), kinds,
      h('div.np-lay-rows', Panel.row('Name', name), G.pots ? potRows() : rows(false), Panel.row('Direction', h('div.np-lay-two', Panel.key('Turn a quarter', () => turnBy(90), { id: 'gmQuarter' }), Panel.key('Turn a little', () => turnBy(LITTLE), { id: 'gmLittle' })))),
      sum(), pots ? h('div.np-lay-end', Panel.key(G.pots ? 'Beds instead' : 'Pots or crates instead', flipPots, { id: 'gmPots', look: 'quiet', icon: G.pots ? 'field' : 'crate' })) : null),
    h('footer.np-lay-foot', guide ? Panel.key('Back', guide.back, { id: 'gmCancel' }) : Panel.key('Cancel', cancel, { id: 'gmCancel' }), Panel.key(UI.own(G.name, guide ? 'Save ' : alone ? 'Keep ' : 'Add '), keep, { id: 'gmKeep', look: 'go', shut: bad }))]);
  }
  function redraw() {
    if (page) drawPage();
    Edit.refresh();
    App.emit('layout');
  }
  async function hearing() {
    const was = hears;
    hears = !!Speech() && (await root.LRFRiverWalk.state(Speech())) === 'available';
    if (hears !== was && G) redraw();
  }
  function start() {
    begin();
    hearing();
    M.fitShapes([boxOf(G, PAD)], true, 0.3);
  }
  function stop() {
    if (stopEar) stopEar();
    G = null;
    past = [];
    ahead = [];
  }
  /** The garden in hand, let go without a question so that it can be given to the other layout; null where there is none. */
  function take() {
    const was = G && keepOf(G);
    if (page) shut();
    else stop();
    return was;
  }
  function give(was) {
    Object.assign(G, was);
    redraw();
    showIt();
  }
  /** Escape in a new farm's setup is its Back key: what is half made is asked about. False where no setup leads. */
  function escape() {
    if (G && guide) guide.back();
    return !!(G && guide);
  }

  // ── the phone's two pages ──
  /** Held down, an arrow or a turn goes on. */
  function held(words, act, more) {
    const el = Panel.key(words, null, more);
    let timer = 0, went = false;
    const end = () => clearTimeout(timer);
    const again = () => {
      went = true;
      act();
      timer = root.setTimeout(again, 110);
    };
    el.addEventListener('pointerdown', () => {
      went = false;
      timer = root.setTimeout(again, 450);
    });
    for (const name of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(name, end);
    el.addEventListener('click', () => {
      if (!went) act();
    });
    return el;
  }
  /** Where a garden is made: on its own page on a phone, in Edit layout on a computer. */
  function open() {
    const from = App.state.view;
    if (Parts.onPhone()) phone(() => App.setView(from));
    else Edit.open({ make: true });
  }
  const FOOT = 1;   // feet an arrow moves it
  const nudge = (x, y) => set({ at: { ...G.at, x: G.at.x + x * FOOT * perFoot(), y: G.at.y + y * FOOT * perFoot() }, laid: true }, 'Move it', 'move');
  function phone(back) {
    if (page) return;
    const el = h('section.np.np-maker', { id: 'gardenMaker', 'aria-label': 'Make a garden' }, h('div.np-maker-body'));
    page = { el, step: 'size', back, home: $('layoutGround').parentNode, next: $('layoutGround').nextSibling };
    el.prepend($('layoutGround'));
    if (guide) el.prepend(guide.top());
    document.body.append(el);
    M.lock(true, null, T.boxes);
    begin();
    hearing();
    App.onLeave(leaving);
    show('size');
  }
  function show(step) {
    page.step = step;
    page.el.dataset.step = step;
    drawPage();
    const box = boxOf(G, PAD);
    if (step === 'size') M.fitShapes([box], false, ...CLOSE);
    else if (!M.cover([G.at.x, G.at.y])) M.fitShapes([box], false, 1.2);
  }
  const ARROWS = [['left', -1, 0, 'Move it left'], ['down', 0, 1, 'Move it down'], ['up', 0, -1, 'Move it up'], ['right', 1, 0, 'Move it right']];
  function drawPage() {
    const body = page.el.querySelector('.np-maker-body'), on = liesOn(G), foot = (words, back, go, shut) => h('footer.np-maker-foot', Panel.key('Back', back, { look: 'white', big: true, hook: 'maker-back' }), Panel.key(words, go, { look: 'go', big: true, shut, hook: 'maker-go' }));
    if (page.step === 'size' && guide) {
      const { wide, long, sqft } = sizeOf(G), alone = !App.state.mapImageUrl && !T.plan().gardens.length;   // on bare ground with nothing beside it, one place is as good as another
      Panel.refill(body, [h('h1', guide.small), kindKeys(), h('div.np-maker-rows', rows(true)), h('p', { id: 'gmSum', role: 'status' }, `${Block.feet(wide)} by ${Block.feet(long)}, ${num(sqft)} sq ft of beds`), guide.line ? sayLine('Or say it') : null,
        h('footer.np-maker-foot', { 'data-one': true }, Panel.key(UI.own(G.name, 'Save '), () => (alone ? save() : show('lie')), { id: 'gmKeep', look: 'go', big: true, hook: 'maker-go' }))]);
      return;
    }
    if (page.step === 'size') {
      Panel.refill(body, [h('h1', { 'data-own': true }, G.name), h('div.np-maker-rows', rows(true)), sayLine('Or say it'), foot(`Keep ${G.name}`, leavePage, () => show('lie'))]);
      return;
    }
    // the arrows stay the same keys while one is held down
    if (body.dataset.step !== 'lie' || !body.querySelector('.np-maker-arrows')) {
      Panel.refill(body, [h('h1', 'Where does it lie?'), h('p', { id: 'gmLies', role: 'status', dataset: { hook: 'maker-lies' } }), h('div.np-maker-arrows', ARROWS.map(([icon, x, y, label]) => held('', () => nudge(x, y), { icon, look: 'white', label }))),
        h('div.np-maker-turns', held('Turn left', () => turnBy(-LITTLE), { look: 'white' }), held('Turn right', () => turnBy(LITTLE), { look: 'white' })), foot('It lies here', () => show('size'), save)]);
    }
    const line = $('gmLies');
    line.textContent = on ? `It lies on ${on}. Press open ground.` : 'Press the place on the picture';
    line.toggleAttribute('data-bad', !!on);
    body.querySelector('.np-maker-foot').lastChild.disabled = !!on;
    body.dataset.step = 'lie';
  }
  function save() {
    if (!G || liesOn(G)) return;
    const { garden, ops } = records();
    App.offLeave(leaving);
    if (!App.commit(`Make ${garden.name}`, ops)) {
      App.onLeave(leaving);
      return;
    }
    shut();
    if (guide) {
      guide.kept(garden);
      return;
    }
    App.setView('map');
    UI.toast(`${garden.name} is on the Map.`, { label: 'Undo', run: App.undo });
  }
  /** The page goes, and the ground back to where Edit layout has it. */
  function shut() {
    const { el, home, next } = page;
    stop();
    page = null;
    M.lock(false);
    App.offLeave(leaving);
    home.insertBefore($('layoutGround'), next);
    el.remove();
    Edit.refresh();
  }
  const waiting = () => !!G && G.touched;
  let asking = false;
  function leaving(go) {
    if (!page || !waiting()) return false;
    if (asking) return true;
    asking = true;
    Panel.askLeave(true).then(how => {
      asking = false;
      if (how !== 'drop') {
        if (guide) guide.stay();
        return;
      }
      shut();
      go();
    });
    return true;
  }
  function leavePage() {
    const { back } = page, go = () => {
      if (page) shut();
      if (back) back();
    };
    if (!leaving(go)) go();
  }
  M.watch((what, e) => {
    if (what !== 'tap' || !page || page.step !== 'lie') return;
    const [x, y] = M.toWorld(e.clientX, e.clientY);
    set({ at: { ...G.at, x, y }, laid: true }, 'Lay it there');
  });
  App.on('plan', () => {
    if (page) M.redraw();   // the ground it is laid on, as another device has changed it
  });

  root.LRFGardenMaker = { open, start, stop, take, give, escape, stays: () => guide && guide.stay(), phone, waiting, keep, draw, paint, press, drag, letGo, guide: by => {
    guide = by;
  }, line: hint => (G && !G.pots ? sayLine(hint) : null), leave: leavePage, redraw: () => page && drawPage(), name: () => (G ? G.name : ''), undo: () => goBack(past, ahead), redo: () => goBack(ahead, past), steps: () => ({ undo: past, redo: ahead }), now: () => G && { ...keepOf(G), ...sizeOf(G), on: liesOn(G) } };
})(window);
