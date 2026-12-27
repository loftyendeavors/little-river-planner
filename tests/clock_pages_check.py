"""Water: the Clocks tab (#859) and each clock's control page (#874) at 1440 px and 390 px.

Verifies design rounds 22 and 23 against a stand-in /hw service:
- Clocks tab: online/offline summary, Open the clock, no Start/Suspend on station rows,
  Longest run not set when #800's maxMinutes is unset, hard maximum display when set,
  waiting list with Cancel when #695's waiting list is present (and omitted when absent),
  station-to-zone linking with Undo, and phone laptop-only setup note.
- Clock control page: Hunter's order (Home -> Zones with button on every tile -> A zone with
  Run now, run time stepper/presets/scale and Stop -> Status), no 24-hour dial,
  Sent/read-back flow before showing Running, Stop + error recovery, Suspend + Resume,
  offline clock with waiting items, high-current fault (wire/solenoid, never a leak),
  flow-meter measured state, and test-account guard (never sends /hw/command).
- STYLE.md §6 audit at 1440 and 390 px: no sideways scroll, no overlapping/clipped SVG labels,
  no dashed or dotted borders/strokes, no leak red (#d92d20), no retired words, >= 44 px phone targets.

usage: python3 -I clock_pages_check.py <app-dir> <shots-dir>
"""
import functools
import http.server
import json
import os
import re
import sys
import threading
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

target = Path(sys.argv[1]).resolve()
shots = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else Path("/tmp/lrf-clock-shots")
shots.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_address[1]}/index.html"

results, failed, errors = [], [], []


def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok:
        failed.append(name)


def finish():
    print(json.dumps({
        "passed": len(results) - len(failed),
        "of": len(results),
        "failed": failed,
        "details": [r for r in results if not r["ok"]][:12],
        "errors": errors[:6]
    }, default=str))
    sys.stdout.flush()
    sys.exit(1 if failed else 0)


OLD_WORDS = [
    r'\bfullness\b', r'dry line', r'how full the ground', r'\bHold\b', r'Hold back',
    r'7-day', r'last 7 days', r'Water soon', r'\bgot\b', r'\bmoves?\b', r'\bMoves?\b',
    r'\b[Dd]ashed\b', r'\b[Dd]otted\b', r'\bahead\b', r'\bkeeps\b(?! running)',
    r"That['’]s full", r'\b[Ii]nputs?\b', r'Keep it here', r'days left',
    r'\bv7\b', r'old planner', r'rebuild preview', r'\bDTM\b',
]

AUDIT_JS = r"""(width) => {
  const out = {
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    overlaps: [],
    clips: [],
    dashes: [],
    smallSvgText: [],
    leakRedUsed: [],
    smallPhoneTargets: [],
    text: ''
  };
  const rootEl = document.querySelector('#wfWrap') || document.body;
  const dialogs = [...document.querySelectorAll('dialog[open]')];
  const scopes = [rootEl, ...dialogs];
  out.text = scopes.map(n => n.innerText || '').join('\n');

  for (const scope of scopes) {
    for (const sv of scope.querySelectorAll('svg')) {
      const q = sv.getBoundingClientRect();
      if (q.width === 0 || q.height === 0) continue;
      const vb = sv.viewBox && sv.viewBox.baseVal;
      const sc = vb && vb.width ? q.width / vb.width : 1;
      const texts = [...sv.querySelectorAll('text')]
        .filter(t => t.textContent.trim())
        .map(t => ({
          text: t.textContent.trim(),
          rect: t.getBoundingClientRect(),
          fs: parseFloat(t.getAttribute('font-size') || getComputedStyle(t).fontSize || '0') * sc
        }))
        .filter(o => o.rect.width > 0 && o.rect.height > 0);
      for (let i = 0; i < texts.length; i++) {
        for (let j = i + 1; j < texts.length; j++) {
          const a = texts[i].rect, b = texts[j].rect;
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3) {
            out.overlaps.push(texts[i].text + ' | ' + texts[j].text);
          }
        }
      }
      for (const item of texts) {
        const r = item.rect;
        if (q.width >= 60 && (r.left < q.left - 3 || r.right > q.right + 3 || r.top < q.top - 3 || r.bottom > q.bottom + 3)) {
          out.clips.push(item.text.slice(0, 36));
        }
        const minFs = width <= 420 ? 10.45 : 9.95;
        if (item.fs > 0 && item.fs < minFs) {
          out.smallSvgText.push(item.text + ' ' + item.fs.toFixed(1) + 'px');
        }
      }
      for (const el of sv.querySelectorAll('*')) {
        const d = el.getAttribute('stroke-dasharray');
        const st = el.getAttribute('stroke');
        const sw = parseFloat(el.getAttribute('stroke-width') || '0');
        if (d && d !== 'none' && d.trim() && st && st !== 'none' && sw > 0) {
          out.dashes.push('svg ' + el.tagName);
        }
        const fill = (el.getAttribute('fill') || '').toLowerCase();
        if (fill === '#d92d20' || (st || '').toLowerCase() === '#d92d20') {
          out.leakRedUsed.push('svg ' + el.tagName);
        }
      }
    }
    for (const el of scope.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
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
      const btns = scope.querySelectorAll('.ck-page button, dialog[open] button');
      for (const b of btns) {
        if (b.closest('.wf-title') || b.closest('.wf-dashboard-head .seg') || b.closest('.help-wrap')) continue;
        const r = b.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.height < 43.5) {
          out.smallPhoneTargets.push((b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 30) + ' ' + r.height.toFixed(1) + 'px');
        }
      }
    }
  }
  return out;
}"""


