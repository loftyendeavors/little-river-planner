/* Writes data.js. The weekly amounts to pick are the made-up farm's own, read through the planner's engine; what the Forecast said at each
 * distance, what was picked and what was sold are invented from them, by the rules below, with a fixed seed.
 * usage: node make-data.cjs <app folder made by tests/setup.sh>   */
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path'), app = path.resolve(process.argv[2]), js = n => require(path.join(app, 'js', n));
const E = js('engine.js'), L = js('library.js'), IO = js('planio.js'), F = js('forecast.js');
const raw = JSON.parse(fs.readFileSync(path.join(app, 'data/plan.json'))), eng = E.create(raw.format ? IO.unpack(raw) : IO.split(raw).core, L), model = F.kept(eng, { year: 2027, use: 'commercial' });
const first = model.index(E.s2d('2027-01-04')), WEEKS = 51;
let seed = 7; const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647) * 2 - 1;
const late = (l, d) => l.map((_, i) => { const at = i - d / 7, a = Math.floor(at), f = at - a; return (l[a] || 0) * (1 - f) + (l[a + 1] || 0) * f; });
const week = s => Math.round((E.s2d(s) - E.s2d('2027-01-04')) / 6048e5), over = (a, z, f) => (v, i) => i >= week(a) && i <= week(z) ? v * f(i - week(a), week(z) - week(a)) : v;
/* came: what the season did to the plan. knew: how much of that the Forecast had taken in, this week and one to seven weeks before */
const CROPS = [
  { key: 'cucumber', name: 'Cucumbers', one: 'cucumbers', unit: 'lb', photo: 'v_deltastar', near: 0.05, sold: 0.95, knew: [1, .95, .86, .42, .18, .08, 0, 0], came: l => late(l, 3).map(over('2027-07-26', '2027-08-16', i => 0.74 - i * .11)).map(over('2027-10-04', '2027-11-08', i => .8 - i * .08)) },
  { key: 'basil', name: 'Basil', one: 'basil', unit: 'lb', photo: 'v_prospera_renee', near: 0.05, sold: 0.92, knew: [1, .96, .9, .84, .4, .2, .05, 0], came: l => l.map(over('2027-08-09', '2027-10-18', i => i < 3 ? .9 - i * .2 : .42 + Math.max(0, i - 6) * .1)) },
  { key: 'tomato_cherry', name: 'Cherry tomatoes', one: 'cherry tomatoes', unit: 'lb', photo: 'v_sunpeach', near: 0.05, sold: 0.97, knew: [1, .97, .9, .86, .5, .22, .1, 0], came: l => late(l, 15).map(over('2027-08-02', '2027-08-30', i => 1.18)).map(over('2027-09-13', '2027-10-18', i => .78 - i * .06)) },
  { key: 'beet', name: 'Beets', one: 'beets', unit: 'bunches', photo: 'beets', near: 0.05, sold: 0.96, knew: [.1, .06, .04, 0, 0, 0, 0, 0], came: l => l.map(v => v * .69) },
  { key: 'dahlia', name: 'Dahlias', one: 'dahlias', unit: 'stems', photo: 'dahlias', tone: 'flower', near: 0.04, sold: 0.8, knew: [.1, .08, .05, 0, 0, 0, 0, 0], came: l => l.map((v, i) => v * 1.26) },
  { key: 'pepper', name: 'Peppers', one: 'peppers', unit: 'lb', photo: 'v_cornito_rosso', near: 0.05, sold: 0.95, knew: [1, .9, .8, .7, .6, .5, .5, .4], came: l => late(l, 3).map(over('2027-09-20', '2027-10-11', () => .93)) },
  { key: 'lettuce_head', name: 'Lettuce', one: 'lettuce', unit: 'heads', photo: 'little_gem_lettuce', near: 0.1, sold: 0.93, knew: [1, .9, .8, .7, .6, .5, .4, .4], came: l => l.map(over('2027-07-12', '2027-08-02', () => .9)) },
  { key: 'chard', name: 'Swiss chard', one: 'Swiss chard', unit: 'bunches', photo: 'swiss_chard', near: 0.04, sold: 0.9, knew: [1, .9, .8, .7, .6, .5, .5, .5], came: l => l.map(over('2027-08-23', '2027-09-13', () => .95)) },
];
const LAST = week('2027-11-22');   // the page stands on November 29: the weeks after it are still to come
const out = CROPS.map(c => {
  const row = model.rows.find(r => r.cropId === c.key), plan = Array.from({ length: WEEKS }, (_, w) => w > LAST ? 0 : F.sum(row.picked, first + w * 7, first + w * 7 + 6));
  const came = c.came(plan), picked = came.map((v, i) => v < .5 || i > LAST ? 0 : Math.max(0, v * (1 + rnd() * c.near)));
  const said = c.knew.map(k => plan.map((v, i) => v * (1 - k) + came[i] * k));
  const sold = picked.map(v => v * Math.min(1, c.sold + rnd() * .05));
  const a = Math.max(0, Math.min(...[plan, picked].map(l => l.findIndex(v => v >= 1)))), z = Math.max(...[plan, picked].map(l => l.findLastIndex(v => v >= 1))), cut = l => l.slice(a, z + 1).map(Math.round);
  return { id: c.photo, name: c.name, one: c.one, unit: c.unit, tone: c.tone, from: E.d2s(E.addDays(E.s2d('2027-01-04'), a * 7)), said: said.slice(1).map(cut), picked: cut(picked), sold: cut(sold).map((v, i) => Math.min(v, cut(picked)[i])) };
});
fs.writeFileSync(path.join(__dirname, 'data.js'), `/* Written by make-data.cjs. What there was to pick is the made-up farm's plan; what was said, picked and sold is invented from it.\n * said[k] is what the Forecast said k + 1 weeks before each week. */\nconst CROPS=${JSON.stringify(out)};\n`);
for (const c of out) {
  const at = c.said.map(l => { const n = l.map((v, i) => [v, c.picked[i]]).filter(([v]) => v >= 2); return n.filter(([v, p]) => p >= .85 * v).length + '/' + n.length; }), s = l => l.reduce((a, b) => a + b, 0);
  console.log(c.name, at.join(' '), 'off', c.said.map(l => Math.round(100 * (s(c.picked) / s(l) - 1))).join(' '), c.from, c.picked.length);
}
