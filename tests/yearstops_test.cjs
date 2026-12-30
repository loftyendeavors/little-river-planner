'use strict';
/* The days the walk through the year stops at, and what it says of a week (js/yearstops.js), on the made-up farm of tests/farm.
 *   1. Its dollars are the Forecast's: the year's weeks together are the season's total, and a week's crops are that week's.
 *   2. The stops stand in the order of the year, none closer than NEAR days to the next, and there are no more than MOST of the plan's own.
 *   3. They follow the plan: a first sowing set earlier moves its stop, and is one of that week's jobs.
 *   4. Wildlife is told of only near the shore it was watched from, and takes no stop away from the plan.
 *   5. A farm with nothing planted has a year too.
 * usage: node yearstops_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const failed = []; let passed = 0, of = 0;
const check = (name, ok, detail) => { of++; if (ok) passed++; else failed.push({ name, detail: JSON.stringify(detail) }); };
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), F = req('forecast.js'), S = req('yearstops.js');
const load = () => { const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')); return raw.format ? IO.unpack(raw) : IO.split(raw).core; };
const near = (a, b, by = 0.5) => Math.abs(a - b) <= by, BAY = { lat: 41.7, lon: -70.2 };
const plan = load(), y = S.read(E.create(plan, Lib)), whole = y.model.rows.reduce((n, row) => n + row.worth, 0);

check('the year sells for what the Forecast says', whole > 0 && near(y.total, whole), [y.total, whole]);
const first = (8 - y.date(0).getDay()) % 7, weeks = [];
for (let i = first; i + 6 < y.days; i += 7) weeks.push(y.week(i));
const ends = F.sum(y.model.rows.reduce((all, row) => all.map((n, i) => n + row.value[i]), new Array(y.days).fill(0)), first, first + weeks.length * 7 - 1);
check('its weeks together are the same dollars', near(weeks.reduce((n, w) => n + w.worth, 0), ends, 1), ends);
check('a week’s crops are that week’s dollars', weeks.every(w => near(w.crops.reduce((n, c) => n + c.worth, 0), w.worth)), weeks.find(w => !near(w.crops.reduce((n, c) => n + c.worth, 0), w.worth)));
const best = y.stops.find(x => x.kind === 'best');
check('the best week is the one that sells for most', best && weeks.every(w => w.worth <= y.week(best.i).worth + 0.01), best);

const apart = list => list.every((x, k) => !k || x.i - list[k - 1].i >= S.NEAR);
check('the stops stand in order, each with room round it', y.stops.length > 6 && apart(y.stops), y.stops.map(x => [x.i, x.title]));
check('there are no more of them than can be walked', y.stops.length <= S.MOST, y.stops.length);
check('the seasons turn in order', y.turns.every((t, k) => !k || t > y.turns[k - 1]), y.turns);

const seed = y.stops.find(x => x.kind === 'seed'), moved = load();
check('the first seeds are one of that week’s jobs', seed && y.week(seed.i).jobs.some(j => j.kind === 'sow'), seed);
const eng = E.create(moved, Lib), early = moved.plantings.find(p => y.index(eng.calc(p)?.sow) === seed.i);   // its date is the day it goes in the field
early.date = E.d2s(E.addDays(E.s2d(early.date), -7));
const after = S.read(E.create(moved, Lib)).stops.find(x => x.kind === 'seed');
check('a first sowing set a week earlier moves its stop', after.i === seed.i - 7, [seed.i, after.i]);

const wild = x => ['osprey', 'bass', 'tuna'].includes(x.kind), bay = S.read(E.create(plan, Lib), BAY);
check('wildlife is told of on its own shore', bay.stops.filter(wild).length === 3 && apart(bay.stops), bay.stops.map(x => x.title));
check('nowhere else, and not where the farm’s place isn’t known', !y.stops.some(wild) && !S.read(E.create(plan, Lib), { lat: 44.5, lon: -72.6 }).stops.some(wild));
check('it takes no stop away from the plan', JSON.stringify(bay.stops.filter(x => !wild(x)).map(x => [x.i, x.title])) === JSON.stringify(y.stops.map(x => [x.i, x.title])));

const none = load();
none.plantings = [];
const empty = S.read(E.create(none, Lib)), week = empty.week(180);
check('a farm with nothing planted has a year to walk', empty.total === 0 && empty.stops.length >= 2 && !empty.stops.some(x => ['seed', 'pick', 'best', 'busy', 'last'].includes(x.kind)), empty.stops);
check('and a week with nothing in it', !week.crops.length && !week.jobs.length && week.worth === 0, week);

console.log(JSON.stringify({ passed, of, failed }));
process.exitCode = failed.length ? 1 : 0;
