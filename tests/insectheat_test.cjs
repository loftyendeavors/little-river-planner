'use strict';
// When five field insects are due, by the heat of the season (LRFInsectHeat, #1307), in days a grower can add up by hand: a high of 60 and a low of 40
// is 10 degree days over 40 °F, so 360 of them are there on the 36th day, February 5. Then the seasons at Hyannis airport: each one's dates against
// docs/data/pests-and-diseases/degree_days_hyannis.csv, which was made from another record of the same place, and how far off a date is weeks before.
// usage: node insectheat_test.cjs <app-dir> <plan.json (backup or shipped)> <repo>
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile, repo] = process.argv.slice(2), at = n => require(path.join(appDir, 'js', n));
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), H = at('insectheat.js');
const failed = [], state = { finished: false };
let of = 0;
const check = (name, ok, detail) => {
  of++;
  if (!ok) failed.push(name);
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 900)));
};
process.on('exit', () => console.log(JSON.stringify({ passed: of - failed.length, of, finished: state.finished, failed })));
const plus = (day, n) => E.d2s(E.addDays(E.s2d(day), n)), apart = (a, b) => Math.round((E.s2d(a) - E.s2d(b)) / 86400000);
const run = (from, to, hiF, loF) => { const out = []; for (let d = from; d <= to; d = plus(d, 1)) out.push({ date: d, hiF, loF }); return out; };
const line = (lines, insect, event) => lines.find(x => x.insect.id === insect && x.event.id === event);
/** A past season with every day alike. */
const alike = (year, middle) => ({ year, days: new Map(run('2024-01-01', '2024-09-30', middle, middle).map(d => [d.date.slice(5), middle])) });

// ── the sum ──
const steady = H.due({ today: '2027-03-01', days: run('2027-01-01', '2027-02-28', 60, 40), past: null }), first = line(steady, 'seedcorn-maggot', 'peak-1');
check('10 degree days a day: seedcorn maggot’s 360 is there on February 5, and it is read', first.from === '2027-02-05' && first.likely === '2027-02-05' && first.to === '2027-02-05' && first.by === 'read', first);
check('with no past season and no day beyond, a flight has no date', line(steady, 'onion-maggot', 'peak-1').likely === null && line(steady, 'onion-maggot', 'peak-1').by === null, line(steady, 'onion-maggot', 'peak-1'));
const cold = H.heat({ today: '2027-01-11', days: [...run('2027-01-01', '2027-01-05', 60, 40), ...run('2027-01-06', '2027-01-09', 38, 20)] }, 40);
check('a cold day adds nothing and takes nothing away; a day not read is counted as missing', cold.sum === 50 && cold.read === 9 && cold.missing === 1, cold);
check('today is not over, so its heat is not in what was read', H.heat({ today: '2027-01-03', days: run('2027-01-01', '2027-01-05', 60, 40) }, 40).sum === 20);
const wrong = H.heat({ today: '2027-01-06', days: [{ date: '2027-01-01', hiF: 40, loF: 60 }, { date: '2027-01-02', hiF: 190, loF: 40 }, { date: '2027-01-03', hiF: null, loF: 40 }, ...run('2027-01-04', '2027-01-05', 60, 40)] }, 40);
check('a high under its low, 190 °F and an empty reading are no readings', wrong.sum === 20 && wrong.missing === 3, wrong);

