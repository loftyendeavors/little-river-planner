"""The crop library put away (#257), in a real browser, on the made-up farm. It holds the way to add a crop on the Timeline, so a
break here blocks work: its key must bring it back, and it must never stay shut where it cannot be opened.

usage: python3 -I libfold_check.py <app-dir-or-built-site-dir> <shots-dir> [backup.zip]
The rules under test:
  - the Timeline opens with the library shut and nothing of it at the left; Crop library, in the page's head, opens it;
  - ‹ puts it away again, the head's key says so and has the keyboard; the choice is kept across a reload;
  - while a crop is carried the library shows, shut or not, so its Done is there to press;
  - shut, and the layout edited: that page has the whole width, the library aside, and it is shut as before afterwards;
  - in a narrow window its key opens it too.
"""
import functools, http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import on_timeline, to_place

target, shots = sys.argv[1], sys.argv[2]
BACKUP = sys.argv[3] if len(sys.argv) > 3 else None
os.makedirs(shots, exist_ok=True)
results, failed = [], []


def check(name, ok, detail=None):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok else '  ' + json.dumps(detail, default=str)[:600]))
    if not ok:
        failed.append(name)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = 'http://127.0.0.1:%d/index.html' % server.server_address[1]
SEEN = "(sel => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; })"
WIDE = "(() => Math.round(document.querySelector('.library').getBoundingClientRect().width))()"
KEY = '[data-hook="tl-library"]'


