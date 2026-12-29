"""Shared variety photo store thumbnails in Seeds, Map and Timeline (#753).

usage: python3 -I thumbs_check.py <app-or-site-dir> <shots-dir> [backup-zip-or-plan]

Verifies against a local mock photo store (no external network):
  - varieties matched via tidy+slug take the store's 640 JPEG (or original fallback)
  - white side bands (symmetric and asymmetric) are trimmed before square-center cropping
  - square supplier originals keep their full frame (supplier marks preserved)
  - legacy fetched catalog photos upgrade; grower-uploaded photos and existing non-fetched
    photos are never overwritten (including across store revision bumps and external replacements)
  - thumbnails render in Seeds (list & gallery), Map and Timeline at 1707 px and 390 px,
    and persist offline after reload.
"""
import base64, functools, http.server, io, json, os, socketserver, sys, threading
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pages import full_planner, seed_photos

target = sys.argv[1]
shots = sys.argv[2]
BACKUP = sys.argv[3] if len(sys.argv) > 3 else None
os.makedirs(shots, exist_ok=True)
results, failed = [], []


def check(name, ok, detail=None):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail is None else ' ' + json.dumps(detail, default=str)[:900]))
    if not ok:
        failed.append(name)


def jpeg_bytes(w, h, fill, bands=None, corner_mark=None):
    im = Image.new('RGB', (w, h), fill)
    draw = ImageDraw.Draw(im)
    if bands:
        l, r = bands
        if l > 0:
            draw.rectangle([0, 0, l - 1, h - 1], fill=(255, 255, 255))
        if r > 0:
            draw.rectangle([w - r, 0, w - 1, h - 1], fill=(255, 255, 255))
    if corner_mark:
        m = corner_mark['size']
        draw.rectangle([w - m, h - m, w - 1, h - 1], fill=corner_mark['color'])
    buf = io.BytesIO()
    im.save(buf, format='JPEG', quality=92)
    return buf.getvalue()


def decode_uri(uri):
    assert uri.startswith('data:image/'), uri[:40]
    raw = base64.b64decode(uri.split(',', 1)[1])
    return Image.open(io.BytesIO(raw)).convert('RGB')


def edge_white_ratio(im):
    w, h = im.size
    px = im.load()
    l_white = sum(1 for y in range(h) if all(c > 235 for c in px[0, y])) / h
    r_white = sum(1 for y in range(h) if all(c > 235 for c in px[w - 1, y])) / h
    return round(l_white, 3), round(r_white, 3)


STORE_FILES = {
    '/photos/v_kardinata-640.jpg': jpeg_bytes(640, 425, (210, 40, 35), bands=(107, 107)),
    '/photos/v_mellow_star-640.jpg': jpeg_bytes(640, 425, (45, 165, 65), bands=(165, 125)),
    '/photos/v_nabai-original': jpeg_bytes(600, 600, (35, 130, 125), corner_mark={'size': 90, 'color': (245, 210, 30)}),
    '/photos/v_dragon_s_tongue-640.jpg': jpeg_bytes(640, 425, (235, 120, 20)),
    '/photos/v_caraflex-640.jpg': jpeg_bytes(640, 425, (140, 50, 180)),
    '/photos/v_contessa-640.jpg': jpeg_bytes(640, 425, (20, 120, 200)),
}
STORE_FILES.update({
    '/photos/v_kardinata-1280.jpg': jpeg_bytes(1280, 850, (210, 40, 35), bands=(214, 214)),
    '/photos/v_dragon_s_tongue-1280.jpg': jpeg_bytes(1280, 850, (235, 120, 20)),
    '/photos/v_caraflex-1280.jpg': jpeg_bytes(1280, 850, (140, 50, 180)),
})
# how wide the picture of a variety is in the photos of Seeds, and its middle, once the sharp one had time to come
GALLERY = """async id => {
  const img = document.querySelector(`#sdBody .np-sd-photo[data-variety="${id}"] .thumb img`);
  if (!img) return null;
  img.scrollIntoView({ block: 'center' });
  for (let i = 0; i < 40 && img.naturalWidth <= 240; i++) await new Promise(r => setTimeout(r, 50));
  await img.decode();
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = 1;
  x.drawImage(img, img.naturalWidth / 2, img.naturalHeight / 2, 1, 1, 0, 0, 1, 1);
  return { wide: img.naturalWidth, mid: [...x.getImageData(0, 0, 1, 1).data].slice(0, 3) };
}"""
STORE_REV = ['rev1']
STORE_HITS = []


class StoreHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = self.path.split('?', 1)[0]
        STORE_HITS.append(path)
        if path == '/photos/index.json':
            body = json.dumps({
                'photos': {
                    'v_kardinata': {'640': [640, 425], '1280': [1280, 850]},
                    'v_mellow_star': {'640': [640, 425], '1280': [1280, 850]},
                    'v_nabai': {'original': [600, 600]},
                    'v_dragon_s_tongue': {'640': [640, 425], '1280': [1280, 850]},
                    'v_caraflex': {'640': [640, 425], '1280': [1280, 850]},
                    'v_contessa': {'640': [640, 425], '1280': [1280, 850]},
                },
                'versions': {
                    'v_kardinata': {'640': STORE_REV[0]},
                    'v_mellow_star': {'640': STORE_REV[0]},
                    'v_nabai': {'original': STORE_REV[0]},
                    'v_dragon_s_tongue': {'640': STORE_REV[0]},
                    'v_caraflex': {'640': STORE_REV[0]},
                },
                'credits': {'v_contessa': {'by': 'Ann Example', 'license': 'CC BY 2.0', 'terms': 'https://creativecommons.org/licenses/by/2.0/', 'page': 'https://example.invalid/tomato'}},
                'missing': [],
            }).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Cache-Control', 'no-cache')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path in STORE_FILES:
            body = STORE_FILES[path]
            self.send_response(200)
            self.send_header('Content-Type', 'image/jpeg')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Cache-Control', 'public, max-age=31536000, immutable')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(404)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


app_srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=app_srv.serve_forever, daemon=True).start()
app_url = 'http://127.0.0.1:%d/index.html' % app_srv.server_address[1]

store_srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), StoreHandler)
threading.Thread(target=store_srv.serve_forever, daemon=True).start()
store_origin = 'http://127.0.0.1:%d' % store_srv.server_address[1]


def make_data_uri(color, bands=None):
    return 'data:image/jpeg;base64,' + base64.b64encode(jpeg_bytes(240, 160 if bands else 240, color, bands=bands)).decode()


