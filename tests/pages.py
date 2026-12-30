"""The bar over every page, as a browser check uses it (#1302): going from page to page as a grower does, and reading how it stands.

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from pages import go, bar, waits, to_place
    go(page, 'timeline')
"""
import json


TYPED = """document.addEventListener('DOMContentLoaded', () => {
  const plain = rules => { for (const r of rules) r.cssRules?.length ? plain(r.cssRules) : r.style?.textTransform === 'capitalize' && r.style.removeProperty('text-transform'); };
  for (const sheet of document.styleSheets) { try { plain(sheet.cssRules); } catch { /* a sheet from elsewhere */ } }
});"""


def as_typed(browser):
    """A browser whose pages read as the words are typed in the code. The style sheet gives headings and keys a capital on every word, and
    inner_text() reads them so; a check that compares words is about what they say."""
    make = browser.new_context

    def context(**how):
        made = make(**how)
        made.add_init_script(TYPED)
        return made
    browser.new_context = context
    browser.new_page = lambda **how: context(**how).new_page()
    return browser


def go(page, view):
    """Press the page's name in the bar, or in the head of the page on screen; where it is in neither, press its word first. On a phone, the page beside this one."""
    if view == 'succession':   # days apart, back to back, bench trays: opened from Successions, which plans from a crop
        press_page(page, 'sowings')
        page.click('[data-hook="cs-other"]')
        return
    press_page(page, view)
    if view == 'harvest':
        settled(page)


def settled(page):
    """The Forecast at rest: it is drawn once more when the last day to sow for each crop with weeks of none is worked out."""
    page.wait_for_function("LRFApp.state.view !== 'harvest' || [...document.querySelectorAll('#hvWrap tr.np-fc-row[data-none]')].every(tr => tr.querySelector('.np-fc-by'))", timeout=30000)


def press_page(page, view):
    width_taken(page)
    if on_phone(page):   # the pages of one place are beside each other at the head of the page
        if page.evaluate("LRFApp.state.view") != view:
            page.click(f'.np-sides:visible [data-side="{view}"]')
        return
    tab, beside = f'[data-view-btn="{view}"]', f'.np-head [data-page="{view}"]:visible'
    here = page.locator(f'.np-word[data-open] {tab}')   # the pages of the word just left are still fading out
    if not here.is_visible() and page.locator(beside).is_visible():
        page.click(beside)
        return
    if not here.is_visible():
        page.click(f'.np-word:has({tab}) > [data-word-btn]')
        if page.evaluate("LRFApp.state.view") == view:
            return
        if page.locator(beside).is_visible():
            tab = beside
    page.click(tab)


def save_crops(page, answer=True):
    """On Crops: press Save, so that what was typed or chosen goes into the plan, and answer its window where it has one to ask.
    False where nothing waits (nothing was changed, or it was turned down)."""
    drawn = "new Promise(done => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => done()), 30)))"
    page.wait_for_function("!document.querySelector('#cdWrap[aria-busy]')")
    page.evaluate(drawn)
    if not page.locator('[data-hook="cd-save"]').count():
        return False
    page.click('[data-hook="cd-save"]')
    page.wait_for_function("document.querySelector('dialog[open]') || !document.querySelector('[data-hook=cd-save]')")
    if page.locator('dialog[open]').count():
        page.click('dialog[open] .btn.primary' if answer else 'dialog[open] .dialog-actions .btn:not(.primary)')
        page.wait_for_function("!document.querySelector('dialog[open]')" + (" && !document.querySelector('[data-hook=cd-save]')" if answer else ''))
    page.evaluate(drawn)
    return True


def shown(page, sel, wait=400):
    """On the Forecast: press a choice of what the table shows, or a line of More. Both stand under a key of the head, which is
    opened first and shut again after, so that nothing is left lying over the table. False where the page offers no such choice."""
    if not page.locator(sel).count():
        return False
    menu = page.evaluate("sel => { const el = document.querySelector(sel), m = el && el.closest('.np-fc-menu'); return m && m.dataset.menu; }", sel)
    if menu and not page.locator(sel).first.is_visible():
        page.click(f'.np-fc-menu[data-menu="{menu}"] > .np-key')
    page.locator(sel).first.click(timeout=8000)
    page.wait_for_timeout(wait)
    if menu and page.locator(f'.np-fc-menu[data-menu="{menu}"] > .np-key[aria-expanded="true"]').count():
        page.keyboard.press('Escape')
    return True


