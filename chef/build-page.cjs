'use strict';
// Puts the chef's page together in chef/dist after `npm run build` (esbuild writes dist/app.js):
// Only static assets ship. Never copy a restaurant snapshot into dist.
const fs = require('node:fs'), path = require('node:path');
const here = __dirname, dist = path.join(here, 'dist');
for (const stale of ['sample', 'photos', 'style.css', 'harvest.css', 'season.css', 'kitchen.css', 'setup.css', 'look.css', 'snapshot.json']) fs.rmSync(path.join(dist, stale), { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
fs.copyFileSync(path.join(here, 'src', 'index.html'), path.join(dist, 'index.html'));
fs.copyFileSync(path.join(here, 'src', 'icon.png'), path.join(dist, 'icon.png'));
fs.copyFileSync(path.join(here, 'src', 'chef.css'), path.join(dist, 'chef.css'));
fs.copyFileSync(path.join(here, 'src', 'bills.css'), path.join(dist, 'bills.css'));
fs.copyFileSync(path.join(here, '..', 'fonts', 'instrument-sans-latin-standard-normal.woff2'), path.join(dist, 'font.woff2'));
// Live links can use these approved originals even when the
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
console.log('Wrote chef/dist with no restaurant snapshots.');
