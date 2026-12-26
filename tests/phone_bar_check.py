"""The phone's bar at the foot, More, and the line where trouble with saving stands (js/phonebar.js, #1302), pressed as a grower does.

usage: python3 -I phone_bar_check.py <app-dir>
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import full_planner, more

results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok: failed.append(name)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()

# what can be read and pressed of the frame now: small is what is under 48 by 48, off what runs off the screen
FRAME = """(() => { const seen = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden', said = document.getElementById('saveState'), box = e => e.getBoundingClientRect();
  const keys = [...document.querySelectorAll('.np-bar button, #morePage button, #saveLine button, #phoneBar button')].filter(seen), name = e => e.dataset.hook || e.textContent;
  return { places: [...document.querySelectorAll('#phoneBar button')].filter(seen).map(b => b.textContent + (b.dataset.pending ? ' ' + b.dataset.pending : '')), on: [...document.querySelectorAll('#phoneBar [aria-current]')].map(b => b.textContent),
    pages: [...document.querySelectorAll('.np-bar [data-view-btn]')].filter(seen).map(b => b.textContent), view: LRFApp.state.view, more: !document.getElementById('morePage').hidden,
    said: seen(said) && box(said).left >= 0 && box(said).right <= innerWidth && box(said).bottom <= box(document.getElementById('phoneBar')).top && said.scrollWidth <= said.clientWidth ? said.textContent : '',
    small: keys.filter(e => !e.disabled && (box(e).width < 48 || box(e).height < 48)).map(name), off: keys.filter(e => box(e).left < 0 || box(e).right > innerWidth).map(name), side: document.documentElement.scrollWidth > innerWidth }; })()"""
SAY = "([words, state]) => { const s = document.getElementById('saveState'); s.replaceChildren(words); s.dataset.state = state; }"
ORDERS = """() => { const base = location.origin + '/'; LRFApp.linkService = () => ({ base, key: 'made-up' }); LRFApp.sync = () => ({ chefOrigin: () => base, ordersEnabled: () => true, chefBase: () => null, run: async () => {} });
  LRFApp.emit('sync'); document.querySelector('[data-view-btn="orders"]').dataset.pending = '3'; }"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for width, height in ((390, 844), (320, 568)):
        page = browser.new_context(viewport={"width": width, "height": height}, has_touch=True, is_mobile=True).new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
        page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html")
        page.wait_for_function("window.LRFApp && LRFApp.state.ready && LRFApp.state.view === 'sow'")
        page.evaluate("Promise.race([LRFPanels.settled(), new Promise(r => setTimeout(r, 5000))])")
        def frame():
            page.wait_for_timeout(150)
            return page.evaluate(FRAME)
        def press(place):
            page.click(f'#phoneBar [data-place="{place}"]')
            return frame()
        at = f"{width} wide: "
        page.evaluate("() => { LRFApp.setFeature('climate', true); LRFApp.setFeature('water', true); }")
        first = frame()
        waits = first["places"][-1].replace("More", "").strip()
        page.evaluate(ORDERS)
        full = frame()
        check(at + "a phone opens on Today, and the bar has a place for what the farm has, with what waits counted",
              first["on"] == ["Today"] and first["places"][:3] == ["Today", "Map", "Houses"] and len(first["places"]) == 4 and waits.isdigit() and full["places"] == ["Today", "Map", "Houses", "Harvest 3", f"More {waits}"], [first, full])
        seen = {"today": full, "map": press("map"), "houses": press("houses")}
        page.click('.np-bar [data-view-btn="water"]'); seen["water"] = frame()
        seen["harvest"] = press("harvest"); seen["more"] = press("more")
        check(at + "each place opens its page in one press, and Houses has Climate and Water beside each other",
              [seen[k]["view"] for k in ("map", "houses", "water", "harvest")] == ["map", "climate", "water", "orders"] and [seen[k]["on"] for k in ("map", "houses", "water", "harvest", "more")] == [["Map"], ["Houses"], ["Houses"], ["Harvest"], ["More"]]
              and seen["houses"]["pages"] == seen["water"]["pages"] == ["Climate", "Water"] and seen["today"]["pages"] == seen["harvest"]["pages"] == [] and seen["more"]["more"], seen)
        back = press("harvest")
        check(at + "from More the page before it is one press away, as it was", back["view"] == "orders" and not back["more"] and back["on"] == ["Harvest"], back)
        check(at + "what is pressed is at least 48 by 48, and nothing runs off the side", all(not s["small"] and not s["off"] and not s["side"] for s in seen.values()), {k: [s["small"], s["off"], s["side"]] for k, s in seen.items()})

        # trouble with saving stands in sight on every page and is pressed there; while all is well nothing is said
        page.evaluate("() => { window.tried = 0; LRFApp.retrySave = () => { window.tried++; }; }")
        for words, state in (("Browser full · not saved · click to retry", "error"), ("Saved here · cloud waiting", "saved"), ("Not saving · stored plan unreadable", "error")):
            page.evaluate(SAY, [words, state])
            told = {place: press(place)["said"] for place in ("today", "map", "houses", "harvest", "more")}
            check(at + f"“{words}” can be read whole on every page", all(t == words for t in told.values()), told)
        page.click("#saveState")
        check(at + "and is pressed there", page.evaluate("window.tried") == 1)
        page.evaluate(SAY, ["Saved · cloud 5:12 PM", "saved"])
        quiet = {place: press(place)["said"] for place in ("today", "map", "houses", "harvest", "more")}
        check(at + "saved, it says nothing there, and More has the line and the way to the Save menu", not any(quiet.values()) and page.locator("#moreSave small").inner_text() == "Saved · cloud 5:12 PM", quiet)
        page.click("#moreSave")
        menu = page.evaluate("(r => [r.left >= 0, r.right <= innerWidth, r.top >= 0, r.bottom <= innerHeight, r.height > 200])(document.getElementById('dataMenu').getBoundingClientRect())")
        page.keyboard.press("Escape")
        check(at + "the Save menu opens over More inside the screen, and Escape gives the keyboard back to its line", all(menu) and page.evaluate("document.activeElement.id") == "moreSave", menu)
        more(page, "more-scout"); card = page.locator("#pcard").is_visible(); page.click("#pclose")
        check(at + "Scout opens from More", card)

        # the whole planner and back; and a farm without houses, water and orders
        full_planner(page); page.evaluate(SAY, ["Save failed · click to retry", "error"]); page.wait_for_timeout(150)
        whole = page.evaluate("({ bar: document.getElementById('phoneBar').getClientRects().length, words: !!document.querySelector('.np-acts > #saveState:not([hidden])'), menu: !!document.querySelector('.np-farm > #dataMenu') })")
        page.click("#phoneBack"); home = frame()
        check(at + "the full planner has the save's words and its menu in its own bar, and Phone comes back", whole == {"bar": 0, "words": True, "menu": True} and home["on"] == ["Today"] and home["said"] == "Save failed · click to retry", [whole, home])
        page.evaluate("() => { LRFApp.sync = () => null; LRFApp.emit('sync'); LRFApp.setFeature('climate', false); LRFApp.setFeature('water', false); }")
        bare = frame()
        check(at + "with houses, water and orders off the bar closes up", bare["places"] == ["Today", "Map", f"More {waits}"], bare["places"])
        page.context.close()
    browser.close()
check("no error was written", not errors, errors[:5])
print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12]}, default=str))
sys.stdout.flush(); os._exit(1 if failed else 0)
