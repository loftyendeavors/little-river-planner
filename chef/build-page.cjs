'use strict';
// Puts the chef's page together in chef/dist after `npm run build` (esbuild writes dist/app.js):
// index.html, chef.css, the font and the sample snapshot (fixture/wicked-oyster.json, cleaned by js/chefsnap.js).
// Catalog photos stay in R2 (photos.js). The chef app includes approved originals for photos still missing there.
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
// The sample and live links can use these exact originals even when the
// catalog lacks a full-size photo. No supplier request on a chef's device.
const {createHash} = require('node:crypto');
fs.rmSync(path.join(dist, 'originals'), {recursive:true, force:true});
fs.mkdirSync(path.join(dist, 'originals'), {recursive:true});
for (const {file, sha256} of require('./src/originals.json')) {
  if (!/^(?:nabai\.jpg|originals\/v_[a-z0-9_]+\.(?:png|jpg))$/.test(file)) throw new Error('Unexpected photo name');
  const bytes = fs.readFileSync(path.join(here, 'src', file));
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error('Unexpected photo content for ' + file);
  fs.writeFileSync(path.join(dist, file), bytes);
}
fs.writeFileSync(path.join(dist, 'sample', 'snapshot.json'), JSON.stringify(snap));
console.log('wrote chef/dist:', snap.crops.length, 'crops,', (snap.trays && snap.trays.mixes || []).length, 'microgreens');
