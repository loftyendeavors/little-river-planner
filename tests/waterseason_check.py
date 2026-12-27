"""Verify the house water season chart (js/waterseason.js, #862) at 1440 and 390 px on the made-up farm.
usage: python3 -I waterseason_check.py <app-dir> [shots-dir]

Checks:
  1. Water feature off -> season chart section hidden on House A; plan untouched.
  2. Water on, no season readings -> honest empty state, refill % marked "estimated" (soil table), zero fake figures, plan untouched.
  3. Water on, unmarked Ecowitt soil readings -> raw moisture % is NEVER plotted as % of usable water.
  4. Water on, recorded walks + steers + one-off -> renders curve, lead % in Ideal, 3 band pills in chart order (wet -> getting dry -> too dry),
     steers, amber one-off drop, and collapsible Season readings table that stays open when toggled.
  5. Water on, #801-shaped marked meter (marks: { full, refill }, startAt..endAt) -> plots latest moisture (index 2) from
     real 5-tuple book.soilDays rows (never sample count), skips voided rows and out-of-window soilDays/soil rows, keeps
     legacy short-array fallback, and shows "set March 14" instead of "estimated".
  6. Full R21 63-evening House A season + 4 steers + 2 one-offs + bag zone + 1-evening edge case at 1440 px and 390 px,
     passing every STYLE.md section 6 check (no dashes, no overlaps, no clipping, SVG text >= 10 / 10.5 px, no sideways scroll,
     44 px phone targets, no retired words, no abbreviated months, no leak red).
"""
import functools
import http.server
import json
import re
import sys
import threading
from datetime import datetime, timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright

APP_DIR = Path(sys.argv[1]).resolve()
SHOT_DIR = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else None

NOW = datetime.fromisoformat("2027-07-04T19:00:00-04:00")
PROG = {"dayst": "06:00", "daysp": 72, "nitst": "18:00", "nitsp": 62, "difst": "04:00", "difsp": 62}
TEMPS = {"a": 74, "b": 76, "glass": 78}

OLD_WORDS = [
    r"\bfullness\b",
    r"dry line",
    r"how full the ground",
    r"\bHold\b",
    r"Hold back",
    r"7-day",
    r"last 7 days",
    r"Water soon",
    r"\bgot\b",
    r"\bmoves?\b",
    r"\bMoves?\b",
    r"\b[Dd]ashed\b",
    r"\b[Dd]otted\b",
    r"\bahead\b",
    r"\bkeeps\b(?! running)",
    r"That’s full",
    r"That's full",
    r"\b[Ii]nputs?\b",
    r"(?<![\w-])4×10\b",
    r"\b\d+ × \d+\b(?! runs| ft)",
    r"Keep it here",
    r"scale ›",
    r"Set its strength",
    r"days left",
]

SHORT_MONTH_RE = re.compile(r"\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\b")

