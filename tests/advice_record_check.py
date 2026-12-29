"""The season's record of advice (#317) on the page, on the made-up farm: a week kept with its advice, run, outcome and a tripped
link shows under Water, Irrigation, Season; the record comes back whole after a backup and a restore; and with Water and feed
switched off the list is not drawn, and the record is still in the plan when it is switched on again."""
import functools
import http.server
import json
import sys
import threading
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed = [], []
def check(label, result, detail=None):
    (passed if result else failed).append(label)
    if not result and detail is not None:
        print('   ', label, '::', str(detail)[:600], file=sys.stderr)
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1280, 'height': 900}, timezone_id='UTC')
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp?.state.ready')
        # a house of the plan, found on it, and a Wednesday in June of the plan's year
        setup = page.evaluate("""() => {
          const A = LRFAdviceLog, plan = LRFApp.state.plan, year = LRFApp.planYear();
          const house = plan.gardens.find(g => g.type === 'greenhouse' && plan.beds.some(b => b.gardenId === g.id));
          if (!house) return null;
          const june = new Date(Date.UTC(year, 5, 1)), wed = new Date(+june + ((3 - june.getUTCDay() + 7) % 7) * 86400000);
          const day = wed.toISOString().slice(0, 10), at = day + 'T06:00:00.000Z';
          let book = LRFApp.state.plan.lrfNext?.waterFeed || {};
          book = A.advise(book, house.id, day, { minutes: 40, light: 'mixed', at });
          book = A.ran(book, house.id, day, { minutes: 40, at });
          book = A.after(book, house.id, day, { verdict: 'right', note: 'back to its full line by noon', at });
          book = A.link(book, house.id, day, 'disease', { status: 'look', at });
          LRFApp.saveWaterFeed(book, 'Advice kept for a check');
          return { gid: house.id, day, week: A.weekOf(day) };
        }""")
        check('the plan has a house to keep a record for', setup is not None)
        kept = lambda: page.evaluate("""([gid, week]) => {
          const w = LRFAdviceLog.weeks(LRFApp.state.plan.lrfNext?.waterFeed || {}, { gardenId: gid })[0];
          return w ? { week: w.week, advised: w.advisedMinutes, ran: w.ranMinutes, right: w.verdicts.right, tripped: w.tripped.join() } : null;
        }""", [setup['gid'], setup['week']])
        whole = {'week': setup['week'], 'advised': 40, 'ran': 40, 'right': 1, 'tripped': 'disease'}
        check('a week with one watering suggestion and one tripped link is kept with its outcome', kept() == whole, kept())

        def season_list():
            page.evaluate("LRFApp.setView('water')")
            page.get_by_role('button', name='Irrigation', exact=True).click()
            page.get_by_role('button', name='Season', exact=True).click()
            return page.locator('[data-hook=wf-advice-week]')
        rows = season_list()
        text = rows.first.inner_text() if rows.count() else ''
        check('Irrigation, Season lists the week with its advice, the minutes run, the outcome and the link that tripped',
              rows.count() == 1 and ('Week %d' % int(setup['week'].split('-W')[1])) in text and '40 min' in text and 'mixed' in text
              and 'Disease weather' in text, text)

        # a walk with a photo, which is no variety's (#451): the backup file is the plan only and brings no pictures
        page.wait_for_function('LRFThumbs.count() > 0')
        page.evaluate("""async ([gid, day]) => {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 8;
          for (const id of ['walk-photo-1', 'look-photo-1']) await LRFApp.keepThumb(id, canvas.toDataURL('image/jpeg'));
          const walked = LRFWalkLog.problem(LRFApp.state.plan.lrfNext.waterFeed, gid, day, { code: 'edema', photo: 'walk-photo-1', at: day + 'T13:00:00.000Z' });
          const book = LRFPestLog.save(walked, { id: 'look-1', kind: 'look', day, places: [{ gardenId: gid }], code: 'aphids', photos: ['look-photo-1'], at: day + 'T13:00:00.000Z' });
          LRFApp.saveWaterFeed(book, 'A walk kept for a check');
        }""", [setup['gid'], setup['day']])
        walk = lambda: page.evaluate("""() => ({ named: [...LRFWalkLog.photoIds(LRFApp.state.plan.lrfNext?.waterFeed)].join(), picture: !!LRFThumbs.get('walk-photo-1') })""")
        look = lambda: page.evaluate("""() => ({ named: [...LRFPestLog.photoIds(LRFApp.state.plan.lrfNext?.waterFeed)].join(), picture: !!LRFThumbs.get('look-photo-1') })""")
        had, looked = walk(), look()

        # a backup and a restore: the download is caught, the record cleared, the file opened again
        restored = page.evaluate("""async () => {
          let text = null;
          window.claude = { use: async () => ({ save: async ({ data }) => { text = await data.text(); } }) };
          await LRFApp.exportBackup();
          delete window.claude;
          if (!text) return 'no backup was made';
          const book = { ...(LRFApp.state.plan.lrfNext?.waterFeed || {}) };
          delete book.weeks;
          delete book.walks;
          delete book.pests;
          LRFApp.saveWaterFeed(book, 'Advice cleared for a check');
          const cleared = !LRFApp.state.plan.lrfNext?.waterFeed?.weeks;
          const ask = LRFUI.confirm;
          LRFUI.confirm = async () => true;
          let ok = false;
          try { ok = await LRFApp.importBackup(new File([text], 'advice-check.json', { type: 'application/json' }), { asked: true }); } finally { LRFUI.confirm = ask; }
          return { ok: !!ok, cleared };
        }""")
        check('the record survives a backup and a restore', isinstance(restored, dict) and restored['ok'] and restored['cleared'] and kept() == whole, [restored, kept()])

        check('a farm walk and its photo survive a backup and a restore', had == {'named': 'walk-photo-1', 'picture': True} and walk() == had, [had, walk()])
        check('a look for pests and its photo survive a backup and a restore', looked == {'named': 'look-photo-1', 'picture': True} and look() == looked, [looked, look()])

        # the same plan opened with a file of pictures that lacks the walk's photo (the folder, the cloud): it stays where it was never
        # sent, and goes where both held it when last in step, since another device has deleted it
        reopened = page.evaluate("""async () => {
          let text = null;
          window.claude = { use: async () => ({ save: async ({ data }) => { text = await data.text(); } }) };
          await LRFApp.exportBackup();
          delete window.claude;
          const [id, uri] = Object.entries(LRFThumbs.all()).find(([key]) => !['walk-photo-1', 'look-photo-1'].includes(key));
          const ask = LRFUI.confirm;
          LRFUI.confirm = async () => true;
          const open = sentThumbs => LRFApp.importBackup(new File([text], 'pictures-check.json', { type: 'application/json' }), { asked: true, exact: true, quiet: true, thumbs: JSON.stringify({ [id]: uri }), sentThumbs });
          const has = () => [!!LRFThumbs.get('walk-photo-1'), !!LRFThumbs.get(id)];
          const out = [];
          try {
            await open(undefined);
            out.push(has());
            await open(['walk-photo-1']);
            out.push(has());
          } finally { LRFUI.confirm = ask; }
          return out;
        }""")
        check("a walk's photo not sent yet stays when the plan is opened with pictures that lack it, and one deleted on another device goes", reopened == [[True, True], [False, True]], reopened)

        # Water and feed switched off: no list; on again: the record as it was
        page.evaluate("LRFApp.setFeature('water', false)")
        page.evaluate("LRFApp.setView('water')")
        page.wait_for_timeout(200)
        off = page.evaluate("""() => ({ tab: !document.querySelector('[data-view-btn=water]')?.hidden, view: LRFApp.state.view,
          list: document.querySelectorAll('[data-hook=wf-advice-record]').length + document.querySelectorAll('[data-hook=wf-advice-week]').length })""")
        check('with Water and feed off the record\'s list is not shown', not off['tab'] and off['list'] == 0 and off['view'] != 'water', off)
        check('switched off, the record stays in the plan', kept() == whole, kept())
        page.evaluate("LRFApp.setFeature('water', true)")
        rows = season_list()
        check('switched on again, the week is listed as before', rows.count() == 1, rows.count())
        # a stretch marked by hand on the walk's beds is the one drawn when the planner is closed and opened again
        walker = browser.new_page(viewport={'width': 390, 'height': 844}, timezone_id='UTC')
        walker.on('pageerror', lambda err: errors.append(str(err)))
        walker.clock.set_fixed_time(setup['day'] + 'T14:00:00Z')
        ground = walker.locator('dialog.np-walk .np-bed-ground')

        def press(words=None):
            walker.wait_for_timeout(450)   # the walk lets no second press through sooner, so a double touch skips no page
            keys = walker.locator('dialog.np-walk button:visible:enabled')
            (keys.filter(has_text=words) if words else keys).last.click()

        def to_the_beds():
            walker.goto(f'http://127.0.0.1:{server.server_port}/')
            walker.wait_for_function('window.LRFApp?.state.ready')
            walker.evaluate('gid => LRFWalkView.open(gid)', setup['gid'])
            press('Anything new')
            press('Dry spot')
            ground.first.wait_for()
            walker.wait_for_timeout(450)
        marked = lambda: ground.first.evaluate("el => [...el.querySelectorAll('u')].map(u => u.style.top + ' ' + u.style.height)")
        kept_places = lambda: walker.evaluate("([gid, day]) => Object.values(LRFApp.state.plan.lrfNext?.waterFeed?.walks?.[gid + '|' + day]?.problems || {}).filter(x => x.code === 'drySpot').flatMap(x => x.places.map(({ spot, from, to }) => [spot, from, to]))", [setup['gid'], setup['day']])
        to_the_beds()
        box = ground.first.bounding_box()
        middle = box['x'] + box['width'] / 2
        walker.mouse.move(middle, box['y'] + 0.1 * box['height'])
        walker.mouse.down()
        walker.mouse.move(middle, box['y'] + 0.35 * box['height'], steps=3)
        walker.mouse.up()
        drawn = marked()
        press()
        walker.wait_for_function("([gid, day]) => Object.values(LRFApp.state.plan.lrfNext?.waterFeed?.walks?.[gid + '|' + day]?.problems || {}).length", arg=[setup['gid'], setup['day']])
        first = kept_places()
        to_the_beds()
        check('a stretch marked on a bed is saved as marked, and drawn on the same plants after the planner is opened again',
              [[x[0], round(x[1] or 0, 2), round(x[2] or 0, 2)] for x in first] == [['back', 0.1, 0.35]] and len(drawn) == 1 and marked() == drawn,
              [first, drawn, marked()])
        check('no page error', not errors, errors)
        browser.close()
except Exception as exc:
    failed.append(str(exc))
finally:
    server.shutdown()
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed}))
sys.exit(bool(failed))
