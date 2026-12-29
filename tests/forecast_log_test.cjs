'use strict';
// What the Forecast said, kept a week at a time (js/forecastlog.js): made once from the plan as it stood, never changed after, held to the plan's
// shape (plan_shape.cjs) and its notes (js/planshape.js), joined from two devices (js/merge.js) and carried with a whole plan. In figures a
// grower can work by hand: two beds of 35 ft of bush beans at 1.2 lb a foot, nine tenths sold, picked for three weeks from July 12, 2027: 75.6 lb,
// 25.2 a week.
// usage: node forecast_log_test.cjs <app-dir> <plan.json (backup or shipped)>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path'), { isDeepStrictEqual: same } = require('node:util');
const [appDir, planFile] = process.argv.slice(2), at = n => require(path.join(path.resolve(appDir), 'js', n));
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), F = at('forecast.js'), Log = at('forecastlog.js'), M = at('merge.js'), Shape = at('planshape.js');
const SH = require('./plan_shape.cjs');
const failed = [];
let of = 0, finished = false;
const check = (name, ok, detail) => {
  of++;
  if (!ok) failed.push(name);
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 900)));
};
process.on('exit', () => console.log(JSON.stringify({ passed: of - failed.length, of, finished, failed })));
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const soil = core.beds.find(b => E.create(JSON.parse(JSON.stringify(core)), Lib).isSoilBed(b));
const BEAN = { id: 'bean_bush', name: 'Bush beans', family: 'Other', method: 'DS', baseUnit: 'lb', price: 5, dtm: 55, hw: 21, mk: 0.9, yBasis: 'ft', yield: 1, inRow: 6, rowSp: 12, seedsFt: 2, gh: 0, tray: 72, spc: 1, n: 1, p: 1, k: 1, seed1000: 1, harvestMode: 'window', fieldSeason: 'warm', frostTender: false };
const garden = { id: 'g', name: 'Front Field', type: 'field', active: true, order: 0, dtmFactor: 1, frost: true };
const bean = (id, bedId, date, more) => ({ id, bedId, cropId: 'bean_bush', date, ...more });
const farm = (plantings, { yields = 1.2, year = 2027, crop } = {}) => E.create({ ...core, settings: { ...core.settings, year, turnover: 7, frostLast: '05-03', frostFirst: '11-01' },
  gardens: [garden], beds: [1, 2].map(n => ({ ...soil, id: 'b' + n, gardenId: 'g', bed: String(n), l: 35, active: true })), plantings, crops: [{ ...BEAN, ...crop }], varieties: [], customers: [], lrfNext: {},
  assumptions: { v: 1, crops: { bean_bush: { field: { yield: yields } } } } }, Lib);
const on = (day, time = '08:00') => new Date(`${day}T${time}:00`);
const beds = [bean('a1', 'b1', '2027-05-18'), bean('a2', 'b2', '2027-05-18')], eng = farm(beds), lower = farm(beds, { yields: 0.96 });
const thisWeek = (e, monday) => { const m = F.kept(e, { year: 2027, use: 'commercial' }), i = m.index(on(monday)); return m.rows.reduce((n, r) => n + F.sum(r.picked, i, i + 6), 0); };

// ── the season on the issue ──
let book = Log.keep(null, eng, on('2027-06-14'));
const june = book.forecasts['2027-06-14'], key = Object.keys(june.rows)[0];
check('on Monday, June 14 the Forecast says 25.2 lb of bush beans for the week of July 12, and for the two after it', same(Object.values(june.rows), [{ 4: 25.2, 5: 25.2, 6: 25.2 }]) && june.day === '2027-06-14' && key.startsWith('bean_bush|lb'), june);
book = Log.keep(book, eng, on('2027-07-05'));
book = Log.keep(book, lower, on('2027-07-12'));
check('the yield is lowered in the week of July 5: that week still says 25.2, and July 12 says 20.2, as the Forecast does', same(Log.said(book, key, '2027-07-12').map(x => [x.week, x.ahead, Math.round(x.amount * 10) / 10]), [['2027-06-14', 4, 25.2], ['2027-07-05', 1, 25.2], ['2027-07-12', 0, 20.2]])
  && Math.abs(thisWeek(lower, '2027-07-12') - 20.16) < 1e-9, Log.said(book, key, '2027-07-12'));
