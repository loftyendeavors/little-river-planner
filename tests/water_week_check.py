"""Water, This week (#858), pressed as a grower does, on the made-up farm in the week of June 28, 2027: on Monday every zone's week is approved
in one press and taken back; on Friday, when rain that was counted did not come, a zone is left out, the rest approved, and one left alone
stays quiet; a job from last week is ticked; the extra runs are answered from Today and from Fields; with no forecast nothing asks and every zone keeps its minutes; in a window that only looks,
no key works; an extra run started on Clocks is no longer asked for here. Nothing but that run is sent, and it goes to a stand-in.
usage: python3 water_week_check.py <app-dir>      WIDTH=390 for the phone
"""
import functools
import http.server
import json
import os
import re
import sys
import threading
import time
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
HOT = [FRIDAY[0], [1, 1, 1, 1.2, 1.8, 1.8, 1.8], MONDAY[2]]   # Thursday's rain came; the days after it are hotter than the week was sized for
# A marked meter in Front Field South, and Thursday's 1 pm run beside its readings: hours from the run, and what the sensor read
METER = """readings => {
  const Q = LRFEquipment, plan = LRFApp.state.plan, at = '2027-07-01T17:00:00.000Z', placed = '2027-06-01T12:00:00.000Z', source = { gateway: 'Barn', channel: 'soil_moisture_ec_ch4' };
  let book = Q.placeProbe(plan.lrfNext.waterFeed, { ...source, gatewayId: null, gardenId: 'g-south-field', bedId: 'south-field-1', zoneId: 'south', fromTopFt: 10, startAt: placed }, { plan, book: plan.lrfNext.waterFeed, uid: () => 'meter', now: placed }).book;
  for (const [kind, reading, day] of [['full', 70, '02'], ['refill', 20, '10']]) book = Q.markMeter(book, 'meter', kind, { reading, at: `2027-06-${day}T12:00:00.000Z` }, { plan, book, now: Date.now() }).book;
  const run = LRFWaterFeed.run(book.zones.south, { id: 'last', at, entered: at, elapsed: 37, planned: '', meter: '', status: 'Completed', source: 'Grower observation' });
  LRFApp.saveWaterFeed({ ...book, reports: { ...book.reports, [run.id]: run }, soil: Object.fromEntries(readings.map(([hours, value], i) => ['r' + i, { id: 'r' + i, gardenId: 'g-south-field', ...source, kind: 'soilmoisture', value, unit: '%', at: new Date(Date.parse(at) + hours * 3600000).toISOString() }])) }, 'A meter for a check');
}"""
# Every day that has ended has its rain read, as the weather service's estimate
RAIN_READ = """() => {
  const read = LRFFarmWeek.weekOpts, now = new Date().toISOString().slice(0, 10);
  LRFFarmWeek.weekOpts = (...args) => (o => ({ ...o, forecast: { ...o.forecast, days: o.forecast.days.map(d => (d.date < now ? { ...d, rainFrom: 'estimate' } : d)) } }))(read(...args));
  LRFWaterView.render();
}"""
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
            page.wait_for_selector('#waterView [data-hook=wf-needs]')
            return page

        whole = lambda minutes: int(minutes + 0.5)   # half a minute goes up, as in the planner; Python's round takes it to the even one
        hook = lambda page, name: page.locator(f'[data-hook="{name}"]')
        words = lambda page, sel: ' '.join(page.locator(sel).first.inner_text().split())
        fits = lambda page: page.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#waterView, .np-w-sheet')].every(e => e.scrollWidth <= e.clientWidth)")

        def zone(page, zone_id):
            """One zone in full: its garden's card pressed, then the zone among that garden's. Beside the cards, or up from the foot on a phone."""
            page.locator('[data-hook="ww-row"][data-garden="g-south-field"]').click()
            name = page.evaluate("id => { const { shortName } = LRFWaterWeekView, z = LRFApp.state.plan.lrfNext.waterFeed.zones[id]; return shortName({ id, name: z.name, gardenId: z.gardenId }); }", zone_id)
            page.locator('.np-ww-panel .np-seg').get_by_role('button', name=name, exact=True).click()
            return f'.np-ww-panel[data-zone="{zone_id}"]'

        def close(page):
            if PHONE:
                hook(page, 'ww-close').click()

        # ── Monday: the week as one ──
        page = farm(MONDAY)
        kept = lambda: page.evaluate(KEPT, MONDAY[0])
        bar = lambda: page.evaluate("LRFPanels.settled().then(() => [LRFPanels.looseEnds(false).find(r => r.key === 'water')?.n || 0, document.querySelectorAll('#waterView :is([data-hook=ww-approve-week], [data-hook=ww-approve], [data-hook=ww-approve-other], [data-hook=ww-see-leak], [data-hook=wf-water-todo])').length, +document.querySelector('#settleBadge b').textContent])")
        waits = bar()
        card = zone(page, 'south')
        check('a zone says how its soil stands, in its own figures, day by day to Sunday', 'Too dry' in words(page, card) and '43%' in words(page, card) and words(page, f'{card} .np-ww-totals').count('28') == 1, words(page, card))
        if PHONE:
            page.keyboard.press('Escape')
            card = zone(page, 'north')
            check('a zone’s sheet closed with the phone’s Back opens again at the next press', page.locator('.np-w-sheet').count() == 1 and page.locator('.np-w-sheet').is_visible() and 'Front Field North' in words(page, card), words(page, card))
        close(page)
        check('before the week is approved there is no figure in the plan', kept()['zones'] is None)
        hook(page, 'ww-approve-week').click()
        check('one press approves every zone, each with its own minutes a day', kept()['zones'] == {'south': 37, 'north': 21, 'east': 10}, kept())
        check('approving writes no watering', kept()['runs'] == 21)
        after = bar()
        check('Loose ends in the bar counts as many as Water asks, and one fewer once the week is approved', waits[0] == waits[1] > 0 and after[0] == after[1] == waits[0] - 1 and after[2] == waits[2] - 1, [waits, after])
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
        check('the zone’s chart ends Sunday where the figures say, left alone and with the extra run', ends['left'] in words(page, f'{card} .np-ww-big') and ends['after'] in words(page, f'{card} .np-ww-big') and f"+{ends['minutes']:g} min" in words(page, f'{card} .np-ww-big'), [ends, words(page, card)])
        hook(page, 'ww-zone-out').click()
        close(page)
        hook(page, 'ww-approve').click()
        check('a zone left out is not approved with the rest', kept()['one'].get('south') is None and set(kept()['one'].values()) == {'approved'}, kept())
        check('the zone left out still asks, by itself', 'South' in words(page, '[data-hook=wf-needs] h2') and hook(page, 'ww-approve').count() == 1, words(page, '[data-hook=wf-needs]'))
        hook(page, 'ww-approve').click()
        check('its own key approves it alone', kept()['one'].get('south') == 'approved', kept())
        zone(page, 'south')
        hook(page, 'ww-zone-undo').click()
        check('its Undo takes back that zone and no other', kept()['one'].get('south') is None and len(kept()['one']) >= 1, kept())
        close(page)
        hook(page, 'ww-leave').click()
        check('a zone left alone does not ask again', kept()['one'].get('south') == 'declined' and page.evaluate("LRFFarmWeek.needsYou(LRFApp.state.engine, '2027-07-02', LRFFarmWeek.weekOpts()).items.flatMap(i => i.zones).every(z => z.zoneId !== 'south')"), kept())
        hook(page, 'ww-done').click()
        check('a job left from last week is ticked where it stands', kept()['left'] == 0 and hook(page, 'ww-done').count() == 0, kept())
        check('nothing runs over the side of the page on Friday', fits(page))
        page.close()

        page = farm(FRIDAY)
        zone(page, 'south')
        hook(page, 'ww-zone-out').click()
        close(page)
        page.evaluate("""() => { const day = '2027-07-02', item = LRFFarmWeek.needsYou(LRFApp.state.engine, day, LRFFarmWeek.weekOpts()).items.find(i => i.zones.some(z => z.zoneId === 'south'));
          LRFApp.saveWaterFeed(item.zones.filter(z => z.zoneId !== 'south').reduce((b, z) => LRFAdviceLog.answerOneOff(b, z.gardenId, day, { zoneId: z.zoneId, reason: item.reason, on: item.on, fate: 'approved', minutes: z.minutes, at: new Date().toISOString() }), LRFApp.state.plan.lrfNext.waterFeed), 'From another device'); }""")
        check('a zone left out can still be answered once the others were answered somewhere else', 'South' in words(page, '[data-hook=wf-needs] h2') and hook(page, 'ww-approve').is_enabled() and hook(page, 'ww-leave').is_enabled(), words(page, '[data-hook=wf-needs]'))
        page.close()

        page = farm(SATURDAY)
        page.evaluate("""() => LRFApp.saveWaterFeed(LRFAdviceLog.answerOneOff(LRFApp.state.plan.lrfNext.waterFeed, 'g-south-field', '2027-07-02',
          { zoneId: 'south', reason: 'dry-zone:south', on: '2027-07-03', fate: 'approved', minutes: 3, at: '2027-07-02T15:00:00.000Z' }), 'A yes for a check')""")
        south = lambda: page.evaluate("LRFFarmWeek.needsYou(LRFApp.state.engine, '2027-07-03', LRFFarmWeek.weekOpts()).items.flatMap(i => i.zones.filter(z => z.zoneId === 'south').map(z => [i.on, !!z.answer]))")
        both = south()
        hook(page, 'ww-undo-other').click()
        check('a run approved for today can be taken back while the same zone asks for tomorrow, and only today’s goes', sorted(both) == [['2027-07-03', True], ['2027-07-04', False]] and not any(given for _, given in south()), [both, south()])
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
            page.locator('#pageDrawer [data-page="farm"]').click()
            hook(page, 'today-water-approve').click()
            check('Approve on Today keeps the extra run of every zone that asks, as Water does', asks and kept()['one'] == {z: 'approved' for z in asks}, [asks, kept()])
            page.evaluate("LRFApp.undo()")
            hook(page, 'today-water-leave').click()
            check('and Leave lets every one of them be', kept()['one'] == {z: 'declined' for z in asks} and hook(page, 'today-water-approve').count() == 0, kept())
        page.close()

        # ── the same Friday from Fields ──
        page = farm(FRIDAY)
        page.evaluate("document.body.classList.contains('phone') ? LRFSowView.openPage('fields') : LRFApp.setView('fields')")
        outside = page.evaluate("LRFFarmWeek.needsYou(LRFApp.state.engine, '2027-07-02', LRFFarmWeek.weekOpts()).items[0].zones.filter(z => !z.blockedBy && !LRFCore.houseIds(LRFApp.state.engine).includes(LRFApp.state.plan.lrfNext.waterFeed.zones[z.zoneId].gardenId)).map(z => z.zoneId).sort()")
        hook(page, 'fields-approve').click()
        kept = page.evaluate(KEPT, FRIDAY[0])
        check('Approve on Fields keeps the extra run of the zones outside, and of no house', outside and kept['one'] == {z: 'approved' for z in outside}, [outside, kept])
        if not PHONE:
            under = "[...document.querySelectorAll('.np-word')].find(w => w.querySelector('[data-word-btn][data-here]')).dataset.word"
            seen = []
            for view in ('water', 'equipment', 'water'):
                page.click(f'#pageDrawer [data-page="{view}"]')
                seen.append([page.evaluate('LRFApp.state.view'), page.evaluate(under)])
            check('Water and Equipment pressed under Field stay under Field', seen == [['water', 'field'], ['equipment', 'field'], ['water', 'field']], seen)
        page.close()

        # ── the same week on Clocks: one ask, wherever it is answered ──
        # The stand-in keeps a run from the planner as the service does: open until it is stopped, ends, or is not seen for two minutes, then in the list of runs.
        orders, runs, clock = [], [], {'takes': True, 'open': None, 'reads': 0}

        def close(now, seen=True):
            start, seconds = clock.pop('open'), clock['seconds']
            clock['open'] = None
            runs.append({'id': f'9:91:{start}', 'c': 9, 'cn': 'Fields', 'relay': 1, 'zn': 'South', 'start': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(start)),
                         'seconds': max(1, min(seconds, now - start)), 'planned': seconds, 'by': 'planner', 'confirmed': seen})

        def clocks(route):
            head = {'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'content-type': 'application/json'}
            now, path = int(page.evaluate('Date.now()') / 1000), route.request.url
            body = {'ok': True}
            if clock['open'] and (now - clock['open'] >= clock['seconds'] if clock['takes'] else now - clock['open'] >= 120):
                close(now, clock['takes'])
            on = clock['open'] is not None and clock['takes']
            if '/hw/status' in path:
                body = {'configured': True, 'now': now, 'open': [{'c': 9, 'zone': 91, 'start': clock['open'], 'by': 'planner'}] if clock['open'] else [], 'controllers': [{'id': 9, 'name': 'Fields', 'at': now, 'zones': [
                    {'id': 90 + n, 'relay': n, 'name': name, 'running': n == 1 and on, 'left': clock['open'] + clock['seconds'] - now if n == 1 and on else 0, 'next': now + 72000, 'run': 1800} for n, name in ((1, 'South'), (2, 'North'), (3, 'East'))]}]}
            elif '/hw/runs' in path:
                body, clock['reads'] = {'runs': runs}, clock['reads'] + 1
            elif '/hw/command' in path and route.request.method == 'POST':
                orders.append(json.loads(route.request.post_data))
                if clock['open']:
                    close(now, clock['takes'])
                if orders[-1]['action'] == 'run':
                    clock.update(open=now, seconds=orders[-1]['seconds'])
            route.fulfill(status=200, headers=head, body=json.dumps(body))

        def saturday():
            """The page on that Saturday, with nothing sent to the stand-in yet."""
            orders.clear(), runs.clear(), clock.update(takes=True, open=None)
            return farm(SATURDAY)

        def to_clocks():
            page.route('https://sync.test/**', clocks)
            page.evaluate("LRFApp.linkService = () => ({ base: 'https://sync.test', key: 't', v: 3 })")
            page.locator('#waterView').get_by_role('button', name='Clocks', exact=True).click()
            page.locator('[data-hook="ck-row"][data-station="1"]').wait_for()

        def tick(ms):
            page.clock.run_for(ms)
            page.wait_for_timeout(50)

        def read():
            """Time goes on until the clocks have been read again and the page has worked with it: it asks a second time only then."""
            start = clock['reads']
            for _ in range(200):
                if clock['reads'] >= start + 2:
                    break
                tick(2000)

        def reached(action):
            """The press has reached the clocks: time that goes on before it does would count to the run."""
            for _ in range(200):
                if orders and orders[-1]['action'] == action:
                    break
                page.wait_for_timeout(50)
            page.wait_for_timeout(50)

        def stop():
            read()
            south().locator('[data-hook="ck-stop"]').click()
            reached('stop')
            read()

        def begin():
            south().locator('[data-hook="ck-water"]').click()
            hook(page, 'ck-start').click()
            reached('run')
            if PHONE:   # a zone pressed has a page of its own there
                page.locator('#waterClocks').get_by_role('button', name='Back').click()
        south = lambda: page.locator('[data-hook="ck-row"][data-station="1"]')
        yes = lambda: page.evaluate("LRFAdviceLog.oneOffsOf(LRFApp.state.plan.lrfNext.waterFeed, '2027-07-03').map(a => [a.zoneId, a.on, a.minutes])")
        ask = lambda: page.evaluate("LRFFarmWeek.needsYou(LRFApp.state.engine, '2027-07-03', LRFFarmWeek.weekOpts()).items.flatMap(i => i.zones).filter(z => z.zoneId === 'south' && !z.answer).map(z => z.minutes)")

        page = saturday()
        minutes = ask()[0]
        to_clocks()
        check('Clocks offers the dry zone the minutes this page asks for, as its one solid key', f'Water {minutes:g} min' in south().inner_text() and page.locator('#waterClocks [data-look="go"]').count() == 1, south().inner_text())
        begin()
        check('those minutes started there are the yes to this page’s ask, for that zone, on the day it is watered', yes() == [['south', '2027-07-03', minutes]] and not ask() and orders == [{'action': 'run', 'controller': 9, 'zone': 91, 'seconds': round(minutes * 60)}], [yes(), ask(), orders])
        tick(17 * 60000)
        stop()
        gave = whole(runs[0]['seconds'] / 60)
        check('a run stopped before its end stands for the minutes it gave, and the zone is asked for the rest', gave < minutes and yes() == [['south', '2027-07-03', gave]] and len(ask()) == 1 and 'Water' in south().inner_text(), [yes(), ask(), south().inner_text()])
        page.close()

        page = saturday()
        to_clocks()
        clock['takes'] = False
        begin()
        south().locator('[data-hook="ck-sent-cancel"]').click()
        page.wait_for_timeout(300)
        read()
        check('a run cancelled before its clock began is no yes', yes() == [] and ask() == [minutes], [yes(), ask()])
        begin()
        given = yes()
        page.locator('#waterClocks').get_by_role('button', name='This week', exact=True).click()
        page.clock.fast_forward(24 * 3600000)   # the planner is closed while the clock says nothing, and opened the next day
        read()
        check('nor is one its clock never began, found when the planner is next opened', given == [['south', '2027-07-03', minutes]] and yes() == [], [given, yes()])
        page.close()

        page = saturday()
        to_clocks()
        begin()
        stop()
        again = ask()
        begin()
        read()
        going = yes()
        tick(round(minutes) * 60000)
        read()
        both = whole(sum(r['seconds'] for r in runs) / 60)
        check('stopped and started again, it stands for the new minutes while they run and for both runs once they are over', going == [['south', '2027-07-03', again[0]]] and yes() == [['south', '2027-07-03', both]] and both > again[0], [again, going, yes(), runs])
        page.close()

        page = saturday()
        to_clocks()
        begin()
        tick(round(minutes) * 60000)
        read()
        start = int(page.evaluate('Date.now()') / 1000) - 300
        runs.append({**runs[0], 'id': f'9:91:{start}', 'start': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(start)), 'seconds': 240, 'planned': runs[0]['planned'], 'by': 'schedule'})
        read()
        check('a run that came to its end keeps its yes, and a stop of the clock’s own run after it changes nothing', yes() == [['south', '2027-07-03', minutes]] and not ask(), [yes(), ask(), runs])
        page.close()

        page = saturday()
        page.evaluate("""() => LRFApp.saveWaterFeed(LRFAdviceLog.answerOneOff(LRFApp.state.plan.lrfNext.waterFeed, 'g-south-field', '2027-07-02',
          { zoneId: 'south', reason: 'dry-zone:south', on: '2027-07-03', fate: 'approved', minutes: 3, at: '2027-07-02T15:00:00.000Z' }), 'A yes for a check')""")
        asks = ask()
        to_clocks()
        begin()
        read()
        check('a yes given the day before for today stays as it is when the zone is watered on Clocks, and what is asked for tomorrow stays asked', len(asks) == 1 and len(orders) == 1 and yes() == [['south', '2027-07-03', 3]] and ask() == asks, [asks, ask(), yes(), orders])
        page.close()

        page = farm(SATURDAY)
        given = page.evaluate("""() => {
          const E = LRFEngine, A = LRFAdviceLog, day = '2027-07-03', at = m => new Date(Date.now() + m * 60000).toISOString();
          const status = now => ({ configured: true, now: Date.now() / 1000 + now * 60, open: [], controllers: [{ id: 9, name: 'Fields', zones: [{ id: 91, relay: 1 }] }] });
          const run = (from, minutes, by, confirmed) => ({ c: 9, cn: 'Fields', relay: 1, start: at(from), seconds: minutes * 60, planned: by === 'planner' ? 3600 : 0, by, confirmed });
          const read = (now, ...runs) => {
            LRFWaterWeekView.settle(status(now), runs);
            return A.oneOffsOf(LRFApp.state.plan.lrfNext.waterFeed, day).filter(a => a.zoneId === 'south').map(a => a.minutes)[0] || 0;
          };
          const begin = () => LRFApp.saveWaterFeed(A.answerOneOff(LRFApp.state.plan.lrfNext.waterFeed, 'g-south-field', day, { zoneId: 'south', reason: 'dry-zone:south', on: day, fate: 'approved', minutes: 60, at: at(0) }), 'A yes for a check');
          const unseen = run(0, 2, 'planner', false), out = [];
          for (const late of [run(3, 60, 'controller', true), run(3, 10, 'controller', true), run(360, 5, 'controller', true)]) {
            begin();
            out.push([read(2.1, unseen), read(400, unseen, late)]);
          }
          begin();
          out.push([read(2.1, unseen), read(11, unseen)]);
          begin();
          const open = document.body.appendChild(document.createElement('dialog'));
          open.showModal();
          const held = read(11, unseen);
          open.remove();
          return [...out, [held, read(11, unseen)]];
        }""")
        check('a run not seen yet keeps its yes while it may still begin; begun late it counts for what it gave, and one started at the clock hours later is no part of it', given[:4] == [[60, 60], [60, 10], [60, 0], [60, 0]], given)
        check('nothing is saved under an open window, such as the farm walk, which a save would close', given[4] == [60, 0], given)
        page.close()

        # ── no forecast, and a window that only looks ──
        page = farm([MONDAY[0], None, None])
        check('with no forecast nothing asks, the page says why, and every zone keeps last week’s minutes', hook(page, 'ww-approve-week').count() == 0 and hook(page, 'ww-no-forecast').count() == 1
              and '28 min' in words(page, zone(page, 'south')), words(page, '#waterView'))
        page.close()
        page = farm([FRIDAY[0], None, None])
        zone(page, 'south')
        card = page.evaluate("(({ chart, dry, blind }) => ({ chart: !!chart, dry, blind: !!blind }))(LRFWaterView.forToday())")
        check('an approved week with no forecast shows its minutes and says no zone’s soil, on Water or on Today', hook(page, 'ww-no-forecast').count() == 1 and '37 min' in words(page, '.np-ww-panel[data-zone]')
              and page.locator('.np-ww-big, .np-ww-line').count() == 0 and hook(page, 'ww-approve').count() == 0 and card == {'chart': False, 'dry': None, 'blind': True}, [card, words(page, '#waterView')])
        page.close()
        page = farm(HOT)
        hook(page, 'ww-approve').click()
        page.evaluate("window.read = LRFFarmWeek.weekOpts; LRFFarmWeek.weekOpts = () => ({ clocks: { controllers: [{ name: 'Fields' }] } }); LRFWaterView.render()")
        needs, card = words(page, '[data-hook=wf-needs]'), zone(page, 'south')
        check('an extra run approved before the forecast was lost still stands', page.locator('.np-ww-big, .np-ww-line').count() == 0 and '60 min' in words(page, card) and hook(page, 'ww-zone-undo').count() == 1, words(page, card))
        hook(page, 'ww-why').click()
        why = words(page, f'{card} .np-ww-why')
        check('and neither it nor the reasons under it say how the soil stands or what today’s forecast is', 'too dry' not in needs.lower() and not re.search(r'%|today’s forecast|of rain|too dry', why), [needs, why])
        page.evaluate("LRFApp.setView('sow')")
        if not PHONE:
            page.get_by_role('button', name=re.compile('Rest of the farm')).first.click()
        today = page.locator('[data-hook="farm-line"][data-card="zones"]' if PHONE else '[data-hook="today-zones"]')
        blind = today.text_content()
        page.evaluate('LRFFarmWeek.weekOpts = window.read; LRFToday.refresh()')
        check('Today says the soil as soon as the forecast is read, wherever its water stands', blind and today.text_content() != blind and 'by Sunday' in today.text_content(), [blind, today.text_content()])
        page.close()
        # ── What the last watering did at its meter ──
        page = farm(FRIDAY)
        zone(page, 'south')
        check('a zone with no marked meter has no card of its last watering', hook(page, 'ww-last').count() == 0)
        if PHONE:
            page.keyboard.press('Escape')
        before = [[-3, 35], [-2, 34], [-1, 32], [-0.1, 31]]
        page.evaluate(METER, before + [[1, 40], [3, 38], [6, 34]])
        zone(page, 'south')
        last = words(page, '[data-hook=ww-last]')
        check('a rise on a day whose rain nobody has read is not claimed for the run', 'Rain not known' in last and 'From 61% to 70%' in last and 'Up ' not in last and 'forecast' not in last.lower() and fits(page), last)
        if PHONE:
            page.keyboard.press('Escape')
        page.evaluate(RAIN_READ)
        zone(page, 'south')
        last, whole_week = words(page, '[data-hook=ww-last]'), page.evaluate(KEPT, FRIDAY[0])
        check('the last watering says how far the meter rose, beside what the approved week counted on', all(x in last for x in ('Up 9 points', 'From 61% to 70%', '37 min', 'under forecast')) and page.locator('[data-hook=ww-last] .np-land').count() == 1 and fits(page), last)
        hook(page, 'ww-last-why').click()
        check('its Why opens under it and changes nothing in the plan', page.locator('[data-hook=ww-last] .np-ww-why li').count() == 2 and page.evaluate(KEPT, FRIDAY[0]) == whole_week, words(page, '[data-hook=ww-last]'))
        if PHONE:
            page.keyboard.press('Escape')
        page.evaluate(METER.replace("let book = Q.placeProbe(plan.lrfNext.waterFeed", "let book = Q.placeProbe({ ...plan.lrfNext.waterFeed, probePlacements: {} }"), before)
        zone(page, 'south')
        last = words(page, '[data-hook=ww-last]')
        check('a meter not heard since the run claims no rise and asks for the soil to be felt', 'No reading since' in last and 'Feel the soil in Bed 1' in last and 'Up ' not in last and 'From ' not in last, last)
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
