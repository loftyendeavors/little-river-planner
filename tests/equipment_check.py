"""Soil meters and a clock's own meter in a real browser, on the made-up farm: a file of readings saved, a day's file kept as one summary in the farm's
time zone, a meter placed, read, moved, replaced and taken out from the page of its garden on a laptop and a phone, and a run's metered gallons.
usage: python3 -I equipment_check.py <app-dir>
"""
import functools
import http.server
import json
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import water, Watering, ZonePage, MeterPage


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
sample = json.loads((Path(__file__).resolve().parents[1] / 'tools/equipment/Sample-WH52.json').read_text())
passed, failed, errors, details = [], [], [], []
BOOK = "LRFApp.state.plan.lrfNext.waterFeed"
CH1 = 'soil_moisture_ec_ch1'


def check(name, ok, detail=None):
    (passed if ok else failed).append(name)
    if not ok:
        details.append([name, str(detail)[:900]])


def part(name, fn):
    """One job of the grower. What stops it half way fails it by its own name."""
    try:
        fn()
    except Exception as error:
        check(name, False, error)


def start(browser, width, zone='America/New_York', now=None):
    page = browser.new_page(viewport={'width': width, 'height': 842}, timezone_id=zone)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(8000)
    if now:
        page.clock.install(time=now)
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_function('window.LRFApp?.state.ready')
    water(page, 'Irrigation')
    page.get_by_label('Garden', exact=True).select_option('g-north-field')
    return page


def files(browser):
    page = start(browser, 390)
    counted = lambda: page.evaluate(f"['soil', 'soilDays'].map(t => Object.keys({BOOK}[t] || {{}}).filter(id => !({BOOK}.voids || {{}})[id]).length)")
    meters = MeterPage(page)
    meters.load('example.json', sample, CH1)
    said = meters.hook('sm-file-reads').inner_text()
    meters.tap('sm-file-save')
    once = counted()
    meters.load('example.json', sample, CH1)
    meters.tap('sm-file-save')
    again = page.locator('#waterWeek [role=alert]').inner_text()
    check('A file of readings is saved once, and loaded again it says so', '1.45 mS/cm' in said and once == [3, 0] and counted() == [3, 0] and 'already' in again, [said, once, counted(), again])
    meters.load('day.json', {'format': 'ecowitt-soil-day-v1', 'date': '2026-05-15', 'timeZone': 'America/New_York', 'gateway': 'Demo gateway', 'snapshots': [sample, sample]}, CH1)
    meters.tap('sm-file-save')
    check('A day’s file is kept as that day’s one summary', counted() == [3, 1], counted())
    meters.tap('sm-more')
    meters.tap('sm-readings')
    meters.tap('sm-reading-strike')
    left = counted()
    page.evaluate('LRFApp.undo()')
    check('A reading that was wrong is removed, and Undo brings it back', left == [2, 1] and counted() == [3, 1], [left, counted()])
    page.close()


def far_away(browser):
    page = start(browser, 390, zone='America/Los_Angeles')
    meters = MeterPage(page)
    evening = {'format': 'ecowitt-soil-day-v1', 'gateway': 'Demo gateway', 'date': '2026-01-01', 'timeZone': 'America/New_York',
               'snapshots': [{'code': 0, 'data': {'soil_ch2': {'soilmoisture': {'value': 44, 'unit': '%', 'time': 1767313800}}}}]}
    meters.load('evening.json', evening, 'soil_ch2')
    farm = meters.hook('sm-file-reads').inner_text()
    meters.tap('sm-file-save')
    old = {**{k: v for k, v in evening.items() if k != 'timeZone'}, 'date': '2025-12-31', 'snapshots': [{'code': 0, 'data': {'soil_ch3': {'soilmoisture': {'value': 39, 'unit': '%', 'time': 1767211200}}}}]}
    meters.load('old.json', old, 'soil_ch3')
    utc = meters.hook('sm-file-reads').inner_text()
    days = page.evaluate(f"Object.values({BOOK}.soilDays).map(d => [d.date, d.timeZone])")
    check('A day is the farm’s own day wherever the computer is, and an older file’s day stays a UTC one', '7:30 PM EST' in farm and 'UTC' in utc and days == [['2026-01-01', 'America/New_York']], [farm, utc, days])
    page.close()


