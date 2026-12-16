"""Seed stock is never lost by a change made before it has loaded, or when it could not be read (#520): a change is refused with
one message and nothing written, a read that failed is tried again, and a plan with truly no stock takes its first lot.
usage: python3 -I stock_load_check.py <app-dir>
"""
import functools
import http.server
import json
import os
import sys
import threading

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


target = sys.argv[1]
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
failed = []
count = 0


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {detail}", file=sys.stderr)


WATCH = """() => {
  window.said = [];
  const host = document.getElementById('toast');
  new MutationObserver(() => { const t = host.querySelector('span'); if (t && window.said[window.said.length - 1] !== t.textContent) window.said.push(t.textContent); }).observe(host, { childList: true, subtree: true });
}"""
# one lot of 10 seeds added through the app's own function; the answer is what it said, the lots now in the plan, the undo steps and the saved key
ADD = """() => {
  const A = LRFApp, SL = LRFSeedLib, was = A.state.undo.length, key = A.contentKey();
  const done = A.editStock('A lot added by the check', (inv, ctx) => SL.addLot(inv, { key: 'v:check-variety', unit: 'seeds', quantity: 10, status: 'usable' }, ctx), 'Check variety');
  const inv = A.state.plan.seedInventory;
  return { done: !!done, written: !!inv, lots: inv ? inv.lots.length : null, steps: A.state.undo.length - was, same: A.contentKey() === key };
}"""
DIRECT = """() => {
  const A = LRFApp, SL = LRFSeedLib, key = A.contentKey();
  const lot = SL.addLot(SL.emptyInventory(), { key: 'v:check-variety', unit: 'seeds', quantity: 10, status: 'usable' }, { now: new Date().toISOString(), uid: A.uid, year: A.planYear(), name: 'Check variety' });
  const done = A.commit('A lot written straight to commit', [{ kind: 'inventory', before: null, after: lot }], { unchecked: true });
  return { done: !!done, written: !!A.state.plan.seedInventory, same: A.contentKey() === key };
}"""
SOWING = """() => {
  const A = LRFApp, SL = LRFSeedLib;
  for (const p of A.state.plan.plantings) {
    if (p.liveTray || p.done) continue;
    const s = A.sowingOf(p);
    if (s && s.kind === 'sow' && s.stockUnit === 'seeds' && s.estimate > 0) return { id: p.id, day: A.today() };
  }
  return null;
}"""
RECORD = "(s) => { const key = LRFApp.contentKey(), steps = LRFApp.state.undo.length, out = LRFApp.recordSowing(s.id, { date: s.day }); return { out: !!out, same: LRFApp.contentKey() === key, steps: LRFApp.state.undo.length - steps }; }"
OPEN = """async () => {
  const plan = JSON.parse(JSON.stringify(LRFApp.state.plan));
  delete plan.seedInventory;
  delete plan.lrfNext;
  return LRFApp.importBackup(new File([JSON.stringify(plan)], 'a plan', { type: 'application/json' }), { quiet: true, asked: true });
}"""
STATE = "() => LRFApp.state.inventoryRead"
HOLD = "**/inventory.json"


def fresh(browser, route=None):
    context = browser.new_context(viewport={"width": 1280, "height": 1000})
    page = context.new_page()
    page.set_default_timeout(15000)
    if route:
        page.route(HOLD, route)
    return page


def ready(page):
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    page.evaluate(WATCH)


def settle(page, want):
    page.wait_for_function("w => LRFApp.state.inventoryRead === w", arg=want)


def soon(page, want, ms=6000):
    # the read ends in `want` or, if it does not, the caller's check says so
    try:
        page.wait_for_function("w => LRFApp.state.inventoryRead === w", arg=want, timeout=ms)
    except Exception:
        pass