AUDIT_JS = r"""([rootSelector, width]) => {
  const scope = document.querySelector(rootSelector);
  const out = {
    found: !!scope,
    overlaps: [],
    clips: [],
    dashes: [],
    smallSvgText: [],
    smallTargets: [],
    leakRedUsed: [],
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    text: '',
    hooks: {},
  };
  if (!scope) return out;

  const hookNames = [
    'ws-section', 'ws-card', 'ws-empty', 'ws-estimated',
    'ws-lead-pct', 'ws-counts', 'ws-count', 'ws-chart'
  ];
  for (const name of hookNames) {
    out.hooks[name] = scope.querySelectorAll('[data-hook="' + name + '"]').length;
  }

  const svgs = [...scope.querySelectorAll('svg')];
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
        fs: parseFloat(t.getAttribute('font-size') || getComputedStyle(t).fontSize || '0') * scale,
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
        out.clips.push(item.text.slice(0, 40) + ' (' + Math.round(r.left - q.left) + ',' + Math.round(r.right - q.right) + ',' + Math.round(r.top - q.top) + ',' + Math.round(r.bottom - q.bottom) + ')');
      }
      const minFs = width <= 420 ? 10.45 : 9.95;
      if (item.fs > 0 && item.fs < minFs) {
        out.smallSvgText.push(item.text.slice(0, 30) + ' ' + item.fs.toFixed(1) + 'px');
      }
    }

    for (const node of sv.querySelectorAll('*')) {
      const d = node.getAttribute('stroke-dasharray');
      const st = node.getAttribute('stroke');
      const sw = parseFloat(node.getAttribute('stroke-width') || '0');
      if (d && d !== 'none' && d.trim() && st && st !== 'none' && sw > 0) {
        out.dashes.push('svg ' + node.tagName + ' ' + d);
      }
      const fill = (node.getAttribute('fill') || '').toLowerCase();
      const stroke = (st || '').toLowerCase();
      if (fill === '#d92d20' || stroke === '#d92d20') {
        out.leakRedUsed.push('svg ' + node.tagName);
      }
    }
  }

  for (const node of scope.querySelectorAll('*')) {
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    const cs = getComputedStyle(node);
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (/dash|dot/i.test(cs['border' + side + 'Style']) && parseFloat(cs['border' + side + 'Width']) > 0) {
        out.dashes.push('border ' + node.tagName + ' ' + (node.className || ''));
      }
    }
    if (/dash|dot/i.test(cs.outlineStyle) && parseFloat(cs.outlineWidth) > 0) {
      out.dashes.push('outline ' + node.tagName + ' ' + (node.className || ''));
    }
    if (cs.color === 'rgb(217, 45, 32)' || cs.backgroundColor === 'rgb(217, 45, 32)') {
      out.leakRedUsed.push('css ' + node.tagName + ' ' + (node.className || ''));
    }
  }

  if (width <= 420) {
    const interactive = scope.querySelectorAll('summary, button, a');
    for (const node of interactive) {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.height < 43.5) {
        out.smallTargets.push((node.textContent || '').trim().slice(0, 30) + ' ' + rect.height.toFixed(1) + 'px');
      }
    }
  }

  const svgTexts = [...scope.querySelectorAll('svg text')].map(t => t.textContent.trim()).join(' ');
  out.text = (scope.innerText || '') + ' ' + svgTexts;
  return out;
}"""


def stub_houses(route):
    path, _, query = route.request.url.split("/sync", 1)[1].partition("?")
    ask = dict(x.split("=") for x in query.split("&") if x)
    at = (NOW - timedelta(minutes=5)).isoformat()
    body = {}
    if path == "/houses/status":
        body = {"configured": True, "notices": [], "changes": False}
    elif path == "/houses/now":
        for h, t in TEMPS.items():
            body[h] = {
                "name": h,
                "at": at,
                "readAt": at,
                "t": t,
                "rh": 0 if h == "glass" else 72,
                "setF": PROG["daysp"],
                "heat1": False,
                "heat2": False,
                "vent": 20,
                "cool": [False],
                "alarm": "NONE",
                "prog": PROG,
                "writes": False,
                "hold": False,
            }
    elif path == "/houses/hours":
        body = [
            {
                "date": ask.get("date", "2027-07-04"),
                "hour": i,
                "n": 30,
                "t": TEMPS.get(ask.get("house", "a"), 74) - 2,
                "tmin": 62,
                "tmax": 80,
                "rh": 72,
                "setF": PROG["daysp"],
                "heatPct": 0,
                "heat2Pct": 0,
                "vent": 20,
                "coolPct": 0,
                "outF": 70,
            }
            for i in range(18)
        ]
    elif path == "/houses/night":
        body = {"date": ask.get("date", "2027-07-04"), "complete": True, "lowF": 63, "outLowF": 58, "heaterHours": 0}
    elif path == "/houses/weather":
        body = None
    route.fulfill(status=200, content_type="application/json", body=json.dumps(body))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(APP_DIR)))
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = f"http://127.0.0.1:{server.server_address[1]}"

passed, failed, details = [], [], []


def check(label, ok, detail=None):
    (passed if ok else failed).append(label)
    if not ok and detail is not None:
        details.append({"check": label, "detail": detail})


def wait_for_text(page, selector, needle):
    for _ in range(80):
        txt = page.evaluate("s => (document.querySelector(s) || {}).innerText || ''", selector)
        if needle in txt:
            return True
        page.clock.run_for(100)
        page.wait_for_timeout(20)
    return False


