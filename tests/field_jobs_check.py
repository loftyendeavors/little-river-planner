"""Tasks, the field jobs of a day (js/sowview.js, #758) in a real browser, on the made-up farm: by work area in the plan's garden
order and by bed in natural order; no "Mark all done" on field work, a named button an area instead; a job whose bed is not free
is never in it; the jobs are looked up again at the press; one Undo takes back exactly the group; and it is still so after a reload.
The days used: June 25 (eight tower plantings and one bed that is still held) and April 19 (a row of two towers beside single ones).
usage: python3 -I field_jobs_check.py <app-dir> <shots-dir>     env: WIDTH=390, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
LATE_STAY = "(() => { let own; Object.defineProperty(window, 'LRFTodayMissed', { configurable: true, get: () => own, set: x => { own = x; x.wait = 1e4; } }); })();"   # every late sowing stays in the lists, for the checks of the late jobs' own workings; what leaves them after two weeks is today_check.py's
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
       "const list = () => document.getElementById('tkRows');"
       "const fieldRows = () => [...list().querySelectorAll('[data-hook=\"tasks-row\"][data-state=\"open\"]')].filter(r => V.tasks().find(t => t.key === r.dataset.line).half === 'field');"
       "const buttons = () => [...list().querySelectorAll('[data-hook=\"tasks-area-all\"]')];"
       "const jobs = b => JSON.parse(b.dataset.jobs), done = (id, kind) => SL.doneDate(S.engine.planting(id), kind || 'field');"
       "const field = () => V.tasks().filter(t => t.half === 'field' && t.due === now);")
def js(page, body, arg=None):
    return page.evaluate("(arg) => { %s %s }" % (PRE, body), arg)
def settle(page):
    """Two frames, then nothing still moving: a press on a sheet that is still sliding up lifts off outside its button, and records nothing."""
    page.evaluate("() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)))")
    page.wait_for_function("document.getAnimations().every(a => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity)", timeout=20000)
def plan(page): return js(page, "return JSON.stringify(S.plan.plantings);")
def toast(page): return js(page, "return document.getElementById('toast').textContent;")

def by_area(page):
    """The total the day's field work stands in, pressed: its jobs by area, each area with its key."""
    js(page, "const b = [...document.querySelectorAll('.np-sums [data-work]')].find(b => ['plant', 'rest'].includes(b.dataset.work)); if (b) b.click(); return null;"); settle(page)

def open_on(browser, month, day, late=None, until=None):
    """A page on that day of the plan's year, with every earlier job recorded on its own day; `late` names plantings planted on another,
    and `until` leaves what was due from that day on unrecorded."""
    fake = ("(() => { const R = Date, off = new R(2027, %d, %d, 10).getTime() - R.now(); class D extends R { constructor(...a) "
            "{ if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();" % (month - 1, day))
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, has_touch=WIDTH < 700); ctx.add_init_script(LATE_STAY); ctx.add_init_script(fake); page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    page.evaluate("async () => { await LRFApp.loadInventory(); }")
    js(page, """A.setView('sow'); const [late, until] = arg;
      const before = V.tasks().filter(t => open(t) && t.due < (until || now));
      A.recordWork(before.flatMap(t => t.items().map(i => ({ ...i, date: (i.kind === 'field' && late[i.id]) || t.due }))), { date: now, follow: true });
      return null;""", [late or {}, until])
    settle(page); by_area(page)
    check(f"the earlier work of {month}/{day} is recorded, for the check to start from", until or not js(page, "return V.tasks().some(t => open(t) && t.due < now && t.half === 'field');"))
    return ctx, page

