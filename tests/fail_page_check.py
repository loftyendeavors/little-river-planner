"""A planting fails (js/failpage.js), in a real browser on the made-up farm: 90 ft of summer squash lost on June 9, with two kitchens
counting on it. The day is chosen on the squash's own card, the bed gets a crop, one kitchen is told and the other becomes a job on Today.
One Undo takes all of it back, and leaving halfway keeps the failure and nothing else.
usage: python3 -I fail_page_check.py <app-dir> <shots-dir>     env: WIDTH=390
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
WIDTH = int(os.environ.get("WIDTH", "1440")); PHONE = WIDTH < 600
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok: failed.append(name)

# two kitchens have squash ordered for the last week of July
ORDERS = """() => {
  const A = LRFApp, p = A.state.plan.plantings.find(p => p.bedId === 'long-rows-5' && A.state.engine.crop(p.cropId).name === 'Summer squash');
  const order = (buyerId, buyer, amount) => ({ id: 'o-' + buyerId, buyerId, buyer, week: '2027-07-26', product: p.cropId + '|lb', cropId: p.cropId, name: 'Summer squash', unit: 'lb', thing: '', amount });
  A.commit('Made-up orders', [{ kind: 'own', key: 'buyerDemand', before: A.state.plan.lrfNext?.buyerDemand, after: [order('c-corner-bistro', 'Corner Bistro', 20), order('c-grocer', 'Main Street Grocer', 30)] }]);
  return p.id;
}"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = browser.new_context(viewport={"width": WIDTH, "height": 844}, has_touch=PHONE, permissions=[] if PHONE else ["clipboard-read", "clipboard-write"]).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time="2027-06-09T15:00:00Z")
    page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
    page.route("**/orders", lambda r: r.fulfill(status=503, content_type="application/json", body="{}"))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    js, hook = page.evaluate, lambda name: page.locator(f'[data-hook="{name}"]')
    squash = js(ORDERS)
    window = hook("fail-page")
    plan = lambda: js("id => { const A = LRFApp, p = A.state.engine.planting(id); return { failed: p.failed || null, bed: A.state.plan.plantings.filter(q => q.bedId === p.bedId && q.id !== id).map(q => A.state.engine.crop(q.cropId).name), all: A.state.plan.plantings.length, steps: A.state.undo.length }; }", squash)
    def shot(name):
        page.screenshot(path=str(shots / f"fail_{WIDTH}_{name}.png"))
        got = js("(() => { const d = document.querySelector('.np-fp'); return [d.scrollWidth, d.clientWidth, d.getBoundingClientRect().right, innerWidth]; })()")
        check(f"{name}: nothing runs off the page", got[0] <= got[1] + 1 and got[2] <= got[3] + 1, got)
    def lose():
        """The squash marked failed today, on its own card."""
        if PHONE:   # on the Map, from the menu of its bed's card
            js("id => { LRFApp.select(null); LRFApp.setView('map'); LRFMapPage.full(id); }", squash)
            page.locator('button[aria-label^="More"]:visible').last.click()
            page.get_by_text("Mark as failed…").last.click()
            hook("card-cal").wait_for()   # the menu opens the days by itself, a frame later
        else:
            js("id => { LRFApp.setView('timeline'); LRFApp.select(null); LRFApp.select({ type: 'planting', id }); LRFTimelineCard.more(); LRFCropCard.show('work'); }", squash)
            hook("card-fail").click()
        page.locator('[data-hook="card-cal-day"][data-day="2027-06-09"]').click()
        window.wait_for()
    before = plan()
    lose()
    shot("bed")
    first = hook("fail-choice").first
    check("the same crop again is offered first, with its amount and picking days", all(w in first.inner_text() for w in ("Summer Squash Again", "382 lb", "August 21 to October 4")), first.inner_text())
    hook("fail-more").click()
    shot("all")
    check("the bed can be left open", "Leave It Open" in hook("fail-choice").last.inner_text())
    page.locator('[data-hook="fail-choice"][data-crop="beet"]').click()
    check("the key says what would be planted", hook("fail-plant").inner_text() == "Plant Beets", hook("fail-plant").inner_text())
    hook("fail-choice").first.click()
    hook("fail-plant").click()
    shot("kitchens")
    words = hook("fail-words").input_value()
    check("the words say until when there is none, and when there is again", "any from July 13." in words and "again from August 21" in words, words)
    check("both kitchens stand with what they ordered", [t.split("\n")[:2] for t in page.locator("[data-kitchen]").all_inner_texts()] == [["Corner Bistro", "20 lb a week"], ["Main Street Grocer", "30 lb a week"]], page.locator("[data-kitchen]").all_inner_texts())
    # a browser with no messages of its own: the link is looked at, not followed
    js("() => addEventListener('click', e => { const a = e.target.closest('a[href^=sms]'); if (a) { window.texted = a.getAttribute('href'); e.preventDefault(); } })")
    hook("fail-tell").first.click()
    page.wait_for_function("document.querySelector('[data-hook=fail-tell]').dataset.look === 'quiet'")
    if PHONE: check("on a phone its messages open with the words", js("decodeURIComponent(texted)") == "sms:?&body=" + words, js("texted"))
    else: check("on a computer the words are copied", js("navigator.clipboard.readText()") == words)
    hook("fail-finish").click()
    page.wait_for_selector('[data-hook="fail-steps"]')
    shot("done")
    said = hook("fail-steps").inner_text()
    check("the end says the days of the new crop and who is still to be told", all(w in said for w in ("June 30", "Plant out", "August 21", "Tell Main Street Grocer")), said)
    after = plan()
    check("the new crop is in the bed and the kitchens are on the failure, in one step", after["bed"] == before["bed"] + ["Summer squash"] and [("told" in k) for k in after["failed"]["tell"]] == [True, False] and after["steps"] == before["steps"] + 1, after)
    hook("fail-done").click()
    window.wait_for(state="detached")

    # ── the job on Today ──
    js("LRFSowView.openPage('sow')")
    row = page.locator('[data-line^="tell|"][data-state="open"]')
    row.wait_for()
    page.screenshot(path=str(shots / f"fail_{WIDTH}_today.png"))
    check("Today has the kitchen that was not told", "Tell Main Street Grocer" in row.inner_text() and row.count() == 1, row.all_inner_texts())
    row.locator('[data-hook="tasks-house-open"]').click()
    check("its name opens the words again", hook("fail-words").input_value() == words)
    shot("later")
    page.keyboard.press("Escape")
    window.wait_for(state="detached")
    row.locator('[data-hook="tasks-house-tick"]').click()
    row.wait_for(state="detached")
    check("its ring marks it told", all("told" in k for k in plan()["failed"]["tell"]), plan()["failed"])
    js("LRFApp.undo()")

    # ── one Undo ──
    js("LRFApp.undo()")
    now = plan()
    check("one Undo takes back the failure, the new crop and the kitchens", now == before, now)

    # ── leaving halfway ──
    lose()
    page.keyboard.press("Escape")
    window.wait_for(state="detached")
    left = plan()
    check("leaving halfway keeps the failure and nothing else", left["failed"] and "tell" not in left["failed"] and left["all"] == before["all"] and left["steps"] == before["steps"] + 1, left)
    check("and its Undo is at hand", page.locator('.toast .toast-action:visible, [data-hook="card-undo"]:visible').count() > 0)

    # ── a tomato bed in House A, with the other beds still picked ──
    page.clock.set_fixed_time("2027-06-02T15:00:00Z")
    js("() => { while (LRFApp.state.undo.length) LRFApp.undo(); }")
    vine = js("""() => { const A = LRFApp, F = LRFForecast, E = LRFEngine, eng = A.state.engine, p = A.state.plan.plantings.find(p => p.bedId === 'house-a-3'), key = p.cropId + '|lb', sell = { use: 'commercial' };
      const out = E.create({ ...A.state.plan, plantings: A.state.plan.plantings.map(q => q.id === p.id ? LRFWeek.fail(q, '2027-06-02', 'x') : q) }, LRFLibrary), week = '2027-07-19', left = F.weekSupply(F.kept(out, { year: 2027, ...sell }), out, key, week, sell).available;
      const order = (week, amount) => ({ id: 'h-' + week, buyerId: 'c-corner-bistro', buyer: 'Corner Bistro', week, product: key, cropId: p.cropId, name: 'Tomatoes', unit: 'lb', thing: '', amount });
      A.commit('Made-up orders', [{ kind: 'own', key: 'buyerDemand', before: A.state.plan.lrfNext?.buyerDemand, after: [order(week, Math.ceil(left) + 2), order('2027-08-23', 1)] }]); return p.id; }""")
    was = js("() => JSON.stringify(LRFApp.state.plan)")
    js("id => { const x = LRFApp.markFailed(id, '2027-06-02'); LRFFailPage.open(id, x); }", vine); window.wait_for()
    shot("house")
    rows = hook("fail-choice").all_inner_texts()
    check("under a roof a choice is measured in weeks of picking, and the page says why", "18 weeks" in rows[0] and "23 weeks" in rows[1] and "Plants Bought In" in rows[1] and "no pounds a week" in window.inner_text(), rows[:2])
    hook("fail-choice").nth(1).click()
    hook("fail-plus").click()
    check("the day the plants arrive moves a week, with the weeks they are picked", "In the bed June 16" in hook("fail-choice").nth(1).inner_text() and "22 weeks" in hook("fail-choice").nth(1).inner_text(), hook("fail-choice").nth(1).inner_text())
    check("the keyboard stays on the key that was pressed", js("document.activeElement.dataset.hook") == "fail-plus")
    shot("house_plants")
    check("the key says that plants are bought", hook("fail-plant").inner_text() == "Buy Tomato Plants", hook("fail-plant").inner_text())
    hook("fail-plant").click()
    shot("house_kitchens")
    says = hook("fail-words").input_value()
    check("the kitchen hears only the week that comes up short", "From July 19 to July 25 we’ll have less" in says and "After that you should get your full amount." in says, says)
    hook("fail-finish").click(); page.wait_for_selector('[data-hook="fail-steps"]')
    shot("house_done")
    check("the end says to order the plants and when they go in", all(w in hook("fail-steps").inner_text() for w in ("Order the plants", "June 16", "Plant in", "Tell Corner Bistro")), hook("fail-steps").inner_text())
    check("they are saved as plants bought in, with no sowing", js("() => { const e = LRFApp.state.engine, p = LRFApp.state.plan.plantings.at(-1), r = e.calc(p); return [p.bedId, p.date, r.boughtIn, !!r.sow]; }") == ["house-a-3", "2027-06-16", True, False])
    hook("fail-undo").click(); window.wait_for(state="detached")
    check("one Undo takes back all of it", js("() => JSON.stringify(LRFApp.state.plan)") == was)

    # ── the whole house lost but for one bed failing last: what goes in it again is all there is ──
    js("""() => { const A = LRFApp, p = A.state.plan.plantings.find(p => p.bedId === 'house-a-3'), mine = A.state.plan.plantings.filter(q => q.cropId === p.cropId && q.id !== p.id);
      A.commit('Only one bed left', mine.map(q => ({ before: q, after: null })));
      const order = (week, buyerId, buyer, amount) => ({ id: 'n-' + week, buyerId, buyer, week, product: p.cropId + '|lb', cropId: p.cropId, name: 'Tomatoes', unit: 'lb', thing: '', amount });
      A.commit('Made-up orders', [{ kind: 'own', key: 'buyerDemand', before: A.state.plan.lrfNext?.buyerDemand, after: [order('2027-07-12', 'c-corner-bistro', 'Corner Bistro', 5), order('2027-10-04', 'c-grocer', 'Main Street Grocer', 1)] }]); }""")
    js("id => { const x = LRFApp.markFailed(id, '2027-06-02'); LRFFailPage.open(id, x); }", vine); window.wait_for()
    plan_of = lambda id: js("id => LRFApp.state.engine.planting(id).failed", id)
    told = lambda: [t.split("\n")[0] for t in page.locator("[data-kitchen]").all_inner_texts()]
    leave = lambda: (window.locator("header button").first.click(), page.wait_for_selector('.np-fp[data-page="bed"]'))
    pick = lambda n: (hook("fail-choice").nth(n).click(), hook("fail-plant").click(), page.wait_for_selector('.np-fp[data-page="kitchens"]'))
    pick(0)
    own = hook("fail-words").input_value()
    check("only the kitchen that goes short before the same crop is picked again is told, and until when", told() == ["Corner Bistro"] and "should pick again from" in own and "none from" not in own, [told(), own])
    hook("fail-words").fill("Sorry, no tomatoes until late summer.")
    leave(); pick(1)
    check("another choice has words of its own", "planting more" in hook("fail-words").input_value(), hook("fail-words").input_value())
    leave(); pick(0)
    check("the first choice picked again has the grower's words back", hook("fail-words").input_value() == "Sorry, no tomatoes until late summer.", hook("fail-words").input_value())
    faces = lambda: hook("fail-tell").all_inner_texts()
    heard = lambda: page.locator('[data-hook="fail-tell"][data-look="quiet"]').count()
    hook("fail-tell").first.click(); page.wait_for_function("() => document.querySelector('[data-hook=\"fail-tell\"][data-look=\"quiet\"]')")
    leave()
    if hook("fail-more").count(): hook("fail-more").click()
    pick(hook("fail-choice").count() - 1)
    check("a bed left open tells both", told() == ["Corner Bistro", "Main Street Grocer"], told())
    check("a kitchen told of another choice has to hear what is said now", heard() == 0, faces())
    leave(); pick(0)
    check("and stays told where the words are the ones it heard", heard() == 1, faces())
    leave(); page.keyboard.press("Escape"); window.wait_for(state="detached")
    js("""id => { const A = LRFApp; A.undo(); A.commit('One order', [{ kind: 'own', key: 'buyerDemand', before: A.state.plan.lrfNext.buyerDemand, after: A.state.plan.lrfNext.buyerDemand.slice(1) }]);
      const x = A.markFailed(id, '2027-06-02'); LRFFailPage.open(id, x); }""", vine); window.wait_for()
    hook("fail-plant").click(); page.wait_for_selector('.np-fp[data-page="done"]')
    check("with every kitchen served in time by the new crop, nobody is asked about", "Tell" not in hook("fail-steps").inner_text() and "tell" not in plan_of(vine), [hook("fail-steps").inner_text(), plan_of(vine)])
    hook("fail-done").click(); window.wait_for(state="detached")
    browser.close()
if errors: check("no page error", False, errors[:4])
print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12]}, default=str))
sys.stdout.flush(); os._exit(1 if failed else 0)
