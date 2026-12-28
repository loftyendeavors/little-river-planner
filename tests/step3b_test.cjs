// Step 3b (preview 0.23): yield, units, prices, harvest patterns, storage and turnover on the list; the audit of the same
// figures kept on plantings; the seed order sheet.
// node step3b_test.cjs <app-dir> <plan.json: a backup's or the shipped compact one> [dir of the 0.22 js, to prove the build moves nothing by itself]
const path = require('path'), fs = require('fs');
const [APP, PLAN, OLD] = process.argv.slice(2);
const results = [], fail = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String(e && e.stack || e).split('\n').slice(0, 3).join(' | '); process.exit(1); });
process.on('exit', () => { if (!finished) { results.push(`FAIL (the test stopped before its end) ${stopped}`); fail.push('(the test stopped before its end)'); } console.log(results.join('\n')); console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail, figures: global.FIG || {} })); });
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 700)}`); if (!ok) fail.push(name); };
global.window = global;
const E = require(path.join(APP, 'js/engine.js')), IO = require(path.join(APP, 'js/planio.js'));
const L = require(path.join(APP, 'js/library.js')), Lib = global.LRFLibrary || L; require(path.join(APP, 'js/guide.js'));
const F = require(path.join(APP, 'js/forecast.js')), A = require(path.join(APP, 'js/audit.js')), SL = require(path.join(APP, 'js/seedlib.js'));
const raw = JSON.parse(fs.readFileSync(PLAN, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const clone = x => JSON.parse(JSON.stringify(x)), FIG = global.FIG = {};
const eng = E.create(core, Lib);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
const listed = extra => E.create({ ...core, assumptions: { v: 1, crops: {}, varieties: {}, ...extra } }, Lib);
const has = (p, k) => p[k] != null && p[k] !== '';
const worth = e => F.build(e).rows.reduce((n, r) => n + r.worth, 0);
const dates = (e, p) => { const r = e.calc(e.planting(p.id)); return r ? [+r.first, +r.last, +(r.sow || 0)].join('/') : ''; };
const units = (e, p) => { const q = e.planting(p.id), y = e.yieldOf(q, e.calc(q)); return y ? y.units : null; };

// ── the build itself moves nothing ──
if (OLD) {
  // the plantings the frost cuts (E2c) are held at their last day, which the build before knows no other way (tests/frost_held.cjs)
  // and the plantings bought in (N2) are left out on both sides: the build before sows them (tests/bought_held.cjs)
  const E0 = require(path.join(OLD, 'engine.js')), F0 = require(path.join(OLD, 'forecast.js')), base = require('./bought_held.cjs').held(E, Lib, core, E0.create(core, Lib)), old = E0.create(base, Lib), now = E.create(require('./frost_held.cjs').held(E, Lib, base, old), Lib);
  const off = base.plantings.filter(p => { const q = now.planting(p.id), a = old.calc(p), b = now.calc(q); if (!a !== !b) return true; if (!a) return false; const ya = old.yieldOf(p, a), yb = now.yieldOf(q, b);
    return +a.first !== +b.first || +a.last !== +b.last || +(a.sow || 0) !== +(b.sow || 0) || +old.occupancyThrough(p, a) !== +now.occupancyThrough(q, b) || !ya !== !yb || (ya && (!near(ya.units, yb.units) || ya.unit !== yb.unit || ya.price !== yb.price || ya.set !== yb.set)); });
  check('with nothing set, every planting has the dates, the ground and the yield it had in 0.22', off.length === 0, off.slice(0, 3).map(p => p.id));
  const m0 = F0.build(old), m1 = F.build(now), k0 = new Map(m0.rows.map(r => [r.key, r]));
  const rowsOff = m1.rows.filter(r => { const o = k0.get(r.key); return !o || !near(o.total, r.total) || !near(o.worth, r.worth) || o.unit !== r.unit || Array.from(r.days).some((v, i) => !near(v, o.days[i], 1e-9)); });
  check('with nothing set, the forecast is 0.22’s day for day, crop for crop', m0.rows.length === m1.rows.length && rowsOff.length === 0, rowsOff.slice(0, 3).map(r => r.key));
  check('with nothing kept, what is picked is what there is to sell', m1.keeps === false && m1.rows.every(r => Array.from(r.days).every((v, i) => near(v, r.picked[i], 1e-9)) && near(r.total, r.pickedTotal)));
}
check('a plan with no list has nothing set on any crop’s line', eng.crops().every(c => { const x = eng.sellRule(c.id); return x.unit == null && x.price == null && x.pattern == null && x.days == null && x.keep == null && x.share == null && x.turnover == null; }));

// ── a subject: a planting in a soil bed with no figures of its own, picked over several days ──
const plainOf = (e, test) => core.plantings.find(p => { if (p.liveTray || p.done || has(p, 'yield') || has(p, 'hw') || has(p, 'price') || has(p, 'turnover') || p.harvestMode || p.harvestEnd || p.established) return false; const r = e.calc(p), b = e.bedOf(p.bedId); if (!r || !b || !e.isSoilBed(b) || e.isStandingCrop(p, r)) return false; const y = e.yieldOf(p, r); return !!y && y.units > 0 && (!test || test(p, r, y)); });
const sub = plainOf(eng, (p, r) => r.harvestMode === 'window' && r.harvestDays >= 10 && r.harvestDays === r.expectedHarvestDays);
check('the plan has a bed planting with no figures of its own to test with', !!sub);
const crop = eng.crop(sub.cropId), r0 = eng.calc(sub), y0 = eng.yieldOf(sub, r0), env = eng.envOf(eng.bedOf(sub.bedId));
const mates = core.plantings.filter(p => p.cropId === sub.cropId), others = core.plantings.filter(p => p.cropId !== sub.cropId);
FIG.subject = { crop: crop.name, env, harvestDays: r0.harvestDays, per: y0.per, unit: y0.unit, price: y0.price };

// ── unit and price: the planting's own, the variety's line, the crop's line, the crop's record ──
{
  const e1 = listed({ sell: { [sub.cropId]: { unit: 'clamshell', price: 9.5 } } }), y1 = e1.yieldOf(e1.planting(sub.id));
  check('a crop’s line sets the unit and the price for a planting with none of its own', y1.unit === 'clamshell' && y1.price === 9.5 && near(y1.units, y0.units));
  check('the unit is a word and nothing more: the yield is not converted', near(y1.per, y0.per) && near(y1.count, y0.count));
  check('other crops are untouched by one crop’s line', others.every(p => { const a = eng.yieldOf(p), b = e1.yieldOf(e1.planting(p.id)); return !a === !b && (!a || (a.unit === b.unit && a.price === b.price && near(a.units, b.units))); }));
  const v = sub.varietyId && eng.variety(sub.varietyId);
  if (v) {
    const e2 = listed({ sell: { [sub.cropId]: { unit: 'clamshell', price: 9.5 } }, sellV: { [v.id]: { unit: 'pint', price: 4 } } }), y2 = e2.yieldOf(e2.planting(sub.id));
    check('a variety’s line beats the crop’s for unit and price', y2.unit === 'pint' && y2.price === 4);
    const sister = mates.find(p => p.varietyId !== v.id && !has(p, 'price') && !p.liveTray && e2.yieldOf(e2.planting(p.id)));
    check('and only for that variety', !sister || (e2.yieldOf(e2.planting(sister.id)).unit === 'clamshell' && e2.yieldOf(e2.planting(sister.id)).price === 9.5));
    const e3 = E.create({ ...core, assumptions: { v: 1, crops: {}, varieties: {}, sellV: { [v.id]: { price: 4 } } }, plantings: core.plantings.map(p => p.id === sub.id ? { ...p, price: 7 } : p) }, Lib);
    check('a planting’s own price beats every line', e3.yieldOf(e3.planting(sub.id)).price === 7);
    const m = F.build(e2), keys = m.rows.filter(r => r.cropId === sub.cropId).map(r => r.unit);
    check('a variety sold in another unit is forecast in a row of its own: units are never added together', keys.includes('pint') && (!sister || keys.includes('clamshell')));
  } else check('the subject has a variety to test variety lines with', false);
  check('nonsense on a line is ignored, not used', (() => { const x = listed({ sell: { [sub.cropId]: { unit: '  ', price: -3, pattern: 'sometimes', days: 0, keep: 'x', share: 140, turnover: -1 } } }).sellRule(sub.cropId); return Object.values(x).every(v => v == null); })());
}

// ── yield from the list, by growing condition ──
{
  const typed = +(y0.per * 2 + 0.5).toFixed(3), e1 = listed({ crops: { [sub.cropId]: { [env]: { yield: typed } } } }), y1 = e1.yieldOf(e1.planting(sub.id));
  check('a yield on the crop’s line is used as typed, for that growing condition', y1.by === 'crop' && near(y1.per, typed) && near(y1.units, y0.units * typed / y0.per));
  check('it moves no date', core.plantings.every(p => dates(eng, p) === dates(e1, p)));
  const elsewhere = mates.filter(p => { const b = eng.bedOf(p.bedId); return b && eng.envOf(b) !== env && !p.liveTray; });
  check('a planting of the crop in another growing condition is untouched', elsewhere.every(p => near(units(eng, p), units(e1, p))), { n: elsewhere.length });
  const ownY = mates.filter(p => has(p, 'yield') && !p.liveTray);
  check('a planting with a yield of its own keeps it', ownY.every(p => near(units(eng, p), units(e1, p))));
  const e0 = listed({ crops: { [sub.cropId]: { [env]: { yield: 0 } } } });
  check('a yield of nothing is a figure too: nothing is forecast, and it counts as set', e0.yieldOf(e0.planting(sub.id)).units === 0 && e0.yieldOf(e0.planting(sub.id)).set === true);
  const both = listed({ crops: { [sub.cropId]: { [env]: { dtm: 33, yield: typed } } } });
  check('days and a yield sit in one cell without disturbing each other', both.timingFor(sub.cropId, null, env).mine === 33 && near(both.yieldOf(both.planting(sub.id)).per, typed));
  if (sub.varietyId) {
    const e2 = listed({ crops: { [sub.cropId]: { [env]: { yield: typed } } }, varieties: { [sub.varietyId]: { [env]: { yield: typed + 1 } } } }), y2 = e2.yieldOf(e2.planting(sub.id));
    check('a variety’s yield beats the crop’s', y2.by === 'variety' && near(y2.per, typed + 1));
  }
  const e3 = E.create({ ...core, assumptions: { v: 1, crops: { [sub.cropId]: { [env]: { yield: typed } } }, varieties: {} }, plantings: core.plantings.map(p => p.id === sub.id ? { ...p, yield: 77 } : p) }, Lib), y3 = e3.yieldOf(e3.planting(sub.id));
  check('a planting’s own yield beats the list', y3.by === 'own' && y3.own === true && near(y3.per, 77));
}

// ── the marketable share ──
{
  const e1 = listed({ sell: { [sub.cropId]: { share: 50 } } }), y1 = e1.yieldOf(e1.planting(sub.id));
  check('the sold share on a crop’s line replaces the crop’s own', y1.mk === 0.5 && near(y1.units, y0.units / y0.mk * 0.5));
}

// ── how the harvest comes in ──
const model0 = F.build(eng), rowOf = (m, id, unit) => m.rows.find(r => r.cropId === id && (!unit || r.unit === unit)), entry = (m, p) => rowOf(m, p.cropId).plantings.find(x => x.p.id === p.id);
{
  const x0 = entry(model0, sub);
  check('nothing set: a total, picked evenly over the harvest days', y0.pattern === 'spread' && near(x0.out[0], y0.units / r0.harvestDays) && Array.from(x0.out).every(v => near(v, x0.out[0])) && x0.out.length === r0.harvestDays);
  const h0 = eng.harvestFor(sub.cropId);
  check('the list shows a total and what it comes to a week, over the crop’s harvest days', h0.weekly === false && h0.nominal === r0.expectedHarvestDays && near(h0.cells[env].total, y0.per) && near(h0.cells[env].weekly, y0.per * 7 / h0.nominal));
  // weekly
  const wk = +(y0.per * 7 / h0.nominal).toFixed(6), e1 = listed({ sell: { [sub.cropId]: { pattern: 'weekly' } }, crops: { [sub.cropId]: { [env]: { yield: wk } } } }), y1 = e1.yieldOf(e1.planting(sub.id)), r1 = e1.calc(e1.planting(sub.id));
  check('each week: the figure is a week’s picking, for as many weeks as the harvest lasts', y1.pattern === 'weekly' && near(y1.perWeek, wk) && near(y1.units, y1.count * wk * y1.mk * r1.harvestDays / 7));
  check('a total turned into a weekly figure over the same days forecasts the same', near(y1.units, y0.units, 1e-4));
  const e1b = listed({ sell: { [sub.cropId]: { pattern: 'weekly', days: r0.harvestDays * 2 } }, crops: { [sub.cropId]: { [env]: { yield: wk } } } });
  check('picked each week for twice as long gives twice as much', near(units(e1b, sub), 2 * units(e1, sub), 1e-6));
  // a harvest cut short: the weeks it is really picked decide, not the days a total is spoken of over
  const cut = E.d2s(E.addDays(r0.first, 6)), short = E.create({ ...core, assumptions: { v: 1, crops: { [sub.cropId]: { [env]: { yield: wk } } }, varieties: {}, sell: { [sub.cropId]: { pattern: 'weekly' } } }, plantings: core.plantings.map(p => p.id === sub.id ? { ...p, harvestEnd: cut } : p) }, Lib), ys = short.yieldOf(short.planting(sub.id)), rs = short.calc(short.planting(sub.id));
  check('picked each week for one week only gives one week’s picking', rs.harvestDays === 7 && ys.nominal === h0.nominal && near(ys.units, ys.count * wk * ys.mk));
  const e1c = listed({ sell: { [sub.cropId]: { days: r0.harvestDays * 2 } } });
  check('a total picked over twice as many days is the same total', near(units(e1c, sub), y0.units) && e1c.calc(e1c.planting(sub.id)).harvestDays === r0.harvestDays * 2);
  const e1d = listed({ sell: { [sub.cropId]: { pattern: 'weekly' } } }), h1 = e1d.harvestFor(sub.cropId);
  check('each week with no figure typed: the crop’s own total, spoken of by the week', h1.weekly && near(h1.cells[env].fallback, y0.per * 7 / h0.nominal) && near(units(e1d, sub), y0.units, 1e-6));
  const ownP = E.create({ ...core, assumptions: { v: 1, crops: {}, varieties: {}, sell: { [sub.cropId]: { pattern: 'weekly' } } }, plantings: core.plantings.map(p => p.id === sub.id ? { ...p, yield: 5 } : p) }, Lib), yo = ownP.yieldOf(ownP.planting(sub.id));
  check('a planting’s own yield stays a total, whatever the crop’s pattern', yo.pattern === 'spread' && yo.perWeek == null && near(yo.per, 5) && near(yo.units, yo.count * 5 * yo.mk * yo.part));
  // once
  const e2 = listed({ sell: { [sub.cropId]: { pattern: 'once' } } }), m2 = F.build(e2), x2 = entry(m2, sub);
  check('all at once: the whole total the day the crop is ready', x2.pattern === 'once' && near(x2.out[0], y0.units) && Array.from(x2.out).slice(1).every(v => v === 0) && near(units(e2, sub), y0.units));
  check('all at once holds the ground as long as before', dates(e2, sub) === dates(eng, sub) && +e2.occupancyThrough(e2.planting(sub.id), e2.calc(e2.planting(sub.id))) === +eng.occupancyThrough(sub, r0));
  const row2 = rowOf(m2, sub.cropId), row0 = rowOf(model0, sub.cropId);
  check('the pattern changes when, not how much: the crop’s season total is the same', near(row2.total, row0.total, 1e-6) || row2.plantings.some(x => x.lo + x.out.length > m2.days));
}

// ── harvest days from the list ──
{
  const days = r0.harvestDays + 9, e1 = listed({ sell: { [sub.cropId]: { days } } }), r1 = e1.calc(e1.planting(sub.id));
  check('harvest days on a crop’s line move the last harvest, and nothing before it', +r1.first === +r0.first && r1.harvestDays === days && E.dayDiff(r1.last, r0.last) === 9 && r1.harvestMode === 'window');
  const kept = mates.filter(p => (has(p, 'hw') || p.harvestMode) && !p.liveTray);
  check('a planting with harvest days of its own keeps them', kept.every(p => dates(eng, p) === dates(e1, p)), { n: kept.length });
  check('no other crop moves', others.every(p => dates(eng, p) === dates(e1, p)));
  const season = core.plantings.find(p => { const r = eng.calc(p); return r && r.harvestMode === 'season' && !p.harvestMode && !has(p, 'hw') && !p.liveTray && !p.done && !p.harvestEnd; });
  if (season) {
    const e2 = listed({ sell: { [season.cropId]: { days: 30 } } }), r2 = e2.calc(e2.planting(season.id)), h2 = e2.harvestFor(season.cropId), h0 = eng.harvestFor(season.cropId);
    check('a crop picked to the end of the season can be given a number of days instead', r2.harvestMode === 'window' && r2.harvestDays <= 30 && h2.days.mine === 30 && h0.season === true && h0.days.fallback == null && h2.nominal === 30);
  }
  const cycles = core.plantings.filter(A.cycle);
  if (cycles.length) { const c = cycles[0], e3 = listed({ sell: { [c.cropId]: { days: 20, turnover: 5 } } }); check('a tower cycle keeps its one harvest day and no turnover, whatever the crop’s line says', cycles.filter(p => p.cropId === c.cropId).every(p => dates(eng, p) === dates(e3, p) && +eng.occupancyThrough(p, eng.calc(p)) === +e3.occupancyThrough(e3.planting(p.id), e3.calc(e3.planting(p.id))))); }
  const trays = core.plantings.filter(p => p.liveTray);
  if (trays.length) { const t = trays[0], e4 = listed({ sell: { [t.cropId]: { days: 9, turnover: 9, pattern: 'weekly', share: 10, unit: 'bag', keep: 3 } }, crops: { [t.cropId]: { field: { yield: 9 } } } }); const ya = eng.yieldOf(t), yb = e4.yieldOf(e4.planting(t.id));
    check('a live tray is a tray on the day it is due, whatever is typed on its crop’s line', dates(eng, t) === dates(e4, t) && near(ya.units, yb.units) && yb.unit === 'tray' && yb.keep === 0 && e4.harvestFor(t.cropId).micro === true); }
}

// ── turnover from the list ──
{
  const base = eng.turnoverFor(sub), e1 = listed({ sell: { [sub.cropId]: { turnover: base + 4 } } }), q = e1.planting(sub.id);
  check('turnover days on a crop’s line hold its ground that much longer', e1.turnoverFor(q) === base + 4 && E.dayDiff(e1.occupancyThrough(q, e1.calc(q)), eng.occupancyThrough(sub, r0)) === 4 && dates(e1, sub) === dates(eng, sub));
  const kept = mates.filter(p => has(p, 'turnover'));
  check('a planting with turnover days of its own keeps them', kept.every(p => e1.turnoverFor(e1.planting(p.id)) === eng.turnoverFor(p)));
  check('no other crop’s ground is held differently', others.every(p => e1.turnoverFor(e1.planting(p.id)) === eng.turnoverFor(p)));
  const e0 = listed({ sell: { [sub.cropId]: { turnover: 0 } } });
  check('no turnover at all can be said', e0.turnoverFor(e0.planting(sub.id)) === 0 && e0.harvestFor(sub.cropId).turnover.mine === 0);
  // on a plan with turnover-only double bookings, a shorter turnover on the crop that goes out first settles them
  const pairs0 = A.pairs(eng), byCrop = new Map();
  for (const k of pairs0) { const [a, b] = k.split('|').map(id => eng.planting(id)), ra = eng.calc(a), rb = eng.calc(b), [x, rx, y, ry] = ra.field <= rb.field ? [a, ra, b, rb] : [b, rb, a, ra]; if (ry.field > rx.last && !has(x, 'turnover')) byCrop.set(x.cropId, (byCrop.get(x.cropId) || 0) + 1); }
  FIG.turnoverOnly = [...byCrop].map(([id, n]) => [eng.crop(id).name, n]);
  if (byCrop.size) {
    const [cropId, n] = [...byCrop].sort((a, b) => b[1] - a[1])[0], e2 = listed({ sell: { [cropId]: { turnover: 0 } } }), pairs2 = A.pairs(e2), view = A.preview(core, Lib, [{ kind: 'assume', before: null, after: e2.plan.assumptions }], eng);
    check('a shorter turnover on one line settles the double bookings that were turnover only, and starts none', pairs2.size === pairs0.size - n && [...pairs2].every(k => pairs0.has(k)), { had: pairs0.size, has: pairs2.size, n });
    check('the preview counts what it settles', view.settled.length === n && view.fresh.length === 0 && view.harvest === 0);
  }
}

// ── a crop that keeps ──
{
  const e1 = listed({ sell: { [sub.cropId]: { pattern: 'once', keep: 4 } } }), m1 = F.build(e1), x1 = entry(m1, sub), row = rowOf(m1, sub.cropId);
  check('what keeps is counted as there to sell evenly over the weeks it keeps', x1.keep === 4 && x1.avail.length === r0.harvestDays - 1 + 28 && x1.out.length === x1.avail.length && Array.from(x1.avail).slice(0, 28).every(v => near(v, y0.units / 28)) && near(Array.from(x1.avail).reduce((a, b) => a + b, 0), y0.units));
  check('what is picked is still counted the day it is picked', near(x1.out[0], y0.units) && row.keeps === 4 && m1.keeps === true);
  const i = x1.lo;
  check('the two series say different things for the same crop', i < 0 || i >= m1.days || (row.picked[i] > row.days[i] && near(F.share(x1, i, i, true), y0.units) && near(F.share(x1, i, i + 27), y0.units)));
  const e2 = listed({ sell: { [sub.cropId]: { keep: 2 } } }), m2 = F.build(e2), row2 = rowOf(m2, sub.cropId), inYear = x => x.lo + x.avail.length <= m2.days && x.lo >= 0;
  check('nothing is lost or made by keeping: over a year both series add up to the same', !row2.plantings.every(inYear) || near(row2.total, row2.pickedTotal, 1e-6));
  check('each row’s total is the sum of its days, and its worth of its value', m2.rows.every(r => near(r.total, Array.from(r.days).reduce((a, b) => a + b, 0), 1e-6) && near(r.worth, Array.from(r.value).reduce((a, b) => a + b, 0), 1e-6) && near(r.pickedTotal, Array.from(r.picked).reduce((a, b) => a + b, 0), 1e-6)));
  check('worth follows what is sold, at the crop’s price', near(row2.worth, row2.total * y0.price, 1e-6) || row2.plantings.some(x => x.price !== y0.price));
}

// ── what the list shows ──
{
  const h = eng.harvestFor(sub.cropId), all = eng.crops().map(c => [c, eng.harvestFor(c.id)]);
  check('every crop has a row, with a figure or a plain “none” in each place', all.every(([c, x]) => x && ['unit', 'price', 'pattern', 'days', 'share', 'keep', 'turnover'].every(k => 'mine' in x[k] && 'fallback' in x[k]) && eng.ENVS.every(e => x.cells[e] && 'value' in x.cells[e])));
  check('a row with nothing set shows the crop’s own figures as defaults', h.unit.mine == null && h.unit.value === y0.unit && h.price.value === y0.price && h.pattern.value === 'spread' && h.share.value === Math.round(y0.mk * 100) && h.keep.value === 0 && h.turnover.value === eng.turnoverFor(sub));
  const placeholders = all.filter(([c, x]) => !c.micro && x.open.yield), unpriced = all.filter(([, x]) => x.open.price);
  check('a yield nobody has looked at is told apart: none at all, or “1 each”', placeholders.every(([c, x]) => { const y = c.yield; return y == null || y === '' || (+y === 1 && x.unit.fallback === 'each'); }) && all.filter(([c, x]) => !c.micro && !x.open.yield).every(([c]) => Number.isFinite(+c.yield)) && all.filter(([c, x]) => !c.micro && +c.yield === 1 && x.unit.fallback === 'each').every(([, x]) => x.open.yield) && placeholders.some(([c]) => +c.yield === 1));
  FIG.open = { yield: placeholders.filter(([c]) => core.plantings.some(p => p.cropId === c.id)).map(([c]) => c.name), price: unpriced.filter(([c]) => core.plantings.some(p => p.cropId === c.id)).map(([c]) => c.name) };
  const micro = all.find(([c]) => c.micro);
  if (micro) check('a tray crop’s row is fixed but for its price', micro[1].micro && micro[1].unit.value === 'tray' && micro[1].open.yield === false && eng.ENVS.every(e => micro[1].cells[e].mine == null));
  if (sub.varietyId) { const e1 = listed({ sell: { [sub.cropId]: { price: 3 } }, crops: { [sub.cropId]: { [env]: { yield: 2.5 } } } }), hv = e1.harvestFor(sub.cropId, sub.varietyId); check('a variety’s row falls back on the crop’s line', hv.price.mine == null && hv.price.fallback === 3 && hv.cells[env].mine == null && hv.cells[env].fallback === 2.5 && hv.cells[env].by === 'crop-mine'); }
}

// ── the audit: figures of this kind kept on plantings ──
const st = A.study(core, Lib), later = st.rows.filter(r => ['yield', 'window', 'turn', 'copy'].includes(r.kind)), sv = A.survey(eng, Lib);
const open = core.plantings.filter(p => !p.liveTray && !A.recorded(p));
const ownYield = open.filter(p => has(p, 'yield')), ownWindow = open.filter(p => (has(p, 'hw') || p.harvestMode) && !A.cycle(p)), ownTurn = open.filter(p => has(p, 'turnover') && !A.cycle(p));
FIG.audit = { yield: ownYield.length, window: ownWindow.length, turnover: ownTurn.length, cycles: sv.harvest.cycles, copy: sv.harvest.copy, rows: Object.fromEntries(['yield', 'window', 'turn', 'copy'].map(k => [k, later.filter(r => r.kind === k).length])) };
const idsOf = kind => later.filter(r => r.kind === kind).flatMap(r => r.ids);
check('every planting with a yield of its own is in exactly one yield row', idsOf('yield').length === ownYield.length && new Set(idsOf('yield')).size === ownYield.length && ownYield.every(p => idsOf('yield').includes(p.id)));
check('every planting with harvest days of its own is in exactly one row, tower cycles apart', idsOf('window').length === ownWindow.length && new Set(idsOf('window')).size === ownWindow.length);
check('every planting with turnover days of its own is in exactly one row, tower cycles apart', idsOf('turn').length === ownTurn.length && new Set(idsOf('turn')).size === ownTurn.length);
check('the summary counts the same plantings', sv.harvest.yield === ownYield.length && sv.harvest.window === ownWindow.length && sv.harvest.turnover === ownTurn.length);
check('no tray batch and no tower cycle’s harvest day or turnover is ever offered', later.filter(r => r.kind !== 'yield' && r.kind !== 'copy').every(r => r.ids.every(id => !A.cycle(eng.planting(id)))) && later.every(r => r.ids.every(id => !eng.planting(id).liveTray)));
check('a row that agrees is suggested to follow, one the list can take to be taken, the rest kept', later.every(r => r.choice === (r.agrees ? 'follow' : r.take ? 'take' : 'keep')));
const step = A.build(core, later, null), view = A.preview(core, Lib, step.ops, eng);
FIG.suggested = { plantings: step.plantings, taken: step.taken, kept: step.kept, harvest: view.harvest, yields: view.yields.length, ground: view.ground.length, fresh: view.fresh.length, worth: view.worth.map(Math.round) };
check('the suggested step moves no date, changes no yield, holds no ground differently and starts no double booking', view.harvest === 0 && view.sowing === 0 && view.yields.length === 0 && view.ground.length === 0 && view.fresh.length === 0 && view.settled.length === 0 && view.crops.length === 0 && near(view.worth[0], view.worth[1], 1e-9));
const after = A.apply(core, step.ops), e2 = E.create(after, Lib);
{
  const gone = new Set(later.filter(r => r.choice !== 'keep').flatMap(r => r.ids)), still = later.filter(r => r.choice === 'keep');
  const KEPT = { yield: ['yield'], window: ['hw', 'harvestMode'], turn: ['turnover'] };
  check('what it lets go no longer carries the figure', later.filter(r => r.choice !== 'keep').every(r => r.ids.every(id => { const p = e2.planting(id); return r.kind === 'yield' ? !has(p, 'yield') : r.kind === 'window' ? !has(p, 'hw') && !p.harvestMode : r.kind === 'turn' ? !has(p, 'turnover') : true; })));
  check('what it keeps is untouched', still.every(r => r.ids.every(id => r.kind === 'copy' || (KEPT[r.kind] || []).every(k => JSON.stringify(e2.planting(id)[k]) === JSON.stringify(eng.planting(id)[k])))));   // a planting can be kept in one row and let go in another: a kept row answers for its own figure
  const stillIds = new Set(still.flatMap(r => r.ids));
  const followIds = new Set([...gone].filter(id => !stillIds.has(id)));
  const shownIds = new Set(later.flatMap(r => r.ids));
  check('a planting is counted once, however many of its figures are let go', step.plantings === followIds.size && step.kept === stillIds.size && step.plantings + step.kept === shownIds.size && step.plantings <= open.length, { plantings: step.plantings, kept: step.kept, follow: followIds.size, still: stillIds.size, shown: shownIds.size });
  check('nothing else about a planting changes', core.plantings.every(p => { const q = e2.planting(p.id), strip = x => { const y = { ...x }; for (const k of ['yield', 'hw', 'harvestMode', 'turnover', 'growingDefaults']) delete y[k]; return JSON.stringify(y); }; return strip(p) === strip(q); }));
  const st2 = A.study(after, Lib), later2 = st2.rows.filter(r => ['yield', 'window', 'turn'].includes(r.kind));
  check('afterwards only the kept rows are left to review', later2.flatMap(r => r.ids).every(id => still.some(r => r.ids.includes(id))) && later2.every(r => r.choice === 'keep'));
  const takes = later.filter(r => r.choice === 'take'), lines = after.assumptions || {};
  check('each figure the list took is on its line', takes.every(r => r.take.what === 'yield' ? near(lines[r.take.level === 'crop' ? 'crops' : 'varieties'][r.take.id][r.take.env].yield, r.take.typed) : lines.sell[r.take.id][r.take.what === 'window' ? 'days' : 'turnover'] === r.take.typed));
  check('the forecast after the step is the forecast before it', (() => { const a = F.build(eng), b = F.build(e2), kb = new Map(b.rows.map(r => [r.key, r])); return a.rows.length === b.rows.length && a.rows.every(r => kb.has(r.key) && near(r.total, kb.get(r.key).total) && near(r.worth, kb.get(r.key).worth)); })());
}
// "use the list's" where the list differs: the preview says what it does
{
  const differ = later.find(r => r.kind === 'yield' && !r.agrees);
  if (differ) {
    const s2 = A.build(core, later, Object.fromEntries(later.map(r => [r.key, r === differ ? 'follow' : 'keep']))), v2 = A.preview(core, Lib, s2.ops, eng);
    check('using the list’s yield where it differs changes those plantings’ yield, and the preview lists each', v2.yields.length === differ.ids.length && v2.yields.every(y => differ.ids.includes(y.id)) && v2.crops.some(c => c.cropId === differ.cropId) && v2.harvest === 0);
    check('and what that does to the season’s worth', !near(v2.worth[0], v2.worth[1]) || v2.yields.every(y => y.price[0] === 0));
  }
  const win = later.find(r => r.kind === 'window' && !r.agrees);
  if (win) { const s3 = A.build(core, later, Object.fromEntries(later.map(r => [r.key, r === win ? 'follow' : 'keep']))), v3 = A.preview(core, Lib, s3.ops, eng); check('using the list’s harvest days where they differ moves the last harvest, and the preview counts it', v3.harvest >= 1 && v3.moves.every(m => win.ids.includes(m.id) && m.first === 0 && m.last !== 0)); FIG.windowFollow = { rows: win.ids.length, moved: v3.harvest, fresh: v3.fresh.length }; }
  const keepAll = A.build(core, later, Object.fromEntries(later.map(r => [r.key, 'keep'])));
  check('keeping everything is no step at all', keepAll.ops.length === 0 && keepAll.plantings === 0);
}
// a line that already holds the grower's own figure is never written over
{
  const t = later.find(r => r.kind === 'yield' && r.take && r.take.level === 'crop');
  if (t) {
    const mine = { ...core, assumptions: { v: 1, crops: { [t.take.id]: { [t.take.env]: { dtm: 41, yield: t.take.typed + 3 } } }, varieties: {} } }, stM = A.study(mine, Lib), rowM = stM.rows.filter(r => r.kind === 'yield' && r.cropId === t.cropId && r.env === t.env && t.ids.some(id => r.ids.includes(id)));
    check('a crop line that already holds the grower’s yield is not taken over', rowM.length > 0 && rowM.every(r => !r.take || r.take.level !== 'crop'));
    const days = { ...core, assumptions: { v: 1, crops: { [t.take.id]: { [t.take.env]: { dtm: 41 } } }, varieties: {} } }, stD = A.study(days, Lib), rowD = stD.rows.find(r => r.kind === 'yield' && r.take && r.take.level === 'crop' && r.take.id === t.take.id && r.take.env === t.take.env);
    if (rowD) { const out = A.apply(days, A.build(days, [rowD], null).ops); check('a yield the list takes goes in beside the days already in that cell', out.assumptions.crops[t.take.id][t.take.env].dtm === 41 && near(out.assumptions.crops[t.take.id][t.take.env].yield, rowD.take.typed)); }
  }
}
// a crop's line is not taken where it would change another planting of the crop
{
  const big = +(y0.per * 3 + 1).toFixed(3), odd = { ...core, plantings: core.plantings.map(p => p.id === sub.id ? { ...p, yield: big } : p) }, stO = A.study(odd, Lib), rowO = stO.rows.find(r => r.kind === 'yield' && r.ids.includes(sub.id)), engO = E.create(odd, Lib);
  const sameEnv = odd.plantings.filter(p => p.cropId === sub.cropId && p.id !== sub.id && !p.liveTray && !has(p, 'yield') && engO.envOf(engO.bedOf(p.bedId)) === env);
  check('(the subject’s crop has other plantings in the same growing condition that follow the list)', sameEnv.length > 0);
  check('one planting’s own yield is not put on the crop’s line when others of the crop follow that line', !!rowO && !rowO.agrees && (!rowO.take || rowO.take.level === 'variety'), rowO && rowO.take);
  if (rowO && rowO.take) { const out = A.apply(odd, A.build(odd, [rowO], null).ops), e3 = E.create(out, Lib); check('and where the variety’s line takes it, every planting still yields what it did', odd.plantings.every(p => A.alike(A.figure(engO, p), A.figure(e3, e3.planting(p.id))))); }
  // days the list takes go in beside a yield already in that cell
  const dayRow = st.rows.find(r => r.kind === 'days' && r.take);
  if (dayRow) {
    const kind = dayRow.take.level === 'crop' ? 'crops' : 'varieties', withY = { ...core, assumptions: { v: 1, crops: {}, varieties: {}, [kind]: { [dayRow.take.id]: { [dayRow.take.env]: { yield: 3.5 } } } } }, stY = A.study(withY, Lib), rowY = stY.rows.find(r => r.key === dayRow.key);
    if (rowY && rowY.take) { const out = A.apply(withY, A.build(withY, [rowY], null).ops), cell = out.assumptions[kind][dayRow.take.id][dayRow.take.env]; check('days the list takes go in beside a yield already in that cell', cell.yield === 3.5 && cell.dtm === rowY.take.typed, cell); }
  }
}
// recorded work is never offered
{
  const p = ownYield[0] || ownWindow[0];
  if (p) {
    const rec = { ...core, plantings: core.plantings.map(x => x.id === p.id ? { ...x, done: { ...(x.done || {}), sow: '2027-03-01' } } : x) }, stR = A.study(rec, Lib);
    check('a planting with recorded work is not offered, and is counted as held', stR.rows.every(r => !r.ids.includes(p.id)) && stR.held >= 1 && A.survey(E.create(rec, Lib), Lib).harvest.recorded === 1);
  }
}
// copied values
{
  const copies = later.filter(r => r.kind === 'copy'), same = copies.find(r => r.same), differ = copies.filter(r => !r.same);
  check('a subject is found: a copied value that says what the crop says, on a planting whose copy holds more than that', !!same && same.ids.some(id => Object.keys(eng.planting(id).growingDefaults.crop).length > same.fields[id].length));
  if (same) {
    const s = A.build(core, [same], null), out = A.apply(core, s.ops), e3 = E.create(out, Lib);
    check('letting go copies that say what the crop says changes nothing', core.plantings.every(p => A.alike(A.figure(eng, p), A.figure(e3, e3.planting(p.id)))) && same.ids.every(id => same.fields[id].every(k => !(k in e3.planting(id).growingDefaults.crop))));
    check('and leaves the rest of the copy where it was', same.ids.every(id => { const a = eng.planting(id).growingDefaults.crop, b = e3.planting(id).growingDefaults.crop; return Object.keys(a).filter(k => !same.fields[id].includes(k)).every(k => JSON.stringify(a[k]) === JSON.stringify(b[k])); }));
  }
  check('a copy that differs is its own row, kept unless letting it go changes nothing', differ.every(r => r.field && A.COPY.includes(r.field) && r.choice === (r.agrees ? 'follow' : 'keep')));
  const real = differ.find(r => !r.agrees && r.field === 'price') || differ.find(r => !r.agrees);
  if (real) { const s = A.build(core, [real], { [real.key]: 'follow' }), v = A.preview(core, Lib, s.ops, eng); check('letting go a copy that matters says what it does before it does it', v.yields.length + v.harvest + v.ground.length > 0); FIG.copy = { field: real.field, was: real.value, now: real.now, plantings: real.ids.length, worth: v.worth.map(Math.round) }; }
  check('only values that bear on the harvest are offered: a bulb stays a bulb', copies.every(r => r.same ? Object.values(r.fields).every(list => list.every(k => A.COPY.includes(k))) : A.COPY.includes(r.field)) && !A.COPY.includes('material') && !A.COPY.includes('plantingMaterial') && !A.COPY.includes('gh'));
}
// the two halves of the review together
{
  const all = A.build(core, st.rows, null), vAll = A.preview(core, Lib, all.ops, eng);
  check('the whole suggested review (days and yields) still moves nothing', vAll.harvest === 0 && vAll.sowing === 0 && vAll.fresh.length === 0 && vAll.yields.length === 0 && near(vAll.worth[0], vAll.worth[1], 1e-9));
  FIG.whole = { plantings: all.plantings, taken: all.taken, kept: all.kept };

  // ── #640: each planting shown is counted once: kept if any figure stays, following if all are let go ──
  const uniqueAll = new Set(st.rows.flatMap(r => r.ids));
  const expectedCounts = (rows, ch) => {
    const kIds = new Set();
    const gIds = new Set();
    for (const r of rows) {
      const c0 = (ch && ch[r.key]) || r.choice;
      const c = c0 === 'take' && !r.take ? 'keep' : c0;
      for (const id of r.ids) (c === 'keep' ? kIds : gIds).add(id);
    }
    const fIds = new Set([...gIds].filter(id => !kIds.has(id)));
    return { kept: kIds.size, plantings: fIds.size, shown: new Set(rows.flatMap(r => r.ids)).size };
  };
  const keepAllCh = Object.fromEntries(st.rows.map(r => [r.key, 'keep']));
  const followAllCh = Object.fromEntries(st.rows.map(r => [r.key, 'follow']));
  const partDaysCh = Object.fromEntries(st.rows.map(r => [r.key, ['days', 'weeks', 'wait'].includes(r.kind) ? 'follow' : 'keep']));
  const partLaterCh = Object.fromEntries(st.rows.map(r => [r.key, ['days', 'weeks', 'wait'].includes(r.kind) ? 'keep' : 'follow']));
  const sKeep = A.build(core, st.rows, keepAllCh);
  const sFollow = A.build(core, st.rows, followAllCh);
  const sPartDays = A.build(core, st.rows, partDaysCh);
  const sPartLater = A.build(core, st.rows, partLaterCh);
  const eSug = expectedCounts(st.rows, null);
  const ePD = expectedCounts(st.rows, partDaysCh);
  const ePL = expectedCounts(st.rows, partLaterCh);
  check('every planting in the whole review is counted once across keep all, let all go, suggested, and partial choices (#640)',
    sKeep.kept === uniqueAll.size && sKeep.plantings === 0 && sKeep.ops.length === 0
    && sFollow.kept === 0 && sFollow.plantings === uniqueAll.size
    && all.kept === eSug.kept && all.plantings === eSug.plantings && all.kept + all.plantings === uniqueAll.size
    && sPartDays.kept === ePD.kept && sPartDays.plantings === ePD.plantings && sPartDays.kept + sPartDays.plantings === uniqueAll.size
    && sPartLater.kept === ePL.kept && sPartLater.plantings === ePL.plantings && sPartLater.kept + sPartLater.plantings === uniqueAll.size,
    { unique: uniqueAll.size, keep: [sKeep.kept, sKeep.plantings], follow: [sFollow.kept, sFollow.plantings], sug: [all.kept, all.plantings, eSug], pd: [sPartDays.kept, sPartDays.plantings, ePD], pl: [sPartLater.kept, sPartLater.plantings, ePL] });

  // Synthetic 1, 2 (expected example: 10 plantings with days + yield), and 3 kept figures
  const baseTen = core.plantings.filter(p => !p.liveTray && !A.recorded(p) && !A.cycle(p)).slice(0, 10);
  const tenPlan = {
    ...core,
    plantings: core.plantings.map(p => (baseTen.some(x => x.id === p.id) ? { ...p, dtm: 77, timingMode: 'manual', yield: 9.5, hw: 25, harvestMode: 'window' } : p)),
  };
  const tenIds = baseTen.map(p => p.id);
  const oneId = [tenIds[0]];
  const r1Days = { key: 't|days|1', kind: 'days', ids: oneId, choice: 'keep', take: null };
  const s1K = A.build(tenPlan, [r1Days], { [r1Days.key]: 'keep' });
  const s1F = A.build(tenPlan, [r1Days], { [r1Days.key]: 'follow' });

  const r10Days = { key: 't|days|10', kind: 'days', ids: tenIds, choice: 'keep', take: null };
  const r10Yield = { key: 't|yield|10', kind: 'yield', ids: tenIds, choice: 'keep', take: null };
  const s10Keep = A.build(tenPlan, [r10Days, r10Yield], { [r10Days.key]: 'keep', [r10Yield.key]: 'keep' });
  const s10PartD = A.build(tenPlan, [r10Days, r10Yield], { [r10Days.key]: 'follow', [r10Yield.key]: 'keep' });
  const s10PartY = A.build(tenPlan, [r10Days, r10Yield], { [r10Days.key]: 'keep', [r10Yield.key]: 'follow' });
  const s10All = A.build(tenPlan, [r10Days, r10Yield], { [r10Days.key]: 'follow', [r10Yield.key]: 'follow' });
  const afterPartD = A.apply(tenPlan, s10PartD.ops);
  const partDOpsOk = s10PartD.ops.length === 10 && tenIds.every(id => {
    const q = afterPartD.plantings.find(p => p.id === id);
    return q && q.dtm === undefined && q.yield === 9.5;
  });

  const r3Days = { key: 't|days|3', kind: 'days', ids: oneId, choice: 'keep', take: null };
  const r3Yield = { key: 't|yield|3', kind: 'yield', ids: oneId, choice: 'keep', take: null };
  const r3Win = { key: 't|window|3', kind: 'window', ids: oneId, choice: 'keep', take: null };
  const r3 = [r3Days, r3Yield, r3Win];
  const s3K = A.build(tenPlan, r3, { [r3Days.key]: 'keep', [r3Yield.key]: 'keep', [r3Win.key]: 'keep' });
  const s3One = A.build(tenPlan, r3, { [r3Days.key]: 'follow', [r3Yield.key]: 'keep', [r3Win.key]: 'keep' });
  const s3Two = A.build(tenPlan, r3, { [r3Days.key]: 'follow', [r3Yield.key]: 'follow', [r3Win.key]: 'keep' });
  const s3All = A.build(tenPlan, r3, { [r3Days.key]: 'follow', [r3Yield.key]: 'follow', [r3Win.key]: 'follow' });

  check('one, two (expected example of ten plantings) and three kept figures count each planting once and keep partial releases among the kept (#640)',
    tenIds.length === 10
    && s1K.kept === 1 && s1K.plantings === 0 && s1F.kept === 0 && s1F.plantings === 1
    && s10Keep.kept === 10 && s10Keep.plantings === 0 && s10Keep.ops.length === 0
    && s10PartD.kept === 10 && s10PartD.plantings === 0 && partDOpsOk
    && s10PartY.kept === 10 && s10PartY.plantings === 0 && s10PartY.ops.length === 10
    && s10All.kept === 0 && s10All.plantings === 10 && s10All.ops.length === 10
    && s3K.kept === 1 && s3K.plantings === 0
    && s3One.kept === 1 && s3One.plantings === 0
    && s3Two.kept === 1 && s3Two.plantings === 0
    && s3All.kept === 0 && s3All.plantings === 1,
    { s10Keep: [s10Keep.kept, s10Keep.plantings], s10PartD: [s10PartD.kept, s10PartD.plantings, partDOpsOk], s3: [[s3K.kept, s3K.plantings], [s3One.kept, s3One.plantings], [s3Two.kept, s3Two.plantings], [s3All.kept, s3All.plantings]] });

  if (OLD && fs.existsSync(path.join(OLD, 'audit.js'))) {
    const A0 = require(path.join(OLD, 'audit.js'));
    const sameOps = [null, keepAllCh, followAllCh, partDaysCh, partLaterCh].every(ch => JSON.stringify(A.build(core, st.rows, ch).ops) === JSON.stringify(A0.build(core, st.rows, ch).ops));
    check('what build() writes to the plan does not change by a letter (#640)', sameOps);
  }
}

// ── the plan file: a list that holds only lines of this kind is still a list ──
{
  const mine = { ...clone(core), assumptions: { v: 1, crops: {}, varieties: {}, sell: { [sub.cropId]: { price: 9 } } }, lrfNext: { ...(core.lrfNext || {}) } };
  delete mine.lrfNext.sample;
  const carried = IO.carry(mine, clone(core));
  check('a list holding only a price is carried onto a newer backup', !!carried.plan.assumptions && carried.plan.assumptions.sell[sub.cropId].price === 9);
}

// ── the seed order sheet ──
{
  const need = SL.required(eng), stock = SL.stock(core.seedInventory);
  for (const r of need.rows) { const key = r.variety ? 'v:' + r.variety.id : 'c:' + (r.crop && r.crop.id), s = stock[key + '|' + SL.stockUnit(r.unit)] || { onHand: 0, onOrder: 0 }; r.onHand = s.onHand; r.onOrder = s.onOrder; r.short = Math.max(0, Math.ceil(r.toSow - s.onHand - s.onOrder)); }
  const coverFor = (amount, unit, v) => SL.toCover(amount, unit, v), sheet = SL.orderSheet(need.rows, coverFor), short = need.rows.filter(r => r.short > 0);
  FIG.order = { lines: sheet.lines, suppliers: sheet.groups.length, cost: Math.round(sheet.cost), unpriced: sheet.unpriced, loose: sheet.loose.length };
  check('every variety that is short is on the sheet once, and nothing that is not', sheet.lines === short.filter(r => r.variety).length && sheet.loose.length === short.filter(r => !r.variety).length && new Set(sheet.groups.flatMap(g => g.lines.map(l => l.key))).size === sheet.lines);
  check('a supplier is one group however its name is written', new Set(sheet.groups.map(g => g.key)).size === sheet.groups.length && sheet.groups.every(g => g.lines.every(l => { const name = SL.boughtFrom ? SL.boughtFrom(l.row) : SL.supplierOf(l.variety); return (name ? SL.supplierKey(name) : '') === g.key; })));
  check('each line is what covers its shortfall in that supplier’s sizes', sheet.groups.every(g => g.lines.every(l => l.amount === l.short && (!l.sized || (l.buy >= l.amount && l.text)))));
  check('a supplier’s cost is the sum of its priced lines, and the total the sum of those', sheet.groups.every(g => near(g.cost, g.lines.reduce((n, l) => n + (l.cost || 0), 0)) && g.unpriced === g.lines.filter(l => l.cost == null).length) && near(sheet.cost, sheet.groups.reduce((n, g) => n + g.cost, 0)));
  const first = sheet.groups.flatMap(g => g.lines).find(l => l.sized && l.cost != null);
  if (first) {
    const more = SL.orderSheet(need.rows, coverFor, { [first.key]: first.buy * 3 + 1 }), line = more.groups.flatMap(g => g.lines).find(l => l.key === first.key);
    check('an amount typed on a line is what that line covers', line.amount === first.buy * 3 + 1 && line.set === true && line.buy >= line.amount && line.cost > first.cost && more.lines === sheet.lines);
    const none = SL.orderSheet(need.rows, coverFor, { [first.key]: 0 });
    check('an amount of nothing takes the line off the sheet', none.lines === sheet.lines - 1);
  }
  const spare = need.rows.find(r => r.variety && !(r.short > 0) && r.unit === 'seeds');
  if (spare) { const top = SL.orderSheet(need.rows, coverFor, { [spare.key]: 25 }); check('a variety that is not short can be added for a top-up', top.lines === sheet.lines + 1 && top.groups.flatMap(g => g.lines).find(l => l.key === spare.key).amount === 25); }
  const text = SL.orderText(sheet, { farm: 'A farm', year: 2027, date: 'Nov 12, 2026', notes: ['A note.'] }), csv = SL.orderCsv(sheet);
  check('the text names every supplier and every line, and ends with the total and the notes', sheet.groups.every(g => text.includes(g.name)) && sheet.groups.flatMap(g => g.lines).every(l => text.includes(l.variety.name)) && text.includes('Total: ' + SL.money(sheet.cost)) && text.trim().endsWith('A note.'));
  check('the spreadsheet has a row for every line', csv.split('\r\n').length === 1 + sheet.lines + sheet.loose.length && csv.startsWith('Supplier,Crop,Variety'));
  const empty = SL.orderSheet(need.rows.map(r => ({ ...r, short: 0 })), coverFor);
  check('with nothing short the sheet is empty and says so', empty.lines === 0 && empty.groups.length === 0 && SL.orderText(empty, {}).includes('Nothing is short.'));
  // inactive gardens ask for no seed
  const today = `${core.settings.year - 1}-12-14`, need0 = SL.required(eng, { today });
  const seedInOff = core.plantings.find(p => {
    const r = eng.calc(p);
    return r && r.b.active !== false && r.g && r.g.active !== false && !p.established && !(eng.failedOn && eng.failedOn(p))
      && String(p.date || '').slice(0, 4) === String(core.settings.year) && need0.rows.some(row => row.items.some(it => it.p.id === p.id));
  });
  const gOff = seedInOff && eng.calc(seedInOff).g;
  check('the plan has an active garden with plantings to sow for the inactive-garden check', !!gOff);
  if (gOff) {
    const planOff = { ...core, gardens: core.gardens.map(g => (g.id === gOff.id ? { ...g, active: false } : g)) };
    const planDropped = { ...planOff, plantings: core.plantings.filter(p => { const r = eng.calc(p); return !r || !r.g || r.g.id !== gOff.id; }) };
    const needOff = SL.required(E.create(planOff, Lib), { today }), needDropped = SL.required(E.create(planDropped, Lib), { today });
    const sum = (m, k) => m.rows.reduce((n, r) => n + r[k], 0);
    const hasOffItem = needOff.rows.some(r => r.items.some(it => it.r.g.id === gOff.id) || r.recorded.some(it => it.r.g.id === gOff.id));
    check('plantings in a switched-off garden are left out of required()', !hasOffItem && sum(needOff, 'toSow') < sum(need0, 'toSow') && sum(needOff, 'total') < sum(need0, 'total') && sum(needOff, 'plantings') < sum(need0, 'plantings') && JSON.stringify(needOff) === JSON.stringify(needDropped), { toSow0: sum(need0, 'toSow'), toSowOff: sum(needOff, 'toSow'), toSowDrop: sum(needDropped, 'toSow') });
    const vOnly = { id: 'v_t417_off', cropId: seedInOff.cropId, name: 'Test Off Garden Variety', supplier: "Johnny's", active: true };
    const pOnly = { ...seedInOff, id: 'p_t417_off', varietyId: vOnly.id, done: undefined, failed: undefined, established: undefined };
    const withOnly = { ...core, varieties: [...(core.varieties || []), vOnly], plantings: [...core.plantings, pOnly] };
    const withOnlyOff = { ...withOnly, gardens: core.gardens.map(g => (g.id === gOff.id ? { ...g, active: false } : g)) };
    const reqOn = SL.required(E.create(withOnly, Lib), { today }), reqOff = SL.required(E.create(withOnlyOff, Lib), { today });
    const sheetOff = SL.orderSheet(reqOff.rows.map(r => ({ ...r, short: r.toSow })), coverFor);
    check('a variety planted only in a switched-off garden asks for no seed and stays off the order sheet', reqOn.rows.some(r => r.variety && r.variety.id === vOnly.id) && !reqOff.rows.some(r => r.variety && r.variety.id === vOnly.id) && !sheetOff.groups.some(g => g.lines.some(l => l.variety.id === vOnly.id)));
  }
  // A grower buys whole packs. Only the printed weight can be rounded (#744).
  const gramOrder = (amount, supplierPacks) => SL.toCover(amount, 'g', { supplierPacks });
  const weighs = order => order.items.reduce((sum, item) => sum + item.n * item.pack.grams, 0);
  const quarter = { label: '1/4 oz', price: 2 };
  const eighth = { label: '1/8 oz', price: 1.25 };
  const byWeight = [[70.9, quarter, 11], [99.2, eighth, 28]];
  const ten = 10 * SL.sizeOf(quarter.label).grams;
  byWeight.push([ten - 0.000001, quarter, 10], [ten, quarter, 10], [ten + 0.000001, quarter, 11]);
  check('the fewest whole packs of one weight actually cover the order, even just across a boundary', byWeight.every(([amount, pack, count]) => {
    const order = gramOrder(amount, [pack]);
    return order.items[0].n === count && weighs(order) >= amount && near(order.total, weighs(order), 1e-14);
  }));
  const mixed = gramOrder(70.9, [quarter, eighth]);
  check('ten quarter ounces still need an eighth, cheaper than an eleventh quarter', mixed.items.length === 2 &&
    mixed.items[0].n === 10 && mixed.items[1].n === 1 && mixed.cost === 21.25 && near(mixed.total, weighs(mixed), 1e-14));
  const decimal = gramOrder(7.2, [{ grams: 1.2 }, { grams: 0.3 }]);
  check('six 1.2 g packs cover 7.2 g without a rounding surplus', decimal.items.length === 1 && decimal.items[0].n === 6 && decimal.total === 7.2);
  const sum = gramOrder(0.1 + 0.2, [{ grams: 0.1 }, { grams: 0.3 }]);
  check('a computed decimal target still prefers one pack to three', sum.items.length === 1 && sum.items[0].n === 1 && sum.items[0].pack.grams === 0.3);
  const close = gramOrder(1.004, [{ grams: 1.001 }, { grams: 1.004 }]);
  check('distinct supplier weights stay distinct even when printed alike', close.total === 1.004 && close.items[0].n === 1);
  const blend = gramOrder(12.08, [{ grams: 2 }, { grams: 3 }, { label: '1/4 oz' }]);
  check('two metric packs and a quarter ounce cover more closely than any pair of sizes', blend.items.length === 3 &&
    blend.total >= 12.08 && near(blend.total, 5 + SL.sizeOf(quarter.label).grams));
  const bulk = gramOrder(70.9, [{ grams: 1, price: 1 }, quarter]);
  check('the cheaper metric top-up beats a spare quarter ounce', bulk.cost === 21 && bulk.items.length === 2 && bulk.total >= 70.9);
  const sizes = [40, 60].map(seeds => ({ seeds }));
  check('unknown prices stay unknown when two different packs avoid surplus seed', [sizes, sizes.slice().reverse()].every(supplierPacks => {
    const order = SL.toCover(100, 'seeds', { supplierPacks });
    return order.total === 100 && order.cost === null && order.items.length === 2 && order.items.every(i => i.n === 1);
  }));
  const tied = SL.toCover(120, 'seeds', { supplierPacks: [{ seeds: 30 }, { seeds: 50 }, { seeds: 70 }] });
  check('an exact unpriced mix of two packs wins over four smaller packs', tied.total === 120 && tied.items.reduce((n, i) => n + i.n, 0) === 2);
  const pricedMix = SL.toCover(100, 'seeds', { supplierPacks: [{ seeds: 40, price: 2 }, { seeds: 60, price: 3 }] });
  const cheaper = SL.toCover(100, 'seeds', { supplierPacks: [{ seeds: 40, price: 1 }, { seeds: 60, price: 2.5 }] });
  check('priced packs minimize cost first, even when the cheaper order leaves seed over', pricedMix.cost === 5 && pricedMix.total === 100 &&
    cheaper.cost === 3 && cheaper.total === 120);
  // an unsized packet never outbids a sized pack that covers the shortfall
  const vBulk = { id: 'v_t417_bulk', name: 'Test Bulk', supplier: "Johnny's", supplierPacks: [{ label: 'Packet', price: 4.95 }, { label: '500 seeds', price: 12 }, { label: '5,000 seeds', price: 28 }] };
  const c1 = SL.toCover(250, 'seeds', vBulk), c2 = SL.toCover(4000, 'seeds', vBulk);
  check('a cheaper unsized packet does not hide sized packs that cover the shortfall', !!c1 && c1.how === 'sizes' && near(c1.cost, 12) && c1.total === 500 && c1.text === '1 × 500 seeds' && !!c2 && c2.how === 'sizes' && near(c2.cost, 28) && c2.total === 5000 && c2.text === '1 × 5,000 seeds', [c1 && [c1.how, c1.cost, c1.text], c2 && [c2.how, c2.cost, c2.text]]);
  const sheetBulk = SL.orderSheet([{ key: 'v:v_t417_bulk|seeds', crop: { id: 'c_t', name: 'Crop' }, variety: vBulk, unit: 'seeds', short: 4000, toSow: 4000, onHand: 0, onOrder: 0 }], coverFor);
  check('the order sheet keeps the sized pack and its cost when an unsized packet is listed beside it', sheetBulk.lines === 1 && sheetBulk.unpriced === 0 && near(sheetBulk.cost, 28) && sheetBulk.groups[0].lines[0].sized === true && sheetBulk.groups[0].lines[0].buy === 5000, [sheetBulk.cost, sheetBulk.unpriced]);
  const vUnpriced = { id: 'v_t417_unpriced', name: 'Test Unpriced', supplier: "Johnny's", supplierPacks: [{ label: 'Packet', price: 4.95 }, { label: '1,000 seeds' }] };
  const c3 = SL.toCover(250, 'seeds', vUnpriced);
  check('an unpriced sized pack still beats an unsized packet', !!c3 && c3.how === 'sizes' && c3.total === 1000 && c3.cost === null, c3 && [c3.how, c3.total, c3.cost]);
  const vUnsized = { id: 'v_t417_unsized', name: 'Test Unsized', supplier: "Johnny's", supplierPacks: [{ label: 'Packet', price: 5.5 }, { label: 'Packet', price: 3.95 }] };
  const c4 = SL.toCover(50, 'seeds', vUnsized), c4g = SL.toCover(10, 'g', vUnsized);
  const vWeightOnly = { id: 'v_t417_wt', name: 'Test Weight', supplier: "Johnny's", supplierPacks: [{ label: 'Packet', price: 4.25 }, { label: '1 oz', price: 18 }] };
  const c5 = SL.toCover(500, 'seeds', vWeightOnly);
  check('an unsized packet is still offered for seeds when no sized pack covers the shortfall, and never for grams', !!c4 && c4.how === 'unsized' && c4.packet && near(c4.packet.price, 3.95) && c4.cost === null && c4.text === 'packet, count not given' && c4g === null && !!c5 && c5.how === 'unsized' && c5.packet && near(c5.packet.price, 4.25), [c4 && c4.how, c4g, c5 && c5.how]);

  // ── #778 part 1: recorded sowing counted under the variety of the lots it used, not the planting's present name ──
  const invPath = [path.join(path.dirname(PLAN), 'inventory.json'), path.join(__dirname, 'farm/data/inventory.json')].find(p => fs.existsSync(p));
  const farmInv = core.seedInventory || (invPath ? JSON.parse(fs.readFileSync(invPath, 'utf8')) : SL.emptyInventory());
  const baseWithInv = { ...core, seedInventory: clone(farmInv) };
  const engInv = E.create(baseWithInv, Lib);
  const stock0 = SL.stock(farmInv);
  const seededOpen = baseWithInv.plantings.map(p => ({ p, s: SL.sowing(engInv, p) }))
    .filter(x => x.s && x.s.unit === 'seeds' && x.s.variety && !x.s.sown && !x.s.failed && x.s.planned && x.s.estimate > 1)
    .sort((a, b) => a.s.planned - b.s.planned);
  // Find two varieties of one crop with stock on hand where the first sowing draws part of its packet (on the made-up farm: 100 on hand, 80 sown, renamed to 1,000 on hand)
  const pair778 = (() => {
    for (const x of seededOpen) {
      const vA = x.s.variety;
      const hA = (stock0['v:' + vA.id + '|seeds'] || {}).onHand || 0;
      if (!(hA >= x.s.estimate && hA > 0)) continue;
      const peers = baseWithInv.varieties.filter(v => v.active !== false && !v.deleted && v.cropId === vA.cropId && v.id !== vA.id && ((stock0['v:' + v.id + '|seeds'] || {}).onHand || 0) > x.s.estimate);
      const vB = peers.find(v => stock0['v:' + v.id + '|seeds'].onHand === 1000) || peers[0];
      if (vB) return { x, vA, vB, hA, hB: stock0['v:' + vB.id + '|seeds'].onHand };
    }
    return null;
  })();
  check('#778: the farm has a seeded planting with stock on hand and a second variety of the same crop with stock on hand', !!pair778);
  if (pair778) {
    let seq = 0;
    const mkCtx = dayStr => ({ now: `${dayStr}T12:00:00.000Z`, uid: () => `s778-${++seq}`, year: +core.settings.year, name: '', today: dayStr });
    const { x, vA, vB, hA, hB } = pair778;
    const sowDay = E.d2s(x.s.planned), qty = x.s.estimate;
    const vC = baseWithInv.varieties.find(v => v.active !== false && !v.deleted && v.cropId === vA.cropId && v.id !== vA.id && v.id !== vB.id)
      || { id: 'v_778_third', cropId: vA.cropId, name: 'Third Lettuce', active: true };
    const base3 = baseWithInv.varieties.some(v => v.id === vC.id) ? baseWithInv : { ...baseWithInv, varieties: [...baseWithInv.varieties, vC] };
    const engBase3 = E.create(base3, Lib);
    const reqBefore = SL.required(engBase3, { today: sowDay });
    const rowOfKey = (req, vid, u = 'seeds') => req.rows.find(r => r.key === `v:${vid}|${u}`) || { plantings: 0, waiting: 0, total: 0, planned: 0, toSow: 0, used: 0 };
    const bA = rowOfKey(reqBefore, vA.id), bB = rowOfKey(reqBefore, vB.id);

    // 1. Record sowing on vA, then rename planting to vB: seed used stays on vA, planned & plantings move to vB, lots untouched
    const rec = SL.recordSowing(engBase3, base3.seedInventory, x.p, { date: sowDay, quantity: qty }, mkCtx(sowDay));
    const renamedPlan = {
      ...base3,
      plantings: base3.plantings.map(p => (p.id === x.p.id ? { ...rec.planting, varietyId: vB.id } : p)),
      seedInventory: rec.inventory
    };
    const engRen = E.create(renamedPlan, Lib);
    const reqRen = SL.required(engRen, { today: sowDay });
    const rA = rowOfKey(reqRen, vA.id), rB = rowOfKey(reqRen, vB.id);
    const stRen = SL.stock(renamedPlan.seedInventory);
    const usedA = rA.total - rA.toSow, usedB = rB.total - rB.toSow;
    check('#778: renaming a sown planting leaves recorded seed use on the packet variety and moves only planned figures to the new name',
      near(usedA, qty) && near(usedB, 0) && near(rA.used, qty) && near(rB.used, 0)
      && near(rA.toSow, bA.toSow - qty) && near(rA.total, bA.toSow) && near(rA.planned, bA.planned - qty) && rA.plantings === bA.plantings - 1
      && near(rB.toSow, bB.toSow) && near(rB.total, bB.toSow) && near(rB.planned, bB.planned + qty) && rB.plantings === bB.plantings + 1
      && stRen['v:' + vA.id + '|seeds'].onHand === hA - qty && stRen['v:' + vB.id + '|seeds'].onHand === hB,
      { usedA, usedB, qty, hA, hB, rA: [rA.total, rA.toSow, rA.planned, rA.plantings], rB: [rB.total, rB.toSow, rB.planned, rB.plantings] });

    // Reload / backup round-trip (pack/unpack and split/join) preserves the packet attribution
    const backupRound = IO.split(IO.join(renamedPlan, {})).core;
    const reqReload = SL.required(E.create(backupRound, Lib), { today: sowDay });
    const compactRound = { ...IO.unpack(IO.pack(renamedPlan)), seedInventory: clone(renamedPlan.seedInventory) };
    const reqCompact = SL.required(E.create(compactRound, Lib), { today: sowDay });
    check('#778: reload and backup restore keep recorded seed use on the packet variety',
      near(rowOfKey(reqReload, vA.id).total - rowOfKey(reqReload, vA.id).toSow, qty)
      && near(rowOfKey(reqReload, vB.id).total - rowOfKey(reqReload, vB.id).toSow, 0)
      && near(rowOfKey(reqCompact, vA.id).total - rowOfKey(reqCompact, vA.id).toSow, qty)
      && near(rowOfKey(reqCompact, vB.id).total - rowOfKey(reqCompact, vB.id).toSow, 0));

    // Order list and shortFor follow required() and the actual stock left on each variety
    const nextA = seededOpen.find(y => y.p.id !== x.p.id && y.s.variety.id === vA.id);
    const nextB = seededOpen.find(y => y.s.variety.id === vB.id);
    if (nextA && nextB) {
      const tightLots = [
        ...renamedPlan.seedInventory.lots.filter(l => l.key !== 'v:' + vB.id),
        { id: 'lot_778_tightB', key: 'v:' + vB.id, unit: 'seeds', quantity: nextB.s.estimate, usable: true, status: 'usable' }
      ];
      const tightInv = { ...renamedPlan.seedInventory, lots: tightLots };
      const tightPlan = { ...renamedPlan, seedInventory: tightInv };
      const tightEng = E.create(tightPlan, Lib);
      const shortA = SL.shortFor(tightEng, tightInv, nextA.p, { today: E.d2s(E.addDays(nextA.s.planned, -7)) });
      const shortB = SL.shortFor(tightEng, tightInv, nextB.p, { today: E.d2s(E.addDays(nextB.s.planned, -7)) });
      const orderRows = SL.required(tightEng, { today: sowDay }).rows.map(r => {
        const sk = (r.variety ? 'v:' + r.variety.id : 'c:' + r.crop.id) + '|' + SL.stockUnit(r.unit);
        const s = SL.stock(tightInv)[sk] || { onHand: 0, onOrder: 0 };
        return { ...r, onHand: s.onHand, onOrder: s.onOrder, short: Math.max(0, Math.ceil(r.toSow - s.onHand - s.onOrder)) };
      });
      const rOrderA = orderRows.find(r => r.variety && r.variety.id === vA.id);
      const rOrderB = orderRows.find(r => r.variety && r.variety.id === vB.id);
      check('#778: shortFor and the order list reflect the packet actually drawn from, not the renamed planting',
        !!shortA && shortA.short === Math.max(0, nextA.s.estimate - (hA - qty))
        && shortB === null
        && !!rOrderA && rOrderA.short === Math.max(0, (bA.toSow - qty) - (hA - qty))
        && !!rOrderB && rOrderB.short === Math.max(0, bB.toSow - nextB.s.estimate),
        { shortA, shortB });
    }

    // Take-back after rename returns seed to the original packet lot once
    const back1 = SL.takeBackSowing(engRen, renamedPlan.seedInventory, engRen.planting(x.p.id), mkCtx(sowDay));
    const stBack = SL.stock(back1.inventory);
    let secondThrew = false;
    try { SL.takeBackSowing(E.create({ ...renamedPlan, plantings: renamedPlan.plantings.map(p => (p.id === x.p.id ? back1.planting : p)), seedInventory: back1.inventory }, Lib), back1.inventory, back1.planting, mkCtx(sowDay)); }
    catch (_) { secondThrew = true; }
    check('#778: taking the sowing back after a variety rename returns seed to the original lot once',
      back1.returned === qty && back1.lost === 0 && stBack['v:' + vA.id + '|seeds'].onHand === hA && stBack['v:' + vB.id + '|seeds'].onHand === hB && secondThrew);

    // 2. Sowing drawn from lots of two varieties (including a variety with zero current plantings) splits across both
    let splitInv = SL.emptyInventory();
    splitInv = SL.addLot(splitInv, { key: 'v:' + vA.id, unit: 'seeds', quantity: 30, status: 'usable', year: 2025 }, mkCtx(sowDay));
    splitInv = SL.addLot(splitInv, { key: 'v:' + vC.id, unit: 'seeds', quantity: 100, status: 'usable', year: 2026 }, mkCtx(sowDay));
    const lotSplitA = splitInv.lots[0].id, lotSplitC = splitInv.lots[1].id;
    const soloBase = { ...base3, plantings: [x.p], seedInventory: splitInv };
    const splitSownP = {
      ...x.p,
      varietyId: vB.id,
      done: { [x.s.kind]: sowDay },
      workflow: {
        history: [{ action: 'complete', date: sowDay, note: '', at: `${sowDay}T12:00:00.000Z`, kind: x.s.kind, previousActual: null, sowingReview: { v: 1, batchId: 'b-split', unit: 'seeds' } }],
        seedUse: [
          { lotId: lotSplitA, quantity: 30, unit: 'seeds', date: sowDay, batchId: 'b-split', source: 'sowing' },
          { lotId: lotSplitC, quantity: 50, unit: 'seeds', date: sowDay, batchId: 'b-split', source: 'sowing' }
        ]
      }
    };
    const reqSplit = SL.required(E.create({ ...soloBase, plantings: [splitSownP] }, Lib), { today: sowDay });
    check('#778: a sowing drawn from lots of two varieties splits recorded use across those two varieties even when neither has current plantings',
      near(rowOfKey(reqSplit, vA.id).total, 30) && rowOfKey(reqSplit, vA.id).plantings === 0 && rowOfKey(reqSplit, vA.id).planned === 0
      && near(rowOfKey(reqSplit, vC.id).total, 50) && rowOfKey(reqSplit, vC.id).plantings === 0 && rowOfKey(reqSplit, vC.id).planned === 0
      && near(rowOfKey(reqSplit, vB.id).total, 0) && rowOfKey(reqSplit, vB.id).plantings === 1 && near(rowOfKey(reqSplit, vB.id).planned, qty),
      reqSplit.rows.map(r => [r.key, r.total, r.planned, r.plantings]));

    // 3. Mixed tracked and untracked lines: both stay with the variety that was sown; without the name a line keeps (an older record), what no
    // lot covered is counted as the planting is called now
    const unnamed = q => ({ ...q, workflow: { ...q.workflow, seedUse: q.workflow.seedUse.map(({ key, ...u }) => u) } });
    const recPart = SL.recordSowing(E.create(soloBase, Lib), splitInv, x.p, { date: sowDay, quantity: 80 }, mkCtx(sowDay));
    const mixedPlan = { ...soloBase, plantings: [{ ...recPart.planting, varietyId: vB.id }], seedInventory: recPart.inventory };
    const reqMixed = SL.required(E.create(mixedPlan, Lib), { today: sowDay }), reqMixedOld = SL.required(E.create({ ...mixedPlan, plantings: mixedPlan.plantings.map(unnamed) }, Lib), { today: sowDay });
    check('#778: seed no lot covered stays with the variety it was sown as; an older record of it, which names none, is counted on the present variety',
      recPart.used.length === 1 && recPart.used[0].quantity === 30 && recPart.untracked === 50
      && near(rowOfKey(reqMixed, vA.id).total, 80) && near(rowOfKey(reqMixed, vB.id).total, 0)
      && near(rowOfKey(reqMixedOld, vA.id).total, 30) && near(rowOfKey(reqMixedOld, vB.id).total, 50),
      [reqMixed, reqMixedOld].map(q => q.rows.map(r => [r.key, r.total, r.planned])));

    // 4. Deleted lot: soft-deleted lot still naming its variety uses that variety; missing/unkeyed lot, untracked or old record stays on present variety
    const usedLotId = rec.used[0].lotId;
    const softDeletedInv = SL.deleteLot(renamedPlan.seedInventory, usedLotId, mkCtx(sowDay));
    const reqSoftDel = SL.required(E.create({ ...soloBase, plantings: [{ ...unnamed(rec.planting), varietyId: vB.id }], seedInventory: softDeletedInv }, Lib), { today: sowDay });
    const purgedInv = { ...softDeletedInv, lots: softDeletedInv.lots.filter(l => l.id !== usedLotId) };
    const reqPurged = SL.required(E.create({ ...soloBase, plantings: [{ ...unnamed(rec.planting), varietyId: vB.id }], seedInventory: purgedInv }, Lib), { today: sowDay });
    const oldOnlyP = { ...x.p, varietyId: vB.id, done: { [x.s.kind]: sowDay } };
    const reqOld = SL.required(E.create({ ...soloBase, plantings: [oldOnlyP] }, Lib), { today: sowDay });
    check('#778: a deleted lot that still names its variety is counted there; a purged lot or older record without lot evidence stays on the present variety',
      near(rowOfKey(reqSoftDel, vA.id).total, qty) && near(rowOfKey(reqSoftDel, vB.id).total, 0)
      && near(rowOfKey(reqPurged, vA.id).total, 0) && near(rowOfKey(reqPurged, vB.id).total, qty)
      && near(rowOfKey(reqOld, vA.id).total, 0) && near(rowOfKey(reqOld, vB.id).total, qty),
      { softDel: [rowOfKey(reqSoftDel, vA.id).total, rowOfKey(reqSoftDel, vB.id).total], purged: [rowOfKey(reqPurged, vA.id).total, rowOfKey(reqPurged, vB.id).total] });

    // 5. Grams: broadcast live-tray sowing in grams keeps gram attribution on the lot's variety after rename
    const rackBed = base3.beds.find(b => engBase3.isRack(b) && b.active !== false);
    const microCrop = engBase3.crops().find(c => c.micro);
    if (rackBed && microCrop) {
      const mv1 = { id: 'v_778_mg1', cropId: microCrop.id, name: 'Micro One', active: true };
      const mv2 = { id: 'v_778_mg2', cropId: microCrop.id, name: 'Micro Two', active: true };
      let gInv = SL.emptyInventory();
      gInv = SL.addLot(gInv, { key: 'v:' + mv1.id, unit: 'g', quantity: 25, status: 'usable', year: 2026 }, mkCtx(sowDay));
      const gCrop = { ...microCrop, seedG: 6.5, liveSow: { how: 'open' } };
      const gP = { id: 'p_778_mg', bedId: rackBed.id, cropId: microCrop.id, varietyId: mv1.id, date: `${core.settings.year}-04-05`, trays: 2, liveTray: { planId: 'tp_778', key: 'k', ready: `${core.settings.year}-04-19` } };
      const gPlan0 = { ...base3, crops: [...(base3.crops || []).filter(c => c.id !== microCrop.id), gCrop], varieties: [...base3.varieties, mv1, mv2], plantings: [gP], seedInventory: gInv };
      const gRec = SL.recordSowing(E.create(gPlan0, Lib), gInv, gP, { date: `${core.settings.year}-04-05`, quantity: 12.4 }, mkCtx(`${core.settings.year}-04-05`));
      const gPlanRen = { ...gPlan0, plantings: [{ ...gRec.planting, varietyId: mv2.id }], seedInventory: gRec.inventory };
      const reqG = SL.required(E.create(gPlanRen, Lib), { today: `${core.settings.year}-04-05` });
      check('#778: gram sowings count recorded weight under the lot variety after rename',
        near(rowOfKey(reqG, mv1.id, 'g').total, 12.4) && near(rowOfKey(reqG, mv2.id, 'g').total, 0) && near(SL.stock(gRec.inventory)['v:' + mv1.id + '|g'].onHand, 12.6));

      // A use recorded in seeds from a micro variety's lot stays in seeds even if that lot's crop is later set to open trays (grams) and the planting moved to another cell-sown crop
      const microCropB = engBase3.crops().find(c => c.micro && c.id !== microCrop.id) || { ...microCrop, id: 'crop_778_mgb', name: 'Micro B' };
      const mvCellA = { id: 'v_778_mca', cropId: microCrop.id, name: 'Micro Cell A', active: true };
      const mvCellB = { id: 'v_778_mcb', cropId: microCropB.id, name: 'Micro Cell B', active: true };
      let cellInv = SL.emptyInventory();
      cellInv = SL.addLot(cellInv, { key: 'v:' + mvCellA.id, unit: 'seeds', quantity: 500, status: 'usable', year: 2026 }, mkCtx(sowDay));
      const cA0 = { ...microCrop, liveSow: { how: 'cells', tray: 128, spc: 1 } };
      const cB0 = { ...microCropB, liveSow: { how: 'cells', tray: 128, spc: 1 } };
      const cellP0 = { id: 'p_778_mc', bedId: rackBed.id, cropId: microCrop.id, varietyId: mvCellA.id, date: `${core.settings.year}-04-05`, trays: 2, liveTray: { planId: 'tp_778c', key: 'kc', ready: `${core.settings.year}-04-19` } };
      const cellPlan0 = { ...base3, crops: [...(base3.crops || []).filter(c => c.id !== microCrop.id && c.id !== microCropB.id), cA0, cB0], varieties: [...base3.varieties, mvCellA, mvCellB], plantings: [cellP0], seedInventory: cellInv };
      const cellRec = SL.recordSowing(E.create(cellPlan0, Lib), cellInv, cellP0, { date: `${core.settings.year}-04-05`, quantity: 200 }, mkCtx(`${core.settings.year}-04-05`));
      const cAOpen = { ...microCrop, seedG: 6.5, liveSow: { how: 'open' } };
      const cellPlanSwitched = {
        ...cellPlan0,
        crops: [...(base3.crops || []).filter(c => c.id !== microCrop.id && c.id !== microCropB.id), cAOpen, cB0],
        plantings: [{ ...cellRec.planting, cropId: microCropB.id, varietyId: mvCellB.id }],
        seedInventory: cellRec.inventory
      };
      const reqCellSwitched = SL.required(E.create(cellPlanSwitched, Lib), { today: `${core.settings.year}-04-05` });
      check('#778: a seeds-recorded lot whose crop later counts in grams stays on a seeds row and never adds seed counts to a grams row',
        near(rowOfKey(reqCellSwitched, mvCellA.id, 'seeds').total, 200) && near(rowOfKey(reqCellSwitched, mvCellA.id, 'seeds').used, 200)
        && near(rowOfKey(reqCellSwitched, mvCellA.id, 'g').total, 0) && near(rowOfKey(reqCellSwitched, mvCellB.id, 'seeds').total, 0),
        reqCellSwitched.rows.map(r => [r.key, r.unit, r.total, r.used]));
    }

    // 6. Two-device merge: one device records sowing from vA, the other renames planting to vB; merged plan attributes used seed to vA
    const M = require(path.join(APP, 'js/merge.js'));
    const dev1 = { ...base3, plantings: base3.plantings.map(p => (p.id === x.p.id ? rec.planting : p)), seedInventory: rec.inventory };
    const dev2 = { ...base3, plantings: base3.plantings.map(p => (p.id === x.p.id ? { ...p, varietyId: vB.id } : p)) };
    const joined = M.merge(base3, dev1, dev2);
    const reqJoined = SL.required(E.create(joined.plan, Lib), { today: sowDay });
    check('#778: two-device merge of a recorded sowing and a variety rename keeps seed use on the sown packet variety',
      joined.ok && joined.plan.plantings.find(p => p.id === x.p.id).varietyId === vB.id
      && near(rowOfKey(reqJoined, vA.id).total - rowOfKey(reqJoined, vA.id).toSow, qty)
      && near(rowOfKey(reqJoined, vB.id).total - rowOfKey(reqJoined, vB.id).toSow, 0));

    // ── part 2: which packets a sowing was sown from, and putting that right ──
    const held = (inv, v) => (SL.stock(inv)['v:' + v.id + '|seeds'] || { onHand: 0 }).onHand, own = plan => plan.plantings.find(p => p.id === x.p.id);
    const withP = (plan, p, inv) => ({ ...plan, plantings: plan.plantings.map(q => (q.id === p.id ? p : q)), seedInventory: inv || plan.seedInventory });
    const correct = (plan, day = sowDay) => { const r = SL.correctSowing(E.create(plan, Lib), plan.seedInventory, own(plan), mkCtx(day)); return { ...r, plan: withP(plan, r.planting, r.inventory) }; };
    const back = plan => { const r = SL.takeBackSowing(E.create(plan, Lib), plan.seedInventory, own(plan), mkCtx(sowDay)); return withP(plan, r.planting, r.inventory); };
    const usedOn = (plan, v) => { const r = rowOfKey(SL.required(E.create(plan, Lib), { today: sowDay }), v.id); return r.total - r.toSow; };
    const from = plan => SL.sownFrom(E.create(plan, Lib), plan.seedInventory, own(plan)).map(r => [r.variety && r.variety.id, r.quantity, r.lots.length]);
    const agreed = withP(base3, rec.planting, rec.inventory);
    check('#778: a sowing names the packet it came from, and only one renamed since is offered to be put right',
      JSON.stringify(from(agreed)) === JSON.stringify([[vA.id, qty, rec.used.length]]) && JSON.stringify(from(renamedPlan)) === JSON.stringify([[vA.id, qty, rec.used.length]])
      && !SL.sownElse(E.create(agreed, Lib), agreed.seedInventory, own(agreed)) && SL.sownElse(engRen, renamedPlan.seedInventory, own(renamedPlan))
      && !SL.sownElse(engRen, renamedPlan.seedInventory, { ...own(renamedPlan), varietyId: null }), [from(agreed), from(renamedPlan)]);

    const fixed = correct(renamedPlan), undone = back(fixed.plan);
    check('#778: putting it right returns the seed to the first packet and takes it off the second, once: 100 and 920 of 100 and 1,000',
      held(fixed.plan.seedInventory, vA) === hA && held(fixed.plan.seedInventory, vB) === hB - qty && usedOn(fixed.plan, vA) === 0 && usedOn(fixed.plan, vB) === qty
      && fixed.returned === qty && fixed.lost === 0 && fixed.untracked === 0 && JSON.stringify(from(fixed.plan)) === JSON.stringify([[vB.id, qty, fixed.used.length]]),
      { A: held(fixed.plan.seedInventory, vA), B: held(fixed.plan.seedInventory, vB), used: [usedOn(fixed.plan, vA), usedOn(fixed.plan, vB)] });
    check('#778: the sowing keeps its day, its plan and its place in the trays when its packet is put right',
      own(fixed.plan).done[x.s.kind] === sowDay && own(fixed.plan).date === own(renamedPlan).date
      && ['date', 'note', 'planned', 'traySlot', 'follow'].every(k => JSON.stringify(own(fixed.plan).workflow.history.at(-1)[k]) === JSON.stringify(own(renamedPlan).workflow.history.at(-1)[k])));
    check('#778: taken back after that, the seed returns to the second packet and to no other',
      held(undone.seedInventory, vA) === hA && held(undone.seedInventory, vB) === hB && !own(undone).done && !(own(undone).workflow.seedUse || []).length);
    const refused = (plan, p) => { try { SL.correctSowing(E.create(plan, Lib), plan.seedInventory, p || own(plan), mkCtx(sowDay)); return ''; } catch (error) { return error.message; } };
    const more = SL.sowAgain(E.create(agreed, Lib), agreed.seedInventory, own(agreed), { date: sowDay, quantity: 5 }, mkCtx(sowDay));
    check('#778: nothing is put right where the packet agrees, where none is recorded, twice, or while more was sown after it',
      !!refused(agreed) && !!refused(base3) && !!refused(fixed.plan) && /Take that back first/.test(refused(withP(agreed, { ...more.planting, varietyId: vB.id }, more.inventory))));

    // the packet it came off is gone, and the other holds too little: nothing goes below zero, and both are said
    const shortB = { ...softDeletedInv, lots: softDeletedInv.lots.map(l => (l.key === 'v:' + vB.id ? { ...l, quantity: 0 } : l)) };
    const slim = correct({ ...renamedPlan, seedInventory: SL.addLot(shortB, { key: 'v:' + vB.id, unit: 'seeds', quantity: 25, status: 'usable', year: 2026 }, mkCtx(sowDay)) });
    check('#778: seed of a deleted packet is said as lost, and what the other has too little of is recorded without a lot',
      slim.lost === qty && slim.returned === 0 && slim.untracked === qty - 25 && held(slim.plan.seedInventory, vB) === 0 && usedOn(slim.plan, vB) === qty && usedOn(slim.plan, vA) === 0
      && slim.plan.seedInventory.lots.every(l => l.quantity >= 0), { lost: slim.lost, untracked: slim.untracked });
    const mixedFix = correct({ ...mixedPlan, seedInventory: SL.addLot(mixedPlan.seedInventory, { key: 'v:' + vB.id, unit: 'seeds', quantity: 200, status: 'usable', year: 2026 }, mkCtx(sowDay)) });
    check('#778: a sowing partly off a packet is put right whole: 30 go back, and all 80 come off the other',
      mixedFix.returned === 30 && mixedFix.lost === 0 && held(mixedFix.plan.seedInventory, vA) === 30 && held(mixedFix.plan.seedInventory, vB) === 120 && usedOn(mixedFix.plan, vB) === 80);

    const refiled = { ...agreed, seedInventory: SL.moveLot(agreed.seedInventory, rec.used[0].lotId, { key: 'v:' + vC.id }, mkCtx(sowDay)) };
    check('#778: a packet found under the wrong name and refiled takes the sowing it gave along', usedOn(refiled, vA) === 0 && usedOn(refiled, vC) === qty && from(refiled)[0][0] === vC.id, from(refiled));

    const again = IO.split(IO.join(fixed.plan, {})).core;
    check('#778: a sowing put right reads the same from a backup', usedOn(again, vB) === qty && usedOn(again, vA) === 0 && held(again.seedInventory, vA) === hA && held(back(again).seedInventory, vB) === hB);

    // two devices: the correction on one; on the other a note, the sowing taken back, or the same correction
    const noted = withP(renamedPlan, { ...own(renamedPlan), note: 'thin stand' }), cleared = back(renamedPlan), twin = correct(renamedPlan);
    const j = [[fixed.plan, noted], [noted, fixed.plan], [fixed.plan, cleared], [cleared, fixed.plan], [fixed.plan, twin.plan]].map(([m, t]) => M.merge(renamedPlan, m, t));
    const stands = (r, put) => r.ok && held(r.plan.seedInventory, vA) === hA && held(r.plan.seedInventory, vB) === (put ? hB - qty : hB) && usedOn(r.plan, vB) === (put ? qty : 0) && !!(own(r.plan).done || {})[x.s.kind] === put;
    check('#778: two devices: a packet put right on one is kept beside a note on the other; against a sowing taken back the cloud’s stands; put right on both, it counts once',
      stands(j[0], true) && own(j[0].plan).note === 'thin stand' && stands(j[1], true) && own(j[1].plan).note === 'thin stand' && stands(j[2], false) && stands(j[3], true) && stands(j[4], true),
      j.map(r => [r.ok, r.why, r.ok && held(r.plan.seedInventory, vA), r.ok && held(r.plan.seedInventory, vB)]));

    // a transplant sown and hardened off late, its packet put right after: each push is taken back as if it had not been
    const Week = require(path.join(APP, 'js/week.js')), plusDays = (d, n) => E.d2s(E.addDays(E.s2d(d), n));
    const jobs = (plan, list) => list.reduce((pl, [act, kind, late]) => {
      const e = E.create(pl, Lib), p = own(pl), st = Week.step(e, p, kind), day = act === 'record' ? plusDays(E.d2s(st.planned), late) : sowDay, ctx = mkCtx(act === 'record' ? day : `${core.settings.year}-12-01`);
      const r = act === 'fix' ? SL.correctSowing(e, pl.seedInventory, p, ctx) : act === 'record' ? Week.record(e, pl.seedInventory, p, kind, { date: day }, ctx) : Week.takeBack(e, pl.seedInventory, p, kind, ctx);
      return withP(pl, act === 'record' && kind === 'sow' ? { ...r.planting, varietyId: vB.id } : r.planting, r.inventory);
    }, plan);
    const hardens = !!Week.step(engBase3, x.p, 'harden'), late = [['record', 'sow', 3], ['record', 'harden', 2]], dates = list => own(jobs(base3, list)).date;
    check('#778: the farm’s planting is hardened off, for the check of late work', hardens);
    if (hardens) check('#778: late work keeps its pushes when the packet is put right: hardening off taken back gives its days back, then the sowing its own',
      dates([...late, ['fix', 'sow']]) === dates(late) && dates([...late, ['fix', 'sow'], ['back', 'harden']]) === dates([...late, ['back', 'harden']]) && dates([...late, ['fix', 'sow'], ['back', 'harden']]) === plusDays(x.p.date, 3)
      && dates([...late, ['fix', 'sow'], ['back', 'harden'], ['back', 'sow']]) === x.p.date,
      [dates(late), dates([...late, ['fix', 'sow'], ['back', 'harden']]), dates([...late, ['back', 'harden']])]);

    // a packet put right moves nothing: where the planting stands and when is joined as if it had not been
    const otherBed = base3.beds.find(b => b.id !== x.p.bedId && b.active !== false && engBase3.isSoilBed(b)).id, moveTo = (plan, change) => withP(plan, { ...own(plan), ...change });
    const kept = (r, change) => r.ok && Object.keys(change).every(k => own(r.plan)[k] === change[k]) && !r.report.items.length;
    const there = { bedId: otherBed, date: plusDays(x.p.date, 7) }, moved = moveTo(renamedPlan, there), k = [[fixed.plan, moved], [moved, fixed.plan]].map(([m, t]) => M.merge(renamedPlan, m, t));
    check('#778: two devices: a packet put right on one, the planting moved to another bed and day on the other: both stand, whichever was sent first',
      k.every(r => stands(r, true) && kept(r, there)), k.map(r => [r.ok, r.why, r.ok && [own(r.plan).bedId, own(r.plan).date], r.report]));
    const pushed = jobs(base3, [['record', 'sow', 3]]), since = moveTo(pushed, { date: plusDays(x.p.date, 10) }), here = { date: plusDays(x.p.date, 20) }, sent = jobs(since, [['fix', 'sow']]), both = jobs(pushed, [['fix', 'sow']]);
    const l = [M.merge(since, moveTo(sent, here), moveTo(sent, { note: 't' })), M.merge(base3, moveTo(both, here), both)];
    check('#778: a late sowing’s packet put right and sent, its answer lost, then the day moved here: the day set here stands',
      own(pushed).date === plusDays(x.p.date, 3) && l.every(r => kept(r, here)), l.map(r => [r.ok, r.why, r.ok && own(r.plan).date, r.report]));
    const there20 = { bedId: otherBed, ...here }, apart = moveTo(pushed, there20), o = [[both, apart], [apart, both]].map(([m, t]) => M.merge(base3, m, t));
    check('#778: a late sowing sent, its answer lost: its packet put right on one device and the planting moved on the other both stand, whichever was sent first',
      o.every(r => stands(r, true) && kept(r, there20)), o.map(r => [r.ok, r.why, r.ok && [own(r.plan).bedId, own(r.plan).date], r.report]));
    const undoneLate = jobs(pushed, [['back', 'sow']]), q = [[undoneLate, both], [both, undoneLate]].map(([m, t]) => M.merge(pushed, m, t));
    check('#778: a late sowing taken back on one device, its packet put right on the other: the cloud’s stands, with the day that goes with it',
      stands(q[0], true) && own(q[0].plan).date === plusDays(x.p.date, 3) && stands(q[1], false) && own(q[1].plan).date === x.p.date, q.map(r => [r.ok, r.why, r.ok && [own(r.plan).done, own(r.plan).date], r.report]));
  }
}

// ── #435: live-tray prices match Forecast, Clear pattern keeps ground-hold without altering Forecast total ──
{
  const microBatchCrop = eng.crops().find(c => {
    if (!c.micro) return false;
    const rackP = core.plantings.filter(p => p.cropId === c.id && eng.isRack(eng.bedOf(p.bedId)) && p.price != null && +p.price !== +c.price);
    return rackP.length > 0 && new Set(rackP.map(p => +p.price)).size === 1;
  });
  check('the plan has a micro crop whose live-tray price differs from its stub crop price', !!microBatchCrop);
  if (microBatchCrop) {
    const hc = eng.harvestFor(microBatchCrop.id);
    const fRow = model0.rows.find(r => r.cropId === microBatchCrop.id && r.total > 0);
    const fPrice = fRow ? fRow.worth / fRow.total : null;
    check('harvestFor shows the live-tray price rather than the stub crop price and marks it priced', !!hc.trayPrice && hc.trayPrice.allOwn === true && fPrice != null && near(hc.price.fallback, fPrice) && near(hc.price.value, fPrice) && hc.open.price === false, { fallback: hc.price.fallback, fPrice, trayPrice: hc.trayPrice });

    const zeroCore = { ...core, crops: [...(core.crops || []).filter(c => c.id !== microBatchCrop.id), { ...microBatchCrop, price: 0 }] };
    const hcPaidZero = E.create(zeroCore, Lib).harvestFor(microBatchCrop.id);
    check('a micro crop with crop.price = 0 and paid tray batches does not count as missing a price', hcPaidZero.open.price === false && near(hcPaidZero.price.fallback, fPrice), hcPaidZero.open);

    const zeroAll = { ...zeroCore, liveTrayPlans: [], plantings: zeroCore.plantings.map(p => (p.cropId === microBatchCrop.id ? { ...p, price: 0 } : p)) };
    const hcZeroAll = E.create(zeroAll, Lib).harvestFor(microBatchCrop.id);
    check('a micro crop with 0 on both crop record and tray batches still waits on a price', hcZeroAll.open.price === true && hcZeroAll.price.fallback === 0, hcZeroAll.open);

    const onlyPlanRow = {
      ...core,
      crops: [...(core.crops || []).filter(c => c.id !== microBatchCrop.id), { ...microBatchCrop, price: 2 }],
      plantings: core.plantings.filter(p => p.cropId !== microBatchCrop.id),
      liveTrayPlans: [{ id: 'tp_435_test', year: core.settings.year, rows: [{ id: 'r_435_1', cropId: microBatchCrop.id, days: 21, price: 26, spring: 1, summer: 1, fall: 1 }] }]
    };
    const hcPlan = E.create(onlyPlanRow, Lib).harvestFor(microBatchCrop.id);
    check('a micro crop with a liveTrayPlans row and zero batches reads the demand plan price', hcPlan.price.fallback === 26 && hcPlan.trayPrice.prices.length === 1 && hcPlan.trayPrice.prices[0] === 26 && hcPlan.open.price === false, hcPlan.trayPrice);

    const noBatches = { ...core, plantings: core.plantings.filter(p => p.cropId !== microBatchCrop.id), liveTrayPlans: [] };
    const hcPlain = E.create(noBatches, Lib).harvestFor(microBatchCrop.id);
    check('a micro crop with neither batches nor demand plan rows keeps its own crop price untouched', near(hcPlain.price.fallback, +microBatchCrop.price || 0) && hcPlain.trayPrice.prices.length === 0, hcPlain.trayPrice);

    const firstRackIdx = core.plantings.findIndex(p => p.cropId === microBatchCrop.id && eng.isRack(eng.bedOf(p.bedId)));
    const secondRackIdx = core.plantings.findIndex((p, i) => i > firstRackIdx && p.cropId === microBatchCrop.id && eng.isRack(eng.bedOf(p.bedId)));
    if (firstRackIdx >= 0 && secondRackIdx >= 0) {
      const mixedPlantings = core.plantings.map((p, i) => (i === firstRackIdx ? { ...p, price: 18 } : i === secondRackIdx ? { ...p, price: 24 } : p));
      const hcMixed = E.create({ ...core, plantings: mixedPlantings }, Lib).harvestFor(microBatchCrop.id);
      check('mixed batch prices surface both prices with single null and open.price false', hcMixed.trayPrice.single === null && hcMixed.trayPrice.prices.includes(18) && hcMixed.trayPrice.prices.includes(24) && hcMixed.open.price === false, hcMixed.trayPrice);
    }
  }

  const clearMod = listed({ sell: { [sub.cropId]: { pattern: 'once', days: 3 } } });
  const rClear = clearMod.calc(clearMod.planting(sub.id));
  const fClear = F.build(clearMod);
  const clearRow = fClear.rows.find(r => r.cropId === sub.cropId && r.unit === y0.unit);
  const clearEntry = clearRow && clearRow.plantings.find(x => x.p.id === sub.id);
  const clearDayIdx = Math.round(E.dayDiff(rClear.first, new Date(fClear.year, 0, 1)));
  check('a Clear crop with 3 ground-hold days puts 100% of its harvest on r.first while holding the bed 3 days + turnover',
    rClear.harvestDays === 3 &&
    E.dayDiff(clearMod.occupancyThrough(clearMod.planting(sub.id), rClear), rClear.first) === 2 + clearMod.turnoverFor(clearMod.planting(sub.id)) &&
    !!clearEntry && clearEntry.pattern === 'once' && near(clearEntry.out[0], clearEntry.units) && clearRow.picked[clearDayIdx] >= clearEntry.units - 1e-6,
    { harvestDays: rClear.harvestDays, pattern: clearEntry && clearEntry.pattern });
}

finished = true;
