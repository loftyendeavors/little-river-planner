'use strict';
// What a season's records say of the yields for next year (LRFOwnYields), in figures a grower can work by hand: a bed of 50 ft of bush beans at
// 1.2 lb a foot, nine tenths sold at $5, picked for three weeks: 54 lb, 18 a week.
// A change that would ask about a good yield, take a week nobody wrote down for one with nothing picked, or put a figure in use that was
// changed by hand since, fails here.
// usage: node ownyields_test.cjs <app-dir> <plan.json (backup or shipped)>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), at = n => require(path.join(appDir, 'js', n));
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), F = at('forecast.js'), Own = at('ownyields.js');
const failed = [], state = { finished: false };
let of = 0;
const check = (name, ok, detail) => {
  of++;
  if (!ok) failed.push(name);
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 900)));
};
process.on('exit', () => console.log(JSON.stringify({ passed: of - failed.length, of, finished: state.finished, failed })));
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)), soil = core.beds.find(b => E.create(JSON.parse(JSON.stringify(core)), Lib).isSoilBed(b));
const BEAN = { id: 'bean_bush', name: 'Bush beans', family: 'Other', method: 'DS', baseUnit: 'lb', price: 5, dtm: 55, hw: 21, mk: 0.9, yBasis: 'ft', yield: 1, inRow: 6, rowSp: 12, seedsFt: 2, gh: 0, tray: 72, spc: 1, n: 1, p: 1, k: 1, seed1000: 1, tower: false, blackout: null };
const garden = { id: 'g', name: 'Front Field', type: 'field', active: true, order: 0, dtmFactor: 1, frost: true };
const bean = (id, bedId, date, more) => ({ id, bedId, cropId: 'bean_bush', date, ...more });
const farm = (plantings, { crop, list = { crops: { bean_bush: { field: { yield: 1.2 } } } }, varieties = [] } = {}) => E.create({ ...core, settings: { ...core.settings, year: 2027, turnover: 7, frostLast: '05-03', frostFirst: '11-01', firstCoolField: '04-01', firstWarmField: '05-03', lastOutdoorField: '10-01' },
  gardens: [garden], beds: [1, 2, 3, 4].map(n => ({ ...soil, id: 'b' + n, gardenId: 'g', bed: String(n), l: 50, active: true })), plantings, crops: [{ ...BEAN, ...crop }], varieties, customers: [], lrfNext: {}, assumptions: { v: 1, crops: {}, varieties: {}, sell: {}, ...list } }, Lib);
