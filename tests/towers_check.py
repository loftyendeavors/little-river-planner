"""The Towers page (js/towerspage.js) in a real browser on the made-up farm, on a pretended April 19: opened from the Map's tower garden; a variety's
count and ports changed and planted as one step, undone; a kind of tower chosen by its sections; the maker's days taken; on a phone one tower
planted section by section and recorded.
usage: python3 -I towers_check.py <app-dir> <shots-dir>     env: WIDTH=1440
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots, WIDTH = Path(sys.argv[1]), Path(sys.argv[2]), int(os.environ.get("WIDTH", "1440"))
shots.mkdir(parents=True, exist_ok=True)
PHONE, DAY = WIDTH < 700, "2027-04-19"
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
    hook = lambda name: page.locator(f'#towersWrap [data-hook="{name}"], .np-tw-box [data-hook="{name}"]')
    shot = lambda name: page.screenshot(path=str(shots / f"{name}-{WIDTH}.png"))
    key = lambda: js("LRFApp.contentKey()")
    planted = lambda: js("""() => { const e = LRFApp.state.engine, out = {}; for (const x of LRFTowerJob.byDay(e).get('%s') || []) { const k = x.p.varietyId || x.p.cropId; out[k] = (out[k] || 0) + x.r.plants; } return out; }""" % DAY)
    shown = lambda: js("Object.fromEntries(LRFTowersPage.now().lots.map(l => [l.varietyId || l.cropId, LRFTowersPage.now().towers.flatMap(t => t.parts).filter(x => x.key === l.key).reduce((n, x) => n + x.plants, 0)]))")
    inside = lambda: js("document.getElementById('towersWrap').scrollWidth <= document.getElementById('towersWrap').clientWidth + 1")
    shut = lambda: page.locator('.np-tw-box [aria-label="Close"]').click()

    if PHONE: js("d => LRFTowersPage.open({ day: d })", DAY)
    else:
        js("LRFApp.setView('map')"); page.wait_for_function("LRFMapPage.lay() && LRFMapPage.studio().idle()")
        js("LRFMapPage.acts().crops(LRFTowerJob.byDay(LRFApp.state.engine).get('%s')[0].bed)" % DAY)
    page.wait_for_selector("#towersWrap [data-tower]")
    check("the towers open, on the day the Map stood at", js("LRFApp.state.view") == "towers" and js("LRFTowersPage.now().job.day") == DAY, js("LRFTowersPage.now().job.day"))
    check("the page shows the plants the plan has, and changes nothing by it", shown() == planted() and hook("towers-plant").count() == 0, [shown(), planted()])
    page.wait_for_function("document.querySelector('.np-tower-pic').dataset.drawn === ''")
    check("it keeps inside its width", inside()); shot("page")

    # one variety: two a section, then fewer of another, planted together
    start, was, lots = key(), planted(), js("LRFTowersPage.now().lots.map(l => l.varietyId)")
    hook("tower-lot").nth(1).click(); page.locator('.np-tw-box [data-way="two"]').click()
    check("two a section halves a whole tower, and waits for the green key", shown()[lots[1]] * 2 == was[lots[1]] and key() == start, [shown(), was])
    shot("variety"); shut()
    hook("tower-lot").nth(2).click(); page.locator('.np-tw-box input').first.fill("20"); page.locator('.np-tw-box input').first.press("Enter")
    page.wait_for_function("k => LRFTowersPage.now().lots.find(l => l.varietyId === k).plants === 20", arg=lots[2]); shut()
    want = shown(); hook("towers-plant").click()
    check("the green key puts all of it in the plan", planted() == want and key() != start, [planted(), want])
    page.locator("#toast button").click(); page.wait_for_function("k => LRFApp.contentKey() === k", arg=start)
    check("and one Undo takes all of it back", planted() == was)

    # a change that waits, and the plan changed under it
    js("k => LRFTowersPage.setLot(k, { plants: 72 })", js("LRFTowersPage.now().lots[1].key"))
    js("() => { const p = LRFTowersPage.now().job.towers.at(-1).parts[0].p; LRFApp.commit('Taken out', [{ before: p, after: null }]); }")
    check("a change in the plan under a change that waits ends it, so that nothing newer is taken out", hook("towers-plant").count() == 0 and shown() == planted(), [shown(), planted()])
    js("LRFApp.undo()"); page.wait_for_function("k => LRFApp.contentKey() === k", arg=start)

    # the kind of tower, for every tower of its row
    first = js("LRFTowersPage.now().towers[0].id")
    js("id => LRFTowerSheets.tower(id)", first); page.locator('.np-tw-box [data-ports="44"]').click()
    page.locator('.np-tw-box .np-seg button').nth(1).click(); hook("tower-kind-save").click()
    check("eleven sections: every tower of the row holds 44", js("id => { const e = LRFApp.state.engine, g = e.bedOf(id).gardenId; return LRFTowerJob.towersOf(e).filter(t => t.bed.gardenId === g).every(t => t.total === 44); }", first))
    shut(); js("LRFApp.undo()"); page.wait_for_function("k => LRFApp.contentKey() === k", arg=start)

    # the maker's figure, beside the farm's own
    js("LRFTowerSheets.lot(LRFTowersPage.now().lots[0].key)")
    link = page.locator(".np-tw-maker a"); use = page.locator(".np-tw-maker button")
    check("the maker's figures name their source", link.count() == 1 and link.get_attribute("href").startswith("https://"))
    use.last.click(); page.wait_for_function("k => LRFApp.contentKey() !== k", arg=start)
    check("one press takes the maker's days, and they then stand as the farm's own", page.locator(".np-tw-maker button").count() == 0)
    shut(); js("LRFApp.undo()"); page.wait_for_function("k => LRFApp.contentKey() === k", arg=start)

    if PHONE:
        page.locator("#towersWrap .np-tw-foot button").click()
        at = js("LRFTowersPage.now().at.id"); sections = hook("tower-section")
        small = js("[...document.querySelectorAll('#towersWrap button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.width < 47.5 || r.height < 35.5); }).map(b => b.className)")
        check("everything pressed is large enough for a thumb", not small, small)
        sections.nth(4).click()
        check("a section pressed is planted down to there, on this phone only", page.locator('#towersWrap [data-state="in"]').count() == 5 and key() == start); shot("planting")
        page.clock.set_system_time("2027-04-17T12:00:00"); towers = js("LRFTowersPage.now().towers.length"); hook("tower-planted").click(); page.wait_for_function("id => LRFTowersPage.now().at && LRFTowersPage.now().at.id !== id", arg=at)
        check("the tower is recorded as planted, and the next one stands open", js("id => LRFApp.state.plan.plantings.filter(p => p.bedId === id && p.date === '%s').every(p => p.done && p.done.field)" % DAY, at) and js("LRFTowersPage.now().towers.length") == towers, js("LRFTowersPage.now().towers.length"))
        page.locator("#toast button").click(); page.wait_for_function("k => LRFApp.contentKey() === k", arg=start)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 900}, has_touch=PHONE, is_mobile=PHONE, service_workers="block")
    page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time=f"{DAY}T12:00:00"); page.set_default_timeout(20000)
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/"); page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    try: run(page)
    except Exception as e: failed.append(f"stopped: {str(e)[:700]}"); page.screenshot(path=str(shots / f"stopped-{WIDTH}.png"))
    check("no error on the page", not errors, errors); b.close()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed, "details": [], "errors": errors}))
sys.stdout.flush(); os._exit(1 if failed else 0)
