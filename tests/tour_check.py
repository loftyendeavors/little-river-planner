"""Scout's tour (#1296, js/tour.js): the five stops and the other pages on the planner's own pages, in a practice copy. Every stop points at a
thing that is there, the grower's own press and Next both go on, nothing of the plan changes, and it is taken up where it was left.
usage: python3 -I tour_check.py <app> [pictures folder]     env: ONLY=390"""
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
SETUP = (Path(__file__).resolve().parent / "practicefarm_setup.cjs").read_text(encoding="utf-8").split("module.exports = ")[1].rstrip().rstrip(";")
passed, failed, errors = [], [], []


def check(name, ok, detail=None):
    passed.append(name) if ok else failed.append([name, detail])


# What she stands at: the count, her line, the box of the thing that is lifted (its ring, for a job), and whether it can be seen beside her card
STOP = """() => {
  const card = document.querySelector('.np-tour').getBoundingClientRect(), light = document.querySelector('.np-tour-light'), el = document.querySelector('.np-tour-lift');
  const box = (el ? el.querySelector('.np-ring') || el : light).getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
  const lit = !!el || !light.hidden, at = [Math.max(box.left, 4), Math.min(box.right, innerWidth - 4), Math.max(box.top, 0), Math.min(box.bottom, innerHeight)];
  const over = Math.max(0, Math.min(card.right, at[1]) - Math.max(card.left, at[0])) * Math.max(0, Math.min(card.bottom, at[3]) - Math.max(card.top, at[2]));
  return { count: document.querySelector('.np-tour small').textContent, line: document.querySelector('.np-tour-say').textContent, x, y, lit, view: LRFApp.state.view, jobs: LRFScoutGuide.day().jobs,
    seen: lit && at[1] > at[0] && at[3] > at[2] && over < 0.35 * (at[1] - at[0]) * (at[3] - at[2]), whole: card.left >= 0 && card.top >= 0 && card.right <= innerWidth && card.bottom <= innerHeight,
    small: [...document.querySelectorAll('.np-tour button')].filter(b => b.offsetHeight < 48 || b.offsetWidth < 48).length };
}"""
COPY = "window.LRFPutAway?.on && document.body.dataset.copy === 'ready'"
OWN = "window.LRFApp?.state.ready && !LRFPutAway.on"


