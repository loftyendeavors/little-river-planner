"""Kitchens (js/kitchenspage.js), in a real browser on the made-up farm: what four made-up kitchens ask for, and the answers.

Only the farm's connection and the chef service stand in; the asks are read, answered and saved by the planner's own code. A kitchen is
answered with one key, a card is opened and its weeks changed, and the note is read before it goes. No kitchen is told before Send, and
one note that could not be sent leaves the answers waiting. Forecast, Orders, Loose ends and a second window lead here.
usage: python3 -I kitchens_check.py <app-dir> <shots-dir>     env: WIDTH=390
"""
import functools, http.server, json, os, sys, threading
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
PAGES = [{"account": k, "year": "2027", "paused": k == "harbor"} for k in LISTS if k != "ferry"]
# The farm's connection and the chef service stand in; every reading, answer and saving is the planner's own.
JOIN = """([inbox, pages, people]) => {
  const A = LRFApp, L = LRFChefLinks, base = location.origin + '/';
  Object.assign(window, { inboxNow: inbox, told: [], breaks: '' });
  A.linkService = () => ({ base, key: 'made-up' });
  A.sync = () => ({ chefOrigin: () => base, ordersEnabled: () => true, chefBase: () => 'plan-1', run: async () => {} });
  A.syncInfo = () => ({ configured: true });
  L.owner = () => true; L.available = () => true; L.waiting = () => ''; L.schedule = () => {};
  L.inbox = async () => ({ ...structuredClone(inboxNow), signature: JSON.stringify(inboxNow), valid: () => true });
  L.pages = async () => pages;
  L.manage = async buyer => ({ url: 'made-up', reply: async (text, id) => {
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
    if PHONE: page.evaluate("LRFSowView.openPage('harvest')")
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
        page.locator('.np-kitchens .np-head [data-page="stock"]').click()
        page.wait_for_function("LRFApp.state.view === 'orders' && document.querySelector('.np-orders-top [data-page=stock][aria-current], .np-orders-top [data-page=stock][aria-pressed=true]')")
        check("Inventory opens on its own page", True)
finish()