# pages: how many are switched on. words, beside: what is read in the bar. whole: every word and page name in sight on one line, nothing
# over anything else or off the side. gone: what has left for want of room (js/main.js, fitHeader). said: the save's words, where they stand
BAR = """(() => {
  const box = e => e.getBoundingClientRect(), top = document.querySelector('header.np-bar'), nav = top.querySelector('.np-words');
  const drawn = e => e.checkVisibility({ visibilityProperty: true }), keys = [...nav.querySelectorAll('button')].filter(drawn), n = box(nav), acts = box(top.querySelector('.np-acts')), said = document.getElementById('saveState');
  const inside = b => box(b).left >= n.left - 0.5 && box(b).right <= n.right + 0.5 && b.scrollWidth <= b.clientWidth + 1 && Math.abs(box(b).top - box(keys[0]).top) <= 1;
  return { pages: [...nav.querySelectorAll('[data-view-btn]')].filter(b => !b.hidden).length,
    words: keys.filter(b => b.dataset.wordBtn).map(b => b.textContent), beside: keys.filter(b => b.dataset.viewBtn).map(b => b.textContent),
    whole: nav.scrollWidth <= nav.clientWidth && keys.every(inside) && box(top.querySelector('.np-farm')).right <= n.left + 0.5 && n.right <= acts.left + 0.5
      && acts.right <= innerWidth + 0.5 && top.scrollWidth <= top.clientWidth && document.documentElement.scrollWidth <= innerWidth,
    gone: (top.dataset.gone || '').split(' ').filter(Boolean), sizes: [...new Set(keys.map(b => getComputedStyle(b).fontSize))], high: Math.round(box(top).height),
    said: drawn(said) ? said.textContent : '' };
})()"""


def bar(page):
    """How the bar stands at this moment."""
    return page.evaluate(BAR)


# the count is worked out when the page is at rest, a moment behind an edit or a reload
COUNTED = "Promise.race([LRFPanels.settled().then(() => true), new Promise(r => setTimeout(() => r(false), 5000))])"


def waits(page):
    """How many plantings wait for a bed, as Loose ends says it: the list opened from the bar, its row read, and closed again."""
    page.evaluate(COUNTED)
    if not page.locator('#settleBadge').is_visible():
        return 0
    page.click('#settleBadge')
    line = page.locator('#looseList .np-end-line[data-loose="wait"] > span')   # more than are named have one line with their count
    n = int(line.inner_text().replace(',', '')) if line.count() else page.locator('#looseList .np-end [data-loose="wait"]').count()
    page.keyboard.press('Escape')
    return n


def to_place(page, by='mouse'):
    """From any page to the plantings that wait: Loose ends, then their row."""
    page.evaluate(COUNTED)
    page.click('#settleBadge')
    row = page.locator('#looseList [data-show="wait"], #looseList [data-loose="wait"]').first   # where its key is the answer, its words open the place
    if by == 'keyboard':
        row.focus()
        page.keyboard.press('Enter')
    else:
        row.click()


def on_phone(page):
    """Two frames first: just after a new window size the page still wears the layout of the old one."""
    return page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(document.body.classList.contains('phone')))))")


def width_taken(page):
    """The page turns into the phone's, or back, a moment after the window's width changes."""
    page.wait_for_function("document.body.matches('.phone, .full-here') === matchMedia('(max-width: 700px)').matches")


def more(page, hook):
    """On a phone: More, in the bar at the foot, then one of its lines by its hook."""
    page.click('#phoneBar [data-place="more"]')
    page.click(f'#morePage [data-hook="{hook}"]')


def full_planner(page):
    """On a phone, to the whole planner. Anywhere else it is there already."""
    if on_phone(page):
        more(page, 'full-planner')


def seed_photos(page):
    """Seed: press Photos, which turns the list to photos and back. In a narrower window it is a line of the page's own More."""
    key = page.locator('[data-sd-tab="gallery"]')
    if not key.is_visible():
        page.click('[data-hook="seeds-more"]')
    key.click()


def farm_page(page):
    """Open the farm's page: the farm's name, or on a phone its line under More."""
    width_taken(page)
    if on_phone(page):
        more(page, 'more-farm')
    else:
        page.click('#dataBtn')


def on_timeline(page, sel, wait=150):
    """On the Timeline: press a choice that stands in the menu of its head (the scale, a day to go to, the list of open ground, the
    season strip). The menu is opened first where it is shut, and shut again after, so that nothing is left lying over the chart.
    A key can move from the head to the menu as the head is drawn again with the beds that have room: it is looked for once more then."""
    key, opened = page.locator('[data-hook="tl-menu-key"]'), False
    for last in (False, True):
        if not page.locator(sel).locator('visible=true').count():
            opened = True
            key.click()
        try:
            page.locator(sel).locator('visible=true').first.click(timeout=4000)
            break
        except Exception:  # noqa: BLE001 — a second miss is the check's to report
            if last:
                raise
    page.wait_for_timeout(wait)
    if opened and key.get_attribute('aria-expanded') == 'true':
        key.click()
    page.wait_for_timeout(50)


