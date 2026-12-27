"""The Dosatrons' Set-up and Water -> Feed screens (#416, #860) in a real browser, on the made-up farm:
setting one up on the farm's map, splitting a house between two, the pH tank, the Option B Feed cards,
fill panel with ppm chart, what goes in the tanks, recipe record, #856 feedGuide Accept/Deny recording,
STYLE.md section 6 layout checks at 1440 px and 390 px, and returning to Tasks on a phone.
usage: python3 -I dosatron_check.py <app-dir> [shots-dir]
"""
import functools
import http.server
import json
import re
import sys
import threading
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import water, Watering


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

AUDIT_FEED_JS = r"""(width) => {
  const host = document.querySelector('#wfWrap');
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
    const controls = host.querySelectorAll('.wf-dashboard-head button, .fd button, .fd label.fd-weigh-item');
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
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])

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
        check('Feed, with none set up, offers the first', hook('dv-first').is_visible())
        hook('dv-first').click()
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

        # ── 2. Feed screen at 1440 px: cards, D14MZ2, ppm chart (Option B), tanks, recipe record, and watering standing stock ──
        page = opened(1440, 900, True)
        water(page, 'Feed')
        card_of = lambda did: page.locator(f'#wfWrap [data-hook=feed-card][data-dosatron="{did}"]')
        fills = lambda: page.evaluate(f"LRFWaterFeed.groups({BOOK}, 'refill').length")

        names = page.locator('#wfWrap [data-hook=feed-card] .fd-card-name').all_inner_texts()
        d14_count = page.locator('#wfWrap svg.fd-d14-svg').count()
        check('Feed gives every Dosatron a card with a D14MZ2 drawing, nearest fill first',
              names == ['House B', 'Front fields', 'Glass gardens']
              and d14_count >= 4
              and '2 days' in card_of('d1').inner_text()
              and 'to the next fill' in card_of('d1').inner_text()
              and '19 days' in card_of('d2').inner_text(),
              [names, d14_count, card_of('d1').inner_text()])

        if SHOT_DIR:
            page.locator('#wfWrap').screenshot(path=str(SHOT_DIR / 'feed-1440-main.png'))

        # Strength not set -> says so, no ppm chart, offers Equipment / Set-up
        card_of('d3').click()
        unset_text = page.locator('#wfWrap [data-hook=feed-detail]').inner_text()
        check('A Dosatron with no strength set says so, shows no ppm chart, and links to Equipment',
              'Strength not set' in unset_text
              and page.locator('#wfWrap [data-hook=wc-ppm-chart]').count() == 0
              and page.locator('#wfWrap [data-hook=feed-open-setup]').is_visible(),
              unset_text[:400])

        if SHOT_DIR:
            page.locator('#wfWrap').screenshot(path=str(SHOT_DIR / 'feed-1440-unset.png'))

        # Strength set -> Option B ppm chart, readings disclosure, pounds toggle, tanks table, recipe record
        card_of('d1').click()
        detail_text = page.locator('#wfWrap [data-hook=feed-detail]').inner_text()
        check('A pressed Dosatron opens its fill with ppm chart, What goes in the tanks, and Recipe record',
              page.locator('#wfWrap [data-hook=wc-ppm-chart]').count() == 1
              and '117 ppm' in page.locator('#wfWrap [data-hook=feed-ppm-card]').inner_text()
              and 'What goes in the tanks' in detail_text
              and 'Calcium nitrate' in detail_text
              and 'Masterblend 4-18-38' in detail_text
              and 'Recipe record' in detail_text
              and 'Set by you' in detail_text,
              detail_text[:600])

        # Press-for-why readings drawer reads recorded sap test on main
        page.locator('#wfWrap [data-hook=feed-el-why][data-element="K"]').click()
        why_text = page.locator('#wfWrap [data-hook=feed-why-panel]').inner_text()
        check('Pressing an element opens the readings behind it, including recorded lab tests',
              'Potassium' in why_text and '2,800 ppm' in why_text,
              why_text)

        # Pounds of each element this week, by crop
        page.locator('#wfWrap [data-hook=feed-pounds-toggle]').click()
        check('Pounds of each element this week, by crop toggles cleanly',
              page.locator('#wfWrap [data-hook=feed-pounds-panel]').is_visible())

        # Left in tank halves weights cleanly
        tanks_before = page.locator('#wfWrap [data-hook=feed-tanks]').inner_text()
        page.locator('#wfWrap [data-hook=feed-left][data-slot="a"]').get_by_text('½', exact=True).click()
        tanks_half = page.locator('#wfWrap [data-hook=feed-tanks]').inner_text()
        check('Picking half left in Tank 1 halves its water to add and calcium nitrate weight',
              '5 gal' in tanks_before and '5 lb' in tanks_before and '2.5 gal' in tanks_half and '2.5 lb' in tanks_half,
              [tanks_before, tanks_half])
        page.locator('#wfWrap [data-hook=feed-left][data-slot="a"]').get_by_text('None', exact=True).click()

        # Mark empty on a pair asks which tank, shows what crop misses, and Undo restores it
        page.locator('#wfWrap [data-hook=feed-empty]').click()
        asked_which = page.locator('#wfWrap [data-hook=feed-empty-which]').all_inner_texts()
        check('Mark empty on a pair asks which tank', asked_which == ['Calcium nitrate', '4-18-38', 'Both'], asked_which)
        page.locator('#wfWrap [data-hook=feed-empty-which]').first.click()
        after_empty = page.locator('#wfWrap [data-hook=feed-detail]').inner_text()
        check('With calcium nitrate empty the header says what the crop is missing',
              'no calcium, and only 21% of the nitrogen' in after_empty.lower(),
              after_empty[:350])
        page.locator('#wfWrap [data-hook=feed-undo]').click()
        check('Undo takes the empty mark back cleanly',
              page.evaluate(f"LRFDosatrons.level({BOOK}, LRFDosatrons.tankOf({BOOK}, 'd1')).state") == 'full')

        # Mixed and filled records both tanks with remainder and appends to Recipe record
        was = fills()
        page.locator('#wfWrap [data-hook=feed-left][data-slot="a"]').get_by_text('¼', exact=True).click()
        page.locator('#wfWrap [data-hook=feed-filled]').click()
        rec_after = page.locator('#wfWrap [data-hook=feed-record]').inner_text()
        rem_a = page.evaluate(f"LRFWaterFeed.lastMix({BOOK}, 'd1').chosen.remainder")
        check('Mixed and filled records both tanks with chosen remainder and appears in Recipe record',
              fills() == was + 2 and rem_a is not None and abs(rem_a - 1.25) < 0.01 and 'Same recipe' in rec_after,
              [fills(), was, rem_a, rec_after[:300]])
        page.locator('#wfWrap [data-hook=feed-undo]').click()
        check('Undo takes the fill back cleanly', fills() == was)

        # #856 feedGuide integration: all 5 elements in ppm chart, direction badge, +1.25 lb row, Accept & Deny recorded
        page.evaluate(STUB_FEED_GUIDE)
        guide_detail = page.locator('#wfWrap [data-hook=feed-detail]').inner_text()
        check('With #856 feedGuide present: card badge, 5-element ppm chart, one-reading basis, and full-tank suggestion pounds show',
              page.locator('#wfWrap [data-hook=wc-badge]').count() >= 1
              and 'Based on one reading' in guide_detail
              and '+ Potassium nitrate, if you accept' in guide_detail
              and '1.25 lb' in guide_detail
              and 'Waiting for you' in guide_detail
              and 'Backed by:' in guide_detail,
              guide_detail[:800])

        if SHOT_DIR:
            page.locator('#wfWrap').screenshot(path=str(SHOT_DIR / 'feed-1440-guide.png'))

        # STYLE.md section 6 layout audit at 1440 px (with full 5-element ppm chart + suggestion active!)
        audit_1440 = page.evaluate(AUDIT_FEED_JS, 1440)
        old_1440 = [pat for pat in OLD_WORDS if re.search(pat, audit_1440['text'])]
        check('At 1440 px: zero dashes, zero overlaps, zero clips, SVG text >= 10 px, aim bands >= 9 px, zero retired words, no sideways scroll',
              not audit_1440['dashes']
              and not audit_1440['overlaps']
              and not audit_1440['clips']
              and not audit_1440['smallSvgText']
              and not audit_1440['aimBandsTooThin']
              and not audit_1440['leakRedUsed']
              and not old_1440
              and audit_1440['scrollWidth'] <= 1441,
              {'audit': {k: v for k, v in audit_1440.items() if k != 'text'}, 'old': old_1440})

        # #968: Accept at the fill keeps the accepted amendment in tanks and ppm chart until refilled
        page.locator('#wfWrap [data-hook=feed-accept]').click()
        rec_accepted = page.locator('#wfWrap [data-hook=feed-record]').inner_text()
        tanks_accepted = page.locator('#wfWrap [data-hook=feed-tanks]').inner_text()
        ppm_accepted_text = page.locator('#wfWrap [data-hook=feed-ppm-card]').inner_text()
        ppm_accepted_aria = page.locator('#wfWrap [data-hook=wc-ppm-chart]').get_attribute('aria-label') or ''
        audit_1440_acc = page.evaluate(AUDIT_FEED_JS, 1440)
        old_1440_acc = [pat for pat in OLD_WORDS if re.search(pat, audit_1440_acc['text'])]
        check('Accept at the fill keeps the accepted amendment in the weigh table and ppm chart, with Undo',
              'Accepted' in rec_accepted
              and page.locator('#wfWrap [data-hook=feed-accept]').count() == 0
              and page.locator('#wfWrap [data-hook=feed-deny]').count() == 0
              and page.locator('#wfWrap [data-hook=feed-accepted-undo]').is_visible()
              and '+ Potassium nitrate, accepted for this fill' in tanks_accepted
              and 'if you accept' not in tanks_accepted
              and '1.25 lb' in tanks_accepted
              and 'K 210 to 224 ppm' in ppm_accepted_aria
              and 'N 149 to 154 ppm' in ppm_accepted_aria
              and 'No change at this fill' not in ppm_accepted_text
              and not audit_1440_acc['dashes']
              and not audit_1440_acc['overlaps']
              and not audit_1440_acc['clips']
              and not old_1440_acc
              and audit_1440_acc['scrollWidth'] <= 1441,
              [rec_accepted[:200], tanks_accepted[:300], ppm_accepted_aria, old_1440_acc])

        # Accepted -> Undo button restores the pending prompt
        page.locator('#wfWrap [data-hook=feed-accepted-undo]').click()
        check('Accepted · Undo restores the pending Accept/Keep controls and tentative row',
              page.locator('#wfWrap [data-hook=feed-accept]').is_visible()
              and '+ Potassium nitrate, if you accept' in page.locator('#wfWrap [data-hook=feed-tanks]').inner_text())

        # Accepted -> Mixed and filled clears the accepted amendment; Undo of refill brings it back without accept-Undo
        page.locator('#wfWrap [data-hook=feed-accept]').click()
        page.locator('#wfWrap [data-hook=feed-filled]').click()
        tanks_post_fill = page.locator('#wfWrap [data-hook=feed-tanks]').inner_text()
        ppm_post_fill_aria = page.locator('#wfWrap [data-hook=wc-ppm-chart]').get_attribute('aria-label') or ''
        ppm_post_fill_text = page.locator('#wfWrap [data-hook=feed-ppm-card]').inner_text()
        check('Recording Mixed and filled clears the accepted amendment from tanks and ppm chart',
              'Potassium nitrate' not in tanks_post_fill
              and page.locator('#wfWrap [data-hook=feed-accepted]').count() == 0
              and 'K 210 ppm' in ppm_post_fill_aria
              and 'No change at this fill' in ppm_post_fill_text,
              [tanks_post_fill[:300], ppm_post_fill_aria])

        page.locator('#wfWrap [data-hook=feed-undo]').click()
        tanks_after_undo_fill = page.locator('#wfWrap [data-hook=feed-tanks]').inner_text()
        ppm_after_undo_fill = page.locator('#wfWrap [data-hook=wc-ppm-chart]').get_attribute('aria-label') or ''
        check('Undoing Mixed and filled restores the accepted amendment without a stale accept-Undo button',
              '+ Potassium nitrate, accepted for this fill' in tanks_after_undo_fill
              and 'K 210 to 224 ppm' in ppm_after_undo_fill
              and page.locator('#wfWrap [data-hook=feed-accepted]').is_visible()
              and page.locator('#wfWrap [data-hook=feed-accepted-undo]').count() == 0,
              [tanks_after_undo_fill[:300], ppm_after_undo_fill])
        page.evaluate("LRFApp.undo()")

        # Keep the recipe (declined) drops the suggested amendment and reverts the ppm chart
        page.locator('#wfWrap [data-hook=feed-deny]').click()
        rec_denied = page.locator('#wfWrap [data-hook=feed-record]').inner_text()
        tanks_denied = page.locator('#wfWrap [data-hook=feed-tanks]').inner_text()
        ppm_denied_aria = page.locator('#wfWrap [data-hook=wc-ppm-chart]').get_attribute('aria-label') or ''
        check('Keep the recipe records Denied, drops the amendment, and reverts the ppm chart',
              'Denied' in rec_denied
              and 'New evidence:' in rec_denied
              and 'Potassium nitrate' not in tanks_denied
              and 'K 210 ppm' in ppm_denied_aria,
              [rec_denied[:300], tanks_denied[:200], ppm_denied_aria])
        page.evaluate("LRFApp.undo()")
        page.evaluate(CLEAR_FEED_GUIDE)

        # #970: Next fill banner writes plain English when one tank of a pair is unmarked
        page.evaluate(f"""() => {{
          const b = {BOOK};
          const voids = {{ ...(b.voids || {{}}) }};
          for (const [id, r] of Object.entries(b.reports || {{}})) {{
            if (r && r.tankId === 'd1') voids[id] = true;
          }}
          LRFApp.saveWaterFeed({{ ...b, voids }}, 'Unmark tank a');
        }}""")
        banner_unmarked = page.locator('#wfWrap [data-hook=feed-banner]').inner_text()
        check('Next fill banner avoids "at unmarked" when one tank of a pair has no level yet',
              'calcium nitrate not tracked yet' in banner_unmarked
              and 'at unmarked' not in banner_unmarked
              and '4-18-38 at' in banner_unmarked,
              banner_unmarked)
        page.evaluate("LRFApp.undo()")

        # Finding 1 regression: stale Left-in-tank selection is never saved after a scale change
        card_of('d2').click()
        page.locator('#wfWrap [data-hook=feed-left][data-slot="a"]').get_by_text('½', exact=True).click()
        page.evaluate(f"LRFApp.saveWaterFeed(LRFDosatrons.save({BOOK}, 'd2', {{ ...LRFDosatrons.one({BOOK}, 'd2'), ratio: 100 }}), 'Scale d2')")
        d2_old_tanks = page.locator('#wfWrap [data-hook=feed-tanks]').inner_text()
        was_d2 = fills()
        page.locator('#wfWrap [data-hook=feed-filled]').click()
        d2_ask_loc = page.locator('#wfWrap [data-hook=feed-old-ask]')
        d2_asked = d2_ask_loc.inner_text() if d2_ask_loc.count() else ''
        d2_fill_disabled = page.locator('#wfWrap [data-hook=feed-filled]').is_disabled()
        if page.locator('#wfWrap [data-hook=feed-old-confirm]').count():
            page.locator('#wfWrap [data-hook=feed-old-confirm]').click()
        d2_saved = page.evaluate(f"LRFWaterFeed.lastMix({BOOK}, 'd2').chosen")
        check('After a scale change, confirming an old-mix refill saves remainder 0 matching full-tank weights, never a stale Left-in-tank choice',
              '20 gal' in d2_old_tanks
              and 'It holds the old mix' in d2_asked
              and d2_fill_disabled
              and fills() == was_d2 + 1
              and d2_saved.get('remainder') == 0
              and d2_saved.get('ratio') == 100,
              [d2_old_tanks, d2_asked, d2_fill_disabled, fills(), was_d2, d2_saved])
        if fills() > was_d2:
            page.evaluate("LRFApp.undo()")
        page.evaluate("LRFApp.undo()")

        # Scale change & old-mix guard on a pair
        card_of('d1').click()
        page.evaluate(f"LRFApp.saveWaterFeed(LRFDosatrons.save({BOOK}, 'd1', {{ ...LRFDosatrons.one({BOOK}, 'd1'), ratio: 100 }}), 'Scale')")
        old_text = page.locator('#wfWrap [data-hook=feed-tanks]').inner_text()
        check('After a scale is changed Feed says to turn both scales at the refill and use up old stock first',
              'Turn both scales to 1:100 as you refill' in old_text
              and 'mixed for 1:200' in old_text
              and 'Use it up or tip it out first' in old_text
              and page.locator('#wfWrap [data-hook=feed-left]').get_by_text('½', exact=True).count() == 0,
              old_text)

        # Standing stock in Record watering (waterview.js + dosatrons.js)
        page.evaluate(f"LRFApp.saveWaterFeed(LRFDosatrons.save({BOOK}, 'd2', {{ ...LRFDosatrons.one({BOOK}, 'd2'), ppm: 100 }}), 'Stronger')")
        water(page, 'Fertility')
        card = Watering(page, FIELD)
        ppm = lambda: page.locator('#waterWeek .np-w-ppm b').first.inner_text()
        check('A watering is written down at the 50 ppm that stands in the tank, not the 100 the set-up now mixes',
              ppm() == '50' and all(t in card.text() for t in ('Front fields', '1 to 200')), card.text())
        card.close()
        water(page, 'Feed')
        card_of('d1').click()
        page.locator('#wfWrap [data-hook=feed-empty]').click()
        page.locator('#wfWrap [data-hook=feed-empty-which]').first.click()
        was = fills()
        page.locator('#wfWrap [data-hook=feed-filled]').click()
        old_ask_loc = page.locator('#wfWrap [data-hook=feed-old-ask]')
        old_ask_text = old_ask_loc.inner_text() if old_ask_loc.count() else ''
        old_confirm_texts = page.locator('#wfWrap [data-hook=feed-old-confirm]').all_inner_texts()
        old_fill_disabled = page.locator('#wfWrap [data-hook=feed-filled]').is_disabled()
        check('Refilled both, with the old mix still in the second tank, asks before it is taken as new',
              fills() == was
              and 'It holds the old mix' in old_ask_text
              and old_confirm_texts == ['None']
              and old_fill_disabled,
              [fills(), was, old_ask_text, old_confirm_texts, old_fill_disabled])
        if page.locator('#wfWrap [data-hook=feed-old-cancel]').count():
            page.locator('#wfWrap [data-hook=feed-old-cancel]').click()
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
        page.locator('[data-hook=dv-first]').tap()
        page.locator('[data-hook=dv-name]').tap()
        page.locator('[data-hook=dv-name]').fill('By touch')
        page.locator(f'[data-hook=dv-garden][data-garden={OTHER}]').tap()
        page.wait_for_timeout(700)
        touched = page.evaluate(BOOK)
        check('By touch too, a name typed and a garden pressed at once are both kept',
              [d['name'] for d in touched['dosatrons'].values()] == ['By touch'] and f'garden:{OTHER}' in (touched.get('fedBy') or {}),
              touched)
        page.close()

        # ── 5. On a phone (390 × 844) ──
        page = opened(390, 844, True)
        page.locator('[data-hook=wf-phone-tanks]').click()
        page.wait_for_timeout(200)
        page.evaluate(STUB_FEED_GUIDE)
        page.wait_for_timeout(150)

        if SHOT_DIR:
            page.locator('#wfWrap').screenshot(path=str(SHOT_DIR / 'feed-390-fill.png'))

        audit_390 = page.evaluate(AUDIT_FEED_JS, 390)
        old_390 = [pat for pat in OLD_WORDS if re.search(pat, audit_390['text'])]
        check('At 390 px: zero dashes, zero overlaps, zero clips, SVG text >= 10.5 px, 44 px targets, zero sideways scroll, no set-up tab',
              not audit_390['dashes']
              and not audit_390['overlaps']
              and not audit_390['clips']
              and not audit_390['smallSvgText']
              and not audit_390['smallTargets']
              and not audit_390['aimBandsTooThin']
              and not audit_390['leakRedUsed']
              and not old_390
              and audit_390['scrollWidth'] <= 391
              and page.locator('[data-hook=dv-page-setup]').count() == 0,
              {'audit': {k: v for k, v in audit_390.items() if k != 'text'}, 'old': old_390})

        # #970 (phone Weigh caption) + #968 (phone Accept persists until Mixed and filled)
        phone_weigh_before = page.locator('#wfWrap [data-hook=feed-tanks]').inner_text()
        check('Phone Weigh renders "Tank 2, full tank" without doubled "to full"',
              'Tank 2, full tank' in phone_weigh_before and 'full tank to full' not in phone_weigh_before,
              phone_weigh_before)

        page.locator('#wfWrap [data-hook=feed-accept]').click()
        phone_weigh_acc = page.locator('#wfWrap [data-hook=feed-tanks]').inner_text()
        phone_ppm_acc = page.locator('#wfWrap [data-hook=wc-ppm-chart]').get_attribute('aria-label') or ''
        audit_390_acc = page.evaluate(AUDIT_FEED_JS, 390)
        old_390_acc = [pat for pat in OLD_WORDS if re.search(pat, audit_390_acc['text'])]
        check('On a 390 px phone, Accept at the fill keeps the accepted row on Weigh and post-fill ppm in the chart, with 44 px targets',
              '+ Potassium nitrate, accepted for this fill' in phone_weigh_acc
              and 'if you accept' not in phone_weigh_acc
              and 'Tank 2, full tank' in phone_weigh_acc
              and 'full tank to full' not in phone_weigh_acc
              and 'the new recipe' in phone_weigh_acc
              and 'K 210 to 224 ppm' in phone_ppm_acc
              and page.locator('#wfWrap [data-hook=feed-accepted-undo]').is_visible()
              and not audit_390_acc['smallTargets']
              and not audit_390_acc['dashes']
              and not audit_390_acc['overlaps']
              and not audit_390_acc['clips']
              and not old_390_acc
              and audit_390_acc['scrollWidth'] <= 391,
              [phone_weigh_acc[:300], phone_ppm_acc, audit_390_acc['smallTargets'], old_390_acc])

        page.locator('#wfWrap [data-hook=feed-filled]').click()
        phone_weigh_post = page.locator('#wfWrap [data-hook=feed-tanks]').inner_text()
        phone_ppm_post = page.locator('#wfWrap [data-hook=wc-ppm-chart]').get_attribute('aria-label') or ''
        check('On a 390 px phone, Mixed and filled clears the accepted amendment from Weigh and the ppm chart',
              'Potassium nitrate' not in phone_weigh_post
              and 'K 210 ppm' in phone_ppm_post,
              [phone_weigh_post[:250], phone_ppm_post])
        page.locator('#wfWrap [data-hook=feed-undo]').click()
        page.evaluate("LRFApp.undo()")

        page.locator('#wfWrap [data-hook=feed-phone-tab][data-tab="readings"]').click()
        check('Phone Readings tab opens cleanly with zero sideways scroll',
              page.locator('#wfWrap [data-hook=feed-readings]').is_visible()
              and page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
        if SHOT_DIR:
            page.locator('#wfWrap').screenshot(path=str(SHOT_DIR / 'feed-390-readings.png'))

        # #970 (phone Readings shows mixed tank nitrogen when no waterings are logged this week)
        page.locator('#wfWrap [data-hook=feed-card][data-dosatron="d2"]').click()
        d2_readings = page.locator('#wfWrap [data-hook=feed-readings]').inner_text()
        check('Phone Readings shows nitrogen mixed into tanks this week when no waterings are recorded',
              'Mixed into tanks this week:' in d2_readings
              and 'tank mix' in d2_readings
              and 'No waterings or tank mixes recorded this week.' not in d2_readings
              and page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'),
              d2_readings[:400])

        # #969 (part 2): strength-unset Dosatron hides dead The fill / Readings / Record tabs on phone
        page.locator('#wfWrap [data-hook=feed-card][data-dosatron="d3"]').click()
        check('On a 390 px phone, a Dosatron with no strength set hides the section tabs instead of leaving dead tabs',
              page.locator('#wfWrap [data-hook=feed-phone-tab]').count() == 0
              and page.locator('#wfWrap [data-hook=feed-unset]').is_visible()
              and page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))

        page.locator('#wfWrap [data-hook=feed-card][data-dosatron="d1"]').click()
        page.locator('#wfWrap [data-hook=feed-phone-tab][data-tab="record"]').click()
        check('Phone Record tab opens cleanly with recipe record entries',
              'Waiting for you' in page.locator('#wfWrap [data-hook=feed-record]').inner_text()
              and page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
        if SHOT_DIR:
            page.locator('#wfWrap').screenshot(path=str(SHOT_DIR / 'feed-390-record.png'))

        page.evaluate(CLEAR_FEED_GUIDE)
        # #969 (part 1): phone Feed keeps the Water tab switcher alongside Water + date and a >= 44 px Back to Tasks button
        water_tabs = page.locator('#wfWrap [role="group"][aria-label="Water page"] button')
        feed_tabs_before = water_tabs.all_inner_texts()
        back_before = page.locator('[data-hook=wf-return-tasks]').bounding_box()
        date_visible = page.locator('#wfWrap .fd-phone-date').is_visible()
        if water_tabs.count() >= 3:
            water_tabs.filter(has_text='Clocks').click()
            clocks_pressed = water_tabs.filter(has_text='Clocks').get_attribute('aria-pressed')
            water_tabs.filter(has_text='Feed').click()
        else:
            clocks_pressed = None
        feed_tabs_after = water_tabs.all_inner_texts()
        feed_pressed = water_tabs.filter(has_text='Feed').get_attribute('aria-pressed') if water_tabs.count() else None
        back_after = page.locator('[data-hook=wf-return-tasks]').bounding_box()
        check('On a 390 px phone, Feed keeps the Water tab switcher alongside Water + date across Clocks -> Feed and Back to Tasks is >= 44 px tall',
              date_visible
              and feed_tabs_before == ['This week', 'Feed', 'Clocks']
              and clocks_pressed == 'true'
              and feed_tabs_after == ['This week', 'Feed', 'Clocks']
              and feed_pressed == 'true'
              and bool(back_before) and back_before['height'] >= 43.5
              and bool(back_after) and back_after['height'] >= 43.5
              and page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'),
              {'date': date_visible, 'before': feed_tabs_before, 'clocks': clocks_pressed, 'after': feed_tabs_after,
               'feed': feed_pressed, 'back_before': back_before, 'back_after': back_after})
        page.locator('[data-hook=wf-return-tasks]').click()
        check('Back to Tasks leads back, with the tank that is nearly due',
              page.evaluate("LRFApp.state.view") == 'sow' and page.locator('[data-hook=wf-tasks] [data-hook=dv-tank]').count() == 1)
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
