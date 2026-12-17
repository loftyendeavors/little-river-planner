"""Add a Days apart succession while a full backup is still importing its photos, then reopen.
usage: python3 -I backup_save_check.py <app-dir> <backup.zip>
"""
import functools
import http.server
import json
import os
import sys
import threading
import zipfile

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plan_store


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


target, backup = sys.argv[1:3]
with zipfile.ZipFile(backup) as archive:
    original = json.loads(archive.read("plan.json"))
expected = len(original["plantings"])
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
        print(f"{name}: {detail}", file=sys.stderr)


def records(page, stored=False):
    return page.evaluate(f"""async stored => {{
      const plan = stored ? JSON.parse(await {plan_store.READ_TEXT_JS}()) : LRFApp.state.plan;
      const runs = (plan.lrfNext || {{}}).runs || [];
      return {{count: plan.plantings.length, runs, map: (plan.lrfNext || {{}}).mapImage,
        made: plan.plantings.filter(p => p.run).map(p => [p.id, p.bedId, p.date, p.run.id])}};
    }}""", stored)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": 1480, "height": 1000})
    context.route("**/data/**", lambda route: route.abort())
    page = context.new_page()
    page.set_default_timeout(20000)
    try:
        page.goto(url)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate("""() => {
          const make = LRFThumbs.make, open = LRFApp.importBackup;
          const paused = new Promise(resolve => { window.releasePhoto = resolve; });
          LRFThumbs.make = async blob => {
            window.photoPaused = true;
            await paused;
            return make(blob);
          };
          LRFApp.importBackup = async (...args) => {
            window.importResult = await open(...args);
            return window.importResult;
          };
        }""")
        # Drop the backup through the page's usual import file control.
        page.set_input_files("#importFile", backup)
        page.wait_for_function("window.photoPaused")
        loaded = records(page)
        check("the backup is on screen while its photo work is pending", loaded["count"] == expected
              and not loaded["runs"] and page.evaluate("window.importResult === undefined"), loaded["count"])

        draft = page.evaluate("""() => {
          const app = LRFApp, eng = app.state.engine, year = app.planYear(), solver = LRFSuccession;
          const crop = solver.candidates(eng, true).find(c => c.name === 'Lettuce');
          if (!crop) return null;
          const gardens = solver.gardensFor(eng, crop).filter(g => g.kind === 'bed' && g.garden.type === 'field');
          for (const garden of gardens) for (let day = 1; day <= 17; day++) {
            const from = LRFEngine.d2s(new Date(year, 6, day)), to = LRFEngine.d2s(new Date(year, 6, day + 14));
            const options = { cropId: crop.id, by: 'beds', every: 7, datesFor: 'planting', from, to };
            if (solver.planRun(eng, { ...options, gardenIds: [garden.garden.id] }).sowings?.length !== 3) continue;
            LRFSuccessions.open({ ...options, gardenId: garden.garden.id });
            Object.assign(LRFSuccessions.state.D, { by: 'beds', every: '7', datesFor: 'planting', from, to });
            LRFSuccessions.render();
            return true;
          }
          return null;
        }""")
        add = page.locator('[data-hook="succ-add"]', has_text="Add 3 plantings")
        check("Example Farm offers three July lettuce plantings", draft and add.count() == 1)
        if draft and add.count() == 1:
            add.click()
            wanted = records(page)
            check("the ordinary Add button accepts the run while import is pending", wanted["count"] == expected + 3
                  and len(wanted["runs"]) == 1 and len(wanted["made"]) == 3
                  and page.evaluate("window.importResult === undefined"), wanted["made"])

            # Let the ordinary debounced write happen before releasing the importer. Its late write must not undo this one.
            plan_store.wait_for(page, "(text, n) => !!text && JSON.parse(text).plantings.length === n",
                                arg=expected + 3, timeout=20.0, raise_on_timeout=True)
            check("the header shows an import write is still owed while the photos are held",
                  page.locator("#saveState").get_attribute("data-state") == "saving",
                  page.locator("#saveState").text_content())
            page.evaluate("window.releasePhoto()")
            page.wait_for_function("window.importResult === true")
            page.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'")
            have = records(page, stored=True)
            check("at Saved the stored plan matches the open plan with the run, its beds, dates and map photo",
                  have == records(page) and have["count"] == expected + 3
                  and have["runs"] == wanted["runs"] and have["made"] == wanted["made"] and bool(have.get("map")),
                  [have["count"], have["made"]])

            page.close()
            page = context.new_page()
            page.goto(url)
            page.wait_for_function("window.LRFApp && LRFApp.state.ready")
            reopened = records(page)
            check("reopening keeps all three plantings and the single run on their original beds and dates",
                  reopened["count"] == expected + 3 and reopened["runs"] == wanted["runs"]
                  and reopened["made"] == wanted["made"], [reopened["count"], reopened["made"]])
    except Exception as error:
        check("the import and reopen check ran to completion", False, str(error))
    finally:
        browser.close()

print(json.dumps({"passed": count - len(failed), "of": count, "failed": failed}))
sys.exit(bool(failed))
