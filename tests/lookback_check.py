"""Look Back on the Forecast (js/lookback.js, js/lookbackpage.js), in a real browser on the made-up farm.
First as it stands on June 14, 2027 with one week of the Forecast kept: the page says from which day there is something to look back on.
Then a season put in: what the Forecast said each Monday, and a harvest for every week but one, looked back on from Monday, November 29.
  first crop    seven to three weeks before, half as much again was forecast of every other week; from two weeks before on, what was picked
  second        picked at 0.68 of its forecast, whenever it was made
  third         most of its weeks not written down
  every other   picked as forecast
The rules under test: each stands where it belongs; pressing a distance or a week changes the figures and saves nothing; a phone shows the
crops first and one crop after, with a way back.
usage: python3 -I lookback_check.py <app-dir> [folder for stills]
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


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
stills = sys.argv[2] if len(sys.argv) > 2 else None
failed, count = [], 0


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {json.dumps(detail, default=str)[:900]}", file=sys.stderr)


SEASON = """() => {
  const A = LRFApp, eng = A.state.engine, m = LRFForecast.kept(eng, { year: 2027, use: 'commercial' }), E = LRFEngine, plus = (key, n) => E.d2s(E.addDays(E.s2d(key), n));
  const weeks = LRFForecast.periods(m, 'week').filter(c => c.key >= '2027-03-15' && c.key < '2027-11-29'), of = (r, c) => LRFForecast.sum(r.picked, c.i0, c.i1);
  const long = m.rows.filter(r => r.group === 'produce' && weeks.filter(c => of(r, c) >= 4).length >= 9 && !r.key.split('|')[2]).slice(0, 3), [first, second, third] = long;
  let book = null;
  for (let on = '2027-01-04'; on <= '2027-11-29'; on = plus(on, 7)) book = LRFForecastLog.keep(book, eng, new Date(on + 'T09:00:00'));
  for (const [on, rec] of Object.entries(book.forecasts)) {
    const row = rec.rows[first.key];
    for (const k of Object.keys(row || {})) if (+k >= 3 && Math.round((E.s2d(plus(on, 7 * k)) - E.s2d('2027-01-04')) / 604800000) % 2) row[k] = Math.round(row[k] * 150) / 100;
  }
  const entries = [];
  let hole = '';
  for (const r of m.rows) for (const [i, c] of weeks.entries()) {
    const n = of(r, c), x = r.plantings[0];
    if (!(n > 0) || (r === third && i % 4)) continue;
    if (r === first && !hole && n > 2 && i > 14) { hole = c.key; continue; }
    entries.push({ id: 'h' + r.key + c.key, plantingId: x.p.id, cropId: r.cropId, date: plus(c.key, 2), unit: r.unit, ...(r.key.split('|')[2] ? { thing: r.key.split('|')[2] } : {}), marketable: Math.round(n * (r === second ? 0.68 : 1) * 100) / 100, culls: 0 });
  }
  A.commit('A season', [{ kind: 'own', key: 'waterFeed', before: A.state.plan.lrfNext.waterFeed, after: { ...A.state.plan.lrfNext.waterFeed, ...book } }, { kind: 'own', key: 'harvestEntries', before: A.state.plan.lrfNext.harvestEntries || null, after: entries }]);
  return { first: first.key, second: second.key, third: third.key, hole };
}"""
CROPS = "[...document.querySelectorAll('[data-hook=\"lb-crop\"]')].map(b => [b.dataset.key, b.lastElementChild.textContent])"
SUMS = "[...document.querySelectorAll('.np-lb-sums b')].map(b => +b.textContent.replace(/,/g, ''))"
PLAN = "JSON.stringify(LRFApp.state.plan)"


def opened(browser, at, width, height, **more):
    context = browser.new_context(viewport={"width": width, "height": height}, timezone_id="America/New_York", **more)
    page = context.new_page()
    page.set_default_timeout(20000)
    page.on("pageerror", lambda e: wrong.append(str(e)))
    page.clock.install(time=at)
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    page.wait_for_function("((LRFApp.state.plan.lrfNext || {}).waterFeed || {}).forecasts")
    return page


def look(page):
    page.evaluate("LRFSowView.openPage('harvest')")
    page.locator('.np-seg[aria-label="What to show"] button').last.click()


def still(page, name):
    if stills:
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(stills, name + ".png"))


wrong = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    try:
        page = opened(browser, "2027-06-14T08:00:00-04:00", 1280, 800)
        look(page)
        early = page.locator('[data-hook="lb-early"]')
        led = page.evaluate("(() => { const m = LRFHarvestView.model('commercial'), r = LRFLookBack.read(m, LRFApp.state.engine, LRFApp.state.plan.lrfNext.waterFeed, { today: LRFApp.today() }); return { rows: r.rows.length, day: LRFUI.day(LRFEngine.s2d(r.from.day)), first: r.from.week, name: LRFUI.cropName(r.from.row.name) }; })()")
        said = early.inner_text()
        check("one week kept: no crop is judged, and the page names the first crop and the day it can be read from", led["rows"] == 0 and led["first"] >= "2027-08-02" and led["day"] in said and led["name"] in said, [led, said])
        still(page, "early")
        # a promise from another year, or by a unit the crop is no longer sold by, is shown with its Undo where there is nothing to look back on
        hold = "keys => LRFApp.commit('Promise', [{ kind: 'settings', before: LRFApp.state.plan.settings, after: keys.reduce((s, k) => LRFPromise.put(s, k, 2), LRFApp.state.plan.settings) }], { unchecked: true })"
        kept_now = "Object.keys(LRFApp.state.plan.settings.promised || {})"
        key = page.evaluate("LRFHarvestView.model('commercial').rows.find(r => r.group !== 'micro' && !r.thing).key")
        old = key.split("|")[0] + "|case"
        page.evaluate(hold, [key, old])
        held = page.locator('[data-hook="lb-held"]')
        check("nothing to look back on: the promises that stand are listed, one crop's two units told apart", held.count() == 2 and all("2 weeks ahead" in t for t in held.all_inner_texts()) and "(case)" in " ".join(held.all_inner_texts()), held.all_inner_texts())
        still(page, "early-held")
        page.locator(f'[data-hook="lb-held"][data-key="{old}"] [data-hook="lb-held-undo"]').click()
        check("its Undo takes that one back, and leaves the other", page.evaluate(kept_now) == [key] and held.count() == 1, page.evaluate(kept_now))

        for name, size in (("laptop", (1280, 800)), ("wide", (1707, 842))):
            page = opened(browser, "2027-11-29T08:00:00-05:00", *size, device_scale_factor=2 if stills else 1)
            made = page.evaluate(SEASON)
            look(page)
            crops = dict(page.evaluate(CROPS))
            check(f"{name}: the first crop can be promised two weeks ahead, the second gave 32% less, and the third is not judged", crops.get(made["first"]) == "2 weeks" and crops.get(made["second"]) == "32% less" and made["third"] not in crops, [made, crops])
            check(f"{name}: every other crop is good seven weeks ahead", len(crops) > 5 and all(v == "7 weeks" for k, v in crops.items() if k not in (made["first"], made["second"])), crops)
            page.evaluate(hold, [made["third"]])
            check(f"{name}: a crop with too few weeks keeps its promise in the list, with its Undo", page.locator('[data-hook="lb-held"]').count() == 1 and page.locator('[data-hook="lb-held"]').get_attribute("data-key") == made["third"])
            still(page, name + "-held")
            page.locator('[data-hook="lb-held-undo"]').click()
            check(f"{name}: taken back, nothing is promised", page.locator('[data-hook="lb-held"]').count() == 0 and page.evaluate(kept_now) == [])
            dark = page.evaluate("[...document.querySelectorAll('[data-hook=\"lb-lead\"]')].filter(b => b.dataset.good === 'true').map(b => b.dataset.lead)")
            check(f"{name}: the two distances to rely on are the dark ones", dark == ["2", "1"], dark)
            check(f"{name}: it opens on the crop to wait with", page.locator('[data-hook="lb-crop"][aria-current="true"]').get_attribute("data-key") == made["first"])
            short = "document.querySelectorAll('.np-lb-week[data-short]').length"
            pressed = page.locator('[data-hook="lb-lead"][aria-pressed="true"]')
            poor = page.evaluate(short)
            check(f"{name}: it opens on the first distance that did not hold, and its short weeks are the pale ones", pressed.get_attribute("data-lead") == "3" and poor > 1 and page.evaluate(SUMS)[2] == poor, [pressed.get_attribute("data-lead"), poor])
            still(page, name + "-open")
            page.locator('[data-hook="lb-lead"][data-lead="7"]').click()
            plan = page.evaluate(PLAN)
            far = page.evaluate(SUMS)
            still(page, name + "-seven")
            page.locator('[data-hook="lb-lead"][data-lead="2"]').click()
            near = page.evaluate(SUMS)
            check(f"{name}: two weeks before, the forecast is what was picked; seven weeks before it was more, and what was picked is the same", far[0] > near[0] * 1.1 and near[0] == near[1] == far[1] and page.evaluate(short) == 0 and len(near) == 2, [far, near])
            still(page, name + "-two")
            slide = page.locator('[data-hook="lb-week"]')
            slide.press("Home")
            first = slide.get_attribute("aria-valuetext")
            slide.press("ArrowRight")
            check(f"{name}: the arrow keys step from week to week", first != slide.get_attribute("aria-valuetext") and "forecast two weeks before" in first, first)
            hole = page.locator('.np-lb-week[data-state="unwritten"]')
            box = hole.bounding_box()
            page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            check(f"{name}: a press opens the week under the pointer: the one nobody wrote down, which is said and not drawn as nothing picked", hole.count() == 1 and hole.get_attribute("data-at") is not None and "nothing written down" in slide.get_attribute("aria-valuetext"), [made["hole"], slide.get_attribute("aria-valuetext")])
            fit = page.evaluate("[...document.querySelectorAll('.np-lb > section')].map(s => [s.scrollWidth - s.clientWidth, document.documentElement.scrollHeight - innerHeight])")
            check(f"{name}: nothing is wider than its card, and the page does not scroll", all(a <= 0 and b <= 0 for a, b in fit), fit)
            page.locator(f'[data-hook="lb-crop"][data-key="{made["second"]}"]').click()
            check(f"{name}: looking saves nothing", page.evaluate(PLAN) == plan)
            check(f"{name}: a crop whose yield is off has no promise to make", page.locator('[data-hook="lb-promise"]').count() == 0)
            page.locator(f'[data-hook="lb-crop"][data-key="{made["first"]}"]').click()
            kept, sent = "LRFApp.state.plan.settings.promised || null", "(() => { const p = LRFApp.state.plan, k = %s; return [LRFPromise.list(p, LRFApp.state.engine)[k.split('|')[0]] || 0]; })()" % json.dumps(made["first"])
            before = page.evaluate(sent)
            still(page, name + "-promise")
            page.locator('[data-hook="lb-promise"]').click()
            check(f"{name}: the promise is kept for that crop, in the list the service is sent too, and the page says so", page.evaluate(kept) == {made["first"]: 2} and before == [0] and page.evaluate(sent) == [2] and page.locator('.np-lb-done').inner_text() == "Promised two weeks ahead" and dict(page.evaluate(CROPS))[made["first"]] == "2 weeks", [page.evaluate(kept), before, page.evaluate(sent)])
            still(page, name + "-promised")
            fit = page.evaluate("[document.querySelector('.np-lb-one')].map(s => [s.scrollWidth - s.clientWidth, s.scrollHeight - s.clientHeight, document.documentElement.scrollHeight - innerHeight])")
            check(f"{name}: the keys fit under the bars", all(a <= 0 and b <= 0 and c <= 0 for a, b, c in fit), fit)
            page.keyboard.press("Enter")
            check(f"{name}: its Undo, which has the focus, asks again", page.evaluate(kept) is None and page.locator('[data-hook="lb-promise"]').count() == 1, page.evaluate(kept))
            page.locator('[data-hook="lb-leave"]').click()
            check(f"{name}: left as it is, every week still has its amount", page.evaluate(kept) == {made["first"]: 0} and page.evaluate(sent) == [0] and page.locator('.np-lb-done').inner_text() == "Left as it is")
            page.evaluate("key => LRFApp.commit('Promise', [{ kind: 'settings', before: LRFApp.state.plan.settings, after: LRFPromise.put(LRFApp.state.plan.settings, key, 5) }], { unchecked: true })", made["first"])
            check(f"{name}: a promise that reaches further than the crop held is asked about again", page.locator('[data-hook="lb-promise"]').count() == 1 and page.locator('[data-hook="lb-leave"]').count() == 0 and "five weeks ahead now" in page.locator('.np-lb-keys').inner_text())
            for _ in range(2):
                page.evaluate("LRFApp.undo()")
            page.locator(f'[data-hook="lb-crop"][data-key="{made["second"]}"]').click()
            still(page, name + "-yield")
            page.evaluate("""week => {
  const own = LRFApp.state.plan.lrfNext, { [week]: _, ...forecasts } = own.waterFeed.forecasts;
  own.waterFeed = { ...own.waterFeed, forecasts };   // a kept week can't be taken out by a change, so the page is given a plan without it
}""", "2027-08-16")
            page.locator('.np-seg[aria-label="What to show"] button').first.click()
            look(page)
            page.locator(f'[data-hook="lb-crop"][data-key="{made["first"]}"]').click()
            page.locator('[data-hook="lb-lead"][data-lead="3"]').click()
            unsaid = page.evaluate("[...document.querySelectorAll('.np-lb-week[data-unsaid]')].map(w => [w.hasAttribute('data-short'), getComputedStyle(w.querySelector('.np-lb-came')).backgroundImage])")
            check(f"{name}: a week with no forecast kept three weeks before is neither a good week nor a short one", unsaid == [[False, "none"]], unsaid)
            still(page, name + "-unsaid")
            page.locator(f'[data-hook="lb-crop"][data-key="{made["second"]}"]').click()
            page.locator('[data-hook="lb-lead"][data-lead="5"]').click()
            page.locator(f'[data-hook="lb-crop"][data-key="{made["first"]}"]').click()
            check(f"{name}: another crop and back: it opens by its answer again, not on the distance pressed before", page.locator('[data-hook="lb-lead"][aria-pressed="true"]').get_attribute("data-lead") == "3")

        for width in (393, 360):
            page = opened(browser, "2027-11-29T08:00:00-05:00", width, 852, device_scale_factor=2 if stills else 1, has_touch=True, is_mobile=True)
            made = page.evaluate(SEASON)
            look(page)
            check(f"{width} wide: the crops stand alone", page.locator('[data-hook="lb-one"]').count() == 0 and page.locator('[data-hook="lb-crop"]').count() > 5)
            still(page, f"phone-{width}-list")
            page.locator(f'[data-hook="lb-crop"][data-key="{made["first"]}"]').click()
            wide = page.evaluate("document.documentElement.scrollWidth - innerWidth")
            low = page.evaluate("[...document.querySelectorAll('[data-hook=\"lb-lead\"]')].map(b => b.getBoundingClientRect()).filter(r => r.height < 48 || r.width < 40).length")
            check(f"{width} wide: a press opens one crop, no wider than the screen, its distances big enough to press", page.locator('[data-hook="lb-one"]').count() == 1 and page.locator('[data-hook="lb-crop"]').count() == 0 and wide <= 0 and low == 0, [wide, low])
            still(page, f"phone-{width}-crop")
            page.locator('[data-hook="lb-promise"]').click()
            check(f"{width} wide: the promise can be made here, and nothing grows wider", page.locator('.np-lb-done').count() == 1 and page.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0)
            still(page, f"phone-{width}-promised")
            page.get_by_role("button", name="Back", exact=True).click()
            check(f"{width} wide: and back to them all", page.locator('[data-hook="lb-crop"]').count() > 5)
        check("no error on any page", not wrong, wrong)
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
