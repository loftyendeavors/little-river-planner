"""Tasks, the Delay calendar (js/sowview.js, js/appwork.js delayCheck, #759) in a real browser, on the made-up farm: the save's own
checks asked before a day is pressed; a refused shortcut not offered; a refused day saves nothing and names the crop in the way;
the first day that works offered by name; no calendar where no day is taken; the season's amounts said before a day that changes
them; the save checks again; looking and closing change nothing.
The cases: June 25 (p0469, lettuce whose bed carrots need Aug 12), May 28 (the two Gable Moon tomatoes, May 28 to June 4),
May 3 (a sowing with a later day that works).
usage: python3 -I delay_fit_check.py <app-dir> <shots-dir>     env: WIDTH=390, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
WIDTH = int(os.environ.get("WIDTH", "390")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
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
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, V = LRFSowView, SL = LRFSeedLib, now = A.today(), open = t => t.state === 'open' || t.state === 'part';"
       "const list = () => document.querySelector('#swWrap .tk-list[data-half=\"field\"]');"
       "const buttons = () => [...list().querySelectorAll('[data-hook=\"tasks-area-all\"]')];"
       "const jobs = b => JSON.parse(b.dataset.jobs), done = (id, kind) => SL.doneDate(S.engine.planting(id), kind || 'field');"
       "const field = () => V.tasks().filter(t => t.half === 'field' && t.due === now);")
def js(page, body, arg=None):
    return page.evaluate("(arg) => { %s %s }" % (PRE, body), arg)
def settle(page):
    page.evaluate("() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)))")
def plan(page): return js(page, "return JSON.stringify(S.plan.plantings);")
def toast(page): return js(page, "return document.getElementById('toast').textContent;")

def open_on(browser, month, day, late=None, until=None):
    """A page on that day of the plan's year, with every earlier job recorded on its own day; `late` names plantings planted on another,
    and `until` leaves what was due from that day on unrecorded."""
    fake = ("(() => { const R = Date, off = new R(2027, %d, %d, 10).getTime() - R.now(); class D extends R { constructor(...a) "
            "{ if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();" % (month - 1, day))
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, has_touch=WIDTH < 700); ctx.add_init_script(fake); page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    page.evaluate("async () => { await LRFApp.loadInventory(); }")
    js(page, """A.setView('sow'); V.showWeek(A.today()); const [late, until] = arg;
      const before = V.tasks().filter(t => open(t) && t.due < (until || now));
      A.recordWork(before.flatMap(t => t.items().map(i => ({ ...i, date: (i.kind === 'field' && late[i.id]) || t.due }))), { date: now, follow: true });
      V.setScope('field'); return null;""", [late or {}, until])
    settle(page)
    check(f"the earlier work of {month}/{day} is recorded, for the check to start from", until or not js(page, "return V.tasks().some(t => open(t) && t.due < now && t.half === 'field');"))
    return ctx, page

# the field_jobs_check helpers above name their results; these read the calendar
CAL = ("window.$ = id => document.getElementById(id); const pop = $('tkPop'), q = s => [...pop.querySelectorAll(s)];"
       "return { open: V.where().pop, hint: $('tkHint') && $('tkHint').textContent, quick: q('[data-hook=\"tasks-quick\"]').map(b => [b.dataset.pick, b.textContent]),"
       " cal: !!pop.querySelector('.tk-cal'), save: q('[data-hook=\"tasks-delay-save\"]').map(b => b.textContent), review: q('[data-hook=\"tasks-schedule\"]').length,"
       " said: q('[data-hook=\"tasks-schedule\"], [data-hook=\"tasks-delay-save\"]').map(b => b.getAttribute('aria-describedby')),"
       " low: q('.tk-plain, .tk-quick button').map(b => b.getBoundingClientRect().height).filter(x => x < 44), role: $('tkHint') && $('tkHint').getAttribute('role') };")
def cal(page): return js(page, CAL)
def delay(page, pid):
    """Open the Delay calendar of the task that holds that planting, as a grower does: its row, then Delay."""
    key, half = js(page, "const t = V.tasks().find(t => open(t) && t.items().some(i => i.id === arg)); return [t.key, t.half];", pid)
    js(page, "A.setView('sow'); V.showWeek(A.today()); V.setScope(arg); return null;", half); settle(page)
    row = page.locator(f'.tk-row[data-line={json.dumps(key)}]').first
    if not row.locator('[data-act="delay"]:visible').count(): row.locator(".tk-words").click(); settle(page); page.wait_for_timeout(400)
    row.locator('[data-act="delay"]:visible').first.click(); settle(page)
def press(page, day):
    for _ in range(8):
        if page.locator(f'#tkPop .tk-cell[data-pick="{day}"]').count(): break
        page.locator('#tkPop [data-month="1"]').click(); settle(page)
    page.locator(f'#tkPop .tk-cell[data-pick="{day}"]').click(); settle(page)
def shut(page): page.keyboard.press("Escape"); settle(page)
def state(page): return js(page, "return [JSON.stringify(S.plan), S.undo.length];")
SEASON = "return ['p0092', 'p0093'].map(id => { const p = S.engine.planting(id), r = S.engine.calc(p); return [p.date, E.d2s(r.first), Math.round(S.engine.yieldOf(p, r).units * 1000) / 1000]; });"

def run(pw):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ── June 25: lettuce whose bed carrots need in August ──
    ctx, page = open_on(browser, 6, 25)
    before = state(page)
    delay(page, "p0469")
    got = cal(page)
    check("Tomorrow would be refused, so no shortcut is offered", got["quick"] == [] and got["cal"], got)
    check("the calendar says at once that no day works, and which crop", got["hint"] == "No date works in this bed: carrots need it Aug 12.", got["hint"])
    page.screenshot(path=str(shots / f"none-{WIDTH}.png"))
    for day in ["2027-06-26", "2027-06-29"]:
        press(page, day)
        got = cal(page)
        check(f"{day} pressed saves nothing, stays open and names the crop and its day", got["open"] == "delay" and got["hint"] == "Carrots need this bed Aug 12" and got["save"] == [] and state(page) == before, got)
    check("the reason is read with the way on, a live line and the button's description, and presses are 44 high on a phone",
          got["role"] == "status" and got["said"] == ["tkHint"] and (WIDTH >= 700 or not got["low"]), got)
    twice = js(page, "for (let k = E.s2d('2027-09-01'); k.getFullYear() === 2027; k = E.addDays(k, 1)) if (A.delayCheck([{ id: 'p0469', kind: 'field' }], E.d2s(k)).ok) return E.d2s(k); return null;")
    if twice: press(page, twice)
    got = cal(page)
    check("a day the save takes only because the overlap does not grow says the carrots are still there, and waits for its own button",
          bool(twice) and got["hint"].startswith("Carrots are in this bed until Nov ") and "Saving leaves it booked twice." in got["hint"] and len(got["save"]) == 1 and state(page) == before, [twice, got])
    shut(page); delay(page, "p0469"); press(page, "2027-06-29")
    why = js(page, "return A.delayWork([{ id: 'p0469', kind: 'field' }], '2027-06-29', { quiet: true }).refused;")
    check("the save itself still refuses it", "would overlap Russet Glow carrots" in (why or "") and state(page) == before, why)
    page.locator('[data-hook="tasks-schedule"]').click(); settle(page); settle(page)
    got = js(page, "return [S.view, S.sel && S.sel.id, E.d2s(S.date), V.where().pop];")
    check("Review schedule opens the Timeline at that planting and day, and changes nothing", got == ["timeline", "p0469", "2027-06-29", None] and state(page) == before, got)
    ctx.close()

    # ── the bed is free when the calendar opens and is booked before the press ──
    ctx, page = open_on(browser, 6, 25)
    js(page, "A.removePlantings(['p0101']); return null;"); settle(page)
    delay(page, "p0469")
    got = cal(page)
    check("with the carrots out of the plan Tomorrow is offered", got["quick"] and got["quick"][0][0] == "2027-06-26" and got["quick"][0][1].startswith("Tomorrow"), got)
    js(page, "window.$ = id => document.getElementById(id); window.__old = $('tkPop').querySelector('[data-hook=\"tasks-quick\"]'); A.undo({ quiet: true }); return null;"); settle(page)
    got, before = cal(page), state(page)
    check("the carrots back, the open calendar drops the shortcut and says why", got["quick"] == [] and got["hint"].endswith("arrots need this bed Aug 12"), got)
    js(page, "$('tkPop').append(__old); __old.click(); return null;"); settle(page)
    check("a press on the older shortcut is checked again and saves nothing", state(page) == before and cal(page)["hint"].endswith("Carrots need this bed Aug 12"), cal(page))
    ctx.close()

    # ── May 28: the two Gable Moon tomatoes to June 4 ──
    ctx, page = open_on(browser, 5, 28)
    before, was = state(page), js(page, SEASON)
    check("the plan starts as the issue has it: first picks Aug 7 and Aug 3, 162.9 lb together", [x[1] for x in was] == ["2027-08-07", "2027-08-03"] and round(sum(x[2] for x in was), 3) == 162.9, was)
    delay(page, "p0092"); press(page, "2027-06-04")
    got = cal(page)
    check("June 4 is said before it is saved: the first pick and the season's pounds", got["hint"] == "First pick Aug 10, about 14 lb less this season" and got["save"] == ["Delay it to Fri Jun 4"] and got["said"] == ["tkHint"], got)
    check("and nothing is saved by looking", state(page) == before and got["open"] == "delay", got)
    page.screenshot(path=str(shots / f"season-{WIDTH}.png"))
    shut(page)
    check("closing it changes nothing", state(page) == before)
    delay(page, "p0092"); press(page, "2027-06-04")
    page.locator('[data-hook="tasks-delay-save"]').click(); settle(page)
    now = js(page, SEASON)
    check("its button saves it, and the forecast is what the line said: Aug 10, 148.755 lb", [x[0] for x in now] == ["2027-06-04"] * 2 and min(x[1] for x in now) == "2027-08-10" and round(sum(x[2] for x in now), 3) == 148.755, now)
    page.locator("#toast button", has_text="Undo").first.click(); settle(page)
    check("one Undo takes it back", state(page)[0] == before[0])
    # a day that changes no amount needs no second press
    same = js(page, "const amount = (eng, t) => t.items().reduce((n, i) => { const p = eng.planting(i.id), y = eng.yieldOf(p, eng.calc(p)); return n + (y && y.set ? y.units : 0); }, 0);"
                    "for (const t of V.tasks().filter(t => open(t) && t.due >= now && t.id !== 'out')) { const k = E.d2s(E.addDays(E.s2d(t.due), 1)), f = A.delayCheck(t.items(), k);"
                    " if (f.ok && amount(S.engine, t) > 0 && Math.abs(amount(f.engine, t) - amount(S.engine, t)) < 0.05) return [t.items()[0].id, k, t.due]; } return null;")
    check("a task whose next day keeps the same amount exists, for the check", bool(same), same)
    if same:
        js(page, "V.show(arg); return null;", same[2]); settle(page)
        undo = state(page)[1]
        delay(page, same[0]); press(page, same[1])
        check("a day that changes no amount saves on the one press", not js(page, "return V.where().pop;") and state(page)[1] == undo + 1, [same, cal(page)])
        js(page, "A.undo({ quiet: true }); V.show(now); return null;"); settle(page)
    # a crop with no yield to forecast has no line
    js(page, "const c = S.plan.crops.find(c => c.id === S.engine.planting('p0092').cropId); A.commit('no yield', [{ kind: 'crop', before: c, after: { ...c, yield: '' } }], { unchecked: true });"
             "for (const id of ['p0092', 'p0093']) { const p = S.engine.planting(id); if (p.yield != null) A.commit('no own yield', [{ before: p, after: { ...p, yield: '' } }], { unchecked: true }); } return null;"); settle(page)
    delay(page, "p0092"); press(page, "2027-06-04")
    check("with no yield to forecast there is no line and no second press", js(page, "return [V.where().pop, S.engine.planting('p0092').date];") == [None, "2027-06-04"], cal(page))
    ctx.close()

    # ── May 3: a sowing whose bed is booked, with a day later in the season that works ──
    ctx, page = open_on(browser, 5, 3)
    before = state(page)
    delay(page, "p0461")
    got = cal(page)
    first = got["quick"][0] if got["quick"] else ["", ""]
    check("the first day that works is offered by name, with why the usual one is not", first[1] == "Sat Aug 28, first day it fits" and got["hint"] == "Bush bean needs this bed Jun 27.", got)
    fits = js(page, "const t = V.tasks().find(t => t.items().some(i => i.id === 'p0461') && open(t)); const f = A.delayCheck(t.items(), arg), p = f.ok && f.engine.planting('p0461');"
                    "return [f.ok, p && f.engine.conflicts(p, f.engine.calc(p)).length, p && f.engine.calc(p).harvestDays > 0];", first[0])
    check("that day is one the save takes, in clear ground, with a harvest", fits == [True, 0, True], fits)
    check("looking changes nothing", state(page) == before)
    page.locator('[data-hook="tasks-quick"]').click(); settle(page)
    if page.locator('[data-hook="tasks-delay-save"]').count(): page.locator('[data-hook="tasks-delay-save"]').click(); settle(page)
    check("and it saves", state(page)[1] == before[1] + 1 and not js(page, "return V.where().pop;"), cal(page))
    ctx.close()

    # ── no day at all: the bed is held for good ──
    ctx, page = open_on(browser, 6, 25)
    js(page, "const b = S.engine.bedOf(S.engine.planting('p0469').bedId); A.commit('rest the bed', [{ kind: 'bed', before: b, after: { ...b, restPeriods: [{ from: '2027-07-30', to: '2028-03-01', active: true }] } }], { unchecked: true }); return null;"); settle(page)
    any_day = js(page, "let n = 0; for (let k = E.s2d('2027-06-26'); k <= E.s2d('2027-12-31'); k = E.addDays(k, 1)) if (A.delayCheck([{ id: 'p0469', kind: 'field' }], E.d2s(k)).ok) n++; return n;")
    check("the set-up leaves no day the save takes", any_day == 0, any_day)
    delay(page, "p0469")
    got = cal(page)
    check("where no day is taken there is no calendar and no shortcut, only why and the way on", not got["cal"] and got["quick"] == [] and got["hint"].startswith("No date works in this bed") and got["review"] == 1, got)
    ctx.close()
    browser.close()

with sync_playwright() as pw:
    try: run(pw)
    except Exception as e:   # a calendar that does not do what is asked leaves a press with nothing to press: said as a failure, not a crash
        check("the check reaches its end", False, str(e)[:300])
finish()
