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
check('a friend\'s farm is offered Greenhouses, Towers, Crates and pots, Nursery and Restaurants, and neither of the owner\'s parts nor Pests, whose pages stand among theirs', Feat.rows(true, farm).map(f => f.key).join() === 'greenhouses,towers,crates,nursery,restaurants' && Feat.rows(false, farm).map(f => f.key).join() === 'greenhouses,water,towers,crates,nursery,restaurants,pests');
const set = (plan, key, on, day) => ({ ...plan, settings: Feat.set(plan.settings, key, on, day) }), noClimate = set(farm, 'climate', false), noHouses = set(farm, 'greenhouses', false, '2027-07-08');
check('the climate pages go with Greenhouses, and a farm that has them off keeps a switch to bring them back', !Feat.on(noHouses, 'climate') && Feat.on(set(noHouses, 'greenhouses', true), 'climate')
  && Feat.rows(false, noClimate).map(f => f.key).join() === 'greenhouses,climate,water,towers,crates,nursery,restaurants,pests' && !Feat.rows(false, set(noClimate, 'greenhouses', false)).some(f => f.key === 'climate'));
check('an address ending /f/<name> is a friend\'s farm; the service\'s own address, none, or a bad one is not',
  Feat.friends('https://sync.example.test/f/meadow') && Feat.friends('https://sync.example.test/base/f/meadow/') && !Feat.friends('https://sync.example.test') && !Feat.friends('') && !Feat.friends('not an address') && !Feat.friends('https://sync.example.test/farm'));

check('with Nursery left out a line speaks of trays, and with it on the line is the very one', Feat.trayWords('12 days in the nursery, then nursery days', false) === '12 days in trays, then tray days' && Feat.trayWords('In the nursery', true) === 'In the nursery' && Feat.trayWords(null, false) === null);

// two devices on one farm agree once their plans are joined
const mine = { ...farm, settings: Feat.set(farm.settings, 'water', false) };
const theirs = { ...farm, settings: Feat.set(farm.settings, 'climate', false) };
const joined = M.merge(farm, mine, theirs);
check('one device switches Water and feed off, the other Climate: the joined plan has both off and the rest on', joined.ok && reads(joined.plan, false).join() === 'false,false,true,true', joined.ok ? reads(joined.plan, false) : joined);
const other = { ...farm, settings: { ...farm.settings, farm: 'A renamed farm' } };
const both = M.merge(farm, mine, other);
check('a switch on one device and another setting on the other both stand', both.ok && !Feat.on(both.plan, 'water', false) && both.plan.settings.farm === 'A renamed farm');

// what a screen may draw with Towers or Crates and containers off (#355), by the engine's own tests; nothing left out of the plan
const E = require(path.join(APP, 'js/engine.js'));
const eng = E.create(farm, Lib), hid = b => eng.isTower(b) || eng.isCt(b);
const kinds = view => ({ beds: farm.beds.filter(b => !view.bed(b)).length, plantings: farm.plantings.filter(p => !view.planting(p)).length, gardens: farm.gardens.filter(g => !view.garden(g)).map(g => g.id).sort().join() });
const onAll = Feat.view(eng, false);
check('with both on, a screen draws every space, garden and planting', onAll.all && kinds(onAll).beds === 0 && kinds(onAll).plantings === 0 && kinds(onAll).gardens === '');
const bothOff = { ...farm, settings: Feat.set(Feat.set(farm.settings, 'towers', false), 'crates', false) }, engOff = E.create(bothOff, Lib), offView = Feat.view(engOff, false);
const towerBeds = farm.beds.filter(b => eng.isTower(b)), crateBeds = farm.beds.filter(b => eng.isCt(b)), hidIds = new Set(farm.beds.filter(hid).map(b => b.id));
const allHid = farm.gardens.filter(g => { const bs = farm.beds.filter(b => b.gardenId === g.id); return bs.length && bs.every(hid); }).map(g => g.id).sort().join();
check('with both off, every tower and crate space is hidden, and their plantings and gardens with them; nothing else', towerBeds.length > 0 && crateBeds.length > 0
  && kinds(offView).beds === hidIds.size && kinds(offView).plantings === farm.plantings.filter(p => hidIds.has(p.bedId)).length && kinds(offView).gardens === allHid, { off: kinds(offView), allHid });
