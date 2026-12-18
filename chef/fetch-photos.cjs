'use strict';
// Fetches the chef link's photos when the Worker is built (Workers Builds), into chef/dist/photos:
//   <id>-1280.jpg for the interview card's large photo, <id>-640.jpg for tiles, rows and month photos.
// Each comes from Johnny's own image resizer (the owner holds Johnny's permission, Dec 18, 2026); the list is fixture/photos.txt.
// No pixelated image goes live (owner's word, Dec 18, 5:27 pm): the build stops if any photo comes back narrower than its size,
// or does not arrive, and says which. chef/dist/photos/sizes.json tells the page which photos exist.
// usage: node fetch-photos.cjs            (needs the network; run by the build, after build-page.cjs)
//        node fetch-photos.cjs --list     (prints what it would fetch)
const fs = require('node:fs'), path = require('node:path');
const here = __dirname, out = path.join(here, 'dist', 'photos');
const BASE = 'https://www.johnnyseeds.com/dw/image/v2/BJGJ_PRD/on/demandware.static/-/Sites-jss-master/default/';
const SIZES = [1280, 640];

function list() {
  return fs.readFileSync(path.join(here, 'fixture', 'photos.txt'), 'utf8').split('\n')
    .map(line => line.trim()).filter(line => line && !line.startsWith('#'))
    .map(line => { const [id, src, page] = line.split(/\s+/); return { id, src, page }; });
}

/** Width and height of a JPEG, read from its frame header. */
function jpegSize(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    const length = buf.readUInt16BE(i + 2);
    const frame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (frame) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + length;
  }
  return null;
}

async function fetchOne(url, tries = 3) {
  for (let k = 1; ; k++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'lrf-chef-link-build (Little River Farm)' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (k >= tries) throw e;
      await new Promise(r => setTimeout(r, 800 * k));
    }
  }
}

async function main() {
  const photos = list();
  if (process.argv.includes('--list')) { for (const p of photos) console.log(p.id, BASE + p.src); return; }
  fs.mkdirSync(out, { recursive: true });
  const problems = [], sizes = {};
  let next = 0;
  async function worker() {
    while (next < photos.length) {
      const p = photos[next++];
      for (const size of SIZES) {
        const url = BASE + p.src + '?sw=' + size + '&q=82';
        try {
          const buf = await fetchOne(url);
          const dim = jpegSize(buf);
          if (!dim) { problems.push(p.id + ' (' + size + '): not a JPEG'); continue; }
          if (dim.width < size) { problems.push(p.id + ' (' + size + '): only ' + dim.width + ' px wide'); continue; }
          fs.writeFileSync(path.join(out, p.id + '-' + size + '.jpg'), buf);
          (sizes[p.id] ||= {})[size] = [dim.width, dim.height];
        } catch (e) {
          problems.push(p.id + ' (' + size + '): ' + e.message);
        }
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  if (problems.length) {
    console.error('Photos that would show pixelated or not at all, so nothing is deployed:\n  ' + problems.join('\n  '));
    process.exit(1);
  }
  fs.writeFileSync(path.join(out, 'sizes.json'), JSON.stringify(sizes));
  console.log('photos:', Object.keys(sizes).length, 'at 1280 and 640 px');
}
module.exports = { jpegSize, list };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