def run(pw):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ── June 25: the order, the button, what it records, Undo, a change under it, reload ──
    ctx, page = open_on(browser, 6, 25)
    seen = js(page, """return { rows: fieldRows().map(r => { const t = V.tasks().find(x => x.key === r.dataset.line), m = t.line.members[0]; return [m.r.g.order, m.r.g.name, String(m.r.b.bed), !!r.querySelector('[data-look]'), m.p.id]; }),
      all: document.querySelectorAll('[data-hook="tasks-mark-all"]').length, buttons: buttons().map(b => ({ text: b.textContent, ids: jobs(b).map(j => j.id), h: b.getBoundingClientRect().height })),
      wide: document.documentElement.scrollWidth - window.innerWidth };""")
    order = sorted(seen["rows"], key=lambda r: (r[0], r[1], int(r[2])))
    check("field jobs stand by work area in the plan's garden order, and by bed in natural order", len(seen["rows"]) == 9 and seen["rows"] == order, seen["rows"])
    check("the field list has no Mark all done", seen["all"] == 0, seen["all"])
    held = [r[4] for r in seen["rows"] if r[3]]
    check("one button, Finish 8 towers, and the held bed's job is not in it",
          [b["text"] for b in seen["buttons"]] == ["Finish 8 towers"] and len(seen["buttons"][0]["ids"]) == 8 and held == ["p0469"] and "p0469" not in seen["buttons"][0]["ids"], seen)
    check("on a phone the button is 44 high and nothing runs off the side", WIDTH >= 700 or (seen["buttons"] and seen["buttons"][0]["h"] >= 44 and seen["wide"] <= 0), seen)
    page.screenshot(path=str(shots / f"field-{WIDTH}.png"))
    ids = seen["buttons"][0]["ids"]
    before, undo0 = plan(page), js(page, "return S.undo.length;")
    page.locator('[data-hook="tasks-area-all"]').click(); settle(page)
    got = js(page, """return { done: arg.map(id => done(id)), plants: arg.reduce((n, id) => n + S.engine.calc(S.engine.planting(id)).plants, 0), held: done('p0469'), undo: S.undo.length,
      pop: V.where().pop, dialog: !!document.querySelector('dialog[open]'), open: field().filter(open).map(t => t.line.members[0].p.id) };""", ids)
    check("one press records the eight towers, 288 plants, and leaves the held bed open, with no question",
          all(d == "2027-06-25" for d in got["done"]) and got["plants"] == 288 and not got["held"] and got["open"] == ["p0469"] and got["pop"] is None and not got["dialog"], got)
    said = toast(page)
    check("it is one step, answered once with the count, the plants and Undo", got["undo"] == undo0 + 1 and "8 towers done, 288 plants" in said and "Undo" in said, said)
    page.locator("#toast button", has_text="Undo").first.click(); settle(page)
    check("Undo takes back exactly that group", plan(page) == before)

    # another device records Tower 12 while the button is still on screen
    js(page, "window.__old = buttons()[0]; const j = jobs(__old).find(x => x.name === 'Tower 12'); A.recordWork([{ id: j.id, kind: j.kind }], { date: now }); return null;")
    settle(page)
    check("drawn again, the button counts seven", js(page, "return buttons().map(b => b.textContent);") == ["Finish 7 towers"])
    undo1 = js(page, "return S.undo.length;")
    js(page, "list().append(__old); __old.click(); return null;"); settle(page)
    said = toast(page)
    check("a press on the older button records the seven still open and says what was left out",
          "7 of 8 towers done, 252 plants. Tower 12 was already recorded." in said and js(page, "return S.undo.length;") == undo1 + 1 and not js(page, "return done('p0469');"), said)
    undo2, after = js(page, "return S.undo.length;"), plan(page)
    js(page, "list().append(__old); __old.click(); return null;"); settle(page)
    said = toast(page)
    check("with none still open it records nothing and says so", said.startswith("Nothing recorded.") and js(page, "return S.undo.length;") == undo2 and plan(page) == after, said)
    page.wait_for_function("document.getElementById('saveState') && document.getElementById('saveState').dataset.state === 'saved' || LRFApp.storage() === 'memory'", timeout=20000)
    kept = js(page, "return arg.map(id => done(id));", ids)
    page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    page.evaluate("async () => { await LRFApp.loadInventory(); }")
    js(page, "A.setView('sow'); return null;"); settle(page); by_area(page)
    again = js(page, "return { done: arg.map(id => done(id)), held: done('p0469'), open: field().filter(open).map(t => t.line.members[0].p.id) };", ids)
    check("after a reload the eight are recorded and the held job is still on the list", again["done"] == kept and all(kept) and not again["held"] and again["open"] == ["p0469"], again)
    ctx.close()

    # ── one tower still holds its last planting (planted late): it is in no count ──
    ctx, page = open_on(browser, 6, 25, {"p0226": "2027-06-01"})
    got = js(page, "return { b: buttons().map(b => [b.textContent, jobs(b).map(j => j.name)]), flags: fieldRows().flatMap(r => [...r.querySelectorAll('[data-look]')]).map(f => f.textContent) };")
    check("a held tower is left out of the count and keeps its warning", [x[0] for x in got["b"]] == ["Finish 7 towers"] and "Tower 12" not in got["b"][0][1] and len(got["flags"]) == 2, got)
    if got["b"]:
        page.locator('[data-hook="tasks-area-all"]').click(); settle(page)
        check("and the press does not record it", not js(page, "return done('p0227');") and not js(page, "return done('p0469');") and "7 towers done, 252 plants" in toast(page), toast(page))
    ctx.close()
    # ── every tower held: no button ──
    ctx, page = open_on(browser, 6, 25, {p: "2027-06-01" for p in ["p0205", "p0212", "p0219", "p0226", "p0233", "p0240", "p0247", "p0254"]})
    got = js(page, "return { b: buttons().length, all: document.querySelectorAll('[data-hook=\"tasks-mark-all\"]').length, rows: fieldRows().length, flags: fieldRows().flatMap(r => [...r.querySelectorAll('[data-look]')]).length };")
    check("with every job held there is no button to finish them", got == {"b": 0, "all": 0, "rows": 9, "flags": 9}, got)
    ctx.close()

    # ── a day later the eight are late: the button asks the day, as a late tick does ──
    ctx, page = open_on(browser, 6, 26, until="2027-06-25")
    page.locator('[data-hook="tasks-late"]').click(); settle(page)
    before = plan(page)
    page.locator('[data-hook="tasks-area-all"]').first.click(); settle(page)
    check("on late work the button asks which day, and nothing is recorded yet", js(page, "return V.where().pop;") == "all" and plan(page) == before)
    # the sheet stands on the foot of a phone, so its keys move when the line under them changes with the pointer: the pointer is taken
    # off it and the key is given the keyboard first, which holds that line while the press comes in
    page.mouse.move(2, 2); page.locator('[data-hook="tasks-mark-all-each"]').focus(); settle(page)
    page.locator('[data-hook="tasks-mark-all-each"]').click(); settle(page)
    got = js(page, "return ['p0206', 'p0213', 'p0220', 'p0227', 'p0234', 'p0241', 'p0248', 'p0255'].map(id => done(id)).concat([done('p0469') || null]);")
    check("each on the day it was due records the eight and not the held bed", got == ["2027-06-25"] * 8 + [None] and "8 towers done, 288 plants" in toast(page), {"got": got, "said": toast(page)})
    ctx.close()

    # ── April 19: a row of two towers with one of them already recorded counts the other only ──
    ctx, page = open_on(browser, 4, 19)
    row = js(page, "const t = field().find(t => t.line.members.length === 2), m = t.line.members[0]; A.recordWork([{ id: m.p.id, kind: 'field' }], { date: now }); return { done: m.p.id, left: t.line.members[1].p.id };")
    settle(page)
    got = js(page, "return buttons().map(b => [b.textContent, jobs(b).map(j => j.id)]);")
    check("a partly finished row counts only its unfinished tower", len(got) == 1 and got[0][0] == "Finish 7 towers" and row["left"] in got[0][1] and row["done"] not in got[0][1], {"row": row, "buttons": got})
    before = plan(page)
    page.locator('[data-hook="tasks-area-all"]').click(); settle(page)
    said = toast(page)
    page.locator("#toast button", has_text="Undo").first.click(); settle(page)
    check("it records the seven, and Undo leaves the tower recorded before as it was", "7 towers done" in said and plan(page) == before and js(page, "return !!done(arg);", row["done"]), said)
    ctx.close()
    browser.close()

with sync_playwright() as pw:
    run(pw)
finish()
