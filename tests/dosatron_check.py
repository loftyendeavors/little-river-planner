"""The Dosatrons' tanks, recipes and set-up in a real browser, on the made-up farm: setting one up on the farm's map, splitting
a house between two, the pH tank; Feed, where the gallons set give the pounds to weigh, a tank is marked filled or empty and
taken back, a suggested recipe is answered and a trip put on To do; the recipes page behind it; and all of it on a phone.
usage: python3 -I dosatron_check.py <app-dir> [shots-dir]
"""
import functools
import http.server
import json
import re
import sys
import threading
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import as_typed, water, Watering


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
SHOT_DIR = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else None
passed, failed, errors, details = [], [], [], []
HOUSE, OTHER, FIELD, EXTRA = 'g-house-b', 'g-house-a', 'g-north-field', 'g-south-field'


def check(name, ok, detail=None):
    (passed if ok else failed).append(name)
    if not ok:
        details.append([name, str(detail)[:1200]])
        print('   ', name, '::', str(detail)[:700], file=sys.stderr)


OLD_WORDS = [
    r'\bfullness\b',
    r'dry line',
    r'how full the ground',
    r'\bHold\b',
    r'Hold back',
    r'7-day',
    r'last 7 days',
    r'Water soon',
    r'\bmoves?\b',
    r'\bMoves?\b',
    r'\b[Dd]ashed\b',
    r'\b[Dd]otted\b',
    r'\bahead\b',
    r'\bkeeps\b(?! running)',
    r'That’s full',
    r"That's full",
    r'\b[Ii]nputs?\b',
    r'(?<![\w-])4×10\b',
    r'Keep it here',
    r'scale ›',
    r'Set its strength',
    r'days left',
]

AUDIT_FEED_JS = r"""([width, where]) => {
  const host = document.querySelector(where);
  const out = {
    overlaps: [],
    clips: [],
    dashes: [],
    smallSvgText: [],
    smallTargets: [],
    aimBandsTooThin: [],
    leakRedUsed: [],
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    text: ''
  };
  if (!host) return out;
  const svgs = [...host.querySelectorAll('svg')];
  for (const sv of svgs) {
    const q = sv.getBoundingClientRect();
    if (q.width === 0 || q.height === 0) continue;
    const vb = sv.viewBox && sv.viewBox.baseVal;
    const scale = vb && vb.width ? q.width / vb.width : 1;
    const texts = [...sv.querySelectorAll('text')]
      .filter(t => t.textContent.trim())
      .map(t => ({
        text: t.textContent.trim(),
        rect: t.getBoundingClientRect(),
        fs: parseFloat(t.getAttribute('font-size') || getComputedStyle(t).fontSize || '0') * scale
      }))
      .filter(o => o.rect.width > 0 && o.rect.height > 0);
    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i].rect;
        const b = texts[j].rect;
        const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ix > 2 && iy > 3) {
          out.overlaps.push(texts[i].text + ' | ' + texts[j].text);
        }
      }
    }
    for (const item of texts) {
      const r = item.rect;
      if (q.width >= 60 && (r.left < q.left - 3 || r.right > q.right + 3 || r.top < q.top - 3 || r.bottom > q.bottom + 3)) {
        out.clips.push(item.text.slice(0, 40));
      }
      const minFs = width <= 420 ? 10.45 : 9.95;
      if (item.fs > 0 && item.fs < minFs) {
        out.smallSvgText.push(item.text.slice(0, 24) + ' ' + item.fs.toFixed(1) + 'px');
      }
    }
    for (const el of sv.querySelectorAll('*')) {
      const d = el.getAttribute('stroke-dasharray');
      const st = el.getAttribute('stroke');
      const sw = parseFloat(el.getAttribute('stroke-width') || '0');
      if (d && d !== 'none' && d.trim() && st && st !== 'none' && sw > 0) {
        out.dashes.push('svg ' + el.tagName + ' ' + d);
      }
      const fill = (el.getAttribute('fill') || '').toLowerCase();
      const stroke = (st || '').toLowerCase();
      if (fill === '#d92d20' || stroke === '#d92d20') {
        out.leakRedUsed.push('svg ' + el.tagName);
      }
    }
    if (sv.classList.contains('wc-ppm-chart')) {
      const bands = [...sv.querySelectorAll('rect')].filter(r => (r.getAttribute('fill') || '').toLowerCase() === '#d7ecdd');
      for (const band of bands) {
        const rect = band.getBoundingClientRect();
        if (rect.width > 20 && rect.height < 8.8) {
          out.aimBandsTooThin.push(rect.height.toFixed(1) + 'px');
        }
      }
    }
  }
  for (const el of host.querySelectorAll('*')) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    const cs = getComputedStyle(el);
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (/dash|dot/i.test(cs['border' + side + 'Style']) && parseFloat(cs['border' + side + 'Width']) > 0) {
        out.dashes.push('border ' + el.tagName + ' ' + (el.className || ''));
      }
    }
    if (/dash|dot/i.test(cs.outlineStyle) && parseFloat(cs.outlineWidth) > 0) {
      out.dashes.push('outline ' + el.tagName + ' ' + (el.className || ''));
    }
    if (cs.color === 'rgb(217, 45, 32)' || cs.backgroundColor === 'rgb(217, 45, 32)') {
      out.leakRedUsed.push('css ' + el.tagName + ' ' + (el.className || ''));
    }
  }
  if (width <= 420) {
    const controls = host.querySelectorAll('.wf-dashboard-head button, .fd button, .np-w-tanks button');
    for (const el of controls) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.height < 43.5) {
        out.smallTargets.push((el.textContent || '').trim().slice(0, 30) + ' ' + rect.height.toFixed(1) + 'px');
      }
      if (rect.right > width + 1) {
        out.clips.push('control past edge: ' + (el.textContent || '').trim().slice(0, 30));
      }
    }
  }
  const svgTexts = [...host.querySelectorAll('svg text')].map(t => t.textContent.trim()).join(' ');
  out.text = (host.innerText || '') + ' ' + svgTexts;
  return out;
}"""