const towersOnly = Feat.view(E.create({ ...farm, settings: Feat.set(farm.settings, 'towers', false) }, Lib), false);
check('with Towers alone off, the crates still show', towerBeds.every(b => !towersOnly.bed(b)) && crateBeds.every(b => towersOnly.bed(b)) && towersOnly.crates && !towersOnly.towers);
const engNoHouses = E.create(noHouses, Lib), housesOff = Feat.view(engNoHouses, false), covered = farm.beds.filter(b => Feat.partOf(eng, b) === 'greenhouses');
check('with Greenhouses alone off, every bed under cover is hidden, the towers, crates and live trays still show, and no crop figure names a house', covered.length > 0 && covered.every(b => !housesOff.bed(b))
  && farm.beds.filter(b => !covered.includes(b)).every(b => housesOff.bed(b)) && housesOff.env('field') && housesOff.env('tower') && !housesOff.env('heated') && !housesOff.env('tunnel'));
check('a garden of a kind that is off is hidden before it has a bed, and a field is not', !housesOff.garden({ id: 'new', type: 'tunnel' }) && housesOff.garden({ id: 'new', type: 'field' }) && offView.garden({ id: 'new', type: 'tunnel' }));
check('what names a garden shows with it: a house left out hides its zones and waterings; one that names no garden, or a garden since gone, shows', farm.gardens.every(g => housesOff.inGarden(g.id) === housesOff.garden(g))
  && farm.gardens.some(g => !housesOff.inGarden(g.id)) && housesOff.inGarden('') && housesOff.inGarden('gone') && onAll.inGarden('g-house-a'));
const housed = farm.plantings.find(p => covered.some(b => b.id === p.bedId)), outside = farm.plantings.find(p => p.bedId && !covered.some(b => b.id === p.bedId));
check('what was picked in a house counts to the day it was left out, and no pick outside is touched', Feat.counts(engNoHouses, housed, '2027-07-07') && !Feat.counts(engNoHouses, housed, '2027-07-08') && Feat.counts(engNoHouses, outside, '2027-07-08') && Feat.counts(eng, housed, '2027-07-08'));
check('a planting waiting for a space shows whatever is switched off', offView.planting({ id: 'x', cropId: 'lettuce_head' }));
const seenPlan = Feat.seenPlan(bothOff, offView);
check('the plan as drawn leaves out their spaces and plantings, and the plan itself is the very one', seenPlan !== bothOff && seenPlan.beds.length === farm.beds.length - hidIds.size
  && seenPlan.plantings.every(p => !hidIds.has(p.bedId)) && bothOff.beds === farm.beds && bothOff.plantings === farm.plantings && bothOff.gardens === farm.gardens);
check('with every part on, the plan as drawn is the plan itself', Feat.seenPlan(farm, onAll) === farm);

// #647: friends() skips URL construction (and exception throwing) for empty and non-/f/ addresses
{
  const OrigURL = global.URL;
  let urlCalls = 0;
  global.URL = function (...args) {
    urlCalls++;
    return new OrigURL(...args);
  };
  let okFast = false;
  let okEdge = false;
  try {
    const fastNone = !Feat.friends('') && !Feat.friends(null) && !Feat.friends(undefined)
      && !Feat.friends('https://sync.example.test') && !Feat.friends('not an address')
      && !Feat.friends('https://sync.example.test/farm') && !Feat.friends('https://sync.example.test/F/meadow');
    okFast = fastNone && urlCalls === 0;
    okEdge = Feat.friends('https://sync.example.test/f/meadow')
      && Feat.friends('https://sync.example.test/base/f/meadow/')
      && !Feat.friends('https://sync.example.test/f/a/b')
      && Feat.friends(new OrigURL('https://sync.example.test/f/bob'));
  } finally {
    global.URL = OrigURL;
  }
  check('#647: friends() returns false without constructing URL for empty and non-/f/ strings while keeping /f/ matching exact',
    okFast && okEdge,
    { okFast, okEdge, urlCalls });
}
finished = true;
