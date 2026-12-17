"""A task ticked on the Tasks page is recorded at once, in a real browser.
Until 0.92 the work was recorded after the ticked row had been struck through and folded away, three quarters of a second
later. A page closed, reloaded or put away within that time lost the tick, while the row showed it as done and the header
said "Saved" (found on the walk of Nov 29). The work is now recorded inside the press itself; the row then folds, and the
list is drawn again when it has.
Every subject is found on the plan the page was given; nothing here names a crop, a bed or a day of any plan.
usage: python3 -I tick_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1280, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1280")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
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
# the page's clock: May 5 of the plan's year, with nothing recorded
FAKE = "(() => { const R = Date, off = new R(2027, 4, 5, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
# a task of the days just ahead (it records without asking), not a weekly tray batch
SUBJECT = """(skip) => { const A = LRFApp, E = LRFEngine, V = LRFSowView, now = A.today(), plus = n => E.d2s(E.addDays(E.s2d(now), n));
  const t = V.tasks().find(t => (t.state === 'open' || t.state === 'part') && t.due > now && t.due <= plus(5) && t.id !== 'live' && !(skip || []).includes(t.key));
  return t ? { key: t.key, due: t.due, items: t.items() } : null; }"""
DONE = "(items) => items.map(i => LRFSeedLib.doneDate(LRFApp.state.engine.planting(i.id), i.kind))"
ROW = '[data-hook="tasks-row"][data-line="%s"]'   # a task's row and its tick are found by their hooks
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 1000}); ctx.add_init_script(FAKE); page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)[:300]))
    page.set_default_timeout(20000)
    try:
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000)
        if backup and page.evaluate("LRFApp.isSample()"):
            page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
            if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("!LRFApp.isSample()", timeout=60000); page.wait_for_timeout(1500)
        page.evaluate("LRFApp.setView('sow')"); page.wait_for_timeout(700)
        today = page.evaluate("LRFApp.today()")
        sub = page.evaluate(SUBJECT, [])
        check("a subject: a task of the days just ahead, open on the page", bool(sub), sub)
        if not sub: finish()
        page.evaluate("(day) => LRFSowView.show(day)", sub["due"]); page.wait_for_timeout(500)
        sel = (ROW % sub["key"].replace('"', '\\"'))
        TICK = sel + ' [data-hook="tasks-tick"]'
        check("its row is on the page with its tick", page.locator(TICK).count() == 1, sel)
        # what holds inside the press itself: a listener on the window hears the press after the page's own handler
        page.evaluate("""([sel, items]) => { window.__at = null; const row = document.querySelector(sel);
          window.__tickPerf = { builds: 0, conflicts: 0 };
          const origBuild = LRFForecast.build;
          LRFForecast.build = function(...a) { window.__tickPerf.builds++; return origBuild.apply(this, a); };
          const origCreate = LRFEngine.create;
          LRFEngine.create = function(...a) {
            const eng = origCreate.apply(this, a);
            const origConf = eng.conflicts;
            eng.conflicts = function(...b) { window.__tickPerf.conflicts++; return origConf.apply(this, b); };
            return eng;
          };
          window.__tickRestore = () => { LRFForecast.build = origBuild; LRFEngine.create = origCreate; };
          window.addEventListener('click', () => { if (window.__at) return; const A = LRFApp;
            window.__at = { done: items.map(i => LRFSeedLib.doneDate(A.state.engine.planting(i.id), i.kind)), undo: A.state.undo.length, save: document.getElementById('saveState').dataset.state,
              row: row.isConnected, folding: row.dataset.state === 'folding', kept: LRFForecast.isKept(A.state.engine),
              builds: window.__tickPerf.builds, conflicts: window.__tickPerf.conflicts }; }, { once: true }); }""", [sel, sub["items"]])
        undo0 = page.evaluate("LRFApp.state.undo.length")
        page.locator(TICK).first.click()
        page.evaluate("() => window.__tickRestore && window.__tickRestore()")
        at = page.evaluate("window.__at")
        check("inside the press the work is recorded: every planting of the task is done today, as one step to undo", bool(at) and all(x == today for x in at["done"]) and at["undo"] == undo0 + 1, at)
        check("and the header no longer says saved: the plan is being written", bool(at) and at["save"] in ("pending", "saving"), at)
        check("ticking a task computes no forecast and scans no unrelated bed conflicts (#647)", bool(at) and at["builds"] == 0 and not at["kept"] and at["conflicts"] == 0, at)
        check("the ticked row is still on the page, struck through and folding", bool(at) and at["row"] and at["folding"], at)
        mid = page.evaluate("(sel) => !!document.querySelector(sel)", sel)
        page.wait_for_timeout(1200)
        after = page.evaluate("""(key) => ({ open: !![...document.querySelectorAll('[data-hook="tasks-row"]')].find(r => r.dataset.line === key && r.dataset.state !== 'done') })""", sub["key"])
        check("when the row has folded the list is drawn again without it among the open tasks", mid and not after["open"], [mid, after])
        check("Undo takes the tick back, and the task is open again", page.evaluate("(() => { LRFApp.undo(); return true; })()") and page.evaluate(DONE, sub["items"]) == [None] * len(sub["items"]), page.evaluate(DONE, sub["items"]))
        page.wait_for_timeout(1500)

        # ── a page reloaded straight after the tick keeps it ──
        page.evaluate("(day) => LRFSowView.show(day)", sub["due"]); page.wait_for_timeout(500)
        page.locator(TICK).first.click()
        page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000)
        kept = page.evaluate(DONE, sub["items"])
        check("a page reloaded straight after a tick, before its row has folded, opens with the work recorded", all(x == today for x in kept), kept)
        page.screenshot(path=str(shots / "tick.png"))
        check("no error on the page", errors == [], errors[:3])
    except Exception as e:
        check("the check ran to its end", False, repr(e)[:300])
    finish()
