'use strict';
/* The varieties a grower names for a crop (js/whichkinds.js): what a list says, which names are new, and that the engine then counts the days
 * the page showed, in every kind of bed the crop is planted in.
 * usage: node whichkinds_test.cjs <app-dir> <plan.json (backup or shipped)> */
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), Common = req('commoncrops.js'), K = req('whichkinds.js');
const results = [], fail = [];
const is = (name, got, want) => {
  results.push(name);
  if (JSON.stringify(got) !== JSON.stringify(want)) fail.push(`${name}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 700));
};
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, make = plan => E.create(plan, Lib);
/** The plan with the steps in it, as js/app.js puts them there. */
const kept = (plan, steps) => ({ ...plan, varieties: [...plan.varieties, ...steps.filter(o => o.kind === 'variety').map(o => o.after)], assumptions: (steps.find(o => o.kind === 'assume') || { after: plan.assumptions }).after });
const pairs = text => K.read(text).map(x => [x.name, x.days]);

is('one name to a line, or commas, semicolons and tabs between them', pairs('Attracta\r\nSunpeach, Sunorange; Sun Gold\tFavorita\n\n'), ['Attracta', 'Sunpeach', 'Sunorange', 'Sun Gold', 'Favorita'].map(n => [n, null]));
is('days are read where the list says they are days', pairs('Attracta 58 days\nSunpeach, 60 days\nNapoli (55 days)\nBolero: 75d'), [['Attracta', 58], ['Sunpeach', 60], ['Napoli', 55], ['Bolero', 75]]);
is('days of a range are its first, as a supplier’s are counted', pairs('Attracta 55-60 days\nSunpeach (55–60 days)\nNapoli, 55 to 60 days'), [['Attracta', 55], ['Sunpeach', 55], ['Napoli', 55]]);
is('days in a column of their own belong to the name before them, and a column of bare numbers makes no variety', pairs('Attracta\t58 days\nSunpeach\t4431\t60 days\nNapoli\t12\n70 days'), [['Attracta', 58], ['Sunpeach', 60], ['Napoli', null]]);
is('a number in a name stays in the name', pairs('Bolero 2\n1015 Texas\nMokum 36'), [['Bolero 2', null], ['1015 Texas', null], ['Mokum 36', null]]);
is('a list’s own marks and numbers are no part of a name', pairs('- Attracta\n2. Sunpeach\n• Sunorange\n---'), [['Attracta', null], ['Sunpeach', null], ['Sunorange', null]]);
is('days that can’t be are not taken', pairs('Attracta 0 days\nSunpeach 9999 days').map(x => x[1]), [null, null]);

const saved = [{ name: 'Attracta F1' }], got = K.gather([{ name: 'Sunpeach', days: null }], K.read('attracta, Sunpeach Organic, Sunorange, Sunorange'), saved);
is('a name saved already, or on the list already, is not added again however it is written', [got.list.map(x => x.name), got.here, got.twice], [['Sunpeach', 'Sunorange'], ['Attracta F1'], ['Sunpeach Organic', 'Sunorange']]);

// every crop planted in soil or towers: a variety given other days is counted by them, one given none by the crop's
const eng = make(core), ENV = eng.ENVS, planted = new Map();
for (const p of core.plantings) {
  const b = eng.bedOf(p.bedId), c = eng.crop(p.cropId), env = b && eng.envOf(b);
  if (c && !c.micro && ENV.includes(env)) planted.set(`${c.id}|${env}`, [c, env]);
}
let n = 0;
const wrong = [], moved = [];
for (const [c, env] of planted.values()) {
  const at = K.bedDays(eng, c, [{ env, n: 1 }]);
  if (!at.days) continue;
  const list = [{ name: 'Test Early', days: at.days + 9 }, { name: 'Test Same', days: null }, { name: 'Test Said', days: at.days }], steps = K.steps(eng, list, c, at, () => `v_test_${n++}`);
  const after = make(kept(core, steps)), counted = steps.filter(o => o.kind === 'variety').map(o => after.timingFor(c.id, o.after.id, env).bed);
  for (const v of core.varieties) if (after.timingFor(v.cropId, v.id, env).bed !== eng.timingFor(v.cropId, v.id, env).bed) moved.push([v.id, env]);
  if (JSON.stringify(counted) !== JSON.stringify([at.days + 9, at.days, at.days])) wrong.push([c.id, env, at.days, counted]);
}
is('the days shown are the days the engine counts, for every crop in every kind of bed', wrong, []);
is('no other variety is counted by other days for it', moved, []);
is('and that was tried in a tower, a house and a field', ['tower', 'heated', 'field'].map(env => [...planted.values()].some(x => x[1] === env)), [true, true, true]);

is('the days are of the place it is mostly planted in', K.bedDays(eng, eng.crop('lettuce_head'), [{ env: 'field', n: 1 }, { env: 'heated', n: 0 }, { env: 'tower', n: 20 }]).env, 'tower');
const crop = eng.crop('tomato_cherry'), at = K.bedDays(eng, crop), same = K.steps(eng, [{ name: 'Same', days: at.days }, { name: 'Other', days: at.days + 1 }], crop, at, () => 'v').map(o => o.after);
is('only days that differ from the crop’s are kept, so the others follow the crop', same.map(v => 'dtm' in v), [false, true]);
const bare = Common.list.map(x => Common.record(x.id)).find(c => !(c.dtm > 0));
is('a crop nobody has given days shows none, where the engine would count 30', bare ? K.bedDays(make({ ...core, crops: [...core.crops, bare] }), bare).days : 'no such crop', null);

console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
process.exitCode = fail.length ? 1 : 0;
