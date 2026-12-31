"""Loose ends in a real browser: the one list for what needs the grower (DESIGN.md, rule 4).
The header's button says "Loose ends". Its count alone is orange, and counts only what needs the grower: ground booked twice or
longer than its bed, and seed no row can count. What can wait (plantings that differ from the list, published guidance not yet
used, yields nobody has checked and crops with no price, supplier days that do not say where they are counted from) is listed
under it and not counted. Each row opens where the thing is mended. The button is in the header only while something needs the
grower (0.53); a lot whose variety record is wholly gone can be removed from where it is shown. The notices that stood on the old list and in the Seeds panel are gone from those pages: two are
sheets opened from the list, seed on order is a filter of the Seeds list, and each page has one line of figures.
Every count is read from the plan the page was given; nothing here names a crop, a bed or a number of any plan.
usage: python3 -I loose_check.py <app-dir-or-built-site> <shots-dir> <backup.zip>     env: WIDTH=1480, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import bar
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as this check was written for; the card is the default since #175
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1280")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok:
        failed.append(name)
        if STOP: finish()
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)
PRE = ("const A = LRFApp, S = A.state, $ = id => document.getElementById(id), eng = S.engine, txt = id => ($(id) || {}).textContent || '';"
       "const drawn = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';"
       "const colour = v => { const p = document.createElement('i'); p.style.background = v; document.body.append(p); const c = getComputedStyle(p).backgroundColor; p.remove(); return c; };"
       "const saved = () => ({ key: A.contentKey(), undo: S.undo.length });"
       # what the page says in the list that is open: its lines in order, each under its kind; the things named with a key of their own; and each line's count
       "const list = () => { const l = $('looseList'); if (!l) return null; const r = l.getBoundingClientRect(), bar = $('settleBadge').getBoundingClientRect(), keyOf = el => el.dataset.loose || (el.querySelector('[data-loose]') || { dataset: {} }).dataset.loose || '';"
       " const kids = [...l.querySelector('.np-ends').children], cut = kids.findIndex(k => k.tagName === 'H3'), at = i => (cut < 0 || i < cut ? 'needs' : 'minute');"
       " return { order: kids.map((k, i) => k.tagName === 'H3' ? '#minute' : keyOf(k)), needs: kids.filter((k, i) => at(i) === 'needs').map(keyOf), wait: kids.filter((k, i) => at(i) === 'minute' && k.tagName !== 'H3').map(keyOf),"
       " named: kids.filter(k => k.classList.contains('np-end')).map(k => ({ key: keyOf(k), name: k.querySelector('b').textContent, keys: [...k.querySelectorAll('button')].map(x => [x.textContent, x.dataset.look, Math.round(x.getBoundingClientRect().height)]) })),"
       " rows: [...l.querySelectorAll('.np-end-line')].map(b => ({ key: b.dataset.loose, name: b.querySelector('b').textContent, n: +b.querySelector('span:last-of-type').textContent.replace(/,/g, '') })),"
       " inside: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= bar.bottom && r.bottom <= innerHeight + 1, right: innerWidth - r.right <= 24 }; };")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, color_scheme="light")
    ctx.add_init_script(SIDE_PANEL)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    def ready():
        page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=60000); page.wait_for_timeout(900)
    page.goto(url); ready()
    sample = page.evaluate("LRFApp.isSample() ? { hidden: document.getElementById('settleBadge').hidden, rows: LRFPanels.looseEnds().length } : null")
    if backup and sample:
        page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
        if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); page.wait_for_timeout(1500)
    page.evaluate("LRFApp.state.undo.length = 0")
    js = lambda body, arg=None: page.evaluate("(arg) => { " + PRE + " " + body + " }", arg)
    wait = lambda ms=300: page.wait_for_timeout(ms)
    def shot(name): page.screenshot(path=str(shots / f"{name}-{WIDTH}.png"))
    def press(selector, ms=300):
        """A thing a fault has taken away, or left under a sheet, is not pressed: the named line after it fails, and the check goes on."""
        hit = page.locator(selector)
        if not hit.count() or not hit.first.is_visible(): wait(100); return False
        try: hit.first.click(timeout=3000)
        except Exception: return False
        wait(ms); return True
    def shut():
        """Leave every sheet and window that is open, as Escape does."""
        for _ in range(4):
            if not js("return !!document.querySelector('dialog[open]')"): return
            page.keyboard.press("Escape"); wait(300)
    def settled():
        """Wait for the count itself (#256): it is worked out when the page is at rest, so a check waits on that, never on a fixed time.
        False when it is not drawn within five seconds of being asked."""
        return page.evaluate("Promise.race([LRFPanels.settled().then(() => true), new Promise(r => setTimeout(() => r(false), 5000))])")
    def badge(step="", arg=None):
        """A step, then, waiting in the same turn for the count to be drawn, what the header's button says and what the plan as it
        stands says it should."""
        return page.evaluate("async (arg) => { " + PRE + " " + step + "; const rest = await Promise.race([LRFPanels.settled().then(() => true), new Promise(r => setTimeout(() => r(false), 5000))]); const b = $('settleBadge'), n = LRFPanels.needsYou(LRFPanels.looseEnds());"
                             " return { rest, shown: !b.hidden, said: b.hidden ? 0 : +(b.querySelector('b') || {}).textContent.replace(/,/g, ''), needs: n }; }", arg)
    def open_list():
        shut()
        if not js("return !!$('looseList')"): press("#settleBadge")
        return js("return list()")
    def row(key, ms=700):
        """Open the list and press one of its rows, or the words of one whose key is the answer. False when the row is not there."""
        open_list()
        return press(f'#looseList [data-show="{key}"], #looseList [data-loose="{key}"]', ms)

    js("A.setView('map'); A.select(null);"); wait(700)
    key0 = js("return A.contentKey()")
    if sample is not None:
        check("on the sample plan the header shows no loose ends: nothing there is the grower's own to mend", sample["hidden"] and sample["rows"] == 0, sample)

    # ══ the button ══
    st = js("""const b = $('settleBadge'), cs = getComputedStyle(b), n = b.querySelector('b'), rows = LRFPanels.looseEnds(), c = LRFRails.cleanup(eng);
      return { hidden: b.hidden, drawn: drawn(b), text: b.textContent, n: n ? n.textContent : '', title: b.title, settle: LRFPanels.settleCount(), raw: c.groups.length + new Set(c.long.map(x => x.r.b.gardenId + '|' + x.want + '|' + x.cap)).size,
        needs: rows.filter(r => r.kind === 'needs').reduce((t, r) => t + r.n, 0), wait: rows.filter(r => r.kind === 'minute').length, keys: rows.map(r => r.key), said: LRFPanels.needsYou(rows),
        bg: cs.backgroundColor, soft: colour('var(--flag-soft)'), nBg: n ? getComputedStyle(n).backgroundColor : '', orange: colour('var(--flag-deep)'), hot: colour('var(--np-hot)'), popup: b.getAttribute('aria-haspopup'), open: b.getAttribute('aria-expanded') };""")
    check("this plan has something of each kind to list: ground to settle, and things that can wait", st["raw"] > 0 and st["wait"] >= 4 and {"ground", "differ", "guide", "yields", "starts"} <= set(st["keys"]), st)
    check("the header says Loose ends, and its count is what needs the grower and nothing that can wait", not st["hidden"] and st["drawn"] and st["text"] == f"Loose ends{st['needs']:,}" and st["n"] == f"{st['needs']:,}" and st["said"] == st["needs"] and st["settle"] == st["raw"] and st["needs"] == st["raw"], st)
    # the bar's own surface, never a coloured panel; the count in the one colour for what needs the grower now
    check("the button is the bar's own surface, never a coloured panel; its count alone is coloured; its tooltip says what is counted", st["bg"] == "rgba(0, 0, 0, 0)" and st["nBg"] == st["hot"] and "booked twice" in st["title"] and "can wait" in st["title"], st)

    fits = {}
    js("const s = $('saveState'); s.textContent = 'Browser full · not saved · click to retry'; s.dataset.state = 'error'; return 0;")
    for w in (1707, 1280):
        page.set_viewport_size({"width": w, "height": 900}); wait(300); fits[w] = [bar(page), js("const b = $('settleBadge'), n = b.querySelector('b').getBoundingClientRect(); return [n.width > 0 && n.right <= innerWidth, b.getBoundingClientRect().height, b.title.length > 20];")]
    js("const s = $('saveState'); s.textContent = 'Saved'; s.dataset.state = 'saved'; return 0;")
    page.set_viewport_size({"width": WIDTH, "height": 900}); wait(400)
    check("with the button and a save's trouble in it the bar is still one line, its count drawn whole at every width", all(b["whole"] and b["high"] <= 60 and n[0] and n[1] >= 32 and n[2] for b, n in fits.values()), fits)

    # ══ the list ══
    lst = open_list() or {}
    rows = {r["key"]: r for r in lst.get("rows", [])}
    asked = js("const r = LRFPanels.looseEnds().find(r => r.key === 'look'); return r && r.question ? { words: r.question.name, small: r.question.detail, n: r.n } : null")
    if asked: rows["look"] = {"key": "look", "n": int(asked["small"].split()[0])}   # asked by name, its count is in the line under it
    want = js("return LRFPanels.looseEnds().map(r => ({ key: r.key, kind: r.kind, n: r.n, ask: !!r.ask }))")
    check("a click opens one card at the top right under the bar, inside the window, and the button says it is open", bool(lst) and lst["inside"] and lst["right"] and js("return $('settleBadge').getAttribute('aria-expanded')") == "true", lst)
    check("it is in two kinds, what needs the grower first, and no loose end of the plan is left out: a kind has its things by name or one line",
          set(lst.get("needs", [])) == {w["key"] for w in want if w["kind"] == "needs"} and set(lst.get("wait", [])) == {w["key"] for w in want if w["kind"] == "minute" and not w["ask"]} | set([w["key"] for w in want if w["ask"]][:1]), [lst.get("order"), want])
    needs = [r for r in lst.get("named", []) if r["key"] in lst.get("needs", [])]
    check("at most three things that need the grower are named, each with one key 48 high; the first alone is green",
          0 < len(needs) <= 3 and all(len(r["keys"]) == 1 and r["keys"][0][2] == 48 for r in needs) and [r["keys"][0][1] for r in needs].count("go") == 1 and needs[0]["keys"][0][1] == "go", needs)
    # four kinds at once, more than are named: the card is given its rows by hand, because no plan here has them all
    kinds = js("""const kind = (key, items) => ({ key, kind: 'needs', name: key, detail: '', go: 'Show it', n: items || 1, open() {}, ...(items ? { items: m => Array.from({ length: Math.min(m, items) }, (_, i) => ({ name: key + i, detail: '', open() {} })) } : {}) });
      LRFLooseEnds.open([kind('newer'), kind('ground', 1), kind('unplaced', 4), kind('lots')], $('settleBadge')); const box = $('looseList');
      const out = { named: [...box.querySelectorAll('.np-end [data-loose]')].map(b => b.dataset.loose), left: [...box.querySelectorAll('.np-end-line')].map(b => b.dataset.loose) }; LRFLooseEnds.close(); return out;""")
    check("a kind that needs the grower and is not among the three named still has its line", kinds == {"named": ["newer", "ground", "unplaced"], "left": ["unplaced", "lots"]}, kinds)
    check("each line says how many it stands for", bool(rows) and all(rows[w["key"]]["n"] == w["n"] for w in want if w["key"] in rows), [lst.get("rows"), want])
    shot("loose-list")
    page.keyboard.press("Escape"); wait(200)
    esc = js("return { open: !!$('looseList'), focus: document.activeElement === $('settleBadge'), said: $('settleBadge').getAttribute('aria-expanded') }")
    open_list(); page.mouse.click(40, 500); wait(200)
    away = js("return { open: !!$('looseList'), ...saved() }")
    check("Escape closes the list and gives the button the focus back; a click elsewhere closes it; nothing has changed", not esc["open"] and esc["focus"] and esc["said"] == "false" and not away["open"] and away["key"] == key0 and away["undo"] == 0, [esc, away])

    # ══ each row opens where the thing is mended ══
    js("A.setView('sow')"); wait(500)
    went = row("ground") and js("return { view: S.view, sel: S.sel, walk: LRFCard.walking(), count: (document.querySelector('[data-hook=card-settle-count]') || {}).textContent || '', list: !!$('looseList'), ...saved() };")
    check("ground booked twice opens the Map from another view and walks what is counted, bed by bed, and changes nothing", bool(went) and went["view"] == "map" and bool(went["sel"]) and went["walk"] and went["count"].endswith(f"of {st['raw']}") and not went["list"] and went["key"] == key0 and went["undo"] == 0, went)

    js("A.setView('map')"); wait(300)
    n = js("const c = LRFCropCheck.count(); return c.figures")
    d = row("differ", 700) and js("return { view: S.view, show: LRFCropView.state.show, tidy: drawn($('cdTidy')), review: drawn($('cdDiffer')), list: !!$('looseList'), ...saved() };")
    check("plantings with figures of their own opens Crops at Check, where the two ways to let them follow stand, and changes nothing", bool(d) and d["view"] == "assume" and d["show"] == "check" and d["tidy"] and d["review"] and not d["list"] and d["key"] == key0 and d["undo"] == 0, d)
    check("its row counts the figures kept on plantings", rows.get("differ", {}).get("n") == n, [rows.get("differ"), n])
    press("#cdDiffer", 900)
    rv = js("return !!$('auditDlg') && $('auditDlg').open")
    page.keyboard.press("Escape"); wait(400)
    check("“See what differs…” opens the review window, and Escape closes it", rv and not js("return !!$('auditDlg')") and js("return saved()") == {"key": key0, "undo": 0}, rv)
    shot("loose-check")

    # each of the other rows counts the crops under Check that want that, and opens them there
    kinds = js("const L = LRFCropView.crops().list, n = ks => L.filter(m => m.issues.some(i => ks.includes(i.kind))).length; return { look: n(['end', 'nursery', 'early', 'held']), yields: n(['price', 'yield', 'product']), guide: n(['from', 'raise']) };")
    for key, want_n in kinds.items():
        if not want_n: continue
        js("A.setView('map')"); wait(300)
        g = row(key, 700) and js("return { view: S.view, show: LRFCropView.state.show, crops: document.querySelectorAll('#cdList [data-crop]').length, said: document.querySelectorAll('#cdSheet [data-issue]').length, ...saved() };")
        check(f"the row “{key}” counts its crops and opens Crops at Check, where each says what it wants, and changes nothing", bool(g) and g["view"] == "assume" and g["show"] == "check" and g["crops"] >= want_n and rows.get(key, {}).get("n") == want_n and g["key"] == key0 and g["undo"] == 0, [g, rows.get(key), want_n])

    # ══ when picking ends in the heated houses: one day answers it for every crop that has none ══
    ends = "const ends = () => LRFCropView.crops().list.filter(m => m.issues.some(i => i.kind === 'end' && i.env === 'heated')).map(m => m.id);"
    before_end = js(ends + "return { ids: ends(), day: A.lastPicking('heated'), look: LRFPanels.looseEnds().find(r => r.key === 'look').n }")
    js("A.setView('sow')"); wait(300); open_list()
    q = js("""const k = document.querySelector('#looseList .np-key[data-loose="look"]'), row = k && k.closest('.np-end'); return row ? { words: row.querySelector('b').textContent, small: row.querySelector('small').textContent, key: k.textContent, look: k.dataset.look || '' } : null""")
    check("a crop picked in a heated house with no last day is asked about by name, with how many crops want a look under it; its key is never the green one, because it can wait",
          before_end["ids"] and not before_end["day"] and bool(q) and q["words"].endswith("?") and q["small"].startswith(f"{before_end['look']} crop") and q["key"] == "Set the day" and not q["look"], [before_end, q])
    if q:
        press('#looseList .np-key[data-loose="look"]', 400)
        ask0 = js("const d = document.querySelector('[data-hook=loose-end-dlg]'), i = d && d.querySelector('input'); return d ? { open: d.open, value: i.value, list: !!$('looseList'), names: d.querySelector('[data-hook=loose-end-moves]').textContent.split(' · ').length, year: A.planYear() } : null")
        check("its key asks for the one day, with Thanksgiving to start from, and says which crops it holds for", bool(ask0) and ask0["open"] and not ask0["list"] and ask0["value"].startswith(f"{ask0['year']}-11-2") and ask0["names"] == len(before_end["ids"]), ask0)
        page.fill("[data-hook=loose-end-date]", f"{ask0['year'] + 1}-01-05"); press("[data-hook=loose-end-save]", 400)
        wrong = js("return { open: !!document.querySelector('[data-hook=loose-end-dlg]'), ...saved() }")
        page.keyboard.press("Escape"); wait(300)
        left = js("return { open: !!document.querySelector('[data-hook=loose-end-dlg]'), ...saved() }")
        check("a day outside the plan's year is not taken, and Escape leaves the plan as it was", wrong["open"] and wrong["key"] == key0 and not left["open"] and left["key"] == key0 and left["undo"] == 0, [wrong, left])
        js("document.querySelectorAll('dialog[open]').forEach(d => d.remove()); while (S.undo.length) A.undo({ quiet: true }); return null"); wait(300)   # a day wrongly taken is not left for the steps below
        open_list(); press('#looseList .np-key[data-loose="look"]', 400); page.fill("[data-hook=loose-end-date]", f"{ask0['year']}-11-10"); press("[data-hook=loose-end-save]", 600)
        if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").first.click()
        wait(1200); settled()
        done = js(ends + "const r = LRFPanels.looseEnds().find(r => r.key === 'look'); return { day: A.lastPicking('heated'), left: ends(), look: r ? r.n : 0, asks: !!(r && r.question), undo: S.undo.length, late: S.plan.plantings.filter(p => { const r = eng.calc(p); return arg.includes(p.cropId) && r && (r.g || {}).type === 'greenhouse' && !p.harvestEnd && !eng.isTower(r.b) && r.last > new Date(A.planYear(), 10, 10); }).length }", before_end["ids"])
        check("the day set, every one of those crops is picked until then, none is asked about again, and it is one step", done["day"] == "11-10" and not done["left"] and not done["asks"] and done["look"] < before_end["look"] and done["undo"] == 1 and done["late"] == 0, done)
        js("A.undo({ quiet: true })"); wait(600); settled()
        check("one Undo takes the day back for all of them", js(ends + "return ends()") == before_end["ids"] and js("return saved()") == {"key": key0, "undo": 0})
        # a crop whose own record ends its picking is asked about by nobody, and the farm's day moves it too: the window has to name it
        own = js("""const c = S.plan.crops.find(x => x.harvestUntil && x.harvestMode === 'season'), g = S.plan.gardens.find(x => eng.envOf(S.plan.beds.find(b => b.gardenId === x.id) || {}) === 'heated');
          const p0 = S.plan.plantings.find(p => arg.includes(p.cropId) && eng.envOf(eng.bedOf(p.bedId)) === 'heated'), p = { id: 'own-record', bedId: p0.bedId, cropId: c.id, date: p0.date, ft: 1 };
          const ok = A.commit('A crop with a day in its record', [{ before: null, after: p }], { unchecked: true }); return { ok, was: LRFEngine.d2s(S.engine.calc(S.engine.planting('own-record')).last), asked: ends().includes(c.id) }""".replace("const c =", ends + "const c =", 1), before_end["ids"]); wait(900); settled()
        open_list(); press('#looseList .np-key[data-loose="look"]', 400)
        named = js("const d = document.querySelector('[data-hook=loose-end-moves]'); return d ? d.textContent.split(': ').pop().split(' · ') : []")
        page.keyboard.press("Escape"); wait(300); js("A.undo({ quiet: true })"); wait(600); settled()
        check("the window names every crop its day moves, one whose own record ends its picking earlier with them", own["ok"] and own["was"].endswith("-10-05") and not own["asked"] and len(set(named)) == len(named) == len(before_end["ids"]) + 1, [own, named])

    js("A.setView('map')"); wait(300)
    s1 = row("starts", 900) and js("""const chips = [...document.querySelectorAll('#sdFilters [data-filter]')].map(c => ({ id: c.dataset.filter, n: +c.querySelector('small').textContent.replace(/,/g, ''), on: c.getAttribute('aria-pressed') === 'true' }));
      return { view: S.view, chips, shown: document.querySelectorAll('#sdBody [data-line]').length, ...saved() };""")
    on = [c for c in (s1 or {}).get("chips", []) if c["on"]]
    check("supplier days that do not say where they are counted from opens Seed at Check, listing as many varieties as its row says", bool(s1) and s1["view"] == "seeds" and len(on) == 1 and on[0]["id"] == "open" and rows.get("starts", {}).get("n") == on[0]["n"] and s1["shown"] == on[0]["n"] and s1["key"] == key0, [s1, rows.get("starts")])

    # ══ Seed: what is on order is a choice of the list; no notice stands on the page; its head says what is short ══
    # A plan loaded from a backup file has no seed stock with it. Then one order is filed first, for a variety the plan sows
    # by the seed, and taken back at the end: the lines below read whatever is on order, and name none of it.
    start_key, undo0 = key0, 0
    if not js("return Object.values(A.stockNow()).some(x => x.onOrder > 0)"):
        if js("const r = LRFSeedLib.required(eng).rows.find(r => r.variety && r.unit === 'seeds' && r.toSow > 0); return !!r && !!A.editStock('An order, filed by the check', (lib, ctx) => LRFSeedLib.addLot(lib, { key: 'v:' + r.variety.id, unit: 'seeds', quantity: 100, status: 'ordered' }, ctx), r.variety.name)"):
            wait(900); undo0 = 1; key0 = js("return A.contentKey()")
    orders = js("return { stock: Object.values(A.stockNow()).filter(x => x.onOrder > 0).length, top: Math.round($('sdFilters').getBoundingClientRect().top) }")
    press('#sdFilters [data-filter="ordered"]', 700)
    o = js("""const c = document.querySelector('#sdFilters [aria-pressed="true"]'), rows = [...document.querySelectorAll('#sdBody [data-line]')];
      return { id: c ? c.dataset.filter : '', n: c ? +c.querySelector('small').textContent.replace(/,/g, '') : -1, shown: rows.length, ordered: rows.filter(r => /order/i.test(r.textContent)).length, top: Math.round($('sdFilters').getBoundingClientRect().top), ...saved() };""")
    check("On order lists what has seed on order and nothing else, and the choices keep their place on the page", o["id"] == "ordered" and o["n"] > 0 and o["shown"] == o["n"] and o["ordered"] == o["n"] and orders["stock"] >= o["n"] and o["top"] == orders["top"] and o["key"] == key0, [o, orders])
    shot("loose-seeds-on-order")
    panel = js("""const f = $('sdFigs'), all = $('sdReceiveAll'); return { open: !$('sdPanel').hidden, notices: document.querySelectorAll('.view-seeds .np-sd-stray, .view-seeds .np-sd-odd').length, figs: f ? f.textContent : '', bold: f && f.querySelector('b') ? f.querySelector('b').textContent : '',
      short: document.querySelector('#sdFilters [data-filter="short"] small').textContent, lines: f ? Math.round(f.getBoundingClientRect().height / parseFloat(getComputedStyle(f).lineHeight)) : 0, all: drawn(all) };""")
    check("with nothing picked no card is open and no notice stands on the page; its head says how many are short, the number in bold, on one line", not panel["open"] and panel["notices"] == 0 and panel["bold"] == panel["short"] and panel["figs"].startswith(panel["bold"] + " short") and panel["lines"] == 1, panel)
    check("the day the box comes has its one press there, over the list of what is on order", panel["all"], panel)
    if panel["all"] and press("#sdReceiveAll", 500):
        asked = js("const a = document.querySelector('dialog[open]'); return { title: a ? a.querySelector('h2').textContent : '', ...saved() }")
        shut()
        check("it asks before anything changes, and Escape leaves every order as it was", asked["title"] and asked["key"] == key0 and js("return saved()") == {"key": key0, "undo": undo0}, asked)
    else: check("it asks before anything changes, and Escape leaves every order as it was", False, "no button")

    # ══ seed no row can count: it needs the grower, so it is counted; the plan has none, so one is filed where no row can see it ══
    before = js("return { needs: LRFPanels.needsYou(LRFPanels.looseEnds()), keys: LRFPanels.looseEnds().map(r => r.key), text: $('settleBadge').textContent }")
    made = js("return !!A.editStock('A lot for a variety that is gone', (lib, ctx) => LRFSeedLib.addLot(lib, { key: 'v:a-variety-that-is-gone', unit: 'seeds', quantity: 500, status: 'usable' }, ctx), 'A variety that is gone')"); wait(700); settled()
    after = js("return { needs: LRFPanels.needsYou(LRFPanels.looseEnds()), rows: LRFPanels.looseEnds().filter(r => r.key === 'lots').map(r => [r.kind, r.n]), text: $('settleBadge').textContent, undo: S.undo.length }")
    check("a lot filed where no row can see it is one more thing that needs the grower: the count goes up by one", made and "lots" not in before["keys"] and after["rows"] == [["needs", 1]] and after["needs"] == before["needs"] + 1 and after["text"] == f"Loose ends{after['needs']:,}", [before, after])
    js("A.setView('seeds'); LRFSeeds.select(null);"); wait(700)
    quiet = js("return { open: !$('sdPanel').hidden, figs: !!$('sdFigs'), stray: !!document.querySelector('[data-hook=seeds-unlisted]') }")
    check("even then nothing opens by itself while nothing is picked: it is in the list, until it is opened from there", not quiet["open"] and not quiet["stray"] and quiet["figs"], quiet)
    js("A.setView('map')"); wait(300)
    lots = row("lots", 900) and js("const p = $('sdPanel'), box = $('sdUnlisted'); return { view: S.view, box: drawn(box), rows: box ? box.querySelectorAll('[data-lot]').length : 0, close: !!p.querySelector('[aria-label=\"Close\"]') };")
    check("its row is under what needs the grower, and opens Seed with the lot shown as the thing picked, with a way to close it", bool(lots) and lots["view"] == "seeds" and lots["box"] and lots["rows"] == 1 and lots["close"], lots)
    shot("loose-seeds-lots")
    open_list(); order = (js("return list()") or {}).get("order", []); page.keyboard.press("Escape"); wait(200)
    check("in the list it stands after the ground and before everything that can wait", "lots" in order and "#minute" in order and order.index("ground") < order.index("lots") < order.index("#minute"), order)
    # a lot whose variety record is wholly gone has nothing to be brought back or moved to: it can be removed, with Undo
    shut(); row("lots", 900)
    rm = js("const b = document.querySelector('#sdUnlisted [data-act=remove]'); return b ? { lots: A.inventoryNow().lots.filter(l => !l.deleted).length, undo: S.undo.length } : null")
    took = bool(rm) and press("#sdUnlisted [data-act=remove]", 900)
    gone = js("const t = $('toast'); return { needs: LRFPanels.needsYou(LRFPanels.looseEnds()), keys: LRFPanels.looseEnds().map(r => r.key), box: !!$('sdUnlisted'), figs: !!$('sdFigs'), said: t.classList.contains('show') ? t.querySelector('span').textContent : '', undoes: t.classList.contains('show') && !!t.querySelector('.toast-action') && t.querySelector('.toast-action').textContent === 'Undo', lots: A.inventoryNow().lots.filter(l => !l.deleted).length, kept: A.inventoryNow().lots.filter(l => l.deleted && l.key === 'v:a-variety-that-is-gone').length, undo: S.undo.length }")
    check("a lot whose variety record is wholly gone can be removed where it is shown. Pressed, the lot is off the stock and kept on record as removed, nothing asks after it, and the answer says so with Undo",
          bool(rm) and took and gone["lots"] == rm["lots"] - 1 and gone["kept"] == 1 and "lots" not in gone["keys"] and gone["needs"] == before["needs"] and not gone["box"] and gone["figs"] and "removed from stock" in gone["said"] and gone["undoes"] and gone["undo"] == rm["undo"] + 1, [rm, gone])
    press("#toast .toast-action", 900)
    put = js("return { needs: LRFPanels.needsYou(LRFPanels.looseEnds()), keys: LRFPanels.looseEnds().map(r => r.key), lots: A.inventoryNow().lots.filter(l => !l.deleted).length, undo: S.undo.length }")
    check("Undo puts the lot back, and it is counted again", bool(rm) and put["lots"] == rm["lots"] and "lots" in put["keys"] and put["needs"] == before["needs"] + 1 and put["undo"] == rm["undo"], put)

    shut(); js("A.undo()"); wait(900); settled()
    back = js("return { needs: LRFPanels.needsYou(LRFPanels.looseEnds()), keys: LRFPanels.looseEnds().map(r => r.key), text: $('settleBadge').textContent, box: !!$('sdUnlisted'), figs: !!$('sdFigs'), key: A.contentKey() }")
    check("undone, the count is what it was, and nothing is left open on Seed", back["needs"] == before["needs"] and "lots" not in back["keys"] and back["text"] == before["text"] and not back["box"] and back["figs"] and back["key"] == key0, back)

    # ══ the button is in the header only while something needs the grower ══
    # The ground is settled for a moment by taking out the later planting of every collision and every planting longer than its
    # bed, in one step, which is then undone. What can wait is still there: it does not hold the button in the header.
    js("A.setView('map'); A.select(null)"); wait(300)
    ids = js("const c = LRFRails.cleanup(eng); return [...new Set([...c.long.map(x => x.p.id), ...c.groups.map(g => g.late.id)])]")
    was_open = bool(open_list())   # the list is open when the last of it is settled: it goes with the button
    js("A.removePlantings(arg, 'The ground settled, by the check')", ids); wait(1200); settled()
    calm = js("const rows = LRFPanels.looseEnds(), b = $('settleBadge'); return { settle: LRFPanels.settleCount(), needs: LRFPanels.needsYou(rows), wait: rows.filter(r => r.kind === 'minute').length, hidden: b.hidden, drawn: drawn(b), left: !!$('looseList'), undo: S.undo.length }")
    js("$('settleBadge').click()"); wait(250)
    calm["list"] = js("return !!$('looseList')")
    js("A.undo()"); wait(1200); settled()
    stirred = js("const b = $('settleBadge'); return { text: b.textContent, drawn: drawn(b), key: A.contentKey() }")
    check("with the ground settled and nothing else that needs the grower, the button is not in the header, the list that was open has gone with it and none can be opened, though things can still wait; when something needs him again it is back with its count",
          len(ids) > 0 and was_open and calm["settle"] == 0 and calm["needs"] == 0 and calm["wait"] >= 3 and calm["hidden"] and not calm["drawn"] and not calm["left"] and not calm["list"] and stirred["drawn"] and stirred["text"] == before["text"] and stirred["key"] == key0, [len(ids), calm, stirred])

    # ══ the count is worked out when the page is at rest, once for a run of edits (#256) ══
    # An edit answers without it: nothing of the count is worked out inside the edit. It may be a moment behind; once the page is at
    # rest it is right, after an edit, an undo and a date step; and the list, opened at once after an edit, is worked out first.
    shut(); js("A.setView('map'); A.select(null)"); settled()
    lates = js("const c = LRFRails.cleanup(eng); return c.groups.map(g => g.late.id)")
    rest = js("""const seeds = LRFSeeds.loose; let asked = 0; LRFSeeds.loose = (...a) => { asked++; return seeds(...a); }; window.__looseAsked = () => asked; window.__looseBack = () => { LRFSeeds.loose = seeds; };
      const P = S.plan.plantings, ids = P.filter(p => p.bedId).slice(0, 5).map(p => p.id), u0 = S.undo.length; window.__looseUndo = () => { while (S.undo.length > u0) A.undo(); };
      for (const [i, id] of ids.entries()) A.updatePlanting(id, { note: 'at rest ' + i }, 'A note');
      return { edits: ids.length, inside: asked, undo: S.undo.length };""")
    run = {"rest": settled()}
    run["asked"] = js("return window.__looseAsked()")
    js("window.__looseUndo()"); settled()
    check("the count is not worked out inside an edit, and a run of five edits is counted once, when the page is at rest", rest["edits"] == 5 and rest["inside"] == 0 and run["rest"] and run["asked"] == 1, [rest, run])
    at = {"before": badge()}
    ground0 = js("return LRFPanels.settleCount()")
    at["edit"] = badge("A.removePlantings(arg, 'One collision settled, by the check')", lates[:1])
    at["undo"] = badge("A.undo()")
    at["date"] = badge("window.__day = S.date; const d = new Date(S.date); d.setDate(d.getDate() + 7); A.setDate(d)")
    js("A.setDate(window.__day)"); settled()
    check("at rest the button says what the plan says after an edit, an undo and a date step: fewer after a collision is settled, and the same again after Undo",
          len(lates) > 0 and all(v["rest"] and v["shown"] and v["said"] == v["needs"] for v in at.values()) and at["edit"]["said"] < at["before"]["said"] and at["undo"]["said"] == at["before"]["said"], at)
    quick = js("""A.removePlantings(arg, 'One collision settled, by the check'); $('settleBadge').click(); const r = document.querySelector('#looseList .np-end-line[data-loose="ground"] > span');
      const b = $('settleBadge');
      return { word: r ? r.textContent : '', ground: LRFPanels.settleCount(), said: +(b.querySelector('b') || {}).textContent.replace(/,/g, ''), needs: LRFPanels.needsYou(LRFPanels.looseEnds()) };""", lates[:1])
    page.keyboard.press("Escape"); js("A.undo(); window.__looseBack()"); settled()
    check("the list opened at once after an edit is worked out first, and the button with it: both count the plan as it is now, not as it was", quick["word"] == f"{quick['ground']:,}" and quick["ground"] < ground0 and quick["said"] == quick["needs"], [quick, ground0])

    # ══ on a phone, Loose ends is a line under More, counted on the bar, and opens as a sheet (#449, #1302) ══
    page.set_viewport_size({"width": 390, "height": 800}); wait(700)
    counted = js("return document.querySelector('#phoneBar [data-place=\"more\"]').dataset.pending")
    press('#phoneBar [data-place="more"]', 300)
    phone = js("""const b = document.querySelector('[data-hook="more-loose"]');
      return { phone: document.body.classList.contains('phone'), text: b.textContent, high: Math.round(b.getBoundingClientRect().height), side: document.documentElement.scrollWidth > innerWidth + 1, list: !!$('looseList') };""")
    check("on a phone what needs him is counted on More, and Loose ends is a line there that says the same, high enough for a thumb",
          phone["phone"] and before["text"] == f"Loose ends{counted}" and phone["text"].startswith(f"Loose ends{counted} need") and phone["high"] >= 48 and not phone["side"] and not phone["list"], [phone, counted])
    press('[data-hook="more-loose"]', 300)
    psheet = js("""const l = $('looseList'); if (!l) return null; const r = l.getBoundingClientRect(), keys = [...l.querySelectorAll('button')];
      return { left: Math.round(r.left), right: Math.round(innerWidth - r.right), bottom: Math.round(innerHeight - r.bottom), top: Math.round(r.top), side: l.scrollWidth > l.clientWidth,
        count: keys.length, low: Math.min(...keys.map(x => Math.round(x.getBoundingClientRect().height))), seeds: ['lots', 'starts'].filter(k => l.querySelector(`button[data-loose="${k}"]`)), told: [...l.querySelectorAll('div.np-end-line')].map(x => x.textContent) };""")
    check("pressing it brings the card up from below, as wide as the screen, with keys 48 high; what is mended on Seeds says so and has no key",
          bool(psheet) and psheet["left"] == psheet["right"] == psheet["bottom"] == 0 and psheet["top"] >= 48 and not psheet["side"] and psheet["count"] >= 5 and psheet["low"] >= 48 and not psheet["seeds"] and any("full planner" in t for t in psheet["told"]), psheet)
    shot("loose-phone-sheet")
    page.keyboard.press("Escape"); wait(250)
    pclose = js("return { open: !!$('looseList'), back: document.activeElement.dataset.hook }")
    check("Escape closes the phone sheet, and the keyboard is back on its line", not pclose["open"] and pclose["back"] == "more-loose", pclose)
    press('[data-hook="more-loose"]', 300); press('#looseList [data-loose="ground"]', 900)
    settles = js("return { phone: document.body.classList.contains('phone'), view: S.view, more: !$('morePage').hidden, card: !!document.querySelector('#mapPage .np-drawer:not([inert]) .lrf-card, #mapPage .np-details-card'), sel: !!S.sel }")
    check("ground booked twice opens on the phone's own Map, on the bed's card (#1392)", settles["phone"] and settles["view"] == "map" and not settles["more"] and settles["card"] and settles["sel"], settles)
    press('#phoneBar [data-place="more"]', 300); press('[data-hook="more-loose"]', 300)
    of_crops = js("""return ['differ', 'look', 'yields', 'guide'].find(k => document.querySelector(`#looseList [data-loose="${k}"]`))""")
    press(f'#looseList [data-loose="{of_crops}"]', 900)
    crops = js("return { phone: document.body.classList.contains('phone'), view: S.view, more: !$('morePage').hidden, list: !!$('looseList') }")
    check("a line about crops opens Crops, which a phone has", crops["phone"] and crops["view"] == "assume" and not crops["more"] and not crops["list"], [of_crops, crops])
    page.set_viewport_size({"width": WIDTH, "height": 900}); wait(700)

    # ══ a planting with no bed: the key is the answer ══
    # Plantings are sent off their beds as the grower does it, until two of them have an answer in the garden they left; every other kind is asked
    # of the planner's own rule. The ground booked twice is settled first, so that these are all that needs the grower.
    js("A.setView('map'); A.select(null)"); wait(300)
    base, key1 = js("return S.undo.length"), js("return A.contentKey()")
    js("A.removePlantings(arg, 'The ground settled, by the check')", ids)
    sent = js("""const out = [], beds = new Set(), offer = id => LRFSeries.openFor(S.engine, A.waitingOne(id), beds);
      for (const p of S.plan.plantings.slice().sort((a, b) => b.date.localeCompare(a.date))) {
        if (out.length === 2) break;
        const e = S.engine, r = e.calc(p); if (!r || !e.isSoilBed(r.b) || r.layout || r.physicalLength > r.cap) continue;
        if (!A.sendToWait(p.id)) continue;
        const h = offer(p.id);
        if (h && h.garden.id === r.g.id && h.bed.id !== r.b.id) { out.push({ id: p.id, date: p.date, from: r.b.id, ft: r.physicalLength, plants: r.plants, bed: h.bed.id }); beds.add(h.bed.id); }
        else A.undo({ quiet: true });
      }
      return out.sort((a, b) => a.date.localeCompare(b.date));""")
    settled(); mark = js("return S.undo.length")
    where = "const at = id => { const p = eng.planting(id), r = p && eng.calc(p); return p ? { id, date: p.date, bed: p.bedId, ft: r.physicalLength, plants: r.plants } : null; };"
    card = """const l = $('looseList'), rows = l ? [...l.querySelectorAll('.np-end')].map(x => ({ words: x.querySelector('b').textContent, small: (x.querySelector('small') || {}).textContent || '', given: x.dataset.hook === 'loose-given', keys: [...x.querySelectorAll('.np-key')].map(k => [k.textContent, k.dataset.look]) })) : [];
      const t = $('toast'), n = LRFPanels.needsYou(LRFPanels.looseEnds()), seen = { open: !!l, rows, note: l ? l.querySelector('header small').textContent : '', n, picked: S.sel, said: t.classList.contains('show'), key: A.contentKey(), waits: A.waiting().map(w => w.id), twice: LRFRails.cleanup(eng).groups.length };"""
    none = {"words": "", "small": "", "given": False, "keys": []}
    def look():
        seen = js(where + card + " return { ...seen, at: arg.map(at) }", [x["id"] for x in sent])
        return {**seen, "rows": seen["rows"] + [none] * (3 - len(seen["rows"]))}
    green = "#looseList .np-key[data-look=go]"
    js("$('toast').classList.remove('show')")
    open_list(); one = look()
    numbers = js("return arg.map(x => String(eng.bedOf(x.bed).bed))", sent)
    check("a planting with no bed names the open bed that takes it and how long that is, and its key is the answer; two that wait are never offered one bed",
          len(sent) == 2 and sent[0]["bed"] != sent[1]["bed"] and all(r["words"].endswith("has no bed") and f"{n} is open, " in r["small"] and r["small"].endswith(" ft") for r, n in zip(one["rows"], numbers))
          and [r["keys"] for r in one["rows"][:2]] == [[["Plant it there", "go"]], [["Plant it there", None]]] and one["n"] == 2, [sent, one])
    press(green, 700); settled(); two = look()
    first = sent[0] if sent else {}
    check("pressed, it stands in that bed whole, on its own day, with as many plants as before, on ground nothing else holds; nothing is picked, no message comes up and the card stays",
          bool(sent) and two["at"][0] == {k: first[k] for k in ("id", "date", "bed", "ft", "plants")} and first["id"] not in two["waits"] and two["twice"] == one["twice"] and two["open"] and not two["picked"] and not two["said"], [first, two])
    check("its row says where it is, with Undo in the key's place; one less needs the grower, and the next key is the green one",
          two["rows"][0]["given"] and two["rows"][0]["keys"] == [["Undo", "white"]] and numbers[0] in two["rows"][0]["words"] and two["rows"][1]["keys"] == [["Plant it there", "go"]] and two["n"] == one["n"] - 1 and two["note"].startswith("1 "), two)
    page.wait_for_timeout(600); press(green, 700); settled(); three = look()
    check("the last answer leaves the card open with its Undo, though nothing needs the grower", three["open"] and three["n"] == 0 and [r["given"] for r in three["rows"][:2]] == [True, False] and three["rows"][0]["keys"] == [["Undo", "white"]] and three["rows"][1]["keys"] == [], three)
    page.wait_for_timeout(600); press("#looseList [data-hook=loose-given] .np-key", 700); settled(); four = look()
    page.wait_for_timeout(600); press("#looseList [data-hook=loose-given] .np-key", 700); settled(); five = look()
    check("Undo takes the last answer back and then the one before it, and the plan is again the one before both", four["key"] == two["key"] and four["rows"][0]["given"] and five["key"] == one["key"] and not any(r["given"] for r in five["rows"]) and five["n"] == 2, [four, five])
    # the bed is taken after the card was drawn, before it is drawn again
    js("while (S.undo.length > arg) A.undo({ quiet: true })", mark); settled()
    if not js("return !!$('looseList')"): open_list()
    taken = js("const h = LRFSeries.openFor(eng, A.waitingOne(arg.id)), p = { ...h.p, id: 'taken-meanwhile', ft: Math.floor(h.r.physicalLength / 2) }; const ok = A.commit('Taken meanwhile', [{ before: null, after: p }]); document.querySelector('#looseList .np-key[data-look=go]').click(); return ok", first) if sent else False
    wait(700); settled(); late = look()
    check("a bed half taken since the card was drawn takes nothing: the planting still waits, and the card says what is true now", taken and first["id"] in late["waits"] and late["twice"] == one["twice"] and not any(r["given"] for r in late["rows"]) and numbers[0] + " is open, " not in late["rows"][0]["small"], [taken, late])
    shut(); js("A.undo({ quiet: true })"); settled()
    open_list(); press('#looseList [data-show="wait"]', 900)
    check("the words of its row open the plantings that wait, for another bed than the one named", js("return S.view === 'map' && !!document.querySelector('.np-map-list [data-waiting]') && !$('looseList')") and js("return A.contentKey()") == one["key"])
    page.keyboard.press("Escape"); wait(300)
    page.set_viewport_size({"width": 390, "height": 800}); wait(900)
    press('#phoneBar [data-place="more"]', 300); press('[data-hook="more-loose"]', 400)
    thumb = js("const k = document.querySelector('#looseList .np-key[data-look=go]'), l = $('looseList'); return k ? { said: k.textContent, wide: Math.round(l.clientWidth - k.getBoundingClientRect().width), high: Math.round(k.getBoundingClientRect().height), side: l.scrollWidth > l.clientWidth } : null")
    check("on a phone the key is as wide as the card and names the bed", bool(thumb) and thumb["said"].startswith("Plant it in ") and thumb["said"].endswith(" " + numbers[0]) and thumb["wide"] <= 40 and thumb["high"] >= 48 and not thumb["side"], thumb)
    shot("loose-phone-answer")
    page.keyboard.press("Escape"); page.set_viewport_size({"width": WIDTH, "height": 900}); wait(700)
    # what is not safe to answer in one press has no answer: the rule is asked of one planting, changed one thing at a time
    rule = js("""const w = A.waitingOne(arg.id), ask = change => { const h = LRFSeries.openFor(eng, { ...w, ...change }); return h ? h.bed.id : null; }, bed = eng.bedOf(arg.from), garden = eng.gardenOf(bed);
      const all = LRFSuccession.homes(eng, w), long = Math.max(...all.map(x => eng.capOf(x.bed)));
      return { as: ask({}), past: ask({ date: '2020-06-01' }), fewer: ask({ wait: { ...w.wait, plants: w.wait.plants / 2 } }), uncounted: ask({ wait: { ...w.wait, plants: undefined } }), nowhere: ask({ wait: {} }), longer: ask({ ft: long + 5 }), 
        types: (() => { const short = { ...w, ft: 5 }, homes = LRFSuccession.homes(eng, short).filter(x => eng.isSoilBed(x.bed)), same = homes.filter(x => x.garden.type === garden.type); return [homes.length > same.length, same.length > 0, LRFSeries.openFor(eng, short, new Set(same.map(x => x.bed.id)))]; })(),
        lengths: (() => { const whole = { ...w, ft: undefined }, homes = LRFSuccession.homes(eng, whole).filter(x => x.garden.type === garden.type), same = homes.filter(x => eng.capOf(x.bed) === eng.capOf(bed)); return [homes.length > same.length, LRFSeries.openFor(eng, whole, new Set(same.map(x => x.bed.id)))]; })(), back: (() => { const not = new Set(all.filter(x => x.bed.id !== arg.from).map(x => x.bed.id)); const h = LRFSeries.openFor(eng, w, not); return h ? h.bed.id : null; })() };""", first) if sent else {}
    check("no answer is offered for a day that is past, where the bed would take more plants than it had or its plants were never counted, one that says no bed it left, or one longer than any open bed", rule and rule["as"] == first["bed"] and not rule["past"] and not rule["fewer"] and not rule["uncounted"] and not rule["nowhere"] and not rule["longer"], rule)
    check("nor in another kind of ground than it left, nor a bed of another length for one that filled its own; the bed it was taken out of is named only when no other is open", rule and rule["types"] == [True, True, None] and rule["lengths"] == [True, None] and rule["back"] == first["from"], rule)
    pair = js("""const w = A.waitingOne(arg.id), had = S.plan.lrfNext.waiting; A.commit('Two alike, by the check', [{ kind: 'own', key: 'waiting', before: had, after: [w, { ...w, id: 'its-twin' }] }]);
      const at = LRFSeries.loose()[0].items(2).map(x => [!!x.answer, x.detail]); A.undo({ quiet: true }); return at;""", first) if sent else []
    check("two plantings alike in crop and day are never offered one bed", len(pair) == 2 and pair[0][0] and pair[0][1] != pair[1][1], pair)
    split = js("""const p = S.plan.plantings.find(x => { const r = eng.calc(x); return r && r.layout && r.layout.fraction < 1 && eng.isSoilBed(r.b); }); if (!p || !A.sendToWait(p.id)) return null;
      const w = A.waitingOne(p.id), out = { kept: w.wait.plants === eng.calc(p).plants, offer: !!LRFSeries.openFor(S.engine, w) }; A.undo({ quiet: true }); return out;""")
    check("a planting that shared its bed by rows keeps its count of plants when it is sent to wait, so one press never gives it a whole bed", split == {"kept": True, "offer": False}, split)
    js("while (S.undo.length > arg) A.undo({ quiet: true })", base); wait(900); settled()
    check("all of it undone, the plan is what it was", js("return A.contentKey()") == key1)

    # ══ two crops booked into one bed: the key puts the later one on the first day the ground is clear ══
    # The plantings longer than their bed are taken out first, and so is every later planting but two that have an answer, so that these two are named.
    js("A.setView('map'); A.select(null)"); wait(300)
    base = js("return S.undo.length")
    js("A.removePlantings(arg, 'Too long, taken out by the check')", js("return LRFRails.cleanup(eng).long.map(x => x.p.id)")); wait(600)
    js("""for (let i = 0; i < 40; i++) { const it = LRFPanels.settleItems(), keep = it.filter(x => x.answerOf()).map(x => x.planting).slice(0, 2), out = it.map(x => x.planting).filter(id => !keep.includes(id)); if (!out.length) break; A.removePlantings(out.slice(-1), 'By the check'); }"""); wait(900); settled()
    ground = """const figures = id => { const p = S.engine.planting(id), r = S.engine.calc(p), y = S.engine.yieldOf(p, r); return { date: p.date, plants: r.plants, picked: r.harvestDays, gives: Math.round(y.units * 100) / 100, warned: S.engine.dateWarnings(p, r).length }; };
      const shared = () => LRFRails.cleanup(S.engine).groups.map(g => ({ id: g.late.id, bed: String(g.bed.bed), clear: LRFEngine.d2s(LRFEngine.addDays(new Date(Math.max(...g.early.map(o => +o.through))), 1)), trays: !!g.r.sow }));
      const others = ids => JSON.stringify(S.plan.plantings.filter(p => !ids.includes(p.id)));"""
    two_ = js(ground + "return shared().map(x => ({ ...x, was: figures(x.id) }))"); ids2 = [x["id"] for x in two_]
    def ground_now():
        seen = js(card + ground + " return { ...seen, shared: shared().map(x => x.id), at: arg.map(figures), others: others(arg) }", ids2)
        return {**seen, "rows": seen["rows"] + [none] * (3 - len(seen["rows"]))}
    says = lambda iso: js("return LRFUI.day(LRFEngine.s2d(arg))", iso)
    js("$('toast').classList.remove('show')")
    open_list(); one = ground_now()
    verbs = [("Plant " if x["trays"] else "Sow ") + says(x["clear"]) for x in two_] + ["", ""]
    check("two crops booked into one bed: the row says who shares which bed, and its key is the first day the ground is clear, as a sowing or as plants set out",
          len(two_) == 2 and one["n"] == 2 and [r["keys"] for r in one["rows"][:2]] == [[[verbs[0], "go"]], [[verbs[1], None]]] and all("share" in r["words"] and r["words"].endswith(x["bed"]) for r, x in zip(one["rows"], two_)), [two_, one])
    press(green, 700); settled(); two = ground_now()
    check("pressed, the later one goes in on that day with as many plants, picked for as many days and giving as much, and nothing the planner warns of; no other planting moves and the bed is no longer shared",
          len(two_) == 2 and two["at"][0] == {**two_[0]["was"], "date": two_[0]["clear"], "warned": 0} and two["shared"] == ids2[1:] and two["others"] == one["others"] and two["at"][1] == one["at"][1], [two_, two["at"], two["shared"]])
    check("the row says the day it goes in now, with Undo in the key's place and no message beside it, and the next key is the green one",
          two["open"] and not two["said"] and not two["picked"] and two["rows"][0]["given"] and two["rows"][0]["words"].endswith("goes in " + says(two_[0]["clear"])) and two["rows"][0]["keys"] == [["Undo", "white"]] and two["rows"][1]["keys"] == [[verbs[1], "go"]] and two["n"] == 1, two)
    page.wait_for_timeout(600); press("#looseList [data-hook=loose-given] .np-key", 700); settled(); back = ground_now()
    check("Undo leaves the plan exactly as it was", back["key"] == one["key"] and back["n"] == 2 and not any(r["given"] for r in back["rows"]), back)
    # what is there now is picked for longer after the card was drawn, before it is drawn again
    moved = js("""const g = LRFRails.cleanup(S.engine).groups[0], e = g.early[0], k = document.querySelector('#looseList .np-key[data-look=go]'), key = A.contentKey();
      const ok = A.commit('Out later, by the check', [{ before: e.p, after: { ...e.p, turnover: S.engine.turnoverFor(e.p) + 1 } }], { unchecked: true }), at = A.contentKey(); if (k) k.click(); return { ok, at, changed: key !== at }""")
    wait(700); settled(); late = ground_now()
    check("where the bed is clear a day later than the key said when it was drawn, the press changes nothing, and the card then says the new day", moved["ok"] and moved["changed"] and late["key"] == moved["at"] and not any(r["given"] for r in late["rows"]) and (late["rows"][0]["keys"] or [["", None]])[0][0] not in ("", verbs[0]), [moved, late])
    shut(); js("A.undo({ quiet: true })"); settled()
    open_list(); press('#looseList [data-show="ground"]', 900)
    check("the words of the row open the bed's card with every way to settle it, and change nothing", js("return LRFCard.walking() && document.querySelectorAll('[data-hook=card-settle-mend]').length > 1") and js("return A.contentKey()") == one["key"])
    page.keyboard.press("Escape"); wait(300)
    page.set_viewport_size({"width": 390, "height": 800}); wait(900)
    press('#phoneBar [data-place="more"]', 300); press('[data-hook="more-loose"]', 400)
    thumb = js("const k = document.querySelector('#looseList .np-key[data-look=go]'), l = $('looseList'); return k ? { said: k.textContent, wide: Math.round(l.clientWidth - k.getBoundingClientRect().width), high: Math.round(k.getBoundingClientRect().height), side: l.scrollWidth > l.clientWidth } : null")
    check("on a phone the key is as wide as the card and names the crop with the day", bool(thumb) and thumb["said"].split(" ")[0] == verbs[0].split(" ")[0] and " the " in thumb["said"] and thumb["said"].endswith(says(two_[0]["clear"])) and thumb["wide"] <= 40 and thumb["high"] >= 48 and not thumb["side"], thumb)
    shot("loose-phone-ground")
    page.keyboard.press("Escape"); page.set_viewport_size({"width": WIDTH, "height": 900}); wait(700)
    # what is not a matter of a few days alone has no answer: one thing is changed at a time, looked at, and taken back
    no = js(ground + """const [a] = shared(), E = LRFEngine, ask = today => { const x = LRFPanels.settleItems().find(y => y.planting === a.id); return x ? !!x.answerOf(today) : 'not listed'; };
      const g = () => LRFRails.cleanup(S.engine).groups.find(x => x.late.id === a.id), has = id => g().options.some(o => o.id === id);
      const tried = (edits, look = () => ask()) => { const n = S.undo.length; if (!A.commit('Tried by the check', edits, { unchecked: true })) return 'refused'; const out = look(); while (S.undo.length > n) A.undo({ quiet: true }); return out; };
      const { late, r, early, bed } = g(), one = early[0].p, o = g().options.find(x => x.id === 'later'), last = E.d2s(r.last), clear = E.d2s(o.date);
      const next = { ...late, id: 'the-next-crop', date: E.d2s(E.addDays(E.s2d(E.d2s(S.engine.occupancyThrough(late, r))), 1)) };
      return { as: ask(), listed: has('later'), past: ask(`${A.planYear() + 1}-01-01`), recorded: [{ done: { field: late.date } }, { workflow: { seedUse: [{ quantity: 1 }] } }].map(x => tried([{ before: late, after: { ...late, ...x } }])),
        fewer: tried([{ before: late, after: { ...late, harvestEnd: last } }], () => [has('later'), ask()]),
        pushes: tried([{ before: null, after: next }], () => [g().options.find(x => x.id === 'later').also.length, ask()]),
        sameTime: tried([{ before: late, after: { ...late, date: one.date } }], () => { const x = LRFPanels.settleItems().filter(y => [late.id, one.id].includes(y.planting)); return [x.length, x.some(y => !!y.answerOf())]; }),
        // beans after lettuce in an empty field bed, a week later at a time: answered in summer, and not once frost would meet them on their new day
        frost: (() => { const free = S.plan.beds.find(b => S.engine.isSoilBed(b) && b.active !== false && S.engine.gardenOf(b).type === 'field' && !S.engine.plantingsIn(b.id).length), Y = A.planYear(), said = [];
          for (let week = 0; week < 16; week++) {
            const end = E.addDays(E.s2d(`${Y}-07-10`), 7 * week), first = { id: 'there-first', cropId: 'lettuce_head', bedId: free.id, date: `${Y}-05-20`, harvestMode: 'window', harvestEnd: E.d2s(end) }, beans = { id: 'the-beans', cropId: 'bean_bush', bedId: free.id, date: E.d2s(E.addDays(end, -3)) };
            said.push(tried([{ before: null, after: first }, { before: null, after: beans }], () => { const x = LRFRails.cleanup(S.engine).groups.find(y => y.late.id === beans.id), way = x && x.options.find(y => y.id === 'later'), p = way && way.ops[0].after, now = p && S.engine.evaluate(p); return now ? [!!(now.frostCut || S.engine.dateWarnings(p, now).length), !!LRFPanels.settleItems().find(y => y.planting === beans.id).answerOf()] : null; }));
          }
          return said; })() };""")
    check("no answer where the sowing day is past, where anything is recorded on it, where it would be picked for fewer days, where another planting would have to move too, where both were booked for the same time, or where frost takes it: the key then opens the bed's card",
          no["as"] is True and no["listed"] and no["past"] is False and no["recorded"] == [False, False] and no["fewer"] == [True, False] and no["pushes"][0] > 0 and no["pushes"][1] is False and no["sameTime"] == [1, False] and [False, True] in no["frost"] and [True, False] in no["frost"] and [True, True] not in no["frost"], no)
    js("while (S.undo.length > arg) A.undo({ quiet: true })", base); wait(900); settled()
    check("all of that undone too, the plan is what it was", js("return A.contentKey()") == key1)

    # ══ a price to confirm: a yes is the answer, one crop at a time ══
    prices = """const C = LRFCropView.crops(), ticked = id => eng.harvestFor(id).looked, q = () => (LRFPanels.looseEnds().find(r => r.key === 'prices') || {}).question || null;
      const plain = m => !m.lines.length && !m.units.some(u => u.thing) && S.plan.plantings.every(p => p.cropId !== m.id || (eng.priceOf(p, m.c, eng.variety(p.varietyId)) === m.hc.price.value && eng.unitOf(m.c, eng.variety(p.varietyId)) === m.hc.unit.value));
      const marks = change => { const a = S.plan.assumptions, next = structuredClone(a || {}); change(next); return [{ kind: 'assume', before: a, after: next }]; };
      const besides = id => { const a = structuredClone(S.plan.assumptions || {}); delete ((a.sell || {})[id] || {}).looked; if (a.sell && a.sell[id] && !Object.keys(a.sell[id]).length) delete a.sell[id]; if (a.sell && !Object.keys(a.sell).length) delete a.sell; return JSON.stringify([a, S.plan.plantings, S.plan.crops, S.plan.varieties, S.plan.settings]); };"""
    pkey = '#looseList .np-key[data-loose="prices"]:not([data-look=white])'
    js("A.setView('map'); A.select(null)"); wait(300); settled()
    # a price of each kind is left to confirm: every tick is taken off first, so that what is asked is known
    base = js("return S.undo.length")
    js(prices + "return A.commit('Ticks off, by the check', marks(a => { for (const x of Object.values(a.sell || {})) delete x.looked; }), { unchecked: true })"); wait(500); settled()
    ask3 = js(prices + "const L = C.open.filter(plain).slice(0, 3); return { n: C.open.length, first: L.map(m => ({ id: m.id, name: LRFUI.cropName(m.c.name), value: '$' + m.hc.price.value.toFixed(2), unit: m.hc.unit.value })), worth: C.worth, was: L.map(m => besides(m.id)), year: C.year }")
    said_ = lambda x: f"{x['value']} {'each' if x['unit'] == 'each' else 'a ' + x['unit']}"
    def prices_now():
        return js(prices + card + """ const at = [...document.querySelectorAll('#looseList h3, #looseList .np-end')], h3 = at.findIndex(x => x.tagName === 'H3'), k = document.querySelector(arg[0]), row = k && k.closest('.np-end'), g = document.querySelector('#looseList [data-hook=loose-given]');
          return { ...seen, asks: row ? { words: row.querySelector('b').textContent, small: row.querySelector('small').textContent, key: k.textContent, look: k.dataset.look || '', below: at.indexOf(row) > h3 } : null,
            gave: g ? { words: g.querySelector('b').textContent, small: g.querySelector('small').textContent, below: at.indexOf(g) > h3 && at.indexOf(g) < at.indexOf(row) } : null, ticks: arg[1].map(ticked), worth: C.worth, left: C.open.length, was: arg[1].map(besides), undo: S.undo.length }""", [pkey, [x["id"] for x in ask3["first"]]])
    js("$('toast').classList.remove('show')"); open_list(); p0 = prices_now(); A3 = ask3["first"]
    check("a price to confirm is asked as one question, for the crop that brings most: its price and unit, how many wait, and a yes with the figure, which is never the green key; it is not counted as needing anyone",
          len(A3) == 3 and bool(p0["asks"]) and p0["asks"] == {"words": f"{A3[0]['name']}, {said_(A3[0])}?", "small": f"{ask3['n']} prices to confirm", "key": f"Yes, {A3[0]['value']}", "look": "", "below": True} and p0["n"] == js("return LRFPanels.needsYou(LRFPanels.looseEnds(false))"), [ask3, p0])
    press(pkey, 700); settled(); p1 = prices_now()
    check("yes ticks that crop for the year, and no price, planting or season's worth changes; the row says so with Undo under what can wait, no message comes, and the next crop is asked",
          p1["ticks"] == [ask3["year"], None, None] and p1["was"][0] == ask3["was"][0] and p1["worth"] == ask3["worth"] and p1["left"] == ask3["n"] - 1 and p1["undo"] == p0["undo"] + 1 and not p1["said"]
          and p1["gave"] == {"words": f"{A3[0]['name']}, {said_(A3[0])}", "small": f"Confirmed for {ask3['year']}", "below": True} and bool(p1["asks"]) and p1["asks"]["words"].startswith(A3[1]["name"]), p1)
    page.wait_for_timeout(600)
    # the second press of a slow double click comes when the card is drawn again, with the next question where this one stood
    spot = page.locator(pkey).first.bounding_box() if page.locator(pkey).count() else None
    if spot:
        page.mouse.move(spot["x"] + spot["width"] / 2, spot["y"] + spot["height"] / 2)
        for nth in (1, 2): page.mouse.down(click_count=nth); page.mouse.up(click_count=nth); settled()
    wait(900); settled(); p2 = prices_now()
    check("a double click says yes to one price, not to the next one that takes its place", p2["ticks"] == [ask3["year"], ask3["year"], None] and p2["left"] == ask3["n"] - 2, p2)
    page.wait_for_timeout(600)
    for _ in range(2): press("#looseList [data-hook=loose-given] .np-key", 700); settled(); page.wait_for_timeout(600)
    p3 = prices_now()
    check("each Undo takes its own tick back, and the plan is what it was", p3["key"] == p0["key"] and p3["asks"] == p0["asks"] and p3["gave"] is None, p3)
    # the price is changed after the card was drawn, before it is drawn again
    late = js(prices + """const k = document.querySelector(arg[0]), ok = A.commit('Another price, by the check', marks(a => { a.sell = a.sell || {}; a.sell[arg[1]] = { ...(a.sell[arg[1]] || {}), price: 99, looked: 0 }; }), { unchecked: true }), at = A.contentKey(); if (k) k.click(); return { ok, at }""", [pkey, A3[0]["id"]] if A3 else ["", ""])
    wait(700); settled(); p4 = prices_now()
    check("where the price has changed since the key said it, yes confirms nothing, and the card then asks with the new one", late["ok"] and p4["key"] == late["at"] and p4["gave"] is None and bool(p4["asks"]) and "$99.00" in p4["asks"]["words"], [late, p4])
    shut(); js("A.undo({ quiet: true })"); settled()
    open_list(); press('#looseList [data-show="prices"]', 900)
    at_ = js("return { view: S.view, show: LRFCropView.state.show, cur: LRFCropView.state.cur, key: A.contentKey() }")
    check("the words of the question open Crops at the prices to confirm, with that crop open, and change nothing", bool(A3) and at_ == {"view": "assume", "show": "ask", "cur": A3[0]["id"], "key": p0["key"]}, at_)
    # a price typed on Crops and not saved is not in the question: there is no yes until it is
    box_ = page.locator(f'#cdSheet input.np-cr-f[data-key$="|{A3[0]["id"]}|price"]') if A3 else None
    if box_ and box_.count(): box_.first.fill("7"); box_.first.press("Tab")
    wait(700); open_list(); press(pkey, 600)
    held = js(prices + "const x = q(); return x && { key: x.go || '', yes: !!x.answer, asks: !!document.querySelector('#cdLeave[open]'), same: A.contentKey() === arg }", p0["key"])
    press('#cdLeave [data-hook="cd-leave-go"]', 600)
    js("A.setView('map'); document.querySelectorAll('dialog[open]').forEach(d => d.remove())"); wait(400)
    other = js(prices + """const [m, next] = C.open.filter(plain), p = S.plan.plantings.find(x => x.cropId === m.id && x.varietyId), first = () => { const x = LRFCropView.loose().find(r => r.key === 'prices').question; return [x.crop, !!x.answer]; };
      const tried = ops => { const n = S.undo.length; if (!A.commit('Tried by the check', ops, { unchecked: true })) return 'refused'; const out = first(); while (S.undo.length > n) A.undo({ quiet: true }); return out; };
      const sell = change => marks(a => { a.sell = a.sell || {}; a.sell[m.id] = { ...(a.sell[m.id] || {}), ...change }; });
      return { m: m.id, next: next.id, as: first(), planting: tried([{ before: p, after: { ...p, price: 41 } }]), variety: tried(marks(a => { a.sellV = { ...(a.sellV || {}), [p.varietyId]: { price: 41 } }; })),
        product: tried(sell({ things: { t1: { name: 'Seconds', unit: 'lb', price: 1, from: 'harvest', share: 10, weighs: 1 } } })) };""")
    check("no yes where the crop has another price the question doesn't say: a planting's own, a variety's, or that of another product; the next crop is asked instead, and with a price typed on Crops and not saved there is no yes, and the key asks to save it first",
          other["as"] == [other["m"], True] and all(other[k] == [other["next"], True] for k in ("planting", "variety", "product")) and held == {"key": "Look", "yes": False, "asks": True, "same": True}, [other, held])
    page.set_viewport_size({"width": 390, "height": 800}); wait(900)
    press('#phoneBar [data-place="more"]', 300); press('[data-hook="more-loose"]', 400)
    thumb = js("const k = document.querySelector(arg), l = $('looseList'); if (k) k.scrollIntoView({ block: 'center' }); return k ? { said: k.textContent, wide: Math.round(l.clientWidth - k.getBoundingClientRect().width), high: Math.round(k.getBoundingClientRect().height), side: l.scrollWidth > l.clientWidth } : null", pkey)
    check("on a phone its key is as wide as the card and says the figure", bool(thumb) and thumb["said"] == f"Yes, {A3[0]['value']}" and thumb["wide"] <= 40 and thumb["high"] >= 48 and not thumb["side"], thumb)
    shot("loose-phone-price")
    page.keyboard.press("Escape"); page.set_viewport_size({"width": WIDTH, "height": 900}); wait(700)
    js("while (S.undo.length > arg) A.undo({ quiet: true })", base); wait(900); settled()
    check("the ticks put back, the plan is what it was", js("return A.contentKey()") == key1)

    if undo0: js("A.undo()"); wait(700)
    js("A.select(null); A.setView('map')"); wait(400)
    end = js("return saved()")
    check("after all of it the plan is the one the check started from", end["key"] == start_key, end)
    # ══ a plan opened from a backup: at rest the button says what the opened plan says (#256) ══
    if backup:
        less = badge("A.removePlantings(arg, 'One collision settled, by the check')", lates[:1])
        n1 = js("return S.plan.plantings.length")
        page.set_input_files("#importFile", backup); wait(400)
        replace = page.locator("dialog[open] .btn.danger, dialog[open] .btn.primary")
        if replace.count(): replace.first.click()
        page.wait_for_function(f"!document.querySelector('dialog[open]') && LRFApp.state.plan.plantings.length !== {n1}", timeout=60000)
        opened = badge()
        check("after a plan is opened from a backup, at rest the button says what that plan says", opened["rest"] and opened["shown"] and opened["said"] == opened["needs"] and opened["said"] > less["said"], [less, opened])
    else: check("after a plan is opened from a backup, at rest the button says what that plan says", False, "no backup file was given")
    check("the page raised no error", not errors, errors[:4])
    browser.close()
finish()
