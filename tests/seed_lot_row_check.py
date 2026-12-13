"""Seeds, "Add a seed lot" (js/seeds.js initQuick), in a real browser: the row stays usable at every width.

A grower types a variety the library does not have; the row gains the crop picker and grows. At 1366 wide it once ran under the
side panel, and Add could not be clicked. Here, at phone, laptop (1280, 1366, 1440), desktop and ultrawide widths, with a new
variety typed: the Add button, and every field of the row, lie inside the Seeds page and under no other element at their middle;
the row does not widen the page; Add adds the lot with a said line; Enter does the same, with the same line.
usage: python3 -I seed_lot_row_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTHS = [int(w) for w in os.environ.get("WIDTHS", "390,768,1024,1280,1366,1440,1707,3440").split(",")]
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
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)
# what is drawn of each field, and whether the element at its middle is itself (or inside it)
PROBE = """() => { const out = {}, page = document.documentElement.clientWidth;
  for (const id of ['qlVendor', 'qlVariety', 'qlCrop', 'qlYear', 'qlAmount', 'qlAdd']) {
    const el = document.getElementById(id); if (!el || el.hidden) { out[id] = null; continue; }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    out[id] = { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), clear: !!top && (top === el || el.contains(top) || top.contains(el)), inside: r.left >= 0 && r.right <= page }; }
  out.page = page; out.scrollW = document.documentElement.scrollWidth; return out; }"""
def open_seeds(page):
    if page.locator("button:has-text('Full planner')").count() and page.locator("button:has-text('Full planner')").first.is_visible():
        page.locator("button:has-text('Full planner')").first.click(); page.wait_for_timeout(400)   # a phone opens on Today; the whole planner is one press away
    page.evaluate("LRFApp.setView('seeds')"); page.wait_for_selector("#qlVariety", state="attached", timeout=10000); page.wait_for_timeout(500)
def type_new(page, name):
    page.fill("#qlVendor", "Test Seed Co"); page.fill("#qlVariety", name); page.wait_for_timeout(250)
    page.keyboard.press("Escape"); page.wait_for_timeout(100)
    page.select_option("#qlCrop", index=1); page.fill("#qlAmount", "600")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for w in WIDTHS:
        ctx = browser.new_context(viewport={"width": w, "height": 900}); page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
        if backup and page.evaluate("LRFApp.isSample()"):
            page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
            if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000)
        page.wait_for_timeout(500)
        if page.evaluate("LRFApp.isSample()"): check(f"@{w} the farm is not the sample plan", False); ctx.close(); continue
        open_seeds(page)
        for way in ("button", "enter"):
            type_new(page, f"Zz Check {way} {w}")
            m = page.evaluate(PROBE)
            if way == "button":
                page.screenshot(path=str(shots / f"lot-row-{w}.png"))
                bad = [k for k, v in m.items() if isinstance(v, dict) and not (v["clear"] and v["inside"])]
                check(f"@{w} every field of the row, Add included, is on the page and nothing lies over it", not bad and m["qlAdd"] is not None and m["qlCrop"] is not None, m)
                check(f"@{w} the row does not make the page wider", m["scrollW"] <= m["page"] + 1, m)
            before = page.evaluate("(LRFApp.inventoryNow().lots || []).length")
            if way == "button":
                try: page.click("#qlAdd", timeout=3000)
                except Exception as e: check(f"@{w} Add can be pressed", False, str(e)[:300]); break
            else: page.focus("#qlAmount"); page.keyboard.press("Enter")
            page.wait_for_timeout(500)
            after = page.evaluate("(LRFApp.inventoryNow().lots || []).length")
            said = page.evaluate("(() => { const s = document.getElementById('qlSay'); return s ? s.textContent : ''; })()")
            check(f"@{w} {way}: the lot is added", after == before + 1, [before, after])
            check(f"@{w} {way}: the row says what was added", said.startswith("Added:") and "Zz Check" in said, said)
        ctx.close()
    # a phone, by touch: two lots in a row, each added by a real tap at Add's centre, with the panel of the first never over the row
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True); page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
        if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000)
    page.wait_for_timeout(500)
    open_seeds(page)
    for n in (1, 2):
        type_new(page, f"Zz Touch {n}")
        page.evaluate("document.getElementById('qlAdd').scrollIntoView({block: 'center'})"); page.wait_for_timeout(200)
        box = page.evaluate("(() => { const r = document.getElementById('qlAdd').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()")
        hit = page.evaluate("([x, y]) => { const t = document.elementFromPoint(x, y); return !!t && (t.id === 'qlAdd' || !!t.closest('#qlAdd')); }", [box["x"], box["y"]])
        check(f"@390 touch, lot {n}: the element at Add's centre is Add", hit, box)
        before = page.evaluate("(LRFApp.inventoryNow().lots || []).length")
        page.touchscreen.tap(box["x"], box["y"]); page.wait_for_timeout(600)
        after = page.evaluate("(LRFApp.inventoryNow().lots || []).length")
        check(f"@390 touch, lot {n}: a tap on Add adds the lot", after == before + 1, [before, after])
        say = page.evaluate("""(() => { const s = document.getElementById('qlSay'); if (!s) return null; s.scrollIntoView({block: 'center'});
          const r = s.getBoundingClientRect(), t = document.elementFromPoint(r.left + 4, r.top + r.height / 2);
          return { text: s.textContent, seen: r.height > 0 && !!t && (t === s || s.contains(t)) }; })()""")
        check(f"@390 touch, lot {n}: the Added line is seen, under nothing", bool(say) and say["text"].startswith("Added:") and say["seen"], say)
    ctx.close()
    finish()
