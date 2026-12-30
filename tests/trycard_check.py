"""The card, part 1 (redesign build 5), in a real browser: on by default since #170, its tick "Floating card".
Off (as the page opens with nothing kept): nothing of the card is drawn, the side panel holds a bed and a planting as before.
The tick is in the Timeline's "?", and the browser keeps it across a reload. On: the side panel leaves; a bed or a planting picked
opens one card; the bed's name in a planting's card is the way back; x closes. (On the Map a bed has a card of its own, newmap_check.py.) Every change made
through the card gives the planting the panel's own control gives it, for a date, a variety, a share of the bed and "Grown for sale",
and its Undo gives the plan back. A drop is answered on the card, not in a toast. The menu (the card's "..." and a right-click), the
calendar and the hint on a bar. What the card does not hold stands in the side panel. To place's two lines, in his words of Nov 17.
Every subject is found on the plan the page was given: nothing here names a crop, a bed, a garden or a number of any plan.
usage: python3 -I trycard_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1707, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import full_planner, on_timeline
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
LATE_STAY = "(() => { let own; Object.defineProperty(window, 'LRFTodayMissed', { configurable: true, get: () => own, set: x => { own = x; x.wait = 1e4; } }); })();"   # every late sowing stays in the lists, for the checks of the late jobs' own workings; what leaves them after two weeks is today_check.py's
WIDTH = int(os.environ.get("WIDTH", "1707")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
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
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, $ = id => document.getElementById(id), eng = S.engine;"
       "const hook = n => document.querySelector('[data-hook=\"' + n + '\"]'), hooks = n => [...document.querySelectorAll('[data-hook=\"' + n + '\"]')];"
       "const drawn = el => !!el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none';"
       "const card = () => hook('card'), shown = () => drawn(card()), panel = () => drawn(document.querySelector('.inspector'));"
       "const rec = id => JSON.stringify(S.plan.plantings.find(p => p.id === id) || null), all = () => JSON.stringify(S.plan.plantings);"
       "const picked = () => { const x = S.sel; return !x ? null : x.type === 'bed' ? x.id : (eng.planting(x.id) || {}).bedId || null; };"
       "const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');")
def run_js(page, body, arg=None):
    return page.evaluate("(arg) => { %s %s }" % (PRE, body), arg)
def press(page, selector, ms=300, button="left"):
    """A thing a fault has taken away (or left greyed) is not pressed: the named line after it fails, and the check goes on."""
    hit = page.locator(selector)
    if not hit.count() or not hit.first.is_visible() or not hit.first.is_enabled(): return False   # a button a fault has left greyed is not pressed either
    hit.first.click(timeout=3000, button=button); page.wait_for_timeout(ms); return True

def run(pw):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    page = browser.new_context(viewport={"width": WIDTH, "height": 960}).new_page()
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    js = lambda body, arg=None: run_js(page, body, arg)
    # A pause, then until what moves has stopped (#263, #286): the card and the view's tools unchanged for eight
    # frames running, three seconds at most. A slow runner measured a slide still on its way after a fixed 700 ms; a fast one
    # waits no longer than before. A thing meant to stay put stays put either way; nothing here hides a move that should not be.
    SETTLE = """() => new Promise(done => {
      const at = () => { const c = document.querySelector('.lrf-card'), t = document.getElementById('tlHead');
        const r = e => { if (!e) return ''; const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(n => Math.round(n)).join(','); };
        return [r(c), r(t)].join('|'); };
      const end = performance.now() + 3000; let last = at(), still = 0;
      const tick = () => { const now = at(); still = now === last ? still + 1 : 0; last = now; if (still >= 8 || performance.now() > end) done(); else requestAnimationFrame(tick); };
      requestAnimationFrame(tick); })"""
    def wait(ms):
        page.wait_for_timeout(ms)
        if ms >= 300:
            try: page.evaluate(SETTLE)
            except Exception: pass   # a page going away (a reload, a navigation) has nothing to settle
    def settled():
        # no fixed time: until the map, the card and the tools have held still (SETTLE), then the read follows
        try: page.evaluate(SETTLE)
        except Exception: pass   # a page going away has nothing to settle
    def open_page():
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
        if backup and page.evaluate("LRFApp.isSample()"):
            page.set_input_files("#importFile", backup); wait(400)
            if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); wait(1500)
    def cell(key):   # a figure of the crop card, by its own name
        return f"[data-hook='card'] [data-cell='{key}']"
    def open_more():   # "every figure and step", one press on the revenue
        if not page.locator("[data-hook='gc-more']").count(): press(page, "[data-hook='gc-worth']", 300)
    def type_cell(key, value):
        press(page, cell(key), 200)
        page.locator(".gc-cell.typing input").fill(value); page.keyboard.press("Enter"); wait(300)
    def card_menu_act(act):
        press(page, "[data-hook='card-more']", 300); press(page, f"[data-hook='card-menu-item'][data-act='{act}']", 400)
    def pick_day(day):   # on the open calendar, turning its month to the day
        month = lambda: js("const d = hooks('card-cal-day').map(b => b.dataset.day).sort(); return d.length ? d[Math.floor(d.length / 2)] : null;")
        for _ in range(8):
            if page.locator(f"[data-hook='card-cal-day'][data-day='{day}']").count(): break
            mid_day = month()
            if not mid_day: break
            press(page, f".card-cal-month .icon-btn >> nth={1 if day > mid_day else 0}", 200)
        return page.locator(f"[data-hook='card-cal-day'][data-day='{day}']")
    open_page()
    page.evaluate("try { localStorage.removeItem('lrf.tryCard'); } catch (_) {}")
    open_page()

    # ── the subjects: a field bed with three plantings or more and an opening, a planting in it with a variety and another variety to swap to ──
    pick = js("""const S2 = LRFSuccession;
      for (const b of S.plan.beds) {
        if (!eng.isSoilBed(b) || b.active === false) continue;
        const list = eng.plantingsIn(b.id).filter(p => { const r = eng.calc(p); return r && !eng.isPool(r.b); });
        if (list.length < 3 || !S2.openings(eng, { bedId: b.id }).length) continue;
        const p = list.find(p => { const r = eng.calc(p), f = eng.footprint(p, r); return p.varietyId && !LRFForecast.useOf(eng, p).personal && eng.varietiesOf(p.cropId).length >= 2 && r.cap >= 8 && !r.layout && f && !(f.rows && f.rows.count < f.rows.total); });
        if (!p) continue;
        return { bed: b.id, bedName: String(b.bed), label: A.bedLabel(b), n: eng.plantingsIn(b.id).filter(q => eng.calc(q)).length, open: S2.openings(eng, { bedId: b.id }).length, p: p.id, crop: p.cropId, other: eng.varietiesOf(p.cropId).find(v => v.id !== p.varietyId).id, cap: eng.calc(p).cap, date: p.date, title: eng.calc(p).c.vname || eng.calc(p).c.name };
      } return null;""")
    check("the plan has a field bed with three plantings or more and an opening, and in it a planting whose variety can be changed, for the check to work on", bool(pick), pick)
    if not pick: finish()
    BED, PID = pick["bed"], pick["p"]
    TRY = "[data-hook='card-try']"   # a choice of the Timeline's menu

    # ══ on by default: nothing kept, the card ══
    def opened():
        return js(f"""A.setView('timeline'); A.select({{ type: 'bed', id: '{BED}' }}); await new Promise(r => setTimeout(r, 400));
          const bed = {{ card: !!card(), panel: panel(), dims: !!$('bedDims'), attr: document.body.dataset.card || null }};
          A.select({{ type: 'planting', id: '{PID}' }}); LRFTimelineCard.more(); await new Promise(r => setTimeout(r, 400));
          const pl = {{ card: !!card(), panel: panel(), date: !!$('fDate') }};
          let kept = 'x'; try {{ kept = localStorage.getItem('lrf.tryCard'); }} catch (_) {{}}
          A.select(null); return {{ bed, pl, kept, on: LRFCard.on() }};""".replace("await new Promise(r => setTimeout(r, 400));", ""))
    first = opened()
    check("on, as the page opens with nothing kept: a bed and a planting open in the card, with no side panel, and nothing is written to the browser",
          first and first["bed"]["card"] and not first["bed"]["panel"] and first["bed"]["attr"] == "on" and first["pl"]["card"] and not first["pl"]["panel"] and first["kept"] is None and first["on"], first)

    # ══ Floating card, in the Timeline's menu: turned off it keeps 0 and gives the side panel back, past a reopening ══
    page.click("[data-hook='tl-menu-key']"); wait(200)
    tick = js("const t = hook('card-try'); return { there: drawn(t), on: t && t.getAttribute('aria-pressed') };")
    check("the Timeline's menu holds Floating card, on", tick["there"] and tick["on"] == "true", tick)
    press(page, TRY, 400)
    page.keyboard.press("Escape"); wait(200)
    open_page(); wait(300)
    off = opened()
    check("unticked and opened again: the browser keeps 0, and a bed and a planting open in the side panel as before, with nothing of the card",
          off and not off["bed"]["card"] and off["bed"]["panel"] and off["bed"]["dims"] and not off["bed"]["attr"] and not off["pl"]["card"] and off["pl"]["panel"] and off["pl"]["date"] and off["kept"] == "0" and not off["on"], off)
    js("A.setView('timeline'); return null;"); wait(300)
    on_timeline(page, TRY, 400)
    turned = js("let kept = null; try { kept = localStorage.getItem('lrf.tryCard'); } catch (_) {} return { kept, attr: document.body.dataset.card || null, panel: panel(), card: !!card() };")
    check("ticked again: the browser keeps 1, and with nothing picked there is no side panel and no card", turned["kept"] == "1" and turned["attr"] == "on" and not turned["panel"] and not turned["card"], turned)
    page.keyboard.press("Escape"); wait(200)
    open_page(); wait(300)
    again = js("return { on: LRFCard.on(), attr: document.body.dataset.card || null, panel: panel() };")
    check("the tick is still on after the page is opened again", again["on"] and again["attr"] == "on" and not again["panel"], again)

    # turned over while a planting is picked: the planting always has one card, never two and never none
    js(f"A.setView('timeline'); A.select({{ type: 'planting', id: '{PID}' }}); return null;"); wait(400)
    ONE = "return { short: drawn($('tlSide')), panel: panel(), card: !!card() };"
    cards = [js(ONE)]
    for _ in range(2):
        on_timeline(page, TRY, 400); cards.append(js(ONE))
    check("Floating card turned over while a planting is picked: its short card, then the side panel alone, then its short card again",
          [(c["short"], c["panel"], c["card"]) for c in cards] == [(True, False, False), (False, True, False), (True, False, False)], cards)

    # ══ the Timeline: the card is docked beside it, and stands over it where the window is narrow ══
    page.set_viewport_size({"width": 1280, "height": 960}); wait(400)
    js(f"A.setView('timeline'); A.select({{ type: 'planting', id: '{PID}' }}); LRFTimelineCard.more(); return null;"); wait(600)
    # a length being typed in the card when the window narrows past 1200: the card is placed again, not drawn again, so the box keeps
    # what is typed and the keyboard, and gives it to the planting when it is left
    typed = js(f"const p = eng.planting('{PID}'), r = eng.calc(p); let n = Math.round(r.cap * 0.3); if (Math.abs(n - r.physicalLength) < 1) n = Math.round(r.cap * 0.7); return String(Math.max(1, n));")
    press(page, cell("ft"), 200) if page.locator(cell("ft")).count() else (open_more(), press(page, cell("ft"), 200))
    page.keyboard.press("Control+A"); page.keyboard.type(typed); wait(150)
    was = js(f"window.__box = document.querySelector('.gc-cell.typing input'); return rec('{PID}');")
    page.set_viewport_size({"width": 1100, "height": 960}); wait(500)
    mid = js(f"const b = window.__box; return {{ same: !!b && b.isConnected && b === document.querySelector('.gc-cell.typing input'), focus: document.activeElement === b, value: b ? b.value : null, held: rec('{PID}') === arg }};", was)
    page.keyboard.press("Tab"); wait(500)
    left = js(f"const c = document.querySelector('[data-cell=\"ft\"] b'); return {{ moved: rec('{PID}') !== arg, box: c ? String(parseFloat(c.textContent)) : null }};", was)
    js("A.undo(); return null;"); wait(400)
    check("a length typed in the card and not yet left is kept when the window narrows past 1200: the same box, with the keyboard, and given to the planting when it is left (Codex on #85)",
          mid["same"] and mid["focus"] and mid["value"] == typed and mid["held"] and left["moved"] and left["box"] == typed, [typed, mid, left])
    # below 1200 wide on the Timeline the card floats too: it does not dock, and the Timeline keeps its width
    js("A.setView('timeline'); return null;"); page.set_viewport_size({"width": 1100, "height": 960}); wait(600)
    js("LRFTimelineCard.more(); return null;"); wait(300)
    tl_narrow = js("const c = card(), v = $('timelineView').getBoundingClientRect(), s = $('tlScroll').getBoundingClientRect(); return { card: !!c, docked: LRFCard.docked(), room: Math.round(v.right - s.right) };")
    page.set_viewport_size({"width": 1280, "height": 960}); wait(600)
    check("below 1200 wide on the Timeline the card floats over it: it does not dock, and the Timeline keeps its width (Codex on #85)",
          tl_narrow["card"] and not tl_narrow["docked"] and tl_narrow["room"] <= 24, tl_narrow)
    page.set_viewport_size({"width": WIDTH, "height": 960}); wait(500)

    # a planting picked directly (for example from a Timeline bar), the bed's name back, x to close.
    # Bed season rows have their own disclosure and full-record route, covered in bed_season_check.py.
    js(f"A.select({{ type: 'planting', id: '{PID}' }}); LRFTimelineCard.more(); return null;"); wait(400)
    pl = js(f"""const c = card(), p = S.plan.plantings.find(x => x.id === '{PID}'); if (!c) return null;
      const said = h => (hook(h) || {{}}).textContent || '', cell = k => (c.querySelector(`[data-cell="${{k}}"] b`) || {{}}).textContent || '';
      return {{ kind: c.dataset.kind, title: said('gc-name'), where: said('gc-where'), date: cell('plant'), want: LRFUI.day(E.s2d(p.date)), bar: drawn(c.querySelector('[data-hook="gc-bar"]')), worth: said('gc-worth'), panel: panel() }};""")
    check("a planting selected directly opens the planting's card: its name, where it stands, its year with its bar, what it comes to and its day",
          bool(pl) and pl["kind"] == "planting" and pick["title"] in pl["title"] and pick["bedName"] in pl["where"] and pl["date"] == pl["want"] and pl["bar"] and len(pl["worth"]) > 1 and not pl["panel"], pl)
    page.screenshot(path=str(shots / f"map-planting-{WIDTH}.png"))
    press(page, "[data-hook='card-close']", 400)
    closed = js("return { card: !!card(), sel: S.sel, panel: panel() };")
    check("× closes the card, and with nothing picked there is no side panel", not closed["card"] and closed["sel"] is None and not closed["panel"], closed)

    # ══ the Timeline: a bar, a row ══
    js("A.setView('timeline'); A.select(null); return null;"); wait(800)
    js("for (let k = 0; k < 60; k++) { const b = document.querySelector('#tlBody .np-tl-shut[aria-expanded=\"false\"]'); if (!b) break; b.click(); } return null;"); wait(300)
    tb = js("""const v = $('timelineView').getBoundingClientRect(); const bar = [...document.querySelectorAll('#tlBody .np-tl-bar[data-planting]')].find(b => { const r = b.getBoundingClientRect(); const p = eng.planting(b.dataset.planting), x = p && eng.calc(p); return x && !eng.isPool(x.b) && r.width > 40 && r.top > v.top + 140 && r.bottom < v.bottom - 260 && r.right < v.right - 420; });
      if (!bar) return null; const r = bar.getBoundingClientRect(); return { id: bar.dataset.planting, x: Math.round(r.left + Math.min(20, r.width / 2)), y: Math.round(r.top + r.height / 2), bed: eng.planting(bar.dataset.planting).bedId };""")
    check("the Timeline has a bar clear of where the card stands, for the check to click", bool(tb), tb)
    if tb:
        page.mouse.click(tb["x"], tb["y"]); wait(500)
        SHORT = "const c = $('tlSide'), m = document.querySelector('.np-tl-months'), box = c.getBoundingClientRect(); return { kind: drawn(c) ? c.dataset.kind : null, sel: S.sel && S.sel.id, whole: !!card(), panel: panel(), clear: Math.round(box.left - Math.min(m.getBoundingClientRect().right, $('tlScroll').getBoundingClientRect().right)), above: Math.round(box.top - $('tlScroll').getBoundingClientRect().top) };"
        s1 = js(SHORT)
        check("on the Timeline a click on a bar opens the page's own card beside the chart, in place of the side panel, and the chart makes room for it",
              s1["kind"] == "planting" and s1["sel"] == tb["id"] and not s1["whole"] and not s1["panel"] and s1["clear"] >= 0 and s1["above"] == 0, s1)
        press(page, "[data-hook='tl-card-more']", 500)
        t1 = js("const c = card(), r = c ? c.getBoundingClientRect() : null, sc = $('tlScroll').getBoundingClientRect(); return { kind: c && c.dataset.kind, sel: S.sel && S.sel.id, panel: panel(), short: drawn($('tlSide')), clear: r ? Math.round(r.left - sc.right) : null };")
        check("Everything about it puts the planting's card in its place, docked at the same edge, and the chart still ends beside it",
              t1["kind"] == "planting" and t1["sel"] == tb["id"] and not t1["panel"] and not t1["short"] and t1["clear"] is not None and t1["clear"] >= 0, t1)
        page.screenshot(path=str(shots / f"timeline-planting-{WIDTH}.png"))
        press(page, "[data-hook='card-close']", 300)
        # the hint on a bar, in place of its hover text
        page.mouse.move(tb["x"], tb["y"]); wait(800)
        hn = js(f"const h = hook('card-hint'), b = document.querySelector('#tlBody .np-tl-bar[data-planting=\"{tb['id']}\"]'), p = eng.planting('{tb['id']}'), r = eng.calc(p); return {{ hint: drawn(h), text: h ? h.textContent : '', crop: r.c.name, title: b ? b.getAttribute('title') : 'gone', field: LRFUI.day(r.field) }};")
        check("held over a bar, a hint card says what it is (its crop, its days, how to open it), and the bar's own hover text is held back", hn["hint"] and hn["crop"] in hn["text"] and hn["field"] in hn["text"] and "right-click for more" in hn["text"] and hn["title"] is None, hn)
        page.mouse.move(5, 300); wait(300)
        hn2 = js(f"const b = document.querySelector('#tlBody .np-tl-bar[data-planting=\"{tb['id']}\"]'); return {{ hint: !!hook('card-hint'), title: b ? b.getAttribute('title') : null }};")
        check("the pointer gone, the hint goes and the bar's hover text is back", not hn2["hint"] and bool(hn2["title"]), hn2)
        # the right-click menu
        page.mouse.click(tb["x"], tb["y"], button="right"); wait(400)
        mn = js("const m = hook('card-menu'); return { menu: drawn(m), acts: hooks('card-menu-item').map(x => x.dataset.act), sel: S.sel && S.sel.id, card: card() && card().dataset.kind };")
        check("a right-click on a bar opens the card's menu where the pointer is: Open, Change the date…, Send to To place, Remove planting; the planting is picked",
              mn["menu"] and all(a in mn["acts"] for a in ["open", "date", "wait", "remove"]) and "full" not in mn["acts"] and mn["sel"] == tb["id"], mn)
        page.screenshot(path=str(shots / f"timeline-menu-{WIDTH}.png"))
        press(page, "[data-hook='card-menu-item'][data-act='date']", 400)
        cl = js("return { menu: !!hook('card-menu'), cal: drawn(hook('card-cal')), days: hooks('card-cal-day').length };")
        check("“Change the date…” in the menu opens the calendar", not cl["menu"] and cl["cal"] and cl["days"] >= 28, cl)
        page.keyboard.press("Escape"); wait(200)
        check("Escape closes the calendar", not js("return !!hook('card-cal');"))
    js("A.setView('timeline'); A.select(null); return null;"); wait(500)

    # ══ the same result as the side panel, and Undo, for a date, a variety, a share of the bed and Grown for sale ══
    def set_value(selector, value):
        """A box given a value and left, once: one change, as a hand makes it."""
        page.evaluate("([s, v]) => { const el = document.querySelector(s); if (!el) return; el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }", [selector, value])
    def quiet():
        page.evaluate("document.getElementById('toast').classList.remove('show')")
    def through_panel(do, read=None, pid=None):
        js("LRFCard.turn(false); return null;"); js(f"A.select({{ type: 'planting', id: '{pid or PID}' }}); LRFTimelineCard.more(); return null;"); wait(400)
        before = js("return all();")
        do(); wait(500)
        after = read(before) if read else js(f"return rec('{PID}');")
        js("A.undo(); return null;"); wait(400)
        back = js("return all();") == before
        return after, back, before
    def through_card(do, read=None, undo_link=True, pid=None):
        js("LRFCard.turn(true); return null;"); js(f"A.select({{ type: 'planting', id: '{pid or PID}' }}); LRFTimelineCard.more(); return null;"); wait(400)
        before = js("return all();")
        quiet(); do(); wait(500)
        after = read(before) if read else js(f"return rec('{PID}');")
        said = js("const s = hook('card-said'); return { said: drawn(s) ? s.textContent : '', undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show') };")
        if undo_link and said["undo"]: press(page, "[data-hook='card-undo']", 500)
        else: js("A.undo(); return null;"); wait(400)
        back = js("return all();") == before
        return after, back, said, before
    target_day = js(f"const d = E.addDays(E.s2d('{pick['date']}'), 5); return iso(d);")
    def panel_date():
        set_value("#fDate", target_day)
    def card_date():
        press(page, cell("plant"), 300)
        hit = pick_day(target_day)
        if hit.count():
            hit.first.hover(); wait(200)
            says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';")
            check("pointed at, a day of the calendar says what it would move before it is picked: the day, how far, the first pick and the ground free", "5 days later" in says and "first pick" in says and "ground free" in says, says)
            hit.first.click(); wait(300)
    a, aback, _ = through_panel(panel_date)
    b, bback, bsaid, _ = through_card(card_date)
    check("a date picked on the card's calendar gives the planting what the panel's date box gives it", a == b and a != js(f"return rec('{PID}');") and target_day in (b or ""), [a, b])
    check("the card's change of date is answered on the card, “Saved” with Undo, and not in a toast as well", "Saved" in bsaid["said"] and bsaid["undo"] and not bsaid["toast"], bsaid)
    check("Undo on the card after its change of date gives the plan back as it was (and so does the panel's)", aback and bback, [aback, bback])

    def panel_variety(): page.select_option("#fVariety", pick["other"])
    def card_variety():
        press(page, "[data-hook='card'] [data-hook='gc-name']", 300); press(page, f"[data-hook='gc-variety'][data-variety='{pick['other']}']", 300)
    a, aback, _ = through_panel(panel_variety)
    b, bback, bsaid, _ = through_card(card_variety)
    check("a variety chosen on the card gives the planting what the panel's variety box gives it, said on the card with an Undo that gives the plan back", a == b and pick["other"] in (b or "") and aback and bback and bsaid["undo"] and not bsaid["toast"], [a, b, aback, bback, bsaid])

    half = js(f"const p = eng.planting('{PID}'), r = eng.calc(p); let n = Math.round(r.cap * 0.4); if (Math.abs(n - r.physicalLength) < 1) n = Math.round(r.cap * 0.6); return n;")
    def panel_length(): set_value("#fLength", str(half))
    def card_length():
        if not page.locator(cell("ft")).count(): open_more()
        type_cell("ft", str(half))
    a, aback, _ = through_panel(panel_length)
    b, bback, bsaid, _ = through_card(card_length)
    check("a share of the bed typed in the card's row gives the planting what the panel's length box gives it, said on the card with an Undo that gives the plan back", a == b and a != js(f"return rec('{PID}');") and aback and bback and bsaid["undo"] and not bsaid["toast"], [a, b, aback, bback, bsaid])

    def panel_sale(): press(page, "#fUse button[data-use='personal']", 300)
    def card_sale(): card_menu_act("use"); wait(200)
    a, aback, _ = through_panel(panel_sale)
    b, bback, bsaid, _ = through_card(card_sale)
    check("“For personal use” in the card's menu gives the planting what the panel's “Personal use” gives it, and Undo gives the plan back", a == b and '"use":"personal"' in (b or "") and aback and bback, [a, b, aback, bback])
    check("its answer, with what it does to the season's worth, is said on the card with Undo, and not in a toast as well", "projected revenue" in bsaid["said"] and bsaid["undo"] and not bsaid["toast"], bsaid)

    days = js(f"const p = eng.planting('{PID}'), r = eng.calc(p); return {{ dtm: String(Math.max(1, (p.dtm > 0 ? +p.dtm : +r.c.dtm) - 5)), hw: String((p.hw > 0 ? +p.hw : r.harvestDays) + 5) }};")
    # a first or last picking is a day on the card: the day the panel's number of days would give is the day pressed there
    def day_after(change, expr):
        return js(f"const p = eng.planting('{PID}'), q = {{ ...p, ...{change} }}, r = eng.calc(q); return iso({expr});")
    first_day = day_after(f"LRFPanels.edit.dtm(eng.planting('{PID}'), '{days['dtm']}')[0]", "r.first")
    last_day = day_after(f"{{ hw: {days['hw']}, harvestMode: 'window' }}", "E.addDays(r.first, " + days["hw"] + " - 1)")
    def card_day(key, day):
        press(page, cell(key), 300)
        hit = pick_day(day)
        if hit.count(): hit.first.click(); wait(300)
    a, aback, _ = through_panel(lambda: set_value("#fDtm", days["dtm"]))
    b, bback, bsaid, _ = through_card(lambda: card_day("pick", first_day))
    check("a first picking pressed on the card's calendar gives the planting the days to harvest the panel's box gives it, said on the card with an Undo that gives the plan back", a == b and f'"dtm":{days["dtm"]}' in (b or "") and aback and bback and bsaid["undo"] and not bsaid["toast"], [first_day, a, b, aback, bback, bsaid])
    a, aback, _ = through_panel(lambda: set_value("#fHw", days["hw"]))
    b, bback, bsaid, _ = through_card(lambda: card_day("out", last_day))
    check("a last picking pressed on the card's calendar gives the planting the harvest days the panel's box gives it, said on the card with an Undo that gives the plan back", a == b and f'"hw":{days["hw"]}' in (b or "") and aback and bback and bsaid["undo"] and not bsaid["toast"], [last_day, a, b, aback, bback, bsaid])
    # the growing space: the card's list is the only way to move a planting to another space with the tick on
    # a space of its kind that takes it on its date, found by trying the step and taking it back (the plan is compared after)
    was_sp = js("return all();")
    to_space = js(f"""const p = eng.planting('{PID}'), b = eng.bedOf(p.bedId);
      for (const x of S.plan.beds) {{ if (x.id === b.id || x.active === false || eng.spaceKind(x) !== eng.spaceKind(b)) continue;
        if (A.place({{ plantingId: p.id }}, x.id, E.s2d(p.date), {{ noSwap: true }})) {{ A.undo(); return x.id; }} }} return null;""")
    wait(300); quiet()
    to_space = to_space if js("return all();") == was_sp else None
    a, aback, _ = through_panel(lambda: page.select_option("#fSpace", to_space) if to_space else None)
    b, bback, bsaid, _ = through_card(lambda: (open_more(), page.select_option("[data-hook='card-space']", to_space) if to_space else None))
    check("a growing space chosen under every figure and step on the card moves the planting as the panel's own list moves it, said on the card with an Undo that gives the plan back",
          bool(to_space) and a == b and f'"bedId":"{to_space}"' in (b or "") and aback and bback and bsaid["undo"] and not bsaid["toast"], [to_space, (a or "")[:160], (b or "")[:160], aback, bback, bsaid])

    # a succession of it: the card's row and the panel's button open the Successions page on the same run (0.84: where "Repeat as a series" added plantings)
    opened = lambda: js("const D = LRFSuccessions.state.D; return JSON.stringify({ view: (S.view === 'map' && LRFMapPage.acts().mode() === 'succession' ? 'succession' : S.view), crop: D.cropId, variety: D.varietyId, garden: D.gardenId, by: D.by, dates: D.datesFor, from: D.from, to: D.to, every: D.every, n: S.plan.plantings.length });")
    js("LRFCard.turn(false); return null;"); js(f"A.setView('timeline'); A.select({{ type: 'planting', id: '{PID}' }}); LRFTimelineCard.more(); return null;"); wait(500)
    press(page, "[data-hook='panel-succession']", 1500); a = opened()
    js("LRFCard.turn(true); return null;"); js(f"A.setView('timeline'); A.select({{ type: 'planting', id: '{PID}' }}); LRFTimelineCard.more(); return null;"); wait(500)
    card_menu_act("succession"); wait(1100); b = opened()
    js("A.setView('timeline'); return null;"); wait(400)
    check("“Plan a succession of this…” in the card's menu opens the Successions page on the run the panel's own button opens it on, and adds nothing", a == b and '"view":"succession"' in (a or "") and json.loads(a or "{}").get("n") == js("return S.plan.plantings.length;"), [a, b])

    # the menu's Send to To place and Remove planting, against the panel's buttons
    whole = lambda before: js("return JSON.stringify([S.plan.plantings, A.waiting()]);")
    def card_menu(act):
        press(page, "[data-hook='card-more']", 300); press(page, f"[data-hook='card-menu-item'][data-act='{act}']", 400)
    def panel_menu(act):   # L3: the panel keeps them in "⋯" at its head, as the card does
        press(page, "[data-hook='panel-more']", 300); press(page, f"[data-hook='card-menu-item'][data-act='{act}']", 400)
    a, aback, _ = through_panel(lambda: panel_menu("wait"), whole)
    b, bback, bsaid, _ = through_card(lambda: card_menu("wait"), whole)
    check("“Send to To place” in the card's menu does what the panel's button does; the bed's card says it, with an Undo that gives the plan back",
          a == b and PID in json.dumps(json.loads(a)[1]) and aback and bback and "waits for a bed" in bsaid["said"] and bsaid["undo"] and not bsaid["toast"], [a[:300] if a else a, b[:300] if b else b, aback, bback, bsaid])
    a, aback, _ = through_panel(lambda: panel_menu("remove"), whole)
    b, bback, bsaid, _ = through_card(lambda: card_menu("remove"), whole)
    check("“Remove planting” in the card's menu does what the panel's button does; the bed's card says it, with an Undo that gives the plan back",
          a == b and f'"id":"{PID}"' not in a and aback and bback and "Removed" in bsaid["said"] and bsaid["undo"] and not bsaid["toast"], [aback, bback, bsaid])

    # a sowing day set by hand: the calendar says what the step will do, which lets that day go and works the sowing out again
    js(f"LRFCard.turn(true); A.select({{ type: 'planting', id: '{PID}' }}); LRFTimelineCard.more(); return null;"); wait(300)
    own = js(f"const p = eng.planting('{PID}'), r = eng.calc(p); if (!r.sow || !(r.sow < r.field)) return null; const d = iso(E.addDays(r.sowDefault || r.sow, -3)); A.planSowings(['{PID}'], d); const q = eng.planting('{PID}'); return {{ set: !!S.engine.planting('{PID}').sowOn, sow: LRFUI.day(S.engine.calc(S.engine.planting('{PID}')).sow) }};")
    check("the planting can carry a sowing day set by hand, for the check to work on", bool(own) and own["set"], own)
    if own and own["set"]:
        quiet(); press(page, cell("plant"), 300)
        hit = pick_day(target_day)
        says = ""
        if hit.count(): hit.first.hover(); wait(200); says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';"); hit.first.click(); wait(400)
        got = js(f"const p = S.engine.planting('{PID}'), r = S.engine.calc(p); return {{ sow: LRFUI.day(r.sow), own: !!p.sowOn, date: p.date }};")
        check("with a sowing day set by hand, the calendar says the sowing day the move will give (that day goes, as the step lets it go)", got["date"] == target_day and not got["own"] and ("→ " + got["sow"]) in says and "sow " in says, [own, got, says])
        js("A.undo(); A.undo(); return null;"); wait(300)

    # a word from elsewhere (a newer version ready) stays a toast while a card is open
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(300); quiet()
    js("LRFUI.toast('A newer version of the planner is ready.', { label: 'Reload', run: () => {} }); return null;"); wait(200)
    al = js("const s = hook('card-said'); return { card: !!card(), said: drawn(s) ? s.textContent : '', toast: $('toast').classList.contains('show') ? $('toast').textContent : '' };")
    check("with a card open, a word that is not the answer to something done on it (a newer version ready) stays in the toast, with its button", al["card"] and "newer version" not in al["said"] and "newer version" in al["toast"] and "Reload" in al["toast"], al)
    quiet()

    # one that cannot be sent to To place keeps its card, which says why
    FX = js("return (S.plan.plantings.find(p => { const r = eng.calc(p); return r && !eng.isPool(r.b) && LRFRails.fixed(eng, { p }); }) || {}).id || null;")
    check("the plan has a planting that cannot be sent to To place (recorded, or standing for years), for the check to work on", bool(FX), FX)
    if FX:
        js(f"LRFCard.turn(true); A.select({{ type: 'planting', id: '{FX}' }}); LRFTimelineCard.more(); return null;"); wait(400); quiet()
        before = js("return all();")
        press(page, "[data-hook='card-more']", 300); press(page, "[data-hook='card-menu-item'][data-act='wait']", 400)
        fx = js(f"const s = hook('card-said'); return {{ same: all() === arg, sel: S.sel && S.sel.type + ':' + S.sel.id, kind: card() && card().dataset.kind, said: drawn(s) ? s.textContent : '', toast: $('toast').classList.contains('show') }};", before)
        check("“Send to To place” on one that cannot go changes nothing, keeps its card, and says why there", fx["same"] and fx["sel"] == "planting:" + FX and fx["kind"] == "planting" and "stays where it is" in fx["said"] and not fx["toast"], fx)

    # a change made in the side panel is not said on the next card opened
    # with the tick on there is no side panel: a change made with no card open (a step of the header's Undo, say) is the case
    js("LRFCard.turn(true); A.select(null); return null;"); wait(300)
    was_dtm = js("return all();")
    js(f"A.updatePlanting('{PID}', ...LRFPanels.edit.dtm(eng.planting('{PID}'), '{days['dtm']}')); return null;"); wait(300)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
    stale = js("const s = hook('card-said'); return { card: !!card(), said: drawn(s) ? s.textContent : '', changed: all() !== arg };", was_dtm)
    check("a change made with no card open is not said, with its Undo, on the bed's card opened after it", stale["card"] and stale["changed"] and stale["said"] == "", stale)
    js("A.undo(); A.select(null); return null;"); wait(300)

    # ══ a drop on the Timeline: the page's own card opens for it, and one line says what was planted, with Undo ══
    TOAST_UNDO = "#toast [data-hook='toast-action']"
    js("LRFCard.turn(true); A.setView('timeline'); A.select(null); return null;"); wait(400); quiet()
    drop = js("""const before = all(), date = S.date; let bed = null, crop = null;
      const c = S.plan.plantings.map(p => eng.crop(p.cropId)).find(c => c && eng.varietiesOf(c.id).length >= 2 && +c.dtm > 0 && !c.micro);
      if (!c) return null; let p = null;
      for (const b of S.plan.beds) { if (b.active === false || !eng.isSoilBed(b) || eng.plantingsIn(b.id).length) continue; p = A.place({ cropId: c.id }, b.id, date); if (p) { bed = b; break; } }
      if (!p) return { placed: false };
      return { placed: true, id: p.id, before, crop: c.name };""")
    wait(400)
    if drop and drop.get("placed"):
        dr = js("const t = $('toast'); return { kind: drawn($('tlSide')) && $('tlSide').dataset.kind, sel: S.sel && S.sel.id, said: t.classList.contains('show') ? t.textContent : '' };")
        check("a crop dropped on a bed opens the Timeline's card for its planting, and what was planted is said with Undo", dr["kind"] == "planting" and dr["sel"] == drop["id"] and drop["crop"] in dr["said"] and "Undo" in dr["said"], dr)
        page.screenshot(path=str(shots / f"map-drop-{WIDTH}.png"))
        press(page, TOAST_UNDO, 500)
        un = js(f"return {{ same: all() === {json.dumps(drop['before'])}, sel: S.sel, card: !!card() }};")
        check("Undo takes the drop back: the plan is as it was, and the card closes", un["same"] and un["sel"] is None and not un["card"], un)
    else:
        check("a crop dropped on a bed opens the Timeline's card for its planting, and what was planted is said with Undo", False, drop)

    # ══ Edit layout, from a bed's card: a page of its own, with no card and no side panel beside its own ══
    js(f"LRFCard.turn(true); A.setView('timeline'); A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
    card_menu_act("layout"); wait(100)
    lay = js("return { on: document.body.dataset.layout === 'on', card: !!card(), panel: panel(), own: drawn($('layoutPanel')) && !!$('fLayL'), picked: LRFMapEdit.picked() };")
    check("“Edit layout” in a bed's card's menu opens Edit layout with that bed picked and its size to set; the card and the side panel leave", lay["on"] and not lay["card"] and not lay["panel"] and lay["own"] and lay["picked"] == [BED], lay)
    press(page, "#leDone", 500)
    lay2 = js("return { on: document.body.dataset.layout === 'on', panel: panel(), view: S.view, sel: S.sel && S.sel.type };")
    check("Done in Edit layout closes it, back on the page it was opened from with the bed picked, and no side panel", not lay2["on"] and not lay2["panel"] and lay2["view"] == "timeline" and lay2["sel"] == "bed", lay2)
    js("A.select(null); return null;"); wait(400)
    js("LRFMapEdit.open({}); return null;"); wait(500)
    lf = js("const f = hook('layout-figures'), tops = $('leTops'), beds = LRFMap.spaces().map(id => A.state.engine.bedOf(id)), n = x => LRFUI.num(x); return { card: !!card(), panel: panel(), text: drawn(f) ? f.textContent : '', g: n(new Set(beds.map(b => b.gardenId)).size), s: n(beds.length), q: n(beds.filter(b => A.state.engine.spaceKind(b) === 'bed').reduce((t, b) => t + (+b.w || 0) * (+b.l || 0), 0)), help: drawn(hook('layout-help')) };")
    check("Edit layout with nothing picked: no card and no side panel; the farm's ground on one line under it, as the plan has it, with a “?” at its title",
          not lf["card"] and not lf["panel"] and lf["help"] and bool(lf["g"]) and all(f"{lf[k]} {w}" in lf["text"] for k, w in (("g", "garden"), ("q", "sq ft of beds"))), lf)
    press(page, "[data-hook='layout-help']", 300)
    hp = js("const c = hook('layout-help-card'); return { text: c ? c.textContent : '' };")
    page.keyboard.press("Escape"); wait(200); press(page, "#leTape", 400)
    tp = js("return { tool: LRFMapEdit.tool(), said: $('layoutPanel').innerText, card: !!card(), panel: panel() };")
    check("the “?” says how Edit layout works, and “Measure” says what to do in the page's own panel", "Shift" in hp["text"] and tp["tool"] == "tape" and "Drag" in tp["said"] and not tp["card"] and not tp["panel"], [hp, tp])
    page.keyboard.press("Escape"); wait(300)
    press(page, "#leDone", 500)
    lay3 = js("return { on: document.body.dataset.layout === 'on', panel: panel(), card: !!card(), attr: document.body.dataset.card || null, sel: S.sel };")
    check("Edit layout opened with nothing picked and closed with Done, nothing picked: no card and no side panel",
          not lay3["on"] and not lay3["card"] and not lay3["panel"] and lay3["attr"] == "on" and lay3["sel"] is None, lay3)
    js("LRFMapEdit.open({}); return null;"); wait(500)
    press(page, "[data-hook='layout-help']", 300)
    page.keyboard.press("Escape"); wait(300)
    esc1 = js("return { on: LRFMapEdit.on(), hint: drawn(hook('layout-help-card')) };")
    page.keyboard.press("Escape"); wait(400)
    esc2 = js("return { on: LRFMapEdit.on() };")
    check("Escape on the “?” hint closes the hint and leaves Edit layout open; a second Escape, with nothing picked and nothing waiting, closes Edit layout", esc1["on"] and not esc1["hint"] and not esc2["on"], [esc1, esc2])
    js("LRFMapEdit.close && LRFMapEdit.on() && LRFMapEdit.close(); A.setView('timeline'); return null;"); wait(500)

    # ══ everything else the side panel held, in the card (#130); looking changes nothing in the plan ══
    looked = js("return all() + JSON.stringify(S.plan.beds);")
    js(f"A.select({{ type: 'planting', id: '{PID}' }}); LRFTimelineCard.more(); return null;"); wait(400)
    open_more()
    fl = js("""const c = card(), m = hook('gc-more'); return { card: c && c.dataset.kind, panel: panel(), dates: c ? c.querySelectorAll('input[type=date]').length : -1, work: hooks('card-job').length,
      empty: !$('inspectorBody').children.length, space: drawn(hook('card-space')), days: hook('card-days-said') ? hook('card-days-said').textContent : '', qty: hook('card-quantities') ? hook('card-quantities').textContent : '' };""")
    check("“Every figure and step” opens them in the card: its jobs, its growing space, where its days come from, its quantities; no side panel, nothing drawn unseen in it, and no date box but the calendar",
          fl["card"] == "planting" and not fl["panel"] and fl["empty"] and fl["work"] >= 1 and fl["space"] and len(fl["days"]) > 5 and "Plants" in fl["qty"] and fl["dates"] == 0, fl)
    card_menu_act("several")
    press(page, "[data-hook='card'] [data-hook='card-several']", 400)
    sv = js("const c = card(), m = $('mixPick'); return { inCard: !!c && !!m && c.contains(m), panel: panel() };")
    check("“Several varieties in this bed…” in the card's menu opens its box there, not in a side panel", sv["inCard"] and not sv["panel"], sv)
    press(page, "#mixCancel", 300)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
    OPEN = js(f"const o = LRFSuccession.openings(eng, {{ bedId: '{BED}', empty: true }})[0]; return o ? o.id : null;")
    def open_ground(bed, oid):
        js(f"A.select({{ type: 'opening', bedId: '{bed}', id: '{oid}' }}); LRFTimelineCard.more(); return null;"); wait(500)
    open_ground(BED, OPEN)
    op = js("const c = card(), sel = S.sel; return { kind: c && c.dataset.kind, panel: panel(), sel: sel && sel.type, title: hook('card-title') ? hook('card-title').textContent : '', bed: A.bedLabel(eng.bedOf(sel.bedId)), fits: hooks('gc-fit').length };")
    check("an opening opens in the card: the bed's name, and what fits there; no side panel",
          bool(OPEN) and op["kind"] == "opening" and not op["panel"] and op["sel"] == "opening" and op["title"] == op["bed"] and op["fits"] >= 1, op)
    added_before = js("return all();")
    press(page, "[data-hook='card'] [data-hook='gc-fit']", 300); quiet()
    press(page, "[data-hook='card'] [data-hook='gc-add']", 700)
    add = js("const t = $('toast'), p = S.sel && S.sel.type === 'planting' ? eng.planting(S.sel.id) : null; return { kind: drawn($('tlSide')) && $('tlSide').dataset.kind, isNew: !!p && !arg.includes('\"' + p.id + '\"'), said: t.classList.contains('show') ? t.textContent : '' };", added_before)
    press(page, TOAST_UNDO, 600)
    check("a crop picked on open ground and planted opens the Timeline's card for the new planting, and says what was added with Undo, which gives the plan back",
          add["kind"] == "planting" and add["isNew"] and len(add["said"]) > 10 and "Undo" in add["said"] and js("return all();") == added_before, add)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
    tray = js("const p = S.plan.plantings.find(p => p.liveTray && eng.calc(p) && A.sowingOf(p) && !A.sowingOf(p).done); return p ? p.id : null;")
    if tray: js(f"A.select({{ type: 'planting', id: '{tray}' }}); LRFTimelineCard.more(); return null;"); wait(400)
    tr = js("const c = card(), s = hook('card-sow'); return { kind: c && c.dataset.kind, panel: panel(), sow: drawn(s) && c.contains(s), dates: c ? c.querySelectorAll('input[type=date]').length : -1, live: !!c && !!c.querySelector('[data-hook=\"panel-live-trays\"]'), trays: !!c && !!c.querySelector('.stats') };")
    check("a live tray batch opens in the card: its trays, days and plan, the variety sown, and its sowing on the calendar; no side panel and no date box",
          bool(tray) and tr["kind"] == "tray" and not tr["panel"] and tr["sow"] and tr["dates"] == 0 and tr["live"] and tr["trays"], [tray, tr])
    js("A.select(null); return null;"); wait(300)
    check("opening the card on a planting in full, an opening and a live tray batch changed nothing in the plan", js("return all() + JSON.stringify(S.plan.beds);") == looked)
    js(f"A.sendToWait('{PID}'); return null;"); wait(400)
    wid = js(f"const w = A.waiting().find(w => w.id === '{PID}') || A.waiting()[A.waiting().length - 1]; return w ? w.id : null;")
    if wid: js(f"A.select({{ type: 'waiting', id: '{wid}' }}); return null;"); wait(400)
    wt = js("const c = card(); return { kind: c && c.dataset.kind, panel: panel(), homes: !!c && !!c.querySelector('#wtHomes'), variety: !!c && !!c.querySelector('#wtVariety'), title: hook('card-title') ? hook('card-title').textContent : '' };")
    check("a planting waiting for a bed (To place) opens in the card: its date, its variety and where it is free; no side panel", bool(wid) and wt["kind"] == "waiting" and not wt["panel"] and wt["homes"] and wt["variety"] and len(wt["title"]) > 1, [wid, wt])
    js("A.select(null); A.undo(); return null;"); wait(400)

    # ══ what to settle, walked on the bed's own card (#130, scope 2) ══
    items = js("""return LRFPanels.settleItems().map(x => ({ beds: x.beds, says: x.says, label: A.bedLabel(x.bed), mends: x.mends.map(m => ({ label: m.label, opens: !!m.opens })),
      mates: S.plan.beds.filter(b => b.gardenId === x.bed.gardenId && b.active !== false && eng.isSoilBed(b)).map(b => b.id).sort() }));""")
    js("LRFCard.turn(false); A.select(null); LRFPanels.showSettle(); return null;"); wait(600)
    listed = js("return [...document.querySelectorAll('#toSettle .fix')].map(f => ({ says: f.querySelector(':scope > p:not(.help)').textContent, mends: [...f.querySelectorAll('.fix-btn b')].map(b => b.textContent) }));")
    js("LRFCard.turn(true); A.select(null); return null;"); wait(400)
    n_settle = len(items)
    drawn_beds = set(js("return LRFMap.spaces();"))
    rings = lambda: js("return S.plan.beds.filter(b => LRFCard.ringed(b.id)).map(b => b.id).filter(id => LRFMap.spaces().includes(id)).sort();")
    before_walk = js("return all();")
    js("A.setView('map'); A.select(null); LRFPanels.drawLoose(); return null;"); wait(500)
    d0 = js("return E.d2s(S.date);")
    press(page, "#settleBadge", 300); press(page, "#looseList [data-loose='ground']", 700)
    w1 = js("return { sel: picked(), count: hook('card-settle-count') ? hook('card-settle-count').textContent : '', says: hook('card-settle-says') ? hook('card-settle-says').textContent : '', mends: hooks('card-settle-mend').map(b => b.querySelector('b').textContent), panel: panel(), toSettle: !!$('toSettle') };")
    want_rings = sorted({b for x in items for b in x["beds"]} & drawn_beds)
    r1 = rings()
    check("Loose ends' row for ground booked twice opens the first thing to settle on its bed's card: “To settle 1 of N”, the list's own sentence and mends, as the side panel says them; no side panel",
          n_settle >= 2 and listed == [{"says": x["says"], "mends": [m["label"] for m in x["mends"]]} for x in items] and w1["sel"] in items[0]["beds"] and w1["count"] == f"To settle 1 of {n_settle}" and w1["says"] == items[0]["says"] and w1["mends"] == [m["label"] for m in items[0]["mends"]] and not w1["panel"] and not w1["toSettle"], [n_settle, w1, items[:1]])
    check("while it is walked every bed with something to settle carries an orange ring on the map, and no other", len(want_rings) >= 2 and r1 == want_rings, [r1[:8], want_rings[:8]])
    press(page, "[data-hook='card-settle-next']", 600)
    w2 = js("return { sel: picked(), count: hook('card-settle-count') ? hook('card-settle-count').textContent : '' };")
    press(page, "[data-hook='card-settle-prev']", 600)
    w3 = js("return { sel: picked(), count: hook('card-settle-count') ? hook('card-settle-count').textContent : '' };")
    check("› goes to the next thing to settle on its bed's card, “To settle 2 of N”, and ‹ back to the first", n_settle >= 2 and w2["sel"] in items[1]["beds"] and w2["count"] == f"To settle 2 of {n_settle}" and w3["count"] == f"To settle 1 of {n_settle}" and w3["sel"] in items[0]["beds"], [w2, w3])
    # a mend: the list's own step, answered once on the card with Undo, naming the bed it mended, and the card goes on to what is next
    k = next((i for i, m in enumerate(items[0]["mends"]) if not m["opens"]), None)
    quiet()
    if k is not None: press(page, f"[data-hook='card-settle-mend'] >> nth={k}", 700)
    mended = js("""const s = hook('card-said'); return { plan: all(), said: drawn(s) ? s.textContent : '', undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show'), count: hook('card-settle-count') ? hook('card-settle-count').textContent : '', sel: picked(),
      left: LRFPanels.settleItems().map(x => x.beds), n: LRFPanels.settleItems().length };""")
    press(page, "[data-hook='card-undo']", 700)
    undone = js("return { plan: all(), sel: picked(), count: hook('card-settle-count') ? hook('card-settle-count').textContent : '' };")
    if k is not None: js(f"LRFPanels.settleItems()[0].mends[{k}].run(); return null;"); wait(400)
    direct = js("return { plan: all(), label: (A.lastChange() || {}).label || '' };"); js("A.undo(); return null;"); wait(400); quiet()
    want_said = f"{items[0]['label']}: {direct['label']}Undo"
    check("a mend pressed on the card takes the list's own step, is answered once on the card with Undo and no toast, naming the bed it mended, and the card moves on to what is next",
          k is not None and mended["plan"] != before_walk and mended["plan"] == direct["plan"] and bool(direct["label"]) and mended["said"] == want_said and mended["undo"] and not mended["toast"]
          and mended["n"] >= 1 and mended["sel"] in mended["left"][0] and mended["count"] == f"To settle 1 of {mended['n']}", [k, want_said, {x: mended[x] for x in mended if x != 'plan'}])
    check("its Undo gives the plan back as it was before the mend, and the card goes back to the bed it undid", undone["plan"] == before_walk and undone["sel"] in items[0]["beds"] and undone["count"] == f"To settle 1 of {n_settle}", {x: undone[x] for x in undone if x != 'plan'})
    # a mend that opens Edit layout: its beds picked there; Done, and the walk goes on where it was
    ko = next((i for i, m in enumerate(items[0]["mends"]) if m["opens"]), None)
    if ko is not None: press(page, f"[data-hook='card-settle-mend'] >> nth={ko}", 700)
    lay_open = js("return { on: LRFMapEdit.on(), picked: LRFMapEdit.picked().sort() };")
    press(page, "#leDone", 700)
    resumed = js("return { card: card() && card().dataset.kind, sel: picked(), walking: LRFCard.walking(), count: hook('card-settle-count') ? hook('card-settle-count').textContent : '', rings: S.plan.beds.filter(b => LRFCard.ringed(b.id)).length, plan: all() === arg };", before_walk)
    check("a mend that opens Edit layout picks every bed of the garden there, as the list's own does",
          ko is not None and lay_open["on"] and lay_open["picked"] == items[0]["mates"], [ko, lay_open, items[0]["mates"]])
    check("Done in that Edit layout and the walk goes on: the card on the bed to settle, “To settle 1 of N”, the rings still on the map, and nothing changed",
          resumed["card"] in ("bed", "planting") and resumed["sel"] in items[0]["beds"] and resumed["walking"] and resumed["count"] == f"To settle 1 of {n_settle}" and resumed["rings"] >= 2 and resumed["plan"], resumed)
    press(page, "[data-hook='card-close']", 500)
    back_d = js("return E.d2s(S.date);")
    check("× ends the walk: no bed is ringed on the map any more, and the planning date is back where the walk found it", rings() == [] and not js("return !!card();") and back_d == d0, [rings()[:5], back_d, d0])
    # walked again, with the date changed by hand on the way: × leaves the grower's date
    press(page, "#settleBadge", 300); press(page, "#looseList [data-loose='ground']", 700)
    hand = js("const d = E.addDays(S.date, 3); A.setDate(d); return E.d2s(d);"); wait(300)
    press(page, "[data-hook='card-close']", 500)
    check("a date he changed during the walk is his: × leaves it", js("return E.d2s(S.date);") == hand and rings() == [], [hand, js("return E.d2s(S.date);")])
    # the grower's date set mid-walk, then ›: × gives back the grower's date, not the walk's
    press(page, "#settleBadge", 300); press(page, "#looseList [data-loose='ground']", 700)
    hand2 = js("const d = E.addDays(S.date, 5); A.setDate(d); return E.d2s(d);"); wait(300)
    press(page, "[data-hook='card-settle-next']", 600)
    moved = js("return E.d2s(S.date);")
    press(page, "[data-hook='card-close']", 500)
    check("his date set mid-walk, then › to the next thing to settle, then ×: the date left is his, not the walk's", js("return E.d2s(S.date);") == hand2 and rings() == [], [hand2, moved, js("return E.d2s(S.date);")])
    # a walk started by a mend on a bed picked on the map gives the date back as well
    js(f"A.setDate(E.s2d('{pick['date']}')); A.select({{ type: 'bed', id: arg }}); return null;", items[0]["beds"][0]); wait(500)
    press(page, "[data-hook='card-settle-open']", 300)   # outside a walk the mends stand behind one press
    if k is not None: press(page, f"[data-hook='card-settle-mend'] >> nth={k}", 700)
    started = js("return { walking: LRFCard.walking(), d: E.d2s(S.date) };")
    press(page, "[data-hook='card-undo']", 600)
    press(page, "[data-hook='card-close']", 500)
    check("a walk started by a mend on a bed picked on the map: Undo, then ×, and the planning date is back where the walk found it",
          started["walking"] and js("return E.d2s(S.date);") == pick["date"] and rings() == [] and js("return all();") == before_walk, [started, js("return E.d2s(S.date);"), pick["date"]])
    # the grower's change of view wins: to Seeds mid-walk (with Edit layout open from a mend, and without), and the walk ends there
    press(page, "#settleBadge", 300); press(page, "#looseList [data-loose='ground']", 700)
    if ko is not None: press(page, f"[data-hook='card-settle-mend'] >> nth={ko}", 700)
    lay_mid = js("return LRFMapEdit.on();")
    js("A.setView('seeds'); return null;"); wait(600)
    on_seeds = js("return { view: S.view, walking: LRFCard.walking(), d: E.d2s(S.date) };")
    js("A.setView('map'); return null;"); wait(600)
    after_map = {"rings": rings(), "card": js("return !!card();")}
    press(page, "#settleBadge", 300); press(page, "#looseList [data-loose='ground']", 700)
    js("A.setView('seeds'); return null;"); wait(500)
    plain = js("return { view: S.view, walking: LRFCard.walking() };")
    js("A.setView('map'); return null;"); wait(500)
    check("a change of view to Seeds mid-walk, with Edit layout open from a mend or not, stays on Seeds and ends the walk: no rings when the Map is opened again, and the date given back",
          lay_mid and on_seeds["view"] == "seeds" and not on_seeds["walking"] and on_seeds["d"] == pick["date"] and after_map["rings"] == [] and plain["view"] == "seeds" and not plain["walking"] and rings() == [], [lay_mid, on_seeds, after_map, plain])
    # an answer goes only with the pick its own press made: a bed's change, then a quick press on one of its rows, and the planting's card says nothing of it
    js(f"A.setView('timeline'); A.setDate(E.s2d('{pick['date']}')); A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(500)
    before_c = js("return all() + JSON.stringify(S.plan.beds);"); quiet()
    card_menu_act("use")
    js("card().querySelector('[data-hook=\\'gc-near\\'], [data-hook=\\'gc-mate\\']').click(); LRFTimelineCard.more(); return null;"); wait(400)   # a sliver of a bar in the year
    carried = js("const s = hook('card-said'); return { kind: card() && card().dataset.kind, said: drawn(s) ? s.textContent : '', undo: drawn(hook('card-undo')) };")
    js("A.undo(); return null;"); wait(400); quiet()   # the Undo's own toast must not lie over the list opened next
    check("a change answered on a card, then a quick press on another crop of the bed's year: that crop's card says nothing of the change, and offers no Undo for it",
          carried["kind"] == "planting" and carried["said"] == "" and not carried["undo"] and js("return all() + JSON.stringify(S.plan.beds);") == before_c, carried)
    js(f"A.setDate(E.s2d('{pick['date']}')); return null;")

    # ══ a newer plan that came with this copy: a row of Loose ends, not a notice in a panel ══
    js("S.newer = { backup: '2027-01-12T09:00:00Z', held: '2026-12-01T09:00:00Z', counts: { plantings: 600 } }; LRFPanels.drawLoose(); return null;"); wait(400)
    press(page, "#settleBadge", 300)
    nw = js("return [...document.querySelectorAll('#looseList [data-loose]')].map(r => r.dataset.loose);")
    press(page, "#looseList [data-loose='newer']", 500)
    sheet = js("const d = document.querySelector('dialog[open]'); return { text: d ? d.textContent : '', keep: !!d && !!d.querySelector('[data-hook=\"newer-keep\"]') };")
    if sheet["text"]: page.keyboard.press("Escape"); wait(300)
    js("S.newer = null; LRFPanels.drawLoose(); return null;"); wait(300)
    check("with the card on, a newer plan that came with this copy is a row of Loose ends, needing him first, and opens a sheet with its two choices; no panel says it",
          nw[:1] == ["newer"] and "A newer plan came with this copy" in sheet["text"] and sheet["keep"] and not js("return panel();"), [nw, sheet])
    js("window.__gaps = A.photoGaps; A.photoGaps = () => ({ map: true, varieties: 0 }); window.__file = 0; $('photosFile').click = () => { window.__file++; }; LRFPanels.drawLoose(); return null;"); wait(400)
    press(page, "#settleBadge", 300)
    pr = js("const r = document.querySelector('#looseList [data-loose=\"photos\"]'); return { row: !!r, kind: r ? r.previousElementSibling && [...document.querySelectorAll('#looseList [data-kind], #looseList [data-loose]')].reverse().find(x => x.dataset.kind && x.compareDocumentPosition(r) & 4)?.dataset.kind : null };")
    press(page, "#looseList [data-loose='photos']", 500)
    ps = js("const d = document.querySelector('dialog[open]'); return { text: d ? d.textContent : '' };")
    press(page, "#photosCard [data-hook='photos-farm'] button", 400)
    pf = js("return window.__file;")
    page.keyboard.press("Escape"); wait(200)
    js("A.photoGaps = window.__gaps; delete $('photosFile').click; LRFPanels.drawLoose(); return null;"); wait(300)
    check("with the card on, pictures missing are a row of Loose ends, when he has a minute: it opens Photos, which names the farm photo, and its Add opens the file picker",
          pr["row"] and pr["kind"] == "minute" and "The farm from above" in ps["text"] and pf == 1, [pr, ps, pf])
    js("LRFPhotos.open(); return null;"); wait(200)
    first = page.locator("[data-hook='photos-variety']").first
    vid, before = first.get_attribute("data-id"), js("return LRFPhotos.missing();")
    dot = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000002000000020802000000fdd49a730000001049444154789c63506870002206080500180e0381e7f5dbdb0000000049454e44ae426082")
    with page.expect_file_chooser() as chosen: first.locator("button").click()
    chosen.value.set_files([{"name": "leaf.png", "mimeType": "image/png", "buffer": dot}])
    page.wait_for_function("id => !!LRFThumbs.get(id)", arg=vid, timeout=5000); wait(200)
    kept = {"missing": js("return LRFPhotos.missing();"), "listed": page.locator(f"[data-hook='photos-variety'][data-id='{vid}']").count(), "others": page.locator("[data-hook='photos-others']").count()}
    page.keyboard.press("Escape"); wait(200)
    check("a picture added to a variety on Photos is kept for that variety, which leaves the list of those with none", kept == {"missing": before - 1, "listed": 0, "others": 1}, [before, kept])
    js("A.select(null); return null;"); wait(300)

    # ══ To place's two lines, in the grower's words ══
    wt = js(f"""A.sendToWait('{PID}'); LRFPanels.openLibrary(); LRFPanels.setScope('wait'); return {{ lead: hook('waiting-lead') ? hook('waiting-lead').textContent : '', foot: hook('lib-hint') ? hook('lib-hint').textContent : '' }};""")
    wait(200)
    check("To place chosen: the line under the switch reads “Not in a bed yet, so not in the forecast, seed or sowing lists.” and the line at the library's foot “Drag one onto a bed or a row. It keeps its date.”",
          wt["lead"] == "Not in a bed yet, so not in the forecast, seed or sowing lists." and wt["foot"] == "Drag one onto a bed or a row. It keeps its date.", wt)
    js("A.undo(); LRFPanels.setScope('mine'); LRFPanels.setLibraryShut(true); A.select(null); return null;"); wait(300)

    # ══ on a phone: whatever is pressed on the card, its menu and its calendar is 44 high ══
    page.set_viewport_size({"width": 390, "height": 844}); wait(400)
    full_planner(page)
    js(f"A.setView('timeline'); A.select({{ type: 'planting', id: '{PID}' }}); LRFTimelineCard.more(); return null;"); wait(600)
    hi = lambda sel: js("const el = document.querySelector(arg); return el ? Math.round(el.getBoundingClientRect().height) : 0;", sel)
    ph = {"x": hi("[data-hook='card-close']"), "date": hi(cell("plant")), "variety": hi("[data-hook='card'] [data-hook='gc-name']"), "row": hi("[data-hook='card'] [data-hook='gc-worth']")}
    press(page, "[data-hook='card-more']", 300); ph["menu"] = hi("[data-hook='card-menu-item']"); page.keyboard.press("Escape"); wait(200)
    press(page, cell("plant"), 300); ph["day"] = hi("[data-hook='card-cal-day']"); page.keyboard.press("Escape"); wait(200)
    ph["inside"] = js("const c = card(); if (!c) return false; const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth;")
    check("on a phone (390 wide) the card stands inside the screen, and its ×, its day, name, revenue, menu and calendar days are 44 high", ph["inside"] and all(ph[k] >= 44 for k in ["x", "date", "variety", "row", "menu", "day"]), ph)
    page.set_viewport_size({"width": WIDTH, "height": 960}); wait(400)
    js("A.setView('timeline'); return null;"); wait(300)

    # ══ Find (#128) opens a bed and a planting in the Map's own card, with the tick on: no side panel ══
    def found(text, kind, id_):
        js("A.setView('timeline'); A.select(null); return null;"); wait(300)
        if not js("return LRFFind.isOpen();"): page.keyboard.press("Control+k"); wait(200)
        if page.locator("[data-hook='find-box']").count(): page.fill("[data-hook='find-box']", text); wait(300)
        row = page.locator(f"[data-hook='find-row'][data-kind='{kind}'][data-id='{id_}']")
        if not row.count():
            for _ in range(6):
                more = page.locator(f"[data-hook='find-all'][data-kind='{kind}']")
                if not more.count(): break
                more.first.click(); wait(200)
            row = page.locator(f"[data-hook='find-row'][data-kind='{kind}'][data-id='{id_}']")
        hit = row.count() > 0
        if hit: row.first.click(); wait(700)
        return {"hit": hit, **js("return { kind: (face => face && document.querySelector('[data-hook=map-drawer]').textContent ? (face.planting ? 'planting' : 'bed') : null)(LRFMapPage.acts().face()), sel: S.sel && S.sel.type + ':' + S.sel.id, panel: panel(), view: S.view, find: LRFFind.isOpen() };")}
    fb = found(pick["label"], "bed", BED)
    fp = found(pick["title"], "planting", PID)
    js("A.select(null); return null;"); wait(300)
    check("Find opens a bed and a planting from its results in the Map's card, with no side panel (tick on)",
          fb["hit"] and fb["kind"] and fb["sel"] == "bed:" + BED and not fb["panel"] and fb["view"] == "map" and fp["hit"] and fp["kind"] == "planting" and fp["sel"] == "planting:" + PID and not fp["panel"], [fb, fp])

    # ══ unticked: as before ══
    js("A.setView('timeline'); return null;"); wait(300)
    on_timeline(page, TRY, 400)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
    un = js("let kept = 'x'; try { kept = localStorage.getItem('lrf.tryCard'); } catch (_) {} return { kept, card: !!card(), panel: panel(), dims: drawn($('bedDims')), attr: document.body.dataset.card || null };")
    check("unticked, the browser keeps 0 and a bed opens in the side panel again, with nothing of the card", un["kept"] == "0" and not un["card"] and un["panel"] and un["dims"] and not un["attr"], un)
    js("A.select(null); return null;")

    # ══ Work, on a pretended day in the season (May 5 of the plan's year, ten in the morning): jobs, the sowing and a failure, each
    # recorded from the card on the one calendar, which says what a day would do before it is picked (#130, scope 3) ══
    year = js("return A.planYear();")
    page = browser.new_context(viewport={"width": WIDTH, "height": 960}).new_page()
    page.add_init_script(LATE_STAY)
    page.add_init_script(f"(() => {{ const R = Date, off = new R({year}, 4, 5, 10).getTime() - R.now(); class D extends R {{ constructor(...a) {{ if (a.length) super(...a); else super(R.now() + off); }} static now() {{ return R.now() + off; }} }} window.Date = D; try {{ localStorage.setItem('lrf.tryCard', '1'); }} catch (_) {{}} }})();")
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    open_page(); wait(400)
    strip = "const strip = t => t.replace(/\\d{4}-\\d\\d-\\d\\dT[0-9:.]+Z/g, 'T').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'U');"   # the moment a record was made, and the batch it was given
    job = js("""for (const p of S.plan.plantings) { const r = eng.calc(p); if (!r || eng.isPool(r.b) || !eng.isSoilBed(r.b) || p.failed) continue;
        const st = LRFWeek.steps(eng, p).find(st => !st.done && !st.passed && !st.seed && st.kind !== 'sow'); if (st) return { id: p.id, kind: st.kind }; } return null;""")
    today = js("return A.today();")
    def open_work(pid):
        js(f"A.setView('timeline'); A.select({{ type: 'planting', id: '{pid}' }}); LRFTimelineCard.more(); return null;"); wait(400)
        open_more()
    jr = None
    if job:
        open_work(job["id"]); before = js("return all();"); quiet()
        press(page, f"[data-hook='card-job-record'][data-job='{job['kind']}']", 300)
        dayb = page.locator(f"[data-hook='card-cal-day'][data-day='{today}']")
        says = ""
        if dayb.count(): dayb.first.hover(); wait(200); says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';"); dayb.first.click(); wait(500)
        got = js(strip + f"return {{ rec: strip(rec('{job['id']}')), said: drawn(hook('card-said')) ? hook('card-said').textContent : '', undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show'), back: drawn(hook('card-job-back')) }};")
        js("A.undo(); return null;"); wait(300)
        want = js(strip + f"A.recordWork([{{ id: '{job['id']}', kind: '{job['kind']}' }}], {{ date: '{today}' }}); const w = strip(rec('{job['id']}')); A.undo(); return w;"); wait(300)
        jr = {"says": says, "same": got["rec"] == want, "said": got["said"], "undo": got["undo"], "toast": got["toast"], "back": got["back"], "plan": js("return all();") == before}
    check("a job recorded from the card's Work on the calendar: the day says how it stands against the plan's day before it is picked, the planting gets what Tasks' own record gives it, answered on the card with Undo",
          bool(jr) and "(planned" in jr["says"] and ("late" in jr["says"] or "early" in jr["says"]) and jr["same"] and jr["undo"] and not jr["toast"] and jr["plan"], [job, jr])
    tb = None
    if job:
        open_work(job["id"]); before = js("return all();")
        js(f"A.recordWork([{{ id: '{job['id']}', kind: '{job['kind']}' }}], {{ date: '{today}' }}); return null;"); wait(400)
        press(page, f"[data-hook='card-job-back'][data-job='{job['kind']}']", 500)
        tb = {"got": js(strip + f"return strip(rec('{job['id']}'));"), "said": js("return drawn(hook('card-said')) ? hook('card-said').textContent : '';")}
        js("A.undo(); return null;"); wait(300)
        tb["want"] = js(strip + f"A.takeBackWork([{{ id: '{job['id']}', kind: '{job['kind']}' }}]); const w = strip(rec('{job['id']}')); A.undo(); return w;"); wait(300)
        js("A.undo(); return null;"); wait(300)
        tb["back"] = tb["got"] == tb["want"] and js("return all();") == before
    check("“Take back” on a recorded job in the card's Work gives the planting what Tasks' own take back gives it, said on the card", bool(tb) and tb["back"] and "taken back" in tb["said"], [job, tb])
    # a later step recorded from the card closes its sowing, never recorded: said before on the calendar and after on the card, in
    # Tasks' words, with Take seed off stock beside Undo on the card (js/sowview.js closesSowings: one reading for Tasks, the panel
    # and the card). With seed on hand (an older lot and a newer, given newest first): taken on the press only, on the day it was
    # planned, the plan's own amount from the older lot first, as a step of its own
    cs = js("""const V = LRFSowView, SL = LRFSeedLib, today = A.today(), open = t => t.state === 'open' || t.state === 'part', late = new Set(V.tasks().filter(t => t.sow && open(t) && t.due < today).flatMap(t => t.items().map(i => i.id)));
      for (const t of V.tasks().filter(t => !t.sow && open(t) && t.due === today && t.half === 'nursery')) for (const i of t.items()) if (late.has(i.id)) { const p = eng.planting(i.id), s = SL.sowing(eng, p), r = eng.calc(p);
        if (r && !eng.isPool(r.b) && s.stockUnit === 'seeds' && s.estimate >= 3) return { id: i.id, kind: i.kind, key: s.key, need: s.estimate, sow: s.kind, planned: E.d2s(s.planned), said: LRFUI.DAYS[s.planned.getDay()] + ' ' + LRFUI.day(s.planned), whole: JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) }; }
      return null;""")
    check("the card: today's nursery work holds a planting whose sowing is late and was never recorded, counted in seeds, for the check", cs, cs)
    if cs:
        old, new = cs["need"] // 3, cs["need"] * 2
        lots = "((S.plan.seedInventory || {}).lots || []).filter(l => l.key === " + json.dumps(cs["key"]) + " && l.deleted !== true).map(l => ({ id: l.id, year: l.year, q: Number(l.quantity) })).sort((a, b) => a.year - b.year)"
        js(f"""A.editStock('Seed for the check', (lib, ctx) => LRFSeedLib.addLot(LRFSeedLib.addLot(lib, {{ key: {json.dumps(cs['key'])}, unit: 'seeds', quantity: {new}, status: 'usable', year: 2026 }}, ctx), {{ key: {json.dumps(cs['key'])}, unit: 'seeds', quantity: {old}, status: 'usable', year: 2025 }}, ctx), 'check'); return null;""")
        given = js(f"return {{ lots: {lots}, plan: JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) }};")
        open_work(cs["id"]); quiet()
        press(page, f"[data-hook='card-job-record'][data-job='{cs['kind']}']", 300)
        dayb = page.locator(f"[data-hook='card-cal-day'][data-day='{today}']")
        says = ""
        if dayb.count(): dayb.first.hover(); wait(200); says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';")
        unpicked = js("return JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v);") == given["plan"]
        check("the card: before a day is picked, its calendar says that the sowing never recorded will count as done and its seed stays in stock, and nothing has changed",
              "1 sowing never recorded will count as done; its seed stays in stock" in says and unpicked, {"says": says, "unpicked": unpicked})
        if dayb.count(): dayb.first.click(); wait(700)
        step = js(f"const p = eng.planting({json.dumps(cs['id'])}), s = hook('card-said'); return {{ said: drawn(s) ? s.textContent : '', undo: drawn(hook('card-undo')) ? hook('card-undo').textContent : null, offer: hooks('card-said-action').filter(drawn).map(b => b.textContent), toast: $('toast').classList.contains('show'), lots: {lots}, done: (p.done || {{}})[{json.dumps(cs['kind'])}] || null, plan: JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) }};")
        check("the card: picked, its answer on the card says, in Tasks' words, that the sowing never recorded now counts as done and its seed stays in stock, with Undo and then Take seed off stock, and no seed has come off",
              step["done"] == today and "1 sowing never recorded now counts as done; its seed stays in stock" in step["said"] and step["undo"] == "Undo" and step["offer"] == ["Take seed off stock"] and not step["toast"] and step["lots"] == given["lots"], step)
        press(page, "[data-hook='card-said-action']", 800)
        took = js(f"const p = eng.planting({json.dumps(cs['id'])}), u = ((p.workflow || {{}}).seedUse || []), s = hook('card-said'); return {{ said: drawn(s) ? s.textContent : '', offer: hooks('card-said-action').filter(drawn).length + [...document.querySelectorAll('#toast [data-hook=\"toast-action\"]')].filter(b => b.textContent === 'Take seed off stock').length, undo: drawn(hook('card-undo')), lots: {lots}, day: (p.done || {{}})[{json.dumps(cs['sow'])}] || null, used: u.reduce((n, x) => n + (Number(x.quantity) || 0), 0), date: p.date }};")
        was_date = next(p["date"] for p in json.loads(step["plan"])["plantings"] if p["id"] == cs["id"])
        check("the card: Take seed off stock records the sowing on the day it was planned, with the plan's own amount, and moves no date", took["day"] == cs["planned"] and took["used"] == cs["need"] and took["date"] == was_date, {**took, "want": cs})
        check("the card: the seed came off the older lot first, the rest from the newer, none below zero",
              [l["q"] for l in took["lots"]] == [0, new - (cs["need"] - old)] and [l["id"] for l in took["lots"]] == [l["id"] for l in given["lots"]], {"before": given["lots"], "after": took["lots"]})
        check("the card: its answer on the card says the day and the amount in Tasks' words, with Undo alone, so the seed cannot be taken twice",
              took["said"].startswith(f"1 sowing recorded on {cs['said']}, the day it was planned · {cs['need']:,} seeds off stock") and took["undo"] and took["offer"] == 0, took)
        js("A.undo(); return null;"); wait(400)
        u1 = js(f"return {{ plan: JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v), lots: {lots} }};")
        check("the card: one Undo gives back the plan and the lots as the step left them", u1["plan"] == step["plan"] and u1["lots"] == given["lots"])
        js("A.undo(); return null;"); wait(400)
        check("the card: a second Undo gives back the plan as it was before the step", js("return JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v);") == given["plan"])
        js("A.undo(); return null;"); wait(400)   # and the lots the check gave
        check("the card: the plan is exactly as the check found it", js("return JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v);") == cs["whole"])

    def card_answer_more(cs):
        """The card's answer with two buttons (the reviewer of #133): its buttons in order, by hook and place; laid out under the
        words and covering none, at 1280 and 1707; standing as long as the page's toast would; its own Undo pressed; dropped when the
        step is undone from the header, and a stale offer pressed then draws nothing; a sowing skipped or recorded is neither said nor
        offered; a day picked before the planned sowing is the day the sowing is recorded on."""
        if not cs: return
        lots = "((S.plan.seedInventory || {}).lots || []).filter(l => l.key === " + json.dumps(cs["key"]) + " && l.deleted !== true).map(l => ({ id: l.id, year: l.year, q: Number(l.quantity) })).sort((a, b) => a.year - b.year)"
        js(f"""A.editStock('Seed for the check', (lib, ctx) => LRFSeedLib.addLot(lib, {{ key: {json.dumps(cs['key'])}, unit: 'seeds', quantity: {cs['need'] * 2}, status: 'usable', year: 2025 }}, ctx), 'check'); return null;""")
        given = js(f"return {{ lots: {lots}, plan: JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) }};")
        def step(pid, kind, day):
            open_work(pid); quiet()
            press(page, f"[data-hook='card-job-record'][data-job='{kind}']", 300)
            d = page.locator(f"[data-hook='card-cal-day'][data-day='{day}']")
            says = ""
            if d.count(): d.first.hover(); wait(200); says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';"); d.first.click(); wait(700)
            return says
        ANSWER = "const s = hook('card-said'); return { drawn: drawn(s), text: drawn(s) ? (hook('card-said-text') || s).textContent : '', buttons: drawn(s) ? [...s.querySelectorAll('button')].map(b => [b.dataset.hook, b.textContent]) : [] };"
        step(cs["id"], cs["kind"], today); t0 = __import__("time").time()
        a = js(ANSWER)
        check("the card's answer: Undo first, then Take seed off stock, read by their hooks in the order they stand",
              a["buttons"] == [["card-undo", "Undo"], ["card-said-action", "Take seed off stock"]], a)
        # laid out: every button under the last line of the words, none cut, at 1280 and at 1707
        LAYOUT = """const s = hook('card-said'), t = hook('card-said-text'); if (!drawn(s) || !t) return null; const r = document.createRange(); r.selectNodeContents(t); const lines = [...r.getClientRects()], last = lines[lines.length - 1], box = s.getBoundingClientRect();
          const bs = [...s.querySelectorAll('button')].map(b => b.getBoundingClientRect()), meets = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
          return { lines: lines.length, over: bs.filter(b => lines.some(l => meets(b, l))).length, under: bs.every(b => b.top >= last.bottom - 0.5), inside: bs.every(b => b.top >= box.top - 0.5 && b.bottom <= box.bottom + 0.5 && b.left >= box.left - 0.5 && b.right <= box.right + 0.5), cut: s.scrollHeight > s.clientHeight + 1 || t.scrollHeight > t.clientHeight + 1,
            gap: bs.length ? Math.min(...bs.map(b => b.top)) - last.bottom : null, step: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--space-8')) };"""
        laid = {}
        for w in (1280, 1707):
            page.set_viewport_size({"width": w, "height": 960}); wait(300); laid[w] = js(LAYOUT)
        page.set_viewport_size({"width": WIDTH, "height": 960}); wait(300)
        check("the card's answer with two buttons: at 1280 and at 1707 the buttons stand under the last line of its words, meet none of them, and nothing of the answer is cut",
              all(x and x["over"] == 0 and x["under"] and x["inside"] and not x["cut"] and x["step"] > 0 and x["gap"] >= x["step"] - 0.5 for x in laid.values()), laid)
        # it stands as long as the page's toast would hold an answer with two buttons, not the card's 8 s
        hold = js("return LRFUI.toastFor(2);")
        wait(max(0, int((hold / 1000 - 1.5 - (__import__("time").time() - t0)) * 1000)))
        late = js(ANSWER)
        check("the card's answer with two buttons still stands, with both, as long as the page's toast would hold it", hold > 8000 and late["drawn"] and late["buttons"] == a["buttons"], {"hold": hold, **late})
        # its own Undo, pressed: the step goes, and the plan is as before it
        press(page, "[data-hook='card-said'] [data-hook='card-undo']", 600)
        ud = js("const s = hook('card-said'); return { plan: JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v), said: drawn(s) ? s.textContent : '', offers: [...document.querySelectorAll('button')].filter(b => b.textContent === 'Take seed off stock' && drawn(b)).length, toast: $('toast').classList.contains('show') ? $('toast').textContent : '' };")
        check("the card's answer: its Undo, pressed, takes the step back: the plan is as it was before it, the card says “Undid: …”, and no offer stands anywhere",
              ud["plan"] == given["plan"] and ud["said"].startswith("Undid: ") and ud["offers"] == 0 and "Take seed off stock" not in ud["toast"], {k: ud[k] for k in ("said", "offers", "toast")})
        # an answer with one button (the offer's own) goes after about 8 s, not the two-button answer's time
        step(cs["id"], cs["kind"], today); press(page, "[data-hook='card-said-action']", 300); t1 = __import__("time").time()
        one = js(ANSWER)
        wait(max(0, int((9.3 - (__import__("time").time() - t1)) * 1000)))
        gone = js(ANSWER)
        check("the card: an answer with one button (the offer taken) is said, and is gone again by about 9 s", one["buttons"] == [["card-undo", "Undo"]] and not gone["drawn"], {"one": one, "after": gone})
        js("A.undo(); A.undo(); return null;"); wait(400)
        # a later change on the same card (its variety) while the answer shows: the answer never comes back when the later line runs out
        other = js(f"const p = eng.planting({json.dumps(cs['id'])}), v = eng.varietiesOf(p.cropId).find(v => v.id !== p.varietyId); return v ? v.id : null;")
        step(cs["id"], cs["kind"], today); t2 = __import__("time").time(); wait(800)
        if other: press(page, "[data-hook='card'] [data-hook='gc-name']", 300); press(page, f"[data-hook='gc-variety'][data-variety='{other}']", 400)
        wait(max(0, int((12.5 - (__import__("time").time() - t2)) * 1000)))
        back = js("const s = hook('card-said'); return { said: drawn(s) ? s.textContent : '', offers: [...document.querySelectorAll('button')].filter(b => b.textContent === 'Take seed off stock').length, undo: S.undo.length };")
        check("the card: the variety changed on the same card a second after the step, the step's answer never comes back: 12 s on, no answer of it and no Take seed off stock anywhere",
              bool(other) and "never recorded" not in back["said"] and back["offers"] == 0, {"other": other, **back})
        js("A.undo(); A.undo(); return null;"); wait(400)
        # two steps: a Tasks offer (14 s toast) for one planting, then the card's step for another: the old Tasks toast closes (#483),
        # its stale Undo leaves the card's step intact, and a later sowing on the other planting drops the card's answer for good
        two = js(f"""const V = LRFSowView, today = A.today(), open = t => t.state === 'open' || t.state === 'part', late = new Set(V.tasks().filter(t => t.sow && open(t) && t.due < today).flatMap(t => t.items().map(i => i.id)));
          const t = V.tasks().find(t => !t.sow && open(t) && t.due === today && t.half === 'nursery' && t.items().length === 1 && t.items()[0].id !== {json.dumps(cs['id'])} && late.has(t.items()[0].id)); return t ? {{ key: t.key, id: t.items()[0].id }} : null;""")
        tw = None
        if two:
            js("A.select(null); A.setView('sow'); return null;"); wait(800)
            js("const r = hooks('tasks-row').find(r => r.dataset.line === arg); if (r) r.scrollIntoView({ block: 'center' }); return null;", two["key"]); wait(200)
            row_tick = page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(two["key"])}] [data-hook="tasks-tick"]')
            if row_tick.count(): row_tick.click(); wait(1200)
            js("window.__staleTasksUndo = [...document.querySelectorAll('#toast [data-hook=\"toast-action\"]')].find(b => b.textContent === 'Undo') || null; return null;")
            step(cs["id"], cs["kind"], today); t3 = __import__("time").time()
            tasks_toast_gone = not js("return $('toast').classList.contains('show') || !!document.querySelector('#toast [data-hook=\"toast-action\"]');")
            js("if (window.__staleTasksUndo) window.__staleTasksUndo.click(); return null;"); wait(400)
            card_still_done = js(f"return !!((eng.planting({json.dumps(cs['id'])}).done || {{}})[{json.dumps(cs['kind'])}]);")
            js("const s = LRFSeedLib.sowing(eng, eng.planting(arg)); if (s) A.recordSowing(arg, { date: E.d2s(s.planned), follow: false }); return null;", two["id"]); wait(500)
            wait(max(0, int((11 - (__import__("time").time() - t3)) * 1000)))
            tw = {"gone": tasks_toast_gone, "kept": card_still_done, **js("const s = hook('card-said'); return { said: drawn(s) ? s.textContent : '', offers: hooks('card-said-action').filter(drawn).length, sown: !!(eng.planting(arg).done || {})[LRFSeedLib.sowing(eng, eng.planting(arg)).kind] };", two["id"])}
            for _ in range(3): js("A.undo(); return null;"); wait(300)
        check("the card: a newer step on the card closes an earlier Tasks toast, its stale Undo leaves the card's step intact, and a later step drops the card's answer for good",
              bool(tw) and tw["gone"] and tw["kept"] and tw["sown"] and "never recorded" not in tw["said"] and tw["offers"] == 0, {"subject": two, **(tw or {})})
        check("the card: the plan is as it was after the answers' walks", js("return JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v);") == given["plan"], None)
        # undone from the header while the answer shows: the answer goes, as the page's toast does; a stale offer pressed draws nothing
        step(cs["id"], cs["kind"], today)
        js("window.__offer = hook('card-said-action') || null; return null;")
        press(page, "#undoBtn", 600)
        st = js(f"const p = eng.planting({json.dumps(cs['id'])}); return {{ offer: hooks('card-said-action').filter(drawn).length, undo: drawn(hook('card-undo')) && hook('card-said').textContent.includes('never recorded'), plan: JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) }};")
        check("the card: the step undone from the header, its answer goes, with its Undo and its offer", st["offer"] == 0 and not st["undo"] and st["plan"] == given["plan"], {k: st[k] for k in ("offer", "undo")})
        js("if (window.__offer) window.__offer.click(); return null;"); wait(600)
        stale = js(f"const p = eng.planting({json.dumps(cs['id'])}); return {{ sown: (p.done || {{}})[{json.dumps(cs['sow'])}] || null, lots: {lots}, plan: JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) }};")
        check("the card: a stale Take seed off stock pressed after the step was undone records no sowing and draws no seed", js("return !!window.__offer;") and stale["sown"] is None and stale["lots"] == given["lots"] and stale["plan"] == given["plan"], stale)
        # a sowing skipped, and a sowing recorded: neither said before nor after, nor offered
        for how in ("skipped", "recorded"):
            js(f"""const p = eng.planting({json.dumps(cs['id'])}); if ('{how}' === 'skipped') A.skipWork([{{ id: p.id, kind: {json.dumps(cs['sow'])} }}], A.today()); else A.recordSowing(p.id, {{ date: {json.dumps(cs['planned'])} }}); return null;"""); wait(300)
            says = step(cs["id"], cs["kind"], today); b = js(ANSWER)
            check(f"the card: a sowing {how} is not said before the step, nor after it, and nothing is offered", "never recorded" not in says and b["drawn"] and "never recorded" not in b["text"] and b["buttons"] == [["card-undo", "Undo"]], {"says": says, **b})
            js("A.undo(); A.undo(); return null;"); wait(400)
        check("the card: the plan is as it was, after the sowing skipped and recorded", js("return JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v);") == given["plan"])
        js("A.undo(); return null;"); wait(400)   # the lot the check gave
        # a day picked on the card's calendar before the planned sowing: the sowing is recorded on that day, and said so
        ea = js("""const V = LRFSowView, SL = LRFSeedLib, today = A.today(), open = t => t.state === 'open' || t.state === 'part';
          for (const t of V.tasks().filter(t => t.half === 'nursery' && !t.sow && open(t) && t.due > today)) for (const i of t.items()) { const p = eng.planting(i.id), s = SL.sowing(eng, p), r = eng.calc(p);
            if (r && !eng.isPool(r.b) && s && !s.done && !s.sown && s.stockUnit === 'seeds' && E.d2s(s.planned) > today && SL.onTasks(eng, p, A.planYear())) return { id: i.id, kind: i.kind, sow: s.kind, day: E.d2s(E.addDays(E.s2d(today), -2)), plan: JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) }; }
          return null;""")
        check("the card: a planting whose sowing is planned after today has a later step to record now, for the check", ea, ea)
        if ea:
            step(ea["id"], ea["kind"], ea["day"])
            press(page, "[data-hook='card-said-action']", 700)
            er = js(f"const p = eng.planting({json.dumps(ea['id'])}), s = hook('card-said'); return {{ day: (p.done || {{}})[{json.dumps(ea['sow'])}] || null, said: drawn(s) ? s.textContent : '' }};")
            check("the card: a day picked before the planned sowing is the day the sowing is recorded on, and the answer says it is the day of the step that followed", er["day"] == ea["day"] and "the day of the step that followed" in er["said"], {**er, "want": ea["day"]})
            js("A.undo(); A.undo(); return null;"); wait(400)
            check("the card: the plan is exactly as found, after the day picked early", js("return JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v);") == ea["plan"])
    card_answer_more(cs)
    sow = js("""for (const p of S.plan.plantings) { const r = eng.calc(p), s = A.sowingOf(p); if (!r || eng.isPool(r.b) || p.failed || !s || s.done || s.sown || s.failed || (s.unit !== 'seeds' && s.unit !== 'g')) continue;
        if (E.d2s(s.planned) > A.today()) return { id: p.id }; } return null;""")
    sr = None
    if sow:
        open_work(sow["id"]); before = js("return all();"); quiet()
        page.locator("[data-hook='card-sow-quantity']").fill("7"); wait(100)
        press(page, "[data-hook='card-sow-record']", 300)
        dayb = page.locator(f"[data-hook='card-cal-day'][data-day='{today}']")
        says = ""
        if dayb.count(): dayb.first.hover(); wait(200); says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';"); dayb.first.click(); wait(500)
        got = js(strip + f"return {{ rec: strip(rec('{sow['id']}')), inv: strip(JSON.stringify(S.plan.seedInventory || null)), undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show') }};")
        js("A.undo(); return null;"); wait(300)
        want = js(strip + f"A.recordSowing('{sow['id']}', {{ date: '{today}', quantity: '7' }}); const w = {{ rec: strip(rec('{sow['id']}')), inv: strip(JSON.stringify(S.plan.seedInventory || null)) }}; A.undo(); return w;"); wait(300)
        sr = {"says": says, "rec": got["rec"] == want["rec"], "inv": got["inv"] == want["inv"], "undo": got["undo"], "toast": got["toast"], "plan": js("return all();") == before}
    check("a sowing recorded from the card with the seed typed: the calendar says the day against the plan's and what stock is left before it is picked, and the planting and the seed get what the panel's Record gives them, with Undo on the card",
          bool(sr) and "(planned" in sr["says"] and ("left after this" in sr["says"] or "on hand" in sr["says"]) and sr["rec"] and sr["inv"] and sr["undo"] and not sr["toast"] and sr["plan"], [sow, sr])
    sb = None
    if sow:
        before = js("return all();")
        js(f"A.recordSowing('{sow['id']}', {{ date: '{today}', quantity: '7' }}); return null;"); wait(300)
        open_work(sow["id"]); quiet()
        press(page, "[data-hook='card-sow-back']", 500)
        sb = {"got": js(strip + f"return {{ rec: strip(rec('{sow['id']}')), inv: strip(JSON.stringify(S.plan.seedInventory || null)) }};"), "undo": js("return drawn(hook('card-undo'));"), "toast": js("return $('toast').classList.contains('show');")}
        js("A.undo(); return null;"); wait(300)
        sb["want"] = js(strip + f"A.takeBackSowing('{sow['id']}'); const w = {{ rec: strip(rec('{sow['id']}')), inv: strip(JSON.stringify(S.plan.seedInventory || null)) }}; A.undo(); return w;"); wait(300)
        js("A.undo(); return null;"); wait(300)
        sb["back"] = js("return all();") == before
    check("“Take it back” on a recorded sowing in the card's Work gives the planting and the seed what the panel's own gives them, with Undo on the card",
          bool(sb) and sb["got"] == sb["want"] and sb["undo"] and not sb["toast"] and sb["back"], sb)
    def after_failure():
        """What goes in the bed now is asked next, and has a check of its own."""
        if page.locator("[data-hook='fail-page']").count(): page.keyboard.press("Escape"); wait(400)
    fail = js("""for (const p of S.plan.plantings) { const r = eng.calc(p); if (!r || eng.isPool(r.b) || !eng.isSoilBed(r.b) || p.failed) continue; const g = A.failedRange(p); if (g && g.lo < g.hi) return { id: p.id, lo: g.lo, hi: g.hi }; } return null;""")
    fr = None
    if fail:
        js(f"A.setView('timeline'); A.select({{ type: 'planting', id: '{fail['id']}' }}); LRFTimelineCard.more(); return null;"); wait(400)
        before = js("return all();"); quiet()
        press(page, "[data-hook='card-more']", 300)
        item = page.locator("[data-hook='card-menu-item'][data-act='fail']")
        hasitem = item.count() > 0
        if hasitem: item.first.click(); wait(500)
        cal = js("""const c = document.querySelector('[data-hook="card-cal"][data-use="card-fail-cal"]');
          if (!c) return { cal: false, off: 0 };
          const en = c.querySelector('[data-hook="card-cal-day"]:not(:disabled)');
          const dis = c.querySelector('[data-hook="card-cal-day"]:disabled');
          const es = en && getComputedStyle(en), ds = dis && getComputedStyle(dis);
          return { cal: true, off: [...c.querySelectorAll('[data-hook="card-cal-day"]')].filter(b => b.disabled && b.dataset.day > arg).length,
            distinct: !!(es && ds && es.color !== ds.color && ds.cursor === 'default'), enBg: es ? es.backgroundColor : '' };""", fail["hi"])
        dis_hover_bg = ""
        dis_day = page.locator("[data-hook='card-cal'][data-use='card-fail-cal'] [data-hook='card-cal-day']:disabled")
        if dis_day.count():
            dis_day.first.hover(); wait(100)
            dis_hover_bg = dis_day.first.evaluate("el => getComputedStyle(el).backgroundColor")
        dayb = page.locator(f"[data-hook='card-cal-day'][data-day='{fail['hi']}']")
        says = ""
        if dayb.count(): dayb.first.hover(); wait(200); says = js("const s = hook('card-fail-says'); return s ? s.textContent : '';"); dayb.first.click(); wait(500)
        after_failure()
        got = js(f"const p = eng.planting('{fail['id']}'); return {{ on: p.failed && p.failed.on, line: drawn(hook('card-failed')) ? hook('card-failed').textContent : '', back: drawn(hook('card-failed-back')), undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show') }};")
        press(page, "[data-hook='card-failed-back']", 500)
        off = js(f"const p = eng.planting('{fail['id']}'); return !p.failed;")
        js("A.undo(); A.undo(); return null;"); wait(300)
        fr = {"item": hasitem, "cal": cal, "dis_hover_bg": dis_hover_bg, "says": says, "got": got, "off": off, "plan": js("return all();") == before}
    check("“Mark as failed…” in the card's “⋯” opens the calendar on the days it can have failed, which says what that day would do before it is picked; picked, the card says it failed under its head, with its way back, and Undo",
          bool(fr) and fr["item"] and fr["cal"]["cal"] and "Its bed is free from" in fr["says"] and fr["got"]["on"] == fail["hi"] and "Failed" in fr["got"]["line"] and fr["got"]["back"] and fr["got"]["undo"] and not fr["got"]["toast"], [fail, fr])
    check("disabled days in the failure calendar look off and do not fill dark when pointed at",
          bool(fr) and (fr["cal"]["off"] == 0 or (fr["cal"]["distinct"] and fr["dis_hover_bg"] == fr["cal"]["enBg"])), fr and {"cal": fr["cal"], "hover": fr["dis_hover_bg"]})
    check("“Take the mark off” on a failed planting's card takes it off, and Undo gives the plan back", bool(fr) and fr["off"] and fr["plan"], fr)
    if fail:
        open_work(fail["id"])
    fw = js("const b = hook('card-fail'); return { foot: drawn(b) && !!b.closest('[data-hook=\"gc-more\"]') };")
    check("“Mark as failed…” stands under every figure and step too", fw["foot"], fw)
    # a planting that failed frees its ground: an opening on the bed's card, which opens in the card; Undo, and separately "Take the
    # mark off", give the planting back and the plan as it was (the project's rule for this build, with Tasks in)
    fo = None
    if fail:
        before = js("return all();")
        js(f"A.setView('timeline'); A.select({{ type: 'planting', id: '{fail['id']}' }}); LRFTimelineCard.more(); return null;"); wait(400)
        press(page, "[data-hook='card-more']", 300); press(page, "[data-hook='card-menu-item'][data-act='fail']", 500)
        press(page, f"[data-hook='card-cal-day'][data-day='{fail['hi']}']", 600)
        after_failure()
        bed_of = js(f"return eng.planting('{fail['id']}').bedId;")
        js(f"A.select({{ type: 'bed', id: '{bed_of}' }}); return null;"); wait(500)
        o = js(f"const o = LRFSuccession.openings(eng, {{ bedId: '{bed_of}', empty: true }}).find(o => E.d2s(o.from) === '{fail['hi']}'); return o ? o.id : null;")
        shown = bool(o)
        if shown: open_ground(bed_of, o)
        opened = js("return { kind: card() && card().dataset.kind, sel: S.sel && S.sel.type, panel: panel() };")
        js("A.undo(); return null;"); wait(400)
        undone = js("return all();") == before
        js(f"A.select({{ type: 'planting', id: '{fail['id']}' }}); LRFTimelineCard.more(); return null;"); wait(400)
        press(page, "[data-hook='card-more']", 300); press(page, "[data-hook='card-menu-item'][data-act='fail']", 500)
        press(page, f"[data-hook='card-cal-day'][data-day='{fail['hi']}']", 600)
        after_failure()
        press(page, "[data-hook='card-failed-back']", 500)
        off_same = js("return all();") == before
        js("A.undo(); A.undo(); return null;"); wait(400)
        fo = {"opening": o, "shown": shown, "opened": opened, "undone": undone, "off_same": off_same, "back": js("return all();") == before}
    check("a planting marked failed on its card leaves its ground an opening, which opens in the card; Undo, and separately “Take the mark off”, give the plan back as it was",
          bool(fo) and fo["shown"] and fo["opened"]["kind"] == "opening" and fo["opened"]["sel"] == "opening" and not fo["opened"]["panel"] and fo["undone"] and fo["off_same"] and fo["back"], [fail, fo])
    # Tasks' "Show on the map" opens the planting in the Map's card with the tick on (#129 taken in)
    js("A.select(null); A.setView('sow'); return null;"); wait(800)
    tk = None
    for k in range(js("return document.querySelectorAll('#swWrap [data-act=\"open\"]').length;") or 0):
        page.locator("#swWrap [data-act='open']").nth(k).click(); wait(300)
        if page.locator("#swWrap [data-act='map']").count(): break
    if page.locator("#swWrap [data-act='map']").count():
        page.locator("#swWrap [data-act='map']").first.click(); wait(800)
        tk = js("return { view: S.view, kind: (face => face && document.querySelector('[data-hook=map-drawer]').textContent ? (face.planting ? 'planting' : 'bed') : null)(LRFMapPage.acts().face()), sel: S.sel && S.sel.type, panel: panel() };")
    check("on Tasks, “Show on the map” opens the planting's card on the Map, with no side panel (tick on)",
          bool(tk) and tk["view"] == "map" and tk["kind"] == "planting" and tk["sel"] == "planting" and not tk["panel"], tk)
    # #486: showing or hiding the card's message never shifts any field inside the card
    steady = {}
    js(f"A.setView('timeline'); A.select({{ type: 'planting', id: '{PID}' }}); LRFTimelineCard.more(); return null;"); wait(400)
    for w in (1280, 1707):
        page.set_viewport_size({"width": w, "height": 960}); wait(300)
        before_y = js("""const d = card().querySelector('[data-cell="plant"]'), v = hook('gc-name'), s = hook('card-said');
          return d && v ? { date: d.getBoundingClientRect().top, variety: v.getBoundingClientRect().top, said: drawn(s) } : null;""")
        card_variety(); wait(100)
        during_y = js("""const d = card().querySelector('[data-cell="plant"]'), v = hook('gc-name'), s = hook('card-said');
          return d && v ? { date: d.getBoundingClientRect().top, variety: v.getBoundingClientRect().top,
            said: drawn(s) } : null;""")
        if w == 1707:
            page.wait_for_function("() => { const s = document.querySelector('[data-hook=\"card-said\"]'); return !s || s.hidden; }", timeout=12000)
            gone_y = js("""const d = card().querySelector('[data-cell="plant"]'), v = hook('gc-name'), s = hook('card-said');
              return d && v ? { date: d.getBoundingClientRect().top, variety: v.getBoundingClientRect().top, said: drawn(s) } : null;""")
        else:
            gone_y = None
        js("A.undo(); return null;"); wait(350)
        steady[w] = {"before": before_y, "during": during_y, "gone": gone_y}
    page.set_viewport_size({"width": WIDTH, "height": 960}); wait(300)
    check("#486: the card's fields do not move when its message comes or goes at 1280 and 1707",
          all(x["before"] and x["during"] and x["during"]["said"]
              and abs(x["during"]["date"] - x["before"]["date"]) <= 0.5
              and abs(x["during"]["variety"] - x["before"]["variety"]) <= 0.5
              for x in steady.values())
          and steady[1707]["gone"] and not steady[1707]["gone"]["said"]
          and abs(steady[1707]["gone"]["date"] - steady[1707]["before"]["date"]) <= 0.5
          and abs(steady[1707]["gone"]["variety"] - steady[1707]["before"]["variety"]) <= 0.5, steady)
    # #533: multi-line single-Undo card message never overlaps its text at 1366, and card-sums amount × price agrees with shown dollars
    page.set_viewport_size({"width": 1366, "height": 900}); wait(250)
    js(f"A.setView('timeline'); A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(300)
    card_menu_act("use")
    one_said = js("""const s = hook('card-said'), t = hook('card-said-text'), u = hook('card-undo');
      if (!drawn(s) || !t || !u) return null;
      const r = document.createRange(); r.selectNodeContents(t);
      const lines = [...r.getClientRects()], ub = u.getBoundingClientRect();
      const over = lines.filter(l => l.left < ub.right - 0.5 && ub.left < l.right - 0.5 && l.top < ub.bottom - 0.5 && ub.top < l.bottom - 0.5).length;
      return { lines: lines.length, over };""")
    js("A.undo(); return null;"); wait(250)
    page.set_viewport_size({"width": WIDTH, "height": 960}); wait(200)
    check("a multi-line card message with Undo never covers its text at 1366",
          bool(one_said) and one_said["lines"] >= 2 and one_said["over"] == 0, one_said)
    sums_agree = js("""const F = LRFForecast; let tested = 0; const bad = [];
      for (const p of S.plan.plantings) {
        const r = eng.calc(p); if (!r || eng.isPool(r.b)) continue;
        const y = eng.yieldOf(p, r); if (!y || F.useOf(eng, p).personal) continue;
        const parts = eng.soldOf(p, r, y) || [y];
        if (!parts.some(x => x.price > 0 && x.units > 0 && Math.round(F.shown(x.units) * x.price) !== Math.round(x.units * x.price))) continue;
        A.select({ type: 'planting', id: p.id }); LRFTimelineCard.more();
        if (!hook('gc-more')) hook('gc-worth').click();
        const lines = parts.length > 1 ? [...hook('gc-sold').querySelectorAll('li b')].map(b => b.textContent) : [];
        tested++;
        for (let i = 0; i < lines.length; i++) {
          const x = parts[i]; if (!(x.price > 0) || !(x.units > 0)) continue;
          const m = lines[i].match(/([\\d,.]+)(?:\\s+[^$]+?)?\\s+at\\s+\\$([\\d,.]+)\\s+·\\s+\\$([\\d,.]+)/);
          const amt = m ? parseFloat(m[1].replace(/,/g, '')) : NaN;
          const pr = m ? parseFloat(m[2].replace(/,/g, '')) : NaN;
          const dol = m ? parseFloat(m[3].replace(/,/g, '')) : NaN;
          if (!m || Math.round(amt * pr) !== dol || dol !== Math.round(x.units * x.price)) bad.push({ id: p.id, seg: lines[i], want: Math.round(x.units * x.price) });
        }
        if (parts.length === 1) {   // one thing sold: the amount on the face and the dollars over it agree with its price
          const n = parseFloat(((hook('gc-worth').querySelector('span') || {}).textContent || '').replace(/,/g, ''));
          if (Math.round(n * parts[0].price) !== Math.round(parts[0].units * parts[0].price)) bad.push({ id: p.id, amount: n, want: Math.round(parts[0].units * parts[0].price) });
        }
        if (tested >= 12) break;
      }
      A.select(null);
      return { tested, bad };""")
    check("the planting card's shown amount × price agrees with its rounded dollars without changing the figure",
          sums_agree["tested"] >= 5 and not sums_agree["bad"], sums_agree)
    browser.close()

with sync_playwright() as pw:
    try: run(pw)
    except Exception as e:  # noqa: BLE001 — a check that stops says why, as a failed line
        import traceback
        check("the check ran to its end", False, repr(e)[:400] + " at lines " + str([f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename == __file__]))
finish()
