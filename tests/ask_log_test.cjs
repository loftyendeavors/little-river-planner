'use strict';
// What kitchens asked for, kept a week at a time (js/asklog.js): each kitchen's amount beside what the plan had to sell, followed until the week is
// over and never changed after, held to the plan's shape (plan_shape.cjs) and its notes (js/planshape.js), joined from two devices (js/merge.js)
// and carried with a whole plan. In figures a grower can work by hand: two beds of 10 ft of basil at 0.6 lb a foot, all sold, picked for three
// weeks from July 12, 2027: 12 lb, 4 a week.
// usage: node ask_log_test.cjs <app-dir> <plan.json (backup or shipped)>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path'), { isDeepStrictEqual: same } = require('node:util');
const [appDir, planFile] = process.argv.slice(2), at = n => require(path.join(path.resolve(appDir), 'js', n));
global.window = global;
global.addEventListener = () => {};
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), F = at('forecast.js'), Log = at('forecastlog.js'), Asks = at('asklog.js'), Asked = at('asked.js'), K = at('kitchenasks.js'), Links = at('cheflinks.js'), M = at('merge.js'), Shape = at('planshape.js');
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
const CROP = { name: 'Basil', family: 'Other', method: 'DS', baseUnit: 'lb', price: 5, dtm: 55, hw: 21, mk: 1, yBasis: 'ft', yield: 1, inRow: 6, rowSp: 12, seedsFt: 2, gh: 0, tray: 72, spc: 1, n: 1, p: 1, k: 1, seed1000: 1, harvestMode: 'window', fieldSeason: 'warm', frostTender: false };
const planted = [1, 2].map(n => ({ id: 'a' + n, bedId: 'b' + n, cropId: 'basil', date: '2027-05-18' }));
const farm = ({ yields = 0.6, plantings = planted, orders = [], year = 2027, share = 50, crop = {}, varieties = [], own = true } = {}) => E.create({ ...core, settings: { ...core.settings, year, turnover: 7, frostLast: '05-03', frostFirst: '11-01' },
  gardens: [{ id: 'g', name: 'Front Field', type: 'field', active: true, order: 0, dtmFactor: 1, frost: true }], beds: [1, 2].map(n => ({ ...soil, id: 'b' + n, gardenId: 'g', bed: String(n), l: 10, active: true })), plantings,
  crops: own ? [{ ...CROP, id: 'basil', ...crop }, { ...CROP, id: 'shiso', name: 'Shiso' }] : [], varieties, customers: [{ id: 'marsh', name: 'Marsh Table', share }, { id: 'guest', name: 'Guest Kitchen', share: 20 }], lrfNext: { buyerDemand: orders },
  assumptions: { v: 1, crops: { basil: { field: { yield: yields } } } } }, Lib);
const JULY = '2027-07-12', on = (day, time = '08:00') => new Date(`${day}T${time}:00`);
const item = (weeks, amount, more = {}) => ({ kind: 'amount', row: 'basil', variant: '', unit: 'lb', dates: [].concat(weeks), amount, name: 'Basil', variantName: '', ...more });
const sent = (id, items, { current = true, at = '2027-06-01T10:00:00Z' } = {}) => ({ restaurant: { id }, year: 2027, current, batch: { id: 'b-' + id, at, items } });
const list = (id, ...lines) => ({ restaurant: { id }, year: 2027, notes: [{ side: 'chef', planning: true, at: '2027-01-02T10:00:00Z', text: ['Season planning · crops', ...lines].join('\n') }] });
const newer = (conversation, at) => ({ ...conversation, notes: conversation.notes.map(n => ({ ...n, at })) });
const order = (buyerId, buyer, week, amount, more) => ({ id: buyerId + week, buyerId, buyer, week, product: 'basil|lb', cropId: 'basil', name: 'Basil', unit: 'lb', amount, ...more });
/** The kitchens' plans read on a day, as the planner reads them. */
function rows(eng, now, inbox, book) {
  const model = F.kept(eng, { use: 'commercial' });
  const kitchens = K.read({ inbox, pages: inbox.pages, crops: Links.catalog(eng.plan, eng, model, 'library'), plan: eng.plan, eng, model, today: E.d2s(now) });
  const offers = id => (key, monday) => Asks.offers(Links.buildSheet(eng.plan, eng, id, model, { mode: 'live', kinds: ['veg'], hidden: [] }), key, monday, eng.crops());
  return Asks.rowsOf(kitchens.map(k => ({ ...k, offers: offers(k.id) })), { plan: eng.plan, eng, model, now, book });
}
const follow = (book, eng, now, inbox) => Asks.keep(book, rows(eng, now, inbox, book), { now, year: F.kept(eng, { use: 'commercial' }).year });
const eng = farm(), basil = (book, week = JULY) => book.asks[week]?.rows['basil|lb'], six = { batches: [sent('marsh', [item(JULY, 6)])] }, nothing = { batches: [] };

