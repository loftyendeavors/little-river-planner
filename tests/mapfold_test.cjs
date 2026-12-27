'use strict';
/* A big field on the Map laid in rows, and the Map of a grower who has arranged nothing yet (#1414): js/mapfold.js and the last step of js/mapplace.js.
 * usage: node mapfold_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, file] = process.argv.slice(2), from = f => require(path.resolve(app, 'js', f));
const Lib = from('library.js'), Engine = from('engine.js'), IO = from('planio.js'), Place = from('mapplace.js'), Fold = from('mapfold.js');
const raw = JSON.parse(fs.readFileSync(file, 'utf8')), FARM = raw.format ? IO.unpack(raw) : IO.split(raw).core, farm = name => require('./farm/new_farms.cjs')(FARM, name);
const of = (plan, page) => Place.of(Engine.create(plan, global.LRFLibrary || Lib), { page });
const failed = [];
let passed = 0;
function tryCase(name, run) {
  let ok = false, detail;
  try { [ok, detail] = run(); } catch (e) { detail = e.stack; }
  if (ok) passed++;
  else failed.push(name);
  console.log(ok ? `ok   ${name}` : `FAIL ${name} ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
}
const LAPTOP = { wide: 1601, high: 560 }, PHONE = { wide: 362, high: 600, phone: true }, APART = 18.6, THICK = 14.6;
const said = fold => (fold ? `${fold.lines} of ${fold.per}` : 'one row'), text = JSON.stringify;
const boxes = cards => cards.map(c => [c.x, c.y, c.x + c.wide, c.y + c.high]);
/** Two boxes nearer than this from side to side and from top to bottom. */
const near = (list, across, down) => list.some((a, i) => list.slice(i + 1).some(b => a[0] < b[2] + across && b[0] < a[2] + across && a[1] < b[3] + down && b[1] < a[3] + down));

