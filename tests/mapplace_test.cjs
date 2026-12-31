'use strict';
/* Where the gardens stand on the Map (#1387, js/mapplace.js), with no browser:
 *   1. a farm nobody has arranged: every drawn garden on one card, none on another, each pair parted in its true order; the same farm gives
 *      the same answer, a change of crops works nothing out again, and a full-sized farm takes less than 0.3 s
 *   2. what is saved wins, part by part, and a wrong part is left out
 *   3. one garden not placed goes beside its true neighbor, and nothing saved moves
 *   4. towers on one card and crates on one, their record on the first garden of each; what is not shown takes no room
 *   5. houses are drawn on one scale, those of one size alike, and what that would cover makes room
 *   6. beds with no place on the ground, beds turned by hand, a farm with one garden, a farm with none
 * Every subject is found on the plan given. The bounds of the record are plan_guard_test.cjs, two devices merge_test.cjs, and the
 * page's own steps shape_check.py.
 * usage: node mapplace_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), Place = req('mapplace.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const FARM = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const results = [], fail = [];
const check = (name, ok, detail) => {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 900)}`);
  if (!ok) fail.push(name);
};
const tryCase = (name, run) => {
  try {
    const out = run();
    check(name, Array.isArray(out) ? out[0] === true : out === true, Array.isArray(out) ? out[1] : out);
  } catch (e) {
    check(name, false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | '));
  }
};
const clone = x => JSON.parse(JSON.stringify(x)), text = JSON.stringify;
const eng = plan => E.create(plan, global.LRFLibrary || Lib);
const of = (plan, options) => Place.of(eng(plan), options);
const saving = (plan, put) => ({ ...plan, gardens: plan.gardens.map(g => (g.id in put ? { ...g, onMap: put[g.id] } : g)) });
const spot = c => [c.x, c.y];
/** Two cards nearer each other than `gap` both ways. */
const touching = (a, b, gap) => a.x < b.x + b.wide + gap && b.x < a.x + a.wide + gap && a.y < b.y + b.high + gap && b.y < a.y + a.high + gap;
const pairs = list => list.flatMap((a, i) => list.slice(i + 1).map(b => [a, b]));

// ── 1. a farm nobody has arranged ──
const before = text(FARM), e0 = eng(FARM), fresh = Place.of(e0), ft = +FARM.map.ftPerPx;
const drawn = FARM.gardens.filter(g => g.active !== false && FARM.beds.some(b => b.gardenId === g.id && b.active !== false && !e0.isPool(b)));
tryCase('every drawn garden stands on one card, and no card lies on another', () => {
  const on = fresh.flatMap(c => c.ids), met = pairs(fresh).filter(([a, b]) => touching(a, b, 17)).map(([a, b]) => [a.name, b.name]);
  return [on.length === drawn.length && drawn.every(g => on.includes(g.id)) && !met.length, { on: on.length, drawn: drawn.length, met }];
});
tryCase('each pair of gardens is parted in its true order, from left to right or from top to bottom', () => {
  // a garden's true middle: the middle of the box round its beds' middles, which is near enough where the two are clearly apart
  const mid = c => ['x', 'y'].map(k => {
    const at = FARM.beds.filter(b => c.ids.includes(b.gardenId) && b.px).map(b => b.px[k] * ft);
    return (Math.min(...at) + Math.max(...at)) / 2;
  });
  const wrong = pairs(fresh).filter(([a, b]) => {
    const [ax, ay] = mid(a), [bx, by] = mid(b), CLOSE = 3;
    const right = (bx - ax) > -CLOSE && b.x >= a.x + a.wide || (ax - bx) > -CLOSE && a.x >= b.x + b.wide;
    const down = (by - ay) > -CLOSE && b.y >= a.y + a.high || (ay - by) > -CLOSE && a.y >= b.y + b.high;
    return !right && !down;
  });
  return [fresh.length > 8 && !wrong.length, wrong.map(([a, b]) => [a.name, b.name])];
});
tryCase('each card says all its parts, and whether its beds stand upright as they do on the ground', () => {
  const bad = fresh.filter(c => {
    const beds = FARM.beds.filter(b => c.ids.includes(b.gardenId));
    const parts = [c.x, c.y, c.long, c.apart, c.spare, c.wide, c.high].every(Number.isFinite) && c.turned === false && !!c.name && c.name !== 'undefined';
    return !parts || (c.kind === 'garden' && beds.every(e0.isSoilBed) && c.up !== beds.filter(b => b.orient === 'NS').length * 2 >= beds.length);
  });
  return [!bad.length, bad];
});
tryCase('the same farm gives the same answer, read again from its file, and the plan is not touched', () => {
  of({ ...FARM, gardens: FARM.gardens.slice(1) });   // another farm between, so that nothing kept answers
  return [text(of(clone(FARM))) === text(fresh) && text(FARM) === before, 'differs'];
});
tryCase('a change of crops works nothing out again; a bed added does', () => {
  const e = eng(FARM), a = Place.of(e), b = of({ ...FARM, plantings: FARM.plantings.slice(5), crops: [] });
  const g = FARM.gardens.find(x => x.id === fresh[0].id), bed = FARM.beds.find(x => x.gardenId === g.id);
  return [a === b && of({ ...FARM, beds: [...FARM.beds, { ...bed, id: 'one-more' }] }) !== a, 'worked out again'];
});
tryCase('worked out in less than 0.3 s of the processor’s time (not the clock’s, so that a busy computer fails nothing)', () => {
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const e = eng({ ...FARM, gardens: FARM.gardens.map((g, j) => (j ? g : { ...g, name: `Garden ${i}` })) }), t = process.cpuUsage();
    Place.of(e);
    best = Math.min(best, process.cpuUsage(t).user / 1e3);
  }
  return [best < 300, `${best} ms`];
});

