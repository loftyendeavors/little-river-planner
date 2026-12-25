"""The dot that keeps the screen from dozing (js/awake.js, #1393): it moves while a touch may be near, and not a moment longer.

usage: python3 -I awake_check.py <app-dir>
"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok: failed.append(name)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()

# a computer that says whether it is plugged in, and a page whose place in front the check can change
STAND = """window._power = Object.assign(new EventTarget(), { charging: %s }); navigator.getBattery = async () => window._power; window._front = true; window._hidden = false;
  document.hasFocus = () => window._front; Object.defineProperty(document, 'hidden', { get: () => window._hidden });"""
MOVES = "document.getAnimations().filter(a => a.effect.target.className === 'np-awake' && a.playState === 'running').length"

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    def opened(charging="true", **more):
        page = browser.new_context(**more).new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
        page.add_init_script(STAND % charging)
        page.clock.install()
        page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html")
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate("dispatchEvent(new Event('focus'))")
        return page
    def after(page, seconds):
        page.clock.run_for(seconds * 1000)
        return page.evaluate(MOVES)

    page = opened()
    check("plugged in and in front, it goes on moving with nobody touching anything", [after(page, 1), after(page, 300)] == [1, 1])
    page.evaluate("() => { _front = false; dispatchEvent(new Event('blur')); }")
    check("with another window in front it stops within a minute", [after(page, 50), after(page, 11)] == [1, 0])
    page.evaluate("() => { _front = true; dispatchEvent(new Event('focus')); }"); again = page.evaluate(MOVES)
    page.evaluate("() => { _hidden = true; document.dispatchEvent(new Event('visibilitychange')); }"); gone = page.evaluate(MOVES)
    check("back in front it moves at once, and out of sight it stands still at once", [again, gone] == [1, 0], [again, gone])
    page.emulate_media(media="print")
    check("it is not on paper", page.evaluate("getComputedStyle(document.querySelector('.np-awake')).display") == "none")
    page.context.close()

    page = opened("false")
    page.mouse.move(300, 300)
    held = [after(page, 50), after(page, 11)]
    page.mouse.move(310, 300)
    check("on battery it stops a minute after the last touch, and the next one starts it", held == [1, 0] and page.evaluate(MOVES) == 1, held)
    page.context.close()

    page = opened(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page.touchscreen.tap(200, 20)
    check("on a phone it stops four seconds after the last touch", [after(page, 3), after(page, 2)] == [1, 0])
    page.context.close()
    browser.close()
check("no error was written", not errors, errors[:5])
print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12]}, default=str))
sys.stdout.flush(); os._exit(1 if failed else 0)
