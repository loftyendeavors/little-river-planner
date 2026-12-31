"""Where the farm is, set on the farm's page (js/farmplace.js, farmfind.js, farmphoto.js), on the made-up farm in a real browser.

The outside services are stood in for here: no address, town or place leaves the machine. A town is found and offered by its state;
the pin keeps to its ground as the photo is moved and zoomed; the place, its town's name and its heights are kept in one step with
one Undo; a planner without sync finds towns only, and says so; an address goes to the sync service in the body of the request.
usage: python3 -I farmplace_check.py <app-dir> <shots-dir>
"""
import functools
import http.server
import json
import sys
import threading
import urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import as_typed


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
shots = Path(sys.argv[2])
shots.mkdir(parents=True, exist_ok=True)
passed, failed, asked = [], [], []
DOVERS = [('Dover', 'DE', 'Kent', 39.1582, -75.5244), ('Dover', 'NH', 'Strafford', 43.1979, -70.8737)]
# a hill of 40 feet with the farm on its side, kept as js/land.js keeps a reading
HILL = """() => { LRFLand.of = async (place, store) => {
  if (!place) return null;
  const cols = 260, rows = 170, m = Float32Array.from({ length: cols * rows }, (_, i) => 12 * Math.exp(-(((i % cols - 142) / 34) ** 2 + ((Math.floor(i / cols) - 78) / 22) ** 2)));
  const grid = { lat: place.lat, lon: place.lon, cols, rows, step: 10, m };
  await store.saveBlob('land', LRFLand.pack(place, grid)); return grid; }; }"""
PLACE = "(LRFApp.state.plan.settings.place || null)"


def check(label, result, detail=None):
    (passed if result else failed).append(label)
    if not result and detail is not None:
        print('   ', label, '::', str(detail)[:900], file=sys.stderr)


def names(route):
    q = urllib.parse.parse_qs(urllib.parse.urlparse(route.request.url).query)
    asked.append(route.request.url)
    where, rows = q.get('where', [''])[0], []
    if '/3/query' in route.request.url:
        if where:
            rows = [d for d in DOVERS if "='DOVER'" in where and ('state_alpha' not in where or f"'{d[1]}'" in where)]
        else:
            lon, lat = map(float, q['geometry'][0].split(','))
            rows = [d for d in DOVERS if abs(d[3] - lat) < 0.15 and abs(d[4] - lon) < 0.2]
    route.fulfill(json={'features': [{'attributes': {'gaz_name': n, 'state_alpha': s, 'county_name': c}, 'geometry': {'points': [[lon, lat]]}} for n, s, c, lat, lon in rows]}, headers={'access-control-allow-origin': '*'})


SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#7c8f63"/><path d="M0 0H256M0 0V256" stroke="#c9d3ae" stroke-width="3"/><circle cx="90" cy="150" r="40" fill="#5f7450"/></svg>'

