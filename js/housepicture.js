/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A house drawn in three dimensions from its own record (js/housesdata.js `plan` and `gear`), with its cover see-through so that what runs inside is
 * seen: the heater glows gold, and a vent, louver or fan that is open or running is green. Both colors come only from what the controller was last read to ask for.
 *
 *   equipment(x)    what is read of a house: { heat, roof, sides, louvers, exhaust }. heat, louvers and exhaust: true or false; roof and sides: percent open;
 *                   null where the house has no such thing on the controller, or the reading does not carry it. null altogether for an old reading.
 *   words(x, set)   the same in words: { main, look: 'heat' | 'air' | null, more }. set: the house's settings, or null where they are not known
 *   draw(x)         the picture, or null for a house with no record of its shape. Decoration only: words() says the same beside it
 *
 * Measures are feet: x east, y up, z south, from the middle of the floor. The house is seen from the south-east, a little from above.
 * Where the record does not say where on a wall a thing hangs, it is drawn where such a thing usually does.
 */
(function (root) {
  'use strict';
  const { s } = root.LRFUI, H = root.LRFHouses, HC = root.LRFHouseControls;

  // ── what is read ──
  const fin = Number.isFinite;
  /** The controller's outputs that work one kind of thing in a house. */
  const outputsOf = (x, as) => Object.keys(x.drives || {}).filter(key => x.drives[key].as === as);
  const onController = (x, kind) => HC.VENT.includes(x.gear?.[kind]?.by);
  function equipment(x) {
    if (!x || !x.now || H.isOld(x, Date.now())) return null;
    const out = x.outputs || {}, gear = x.gear || {};
    const runs = as => {
      const seen = outputsOf(x, as).map(key => out[key]);
      return seen.includes(true) ? true : seen.length && seen.every(v => v === false) ? false : null;
    };
    const open = kind => (onController(x, kind) && fin(out[gear[kind].by]) ? out[gear[kind].by] : null);
    return { heat: runs('heater'), louvers: runs('louvers'), exhaust: runs('exhaust'), roof: open('ridge'), sides: open('sides') };
  }

  const and = list => new Intl.ListFormat('en').format(list), big = t => t[0].toUpperCase() + t.slice(1);
  function words(x, set) {
    const e = equipment(x);
    if (!e) return x && x.now ? { main: 'Not read', look: null, more: 'What runs now is not known' } : null;
    const heater = x.gear.boiler && !x.gear.heater ? 'boiler' : 'heater', both = onController(x, 'ridge') && onController(x, 'sides'), off = keys => !!set && keys.length > 0 && keys.every(key => set[key] && set[key].mode === 'OFF');
    const vents = !both ? [[onController(x, 'sides') ? 'side vents' : 'vent', e.roof ?? e.sides]] : e.roof === e.sides ? [['vents', e.roof]] : [['roof vents', e.roof], ['side vents', e.sides]];
    const known = vents.filter(([, pct]) => pct !== null), open = known.filter(([, pct]) => pct > 0).map(([name, pct]) => `${name} ${Math.round(pct)}% open`);
    // Between two copies of its log the service knows the heaters and fans but not how far the vents are open: a vent that is there and not read is named so, never left out or called shut.
    const has = as => outputsOf(x, as).length > 0, unread = [...(['ridge', 'sides'].some(kind => onController(x, kind)) ? vents.filter(([, pct]) => pct === null).map(([name]) => name) : []),
      ...(e.louvers === null && has('louvers') ? ['louvers'] : []), ...(e.exhaust === null && has('exhaust') ? ['fan'] : [])], blind = unread.length ? `${and(unread)} not read` : '';
    if (e.louvers) open.push('louvers open');
    if (e.exhaust) open.push('fan running');
    // What is shut is said as switched off only where every one of them is: a switched-off vent does not open however warm it gets.
    const shut = [...known.filter(([, pct]) => !(pct > 0)).map(([name]) => name), ...(e.louvers === false ? ['louvers'] : [])], still = e.exhaust === false;
    const keys = [...(e.louvers === null ? [] : outputsOf(x, 'louvers')), ...(e.exhaust === null ? [] : outputsOf(x, 'exhaust')), ...['ridge', 'sides'].filter((kind, i) => [e.roof, e.sides][i] !== null).map(kind => x.gear[kind].by)];
    const rest = off(keys) ? `${and([...shut, ...(still ? ['fan'] : [])])} switched off` : [shut.length ? `${and(shut)} shut` : '', still ? 'fan off' : ''].filter(Boolean).join(', ');
    const heat = e.heat === null ? (has('heater') ? `${heater} not read` : '') : e.heat ? `${heater} on` : `${heater} ${off(outputsOf(x, 'heater')) ? 'switched off' : 'off'}`;
    if (e.heat || !open.length) return { main: big(heat || 'heat not read'), look: e.heat ? 'heat' : null, more: big([...open, rest, blind].filter(Boolean).join(', ') || 'vents not read') };
    return { main: big(open[0]), look: 'air', more: big([...open.slice(1), rest, blind, heat].filter(Boolean).join(', ') || 'heat not read') };
  }

  // ── the drawing: one view, one light ──
  const RAD = Math.PI / 180, cP = Math.cos(30 * RAD), sP = Math.sin(30 * RAD), cT = Math.cos(13 * RAD), sT = Math.sin(13 * RAD);
  const X = p => p[0] * cP - p[2] * sP, Y = p => -p[1] * cT + (p[0] * sP + p[2] * cP) * sT, n2 = v => String(Math.round(v * 100) / 100);
  const line = pts => 'M' + pts.map(p => `${n2(X(p))} ${n2(Y(p))}`).join('L'), area = pts => line(pts) + 'Z';
  const UP = [0, 1, 0], EAST = [1, 0, 0], SOUTH = [0, 0, 1], LIGHT = [0.62, 0.6, 0.5];
  /** Each stuff in the light and in the shade. */
  const STUFF = Object.fromEntries(Object.entries({
    skin: '#ffffff #b3c9e0', glass: '#dcf3f8 #93c6e2', board: '#ecc98a #b98b4e', knee: '#fbf6ea #d9cdb6', steel: '#d9e0e4 #93a3b0', floor: '#dcd0b4 #b8ab8e',
    inside: '#e6eef0 #b7c9d6', pad: '#d6c59c #a99a78', bench: '#f2efe6 #c3c6c4', heater: '#e3ded2 #aaa89f'
  }).map(([name, pair]) => [name, pair.split(' ').map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)))]));
  const tone = (stuff, n, a = 1) => {
    const lit = Math.min(1, Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) * 1.3) * a, [lt, sh] = STUFF[stuff];
    return `rgb(${sh.map((v, i) => Math.round(v + (lt[i] - v) * Math.min(1, lit))).join(' ')})`;
  };
  const FRAME = '#ffffff', RIB = '#a5bac9', EDGE = '#7f97a6', DARK = '#4b585e', OPEN = '#2f8f6a', OPEN_EDGE = '#0f5a3f', HOT = '#f0a11e';
  const PITCH = 32 * RAD, FLAP = 38 * RAD, LIFT = 32 * RAD;   // the glass roof's slope, and how far a ridge vent and a glass vent light swing
  let glows = 0;

  const face = (pts, stuff, n, more = {}) => s('path', { d: area(pts), fill: tone(stuff, n, more.a), 'fill-opacity': more.o });
  const stroke = (d, color, width = 1) => s('path', { d, fill: 'none', stroke: color, 'stroke-width': width });
  /** The three faces of a box that are seen. */
  const box = (x0, x1, y0, y1, z0, z1, stuff) => [face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], stuff, UP), face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], stuff, EAST), face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], stuff, SOUTH)];
  /** A rectangle in the end wall. */
  const pane = (x, y, w, tall, z) => [[x - w / 2, y - tall / 2, z], [x + w / 2, y - tall / 2, z], [x + w / 2, y + tall / 2, z], [x - w / 2, y + tall / 2, z]];
  const disc = (x, y, r, z) => Array.from({ length: 24 }, (_, i) => [x + Math.cos(i * 15 * RAD) * r, y + Math.sin(i * 15 * RAD) * r, z]);

  /** Gold light about a thing that heats, wide and tall in the drawing's own feet. */
  function glow(at, rx, ry) {
    const id = `np-hp-glow-${++glows}`;
    return [s('radialGradient', { id }, s('stop', { offset: 0, 'stop-color': '#ffb028', 'stop-opacity': 0.95 }), s('stop', { offset: 0.45, 'stop-color': '#ffbe3c', 'stop-opacity': 0.42 }), s('stop', { offset: 1, 'stop-color': '#ffc850', 'stop-opacity': 0 })),
      s('ellipse', { 'data-part': 'heat', cx: n2(X(at)), cy: n2(Y(at)), rx, ry, fill: `url(#${id})` })];
  }
  /** How strongly a thing is drawn: faint where the house was read and this was not. An old reading grays the whole house instead. */
  const seenAs = (e, part) => (e && e[part] === null ? 0.4 : null);
  /** Louvers in the end wall: slats flat against the wall when shut, on edge over a dark opening when open. */
  function louver(x, y, size, z, open, opacity = null) {
    const n = 5, step = size / n, tall = open ? step * 0.26 : step * 0.8;
    return s('g', { opacity, 'data-part': 'louvers', 'data-open': String(!!open) }, s('path', { d: area(pane(x, y, size, size, z)), fill: open ? DARK : tone('steel', SOUTH), 'fill-opacity': open ? 1 : 0.3 }),
      Array.from({ length: n }, (_, i) => face(pane(x, y - size / 2 + step * (i + 0.5), size - 0.2, tall, z), 'steel', open ? UP : SOUTH, { a: 1.1, o: open ? 1 : 0.55 })), stroke(area(pane(x, y, size, size, z)), open ? OPEN : FRAME, open ? 2.5 : 1.5));
  }
  /** A fan in the end wall, seen through the house. */
  const fan = (x, y, r, z, on, opacity) => s('g', { opacity, 'data-part': 'exhaust', 'data-open': String(on) }, s('path', { d: area(disc(x, y, r, z)), fill: on ? OPEN : tone('steel', SOUTH), 'fill-opacity': on ? 0.9 : 0.8 }),
    [0, 120, 240].map(turn => s('path', { d: line([[x, y, z], [x + Math.cos(turn * RAD) * r * 0.8, y + Math.sin(turn * RAD) * r * 0.8, z]]), fill: 'none', stroke: on ? FRAME : DARK, 'stroke-width': 2 })), stroke(area(disc(x, y, r, z)), on ? OPEN_EDGE : EDGE, 1.5));
  const ground = (hw, hl) => {
    const pad = 3.6, pts = grow => [[-hw - grow, 0, -hl - grow], [hw + grow, 0, -hl - grow], [hw + grow, 0, hl + grow], [-hw - grow, 0, hl + grow]];
    return [s('path', { class: 'np-hp-pad', d: area(pts(pad - 1.4)), fill: tone('pad', UP), stroke: tone('pad', UP), 'stroke-width': 2.4 }), s('path', { d: area(pts(1)), fill: '#122220', 'fill-opacity': 0.14 })];
  };

  // ── an arched house: polycarbonate or film over bows ──
  /** The east half of its cross-section, from the ground to the ridge. */
  function arch(plan, hw) {
    if (plan.shape === 'tunnel') return Array.from({ length: 13 }, (_, i) => [Math.cos(i * 7.5 * RAD) * hw, Math.sin(i * 7.5 * RAD) * hw]);
    const side = 6, peak = hw >= 10 ? 13 : hw, a = [hw, side], b = [hw, (side + peak) / 2], c = [hw * 0.34, peak - hw * 0.34 * Math.tan(31 * RAD)], d = [0, peak];
    return [[hw, 0], ...Array.from({ length: 13 }, (_, i) => {
      const t = i / 12, u = 1 - t;
      return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
    })];
  }
  const between = (half, x) => {
    const i = Math.max(1, half.findIndex(p => p[0] <= Math.abs(x))), [a, b] = [half[i - 1], half[i]];
    return a[0] === b[0] ? b[1] : a[1] + (b[1] - a[1]) * (a[0] - Math.abs(x)) / (a[0] - b[0]);
  };
  function heater(x, z, half) {
    const y = 6, roof = between(half, x), top = roof + 2.3;
    return [box(x - 1.15, x + 1.15, y - 0.85, y + 0.85, z - 1, z + 1, 'heater'), s('path', { d: area(pane(x, y, 1.9, 1.2, z + 1)), fill: DARK }), stroke(line([[x, y + 0.85, z], [x, top, z]]) + line([[x - 0.5, top, z], [x + 0.5, top, z]]), EDGE, 2)];
  }
  function arched(x, plan, e) {
    const hw = plan.widthFt / 2, hl = plan.lengthFt / 2, half = arch(plan, hw), peak = half.at(-1)[1], west = half.slice(0, -1).reverse().map(([a, b]) => [-a, b]), round = [...half, ...west];
    const at = (pts, z) => pts.map(p => [p[0], p[1], z]), lean = (a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / l, (a[0] - b[0]) / l, 0];
    };
    const strip = (a, b, stuff, n, o) => face([[...a, hl], [...b, hl], [...b, -hl], [...a, -hl]], stuff, n, { o });
    // the vent is the top of the east side, hinged at the ridge
    const cut = plan.ridgeVent ? half.findIndex(p => peak - p[1] < 2) : half.length - 1, flap = half.slice(cut), side = half.slice(0, cut + 1), roof = [[0, peak], ...west];
    const slopes = west.map((b, i) => [roof[i], b]), toward = ([a, b]) => lean(a, b)[0] * sP * cT + lean(a, b)[1] * sT > 0, near = slopes.filter(toward), away = slopes.filter(q => !toward(q));   // the west side shows its outer face by the ridge and its inner face below
    const bows = Array.from({ length: Math.round(plan.lengthFt / 4) + 1 }, (_, i) => hl - i * plan.lengthFt / Math.round(plan.lengthFt / 4)), open = e?.roof || 0, turn = open / 100 * FLAP;
    const swung = flap.map(([a, b]) => [a * Math.cos(turn) - (b - peak) * Math.sin(turn), peak + a * Math.sin(turn) + (b - peak) * Math.cos(turn)]), tip = swung[0];
    const door = plan.doors.includes('south') ? (plan.shape === 'tunnel' ? 4 : Math.min(10, plan.widthFt * 0.4)) : 0, tall = 8, size = 3.1, main = plan.heaters.filter(q => q.role === 'controller');
    const corner = q => [(q.corner.includes('e') ? 1 : -1) * (hw - 2.4), (q.corner.includes('s') ? 1 : -1) * (hl - 2.6)];
    const each = Math.ceil((x.gear?.louvers?.n ?? plan.louvers ?? 0) / 2), louvers = Array.from({ length: each }, (_, i) => (i % 2 || each === 1 ? 1 : -1) * Math.min(hw - size / 2 - 1.2, door / 2 + 2 + size / 2));
    return [ground(hw, hl),
      face(at(round, -hl), 'inside', SOUTH, { a: 0.8 }), away.map(([a, b]) => strip(a, b, 'inside', [0.4, 0.4, 0], 0.9)),
      face([[-hw, 0, hl], [hw, 0, hl], [hw, 0, -hl], [-hw, 0, -hl]], 'floor', UP), stroke(bows.map(z => line(at(roof, z))).join(''), RIB, 0.8),
      plan.heaters.map(q => s('g', { opacity: main.includes(q) ? seenAs(e, 'heat') : 0.4 }, heater(...corner(q), half))),   // one on its own thermostat is not read: it hangs there faint, and is never lit
      Array.from({ length: plan.hafFans || 0 }, (_, i) => [(i % 2 ? 1 : -1) * hw * 0.48, 7.4, hl * (i < 2 ? 0.45 : -0.45)]).map(([a, b, z]) => stroke([90, 210, 330].map(d => line([[a, b, z], [a + Math.cos(d * RAD) * 0.8, b + Math.sin(d * RAD) * 0.8, z]])).join(''), DARK, 1.6)),
      // the cover, clear enough to see the floor and what hangs in the house
      side.slice(1).map((b, i) => strip(side[i], b, 'skin', lean(side[i], b), 0.42)), near.map(([a, b]) => strip(a, b, 'skin', lean(a, b), 0.6)), face(at(round, hl), 'skin', SOUTH, { o: 0.42 }),
      stroke(bows.map(z => line(at(side, z))).join('') + line([[...half[4], hl], [...half[4], -hl]]), RIB),
      [0, ...(plan.shape === 'tunnel' ? [] : [5])].map(y => face([[hw, y, hl], [hw, y, -hl], [hw, y + 0.9, -hl], [hw, y + 0.9, hl]], 'board', EAST, { a: 0.8 })),
      face([[-hw, 0, hl], [hw, 0, hl], [hw, 0.9, hl], [-hw, 0.9, hl]], 'board', SOUTH), stroke(line([[-hw, tall + 0.2, hl], [hw, tall + 0.2, hl]].map(p => [Math.sign(p[0]) * (hw - 0.6), p[1], p[2]])), EDGE, 1.5),
      door ? [face(pane(0, tall / 2, door, tall, hl), 'skin', SOUTH, { a: 1.3 }), stroke(area(pane(0, tall / 2, door, tall, hl)) + line([[0, 0, hl], [0, tall, hl]]), EDGE, 1), stroke(line([[-0.5, 3.4, hl], [-0.5, 4.8, hl]]) + line([[0.5, 3.4, hl], [0.5, 4.8, hl]]), DARK, 2)] : null,
      louvers.map(v => louver(v, Math.min(tall - 1, between(half, Math.abs(v) + size / 2) - size / 2 - 0.3), size, hl, e?.louvers, seenAs(e, 'louvers'))),
      x.gear?.shutter?.n && door ? s('g', { opacity: 0.45 }, louver(0, tall + 2, 2.8, hl, false)) : null,   // the peak's own fan has a thermostat of its own and is not read
      stroke(area(at(round, hl)) + line([[0, peak, hl], [0, peak, -hl]]) + line(at(half, -hl)), EDGE, 1.4),
      e?.heat ? main.map(corner).map(([a, z]) => [s('path', { d: area(pane(a, 6, 1.9, 1.2, z + 1)), fill: HOT }), glow([a, 6, z], 6.5, 6.5)]) : null,
      plan.ridgeVent ? s('g', { opacity: seenAs(e, 'roof'), 'data-part': 'roof', 'data-open': String(open > 0) }, open ? s('path', { d: area([...at(swung, hl), ...at(swung, -hl).reverse()]), fill: OPEN, stroke: OPEN_EDGE, 'stroke-width': 1.8 }) : [flap.slice(1).map((b, i) => strip(flap[i], b, 'skin', lean(flap[i], b))), stroke(area([...at(flap, hl), ...at(flap, -hl).reverse()]), EDGE)],
        open ? stroke(line([[...side.at(-1), hl], [...tip, hl]]) + line([[...side.at(-1), -hl], [...tip, -hl]]), OPEN_EDGE, 1.4) : null) : null];
  }

  // ── a glass house: glass over a knee wall, vent lights along the ridge and panes that open under the eave ──
  function glazed(x, plan, e) {
    const hw = plan.widthFt / 2, hl = plan.lengthFt / 2, knee = 2.8, eave = 8, peak = eave + hw * Math.tan(PITCH), tilt = [Math.sin(PITCH), Math.cos(PITCH), 0], door = 3.6, tall = 7, clear = 0.36;
    const bars = Array.from({ length: Math.round(plan.lengthFt / 2.5) + 1 }, (_, i) => hl - i * plan.lengthFt / Math.round(plan.lengthFt / 2.5)), long = 2.8, sill = 5.2, gear = x.gear || {};
    const east = (y0, y1) => [[hw, y0, hl], [hw, y1, hl], [hw, y1, -hl], [hw, y0, -hl]], end = z => [[-hw, knee, z], [-hw, eave, z], [0, peak, z], [hw, eave, z], [hw, knee, z]];
    /** A row of lights hinged along their top edge: at (hx, hy), so deep, hanging at `rest` below level and swung out by `turn`. */
    const lights = (part, pct, n, hx, hy, deep, rest, most) => {
      const a = rest - (pct || 0) / 100 * most, seg = plan.lengthFt / n, tip = [hx + deep * Math.cos(a), hy - deep * Math.sin(a)], open = pct > 0;
      return s('g', { opacity: seenAs(e, part), 'data-part': part, 'data-open': String(open) }, Array.from({ length: n }, (_, i) => {
        const z0 = hl - seg * i - 0.15, z1 = hl - seg * (i + 1) + 0.15, pts = [[hx, hy, z0], [...tip, z0], [...tip, z1], [hx, hy, z1]];
        return s('path', { d: area(pts), fill: open ? OPEN : tone('glass', tilt), 'fill-opacity': open ? 0.94 : 0.5, stroke: open ? OPEN_EDGE : FRAME, 'stroke-width': 1.6 });
      }));
    };
    const pipe = [[-hw + 0.9, 1.3, hl - 1], [-hw + 0.9, 1.3, -hl + 1], [hw - 0.9, 1.3, -hl + 1]], wide = 4.2;
    return [ground(hw, hl),
      face([[-hw, 0, hl], [hw, 0, hl], [hw, 0, -hl], [-hw, 0, -hl]], 'floor', UP), box(-hw, -hw + 0.6, 0, knee, -hl, hl, 'knee'), box(-hw, hw, 0, knee, -hl, -hl + 0.6, 'knee'),
      face(end(-hl), 'glass', SOUTH, { o: clear }), face([[-hw, knee, hl], [-hw, eave, hl], [-hw, eave, -hl], [-hw, knee, -hl]], 'glass', EAST, { o: clear * 0.7 }), face([[-hw, eave, hl], [0, peak, hl], [0, peak, -hl], [-hw, eave, -hl]], 'glass', UP, { o: clear * 0.6 }),
      stroke(bars.map(z => line([[-hw, knee, z], [-hw, eave, z], [0, peak, z]])).join(''), '#bcd2dc', 0.8),
      gear.exhaust?.n ? fan(0, eave + 0.4, 1.7, -hl, !!e?.exhaust, seenAs(e, 'exhaust')) : null,
      s('g', { opacity: seenAs(e, 'heat') }, stroke(line(pipe), e?.heat ? HOT : EDGE, e?.heat ? 3 : 1.6)),
      plan.benches === 'benches' ? [-hw + 1.6, hw - 1.6 - wide].map(b => [stroke([hl - 5.4, 0, -hl + 2.4].map(z => line([[b + wide - 0.3, 0, z], [b + wide - 0.3, 2.6, z]])).join(''), EDGE, 1), box(b, b + wide, 2.55, 2.7, -hl + 2, hl - 5, 'bench')]) : null,
      // the near glass and its frame
      face(east(knee, eave), 'glass', EAST, { o: clear }), face([[hw, eave, hl], [0, peak, hl], [0, peak, -hl], [hw, eave, -hl]], 'glass', tilt, { o: clear }), face(end(hl), 'glass', SOUTH, { o: clear }),
      box(hw - 0.6, hw, 0, knee, -hl, hl, 'knee'), box(-hw, -door / 2, 0, knee, hl - 0.6, hl, 'knee'), box(door / 2, hw, 0, knee, hl - 0.6, hl, 'knee'),
      stroke(bars.map(z => line([[hw, knee, z], [hw, eave, z], [0, peak, z]])).join('') + line([[-hw, eave, hl], [hw, eave, hl]]), FRAME, 1.2),
      face(pane(0, tall / 2, door, tall, hl), 'glass', SOUTH, { o: 0.6 }), stroke(area(pane(0, tall / 2, door, tall, hl)), FRAME, 1.8), stroke(line([[door / 2 - 0.5, 3.1, hl], [door / 2 - 0.5, 4.1, hl]]), DARK, 2),
      gear.louvers?.n ? [-1, 1].slice(0, gear.louvers.n).map(k => louver(k * (door / 2 + (hw - door / 2) / 2), 4.8, 2.8, hl, e?.louvers, seenAs(e, 'louvers'))) : null,
      stroke(area(end(hl)) + line([[hw, eave, hl], [hw, eave, -hl]]) + line([[0, peak, hl], [0, peak, -hl], [hw, eave, -hl], [hw, 0, -hl]]), '#a8c0cc', 1.5),
      gear.sides ? lights('sides', e?.sides, 7, hw, eave, eave - sill, 90 * RAD, 48 * RAD) : null, plan.ridgeVent ? lights('roof', e?.roof, 7, 0, peak, long, PITCH, LIFT) : null,
      e?.heat ? glow([-hw + 0.9, 2, 3], 11, 5) : null];
  }

  const SPARE = { l: 1.5, r: 0.5, t: 0.8, b: 1.4 };   // feet about the house: a heater's glow at its left, an open vent and a flue over it
  function draw(x) {
    const plan = x && x.plan;
    if (!plan || !plan.widthFt || !plan.lengthFt) return null;
    const e = equipment(x), hw = plan.widthFt / 2 + 3.6, hl = plan.lengthFt / 2 + 3.6, peak = plan.shape === 'glass' ? 8 + plan.widthFt / 2 * Math.tan(PITCH) : arch(plan, plan.widthFt / 2).at(-1)[1];
    const left = X([-hw, 0, hl]) - SPARE.l, right = X([hw, 0, -hl]) + SPARE.r, top = Y([0, peak, 3.6 - hl]) - SPARE.t, foot = Y([hw, 0, hl]) + SPARE.b;
    return s('svg', { class: 'np-hp', viewBox: [left, top, right - left, foot - top].map(n2).join(' '), preserveAspectRatio: 'xMidYMax meet', 'aria-hidden': 'true', 'data-look': e ? null : 'old' }, plan.shape === 'glass' ? glazed(x, plan, e) : arched(x, plan, e));
  }

  root.LRFHousePicture = { draw, words, equipment };
})(window);