// ── the season on the issue ──
let book = follow(null, eng, on('2027-07-05'), six);
check('a kitchen asks for 6 lb of basil for the week of July 12 and the plan has 4: both are kept, with who asked', same(basil(book), { name: 'Basil', unit: 'lb', asked: 6, have: 4, who: { marsh: { name: 'Marsh Table', ask: 6 } } }), book);
book = follow(book, eng, on('2027-07-14'), six);
const july = book.asks[JULY];
const after = [[farm(), nothing], [farm({ yields: 2 }), six], [farm({ plantings: [] }), { batches: [sent('marsh', [item(JULY, 1)])] }], [farm({ orders: [order('guest', 'Guest Kitchen', JULY, 9)] }), six]].map(([e, inbox]) => follow(book, e, on('2027-07-20'), inbox));
check('on July 20 a new plan has no basil in it: July 12 still says 6 and 4, whatever the kitchen, the yield or an order says by then', after.every(b => b.asks[JULY] === july), after.map(b => b.asks[JULY]));
check('until Sunday night it follows the asks and the plan', same([basil(follow(book, farm({ yields: 0.3 }), on('2027-07-18', '23:59'), { batches: [sent('marsh', [item(JULY, 5)])] }))].map(r => [r.asked, r.have]), [[5, 2]]));

// ── what counts ──
const extra = (orders, inbox = six) => basil(follow(null, farm({ orders }), on('2027-07-05'), inbox));
check('an ask and the order saved from it count once, and one filled in part keeps both amounts', same([extra([order('marsh', 'Marsh Table', JULY, 4)]), extra([order('', 'marsh table', JULY, 6)])].map(r => [r.asked, r.have, r.who]), [[6, 4, { marsh: { name: 'Marsh Table', ask: 6, order: 4 } }], [6, 4, { marsh: { name: 'Marsh Table', ask: 6, order: 6 } }]]));
check('a kitchen that ordered more than it asked for counts by its order', extra([order('marsh', 'Marsh Table', JULY, 8)]).asked === 8);
const phoned = extra([order('name/corner café', 'Corner Café', JULY, 3), order('guest', 'Guest Kitchen', JULY, 2)]);
check('an ask that came by phone counts once it is saved under Buyer demand, each buyer by itself', phoned.asked === 11 && same(phoned.who, { guest: { name: 'Guest Kitchen', order: 2 }, marsh: { name: 'Marsh Table', ask: 6 }, 'name/corner café': { name: 'Corner Café', order: 3 } }), phoned);
check('one no kitchen asked for on its page is kept too', extra([order('guest', 'Guest Kitchen', JULY, 2)], nothing).asked === 2);
check('a wish for more with no figure to it is kept beside the amount', same(extra([], { batches: [sent('marsh', [item(JULY, 4), item(JULY, 0, { kind: 'more' })])] }).who, { marsh: { name: 'Marsh Table', ask: 4, more: true } }));
const wish = follow(null, eng, on('2027-07-14'), { batches: [sent('marsh', [item(JULY, 4), { kind: 'suggest', text: 'Finger limes' }])], conversations: [list('guest', 'Husk cherries · 5 pints a week', 'Shiso · 2 lb a week · Jul', 'Basil · 9 bunches a week · Jul')] }).asks;
check('a crop the farm doesn’t grow is kept by the name the kitchen wrote, in the week the ask stands', same([wish[JULY].rows['word/husk cherries|pint'], wish[JULY].rows['word/finger limes']], [{ name: 'Husk cherries', unit: 'pint', asked: 5, who: { guest: { name: 'Guest Kitchen', list: true, ask: 5 } } }, { name: 'Finger limes', unit: '', asked: 0, who: { marsh: { name: 'Marsh Table', ask: 0 } } }])
  && !wish['2027-07-19'].rows['word/husk cherries|pint'], wish);
