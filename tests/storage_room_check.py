"""Browser storage running out (#223): the page warns once as the stored plan nears the room a browser gives a site, and when
a save is refused for room, the save indicator and a message name the cause and the way out, once.
usage: python3 -I storage_room_check.py <app-dir>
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


# every message the page shows, in order, kept by a stand-in beside the real one
WATCH = """() => {
  window.said = [];
  const host = document.getElementById('toast');
  new MutationObserver(() => { const t = host.querySelector('span'); if (t && window.said[window.said.length - 1] !== t.textContent) window.said.push(t.textContent); }).observe(host, { childList: true, subtree: true });
}"""
EDIT = "pct => LRFApp.setWeeklyOverplanting(pct)"


def saved(page):
    page.wait_for_function("!LRFApp.state.saving && document.getElementById('saveState') && !/Saving/.test(document.getElementById('saveState').textContent)")
    page.wait_for_timeout(1200)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 1000})
    page = context.new_page()
    page.set_default_timeout(20000)
    try:
        page.goto(url)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate(WATCH)
        page.evaluate(EDIT, 5)
        saved(page)
        check("a plan of ordinary size gives no warning", not any("close to full" in s for s in page.evaluate("window.said")), page.evaluate("window.said"))

        # the plan grown past the warning's mark (2,000,000 characters), then saved twice
        page.evaluate("() => { LRFApp.state.plan.settings.padding = 'x'.repeat(2100000); }")
        page.evaluate(EDIT, 6)
        saved(page)
        page.evaluate(EDIT, 7)
        saved(page)
        warned = [s for s in page.evaluate("window.said") if "close to full" in s]
        check("a plan past the mark is warned of once in a session", len(warned) == 1, page.evaluate("window.said"))
        check("the warning says what to do", bool(warned) and "Download a backup" in warned[0] and "folder" in warned[0])
        page.evaluate("() => { delete LRFApp.state.plan.settings.padding; }")

        # the browser refuses the plan for room, twice
        page.evaluate("""() => {
          const real = Storage.prototype.setItem;
          window.realSetItem = real;
          Storage.prototype.setItem = function (key, value) {
            if (key === 'lrf-next:plan') { const e = new Error('The quota has been exceeded.'); Object.defineProperty(e, 'name', { value: 'QuotaExceededError' }); throw e; }
            return real.call(this, key, value);
          };
        }""")
        page.evaluate(EDIT, 8)
        saved(page)
        label = page.evaluate("document.getElementById('saveState').textContent")
        title = page.evaluate("document.getElementById('saveState').title || (document.getElementById('saveState').querySelector('[title]') || {}).title || ''")
        check("a save refused for room says the browser is full", "Browser full" in label, label)
        check("and its detail names the way out", "Download a backup" in title, title)
        page.evaluate(EDIT, 9)
        saved(page)
        full = [s for s in page.evaluate("window.said") if "no room left" in s]
        check("the message that the browser is full is shown once", len(full) == 1, page.evaluate("window.said"))
        # a plan whose seed log holds two whole copies of a lot in each line (an older build's) is slimmed as it is opened and
        # stored so: the counts as they were, the stored plan shorter (#223)
        page.evaluate("() => { Storage.prototype.setItem = window.realSetItem || Storage.prototype.setItem; }")
        page.reload()
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        opened = page.evaluate("""(async () => {
          // start-up may still be fetching the stock; loadInventory then answers at once, so wait for the stock itself
          const stocked = () => { const i = LRFApp.state.plan.seedInventory || LRFApp.inventoryNow(); return !!(i && i.adjustments && i.adjustments.length); };
          if (LRFApp.loadInventory) await LRFApp.loadInventory();
          for (let waited = 0; !stocked() && waited < 15000; waited += 50) await new Promise(r => setTimeout(r, 50));
          const plan = JSON.parse(JSON.stringify(LRFApp.state.plan)), inv = plan.seedInventory = JSON.parse(JSON.stringify(plan.seedInventory || LRFApp.inventoryNow()));
          if (!inv || !inv.adjustments || !inv.adjustments.length) return { none: true };
          inv.adjustments = inv.adjustments.map(e => { const lot = inv.lots.find(l => l.id === e.lotId) || {}; return { ...e, before: e.before ? { ...lot, quantity: e.before.quantity, audit: 'x'.repeat(300) } : null, after: { ...lot, quantity: (e.after || lot).quantity, audit: 'x'.repeat(300) } }; });
          delete plan.lrfNext;
          const wide = JSON.stringify(inv).length, counts = JSON.stringify(inv.lots.map(l => [l.id, l.quantity]));
          await LRFApp.importBackup(new File([JSON.stringify(plan)], 'older.json', { type: 'application/json' }), { asked: true });
          await new Promise(r => setTimeout(r, 1500));
          const now = LRFApp.state.plan.seedInventory, stored = JSON.parse(localStorage.getItem('lrf-next:plan') || '{}').seedInventory || {};
          return { wide, slim: JSON.stringify(now).length, storedSlim: JSON.stringify(stored).length, same: JSON.stringify(now.lots.map(l => [l.id, l.quantity])) === counts,
            lines: now.adjustments.every(e => !e.after || Object.keys(e.after).length <= 3) };
        })()""")
        check("a plan opened with an older, whole-copy seed log is slimmed: counts as they were, every line short", bool(opened.get("same") and opened.get("lines")) and (opened.get("slim") or 10 ** 9) < (opened.get("wide") or 0) * 0.6, opened)
        check("and stored slimmed", (opened.get("storedSlim") or 10 ** 9) < (opened.get("wide") or 0) * 0.6, opened)
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
