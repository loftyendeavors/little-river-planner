'use strict';
// How many beds of a crop to plant next year (LRFNextYear), in figures a grower can work by hand: eleven beds of beets of 2027, eight of them
// picked June 12 to October 1 and sold as they were picked, 405 bunches, and three picked from October 23 that nobody bought, 203 bunches.
// 608 picked, 405 sold: eight beds next year. A change that would leave out a bed that sold, call a bed too many on a thin record or
// without any sales, or ask for more beds than kitchens wanted fails here.
// usage: node nextyear_test.cjs <app-dir> <plan.json (backup or shipped)>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), at = n => require(path.join(path.resolve(appDir), 'js', n));
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), F = at('forecast.js'), N = at('nextyear.js');
const failed = [], state = { finished: false };
let of = 0;
const check = (name, ok, detail) => {
  of++;
  if (!ok) failed.push(name);
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail === undefined ? null : detail, (k, v) => (v instanceof Map ? [...v] : v)).slice(0, 900)));
};
process.on('exit', () => console.log(JSON.stringify({ passed: of - failed.length, of, finished: state.finished, failed })));
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)), soil = core.beds.find(b => E.create(JSON.parse(JSON.stringify(core)), Lib).isSoilBed(b));
const plus = (day, n) => E.d2s(E.addDays(E.s2d(day), n)), sum = list => list.reduce((n, x) => n + x, 0);
const CROP = { family: 'Other', method: 'DS', baseUnit: 'bunch', price: 3.5, dtm: 55, hw: 14, harvestMode: 'window', mk: 1, yBasis: 'ft', yield: 1.7, inRow: 6, rowSp: 12, seedsFt: 2, gh: 0, tray: 72, spc: 1, n: 1, p: 1, k: 1, seed1000: 1, tower: false, blackout: null, freshDays: 10 };
const crops = [{ ...CROP, id: 'beets', name: 'Beets' }, { ...CROP, id: 'chard', name: 'Chard', freshDays: 7, price: 4 }];
const farm = (plantings, more = {}) => E.create({ ...core, settings: { ...core.settings, year: 2027, turnover: 7, frostLast: '04-01', frostFirst: '12-01', firstCoolField: '03-01', firstWarmField: '04-15', lastOutdoorField: '11-15' },
  gardens: [{ id: 'g', name: 'Front Field', type: 'field', active: true, order: 0, dtmFactor: 1, frost: false }], beds: Array.from({ length: 14 }, (_, i) => ({ ...soil, id: 'b' + (i + 1), gardenId: 'g', bed: String(i + 1), l: 30, active: true, ...(more.beds || {}) })),
  plantings, crops: more.crops || crops, varieties: [], customers: [], lrfNext: {}, assumptions: { v: 1, crops: {}, ...more.figures } }, Lib);
// each bed is picked twice, half on its first day and half a week later
const GOOD = [31, 51, 51, 51, 51, 51, 51, 68], LATE = [68, 68, 67], SOWN = [...GOOD.map((_, i) => plus('2027-04-18', 14 * i)), ...LATE.map(() => '2027-08-29')];
const beets = SOWN.map((date, i) => ({ id: 'p' + (i + 1), bedId: 'b' + (i + 1), cropId: 'beets', date }));
const pick = (plantingId, date, marketable, more) => ({ id: plantingId + date, plantingId, cropId: 'beets', date, unit: 'bunch', marketable, culls: 0, ...more });
const sale = (date, amount, more) => ({ id: 's' + date + amount, date, product: 'beets|bunch', cropId: 'beets', unit: 'bunch', amount, price: 3.5, ...more });
const twice = (p, n, cropId = 'beets') => [0, 7].map(d => pick(p.id, plus(p.date, 55 + d), n / 2, { cropId }));
const entries = beets.flatMap((p, i) => twice(p, [...GOOD, ...LATE][i])), sales = beets.slice(0, 8).flatMap((p, i) => [1, 8].map(d => sale(plus(p.date, 55 + d), GOOD[i] / 2)));
const asked = (weeks, have = 0, key = 'beets|bunch') => ({ asks: Object.fromEntries(Object.entries(weeks).map(([week, n]) => [week, { at: week + 'T12:00:00.000Z', day: week, rows: { [key]: { name: 'Beets', unit: 'bunch', asked: n, have, who: { marsh: { name: 'Marsh Table', ask: n } } } }, unread: {} }])) });
const OVER = '2027-12-20';
const read = ({ eng = farm(beets), today = OVER, ...more } = {}) => N.read(F.build(eng, { year: 2027, use: 'commercial' }), eng, { entries, sales, today, ...more });
const ids = beds => beds.flatMap(b => b.ids).join(), of1 = r => r.rows[0] || {};

