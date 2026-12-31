'use strict';
/* A crop put into the grower's list (js/cropadd.js): what is offered for a name, and that a common crop comes with its published figures.
 * usage: node cropadd_test.cjs <app-dir> <plan.json (backup or shipped)> */
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), Common = req('commoncrops.js'), SL = req('seedlib.js'), Add = req('cropadd.js');
const results = [], fail = [];
const is = (name, got, want) => {
  results.push(name);
  if (JSON.stringify(got) !== JSON.stringify(want)) fail.push(`${name}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 700));
};
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const own = { ...core, crops: [...core.crops.filter(c => c.name !== 'Shallot'), { ...SL.newCrop({ name: 'Shallot', method: 'TP' }, 'c_mine') }] };
const eng = E.create(own, Lib), none = new Set(), ids = text => Add.offers(eng, none, text).map(x => x.id);
/** The plan with the steps in it, as js/app.js puts them there. */
const kept = (plan, steps) => steps.reduce((p, o) => (o.kind === 'settings' ? { ...p, settings: o.after } : { ...p, crops: [...p.crops.filter(c => c.id !== o.after.id), o.after] }), plan);
const engineOf = plan => E.create(plan, Lib);

is('a common crop is offered with its days', Add.offers(eng, none, 'okra'), [{ id: 'okra', name: 'Okra', common: true, days: Common.record('okra').dtm }]);
is('one that nobody publishes days for says so', Add.offers(eng, none, 'tarragon')[0].days, null);
is('a crop the farm has by hand is not offered again, in the singular or the plural', [ids('shallot'), Add.taken(eng, 'Shallot').id, Add.taken(eng, 'Shallots').id], [['c_mine'], 'c_mine', 'c_mine']);
is('the crop whose whole name is typed comes first', ids('chive')[0], 'chives');
is('a name nobody knows is free', Add.taken(eng, 'Test Crop'), null);
is('a common crop’s name is not free, so no second one is made beside it', Add.taken(eng, 'okra').id, 'okra');
is('nor one it has under a name with a bracket, or with an accent left off', ['Onions', 'Strawberries', 'Raspberries', 'tulips', 'mache'].map(t => (Add.taken(eng, t) || {}).id), ['onion', 'strawberry', 'raspberry', 'tulip', Common.list.find(x => x.name === 'Mâche').id]);
is('but another kind in brackets is another crop', [Add.same('Tomato (Paste)', 'Tomato (Bush)'), Add.taken(eng, 'Tomato (Paste)')], [false, null]);
const also = (...names) => E.create({ ...own, crops: [...own.crops, ...names.map((name, i) => SL.newCrop({ name, method: 'TP' }, `c_also${i}`))] }, Lib);
is('one kind the farm has does not stand in for the plain crop', (Add.taken(also('Melon (Galia)'), 'Melons') || {}).id, 'melons');
is('a name that could be either of two kinds is neither', Add.taken(also('Bean (Red)', 'Bean (White)'), 'Bean'), null);
is('a crop the page writes as a common one is not offered again', (e => [Add.offers(e, none, 'grape tomatoes', n => (n === 'Tomatoes (Grape)' ? 'Grape tomatoes' : n)).map(x => x.id), Common.list.some(x => x.name === 'Grape tomatoes')])(also('Tomatoes (Grape)')), [['c_also0'], true]);
is('a name the page writes another way is known by it', (Add.taken(eng, 'Bulb onions', n => (n === 'Onion (bulb)' ? 'Bulb onions' : n)) || {}).id, 'onion');

// every common crop, added: its record is the published one, the engine counts its days, and nothing else in the plan moves
const wrong = [], refused = [];
for (const x of Common.list.filter(c => !eng.crop(c.id))) {
  const record = Common.record(x.id), asks = !(record.dtm > 0);
  if (asks) {
    try {
      Add.steps(own, { id: x.id, common: true });
    } catch (_) {
      refused.push(x.id);
    }
  }
  const after = kept(own, Add.steps(own, { id: x.id, common: true, days: 77 })), saved = after.crops.find(c => c.id === x.id);
  const bed = engineOf(after).timingFor(x.id, null, 'field').bed;
  if (bed !== (asks ? 77 : record.dtm) || JSON.stringify({ ...saved, dtm: 0 }) !== JSON.stringify({ ...record, dtm: 0 }) || !after.settings.cropTypeList.added.includes(x.id)) wrong.push([x.id, bed]);
}
is('every common crop comes with its own figures, and the engine counts its days', wrong, []);
is('one with no days is not added without them', refused.length, Common.list.filter(c => !eng.crop(c.id) && !(Common.record(c.id).dtm > 0)).length);
is('and some crops ask', refused.length > 0, true);
is('days that can’t be are not taken', [0, -3, 2.5, 9999, NaN].map(Add.daysOf), [null, null, null, null, null]);

const dates = plan => {
  const e = engineOf(plan);
  return plan.plantings.map(p => JSON.stringify(e.calc(p)));
};
const with3 = ['okra', 'tarragon', 'melons'].reduce((p, id) => kept(p, Add.steps(p, { id, common: true, days: 90 })), own);
is('no planting of the plan moves', JSON.stringify(dates(with3)) === JSON.stringify(dates(own)), true);
is('what was in the list before stays', (own.settings.cropTypeList?.added || []).every(id => with3.settings.cropTypeList.added.includes(id)), true);
const gone = { ...own, settings: { ...own.settings, cropTypeList: { v: 1, added: [], removed: ['okra'], deleted: ['okra'] } } };
is('a crop taken out once can be added again', !!engineOf(kept(gone, Add.steps(gone, { id: 'okra', common: true }))).crop('okra'), true);

console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
process.exitCode = fail.length ? 1 : 0;
