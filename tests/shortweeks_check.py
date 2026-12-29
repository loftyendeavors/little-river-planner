"""Fill Short Weeks (js/shortpage.js) in a real browser on the made-up farm, on a pretended April 10, with the towers left open after the middle of
May: opened from the Towers page and from a crate planting, one short week filled, all of them filled, each undone with the page still up.
usage: python3 -I shortweeks_check.py <app-dir> <shots-dir>     env: WIDTH=1440
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots, WIDTH = Path(sys.argv[1]), Path(sys.argv[2]), int(os.environ.get("WIDTH", "1440"))
shots.mkdir(parents=True, exist_ok=True)
PHONE = WIDTH < 700
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, errors = 0, [], []
def check(name, ok, detail=None):
    global passed
    if ok: passed += 1
    else: failed.append(f"{name}: {json.dumps(detail, default=str)[:600]}")

def run(page):
    js = page.evaluate
    hook = lambda name: page.locator(f'#shortWrap [data-hook="{name}"]')
    key = lambda: js("LRFApp.contentKey()")
    back_at = lambda k: page.wait_for_function("k => LRFApp.contentKey() === k", arg=k)
    left = lambda: js("LRFShortPage.now().weeks.filter(w => w.have < LRFShortPage.least()).length")
    # the page has finished looking: the plantings for every week are known, and the one for the week pressed
    found = lambda: page.wait_for_function("() => { const m = LRFShortPage.now(), w = LRFShortPage.week(); return m.fill && m.fill.least === LRFShortPage.least() && (w.have >= LRFShortPage.least() || m.found.has(w)); }", timeout=30000)
    fits = lambda: js("[...document.querySelectorAll('#shortWrap, .np-sw-card, .np-sw-week')].every(e => e.scrollWidth <= e.clientWidth + 1)")

    js("""() => { const A = LRFApp, ops = [...LRFTowerJob.byDay(A.state.engine)].filter(([d]) => d > '2027-05-14').flatMap(([, l]) => l.map(x => ({ before: x.p, after: null })));
      A.commit('towers left open', ops, { unchecked: true }); LRFTowersPage.open({ day: '2027-05-03' }); }""")
    page.locator('#towersWrap [data-hook="short-weeks"]').click(); page.wait_for_selector("#shortWrap .np-sw-week"); start = key(); found(); short = left()
    check("weeks run short, and opening the page changes nothing", short > 3 and key() == start, short)
    card = page.locator(".np-sw-card").inner_text()
    check("the card says how many towers, what to start and what is in them", "Towers" in card and "Rockwool Sheet" in card and "Each" in card, card)
    check("it keeps inside its width", fits()); page.screenshot(path=str(shots / f"towers-{WIDTH}.png"))

    week = js("LRFEngine.d2s(LRFShortPage.week().from)"); said = js("(() => { const m = LRFShortPage.now(), w = LRFShortPage.week(); return w.have + m.found.get(w).own[m.weeks.indexOf(w)]; })()")
    hook("short-plant").click(); page.wait_for_function("k => LRFApp.contentKey() !== k", arg=start)
    now = js("w => LRFShortPage.now().weeks.find(x => LRFEngine.d2s(x.from) === w).have", week)
    check("the week then has what the card said", abs(now - said) < 0.01, [now, said])
    js("LRFApp.undo()"); back_at(start); check("undone in one step, with the page still up", js("LRFApp.state.view") == "short" and left() == short)
    found(); fill = js("LRFShortPage.now().fill.filled"); hook("short-fill").click(); page.wait_for_function("k => LRFApp.contentKey() !== k", arg=start)
    check("all at once: as many weeks fewer are short as the key said", fill > 1 and left() == short - fill, [short, fill, left()])
    js("LRFApp.undo()"); back_at(start)

    # a week with enough, and a lower limit
    page.locator('#shortWrap .np-sw-week[data-short="false"]').first.click(); check("a week with enough says where it is picked", "picked from" in page.locator(".np-sw-card").inner_text() and hook("short-plant").count() == 0)
    page.get_by_role("button", name="Less: Short is under").click(); check("a lower limit leaves no more weeks short", left() <= short and js("LRFShortPage.least()") == 90)
    page.get_by_role("button", name="Back" if PHONE else "Close", exact=True).first.click(); check("it closes to the towers it came from", js("LRFApp.state.view") == "towers")

    # a crate planting, from "Plan a succession of this"
    js("""() => { const A = LRFApp, e = A.state.engine, p = LRFCrateJob.groupsOf(e).flatMap(b => e.plantingsIn(b.id)).filter(p => p.cropId === 'snapdragon' && e.calc(p)).sort((a, b) => a.date.localeCompare(b.date))[0]; A.openAhead({ mode: 'succession', sourceId: p.id }); }""")
    page.wait_for_selector("#shortWrap .np-sw-week"); found(); card = page.locator(".np-sw-card").inner_text()
    check("crates say their plug trays", "Crate" in card and "Plug Tray" in card, card); check("and keep inside their width", fits()); page.screenshot(path=str(shots / f"crates-{WIDTH}.png"))
    hook("short-plant").click(); page.wait_for_function("k => LRFApp.contentKey() !== k", arg=start); js("LRFApp.undo()"); back_at(start)
    check("a set of crates planted and undone", js("LRFApp.state.view") == "short")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 900}, has_touch=PHONE, is_mobile=PHONE, service_workers="block")
    page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time="2027-04-10T12:00:00"); page.set_default_timeout(10000)
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/"); page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    try: run(page)
    except Exception as e: failed.append(f"stopped: {str(e)[:700]}"); page.screenshot(path=str(shots / f"stopped-{WIDTH}.png"))
    check("no error on the page", not errors, errors); b.close()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed, "details": [], "errors": errors}))