def said(page, text):
    return [s for s in page.evaluate("window.said") if text in s]


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    try:
        # a) the file held back
        held = []
        page = fresh(browser, lambda route: held.append(route))
        ready(page)
        page.wait_for_function("window.LRFApp.state.inventoryRead === 'loading'")
        first = page.evaluate(ADD)
        check("a) a change while the stock is loading is refused", not first["done"], first)
        check("a) nothing is written: no stock in the plan, no undo step, plan unchanged", not first["written"] and first["steps"] == 0 and first["same"], first)
        check("a) one message says the stock is loading", len(said(page, "Seed stock is still loading")) == 1, page.evaluate("window.said"))
        direct = page.evaluate(DIRECT)
        check("a) a write made straight to the plan's commit is refused too, and nothing is written", not direct["done"] and not direct["written"] and direct["same"], direct)
        sow = page.evaluate(SOWING)
        check("c) a planting to sow was found", bool(sow), sow)
        rec = page.evaluate(RECORD, sow)
        check("c) a sowing recorded while the stock is loading is refused, the plan content unchanged", not rec["out"] and rec["same"] and rec["steps"] == 0, rec)
        while not held:
            page.wait_for_timeout(100)
        for route in held:
            route.continue_()
        settle(page, "ready")
        lots = page.evaluate("LRFApp.inventoryNow().lots.length")
        check("a) once loaded all 52 lots are there", lots == 52, lots)
        again = page.evaluate(ADD)
        check("a) the same change then gives 53", again["done"] and again["lots"] == 53 and again["steps"] == 1, again)
        rec = page.evaluate(RECORD, sow)
        check("c) after loading the sowing records", rec["out"] and rec["steps"] == 1 and not rec["same"], rec)
        page.context.close()

        # b) the file fails, then comes back
        page = fresh(browser, lambda route: route.abort())
        ready(page)
        settle(page, "failed")
        miss = page.evaluate(ADD)
        check("b) a change after the read failed is refused and not written", not miss["done"] and not miss["written"] and miss["steps"] == 0 and miss["same"], miss)
        check("b) one message says it could not be read", len(said(page, "could not be read")) == 1, page.evaluate("window.said"))
        soon(page, "failed")   # the read tried again by that press fails too, while the file is still refused
        page.unroute(HOLD)
        later = page.evaluate(ADD)
        check("b) a later press is refused while the read is tried again", not later["done"] and later["steps"] == 0, later)
        soon(page, "ready")
        lots = page.evaluate("LRFApp.inventoryNow().lots.length")
        check("b) the retry loads the 52 lots", lots == 52, lots)
        again = page.evaluate(ADD)
        check("b) the next change gives 53", again["done"] and again["lots"] == 53, again)
        page.context.close()

        # d) a new farm: no stock to wait for, and the first lot goes in, also after a reload
        page = fresh(browser)
        ready(page)
        started = page.evaluate("""async () => {
          const plan = JSON.parse(JSON.stringify(LRFApp.state.plan));
          delete plan.seedInventory;
          delete plan.lrfNext;
          return LRFApp.importBackup(new File([JSON.stringify(plan)], 'a new plan', { type: 'application/json' }), { quiet: true, fresh: true, asked: true, entry: 'new plan' });
        }""")
        check("d) a plan with no stock, started here, is opened", bool(started) and page.evaluate("!LRFApp.state.plan.seedInventory"), started)
        # the records of a plan started here are held for the session; the lot's save keeps that, and a reload reads the plan from the browser
        page.evaluate("() => { LRFApp.state.plan.lrfNext.attic = 'session'; LRFApp.setWeeklyOverplanting(5); }")
        page.wait_for_function("!LRFApp.state.saving && document.getElementById('saveState') && !/Saving/.test(document.getElementById('saveState').textContent)")
        page.wait_for_timeout(1200)
        first = page.evaluate(ADD)
        check("d) the first lot goes in and gives 1", first["done"] and first["lots"] == 1, first)
        # taken back, the plan holds no stock again; stored so, a reload reads it from the browser
        page.evaluate("() => LRFApp.undo()")
        page.wait_for_function("!LRFApp.state.saving && document.getElementById('saveState') && !/Saving/.test(document.getElementById('saveState').textContent)")
        page.wait_for_timeout(1200)
        check("d) the lot taken back leaves no stock in the plan", page.evaluate("!LRFApp.state.plan.seedInventory"))
        page.reload()
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate(WATCH)
        kept = page.evaluate("(({ attic, source }) => [attic, source])(LRFApp.state.plan.lrfNext || {})")
        check("d) the reloaded plan is the new one, its records held for the session", kept == ["session", "new"], kept)
        page.wait_for_function("() => ['ready', 'failed'].includes(LRFApp.state.inventoryRead)")
        reopened = page.evaluate(ADD)
        check("d) after a reload a new farm still takes its first lot", reopened["done"] and reopened["lots"] == 1, reopened)
        page.context.close()

        # e) a plan opened from a file, with no stock in it: nothing to wait for, so the first press goes in
        page = fresh(browser)
        ready(page)
        page.evaluate(OPEN)
        check("e) the plan opened from a file has no stock in it", page.evaluate("!LRFApp.state.plan.seedInventory"))
        first = page.evaluate(ADD)
        check("e) the first press goes in and gives 1", first["done"] and first["lots"] == 1, first)
        check("e) with no message", not said(page, "Seed stock"), page.evaluate("window.said"))
        page.context.close()

        # f) the same, the records of that file at hand: the first press starts from them
        page = fresh(browser)
        ready(page)
        page.evaluate(OPEN)
        page.evaluate("""() => {
          const A = LRFApp, SL = LRFSeedLib, ctx = { now: new Date().toISOString(), uid: A.uid, year: A.planYear(), name: '' };
          let inv = SL.emptyInventory();
          for (const k of ['a', 'b', 'c']) inv = SL.addLot(inv, { key: 'v:set-aside-' + k, unit: 'seeds', quantity: 5, status: 'usable' }, ctx);
          A.state.attic = { v: 1, rest: { seedInventory: inv }, varieties: {} };
          A.state.inventoryRead = null; A.state.inventoryAsked = null; A.state.inventoryBase = null; A.state.inventoryLoad = null;
        }""")
        first = page.evaluate(ADD)
        check("f) the first press starts from the 3 lots at hand and gives 4", first["done"] and first["lots"] == 4, first)
        check("f) with no message", not said(page, "Seed stock"), page.evaluate("window.said"))
        page.context.close()
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
