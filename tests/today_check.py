"""Today (js/today.js) in a real browser on the made-up farm, on a pretended May 5 with a few jobs due and many late, at WIDTH wide:
the day's open jobs are listed, a total narrows the list, the ring records and gives back, a job's card records the seed that was typed,
keeps a note, skips and puts off; a day with nothing due lists the next jobs; the week is one press away.
usage: python3 -I today_check.py <app-dir> <shots-dir>     env: WIDTH=1707
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots, WIDTH = Path(sys.argv[1]), Path(sys.argv[2]), int(os.environ.get("WIDTH", "1707"))
shots.mkdir(parents=True, exist_ok=True)
PHONE = WIDTH < 700
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, errors = 0, [], []
def check(name, ok, detail=None):
    global passed
    if ok: passed += 1
    else: failed.append(f"{name}: {json.dumps(detail, default=str)[:600]}")

PRE = """const A = LRFApp, S = A.state, V = LRFSowView, open = t => t.state === 'open' || t.state === 'part', now = A.today(), rows = () => [...document.querySelectorAll('#tkRows [data-line]')],
  keys = () => rows().filter(r => !r.dataset.next && r.dataset.kind !== 'season' && (r.dataset.state === 'open' || r.dataset.state === 'part')).map(r => r.dataset.line).sort(), job = k => V.tasks().find(t => t.key === k);"""

def run(page):
    js = lambda body, arg=None: page.evaluate("arg => { " + PRE + body + " }", arg)
    hook = lambda name, inside="": page.locator(f'{inside} [data-hook="{name}"]')
    line = lambda key: f'#tkRows [data-line={json.dumps(key)}]'
    settle = lambda: page.wait_for_timeout(450)
    def press(name, inside=""):
        hook(name, inside).first.click()
        settle()
    def plan(): return js("return JSON.stringify(S.plan.plantings);")
    def undo_all():
        js("while (S.undo.length) A.undo();")
        settle()

    page.evaluate("LRFApp.setView('sow')")
    settle()
    page.screenshot(path=str(shots / f"today-{WIDTH}.png"))
    start = plan()
    day = js("return { shown: keys(), due: V.tasks().filter(t => open(t) && t.due === now).map(t => t.key).sort(), late: V.tasks().filter(t => open(t) && !t.before && t.due < now).length };")
    check("the page opens on every job due today that is still to do", day["shown"] == day["due"] and len(day["due"]) > 3, day)

    press("tasks-late")
    check("the late total shows every late job, and nothing else", js("return keys().length;") == day["late"] and js("return keys().every(k => job(k).due < now);"), day["late"])
    press("tasks-late")
    check("pressed again, the whole day is back", js("return keys();") == day["due"])

    # the ring: recorded today at once, and given back
    first = day["due"][0]
    press("tasks-tick", line(first))
    page.wait_for_timeout(700)
    did = js("const t = job(arg); return { state: t.state, on: t.on, now, listed: keys().includes(arg) };", first)
    check("a press on a job's ring records it as done today, and it leaves the open jobs", did["state"] == "done" and did["on"] == did["now"] and not did["listed"], did)
    press("tasks-done-fold")
    press("tasks-undo", line(first))
    check("Undo beside the done job puts it back among the open ones", js("return job(arg).state;", first) == "open" and first in js("return keys();"))
    undo_all()

    # a job's card: the seed that was typed is the seed that comes off stock
    sow = js("""const t = V.tasks().find(t => t.due === now && open(t) && t.sow && t.items().length === 1 && t.line.unit === 'seeds' && t.line.amount > 20); return t && { key: t.key, id: t.items()[0].id, planned: t.line.amount };""")
    check("a sowing of seed is due, for the card's check", sow)
    if sow:
        used = lambda: js("const p = S.engine.planting(arg); return ((p.workflow || {}).seedUse || []).filter(u => !u.reversed).reduce((n, u) => n + u.quantity, 0);", sow["id"])
        press("tasks-open", line(sow["key"]))
        press("tasks-card-more")
        page.locator('[data-hook="tasks-note"]').fill("Thin seed, sown by hand")
        page.locator('[data-hook="tasks-seed-input"]').click()   # the press that leaves the note is not lost
        page.keyboard.press("Control+a")
        page.keyboard.type("-5")
        check("an amount that is no amount cannot be recorded", hook("tasks-card-done").is_disabled())
        page.keyboard.press("Control+a")
        page.keyboard.type("11")
        page.screenshot(path=str(shots / f"card-{WIDTH}.png"))
        press("tasks-card-done")
        page.wait_for_timeout(700)
        rec = js("const t = job(arg.key); return { state: t.state, note: JSON.stringify(S.engine.planting(arg.id)).includes('Thin seed, sown by hand'), card: !!document.querySelector('[data-hook=\"tasks-card\"]') };", sow)
        check("the card records the sowing with the 11 seeds typed and keeps the note", rec["state"] == "done" and rec["note"] and used() == 11, [rec, used(), sow])
        check("the card closes once its job is recorded", not rec["card"])
        undo_all()
        press("tasks-open", line(sow["key"]))
        press("tasks-card-more")
        press("tasks-skip")
        check("Skip leaves the job out of the day, with nothing recorded as done", js("return job(arg).state;", sow["key"]) == "skipped" and used() == 0 and sow["key"] not in js("return keys();"))
        undo_all()

    # put off through the card, to the first later day the plan takes
    off = js("""for (const t of V.tasks().filter(t => t.due === now && open(t))) for (let i = 1; i < 15; i++) { const to = LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(now), i)); if (to.slice(0, 7) === now.slice(0, 7) && A.delayCheck(t.items(), to).ok) return { key: t.key, to, ids: t.items().map(i => i.id) }; } return null;""")
    check("a job of the day can go later, for the check of putting off", off)
    if off:
        press("tasks-open", line(off["key"]))
        press("tasks-delay")
        page.locator(f'#tkPop .tk-cell[data-pick="{off["to"]}"]').click()
        settle()
        if hook("tasks-delay-save").count(): press("tasks-delay-save")
        check("Put it off moves the job to the day picked, off today's list", js("return V.tasks().some(t => t.due === arg.to && t.items().some(i => arg.ids.includes(i.id)));", off) and off["key"] not in js("return keys();"), off)
        undo_all()
    check("Undo has given back the plan as it was", plan() == start)

    # a day with nothing due lists what comes next
    free = js("""const days = new Set(V.tasks().filter(open).map(t => t.due)); for (let i = 1; i < 40; i++) { const k = LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(now), i)); if (!days.has(k)) return k; } return null;""")
    js("V.show(arg);", free)
    settle()
    nxt = js("return { own: keys(), next: rows().filter(r => r.dataset.next).map(r => r.dataset.due), want: V.tasks().filter(t => open(t) && t.due > arg).map(t => t.due).sort() };", free)
    check("a day with nothing due says so and lists the next jobs in order", nxt["own"] == [] and len(nxt["next"]) > 0 and nxt["next"] == nxt["want"][:len(nxt["next"])] and "Nothing is planned" in page.locator("#tkRows").inner_text(), [free, nxt["next"], nxt["want"][:8]])
    js("V.show(now);")
    settle()

    if PHONE:
        press("tasks-open", line(first))
        box = js("const r = document.querySelector('[data-hook=\"tasks-card\"]').getBoundingClientRect(); return [r.left, r.right, r.bottom, innerWidth, innerHeight, r.top];")
        check("on a phone a job's card stands whole at the foot of the screen", box[0] >= 0 and box[1] <= box[3] and abs(box[2] - box[4]) < 2 and box[5] >= 0, box)
        press("tasks-card-close")
        check("its cross closes it", hook("tasks-card").count() == 0)
        press("tasks-mode")
    else: page.locator('.np-today nav button', has_text="Whole week").click(); settle()
    check("the whole week is one press away", js("return V.where().day;") is None and page.locator("#swWrap .tk-list").count() == 2)
    check("Record harvest is there on the whole week too", page.locator('#swWrap [data-act="harvest"]').is_visible())
    check("nothing runs off the side", js("return document.documentElement.scrollWidth <= innerWidth + 1;"))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 844}, is_mobile=PHONE, has_touch=PHONE, reduced_motion="reduce", timezone_id="America/New_York")
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.set_fixed_time("2027-05-05T10:00:00-04:00")
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html")
    page.wait_for_function("window.LRFApp && LRFApp.state.ready && (LRFApp.state.inventoryRead === 'ready' || !!LRFApp.state.plan.seedInventory)")
    try: run(page)
    except Exception as e: check("the check ran to its end", False, repr(e)[:500])
    check("no error on the page", not errors, errors[:4])
    browser.close()
server.shutdown()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed}))
sys.exit(1 if failed else 0)
