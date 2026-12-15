'use strict';
/* L1 (#367): first sound planting date for new-plan/early drops (engine.firstSoundDate) and deduplicated date warnings
 * (engine.dateWarnings), without changing any existing planting's dates, seed, yield, revenue, or collisions.
 * usage: node first_planting_test.cjs <app-dir> <plan.json> [old-js-dir]
 */
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile, oldDir] = process.argv.slice(2);
const results = [], fail = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String(e && e.stack || e).split('\n').slice(0, 3).join(' | '); process.exit(1); });
process.on('exit', () => {
  if (!finished) { results.push(`FAIL (the test stopped before its end) ${stopped}`); fail.push('(the test stopped before its end)'); }
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
});
const check = (name, ok, detail) => {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`);
  if (!ok) fail.push(name);
};

global.window = global;
const req = f => require(path.resolve(appDir, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), FD = req('farmdates.js'), SL = req('seedlib.js'), F = req('forecast.js');
req('guide.js');
const D = E.s2d, S = E.d2s;

// ── 1. New plan started from frosts (May 10, Oct 10) in 2027 ──
const dates = FD.fromFrosts(Lib, '05-10', '10-10', 2027);
const blank = IO.blank(Lib, { farm: 'Blank Farm', year: 2027, dates });
blank.crops.push({ id: 'custom_herb', name: 'Lemon Verbena', family: 'Verbenaceae', method: 'TP', inRow: 12, rowSp: 18, gh: 4, dtm: 60, hw: 30, yield: 1, baseUnit: 'bunch', price: 4, fieldSeason: 'none' });
blank.gardens.push(
  { id: 'gf', name: 'Field', type: 'field', frost: true, frostOffset: 0, active: true },
  { id: 'gg', name: 'Heated GH', type: 'greenhouse', frost: false, frostOffset: 0, active: true },
  { id: 'go', name: 'Spring Tunnel', type: 'tunnel', frost: false, frostOffset: 0, open: '03-15', active: true },
  { id: 'gt', name: 'Cold Tunnel', type: 'tunnel', frost: true, frostOffset: 21, active: true },
  { id: 'gb', name: 'Micro Rack', type: 'micro', frost: false, frostOffset: 0, active: true }
);
blank.beds.push(
  { id: 'bf', gardenId: 'gf', bed: '1', w: 2.5, l: 40, active: true },
  { id: 'bg', gardenId: 'gg', bed: '1', w: 2.5, l: 40, active: true },
  { id: 'bo', gardenId: 'go', bed: '1', w: 2.5, l: 40, active: true },
  { id: 'bt', gardenId: 'gt', bed: '1', w: 2.5, l: 40, active: true },
  { id: 'bb', gardenId: 'gb', bed: '1', type: 'rack', trays: 20, active: true },
  { id: 'bc', gardenId: 'gf', bed: 'C1', type: 'CT', count: 10, shelter: { gardenId: 'gg', until: '05-15' }, active: true }
);
const eng = E.create(blank, Lib);
const carrot = eng.crop('carrot'), tomato = eng.crop('tomato'), kale = eng.crop('kale'), micro = eng.crops().find(c => c.micro), custom = eng.crop('custom_herb');
const bf = eng.bedOf('bf'), bg = eng.bedOf('bg'), bo = eng.bedOf('bo'), bt = eng.bedOf('bt'), bb = eng.bedOf('bb'), bc = eng.bedOf('bc');

const cJan = eng.firstSoundDate(carrot, bf, D('2027-01-01'));
const rApr = eng.evaluate({ id: 'c1', cropId: 'carrot', bedId: 'bf', date: S(cJan) });
check('carrots dropped on Jan 1 in a May-10 frost field land on Apr 24 with pick date moved to Jul 3 – Aug 1',
  S(cJan) === '2027-04-24' && S(rApr.first) === '2027-07-03' && S(rApr.last) === '2027-08-01',
  { date: S(cJan), first: rApr && S(rApr.first), last: rApr && S(rApr.last) });
check('tomatoes dropped on Jan 1 or Apr 26 in that field land on May 10',
  S(eng.firstSoundDate(tomato, bf, D('2027-01-01'))) === '2027-05-10' && S(eng.firstSoundDate(tomato, bf, D('2027-04-26'))) === '2027-05-10',
  { jan: S(eng.firstSoundDate(tomato, bf, D('2027-01-01'))), apr: S(eng.firstSoundDate(tomato, bf, D('2027-04-26'))) });
check('a crop with fieldSeason none dropped on Jan 1 in a field still advances to the outdoor field start',
  S(eng.firstSoundDate(custom, bf, D('2027-01-01'))) === '2027-04-24', S(eng.firstSoundDate(custom, bf, D('2027-01-01'))));
check('in-season and late field dates stay as dropped',
  S(eng.firstSoundDate(carrot, bf, D('2027-06-01'))) === '2027-06-01' && S(eng.firstSoundDate(kale, bf, D('2027-11-15'))) === '2027-11-15');
check('a heated greenhouse with no open window stays on Jan 1, while a garden opening Mar 15 advances to Mar 15',
  S(eng.firstSoundDate(carrot, bg, D('2027-01-01'))) === '2027-01-01' && S(eng.firstSoundDate(carrot, bo, D('2027-01-01'))) === '2027-03-15');
check('an unheated frost tunnel shifts last-frost date by frostOffset for frost-tender tomatoes on Jan 1',
  S(eng.firstSoundDate(tomato, bt, D('2027-01-01'))) === '2027-04-19', S(eng.firstSoundDate(tomato, bt, D('2027-01-01'))));
check('microgreens on a bench, sheltered outdoor containers, and established plantings keep their date, while missing inputs return null',
  S(eng.firstSoundDate(micro, bb, D('2027-01-01'))) === '2027-01-01'
  && S(eng.firstSoundDate(tomato, bc, D('2027-01-01'))) === '2027-01-01'
  && S(eng.firstSoundDate(carrot, bf, D('2027-01-01'), { established: true })) === '2027-01-01'
  && eng.firstSoundDate(null, bf, D('2027-01-01')) === null
  && eng.firstSoundDate(carrot, null, D('2027-01-01')) === null
  && eng.firstSoundDate(carrot, bf, new Date('bad')) === null);

// ── 2. dateWarnings() rules and deduplication ──
const wCJan = eng.dateWarnings({ id: 'w1', cropId: 'carrot', bedId: 'bf', date: '2027-01-01' });
const wCApr = eng.dateWarnings({ id: 'w2', cropId: 'carrot', bedId: 'bf', date: '2027-04-24' });
const wTApr = eng.dateWarnings({ id: 'w3', cropId: 'tomato', bedId: 'bf', date: '2027-04-26' });
const wCustom = eng.dateWarnings({ id: 'w4', cropId: 'custom_herb', bedId: 'bf', date: '2027-01-01' });
const wLate = eng.dateWarnings({ id: 'w5', cropId: 'kale', bedId: 'bf', date: '2027-11-15' });
const wClosed = eng.dateWarnings({ id: 'w6', cropId: 'carrot', bedId: 'bo', date: '2027-01-01' });
check('Jan 1 carrot gives field start warning; Apr 24 carrot has zero date warnings',
  wCJan.length === 1 && wCJan[0].k === 'field' && wCJan[0].t.includes('2027-04-24') && wCApr.length === 0,
  { wCJan, wCApr });
check('Apr 26 tomato on May 10 warm/frost farm gives both warm field start and last-frost warnings',
  wTApr.some(w => w.k === 'field' && w.t.includes('2027-05-10')) && wTApr.some(w => w.k === 'frost' && w.t.includes('2027-05-10')), wTApr);
// Frost-only farm where firstWarmField is earlier than last spring frost: deduplicates redundant field warning
const eFrostOnly = E.create({ ...blank, settings: { ...blank.settings, firstWarmField: '04-20' } }, Lib);
const wFrostOnly = eFrostOnly.dateWarnings({ id: 'w7', cropId: 'tomato', bedId: 'bf', date: '2027-04-26' });
check('a tomato whose earliness is frost-only emits the frost warning without repeating a frost-only field warning',
  wFrostOnly.length === 1 && wFrostOnly[0].k === 'frost' && wFrostOnly[0].t.includes('2027-05-10'), wFrostOnly);
check('custom crop before outdoor window, kale past outdoor end, and closed garden planting each emit the expected warning kind',
  wCustom.some(w => w.k === 'field' && w.t.includes('2027-04-24'))
  && wLate.some(w => w.k === 'field' && w.t.includes('2027-09-11'))
  && wClosed.some(w => w.k === 'closed' && w.t.includes('2027-03-15')),
  { wCustom, wLate, wClosed });

// ── 3. Existing plan comparison against previous build (when given planFile and oldDir) ──
if (planFile && fs.existsSync(planFile) && oldDir && fs.existsSync(path.join(oldDir, 'engine.js'))) {
  const E0 = require(path.resolve(oldDir, 'engine.js'));
  const SL0 = require(path.resolve(oldDir, 'seedlib.js'));
  const F0 = require(path.resolve(oldDir, 'forecast.js'));
  const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
  const core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
  const year = +core.settings.year;
  const cur = E.create(core, Lib), prev = E0.create(core, Lib);
  const dayStr = d => d && E.validDate(d) ? S(d) : '';
  let datesMoved = 0, conflictsDiff = 0;
  const pairsOf = (e) => {
    const set = new Set();
    for (const p of e.plan.plantings) {
      const r = e.calc(p);
      if (!r) continue;
      for (const o of e.conflicts(p, r)) if (!o.rest && o.p) set.add([p.id, o.p.id].sort().join('|'));
    }
    return set;
  };
  for (const p of core.plantings) {
    const a = cur.calc(p), b = prev.calc(p);
    if (!a || !b || dayStr(a.field) !== dayStr(b.field) || dayStr(a.first) !== dayStr(b.first) || dayStr(a.last) !== dayStr(b.last) || dayStr(a.sow) !== dayStr(b.sow)) datesMoved++;
  }
  const curReq = SL.required(cur), prevReq = SL0.required(prev);
  const seedDiff = JSON.stringify(curReq.rows.map(r => [r.key, r.unit, Math.round((r.toSow || 0) * 1000)])) !== JSON.stringify(prevReq.rows.map(r => [r.key, r.unit, Math.round((r.toSow || 0) * 1000)]));
  const curF = F.build(cur, { year }), prevF = F0.build(prev, { year });
  const sumUnits = m => m.rows.reduce((n, r) => n + (r.total || 0), 0);
  const sumWorth = m => m.rows.reduce((n, r) => n + (r.worth || 0), 0);
  const yieldDiff = Math.abs(sumUnits(curF) - sumUnits(prevF)) > 1e-6;
  const worthDiff = Math.abs(sumWorth(curF) - sumWorth(prevF)) > 1e-6;
  const curPairs = pairsOf(cur), prevPairs = pairsOf(prev);
  if (curPairs.size !== prevPairs.size || [...curPairs].some(x => !prevPairs.has(x))) conflictsDiff = 1;
  check('nothing changes on the existing plan: 0 dates moved, 0 seed drawn diff, 0 yield diff, 0 revenue diff, 0 double bookings diff',
    datesMoved === 0 && !seedDiff && !yieldDiff && !worthDiff && conflictsDiff === 0,
    { datesMoved, seedDiff, yieldDiff, worthDiff, conflictsDiff, plantings: core.plantings.length });
}
finished = true;
