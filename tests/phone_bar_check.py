"""The phone's bar at the foot, More, and the line where trouble with saving stands (js/phonebar.js, #1302), pressed as a grower does.

usage: python3 -I phone_bar_check.py <app-dir>
"""
import functools, http.server, json, os, re, sys, threading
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
  const keys = [...document.querySelectorAll('.np-top .np-key, #pageDrawer button, #morePage button, #saveLine button, #phoneBar > button')].filter(seen), name = e => e.dataset.hook || e.textContent;
  return { places: [...document.querySelectorAll('#phoneBar > [data-place]')].filter(seen).map(b => b.textContent + (b.dataset.pending ? ' ' + b.dataset.pending : '')), on: [...document.querySelectorAll('#phoneBar > [aria-current]')].map(b => b.textContent),
    pages: [...document.querySelectorAll('#pageDrawer button')].filter(seen).map(b => b.textContent), view: LRFApp.state.view, more: !document.getElementById('morePage').hidden,
    said: seen(said) && box(said).left >= 0 && box(said).right <= innerWidth && box(said).bottom <= box(document.getElementById('phoneBar')).top && said.scrollWidth <= said.clientWidth ? said.textContent : '',
    small: keys.filter(e => !e.disabled && (box(e).width < 48 || box(e).height < 48)).map(name), off: keys.filter(e => box(e).left < 0 || box(e).right > innerWidth).map(name), side: document.documentElement.scrollWidth > screen.width }; })()"""
# the page's own top: how far it stands from the edges of the screen, the page's name, and whether its last key is Scout's
TOP = """(() => { const head = [...document.querySelectorAll('.np-top, .np-map > .np-head')].find(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.work:has(~ #morePage:not([hidden]))') );
  if (!head) return null; const seen = [...head.querySelectorAll('button, h1')].filter(e => e.getClientRects().length), box = e => e.getBoundingClientRect(), last = seen.sort((a, b) => box(a).right - box(b).right).at(-1);
  return { left: Math.min(...seen.map(e => box(e).left)), top: Math.min(...seen.filter(e => e.matches('.np-key')).map(e => box(e).top)), right: innerWidth - box(last).right, scout: !!last.querySelector('svg') && /Scout/.test(last.getAttribute('aria-label') || ''), name: seen.sort((a, b) => box(a).left - box(b).left)[0].textContent }; })()"""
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
            page.wait_for_function("() => document.getElementById('phoneBar').getAnimations({ subtree: true }).every(a => a.playState === 'finished')")   # the drawer has come up: until then its keys are drawn smaller
            page.wait_for_timeout(150)
            return page.evaluate(FRAME)
        def press(place):
            page.click(f'#phoneBar [data-place="{place}"]')
            return frame()
        at = f"{width} wide: "
        page.evaluate("() => { LRFApp.setFeature('climate', true); LRFApp.setFeature('water', true); }")
        places = ["Today", "Map", *([] if width < 344 else ["Nursery"]), "Houses", "Field"]   # on the narrowest phones seven keys are under 48 wide: the Nursery stands under More
        first = frame()
        waits = first["places"][-1].replace("More", "").strip()
        page.evaluate(ORDERS)
        full = frame()
        check(at + "a phone opens on Today, and the bar has a place for what the farm has, with what waits counted",
              first["on"] == ["Today"] and first["places"][:-1] == [*places, "Harvest"] and waits.isdigit() and full["places"] == [*places, "Harvest 3", f"More {waits}"], [first, full])
        seen = {"today": full, "map": press("map"), "houses": press("houses")}
        page.click('#pageDrawer [data-page="water"]'); seen["water"] = frame()
        seen["field"] = press("field"); page.click('#pageDrawer [data-page="equipment"] >> visible=true'); seen["equipment"] = frame()
        seen["harvest"] = press("harvest"); page.click('#pageDrawer [data-page="orders"]'); seen["orders"] = frame(); seen["more"] = press("more")
        check(at + "each place opens its page in one press, Houses has Climate, Water, Equipment and Pests beside each other and Field opens on Water with Fields before it, and Harvest opens on the harvest sheet with Orders beside it",
              [seen[k]["view"] for k in ("map", "houses", "water", "field", "equipment", "harvest", "orders")] == ["map", "climate", "water", "water", "equipment", "pick", "orders"] and [seen[k]["on"] for k in ("map", "houses", "water", "field", "equipment", "harvest", "orders", "more")] == [["Map"], ["Houses"], ["Houses"], ["Field"], ["Field"], ["Harvest"], ["Harvest"], ["More"]]
              and seen["houses"]["pages"] == seen["water"]["pages"] == ["Climate", "Water", "Equipment", "Pests"] and seen["field"]["pages"] == seen["equipment"]["pages"] == ["Fields", "Water", "Equipment"] and seen["harvest"]["pages"] == seen["orders"]["pages"] == ["Pick", "Orders"] and seen["today"]["pages"] == [] and seen["more"]["more"], seen)
        back = press("harvest")   # from More: the page that was left
        check(at + "from More the page before it is one press away, as it was", back["view"] == "orders" and not back["more"] and back["on"] == ["Harvest"], back)
        check(at + "what is pressed is at least 48 by 48, and nothing runs off the side", all(not s["small"] and not s["off"] and not s["side"] for s in seen.values()), {k: [s["small"], s["off"], s["side"]] for k, s in seen.items()})
        tops = {}
        for name, way in (("Today", '#phoneBar [data-place="today"]'), ("Map", '#phoneBar [data-place="map"]'), ("Climate", '#phoneBar [data-place="houses"]'), ("Water", '#phoneBar [data-place="field"]'), ("Fields", '#pageDrawer [data-page="fields"] >> visible=true'), ("Harvest", '#phoneBar [data-place="harvest"]'), ("More", '#phoneBar [data-place="more"]'), ("Nursery", '[data-hook="more-nursery"]' if width < 344 else '#phoneBar [data-place="nursery"]')):
            page.click(way); page.wait_for_timeout(300)
            tops[name] = page.evaluate(TOP)
        def leads(name, says):   # Today and the Map lead with their day, and the Map's name stands under it: out of season its day is months from today
            if name == "Today": return says.startswith(("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"))
            if name == "Map": return re.match(r"(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}Map\b", says) is not None
            return says.startswith({"Climate": "Houses"}.get(name, name))
        check(at + "every page's top stands 16 from each edge, with its name or its day at the left and Scout last", all(t and t["left"] == t["top"] == t["right"] == 16 and t["scout"] and leads(n, t["name"]) for n, t in tops.items()), tops)

        # the Forecast: the crops with weeks of none lead, then every crop with its season; it scrolls, and a crop with no bed for its weeks says why
        more(page, "more-forecast"); page.wait_for_selector(".np-fc-sow, .np-fc-why", timeout=60000)
        fc = page.evaluate("""() => { const F = LRFForecast, m = LRFHarvestView.model('commercial'), $$ = s => [...document.querySelectorAll('#hvWrap ' + s)], host = document.getElementById('harvestView'); host.scrollTop = 1e6;
          return { worth: document.querySelector('[data-hook="fc-worth"]').textContent.split(' ')[0], want: '$' + Math.round(m.rows.reduce((n, r) => n + r.worth, 0)).toLocaleString('en-US'), crops: $$('[data-hook="fc-crop-line"]').length, all: m.rows.filter(r => r.total > 0).length, short: $$('[data-hook="fc-short"]').length,
            last: $$('[data-hook="fc-crop-line"]').at(-1).getBoundingClientRect().bottom <= document.getElementById('phoneBar').getBoundingClientRect().top, side: document.documentElement.scrollWidth > innerWidth || host.scrollWidth > host.clientWidth }; }""")
        check(at + "the Forecast has the season's revenue, the crops with weeks of none and every crop, and scrolls to the last", fc["worth"] == fc["want"] and fc["crops"] == fc["all"] > 20 and fc["short"] > 2 and fc["last"] and not fc["side"], fc)
        page.locator('[data-hook="fc-short"]:has(.np-fc-why)').first.click()
        check(at + "a crop no open bed can fill says why, with the way to plan it and to leave the weeks empty", page.locator('[data-hook="fc-gap-why"]').is_visible() and page.locator('[data-hook="fc-gap-hide"]').is_visible())
        page.click('[data-hook="fc-gap-plan"]'); page.wait_for_function("LRFMapPage.acts().mode() === 'succession'", timeout=10000)
        check(at + "a press on it opens the succession on the phone's own Map", page.evaluate("document.body.classList.contains('phone')"))
        press("harvest"); page.click('#pageDrawer [data-page="orders"]')

        # the Timeline, from More: a garden at a time, a planting's own card, and the full card in the full planner
        more(page, "more-timeline"); tl = frame()
        page.locator(".np-tl-group button:not(.np-tl-shut)").first.click(); page.wait_for_timeout(300)
        page.locator('[data-hook="tl-planting"]').first.click(); page.wait_for_timeout(300)
        short = page.locator('[data-hook="tl-card-pick"]').is_visible()
        page.click('[data-hook="tl-card-more"]'); page.wait_for_timeout(300)
        check(at + "More opens the Timeline over the bar, a planting says when it is picked, and everything about it opens in the full planner",
              tl["view"] == "timeline" and tl["on"] == ["More"] and not tl["small"] and not tl["off"] and not tl["side"] and short and not page.evaluate("document.body.classList.contains('phone')"), [tl, short])
        page.click("#phoneBack"); press("harvest")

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
        check(at + "saved, it says nothing there, and More has the line and the way to the farm's page", not any(quiet.values()) and page.locator("[data-hook=more-farm] small").inner_text() == "Saved · cloud 5:12 PM", quiet)
        page.click("[data-hook=more-farm]")
        farm = frame(); keys = page.locator("#syncBtn").is_visible()
        page.click("#farmView .np-top button"); back = frame()
        check(at + "the farm's page opens from there inside the screen, still under More, and its own key goes back", farm["view"] == "farm" and keys and farm["on"] == ["More"] and not farm["side"] and back["more"], [farm, back])
        before = "Weeks left empty"
        page.evaluate("label => LRFApp.commit(label, [{ kind: 'own', key: 'gapsHidden', before: {}, after: { 'beet|lb|2027-08-02': '2027-08-29' } }], { unchecked: true })", before); press("today"); press("more")
        page.click("[data-hook=more-undo]"); undone = page.evaluate("(LRFApp.state.redo.at(-1) || {}).label"); page.click("[data-hook=more-redo]")
        check(at + "the last change is undone, and made again, from More", undone == before == page.evaluate("LRFApp.state.undo.at(-1).label"), [before, undone])
        press("more"); page.click("#morePage .np-top .np-crest"); card = page.locator("#pcard").is_visible(); page.click("#pclose")
        check(at + "Scout opens from More", card)

        # a garden's job on Water, with its own keys at the foot
        page.evaluate("LRFUI.hideToast()")
        press("field"); page.click("#pageDrawer [data-page=water]")
        page.locator("button", has_text="Write down a watering").locator("visible=true").first.click()
        page.locator(".np-w-garden[data-show=pick] button:has(b)").locator("visible=true").first.click()
        page.locator("[data-hook=gw-save]").wait_for(); open_there = page.locator("#pageDrawer").is_visible()
        page.click("[data-hook=gw-save]"); page.locator(".np-w-garden[data-show=got]").wait_for()
        # measured with nothing to say about the save and with its line over the bar, in one breath: the plan's own save goes on meanwhile and is given its words back
        clear, said = page.evaluate("""async () => {
          const state = document.getElementById('saveState'), own = [[...state.childNodes], state.dataset.state], seen = [], wide = document.createElement('style');
          wide.textContent = '#waterWeek * { letter-spacing: 1px !important; }';   // a phone whose letters are wider has the same rows of keys
          document.head.append(wide);
          for (const [words, quiet] of [['Saved', true], ['Saved · cloud waiting', false]]) {
            state.replaceChildren(words); state.dataset.state = 'saved';
            await new Promise(done => queueMicrotask(done));
            const say = document.getElementById('toast'), key = document.querySelector('#waterWeek .np-w-foot .np-key');
            seen.push([say.classList.contains('show') && state.hidden === quiet, say.getBoundingClientRect().bottom, key.getBoundingClientRect().top]);
          }
          state.replaceChildren(...own[0]); state.dataset.state = own[1];
          wide.remove();
          return seen;
        }""")
        check(at + "the drawer is shut while a watering is written down, and the message after it leaves the page's keys free, also while the save has something to say", not open_there and page.locator("#pageDrawer").is_visible() and all(shown and foot <= key for shown, foot, key in (clear, said)), [open_there, clear, said])

        # the whole planner and back; and a farm without houses, water and orders
        # the change made above is saved in its own time, and what that save says would take the place of the words put in here
        page.wait_for_function("!['pending', 'saving'].includes(document.getElementById('saveState').dataset.state)")
        full_planner(page); page.evaluate(SAY, ["Save failed · click to retry", "error"]); page.wait_for_timeout(150)
        whole = page.evaluate("({ bar: document.getElementById('phoneBar').getClientRects().length, words: !!document.querySelector('.np-acts > #saveState:not([hidden])') })")
        page.click("#phoneBack"); home = frame()
        check(at + "the full planner has the save's words in its own bar, and Phone comes back", whole == {"bar": 0, "words": True} and home["on"] == ["Today"] and home["said"] == "Save failed · click to retry", [whole, home])
        page.evaluate("() => { LRFApp.sync = () => null; LRFApp.emit('sync'); LRFApp.setFeature('climate', false); LRFApp.setFeature('water', false); }")
        bare = frame()
        check(at + "with houses, water and orders off the bar closes up", bare["places"] == [*places[:-2], "Harvest", f"More {waits}"], bare["places"])
        page.context.close()
    browser.close()
check("no error was written", not errors, errors[:5])
print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12]}, default=str))
sys.stdout.flush(); os._exit(1 if failed else 0)
