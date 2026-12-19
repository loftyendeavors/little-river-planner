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
  console.log('Chef scopes, hidden varieties, crop totals, cloud save and concurrent inbox passed.');
}
exercise().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