// ── 2. what is saved wins ──
const gardens = fresh.filter(c => c.kind === 'garden'), G = gardens[0], H = gardens[1];
const SET = { x: 905.2, y: 275.2, turned: true, long: 87, apart: 26, spare: 12, name: 'House A' };
tryCase('what is saved wins, part by part: a length alone, a name alone, a whole record', () => {
  const [long, name, all] = [{ long: 200 }, { name: 'House A' }, SET].map(on => of(saving(FARM, { [G.id]: on })).find(c => c.id === G.id));
  return [long.long === 200 && long.apart === G.apart && long.name === G.name && name.name === 'House A' && name.long === G.long && Object.entries(SET).every(([k, v]) => all[k] === v), [long, name, all]];
});
tryCase('a garden turned lies the other way, and its card with it', () => {
  const t = of(saving(FARM, { [G.id]: { turned: true, long: G.long } })).find(c => c.id === G.id);   // its length kept: else the page chooses one again
  return [t.turned && t.up === !G.up && t.wide === G.high && t.high === G.wide, [G, t]];
});
tryCase('a wrong part is left out and the rule answers for it', () => {
  const [far, half] = [{ long: 'very', name: 'House A' }, { x: 40 }].map(on => of(saving(FARM, { [G.id]: on })));
  return [far.find(c => c.id === G.id).long === G.long && far.find(c => c.id === G.id).name === 'House A' && text(half) === text(fresh), 'not left out'];
});
tryCase('a short name is read, and one that is too long or no text is none', () => [Place.short({ short: ' Tropea ' }) === 'Tropea' && [{}, null, { short: 'Fifteen letters' }, { short: 7 }].every(v => Place.short(v) === ''), 'not so']);

