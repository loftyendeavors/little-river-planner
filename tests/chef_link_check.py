"""The chef's page of a chef link, walked on a phone (chef link, stage 1, fixture data).
usage: python3 tests/chef_link_check.py <url-of-the-sample-page, e.g. http://127.0.0.1:8787/sample/> [shots-dir]
Checks the flows a chef relies on: the guided first visit (21 cards, pause and resume, hidden crops come back),
the season list against the snapshot, Month/Week/Day, a request reviewed and approved exactly once, a dated
"Not interested", and a withdrawn link. Nothing is sent anywhere: stage 1 has no transport.
"""
import asyncio, json, sys, urllib.request
from playwright.async_api import async_playwright

BASE = sys.argv[1].rstrip('/') + '/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
results, failed = [], []
def check(name, ok, detail=''):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok else ' ' + str(detail)))
    if not ok: failed.append(name)

snap = json.load(urllib.request.urlopen(BASE + 'snapshot.json'))
MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
def md(i):
    y, m, d = snap['mondays'][i].split('-'); return MON[int(m)-1] + ' ' + str(int(d))
def span(a, b):
    if a == b: return md(a)
    return md(a) + ' – ' + (str(int(snap['mondays'][b][8:])) if snap['mondays'][a][5:7] == snap['mondays'][b][5:7] else md(b))
def windows(w):
    out, i = [], 0
    while i < len(w):
        if w[i] and (i == 0 or not w[i-1]):
            j = i
            while j + 1 < len(w) and w[j+1]: j += 1
            out.append(span(i, j)); i = j
        i += 1
    return out

async def shot(pg, name):
    if SHOTS: await pg.screenshot(path=f'{SHOTS}/{name}.png')

async def answer(pg, label):
    await pg.get_by_role('button', name=label, exact=True).first.click(); await pg.wait_for_timeout(60)

