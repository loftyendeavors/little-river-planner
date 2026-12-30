"""What the Forecast said, kept once a week by the planner itself (js/forecastlog.js, js/app.js, js/appsave.js), in a real browser on the made-up farm.
The season on the issue: opened on Monday, June 14, 2027; the page left open into the week of July 5 and a yield changed at once.

The rules under test: written the first time the plan is open in a week, or just before the week's first change; no step to undo and no Undo that
takes it out; saved with the plan, and back with a backup, an earlier version or a plan loaded over it; nothing from the sample, a window that only
shows the plan, or a practice copy.
With a cloud (the sync service's own code, served here): the plan another device left there is opened first, and nothing is asked.
usage: python3 -I forecast_log_check.py <app-dir> <repo-dir>
"""
import base64
import functools
import http.server
import json
import os
import socket
import subprocess
import sys
import threading
import time
import urllib.request

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
CLOUD, KEY = f"http://127.0.0.1:{port}", "two words twice two words twice"
service = subprocess.Popen(["node", os.path.join(sys.argv[2], "tools", "sync_dev_server.mjs"), str(port), KEY], env={**os.environ, "LRF_SYNC_DEV": "1"}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(200):
    try:
        urllib.request.urlopen(urllib.request.Request(CLOUD + "/__dev", method="POST", data=b"{}"), timeout=5).read()
        break
    except OSError:
        time.sleep(0.05)
failed = []
DAY = 24 * 3600 * 1000
count = 0


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {json.dumps(detail, default=str)[:900]}", file=sys.stderr)


LOG = "(((LRFApp.state.plan || {}).lrfNext || {}).waterFeed || {}).forecasts || {}"
READY = "window.LRFApp && LRFApp.state.ready"
# what the Forecast says now of one row in a week, and what a week's record says of it
NOW = """([key, week]) => { const m = LRFForecast.kept(LRFApp.state.engine, { year: 2027, use: 'commercial' }), r = m.rows.find(r => r.key === key), i = m.index(new Date(week + 'T08:00:00'));
  return r ? Math.round(LRFForecast.sum(r.picked, i, i + 6) * 100) / 100 : 0; }"""
SAID = "([key, week]) => LRFForecastLog.said(LRFApp.state.plan.lrfNext.waterFeed, key, week).map(x => [x.week, x.amount])"
# a crop picked in the week of July 5 whose yield is lowered by a fifth, as one step
LOWER = """([key, share]) => { const row = LRFForecast.kept(LRFApp.state.engine, { year: 2027, use: 'commercial' }).rows.find(r => r.key === key);
  const ops = row.plantings.map(x => LRFApp.state.engine.planting(x.p.id)).filter(p => p).map(before => ({ before, after: { ...before, yield: Math.round(LRFApp.state.engine.yieldOf(before).per * share * 1000) / 1000 } }));
  return LRFApp.commit('Lower a yield', ops); }"""


def set_to(day):
    """The page's clock set to 8 in the morning of a day in 2027, over the browser's own: two pages can share it, and a service answers by the real one."""
    return "{ const Real = Date, ahead = new Real('" + day + "T08:00:00-04:00') - Real.now(); window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + ahead); } static now() { return Real.now() + ahead; } }; }"


IN_STEP = "LRFApp.state.ready && LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy && LRFApp.sync().chefBase() !== null"


def when(page, week):
    page.wait_for_function(f"week => !!({LOG})[week]", arg=week)
    return page.evaluate(f"week => ({LOG})[week]", week)


def opened(context, at, **more):
    page = context.new_page()
    page.set_default_timeout(20000)
    page.clock.install(time=at)
    page.goto(more.get("to", url))
    page.wait_for_function(READY)
    return page


def text_of(page):
    with page.expect_download() as got:
        page.evaluate("void LRFApp.exportBackup()")
    return got.value.path()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    fresh = lambda: browser.new_context(viewport={"width": 1280, "height": 900}, timezone_id="America/New_York", accept_downloads=True)
    try:
        context = fresh()
        page = opened(context, "2027-06-14T08:00:00-04:00")
        before = page.evaluate("JSON.stringify([LRFApp.state.plan.plantings, LRFApp.state.plan.assumptions])")
        june = when(page, "2027-06-14")
        check("opened on Monday, June 14: the week's record is there by itself, with what the Forecast says", june["day"] == "2027-06-14" and len(june["rows"]) > 5, june)
        check("it is no step to undo, no change that is said, and nothing else in the plan moves", page.evaluate("[LRFApp.state.undo.length, LRFApp.lastChange(), document.querySelectorAll('.toast:not([hidden])').length]")[:2] == [0, None]
              and page.evaluate("JSON.stringify([LRFApp.state.plan.plantings, LRFApp.state.plan.assumptions])") == before)
        key = page.evaluate("""() => { const m = LRFForecast.kept(LRFApp.state.engine, { year: 2027, use: 'commercial' }), i = m.index(new Date('2027-07-05T08:00:00'));
          return m.rows.filter(r => LRFForecast.sum(r.picked, i, i + 6) > 5 && LRFForecast.sum(r.picked, i + 7, i + 13) > 5).map(r => r.key)[0]; }""")
        was = page.evaluate(NOW, [key, "2027-07-12"])
        check("its amount for the week of July 12 is the Forecast's", was > 0 and page.evaluate(SAID, [key, "2027-07-12"]) == [["2027-06-14", was]], [key, was])

        # the page left open into the week of July 5, and changed before the planner has had a quiet moment
        page.clock.fast_forward(21 * DAY)
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        done = page.evaluate(f"([key, share]) => {{ const there = !!({LOG})['2027-07-05'], ok = ({LOWER})([key, share]); return [there, ok]; }}", [key, 0.8])
        now = page.evaluate(NOW, [key, "2027-07-12"])
        check("the week's first change, made before the record was: the record says what the Forecast said before it", done == [False, True] and now < was and page.evaluate(SAID, [key, "2027-07-12"]) == [["2027-06-14", was], ["2027-07-05", was]], [done, was, now, page.evaluate(SAID, [key, "2027-07-12"])])
        logged = page.evaluate(f"JSON.stringify({LOG})")
        page.evaluate("LRFApp.undo()")
        check("the change is undone whole and the record stays", page.evaluate(NOW, [key, "2027-07-12"]) == was and page.evaluate(f"JSON.stringify({LOG})") == logged)
        page.evaluate("LRFApp.redo()")
        check("done again, the record is the same", page.evaluate(NOW, [key, "2027-07-12"]) == now and page.evaluate(f"JSON.stringify({LOG})") == logged)
        page.clock.fast_forward(7 * DAY)
        when(page, "2027-07-12")
        check("the week after says the lower figure, and the weeks before still say what they said", page.evaluate(SAID, [key, "2027-07-12"]) == [["2027-06-14", was], ["2027-07-05", was], ["2027-07-12", now]], page.evaluate(SAID, [key, "2027-07-12"]))
        check("a week nobody opened the planner in has none", page.evaluate(f"Object.keys({LOG}).sort()") == ["2027-06-14", "2027-07-05", "2027-07-12"])

        # the first water record ever, made before the week's record: its Undo leaves the record alone
        page.clock.fast_forward(7 * DAY)
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        step = page.evaluate(f"""() => {{ const book = LRFApp.state.plan.lrfNext.waterFeed, there = !!book.forecasts['2027-07-19']; LRFApp.saveWaterFeed({{ ...book, zones: {{ z1: {{ id: 'z1' }} }} }}, 'A zone');
          const made = [there, !!({LOG})['2027-07-19'], !!LRFApp.state.plan.lrfNext.waterFeed.zones?.z1], undone = LRFApp.undo(), after = [undone, !!({LOG})['2027-07-19'], !!LRFApp.state.plan.lrfNext.waterFeed.zones?.z1, LRFApp.state.redo.length]; return [made, after]; }}""")
        check("a water record made first in a week is undone by itself, and the week's record stays", step == [[False, True, True], [True, True, False, 1]], step)

        # a second window of the same browser, whose clock is a week on
        pair = fresh()
        first = pair.new_page()
        first.add_init_script(set_to("2027-06-14"))
        first.goto(url)
        first.wait_for_function(f"Object.keys({LOG}).length === 1")
        first.evaluate("LRFApp.kept()")
        second = pair.new_page()
        second.add_init_script(set_to("2027-06-21"))
        second.goto(url)
        second.wait_for_function("LRFApp.windowState() === 'window' && LRFApp.state.ready")
        second.wait_for_timeout(3500)
        owes = second.evaluate("LRFForecastLog.owed(LRFApp.state.plan.lrfNext.waterFeed, new Date())")
        check("a window that only shows the plan writes none, though the week has none", owes and second.evaluate(f"Object.keys({LOG}).length") == 1, owes)
        second.close()

        # a practice copy of a week to come
        first.goto(url + "?practice=2027-05-03")
        first.wait_for_function("document.body.dataset.copy === 'ready'")
        first.evaluate("LRFApp.commit('Lower a yield', [{ before: LRFApp.state.plan.plantings[0], after: { ...LRFApp.state.plan.plantings[0], notes: 'practice' } }])")
        first.wait_for_timeout(3500)
        practice = first.evaluate(f"[LRFApp.state.undo.length, LRFForecastLog.owed(LRFApp.state.plan.lrfNext.waterFeed, new Date()), Object.keys({LOG}).length]")
        check("a practice copy writes none, whatever is changed in it", practice == [1, True, 1], practice)
        pair.close()

        # a plan folder two computers share
        shelf = fresh()
        lone = opened(shelf, "2027-06-14T08:00:00-04:00")
        when(lone, "2027-06-14")
        FILE = "(async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Farm plan', { create: true }); return JSON.parse(await (await (await dir.getFileHandle('little-river-plan.json')).getFile()).text()).lrfNextKeep; })()"
        lone.evaluate("(async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Farm plan', { create: true }); await LRFFolder.use(dir, { keep: false }); await LRFApp.saveToFolder(); })()")
        shelved = lone.evaluate(FILE)
        lone.clock.fast_forward(7 * DAY)
        lone.evaluate("LRFApp.emit('folder')")
        when(lone, "2027-06-21")
        lone.clock.run_for(10000)
        lone.wait_for_timeout(500)
        check("a week's record alone does not write the folder's file, which another computer would then ask about", lone.evaluate(FILE) == shelved and lone.evaluate("LRFFolder.info().conflict") is None)
        lone.evaluate("LRFApp.setOwn('crates', 'bench', 'Count crates on the benches')")
        lone.clock.run_for(10000)
        lone.wait_for_function("was => LRFFolder.info().savedAt !== was", arg=shelved["savedAt"])   # written by the browser in its own time, and not to be read while it is being replaced
        filed = lone.evaluate(FILE)
        check("and it is in the file with the next change", filed["keep"].get("crates") == "bench" and sorted(filed["keep"]["waterFeed"]["forecasts"]) == ["2027-06-14", "2027-06-21"], filed["savedAt"])

        # a box of the card, open while the week's record is written: taken out first, as a week gone by would draw the card again
        cell = "[data-hook='gc-cell'][data-cell='inRow']"
        lone.evaluate("LRFCard.turn(true); LRFApp.setView('timeline')")
        lone.clock.run_for(600)
        planting = lone.evaluate("(() => { const e = LRFApp.state.engine, p = LRFApp.state.plan.plantings.find(x => { const r = e.calc(x), b = e.bedOf(x.bedId); return r && b && e.isSoilBed(b) && !r.tw && !r.ct && !r.rack && x.inRow !== 7 && e.crop(x.cropId)?.method === 'TP'; }); LRFApp.select({ type: 'planting', id: p.id }); return p.id; })()")
        lone.clock.run_for(1000)
        lone.evaluate("document.querySelector('[data-hook=tl-card-more]')?.click()")
        lone.clock.run_for(600)
        box = lone.evaluate("cell => { document.querySelector(cell).click(); return !!document.querySelector('.gc-cell.typing input') && delete LRFApp.state.plan.lrfNext.waterFeed.forecasts['2027-06-21']; }", cell)
        lone.evaluate("LRFApp.emit('folder')")
        lone.clock.run_for(8000)
        kept = lone.evaluate(f"!!({LOG})['2027-06-21']")
        lone.evaluate("(() => { const i = document.querySelector('.gc-cell.typing input'); i.value = '7'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()")
        took = lone.evaluate("id => LRFApp.state.engine.planting(id).inRow", planting)
        check("what is typed in a box on the card is taken, though the week's record was written while it was open", [box, kept, took] == [True, True, 7], [box, kept, took])
        shelf.close()

        # two devices and a cloud: the laptop changes the plan after the phone was closed, and the phone is the first one opened the week after
        laptop, phone = fresh(), fresh()
        phone.route("**/data/**", lambda route: route.abort())
        desk, pocket = laptop.new_page(), phone.new_page()
        for one, name in ((desk, "Laptop"), (pocket, "Phone")):
            one.add_init_script(set_to("2027-06-14"))
            one.goto(url)
            one.wait_for_function(READY)
            one.evaluate("LRFSync.timing.push = 200")
            one.evaluate("([url, key, name]) => LRFApp.sync().connect(url, key, name)", [CLOUD, KEY, name])
            calm = one.wait_for_function(f"LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy && Object.keys({LOG}).length === 1 && [LRFApp.sync().chefBase() !== null]")   # read in the same moment: the next look at the cloud may begin right after
            check(f"{name}: in step with the cloud, the week's record is nothing to send", calm.json_value() == [True])
        pocket.evaluate("LRFApp.kept()")
        pocket.close()
        sent = desk.evaluate("LRFApp.syncInfo().cloud.etag")
        check("the laptop lowers a yield", desk.evaluate(LOWER, [key, 0.5]) is True)
        desk.wait_for_function(f"etag => {IN_STEP} && LRFApp.syncInfo().cloud.etag !== etag", arg=sent)
        pocket = phone.new_page()
        pocket.add_init_script(set_to("2027-06-21"))
        pocket.route(CLOUD + "/state", lambda route: (time.sleep(4), route.continue_()))   # long enough for a quiet moment with last week's plan
        pocket.goto(url)
        pocket.wait_for_function(f"{IN_STEP} && Object.keys({LOG}).length === 2")
        kept, now, first = pocket.evaluate(f"key => {{ const [june, next] = Object.entries({LOG}).sort().map(x => x[1].rows[key]); return [next, Object.values(LRFForecastLog.keep(null, LRFApp.state.engine, new Date()).forecasts)[0].rows[key], june]; }}", key)
        check("with a cloud, the plan another device left there is opened before the week's forecast is kept", kept == now and 0 < kept["2"] < first["3"], [kept, now, first])
        ETAG = "LRFApp.syncInfo().cloud.etag"
        here = lambda one: one.evaluate(f"[LRFApp.syncInfo().status, {ETAG}, Object.keys({LOG}).sort(), LRFApp.state.undo.length, document.querySelectorAll('dialog[open]').length]")
        sent = desk.evaluate(ETAG)
        pocket.evaluate("LRFApp.sync().run('poll')")
        check("the record is not sent by itself: the cloud's plan is the laptop's still", here(pocket) == ["in-step", sent, ["2027-06-14", "2027-06-21"], 0, 0], [sent, here(pocket)])
        # each device then changes the plan in turn, on devices that ask which plan to keep
        for one, other, share in ((desk, pocket, 0.9), (pocket, desk, 0.8)):
            sent = one.evaluate(ETAG)
            one.evaluate(LOWER, [key, share])
            one.wait_for_function(f"etag => LRFApp.syncInfo().status === 'conflict' || {IN_STEP} && {ETAG} !== etag", arg=sent)
            other.wait_for_timeout(1600)   # a plan is opened by itself only on a page nobody has touched for a moment
            other.evaluate("LRFApp.sync().run('poll')")
            other.wait_for_function(f"etag => LRFApp.syncInfo().status === 'conflict' || {IN_STEP} && {ETAG} !== etag", arg=sent)
            alike = one.evaluate("JSON.stringify(LRFApp.state.plan.plantings)") == other.evaluate("JSON.stringify(LRFApp.state.plan.plantings)")
            check(f"a change on the {'laptop' if one is desk else 'phone'} reaches the other with nothing asked", alike and [here(x)[0] for x in (one, other)] == ["in-step"] * 2, [here(one), here(other)])
        check("and the record goes with the phone's own change", here(desk)[2] == ["2027-06-14", "2027-06-21"], here(desk))
        # a phone that last took the plan in with the version before, which counted the records as part of the plan
        held = pocket.evaluate("""() => { const at = Object.keys(localStorage).find(k => { try { return JSON.parse(localStorage[k]).base; } catch (e) { return false; } }), cfg = JSON.parse(localStorage[at]), was = cfg.key;
          cfg.key = LRFApp.contentKey(LRFApp.state.plan, true); localStorage[at] = JSON.stringify(cfg); return was === LRFApp.contentKey() && cfg.key !== was; }""")
        pocket.close()
        sent = desk.evaluate(ETAG)
        desk.evaluate(LOWER, [key, 0.7])
        desk.wait_for_function(f"etag => {IN_STEP} && {ETAG} !== etag", arg=sent)
        pocket = phone.new_page()
        pocket.add_init_script(set_to("2027-06-21"))
        pocket.goto(url)
        pocket.wait_for_function(f"LRFApp.syncInfo().status === 'conflict' || {IN_STEP}")
        check("a plan noted by the version before is not one changed here: the laptop's is opened with nothing asked", held and here(pocket)[:2] == ["in-step", desk.evaluate(ETAG)], [held, here(pocket)])
        laptop.close()
        phone.close()

        # an earlier version, and a plan loaded over this one
        page.evaluate("(async () => { const p = LRFApp.state.plan, book = p.lrfNext.waterFeed, { '2027-06-14': june } = book.forecasts; window.earlier = JSON.stringify({ ...p, lrfNext: undefined, lrfNextKeep: { v: 1, keep: { ...p.lrfNext, waterFeed: { ...book, zones: { z2: { id: 'z2' } }, forecasts: { '2027-06-14': june } } } } }); })()")
        back = page.evaluate("(async () => LRFApp.importBackup(new File([window.earlier], 'june.json', { type: 'application/json' }), { asked: true }))()")
        got = page.evaluate(f"[JSON.stringify(Object.keys({LOG}).sort()), !!LRFApp.state.plan.lrfNext.waterFeed.zones?.z2]")
        check("a backup of June opened over this plan has its own water records, and every week said since stays", back is True and got == ['["2027-06-14","2027-07-05","2027-07-12","2027-07-19"]', True], [back, got])
        bare = page.evaluate("(async () => { const { lrfNext, ...plan } = LRFApp.state.plan; return LRFApp.importBackup(new File([JSON.stringify(plan)], 'bare.json', { type: 'application/json' }), { asked: true }); })()")
        check("and so do they under a file that holds none", bare is True and page.evaluate(f"Object.keys({LOG}).length") == 4)
        more = page.evaluate("(async () => { const { lrfNext, ...plan } = LRFApp.state.plan, june = lrfNext.waterFeed.forecasts['2027-06-14']; return LRFApp.importBackup(new File([JSON.stringify({ ...plan, lrfNextKeep: { v: 1, keep: { waterFeed: { forecasts: { '2027-06-07': june } } } } })], 'other.json', { type: 'application/json' }), { asked: true }); })()")
        check("a week only the file has comes with it, beside the water records kept here", more is True and page.evaluate(f"[Object.keys({LOG}).length, !!LRFApp.state.plan.lrfNext.waterFeed.zones?.z2]") == [5, True], page.evaluate(f"Object.keys({LOG})"))
        path = text_of(page)

        # another browser: the sample writes none, and a backup brings them back
        other = fresh()
        other.route("**/data/**", lambda route: route.abort())
        away = opened(other, "2027-07-20T08:00:00-04:00")
        away.clock.run_for(8000)
        check("the sample has none", away.evaluate("LRFApp.isSample()") is True and away.evaluate(f"Object.keys({LOG}).length") == 0)
        away.evaluate("""async b64 => { const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); window.back = await LRFApp.importBackup(new File([bytes], 'backup.zip'), { asked: true }); }""", base64.b64encode(open(path, "rb").read()).decode())
        check("a backup opened in another browser brings every week back", away.evaluate("window.back") is True and json.loads(away.evaluate(f"JSON.stringify({LOG})")) == page.evaluate(LOG), away.evaluate(f"Object.keys({LOG})"))
        other.close()
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        service.terminate()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