def water(page, name):
    """Water, open on one of its pages. Irrigation and Fertility, which hold the records, open from the foot of This week."""
    width_taken(page)
    if page.evaluate("LRFApp.state.view") != 'water':
        if on_phone(page):
            page.click('#phoneBar [data-place="houses"]')
        go(page, 'water')
    tab = lambda word: page.locator('#waterView').get_by_role('button', name=word, exact=True).first
    if not tab(name).is_visible():
        tab('This week').click()
    tab(name).click()


def feature(page, key, on):
    """Switch a part of the planner on or off where the grower does: the farm's page, the part's switch, and the one key that saves it."""
    farm_page(page)
    page.click(f'[data-hook=feature-row][data-feature={key}] [data-hook=feature-switch]')
    page.click('[data-hook=parts-save]')


class Watering:
    """The card a watering is written down on, opened as the grower opens it: Water's own key, or the key of one valve (opener)."""

    def __init__(self, page, garden=None, valve=None, opener='[data-hook=wf-phone-run], [data-hook=wf-log-watering]'):
        self.page = page
        page.locator(opener).locator('visible=true').first.click()
        if garden and self.hook('gw-garden').count():
            page.locator(f'[data-hook=gw-garden][data-garden="{garden}"]').click()
        if valve:
            self.press('gw-valve', valve)

    def hook(self, name):
        return self.page.locator(f'#waterWeek [data-hook={name}]')

    def press(self, name, words=None):
        el = self.hook(name).first
        (el.get_by_role('button', name=words, exact=True) if words else el).click()

    def pressed(self, name):
        return self.hook(name).locator('[aria-pressed=true]').all_inner_texts()

    def fill(self, name, value):
        self.hook(name).fill(str(value))

    def minutes(self, value):
        self.press('gw-by', 'Minutes')
        self.fill('gw-figure', value)

    def gallons(self, value):
        self.press('gw-by', 'Gallons')
        self.fill('gw-figure', value)

    def started(self, stamp):
        self.press('gw-when', 'Earlier')
        self.fill('gw-start', stamp)

    def more(self):
        self.press('gw-more-about')

    def text(self):
        return self.page.locator('#waterWeek').inner_text()

    def save(self):
        self.press('gw-save')

    def close(self):
        self.press('gw-close')


class ZonePage:
    """Set up a zone, once it is open: its beds pressed, its clock and station, what is kept under More about it."""

    def __init__(self, page):
        self.page = page
        self.hook('zn-more').wait_for()

    def hook(self, name):
        return self.page.locator(f'#waterWeek [data-hook={name}]')

    def beds(self, ids):
        """Presses beds until just these are on the valve."""
        for id in self.hook('zn-bed').evaluate_all("els => els.map(el => el.dataset.bed)"):
            bed = self.page.locator(f'#waterWeek [data-hook=zn-bed][data-bed="{id}"]')
            if (bed.get_attribute('aria-pressed') == 'true') != (id in ids):
                bed.click()

    def about(self, **fields):
        """Under More about it: name, clock."""
        self.hook('zn-more').click()
        for key, value in fields.items():
            self.hook({'name': 'zn-name', 'clock': 'zn-clock-name'}[key]).fill(str(value))
        self.hook('zn-more-done').click()

    def station(self, number):
        self.hook('zn-station').fill(str(number))

    def type_flow(self, gallons):
        self.hook('zn-tape').click()
        self.hook('zn-type').click()
        self.hook('zn-rate').fill(str(gallons))
        self.hook('zn-use-flow').click()

    def text(self):
        return self.page.locator('#waterWeek').inner_text()

    def save(self):
        self.hook('zn-save').click()


class MeterPage:
    """The soil meters of a garden, opened from its page on Water: a meter or a spot along a bed pressed, and what is said beside them."""

    def __init__(self, page):
        self.page = page
        page.locator('[data-hook=wf-meters]').click()
        self.hook('sm-tile' if page.viewport_size['width'] < 720 else 'sm-bed').first.wait_for(state='attached')

    def hook(self, name):
        return self.page.locator(f'#waterWeek [data-hook={name}]')

    def tap(self, name):
        self.hook(name).first.click(timeout=5000)

    def spot(self, bed, ft, long):
        """Presses a bed as many feet from its top: down it on a laptop, along it on a phone, where the bed is chosen first."""
        on = self.page.locator(f'#waterWeek [data-hook=sm-bed][data-bed="{bed}"]')
        if not on.count():
            others = self.page.locator('#waterWeek .np-w-others > summary')
            if others.count() and not self.hook('sm-tile').first.is_visible():
                others.click()
            self.page.locator(f'#waterWeek [data-hook=sm-tile][data-bed="{bed}"]').click()
        lines, whole = on.locator('[data-lines]').bounding_box(), on.bounding_box()
        side = lines['width'] > lines['height']
        x, y = (lines['x'] + lines['width'] * ft / long, whole['y'] + 6) if side else (whole['x'] + 6, lines['y'] + lines['height'] * ft / long)
        on.click(position={'x': x - whole['x'], 'y': y - whole['y']})

    def text(self):
        return self.page.locator('#waterWeek').inner_text()

    def load(self, name, payload, meter):
        """A file of readings, up to its Save."""
        if not self.hook('sm-file').count():
            self.tap('sm-more')
            self.tap('sm-load')
        self.hook('sm-file').set_input_files({'name': name, 'mimeType': 'application/json', 'buffer': json.dumps(payload).encode()})
        self.hook('sm-file-meter').select_option(meter)


