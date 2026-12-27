"""Nothing replaces or rewrites the plan unless the plan as it stood was kept first (#221).
A plan loaded over the open one, with the snapshot made to fail: Cancel leaves the plan as it was; "Download, then load"
downloads the open plan and then loads. With snapshots working, the load asks nothing more and keeps one. "Plantings follow
the list" with the snapshot failing changes nothing.
usage: python3 -I snapshot_first_check.py <app-dir>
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
failed = []
count = 0


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {detail}", file=sys.stderr)


BREAK = "() => { window.keptAdd = window.keptAdd || LRFSnaps.add; LRFSnaps.add = async () => { throw new Error('the browser refused'); }; }"
MEND = "() => { if (window.keptAdd) LRFSnaps.add = window.keptAdd; }"
# a plan file like the open one with its first `drop` plantings left out, started loading; the promise is window.loading
START = """drop => {
  const plan = JSON.parse(JSON.stringify(LRFApp.state.plan));
  plan.plantings = plan.plantings.slice(drop); delete plan.lrfNext;
  window.loading = LRFApp.importBackup(new File([JSON.stringify(plan)], 'other plan.json', { type: 'application/json' }));
  window.loading.then(v => { window.loaded = v; });
  window.loaded = undefined;
}"""
STATE = "() => ({ key: LRFApp.contentKey(), n: LRFApp.state.plan.plantings.length })"


def dialog(page, title):
    return page.locator("dialog.dialog", has=page.locator("h2", has_text=title))


def asked_or_done(page):
    """Wait until the "Keep a copy first?" question is up or the load has finished; True when the question is up."""
    page.wait_for_function("window.loaded !== undefined || [...document.querySelectorAll('dialog.dialog h2')].some(h => h.textContent.includes('Keep a copy first?'))")
    return dialog(page, "Keep a copy first?").count() == 1


def finished(page):
    page.wait_for_function("window.loaded !== undefined")
    return page.evaluate("window.loaded")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 1000}, accept_downloads=True)
    context.route("**/data/**", lambda route: route.continue_())
    page = context.new_page()
    page.set_default_timeout(20000)
    try:
        page.goto(url)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready && window.LRFSnaps")
        before = page.evaluate(STATE)

        # 1. the snapshot fails and the grower cancels: nothing is loaded
        page.evaluate(BREAK)
        page.evaluate(START, 1)
        dialog(page, "Replace the plan in this app?").locator("button", has_text="Replace plan").click()
        ask = dialog(page, "Keep a copy first?")
        check("a failed snapshot stops the replace and offers a download", asked_or_done(page) and ask.locator("button", has_text="Download, then load").count() == 1)
        if ask.count():
            ask.locator("button", has_text="Cancel").click()
        check("cancelled: nothing is loaded", finished(page) is False)
        check("cancelled: the plan here is exactly as it was", page.evaluate(STATE) == before, [page.evaluate(STATE), before])

        # 2. the snapshot fails and the grower downloads first: the open plan is downloaded, then the file is loaded
        page.evaluate(START, 1)
        dialog(page, "Replace the plan in this app?").locator("button", has_text="Replace plan").click()
        ask = dialog(page, "Keep a copy first?")
        saved = None
        if asked_or_done(page):
            try:
                with page.expect_download(timeout=8000) as got:
                    ask.locator("button", has_text="Download, then load").click()
                saved = json.loads(open(got.value.path(), encoding="utf-8").read())
            except Exception as error:
                print("no download:", str(error).splitlines()[0], file=sys.stderr)
        check("the download holds the plan as it was", saved is not None and len(saved["plantings"]) == before["n"], saved and len(saved["plantings"]))
        check("after the download the file is loaded", finished(page) is True)
        after = page.evaluate(STATE)
        check("the loaded plan is the file's", after["n"] == before["n"] - 1, after)

        # 3. snapshots work: the load asks only its usual question and keeps the plan as it stood
        page.evaluate(MEND)
        kept0 = page.evaluate("(async () => (await LRFApp.snapshots()).rows.length)()")
        page.evaluate(START, 1)
        dialog(page, "Replace the plan in this app?").locator("button", has_text="Replace plan").click()
        check("with a snapshot kept, the load goes ahead", finished(page) is True)
        check("no download is asked for", dialog(page, "Keep a copy first?").count() == 0)
        rows = page.evaluate("(async () => (await LRFApp.snapshots()).rows.map(r => r.name))()")
        check("the plan as it stood is kept as a snapshot", len(rows) == kept0 + 1 and any(r.startswith("Before loading other plan.json") for r in rows), rows[:3])
        check("the loaded plan is the file's again", page.evaluate(STATE)["n"] == before["n"] - 2)

        # 4. plantings follow the list: with the snapshot failing, nothing changes
        page.evaluate(MEND)
        page.reload()
        page.wait_for_function("window.LRFApp && LRFApp.state.ready && window.LRFSnaps")
        ops = page.evaluate("(() => { const s = LRFApp.auditStudy(); return LRFApp.auditPreview(s.rows, {}).step.ops.length; })()")
        check("the made-up farm has plantings that would follow the list", ops > 0, ops)
        page.evaluate(BREAK)
        key = page.evaluate("LRFApp.contentKey()")
        done = page.evaluate("(async () => { const s = LRFApp.auditStudy(); return await LRFApp.auditApply(s.rows, {}); })()")
        check("with no snapshot kept, no planting follows the list", done is False and page.evaluate("LRFApp.contentKey()") == key, done)
        check("and the page says why", "could not be kept under Earlier versions" in (page.evaluate("(LRFApp.state.last || {}).text") or ""))
        page.evaluate(MEND)
        done = page.evaluate("(async () => { const s = LRFApp.auditStudy(); return !!(await LRFApp.auditApply(s.rows, {})); })()")
        check("with the snapshot kept, they follow it", done is True and page.evaluate("LRFApp.contentKey()") != key)
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]) if count else 0, "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