BOOK = "LRFApp.state.plan.lrfNext.waterFeed"
# Three Dosatrons:
#   d1 House B pair (5-11-26, 20 gal + 20 gal, filled 8 days ago, usual 10 days -> 2 days to the next fill)
#   d2 Front fields (17-5-17, 50 ppm, 20 gal, filled 2 days ago, usual 21 days -> 19 days to the next fill)
#   d3 Glass gardens (17-5-17, strength not set, 20 gal)
# Plus one sap test on House B for Potassium so press-for-why reads real recorded readings.
SEED = """([house, field, extra]) => {
  const D = LRFDosatrons, W = LRFWaterFeed, LT = LRFLabTests, plan = LRFApp.state.plan;
  let n = 0;
  let b = W.put(plan.lrfNext?.waterFeed || {}, 'products', W.product('cm', { name: '17-5-17', bag: 25, n: 17, p: 5, k: 17 }));
  b = D.save(b, 'd1', { name: 'House B', formula: 'tomato', tanks: { a: { gallons: 5 }, b: { gallons: 5 } } });
  b = D.save(b, 'd2', { name: 'Front fields', productId: 'cm', ppm: 50, tanks: { a: { gallons: 20 } } });
  b = D.save(b, 'd3', { name: 'Glass gardens', productId: 'cm', ppm: null, tanks: { a: { gallons: 20 } } });
  b = D.feedPlace(D.feedPlace(D.feedPlace(b, 'garden', house, 'd1'), 'garden', field, 'd2'), 'garden', extra, 'd3');
  const ago = days => new Date(Date.now() - days * 864e5).toISOString();
  const mark = days => ({ id: () => 's' + (++n), at: ago(days), entered: ago(days), plan });
  for (const [id, first, last] of [['d1', 18, 8], ['d2', 23, 2]]) {
    b = D.refill(b, id, mark(first));
    for (const t of D.tanksOf(D.one(b, id))) {
      b = D.empty(b, id, t.slot, { ...mark(last + 0.01), id: 's' + (++n) });
    }
    b = D.refill(b, id, mark(last));
  }
  const sapDate = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
  b = LT.save(b, 'sap-k-1', {
    kind: 'sap', date: sapDate, gardenId: house, lab: 'NovaCrop', reportId: 'S-1',
    readings: [{ analyte: 'Potassium', value: 2800, unit: 'ppm', method: 'Sap' }]
  }, plan);
  LRFApp.saveWaterFeed(b, 'Seed');
}"""

STUB_FEED_GUIDE = """() => {
  window.__origFeedGuide = LRFCore.feedGuide;
  LRFCore.feedGuide = (ctx, dosatronId, day) => {
    if (dosatronId !== 'd1') return null;
    return {
      ratio: 200,
      fillDay: day,
      elements: [
        { el: 'N', ppm: 149, aim: [140, 230], heading: 'rising', basis: [{ kind: 'sap', date: day, text: 'One sap test' }] },
        { el: 'P', ppm: 47, aim: [40, 60], heading: 'steady', basis: [{ kind: 'sap', date: day, text: 'One sap test' }] },
        { el: 'K', ppm: 210, aim: [180, 300], heading: 'falling', basis: [{ kind: 'sap', date: day, text: 'One sap test, potassium falling' }] },
        { el: 'Ca', ppm: 122, aim: [130, 190], heading: 'disagree', basis: [{ kind: 'walk', date: day, text: 'Walk and drain EC point opposite ways' }] },
        { el: 'Mg', ppm: 58, aim: [40, 60], heading: 'no test', basis: [] }
      ],
      suggestion: {
        atFill: day,
        basis: 'one',
        recipe: [{ tank: 2, product: 'Potassium nitrate', lbPerGal: 0.0625, lbFullTank: 1.25 }],
        change: [{ el: 'K', ppm: 14 }, { el: 'N', ppm: 5 }],
        backsIt: 'Potassium points down on one sap test, and nothing else has measured it since. So half the usual step.'
      }
    };
  };
  LRFWaterView.render();
}"""

CLEAR_FEED_GUIDE = """() => {
  if (window.__origFeedGuide) {
    LRFCore.feedGuide = window.__origFeedGuide;
  } else {
    delete LRFCore.feedGuide;
  }
  delete window.__origFeedGuide;
  LRFWaterView.render();
}"""

# noon at the farm: in the first hour of a day a watering just ended began the day before, and is offered no feed of today's tank
NOON = datetime.now(ZoneInfo('America/New_York')).replace(hour=12, minute=0, second=0, microsecond=0)