check('one the planner knows and the plan lacks had none to sell', same(['2027-07-12', '2027-07-19', '2027-07-26'].map(w => wish[w].rows['shiso|lb']?.have), [0, 0, 0]) && !wish['2027-08-02'], wish);
check('an ask by another unit than the crop is counted in says no amount to sell', same(wish[JULY].rows['basil|bunch'], { name: 'Basil', unit: 'bunch', asked: 9, who: { guest: { name: 'Guest Kitchen', list: true, ask: 9 } } }), wish[JULY].rows);
check('a kitchen whose plan could not be read leaves every week as it was', rows(eng, on('2027-07-14'), { batches: [...six.batches, sent('guest', [item(JULY, 1)], { current: false })] }) === null);

// ── asked for on the page in a unit the crop is no longer counted in ──
const bunched = farm({ orders: [order('guest', 'Guest Kitchen', JULY, 2)] });
bunched.plan.crops[0].baseUnit = 'bunch';
const other = E.create(bunched.plan, Lib), moved = follow(book, other, on('2027-07-15'), six).asks[JULY].rows;
check('once basil is sold by the bunch, 6 lb asked for on the page and 2 lb ordered say no amount to sell, and not 0', F.kept(other, { use: 'commercial' }).rows.some(r => r.key === 'basil|bunch') && same(moved['basil|lb'], { name: 'Basil', unit: 'lb', asked: 8, who: { guest: { name: 'Guest Kitchen', order: 2 }, marsh: { name: 'Marsh Table', ask: 6 } } }), moved);