# Bed `bed` read every two hours for a week: 10 points lost a day, up to 90 at each watering, and 62 now. Marked at 20 and 70 the sensor's points over a line of 50% are % of usable water.
WEEK = """({ bed, channel }) => {
  const now = Date.now(), b = LRFApp.state.plan.lrfNext?.waterFeed || {}, soil = { ...b.soil };
  for (let h = 0; h <= 160; h += 2) {
    const at = new Date(now - h * 36e5 - 60000).toISOString(), pct = 62 + (h / 2.4) % 33;
    for (const [kind, value, unit] of [['soilmoisture', 20 + pct - 50, '%'], ['temperature', 65 + (h % 24) / 4, '°F'], ['ec', 0.9 + pct / 1000, 'mS/cm']]) {
      const id = channel + kind + h;
      soil[id] = { id, gardenId: 'g-north-field', gateway: 'Barn', channel, kind, value, unit, at };
    }
  }
  LRFApp.saveWaterFeed({ ...b, soil }, 'Read a week');
}"""
PLACES = f"Object.values({BOOK}.probePlacements || {{}}).filter(p => !({BOOK}.voids || {{}})[p.id])"


def placed(browser, width):
    tag, page = f' at {width} px', start(browser, width, now='2027-07-02T18:00:00Z')
    beds = page.evaluate("""() => {
      const eng = LRFApp.state.engine, line = b => LRFCore.meterReading({ bedId: b.id, gardenId: b.gardenId, startAt: '2027-05-01T12:00:00.000Z', endAt: null }, { eng, book: {}, date: '2027-07-02', sensor: 30 }).bands.refill;
      return LRFApp.state.plan.beds.filter(b => b.gardenId === 'g-north-field' && b.active !== false && line(b) === 50).map(b => ({ id: b.id, no: String(b.bed), long: b.l }));
    }""")
    one, two = beds[0], beds[1]
    near = lambda p, bed, ft: p['bedId'] == bed['id'] and abs(p['fromTopFt'] - ft) <= 1
    standing = lambda: [p for p in page.evaluate(PLACES) if p['endAt'] is None]
    page.evaluate(WEEK, {'bed': one['id'], 'channel': 'soil_moisture_ec_ch4'})
    meters = MeterPage(page)
    quiet = lambda: page.clock.fast_forward(20000)   # on a phone the message lies over the keys until it goes

    def place():
        meters.spot(one['id'], 18, one['long'])
        now = meters.text()
        meters.tap('sm-save')
        here = standing()
        check('A bed pressed 18 ft down places the meter that sends readings there, with what it reads now beside it' + tag, len(here) == 1 and near(here[0], one, 18) and here[0]['channel'].endswith('ch4') and '32' in now and 'Meter 4' in now, [here, now])
    part('A bed pressed 18 ft down places the meter' + tag, place)

    def estimated():
        said = meters.text()
        check('A meter with no marks says its line is estimated and gives no share of usable water' + tag, 'estimated' in said and 'Water next' not in said and 'Water for the roots' not in said, said)
    part('A meter with no marks' + tag, estimated)

    def example():
        page.evaluate(f"""() => {{
          const b = {BOOK}, id = {PLACES}[0].id, start = new Date(Date.now() - 40 * 864e5).toISOString();
          let next = {{ ...b, probePlacements: {{ [id]: {{ ...b.probePlacements[id], startAt: start }} }} }};
          for (const [kind, reading] of [['full', 70], ['refill', 20]]) next = LRFEquipment.markMeter(next, id, kind, {{ reading, at: '2027-06-01T12:00:00.000Z' }}, {{ plan: LRFApp.state.plan, book: next, now: Date.now() }}).book;
          LRFApp.saveWaterFeed(next, 'Mark it');
        }}""")
        next = meters.hook('sm-next').inner_text()
        said, wet = meters.text(), meters.hook('sm-wet').inner_text()
        check('At 62%, losing about 10% a day and watered at 50%, it says Water next: tomorrow' + tag, 'tomorrow' in next and 'about 10% a day' in said and '62' in wet, [next, wet, said])
        wide = page.evaluate('[document.documentElement.scrollWidth, innerWidth]')
        check('The page of a meter is no wider than the screen' + tag, wide[0] <= wide[1], wide)
    part('At 62%, losing about 10% a day' + tag, example)

    def lost():
        before = standing()[0]
        page.evaluate(f"id => {{ const b = {BOOK}; LRFApp.saveWaterFeed({{ ...b, probePlacements: {{ [id]: {{ ...b.probePlacements[id], fromTopFt: null, fromTopAt: null }} }} }}, 'As placed before'); }}", before['id'])
        meters.tap('sm-say-where')
        meters.spot(one['id'], 30, one['long'])
        meters.tap('sm-save')
        here = standing()
        check('A meter placed before asks where it stands, and keeps its history and its marks' + tag, len(here) == 1 and near(here[0], one, 30) and [here[0][k] for k in ('id', 'startAt', 'marks')] == [before[k] for k in ('id', 'startAt', 'marks')], here)
    part('A meter placed before asks where it stands' + tag, lost)

    def moved():
        first = standing()[0]['id']
        meters.tap('sm-move')
        meters.spot(two['id'], 10, two['long'])
        meters.tap('sm-save')
        here = standing()
        old = page.evaluate(f"id => LRFSoilMeter.ofPlacement({BOOK}, {BOOK}.probePlacements[id]).length", first)
        check('Moved, it stands in the new bed and its readings so far stay with the old one' + tag, len(here) == 1 and near(here[0], two, 10) and here[0]['id'] != first and old > 40, [here, old])
    part('Moved, it stands in the new bed' + tag, moved)
    quiet()

    def replaced():
        was = standing()[0]
        meters.tap('sm-replace')
        meters.tap('sm-save')
        here = standing()
        check('A new meter in the same place starts its own history' + tag, len(here) == 1 and here[0]['id'] != was['id'] and near(here[0], two, was['fromTopFt']), here)
    part('A new meter in the same place' + tag, replaced)
    quiet()

    def out():
        meters.tap('sm-out')
        gone = standing()
        page.evaluate('LRFApp.undo()')
        check('Taken out, the garden has no meter, and Undo puts it back' + tag, gone == [] and len(standing()) == 1, [gone, standing()])
    part('Taken out, the garden has no meter' + tag, out)

    def whose():
        """A file about another meter, saved on this garden's page by a slip."""
        page.evaluate(f"() => {{ const b = {BOOK}; LRFApp.saveWaterFeed({{ ...b, soil: {{ ...b.soil, slip: {{ id: 'slip', gardenId: 'g-north-field', gateway: 'Barn', channel: 'soil_moisture_ec_ch9', kind: 'soilmoisture', value: 44, unit: '%', at: new Date().toISOString() }} }} }}, 'A slip'); }}")
        meters.tap('sm-more')
        meters.tap('sm-readings')
        first = meters.hook('sm-reading-strike').count()
        page.locator('#waterWeek').get_by_label('Whose readings').get_by_role('button', name='Meter 9', exact=True).click()
        meters.tap('sm-reading-strike')
        gone = page.evaluate(f"!!{BOOK}.voids?.slip")
        for _ in range(2): page.evaluate('LRFApp.undo()')
        meters.tap('sm-back')
        check('A reading of another meter saved in this garden can be found and removed' + tag, gone and first > 1, [first, meters.text()])
    part('A reading of another meter' + tag, whose)

    def elsewhere():
        """Taken out on another device while its spot is being said here."""
        was = standing()[0]
        page.evaluate(f"id => {{ const b = {BOOK}; LRFApp.saveWaterFeed({{ ...b, probePlacements: {{ ...b.probePlacements, [id]: {{ ...b.probePlacements[id], fromTopFt: null, fromTopAt: null }} }} }}, 'No spot'); }}", was['id'])
        meters.tap('sm-say-where')
        page.evaluate(f"id => {{ const b = {BOOK}; LRFApp.saveWaterFeed({{ ...b, probePlacements: {{ ...b.probePlacements, [id]: {{ ...b.probePlacements[id], endAt: new Date().toISOString() }} }} }}, 'Taken out'); LRFWaterView.render(); }}", was['id'])
        said = meters.text()
        for _ in range(2): page.evaluate('LRFApp.undo()')
        check('A meter taken out elsewhere while its spot is being said is told, and the page goes on' + tag, 'taken out or moved on another device' in said and standing()[0]['id'] == was['id'], said)
    part('A meter taken out elsewhere' + tag, elsewhere)

    def bedless():
        """Two meters, one of them in a bed that is gone from the Map."""
        page.evaluate(f"([bed, id]) => {{ const b = {BOOK}, src = {{ gateway: 'Barn', channel: 'soil_moisture_ec_ch9' }}; LRFApp.saveWaterFeed({{ ...b, probePlacements: {{ ...b.probePlacements, astray: {{ ...b.probePlacements[id], ...src, id: 'astray', bedId: 'no-such-bed', bedLabel: '99' }} }} }}, 'A meter in a bed that is gone'); }}", [one['id'], standing()[0]['id']])
        meters.hook('sm-astray').click()
        named = 'Meter 9, in bed 99' in meters.text()
        meters.tap('sm-out')
        left = [p['id'] for p in standing()]
        for _ in range(2): page.evaluate('LRFApp.undo()')
        check('A meter whose bed is gone from the Map can still be taken out' + tag, named and len(left) == 1 and 'astray' not in left, [left, meters.text()[:400]])
    part('A meter whose bed is gone' + tag, bedless)

    def odd():
        """Under a roof, where rain can't be what wet it."""
        page.evaluate(f"""() => {{
          const plan = LRFApp.state.plan, bed = plan.beds.find(b => b.gardenId === 'g-house-b' && b.active !== false), at = min => new Date(Date.now() - min * 60000).toISOString(), src = {{ gateway: 'House', channel: 'soil_moisture_ec_ch7' }};
          const b = LRFEquipment.placeProbe({BOOK}, {{ ...src, gardenId: bed.gardenId, bedId: bed.id, startAt: at(1440) }}, {{ plan, book: {BOOK}, uid: () => 'in-house' }}).book;
          const row = (min, value) => ({{ id: 'jump' + min, gardenId: bed.gardenId, ...src, kind: 'soilmoisture', value, unit: '%', at: at(min) }});
          LRFApp.saveWaterFeed({{ ...b, soil: {{ ...b.soil, a: row(45, 28), b: row(30, 29), c: row(5, 60) }} }}, 'A jump');
          LRFWaterView.openGarden(bed.gardenId, {{ show: 'meters' }});
        }}""")
        jump = meters.hook('sm-odd').count()
        page.evaluate(f"""() => {{
          const b = {BOOK}, p = b.probePlacements['in-house'], at = min => new Date(Date.now() - min * 60000).toISOString();
          LRFApp.saveWaterFeed({{ ...b, reports: {{ ...b.reports, w: {{ id: 'w', job: 'w', kind: 'run', gardenId: p.gardenId, zoneId: '', beds: [p.bedId], at: at(25), entered: at(24), elapsed: 15, status: 'Completed' }} }} }}, 'It was watered');
        }}""")
        check('In a house a jump with no watering is said to be odd, and one after a watering is not' + tag, jump == 1 and meters.hook('sm-odd').count() == 0, [jump, meters.text()])
    part('In a house a jump with no watering' + tag, odd)
    page.close()


