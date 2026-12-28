"""Water, This week (#858), pressed as a grower does, on the made-up farm in the week of June 28, 2027: on Monday every zone's week is approved
in one press and taken back; on Friday, when rain that was counted did not come, a zone is left out, the rest approved, and one left alone
stays quiet; a job from last week is ticked; the extra runs are answered from Today; with no forecast nothing asks and every zone keeps its minutes; in a window that only looks,
no key works; an extra run started on Clocks is no longer asked for here. Nothing but that run is sent, and it goes to a stand-in.
usage: python3 water_week_check.py <app-dir>      WIDTH=390 for the phone
"""
import functools
import http.server
import json
import os
import sys
import threading
from playwright.sync_api import sync_playwright

WIDTH = int(os.environ.get('WIDTH', 1280))
PHONE = WIDTH < 600


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed = [], []


def check(label, result, detail=None):
    (passed if result else failed).append(label)
    if not result and detail is not None:
        print('   ', label, '::', str(detail)[:900], file=sys.stderr)


# The farm's zones and what ran last week. Front Field South starts Monday under its refill point; Glass East has all it can hold.
FARM = """([day, sky, rain, ranTo]) => {
  const E = LRFEngine, W = LRFWaterFeed, A = LRFAdviceLog, K = LRFWalkLog, MON = '2027-06-28';
  const dates = Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(E.s2d(MON), i))), before = dates.map(d => E.d2s(E.addDays(E.s2d(d), -7)));
  const zones = {
    south: { id: 'south', gardenId: 'g-south-field', name: 'Front Field South', controller: 'Fields', station: 1, beds: ['south-field-1'], tawIn: 1.2, refill: 50, inPerHour: 0.45, maxMinutes: 60, startLevel: 43.1, kc: 1.35 },
    north: { id: 'north', gardenId: 'g-south-field', name: 'Front Field North', controller: 'Fields', station: 2, beds: ['south-field-3'], tawIn: 1.2, refill: 50, inPerHour: 0.5, maxMinutes: 60, startLevel: 66, kc: 1.05 },
    east: { id: 'east', gardenId: 'g-south-field', name: 'Glass East', controller: 'Fields', station: 3, beds: ['south-field-2'], tawIn: 1, refill: 50, inPerHour: 0.4, maxMinutes: 45, startLevel: 100, kc: 0.75 }
  };
  const reports = {}, ran = (days, minutes) => days.forEach(d => Object.keys(zones).forEach(id => {
    const at = d + 'T09:00:00.000Z', r = W.run(zones[id], { id: id + d, at, entered: at, elapsed: minutes[id], planned: '', meter: '', status: 'Completed', source: 'Grower observation' });
    reports[r.id] = r;
  }));
  ran(before, { south: 28, north: 21, east: 30 });
  let book = K.task({ zones, reports }, { id: 'left', gardenId: 'g-south-field', text: 'Write the Dosatron’s strength in', from: { walk: 'g-south-field|' + before[4], key: 'set:dose' }, at: before[4] + 'T12:00:00.000Z' });
  const skyOf = (sun, wet) => ({ sun: 0.6, days: dates.map((date, i) => ({ date, et0In: 0.2 * sun[i], rainIn: wet[i], light: 'mixed' })) });
  const opts = forecast => ({ forecast, clocks: { controllers: [{ name: 'Fields' }] } });
  if (day !== MON) {
    const week = LRFFarmWeek.weekWater(LRFEngine.create({ ...LRFApp.state.plan, lrfNext: { waterFeed: book } }, LRFLibrary), MON, opts(skyOf([1, 1, 1, 1.2, 0.7, 1, 1], [0, 0, 0, 0.35, 0, 0, 0])));
    book = A.approveWeek(book, MON, { ...week.approval, by: 'Farm', at: MON + 'T10:30:00.000Z' });
    ran(dates.filter(d => d < day), Object.fromEntries(week.rows.map(r => [r.zoneId, r.thisWeek.minutesADay])));
    book = { ...book, reports };
  }
  LRFFarmWeek.weekOpts = () => opts(sky && skyOf(sky, rain));
  LRFApp.saveWaterFeed(book, 'A week for a check');
}"""
MONDAY = ['2027-06-28', [1, 1, 1, 1.2, 0.7, 1, 1], [0, 0, 0, 0.35, 0, 0, 0]]
FRIDAY = ['2027-07-02', [1, 1, 1, 1.2, 1, 1.2, 1.2], [0, 0, 0, 0.02, 0, 0, 0]]
SATURDAY = ['2027-07-03', *FRIDAY[1:]]
KEPT = """day => {
  const A = LRFAdviceLog, book = LRFApp.state.plan.lrfNext.waterFeed, week = A.approvalOf(book, day);
  return { zones: week && Object.fromEntries(Object.entries(week.zones).map(([id, z]) => [id, z.minutesADay])), one: Object.fromEntries(A.oneOffsOf(book, day).map(a => [a.zoneId, a.fate])),
    left: LRFWalkLog.tasks(book).filter(t => !t.done).length, runs: Object.keys(book.reports).length };
}"""

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        errors, sent = [], []

        def farm(case, look=False):
            """The planner opened on a day of that week, on Water."""
            day = case[0]
            page = browser.new_page(viewport={'width': WIDTH, 'height': 844 if PHONE else 900}, timezone_id='America/New_York', has_touch=PHONE, is_mobile=PHONE)
            page.on('pageerror', lambda err: errors.append(str(err)))
            page.on('request', lambda r: sent.append(r.url) if r.method != 'GET' and 'sync.test' not in r.url else None)
            page.clock.install(time=day + 'T12:05:00Z')
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.wait_for_function('window.LRFApp?.state.ready')
            page.evaluate(FARM, case + [None])
            if look:
                page.evaluate("LRFApp.windowState = () => 'look'")
            page.evaluate("LRFSowView.openWater()" if PHONE else "LRFApp.setView('water')")
            page.wait_for_selector('#waterView .np-w-needs')
            return page

        hook = lambda page, name: page.locator(f'[data-hook="{name}"]')
        words = lambda page, sel: ' '.join(page.locator(sel).first.inner_text().split())
        fits = lambda page: page.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#waterView, .np-w-sheet')].every(e => e.scrollWidth <= e.clientWidth)")

        def zone(page, zone_id):
            """The card of one zone: beside the list, or up from the foot on a phone."""
            row = page.locator(f'[data-hook="ww-row"][data-zone="{zone_id}"]')
            if not row.count():
                hook(page, 'ww-outside').click()
            row.click()
            return '.np-w-zone[data-zone]'

        def close(page):
            if PHONE:
                hook(page, 'ww-close').click()

        # ── Monday: the week as one ──
        page = farm(MONDAY)
        kept = lambda: page.evaluate(KEPT, MONDAY[0])
        card = zone(page, 'south')
        check('a zone says how its soil stands, in its own figures, day by day to Sunday', 'Too dry' in words(page, card) and '43%' in words(page, card) and words(page, f'{card} .np-w-totals').count('28') == 1, words(page, card))
        if PHONE:
            page.keyboard.press('Escape')
            zone(page, 'north')
            check('a zone’s sheet closed with the phone’s Back opens again at the next press', page.locator('.np-w-sheet').count() == 1 and page.locator('.np-w-sheet').is_visible() and 'Front Field North' in words(page, card), words(page, card))
        close(page)
        check('before the week is approved there is no figure in the plan', kept()['zones'] is None)
        hook(page, 'ww-approve-week').click()
        check('one press approves every zone, each with its own minutes a day', kept()['zones'] == {'south': 37, 'north': 21, 'east': 10}, kept())
        check('approving writes no watering', kept()['runs'] == 21)
        hook(page, 'ww-week-undo').click()
        check('Undo takes the approval back and the week waits again', kept()['zones'] is None and hook(page, 'ww-approve-week').count() == 1, kept())
        check('nothing runs over the side of the page on Monday', fits(page))
        page.close()

        # ── Friday: Thursday's rain did not come ──
        page = farm(FRIDAY)
        kept = lambda: page.evaluate(KEPT, FRIDAY[0])
        card = zone(page, 'south')
        ends = page.evaluate("""() => { const E = LRFApp.state.engine, day = '2027-07-02', ask = LRFFarmWeek.needsYou(E, day, LRFFarmWeek.weekOpts()).items.flatMap(i => i.zones).find(z => z.zoneId === 'south');
          return { left: Math.round(ask.left.level) + '%', after: Math.round(ask.ends.level) + '%', minutes: ask.minutes }; }""")
        check('the zone’s chart ends Sunday where the figures say, left alone and with the extra run', ends['left'] in words(page, f'{card} .np-land') and ends['after'] in words(page, f'{card} .np-land') and str(ends['minutes']) in words(page, f'{card} .np-w-do'), [ends, words(page, card)])
        hook(page, 'ww-zone-out').click()
        close(page)
        hook(page, 'ww-approve').click()
        check('a zone left out is not approved with the rest', kept()['one'].get('south') is None and set(kept()['one'].values()) == {'approved'}, kept())
        zone(page, 'south')
        check('the zone left out still asks, by itself', hook(page, 'ww-zone-approve').count() == 1)
        hook(page, 'ww-zone-approve').click()
        check('its own key approves it alone', kept()['one'].get('south') == 'approved', kept())
        hook(page, 'ww-zone-undo').click()
        check('its Undo takes back that zone and no other', kept()['one'].get('south') is None and len(kept()['one']) >= 1, kept())
        close(page)
        if PHONE:
            page.locator('.np-w-needs button.np-w-say').first.click()
        hook(page, 'ww-leave').click()
        check('a zone left alone does not ask again', kept()['one'].get('south') == 'declined' and page.evaluate("LRFFarmWeek.needsYou(LRFApp.state.engine, '2027-07-02', LRFFarmWeek.weekOpts()).items.flatMap(i => i.zones).every(z => z.zoneId !== 'south')"), kept())
        hook(page, 'ww-done').click()
        check('a job left from last week is ticked where it stands', kept()['left'] == 0 and hook(page, 'ww-done').count() == 0, kept())
        check('nothing runs over the side of the page on Friday', fits(page))
        page.close()

        # ── the same Friday from Today ──
        page = farm(FRIDAY)
        kept = lambda: page.evaluate(KEPT, FRIDAY[0])
        page.evaluate("LRFApp.setView('sow')")
        if PHONE:
            page.locator('[data-hook="farm-line"][data-card="zones"]').click()
            check('on a phone Today’s line of the dry zones opens Water', hook(page, 'wf-needs').is_visible())
        else:
            asks = page.evaluate("LRFFarmWeek.needsYou(LRFApp.state.engine, '2027-07-02', LRFFarmWeek.weekOpts()).items[0].zones.filter(z => !z.blockedBy).map(z => z.zoneId).sort()")
            page.locator('.np-today nav button', has_text='Rest of the farm').click()
            hook(page, 'today-water-approve').click()
            check('Approve on Today keeps the extra run of every zone that asks, as Water does', asks and kept()['one'] == {z: 'approved' for z in asks}, [asks, kept()])
            page.evaluate("LRFApp.undo()")
            hook(page, 'today-water-leave').click()
            check('and Leave lets every one of them be', kept()['one'] == {z: 'declined' for z in asks} and hook(page, 'today-water-approve').count() == 0, kept())
        page.close()

        # ── the same week on Clocks: one ask, wherever it is answered ──
        orders, clock = [], {'takes': True, 'running': 0}   # takes: whether a run sent is seen running; running: its seconds

        def clocks(route):
            head = {'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'content-type': 'application/json'}
            now, path = int(page.evaluate('Date.now()') / 1000), route.request.url
            body = {'ok': True}
            if '/hw/status' in path:
                body = {'configured': True, 'now': now, 'open': [], 'controllers': [{'id': 9, 'name': 'Fields', 'at': now, 'zones': [
                    {'id': 90 + n, 'relay': n, 'name': name, 'running': n == 1 and clock['running'] > 0, 'left': clock['running'] if n == 1 else 0, 'planned': clock['running'] if n == 1 else 0, 'next': now + 72000, 'run': 1800} for n, name in ((1, 'South'), (2, 'North'), (3, 'East'))]}]}
            elif '/hw/runs' in path:
                body = {'runs': []}
            elif '/hw/command' in path and route.request.method == 'POST':
                orders.append(json.loads(route.request.post_data))
                clock['running'] = orders[-1]['seconds'] if orders[-1]['action'] == 'run' and clock['takes'] else 0
            route.fulfill(status=200, headers=head, body=json.dumps(body))
        page = farm(SATURDAY)
        kept = lambda: page.evaluate(KEPT, SATURDAY[0])
        page.route('https://sync.test/**', clocks)
        page.evaluate("LRFApp.linkService = () => ({ base: 'https://sync.test', key: 't', v: 3 })")
        minutes = page.evaluate("LRFFarmWeek.needsYou(LRFApp.state.engine, '2027-07-03', LRFFarmWeek.weekOpts()).items.flatMap(i => i.zones).find(z => z.zoneId === 'south').minutes")
        page.locator('#waterView').get_by_role('button', name='Clocks', exact=True).click()
        south = page.locator('[data-hook="ck-row"][data-station="1"]')
        south.wait_for()
        check('Clocks offers the dry zone the minutes this page asks for, as its one solid key', f'Water {minutes:g} min' in south.inner_text() and page.locator('#waterClocks [data-look="go"]').count() == 1, south.inner_text())
        south.locator('[data-hook="ck-water"]').click()
        hook(page, 'ck-start').click()
        page.wait_for_function("() => LRFAdviceLog.oneOffsOf(LRFApp.state.plan.lrfNext.waterFeed, '2027-07-03').some(a => a.zoneId === 'south')")
        check('those minutes started there are the yes to this page’s ask, for that zone alone', kept()['one'] == {'south': 'approved'} and orders == [{'action': 'run', 'controller': 9, 'zone': 91, 'seconds': round(minutes * 60)}], [kept(), orders])
        check('a zone watered ahead of its day is not watered again on it', page.evaluate("LRFAdviceLog.oneOffsOf(LRFApp.state.plan.lrfNext.waterFeed, '2027-07-03').map(a => a.on)") == ['2027-07-03']
              and page.evaluate("LRFFarmWeek.needsYou(LRFApp.state.engine, '2027-07-03', LRFFarmWeek.weekOpts()).items.flatMap(i => i.zones).every(z => z.zoneId !== 'south' || z.answer)"))
        to_list = lambda: PHONE and page.locator('#waterClocks').get_by_role('button', name='Back').click()   # on a phone a zone pressed has a page of its own
        to_list()
        asked = lambda: kept()['one'] == {} and f'Water {minutes:g} min' in south.inner_text()

        def tick(ms):
            page.clock.run_for(ms)
            page.wait_for_timeout(300)

        def begin():
            south.locator('[data-hook="ck-water"]').click()
            hook(page, 'ck-start').click()
            page.wait_for_timeout(300)
            to_list()
        tick(5000)
        south.locator('[data-hook="ck-stop"]').click()
        page.wait_for_timeout(300)
        check('a run stopped before its end is no yes any more: its zone is asked for again', kept()['one'] == {}, [kept(), orders])
        tick(5000)
        check('and Clocks offers it those minutes again', asked(), south.inner_text())
        clock['takes'] = False
        begin()
        given = kept()['one']
        south.locator('[data-hook="ck-sent-cancel"]').click()
        page.wait_for_timeout(300)
        tick(5000)
        check('so is one cancelled before its clock read it back', given == {'south': 'approved'} and asked(), [given, kept(), south.inner_text()])
        begin()
        given = kept()['one']
        tick(140000)
        check('and one its clock never began', given == {'south': 'approved'} and asked(), [given, kept(), south.inner_text()])
        clock['takes'] = True
        begin()
        tick(5000)
        clock['running'] = 0
        tick(70000)
        check('a run that came to its end keeps its yes', kept()['one'] == {'south': 'approved'} and south.locator('[data-hook="ck-water"]').count() == 1, [kept(), south.inner_text()])
        page.close()

        # ── no forecast, and a window that only looks ──
        page = farm([MONDAY[0], None, None])
        check('with no forecast nothing asks, the page says why, and every zone keeps last week’s minutes', hook(page, 'ww-approve-week').count() == 0 and hook(page, 'ww-no-forecast').count() == 1
              and '28 min' in words(page, zone(page, 'south')), words(page, '#waterView'))
        page.close()
        page = farm(MONDAY, look=True)
        check('in a window that only looks, the week cannot be approved', hook(page, 'ww-approve-week').is_disabled())
        page.close()
        check('nothing is sent anywhere', not sent, sent)
        check('no script error on the way', not errors, errors)
        browser.close()
except Exception as exc:
    failed.append('the check ran to its end')
    print(repr(exc)[:900], file=sys.stderr)
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed}, ensure_ascii=False))
sys.exit(1 if failed else 0)
