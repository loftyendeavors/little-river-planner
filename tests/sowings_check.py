"""Successions, planned from a crop (js/sowingspage.js), in a real browser on the made-up farm, on a pretended December 30: the weeks a crop runs
out filled and undone, a sowing planned already moved, taken out and brought back, a crop that is not in the plan sown in half a bed, and the ways to
the older page.
usage: python3 -I sowings_check.py <app-dir> <shots-dir>     env: WIDTH=1440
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
    hook = lambda name: page.locator(f'#sowingsWrap [data-hook="{name}"]')
    key = lambda: js("LRFApp.contentKey()")
    changed = lambda k: page.wait_for_function("k => LRFApp.contentKey() !== k", arg=k)
    back_at = lambda k: page.wait_for_function("k => LRFApp.contentKey() === k", arg=k)
    # what is on screen is the answer to the last press
    ready = lambda: page.wait_for_function("() => { const n = LRFSowingsPage.now(); return !n.late && document.querySelector('.np-cs-one[aria-busy=\"false\"]'); }", timeout=30000)
    said = lambda: page.locator(".np-cs-one").inner_text()
    fits = lambda: js("[...document.querySelectorAll('#sowingsWrap, .np-cs-list, .np-cs-one')].every(e => e.scrollWidth <= e.clientWidth + 1)")
    def to(crop):
        if PHONE and page.locator(".np-cs-back").count(): page.locator(".np-cs-back").click()
        if not page.locator(f'.np-cs-crop[data-crop="{crop}"]').count(): hook("cs-all").click()
        page.locator(f'.np-cs-crop[data-crop="{crop}"]').click(); ready()
    # the weeks of the asked-for gap that have some to pick once the plan is as it stands: read from the plan, not from the page
    PICKED = """([id, from, to]) => { const A = LRFApp, of = LRFCropSowings.read(A.state.engine, { year: A.planYear(), today: A.today() }), c = of.crop(id), d = LRFEngine.d2s;
        return of.weeks.map((w, k) => [d(w.start), d(w.end), c.have[k]]).filter(([a, z]) => z >= from && a <= to).map(x => x[2] > 0); }"""

    start = key()
    js("LRFSowView.openPage('sowings')"); page.wait_for_selector(".np-cs-crop")
    # the day each sowing is due is worked out a crop at a time, and the list is then in that order
    page.wait_for_function("() => { const l = [...document.querySelectorAll('.np-cs-crop')].filter(b => b.innerText.includes('none ')); return l.length && l.every(b => /Sow /.test(b.innerText)); }", timeout=60000)
    crops = js("(() => { const A = LRFApp; return LRFCropSowings.read(A.state.engine, { year: A.planYear(), today: A.today() }).crops().map(c => ({ id: c.id, gaps: c.gaps, kinds: Object.keys(c.kinds) })); })()")
    lacking = [c for c in crops if c["gaps"]]
    listed = js("[...document.querySelectorAll('.np-cs-crop')].filter(b => b.innerText.includes('none ')).map(b => b.dataset.crop)")
    check("every crop that runs out is in the list, and opening the page changes nothing", len(lacking) > 3 and sorted(listed) == sorted(c["id"] for c in lacking) and key() == start, [listed, len(lacking)])
    check("the list keeps inside its width", fits()); page.screenshot(path=str(shots / f"list-{WIDTH}.png"))

    # the weeks with none, filled in beds
    crop = next(c for c in lacking if c["kinds"] == ["bed"]); gap = crop["gaps"][0]; to(crop["id"])
    p = js("(() => { const { p } = LRFSowingsPage.now(); return { n: p.sowings.length, open: p.open, beds: p.sowings.map(s => s.beds[0]) }; })()")
    check("the card offers sowings for the weeks with none, and nothing is planned yet", p["n"] > 0 and hook("cs-row").count() == p["n"] and key() == start, p)
    check("the card keeps inside its width", fits()); page.screenshot(path=str(shots / f"gap-{WIDTH}.png"))
    before = js(PICKED, [crop["id"], gap["from"], gap["to"]]); count = js("LRFApp.state.plan.plantings.length")
    hook("cs-add").click(); changed(start); after = js(PICKED, [crop["id"], gap["from"], gap["to"]])
    check("added: as many plantings as it said, and the weeks it said have some to pick", js("LRFApp.state.plan.plantings.length") == count + p["n"] and not any(before) and after.count(False) == p["open"], [before, after, p])
    hook("cs-undo").click(); back_at(start); ready(); check("undone in one step, with the crop still open", js("LRFSowingsPage.now().crop.id") == crop["id"] and hook("cs-add").count() == 1)

    hook("cs-add").click(); changed(start); js("LRFApp.undo()"); back_at(start); ready(); check("undone elsewhere in the planner, the sowings are not told of as added, and are proposed again", hook("cs-add").count() == 1)
    # the weeks are widened into weeks that have some, and the plan is changed elsewhere while they are asked for
    head = lambda: page.locator(".np-cs-one h2").inner_text(); none = head(); hook("cs-when").click(); page.get_by_role("button", name="Less: First Week").click(); ready()
    check("weeks that have some to pick are not called empty", head() != none and "Nothing" in none and "Nothing" not in head(), [none, head()])
    page.get_by_role("button", name="More: First Week").click(); ready(); hook("cs-when").click(); check("and the weeks with none are again", head() == none, head())
    js("""() => { const A = LRFApp, { p } = LRFSowingsPage.now(); A.commit('planted elsewhere', p.sowings.flatMap(s => s.list.map(x => ({ before: null, after: { ...x.p, run: undefined } }))), { unchecked: true }); }"""); ready()
    check("filled from elsewhere, they are not called empty any more", head() != none, head()); js("LRFApp.undo()"); back_at(start); to(crop["id"])

    # one more of them, one left out, one put in another garden
    page.get_by_role("button", name="More: Sowings").click(); ready(); more = js("LRFSowingsPage.now().p.n"); check("one more sowing is worked out", more == p["n"] + 1, more)
    hook("cs-row").first.click(); had = hook("cs-row").count(); hook("cs-leave").click(); ready(); check("one left out leaves the others", hook("cs-row").count() == had - 1, had)
    hook("cs-where").click(); names = js("LRFSowingsPage.now().p.sowings.map(s => LRFApp.state.engine.bedOf(s.beds[0]).gardenId)")
    page.locator(f'#sowingsWrap [data-hook="cs-opt"][data-set="{names[0]}"]').click(); ready()
    check("a garden left out gives no bed", names[0] not in js("LRFSowingsPage.now().p.sowings.map(s => LRFApp.state.engine.bedOf(s.beds[0]).gardenId)"), names)
    check("and nothing is planned by looking", key() == start)

    # a sowing in the plan, on a crop with no break
    whole = next(c for c in crops if not c["gaps"] and "bed" in c["kinds"] and js("id => { const A = LRFApp; return LRFCropSowings.read(A.state.engine, { year: A.planYear(), today: A.today() }).next(id).length > 1; }", c["id"]))
    to(whole["id"]); hook("cs-row").first.click(); ids = js("LRFSowingsPage.now().ui.kept"); day = lambda: js("id => LRFApp.state.engine.planting(id)?.date", ids); was, steps = day(), js("LRFApp.state.undo.length")
    page.get_by_role("button", name="More: Day").click(); changed(start); one = day(); page.get_by_role("button", name="More: Day").click(); page.wait_for_function("([id, d]) => LRFApp.state.engine.planting(id).date !== d", arg=[ids, one])
    check("a sowing moves two days later, as one step", js("([a, b]) => LRFEngine.dayDiff(LRFEngine.s2d(b), LRFEngine.s2d(a))", [was, day()]) == 2 and js("LRFApp.state.undo.length") == steps + 1, [was, one, day()])
    hook("cs-undo").click(); back_at(start); check("and stands again where it stood", day() == was)
    hook("cs-out").click(); changed(start); check("taken out, it leaves the plan", day() is None); hook("cs-undo").click(); back_at(start); check("and comes back", day() == was)
    page.screenshot(path=str(shots / f"kept-{WIDTH}.png"))

    # a crop that is not in the plan, two sowings of half a bed
    if PHONE: page.locator(".np-cs-back").click()
    if not hook("cs-new").count(): hook("cs-all").click()
    hook("cs-new").click(); page.wait_for_selector('.np-cs-crop[data-crop="arugula"], [data-hook="cs-all"]')
    if not page.locator('.np-cs-crop[data-crop="arugula"]').count(): hook("cs-all").click()
    others = js("(() => { const A = LRFApp; return LRFCropSowings.read(A.state.engine, { year: A.planYear(), today: A.today() }).others().map(c => c.id); })()"); listed = js("[...document.querySelectorAll('.np-cs-crop')].map(b => b.dataset.crop)")
    check("the list turned to the crops that are not in the plan has every one that could be picked, and none of the plan", sorted(listed) == sorted(others) and not set(others) & {c["id"] for c in crops} and key() == start, [listed, others]); check("that list keeps inside its width", fits())
    page.locator('.np-cs-crop[data-crop="arugula"]').click(); ready(); n = lambda: js("LRFSowingsPage.now().p.sowings.length")
    check("one opens on one sowing, with the seed it takes", n() == 1 and "seeds" in hook("cs-seed").inner_text(), hook("cs-seed").all_inner_texts())
    page.get_by_role("button", name="More: Sowings").click(); ready(); whole = js("LRFSowingsPage.now().p.units"); hook("cs-ft").click(); page.wait_for_selector('#sowingsWrap [data-hook="cs-len"]')
    check("the lengths open on the whole bed, within the card", hook("cs-len").first.get_attribute("aria-pressed") == "true" and fits()); page.screenshot(path=str(shots / f"length-{WIDTH}.png"))
    half = int(hook("cs-len").nth(1).get_attribute("data-set")); hook("cs-len").nth(1).click(); ready(); units = js("LRFSowingsPage.now().p.units"); check("half of each bed gives half, from as many sowings", n() == 2 and abs(units - whole / 2) < 0.01, [whole, units, n()])
    check("and nothing is planned by choosing a length", key() == start); planted = js("LRFApp.state.plan.plantings.length"); hook("cs-add").click(); changed(start)
    put = js("LRFApp.state.plan.plantings.filter(p => p.cropId === 'arugula').map(p => p.ft)"); check("added, each stands in half of its bed", put == [half, half] and js("LRFApp.state.plan.plantings.length") == planted + 2, put); page.screenshot(path=str(shots / f"new-{WIDTH}.png"))
    hook("cs-undo").click(); back_at(start); ready(); check("undone, what was asked for it stands again", js("LRFSowingsPage.now().ui.ask.ft") == half and n() == 2)
    if PHONE:
        page.go_back(); page.wait_for_selector(".np-cs-list"); check("the phone's Back goes from it to its own list", page.locator('.np-cs-crop[data-crop="arugula"]').count() == 1)
        page.go_back(); page.wait_for_selector('#sowingsWrap [data-hook="cs-new"]'); check("and from there to the crops of the plan", js("LRFApp.state.view") == "sowings" and js("LRFSowingsPage.list()") == "")
    else:
        hook("cs-planned").click(); check("and the key over the list leads back to the crops of the plan", js("LRFSowingsPage.list()") == "" and hook("cs-planned").count() == 0)

    # a crop sown once: its only sowing taken out, and brought back from what is said of it
    once = js("""() => { const A = LRFApp, c = LRFCropSowings.read(A.state.engine, { year: A.planYear(), today: A.today() }).crops().find(c => !c.gaps.length && c.kinds.bed && c.list.length > 1 && !c.list.some(x => x.p.done)), keep = c.list[0].p.id;
      A.commit('one sowing left', A.state.plan.plantings.filter(p => p.cropId === c.id && p.id !== keep).map(before => ({ before, after: null })), { unchecked: true }); return c.id; }"""); left = key(); to(once)
    check("a crop sown once opens on its one sowing", hook("cs-row").count() == 1, once); hook("cs-row").first.click(); hook("cs-out").click(); changed(left)
    check("its last sowing taken out, the crop leaves the list and nothing is said of its figures", js("LRFSowingsPage.now().crop?.id") != once and "checked yet" not in page.locator("#sowingsWrap").inner_text() and js("LRFSowingsPage.list()") == "")
    page.locator(".toast button, .np-toast button, [data-hook='toast'] button").first.click(); back_at(left); check("and Undo is there to bring it back", js("id => LRFApp.state.plan.plantings.some(p => p.cropId === id)", once)); js("LRFApp.undo()"); back_at(start)

    # a crop somebody added by its name alone, whose figures are then looked at
    js("""() => { const A = LRFApp, was = A.seenEngine, mint = { id: 'c_mint', name: 'Mint', method: 'TP', plantingMaterial: 'seed', inRow: 12, rowSp: 12, gh: 4, tray: 72, spc: 1, dtm: 60, hw: 21, yBasis: 'plant', yield: 1, baseUnit: 'each', mk: 0.9, price: 2 };
      const of = y => LRFEngine.create({ ...A.state.plan, crops: [...A.state.plan.crops, { ...mint, yield: y }] }, A.state.engine.lib), seen = { 1: of(1), 3: of(3) }; let y = 1; A.seenEngine = () => seen[y]; window.looked = () => { y = 3; LRFSowingsPage.draw(); }; window.asBefore = () => { A.seenEngine = was; LRFSowingsPage.draw(); }; }""")
    js("LRFSowingsPage.open({ cropId: 'c_mint' })"); page.wait_for_selector('#sowingsWrap [data-hook="cs-anyway"]'); check("a crop nobody has looked at shows no day and no amount", hook("cs-add").count() == 0 and "Sow " not in said(), said())
    js("looked()"); ready(); check("once its figures are looked at it has both", hook("cs-add").count() == 1 and hook("cs-anyway").count() == 0, said()); js("asBefore()"); hook("cs-planned").click()

    # towers: the day's towers planted once more, where their crop is made to run out
    js("""() => { const A = LRFApp, e = A.state.engine, tower = p => e.spaceKind(e.bedOf(p.bedId)) === 'tower', id = A.state.plan.plantings.find(p => tower(p) && e.crop(p.cropId).id === 'lettuce_head').cropId;
      A.commit('no lettuce for some weeks', A.state.plan.plantings.filter(p => p.cropId === id && (!tower(p) || (p.date >= '2027-05-20' && p.date <= '2027-07-01'))).map(before => ({ before, after: null })), { unchecked: true }); }""")
    bare = key(); to("lettuce_head"); t = js("(() => { const { p, ui } = LRFSowingsPage.now(); return { kind: ui.ask?.kind, n: p?.sowings.length, all: p?.sowings.reduce((n, s) => n + s.beds.length, 0) }; })()"); count = js("LRFApp.state.plan.plantings.length")
    check("a crop of the towers is offered towers", t["kind"] == "tower" and t["n"] > 0, t); check("and keeps inside its width", fits()); page.screenshot(path=str(shots / f"towers-{WIDTH}.png"))
    hook("cs-add").click(); changed(bare); check("the towers go in", js("LRFApp.state.plan.plantings.length") >= count + t["all"], [count, t]); hook("cs-undo").click(); back_at(bare)

    if PHONE:
        ready(); page.go_back(); page.wait_for_function("() => document.querySelector('.np-cs-list')"); check("the phone's Back goes from a crop to the list", js("LRFApp.state.view") == "sowings")
        check("the ways to the older page, which no phone shows, are not offered", hook("cs-other").count() == 0)
    else:
        hook("cs-other").click(); check("the other ways to plan open", js("LRFApp.state.view") == "succession")
        page.locator('[data-hook="succ-from-crop"]').click(); check("and lead back", js("LRFApp.state.view") == "sowings")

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
