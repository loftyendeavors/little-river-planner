"""Next year's beds on Crops (js/nextyear.js, js/nextyearpage.js), in a real browser on the made-up farm.
First as it stands on June 14, 2027 with nothing written down: the page says from which day the first crop can be settled, and what is missing.
Then a season put in, looked at on December 20: every planting picked as forecast and sold the week it was picked, but
  beets                   the last three beds were not sold
  bush beans, zinnias     kitchens asked for as much again as one bed gives, over the first weeks there was some to sell
The rules under test: each crop stands in its group; a bed pressed changes the answer and saves nothing; the answers are saved in one step
that moves no planting, undone by one Undo, and read again after the page is loaded anew; a phone shows the crops first and one crop after,
with a way back.
usage: python3 -I nextyear_check.py <app-dir> [folder for stills]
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
  const A = LRFApp, eng = A.state.engine, E = LRFEngine, m = LRFForecast.kept(eng, { year: 2027, use: 'commercial' }), plus = (d, n) => E.d2s(E.addDays(d, n));
  const byStart = key => [...m.rows.find(r => r.key === key).plantings].sort((a, b) => a.i0 - b.i0), first = byStart('beet|bunch');
  const late = new Set(first.slice(-3).map(x => x.p.id)), entries = [], sales = [], asks = {};
  for (const r of m.rows) for (const x of r.plantings) {
    const weeks = Math.max(1, Math.ceil((x.i1 - x.i0 + 1) / 7)), n = Math.round(100 * x.units / weeks) / 100, thing = r.key.split('|')[2];
    for (let i = 0; i < weeks && n > 0; i++) {
      const date = plus(m.date(x.i0), 7 * i);
      if (!date.startsWith('2027')) continue;
      entries.push({ id: x.p.id + date + r.key, plantingId: x.p.id, cropId: r.cropId, date, unit: r.unit, ...(thing ? { thing } : {}), marketable: n, culls: 0 });
      if (!late.has(x.p.id)) sales.push({ id: 'quickbooks:' + sales.length, date, product: r.key, cropId: r.cropId, unit: r.unit, ...(thing ? { thing } : {}), amount: n, price: x.price || 1 });
    }
  }
  for (const key of ['bean_bush|lb', 'zinnia|stem']) {
    const row = m.rows.find(r => r.key === key), list = row.plantings, bed = list.reduce((n, x) => n + x.units, 0) / list.length, from = Math.min(...list.map(x => x.i0)), weeks = Math.ceil((list[0].i1 - list[0].i0 + 1) / 7);
    for (let i = 0; i < weeks; i++) {
      const monday = LRFForecast.monday(E.addDays(m.date(from), 7 * i)), a = m.index(monday), week = E.d2s(monday), have = LRFForecast.sum(row.days, a, a + 6);
      const rec = asks[week] || (asks[week] = { at: week + 'T12:00:00.000Z', day: week, rows: {}, unread: {} }), asked = Math.ceil(have + bed / weeks);
      rec.rows[key] = { name: row.name, unit: row.unit, asked, have, who: { marsh: { name: 'Marsh Table', ask: asked } } };
    }
  }
  const own = (key, after) => ({ kind: 'own', key, before: (A.state.plan.lrfNext || {})[key] ?? null, after });
  A.commit('A season', [own('harvestEntries', entries), own('sales', sales), own('waterFeed', { ...A.state.plan.lrfNext.waterFeed, asks })]);
  return { late: [...late].sort(), beds: first.length };
}"""
ROWS = "[...document.querySelectorAll('[data-hook=\"ny-crop\"]')].map(b => [b.dataset.crop, b.lastElementChild.textContent])"
PLAN = "JSON.stringify(LRFApp.state.plan)"
SAID = "LRFApp.state.plan.settings.nextBeds || null"


def opened(browser, at, width, height, **more):
    context = browser.new_context(viewport={"width": width, "height": height}, timezone_id="America/New_York", **more)
    page = context.new_page()
    page.set_default_timeout(20000)
    page.on("pageerror", lambda e: wrong.append(str(e)))
    page.clock.install(time=at)
    page.goto(url)
    ready(page)
    return page


def ready(page):
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")


def look(page, phone=False):
    page.evaluate("LRFSowView.openPage('assume')")
    if phone:
        page.locator('[data-hook="cd-more"]').click()
    page.locator('[data-hook="cd-next"]').click()


def still(page, name):
    if stills:
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(stills, name + ".png"))