// ── what is read, what is forecast, what is usual ──
const warm = alike(2025, 50), warmer = alike(2024, 60), cool = alike(2023, 45);
const ahead = H.due({ today: '2027-01-30', days: run('2027-01-01', '2027-02-05', 60, 40), past: [warm, warmer, cool] });
check('reached on the last day forecast: by the forecast, one date', (x => x.by === 'forecast' && x.from === '2027-02-05' && x.to === '2027-02-05')(line(ahead, 'seedcorn-maggot', 'peak-1')), line(ahead, 'seedcorn-maggot', 'peak-1'));
const patchy = line(H.due({ today: '2027-01-30', days: [...run('2027-01-01', '2027-02-02', 60, 40), ...run('2027-02-04', '2027-02-12', 60, 40)], past: [warm, warm] }), 'seedcorn-maggot', 'peak-1');
check('a day missing from the forecast is lent by the past, and the date is said to be so', patchy.likely === '2027-02-05' && patchy.by === 'usual', patchy);
// 360 by February 5; 92 more to 452: 5 days at 20, 10 at 10, 19 at 5
check('past the forecast each past season goes on from the heat so far: earliest, middle and latest', (x => x.by === 'usual' && x.from === '2027-02-10' && x.likely === '2027-02-15' && x.to === '2027-02-24')(line(ahead, 'cabbage-maggot', 'peak-1')), line(ahead, 'cabbage-maggot', 'peak-1'));
const even = line(H.due({ today: '2027-01-30', days: run('2027-01-01', '2027-02-05', 60, 40), past: [warm, warmer] }), 'cabbage-maggot', 'peak-1');
check('of two middles the earlier one, so that a cover is on in time', even.likely === '2027-02-10', even);
const hole = [...run('2027-01-01', '2027-01-10', 60, 40), ...run('2027-01-21', '2027-02-28', 60, 40)], gap = line(H.due({ today: '2027-03-01', days: hole, past: [warm, warmer, cool] }), 'seedcorn-maggot', 'peak-1');
check('ten days not read are lent by each past season and widen the dates', gap.from === '2027-01-26' && gap.likely === '2027-02-05' && gap.to === '2027-02-10' && gap.missing === 10 && gap.by === 'usual', gap);
const own = line(H.due({ today: '2025-01-01', days: [], past: [warm, warmer] }), 'seedcorn-maggot', 'peak-1');
const refused = day => ['due', 'heat'].every(f => { try { H[f]({ today: day, days: [], past: [warm] }, 40); return false; } catch (_) { return true; } });
check('a day that is none is refused, and not counted from for ever', ['', 'today', '2027-02-30', null, undefined].every(refused));
check('a season is never forecast from itself', own.from === own.to && own.to === '2025-01-18', own);
const leap = line(H.due({ today: '2028-02-25', days: run('2028-01-01', '2028-02-24', 40, 40), past: [{ year: 2027, days: new Map([...alike(2027, 50).days].filter(([d]) => d !== '02-29')) }] }), 'seedcorn-maggot', 'peak-1');
check('February 29 is a day of its own, also from a season that had none', leap.likely === '2028-03-31', leap);
check('the flights come by date', ahead.every((x, i) => !i || !x.likely || ahead[i - 1].likely <= x.likely));

// 5, 10 and 20 a day: 290 is there on February 27, January 29 and January 15; onion maggot's peak on day 147, 74 and 37
const usual = H.due({ today: '2027-01-01', days: [], past: [warm, warmer, cool] }), starts = ['cabbage-maggot', 'onion-maggot'].map(id => line(usual, id, 'peak-1'));
check('the first cabbage maggot flies have a sum of their own; onion maggot’s come two weeks before the peak', starts[0].first === '2027-01-29' && starts[1].likely === '2027-03-15' && starts[1].first === '2027-03-01', starts.map(x => [x.first, x.likely]));
check('no other flight has a day to cover before, nor has one with no date', usual.filter(x => x.first).length === 2 && line(steady, 'onion-maggot', 'peak-1').first === null, usual.filter(x => x.first).map(x => [x.insect.id, x.event.id]));

// ── a day from its hours ──
const HOUR = 3600000, noon = Date.UTC(2027, 3, 10, 4), hours = (from, n, temp) => Array.from({ length: n }, (_, i) => ({ ms: from + i * HOUR, tempF: temp(i) }));   // midnight of April 10 in New York
const day = H.daysOf(hours(noon, 12, i => 40 + i), hours(noon - 5 * HOUR, 41, i => (i < 17 ? 99 : 30)), 'America/New_York');
check('a forecast counts only after the last hour read, and a day of 12 hours is left out', day.length === 1 && day[0].date === '2027-04-10' && day[0].hiF === 51 && day[0].loF === 30, day);
check('the day the clocks go forward has 23 hours and counts', H.daysOf(hours(Date.UTC(2027, 2, 14, 5), 23, i => 30 + i), [], 'America/New_York').map(d => `${d.date} ${d.hiF} ${d.loF}`).join() === '2027-03-14 52 30');

check('22 hours of a day are enough, 21 are not', [22, 21].map(n => H.daysOf(hours(noon, n, i => 40 + i), [], 'America/New_York').length).join() === '1,0');

