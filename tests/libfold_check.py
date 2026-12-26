"""The crop library put away (#257), in a real browser, on the made-up farm. Folding it hides the only way to add a crop, so a
break here blocks work: the strip must bring it back, and it must never stay folded where it cannot be opened.

usage: python3 -I libfold_check.py <app-dir-or-built-site-dir> <shots-dir> [backup.zip]
The rules under test:
  - above a phone's width, ‹ folds the library to a strip of 36 px and the map takes the room;
  - the strip opens it again and puts the cursor in the search box; the choice is kept across a reload;
  - while a crop is carried the library shows, folded or not, so its Done is there to press;
  - folded, and the layout edited: the library is whole, the layout's panel shows, and ‹ is not offered;
  - on a phone's width a library kept folded is shown exactly as one never folded.
"""
import functools, http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import to_place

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


def opened(page):
    page.goto(url); page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000)
    if BACKUP and page.evaluate('LRFApp.isSample()'):
        page.set_input_files('#importFile', BACKUP)
        page.wait_for_function("!LRFApp.isSample() && LRFThumbs.count() > 100", timeout=240000)
    page.evaluate("LRFApp.setView('map')"); page.wait_for_timeout(300)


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
        w0 = js(WIDE)
        page.click('[data-hook="lib-shut"]'); page.wait_for_timeout(300)
        check('1000 wide: ‹ folds the library to a strip of 36 px, and the search box is gone', js(WIDE) == 36 and js(SEEN + "('[data-hook=\"lib-open\"]')") and not js(SEEN + "('#libSearch')"), {'before': w0, 'after': js(WIDE)})
        page.reload(); page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000); js("LRFApp.setView('map')"); page.wait_for_timeout(300)
        check('1000 wide: folded, it stays folded across a reload', js(WIDE) == 36)
        crop = js("(() => { const c = LRFApp.state.engine.crops ? LRFApp.state.engine.crops()[0] : null; return c ? c.id : null; })()")
        check('the made-up farm has a crop to carry', bool(crop), crop)
        js("LRFApp.arm({ cropId: '%s' })" % crop); page.wait_for_timeout(250)
        check('1000 wide: while a crop is carried (body.armed) the library shows, so its Done is there to press',
              js("document.body.classList.contains('armed')") and js(WIDE) > 36 and js(SEEN + "('#libDone')"), {'wide': js(WIDE), 'armed': js("document.body.classList.contains('armed')")})
        js("LRFApp.arm(null)"); page.wait_for_timeout(250)
        check('1000 wide: put down, the library folds again as it was', js(WIDE) == 36, js(WIDE))
        # folded, then the layout edited: the library is whole and the layout's own panel is there to work in
        js("LRFMapEdit.open({})"); page.wait_for_timeout(300)
        check('1000 wide: folded, and the layout edited: the library is whole and the layout panel shows', js(WIDE) > 36 and js(SEEN + "('#layoutSide')") and not js(SEEN + "('[data-hook=\"lib-shut\"]')"), {'wide': js(WIDE)})
        js("LRFMapEdit.close()"); page.wait_for_timeout(200)
        page.click('[data-hook="lib-open"]'); page.wait_for_timeout(300)
        check('1000 wide: the strip opens it again, with the cursor in the search box', js(WIDE) == w0 and js("document.activeElement && document.activeElement.id") == 'libSearch', {'wide': js(WIDE), 'focus': js("document.activeElement && document.activeElement.id")})
        # #613: with the library folded, the row of Loose ends for plantings with no bed opens it on those plantings, by pointer and by keyboard
        wait_pid = js("(() => { const p = LRFApp.state.plan.plantings.find(x => x.bedId); return p ? p.id : null; })()")
        check('the made-up farm has a placed planting to send to To place', bool(wait_pid), wait_pid)
        if wait_pid:
            js("LRFApp.sendToWait('%s')" % wait_pid); page.wait_for_timeout(250)
            page.click('[data-hook="lib-shut"]'); page.wait_for_timeout(250)
            shut_ptr = js(WIDE) == 36 and not js(SEEN + "('#libList')")
            to_place(page); page.wait_for_timeout(250)
            ptr_ok = shut_ptr and js(WIDE) > 36 and not js("document.body.hasAttribute('data-lib-shut')") and js("LRFPanels.scope()") == 'wait' and js(SEEN + "('[data-hook=\"waiting-row\"]')")
            check('1000 wide: with the library folded, clicking their row in Loose ends opens it on those plantings', ptr_ok,
                  {'shut': shut_ptr, 'wide': js(WIDE), 'scope': js("LRFPanels.scope()"), 'row': js(SEEN + "('[data-hook=\"waiting-row\"]')")})
            js("LRFPanels.setScope('mine')"); page.wait_for_timeout(150)
            page.click('[data-hook="lib-shut"]'); page.wait_for_timeout(250)
            shut_kbd = js(WIDE) == 36 and not js(SEEN + "('#libList')")
            to_place(page, 'keyboard'); page.wait_for_timeout(250)
            kbd_ok = shut_kbd and js(WIDE) > 36 and not js("document.body.hasAttribute('data-lib-shut')") and js("LRFPanels.scope()") == 'wait' and js(SEEN + "('[data-hook=\"waiting-row\"]')")
            check('1000 wide: with the library folded, pressing their row by keyboard opens it on those plantings', kbd_ok,
                  {'shut': shut_kbd, 'wide': js(WIDE), 'scope': js("LRFPanels.scope()"), 'row': js(SEEN + "('[data-hook=\"waiting-row\"]')")})
            js("LRFApp.undo()"); page.wait_for_timeout(200)
        ctx.close()
        # a phone's width: the library kept folded in this browser changes nothing there (the phone has its own way of showing it)
        PHONE = "({ lib: getComputedStyle(document.querySelector('.library')).display, cols: getComputedStyle(document.querySelector('.work')).gridTemplateColumns, strip: getComputedStyle(document.querySelector('.lib-open')).display })"
        seen = []
        for kept in (False, True):
            ctx = browser.new_context(viewport={'width': 600, 'height': 800}, service_workers='block')
            if kept:
                ctx.add_init_script("try { localStorage.setItem('lrf-next:lib-shut', '1'); } catch (_) {}")
            page = ctx.new_page(); page.on('pageerror', lambda e: errors.append(str(e)))
            if BACKUP:
                page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
            opened(page)
            seen.append(page.evaluate(PHONE))
            ctx.close()
        check('600 wide: a library kept folded is shown on a phone exactly as one never folded, with no strip', seen[0] == seen[1] and seen[1]['strip'] == 'none', seen)
    except Exception as e:
        check('the check ran to its end', False, repr(e)[:600])
    check('no error on the page', not errors, errors[:3])
    browser.close()

print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
sys.stdout.flush()