def wait_text(page, name, words):
    page.locator(f'[data-hook="{name}"]', has_text=words).wait_for()


def hook(page, name):
    return page.locator(f'[data-hook="{name}"]')


wrong = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    try:
        page = opened(browser, "2027-06-14T08:00:00-04:00", 1280, 800)
        look(page)
        early = hook(page, "ny-early")
        early.wait_for()
        check("before a crop is over the page says from which day the first can be settled", "from" in early.locator("h2").inner_text() and early.locator("li").count() == 3, early.inner_text())
        still(page, "early")

        page = opened(browser, "2027-12-20T08:00:00-05:00", 1440, 900)
        season = page.evaluate(SEASON)
        look(page)
        hook(page, "next-year").wait_for()
        before, rows = page.evaluate(PLAN), dict(page.evaluate(ROWS))
        check("three beds of beets are too many, one of beans and of zinnias too few, and no other crop is asked about", rows == {"beet|bunch": "3 too many", "bean_bush|lb": "1 too few", "zinnia|stem": "1 too few"}, [season, rows])
        names = page.evaluate("[...document.querySelectorAll('[data-hook=\"ny-crop\"] b')].map(b => b.textContent)")
        still(page, "crop")
        marked = page.evaluate("[...document.querySelectorAll('[data-hook=\"ny-bed\"][aria-pressed=\"true\"]')].flatMap(b => b.dataset.bed.split(',')).sort()")
        check("the beds to leave out are the ones that did not sell", marked == season["late"], [marked, season["late"]])
        check("each bed is a bar of its own", hook(page, "ny-bed").count() == season["beds"], hook(page, "ny-bed").count())
        hook(page, "ny-bed").first.click()
        wait_text(page, "ny-yes", "4")
        check("a bed pressed is left out as well", page.evaluate("document.activeElement.dataset.hook") == "ny-bed")
        hook(page, "ny-bed").first.click()
        wait_text(page, "ny-yes", "3")
        hook(page, "ny-yes").click()
        hook(page, "ny-next").wait_for()
        still(page, "settled")
        hook(page, "ny-next").click()
        page.locator(f'[data-hook="ny-one"][aria-label="{names[1]}"]').wait_for()
        check("the next crop comes up, with a new bed among its beds", hook(page, "ny-bed").locator("visible=true").filter(has_text="New").count() == 1, hook(page, "ny-one").inner_text())
        still(page, "short")
        hook(page, "ny-yes").click()
        hook(page, "ny-next").click()
        page.locator(f'[data-hook="ny-one"][aria-label="{names[2]}"]').wait_for()
        still(page, "flower")
        hook(page, "ny-yes").click()
        hook(page, "ny-save").wait_for()
        check("nothing is saved until the answers are", page.evaluate(PLAN) == before)
        hook(page, "ny-save").click()
        hook(page, "ny-back").wait_for()
        said, plantings = page.evaluate(SAID), page.evaluate("JSON.stringify(LRFApp.state.plan.plantings)")
        check("one save keeps every crop: the beds to leave out, and the days of the one to add", said and said["year"] == 2027 and [(s["key"], len(s["out"]), len(s["add"])) for s in said["set"]] == [(k, *((3, 0) if k == "beet|bunch" else (0, 1))) for k in rows], said)
        check("no planting has moved", plantings == json.dumps(json.loads(before)["plantings"], separators=(",", ":"), ensure_ascii=False))
        still(page, "saved")
        page.evaluate("LRFApp.undo()")
        hook(page, "ny-save").wait_for()
        check("one Undo takes the answers out of the plan again", page.evaluate(PLAN) == before)
        page.evaluate("LRFApp.redo()")
        hook(page, "ny-back").wait_for()
        hook(page, "ny-back").click()
        page.wait_for_function("!LRFApp.state.plan.settings.nextBeds")
        hook(page, "ny-back").wait_for(state="detached")
        check("taken back where they were given, they ask again and none waits to be saved", dict(page.evaluate(ROWS)) == rows and hook(page, "ny-save").count() == 0, page.evaluate(ROWS))
        page.evaluate("LRFApp.undo()")
        hook(page, "ny-back").wait_for()
        page.wait_for_function("!LRFApp.state.saving && !LRFApp.state.dirty")
        page.wait_for_timeout(600)
        page.reload()
        ready(page)
        look(page)
        hook(page, "ny-back").wait_for()
        check("read again, every crop stands as settled", hook(page, "ny-crop").locator('[data-done="true"]').count() == 3, page.evaluate(ROWS))
        hook(page, "ny-back").click()
        page.wait_for_function("!LRFApp.state.plan.settings.nextBeds")
        hook(page, "ny-back").wait_for(state="detached")
        check("taken back, they ask again", dict(page.evaluate(ROWS)) == rows, page.evaluate(ROWS))

        page = opened(browser, "2027-08-01T08:00:00-04:00", 1440, 900)
        page.evaluate(SEASON)
        look(page)
        hook(page, "ny-store").first.wait_for()
        text = page.locator(".np-ny-list .np-ny-ans").inner_text()
        check("while every crop picked out may still sell, the page judges none", hook(page, "ny-crop").count() == 0 and text == "No bed can be judged yet.", text)

        page = opened(browser, "2027-11-22T08:00:00-05:00", 1440, 900)
        page.evaluate(SEASON)
        look(page)
        page.locator('[data-hook="ny-store"][data-crop="beet|bunch"]').click()
        hook(page, "ny-settle").click()
        wait_text(page, "ny-yes", "3")
        hook(page, "ny-yes").click()
        hook(page, "ny-save").click()
        hook(page, "ny-back").wait_for()
        page.wait_for_function("!LRFApp.state.saving && !LRFApp.state.dirty")
        page.wait_for_timeout(600)
        page.reload()
        ready(page)
        look(page)
        # one bed of the answer is out of sight, as when its house is switched off, and another is pressed without an answer
        page.evaluate("(() => { const a = structuredClone(LRFApp.state.plan.settings.nextBeds); a.set[0].out.push('out-of-sight'); LRFApp.setNextBeds(a); })()")
        page.locator('[data-hook="ny-crop"][data-crop="beet|bunch"]').click()
        page.locator('[data-hook="ny-one"][aria-label="Beets"]').wait_for()
        hook(page, "ny-bed").first.click()
        wait_text(page, "ny-yes", "4")
        page.locator('[data-hook="ny-crop"][data-crop="bean_bush|lb"]').click()
        page.locator('[data-hook="ny-one"][aria-label="Bush beans"]').wait_for()
        hook(page, "ny-yes").click()
        hook(page, "ny-save").click()
        hook(page, "ny-back").wait_for()
        said = page.evaluate(SAID)
        check("beets settled early and saved stand word for word when another crop is saved on another day", sorted((s["key"], len(s["out"]), len(s["add"])) for s in said["set"]) == [("bean_bush|lb", 0, 1), ("beet|bunch", 4, 0)], said)
        only = "(k) => LRFApp.state.plan.settings.nextBeds.set.find(s => s.key === k) || null"
        # beets: taken back, answered again and saved; then a bed pressed without an answer, and beans saved anew
        page.locator('[data-hook="ny-crop"][data-crop="beet|bunch"]').click()
        page.locator('[data-hook="ny-one"][aria-label="Beets"]').wait_for()
        hook(page, "ny-yes").click()
        hook(page, "ny-undo").click()
        hook(page, "ny-bed").first.click()
        wait_text(page, "ny-yes", "4")
        hook(page, "ny-yes").click()
        hook(page, "ny-save").click()
        hook(page, "ny-back").wait_for()
        beets = page.evaluate(only, "beet|bunch")
        hook(page, "ny-bed").first.click()
        wait_text(page, "ny-yes", "3")
        page.locator('[data-hook="ny-crop"][data-crop="bean_bush|lb"]').click()
        page.locator('[data-hook="ny-one"][aria-label="Bush beans"]').wait_for()
        hook(page, "ny-undo").click()
        hook(page, "ny-keep").click()
        hook(page, "ny-save").click()
        hook(page, "ny-back").wait_for()
        check("an answer taken back, given again and saved stands like any other", len(beets["out"]) == 4 and page.evaluate(only, "beet|bunch") == beets, [beets, page.evaluate(SAID)])
        # another device settles beets otherwise, and this page, still open, saves beans again
        page.evaluate("(() => { const a = structuredClone(LRFApp.state.plan.settings.nextBeds); a.set.find(s => s.key === 'beet|bunch').out.length = 1; LRFApp.setNextBeds(a); })()")
        hook(page, "ny-undo").click()
        hook(page, "ny-yes").click()
        hook(page, "ny-save").click()
        hook(page, "ny-back").wait_for()
        said = page.evaluate(SAID)
        check("an answer changed on another device is not put back by a page that held the old one", len(page.evaluate(only, "beet|bunch")["out"]) == 1 and len(page.evaluate(only, "bean_bush|lb")["add"]) == 1, said)
        page.evaluate("LRFApp.commit('No asks', [{ kind: 'own', key: 'waterFeed', before: LRFApp.state.plan.lrfNext.waterFeed, after: { ...LRFApp.state.plan.lrfNext.waterFeed, asks: {} } }])")
        page.locator('[data-hook="ny-crop"][data-crop="bean_bush|lb"]').click()
        page.locator('[data-hook="ny-one"][aria-label="Bush beans"]').wait_for()
        check("a bed saved to add is still there when the season no longer asks for it", page.evaluate(SAID) == said and hook(page, "ny-back").count() == 1 and hook(page, "ny-bed").locator("visible=true").filter(has_text="New").count() == 1, hook(page, "ny-one").inner_text())

        page = opened(browser, "2027-12-20T08:00:00-05:00", 1440, 900)
        page.evaluate(SEASON)
        page.evaluate("LRFApp.commit('No sales', [{ kind: 'own', key: 'sales', before: LRFApp.state.plan.lrfNext.sales, after: [] }])")
        look(page)
        hook(page, "next-year").wait_for()
        text = hook(page, "next-year").inner_text()
        check("with no sales known the page doesn't say that crops sold", "sold about" not in text and "too many" in text, text)
        both = page.evaluate("""() => {
          const N = LRFNextYear, was = N.read, all = LRFApp.harvestEntries().length;
          LRFApp.setFeature('greenhouses', false);
          return new Promise(done => {
            N.read = (model, eng, more) => {
              N.read = was;
              done({ all, seen: more.entries.length, elsewhere: more.elsewhere.length });
              return was(model, eng, more);
            };
            LRFCropView.focusNext('');
          });
        }""")
        check("with the greenhouses switched off, what was picked there still counts as there to sell", both["elsewhere"] > 0 and both["seen"] + both["elsewhere"] == both["all"], both)

        phone = opened(browser, "2027-12-20T08:00:00-05:00", 390, 844, has_touch=True, is_mobile=True, device_scale_factor=2)
        phone.evaluate(SEASON)
        look(phone, True)
        hook(phone, "ny-crop").first.wait_for()
        check("on a phone the crops come first, alone", hook(phone, "ny-one").count() == 0)
        still(phone, "phone-list")
        hook(phone, "ny-crop").first.click()
        hook(phone, "ny-one").wait_for()
        check("a crop stands by itself, its beds in question as rows a finger can press", hook(phone, "ny-crop").count() == 0 and hook(phone, "ny-bed").count() == 3 and all(b.bounding_box()["height"] >= 48 for b in hook(phone, "ny-bed").all()), hook(phone, "ny-bed").count())
        wide = phone.evaluate("[document.documentElement.scrollWidth, innerWidth, document.getElementById('cdNext').scrollWidth, document.getElementById('cdNext').clientWidth]")
        check("nothing reaches past the screen", wide[0] <= wide[1] and wide[2] <= wide[3], wide)
        still(phone, "phone-crop")
        hook(phone, "ny-every").click()
        phone.wait_for_function("document.querySelectorAll('[data-hook=\"ny-bed\"]').length > 3")
        check("all its beds can be listed", hook(phone, "ny-bed").count() == season["beds"], hook(phone, "ny-bed").count())
        hook(phone, "ny-yes").click()
        hook(phone, "ny-next").wait_for()
        still(phone, "phone-settled")
        phone.go_back()
        hook(phone, "ny-crop").first.wait_for()
        check("the phone's own Back leads to the crops", hook(phone, "ny-one").count() == 0 and hook(phone, "ny-save").count() == 1)
        still(phone, "phone-foot")
        plain = hook(phone, "ny-store").first
        name = plain.locator("b").inner_text()
        plain.click()
        phone.locator(f'[data-hook="ny-one"][aria-label="{name}"]').wait_for()
        hook(phone, "ny-settle").click()
        hook(phone, "ny-settle").wait_for(state="detached")
        check("a crop settled early with nothing to ask leads back to the crops, never to the question of another", hook(phone, "ny-one").count() == 0 and hook(phone, "ny-crop").count() == 3, phone.locator("body").inner_text()[:600])
        check("no script failed", not wrong, wrong)
    except Exception as e:
        failed.append("stopped: " + str(e)[:300])
        print("STOPPED", str(e)[:900], file=sys.stderr)
    finally:
        browser.close()
server.shutdown()
print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
