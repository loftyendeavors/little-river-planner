'use strict';
/* The copy of the plan that a helper's phone is sent (js/crewcopy.js, #482), with no browser: nothing private is in it and nothing the plan comes to
 * hold later is either; the same engine reads the same jobs, days, beds and amounts from it; and a helper's own records work on it as they do on the plan. Then what js/crew.js adds from
 * the order book, and when it is ready to be sent.
 * usage: node crewcopy_test.cjs <app-dir> <plan.json> <inventory.json> */
const path = require('path'), fs = require('fs');
const [APP, PLAN, STOCK] = process.argv.slice(2);
global.window = global;
global.self = global;
const req = f => require(path.join(APP, 'js', f));
const L = req('library.js'), Lib = global.LRFLibrary || L, E = req('engine.js'), IO = req('planio.js'), SL = req('seedlib.js'), W = req('week.js');
const C = req('crewcopy.js'), T = req('crewtake.js'), K = req('walklog.js'), { SHAPE } = require('./plan_shape.cjs');
const results = [], fail = [];
let finished = false;
process.on('exit', () => {
  if (!finished) fail.push('(the test stopped before its end)');
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
});
function check(name, run) {
  let got;
  try { got = run(); } catch (e) { got = [false, String(e && e.stack || e).slice(0, 400)]; }
  const ok = got === true || (Array.isArray(got) && got[0] === true);
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(Array.isArray(got) ? got.slice(1) : got).slice(0, 700)}`);
  if (!ok) fail.push(name);
}

const raw = JSON.parse(fs.readFileSync(PLAN, 'utf8')), stock = JSON.parse(fs.readFileSync(STOCK, 'utf8'));
const FARM = { ...(raw.format ? IO.unpack(raw) : IO.split(raw).core), seedInventory: stock.seedInventory || stock };
const YEAR = +FARM.settings.year, make = plan => E.create(plan, Lib), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copyOf = (plan, picks) => C.make(plan, 'jobs', picks).plan;

// ── a plan with something in every place it can hold ──
// Every figure and word is the name of its own place, so what comes out says where it came from.
const kids = place => Object.keys(SHAPE).filter(k => k !== place && k.startsWith(place) && /^(\.)?(\[\]|[^.[\]]+)$/.test(k.slice(place.length)) && (place === '' || /^[.[]/.test(k.slice(place.length))));
const typeOf = place => SHAPE[place].split(' ')[0].split('|');
const holds = place => typeOf(place).find(t => ['object', 'map', 'records', 'lines', 'list'].includes(t));
/** later: a key nobody has named, in every record. */
function filled(place, later) {
  const kind = holds(place), under = kids(place);
  if (!kind) return place;
  if (kind === 'records' || kind === 'lines') return [filled(`${place}[]`, later)];
  if (kind === 'list') return under.length ? [filled(`${place}[]`, later)] : [place];
  const out = {};
  for (const k of under) out[k.slice(k.lastIndexOf('.') + 1).replace('*', 'any')] = filled(k, later);
  if (later && kind === 'object') out.later = `later:${place}`;
  return out;
}
const words = v => (v !== null && typeof v === 'object' ? Object.values(v).flatMap(words) : [v]);
function whole(later) {
  const plan = filled('', later);
  plan.plantings[0].varietyId = plan.varieties[0].id;   // only the varieties in use go
  plan.lrfNext.crew.open.any.kind = 'cant';
  return plan;
}
const out = later => new Set(words(copyOf(whole(later))).filter(w => typeof w === 'string'));

check('no price, cost, order, customer, supplier, note, lab result or setting of a house is in it', () => {
  const PRIVATE = /price|cost|customer|supplier|sku|url|buy|note|sale|share$|mk$|lab|soil|compost|prod|seedUse|seedInventory|lots|liquidFeed|liveTrayPlans|planId|rowId|settings\.place|webImport|photo|runs|facts|houses/i;
  // how much of a crop is fit to sell, and how a mix is shared out, are growing figures that an amount to pick is worked from
  const FINE = /^crops\[\]\.mk$|^assumptions\.sell\.\*\.(things\.\*\.)?share$/;
  const got = [...out()], bad = got.filter(w => PRIVATE.test(w) && !FINE.test(w));
  return [got.length > 200 && !bad.length, got.length, bad];
});
check('of the water, feed and climate book nothing goes but the To dos', () => {
  const got = [...out()].filter(w => /waterFeed|climate|houses/i.test(w) && !/^lrfNext\.waterFeed\.tasks|^settings\.features\.climate$/.test(w));
  return [!got.length, got];
});
check('what the plan comes to hold later stays on the farm, wherever it is put', () => {
  const got = [...out(true)].filter(w => w.startsWith('later:')), asked = words(whole(true)).filter(w => typeof w === 'string' && w.startsWith('later:'));
  return [!got.length && asked.length > 100, got, asked.length];
});
check('a figure that comes to hold records stays behind', () => {
  const plan = { ...FARM, plantings: FARM.plantings.map((p, i) => (i ? p : { ...p, ft: { feet: p.ft, paid: 12 }, use: [{ kitchen: 'Corner Bistro' }] })) }, p = copyOf(plan).plantings[0];
  return [!('ft' in p) && !('use' in p) && p.id === FARM.plantings[0].id, p];
});
check('no kitchen’s name is in it, and no price a planting was made at', () => {
  const text = JSON.stringify(copyOf(FARM)), names = (FARM.customers || []).map(c => c.name).filter(Boolean);
  return [names.length > 0 && !names.some(n => text.includes(n)) && !/"(price|prices|customerId|notes?|supplier|url|seedUse)":/.test(text), names];
});
check('making it leaves the plan as it was', () => {
  const before = JSON.stringify(FARM), copy = copyOf(FARM);
  copy.plantings[0].ft = -1;
  return JSON.stringify(FARM) === before;
});

// ── the same engine reads the same from it ──
const eng = make(FARM), lent = make(copyOf(FARM)), dates = r => r && [r.sow, r.potUp, r.harden, r.field, r.first, r.last, r.trays, r.cells, r.plants, r.seeds, r.rows, r.ft, r.c.dtm, r.c.name, r.b.id];
check('every planting has the same jobs on the same days, in the same bed, with the same trays, plants and seed', () => {
  const off = FARM.plantings.filter(p => { const q = lent.planting(p.id); return !q || !same(W.steps(eng, p), W.steps(lent, q)) || !same(dates(eng.evaluate(p)), dates(lent.evaluate(q))); });
  return [FARM.plantings.length > 500 && !off.length, off.length, off.slice(0, 3).map(p => p.id)];
});
check('each gives the same amount in the same unit, and leaves its bed the same day', () => {
  const said = (e, p) => { const y = e.yieldOf(p), r = e.evaluate(p); return [y && y.units, y && y.unit, e.unitOf(p), r && e.occupancyFrom(p, r), r && e.occupancyThrough(p, r)]; };
  const off = FARM.plantings.filter(p => !same(said(eng, p), said(lent, lent.planting(p.id))));
  return [!off.length, off.length, off.slice(0, 3).map(p => [p.id, said(eng, p), said(lent, lent.planting(p.id))])];
});
check('a tomato whose notes say it stops growing is picked as long on a helper’s phone, without the notes', () => {
  const v = FARM.varieties.find(x => x.cropId === 'tomato'), p = FARM.plantings.find(x => x.cropId === 'tomato');
  const plan = { ...FARM, varieties: FARM.varieties.map(x => (x.id === v.id ? { ...x, notes: 'Determinate, bought for the canning order.', hw: undefined, harvestMode: undefined } : x)), plantings: FARM.plantings.map(x => (x.id === p.id ? { ...x, varietyId: v.id, hw: undefined, harvestMode: undefined } : x)) };
  const a = make(plan), copy = copyOf(plan), b = make(copy), mode = e => e.effective(e.planting(p.id)).harvestMode;
  return [mode(a) === 'window' && mode(b) === 'window' && mode(eng) !== undefined && !JSON.stringify(copy).includes('canning'), mode(a), mode(b)];
});

// ── a helper's own records on it ──
const say = e => ({ crop: p => e.crop(p.cropId).name, bed: b => (b ? String(b.bed) : ''), day: d => E.d2s(d) });
const sowings = FARM.plantings.filter(p => !p.done && !p.liveTray).map(p => ({ p, s: SL.sowing(eng, p) })).filter(({ s }) => s && s.kind === 'sow' && s.stockUnit === 'seeds' && FARM.seedInventory.lots.some(l => l.key === s.key && l.quantity > s.estimate * 2));
const { p: LEAF, s: SOWN } = sowings[0], due = E.d2s(SOWN.planned), TODAY = E.d2s(E.addDays(SOWN.planned, 20));
const rec = (seq, kind, more) => ({ seq, id: `rec-${kind}-00000000-${seq}`, kind, day: due, at: `${due}T13:0${seq}:00.000Z`, by: 'aaaaaaaa', name: 'Maya', data: {}, ...more });
const take = (plan, records) => T.take(plan, records, { engine: make(plan), make, today: TODAY, year: YEAR, stock: plan.seedInventory || null, say: say(make(plan)) }).plan;
const done = rec(1, 'done', { job: `sow|${LEAF.id}`, data: { name: 'Sow it', items: [{ id: LEAF.id, kind: 'sow' }] } });
const jobsOf = plan => { const e = make(plan); return W.steps(e, e.planting(LEAF.id)); };
check('a job a helper has done shows the same on their phone as on the farm’s, before and after the farm has it', () => {
  const farm = take(FARM, [done]), phone = take(copyOf(FARM), [done]);
  return [same(jobsOf(farm), jobsOf(phone)) && same(jobsOf(farm), jobsOf(copyOf(farm))) && !!jobsOf(phone).find(s => s.kind === 'sow').done, jobsOf(farm), jobsOf(phone)];
});
check('and taken back, it is to do again on both', () => {
  const back = rec(2, 'undo', { of: done.id }), farm = take(FARM, [done, back]), phone = take(copyOf(FARM), [done, back]), later = take(copyOf(take(FARM, [done])), [back]);
  return [same(jobsOf(farm), jobsOf(FARM)) && same(jobsOf(phone), jobsOf(FARM)) && same(jobsOf(later), jobsOf(FARM)), jobsOf(later)];
});

check('how late a job was done is the same on both, also once the sowing before it has been taken back', () => {
  const both = x => ['sow', 'harden'].every(kind => W.steps(eng, x).some(s => s.kind === kind)), p = FARM.plantings.find(x => !x.done && !x.liveTray && both(x));
  const read = plan => { const e = make(plan); return W.steps(e, e.planting(p.id)); }, today = E.d2s(E.addDays(eng.evaluate(p).field, 40));
  const put = (plan, r) => T.take(plan, [r], { engine: make(plan), make, today, year: YEAR, stock: plan.seedInventory || null, say: say(make(plan)) }).plan;
  const late = (plan, kind, seq) => rec(seq, 'done', { day: E.d2s(E.addDays(read(plan).find(s => s.kind === kind).planned, 2)), job: `${kind}|${p.id}`, data: { name: 'Late', items: [{ id: p.id, kind }] } });
  const sown = late(FARM, 'sow', 1), one = put(FARM, sown), two = put(one, late(one, 'harden', 2)), back = put(two, rec(3, 'undo', { of: sown.id }));
  const told = plan => read(plan).find(s => s.kind === 'harden').late;
  return [told(two) === 2 && told(back) !== null && !read(back).find(s => s.kind === 'sow').done && same(read(two), read(copyOf(two))) && same(read(back), read(copyOf(back))), told(two), told(back), told(copyOf(back))];
});
check('a pick, an added job and a “Can’t do it” are taken back on both alike, sent before the copy was made or after', () => {
  const bed = FARM.beds.find(b => b.gardenId), list = [rec(3, 'job', { data: { text: 'Mend the door', bedId: bed.id } }), rec(4, 'cant', { job: 'x', data: { name: 'Sow it', items: [{ id: LEAF.id, kind: 'sow' }], why: 'No time today' } }), rec(5, 'pick', { data: { name: 'Pick', picks: [] } })];
  const backs = list.map((r, i) => rec(6 + i, 'undo', { of: r.id })), left = plan => { const n = plan.lrfNext; return [Object.keys(((n.waterFeed || {}).tasks || {})).filter(id => id.startsWith('crew-')).length, Object.values(n.crew.open).filter(x => x.kind === 'cant').length]; };
  const farm = take(FARM, list), copy = copyOf(farm);
  return [same(left(farm), [1, 1]) && same(left(copy), [1, 1]) && same(left(take(farm, backs)), [0, 0]) && same(left(take(copy, backs)), [0, 0]) && same(left(take(copyOf(FARM), [...list, ...backs])), [0, 0]), left(copy), left(take(copy, backs))];
});

// ── To dos ──
const TASKS = {
  'season-vents': { id: 'season-vents', source: 'plan', created: `${TODAY}T10:00:00.000Z`, auto: { text: 'Open the vents', at: `${TODAY}T10:00:00.000Z` } },
  'mine': { id: 'mine', source: 'me', created: `${TODAY}T10:00:00.000Z`, body: { text: 'Call the bank', note: 'about the loan', due: TODAY, at: `${TODAY}T10:00:00.000Z` } },
  'fence': { id: 'fence', source: 'me', created: `${TODAY}T10:00:00.000Z`, body: { text: 'Mend the fence', note: 'ask what the post costs', who: 'Ben', gardenId: FARM.gardens[0].id, due: TODAY, at: `${TODAY}T10:00:00.000Z` } },
  'theirs': { id: 'theirs', source: 'crew', created: `${TODAY}T10:00:00.000Z`, who: 'Maya', rec: 'rec-job-00000000-1', body: { text: 'More twine', due: TODAY, at: `${TODAY}T10:00:00.000Z` } }
};
const withTasks = { ...FARM, lrfNext: { ...FARM.lrfNext, waterFeed: { ...(FARM.lrfNext || {}).waterFeed, tasks: TASKS } } };
check('the To dos of a garden go, with no note and nobody’s name but who added one; one with no garden is the grower’s own', () => {
  const book = copyOf(withTasks).lrfNext.waterFeed, got = book.tasks, text = JSON.stringify(got), listed = K.tasks(book).map(t => t.text).sort();
  return [same(Object.keys(book), ['tasks']) && same(listed, ['Mend the fence', 'More twine', 'Open the vents']) && !/bank|loan|costs|Ben/.test(text) && got.theirs.who === 'Maya', got, listed];
});

// ── what to pick ──
check('what goes out is an amount of a crop on a day, and for nobody by name', () => {
  const got = C.make(FARM, 'jobs', [{ day: TODAY, orders: ['Corner Bistro'], crops: [{ key: 'basil|bunch', name: 'Basil', unit: 'bunch', total: 12, need: 8, kitchens: [{ name: 'Corner Bistro', amount: 12, note: 'for a party' }] }] }]);
  return [same(got.picks, [{ day: TODAY, crops: [{ key: 'basil|bunch', name: 'Basil', unit: 'bunch', total: 12, need: 8 }] }]) && got.kind === 'jobs' && got.v === C.VERSION, got.picks];
});
check('of what the crew’s records left for the grower, only a job that can’t be done is told', () => {
  const plan = { ...FARM, lrfNext: { ...FARM.lrfNext, crew: { upTo: 4, open: { a: { kind: 'cant', name: 'Maya', why: 'No seed' }, b: { kind: 'waits', name: 'Ben', why: 'The bed is gone' } } } } }, got = copyOf(plan).lrfNext.crew;
  return [got.upTo === 4 && same(Object.keys(got.open), ['a']) && got.open.a.why === 'No seed', got];
});

// ── what the grower's own device sends (js/crew.js), with the order book as js/orders.js reads it ──
/** js/crew.js on a stand-in app: an order book with a day last week that has left the farm, one that has not, today's and next week's. */
function desk(o = {}) {
  const day = n => E.d2s(E.addDays(E.s2d(TODAY), n)), order = (d, dispatchedAt) => ({ state: 'final', day: d, name: 'Corner Bistro', lines: [], ...(dispatchedAt ? { dispatchedAt } : {}) });
  const book = { orders: [order(day(-14), 'x'), order(day(-13)), order(TODAY), order(day(7))] }, real = req('orders.js'), heard = [];
  const d = { book: o.book === undefined ? book : o.book, asked: 0, stamp: 'one', worked: 0, day };
  global.LRFForecast = {};
  global.LRFWeek = W;
  global.LRFCrewCopy = C;
  global.LRFOrders = { deliveryDays: real.deliveryDays, enabled: () => o.orders !== false, lastBook: () => d.book, bookIsOld: () => d.read !== d.stamp,
    wanted: () => { d.worked += 1; return new Map([['basil|bunch', { name: 'Basil', unit: 'bunch', total: 12, need: 8, kitchens: [{ name: 'Corner Bistro', amount: 12 }] }]]); },
    readBook: () => { d.asked += 1; return o.down ? Promise.reject(new Error('down')) : Promise.resolve().then(() => { d.read = d.stamp; d.book = book; }); } };
  global.LRFApp = { state: { plan: FARM }, today: () => TODAY, sync: () => ({ chefBase: () => d.stamp }), syncInfo: () => ({ crew: 1, status: 'in-step', busy: false, ...d.info }), on: (name, fn) => heard.push(fn) };
  delete require.cache[require.resolve(path.join(APP, 'js', 'crew.js'))];
  req('crew.js');
  d.look = async () => { heard.forEach(fn => fn()); await new Promise(resolve => { setImmediate(resolve); }); };
  d.copies = () => global.LRFCrew.copies();
  return d;
}
async function sent() {
  const d = desk(), first = d.copies(), jobs = JSON.parse(first.texts().jobs), walk = JSON.parse(first.texts().walk);
  check('the crew is sent what goes out this week and later, and an earlier day that has not left yet, with no kitchen’s name', () => [same(jobs.picks.map(x => x.day), [d.day(-13), TODAY, d.day(7)]) && !JSON.stringify(jobs).includes('Bistro') && jobs.kind === 'jobs' && walk.kind === 'walk' && first.m === C.VERSION, jobs.picks]);
  const worked = d.worked, again = d.copies();
  check('it is worked again only when the book is another, and then it is another copy', () => {
    const kept = d.worked === worked && again.key === first.key;
    d.book = { orders: d.book.orders.slice(0, 3) };
    return [kept && d.copies().key !== first.key, kept];
  });
  const late = desk({ book: null }), before = late.copies();
  late.info = { busy: true };
  await late.look();
  const held = late.asked;
  late.info = {};
  await late.look();
  await late.look();
  const got = late.copies();
  check('nothing goes before the order book has been read, and it is read once for each plan, never while the plan is being sent', () => [before === null && held === 0 && late.asked === 1 && got !== null && JSON.parse(got.texts().jobs).picks.length === 3, before, held, late.asked]);
  const down = desk({ book: null, down: true });
  await down.look();
  check('where the book can’t be read the jobs go without it', () => [down.copies() !== null && JSON.parse(down.copies().texts().jobs).picks === null, down.copies()]);
  await down.look();
  await down.look();
  const twice = down.asked;
  down.stamp = 'two';
  await down.look();
  check('a book that can’t be read is asked for again with the next plan, and not at every look', () => [twice === 1 && down.asked === 2, twice, down.asked]);
  // one desk at a time: js/crew.js reads the order book that is loaded now
  const none = desk({ orders: false, book: null });
  await none.look();
  check('a farm with no restaurants’ orders sends the jobs at once', () => [none.asked === 0 && JSON.parse(none.copies().texts().jobs).picks === null, none.asked]);
  const nobody = desk({ book: null });
  nobody.info = { crew: 0 };
  await nobody.look();
  check('with nobody let in no book is asked for', () => [nobody.asked === 0, nobody.asked]);
}
sent().catch(error => { fail.push(String(error && error.stack || error).slice(0, 400)); }).finally(() => { finished = true; });