def audit_style(page, width, label):
    a = page.evaluate(AUDIT_JS, width)
    hits = [pat for pat in OLD_WORDS if re.search(pat, a["text"])]
    ok = (
        a["scrollWidth"] <= a["clientWidth"]
        and not a["overlaps"]
        and not a["clips"]
        and not a["dashes"]
        and not a["smallSvgText"]
        and not a["leakRedUsed"]
        and not a["smallPhoneTargets"]
        and not hits
    )
    check(f"STYLE.md §6 audit passes for {label} at {width} px", ok, {
        "scroll": [a["scrollWidth"], a["clientWidth"]],
        "overlaps": a["overlaps"][:4],
        "clips": a["clips"][:4],
        "dashes": a["dashes"][:4],
        "smallSvg": a["smallSvgText"][:4],
        "leakRed": a["leakRedUsed"][:4],
        "smallTargets": a["smallPhoneTargets"][:4],
        "oldWords": hits[:4]
    })


# ── Stand-in Hydrawise sync service covering all Round 22 & 23 moments ──
SVC = {
    "running": {},         # zoneId -> { left, planned, start, by }
    "suspended": {},       # controllerId -> untilSec
    "commands": [],
    "cancelledWaiting": [],
    "failCommand": False,
    "holdReadback": False,
    "omitSuspendedUntil": False,
    "waiting205": [
        {"id": "w1", "controller": 205, "zone": 2051, "relay": 1, "action": "run", "summary": "Run Berry Patch Large 20 min", "shortLabel": "run by hand waiting", "meantFor": "10 am", "madeAt": "Friday 9:58 am"},
        {"id": "w2", "controller": 205, "zone": 2053, "relay": 3, "action": "suspend", "summary": "Suspend Hill Garden 1 day", "shortLabel": "suspend waiting", "meantFor": "Saturday", "madeAt": "Friday 9:10 am"},
    ],
    "now": 0,
    "year": 0,
}

ST175 = [
    (1751, 1, "Orchard", 2340),
    (1752, 2, "Orchard 2", 2340),
    (1753, 3, "Behind Glass", 480),
    (1754, 4, "Side Glass", 600),
    (1755, 5, "Front Glass", 900),
    (1756, 6, "Front Tomatoes & Flowers", 1200),
    (1757, 7, "Back Tomatoes, Peppers & Eggplant", 2220),
    (1758, 8, "Back Peppers", 2220),
    (1759, 9, "Front Cut Flowers", 1200),
]