// ── grew more than sold ──
const all = read(), x = of1(all);
check('608 bunches picked and 405 sold: 203 were not', all.rows.length === 1 && x.picked === 608 && x.sold === 405 && x.unsold === 203 && x.over === 0, all);
check('three of the eleven beds are too many, the three of October', x.beds.length === 11 && ids(x.out) === 'p9,p10,p11' && !x.add.length, x.out);
check('a bed brought $129 of the $1,418 that sold', near(x.each, 405 * 3.5 / 11), x.each);
check('a bed is where it was planted, from its first picking to its last', x.beds[0].bedId === 'b1' && x.beds[0].from === '2027-06-12' && x.beds[0].to === '2027-06-19' && x.beds[10].amount === 67 && [...x.beds[1].months].join('|') === '5,25.5|6,25.5', x.beds[0]);
const most = of1(read({ sales: [...sales, sale('2027-10-26', 60)] }));
check('60 of the 203 sold after all: one of the three stays, and which is told by nothing but its size', most.unsold === 143 && most.out.length === 2 && ids(most.out).split(',').every(id => ['p9', 'p10', 'p11'].includes(id)), most.out);
const shared = of1(read({ sales: [...sales, sale('2027-10-26', 100), sale('2027-11-02', 60)] }));
check('43 of 203 left over is less than a bed: none is left out', shared.unsold === 43 && !shared.out.length, shared);
const nearly = of1(read({ sales: [...sales, sale('2027-10-26', 34 + 34 + 33.5), sale('2027-11-02', 33.5 + 9)] }));
check('a bed that sold a seventh of itself is too many, for the others would have sold the rest', nearly.out.length === 1 && nearly.unsold === 59, [nearly.unsold, nearly.out]);
const fifth = of1(read({ sales: [...sales, sale('2027-10-26', 101.5), sale('2027-11-02', 33.5 + 15)] }));
check('one that sold a fifth of itself stays', !fifth.out.length, fifth.out);
const spread = beets.filter(p => ['p1', 'p4', 'p8'].includes(p.id)), within = list => list.filter(e => spread.some(p => [1, 8].some(d => e.date === plus(p.date, 55 + d))));
const tenth = of1(read({ eng: farm(spread), entries: entries.filter(e => ['p1', 'p4', 'p8'].includes(e.plantingId)), sales: within(sales).map((s, i) => (i > 1 ? { ...s, amount: s.amount / 10 } : s)) }));
check('two beds picked months apart that each sold a tenth of themselves are both too many: each is held against its own sales', ids(tenth.out) === 'p4,p8', tenth);
const later = of1(read({ sales: sales.map(s => (s.date < '2027-06-23' ? { ...s, date: '2027-06-23' } : s)) })), stale = of1(read({ sales: sales.map((s, i) => (i === sales.length - 1 ? { ...s, date: '2027-10-12' } : s)) }));
check('beets keep ten days, so what is picked one week can sell the next or the one after, and no later', later.sold === 405 && stale.sold === 371 && stale.over === 34, [later.sold, stale.sold, stale.over]);
const extra = of1(read({ sales: [...sales, sale('2027-07-20', 40)] }));
check('40 bunches sold that nobody wrote down as picked are told apart, and make no bed worth keeping', extra.over > 0 && near(extra.sold + extra.over, 445) && extra.out.length === 3, extra);
const gone = of1(read({ sales: [...sales, sale('2027-10-26', 203, { gone: true }), sale('2027-10-26', 203, { held: 'Roots', product: null })] }));
check('a line taken off its invoice, or one that names no crop, sells nothing', gone.sold === 405 && read({ sales: [...sales, sale('2027-10-26', 203, { held: 'Roots', product: null })] }).held === 1, gone);
const none = read({ sales: [sale('2027-06-13', 12, { product: 'chard|bunch', cropId: 'chard' })] });
check('a crop no invoice names while others are named: all of it is unsold, and it says that none was found', of1(none).none === true && of1(none).sold === 0 && of1(none).out.length === 11, none);
const dark = read({ sales: [] });
check('with no sales in the planner no bed is called too many, and sold is not said to be 0', dark.sales === false && of1(dark).sold === null && !of1(dark).out.length && of1(dark).unsold === 0, dark);

