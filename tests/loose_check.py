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
       # what the page says in the list that is open: its kinds in order, and each row with how many lines its two texts take
       "const list = () => { const l = $('looseList'); if (!l) return null; const r = l.getBoundingClientRect(), lines = el => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));"
       " return { kinds: [...l.querySelectorAll('.loose-kind')].map(k => k.dataset.kind), order: [...l.children].map(c => c.classList.contains('loose-kind') ? '#' + c.dataset.kind : c.dataset.loose),"
       " rows: [...l.querySelectorAll('.loose-row')].map(b => ({ key: b.dataset.loose, name: b.querySelector('.row-name').textContent, detail: b.querySelector('.row-detail').textContent, word: b.querySelector('.row-word').textContent.replace('›', '').trim(), lines: [lines(b.querySelector('.row-name')), lines(b.querySelector('.row-detail'))] })),"
       " inside: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= $('settleBadge').getBoundingClientRect().bottom && r.bottom <= innerHeight + 1, under: Math.abs(r.right - $('settleBadge').getBoundingClientRect().right) <= 16 || r.left <= 13 }; };")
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
        """Open the list and press one of its rows. False when the row is not there."""
        open_list()
        return press(f'#looseList [data-loose="{key}"]', ms)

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
    want = js("return LRFPanels.looseEnds().map(r => ({ key: r.key, kind: r.kind, word: r.word }))")
    check("a click opens one list under the button, inside the window, and the button says it is open", bool(lst) and lst["inside"] and lst["under"] and js("return $('settleBadge').getAttribute('aria-expanded')") == "true", lst)
    check("it is in two kinds, what needs the grower first, and every loose end of the plan is a row under its own kind",
          lst.get("kinds") == ["needs", "minute"] and lst.get("order") == ["#needs"] + [w["key"] for w in want if w["kind"] == "needs"] + ["#minute"] + [w["key"] for w in want if w["kind"] == "minute"], [lst.get("order"), want])
    check("each row is a name over one line saying where it is mended, with its count at the right; no name or line is wrapped", len(rows) == len(want) and all(r["lines"] == [1, 1] and r["detail"].startswith("On ") and rows[w["key"]]["word"] == w["word"] for r, w in zip(lst.get("rows", []), want)), lst.get("rows"))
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
    check("its row counts the figures kept on plantings", rows.get("differ", {}).get("word") == f"{n:,} figure{'' if n == 1 else 's'}", [rows.get("differ"), n])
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
        check(f"the row “{key}” counts its crops and opens Crops at Check, where each says what it wants, and changes nothing", bool(g) and g["view"] == "assume" and g["show"] == "check" and g["crops"] >= want_n and rows.get(key, {}).get("word") == f"{want_n} crop{'' if want_n == 1 else 's'}" and g["key"] == key0 and g["undo"] == 0, [g, rows.get(key), want_n])

    js("A.setView('map')"); wait(300)
    s1 = row("starts", 900) and js("""const chips = [...document.querySelectorAll('#sdFilters .chip')].map(c => ({ label: c.firstChild.textContent, n: +c.querySelector('small').textContent, on: c.getAttribute('aria-pressed') === 'true' }));
      return { view: S.view, chips, shown: document.querySelectorAll('#sdBody .sd-var').length, ...saved() };""")
    on = [c for c in (s1 or {}).get("chips", []) if c["on"]]
    check("supplier days that do not say where they are counted from opens Seeds with that filter pressed, listing as many varieties as its row says", bool(s1) and s1["view"] == "seeds" and len(on) == 1 and on[0]["label"] == "Days counted from: not said" and rows.get("starts", {}).get("word") == f"{on[0]['n']} variet{'y' if on[0]['n'] == 1 else 'ies'}" and s1["shown"] == on[0]["n"] and s1["key"] == key0, [s1, rows.get("starts")])

    # ══ Seeds: seed on order is a filter; no notice stands in the panel; one line of figures ══
    # A plan loaded from a backup file has no seed stock with it. Then one order is filed first, for a variety the plan sows
    # by the seed, and taken back at the end: the lines below read whatever is on order, and name none of it.
    start_key, undo0 = key0, 0
    if not js("return Object.values(A.stockNow()).some(x => x.onOrder > 0)"):
        if js("const r = LRFSeedLib.required(eng).rows.find(r => r.variety && r.unit === 'seeds' && r.toSow > 0); return !!r && !!A.editStock('An order, filed by the check', (lib, ctx) => LRFSeedLib.addLot(lib, { key: 'v:' + r.variety.id, unit: 'seeds', quantity: 100, status: 'ordered' }, ctx), r.variety.name)"):
            wait(900); undo0 = 1; key0 = js("return A.contentKey()")
    labels = [c["label"] for c in (s1 or {}).get("chips", [])]
    orders = js("return { stock: Object.values(A.stockNow()).filter(x => x.onOrder > 0).length, top: Math.round($('sdScroll').getBoundingClientRect().top) }")
    check("seed on order is a filter of the Seeds list, beside “Short of seed or plant material”", "On order" in labels and "Short of seed or plant material" in labels and labels.index("On order") == labels.index("Short of seed or plant material") + 1, labels)
    press("#sdFilters .chip:has-text('On order')", 700)
    o = js("""const c = [...document.querySelectorAll('#sdFilters .chip')].find(c => c.getAttribute('aria-pressed') === 'true'), rows = [...document.querySelectorAll('#sdBody .sd-var')];
      return { label: c ? c.firstChild.textContent : '', n: c ? +c.querySelector('small').textContent : -1, shown: rows.length, ordered: rows.filter(r => /ordered/.test(r.textContent)).length, top: Math.round($('sdScroll').getBoundingClientRect().top), ...saved() };""")
    check("pressed, it lists the varieties with seed on order and no others, and the list keeps its place on the page", o["label"] == "On order" and o["n"] > 0 and o["shown"] == o["n"] and o["ordered"] == o["n"] and orders["stock"] >= o["n"] and o["top"] == orders["top"] and o["key"] == key0, [o, orders])
    shot("loose-seeds-on-order")
    panel = js("""const p = $('sdPanel'), f = $('sdFigs'), all = $('sdReceiveAll'); return { sel: !!p.querySelector('.close'), notices: p.querySelectorAll('.sd-task, .sd-stray, .sd-stats, .sd-stat').length, figs: f ? [...f.querySelectorAll('span')].map(s => s.textContent) : [], bold: f ? f.querySelectorAll('b').length : 0,
      lines: f ? [...f.querySelectorAll('span')].map(s => Math.round(s.getBoundingClientRect().height / parseFloat(getComputedStyle(s).lineHeight))) : [], all: all ? { text: all.textContent, button: all.classList.contains('btn') && !all.classList.contains('primary'), bg: getComputedStyle(all.parentElement).backgroundColor } : null };""")
    # plants bought in (N2) add their own figure after the seeds to sow, where the plan has any
    plants = 1 if any(f.endswith(" plants to buy") for f in panel["figs"]) else 0
    check("with nothing picked the Seeds panel holds no notice and no tiles: its figures in words (varieties and planted, seeds to sow, short of seed, on order), each number in bold, none wrapped", not panel["sel"] and panel["notices"] == 0 and len(panel["figs"]) == 4 + plants and panel["bold"] == 5 + plants and any(f.endswith(" short of seed") for f in panel["figs"]) and panel["figs"][-1] == f"{o['n']} on order" and (not plants or panel["figs"][2].endswith(" plants to buy")) and panel["lines"] == [1] * (4 + plants), panel)
    check("the day the box comes still has its one press there, as a plain button: “All orders arrived…” asks before anything changes", bool(panel["all"]) and panel["all"]["text"] == "All orders arrived…" and panel["all"]["button"], panel)
    if panel["all"] and press("#sdReceiveAll", 500):
        asked = js("const a = document.querySelector('dialog[open]'); return { title: a ? a.querySelector('h2').textContent : '', ...saved() }")
        shut()
        check("it asks “Mark every order as arrived?”, and Escape leaves every order as it was", asked["title"] == "Mark every order as arrived?" and asked["key"] == key0 and js("return saved()") == {"key": key0, "undo": undo0}, asked)
    else: check("it asks “Mark every order as arrived?”, and Escape leaves every order as it was", False, "no button")

    # ══ seed no row can count: it needs the grower, so it is counted; the plan has none, so one is filed where no row can see it ══
    before = js("return { needs: LRFPanels.needsYou(LRFPanels.looseEnds()), keys: LRFPanels.looseEnds().map(r => r.key), text: $('settleBadge').textContent }")
    made = js("return !!A.editStock('A lot for a variety that is gone', (lib, ctx) => LRFSeedLib.addLot(lib, { key: 'v:a-variety-that-is-gone', unit: 'seeds', quantity: 500, status: 'usable' }, ctx), 'A variety that is gone')"); wait(700); settled()
    after = js("return { needs: LRFPanels.needsYou(LRFPanels.looseEnds()), rows: LRFPanels.looseEnds().filter(r => r.key === 'lots').map(r => [r.kind, r.word, r.n]), text: $('settleBadge').textContent, undo: S.undo.length }")
    check("a lot filed where no row can see it is one more thing that needs the grower: the count goes up by one", made and "lots" not in before["keys"] and after["rows"] == [["needs", "1 lot", 1]] and after["needs"] == before["needs"] + 1 and after["text"] == f"Loose ends{after['needs']:,}", [before, after])
    js("A.setView('seeds'); LRFSeeds.select(null);"); wait(700)
    quiet = js("const p = $('sdPanel'); return { notices: p.querySelectorAll('.sd-stray, .sd-task').length, figs: !!$('sdFigs') }")
    check("even then no notice stands in the Seeds panel while nothing is picked: it is in the list, until it is opened from there", quiet["notices"] == 0 and quiet["figs"], quiet)
    js("A.setView('map')"); wait(300)
    lots = row("lots", 900) and js("""const p = $('sdPanel'), box = $('sdUnlisted'); return { view: S.view, order: (list() || {}).order, box: drawn(box), head: (p.querySelector('h2') || {}).textContent, said: box ? box.querySelector('b').textContent : '', rows: box ? box.querySelectorAll('.sd-strayrow').length : 0, close: !!p.querySelector('.close'), tint: box ? getComputedStyle(box).backgroundColor : '' };""")
    check("its row is under what needs the grower, and opens Seeds with the lot shown in the panel as the thing picked, with a way to close it and no coloured panel", bool(lots) and lots["view"] == "seeds" and lots["box"] and lots["head"] == "Seed no row can count" and lots["said"].startswith("1 lot is not counted") and lots["rows"] == 1 and lots["close"] and lots["tint"] in ("rgba(0, 0, 0, 0)", "transparent"), lots)
    shot("loose-seeds-lots")
    open_list(); order = (js("return list()") or {}).get("order", []); page.keyboard.press("Escape"); wait(200)
    check("in the list it stands after the ground and before everything that can wait", "lots" in order and "#minute" in order and order.index("lots") < order.index("#minute") and order.index("lots") > order.index("#needs"), order)
    # a lot whose variety record is wholly gone has nothing to be brought back or moved to: it can be removed, with Undo
    shut(); row("lots", 900)
    rm = js("const b = $('sdUnlisted') && $('sdUnlisted').querySelector('.sd-strayrow [data-act=remove]'); return b ? { text: b.textContent, button: b.classList.contains('btn') && !b.classList.contains('primary') && !b.classList.contains('link'), high: Math.round(b.getBoundingClientRect().height), lots: A.inventoryNow().lots.filter(l => !l.deleted).length, undo: S.undo.length } : null")
    took = bool(rm) and press("#sdUnlisted .sd-strayrow [data-act=remove]", 900)
    gone = js("const t = $('toast'); return { needs: LRFPanels.needsYou(LRFPanels.looseEnds()), keys: LRFPanels.looseEnds().map(r => r.key), box: !!$('sdUnlisted'), figs: !!$('sdFigs'), said: t.classList.contains('show') ? t.querySelector('span').textContent : '', undoes: t.classList.contains('show') && !!t.querySelector('.toast-action') && t.querySelector('.toast-action').textContent === 'Undo', lots: A.inventoryNow().lots.filter(l => !l.deleted).length, kept: A.inventoryNow().lots.filter(l => l.deleted && l.key === 'v:a-variety-that-is-gone').length, undo: S.undo.length }")
    check("a lot whose variety record is wholly gone has its fix where it is shown: “Remove this lot”, a bounded button. Pressed, the lot is off the stock and kept on record as removed, nothing asks after it, and the answer says so with Undo",
          bool(rm) and rm["text"] == "Remove this lot" and rm["button"] and rm["high"] == 28 and took and gone["lots"] == rm["lots"] - 1 and gone["kept"] == 1 and "lots" not in gone["keys"] and gone["needs"] == before["needs"] and not gone["box"] and gone["figs"] and "removed from stock" in gone["said"] and gone["undoes"] and gone["undo"] == rm["undo"] + 1, [rm, gone])
    press("#toast .toast-action", 900)
    put = js("return { needs: LRFPanels.needsYou(LRFPanels.looseEnds()), keys: LRFPanels.looseEnds().map(r => r.key), lots: A.inventoryNow().lots.filter(l => !l.deleted).length, undo: S.undo.length }")
    check("Undo puts the lot back, and it is counted again", bool(rm) and put["lots"] == rm["lots"] and "lots" in put["keys"] and put["needs"] == before["needs"] + 1 and put["undo"] == rm["undo"], put)

    shut(); js("A.undo()"); wait(900); settled()
    back = js("return { needs: LRFPanels.needsYou(LRFPanels.looseEnds()), keys: LRFPanels.looseEnds().map(r => r.key), text: $('settleBadge').textContent, box: !!$('sdUnlisted'), figs: !!$('sdFigs'), key: A.contentKey() }")
    check("undone, the count is what it was, and the Seeds panel is back to its line of figures", back["needs"] == before["needs"] and "lots" not in back["keys"] and back["text"] == before["text"] and not back["box"] and back["figs"] and back["key"] == key0, back)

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
    quick = js("""A.removePlantings(arg, 'One collision settled, by the check'); $('settleBadge').click(); const r = document.querySelector('#looseList [data-loose="ground"] .row-word');
      const b = $('settleBadge');
      return { word: r ? r.textContent.replace('›', '').trim() : '', ground: LRFPanels.settleCount(), said: +(b.querySelector('b') || {}).textContent.replace(/,/g, ''), needs: LRFPanels.needsYou(LRFPanels.looseEnds()) };""", lates[:1])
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
    psheet = js("""const l = $('looseList'); if (!l) return null; const r = l.getBoundingClientRect(), rows = [...l.querySelectorAll('.loose-row')];
      return { sheet: l.classList.contains('loose-sheet'), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom),
        inView: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1,
        wide: r.width >= innerWidth - 24, count: rows.length, minRow: Math.min(...rows.map(x => Math.round(x.getBoundingClientRect().height))) };""")
    check("pressing it opens the list as a sheet inside the screen with 44 px rows",
          bool(psheet) and psheet["sheet"] and psheet["inView"] and psheet["wide"] and psheet["count"] >= 5 and psheet["minRow"] >= 44, psheet)
    page_of = js("""return ['lots', 'starts'].find(k => document.querySelector(`#looseList [data-loose="${k}"]`)) || ''""")
    if page_of:
        press(f'#looseList [data-loose="{page_of}"]', 250)
        pdesk = js(f"""const n = document.querySelector('#looseList [data-loose-note="{page_of}"]'), b = document.querySelector('#looseList [data-loose="{page_of}"]');
          return {{ open: !!$('looseList'), view: S.view, note: n ? n.textContent : '', expanded: b ? b.getAttribute('aria-expanded') : '', ...saved() }};""")
        check("pressing a desktop-page row on a phone keeps the sheet open and says so in one line rather than failing",
              pdesk["open"] and "Full planner" in pdesk["note"] and pdesk["expanded"] == "true" and pdesk["key"] == key0 and pdesk["undo"] == undo0, [page_of, pdesk])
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
