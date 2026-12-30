"""Crops: Scout's figure in an empty field counts for nothing until the grower takes it and saves; refused, it stays away. A figure that looks
wrong counts until the grower answers, and is asked about once. On the Map, the drip lines of a bed with no count: kept, or refused for the crop.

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
# says its days. A fourth ("odd") stands at the spacing and the growing days every new crop starts with. Answers the id of each, the figures of the crop they were made from, and the page's address.
BLANKS = """() => { const A = LRFApp, e = A.state.engine, D = LRFCropData, G = LRFGaps, url = 'https://seeds.example/gapfruit', facts = c => ({ nursery: Math.round(c.gh * 7), season: e.fieldSeasonFor(c), drip: 3 });
  LRFApp.varietyRecord = async id => (id === 'gap-v' ? { id, catalogSourceText: 'Sow 2-3 weeks before planting out.' } : null);
  for (const c of e.crops()) {
    const P = A.state.plan.plantings.filter(p => p.cropId === c.id && p.bedId && e.isSoilBed(e.bedOf(p.bedId)) && e.calc(p)?.sow);
    if (P.length < 4 || !D.raised(c) || [c.inRow, c.rowSp].every(n => n === 12) || e.timingFor(c.id, null, e.envOf(e.bedOf(P[3].bedId))).bed === 60) continue;
    const { gh, startDays, tapeLines, fieldSeason, ...rest } = c, made = (id, name) => ({ ...rest, id, name, gh: 0 }), swap = (p, cropId, varietyId) => ({ kind: 'planting', before: p, after: { ...p, cropId, varietyId } });
    const v = { id: 'gap-v', cropId: 'gap-page', name: 'Gapfruit', supplier: 'Acme', url };
    const ops = [...D.cropOps(e, c, { tapeLines: 3 }), ...[made('gap-one', `Early ${c.name}`), made('gap-two', `Late ${c.name}`), { ...made('gap-page', 'Gapfruit'), family: 'Gap', fieldSeason: 'warm', tapeLines: 2 }].map(after => ({ kind: 'crop', before: null, after })), { kind: 'variety', before: null, after: v },
      { kind: 'crop', before: null, after: { ...made('gap-odd', `Odd ${c.name}`), inRow: 12, rowSp: 12, dtm: 60 } }, swap(P[0], 'gap-one', null), swap(P[1], 'gap-two', null), swap(P[2], 'gap-page', v.id), swap(P[3], 'gap-odd', null)];
    const after = A.engineAfter(ops), offers = G.offers(after, D.crop(after, 'gap-one')), doubts = G.doubts(after, D.crop(after, 'gap-odd'));
    if (offers.length !== 3 || doubts.length < 2 || doubts[0].field !== 'days') continue;
    A.commit('empty figures', ops, { unchecked: true });
    A.state.undo.length = 0;
    return { was: facts(c), offered: Object.fromEntries(offers.map(o => [o.field, o.value])), doubts: doubts.map(o => [o.field, o.have, o.value]), url };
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


def doubted(c, on):
    """The figures a new crop started with, where its relative has others."""
    page, doubts, before, dates = c.page, c.made['doubts'], c.js(KEY), c.js(DATES)
    asks = "() => { const b = document.querySelector('[data-hook=\"cd-scout\"] b'); return b ? parseInt(b.textContent, 10) : null; }"
    kept = "() => LRFGaps.doubts(LRFApp.state.engine, LRFCropData.crop(LRFApp.state.engine, 'gap-odd')).map(o => o.field)"
    c.open('gap-odd')
    c.picture(f'doubted-{on}')
    marked = c.js("() => [...document.querySelectorAll('#cdSheet .np-cr-sg.odd input, #cdSheet [data-odd] input')].map(el => +el.value)")
    check(f'{on}: every figure that looks wrong is marked and stands as it was, and the days are asked about first', marked == [d[1] for d in doubts] and c.js(asks) == 60 and c.js(DATES) == dates and c.js(KEY) == before, [marked, doubts, c.js(asks)])
    c.hook('cd-odd-leave')
    check(f'{on}: Leave changes no figure and no date, in one step, and the next figure is asked about', c.js(DATES) == dates and c.js(STEPS) == 1 and not c.there('cd-save') and c.js(kept) == [d[0] for d in doubts[1:]] and c.js(asks) == doubts[1][1], [c.js(STEPS), c.js(kept), c.js(asks)])
    c.js("() => LRFApp.undo()")
    c.settle()
    said = [int(n) for n in re.findall(r'\d+', page.inner_text('[data-hook="cd-scout"] small'))]
    page.wait_for_function("!document.querySelector('#cdWrap[data-rests]')")
    c.hook('cd-odd-use')
    check(f'{on}: Use waits for Save', c.there('cd-save') and c.js(DATES) == dates)
    save_crops(page)
    moved = [(a, b) for a, b in zip(dates, c.js(DATES)) if a != b]
    by = [abs(round((b[3] - a[3]) / DAY)) for a, b in moved]
    check(f'{on}: saved, the picking moves by the days Scout said, for this crop alone', len(moved) == 1 and moved[0][0][1] == 'gap-odd' and by[0] == abs(doubts[0][2] - 60) and by[0] in said and c.js(kept) == [d[0] for d in doubts[1:]], [said, by, len(moved)])
    c.back()
    field = doubts[1][0]
    box = f'#cdSheet [data-key="sheet|gap-odd|{field}"]'
    if on == 'laptop':
        page.fill(box, str(doubts[1][1]))
        page.keyboard.press('Tab')
        c.settle()
        check('the figure typed again as it stands is the grower’s word, and is not asked about again', field not in c.js(kept) and c.js(DATES) == dates and not c.there('cd-save'), c.js(kept))
        c.back()

        # ── Scout's figure taken, and the plan's own typed back over it before Save ──
        c.js("() => LRFApp.commit('days', LRFGaps.leaveOps(LRFApp.state.plan, { crop: 'gap-odd', field: 'days', have: 60 }).filter(Boolean), { unchecked: true })")
        c.settle()
        c.hook('cd-odd-use')
        page.fill(box, str(doubts[1][1]))
        page.keyboard.press('Tab')
        c.settle()
        waited = c.there('cd-save')
        if waited:
            save_crops(page)
        check('the plan’s own figure typed back over Scout’s before Save is the grower’s word too, and is not asked about again', waited and field not in c.js(kept) and c.js(DATES) == dates, [waited, c.js(kept)])
        c.back()

        # ── what is typed while Scout's figure waits, and that figure typed again: saved as where the grower had typed Scout's figure by hand ──
        env = c.js("() => LRFGaps.doubts(LRFApp.state.engine, LRFCropData.crop(LRFApp.state.engine, 'gap-odd'))[0].env")
        at = lambda key: f'#cdSheet [data-key="{key}"]'

        def types(key, value):
            page.fill(at(key), str(value))
            page.keyboard.press('Tab')
            c.settle()

        def twice(name, side, key, scouts, rest, first=None, alike=True):
            """Scout's figure of `side` pressed, then `rest`; and again with the same figure typed in its box. `alike`: the plan is then the same; without it, the crop's own figures are, and nothing more is asked in either."""
            came = []
            for used in (True, False):
                if first:
                    c.js(*first)
                c.js("side => LRFGaps.doubts(LRFApp.state.engine, LRFCropData.crop(LRFApp.state.engine, 'gap-odd')).filter(o => o.field !== side).forEach(o => LRFApp.commit('left', LRFGaps.leaveOps(LRFApp.state.plan, o).filter(Boolean), { unchecked: true }))", side)
                c.settle()
                if used:
                    c.hook('cd-odd-use')
                else:
                    types(key, scouts)
                rest()
                save_crops(page)
                came.append(c.js("() => { const { plan, engine } = LRFApp.state, { inRow, rowSp, dtm } = engine.crop('gap-odd'); return [plan.assumptions, inRow, rowSp, dtm, Object.keys(plan.settings.scoutGaps).sort(), LRFGaps.doubts(engine, LRFCropData.crop(engine, 'gap-odd')).map(o => o.field)]; }"))
                c.back()
            check(name, came[0] == came[1] if alike else came[0][1:4] == came[1][1:4] and not came[0][-1] and not came[1][-1], came)

        foot = c.js("() => LRFCropData.crop(LRFApp.state.engine, 'gap-odd').hc.basis === 'ft'")
        side, scouts = next((d[0], d[2]) for d in doubts if d[0] == ('rowSp' if foot else 'inRow'))
        spaced, grown, gives = f'sheet|gap-odd|{side}', f'strip|gap-odd|{env}|growing', f'strip|gap-odd|{env}|yield'
        twice('a yield typed at Scout’s spacing before Save is saved for that spacing, as where the grower typed it', side, spaced, scouts, lambda: (types(gives, 2), types(spaced, scouts + (12 if foot else 3))))

        days = doubts[0][2]
        # picked to the season's end, a yield turned from a total to a week's picking goes by the days in the bed
        whole = ("""env => { const A = LRFApp, was = A.state.plan.crops.find(x => x.id === 'gap-odd'), p = A.state.plan.plantings.find(p => p.cropId === 'gap-odd'), { hw, harvestMode, ...bare } = p, list = A.state.plan.assumptions || null, next = structuredClone(list || { v: 1, crops: {}, varieties: {} });
          next.crops['gap-odd'] = { [env]: { yield: 10 } };
          next.sell = { ...next.sell, 'gap-odd': { pattern: 'spread' } };
          A.commit('picked to the end', [{ kind: 'crop', before: was, after: { ...was, harvestMode: 'season' } }, { kind: 'assume', before: list, after: next }, { kind: 'planting', before: p, after: bare }], { unchecked: true }); }""", env)

        def gradually():
            page.select_option(at('picked|gap-odd'), 'weekly')
            c.settle()
            types(grown, days - 15)
        twice('a yield turned to a week’s picking while Scout’s days wait stays as it read when the days are typed again', 'days', grown, days, gradually, whole)

        # a second place, where the days typed are those the crop has
        other = c.js("env => LRFApp.state.plan.beds.map(b => LRFApp.state.engine.bedOf(b.id)).filter(b => LRFApp.state.engine.isSoilBed(b)).map(b => LRFApp.state.engine.envOf(b)).find(e => e !== env)", env)
        second = ("""([env]) => { const A = LRFApp, e = A.state.engine, p = A.state.plan.plantings.find(p => p.cropId === 'gap-odd'), b = A.state.plan.beds.find(b => e.isSoilBed(e.bedOf(b.id)) && e.envOf(e.bedOf(b.id)) === env);
          A.commit('a second place', [{ kind: 'planting', before: null, after: { ...p, id: 'gap-second', bedId: b.id } }], { unchecked: true }); }""", [other])
        twice('60 days typed for a second place while Scout’s wait are the grower’s word there', 'days', grown, days, lambda: (types(f'strip|gap-odd|{other}|growing', 60), types(grown, days - 15)), second, alike=False)

        # ── Scout's own figure typed back over the grower's ──
        twice('Scout’s days typed back over the grower’s own are the ones saved', 'days', grown, days, lambda: (types(grown, days - 15), types(grown, days)))

        # ── two places, each asked about for itself ──
        c.js(*second)
        c.js("() => LRFGaps.doubts(LRFApp.state.engine, LRFCropData.crop(LRFApp.state.engine, 'gap-odd')).filter(o => o.field !== 'days').forEach(o => LRFApp.commit('left', LRFGaps.leaveOps(LRFApp.state.plan, o).filter(Boolean), { unchecked: true }))")
        c.settle()
        beds = "envs => { const e = LRFApp.state.engine; return envs.map(env => e.timingFor('gap-odd', null, env).bed); }"
        c.hook('cd-odd-use')
        types(grown, days - 15)
        c.hook('cd-odd-use')
        types(grown, days - 10)
        save_crops(page)
        check('days taken for one place stay when those of another are typed again', c.js(beds, [env, other]) == [days - 10, days], c.js(beds, [env, other]))
        c.back()

        # ── the same figure saved on another device while the grower's own waits here ──
        c.js(*second)
        c.settle()
        c.hook('cd-odd-use')
        types(grown, days - 15)
        c.js("""([envs, n]) => { const A = LRFApp, list = A.state.plan.assumptions || null, next = structuredClone(list || { v: 1, crops: {}, varieties: {} });
          next.crops['gap-odd'] = Object.fromEntries(envs.map(env => [env, { dtm: n }]));
          A.commit('from another device', [{ kind: 'assume', before: list, after: next }], { unchecked: true }); }""", [[env, other], days])
        c.settle()
        page.wait_for_timeout(300)
        save_crops(page)
        check('what another device saved for the other place stays', c.js(beds, [env, other]) == [days - 15, days], c.js(beds, [env, other]))
        c.back()

        # ── a zero too many, answered before it is saved ──
        wide = '#cdSheet [data-key="sheet|gap-odd|inRow"]'
        page.fill(wide, '960')
        page.keyboard.press('Tab')
        c.settle()
        c.js("() => LRFApp.commit('days', LRFGaps.leaveOps(LRFApp.state.plan, { crop: 'gap-odd', field: 'days', have: 60 }).filter(Boolean), { unchecked: true })")
        c.settle()
        head = "() => document.querySelector('[data-hook=\"cd-scout\"] b')?.textContent || ''"
        first = c.js(head)
        c.hook('cd-odd-leave')
        then = c.js(head)
        save_crops(page)
        check('a zero too many is asked about while it waits, and left as it is it is not asked about again, before Save or after', first.startswith('960') and not then.startswith('960') and not c.js(head).startswith('960') and c.js("() => LRFApp.state.engine.crop('gap-odd').inRow") == 960, [first, then, c.js(head)])
        c.back()

        # ── the place its days are for goes while they wait ──
        c.hook('cd-odd-use')
        page.fill(f'#cdSheet [data-key="strip|gap-odd|{env}|growing"]', '75')
        page.keyboard.press('Tab')
        c.settle()
        moved = c.js("""env => { const A = LRFApp, e = A.state.engine, p = A.state.plan.plantings.find(p => p.cropId === 'gap-odd'), b = A.state.plan.beds.find(b => e.isSoilBed(e.bedOf(b.id)) && e.envOf(e.bedOf(b.id)) !== env);
          return !!b && A.commit('elsewhere', [{ kind: 'planting', before: p, after: { ...p, bedId: b.id } }], { unchecked: true }) && !LRFCropData.crop(A.state.engine, 'gap-odd').places.some(x => x.env === env); }""", env)
        c.settle()
        page.wait_for_timeout(300)
        check('days for a place the crop has left wait no more, and nothing stands in the way of the next Save', moved and not c.there('cd-save') and not c.errors, [moved, c.there('cd-save'), c.errors])
        c.back()

        # ── the same with nursery days, which a tower has none of: another figure still waits, and can be saved ──
        soil = c.js("() => LRFCropData.crop(LRFApp.state.engine, 'gap-one').places[0].env")
        c.open('gap-one')
        c.take('nursery')
        page.fill(f'#cdSheet [data-key="strip|gap-one|{soil}|nursery"]', '33')
        page.keyboard.press('Tab')
        c.settle()
        c.take('drip')
        towered = c.js("""() => { const A = LRFApp, e = A.state.engine, P = A.state.plan.plantings.filter(p => p.cropId === 'gap-one'), b = A.state.plan.beds.find(b => e.envOf(e.bedOf(b.id)) === 'tower');
          return !!b && A.commit('to a tower', P.map(p => ({ kind: 'planting', before: p, after: { ...p, bedId: b.id } })), { unchecked: true }) && LRFCropData.crop(A.state.engine, 'gap-one').places.every(x => x.env === 'tower'); }""")
        c.settle()
        page.wait_for_timeout(300)
        steps = c.js(STEPS)
        if c.there('cd-save'):
            c.hook('cd-save')
        check('nursery days for a crop moved to a tower wait no more, and what else waits is saved', towered and c.js(FIGURES, 'gap-one')[2] == c.made['was']['drip'] and c.js(STEPS) == steps + 1 and not c.there('cd-save') and not c.errors, [towered, c.js(FIGURES, 'gap-one'), c.js(STEPS) - steps, c.there('cd-save'), c.errors])
        c.back()


def bed(c, on):
    """The drip lines of a bed with no count, on its card on the Map."""
    page = c.page
    c.js("""phone => { const A = LRFApp, e = A.state.engine, p = A.state.plan.plantings.find(p => p.cropId === 'gap-one'), bare = q => { const { tapeLines, tapeLinesAt, tapeAt, ...rest } = q; return rest; };
      A.commit('no count', A.state.plan.plantings.filter(q => q.bedId === p.bedId || q.cropId === 'gap-one').map(q => ({ before: q, after: bare(q) })), { unchecked: true }); A.state.undo.length = 0;
      A.setDate(LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(p.date), 2))); if (phone) LRFSowView.openPage('map'); else A.setView('map'); A.select({ type: 'planting', id: p.id }); }""", c.phone)
    page.wait_for_selector('[data-hook="map-drip-pen"]')
    state = "() => { const e = LRFApp.state.engine, p = LRFApp.state.plan.plantings.find(p => p.cropId === 'gap-one'); return [p.tapeLines ?? null, LRFWaterFeed.linesOf(e, p).lines, e.crop('gap-one').tapeLines ?? null]; }"
    drawn = "n => document.querySelectorAll('.np-bed-above .np-drip-line').length === n[0] && document.querySelectorAll('.np-bed-above .np-drip-line.pen').length === n[1]"
    page.wait_for_function(drawn, arg=[3, 3])
    page.wait_for_timeout(400)
    c.picture(f'bed-{on}')
    check(f'{on}: a bed with no count shows the relative’s 3 lines pale, and nothing counts them', '3 drip lines' in page.inner_text('[data-hook="map-drip-keep"]') and c.js(state) == [None, None, None], c.js(state))
    (page.tap if c.phone else page.click)('[data-hook="map-drip-keep"]')
    page.wait_for_function(drawn, arg=[3, 0])
    check(f'{on}: pressed, they are this planting’s own lines, in one step', c.js(state) == [3, 3, None] and c.js(STEPS) == 1 and not c.there('map-drip-pen'), c.js(state))
    c.js("() => LRFApp.undo()")
    page.wait_for_selector('[data-hook="map-drip-no"]')
    page.wait_for_function(drawn, arg=[3, 3])
    (page.tap if c.phone else page.click)('[data-hook="map-drip-no"]')
    page.wait_for_selector('[data-hook="map-drip"]')
    page.wait_for_function(drawn, arg=[0, 0])
    check(f'{on}: refused, the bed has no lines and Crops doesn’t offer them either', c.js(state) == [None, None, None] and c.js("() => LRFGaps.offers(LRFApp.state.engine, LRFCropData.crop(LRFApp.state.engine, 'gap-one')).every(o => o.field !== 'drip')"), c.js(state))
    c.js("() => LRFApp.undo()")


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

    c.take('drip')
    page.fill(drip, '')
    page.keyboard.press('Enter')
    c.settle()
    waited = c.there('cd-save')
    if waited:
        save_crops(page)
    check('Scout’s figure taken and emptied before Save is refused, not offered again', waited and c.js(FIGURES, 'gap-one')[2] is None and c.js(OFFERED) == ['nursery', 'season'], [waited, c.js(OFFERED)])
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
            doubted(c, on)
            c.back()
            if phone:
                c.refuse('drip')
                check('on a phone a refusal brings up no keyboard', not c.js("() => document.activeElement.matches('input')"))
            else:
                laptop(c)
            c.back()
            bed(c, on)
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
