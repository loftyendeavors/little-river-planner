"""The stills. usage: python3 shots.py <a built app folder> <out> [name ...]   SCALE=2 for the ones a person sees."""
import base64, functools, glob, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
here, app, out, only = Path(__file__).resolve().parent, sys.argv[1], Path(sys.argv[2]), sys.argv[3:]
out.mkdir(parents=True, exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=app))
threading.Thread(target=server.serve_forever, daemon=True).start()
data = lambda f, t: f"data:{t};base64," + base64.b64encode(Path(f).read_bytes()).decode()
photos = {Path(f).stem: data(f, "image/webp") for f in glob.glob(str(here / "photos/*.webp"))}
face = "@font-face{font-family:'Instrument Sans';font-weight:400 700;src:url(" + data(here.parents[3] / "fonts/instrument-sans-latin-standard-normal.woff2", "font/woff2") + ")}"
OPEN = """() => { const A = LRFApp, base = location.origin + '/'; A.linkService = () => ({ base, key: 'made-up' });
  const wait = { chefOrigin: () => base, ordersEnabled: () => true, chefBase: () => 'plan-1', run: async () => {} }; A.sync = () => wait; A.emit('sync'); LRFOrders.open(A); }"""
EMPTY = {"revision": 0, "orders": [], "stock": [], "uses": [], "billing": {}, "mode": "off", "quickbooks": False}
C = "INV.crops.find(c => c.planner === 'Cucumber (trellised)')"
TYPE = "(v => { const b = document.querySelector('.inv-typing input'); b.value = v; b.dispatchEvent(new Event('input')); })"
DOWN = "document.querySelector('.inv-body > .inv-card, .inv-side').scrollIntoView()"
STATES = {"way-in": "INV.set({page:'bills'})", "first": "INV.set({})", "typing": f"INV.set({{open:{C}, where:'row'}}); {TYPE}('Slicing cucumbers')", "taken": f"INV.set({{open:{C}, where:'row'}}); {TYPE}('Pickling cucumbers')",
  "asks": "INV.set({asks:true})", "making": "INV.set({stage:'making', done:23})", "stopped": "INV.set({stage:'stopped', done:31})", "made": "INV.set({stage:'settled'})", "later": "INV.set({stage:'settled', later:true, differs:true})", "all": "INV.set({all:true})"}
SHOTS = {f"{w}-{k}": (*size, js) for w, size in (("laptop", (1440, 900)), ("small", (1280, 800)), ("phone", (390, 844))) for k, js in STATES.items()}
SHOTS |= {"phone-today": (390, 844, "INV.set({side:'old'})"), "phone-names": (390, 844, "INV.set({});" + DOWN), "phone-typing": (390, 844, STATES["typing"] + ";" + DOWN), "phone-taken": (390, 844, STATES["taken"] + ";" + DOWN),
  "phone-on-invoice": (390, 844, f"INV.set({{open:{C}, where:2}})"), "phone-later": (390, 844, STATES["later"] + ";" + DOWN), "phone-all": (390, 844, STATES["all"] + ";" + DOWN)}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for name, (w, tall, js) in SHOTS.items():
        if only and name not in only: continue
        page = b.new_context(viewport={"width": w, "height": tall}, device_scale_factor=float(os.environ.get("SCALE", 1)), has_touch=w < 600, is_mobile=w < 600).new_page()
        page.on("pageerror", lambda e: print("ERROR", e))
        page.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
        page.route("**/orders", lambda r: r.fulfill(content_type="application/json", body=json.dumps(EMPTY)))
        page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html"); page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFOrders")
        page.evaluate(OPEN); page.wait_for_selector(".np-orders"); page.wait_for_timeout(500)
        tab = page.locator('#pageDrawer [data-page="bills"], [data-hook="orders-invoices"]').first
        if tab.count(): tab.click()
        page.wait_for_timeout(400); page.evaluate("f => { window.PHOTOS = f }", photos); page.add_style_tag(content=face)
        page.add_style_tag(path=str(here / "draw.css"))
        for f in ("data.js", "draw.js"): page.add_script_tag(path=str(here / f))
        page.evaluate("() => { window.scroller = () => { let e = document.querySelector('.inv'); while (e && !(e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; return e || document.scrollingElement } }")
        page.evaluate("js => { eval(js) }", js)
        page.wait_for_timeout(500); page.screenshot(path=str(out / f"{name}.png"))
        spill = page.evaluate("() => [...document.querySelectorAll('.inv *')].filter(e => !e.children.length && e.textContent.trim() && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || e.getBoundingClientRect().right > innerWidth)).map(e => e.textContent.slice(0, 40))")
        print(name, page.evaluate("() => [scroller().scrollWidth - scroller().clientWidth, scroller().scrollHeight, document.querySelectorAll('.inv').length]"), spill[:6])
    b.close()
