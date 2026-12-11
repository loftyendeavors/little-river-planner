'use strict';
// A plan started from nothing, without a browser: the three field dates worked from the two frosts (js/farmdates.js
// fromFrosts), and the empty plan itself (js/planio.js blank), which the planner's own reader and engine must open.
// usage: node start_plan_test.cjs <app-dir>
const path = require('path'), APP = process.argv[2];
const results = [], fail = [];
let finished = false;
process.on('exit', () => { if (!finished) { results.push('FAIL (the test stopped before its end)'); fail.push('(the test stopped before its end)'); } console.log(results.join('\n')); console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail })); });
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`); if (!ok) fail.push(name); };
global.window = global;
const E = require(path.join(APP, 'js/engine.js')), IO = require(path.join(APP, 'js/planio.js')), L = require(path.join(APP, 'js/library.js')), Lib = global.LRFLibrary || L, FD = require(path.join(APP, 'js/farmdates.js'));
const D = Lib.defaults, builtIn = Object.fromEntries(FD.FIELDS.map(f => [f.key, FD.validMonthDay(D[f.key]) ? D[f.key] : f.fallback]));
const day = md => E.s2d('2027-' + md), apart = (a, b) => Math.round((day(a) - day(b)) / 864e5);

const same = FD.fromFrosts(Lib, D.frostLast, D.frostFirst, 2027);
check('the built-in frosts give the built-in dates, all five', !!same && FD.KEYS.every(k => same[k] === builtIn[k]), [same, builtIn]);
const moved = FD.fromFrosts(Lib, '05-10', '10-12', 2027);
check('other frosts: the two typed stand as typed, cool-season and warm-season planting keep their distance from the last spring frost, and the end of outdoor planting its distance from the first fall frost',
  !!moved && moved.frostLast === '05-10' && moved.frostFirst === '10-12' && apart(moved.firstCoolField, '05-10') === apart(builtIn.firstCoolField, D.frostLast) && apart(moved.firstWarmField, '05-10') === apart(builtIn.firstWarmField, D.frostLast)
  && apart(moved.lastOutdoorField, '10-12') === apart(builtIn.lastOutdoorField, D.frostFirst) && FD.check(moved).length === 0, moved);
const edge = FD.fromFrosts(Lib, '01-05', '12-28', 2027);
check('a date worked past either end of the year stops at that end, and is still a day of the year', !!edge && FD.KEYS.every(k => FD.validMonthDay(edge[k])) && edge.firstCoolField >= '01-01' && edge.lastOutdoorField <= '12-31', edge);
check('a frost that is no day gives nothing, and frosts out of order give dates the planner\'s own check refuses', FD.fromFrosts(Lib, '13-40', '10-12', 2027) === null && FD.fromFrosts(Lib, '05-10', '', 2027) === null && FD.check(FD.fromFrosts(Lib, '10-12', '05-10', 2027)).length > 0);

// the dates are days of the plan's own year
const leap = FD.fromFrosts(Lib, '02-29', '10-30', 2028), back = FD.fromFrosts(Lib, E.d2s(E.addDays(E.s2d('2028-02-29'), -apart(builtIn.firstCoolField, D.frostLast))).slice(5), '10-30', 2028), plain = FD.fromFrosts(Lib, back ? back.frostLast : '', '10-30', 2027);
check('Feb 29 is a frost of a year that has one, and of no other year', !!leap && leap.frostLast === '02-29' && FD.check(leap).length === 0 && FD.fromFrosts(Lib, '02-29', '10-30', 2027) === null, leap);
check('a date worked back onto Feb 29 is Feb 29 in a leap year, and the day before March in a year without one: never a day the year lacks', !!back && back.firstCoolField === '02-29' && !!plain && plain.firstCoolField === '02-28', [back, plain]);

const plan = IO.blank(Lib, { farm: 'A made-up farm', year: 2031, dates: moved });
let opened = null, why = '';
try { IO.assertPlan(JSON.parse(JSON.stringify(plan))); const split = IO.split(JSON.parse(JSON.stringify(plan))); opened = E.create(split.core, Lib); } catch (e) { why = String(e && e.message); }
check('the empty plan is a plan to the planner\'s own reader and its engine: no ground, no planting, the library\'s crops to choose from', !!opened && opened.plan.gardens.length === 0 && opened.plan.beds.length === 0 && opened.plan.plantings.length === 0 && opened.crops().length > 10, why);
check('it carries the farm\'s name, its year and its five dates as its own, and the library\'s other defaults', !!opened && plan.settings.farm === 'A made-up farm' && plan.settings.year === 2031 && FD.KEYS.every(k => FD.read(opened).own[k] && FD.read(opened).dates[k] === moved[k]) && plan.settings.germ === D.germ && FD.read(opened).year === 2031, plan.settings);
// a plan started by a grower carries nothing of the owner's farm: no name but the one typed, no product choices, costs or soil figures
const OWNERS = ['prodBase', 'prodN', 'prodP', 'prodK', 'compostCost', 'towerNut', 'cellCost', 'trayCost', 'soilN', 'soilP', 'soilK', 'benchTrays'];
check('it carries no product choice, cost, soil or bench figure of the library\'s farm, and its name is the one typed', OWNERS.every(k => !(k in plan.settings)) && plan.settings.farm === 'A made-up farm' && D.farm !== plan.settings.farm, Object.keys(plan.settings));
const bare = IO.blank(Lib, { farm: 'B', year: 2031, dates: moved }), noDates = JSON.parse(JSON.stringify(bare)); for (const k of ['frostLast', 'frostFirst']) delete noDates.settings[k];
check('a plan that lacks its frosts is still read from the library\'s, as every plan is: nothing the engine reads is gone', (() => { try { const e = E.create(JSON.parse(JSON.stringify(noDates)), Lib); return !!e; } catch (_) { return false; } })());
check('the library\'s own defaults are not changed by starting a plan (the owner\'s plan reads them where it has no value of its own)', D.farm === 'Little River' && D.frostLast === '05-01' && D.benchTrays === 120 && D.prodBase === 'progro');
check('it is not the sample, and says nothing of where it came from: whoever opens it writes that', plan.lrfNext === undefined && plan.gardens !== Lib.sampleGardens);
check('the year offered for a new plan is this year until October, and from October the year to come', IO.seasonYear(new Date(2027, 1, 1)) === 2027 && IO.seasonYear(new Date(2027, 8, 30)) === 2027 && IO.seasonYear(new Date(2027, 9, 1)) === 2028 && IO.seasonYear(new Date(2027, 11, 31)) === 2028);
finished = true;