try:
    with sync_playwright() as pw:
        browser = as_typed(pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']))
        for phone in (False, True):
            on = 'phone' if phone else 'computer'
            ctx = browser.new_context(viewport={'width': 390, 'height': 844} if phone else {'width': 1480, 'height': 900}, has_touch=phone, is_mobile=phone,
                                      timezone_id='UTC', geolocation={'latitude': 43.2, 'longitude': -70.88}, permissions=['geolocation'], service_workers='block')
            page, errors = ctx.new_page(), []
            page.on('pageerror', lambda err: errors.append(str(err)))
            ctx.route('**/geonames/MapServer/**', names)
            ctx.route('**/MapServer/tile/**', lambda r: r.fulfill(body=SVG, content_type='image/svg+xml'))
            ctx.route('**/ImageServer/**', lambda r: r.abort())
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.wait_for_function('window.LRFApp?.state.ready')
            page.evaluate(HILL)
            page.evaluate("LRFSowView.openPage('farm')")
            row = page.locator('[data-hook="farm-place"]')
            check(f'{on}: a farm with no place says so', row.inner_text().strip() == 'Not set', row.inner_text())
            row.click()
            sheet, keep, box = page.locator('[data-hook="place-sheet"]'), page.locator('[data-hook="place-keep"]'), page.locator('[data-hook="place-box"]')
            check(f'{on}: nothing can be kept while the pin is over a whole country', keep.is_disabled())
            box.fill('12 Main Street, Dover, DE')
            box.press('Enter')
            page.wait_for_function("!document.querySelector('[data-hook=\"place-keep\"]').disabled")
            check(f'{on}: without sync an address goes as far as its town, and the street is not sent', any("'DOVER'" in urllib.parse.unquote_plus(u) for u in asked) and not any('MAIN' in u.upper() for u in asked), asked)
            box.fill('Dover')
            box.press('Enter')
            page.locator('.np-locate-row').first.wait_for()
            check(f'{on}: two towns of one name are both offered', page.locator('.np-locate-row b').all_inner_texts() == ['Dover, DE', 'Dover, NH'], page.locator('.np-locate-row').all_inner_texts())
            page.locator('.np-locate-row', has_text='NH').click()
            page.wait_for_function("!document.querySelector('[data-hook=\"place-keep\"]').disabled && /every 3 ft/.test(document.querySelector('.np-locate-land').textContent)")
            check(f'{on}: the land found is drawn, with a line every 3 feet of a 40-foot hill', page.locator('.np-locate-land canvas').is_visible())
            page.screenshot(path=str(shots / f'{on}.png'))
            fits = page.evaluate("(() => { const s = document.querySelector('.np-locate'); return s.scrollHeight <= s.clientHeight + 1 && s.getBoundingClientRect().right <= innerWidth; })()")
            check(f'{on}: the panel fits its screen', fits)
            # the photo moved 100 to the right and 60 down puts the pin that much to the west and the north
            photo = page.locator('[data-hook="place-photo"]').bounding_box()
            x, y = photo['x'] + photo['width'] * 0.4, photo['y'] + photo['height'] * 0.3
            page.mouse.move(x, y)
            page.mouse.down()
            page.mouse.move(x + 100, y + 60, steps=4)
            page.mouse.up()
            check(f'{on}: nothing is kept while the photo has only just moved: the town is not looked up yet', keep.is_disabled())
            page.wait_for_function("!document.querySelector('[data-hook=\"place-keep\"]').disabled")
            keep.click()
            page.wait_for_function(f"{PLACE} !== null")
            place = page.evaluate(PLACE)
            scale = 360 / (256 * 2 ** 14)
            check(f'{on}: the place kept is what lies under the pin', abs(place['lon'] - (-70.8737 - 100 * scale)) < 2e-5 and abs(place['lat'] - (43.1979 + 60 * scale * 0.729)) < 2e-5 and place['name'] == 'Dover, NH', place)
            check(f'{on}: the row says the town, and the panel is shut', row.inner_text().strip() == 'Dover, NH' and not sheet.is_visible(), row.inner_text())
            page.evaluate("LRFApp.undo()")
            check(f'{on}: one Undo takes it back', page.evaluate(PLACE) is None and row.inner_text().strip() == 'Not set', row.inner_text())
            page.evaluate("LRFApp.redo()")
            row.click()
            page.get_by_role('button', name='Use where I am').click()
            page.wait_for_timeout(1200)
            page.get_by_role('button', name='Closer').click()
            page.wait_for_timeout(900)
            keep.click()
            page.wait_for_function(f"{PLACE}?.lat === 43.2")
            place = page.evaluate(PLACE)
            check(f'{on}: where this device is, named by the town it is in; closer keeps the pin where it was', place == {'lat': 43.2, 'lon': -70.88, 'name': 'Dover, NH'}, place)
            if not phone:
                read = page.evaluate("['Charleston West Virginia', 'Dover, de', 'Washington', 'St. Paul MN'].map(t => Object.values(LRFFarmFind.townOf(t)).join('|'))")
                check('a town is read with its state, with or without a comma', read == ['CHARLESTON|WV', 'DOVER|DE', 'WASHINGTON|', 'ST. PAUL|MN'], read)
                sent = []
                page.evaluate("LRFApp.linkService = () => ({ base: 'https://sync.example', key: 'a-made-up-token' })")

                def answer(route):
                    if route.request.method == 'OPTIONS':
                        return route.fulfill(status=204, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'})
                    sent.append((route.request.url, route.request.post_data))
                    return route.fulfill(json={'found': [{'name': 'Dover, DE', 'address': '12 MAIN ST, DOVER, DE, 19901', 'lat': 39.16, 'lon': -75.52}]}, headers={'access-control-allow-origin': '*'})
                ctx.route('https://sync.example/**', answer)
                row.click()
                box.fill('12 Main Street, Dover, DE')
                box.press('Enter')
                page.wait_for_timeout(1500)
                keep.click()
                page.wait_for_function(f"{PLACE}?.name === 'Dover, DE'")
                check('with sync, an address is found, and is sent in the body alone', sent == [('https://sync.example/place', json.dumps({'address': '12 Main Street, Dover, DE'}, separators=(',', ':')))], sent)
            check(f'{on}: no error on the page', not errors, errors)
            ctx.close()
        browser.close()
except Exception as error:   # noqa: BLE001
    failed.append(f'stopped: {str(error)[:600]}')
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed}))
sys.exit(1 if failed else 0)