try:
    if SHOT_DIR:
        SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = as_typed(pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']))

        def opened(width, height, seed=False, **more):
            page = browser.new_page(viewport={'width': width, 'height': height}, timezone_id='America/New_York', **more)
            page.on('pageerror', lambda err: errors.append(str(err)))
            page.set_default_timeout(8000)
            page.clock.install(time=NOON)
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.wait_for_function('window.LRFApp?.state.ready')
            if seed:
                page.evaluate(SEED, [HOUSE, FIELD, EXTRA])
            return page

        # ── 1. Set-up on the farm map (unchanged #416 workflow) ──
        page = opened(1440, 900)
        hook = lambda name, more='': page.locator(f'#wfWrap [data-hook={name}]{more}')
        garden = lambda gid: hook('dv-garden', f'[data-garden={gid}]')
        named = lambda name: page.evaluate(f"name => Object.values({BOOK}.dosatrons).find(d => d.name === name) || null", name)
        press = lambda name: page.locator('#wfWrap').get_by_role('button', name=name, exact=True).first.click()
        water(page, 'Feed')
        first_key = page.locator('#waterWeek [data-hook=dv-first]')
        check('Feed, with none set up, offers the first', first_key.is_visible())
        first_key.click()
        hook('dv-name').fill('House B')
        garden(HOUSE).click()   # straight from the name: leaving the box saves it, and the press still counts
        first = named('House B')
        check('A name typed and a garden pressed at once are both kept', bool(first) and page.evaluate(f"{BOOK}.fedBy") == {f'garden:{HOUSE}': first['id']}, page.evaluate(BOOK))
        press('Two in line')
        hook('dv-formula').select_option('tomato')
        card = lambda: hook('dv-card').inner_text()
        check('A new Dosatron starts at 20 gallons; two in line with 4-18-38: 20 lb of each and 12 lb 8 oz of Epsom salt, 117 ppm nitrogen', all(x in card() for x in ('Full tank\n20 lb', 'Masterblend 4-18-38\n20 lb', 'Epsom salt\n12 lb 8 oz', '117 ppm')), card())
        press('1:100')
        check('At 1:100 the pounds halve, and the button pressed keeps the keyboard', 'Full tank\n10 lb' in card() and page.evaluate("document.activeElement.textContent") == '1:100', card())
        press('1:200')

        # ── a house on two ──
        hook('dv-add').click()
        hook('dv-name').fill('Plugs')
        page.keyboard.press('Enter')
        garden(HOUSE).click()
        asked = page.locator('.dv-said').inner_text()
        check('Pressing a garden another Dosatron feeds changes nothing and says whose it is', 'House B is on House B' in asked and page.evaluate(f"{BOOK}.fedBy") == {f'garden:{HOUSE}': first['id']}, asked)
        hook('dv-bed').nth(2).click()
        second = named('Plugs')
        fed = page.evaluate(f"""gid => LRFApp.state.plan.beds.filter(b => b.gardenId === gid).map(b => LRFDosatrons.sourceOf({BOOK}, b)?.dosatron?.name)""", HOUSE)
        check('One bed pressed moves to this Dosatron and the rest of the house stays', sorted(fed) == ['House B', 'House B', 'Plugs'] and garden(HOUSE).get_attribute('aria-pressed') == 'mixed' and 'House B, bed' in card(), [fed, card()])
        hook('dv-place-undo').click()
        check('Undo beside it puts the bed back', set(page.evaluate(f"Object.values({BOOK}.fedBy)")) == {first['id']})
        hook('dv-all').click()
        check('All of it moves with one press', page.evaluate(f"{BOOK}.fedBy") == {f'garden:{HOUSE}': second['id']}, page.evaluate(f"{BOOK}.fedBy"))
        garden(OTHER).click()
        check('Two gardens can share one Dosatron', all(x in card() for x in ('House A', 'House B')) and len(page.evaluate(f"Object.keys({BOOK}.fedBy)")) == 2)
        garden(OTHER).click()
        check('Pressing a garden again puts it on plain water, which is said', page.evaluate(f"{BOOK}.fedBy['garden:{OTHER}']") == '' and 'Plain water: House A.' in page.locator('.dv-farm').inner_text())

        page.evaluate(f"([gid, id]) => LRFApp.saveWaterFeed(LRFDosatrons.feedBeds({{ ...{BOOK}, fedBy: {{}} }}, LRFApp.state.plan, gid, [LRFApp.state.plan.beds.find(b => b.gardenId === gid).id], id), 'One bed')", [OTHER, second['id']])
        one = page.evaluate(f"Object.keys({BOOK}.fedBy)")
        garden(OTHER).click()
        check('Pressing a garden with one bed on this Dosatron and nothing said of the rest puts all of it on', len(one) == 1 and one[0].startswith('bed:') and page.evaluate(f"{BOOK}.fedBy") == {f'garden:{OTHER}': second['id']}, [one, page.evaluate(f"{BOOK}.fedBy")])
        page.evaluate(f"([gid, id]) => LRFApp.saveWaterFeed(LRFDosatrons.feedPlace({BOOK}, 'garden', gid, id), 'Back')", [HOUSE, second['id']])

        # ── the pH tank ──
        ph = hook('dv-ph')
        ph.get_by_role('button', name='Lowers the pH, with acid').click()
        nothing = ph.inner_text()
        ph.get_by_role('button', name='Well water').click()
        untested = ph.inner_text()
        hook('dv-alkalinity').fill('200')
        page.keyboard.press('Enter')
        check('The pH tank has no dose until its water is said and tested: 200 ppm then gives 55 fl oz at 1:500', 'fl oz' not in nothing + untested and 'which water' in nothing and 'tested' in untested and '55 fl oz' in ph.inner_text(), [nothing, untested, ph.inner_text()])
        hook('dv-alkalinity').fill('400')
        page.keyboard.press('Enter')
        strong = ph.inner_text()
        ph.get_by_role('button', name='Town water').click()
        check('Too much acid for a Dosatron is said, and town water keeps a test of its own', 'Too strong' in strong and 'fl oz' not in ph.inner_text() and page.evaluate(f"{BOOK}.waters") == {'well': {'alkalinity': 400}}, [strong, ph.inner_text()])
        hook('dv-name').fill('House B')
        page.keyboard.press('Enter')
        check('A name already used is refused and the card keeps the one it had', hook('dv-name').input_value() == 'Plugs' and bool(named('Plugs')))
        hook('dv-remove').click()
        check('A Dosatron taken away leaves its house unsaid, with Undo', not named('Plugs') and f'garden:{HOUSE}' not in page.evaluate(f"{BOOK}.fedBy") and page.locator('.dv-said button').count() == 1, page.evaluate(BOOK))
        press('House B')
        for width in (900, 1280, 1707, 3440):
            page.set_viewport_size({'width': width, 'height': 900})
            page.evaluate("LRFApp.setView('map'); LRFApp.setView('water')")
            page.wait_for_timeout(250)
            seen = page.evaluate("""() => { const map = document.querySelector('.dv-map').getBoundingClientRect(), tags = [...document.querySelectorAll('.dv-garden')];
              const shown = tags.filter(t => t.dataset.unnamed !== '1').map(t => t.lastElementChild.getBoundingClientRect());
              const over = shown.some((a, i) => shown.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
              return { gardens: tags.length, shown: shown.length, over, out: shown.some(r => r.left < map.left - 1 || r.right > map.right + 1 || r.top < map.top - 1 || r.bottom > map.bottom + 1), wide: document.documentElement.scrollWidth > innerWidth }; }""")
            check(f'At {width} wide the gardens’ names stand clear of one another inside the map', seen['gardens'] >= 14 and seen['shown'] >= seen['gardens'] - 1 and not (seen['over'] or seen['out'] or seen['wide']), seen)
        page.close()

        # ── 2. Feed: what to weigh for the tank to fill, and the others by the day they run out ──
        page = opened(1440, 900, True)
        water(page, 'Feed')
        feed = lambda name, more='': page.locator(f'#waterWeek [data-hook={name}]{more}')
        tank = lambda slot: feed('tk-lead-card').locator(f'[data-hook=tk-tank][data-slot={slot}]')
        row = lambda did: feed('tk-row', f'[data-dosatron={did}]')
        on = lambda place, name: place.locator(f'[data-hook={name}]')
        lead = lambda: feed('tk-lead-card').first.get_attribute('data-dosatron')
        weighs = lambda slot: {el.get_attribute('data-product'): float(el.locator('strong').evaluate('el => el.firstChild.textContent')) for el in on(tank(slot), 'tk-weight').all()}
        fills = lambda: page.evaluate(f"LRFWaterFeed.groups({BOOK}, 'refill').length")
        state = lambda did, slot='a': page.evaluate(f"([id, slot]) => LRFDosatrons.level({BOOK}, LRFDosatrons.tankOf({BOOK}, id, slot)).state", [did, slot])
        put_in = lambda did, slot='a': [last_mix(did, slot).get(k) for k in ('added', 'gallons', 'remainder')]   # the water, what the tank then holds, and what was seen in it
        last_mix = lambda did, slot='a': page.evaluate(f"([id, slot]) => LRFWaterFeed.lastMix({BOOK}, LRFDosatrons.tankOf({BOOK}, id, slot).id).chosen", [did, slot])
        used = lambda: page.evaluate(f"""() => {{ const all = {{}}; for (const g of LRFWaterFeed.groups({BOOK}, 'refill')) for (const [id, x] of Object.entries(g.chosen.items || {{}})) all[id] = Math.round(((all[id] || 0) + x.lb) * 1000) / 1000; return all; }}""")

        def audit(name, width, where='#waterWeek'):
            got = page.evaluate(AUDIT_FEED_JS, [width, where])
            words = got.pop('text')
            old = [pat for pat in OLD_WORDS if re.search(pat, words)]
            wide = got.pop('scrollWidth') > width + 1
            got.pop('clientWidth')
            check(name, bool(words.strip()) and not old and not wide and not any(got.values()), {'audit': got, 'old': old, 'wide': wide})

        check('The one that runs out first leads, and each of the others says when it runs out, or that its strength is not set',
              lead() == 'd1' and row('d1').count() == 0 and '19 days' in row('d2').inner_text() and 'Strength not set' in row('d3').inner_text(), [lead(), row('d2').inner_text(), row('d3').inner_text()])
        check('Each tank stands at the gallons that fill it, with the pounds for that much water',
              [on(tank(x), 'tk-gallons').input_value() for x in 'ab'] == ['4', '4'] and weighs('a') == {'Calcium nitrate': 4} and weighs('b') == {'Masterblend 4-18-38': 4, 'Epsom salt': 2.5}, [weighs('a'), weighs('b')])
        on(tank('a'), 'tk-gallons').fill('3')
        typed, says = weighs('a'), tank('a').inner_text()
        for _ in range(4):
            less = tank('a').get_by_role('button', name=re.compile('^Less'))
            if less.is_enabled():
                less.click()
        check('The pounds follow the gallons typed or stepped, which do not go under one; the other tank stays as it was',
              typed == {'Calcium nitrate': 3} and '80%' in says and weighs('a') == {'Calcium nitrate': 1} and on(tank('a'), 'tk-gallons').input_value() == '1' and weighs('b')['Epsom salt'] == 2.5, [typed, says, weighs('a')])
        on(tank('a'), 'tk-gallons').fill('3')
        was, shelf = fills(), used()
        on(tank('b'), 'tk-filled').click()
        one = used()
        check('Tank 2 may go first: it alone is filled, and what was weighed for it comes off the shelf',
              fills() == was + 1 and [state('d1'), put_in('d1', 'b')] == ['full', [4, 5, None]] and one['epsom-salt'] == round(shelf['epsom-salt'] + 2.5, 3) and one['calcium-nitrate'] == shelf['calcium-nitrate'] and lead() == 'd1' and on(tank('b'), 'tk-undo').is_visible(), [shelf, one])
        on(tank('a'), 'tk-filled').click()
        both = used()
        check('With both filled, the next one leads and a line above says so', feed('tk-both').is_visible() and lead() == 'd2' and fills() == was + 2 and both['calcium-nitrate'] == round(shelf['calcium-nitrate'] + 3, 3), [lead(), both])
        check('A tank given 3 gallons where 4 would fill it stands at 80%, not full', put_in('d1') == [3, 4, None] and feed('tk-both').locator('[aria-label*="80%"]').count() == 1 and 'filled' in feed('tk-both').inner_text(), [put_in('d1'), feed('tk-both').inner_text()])
        audit('With both filled nothing on the page overlaps, is cut off or runs past its edge', 1440)
        row('d1').click()
        on(tank('b'), 'tk-undo').click()
        check('Undo on the tank filled first takes back that tank alone, on the shelf too', fills() == was + 1 and used() == {**shelf, 'calcium-nitrate': both['calcium-nitrate']} and on(tank('a'), 'tk-undo').is_visible() and on(tank('b'), 'tk-filled').is_visible(), [both, used()])
        on(tank('a'), 'tk-undo').click()
        check('Undo on the other brings back the shelf as it was', fills() == was and used() == shelf, [shelf, used()])

        on(tank('a'), 'tk-empty').click()
        check('With calcium nitrate empty the head says what the crop goes without', state('d1') == 'empty' and 'no calcium, and only 21% of the nitrogen' in feed('tk-lead-card').inner_text().lower() and on(tank('a'), 'tk-gallons').input_value() == '5', feed('tk-lead-card').inner_text())
        on(tank('a'), 'tk-undo-empty').click()
        check('Undo takes the empty mark back', state('d1') == 'full')

        row('d3').click()
        check('A Dosatron with no strength set has nothing to weigh, and leads to its set-up', lead() == 'd3' and feed('tk-weight').count() == 0 and feed('tk-setup').is_visible(), feed('tk-lead-card').inner_text())
        row('d1').click()

        # ── a recipe Scout suggests ──
        page.evaluate(STUB_FEED_GUIDE)
        ask = feed('tk-scout').inner_text()
        check('A suggested product is asked beside the fill, in pounds for all the tank then holds, and is not yet weighed', '0.31 lb' in ask and 'Tank 2' in ask and 'Potassium nitrate' not in weighs('b'), ask)
        on(tank('b'), 'tk-gallons').fill('2')
        check('Its pounds follow the gallons', '0.19 lb' in feed('tk-scout').inner_text(), feed('tk-scout').inner_text())
        on(tank('b'), 'tk-gallons').fill('4')
        audit('With a question standing, nothing on the page overlaps, is cut off or runs past its edge', 1440)
        on(tank('a'), 'tk-filled').click()
        check('The question holds up no fill', fills() == was + 1 and feed('tk-scout-yes').is_visible())
        feed('tk-scout-no').click()
        refused = [weighs('b'), feed('tk-scout-no').count()]
        feed('tk-scout-undo').click()
        check('Not now is one press, and can be taken back', 'Potassium nitrate' not in refused[0] and refused[1] == 0 and feed('tk-scout-no').is_visible(), refused)
        feed('tk-scout-yes').click()
        added = weighs('b')
        on(tank('a'), 'tk-undo').click()
        check('Said yes to, it is weighed with the rest of its tank, and stays when the other tank is taken back', added.get('Potassium nitrate') == 0.31 and weighs('b') == added, [added, weighs('b')])
        feed('tk-scout-undo').click()
        check('After another change what was said yes to can still be left out', 'Potassium nitrate' not in weighs('b'), weighs('b'))
        page.evaluate("LRFApp.undo()")
        on(tank('b'), 'tk-filled').click()
        check('The fill it was for ends it', feed('tk-scout').count() == 0)
        on(tank('b'), 'tk-undo').click()
        check('Taking that fill back brings it back', weighs('b').get('Potassium nitrate') == 0.31, weighs('b'))

        # ── the recipes page behind it ──
        feed('tk-recipes').click()
        chart = lambda: hook('wc-ppm-chart').get_attribute('aria-label') or ''
        check('Recipes and stock shows the feed after the fill with what was said yes to, and the record of it', 'K 210 to 224 ppm' in chart() and 'N 149 to 154 ppm' in chart() and 'Accepted' in hook('feed-record').inner_text() and feed('tk-lead-card').count() == 0, [chart(), hook('feed-record').inner_text()[:300]])
        audit('Recipes and stock: nothing overlaps, is cut off or runs past its edge', 1440, '#wfWrap')
        hook('feed-el-why', '[data-element="K"]').click()
        why = hook('feed-why-panel').inner_text()
        check('Pressing an element opens the readings behind it, the lab tests among them', 'Potassium' in why and '2,800 ppm' in why, why)
        hook('feed-pounds-toggle').click()
        check('The pounds of each element this week open by crop', hook('feed-pounds-panel').is_visible())
        page.evaluate("for (let i = 0; i < 3; i++) LRFApp.undo()")
        page.evaluate(CLEAR_FEED_GUIDE)
        check('With nothing suggested, it shows the recipe as set up', '117 ppm' in hook('feed-ppm-card').inner_text() and 'Set by you' in hook('feed-record').inner_text(), hook('feed-ppm-card').inner_text()[:300])
        hook('feed-which').select_option('d3')
        check('One with no strength set shows no chart and leads to its set-up', hook('wc-ppm-chart').count() == 0 and hook('feed-unset').is_visible() and hook('feed-edit-setup').is_visible())
        hook('dv-page-feed').click()

        # ── the days gone by, and a trip ──
        page.clock.set_fixed_time(NOON + timedelta(days=20))
        page.evaluate("LRFWaterView.render()")
        was = fills()
        feed('tk-not-yet').click()
        put_off = [feed('tk-yes').count(), fills()]
        page.clock.set_fixed_time(NOON + timedelta(days=21))
        page.evaluate("LRFWaterView.render()")
        feed('tk-yes').click()
        check('One whose days have run out asks if it was filled: Not yet puts it off for the day, Yes fills it from empty',
              put_off == [0, was] and fills() == was + 1 and put_in('d2') == [20, 20, None] and '21 days' in row('d2').inner_text(), [put_off, fills(), row('d2').inner_text()])
        page.evaluate("LRFApp.undo()")
        page.clock.set_fixed_time(NOON + timedelta(hours=1))
        check('A trip is offered only where two run out together', feed('tk-trip').count() == 0)
        page.evaluate(f"""([garden, days]) => {{
          const D = LRFDosatrons, plan = LRFApp.state.plan, ago = n => new Date(Date.now() - n * 864e5).toISOString();
          const mark = (id, n) => ({{ id: () => id, at: ago(n), entered: ago(n), plan }});
          let b = D.feedPlace(D.save({BOOK}, 'd4', {{ name: 'Berries', productId: 'cm', ppm: 50, tanks: {{ a: {{ gallons: 20 }} }} }}), 'garden', garden, 'd4');
          b = D.refill(D.empty(D.refill(b, 'd4', mark('r1', days + 8)), 'd4', 'a', {{ ...mark('', 8.01), id: 'e1' }}), 'd4', mark('r2', 8));
          LRFApp.saveWaterFeed(b, 'Another');
        }}""", [OTHER, 12])
        feed('tk-plan').click()
        jobs = page.evaluate(f"LRFWalkLog.tasks({BOOK}).map(x => [x.text, x.due])")
        check('The two that run out within days of each other go on To do once, for the day the first does, with what to bring',
              len(jobs) == 1 and 'House B and Berries' in jobs[0][0] and 'lb of 17-5-17' in jobs[0][0] and jobs[0][1] == (NOON + timedelta(days=2)).strftime('%Y-%m-%d') and feed('tk-plan').count() == 0, jobs)
        page.evaluate("LRFApp.undo(); LRFApp.undo()")

        # ── stock left from another mix ──
        page.evaluate(f"LRFApp.saveWaterFeed(LRFDosatrons.save({BOOK}, 'd2', {{ ...LRFDosatrons.one({BOOK}, 'd2'), ratio: 100 }}), 'Scale d2')")
        row('d2').click()
        shown = ['from 1:200 to 1:100' in on(tank('a'), 'tk-old').inner_text(), on(tank('a'), 'tk-gallons').is_disabled(), on(tank('a'), 'tk-gallons').input_value()]
        on(tank('a'), 'tk-filled').click()
        saved = last_mix('d2')
        check('Over stock of another mix the page asks for a full tank and the scale turned, and writes down a full one', shown == [True, True, '20'] and [saved.get('remainder'), saved.get('ratio')] == [0, 100], [shown, saved])
        page.evaluate("LRFApp.undo(); LRFApp.undo()")

        # Standing stock in Record watering (waterview.js + dosatrons.js)
        page.evaluate(f"LRFApp.saveWaterFeed(LRFDosatrons.save({BOOK}, 'd2', {{ ...LRFDosatrons.one({BOOK}, 'd2'), ppm: 100 }}), 'Stronger')")
        water(page, 'Fertility')
        card = Watering(page, FIELD)
        ppm = lambda: page.locator('#waterWeek .np-w-ppm b').first.inner_text()
        check('A watering is written down at the 50 ppm that stands in the tank, not the 100 the set-up now mixes',
              ppm() == '50' and all(t in card.text() for t in ('Front fields', '1 to 200')), card.text())
        card.close()
        water(page, 'Feed')
        on(tank('a'), 'tk-empty').click()
        water(page, 'Fertility')
        card = Watering(page, HOUSE)
        card.gallons(50)   # its minutes not said, it is taken at this minute
        offered = ppm()
        card.press('gw-feed', 'Plain water')
        card.press('gw-feed', 'With feed')
        chosen = ppm()
        ago = lambda days: page.evaluate("days => new Date(Date.now() - days * 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16)", days)
        card.started(ago(1))
        yesterday = ppm()
        check('With the calcium out a watering now is 24 ppm, offered or chosen by hand; one that started yesterday is 117',
              [offered, chosen, yesterday] == ['24', '24', '117'], [offered, chosen, yesterday])
        card.more()
        card.fill('gw-ratio', 400)
        for days in (2, 3):
            card.started(ago(days))
        check('A scale typed in stands while the time is put right, change after change',
              card.hook('gw-ratio').input_value() == '400' and '1 to 400' in card.text() and ppm() == '58', card.text())
        card.close()
        last = lambda gid: page.evaluate(f"id => {{ const g = LRFWaterFeed.groups({BOOK}, 'run').filter(g => g.chosen.gardenId === id).at(-1); return g && [g.chosen.elapsed, LRFWaterFeed.water(g).basis === 'Metered', g.chosen.feed?.mode ?? null]; }}", gid)
        card = Watering(page, EXTRA)
        card.gallons(30)
        unsaid = card.pressed('gw-feed')
        card.save()
        card.close()
        check('A Dosatron with no mix set yet offers no feed, and its watering is kept all the same', unsaid == [] and last(EXTRA) == [None, True, None], [unsaid, last(EXTRA)])
        page.evaluate(f"LRFApp.saveWaterFeed(LRFDosatrons.empty({BOOK}, 'd2', 'a', {{ id: () => 'dry', at: new Date().toISOString(), entered: new Date().toISOString(), plan: LRFApp.state.plan }}), 'Ran out')")
        card = Watering(page, FIELD)
        card.gallons(50)
        after = card.pressed('gw-feed')
        card.minutes(3)
        before = card.pressed('gw-feed')
        card.save()
        card.close()
        check('A tank marked empty just now: a watering that began before that was fed, one that begins now is plain', [after, before] == [['Plain water'], ['With feed']], [after, before])
        check('Gallons typed and then left for minutes are not saved as read off a meter', last(FIELD)[:2] == [3, False], last(FIELD))
        page.close()

        # ── 3. A pair in the season's figures, in the plan's own year ──
        page = browser.new_page(viewport={'width': 1440, 'height': 900}, timezone_id='America/New_York')
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp?.state.ready')
        page.clock.set_fixed_time(f"{page.evaluate('LRFApp.planYear()')}-07-19T14:00:00Z")
        page.evaluate(SEED, [HOUSE, FIELD, EXTRA])
        page.evaluate(f'''gid => {{ const D = LRFDosatrons, W = LRFWaterFeed, plan = LRFApp.state.plan, at = new Date().toISOString(); let b = {BOOK}; const d = D.one(b, 'd1');
          const run = W.run({{ id: 'z', gardenId: gid, name: 'Garden watering', beds: [] }}, {{ id: 'ran', at, elapsed: '', meter: 1800, planned: '', status: 'Completed', source: 'Grower observation' }});
          b = W.put(b, 'reports', {{ ...run, entered: at, feed: D.fed(b, d, 'whole', 200) }});
          b = D.saveWater(D.save(b, 'd1', {{ ...d, water: 'well', ph: {{ way: 'down', ratio: 500, gallons: 5 }} }}), 'well', 200);
          LRFApp.saveWaterFeed(D.refill(b, 'd1', {{ id: () => 'acid', at, entered: at, slots: ['ph'], plan }}), 'A season'); }}''', HOUSE)
        water(page, 'Fertility')
        page.get_by_label('Garden', exact=True).select_option(HOUSE)
        table, said = page.locator('.wf-garden .wf-nutrients').first.inner_text(), page.locator('[data-hook=wf-nitrogen]').first.inner_text()
        row_of = lambda name: next((line for line in table.split('\n') if line.startswith(name)), '')
        check('A pair filled twice and 1,800 gallons through it: the 1.95 lb mixed is counted once, and the acid is no feed',
              '1.95 lb' in row_of('Counted as fed') and '1.755 lb' in row_of('Logged waterings') and '4 tank mixes' in said,
              [table, said])
        page.close()

        # ── 4. By touch, on a tablet ──
        page = opened(1180, 820, has_touch=True)
        water(page, 'Feed')
        page.locator('#waterWeek [data-hook=dv-first]').tap()
        page.locator('[data-hook=dv-name]').tap()
        page.locator('[data-hook=dv-name]').fill('By touch')
        page.locator(f'[data-hook=dv-garden][data-garden={OTHER}]').tap()
        page.wait_for_timeout(700)
        touched = page.evaluate(BOOK)
        check('By touch too, a name typed and a garden pressed at once are both kept',
              [d['name'] for d in touched['dosatrons'].values()] == ['By touch'] and f'garden:{OTHER}' in (touched.get('fedBy') or {}),
              touched)
        page.close()

        # ── 5. On a phone: the tank in hand fills the screen ──
        page = opened(390, 844, True, has_touch=True, is_mobile=True)
        page.locator('[data-hook=wf-phone-tanks]').tap()
        page.evaluate(STUB_FEED_GUIDE)
        feed('tk-lead').tap()
        check('On a phone the list’s own key opens the tank to fill, and there is no set-up', feed('tk-tank').get_attribute('data-slot') == 'a' and page.locator('[data-hook=dv-page-setup]').count() == 0)
        audit('On a phone nothing overlaps, is cut off or runs past its edge, and every key is 44 high', 390)
        gallons = feed('tk-gallons')
        gallons.tap()
        gallons.fill('3')
        check('While the figure is typed the pounds stay in sight, and one key ends it', feed('tk-weight').is_visible() and feed('tk-weight').locator('strong').inner_text().startswith('3') and not feed('tk-filled').is_visible() and feed('tk-use').is_visible())
        feed('tk-use').tap()
        was = fills()
        feed('tk-filled').tap()
        check('One tank filled, the other comes up', fills() == was + 1 and put_in('d1') == [3, 4, None] and feed('tk-tank').get_attribute('data-slot') == 'b' and feed('tk-scout-yes').is_visible())
        audit('With a question on it the phone still holds everything', 390)
        feed('tk-scout-yes').tap()
        check('What is said yes to is weighed', feed('tk-weight', '[data-product="Potassium nitrate"]').is_visible())
        feed('tk-filled').tap()
        check('Both filled, the page says so with an Undo', feed('tk-both').is_visible() and fills() == was + 2)
        audit('Both filled, the phone still holds everything', 390)
        feed('tk-both').locator('[data-hook=tk-undo]').tap()
        check('Undo there takes back the tank filled last and shows it', fills() == was + 1 and feed('tk-tank').get_attribute('data-slot') == 'b')
        feed('tk-all').tap()
        listed = feed('tk-row').evaluate_all("L => L.map(el => el.dataset.dosatron)")
        audit('The list of them all fits a phone', 390)
        row('d3').locator('button').tap()
        check('The list has every Dosatron, the first to run out on top, and one with no strength says where to set it', listed == ['d1', 'd2', 'd3'] and feed('tk-unset').is_visible() and feed('tk-setup').count() == 0, listed)
        page.locator('#waterWeek').get_by_role('button', name='Back', exact=True).tap()
        check('Back from one opened in the list is the list', feed('tk-row').count() == 3)

        feed('tk-recipes').tap()
        hook('feed-which').select_option('d2')
        hook('feed-phone-tab', '[data-tab="readings"]').tap()
        readings = hook('feed-readings').inner_text()
        check('Readings on a phone counts the nitrogen mixed into tanks where no watering is written down', 'Mixed into tanks this week:' in readings and 'No waterings or tank mixes recorded this week.' not in readings, readings[:400])
        audit('Readings fits a phone', 390, '#wfWrap')
        hook('feed-which').select_option('d1')
        hook('feed-phone-tab', '[data-tab="record"]').tap()
        check('The recipe record on a phone has what was said yes to', 'Accepted' in hook('feed-record').inner_text(), hook('feed-record').inner_text()[:300])
        audit('The recipe record fits a phone', 390, '#wfWrap')
        page.evaluate("LRFApp.undo(); LRFApp.undo()")
        page.evaluate(CLEAR_FEED_GUIDE)
        page.click('#phoneBar [data-place="today"]')
        check('Today has the tank that is nearly due',
              page.evaluate("LRFApp.state.view") == 'sow' and page.locator('[data-hook=wf-tasks] [data-hook=dv-tank]').count() == 1)
        # both tanks of House A last 15 days; six days ago the first was filled to its line and the second half way, which lasts 8
        page.evaluate(f"""() => {{ const D = LRFDosatrons, day = n => new Date(Date.now() - n * 86400000).toISOString(), how = n => ({{ at: day(n), entered: day(n), plan: LRFApp.state.plan }}), id = () => LRFApp.uid();
          const clean = {{ ...{BOOK}, reports: {{}} }}, full = D.refill(clean, 'd1', {{ ...how(21), id, left: {{ a: 0, b: 0 }} }});
          const dry = ['a', 'b'].reduce((b, slot) => D.empty(b, 'd1', slot, {{ ...how(6), id: id() }}), full), size = slot => D.tankOf(dry, 'd1', slot).gallons;
          LRFApp.saveWaterFeed(D.refill(dry, 'd1', {{ ...how(6), id, water: {{ a: {{ added: size('a'), byDays: 0 }}, b: {{ added: size('b') / 2, byDays: 0 }} }} }}), 'One half full'); }}""")
        due = page.locator('[data-hook=wf-tasks] [data-hook=dv-tank][data-dosatron^="d1"]')
        check('Today goes by the tank of a pair that runs out first', due.count() == 1 and 'Day 6 of about 8' in due.inner_text(), due.all_inner_texts())
        page.evaluate("LRFApp.undo()")
        page.evaluate(f"LRFApp.saveWaterFeed(['d2', 'd3', 'd4'].filter(id => LRFDosatrons.one({BOOK}, id)).reduce(LRFDosatrons.remove, {BOOK}), 'One left'); LRFWaterView.openDosatrons('feed', 'd1')")
        audit('With one Dosatron the tank fits a phone', 390)
        check('With one Dosatron on a phone, recipes and stock open from its tank', feed('tk-tank').is_visible() and feed('tk-all').count() == 0 and feed('tk-recipes').is_visible())
        check('Nothing raised an error', not errors, errors)
        browser.close()
except Exception as ex:   # a press that finds nothing stops the walk: what was read before it is still said
    failed.append('(the check stopped before its end)')
    details.append(['stopped', str(ex)[:700]])
    print(str(ex)[:700], file=sys.stderr)
finally:
    server.shutdown()
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed, 'details': details}, ensure_ascii=False))
sys.exit(1 if failed else 0)