def opened(page):
    page.goto(url); page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000)
    if BACKUP and page.evaluate('LRFApp.isSample()'):
        page.set_input_files('#importFile', BACKUP)
        page.wait_for_function("!LRFApp.isSample() && LRFThumbs.count() > 100", timeout=240000)
    page.evaluate("LRFApp.setView('timeline')"); page.wait_for_timeout(300)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    errors = []
    try:
        ctx = browser.new_context(viewport={'width': 1000, 'height': 800}, service_workers='block')
        page = ctx.new_page(); page.on('pageerror', lambda e: errors.append(str(e)))
        if BACKUP:
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
        js = page.evaluate
        opened(page)
        chart = "(() => Math.round(document.querySelector('.stage').getBoundingClientRect().width))()"
        check('1000 wide: the Timeline opens with the library shut, nothing of it at the left', js(WIDE) == 0 and js(chart) == 1000, [js(WIDE), js(chart)])
        on_timeline(page, KEY, 300); w0 = js(WIDE)
        check('1000 wide: Crop library opens it, beside the chart', w0 > 150 and js(SEEN + "('#libSearch')") and js(chart) <= 1000 - w0, [w0, js(chart)])
        page.reload(); page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000); js("LRFApp.setView('timeline')"); page.wait_for_timeout(300)
        check('1000 wide: open, it stays open across a reload', js(WIDE) == w0, js(WIDE))
        page.click('[data-hook="lib-shut"]'); page.wait_for_timeout(300)
        check('1000 wide: ‹ puts it away', js(WIDE) == 0 and js(chart) == 1000, [js(WIDE), js(chart)])
        page.set_viewport_size({'width': 1500, 'height': 800}); page.wait_for_timeout(300)
        page.click(KEY); page.wait_for_timeout(300); on = page.get_attribute(KEY, 'aria-pressed'); page.click('[data-hook="lib-shut"]'); page.wait_for_timeout(300)
        after = [page.get_attribute(KEY, 'aria-pressed'), js("document.activeElement.dataset.hook")]
        check('1500 wide: the key in the head says whether it is open, and has the keyboard once ‹ is pressed', on == 'true' and after == ['false', 'tl-library'], [on, after])
        page.set_viewport_size({'width': 1000, 'height': 800}); page.wait_for_timeout(300); on_timeline(page, KEY, 300); page.click('[data-hook="lib-shut"]'); page.wait_for_timeout(300)
        check('1000 wide, the key in the menu: once ‹ is pressed the menu’s key has the keyboard', js("document.activeElement.dataset.hook") == 'tl-menu-key', js("document.activeElement.dataset.hook || document.activeElement.tagName"))
        page.reload(); page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000); js("LRFApp.setView('timeline')"); page.wait_for_timeout(300)
        check('1000 wide: shut, it stays shut across a reload', js(WIDE) == 0)
        crop = js("(() => { const c = LRFApp.state.engine.crops ? LRFApp.state.engine.crops()[0] : null; return c ? c.id : null; })()")
        check('the made-up farm has a crop to carry', bool(crop), crop)
        js("LRFApp.arm({ cropId: '%s' })" % crop); page.wait_for_timeout(250)
        check('1000 wide: while a crop is carried (body.armed) the library shows, so its Done is there to press',
              js("document.body.classList.contains('armed')") and js(WIDE) > 150 and js(SEEN + "('#libDone')"), {'wide': js(WIDE), 'armed': js("document.body.classList.contains('armed')")})
        js("LRFApp.arm(null)"); page.wait_for_timeout(250)
        check('1000 wide: put down, the library is away again as it was', js(WIDE) == 0, js(WIDE))
        # folded, then the layout edited: that page is the ground and its own panel, and the library stands aside for it
        js("LRFMapEdit.open({})"); page.wait_for_timeout(300)
        check('1000 wide: shut, and the layout edited: the ground and its own panel have the page, the library aside', js(WIDE) == 0 and js(SEEN + "('#layoutPanel')") and js(SEEN + "('#map')"), {'wide': js(WIDE)})
        js("LRFMapEdit.close()"); page.wait_for_timeout(200)
        # with the library shut, the row of Loose ends for plantings with no bed opens the Map's own list on those plantings
        wait_pid = js("(() => { const p = LRFApp.state.plan.plantings.find(x => x.bedId); return p ? p.id : null; })()")
        check('the made-up farm has a placed planting to send to To place', bool(wait_pid), wait_pid)
        if wait_pid:
            js("LRFApp.sendToWait('%s')" % wait_pid); page.wait_for_timeout(250)
            shut_ptr = js(WIDE) == 0 and not js(SEEN + "('#libList')")
            LIST = "({ view: LRFApp.state.view, waits: document.querySelectorAll('.np-map-list [data-waiting]').length })"
            def listed():   # the Map's first drawing can take a second or two, and its list comes after it
                try: page.wait_for_function("document.querySelectorAll('.np-map-list [data-waiting]').length > 0", timeout=8000)
                except Exception: pass
                return js(LIST)
            to_place(page); by_hand = listed()
            page.keyboard.press('Escape'); js("LRFApp.setView('timeline')"); page.wait_for_timeout(300)
            page.wait_for_function("!document.querySelector('.np-map-list [data-waiting]')"); to_place(page, 'keyboard'); by_key = listed()
            check('their row in Loose ends opens the Map on its list of crops, by hand and by keyboard, and the library stays shut', shut_ptr and by_hand == {'view': 'map', 'waits': 1} and by_key == by_hand and js("document.body.hasAttribute('data-lib-shut')"), [shut_ptr, by_hand, by_key])
            page.keyboard.press('Escape'); js("LRFApp.setView('timeline')"); page.wait_for_timeout(300)
            js("LRFApp.undo()"); page.wait_for_timeout(200)
        ctx.close()
        # a narrow window: shut at first, and its key brings it under the chart
        ctx = browser.new_context(viewport={'width': 600, 'height': 800}, service_workers='block')
        page = ctx.new_page(); page.on('pageerror', lambda e: errors.append(str(e)))
        if BACKUP:
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
        opened(page)
        page.evaluate("LRFSowView.leavePhone(); LRFApp.setView('timeline')"); page.wait_for_timeout(300)
        before = page.evaluate(SEEN + "('#libList')"); on_timeline(page, KEY, 300)
        check('600 wide, the full planner: the library is shut at first, and its key opens it', not before and page.evaluate(SEEN + "('#libList')"), before)
        ctx.close()
    except Exception as e:
        check('the check ran to its end', False, repr(e)[:600])
    check('no error on the page', not errors, errors[:3])
    browser.close()

print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
sys.stdout.flush()