def run(p, width):
    phone = width < 500
    name = lambda text: f"{text}, {width} wide"
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": width, "height": 844 if phone else 800}, is_mobile=phone, has_touch=phone, timezone_id="America/New_York", reduced_motion="reduce")
    page = ctx.new_page()
    page.set_default_timeout(30000)
    page.on("pageerror", lambda e: errors.append([width, str(e)]))
    ev, hook = page.evaluate, lambda h: page.locator(f'[data-hook="{h}"]')
    press = lambda s: page.touchscreen.tap(s["x"], s["y"]) if phone else page.mouse.click(s["x"], s["y"])
    held = "JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== 'lrf-next:tour').sort())"

    def stop(count):
        """Her card at this count, once the thing she names has come up off the page and stands still."""
        page.wait_for_function("c => document.querySelector('.np-tour small')?.textContent === c", arg=count)
        page.wait_for_function("""() => { const light = document.querySelector('.np-tour-light'), el = document.querySelector('.np-tour-lift'), r = (el || light).getBoundingClientRect(), at = [r.x, r.y, r.width].join();
          const still = (el || !light.hidden) && window._at === at; window._at = at; return still; }""", polling=300)
        return ev(STOP)

    def picture(what):
        if shots:
            shots.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(shots / f"{what}-{width}.png"))

    def sound(stops):
        return [s for s in stops if not (s["lit"] and s["seen"] and s["whole"]) or s["small"]]

    page.goto(HOME)
    page.wait_for_function(OWN)
    ev(f"LRFApp.saveWaterFeed(({SETUP})(LRFApp.state.plan, LRFWaterFeed, LRFDosatrons), 'Set up')")
    ev("LRFApp.kept()")
    page.wait_for_function("!LRFApp.pending()")
    page.reload()
    page.wait_for_function(OWN)
    key, before = ev("LRFApp.contentKey()"), ev(held)
    check(name("a farm that brought its plan along is not asked"), page.locator(".np-tour").count() == 0)

    # ── the grower's own presses, as far as the garden ──
    ev("LRFFarmPage.open()")
    hook("tour-open").click()
    page.wait_for_function(COPY)
    ev("() => { window._said = []; const D = LRFScoutDay, was = D.speak; D.speak = (text, opts) => { _said.push(text); return was(text, { ...opts, service: null }); }; }")
    walked = []
    for n in range(1, 4):
        walked.append(stop(f"{n} of 5"))
        picture(f"stop-{n}")
        press(walked[-1])
    walked.append(stop("4 of 5"))
    picture("stop-4")
    check(name("a tick, Undo and Map are each pressed on the page itself, and she goes on"), [s["view"] for s in walked] == ["sow", "sow", "sow", "map"] and walked[1]["jobs"] == walked[0]["jobs"] - 1 and walked[2]["jobs"] == walked[0]["jobs"], walked)
    check(name("what she says is what is written"), len(ev("_said")) >= 2 and all(line in [s["line"] for s in walked] for line in ev("_said")), ev("_said"))
    hook("tour-quiet").click()
    said = ev("_said.length")
    check(name("nothing slides for a grower who wants less motion"), ev("parseFloat(getComputedStyle(document.querySelector('.np-tour-light')).transitionDuration)") == 0)

    # ── left at the garden, and taken up there another day ──
    hook("tour-stop").click()
    page.wait_for_function(OWN)
    check(name("leaving the tour gives back the plan as it was, with nothing kept but where she stood"), ev("LRFApp.contentKey()") == key and ev(held) == before and "tour" not in page.url and "practice" not in page.url and page.locator(".np-tour").count() == 0, page.url)
    ev("LRFFarmPage.open()")
    door = hook("tour-open").inner_text()
    hook("tour-open").click()
    page.wait_for_function(COPY)
    again = stop("4 of 5")
    check(name("it is taken up at the garden, still quiet"), "stop 4 of 5" in door and again["view"] == "map" and hook("tour-quiet").get_attribute("aria-pressed") == "true", [door, again])
    press(again)
    walked.append(stop("5 of 5"))
    opened = ev("!!LRFMapPage.acts().garden.now")
    check(name("a garden pressed on the Map opens"), bool(opened), opened)
    hook("tour-back").click()
    stop("4 of 5")
    hook("tour-next").click()
    walked.append(stop("5 of 5"))
    press(walked[-1])
    page.wait_for_function("document.querySelector('.np-tour small').textContent === 'All 5 done'")
    check(name("Back and Next go the same way, and Harvest is open at the end"), ev("LRFApp.state.view") in ("pick", "harvest"), ev("LRFApp.state.view"))
    check(name("every stop points at something in sight, with her card beside it and keys for a thumb"), not sound(walked), sound(walked))
    picture("end")

    # ── the other pages, by Next ──
    offered, counts, others = hook("tour-page").evaluate_all("l => l.map(b => b.dataset.page)"), {}, []
    for which in offered:
        page.click(f'[data-hook="tour-page"][data-page="{which}"]')
        hook("tour-next").wait_for()
        head, total = page.locator(".np-tour small").inner_text().split(", 1 of ")
        counts[which] = int(total)
        for n in range(1, int(total) + 1):
            others.append(stop(f"{head}, {n} of {total}"))
            picture(f"{which}-{n}")
            hook("tour-next").click()
        hook("tour-done").wait_for()
    check(name("each other page is shown, every stop of it"), counts == {"plan": 3, "nursery": 3, "houses": 2, "field": 2, "water": 2, "seed": 3}, counts)
    check(name("every stop of the other pages points at something in sight"), not sound(others), sound(others))
    hook("tour-done").click()
    page.wait_for_function(OWN)
    check(name("the plan is the same after the whole tour"), ev("LRFApp.contentKey()") == key and ev(held) == before)

    # ── a farm without some parts, and a grower's first plan ──
    ev("LRFApp.setFeatures({ water: false, climate: false, nursery: false })")
    ev("LRFApp.kept()")
    page.wait_for_function("!LRFApp.pending()")
    ev("LRFFarmPage.open()")
    hook("tour-open").click()
    page.wait_for_function(COPY)
    hook("tour-done").wait_for()
    left = hook("tour-page").evaluate_all("l => l.map(b => b.dataset.page)")
    check(name("a page whose part of the farm is left out is not offered"), not {"water", "houses", "nursery"} & set(left) and {"plan", "seed"} <= set(left), left)
    hook("copy-leave").click()
    page.wait_for_function(OWN)
    ev("() => { localStorage.removeItem('lrf-next:tour'); LRFApp.state.plan.lrfNext.source = 'new'; LRFSowView.openPage('sow'); LRFApp.emit('view'); }")
    hook("tour-show").wait_for()
    picture("offer")
    ev("LRFUI.toast('Your last change isn’t saved yet')")
    check(name("while she asks, a warning about the real plan is seen"), page.locator(".np-toast", has_text="isn’t saved yet").is_visible())
    if page.locator("#phoneBar [data-place=more]").is_visible():
        page.click("#phoneBar [data-place=more]")
        check(name("More is not covered while she asks"), not page.locator(".np-tour").is_visible() and page.locator("#morePage").is_visible())
    ev("LRFSowView.openPage('timeline')")
    gone = page.locator(".np-tour").count()
    ev("LRFSowView.openPage('sow')")
    hook("tour-not-now").click()
    ev("LRFApp.emit('view')")
    check(name("a grower's first plan is asked on Today alone, and once"), gone == 0 and page.locator(".np-tour").count() == 0, gone)
    ctx.close()
    browser.close()


with sync_playwright() as p:
    for width in map(int, os.environ.get("ONLY", "1280,390").split(",")):
        try:
            run(p, width)
        except Exception as e:
            check(f"the run reached its end, {width} wide", False, str(e)[:600])
check("no script failed", not errors, errors[:6])
print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": [f[0] for f in failed], "details": failed}, ensure_ascii=False, default=str))
