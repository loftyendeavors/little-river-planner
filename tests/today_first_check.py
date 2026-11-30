"""Tasks with Today first (js/sowview.js; owner, Nov 30), in a real browser on the made-up farm, on a pretended May 5 of the plan's
year with nothing recorded, so that both halves hold work due today and a long run of late work:
  today's day view and This week put the Today group first, and what is late is one line under it, in the orange kept for late
  work, saying how many, its trays and the day it goes back to; a press opens its rows in place (the half's late tasks, oldest
  first, with Mark all done), another folds them, and each half stays as the grower left it while the page is open; with nothing
  due today one quiet line says so, with the Late line directly under it; another week or another day has no Late line;
  a delay the plan turns down is said on its row, once (Not delayed, what it would overlap, that nothing changed), with no
  message, nothing changed and nothing to undo; a late record that books ground twice says so second in its one answer, naming
  the pair and Loose ends; Upcoming weeks follows a later week on screen; a task planned later is put off from its own day;
  at 1707 × 960 both halves show Today above the fold, and on a 390 × 844 phone the title, the week, Today and its first two rows
  are on the first screen.
Every subject is found on the plan the page was given: nothing here names a crop, a variety, a bed or a number of any plan.
usage: python3 -I today_first_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1707, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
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
# the page's clock: May 5 of the made-up farm's year, with nothing recorded, so that the early season is late
FAKE = "(() => { const R = Date, off = new R(2027, 4, 5, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, V = LRFSowView, T = LRFTrays, UI = LRFUI, $ = id => document.getElementById(id);"
       "const hook = n => document.querySelector('[data-hook=\"' + n + '\"]'), hooks = n => [...document.querySelectorAll('[data-hook=\"' + n + '\"]')];"
       "const now = A.today(), plus = (iso, n) => E.d2s(E.addDays(E.s2d(iso), n)), open = t => t.state === 'open' || t.state === 'part';"
       "const short = iso => { const d = E.s2d(iso); return UI.DAYS[d.getDay()] + ' ' + UI.day(d); }, list = half => document.querySelector('#swWrap .tk-list[data-half=\"' + half + '\"]');"
       "const lateOf = half => V.tasks().filter(t => t.half === half && open(t) && t.due < now), dueOf = half => V.tasks().filter(t => t.half === half && open(t) && t.due === now);"
       "const tally = rows => { const trays = rows.reduce((n, t) => n + (t.sow && open(t) ? Math.ceil(t.line.trays - 1e-9) : 0), 0); return rows.length.toLocaleString('en-US') + (trays ? ' · ' + trays.toLocaleString('en-US') + ' tray' + (trays === 1 ? '' : 's') : ''); };"
       "const lateLine = half => list(half) && list(half).querySelector('[data-hook=\"tasks-late\"]'), lateGroup = half => list(half) && list(half).querySelector('[data-hook=\"tasks-late-group\"]');"
       "const rowOf = key => hooks('tasks-row').find(r => r.dataset.line === key) || null;")
def js(page, body, arg=None):
    return page.evaluate("(arg) => { %s %s }" % (PRE, body), arg)
def snap(page): return js(page, "return { plan: JSON.stringify(S.plan), undo: S.undo.length };")
def late_line(page, half): return page.locator(f'.tk-list[data-half="{half}"] [data-hook="tasks-late"]')
# where each thing stands in a list, top to bottom: the Today group, the quiet line, the Late line, a later day's group
ORDER = """const l = list(arg), parts = [...l.querySelectorAll('.tk-sec, [data-hook="tasks-late"], [data-hook="tasks-none-today"], [data-hook="tasks-row"]')];
  return parts.map(e => e.dataset.hook === 'tasks-late' ? 'late' : e.dataset.hook === 'tasks-none-today' ? 'none' : e.dataset.hook === 'tasks-row' ? (e.closest('[data-hook="tasks-late-rows"]') ? 'laterow' : 'row:' + e.dataset.due) : 'sec:' + e.querySelector('.tk-sec-name').textContent);"""

def open_page(pw, width, height, phone=False):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": width, "height": height}, is_mobile=phone, has_touch=phone, device_scale_factor=2 if phone else 1); ctx.add_init_script(FAKE); page = ctx.new_page()
    # The app folder asks the network for its typefaces, and what reaches a machine decides what is measured here: in a stand-in
    # typeface a row is taller or shorter by tens of pixels (#127). They are given from the repository's own files, the ones the
    # built site serves, and a line below says that they were used.
    faces = Path(__file__).resolve().parent.parent
    sheet = (faces / "css/fonts.css").read_text().replace("url(../fonts/", "url(https://fonts.gstatic.com/own/")
    page.route("https://fonts.googleapis.com/**", lambda route: route.fulfill(status=200, content_type="text/css", body=sheet))
    page.route("https://fonts.gstatic.com/own/*", lambda route: route.fulfill(status=200, content_type="font/woff2", headers={"access-control-allow-origin": "*"}, body=(faces / "fonts" / route.request.url.rsplit("/", 1)[1]).read_bytes()))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
        if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); page.wait_for_timeout(2500)
    js(page, "A.setView('sow'); return null;"); page.wait_for_timeout(900)
    page.evaluate("async () => { await Promise.all([...document.fonts].map(f => f.load().catch(() => null))); await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }")
    return browser, page
OWN = """const t = document.getElementById('wkTitle'), row = document.querySelector('[data-hook="tasks-row"]');
  return { faces: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')), body: !!row && document.fonts.check(getComputedStyle(row).font) && /^"?Instrument Sans/.test(getComputedStyle(row).fontFamily), title: !!t && /^"?Bricolage Grotesque/.test(getComputedStyle(t).fontFamily) };"""

def run(pw):
    browser, page = open_page(pw, WIDTH, 960)
    base = js(page, "return { halves: ['nursery', 'field'].map(h => ({ half: h, late: lateOf(h).length, due: dueOf(h).length })), where: V.where(), recorded: S.plan.plantings.some(p => p.done && Object.keys(p.done).length) };")
    check("both halves hold work due today and work that is late on the pretended day, with nothing recorded, for the check", not base["recorded"] and base["where"]["day"] == js(page, "return now;") and all(h["late"] >= 3 and h["due"] >= 1 for h in base["halves"]), base)
    start = snap(page)

    # ── today's day view: Today first, Late one line under it ──
    for half in ("nursery", "field"):
        order = js(page, ORDER, half)
        today_at = order.index("sec:Today") if "sec:Today" in order else -1
        check(f"{half}: the Today group stands first and the Late line under its rows, with no late row shown while it is folded",
              today_at == 0 and order.count("late") == 1 and order.index("late") == len([x for x in order if x.startswith("row:")]) + 1 and all(x == "row:" + js(page, "return now;") for x in order[1:order.index("late")]) and "laterow" not in order, order[:8] + ["…"] + order[-3:])
    said = js(page, """return ['nursery', 'field'].map(h => { const b = lateLine(h), rows = lateOf(h); return { half: h, text: b ? b.textContent : null, want: 'Late' + tally(rows) + ' · since ' + short(rows[0].due), expanded: b && b.getAttribute('aria-expanded'),
      color: b && getComputedStyle(b.querySelector('.tk-sec-name')).color, orange: getComputedStyle(hooks('tasks-day').find(x => x.dataset.day === now).querySelector('em')).color, all: !!lateGroup(h).querySelector('[data-hook="tasks-mark-all"]') }; });""")
    check("the Late line says Late, how many and its trays as a group's line counts them, and the day it goes back to", all(s["text"] == s["want"] for s in said), said)
    check("the Late line is in the orange kept for what is late (today's count of late work in the week's strip)", all(s["color"] == s["orange"] and s["color"] not in ("rgb(0, 0, 0)", "") for s in said), said)
    check("folded, it holds no Mark all done and says it is folded", all(s["expanded"] == "false" and not s["all"] for s in said), said)
    fold = js(page, """const box = $('swWrap').parentElement; box.scrollTop = 0; return ['nursery', 'field'].map(h => { const l = list(h), sec = [...l.querySelectorAll('.tk-sec')].find(s => s.querySelector('.tk-sec-name').textContent === 'Today'), row = l.querySelector('[data-hook="tasks-row"]');
      return { half: h, sec: sec ? Math.round(sec.getBoundingClientRect().top) : null, row: row ? Math.round(row.getBoundingClientRect().bottom) : null, H: innerHeight }; });""")
    own = page.evaluate("() => { " + OWN + " }")
    check("the page is measured in the planner's own typefaces, not in whatever stands in for them", own["body"] and own["title"] and "Instrument Sans" in own["faces"] and "Bricolage Grotesque" in own["faces"], own)
    if WIDTH >= 1280:
        check(f"at {WIDTH} wide both halves show Today and its first row above the fold", all(f["sec"] is not None and f["row"] is not None and f["row"] <= f["H"] for f in fold), fold)
    page.screenshot(path=str(shots / f"today-first-{WIDTH}.png"))

    # ── a press opens Late in place, another folds it; it stays as the grower left it ──
    late_line(page, "field").click(); page.wait_for_timeout(500)
    opened = js(page, """const g = lateGroup('field'), b = lateLine('field'), rows = g ? [...g.querySelectorAll('[data-hook="tasks-late-rows"] [data-hook="tasks-row"]')].map(r => r.dataset.line) : [], all = g && g.querySelector('[data-hook="tasks-mark-all"]');
      return { rows, want: lateOf('field').map(t => t.key), dues: lateOf('field').map(t => t.due), expanded: b.getAttribute('aria-expanded'), text: b.textContent, want2: 'Late' + tally(lateOf('field')) + ' · since ' + short(lateOf('field')[0].due), keys: all ? JSON.parse(all.dataset.keys) : null, nursery: lateLine('nursery').getAttribute('aria-expanded'), nurseryRows: lateGroup('nursery').querySelectorAll('[data-hook="tasks-row"]').length };""")
    check("pressed, Late opens in place: exactly the half's late tasks, oldest first, in the plan's own order", opened["expanded"] == "true" and opened["rows"] == opened["want"] and opened["dues"] == sorted(opened["dues"]) and len(opened["rows"]) >= 3, {k: opened[k] for k in ("expanded", "rows", "want")})
    check("opened, its line says the same, and Mark all done stands on it for exactly those tasks", opened["text"] == opened["want2"] and opened["keys"] == opened["want"], {k: opened[k] for k in ("text", "want2", "keys")})
    check("the other half's Late stays folded", opened["nursery"] == "false" and opened["nurseryRows"] == 0, opened)
    page.screenshot(path=str(shots / f"late-open-{WIDTH}.png"))
    js(page, "V.show(plus(now, 1)); return null;"); page.wait_for_timeout(400)
    away = js(page, "return { late: hooks('tasks-late').length, day: V.where().day, want: plus(now, 1), rows: hooks('tasks-row').length };")
    check("another day has no Late line", away["late"] == 0 and away["day"] == away["want"] and away["rows"] > 0, away)
    js(page, "V.show(now); return null;"); page.wait_for_timeout(400)
    back = js(page, "return { field: lateLine('field').getAttribute('aria-expanded'), nursery: lateLine('nursery').getAttribute('aria-expanded') };")
    check("back on today, each half's Late is as the grower left it", back == {"field": "true", "nursery": "false"}, back)
    late_line(page, "field").click(); page.wait_for_timeout(500)
    shut = js(page, "const g = lateGroup('field'); return { expanded: lateLine('field').getAttribute('aria-expanded'), rows: g.querySelectorAll('[data-hook=\"tasks-row\"]').length, all: !!g.querySelector('[data-hook=\"tasks-mark-all\"]'), text: lateLine('field').textContent, want: 'Late' + tally(lateOf('field')) + ' · since ' + short(lateOf('field')[0].due) };")
    check("pressed again, Late folds: its rows and Mark all done are gone, and its line says the same", shut["expanded"] == "false" and shut["rows"] == 0 and not shut["all"] and shut["text"] == shut["want"], shut)
    check("opening and folding Late changed nothing in the plan", snap(page)["plan"] == start["plan"])

    # ── This week: Today, then Late, then the days after today ──
    page.locator('#tkMode [data-mode="week"]').click(); page.wait_for_timeout(500)
    for half in ("nursery", "field"):
        order = js(page, ORDER, half)
        secs = [x for x in order if x.startswith("sec:") or x == "late"]
        check(f"{half}, This week: the Today group first, then the Late line, then the days after today", secs[:2] == ["sec:Today", "late"] and all(x.startswith("sec:") and x != "sec:Today" for x in secs[2:]), secs)
    js(page, "V.showWeek(plus(now, 7)); return null;"); page.wait_for_timeout(400)
    nw = js(page, "return { late: hooks('tasks-late').length, week: V.where().week, want: plus(T.monday(now), 7), rows: hooks('tasks-row').length };")
    check("next week has no Late line", nw["late"] == 0 and nw["week"] == nw["want"] and nw["rows"] > 0, nw)
    js(page, "V.show(now); return null;"); page.wait_for_timeout(400)

    # ── nothing due today: one quiet line, with the Late line directly under it ──
    before = snap(page)
    js(page, "A.skipWork(dueOf('field').flatMap(t => t.items()), now); return null;"); page.wait_for_timeout(600)
    q = js(page, "const n = list('field').querySelector('[data-hook=\"tasks-none-today\"]'); return { text: n ? n.textContent : null, next: !!n && !!n.nextElementSibling && n.nextElementSibling.dataset.hook === 'tasks-late-group', due: dueOf('field').length };")
    check("with everything due today done, the half says so in one quiet line, and the Late line stands directly under it", q["due"] == 0 and q["text"] == "Everything due today is done." and q["next"], q)
    js(page, "A.undo(); return null;"); page.wait_for_timeout(500)
    # recorded early, the day before: the day view says the same as the week (Codex on #129)
    js(page, "A.recordWork(dueOf('field').flatMap(t => t.items()), { date: plus(now, -1), follow: true }); return null;"); page.wait_for_timeout(600)
    q1 = js(page, "const n = list('field').querySelector('[data-hook=\"tasks-none-today\"]'); return { text: n ? n.textContent : null, due: dueOf('field').length };")
    js(page, "V.showWeek(T.monday(now)); return null;"); page.wait_for_timeout(400)
    q1w = js(page, "const n = list('field').querySelector('[data-hook=\"tasks-none-today\"]'); return n ? n.textContent : null;")
    js(page, "A.undo(); V.show(now); return null;"); page.wait_for_timeout(500)
    check("with today's work recorded early, on the day before, the day and the week both say everything due today is done", q1["due"] == 0 and q1["text"] == "Everything due today is done." and q1w == q1["text"], {**q1, "week": q1w})
    # with nothing late (the half's late work skipped the day before, through the page's own step, so that nothing is recorded today): today's work recorded the day before reads as done
    # for today, on the day as on the week; and with today's work put off, as nothing planned
    js(page, "A.skipWork(lateOf('field').flatMap(t => t.items()), plus(now, -1)); A.recordWork(dueOf('field').flatMap(t => t.items()), { date: plus(now, -1), follow: true }); return null;"); page.wait_for_timeout(700)
    q3 = js(page, "const l = list('field'); return { late: lateOf('field').length, due: dueOf('field').length, done: !!l.querySelector('[data-hook=\"tasks-finished\"]'), none: !!l.querySelector('[data-hook=\"tasks-nothing-planned\"]'), quiet: !!l.querySelector('[data-hook=\"tasks-none-today\"]') };")
    check("with nothing late and today's work recorded on the day before, the day says the half is done for today, not that nothing is planned", q3["late"] == 0 and q3["due"] == 0 and q3["done"] and not q3["none"] and not q3["quiet"], q3)
    js(page, "A.undo(); return null;"); page.wait_for_timeout(500)
    js(page, "A.delayWork(dueOf('field').flatMap(t => t.items()), plus(now, 1)); return null;"); page.wait_for_timeout(700)
    q4 = js(page, "const l = list('field'); return { late: lateOf('field').length, due: dueOf('field').length, done: !!l.querySelector('[data-hook=\"tasks-finished\"]'), none: !!l.querySelector('[data-hook=\"tasks-nothing-planned\"]') };")
    check("with nothing late and nothing due today, the day says nothing is planned for today", q4["late"] == 0 and q4["due"] == 0 and q4["none"] and not q4["done"], q4)
    js(page, "A.undo(); A.undo(); return null;"); page.wait_for_timeout(600)
    check("Undo gives back the plan exactly (nothing late)", snap(page)["plan"] == before["plan"])
    put = js(page, "const r = A.delayWork(dueOf('field').flatMap(t => t.items()), plus(now, 1)); return !!r && !r.refused;"); page.wait_for_timeout(600)
    check("today's field work is put off to tomorrow through the page's own step, for the check", put)
    q2 = js(page, "const n = list('field').querySelector('[data-hook=\"tasks-none-today\"]'); return { text: n ? n.textContent : null, next: !!n && !!n.nextElementSibling && n.nextElementSibling.dataset.hook === 'tasks-late-group', rows: list('field').querySelectorAll('[data-hook=\"tasks-row\"]').length };")
    check("with nothing due today, the half says so in one quiet line, and the Late line stands directly under it", q2["text"] == "Nothing is due today." and q2["next"] and q2["rows"] == 0, q2)
    page.screenshot(path=str(shots / f"nothing-today-{WIDTH}.png"))
    if put: js(page, "A.undo(); return null;"); page.wait_for_timeout(500)
    check("Undo gives back the plan exactly (nothing due today)", snap(page)["plan"] == before["plan"])

    # ── a delay the plan turns down is said on its row, once ──
    before = snap(page)
    no = js(page, """for (const t of V.tasks().filter(t => open(t) && t.due < now)) { const r = A.delayWork(t.items(), plus(now, 1), { quiet: true }); if (r && r.refused) return { key: t.key, half: t.half, why: r.refused }; if (r) A.undo(); } return null;""")
    check("the plan has a late task the guard rails will not put off to tomorrow, for the check", no)
    if no:
        check("looking for it changed nothing", snap(page)["plan"] == before["plan"])
        late_line(page, no["half"]).click(); page.wait_for_timeout(500)
        js(page, "rowOf(arg).scrollIntoView({ block: 'center' }); return null;", no["key"]); page.wait_for_timeout(200)
        js(page, "$('toast').classList.remove('show'); return null;")
        last0 = js(page, "return JSON.stringify(A.lastChange());")   # the message of the search's own Undo, put away: the answer looked for is the press's
        page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(no["key"])}] [data-hook="tasks-delay"]').first.click(); page.wait_for_timeout(400)
        quick = js(page, "const q = hook('tasks-quick'); return q ? { pick: q.dataset.pick, text: q.textContent, want: plus(now, 1) } : null;")
        check("a late task put off is offered tomorrow first", quick and quick["pick"] == quick["want"] and quick["text"].startswith("Tomorrow"), quick)
        page.locator('[data-hook="tasks-quick"]').click(); page.wait_for_timeout(600)
        ans = js(page, """const r = rowOf(arg.key), s = hooks('tasks-said'); return { n: s.length, here: !!r && s.length === 1 && r.contains(s[0]), text: s[0] ? s[0].textContent : '', toast: $('toast').classList.contains('show') ? $('toast').textContent : '', state: r && r.dataset.state, still: open(V.tasks().find(t => t.key === arg.key)),
          last: JSON.stringify(A.lastChange()), tick: !!r && !!s[0] && [...r.querySelectorAll('button')].every(b => { const x = b.getBoundingClientRect(), y = s[0].getBoundingClientRect(); return !x.width || x.right <= y.left || x.left >= y.right || x.bottom <= y.top || x.top >= y.bottom; }) };""", no)
        check("a delay the plan turns down is said on its row: Not delayed, the day asked, what it would overlap, and that nothing changed",
              ans["here"] and ans["text"].startswith("Not delayed to " + js(page, "return short(plus(now, 1));") + ": ") and no["why"] in ans["text"] and "would overlap" in ans["text"] and ans["text"].endswith("Nothing changed."), ans)
        check("it is said once: on the row, in no message, and not kept as the last change for a panel to say again", ans["n"] == 1 and ans["toast"] == "" and ans["last"] == last0, {**ans, "was": last0})
        check("the answer lies over no control of its row", ans["tick"], ans)
        after = snap(page)
        check("nothing changed: the plan is as it was, the job is still late, and there is nothing new to undo", after["plan"] == before["plan"] and after["undo"] == before["undo"] and ans["still"] and ans["state"] == "open", {"undo": [before["undo"], after["undo"]], "state": ans["state"]})
        page.screenshot(path=str(shots / f"refused-{WIDTH}.png"))
        page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(no["key"])}] [data-hook="tasks-open"]').first.click(); page.wait_for_timeout(400)   # the next press, on the same row, which stays on screen
        gone = js(page, "return { said: hooks('tasks-said').length, row: !!rowOf(arg) };", no["key"])
        check("the answer goes with the next press on the page", gone["said"] == 0 and gone["row"], gone)
        late_line(page, no["half"]).click(); page.wait_for_timeout(400)
        # the Map's side panel, opened on that planting within its eight seconds, does not say the refusal a second time (Codex on #129)
        js(page, "A.setView('map'); A.select({ type: 'planting', id: V.tasks().find(t => t.key === arg).line.members[0].p.id }); return null;", no["key"]); page.wait_for_timeout(600)
        panel = js(page, "return hooks('panel-saved').filter(e => e.getClientRects().length).map(e => e.textContent);")
        check("the Map's side panel does not say the refused delay again", len(panel) > 0 and not any("Not changed" in t or no["why"] in t for t in panel), panel)
        js(page, "A.select(null); A.setView('sow'); V.show(now); return null;"); page.wait_for_timeout(600)

    # ── a late record that books ground twice says so in its one answer ──
    before = snap(page)
    two = js(page, """const P = LRFPanels; for (const t of V.tasks().filter(t => open(t) && t.due < now && t.sow)) { const d = plus(t.due, 1); if (d >= now) continue;
        const pre = A.previewWork(t.items(), { date: d, follow: true }, {}); if (pre.overlaps === 1) return { key: t.key, half: t.half, due: t.due, day: d, n: P.settleCount(), ids: t.line.members.map(m => m.p.id) }; } return null;""")
    check("the plan has a late sowing that, recorded the day after it was due, books ground twice, for the check", two)
    if two:
        js(page, "V.show(now); return null;"); page.wait_for_timeout(300)
        if js(page, "return lateLine(arg).getAttribute('aria-expanded');", two["half"]) == "false": late_line(page, two["half"]).click(); page.wait_for_timeout(500)
        js(page, "rowOf(arg).scrollIntoView({ block: 'center' }); return null;", two["key"]); page.wait_for_timeout(200)
        page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(two["key"])}] [data-hook="tasks-tick"]').first.click(); page.wait_for_timeout(400)
        for _ in range(6):
            if page.locator(f'#tkPop [data-pick="{two["day"]}"]').count(): break
            page.locator('#tkPop [data-month="-1"]').click(); page.wait_for_timeout(150)
        page.locator(f'#tkPop [data-pick="{two["day"]}"]').click(); page.wait_for_timeout(1500)
        rec = js(page, """const P = LRFPanels, ids = arg.ids, parts = ($('toast').firstChild || {}).textContent || '';
          const pairs = []; for (const id of ids) { const p = S.engine.planting(id), r = S.engine.calc(p); for (const o of S.engine.conflicts(p, r)) if (!o.rest && o.p) pairs.push(A.cropLabel(p) + ' now overlaps ' + (A.cropLabel(o.p) === A.cropLabel(p) ? 'another planting of it' : A.cropLabel(o.p)) + ' in ' + A.bedLabel(S.engine.bedOf(p.bedId))); }
          return { text: parts, parts: parts.split(' · '), pairs, n: P.settleCount(), was: arg.n, said: hooks('tasks-said').length, state: ids.every(id => !!(LRFSeedLib.sowing(S.engine, S.engine.planting(id)) || {}).done) ? 'done' : 'open' };""", two)
        check("recorded late, the sowing is done and its one answer says so first", rec["state"] == "done" and len(rec["parts"]) > 1 and " sown " + js(page, "return short(arg);", two["day"]) + ", 1 day late" in rec["parts"][0], rec["parts"][:2])
        check("and says second what it now overlaps, and that it is one thing to settle, under Loose ends", any(rec["text"].startswith(rec["parts"][0] + " · " + p + ": one thing to settle, under Loose ends") for p in rec["pairs"]) and "To settle" not in rec["text"], {"said": rec["text"][:300], "pairs": rec["pairs"]})
        check("it is said once: no second notice, and Loose ends lists it", rec["said"] == 0 and sum("to settle" in p for p in rec["parts"]) == 1 and rec["n"] == rec["was"] + 1, rec)
        js(page, "A.undo(); return null;"); page.wait_for_timeout(600)
        check("Undo gives back the plan exactly (the late record)", snap(page)["plan"] == before["plan"])

    # ── Upcoming weeks follows the week on screen, and a later task is put off from its own day ──
    js(page, "V.showWeek(plus(T.monday(now), 63)); return null;"); page.wait_for_timeout(500)
    up = js(page, "const cur = T.monday(now), a = plus(cur, 63); return { weeks: hooks('tasks-upcoming-week').map(r => r.dataset.week), want: [1, 2, 3, 4].map(i => plus(a, 7 * i)), small: hooks('tasks-upcoming-week').map(r => r.querySelector('small').textContent) };")
    check("with a week nine weeks ahead on screen, Upcoming weeks lists the four weeks after it, each saying how far it is from this week", up["weeks"] == up["want"] and up["small"] == ["in 10 weeks", "in 11 weeks", "in 12 weeks", "in 13 weeks"], up)
    later = js(page, "const a = plus(T.monday(now), 63), t = V.tasks().find(t => open(t) && t.due >= a && t.due <= plus(a, 6) && rowOf(t.key)); return t ? { key: t.key, due: t.due, a: plus(t.due, 1) } : null;")
    check("that week holds a task still to do, for the check", later)
    if later:
        page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(later["key"])}] [data-hook="tasks-delay"]').first.click(force=True); page.wait_for_timeout(400)
        lq = js(page, "const q = hook('tasks-quick'); return q ? { pick: q.dataset.pick, text: q.textContent } : null;")
        check("a task planned weeks ahead, put off, is offered a day later than its own day, not tomorrow", lq and lq["pick"] == later["a"] and lq["text"].startswith("A day later"), {"quick": lq, "want": later["a"]})
        page.keyboard.press("Escape"); page.wait_for_timeout(300)
    js(page, "V.show(now); return null;"); page.wait_for_timeout(400)
    cur = js(page, "const cur = T.monday(now); return { weeks: hooks('tasks-upcoming-week').map(r => r.dataset.week), want: [1, 2, 3, 4].map(i => plus(cur, 7 * i)), first: hooks('tasks-upcoming-week')[0].querySelector('b').textContent };")
    check("on today, Upcoming weeks lists the four weeks after this one, the first called Next week", cur["weeks"] == cur["want"] and cur["first"] == "Next week", cur)
    js(page, "V.showWeek(plus(T.monday(now), -14)); return null;"); page.wait_for_timeout(400)
    past = js(page, "const cur = T.monday(now); return { weeks: hooks('tasks-upcoming-week').map(r => r.dataset.week), want: [1, 2, 3, 4].map(i => plus(cur, 7 * i)), late: hooks('tasks-late').length };")
    check("on a week gone by, Upcoming weeks still lists the four after this one, and there is no Late line", past["weeks"] == past["want"] and past["late"] == 0, past)
    js(page, "V.show(now); return null;"); page.wait_for_timeout(300)
    check("the plan is exactly as the check found it", snap(page)["plan"] == start["plan"])
    browser.close()

    # ── a phone, 390 × 844 ──
    browser, pp = open_page(pw, 390, 844, phone=True)
    ph = js(pp, """const box = $('swWrap').parentElement; box.scrollTop = 0; const l = [...document.querySelectorAll('#swWrap .tk-list')].find(x => getComputedStyle(x).display !== 'none'), H = innerHeight;
      const sec = [...l.querySelectorAll('.tk-sec')].find(s => s.querySelector('.tk-sec-name').textContent === 'Today'), rows = [...l.querySelectorAll('[data-hook="tasks-row"]')].slice(0, 2), b = r => Math.round(r.getBoundingClientRect().bottom);
      return { phone: document.body.classList.contains('phone'), half: l.dataset.half, title: b($('wkTitle')), week: b($('tkBar')), today: sec ? b(sec) : null, rows: rows.map(b), H };""")
    pown = pp.evaluate("() => { " + OWN + " }")
    check("on a phone too, the page is measured in the planner's own typefaces", pown["body"] and pown["title"], pown)
    sizes = js(pp, """const f = [...hooks('tasks-trays-to-fill')].find(x => x.getClientRects().length), s = f ? [...f.querySelectorAll('span')].filter(x => /\\d/.test(x.textContent) && x.querySelector('b')) : [];
      return { n: s.length, tags: s.filter(x => { const c = getComputedStyle(x); return c.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(c.paddingLeft) > 0; }).length };""")
    check("on a phone the tray sizes under Trays to fill are words, not tags", sizes["n"] >= 2 and sizes["tags"] == 0, sizes)
    check("on a phone, the title, the week, Today and its first two rows are on the first screen without scrolling", ph["phone"] and ph["today"] is not None and len(ph["rows"]) == 2 and max([ph["title"], ph["week"], ph["today"], *ph["rows"]]) <= ph["H"], ph)
    pp.screenshot(path=str(shots / "phone-today-first.png"))
    pp.locator('#tkTabs [data-half="field"]').click(); pp.wait_for_timeout(500)
    pf = js(pp, """const box = $('swWrap').parentElement; box.scrollTop = 0; const b = lateLine('field'), r = b.getBoundingClientRect(), rows = [...list('field').querySelectorAll('[data-hook="tasks-row"]')], last = rows[rows.length - 1];
      return { top: Math.round(r.top), height: Math.round(r.height), H: innerHeight, under: !!last && last.getBoundingClientRect().bottom <= r.top + 1 };""")
    check("on a phone, the Late line stands directly under Today's rows, within one short scroll, and is 44 high for a thumb", pf["under"] and pf["top"] + pf["height"] <= pf["H"] * 1.5 and pf["height"] >= 44, pf)
    late_line(pp, "field").click(); pp.wait_for_timeout(600)
    po = js(pp, "const all = lateGroup('field').querySelector('[data-hook=\"tasks-mark-all\"]'), W = document.documentElement.clientWidth; return { rows: lateGroup('field').querySelectorAll('[data-hook=\"tasks-row\"]').length, want: lateOf('field').length, all: all ? Math.round(all.getBoundingClientRect().height) : 0, wide: [...document.querySelectorAll('#swWrap *')].filter(el => el.getClientRects().length && el.getBoundingClientRect().right > W + 1).length };")
    check("on a phone, Late opens its rows in place, Mark all done is 44 high, and nothing runs off the side", po["rows"] == po["want"] and po["all"] >= 44 and po["wide"] == 0, po)
    pp.screenshot(path=str(shots / "phone-late-open.png"))
    browser.close()

with sync_playwright() as pw:
    try: run(pw)
    except Exception as e: check("the check ran to its end", False, repr(e)[:600])
check("no error on the page", not [e for e in errors if "pageerror" in e], errors[:4])
finish()
