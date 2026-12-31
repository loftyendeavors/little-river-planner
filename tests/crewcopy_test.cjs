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
  // how much of a crop is fit to sell, and how a mix is shared out, are growing figures that an amount to pick is worked from; whether the farm shows its houses at all is a switch
  const FINE = /^settings\.features\.greenhouses$|^crops\[\]\.mk$|^assumptions\.sell\.\*\.(things\.\*\.)?share$/;
  const got = [...out()], bad = got.filter(w => PRIVATE.test(w) && !FINE.test(w));
  return [got.length > 200 && !bad.length, got.length, bad];
});
check('of the water, feed and climate book nothing goes but the To dos', () => {
  const got = [...out()].filter(w => /waterFeed|climate|houses/i.test(w) && !/^lrfNext\.waterFeed\.tasks|^settings\.features\.(climate|greenhouses)$/.test(w));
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
check('of the notes on a job a helper gets the ones that are shared, as they were shared, and no other', () => {
  const [a, b, c] = FARM.plantings, noted = { [a.id]: W.share(W.withNote(a, 'field', 'Use the blue trays'), 'field', true), [b.id]: W.withNote(b, 'field', 'Pay the crew late'), [c.id]: { ...W.share(W.withNote(c, 'field', 'Mind the hose'), 'field', true) } };
  noted[c.id] = W.withTask(noted[c.id], 'note', 'field', 'Written over by an older planner');
  const copy = copyOf({ ...FARM, plantings: FARM.plantings.map(p => noted[p.id] || p) }), text = JSON.stringify(copy), at = id => W.toldOf(copy.plantings.find(p => p.id === id), 'field');
  return [at(a.id) === 'Use the blue trays' && !at(b.id) && !at(c.id) && !/Pay the crew late|Mind the hose|Written over/.test(text), at(a.id), at(b.id), at(c.id)];
});
check('a part of the farm that is left out is left out on a helper’s phone', () => {
  const P = req('features.js'), off = P.rows(false).map(f => f.key), copy = copyOf({ ...FARM, settings: off.reduce((s, key) => P.set(s, key, false, '2026-05-01'), FARM.settings) });
  const on = off.filter(key => P.on(copy, key, false));
  return [off.length > 3 && !on.length, on];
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

check('days an older planner took from another crop’s page are counted as on the farm, and the page’s address stays there', () => {
  const plan = from => ({ ...FARM, varieties: FARM.varieties.map(v => ({ ...v, catalogDtm: 75, catalogDtmMax: undefined, catalogMaturityBasis: 'seed', _catalogTextBasis: 'transplant', catalogSourceChoice: undefined, maturitySource: from })) });
  const first = q => { const e = make(q); return FARM.plantings.map(p => { const r = e.evaluate(e.planting(p.id)); return r && E.d2s(r.first); }); };
  const taken = plan('https://seeds.example/peione-parsley-seed-5551.html'), farm = first(taken), copy = copyOf(taken), other = first(plan(''));
  return [farm.some((d, i) => d !== other[i]) && same(first(copy), farm) && same(first(copyOf(plan('https://seeds.example/'))), other) && !JSON.stringify(copy).includes('seeds.example'), farm.filter((d, i) => d !== other[i]).length];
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
  'season-2027-day-a': { id: 'season-2027-day-a', source: 'plan', created: `${TODAY}T10:00:00.000Z`, body: { text: 'Set House A’s day heat to 64 °F', due: TODAY, at: `${TODAY}T10:00:00.000Z` } },
  'walked': { id: 'walked', source: 'plan', created: `${TODAY}T10:00:00.000Z`, from: { walk: `${FARM.gardens[0].id}|${TODAY}`, key: 'job:tie' }, auto: { text: 'Tie in row 3', at: `${TODAY}T10:00:00.000Z` } },
  'mine': { id: 'mine', source: 'me', created: `${TODAY}T10:00:00.000Z`, body: { text: 'Call the bank', note: 'about the loan', due: TODAY, at: `${TODAY}T10:00:00.000Z` } },
  'fence': { id: 'fence', source: 'me', created: `${TODAY}T10:00:00.000Z`, body: { text: 'Mend the fence', note: 'ask what the post costs', who: 'Ben', gardenId: FARM.gardens[0].id, due: TODAY, at: `${TODAY}T10:00:00.000Z` } },
  'theirs': { id: 'theirs', source: 'crew', created: `${TODAY}T10:00:00.000Z`, who: 'Maya', rec: 'rec-job-00000000-1', body: { text: 'More twine', due: TODAY, at: `${TODAY}T10:00:00.000Z` } }
};
const withTasks = { ...FARM, lrfNext: { ...FARM.lrfNext, waterFeed: { ...(FARM.lrfNext || {}).waterFeed, tasks: TASKS } } };
check('the To dos of a garden go, with no note and nobody’s name but who added one; one with no garden is the grower’s own, and what a house is to be set to stays on the farm', () => {
  const book = copyOf(withTasks).lrfNext.waterFeed, got = book.tasks, text = JSON.stringify(got), listed = K.tasks(book).map(t => t.text).sort();
  return [same(Object.keys(book), ['tasks']) && same(listed, ['Mend the fence', 'More twine', 'Tie in row 3']) && !/bank|loan|costs|Ben|heat/.test(text) && got.theirs.who === 'Maya', got, listed];
});

check('a spray that still holds its beds goes, by its place, its times and its label; one over for more than a day, a look, a release, and who sprayed how much stay', () => {
  const two = n => String(n).padStart(2, '0'), back = n => { const d = new Date(Date.now() - n * 86400000); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; }, places = [{ gardenId: FARM.gardens[0].id, bedIds: [], secret: 'x' }];
  const spray = (day, rei, phi) => ({ kind: 'spray', day, name: 'Radiant', product: 'radiant', epa: '62719-545', places, start: '08:00', end: '09:00', why: 'thrips', rei, phi, by: 'Ben', note: 'windy', mixed: { n: 4, unit: 'gal' }, at: `${day}T13:00:00.000Z` });
  // its hours ended a moment ago by this clock: by the farm's, a zone or more to the west, they may still run
  const then = new Date(Date.now() - 4 * 3600000), clock = `${two(then.getHours())}:${two(then.getMinutes())}`, day = `${then.getFullYear()}-${two(then.getMonth() + 1)}-${two(then.getDate())}`;
  const log = { ended: { ...spray(day, 1, 0), start: clock, end: clock }, days: spray(back(1), 4, 3), hours: spray(back(1), 72, 0), blank: spray(back(20), 4, null), over: spray(back(20), 4, 3), gone: { ...spray(back(1), 4, 3), gone: back(0) }, look: { kind: 'look', day: back(0), code: 'thrips', places }, hung: { kind: 'release', day: back(0), name: 'Swirskii', places } };
  const sprayed = { ...FARM, lrfNext: { ...FARM.lrfNext, waterFeed: { ...(FARM.lrfNext || {}).waterFeed, pests: { log, products: { radiant: { name: 'Radiant' } } } } } };
  const got = copyOf(sprayed).lrfNext.waterFeed.pests, bare = copyOf(FARM).lrfNext.waterFeed, walker = C.make(sprayed, 'walk').plan.lrfNext.waterFeed.pests;
  return [same(Object.keys(got), ['log']) && same(Object.keys(got.log).sort(), ['blank', 'days', 'ended', 'hours']) && same(got.log.days, { kind: 'spray', day: back(1), name: 'Radiant', places: [{ gardenId: FARM.gardens[0].id, bedIds: [] }], start: '08:00', end: '09:00', why: 'thrips', rei: 4, phi: 3, at: `${back(1)}T13:00:00.000Z` }) && !('pests' in bare) && same(walker, got), got];
});

// ── what to pick ──
check('what goes out is an amount of a crop on a day, and for nobody by name', () => {
  const got = C.make(FARM, 'jobs', [{ day: TODAY, orders: ['Corner Bistro'], crops: [{ key: 'basil|bunch', name: 'Basil', unit: 'bunch', total: 12, need: 8, kitchens: [{ name: 'Corner Bistro', amount: 12, note: 'for a party' }] }] }]);
  return [same(got.picks, [{ day: TODAY, crops: [{ key: 'basil|bunch', name: 'Basil', unit: 'bunch', total: 12, need: 8 }] }]) && got.kind === 'jobs' && got.v === C.VERSION, got.picks];
});
check('the crew is told the name the grower goes by, and nothing else of the crew card', () => {
  const got = copyOf({ ...FARM, lrfNext: { ...FARM.lrfNext, crew: { owner: 'Alex', undoFrom: 3, wentBack: { 'rec-1 p1': `${TODAY}T10:00:00.000Z` } } } }).lrfNext.crew;
  return [got.owner === 'Alex' && !('undoFrom' in got) && !('wentBack' in got), got];
});
check('of what the crew’s records left for the grower, only a job that can’t be done is told', () => {
  const plan = { ...FARM, lrfNext: { ...FARM.lrfNext, crew: { upTo: 4, open: { a: { kind: 'cant', name: 'Maya', why: 'No seed' }, b: { kind: 'waits', name: 'Ben', why: 'The bed is gone' } } } } }, got = copyOf(plan).lrfNext.crew;
  return [got.upTo === 4 && same(Object.keys(got.open), ['a']) && got.open.a.why === 'No seed', got];
});

// ── the farm walk ──
/** The filled plan as one kind of helper is sent it, with what the walk asks filled the same way. */
const walkCopy = (later, kind = 'walk') => C.make(whole(later), kind, null, { day: 'day', stops: { house: { leaks: [{ name: 'leak', zoneIds: ['z'], why: 'why', minutes: 'private', signs: [{ kind: 'rise', bedId: 'b', say: 'private' }] }], turgor: [], soil: { bedId: 'b', spot: 'middle', reading: 'private' } } } });
check('who walks the houses is sent what was read there and by whom, and of a valve only its name and beds', () => {
  const { walks, zones } = walkCopy().plan.lrfNext.waterFeed, zone = zones.any;
  return [['plants', 'soil', 'problems', 'answers', 'turgor', 'leaks', 'lowered', 'steps', 'pages'].every(part => walks.any[part].any.who) && same(Object.keys(zone).sort(), ['beds', 'gardenId', 'id', 'name']), [walks.any, zone]];
});
check('the week’s move and its answer, samples, a note under a find and what readings stand behind a question stay on the farm', () => {
  const got = walkCopy(true), { walks } = got.plan.lrfNext.waterFeed, said = JSON.stringify([walks, got.asks]);
  return [!/later:|note|private|settings|probe/i.test(said) && !['picks', 'set', 'samples', 'suggestions'].some(part => part in walks.any) && got.asks.stops.house.leaks[0].why === 'why' && got.asks.stops.house.soil.bedId === 'b', [walks, got.asks]];
});
check('a helper with the jobs alone is sent none of it', () => {
  const got = walkCopy(false, 'jobs');
  return [same(Object.keys(got.plan.lrfNext.waterFeed), ['tasks']) && !('asks' in got), [got.plan.lrfNext.waterFeed, got.asks]];
});

// ── what the grower's own device sends (js/crew.js), with the order book as js/orders.js reads it ──
/** js/crew.js on a stand-in app: an order book with a day last week that has left the farm, one that has not, today's and next week's. */
function desk(o = {}) {
  const day = n => E.d2s(E.addDays(E.s2d(TODAY), n)), order = (d, dispatchedAt) => ({ state: 'final', day: d, name: 'Corner Bistro', lines: [], ...(dispatchedAt ? { dispatchedAt } : {}) });
  const book = { orders: [order(day(-14), 'x'), order(day(-13)), order(TODAY), order(day(7))] }, real = req('orders.js');
  const d = { book: null, asked: 0, worked: 0, day };
  global.LRFForecast = {};
  global.LRFWeek = W;
  global.LRFCrewCopy = C;
  global.LRFOrders = { deliveryDays: real.deliveryDays, enabled: () => o.orders !== false, lastBook: () => d.book,
    wanted: () => { d.worked += 1; return new Map([['basil|bunch', { name: 'Basil', unit: 'bunch', total: 12, need: 8, kitchens: [{ name: 'Corner Bistro', amount: 12 }] }]]); },
    readBook: async () => { d.asked += 1; if (d.down) throw new Error('down'); d.book = book; } };
  global.LRFApp = { state: { plan: FARM }, today: () => TODAY, feature: () => o.water !== false };
  global.LRFWalkView = { asks: () => { d.read = (d.read || 0) + 1; return { house: { leaks: [{ name: 'North' }], turgor: [] } }; } };
  delete require.cache[require.resolve(path.join(APP, 'js', 'crew.js'))];
  req('crew.js');
  d.copies = () => global.LRFCrew.copies();
  d.ready = () => global.LRFCrew.ready().then(() => true, error => error.message);
  return d;
}
async function sent() {
  const d = desk(), unread = d.copies().key, ok = await d.ready(), first = d.copies(), jobs = JSON.parse(first.texts().jobs), walk = JSON.parse(first.texts().walk);
  check('the crew is sent what goes out this week and later, and an earlier day that has not left yet, with no kitchen’s name', () => [ok === true && same(jobs.picks.map(x => x.day), [d.day(-13), TODAY, d.day(7)]) && !JSON.stringify(jobs).includes('Bistro') && jobs.kind === 'jobs' && walk.kind === 'walk' && first.m === C.VERSION && first.key !== unread, jobs.picks]);
  const worked = d.worked, again = d.copies();
  check('it is worked again only when the book is another, and then it is another copy', () => {
    const kept = d.worked === worked && again.key === first.key;
    d.book = { orders: d.book.orders.slice(0, 3) };
    return [kept && d.copies().key !== first.key, kept];
  });
  d.down = true;
  const refused = await d.ready();
  check('a book that can’t be read is refused, not taken for one with nothing in it', () => [typeof refused === 'string' && /orders could not be read/.test(refused), refused]);
  // one desk at a time: js/crew.js reads the order book that is loaded now
  const none = desk({ orders: false });
  check('a farm with no restaurants’ orders sends the jobs with no book asked for', () => [none.asked === 0 && JSON.parse(none.copies().texts().jobs).picks === null, none.asked]);
  check('what the walk asks goes to whoever walks, and is worked again only as the hour or the plan is another', () => [walk.asks.day === TODAY && walk.asks.stops.house.leaks[0].name === 'North' && !('asks' in jobs) && d.read === 1, [walk.asks, d.read]]);
  const before = none.asked, fine = await none.ready();
  check('and is always ready to', () => [fine === true && none.asked === before, fine]);
  const dry = desk({ water: false });
  check('a farm that steers no water has no walk to send', () => [JSON.parse(dry.copies().texts().walk).asks === null && !dry.read, dry.read]);
}
sent().catch(error => { fail.push(String(error && error.stack || error).slice(0, 400)); }).finally(() => { finished = true; });
