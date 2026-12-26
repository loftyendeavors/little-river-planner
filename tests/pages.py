"""The bar over every page, as a browser check uses it (#1302): going from page to page as a grower does, and reading how it stands.

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from pages import go, bar, waits, to_place
    go(page, 'timeline')
"""


def go(page, view):
    """Press the page's name in the bar; where it is not beside an open word, press that word first. A page of the new look (the Map) has
    the names in its own head."""
    tab, own = f'[data-view-btn="{view}"]', page.locator('#mapPage .np-head nav').get_by_role('button', name={'map': 'Map', 'timeline': 'Timeline', 'succession': 'Successions'}.get(view, 'none'), exact=True)
    if own.is_visible():
        own.click()
        return
    if not page.locator(tab).is_visible():
        page.click(f'.np-word:has({tab}) > [data-word-btn]')
        if page.evaluate("LRFApp.state.view") == view:
            return
        if own.is_visible():   # the word opened the Map, whose own head has the names
            own.click()
            return
    page.click(tab)


# pages: how many are switched on. words, beside: what is read in the bar. whole: every word and page name in sight on one line, nothing
# over anything else or off the side. gone: what has left for want of room (js/main.js, fitHeader). said: the save's words, where they stand
BAR = """(() => {
  const box = e => e.getBoundingClientRect(), top = document.querySelector('header.np-bar'), nav = top.querySelector('.np-words');
  const drawn = e => e.getClientRects().length > 0, keys = [...nav.querySelectorAll('button')].filter(drawn), n = box(nav), acts = box(top.querySelector('.np-acts')), said = document.getElementById('saveState');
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
    row = page.locator('#looseList [data-loose="wait"] .row-word')
    n = int(row.inner_text().replace('›', '').replace(',', '').strip()) if row.count() else 0
    page.keyboard.press('Escape')
    return n


def to_place(page, by='mouse'):
    """From any page to the plantings that wait: Loose ends, then their row."""
    page.evaluate(COUNTED)
    page.click('#settleBadge')
    row = page.locator('#looseList [data-loose="wait"]')
    if by == 'keyboard':
        row.focus()
        page.keyboard.press('Enter')
    else:
        row.click()


def on_phone(page):
    return page.evaluate("document.body.classList.contains('phone')")


def more(page, hook):
    """On a phone: More, in the bar at the foot, then one of its lines by its hook."""
    page.click('#phoneBar [data-place="more"]')
    page.click(f'#morePage [data-hook="{hook}"]')


def full_planner(page):
    """On a phone, to the whole planner. Anywhere else it is there already."""
    if on_phone(page):
        more(page, 'full-planner')


def save_menu(page):
    """Open the Save menu: the farm's name, or on a phone its line under More."""
    if on_phone(page):
        more(page, 'more-save')
    else:
        page.click('#dataBtn')
