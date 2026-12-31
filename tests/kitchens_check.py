"""Kitchens (js/kitchenspage.js), in a real browser on the made-up farm: what four made-up kitchens ask for, and the answers.

Only the farm's connection and the chef service stand in; the asks are read, answered and saved by the planner's own code. A kitchen is
answered with one key, a card is opened and its weeks changed, and the note is read before it goes. No kitchen is told before Send, and
one note that could not be sent leaves the answers waiting. Forecast, Orders and Loose ends lead here. A kitchen's own page (js/kitchenpage.js)
is made, changed, told by a note and turned off, with only one of its two writes going through once.
usage: python3 -I kitchens_check.py <app-dir> <shots-dir>     env: WIDTH=390
"""
import functools, http.server, json, os, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import press_page
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
WIDTH = int(os.environ.get("WIDTH", "1707")); PHONE = WIDTH < 600
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok: failed.append(name)
def finish():
    if errors: check("no page error", False, errors[:4])
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)

LISTS = {
    "marsh": ("Marsh Table", ["Basil · 10 lb a week · Jun – Aug", "Fennel · Jun – Jul", "Cherry tomato · 10 lb a week · Jul – Sep", "Cilantro · 20 bunches a week · Jun – Aug", "Carrots · 20 bunches a week · Jul – Aug", "Beets · 15 bunches a week · Jul – Aug", "Husk cherries · 5 pints a week"], "We open May 20. Carrots with their tops on, please."),
    "guest": ("Guest Kitchen", ["Lettuce · 120 heads a week · Jun – Jul", "Parsley · 20 bunches a week · Jul – Sep", "Radishes · 20 bunches a week · Jun – Jul"], "Could we have more lettuce in June and July?"),
    "harbor": ("Harbor Café", ["Zinnia · 100 stems a week · Jul – Sep", "Potatoes · 30 lb a week · Jul – Aug"], ""),
    "ferry": ("Ferry Landing", [], ""),
}
def note(lines, words):
    return "\n".join([f"Season planning · {len(lines)} crops", *lines, *([f"“{words}”"] if words else [])])
INBOX = {"batches": [], "choices": [{"restaurant": {"id": "guest", "name": "Guest Kitchen"}, "year": 2027, "at": "2027-01-03T10:00:00Z", "items": [{"name": "Arugula", "answer": "yes", "varieties": []}]}],
         "conversations": [{"restaurant": {"id": k, "name": n}, "year": 2027, "notes": [{"id": "n-" + k, "side": "chef", "planning": True, "at": "2027-01-04T10:00:00Z", "text": note(lines, words)}]} for k, (n, lines, words) in LISTS.items() if lines]}