// ── what the service holds back ──
const page = (account, more) => ({ account, year: '2027', paused: false, setup: { mode: 'live' }, ...more }), PLANNING = page('marsh', { setup: { mode: 'planned' } }), PAUSED = page('marsh', { paused: true }), NEXT = '2027-07-19';
const both = follow(null, eng, on('2027-07-13'), { batches: [sent('marsh', [item([JULY, NEXT], 6)]), sent('guest', [item(NEXT, 1)])], conversations: [list('marsh', 'Shiso · 2 lb a week · Jul')], pages: [page('marsh')] });
const asksOf = (b, week = NEXT) => Object.fromEntries(Object.entries(b.asks[week].rows).map(([key, r]) => [key, [r.asked, r.have, Object.fromEntries(Object.entries(r.who).map(([id, x]) => [id, x.ask ?? null]))]]));
const later = (inbox, e = eng, from = both) => follow(from, e, on('2027-07-14'), { batches: [sent('guest', [item(NEXT, 2)])], ...inbox });
const whole6 = { 'basil|lb': [8, 4, { guest: 2, marsh: 6 }], 'shiso|lb': [2, 0, { marsh: 2 }] };
check('a kitchen whose page is paused still asked for what it asked for, this week and the coming ones, and the others are followed', (b => same(asksOf(b), whole6) && same(asksOf(b, JULY), { 'basil|lb': [6, 4, { marsh: 6 }], 'shiso|lb': [2, 0, { marsh: 2 }] }) && same(b.asks[JULY].unread, { marsh: { since: both.asks[JULY].at } }))(later({ pages: [PAUSED] })), later({ pages: [PAUSED] }).asks);
const LATER = '2027-07-14T08:00:00Z';
check('with its page turned to Season Planning the plan it sent stands, and a list sent since is read', same(asksOf(later({ pages: [PLANNING], conversations: [newer(list('marsh', 'Shiso · 3 lb a week · Jul'), LATER)] })), { ...whole6, 'shiso|lb': [3, 0, { marsh: 3 }] }) && same(asksOf(later({ pages: [PLANNING], conversations: [newer(list('marsh', 'Chervil · 1 lb a week'), LATER)] })), { 'basil|lb': whole6['basil|lb'] }), later({ pages: [PLANNING] }).asks);
check('what is held back is not doubled by an order, and a new reading takes its place', later({ pages: [PAUSED] }, farm({ orders: [order('marsh', 'Marsh Table', NEXT, 5)] })).asks[NEXT].rows['basil|lb'].asked === 8 && asksOf(later({ batches: [sent('marsh', [item(NEXT, 3)])], pages: [page('marsh')] }, eng, later({ pages: [PAUSED] })))['basil|lb'][0] === 3);
check('a page turned off takes its asks with it', same(asksOf(later({ pages: [] })), { 'basil|lb': [2, 4, { guest: 2 }] }), later({ pages: [] }).asks);
const again2 = '2027-07-14T09:00:00Z', failed2 = farm({ plantings: [] }), chard = sent('marsh', [item(NEXT, 1, { row: 'shiso', name: 'Shiso' })], { at: again2 });
check('the planting fails, and a plan sent after it can’t name basil any more: the week keeps the ask, with 0 to sell', same(asksOf(later({ batches: [chard], pages: [page('marsh')] }, failed2))['basil|lb'], [6, 0, { marsh: 6 }]), asksOf(later({ batches: [chard], pages: [page('marsh')] }, failed2)));
check('with basil still to be had, a plan without it takes the ask back', same(asksOf(later({ batches: [chard], pages: [page('marsh')] })), { 'shiso|lb': [1, 0, { marsh: 1 }] }));
const LIVE = [page('marsh')], basilOf = b => { const { asked, have, who } = b.asks[NEXT].rows['basil|lb'] || {}; return [asked, have, who?.marsh]; }, dropped = later({ batches: [chard], pages: LIVE }, farm({ share: 10 }));
check('its share of the 4 lb is too little to be offered: the ask its next plan has to leave out stands beside the 4', same(basilOf(dropped), [6, 4, { name: 'Marsh Table', ask: 6, past: again2 }]), dropped.asks);
const back = later({ batches: [chard], pages: LIVE }, eng, dropped);
check('there is enough again: the ask stands until a plan is sent that could name the crop', same(basilOf(back)[2], { name: 'Marsh Table', ask: 6, past: again2 }) && !later({ batches: [{ ...chard, batch: { ...chard.batch, at: '2027-07-14T11:00:00Z' } }], pages: LIVE }, eng, back).asks[NEXT].rows['basil|lb'], back.asks);
const laidOut = { mondays: [JULY, NEXT], crops: [{ id: 'basil', unit: 'bunch', weekly: [3, 0] }, { id: 'basil__lb', unit: 'lb', weekly: [0, 2] }, { id: 'basil_tips', unit: 'bunch', weekly: [0, 0] }] }, canName = (key, week) => Asks.offers(laidOut, key, week, eng.crops());
check('a page offers a crop in the weeks it has some, by each unit and thing of it, one in a unit no longer sold by the unit that is, and what the kitchen writes itself', same([['basil|lb', JULY], ['basil|lb', NEXT], ['basil|bunch', JULY], ['basil|bunch|tips', JULY], ['basil|pint', JULY], ['shiso|lb', JULY], ['word/finger limes', JULY]].map(x => canName(...x)), [false, true, true, false, true, false, true]));
const two = { batches: [sent('marsh', [item(NEXT, 6)])], conversations: [list('marsh', 'Basil · 2 lb a week · Jul', 'Basil · 9 bunches a week · Jul')], pages: LIVE }, onBoth = follow(null, eng, on('2027-07-13'), two);
check('basil on its old list and on the plan it sent: the plan’s amount alone, also once its page is for Season Planning', [onBoth, later({ ...two, batches: [], pages: [PLANNING] }, eng, onBoth)].every(b => same(asksOf(b), { 'basil|lb': [6, 4, { marsh: 6 }] }) && !Object.keys(b.asks['2027-07-26']?.rows || {}).length), later({ ...two, batches: [], pages: [PLANNING] }, eng, onBoth).asks);
check('the planting fails, or basil is counted in bunches from now on: its old list still adds nothing to the plan', [failed2, other].every(e => (b => b.asks[NEXT].rows['basil|lb'].asked === 6 && Object.keys(b.asks[NEXT].rows).length === 1 && !Object.keys(b.asks['2027-07-26']?.rows || {}).length)(follow(onBoth, e, on('2027-07-14'), two))), follow(onBoth, failed2, on('2027-07-14'), two).asks);
const SEPT = '2027-09-06', june = follow(null, eng, on('2027-06-07'), { batches: [sent('marsh', [item('2027-06-07', 4)])], conversations: [list('marsh', 'Basil · 2 lb a week · Sep')], pages: LIVE });
const without = follow(june, eng, on('2027-06-28'), { batches: [chard], conversations: [list('marsh', 'Basil · 2 lb a week · Sep')], pages: LIVE }), fall = conversations => follow(without, eng, on('2027-07-05'), { conversations, pages: [PLANNING] });
check('its plan no longer names basil, so its list’s 2 lb stand for September, and still do once its page is for Season Planning', [without, fall([list('marsh', 'Basil · 2 lb a week · Sep')])].every(b => b.asks[SEPT]?.rows['basil|lb']?.asked === 2), without.asks);
const fallList = [newer(list('marsh', 'Basil · 3 lb a week · Sep'), '2027-07-05T10:00:00Z')], planned3 = fall(fallList);
check('a list for the fall sent while its page is for Season Planning counts, whatever the kitchen asked for in June', planned3.asks[SEPT]?.rows['basil|lb']?.asked === 3 && planned3.asks['2027-06-07'] === without.asks['2027-06-07'] && follow(planned3, eng, on('2027-07-05', '20:00'), { conversations: fallList, pages: [PLANNING] }) === planned3, planned3.asks);
check('a week that comes while its page is for Season Planning says that the plan it sent was not read', same(planned3.asks['2027-07-05']?.rows, {}) && same(planned3.asks['2027-07-05'].unread, { marsh: { since: without.asks['2027-06-28'].at, list: '2027-07-05T10:00:00Z' } }), planned3.asks['2027-07-05']);
const december = { conversations: [newer(list('marsh', 'Basil · 2 lb a week', 'Shiso · 2 lb a week · Jul'), '2026-12-10T10:00:00Z')] }, plan5 = { batches: [sent('marsh', [item(JULY, 5)], { at: '2026-12-20T10:00:00Z' })] };
const lastYear = { asks: { '2026-12-21': { at: '2026-12-21T09:00:00.000Z', day: '2026-12-21', rows: {} } } }, january = more => [['2026-12-21', { ...december, ...more, pages: LIVE }], ['2026-12-22', { ...december, pages: [PLANNING] }], ['2027-01-05', { ...december, pages: [PLANNING] }], ['2027-01-13', { ...december, pages: [PLANNING] }]].reduce((b, [day, inbox]) => follow(b, eng, on(day), inbox), lastYear).asks;
check('a list with no months, sent before the season and read while the page was live for a day, stands in every week of January', ['2027-01-04', '2027-01-11'].every(w => january({})[w]?.rows['basil|lb']?.asked === 2), january({}));
check('but not where the plan it sent from that page has the crop', (b => !b['2027-01-11']?.rows['basil|lb'] && b[JULY].rows['basil|lb'].asked === 5 && b[JULY].rows['shiso|lb'].asked === 2)(january(plan5)), january(plan5));
const EACH = { name: 'Zinnia', baseUnit: 'each' }, stems = { conversations: [list('marsh', 'Zinnia · 10 stems a week · Jul')] }, cut = plantings => farm({ crop: EACH, plantings, orders: [{ ...order('marsh', 'Marsh Table', NEXT, 8), product: 'basil|each', unit: 'each' }] }), bloom = follow(null, cut(planted), on('2027-07-13'), stems), gone3 = follow(bloom, cut([]), on('2027-07-14'), stems);
check('a flower counted by each and asked for by the stem keeps its row when it leaves the forecast, with the order made from it', [bloom, gone3].every(b => same(Object.keys(b.asks[NEXT].rows), ['basil|each']) && b.asks[NEXT].rows['basil|each'].asked === 10 && b.asks[NEXT].rows['basil|each'].unit === 'each'), [bloom.asks[NEXT], gone3.asks[NEXT]]);
const nextYear = farm({ year: 2028 }), planned = { conversations: [{ ...list('marsh', 'Basil · 2 lb a week'), year: 2028 }], pages: [{ ...PLANNING, year: '2028' }] };
check('a plan sent last season does not put aside this season’s list', follow(onBoth, nextYear, on('2028-07-12'), planned).asks['2028-07-10'].rows['basil|lb']?.asked === 2);
const named = more => ({ batches: [sent('marsh', [item(NEXT, 6, { row: 'basil__lb' }), ...more])], pages: LIVE }), none = follow(follow(null, farm(), on('2027-07-13'), named([])), farm({ plantings: [], orders: [order('marsh', 'Marsh Table', NEXT, 5)] }), on('2027-07-14'), named([item(NEXT, 3, { row: 'basil_tips', unit: 'bunch' })]));
check('a crop that leaves the forecast keeps its row: one ask, with the order made from it', same(asksOf(none), { 'basil|bunch|tips': [3, 0, { marsh: 3 }], 'basil|lb': [6, 0, { marsh: 6 }] }), none.asks[NEXT]);
const known = follow(null, farm({ own: false, plantings: [] }), on('2027-07-13'), named([item(NEXT, 3, { row: 'basil_tips', unit: 'bunch' })])).asks[NEXT].rows;
check('a crop of the library the farm never changed is known too: it keeps its rows, with 0 to sell', same(Object.entries(known).map(([key, r]) => [key, r.asked, r.have]), [['basil|bunch|tips', 3, 0], ['basil|lb', 6, 0]]), known);
check('read again with nothing moved, what was held back and what could not be named make no new record', [[later({ pages: [PAUSED] }), { batches: [sent('guest', [item(NEXT, 2)])], pages: [PAUSED] }], [back, { batches: [chard], pages: LIVE }]].every(([b, inbox]) => follow(b, eng, on('2027-07-14', '15:00'), inbox) === b));

