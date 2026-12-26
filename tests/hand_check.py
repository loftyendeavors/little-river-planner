"""A crop from the library onto the Timeline, with a real mouse: clicked, it is in hand until Done or Escape, and a click on a row
plants it there on that day; dragged onto a row it is planted and nothing stays in hand; leaving the Timeline puts it down. A drop in
January goes in on the first planting day. Taking a planting out again by Redo leaves nothing picked.
(Planting from the Map's own list is in newmap_check.py.)
usage: python3 -I hand_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1280, HEIGHT=900, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1280")); HEIGHT = int(os.environ.get("HEIGHT", "900")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok:
        failed.append(name)
        if STOP: finish()
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, $ = id => document.getElementById(id), eng = S.engine;"
       "const drawn = el => !!el && !el.hidden && !el.closest('[hidden]') && el.getClientRects().length > 0;"
       "const state = () => { const p = S.sel && S.sel.type === 'planting' ? eng.planting(S.sel.id) : null; return { n: S.plan.plantings.length, undo: S.undo.length, armed: S.armed ? S.armed.cropId : null,"
       "  row: !!document.querySelector('#libList .lib-row.armed'), done: drawn($('libDone')), bed: p ? p.bedId : null, crop: p ? p.cropId : null, date: p ? p.date : null }; };")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    page = browser.new_context(viewport={"width": WIDTH, "height": HEIGHT}).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(900)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
        if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); page.wait_for_timeout(1500)
    js = lambda body, arg=None: page.evaluate("(arg) => { " + PRE + " " + body + " }", arg)
    wait = lambda ms=300: page.wait_for_timeout(ms)
    js("A.setView('timeline'); LRFTimeline.setFilter('all'); return null;"); wait(500)
    for _ in range(60):   # every section open, so that every bed has its row
        if not js("const b = document.querySelector('#tlBody .tl-group-name[aria-expanded=\"false\"]'); if (b) b.click(); return !!b;"): break
        wait(40)

    # a crop in the library and three open-ground beds with nothing in them all year, that take it whole on one day
    sub = js("""const rows = [...document.querySelectorAll('#libList .lib-row[data-crop]:not(.lib-var)')].filter(drawn), y = A.planYear(), jan = new Date(y, 0, 4);
      for (const row of rows) { const c = eng.crop(row.dataset.crop); if (!c || c.micro) continue;
        for (const d of [new Date(y, 4, 20), new Date(y, 3, 28), new Date(y, 5, 10)]) { const ok = S.plan.beds.filter(b => b.active !== false && eng.isSoilBed(b) && !eng.plantingsIn(b.id).length && document.querySelector('#tlBody .tl-row[data-bed="' + b.id + '"]')
            && A.preview({ cropId: c.id }, { bedId: b.id, date: d }).state === 'ok');
          const early = ok.find(b => (A.preview({ cropId: c.id }, { bedId: b.id, date: jan }) || {}).shiftedFrom);
          if (ok.length >= 3 && early) return { cropId: c.id, date: E.d2s(d), beds: [...ok.filter(b => b !== early).slice(0, 2).map(b => b.id), early.id], jan: E.d2s(jan) }; } }
      return null;""")
    check("a subject is found: a crop in the library and three empty beds it can go in whole, one of them in open ground", bool(sub), sub)
    if not sub: finish()
    def lib_row():
        return js("const el = document.querySelector('#libList .lib-row[data-crop=\"' + arg + '\"]:not(.lib-var)'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: Math.round(r.left + 60), y: Math.round(r.top + r.height / 2) };", sub["cropId"])
    def row_at(bed, date):
        """The point of a bed's row on a day, brought into view."""
        js("document.querySelector('#tlBody .tl-row[data-bed=\"' + arg[0] + '\"]').scrollIntoView({ block: 'center' }); $('tlScroll').scrollLeft = Math.max(0, E.dayDiff(E.s2d(arg[1]), new Date(A.planYear(), 0, 1)) * LRFTimeline.scale() - 200); return null;", [bed, date]); wait(250)
        return js("""const r = document.querySelector('#tlBody .tl-row[data-bed="' + arg[0] + '"] .tl-lane').getBoundingClientRect(), y = Math.round(r.top + r.height / 2), v = $('tlScroll').getBoundingClientRect();
          for (let x = Math.round(v.left) + 149; x < v.right; x++) { const t = LRFTimeline.targetAt(x, y); if (t && t.bedId === arg[0] && E.d2s(t.date) === arg[1]) return { x: x + 1, y }; } return null;""", [bed, date])
    def take(): r = lib_row(); page.mouse.click(r["x"], r["y"]); wait(350)
    def drag(to):
        r = lib_row(); page.mouse.move(r["x"], r["y"]); page.mouse.down(); page.mouse.move(r["x"] + 30, r["y"] + 10, steps=3); page.mouse.move(to["x"], to["y"], steps=12); wait(250); page.mouse.up(); wait(600)
    before = js("return state();")
    check("to begin, nothing is in hand", before["armed"] is None and not before["done"], before)
    to = row_at(sub["beds"][0], sub["date"])
    drag(to); got = js("return state();")
    check("a drag onto a row plants the crop there on that day as one step, picks it, and nothing stays in hand", got["n"] == before["n"] + 1 and got["undo"] == before["undo"] + 1 and got["bed"] == sub["beds"][0] and got["crop"] == sub["cropId"] and got["date"] == sub["date"] and got["armed"] is None, [got, sub])
    take(); held = js("return state();")
    check("a crop clicked is in hand: its row is marked, and Done is there", held["armed"] == sub["cropId"] and held["row"] and held["done"], held)
    to = row_at(sub["beds"][1], sub["date"]); page.mouse.click(to["x"], to["y"]); wait(600); once = js("return state();")
    check("a click on a row plants it there, and it stays in hand for the next row", once["n"] == got["n"] + 1 and once["bed"] == sub["beds"][1] and once["date"] == sub["date"] and once["armed"] == sub["cropId"], once)
    page.click("#libDone"); wait(300); down = js("return state();")
    take(); page.keyboard.press("Escape"); wait(200); esc = js("return state();")
    take(); js("A.setView('sow'); return null;"); wait(300); left = js("return state();"); js("A.setView('timeline'); return null;"); wait(400)
    check("Done puts it down, so does Escape, and so does leaving the Timeline: nothing planted", all(s["armed"] is None and s["n"] == once["n"] for s in (down, esc, left)), [down, esc, left])
    to = row_at(sub["beds"][2], sub["jan"]); drag(to); early = js("return { ...state(), jan: arg };", sub["jan"])
    check("dropped on a row in January, a crop for open ground goes in on its first planting day", early["bed"] == sub["beds"][2] and early["date"] and early["date"] > sub["jan"], early)
    page.screenshot(path=str(shots / f"hand-{WIDTH}.png"))
    gone = js("""const id = S.sel.id, n = S.plan.plantings.length; A.removePlantings([id], 'Remove test planting'); A.undo(); A.select({ type: 'planting', id }); A.redo(); const sel = S.sel; A.undo(); return { sel, same: S.plan.plantings.length === n };""")
    check("Redo of taking a planting out leaves nothing picked", gone["sel"] is None and gone["same"], gone)
    js("A.arm(null); while (S.undo.length > arg) A.undo(); return null;", before["undo"]); wait(300)
    check("Undo, once for each step, takes them out again", js("return state();")["n"] == before["n"])
    check("the page raised no error", not errors, errors[:4])
    finish()
