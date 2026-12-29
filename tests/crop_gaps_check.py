"""Crops: Scout's figure in an empty field counts for nothing until the grower takes it and saves; refused, it stays away.

    python3 -I crop_gaps_check.py <app folder> <pictures folder>
"""
import functools, http.server, json, os, re, shutil, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import save_crops

app, shots = Path(sys.argv[1]), Path(sys.argv[2])
results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    print(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail == '' else f'  [{detail}]'), flush=True)
    if not ok and os.environ.get('STOP_AT_FAIL') == '1':
        raise SystemExit


def serve(directory):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(directory)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_address[1]}/index.html'


# The farm has no empty figure, so it is given some. Two crops of the farm's own ("one", "two") are made as a crop it raises, without nursery
# days, season or drip lines, and each takes over one of that crop's plantings; the crop itself is given 3 drip lines. A third ("page") has no relative: only the page of its seller
# says its days. Answers the id of each, the figures of the crop they were made from, and the page's address.
BLANKS = """() => { const A = LRFApp, e = A.state.engine, D = LRFCropData, G = LRFGaps, url = 'https://seeds.example/gapfruit', facts = c => ({ nursery: Math.round(c.gh * 7), season: e.fieldSeasonFor(c), drip: 3 });
  LRFApp.varietyRecord = async id => (id === 'gap-v' ? { id, catalogSourceText: 'Sow 2-3 weeks before planting out.' } : null);
  for (const c of e.crops()) {
    const P = A.state.plan.plantings.filter(p => p.cropId === c.id && p.bedId && e.isSoilBed(e.bedOf(p.bedId)) && e.calc(p)?.sow);
    if (P.length < 3 || !D.raised(c)) continue;
    const { gh, startDays, tapeLines, fieldSeason, ...rest } = c, made = (id, name) => ({ ...rest, id, name, gh: 0 }), swap = (p, cropId, varietyId) => ({ kind: 'planting', before: p, after: { ...p, cropId, varietyId } });
    const v = { id: 'gap-v', cropId: 'gap-page', name: 'Gapfruit', supplier: 'Acme', url };
    const ops = [...D.cropOps(e, c, { tapeLines: 3 }), ...[made('gap-one', `Early ${c.name}`), made('gap-two', `Late ${c.name}`), { ...made('gap-page', 'Gapfruit'), family: 'Gap', fieldSeason: 'warm', tapeLines: 2 }].map(after => ({ kind: 'crop', before: null, after })), { kind: 'variety', before: null, after: v },
      swap(P[0], 'gap-one', null), swap(P[1], 'gap-two', null), swap(P[2], 'gap-page', v.id)];
    const after = A.engineAfter(ops), offers = G.offers(after, D.crop(after, 'gap-one'));
    if (offers.length !== 3) continue;
    A.commit('empty figures', ops, { unchecked: true });
    A.state.undo.length = 0;
    return { was: facts(c), offered: Object.fromEntries(offers.map(o => [o.field, o.value])), url };
  } return null; }"""
KEY = "() => LRFApp.contentKey()"
STEPS = "() => LRFApp.state.undo.length"
OFFERED = "() => [...document.querySelectorAll('#cdSheet [data-gap]')].map(el => el.dataset.gap).sort()"
FIGURES = "id => { const e = LRFApp.state.engine, c = e.crop(id); return LRFGaps.FIELDS.map(f => LRFGaps.stands(e, c, f)); }"   # nursery, season, drip
DATES = "() => { const e = LRFApp.state.engine; return LRFApp.state.plan.plantings.map(p => { const r = e.calc(p); return [p.id, p.cropId, r && r.sow ? +r.sow : 0, r && r.first ? +r.first : 0, r ? r.seeds : 0]; }); }"
BACK = "() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }"
FOCUS = "() => document.activeElement.dataset.key || ''"
# Press the key for several, and in the frame the page is drawn again answer which key is now under the finger
AGAIN = """() => new Promise(done => { const key = document.querySelector('[data-hook="cd-gap-keep"]'), r = key.getBoundingClientRect(); key.click();
  const look = () => { if (key.isConnected) return requestAnimationFrame(look); const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button'); done(at ? at.dataset.hook || at.textContent : ''); };
  look(); })"""