// ── the same totals as the Forecast's Asked, on the whole farm ──
const whole = { ...core, customers: [{ id: 'marsh', name: 'Marsh Table' }, { id: 'guest', name: 'Guest Kitchen' }], lrfNext: { ...(core.lrfNext || {}) } }, big = E.create(whole, Lib), model = F.kept(big, { use: 'commercial' }), season = +core.settings.year;
const some = model.rows.filter(r => r.group === 'produce').slice(0, 8), dates = [22, 25, 28].map(n => E.d2s(E.addDays(F.monday(new Date(season, 0, 7)), n * 7)));
const plans = { batches: ['marsh', 'guest'].map((id, k) => ({ ...sent(id, some.map((r, i) => ({ kind: 'amount', row: r.cropId + (r.thing ? '_' + r.thing : ''), variant: '', unit: r.unit, dates, amount: 3 + i + k, name: r.name, variantName: '' }))), year: season })) };
whole.lrfNext.buyerDemand = some.slice(0, 4).flatMap((r, i) => [['marsh', 'Marsh Table', 20], ['name/else', 'Else', 2]].map(([buyerId, buyer, amount]) => ({ id: buyerId + i, buyerId, buyer, week: dates[i % 3], product: r.key, cropId: r.cropId, name: r.name, unit: r.unit, amount })));
const kept = Object.fromEntries(Object.entries(rows(big, on(`${season}-02-01`), plans)).map(([w, r]) => [w, r.rows])), shown = Asked.read(model, big, { batches: plans.batches, today: `${season}-02-01` });
check('every total is the one Asked shows on the Forecast', shown.rows.size === 8 && [...shown.rows].every(([key, r]) => [...r.weeks].every(([week, w]) => kept[week]?.[key]?.asked === w.asked && kept[week][key].have === F.sendShown(w.have, r.row.unit))), [shown.rows.size, kept[dates[0]]]);