// ── the seasons at Hyannis ──
const past = H.seasonsNear({ lat: 41.63, lon: -70.39 });
check('Osterville is near enough to Hyannis; New Bedford, and a farm with no place, are not', !!past && past.length === 12 && H.seasonsNear({ lat: 41.64, lon: -70.93 }) === null && H.seasonsNear(null) === null && H.seasonsNear({}) === null);
check('every past season has all its days to September 30', past.every(s => s.days.size === (s.year % 4 ? 273 : 274) && [...s.days.values()].every(v => v >= 0 && v < 95)), past.map(s => [s.year, s.days.size]));
const near27 = ['cabbage-maggot', 'onion-maggot'].map(id => H.due({ today: '2027-01-02', days: [], past }).find(x => x.insect.id === id && x.event.id === 'peak-1'));
check('in a usual year at Hyannis the first cabbage maggot flies come April 24, 17 days before their peak, and onion maggot’s May 13', near27.map(x => `${x.first} ${x.likely}`).join() === '2027-04-24 2027-05-11,2027-05-13 2027-05-27', near27.map(x => [x.first, x.likely]));
const lived = s => [...s.days].map(([d, v]) => ({ date: `${s.year}-${d}`, hiF: v, loF: v })), whole = s => H.due({ today: `${s.year}-10-01`, days: lived(s), past: null });
const [head, ...rows] = fs.readFileSync(path.join(repo, 'docs/data/pests-and-diseases/degree_days_hyannis.csv'), 'utf8').trim().split('\n').map(l => l.split(','));
const EVENT = { 'first peak': 'peak-1', 'second peak': 'peak-2', 'third peak': 'peak-3', 'first flight starts': 'flight-1', 'first flight peaks': 'peak-1', 'second flight starts': 'flight-2', 'second eggs hatch': 'hatch-2', 'spring flight starts': 'flight-1' };
const off = [], sums = [];
for (const [insect, event, baseF, sum, ...dates] of rows) {
  dates.forEach((d, i) => {
    const year = head[4 + i], x = line(whole(past.find(s => s.year === +year)), insect, EVENT[event]);
    off.push(x.likely ? Math.abs(apart(x.likely, `${year}-${d}`)) : 99);
    if (x.insect.baseF !== +baseF || x.event.sum !== +sum) sums.push([insect, event]);
  });
}
check('the 65 dates of five seasons: the same sums, 50 the same day and none more than a day off', !sums.length && off.length === 65 && off.filter(n => !n).length === 50 && Math.max(...off) === 1, { sums, off: off.join('') });
const figures = fs.readFileSync(path.join(repo, 'docs/data/pests-and-diseases/figures.csv'), 'utf8').split('\n').filter(l => /^[\w-]+,arrival,/.test(l));
const unheld = H.INSECTS.flatMap(x => x.events.filter(e => !figures.some(l => l.startsWith(x.id + ',') && new RegExp(`(?<!\\d)${e.sum}(?!\\d)`).test(l.split(',um-')[0]))).map(e => `${x.id} ${e.sum}`));
check('every one of the 15 sums stands in the figures with its source', !unheld.length && H.INSECTS.flatMap(x => x.events).length === 15, unheld);
let missed = 0, inside = 0, n = 0;
for (const s of past) for (const truth of whole(s)) {
  if (!truth.likely) continue;   // a season that never got there: the count below says so
  const today = plus(truth.likely, -28), said = line(H.due({ today, days: lived(s).filter(d => d.date < today), past }), truth.insect.id, truth.event.id);
  n++;
  missed += Math.abs(apart(said.likely, truth.likely));
  if (said.from <= truth.likely && truth.likely <= said.to) inside++;
}
console.log(`     four weeks before, each season forecast from the others: ${(missed / n).toFixed(1)} days off, ${Math.round(100 * inside / n)}% within the dates given (${n})`);
check('four weeks before, a date is under three days off on average, and more than 85 in 100 fall within the dates given', n === 180 && missed / n < 3 && inside / n > 0.85, [n, missed / n, inside / n]);

