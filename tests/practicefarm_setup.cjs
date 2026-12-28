'use strict';
/* The made-up farm with its water set up and nothing recorded: clocks with their stations, drip tape in the fields, Dosatrons on
 * what they feed. It is how a working farm's plan stands in winter, and what the practice week (js/practicefarm.js) is filled into.
 * One function of the page's own rules, so that tests/practicefarm_test.cjs calls it and tests/practice_check.py runs it in the page. */
module.exports = function waterSetup(plan, W, D) {
  const beds = id => plan.beds.filter(b => b.gardenId === id && b.active !== false).map(b => b.id);
  let book = { zones: {}, setups: {}, products: {}, dosatrons: {}, fedBy: {} };
  const FIELDS = ['g-north-field', 'g-south-field', 'g-east-strip', 'g-kitchen-garden', 'g-berry-rows', 'g-flower-block'], HOUSES = ['g-house-a', 'g-house-b', 'g-tunnel'], station = {};
  const zone = (gardenId, name, controller, ids) => {
    const id = `${gardenId}-${name}`.replace(/ /g, '-').toLowerCase();
    station[controller] = (station[controller] || 0) + 1;
    book = W.put(book, 'zones', { id, gardenId, name, controller, station: station[controller], beds: ids, rate: null, tapeRate: null });
  };
  for (const id of FIELDS) {
    book.setups[id] = { tape: 'fc-12-034', regulator: 'reg-15', injector: 'inj-14' };
    const all = beds(id), half = Math.ceil(all.length / 2);
    zone(id, 'First half', FIELDS.indexOf(id) < 3 ? 'Barn clock' : 'Garden clock', all.slice(0, half));
    zone(id, 'Second half', FIELDS.indexOf(id) < 3 ? 'Barn clock' : 'Garden clock', all.slice(half));
  }
  for (const id of HOUSES) zone(id, 'Whole house', 'House clock', beds(id));
  book = W.put(book, 'products', W.product('soluble', { name: 'Soluble 15-5-15', n: 15, p: 5, k: 15, bag: 25 }));
  const one = (id, name, fields) => { book = D.save(book, id, { name, ratio: 200, ...fields }); };
  FIELDS.forEach((id, i) => {
    one(`field-${i + 1}`, `Field ${i + 1}`, { tanks: { a: { gallons: 20 } }, productId: 'soluble', ppm: 100 });
    book = D.feedPlace(book, 'garden', id, `field-${i + 1}`);
  });
  HOUSES.forEach((id, i) => {
    one(`house-${i + 1}`, `House ${i + 1}`, { tanks: { a: { gallons: 20 }, b: { gallons: 20 } }, formula: i ? 'nitrates' : 'tomato' });
    book = D.feedPlace(book, 'garden', id, `house-${i + 1}`);
  });
  return book;
};