check('nothing changes a record once it is made: a lower yield, a planting that failed, a plan with nothing in it', [lower, farm([beds[0]]), farm([])].every(e => Log.keep(book, e, on('2027-07-18', '23:59')) === book) && same(book.forecasts['2027-06-14'], june));
check('Sunday night is the week before, and Monday the next', !Log.owed(book, on('2027-07-18', '23:59')) && Log.owed(book, on('2027-07-19', '00:00')));
check('a week the planner was not opened in has no record, and is not in what was said', same(Object.keys(book.forecasts), ['2027-06-14', '2027-07-05', '2027-07-12']) && !Log.read(book).some(r => r.week === '2027-06-21'));
check('a week a record reached with nothing in it reads 0, and one it did not reach is not there', same(Log.said(book, key, '2027-06-14').map(x => x.amount), [0]) && !Log.said(book, key, '2027-10-04').length);
const none = Log.keep(null, farm([]), on('2027-06-14'));
check('a farm with nothing to pick has a record that says so', same(none?.forecasts['2027-06-14'].rows, {}) && Log.read(none).length === 1);
check('what the book holds besides stays', (b => same(b.zones, { z: { id: 'z' } }) && Log.keep(b, eng, on('2027-06-20')) === b)(Log.keep({ zones: { z: { id: 'z' } } }, eng, on('2027-06-14'))));
const home = Log.keep(null, farm([beds[0], { ...beds[1], use: 'personal' }]), on('2027-06-14'));
check('what is grown for the farm’s own table is not in it', same(Object.values(home.forecasts['2027-06-14'].rows), [{ 4: 12.6, 5: 12.6, 6: 12.6 }]), home.forecasts);
const winter = farm([bean('w', 'b1', '2026-11-03')], { year: 2027, crop: { frostTender: false } }), turn = Log.keep(null, winter, on('2026-12-28')).forecasts['2026-12-28'];
const byYear = [2026, 2027].reduce((n, year) => { const m = F.build(winter, { year, use: 'commercial' }); return n + m.rows.reduce((k, r) => k + F.sum(r.picked, m.index(on('2026-12-28')), m.index(on('2027-01-03'))), 0); }, 0);
check('the week across New Year is the days of both years', byYear > 0 && Math.abs(Object.values(turn.rows)[0][0] - byYear) < 0.006, [turn, byYear]);

// ── with a whole plan, a step, an Undo ──
const here = book, old = Log.keep({ zones: { z: { id: 'z' } } }, eng, on('2027-06-14', '09:30'));
check('an earlier version opened again keeps the weeks since, and of a week in both the earlier record', (b => same(Object.keys(b.forecasts).sort(), ['2027-06-14', '2027-07-05', '2027-07-12']) && same(b.forecasts['2027-06-14'], june) && same(b.zones, { z: { id: 'z' } }))(Log.carry(here, old)), Log.carry(here, old));
check('a book that holds them all is left as it is, and no book stays none', Log.carry(old, here) === here && Log.carry(null, undefined) === undefined && Log.carry({ zones: {} }, null) === null);
check('a step taken back leaves the records', same(Log.carry(here, null), { forecasts: here.forecasts }));
check('without its records, a book that held nothing else is none', Log.without(here) === null && same(Log.without(old), { zones: { z: { id: 'z' } } }));
check('records alone are no water and feed records', !IO.hasWaterFeed(here) && IO.hasWaterFeed({ zones: { z: { id: 'z', gardenId: 'g' } } }));

// ── in the plan ──
const plan = { ...core, lrfNext: { ...(core.lrfNext || {}) } };
delete plan.lrfNext.waterFeed;
const withBook = b => ({ ...plan, lrfNext: { ...plan.lrfNext, ...(b ? { waterFeed: b } : {}) } }), asFile = b => ({ ...plan, lrfNextKeep: { v: 1, keep: b ? { waterFeed: b } : {} } });
const real = Log.keep(null, E.create(JSON.parse(JSON.stringify(core)), Lib), on(`${core.settings.year}-07-07`)), notes = b => Shape.notes(withBook(b)).filter(x => x.where.includes('.forecasts'));
check('a record of the whole farm fits the plan’s shape, with nothing to note', Object.keys(Object.values(real.forecasts)[0].rows).length > 5 && !notes(real).length
  && [withBook(real), asFile(real)].every(p => { const said = SH.check(p); return ![...said.unknown, ...said.wrong].some(x => JSON.stringify(x).includes('forecasts')); }), notes(real));