DAY = 86400000


class Crops:
    def __init__(self, browser, url, width, height, phone=False):
        self.phone = phone
        self.page = page = browser.new_context(viewport={'width': width, 'height': height}, has_touch=phone, is_mobile=phone).new_page()
        page.set_default_timeout(8000)
        self.errors = []
        page.on('pageerror', lambda e: self.errors.append(str(e)))
        page.goto(url)
        self.ready()
        self.made = page.evaluate(BLANKS)

    def ready(self):
        self.page.wait_for_function('window.LRFApp?.state.ready', timeout=60000)

    def settle(self):
        self.page.wait_for_function("!document.querySelector('#cdWrap[aria-busy]')")
        self.page.evaluate("new Promise(done => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => done()), 30)))")

    def open(self, crop):
        self.page.evaluate("([id, phone]) => { if (phone) LRFSowView.openPage('assume'); else LRFApp.setView('assume'); LRFCropView.open(id); }", [crop, self.phone])
        self.settle()

    def press(self, sel):
        (self.page.tap if self.phone else self.page.click)(sel)
        self.settle()

    def hook(self, name):
        self.press(f'[data-hook="{name}"]')

    def take(self, field):
        self.press(f'[data-gap="{field}"] .np-cr-f')

    def refuse(self, field):
        self.press(f'[data-gap="{field}"] [data-hook="cd-gap-no"]')

    def back(self):
        self.js(BACK)
        self.settle()

    def there(self, name):
        return self.page.locator(f'[data-hook="{name}"]').count() > 0

    def picture(self, name):
        self.page.screenshot(path=str(shots / f'{name}.png'))

    def js(self, code, arg=None):
        return self.page.evaluate(code, arg)


def both(c, on):
    """What a grower does on either size."""
    page, made = c.page, c.made
    was, offered = made['was'], made['offered']
    before, dates = c.js(KEY), c.js(DATES)
    c.open('gap-one')
    c.picture(f'offered-{on}')
    check(f'{on}: a crop with three empty figures is offered those of its relative', c.js(OFFERED) == ['drip', 'nursery', 'season'] and offered == was, [c.js(OFFERED), offered, was])
    check(f'{on}: while they are only offered no figure, date or seed count changes', c.js(FIGURES, 'gap-one') == [None, None, None] and c.js(DATES) == dates and c.js(KEY) == before, c.js(FIGURES, 'gap-one'))

    # ── several in one press, and never one that moves a date ──
    under = c.js(AGAIN)
    c.settle()
    check(f'{on}: the key for several takes the season and the drip lines, and leaves the nursery days', c.js(OFFERED) == ['nursery'] and c.js(KEY) == before, c.js(OFFERED))
    check(f'{on}: a second press at the same spot, as in a double press, presses nothing', under == '', under)
    save_crops(page)
    check(f'{on}: saved, those two count and no date moved', c.js(FIGURES, 'gap-one') == [None, was['season'], was['drip']] and c.js(DATES) == dates and c.js(STEPS) == 1, [c.js(FIGURES, 'gap-one'), c.js(STEPS)])

    # ── one that moves dates: what it says is what it does ──
    said = [int(n) for n in re.findall(r'\d+', page.inner_text('[data-hook="cd-scout"] small'))]
    c.take('nursery')
    check(f'{on}: the nursery days pressed wait for Save', c.js(FIGURES, 'gap-one')[0] is None and c.there('cd-save') and not c.js(OFFERED))
    save_crops(page)
    moved = [(a, b) for a, b in zip(dates, c.js(DATES)) if a != b]
    sown, by = [m for m in moved if not m[0][2] and m[1][2]], max((abs(round((b[3] - a[3]) / DAY)) for a, b in moved), default=0)
    check(f'{on}: saved, the planting has a sowing date, and Scout had said how many get one and how far the picking moves', len(moved) == len(sown) == 1 and moved[0][0][1] == 'gap-one' and 1 in said and (not by or by in said), [said, moved, by])
    c.js("() => LRFApp.undo()")
    c.settle()
    check(f'{on}: one Undo takes the date back, and the days are offered again', c.js(DATES) == dates and c.js(OFFERED) == ['nursery'], c.js(OFFERED))
    c.back()
    check(f'{on}: and the plan is as it was', c.js(KEY) == before and c.js(OFFERED) == ['drip', 'nursery', 'season'])

    # ── Cancel ──
    c.take('nursery')
    c.hook('cd-cancel')
    check(f'{on}: Cancel leaves the plan as it was and the offer in its field', c.js(KEY) == before and c.js(OFFERED) == ['drip', 'nursery', 'season'])

    # ── refused ──
    c.refuse('drip')
    check(f'{on}: a figure refused is gone at once, with nothing to save and no figure written', c.js(OFFERED) == ['nursery', 'season'] and not c.there('cd-save') and c.js(FIGURES, 'gap-one')[2] is None and c.js(STEPS) == 1, [c.js(OFFERED), c.js(STEPS)])
    c.hook('cd-undo')
    check(f'{on}: one Undo brings it back', c.js(KEY) == before and 'drip' in c.js(OFFERED))
    c.hook('cd-gap-none')
    check(f'{on}: all of them are refused in one press and one step', not c.js(OFFERED) and c.js(STEPS) == 1 and c.js(DATES) == dates, [c.js(OFFERED), c.js(STEPS)])


