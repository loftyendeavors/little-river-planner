"""On the benches (js/bench.js, floor): the Nursery's Week page draws the day's trays bench by bench. On the made-up farm's
busiest day the trays drawn on each kind of bench are the engine's count for that kind, as far as its benches reach, and what
they cannot take is said; no bench carries more than it holds; a day step moves the day and keeps the crop picked; with no
bench listed there is nothing to draw.
usage: python3 -I benchfloor_check.py <app-dir>          WIDTH=1280 (default) or a wider one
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
WIDTH = int(os.environ.get("WIDTH", "1280"))
failed = []
count = 0


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {json.dumps(detail, default=str)[:600]}", file=sys.stderr)


# the busiest day of the plan's year on the benches, chosen by the plan itself so the farm may change
BUSIEST = """(() => { const eng = LRFApp.state.engine, year = LRFApp.planYear(); let best = null;
  for (let d = LRFEngine.s2d(year + '-01-01'); d.getFullYear() === year; d = LRFEngine.addDays(d, 1)) {
    const pools = eng.benchDay(d).pools, used = LRFNursery.KIND_IDS.reduce((n, k) => n + (pools[k].used || 0), 0);
    if (!best || used > best.used) best = { day: LRFEngine.d2s(d), used };
  }
  return best; })()"""
DRAWN = """(() => { const eng = LRFApp.state.engine, pools = eng.benchDay(LRFApp.state.date).pools, list = eng.benchList(), s = document.getElementById('bnFloor');
  const kinds = LRFNursery.KIND_IDS.map(k => { const cap = list.filter(b => b.kind === k && b.active).reduce((n, b) => n + b.cap, 0), count = Math.round(pools[k].used || 0);
    return { kind: k, count, cap, drawn: [...s.querySelectorAll(`.bnf-house[data-pool="${k}"] .bnf-top .bnf-tray`)].length }; });
  const benches = [...s.querySelectorAll('.bnf-bench')].map(f => { const b = list.find(x => x.id === f.dataset.bench); return { cap: b.active ? b.cap : 0, drawn: f.querySelectorAll('.bnf-tray').length, named: !!f.getAttribute('aria-label') }; });
  return { day: LRFEngine.d2s(LRFApp.state.date), kinds, benches, over: s.querySelectorAll('.bnf-over').length,
    sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth }; })()"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or "/usr/bin/google-chrome", args=["--no-sandbox"])
    errors = []
    page = browser.new_context(viewport={"width": WIDTH, "height": 900}).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    busiest = page.evaluate(BUSIEST)
    check("the made-up farm has trays on the benches", busiest["used"] > 1, busiest)
    page.evaluate("d => { LRFApp.setDate(LRFEngine.s2d(d)); LRFTraysView.open('week'); }", busiest["day"])
    page.wait_for_selector("#bnFloor .bnf-bench")
    d = page.evaluate(DRAWN)
    check("the trays drawn on each kind of bench are the day's count, as far as its benches reach", all(k["drawn"] == min(k["count"], k["cap"]) for k in d["kinds"]), d["kinds"])
    check("what the benches cannot take is said under them", d["over"] == sum(1 for k in d["kinds"] if k["count"] > k["cap"]), [d["over"], d["kinds"]])
    check("no bench carries more trays than it holds", all(b["drawn"] <= b["cap"] for b in d["benches"]), d["benches"])
    check("every bench has a name a screen reader can say", all(b["named"] for b in d["benches"]))
    check("the page does not scroll sideways", not d["sideways"])

    # a crop picked stays picked when another day of the week is shown, the press keeps the keyboard, and the week's list of jobs stays
    page.click("#bnFloor .bnf-lot")
    key = page.evaluate("document.querySelector('#bnFloor .bnf-lot[aria-pressed=\"true\"]').dataset.key")
    jobs = page.evaluate("[...document.querySelectorAll('#trWrap .tk-row')].map(r => r.dataset.line).join()")
    at = page.evaluate("[...document.querySelectorAll('#bnFloor .bnf-days button')].findIndex(b => b.getAttribute('aria-pressed') === 'true')")
    to = at + 1 if at < 6 else at - 1
    page.locator("#bnFloor .bnf-days button").nth(to).focus()
    page.keyboard.press("Enter")
    page.wait_for_timeout(250)
    after = page.evaluate("""k => ({ day: LRFEngine.d2s(LRFApp.state.date), focus: [...document.querySelectorAll('#bnFloor .bnf-days button')].indexOf(document.activeElement), jobs: [...document.querySelectorAll('#trWrap .tk-row')].map(r => r.dataset.line).join(),
      picked: [...document.querySelectorAll('#bnFloor .bnf-lot[aria-pressed="true"]')].map(b => b.dataset.key),
      stands: [...document.querySelectorAll('#bnFloor .bnf-lot')].some(b => b.dataset.key === k) })""", key)
    nxt = page.evaluate("d => LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(d[0]), d[1]))", [busiest["day"], to - at])
    check("another day of the week shows that day's benches, keeps the keyboard, and leaves the list of jobs as it was", after["day"] == nxt and after["focus"] == to and after["jobs"] == jobs, after)
    check("the crop picked stays picked while it still stands there", after["picked"] == ([key] if after["stands"] else []), [key, after])
    d = page.evaluate(DRAWN)
    check("the next day's trays are its own count", all(k["drawn"] == min(k["count"], k["cap"]) for k in d["kinds"]), d["kinds"])

    # with no bench listed there is nothing to draw, and Week asks for benches
    page.evaluate("""(() => { const ids = LRFApp.state.engine.benchList().map(b => b.id);
      LRFApp.editNursery('Benches removed', n => { for (const id of ids) n = LRFNursery.removeBench(n, id); return n; }); })()""")
    page.wait_for_timeout(250)
    check("with no bench listed the benches are not drawn", page.evaluate("!document.getElementById('bnFloor') && !!document.getElementById('bnEdit') && LRFApp.state.engine.benchList().length === 0"))
    page.evaluate("LRFApp.undo()")
    page.wait_for_timeout(250)
    check("Undo brings the benches back on the page", page.evaluate("!!document.querySelector('#bnFloor .bnf-bench')"))
    check("no error on the page", not errors, errors[:3])
    browser.close()

print(json.dumps({"passed": count - len(failed), "of": count, "failed": failed}))