// ── weeks, seasons, withdrawals ──
check('a week nothing was asked for says so once it has come, and a coming one is left out', (b => !!b && same(Object.keys(b.asks), [JULY]) && same(b.asks[JULY].rows, {}) && Asks.read(b).length === 1)(follow(null, eng, on(JULY), nothing)));
const early = follow(null, eng, on('2027-06-14'), six), gone = follow(early, eng, on('2027-06-21'), nothing);
check('an ask withdrawn before its week came is no record of that week', Asks.read(early).some(r => r.week === JULY) && !Asks.read(gone).some(r => r.week === JULY) && same(Asks.read(gone).map(r => r.week), ['2027-06-14', '2027-06-21']), gone);
check('read once on July 5 and not opened again, the week of July 12 has what was asked by then', Asks.read(follow(null, eng, on('2027-07-05'), six)).some(r => r.week === JULY && r.day === '2027-07-05'));
const again = on('2027-07-14', '17:00');
check('read again the same day with nothing moved, the book is the very same; the next day it says how long it was followed', follow(book, eng, again, six) === book && follow(book, eng, on('2027-07-15'), six).asks[JULY].day === '2027-07-15');
check('turned to next year’s plan, this year’s weeks are left as they are', follow(book, farm({ year: 2028 }), on('2027-07-15'), nothing).asks[JULY] === july);
check('what the book holds besides stays', same(follow({ zones: { z: { id: 'z' } } }, eng, on(JULY), six).zones, { z: { id: 'z' } }));

// ── with a whole plan, a step, an Undo ──
const older = { zones: { z: { id: 'z' } }, asks: { [JULY]: early.asks[JULY] } };
check('an earlier version opened again, or a step taken back, keeps the weeks here, and of a week in both the later record', same(Log.carry(book, older), { zones: older.zones, asks: book.asks }) && same(Log.carry(book, null), { asks: book.asks }) && Log.carry(older, book) === book, Log.carry(book, older));
check('both records of the planner’s own are carried and left out together', (both => same(Log.carry(both, { zones: {} }), { zones: {}, forecasts: both.forecasts, asks: both.asks }) && Log.without(both) === null && same(Log.without({ ...both, zones: {} }), { zones: {} }))(Log.keep(book, eng, on(JULY))));
check('asks alone are no water and feed records', !IO.hasWaterFeed(book));