OLD_KARD_URI = make_data_uri((90, 90, 90), bands=(50, 50))
BLUE_OWN_URI = make_data_uri((30, 80, 220))
MAGENTA_PRE_URI = make_data_uri((210, 40, 190))
YELLOW_SYNC_URI = make_data_uri((235, 200, 30))


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = browser.new_context(viewport={'width': 1707, 'height': 960})
    page = ctx.new_page()
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:300]))
    page.on('console', lambda m: errors.append(m.text[:300]) if m.type == 'error' and 'fonts.g' not in m.text and 'ERR_' not in m.text and 'Failed to load resource' not in m.text else None)

    try:
        page.goto(app_url)
        page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=40000)
        if BACKUP:
            page.set_input_files('#importFile', BACKUP)
            zip_wait = " && LRFThumbs.count() > 0" if BACKUP.endswith('.zip') else ""
            page.wait_for_function(
                "!LRFApp.isSample() && LRFApp.state.plan.plantings.length > 100" + zip_wait
                + " && document.getElementById('saveState').dataset.state === 'saved'",
                timeout=60000,
            )
        else:
            # Wait for startup work.loadThumbs() before setup writes keptThumbs; otherwise a late
            # loadThumbs() completion overwrites setup's seeded thumbnails with bundled data/thumbs.json.
            page.wait_for_function(
                "!LRFApp.state.bundled || !LRFApp.state.bundled.thumbs || LRFThumbs.count() > 0",
                timeout=30000,
            )
        page.wait_for_function('!LRFApp.isSample() && !LRFApp.photoGaps().working', timeout=30000)

        # Pick 5 planted live varieties from distinct crops so each also drives its crop's Map/Timeline thumbnail.
        setup = page.evaluate("""async (arg) => {
          const plan = LRFApp.state.plan;
          const planted = new Set((plan.plantings || []).filter(p => p.varietyId && !p.liveTray).map(p => p.varietyId));
          const seenCrop = new Set();
          const chosen = [];
          for (const v of plan.varieties || []) {
            if (!v || v.active === false || v.deleted || !planted.has(v.id) || seenCrop.has(v.cropId)) continue;
            seenCrop.add(v.cropId);
            chosen.push(v);
            if (chosen.length === 5) break;
          }
          if (chosen.length < 5) return { ok: false, count: chosen.length };
          const [vKard, vMellow, vNabai, vDragon, vCaraflex] = chosen;
          const vBare = plan.varieties.find(v => v && v.active !== false && !v.deleted && v.cropId === 'tomato' && !chosen.includes(v));
          if (!vBare) return { ok: false, bare: false };
          const ops = [
            { kind: 'variety', before: vKard, after: { ...vKard, name: 'Kardinata', photo: { sourceUrl: 'https://old.invalid/kardinata.jpg' } } },
            { kind: 'variety', before: vMellow, after: (() => { const o = { ...vMellow, name: 'Mellow Star' }; delete o.photo; return o; })() },
            { kind: 'variety', before: vNabai, after: (() => { const o = { ...vNabai, name: 'Nabai Spring Pak Choi' }; delete o.photo; return o; })() },
            { kind: 'variety', before: vDragon, after: { ...vDragon, name: "Dragon's Tongue", photo: { sourceUrl: 'https://old.invalid/dragon.jpg' } } },
            { kind: 'variety', before: vCaraflex, after: { ...vCaraflex, name: 'Caraflex', photo: { sourceUrl: 'https://old.invalid/caraflex.jpg' } } },
            { kind: 'variety', before: vBare, after: (() => { const o = { ...vBare, name: 'Zz Photoless' }; delete o.photo; return o; })() },
          ];
          await LRFApp.revise('Set up photo store test varieties', ops);
          // Seed kept thumbnails before pointing to the store:
          // - Kardinata: previously fetched catalog thumbnail (recorded fetch origin with matching sig -> upgrades)
          // - Mellow Star & Nabai: no thumbnail at all (-> filled from store)
          // - Caraflex: pre-existing thumbnail WITH sourceUrl and NO origin record (backup restore / second device -> must stay)
          localStorage.removeItem('lrf-next:thumb-miss');
          localStorage.setItem('lrf-next:thumb-origin', JSON.stringify({
            [vKard.id]: { k: 'fetch', u: 'https://old.invalid/kardinata.jpg', s: LRFThumbs.thumbSig(arg.oldKard) }
          }));
          const next = { ...LRFApp.state.keptThumbs };
          next[vKard.id] = arg.oldKard;
          delete next[vMellow.id];
          delete next[vNabai.id];
          delete next[vBare.id];
          next[vCaraflex.id] = arg.magenta;
          LRFApp.state.keptThumbs = next;
          LRFThumbs.set(next);
          // Dragon's Tongue: grower explicitly uploads their own blue photo via keepThumb
          await LRFApp.keepThumb(vDragon.id, arg.blue);
          return {
            ok: true,
            ids: { kard: vKard.id, mellow: vMellow.id, nabai: vNabai.id, dragon: vDragon.id, caraflex: vCaraflex.id },
            bare: vBare.id,
            crops: { kard: vKard.cropId, mellow: vMellow.cropId }
          };
        }""", {'oldKard': OLD_KARD_URI, 'blue': BLUE_OWN_URI, 'magenta': MAGENTA_PRE_URI})
        check('prepared five planted test varieties across distinct crops', bool(setup and setup.get('ok')), setup)
        ids = setup['ids']

        # Point at the local mock photo store and run rebuildThumbs().
        page.evaluate("""async (origin) => {
          LRFThumbs.setStoreOrigin(origin);
          await LRFApp.rebuildThumbs();
        }""", store_origin)
        page.wait_for_function('!LRFApp.photoGaps().working', timeout=30000)
        page.wait_for_timeout(300)

        got = page.evaluate("""(ids) => ({
          kard: LRFThumbs.get(ids.kard),
          mellow: LRFThumbs.get(ids.mellow),
          nabai: LRFThumbs.get(ids.nabai),
          dragon: LRFThumbs.get(ids.dragon),
          caraflex: LRFThumbs.get(ids.caraflex),
        })""", ids)

        kard_im = decode_uri(got['kard'])
        kard_edges = edge_white_ratio(kard_im)
        kard_mid = kard_im.getpixel((kard_im.width // 2, kard_im.height // 2))
        check('Kardinata upgrades from recorded white-banded fetch to trimmed 240x240 square store photo',
              got['kard'] != OLD_KARD_URI and kard_im.size == (240, 240) and kard_edges[0] < 0.1 and kard_edges[1] < 0.1 and kard_mid[0] > 160 and kard_mid[1] < 80,
              {'size': kard_im.size, 'edges': kard_edges, 'mid': kard_mid})

        mellow_im = decode_uri(got['mellow'])
        mellow_edges = edge_white_ratio(mellow_im)
        mellow_mid = mellow_im.getpixel((mellow_im.width // 2, mellow_im.height // 2))
        check('Mellow Star (previously no photo) trims asymmetric white bands to 240x240 square',
              mellow_im.size == (240, 240) and mellow_edges[0] < 0.1 and mellow_edges[1] < 0.1 and mellow_mid[1] > 120 and mellow_mid[0] < 90,
              {'size': mellow_im.size, 'edges': mellow_edges, 'mid': mellow_mid})

        nabai_im = decode_uri(got['nabai'])
        nabai_corner = nabai_im.getpixel((nabai_im.width - 10, nabai_im.height - 10))
        check('Nabai Spring Pak Choi matches v_nabai, falls back to -original, and preserves corner supplier mark',
              '/photos/v_nabai-original' in STORE_HITS and '/photos/v_nabai-640.jpg' not in STORE_HITS and nabai_im.size == (240, 240) and nabai_corner[0] > 180 and nabai_corner[1] > 150 and nabai_corner[2] < 90,
              {'hits': sorted(set(STORE_HITS)), 'size': nabai_im.size, 'corner': nabai_corner})

        check('grower-uploaded photo via keepThumb is never overwritten even when matching store & having sourceUrl',
              got['dragon'] == BLUE_OWN_URI, {'same': got['dragon'] == BLUE_OWN_URI})
        check('existing thumbnail with sourceUrl and no origin record is never overwritten by the store',
              got['caraflex'] == MAGENTA_PRE_URI, {'same': got['caraflex'] == MAGENTA_PRE_URI})

        bare = setup['bare']
        page.wait_for_function('(id) => !!LRFThumbs.pic(id)', arg=bare, timeout=15000)
        crop_uri = page.evaluate('(id) => LRFThumbs.pic(id)', bare)
        crop_im = decode_uri(crop_uri)
        crop_mid = crop_im.getpixel((120, 120))
        page.evaluate("LRFApp.setView('seeds')")
        page.fill('#sdSearch', 'Zz Photoless')
        page.wait_for_timeout(400)
        crop_shown = page.evaluate("(uri) => [...document.querySelectorAll('#sdBody .thumb img')].some(i => i.src === uri)", crop_uri)
        page.fill('#sdSearch', '')
        check("a variety with no photo anywhere shows its crop's from the store, and is still asked for one of its own",
              crop_im.size == (240, 240) and crop_mid[2] > 170 and crop_mid[0] < 60 and crop_shown and page.evaluate('(id) => !LRFThumbs.get(id) && !(id in LRFApp.state.keptThumbs)', bare),
              {'size': crop_im.size, 'mid': crop_mid, 'shown': crop_shown})

        credit = page.evaluate("""() => {
          LRFPhotos.open();
          const line = document.querySelector("[data-hook='photos-credits']"), out = line && { says: line.textContent, links: [...line.querySelectorAll('a')].map(a => a.href) };
          document.querySelector('#photosShut').click();
          return out;
        }""")
        check('Photos says whose the crop photos are: the supplier once, and by name where a license asks for it',
              bool(credit) and 'Ann Example' in credit['says'] and 'CC BY 2.0' in credit['says'] and credit['links'] == ['https://www.johnnyseeds.com/', 'https://example.invalid/tomato', 'https://creativecommons.org/licenses/by/2.0/'], credit)

        # Bump store revision and explicitly re-run rebuildThumbs: grower uploads stay untouched.
        STORE_REV[0] = 'rev2'
        page.evaluate("async (ids) => { await LRFApp.rebuildThumbs([ids.dragon, ids.caraflex]); }", ids)
        page.wait_for_function('!LRFApp.photoGaps().working', timeout=30000)
        still = page.evaluate("(ids) => ({ dragon: LRFThumbs.get(ids.dragon), caraflex: LRFThumbs.get(ids.caraflex) })", ids)
        check('explicit rebuild after store revision bump still preserves grower uploads',
              still['dragon'] == BLUE_OWN_URI and still['caraflex'] == MAGENTA_PRE_URI, still)

        # Render check across Seeds (list + gallery), Map and Timeline at 1707 px and 390 px.
        page.evaluate("LRFApp.setView('seeds')")
        page.wait_for_timeout(400)
        page.fill('#sdSearch', 'Kardinata')
        page.wait_for_timeout(300)
        seeds_list_ok = page.evaluate("""(uri) => {
          const imgs = [...document.querySelectorAll('#sdBody .thumb img')];
          return imgs.some(i => i.src === uri);
        }""", got['kard'])
        seed_photos(page)
        page.wait_for_timeout(400)
        large = page.evaluate(GALLERY, ids['kard'])
        seeds_gal_ok = bool(large) and large['mid'][0] > 160 and large['mid'][1] < 80
        page.screenshot(path=os.path.join(shots, 'seeds-gallery-1707.png'))
        page.fill('#sdSearch', "Dragon's Tongue")
        page.wait_for_timeout(400)
        mine = page.evaluate(GALLERY, ids['dragon'])
        page.fill('#sdSearch', 'Caraflex')
        page.wait_for_timeout(400)
        unsaid = page.evaluate(GALLERY, ids['caraflex'])
        # the same photograph kept without a word of where it came from: now it may be exchanged
        page.evaluate("""async id => {
          const blob = await (await fetch(LRFThumbs.storeOrigin() + '/photos/v_caraflex-640.jpg')).blob();
          LRFThumbs.put(id, await LRFThumbs.make(blob));
          LRFApp.emit('plan');
        }""", ids['caraflex'])
        page.wait_for_timeout(400)
        same = page.evaluate(GALLERY, ids['caraflex'])
        page.evaluate('([id, uri]) => LRFThumbs.put(id, uri)', [ids['caraflex'], got['caraflex']])
        check("where a photo is shown large the store's sharp one takes its place, and never that of a photo the grower gave",
              bool(large and mine and unsaid and same) and large['wide'] > 400 and mine['wide'] <= 240 and unsaid['wide'] <= 240 and same['wide'] > 400,
              {'store': large, 'own': mine, 'other': unsaid, 'same': same})
        seed_photos(page)
        page.fill('#sdSearch', '')
        page.wait_for_timeout(200)

        page.evaluate("""(id) => {
          LRFApp.setView('timeline');
          const p = (LRFApp.state.plan.plantings || []).find(x => x.varietyId === id && !x.liveTray);
          if (p) { LRFApp.select({ type: 'planting', id: p.id }); LRFTimelineCard.more(); }
        }""", ids['kard'])
        page.wait_for_timeout(400)
        map_ok = page.evaluate("""(uri) => {
          const imgs = [...document.querySelectorAll('#panel .thumb img, .card .thumb img, #lib .thumb img')];
          return imgs.some(i => i.src === uri);
        }""", got['kard'])
        page.evaluate('LRFApp.select(null)')

        page.evaluate("LRFApp.setView('timeline')")
        page.wait_for_timeout(500)
        tl_ok = page.evaluate("""(uri) => {
          const imgs = [...document.querySelectorAll('.np-tl-name .thumb img')];
          return imgs.some(i => i.src === uri);
        }""", got['kard'])
        check('trimmed store thumbnail renders in Seeds list, Seeds gallery, Map and Timeline',
              seeds_list_ok and seeds_gal_ok and map_ok and tl_ok,
              {'seeds_list': seeds_list_ok, 'seeds_gal': seeds_gal_ok, 'map': map_ok, 'timeline': tl_ok})

        # Phone width 390 px check & screenshot of Seeds gallery
        page.set_viewport_size({'width': 390, 'height': 844})
        page.wait_for_timeout(300)
        full_planner(page)
        page.wait_for_timeout(300)
        page.evaluate("LRFApp.setView('seeds')")
        page.wait_for_timeout(300)
        seed_photos(page)
        page.wait_for_timeout(300)
        phone = page.evaluate(GALLERY, ids['kard'])
        check('the sharp store photo renders in Seeds gallery at 390 px phone width', bool(phone) and phone['wide'] > 400, phone)
        page.screenshot(path=os.path.join(shots, 'seeds-gallery-390.png'))
        page.set_viewport_size({'width': 1707, 'height': 960})
        page.wait_for_timeout(200)

        # Offline reload: store down -> all kept thumbnails still show from IndexedDB.
        page.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'", timeout=30000)
        store_srv.shutdown()
        store_srv.server_close()
        store_srv = None
        page.reload()
        page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=40000)
        page.wait_for_function('([own, crop]) => !!LRFThumbs.get(own) && !!LRFThumbs.pic(crop) && !LRFApp.photoGaps().working', arg=[ids['kard'], 'crop:tomato'], timeout=15000)
        after_reload = page.evaluate("""(ids) => ({
          kard: LRFThumbs.get(ids.kard),
          mellow: LRFThumbs.get(ids.mellow),
          nabai: LRFThumbs.get(ids.nabai),
          dragon: LRFThumbs.get(ids.dragon),
          caraflex: LRFThumbs.get(ids.caraflex),
        })""", ids)
        check('all store and grower thumbnails persist across reload with the photo store offline',
              after_reload == got and page.evaluate("LRFThumbs.pic('crop:tomato')") == crop_uri,
              {k: after_reload[k] == got[k] for k in got})

        # External replacement (e.g. synced grower upload from another device) is detected and protected.
        store_srv2 = socketserver.ThreadingTCPServer(('127.0.0.1', 0), StoreHandler)
        threading.Thread(target=store_srv2.serve_forever, daemon=True).start()
        store_origin2 = 'http://127.0.0.1:%d' % store_srv2.server_address[1]
        STORE_REV[0] = 'rev3'
        try:
            synced_ok = page.evaluate("""async (arg) => {
              const next = { ...LRFApp.state.keptThumbs, [arg.id]: arg.yellow };
              LRFApp.state.keptThumbs = next;
              LRFThumbs.set(next);
              LRFThumbs.setStoreOrigin(arg.origin);
              await LRFApp.rebuildThumbs();
              const origins = JSON.parse(localStorage.getItem('lrf-next:thumb-origin') || '{}');
              return { uri: LRFThumbs.get(arg.id), origin: origins[arg.id] || null };
            }""", {'id': ids['kard'], 'yellow': YELLOW_SYNC_URI, 'origin': store_origin2})
        finally:
            store_srv2.shutdown()
            store_srv2.server_close()
        check('external replacement over a prior store thumbnail is detected and protected from overwrite',
              synced_ok['uri'] == YELLOW_SYNC_URI and (synced_ok['origin'] or {}).get('k') == 'own',
              synced_ok)

        check('no page or console errors', not errors, errors[:5])
    except Exception as exc:
        check('check completed without error', False, str(exc)[:400])
    finally:
        ctx.close()
        browser.close()
        if store_srv is not None:
            store_srv.shutdown()
            store_srv.server_close()
        app_srv.shutdown()
        app_srv.server_close()

print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
sys.stdout.flush()
sys.exit(1 if failed else 0)
