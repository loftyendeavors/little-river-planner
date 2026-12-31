"""The browser's Back and Forward inside the planner (js/back.js), pressed as a grower does, on a laptop and on a phone.

Back goes to the page before and never out of the planner while there is one; a garden, a card, a tab and a house are steps of their own;
what was shut by hand is not opened by Back; a window over the page is closed first; and figures that wait for Save are asked about.
usage: python3 -I back_check.py <app-dir>
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import go, on_phone

results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok: failed.append(name); print("failed:", name, detail, file=sys.stderr)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
HOME = f"http://127.0.0.1:{server.server_address[1]}/index.html"

VIEW = "LRFApp.state.view"
GARDEN = "(LRFMapPage.acts() && LRFMapPage.acts().garden.now || { garden: {} }).garden.id || null"
CARD = "!!(LRFMapPage.acts() && LRFMapPage.acts().face())"
STANDS = "LRFMapPage.lay() && document.querySelector('#mapPage').hasAttribute('data-ready') && !!LRFMapPage.acts()"

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    def opened(**size):
        page = browser.new_context(**size).new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
        page.goto("about:blank")
        page.goto(HOME)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate("Promise.race([LRFPanels.settled(), new Promise(r => setTimeout(r, 5000))])")
        return page
    def until(page, words, name):
        """Waits for the page to stand so, and says where it stands if it never does."""
        try:
            page.wait_for_function(words, timeout=8000)
            check(name, True)
        except Exception:
            check(name, False, page.evaluate(f"({{ url: location.href, view: window.LRFApp && {VIEW}, garden: window.LRFApp && {GARDEN}, card: window.LRFApp && {CARD}, state: history.state }})") )
    # evaluated and not page.go_back(), which waits for a page to load
    back, forward = (lambda page: page.evaluate("history.back()")), (lambda page: page.evaluate("history.forward()"))
    at = lambda view: f"{VIEW} === '{view}'"
    rested = lambda page: page.wait_for_function("new Promise(r => setTimeout(() => r(true), 60))")

    page = opened(viewport={"width": 1480, "height": 900})
    first = page.evaluate(VIEW)
    go(page, "timeline"); rested(page); go(page, "trays"); rested(page)
    back(page); until(page, at("timeline"), "Back goes to the page before")
    back(page); until(page, at(first), "and to the one before that")
    forward(page); until(page, at("timeline"), "Forward goes on again")

    go(page, "map"); page.wait_for_function(STANDS); rested(page)
    bed = "south-field-3"
    page.evaluate("LRFMapPage.garden('g-south-field')")
    page.wait_for_function("(LRFMapPage.acts().garden.now || {}).ok")   # a bed is not pressed until its garden stands
    page.keyboard.press("Shift"); rested(page)
    room = page.evaluate(GARDEN)
    page.click(f'.np-map button[data-bed="{bed}"]:visible'); page.wait_for_function(CARD); rested(page)
    back(page); until(page, f"!{CARD} && {GARDEN} === '{room}'", "Back closes a bed's card and leaves its garden open")
    back(page); until(page, f"{at('map')} && {GARDEN} === null", "and then the garden, on the same Map")
    back(page); until(page, at("timeline"), "and then the page before the Map")
    forward(page); page.wait_for_function(at("map")); forward(page)
    until(page, f"{GARDEN} === '{room}'", "Forward opens the garden again"); rested(page)
    go(page, "trays"); rested(page); go(page, "timeline"); rested(page)
    for step in ("trays", "map"):
        back(page); page.wait_for_function(at(step)); rested(page)
    back(page); page.wait_for_function(f"{GARDEN} === null"); rested(page)
    forward(page); page.wait_for_function("(LRFMapPage.acts().garden.now || {}).ok"); page.keyboard.press("Shift"); rested(page)
    forward(page); page.wait_for_function(at("trays")); forward(page)
    until(page, at("timeline"), "and what came after it is still there to go forward to")
    back(page); page.wait_for_function(at("trays")); rested(page); back(page); page.wait_for_function(f"{GARDEN} === '{room}'"); rested(page)
    page.click(f'.np-map button[data-bed="{bed}"]:visible'); page.wait_for_function(CARD); rested(page)
    go(page, "trays"); rested(page); back(page); page.wait_for_function(at("map")); rested(page); back(page); page.wait_for_function(f"!{CARD} || {GARDEN} === null"); rested(page)
    forward(page); rested(page)
    if page.evaluate(VIEW) == "map": forward(page)
    until(page, at("trays"), "a card that is not opened again does not stand in the way of Forward")
    back(page); page.wait_for_function(f"{GARDEN} === '{room}'"); rested(page)
    if page.evaluate(CARD): page.keyboard.press("Escape"); page.wait_for_function(f"!{CARD}"); rested(page)
    page.evaluate("LRFMapPage.acts().settings()"); page.wait_for_selector(".np-garden-set input"); page.keyboard.press("Shift"); rested(page)
    page.locator(".np-garden-set input").first.fill("Another name"); page.wait_for_function("LRFMapPage.acts().waits()")
    back(page); until(page, "!!document.querySelector('dialog[open]') && LRFMapPage.acts().waits()", "a garden's settings that wait for Save are asked about, and kept until the answer")
    page.click("dialog[open] button:not(.danger):not(.primary)"); rested(page)
    check("and stay as typed when the grower stays", page.evaluate("LRFMapPage.acts().waits()"))
    back(page); page.click("dialog[open] .btn.primary"); until(page, "!LRFMapPage.acts().waits() && LRFMapPage.acts().mode() !== 'garden'", "and are put away when they are let go"); rested(page)
    page.keyboard.press("Escape"); page.wait_for_function(f"{GARDEN} === null"); rested(page)
    back(page); until(page, at("timeline"), "a garden the grower has shut is not opened by Back")

    go(page, "trays"); rested(page); page.evaluate("LRFTraysView.setTab('week')"); page.keyboard.press("Shift"); rested(page)
    page.click('.np-head [data-page="benches"]:visible'); rested(page)
    back(page); until(page, f"{at('trays')} && LRFTraysView.tab() === 'week'", "a tab of the Nursery is a step of its own")

    go(page, "assume"); rested(page)
    page.evaluate("() => { const dialog = document.createElement('dialog'); dialog.id = 'over'; document.body.append(dialog); dialog.showModal(); }")
    back(page); until(page, f"{at('assume')} && !document.getElementById('over').open", "a window over the page is what Back closes")
    rested(page)
    page.evaluate("LRFCropView.open('farm')"); rested(page)
    box = page.locator('[data-key="farm|harden"]')
    box.fill("9"); box.press("Tab"); rested(page)
    back(page); until(page, f"{at('assume')} && !!document.querySelector('#cdLeave[open]')", "figures that wait for Save are asked about, and the page stays")
    page.click('[data-hook="cd-leave-stay"]'); rested(page)
    back(page); page.wait_for_selector('#cdLeave[open]'); page.click('[data-hook="cd-leave-go"]')
    until(page, at("trays"), "and once they are let go the page before is opened")
    page.context.close()

    phone = opened(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    phone.wait_for_function(at("sow"))
    phone.click('#phoneBar [data-place="map"]'); phone.wait_for_function(STANDS); rested(phone)
    phone.click('#phoneBar [data-place="harvest"]'); rested(phone)
    back(phone); until(phone, at("map"), "on a phone Back goes to the page before")
    back(phone); until(phone, at("sow"), "and to Today")
    phone.locator('[data-act="open"]:visible').first.click(); phone.wait_for_function("!!LRFSowView.where().open"); rested(phone)
    back(phone); until(phone, f"{at('sow')} && !LRFSowView.where().open", "a job's card on a phone is closed by Back")
    phone.evaluate("const t = LRFSowView.standing().find(t => t.state === 'open' && t.items().length); LRFApp.recordWork(t.items(), { date: LRFApp.today(), follow: false, unchecked: true });"); phone.locator('[data-hook="tasks-done-open"]').click(); phone.locator('[data-hook="done-photo"]').first.click(); phone.wait_for_function("!!LRFSowView.where().open"); rested(phone)
    back(phone); until(phone, "LRFSowView.where().done && !LRFSowView.where().open", "Back closes the record of a job done, over the day's photos")
    back(phone); until(phone, f"{at('sow')} && !LRFSowView.where().done", "and the next Back leaves the photos for the day's jobs")
    phone.evaluate("LRFTowersPage.open()"); phone.wait_for_selector('.np-tw-line:visible'); rested(phone)
    phone.locator('.np-tw-line:visible').first.click(); phone.wait_for_function("LRFTowersPage.inTower()"); rested(phone)
    back(phone); until(phone, f"{at('towers')} && !LRFTowersPage.inTower()", "a tower on a phone goes back to the list of them")
    phone.context.close()

    for size, where in (({"viewport": {"width": 1480, "height": 900}}, "on a computer"), ({"viewport": {"width": 390, "height": 844}, "has_touch": True, "is_mobile": True}, "on a phone")):
        water = opened(**size)
        water.evaluate("document.body.classList.contains('phone') ? LRFSowView.openWater() : LRFApp.setView('water')"); rested(water)
        water.locator('#waterView :is([aria-label="Water"], [aria-label="Water page"]) button:visible', has_text="Feed").click(); rested(water)
        water.evaluate("LRFDosatronView.open('recipes'); LRFWaterView.render()"); water.keyboard.press("Shift")   # the made-up farm has no Dosatron, so no key to them
        behind = "!!document.querySelector('#waterView .dv-pages') && LRFDosatronView.showing() === 'recipes'"
        water.wait_for_function(behind); rested(water)
        tanks = f"{at('water')} && LRFDosatronView.showing() === 'feed' && !document.querySelector('#waterView .dv-pages')"
        back(water); until(water, tanks, f"Back goes from the recipes to the tanks {where}"); rested(water)
        forward(water); until(water, behind, f"and Forward to the recipes {where}")
        water.context.close()
    browser.close()

check("no page error", not errors, errors[:3])
print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]]}))
