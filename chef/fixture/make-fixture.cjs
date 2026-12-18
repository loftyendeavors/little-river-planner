'use strict';
// Builds the stage-1 fixture: Astra's Wicked Oyster sample, put into the chef snapshot contract (js/chefsnap.js).
// The first three varieties of a crop are its cover photos. Sample figures only. The real snapshot is built by the farm from the forecast (#711) and published to the link (#712).
// usage: node chef/fixture/make-fixture.cjs
const fs = require('node:fs'), path = require('node:path');
const Snap = require('../../js/chefsnap.js');
const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'astra-crops.json'), 'utf8'));
const first = Date.UTC(2027, 4, 3);
const mondays = raw[0].w.map((_, i) => new Date(first + i * 7 * 86400000).toISOString().slice(0, 10));
const varieties = {
  tomato: [['v_mocha', 'Mocha'], ['v_goldfever', 'Gold Fever'], ['v_hotstreak', 'Hot Streak'], ['v_kardinata', 'Kardinata'], ['v_darkstar', 'Darkstar'], ['v_contessa', 'Contessa'], ['v_bucanero', 'Bucanero'], ['v_marmango', 'Marmango']],
  pepper: [['v_mellowstar', 'Mellow Star'], ['v_cornito', 'Cornito Rosso'], ['v_oranos', 'Oranos']],
};
const hints = { pepper: 'Mostly Mellow Star shishitos', seasoning: 'Sweet seasoning pepper', tomato: 'Mocha + 7 more' };
const words = { fennel: ['bulb', 'bulbs'] };
const snap = {
  v: 1, sample: true, updated: '2026-12-18',
  farm: { name: 'Little River Farm', grower: 'Joshua' },
  restaurant: { id: 'wicked-oyster', name: 'Wicked Oyster' },
  mondays,
  crops: raw.map(c => ({
    id: c.id, name: c.n, unit: c.u, price: c.p, kind: c.u === 'stem' ? 'flower' : 'veg', photo: c.photo,
    hint: hints[c.id], weekly: c.w, countWord: words[c.id],
    varieties: (varieties[c.id] || []).map(([photo, name]) => ({ id: photo.slice(2), name, photo })),
  })),
  // Microgreens: the five on the owner's plan (Forecast, Dec 18), round 8 drawing; the farm's own list is a stage 2 field (#712).
  trays: { price: 24, photo: 'spicy', mixes: [['spicy', 'Spicy greens', 'spicy'], ['marigold', 'Marigold', 'spicy'], ['purplebasil', 'Purple basil', 'basil'], ['thaibasil', 'Thai basil', 'basil'], ['sorrel', 'Red-veined sorrel', 'spicy']].map(([id, name, photo]) => ({ id, name, photo })) },
  monthPhotos: { '2027-05': 'lettuce', '2027-06': 'carrot', '2027-07': 'v_mellowstar', '2027-08': 'v_marmango', '2027-09': 'blackberry', '2027-10': 'cosmos', '2027-11': 'kale', '2027-12': 'raspberry' },
};
const problems = Snap.audit(snap);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
fs.writeFileSync(path.join(__dirname, 'wicked-oyster.json'), JSON.stringify(Snap.clean(snap), null, 1) + '\n');
console.log('wrote chef/fixture/wicked-oyster.json:', snap.crops.length, 'crops,', mondays.length, 'weeks from', mondays[0]);
