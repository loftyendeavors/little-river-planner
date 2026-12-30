"""The Crates page (js/cratespage.js) in a real browser on the made-up farm, on a pretended June 14: opened from the Map's crate garden; two flowers
of that day moved into the crates of a third, planted as one step and undone; how the crates stand; new crates; on a phone, crate after crate
planted and recorded.
usage: python3 -I crates_check.py <app-dir> <shots-dir>     env: WIDTH=1440
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots, WIDTH = Path(sys.argv[1]), Path(sys.argv[2]), int(os.environ.get("WIDTH", "1440"))
shots.mkdir(parents=True, exist_ok=True)
PHONE, DAY = WIDTH < 700, "2027-06-14"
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
    hook = lambda name: page.locator(f'#cratesWrap [data-hook="{name}"], .np-tw-box [data-hook="{name}"]')
    shot = lambda name: page.screenshot(path=str(shots / f"{name}-{WIDTH}.png"))
    key = lambda: js("LRFApp.contentKey()")
    back_at = lambda k: page.wait_for_function("k => LRFApp.contentKey() === k", arg=k)
    sets = lambda: js("LRFCratesPage.now().sets.map(s => ({ id: s.id, n: s.n, crop: LRFApp.state.engine.crop(s.flowers[0].cropId).name, variety: s.flowers[0].varietyId, flowers: s.flowers.length }))")
    inside = lambda: js("document.getElementById('cratesWrap').scrollWidth <= document.getElementById('cratesWrap').clientWidth + 1")
    drawn = lambda: page.locator("#cratesWrap :is(.np-ct-large, .np-ct-run) .np-ct-photo").count()

    if PHONE: js("d => LRFCratesPage.open({ day: d })", DAY)
    else:
        js("LRFApp.setView('map')"); page.wait_for_function("LRFMapPage.lay() && LRFMapPage.studio().idle()")
        says = "[...document.querySelectorAll('#mapPage button')].map(b => b.textContent).find(x => /^Plant /.test(x))"
        js("LRFMapPage.acts().garden.open(LRFMapPage.lay().gardens.find(g => g.kind === 'crates'))"); page.wait_for_function(f"{says} === 'Plant crates'")
        js("LRFMapPage.acts().whole()"); page.wait_for_function(f"{says} === 'Plant a crop'")
        js("d => LRFCratesPage.open({ day: d, gardens: LRFMapPage.lay().gardens.find(g => g.kind === 'crates').ids })", DAY)
    page.wait_for_selector("#cratesWrap [data-hook=crate-set]")
    start, before = key(), sets()
    check("the crates of the day are listed, and opening the page changes nothing", len(before) > 5 and hook("crates-plant").count() == 0, before)
    check("it keeps inside its width", inside()); shot("page")

    # one set, by the net, with two flowers of the same day moved in
    snap = next(s for s in before if s["crop"] == "Snapdragon"); page.locator(f'[data-set="{snap["id"]}"]').click()
    page.locator('#cratesWrap .np-ct-flower .np-seg button', has_text="1").first.click()
    check("a number of plants a square waits for the green key", hook("crates-plant").count() == 1 and key() == start)
    for name in ("Stock", "Anemone"):
        hook("crate-flower-add").click(); page.locator(".np-tw-box input").fill(name); hook("crate-join").first.click(); page.wait_for_selector(".np-tw-box", state="detached")
    if not PHONE:
        two = page.locator("#cratesWrap .np-ct-flower").nth(1).locator(".np-seg button", has_text="2"); two.focus(); page.keyboard.press("Enter")
        check("the keyboard stays on the flower whose key was pressed", js("document.activeElement.closest('.np-ct-flower') === document.querySelectorAll('#cratesWrap .np-ct-flower')[1]"))
        page.locator("#cratesWrap .np-ct-flower").nth(1).locator(".np-seg button", has_text="1").first.click()
    page.locator("#np-ct-n").fill("6"); page.locator("#np-ct-n").press("Enter"); page.wait_for_function("LRFCratesPage.now().set.n === 6")
    check("a flower that moves in says how many crates it goes to", "to 6" in page.locator("#cratesWrap .np-ct-told").inner_text())
    counts = js("LRFCratesPage.now().calc.map(r => r.plants)")
    check("three flowers share six crates: half the plants are the tall one's", len(counts) == 3 and counts[0] * 2 == sum(counts) and counts[1] == counts[2], counts)
    want = js("LRFCratesPage.now().drawing.crates.slice(0, %d).reduce((n, c) => n + c.plants.length, 0)" % (6 if PHONE else 3))
    check("every plant of the crates on screen is drawn", drawn() == want, [drawn(), want]); shot("shared")
    page.locator('#cratesWrap [data-how="mixed"]').click(); check("another arrangement keeps as many plants", sum(js("LRFCratesPage.now().calc.map(r => r.plants)")) == sum(counts))
    page.locator('#cratesWrap [data-how="middle"]').click()
    hook("crates-plant").click(); after = sets()
    check("one press puts them in the plan as one set, and the two that moved in stand nowhere else", key() != start and sorted(s["flowers"] for s in after)[-1] == 3 and len(after) == len(before) - 2, after)
    check("six crates that three flowers share count as six", js("LRFApp.state.engine.lengthTogether(LRFCratesPage.now().bed, LRFCratesPage.now().set.flowers.map(f => ({ p: f.p, len: LRFApp.state.engine.calc(f.p).len })))") == 6)

    # how the crates stand is a fact about the group, saved at once
    shared, some = key(), sum(js("LRFCratesPage.now().calc.map(r => r.plants)"))
    page.locator("#cratesWrap .np-ct-last .np-seg button", has_text="2 in apart").click(); page.wait_for_function("k => LRFApp.contentKey() !== k", arg=shared)
    check("two inches apart, every crate holds as many", js("new Set(LRFCratesPage.now().drawing.crates.map(c => c.plants.length)).size") == 1 and sum(js("LRFCratesPage.now().calc.map(r => r.plants)")) > some); shot("apart")
    js("LRFApp.undo()"); back_at(shared)

    if PHONE:
        small = js("[...document.querySelectorAll('#cratesWrap button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.width < 47.5 || r.height < 39.5); }).map(b => b.className + b.textContent)")
        check("everything pressed is large enough for a thumb", not small, small)
        hook("crates-start").click(); press = hook("crate-planted")
        for _ in range(3): press.click()
        check("a crate is planted flower after flower, on this phone only", page.locator("#cratesWrap .np-ct-numbers [data-done]").count() == 1 and key() == shared); shot("planting")
        for _ in range(40):
            if not press.count(): break
            press.click()
        check("the last crate records the whole set as planted", js("LRFCratesPage.now().sets.filter(s => s.done).map(s => s.flowers.length)") == [3], js("LRFCratesPage.now().sets.map(s => [s.n, s.done])"))
        js("LRFApp.undo()"); back_at(shared)
    js("LRFApp.undo()"); back_at(start)
    check("one Undo takes all of it back", sets() == before)

    # crates of its own for another flower, and a change that waits when the plan changes under it
    hook("crate-add").click(); page.locator(".np-tw-box input").fill("Stock"); hook("crate-pick").first.click()
    check("new crates begin with one, and wait", js("LRFCratesPage.now().set.n") == 1 and hook("crates-plant").count() == 1 and key() == start)
    hook("crates-plant").click(); page.wait_for_function("k => LRFApp.contentKey() !== k", arg=start)
    check("they are planted beside the others", len(sets()) == len(before) + 1); js("LRFApp.undo()"); back_at(start)
    js("id => { const s = LRFCratesPage.now().sets.find(x => x.id === id); document.querySelector(`[data-set=\"${id}\"]`)?.click(); LRFCratesPage.setCrates(3); }", snap["id"])
    check("a change waits before the plan changes under it", hook("crates-plant").count() == 1)
    js("() => { const p = LRFCratesPage.now().was.flowers[0].p; LRFApp.commit('Taken out', [{ before: p, after: null }]); }")
    check("a change in the plan under a change that waits ends it", hook("crates-plant").count() == 0)
    js("LRFApp.undo()"); back_at(start)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 900}, has_touch=PHONE, is_mobile=PHONE, service_workers="block")
    page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time=f"{DAY}T12:00:00"); page.set_default_timeout(10000)
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/"); page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    try: run(page)
    except Exception as e: failed.append(f"stopped: {str(e)[:700]}"); page.screenshot(path=str(shots / f"stopped-{WIDTH}.png"))
    check("no error on the page", not errors, errors); b.close()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed, "details": [], "errors": errors}))
