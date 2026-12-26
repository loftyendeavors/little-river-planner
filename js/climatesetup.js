/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Climate's Setup page (#1046): what each greenhouse has, one row a thing, opened in place, with the house drawn end on from the south
 * beside it. It is the one place these are changed: the record is js/housesdata.js with what the plan has over it (js/housecontrols.js),
 * and every change goes into the plan by the ordinary change path. A figure nobody gave reads "Not said", never 0. Nothing here is sent
 * to a controller. Below the houses stands which of the greenhouse service's emails go out; that is kept by the service, not in the plan. The kept drawing: docs/design/proposals/1046-824 on design/climate-setup-and-by-hand.
 *
 * start(view): { isOn, house, houses, show(yes, house, kind), turn(house), draw, close }. view: host, App, saved() (plan.lrfNext.houses),
 * mail(key) -> what the service has for 'mail' ('emergencies', 'all') and 'daily' ('on', 'off'), or nothing from one that cannot say,
 * setMail(key, to) -> a promise that fails with words for the page,
 * write(houses, label) -> taken or not, stamp(), names (house id -> what it is called), onShow, views (redraws the switch of houses).
 */
(function (root) {
  'use strict';
  const { roofOver, clothLight } = root.LRFCore;
  const HC = root.LRFHouseControls, K = root.LRFClimateKit, S = root.LRFClimateSet;
  const { clamp, el, clr } = K, { stepper } = S;
  const INK = '#13241c', EDGE = '#5d7064';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  /* the roof of a 26 ft gothic house, end on, in feet from the ridge's foot: its right half (js/climatescene.js's own line) */
  const PROF = [[0, 13], [0.874, 12.522], [1.828, 12.08], [2.841, 11.668], [3.896, 11.278], [4.974, 10.905], [6.056, 10.541], [7.123, 10.18], [8.158, 9.817], [9.14, 9.443], [10.052, 9.053], [10.875, 8.64], [11.59, 8.197], [12.179, 7.718], [12.623, 7.197], [12.903, 6.626], [13, 6], [13, 3], [13, 0]];
  const COL = { White: '#ffffff', Silver: '#c3cbd0', Black: '#2a3033', Green: '#4d7a56' };
  const MESH = {
    '50 mesh': ['Over 40%', 'Keeps out cucumber beetles. Its holes, 0.010 × 0.031 in., let aphids and thrips in and keep lady beetles out. Purdue’s tunnel trials on this beetle favored 25 mesh, though its own reports disagree on the size of the holes. Price it before this one goes in for good.'],
    '25 mesh': ['40%', 'Keeps out cucumber beetles and lets more air through. Aphids and thrips still get in.'],
    'Thrips net': ['Up to 85%', 'Keeps out thrips and everything larger, at a heavy cost in air.']
  };
  const FUEL = [['natural-gas', 'Natural gas'], ['propane', 'Propane'], ['oil', 'Oil']];
  const list = words => words.map(w => [w, w]);
  const num = v => Number(v).toLocaleString('en-US');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nb = s => s.replace(/(\d) (°F|am|pm|ft|in\.|cfm|mesh|Btu\/h)/g, '$1\u00a0$2').replace(/(House|Heat|Cool|Vent) ([AB1-4CD])\b/g, '$1\u00a0$2');
  const clock = h => (h === 12 ? 'noon' : (((Math.floor(h) + 11) % 12) + 1) + (h % 1 ? ':30' : '') + (h < 12 ? ' am' : ' pm'));
  const is = v => Number.isFinite(v);

  // ── the pictures of the rows ──
  const line = (d, w = 4) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const ARCH = 'M12 37V24C12 17 18 13 24 11C30 13 36 17 36 24V37';
  const ICON = {
    flame: '<path d="M24 11c2 6 9 9 9 17a9 9 0 0 1-18 0c0-4 2-6 4-8c0 3 1 4 3 5c-1-6 0-10 2-14Z" fill="currentColor"/>', vent: line('M15 19L33 12M15 28L33 21M15 37L33 30', 4.4),
    ridge: line('M11 36C11 25 17 18 24 15M37 36C37 28 34 22 30 19', 3.6) + line('M24 15L35 9', 4), side: line(ARCH, 3.4) + line('M19 31H29M25 27L29 31L25 35', 3),
    fan: '<g fill="currentColor">' + [0, 120, 240].map(a => `<path d="M24 24C25 17 29 12 34 13C37 17 32 23 24 24Z" transform="rotate(${a} 24 24)"/>`).join('') + '</g>',
    paddle: line('M24 11V22M10 27H20M28 27H38', 4) + '<rect x="19" y="21" width="10" height="9" rx="3" fill="currentColor"/>',
    net: line('M13 13H35V35H13ZM20.3 13V35M27.7 13V35M13 20.3H35M13 27.7H35', 2.4), door: line('M10 12H38', 3.4) + line('M13 17H21V37H13ZM27 17H35V37H27Z', 3),
    clock: line('M24 16V24L29 28', 3.4) + '<circle cx="24" cy="24" r="12.5" fill="none" stroke="currentColor" stroke-width="3.4"/>',
    cloth: line(ARCH + 'H12', 2.6) + line('M26 12.5C32 15 36 19 36.5 27', 6.5), house: line(ARCH + 'Z', 3.4)
  };
  const icon = n => `<svg class="cs-ic" viewBox="0 0 48 48" aria-hidden="true">${ICON[n]}</svg>`;
  const way = d => `<svg class="cs-way" viewBox="0 0 19 21" aria-hidden="true">${line(d === 'down' ? 'M9.5 2V18M2.5 11.5L9.5 18.5L16.5 11.5' : d === 'up' ? 'M9.5 19V3M2.5 9.5L9.5 2.5L16.5 9.5' : 'M2.5 7.5H16.5M2.5 13.5H16.5', d === 'same' ? 3 : 4)}</svg>`;
  const eff = (d, cls, b, t) => `<span class="cs-eff ${cls}">${way(d)}<b>${nb(b)}</b><em>${nb(t)}</em></span>`;

  /* ── what a thing is called, says and asks. g: group, i: icon, d: the line under the name, f: the figure at the right, x: its boxes
   * [field, name, unit or choices, step, low, high], u: what reads it ── */
  const each = (g, v, unit) => (is(v) ? [(g.n > 1 ? g.n + ' × ' : '') + num(v), unit] : null);
  const KIND = {
    heater: { g: 'Heat', n: 'Main heater', i: 'flame', d: (g, c) => c.on(g) + c.fuel(g), f: g => (is(g.btu) ? [num(g.btu), 'Btu/h'] : null), x: [['btu', 'Heat burned, Btu/h', '', 5000, 20000, 600000], ['fuel', 'Fuel', FUEL], ['by', 'Worked by']], u: 'night heat, gas' },
    backup: { g: 'Heat', n: 'Backup heater', i: 'flame', d: (g, c) => c.on(g) + c.fuel(g), f: g => (is(g.atF) ? [g.atF, '°F'] : null), x: [['atF', 'Comes on at', '°F', 1, 32, 60], ['btu', 'Heat burned, Btu/h', '', 5000, 20000, 600000], ['fuel', 'Fuel', FUEL]], u: 'lowest tonight, freeze alerts' },
    boiler: { g: 'Heat', n: 'Boiler', i: 'flame', d: (g, c) => c.on(g) + (is(g.atF) ? ', with a fail-safe thermostat' : ''), f: g => (is(g.atF) ? [g.atF, '°F at least'] : null), x: [['atF', 'Fail-safe holds', '°F', 1, 40, 70], ['btu', 'Heat burned, Btu/h', '', 5000, 20000, 600000], ['fuel', 'Fuel', FUEL]], u: 'lowest tonight' },
    ridge: { g: 'Air', n: 'Roof vent', i: 'ridge', d: (g, c) => c.on(g) + '. Along the ridge', f: g => each(g, g.long, 'ft'), x: [['long', 'Length', 'ft', 2, 2, 200], ['gap', 'Opens by', 'in.', 2, 4, 72], ['by', 'Worked by']], u: 'cooling, what a door adds' },
    sides: { g: 'Air', n: 'Roll-up sides', i: 'side', d: (g, c) => c.on(g), f: g => each(g, g.long, 'ft'), x: [['long', 'Length', 'ft', 2, 2, 200], ['by', 'Worked by']], u: 'cooling' },
    louvers: { g: 'Air', n: 'Louvers', i: 'vent', d: (g, c) => c.on(g) + '. In the end walls', f: g => each(g, g.size, 'in.'), x: [['n', 'How many', '', 1, 1, 12], ['size', 'Size', 'in. square', 6, 12, 72], ['by', 'Worked by']], u: 'cooling, what a door adds' },
    shutter: { g: 'Air', n: 'Shutter fan', i: 'fan', d: (g, c) => c.on(g) + (c.netted ? '' : '. In the peak'), f: g => each(g, g.cfm, 'cfm'), x: [['n', 'How many', '', 1, 1, 8], ['cfm', 'Air, each', 'cfm', 100, 300, 30000], ['by', 'Worked by']], u: 'cooling' },
    exhaust: { g: 'Air', n: 'Exhaust fan', i: 'fan', d: (g, c) => c.on(g), f: g => each(g, g.cfm, 'cfm'), x: [['n', 'How many', '', 1, 1, 8], ['cfm', 'Air, each', 'cfm', 100, 300, 30000], ['by', 'Worked by']], u: 'cooling' },
    haf: { g: 'Air', n: 'Circulation fans', i: 'fan', d: (g, c) => c.on(g), f: g => each(g, g.cfm, 'cfm'), x: [['n', 'How many', '', 1, 1, 16], ['cfm', 'Air, each', 'cfm', 100, 300, 30000], ['by', 'Worked by']], u: 'damp nights. They mix the air and do not cool it' },
    paddle: { g: 'Air', n: 'Ceiling fans', i: 'paddle', d: (g, c) => c.on(g), f: g => (is(g.n) ? [g.n, ''] : null), x: [['n', 'How many', '', 1, 1, 8], ['by', 'Worked by']], u: 'damp nights. They mix the air and do not cool it' },
    net: { g: 'Doors and cover', n: 'Bug net', i: 'net', d: () => 'Over the roll-up sides, for good', f: g => (g.mesh ? [g.mesh.replace(' mesh', ''), g.mesh.includes('mesh') ? 'mesh' : ''] : null), x: [['mesh', 'Net', list(Object.keys(MESH))]], u: 'cooling. Every opening counts for less air' },
    doors: { g: 'Doors and cover', n: 'Doors', i: 'door', d: (g, c) => (c.netted ? 'Kept shut: this house is netted' : g.n > 1 ? 'North and south ends' + (g.kind === 'Slides' ? '. Two leaves that slide' : '') : 'South end' + (g.kind === 'Slides' ? '. It slides' : '')), f: g => (is(g.wide) && is(g.high) ? [g.wide + ' × ' + g.high, 'ft'] : null), x: [['wide', 'Width, fully open', 'ft', 0.5, 2, 20], ['high', 'Height', 'ft', 0.5, 5, 14], ['kind', 'Opens', list(['Slides', 'Swings'])]], u: 'cooling, night heat, damp nights' },
    usual: { g: 'Doors and cover', n: 'Usual door day', i: 'clock', d: g => (g.set ? `${g.which === 'Both' ? 'Both doors' : g.which + ' door'}, ${g.far === 'Half' ? 'half way' : 'all the way'}, on days over ${g.t} °F` : 'So an unmarked day is not counted as shut'), f: g => (g.set && is(g.o) && is(g.c) ? [clock(g.o).replace(/ .m/, '') + ' to ' + clock(g.c), ''] : null), x: [['which', 'Doors', list(['Both', 'North', 'South'])], ['far', 'How far', list(['Half', 'All the way'])], ['o', 'Open at', 'h', 0.5, 5, 20], ['c', 'Shut at', 'h', 0.5, 6, 21], ['t', 'Only over', '°F outside', 5, 45, 95]], u: 'every door sum, until you press a door that day' },
    cloth: { g: 'Doors and cover', n: 'Shade cloth', i: 'cloth', d: g => [g.color, is(g.wide) && is(g.long) ? `${g.wide} × ${g.long} ft` : '', g.side === 'Both' ? 'both sides' : g.side === 'Whole roof' ? 'over the whole roof' : g.side ? g.side.toLowerCase() + ' side' : ''].filter(Boolean).join(', '), f: g => (is(g.op) ? [g.op + '%', 'shade'] : null), x: [['side', 'Side'], ['op', 'Shade', '%', 5, 10, 70], ['color', 'Color', list(Object.keys(COL))], ['wide', 'Width', 'ft', 2, 4, 60], ['long', 'Length', 'ft', 4, 12, 48], ['weave', 'Weave', list(['Knitted', 'Woven', 'Aluminized'])]], u: 'light on the crop, water need, Scout’s dates' },
    house: { g: 'The house', n: 'Size and cover', i: 'house', d: g => [g.cover, is(g.wide) && is(g.long) ? `${num(Math.round(g.wide * g.long))} sq ft of floor` : ''].filter(Boolean).join(', '), f: g => (is(g.wide) && is(g.long) ? [g.wide + ' × ' + g.long, 'ft'] : null), x: [['wide', 'Width', 'ft', 1, 8, 60], ['long', 'Length', 'ft', 1, 10, 300], ['cover', 'Cover', list(['Polycarbonate', 'Poly film', 'Glass'])]], u: 'every figure' }
  };
  const ORDER = Object.keys(KIND);
  /* what may be added where the house has none; anything taken out of a house may be put back too */
  const ADDS = ['net', 'exhaust', 'sides', 'cloth', 'ridge'];
  const STAYS = ['house', 'heater', 'boiler', 'doors', 'usual'];
  const SUB = { a: 'Rimol Northpoint', b: 'Rimol Northpoint', glass: 'Glass house. Benches', cuke: 'Rimol Bobcat. Being built, so it is not under Now yet' };

  // ── the house, end on from the south. Feet: x east, y up ──
  const along = (P, a, b, off, sd) => {
    let s = 0;
    const o = [];
    for (let i = 1; i < P.length; i++) {
      const p = P[i - 1], q = P[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / L, (q[0] - p[0]) / L], k = Math.max(1, Math.ceil(L / 0.5));
      for (let j = 0; j <= k; j++) { const t = j / k, u = s + L * t; if (u >= a - 0.01 && u <= b + 0.01) o.push([sd * (p[0] + (q[0] - p[0]) * t + n[0] * off), p[1] + (q[1] - p[1]) * t + n[1] * off]); }
      s += L;
    }
    return o;
  };
  const xy = p => p[0].toFixed(2) + ' ' + (-p[1]).toFixed(2), path = (P, z = '') => 'M' + P.map(xy).join('L') + z;
  /** The drawing of one house, and where each thing's tag points, in feet. G: what stands in it, each thing by its kind. */
  function section(G, look, w, h, phone) {
    const glass = look === 'glass', size = G.house || {}, wide = is(size.wide) ? clamp(size.wide, 8, 60) : 26, k = wide / 26;
    const P = glass ? [[0, 11.5], [3.5, 9.1], [7, 6.7], [7, 0]].map(([x, y]) => [x * wide / 14, y]) : PROF.map(([x, y]) => [x * k, y * (k < 1 ? 10.6 / 13 : 1)]);
    const W = P[P.length - 1][0], top = P[0][1], pf = Math.min(w / (2 * W + (phone ? 9 : 5)), h / (top + (phone ? 5.5 : 7))), vw = w / pf, vh = h / pf, gy = vh * 0.2, x0 = -vw / 2, y0 = -(vh - gy);
    const pins = { _: { pf, x0, y0, W } }, pin = (key, x, y) => { pins[key] = [x, y]; }, hot = (key, body) => (G[key] ? `<g class="cset-hot" data-k="${key}">${body}</g>` : '');
    const small = !glass && W < 10, at = (mine, little) => (glass ? mine : small ? little : null);
    const wall = [...P.map(([x, y]) => [-x, y])].reverse().concat(P.slice(1));
    const A = (x, y, ww, hh, fill, more = '') => `<rect x="${(x - ww / 2).toFixed(2)}" y="${(-y - hh).toFixed(2)}" width="${ww}" height="${hh}" fill="${fill}" ${more}/>`, st = (c = EDGE, s = 0.16) => `stroke="${c}" stroke-width="${s}"`;
    const fan = (x, y, r, n, run, box) => `${box ? A(x, y - r - 0.18, 2 * r + 0.36, 2 * r + 0.36, '#aebbb9', st('#7c8f8b', 0.12) + ' rx=".16"') : ''}<circle cx="${x}" cy="${-y}" r="${r}" fill="${box ? '#54666a' : '#fff'}" ${st('#6b7d7a', 0.13)}/><g class="${run ? 'fs-setup-fan' : ''}" style="transform-origin:${x}px ${-y}px"><g transform="translate(${x} ${-y})" fill="${box ? '#dfe7ea' : '#7fa3b5'}">${[...Array(n)].map((_, i) => `<path d="M0 0C${r * 0.12} ${-r * 0.5} ${r * 0.62} ${-r * 0.9} ${r * 0.42} ${-r * 0.93}C0 ${-r * 0.98} ${-r * 0.28} ${-r * 0.5} 0 0Z" transform="rotate(${360 / n * i})"/>`).join('')}</g></g>`;
    const louvre = (x, y, s) => A(x, y, s, s, '#fff', st('#8b9a97', 0.12) + ' rx=".12"') + [...Array(5)].map((_, i) => A(x, y + 0.2 + i * (s - 0.4) / 5, s - 0.5, (s - 0.4) / 5 - 0.14, '#9fb0b2')).join('');
    const heat = (x, y, main) => `<path d="M${x - 1} ${-y - 1.9}V${-y - 3}M${x + 1} ${-y - 1.9}V${-y - 3}" ${st('#6b7d7a', 0.12)}/>` + A(x, y, 3.2, 1.9, '#f4f5f1', st('#6b7d7a', 0.14) + ' rx=".22"') + [0.42, 0.86, 1.3].map(q => A(x - 0.35, y + q, 1.7, 0.2, main ? '#e3a23c' : '#b9c4bd', 'rx=".1"')).join('') + `<circle cx="${x + 1.1}" cy="${-y - 1.4}" r=".17" fill="${main ? '#e3a23c' : '#b9c4bd'}"/>`;
    const trees = (dx, s, c) => { let t = ''; for (let i = 0; i < Math.ceil(vw / 5.5) + 1; i++) { const q = x0 + i * 5.5 + dx, r = (2 + ((i * 37 + dx * 10) % 10) / 8) * s; t += `<ellipse cx="${q.toFixed(1)}" cy="${(-gy * 0.35 - 1.2 * s).toFixed(2)}" rx="${(3.4 * s).toFixed(2)}" ry="${Math.abs(r).toFixed(2)}" fill="${c}"/>`; } return t; };
    let o = trees(1.4, 1.5, '#86b5a0') + trees(-1, 0.95, '#4a8d64') + `<rect x="${x0}" y="${-gy * 0.35}" width="${vw}" height="${gy * 1.4}" fill="url(#csetG)"/><path d="M${-W - 1.6} 0H${W + 1.6}L${W + 2.2} .7H${-W - 2.2}Z" fill="#e2cf9f"/>`;
    /* the shell */
    const shell = `<path d="${path(wall, 'Z')}" fill="${glass ? '#e4f0ea' : small ? '#e9eef0' : '#d7e1ee'}" fill-opacity="${glass ? 0.8 : 0.94}"/>${glass ? `${A(0, 0, 2 * W, 2.6, '#efe6d3')}${[-4.6, -2.3, 2.3, 4.6].map(x => `<path d="M${x} -2.6V${-(11.5 - Math.abs(x) * 0.686)}" ${st('#fff', 0.14)}/>`).join('')}<path d="M${-W} -6.7H${W}" ${st('#fff', 0.16)}/>` : `${[-0.62, -0.31, 0.31, 0.62].map(q => { const x = q * W, p = P.find(v => v[0] >= Math.abs(x)) || P[P.length - 1]; return `<path d="M${x.toFixed(2)} 0V${(-p[1]).toFixed(2)}" ${st('#b4c2d2', 0.1)}/>`; }).join('')}${A(0, 0, 2 * W, 0.8, '#c98f4a')}`}<path d="${path(wall)}" fill="none" ${st(glass ? '#8fa79b' : '#6e7f86', 0.26)} stroke-linejoin="round"/>`;
    o += G.house ? hot('house', shell) : shell;
    pin('house', W * 0.55, top * 0.62);
    if (G.sides) o += hot('sides', [-1, 1].map(s => (glass ? A(s * (W - 0.12), 3, 0.42, 2.6, '#8fb9cf', st('#5d7f92', 0.1)) : `${A(s * (W - 0.02), 1, 0.3, 3.6, '#dbe7ee', st('#8aa0ab', 0.08))}<circle cx="${s * (W + 0.18)}" cy="-4.8" r=".42" fill="#fff" ${st('#6e7f86', 0.14)}/>`)).join(''));
    pin('sides', W, glass ? 4.4 : 4.9);
    if (G.net) o += hot('net', [-1, 1].map(s => `<rect x="${s > 0 ? W - 0.1 : -W - 0.5}" y="-4.5" width=".6" height="3.6" fill="url(#csetN)" ${st('#5d7064', 0.1)}/>`).join(''));
    pin('net', W + 0.2, 2.8);
    if (G.doors) {   // two leaves on a rail, or one
      const d = G.doors, dw = Math.min(is(d.wide) ? d.wide : 3, 2 * W - 2), dh = Math.min(is(d.high) ? d.high : 6.8, glass ? 6.4 : top - 2), slides = d.kind === 'Slides';
      o += hot('doors', slides && dw >= 6 ? `${A(0, 0.1, dw, dh, '#7fa787')}${[-1, 1].map(s => A(s * dw / 4, 0.1, dw / 2, dh, '#fbfdfc', st('#97a59e', 0.12))).join('')}<path d="M${-dw - 0.3} ${-dh - 0.3}H${dw + 0.3}" ${st('#7c8a86', 0.26)} stroke-linecap="round"/><path d="M-.4 ${-dh * 0.42}v-.9M.4 ${-dh * 0.42}v-.9" ${st('#6b7d7a', 0.14)} stroke-linecap="round"/>`
        : `${A(0, 0.1, dw, dh, '#fbfdfc', st('#97a59e', 0.12))}<circle cx="${dw / 2 - 0.4}" cy="${-dh * 0.45}" r=".14" fill="#6b7d7a"/>${slides ? `<path d="M${-dw / 2 - 0.2} ${-dh - 0.3}H${dw * 1.2}" ${st('#7c8a86', 0.22)} stroke-linecap="round"/>` : ''}`);
      pin('doors', -1, dh * 0.72);
      pin('usual', -1, dh * 0.72);
    }
    if (G.louvers) {
      const s = clamp((is(G.louvers.size) ? G.louvers.size : 24) / 12, 1.4, 3.4), x = at(4.5, 4.8) ?? 6.4 * k, y = at(3.4, 2.4) ?? 2.6, two = !(G.louvers.n === 1);
      o += hot('louvers', (two ? [-x, x] : [x]).map(q => louvre(q, y, s)).join(''));
      pin('louvers', two ? -x : x, y + s / 2);
    }
    if (G.heater) { o += hot('heater', heat(-8.7 * k, 6.3, true)); pin('heater', -8.7 * k, 7.6); }
    if (G.backup) { o += hot('backup', heat(8.7 * k, 6.3, false)); pin('backup', 8.7 * k, 7.6); }
    if (G.boiler) { const x = -5.1 * W / 7; o += hot('boiler', A(x, 0.2, 1.9, 2.7, '#f4f5f1', st('#6b7d7a', 0.14) + ' rx=".22"') + `<circle cx="${x}" cy="-2.1" r=".42" fill="#fff" ${st('#6b7d7a', 0.12)}/>` + A(x, 0.6, 1.1, 0.55, '#e3a23c', 'rx=".12"')); pin('boiler', x, 2.1); }
    if (G.haf) { const x = small ? 5.9 : 11 * k, y = small ? 6 : 4.5; o += hot('haf', [-x, x].map(q => fan(q, y, 0.88, 3, true)).join('')); pin('haf', -x, y); }
    if (G.paddle) {
      const x = at(2.6, 2.6) ?? 3.7 * k, y = at(7.4, 7.4) ?? 9.7;
      o += hot('paddle', [-x, x].map(q => `<path d="M${q} ${-y}v-1.1" ${st('#6b7d7a', 0.12)}/><g class="fs-setup-sweep" style="transform-origin:${q}px 0"><rect x="${q - 1.5}" y="${-y - 0.02}" width="3" height=".2" rx=".1" fill="#7fa3b5"/></g><rect x="${q - 0.32}" y="${-y - 0.2}" width=".64" height=".5" rx=".16" fill="#54666a"/>`).join(''));
      pin('paddle', -x, y);
    }
    for (const key of ['shutter', 'exhaust']) {
      if (!G[key]) continue;
      const y = (at(8.6, 8.6) ?? 10.7) - (key === 'exhaust' && G.shutter ? 2.2 : 0);
      o += hot(key, fan(0, y, glass || small ? 0.68 : 0.8, 4, false, true));
      pin(key, 0, y);
    }
    if (G.ridge) {   // lifted off the ridge on the east
      o += hot('ridge', `<g transform="rotate(${glass ? -20 : -17} 0 ${-top})"><path d="${path(along(P, 0, glass ? 2.4 : 3.3, 0.1, 1))}" fill="none" ${st('#fff', 0.5)} stroke-linecap="round"/><path d="${path(along(P, 0, glass ? 2.4 : 3.3, 0.1, 1))}" fill="none" ${st('#7fa9c0', 0.26)} stroke-linecap="round"/></g>`);
      pin('ridge', 2.2, top + 0.5);
    }
    if (G.cloth) {
      const C = G.cloth, whole = C.side === 'Whole roof', a = G.ridge ? 3.4 : 0.2, span = is(C.wide) ? C.wide : 20, low = small ? 99 : 21;
      for (const s of whole ? [0] : C.side === 'Both' ? [1, -1] : C.side === 'West' ? [-1] : C.side === 'East' ? [1] : []) {
        const q = path(whole ? [...along(P, 0, span / 2, 0.42, -1).reverse(), ...along(P, 0, span / 2, 0.42, 1)] : along(P, a, Math.min(a + span, low), 0.42, s));
        o += hot('cloth', `<path class="cset-cl" d="${q}" fill="none" stroke="${C.color === 'Black' ? '#111' : '#33453c'}" stroke-width=".74" stroke-linecap="round"/><path d="${q}" fill="none" stroke="${COL[C.color] || COL.White}" stroke-width=".5" stroke-linecap="round"/>`);
      }
      const mid = along(P, whole ? 0 : a, whole ? span / 2 : Math.min(a + span, 21), 0.42, C.side === 'West' ? -1 : 1);
      if (mid.length) pin('cloth', ...mid[Math.floor(mid.length * 0.32)]);
    }
    return { pins, svg: `<svg class="cset-svg" viewBox="${x0.toFixed(2)} ${y0.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}" role="img"><defs><linearGradient id="csetG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fcb7e"/><stop offset="1" stop-color="#6fae4e"/></linearGradient><pattern id="csetN" width=".34" height=".34" patternUnits="userSpaceOnUse"><rect width=".34" height=".34" fill="#eef3ee"/><path d="M0 0H.34M0 0V.34" stroke="${EDGE}" stroke-width=".07"/></pattern></defs>${o}</svg>` };
  }

  /** A thing with only what can be drawn and said: a figure that is no number, or a choice that is no choice of ours, is not said. */
  function clean(kind, g) {
    const out = { ...g };
    for (const [field, , unit] of KIND[kind].x) {
      if (field === 'by' || out[field] === undefined) continue;
      if (Array.isArray(unit) ? !unit.some(o => o[0] === out[field]) : field !== 'side' && !is(out[field])) delete out[field];
    }
    if (out.side !== undefined && !['West', 'East', 'Both', 'Whole roof'].includes(out.side)) delete out.side;
    for (const field of ['n', 'atF', 'btu', 'long']) if (out[field] !== undefined && !is(out[field])) delete out[field];
    return out;
  }
  const phone = () => document.body.classList.contains('phone');

  function start(view) {
    const { host, App } = view;
    let on = false, who = 'a', pick = '', adding = false, done = null, shown = '', G = {}, pins = {}, ro = null;
    const data = id => root.LRFHousesData.find(r => r.id === id);
    const house = () => HC.record(data(who), (view.saved() || {})[who]);
    const houses = () => root.LRFHousesData.map(r => r.id);
    const name = id => (data(id).offController ? data(id).name : view.names()[id] || data(id).name);
    /** What stands in the house, by kind: what is there, and nothing that was taken out. */
    function things() {
      const gear = house().gear || {};
      return Object.fromEntries(ORDER.filter(k => gear[k] && gear[k].by !== 'none').map(k => [k, clean(k, gear[k])]));
    }
    const nameOf = k => (k === 'sides' && who === 'glass' ? 'Side vents' : k === 'ridge' && who === 'glass' ? 'Roof vents' : k === 'doors' && G.doors && G.doors.n === 1 ? 'Door' : KIND[k].n);
    /** The output a thing is on: the boiler's own thermostat is its fail-safe, and Heat 1 fires it. */
    const port = (k, g) => (k === 'boiler' && g.by === 'own' ? Object.keys(house().drives || {}).find(key => house().drives[key].as === 'heater') || 'own' : g.by);
    const handWord = k => (HC.GEAR[k] && HC.GEAR[k].hand) || 'By hand';
    function onWords(k, g) {
      const by = port(k, g), others = HC.CODE[by] ? Object.keys(G).filter(o => o !== k && HC.GEAR[o] && port(o, G[o]) === by) : [];
      if (!by || by === 'ask') return 'What works it is not said';
      if (by === 'always') return 'Always on, on no controls';
      if (by === 'own') return 'On a thermostat of its own';
      if (by === 'motor') return 'Worked by a motor';
      if (by === 'hand') return handWord(k);
      const word = HC.CODE[by] || (HC.PORTS.find(p => p.key === by) || {}).name;
      return word ? 'On ' + word + (others.length ? ', with the ' + others.map(o => nameOf(o).toLowerCase()).join(' and the ') : '') : 'What works it is not said';
    }
    const words = k => ({ netted: !!G.net, on: g => onWords(k, g), fuel: g => { const f = FUEL.find(x => x[0] === g.fuel); return f ? '. ' + f[1] : ''; } });
    /** Where a thing's figures came from: the grower's own change carries the day it was made. */
    function source(g) {
      if (g.src !== 'You') return g.src || '';
      const d = new Date(g.at);
      return is(d.getTime()) ? `Your word, ${MON[d.getMonth()]} ${d.getDate()}` : 'Your word';
    }

    // ── changing it ──
    /** Whether the last change on the page is still the last change of the plan, and so can be taken back here. */
    const mine = () => { const l = App.lastChange(); return !!done && done.who === who && !!l && l.kind === 'saved' && l.canUndo && l.at === done.at; };
    /** Things of the house changed in one step: [[kind, fields]]. Presses of the same box in a row are one step, so one Undo takes them all back. */
    function change(kind, sets, more = {}) {
      const r = data(who), saved = view.saved() || {};
      let next = saved[who];
      for (const [k, fields] of sets) next = HC.putThing(r, next, k, fields, view.stamp()) || next;
      if (next === saved[who]) return false;
      const all = { ...saved, [who]: next };
      if (more.series && mine() && done.series === more.series) App.undo({ quiet: true });
      if (!view.write(all, 'Greenhouse equipment')) return false;
      done = { who, kind, at: App.lastChange().at, ...more };
      return true;
    }
    /** The ways a thing can be worked: the outputs that can take it, then what needs none. */
    const ways = k => [...HC.PORTS.filter(p => p.takes.includes(k)).map(p => [p.key, p.name]), ['own', 'Own thermostat'], ['always', 'Always on'], ['hand', handWord(k)], ['motor', 'Motor'], ['ask', 'Not said']];
    const choices = (k, field, unit) => (field === 'by' ? ways(k) : field === 'side' ? list(G.ridge ? ['West', 'East', 'Both'] : ['West', 'East', 'Whole roof']) : unit);
    function setField(k, field, value) {
      const sets = [[k, { [field]: value }]];
      if (field === 'by') sets[0][1].next = '';
      /* the width is the grower's: it changes only where the cloth goes over the whole roof, or comes off it */
      if (k === 'cloth' && field === 'side' && G.house && is(G.house.wide) && (value === 'Whole roof' || G.cloth.side === 'Whole roof')) sets[0][1].wide = value === 'Whole roof' ? roofOver(G.house.wide) : 20;
      if (k === 'cloth' && field === 'weave' && value === 'Aluminized') sets[0][1].color = 'Silver';
      if (k === 'cloth' && field === 'color' && value !== 'Silver' && G.cloth.weave === 'Aluminized') sets[0][1].weave = null;
      change(k, sets);
    }
    function step(k, field, sign) {
      const [, , , by, lo, hi] = KIND[k].x.find(q => q[0] === field), g = things()[k];
      if (!g) return;
      const v = g[field], next = is(v) ? clamp(+(v + by * sign).toFixed(1), lo, hi) : lo;
      if (next === v) return;
      change(k, [[k, { [field]: next }]], { series: k + '.' + field });
      draw();
    }
    /** Putting a roof vent in or taking it out changes what the cloth's sides can be. */
    function withCloth(sets, ridge) {
      const c = G.cloth;
      if (!c || !G.house || !is(G.house.wide)) return sets;
      if (ridge && c.side === 'Whole roof') sets.push(['cloth', { side: 'Both', wide: 20 }]);
      if (!ridge && c.side === 'Both') sets.push(['cloth', { side: 'Whole roof', wide: roofOver(G.house.wide) }]);
      return sets;
    }
    function drop(k) {
      const gone = nameOf(k);
      let sets = [[k, { by: 'none', next: '' }]];
      if (k === 'ridge') sets = withCloth(sets, false);
      if (change(k, sets, { gone })) pick = '';
    }
    function add(k) {
      const base = (data(who).gear || {})[k];
      let fields = {};
      if (HC.GEAR[k]) {
        fields = { by: base && base.by !== 'none' ? base.by : 'ask' };
        if (['exhaust', 'shutter', 'louvers', 'haf', 'paddle'].includes(k) && !(base && base.n)) fields.n = 1;
      } else if (!base && k === 'net') fields = { mesh: '50 mesh' };
      else if (!base && k === 'cloth') {
        const h = G.house || {}, ridge = !!G.ridge, wide = !ridge && is(h.wide) ? roofOver(h.wide) : 20;
        fields = { color: 'White', op: 30, side: ridge ? 'East' : 'Whole roof', wide, long: is(h.long) ? h.long : 48 };
      }
      let sets = [[k, fields]];
      if (k === 'ridge') sets = withCloth(sets, true);
      if (change(k, sets)) { pick = k; adding = false; }
    }

    // ── the page ──
    /** What more is said of a thing when its row is opened. */
    function more(k, g) {
      const r = data(who);
      if (k === 'cloth') {
        const h = G.house;
        if (!h || ![h.wide, h.long, g.wide, g.long, g.op].every(is) || !g.side) return '';
        const am = r.hotAm2026, best = is(am) && (am > 50 ? 'East' : 'West'), n = is(am) && (g.side === 'East' ? am : 100 - am);
        const second = g.side === 'Whole roof' ? eff('same', '', 'All day', 'one piece over the ridge, morning and afternoon alike') : !is(am) ? '' : g.side === 'Both' ? eff('same', '', 'All day', 'two pieces, for twice the light')
          : g.side === best ? eff('up', 'less', n + '%', 'of the hours over 90 °F come while the sun is on this side') : eff('up', 'less', (100 - n) + '%', `of the hours over 90 °F on the ${best.toLowerCase()}, against ${n}% on this side`);
        return `<div class="cset-say">${eff('down', 'more', clothLight(g, h, !!G.ridge) + '%', 'of a clear July day’s light')}${second}</div>`;
      }
      if (k === 'net') {
        const m = MESH[g.mesh];
        return m ? `<div class="cset-say">${eff('down', 'more', m[0], 'less air through the sides, estimated')}</div><p class="cset-p">${m[1]}</p>` : '';
      }
      if ((k === 'heater' || k === 'backup') && is(g.btu) && r.gas) {
        if (g.fuel && g.fuel !== 'natural-gas') return `<p class="cset-p">The price of ${g.fuel} is not known, so what it costs reads Not said.</p>`;
        return `<p class="cset-p">${nb(`At full fire it burns ${+(g.btu / 1e5).toFixed(2)} therms an hour, about $${(g.btu / 1e5 * r.gas.dollarsPerTherm).toFixed(2)}.`)}</p>`;
      }
      if (k === 'doors' && !G.net && g.wide >= 6) return `<p class="cset-p">Half open counts as ${nb(g.wide / 2 + ' ft')}.</p>`;
      if (k === 'shutter' && g.by === 'own' && HC.CODE[g.next] && !Object.values(G).some(o => o.by === g.next)) return `<p class="cset-p">${nb(`You want it on the controller. ${HC.CODE[g.next]} is free.`)}</p>`;
      return '';
    }
    function box(k, g, [field, label, unit]) {
      const of = choices(k, field, unit);
      const row = el('div', 'cset-f'), words = row.appendChild(el('span', null, label));
      if (Array.isArray(of)) {
        const v = field === 'by' ? port(k, g) || 'ask' : g[field];
        if (v === undefined || v === null) words.appendChild(el('small', null, 'Not said'));
        if (of.length > 5) {
          const s = row.appendChild(el('select', 'cset-sel'));
          s.setAttribute('aria-label', label);
          s.dataset.at = `${k}.${field}`;
          for (const [value, word] of of) s.add(new Option(word, value, false, value === v));
          s.addEventListener('change', () => { setField(k, field, s.value); draw(); });
        } else {
          const s = row.appendChild(el('span', 'seg cl-pick'));
          s.setAttribute('role', 'group');
          s.setAttribute('aria-label', label);
          for (const [value, word] of of) {
            const b = s.appendChild(el('button'));
            b.type = 'button';
            b.dataset.at = `${k}.${field}.${value}`;
            b.setAttribute('aria-pressed', String(v === value));
            if (field === 'color') b.appendChild(el('i', 'cset-sw')).style.background = COL[value];
            b.append(word);
            b.addEventListener('click', () => { if (v !== value) { setField(k, field, value); draw(); } });
          }
        }
        return row;
      }
      const [, , , , lo, hi] = KIND[k].x.find(q => q[0] === field), v = g[field], nil = !is(v);
      row.appendChild(stepper({ cls: nil ? 'none' : '', key: `${k}.${field}`, text: nil ? 'Not said' : unit === 'h' ? clock(v) : nb(num(v) + (unit ? (unit === '%' ? '%' : ' ' + unit) : '')), down: label + ', less', up: label + ', more', low: !nil && v <= lo, high: !nil && v >= hi, by: sign => step(k, field, sign) }));
      return row;
    }
    const press = (cls, word, at, run) => {
      const b = el('button', cls, word);
      b.type = 'button';
      b.dataset.at = at;
      b.addEventListener('click', run);
      return b;
    };
    const said = text => {
      const s = el('span', null, text);
      s.setAttribute('role', 'status');
      return s;
    };
    const undo = () => press('cl-link', 'Undo', 'undo', () => {
      if (mine()) App.undo({ quiet: true });
      done = null;
      draw();
    });
    function row(k) {
      const g = G[k], f = KIND[k].f(g), open = pick === k, saved = mine() && done.kind === k && !done.gone;
      const am = data(who).hotAm2026, sunny = k === 'cloth' && is(am) && (am > 50 ? 'East' : 'West');
      const s = el('section', 'cset-r' + (open ? ' open' : ''));
      s.dataset.k = k;
      s.dataset.hook = 'climate-setup-row';
      const h = s.appendChild(press('cset-h', null, 'row.' + k, () => {
        pick = open ? '' : k;
        done = null;
        draw();
        near();
      }));
      h.setAttribute('aria-expanded', String(open));
      h.innerHTML = `${icon(KIND[k].i)}<span class="cs-nt"><b>${nameOf(k)}</b><span>${nb(esc(KIND[k].d(g, words(k))))}${sunny && (g.side === 'East' || g.side === 'West') && g.side !== sunny ? `<em class="cset-go">More use on the ${sunny.toLowerCase()}</em>` : ''}</span></span><span class="cset-fig${f ? '' : ' none'}">${f ? `<b>${f[0]}</b>${f[1] ? `<i>${f[1]}</i>` : ''}` : k === 'usual' ? 'Not set' : 'Not said'}</span><svg viewBox="0 0 16 16" class="cset-chev" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>`;
      if (!open) return s;
      const b = s.appendChild(el('div', 'cset-b'));
      b.innerHTML = more(k, g);
      if (k === 'usual' && !g.set) {
        b.appendChild(el('p', 'cset-p', nb('A day to start from: both doors all the way, 9 am to 4 pm, on days over 70 °F outside. Wind, or a night under 40 °F, counts them as shut.')));
        b.appendChild(press('btn primary', 'Start with this', 'usual', () => { change('usual', [['usual', { set: true }]]); draw(); }));
      } else for (const x of KIND[k].x) b.appendChild(box(k, g, x));
      const end = b.appendChild(el('div', 'cset-end'));
      if (saved) end.append(said('Saved.'), undo());
      else {
        const src = source((house().gear || {})[k] || {});
        end.appendChild(el('span', null, `${src ? src + '. ' : ''}Used for ${KIND[k].u}.`));
        if (!STAYS.includes(k)) end.appendChild(press('btn small quiet', 'Not in this house', 'drop.' + k, () => { drop(k); draw(); }));
        else if (k === 'usual' && g.set) end.appendChild(press('btn small quiet', 'No usual day', 'drop.usual', () => { change('usual', [['usual', { set: false }]]); draw(); }));
      }
      return s;
    }
    function build() {
      clr(host);
      const card = host.appendChild(el('div', 'card cset-card'));
      card.innerHTML = `<div class="cset-l"><div class="cset-pic"><div class="cset-art"></div><span class="cset-we w">West</span><span class="cset-we e">East</span><span class="cset-dim"></span><div class="cset-tag" hidden></div></div><div class="cset-t"><h3></h3><p></p></div></div><div class="cset-list"></div>`;
      card.querySelector('.cset-art').addEventListener('click', e => {
        const hit = e.target.closest('.cset-hot'), k = hit && hit.dataset.k;
        if (!k) return;
        pick = pick === k ? '' : k;
        done = null;
        draw();
        near();
      });
      if (ro) ro.disconnect();
      if (root.ResizeObserver) {
        ro = new root.ResizeObserver(() => paint());
        ro.observe(card.querySelector('.cset-pic'));
      }
    }
    function paint() {
      const pic = host.querySelector('.cset-pic');
      if (!on || !pic) return;
      const r = pic.getBoundingClientRect();
      if (!r.width) return;
      const drawn = section(G, data(who).plan ? data(who).plan.shape : 'arch', r.width, r.height, phone());
      pins = drawn.pins;
      pic.querySelector('.cset-art').innerHTML = drawn.svg;
      const s = pic.querySelector('.cset-svg'), lit = pick === 'usual' ? 'doors' : pick;
      s.setAttribute('aria-label', name(who) + ', seen from its south end');
      s.classList.toggle('dim', !!G[pick]);
      for (const g of s.querySelectorAll('.cset-hot')) g.classList.toggle('lit', g.dataset.k === lit);
      const tag = pic.querySelector('.cset-tag'), p = pins[pick], q = pins._;
      tag.hidden = !p || !G[pick];
      if (!tag.hidden) {
        const f = KIND[pick].f(G[pick]);
        tag.innerHTML = `<b>${nameOf(pick)}</b><span>${f ? nb(f.join(' ')) : pick === 'usual' ? 'Not set' : 'Not said'}</span>`;
        if (phone()) {
          tag.style.left = tag.style.top = '8px';
          tag.style.setProperty('--h', '0px');
        } else {
          const X = (p[0] - q.x0) * q.pf, Y = (-p[1] - q.y0) * q.pf, w = tag.offsetWidth, left = clamp(X - w / 2, 8, r.width - w - 8), up = clamp(Y - tag.offsetHeight - 26, 30, r.height);
          tag.style.left = left + 'px';
          tag.style.top = up + 'px';
          tag.style.setProperty('--x', clamp(X - left, 12, w - 12) + 'px');
          tag.style.setProperty('--h', Math.max(6, Y - up - tag.offsetHeight) + 'px');
        }
      }
      const dim = pic.querySelector('.cset-dim');
      dim.style.left = (-q.W - q.x0) * q.pf + 'px';
      dim.style.width = 2 * q.W * q.pf + 'px';
      dim.textContent = G.house && is(G.house.wide) ? G.house.wide + ' ft' : '';
    }
    // ── which emails go out ──
    /** One row a choice the service keeps: its key there, its name, the words under it by what is chosen, and what can be chosen. */
    const MAILS = [
      { key: 'mail', name: 'Emails about all houses', say: now => now === 'all' ? 'Emergencies, and also wind and cold warnings and small things such as a slow clock.' : nb('Sent when a house is near freezing, its heat is failing, its alarm is on, it stops reading, a vent is open in a high wind warning, or a change you sent did not go through.'), picks: [['emergencies', 'Emergencies only'], ['all', 'Every email']] },
      { key: 'daily', name: 'Daily email', say: () => 'Each morning at 7: how every house got through the night, and the weather ahead.', picks: [['on', 'On'], ['off', 'Off']] }
    ];
    let mailing = null, mailSaid = null;   // {key, to} on its way to the service; {key, words} why the last one did not land
    async function setMail(key, to) {
      if (mailing || view.mail(key) === to) return;
      mailing = { key, to };
      mailSaid = null;
      draw();
      try {
        await view.setMail(key, to);
      } catch (e) {
        mailSaid = { key, words: 'Not saved. ' + e.message };
      }
      mailing = null;
      draw();
    }
    function mailCard(rows) {
      const card = el('section', 'card cset-mail');
      card.dataset.hook = 'climate-mail';
      for (const { key, name, say, picks } of rows) {
        const now = mailing && mailing.key === key ? mailing.to : view.mail(key), row = card.appendChild(el('div', 'cset-mail-row'));
        row.innerHTML = `<div><h3>${name}</h3><p>${say(now)}</p></div>`;
        const seg = row.appendChild(el('span', 'seg cl-pick'));
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', name);
        for (const [to, word] of picks) seg.appendChild(press('', word, `${key}.${to}`, () => setMail(key, to))).setAttribute('aria-pressed', String(now === to));
        if (mailSaid && mailSaid.key === key) row.appendChild(said(mailSaid.words));
      }
      return card;
    }
    const scroller = () => host.closest('.cl-desk');
    /** The open row is brought into sight, under the picture where that stays at the top. */
    function near() {
      const e = host.querySelector('.cset-r.open'), b = scroller();
      if (!e || !b) return;
      const top = phone() ? host.querySelector('.cset-l').getBoundingClientRect().bottom : b.getBoundingClientRect().top + 12, r = e.getBoundingClientRect(), low = b.getBoundingClientRect().bottom - 12;
      if (r.top < top) b.scrollTop += r.top - top - 4;
      else if (r.bottom > low) b.scrollTop += Math.min(r.top - top - 4, r.bottom - low);
    }
    /** Drawn anew only where something on it has changed: the page is asked every minute, and an open choice must not shut. */
    function draw() {
      if (!on) return;
      G = things();
      const now = JSON.stringify([who, pick, adding, G, (view.saved() || {})[who], mine() && done, name(who), phone(), MAILS.map(m => view.mail(m.key)), mailing, mailSaid]);
      if (now === shown && host.firstChild) return;
      shown = now;
      const scroll = scroller(), top = scroll ? scroll.scrollTop : 0, at = host.contains(document.activeElement) ? document.activeElement.dataset.at : '';
      if (!host.firstChild) build();
      host.querySelector('.cset-t h3').textContent = name(who);
      host.querySelector('.cset-t p').textContent = SUB[who] || '';
      const rows = clr(host.querySelector('.cset-list'));
      let group = '';
      for (const k of ORDER) {
        if (!G[k] || (k === 'usual' && G.net)) continue;
        if (KIND[k].g !== group) {
          group = KIND[k].g;
          rows.appendChild(el('header', 'cs-grp')).appendChild(el('h3', null, group));
        }
        rows.appendChild(row(k));
      }
      const gear = (view.saved() || {})[who], taken = k => !!(gear && gear.gear && gear.gear[k] && gear.gear[k].gone);
      const left = ORDER.filter(k => !G[k] && k !== 'usual' && !(k === 'cloth' && who === 'glass') && (ADDS.includes(k) || taken(k)));
      const foot = rows.appendChild(el('div', 'cset-add'));
      if (mine() && done.gone) foot.append(said(done.gone + ' taken out.'), undo());
      if (adding) {
        foot.appendChild(el('span', null, 'Add'));
        for (const k of left) foot.appendChild(press('btn', nameOf(k), 'add.' + k, () => { add(k); draw(); near(); }));
        foot.appendChild(press('btn quiet', 'Cancel', 'adding', () => { adding = false; draw(); }));
      } else if (left.length) foot.appendChild(press('btn', 'Add something', 'adding', () => { adding = true; draw(); }));
      host.querySelector('.cset-mail')?.remove();
      const mails = MAILS.filter(m => view.mail(m.key));
      if (mails.length) host.appendChild(mailCard(mails));
      paint();
      if (scroll) scroll.scrollTop = top;
      const again = at && host.querySelector(`[data-at="${at}"]`);
      if (again) again.focus({ preventScroll: true });
    }
    const goTo = (id, k) => {
      if (id && data(id)) who = id;
      pick = k || '';
      adding = false;
      done = null;
      shown = '';
      if (scroller()) scroller().scrollTop = 0;
    };
    return {
      isOn: () => on,
      house: () => who,
      houses,
      name,
      show(yes, id, k) {
        if (yes) goTo(id, k);
        if (on === yes) {
          if (yes) { draw(); near(); }
          return;
        }
        on = yes;
        host.hidden = !yes;
        view.onShow();
        if (!yes) return;
        draw();
        if (k) near();
      },
      turn(id) {
        goTo(id);
        draw();
      },
      draw,
      /** Escape shuts the open row; false where none is open. */
      close() {
        if (!pick) return false;
        pick = '';
        draw();
        return true;
      }
    };
  }
  root.LRFClimateSetup = { start };
})(typeof window !== 'undefined' ? window : globalThis);
