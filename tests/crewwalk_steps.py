"""The farm walk on a helper's phone (#482): the steps of crew_check.py with WALK=1, on the Monday after its Friday.

The rules under test:
  - who walks the houses is a choice of the grower's, for each person, and a helper without it has no walk;
  - a helper is asked what stands in the house, and never the week's move, whether last week's worked, or what a photo is;
  - what they read, with its photo, is kept with no signal, and goes into the grower's plan with their name;
  - it changes nothing else of the plan;
  - a house they finished waits on the grower's Today until the grower has gone through its move.
"""
import base64, os, re

PAGE = """() => { const p = document.querySelector('.np-walk-page[data-page]:not([data-gone])');
  return p && { id: p.dataset.page, words: p.querySelector('.np-walk-words').innerText.replace(/\\s+/g, ' ').trim(), keys: [...p.querySelectorAll('button')].filter(b => b.checkVisibility()).map(b => b.getAttribute('aria-label') || b.innerText.trim()) }; }"""
GROWERS = ['worked', 'set', 'move', 'ways', 'also', 'lab', 'names']
BOOK = "(LRFApp.state.plan.lrfNext.waterFeed || {})"


def steps(check, call, token, crew, laptop, phone, takes, sees, until, shot, signal, listed):
    def press(page, selector):
        """A press in the walk, whose pages take none for the first moment they stand."""
        page.clock.fast_forward(1000)
        page.wait_for_timeout(350)
        page.click(selector)
        page.clock.fast_forward(1000)
        page.wait_for_timeout(100)
        return page.evaluate(PAGE)

    # ── who may ──
    laptop.click('[data-hook="crew-person"]:has-text("Maya")')
    laptop.click('[data-hook="crew-sheet"] .np-seg button:has-text("Jobs and the walk")')
    check('what somebody may do is changed on their window', until(laptop, f"() => ({listed})().some(x => x.startsWith('Maya|Jobs and the walk|'))"), laptop.evaluate(listed))
    shot(laptop, 'person')
    check('and it says what that is', 'Walks the houses, and the week’s move waits for you.' in laptop.inner_text('[data-hook="crew-sheet"]'))
    laptop.click('[data-hook="crew-sheet"] [aria-label="Close"]')
    laptop.click('[data-hook="crew-new"]')
    laptop.fill('[data-hook="crew-name"]', 'Ana')
    laptop.click('[data-hook="crew-sheet"] .np-seg button:has-text("Jobs and the walk")')
    shot(laptop, 'add')
    laptop.click('[data-hook="crew-let-in"]')
    laptop.wait_for_selector('[data-hook="crew-link"]')
    laptop.click('[data-hook="crew-sheet"] [aria-label="Close"]')
    kinds = {p['name']: p['kind'] for p in call('/crew', token=token)['people']}
    check('the service has the choice for each', kinds == {'Maya': 'walk', 'Sam': 'jobs', 'Ana': 'walk'}, kinds)
    # last Monday the grower found it lush too, which makes a move of the second week, and marked a find with a note of their own under it
    laptop.evaluate("""() => { const K = LRFWalkLog, bed = LRFApp.state.plan.beds.find(b => b.gardenId === 'g-house-a' && b.active !== false);
      const at = '2027-06-21T13:00:00.000Z', lush = LRFCore.units(LRFApp.state.engine, 'g-house-a', '2027-06-21').climate.occupants.filter(o => o.crop === 'tomato');
      const book = lush.reduce((b, o) => K.plant(b, 'g-house-a', '2027-06-21', { plantingId: o.plantingId, headScale: 1, signs: [], at }), LRFApp.state.plan.lrfNext.waterFeed || {});
      LRFApp.saveWaterFeed(K.problem(book, 'g-house-a', '2027-06-21', { id: 'find-1', code: 'aphids', severity: 'few', places: [{ bedId: bed.id, spot: 'door' }], note: 'Ask the inspector', at }), 'Farm walk'); }""")
    takes('() => true')

    # ── the walk on her phone ──
    maya = phone('Maya', 390)
    hello = maya.inner_text('.np-crew-hello')
    check('the first page tells her of the walk', 'the walk through the houses' in hello, hello)
    maya.click('.np-crew-hello .np-key')
    check('the grower’s find is on her phone, without the note', sees(maya, f"() => !!{BOOK}.walks?.['g-house-a|2027-06-21']?.problems?.['find-1']") and 'Ask the inspector' not in maya.evaluate('JSON.stringify(LRFApp.state.plan)'))
    card = maya.inner_text('[data-hook="crew-walk-card"]') if maya.query_selector('[data-hook="crew-walk-card"]') else ''
    check('the houses to walk stand over her jobs', '3 houses' in card and maya.evaluate("document.querySelector('[data-hook=crew-walk-card]').compareDocumentPosition(document.querySelector('#swWrap .np-do')) === Node.DOCUMENT_POSITION_FOLLOWING"), card)
    shot(maya, 'walk-today')
    sam = phone('Sam', 360)
    sam.click('.np-crew-hello .np-key')
    sam.evaluate('LRFWalkView.open()')
    check('a helper without the walk has none', not sam.query_selector('[data-hook="crew-walk-card"], [data-hook="walk"]'))
    same = "() => { const { lrfNext, seedInventory, ...plan } = LRFApp.state.plan, { waterFeed, crew, ...rest } = lrfNext, { walks, tasks, ...book } = waterFeed; return JSON.stringify([plan, seedInventory, rest, book]); }"
    was = laptop.evaluate(same)

    signal['Maya'] = False
    maya.click('[data-hook="crew-walk"]')
    maya.wait_for_selector('[data-hook="walk-house"]')
    shot(maya, 'walk-start')
    seen = [press(maya, '[data-hook="walk-house"]')]
    check('no key of Scout’s stands on it', not [k for k in seen[0]['keys'] if 'Scout' in k], seen[0])
    # a photo of nothing but detail, the heaviest there can be
    photo = {'name': 'leaf.png', 'mimeType': 'image/png', 'buffer': base64.b64decode(maya.evaluate("""() => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 800; c.height = 600;
      const d = x.createImageData(800, 600); for (let i = 0; i < d.data.length; i += 65536) crypto.getRandomValues(new Uint8Array(d.data.buffer, i, Math.min(65536, d.data.length - i))); for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255;
      x.putImageData(d, 0, 0); return c.toDataURL().split(',')[1]; }"""))}
    taken = False
    for _ in range(24):
        now = seen[-1]
        if not now or now['id'] == 'end':
            break
        shot(maya, f"walk-{len(seen):02d}-{now['id'].replace(':', '-').replace('|', '-')}")
        if now['id'] == 'look:tomato':
            press(maya, '.np-walk-page button:text-is("Lush")')
        if now['id'].startswith('open:'):
            press(maya, '.np-walk-page button:text-is("Worse")')
        if now['id'] == 'where':
            press(maya, '[aria-label="Bed 2, middle"]')
        if now['id'] == 'new' and not taken:
            taken = True
            seen.append(press(maya, '[data-hook="walk-shots"]'))
            maya.set_input_files('.np-walk-page input[type=file]', photo)
            maya.wait_for_selector('[data-hook="walk-shots-done"]:not([disabled])')
            seen.append(press(maya, '[data-hook="walk-shots-done"]'))
            continue
        if os.environ.get('LIVE'):
            print(now, flush=True)
        enabled = maya.query_selector('[data-hook="walk-next"]:not([disabled])')
        if not enabled:
            break
        seen.append(press(maya, '[data-hook="walk-next"]'))
    ids = [x['id'] for x in seen if x]
    check('her walk of the house comes to its end', ids[-1] == 'end' and 'Alex has it, and picks the week’s move.' in seen[-1]['words'], ids)
    check('she is asked what stands there, last week’s find too, and nothing of the grower’s', {'look:tomato', 'open:g-house-a|2027-06-21|find-1', 'new', 'photos'} <= set(ids) and not [x for x in ids if x.split(':')[0] in GROWERS], ids)
    shot(maya, 'walk-end')
    press(maya, '[data-hook="walk-close"]')
    check('it is kept on the phone with no signal', until(maya, "/^No signal/.test(document.getElementById('saveState').textContent)"), maya.inner_text('#saveState'))
    maya.reload()
    maya.wait_for_function('LRFApp.state.ready')
    maya.click('[data-hook="crew-walk"]')
    card = maya.inner_text('.np-walk-house[data-garden="g-house-a"]')
    check('also after the page is opened again', 'Walked today.' in card, card)
    maya.click('[data-hook="walk-close"]')
    card = maya.evaluate("""() => { const all = LRFWalkView.houses; LRFWalkView.houses = day => all(day).filter(x => x.gardenId === 'g-house-a'); LRFSowView.render();
      const list = [...document.querySelectorAll('[data-hook=crew-walk-card]')], [el] = list, under = !!el && document.getElementById('tkLists').compareDocumentPosition(el) === Node.DOCUMENT_POSITION_FOLLOWING, words = el ? el.innerText : '';
      LRFWalkView.houses = all; LRFSowView.render(); return [list.length, under, words]; }""")
    check('with every house walked its card stands under her jobs, once', card[:2] == [1, True] and 'last walked today' in card[2], card)

    # ── in the grower's plan ──
    signal['Maya'] = True
    check('it goes in with the signal', sees(maya, "() => document.getElementById('saveState').hidden") and takes(f"() => !!{BOOK}.walks['g-house-a|2027-06-28']?.pages?.finish"))
    walk = laptop.evaluate(f"{BOOK}.walks['g-house-a|2027-06-28']")
    parts = {part: sorted({row.get('who') for row in walk[part].values()}) for part in ['plants', 'answers', 'problems', 'pages']}
    find = next(iter(walk['problems'].values()))
    pictures = find.get('photos') or [find.get('photo')]
    check('every reading has her name', set(map(tuple, parts.values())) == {('Maya',)} and walk['answers'] and [r['headScale'] for r in walk['plants'].values()].count(1) > 0, walk)
    check('her photo is the grower’s to look at', until(laptop, "ids => ids.length && ids.every(id => (LRFThumbs.get(id) || '').startsWith('data:image/'))", pictures), pictures)
    now = laptop.evaluate(same)
    check('and nothing else of the plan is another', now == was, [now[:200], was[:200]])

    # ── the move ──
    laptop.evaluate("LRFSowView.openPage('sow')")
    news = "() => [...document.querySelectorAll('[data-hook=\"crew-news-line\"] p')].map(x => x.innerText.replace(/\\s+/g, ' '))"
    lines = laptop.evaluate(news)
    check('the house waits on the grower’s Today', len(lines) == 1 and bool(re.match(r'Maya walked House A The move waits for you, 9:\d\d$', lines[0])), lines)
    shot(laptop, 'grower-today')
    later = laptop.evaluate("(() => { const was = LRFApp.today; LRFApp.today = () => '2027-07-06'; const el = LRFCrewNews.card(); LRFApp.today = was; return [el.querySelector('p').textContent, [...el.querySelectorAll('button')].map(b => b.textContent)]; })()")
    check('in the week after, it can be put aside, and opens no walk of the new week', 'That week’s move was not picked' in later[0] and later[1] == ['Seen to'], later)
    laptop.click('[data-hook="crew-see-walk"]')
    page = laptop.evaluate(PAGE)
    shot(laptop, 'grower-walked')
    check('it opens on what she found', page['id'] == 'walked' and bool(re.match(r'Maya walked it at 9:\d\d House A The move waits for you\.$', page['words'])) and 'Lush' in laptop.inner_text('[data-hook="walk-sum"]') and 'Aphids' in laptop.inner_text('[data-hook="walk-sum"]'), [page, laptop.inner_text('[data-hook="walk-sum"]')])
    went = [press(laptop, '[data-hook="walk-next"]')]
    while went[-1] and went[-1]['id'] != 'end' and len(went) < 8:
        shot(laptop, f"grower-{went[-1]['id'].split(':')[0]}")
        if went[-1]['id'] == 'worked' and laptop.query_selector('[data-hook="walk-next"][disabled]'):
            press(laptop, '.np-walk-say [aria-pressed]')
        went.append(press(laptop, '[data-hook="walk-next"]'))
    check('then only the grower’s own part, the move among it', [x['id'] for x in went if x][-1] == 'end' and 'move' in [x['id'] for x in went] and not [x for x in went if x['id'].split(':')[0] not in GROWERS + ['end']], went)
    press(laptop, '[data-hook="walk-close"]')
    check('the house no longer waits', until(laptop, f"() => !({news})().length"), laptop.evaluate(news))
    told = laptop.evaluate(f"(() => {{ const w = {BOOK}.walks['g-house-a|2027-06-28']; return [w.picks?.way?.id, w.pages.finish.who || null, Object.values(w.plants)[0].who]; }})()")
    check('the move and the end of the house are the grower’s, her readings stay hers', bool(told[0]) and told[1:] == [None, 'Maya'], told)
    looks = sees(maya, f"() => !!{BOOK}.walks?.['g-house-a|2027-06-28']")
    check('what the grower chose is not on her phone', looks and maya.evaluate(f"!{BOOK}.walks['g-house-a|2027-06-28'].picks"), maya.evaluate(f"{BOOK}.walks['g-house-a|2027-06-28']"))

    # ── a house sprayed while her walk is open ──
    maya.evaluate('LRFWalkView.open()')
    maya.wait_for_selector('[data-garden="g-house-b"] [data-hook="walk-house"]')
    press(maya, '[data-garden="g-house-b"] [data-hook="walk-house"]')
    laptop.evaluate("""() => LRFApp.saveWaterFeed(LRFPestLog.save(LRFApp.state.plan.lrfNext.waterFeed || {}, { id: 'sprayed-b', kind: 'spray', day: '2027-06-28', places: [{ gardenId: 'g-house-b', bedIds: [] }], product: 'radiant', name: 'Radiant', start: '08:00', end: '08:30', rei: 4, phi: 1, at: new Date().toISOString() }), 'sprayed')""")
    came = False
    for _ in range(8):
        laptop.clock.fast_forward(20000)
        laptop.evaluate("LRFApp.sync().run('look')")
        maya.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        if sees(maya, "() => !!LRFApp.crew.newestBook().pests"):
            came = True
            break
    check('the spray reaches her phone while the walk holds the page still', came and maya.evaluate("!(LRFApp.state.plan.lrfNext.waterFeed.pests || {}).log?.['sprayed-b'] && !!document.querySelector('[data-hook=walk]')"))
    press(maya, '[data-hook="walk-next"]')
    kept = maya.inner_text('[data-hook="walk"]').replace('\xa0', ' ')
    shot(maya, 'walk-kept')
    check('and is said before she goes on in that house, with another house offered first', 'Keep Out Until 12:30 pm' in kept and maya.locator('[data-hook="walk-other"]').inner_text() != 'Back to the walk' and maya.locator('[data-hook="walk-anyway"]').count() == 1, kept)
    press(maya, '[data-hook="walk-back"]')
    order = maya.evaluate("[...document.querySelectorAll('.np-walk-house')].map(x => [x.dataset.garden, !!x.querySelector('[data-hook=walk-held]')])")
    check('on the list it stands last, with until when', order[-1] == ['g-house-b', True] and not [x for x in order[:-1] if x[1]], order)
    press(maya, '[data-garden="g-house-b"] [data-hook="walk-house"]')
    check('opened again, it is said again before the first question', maya.locator('[data-hook="walk-kept"]').count() == 1)
    went = press(maya, '[data-hook="walk-anyway"]')
    check('and it stops nothing', bool(went) and maya.locator('[data-hook="walk-kept"]').count() == 0, went)
    press(maya, '[data-hook="walk-close"]')