// ── in the plan ──
const plan = { ...core, lrfNext: { ...(core.lrfNext || {}) } };
delete plan.lrfNext.waterFeed;
const withBook = b => ({ ...plan, lrfNext: { ...plan.lrfNext, ...(b ? { waterFeed: b } : {}) } }), asFile = b => ({ ...plan, lrfNextKeep: { v: 1, keep: b ? { waterFeed: b } : {} } });
const full = { asks: { ...wish, ...book.asks } }, notes = b => Shape.notes(withBook(b)).filter(x => x.where.includes('.asks'));
check('the records fit the plan’s shape, with nothing to note', !notes(full).length && [withBook(full), asFile(full)].every(p => { const said = SH.check(p); return ![...said.unknown, ...said.wrong].some(x => JSON.stringify(x).includes('asks')); }), [notes(full), SH.check(withBook(full)).unknown]);
const bad = { asks: { '2027-07-13': { at: 'now', rows: { a: { name: 'A', asked: -1, who: {} }, b: { name: 'B', asked: 1 } }, unread: { marsh: 'page' } }, '2027-07-19': { at: july.at, day: '2027-07-19' } } };
check('a record that does not read is noted, holds nothing up, and is not read', ['2027-07-13', 'at', 'rows', 'a', 'b', 'unread'].every(k => notes(bad).some(x => x.where.endsWith(k))) && notes({ asks: [] }).length === 1 && !Shape.check(withBook(bad)).some(x => x.level === 'hold' && x.where.includes('asks')) && !Asks.read(bad).length, notes(bad));

// ── two devices ──
const join = (start, mine, theirs, form) => { const r = M.merge(form(start), form(mine), form(theirs)), p = r.ok ? r.plan : {}; return { ok: r.ok, why: r.why, book: (form === asFile ? p.lrfNextKeep?.keep : p.lrfNext)?.waterFeed || {}, said: (r.report?.items || []).map(x => x.kind) }; };
const bothWays = (start, one, two) => [withBook, asFile].flatMap(form => [join(start, one, two, form), join(start, two, one, form)]);
const laptop = start => follow(start, eng, on('2027-07-13'), six), phone = start => follow(start, farm({ yields: 0.3 }), on('2027-07-14'), { batches: [sent('guest', [item(JULY, 7)])] });
for (const [name, start] of [['a farm with no book', null], ['a farm with a book', { zones: {} }], ['a season under way', book]]) {
  const late = phone(start), got = bothWays(start, start === book ? { ...book, asks: { ...book.asks, [JULY]: laptop(null).asks[JULY] } } : laptop(start), late);
  check(`two devices wrote one week, on ${name}: the later reading whole, and nothing asked`, got.every(r => r.ok && same(r.book.asks[JULY], late.asks[JULY]) && !r.said.length), got);
}
const blind = Asks.keep(null, rows(eng, on('2027-07-14'), { batches: [sent('guest', [item(JULY, 1)])], pages: [PAUSED] }, null), { now: on('2027-07-14'), year: 2027 }), seen = bothWays(null, laptop(null), blind);
check('the later device read while a kitchen’s page was paused: that kitchen’s ask comes from the other', blind.asks[JULY].rows['basil|lb'].asked === 1 && seen.every(r => r.ok && same(r.book.asks[JULY].rows['basil|lb'], { name: 'Basil', unit: 'lb', asked: 7, have: 4, who: { guest: { name: 'Guest Kitchen', ask: 1 }, marsh: { name: 'Marsh Table', ask: 6 } } })), seen);
const asking = n => ({ batches: n ? [sent('marsh', [item(NEXT, n)])] : [], pages: [page('marsh')] }), planning = { batches: [], pages: [PLANNING] }, turns = (...list) => list.reduce((b, [day, inbox]) => follow(b, eng, on(day), inbox), null);
const marshAsks = pair => bothWays(null, ...pair).map(r => [r.ok, r.book.asks[NEXT].rows['basil|lb']?.who.marsh?.ask]);
check('what one device holds from Monday gives way to what the other read on Tuesday, before both were held back', marshAsks([turns(['2027-07-12', asking(6)], ['2027-07-15', planning]), turns(['2027-07-13', asking(10)])]).every(x => same(x, [true, 10])), marshAsks([turns(['2027-07-12', asking(6)], ['2027-07-15', planning]), turns(['2027-07-13', asking(10)])]));
check('and an ask one device saw taken back on Tuesday does not come back from Monday', marshAsks([turns(['2027-07-12', asking(6)]), turns(['2027-07-12', asking(6)], ['2027-07-13', asking(0)], ['2027-07-15', planning])]).every(x => same(x, [true, undefined])));
check('nor does the one a device holds from Monday stay, once the other read on Tuesday that it was taken back', marshAsks([turns(['2027-07-12', asking(6)], ['2027-07-15', planning]), turns(['2027-07-12', asking(6)], ['2027-07-13', asking(0)])]).every(x => same(x, [true, undefined])));
const fresh3 = { batches: [], conversations: [newer(list('marsh', 'Basil · 3 lb a week · Jul'), '2027-07-14T10:00:00Z')], pages: [PLANNING] }, one3 = turns(['2027-07-12', asking(6)], ['2027-07-15', fresh3]);
check('a new list one device read on Wednesday stands against the plan the other read on Tuesday, in the week that is over too', [turns(['2027-07-13', asking(6)]), turns(['2027-07-13', asking(6)], ['2027-07-13', planning])].every(late => marshAsks([one3, late]).every(x => same(x, [true, 3]))), marshAsks([one3, turns(['2027-07-13', asking(6)])]));
check('and still does once that page is paused, or where the list asks by the bunch', marshAsks([follow(one3, eng, on('2027-07-16'), { batches: [], pages: [PAUSED] }), turns(['2027-07-13', asking(6)])]).every(x => same(x, [true, 3]))
  && bothWays(null, turns(['2027-07-12', asking(6)], ['2027-07-15', { ...fresh3, conversations: [newer(list('marsh', 'Basil · 3 bunches a week · Jul'), '2027-07-14T10:00:00Z')] }]), turns(['2027-07-13', asking(6)])).every(r => same(Object.keys(r.book.asks[NEXT].rows), ['basil|bunch'])));