def laptop(c):
    page, was, before = c.page, c.made['was'], c.js(KEY)
    drip = '#cdSheet [data-key="rec|gap-one|tapeLines"]'
    c.open('gap-one')
    # ── from the keyboard ──
    for press in ('Escape', 'Delete'):
        page.focus(drip)
        page.keyboard.press(press)
        c.settle()
        check(f'{press} in the field refuses it, and the keyboard stays there to type another', 'drip' not in c.js(OFFERED) and c.js(FOCUS) == 'rec|gap-one|tapeLines' and c.js(STEPS) == 1, [c.js(OFFERED), c.js(FOCUS)])
        c.back()
    page.focus(drip)
    page.keyboard.press('Tab')
    c.settle()
    check('Tab goes past it and takes nothing', 'drip' in c.js(OFFERED) and not c.there('cd-save'))
    c.take('season')
    check('a figure pressed keeps the keyboard in its field', c.js(FOCUS) == 'season|gap-one', c.js(FOCUS))
    c.hook('cd-cancel')

    # ── the grower's own figure ──
    mine = was['drip'] % 4 + 1
    page.focus(drip)
    page.keyboard.type(str(mine))
    page.keyboard.press('Backspace')
    page.keyboard.press('Backspace')
    c.settle()
    check('one Backspace too many while typing refuses nothing', c.js(KEY) == before)
    page.keyboard.type(str(mine))
    page.keyboard.press('Enter')
    c.settle()
    save_crops(page)
    check('a figure typed over it is the one saved, and is not called Scout’s', c.js(FIGURES, 'gap-one')[2] == mine and c.js("() => LRFGaps.taken(LRFApp.state.engine, LRFApp.state.engine.crop('gap-one'), 'drip')") is None, c.js(FIGURES, 'gap-one'))
    page.fill(drip, '')
    page.keyboard.press('Enter')
    c.settle()
    save_crops(page)
    check('emptied by hand, the field stays empty and is offered nothing', c.js(FIGURES, 'gap-one')[2] is None and c.js(OFFERED) == ['nursery', 'season'], [c.js(FIGURES, 'gap-one'), c.js(OFFERED)])
    c.back()

    # ── refused on two crops: stop that kind, and turn it on again ──
    for crop in ('gap-one', 'gap-two'):
        c.open(crop)
        c.refuse('season')
    check('the × leaves the keyboard in the field it emptied', c.js(FOCUS) == 'season|gap-two', c.js(FOCUS))
    check('a kind refused on two crops is asked about', c.there('cd-gap-stop'))
    c.hook('cd-gap-stop')
    page.wait_for_function('!LRFApp.pending()')
    kept = page.evaluate("async () => { const kept = await LRFApp.kept(); return kept; }")
    page.reload()
    c.ready()
    page.evaluate("() => { LRFApp.varietyRecord = async id => (id === 'gap-v' ? { id, catalogSourceText: 'Sow 2-3 weeks before planting out.' } : null); }")
    c.open('gap-two')
    check('after a reload what was refused stays refused, and the kind stays stopped with no question asked again', kept and c.js(OFFERED) == ['drip', 'nursery'] and not c.there('cd-gap-stop'), [kept, c.js(OFFERED)])
    c.hook('cd-more')
    c.press('[data-key="cd-gap-again-season"]')
    check('turned on again from the three dots, the kind is offered again, and not where it was refused', not c.js("() => LRFGaps.stopped(LRFApp.state.plan, 'season')") and c.js(OFFERED) == ['drip', 'nursery'])

    # ── a figure from the seller's page ──
    c.open('gap-page')
    page.wait_for_selector('#cdSheet [data-gap="nursery"]')
    links = c.js("() => [...document.querySelectorAll('#cdSheet a[href^=http]')].map(a => a.href)")
    c.take('nursery')
    save_crops(page)
    check('days read on the seller’s page lead to that page, and are the middle of the weeks it gives', c.made['url'] in links and c.js(FIGURES, 'gap-page')[0] == 18, [links, c.js(FIGURES, 'gap-page')])

    # ── the crop taken away on another device while Scout's figure for it waits ──
    c.js("() => { const A = LRFApp, one = A.state.plan.crops.find(x => x.id === 'gap-one'); A.commit('one more crop', [{ kind: 'crop', before: null, after: { ...one, id: 'gap-gone', name: one.name.replace('Early', 'Spare') } }], { unchecked: true }); }")
    c.open('gap-gone')
    c.take('season')
    waited = c.there('cd-save')
    c.js("() => { const A = LRFApp; A.commit('taken away', [{ kind: 'crop', before: A.state.plan.crops.find(x => x.id === 'gap-gone'), after: null }], { unchecked: true }); }")
    c.settle()
    check('a figure for a crop that is gone waits no more, and nothing stands in the way of the next Save', waited and not c.there('cd-save') and not c.errors, [waited, c.there('cd-save'), c.errors])


def main():
    shots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        chrome = '/usr/bin/google-chrome'
        browser = pw.chromium.launch(executable_path=chrome if os.path.exists(chrome) else shutil.which('chromium'), args=['--no-sandbox'])
        url = serve(app)
        for on, width, height, phone in (('laptop', 1440, 900, False), ('phone', 390, 844, True)):
            c = Crops(browser, url, width, height, phone)
            check(f'{on}: the farm has a crop to make empty figures from', c.made)
            if not c.made:
                continue
            both(c, on)
            c.back()
            if phone:
                c.refuse('drip')
                check('on a phone a refusal brings up no keyboard', not c.js("() => document.activeElement.matches('input')"))
            else:
                laptop(c)
            check(f'{on}: no script stopped', not c.errors, c.errors[:3])
        browser.close()


try:
    main()
except SystemExit:
    pass
except Exception as error:   # a thing that never came, say: the lines before it do not stand for the whole
    results.append(('the check finished', False))
    print(str(error)[:600], file=sys.stderr)
finally:
    failed = [n for n, ok in results if not ok]
    print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}, ensure_ascii=False))