def metered(browser):
    page = start(browser, 390)
    page.locator('[data-hook=wf-zone]').click()
    zone = ZonePage(page)
    zone.beds(zone.hook('zn-bed').evaluate_all('els => els.map(el => el.dataset.bed)'))
    zone.about(name='Test station', clock='Trial clock')
    zone.station(2)
    zone.save()
    if page.locator('[data-hook=gw-close]').count():
        page.locator('[data-hook=gw-close]').click()
    card = Watering(page, opener='[data-hook=wf-run]')
    card.minutes(8)
    card.save()
    page.locator('[data-hook=gw-entry]').first.click()
    page.locator('[data-hook=gw-meter]').click()
    page.get_by_label('Measured run volume').fill('37.85411784')
    page.get_by_label('Volume unit').select_option('L')
    page.get_by_label('I matched this zone', exact=False).check()
    page.get_by_role('button', name='Attach reading', exact=True).click()
    check('A run’s metered liters are kept with it as gallons', '10 gal' in card.text() and 'gallons metered' in card.text(), card.text())
    page.close()


try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        part('A file of readings is saved once', lambda: files(browser))
        part('A day is the farm’s own day', lambda: far_away(browser))
        for width in (1707, 390):
            part(f'The soil meters of a garden at {width} px', lambda: placed(browser, width))
        part('A run’s metered liters', lambda: metered(browser))
        check('No page threw an error', not errors, errors)
        browser.close()
finally:
    server.shutdown()
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed, 'details': details}, ensure_ascii=False))
sys.exit(1 if failed else 0)
