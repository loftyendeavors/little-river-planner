"""What kitchens asked for, kept week by week by the planner itself (js/asklog.js, js/appsave.js, js/kitchenspage.js), in a real browser on the
made-up farm, with the sync service's own code served here: a kitchen's page is made by the planner and its plans are sent as a chef's page sends them.

The season on the issue: a kitchen wants more than there is in the week of July 12, 2027, and on July 20 sends a plan with nothing of that crop in it.
The rules under test: written once the kitchens' plans have been read, never after the week is over, and not where they could not be read; no step
to undo, no Undo that takes it out, nothing to send by itself; none from a window that only shows the plan or a practice copy.
usage: python3 -I ask_log_check.py <app-dir> <repo-dir>
"""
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
import uuid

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
service = subprocess.Popen(["node", os.path.join(sys.argv[2], "tools", "sync_dev_server.mjs"), str(port), KEY], env={**os.environ, "LRF_SYNC_DEV": "1", "CHEF_ORIGIN": "https://chef.example"}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def ask(path, data=None):
    request = urllib.request.Request(CLOUD + path, method="POST" if data is not None else "GET", data=None if data is None else json.dumps(data).encode())
    return json.loads(urllib.request.urlopen(request, timeout=5).read())


for _ in range(200):
    try:
        ask("/__dev", {})
        break
    except OSError:
        time.sleep(0.05)
failed = []
count = 0
JULY = "2027-07-12"


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {json.dumps(detail, default=str)[:900]}", file=sys.stderr)


LOG = "(((LRFApp.state.plan || {}).lrfNext || {}).waterFeed || {}).asks || {}"
IN_STEP = "LRFApp.state.ready && LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy && LRFApp.sync().chefBase() !== null"
ETAG = "LRFApp.syncInfo().cloud.etag"
# the kitchen's own link, asked for again while a sync is under way
LINK = """async () => { for (let left = 60; ; left--) try {
  const link = await LRFChefLinks.manage(LRFApp.state.plan.customers.find(c => c.id === 'marsh'));
  return link.url || (await link.create()).url;
} catch (error) { if (!left || !/Cloud sync|plan changed/.test(error.message)) throw error; await new Promise(go => setTimeout(go, 250)); } }"""
SELL = "([key, week]) => LRFForecast.sendShown(LRFForecast.weekSupply(LRFForecast.kept(LRFApp.state.engine, { use: 'commercial' }), LRFApp.state.engine, key, week).available, key.split('|')[1])"


def opened(context, day, name="Laptop"):
    """The planner on a day of 2027, at 8 in the morning, in step with the cloud. The service answers by the real clock."""
    page = context.new_page()
    page.set_default_timeout(20000)
    page.add_init_script("{ const Real = Date, ahead = new Real('" + day + "T08:00:00-04:00') - Real.now(); window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + ahead); } static now() { return Real.now() + ahead; } }; }")
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    page.evaluate("LRFSync.timing.push = 200")
    if not page.evaluate("LRFApp.syncInfo().configured"):
        page.evaluate("([url, key, name]) => LRFApp.sync().connect(url, key, name)", [CLOUD, KEY, name])
    page.wait_for_function(IN_STEP)
    return page


def read(page, until=None):
    """The kitchens' plans read again now, until the record says what it should; with nothing to wait for, past the quiet moment it would be written in."""
    page.wait_for_function(IN_STEP)
    page.evaluate("LRFKitchensPage.load(true)")
    if until:
        page.wait_for_function(f"log => {until}", arg=page.evaluate_handle(f"() => () => {LOG}"))
    else:
        page.wait_for_timeout(3000)


def change(page, step):
    """A change of the grower's, and the cloud with it."""
    was = page.evaluate(ETAG)
    page.evaluate(step)
    page.wait_for_function(f"etag => {IN_STEP} && {ETAG} !== etag", arg=was)


def close(page):
    page.evaluate("LRFApp.kept()")
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    fresh = lambda: browser.new_context(viewport={"width": 1280, "height": 900}, timezone_id="America/New_York")
    try:
        laptop = fresh()
        page = opened(laptop, "2027-07-05")
        change(page, "LRFApp.commit('Marsh Table', [{ kind: 'customer', before: null, after: { id: 'marsh', name: 'Marsh Table', kind: 'wholesale', share: 100, prices: {} } }])")
        token = page.evaluate(LINK).rsplit("/", 1)[1]
        sheet = ask(f"/__chef/chef/s/{token}")["sheet"]
        i = sheet["mondays"].index(JULY)
        crop, other = [c for c in sheet["crops"] if c["weekly"][i] >= 4 and c["weekly"][i + 1] >= 4 and c["weekly"][i + 2] >= 4 and "_" not in c["id"]][:2]
        wants = round(crop["weekly"][i]) + 20
        line = lambda c, weeks, amount, kind="amount": {"kind": kind, "row": c["id"], "variant": "", "unit": c["unit"], "dates": weeks, "amount": amount}

        def send(items):
            return ask(f"/__chef/chef/s/{token}/batches", {"id": str(uuid.uuid4()), "version": ask(f"/__chef/chef/s/{token}")["version"], "items": items})

        send([line(crop, [JULY], 4), line(crop, [JULY], wants, "more")])
        key, sent = f"{crop['id']}|{crop['unit']}", page.evaluate(ETAG)
        read(page, f"log()['{JULY}']?.rows['{key}']")
        have = page.evaluate(SELL, [key, JULY])
        row = page.evaluate(f"([week, key]) => ({LOG})[week]?.rows[key]", [JULY, key])
        check("on July 5 the kitchen's own link asks for more than there is in the week of July 12: both amounts are kept, and who asked", row and [row["asked"], row["have"], row["who"]] == [wants, have, {"marsh": {"name": "Marsh Table", "ask": wants}}], [row, have])
        check("it is no step of the grower's and nothing to send", page.evaluate("LRFApp.state.undo.length") == 1 and page.evaluate(ETAG) == sent and page.evaluate(IN_STEP))
        change(page, "LRFApp.saveWaterFeed({ ...LRFApp.state.plan.lrfNext.waterFeed, zones: { z1: { id: 'z1' } } }, 'A zone')")
        close(page)

        # in the week itself: a yield is changed, then a step on the water book is taken back after the record has moved on
        page = opened(laptop, "2027-07-14")
        read(page, f"log()['{JULY}'].day === '2027-07-14'")
        change(page, "LRFApp.saveWaterFeed({ ...LRFApp.state.plan.lrfNext.waterFeed, zones: { z1: { id: 'z1' }, z2: { id: 'z2' } } }, 'Another zone')")
        send([line(crop, [JULY], 4), line(crop, [JULY], wants + 5, "more"), line(other, ["2027-07-19", "2027-07-26"], 4)])
        read(page, f"log()['{JULY}'].rows['{key}'].asked === {wants + 5}")
        moved = page.evaluate(f"key => ({LOG})['{JULY}'].rows[key].asked", key)
        page.evaluate("LRFApp.undo()")
        undone = page.evaluate(f"key => [Object.keys(LRFApp.state.plan.lrfNext.waterFeed.zones), ({LOG})['{JULY}'].rows[key].asked, ({LOG})['{JULY}'].day, LRFApp.state.redo.length]", key)
        check("the week follows the kitchen's next plan, and an Undo of a water step takes back that step whole and leaves the record", [moved, undone] == [wants + 5, [["z1"], wants + 5, "2027-07-14", 1]], [moved, undone])
        july = page.evaluate(f"JSON.stringify(({LOG})['{JULY}'])")
        close(page)

        # the week after: a plan with nothing of that crop in it
        send([line(other, ["2027-07-19", "2027-07-26"], 4)])
        page = opened(laptop, "2027-07-20")
        read(page, "log()['2027-07-19'].day === '2027-07-20'")
        change(page, "(key => LRFApp.commit('Lower a yield', LRFForecast.kept(LRFApp.state.engine, { use: 'commercial' }).rows.find(r => r.key === key).plantings.map(x => LRFApp.state.engine.planting(x.p.id)).filter(p => p).map(before => ({ before, after: { ...before, yield: LRFApp.state.engine.yieldOf(before).per / 2 } }))))(" + json.dumps(key) + ")")
        read(page)
        check("on July 20 its new plan has none of it and the yield is halved: the week of July 12 is as it was, and this week has the new plan's", page.evaluate(f"JSON.stringify(({LOG})['{JULY}'])") == july and page.evaluate(f"Object.keys(({LOG})['2027-07-19'].rows)") == [f"{other['id']}|{other['unit']}"], page.evaluate(LOG))

        # its page turned to Season Planning: the service holds its plan back, and has it still
        page.evaluate("(async setup => { const link = await LRFChefLinks.manage(LRFApp.state.plan.customers.find(c => c.id === 'marsh')); await link.save({ ...setup, kinds: ['veg', 'micro'], hidden: [] }); })({ mode: 'planned' })")
        read(page, "log()['2027-07-19'].unread?.marsh?.since")
        held = page.evaluate(f"['2027-07-19', '2027-07-26'].map(week => Object.entries(({LOG})[week].rows).map(([key, r]) => [key, r.asked]))")
        check("while its page is for Season Planning, what the kitchen asked for stands, this week and the next", held == [[[f"{other['id']}|{other['unit']}", 4]]] * 2, held)
        page.evaluate("(async () => { const link = await LRFChefLinks.manage(LRFApp.state.plan.customers.find(c => c.id === 'marsh')); await link.save({ mode: 'live', kinds: ['veg', 'micro'], hidden: [] }); })()")
        read(page, "!log()['2027-07-19'].unread")
        send([line(other, ["2027-07-26"], 4)])
        read(page, "!Object.keys(log()['2027-07-19'].rows).length")
        check("back on its live page it sends a plan without this week, which the page still offers: this week's ask is taken back, the next stands", page.evaluate(f"Object.keys(({LOG})['2027-07-26'].rows)") == [f"{other['id']}|{other['unit']}"], page.evaluate(LOG))

        # a window that only shows the plan, and a practice copy: handed the kitchens' plans all the same
        before = page.evaluate(f"JSON.stringify({LOG})")
        second = laptop.new_page()
        second.goto(url)
        second.wait_for_function("LRFApp.windowState() === 'window' && LRFApp.state.ready")
        TRY = "([LRFApp.keepAsks(() => [], Date.now()), new Promise(go => setTimeout(() => go(JSON.stringify(" + LOG + ")), 4000))])[1]"
        shown = second.evaluate(f"JSON.stringify({LOG})")
        check("a window that only shows the plan writes none", second.evaluate(TRY) == shown)
        second.close()
        close(page)
        copy = laptop.new_page()
        copy.goto(url + "?practice=2027-07-27")
        copy.wait_for_function("document.body.dataset.copy === 'ready'")
        check("a practice copy writes none", copy.evaluate(TRY) == before)
        copy.close()

        # a week the kitchens' plans can't be read in
        laptop.route(CLOUD + "/chef/requests", lambda route: route.abort())   # before the page opens: it reads them by itself as it does
        page = opened(laptop, "2027-08-03")
        page.evaluate("LRFApp.setView('kitchens')")
        read(page)
        blocked = page.evaluate(f"!!({LOG})['2027-08-02']")
        laptop.unroute(CLOUD + "/chef/requests")
        read(page, "log()['2027-08-02']")
        check("a week the kitchens' plans could not be read in has no record until they can, and then says that nothing was asked", [blocked, page.evaluate(f"({LOG})['2027-08-02']?.rows")] == [False, {}], [blocked, page.evaluate(LOG)])

        # another device gets them with the grower's next change
        change(page, "LRFApp.setOwn('crates', 'bench', 'Count crates on the benches')")
        phone = fresh()
        phone.route("**/data/**", lambda route: route.abort())
        pocket = opened(phone, "2027-08-03", "Phone")
        check("another device has every week with the grower's next change", pocket.evaluate(f"JSON.stringify(({LOG})['{JULY}'])") == july and pocket.evaluate(f"Object.keys({LOG}).length") >= 4, pocket.evaluate(f"Object.keys({LOG})"))
        phone.close()
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        service.terminate()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
