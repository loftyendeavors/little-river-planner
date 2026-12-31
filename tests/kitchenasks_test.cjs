/* What kitchens ask for and the answers they are given (js/kitchenasks.js), on the made-up farm. The kitchens and their asks are made up.
   usage: node kitchenasks_test.cjs <app-dir> <plan.json> */
'use strict';
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const js = name => require(path.join(path.resolve(process.argv[2]), 'js', name));
global.window = global;
global.addEventListener = () => {};
const Lib = js('library.js'), E = js('engine.js'), F = js('forecast.js'), M = js('merge.js'), Shape = js('planshape.js'), K = js('kitchenasks.js'), Links = js('cheflinks.js');
const farm = { ...JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), customers: [{ id: 'marsh', name: 'Marsh Table' }, { id: 'guest', name: 'Guest Kitchen' }, { id: 'stand', name: 'Farm Stand', kind: 'retail' }] };
const out = [], check = (name, run) => { try { run(); out.push({ name, ok: true }); } catch (e) { out.push({ name, ok: false, why: e.message.slice(0, 600) }); } };

const list = (id, text, more = []) => ({ restaurant: { id }, year: 2027, notes: [{ side: 'chef', planning: true, at: '2027-01-02T10:00:00Z', text }, ...more] });
const plan = answers => ({ ...farm, lrfNext: { ...(farm.lrfNext || {}), ...(answers ? { kitchenAnswers: answers } : {}) } });
function look(inbox, answers = {}, extra = {}, today = '2027-01-05') {
  const p = { ...plan(answers), ...extra }, eng = E.create(p, Lib), model = F.kept(eng, { use: 'commercial' });
  return K.read({ inbox, crops: Links.catalog(p, eng, model, 'library'), plan: p, eng, model, today });
}
const of = (kitchens, id, name) => kitchens.find(k => k.id === id).asks.find(a => a.name === name);
const MARSH = list('marsh', 'Season planning · 5 crops\nCarrots · 20 bunches a week · Jul – Aug\nBasil · 10 lb a week · Jun – Aug · small leaves\nCilantro\nHusk cherries · 5 pints a week\nLettuce · 900 lb a week · Jul\n“We open May 20.”');