tryCase('how many rows a field of so many beds has, on a laptop and on a phone', () => {
  const want = { 21: ['one row', 'one row'], 62: ['one row', '4 of 20'], 80: ['2 of 40', '4 of 20'], 90: ['3 of 30', '5 of 20'], 120: ['3 of 40', '6 of 20'], 200: ['5 of 40', '10 of 20'] };
  const got = Object.fromEntries(Object.keys(want).map(n => [n, [LAPTOP, PHONE].map(page => said(Fold.rows(+n, page)))]));
  return [text(got) === text(want), got];
});
tryCase('120 beds: a bed is about 30 pixels wide on a laptop and 14 on a phone, and the rows are as high as the page', () => {
  const [desk, hand] = [LAPTOP, PHONE].map(page => {
    const fold = Fold.rows(120, page), [wide, high] = Fold.size(fold, 120, { long: fold.long, apart: APART }), scale = page.wide / wide;
    return [scale * THICK, scale * high];
  });
  return [Math.abs(desk[0] - 30) < 1 && Math.abs(hand[0] - 14) < 0.5 && Math.abs(desk[1] - 560) < 6 && hand[1] > 590 && hand[1] <= 900, [desk, hand]];
});
tryCase('bed 83 of 120 is the third of the third row, no two beds lie on each other, and all lie inside the field; the same for beds that run west to east', () => {
  const bad = [];
  for (const down of [false, true]) for (const page of [LAPTOP, PHONE]) {
    const fold = Fold.rows(120, { ...page, down, ...(down ? { wide: page.high, high: page.wide } : {}) }), set = { long: fold.long, apart: APART }, [w, h] = Fold.size(fold, 120, set);
    const beds = Array.from({ length: 120 }, (_, i) => Fold.place(fold, i, set)).map(([x, y]) => [x, y, x + THICK, y + fold.long]);
    if (near(beds, -1e-6, -1e-6) || beds.some(b => b[0] < 4.9 || b[1] < 4.9 || b[2] > w - 4.9 || b[3] > h - 4.9)) bad.push([down, page, w, h]);
    if (page === LAPTOP && !down && (beds[82][0] !== beds[2][0] || beds[82][1] !== beds[80][1] || beds[80][1] === beds[79][1])) bad.push(beds.slice(78, 84));
  }
  return [!bad.length, bad];
});
tryCase('a field that is the whole farm has the rows of the page at hand, and is one garden with one count of beds', () => {
  const plan = farm('field'), [desk, hand] = [LAPTOP, PHONE].map(page => of(plan, page));
  return [desk.length === 1 && said(desk[0].fold) === '3 of 40' && hand.length === 1 && said(hand[0].fold) === '6 of 20' && desk[0].name === 'Big Field' && text(desk[0].ids) === '["g-big-field"]', [desk, hand]];
});
const NEW = ['blocks', 'small', 'beside'];
tryCase('the gardens of a new farm stand clear of each other, close together, in their true order', () => {
  const got = NEW.map(name => of(farm(name))), [blocks, , beside] = got, at = (cards, name) => cards.find(c => c.name === name);
  const order = at(blocks, 'Home Block').x < at(blocks, 'Pond Block').x && at(blocks, 'Pond Block').x < at(blocks, 'Tunnel 1').x && at(blocks, 'Home Block').y < at(blocks, 'Orchard Block').y && at(beside, 'Big Field').x < at(beside, 'Home Garden').x;
  const gap = at(blocks, 'Pond Block').x - at(blocks, 'Home Block').x - at(blocks, 'Home Block').wide;
  return [order && Math.abs(gap - 20) < 1 && got.every(cards => !near(boxes(cards), 19, 25)), got];
});
tryCase('their upright beds are longer or shorter by one share, a third longer at most and never under 40; level ones keep their length', () => {
  const own = bed => 45 + 1.6 * bed, share = (name, bed) => of(farm(name)).filter(c => c.up && !c.fold).map(c => c.long / own(bed));
  const [blocks, small] = [share('blocks', 50), share('small', 40)], level = of(farm('small')).find(c => !c.up), short = farm('blocks');
  for (const b of short.beds) b.l = 4;
  const low = of({ ...short, gardens: [...short.gardens, ...short.gardens.map(g => ({ ...g, id: `${g.id}-2` }))], beds: [...short.beds, ...short.beds.map(b => ({ ...b, id: `${b.id}-2`, gardenId: `${b.gardenId}-2`, px: { ...b.px, y: b.px.y + 900 } }))] });
  return [blocks.length === 6 && Math.max(...blocks) - Math.min(...blocks) < 0.001 && blocks[0] < 1.34 && Math.abs(small[0] - 1.33) < 0.01 && level.long === own(40) && low.every(c => c.long >= 40), [blocks, small, level, low.map(c => c.long)]];
});
tryCase('once one garden is moved by hand, all others stand exactly where they were seen, their beds as long as they were', () => {
  const bad = [];
  for (const name of [...NEW, 'field', 'level']) {
    const plan = farm(name), seen = of(plan, LAPTOP), first = seen[seen.length - 1];
    // what js/maparrange.js saves with the first garden set down
    const saved = new Map(seen.map(c => [c.id, { x: c === first ? c.x + 400 : c.x, y: c.y, turned: c.turned, ...(c.long ? { long: c.long } : {}) }]));
    const after = of({ ...plan, gardens: plan.gardens.map(g => ({ ...g, onMap: saved.get(g.id) })) }, LAPTOP);
    const same = ({ x, ...c }) => text(c);
    if (after.some((c, i) => same(c) !== same(seen[i]) || c.x !== saved.get(c.id).x)) bad.push([name, seen, after]);
  }
  return [!bad.length, bad];
});
/** The farm with gardens set down by hand: at is { name: what is saved with its place }. */
const setDown = (plan, at) => ({ ...plan, gardens: plan.gardens.map(g => (at[g.name] ? { ...g, onMap: { turned: false, ...at[g.name] } } : g)) });
tryCase('a field that was set down in one row stays exactly as it was, on a phone too; one set down in rows stays in rows', () => {
  const plan = farm('beside'), at = { 'Big Field': { x: 10, y: 20 }, 'Home Garden': { x: 10, y: 900 }, 'Tunnel 1': { x: 400, y: 900 } }, field = cards => cards.find(c => c.name === 'Big Field');
  const row = setDown(plan, at), lines = setDown(plan, { ...at, 'Big Field': { x: 10, y: 20, long: 80 } }), [a, b, c] = [of(row, LAPTOP), of(row, PHONE), of(lines, LAPTOP)];
  return [a.every(x => !x.fold && x.x === at[x.name].x && x.y === at[x.name].y) && text(a) === text(b) && field(a).wide > 1400 && said(field(c).fold) === '2 of 40' && field(c).long === 80, [a, b, c]];
});
tryCase('a field set down in rows stands in one row where they would lie over another garden', () => {
  const cards = of(setDown(farm('beside'), { 'Big Field': { x: 10, y: 20, long: 80 }, 'Home Garden': { x: 10, y: 180 }, 'Tunnel 1': { x: 400, y: 180 } }));
  return [cards.every(c => !c.fold) && !near(boxes(cards), 0, 0), cards];
});
tryCase('a lone garden that was set down in one row stays in it on every page; one set down since has the rows of the page at hand', () => {
  const bad = [];
  for (const name of ['field', 'level']) {
    const plan = farm(name), at = long => setDown(plan, { 'Big Field': { x: 30, y: 40, ...long } }), [before, desk, hand] = [of(at(), PHONE), of(at({ long: 120 }), LAPTOP), of(at({ long: 120 }), PHONE)].map(cards => cards[0].fold);
    if (before || text(desk) !== text(of(plan, LAPTOP)[0].fold) || text(hand) !== text(of(plan, PHONE)[0].fold)) bad.push([name, before, desk, hand]);
  }
  return [!bad.length, bad];
});
tryCase('a field that was the whole farm keeps its rows and its place once a second garden is made', () => {
  const plan = farm('beside'), [first] = plan.gardens, one = setDown({ ...plan, gardens: [first] }, { 'Big Field': { x: 30, y: 40, long: 120 } }), [alone] = of(one, LAPTOP);
  const more = of({ ...one, gardens: [...one.gardens, ...plan.gardens.slice(1)] }, LAPTOP), field = more.find(c => c.name === 'Big Field');
  return [said(alone.fold) === '2 of 40' && said(field.fold) === '2 of 40' && field.long === 120 && field.x === 30 && field.y === 40 && !near(boxes(more), 0, 0), [alone, more]];
});
tryCase('the ground a garden is said to take once it is turned is the ground it takes', () => {
  const bad = [];
  for (const name of [...NEW, 'field', 'level']) for (const g of farm(name).gardens) {
    const plan = farm(name), seen = of(plan, LAPTOP), card = seen.find(c => c.name === g.name), says = card.turns(card.long);
    const placed = Object.fromEntries(seen.map((c, i) => [c.name, { x: c === card ? 5000 : c.x, y: c.y, turned: c === card ? !c.turned : c.turned, ...(c.long ? { long: c.long } : {}) }]));
    const now = of(setDown(plan, placed), LAPTOP).find(c => c.name === g.name), back = now.turns(now.long);
    if (text(says) !== text([now.wide, now.high]) || (seen.length > 1 && text(back) !== text([card.wide, card.high]))) bad.push([name, g.name, says, now, back, card]);
  }
  return [!bad.length, bad];
});
console.log(JSON.stringify({ passed, of: passed + failed.length, failed }));
process.exit(failed.length ? 1 : 0);