// ── which plantings ──
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, base = E.create(core, Lib);
const feeds = Object.fromEntries(H.INSECTS.map(x => [x.id, e => [...new Set(Lib.crops.filter(c => x.events[e].on(c)).map(c => c.name))].sort().join()]));
check('onion maggot and leafminer feed on the onion family, cabbage maggot on the cabbage family with radish, turnip and stock', feeds['onion-maggot'](0) === 'Garlic,Leek,Onion (bulb),Scallion' && feeds['allium-leafminer'](0) === feeds['onion-maggot'](0) && ['Radish', 'Hakurei turnip', 'Kale', 'Stock'].every(c => feeds['cabbage-maggot'](0).split(',').includes(c)) && !/Micro/.test(feeds['cabbage-maggot'](0)), feeds['cabbage-maggot'](0));
check('corn borer’s first flight is for corn alone, its second for peppers, beans and potatoes too', feeds['corn-borer'](0) === 'Sweet corn' && feeds['corn-borer'](2) === 'Bush bean,Pepper,Pole bean,Potato,Sweet corn', [feeds['corn-borer'](0), feeds['corn-borer'](2)]);
check('seedcorn maggot feeds on beans, peas and corn, and early on onions too', feeds['seedcorn-maggot'](0) === 'Bush bean,Onion (bulb),Pole bean,Snap pea,Sweet corn' && feeds['seedcorn-maggot'](1) === 'Bush bean,Pole bean,Snap pea,Sweet corn', feeds['seedcorn-maggot'](0));
const eats = (insect, name, fam) => H.INSECTS.find(x => x.id === insect).on({ name, family: fam });
check('a crop the grower added counts by its name where its family is empty, and by its family however it is typed', eats('onion-maggot', 'Shallots', '') && eats('onion-maggot', 'Cipollini', ' allium') && eats('onion-maggot', 'Ramps', 'Alliaceae') && eats('seedcorn-maggot', 'Favas', 'Fabaceae') && eats('cabbage-maggot', 'Pak Choi', undefined) && eats('corn-borer', 'Peppers, Italian', '') && !eats('cabbage-maggot', 'Radish, micro', 'Microgreens') && !eats('corn-borer', 'Peppercress', 'Brassica') && !eats('corn-borer', 'Tomatoes', ''));
const soil = core.beds.find(b => base.isSoilBed(b) && base.envOf(b) === 'field'), house = core.beds.find(b => base.isSoilBed(b) && base.envOf(b) === 'heated'), tower = core.beds.find(b => base.isTower(b));
const plant = (id, bed, cropId, date) => ({ id, bedId: bed.id, cropId, date }), eng = E.create({ ...core, plantings: [plant('before', soil, 'kale', '2027-04-10'), plant('later', soil, 'kale', '2027-07-20'), plant('house', house, 'kale', '2027-04-10'), plant('tower', tower, 'kale', '2027-04-10'), plant('other', soil, 'lettuce_head', '2027-04-10')] }, Lib);
const event = H.INSECTS.find(x => x.id === 'cabbage-maggot').events[0], beds = (from, to) => H.bedsAt(eng, { event, from, to }).map(x => x.plantingId + (x.covered ? ' covered' : '')).join();
check('kale in the ground on those days, and the one in a house marked; not a later one, nor a tower’s, nor lettuce', beds('2027-05-01', '2027-05-10') === 'before,house covered', beds('2027-05-01', '2027-05-10'));
check('a planting that goes in on the last day counts; without dates there are no beds', beds('2027-04-01', '2027-04-10') === 'before,house covered' && beds('2027-04-01', '2027-04-09') === '' && beds(null, null) === '', beds('2027-04-01', '2027-04-10'));
const crate = core.beds.find(b => base.envOf(b) === 'field' && !base.isTower(b) && !base.isSoilBed(b)), inCrate = { ...plant('crate', crate, 'kale', '2027-04-01'), shelter: { gardenId: 'nursery' }, out: '2027-05-15' };
const crates = E.create({ ...core, plantings: [inCrate] }, Lib), under = to => H.bedsAt(crates, { event, from: '2027-04-29', to }).map(x => x.covered).join();
check('crates in the nursery until May 15 are covered while they are all there, and not once they stand outside', under('2027-05-07') === 'true' && under('2027-05-20') === 'false', [crate && crate.id, under('2027-05-07'), under('2027-05-20')]);
state.finished = true;
