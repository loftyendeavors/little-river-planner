"""Stand-in photos for the chef link's local checks (wrangler dev has an empty R2 bucket and no reach to Johnny's).
usage: python3 tests/chef_local_photos.py <node_modules holding miniflare, e.g. from `npm i wrangler@4.173.1`>
Writes, for every id on chef/fixture/photos.txt, a 1280 x 850 and a 640 x 425 JPEG (the live store's sizes, Dec 18, 2026)
into the local bucket that `npx wrangler@4.173.1 dev -c chef/wrangler.jsonc` reads, with the width and height the Worker's
/photos/index.json reports. They are plain labelled squares, never shown anywhere but a local check.
"""
import io, json, os, subprocess, sys, tempfile
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODULES = sys.argv[1]
ids = [l.split()[0] for l in open(os.path.join(ROOT, 'chef', 'fixture', 'photos.txt')) if l.strip() and not l.startswith('#')]
PADDED = {'v_kardinata', 'v_mellow_star', 'v_contessa'}
tmp = tempfile.mkdtemp()
img = os.path.join(tmp, 'img')
os.mkdir(img)
for n, pid in enumerate(ids):
    for w, h in ((1280, 850), (640, 425)):
        im = Image.new('RGB', (w, h), ((n * 53) % 200 + 30, (n * 97) % 160 + 60, (n * 31) % 120 + 40))
        d = ImageDraw.Draw(im)
        for k in range(0, w, 40):
            d.line([(k, 0), (k, h)], fill=(255, 255, 255), width=1)
        d.text((16, 16), pid, fill=(255, 255, 255))
        if pid in PADDED:   # like Johnny's square shots set on a 3:2 canvas: white bands at the sides
            band = (w - h) // 2
            d.rectangle([0, 0, band, h], fill=(255, 255, 255))
            d.rectangle([w - band, 0, w, h], fill=(255, 255, 255))
        im.save(os.path.join(img, f'{pid}-{w}.jpg'), quality=80)
script = """
const { getPlatformProxy } = require('wrangler');
const fs = require('node:fs'), path = require('node:path');
(async () => {
  const proxy = await getPlatformProxy({ configPath: process.argv[2], persist: { path: process.argv[3] } });
  let n = 0;
  for (const f of fs.readdirSync(process.argv[4])) {
    const [, w] = f.match(/-(\\d+)\\.jpg$/);
    await proxy.env.PHOTOS.put(f, fs.readFileSync(path.join(process.argv[4], f)), { httpMetadata: { contentType: 'image/jpeg' },
      customMetadata: { width: w, height: w === '1280' ? '850' : '425', page: 'local stand-in' } });
    n++;
  }
  await proxy.dispose();
  console.log('put', n, 'stand-in photos in the local bucket');
})();
"""
path = os.path.join(tmp, 'put.cjs')
open(path, 'w').write(script)
persist = os.path.join(ROOT, 'chef', '.wrangler', 'state', 'v3')
subprocess.run(['node', path, os.path.join(ROOT, 'chef', 'wrangler.jsonc'), persist, img], check=True, env={**os.environ, 'NODE_PATH': MODULES})
