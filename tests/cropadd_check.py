"""A crop put into the list on Crops (js/cropadd.js, the adder of js/cropview.js), in a real browser on the made-up farm: a common crop with its
published figures, one that has to be given its days, a name of the grower's own, and each taken back.
usage: python3 -I cropadd_check.py <app-dir> <shots-dir>     env: WIDTH=1440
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
    key = lambda: js("LRFApp.contentKey()")
    crop = lambda i: js("i => { const e = LRFApp.state.engine, c = e.crop(i); return c ? [e.timingFor(i, null, 'field').bed, c.inRow, c.price ?? null] : null; }", i)
    rows = lambda: js("[...document.querySelectorAll('#cdAdder [data-add]')].map(e => [e.dataset.add, e.innerText.replace(/\\s+/g, ' ')])")
    def ask(text): js("LRFCropView.add('')"); page.locator("#cdAddName").fill(text)
    def done(k): page.wait_for_function("k => LRFApp.contentKey() !== k", arg=k); page.wait_for_function("() => !document.querySelector('#cdAdder')")
    def undo(k): js("LRFApp.undo()"); page.wait_for_function("k => LRFApp.contentKey() === k", arg=k)
    start = key()
    js("LRFSowView.openPage('assume')")

    ask("okra"); got = rows(); check("a common crop is offered with its days, and not as a new name", [r[0] for r in got] == ["okra"] and "56 days" in got[0][1], got)
    page.screenshot(path=str(shots / f"offered-{WIDTH}.png")); page.locator("#cdAddName").press("Enter"); done(start)
    check("it comes with its published figures and no price", crop("okra") == [56, 15, None], crop("okra")); check("and its page is open", "Okra" in page.locator("#cdWrap").inner_text())
    undo(start); check("one Undo takes it back", crop("okra") is None)

    ask("tarragon"); page.locator("#cdAddName").press("Enter"); page.locator("#cdAddDays").wait_for()
    check("one that nobody publishes days for asks for them first", key() == start and page.locator("#cdAdder").inner_text().count("Tarragon") == 1); page.screenshot(path=str(shots / f"days-{WIDTH}.png"))
    page.locator("#cdAdder").get_by_role("button", name="Back").click(); check("Back leads to the list as it was", [r[0] for r in rows()] == ["tarragon"], rows())
    page.locator('#cdAdder [data-add="tarragon"]').click(); page.locator("#cdAddDays").press("Enter"); check("it is not added without them", page.locator("#cdAddDays").is_visible() and key() == start)
    page.locator("#cdAddDays").fill("60"); page.locator("#cdAddDays").press("Enter"); done(start); check("with them it is, and the plan counts them", crop("tarragon")[0] == 60, crop("tarragon")); undo(start)

    ask("lemon"); page.locator("#cdAddName").press("Enter"); check("a name that is part of others adds none of them unasked", key() == start and js("document.activeElement.dataset.add") is not None, js("document.activeElement.outerHTML"))
    page.locator('#cdAdder [data-add="new"]').click(); done(start); check("a name of the grower's own is still a new crop", js("LRFApp.state.engine.crops().some(c => c.name === 'lemon')")); undo(start)
    ask("potato"); said = page.locator("#cdAdder").inner_text(); page.locator("#cdAddName").press("Enter")
    check("a crop in the list already is said to be, and Enter adds no other in its place", key() == start and "in your list already" in said and page.locator("#cdAdder").is_visible(), said); page.keyboard.press("Escape")
    ask("collards"); page.locator("#cdAddName").press("Enter"); done(start); said = page.locator('[data-hook="cd-said"]').inner_text()
    check("one with no weeks of picking says it counts as one day", "one day" in said, said); undo(start)
    ask("shallots"); check("a crop the farm has is not offered again under its plural", rows() == [], rows()); page.keyboard.press("Escape")
    check("the page keeps inside its width", js("document.documentElement.scrollWidth <= innerWidth"))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 900}, has_touch=PHONE, is_mobile=PHONE, service_workers="block")
    page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time="2026-12-30T12:00:00"); page.set_default_timeout(10000)
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/"); page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    try: run(page)
    except Exception as e: failed.append(f"stopped: {str(e)[:700]}"); page.screenshot(path=str(shots / f"stopped-{WIDTH}.png"))
    check("no error on the page", not errors, errors); b.close()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed, "details": [], "errors": errors}))
