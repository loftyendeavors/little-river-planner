"""The Nursery's Benches (js/benchpage.js): the page draws the day's trays bench by bench. On the made-up farm's
busiest day the trays drawn on each kind of bench are the engine's count for that kind, as far as its benches reach, and what
they cannot take is said; no bench carries more than it holds; a tray pressed says its
crop, its sowing day and the day it moves out; a day step keeps that crop open; with no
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
    return { kind: k, count, cap, drawn: [...s.querySelectorAll(`.np-bp-house[data-pool="${k}"] .np-bp-tray`)].length }; });
  const benches = [...s.querySelectorAll('.np-bp-bench')].map(f => { const b = list.find(x => x.id === f.dataset.bench); return { cap: b.active ? b.cap : 0, drawn: f.querySelectorAll('.np-bp-tray').length, named: !!f.getAttribute('aria-label') }; });
  return { day: LRFEngine.d2s(LRFApp.state.date), kinds, benches, over: s.querySelectorAll('.np-bp-over').length,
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
    page.evaluate("d => { LRFApp.setDate(LRFEngine.s2d(d)); LRFTraysView.open('benches'); }", busiest["day"])
    page.wait_for_selector("#bnFloor .np-bp-bench")
    d = page.evaluate(DRAWN)
    check("the trays drawn on each kind of bench are the day's count, as far as its benches reach", all(k["drawn"] == min(k["count"], k["cap"]) for k in d["kinds"]), d["kinds"])
    check("what the benches cannot take is said under them", d["over"] == sum(1 for k in d["kinds"] if k["count"] > k["cap"]), [d["over"], d["kinds"]])
    check("no bench carries more trays than it holds", all(b["drawn"] <= b["cap"] for b in d["benches"]), d["benches"])
    check("every bench has a name a screen reader can say", all(b["named"] for b in d["benches"]))
    check("the page does not scroll sideways", not d["sideways"])

    # a crop picked stays picked when another day of the week is shown, and the press keeps the keyboard
    key = page.evaluate("document.querySelector('#bnFloor .np-bp-tray').dataset.crop")
    page.click("#bnFloor .np-bp-tray")
    said = page.evaluate("""(() => { const el = document.querySelector('#bnFloor .np-bp-tray[data-one]'), lot = document.querySelector('.np-bp-lot[data-first]'), eng = LRFApp.state.engine;
      const it = eng.benchDay(LRFApp.state.date, true).items.filter(i => i.kind + '|' + i.p.cropId === el.dataset.crop).find(i => lot.textContent.includes('Sown' + LRFUI.day(i.r.sow || i.r.field)) && lot.textContent.includes('Moves out' + LRFUI.day(i.release)));
      return { crop: !!document.querySelector('.np-bp-side h3').textContent, match: !!it, text: lot.textContent }; })()""")
    check("a tray pressed says its crop, the day it was sown and the day it moves out", said["crop"] and said["match"], said)
    weekday = page.evaluate("(LRFApp.state.date.getDay() + 6) % 7")
    by = 1 if weekday < 6 else -1
    page.locator(f'#nuHead [data-hook="bench-day-step"][data-by="{by}"]').focus()
    page.keyboard.press("Enter")
    page.wait_for_timeout(250)
    after = page.evaluate("""k => ({ day: LRFEngine.d2s(LRFApp.state.date), focus: document.activeElement && document.activeElement.dataset.by,
      picked: [...new Set([...document.querySelectorAll('#bnFloor .np-bp-tray[data-on]')].map(b => b.dataset.crop))],
      stands: [...document.querySelectorAll('#bnFloor .np-bp-tray')].some(b => b.dataset.crop === k) })""", key)
    nxt = page.evaluate("d => LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(d[0]), d[1]))", [busiest["day"], by])
    check("another day of the week shows that day's benches, and keeps the keyboard", after["day"] == nxt and after["focus"] == str(by), after)
    check("the crop pressed stays lit while it still stands there", after["picked"] == ([key] if after["stands"] else []), [key, after])
    d = page.evaluate(DRAWN)
    check("the next day's trays are its own count", all(k["drawn"] == min(k["count"], k["cap"]) for k in d["kinds"]), d["kinds"])

    # past the end of the week the benches go on, and the jobs go with them
    page.evaluate("LRFTraysView.benchesOn(LRFTrays.monday(LRFEngine.d2s(LRFApp.state.date)))")
    PLACE = "({ day: LRFEngine.d2s(LRFApp.state.date), week: LRFSowView.where().week })"
    was = page.evaluate(PLACE)
    page.click('#nuHead [data-hook="bench-day-step"][data-by="-1"]')
    page.wait_for_timeout(250)
    now = page.evaluate(PLACE)
    before = page.evaluate("d => LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(d), -1))", was["day"])
    check("a day back from a Monday is the week before, for the jobs too", now["day"] == before and now["week"] < was["week"], [was, now])
    # any day from the calendar
    page.click("#bnDate")
    page.click('#tkPop .tk-cell[data-pick$="-15"]')
    page.wait_for_timeout(250)
    picked = page.evaluate(PLACE)
    check("the calendar shows the benches on the very day picked", picked["day"] == before[:8] + "15" and page.evaluate("document.getElementById('tkPop').hidden"), [before, picked])
    # with no bench listed there is nothing to draw, and the page asks for benches
    page.evaluate("""(() => { const ids = LRFApp.state.engine.benchList().map(b => b.id);
      LRFApp.editNursery('Benches removed', n => { for (const id of ids) n = LRFNursery.removeBench(n, id); return n; }); })()""")
    page.wait_for_timeout(250)
    check("with no bench listed the benches are not drawn", page.evaluate("!document.getElementById('bnFloor') && !!document.getElementById('bnEdit') && LRFApp.state.engine.benchList().length === 0"))
    page.evaluate("LRFApp.undo()")
    page.wait_for_timeout(250)
    check("Undo brings the benches back on the page", page.evaluate("!!document.querySelector('#bnFloor .np-bp-bench')"))
    check("no error on the page", not errors, errors[:3])
    browser.close()

print(json.dumps({"passed": count - len(failed), "of": count, "failed": failed}))
