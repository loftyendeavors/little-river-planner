// Warm missing files once, only through the Worker's allowlisted public photo routes.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const base = process.argv[2] || 'https://lrf-chef-link.thelittleriverfarmcapecod.workers.dev';
const list = fs.readFileSync(path.join(__dirname, 'fixture/photos.txt'), 'utf8');
const expected = new Map();
for (const line of list.split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [id, src, , ...spec] = line.trim().split(/\s+/);
  if (src.startsWith('https://')) {
    expected.set(id + '-original', spec[4]);
    if (spec[5]) expected.set(id + '-640', spec[10]);
  } else {
    expected.set(id + '-1280', null);
    expected.set(id + '-640', null);
  }
}

async function missing() {
  const response = await fetch(base + '/photos/index.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Cannot read the photo index');
  const { photos } = await response.json();
  return [...expected.keys()].filter(key => {
    const [id, size] = key.split('-');
    return !photos[id]?.[size];
  });
}

async function fill() {
  for (const key of await missing()) {
    const url = base + '/photos/' + key + (key.endsWith('-original') ? '' : '.jpg');
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const bytes = new Uint8Array(await response.arrayBuffer());
      const digest = expected.get(key);
      if (digest && createHash('sha256').update(bytes).digest('hex') !== digest) {
        throw new Error('Unexpected bytes');
      }
      console.log('Read', key);
    } catch (error) {
      console.error(key, error.message);
      process.exitCode = 1;
    }
  }
  const absent = await missing();
  console.log(expected.size - absent.length, 'of', expected.size, 'files present');
  if (absent.length) process.exitCode = 1;
}

fill().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