const read = (eng, records, today = '2027-12-01') => Own.read(F.build(eng, { year: 2027, use: 'commercial' }), eng, records, today);
/** A share of what each planting was forecast to give, written down on the Tuesday of its weeks; `weeks` says which. */
const season = (eng, share, weeks = () => true) => {
  const m = F.build(eng, { year: 2027, use: 'commercial' }), out = [];
  let n = 0;
  for (const c of F.periods(m, 'week')) for (const row of m.rows) for (const x of row.plantings) {
    const q = F.share(x, c.i0, c.i1, true);
    if (q > 1e-9 && weeks(n++)) out.push({ id: 'h' + out.length, plantingId: x.p.id, cropId: row.cropId, date: E.d2s(E.addDays(c.start, 1)), unit: row.unit, marketable: q * (typeof share === 'function' ? share(x.p) : share), culls: 3 });
  }
  return out;
};
const plan = [bean('a1', 'b1', '2027-05-18'), bean('a2', 'b2', '2027-07-06')], eng = farm(plan), low = read(eng, season(eng, 0.8)), x = low.asked[0];
check('six weeks at 14.4 lb of 18 are 20% under: 1.2 lb a foot reads 0.96, and the same plan gives 21.6 lb and $108 less', low.asked.length === 1 && x.kind === 'crops' && x.id === 'bean_bush' && x.env === 'field' && x.was === 1.2 && x.to === 0.96 && near(x.amount, -21.6) && near(x.worth, -108) && !x.thin, low);
const lowered = F.build(farm(plan, { list: { crops: { bean_bush: { field: { yield: x.to } } } } }), { year: 2027, use: 'commercial' }).rows[0], now = F.build(eng, { year: 2027, use: 'commercial' }).rows[0];
check('what it says the same plan would give is what the forecast gives with the figure set', near(lowered.pickedTotal - now.pickedTotal, x.amount), [lowered.pickedTotal, now.pickedTotal]);
check('10% under is close, and stays', (r => !r.asked.length && r.close === 1)(read(eng, season(eng, 0.9))));
check('30% over every week reads 1.56', read(eng, season(eng, 1.3)).asked[0]?.to === 1.56);
const three = read(eng, season(eng, 0.8, n => n % 2 === 0)).asked[0], four = read(eng, season(eng, 0.8, n => n < 4)).asked[0];
check('three weeks written down of six: the same 20% under, and it starts switched off; with four of six it starts on', !!three && three.thin && three.told === 3 && three.of === 6 && near(three.off, -0.2) && !!four && !four.thin, [three, four]);
check('two weeks written down say nothing, and are counted as too few', (r => !r.asked.length && r.few === 1 && !r.close)(read(eng, season(eng, 0.5, n => n < 2))));
check('the week in hand is not held against its forecast', read(eng, season(eng, 0.8), '2027-07-28').few === 1);
const early = read(eng, season(eng, 1).map(r => ({ ...r, date: E.d2s(E.addDays(E.s2d(r.date), -7)) })));
check('a season picked a week early is no other yield', !early.asked.length, early.asked);
const start = [bean('a1', 'b1', '2027-05-18')], began = farm(start), slow = ['2027-07-06', '2027-07-13', '2027-07-20', '2027-07-27'].map((date, i) => ({ id: 's' + i, plantingId: 'a1', cropId: 'bean_bush', date, unit: 'lb', marketable: [18, 12, 12, 12][i], culls: 0 }));
check('a bed that began a week early and gave its 54 lb over four weeks is on its forecast', (x => !x.asked.length && x.close === 1)(read(began, slow)), read(began, slow));
const picky = { list: { sell: { bean_bush: { pattern: 'weekly' } } } }, wide = farm([bean('a1', 'b1', '2027-05-18', { hw: 42, harvestMode: 'window' })], picky), perWeek = read(wide, season(wide, 0.8)).asked[0];
check('picked weekly for six weeks where the crop’s own figure is for three: 1 lb over 42 days is 0.167 a week, and 20% under reads 0.133', !!perWeek && perWeek.weekly && near(perWeek.value, 1 / 6) && perWeek.to === 0.133, perWeek);
const twoSpans = farm([bean('a1', 'b1', '2027-05-18', { hw: 42, harvestMode: 'window' }), bean('a2', 'b2', '2027-05-18')], picky);
check('two plantings made with two figures are not asked about as one', !read(twoSpans, season(twoSpans, 0.8)).asked.length);
const copied = farm([bean('a1', 'b1', '2027-05-18', { growingDefaults: { v: 1, cropId: 'bean_bush', crop: { yield: { present: true, value: 2 } } } })], { list: {} }), from2 = read(copied, season(copied, 0.8)).asked[0];
check('a planting forecast by a yield copied to it is held against that one: 2 reads 1.6, not 1 reads 0.8', !!from2 && from2.value === 2 && from2.to === 1.6, from2);
const bags = farm(plan, { list: { crops: { bean_bush: { field: { yield: 1.2 } } }, sell: { bean_bush: { things: { bag: { id: 'bag', n: 1, name: 'Bag of beans', from: 'harvest', unit: 'bag', price: 5, share: 30, holds: 1, of: 'lb' } } } } } });
check('a crop packed two ways is not asked about: neither line says what the bed gave', (x => !x.asked.length && !x.close && !x.few)(read(bags, season(bags, 0.6))));
const typed = farm([bean('a1', 'b1', '2027-05-18', { yield: 60 }), bean('a2', 'b2', '2027-07-06')]);
check('a yield typed for one planting is that planting’s: only the other’s three weeks are read', (r => r.asked.length === 1 && r.asked[0].of === 3 && near(r.asked[0].off, -0.2))(read(typed, season(typed, p => (p.id === 'a1' ? 0.3 : 0.8)))));
const home = farm([plan[0], bean('a2', 'b2', '2027-07-06', { use: 'personal' })]);
const gift = season(eng, 1).concat(season(eng, 0.3).map(r => ({ ...r, id: 'g' + r.id, use: 'personal' })));
check('nor is a picking kept for the house from a bed grown for sale', !read(eng, gift).asked.length);
check('what the farm grows for its own table is in neither figure', read(home, season(home, 0.8).concat({ id: 'p', plantingId: 'a2', cropId: 'bean_bush', date: '2027-09-07', unit: 'lb', marketable: 90 })).asked[0]?.of === 3);
const bare = farm(plan, { list: {} }), own = read(bare, season(bare, 0.8)).asked[0];
check('a crop with no figure of the farm’s own goes from the crop’s 1 lb to 0.8, and none is what it was', !!own && own.was === null && own.value === 1 && own.to === 0.8, own);
const kinds = farm([bean('a1', 'b1', '2027-05-18', { varietyId: 'v' }), bean('a2', 'b2', '2027-05-18')], { varieties: [{ id: 'v', cropId: 'bean_bush', name: 'Provider' }], list: { crops: { bean_bush: { field: { yield: 1.2 } } }, varieties: { v: { field: { yield: 2 } } } } });
const split = read(kinds, season(kinds, p => (p.id === 'a1' ? 0.5 : 1)));
check('a variety with a yield of its own is asked about by itself, and its crop is close', split.asked.length === 1 && split.asked[0].kind === 'varieties' && split.asked[0].id === 'v' && split.asked[0].to === 1 && split.close === 1, split);
// a crop cut once, planting by planting: 50 ft at 1 head a foot, nine tenths sold
const once = { list: { crops: { bean_bush: { field: { yield: 1 } } }, sell: { bean_bush: { pattern: 'once' } } } }, cuts = [bean('c1', 'b1', '2027-05-04'), bean('c2', 'b2', '2027-06-01'), bean('c3', 'b3', '2027-06-29'), bean('c4', 'b4', '2027-07-20')];
const cut = farm(cuts, once), late = list => list.map(r => ({ ...r, date: E.d2s(E.addDays(E.s2d(r.date), 8)) })), whole = read(cut, late(season(cut, 0.7)));
check('four beds cut once, each a week after its day and 30% under: held bed by bed, 1 reads 0.7', whole.asked.length === 1 && whole.asked[0].once && whole.asked[0].told === 4 && whole.asked[0].to === 0.7, whole);
check('two beds of a crop cut once are too few', read(farm(cuts.slice(0, 2), once), season(farm(cuts.slice(0, 2), once), 0.5)).few === 1);
const heads = value => farm(plan, { crop: { yBasis: 'plant', baseUnit: 'head' }, list: { crops: { bean_bush: { field: { yield: value } } } } });
check('a plant gives one head: 40% over 1 a plant was more plants, and 0.7 a plant is raised no further than 1', !read(heads(1), season(heads(1), 1.4)).asked.length && read(heads(0.7), season(heads(0.7), 1.6)).asked[0]?.to === 1);
check('a plant that gives ten each may give thirteen', read(heads(10), season(heads(10), 1.3)).asked[0]?.to === 13);