// ── a record thin or not over ──
const thin = read({ entries: entries.filter(e => +e.plantingId.slice(1) <= 7) }), eight = read({ entries: entries.filter(e => +e.plantingId.slice(1) !== 9 && +e.plantingId.slice(1) !== 3) });
check('seven of eleven beds written down are too few: the crop is not judged', !thin.rows.length && thin.unread.length === 1 && thin.unread[0].why === 'few', thin);
check('nine of eleven are enough, and a bed with nothing written down is never the one to leave out', eight.rows.length === 1 && eight.rows[0].beds.length === 11 && ids(eight.rows[0].out) === 'p10,p11' && eight.rows[0].beds.filter(b => !b.told).length === 2, eight);
const picking = read({ today: '2027-10-25', settle: new Set(['beets|bunch']) }), keeping = read({ today: '2027-11-10' }), early = read({ today: '2027-11-10', settle: new Set(['beets|bunch']) }), over = read({ today: '2027-11-22' });
check('while its last beds are picked a crop waits, whatever the grower says, and it says from what day it can be settled', !picking.rows.length && picking.later.length === 1 && picking.later[0].picking === true && picking.later[0].day === '2027-11-22', picking);
check('after the last picking it waits as long as beets keep, unless the grower says that it is over', !keeping.rows.length && keeping.later[0].picking === false && early.rows.length === 1 && over.rows.length === 1, [keeping, over]);
const lost = farm(beets.map(p => (p.id === 'p11' ? { ...p, failed: { on: '2027-10-01' } } : p))), fail = of1(read({ eng: lost, entries: entries.filter(e => e.plantingId !== 'p11') }));
check('a planting that failed is no bed to leave out', fail.beds.length === 10 && ids(fail.out) === 'p9,p10', fail);
const half = farm(beets.map(p => (p.id === 'p11' ? { ...p, failed: { on: '2027-10-26' } } : p))), partly = of1(read({ eng: half }));
check('what a planting gave before it failed was there to sell, and is no part of what a bed brought', partly.picked === 608 && partly.beds.length === 10 && near(partly.each, 405 * 3.5 * 541 / 608 / 10), partly.each);
const mine = of1(read({ entries: [...entries, pick('p1', '2027-06-13', 25, { id: 'own', use: 'personal' })] }));
check('what was picked for the farm’s own table was never for sale', mine.picked === 608, mine.picked);
const pair = farm([...beets, { id: 'p12', bedId: 'b9', cropId: 'beets', date: '2027-08-29', bedFt: 5 }].map(p => (p.id === 'p9' ? { ...p, bedFt: 20 } : p))), two = of1(read({ eng: pair, entries: [...entries, ...twice({ id: 'p12', date: '2027-08-29' }, 10)] }));
check('two plantings of a day in one bed are one bed, left out together', two.beds.length === 11 && two.beds.some(b => b.ids.join() === 'p9,p12' && b.amount === 78) && ids(two.out) === 'p9,p12,p10,p11', two);
const apart = read({ sales: sales.map(s => ({ ...s, product: 'beets|lb', unit: 'lb' })) });
check('beets picked by the bunch and sold by the pound are not held against each other', !apart.rows.length && apart.unread[0].why === 'unit', apart);
const partly2 = read({ sales: [...sales, sale('2027-10-26', 150, { product: 'beets|lb', unit: 'lb' })] });
check('beets sold by the bunch, and the late ones by the pound: what the pounds were taken from is not known, so no bed is called unsold', !partly2.rows.length && partly2.unread[0].why === 'unit', partly2);
const baby = read({ eng: farm(beets, { figures: { sell: { beets: { things: { baby: { id: 'baby', n: 1, name: 'Baby beets', from: 'bed', share: 40, yield: 2, unit: 'lb', price: 5 } } } } } }) });
check('a bed that gives baby beets as well is not judged on its bunches alone', !baby.rows.length && baby.unread.length === 1 && baby.unread[0].why === 'split', baby);
const house = of1(read({ sales: [...sales, sale('2027-10-26', 203)], elsewhere: [pick('h1', '2027-10-25', 203)] }));
check('beets sold from a part of the farm that is switched off were there to sell: the late beds in sight are still too many', house.picked === 811 && house.unsold === 203 && ids(house.out) === 'p9,p10,p11' && house.beds.length === 11, house);
const winter = [beets[0], { ...beets[10], date: '2027-10-20' }], cold = { eng: farm(winter), today: '2028-01-31', sales: sales.slice(0, 2), entries: [...entries.slice(0, 2), pick('p11', '2027-12-20', 20), pick('p11', '2027-12-27', 20)] };
const stock = of1(read({ ...cold, sales: [...cold.sales, sale('2028-01-05', 40)] })), fresh = of1(read({ ...cold, sales: [...cold.sales, sale('2028-01-05', 40)], entries: [...cold.entries, pick('n1', '2028-01-03', 40, { use: 'commercial' })] }));
check('what is sold in January may be December’s picking, unless that January picked as much', stock.unsold === 0 && !stock.out.length && fresh.unsold === 40 && ids(fresh.out) === 'p11', [stock, fresh]);
const hung = [pick('o1', '2026-12-28', 40, { use: 'commercial' })], ages = [sale('2026-12-01', 5), sale('2027-01-04', 20), sale('2027-01-11', 20)], january = { eng: farm([{ ...beets[0], date: '2026-11-08' }]), entries: [pick('p1', '2027-01-04', 20), pick('p1', '2027-01-11', 20)], sales: ages };
check('and what was left of last December’s picking goes before January’s', of1(read(january)).unsold === 0 && of1(read({ ...january, entries: [...hung, ...january.entries] })).unsold === 40, [read(january), read({ ...january, entries: [...hung, ...january.entries] })]);
const spring = of1(read({ sales: [...sales, sale('2027-02-10', 300, { price: 10 })] }));
check('last year’s beets, sold in February, are no part of what a bed brought this year', near(spring.each, 405 * 3.5 / 11), spring.each);
const august = read({ sales: sales.filter(s => s.date >= '2027-08-07') }), first = read({ sales: sales.filter(s => s.date >= '2027-07-10') });
check('beets picked and gone weeks before the first sale in the planner are not called unsold', !august.rows.length && august.unread[0].why === 'books' && first.rows.length === 1, [august, first]);
const tower = farm(beets, { beds: { type: 'tower' } });
if (tower.spaceKind(tower.plan.beds[0]) !== 'bed') check('a crop that stood only in towers has no beds to count', read({ eng: tower }).unread.every(u => u.why === 'place') && !read({ eng: tower }).rows.length, read({ eng: tower }));
const stand = read({ eng: farm(beets.map(p => ({ ...p, established: true }))) });
check('a crop that stands for years is not asked about', !stand.rows.length && !stand.unread.length && !stand.later.length, stand);