// ── 3. some are placed and one is not ──
const all = Object.fromEntries(fresh.map(c => [c.id, { x: c.x, y: c.y }]));
tryCase('each garden taken from the arrangement in turn: the others stay, and it goes to free ground beside another', () => {
  const bad = fresh.filter(one => {
    const { [one.id]: gone, ...rest } = all, now = of(saving(FARM, rest)), it = now.find(c => c.id === one.id), others = now.filter(c => c !== it);
    const stay = others.every(c => text(spot(c)) === text([all[c.id].x, all[c.id].y])), free = others.every(c => !touching(it, c, 18.5)), beside = others.some(c => touching(it, c, 18.7));
    return !stay || !free || !beside;
  });
  return [!bad.length, bad.map(c => c.name)];
});
tryCase('a new garden drawn next to one far from the rest stands beside that one', () => {
  const placed = { ...all, [G.id]: { x: 4000, y: -3000 } }, bed = FARM.beds.find(b => b.gardenId === G.id && b.px), away = G.up ? { x: bed.px.x - 8 / ft } : { y: bed.px.y - 8 / ft };
  const farm = saving(FARM, placed), plan = { ...farm, gardens: [...farm.gardens, { ...FARM.gardens.find(g => g.id === G.id), id: 'g-new', name: 'New one' }], beds: [...farm.beds, { ...bed, id: 'new-1', gardenId: 'g-new', px: { ...bed.px, ...away } }] };
  const cards = of(plan), it = cards.find(c => c.id === 'g-new'), by = cards.find(c => c.id === G.id);
  return [text(spot(by)) === '[4000,-3000]' && touching(it, by, 18.7) && !touching(it, by, 18.5), [it, by]];
});

// ── 4. towers, crates, and what is not shown ──
tryCase('all towers stand on one card and all crates on one; the first garden of each has the record', () => {
  const towers = FARM.gardens.filter(g => FARM.beds.some(b => b.gardenId === g.id && e0.isTower(b))), on = { x: 5, y: 6, name: 'Rounds' };
  const card = fresh.filter(c => c.kind === 'towers'), crates = fresh.filter(c => c.kind === 'crates');
  const first = of(saving(FARM, { [towers[0].id]: on })).find(c => c.kind === 'towers'), second = of(saving(FARM, { [towers[1].id]: on })).find(c => c.kind === 'towers');
  return [towers.length === 2 && card.length === 1 && text(card[0].ids) === text(towers.map(g => g.id)) && card[0].name === 'Towers' && crates.length === 1 && first.x === 5 && first.name === 'Rounds' && second.name === 'Towers', [card, crates, first, second]];
});
tryCase('round pots are beds, not crates', () => {
  const pots = FARM.gardens.filter(g => FARM.beds.some(b => b.gardenId === g.id && e0.isCt(b) && e0.ctOf(b).shape === 'round'));
  return [pots.length > 0 && pots.every(g => fresh.find(c => c.id === g.id).kind === 'garden'), pots.map(g => g.name)];
});
tryCase('with towers not shown the farm closes up, and what is saved stays', () => {
  const shows = { garden: () => true, bed: b => !e0.isTower(b) }, open = Place.of(e0, { shows }), set = Place.of(eng(saving(FARM, all)), { shows });
  return [open.length === fresh.length - 1 && !open.some(c => c.kind === 'towers') && set.every(c => text(spot(c)) === text([all[c.id].x, all[c.id].y])), open.length];
});
tryCase('a garden whose beds hold several crops is drawn wider apart where the page says so', () => {
  const upright = gardens.find(c => c.up), it = Place.of(e0, { several: [upright.id] }).find(c => c.id === upright.id);
  return [it.apart === 26 && it.spare === 12 && upright.apart === 18.6, it];
});

