"""Invite links and Start over (#278, a trial behind ?invites), against the sync Worker's own code served on this computer.
usage: python3 -I invite_check.py <site-dir> <repo-dir>      (the built site: a new browser there holds the sample, no plan)

  - an invite opened in a new browser is taken out of the address at once, asks before it connects, and connects; where the
    farm holds no plan yet, "Start a new plan…" opens; the passphrase is kept nowhere in the browser;
  - a link that cannot be read connects nothing; a browser already connected is not moved to another farm;
  - "Invite someone…" and "Start over…" show only with ?invites;
  - Start over keeps the plan as a snapshot first and refuses while Cloud sync is connected.
"""
import functools, http.server, json, os, socket, socketserver, subprocess, sys, threading, time
from playwright.sync_api import sync_playwright

target, repo = sys.argv[1], sys.argv[2]
KEY = 'two words twice two words twice'
failed, count = [], 0


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {json.dumps(detail, default=str)[:600]}", file=sys.stderr)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
ORIGIN = 'http://127.0.0.1:%d' % server.server_address[1]
sock = socket.socket(); sock.bind(('127.0.0.1', 0)); PORT = sock.getsockname()[1]; sock.close()
SYNC = 'http://127.0.0.1:%d' % PORT
service = subprocess.Popen(['node', os.path.join(repo, 'tools', 'sync_dev_server.mjs'), str(PORT), KEY], env={**os.environ, 'LRF_SYNC_DEV': '1'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.5)

READY = "window.LRFApp && LRFApp.state.ready"


def fresh(browser, query=''):
    ctx = browser.new_context(viewport={'width': 1480, 'height': 900}, service_workers='block')
    page = ctx.new_page()
    page.set_default_timeout(20000)
    page.goto(ORIGIN + '/index.html' + query)
    page.wait_for_function(READY)
    return ctx, page


def dialog(page, title):
    return page.locator('dialog.dialog', has=page.locator('h2', has_text=title))


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
    try:
        ctx, page = fresh(browser)
        link = page.evaluate("([u, k]) => LRFInvite.make(u, k, 'Test Farm')", [SYNC, KEY])
        check('the menu has no invite or start-over item without ?invites', page.locator('[data-hook=invite-open], [data-hook=start-over]').count() == 0)
        ctx.close()

        # a new browser opens the link
        ctx = browser.new_context(viewport={'width': 1480, 'height': 900}, service_workers='block')
        page = ctx.new_page()
        page.set_default_timeout(20000)
        page.goto(link)
        page.wait_for_function(READY)
        check('the invite is taken out of the address at once', '#join' not in page.url and 'join=' not in page.url, page.url)
        ask = dialog(page, 'Join Test Farm?')
        ask.wait_for()
        check('it asks before it connects', not page.evaluate('LRFApp.syncInfo().configured'))
        ask.locator('button', has_text='Join').click()
        page.wait_for_function('LRFApp.syncInfo().configured')
        sample = page.evaluate('LRFApp.isSample()')
        if sample:
            dialog(page, 'Start a new plan').wait_for()
            check('the farm holds no plan yet: Start a new plan opens', dialog(page, 'Start a new plan').count() == 1)
            farm_in = page.locator('[data-hook="start-farm"]').input_value()
            check('Start a new plan fills in the invite’s farm name', farm_in == 'Test Farm', farm_in)
        stored = page.evaluate("(() => { let all = ''; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); all += k + (localStorage.getItem(k) || ''); } return all; })()")
        check('the passphrase is kept nowhere in the browser', KEY not in stored and KEY.replace(' ', '') not in stored)
        # a second invite in a browser already connected changes nothing
        page.goto(link)
        page.wait_for_function(READY)
        page.wait_for_timeout(800)
        check('a browser already connected is not moved, and is told so', dialog(page, 'Join Test Farm?').count() == 0 and page.evaluate("(document.getElementById('toast') || {}).textContent || ''").find('already connected') >= 0)
        ctx.close()

        # a link that cannot be read
        ctx, page = fresh(browser)
        page.goto(ORIGIN + '/index.html#join=not-a-real-invite')
        page.wait_for_function(READY)
        page.wait_for_timeout(600)
        check('a link that cannot be read connects nothing and leaves the address clean', not page.evaluate('LRFApp.syncInfo().configured') and '#join' not in page.url)
        # a crafted link with an http non-local URL or embedded credentials is refused
        bad_url = page.evaluate("""() => {
          const b64 = t => btoa(t).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
          return '#join=' + b64(JSON.stringify({ v: 1, u: 'http://evil.example/sync', k: 'pass', n: 'Bad' }));
        }""")
        page.goto(ORIGIN + '/index.html' + bad_url)
        page.wait_for_function(READY)
        page.wait_for_timeout(400)
        check('an invite with a non-https non-local address is refused', dialog(page, 'Join').count() == 0 and not page.evaluate('LRFApp.syncInfo().configured'))
        ctx.close()

        # a browser that already holds a real local plan joins an empty invited slot: nothing is sent automatically
        ctx, page = fresh(browser)
        page.evaluate("(async () => LRFApp.startPlan({ farm: 'Private Farm', year: LRFApp.planYear(), frostLast: '05-01', frostFirst: '10-01' }))()")
        page.wait_for_function('!LRFApp.isSample()')
        clean_link = page.evaluate("([u, k]) => LRFInvite.make(u, k, 'Friend\\u202e\\nFarm')", [SYNC, KEY])
        page.goto(clean_link)
        page.wait_for_function(READY)
        ask2 = dialog(page, 'Join FriendFarm?')
        ask2.wait_for()
        # firing another hashchange while the confirm dialog is open must not stack a second dialog
        page.evaluate("l => { location.hash = l.slice(l.indexOf('#')); }", clean_link)
        page.wait_for_timeout(300)
        check('repeated invite hashchange does not stack confirm dialogs and strips bidi/control chars', page.locator('dialog.dialog').count() == 1)
        ask2.locator('button', has_text='Join').click()
        page.wait_for_function('LRFApp.syncInfo().configured')
        page.wait_for_timeout(600)
        info_after = page.evaluate('LRFApp.syncInfo()')
        check('joining an empty invited slot with an existing local plan sends nothing automatically',
              info_after['status'] == 'empty' and info_after.get('holdFirst') is True and info_after.get('cloud') is None, info_after)
        ctx.close()

        # Start over, with ?invites, in a browser with a plan and no Cloud sync
        ctx, page = fresh(browser, '?invites')
        check('with ?invites the farm’s page offers Invite someone and Start over', page.locator('[data-hook=invite-open]').count() == 1 and page.locator('[data-hook=start-over]').count() == 1)
        if page.evaluate('LRFApp.isSample()'):
            page.evaluate("(async () => LRFApp.startPlan({ farm: 'First Farm', year: LRFApp.planYear(), frostLast: '05-01', frostFirst: '10-01' }))()")
            page.evaluate("(() => { const p = LRFApp.state.plan; return true; })()")
        before = page.evaluate('LRFApp.contentKey()')
        done = page.evaluate("(async () => { const r = await LRFApp.startOver({ farm: 'Second Try', year: LRFApp.planYear(), frostLast: '05-01', frostFirst: '10-01' }); const s = LRFApp.snapshotsKept() ? (await LRFApp.snapshots()).rows.map(x => x.name) : null; return { r, farm: LRFApp.state.plan.settings.farm, n: LRFApp.state.plan.plantings.length, snaps: s }; })()")
        check('Start over gives an empty plan of the new name', done['r'] is True and done['farm'] == 'Second Try' and done['n'] == 0, done)
        check('and the plan before is kept as a snapshot', done['snaps'] is None or any(n.startswith('Before starting over') for n in done['snaps']), done['snaps'])
        check('the plan changed', page.evaluate('LRFApp.contentKey()') != before)
        # while Cloud sync is connected, Start over refuses (the old plan would be joined back in on other devices)
        page.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'test').catch(() => null)", [SYNC, KEY])
        page.wait_for_function('LRFApp.syncInfo().configured')
        refused = page.evaluate("(async () => { const r = await LRFApp.startOver({ farm: 'Again', year: LRFApp.planYear(), frostLast: '05-01', frostFirst: '10-01' }); return { r, said: (LRFApp.state.last || {}).text || '' }; })()")
        check('Start over refuses while Cloud sync is connected', refused['r'] is False and 'disconnect' in refused['said'].lower(), refused)
        page.evaluate("LRFApp.sync().disconnect()")
        # with no snapshot kept, nothing is replaced
        page.evaluate("() => { LRFSnaps.add = async () => { throw new Error('the browser refused'); }; }")
        key = page.evaluate('LRFApp.contentKey()')
        held = page.evaluate("(async () => { const r = await LRFApp.startOver({ farm: 'Third Try', year: LRFApp.planYear(), frostLast: '05-01', frostFirst: '10-01' }); return { r, said: (LRFApp.state.last || {}).text || '' }; })()")
        check('with no snapshot kept, Start over replaces nothing', held['r'] is False and page.evaluate('LRFApp.contentKey()') == key and 'nothing was replaced' in held['said'], held)
        ctx.close()
    except Exception as error:
        failed.append(f'stopped: {error}')
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()
        service.kill()

print(json.dumps({'passed': count - len([f for f in failed if not f.startswith('stopped')]), 'of': count, 'failed': failed}))
sys.exit(1 if failed else 0)
