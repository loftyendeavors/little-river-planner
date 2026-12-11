'use strict';
// Features (#342), without a browser: which parts of the planner read on for a farm (js/features.js), what a new plan starts
// with (js/planio.js blank), and that two devices on one farm agree on a switch once their plans are joined (js/merge.js).
// usage: node features_test.cjs <app-dir> <plan.json: a backup's>
const path = require('path'), fs = require('fs');
const [APP, PLAN] = process.argv.slice(2);
const results = [], fail = [];
let finished = false;
process.on('exit', () => { if (!finished) { results.push('FAIL (the test stopped before its end)'); fail.push('(the test stopped before its end)'); } console.log(results.join('\n')); console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail })); });
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`); if (!ok) fail.push(name); };
global.window = global;
const IO = require(path.join(APP, 'js/planio.js')), L = require(path.join(APP, 'js/library.js')), Lib = global.LRFLibrary || L;
require(path.join(APP, 'js/features.js'));
const Feat = global.LRFFeatures, M = require(path.join(APP, 'js/merge.js'));
const farm = IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core;
const ALL = ['water', 'climate', 'towers', 'crates'];
const reads = (plan, friend) => ALL.map(key => Feat.on(plan, key, friend));

// a plan made before this build holds no switch of its own: every part reads on, so nothing looks different
check('a plan that holds no switch reads every part on', reads(farm, false).every(Boolean), reads(farm, false));
check('the older keys kept under settings.features say nothing of these parts', reads({ settings: { features: { irrigation: false, fert: false } } }, false).every(Boolean));
const off = { ...farm, settings: Feat.set(farm.settings, 'water', false) };
check('a part switched off reads off, and only that part', reads(off, false).join() === 'false,true,true,true', reads(off, false));
check('switching writes only that key: every other setting, and the older keys, as they were',
  Object.keys(farm.settings).every(k => k === 'features' || JSON.stringify(off.settings[k]) === JSON.stringify(farm.settings[k]))
  && Object.entries(farm.settings.features || {}).every(([k, v]) => off.settings.features[k] === v));
const back = { ...off, settings: Feat.set(off.settings, 'water', true) };
check('switched on again, it reads on', Feat.on(back, 'water', false));
check('switching touches no record of the part: the water and feed book is the very one', off.lrfNext === farm.lrfNext && back.lrfNext === farm.lrfNext);

// a new plan
const blank = IO.blank(Lib, { farm: 'A made-up farm', year: 2031, dates: {} });
check('a new plan starts with every part off', reads(blank, false).every(x => x === false), blank.settings.features);
check('a new plan writes the four keys the rules know, and no others of its own', ALL.every(k => blank.settings.features[k] === Feat.blank()[k]) && Object.keys(Feat.blank()).sort().join() === [...ALL].sort().join());

// a friend's farm in the sync service: the owner's parts are off whatever the plan says, and are not offered
const keen = { settings: { features: { water: true, climate: true, towers: true, crates: true } } };
check('signed in to a friend\'s farm, Water and feed and Climate read off even where the plan says on', reads(keen, true).join() === 'false,false,true,true', reads(keen, true));
check('a friend\'s farm is offered neither row', Feat.rows(true).length === 0 && Feat.rows(false).map(f => f.key).join() === 'water,climate');
check('an address ending /f/<name> is a friend\'s farm; the service\'s own address, none, or a bad one is not',
  Feat.friends('https://sync.example.test/f/meadow') && Feat.friends('https://sync.example.test/base/f/meadow/') && !Feat.friends('https://sync.example.test') && !Feat.friends('') && !Feat.friends('not an address') && !Feat.friends('https://sync.example.test/farm'));

// two devices on one farm agree once their plans are joined
const mine = { ...farm, settings: Feat.set(farm.settings, 'water', false) };
const theirs = { ...farm, settings: Feat.set(farm.settings, 'climate', false) };
const joined = M.merge(farm, mine, theirs);
check('one device switches Water and feed off, the other Climate: the joined plan has both off and the rest on', joined.ok && reads(joined.plan, false).join() === 'false,false,true,true', joined.ok ? reads(joined.plan, false) : joined);
const other = { ...farm, settings: { ...farm.settings, farm: 'A renamed farm' } };
const both = M.merge(farm, mine, other);
check('a switch on one device and another setting on the other both stand', both.ok && !Feat.on(both.plan, 'water', false) && both.plan.settings.farm === 'A renamed farm');
finished = true;