PAGES = [{"account": k, "year": "2027", "paused": k == "guest"} for k in LISTS if k != "ferry"]
# The farm's connection and the chef service stand in; every reading, answer and saving is the planner's own.
JOIN = """([inbox, pages, people]) => {
  const A = LRFApp, L = LRFChefLinks, base = location.origin + '/';
  Object.assign(window, { inboxNow: inbox, told: [], breaks: '' });
  A.linkService = () => ({ base, key: 'made-up' });
  A.sync = () => ({ chefOrigin: () => base, ordersEnabled: () => true, chefBase: () => 'plan-1', run: async () => {} });
  A.syncInfo = () => ({ configured: true });
  L.owner = () => true; L.available = () => true; L.waiting = () => ''; L.schedule = () => {};
  L.inbox = async () => ({ ...structuredClone(inboxNow), signature: JSON.stringify(inboxNow), valid: () => true });
  window.links = Object.fromEntries(pages.map(x => [x.account, { ...x, setup: { mode: 'live', kinds: ['veg', 'micro'], hidden: [] } }]));
  window.saves = [];
  L.pages = async () => structuredClone(Object.values(links));
  L.manage = async buyer => window.breaks === 'cloud' ? Promise.reject(Object.assign(new Error('Finish Cloud sync, then try again.'), { code: 'setup' })) : ({ ...(links[buyer.id] ? { url: base + 'r/' + 'x'.repeat(43), setup: structuredClone(links[buyer.id].setup), paused: links[buyer.id].paused } : {}),
    save: async setup => {
      await window.wait;
      if (window.breaks) throw new Error(window.breaks);
      saves.push({ to: buyer.id, setup, share: LRFApp.state.plan.customers.find(c => c.id === buyer.id).share });
      links[buyer.id] = { account: buyer.id, year: '2027', paused: false, setup };
    },
    withdraw: async () => { delete links[buyer.id]; }, reply: async (text, id) => {
    if (window.breaks) throw new Error(window.breaks);
    told.push({ to: buyer.id, text, id });
    const talk = inboxNow.conversations.find(c => c.restaurant.id === buyer.id);
    talk.notes.push({ id, side: 'farm', at: '2027-01-12T15:00:00Z', text });
    return { notes: talk.notes };
  } });
  A.commit('Made-up kitchens', people.map(([id, name]) => ({ kind: 'customer', before: null, after: { id, name, kind: 'wholesale', share: 0, prices: {} } })));
  A.emit('sync');
}"""
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = browser.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 842}, has_touch=PHONE).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time="2027-01-12T15:00:00Z")
    page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
    page.route("**/orders", lambda r: r.fulfill(status=503, content_type="application/json", body="{}"))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFKitchensPage")
    check("a farm with no chef links has no Kitchens page", page.evaluate("document.querySelector('[data-view-btn=kitchens]').hidden"))
    page.evaluate(JOIN, [INBOX, PAGES, [[k, v[0]] for k, v in LISTS.items()]])
    if PHONE: page.evaluate("LRFSowView.openPage('pick')")
    press_page(page, "kitchens")
    page.wait_for_selector('[data-hook="kt-ask"]')
    js = page.evaluate
    row = lambda k: page.locator(f'#ktWrap [data-kitchen="{k}"]')
    ask = lambda k, crop: row(k).locator(f'[data-hook="kt-ask"][data-crop="{crop}"]' if crop else '[data-hook="kt-ask"][data-ask*="/word/"]')   # '' is what the farm doesn't grow
    head = lambda k: row(k).locator("header").first.inner_text()
    saved = lambda: js("LRFApp.state.plan.lrfNext.kitchenAnswers || {}")
    def shot(name): page.screenshot(path=str(shots / f"kitchens_{WIDTH}_{name}.png"))
    def fits(name):
        got = js("(() => { const v = document.getElementById('kitchensView'), o = v.querySelector('.np-kt-open')?.getBoundingClientRect(); return [v.scrollWidth, v.clientWidth, o ? [o.left, o.right, o.top, o.bottom] : null]; })()")
        check(f"{name}: nothing runs off the page", got[0] <= got[1] + 1 and (not got[2] or (got[2][0] >= -1 and got[2][1] <= WIDTH + 1)), got)
    shot("board"); fits("the board")
    check("each kitchen stands with what it asks, and one with no page says so", js("[...document.querySelectorAll('#ktWrap [data-kitchen]')].map(r => [r.dataset.kitchen, r.querySelectorAll('[data-hook=kt-ask]').length])") [:4 - 1] == [[k, len(v[1])] for k, v in LISTS.items() if v[1]] and "No page yet" in head("ferry"), js("[...document.querySelectorAll('#ktWrap [data-kitchen]')].map(r => [r.dataset.kitchen, r.querySelectorAll('[data-hook=kt-ask]').length])"))
    check("what is to answer is counted, and a crop the farm doesn't grow can only be declined", "7 to answer" in head("marsh") and ask("marsh", "").locator('[data-hook="kt-answer"]').inner_text().strip().lower() == "decline", head("marsh"))
    parts = js("[...document.querySelectorAll('[data-kitchen=marsh] [data-hook=kt-ask]')].map(a => { const w = [...a.querySelectorAll('u')].map(u => u.dataset.is).filter(x => x !== 'off'); return w.length ? w.filter(x => x === 'have').length / w.length : -1; })")
    check("what the farm can fill comes first", parts == sorted(parts, reverse=True), parts)

    if not PHONE:
        js("LRFApp.setView('harvest')"); page.wait_for_selector('[data-hook="fc-asked-by"]')
        shot("forecast")
        page.locator('[data-hook="fc-asked-by"][data-kitchen="marsh"]').first.click()
        check("on the Forecast, a crop with weeks to fill that a kitchen asked for leads to that kitchen", js("LRFApp.state.view") == "kitchens" and row("marsh").is_visible())

    # ── a card ──
    crop = js("(() => { const a = [...document.querySelectorAll('[data-kitchen=marsh] [data-hook=kt-ask]')].find(a => a.querySelector('u[data-is=short]') && a.querySelector('u[data-is=have]')); return a && a.dataset.crop; })()")
    ask("marsh", crop).locator('[data-hook="kt-face"]').click()
    box = page.locator('[data-hook="kt-open"]'); box.wait_for()
    shot("open"); fits("a card opened")
    if PHONE:   # the smallest phone: the weeks, the amount and the three keys keep to the sheet
        page.set_viewport_size({"width": 320, "height": 640})
        inside = box.evaluate("o => [o, o.querySelector('.np-kt-days')].map(x => [x.scrollWidth, x.clientWidth])")   # the weeks scroll in a box of their own
        check("on the smallest phone nothing in an opened card runs off its side", all(a <= b for a, b in inside), inside)
        page.set_viewport_size({"width": WIDTH, "height": 844})
    short, held = (js(f"document.querySelectorAll('[data-hook=kt-week]{q}').length") for q in ("[data-short]", '[aria-pressed="true"]'))
    check("opened, the weeks it is short in are left out", short > 0 and held > 0 and js("!document.querySelector('[data-hook=kt-week][data-short][aria-pressed=\"true\"]')"), [crop, short, held])
    box.locator('[data-hook="kt-week"][aria-pressed="true"]').first.click()
    check("a week pressed is left out", js("document.querySelectorAll('[data-hook=kt-week][aria-pressed=\"true\"]').length") == held - 1 and str(held - 1) in box.locator('[data-hook="kt-approve"]').inner_text())
    box.locator("input").fill("0.5"); box.locator("input").press("Tab")
    check("another amount takes its weeks anew, those it is enough for", js("document.querySelectorAll('[data-hook=kt-week][aria-pressed=\"true\"]').length") >= held)
    box.locator('[data-hook="kt-approve"]').click()
    got = next(iter(saved().values()), {})
    check("approved, the answer is saved with that amount for each week, and no kitchen is told", got.get("answer") == "yes" and set(got["weeks"].values()) == {0.5} and "told" not in got and js("told.length") == 0, got)
    check("it can be undone like any change", js("(LRFApp.undo(), Object.keys(LRFApp.state.plan.lrfNext.kitchenAnswers || {}).length)") == 0)

    # ── one key for a kitchen, and the note ──
    row("marsh").locator('[data-hook="kt-all"]').click()
    n = len(saved())
    check("one key says yes to every week there is, and leaves the crop not grown to answer", n >= 4 and "husk" not in json.dumps(saved()).lower() and "to answer" in head("marsh"), [n, head("marsh")])
    ask("marsh", "").locator('[data-hook="kt-answer"]').click()
    row("marsh").locator('[data-hook="kt-ready"]').click()
    tell = page.locator('[data-hook="kt-tell"]'); tell.wait_for()
    shot("tell"); fits("the words that go")
    words = tell.locator("p").first.inner_text()
    check("the note says each answer before it goes", "Basil: yes" in words and "No husk cherries" in words and js("told.length") == 0, words)
    js("window.breaks = 'no'")
    tell.locator('[data-hook="kt-send"]').click(); page.wait_for_selector('[data-hook="kt-tell"] [role="alert"]')
    check("a note that could not be sent leaves the answers waiting", not any("told" in a for a in saved().values()) and row("marsh").locator('[data-hook="kt-ready"]').count() == 1)
    js("(() => { const L = LRFChefLinks; window.kept = L.manage; L.manage = () => new Promise((_, no) => { window.refuse = () => no(new Error('no')); }); })()")
    tell.locator('[data-hook="kt-send"]').click(); js("LRFApp.setView('today')"); js("refuse()")
    page.wait_for_function("[...document.querySelectorAll('[role=status], [role=alert], .toast, #toast')].some(t => /Not sent to Marsh Table/.test(t.textContent))")
    check("a note refused after its page was left is said all the same", True)
    js("LRFChefLinks.manage = window.kept; LRFSowView.openPage('kitchens')")
    row("marsh").locator('[data-hook="kt-ready"]').click(); tell.wait_for()
    js("window.breaks = ''")
    tell.locator('[data-hook="kt-send"]').click(); page.wait_for_function("!document.querySelector('[data-hook=kt-tell]')")
    check("sent once, as it was read, and every answer is marked with the day", js("told.length") == 1 and js("told[0].text") == words and js("told[0].to") == "marsh" and all(a.get("told") == "2027-01-12" for a in saved().values()), [js("told"), saved()])
    check("nothing is left to send", row("marsh").locator('[data-hook="kt-ready"]').count() == 0)

    # ── a note that arrived, though the planner never heard ──
    row("harbor").locator('[data-hook="kt-all"]').click()
    js("""() => { const L = LRFChefLinks, manage = L.manage;
      L.manage = async buyer => { const link = await manage(buyer); return { ...link, reply: async (...a) => { await link.reply(...a); throw new Error('lost'); } }; }; }""")
    row("harbor").locator('[data-hook="kt-ready"]').click(); page.locator('[data-hook="kt-send"]').click()
    page.wait_for_selector('[data-hook="kt-tell"] [role="alert"]')
    js("LRFKitchensPage.load(true)")
    page.wait_for_function("!document.querySelector('[data-kitchen=harbor] [data-hook=kt-ready]')")
    check("a note that did arrive is not sent again: its answers are marked when the links are read", js("told.length") == 2 and all(a.get("told") for k, a in saved().items() if "/harbor/" in k))

    # ── what a kitchen would use, and the keyboard ──
    row("guest").locator('[data-hook="kt-use"]').click()
    check("what it would use is a preference to read", "Arugula" in page.locator('[data-hook="kt-uses"]').inner_text())
    page.locator('[data-hook="kt-uses"]').press("Escape")
    check("Escape closes it and gives the keyboard back", page.locator('[data-hook="kt-uses"]').count() == 0 and js("document.activeElement.dataset.at") == "use/guest")
    shot("answered")

    # ── the ways here ──
    loose = js("LRFPanels.looseEnds().find(r => r.key === 'kitchens')?.n")
    check("Loose ends counts the kitchens still waiting", loose == 1, loose)
    if not PHONE:
        page.locator('#pageDrawer [data-page="stock"]').click()
        page.wait_for_function("LRFApp.state.view === 'orders' && document.querySelector('#pageDrawer [data-page=stock][aria-current]')")
        check("Inventory opens on its own page", True)

    # ── a kitchen's own page ──
    js("LRFSowView.openPage('kitchens')")
    share = lambda k: js(f"LRFApp.state.plan.customers.find(c => c.id === '{k}').share")
    main = page.locator('[data-hook="kt-main"]')
    crops = lambda: js("[...document.querySelectorAll('[data-hook=kt-crop]:not([data-off])')].map(x => x.dataset.crop)")
    row("ferry").locator('[data-hook="kt-make"]').click(); page.wait_for_selector('[data-hook="kt-crop"]')
    seen = crops()
    check("a kitchen with no page opens on Season Planning, with every crop planned", len(seen) > 20 and page.locator('[data-at="mode/planned"]').get_attribute("aria-pressed") == "true" and page.locator('[data-hook="kt-share"]').count() == 0, len(seen))
    page.locator('[data-at="mode/live"]').click()
    check("on Live Harvest with no share it would see nothing, so no page can be made", crops() == [] and main.is_disabled() and "nothing" in page.locator('[data-hook="kt-says"]').inner_text())
    box = page.locator("#ktShare"); box.fill("10"); box.press("Tab")
    small = page.evaluate("[...document.querySelectorAll('[data-hook=kt-crop]:not([data-off]) small')].map(x => x.textContent).join('|')")
    check("a share fills its sheet, and nothing is saved before the key", len(crops()) > 10 and share("ferry") == 0 and js("saves.length") == 0, [len(crops()), share("ferry")])
    box.fill("40"); box.press("Tab")
    check("a larger share shows larger amounts", page.evaluate("[...document.querySelectorAll('[data-hook=kt-crop]:not([data-off]) small')].map(x => x.textContent).join('|')") != small)
    shot("own"); fits("a kitchen's own page")
    # what is on screen is the sheet the kitchen is sent
    same = js("""() => { const d = { mode: 'live', kinds: ['veg', 'micro'], hidden: [] }, A = LRFApp, plan = { ...A.state.plan, customers: A.state.plan.customers.map(c => (c.id === 'ferry' ? { ...c, share: 40 } : c)) };
      const out = LRFChefLinks.buildSheet(plan, A.state.engine, 'ferry', undefined, d);
      return [new Set([...out.crops, ...(out.trays?.mixes || [])].map(c => c.id.split('_').length ? c.name : '')).size, document.querySelectorAll('[data-hook=kt-crop]:not([data-off])').length]; }""")
    check("it shows as many crops as the sheet the kitchen would be sent", abs(same[0] - same[1]) <= 1, same)
    first, many = js("""() => { const list = LRFChefLinks.catalog(LRFApp.state.plan, LRFApp.state.engine, LRFForecast.kept(LRFApp.state.engine, { use: 'commercial' }), 'planned'), on = [...document.querySelectorAll('[data-hook=kt-crop]:not([data-off])')].map(x => x.dataset.crop);
      return [on[0], list.find(c => on.slice(1).includes(c.id) && c.varieties.length > 1).id]; }""")
    card = lambda c: page.locator(f'[data-hook="kt-crop"][data-crop="{c}"]')
    card(first).locator('[data-hook="kt-show"]').first.click()
    check("a crop switched off is not seen", first not in crops())
    card(many).locator('[data-hook="kt-crop-open"]').click()
    page.wait_for_selector('[data-hook="kt-varieties"]'); fits("a crop opened")
    page.locator('[data-hook="kt-varieties"] [data-hook="kt-show"]').first.click()
    page.keyboard.press("Escape")
    check("Escape closes the crop and gives the keyboard back to it", page.locator('[data-hook="kt-varieties"]').count() == 0 and js("document.activeElement.dataset.at") == f"crop/{many}")
    main.click(); page.wait_for_selector('[data-hook="kt-link"]')
    made = js("saves[0]")
    check("one key keeps the share in the plan and the choices with the page, then offers the link", js("saves.length") == 1 and made["to"] == "ferry" and made["share"] == 40 and share("ferry") == 40 and made["setup"]["mode"] == "live" and first in made["setup"]["hidden"] and len(made["setup"]["hidden"]) == 2, made)
    page.wait_for_function("!document.querySelector('[data-hook=kt-copy]').disabled"); fits("the link")
    page.locator('[data-hook="kt-link"]').press("Escape")

    # the share goes through and the page does not
    js("window.breaks = 'no'")
    box = page.locator("#ktShare"); box.fill("50"); box.press("Tab")
    page.locator("#ktWrap .np-kt-kind[data-kind=flower]").click()
    main.click(); page.wait_for_selector('[data-hook="kt-changes"]'); fits("what changes"); shot("changes")
    changes = page.locator('[data-hook="kt-changes"] li').all_inner_texts()
    page.locator('[data-hook="kt-update"]').click(); page.wait_for_selector('[data-hook="kt-changes"] [role="alert"]')
    said = page.locator('[data-hook="kt-changes"] [role="alert"]').inner_text()
    left = page.locator('[data-hook="kt-changes"] li').all_inner_texts()
    check("where only the share went through it says so, and the rest is still to save", len(changes) == 2 and "share is saved" in said and share("ferry") == 50 and len(left) == 1 and "Flowers" in left[0], [changes, said, left])
    js("(() => { const c = LRFApp.state.plan.customers.find(x => x.id === 'ferry'); LRFApp.commit('Elsewhere', [{ kind: 'customer', before: c, after: { ...c, share: 35 } }]); })()")
    left = page.locator('[data-hook="kt-changes"] li').all_inner_texts()
    check("a share already saved is not held on to: one set elsewhere since then stands", len(left) == 1 and "Flowers" in left[0], left)
    js("window.breaks = ''; links.ferry.setup = { mode: 'planned', kinds: ['veg'], hidden: [] }")
    page.locator('[data-hook="kt-update"]').click(); page.wait_for_function("/somewhere else/.test(document.querySelector('#ktWrap [role=alert]')?.textContent || '')")
    check("a page changed on another device is not written over unseen", js("saves.length") == 1)
    page.locator('[data-hook="kt-update"]').click(); page.wait_for_function("!document.querySelector('[data-hook=kt-changes]')")
    check("seen, it is saved, with the share set elsewhere", js("saves.length") == 2 and share("ferry") == 35 and js("saves[1].share") == 35, share("ferry"))
    check("and what the other device chose stays, with this one's change on it", js("[saves[1].setup.mode, ...saves[1].setup.kinds].join()") == "planned,veg,flower", js("saves[1]"))
    page.locator('[data-at="mode/live"]').click()

    # the plan can't reach the cloud: the share is kept, and is said to be
    js("window.breaks = 'cloud'")
    box = page.locator("#ktShare"); box.fill("55"); box.press("Tab")
    main.click(); page.locator('[data-hook="kt-update"]').click(); page.wait_for_selector('[data-hook="kt-changes"] [role="alert"]')
    said = page.locator('[data-hook="kt-changes"] [role="alert"]').inner_text()
    check("with no cloud connection it says that only the share is saved, and why", "share is saved" in said and "Cloud sync" in said and share("ferry") == 55, said)

    # what is turned while a save is on its way stays to be saved
    js("window.breaks = ''; void (window.wait = new Promise(go => { window.go = go; }))")
    page.locator('[data-hook="kt-update"]').click(); page.wait_for_function("/Updating/.test(document.querySelector('[data-hook=kt-update]')?.textContent || '')")
    js("document.querySelector('#ktWrap .np-kt-kind[data-kind=micro]').click()"); js("window.go()")
    page.wait_for_function("saves.length === 3 && !document.querySelector('[data-hook=kt-changes]')")
    check("a change made while a save is on its way is not lost, and is not said to be saved", not js("saves[2].setup.kinds.includes('micro')") and "1 change" in main.inner_text().lower(), main.inner_text())
    main.click(); page.locator('[data-hook="kt-update"]').click(); page.wait_for_function("saves.length === 4 && !document.querySelector('[data-hook=kt-changes]')")
    js("window.breaks = 'cloud'")
    box = page.locator("#ktShare"); box.fill("60"); box.press("Tab")
    main.click(); page.locator('[data-hook="kt-update"]').click(); page.wait_for_selector('[data-hook="kt-says"]')
    check("a share alone is kept, and their page is said to follow", "share is saved" in page.locator('[data-hook="kt-says"]').inner_text() and share("ferry") == 60)
    js("window.breaks = ''")

    # another device sets the share while a change here is not saved
    page.locator("#ktWrap .np-kt-kind[data-kind=micro]").click()
    js("(() => { const c = LRFApp.state.plan.customers.find(x => x.id === 'ferry'); LRFApp.commit('Elsewhere', [{ kind: 'customer', before: c, after: { ...c, share: 45 } }]); })()")
    main.click(); page.locator('[data-hook="kt-update"]').click(); page.wait_for_function("saves.length === 5 && !document.querySelector('[data-hook=kt-changes]')")
    check("a share set on another device is not written back by a change made here", share("ferry") == 45 and js("saves[4].share") == 45, share("ferry"))

    # a share of nothing: there is no page to show for it, and it is saved all the same
    box = page.locator("#ktShare"); box.fill("0"); box.press("Tab")
    main.click(); page.wait_for_selector('[data-hook="kt-changes"]'); fits("a share taken away")
    page.locator('[data-hook="kt-share-only"]').click(); page.wait_for_function("!document.querySelector('[data-hook=kt-changes]')")
    check("a kitchen's share can be taken away while its page is on", share("ferry") == 0 and js("saves.length") == 5, [share("ferry"), js("saves.length")])
    js("LRFApp.undo()")

    # notes: a refused one keeps its words and its name
    if PHONE: page.locator("#ktWrap .np-tabs button").last.click()
    js("window.breaks = 'cloud'")
    words = page.locator('[data-hook="kt-note"]'); words.fill("Welcome!"); page.locator('[data-hook="kt-note-send"]').click()
    page.wait_for_selector('#ktWrap .np-kt-talk [role="alert"]')
    check("a note stopped by the cloud connection says so beside it", "Cloud sync" in page.locator('#ktWrap .np-kt-talk [role="alert"]').inner_text())
    js("window.breaks = 'no'"); page.locator('[data-hook="kt-note-send"]').click()
    page.wait_for_function("/could not be sent/.test(document.querySelector('#ktWrap .np-kt-talk [role=alert]')?.textContent || '')")
    page.wait_for_selector('#ktWrap .np-kt-talk [role="alert"]')
    js("""window.breaks = ''; inboxNow.conversations.push({ restaurant: { id: 'ferry', name: 'Ferry Landing' }, year: 2027, notes: [] })""")
    check("a note that could not be sent keeps its words", words.input_value() == "Welcome!")
    page.locator('[data-hook="kt-note-send"]').click(); page.wait_for_selector("#ktWrap .np-kt-talk [role=log] p[data-you]")
    check("sent, though its answer was lost on the way, it stands among the notes and the box is empty", "Welcome!" in page.locator("#ktWrap [role=log]").inner_text() and words.input_value() == "")
    if PHONE: page.locator("#ktWrap .np-tabs button").first.click()

    # turned off, only after it has asked
    main.click(); page.wait_for_function("document.querySelector('[data-hook=kt-off]')")
    page.locator('[data-hook="kt-off"]').click(); page.wait_for_selector('[data-hook="kt-turn-off"]')
    check("turning a page off asks first", js("!!links.ferry"))
    page.locator('[data-hook="kt-off-yes"]').click(); page.wait_for_function("!links.ferry && !document.querySelector('[data-hook=kt-turn-off]')")
    page.go_back(); page.wait_for_selector('[data-hook="kt-kitchen"]')
    check("Back leads to the board, where it has no page again", "No page yet" in head("ferry"), head("ferry"))
    page.locator('[data-hook="kt-new"]').click(); page.locator('[data-hook="kt-fresh"] input').fill("marsh table"); page.locator('[data-hook="kt-next"]').click()
    check("a second kitchen by the same name is refused", page.locator('[data-hook="kt-fresh"] [role="alert"]').count() == 1)
    page.locator('[data-hook="kt-fresh"] input').fill("Tide Room"); fits("New kitchen"); page.locator('[data-hook="kt-next"]').click()
    page.wait_for_selector('[data-hook="kt-crop"]')
    check("a new kitchen leads on to its own page", "Tide Room" in page.locator("#ktWrap h1").inner_text() and js("LRFApp.state.plan.customers.some(c => c.name === 'Tide Room' && c.share === 0)"))
    # with no page, the share is saved on its own: some kitchens never have one.
    tide = lambda: js("LRFApp.state.plan.customers.find(c => c.name === 'Tide Room').share")
    page.locator('[data-at="mode/live"]').click()
    before = js("saves.length")
    page.locator("#ktShare").fill("15"); page.locator("#ktShare").press("Tab"); shot("share-only"); fits("a share with no page")
    page.locator('[data-hook="kt-share-only"]').click()
    check("a kitchen with no page keeps a share, and no page is made", tide() == 15 and js("saves.length") == before and page.locator('[data-hook="kt-share-only"]').count() == 0, tide())
    page.locator("#ktShare").fill("0"); page.locator("#ktShare").press("Tab"); main.click()
    check("and its share can be taken away again, with no page a second press away", tide() == 0 and js("saves.length") == before and main.is_disabled(), [tide(), main.inner_text()])

    # ── a crop promised two weeks ahead: what a kitchen wants later is neither short nor approved with the rest ──
    js("LRFApp.commit('Promise', [{ kind: 'settings', before: LRFApp.state.plan.settings, after: LRFPromise.put(LRFApp.state.plan.settings, 'parsley|bunch', 2) }], { unchecked: true })")
    js("LRFKitchenPage.close()"); page.wait_for_selector('[data-hook="kt-ask"][data-crop="parsley"]')
    marks = js("[...document.querySelectorAll('[data-hook=kt-ask][data-crop=parsley] u')].map(u => u.dataset.is).filter(x => x !== 'off')")
    check("weeks not promised yet are marked so, and are never short", len(marks) > 5 and set(marks) == {"likely"}, marks)
    ask("guest", "parsley").locator('[data-hook="kt-face"]').click(); box = page.locator('[data-hook="kt-open"]'); shot("likely"); fits("a crop not promised yet")
    check("none of them is approved unasked", js("document.querySelectorAll('[data-hook=kt-week][aria-pressed=\"true\"]').length") == 0 and box.locator('[data-hook="kt-approve"]').is_disabled())
    page.keyboard.press("Escape"); js("LRFApp.undo()")

    # ── Restaurants left out on the farm's page: the pages and the words go, what is recorded stays, and it is all there again ──
    def open_page(view):
        js(f"LRFSowView.openPage('{view}')" if PHONE else f"LRFApp.setView('{view}')"); page.wait_for_timeout(300)
    def turn():
        open_page("farm")
        page.locator('[data-hook="feature-row"][data-feature="restaurants"] [data-hook="feature-switch"]').click()
        warned = page.locator('[data-hook="parts-stay-open"]').is_visible()
        page.locator('[data-hook="parts-save"]:visible').click(); page.wait_for_timeout(300)
        return warned
    doors = lambda: js("['orders', 'kitchens'].filter(v => !document.querySelector(`[data-view-btn=${v}]`).hidden)")
    def words(where):
        said = re.compile(r"\b(restaurants?|kitchens?|buyers?|chefs?|invoices?|deliver(y|ies)|asked|Marsh Table|Guest Kitchen|Harbor Café|Ferry Landing)\b", re.I)
        text = js("[document.body.innerText, ...[...document.querySelectorAll('[title], [aria-label]')].filter(el => el.checkVisibility({ visibilityProperty: true })).flatMap(el => [el.title, el.getAttribute('aria-label') || ''])].join('\\n')")
        return [f"{where}: {x.strip()[:140]}" for x in text.split("\n") if said.search(x.replace("Kitchen Garden", "")) and "switched o" not in x]
    js("""(() => { const m = LRFHarvestView.model('commercial'), r = m.rows.find(x => x.total > 0), week = LRFForecast.periods(m, 'week').find(w => LRFForecast.sum(r.days, w.i0, w.i1) > 0).key;
      LRFApp.commit('Asked for', [{ kind: 'own', key: 'buyerDemand', before: null, after: [{ id: 'd1', buyerId: 'marsh', buyer: 'Marsh Table', product: r.key, cropId: r.cropId, name: r.name, unit: r.unit, week, amount: 9999 }] }]); })()""")
    KEPT = "JSON.stringify([LRFApp.state.plan.customers, LRFApp.state.plan.lrfNext.buyerDemand, LRFApp.state.plan.lrfNext.kitchenAnswers, Object.keys(links)])"
    asks_number = lambda: open_page("farm") or page.locator("#farmPhone").is_visible()
    js("LRFApp.setPhone('5085550123')"); asked = asks_number()
    kept, had, needs, warned = js(KEPT), doors(), js("LRFKitchensPage.needsYou().length"), turn()
    check("before Restaurants is left out, the page says that the kitchens' own pages stay open", warned)
    check("left out, Orders and Kitchens have no door, and no kitchen waits among the loose ends", had == ["orders", "kitchens"] and doors() == [] and needs > 0 and js("LRFKitchensPage.needsYou().length") == 0, [had, doors(), needs])
    check("the farm's phone number is asked for only while Restaurants is on, and is kept while it is out", asked and not asks_number() and js("LRFApp.state.plan.settings.phone") == "5085550123", asked)
    seen = []
    for view in ["sow", "harvest", "pick", "timeline", "sowings", "succession", "assume", "kitchens"]:
        open_page(view); seen += words(view)
    if not PHONE:
        open_page("harvest")
        page.locator('[data-hook="fc-more-menu"]').click(); seen += words("Forecast's menu"); page.keyboard.press("Escape")
        page.locator("#hvShareBtn").click(); seen += words("a list to send"); page.locator("#hvShare button", has_text="Close").click()
        page.locator('[data-hook="fc-period"]').last.click(); page.wait_for_selector("#hvFrom"); seen += words("a week of a crop"); page.locator("#hvFrom button", has_text="Done").click()
        seen += [f"Find: {x}" for x in js("['marsh table', 'buyer demand', 'invoices'].flatMap(q => LRFFind.search(q).flatMap(g => g.items.map(x => x.name)))") if re.search("Marsh Table|Buyer|Orders", x)]
    check("left out, no page names a kitchen, a buyer or what was asked for", not seen, seen[:8])
    turn()
    check("on again, both pages are back with every kitchen, answer and link as it was", doors() == had and js(KEPT) == kept, doors())
finish()
