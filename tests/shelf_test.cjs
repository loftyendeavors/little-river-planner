'use strict';
// The shelf's offer (js/swap.js: offers, shelf, standsIn): which seed already on hand could cover a variety that is short, best first.
// Full cover before partial, then nearest in days to harvest, then name; the units must match; nothing on the shelf, nothing offered;
// looking changes nothing. The subject is found on the plan given: nothing here names a variety or a number of any plan.
// usage: node shelf_test.cjs <app-dir> <plan.json (backup or shipped)>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2);
const req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), SL = req('seedlib.js'), W = req('swap.js');
const results = [], fail = [];
let finished = false;
process.on('exit', () => { console.log(results.join('\n')); console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail, finished })); });
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined && (!ok || process.env.VERBOSE) ? ' ' + JSON.stringify(detail).slice(0, 800) : ''}`); if (!ok) fail.push(name); };

// ── the ranking, on made-up candidates ──
const need = { short: 30, unit: 'seeds', days: 50 };
const cand = (id, name, have, days, unit = 'seeds') => ({ id, name, unit, have, days });
const ids = list => list.map(o => o.id).join(',');
check('a variety that covers the whole shortfall comes before one that covers part, however near its days', ids(W.offers(need, [cand('near-part', 'A', 10, 50), cand('far-full', 'B', 40, 58)])) === 'far-full,near-part');
check('of two that cover it, the nearer in days comes first, sooner or later alike', ids(W.offers(need, [cand('far', 'A', 40, 60), cand('near', 'B', 40, 48), cand('mid', 'C', 40, 53)])) === 'near,mid,far');
check('of two the same distance away, the name decides', ids(W.offers(need, [cand('z', 'Zed', 40, 52), cand('a', 'Abe', 40, 48)])) === 'a,z');
check('of two that cover part, the nearer in days comes first', ids(W.offers(need, [cand('far', 'A', 10, 70), cand('near', 'B', 5, 51)])) === 'near,far');
const one = W.offers(need, [cand('x', 'X', 40, 54)])[0];
check('the line says it covers it and how many days later', one && one.covers && one.text === 'covers it · 4 days later', one);
check('sooner, one day and the same days are said as they are', W.offers(need, [cand('x', 'X', 40, 49)])[0].text === 'covers it · 1 day sooner' && W.offers(need, [cand('x', 'X', 40, 50)])[0].text === 'covers it · the same days');
check('a part cover says how much of the shortfall', W.offers(need, [cand('x', 'X', 12, 50)])[0].text.startsWith('covers 12 of 30'));
check('with no seed on the shelf, nothing is offered', W.offers(need, [cand('x', 'X', 0, 50)]).length === 0 && W.offers(need, []).length === 0);
check('seed in another unit than the shortfall is not offered', W.offers(need, [cand('g', 'G', 500, 50, 'g'), cand('p', 'P', 500, 50, 'plants')]).length === 0);
check('a variety with no days is offered, after those with days, with no days said', (() => { const l = W.offers(need, [cand('n', 'N', 40, null), cand('d', 'D', 40, 70)]); return ids(l) === 'd,n' && l[1].text === 'covers it'; })());

// ── on the plan: the shelf for a short row, and the lot that could stand in ──
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, eng = E.create(core, Lib);
const text = JSON.stringify(core);
const subject = core.varieties.filter(v => !v.deleted && v.active !== false).map(from => ({ from, others: W.choices(eng, from.id) })).find(x => x.others.length >= 2);
check('the plan has a crop with three varieties, for the check to work on', !!subject);
if (!subject) process.exit(1);
const { from, others } = subject, [b, c] = others;
const reqRows = SL.required(eng).rows;
const ownNeed = (v, unit = 'seeds') => reqRows.filter(r => r.variety && r.variety.id === v.id && SL.stockUnit(r.unit) === SL.stockUnit(unit)).reduce((n, r) => n + (Number(r.toSow) || 0), 0);
const coverOthers = skipIds => {
  const out = {};
  for (const r of reqRows) {
    if (!r.variety || r.variety.cropId !== from.cropId || skipIds.includes(r.variety.id)) continue;
    const k = 'v:' + r.variety.id + '|' + SL.stockUnit(r.unit);
    out[k] = { onHand: Math.ceil(r.toSow) + (out[k] ? out[k].onHand : 0), onOrder: 0 };
  }
  return out;
};
const held = (v, n, extra = {}) => ({ ['v:' + v.id + '|seeds']: { onHand: n, onOrder: 0, ...extra } });
const bNeed = Math.ceil(ownNeed(b)), cNeed = Math.ceil(ownNeed(c));
const baseStock = coverOthers([from.id, b.id, c.id]);
const row = { variety: from, short: 20, unit: 'seeds' };
const stock = { ...baseStock, ...held(b, bNeed + 100), ...held(c, cNeed + 5) };
const list = W.shelf(eng, from.id, row, stock);
check('only the crop’s other varieties with spare seed are offered: the one covering the shortfall first, partial after', ids(list) === b.id + ',' + c.id && list[0].covers && !list[1].covers && list[0].have === 100 && list[1].have === 5, list);
check('seed on order counts toward spare as the Seeds page counts it', W.shelf(eng, from.id, row, { ...baseStock, ...held(b, bNeed, { onOrder: 25 }) })[0].covers);
check('a row that is not short, or has no variety, gets nothing', W.shelf(eng, from.id, { ...row, short: 0 }, stock).length === 0 && W.shelf(eng, 'no-such-variety', row, stock).length === 0);
check('the variety’s own seed, and seed of another crop, are not offered', W.shelf(eng, from.id, row, { ...baseStock, ...held(from, 5000), ...held(core.varieties.find(v => v.cropId !== from.cropId && !v.deleted), 5000) }).length === 0);
check('seed held in another unit than the shortfall is not offered', W.shelf(eng, from.id, { ...row, unit: 'g' }, stock).length === 0);
const shortRows = [row, { variety: b, short: 8, unit: 'seeds' }, { variety: core.varieties.find(v => v.cropId !== from.cropId && !v.deleted), short: 8, unit: 'seeds' }];
const into = W.standsIn(eng, c.id, shortRows, held(c, cNeed + 10));
check('a lot lists the short varieties of its crop it could stand in for, the one it covers first, and no other crop’s', into.map(x => x.from.id).join() === b.id + ',' + from.id && into[0].offer.covers && !into[1].offer.covers, into.map(x => x.from.id));
check('a lot with too little spare for a short variety still names it, with how much it covers', W.standsIn(eng, c.id, [row], held(c, cNeed + 5)).length === 1 && !W.standsIn(eng, c.id, [row], held(c, cNeed + 5))[0].offer.covers);
check('a lot with nothing spare stands in for nothing', W.standsIn(eng, c.id, shortRows, held(c, cNeed)).length === 0 && W.standsIn(eng, c.id, shortRows, held(c, 0)).length === 0);

// ── #484: "covers it" counts only spare seed after the candidate's own plantings ──
check('#484: a candidate that is short itself (on hand < own need) is never offered as cover',
  bNeed > 10 && W.shelf(eng, from.id, row, { ...baseStock, ...held(b, Math.max(1, bNeed - 10)) }).length === 0);
check('#484: a candidate holding exactly its own need (0 spare) is never offered as cover',
  bNeed > 0 && W.shelf(eng, from.id, row, { ...baseStock, ...held(b, bNeed) }).length === 0);
const partSpare = W.shelf(eng, from.id, { variety: from, short: 64, unit: 'seeds' }, { ...baseStock, ...held(b, bNeed + 57) });
check('#484: only spare seed beyond own need counts toward cover ("covers 57 of 64")',
  partSpare.length === 1 && !partSpare[0].covers && partSpare[0].have === 57 && partSpare[0].text.startsWith('covers 57 of 64'), partSpare);
check('#484: a short variety stands in for nothing in standsIn',
  cNeed > 10 && W.standsIn(eng, c.id, [row], held(c, Math.max(1, cNeed - 10))).length === 0);
// shared spare across two short varieties in the same crop: 60 spare cannot cover both 40 + 40 = 80 at once
const sharedStock = { ...baseStock, ...held(b, bNeed + 60), ...held(c, Math.max(0, cNeed - 40)) };
const sharedOffers = W.shelf(eng, from.id, { variety: from, short: 40, unit: 'seeds' }, sharedStock);
check('#484: spare offered to several short varieties says it is shared when spare < combined shortfall',
  cNeed >= 40 && sharedOffers.length === 1 && sharedOffers[0].shared === true && sharedOffers[0].text.includes('shared') && !sharedOffers[0].text.startsWith('covers it'), sharedOffers);
const enoughForAll = W.shelf(eng, from.id, { variety: from, short: 40, unit: 'seeds' }, { ...baseStock, ...held(b, bNeed + 100), ...held(c, Math.max(0, cNeed - 40)) });
check('#484: spare that covers the combined shortfall of all short varieties says "covers it" without shared',
  enoughForAll.length === 1 && !enoughForAll[0].shared && enoughForAll[0].text.startsWith('covers it'), enoughForAll);
check('#484: unshared full cover ranks ahead of shared cover for the same shortfall',
  ids(W.offers({ short: 40, unit: 'seeds', days: 50 }, [
    { id: 'sh', name: 'A', unit: 'seeds', have: 60, days: 50, shared: { count: 2, total: 80 } },
    { id: 'full', name: 'B', unit: 'seeds', have: 100, days: 60, shared: { count: 2, total: 80 } }
  ])) === 'full,sh');
check('#484: standsIn marks offers shared when spare cannot cover all short varieties at once',
  into.length === 2 && into[0].offer.shared === true && into[0].offer.text.includes('shared') && !into[0].offer.text.startsWith('covers it'), into);

check('looking changes nothing: the plan is the same, record for record', JSON.stringify(core) === text);

// #431: days compared on the same basis (transplant vs seeding)
const tpCrop = core.crops.find(c => c.gh > 0 && !c.micro && eng.startRule(c.id).from === 'transplant');
if (tpCrop) {
  const va = { id: 'v_431_tp', cropId: tpCrop.id, name: 'Var TP', catalogDtm: 55, catalogMaturityBasis: 'transplant' };
  const vb = { id: 'v_431_seed', cropId: tpCrop.id, name: 'Var Seed', catalogDtm: 70, catalogMaturityBasis: 'seed' };
  const bedF = core.beds.find(b => b.active !== false && eng.envOf(b) === 'field');
  const modCore = { ...core, varieties: [...core.varieties, va, vb], plantings: bedF ? [...core.plantings, { id: 'p_431_tp', cropId: tpCrop.id, varietyId: va.id, bedId: bedF.id, date: `${core.settings.year}-05-15` }] : core.plantings };
  const engMod = E.create(modCore, Lib);
  const ta = engMod.timingFor(tpCrop.id, va.id, 'field').total;
  const tb = engMod.timingFor(tpCrop.id, vb.id, 'field').total;
  const diff = tb - ta;
  const offer = W.shelf(engMod, va.id, { variety: va, short: 10, unit: 'seeds' }, { ['v:' + vb.id + '|seeds']: { onHand: 20, onOrder: 0 } })[0];
  check('variety shelf comparison puts transplant and from-seed days on the same from-seed basis',
    ta > 70 && diff < 0 && !!offer && offer.diff === diff && offer.text.includes('sooner'),
    { ta, tb, diff, offer });
}
finished = true;
