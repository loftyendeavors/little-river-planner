'use strict';
// Puts the chef's page together in chef/dist after `npm run build`.
//   node build-page.cjs            dist/, the hosted app's files (served by worker.js): index.html, app.js, styles, font, photos, sample/snapshot.json
//   node build-page.cjs --inline   one self-contained file, preview/chef-link-preview.html, for showing the owner
// The fixture is sample data (fixture/wicked-oyster.json). A published link reads its snapshot from the sync service (#712).
const fs = require('node:fs'), path = require('node:path');
const Snap = require('../js/chefsnap.js');
const here = __dirname, dist = path.join(here, 'dist');
const SHEETS = ['style', 'harvest', 'season', 'kitchen', 'setup', 'usual', 'look'];
const css = SHEETS.map(n => fs.readFileSync(path.join(here, 'src', n + '.css'), 'utf8'));
const font = fs.readFileSync(path.join(here, '..', 'fonts', 'instrument-sans-latin-standard-normal.woff2'));
const snap = Snap.clean(JSON.parse(fs.readFileSync(path.join(here, 'fixture', 'wicked-oyster.json'), 'utf8')));
const photoIds = new Set([...snap.crops.flatMap(c => [c.photo, ...(c.varieties || []).map(v => v.photo)]), snap.trays && snap.trays.photo, ...((snap.trays && snap.trays.mixes) || []).map(m => m.photo), ...Object.values(snap.monthPhotos || {})].filter(Boolean));
const html = fs.readFileSync(path.join(here, 'src', 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(dist, 'app.js'), 'utf8');
if (process.argv.includes('--inline')) {
  const photos = {};
  for (const id of photoIds) {
    const file = path.join(here, 'fixture', 'photos', id + '.jpg');
    if (fs.existsSync(file)) photos[id] = 'data:image/jpeg;base64,' + fs.readFileSync(file).toString('base64');
  }
  const style = css.join('\n').replace('url(./font.woff2)', 'url(data:font/woff2;base64,' + font.toString('base64') + ')');
  const data = 'window.CHEF_SNAPSHOT=' + JSON.stringify(snap) + ';window.CHEF_PHOTOS=' + JSON.stringify(photos) + ';';
  const out = html.replace(/<link href="\.\/font\.woff2"[^>]*>\n/, '')
    .replace('<!--STYLES-->', () => '<style>' + style + '</style>')
    .replace('<!--SCRIPT-->', () => '<script>' + data.replace(/</g, '\\u003c') + '</script><script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>');
  fs.mkdirSync(path.join(here, 'preview'), { recursive: true });
  fs.writeFileSync(path.join(here, 'preview', 'chef-link-preview.html'), out);
  console.log('wrote chef/preview/chef-link-preview.html', Math.round(out.length / 1024) + ' KB,', Object.keys(photos).length, 'photos');
} else {
  for (const stale of ['snapshot.json', 'chef-link-preview.html']) fs.rmSync(path.join(dist, stale), { force: true });
  fs.mkdirSync(path.join(dist, 'photos'), { recursive: true });
  SHEETS.forEach((n, i) => fs.writeFileSync(path.join(dist, n + '.css'), css[i]));
  fs.writeFileSync(path.join(dist, 'font.woff2'), font);
  fs.mkdirSync(path.join(dist, 'sample'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'sample', 'snapshot.json'), JSON.stringify(snap));
  for (const id of photoIds) { const f = path.join(here, 'fixture', 'photos', id + '.jpg'); if (fs.existsSync(f)) fs.copyFileSync(f, path.join(dist, 'photos', id + '.jpg')); }
  fs.writeFileSync(path.join(dist, 'index.html'), html.replace('href="./font.woff2"', 'href="/font.woff2"').replace('<!--STYLES-->', SHEETS.map(n => '<link rel="stylesheet" href="/' + n + '.css">').join('\n')).replace('<!--SCRIPT-->', '<script src="/app.js" defer></script>'));
  console.log('wrote chef/dist:', photoIds.size, 'photos referenced');
}