class ShelfPage:
    """The fertilizer shelf, once it is open: a kind pressed, and beside it what was bought, counted or spread."""

    def __init__(self, page):
        self.page = page
        self.page.locator('#waterWeek .np-w-beside').wait_for()

    def hook(self, name):
        return self.page.locator(f'#waterWeek [data-hook={name}]')

    def tap(self, name):
        self.hook(name).first.click(timeout=5000)

    def fill(self, name, value):
        self.hook(name).first.fill(str(value))

    def kind(self, id):
        """The card of one kind."""
        return self.page.locator(f'#waterWeek [data-hook=fs-kind][data-kind="{id}"]')

    def pick(self, name, words):
        """One of a row of choices."""
        self.hook(name).get_by_role('button', name=words, exact=True).click()

    def mode(self, words):
        self.pick('fs-mode', words)

    def about(self, **fields):
        """A fertilizer's own figures as its label says them: name, bag, n, p, k."""
        for key, value in fields.items():
            self.fill(f'fs-{key}', value)
        self.tap('fs-product-save')

    def more(self, by=1):
        """Presses + of the big number."""
        for _ in range(by):
            self.page.locator('#waterWeek .np-w-dial[data-size=big] button').last.click()

    def panel(self):
        return self.page.locator('#waterWeek .np-w-beside').inner_text()

    def text(self):
        return self.page.locator('#waterWeek').inner_text()

    def save(self):
        self.tap('fs-save')

    def close(self):
        self.tap('gw-close')


class TestsPage:
    """The tests of a garden, or with no garden those of the whole farm: a test pressed, and one typed in or mended."""

    def __init__(self, page, garden=None, **opts):
        self.page = page
        if garden is not None:
            page.evaluate('([id, opts]) => LRFWaterView.openTests(id, opts)', [garden, opts])
        self.page.locator('#waterWeek [data-show=tests]').wait_for()

    def hook(self, name):
        return self.page.locator(f'#waterWeek [data-hook={name}]')

    def tap(self, name):
        self.hook(name).first.click(timeout=5000)

    def fill(self, name, value):
        self.hook(name).first.fill(str(value))

    def pick(self, name, words):
        """One of a row of choices."""
        self.hook(name).get_by_role('button', name=words, exact=True).click()

    def test(self, id):
        """A test in the list beside; a phone keeps the list behind a press."""
        if self.hook('ts-list').count():
            self.tap('ts-list')
        self.page.locator(f'#waterWeek [data-hook=ts-test][data-test="{id}"]').click()

    def read(self, name):
        """One number on its tube."""
        return self.page.locator(f'#waterWeek [data-hook=ts-read][data-name="{name}"]')

    def choose(self, field, value):
        """One of a list: kind, garden, planting or crop."""
        self.hook(f'ts-{field}').select_option(value)

    def chosen(self, field):
        return self.hook(f'ts-{field}').input_value()

    def about(self, **fields):
        """What the report says of itself: day, lab, report, sample, note."""
        for key, value in fields.items():
            self.fill(f'ts-{key}', value)
            self.hook(f'ts-{key}').first.dispatch_event('change')

    def rows(self, rows):
        """The report's numbers, in place of what stood there: what was tested, number, unit, method, low, high."""
        while self.hook('ts-row').count():
            self.tap('ts-row-out')
        for i, row in enumerate(rows):
            self.tap('ts-row-add')
            for key, value in zip(('analyte', 'value', 'unit', 'method', 'low', 'high'), row):
                self.hook('ts-row').nth(i).locator(f'[data-hook=ts-cell-{key}]').fill(str(value))

    def set(self, name, value):
        """One number of the report put right."""
        cells, values = (self.hook(f'ts-cell-{key}') for key in ('analyte', 'value'))
        at = next(i for i in range(cells.count()) if cells.nth(i).input_value().strip().lower() == name.lower())
        values.nth(at).fill(str(value))

    def bed(self, id):
        self.page.locator(f'#waterWeek [data-hook=ts-bed][data-bed="{id}"]').click()

    def save(self):
        self.tap('ts-save')

    def text(self):
        return self.page.locator('#waterWeek').inner_text()

    def close(self):
        self.tap('gw-close')