// ── ran out ──
// chard: three beds picked in July, 60 bunches each, all sold; in September kitchens asked and there was none
const chard = [1, 2, 3].map(n => ({ id: 'c' + n, bedId: 'b' + n, cropId: 'chard', date: plus('2027-05-16', 14 * (n - 1)) })), chEntries = chard.flatMap(p => twice(p, 60, 'chard')), chSales = chEntries.map(e => sale(e.date, e.marketable, { product: 'chard|bunch', cropId: 'chard', price: 4 }));
const wants = (weeks, more = {}) => of1(read({ eng: farm(chard, more), entries: chEntries, sales: chSales, book: asked(weeks, more.have, 'chard|bunch') }));
const one = wants({ '2027-08-30': 30, '2027-09-06': 30 });
check('60 bunches asked for and not there, as much as one bed gives: one more bed, in the weeks they were asked for', one.add.length === 1 && one.add[0].from === '2027-08-30' && one.add[0].to === '2027-09-12' && one.add[0].amount === 60 && near(one.add[0].months.get(7), 30 * 2 / 7) && near(sum([...one.add[0].months.values()]), 60) && sum([...one.short.values()]) === 60, one);
check('125 asked for are two beds, and 60 of three beds sold are none to leave out', wants({ '2027-08-30': 60, '2027-09-06': 65 }).add.length === 2 && !one.out.length, wants({ '2027-08-30': 60, '2027-09-06': 65 }).add);
check('29 bunches are less than half of a bed: none is added, and 30 are half', !wants({ '2027-08-30': 15, '2027-09-06': 14 }).add.length && wants({ '2027-08-30': 15, '2027-09-06': 15 }).add.length === 1);
const had = wants({ '2027-07-12': 70 }), planned = wants({ '2027-08-30': 30, '2027-09-06': 30 }, { have: 30 });
check('a week that had something to sell is short only by the rest', had.short.size === 1 && [...had.short.values()][0] < 70 - 29.9 && !planned.add.length, [had, planned]);
const dead = farm([...chard, { id: 'c4', bedId: 'b4', cropId: 'chard', date: '2027-07-06', failed: { on: '2027-08-20' } }]), wentWithout = of1(read({ eng: dead, entries: chEntries, sales: chSales, book: asked({ '2027-08-30': 30 }, 0, 'chard|bunch') }));
check('kitchens went without because a planned bed failed: that is no reason for one more', near([...wentWithout.short.values()][0], 30 - 25.5) && !wentWithout.add.length, wentWithout);
const far = wants({ '2027-11-22': 60 });
check('60 asked for in November, ten weeks past the last bed, are out of reach of one', sum([...far.short.values()]) === 60 && !far.add.length, far);
const vague = asked({ '2027-07-12': 0 }, 40, 'chard|bunch');
vague.asks['2027-07-12'].rows['chard|bunch'].who.marsh.more = true;
check('a kitchen that wanted more without a figure is told, and adds no bed', of1(read({ eng: farm(chard), entries: chEntries, sales: chSales, book: vague })).more === false && of1(read({ eng: farm(chard), entries: chEntries, sales: chSales, book: { asks: { '2027-08-30': { ...vague.asks['2027-07-12'], rows: { 'chard|bunch': { ...vague.asks['2027-07-12'].rows['chard|bunch'], have: 0 } } } } } })).more === true);
const both = of1(read({ book: asked({ '2027-05-24': 25, '2027-05-31': 25 }) }));
check('beds too late and kitchens asking too early: three are left out and one is added', ids(both.out) === 'p9,p10,p11' && both.add.length === 1 && both.add[0].from === '2027-05-24', both);

