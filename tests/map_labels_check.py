"""Labels on the Map (#294): a menu of Off, Names, and Names and call-outs, kept in this browser. Call-outs only once zoomed in
to work: none at Fit farm, some on zooming in, gone again at Fit farm. Names: never a call-out. Off: no names.
usage: python3 -I map_labels_check.py <app-dir>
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


CALLOUTS = "document.querySelectorAll('[data-hook=\"call-outs\"]:not([hidden]) [data-hook=\"call-out\"]').length"
NAMES = "[...document.querySelectorAll('#mapBeds [data-hook=\"bed-label\"]')].filter(e => getComputedStyle(e).display !== 'none' && e.textContent.trim()).length"
GARDENS = "getComputedStyle(document.getElementById('mapGardens')).display !== 'none'"


def settle(page):
    page.wait_for_timeout(450)


def choose(page, mode):
    page.click("#mapLabelToggle")
    page.click(f"[data-hook=labels-choice][data-labels={mode}]")
    settle(page)


def most_callouts(page, steps=6):
    """Zoom in step by step from Fit farm; the most call-outs seen at any step."""
    page.click("#mapFit")
    settle(page)
    most = 0
    for _ in range(steps):
        page.click("#mapZoomIn")
        settle(page)
        most = max(most, page.evaluate(CALLOUTS))
    return most


def open_map(page):
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    page.evaluate("LRFApp.setView('map'); LRFApp.setDate(new Date(LRFApp.planYear(), 5, 15))")
    settle(page)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 900}, service_workers="block")
    page = context.new_page()
    page.set_default_timeout(20000)
    try:
        open_map(page)
        menu = page.evaluate("(() => { const b = document.getElementById('mapLabelToggle'); b.click(); const items = [...document.querySelectorAll('[data-hook=labels-choice]')]; const r = { popup: b.getAttribute('aria-haspopup'), expanded: b.getAttribute('aria-expanded'), items: items.map(i => i.dataset.labels), on: items.filter(i => i.getAttribute('aria-checked') === 'true').map(i => i.dataset.labels) }; b.click(); return r; })()")
        check("Labels is a menu of Off, Names, Names and call-outs, with Names and call-outs chosen at first", menu["popup"] == "menu" and menu["expanded"] == "true" and menu["items"] == ["off", "names", "callouts"] and menu["on"] == ["callouts"], menu)

        page.click("#mapFit")
        settle(page)
        check("Names and call-outs, at Fit farm: no call-out", page.evaluate(CALLOUTS) == 0, page.evaluate(CALLOUTS))
        seen = most_callouts(page)
        check("zoomed in to work: call-outs appear", seen > 0, seen)
        page.click("#mapFit")
        settle(page)
        check("back at Fit farm: the call-outs are gone", page.evaluate(CALLOUTS) == 0, page.evaluate(CALLOUTS))

        # zoomed in on a garden of pots or crates alone, with no soil bed in view: the place call-outs are for (#294, the owner's Dec 8)
        potted = page.evaluate("(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine; const g = P.gardens.find(g => { const bs = P.beds.filter(b => b.gardenId === g.id); return bs.length && bs.every(b => e.isCt(b)) && bs.some(b => LRFMap.cellsOf(b.id)) && P.plantings.some(p => bs.some(b => b.id === p.bedId)); }); return g ? g.id : null; })()")
        page.evaluate(f"LRFMap.fitGarden({json.dumps(potted)})")
        settle(page)
        pots = page.evaluate(CALLOUTS)
        check("zoomed in on a garden of pots: its crops are named by call-outs", bool(potted) and pots > 0, [potted, pots])
        # where call-outs cannot stand (a card open over the map), the pots keep their own names
        POT_NAMES = "gid => [...document.querySelectorAll('#mapBeds [data-hook=\"bed-label\"]')].filter(e => { const g = e.closest('[data-bed]'); const b = g && LRFApp.state.plan.beds.find(b => b.id === g.dataset.bed); return b && b.gardenId === gid && getComputedStyle(e).display !== 'none' && e.textContent.trim(); }).length"
        page.evaluate(f"(() => {{ const b = LRFApp.state.plan.beds.find(b => b.gardenId === {json.dumps(potted)}); LRFApp.select({{ type: 'bed', id: b.id }}); }})()")
        settle(page)
        held = [page.evaluate(CALLOUTS), page.evaluate(POT_NAMES, potted)]
        check("with a card open over the map: no call-out, and the pots keep their names", held[0] == 0 and held[1] > 0, held)
        page.evaluate("LRFApp.select(null)")
        settle(page)
        page.click("#mapFit")
        settle(page)

        # a row of pots holding several crops: each crop gets a call-out of its own (the owner's report, Dec 12)
        each = page.evaluate(f"""(() => {{ const P = LRFApp.state.plan, e = LRFApp.state.engine; const g = {json.dumps(potted)};
          const crops = new Set(P.plantings.filter(p => {{ const b = P.beds.find(b => b.id === p.bedId); return b && b.gardenId === g && e.isCt(b); }}).map(p => p.cropId));
          return crops.size; }})()""")
        page.evaluate(f"LRFMap.fitGarden({json.dumps(potted)})")
        settle(page)
        named = page.evaluate(CALLOUTS)
        check("zoomed in on pots of several crops: a call-out for each crop, not one for the row", each < 2 or named >= min(each, 8), [each, named])
        # #533: when only some crops in a multi-crop potted bed get call-outs, the rest with room still get clipped in-bed names
        partial_pots = page.evaluate("""gid => {
          const beds = LRFApp.state.plan.beds.filter(b => b.gardenId === gid && LRFMap.cellsOf(b.id));
          const notes = [...document.querySelectorAll('[data-hook="call-outs"]:not([hidden]) [data-hook="call-out"]')];
          const found = [];
          for (const b of beds) {
            const c = notes.filter(n => n.dataset.bed === b.id).length;
            const els = [...document.querySelectorAll(`#mapBeds [data-bed="${CSS.escape(b.id)}"] [data-hook="bed-label"]`)];
            const shown = els.filter(e => getComputedStyle(e).display !== 'none' && e.textContent.trim()).map(e => e.textContent.trim());
            if (c > 0 && c < els.length) found.push({ bed: b.id, callouts: c, total: els.length, shown });
          }
          return found;
        }""", potted)
        check("in a potted bed where only some crops get call-outs, the remaining crops with room keep clipped in-bed names",
              bool(partial_pots) and all(len(x["shown"]) > 0 and x["callouts"] + len(x["shown"]) <= x["total"] for x in partial_pots), partial_pots)
        page.click("#mapFit")
        settle(page)

        # no garden's name stands on another garden: it steps under its own garden, or is left out (the owner's report, Dec 12)
        ON_OTHER = """(() => { const m = document.getElementById('map').getBoundingClientRect(); const plates = [...document.querySelectorAll('#mapPlates .plate[data-garden]')].map(p => ({ id: p.dataset.garden, r: p.getBoundingClientRect() }));
          const out = []; for (const el of document.querySelectorAll('#mapGardens .garden-label')) { if (getComputedStyle(el).visibility === 'hidden') continue; const r = el.querySelector('.garden-pill').getBoundingClientRect(); if (!r.width) continue;
          for (const p of plates) if (p.id !== el.dataset.garden && r.left < p.r.right - 1 && p.r.left < r.right - 1 && r.top < p.r.bottom - 1 && p.r.top < r.bottom - 1) out.push([el.dataset.garden, p.id]); } return out; })()"""
        crossed = [page.evaluate(ON_OTHER)]
        for _ in range(3):
            page.click("#mapZoomIn")
            settle(page)
            crossed.append(page.evaluate(ON_OTHER))
        page.click("#mapFit")
        settle(page)
        check("no garden's name stands on another garden, at Fit farm or zoomed in", all(not c for c in crossed), crossed)

        choose(page, "names")
        seen = most_callouts(page)
        check("Names: names show and no call-out at any zoom", seen == 0 and page.evaluate(NAMES) > 0 and page.evaluate(GARDENS), [seen, page.evaluate(NAMES)])

        choose(page, "off")
        check("Off: no names on the map", page.evaluate(NAMES) == 0 and not page.evaluate(GARDENS) and page.evaluate(CALLOUTS) == 0, [page.evaluate(NAMES), page.evaluate(GARDENS)])

        open_map(page)
        kept = page.evaluate("[...document.querySelectorAll('#mapBeds [data-hook=\"bed-label\"]')].length >= 0 && localStorage.getItem('lrf.map.labels')")
        check("the choice is kept through a reload", kept == "off" and page.evaluate(NAMES) == 0 and not page.evaluate(GARDENS), kept)
        choose(page, "callouts")

        # a browser that keeps nothing: the map still works, with the first choice
        bare = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 900}, service_workers="block")
        bare.add_init_script("(() => { const no = () => { throw new Error('storage is off'); }; for (const k of ['getItem', 'setItem']) { const real = Storage.prototype[k]; Storage.prototype[k] = function (key, ...rest) { if (String(key).startsWith('lrf.map.')) no(); return real.call(this, key, ...rest); }; } })()")
        other = bare.new_page()
        open_map(other)
        seen = most_callouts(other)
        check("in a browser that keeps nothing, the map works with Names and call-outs", seen > 0 and other.evaluate(NAMES) > 0, seen)
        bare.close()
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
