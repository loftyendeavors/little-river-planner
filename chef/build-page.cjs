'use strict';
// Puts the chef's page together in chef/dist after `npm run build` (esbuild writes dist/app.js):
// index.html, chef.css, the font and the sample snapshot (fixture/wicked-oyster.json, cleaned by js/chefsnap.js).
// Catalog photos stay in R2 (photos.js). One approved original ships with the page.
const fs = require('node:fs'), path = require('node:path');
const Snap = require('../js/chefsnap.js');
const here = __dirname, dist = path.join(here, 'dist');
const snap = Snap.clean(JSON.parse(fs.readFileSync(path.join(here, 'fixture', 'wicked-oyster.json'), 'utf8')));
// The grower confirmed that this line in the older sample already measures
// pounds. Retain the exact figures and price. Live sheets use the farm's unit.
const field = snap.crops.find(row => row.id === 'field_tomatoes');
if (field?.unit === 'each') field.unit = 'lb';
for (const stale of ['photos', 'style.css', 'harvest.css', 'season.css', 'kitchen.css', 'setup.css', 'look.css', 'snapshot.json']) fs.rmSync(path.join(dist, stale), { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'sample'), { recursive: true });
fs.copyFileSync(path.join(here, 'src', 'index.html'), path.join(dist, 'index.html'));
fs.copyFileSync(path.join(here, 'src', 'chef.css'), path.join(dist, 'chef.css'));
fs.copyFileSync(path.join(here, '..', 'fonts', 'instrument-sans-latin-standard-normal.woff2'), path.join(dist, 'font.woff2'));
// Nabai is 1222 × 1222, below the catalog's 1280 px cutoff. Keep the original
// beside the page so both card and thumbnail work without a live supplier request.
// https://trueleafmarket.com/products/cabbage-seeds-pak-choi-nabai-spring-hybrid
const nabai = fs.readFileSync(path.join(here, 'src', 'nabai.jpg'));
if (require('node:crypto').createHash('sha256').update(nabai).digest('hex') !==
    '299a30faee7ec8953dbce1e1a31e5f134be187f9ec06e5a78031327a5c0a5131') {
  throw new Error('Expected the approved Nabai photograph');
}
fs.writeFileSync(path.join(dist, 'nabai.jpg'), nabai);
fs.writeFileSync(path.join(dist, 'sample', 'snapshot.json'), JSON.stringify(snap));
console.log('wrote chef/dist:', snap.crops.length, 'crops,', (snap.trays && snap.trays.mixes || []).length, 'microgreens');