async def run(width):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': width, 'height': 844})
        pg = await ctx.new_page()
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'favicon' not in m.text else None)
        await pg.goto(BASE); await pg.wait_for_selector('.walkCard')
        trays = snap.get('trays') or {}
        mixes = len(trays.get('mixes') or []) or (1 if trays else 0)
        veg = sum(1 for c in snap['crops'] if c['kind'] != 'flower'); flowers = len(snap['crops']) - veg
        total = veg + flowers + mixes
        check(f'[{width}] the first visit opens on Vegetables 1 of {veg}', 'Vegetables 1 of ' + str(veg) in await pg.inner_text('.walkProgress'))
        first = snap['crops'][0]
        check(f'[{width}] the first card shows its harvest window and price', windows(first['weekly'])[0] in await pg.inner_text('.walkFacts') and f"${first['price']:.2f}" in await pg.inner_text('.walkFacts'))
        await shot(pg, f'{width}-01-first-card')
        overflow = await pg.evaluate('document.documentElement.scrollWidth > innerWidth + 1')
        check(f'[{width}] nothing runs off the side of the phone', not overflow)
        async def yes():
            await answer(pg, 'Interested'); await pg.locator('.walkDecisions .primary').click(); await pg.wait_for_timeout(60)
        async def say(label):
            if label == 'yes': await yes()
            else: await answer(pg, label)
        # pause after five, come back later
        for label in ['Not for us', 'yes', 'Decide later', 'yes', 'Not for us']: await say(label)
        await pg.reload(); await pg.wait_for_selector('.walkCard')
        check(f'[{width}] coming back resumes at the sixth card', 'Vegetables 6 of' in await pg.inner_text('.walkProgress'))
        await pg.get_by_role('button', name='Back').first.click(); await pg.wait_for_timeout(60)
        check(f'[{width}] Back returns to the fifth card with its answer shown', 'Vegetables 5 of' in await pg.inner_text('.walkProgress') and await pg.locator('.choicePair button[aria-pressed=true]').count() == 1)
        await answer(pg, 'Not for us')
        # Interested opens the same card: the usual week at the farm's estimate, typed or keyed, favourites, months
        c6 = snap['crops'][5]
        await answer(pg, 'Interested')
        label = await pg.inner_text('.usualLabel')
        check(f"[{width}] Interested opens the card on the farm's estimate ({c6['name']})", "farm’s estimate" in label and await pg.locator('.walkDecisions .primary', has_text='Next crop').count() == 1, label)
        field = pg.locator('.amountField input')
        est = float(await field.input_value())
        await field.fill(f'{est + 2:g}'); await field.press('Enter'); await pg.wait_for_timeout(80)
        check(f'[{width}] a typed usual week reads against the estimate', 'yours' in await pg.inner_text('.usualLabel'))
        next_box = await pg.evaluate("document.querySelector('.walkDecisions .primary').getBoundingClientRect().bottom <= innerHeight + 1")
        check(f'[{width}] Next crop stays on screen on the opened card', next_box)
        await pg.get_by_role('button', name='Next crop').click(); await pg.wait_for_timeout(60)
        seen = {}
        for k in range(6, total):
            head = await pg.inner_text('.walkProgress')
            if k == veg: seen['flowers'] = f'Flowers 1 of {flowers}' in head
            if k == veg + flowers: seen['micro'] = f'Microgreens 1 of {mixes}' in head
            await say(['yes', 'Decide later'][k % 2])
        check(f'[{width}] flowers and microgreens are sections of their own', seen.get('flowers') and seen.get('micro'), seen)
        await pg.wait_for_selector('.mast')
        check(f'[{width}] the walk ends on the calendar by itself, no summary to press through', await pg.locator('.walkCard').count() == 0)
        bar = await pg.inner_text('.readyFoot')
        check(f'[{width}] one bar offers the usual weeks for one approval', 'crops chosen' in bar and 'Review & send' in bar, bar)
        await shot(pg, f'{width}-02-calendar')
        await pg.reload(); await pg.wait_for_selector('.mast')
        check(f'[{width}] a finished first visit opens on the calendar next time', await pg.locator('.walkCard').count() == 0)
        await pg.get_by_role('button', name='Season', exact=True).click(); await pg.wait_for_selector('.yearSheet')
        hidden = [snap['crops'][0]['name'], snap['crops'][4]['name']]
        names = await pg.locator('.yearLine .cropName b').all_inner_texts()
        check(f'[{width}] Not interested hides those crops from the season', not any(n in names for n in hidden), names)
        check(f'[{width}] every other crop is listed', len(names) == len(snap['crops']) - 2, len(names))
        await shot(pg, f'{width}-03-season')
        # season dates match the snapshot exactly
        wrong = []
        for c in snap['crops']:
            if c['name'] in hidden: continue
            row = pg.locator('.yearLine', has=pg.locator('.cropName b', has_text=c['name']))
            text = (await row.first.inner_text()).replace('\n', ' ')
            for wnd in windows(c['weekly']):
                if wnd not in text: wrong.append((c['name'], wnd, text))
        check(f'[{width}] every harvest window on the season list matches the snapshot', not wrong, wrong[:3])
        await pg.get_by_role('button', name='Show 2 hidden').click(); await pg.wait_for_timeout(100)
        check(f'[{width}] hidden crops come back on request', len(await pg.locator('.yearLine').all()) == len(snap['crops']))
        await pg.get_by_role('button', name='My crops').click(); await pg.wait_for_timeout(100)
        # Month, Week, Day
        await pg.get_by_role('button', name='Month', exact=True).click(); await pg.wait_for_timeout(200)
        check(f'[{width}] Month compares the Mondays of one month', await pg.locator('.tableHead .columnDates button').count() >= 4)
        await shot(pg, f'{width}-04-month')
        await pg.get_by_role('button', name='Week', exact=True).click(); await pg.wait_for_timeout(200)
        check(f'[{width}] Week leads with what is picked that week', await pg.locator('.weeklyList h3').count() >= 1)
        await shot(pg, f'{width}-05-week')
        await pg.get_by_role('button', name='Day').first.click(); await pg.wait_for_selector('.dayPicker')
        enabled = await pg.locator('.days button:not([disabled])').count()
        check(f'[{width}] the day picker offers days of the season', enabled >= 28, enabled)
        await pg.locator('.days button:not([disabled])').nth(10).click(); await pg.wait_for_timeout(200)
        check(f'[{width}] a service day shows that week\'s estimate, not a daily one', 'Weekly estimates for' in await pg.inner_text('.dayMessage'))
        await shot(pg, f'{width}-06-day')
        # a request, reviewed and approved once
        await pg.get_by_role('button', name='Season', exact=True).click(); await pg.wait_for_selector('.yearSheet')
        basil = next(c for c in snap['crops'] if c['id'] == 'basil')
        await pg.locator('.yearCrop', has_text='Basil').first.click(); await pg.wait_for_selector('.detailPane')
        await pg.locator('.detailPane .weekKeys button:not([disabled])').first.click()
        await pg.get_by_role('button', name='Request more').click(); await pg.wait_for_selector('dialog[open] form')
        # round 8: more on a small crop starts half a pound up, and the keys move by half a pound, not by 0.1 lb
        first = float(await pg.input_value('dialog[open] input[aria-label="Weekly amount"]'))
        await pg.get_by_role('button', name='Increase').click()
        second = float(await pg.input_value('dialog[open] input[aria-label="Weekly amount"]'))
        check(f'[{width}] Request more on basil moves in half pounds ({first}, then {second})', first * 2 == round(first * 2) and abs(second - first - 0.5) < 1e-9, (first, second))
        unit_box = await pg.evaluate('''() => { const s = document.querySelector('dialog[open] .step span').getBoundingClientRect(), b = document.querySelector('dialog[open] .step button[aria-label=Increase]').getBoundingClientRect(), i = document.querySelector('dialog[open] .step input').getBoundingClientRect(); return s.left >= i.right - 1 && s.right <= b.left + 1 }''')
        check(f'[{width}] the unit beside the weekly total clears the box and the + key', unit_box)
        await pg.fill('dialog[open] input[aria-label="Weekly amount"]', '5')
        await shot(pg, f'{width}-07-request')
        await pg.get_by_role('button', name='Review request').click(); await pg.wait_for_timeout(200)
        check(f'[{width}] the request is shown for the chef to approve, marked not an order', 'Not an order' in await pg.inner_text('dialog[open]'))
        await shot(pg, f'{width}-08-approve')
        # a double tap: two clicks in the same moment, before the page can redraw
        await pg.evaluate("[...document.querySelectorAll('dialog[open] button.primary')].find(b=>b.textContent.includes('Approve')).dispatchEvent(new MouseEvent('click',{bubbles:true})) || 0")
        await pg.evaluate("(()=>{const b=[...document.querySelectorAll('dialog[open] button.primary')].find(b=>b.textContent.includes('Approve'));if(b)b.click()})()")
        await pg.wait_for_timeout(300)
        text = await pg.inner_text('dialog[open]')
        check(f'[{width}] approving says nothing was sent in stage 1', 'No live email or planner update was sent' in text)
        # a real double tap: the second tap lands after the receipt has replaced the review, where Done and the farm link stand
        for sel in ['dialog[open] .receipt button.primary', 'dialog[open] .receipt .sampleLink']:
            await pg.locator(sel).click()
        await pg.wait_for_timeout(100)
        check(f'[{width}] the second tap of a double tap leaves the receipt open', await pg.locator('dialog[open] .receipt').count() == 1)
        await pg.wait_for_timeout(600)
        await pg.get_by_role('button', name='View farm inbox & email').click(); await pg.wait_for_timeout(200)
        inbox = await pg.inner_text('dialog[open]')
        check(f'[{width}] one approval makes one inbox item, even on a double tap', '1 of 2' not in inbox and inbox.count('Basil:') >= 1, inbox[:200])
        check(f'[{width}] the farm line reads restaurant, crop, weeks, new weekly total', snap['restaurant']['name'] in inbox and '5 lb' in inbox)
        await shot(pg, f'{width}-09-farm-inbox')
        await pg.get_by_role('button', name='Close').click(); await pg.wait_for_timeout(100)
        if await pg.locator('.detailPane .circle').count(): await pg.locator('.detailPane .circle').click(); await pg.wait_for_timeout(150)
        # a dated Not interested is a zero for those weeks only, and waits for approval
        await pg.locator('.yearCrop', has_text='Carrots').first.click(); await pg.wait_for_selector('.detailPane')
        await pg.locator('.detailPane .weekKeys button:not([disabled])').first.click()
        await pg.locator('.skipWeeks').click(); await pg.wait_for_timeout(200)
        t = await pg.inner_text('dialog[open]')
        check(f'[{width}] Not interested for named weeks is reviewed as no demand before anything goes', 'No demand' in t and 'Approve & send' in t, t[:160])
        check(f'[{width}] no page errors', not errors, errors[:3])
        await b.close()