// ── 5. houses of one size ──
const covered = FARM.gardens.filter(g => /greenhouse|tunnel/.test(g.type)).map(g => ({ g, card: gardens.find(c => c.id === g.id), n: FARM.beds.filter(b => b.gardenId === g.id && b.active !== false).length })).filter(x => x.card?.up);
const [many, few] = covered.flatMap(a => covered.filter(b => b.n < a.n).map(b => [a, b])).sort((p, q) => q[0].n - p[0].n)[0], floors = { [many.g.id]: [26, 48], [few.g.id]: [26, 48] };
const two = cards => [many, few].map(x => cards.find(c => c.id === x.g.id)), size = c => [c.wide, c.high];
tryCase('houses of one size are drawn one size with other numbers of beds, the free floor on both sides, and none over another garden', () => {
  const cards = of(FARM, { floors }), [a, b] = two(cards), plain = two(fresh);
  return [text(size(a)) === text(size(b)) && plain[0].wide > plain[1].wide && a.free === 0 && b.free > 0 && b.lead === b.free / 2 && !pairs(cards).some(([p, q]) => touching(p, q, 17)), [a, b, plain]];
});
tryCase('houses of two sizes are as wide to each other as on the ground, their rows sharing the floor; but none narrower than its beds need, nor over twice that', () => {
  const own = two(fresh), at = w => two(of(FARM, { floors: { ...floors, [few.g.id]: [w, 48] } })), near = (p, q) => Math.abs(p - q) < 0.01;
  const tried = [5, 12, 16, 24].map(w => [w, at(w)]), kept = tried.every(([, cards]) => cards.every((c, i) => c.wide > own[i].wide - 0.01 && c.wide < 2 * own[i].wide + 0.01 && near(c.free, 2 * c.lead)));
  return [kept && tried.slice(1).every(([w, [a, b]]) => near(a.wide / 26, b.wide / w)) && near(tried[0][1][0].wide, 2 * own[0].wide) && tried[3][1][1].wide > own[1].wide + 1, tried];
});
tryCase('also where one holds several crops to a bed, is turned, or has a length saved with its place', () => {
  const several = two(of(FARM, { floors, several: [many.g.id] })), turned = two(of(saving(FARM, { [few.g.id]: { turned: true } }), { floors })), long = two(of(saving(FARM, { [few.g.id]: { long: 150 } }), { floors }));
  return [text(size(several[0])) === text(size(several[1])) && several[1].apart === 26 && text(size(turned[0])) === text(size(turned[1]).reverse()) && text(size(long[0])) === text(size(long[1])), [several, turned, long]];
});
tryCase('a garden beside a house that is drawn wider is as far from it as it was set down, and so is the next one; the rest stay, and the plan is not touched', () => {
  const near = gardens.filter(c => ![many.g.id, few.g.id].includes(c.id)).slice(0, 2), wide = two(fresh)[1].wide, put = { ...all, [many.g.id]: { x: 4000, y: 4000 }, [few.g.id]: { x: 4500, y: 4000 } };
  let x = 4500 + wide + 14;
  for (const c of near) { put[c.id] = { x, y: 4000 }; x += c.wide + 14; }
  const plan = saving(FARM, put), was = text(plan), before = of(plan), now = of(plan, { floors }), at = (cards, id) => cards.find(c => c.id === id), grown = two(now)[1].wide - wide;
  const moved = now.filter(c => Math.abs(c.x - at(before, c.id).x - (near.some(n => n.id === c.id) ? grown : 0)) > 1e-6 || c.y !== at(before, c.id).y);
  return [grown > 14 && !moved.length && text(plan) === was, { grown, moved }];
});

// ── 6. odd farms ──
tryCase('a farm whose beds have no place on the ground yet: every garden has a card of its own', () => {
  const plan = IO.sample(global.LRFLibrary || Lib), cards = of(plan);
  return [cards.flatMap(c => c.ids).length === plan.gardens.length && !pairs(cards).some(([a, b]) => touching(a, b, 17)), cards];
});
tryCase('beds the plan says lie east to west, with no turn of their own, lie level; the same beds turned upright by hand stand upright', () => {
  const garden = { id: 'g', name: 'One', type: 'field', order: 0, onMap: { long: 90 } }, bed = (i, x, y) => ({ id: `b${i}`, gardenId: 'g', bed: String(i), type: 'RB', orient: 'EW', w: 3, l: 30, px: { x, y, rot: 0 } });
  const plan = at => ({ ...FARM, map: { ftPerPx: 1 }, plantings: [], gardens: [garden], beds: [0, 1, 2].map(at) });
  const [level] = of(plan(i => bed(i, 100, 100 + 5 * i))), [upright] = of(plan(i => bed(i, 100 + 5 * i, 100)));
  return [!level.up && upright.up && level.wide === upright.high, [level, upright]];
});
tryCase('a farm of one garden, and a farm with no bed', () => {
  const one = of({ ...FARM, gardens: FARM.gardens.filter(g => g.id === G.id) }), none = of({ ...FARM, beds: [], plantings: [] });
  return [one.length === 1 && Number.isFinite(one[0].x + one[0].y) && none.length === 0 && of({ ...FARM, gardens: [], beds: [], plantings: [] }).length === 0, one];
});

console.log(results.join('\n'));
console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
process.exit(fail.length ? 1 : 0);