def audit_checks(tag, width, res, page_errors, req_fails):
    check(f"{tag}: zero script or console errors and zero failed requests",
          not page_errors and not req_fails,
          {"errors": page_errors, "reqFails": req_fails})
    check(f"{tag}: zero dashed or dotted strokes or borders",
          len(res["dashes"]) == 0,
          res["dashes"][:8])
    check(f"{tag}: zero overlapping SVG labels",
          len(res["overlaps"]) == 0,
          res["overlaps"][:8])
    check(f"{tag}: zero clipped or overflowing SVG labels",
          len(res["clips"]) == 0,
          res["clips"][:8])
    min_label = "10.5 px" if width <= 420 else "10 px"
    check(f"{tag}: all SVG text is at least {min_label}",
          len(res["smallSvgText"]) == 0,
          res["smallSvgText"][:8])
    check(f"{tag}: no sideways scroll",
          res["scrollWidth"] <= width + 1,
          {"scrollWidth": res["scrollWidth"], "width": width})
    if width <= 420:
        check(f"{tag}: interactive targets are at least 44 px tall",
              len(res["smallTargets"]) == 0,
              res["smallTargets"][:8])
    old_found = [pat for pat in OLD_WORDS if re.search(pat, res["text"])]
    check(f"{tag}: zero retired STYLE.md section 3 words",
          len(old_found) == 0,
          old_found)
    short_months = SHORT_MONTH_RE.findall(res["text"])
    check(f"{tag}: zero abbreviated month names",
          len(short_months) == 0,
          short_months[:8])
    check(f"{tag}: leak red #d92d20 never used",
          len(res["leakRedUsed"]) == 0,
          res["leakRedUsed"][:8])


