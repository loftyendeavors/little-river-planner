"""Which varieties of a crop are grown (js/kindspage.js), in a real browser on the made-up farm: names typed and pasted, their days and photos, added in
one step and taken back, and the ways back to Crops.
usage: python3 -I kinds_check.py <app-dir> <shots-dir>     env: WIDTH=1440
"""
import base64, functools, http.server, json, os, sys, threading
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
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
def store(route):
    """The photo store, with one variety in it."""
    head = {"Access-Control-Allow-Origin": "*"}
    if route.request.url.endswith("index.json"): route.fulfill(headers=head, json={"photos": {"v_attracta": {"640": [640, 640]}}})
    elif "v_attracta" in route.request.url: route.fulfill(headers=head, content_type="image/png", body=PNG)
    else: route.fulfill(status=404, headers=head)

def run(page):
    js = page.evaluate
    key = lambda: js("LRFApp.contentKey()")
    changed = lambda k: page.wait_for_function("k => LRFApp.contentKey() !== k", arg=k)
    back_at = lambda k: page.wait_for_function("k => LRFApp.contentKey() === k", arg=k)
    hook = lambda name: page.locator(f'#kindsWrap [data-hook="{name}"]')
    names = lambda: js("[...document.querySelectorAll('.np-ki-new')].map(e => e.dataset.name)")
    fits = lambda: js("[...document.querySelectorAll('#kindsWrap, .np-ki-kinds, .np-ki-one, .np-ki-one > div')].every(e => e.scrollWidth <= e.clientWidth + 1) && document.documentElement.scrollWidth <= innerWidth")
    # the days a variety of a crop is counted by, where the crop is mostly planted: asked of the plan, not of the page
    COUNTED = "([id, name]) => { const e = LRFApp.state.engine, v = e.varietiesOf(id).find(x => x.name === name), m = LRFCropView.crops().get(id); return v ? e.timingFor(id, v.id, m.main.env).bed : null; }"
    def type_in(text): page.locator("#kindsNames").fill(text); page.locator("#kindsNames").press("Enter")

    start, steps = key(), js("LRFApp.state.undo.length")
    js("LRFCropView.open('tomato_cherry', { varieties: true })"); page.locator('#cdWrap [data-hook="cd-kinds"]').click()
    had = js("LRFApp.state.engine.varietiesOf('tomato_cherry').map(v => v.name)")
    check("the page opens from the crop, with the varieties it has", page.locator("#kindsWrap h1").is_visible() and not page.locator("#cdWrap").is_visible() and page.locator(".np-ki-one[data-variety]").count() == len(had), had)
    type_in(f"Attracta 58 days, Sunpeach, {had[0]}")
    check("names are put down, and one grown already is said and not put down again", names() == ["Attracta", "Sunpeach"] and had[0] in page.locator(".np-ki-said").inner_text(), [names(), page.locator(".np-ki-said").inner_text()])
    page.wait_for_function("() => document.querySelector('.np-ki-new[data-name=\"Attracta\"] img')?.src.startsWith('data:')"); check("a variety the store has a photo of wears it", True)
    js("""() => { const d = new DataTransfer(); d.setData('text/plain', 'Sunorange\\nSun Gold'); document.querySelector('#kindsNames').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }""")
    check("a pasted list is one name to a line", names() == ["Attracta", "Sunpeach", "Sunorange", "Sun Gold"], names())
    page.get_by_role("button", name="Leave out Sun Gold").click(); check("one is left out", names() == ["Attracta", "Sunpeach", "Sunorange"], names())
    box = page.get_by_role("spinbutton", name="Sunpeach, days"); box.fill("61"); box.press("Tab")
    said = page.locator('.np-ki-new[data-name="Sunpeach"]').inner_text(); check("its days are typed on its card, against the crop's", "not 65" in said, said)
    check("nothing is in the plan until Add", key() == start); check("the page keeps inside its width", fits()); page.screenshot(path=str(shots / f"named-{WIDTH}.png"))
    hook("ki-add").click(); changed(start); page.wait_for_function("() => !document.querySelector('.np-ki-new')")
    counted = [js(COUNTED, ["tomato_cherry", n]) for n in ("Attracta", "Sunpeach", "Sunorange")]
    check("they are added in one step, and the plan counts the days shown", counted == [58, 61, 65] and js("LRFApp.state.undo.length") == steps + 1, counted)
    check("and stand among the varieties of the crop", page.locator(".np-ki-one[data-variety]").count() == len(had) + 3); page.screenshot(path=str(shots / f"added-{WIDTH}.png"))
    check("what was done is said on the page, with its Undo", page.locator("#toast .toast-action", has_text="Undo").is_visible(), page.locator("#toast").inner_text())
    page.screenshot(path=str(shots / f"said-{WIDTH}.png"))
    js("LRFApp.undo()"); back_at(start); page.wait_for_function("n => document.querySelectorAll('.np-ki-one[data-variety]').length === n", arg=len(had)); check("one Undo takes all of them back", True)

    # a crop of the towers, where the crop's own days would stand for every variety
    if PHONE: js("LRFKindsPage.open('lettuce_head')")
    else: page.locator('.np-ki-crop[data-crop="lettuce_head"]').click()
    check("the crop is mostly in towers", js("LRFCropView.crops().get('lettuce_head').main.env") == "tower", js("LRFCropView.crops().get('lettuce_head').places.map(p => [p.env, p.n])"))
    type_in("Test Quick 33 days"); hook("ki-add").click(); changed(start)
    check("in a tower too the plan counts the days shown", js(COUNTED, ["lettuce_head", "Test Quick"]) == 33 and "33" in page.locator(".np-ki-one", has_text="Test Quick").inner_text(), js(COUNTED, ["lettuce_head", "Test Quick"]))
    js("LRFApp.undo()"); back_at(start)

    # the same name saved elsewhere while it waits here, and names typed and not put down when something else is pressed
    type_in("Test Twice, Test Other"); js("LRFApp.revise('added elsewhere', [{ kind: 'variety', before: null, after: { id: 'v_elsewhere', cropId: 'lettuce_head', name: 'Test Twice', source: 'Farm entry' } }])"); changed(start)
    page.locator("#kindsNames").fill("Test Typed"); page.get_by_role("button", name="Leave out Test Other").click(); check("names typed are kept when another key is pressed", page.locator("#kindsNames").input_value() == "Test Typed")
    hook("ki-add").click(); page.wait_for_function("() => !document.querySelector('.np-ki-new')")
    check("a name that came into the plan meanwhile is not added twice", js("LRFApp.state.engine.varietiesOf('lettuce_head').filter(v => /^Test/.test(v.name)).map(v => v.name)") == ["Test Twice", "Test Typed"], js("LRFApp.state.engine.varietiesOf('lettuce_head').map(v => v.name)"))
    js("LRFApp.undo()"); js("LRFApp.undo()"); back_at(start)

    type_in("Kept For Later")
    page.go_back(); page.wait_for_function("() => document.querySelector('#kindsWrap').hidden"); check("Back leads to Crops", page.locator("#cdWrap").is_visible() and js("LRFApp.state.view") == "assume", js("LRFApp.state.view"))
    js("LRFKindsPage.open('lettuce_head')"); check("a name put down and not added is still there", names() == ["Kept For Later"], names())
    (page.get_by_role("button", name="Back") if PHONE else hook("ki-back")).click(); check("and the page's own key leads to Crops", page.locator("#cdWrap").is_visible() and not page.locator("#kindsWrap").is_visible())

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 900}, has_touch=PHONE, is_mobile=PHONE, service_workers="block")
    page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("https://photos.test/**", store)
    page.clock.install(time="2026-12-30T12:00:00"); page.set_default_timeout(10000)
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/"); page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    page.evaluate("LRFThumbs.setStoreOrigin('https://photos.test')")
    try: run(page)
    except Exception as e: failed.append(f"stopped: {str(e)[:700]}"); page.screenshot(path=str(shots / f"stopped-{WIDTH}.png"))
    check("no error on the page", not errors, errors); b.close()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed, "details": [], "errors": errors}))
