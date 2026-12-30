'use strict';
/* What there is to pick on a day (js/harvestday.js), on the made-up farm of tests/farm.
 *   1. Every line stands in the order the gardens are walked, and the farm's own order moves whole gardens.
 *   2. An order is shared over the gardens that have the crop: whole pieces, nothing asked of a planting past what it has while another has
 *      some, and all of it asked somewhere. A garden left short passes the rest on.
 *   3. An order is filled from what is grown to sell; the same crop kept for the farm's own table is a line of its own.
 *   4. A picking recorded brings the line down by what was picked; picked whole, or left short, it is done.
 *   5. An amount is taken from the bed that ends first, never past what it has while another has some, and adds up.
 *   6. Two deliveries in one week, a late one, and what one press wrote, taken back together.
 *   7. The words for a set of beds.
 * usage: node harvestday_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const failed = []; let passed = 0, of = 0;
const check = (name, ok, detail) => { of++; if (ok) passed++; else failed.push({ name, detail: JSON.stringify(detail) }); };
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), H = req('harvestday.js'), Shape = req('planshape.js');
const load = () => { const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')); return raw.format ? IO.unpack(raw) : IO.split(raw).core; };
const day = '2027-07-27', round = n => Math.round(n * 1000) / 1000, sum = (list, f) => round(list.reduce((n, x) => n + f(x), 0));
const plan = load(), eng = E.create(plan, Lib);
const read = (more = {}) => H.read({ eng, day, today: day, entries: [], order: Shape.harvestOrder(plan), asked: null, ...more });
const ask = (row, total, need = total) => new Map([[row, { name: 'x', unit: row.split('|')[1], total, need, kitchens: [{ name: 'Guest Kitchen', amount: total }] }]]);
const pick = (x, marketable, more = {}) => ({ id: 'h' + Math.random(), plantingId: x.p.id, date: day, cropId: x.p.cropId, unit: 'head', thing: '', marketable, culls: 0, ...more });

const all = read().lines, order = Shape.harvestOrder(plan), at = x => order.indexOf(x.garden);
check('a day in July has something to pick', all.length > 5, all.length);
check('the lines stand as the gardens are walked', all.every((x, i) => !i || at(all[i - 1]) <= at(x)), all.map(x => x.key));
check('every line has a key of its own', new Set(all.map(x => x.key)).size === all.length);
const last = all[all.length - 1].garden, turned = read({ order: [last, ...order.filter(id => id !== last)] }).lines;
check('a garden put first in the walk leads the list', turned[0].garden === last && turned.length === all.length);

// a crop counted in heads that stands in more than one garden
const LETTUCE = 'lettuce_head|head', lots = all.filter(x => x.product === LETTUCE), there = sum(lots, x => x.ripe);
check('the farm has lettuce in two gardens or more', lots.length > 1, lots.length);
const want = Math.floor(there * 0.8), shared = read({ asked: ask(LETTUCE, want) }).lines.filter(x => x.ask);
check('an order is asked whole, in whole heads', sum(shared, x => x.need) === want && shared.every(x => Number.isInteger(x.need)), shared.map(x => [x.garden, x.need, x.ripe]));
check('no garden is asked for more than it has while another has some', shared.every(x => x.need <= x.ripe + want * 0.1), shared.map(x => [x.need, x.ripe]));
const much = read({ asked: ask(LETTUCE, there * 3) }).lines.filter(x => x.ask);
check('an order past the forecast is still asked in full', sum(much, x => x.need) === round(there * 3), much.map(x => x.need));
const few = read({ asked: ask(LETTUCE, 2) }).lines.filter(x => x.ask);
check('a small order sends no one to a second garden', few.length === 1 && few[0].need === 2 && few[0].whole === null, few.map(x => x.need));

// the first garden is left short: the next one with some has the rest
const first = shared[0], bed = H.from(first)[0], short = [pick(bed, 1, { left: true })];
const passedOn = read({ asked: ask(LETTUCE, 6, 5), entries: short }).lines.filter(x => x.ask), leftAt = passedOn.find(x => x.garden === first.garden);
check('a garden left short is done, and the rest is asked of the next', leftAt.done && leftAt.have === 1 && sum(passedOn.filter(x => x !== leftAt), x => x.need) === 5, passedOn.map(x => [x.garden, x.have, x.need, x.done]));
const begun = read({ asked: ask(LETTUCE, 6, 5), entries: [pick(bed, 1)] }).lines.filter(x => x.ask);
check('a picking that is not the whole of it leaves the line open for the rest', begun[0].have === 1 && begun[0].need === 5 && !begun[0].done, begun.map(x => [x.have, x.need]));
const done = read({ asked: ask(LETTUCE, 6, 0), entries: [pick(bed, 6)] }).lines.filter(x => x.ask);
check('with nothing left to ask the line is done', done.length === 1 && done[0].done && done[0].have === 6, done.map(x => [x.have, x.need]));

// one planting kept for the farm's own table
const own = load(), kept = own.plantings.find(p => p.id === bed.p.id); kept.use = 'personal';
const mixed = H.read({ eng: E.create(own, Lib), day, today: day, entries: [], order: Shape.harvestOrder(own), asked: ask(LETTUCE, want) }).lines.filter(x => x.product === LETTUCE);
check('an order asks nothing of a planting kept for personal use', mixed.filter(x => x.ask).every(x => x.plantings.every(y => y.p.id !== kept.id)));
check('what is kept for personal use has a line of its own', mixed.some(x => !x.ask && x.personal && x.plantings.some(y => y.p.id === kept.id)) && new Set(mixed.map(x => x.key)).size === mixed.length, mixed.map(x => [x.key, x.personal]));

for (const p of own.plantings) if (p.cropId === 'lettuce_head') p.use = 'personal';
const table = H.read({ eng: E.create(own, Lib), day, today: day, entries: [], order: Shape.harvestOrder(own), asked: ask(LETTUCE, want) }).lines.filter(x => x.product === LETTUCE);
check('ordered and grown only for personal use: the order is asked of no bed and says why, and the beds are still listed', table.filter(x => x.ask).length === 1 && table.find(x => x.ask).garden === null && table.find(x => x.ask).own && table.some(x => !x.ask && x.personal && x.need > 0), table.map(x => [x.key, x.need]));

const free = lots[0];
// two deliveries in one week: what was left short for the first says nothing of the second, and a late one can still be left short
const tuesday = pick(bed, 5, { left: true }), friday = more => read({ day: '2027-07-30', today: '2027-07-28', asked: ask(LETTUCE, 6, 5), before: new Map([[LETTUCE, day]]), entries: [tuesday], ...more }).lines.find(x => x.ask && x.garden === first.garden);
check('a crop left short for one delivery is still to be picked for the next', !friday().done && friday().need > 0 && !friday().latest, [friday().done, friday().need]);
check('and it can be left short for that one too', friday({ entries: [tuesday, pick(bed, 1, { date: '2027-07-28', left: true })] }).done);
check('a picking made after the day of a late delivery counts for it', read({ today: '2027-07-28', asked: ask(LETTUCE, 6, 5), entries: [pick(bed, 1, { date: '2027-07-28', left: true })] }).lines.find(x => x.ask && x.garden === first.garden).done);

const late = { today: '2027-07-29', asked: ask(LETTUCE, 6, 5), entries: [pick(bed, 1, { date: '2027-07-28', left: true })] };
check('and a late delivery left short stays so the day after', read(late).lines.find(x => x.ask && x.garden === first.garden).done);
const days = [{ day, orders: [{ dispatchedAt: '2027-07-28T12:00:00' }] }, { day: '2027-07-30', orders: [{}] }], until = H.before(days, '2027-07-30', () => ask(LETTUCE, 6));
check('what was picked for a late delivery until it left the farm says nothing of the next', until.get(LETTUCE) === '2027-07-28' && !friday({ before: until, entries: late.entries }).done && H.before(days, day, () => ask(LETTUCE, 6)).size === 0, [...until]);
const part = [{ row: 1, from: 0, to: 2 }], mixedDays = read({ entries: [pick(bed, 1, { id: 'today', part }), pick(bed, 1, { id: 'monday', date: '2027-07-26' })] }).lines.find(x => x.key === free.key);
check('the last picking is the last by its day, whenever it was written down', mixedDays.latest.id === 'today', mixedDays.latest);

// what one press wrote is taken back together, and nothing else
const [one1, two1] = H.idsOf('a', 2), back = (...ids) => H.together({ now: ids.map(id => ({ id })) }).map(h => h.id).join();
check('a picking over two plantings is taken back whole', back('z', one1, two1) === 'a~1,a~2' && one1 !== two1);
check('two pickings on two plantings are taken back one at a time', back(...H.idsOf('a', 1), ...H.idsOf('b', 1)) === 'b' && back(...H.idsOf('a', 2), 'c') === 'c');

// no order: the forecast, and any whole picking ends it
const one = H.from(free)[0], after = more => read({ entries: [pick(one, 3, more)] }).lines.find(x => x.key === free.key);
check('without an order a whole picking ends the line', after({}).done && after({}).total === 3);
const some = after({ part: [{ row: 1, from: 0, to: 2 }] });
check('part of a bed leaves the rest to pick', !some.done && some.have === 3 && some.need > 0, [some.have, some.need]);

// which beds an amount comes from
for (const x of all.filter(x => x.plantings.length)) {
  const from = H.from(x), ends = from.map(y => +y.until);
  if (ends.some((e, i) => i && e < ends[i - 1])) check(`${x.key}: the bed that ends first comes first`, false, ends);
  for (const n of [1, Math.max(1, Math.round(x.ripe / 2)), Math.ceil(x.ripe) + 5]) {
    const parts = H.fill(x, n);
    if (sum(parts, p => p.marketable) !== n || parts.some(p => !(p.marketable > 0)) || new Set(parts.map(p => p.plantingId)).size !== parts.length) check(`${x.key}: ${n} is shared whole`, false, parts);
  }
}
check('every amount adds up over the beds it comes from', !failed.some(f => /shared whole|ends first/.test(f.name)));
const wide = all.find(x => H.from(x).length > 1 && H.from(x)[0].ripe >= 1);
if (wide) check('a small amount comes from the bed that ends first', H.fill(wide, 1)[0].plantingId === H.from(wide)[0].p.id && H.fill(wide, 1).length === 1);
const apart = all.find(x => new Set(H.from(x).map(y => y.bed.id)).size > 1 && H.from(x).at(-1).ripe >= 1);
if (apart) {
  const held = H.from(apart)[0], line = { ...apart, waits: { shut: new Set([held.bed.id]) } };
  check('a bed a spray still holds is walked last, and is given nothing while another bed can give', H.from(line)[0].bed !== held.bed && H.from(line).at(-1).bed === held.bed && H.fill(line, 1).every(x => x.plantingId !== held.p.id), H.fill(line, 1));
  const most = Math.ceil(H.from(line).filter(x => x.bed !== held.bed).reduce((n, x) => n + x.ripe, 0)) + 5, got = H.fill(line, most);
  check('nor is what comes to more than the open beds were forecast to give', got.every(x => x.plantingId !== held.p.id) && got.reduce((n, x) => n + x.marketable, 0) === most, got);
}

const said = (...n) => H.numbers(n.map(bed => ({ bed })));
check('beds are said by their numbers', said(12, 13, 14, 15) === '12 to 15' && said(2, 3) === '2 and 3' && said(1, 4, 6, 7, 8) === '1, 4 and 6 to 8' && said('Herb Crates') === 'Herb Crates' && said(10, 9) === '9 and 10', [said(12, 13, 14, 15), said(2, 3), said(1, 4, 6, 7, 8), said(10, 9)]);
const rows = H.ground({ rows: 3, feet: 20 }, { once: false, picks: [{ date: day, part: [{ row: 2, from: 0, to: 8 }] }, { date: '2027-07-26', part: [{ row: 1, from: 0, to: 20 }] }] }, day);
check('of a crop picked again and again, only the day’s own rows are done', JSON.stringify(rows.done) === '[0,8,0]', rows.done);

// how much of a bed is cut: a head is gone once it is picked, so its bed is cleared from the start; a tomato's is picked over
const heads = lots.flatMap(x => x.plantings).find(x => x.all > x.ripe + 1), vines = all.find(x => x.cropId === 'tomato').plantings[0];
check('a bed of heads holds what later weeks give as well, and one that is picked over only this week’s', !!heads && heads.whole > heads.ripe && Math.abs(H.partOf(heads, heads.whole / 4) - 0.25) < 0.01 && Math.abs(vines.whole - vines.ripe) < 1e-6, heads && [heads.whole, heads.ripe, vines.whole, vines.ripe]);
const cuts = H.cuts(lots[0]);
check('what is to be cut in each bed comes to what the line needs', sum([...cuts.values()], n => n) === lots[0].need && [...cuts.keys()].every(id => lots[0].plantings.some(x => x.p.id === id)), [...cuts]);
const quarter = Math.round(heads.whole / 4), stands = { rows: 2, feet: 40 }, again = read({ entries: [pick(heads, quarter, { date: '2027-07-20' })] }).lines.flatMap(x => x.plantings).find(x => x.p.id === heads.p.id);
check('heads recorded without their rows are taken from the bed’s start, so the next cutting begins after them', again.all < heads.all && H.ground(stands, again, day).done.every(d => Math.abs(d - 40 * quarter / heads.whole) <= 0.5), H.ground(stands, again, day));

console.log(JSON.stringify({ passed, of, failed }));
process.exitCode = failed.length ? 1 : 0;