const batch = (items, current = true) => ({ restaurant: { id: 'marsh' }, year: 2027, current, batch: { id: 'b', at: '2027-01-04T10:00:00Z', items } });
const item = (row, unit, dates, amount, more = {}) => ({ kind: 'amount', row, variant: '', unit, dates, amount, name: 'Basil', variantName: '', ...more });
check('a Season Planning list is read crop by crop: the amount, the months, the words, and what the farm does not grow', () => {
  const [marsh, guest, ...rest] = look({ conversations: [MARSH] });
  assert.equal(rest.length, 0, 'a farm stand asks for nothing');
  assert.deepEqual([marsh.asks.length, guest.asks.length, marsh.note], [5, 0, 'We open May 20.']);
  const basil = of([marsh], 'marsh', 'Basil'), husk = of([marsh], 'marsh', 'Husk cherries'), lettuce = of([marsh], 'marsh', 'Lettuce');
  assert.deepEqual([basil.crop, basil.unit, basil.amount, basil.words, basil.weeks.length, basil.weeks[0].key], ['basil', 'lb', 10, 'small leaves', 13, '2027-06-07']);
  assert.deepEqual([husk.crop, husk.row, husk.weeks.length], ['', null, 0]);
  assert.deepEqual([lettuce.apart, lettuce.weeks.every(w => !w.short)], [true, true], 'pounds are not held against heads');
});
check('a crop left off a kitchen’s page says why, and one on it is named by the line it is ordered by', () => {
  const p = { ...plan(), customers: [{ id: 'marsh', name: 'Marsh Table', kind: 'wholesale', share: 20 }] }, eng = E.create(p, Lib), model = F.kept(eng, { use: 'commercial' });
  const sheet = share => {
    const told = [], out = Links.buildSheet({ ...p, customers: [{ ...p.customers[0], share }] }, eng, 'marsh', model, { mode: 'live', hidden: [], kinds: ['veg', 'micro', 'flower'] }, told);
    return { told, ids: [...out.crops, ...(out.trays?.mixes || [])].map(c => c.id).sort() };
  };
  const some = sheet(20), none = sheet(0);
  assert.deepEqual(some.told.filter(x => x.id).map(x => x.id).sort(), some.ids);
  assert.ok(some.ids.length > 20 && none.ids.length === 0, 'no share, and nothing is on it');
  assert.ok(some.told.some(x => x.why === 'little') && !some.told.some(x => !x.id && !x.why), JSON.stringify(some.told.filter(x => x.why)));
});
check('a week is short under 80% of what is asked, and an open ask is every week there is some', () => {
  const kitchens = look({ conversations: [MARSH] }), carrots = of(kitchens, 'marsh', 'Carrots'), cilantro = of(kitchens, 'marsh', 'Cilantro');
  assert.deepEqual(carrots.weeks.map(w => [w.key.slice(5), w.have, w.short]), [['07-05', 38, false], ['07-12', 38, false], ['07-19', 26, false], ['07-26', 16, false], ['08-02', 0, true], ['08-09', 0, true], ['08-16', 0, true], ['08-23', 0, true], ['08-30', 0, true]]);
  assert.ok(cilantro.weeks.length > 10 && cilantro.weeks.every(w => w.have > 0 && w.asked === 0));
});
const Promised = js('promise.js'), Asked = js('asked.js');
check('a crop promised two weeks ahead: later weeks are likely, never short, and not approved unless the grower picks them', () => {
  const settings = Promised.put(farm.settings, 'basil|lb', 2), inbox = { batches: [batch([item('basil', 'lb', ['2027-06-28', '2027-07-05', '2027-07-12', '2027-07-19'], 900)])] };
  const at = (more, day) => look(inbox, {}, more, day)[0].asks[0], was = at({}, '2027-06-27'), now = at({ settings }, '2027-06-27');
  assert.deepEqual(was.weeks.map(w => [w.key.slice(5), w.short, !!w.likely]), [['06-28', true, false], ['07-05', true, false], ['07-12', true, false], ['07-19', true, false]]);
  assert.deepEqual(now.weeks.map(w => [w.key.slice(5), w.short, !!w.likely]), [['06-28', true, false], ['07-05', true, false], ['07-12', false, true], ['07-19', false, true]]);
  assert.deepEqual([was.sign, was.weeks.map(w => [w.asked, w.have])], [now.sign, now.weeks.map(w => [w.asked, w.have])], 'the ask itself reads the same');
  assert.deepEqual(K.canOf(now), []);
  assert.deepEqual(Object.keys(K.give({}, now, 'yes', { weeks: ['2027-07-12'] })[now.key].weeks), ['2027-07-12']);
  assert.deepEqual(at({ settings }, '2027-07-05').weeks.map(w => [w.key.slice(5), w.short]), [['07-05', true], ['07-12', true], ['07-19', true]], 'a week gets its amount on its Monday less two weeks');
  // the Forecast's Asked keeps the ask and calls it short from that day on
  const p = { ...plan(), settings }, eng = E.create(p, Lib), model = F.kept(eng, { use: 'commercial' });
  const ledger = Asked.read(model, eng, { batches: inbox.batches, today: '2027-06-27' }).rows.get('basil|lb');
  assert.deepEqual([...ledger.weeks].map(([key, w]) => [key.slice(5), w.asked, w.missing > 0]), [['06-28', 900, true], ['07-05', 900, true], ['07-12', 900, false], ['07-19', 900, false]]);
});
check('a promise is a whole number of weeks, kept by the row, 0 where advice was left, and leaves nothing behind when it is taken back', () => {
  const one = Promised.put({ year: 2027 }, 'basil|lb', 3), two = Promised.put(one, 'kale|bunch', 1);
  assert.deepEqual(two, { year: 2027, promised: { 'basil|lb': 3, 'kale|bunch': 1 } });
  assert.deepEqual([Promised.put(two, 'basil|lb', 3) === two, Promised.put(Promised.put(two, 'basil|lb', null), 'kale|bunch', null)], [true, { year: 2027 }]);
  const left = Promised.put(two, 'basil|lb', 0);
  assert.deepEqual([Promised.answer({ settings: left }, 'basil|lb'), Promised.weeksOf({ settings: left }, 'basil|lb'), Promised.answer({ settings: left }, 'pea|lb')], [0, 0, null]);
  for (const bad of [-1, 1.5, 54, '2']) assert.throws(() => Promised.put({}, 'basil|lb', bad));
  for (const promised of [null, 'x', { 'basil|lb': '2' }, { 'basil|lb': 0 }]) assert.equal(Promised.weeksOf({ settings: { promised } }, 'basil|lb'), 0);
});
check('a kitchen’s sheet is the same with a promise as without, and the promises are listed by the sheet’s own names', () => {
  const p = { ...plan(), customers: [{ id: 'marsh', name: 'Marsh Table', kind: 'wholesale', share: 20 }] }, setup = { mode: 'live', hidden: [], kinds: ['veg', 'micro', 'flower'] };
  const sheet = settings => { const q = { ...p, settings }, eng = E.create(q, Lib); return Links.buildSheet(q, eng, 'marsh', F.kept(eng, { use: 'commercial' }), setup); };
  const was = sheet(p.settings), eng = E.create(p, Lib), tray = F.kept(eng, { use: 'commercial' }).rows.find(r => r.group === 'micro' && (was.trays?.mixes || []).some(m => m.id === r.cropId));
  assert.ok(tray, 'the farm sells a tray');
  const settings = Promised.put(Promised.put(p.settings, 'basil|lb', 2), tray.key, 4);
  assert.deepEqual(sheet(settings), was);
  assert.deepEqual(Promised.list({ settings }, eng), { basil: 2, [tray.cropId]: 4 });
  // sold by another unit too: one promise covers both, unless the other has its own
  assert.deepEqual(['lb', 'bunch'].map(unit => Promised.ahead({ settings }, eng, { cropId: 'basil', unit })), [2, 2]);
  assert.deepEqual(['lb', 'bunch'].map(unit => Promised.ahead({ settings: Promised.put(settings, 'basil|bunch', 5) }, eng, { cropId: 'basil', unit })), [2, 5]);
  // sold by another unit since: the promise made by the old one still holds the crop back, the shorter of two, unless the new one was answered
  const moved = more => Promised.ahead({ settings: { promised: { 'basil|bunch': 3, 'basil|each': 2, ...more } } }, eng, { cropId: 'basil', unit: 'lb' });
  assert.deepEqual([moved(), moved({ 'basil|lb': 0 }), moved({ 'basil|lb': 4 })], [2, 0, 4]);
  assert.deepEqual(Promised.list({ settings: { promised: { 'basil|lb': 0, 'no such|lb': 2, 'x y|lb': 3 } } }, eng), {});
});
check('a promised crop whose harvest is gone stays on the sheet with nothing in any week; without a promise, or hidden, it goes', () => {
  const p = { ...plan(), customers: [{ id: 'marsh', name: 'Marsh Table', kind: 'wholesale', share: 20 }] }, settings = Promised.put(p.settings, 'basil|lb', 2);
  const basil = (more, hidden = []) => { const q = { ...p, ...more }, eng = E.create(q, Lib); return Links.buildSheet(q, eng, 'marsh', F.kept(eng, { use: 'commercial' }), { mode: 'live', hidden, kinds: ['veg'] }).crops.find(c => c.id === 'basil'); };
  const had = basil({ settings }), gone = { settings, plantings: p.plantings.filter(x => x.cropId !== 'basil') }, small = { settings, customers: [{ ...p.customers[0], shares: { basil: 0.01 } }] };
  for (const now of [basil(gone), basil(small)]) {
    assert.ok(now, 'it stays');
    assert.deepEqual([now.weekly.every(n => n === 0), now.weekly.length, now.varieties, now.name, now.unit, now.price, now.min], [true, had.weekly.length, undefined, had.name, had.unit, had.price, had.min]);
  }
  // by a unit a kitchen can't order by, it is left off as it would be with a harvest: the service refuses a whole sheet for one such line
  for (const unit of ['stem', 'tray']) {
    const by = { ...gone, settings: Promised.put(p.settings, 'basil|' + unit, 2), customers: [{ ...p.customers[0], prices: { basil: { unit, price: 3 } } }] };
    assert.equal(basil(by), undefined, unit);
  }
  const none = { ...gone, customers: [{ ...p.customers[0], shares: { basil: 0 } }] };
  assert.deepEqual([basil({ ...gone, settings: p.settings }), basil(gone, ['basil']), basil(none)], [undefined, undefined, undefined]);
});
check('a yes keeps its weeks and amount, moves nothing else, and says so in the chef’s words', () => {
  const inbox = { conversations: [MARSH] }, kitchens = look(inbox), before = F.kept(E.create(plan(), Lib), { use: 'commercial' });
  let answers = {};
  for (const [name, say] of [['Carrots', 'yes'], ['Basil', 'yes'], ['Cilantro', 'hold'], ['Husk cherries', 'no']]) answers = K.give(answers, of(kitchens, 'marsh', name), say, { today: '2027-01-05' });
  const after = look(inbox, answers), carrots = of(after, 'marsh', 'Carrots');
  assert.deepEqual(carrots.answer.weeks, { '2027-07-05': 20, '2027-07-12': 20, '2027-07-19': 20, '2027-07-26': 20 });
  assert.equal(K.letter(after[0].asks), 'Carrots: yes, 20 bunches a week, until August 1.\nBasil: yes, 10 lb a week, June to August.\nI’ll let you know about cilantro.\nNo husk cherries this season.');
  const now = F.kept(E.create(plan(answers), Lib), { use: 'commercial' });
  assert.deepEqual(now.rows.map(r => [r.key, r.total, r.worth]), before.rows.map(r => [r.key, r.total, r.worth]));
  assert.deepEqual(Shape.check(plan(answers)).filter(x => /kitchen/.test(x.where)), []);
});
check('weeks left out and another amount are said as they are', () => {
  const basil = of(look({ conversations: [MARSH] }), 'marsh', 'Basil'), keys = basil.weeks.map(w => w.key), say = weeks => K.letter([{ ...basil, answer: K.give({}, basil, 'yes', { weeks, amount: 8 })[basil.key] }]);
  assert.equal(say(keys.slice(4, 6)), 'Basil: yes, 8 lb a week, July 5 to July 18.');
  assert.equal(say(keys.slice(9)), 'Basil: yes, 8 lb a week, from August 9.');
  assert.equal(say(keys.filter((k, i) => i !== 3 && i !== 7)), 'Basil: yes, 8 lb a week, June to August, all but the weeks of June 28 and July 26.');
  assert.equal(say([...keys.slice(0, 2), ...keys.slice(4, 6)]), 'Basil: yes, 8 lb a week, June 7 to June 20 and July 5 to July 18.');
  assert.throws(() => K.give({}, of(look({ conversations: [MARSH] }), 'marsh', 'Husk cherries'), 'yes'));
});
check('what one kitchen is told yes to is not there for the next; its own order and its yes count once', () => {
  const inbox = { conversations: [MARSH, list('guest', 'Season planning · 1 crop\nCarrots · 20 bunches a week · Jul')] };
  const answers = K.give({}, of(look(inbox), 'marsh', 'Carrots'), 'yes'), order = (buyerId, buyer, amount) => ({ id: buyerId, buyerId, buyer, week: '2027-07-05', product: 'carrot|bunch', cropId: 'carrot', name: 'Carrots', unit: 'bunch', amount });
  const seen = demand => { const p = { ...plan(answers) }; p.lrfNext.buyerDemand = demand; const r = look(inbox, answers, { lrfNext: p.lrfNext }); return ['guest', 'marsh'].map(id => of(r, id, 'Carrots').weeks[0].have); };
  assert.deepEqual(seen([]), [18, 38]);
  assert.deepEqual(seen([order('marsh', 'Marsh Table', 12)]), [18, 38]);
  assert.deepEqual(seen([order('name/marsh  table', 'marsh  table', 12)]), [18, 38], 'also typed with two spaces');
  assert.deepEqual(seen([order('marsh', 'Marsh Table', 30), order('name/else', 'Else', 5)]), [3, 33]);
});
check('what a kitchen was told yes to is held for it while its page is paused, and in the forecast of the next season', () => {
  const GUEST = list('guest', 'Season planning · 1 crop\nCarrots · 20 bunches a week · Jul'), both = { conversations: [MARSH, GUEST] };
  const answers = K.give({}, of(look(both), 'marsh', 'Carrots'), 'yes'), first = (inbox, a) => of(look(inbox, a), 'guest', 'Carrots').weeks[0].have;
  assert.equal(first({ conversations: [GUEST] }, answers), 18);
  assert.equal(first({ conversations: [GUEST] }, { '2026/marsh/carrot|bunch': answers['2027/marsh/carrot|bunch'] }), 18);
  assert.equal(first({ conversations: [list('marsh', 'Season planning · 1 crop\nBasil'), GUEST] }, answers), 38, 'a crop it no longer asks for is free again');
  const [key, yes] = Object.entries(answers)[0], eight = { ...yes, asked: 'old', at: '2027-01-01', weeks: { ...yes.weeks, '2027-07-05': 8 } };
  for (const year of ['2027', '2026']) {
    const at = k => k.replace('2027', year), other = at('2027/marsh/carrot|any');
    assert.equal(first({ conversations: [GUEST] }, { [other]: eight, [at(key)]: { ...yes, at: '2027-01-05' } }), 18, 'the last yes, not both');
    assert.equal(first({ conversations: [GUEST] }, { [at(key)]: { ...yes, at: '2027-01-05' }, [other]: { ...eight, answer: 'no', at: '2027-01-06' } }), 38, 'a no after it');
  }
});
check('an ask with nothing left for it still waits for its answer, and an answer given to it before is still sent', () => {
  const sold = { lrfNext: { buyerDemand: look({ conversations: [MARSH] })[0].asks.find(a => a.name === 'Cilantro').weeks.map((w, i) => ({ id: 's' + i, buyerId: 'name/else', buyer: 'Else', product: 'cilantro|bunch', week: w.key, amount: 1e5 })) } };
  const inbox = { conversations: [MARSH] }, held = K.give({}, of(look(inbox), 'marsh', 'Cilantro'), 'hold');
  const none = of(look(inbox, {}, sold), 'marsh', 'Cilantro');
  assert.deepEqual([none.weeks.length, K.canOf(none).length, none.answer], [0, 0, null]);
  assert.equal(K.letter(look(inbox, held, { lrfNext: { ...sold.lrfNext, kitchenAnswers: held } })[0].asks), 'I’ll let you know about cilantro.');
});
check('weeks with others between them are said apart, and a yes to no amount promises no more than there is', () => {
  const kitchens = look({ conversations: [MARSH] }), cilantro = of(kitchens, 'marsh', 'Cilantro'), at = keys => cilantro.weeks.filter(w => keys.includes(w.key));
  const open = { ...cilantro, weeks: at(cilantro.weeks.slice(0, 2).concat(cilantro.weeks.slice(-1)).map(w => w.key)) }, say = a => K.letter([{ ...a, answer: K.give({}, a, 'yes', { weeks: a.weeks.map(w => w.key) })[a.key] }]);
  assert.equal(say(open), 'Cilantro: yes, as much as we have, May 17 to May 23, May 31 to June 6 and November 15 to November 21.');
  const basil = of(look({ batches: [batch([item('basil', 'lb', ['2027-06-07', '2027-06-28'], 10)])] }), 'marsh', 'Basil');
  assert.equal(say(basil), 'Basil: yes, 10 lb a week, June 7 to June 13 and June 28 to July 4.');
  const split = of(look({ conversations: [list('marsh', 'Season planning · 1 crop\nBasil · 5 lb a week · Jun, Aug')] }), 'marsh', 'Basil');
  assert.equal(say(split), 'Basil: yes, 5 lb a week, June and August.');
  assert.equal(K.weekWords(split, split.weeks.slice(1, 5).map(w => w.key)), 'June 14 to July 4 and August 2 to August 8');
});
check('a yes never sent is asked again once its weeks are over, and what is left of one is all the letter says', () => {
  const answers = K.give({}, of(look({ conversations: [MARSH] }), 'marsh', 'Carrots'), 'yes'), later = today => of(look({ conversations: [MARSH] }, answers, {}, today), 'marsh', 'Carrots');
  assert.equal(later('2027-08-02').answer, null);
  assert.equal(K.letter([later('2027-07-20')]), 'Carrots: yes, 20 bunches a week, until August 1.');
});
check('stems are held against a flower counted singly', () => {
  const flower = { key: 'zinnia|each', cropId: 'zinnia', group: 'flower', unit: 'each' };
  const p = plan(), eng = E.create(p, Lib), kept = F.kept(eng, { use: 'commercial' }), model = { ...kept, rows: kept.rows.filter(r => r.cropId === 'zinnia').map(r => ({ ...r, ...flower })) };
  const [marsh] = K.read({ inbox: { conversations: [list('marsh', 'Season planning · 1 crop\nZinnia · 9000 stems a week · Aug')] }, crops: Links.catalog(p, eng, kept, 'library'), plan: p, eng, model, today: '2027-01-05' });
  assert.deepEqual([marsh.asks[0].apart, marsh.asks[0].weeks.every(w => w.short)], [false, true]);
});
check('wanting more with no figure is an ask of its own', () => {
  const only = of(look({ batches: [batch([item('basil', 'lb', ['2027-06-07'], 0, { kind: 'more' })])] }), 'marsh', 'Basil');
  assert.deepEqual([only.more, only.weeks.length, only.amount], [true, 1, 0]);
  const beside = of(look({ batches: [batch([item('basil', 'lb', ['2027-06-07'], 10), item('basil', 'lb', ['2027-06-07'], 0, { kind: 'more' })])] }), 'marsh', 'Basil');
  assert.deepEqual([beside.more, beside.amount], [true, 10]);
  const after = of(look({ batches: [batch([item('basil', 'lb', ['2027-06-07'], 10), item('basil', 'lb', ['2027-06-14'], 0, { kind: 'more' })])] }), 'marsh', 'Basil');
  assert.equal(K.letter([{ ...after, answer: K.give({}, after, 'yes')[after.key] }]), 'Basil: yes, 10 lb a week, until June 13, and as much as we have, from June 14.');
});
check('months over the turn of the year are said in their order, with their year', () => {
  const ask = { amounts: {}, weeks: ['2026-12-28', '2027-01-04', '2027-01-11', '2027-02-01'].map(key => ({ key })) };
  assert.equal(K.spanWords(ask), 'December 2026 to February 2027');
});
check('a changed ask is asked again, and an answer to the old one no longer holds the harvest', () => {
  const told = K.sent(K.give({}, of(look({ conversations: [MARSH] }), 'marsh', 'Carrots'), 'yes'), look({ conversations: [MARSH] }, K.give({}, of(look({ conversations: [MARSH] }), 'marsh', 'Carrots'), 'yes'))[0].asks, '2027-01-06');
  const more = list('marsh', 'Season planning · 1 crop · replaces my earlier list\nCarrots · 30 bunches a week · Jul – Aug'), carrots = of(look({ conversations: [more] }, told), 'marsh', 'Carrots');
  assert.deepEqual([carrots.answer, carrots.was.told], [null, '2027-01-06']);
  const again = K.give(told, carrots, 'hold');
  assert.deepEqual([again[carrots.key].answer, again[carrots.key].was.answer, again[carrots.key].was.was], ['hold', 'yes', undefined]);
  assert.deepEqual(K.takeBack(again, look({ conversations: [more] }, again)[0].asks), told, 'taken back unsent, what the kitchen was told stands');
  assert.equal(K.sent(again, look({ conversations: [more] }, again)[0].asks, '2027-01-07')[carrots.key].was, undefined);
});
check('taking back leaves nothing of an answer never sent, and keeps those that were', () => {
  const inbox = { conversations: [MARSH] }, one = K.give({}, of(look(inbox), 'marsh', 'Carrots'), 'yes'), sent = K.sent(one, look(inbox, one)[0].asks, '2027-01-06'), two = K.give(sent, of(look(inbox, sent), 'marsh', 'Basil'), 'no');
  assert.deepEqual(K.takeBack(one, look(inbox, one)[0].asks), {});
  assert.deepEqual(K.takeBack(two, look(inbox, two)[0].asks), sent);
  assert.equal(K.letter(look(inbox, two)[0].asks), 'No basil this season.');
});
check('a long list is read whole or not at all, a dropped one leaves nothing asked, and a later note is the kitchen’s word', () => {
  const part = (i, n, text) => ({ side: 'chef', planning: true, at: '2027-01-03T10:00:00Z', text: `Season planning · 2 crops · part ${i} of ${n}\n${text}` });
  const names = notes => K.listOf(notes)?.lines.map(l => l.food);
  assert.deepEqual(names([part(1, 2, 'Basil · Jun'), part(2, 2, 'Carrots')]), ['Basil', 'Carrots']);
  assert.equal(names([...MARSH.notes, part(1, 2, 'Beets')]).length, 5);
  assert.equal(names([part(1, 2, 'Beets')]), undefined);
  assert.deepEqual(names([...MARSH.notes, { side: 'chef', planning: true, text: 'Season planning · Please drop my earlier list.' }]), []);
  assert.equal(look({ conversations: [list('marsh', MARSH.notes[0].text, [{ side: 'chef', at: '2027-01-04T10:00:00Z', text: 'More lettuce?' }, { side: 'farm', at: '2027-01-05T10:00:00Z', text: 'Yes' }])] })[0].note, 'More lettuce?');
});
check('amounts sent from the live page take the place of the list for that crop, week by week', () => {
  const items = [item('basil', 'lb', ['2027-06-07', '2027-06-14'], 10), item('basil', 'lb', ['2027-06-14'], 14, { kind: 'more' }), item('basil', 'lb', ['2027-06-21'], 4, { variant: 'g', variantName: 'Genovese' }), item('basil', 'lb', ['2027-06-21'], 6, { kind: 'more', variant: 'g', variantName: 'Genovese' }), { kind: 'suggest', text: 'Husk cherries, please' }];
  const kitchens = look({ batches: [batch(items)], conversations: [MARSH] }), basil = of(kitchens, 'marsh', 'Basil');
  assert.deepEqual([basil.weeks.map(w => [w.key.slice(5), w.asked]), basil.amount, basil.varies, basil.words], [[['06-07', 10], ['06-14', 14], ['06-21', 6]], 14, true, 'Genovese']);
  assert.equal(kitchens[0].asks.filter(a => a.crop === 'basil').length, 1);
  assert.equal(of(kitchens, 'marsh', 'Husk cherries, please').crop, '');
  assert.equal(K.letter([{ ...basil, answer: K.give({}, basil, 'yes')[basil.key] }]), 'Basil: yes, up to 14 lb a week, June 7 to June 27.');
});
check('a plan sent from an older page is not read, and that is said', () => {
  const [marsh] = look({ batches: [batch([item('basil', 'lb', ['2027-06-07'], 10)], false)] });
  assert.deepEqual([marsh.asks, marsh.stale], [[], true]);
});

