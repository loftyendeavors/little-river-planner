// Run from the repository with node tools/chef_setup_test.cjs.
const assert = require('node:assert/strict');
const C = require('../js/cheflinks.js');
const Inbox = require('../js/chefinbox.js');
const E = require('../js/engine.js');
const F = require('../js/forecast.js');
const library = require('../js/library.js');
const plan = structuredClone(require('../tests/farm/data/backup-plan.json'));
const original = JSON.stringify(plan);
const engine = E.create(plan, library);
const model = F.kept(engine, { use: 'commercial' });
const customer = plan.customers.find(c => c.kind === 'wholesale');
const kitchen = customer.id;
const sheet = (mode, hidden = [], kinds = ['veg', 'micro']) =>
  C.buildSheet(plan, engine, kitchen, model, { mode, hidden, kinds });
const planned = sheet('planned');
const full = sheet('library');
assert.ok(full.planning.catalog.length > planned.planning.catalog.length);
assert.ok(planned.planning.catalog.every(c => c.scheduled));
assert.ok(!full.planning.catalog.some(c => c.kind === 'flower'));
assert.ok(full.planning.catalog.every(c => !c.id && !c.price && !c.weekly));
assert.ok(sheet('library', [], ['flower']).planning.catalog.every(c => c.kind === 'flower'));
const crops = C.catalog(plan, engine, model, 'library');
const crop = crops.find(c => c.kind === 'veg' && c.varieties.length >= 2 && c.scheduled);
assert.ok(!sheet('library', [crop.id]).planning.catalog.some(c => c.name === crop.name));
const filtered = sheet('library', [crop.varieties[0].id]).planning.catalog.find(c => c.name === crop.name);
assert.ok(filtered && !filtered.varieties.includes(crop.varieties[0].name));
const live = sheet('live');
assert.ok(live.crops.length && !live.planning);
const mixed = live.crops.find(r => r.varieties?.length >= 2);
const reduced = sheet('live', [mixed.varieties[0].id]).crops.find(c => c.id === mixed.id);
assert.ok(!reduced || !reduced.varieties.some(v => v.id === mixed.varieties[0].id));
assert.ok(!reduced || reduced.weekly.every((n, i) => n <= mixed.weekly[i]));
assert.equal(JSON.stringify(plan), original);
const row = model.rows.find(r => r.unit === 'lb' && r.group === 'produce' && !r.thing);
const date = F.periods(model, 'week').find(w => F.sum(row.days, w.i0, w.i1) > 0).key;
const item = (variant, amount, kind) => ({ row: row.cropId, dates: [date], variant, kind, unit: 'lb', amount });
const demand = items => Inbox.compare([{ restaurant: { id: kitchen, name: customer.name }, current: true,
  batch: { items }, year: model.year }], plan, model, () => ({ available: 10 })).lines[0];
const split = [item('one', 4, 'amount'), item('two', 6, 'amount'), item('', 14, 'more')];
assert.equal(demand(split).selected, 10);
assert.equal(demand(split).wanted, 14);
assert.equal(demand(split).gap, 4);
assert.equal(demand([...split, item('one', 10, 'more')]).wanted, 16);
assert.throws(() => C.buildSheet({ ...plan, customers: [{ ...customer, kind: 'retail' }] }, engine, kitchen, model));
const liked = Inbox.preferences([{ restaurant: { name: 'Harbor' }, year: '2027', at: '2027-01-02T00:00:00Z', items: [
  { name: 'Kale', answer: 'yes', varieties: [{ name: 'Red' }, { name: 'Curly' }] }, { name: 'Leeks', answer: 'no', varieties: [] }] },
  { restaurant: { name: 'Last year' }, year: '2026', items: [] }], 2027);
