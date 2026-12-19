'use strict';
// Builds the sample snapshot from the owner's live plan, read look-only in his laptop's Chrome on Dec 18, 2026, 6:05 pm
// (content key bdh7y4-1vvcp28-tac0 before and after): Wicked Oyster's season sheet at its 40% share
// (LRFForecast.seasonSheet with varieties and prices; each week's amount from LRFForecast.buyerAmount), every crop's
// varieties, units and list prices, and the five microgreens. Still marked `sample`: it is not a published link.
// The real snapshot is built by the farm from the forecast (#711) and published to the link (#712).
//
// plan-2026-12-18.txt, one line a crop:  name|cropId|unit|group|price|first week|amounts…|variety~price~first~last~weekly;…
// Week 0 is Monday Dec 28, 2026. Amounts are the restaurant's share, before rounding.
// usage: node chef/fixture/make-fixture.cjs
const fs = require('node:fs'), path = require('node:path');
const Snap = require('../../js/chefsnap.js');
const here = __dirname;
const WEEK0 = Date.UTC(2026, 11, 28);
const monday = i => new Date(WEEK0 + i * 7 * 86400000).toISOString().slice(0, 10);

// What a chef reads: the plan's names made plain (the plan keeps its own).
const CROP_NAMES = {
  'Asian Eggplant': 'Asian eggplant', 'Bok Choy': 'Bok choy', 'Blackberry': 'Blackberries', 'Bush bean': 'Bush beans', 'Cucumber (Vining)': 'Cucumbers',
  'Onion (bulb)': 'Onions', 'Pepper': 'Peppers', 'Potato': 'Potatoes', 'Radish': 'Radishes', 'Raspberry': 'Raspberries',
  'Seasoning Pepper': 'Seasoning peppers', 'Snap pea': 'Snap peas', 'Tomato (Cherry)': 'Cherry tomatoes',
  'Tomato (Determinate)': 'Field tomatoes', 'Tomatoes (Grape)': 'Grape tomatoes', 'Tomatoes (Indeterminate)': 'Tomatoes',
  'Bachelor’s Button': 'Bachelor’s buttons', 'Black Eyed Susan': 'Black-eyed Susans', 'Cosmos': 'Cosmos', 'Dahlia': 'Dahlias',
  'Daucus': 'Daucus', 'Gladiolus': 'Gladiolus', 'Lily': 'Lilies', 'Lisianthus': 'Lisianthus', 'Marigold': 'Marigolds',
  'Snapdragon': 'Snapdragons', 'Stock': 'Stock', 'Strawflower': 'Strawflowers', 'Sunflower (Branching)': 'Branching sunflowers',
  'Sunflower (Single)': 'Sunflowers', 'Yarrow': 'Yarrow', 'Zinnia': 'Zinnias', 'Calla': 'Callas',
};
const VARIETY_NAMES = {
  'Katrina Mini Cucumber Seed | Non-Treated | Paramount': 'Katrina', 'Cucumber Snack F1 Seed': 'Snack', 'Deltastar F1 Mini Cucumber': 'Deltastar',
  'Cucumber Sweet Success F1 Seed': 'Sweet Success', 'Bean Dawson Seed': 'Dawson', 'Aji Dulce 1 Pepper Seeds': 'Aji Dulce',
  'Lisianthus - Macheriena White': 'Macheriena White', 'Expertise Salanova® – Hydroponic Green Sweet Crisp': 'Salanova Green Sweet Crisp',
  'Renee Prospera® Active DMR': 'Prospera Renee', 'Doron Prospera® Active DMR': 'Prospera Doron', 'Vincent®s Fresh DMR': 'Vincent’s Fresh',
  'Ouachita Thornless Blackberry': 'Ouachita', 'Prime-Ark® Freedom Primocane Blackberry': 'Prime-Ark Freedom', 'Sweet-Ark™ Ponca Blackberry': 'Sweet-Ark Ponca',
  'Orange Sparky XSL F1': 'Orange Sparky', 'Chameleon Kale': 'Chameleon', 'Nabai Spring Pak Choi': 'Nabai', 'Cuisse de Poulet Shallot': 'Cuisse de Poulet shallot',
};
const tidy = s => (VARIETY_NAMES[s] || s).replace(/[®™]/g, '').replace(/\s+F1\b/g, '').replace(/\s+/g, ' ').trim();
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
const HERBS = new Set(['basil']);
const KIND = { produce: 'veg', flower: 'flower', micro: 'micro' };
// The smallest weekly amount worth promising (owner's word Dec 18, 3:28 pm): 1 lb, 0.5 lb for herbs, 2 heads / bunches / each, 10 stems, 1 tray.
const minimum = (unit, id) => unit === 'lb' ? (HERBS.has(id) ? 0.5 : 1) : unit === 'stem' ? 10 : unit === 'tray' ? 1 : 2;
// Never more than the plan holds: counted units round down to whole ones; pounds to the half pound under 10 lb, to the pound above.
const down = (n, unit) => unit === 'lb' ? (n < 10 ? Math.floor(n * 2) / 2 : Math.floor(n)) : Math.floor(n + 1e-9);

