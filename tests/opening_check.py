"""Opens the planner on a computer and on a phone, waits, and closes it: what every check uses, so what tells none of them apart
(tests/touches.mjs). Run by b.sh as "opening"; it is in no part, since every other check opens the page too."""
import functools, http.server, json, sys, threading
from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
ready = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for size in ({'viewport': {'width': 1280, 'height': 800}}, {'viewport': {'width': 390, 'height': 844}, 'has_touch': True, 'is_mobile': True}):
        page = browser.new_context(**size).new_page()
        page.goto(f'http://127.0.0.1:{server.server_port}/index.html')
        page.wait_for_function('window.LRFApp && LRFApp.state.ready')
        page.wait_for_timeout(3000)   # what the page does by itself once it stands
        ready.append(True)
    browser.close()
print(json.dumps({'passed': len(ready), 'of': 2, 'failed': []}))