const bad = { forecasts: { '2027-06-15': { at: 'now', rows: { a: { 9: 1 }, b: { 0: -1 } } }, '2027-06-21': { at: june.at, day: '2027-06-21' } } };
check('a record that does not read is noted, holds nothing up, and is not read', ['2027-06-15', 'at', 'rows', 'a', 'b'].every(k => notes(bad).some(x => x.where.endsWith(k))) && notes({ forecasts: [] }).length === 1 && !Shape.check(withBook(bad)).some(x => x.level === 'hold' && x.where.includes('forecasts')) && !Log.read(bad).length, notes(bad));

// ── two devices ──
const join = (start, mine, theirs, form) => { const r = M.merge(form(start), form(mine), form(theirs)), p = r.ok ? r.plan : {}; return { ok: r.ok, why: r.why, book: (form === asFile ? p.lrfNextKeep?.keep : p.lrfNext)?.waterFeed || {}, said: (r.report?.items || []).map(x => x.kind) }; };
const bothWays = (start, one, two) => [withBook, asFile].flatMap(form => [join(start, one, two, form), join(start, two, one, form)]);
const early = Log.keep(null, eng, on('2027-07-05', '07:10')), late = Log.keep(null, lower, on('2027-07-05', '09:00'));
for (const [name, start] of [['a farm with no book', null], ['a farm with a book', { zones: {} }], ['a season under way', { forecasts: { '2027-06-14': june } }]]) {
  const got = bothWays(start, Log.carry(start, { ...start, ...early }), Log.carry(start, { ...start, ...late }));
  check(`two devices opened in one week, on ${name}: the earlier record whole, and nothing asked`, got.every(r => r.ok && same(r.book.forecasts['2027-07-05'], early.forecasts['2027-07-05']) && !r.said.length && (!start?.forecasts || same(r.book.forecasts['2027-06-14'], june))), got);
}
const start = { forecasts: { '2027-06-14': june } }, apart = bothWays(start, Log.keep(start, eng, on('2027-06-21')), Log.keep(start, eng, on('2027-07-05')));
check('weeks each device had alone are all there after', apart.every(r => r.ok && same(Object.keys(r.book.forecasts).sort(), ['2027-06-14', '2027-06-21', '2027-07-05']) && !r.said.length), apart);
const emptied = bothWays(start, { zones: {} }, Log.keep(start, eng, on('2027-06-21')));
check('a device that lost its records does not take them out of the other', emptied.every(r => r.ok && Object.keys(r.book.forecasts).length === 2 && !r.said.length), emptied);
const cleared = bothWays({ zones: {} }, Log.keep({ zones: {} }, eng, on('2027-06-21')), undefined);
check('nor does one whose water and feed book was emptied', cleared.every(r => r.ok && !!r.book.forecasts?.['2027-06-21']), cleared);
const said = M.joinTexts(JSON.stringify(asFile(start)), JSON.stringify(asFile(start)), JSON.stringify(asFile(Log.keep(start, eng, on('2027-06-21')))));
check('a record alone taken in is not told as a change to water and feed', said.ok && same(said.taken.lists, ['own.forecasts']) && said.taken.any, said.taken || said.why);
const cloud = { ...asFile(start), name: 'changed on the other device' }, held = M.joinTexts(JSON.stringify(asFile(start)), JSON.stringify(asFile(Log.keep(start, eng, on('2027-06-21')))), JSON.stringify(cloud));
check('a plan joined with one that lacks only a record has nothing to send back, and holds the record', held.ok && held.same && JSON.parse(held.text).name === cloud.name && !!JSON.parse(held.text).lrfNextKeep.keep.waterFeed.forecasts['2027-06-21'], [held.why, held.same]);
finished = true;