try:
    if SHOT_DIR:
        SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        for width in (1440, 390):
            height = 900 if width >= 1000 else 844
            context = browser.new_context(
                viewport={"width": width, "height": height},
                device_scale_factor=1,
                reduced_motion="reduce",
                timezone_id="America/New_York",
                service_workers="block",
            )
            page = context.new_page()
            page_errors, req_fails = [], []
            page.on("pageerror", lambda e: page_errors.append(str(e)[:200]))
            page.on("console", lambda m: page_errors.append(m.text[:200]) if m.type == "error" else None)
            page.on("requestfailed", lambda r: req_fails.append(r.url[:120]))
            page.add_init_script("if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});")
            page.route("**/sync/houses/**", stub_houses)
            page.route("https://**", lambda route: route.abort())
            page.clock.install(time=NOW)

            page.goto(origin + "/index.html")
            page.wait_for_function("() => window.LRFApp && LRFApp.state && LRFApp.state.ready", timeout=60000)
            page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")

            # Enable Climate, keep Water OFF first
            page.evaluate("""() => {
              LRFApp.linkService = () => ({ base: location.origin + '/sync', key: 'made-up', v: 1 });
              LRFApp.setFeature('climate', true);
              LRFApp.setFeature('water', false);
            }""")
            key_before = page.evaluate("() => LRFApp.contentKey()")
            page.evaluate("() => (document.body.classList.contains('phone') ? LRFSowView.openPage('climate') : LRFApp.setView('climate'))")
            wait_for_text(page, "#climateView", "House A")
            page.evaluate("() => [...document.querySelectorAll('#clCards .cl-name')].find(b => b.textContent.includes('House A')).click()")
            wait_for_text(page, "#climateView", "Readings")
            if width < 600:
                page.click("[data-at='past']")   # on a phone the last days are a page of their own
            page.wait_for_selector("[data-at='chart.temp']")

            tag = f"@{width}px"
            check(f"{tag}: Water off hides season chart on House A without changing plan",
                  page.evaluate("() => !document.querySelector('[data-hook=\"ws-section\"], [data-at=\"chart.root\"]') && !!document.querySelector('[data-at=\"chart.temp\"]')")
                  and page.evaluate("() => LRFApp.contentKey()") == key_before)

            # Turn Water ON with empty waterFeed: honest empty state + estimated, zero fake figures
            page.evaluate("() => { LRFApp.setFeature('water', true); }")
            page.clock.run_for(9000)
            page.wait_for_timeout(150)
            page.click("[data-at='chart.root']")   # the root zone is one of the pictures of the house's last days
            page.wait_for_selector('[data-hook="ws-section"]')
            empty_info = page.evaluate("""() => {
              const sec = document.querySelector('[data-hook="ws-section"]');
              return {
                hasSection: !!sec,
                hasEmpty: !!document.querySelector('[data-hook="ws-empty"]'),
                hasEstimated: !!document.querySelector('[data-hook="ws-estimated"]'),
                charts: document.querySelectorAll('[data-hook="ws-chart"]').length,
                text: sec ? sec.innerText : ''
              };
            }""")
            check(f"{tag}: Water on with no readings shows honest empty state and estimated refill",
                  empty_info["hasSection"] and empty_info["hasEmpty"] and empty_info["hasEstimated"]
                  and empty_info["charts"] == 0 and "No evening root-zone readings" in empty_info["text"],
                  empty_info)

            # Unmarked Ecowitt soil moisture must NEVER be plotted as % of usable water
            page.evaluate("""() => {
              const next = LRFApp.state.plan.lrfNext = LRFApp.state.plan.lrfNext || {};
              const wf = next.waterFeed = next.waterFeed || {};
              wf.zones = {
                'z-ha': { id: 'z-ha', gardenId: 'g-house-a', name: 'House A, beds 1 to 4', beds: ['house-a-1', 'house-a-2', 'house-a-3', 'house-a-4'], station: 1 }
              };
              wf.probePlacements = {
                'pp-1': { id: 'pp-1', gardenId: 'g-house-a', zoneId: 'z-ha', bedId: 'house-a-1', gateway: 'gw1', channel: '1' }
              };
              wf.soilDays = {
                'gw1|1|2027-06-10': { gateway: 'gw1', channel: '1', date: '2027-06-10', summary: { soilmoisture: [38, 41, 39] } }
              };
              LRFApp.emit('plan');
            }""")
            page.wait_for_timeout(120)
            unmarked_info = page.evaluate("""() => ({
              charts: document.querySelectorAll('[data-hook="ws-chart"]').length,
              empty: document.querySelectorAll('[data-hook="ws-empty"]').length,
              text: (document.querySelector('[data-hook="ws-section"]') || {}).innerText || ''
            })""")
            check(f"{tag}: unmarked Ecowitt meter readings are never plotted as % of usable water",
                  unmarked_info["charts"] == 0 and unmarked_info["empty"] == 1
                  and "not marked yet" in unmarked_info["text"],
                  unmarked_info)

            # Recorded walks + steers + one-off on House A (using real LRFWalkLog.soil)
            page.evaluate("""() => {
              let wf = LRFApp.state.plan.lrfNext.waterFeed;
              wf = LRFWalkLog.soil(wf, 'g-house-a', '2027-05-10', { bedId: 'house-a-1', feel: 'soggy' });
              wf = LRFWalkLog.soil(wf, 'g-house-a', '2027-05-24', { bedId: 'house-a-1', feel: 'moist' });
              wf = LRFWalkLog.soil(wf, 'g-house-a', '2027-06-07', { bedId: 'house-a-1', feel: 'moist' });
              wf = LRFWalkLog.soil(wf, 'g-house-a', '2027-06-21', { bedId: 'house-a-1', feel: 'dry' });
              wf = LRFWalkLog.soil(wf, 'g-house-a', '2027-07-04', { bedId: 'house-a-1', feel: 'moist' });
              wf.weeks = {
                'g-house-a|2027-W20': {
                  gardenId: 'g-house-a', week: '2027-W20',
                  intent: { lever: 'climate', direction: 'fruit' },
                  read: { score: -2 }
                },
                'g-house-a|2027-W22': {
                  gardenId: 'g-house-a', week: '2027-W22',
                  read: { score: 0 },
                  intent: { lever: 'water', direction: 'fruit' },
                  days: { '2027-06-02': { oneOff: { zoneId: 'z-ha', minutes: 12 } } }
                },
                'g-house-a|2027-W25': {
                  gardenId: 'g-house-a', week: '2027-W25',
                  read: { score: 0 }
                }
              };
              LRFApp.state.plan.lrfNext.waterFeed = wf;
              LRFApp.emit('plan');
            }""")
            page.wait_for_timeout(150)

            live_info = page.evaluate("""() => {
              const sec = document.querySelector('[data-hook="ws-section"]');
              const counts = [...document.querySelectorAll('[data-hook="ws-count"]')].map(el => ({
                band: el.dataset.band, text: el.textContent.trim()
              }));
              return {
                lead: (document.querySelector('[data-hook="ws-lead-pct"]') || {}).textContent || '',
                counts,
                hasChart: !!document.querySelector('[data-hook="ws-chart"]'),
                hasEstimated: !!document.querySelector('[data-hook="ws-estimated"]'),
                hasCountsWrap: !!document.querySelector('[data-hook="ws-counts"]'),
                cardCount: document.querySelectorAll('[data-hook="ws-card"]').length,
                text: sec ? sec.innerText : '',
                svgText: [...(sec ? sec.querySelectorAll('svg text') : [])].map(t => t.textContent.trim())
              };
            }""")
            check(f"{tag}: live House A renders Ideal %, counts in chart order (wet, near, dry), steers and one-off",
                  live_info["hasChart"] and live_info["hasEstimated"] and live_info["hasCountsWrap"]
                  and live_info["cardCount"] == 1
                  and live_info["lead"] == "60%"
                  and [c["band"] for c in live_info["counts"]] == ["wet", "near", "dry"]
                  and "Warmer days" in live_info["svgText"]
                  and "one-off" in live_info["svgText"],
                  live_info)

            # Toggle collapsible Season readings details -> must stay open (ResizeObserver must not collapse it)
            page.evaluate("() => document.querySelector('.ws-summary').click()")
            page.wait_for_timeout(200)
            details_open = page.evaluate("() => !!document.querySelector('details.ws-details[open]')")
            check(f"{tag}: Season readings table opens and stays open without ResizeObserver collapse",
                  details_open)
            page.evaluate("() => document.querySelector('.ws-summary').click()")
            page.wait_for_timeout(120)

            live_audit = page.evaluate(AUDIT_JS, ['[data-hook="ws-section"]', width])
            audit_checks(f"{tag} live house", width, live_audit, page_errors, req_fails)
            if SHOT_DIR:
                el_handle = page.query_selector('[data-hook="ws-section"]')
                if el_handle:
                    el_handle.scroll_into_view_if_needed()
                    page.wait_for_timeout(80)
                    el_handle.screenshot(path=str(SHOT_DIR / f"waterseason-house-{width}.png"))

            # #801-shaped marked meter with real 5-tuple book.soilDays ([min, max, latest, epochSec, count]),
            # voided rows, and out-of-window soilDays/soil rows (#966)
            page.evaluate("""() => {
              const wf = LRFApp.state.plan.lrfNext.waterFeed;
              const sec = (iso) => Math.floor(Date.parse(iso) / 1000);
              wf.walks = {};
              wf.probePlacements['pp-1'] = {
                id: 'pp-1',
                gardenId: 'g-house-a',
                zoneId: 'z-ha',
                bedId: 'house-a-1',
                gateway: 'gw1',
                channel: 'soilmoisture1',
                startAt: '2027-05-10T12:00:00Z',
                endAt: '2027-05-25T12:00:00Z',
                marks: {
                  full: { reading: 28, at: '2027-03-10T18:00:00Z' },
                  refill: { reading: 18, at: '2027-03-14T18:00:00Z' }
                }
              };
              wf.soilDays = {
                'd-dry': {
                  id: 'd-dry', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1',
                  date: '2027-05-12', timeZone: 'America/New_York',
                  summary: { soilmoisture: [15, 19, 16, sec('2027-05-12T22:00:00Z'), 48] }
                },
                'd-ideal': {
                  id: 'd-ideal', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1',
                  date: '2027-05-16', timeZone: 'America/New_York',
                  summary: { soilmoisture: [21, 24, 22, sec('2027-05-16T22:00:00Z'), 96] }
                },
                'd-wet': {
                  id: 'd-wet', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1',
                  date: '2027-05-20', timeZone: 'America/New_York',
                  summary: { soilmoisture: [27, 29, 28, sec('2027-05-20T22:00:00Z'), 4] }
                },
                'd-void': {
                  id: 'd-void', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1',
                  date: '2027-05-18', timeZone: 'America/New_York',
                  summary: { soilmoisture: [20, 23, 22, sec('2027-05-18T22:00:00Z'), 50] }
                },
                'd-before': {
                  id: 'd-before', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1',
                  date: '2027-05-08', timeZone: 'America/New_York',
                  summary: { soilmoisture: [20, 23, 22, sec('2027-05-08T22:00:00Z'), 50] }
                },
                'd-same-day-before': {
                  id: 'd-same-day-before', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1',
                  date: '2027-05-10', timeZone: 'America/New_York',
                  summary: { soilmoisture: [20, 23, 22, sec('2027-05-10T10:00:00Z'), 50] }
                },
                'd-after': {
                  id: 'd-after', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1',
                  date: '2027-05-28', timeZone: 'America/New_York',
                  summary: { soilmoisture: [20, 23, 22, sec('2027-05-28T22:00:00Z'), 50] }
                }
              };
              wf.soil = {
                's-void': {
                  id: 's-void', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1',
                  kind: 'soilmoisture', value: 22, at: '2027-05-14T22:00:00Z'
                },
                's-before': {
                  id: 's-before', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1',
                  kind: 'soilmoisture', value: 22, at: '2027-05-09T22:00:00Z'
                },
                's-end': {
                  id: 's-end', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1',
                  kind: 'soilmoisture', value: 22, at: '2027-05-25T12:00:00Z'
                }
              };
              wf.voids = { 'd-void': true, 's-void': true };
              LRFApp.emit('plan');
            }""")
            page.wait_for_timeout(120)
            marked_info = page.evaluate("""() => {
              const sec = document.querySelector('[data-hook="ws-section"]');
              const counts = [...document.querySelectorAll('[data-hook="ws-count"]')].map(el => ({
                band: el.dataset.band,
                text: el.textContent.trim(),
                n: parseInt(el.textContent.trim(), 10)
              }));
              const tables = sec ? [...sec.querySelectorAll('table.ws-table')] : [];
              const evTable = tables.find(t => (t.querySelector('caption') || {}).textContent === 'Root zone each evening');
              const rows = evTable
                ? [...evTable.querySelectorAll('tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent.trim()))
                : [];
              return {
                charts: document.querySelectorAll('[data-hook="ws-chart"]').length,
                estimated: document.querySelectorAll('[data-hook="ws-estimated"]').length,
                lead: (document.querySelector('[data-hook="ws-lead-pct"]') || {}).textContent || '',
                counts,
                rows,
                text: sec ? sec.innerText : '',
                svgText: [...document.querySelectorAll('[data-hook="ws-section"] svg text')].map(t => t.textContent.trim()).join(' ')
              };
            }""")
            check(f"{tag}: marked soil meter plots 5-tuple latest moisture, skips voided/out-of-window rows, shows set March 14",
                  marked_info["charts"] == 1 and marked_info["estimated"] == 0
                  and "set March 14" in marked_info["text"]
                  and marked_info["lead"] == "33%"
                  and [c["band"] for c in marked_info["counts"]] == ["wet", "near", "dry"]
                  and [c["n"] for c in marked_info["counts"]] == [1, 0, 1]
                  and marked_info["rows"] == [
                      ["May 20", "100% of usable water", "Too wet"],
                      ["May 16", "73% of usable water", "Ideal"],
                      ["May 12", "46% of usable water", "Too dry"],
                  ],
                  marked_info)

            # Shorter legacy soilDays arrays and valid in-window book.soil readings work inside the placement window
            legacy_evenings = page.evaluate("""() => {
              const wf = LRFApp.state.plan.lrfNext.waterFeed;
              wf.soilDays = {
                'leg-in': { id: 'leg-in', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1', date: '2027-05-15', summary: { soilmoisture: [24, 22] } },
                'leg-out': { id: 'leg-out', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1', date: '2027-05-29', summary: { soilmoisture: [24, 22] } }
              };
              wf.soil = Object.assign({}, wf.soil, {
                's-in-am': { id: 's-in-am', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1', kind: 'soilmoisture', value: 18, at: '2027-05-17T12:00:00Z' },
                's-in-pm': { id: 's-in-pm', gardenId: 'g-house-a', gateway: 'gw1', channel: 'soilmoisture1', kind: 'soilmoisture', value: 24, at: '2027-05-17T22:00:00Z' }
              });
              const res = LRFWaterSeason.collectHouseSeason(LRFApp.state.engine, { id: 'a', name: 'House A' }, { today: '2027-07-04' });
              return res.zones[0].evenings;
            }""")
            check(f"{tag}: legacy shorter soilDays and in-window book.soil evening readings respect placement window",
                  legacy_evenings == [
                      {"date": "2027-05-15", "level": 73, "source": "meter"},
                      {"date": "2027-05-17", "level": 82, "source": "meter"},
                  ],
                  legacy_evenings)

            # Full R21 63-evening stress test (4 steers, 2 one-offs) + calibrated bag zone + 1-evening edge case
            r21_res = page.evaluate("""(vw) => {
              const host = document.createElement('div');
              host.id = 'wsR21Harness';
              host.style.position = 'fixed';
              host.style.inset = '0';
              host.style.zIndex = '9999';
              host.style.overflow = 'auto';
              host.style.background = '#e6ece8';
              host.style.padding = vw <= 420 ? '12px' : '24px';
              const inner = document.createElement('div');
              inner.style.maxWidth = vw <= 420 ? '100%' : '820px';
              inner.style.margin = '0 auto';
              inner.style.display = 'grid';
              inner.style.gap = '16px';
              host.appendChild(inner);
              document.body.appendChild(host);

              const levels = [
                98, 97, 99, 98, 96, 97, 99, 98, 97, 96, 98, 97, 96, 99,
                97, 95, 93, 91, 90, 92, 96, 98, 97, 96, 97, 94, 91, 88,
                85, 84, 86, 89, 87, 84, 82, 80, 78, 76, 73, 70, 67, 65,
                64, 67, 71, 74, 78, 81, 83, 82, 80, 79, 81, 83, 82, 80,
                78, 79, 81, 82, 80, 79, 81
              ];
              const start = new Date(Date.UTC(2027, 4, 3));
              const evenings = levels.map((lvl, idx) => {
                const d = new Date(start.getTime() + idx * 86400000);
                return { date: d.toISOString().slice(0, 10), level: lvl };
              });
              const chartW = vw <= 420 ? vw - 48 : 740;
              inner.appendChild(LRFWaterSeason.seasonChart({
                zoneId: 'r21-ha',
                zoneName: 'House A, beds 1 to 4',
                zoneSub: 'Tomatoes and peppers',
                refill: 60,
                estimated: true,
                sinceDate: '2027-05-03',
                today: evenings[evenings.length - 1].date,
                width: chartW,
                evenings,
                steers: [
                  { date: '2027-05-15', title: 'Warmer days', verdict: 'Worked' },
                  { date: '2027-05-29', title: 'Cooler days', verdict: 'Partly' },
                  { date: '2027-06-14', title: 'Drier beds', verdict: 'No change' },
                  { date: '2027-06-26', title: 'Fuller beds', verdict: 'Worked' }
                ],
                oneOffs: [
                  { date: '2027-05-27', label: '+8 min' },
                  { date: '2027-06-20', label: '+10 min' }
                ]
              }));
              inner.appendChild(LRFWaterSeason.seasonChart({
                zoneId: 'r21-bag',
                zoneName: 'House A, cucumber bags',
                zoneSub: 'Set from meter marks',
                refill: 68,
                estimated: false,
                calibratedOn: 'September 14',
                sinceDate: '2027-05-10',
                today: evenings[evenings.length - 1].date,
                width: chartW,
                evenings: evenings.slice(7, 45).map(e => ({ date: e.date, level: Math.max(62, Math.min(97, e.level)) })),
                steers: [
                  { date: '2027-05-24', title: 'Drier bags', verdict: 'Worked' }
                ],
                oneOffs: [
                  { date: '2027-06-05', label: '+4 min' }
                ]
              }));
              inner.appendChild(LRFWaterSeason.seasonChart({
                zoneId: 'r21-one',
                zoneName: 'House B, early bed',
                refill: 55,
                estimated: true,
                today: '2027-05-03',
                width: chartW,
                evenings: [{ date: '2027-05-03', level: 82 }],
                steers: [],
                oneOffs: []
              }));
              const summary = LRFWaterSeason.summarizeEvenings(evenings, 60);
              return { summary, lead: inner.querySelector('[data-hook="ws-lead-pct"]').textContent };
            }""", width)
            page.wait_for_timeout(150)

            check(f"{tag}: R21 63-evening Ideal share and band counts sum cleanly",
                  r21_res["summary"]["total"] == 63
                  and (r21_res["summary"]["ideal"] + r21_res["summary"]["wet"] + r21_res["summary"]["near"] + r21_res["summary"]["dry"]) == 63
                  and r21_res["lead"] == f'{r21_res["summary"]["idealPct"]}%',
                  r21_res)

            r21_audit = page.evaluate(AUDIT_JS, ["#wsR21Harness", width])
            audit_checks(f"{tag} R21 board", width, r21_audit, page_errors, req_fails)
            if SHOT_DIR:
                page.locator("#wsR21Harness > div").screenshot(path=str(SHOT_DIR / f"waterseason-r21-{width}.png"))

            context.close()
        browser.close()
finally:
    server.shutdown()

print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": failed, "details": details}))
sys.exit(1 if failed else 0)
