"""A Season with Scout (#1770, js/yearwalk.js): the walk through the plan's year, on a laptop and by thumb. Every stop can be reached and says its
own line, a week opened there sells what the Forecast says, its keys lead to that week, Back closes one thing at a time, the plan is the same
after, and a browser that can't paint it still shows the picture.
usage: python3 -I year_walk_check.py <app> [pictures folder]     env: ONLY=390"""
import functools
import http.server
import json
import os
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


app = Path(sys.argv[1]).resolve()
shots = Path(sys.argv[2]) if len(sys.argv) > 2 else None
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(app)))
threading.Thread(target=server.serve_forever, daemon=True).start()
HOME = f"http://127.0.0.1:{server.server_port}/index.html"
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
passed, failed, errors = [], [], []
WHERE = "LRFYearWalk.where()"
# what the Forecast has for the Monday to Sunday that holds a day
FORECAST = """day => { const E = LRFEngine, m = LRFForecast.kept(LRFApp.state.engine, { use: 'commercial' }), i = Math.round(day), from = i - (m.date(i).getDay() + 6) % 7;
  return Math.round(m.rows.reduce((n, row) => n + LRFForecast.sum(row.value, from, from + 6), 0)); }"""


def check(name, ok, detail=None):
    passed.append(name) if ok else failed.append([name, detail])