// two devices, and an older planner, in the plan and in a saved file's own note
const base = { gardens: [], beds: [], plantings: [] }, yes = { answer: 'yes', name: 'Basil', unit: 'lb', product: 'basil|lb', asked: 'x', at: '2027-01-05', weeks: { '2027-06-07': 10 } };
for (const [where, put, get] of [['the plan', a => ({ ...base, lrfNext: a ? { kitchenAnswers: a } : {} }), p => p.lrfNext.kitchenAnswers], ['a saved file', a => ({ ...base, lrfNextKeep: { v: 1, keep: a ? { kitchenAnswers: a } : {} } }), p => p.lrfNextKeep.keep.kitchenAnswers]]) {
  check(`${where}: answers given on two devices both stay, and one answer is never half of each`, () => {
    const both = M.merge(put({}), put({ a: yes }), put({ b: { ...yes, name: 'Beets' } }));
    assert.deepEqual([both.ok, Object.keys(get(both.plan)).sort()], [true, ['a', 'b']]);
    const phone = { ...yes, answer: 'no' }, laptop = { ...yes, weeks: { '2027-06-14': 8 } }; delete phone.weeks;
    const met = M.merge(put({ a: yes }), put({ a: phone }), put({ a: laptop }));
    assert.deepEqual(get(met.plan).a, laptop);
    assert.ok(met.report.items.length);
  });
  check(`${where}: what a kitchen was told is never lost to an answer it was not told`, () => {
    const start = put({ a: yes }), told = { ...yes, told: '2027-01-06' }, hold = { ...yes, answer: 'hold' }, met = (a, b, from = start) => { const r = M.merge(from, put(a), put(b)); assert.ok(r.ok, r.why); return get(r.plan).a; }; delete hold.weeks;
    for (const flip of [(a, b) => met(a, b), (a, b) => met(b, a)]) {
      assert.deepEqual(flip({ a: told }, {}), told, 'taken back on the other');
      assert.deepEqual(flip({ a: told }, { a: hold }), { ...hold, was: told }, 'answered otherwise on the other');
      assert.deepEqual(flip({ a: { ...hold, told: '2027-01-07' } }, { a: told }), { ...hold, told: '2027-01-07' }, 'told on both: the later');
      assert.deepEqual(flip({ a: { ...hold, was: told } }, {}), { ...hold, was: told });
    }
    const sent = { ...hold, told: '2027-01-06' }, no = { ...hold, answer: 'no' }, before = put({ a: told });
    for (const pair of [[{ a: sent }, { a: { ...no, was: told } }], [{ a: { ...no, was: told } }, { a: sent }]]) assert.deepEqual(met(...pair, before), { ...no, was: sent }, 'sent anew on the same day');
    assert.deepEqual(met({ a: told }, { a: yes }, put({})), told, 'the same answer, sent from one of them');
    assert.deepEqual(met({ a: yes }, { a: told }, put({})), told);
  });
  check(`${where}: one taken back goes on the other device, and an older planner takes none away`, () => {
    const start = put({ a: yes });
    assert.deepEqual(get(M.merge(start, put({}), { ...start, note: 't' }).plan), {});
    for (const [a, b] of [[start, put(null)], [put(null), start]]) assert.deepEqual(get(M.merge(start, a, b).plan), { a: yes });
  });
}
check('answers that can’t be read are held at the door', () => {
  const held = answers => Shape.check({ ...base, lrfNext: { kitchenAnswers: answers } }).some(x => x.where === 'lrfNext.kitchenAnswers' && x.level === 'hold');
  assert.deepEqual([[], { a: 'yes' }, { a: { ...yes, name: { innerHTML: 'x' } } }, { a: { ...yes, weeks: { '2027-06-07': '10' } } }, { a: { ...yes, was: 'no' } }, { a: { ...yes, was: { ...yes, told: 'x' } } }, {}].map(held), [true, true, true, true, true, false, false]);
});
const failed = out.filter(x => !x.ok);
console.log(JSON.stringify({ passed: out.length - failed.length, of: out.length, failed: failed.map(x => x.name), details: failed }));
process.exit(failed.length ? 1 : 0);