assert.deepEqual(liked.map(x => x.groups), [[{ label: 'Yes', crops: ['Kale (♥ Red, Curly)'] }, { label: 'No thanks', crops: ['Leeks'] }]]);
const app = { state: { plan, engine }, sync: () => ({
  chefOrigin: () => 'https://chef.example', chefBase: () => stamp, run: async () => { stamp = 'fresh'; }
}), linkService: () => ({ base: 'https://farm.example', key: 'test' }) };
let stamp = null;
let release;
const gate = new Promise(resolve => { release = resolve; });
let pending = false;
const send = async (url, opts) => {
  if (url.endsWith('/requests')) {
    assert.equal(pending, false);
    return Response.json({ batches: [], conversations: [] });
  }
  if (opts.method === 'GET') {
    pending = true;
    await gate;
    pending = false;
    return Response.json({ links: [] });
  }
  assert.equal(opts.headers['x-lrf-base'], stamp);
  return Response.json({ ok: true });
};
async function exercise() {
  // A second window of the planner is out of step with the cloud. It says so, and never reads as a farm without kitchens.
  for (const [state, origin, wanted] of [['window', '', /another window.*Use this window instead/], ['moved', 'https://chef.example', /another window.*Reload/],
    ['', '', /Cloud sync/], ['', 'https://chef.example', /^$/]]) {
    const shown = C.connect({ ...app, windowState: () => state, sync: () => ({ chefOrigin: () => origin, chefBase: () => null }) }, assert.fail, assert.fail);
    assert.match(shown.waiting(), wanted);
    if (shown.waiting()) await assert.rejects(() => shown.inbox(), error => error.code === 'setup' && error.message === shown.waiting());
  }
  const links = C.connect(app, send, assert.fail);
  const first = links.inbox();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(pending);
  const second = links.inbox();
  release();
  await Promise.all([first, second]);
  const draft = await links.manage(customer);
  stamp = 'newer';
  assert.ok((await draft.create()).url);

  // A kitchen can exchange notes while the grower edits an unpublished crop selection.
  let revision = 'start';
  const writes = [];
  const noteId = crypto.randomUUID();
  const service = C.connect(app, async (url, opts) => {
    if (opts.method === 'GET') return Response.json({ links: [{
      account: kitchen, year: String(model.year), token: 'c'.repeat(43), base: stamp, version: revision
    }] });
    const input = JSON.parse(opts.body);
    assert.equal(input.version, revision);
    writes.push(input.note || input.setup.mode);
    if (input.note === 'First') assert.equal(input.id, noteId);
    if (input.note === 'fail') return new Response(null, { status: 409 });
    revision = 'rev-' + writes.length;
    return Response.json({ notes: [{ text: input.note }], version: revision });
  }, assert.fail);
  const session = await service.manage(customer);
  assert.equal((await session.reply('First', noteId)).notes[0].text, 'First');
  await assert.rejects(() => session.reply('fail'));
  await session.reply('Second');
  await session.save({ mode: 'planned', kinds: ['veg', 'micro'], hidden: [] });
  assert.deepEqual(writes, ['First', 'fail', 'Second', 'planned']);

  // #830: crops priced by variety and microgreens with a tray-price range stay on the link.
  const pricedPlan = structuredClone(plan);
  const pricedCrop = live.crops.find(c => c.varieties?.length >= 2);
  pricedPlan.assumptions = pricedPlan.assumptions || {};
  pricedPlan.assumptions.sellV = { ...(pricedPlan.assumptions.sellV || {}), [pricedCrop.varieties[0].id]: { price: pricedCrop.price + 2 } };
  const pricedEng = E.create(pricedPlan, library);
  const pricedMod = F.kept(pricedEng, { use: 'commercial' });
  const pricedSheet = C.buildSheet(pricedPlan, pricedEng, kitchen, pricedMod);
  const keptPriced = pricedSheet.crops.find(c => c.id === pricedCrop.id);
  assert.equal(keptPriced?.price, pricedCrop.price);
  const onlyOther = C.buildSheet(pricedPlan, pricedEng, kitchen, pricedMod, { mode: 'live', hidden: pricedCrop.varieties.slice(1).map(v => v.id), kinds: ['veg', 'micro'] });
  const keptOverride = onlyOther.crops.find(c => c.id === pricedCrop.id);
  assert.equal(keptOverride?.price, pricedCrop.price + 2);
  const microMix = live.trays?.mixes?.[0];
  assert.ok(microMix);
  const rangePlan = structuredClone(plan);
  let idx = 0;
  for (const p of rangePlan.plantings) {
    if (p.cropId === microMix.id) p.price = idx++ % 2 === 0 ? 24 : 30;
  }
  if (rangePlan.assumptions?.sell?.[microMix.id]) delete rangePlan.assumptions.sell[microMix.id].price;
  const rangeEng = E.create(rangePlan, library);
  const rangeSheet = C.buildSheet(rangePlan, rangeEng, kitchen, F.kept(rangeEng, { use: 'commercial' }));
  assert.equal(rangeSheet.trays?.mixes.find(m => m.id === microMix.id)?.price, 24);

  // #831: selling one variety of a crop in a second unit does not crash buildSheet and matches in Chef inbox.
  const dualPlan = structuredClone(plan);
  const dualCrop = live.crops.find(c => c.unit === 'lb' && c.varieties?.length >= 2);
  const dualVar = dualCrop.varieties[0];
  dualPlan.assumptions = dualPlan.assumptions || {};
  dualPlan.assumptions.sellV = { ...(dualPlan.assumptions.sellV || {}), [dualVar.id]: { unit: 'pint', price: 6 } };
  const dualEng = E.create(dualPlan, library);
  const dualMod = F.kept(dualEng, { use: 'commercial' });
  const dualSheet = C.buildSheet(dualPlan, dualEng, kitchen, dualMod);
  const lbRow = dualSheet.crops.find(c => c.id === dualCrop.id && c.unit === 'lb');
  const pintRow = dualSheet.crops.find(c => c.id === dualCrop.id + '__pint' && c.unit === 'pint');
  assert.ok(lbRow && pintRow && pintRow.price === 6);
  const pintWeek = dualSheet.mondays[pintRow.weekly.findIndex(n => n > 0)];
  const dualCompare = Inbox.compare([{
    restaurant: { id: kitchen, name: customer.name },
    current: true,
    year: dualMod.year,
    batch: { items: [{ row: pintRow.id, variant: dualVar.id, unit: 'pint', kind: 'amount', dates: [pintWeek], amount: 2 }] }
  }], dualPlan, dualMod, () => ({ available: 10 }));
  assert.equal(dualCompare.lines.length, 1);
  assert.equal(dualCompare.lines[0].row.unit, 'pint');
  assert.equal(dualCompare.lines[0].wanted, 2);

  // #837: all culinary herbs sold by lb get the 0.5 lb minimum, even non-basil herbs and restricted basil.
  const herbPlan = structuredClone(plan);
  herbPlan.assumptions = herbPlan.assumptions || {};
  herbPlan.assumptions.sell = { ...(herbPlan.assumptions.sell || {}), parsley: { ...(herbPlan.assumptions.sell?.parsley || {}), unit: 'lb', price: 16 } };
  herbPlan.customers.push({ id: 'c-tiny', name: 'Tiny Bistro', kind: 'wholesale', share: 2, prices: {} });
  const herbEng = E.create(herbPlan, library);
  const herbMod = F.kept(herbEng, { use: 'commercial' });
  const tinySheet = C.buildSheet(herbPlan, herbEng, 'c-tiny', herbMod);
  const parsley = tinySheet.crops.find(c => c.id === 'parsley');
  assert.ok(parsley && parsley.min === 0.5 && parsley.weekly.some(n => n === 0.5));
  const basil = live.crops.find(c => c.id === 'basil' && c.varieties?.length >= 2);
  if (basil) {
    const restrictedBasil = sheet('live', [basil.varieties[0].id]).crops.find(c => c.id === 'basil');
    assert.ok(restrictedBasil && restrictedBasil.photo === '' && restrictedBasil.min === 0.5);
  }

  // #833: inbox() fails if link publishing failed, and catches up if an older publish was in flight.
  let failPut = true;
  let failRequests = 0;
  const failLinks = C.connect({
    state: { plan, engine },
    sync: () => ({ chefOrigin: () => 'https://chef.example', chefBase: () => 'rev-fail', run: async () => {} }),
    linkService: () => ({ base: 'https://farm.example', key: 'test' })
  }, async (url, opts) => {
    if (url.endsWith('/requests')) {
      failRequests++;
      return Response.json({ batches: [], conversations: [] });
    }
    if (opts.method === 'GET') {
      return Response.json({ links: [{ token: 'a'.repeat(43), account: kitchen, base: 'rev-old', year: String(model.year) }] });
    }
    if (failPut) return new Response(null, { status: 500 });
    return Response.json({ ok: true });
  }, () => {});
  await assert.rejects(() => failLinks.inbox(), /could not be updated/);
  assert.equal(failRequests, 0);
  failPut = false;
  await failLinks.inbox();
  assert.equal(failRequests, 1);

  let rev = 'rev-1';
  let releaseOld;
  const oldGate = new Promise(resolve => { releaseOld = resolve; });
  const puts = [];
  let reqStamp = '';
  const raceLinks = C.connect({
    state: { plan, engine },
    sync: () => ({ chefOrigin: () => 'https://chef.example', chefBase: () => rev, run: async () => {} }),
    linkService: () => ({ base: 'https://farm.example', key: 'test' })
  }, async (url, opts) => {
    if (url.endsWith('/requests')) {
      reqStamp = opts.headers['x-lrf-base'];
      return Response.json({ batches: [], conversations: [] });
    }
    if (opts.method === 'GET') {
      if (opts.headers['x-lrf-base'] === 'rev-1') await oldGate;
      return Response.json({ links: [{ token: 'b'.repeat(43), account: kitchen, base: 'rev-0', year: String(model.year) }] });
    }
    puts.push(opts.headers['x-lrf-base']);
    return Response.json({ ok: true });
  }, assert.fail);
  const bg = raceLinks.publish();
  await new Promise(resolve => setTimeout(resolve, 0));
  rev = 'rev-2';
  const ib = raceLinks.inbox();
  releaseOld();
  await Promise.all([bg, ib]);
  assert.deepEqual(puts, ['rev-2']);
  assert.equal(reqStamp, 'rev-2');

  // #908 & #990: friend farms (/f/<slug>) are never owner/available/eligible even in a second window;
  // owner root without chefOrigin is still owner (for #990's second-window message) but not available/eligible.
  const friendLinks = C.connect({
    state: { plan, engine },
    windowState: () => 'window',
    sync: () => ({ chefOrigin: () => 'https://chef.example', chefBase: () => 'rev-2', run: async () => {} }),
    linkService: () => ({ base: 'https://farm.example/f/meadow', key: 'test' })
  }, assert.fail, assert.fail);
  assert.equal(friendLinks.owner(), false);
  assert.equal(friendLinks.available(), false);
  assert.equal(friendLinks.eligible(customer), false);
  assert.doesNotMatch(friendLinks.waiting(), /another window/);
  assert.equal(await friendLinks.publish(), false);
  await assert.rejects(() => friendLinks.inbox());
  await assert.rejects(() => friendLinks.manage(customer));

  const unconfiguredLinks = C.connect({
    state: { plan, engine },
    friendsFarm: () => false,
    sync: () => ({ chefOrigin: () => '', chefBase: () => 'rev-2', run: async () => {} }),
    linkService: () => ({ base: 'https://farm.example', key: 'test' })
  }, assert.fail, assert.fail);
  assert.equal(unconfiguredLinks.owner(), true);
  assert.equal(unconfiguredLinks.available(), false);
  assert.equal(unconfiguredLinks.eligible(customer), false);
  assert.equal(await unconfiguredLinks.publish(), false);

  // #1053: each variety carries its own weekly share (without applying the crop minimum) and its own price.
  const Snap = require('../js/chefsnap.js');
  const checkExample = (s, weekKey, cropRe, varRe, expectedCrop, expectedVar) => {
    const wi = s.mondays.indexOf(weekKey);
    assert.ok(wi >= 0, weekKey);
    const cropRow = s.crops.find(c => cropRe.test(c.name));
    assert.ok(cropRow, String(cropRe));
    assert.equal(cropRow.weekly[wi], expectedCrop);
    const vr = cropRow.varieties.find(v => varRe.test(v.name));
    assert.ok(vr && vr.weeks.includes(wi), String(varRe));
    assert.equal(vr.weekly[wi], expectedVar);
  };
  checkExample(live, '2027-08-16', /^Lettuce$/, /Meadow Tide/, 114, 2);
  checkExample(live, '2027-06-14', /^Beets$/, /Pewter Rose/, 6, 1);
  checkExample(live, '2027-07-26', /^Asian eggplant$/, /Quill Bell/, 2.5, 0.5);
  const grocer = plan.customers.find(c => c.kind === 'wholesale' && c.id !== kitchen);
  const grocerSheet = C.buildSheet(plan, engine, grocer.id, model);
  checkExample(grocerSheet, '2027-07-26', /^Asian eggplant$/, /Quill Bell/, 1.5, 0);

  // #1053: variety's own price ($9 lettuce) wins over crop price ($1.75), while a matching customer price still wins first.
  const letCrop = live.crops.find(c => c.id === 'lettuce_head');
  const letVar = letCrop.varieties[0];
  const varPricePlan = structuredClone(plan);
  varPricePlan.assumptions = varPricePlan.assumptions || {};
  varPricePlan.assumptions.sellV = { ...(varPricePlan.assumptions.sellV || {}), [letVar.id]: { price: 9 } };
  const vpEng = E.create(varPricePlan, library);
  const vpSheet = C.buildSheet(varPricePlan, vpEng, kitchen, F.kept(vpEng, { use: 'commercial' }));
  const vpCrop = vpSheet.crops.find(c => c.id === 'lettuce_head');
  assert.equal(vpCrop.price, 1.75);
  assert.equal(vpCrop.varieties.find(v => v.id === letVar.id).price, 9);
  assert.equal(vpCrop.varieties.find(v => v.id !== letVar.id).price, undefined);

  const custPricePlan = structuredClone(varPricePlan);
  custPricePlan.customers.find(c => c.id === kitchen).prices = { lettuce_head: { unit: 'head', price: 2.5 } };
  const cpEng = E.create(custPricePlan, library);
  const cpCrop = C.buildSheet(custPricePlan, cpEng, kitchen, F.kept(cpEng, { use: 'commercial' })).crops.find(c => c.id === 'lettuce_head');
  assert.equal(cpCrop.price, 2.5);
  assert.equal(cpCrop.varieties.find(v => v.id === letVar.id).price, undefined);

  const wrongUnitPlan = structuredClone(varPricePlan);
  wrongUnitPlan.customers.find(c => c.id === kitchen).prices = { lettuce_head: { unit: 'lb', price: 2.5 } };
  const wuEng = E.create(wrongUnitPlan, library);
  const wuCrop = C.buildSheet(wrongUnitPlan, wuEng, kitchen, F.kept(wuEng, { use: 'commercial' })).crops.find(c => c.id === 'lettuce_head');
  assert.equal(wuCrop.price, 1.75);
  assert.equal(wuCrop.varieties.find(v => v.id === letVar.id).price, 9);

  // The farm's phone number goes with every kind of page, and a farm that gives none, or something else, sends none.
  for (const setup of [null, { mode: 'planned', kinds: ['veg'], hidden: [] }]) {
    const farmOf = phone => C.buildSheet({ ...plan, settings: { ...plan.settings, phone } }, engine, kitchen, model, setup).farm;
    assert.equal(farmOf('5085550123').phone, '5085550123');
    for (const none of [undefined, '', '555', 5085550123]) assert.ok(!('phone' in farmOf(none)));
  }

  // #1053: chefsnap clean caps variety weekly amounts to the crop offer, keeps positive variety prices, and preserves old sheets.
  const dirty = structuredClone(vpSheet);
  const dirtyCrop = dirty.crops.find(c => c.id === 'lettuce_head');
  const dirtyVar = dirtyCrop.varieties.find(v => v.id === letVar.id);
  const activeW = dirtyVar.weeks[0];
  const offW = dirtyCrop.weekly.findIndex((n, i) => !dirtyVar.weeks.includes(i));
  dirtyVar.weekly[activeW] = dirtyCrop.weekly[activeW] + 50;
  if (offW >= 0) dirtyVar.weekly[offW] = 5;
  dirtyVar.secret = 'private';
  const cleaned = Snap.clean(dirty);
  assert.deepEqual(Snap.stray(cleaned), []);
  assert.deepEqual(Snap.audit(cleaned), []);
  const cleanCrop = cleaned.crops.find(c => c.id === 'lettuce_head');
  const cleanVar = cleanCrop.varieties.find(v => v.id === letVar.id);
  assert.equal(cleanVar.weekly[activeW], cleanCrop.weekly[activeW]);
  if (offW >= 0) assert.equal(cleanVar.weekly[offW], 0);
  assert.equal(cleanVar.price, 9);
  assert.equal(cleanVar.secret, undefined);
  const overAudit = structuredClone(cleaned);
  overAudit.crops.find(c => c.id === 'lettuce_head').varieties[0].weekly[activeW] = cleanCrop.weekly[activeW] + 1;
  assert.ok(Snap.audit(overAudit).length > 0);
  const oldSheet = structuredClone(live);
  for (const c of oldSheet.crops) for (const v of c.varieties || []) { delete v.weekly; delete v.price; }
  const cleanedOld = Snap.clean(oldSheet);
  assert.deepEqual(Snap.audit(cleanedOld), []);
  assert.equal(cleanedOld.crops.find(c => c.varieties?.length).varieties[0].weekly, undefined);
  const subCent = structuredClone(oldSheet);
  const subCrop = subCent.crops.find(c => c.varieties?.length >= 2);
  subCrop.varieties[0].price = 0.001;
  subCrop.varieties[1].price = true;
  const cleanedSub = Snap.clean(subCent);
  const cleanedSubCrop = cleanedSub.crops.find(c => c.id === subCrop.id);
  assert.equal(cleanedSubCrop.varieties[0].price, undefined);
  assert.equal(cleanedSubCrop.varieties[1].price, undefined);
  assert.deepEqual(Snap.audit(cleanedSub), []);

  console.log('Chef scopes, hidden varieties, crop totals, cloud save, pricing, units, herbs and inbox publish sync passed.');
}
exercise().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
