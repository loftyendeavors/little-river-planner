"""A date typed with the keyboard, in a real browser.
A browser says `change` after every key that leaves a whole date in a date field. The map's date, a run's two dates on
Successions and a waiting planting's date each drew their view again on `change`, so the field was taken away after the first
key and the rest of the date went nowhere: 06/01/2027 came out as 01/14/2027. (From #139 the map's date opens the planner's calendar, with the
date typed in a box at its head.) A typed date is now taken when its eighth
digit is in, on Enter, on leaving the field, or when the pointer moves off the field (UI.dateTyped, js/ui.js); a date picked
from the calendar is taken at once, as before. Where the view is drawn again the focus stays with the field.
Every subject is found on the plan the page was given; the dates typed are days of the plan's own year.
usage: python3 -I typed_dates_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1280, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import on_timeline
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

# a field as it stands: its value, whether it holds the focus, whether it is still on the page
AT = "(sel) => { const el = document.querySelector(sel); return el ? { value: el.value, focused: document.activeElement === el } : null; }"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": WIDTH, "height": 900}, locale="en-US")
    page.add_init_script(SIDE_PANEL)
    page.on("pageerror", lambda e: errors.append(str(e)[:300]))
    page.set_default_timeout(20000)
    try:
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000)
        if backup:
            page.set_input_files("#importFile", backup); page.wait_for_function("!LRFApp.isSample()", timeout=60000); page.wait_for_timeout(1200)
        year = page.evaluate("LRFApp.planYear()")
        iso = lambda m, d: "%d-%02d-%02d" % (year, m, d)
        keys = lambda m, d: "%02d%02d%d" % (m, d, year)          # as a keyboard types it into a field that reads month, day, year
        def leave():
            page.evaluate("document.activeElement && document.activeElement.blur()"); page.mouse.move(2, 2); page.wait_for_timeout(120)
        def type_into(sel, text):
            leave(); page.focus(sel); page.keyboard.type(text, delay=35); page.wait_for_timeout(200)
            return page.evaluate(AT, sel)

        # ── the map's date ──
        page.evaluate("LRFApp.setView('timeline')"); page.wait_for_timeout(300)
        # the map's date opens the planner's calendar (#139), with the date typed in a box at its head
        on_timeline(page, '[data-hook="tl-strip"]')   # the date stands in the season strip
        page.click('[data-hook="map-date"]'); page.wait_for_timeout(250)
        check("a subject: the map's date typed, in a box at the head of its calendar", page.evaluate(AT, "#datePick") is not None, page.evaluate("!!document.querySelector('[data-hook=card-cal]')"))
        got = type_into("#datePick", keys(8, 17)); app = page.evaluate("LRFEngine.d2s(LRFApp.state.date)")
        check("the map's date typed through with the keyboard is the date typed, taken when its last digit is in, and the field still holds the focus", got == {"value": iso(8, 17), "focused": True} and app == iso(8, 17), [got, app])
        # one part of it changed (the day, by an arrow key): nothing is taken while the grower is still in the field
        leave(); page.focus("#datePick"); page.keyboard.press("ArrowRight"); page.keyboard.press("ArrowUp"); page.wait_for_timeout(200)
        mid = [page.evaluate(AT, "#datePick"), page.evaluate("LRFEngine.d2s(LRFApp.state.date)")]
        page.keyboard.press("Enter"); page.wait_for_timeout(200)
        end = page.evaluate("LRFEngine.d2s(LRFApp.state.date)")
        check("a day stepped with an arrow key is held in the field, and taken on Enter", mid[0] == {"value": iso(8, 18), "focused": True} and mid[1] == iso(8, 17) and end == iso(8, 18), [mid, end])
        leave(); page.focus("#datePick"); page.keyboard.press("ArrowRight"); page.keyboard.press("ArrowUp"); page.wait_for_timeout(150)
        held = page.evaluate("LRFEngine.d2s(LRFApp.state.date)")
        page.evaluate("document.activeElement.blur()"); page.wait_for_timeout(200)
        check("and on leaving the field", held == iso(8, 18) and page.evaluate("LRFEngine.d2s(LRFApp.state.date)") == iso(8, 19), [held, page.evaluate("LRFEngine.d2s(LRFApp.state.date)")])
        page.focus("#datePick"); page.keyboard.press("ArrowRight"); page.keyboard.press("ArrowUp"); page.wait_for_timeout(150)
        held = page.evaluate("LRFEngine.d2s(LRFApp.state.date)")
        page.mouse.move(WIDTH // 2, 420); page.mouse.move(WIDTH // 2 + 6, 426); page.wait_for_timeout(200)
        check("and when the pointer moves off the field, before any press", held == iso(8, 19) and page.evaluate("LRFEngine.d2s(LRFApp.state.date)") == iso(8, 20), [held, page.evaluate("LRFEngine.d2s(LRFApp.state.date)")])
        # picked, not typed: a change with no key before it is taken at once
        leave(); page.focus("#datePick"); page.keyboard.press("ArrowRight")   # a key first, then a press on the field: what follows the press is a pick
        picked = page.evaluate("(v) => { const el = document.getElementById('datePick'); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return LRFEngine.d2s(LRFApp.state.date); }", iso(5, 4))
        check("a date picked from the calendar is taken at once, inside the change itself, even after a key in the field", picked == iso(5, 4), picked)

        # ── a run's two dates, on Successions: the page is drawn again when a date is taken ──
        page.evaluate("LRFApp.setView('succession')"); page.wait_for_timeout(500)
        if not page.evaluate("!!document.querySelector('[data-hook=\"succ-from\"]')"):
            page.click('[data-hook="succ-new"]'); page.wait_for_timeout(400)
        if page.evaluate("!!document.querySelector('[data-hook=\"succ-ask\"]')"):   # a new run asks for its crop first (0.99)
            page.locator('[data-hook="succ-crop"]').select_option(index=1); page.wait_for_timeout(500)
        FROM, TO = '[data-hook="succ-from"]', '[data-hook="succ-to"]'
        check("a subject: a run being planned, with its two dates", page.evaluate(AT, FROM) is not None and page.evaluate(AT, TO) is not None, page.evaluate("document.querySelector('#suWrap').innerText.slice(0, 200)"))
        a = type_into(FROM, keys(6, 1)); b = type_into(TO, keys(7, 31))
        draft = page.evaluate("[LRFSuccessions.state.D.from, LRFSuccessions.state.D.to]")
        check("a run's first and last dates typed through are the dates typed, in the fields and in the run", a["value"] == iso(6, 1) and b["value"] == iso(7, 31) and draft == [iso(6, 1), iso(7, 31)], [a, b, draft])
        check("and the field typed into still holds the focus after the page was drawn again", a["focused"] and b["focused"], [a, b])
        # from one date field straight to the other with Tab: the first is taken as it is left, and the focus lands in the other
        leave(); page.focus(FROM); page.keyboard.press("ArrowRight"); page.keyboard.press("ArrowUp"); page.wait_for_timeout(120)
        page.evaluate("(sel) => document.querySelector(sel).focus()", TO); page.wait_for_timeout(250)
        moved = [page.evaluate("LRFSuccessions.state.D.from"), page.evaluate(AT, TO)]
        check("leaving one date for the other takes the first, and the other holds the focus on the page as drawn again", moved[0] == iso(6, 2) and moved[1] == {"value": iso(7, 31), "focused": True}, moved)
        # ── a waiting planting's date, in its panel: the panel is drawn again when the date is taken ──
        page.evaluate("LRFApp.setView('timeline')"); page.wait_for_timeout(300)
        wid = page.evaluate("""(() => { const A = LRFApp; let w = A.waiting()[0];
          if (!w) { const p = A.state.plan.plantings.find(p => !p.liveTray && !p.done && !p.run && !p.bedLayout); if (p && A.sendToWait(p.id)) w = A.waiting().find(x => x.id === p.id) || A.waiting()[0]; }
          if (!w) return null; A.select({ type: 'waiting', id: w.id }); return w.id; })()"""); page.wait_for_timeout(400)
        check("a subject: a planting that waits to be placed, its panel open with its date", bool(wid) and page.evaluate(AT, "#wtDate") is not None, wid)
        if wid and page.evaluate(AT, "#wtDate") is not None:
            w = type_into("#wtDate", keys(7, 9)); kept = page.evaluate("(id) => (LRFApp.waitingOne(id) || {}).date", wid)
            check("a waiting planting's date typed through is the date typed, and its field still holds the focus", w == {"value": iso(7, 9), "focused": True} and kept == iso(7, 9), [w, kept])
        else: check("a waiting planting's date typed through is the date typed, and its field still holds the focus", False, "no subject")
        # ── a planting's date in its panel (js/panels.js), and a crop tried in an opening (js/ahead.js): each drawn again when its date is taken ──
        keyed = lambda v: "%s%s%s" % (v[5:7], v[8:10], v[0:4])   # an ISO day as a keyboard types it
        sub = page.evaluate("""(() => { const A = LRFApp, E = LRFEngine, eng = A.state.engine, y = A.planYear();
          // a day twelve days on where the planting runs into nothing, so that the move is taken
          const free = p => { const q = { ...p, date: E.d2s(E.addDays(E.s2d(p.date), 12)) }, b = eng.calc(q); return b && !eng.conflicts(q, b).length && E.s2d(q.date).getFullYear() === y ? q.date : null; };
          const p = A.state.plan.plantings.find(p => !p.liveTray && !p.done && !p.run && !p.bedLayout && !p.sowOn && eng.calc(p) && E.s2d(p.date).getFullYear() === y && E.s2d(p.date).getMonth() < 9 && eng.calc(p).sow == null && free(p));
          if (!p) return null; A.setView('timeline'); A.select({ type: 'planting', id: p.id }); return { id: p.id, to: free(p) }; })()"""); page.wait_for_timeout(400)
        check("a subject: a planting with its panel open, its date in the plan's year", bool(sub) and page.evaluate(AT, "#fDate") is not None, sub)
        if sub and page.evaluate(AT, "#fDate") is not None:
            f = type_into("#fDate", keyed(sub["to"])); kept = page.evaluate("(id) => LRFApp.state.engine.planting(id).date", sub["id"])
            check("a planting's date typed through in its panel is the date typed, and its field still holds the focus", f == {"value": sub["to"], "focused": True} and kept == sub["to"], [f, kept, sub])
            if kept == sub["to"]: page.evaluate("LRFApp.undo()"); page.wait_for_timeout(200)
        else: check("a planting's date typed through in its panel is the date typed, and its field still holds the focus", False, "no subject")
        osub = page.evaluate("""(() => { const S = LRFSuccession, E = LRFEngine, eng = LRFApp.state.engine;
          for (const o of S.openings(eng, { empty: true })) for (const t of S.fits(eng, o)) for (let k = 3; k < 30; k++) { const d = E.addDays(t.r.field, k); if (d > o.to) break; const u = S.tryCrop(eng, o, t.crop, { date: E.d2s(d) }); if (u.ok) return { id: o.id, bedId: o.bed.id, crop: t.crop.id, date: E.d2s(d) }; }
          return null; })()""")
        check("a subject: an opening with a crop that fits on a later day", bool(osub), osub)
        if osub:
            page.evaluate("s => { LRFAhead.state.O.mine = true; LRFAhead.state.O.all = true; LRFApp.select({ type: 'opening', id: s.id, bedId: s.bedId }); }", osub); page.wait_for_timeout(400)
            if page.query_selector('#ahMore'): page.click('#ahMore'); page.wait_for_timeout(150)
            page.evaluate("s => { const c = document.querySelector(`#ahFits .ah-fit[data-crop=\"${s.crop}\"]`); if (c) c.click(); }", osub); page.wait_for_timeout(300)
            o = type_into("#ahDate", keyed(osub["date"])) if page.evaluate(AT, "#ahDate") else None
            check("a crop's date typed through in an opening is the date typed, and its field still holds the focus", o == {"value": osub["date"], "focused": True} and page.evaluate("LRFAhead.state.O.pick && LRFAhead.state.O.pick.date") == osub["date"], [o, osub])
        else: check("a crop's date typed through in an opening is the date typed, and its field still holds the focus", False, "no subject")
        page.screenshot(path=str(shots / "typed-dates.png"))
        check("no error on the page", errors == [], errors[:3])
    except Exception as e:
        check("the check ran to its end", False, repr(e)[:300])
    finish()