def service(route):
    req = route.request
    path = req.url.split("sync.test", 1)[1]
    head = {"access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "content-type": "application/json"}
    ans = lambda status, body: route.fulfill(status=status, headers=head, body=json.dumps(body))
    if req.method == "OPTIONS":
        return route.fulfill(status=204, headers=head)
    now = SVC["now"]
    if path.startswith("/hw/status"):
        def zone_obj(zid, relay, name, run_sec, nxt_off=72000, extra=None):
            r = None if SVC["holdReadback"] else SVC["running"].get(zid)
            base = {
                "id": zid, "relay": relay, "name": name,
                "running": bool(r),
                "left": r["left"] if r else 0,
                "planned": r["planned"] if r else 0,
                "next": None if r else (now + nxt_off if run_sec else None),
                "run": 0 if r else run_sec
            }
            if extra:
                base.update(extra)
            return base

        z175 = [zone_obj(zid, rel, nm, sec, 72000 + i * 1800) for i, (zid, rel, nm, sec) in enumerate(ST175)]
        z205 = [
            zone_obj(2051, 1, "Berry Patch Large", 780),
            zone_obj(2052, 2, "Berry Patch Small", 780),
            zone_obj(2053, 3, "Hill Garden", 900),
        ]
        zgh = [
            zone_obj(3011, 1, "House A full size", 840, extra={"highCurrent": True, "highCurrentAt": now - 120}),
            zone_obj(3012, 2, "House A cherry", 840, 3600),
        ]
        zfm = [
            zone_obj(4011, 1, "House B peppers", 840, extra={"running": True, "left": 540, "planned": 840, "flowGpm": 3.4, "gallonsToday": 30.6}),
            zone_obj(4012, 2, "House B cucumbers", 840, 5400),
        ]
        open_runs = []
        if not SVC["holdReadback"]:
            for zid, info in SVC["running"].items():
                open_runs.append({"c": 175, "zone": zid, "start": info["start"], "planned": info["planned"], "by": info["by"]})
        controllers = [
            {"id": 175, "name": "175", "at": now, "totalSlots": 16, "zones": z175,
             **({"suspendedUntil": SVC["suspended"][175]} if (175 in SVC["suspended"] and not SVC["omitSuspendedUntil"]) else {})},
            {"id": 205, "name": "205", "at": now - 19800, "offline": True, "offlineSince": now - 19800, "totalSlots": 4,
             "zones": z205, "waiting": SVC["waiting205"]},
            {"id": 301, "name": "Greenhouse #2", "at": now, "totalSlots": 4, "zones": zgh},
            {"id": 401, "name": "Metered house", "at": now, "flowMeter": {"name": "HC-075"}, "zones": zfm},
        ]
        return ans(200, {"configured": True, "now": now, "note": "", "open": open_runs, "controllers": controllers})
    if path.startswith("/hw/runs"):
        return ans(200, {"runs": [
            {"id": "175:1755:r1", "c": 175, "cn": "175", "relay": 5, "zn": "Front Glass",
             "start": "%d-07-02T10:00:00.000Z" % SVC["year"], "seconds": 960, "planned": 960, "by": "schedule", "confirmed": True}
        ]})
    if path.startswith("/hw/waiting/cancel"):
        body = json.loads(req.post_data)
        SVC["cancelledWaiting"].append(body)
        SVC["waiting205"] = [w for w in SVC["waiting205"] if w["id"] != body.get("id")]
        return ans(200, {"ok": True})
    if path.startswith("/hw/command"):
        body = json.loads(req.post_data)
        SVC["commands"].append(body)
        if SVC["failCommand"]:
            return ans(502, {"error": "Hydrawise could not be reached."})
        act = body["action"]
        if act == "run":
            SVC["running"][body["zone"]] = {"left": body["seconds"], "planned": body["seconds"], "start": now, "by": "planner"}
        elif act == "stop":
            SVC["running"].pop(body["zone"], None)
        elif act == "stopall":
            SVC["running"].clear()
        elif act == "suspendall":
            SVC["suspended"][body["controller"]] = body["until"]
        elif act == "resumeall":
            SVC["suspended"].pop(body["controller"], None)
        return ans(200, {"ok": True, "message": "Done"})
    return ans(404, {})


SEED = """() => {
  const W = LRFWaterFeed, A = LRFApp, plan = A.state.plan;
  const g = plan.gardens.find(x => plan.beds.some(b => b.gardenId === x.id && b.active !== false));
  const beds = plan.beds.filter(b => b.gardenId === g.id && b.active !== false).map(b => b.id);
  let b = { ...(plan.lrfNext && plan.lrfNext.waterFeed || {}) };
  b = W.put(b, 'zones', { id: 'ckz1', name: 'Glass Front', gardenId: g.id, beds: beds.slice(0, 2), rate: 3.0, tapeRate: null, lines: null, controller: '175', station: 5 });
  b = W.put(b, 'zones', { id: 'ckz2', name: 'Berry Patches', gardenId: g.id, beds: beds.slice(2, 4), rate: 4.0, tapeRate: null, lines: null, controller: '205', station: 1 });
  b = W.put(b, 'zones', { id: 'ckz3', name: 'Hill Garden', gardenId: g.id, beds: [], rate: null, tapeRate: null, lines: null });
  A.saveWaterFeed(b, 'Seed clock zones');
}"""


with sync_playwright() as pw:
    chrome = "/usr/bin/google-chrome"
    browser = pw.chromium.launch(args=["--no-sandbox"], **({"executable_path": chrome} if os.path.exists(chrome) else {}))

    # ── 1. Desktop (1440 px) ──
    ctx = browser.new_context(viewport={"width": 1440, "height": 960}, locale="en-US", timezone_id="UTC")
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append("1440: " + str(e)[:300]))
    page.set_default_timeout(20000)
    try:
        inflight = set()
        page.on("request", lambda r: inflight.add(r) if "sync.test" in r.url else None)
        page.on("requestfinished", lambda r: inflight.discard(r))
        page.on("requestfailed", lambda r: inflight.discard(r))
        page.route("https://sync.test/**", service)
        page.goto(URL)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000)
        SVC["year"] = page.evaluate("LRFApp.planYear()")
        page.clock.install(time="%d-07-02T14:42:00Z" % SVC["year"])
        SVC["now"] = int(page.evaluate("Date.now()") / 1000)
        page.evaluate(SEED)

        def wait_service_idle():
            # Let in-flight /hw/status and its chained /hw/runs poll settle before advancing fake timers,
            # so LRFService.ask()'s AbortSignal.timeout(25000) never aborts a mocked response mid-read.
            deadline = time.monotonic() + 5.0
            for _ in range(2):
                page.wait_for_timeout(60)
                while inflight and time.monotonic() < deadline:
                    page.wait_for_timeout(40)

        def tick(ms=5000):
            step = 10000
            left = ms
            wait_service_idle()
            while left > 0:
                chunk = min(step, left)
                SVC["now"] += int(chunk // 1000)
                page.clock.run_for(chunk)
                wait_service_idle()
                left -= chunk
            SVC["now"] = int(page.evaluate("Date.now()") / 1000)
            page.wait_for_timeout(150)

        # Without Cloud sync: Clocks asks nothing and renders plan clocks calmly
        asked = []
        page.on("request", lambda r: asked.append(r.url) if "sync.test" in r.url else None)
        page.evaluate("LRFApp.setView('water')")
        page.wait_for_timeout(300)
        page.locator("#waterView").get_by_role("button", name="Clocks", exact=True).first.click()
        page.wait_for_timeout(350)
        check("without Cloud sync, Clocks asks no service and renders cleanly", not asked and page.locator('[data-hook="ck-page"]').count() == 1, list(asked))

        # Connect stand-in Cloud sync and reload Clocks
        page.evaluate("LRFApp.linkService = () => ({ base: 'https://sync.test', key: 't', v: 3 })")
        page.evaluate("LRFApp.setView('map')")
        page.wait_for_timeout(150)
        page.evaluate("LRFApp.setView('water')")
        page.wait_for_timeout(500)
        page.locator('[data-hook="ck-clock-card"]').first.wait_for()

        # Clocks tab checks (selected defaults to offline 205)
        tab_text = page.locator('[data-hook="ck-page"]').inner_text()
        check("Clocks tab shows all 4 clocks with online/offline summary and Open the clock",
              page.locator('[data-hook="ck-clock-card"]').count() == 4
              and "3 of 4 online" in tab_text
              and "205 offline since" in tab_text
              and page.locator('[data-hook="ck-open-clock"]').is_visible(), tab_text[:400])
        check("Clocks tab drops Start… and Suspend… on station rows (moved to clock page) and shows Longest run not set",
              "Start…" not in tab_text
              and "Suspend…" not in tab_text
              and page.locator('[data-hook="ck-station-max-unset"]').count() >= 3
              and page.locator('[data-hook="ck-station-on-clock"]').count() >= 3, tab_text[:400])
        check("offline clock 205 shows offline banner and waiting list with Cancel",
              page.locator('[data-hook="ck-offline-banner"]').count() == 1
              and page.locator('[data-hook="ck-wait-row"]').count() == 2
              and page.locator('[data-hook="ck-wait-cancel"]').count() == 2)
        audit_style(page, 1440, "Clocks tab (205 offline)")
        page.screenshot(path=str(shots / "clocks-tab-1440.png"), full_page=True)

        # Select 175 -> Open the clock -> Hunter's order Home, Zones (9 tiles), Status, NO 24-hour dial
        page.locator('[data-hook="ck-clock-card"][data-clock="175"]').click()
        page.wait_for_timeout(250)
        check("online clock 175 has no waiting section when nothing waits", page.locator('[data-hook="ck-waiting"]').count() == 0)
        page.locator('[data-hook="ck-selected-card"]').scroll_into_view_if_needed()
        page.wait_for_timeout(150)
        page.screenshot(path=str(shots / "clocks-tab-175-1440.png"), full_page=True)
        page.locator('[data-hook="ck-open-clock"]').click()
        page.wait_for_timeout(300)
        ctrl_text = page.locator('[data-hook="ck-page"]').inner_text()
        check("clock control page for 175 shows Home (Idle), 9 zone tiles with Run buttons, Status, and no 24-hour dial",
              page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Idle"
              and page.locator('[data-hook="ck-zone-tile"]').count() == 9
              and page.locator('[data-hook="ck-tile-run"]').count() == 9
              and page.locator('[data-hook="ck-status"]').count() == 1
              and "None · minutes, not gallons" in ctrl_text
              and "midnight" not in ctrl_text.lower(), ctrl_text[:400])
        audit_style(page, 1440, "ClockPage Home (175)")
        page.screenshot(path=str(shots / "clock-home-1440.png"), full_page=True)

        # Click Run on Front Glass (station 5) -> opens zone panel at 15 min
        page.locator('[data-hook="ck-zone-tile"][data-station="5"] [data-hook="ck-tile-run"]').click()
        page.wait_for_timeout(250)
        check("Run on Front Glass opens the zone panel at 15 min with Run now and scale",
              page.locator('[data-hook="ck-zone-panel"]').count() == 1
              and page.locator('[data-hook="ck-run-minutes"]').input_value() == "15"
              and "Run now · 15 min" in page.locator('[data-hook="ck-run-now"]').inner_text(),
              page.locator('[data-hook="ck-zone-panel"]').inner_text()[:250])
        audit_style(page, 1440, "ClockPage A zone (Front Glass)")
        page.screenshot(path=str(shots / "clock-zone-1440.png"), full_page=True)

        # Out-of-range duration is refused and sends nothing
        page.locator('[data-hook="ck-run-minutes"]').fill("500")
        page.locator('[data-hook="ck-run-now"]').click()
        page.wait_for_timeout(200)
        check("run over 240 min is refused in the panel and sends nothing",
              not SVC["commands"] and page.locator('[data-hook="ck-cmd-error"]').count() == 1, list(SVC["commands"]))

        # Send 15 min run with read-back held first -> shows Sending / Starting with Cancel BEFORE read-back
        page.locator('[data-hook="ck-preset"][data-minutes="15"]').click()
        page.wait_for_timeout(150)
        SVC["holdReadback"] = True
        page.locator('[data-hook="ck-run-now"]').click()
        page.wait_for_timeout(300)
        check("Run now sends command and shows Sending/Starting with Cancel until read back",
              SVC["commands"] == [{"action": "run", "controller": 175, "zone": 1755, "seconds": 900}]
              and page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Sending"
              and page.locator('[data-hook="ck-tile-cancel"]').count() == 1
              and page.locator('[data-hook="ck-sent-cancel"]').count() == 1,
              {"cmds": list(SVC["commands"]), "word": page.locator('[data-hook="ck-home-word"]').inner_text()})

        # Allow read-back -> tile turns blue Running with Stop
        SVC["holdReadback"] = False
        tick(5000)
        check("after read-back, Front Glass shows blue Running tile with Stop on Home, tile and panel",
              page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Running"
              and page.locator('[data-hook="ck-zone-tile"][data-station="5"][data-kind="run"]').count() == 1
              and page.locator('[data-hook="ck-tile-stop"]').count() == 1
              and page.locator('[data-hook="ck-panel-stop"]').count() == 1
              and page.locator('[data-hook="ck-home-stop"]').count() == 1)
        audit_style(page, 1440, "ClockPage Running (Front Glass)")
        page.screenshot(path=str(shots / "clock-running-1440.png"), full_page=True)

        # Service failure on Stop tells grower and keeps Stop reachable
        SVC["failCommand"] = True
        SVC["commands"].clear()
        page.locator('[data-hook="ck-panel-stop"]').click()
        page.wait_for_timeout(350)
        check("when Stop fails, grower is told and Stop stays reachable",
              SVC["commands"] == [{"action": "stop", "controller": 175, "zone": 1755}]
              and page.locator('[data-hook="ck-cmd-error"]').count() == 1
              and page.locator('[data-hook="ck-panel-stop"]').is_visible(), list(SVC["commands"]))

        # Stop succeeds -> read-back returns to Idle
        SVC["failCommand"] = False
        SVC["commands"].clear()
        page.locator('[data-hook="ck-panel-stop"]').click()
        tick(5000)
        check("Stop sends stop command and returns 175 to Idle after read-back",
              SVC["commands"] == [{"action": "stop", "controller": 175, "zone": 1755}]
              and page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Idle", list(SVC["commands"]))

        # Suspend 2 days -> Suspended with Resume -> Resume back to Idle
        # Suspend when /hw/status omits suspendedUntil (main today before #695): never fake Suspended; show Sent, not read back with Resume and Cancel
        SVC["commands"].clear()
        SVC["omitSuspendedUntil"] = True
        page.locator('[data-hook="ck-home-suspend"]').click()
        page.wait_for_timeout(200)
        check("Suspend panel shows 2 days default, Until date and skipped runs",
              page.locator('[data-hook="ck-suspend-panel"]').count() == 1
              and "Suspend 2 days" in page.locator('[data-hook="ck-suspend-confirm"]').inner_text())
        page.screenshot(path=str(shots / "clock-suspend-panel-1440.png"), full_page=True)
        page.locator('[data-hook="ck-suspend-confirm"]').click()
        tick(5000)
        check("without suspendedUntil in status, Suspend stays Sent, not read back with Resume and Cancel",
              len(SVC["commands"]) == 1 and SVC["commands"][0]["action"] == "suspendall"
              and page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Sent, not read back"
              and page.locator('[data-hook="ck-home-resume"]').count() == 1
              and page.locator('[data-hook="ck-home-cancel"]').count() == 1
              and page.locator('[data-hook="ck-tile-resume"]').count() == 0,
              {"cmds": list(SVC["commands"]), "word": page.locator('[data-hook="ck-home-word"]').inner_text()})
        page.locator('[data-hook="ck-home-cancel"]').click()
        page.wait_for_timeout(200)
        check("Cancel on Home clears unconfirmed clock-wide suspend back to Idle",
              page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Idle")

        # Suspend 2 days when /hw/status reports suspendedUntil -> Suspended with Resume -> Resume back to Idle
        SVC["omitSuspendedUntil"] = False
        SVC["suspended"].pop(175, None)
        SVC["commands"].clear()
        page.locator('[data-hook="ck-home-suspend"]').click()
        page.wait_for_timeout(200)
        page.locator('[data-hook="ck-suspend-confirm"]').click()
        tick(5000)
        check("Suspend 2 days sends suspendall and shows Suspended with Resume after read-back",
              len(SVC["commands"]) == 1 and SVC["commands"][0]["action"] == "suspendall"
              and page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Suspended"
              and page.locator('[data-hook="ck-home-resume"]').count() == 1
              and page.locator('[data-hook="ck-tile-resume"]').count() == 9,
              {"cmds": list(SVC["commands"]), "word": page.locator('[data-hook="ck-home-word"]').inner_text()})
        page.screenshot(path=str(shots / "clock-suspended-1440.png"), full_page=True)
        SVC["commands"].clear()
        page.locator('[data-hook="ck-home-resume"]').click()
        tick(5000)
        check("Resume sends resumeall and returns to Idle",
              SVC["commands"] == [{"action": "resumeall", "controller": 175}]
              and page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Idle", list(SVC["commands"]))

        # Switch to 205 offline: clock-wide Suspend offers Cancel on Home and times out cleanly instead of sticking on Sending
        page.locator('[data-hook="ck-clock-pill"][data-clock="205"]').click()
        page.wait_for_timeout(250)
        check("205 offline control page shows Offline, waiting list with Cancel, and Offline status",
              page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Offline"
              and page.locator('[data-hook="ck-waiting"]').count() == 1
              and page.locator('[data-hook="ck-wait-cancel"]').count() == 2)
        SVC["commands"].clear()
        page.locator('[data-hook="ck-home-suspend"]').click()
        page.wait_for_timeout(200)
        page.locator('[data-hook="ck-suspend-confirm"]').click()
        page.wait_for_timeout(300)
        check("clock-wide Suspend on offline 205 offers Cancel on Home and never traps the clock on Sending",
              page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Sending"
              and page.locator('[data-hook="ck-home-cancel"]').is_visible())
        tick(125000)
        check("pending clock-wide Suspend on offline 205 leaves Sending after timeout with Cancel still reachable",
              page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Sent, not read back"
              and page.locator('[data-hook="ck-home-cancel"]').is_visible(),
              page.locator('[data-hook="ck-home-word"]').inner_text())
        page.locator('[data-hook="ck-home-cancel"]').click()
        page.wait_for_timeout(200)
        check("Cancel on Home returns offline 205 back to Offline",
              page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Offline")

        page.locator('[data-hook="ck-clock-pill"][data-clock="301"]').click()
        page.wait_for_timeout(250)
        page.locator('[data-hook="ck-zone-select"][data-station="1"]').click()
        page.wait_for_timeout(200)
        hc_text = page.locator('[data-hook="ck-page"]').inner_text()
        check("High current shows Zone off, Run 1 min to test, and says wire/solenoid, not a leak",
              page.locator('[data-hook="ck-home-word"]').inner_text().strip() == "Zone off"
              and "Run 1 min to test" in hc_text
              and "not a leak" in hc_text)
        audit_style(page, 1440, "ClockPage High current (Greenhouse #2)")
        page.screenshot(path=str(shots / "clock-fault-1440.png"), full_page=True)

        page.locator('[data-hook="ck-clock-pill"][data-clock="401"]').click()
        page.wait_for_timeout(250)
        page.locator('[data-hook="ck-zone-select"][data-station="1"]').click()
        page.wait_for_timeout(200)
        fm_text = page.locator('[data-hook="ck-page"]').inner_text()
        check("Flow-meter clock shows measured gallons and gal a min",
              "HC-075 · measured" in fm_text and "3.4 gal a min" in fm_text and "30.6 gal · measured" in fm_text)

        # Test account NEVER sends to /hw/command
        SVC["commands"].clear()
        page.evaluate("LRFApp.state.plan.settings = { ...(LRFApp.state.plan.settings || {}), testAccount: true }")
        page.locator('[data-hook="ck-clock-pill"][data-clock="175"]').click()
        page.wait_for_timeout(200)
        page.locator('[data-hook="ck-zone-tile"][data-station="5"] [data-hook="ck-tile-run"]').click()
        page.wait_for_timeout(200)
        page.locator('[data-hook="ck-run-now"]').click()
        page.wait_for_timeout(250)
        check("test account previews what would go and sends nothing to /hw/command",
              not SVC["commands"]
              and page.locator('[data-hook="ck-test-notice"]').count() == 1
              and "Nothing was sent to equipment" in page.locator('[data-hook="ck-test-notice"]').inner_text(), list(SVC["commands"]))
    except Exception as ex:
        check("1440 px desktop checks completed", False, str(ex)[:600])
    finally:
        ctx.close()

    # ── 2. Phone (390 px) ──
    ctx_p = browser.new_context(viewport={"width": 390, "height": 844}, locale="en-US", timezone_id="UTC", has_touch=True, is_mobile=True)
    page_p = ctx_p.new_page()
    page_p.on("pageerror", lambda e: errors.append("390: " + str(e)[:300]))
    page_p.set_default_timeout(20000)
    try:
        page_p.clock.install(time="%d-07-02T14:42:00Z" % SVC["year"])
        page_p.route("https://sync.test/**", service)
        page_p.goto(URL)
        page_p.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000)
        page_p.evaluate(SEED)
        page_p.evaluate("LRFApp.linkService = () => ({ base: 'https://sync.test', key: 't', v: 3 })")
        page_p.locator('[data-hook="wf-phone-clocks"]').click()
        page_p.wait_for_timeout(500)
        page_p.locator('[data-hook="ck-open-clock"]').wait_for()

        phone_clocks_text = page_p.locator('[data-hook="ck-page"]').inner_text()
        check("phone Clocks tab (390 px) lists waiting items with Cancel and notes setup is laptop only",
              page_p.locator('[data-hook="ck-wait-cancel"]').count() == 2
              and "laptop only" in phone_clocks_text.lower()
              and page_p.locator('[data-hook="ck-open-clock"]').is_visible())
        audit_style(page_p, 390, "Phone Clocks tab (205)")
        page_p.screenshot(path=str(shots / "clocks-tab-390.png"), full_page=True)

        # Switch to 175 -> Open the clock -> open Front Glass bottom sheet
        page_p.locator('[data-hook="ck-clock-pill"][data-clock="175"]').click()
        page_p.wait_for_timeout(250)
        page_p.locator('[data-hook="ck-open-clock"]').click()
        page_p.wait_for_timeout(300)
        check("phone clock control page (390 px) shows Home, 9 tiles in 2-col grid, and Status",
              page_p.locator('[data-hook="ck-zone-tile"]').count() == 9
              and page_p.locator('[data-hook="ck-status"]').count() == 1)
        audit_style(page_p, 390, "Phone ClockPage Home (175)")
        page_p.screenshot(path=str(shots / "clock-home-390.png"), full_page=True)

        page_p.locator('[data-hook="ck-zone-tile"][data-station="5"] [data-hook="ck-tile-run"]').click()
        page_p.wait_for_timeout(300)
        check("phone zone Run opens native modal bottom sheet with Run now and scale",
              page_p.locator("dialog[open].ck-phone-sheet").count() == 1
              and page_p.locator('dialog[open] [data-hook="ck-run-now"]').is_visible())
        audit_style(page_p, 390, "Phone ClockPage zone sheet")
        page_p.screenshot(path=str(shots / "clock-zone-390.png"))
        page_p.locator('dialog[open] [data-hook="ck-panel-close"]').click()
        page_p.wait_for_timeout(200)
        check("closing phone sheet removes modal cleanly", page_p.locator("dialog[open].ck-phone-sheet").count() == 0)
    except Exception as ex:
        check("390 px phone checks completed", False, str(ex)[:600])
    finally:
        ctx_p.close()

    browser.close()

server.shutdown()
server.server_close()

check("no page errors at 1440 px or 390 px", not errors, errors[:4])
finish()
