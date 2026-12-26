"""Step 5a in a real browser: the Week view (sowing and the other jobs), recording on the real day, what a late job pushes
and how that is said first, taking back, the plan of record, the planting's own schedule, the printed sheet, the phone page.
The page is told it is Wednesday May 5 of the plan's year, so there is a past to record and a future that is a plan.
usage: python3 -I step5a_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1480, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import go, save_menu, full_planner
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
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}))
    sys.stdout.flush(); os._exit(1 if failed else 0)
def fake(y, m=5, day=5):   # the page's clock: Wednesday May 5 of the plan's year unless a check says another day, ten in the morning
    return f"(() => {{ const R = Date, off = new R({y}, {m - 1}, {day}, 10).getTime() - R.now(); class D extends R {{ constructor(...a) {{ if (a.length) super(...a); else super(R.now() + off); }} static now() {{ return R.now() + off; }} }} window.Date = D; }})();"
PRE = "const A = LRFApp, S = A.state, E = LRFEngine, V = LRFSowView, W = LRFWeek, SL = LRFSeedLib, T = LRFTrays, $ = id => document.getElementById(id), now = T.monday(A.today());"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    def open_page(width, height, year=2027):
        ctx = browser.new_context(viewport={"width": width, "height": height}, color_scheme="light")
        ctx.add_init_script(SIDE_PANEL)
        page = ctx.new_page(); page.add_init_script(fake(year))
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(900)
        if backup:
            page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
            if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); page.wait_for_timeout(1200)
        return ctx, page
    def catching_up():
        """#779: Mark all done with one day for all never finishes work that an earlier job of the same step has just pushed past
        that day. On April 8, at a phone's width, two lettuces with their sowing (Mar 17) and hardening off (Apr 7) both late."""
        ctx, page = open_page(390, 844)
        ctx.pages[0].close(); errs = len(errors)
        def at(month, day):
            p = ctx.new_page(); p.add_init_script(fake(2027, month, day))
            p.on("pageerror", lambda e: errors.append(str(e)))
            p.goto(url); p.wait_for_function("window.LRFApp && LRFApp.state.ready"); p.wait_for_timeout(1200)
            return p
        page = at(4, 8)
        js = lambda body, p=None: (p or page).evaluate("(() => { " + PRE + " " + body + " })()")
        wait = lambda ms=500: page.wait_for_timeout(ms)
        IDS = "['p0001', 'p0002']"
        STATE = f"return Object.fromEntries({IDS}.map(id => {{ const p = S.engine.planting(id); return [id, {{ done: p.done || {{}}, date: p.date, harden: E.d2s(W.step(S.engine, p, 'harden').planned) }}]; }}));"
        PLAN = "return JSON.stringify(S.plan);"
        TOAST = "return (document.querySelector('.toast') || {}).textContent || '';"
        # every other late job is skipped, so that the group holds these two plantings alone
        js(f"""A.setView('sow'); const other = V.tasks().filter(t => (t.state === 'open' || t.state === 'part') && t.due < A.today() && !t.items().some(i => {IDS}.includes(i.id))).flatMap(t => t.items());
          for (const kind of W.ORDER) A.skipWork(other.filter(i => i.kind === kind), A.today()); return null;"""); wait(800)
        before = js(PLAN)
        def mark():
            for i in range(page.locator('[data-hook="tasks-late"][aria-expanded="false"]').count()): page.locator('[data-hook="tasks-late"][aria-expanded="false"]').first.click(); wait(300)
            page.locator('[data-hook="tasks-mark-all"][data-keys*="p0001"]').click(); wait(600)   # the late group\'s, not today\'s
        hint = lambda: page.locator("#tkHint").text_content()
        box = page.locator('#tkPop [data-hook="tasks-mark-all-together"]')
        def press(k): page.click(f'#tkPop [data-pick="{k}"]'); wait(1500)
        SAID = "2 sowings today · 2 hardening jobs now due Apr 29"
        mark()
        page.screenshot(path=str(shots / "catching-up-390.png"))
        check("catching up: the calendar says as it opens what Today records and what stays open, with the box off",
              hint().startswith(SAID) and box.count() == 1 and not box.is_checked(), hint())
        press("2027-04-08")
        toast, st = js(TOAST), js(STATE)
        check("catching up: the answer says the two sowings and the two hardening jobs now due Apr 29", toast.startswith(SAID), toast)
        check("catching up: both sowings are recorded today, the hardening stays open, due Apr 29, and planting out is May 6",
              all(x["done"] == {"sow": "2027-04-08"} and x["date"] == "2027-05-06" and x["harden"] == "2027-04-29" for x in st.values()), st)
        later = at(4, 29)
        due = js(f"""A.setView('sow'); return V.tasks().filter(t => (t.state === 'open' || t.state === 'part') && t.due === '2027-04-29').flatMap(t => t.items()).filter(i => i.kind === 'harden' && {IDS}.includes(i.id)).map(i => i.id).sort();""", later)
        check("catching up: opened again on April 29, both hardening jobs are on the list", due == ["p0001", "p0002"], due)
        later.close()
        js("A.undo(); return null;"); wait(800)
        check("catching up: one Undo gives back all four as they were", js(PLAN) == before)
        mark(); box.check(); wait(300)
        ticked = hint(); press("2027-04-08"); st = js(STATE)
        check("catching up: with the box ticked the four are recorded as done that day", "now due" not in ticked and all(x["done"] == {"sow": "2027-04-08", "harden": "2027-04-08"} for x in st.values()), {"hint": ticked, **st})
        js("A.undo(); return null;"); wait(800)
        mark(); press("each"); st = js(STATE)
        check("catching up: each on the day it was due records Mar 17 and Apr 7 and leaves planting out on Apr 14",
              all(x["done"] == {"sow": "2027-03-17", "harden": "2027-04-07"} and x["date"] == "2027-04-14" for x in st.values()), st)
        js("A.undo(); return null;"); wait(800)
        # the plan changes under the open calendar, as another device would change it
        mark(); js("A.recordWork([{ id: 'p0001', kind: 'sow' }], { date: '2027-03-17' }); return null;"); wait(900)
        now_says = hint(); press("2027-04-08"); toast, st = js(TOAST), js(STATE)
        check("catching up: a sowing recorded while the calendar is open is taken in by what it says and by what is saved",
              now_says.startswith("2 tasks today · 1 hardening job now due Apr 29") and toast.startswith("2 tasks today · 1 hardening job now due Apr 29")
              and st["p0001"]["done"] == {"sow": "2027-03-17", "harden": "2027-04-08"} and st["p0002"]["done"] == {"sow": "2027-04-08"}, {"hint": now_says, "toast": toast, **st})
        js("A.undo(); A.undo(); return null;"); wait(500)
        # the other shapes, through the step itself: what is said first and what is saved agree
        page.close()   # one window at a time may change the plan
        page = at(4, 29)
        def step(items, date="2027-04-29"):
            return js(f"""const items = {json.dumps(items)}, input = {{ date: '{date}' }}, plan = JSON.stringify(S.plan), say = l => l.map(w => w.id + ' ' + w.kind + ' ' + w.due).sort();
              const pre = A.previewWork(items, input), res = A.recordWork(items, input); const done = res.done.map(r => r.id + ' ' + r.kind).sort(), out = {{ pre: say(pre.waiting), saved: say(res.waiting), done, n: pre.n }};
              A.undo(); out.back = JSON.stringify(S.plan) === plan; return out;""")
        def agrees(name, items, done, open_):
            r = step(items)
            check("catching up: " + name, r["pre"] == r["saved"] and r["back"] and r["n"] == len(r["done"]) and r["done"] == sorted(done) and [x.rsplit(" ", 1)[0] for x in r["saved"]] == sorted(open_), r)
            return r
        agrees("a hardening listed before its sowing is still worked after it", [{"id": "p0001", "kind": "harden"}, {"id": "p0001", "kind": "sow"}], ["p0001 sow"], ["p0001 harden"])
        def find(want, lack):   # a late, unrecorded transplant with these jobs and without those
            return js(f"""for (const p of S.plan.plantings) {{ if (p.done || !(p.id !== 'p0001' && p.id !== 'p0002')) continue; const st = W.steps(S.engine, p), has = k => st.find(s => s.kind === k);
                if ({json.dumps(want)}.every(has) && !{json.dumps(lack)}.some(has) && E.d2s(has('sow').planned) < '2027-04-22' && E.d2s(has('sow').planned) > '2027-01-10' && W.pushFor(S.engine, p, 'sow', '2027-04-29')?.to) return {{ id: p.id }}; }} return null;""")
        potup = find(["sow", "potup", "harden", "field"], [])
        check("catching up: the farm holds a late planting with a pot-up between its sowing and its hardening, for the check", potup, potup)
        if potup:
            agrees("a pot-up between them stays open too, with the hardening and the planting out", [{"id": potup["id"], "kind": k} for k in ("sow", "potup", "harden", "field")],
                   [potup["id"] + " sow"], [potup["id"] + " " + k for k in ("potup", "harden", "field")])
        bare = find(["sow", "field"], ["harden"])
        check("catching up: the farm holds a late planting that is not hardened off, for the check", bare, bare)
        if bare: agrees("a crop with no hardening keeps its planting out open", [{"id": bare["id"], "kind": k} for k in ("sow", "field")], [bare["id"] + " sow"], [bare["id"] + " field"])
        # the farm hardens every crop off for seven days: the cucumbers are given twelve for this
        ajs = lambda body: page.evaluate("(async () => { " + PRE + " " + body + " })()")
        ajs("const c = S.engine.calc(S.engine.planting('p0137')).c; await A.revise('Check', LRFCropData.cropOps(S.engine, c, { hardenDays: 12 }), { still: true, shown: true });")
        r = agrees("two crops with different hardening days each stay open on their own day", [{"id": i, "kind": k} for i in ("p0001", "p0137") for k in ("sow", "harden")],
                   ["p0001 sow", "p0137 sow"], ["p0001 harden", "p0137 harden"])
        check("catching up: the two are hardened off for seven and twelve days and are due on two days",
              js("return ['p0001', 'p0137'].map(id => S.engine.hardenDays(S.engine.calc(S.engine.planting(id)).c));") == [7, 12] and len({x.rsplit(" ", 1)[1] for x in r["saved"]}) == 2, r)
        js("A.undo(); return null;")
        js("A.recordWork([{ id: 'p0001', kind: 'sow' }], { date: '2027-03-17' }); return null;")
        agrees("with the sowing already recorded, a late hardening keeps the planting out it pushes", [{"id": "p0001", "kind": k} for k in ("harden", "field")], ["p0001 harden"], ["p0001 field"])
        js("A.undo(); return null;")
        ctx.close()
    def every_tray():
        """#783: a hardening row names every tray its variety stands in, shared trays included, opened it says which rows, and the
        week's sheet says both and the trays in all. April 7, at a phone's width: two lettuces sown Mar 17 in the same trays."""
        ctx, page = open_page(390, 844)
        ctx.pages[0].close()
        page = ctx.new_page(); page.add_init_script(fake(2027, 4, 7))
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(1200)
        js = lambda body: page.evaluate("(() => { " + PRE + " " + body + " })()")
        wait = lambda ms=500: page.wait_for_timeout(ms)
        page.evaluate("(async () => { " + PRE + " await A.recordWork([{ id: 'p0001', kind: 'sow' }, { id: 'p0002', kind: 'sow' }], { date: '2027-03-17', follow: false }); })()")
        js("A.setView('sow'); V.setScope('nursery'); return null;"); wait(800)
        ROW = "const of = id => V.tasks().find(t => !t.sow && t.id === 'harden' && t.line.members.some(m => m.p.id === id)), el = id => [...document.querySelectorAll('[data-hook=\"tasks-row\"]')].find(r => r.dataset.line === of(id).key);"
        said = js(ROW + " return { marsh: el('p0001').querySelector('.tk-sub').textContent, flint: el('p0002').querySelector('.tk-sub').textContent, carry: [...document.querySelectorAll('[data-hook=\"tasks-carry\"]')].map(e => e.textContent) };")
        check("every tray: a variety in two trays says both numbers and whom it shares them with", "trays 1–2 · shared with Flint Dawn" in said["marsh"], said)
        check("every tray: the variety beside it says the one tray and whom it shares it with", "tray 1 · shared with Marsh Spire" in said["flint"], said)
        check("every tray: one line above the two counts the trays once", any(t.endswith("2 varieties share 2 trays") for t in said["carry"]), said)
        key = js(ROW + " return of('p0001').key;")
        page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(key)}] [data-hook="tasks-open"]').click(); wait(600)
        page.screenshot(path=str(shots / "every-tray-390.png"))
        opened = js(ROW + " const r = el('p0001'); return { where: [...r.querySelectorAll('.tk-stand')].map(e => e.textContent), wide: [...r.querySelectorAll('.tk-stand, .tk-sub')].some(e => e.getBoundingClientRect().right > innerWidth + 1) };")
        check("every tray: opened, the row says which rows of which tray, inside a phone's width", opened["where"] == ["Mar 17 sowing: tray 1 from row 11, into tray 2 to row 4"] and not opened["wide"], opened)
        sheet = js("return V.sheet().textContent;")
        check("every tray: the week's sheet says the trays, their rows, and the week's trays in all, each once", all(x in sheet for x in ("trays 1–2 · shared with Flint Dawn", "Mar 17 sowing: tray 1 from row 11, into tray 2 to row 4", "Mar 17 sowing: tray 1, rows 1–10", "14 trays to carry in all")), sheet[:600])
        bench = js("return LRFCrewSheet.benchSheet(E.s2d(A.today())).textContent;")
        check("every tray: the bench sheet says them too", "trays 1–2 · shared with Flint Dawn" in bench and "into tray 2 to row 4" in bench, bench[:600])
        js(ROW + " el('p0002').querySelector('[data-hook=\"tasks-tick\"]').click(); return null;"); wait(900)
        after = js(ROW + " return { flint: of('p0002').state, marsh: of('p0001').state, sub: el('p0001').querySelector('.tk-sub').textContent };")
        check("every tray: ticking one variety leaves the other to do, its trays as before", after["flint"] == "done" and after["marsh"] == "open" and "trays 1–2 · shared with Flint Dawn" in after["sub"], after)
        # two cabbages sown as one batch of three trays, one already hardened: the other's row and the sheet count its own share
        page.evaluate("(async () => { " + PRE + " const day = V.figures().list.find(l => l.members.some(m => m.p.id === 'p0043')).date; await A.recordWork([{ id: 'p0043', kind: 'sow' }, { id: 'p0084', kind: 'sow' }], { date: day, follow: false }); await A.recordWork([{ id: 'p0084', kind: 'harden' }], { date: A.today(), follow: false }); })()"); wait(900)
        part = js("const l = V.jobs().find(x => x.section === 'harden' && x.members.some(m => m.p.id === 'p0043')); return { row: V.handling(l, true), sheet: V.sheet().textContent };")
        check("every tray: with one planting of a batch hardened, the other says its own trays, and the week counts them", part["row"].startswith("1 tray · ") and "sowing" not in part["row"] and "12 trays to carry in all" in part["sheet"], [part["row"], part["sheet"][:500]])
        ctx.close()
    catching_up()
    every_tray()
    def potting_past_hardening():
        """#782: a potting up put off past hardening off (or planting out) saves nothing: the calendar says why and offers the last
        day that fits. At a phone's width on April 30, with the two Gable Moon tomatoes sown April 16: pot up today, harden May 21, plant May 28."""
        ctx, page = open_page(390, 844)
        ctx.pages[0].close()
        def at(month, day):
            p = ctx.new_page(); p.add_init_script(fake(2027, month, day))
            p.on("pageerror", lambda e: errors.append(str(e)))
            p.goto(url); p.wait_for_function("window.LRFApp && LRFApp.state.ready"); p.wait_for_timeout(1200)
            return p
        page = at(4, 30)
        js = lambda body: page.evaluate("(() => { " + PRE + " " + body + " })()")
        wait = lambda ms=600: page.wait_for_timeout(ms)
        IDS = "['p0092', 'p0093']"
        PLAN = "return JSON.stringify(S.plan);"
        DAYS = f"return {IDS}.map(id => Object.fromEntries(W.steps(S.engine, S.engine.planting(id)).filter(s => s.kind !== 'sow' && s.kind !== 'move' && s.kind !== 'out').map(s => [s.kind, E.d2s(s.planned)])));"
        js("A.setView('sow'); for (const id of " + IDS + ") A.recordWork([{ id, kind: 'sow' }], { date: '2027-04-16' }); V.setScope('nursery'); return null;"); wait(900)
        key = lambda kind: js(f"return (V.tasks().find(t => !t.sow && t.line.kind === '{kind}' && t.line.members.some(m => m.p.id === 'p0092')) || {{}}).key || null;")
        row = lambda k: page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(key(k))}]')
        def delay(kind, iso):   # on a phone Delay is in the row's drawer, unless the job is late
            late = row(kind).locator('.tk-put.late')
            if late.count(): late.click()
            else:
                if not row(kind).locator('.tk-inner').count(): row(kind).locator('[data-hook="tasks-open"]').click(); wait(700)
                row(kind).locator('.tk-soft[data-act="delay"]').click()
            wait(500)
            if iso[5:7] == "05" and not page.locator(f'#tkPop [data-pick="{iso}"]').count(): page.click('#tkPop [data-month="1"]'); wait(300)
            page.click(f'#tkPop [data-pick="{iso}"]'); wait(1200)
        shown = lambda: js("const p = $('tkPop'); return p.hidden ? null : { said: $('tkHint').textContent, fit: (p.querySelector('[data-fit]') || {}).textContent || '', review: (p.querySelector('[data-review]') || {}).textContent || '', focus: (document.activeElement.dataset || {}).hook || '' };")
        before = js(PLAN)
        check("potting order: April 30 has the two Gable Moons to pot up, hardening May 21 and planting out May 28", js(DAYS) == [{"potup": "2027-04-30", "harden": "2027-05-21", "field": "2027-05-28"}] * 2, js(DAYS))
        delay("potup", "2027-05-23")
        got = shown()
        page.screenshot(path=str(shots / "potting-past-hardening-390.png"))
        check("potting order: May 23 saves nothing; the calendar stays and says when hardening starts, with May 21 and Review hardening under it, both on the screen",
              js(PLAN) == before and got == {"said": "Hardening starts May 21. Choose that day or earlier, or review hardening.", "fit": "May 21, the last day that fits", "review": "Review hardening", "focus": "tasks-fit"}
              and all(page.locator(f'#tkPop [data-hook="{h}"]').bounding_box()["y"] + page.locator(f'#tkPop [data-hook="{h}"]').bounding_box()["height"] <= 844 for h in ("tasks-fit", "tasks-review")), got)
        page.click('#tkPop [data-close]'); wait(500)
        check("potting order: closing it changes nothing", js(PLAN) == before)
        delay("potup", "2027-05-23"); page.click('#tkPop [data-hook="tasks-fit"]'); wait(1500)
        check("potting order: one tap puts potting up on May 21 and leaves hardening and planting out where they were", shown() is None and js(DAYS) == [{"potup": "2027-05-21", "harden": "2027-05-21", "field": "2027-05-28"}] * 2, js(DAYS))
        js("A.undo(); return null;"); wait(800)
        check("potting order: one Undo gives the plan back", js(PLAN) == before)
        delay("potup", "2027-05-23"); page.click('#tkPop [data-hook="tasks-review"]'); wait(1500)
        opened = js("return { pop: V.where().pop, open: V.where().open };")
        check("potting order: Review hardening closes the calendar and opens the hardening row, changing nothing",
              opened == {"pop": None, "open": key("harden")} and row("harden").locator(".tk-inner").count() == 1 and js(PLAN) == before, opened)
        js("V.show(A.today()); return null;"); wait(800)
        delay("potup", "2027-05-07")
        check("potting order: a day that fits is saved at once, with no word about order", shown() is None and js(DAYS) == [{"potup": "2027-05-07", "harden": "2027-05-21", "field": "2027-05-28"}] * 2, js(DAYS))
        page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); wait(1500)
        check("potting order: after a reload both jobs are listed", key("potup") and key("harden") and js(DAYS)[0]["potup"] == "2027-05-07", js(DAYS))
        js("A.undo(); return null;"); js("A.setView('sow'); V.setScope('nursery'); return null;"); wait(900)
        # a row of two plantings with different days: the earlier one holds both, and neither moves
        start = js(PLAN)
        js("A.delayWork([{ id: 'p0093', kind: 'harden' }], '2027-05-26'); return null;"); wait(900)
        apart = js(PLAN)
        out = js(f"return A.delayWork({IDS}.map(id => ({{ id, kind: 'potup' }})), '2027-05-24', {{ quiet: true }});")
        check("potting order: a row of two is held to the earlier hardening day, and neither planting moves",
              out["refused"].startswith("Hardening starts May 21.") and out["moved"] == [] and js(PLAN) == apart, out)
        # taking the season back restores put-off jobs whatever their order
        js("A.delayWork([{ id: 'p0093', kind: 'potup' }], '2027-05-24'); A.takeBackSeason(); return null;"); wait(1200)
        back = js(f"return {IDS}.map(id => {{ const p = S.engine.planting(id); return {{ date: p.date, put: (p.tasks || {{}}).delay || null }}; }});")
        check("potting order: taking the season back returns hardening to its day though a potting up was put off after the old one",
              back[1]["put"] is None and js(DAYS)[1]["harden"] == "2027-05-21" and js(DAYS)[1]["field"] == "2027-05-28", {"back": back, "days": js(DAYS)})
        js("A.undo(); A.undo(); A.undo(); return null;"); js("A.setView('sow'); V.setScope('nursery'); return null;"); wait(900)
        check("potting order: and Undo gives the plan back", js(PLAN) == start)
        # the reverse: hardening brought forward to before a potting up put off
        js(f"A.delayWork({IDS}.map(id => ({{ id, kind: 'potup' }})), '2027-05-18'); V.show('2027-05-21'); return null;"); wait(900)
        put = js(PLAN)
        delay("harden", "2027-05-14")
        said = shown()
        check("potting order: hardening brought forward past potting up is refused in the calendar, and nothing changes",
              js(PLAN) == put and said and said["said"] == "Potting up is set for May 18. Move it first", said)
        page.keyboard.press("Escape"); wait(500)
        # hardening skipped: planting out is what potting up has to come before
        js(f"A.skipWork({IDS}.map(id => ({{ id, kind: 'harden' }})), A.today()); V.show('2027-05-18'); return null;"); wait(900)
        delay("potup", "2027-05-29"); got = shown()
        check("potting order: with hardening skipped the line names planting out", got and got["said"].startswith("Planting out is May 28.") and got["fit"] == "May 28, the last day that fits" and got["review"] == "Review planting out", got)
        page.click('#tkPop [data-hook="tasks-review"]'); wait(1500)
        opened = js("return { open: V.where().open, tab: V.where().tab };")
        check("potting order: Review planting out opens the planting's row in Field", opened == {"open": key("field"), "tab": "field"} and row("field").is_visible(), opened)
        # a plan that already holds a potting up past hardening: put off while hardening was skipped, which is then put back
        js("A.setView('sow'); V.setScope('nursery'); V.show('2027-05-18'); return null;"); wait(900)
        delay("potup", "2027-05-23")
        js(f"A.skipWork({IDS}.map(id => ({{ id, kind: 'harden' }})), null); V.show('2027-05-23'); return null;"); wait(900)
        flag = lambda: row("potup").locator(".tk-flag").all_text_contents()
        check("potting order: a potting up the plan holds past hardening stays on its day, marked After hardening", js(DAYS)[0] == {"potup": "2027-05-23", "harden": "2027-05-21", "field": "2027-05-28"} and flag() == ["After hardening"], flag())
        page.close()
        page = at(5, 23)
        js("A.setView('sow'); for (const id of " + IDS + ") A.recordWork([{ id, kind: 'harden' }], { date: '2027-05-21' }); V.setScope('nursery'); return null;"); wait(900)
        check("potting order: on May 23, with hardening recorded, it is still on the list and still marked", key("potup") and row("potup").is_visible() and flag() == ["After hardening"], flag())
        row("potup").locator('[data-hook="tasks-tick"]').click(); wait(1800)
        done = js(f"return {IDS}.map(id => S.engine.planting(id).done);")
        check("potting order: ticked, it is recorded as done May 23 after the hardening of May 21", done == [{"sow": "2027-04-16", "harden": "2027-05-21", "potup": "2027-05-23"}] * 2, done)
        ctx.close()
    potting_past_hardening()
    ctx, page = open_page(WIDTH, 900)
    js = lambda body: page.evaluate("(() => { " + PRE + " " + body + " })()")
    ajs = lambda body: page.evaluate("(async () => { " + PRE + " " + body + " })()")
    wait = lambda ms=350: page.wait_for_timeout(ms)
    row = lambda key: page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(key)}]')   # by its hook (0.98)
    toast = lambda: js("return (document.querySelector('.toast') || {}).textContent || '';")
    plus = lambda iso, k: js(f"return E.d2s(E.addDays(E.s2d('{iso}'), {k}));")
    LATE = '[data-hook="tasks-late"][aria-expanded="false"]'
    def more():   # open what is late, in both lists: it stands folded to one line under today's work
        for i in range(page.locator(LATE).count()): page.locator(LATE).first.click(); wait(250)
    def unfold():
        for i in range(page.locator('.tk-fold[aria-expanded="false"]').count()): page.locator('.tk-fold[aria-expanded="false"]').first.click(); wait(120)
        wait(400)
    # a tick a week or more ahead of its day asks first (Tasks part 2): the check answers yes, as the grower would
    def tick(key): row(key).locator('[data-hook="tasks-tick"]').scroll_into_view_if_needed(); row(key).locator('[data-hook="tasks-tick"]').click(); page.wait_for_timeout(250); _ah = page.locator('[data-hook="tasks-ahead-yes"]'); _ah.first.click() if _ah.count() and _ah.first.is_visible() else None; wait(500)
    def pick(iso):   # a calendar that never opened is a failed line further on, not a check that stops
        if page.locator(f'#tkPop [data-pick="{iso}"]').count() and page.locator(f'#tkPop [data-pick="{iso}"]').first.is_visible(): page.click(f'#tkPop [data-pick="{iso}"]')
        wait(1500)
    popup = lambda: js("""const p = $('tkPop'); return p.hidden ? null : { head: p.querySelector('strong').textContent, about: p.querySelector('small').textContent, quick: (p.querySelector('.tk-quick') || {}).textContent || '', hint: $('tkHint').textContent,
      due: [...p.querySelectorAll('.tk-cell.due')].map(c => c.dataset.pick), cur: [...p.querySelectorAll('.tk-cell.cur')].map(c => [c.textContent, c.disabled]), picks: [...p.querySelectorAll('.tk-cell:not([disabled])')].map(c => c.dataset.pick),
      box: (r => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }))(p.getBoundingClientRect()), pending: [...document.querySelectorAll('.tk-row.pending')].map(r => r.dataset.line), mode: V.where().pop };""")

    def panel_closes_sowing():
        """A later step recorded from the planting's own panel closes its sowing, never recorded: the answer says so in Tasks' words
        and offers Take seed off stock beside Undo (js/sowview.js closesSowings, one reading for Tasks, the panel and the card). With
        seed on hand (an older lot and a newer, given newest first), the press records the sowing on the day it was planned, the plan's
        own amount from the older lot first, as a step of its own; not pressed, nothing changes."""
        ps = js("""const today = A.today(), open = t => t.state === 'open' || t.state === 'part', late = new Set(V.tasks().filter(t => t.sow && open(t) && t.due < today).flatMap(t => t.items().map(i => i.id)));
          for (const t of V.tasks().filter(t => !t.sow && open(t) && t.due === today && t.half === 'nursery')) for (const i of t.items()) if (late.has(i.id)) { const p = S.engine.planting(i.id), s = SL.sowing(S.engine, p);
            if (s.stockUnit === 'seeds' && s.estimate >= 3) return { id: i.id, kind: i.kind, key: s.key, need: s.estimate, sow: s.kind, planned: E.d2s(s.planned), said: LRFUI.DAYS[s.planned.getDay()] + ' ' + LRFUI.day(s.planned), plan: JSON.stringify(S.plan) }; }
          return null;""")
        check("the panel: today's nursery work holds a planting whose sowing is late and was never recorded, counted in seeds, for the check", ps, ps)
        if not ps: return
        old, new = ps["need"] // 3, ps["need"] * 2
        lots = "((S.plan.seedInventory || {}).lots || []).filter(l => l.key === " + json.dumps(ps["key"]) + " && l.deleted !== true).map(l => ({ id: l.id, year: l.year, q: Number(l.quantity) })).sort((a, b) => a.year - b.year)"
        js(f"""A.editStock('Seed for the check', (lib, ctx) => SL.addLot(SL.addLot(lib, {{ key: {json.dumps(ps['key'])}, unit: 'seeds', quantity: {new}, status: 'usable', year: 2026 }}, ctx), {{ key: {json.dumps(ps['key'])}, unit: 'seeds', quantity: {old}, status: 'usable', year: 2025 }}, ctx), 'check'); return null;""")
        given = js(f"return {{ lots: {lots}, plan: JSON.stringify(S.plan) }};")
        js(f"A.setView('timeline'); A.select({{ type: 'planting', id: {json.dumps(ps['id'])} }}); $('toast').classList.remove('show'); $('toast').textContent = '';"); wait(700)
        tick = page.locator(f'#jobList li[data-job="{ps["kind"]}"] [data-hook="job-record"]')
        if tick.count(): tick.click(); wait(300); page.locator('#jobList [data-job="save"]').click(); wait(800)
        step = js(f"const p = S.engine.planting({json.dumps(ps['id'])}); return {{ toast: $('toast').textContent, acts: [...document.querySelectorAll('#toast [data-hook=\"toast-action\"]')].map(b => b.textContent), lots: {lots}, done: (p.done || {{}})[{json.dumps(ps['kind'])}] || null, plan: JSON.stringify(S.plan) }};")
        check("the panel: a later step recorded there says, in Tasks' words, that the sowing never recorded now counts as done and its seed stays in stock, offers Undo and Take seed off stock, and no seed has come off",
              step["done"] == first["today"] and "1 sowing never recorded now counts as done; its seed stays in stock" in step["toast"] and step["acts"] == ["Undo", "Take seed off stock"] and step["lots"] == given["lots"], step)
        offer = page.locator('#toast [data-hook="toast-action"]', has_text="Take seed off stock")
        if offer.count(): offer.click(); wait(800)
        took = js(f"const p = S.engine.planting({json.dumps(ps['id'])}), u = ((p.workflow || {{}}).seedUse || []); return {{ toast: $('toast').textContent, acts: [...document.querySelectorAll('#toast [data-hook=\"toast-action\"]')].map(b => b.textContent), lots: {lots}, day: (p.done || {{}})[{json.dumps(ps['sow'])}] || null, used: u.reduce((n, x) => n + (Number(x.quantity) || 0), 0), date: p.date }};")
        check("the panel: Take seed off stock records the sowing on the day it was planned, with the plan's own amount, and moves no date", took["day"] == ps["planned"] and took["used"] == ps["need"] and took["date"] == S_date(step["plan"], ps["id"]), {**took, "want": ps})
        check("the panel: the seed came off the older lot first, the rest from the newer, none below zero",
              [l["q"] for l in took["lots"]] == [0, new - (ps["need"] - old)] and [l["id"] for l in took["lots"]] == [l["id"] for l in given["lots"]], {"before": given["lots"], "after": took["lots"]})
        check("the panel: its answer says the day and the amount in Tasks' words, and offers Undo alone, so the seed cannot be taken twice",
              took["toast"].startswith(f"1 sowing recorded on {ps['said']}, the day it was planned · {ps['need']:,} seeds off stock") and "not from a counted lot" not in took["toast"] and took["acts"] == ["Undo"]
              and not page.locator('[data-hook="toast-action"]', has_text="Take seed off stock").count(), took)
        js("A.undo();"); wait(400)
        u1 = js(f"return {{ plan: JSON.stringify(S.plan), lots: {lots} }};")
        check("the panel: one Undo gives back the plan and the lots as the step left them", u1["plan"] == step["plan"] and u1["lots"] == given["lots"])
        js("A.undo();"); wait(400)
        check("the panel: a second Undo gives back the plan as it was before the step", js("return JSON.stringify(S.plan);") == given["plan"])
        js("A.undo();"); wait(400)   # and the lots the check gave
        check("the panel: the plan is exactly as the check found it", js("return JSON.stringify(S.plan);") == ps["plan"])
    S_date = lambda plan, pid: next(p["date"] for p in json.loads(plan)["plantings"] if p["id"] == pid)
    def panel_more():
        """The panel's answer (the reviewer of #133): its own Undo pressed; a stale offer pressed after the step was undone from the
        header draws nothing; a sowing skipped or recorded is neither said nor offered; a day typed before the planned sowing is the day
        the sowing is recorded on."""
        ps = js("""const today = A.today(), open = t => t.state === 'open' || t.state === 'part', late = new Set(V.tasks().filter(t => t.sow && open(t) && t.due < today).flatMap(t => t.items().map(i => i.id)));
          for (const t of V.tasks().filter(t => !t.sow && open(t) && t.due === today && t.half === 'nursery')) for (const i of t.items()) if (late.has(i.id)) { const p = S.engine.planting(i.id), s = SL.sowing(S.engine, p);
            if (s.stockUnit === 'seeds' && s.estimate >= 3) return { id: i.id, kind: i.kind, sow: s.kind, planned: E.d2s(s.planned), plan: JSON.stringify(S.plan) }; }
          return null;""")
        if not ps: return
        def record(pid, kind, day=None):
            js(f"A.setView('timeline'); A.select({{ type: 'planting', id: {json.dumps(pid)} }}); $('toast').classList.remove('show'); $('toast').textContent = '';"); wait(600)
            tick = page.locator(f'#jobList li[data-job="{kind}"] [data-hook="job-record"]')
            if not tick.count(): return
            tick.click(); wait(300)
            if day: page.fill('#jobList [data-job="date"]', day)
            page.locator('#jobList [data-job="save"]').click(); wait(800)
        ANS = "return { toast: $('toast').classList.contains('show') ? $('toast').textContent : '', acts: $('toast').classList.contains('show') ? [...document.querySelectorAll('#toast [data-hook=\"toast-action\"]')].map(b => b.textContent) : [] };"
        # its own Undo, pressed; before that, the answer with two buttons still stands at 12 s (the toast holds it 14 s)
        record(ps["id"], ps["kind"]); t0 = __import__("time").time()
        wait(max(0, int((12 - (__import__("time").time() - t0)) * 1000)))
        held = js(ANS)
        check("the panel: its answer with two buttons still stands at 12 s, with both", held["acts"] == ["Undo", "Take seed off stock"], held)
        undo_b = page.locator('#toast [data-hook="toast-action"]', has_text="Undo")
        if undo_b.count() and undo_b.first.is_visible(): undo_b.first.click(); wait(600)
        check("the panel: the answer's own Undo, pressed, takes the step back: the plan is as it was", js("return JSON.stringify(S.plan);") == ps["plan"])
        # undone from the header while the answer shows: a stale Take seed off stock pressed then records nothing
        record(ps["id"], ps["kind"])
        js("window.__offer = [...document.querySelectorAll('#toast [data-hook=\"toast-action\"]')].find(b => b.textContent === 'Take seed off stock') || null;")
        page.locator("#undoBtn").click(); wait(600)
        js("if (window.__offer) window.__offer.click();"); wait(600)
        st = js(f"const p = S.engine.planting({json.dumps(ps['id'])}); return {{ had: !!window.__offer, sown: (p.done || {{}})[{json.dumps(ps['sow'])}] || null, plan: JSON.stringify(S.plan) }};")
        check("the panel: a stale Take seed off stock pressed after the step was undone from the header records no sowing and changes nothing", st["had"] and st["sown"] is None and st["plan"] == ps["plan"], {k: st[k] for k in ("had", "sown")})
        # a sowing skipped, and a sowing recorded: not said, not offered
        for how in ("skipped", "recorded"):
            js(f"const p = S.engine.planting({json.dumps(ps['id'])}); if ('{how}' === 'skipped') A.skipWork([{{ id: p.id, kind: {json.dumps(ps['sow'])} }}], A.today()); else A.recordSowing(p.id, {{ date: {json.dumps(ps['planned'])} }});"); wait(300)
            record(ps["id"], ps["kind"]); b = js(ANS)
            check(f"the panel: a sowing {how} is not said after a later step, and nothing is offered", b["toast"] != "" and "never recorded" not in b["toast"] and b["acts"] == ["Undo"], b)
            js("A.undo(); A.undo();"); wait(400)
        check("the panel: the plan is as found, after the sowing skipped and recorded", js("return JSON.stringify(S.plan);") == ps["plan"])
        # a day typed before the planned sowing: the sowing is recorded on that day, and said so
        ea = js("""const today = A.today(), open = t => t.state === 'open' || t.state === 'part';
          for (const t of V.tasks().filter(t => t.half === 'nursery' && !t.sow && open(t) && t.due > today)) for (const i of t.items()) { const p = S.engine.planting(i.id), s = SL.sowing(S.engine, p), r = S.engine.calc(p);
            if (r && !r.tw && s && !s.done && !s.sown && s.stockUnit === 'seeds' && E.d2s(s.planned) > today && SL.onTasks(S.engine, p, A.planYear())) return { id: i.id, kind: i.kind, sow: s.kind, day: E.d2s(E.addDays(E.s2d(today), -2)), plan: JSON.stringify(S.plan) }; }
          return null;""")
        check("the panel: a planting whose sowing is planned after today has a later step to record now, for the check", ea, ea)
        if ea:
            record(ea["id"], ea["kind"], ea["day"])
            offer = page.locator('#toast [data-hook="toast-action"]', has_text="Take seed off stock")
            if offer.count(): offer.click(); wait(700)
            er = js(f"const p = S.engine.planting({json.dumps(ea['id'])}); return {{ day: (p.done || {{}})[{json.dumps(ea['sow'])}] || null, toast: $('toast').textContent }};")
            check("the panel: a day typed before the planned sowing is the day the sowing is recorded on, and the answer says it is the day of the step that followed", er["day"] == ea["day"] and "the day of the step that followed" in er["toast"], {**er, "want": ea["day"]})
            js("A.undo(); A.undo();"); wait(400)
            check("the panel: the plan is exactly as found, after the day typed early", js("return JSON.stringify(S.plan);") == ea["plan"])

    # ── the view ──
    go(page, 'sow'); wait(700)
    folded = js("""const all = V.tasks(), today = A.today(), open = t => t.state === 'open' || t.state === 'part', late = half => all.filter(t => t.half === half && open(t) && t.due < today);
      return [...document.querySelectorAll('.view-sow .tk-list')].map(l => { const line = l.querySelector('[data-hook="tasks-late"]'), rows = [...l.querySelectorAll('.tk-row')];
        return { half: l.dataset.half, late: late(l.dataset.half).length, oldest: (late(l.dataset.half)[0] || {}).due, said: line ? line.textContent : '', shut: line ? line.getAttribute('aria-expanded') : null, shown: l.querySelectorAll('.tk-put.late').length,
          since: (late(l.dataset.half)[0] || {}).due ? (d => `since ${LRFUI.DAYS[d.getDay()]} ${LRFUI.day(d)}`)(E.s2d(late(l.dataset.half)[0].due)) : '', under: !!line && rows.length > 0 && rows.every(r => r.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING) }; });""")
    more()
    first = js("""const all = V.tasks(), today = A.today(), open = t => t.state === 'open' || t.state === 'part', NUR = ['plugs', 'rockwool', 'live', 'potup', 'harden'], FLD = ['direct', 'plant', 'move', 'out'], ORD = [...NUR, ...FLD];
      const area = key => { const t = all.find(x => x.key === key), g = t.line.garden || t.line.members[0].r.g; return [g.order || 0, g.id]; };
      const lists = [...document.querySelectorAll('.view-sow .tk-list')].map(l => ({ half: l.dataset.half, rows: [...l.querySelectorAll('.tk-row')].map(r => [r.dataset.due, ORD.indexOf(r.dataset.kind), (l.dataset.half === 'nursery' ? NUR : FLD).includes(r.dataset.kind), area(r.dataset.line)]), count: l.querySelector('[data-hook="tasks-count"]').textContent, own: all.filter(t => t.half === l.dataset.half && t.due === today).length, ring: !!l.querySelector('header .tk-ring'),
        want: all.filter(t => t.half === l.dataset.half && open(t) && t.due <= today).length, lates: [...l.querySelectorAll('.tk-put.late')].map(b => b.textContent),
        secs: [...l.querySelectorAll('.tk-sec, [data-hook="tasks-late-group"]')].map(s => { if (s.dataset.hook === 'tasks-late-group') return ['Late', s.querySelector('[data-hook="tasks-late"] .tk-sec-n').textContent, s.querySelectorAll('[data-hook="tasks-late-rows"] .tk-row').length];
        let n = 0, e = s.nextElementSibling; while (e && !e.classList.contains('tk-sec') && !e.classList.contains('tk-fold') && e.dataset.hook !== 'tasks-late-group') { if (e.classList.contains('tk-row')) n++; e = e.nextElementSibling; } return [s.querySelector('.tk-sec-name').textContent, s.querySelector('.tk-sec-n').textContent, n]; }) }));
      return { today: A.today(), now, nav: document.querySelector('[data-view-btn="sow"]').textContent, pressed: document.querySelector('[data-view-btn="sow"]').getAttribute('aria-pressed'), h2: $('wkTitle').textContent, range: $('tkRange').textContent, where: V.where(),
        rows: document.querySelectorAll('.view-sow .tk-row').length, want: all.filter(t => open(t) && t.due <= today).length, todayN: all.filter(t => open(t) && t.due === today).length, late: all.filter(t => open(t) && t.due < today).length, lists,
        days: [...document.querySelectorAll('#tkDays .tk-day')].map(b => [b.dataset.day, b.getAttribute('aria-pressed'), b.querySelector('em').textContent, b.classList.contains('now'), !!b.querySelector('.tk-ring')]), dark: getComputedStyle(document.body).backgroundColor,
        sideways: document.querySelector('.view-sow').scrollWidth > document.querySelector('.view-sow').clientWidth + 1, print: !!$('wkPrint'), bench: !!document.querySelector('.view-sow .bn'), line: !!document.querySelector('.view-sow #bnLine') };""")
    check("the page believes it is May 5 of the plan's year, and the week is that week", first["today"].endswith("-05-05") and first["now"].endswith("-05-03") and first["where"]["day"] == first["today"] and first["where"]["week"] == first["now"], first)
    check("the view is called Tasks, opens on today and says so", first["nav"] == "Tasks" and first["pressed"] == "true" and first["h2"] == "Today", first)
    check("today lists what is due today and what is late, a row each", first["want"] > 0 and first["rows"] == first["want"] and all(len(l["rows"]) == l["want"] for l in first["lists"]), first)
    check("under a line for each group, Today and then Late, each saying how many it holds", all([s[0] for s in l["secs"]] in (["Today", "Late"], ["Late"], ["Today"]) and all(int(s[1].split(" ")[0].replace(",", "")) == s[2] for s in l["secs"]) for l in first["lists"]) and any(len(l["secs"]) == 2 for l in first["lists"]), [l["secs"] for l in first["lists"]])
    # the field's day is walked by work area (#758): within one day by the plan's order of gardens, not by kind
    place = lambda l, r: (r[0] < first["today"], r[0], r[1] if l["half"] == "nursery" else r[3][0])
    check("two lists: the nursery's work (seedling trays, tower seedlings, live trays, pot up, harden off) and the field's (sown in the ground, plant out, move out), today's first and then what is late, each by day, then the nursery's by kind and the field's by work area",
          [l["half"] for l in first["lists"]] == ["nursery", "field"] and all(all(r[2] for r in l["rows"]) for l in first["lists"]) and all([place(l, r) for r in l["rows"]] == sorted(place(l, r) for r in l["rows"]) for l in first["lists"]), [l["half"] for l in first["lists"]])
    # Today first (0.98): what leads is today's own work, and what is late is said beside it
    check("the head says the day, what is to do today and what is late; today's cell counts today's work; each list counts what is done of today's", first["range"] == f"Wednesday, May 5 · {first['todayN']} to do · {first['late']:,} late" and [d for d in first["days"] if d[3]] == [[first["today"], "true", f"{first['todayN']:,}", True, True]]
          and all(l["count"] == f"0 of {l['own']}" and l["ring"] for l in first["lists"]), first)
    check("what was planned before today and never recorded is late, on today's list: folded to one line under today's rows, saying how many and since when, and opened, every one of it", first["late"] > 0 and all(f["late"] > 0 for f in folded)
          and all(f["shut"] == "false" and f["shown"] == 0 and f["under"] and f["said"].startswith(f"Late{f['late']:,}") and f["said"].endswith(f["since"]) for f in folded)
          and all(len(l["lates"]) == next(f["late"] for f in folded if f["half"] == l["half"]) and all(x.endswith(" late") for x in l["lates"]) for l in first["lists"]), folded)
    check("no sideways scroll; a print button; below, one line of bench room and not the chart (0.31: the chart is in the Nursery)", not first["sideways"] and first["print"] and not first["bench"] and first["line"], first)
    fit = js("""const bad = [];
      for (const e of document.querySelectorAll('.tk-title, .tk-sub, .tk-sec-name, .tk-sec-n, .tk-put, .tk-flag, .tk-count, #wkPrint, #tkWeek, #tkDate, .tk-day em')) { const c = e.closest('.tk-list, .tk-week, .tk-top').getBoundingClientRect(), r = e.getBoundingClientRect(); if (r.right > c.right + 1 || r.left < c.left - 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push(e.textContent); }
      for (const m of document.querySelectorAll('.tk-main')) { const w = m.querySelector('.tk-words').getBoundingClientRect(), p = m.querySelector('.tk-put, .tk-when').getBoundingClientRect(); if (w.right > p.left + 1) bad.push(m.textContent); }
      return bad;""")
    check("no label is clipped and no figure spills out of its column", fit == [], fit[:6])
    page.screenshot(path=str(shots / f"week-{WIDTH}.png"))

    # ── a task done late: asked its day, told what that would do, then one step ──
    pk = js("""const j = V.jobs().filter(l => l.week === now && l.state === 'open'), today = A.today();
      const hard = j.find(l => l.section === 'harden' && l.date < today && l.date >= now), r = hard.members[0].r;
      return { key: hard.key, ids: hard.members.map(m => m.p.id), dates: hard.members.map(m => m.p.date), due: hard.date, late: E.dayDiff(E.s2d(today), E.s2d(hard.date)), first: E.d2s(r.first), undo: S.undo.length, name: hard.name };""")
    snaps0 = ajs("return (await A.snapshots()).rows.filter(s => /^Plan of record/.test(s.name)).length;")
    tick(pk["key"])
    pop = popup(); n = len(pk["ids"]); late = pk["late"]
    # a tick recorded at once leaves no row and no calendar: the line below fails by its name, and the rest, which works in that calendar, cannot run
    rowbox = row(pk["key"]).bounding_box() if row(pk["key"]).count() else None; listbox = row(pk["key"]).locator("xpath=ancestor::section[contains(@class, \"tk-list\")]").bounding_box() if row(pk["key"]).count() else None
    check("a tick on a late task opens the calendar, beside its list so the row stays in view: “When was it done?”, Today first, the day it was due circled",
          pop and pop["head"] == "When was it done?" and pk["name"] in pop["about"] and pop["quick"].startswith("Today") and pop["due"] == [pk["due"]] and pop["pending"] == [pk["key"]] and pop["mode"] == "done"
          and (pop["box"]["left"] >= listbox["x"] + listbox["width"] or pop["box"]["right"] <= listbox["x"]) and pop["box"]["left"] >= 0 and pop["box"]["right"] <= WIDTH and 0 <= rowbox["y"] and rowbox["y"] + rowbox["height"] <= 900, {"pop": pop, "row": rowbox, "list": listbox})
    if not pop or not rowbox: finish()
    page.hover("#tkPop .tk-quick button"); wait(250); hint = page.inner_text("#tkHint")
    check("before anything is recorded the calendar says what a day would do: how late, and where planting out goes", f"{late} day{'s' if late != 1 else ''} late" in hint and f"planting out {js('return LRFUI.day(E.s2d(' + json.dumps(pk['dates'][0]) + '))')} → " in hint, hint)
    page.screenshot(path=str(shots / f"week-follow-{WIDTH}.png"))
    still = js(f"return {{ dates: {json.dumps(pk['ids'])}.map(id => S.engine.planting(id).date), undo: S.undo.length }};")
    check("looking at what it would do changes nothing", still["dates"] == pk["dates"] and still["undo"] == pk["undo"], still)
    pick(first["today"])
    unfold()
    after = ajs(f"""const ids = {json.dumps(pk['ids'])}, ps = ids.map(id => S.engine.planting(id)), today = A.today(), r = S.engine.calc(ps[0]);
      const line = V.jobs().find(l => l.section === 'harden' && l.members.some(m => m.p.id === ids[0])), out = V.jobs().find(l => l.section === 'plant' && l.members.some(m => m.p.id === ids[0]));
      const tr = [...document.querySelectorAll('.tk-fold-body .tk-row')].find(r => r.dataset.line === line.key), lineOpen = [...document.querySelectorAll('.tk-row:not(.done)')][0];
      return {{ done: ps.every(p => p.done && p.done.harden === today), dates: ps.map(p => p.date), undo: S.undo.length, label: S.undo[S.undo.length - 1].label, first: E.d2s(r.first), toast: (document.querySelector('.toast') || {{}}).textContent || '', acts: [...document.querySelectorAll('#toast [data-hook="toast-action"]')].map(b => b.textContent), key: line.key,
        state: line.state, rowState: tr && tr.dataset.state, when: tr ? tr.querySelector('.tk-when').textContent : '', struck: tr ? getComputedStyle(tr.querySelector('.tk-title')).backgroundSize : '', tall: tr ? tr.getBoundingClientRect().height : 0, openTall: lineOpen.getBoundingClientRect().height, tick: tr ? tr.querySelector('.tk-tick').getAttribute('aria-checked') : '', fold: (document.querySelector('.tk-list[data-half=nursery] .tk-fold') || {{}}).textContent || '',
        count: document.querySelector('.tk-list[data-half=nursery] .tk-count').textContent, pop: $('tkPop').hidden, outDate: out.date, outPushed: out.pushed.length, snaps: (await A.snapshots()).rows.filter(s => /^Plan of record/.test(s.name)).map(s => [s.name, s.auto, s.plantings]) }};""")
    check("one press dates the job on the real day and moves each planting as many days later, as one step", after["done"] and after["dates"] == [plus(d, late) for d in pk["dates"]] and after["undo"] == pk["undo"] + 1 and "1 task recorded" in after["label"] and after["pop"], after)
    check("the harvest follows", after["first"] == plus(pk["first"], late), after)
    check("the toast says what was done, how late, what moved, and offers Undo", " hardened off today" in after["toast"] and f"{late} day{'s' if late != 1 else ''} late" in after["toast"] and "planting out " in after["toast"] and "first harvest " in after["toast"] and "→" in after["toast"]
          # Undo first; Take seed off stock beside it only where the step counted a sowing never recorded as done (today_first_check.py)
          and after["acts"][:1] == ["Undo"] and after["acts"][1:] == (["Take seed off stock"] if "never recorded now count" in after["toast"] else []), {k: after[k] for k in ("toast", "acts")})
    check("the task reads as done: under “Completed today”, ticked and struck through, and its list counts it", after["state"] == "done" and after["rowState"] == "done" and after["tick"] == "true" and after["when"] == "Done" and after["struck"].startswith("100%") and "Completed today 1" in after["fold"] and after["count"].startswith("1 of "), after)
    check("a done row is no taller than a row still to do", 0 < after["tall"] <= after["openTall"] + 24, [after["tall"], after["openTall"]])
    check("planting out is listed on its new day", after["outDate"] == plus(pk["dates"][0], late) and after["outPushed"] >= 1, after)
    check("the plan as it stood before the first recorded work is kept as a named snapshot, once", snaps0 == 0 and len(after["snaps"]) == 1 and str(2027) in after["snaps"][0][0] and not after["snaps"][0][1] and "plan of record" in after["toast"], after["snaps"])
    page.screenshot(path=str(shots / f"week-recorded-{WIDTH}.png"))
    # the pushed plant-out line says why it is not where it was
    tag = js(f"""const out = V.jobs().find(l => l.section === 'plant' && l.members.some(m => m.p.id === {json.dumps(pk['ids'][0])})); V.show(out.date); return out.key;"""); wait(500)
    tagText = js(f"const tr = [...document.querySelectorAll('.tk-row')].find(r => r.dataset.line === {json.dumps(tag)}); return tr ? tr.querySelector('.tk-sub').textContent : null;")
    check("where the planting now goes out, its row says it is later than first planned", tagText is not None and f"{late} day{'s' if late != 1 else ''} later than first planned" in tagText, tagText)
    js("V.show(A.today())"); wait(400); unfold()

    # take back: the day is cleared and the plantings return
    row(after["key"]).locator('[data-hook="tasks-tick"]').click(); page.wait_for_timeout(250); _ah = page.locator('[data-hook="tasks-ahead-yes"]'); _ah.first.click() if _ah.count() and _ah.first.is_visible() else None; wait(700)
    back = js(f"const ps = {json.dumps(pk['ids'])}.map(id => S.engine.planting(id)); return {{ cleared: ps.every(p => !(p.done && p.done.harden)), dates: ps.map(p => p.date), undo: S.undo.length, toast: (document.querySelector('.toast') || {{}}).textContent || '' }};")
    check("unticking it clears the day and puts the plantings back where they were first planned, in one step", back["cleared"] and back["dates"] == pk["dates"] and back["undo"] == pk["undo"] + 2 and "taken back" in back["toast"] and "first planned" in back["toast"], back)
    page.keyboard.press("Control+z"); wait(500); page.keyboard.press("Control+z"); wait(500)
    undone = js(f"const ps = {json.dumps(pk['ids'])}.map(id => S.engine.planting(id)); return {{ clean: ps.every(p => !p.done), dates: ps.map(p => p.date), undo: S.undo.length }};")
    check("undo twice returns to before anything was recorded", undone["clean"] and undone["dates"] == pk["dates"] and undone["undo"] == pk["undo"], undone)

    # the same job, done on the day it was due
    more(); tick(pk["key"])
    page.hover(f'#tkPop [data-pick="{pk["due"]}"]'); wait(250); onday = page.inner_text("#tkHint")
    check("the day it was due is offered, and says nothing moves", "on its day" in onday and "nothing moves" in onday, onday)
    pick(pk["due"]); wait(1200)   # the plan of record is written after the record: give a second one time to land before counting
    kept = ajs(f"const ps = {json.dumps(pk['ids'])}.map(id => S.engine.planting(id)); const rows = (await A.snapshots()).rows; return {{ done: ps.every(p => p.done && p.done.harden === '{pk['due']}'), dates: ps.map(p => p.date), toast: (document.querySelector('.toast') || {{}}).textContent || '', snaps: rows.filter(s => /^Plan of record/.test(s.name)).length, earlier: rows.filter(s => /^Earlier plan of record/.test(s.name)).length, today: [...document.querySelectorAll('.tk-row')].some(r => r.dataset.line === {json.dumps(pk['key'])}) }};")
    check("then the job is dated on that day, nothing moves, and it leaves today's list for the day it was done", kept["done"] and kept["dates"] == pk["dates"] and "→" not in kept["toast"] and "later" not in kept["toast"] and not kept["today"], kept)
    check("the plan of record is not taken a second time", kept["snaps"] == 1 and kept["earlier"] == 0, kept)
    check("#485: the message does not claim a plan of record was kept when no new snapshot was made", "plan of record" not in kept["toast"], kept["toast"])
    page.keyboard.press("Control+z"); wait(500)

    # #485: after an undone tick, edit the plan and record work again — the new plan becomes Plan of record and the older is renamed, never deleted.
    # Also verify a grower's own manual snapshot named "Plan of record 2027 draft" (why: '') is never matched or renamed.
    n_before_edit = js(f"const ids = new Set({json.dumps(pk['ids'])}); const drop = S.plan.plantings.find(p => !ids.has(p.id)); const n0 = S.plan.plantings.length; if (drop) A.commit('Edit before real work', [{{ before: drop, after: null }}]); return {{ n0, n1: S.plan.plantings.length, dropped: !!drop, key1: A.contentKey() }};")
    ajs(f"await LRFSnaps.add({{ id: 's-manual-por', name: 'Plan of record 2027 draft', at: '2026-11-20T12:00:00.000Z', auto: false, why: '', plantings: {n_before_edit['n1']}, waiting: 0, year: 2027, key: {json.dumps(n_before_edit['key1'])} }}, '{{}}'); return true;")
    wait(300); more(); tick(pk["key"]); pick(pk["due"]); wait(1200)
    updated = ajs("""const rows = (await A.snapshots()).rows;
      const manual = rows.find(s => s.id === 's-manual-por');
      await LRFSnaps.remove('s-manual-por');
      return {
        toast: (document.querySelector('.toast') || {}).textContent || '',
        manual: manual ? { name: manual.name, why: manual.why } : null,
        por: rows.filter(s => /^Plan of record 2027 \\(/.test(s.name)).map(s => ({ id: s.id, name: s.name, plantings: s.plantings, auto: !!s.auto })),
        earlier: rows.filter(s => /^Earlier plan of record/.test(s.name)).map(s => ({ id: s.id, name: s.name, plantings: s.plantings, auto: !!s.auto }))
      };""")
    check("#485: after an undone tick and a plan change, first real work keeps the changed plan as Plan of record and renames the older one without deleting it",
          n_before_edit["dropped"] and len(updated["por"]) == 1 and updated["por"][0]["plantings"] == n_before_edit["n1"]
          and len(updated["earlier"]) == 1 and updated["earlier"][0]["plantings"] == n_before_edit["n0"]
          and not updated["earlier"][0]["auto"] and "plan of record" in updated["toast"],
          {"edit": n_before_edit, **updated})
    check("#485: a grower's manual snapshot starting with 'Plan of record 2027' is never renamed or treated as the planner's record",
          updated["manual"] == {"name": "Plan of record 2027 draft", "why": ""}, updated["manual"])
    # #485: when a whole Plan of record exists and the backup attic is temporarily unreadable, a plan-only copy must never replace or rename the whole record
    page.keyboard.press("Control+z"); wait(500)
    js("window.__porAttic = S.attic; window.__porAtticSrc = S.plan.lrfNext && S.plan.lrfNext.attic; S.attic = null; S.plan.lrfNext = { ...(S.plan.lrfNext || {}), attic: 'session' }; return true;")
    more(); tick(pk["key"]); pick(pk["due"]); wait(1200)
    no_partial = ajs("""const rows = (await A.snapshots()).rows;
      S.attic = window.__porAttic;
      if (window.__porAtticSrc !== undefined) S.plan.lrfNext.attic = window.__porAtticSrc;
      else delete S.plan.lrfNext.attic;
      delete window.__porAttic; delete window.__porAtticSrc;
      return {
        toast: (document.querySelector('.toast') || {}).textContent || '',
        por: rows.filter(s => /^Plan of record 2027 \\(/.test(s.name)).map(s => ({ id: s.id, name: s.name, plantings: s.plantings })),
        partial: rows.filter(s => /\\(plan only\\)/.test(s.name)).length
      };""")
    check("#485: a partial (plan only) snapshot never replaces or renames an existing whole Plan of record",
          len(no_partial["por"]) == 1 and no_partial["por"][0]["plantings"] == n_before_edit["n1"]
          and no_partial["partial"] == 0 and "plan of record" not in no_partial["toast"], no_partial)
    # #485: two devices each holding a Plan of record for the same year — the newer stands and the older is listed under another name
    two_dev = ajs(f"""const oldId = 's-nov15-other-device';
      await LRFSnaps.add({{ id: oldId, name: 'Plan of record 2027 (before the first work was recorded)', at: '2026-11-15T12:00:00.000Z', auto: false, why: 'record:2027', plantings: {n_before_edit["n0"] + 5}, waiting: 0, year: 2027, key: 'other-nov15' }}, '{{}}');
      const rows = (await A.snapshots()).rows;
      const out = {{
        por: rows.filter(s => /^Plan of record/.test(s.name)).map(s => ({{ id: s.id, name: s.name, plantings: s.plantings }})),
        older: rows.find(s => s.id === oldId)
      }};
      await LRFSnaps.remove(oldId);
      return out;""")
    check("#485: when two devices each hold a Plan of record for the same year, the newer stands and the older is kept under another name",
          len(two_dev["por"]) == 1 and two_dev["por"][0]["plantings"] == n_before_edit["n1"]
          and bool(two_dev["older"]) and two_dev["older"]["name"].startswith("Earlier plan of record 2027"),
          two_dev)
    page.keyboard.press("Control+z"); wait(500); page.keyboard.press("Control+z"); wait(500)

    # ── early work pulls nothing; planting out is a fact the harvest is counted from ──
    ahead = js("""const j = V.jobs().filter(l => l.week === now && l.state === 'open'), today = A.today();
      const h = j.find(l => l.section === 'harden' && l.date > today), pl = V.jobs().find(l => l.state === 'open' && l.section === 'plant' && !l.stock && l.date > today && l.members.every(m => m.r.plannedSow && W.steps(S.engine, m.p).some(s => s.kind === 'harden')));
      return { h: h && { key: h.key, date: h.date, ids: h.members.map(m => m.p.id), dates: h.members.map(m => m.p.date) }, pl: pl && { key: pl.key, date: pl.date, ids: pl.members.map(m => m.p.id), dates: pl.members.map(m => m.p.date), firsts: pl.members.map(m => E.d2s(m.r.first)), early: E.dayDiff(E.s2d(pl.date), E.s2d(today)) } };""")
    if ahead["h"]:
        js(f"V.show('{ahead['h']['date']}')"); wait(450)
        tick(ahead["h"]["key"]); wait(1100)
        e = js(f"const ps = {json.dumps(ahead['h']['ids'])}.map(id => S.engine.planting(id)); return {{ done: ps.every(p => p.done && p.done.harden === A.today()), dates: ps.map(p => p.date), pop: $('tkPop').hidden, toast: (document.querySelector('.toast') || {{}}).textContent || '' }};")
        # a planting hardened off was sown: where its sowing was never recorded, the answer says that sowing now counts as done
        # (today_first_check.py), in place of "nothing else moves", and its dates still stand
        unsown = js(f"return {json.dumps(ahead['h']['ids'])}.filter(id => {{ const p = S.engine.planting(id), s = p && LRFSeedLib.sowing(S.engine, p); return s && !s.done && s.sown; }}).length;")
        check("a task of a later day ticked today is recorded at once, with no question, and moves nothing", e["pop"] and e["done"] and e["dates"] == ahead["h"]["dates"] and "early" in e["toast"]
              and ("never recorded now count" in e["toast"] and "nothing else moves" not in e["toast"] if unsown else "nothing else moves" in e["toast"]), {**e, "unsown": unsown})
        page.keyboard.press("Control+z"); wait(500)
    else: check("a task of a later day ticked today is recorded at once, with no question, and moves nothing (no such job this week)", True)
    check("the week has, after today, a job of each kind to try early: hardening off, and planting out what was hardened off", bool(ahead["h"]) and bool(ahead["pl"]), ahead)
    if ahead["pl"]:
        js(f"V.show('{ahead['pl']['date']}')"); wait(500)   # its own day, which may be in a later week
        tick(ahead["pl"]["key"]); wait(1100)
        e = js(f"const ps = {json.dumps(ahead['pl']['ids'])}.map(id => S.engine.planting(id)); return {{ done: ps.every(p => p.done && p.done.field === A.today()), dates: ps.map(p => p.date), firsts: ps.map(p => E.d2s(S.engine.calc(p).first)), use: ps.every(p => !((p.workflow || {{}}).seedUse || []).length), sow: ps.map(p => W.steps(S.engine, p).find(s => s.kind === 'sow').passed) }};")
        k = ahead["pl"]["early"]
        check("planting out recorded early keeps the plan's day as the plan and brings the harvest forward by the engine's own count", e["done"] and e["dates"] == ahead["pl"]["dates"] and e["firsts"] == [plus(f, -k) for f in ahead["pl"]["firsts"]] and e["use"], e)
        check("its sowing, never recorded, is passed over: not waiting, not assumed", all(e["sow"]), e)
        gone = js(f"const id = {json.dumps(ahead['pl']['ids'][0])}; return {{ waiting: V.figures().list.filter(l => l.state !== 'done' && l.members.some(m => m.p.id === id && !m.s.done && !m.s.sown)).length, harden: V.jobs().filter(l => l.section === 'harden' && l.open.some(m => m.p.id === id)).length, tasks: V.tasks().filter(t => t.id !== 'out' && (t.state === 'open' || t.state === 'part') && t.line.open.some(m => m.p.id === id)).length }};")
        check("so neither its sowing nor its hardening off is listed as still to do", gone["waiting"] == 0 and gone["harden"] == 0 and gone["tasks"] == 0, gone)
        page.keyboard.press("Control+z"); wait(500)
    js("V.show(A.today())"); wait(400); more()

    # ── a sowing and what is planted, each on the day picked for it ──
    mix = js("""const f = V.figures(), j = V.jobs(), today = A.today();
      const sow = f.list.find(l => l.week === now && l.state === 'open' && l.kind === 'plugs' && l.date < today) || f.list.find(l => l.week === now && l.state === 'open' && l.kind !== 'live' && l.date < today);
      const bulb = j.find(l => l.week === now && l.state === 'open' && l.stock && l.date < today), plant = j.find(l => l.week === now && l.state === 'open' && l.section === 'plant' && !l.stock && l.date < today);
      return { sow: sow && { key: sow.key, ids: sow.members.map(m => m.p.id), kind: sow.kind, date: sow.date, estimate: sow.estimate, dates: sow.members.map(m => m.p.date) }, bulb: bulb && { key: bulb.key, ids: bulb.members.map(m => m.p.id), unit: bulb.stock.unit, estimate: bulb.estimate, date: bulb.date },
        plant: plant && { key: plant.key, ids: plant.members.map(m => m.p.id), date: plant.date }, undo: S.undo.length };""")
    other = mix["bulb"] or mix["plant"]
    tick(mix["sow"]["key"]); sowpop = popup(); pick(mix["sow"]["date"]); said1 = toast()
    check("a sowing ticked is said to be sown, on its day, with the seed it took", sowpop and sowpop["head"] == "When was it done?" and " sown " in said1 and ("off stock" in said1 or "untracked" in said1 or "not from a counted lot" in said1) and "late" not in said1, [sowpop, said1])
    tick(other["key"]); pick(other["date"]); said2 = toast()
    check("what is planted is said to be planted out, on its day", " planted out " in said2 and "late" not in said2, said2)
    two = js(f"""const sow = {json.dumps(mix['sow']['ids'])}.map(id => S.engine.planting(id)), oth = {json.dumps(other['ids'])}.map(id => S.engine.planting(id)), use = p => ((p.workflow || {{}}).seedUse || []).reduce((n, u) => n + u.quantity, 0);
      return {{ sown: sow.every(p => p.done && (p.done.sow === '{mix['sow']['date']}' || p.done.field === '{mix['sow']['date']}')), planted: oth.every(p => p.done && p.done.field === '{other['date']}'), seed: sow.map(use).reduce((a, b) => a + b, 0), units: oth.map(use).reduce((a, b) => a + b, 0), undo: S.undo.length, labels: S.undo.slice(-2).map(s => s.label), dates: sow.map(p => p.date) }};""")
    check("each is recorded on the day picked for it in the calendar, a step each", two["sown"] and two["planted"] and two["undo"] == mix["undo"] + 2 and f"{len(mix['sow']['ids'])} sowing" in two["labels"][0] and "recorded" in two["labels"][1], two)
    check("the seed the sowing used is recorded as it always was", two["seed"] == mix["sow"]["estimate"], [two["seed"], mix["sow"]["estimate"]])
    if mix["bulb"]: check("what was planted and not sown records what it used, in its own unit", two["units"] == mix["bulb"]["estimate"], [two["units"], mix["bulb"]])
    page.keyboard.press("Control+z"); wait(600); page.keyboard.press("Control+z"); wait(600)

    # ── a day after today is never a record; a day before today is never a plan ──
    more(); tick(other["key"]); fut = popup()
    check("a task cannot be recorded on a day after today: the calendar offers none", fut and fut["picks"] and max(fut["picks"]) == first["today"] and other["date"] in fut["picks"], fut)
    page.keyboard.press("Escape"); wait(300)
    esc = js("return { pop: $('tkPop').hidden, scrim: $('tkScrim').hidden, pending: document.querySelectorAll('.tk-row.pending').length, undo: S.undo.length };")
    check("Escape leaves the calendar, and nothing is recorded", esc["pop"] and esc["scrim"] and esc["pending"] == 0 and esc["undo"] == mix["undo"], esc)
    if not esc["pop"]: js("$('tkPop').querySelector('[data-close]').click()"); wait(300)
    row(mix["sow"]["key"]).locator('[data-hook="tasks-delay"]').first.click(); wait(500); put = popup()
    check("a task put off is offered today and the days after it: none before, and not the day it stands on", put and put["head"] == "Delay it to" and put["mode"] == "delay" and (put["quick"].startswith("Tomorrow") or "first day it fits" in put["quick"]) and min(put["picks"]) == first["today"] and mix["sow"]["date"] not in put["picks"], put)
    page.click("#tkPop [data-close]"); wait(300)
    cleared = js("return { pop: $('tkPop').hidden, scrim: $('tkScrim').hidden, pending: document.querySelectorAll('.tk-row.pending').length, undo: S.undo.length };")
    check("× leaves the calendar without doing anything", cleared["pop"] and cleared["scrim"] and cleared["pending"] == 0 and cleared["undo"] == mix["undo"], cleared)

    # ── late, in full ──
    earl = js("""const today = A.today(), late = V.tasks().filter(t => (t.state === 'open' || t.state === 'part') && t.due < today), rows = [...document.querySelectorAll('.tk-row')].filter(r => r.querySelector('.tk-put.late'));
      return { rows: rows.length, want: late.length, kinds: [...new Set(rows.map(r => r.dataset.kind))], said: rows.every(r => r.querySelector('.tk-put.late').textContent === E.dayDiff(E.s2d(today), E.s2d(r.dataset.due)) + (E.dayDiff(E.s2d(today), E.s2d(r.dataset.due)) === 1 ? ' day late' : ' days late')), more: document.querySelectorAll('.tk-more').length };""")
    check("opened, the late tasks are all there: every sowing and every other job not recorded, each saying how many days late it is", earl["rows"] == earl["want"] and earl["want"] > 12 and "harden" in earl["kinds"] and "plant" in earl["kinds"] and earl["said"] and earl["more"] == 0, earl)

    # ── the planting's own schedule ──
    one = js("""const today = A.today(), x = S.plan.plantings.map(p => ({ p, r: S.engine.calc(p), st: W.steps(S.engine, p) })).find(x => x.r && !x.r.tw && !x.r.ct && x.st.some(s => s.kind === 'harden' && E.d2s(s.planned) < today && E.d2s(s.planned) >= '2027-04-20') && !x.p.done);
      return { id: x.p.id, date: x.p.date, kinds: x.st.map(s => s.kind), harden: E.d2s(x.st.find(s => s.kind === 'harden').planned), late: E.dayDiff(E.s2d(today), x.st.find(s => s.kind === 'harden').planned), undo: S.undo.length };""")
    js(f"A.setView('timeline'); A.select({{ type: 'planting', id: {json.dumps(one['id'])} }});"); wait(700)
    sched = js("return { jobs: [...document.querySelectorAll('#jobList li[data-job]')].map(li => [li.dataset.job, li.dataset.state, !!li.querySelector('[data-job=tick]')]), rest: [...document.querySelectorAll('#jobList li:not([data-job]) span')].map(s => s.textContent) };")
    check("a planting's schedule lists its jobs in order, then its harvest", [j[0] for j in sched["jobs"]] == one["kinds"] and sched["rest"][:1] == ["First harvest"] and "Ground free again" in sched["rest"], sched)
    check("the jobs that use no seed can be recorded there; the sowing is recorded in its own box below", all(j[2] == (j[0] != "sow") for j in sched["jobs"]), sched)
    page.locator('#jobList li[data-job="harden"] [data-job="tick"]').click(); wait(400)
    typed = js("const i = document.querySelector('#jobList [data-job=date]'); return i ? { value: i.value, max: i.max, x: !!document.querySelector('#jobList .job-x') } : null;")
    check("“record” opens a day to type, today at the latest, with a way to leave", typed and typed["value"] == first["today"] and typed["max"] == first["today"] and typed["x"], typed)
    page.locator("#jobList .job-x").click(); wait(300)
    left = js("return { input: !!document.querySelector('#jobList [data-job=date]'), undo: S.undo.length };")
    check("× leaves it without recording", not left["input"] and left["undo"] == one["undo"], left)
    page.locator('#jobList li[data-job="harden"] [data-job="tick"]').click(); wait(300)
    page.locator('#jobList [data-job="save"]').click(); wait(800)
    pan = js(f"""const p = S.engine.planting({json.dumps(one['id'])}), li = document.querySelector('#jobList li[data-job=harden]');
      const field = document.querySelector('#jobList li[data-job=field]');
      return {{ done: p.done && p.done.harden, date: p.date, state: li.dataset.state, text: li.textContent,
        toast: (document.querySelector('.toast') || {{}}).textContent || '', next: field.textContent,
        hint: field.querySelector('.job-late[title]')?.title }};""")
    check("recorded there, late: the job is done, the planting goes out as many days later, and both are said",
          pan["done"] == first["today"] and pan["date"] == plus(one["date"], one["late"]) and pan["state"] == "done"
          and "Hardened off" in pan["text"] and f"{one['late']} d late" in pan["text"] and "later" in pan["toast"]
          and f"{one['late']} d later" in pan["next"] and 'Edit “Transplant date”' in pan.get("hint", ""), pan)
    page.screenshot(path=str(shots / f"panel-jobs-{WIDTH}.png"))
    clip = js("const p = document.getElementById('inspectorBody'); return { wide: p.scrollWidth > p.clientWidth + 1, spill: [...document.querySelectorAll('#jobList li')].filter(li => li.scrollWidth > li.clientWidth + 1).map(li => li.textContent) };")
    check("the schedule fits the panel", not clip["wide"] and clip["spill"] == [], clip)
    page.locator('#jobList li[data-job="harden"] [data-job="back"]').click(); wait(700)
    unp = js(f"const p = S.engine.planting({json.dumps(one['id'])}); return {{ done: !!(p.done && p.done.harden), date: p.date }};")
    check("“take back” there clears it and returns the planting", not unp["done"] and unp["date"] == one["date"], unp)
    panel_closes_sowing()
    panel_more()

    # ── what survives a reload ──
    js(f"A.recordWork([{{ id: {json.dumps(one['id'])}, kind: 'harden' }}], {{ date: A.today() }})"); wait(900)
    page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); wait(900)
    kept2 = js(f"const p = S.engine.planting({json.dumps(one['id'])}); return {{ done: p.done && p.done.harden, date: p.date, pushed: !!W.pushed(p, 'harden'), late: W.steps(S.engine, p).find(s => s.kind === 'harden').late }};")
    check("a recorded job, its push and how late it was are in the saved plan", kept2["done"] == first["today"] and kept2["date"] == plus(one["date"], one["late"]) and kept2["pushed"] and kept2["late"] == one["late"], kept2)
    go(page, 'sow'); wait(600)

    # ── the printed sheet ──
    sheet = js("""const s = V.sheet(), f = V.figures().list.filter(l => l.week === now), j = V.jobs().filter(l => l.week === now && !l.passed);
      const tables = s.querySelectorAll('table'), rows = tables[0].querySelectorAll('tbody tr:not(.wkp-head):not(.wkp-half)');
      return { h1: s.querySelector('h1').textContent, rows: rows.length, want: f.length + j.length, boxes: [...rows].filter(r => /[☐☑]/.test(r.querySelector('.wkp-box').textContent)).length, done: [...rows].filter(r => r.querySelector('.wkp-box').textContent === '☑').length,
        wantDone: f.filter(l => l.state === 'done').length + j.filter(l => l.state === 'done').length, heads: [...tables[0].querySelectorAll('tr.wkp-head')].map(r => r.textContent), earlier: !!s.querySelector('h2'), cols: [...tables[0].querySelectorAll('thead th')].map(t => t.textContent) };""")
    check("the sheet is the week: a row and a box for every job, the done ones ticked, a column to write the day", sheet["rows"] == sheet["want"] and sheet["boxes"] == sheet["rows"] and sheet["done"] == sheet["wantDone"] and sheet["cols"][-1] == "Done on" and sheet["h1"].startswith("Week of May 3"), sheet)
    check("it is set out by job, and what is late comes after the week", "Harden off" in sheet["heads"] and "Plant out" in sheet["heads"] and any(h.startswith("Sow") for h in sheet["heads"]) and sheet["earlier"], sheet["heads"])
    sheet2 = js("const s = V.sheet(), t = s.querySelectorAll('table'), out = { h2: (s.querySelector('h2') || {}).textContent, rows: t.length > 1 ? t[1].querySelectorAll('tbody tr:not(.wkp-head):not(.wkp-half)').length : 0, want: V.figures().list.filter(l => l.week < now && l.state !== 'done').length + V.jobs().filter(l => l.week < now && l.state !== 'done').length }; V.showWeek(E.d2s(E.addDays(E.s2d(now), 7))); out.next = [V.sheet().querySelector('h1').textContent, !!V.sheet().querySelector('h2')]; V.show(A.today()); return out;")
    check("what is late is on this week's sheet, every task of it, because that is where it is listed: a later week's sheet has none", sheet2["h2"] == "Not recorded from earlier weeks" and sheet2["rows"] == sheet2["want"] and sheet2["want"] > 0 and sheet2["next"][0].startswith("Week of May 10") and sheet2["next"][1] is False, sheet2)
    page.evaluate("(() => { window.__printed = 0; window.print = () => { window.__printed += 1; }; })()")
    page.click("#wkPrint"); wait(200)
    pr = js("return { printed: window.__printed, cls: document.body.classList.contains('printing'), sheet: !!document.querySelector('#printSheet .wkp') };")
    page.emulate_media(media="print"); wait(150)
    shown = js("return { sheet: getComputedStyle($('printSheet')).display, top: getComputedStyle(document.querySelector('header.np-bar')).display, work: getComputedStyle(document.querySelector('main.work')).display, space: getComputedStyle(document.querySelector('#printSheet .wkp')).whiteSpace };")
    page.screenshot(path=str(shots / "week-print.png"), full_page=True)
    page.emulate_media(media="screen"); wait(1700)
    check("Print the week sends that sheet, and only that sheet, to the printer", pr["printed"] == 1 and pr["cls"] and pr["sheet"] and shown["sheet"] == "block" and shown["top"] == "none" and shown["work"] == "none" and shown["space"] == "normal", [pr, shown])
    check("and the page is itself again afterwards", not js("return document.body.classList.contains('printing');"))
    ctx.close()

    # ── a phone: the week is the whole page ──
    ctx, page = open_page(390, 844)
    js = lambda body: page.evaluate("(() => { " + PRE + " " + body + " })()")
    wait = lambda ms=350: page.wait_for_timeout(ms)
    ph = js("""const vis = e => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0, today = A.today(), open = t => t.state === 'open' || t.state === 'part';
      const rows = [...document.querySelectorAll('.view-sow .tk-row')].filter(vis), ticks = rows.map(r => r.querySelector('.tk-tick').getBoundingClientRect()), tabs = [...document.querySelectorAll('#tkTabs button')];
      return { phone: document.body.classList.contains('phone'), view: S.view, nav: vis(document.querySelector('nav.np-words')), lib: vis(document.querySelector('.library')), insp: vis(document.querySelector('.inspector')), season: vis(document.querySelector('.season')),
        week: vis(document.querySelector('.view-sow')), sideways: document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.view-sow').scrollWidth > document.querySelector('.view-sow').clientWidth + 1, title: $('wkTitle').textContent,
        rows: rows.length, halves: [...new Set(rows.map(r => r.closest('.tk-list').dataset.half))], lists: [...document.querySelectorAll('.tk-list')].filter(vis).length, tabs: tabs.map(b => [b.dataset.half, b.getAttribute('aria-selected'), b.textContent]),
        left: ['nursery', 'field'].map(h => V.tasks().filter(t => t.half === h && open(t) && t.due === today).length), wideRows: rows.filter(r => r.getBoundingClientRect().right > innerWidth + 1 || [...r.querySelectorAll('.tk-sub, .tk-title, .tk-put, .tk-flag')].some(c => c.getBoundingClientRect().right > innerWidth + 1)).length,
        box: Math.min(...ticks.map(b => Math.min(b.width, b.height))), save: vis($('saveState')), backup: vis($('dataBtn')), places: [...document.querySelectorAll('#phoneBar button')].filter(vis).map(b => b.textContent), undo: vis($('undoBtn')), print: !!$('wkPrint'), bench: !!document.querySelector('.view-sow .bn'), line: !!document.querySelector('.view-sow #bnLine'),
        top: document.querySelector('header.np-bar').getBoundingClientRect().height, step: Math.min(...[...document.querySelectorAll('.tk-step button')].map(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height))), day: Math.min(...[...document.querySelectorAll('.tk-day')].map(b => b.getBoundingClientRect().height)),
        head: document.querySelector('.tk-wk-head').scrollWidth <= document.querySelector('.tk-wk-head').clientWidth + 1 };""")
    check("on a phone the planner opens on today's tasks, and they are all there is: no map, no library, no other views", ph["phone"] and ph["view"] == "sow" and ph["week"] and ph["title"] == "Today" and not ph["nav"] and not ph["lib"] and not ph["insp"] and not ph["season"], ph)
    check("one list at a time, Nursery first, each row a block that fits the screen, with nothing running off sideways", ph["rows"] > 0 and ph["lists"] == 1 and ph["halves"] == ["nursery"] and ph["wideRows"] == 0 and not ph["sideways"] and ph["head"], ph)
    check("the ticks, the days and the week buttons are big enough for a thumb", ph["box"] >= 40 and ph["step"] >= 40 and ph["day"] >= 44, ph)
    check("the head is one line with the farm's name and Undo, the bar at the foot has the way to everything else, and while all is saved nothing is said of it", not ph["save"] and ph["backup"] and ph["places"][0] == "Today" and ph["places"][-1] == "More" and ph["undo"] and ph["top"] <= 60, ph)
    check("two tabs say what is left in each list, and there is no bench line or print button to scroll past", [t[:2] for t in ph["tabs"]] == [["nursery", "true"], ["field", "false"]] and ph["tabs"][0][2] == f"Nursery{ph['left'][0]} left" and ph["tabs"][1][2] == f"Field{ph['left'][1]} left" and not ph["bench"] and not ph["line"] and not ph["print"], ph)
    page.screenshot(path=str(shots / "phone-week.png"))
    pk = js("const l = V.jobs().find(l => l.week === now && l.state === 'open' && l.section === 'harden' && l.date < A.today()); return { key: l.key, ids: l.members.map(m => m.p.id), dates: l.members.map(m => m.p.date), late: E.dayDiff(E.s2d(A.today()), E.s2d(l.date)) };")
    for i in range(page.locator(".tk-list:not(.off) " + LATE).count()): page.locator(".tk-list:not(.off) " + LATE).first.click(); wait(250)
    r0 = row(pk["key"]); r0.scroll_into_view_if_needed(); r0.locator('[data-hook="tasks-tick"]').click(); page.wait_for_timeout(250); _ah = page.locator('[data-hook="tasks-ahead-yes"]'); _ah.first.click() if _ah.count() and _ah.first.is_visible() else None; wait(700)
    pb = js("const p = $('tkPop'), r = p.getBoundingClientRect(), k = p.querySelector('.tk-quick button').getBoundingClientRect(), c = p.querySelector('.tk-cell:not([disabled])').getBoundingClientRect(); return { pos: getComputedStyle(p).position, in: r.left >= 0 && r.right <= innerWidth + 1 && Math.abs(r.bottom - innerHeight) <= 1 && r.top >= 0, wide: r.width >= innerWidth - 1, button: k.height, quick: p.querySelector('.tk-quick').textContent, cell: Math.min(c.width, c.height), dim: getComputedStyle($('tkScrim')).backgroundColor };")
    check("a tap on a late task's tick brings the calendar up from the foot of the screen, whole, with Today to hit", pb["pos"] == "fixed" and pb["in"] and pb["wide"] and pb["button"] >= 44 and pb["quick"].startswith("Today") and pb["cell"] >= 40 and pb["dim"] != "rgba(0, 0, 0, 0)", pb)
    page.screenshot(path=str(shots / "phone-ticked.png"))
    page.click("#tkPop .tk-quick button"); wait(1500)
    pd = js(f"const ps = {json.dumps(pk['ids'])}.map(id => S.engine.planting(id)); return {{ done: ps.every(p => p.done && p.done.harden === A.today()), dates: ps.map(p => p.date), toast: document.querySelector('.toast').getBoundingClientRect().right <= innerWidth + 1 }};")
    check("recorded from the phone like anywhere else", pd["done"] and pd["dates"] == [js(f"return E.d2s(E.addDays(E.s2d('{d}'), {pk['late']}));") for d in pk["dates"]] and pd["toast"], pd)
    page.locator(".tk-list:not(.off) .tk-row:not(.done) .tk-words").first.click(); wait(500)
    wt = js("const o = document.querySelector('.tk-row.open'), was = E.d2s(S.date); return { open: !!o, map: o ? !!o.querySelector('[data-act=map]') : null, note: o ? o.querySelector('.tk-note').getBoundingClientRect().height : 0, skip: o ? !!o.querySelector('[data-act=skip]') : false, view: S.view, same: E.d2s(S.date) === was, sel: S.sel ? S.sel.type : null };")
    check("a tap on a task's words opens it for a note, a delay or a skip, with no way off to the map: the page does not wander, change the planner's date or select anything", wt["open"] and wt["map"] is False and wt["note"] >= 36 and wt["skip"] and wt["view"] == "sow" and wt["same"] and wt["sel"] is None, wt)
    page.keyboard.press("Escape"); wait(300)
    page.locator('#tkTabs [data-half="field"]').click(); wait(500)
    tb = js("const vis = e => getComputedStyle(e).display !== 'none'; return { halves: [...new Set([...document.querySelectorAll('.tk-row')].filter(r => vis(r.closest('.tk-list'))).map(r => r.closest('.tk-list').dataset.half))], sel: document.querySelector('#tkTabs [aria-selected=true]').dataset.half };")
    page.locator('#tkTabs [data-half="nursery"]').click(); wait(300)
    page.locator('.tk-step button').nth(1).click(); wait(500)
    nx = js("return { week: V.where().week, day: V.where().day, title: $('wkTitle').textContent, today: !!$('wkToday'), tab: tb => 0 };".replace("tab: tb => 0", "planner: E.d2s(S.date)"))
    check("the other list is one tap away, and so is the next week, whole; “Today” comes back", tb["halves"] == ["field"] and tb["sel"] == "field" and nx["week"].endswith("-05-10") and nx["day"] is None and nx["title"] == "Next week" and nx["today"], [tb, nx])
    page.click("#wkToday"); wait(400)
    save_menu(page); wait(300)
    mn = js("const m = $('dataMenu'), r = m.getBoundingClientRect(), s = $('syncBtn').getBoundingClientRect(); return { open: !m.hidden, in: r.left >= 0 && r.right <= innerWidth + 1, sync: s.width > 0 && s.bottom <= innerHeight };")
    check("Backup opens within the screen, with Cloud sync in reach", mn["open"] and mn["in"] and mn["sync"], mn)
    page.screenshot(path=str(shots / "phone-menu.png"))
    page.keyboard.press("Escape"); wait(200)
    full_planner(page); wait(600)
    fl = js("return { phone: document.body.classList.contains('phone'), nav: getComputedStyle(document.querySelector('nav.np-words')).display };")
    check("“Full planner” leaves the phone page for the visit", not fl["phone"] and fl["nav"] != "none", fl)
    ctx.close()
    # a wide window made narrow, and wide again
    ctx, page = open_page(1280, 800)
    page.set_viewport_size({"width": 600, "height": 800}); page.wait_for_timeout(500)
    a = page.evaluate("({ phone: document.body.classList.contains('phone'), view: LRFApp.state.view })")
    page.set_viewport_size({"width": 1280, "height": 800}); page.wait_for_timeout(500)
    b = page.evaluate("({ phone: document.body.classList.contains('phone'), nav: getComputedStyle(document.querySelector('nav.np-words')).display })")
    check("a window made narrow becomes the week; made wide again, it is the planner", a["phone"] and a["view"] == "sow" and not b["phone"] and b["nav"] != "none", [a, b])
    ctx.close()

    # ── #776: taking back two late jobs in either order on the planting card, with reloads and Undo/Redo ──
    def farm_stock(p):
        """All of the made-up farm's seed on hand, as tests/today_first_check.py gives it: the built site's backup holds none."""
        if backup and not p.evaluate("((LRFApp.state.plan.seedInventory || {}).lots || []).length"):
            lots = json.loads((Path(__file__).resolve().parent / "farm/data/inventory.json").read_text())["lots"]
            p.evaluate("(arg) => { LRFApp.editStock('Farm seed', (lib, ctx) => arg.reduce((l, a) => LRFSeedLib.addLot(l, { key: a.key, unit: a.unit, quantity: a.quantity, status: 'usable', year: 2026 }, ctx), lib), 'check'); LRFSowView.render(); }",
                       [{k: a[k] for k in ("key", "unit", "quantity")} for a in lots if a.get("usable")])
            p.wait_for_timeout(900)

    def open_card_page(year=2027):
        c = browser.new_context(viewport={"width": WIDTH, "height": 900}, color_scheme="light")
        p = c.new_page()
        p.add_init_script(fake(year))
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
        p.goto(url)
        p.wait_for_function("window.LRFApp && LRFApp.state.ready && (LRFApp.state.inventoryRead === 'ready' || !!LRFApp.state.plan.seedInventory)")
        p.wait_for_timeout(900)
        if backup:
            p.set_input_files("#importFile", backup)
            p.wait_for_timeout(400)
            if p.locator("dialog[open] .btn.primary").count():
                p.locator("dialog[open] .btn.primary").click()
            p.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000)
            p.wait_for_timeout(1200)
        farm_stock(p)
        return c, p

    def check_take_back_order(first_kind, second_kind):
        c, p = open_card_page()
        ev = lambda body: p.evaluate("(() => { " + PRE + " const F = LRFForecast; " + body + " })()")
        def reload_page():
            p.wait_for_timeout(900)
            p.reload()
            p.wait_for_function("window.LRFApp && LRFApp.state.ready && (LRFApp.state.inventoryRead === 'ready' || !!LRFApp.state.plan.seedInventory)")
            p.wait_for_timeout(900)
        def open_work(pid):
            ev(f"A.setView('timeline'); A.select({{ type: 'planting', id: {json.dumps(pid)} }});")
            p.wait_for_timeout(500)
            if not p.locator('[data-hook="gc-more"]').count() and p.locator('[data-hook="gc-worth"]').count():   # every figure and step
                p.click('[data-hook="gc-worth"]')
                p.wait_for_timeout(350)
        def snap(pid, weeks):
            return ev(f"""const q = S.engine.planting({json.dumps(pid)}), r = S.engine.calc(q), s = SL.sowing(S.engine, q), y = S.engine.yieldOf(q, r);
              const inv = A.inventoryNow();
              const seed = SL.lotsFor(inv, s.key).filter(l => l.unit === s.stockUnit && l.life === 'usable').reduce((n, l) => n + Number(l.quantity), 0);
              const m = F.kept(S.engine, {{ year: A.planYear(), use: 'commercial' }});
              const wk = {json.dumps(weeks)}.map(w => F.sendShown(F.weekSupply(m, S.engine, q.cropId + '|' + y.unit, w, {{ use: 'commercial' }}).available, y.unit));
              return {{ id: q.id, date: q.date, sow: E.d2s(r.plannedSow), harden: E.d2s(S.engine.hardenPlanned(r)), first: E.d2s(r.first), done: q.done || null, seed, weeks: wk }};""")
        base = ev("""const q = S.engine.planting('p0001') || S.plan.plantings.find(x => { const r = S.engine.calc(x); return r && !r.rack && !r.tw && r.plannedSow && !x.done && !x.sowOn && S.engine.hardenPlanned(r) && E.d2s(S.engine.hardenPlanned(r)) < A.today(); });
          const r = S.engine.calc(q), w0 = T.monday(E.d2s(r.first));
          return { id: q.id, sowLate: E.d2s(E.addDays(r.plannedSow, 3)), datePlus3: E.d2s(E.addDays(E.s2d(q.date), 3)), weeks: [w0, E.d2s(E.addDays(E.s2d(w0), 7)), E.d2s(E.addDays(E.s2d(w0), 14))] };""")
        orig = snap(base["id"], base["weeks"])
        ev(f"A.recordSowing({json.dumps(base['id'])}, {{ date: {json.dumps(base['sowLate'])} }});")
        reload_page()
        h_late = ev(f"const q = S.engine.planting({json.dumps(base['id'])}); return E.d2s(E.addDays(S.engine.hardenPlanned(S.engine.calc(q)), 2));")
        ev(f"A.recordWork([{{ id: {json.dumps(base['id'])}, kind: 'harden' }}], {{ date: {json.dumps(h_late)} }});")
        reload_page()
        both = snap(base["id"], base["weeks"])
        def click_back(kind):
            open_work(base["id"])
            sel = '[data-hook="card-sow-back"]' if kind == "sow" else f'[data-hook="card-job-back"][data-job={json.dumps(kind)}]'
            p.locator(sel).click()
            p.wait_for_timeout(700)
        click_back(first_kind)
        reload_page()
        mid = snap(base["id"], base["weeks"])
        mid_ui = None
        if first_kind == "sow":
            open_work(base["id"])
            mid_ui = ev("return { harden: (document.querySelector('[data-hook=\"card-job\"][data-job=\"harden\"]') || {}).textContent || '', field: (document.querySelector('[data-hook=\"card-job\"][data-job=\"field\"]') || {}).textContent || '' };")
        click_back(second_kind)
        after2 = snap(base["id"], base["weeks"])
        p.locator("#undoBtn").click()
        p.wait_for_timeout(500)
        after_undo = snap(base["id"], base["weeks"])
        p.locator("#redoBtn").click()
        p.wait_for_timeout(500)
        after_redo = snap(base["id"], base["weeks"])
        reload_page()
        final = snap(base["id"], base["weeks"])
        c.close()
        return {"base": base, "orig": orig, "both": both, "mid": mid, "mid_ui": mid_ui, "after2": after2, "after_undo": after_undo, "after_redo": after_redo, "final": final}

    tb_sh = check_take_back_order("sow", "harden")
    tb_hs = check_take_back_order("harden", "sow")
    check("#776 card: clearing sowing first keeps surviving hardening off shift (5 d late / 5 d later) and restores seed once across reload",
          tb_sh["mid"]["date"] == tb_sh["both"]["date"]
          and tb_sh["mid"]["done"] and "sow" not in tb_sh["mid"]["done"] and "harden" in tb_sh["mid"]["done"]
          and tb_sh["mid"]["seed"] == tb_sh["orig"]["seed"] and tb_sh["mid"]["seed"] > tb_sh["both"]["seed"]
          and "5 d late" in (tb_sh["mid_ui"] or {}).get("harden", "")
          and "5 d later" in (tb_sh["mid_ui"] or {}).get("field", ""),
          tb_sh)
    check("#776 card: clearing sowing then hardening off restores dates, seed stock and commercial forecast after Undo, Redo and reload",
          tb_sh["after2"] == tb_sh["orig"]
          and tb_sh["after_undo"]["date"] == tb_sh["mid"]["date"] and tb_sh["after_undo"]["done"] == tb_sh["mid"]["done"] and tb_sh["after_undo"]["seed"] == tb_sh["orig"]["seed"]
          and tb_sh["after_redo"] == tb_sh["orig"]
          and tb_sh["final"] == tb_sh["orig"],
          tb_sh)
    check("#776 card: clearing hardening off then sowing restores the exact same dates, seed stock and commercial forecast after Undo, Redo and reload",
          tb_hs["mid"]["date"] == tb_hs["base"]["datePlus3"] and tb_hs["mid"]["seed"] == tb_hs["both"]["seed"]
          and tb_hs["after2"] == tb_hs["orig"]
          and tb_hs["after_undo"]["date"] == tb_hs["mid"]["date"] and tb_hs["after_undo"]["done"] == tb_hs["mid"]["done"] and tb_hs["after_undo"]["seed"] == tb_hs["both"]["seed"]
          and tb_hs["after_redo"] == tb_hs["orig"]
          and tb_hs["final"] == tb_hs["orig"],
          tb_hs)

    check("no error was written to the console", errors == [], errors[:5])
    browser.close()
finish()
