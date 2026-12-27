"""Verify the soil meter screens (meter card, March To do, scale sheet) at 1440 and 390 px."""
import functools
import http.server
import json
import re
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import water

APP_DIR = Path(sys.argv[1]).resolve()
REPO_DIR = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else Path(__file__).resolve().parent.parent
SHOT_DIR = Path(sys.argv[3]).resolve() if len(sys.argv) > 3 else None

OLD_WORDS = [
    r'\bfullness\b',
    r'dry line',
    r'how full the ground',
    r'\bHold\b',
    r'Hold back',
    r'7-day',
    r'last 7 days',
    r'Water soon',
    r'\bgot\b',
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
    r'\b\d+ × \d+\b(?! runs| ft)',
    r'Keep it here',
    r'scale ›',
    r'Set its strength',
    r'days left',
    r'\bMar \d+\b',
    r'\bJun \d+\b',
    r'\b\d{1,2}:00\s*(?:am|pm)\b',
]

# the page's clock in the app: July 2 of the plan's year, when beds hold crops and a meter's marks are wanted
JULY = "(() => { const R = Date, off = new R(2027, 6, 2, 14).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
AUDIT_JS = r"""(width) => {
  const out = {
    overlaps: [],
    clips: [],
    dashes: [],
    smallSvgText: [],
    smallTargets: [],
    leakRedUsed: [],
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    text: '',
    hooks: {}
  };

  const hookNames = [
    'meter-card', 'meter-tile-moisture', 'meter-tile-ec', 'meter-tile-temp',
    'meter-scale-open', 'meter-range', 'meter-history-svg',
    'meter-scale-sheet', 'meter-tank', 'meter-mark-again',
    'meter-todo', 'meter-todo-chip', 'meter-todo-full', 'meter-todo-refill',
    'meter-todo-remaining', 'meter-todo-item', 'meter-todo-card-open'
  ];
  for (const name of hookNames) {
    out.hooks[name] = document.querySelectorAll('[data-hook="' + name + '"]').length;
  }

  const svgs = [...document.querySelectorAll('svg')];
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
        out.clips.push(item.text.slice(0, 40) + ' @ ' + (sv.getAttribute('aria-label') || '').slice(0, 36));
      }
      const minFs = width <= 420 ? 10.45 : 9.95;
      if (item.fs > 0 && item.fs < minFs) {
        out.smallSvgText.push(item.text.slice(0, 30) + ' ' + item.fs.toFixed(1) + 'px');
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
  }

  for (const el of document.querySelectorAll('body *')) {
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
    const sel = '[data-hook="wc-key"], [data-hook="meter-scale-open"], [data-hook="meter-range"], [data-hook="meter-todo-item"], [data-hook="meter-todo-card-open"], [data-hook="meter-close"], [data-hook="meter-scale-close"]';
    for (const el of document.querySelectorAll(sel)) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.height < 43.5) {
        out.smallTargets.push((el.textContent || '').trim().slice(0, 30) + ' ' + rect.height.toFixed(1) + 'px');
      }
    }
  }

  const svgTexts = [...document.querySelectorAll('svg text')].map(t => t.textContent.trim()).join(' ');
  out.text = (document.body.innerText || '') + ' ' + svgTexts;
  return out;
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


repo_server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(REPO_DIR)))
app_server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(APP_DIR)))
threading.Thread(target=repo_server.serve_forever, daemon=True).start()
threading.Thread(target=app_server.serve_forever, daemon=True).start()

passed, failed, details = [], [], []


def check(label, ok, detail=None):
    (passed if ok else failed).append(label)
    if not ok and detail is not None:
        details.append({'check': label, 'detail': detail})


try:
    if SHOT_DIR:
        SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])

        # ── Part A: Check page at 1440 and 390 px (House A #801 example + unmarked + To do + Scale sheet) ──
        for width in (1440, 390):
            height = 900 if width >= 1000 else 844
            page = browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=1)
            page_errors, req_fails = [], []
            page.on('pageerror', lambda e: page_errors.append(str(e)[:200]))
            page.on('console', lambda m: page_errors.append(m.text[:200]) if m.type == 'error' else None)
            page.on('requestfailed', lambda r: req_fails.append(r.url[:120]))

            page.goto(f'http://127.0.0.1:{repo_server.server_port}/tests/meter_card_check.html', wait_until='networkidle')
            page.evaluate('() => document.fonts ? document.fonts.ready : Promise.resolve()')
            page.wait_for_timeout(150)

            res = page.evaluate(AUDIT_JS, width)
            if SHOT_DIR:
                page.screenshot(path=str(SHOT_DIR / f'meter-demo-{width}.png'), full_page=True)

            tag = f'demo @{width}px'
            check(f'{tag}: zero script/console errors and failed requests', not page_errors and not req_fails, {'errors': page_errors, 'reqFails': req_fails})
            check(f'{tag}: zero dashed or dotted strokes or borders', len(res['dashes']) == 0, res['dashes'][:8])
            check(f'{tag}: zero overlapping SVG labels', len(res['overlaps']) == 0, res['overlaps'][:8])
            check(f'{tag}: zero clipped SVG labels', len(res['clips']) == 0, res['clips'][:8])
            min_label = '10.5 px' if width <= 420 else '10 px'
            check(f'{tag}: all SVG chart text >= {min_label}', len(res['smallSvgText']) == 0, res['smallSvgText'][:8])
            check(f'{tag}: no sideways scroll', res['scrollWidth'] <= width + 1, {'scrollWidth': res['scrollWidth'], 'width': width})
            if width <= 420:
                check(f'{tag}: phone interactive targets >= 44 px', len(res['smallTargets']) == 0, res['smallTargets'][:8])

            old_found = [pat for pat in OLD_WORDS if re.search(pat, res['text'])]
            check(f'{tag}: zero retired STYLE.md words', len(old_found) == 0, old_found)
            check(f'{tag}: leak red #d92d20 never used on meter screens', len(res['leakRedUsed']) == 0, res['leakRedUsed'][:8])
            check(f'{tag}: all meter hooks present', all(v > 0 for v in res['hooks'].values()), res['hooks'])

            required = [
                '62%', 'of usable water', 'Getting dry',
                'Sensor reads 18% (refill 17%, full 27%)',
                'Meter scale', 'Soil EC', '1.56', 'mS/cm',
                'at dawn 1.54', 'steady this week', 'Soil temperature', '65°',
                'Mark full and refill point', 'Soak the bed', 'Next morning: Mark full',
                'First hot day: Mark refill point', 'Mark full', 'Mark refill point',
                'Full 27%', 'Refill 17%', 'Ideal between them', 'Mark them again',
                'from the soil table', 'estimated'
            ]
            if width >= 1000:
                required.append('in the soil, not the drip or the drain')
            missing = [w for w in required if w not in res['text']]
            check(f'{tag}: House A example, unmarked estimated state, To do steps and scale sheet words present', len(missing) == 0, missing)

            # Test range switching (24 h, Season, 7 days) on the marked card
            card = page.locator('#secCardMarked [data-hook="meter-card"]')
            card.locator('[data-hook="meter-range"][data-range="24h"]').click()
            page.wait_for_timeout(80)
            r24 = page.evaluate(AUDIT_JS, width)
            card.locator('[data-hook="meter-range"][data-range="season"]').click()
            page.wait_for_timeout(80)
            rSeason = page.evaluate(AUDIT_JS, width)
            card.locator('[data-hook="meter-range"][data-range="7d"]').click()
            check(f'{tag}: switching 24 h and Season ranges keeps zero overlaps and zero clips',
                  len(r24['overlaps']) == 0 and len(r24['clips']) == 0 and len(rSeason['overlaps']) == 0 and len(rSeason['clips']) == 0,
                  {'24h': r24['overlaps'] + r24['clips'], 'season': rSeason['overlaps'] + rSeason['clips']})

            # Test opening Scale sheet modal from card's Meter scale button + Esc dismiss
            card.locator('[data-hook="meter-scale-open"]').click()
            page.wait_for_timeout(120)
            dlg_open = page.locator('dialog[open] [data-hook="meter-scale-sheet"]').is_visible()
            if SHOT_DIR and width == 390:
                page.screenshot(path=str(SHOT_DIR / 'meter-scale-dialog-390.png'))
            page.locator('dialog[open] [data-hook="meter-mark-again"]').click()
            page.wait_for_timeout(80)
            redo_keys = (
                page.locator('dialog[open] [data-hook="meter-mark-full"]').is_visible()
                and page.locator('dialog[open] [data-hook="meter-mark-refill"]').is_visible()
            )
            page.keyboard.press('Escape')
            page.wait_for_timeout(80)
            dlg_closed = page.locator('dialog[open]').count() == 0
            check(f'{tag}: Meter scale button opens native dialog, Mark them again reveals both keys, and Esc closes',
                  dlg_open and redo_keys and dlg_closed,
                  {'open': dlg_open, 'redo': redo_keys, 'closed': dlg_closed})

            # Test March To do: House A meters first, marking both removes each meter, and To do closes when all marked
            todo = page.locator('#secTodo [data-hook="meter-todo"]')
            first_item = todo.locator('[data-hook="meter-todo-item"]').first.inner_text()
            rem0 = todo.locator('[data-hook="meter-todo-remaining"]').inner_text()
            for _ in range(3):
                todo.locator('[data-hook="meter-todo-full"]').click()
                page.wait_for_timeout(50)
                full_marked_seen = 'Full · marked' in todo.inner_text()
                if not full_marked_seen:
                    break
                todo.locator('[data-hook="meter-todo-refill"]').click()
                page.wait_for_timeout(50)
            closed_all = not todo.is_visible()
            check(f'{tag}: March To do lists House A first, marks full then refill point, and closes when all are marked',
                  'House A' in first_item and '3 meters left' in rem0 and closed_all,
                  {'first': first_item, 'rem0': rem0, 'closed': closed_all})

            page.close()

        # ── Part B: Live planner app on the made-up farm at 1440 and 390 px ──
        for width in (1440, 390):
            height = 900 if width >= 1000 else 844
            app_page = browser.new_page(viewport={'width': width, 'height': height}, timezone_id='America/New_York')
            app_page.add_init_script(JULY)
            app_errs = []
            app_page.on('pageerror', lambda e: app_errs.append(str(e)[:200]))
            app_page.goto(f'http://127.0.0.1:{app_server.server_port}/index.html', wait_until='domcontentloaded')
            app_page.wait_for_function('window.LRFApp?.state.ready && Boolean(window.LRFMeterView)')

            # Seed an outdoor probe, a moved non-House-A greenhouse probe (April on bed 1 -> May on bed 2), and multi-day + soilDays summaries
            seeded = app_page.evaluate("""() => {
              const plan = LRFApp.state.plan;
              const gardens = plan.gardens.filter(g => g.active !== false);
              const isHouseAName = g => /\\bhouse\\s*a\\b/i.test(String(g.name || ''));
              const houseA = gardens.find(isHouseAName) || null;
              const covered = gardens.find(g => (g.type === 'greenhouse' || g.type === 'tunnel') && !isHouseAName(g))
                || gardens.find(g => g.type === 'greenhouse' || g.type === 'tunnel')
                || gardens[0];
              const outdoor = gardens.find(g => g.id !== covered.id && !isHouseAName(g) && g.type !== 'greenhouse' && g.type !== 'tunnel')
                || gardens[1] || gardens[0];
              const cBeds = plan.beds.filter(b => b.gardenId === covered.id && b.active !== false);
              const cBedOld = cBeds[0];
              const cBedNew = cBeds[1] || cBeds[0];
              const oBed = plan.beds.find(b => b.gardenId === outdoor.id && b.active !== false);
              const haBed = houseA ? plan.beds.find(b => b.gardenId === houseA.id && b.active !== false) : null;
              let b = LRFApp.state.plan.lrfNext?.waterFeed || {};
              const now = Date.now();
              const iso = h => new Date(now - h * 3600000).toISOString();
              const dayIso = daysAgo => new Date(now - daysAgo * 86400000).toISOString().slice(0, 10);
              const daySec = daysAgo => Math.floor((now - daysAgo * 86400000) / 1000);

              const pOld = LRFEquipment.placeProbe(b, {
                gateway: 'House GW', channel: 'soil_moisture_ec_ch1',
                gardenId: covered.id, bedId: cBedOld.id, spot: 'door', depthIn: 6, startAt: iso(24 * 35)
              }, { plan, book: b, uid: () => 'pl-house-old' });
              b = pOld.book;
              const p1 = LRFEquipment.moveProbe(b, 'pl-house-old', {
                gardenId: covered.id, bedId: cBedNew.id, spot: 'middle', depthIn: 6, startAt: iso(24 * 10)
              }, { plan, book: b, uid: () => 'pl-house-1' });
              b = p1.book;
              const p2 = LRFEquipment.placeProbe(b, {
                gateway: 'Field GW', channel: 'soil_moisture_ec_ch2',
                gardenId: outdoor.id, bedId: oBed.id, depthIn: 6, startAt: iso(24 * 10)
              }, { plan, book: b, uid: () => 'pl-field-1' });
              b = p2.book;

              const soil = { ...(b.soil || {}) };
              for (let d = 5; d >= 0; d--) {
                const h = d * 24 + 2;
                soil['m-' + d] = { id: 'm-' + d, gardenId: covered.id, gateway: 'House GW', channel: 'soil_moisture_ec_ch1', kind: 'soilmoisture', value: 24 - d * 0.5, unit: '%', at: iso(h) };
                soil['e-' + d] = { id: 'e-' + d, gardenId: covered.id, gateway: 'House GW', channel: 'soil_moisture_ec_ch1', kind: 'ec', value: 1.52 + (d % 2) * 0.04, unit: 'mS/cm', at: iso(h) };
                soil['t-' + d] = { id: 't-' + d, gardenId: covered.id, gateway: 'House GW', channel: 'soil_moisture_ec_ch1', kind: 'temperature', value: 64 + (d % 3), unit: '°F', at: iso(h) };
              }
              const soilDays = { ...(b.soilDays || {}) };
              soilDays['sd-old-bed'] = {
                id: 'sd-old-bed', gardenId: covered.id, gateway: 'House GW', gatewayId: 'house-gw',
                channel: 'soil_moisture_ec_ch1', date: dayIso(25), timeZone: 'America/New_York',
                summary: { soilmoisture: [40, 42, 41, daySec(25), 12], ec: [2.9, 3.0, 2.95, daySec(25), 12], temperature: [55, 57, 56, daySec(25), 12] }
              };
              soilDays['sd-new-bed'] = {
                id: 'sd-new-bed', gardenId: covered.id, gateway: 'House GW', gatewayId: 'house-gw',
                channel: 'soil_moisture_ec_ch1', date: dayIso(8), timeZone: 'America/New_York',
                summary: { soilmoisture: [22, 25, 23, daySec(8), 12], ec: [1.48, 1.54, 1.51, daySec(8), 12], temperature: [63, 66, 64, daySec(8), 12] }
              };
              LRFApp.saveWaterFeed({ ...b, soil, soilDays }, 'Seed soil meters for check');
              return {
                coveredId: covered.id, coveredName: covered.name, outdoorName: outdoor.name,
                houseAId: houseA ? houseA.id : null, houseABedId: haBed ? haBed.id : null, oldDate: dayIso(25)
              };
            }""")

            # Open Water -> Irrigation, pick the covered garden, open Meter card for the moved probe (pl-house-1)
            water(app_page, 'Irrigation')
            app_page.wait_for_timeout(200)
            app_page.get_by_label('Garden', exact=True).select_option(seeded['coveredId'])
            app_page.wait_for_timeout(200)

            open_btn = app_page.locator('[data-hook="wf-meter-open"]').first
            open_btn.click()
            app_page.wait_for_timeout(200)
            live_card = app_page.locator('dialog[open] [data-hook="meter-card"]')
            card_text = live_card.inner_text()
            if SHOT_DIR:
                app_page.screenshot(path=str(SHOT_DIR / f'meter-app-card-{width}.png'))
            app_audit = app_page.evaluate(AUDIT_JS, width)
            check(f'app @{width}px: live Meter card opens from Probe placements with estimated bands, Soil EC, Soil temp, and clean layout',
                  live_card.is_visible()
                  and 'Estimated' in card_text
                  and 'Soil EC' in card_text
                  and 'Soil temperature' in card_text
                  and 'Meter scale' in card_text
                  and len(app_audit['overlaps']) == 0
                  and len(app_audit['clips']) == 0
                  and len(app_audit['dashes']) == 0
                  and len(app_audit['smallSvgText']) == 0
                  and app_audit['scrollWidth'] <= width + 1,
                  {'text': card_text[:200], 'overlaps': app_audit['overlaps'], 'clips': app_audit['clips'], 'small': app_audit['smallSvgText']})

            # Switch to Season on the moved probe and confirm the old bed's soilDays summary (EC 2.95 / 41%) is excluded
            live_card.locator('[data-hook="meter-range"][data-range="season"]').click()
            app_page.wait_for_timeout(100)
            season_svg_text = live_card.locator('[data-hook="meter-history-svg"]').text_content() or ''
            check(f'app @{width}px: Season history excludes soilDays summaries from an earlier bed placement on the same channel',
                  '40%' not in season_svg_text and '3.0' not in season_svg_text and '2.5' not in season_svg_text,
                  {'seasonSvgText': season_svg_text[:240]})

            # The scale sheet of a meter not marked yet: estimated, with both marks to make
            live_card.locator('[data-hook="meter-scale-open"]').click()
            app_page.wait_for_timeout(150)
            scale_dlg = app_page.locator('dialog[open] [data-hook="meter-scale-sheet"]')
            scale_text = scale_dlg.inner_text()
            check(f'app @{width}px: the scale sheet of an unmarked meter says estimated and offers both marks',
                  scale_dlg.is_visible() and 'estimated' in scale_text.lower()
                  and app_page.locator('dialog[open] [data-hook="meter-mark-full"]').count() == 1
                  and app_page.locator('dialog[open] [data-hook="meter-mark-refill"]').count() == 1,
                  {'scaleText': scale_text[:240]})

            # A meter read before it has a place on a bed has nowhere to keep a mark
            app_page.evaluate("""gardenId => {
              LRFMeterView.close();
              const b = LRFApp.state.plan.lrfNext.waterFeed;
              const row = { id: 'm-loose', gardenId, gateway: 'Barn GW', channel: 'soil_moisture_ec_ch9', kind: 'soilmoisture', value: 22, unit: '%', at: new Date(Date.now() - 600000).toISOString() };
              LRFApp.saveWaterFeed({ ...b, soil: { ...b.soil, [row.id]: row } }, 'A reading of a meter not placed yet');
              LRFMeterView.openForSource(gardenId, row);
            }""", seeded['coveredId'])
            app_page.wait_for_timeout(100)
            app_page.locator('dialog[open] [data-hook="meter-scale-open"]').click()
            app_page.wait_for_timeout(100)
            loose_text = app_page.locator('dialog[open] [data-hook="meter-scale-sheet"]').inner_text()
            check(f'app @{width}px: a meter not placed on a bed offers no marks and says to place it first',
                  app_page.locator('dialog[open] [data-hook^="meter-mark-"]:visible').count() == 0 and 'on a bed first' in loose_text,
                  {'looseText': loose_text[:240]})
            app_page.evaluate("""() => {
              LRFMeterView.close();
              const b = LRFApp.state.plan.lrfNext.waterFeed, { 'm-loose': loose, ...soil } = b.soil;
              LRFApp.saveWaterFeed({ ...b, soil }, 'Take the reading out');
            }""")

            app_page.evaluate("LRFApp.setView('sow')")
            app_page.wait_for_timeout(200)
            tasks_todo = app_page.locator('[data-hook="wf-tasks"] [data-hook="meter-todo"]')
            rem_no_ha = tasks_todo.locator('[data-hook="meter-todo-remaining"]').inner_text()
            idle = app_page.evaluate("""() => {
              const { plan, engine } = LRFApp.state, before = plan.lrfNext.waterFeed, E = LRFEngine, now = LRFApp.today, day = E.s2d(now());
              const left = opts => LRFMeterView.todoCard('', opts)?.querySelector('[data-hook="meter-todo-remaining"]').textContent || 'none';
              const withMeter = (bed, read) => {
                const placed = LRFEquipment.placeProbe(before, { gateway: 'Idle GW', channel: 'soil_moisture_ec_ch8', gardenId: bed.gardenId, bedId: bed.id, depthIn: 6, startAt: '2027-01-04T15:00:00.000Z' }, { plan, book: before, uid: () => 'pl-idle' });
                LRFApp.saveWaterFeed(placed.book, 'A meter in an empty bed');
                const said = read();
                LRFApp.saveWaterFeed(before, 'Take it out');
                return said;
              };
              const beds = plan.beds.filter(b => b.active !== false), empty = (b, d) => !engine.cropsAt(b.id, d).length;
              const said = withMeter(beds.find(b => empty(b, day) && !engine.nextPlanting(b.id, day)), () => ({ today: left({ dueOnly: true }), all: left() }));
              // a bed empty until its first planting of the spring, seen 15 and 14 days before it; the other two meters stand in no bed yet
              const spring = beds.map(b => ({ b, field: engine.nextPlanting(b.id, E.s2d('2027-03-01'))?.field })).find(x => x.field && empty(x.b, E.addDays(x.field, -15)) && empty(x.b, E.addDays(x.field, -14)) && E.d2s(x.field) < '2027-06-15');
              const seen = days => { LRFApp.today = () => E.d2s(E.addDays(spring.field, -days)); return left({ dueOnly: true }); };
              return { ...said, ...withMeter(spring.b, () => ({ before15: seen(15), before14: seen(14), restored: Boolean(LRFApp.today = now) })) };
            }""")
            check(f'app @{width}px: Today asks for no marks of a meter in a bed with no crop and none coming; the Water page still lists it',
                  idle['today'].startswith('2 meters') and idle['all'].startswith('3 meters'), idle)
            check(f'app @{width}px: Today asks from 14 days before an empty bed is planted, not 15',
                  idle['before15'] == 'none' and idle['before14'].startswith('1 meter '), idle)
            if width >= 1000:
                keys = []
                for size in ({'width': 1707, 'height': 842}, {'width': width, 'height': height}):   # a laptop's low window, then this page's own
                    app_page.set_viewport_size(size)
                    app_page.evaluate("LRFApp.setView('map'); LRFApp.setView('sow')")
                    app_page.wait_for_timeout(200)
                    keys.append(app_page.evaluate("""() => {
                      const box = document.querySelector('.np-guest').getBoundingClientRect(), key = document.querySelector('[data-hook="wf-tasks"] [data-hook="meter-todo-refill"]').getBoundingClientRect();
                      return { column: Math.round(box.bottom), key: Math.round(key.bottom) };
                    }"""))
                check(f'app @{width}px and 1707px: on Today both mark keys are in sight without scrolling, under the picking', all(k['key'] <= k['column'] for k in keys), keys)
            check(f'app @{width}px: March To do omits House A first when no unmarked meter sits in House A',
                  tasks_todo.is_visible() and rem_no_ha == '2 meters left' and 'House A first' not in rem_no_ha,
                  {'remNoHouseA': rem_no_ha, 'covered': seeded['coveredName'], 'outdoor': seeded['outdoorName']})

            ha_ready = bool(seeded['houseAId'] and seeded['houseABedId'])
            rem_with_ha, first_with_ha, rem_after_ha, half = '', '', '', []
            if ha_ready:
                app_page.evaluate("""({ houseAId, houseABedId }) => {
                  const plan = LRFApp.state.plan;
                  let b = plan.lrfNext?.waterFeed || {};
                  const now = Date.now();
                  const iso = h => new Date(now - h * 3600000).toISOString();
                  const pHa = LRFEquipment.placeProbe(b, {
                    gateway: 'House A GW', channel: 'soil_moisture_ec_ch3',
                    gardenId: houseAId, bedId: houseABedId, spot: 'door', depthIn: 6, startAt: iso(24 * 5)
                  }, { plan, book: b, uid: () => 'pl-house-a-1' });
                  b = pHa.book;
                  const soil = {
                    ...(b.soil || {}),
                    'm-ha': { id: 'm-ha', gardenId: houseAId, gateway: 'House A GW', channel: 'soil_moisture_ec_ch3', kind: 'soilmoisture', value: 25, unit: '%', at: iso(1) }
                  };
                  LRFApp.saveWaterFeed({ ...b, soil }, 'Seed House A meter for check');
                }""", seeded)
                app_page.evaluate("LRFApp.setView('sow')")
                app_page.wait_for_timeout(200)
                rem_with_ha = tasks_todo.locator('[data-hook="meter-todo-remaining"]').inner_text()
                first_with_ha = tasks_todo.locator('[data-hook="meter-todo-item"]').first.inner_text()
                read = lambda value, hours: app_page.evaluate("""([value, hours]) => {
                  const b = LRFApp.state.plan.lrfNext.waterFeed, id = 'm-ha-' + value + '-' + hours;
                  const r = { ...b.soil['m-ha'], id, value, at: new Date(Date.now() - hours * 3600000).toISOString() };
                  LRFApp.saveWaterFeed({ ...b, soil: { ...b.soil, [id]: r } }, 'Read the meter');
                  LRFApp.setView('map'); LRFApp.setView('sow');
                }""", [value, hours])
                tasks_todo.locator('[data-hook="meter-todo-full"]').click()
                app_page.wait_for_timeout(80)
                same = tasks_todo.locator('[data-hook="meter-todo-refill"]')
                same.click()   # the ground has not dried since: this can't be its refill point
                app_page.wait_for_timeout(80)
                half = app_page.evaluate("Object.keys(LRFApp.state.plan.lrfNext.waterFeed.probePlacements['pl-house-a-1'].marks)")
                read(16, 0.5)
                app_page.wait_for_timeout(200)
                tasks_todo.locator('[data-hook="meter-todo-refill"]').click()
                app_page.wait_for_timeout(80)
                rem_after_ha = tasks_todo.locator('[data-hook="meter-todo-remaining"]').inner_text()
            check(f'app @{width}px: March To do appends House A first only while an unmarked House A meter remains',
                  ha_ready and rem_with_ha == '3 meters left · House A first'
                  and 'House A' in first_with_ha and half == ['full'] and rem_after_ha == '2 meters left',
                  {'haReady': ha_ready, 'remWithHa': rem_with_ha, 'firstWithHa': first_with_ha, 'half': half, 'remAfterHa': rem_after_ha})

            tasks_listed = tasks_todo.is_visible() and seeded['coveredName'] in tasks_todo.inner_text()
            tasks_todo.locator('[data-hook="meter-todo-full"]').click()
            app_page.wait_for_timeout(100)
            marked_full_saved = app_page.evaluate("Boolean(LRFApp.state.plan.lrfNext.waterFeed.probePlacements['pl-house-1'].marks?.full)")
            check(f'app @{width}px: Tasks lists the covered house first, and Mark full is saved with the meter',
                  tasks_listed and marked_full_saved,
                  {'tasksVisible': tasks_listed, 'markedFullSaved': marked_full_saved})
            # Today draws the farm's cards again by itself every minute
            chosen = app_page.evaluate("""() => {
              const full = () => Object.entries(LRFApp.state.plan.lrfNext.waterFeed.probePlacements).filter(([, p]) => p.marks?.full).map(([id]) => id), before = full();
              const b = LRFApp.state.plan.lrfNext.waterFeed, field = b.probePlacements['pl-field-1'];
              LRFApp.saveWaterFeed({ ...b, soil: { ...b.soil, 'm-field': { id: 'm-field', gardenId: field.gardenId, gateway: field.gateway, channel: field.channel, kind: 'soilmoisture', value: 22, unit: '%', at: new Date(Date.now() - 3600000).toISOString() } } }, 'Read the field meter');
              LRFApp.setView('map');
              LRFApp.setView('sow');
              const pill = [...document.querySelectorAll('[data-hook="wf-tasks"] [data-hook="meter-todo-item"]')].at(-1), name = pill.firstChild.textContent;
              pill.click();
              LRFToday.refresh();
              document.querySelector('[data-hook="wf-tasks"] [data-hook="meter-todo-full"]').click();
              const got = full().filter(id => !before.includes(id));
              return { got, named: document.body.innerText.includes(name + ': marked full'), undone: LRFApp.undo() !== false && full().length === before.length };
            }""")
            check(f'app @{width}px: the meter chosen in Today stays chosen when Today draws itself again, its key marks that meter, and the message names it',
                  chosen == {'got': ['pl-field-1'], 'named': True, 'undone': True}, chosen)

            # A meter with both marks reads % of usable water on its card; one silent since yesterday can't be marked
            if ha_ready:
                app_page.evaluate("LRFMeterView.openCard('pl-house-a-1')")
                app_page.wait_for_timeout(120)
                marked_text = app_page.locator('dialog[open] [data-hook="meter-card"]').inner_text()
                drawn = 'No moisture readings' not in (app_page.locator('dialog[open] [data-hook="meter-history-svg"]').text_content() or '')
                app_page.evaluate("LRFMeterView.close()")
                check(f'app @{width}px: a meter with both marks leads its card with % of usable water, no longer estimated, and draws its days so',
                      '% of usable water' in marked_text and 'Estimated' not in marked_text and drawn, {'text': marked_text[:200], 'drawn': drawn})
            silent = app_page.evaluate("""() => {
              const b = LRFApp.state.plan.lrfNext.waterFeed, soil = Object.fromEntries(Object.entries(b.soil).filter(([, r]) => r.gateway !== 'House GW' || Date.now() - Date.parse(r.at) > 86400000));
              LRFApp.saveWaterFeed({ ...b, soil }, 'The meter went silent');
              LRFMeterView.openScaleSheet('pl-house-1');
              document.querySelector('dialog[open] [data-hook="meter-mark-refill"]').click();
              return { text: document.querySelector('dialog[open] [data-hook="meter-scale-sheet"]').innerText, marks: Object.keys(LRFApp.state.plan.lrfNext.waterFeed.probePlacements['pl-house-1'].marks) };
            }""")
            app_page.evaluate("LRFMeterView.close()")
            check(f'app @{width}px: a meter silent since yesterday is not marked, and the sheet says when it last read',
                  silent['marks'] == ['full'] and 'last reading is from' in silent['text'], silent)

            # Open Scale sheet while Water is on, then switch Water off -> dialog closes, Tasks hides To do, records stay intact
            app_page.evaluate("LRFMeterView.openScaleSheet('pl-house-1')")
            app_page.wait_for_timeout(120)
            scale_open_live = app_page.locator('dialog[open] [data-hook="meter-scale-sheet"]').is_visible()
            app_page.evaluate("LRFApp.setFeature('water', false)")
            app_page.wait_for_timeout(150)
            dlg_gone = app_page.locator('dialog[open]').count() == 0
            app_page.evaluate("LRFApp.setView('sow')")
            app_page.wait_for_timeout(150)
            off_clean = (
                dlg_gone
                and app_page.locator('[data-hook="meter-todo"]').count() == 0
                and app_page.evaluate("Object.keys(LRFApp.state.plan.lrfNext.waterFeed.probePlacements || {}).length >= 3")
            )
            check(f'app @{width}px: turning Water off closes open Scale sheet, hides To do on Tasks, and keeps records',
                  scale_open_live and off_clean and not app_errs,
                  {'scaleOpen': scale_open_live, 'offClean': off_clean, 'errors': app_errs})
            app_page.close()

        browser.close()
finally:
    repo_server.shutdown()
    app_server.shutdown()

print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed, 'details': details}, ensure_ascii=False))
sys.exit(0 if not failed else 1)