// when it is asked, and the turn of the year
const answered = Own.answer(2027, low.asked), held = { settings: { year: 2027, ownYields: answered }, assumptions: { v: 1, crops: { bean_bush: { field: { yield: 1.2 }, tunnel: { yield: 1.2 } } } } };
check('it is asked from December 1 of the plan’s year until it is answered, also after New Year, and not a year on', [['2027-11-30', false], ['2027-12-01', true], ['2028-03-01', true], ['2028-12-01', false]].every(([day, is]) => Own.due({ settings: {} }, 2027, day) === is) && !Own.due(held, 2027, '2027-12-05') && !Own.due({ settings: { ownYields: Own.answer(2027, []) } }, 2027, '2027-12-05') && Own.due(held, 2028, '2028-12-01'));
const go = Own.turn(held, 2027, 2028), edited = { ...held, assumptions: { v: 1, crops: { bean_bush: { field: { yield: 1.1 } } } } }, used = { ...held, assumptions: { v: 1, crops: { bean_bush: { field: { yield: 0.96 } } } } };
check('turned to 2028, the field reads 0.96 and no other place is touched', JSON.stringify(go) === JSON.stringify([{ kind: 'crops', id: 'bean_bush', env: 'field', value: 0.96 }]), go);
check('turned back it is 1.2 again; a figure changed by hand since stands; other years’ turns do nothing', !Own.turn(held, 2028, 2029).length && Own.turn(used, 2028, 2027)[0]?.value === 1.2 && !Own.turn(edited, 2027, 2028).length && !Own.turn(held, 2027, 2026).length && !Own.turn(used, 2028, 2029).length);
check('an answer that can’t be read is none', ['x', { year: 2027 }, { year: 2027, set: [{ kind: 'beds', id: 'a', env: 'field', was: 1, to: 2 }] }, { year: 2027, set: [{ kind: 'crops', id: 'a', env: 'field', was: 1, to: '2' }] }].every(v => Own.answerOf({ settings: { ownYields: v } }) === null && !Own.turn({ ...held, settings: { ownYields: v } }, 2027, 2028).length));
state.finished = true;
if (failed.length) process.exitCode = 1;
