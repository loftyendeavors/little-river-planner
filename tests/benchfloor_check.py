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
    weekday = page.evaluate("(LRFApp.state.date.getDay() + 6) % 7")
    by = 1 if weekday < 6 else -1
    page.locator(f'#bnFloor [data-hook="bench-day-step"][data-by="{by}"]').focus()
    page.keyboard.press("Enter")
    page.wait_for_timeout(250)
    after = page.evaluate("""k => ({ day: LRFEngine.d2s(LRFApp.state.date), focus: document.activeElement && document.activeElement.dataset.by, jobs: [...document.querySelectorAll('#trWrap .tk-row')].map(r => r.dataset.line).join(),
      picked: [...document.querySelectorAll('#bnFloor .bnf-lot[aria-pressed="true"]')].map(b => b.dataset.key),
      stands: [...document.querySelectorAll('#bnFloor .bnf-lot')].some(b => b.dataset.key === k) })""", key)
    nxt = page.evaluate("d => LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(d[0]), d[1]))", [busiest["day"], by])
    check("another day of the week shows that day's benches, keeps the keyboard, and leaves the list of jobs as it was", after["day"] == nxt and after["focus"] == str(by) and after["jobs"] == jobs, after)
    check("the crop picked stays picked while it still stands there", after["picked"] == ([key] if after["stands"] else []), [key, after])
    d = page.evaluate(DRAWN)
    check("the next day's trays are its own count", all(k["drawn"] == min(k["count"], k["cap"]) for k in d["kinds"]), d["kinds"])

    # past the end of the week the benches go on, the jobs go with them, and the benches hold their place on the screen
    page.evaluate("LRFTraysView.benchesOn(LRFTrays.monday(LRFEngine.d2s(LRFApp.state.date)))")
    page.set_viewport_size({"width": WIDTH, "height": 360})   # short, so the page's end does not hold the benches
    page.evaluate("document.getElementById('bnFloor').scrollIntoView()")
    PLACE = "({ day: LRFEngine.d2s(LRFApp.state.date), week: LRFSowView.where().week, top: Math.round(document.getElementById('bnFloor').getBoundingClientRect().top) })"
    was = page.evaluate(PLACE)
    page.click('#bnFloor [data-hook="bench-day-step"][data-by="-1"]')
    page.wait_for_timeout(250)
    now = page.evaluate(PLACE)
    before = page.evaluate("d => LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(d), -1))", was["day"])
    check("a day back from a Monday is the week before, for the jobs too, and the benches do not jump", now["day"] == before and now["week"] < was["week"] and abs(now["top"] - was["top"]) <= 2, [was, now])
    page.set_viewport_size({"width": WIDTH, "height": 900})
    # any day from the calendar
    page.click("#bnDate")
    page.click('#tkPop .tk-cell[data-pick$="-15"]')
    page.wait_for_timeout(250)
    picked = page.evaluate(PLACE)
    check("the calendar shows the benches on the very day picked", picked["day"] == before[:8] + "15" and page.evaluate("document.getElementById('tkPop').hidden"), [before, picked])
    # the crops stand on one line at any width, and every crop can be reached
    page.evaluate("d => LRFTraysView.benchesOn(d)", busiest["day"])
    page.wait_for_timeout(250)
    LOTS = "(() => { const on = [...document.querySelectorAll('.bnf-lots > .chip')].filter(x => !x.hidden); return { lines: new Set(on.map(x => x.offsetTop)).size, past: Math.max(...on.map(x => x.getBoundingClientRect().right)) - document.querySelector('.bnf-lots').getBoundingClientRect().right, rest: document.querySelectorAll('.bnf-rest .bnf-lot').length }; })()"
    lots = page.evaluate(LOTS)
    check("the crops stand on one line and none is cut off", lots["lines"] == 1 and lots["past"] <= 1, lots)
    if lots["rest"]:
        page.click('[data-hook="bench-floor-more"]')
        last = page.locator(".bnf-rest .bnf-lot").last
        key = last.get_attribute("data-key")
        last.click()
        page.wait_for_timeout(150)
        put = page.evaluate("k => !!document.querySelector(`.bnf-lots > .bnf-lot[data-key='${k}'][aria-pressed=\"true\"]`)", key)
        check("a crop picked from the rest comes onto the line, lit", put and page.evaluate(LOTS)["lines"] == 1 and page.evaluate("document.querySelectorAll('#bnFloor .bnf-tray.hot').length") > 0, key)
        page.locator(f".bnf-lots > .bnf-lot[data-key='{key}']").click()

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
