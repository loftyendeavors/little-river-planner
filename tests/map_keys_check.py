"""The Map by keyboard, its scale bar zoomed right in, and a bed's next change one press away (#252).
usage: python3 -I map_keys_check.py <app-dir>
"""
import functools
import http.server
import json
import os
import sys
import threading

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


target = sys.argv[1]
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
failed = []
count = 0


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {detail}", file=sys.stderr)


BAR = "(() => { const b = document.getElementById('mapScale'); return { text: b.textContent, px: b.getBoundingClientRect().width, ftPx: LRFMap.zoom() / LRFMap.feetPerPx() }; })()"
FOCUSED = "(() => { const g = document.querySelector('#map .bed.key-focus'); return g ? g.dataset.bed : null; })()"


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 900}, service_workers="block")
    page = context.new_page()
    page.set_default_timeout(20000)
    try:
        page.goto(url)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate("LRFApp.setView('map'); LRFApp.setDate(new Date(LRFApp.planYear(), 5, 15))")
        page.wait_for_timeout(500)

        # ── the scale bar ──
        page.click("#mapFit")
        page.wait_for_timeout(400)
        fit = page.evaluate(BAR)
        check("at Fit farm the bar reads 5 ft or more", fit["text"] in ("5 ft", "10 ft", "20 ft", "50 ft", "100 ft", "200 ft", "500 ft", "1000 ft"), fit)
        bar = fit
        for _ in range(20):
            if bar["ftPx"] > 64:
                break
            page.click("#mapZoomIn")
            page.wait_for_timeout(260)
            bar = page.evaluate(BAR)
        check("zoomed in past 64 px a foot, the bar reads 1 ft", bar["ftPx"] > 64 and bar["text"] == "1 ft", bar)
        check("and it measures what it says", abs(bar["px"] - float(bar["text"].split()[0]) * bar["ftPx"]) < 1.5, bar)
        smaller = [s for s in (1, 2) if 64 <= s * bar["ftPx"] <= 130]
        check("a bar of 1 or 2 ft is between 64 and 130 px long where its step fits", not smaller or 64 <= bar["px"] <= 130 or bar["ftPx"] > 130, bar)
        page.click("#mapFit")
        page.wait_for_timeout(400)

        # ── the keyboard ──
        stops = page.evaluate("[...document.querySelectorAll('#mapView [tabindex], #map [tabindex]')].filter(e => e.tabIndex >= 0 && e.closest('#map')).length")
        check("the map is one tab stop, not one per bed", stops == 1, stops)
        page.focus("#mapFit")
        page.keyboard.press("Shift+Tab")
        reached = page.evaluate("document.activeElement && document.activeElement.id")
        if reached != "map":
            page.evaluate("document.getElementById('map').focus()")
        first = page.evaluate(FOCUSED)
        check("on the map, a bed has the focus ring", first is not None, first)
        date0 = page.evaluate("+LRFApp.state.date")
        beds = page.evaluate("[...document.querySelectorAll('#map .bed[data-bed]:not(.dim)')].map(g => g.dataset.bed)")
        seen, gardens = [first], set()
        for _ in range(len(beds) - 1):
            page.keyboard.press("ArrowRight")
            seen.append(page.evaluate(FOCUSED))
        for bed_id in seen:
            gardens.add(page.evaluate("id => LRFApp.state.engine.bedOf(id).gardenId", bed_id))
        check("the arrows walk every bed once, crossing from garden to garden", sorted(seen) == sorted(beds) and len(gardens) > 1, [len(seen), len(set(seen)), len(beds), len(gardens)])
        check("on the map the arrows do not move the date", page.evaluate("+LRFApp.state.date") == date0)
        said = page.evaluate("document.getElementById('mapSay').textContent")
        check("the bed in focus is said: garden · bed · crop or free", said.count(" · ") >= 2 and " · bed " in said, said)
        page.keyboard.press("ArrowLeft")
        back = page.evaluate(FOCUSED)
        check("an arrow back goes to the bed before", back == seen[-2], [back, seen[-2]])
        page.keyboard.press("Enter")
        page.wait_for_timeout(300)
        sel = page.evaluate("LRFApp.state.sel")
        check("Enter opens the card of the bed in focus", sel and sel.get("type") == "bed" and sel.get("id") == back, sel)
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        check("Escape closes the card and comes back to the bed on the map", page.evaluate("LRFApp.state.sel") is None and page.evaluate("document.activeElement && document.activeElement.id") == "map" and page.evaluate(FOCUSED) == back)
        page.keyboard.press("Tab")
        check("Tab then leaves the map", page.evaluate("document.activeElement && document.activeElement.id") != "map")

        # ── a bed's next change ──
        pick = page.evaluate("""(() => { const e = LRFApp.state.engine, d = LRFApp.state.date;
          for (const b of LRFApp.state.plan.beds) { if (b.active === false || !e.isSoilBed(b)) continue; const s = e.bedStatus(b, d); if (s.crops.length) continue;
            const n = e.nextPlanting(b.id, d); if (n && n.field.getFullYear() === LRFApp.planYear()) return { id: b.id, to: +n.field }; }
          return null; })()""")
        check("the made-up farm has a bed free now and booked later", pick is not None)
        if pick:
            page.evaluate("id => LRFApp.select({ type: 'bed', id })", pick["id"])
            page.wait_for_timeout(300)
            was = page.evaluate("+LRFApp.state.date")
            page.click("[data-hook=card-next-change]")
            page.wait_for_timeout(300)
            now = page.evaluate("({ date: +LRFApp.state.date, sel: LRFApp.state.sel, view: LRFApp.state.view })")
            check("its next change is one press: the map goes to that day with the bed still picked", now["date"] == pick["to"] and now["sel"] and now["sel"]["id"] == pick["id"] and now["view"] == "map", [now, pick])
            page.click("[data-hook=card-undo], #toast [data-hook=toast-action]")
            page.wait_for_timeout(200)
            check("and Undo on the message takes the date back", page.evaluate("+LRFApp.state.date") == was)
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