const old3 = { ...fresh3, conversations: [list('marsh', 'Basil · 3 lb a week · Jul')] };
check('an old list read by a device that never saw the plan does not', marshAsks([turns(['2027-07-15', old3]), turns(['2027-07-13', asking(6)])]).every(x => same(x, [true, 6])), marshAsks([turns(['2027-07-15', old3]), turns(['2027-07-13', asking(6)])]));
check('a device that saw the page paused, and not the new list, takes the list from the other', marshAsks([turns(['2027-07-12', asking(6)], ['2027-07-16', { batches: [], pages: [PAUSED] }]), one3]).every(x => same(x, [true, 3])), marshAsks([turns(['2027-07-12', asking(6)], ['2027-07-16', { batches: [], pages: [PAUSED] }]), one3]));
const alone = { batches: [sent('guest', [item(NEXT, 2)])] }, calm = turns(['2027-06-01', { ...alone, pages: LIVE }], ['2027-07-07', { ...alone, pages: LIVE }], ['2027-07-08', { ...alone, pages: [PLANNING] }]);
check('nor does one taken back between two readings, in a week that read the same in both', marshAsks([calm, turns(['2027-07-05', { batches: [...alone.batches, ...asking(10).batches], pages: LIVE }])]).every(x => same(x, [true, undefined])), calm.asks[NEXT]);
const apart = bothWays(book, follow(book, eng, on('2027-07-20'), nothing), follow(book, eng, on('2027-07-27'), nothing));
check('weeks each device had alone are all there after', apart.every(r => r.ok && ['2027-07-05', JULY, '2027-07-19', '2027-07-26'].every(w => r.book.asks[w]) && !r.said.length), apart);
const emptied = [...bothWays(book, { zones: {} }, follow(book, eng, on('2027-07-20'), nothing)), ...bothWays({ zones: {} }, laptop({ zones: {} }), undefined)];
check('a device that lost its book does not take the records out of the other', emptied.every(r => r.ok && !!r.book.asks?.[JULY]), emptied);
const text = b => JSON.stringify(asFile(b)), told = M.joinTexts(text(book), text(book), text(follow(book, eng, on('2027-07-20'), nothing)));
check('a record alone taken in is not told as a change to water and feed', told.ok && same(told.taken.lists, ['own.notes']), told.taken || told.why);
const cloud = { ...asFile(book), name: 'changed on the other device' }, held = M.joinTexts(text(book), text(follow(book, eng, on('2027-07-20'), nothing)), JSON.stringify(cloud));
check('a plan joined with one that lacks only a record has nothing to send back, and holds the record', held.ok && held.same && !!JSON.parse(held.text).lrfNextKeep.keep.waterFeed.asks['2027-07-19'], [held.why, held.same]);
finished = true;