// ── the figures of the months ──
const flat = N.months([10.5, 10.5], [0, 10.5], [0, 0]), grown = N.months([33.4, 20.2], [0, 0], [0, 12.4]);
check('a month whose whole picking is left out gives nothing next year, never less', flat.was.join() === '11,10' && flat.then.join() === '11,0', flat);
check('a month with no change reads the same in both rows, and one with a bed added reads more', grown.then[0] === grown.was[0] && grown.then[1] === 33, grown);

// ── the answers ──
const kept = N.answer(2027, [{ row: x, out: x.out, add: [] }, { row: one, out: [], add: one.add }]);
check('an answer keeps the season, how many beds there were, the plantings to leave out and the days an added bed is picked', JSON.stringify(kept) === JSON.stringify({ year: 2027, set: [{ key: 'beets|bunch', beds: 11, out: ['p9', 'p10', 'p11'], add: [] }, { key: 'chard|bunch', beds: 3, out: [], add: [{ from: '2027-08-30', to: '2027-09-12' }] }] }), kept);
const bad = [{ ...kept, year: '2027' }, { ...kept, set: [{ ...kept.set[0], out: [4] }] }, { ...kept, set: [{ ...kept.set[1], add: [{ from: '2027-09-12', to: '2027-08-30' }] }] }, { year: 2027 }, null];
check('it is read back from the plan, and what is no answer is not', N.answerOf({ settings: { nextBeds: kept } }) === kept && bad.every(b => N.answerOf({ settings: { nextBeds: b } }) === null) && N.answerOf({ settings: {} }) === null);
const early2 = N.bedOn(all, x, { from: '2027-08-30', to: '2027-09-12' });
check('a saved bed to add stands again in its two weeks, as large as an average bed of the crop', near(early2.amount, 608 / 11) && early2.weeks.size === 2 && near(sum([...early2.weeks.values()]), 608 / 11) && early2.from === '2027-08-30', early2);
const others = { year: 2027, set: [kept.set[1]] }, joined = N.keeping(others, N.answer(2027, [{ row: x, out: x.out, add: [] }]), new Set(['beets|bunch']));
check('what was saved for a crop that is not on the page now stays saved beside a new answer', JSON.stringify(joined.set.map(s => s.key)) === '["beets|bunch","chard|bunch"]' && N.sameAnswer(joined, kept) && N.keeping(kept, N.answer(2027, []), new Set(['beets|bunch', 'chard|bunch'])).set.length === 0, joined);
const before = JSON.stringify(farm(beets).plan), held = farm(beets);
read({ eng: held });
check('reading the season changes nothing in the plan', JSON.stringify(held.plan) === before);
state.finished = true;