async def withdrawn():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        await pg.route('**/snapshot.json', lambda r: r.fulfill(status=410, body='{"withdrawn":true}'))
        await pg.goto(BASE); await pg.wait_for_timeout(800)
        check('[390] a withdrawn link says so and shows nothing of the farm', 'withdrawn' in await pg.inner_text('body') and await pg.locator('.yearLine, .walkCard').count() == 0)
        site = BASE.split('/sample')[0]
        if site != BASE:
            await pg.goto(site + '/'); await pg.wait_for_timeout(800)
            check('the bare address names no restaurant and shows nothing of the farm', 'Open the link' in await pg.inner_text('body') and await pg.locator('.yearLine, .walkCard').count() == 0)
            await pg.goto(site + '/r/abcdefghijklmnop1234'); await pg.wait_for_timeout(1200)
            check('an unknown link shows nothing of the farm', await pg.locator('.yearLine, .walkCard').count() == 0)
        await b.close()

async def real_link():
    # A restaurant's own snapshot (not the sample): no farm preview, no sample tag, and the grower's name from the snapshot.
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        own = dict(snap); own.pop('sample', None); own['farm'] = {**snap['farm'], 'grower': 'Sam'}
        await pg.route('**/snapshot.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(own)))
        await pg.goto(BASE); await pg.wait_for_selector('.walkCard')
        await pg.get_by_role('button', name='Skip setup').click(); await pg.wait_for_selector('.yearSheet')
        body = await pg.inner_text('body')
        check('[390] a restaurant\'s own link carries no sample tag', 'Sample figures' not in body)
        await pg.get_by_role('button', name='Week', exact=True).click(); await pg.wait_for_timeout(200)
        check('[390] the grower named on the link is the snapshot\'s', await pg.get_by_role('button', name='Text Sam').count() >= 1 and 'Joshua' not in await pg.inner_text('body'))
        await pg.get_by_role('button', name='Requests').click(); await pg.wait_for_selector('dialog[open]')
        check('[390] a restaurant\'s own link offers no farm preview', await pg.locator('dialog[open] .sampleLink').count() == 0)
        await b.close()

async def in_season():
    # Owner's word, Dec 18 (round 7): from the first harvest on the page opens on this week; a first pick under a tenth of
    # the crop's peak reads "First picks", not a figure no kitchen can plan on.
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        await pg.clock.install(time='2027-07-12T07:00:00-04:00')
        await pg.goto(BASE); await pg.wait_for_selector('.walkCard')
        await pg.get_by_role('button', name='Skip setup').click(); await pg.wait_for_timeout(300)
        check('[390] on a Monday in season the page opens on this week', 'Week of Jul 12' in await pg.inner_text('.timeTitle'))
        await b.close()
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        await pg.goto(BASE); await pg.wait_for_selector('.walkCard')
        await pg.get_by_role('button', name='Skip setup').click(); await pg.wait_for_selector('.yearSheet')
        check('[390] before the season the page opens on the season', await pg.locator('.yearSheet').count() == 1)
        small = [c for c in snap['crops'] if any(0 < a < max(c['weekly']) / 10 and (i == 0 or not c['weekly'][i-1]) for i, a in enumerate(c['weekly']))]
        await pg.get_by_role('button', name='Month', exact=True).click(); await pg.wait_for_timeout(300)
        c = small[0]
        first = next(i for i, a in enumerate(c['weekly']) if a)
        while await pg.locator('.tableHead .columnDates button', has_text=md(first)).count() == 0:
            await pg.get_by_role('button', name='Next month').click(); await pg.wait_for_timeout(150)
        row = pg.locator('.entry', has=pg.locator('.lineInfo b', has_text=c['name'])).first
        text = await row.inner_text()
        figure = f"{c['weekly'][first]:g}"
        check(f"[390] a first pick under a tenth of the peak reads as words ({c['name']}, {figure})", 'First picks' in text and f'\n{figure}\n' not in '\n' + text + '\n', text[:120])
        await b.close()

async def arrival():
    # Owner's word, Dec 18, 3:28 pm: the interview opens on arrival until the chef has finished it.
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        await pg.goto(BASE); await pg.wait_for_selector('.walkCard')
        await pg.get_by_role('button', name='Skip setup').click(); await pg.wait_for_selector('.mast')
        await pg.reload(); await pg.wait_for_timeout(600)
        check('[390] a skipped interview opens again on the next visit', await pg.locator('.walkCard').count() == 1)
        await answer(pg, 'Decide later'); await answer(pg, 'Decide later')
        await pg.get_by_role('button', name='Finish later').click(); await pg.wait_for_selector('.mast')
        await pg.reload(); await pg.wait_for_selector('.walkCard')
        check('[390] a paused interview opens where it was left', 'Vegetables 3 of' in await pg.inner_text('.walkProgress'))
        await b.close()

async def main():
    try:
        for w in (390, 320): await run(w)
        await arrival()
        await real_link()
        await in_season()
        await withdrawn()
    except Exception as e:
        check('the walk reached its end', False, repr(e)[:300])
    print('\n'.join(results))
    print(f'{len(results) - len(failed)} passed, {len(failed)} failed')
    sys.exit(1 if failed else 0)
asyncio.run(main())
