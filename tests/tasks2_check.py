"""Tasks, part 2 (js/sowview.js, the planting's panel, js/app.js) in a real browser, on the made-up farm, on a pretended May 5 of
the plan's year with nothing recorded, so that a long run of tasks is late:
  Upcoming weeks (a line a week, the counts the page's own tasks give, a press goes to that week); Trays to fill (the trays of the
  sowings on screen, falling as one is ticked); "Mark all done" (only on a group of three or more; late ones asked one day, or each
  on its own day, said before it is chosen; one step; Undo gives back the plan exactly); the flag on a planting out whose bed is
  not free (the day it is free, one line that never wraps, also on a phone); a tick a week or more ahead asks first, one within a
  week does not; "⋯", "Take back everything recorded…" (a sheet whose counts are what goes back, a snapshot first, notes kept,
  Undo gives back the plan exactly); "Mark as failed…" on a planting's panel (says before it is done, then its bed is free and its
  harvest is off the forecast, greyed on the Timeline, the mark taken off again); the panel's sowing calendar stops a year short;
  a planting out recorded late says, on Tasks' calendar and the card's, the first harvest it moves (#155); a planting the frost
  leaves nothing to pick says No harvest in its Schedule and on its card, and its Timeline bar grows no further than it holds the
  ground (#153).
Every subject is found on the plan the page was given, or made on it for the check and undone (the planting with no harvest):
nothing here names a crop, a variety, a bed or a number of any plan.
usage: python3 -I tasks2_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1280, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
LATE_STAY = "(() => { let own; Object.defineProperty(window, 'LRFTodayMissed', { configurable: true, get: () => own, set: x => { own = x; x.wait = 1e4; } }); })();"   # every late sowing stays in the lists, for the checks of the late jobs' own workings; what leaves them after two weeks is today_check.py's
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
# the page's clock: May 5 of the made-up farm's year, with nothing recorded, so that the early season is late
FAKE = "(() => { const R = Date, off = new R(2027, 4, 5, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, V = LRFSowView, W = LRFWeek, SL = LRFSeedLib, F = LRFForecast, $ = id => document.getElementById(id);"
       "const hook = n => document.querySelector('[data-hook=\"' + n + '\"]'), hooks = n => [...document.querySelectorAll('[data-hook=\"' + n + '\"]')];"
       "const drawn = el => !!el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none';"
       "const now = A.today(), plus = (iso, n) => E.d2s(E.addDays(E.s2d(iso), n)), open = t => t.state === 'open' || t.state === 'part';"
       "const worth = e => F.build(e).rows.reduce((n, r) => n + r.worth, 0), row = key => [...document.querySelectorAll('#swWrap .tk-row')].find(r => r.dataset.line === key) || null;"
       "const figs = ids => Object.fromEntries(ids.map(id => { const e = S.engine, p = e.planting(id), r = p && e.calc(p); return [id, r ? [E.d2s(r.field), E.validDate(r.first) ? E.d2s(r.first) : null] : null]; }));")
def js(page, body, arg=None):
    return page.evaluate("(arg) => { %s %s }" % (PRE, body), arg)
def settle(page, frames=2):
    page.evaluate(
        "(n) => new Promise(res => { const step = k => k <= 0 ? res() : requestAnimationFrame(() => step(k - 1)); step(n); })",
        frames,
    )
def wait_until(page, body, arg=None, timeout=5000):
    try:
        page.wait_for_function("(arg) => { %s return Boolean(%s); }" % (PRE, body), arg=arg, timeout=timeout)
        return True
    except Exception:
        return False
def press(page, selector):
    hit = page.locator(selector)
    if not hit.count() or not hit.first.is_visible():
        return False
    hit.first.click(timeout=30000)
    settle(page)
    return True
def snap(page): return js(page, "return { plan: JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v), undo: S.undo.length };")

def run(pw):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 1000}); ctx.add_init_script(LATE_STAY); ctx.add_init_script(FAKE); ctx.add_init_script(SIDE_PANEL); page = ctx.new_page()
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup)
        wait_until(page, "!!document.querySelector('dialog[open] .btn.primary') || (S.plan.plantings.length > 600 && !A.isSample())", timeout=60000)
        if page.locator("dialog[open] .btn.primary").count():
            page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample() && (LRFApp.storage() === 'memory' || (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved')", timeout=60000)
    js(page, "A.setView('sow'); V.showWeek(A.today()); return null;")
    settle(page)
    start = snap(page)
    nothing = js(page, "return !S.plan.plantings.some(p => p.done && Object.keys(p.done).length) && V.tasks().some(t => open(t) && t.due < now);")
    check("the plan holds nothing recorded, and tasks are late on the pretended day, for the check to work on", nothing)

    # ── Upcoming weeks ── (a task of next week recorded done first, through the page's own step, so that what is done is seen to be left out)
    pre_up = snap(page)
    ticked = js(page, "const cur = LRFTrays.monday(now), t = V.tasks().find(t => open(t) && t.due >= plus(cur, 7) && t.due <= plus(cur, 13)); if (!t) return null; A.recordWork(t.items(), { date: now, follow: true }); return t.half;")
    settle(page)
    check("a task of next week is recorded done through the page's own step, for the check", ticked)
    up = js(page, """const rows = hooks('tasks-upcoming-week'), cur = LRFTrays.monday(now), all = V.tasks().filter(open);
      return { card: drawn(hook('tasks-upcoming')), below: !!hook('tasks-upcoming') && ([...document.querySelectorAll('#swWrap .tk-list')].every(l => hook('tasks-upcoming').getBoundingClientRect().top >= l.getBoundingClientRect().bottom - 1 || hook('tasks-upcoming').getBoundingClientRect().left >= l.getBoundingClientRect().right - 1)),
        rows: rows.map((r, i) => { const a = plus(cur, 7 * (i + 1)), z = plus(a, 6), n = h => all.filter(t => t.half === h && t.due >= a && t.due <= z).length;
          const cells = [...r.querySelectorAll('.tk-up-cell')].map(c => { const m = c.textContent.match(/(\\d+) tasks?/); return m ? +m[1] : 0; });
          const trays = h => { const seen = new Set(); let k = 0; for (const t of all) { if (t.half !== h || t.due < a || t.due > z || !t.sow || t.id === 'direct' || t.id === 'rockwool') continue;
            if (t.id === 'live') { k += Math.ceil(t.line.trays - 1e-9); continue; } const b = t.line.batch; if (!b || b.medium === 'pots') continue; const g = t.line.group, key = g ? 'g' + g.id : 'b' + t.key; if (seen.has(key)) continue; seen.add(key); k += Math.ceil((g ? g.trays : b.trays) - 1e-9); } return k; };
          const saidTrays = [...r.querySelectorAll('.tk-up-cell')].map(c => { const m = c.textContent.match(/(\\d+) trays?/); return m ? +m[1] : 0; });
          return { week: r.dataset.week, a, said: cells, want: [n('nursery'), n('field')], trays: saidTrays, wantTrays: [trays('nursery'), trays('field')], shared: all.some(t => t.due >= a && t.due <= z && t.sow && t.line.group && t.line.groupLines.length > 1), pics: r.querySelectorAll('.tk-up-thumb').length }; }) };""")
    # under both lists, or beside them where the page is wide
    check("Upcoming weeks is one card under both lists, or beside them on a wide page", up["card"] and up["below"], up)
    check("it has a line for each of the next four weeks, in order", [r["week"] for r in up["rows"]] == [r["a"] for r in up["rows"]] and len(up["rows"]) == 4, up["rows"])
    check("each line's tasks for Nursery and for Field are the page's own open tasks of that week", all(r["said"] == r["want"] for r in up["rows"]), up["rows"])
    check("each line's trays are counted as Trays to fill counts them, trays shared by several sowings once", all(r["trays"] == r["wantTrays"] for r in up["rows"]) and any(r["shared"] for r in up["rows"]), [(r["trays"], r["wantTrays"], r["shared"]) for r in up["rows"]])
    check("a line shows the photographs of its varieties, four at most a list", any(r["pics"] > 0 for r in up["rows"]) and all(r["pics"] <= 8 for r in up["rows"]), [r["pics"] for r in up["rows"]])
    target = js(page, "return hooks('tasks-upcoming-week')[1] && hooks('tasks-upcoming-week')[1].dataset.week;")
    page.locator('[data-hook="tasks-upcoming-week"]').nth(1).click()
    settle(page)
    went = js(page, "return { where: V.where(), want: arg, after: hooks('tasks-upcoming-week').map(r => r.dataset.week), next: [1, 2, 3, 4].map(i => plus(arg, 7 * i)) };", target)
    check("a press on a line shows that whole week, and Upcoming weeks then lists the four weeks after it", went["where"]["day"] is None and went["where"]["week"] == went["want"] and went["after"] == went["next"], went)
    page.screenshot(path=str(shots / "upcoming.png"), full_page=True)
    js(page, "A.undo(); V.showWeek(now); return null;")
    settle(page)
    check("Undo of that tick gives back the plan exactly", snap(page)["plan"] == pre_up["plan"])

    # ── Trays to fill ──  (with Late open it counts the late sowings too; folded, today's alone: today_first_check.py)
    for i in range(page.locator('[data-hook="tasks-late"][aria-expanded="false"]').count()):
        page.locator('[data-hook="tasks-late"][aria-expanded="false"]').first.click()
        settle(page)
    fill = js(page, """const el = hook('tasks-trays-to-fill'), t = el ? el.textContent : '', inNursery = !!el && !!el.closest('[data-half="nursery"]');
      const sow = V.tasks().filter(x => open(x) && x.sow && x.id === 'plugs' && x.due <= now && !x.line.group && x.line.batch && x.line.batch.medium !== 'pots' && x.line.trays >= 1);
      const m = t.match(/(\\d+) trays?/); return { drawn: drawn(el), inNursery, first: el && el.closest('.tk-body') && el.closest('.tk-body').firstElementChild === el, trays: m ? +m[1] : null, text: t, tags: el ? el.querySelectorAll('.tk-fill-sizes span').length : 0, one: sow[0] ? { key: sow[0].key, trays: Math.ceil(sow[0].line.trays - 1e-9) } : null };""")
    check("Trays to fill stands at the head of Nursery, with trays, mix and varieties, and a tag for each tray size", fill["drawn"] and fill["inNursery"] and fill["first"] and fill["trays"] and "mix" in fill["text"] and "variet" in fill["text"] and fill["tags"] >= 1, fill)
    want = js(page, """const seen = new Set(); let n = 0;
      for (const t of V.tasks()) { if (!open(t) || !t.sow || t.id === 'direct' || t.id === 'rockwool' || t.due > plus(LRFTrays.monday(now), 6)) continue;
        if (t.id === 'live') { n += Math.ceil(t.line.trays - 1e-9); continue; }
        const b = t.line.batch; if (!b || b.medium === 'pots') continue; const g = t.line.group, key = g ? 'g' + g.id : 'b' + t.key; if (seen.has(key)) continue; seen.add(key); n += Math.ceil((g ? g.trays : b.trays) - 1e-9); }
      return { n, shared: V.tasks().some(t => open(t) && t.sow && t.due <= now && t.line.group && t.line.groupLines.length > 1) };""")
    check("Trays to fill counts the trays of the open sowings on screen, trays shared by several sowings once", fill["trays"] == want["n"] and want["shared"], {"said": fill["trays"], "want": want})
    check("there is a sowing in plug trays on screen, of its own trays, to tick for the check", fill["one"], fill)
    if fill["one"]:
        before = snap(page)
        js(page, "const t = V.tasks().find(x => x.key === arg); A.recordWork(t.items(), { date: t.due, follow: true }); return null;", fill["one"]["key"])
        settle(page)
        fell = js(page, "const el = hook('tasks-trays-to-fill'), m = el && el.textContent.match(/(\\d+) trays?/); return m ? +m[1] : null;")
        check("Trays to fill falls by that sowing's trays once it is ticked", fell == fill["trays"] - fill["one"]["trays"], {"was": fill["trays"], "now": fell, "sowing": fill["one"]})
        js(page, "A.undo(); return null;")
        settle(page)
        check("Undo of that tick gives back the plan exactly", snap(page)["plan"] == before["plan"])

    # ── Mark all done ──
    # what is late is one line under today's work; opened, Mark all done stands on it
    for i in range(page.locator('[data-hook="tasks-late"][aria-expanded="false"]').count()):
        page.locator('[data-hook="tasks-late"][aria-expanded="false"]').first.click()
        settle(page)
    groups = js(page, """return [...document.querySelectorAll('#swWrap .tk-sec, #swWrap [data-hook="tasks-late-group"]')].map(s => { const late = s.dataset.hook === 'tasks-late-group', head = late ? s.querySelector('[data-hook="tasks-late"]') : s;
      return { name: late ? 'Late' : (s.querySelector('.tk-sec-name') || {}).textContent, n: +((head.querySelector('.tk-sec-n') || {}).textContent || '0').split(' ')[0].replace(/,/g, ''), all: !!s.querySelector('[data-hook="tasks-mark-all"]'), half: s.closest('[data-half]') && s.closest('.tk-list').dataset.half }; });""")
    check("every Late or Today group of three or more has Mark all done on Nursery, and none of fewer has it; Field has none (#758)",
          all(g["all"] == (g["n"] >= 3 and g["half"] == "nursery") for g in groups if g["name"] in ("Late", "Today")) and any(g["all"] for g in groups), groups)
    # Nursery's late work is long: all but its last 40 jobs are recorded first, to keep the check quick, and taken back after
    trimmed = js(page, "const old = V.tasks().filter(t => open(t) && t.half === 'nursery' && t.due < now && !t.before).slice(0, -40); return old.length ? !!A.recordWork(old.flatMap(t => t.items().map(i => ({ ...i, date: t.due }))), { date: now, follow: true }) : false;")
    settle(page)
    late = page.locator('[data-hook="tasks-late-group"][data-half="nursery"] [data-hook="tasks-mark-all"]')
    keys = json.loads(late.first.get_attribute("data-keys")) if late.count() else []
    check("the Nursery list has a late group with Mark all done, for the check", len(keys) >= 3, groups)
    if keys:
        before = snap(page)
        ids = js(page, "return [...new Set(arg.flatMap(k => V.tasks().find(t => t.key === k).items().map(i => i.id)))];", keys)
        figs0 = js(page, "return figs(arg);", ids)
        late.first.click()
        settle(page)
        pop = js(page, "const p = $('tkPop'); return { open: !p.hidden, title: (p.querySelector('strong') || {}).textContent, today: !!p.querySelector('.tk-quick button[data-pick=\"' + now + '\"]'), each: drawn(hook('tasks-mark-all-each')), where: V.where().pop };")
        check("Mark all done on late tasks asks one day for all of them, or each on its own day", pop["open"] and pop["where"] == "all" and pop["today"] and pop["each"] and "were they done" in (pop["title"] or ""), pop)
        page.hover('[data-hook="tasks-mark-all-each"]')
        settle(page)
        hint = js(page, "return $('tkHint').textContent;")
        check("pointed at, each on its own day says that nothing moves", "nothing moves" in hint, hint)
        page.hover('#tkPop .tk-quick button[data-pick]')
        settle(page)
        hint_today = js(page, "return $('tkHint').textContent;")
        pre = js(page, "const list = arg.map(k => V.tasks().find(t => t.key === k)); const p = A.previewWork(list.flatMap(t => t.items()), { date: now, follow: true }, { impact: false, firsts: true }); return { moved: p.moved.length, firsts: p.firsts.length };", keys)
        check("pointed at, today says how many plantings go out later and how many first harvests move, as the plan works it out",
              ((pre["moved"] == 0 and "go out" not in hint_today) or (str(pre["moved"]) + " planting") in hint_today) and ((pre["firsts"] == 0 and "first harvest" not in hint_today) or (str(pre["firsts"]) + " first harvest") in hint_today) and (pre["moved"] + pre["firsts"] > 0 or "nothing moves" in hint_today), {"hint": hint_today, "said": pre})
        press(page, '[data-hook="tasks-mark-all-each"]')
        after = js(page, "return { figs: figs(arg.ids), done: arg.keys.map(k => { const t = V.tasks().find(x => x.key === k); return t ? [t.state, t.on, t.due] : null; }), undo: S.undo.length, toast: $('toast').textContent };", {"ids": ids, "keys": keys})
        check("each on its own day records every one of them on the day it was due", all(d and d[0] == "done" and d[1] == d[2] for d in after["done"]), after["done"][:4])
        check("and nothing moves: the day each planting goes out and its first harvest are as they were", after["figs"] == figs0, {"before": list(figs0.items())[:2], "after": list(after["figs"].items())[:2]})
        check("it is one step, said once with Undo", after["undo"] == before["undo"] + 1 and "recorded each on the day it was due" in after["toast"], after["toast"])
        js(page, "A.undo(); return null;")
        settle(page)
        check("Undo gives back the plan exactly", snap(page)["plan"] == before["plan"])
        # the same on one day, today: what it moves is what it said
        late.first.click()
        settle(page)
        press(page, '#tkPop .tk-quick button[data-pick]')
        moved = js(page, "return arg.ids.filter(id => { const a = arg.was[id], e = S.engine, p = e.planting(id), r = p && e.calc(p); return a && r && a[1] !== (E.validDate(r.first) ? E.d2s(r.first) : null); }).length;", {"ids": ids, "was": figs0})
        check("on one day, today, as many first harvests move as it said", moved == pre["firsts"], {"moved": moved, "said": pre})
        js(page, "A.undo(); return null;")
        settle(page)
        check("and Undo gives that back exactly too", snap(page)["plan"] == before["plan"])
    if trimmed:
        js(page, "A.undo(); return null;")
        settle(page)
    today = page.locator('.tk-sec:not(.late) [data-hook="tasks-mark-all"]')
    if today.count():
        before = snap(page); tkeys = json.loads(today.first.get_attribute("data-keys"))
        today.first.click()
        settle(page)
        rec = js(page, "return { pop: V.where().pop, done: arg.map(k => { const t = V.tasks().find(x => x.key === k); return t && t.state === 'done' && t.on === now; }) };", tkeys)
        check("Mark all done on Today records them at once, today, without asking", rec["pop"] is None and all(rec["done"]), rec)
        js(page, "A.undo(); return null;")
        settle(page)
        check("Undo gives back the plan exactly", snap(page)["plan"] == before["plan"])
    else: check("a Today group of three or more is there for the check", False, groups)

    # ── the flag on a planting out whose bed is not free ──
    held = js(page, """for (const t of V.tasks()) {
        if (!open(t) || (t.id !== 'plant' && t.id !== 'direct') || t.due < now) continue;
        for (const m of t.line.open) { const hit = S.engine.conflicts(m.p, m.r).filter(o => !o.rest && o.p && o.from < m.r.field && o.through >= m.r.field && o.through !== Infinity);
          if (hit.length) return { key: t.key, due: t.due, free: E.d2s(E.addDays(new Date(Math.max(...hit.map(o => +o.through))), 1)) }; }
      } return null;""")
    check("the plan has a planting out or a sowing in the ground whose bed another planting still holds that day, for the check", held)
    if held:
        js(page, "V.showWeek(arg); return null;", held["due"])
        settle(page)
        fl = js(page, "const r = row(arg.key), f = r && r.querySelector('.tk-flag'), cs = f && getComputedStyle(f); return { text: f ? f.textContent : '', h: f ? f.getBoundingClientRect().height : 0, lh: cs ? parseFloat(cs.lineHeight) || 17 : 0, wrap: cs ? cs.whiteSpace : '', free: arg.free, day: LRFUI.day(E.s2d(arg.free)) };", held)
        check("its row is flagged with the day its bed is free", fl["text"].startswith("Bed not free until") and fl["day"] in fl["text"], fl)
        check("the flag is one line that does not wrap", fl["wrap"] == "nowrap" and fl["h"] <= fl["lh"] * 1.5 + 1, fl)
        page.screenshot(path=str(shots / "flag.png"))
        js(page, "V.showWeek(now); return null;")
        settle(page)

    # ── a tick a week or more ahead asks first; within a week it does not ──
    ahead = js(page, "const far = V.tasks().find(t => open(t) && t.due >= plus(now, 9) && t.due <= plus(now, 40) && t.id !== 'live'), near = V.tasks().find(t => open(t) && t.due > now && t.due <= plus(now, 5) && t.id !== 'live'); return far && near ? { far: far.key, farDue: far.due, farItems: far.items(), near: near.key, nearDue: near.due, nearItems: near.items() } : null;")
    check("the plan has a task nine days or more ahead and one within the week, for the check", ahead)
    if ahead:
        before = snap(page)
        js(page, "V.showWeek(arg); return null;", ahead["farDue"])
        settle(page)
        page.locator('#swWrap .tk-row[data-line="%s"] .tk-tick' % ahead["far"].replace('"', '\\"')).first.click()
        settle(page)
        asked = js(page, "const p = $('tkPop'); return { open: !p.hidden, mode: V.where().pop, text: p.textContent, recorded: S.undo.length };")
        days = js(page, "return E.dayDiff(E.s2d(arg), E.s2d(now));", ahead["farDue"])
        check("a tick a week or more ahead asks first, and says how far ahead it is", asked["open"] and asked["mode"] == "ahead" and ("in %d days" % days) in asked["text"] and asked["recorded"] == before["undo"], asked)
        press(page, '[data-hook="tasks-ahead-no"]')
        page.wait_for_timeout(1300)   # proves Not yet records nothing, even past the tick fold (480 + 300 ms)
        check("Not yet records nothing", snap(page)["plan"] == before["plan"])
        page.locator('#swWrap .tk-row[data-line="%s"] .tk-tick' % ahead["far"].replace('"', '\\"')).first.click()
        settle(page)
        press(page, '[data-hook="tasks-ahead-yes"]')
        did = js(page, "return arg.map(i => SL.doneDate(S.engine.planting(i.id), i.kind));", ahead["farItems"])
        check("Record it today records it as done today", did and all(x == js(page, "return now;") for x in did), did)
        js(page, "A.undo(); return null;")
        settle(page)
        js(page, "V.showWeek(arg); return null;", ahead["nearDue"])
        settle(page)
        page.locator('#swWrap .tk-row[data-line="%s"] .tk-tick' % ahead["near"].replace('"', '\\"')).first.click()
        settle(page)
        near = js(page, "return { pop: V.where().pop, done: arg.map(i => SL.doneDate(S.engine.planting(i.id), i.kind)) };", ahead["nearItems"])
        check("a tick within the week records at once, without asking", near["pop"] is None and all(x == js(page, "return now;") for x in near["done"]), near)
        js(page, "A.undo(); return null;")
        settle(page)
        check("Undo gives back the plan exactly", snap(page)["plan"] == before["plan"])
        js(page, "V.showWeek(now); return null;")
        settle(page)

    # ── "⋯": take back everything recorded ──
    before = snap(page)
    # seed on hand for the first late sowing in plug trays, put there through the page's own step where the plan has none, so that its return can be seen
    js(page, """const t = V.tasks().find(t => open(t) && t.due < now && t.sow && t.id === 'plugs'); if (!t || SL.lotsToUse(A.inventoryNow(), t.line.stockKey, t.line.stockUnit).length) return null;
      A.editStock('Seed counted', (inv, c) => SL.addLot(inv, { key: t.line.stockKey, unit: t.line.stockUnit, quantity: 5000, status: 'usable' }, c)); return null;""")
    seed0 = js(page, "return JSON.stringify((A.inventoryNow().lots || []).map(l => [l.id, l.quantity]));")
    made = js(page, """const arg0 = arg; const late = V.tasks().filter(t => open(t) && t.due < now);
      const inv = A.inventoryNow(), stocked = t => SL.lotsToUse(inv, t.line.stockKey, t.line.stockUnit).length > 0;
      const sows = late.filter(t => t.sow && t.id === 'plugs' && stocked(t)).slice(0, 2).concat(late.filter(t => t.sow && t.id === 'plugs' && !stocked(t)).slice(0, 1)), jobs = late.filter(t => !t.sow && t.id === 'plant').slice(0, 2), later = V.tasks().filter(t => open(t) && t.due > plus(now, 3) && !t.sow);
      A.recordWork(sows.flatMap(t => t.items()), { date: now, follow: true }); A.recordWork(jobs.flatMap(t => t.items()), { date: now, follow: true });
      const put = later.find(t => t.id === 'potup' || t.id === 'move' || t.id === 'harden'), skip = later.find(t => t !== put && t.id !== 'out');
      if (put) A.delayWork(put.items(), plus(put.due, 2)); if (skip) A.skipWork(skip.items(), now);
      // a planting pushed by its late sowing, and then put off again by its hardening off: taken back, it must return to its first day, not stop at the push
      const pushed = sows.flatMap(t => t.items()).map(i => S.engine.planting(i.id)).find(p => W.pushed(p, 'sow') && W.steps(S.engine, p).some(st => st.kind === 'harden' && !st.done));
      if (pushed) A.delayWork([{ id: pushed.id, kind: 'harden' }], plus(E.d2s(W.step(S.engine, pushed, 'harden').planned), 3));
      const stacked = pushed ? pushed.id : null;
      // and another planting, put off and then marked failed: its put-off goes back all the same, and the mark stays
      const lost = sows.flatMap(t => t.items()).map(i => S.engine.planting(i.id)).find(p => p.id !== stacked && W.steps(S.engine, p).some(st => st.kind === 'harden' && !st.done));
      let lostDay = null;
      if (lost) { lostDay = S.engine.planting(lost.id).date; A.delayWork([{ id: lost.id, kind: 'harden' }], plus(E.d2s(W.step(S.engine, lost, 'harden').planned), 4)); A.markFailed(lost.id, now); }
      const failedOne = lost && S.engine.planting(lost.id).failed ? { id: lost.id, date: JSON.parse(arg0).plantings.find(p => p.id === lost.id).date } : null;
      const note = V.tasks().find(t => open(t) && t !== put && t !== skip); A.noteWork(note.items(), 'kept note');
      return { stacked, failedOne, n: A.seasonRecords(), note: note.items().map(i => i.id), seed: JSON.stringify((A.inventoryNow().lots || []).map(l => [l.id, l.quantity])) };""", before["plan"])
    recorded = snap(page)
    check("the sowings recorded took seed off its lots, for the check of its return", made["seed"] != seed0)
    check("sowings, other tasks, a task put off, one skipped and a note are recorded through the page's own steps, for the check", made["n"]["sowings"] >= 1 and made["n"]["jobs"] >= 1 and made["n"]["delays"] >= 1 and made["n"]["skips"] >= 1, made["n"])
    press(page, '[data-hook="tasks-more"]')
    menu = js(page, "const b = hook('tasks-takeback'); return { pop: V.where().pop, drawn: drawn(b), off: b ? b.disabled : null };")
    check("\"⋯\" at the top of Tasks opens a menu with Take back everything recorded…", menu["pop"] == "more" and menu["drawn"] and menu["off"] is False, menu)
    press(page, '[data-hook="tasks-takeback"]')
    sheet = js(page, "const d = hook('tasks-takeback-sheet'); return { open: !!d && d.open, text: d ? d.textContent : '', lines: d ? [...d.querySelectorAll('li')].map(li => li.textContent) : [] };")
    n = made["n"]
    want = ["%d sowing" % n["sowings"], "%d other task" % n["jobs"], "%d task" % n["delays"], "%d skipped task" % n["skips"]]
    check("the sheet counts what goes back: sowings, other tasks, what was put off and what was skipped", sheet["open"] and all(any(w in l for l in sheet["lines"]) for w in want), {"want": want, "lines": sheet["lines"]})
    check("the sheet says notes stay, and that the plan is kept first", "note" in " ".join(sheet["lines"]) and "kept first" in sheet["text"], sheet["text"][:400])
    page.screenshot(path=str(shots / "takeback-sheet.png"))
    page.locator('[data-hook="tasks-takeback-sheet"] .btn:not(.primary)').click()
    wait_until(page, "!document.querySelector('[data-hook=\"tasks-takeback-sheet\"][open]')", timeout=2000)
    settle(page)
    check("Cancel takes nothing back", snap(page)["plan"] == recorded["plan"])
    snaps0 = page.evaluate("async () => (await LRFApp.snapshots()).rows.length")
    press(page, '[data-hook="tasks-more"]')
    press(page, '[data-hook="tasks-takeback"]')
    press(page, '[data-hook="tasks-takeback-yes"]')
    wait_until(page, "S.undo.length > arg", recorded["undo"], timeout=8000)
    settle(page)
    back = js(page, """const rec = S.plan.plantings.filter(p => (p.done && Object.keys(p.done).length) || (p.tasks && (p.tasks.delay || p.tasks.skip))).length;
      return { rec, n: A.seasonRecords(), notes: arg.map(id => S.engine.planting(id).tasks && S.engine.planting(id).tasks.note), seed: JSON.stringify((A.inventoryNow().lots || []).map(l => [l.id, l.quantity])), undo: S.undo.length };""", made["note"])
    snaps1 = page.evaluate("async () => (await LRFApp.snapshots()).rows.map(s => s.name)")
    dates = js(page, "const e0 = E.create(JSON.parse(arg), LRFLibrary); return S.plan.plantings.filter(p => { if (p.failed) return false; const q = e0.planting(p.id), a = q && e0.calc(q), b = S.engine.calc(p); return a && b && [a.sow, a.field, a.first, a.last].map(String).join() !== [b.sow, b.field, b.first, b.last].map(String).join(); }).length;", before["plan"])
    if made["failedOne"]:
        kept = js(page, "const p = S.engine.planting(arg.id); return { date: p.date, failed: !!p.failed, delay: !!(p.tasks && p.tasks.delay) };", made["failedOne"])
        check("the planting put off and then marked failed is back on its first day, its put-off gone and its failed mark kept", kept["date"] == made["failedOne"]["date"] and kept["failed"] and not kept["delay"], {"kept": kept, "want": made["failedOne"]["date"]})
    check("a planting pushed by a late sowing and then put off is among them, for the check of the order things go back in", made["stacked"], made["n"])
    check("a planting put off and then marked failed is among them", made["failedOne"], made["n"])
    check("everything recorded is taken back: no work, nothing put off, nothing skipped", back["rec"] == 0 and back["n"]["sowings"] + back["n"]["jobs"] + back["n"]["delays"] + back["n"]["skips"] == 0, back)
    check("every planting is back on the days it had before anything was recorded, and the seed is back on its lots", dates == 0 and back["seed"] == seed0, {"dates": dates})
    check("the note is kept", all(x and "kept note" in json.dumps(x) for x in back["notes"]), back["notes"])
    check("a snapshot of the plan as it stood was kept first", len(snaps1) == snaps0 + 1 and any("taken back" in s for s in snaps1), snaps1[:3])
    check("it is one step", back["undo"] == recorded["undo"] + 1)
    js(page, "A.undo(); return null;")
    settle(page)
    check("Undo gives back the plan as it was recorded, exactly", snap(page)["plan"] == recorded["plan"])
    for _ in range(recorded["undo"] - before["undo"]):
        js(page, "A.undo(); return null;")
    settle(page)
    check("and the steps before it undo back to the plan the check began on", snap(page)["plan"] == before["plan"])

    # ── #572: Take back everything recorded also takes back a recorded pull-out (done.flip) ──
    before_out = snap(page)
    po = js(page, """const eng = S.engine;
      const pick = S.plan.plantings.find(p => {
        const r = eng.calc(p);
        if (!r || !eng.isSoilBed(r.b)) return false;
        const env = eng.envOf(r.b);
        if (env !== 'heated' && env !== 'tunnel') return false;
        const sts = W.steps(eng, p);
        const sow = sts.find(s => s.kind === 'sow');
        const field = sts.find(s => s.kind === 'field');
        const out = sts.find(s => s.kind === 'out');
        const sInfo = SL.sowing(eng, p);
        return sow && field && out && sInfo && (sInfo.unit === 'seeds' || sInfo.unit === 'g') && E.d2s(field.planned) <= plus(now, -2);
      });
      if (!pick) return null;
      const sInfo = SL.sowing(eng, pick);
      if (!SL.lotsToUse(A.inventoryNow(), sInfo.key, sInfo.stockUnit).length) {
        A.editStock('Seed counted', (inv, c) => SL.addLot(inv, { key: sInfo.key, unit: sInfo.stockUnit, quantity: 5000, status: 'usable' }, c));
      }
      const seed0 = JSON.stringify((A.inventoryNow().lots || []).map(l => [l.id, l.quantity]));
      const date0 = pick.date;
      const sowDay = plus(E.d2s(W.step(S.engine, pick, 'sow').planned), 2);
      A.recordWork([{ id: pick.id, kind: 'sow' }], { date: sowDay, follow: true });
      const pAfterSow = S.engine.planting(pick.id);
      const fieldDay = E.d2s(W.step(S.engine, pAfterSow, 'field').planned);
      A.recordWork([{ id: pick.id, kind: 'field' }], { date: fieldDay, follow: true });
      A.recordWork([{ id: pick.id, kind: 'out' }], { date: now, follow: true });
      const pDone = S.engine.planting(pick.id);
      return {
        id: pick.id,
        date0,
        datePushed: pDone.date,
        seed0,
        seed1: JSON.stringify((A.inventoryNow().lots || []).map(l => [l.id, l.quantity])),
        done: pDone.done || null,
        n: A.seasonRecords()
      };""")
    check("#572: a heated-house or tunnel planting has sowing, planting out and pull-out recorded for the take-back check",
          bool(po) and po["datePushed"] != po["date0"] and po["seed1"] != po["seed0"] and bool(po["done"] and po["done"].get("sow") and po["done"].get("field") and po["done"].get("flip")) and po["n"]["sowings"] == 1 and po["n"]["jobs"] == 2,
          po)
    if po:
        recorded_out = snap(page)
        press(page, '[data-hook="tasks-more"]')
        press(page, '[data-hook="tasks-takeback"]')
        sheet_out = js(page, "const d = hook('tasks-takeback-sheet'); return { open: !!d && d.open, lines: d ? [...d.querySelectorAll('li')].map(li => li.textContent) : [] };")
        check("#572: the take-back sheet counts the sowing and both other tasks (planting out and pull-out)",
              sheet_out["open"] and any("1 sowing" in l for l in sheet_out["lines"]) and any("2 other tasks" in l for l in sheet_out["lines"]),
              sheet_out)
        press(page, '[data-hook="tasks-takeback-yes"]')
        wait_until(page, "S.undo.length > arg", recorded_out["undo"], timeout=8000)
        settle(page)
        back_out = js(page, """const p = S.engine.planting(arg);
          return {
            done: p && p.done ? p.done : null,
            date: p && p.date,
            n: A.seasonRecords(),
            seed: JSON.stringify((A.inventoryNow().lots || []).map(l => [l.id, l.quantity])),
            toast: (document.querySelector('#toast span') || {}).textContent || '',
            undo: S.undo.length
          };""", po["id"])
        check("#572: Take back everything clears sowing, planting out and pull-out, returns seed and original date, and includes the pull-out in the message count",
              back_out["done"] is None and back_out["date"] == po["date0"] and back_out["seed"] == po["seed0"] and back_out["n"]["sowings"] == 0 and back_out["n"]["jobs"] == 0 and "1 sowing" in back_out["toast"] and "2 other tasks" in back_out["toast"] and back_out["undo"] == recorded_out["undo"] + 1,
              back_out)
        js(page, "A.undo(); return null;")
        settle(page)
        check("#572: one Undo brings sowing, planting out and pull-out back identically", snap(page)["plan"] == recorded_out["plan"])
        for _ in range(recorded_out["undo"] - before_out["undo"]):
            js(page, "A.undo(); return null;")
        settle(page)
        # Also verify a pull-out put off ("Keep picking longer…") and then recorded is cleared cleanly (done.flip, harvestEnd, tasks.delay.out)
        po_delay = js(page, """const eng = S.engine;
          const pick = S.plan.plantings.find(p => {
            const r = eng.calc(p);
            if (!r || !eng.isSoilBed(r.b) || p.harvestEnd) return false;
            const env = eng.envOf(r.b);
            if (env !== 'heated' && env !== 'tunnel') return false;
            const st = W.step(eng, p, 'out');
            const f = W.step(eng, p, 'field');
            if (!st || !f || E.d2s(f.planned) > now) return false;
            const nextDay = plus(E.d2s(st.planned), 3);
            if (nextDay.slice(0, 4) !== String(A.planYear())) return false;
            const moved = A.delayWork([{ id: p.id, kind: 'out' }], nextDay, { quiet: true });
            return !!(moved && moved.moved && moved.moved.length);
          });
          if (!pick) return null;
          A.recordWork([{ id: pick.id, kind: 'out' }], { date: now, follow: true });
          const pDone = S.engine.planting(pick.id);
          return { id: pick.id, done: pDone.done || null, harvestEnd: pDone.harvestEnd || null, delay: (pDone.tasks && pDone.tasks.delay && pDone.tasks.delay.out) || null };""")
        check("#572: a pull-out put off and then recorded is staged for take-back",
              bool(po_delay) and bool(po_delay["done"] and po_delay["done"].get("flip")) and bool(po_delay["harvestEnd"]) and bool(po_delay["delay"]),
              po_delay)
        if po_delay:
            rec_delay = snap(page)
            res_delay = page.evaluate("async () => await LRFApp.takeBackSeason()")
            after_delay = js(page, "const p = S.engine.planting(arg); return { done: p.done || null, harvestEnd: p.harvestEnd || null, tasks: p.tasks || null, n: A.seasonRecords() };", po_delay["id"])
            check("#572: Take back everything clears both the recorded pull-out and its put-off harvestEnd",
                  bool(res_delay) and res_delay["jobs"] == 1 and res_delay["delays"] == 1 and after_delay["done"] is None and after_delay["harvestEnd"] is None and after_delay["tasks"] is None and after_delay["n"]["jobs"] == 0 and after_delay["n"]["delays"] == 0,
                  {"res": res_delay, "after": after_delay})
            js(page, "A.undo(); return null;")
            settle(page)
            check("#572: one Undo restores both the recorded pull-out and its put-off", snap(page)["plan"] == rec_delay["plan"])
            for _ in range(rec_delay["undo"] - before_out["undo"]):
                js(page, "A.undo(); return null;")
            settle(page)
        check("#572: undoing the pull-out check steps leaves the plan as before", snap(page)["plan"] == before_out["plan"])

    press(page, '[data-hook="tasks-more"]')
    pop_open = js(page, "return V.where().pop;")
    js(page, "LRFChanges.open(); return null;")
    settle(page)
    dlg_open = js(page, "return !!document.querySelector('dialog[open]');")
    page.keyboard.press("Escape")
    settle(page)
    after_dlg = js(page, "return { dlg: !!document.querySelector('dialog[open]'), pop: V.where().pop };")
    page.keyboard.press("Escape")
    settle(page)
    after_pop = js(page, "return V.where().pop;")
    check("Escape closes a dialog over Tasks without closing the underlying Tasks menu until the next Escape (#431)",
          pop_open == "more" and dlg_open and not after_dlg["dlg"] and after_dlg["pop"] == "more" and after_pop is None,
          {"pop_open": pop_open, "dlg_open": dlg_open, "after_dlg": after_dlg, "after_pop": after_pop})

    # ── Mark as failed, on a planting's panel ──
    subj = js(page, """const e = S.engine;
      const p = S.plan.plantings.find(p => { const r = e.calc(p); return r && !p.established && !r.rack && !r.ct && E.d2s(r.start) < plus(now, -10) && r.harvestDays > 10 && E.d2s(r.first) > now && e.occupancyThrough(p, r) !== Infinity && A.failedRange(p); });
      const ahead = S.plan.plantings.find(p => { const r = e.calc(p); return r && !p.established && E.d2s(r.start) > now; });
      return p && ahead ? { id: p.id, ahead: ahead.id, held: E.d2s(e.occupancyThrough(p, e.calc(p))) } : null;""")
    check("the plan has a planting already started and still to be picked, and one not yet started, for the check", subj)
    if subj:
        before = snap(page)
        js(page, "A.setView('timeline'); A.select({ type: 'planting', id: arg }); LRFTimelineCard.more(); return null;", subj["ahead"])
        settle(page)
        check("a planting not started yet has no Mark as failed…", not js(page, "return drawn(hook('panel-fail'));"))
        done_by = js(page, """const e = S.engine, p = S.plan.plantings.find(p => { const r = e.calc(p); if (!r || p.established) return false; const t = e.occupancyThrough(p, r); return t !== Infinity && E.d2s(t) < now && E.d2s(r.start) < E.d2s(t); });
          if (!p) return null; const r = e.calc(p), t = E.d2s(e.occupancyThrough(p, r)), range = A.failedRange(p), late = A.previewFailed(p.id, plus(t, 2));
          return { held: t, hi: range && range.hi, refused: !!late.why };""")
        check("a planting whose bed was already free can be marked failed only up to its last day there, and a later day is refused", done_by and done_by["hi"] == done_by["held"] and done_by["refused"], done_by)
        js(page, "A.select({ type: 'planting', id: arg }); return null;", subj["id"])
        settle(page)
        check("a planting already started has Mark as failed… on its panel", js(page, "return drawn(hook('panel-fail')) && !!hook('panel-fail').closest('#inspectorBody');"))
        press(page, '[data-hook="panel-fail"]')
        box = js(page, "const d = hook('panel-fail-date'), s = hook('panel-fail-says'), want = A.previewFailed(arg, now); return { date: d ? d.value : null, max: d ? d.max : null, min: d ? d.min : null, says: s ? s.textContent : '', want, amount: F.amount(want.units, want.unit, 'produce'), dollars: '$' + Math.round(want.worth).toLocaleString('en-US') };", subj["id"])
        check("it opens on today, and can go no later than today", box["date"] == js(page, "return now;") and box["max"] == box["date"] and box["min"] <= box["date"], box)
        check("before anything is done it says the day its bed is free, what comes off the forecast, and that it stays on record",
              "free from " in box["says"] and (box["amount"] + " comes off the forecast") in box["says"] and (box["dollars"] + " of projected revenue") in box["says"] and "on record" in box["says"] and box["want"]["units"] > 0 and box["want"]["worth"] > 0, box)
        check("nothing has changed yet", snap(page)["plan"] == before["plan"])
        w0 = js(page, "return worth(S.engine);")
        press(page, '[data-hook="panel-fail-save"]')
        if page.locator('[data-hook="fail-page"]').count(): page.keyboard.press("Escape"); settle(page)   # what goes in the bed now is asked next, and has a check of its own
        did = js(page, "const p = S.engine.planting(arg), r = S.engine.calc(p); return { failed: p.failed, held: E.d2s(S.engine.occupancyThrough(p, r)), harvest: r.harvestDays, worth: worth(S.engine), panel: drawn(hook('panel-failed')), back: drawn(hook('panel-failed-back')), undo: S.undo.length };", subj["id"])
        today = js(page, "return now;")
        check("marked failed today: the day is kept on the planting", did["failed"] and did["failed"]["on"] == today, did)
        check("its bed is free from today", did["held"] == js(page, "return plus(now, -1);"), did)
        check("its harvest is off the forecast: the season's worth falls by what was said", abs((w0 - did["worth"]) - box["want"]["worth"]) < 0.5 and did["harvest"] == 0, {"was": w0, "now": did["worth"], "said": box["want"]["worth"]})
        check("its panel says it failed, with Take the mark off, and it is one step", did["panel"] and did["back"] and did["undo"] == before["undo"] + 1, did)
        js(page, "A.setView('timeline'); return null;")
        settle(page)
        grey = js(page, "const b = document.querySelector('.np-tl-bar[data-planting=\"' + arg + '\"]'); return b ? { cls: b.className, title: b.title } : null;", subj["id"])
        check("it stays on record, greyed, on the Timeline", grey and "np-tl-failed" in grey["cls"] and grey["title"].startswith("Failed"), grey)
        js(page, "A.setView('timeline'); A.select({ type: 'planting', id: arg }); LRFTimelineCard.more(); return null;", subj["id"])
        settle(page)
        page.screenshot(path=str(shots / "failed-panel.png"))
        press(page, '[data-hook="panel-failed-back"]')
        off = js(page, "const p = S.engine.planting(arg); return { failed: p.failed || null, held: E.d2s(S.engine.occupancyThrough(p, S.engine.calc(p))) };", subj["id"])
        check("Take the mark off puts it back in its bed for its whole season", off["failed"] is None and off["held"] == subj["held"], off)
        js(page, "A.undo(); A.undo(); return null;")
        settle(page)
        check("Undo of both steps gives back the plan exactly", snap(page)["plan"] == before["plan"])
        # the sowing calendar on the panel stops a year short of the planned day
        cal = js(page, "const p = S.plan.plantings.find(p => { const s = SL.sowing(S.engine, p); return s && !s.done && !s.sown && E.validDate(s.planned) && E.d2s(s.planned) <= now; }); if (!p) return null; A.select({ type: 'planting', id: p.id }); const s = SL.sowing(S.engine, p); return { id: p.id, want: plus(E.d2s(s.planned), 1 - SL.YEAR_DAYS) };")
        settle(page)
        if cal:
            got = js(page, "const i = document.querySelector('#inspectorBody [data-sow=\"date\"]'); return i ? i.min : null;")
            check("the panel's sowing calendar goes back no further than a year before its planned day", got == cal["want"], {"min": got, "want": cal["want"]})
        else: check("a sowing still to record is there for the calendar's check", False)

    # ── a change made while the take-back's snapshot is being kept is not lost by it ──
    before = snap(page)
    race = page.evaluate("""async () => { %s
      const t = V.tasks().find(t => open(t) && t.due < now && t.items().length); if (!t) return null;
      const items = t.items(); A.recordWork(items, { date: t.due, follow: true });
      const going = A.takeBackSeason();                           // its snapshot is awaited; a note on the same planting lands meanwhile
      A.noteWork(items, 'written while the snapshot was kept');
      const done = await going, ids = items.map(i => i.id);
      return { done: !!done, notes: ids.map(id => JSON.stringify((S.engine.planting(id).tasks || {}).note || null)), rec: S.plan.plantings.filter(p => p.done && Object.keys(p.done).length).length };
    }""" % PRE)
    check("the plan has a late task, for the check of a change made while the snapshot is kept", race)
    if race:
        check("a note written while Take back everything keeps its snapshot is kept, and the recorded work still goes back", race["done"] and race["rec"] == 0 and all("written while the snapshot was kept" in n for n in race["notes"]), race)
        for _ in range(6):
            if snap(page)["plan"] == before["plan"]: break
            js(page, "A.undo(); return null;")
        settle(page)
        check("Undo gives back the plan exactly (the race)", snap(page)["plan"] == before["plan"])

    # ── two jobs of one planting recorded in one step (Mark all done with its sowing and a later job both late) ──
    before = snap(page)
    pair = js(page, """const d0 = plus(now, -4), d = plus(now, -2), by = new Map();
      for (const t of V.tasks().filter(t => open(t) && t.due < d0)) for (const it of t.items()) { const l = by.get(it.id) || []; if (!l.some(i => i.kind === it.kind)) l.push(it); by.set(it.id, l); }
      const hit = [...by.entries()].find(([id, l]) => l.length >= 2 && l.some(i => i.kind === 'sow'));
      if (!hit) return null; const [id, l] = hit, items = [{ ...l.find(i => i.kind === 'sow'), date: d0 }, { ...l.find(i => i.kind !== 'sow'), date: d }];
      const seen = A.previewWork(items, { date: d, follow: true }, { impact: false, firsts: true }), use0 = ((S.engine.planting(id).workflow || {}).seedUse || []).length;
      const res = A.recordWork(items, { date: d, follow: true }) || {}, p = S.engine.planting(id), use = ((p.workflow || {}).seedUse || []).length;
      return { id, d, kinds: items.map(i => i.kind), done: Object.keys(p.done && typeof p.done === 'object' ? p.done : {}), sown: !!(SL.sowing(S.engine, p) || {}).done,
        seed: use > use0 || (res.used || 0) + (res.untracked || 0) > 0, use0, use, used: res.used, untracked: res.untracked, said: seen.firsts.filter(m => m.id === id).length, range: A.failedRange(p),
        early: !!A.previewFailed(id, plus(d, -1)).why, onDay: A.previewFailed(id, d).why || null };""")
    check("the plan has a planting whose sowing and a later job are both late, for the check", pair)
    if pair:
        check("its sowing and its later job recorded in one step, each on its own day, are both kept on it", all(k in pair["done"] for k in pair["kinds"]) and pair["sown"], pair)
        check("and the seed the sowing used is counted on it", pair["seed"], pair)
        check("before it is done, its first harvest is said once among what moves, however many of its jobs are in the step", pair["said"] <= 1, pair)
        check("it can be marked failed from the last day work was recorded on it, and not before", pair["range"] and pair["range"]["lo"] == pair["d"] and pair["early"] and pair["onDay"] is None, pair)
        js(page, "A.undo(); return null;")
        settle(page)
        check("it is one step: Undo gives back the plan exactly", snap(page)["plan"] == before["plan"])

    # ── the flag when another planting goes into the same bed the same day (a twin of one added for the check, then undone) ──
    before = snap(page)
    js(page, "A.setView('sow'); V.showWeek(A.today()); return null;")
    settle(page)
    twin = js(page, """for (const t of V.tasks()) {
        if (!open(t) || (t.id !== 'plant' && t.id !== 'direct') || t.due < now || t.line.open.length !== 1) continue;
        const m = t.line.open[0]; if (S.engine.conflicts(m.p, m.r).length) continue;
        const copy = { ...JSON.parse(JSON.stringify(m.p)), id: A.uid() }; A.commit('a twin for the check', [{ before: null, after: copy }], { unchecked: true });
        const q = S.engine.planting(copy.id), r = q && S.engine.calc(q), through = r ? S.engine.occupancyThrough(q, r) : Infinity;
        if (!r || through === Infinity || +r.field !== +m.r.field) { A.undo(); continue; }
        return { key: t.key, due: t.due, free: E.d2s(E.addDays(through, 1)) };
      } return null;""")
    check("a planting out with nothing else in its bed is there to be given a twin the same day, for the check", twin)
    if twin:
        js(page, "V.showWeek(arg); return null;", twin["due"])
        settle(page)
        tf = js(page, "const r = [...document.querySelectorAll('#swWrap .tk-row')].find(r => r.dataset.line === arg.key), f = r && r.querySelector('.tk-flag'); return { text: f ? f.textContent : '', day: LRFUI.day(E.s2d(arg.free)) };", twin)
        check("a bed another planting goes into the same day is flagged not free, with the day it is", tf["text"].startswith("Bed not free until") and tf["day"] in tf["text"], {**twin, **tf})
        js(page, "A.undo(); V.showWeek(now); return null;")
        settle(page)
        check("the twin is gone again: the plan is exactly as it was", snap(page)["plan"] == before["plan"])

    # ── a planting marked failed in a group the Timeline draws as one bar is drawn apart, greyed: in a space of crates and in a bank of towers ──
    for where, sel in [("a space of crates", ".np-tl-row.np-tl-crop .np-tl-sum"), ("a bank of towers", ".np-tl-bank .np-tl-sum")]:
        before = snap(page)
        js(page, "A.setView('timeline'); return null;")
        settle(page)
        sub = js(page, """const el = [...document.querySelectorAll(arg + ':not(.np-tl-failed)')].find(el => { const p = S.engine.planting(el.dataset.first); return p && A.failedRange(p); });
          if (!el) return null; const id = el.dataset.first, key = el.dataset.sum, range = A.failedRange(S.engine.planting(id)); A.markFailed(id, range.hi); return { id, key, on: range.hi };""", sel)
        check(f"the Timeline has a bar that sums the plantings of {where}, one of them started, for the check", sub)
        if not sub: continue
        settle(page)
        drawn_as = js(page, """const own = document.querySelector('.np-tl-bar[data-planting="' + arg.id + '"]'), sum = [...document.querySelectorAll('.np-tl-sum')].find(el => el.dataset.first === arg.id), rest = [...document.querySelectorAll('.np-tl-sum')].find(el => el.dataset.sum === arg.key);
          const el = own || sum; return { failed: S.engine.planting(arg.id).failed || null, greyed: !!el && el.classList.contains('np-tl-failed') && /^Failed/.test(el.title), rest: rest ? rest.classList.contains('np-tl-failed') : null };""", sub)
        check(f"a failed planting summed with others in {where} on the Timeline is drawn apart, greyed and saying it failed, and the others are not", drawn_as["failed"] and drawn_as["greyed"] and drawn_as["rest"] is not True, {**sub, **drawn_as})
        js(page, "A.undo(); return null;")
        settle(page)
        check(f"Undo gives back the plan exactly ({where})", snap(page)["plan"] == before["plan"])

    # ── a planting out recorded late moves its first harvest, and both calendars say so before the day is picked (#155) ──
    # the subject: a transplant late by three days or more whose first harvest moves when it is recorded three days after its day,
    # as the record itself works it out (recorded, read, and taken back at once), then each calendar is pointed at that day
    before = snap(page)
    js(page, "A.setView('sow'); V.showWeek(now); return null;")
    settle(page)
    lt = js(page, """for (const t of V.tasks()) {
        if (!open(t) || t.id !== 'plant' || t.items().length !== 1 || t.due > plus(now, -3)) continue;
        const id = t.items()[0].id, r0 = S.engine.calc(S.engine.planting(id)); if (!r0 || r0.c.method !== 'TP' || !E.validDate(r0.first)) continue;
        const k = plus(t.due, 3), was = E.d2s(r0.first);
        if (!A.recordWork(t.items(), { date: k, follow: true })) continue;
        const then = E.d2s(S.engine.calc(S.engine.planting(id)).first); A.undo();
        if (then !== was) return { key: t.key, id, due: t.due, k, was, then, want: 'first harvest ' + LRFUI.day(E.s2d(was)) + ' → ' + LRFUI.day(E.s2d(then)) };
      } return null;""")
    settle(page)
    check("Tasks has a transplant three days late or more whose first harvest moves when it is recorded three days after its day, for the check (#155)", lt and snap(page)["plan"] == before["plan"], lt)
    if lt:
        for i in range(page.locator('[data-hook="tasks-late"][aria-expanded="false"]').count()):
            page.locator('[data-hook="tasks-late"][aria-expanded="false"]').first.click()
            settle(page)
        tick = page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(lt["key"])}] [data-hook="tasks-tick"]')
        hint = None
        if tick.count():
            tick.first.scroll_into_view_if_needed()
            tick.first.click()
            settle(page)
            for _ in range(12):
                if page.locator(f'#tkPop [data-pick="{lt["k"]}"]').count() or not page.locator('#tkPop [data-month="-1"]:not([disabled])').count(): break
                page.click('#tkPop [data-month="-1"]')
                settle(page, 1)
            if page.locator(f'#tkPop [data-pick="{lt["k"]}"]').count():
                page.hover(f'#tkPop [data-pick="{lt["k"]}"]')
                settle(page)
                hint = page.inner_text("#tkHint")
            page.keyboard.press("Escape")
            settle(page)
        check("Tasks: a planting out recorded late says, before its day is picked, the first harvest it moves to as the record works it out, and not that nothing moves (#155)",
              hint is not None and lt["want"] in hint and "nothing moves" not in hint, {"hint": hint, "want": lt["want"]})
        # the card's Record… calendar on the same planting says the same
        was_on = js(page, "return LRFCard.on();")
        js(page, "LRFCard.turn(true); A.setView('timeline'); A.select({ type: 'planting', id: arg }); LRFTimelineCard.more(); return null;", lt["id"])
        settle(page)
        says = None
        if not page.locator("[data-hook='card-job-record'][data-job='field']").count():
            press(page, "[data-hook='gc-worth']")
        if press(page, "[data-hook='card-job-record'][data-job='field']"):
            for _ in range(12):
                if page.locator(f"[data-hook='card-cal-day'][data-day='{lt['k']}']").count() or not page.locator("[data-hook='card-cal'] [aria-label='The month before']").count(): break
                page.click("[data-hook='card-cal'] [aria-label='The month before']")
                settle(page, 1)
            if page.locator(f"[data-hook='card-cal-day'][data-day='{lt['k']}']").count():
                page.hover(f"[data-hook='card-cal-day'][data-day='{lt['k']}']")
                settle(page)
                says = page.inner_text("[data-hook='card-cal-says']")
            page.keyboard.press("Escape")
            settle(page)
        check("the card: its Record calendar says the same first harvest for that day, and not that nothing after it moves (#155)",
              says is not None and lt["want"] in says and "nothing after it moves" not in says, {"says": says, "want": lt["want"]})
        js(page, "A.select(null); LRFCard.turn(arg); return null;", was_on)
        settle(page)
        check("looking at what a day would do changes nothing (#155)", snap(page)["plan"] == before["plan"])

    # ── a day so late that the frost comes before the first harvest: both calendars say no harvest, never a first harvest day (#176) ──
    # the subject is made for the check: a frost-tender transplant on a bed free for it, gone out three weeks ago, with days to
    # harvest of its own so that it is first picked five days before the frost; ten days late, the record leaves it nothing to pick
    before = snap(page)
    js(page, "A.setView('sow'); V.showWeek(now); return null;")
    settle(page)
    fr = js(page, """const d0 = plus(now, -21), k = plus(d0, 10), mk = (c, bed, dtm) => { const p = { id: A.uid(), bedId: bed.id, cropId: c.id, date: d0, ...(dtm ? { dtm } : {}) }, e2 = E.create({ ...S.plan, plantings: [...S.plan.plantings, p] }, LRFLibrary), q = e2.planting(p.id); return { p, e2, q, r: q && e2.calc(q) }; };
      for (const c of S.engine.crops().filter(c => c.frostTender && c.method === 'TP')) for (const bed of S.plan.beds) {
        if (bed.active === false) continue;
        const a = mk(c, bed, 400); if (!a.r || !a.r.frostCut) continue;
        const b = mk(c, bed, E.dayDiff(a.r.frostCut.day, a.r.field) - 5); if (!b.r || !(b.r.harvestDays > 0) || b.e2.conflicts(b.q, b.r).length || b.e2.occupancyThrough(b.q, b.r) === Infinity) continue;
        A.commit('a transplant first picked just before the frost, for the check', [{ before: null, after: b.p }], { unchecked: true });
        const t = V.tasks().find(t => open(t) && t.id === 'plant' && t.items().some(i => i.id === b.p.id)); if (!t) { A.undo(); return null; }
        const was = E.d2s(S.engine.calc(S.engine.planting(b.p.id)).first);
        if (!A.recordWork(t.items(), { date: k, follow: true })) { A.undo(); return null; }
        const r = S.engine.calc(S.engine.planting(b.p.id)), out = { id: b.p.id, key: t.key, k, was: LRFUI.day(E.s2d(was)), then: LRFUI.day(r.first), none: !(r.harvestDays > 0), frost: r.frostCut ? LRFUI.day(r.frostCut.day) : null };
        A.undo(); return out;
      } return null;""")
    settle(page)
    check("a transplant first picked just before the frost, that recording ten days late leaves nothing to pick, is made for the check (#176)", fr and fr["none"] and fr["frost"], fr)
    if fr and fr["none"] and fr["frost"]:
        want = "no harvest · frost " + fr["frost"]
        for i in range(page.locator('[data-hook="tasks-late"][aria-expanded="false"]').count()):
            page.locator('[data-hook="tasks-late"][aria-expanded="false"]').first.click()
            settle(page)
        tick = page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(fr["key"])}] [data-hook="tasks-tick"]'); hint = None
        if tick.count():
            tick.first.scroll_into_view_if_needed()
            tick.first.click()
            settle(page)
            for _ in range(3):
                if page.locator(f'#tkPop [data-pick="{fr["k"]}"]').count() or not page.locator('#tkPop [data-month="-1"]:not([disabled])').count(): break
                page.click('#tkPop [data-month="-1"]')
                settle(page, 1)
            if page.locator(f'#tkPop [data-pick="{fr["k"]}"]').count():
                page.hover(f'#tkPop [data-pick="{fr["k"]}"]')
                settle(page)
                hint = page.inner_text("#tkHint")
            page.keyboard.press("Escape")
            settle(page)
        check("Tasks: a day that leaves it nothing to pick says no harvest and the frost's day, as its Schedule would, and no first harvest day (#176)",
              hint is not None and want in hint and ("→ " + fr["then"]) not in hint, {"hint": hint, "want": want, **fr})
        was_on = js(page, "return LRFCard.on();")
        js(page, "LRFCard.turn(true); A.setView('timeline'); A.select({ type: 'planting', id: arg }); LRFTimelineCard.more(); return null;", fr["id"])
        settle(page)
        says = None
        if not page.locator("[data-hook='card-job-record'][data-job='field']").count():
            press(page, "[data-hook='gc-worth']")
        if press(page, "[data-hook='card-job-record'][data-job='field']"):
            for _ in range(3):
                if page.locator(f"[data-hook='card-cal-day'][data-day='{fr['k']}']").count() or not page.locator("[data-hook='card-cal'] [aria-label='The month before']").count(): break
                page.click("[data-hook='card-cal'] [aria-label='The month before']")
                settle(page, 1)
            if page.locator(f"[data-hook='card-cal-day'][data-day='{fr['k']}']").count():
                page.hover(f"[data-hook='card-cal-day'][data-day='{fr['k']}']")
                settle(page)
                says = page.inner_text("[data-hook='card-cal-says']")
            page.keyboard.press("Escape")
            settle(page)
        check("the card: its Record calendar says the same no harvest for that day, and no first harvest day (#176)",
              says is not None and want in says and ("→ " + fr["then"]) not in says, {"says": says, "want": want, **fr})
        js(page, "A.select(null); LRFCard.turn(arg); A.undo(); return null;", was_on)
        settle(page)
        check("Undo gives back the plan exactly (#176)", snap(page)["plan"] == before["plan"])

    # ── a planting picked on one day only still has its first and last harvest in its Schedule (#153: only none is No harvest) ──
    before = snap(page)
    one = js(page, """const p = S.plan.plantings.find(p => { const r = S.engine.calc(p); return r && r.harvestDays > 1 && !r.frostCut && !r.failed && !r.tw && !r.rack && !p.liveTray && r.c.method === 'TP'; });
      if (!p) return null; A.updatePlanting(p.id, ...LRFPanels.edit.hw('1')); const r = S.engine.calc(S.engine.planting(p.id)); return { id: p.id, days: r.harvestDays, first: LRFUI.day(r.first) };""")
    settle(page)
    check("a planting set to be picked on one day only is there for the check (#153)", one and one["days"] == 1, one)
    if one and one["days"] == 1:
        js(page, "const on = LRFCard.on(); LRFCard.turn(false); A.setView('timeline'); A.select({ type: 'planting', id: arg }); window.__cardWas = on; return null;", one["id"])
        settle(page)
        rows1 = js(page, "return [...document.querySelectorAll('#jobList > li')].map(li => ({ hook: li.dataset.hook || '', label: (li.querySelector('span') || {}).textContent || '', value: (li.querySelector('b') || {}).textContent || '' }));")
        own1 = [x for x in rows1 if x["hook"] == "schedule-first"]
        check("its Schedule gives its first harvest day, not No harvest (#153)", len(own1) == 1 and own1[0]["label"] in ("First harvest", "Days to harvest") and own1[0]["value"] == one["first"] and not any(x["label"] == "No harvest" for x in rows1), {"schedule": rows1, **one})
        js(page, "A.select(null); LRFCard.turn(window.__cardWas); A.undo(); return null;")
        settle(page)
        check("Undo gives back the plan exactly (one day of picking)", snap(page)["plan"] == before["plan"])

    # ── a planting the frost leaves nothing to pick (#153): made for the check on a free bed, then undone ──
    before = snap(page)
    nh = js(page, """const day0 = A.planYear() + '-09-20';
      for (const c of S.engine.crops().filter(c => c.frostTender)) for (const bed of S.plan.beds) {
        if (bed.active === false) continue;
        const p = { id: A.uid(), bedId: bed.id, cropId: c.id, date: day0 }, e2 = E.create({ ...S.plan, plantings: [...S.plan.plantings, p] }, LRFLibrary), q = e2.planting(p.id), r = q && e2.calc(q);
        if (!r || !r.frostCut || r.harvestDays > 0 || e2.conflicts(q, r).length || e2.occupancyThrough(q, r) === Infinity) continue;
        A.commit('a planting the frost leaves nothing to pick, for the check', [{ before: null, after: p }], { unchecked: true });
        const s = S.engine.planting(p.id), rs = s && S.engine.calc(s); if (!rs || rs.harvestDays > 0) return null;
        return { id: p.id, frost: LRFUI.day(rs.frostCut.day), first: LRFUI.day(rs.first), free: LRFUI.day(E.addDays(S.engine.occupancyThrough(s, rs), 1)) };
      } return null;""")
    settle(page)
    check("a planting the frost leaves nothing to pick, on a bed free for it, is made for the check (#153)", nh, nh)
    if nh:
        was_on = js(page, "return LRFCard.on();")
        js(page, "LRFCard.turn(false); A.setView('timeline'); A.select({ type: 'planting', id: arg }); return null;", nh["id"])
        settle(page)
        sched = js(page, "return [...document.querySelectorAll('#jobList > li')].map(li => ({ hook: li.dataset.hook || '', label: (li.querySelector('span') || {}).textContent || '', value: (li.querySelector('b') || {}).textContent || '' }));")
        own = [x for x in sched if x["hook"] == "schedule-first"]
        check("its Schedule says No harvest and the frost's day, in place of a first and a last harvest day after its bed is free (#153)",
              len(own) == 1 and own[0]["label"] == "No harvest" and own[0]["value"] == "frost " + nh["frost"] and not any(x["label"] in ("First harvest", "Days to harvest", "Last harvest") or nh["first"] in x["value"] for x in sched), {"schedule": sched, **nh})
        js(page, "LRFCard.turn(true); A.select(null); A.select({ type: 'planting', id: arg }); LRFTimelineCard.more(); return null;", nh["id"])
        settle(page)
        bar = js(page, "const el = [...document.querySelectorAll('[data-hook=\"gc-cell\"]')].find(c => c.querySelector('small').textContent === 'First picking'); return el ? el.querySelector('b').textContent : null;")
        check("its card says it is picked on no day (#153)", bar == "None" and nh["first"] not in bar, {"pick": bar, **nh})
        js(page, "A.select(null); LRFCard.turn(arg); A.setView('timeline'); return null;", was_on)
        settle(page)
        js(page, "const b = document.querySelector('.np-tl-bar[data-planting=\"' + arg + '\"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); return null;", nh["id"])
        settle(page)
        tl = js(page, """const b = document.querySelector('.np-tl-bar[data-planting="' + arg + '"]'); if (!b) return null;
          const r = b.getBoundingClientRect(), part = c => { const i = b.querySelector('.' + c); if (!i) return null; const q = i.getBoundingClientRect(); return { left: q.left, right: q.right }; };
          const y = Math.round(r.top + r.height / 2), x = Math.round(r.right + 3), hit = document.elementFromPoint(x, y);
          return { left: r.left, right: r.right, grow: part('ph-grow'), pick: part('ph-pick'), title: b.title, past: !!hit && hit.closest('.np-tl-bar') === b, x, inView: x < innerWidth };""", nh["id"])
        check("on the Timeline its growing tint ends with its bar, and the bar takes no click past the day its bed is free (#153)",
              tl and tl["grow"] and tl["inView"] and tl["grow"]["right"] <= tl["right"] + 0.5 and not tl["past"] and not tl["pick"] and "no harvest" in tl["title"], tl)
        grown = js(page, "const lane = document.querySelector('.np-tl-bar[data-planting=\"' + arg + '\"]').closest('.np-tl-lane').getBoundingClientRect(), p = S.engine.planting(arg), r = S.engine.calc(p); return lane.left + (E.dayDiff(r.last, new Date(A.planYear(), 0, 1)) + 1) * LRFTimeline.scale();", nh["id"])
        check("and it grows to the frost's day, the last it is drawn (#153)", tl and tl["grow"] and abs(tl["right"] - grown) <= 0.6, [tl, grown])
        js(page, "A.undo(); return null;")
        settle(page)
        check("Undo gives back the plan exactly (#153)", snap(page)["plan"] == before["plan"])

    # ── on a phone ──
    phone = browser.new_context(viewport={"width": 390, "height": 844}); phone.add_init_script(LATE_STAY); phone.add_init_script(FAKE); phone.add_init_script(SIDE_PANEL); pp = phone.new_page()
    pp.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    pp.goto(url); pp.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    if backup and pp.evaluate("LRFApp.isSample()"):
        pp.set_input_files("#importFile", backup)
        wait_until(pp, "!!document.querySelector('dialog[open] .btn.primary') || (S.plan.plantings.length > 600 && !A.isSample())", timeout=60000)
        if pp.locator("dialog[open] .btn.primary").count():
            pp.locator("dialog[open] .btn.primary").click()
        pp.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample() && (LRFApp.storage() === 'memory' || (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved')", timeout=60000)
    settle(pp)
    ph = pp.evaluate("""() => { const W = document.documentElement.clientWidth, wide = [...document.querySelectorAll('#swWrap *')].filter(el => el.getClientRects().length && el.getBoundingClientRect().right > W + 1).length;
      const up = document.querySelector('[data-hook="tasks-upcoming"]'), flags = [...document.querySelectorAll('.tk-flag')].map(f => [f.getBoundingClientRect().height, parseFloat(getComputedStyle(f).lineHeight) || 17]);
      return { phone: document.body.classList.contains('phone'), wide, up: !!up && up.getClientRects().length > 0, flags, more: !!document.querySelector('[data-hook="tasks-more"]') }; }""")
    check("on a phone, Tasks has Upcoming weeks and \"⋯\", and nothing runs off the side", ph["phone"] and ph["up"] and ph["more"] and ph["wide"] == 0, ph)
    check("on a phone, every flag is one line", all(h <= lh * 1.5 + 1 for h, lh in ph["flags"]), ph["flags"])
    pp.screenshot(path=str(shots / "phone.png"), full_page=True)
    phone.close()

    # ── #679: partial grouped jobs show only unfinished counts, beds, notes and Map targets (plus multi-open-bed selector) ──
    pctx = browser.new_context(viewport={"width": WIDTH, "height": 1000})
    pctx.add_init_script(LATE_STAY); pctx.add_init_script(FAKE)
    pctx.add_init_script(SIDE_PANEL)
    pp679 = pctx.new_page()
    pp679.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    pp679.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    pp679.goto(url)
    pp679.wait_for_function("() => window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
    if backup and pp679.evaluate("LRFApp.isSample()"):
        pp679.set_input_files("#importFile", backup)
        wait_until(pp679, "!!document.querySelector('dialog[open] .btn.primary') || (S.plan.plantings.length > 600 && !A.isSample())", timeout=60000)
        if pp679.locator("dialog[open] .btn.primary").count():
            pp679.locator("dialog[open] .btn.primary").click()
        pp679.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample() && (LRFApp.storage() === 'memory' || (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved')", timeout=60000)
    js(pp679, "A.setView('sow'); V.showWeek(A.today()); return null;")
    settle(pp679)

    p679 = js(pp679, """const placeOf = m => `${m.r.g.name}${/\\d$/.test(m.r.g.name) ? ':' : ''} ${m.r.b.bed}`;
      const plantLines = V.jobs().filter(l => l.section === 'plant' && l.state === 'open' && l.members.length === 2 && l.members[0].r.b.id !== l.members[1].r.b.id && l.date <= now);
      const pl = plantLines.find(l => l.members.some(m => m.p.id === 'p0148') && l.members.some(m => m.p.id === 'p0155')) || plantLines[0];
      const potLines = V.jobs().filter(l => l.section === 'potup' && l.state === 'open' && l.members.length === 2 && l.members[0].r.b.id !== l.members[1].r.b.id && l.date <= now);
      const po = potLines.find(l => l.members.some(m => m.p.id === 'p0092') && l.members.some(m => m.p.id === 'p0093')) || potLines[0];
      const packPlant = l => {
        const ms = [...l.members].sort((a, b) => placeOf(a).localeCompare(placeOf(b), undefined, { numeric: true }));
        return { key: l.key, date: l.date, totalPlants: l.plants, a: { id: ms[0].p.id, bedId: ms[0].r.b.id, place: placeOf(ms[0]), bed: String(ms[0].r.b.bed), plants: ms[0].r.plants }, b: { id: ms[1].p.id, bedId: ms[1].r.b.id, place: placeOf(ms[1]), bed: String(ms[1].r.b.bed), plants: ms[1].r.plants } };
      };
      const packPot = l => {
        const ms = [...l.members].sort((a, b) => placeOf(a).localeCompare(placeOf(b), undefined, { numeric: true }));
        return { key: l.key, date: l.date, totalPots: l.pots, a: { id: ms[0].p.id, place: placeOf(ms[0]), pots: ms[0].r.sowing.potUpCells }, b: { id: ms[1].p.id, place: placeOf(ms[1]), pots: ms[1].r.sowing.potUpCells } };
      };
      return { pl: pl ? packPlant(pl) : null, po: po ? packPot(po) : null };""")
    check("#679: the plan has a 2-location grouped planting-out job and a 2-location grouped pot-up job", bool(p679["pl"]) and bool(p679["po"]), p679)

    if p679["pl"]:
        pl = p679["pl"]
        before679 = snap(pp679)
        js(pp679, "V.showWeek(now); return null;")
        settle(pp679)
        for _ in range(pp679.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').count()):
            pp679.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').first.click()
            settle(pp679)
        sel_row = f'#swWrap .tk-row[data-line={json.dumps(pl["key"])}]'
        pp679.locator(f"{sel_row} .tk-words").click()
        settle(pp679)
        pick_info = js(pp679, """const r = row(arg.key);
          const s = r && r.querySelector('[data-hook="tasks-map-pick"]');
          return { hasPick: !!s, opts: s ? [...s.options].map(o => [o.value, o.textContent]) : [], val: s ? s.value : null };""", pl)
        check("#679: expanded multi-bed row offers a location selector beside Show on the map",
              pick_info["hasPick"] and [o[0] for o in pick_info["opts"]] == [pl["a"]["id"], pl["b"]["id"]], pick_info)
        pp679.locator(f'{sel_row} [data-hook="tasks-map-pick"]').select_option(pl["b"]["id"])
        settle(pp679)
        pp679.locator(f"{sel_row} [data-act='map']").click()
        settle(pp679)
        chosen_map = js(pp679, "return { view: S.view, sel: S.sel };")
        check("#679: choosing the second open location opens that planting on the Map",
              chosen_map["view"] == "map" and chosen_map["sel"] and chosen_map["sel"]["type"] == "planting" and chosen_map["sel"]["id"] == pl["b"]["id"],
              chosen_map)

        # Give grouped row a note, then record only the first location
        js(pp679, "A.setView('sow'); V.showWeek(now); return null;")
        settle(pp679)
        for _ in range(pp679.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').count()):
            pp679.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').first.click()
            settle(pp679)
        pp679.locator(f"{sel_row} .tk-words").click()
        settle(pp679)
        note_box = pp679.locator(f"{sel_row} .tk-note")
        note_box.fill("Inspect both towers")
        note_box.dispatch_event("change")
        settle(pp679)
        both_notes = js(pp679, "return [W.noteOf(S.engine.planting(arg.a.id), 'field'), W.noteOf(S.engine.planting(arg.b.id), 'field')];", pl)
        check("#679: setting a note while both locations are open stores it on both plantings",
              both_notes == ["Inspect both towers", "Inspect both towers"], both_notes)

        js(pp679, "A.recordWork([{ id: arg.a.id, kind: 'field' }], { date: arg.date, follow: true }); return null;", pl)
        settle(pp679)
        part_state = js(pp679, """const r = row(arg.key);
          const sub = r ? (r.querySelector('.tk-sub') || {}).textContent || '' : '';
          const line = V.jobs().find(l => l.key === arg.key);
          const planted = LRFFieldSheet.lines(arg.date).filter(l => /plant$/i.test(l.did)), beds = planted.flatMap(l => l.beds.map(b => b.id));
          const bJobs = planted.filter(l => l.beds.some(b => b.id === arg.b.bedId)).map(l => `${l.n} ${l.unit}`);
          return {
            state: r && r.dataset.state,
            sub,
            members: line ? line.members.map(m => m.p.id) : [],
            open: line ? line.open.map(m => m.p.id) : [],
            plants: line ? line.plants : null,
            hasAInCrew: beds.includes(arg.a.bedId),
            hasBInCrew: beds.includes(arg.b.bedId),
            bCrewText: JSON.stringify(bJobs),
          };""", pl)
        want_n = f"{pl['b']['plants']:,}"
        full_n = f"{pl['totalPlants']:,}"
        check("#679: after recording only the first location, Tasks and the field sheet show only remaining count and open location while keeping both in history",
              part_state["state"] == "part"
              and part_state["plants"] == pl["b"]["plants"]
              and len(part_state["members"]) == 2
              and part_state["open"] == [pl["b"]["id"]]
              and f"{want_n} plant" in part_state["sub"]
              and f"{full_n} plant" not in part_state["sub"]
              and pl["b"]["place"] in part_state["sub"]
              and pl["a"]["place"] not in part_state["sub"]
              and "1 of 2 recorded" in part_state["sub"]
              and not part_state["hasAInCrew"]
              and part_state["hasBInCrew"]
              and f"{want_n} plant" in part_state["bCrewText"],
              part_state)

        # Expand remaining row: single open location (no picker), edit note -> leaves completed member intact, Map opens remaining member
        if not pp679.locator(f"{sel_row}.open").count():
            pp679.locator(f"{sel_row} .tk-words").click()
            settle(pp679)
        single_open = js(pp679, "const r = row(arg.key); return { hasPick: !!r.querySelector('[data-hook=\"tasks-map-pick\"]'), val: (r.querySelector('.tk-note') || {}).value };", pl)
        check("#679: with one location left, expanded row omits the multi-bed selector and displays the remaining member's note",
              not single_open["hasPick"] and single_open["val"] == "Inspect both towers", single_open)
        note_box = pp679.locator(f"{sel_row} .tk-note")
        note_box.fill("Check Tower 2 only")
        note_box.dispatch_event("change")
        settle(pp679)
        after_edit = js(pp679, "return { a: W.noteOf(S.engine.planting(arg.a.id), 'field'), b: W.noteOf(S.engine.planting(arg.b.id), 'field'), aDone: S.engine.planting(arg.a.id).done && S.engine.planting(arg.a.id).done.field };", pl)
        check("#679: editing the remaining row's note writes only the unfinished planting and leaves the completed planting's note intact",
              after_edit["a"] == "Inspect both towers" and after_edit["b"] == "Check Tower 2 only" and after_edit["aDone"] == pl["date"], after_edit)

        pp679.locator(f"{sel_row} [data-act='map']").click()
        settle(pp679)
        map_part = js(pp679, "return { view: S.view, sel: S.sel };")
        check("#679: Show on the map from a partial row selects the unfinished planting, not the finished one",
              map_part["view"] == "map" and map_part["sel"] and map_part["sel"]["id"] == pl["b"]["id"], map_part)

        # Reload persistence (when storage is persistent, e.g. IndexedDB)
        if js(pp679, "return A.storage() !== 'memory';"):
            pp679.wait_for_function("() => (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved'", timeout=10000)
            pp679.reload()
            pp679.wait_for_function("() => window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
            settle(pp679)
            reloaded = js(pp679, "return { a: W.noteOf(S.engine.planting(arg.a.id), 'field'), b: W.noteOf(S.engine.planting(arg.b.id), 'field'), aDone: S.engine.planting(arg.a.id).done && S.engine.planting(arg.a.id).done.field };", pl)
            check("#679: completed and remaining notes survive reload intact",
                  reloaded["a"] == "Inspect both towers" and reloaded["b"] == "Check Tower 2 only" and reloaded["aDone"] == pl["date"], reloaded)

        # Clear remaining note and verify completed note stays, then Undo note clear without undoing completion
        js(pp679, "A.setView('sow'); V.showWeek(now); return null;")
        settle(pp679)
        for _ in range(pp679.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').count()):
            pp679.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').first.click()
            settle(pp679)
        pp679.locator(f"{sel_row} .tk-words").click()
        settle(pp679)
        note_box = pp679.locator(f"{sel_row} .tk-note")
        note_box.fill("")
        note_box.dispatch_event("change")
        settle(pp679)
        cleared = js(pp679, "return { a: W.noteOf(S.engine.planting(arg.a.id), 'field'), b: W.noteOf(S.engine.planting(arg.b.id), 'field'), aDone: S.engine.planting(arg.a.id).done && S.engine.planting(arg.a.id).done.field };", pl)
        check("#679: clearing the remaining note leaves the completed planting's note intact",
              cleared["a"] == "Inspect both towers" and cleared["b"] == "" and cleared["aDone"] == pl["date"], cleared)
        js(pp679, "A.undo(); return null;")
        settle(pp679)
        undone_note = js(pp679, "return { a: W.noteOf(S.engine.planting(arg.a.id), 'field'), b: W.noteOf(S.engine.planting(arg.b.id), 'field'), aDone: S.engine.planting(arg.a.id).done && S.engine.planting(arg.a.id).done.field };", pl)
        check("#679: Undo restores the remaining note without undoing the completed planting",
              undone_note["a"] == "Inspect both towers" and undone_note["b"] == "Check Tower 2 only" and undone_note["aDone"] == pl["date"], undone_note)

        # Fresh context for Undo of completion, opposite order with distinct prior notes, skipped member, and Nursery pot-up
        pctx2 = browser.new_context(viewport={"width": WIDTH, "height": 1000})
        pctx2.add_init_script(LATE_STAY); pctx2.add_init_script(FAKE)
        pctx2.add_init_script(SIDE_PANEL)
        pp2 = pctx2.new_page()
        pp2.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        pp2.goto(url)
        pp2.wait_for_function("() => window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
        if backup and pp2.evaluate("LRFApp.isSample()"):
            pp2.set_input_files("#importFile", backup)
            wait_until(pp2, "!!document.querySelector('dialog[open] .btn.primary') || (S.plan.plantings.length > 600 && !A.isSample())", timeout=60000)
            if pp2.locator("dialog[open] .btn.primary").count():
                pp2.locator("dialog[open] .btn.primary").click()
            pp2.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample() && (LRFApp.storage() === 'memory' || (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved')", timeout=60000)
        js(pp2, "A.setView('sow'); V.showWeek(now); return null;")
        settle(pp2)
        base2 = snap(pp2)
        for _ in range(pp2.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').count()):
            pp2.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').first.click()
            settle(pp2)

        # Opposite order + distinct prior notes
        js(pp2, "A.noteWork([{ id: arg.a.id, kind: 'field' }], 'Prior A'); A.noteWork([{ id: arg.b.id, kind: 'field' }], 'Prior B'); A.recordWork([{ id: arg.b.id, kind: 'field' }], { date: arg.date, follow: true }); return null;", pl)
        settle(pp2)
        sel_row2 = f'#swWrap .tk-row[data-line={json.dumps(pl["key"])}]'
        pp2.locator(f"{sel_row2} .tk-words").click()
        settle(pp2)
        opp = js(pp2, "const r = row(arg.key); return { sub: (r.querySelector('.tk-sub') || {}).textContent || '', val: (r.querySelector('.tk-note') || {}).value };", pl)
        nb2 = pp2.locator(f"{sel_row2} .tk-note")
        nb2.fill("Updated A only")
        nb2.dispatch_event("change")
        settle(pp2)
        opp_after = js(pp2, "return { a: W.noteOf(S.engine.planting(arg.a.id), 'field'), b: W.noteOf(S.engine.planting(arg.b.id), 'field') };", pl)
        pp2.locator(f"{sel_row2} [data-act='map']").click()
        settle(pp2)
        opp_map = js(pp2, "return S.sel && S.sel.id;")
        want_a_n = f"{pl['a']['plants']:,}"
        check("#679: opposite completion order with distinct prior notes shows, edits and opens only the unfinished planting",
              f"{want_a_n} plant" in opp["sub"] and pl["a"]["place"] in opp["sub"] and "Prior A" in opp["sub"] and opp["val"] == "Prior A"
              and opp_after["a"] == "Updated A only" and opp_after["b"] == "Prior B" and opp_map == pl["a"]["id"],
              {"opp": opp, "opp_after": opp_after, "opp_map": opp_map})
        # Undo note edit, then Undo completion -> restores both locations and total plants
        js(pp2, "A.undo(); A.undo(); A.setView('sow'); V.showWeek(now); return null;")
        settle(pp2)
        restored_pl = js(pp2, "const l = V.jobs().find(x => x.key === arg.key); return l ? { state: l.state, plants: l.plants, open: l.open.map(m => m.p.id) } : null;", pl)
        check("#679: Undo of completion restores both locations and full plant count",
              restored_pl and restored_pl["state"] == "open" and restored_pl["plants"] == pl["totalPlants"] and len(restored_pl["open"]) == 2,
              restored_pl)
        for _ in range(2):
            js(pp2, "A.undo(); return null;")
        settle(pp2)
        check("#679: undoing opposite-order steps restores clean plan", snap(pp2)["plan"] == base2["plan"])

        # Skipped member
        js(pp2, "A.noteWork([{ id: arg.a.id, kind: 'field' }, { id: arg.b.id, kind: 'field' }], 'Inspect both towers'); A.skipWork([{ id: arg.a.id, kind: 'field' }], arg.date); return null;", pl)
        settle(pp2)
        for _ in range(pp2.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').count()):
            pp2.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').first.click()
            settle(pp2)
        pp2.locator(f"{sel_row2} .tk-words").click()
        settle(pp2)
        sk_sub = js(pp2, "const r = row(arg.key); return (r.querySelector('.tk-sub') || {}).textContent || '';", pl)
        nb_sk = pp2.locator(f"{sel_row2} .tk-note")
        nb_sk.fill("Active bed only")
        nb_sk.dispatch_event("change")
        settle(pp2)
        sk_notes = js(pp2, "return { a: W.noteOf(S.engine.planting(arg.a.id), 'field'), b: W.noteOf(S.engine.planting(arg.b.id), 'field') };", pl)
        pp2.locator(f"{sel_row2} [data-act='map']").click()
        settle(pp2)
        sk_map = js(pp2, "return S.sel && S.sel.id;")
        check("#679: skipped member leaves only unfinished count, open location, '1 of 2 skipped', remaining-only note edit and open Map target",
              f"{want_n} plant" in sk_sub and pl["b"]["place"] in sk_sub and pl["a"]["place"] not in sk_sub and "1 of 2 skipped" in sk_sub
              and sk_notes["a"] == "Inspect both towers" and sk_notes["b"] == "Active bed only" and sk_map == pl["b"]["id"],
              {"sk_sub": sk_sub, "sk_notes": sk_notes, "sk_map": sk_map})
        for _ in range(3):
            js(pp2, "A.undo(); return null;")
        settle(pp2)

        # Issue baseline: grouped Pot up on BOTH Tasks and Nursery Week
        if p679["po"]:
            po = p679["po"]
            js(pp2, "A.recordWork([{ id: arg.a.id, kind: 'potup' }], { date: arg.date, follow: true }); A.setView('sow'); V.showWeek(now); return null;", po)
            settle(pp2)
            for _ in range(pp2.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').count()):
                pp2.locator('#swWrap [data-hook="tasks-late"][aria-expanded="false"]').first.click()
                settle(pp2)
            tk_pot = js(pp2, "const r = row(arg.key); return r ? (r.querySelector('.tk-sub') || {}).textContent || '' : '';", po)
            js(pp2, "LRFTraysView.open('week'); V.showWeek(now); return null;")
            settle(pp2)
            nu_pot = js(pp2, """const r = [...document.querySelectorAll('[data-hook="nursery-job"]')].find(x => x.dataset.line === arg.key), g = r && r.closest('[data-hook="nursery-group"]'), at = g ? [...g.querySelectorAll('[data-hook="nursery-job"]')].indexOf(r) : 0, to = g ? g.querySelectorAll('.np-group-to p') : []; return r ? r.textContent + ' | ' + (to[at] || to[0]).textContent : '';""", po)
            pp2.locator(f'[data-hook="nursery-job"][data-line={json.dumps(po["key"])}] p button').click()
            settle(pp2)
            pp2.click("[data-hook='nursery-panel'] .np-key:text-is('Show on the Map')")
            settle(pp2)
            nu_map = js(pp2, "return S.sel && S.sel.id;")
            want_pots = f"{po['b']['pots']:,} pot"
            full_pots = f"{po['totalPots']:,} pot"
            check("#679: partial grouped Pot up shows only remaining pots and open bed on both Tasks and Nursery Week, and Map selects the unfinished bed",
                  want_pots in tk_pot and full_pots not in tk_pot and po["b"]["place"] in tk_pot and po["a"]["place"] not in tk_pot and "1 of 2 recorded" in tk_pot
                  and want_pots in nu_pot and full_pots not in nu_pot and po["b"]["place"] in nu_pot and po["a"]["place"] not in nu_pot and "1 of 2 recorded" in nu_pot
                  and nu_map == po["b"]["id"],
                  {"tk_pot": tk_pot, "nu_pot": nu_pot, "nu_map": nu_map, "po": po})
            js(pp2, "A.undo(); return null;")
            settle(pp2)

            # API reviewer finding: finished pot-up line with one member recorded and the other passed (closed by later work) keeps full pots and both beds
            js(pp2, """A.recordWork([{ id: arg.a.id, kind: 'potup' }], { date: arg.date, follow: true });
              A.recordWork([{ id: arg.b.id, kind: 'harden' }], { date: now, follow: true });
              A.setView('sow');
              V.showWeek(arg.date);
              return null;""", po)
            settle(pp2)
            po_pass = js(pp2, """const l = V.jobs().find(x => x.key === arg.key);
              const r = row(arg.key);
              const sub = r ? (r.querySelector('.tk-sub') || {}).textContent || '' : '';
              const hand = l ? V.handling(l) : '';
              const beds = l ? [...new Set(l.members.map(m => String(m.r.b.bed)))].sort((x, y) => x.localeCompare(y, undefined, { numeric: true })) : [];
              const gName = l && l.members[0] && l.members[0].r.g ? l.members[0].r.g.name : '';
              return {
                state: l && l.state,
                passed: l && l.passed,
                pots: l && l.pots,
                memberStates: l ? l.members.map(m => ({ id: m.p.id, done: !!m.st.done, passed: !!m.st.passed, skipped: !!m.st.skipped })) : [],
                bothPlace: `${gName}${/\\d$/.test(gName) ? ':' : ''} ${beds.join(', ')}`,
                sub,
                hand,
              };""", po)
            a_pots = f"{po['a']['pots']:,} pot"
            check("#679 finished job: pot up with one member recorded and one passed by later work shows full pots and both beds on Tasks and handling",
                  po_pass["state"] == "done"
                  and not po_pass["passed"]
                  and po_pass["pots"] == po["totalPots"]
                  and sum(1 for m in po_pass["memberStates"] if m["done"]) == 1
                  and sum(1 for m in po_pass["memberStates"] if m["passed"] and not m["skipped"]) == 1
                  and full_pots in po_pass["sub"]
                  and a_pots not in po_pass["sub"]
                  and po_pass["bothPlace"] in po_pass["sub"]
                  and full_pots in po_pass["hand"]
                  and a_pots not in po_pass["hand"],
                  {"po_pass": po_pass, "full_pots": full_pots, "a_pots": a_pots})
            js(pp2, "A.undo(); A.undo(); return null;")
            settle(pp2)

            # One member passed + one skipped: skipped row keeps full pots and both beds
            js(pp2, """A.recordWork([{ id: arg.a.id, kind: 'harden' }], { date: now, follow: true });
              A.skipWork([{ id: arg.b.id, kind: 'potup' }], arg.date);
              A.setView('sow');
              V.showWeek(arg.date);
              return null;""", po)
            settle(pp2)
            po_pass_skip = js(pp2, """const l = V.jobs().find(x => x.key === arg.key);
              const r = row(arg.key);
              const sub = r ? (r.querySelector('.tk-sub') || {}).textContent || '' : '';
              return {
                state: l && l.state,
                skipped: l && l.skipped,
                pots: l && l.pots,
                sub,
              };""", po)
            check("#679 finished job: skipped pot-up row with one member passed and one skipped shows full pots and both beds",
                  po_pass_skip["state"] == "done"
                  and bool(po_pass_skip["skipped"])
                  and po_pass_skip["pots"] == po["totalPots"]
                  and full_pots in po_pass_skip["sub"]
                  and po_pass["bothPlace"] in po_pass_skip["sub"],
                  {"po_pass_skip": po_pass_skip, "bothPlace": po_pass["bothPlace"], "full_pots": full_pots})
            js(pp2, "A.undo(); A.undo(); return null;")
            settle(pp2)

        # Round-1 T3 review: finished job row must check the job step's done record (m.st.done), not the sowing's (m.s.done)
        done_meta = js(pp2, """const pa = S.engine.planting(arg.a.id);
          const pb = S.engine.planting(arg.b.id);
          const sa = pa && SL.sowing(S.engine, pa);
          const ra = pa && S.engine.calc(pa);
          const l = V.jobs().find(x => x.key === arg.key);
          const gName = l && l.garden ? l.garden.name : '';
          const beds = [arg.a.bed, arg.b.bed].sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
          return {
            sowDate: sa && E.validDate(sa.planned) ? E.d2s(sa.planned) : null,
            unit: ra && ra.tw ? 'tower' : 'bed',
            bothPlace: `${gName}${/\\d$/.test(gName) ? ':' : ''} ${beds.join(', ')}`,
          };""", pl)
        check("#679 finished job: grouped planting-out line carries a planned sowing date for mixed-sowing checks",
              bool(done_meta and done_meta["sowDate"]), done_meta)
        if done_meta and done_meta["sowDate"]:
            # Case 1 (regression from main): Tower 1 sowing ticked, Tower 2 sowing never ticked (closed by later work), both planted out
            js(pp2, """A.recordSowing(arg.pl.a.id, { date: arg.meta.sowDate });
              A.recordWork([{ id: arg.pl.a.id, kind: 'field' }, { id: arg.pl.b.id, kind: 'field' }], { date: arg.pl.date, follow: true });
              A.setView('sow');
              V.showWeek(arg.pl.date);
              return null;""", {"pl": pl, "meta": done_meta})
            settle(pp2)
            done_both_job = js(pp2, """const l = V.jobs().find(x => x.key === arg.pl.key);
              const r = row(arg.pl.key);
              const sub = r ? (r.querySelector('.tk-sub') || {}).textContent || '' : '';
              const hand = l ? V.handling(l) : '';
              return {
                state: l && l.state,
                plants: l && l.plants,
                sowDone: l ? l.members.map(m => Boolean(m.s && m.s.done)) : [],
                sub,
                hand,
              };""", {"pl": pl})
            u = done_meta["unit"]
            both_place = done_meta["bothPlace"]
            check("#679 finished job: both locations planted with only one sowing ticked shows full plants, 2 locations, and both beds on Tasks and handling",
                  done_both_job["state"] == "done"
                  and done_both_job["plants"] == pl["totalPlants"]
                  and done_both_job["sowDone"].count(True) == 1
                  and f"{full_n} plant" in done_both_job["sub"]
                  and f"2 {u}s" in done_both_job["sub"]
                  and f"1 {u}" not in done_both_job["sub"]
                  and both_place in done_both_job["sub"]
                  and f"{full_n} plant" in done_both_job["hand"]
                  and f"2 {u}s" in done_both_job["hand"]
                  and f"1 {u}" not in done_both_job["hand"],
                  {"done_both_job": done_both_job, "both_place": both_place, "unit": u})
            js(pp2, "A.undo(); A.undo(); return null;")
            settle(pp2)
            check("#679 finished job: undoing partly-ticked-sowing finished job restores clean plan", snap(pp2)["plan"] == base2["plan"])

            # Case 2 (other way round): both sowings ticked, Tower 1 planted out, Tower 2 plant-out skipped
            js(pp2, """A.recordWork([{ id: arg.pl.a.id, kind: 'sow' }, { id: arg.pl.b.id, kind: 'sow' }], { date: arg.meta.sowDate, follow: true });
              A.recordWork([{ id: arg.pl.a.id, kind: 'field' }], { date: arg.pl.date, follow: true });
              A.skipWork([{ id: arg.pl.b.id, kind: 'field' }], arg.pl.date);
              A.setView('sow');
              V.showWeek(arg.pl.date);
              return null;""", {"pl": pl, "meta": done_meta})
            settle(pp2)
            done_skip_job = js(pp2, """const l = V.jobs().find(x => x.key === arg.pl.key);
              const r = row(arg.pl.key);
              const sub = r ? (r.querySelector('.tk-sub') || {}).textContent || '' : '';
              const hand = l ? V.handling(l) : '';
              return {
                state: l && l.state,
                plants: l && l.plants,
                sowDone: l ? l.members.map(m => Boolean(m.s && m.s.done)) : [],
                stepDone: l ? l.members.map(m => Boolean(m.st && m.st.done)) : [],
                sub,
                hand,
              };""", {"pl": pl})
            check("#679 finished job: both sowings ticked with one location planted and one skipped shows only recorded plants, 1 location, and recorded bed on Tasks and handling",
                  done_skip_job["state"] == "done"
                  and done_skip_job["plants"] == pl["a"]["plants"]
                  and done_skip_job["sowDone"] == [True, True]
                  and done_skip_job["stepDone"].count(True) == 1
                  and f"{want_a_n} plant" in done_skip_job["sub"]
                  and f"1 {u}" in done_skip_job["sub"]
                  and f"2 {u}s" not in done_skip_job["sub"]
                  and pl["a"]["place"] in done_skip_job["sub"]
                  and both_place not in done_skip_job["sub"]
                  and pl["b"]["place"] not in done_skip_job["sub"]
                  and f"{want_a_n} plant" in done_skip_job["hand"]
                  and f"1 {u}" in done_skip_job["hand"]
                  and f"2 {u}s" not in done_skip_job["hand"],
                  {"done_skip_job": done_skip_job, "both_place": both_place, "unit": u})
            js(pp2, "A.undo(); A.undo(); A.undo(); return null;")
            settle(pp2)
            check("#679 finished job: undoing partly-skipped finished job restores clean plan", snap(pp2)["plan"] == base2["plan"])
        pctx2.close()
    pctx.close()

    # a finger on a phone: a tap high on the key is where a line growing under the days would move the key away before the press lands
    tctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True); tctx.add_init_script(LATE_STAY); tctx.add_init_script(FAKE); touch = tctx.new_page()
    touch.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    touch.goto(url); touch.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    if backup and touch.evaluate("LRFApp.isSample()"):   # the built site opens with no plan of its own
        touch.set_input_files("#importFile", backup)
        wait_until(touch, "!!document.querySelector('dialog[open] .btn.primary') || (S.plan.plantings.length > 600 && !A.isSample())", timeout=60000)
        if touch.locator("dialog[open] .btn.primary").count():
            touch.locator("dialog[open] .btn.primary").click()
        touch.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000)
    js(touch, "V.openPage('trays'); return null;")
    late_all = touch.locator('[data-hook="nursery-late-all"] button')
    try: late_all.first.wait_for(timeout=8000)
    except Exception: pass
    found = late_all.count() > 0
    check("the Nursery on a phone has late jobs to mark, for the check", found)
    if found:
        late_all.first.tap()
        each = touch.locator('[data-hook="tasks-mark-all-each"]'); each.wait_for(); settle(touch)
        steps = js(touch, "return S.undo.length;")
        each.tap(position={"x": 40, "y": 7})   # taken once the sheet has finished rising
        wait_until(touch, "$('tkPop').hidden")
        check("one tap on a phone marks each on its own day", js(touch, "return [S.undo.length, $('tkPop').hidden];") == [steps + 1, True], js(touch, "return [S.undo.length, $('tkPop').hidden];"))
    tctx.close()
    browser.close()

with sync_playwright() as pw:
    try: run(pw)
    except Exception as e: check("the check ran to its end", False, repr(e)[:600])
check("no error on the page", not [e for e in errors if "pageerror" in e], errors[:4])
finish()