// Photos come from Johnny's (fixture/photos.txt): a crop shows its own line if it has one, else its first variety's photo.
const PHOTOS = new Set(fs.readFileSync(path.join(here, 'photos.txt'), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/)[0]));
const lines = fs.readFileSync(path.join(here, 'plan-2026-12-18.txt'), 'utf8').normalize('NFC').trim().split('\n');
const rows = lines.map(line => {
  const f = line.split('|');
  const [name, cropId, unit, group, price, first] = f;
  const amounts = f[6].split(',').map(Number);
  const vars = f.slice(7).join('|');
  return { name, cropId, unit, group, price: Number(price), first: Number(first), amounts, varieties: vars ? vars.split(';').map(v => { const p = v.split('~'); return { name: p[0], first: Number(p[2]), last: Number(p[3]) }; }) : [] };
});
const LAST = Math.max(...rows.map(r => r.first + r.amounts.length - 1));
function weeklyOf(r) {
  const id = slug(CROP_NAMES[r.name] || r.name);
  const min = minimum(r.unit, id);
  const w = Array(LAST + 1).fill(0);
  r.amounts.forEach((a, k) => { w[r.first + k] = down(a, r.unit); });
  // A week under the minimum is not promised; at the edge of a run of harvest it stays, read as "First picks" or "Last picks".
  for (let i = 0; i <= LAST; i++) {
    if (!w[i] || w[i] >= min) continue;
    const edge = !(w[i - 1] >= min) || !(w[i + 1] >= min);
    if (!edge) w[i] = 0;
  }
  for (let i = 0; i <= LAST; i++) if (w[i] && w[i] < min && !(w[i - 1] >= min) && !(w[i + 1] >= min)) w[i] = 0;
  return { id, min, w };
}
const crops = [], mixes = [];
for (const r of rows) {
  const { id, min, w } = weeklyOf(r);
  if (!w.some(x => x >= min)) { console.log('left off (never reaches its minimum of ' + min + ' ' + r.unit + '):', r.name); continue; }
  const name = CROP_NAMES[r.name] || r.name;
  if (r.group === 'micro') { mixes.push({ id: 'm_' + slug(r.name), name: r.name, photo: PHOTOS.has('m_' + slug(r.name)) ? 'm_' + slug(r.name) : '', price: r.price, weekly: w }); continue; }
  const varieties = r.varieties.map(v => tidy(v.name)).filter(n => n && n.toLowerCase() !== name.toLowerCase() && n.toLowerCase() !== r.name.toLowerCase())
    .map(n => ({ id: slug(n), name: n, photo: PHOTOS.has('v_' + slug(n)) ? 'v_' + slug(n) : '' }));
  const photo = PHOTOS.has(id) ? id : (varieties.find(v => v.photo) || {}).photo || '';
  crops.push({ id, name, unit: r.unit, price: r.price, kind: KIND[r.group], photo, min, weekly: w, varieties });
}
const used = i => crops.some(c => c.weekly[i]) || mixes.some(m => m.weekly[i]);
let a = 0, z = LAST;
while (!used(a)) a++;
while (!used(z)) z--;
const snap = {
  v: 1, sample: true, updated: '2026-12-18',
  farm: { name: 'Little River Farm', grower: 'Joshua' },
  restaurant: { id: 'wicked-oyster', name: 'Wicked Oyster' },
  kinds: ['veg', 'flower', 'micro'],
  mondays: Array.from({ length: z - a + 1 }, (_, k) => monday(a + k)),
  crops: crops.map(c => ({ ...c, weekly: c.weekly.slice(a, z + 1) })),
  trays: { photo: mixes[0] && mixes[0].photo, mixes: mixes.map(m => ({ ...m, weekly: m.weekly.slice(a, z + 1) })) },
};
const problems = Snap.audit(snap);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
fs.writeFileSync(path.join(here, 'wicked-oyster.json'), JSON.stringify(Snap.clean(snap), null, 1) + '\n');
console.log('wrote chef/fixture/wicked-oyster.json:', crops.length, 'crops,', mixes.length, 'microgreens,', snap.mondays.length, 'weeks from', snap.mondays[0], 'to', snap.mondays.at(-1));