def run(p, width, paints):
    phone = width < 500
    name = lambda text: f"{text}, {width} wide{'' if paints else ', nothing to paint with'}"
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    ctx = browser.new_context(viewport={"width": width, "height": 844 if phone else 720}, is_mobile=phone, has_touch=phone, timezone_id="America/New_York")
    page = ctx.new_page()
    page.set_default_timeout(30000)
    page.on("pageerror", lambda e: errors.append([width, str(e)]))
    ev, hook = page.evaluate, lambda h: page.locator(f'[data-hook="{h}"]')
    if not paints:
        page.add_init_script("const was = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return /webgl/.test(kind) ? null : was.call(this, kind, ...more); };")

    def picture(what):
        if shots:
            shots.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(shots / f"{what}-{width}.png"))

    def press_line():
        """The line in sight, once it has come up: pressed sooner, the press is tried again after scrolling, and scrolling here is walking on."""
        page.wait_for_function("(el => el && getComputedStyle(el).opacity === '1')(document.querySelector('.np-yearwalk-say[data-on]'))")
        page.locator(".np-yearwalk-say[data-on] b").click()

    page.goto(HOME)
    page.wait_for_function("window.LRFApp?.state.ready")
    key = ev("LRFApp.contentKey()")
    if phone:
        page.click("#phoneBar [data-place=map]")   # a second page: on the first one of a visit, the browser's Back leaves the planner
        page.wait_for_function("LRFApp.state.view === 'map' && history.state?.n > 0")
        page.click("#phoneBar [data-place=more]")
        hook("more-year").click()
    else:
        ev("LRFFarmPage.open()")
        hook("year-open").click()
    page.wait_for_function(f"{WHERE}.painted")
    if not paints:
        ok = page.wait_for_function("[...document.querySelectorAll('.np-yearwalk-flat img')].every(i => i.complete && i.naturalWidth > 0)")
        check(name("the painting and Scout are there all the same"), bool(ok))

    # ── every stop, by the arrow key ──
    nodes = ev("LRFYearWalk.nodes().map(({ i, title }) => ({ i, title }))")
    page.keyboard.press("Home")
    page.wait_for_function(f"{WHERE}.stop?.kind === 'open' && {WHERE}.at < 0.01")
    walked = []
    for n in range(1, len(nodes)):
        page.keyboard.press("ArrowRight")
        page.wait_for_function(f"n => Math.abs({WHERE}.at - n) < 0.01 && {WHERE}.stop", arg=n)
        line = page.locator(".np-yearwalk-say[data-on]")
        box = line.bounding_box()
        walked.append({"title": line.locator("b").inner_text(), "day": round(ev(f"{WHERE}.day")), "n": line.count(), "in": box["x"] >= 0 and box["y"] >= 0 and box["x"] + box["width"] <= width})
        if n in (2, 8):
            picture(f"stop-{n}")
    check(name("every stop is reached on its own day and says its own line, in sight"), all(w["title"] == x["title"] and w["day"] == x["i"] and w["n"] == 1 and w["in"] for w, x in zip(walked, nodes[1:])) and len(walked) == len(nodes) - 1, [walked, nodes])

    # ── a week, held to the Forecast, and followed along the hill ──
    best = next(n for n, x in enumerate(nodes) if x["title"] == "Best week of picking")
    ev("n => { const r = document.querySelector('.np-yearwalk-road'); r.scrollTo({ top: n * r.clientHeight * 0.9, behavior: 'instant' }); }", best)
    page.wait_for_function(f"n => Math.abs({WHERE}.at - n) < 0.01 && {WHERE}.stop", arg=best)
    press_line()
    worth = lambda: int("".join(c for c in hook("year-week-worth").text_content() if c.isdigit()))
    sells = ev(FORECAST, nodes[best]["i"])
    check(name("the week pressed sells what the Forecast says"), worth() == sells, [worth(), sells])
    check(name("and names its crops and jobs"), hook("year-week-crop").count() > 0 and hook("year-week-job").count() > 0)
    page.wait_for_timeout(400)
    picture("week")
    if not phone:
        bar = hook("year-bar").bounding_box()
        page.mouse.click(bar["x"] + bar["width"] * 0.55, bar["y"] + bar["height"] / 2)
        page.wait_for_function(f"Math.abs({WHERE}.day - 0.55 * 364) < 2")
        page.wait_for_function("d => document.querySelector('.np-yearwalk-week h2').textContent !== d", arg=ev(f"new Date(2027, 0, 1 + {nodes[best]['i']}).toDateString()"))
        now = ev(FORECAST, ev(f"{WHERE}.day"))
        check(name("a press on the hill goes to that day, and the open week with it"), worth() == now, [worth(), now])

    # ── back out: the week first, then the walk ──
    ev("history.back()") if phone else page.keyboard.press("Escape")
    page.wait_for_function("!document.querySelector('.np-yearwalk').hasAttribute('data-week')")
    check(name("Back closes the week and leaves the walk"), ev("document.querySelector('.np-yearwalk').open"))
    if paints:
        ev("n => { const r = document.querySelector('.np-yearwalk-road'); r.scrollTo({ top: n * r.clientHeight * 0.9, behavior: 'instant' }); }", 1)
        page.wait_for_function(f"Math.abs({WHERE}.at - 1) < 0.01")
        hook("year-play").click()
        page.wait_for_function(f"{WHERE}.walks")
        page.wait_for_function(f"{WHERE}.at > 1.98")
        check(name("the year walks by itself, and stands still when pressed again"), hook("year-play").get_attribute("aria-label") == "Stand still")
        hook("year-play").click()
        page.wait_for_function(f"!{WHERE}.walks")
    press_line()
    day = ev(f"LRFEngine.d2s(new Date(2027, 0, 1 + Math.round({WHERE}.day)))")
    hook("year-to-tasks").click()
    page.wait_for_function("LRFApp.state.view === 'sow'")
    check(name("Open in Tasks closes the walk and shows that week"), not ev("document.querySelector('.np-yearwalk').open") and ev("LRFSowView.where().week") == ev("d => LRFTrays.monday(d)", day), [ev("LRFSowView.where()"), day])
    check(name("the plan is the same after"), ev("LRFApp.contentKey()") == key)
    ctx.close()
    browser.close()


with sync_playwright() as p:
    for width, paints in ((1280, True), (390, True), (390, False)):
        if os.environ.get("ONLY") and str(width) not in os.environ["ONLY"].split(","):
            continue
        try:
            run(p, width, paints)
        except Exception as e:
            check(f"the run reached its end, {width} wide, paints {paints}", False, str(e)[:600])
check("no script failed", not errors, errors[:6])
print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": [f[0] for f in failed], "details": failed}, ensure_ascii=False, default=str))
