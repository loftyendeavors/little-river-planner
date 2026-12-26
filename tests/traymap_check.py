"""The Nursery's Week page (js/traysview.js, js/sowview.js, js/traymapview.js): its jobs are Tasks' Nursery list, day for day and tick
for tick; beside them the tray of a sowing is drawn, every variety's rows counted as Tasks counts them; a tick on either records the
sowing as Tasks does, with Undo, and asks first when the day is past or a week off; the week is the same on both pages,
and stays through a plan brought in by sync; the keyboard keeps its place; a tray has one number wherever it is said; a light week has no blank;
the sowing report holds every tray once on letter sheets, none overflowing, each with its page number.
usage: python3 -I traymap_check.py <app-dir>          WIDTH=1280 (default) or a wider one; not a phone's width, where the planner is Tasks alone
"""
import datetime
import functools
import http.server
import json
import os
import sys
import threading

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


target = sys.argv[1]
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
WIDTH = int(os.environ.get("WIDTH", "1280"))
failed = []
count = 0


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {json.dumps(detail, default=str)[:600]}", file=sys.stderr)


# a day of the made-up farm on which trays are shared by several varieties, chosen by the plan itself so the farm may change
PICK = """(() => { const all = LRFSowView.figures().list.filter(LRFTrayMap.inTrays), days = LRFTrayMap.days(all);
  const of = d => LRFTrayMap.dayTrays(all.filter(l => l.date === d));
  const shared = days.find(d => of(d).trays.some(t => t.parts.length >= 2) && of(d).trays.length >= 2 && of(d).trays.length <= 4);
  const big = days.find(d => of(d).trays.length >= 7);
  return { days: days.length, shared, big, first: days[0] }; })()"""
DRAWN = """(() => { const host = document.querySelector('[data-hook="tray-map"]'), day = LRFTrayMapView.day(), cur = LRFTrayMapView.tray();
  const lines = LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.date === day), model = LRFTrayMap.dayTrays(lines);
  const t = model.trays[cur];
  const bands = [...host.querySelectorAll('.tm-band')].map(g => ({ key: g.dataset.key, cells: g.querySelectorAll('.tm-cell').length }));
  const rows = [...host.querySelectorAll('.tm-row')].map(r => { const b = r.getBoundingClientRect(); return { key: r.dataset.key || '', top: b.top, bottom: b.bottom, done: r.classList.contains('done'), text: r.textContent }; });
  const perLine = lines.map(l => ({ key: l.key, want: l.batch && Number.isInteger(l.batch.rowsSown) ? l.batch.cells : null, got: model.trays.reduce((n, x) => n + x.parts.filter(p => p.key === l.key).reduce((k, p) => k + p.cells, 0), 0) }));
  return { day, trays: model.trays.length, steps: (host.querySelector('.tm-which span') || {}).textContent || '1 of 1', size: host.querySelector('.tm-size').textContent, want: t.cells, parts: t.parts.map(p => ({ key: p.key, cells: p.cells })), bands, rows, perLine,
    ready: host.querySelector('[data-hook="tray-map-ready"]').textContent, sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth }; })()"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or "/usr/bin/google-chrome", args=["--no-sandbox"])
    errors = []

    def new_page(clock=None):
        context = browser.new_context(viewport={"width": WIDTH, "height": 900})
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        if clock:
            page.clock.set_fixed_time(clock)
        page.goto(url)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        return page

    def open_day(page, day):
        page.evaluate("d => { LRFSowView.place(d, LRFTrays.monday(d)); LRFTrayMapView.open(d); }", day)
        page.wait_for_selector('[data-hook="tray-map"] .tm-tray')
        page.wait_for_timeout(150)

    page = new_page()
    pick = page.evaluate(PICK)
    check("the made-up farm has a day with shared trays and a day with seven or more", bool(pick["shared"]) and bool(pick["big"]), pick)
    # the week's jobs are Tasks' own: the same rows on the same days, on a busy week picked by the plan itself
    page.evaluate("d => { LRFSowView.place(null, LRFTrays.monday(d)); LRFTraysView.open('sow'); }", pick["shared"])
    page.wait_for_selector('[data-hook="tray-map"] .tm-tray')
    LISTED = "host => ({ rows: [...document.querySelectorAll(host + ' .tk-list[data-half=\"nursery\"] .tk-row')].map(r => r.dataset.line + '|' + r.dataset.due + '|' + r.dataset.state), days: [...document.querySelectorAll(host + ' .tk-day em')].map(e => e.textContent), where: LRFSowView.where().week })"
    here = page.evaluate(LISTED, "#trWrap")
    check("the tab's old name opens Week, with the week's jobs", page.evaluate("LRFTraysView.tab()") == "week" and len(here["rows"]) > 0, here)
    page.click('[data-hook="nursery-week-tasks"]')
    page.wait_for_timeout(300)
    there = page.evaluate(LISTED, "#swWrap")
    check("Tasks lists the same nursery jobs, on the same week", page.evaluate("LRFApp.state.view") == "sow" and here["rows"] == there["rows"] and here["where"] == there["where"], [here, there])
    page.click('.tk-day >> nth=2')
    page.click("#bnLineGo")
    page.wait_for_timeout(300)
    check("and the Nursery opens on the day Tasks was on", page.evaluate("LRFApp.state.view === 'trays' && LRFSowView.where().day === LRFTrays.add(LRFSowView.where().week, 2)"), page.evaluate("LRFSowView.where()"))

    open_day(page, pick["shared"])
    d = page.evaluate(DRAWN)
    check("every tray of the day can be stepped through", int(d["steps"].split(" of ")[1]) >= d["trays"] >= 2, d)
    check("the tray's size is its heading", str(d["want"]) + "-cell" in d["size"], d["size"])
    check("every variety's rows are drawn with its own cells", [b["cells"] for b in d["bands"]] == [x["cells"] for x in d["parts"]], [d["bands"], d["parts"]])
    check("every sowing's cells over the day's trays are the cells Tasks counts for it", all(x["want"] is None or x["want"] == x["got"] for x in d["perLine"]), d["perLine"])
    rows = [r for r in d["rows"]]
    check("a row for each variety, none over another", len([r for r in rows if r["key"]]) == len(d["parts"]) and all(rows[i]["top"] >= rows[i - 1]["bottom"] - 0.5 for i in range(1, len(rows))), rows)
    check("what to get ready says trays, mix and seed", all(w in d["ready"] for w in ("Get ready", "Trays", "Potting mix", "Seed")), d["ready"][:200])
    check("the page does not scroll sideways", not d["sideways"])
    # one number for a tray wherever it is said: the row's words, its picture, the tray map and the report
    said = page.evaluate('''() => { const day = LRFTrayMapView.day(), norm = t => t.toLowerCase().replace(/^.*?((?:tray|sheet) \\d+).*$/, '$1'), out = [];
      const days = LRFTrayMap.days(LRFSowView.figures().list), shared = LRFSowView.figures().list.filter(l => l.group && l.groupLines.length > 1 && l.rowsTo <= l.group.tray.rows * (Math.floor(l.rowsFrom / l.group.tray.rows) + 1));
      for (const l of shared) { const at = LRFTrayMap.dayTrays(LRFSowView.figures().list.filter(x => LRFTrayMap.inTrays(x) && x.date === l.date)).trays.find(t => t.parts.some(p => p.key === l.key));
        const row = LRFSowView.handling(l), pic = LRFTrayMapView.lineTrays(l.key);
        out.push([l.key, norm(row), norm(pic.getAttribute('aria-label')), `${at.wool ? 'sheet' : 'tray'} ${at.at}`, at.n]); }
      return out; }''')
    check("a shared tray or sheet has one number: the row's, its picture's and the tray map's", len(said) > 0 and any(x[4] != int(x[3].split()[1]) for x in said) and all(x[1] == x[2] == x[3] for x in said), [x for x in said if not x[1] == x[2] == x[3]][:4])
    page.click('[data-hook="tray-map"] [aria-label="The next tray"]')
    page.wait_for_timeout(200)
    check("the next tray is drawn, and the rows it holds are the ones marked in the list", page.evaluate("""(() => { const keys = [...document.querySelectorAll('.tm-band')].map(b => b.dataset.key).sort(), marked = [...document.querySelectorAll('#trWrap .tk-row.mapped')].map(r => r.dataset.line).sort();
      return keys.length > 0 && JSON.stringify(keys) === JSON.stringify(marked); })()"""))
    open_day(page, pick["shared"])

    # a day a week or more off: a tick asks first and records nothing
    before = page.evaluate("JSON.stringify(LRFApp.state.plan.plantings.map(p => p.done || null))")
    page.click(".tm-row[data-key]")
    page.wait_for_timeout(250)
    check("a tick on a tray a week or more off records nothing and asks first, as on Tasks", page.evaluate("JSON.stringify(LRFApp.state.plan.plantings.map(p => p.done || null))") == before and page.is_visible('[data-hook="tasks-ahead-ask"]'))
    page.click('[data-hook="tasks-ahead-no"]')

    # the report: every tray once, no sheet overflowing, each with its number
    for day in (pick["shared"], pick["big"]):
        n = page.evaluate("d => LRFTrayMapView.prepare(d)", day)
        r = page.evaluate("""(() => { const s = [...document.querySelectorAll('#printSheet .tm-sheet')]; return { sheets: s.length,
          over: s.map(x => x.querySelector('.tm-p-body').scrollHeight - x.querySelector('.tm-p-body').clientHeight), trays: document.querySelectorAll('#printSheet .tm-p-tray').length,
          pages: s.map(x => x.querySelector('.tm-p-right').textContent), ready: !!s[0].querySelector('.tm-p-prep'), sign: s.map(x => !!x.querySelector('.tm-p-sign')), alone: s.some(x => x.querySelector('.tm-p-body').children.length === 1 && x.querySelector('.tm-p-sign')),
          labels: [...document.querySelectorAll('#printSheet .tm-p-labels')].every(l => { const v = [...l.children].map(c => c.getBoundingClientRect()); return v.every((b, i) => i === 0 || b.top >= v[i - 1].bottom - 0.5); }) }; })()""")
        want = page.evaluate("d => LRFTrayMap.dayTrays(LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.date === d)).trays.length", day)
        check(f"the report of {day} holds every tray once", r["trays"] == want and n == r["sheets"], [r["trays"], want])
        check(f"no sheet of {day} overflows, and its labels do not overlap", all(o <= 0 for o in r["over"]) and r["labels"], r["over"])
        check(f"every sheet of {day} says its page, the first says what to get ready, the last is signed and never alone", all(f"Page {i + 1} of {n}" in t for i, t in enumerate(r["pages"])) and r["ready"] and r["sign"][-1] and sum(r["sign"]) == 1 and not r["alone"], r)
    check("a day of seven trays or more runs to a second sheet", page.evaluate("d => LRFTrayMapView.prepare(d)", pick["big"]) >= 2)
    # the button at the head of the page prints what is on screen: each sowing day of the week, or the day picked
    page.evaluate("window.print = () => {}")
    busy = page.evaluate("(() => { const n = new Map(); for (const d of LRFTrayMap.days(LRFSowView.figures().list)) { const m = LRFTrays.monday(d); n.set(m, (n.get(m) || []).concat(d)); } return [...n.values()].find(x => x.length >= 2 && x.length <= 4); })()")
    PAPER = "(() => { const s = [...document.querySelectorAll('#printSheet .tm-sheet')]; return { days: s.filter(x => x.querySelector('.tm-p-prep')).map(x => x.querySelector('.tm-p-sub').textContent), pages: s.map(x => x.querySelector('.tm-p-right').textContent), trays: document.querySelectorAll('#printSheet .tm-p-tray').length }; })()"
    NEED = "days => days.reduce((n, d) => n + LRFTrayMap.dayTrays(LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.date === d)).trays.length, 0)"
    page.evaluate("d => LRFTraysView.openWeek(LRFTrays.monday(d))", busy[0])
    page.wait_for_timeout(300)
    page.click('[data-hook="tray-map-print"]')
    paper = page.evaluate(PAPER)
    check("a week prints each of its sowing days, each starting a sheet, with every tray, numbered as one report", len(paper["days"]) == len(busy) and paper["trays"] == page.evaluate(NEED, busy) and all(f"Page {i + 1} of {len(paper['pages'])}" in t for i, t in enumerate(paper["pages"])), paper)
    page.click(f'#nuDays [data-day="{busy[1]}"]')
    page.wait_for_timeout(300)
    page.click('[data-hook="tray-map-print"]')
    paper = page.evaluate(PAPER)
    check("a day picked prints that day alone", len(paper["days"]) == 1 and paper["trays"] == page.evaluate(NEED, busy[1:2]), paper)
    page.context.close()

    # a light week: no tall blank under its jobs while the tray beside them runs on
    page = new_page()
    blank = page.evaluate('''async () => { const weeks = [...new Set(LRFSowView.figures().list.filter(LRFTrayMap.inTrays).map(l => l.week))].sort(), out = [];
      for (const w of weeks) { LRFTraysView.openWeek(w); await new Promise(r => setTimeout(r, 60));
        const work = document.querySelector('.nw-work'), list = work.querySelector('.tk-list').getBoundingClientRect(), next = document.querySelector('#bnFloor').getBoundingClientRect(), side = work.querySelector('.tm').getBoundingClientRect();
        out.push([w, Math.round(next.top - list.bottom), next.left < side.right && next.right > side.left && next.top < side.bottom && next.bottom > side.top]); }
      return out; }''')
    check("in every week the benches follow the jobs, and never lie over the tray map", len(blank) > 10 and all(gap <= 200 and not over for _, gap, over in blank), [x for x in blank if x[1] > 200 or x[2]][:5])

    # a plan that arrives for the same year, as sync opens it, leaves the week and the day in hand
    ARRIVE = '''async year => { const plan = JSON.parse(JSON.stringify(LRFApp.state.plan)); delete plan.lrfNext; plan.plantings[0].notes = 'changed on another device ' + Math.random();
      if (year) plan.settings.year = year;
      const ok = await LRFApp.importBackup(new File([JSON.stringify(plan)], 'the cloud', { type: 'application/json' }), { exact: true, asked: true, quiet: true, entry: 'cloud' });
      await new Promise(r => setTimeout(r, 400)); const at = LRFSowView.where(); return { ok, day: at.day, week: at.week, view: LRFApp.state.view, bar: (document.querySelector('#nuWeekDate') || {}).textContent || '' }; }'''
    week, usual = page.evaluate("d => { const w = LRFTrays.monday(d), own = LRFTrays.monday(LRFEngine.d2s(LRFApp.state.date)); LRFTraysView.openWeek(w); return [w, own]; }", pick["big"])
    page.wait_for_timeout(200)
    was = page.evaluate("document.querySelector('#nuWeekDate').textContent")
    got = page.evaluate(ARRIVE, None)
    check("a plan brought in by sync leaves Week on the week being worked on", got["ok"] and got["view"] == "trays" and got["week"] == week and got["bar"] == was, [week, was, got])
    page.click(".tk-day >> nth=2")
    page.wait_for_timeout(150)
    day = page.evaluate("LRFSowView.where().day")
    got = page.evaluate(ARRIVE, None)
    check("and on the day", got["day"] == day, [day, got])
    page.evaluate("LRFSowView.open('nursery')")
    page.wait_for_timeout(250)
    page.evaluate(ARRIVE, None)
    page.evaluate("LRFApp.setView('trays')")
    page.wait_for_timeout(250)
    check("one that arrives while Tasks is open leaves the Nursery on Tasks' day too", page.evaluate("LRFSowView.where().day") == day, page.evaluate("LRFSowView.where()"))

    # by keyboard: a row opened, a calendar left, a week stepped, a note left: the place is kept, here and on Tasks
    FOCUS = "(() => { const a = document.activeElement, r = a && a.closest('.tk-row'); return [r ? r.dataset.line : null, (a && a.dataset.act) || (a && a.dataset.note ? 'note' : a ? a.tagName : '')]; })()"
    for host, view in (("#trWrap", "trays"), ("#swWrap", "sow")):
        page.evaluate("([v, w]) => { LRFApp.setView(v); LRFSowView.showWeek(w); }", [view, week])
        page.wait_for_timeout(250)
        line = page.evaluate("h => { const b = document.querySelector(h + ' .tk-list[data-half=\"nursery\"] .tk-words'); b.focus(); return b.closest('.tk-row').dataset.line; }", host)
        page.keyboard.press("Enter")
        page.wait_for_timeout(250)
        opened = page.evaluate(FOCUS)
        page.evaluate("h => document.querySelector(h + ' .tk-note').focus()", host)
        page.keyboard.type("north bench")
        page.keyboard.press("Tab")
        page.wait_for_timeout(250)
        noted = page.evaluate(FOCUS)
        kept = page.evaluate("l => LRFSowView.tasks().find(t => t.key === l).line.members.length > 0 && JSON.stringify(LRFApp.state.plan).includes('north bench')", line)
        page.keyboard.press("Enter")
        page.wait_for_timeout(250)
        asked = page.evaluate("LRFSowView.where().pop")
        page.keyboard.press("Escape")
        page.wait_for_timeout(250)
        left = page.evaluate(FOCUS)
        page.evaluate("h => document.querySelector(h + ' [aria-label=\"Forward one week\"]').focus()", host)
        page.keyboard.press("Enter")
        page.wait_for_timeout(250)
        stepped = page.evaluate("[document.activeElement.getAttribute('aria-label'), LRFSowView.where().week]")
        check(f"by keyboard the place is kept on {view}: a row opened, its note left, the calendar left, a week stepped", opened == [line, "open"] and noted == [line, "delay"] and kept and asked == "delay" and left == [line, "delay"]
              and stepped[0] == "Forward one week" and stepped[1] > week, [line, opened, noted, kept, asked, left, stepped])
    page.context.close()

    # on the day itself: a tick records, the tray shows it, Undo takes it back; a whole tray is one step
    page = new_page(clock=pick["shared"] + "T10:00:00")
    open_day(page, pick["shared"])
    sown = "LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.state === 'done').length"
    check("nothing is sown to begin with", page.evaluate(sown) == 0)
    page.click(".tm-row[data-key]")
    page.wait_for_timeout(1300)
    check("a tick records that sowing, and the answer offers Undo", page.evaluate(sown) == 1 and "Undo" in page.evaluate("document.getElementById('toast').textContent"), page.evaluate("document.getElementById('toast').textContent"))
    check("the tray shows it sown", page.evaluate("document.querySelectorAll('.tm-row.done').length") >= 1)
    page.evaluate("LRFApp.undo()")
    page.wait_for_timeout(250)
    check("Undo takes it back", page.evaluate(sown) == 0 and page.evaluate("document.querySelectorAll('.tm-row.done').length") == 0)
    multi = page.evaluate("""(() => { const day = LRFTrayMapView.day(), t = LRFTrayMap.dayTrays(LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.date === day)).trays; return t.findIndex(x => x.parts.length >= 2); })()""")
    page.evaluate("i => LRFTrayMapView.open(LRFTrayMapView.day(), i)", multi)
    page.wait_for_timeout(150)
    parts = page.evaluate("document.querySelectorAll('.tm-row[data-key]').length")
    undo_before = page.evaluate("LRFApp.state.undo.length")
    page.click("#tmWhole")
    page.wait_for_timeout(450)
    check("Whole tray sown records every variety of the tray as one step", page.evaluate("document.querySelectorAll('.tm-row.done').length") == parts and page.evaluate("LRFApp.state.undo.length") == undo_before + 1, [parts, page.evaluate("document.querySelectorAll('.tm-row.done').length")])
    page.click(".tm-row.done")
    page.wait_for_timeout(350)
    check("a tick on a recorded sowing takes it back", page.evaluate("document.querySelectorAll('.tm-row.done').length") == parts - 1)
    page.evaluate("LRFApp.setView('sow')")
    page.wait_for_timeout(300)
    # the same trays on Tasks: at the right of each tray sowing's row; each opens its own tray
    seen = page.evaluate("""(() => { const day = LRFTrayMapView.day(), all = LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.date === day), model = LRFTrayMap.dayTrays(all);
      const drawn = new Set(model.trays.flatMap(t => t.parts.map(p => p.key)));
      const rows = [...document.querySelectorAll('.tk-row')].filter(r => drawn.has(r.dataset.line) && r.offsetParent !== null);
      return { want: rows.length, got: rows.filter(r => r.querySelector('.tk-trays .tm-mini')).length,
        last: rows.length ? [rows[rows.length - 1].dataset.line, model.trays.findIndex(t => t.parts.some(p => p.key === rows[rows.length - 1].dataset.line))] : null }; })()""")
    check("every tray sowing on Tasks shows its tray", seen["want"] > 0 and seen["got"] == seen["want"], seen)
    page.locator(f'.tk-row[data-line="{seen["last"][0]}"] .tk-trays .tm-mini').dispatch_event("click")
    page.wait_for_timeout(400)
    check("a row's tray opens that tray in the Nursery", page.evaluate("[LRFApp.state.view, LRFTraysView.tab(), LRFTrayMapView.tray()]") == ["trays", "week", seen["last"][1]])
    ink = page.evaluate("""(() => { const pid = LRFSowView.figures().list.find(l => LRFTrayMap.inTrays(l) && l.date === LRFTrayMapView.day() && l.group).members[0].p.id;
      const sheet = document.createElement('div'); sheet.append(LRFSowView.sheet());
      return { sheet: sheet.querySelectorAll('.tm-mini.print').length, pid }; })()""")
    check("the week's printed sheet draws each tray sowing's trays in ink", ink["sheet"] > 0, ink)
    page.evaluate("LRFApp.setView('map')")
    page.wait_for_timeout(300)
    page.evaluate("pid => LRFApp.select({ type: 'planting', id: pid })", ink["pid"])
    page.wait_for_timeout(500)
    page.click('[data-hook="gc-worth"]')   # every figure and step: its sowing stands there
    page.wait_for_timeout(400)
    check("the planting card shows the rows it takes in its tray", page.query_selector('[data-hook="card-trays"] .tm-mini') is not None)
    page.evaluate("LRFApp.select(null)")
    page.evaluate("LRFApp.setView('sow')")
    page.wait_for_timeout(300)
    link = page.query_selector('[data-hook="tasks-tray-map"]')
    check("Tasks' Nursery list has a way in", link is not None)
    if link:
        link.click()
        page.wait_for_selector('[data-hook="tray-map"]')
        check("it opens the Nursery on Week", page.evaluate("LRFApp.state.view") == "trays" and page.evaluate("LRFTraysView.tab()") == "week")
    page.context.close()

    # late work: folded to one line until it is opened, and a tick on it asks which day it was done
    later = (datetime.date.fromisoformat(pick["shared"]) + datetime.timedelta(days=3)).isoformat()
    page = new_page(clock=later + "T10:00:00")
    page.evaluate("LRFApp.setView('trays')")
    page.evaluate("d => LRFTraysView.openWeek(LRFTrays.monday(d))", later)
    page.wait_for_timeout(300)
    page.click('#trWrap [data-hook="tasks-late"]')
    page.wait_for_timeout(250)
    page.click('#trWrap [data-hook="tasks-late-rows"] .tk-tick')
    page.wait_for_timeout(250)
    check("a tick on late work records nothing until its day is said", page.evaluate(sown) == 0 and page.evaluate("LRFSowView.where().pop") == "done")
    page.click('[data-hook="tasks-quick"]')
    page.wait_for_timeout(1300)
    check("the day said, it is recorded", page.evaluate("LRFApp.state.undo.length") == 1)
    page.context.close()

    # #676: ticking one variety done inside a shared plug-tray or rockwool-sheet group updates remaining trays, sheets, mix,
    # varieties, and the shared-tray banner identically on Tasks and Nursery
    page = new_page()
    partial = page.evaluate("""(() => {
      const all = LRFSowView.figures().list.filter(LRFTrayMap.inTrays);
      const seen = new Set(), groups = [];
      for (const l of all) {
        if (!l.group || seen.has(l.group.id)) continue;
        seen.add(l.group.id);
        groups.push({ day: l.date, g: l.group, lines: l.groupLines });
      }
      const plugG = groups.find(x => x.g.medium !== 'rockwool' && x.lines.length >= 2 && LRFTrayMap.groupTrays(x.g, x.lines.slice(1)) < x.g.trays);
      const woolG = groups.find(x => x.g.medium === 'rockwool' && x.g.trays >= 2 && x.lines.filter(l => l.rowsTo <= x.g.tray.rows).length >= 2 && x.lines.filter(l => l.rowsFrom >= x.g.tray.rows).length >= 2);
      const pack = (x, doneLines) => {
        const keys = new Set(doneLines.map(l => l.key));
        const left = x.lines.filter(l => !keys.has(l.key));
        return {
          day: x.day,
          doneKeys: doneLines.map(l => l.key),
          beforeGroupTrays: x.g.trays,
          afterGroupTrays: LRFTrayMap.groupTrays(x.g, left),
          leftCount: left.length,
          leftRows: left.reduce((n, l) => n + (l.rowsTo - l.rowsFrom), 0),
          leftCrops: [...new Set(left.map(l => LRFTrays.short(l.crop.name)))],
          droppedCrops: [...new Set(doneLines.map(l => LRFTrays.short(l.crop.name)))].filter(c => !left.some(l => LRFTrays.short(l.crop.name) === c)),
        };
      };
      return {
        plug: plugG ? pack(plugG, [plugG.lines[0]]) : null,
        wool: woolG ? pack(woolG, woolG.lines.filter(l => l.rowsTo <= woolG.g.tray.rows)) : null,
      };
    })()""")
    page.context.close()
    check("the plan has shared plug-tray and rockwool-sheet days where ticking early varieties finishes a whole tray or sheet", bool(partial["plug"]) and bool(partial["wool"]), partial)

    READ_STATE = """() => {
      const open = LRFSowView.tasks().filter(t => t.sow && t.line.kind !== 'direct' && t.due === LRFSowView.where().day && (t.state === 'open' || t.state === 'part'));
      const fig = LRFSowView.fillFigures(open);
      return {
        fig: fig ? { trays: fig.trays, sheets: fig.sheets, mix: Math.round(fig.mix * 1000) / 1000, kinds: fig.kinds, sizes: fig.sizes } : null,
        fill: (document.querySelector('[data-hook="tasks-trays-to-fill"]') || {}).textContent || '',
        shares: [...document.querySelectorAll('.tk-share')].map(e => e.textContent),
        lead: [...document.querySelectorAll('[data-hook="tray-map-ready"] .tm-ready-lead > div')].map(e => [e.querySelector('b').textContent, e.querySelector('span').textContent]),
        ready: (document.querySelector('[data-hook="tray-map-ready"]') || {}).textContent || '',
      };
    }"""

    if partial["plug"]:
        c = partial["plug"]
        page = new_page(clock=c["day"] + "T10:00:00")
        page.evaluate("d => { LRFApp.setView('sow'); LRFSowView.show(d); }", c["day"])
        page.wait_for_timeout(200)
        before_tk = page.evaluate(READ_STATE)
        page.locator(f'#swWrap .tk-row[data-line="{c["doneKeys"][0]}"] .tk-tick').click()
        page.wait_for_timeout(1000)
        after_tk = page.evaluate(READ_STATE)
        page.evaluate("d => { LRFTraysView.open('week'); LRFSowView.show(d); }", c["day"])
        page.wait_for_timeout(250)
        after_nu = page.evaluate(READ_STATE)
        drop = c["beforeGroupTrays"] - c["afterGroupTrays"]
        plug_ok = (
            before_tk["fig"] and after_tk["fig"]
            and after_tk["fig"]["trays"] == before_tk["fig"]["trays"] - drop
            and after_tk["fig"]["mix"] < before_tk["fig"]["mix"]
            and after_tk["fig"]["kinds"] == before_tk["fig"]["kinds"] - len(c["doneKeys"])
            and f"{after_tk['fig']['trays']} tray" in after_tk["fill"]
            and f"{after_tk['fig']['kinds']} variet" in after_tk["fill"]
            and (c["leftCount"] > 1 or not after_tk["shares"])
            and after_nu["shares"] == after_tk["shares"]
            and any(v == str(after_tk["fig"]["trays"]) and "tray" in u for v, u in after_nu["lead"])
            and any(v == str(after_tk["fig"]["kinds"]) and "variet" in u for v, u in after_nu["lead"])
        )
        check("ticking one variety in a shared plug-tray group drops finished trays, mix, varieties, and stale share header on Tasks and Nursery", plug_ok, {"case": c, "before": before_tk, "after_tk": after_tk, "after_nu": after_nu})
        page.evaluate("LRFApp.undo()")
        page.wait_for_timeout(250)
        page.evaluate("d => { LRFApp.setView('sow'); LRFSowView.show(d); }", c["day"])
        page.wait_for_timeout(200)
        undone_tk = page.evaluate(READ_STATE)
        check("Undo restores shared plug-tray counts and header", undone_tk["fig"] == before_tk["fig"] and undone_tk["shares"] == before_tk["shares"], {"before": before_tk, "undone": undone_tk})
        page.context.close()

    if partial["wool"]:
        c = partial["wool"]
        page = new_page(clock=c["day"] + "T10:00:00")
        page.evaluate("d => { LRFApp.setView('sow'); LRFSowView.show(d); }", c["day"])
        page.wait_for_timeout(200)
        before_tk = page.evaluate(READ_STATE)
        page.locator(f'#swWrap .tk-row[data-line="{c["doneKeys"][0]}"] .tk-tick').click()
        page.wait_for_timeout(1000)
        mid_tk = page.evaluate(READ_STATE)
        for key in c["doneKeys"][1:]:
            page.locator(f'#swWrap .tk-row[data-line="{key}"] .tk-tick').click()
            page.wait_for_timeout(1000)
        after_tk = page.evaluate(READ_STATE)
        page.evaluate("d => { LRFTraysView.open('week'); LRFSowView.show(d); }", c["day"])
        page.wait_for_timeout(250)
        after_nu = page.evaluate(READ_STATE)
        drop = c["beforeGroupTrays"] - c["afterGroupTrays"]
        wool_mid_ok = mid_tk["fig"]["sheets"] == before_tk["fig"]["sheets"] and mid_tk["fig"]["kinds"] == before_tk["fig"]["kinds"] - 1
        wool_ok = (
            wool_mid_ok
            and after_tk["fig"]["sheets"] == before_tk["fig"]["sheets"] - drop
            and after_tk["fig"]["trays"] == before_tk["fig"]["trays"]
            and after_tk["fig"]["kinds"] == before_tk["fig"]["kinds"] - len(c["doneKeys"])
            and f"{after_tk['fig']['sheets']} rockwool sheet" in after_tk["fill"]
            and f"{after_tk['fig']['kinds']} variet" in after_tk["fill"]
            and len(after_tk["shares"]) == 1
            and f"{c['leftCount']} sowings share {c['afterGroupTrays']} sheet" in after_tk["shares"][0]
            and f"{c['leftRows']} rows of " in after_tk["shares"][0]
            and all(dc not in after_tk["shares"][0] for dc in c["droppedCrops"])
            and after_nu["shares"] == after_tk["shares"]
            and any(v == str(after_tk["fig"]["sheets"]) and "rockwool sheet" in u for v, u in after_nu["lead"])
            and (after_tk["fig"]["trays"] == 0 or any(v == str(after_tk["fig"]["trays"]) and u in ("tray", "trays") for v, u in after_nu["lead"]))
            and any(v == str(after_tk["fig"]["kinds"]) and "variet" in u for v, u in after_nu["lead"])
        )
        check("ticking all varieties on a rockwool sheet drops that sheet and updates share banner and counts identically on Tasks and Nursery", wool_ok, {"case": c, "before": before_tk, "mid": mid_tk, "after_tk": after_tk, "after_nu": after_nu})
        for _ in c["doneKeys"]:
            page.evaluate("LRFApp.undo()")
            page.wait_for_timeout(200)
        page.evaluate("d => { LRFApp.setView('sow'); LRFSowView.show(d); }", c["day"])
        page.wait_for_timeout(200)
        undone_tk = page.evaluate(READ_STATE)
        check("Undo restores shared rockwool-sheet counts and header", undone_tk["fig"] == before_tk["fig"] and undone_tk["shares"] == before_tk["shares"], {"before": before_tk, "undone": undone_tk})
        page.context.close()

    # #677: seed-short warnings for partial lots, no lots, ordered-only lots, and depleted 0-seed lots on Tasks and Nursery Get ready
    page = new_page()
    page.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    short_case = page.evaluate("""() => {
      const stock = LRFApp.stockNow();
      const inv = LRFApp.inventoryNow();
      const all = LRFSowView.figures().list.filter(l => l.kind !== 'direct' && (l.state === 'open' || l.state === 'part') && l.unit === 'seeds' && l.estimate > 0 && l.stockKey);
      const weeks = [...new Set(all.map(l => l.week))].sort();
      const hasAnyLot = l => LRFSeedLib.lotsFor(inv, l.stockKey).some(x => x.unit === l.stockUnit);
      const info = (l, list) => {
        const key = l.stockKey + '|' + l.stockUnit;
        const st = stock[key] || { onHand: 0, onOrder: 0 };
        const wants = list.filter(x => x.stockKey === l.stockKey && x.stockUnit === l.stockUnit).reduce((n, x) => n + x.estimate, 0);
        return { key: l.key, name: l.name, estimate: l.estimate, wants, stockKey: l.stockKey, stockUnit: l.stockUnit, onHand: st.onHand || 0, onOrder: st.onOrder || 0 };
      };
      for (const w of weeks) {
        const list = all.filter(l => l.week === w);
        const partial = list.find(l => {
          const st = stock[l.stockKey + '|' + l.stockUnit] || {};
          return st.onHand > 0 && st.onHand + 1e-9 < l.estimate;
        });
        const missing = list.find(l => {
          const st = stock[l.stockKey + '|' + l.stockUnit] || {};
          return !(st.onHand > 0) && !(st.onOrder > 0) && !hasAnyLot(l);
        });
        const ordered = list.find(l => {
          const st = stock[l.stockKey + '|' + l.stockUnit] || {};
          return !(st.onHand > 0) && st.onOrder > 0;
        });
        if (partial && missing && ordered) {
          return { week: w, partial: info(partial, list), missing: info(missing, list), ordered: info(ordered, list) };
        }
      }
      return null;
    }""")
    check("the plan has a week with partial, no-lot, and ordered-only tray sowings for seed-short checks", bool(short_case), short_case)
    if short_case:
        READ_SHORT = """(c) => {
          const tasksFlag = key => {
            const row = [...document.querySelectorAll('#swWrap .tk-row')].find(r => r.dataset.line === key);
            const f = row && row.querySelector('.tk-flag');
            const cs = f && getComputedStyle(f);
            return f ? { text: f.textContent, scrollW: Math.round(f.scrollWidth), clientW: Math.round(f.clientWidth), h: f.getBoundingClientRect().height, lh: parseFloat(cs.lineHeight) || 17 } : null;
          };
          const readyFlag = name => {
            const lines = [...document.querySelectorAll('[data-hook="tray-map-ready"] details .tm-ready-line')];
            const hit = lines.find(el => el.querySelector('span') && el.querySelector('span').childNodes[0].textContent === name);
            const sm = hit && hit.querySelector('span small');
            return sm ? sm.textContent : '';
          };
          return {
            partial: { tasks: tasksFlag(c.partial.key), ready: readyFlag(c.partial.name) },
            missing: { tasks: tasksFlag(c.missing.key), ready: readyFlag(c.missing.name) },
            ordered: { tasks: tasksFlag(c.ordered.key), ready: readyFlag(c.ordered.name) },
          };
        }"""

        def read_both(pg, case):
            pg.evaluate("w => { LRFApp.setView('sow'); LRFSowView.showWeek(w); }", case["week"])
            pg.wait_for_timeout(200)
            tk = pg.evaluate(READ_SHORT, case)
            pg.evaluate("w => { LRFTraysView.open('week'); LRFSowView.showWeek(w); }", case["week"])
            pg.wait_for_timeout(200)
            nu = pg.evaluate(READ_SHORT, case)
            return {k: {"tasks": tk[k]["tasks"], "ready": nu[k]["ready"]} for k in ("partial", "missing", "ordered")}

        base_short = read_both(page, short_case)
        p_est = f"{short_case['partial']['estimate']:,}"
        p_have = f"{short_case['partial']['onHand']:,}"
        m_est = f"{short_case['missing']['estimate']:,}"
        check("partial lot warns on Tasks and Nursery Get ready",
              bool(base_short["partial"]["tasks"])
              and base_short["partial"]["tasks"]["text"] == f"Seed short: {p_have} of {p_est} seeds"
              and base_short["partial"]["ready"] == f"Short: {p_have} seeds on hand",
              {"case": short_case["partial"], "got": base_short["partial"]})
        check("variety with no seed lot warns short on Tasks and Nursery Get ready",
              bool(base_short["missing"]["tasks"])
              and base_short["missing"]["tasks"]["text"] == f"Seed short: 0 of {m_est} seeds"
              and base_short["missing"]["ready"] == "No seed on hand",
              {"case": short_case["missing"], "got": base_short["missing"]})
        check("ordered-only lot warns on order (0 on hand), distinct from no lot, on Tasks and Nursery Get ready",
              bool(base_short["ordered"]["tasks"])
              and base_short["ordered"]["tasks"]["text"] == "Seed on order: 0 on hand"
              and base_short["ordered"]["ready"] == "On order: 0 on hand"
              and base_short["ordered"]["tasks"]["text"] != (base_short["missing"]["tasks"] or {}).get("text", "")
              and base_short["ordered"]["ready"] != base_short["missing"]["ready"],
              {"case": short_case["ordered"], "got": base_short["ordered"]})

        # depleted 0-seed usable lot warns the same as no lot
        page.evaluate("""(m) => {
          LRFApp.editStock('Depleted lot for check', (inv, ctx) => LRFSeedLib.addLot(inv, { key: m.stockKey, unit: m.stockUnit, quantity: 0, status: 'usable' }, ctx), m.name);
        }""", short_case["missing"])
        page.wait_for_timeout(150)
        depleted_short = read_both(page, short_case)
        check("depleted 0-seed lot warns short on Tasks and Nursery Get ready",
              bool(depleted_short["missing"]["tasks"])
              and depleted_short["missing"]["tasks"]["text"] == f"Seed short: 0 of {m_est} seeds"
              and depleted_short["missing"]["ready"] == "No seed on hand",
              {"case": short_case["missing"], "got": depleted_short["missing"]})
        page.evaluate("LRFApp.undo()")
        page.wait_for_timeout(150)

        # adding enough seed on hand clears the warning on both screens
        page.evaluate("""(m) => {
          LRFApp.editStock('Stocked lot for check', (inv, ctx) => LRFSeedLib.addLot(inv, { key: m.stockKey, unit: m.stockUnit, quantity: Math.ceil(m.wants), status: 'usable' }, ctx), m.name);
        }""", short_case["missing"])
        page.wait_for_timeout(150)
        stocked_short = read_both(page, short_case)
        check("adding enough seed on hand clears the warning on Tasks and Nursery Get ready",
              stocked_short["missing"]["tasks"] is None and stocked_short["missing"]["ready"] == "",
              {"case": short_case["missing"], "got": stocked_short["missing"]})
        page.evaluate("LRFApp.undo()")
        page.wait_for_timeout(150)
        page.context.close()

        # phone (390 px): all three warnings fit on one line without clipping
        phone_ctx = browser.new_context(viewport={"width": 390, "height": 844})
        phone_page = phone_ctx.new_page()
        phone_page.on("pageerror", lambda e: errors.append(str(e)))
        phone_page.goto(url)
        phone_page.wait_for_function("() => window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')")
        phone_page.evaluate("w => { LRFApp.setView('sow'); LRFSowView.showWeek(w); }", short_case["week"])
        phone_page.wait_for_timeout(250)
        phone_flags = phone_page.evaluate(READ_SHORT, short_case)
        phone_ok = all(
            phone_flags[k]["tasks"]
            and phone_flags[k]["tasks"]["scrollW"] <= phone_flags[k]["tasks"]["clientW"] + 1
            and phone_flags[k]["tasks"]["h"] <= phone_flags[k]["tasks"]["lh"] * 1.5 + 1
            for k in ("partial", "missing", "ordered")
        )
        check("on a 390 px phone, partial, no-lot, and on-order warnings fit on one line without clipping", phone_ok, phone_flags)
        phone_ctx.close()
    else:
        page.context.close()

    # #678: Review 05 (Quill Gold Feb 15 -> Ember Tide Feb 17 -> rename -> reload) and baseline (Ember Tide Feb 15 -> Orchard Lace Feb 18 -> Quill Gold fresh tray)
    page = new_page(clock="2027-02-15T10:00:00")
    page.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    r05 = page.evaluate("""() => {
      const read = () => {
        const list = LRFSowView.figures().list;
        const by = id => {
          const l = list.find(x => x.members.some(m => m.p.id === id));
          return l ? { state: l.state, date: l.date, from: l.rowsFrom ?? null, to: l.rowsTo ?? null, group: l.group ? l.group.id : null, trays: l.trays } : null;
        };
        return { ember: by('p0374'), orchard: by('p0373'), quill: by('p0372') };
      };
      LRFApp.recordWork([{ id: 'p0372', kind: 'sow' }], { date: '2027-02-15' });
      return read();
    }""")
    check("#678 review 05 step 1 (browser): recording Quill Gold on Feb 15 keeps rows 7-12 and Orchard Lace open on 4-6",
          r05["quill"] and r05["quill"]["state"] == "done" and r05["quill"]["from"] == 6 and r05["quill"]["to"] == 12
          and r05["orchard"] and r05["orchard"]["state"] == "open" and r05["orchard"]["from"] == 3 and r05["orchard"]["to"] == 6,
          r05)
    page.context.close()

    page = new_page(clock="2027-02-17T10:00:00")
    page.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    r05_step2 = page.evaluate("""() => {
      const read = () => {
        const list = LRFSowView.figures().list;
        const by = id => {
          const l = list.find(x => x.members.some(m => m.p.id === id));
          return l ? { key: l.key, state: l.state, date: l.date, from: l.rowsFrom ?? null, to: l.rowsTo ?? null, group: l.group ? l.group.id : null, trays: l.trays } : null;
        };
        return { ember: by('p0374'), orchard: by('p0373'), quill: by('p0372') };
      };
      LRFApp.recordWork([{ id: 'p0372', kind: 'sow' }], { date: '2027-02-15' });
      LRFApp.recordWork([{ id: 'p0374', kind: 'sow' }], { date: '2027-02-17' });
      const afterLate = read();
      const v = LRFApp.state.plan.varieties.find(x => x.id === LRFApp.state.engine.planting('p0372').varietyId);
      LRFApp.revise('Rename Quill Gold', [{ kind: 'variety', before: v, after: { ...v, name: 'AAA Quill' } }]);
      const afterRename = read();
      LRFTraysView.open('week');
      LRFSowView.show('2027-02-15');
      return { afterLate, afterRename };
    }""")
    page.wait_for_timeout(250)
    tray_rows_text = page.evaluate("() => [...document.querySelectorAll('.tm-row')].map(e => e.textContent)")
    page.reload()
    page.wait_for_function("() => window.LRFApp && LRFApp.state.ready")
    r05_reload = page.evaluate("""() => {
      const l = LRFSowView.figures().list.find(x => x.members.some(m => m.p.id === 'p0372'));
      return l ? { state: l.state, from: l.rowsFrom ?? null, to: l.rowsTo ?? null, group: l.group ? l.group.id : null } : null;
    }""")
    check("#678 review 05 step 2 (browser): Quill Gold stays on rows 7-12 across late Ember Tide, rename, reload, and TrayMap draws empty rows 1-6",
          r05_step2["afterLate"]["quill"]["from"] == 6 and r05_step2["afterLate"]["quill"]["to"] == 12
          and r05_step2["afterLate"]["orchard"]["group"] is None and r05_step2["afterLate"]["orchard"]["trays"] == 1
          and r05_step2["afterLate"]["ember"]["group"] is None and r05_step2["afterLate"]["ember"]["trays"] == 1
          and r05_step2["afterRename"]["quill"]["from"] == 6 and r05_step2["afterRename"]["quill"]["to"] == 12
          and r05_reload and r05_reload["from"] == 6 and r05_reload["to"] == 12
          and any("Rows 1–6 stay empty" in t for t in tray_rows_text)
          and any("Rows 7–12" in t for t in tray_rows_text),
          {"step2": r05_step2, "reload": r05_reload, "trayRows": tray_rows_text})
    page.context.close()

    page = new_page(clock="2027-02-18T10:00:00")
    page.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    base_678 = page.evaluate("""() => {
      LRFApp.recordWork([{ id: 'p0374', kind: 'sow' }], { date: '2027-02-15' });
      LRFApp.recordWork([{ id: 'p0373', kind: 'sow' }], { date: '2027-02-18' });
      LRFApp.setView('sow');
      LRFSowView.show('2027-02-18');
      return true;
    }""")
    page.wait_for_timeout(250)
    base_ui = page.evaluate("""() => {
      const btn = document.querySelector('#swWrap [data-hook="tasks-late"]');
      if (btn && btn.getAttribute('aria-expanded') === 'false') btn.click();
      return true;
    }""")
    page.wait_for_timeout(200)
    base_read = page.evaluate("""() => {
      const list = LRFSowView.figures().list;
      const quill = list.find(x => x.members.some(m => m.p.id === 'p0372'));
      const row = quill ? document.querySelector(`#swWrap .tk-row[data-line="${quill.key}"]`) : null;
      const shares = [...document.querySelectorAll('#swWrap .tk-share')].map(e => e.textContent);
      return {
        quillGroup: quill && quill.group ? quill.group.id : null,
        quillTrays: quill ? quill.trays : null,
        rowText: row ? row.textContent : '',
        shares
      };
    }""")
    check("#678 baseline (browser): Ember Tide Feb 15 + Orchard Lace Feb 18 shows unsown Quill Gold as its own 6-row tray with no stale share banner",
          base_read["quillGroup"] is None
          and base_read["quillTrays"] == 1
          and "6 rows of 8" in base_read["rowText"]
          and "rows 4–9" not in base_read["rowText"]
          and not any("Snapdragon" in s for s in base_read["shares"]),
          base_read)
    page.context.close()

    page = new_page(clock="2027-02-16T10:00:00")
    page.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    late1_read = page.evaluate("""() => {
      LRFApp.recordWork([{ id: 'p0374', kind: 'sow' }], { date: '2027-02-16' });
      LRFApp.recordWork([{ id: 'p0373', kind: 'sow' }], { date: '2027-02-16' });
      LRFApp.recordWork([{ id: 'p0372', kind: 'sow' }], { date: '2027-02-16' });
      const list = LRFSowView.figures().list;
      const by = id => {
        const l = list.find(x => x.members.some(m => m.p.id === id));
        return l ? { date: l.date, state: l.state, from: l.rowsFrom ?? null, to: l.rowsTo ?? null, group: l.group ? l.group.id : null, trays: l.trays } : null;
      };
      const feb16 = list.filter(l => l.date === '2027-02-16');
      const snapTrays = LRFTrayMap.dayTrays(feb16).trays.filter(t => t.crops.includes('Snapdragon'));
      return { ember: by('p0374'), orchard: by('p0373'), quill: by('p0372'), snapTrayCount: snapTrays.length, snapParts: snapTrays[0] ? snapTrays[0].parts.map(p => [p.name, p.from, p.to]) : [] };
    }""")
    check("#678 round 1 (browser): recording all three snapdragons together one day late (Feb 16) keeps 1 shared tray",
          late1_read["ember"] and late1_read["orchard"] and late1_read["quill"]
          and late1_read["ember"]["group"] is not None
          and late1_read["ember"]["group"] == late1_read["orchard"]["group"] == late1_read["quill"]["group"]
          and abs((late1_read["ember"]["trays"] or 0) + (late1_read["orchard"]["trays"] or 0) + (late1_read["quill"]["trays"] or 0) - 1) < 1e-9
          and late1_read["snapTrayCount"] == 1
          and len(late1_read["snapParts"]) == 3,
          late1_read)
    page.context.close()

    page = new_page(clock="2027-02-16T10:00:00")
    page.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    page.evaluate("""() => {
      LRFApp.recordWork([
        { id: 'p0374', kind: 'sow' },
        { id: 'p0373', kind: 'sow' },
        { id: 'p0372', kind: 'sow' }
      ], { date: '2027-02-16', follow: true });
      const v = LRFApp.state.plan.varieties.find(x => x.id === LRFApp.state.engine.planting('p0372').varietyId);
      LRFApp.revise('Rename Quill Gold', [{ kind: 'variety', before: v, after: { ...v, name: 'AAA Quill' } }]);
    }""")
    page.wait_for_timeout(200)
    page.reload()
    page.wait_for_function("() => window.LRFApp && LRFApp.state.ready")
    late1_batch_reload = page.evaluate("""() => {
      const list = LRFSowView.figures().list;
      const by = id => {
        const l = list.find(x => x.members.some(m => m.p.id === id));
        return l ? { date: l.date, state: l.state, from: l.rowsFrom ?? null, to: l.rowsTo ?? null, group: l.group ? l.group.id : null, trays: l.trays } : null;
      };
      const feb16 = list.filter(l => l.date === '2027-02-16');
      const snapTrays = LRFTrayMap.dayTrays(feb16).trays.filter(t => t.crops.includes('Snapdragon'));
      return { ember: by('p0374'), orchard: by('p0373'), quill: by('p0372'), snapTrayCount: snapTrays.length, snapParts: snapTrays[0] ? snapTrays[0].parts.map(p => [p.name, p.from, p.to]) : [] };
    }""")
    check("#678 round 2 (browser): ticking all three snapdragons in one step on Feb 16 keeps rows 1-3, 4-6, 7-12 locked across rename and reload",
          late1_batch_reload["ember"] and late1_batch_reload["orchard"] and late1_batch_reload["quill"]
          and late1_batch_reload["ember"]["group"] is not None
          and late1_batch_reload["ember"]["group"] == late1_batch_reload["orchard"]["group"] == late1_batch_reload["quill"]["group"]
          and late1_batch_reload["ember"]["from"] == 0 and late1_batch_reload["ember"]["to"] == 3
          and late1_batch_reload["orchard"]["from"] == 3 and late1_batch_reload["orchard"]["to"] == 6
          and late1_batch_reload["quill"]["from"] == 6 and late1_batch_reload["quill"]["to"] == 12
          and late1_batch_reload["snapTrayCount"] == 1
          and late1_batch_reload["snapParts"] == [["Ember Tide", 1, 3], ["Orchard Lace", 4, 6], ["AAA Quill", 7, 12]],
          late1_batch_reload)
    page.context.close()

    # #678 + #679 combined: one member (p0148) of Mar 29 shared rockwool group recorded on Mar 29, then viewed on Mar 30
    page = new_page(clock="2027-03-30T10:00:00")
    page.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    page.evaluate("""() => {
      LRFApp.recordSowing('p0148', { date: '2027-03-29' });
      LRFApp.setView('sow');
      LRFSowView.show('2027-03-30');
    }""")
    page.wait_for_timeout(200)
    page.evaluate("""() => {
      const btn = document.querySelector('#swWrap [data-hook="tasks-late"]');
      if (btn && btn.getAttribute('aria-expanded') === 'false') btn.click();
    }""")
    page.wait_for_timeout(200)
    mar30_tasks = page.evaluate("""() => {
      const list = LRFSowView.figures().list.filter(l => l.date === '2027-03-29');
      const by = id => list.find(l => l.members.some(m => m.p.id === id));
      const sown = by('p0148'), zg = by('p0190');
      const wt = list.find(l => l.state !== 'done' && l.members[0].p.varietyId === sown.members[0].p.varietyId);   // the bed of the same line left open: a sowing of its own the next morning (#1358)
      const rowText = l => {
        const el = l ? document.querySelector(`#swWrap .tk-row[data-line="${l.key}"]`) : null;
        return el ? el.textContent : '';
      };
      const shares = [...document.querySelectorAll('#swWrap .tk-share')].map(e => e.textContent);
      const dt = LRFTrayMap.dayTrays(list);
      const woolTrays = dt.trays.filter(t => t.wool);
      return {
        wtKey: wt ? wt.key : null,
        zgKey: zg ? zg.key : null,
        wtGroup: wt && wt.group ? wt.group.id : null,
        zgGroup: zg && zg.group ? zg.group.id : null,
        zgOff: zg && zg.group ? zg.group.trayOffset || 0 : 0,
        wtText: rowText(wt),
        zgText: rowText(zg),
        shares,
        trays: woolTrays.map(t => ({ at: t.at, of: t.of, parts: t.parts.map(p => p.name) }))
      };
    }""")
    page.evaluate("LRFTraysView.openWeek('2027-03-29');")
    page.wait_for_timeout(200)
    page.evaluate("""() => {
      const btn = document.querySelector('#trWrap [data-hook="tasks-late"]');
      if (btn && btn.getAttribute('aria-expanded') === 'false') btn.click();
    }""")
    page.wait_for_timeout(200)
    page.locator(f'#trWrap .tk-row[data-line="{mar30_tasks["zgKey"]}"] .tk-words').click()
    page.wait_for_timeout(250)
    mar30_tray_zg = page.evaluate("() => (document.querySelector('[data-hook=\"tray-map-tray\"] .tm-crop') || {}).textContent || ''")
    page.locator(f'#trWrap .tk-row[data-line="{mar30_tasks["wtKey"]}"] .tk-words').click()
    page.wait_for_timeout(250)
    mar30_tray_wt = page.evaluate("() => (document.querySelector('[data-hook=\"tray-map-tray\"] .tm-crop') || {}).textContent || ''")
    page.evaluate("LRFApp.undo();")
    page.wait_for_timeout(200)
    mar30_undo = page.evaluate("""() => {
      const list = LRFSowView.figures().list.filter(l => l.date === '2027-03-29');
      return LRFTrayMap.dayTrays(list).trays.filter(t => t.wool).map(t => [t.at, t.of]);
    }""")
    check("#678/#679 (browser): recording p0148 on Mar 29 and viewing on Mar 30 numbers fresh sheets 4-6 after kept sheet 3, puts the bed left open on fresh sheet 6 beside Zephyr Glow, with one share banner and no duplicate sheet 3",
          mar30_tasks["wtGroup"] is not None
          and mar30_tasks["zgGroup"] == mar30_tasks["wtGroup"]
          and mar30_tasks["wtGroup"].endswith("|open")
          and mar30_tasks["zgOff"] == 3
          and "sheet 6, rows 1–7" in mar30_tasks["wtText"]
          and "sheet 6, rows 8–14" in mar30_tasks["zgText"]
          and "sheet 3" not in mar30_tasks["zgText"]
          and len([s for s in mar30_tasks["shares"] if "share 3 sheets" in s]) == 1
          and [t["at"] for t in mar30_tasks["trays"]] == [3, 4, 5, 6]
          and all(t["of"] == 6 for t in mar30_tasks["trays"])
          and [mar30_tasks["trays"][0]["parts"], mar30_tasks["trays"][3]["parts"]] == [["Willow Tide"], ["Willow Tide", "Zephyr Glow"]]
          and "sheet 6 of 6" in mar30_tray_zg
          and "sheet 6 of 6" in mar30_tray_wt
          and mar30_undo == [[1, 4], [2, 4], [3, 4], [4, 4]],
          {"tasks": mar30_tasks, "trayZg": mar30_tray_zg, "trayWt": mar30_tray_wt, "undo": mar30_undo})
    page.context.close()

    # #1065 (engine-only part): old sowing records without traySlot/history.planned stay on Mar 17 with partner Flint Dawn and create no phantom Mar 22 sowing after late hardening off on Apr 12
    pg_1065 = new_page(clock="2027-04-12T10:00:00")
    pg_1065.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    pg_1065.evaluate("""() => {
      const oldRec = p => ({
        ...p,
        done: { sow: '2027-03-17' },
        workflow: { history: [{ action: 'complete', date: '2027-03-17', note: '', at: '2027-03-17T12:00:00.000Z', kind: 'sow', previousActual: null }] }
      });
      const p1 = LRFApp.state.engine.planting('p0001');
      const p2 = LRFApp.state.engine.planting('p0002');
      LRFApp.revise('Seed old Mar 17 sowings', [
        { before: p1, after: oldRec(p1) },
        { before: p2, after: oldRec(p2) }
      ]);
      LRFApp.recordWork([{ id: 'p0001', kind: 'harden' }], { date: '2027-04-12', follow: true });
    }""")
    pg_1065.wait_for_timeout(200)
    if pg_1065.evaluate("LRFApp.storage() !== 'memory'"):
        pg_1065.wait_for_function("() => (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved'", timeout=10000)
        pg_1065.reload()
        pg_1065.wait_for_function("() => window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
    read_1065 = pg_1065.evaluate("""() => {
      const eng = LRFApp.state.engine;
      const r1 = eng.calc(eng.planting('p0001'));
      const list = LRFSowView.figures().list;
      const mar17 = list.filter(l => LRFTrayMap.inTrays(l) && l.date === '2027-03-17');
      const mar22 = list.filter(l => LRFTrayMap.inTrays(l) && l.date === '2027-03-22');
      const dt17 = LRFTrayMap.dayTrays(mar17);
      const mat22 = LRFTrayMap.materials(mar22, () => null, 2.8);
      return {
        field1: LRFEngine.d2s(r1.field),
        mar17LetTrays: dt17.trays.filter(t => t.crops.includes(r1.c.name)).map(t => ({ at: t.at, of: t.of, parts: t.parts.map(p => [p.name, p.from, p.to]) })),
        mar22Ids: mar22.flatMap(l => l.members.map(m => m.p.id)),
        mar22Trays: mat22.trays
      };
    }""")
    check("#1065 (browser): old Mar 17 sowing record hardened late on Apr 12 keeps Mar 17 trays (Flint Dawn + Marsh Spire across 2 trays) and creates no phantom Mar 22 sowing",
          read_1065["field1"] == "2027-04-19"
          and len(read_1065["mar17LetTrays"]) == 2
          and read_1065["mar17LetTrays"][0]["parts"] == [["Flint Dawn", 1, 10], ["Marsh Spire", 11, 16]]
          and read_1065["mar17LetTrays"][1]["parts"] == [["Marsh Spire", 1, 4]]
          and "p0001" not in read_1065["mar22Ids"]
          and read_1065["mar22Trays"] == 1,
          read_1065)
    pg_1065.context.close()

    # #1065: the same with sowings recorded by the present app (history.planned + traySlot), Flint Dawn sown too or still open
    for both in (True, False):
        pg = new_page(clock="2027-04-12T10:00:00")
        pg.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
        pg.evaluate("""(both) => {
          LRFApp.recordWork(both ? [{ id: 'p0001', kind: 'sow' }, { id: 'p0002', kind: 'sow' }] : [{ id: 'p0001', kind: 'sow' }], { date: '2027-03-17', follow: true });
          LRFApp.recordWork([{ id: 'p0001', kind: 'harden' }], { date: '2027-04-12', follow: true });
        }""", both)
        pg.wait_for_timeout(200)
        if pg.evaluate("LRFApp.storage() !== 'memory'"):
            pg.wait_for_function("() => (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved'", timeout=10000)
            pg.reload()
            pg.wait_for_function("() => window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
        read = pg.evaluate("""() => {
          const eng = LRFApp.state.engine, p = eng.planting('p0001'), r = eng.calc(p);
          const list = LRFSowView.figures().list;
          const on = day => list.filter(l => LRFTrayMap.inTrays(l) && l.date === day);
          return {
            done: p.done, field: LRFEngine.d2s(r.field),
            mar17: LRFTrayMap.dayTrays(on('2027-03-17')).trays.filter(t => t.crops.includes(r.c.name)).map(t => t.parts.map(x => [x.name, x.from, x.to])),
            mar22Ids: on('2027-03-22').flatMap(l => l.members.map(m => m.p.id)),
            mar22Trays: LRFTrayMap.materials(on('2027-03-22'), () => null, 2.8).trays
          };
        }""")
        check("#1065 (browser): sowing recorded Mar 17 and hardened Apr 12 stays on the Mar 17 trays (Flint Dawn %s), none on Mar 22" % ("sown" if both else "open"),
              read["done"] == {"sow": "2027-03-17", "harden": "2027-04-12"} and read["field"] == "2027-04-19"
              and read["mar17"] == ([[["Flint Dawn", 1, 10], ["Marsh Spire", 11, 16]], [["Marsh Spire", 1, 4]]] if both
                                    # its day gone by, a partner still unsown takes a fresh tray (#678); Marsh Spire keeps its rows
                                    else [[["Flint Dawn", 1, 10]], [["Marsh Spire", 11, 16]], [["Marsh Spire", 1, 4]]])
              and "p0001" not in read["mar22Ids"] and read["mar22Trays"] == 1,
              read)
        pg.context.close()

    # #679 Dec 18 addendum: partial sowing of one variety shared by two destinations (Willow Tide p0148 + p0155 on Mar 29, 2027)
    def open_sow_day():
        pg = new_page(clock="2027-03-29T10:00:00")
        pg.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
        return pg

    sp = open_sow_day()
    sow_case = sp.evaluate("""() => {
      const l = LRFSowView.figures().list.find(x => x.date === '2027-03-29' && x.members.some(m => m.p.id === 'p0148') && x.members.some(m => m.p.id === 'p0155'));
      if (!l) return null;
      const st = LRFApp.stockNow()[l.stockKey + '|' + l.stockUnit] || {};
      return { key: l.key, name: l.name, stockKey: l.stockKey, stockUnit: l.stockUnit, amount: l.amount, onHand: st.onHand || 0 };
    }""")
    check("#679 sowing: March 29 Willow Tide (p0148 + p0155) groups 98 seeds with 2,500 on hand",
          bool(sow_case) and sow_case["amount"] == 98 and sow_case["onHand"] == 2500, sow_case)
    if sow_case:
        READ_SOW_PART = """(c) => {
          const st = LRFApp.stockNow()[c.stockKey + '|' + c.stockUnit] || {};
          const line = LRFSowView.figures().list.find(x => x.key === c.key);
          const tkRow = [...document.querySelectorAll('#swWrap .tk-row')].find(r => r.dataset.line === c.key);
          const nuRow = [...document.querySelectorAll('#trWrap .tk-row')].find(r => r.dataset.line === c.key);
          const readySeed = [...document.querySelectorAll('[data-hook="tray-map-ready"] details .tm-ready-line')].find(el => el.querySelector('span') && el.querySelector('span').childNodes[0].textContent === c.name);
          const trayRow = [...document.querySelectorAll('[data-hook="tray-map-tray"] .tm-row')].find(r => r.dataset.key === c.key);
          LRFTrayMapView.prepare('2027-03-29');
          const pReady = [...document.querySelectorAll('#printSheet .tm-p-prep .tm-p-seed')].find(el => (el.querySelector('span:not(.tm-box)') || {}).textContent === c.name);
          const pBand = [...document.querySelectorAll('#printSheet .tm-p-v')].find(el => (el.querySelector('.tm-p-vn') || {}).textContent === c.name);
          const wk = document.createElement('div');
          wk.append(LRFSowView.sheet());
          const wkRow = [...wk.querySelectorAll('tr')].find(tr => tr.textContent.includes(c.name) && tr.textContent.includes('Tower Line A'));
          const bench = LRFCrewSheet.benchSheet(LRFEngine.s2d('2027-03-29'));
          const benchRow = [...bench.querySelectorAll('tr')].find(tr => tr.textContent.includes(c.name));
          return {
            onHand: st.onHand || 0,
            state: line && line.state,
            amount: line && line.amount,
            openAmount: line && line.openAmount,
            doneAmount: line && line.doneAmount,
            tkSub: tkRow ? (tkRow.querySelector('.tk-sub') || {}).textContent || '' : '',
            tkFlag: tkRow && tkRow.querySelector('.tk-flag') ? tkRow.querySelector('.tk-flag').textContent : '',
            nuSub: nuRow ? (nuRow.querySelector('.tk-sub') || {}).textContent || '' : '',
            readyAmt: readySeed ? (readySeed.querySelector('b') || {}).textContent || '' : '',
            readyFlag: readySeed && readySeed.querySelector('span small') ? readySeed.querySelector('span small').textContent : '',
            trayText: trayRow ? trayRow.textContent : '',
            printReadyAmt: pReady ? (pReady.querySelector('b') || {}).textContent || '' : '',
            printBandText: pBand ? pBand.textContent : '',
            wkText: wkRow ? wkRow.textContent : '',
            benchText: benchRow ? benchRow.textContent : '',
          };
        }"""

        # Note both first, then record only Tower 1 (p0148) via card's recordSowing path and reload
        sp.evaluate("c => { LRFApp.setView('sow'); LRFSowView.show('2027-03-29'); LRFApp.noteWork([{ id: 'p0148', kind: 'sow' }, { id: 'p0155', kind: 'sow' }], 'Initial sow note'); LRFApp.recordSowing('p0148', { date: '2027-03-29' }); }", sow_case)
        sp.wait_for_timeout(300)
        if sp.evaluate("LRFApp.storage() !== 'memory'"):
            sp.wait_for_function("() => (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved'", timeout=10000)
            sp.reload()
            sp.wait_for_function("() => window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
            sp.wait_for_timeout(200)
        sp.evaluate("LRFApp.setView('sow'); LRFSowView.show('2027-03-29');")
        sp.wait_for_timeout(200)
        tk_a1 = sp.evaluate(READ_SOW_PART, sow_case)
        # Edit note on remaining Tasks row -> leaves p0148 note intact, and Show on the map opens p0155
        sp.locator(f'#swWrap .tk-row[data-line="{sow_case["key"]}"] .tk-words').click()
        sp.wait_for_timeout(150)
        sp.locator(f'#swWrap .tk-row[data-line="{sow_case["key"]}"] .tk-note').fill("Tower 2 sow only")
        sp.locator(f'#swWrap .tk-row[data-line="{sow_case["key"]}"] .tk-note').dispatch_event("change")
        sp.wait_for_timeout(150)
        sow_notes = sp.evaluate("() => ({ a: LRFWeek.noteOf(LRFApp.state.engine.planting('p0148'), 'sow'), b: LRFWeek.noteOf(LRFApp.state.engine.planting('p0155'), 'sow') })")
        sp.locator(f'#swWrap .tk-row[data-line="{sow_case["key"]}"] [data-act="map"]').click()
        sp.wait_for_timeout(200)
        sow_map = sp.evaluate("() => LRFApp.state.sel && LRFApp.state.sel.id")
        # Open Nursery Week on Mar 29 and select Willow Tide's row so its sheet (Sheet 3) is drawn beside it
        sp.evaluate("LRFTraysView.open('week'); LRFSowView.show('2027-03-29');")
        sp.wait_for_timeout(200)
        sp.locator(f'#trWrap .tk-row[data-line="{sow_case["key"]}"] .tk-words').click()
        sp.wait_for_timeout(200)
        nu_a1 = sp.evaluate(READ_SOW_PART, sow_case)
        check("#679 sowing: after recording only p0148 and reloading, stock is 2,451, Tasks and Nursery show Tower Line A 2 and 49 seeds left to sow, note edit and Map target only p0155",
              tk_a1["onHand"] == 2451
              and tk_a1["state"] == "part"
              and tk_a1["amount"] == 98 and tk_a1["openAmount"] == 49 and tk_a1["doneAmount"] == 49
              and "49 seeds left to sow" in tk_a1["tkSub"]
              and "Tower Line A 2" in tk_a1["tkSub"] and "Tower Line A 1, 2" not in tk_a1["tkSub"]
              and "1 of 2 recorded" in tk_a1["tkSub"]
              and "49 seeds left to sow" in nu_a1["nuSub"]
              and "Tower Line A 2" in nu_a1["nuSub"] and "Tower Line A 1, 2" not in nu_a1["nuSub"]
              and sow_notes == {"a": "Initial sow note", "b": "Tower 2 sow only"}
              and sow_map == "p0155",
              {"tk_a1": tk_a1, "nu_a1": nu_a1, "sow_notes": sow_notes, "sow_map": sow_map})
        check("#679 sowing: Get ready and printed reports ask for 49 seeds while keeping the complete 14-row sheet diagram un-repacked with 49 done · 49 left",
              nu_a1["readyAmt"] == "49 seeds"
              and nu_a1["printReadyAmt"] == "49 seeds"
              and "Rows 1–14 · 98 cells" in nu_a1["trayText"] and "49 done · 49 left" in nu_a1["trayText"]
              and "Rows 1–14 · 98 cells" in nu_a1["printBandText"] and "49 done · 49 left" in nu_a1["printBandText"]
              and "49 seeds left" in nu_a1["wkText"] and "Tower Line A 2" in nu_a1["wkText"] and "Tower Line A 1, 2" not in nu_a1["wkText"]
              and "49 seeds left" in nu_a1["benchText"],
              nu_a1)

        # Finishing A2 (p0155) uses 49 more seeds leaving 2,402 and preserves 98 in completed history (including after reload)
        sp.locator(f'#trWrap .tk-row[data-line="{sow_case["key"]}"] .tk-tick').click()
        sp.wait_for_timeout(1200)
        if sp.evaluate("LRFApp.storage() !== 'memory'"):
            sp.wait_for_function("() => (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved'", timeout=10000)
            sp.reload()
            sp.wait_for_function("() => window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
            sp.wait_for_timeout(200)
        sp.evaluate("LRFTraysView.open('week'); LRFSowView.show('2027-03-29');")
        sp.wait_for_timeout(250)
        done_both = sp.evaluate(READ_SOW_PART, sow_case)
        check("#679 sowing: finishing A2 uses 49 more seeds leaving 2,402 and preserves the original 98 seeds and both towers in completed history",
              done_both["onHand"] == 2402
              and done_both["state"] == "done"
              and done_both["amount"] == 98 and done_both["doneAmount"] == 98
              and done_both["printReadyAmt"] == "98 seeds"
              and "98 seeds" in done_both["printBandText"] and "Sown" in done_both["printBandText"]
              and "98 seeds" in done_both["wkText"] and "Tower Line A 1, 2" in done_both["wkText"],
              done_both)
        sp.context.close()

        # Repeat with A2 (p0155) recorded first, then finish A1 (p0148), then Undo
        sp2 = open_sow_day()
        sp2.evaluate("LRFApp.recordSowing('p0155', { date: '2027-03-29' }); LRFApp.setView('sow'); LRFSowView.show('2027-03-29');")
        sp2.wait_for_timeout(200)
        tk_a2 = sp2.evaluate(READ_SOW_PART, sow_case)
        sp2.locator(f'#swWrap .tk-row[data-line="{sow_case["key"]}"] .tk-words').click()
        sp2.wait_for_timeout(150)
        sp2.locator(f'#swWrap .tk-row[data-line="{sow_case["key"]}"] [data-act="map"]').click()
        sp2.wait_for_timeout(200)
        map_a2 = sp2.evaluate("() => LRFApp.state.sel && LRFApp.state.sel.id")
        sp2.evaluate("LRFTraysView.open('week'); LRFSowView.show('2027-03-29');")
        sp2.wait_for_timeout(250)
        nu_a2 = sp2.evaluate(READ_SOW_PART, sow_case)
        sp2.locator(f'#trWrap .tk-row[data-line="{sow_case["key"]}"] .tk-tick').click()
        sp2.wait_for_timeout(1200)
        after_a1 = sp2.evaluate(READ_SOW_PART, sow_case)
        sp2.evaluate("LRFApp.undo(); LRFApp.undo();")
        sp2.wait_for_timeout(250)
        undone_a2 = sp2.evaluate(READ_SOW_PART, sow_case)
        check("#679 sowing: recording A2 first shows Tower Line A 1 and 49 seeds left, opens p0148 on Map, finishes to 2,402, and Undo restores 2,500 and 98 seeds",
              tk_a2["onHand"] == 2451
              and "49 seeds left to sow" in tk_a2["tkSub"] and "Tower Line A 1" in tk_a2["tkSub"] and "Tower Line A 1, 2" not in tk_a2["tkSub"]
              and map_a2 == "p0148"
              and nu_a2["readyAmt"] == "49 seeds" and nu_a2["printReadyAmt"] == "49 seeds" and "49 done · 49 left" in nu_a2["printBandText"]
              and after_a1["onHand"] == 2402 and after_a1["state"] == "done" and after_a1["printReadyAmt"] == "98 seeds"
              and undone_a2["onHand"] == 2500 and undone_a2["state"] == "open" and undone_a2["readyAmt"] == "98 seeds",
              {"tk_a2": tk_a2, "map_a2": map_a2, "nu_a2": nu_a2, "after_a1": after_a1, "undone_a2": undone_a2})
        sp2.context.close()

        # Skip + Undo + combined shortage checks (#749 compatibility)
        sp3 = open_sow_day()
        sp3.evaluate("""(c) => {
          LRFApp.editStock('Lower Willow Tide to 70 seeds for check', (inv) => {
            const lots = (inv.lots || []).map(l => l.key === c.stockKey && l.unit === c.stockUnit ? { ...l, quantity: 70 } : l);
            return { ...inv, lots };
          }, c.name);
          LRFApp.setView('sow');
          LRFSowView.show('2027-03-29');
        }""", sow_case)
        sp3.wait_for_timeout(200)
        short_both_tk = sp3.evaluate(READ_SOW_PART, sow_case)
        sp3.evaluate("LRFTraysView.open('week'); LRFSowView.show('2027-03-29');")
        sp3.wait_for_timeout(200)
        short_both_nu = sp3.evaluate(READ_SOW_PART, sow_case)
        # Skip p0148: remaining need drops 98 -> 49 <= 70, clearing shortage on both Tasks and Nursery Get ready
        sp3.evaluate("LRFApp.skipWork([{ id: 'p0148', kind: 'sow' }], '2027-03-29'); LRFApp.setView('sow'); LRFSowView.show('2027-03-29');")
        sp3.wait_for_timeout(200)
        skip_tk = sp3.evaluate(READ_SOW_PART, sow_case)
        sp3.evaluate("LRFTraysView.open('week'); LRFSowView.show('2027-03-29');")
        sp3.wait_for_timeout(200)
        skip_nu = sp3.evaluate(READ_SOW_PART, sow_case)
        # Undo skip -> shortage returns; record p0148 -> stock drops 70 -> 21, shortage updates to 21 of 49 seeds
        sp3.evaluate("LRFApp.undo(); LRFApp.recordSowing('p0148', { date: '2027-03-29' }); LRFApp.setView('sow'); LRFSowView.show('2027-03-29');")
        sp3.wait_for_timeout(200)
        part_short_tk = sp3.evaluate(READ_SOW_PART, sow_case)
        sp3.evaluate("LRFTraysView.open('week'); LRFSowView.show('2027-03-29');")
        sp3.wait_for_timeout(200)
        part_short_nu = sp3.evaluate(READ_SOW_PART, sow_case)
        check("#679 sowing: skipping one tower drops seed need to 49, shows 49 skipped · 49 left and clears a 70-seed shortage; recording one tower drops stock to 21 and warns short of 49 on Tasks and Get ready",
              short_both_tk["tkFlag"] == "Seed short: 70 of 98 seeds" and short_both_nu["readyFlag"] == "Short: 70 seeds on hand"
              and "49 seeds left to sow" in skip_tk["tkSub"] and "1 of 2 skipped" in skip_tk["tkSub"] and skip_tk["tkFlag"] == ""
              and skip_nu["readyAmt"] == "49 seeds" and skip_nu["readyFlag"] == "" and "49 skipped · 49 left" in skip_nu["printBandText"]
              and part_short_tk["onHand"] == 21 and part_short_tk["tkFlag"] == "Seed short: 21 of 49 seeds"
              and part_short_nu["readyAmt"] == "49 seeds" and part_short_nu["readyFlag"] == "Short: 21 seeds on hand",
              {"short_both_tk": short_both_tk, "short_both_nu": short_both_nu, "skip_tk": skip_tk, "skip_nu": skip_nu, "part_short_tk": part_short_tk, "part_short_nu": part_short_nu})
        sp3.context.close()

        # Round-1 T3 review (not-blocking note): finished sowing line with one member ticked and the other closed only by later work keeps both locations to match doneAmount
        sp4 = new_page(clock="2027-04-19T10:00:00")
        sp4.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
        sp4.evaluate("""() => {
          LRFApp.recordSowing('p0148', { date: '2027-03-29' });
          LRFApp.recordWork([{ id: 'p0155', kind: 'field' }], { date: '2027-04-19', follow: true });
          LRFApp.setView('sow');
          LRFSowView.show('2027-03-29');
        }""")
        sp4.wait_for_timeout(200)
        later_sow = sp4.evaluate(READ_SOW_PART, sow_case)
        check("#679 sowing: finished sowing line with one member ticked and one closed by later work names both towers to match its 98-seed doneAmount",
              later_sow["state"] == "done"
              and later_sow["doneAmount"] == 98
              and "Tower Line A 1, 2" in later_sow["tkSub"]
              and "98 seeds" in later_sow["wkText"]
              and "Tower Line A 1, 2" in later_sow["wkText"],
              later_sow)
        sp4.context.close()
    else:
        sp.context.close()

    # #1063: off-day pairs from multi-sheet rockwool (p0246 + p0239 on Apr 6) and multi-tray plugs (p0098 + p0097 on Mar 6) ticked in one step (Mark all done) pack tightly from row 1 across reload
    pg_rw = new_page(clock="2027-04-06T10:00:00")
    pg_rw.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    pg_rw.evaluate("""() => {
      LRFApp.recordWork([{ id: 'p0246', kind: 'sow' }, { id: 'p0239', kind: 'sow' }], { date: '2027-04-06' });
    }""")
    pg_rw.wait_for_timeout(200)
    if pg_rw.evaluate("LRFApp.storage() !== 'memory'"):
        pg_rw.wait_for_function("() => (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved'", timeout=10000)
        pg_rw.reload()
        pg_rw.wait_for_function("() => window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
    rw_read = pg_rw.evaluate("""() => {
      const apr6 = LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.date === '2027-04-06' && l.kind === 'rockwool');
      const dt = LRFTrayMap.dayTrays(apr6);
      const mat = LRFTrayMap.materials(apr6, () => null, 2.8);
      return {
        sheets: mat.sheets,
        trays: dt.trays.map(t => ({ at: t.at, of: t.of, parts: t.parts.map(p => [p.from, p.to]) }))
      };
    }""")
    check("#1063 (browser): rockwool p0246 + p0239 marked done together on Apr 6 draw 1 sheet, the first of the set's 5, across reload",
          rw_read["sheets"] == 1
          and len(rw_read["trays"]) == 1
          and rw_read["trays"][0]["at"] == 1 and rw_read["trays"][0]["of"] == 5
          and rw_read["trays"][0]["parts"] == [[1, 7], [8, 14]],
          rw_read)
    pg_rw.context.close()

    pg_pl = new_page(clock="2027-03-06T10:00:00")
    pg_pl.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    pg_pl.evaluate("""() => {
      LRFApp.recordWork([{ id: 'p0098', kind: 'sow' }, { id: 'p0097', kind: 'sow' }], { date: '2027-03-06' });
    }""")
    pg_pl.wait_for_timeout(200)
    if pg_pl.evaluate("LRFApp.storage() !== 'memory'"):
        pg_pl.wait_for_function("() => (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved'", timeout=10000)
        pg_pl.reload()
        pg_pl.wait_for_function("() => window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
    pl_read = pg_pl.evaluate("""() => {
      const mar6 = LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.date === '2027-03-06' && l.crop && l.crop.id === 'parsley');
      const dt = LRFTrayMap.dayTrays(mar6);
      const mat = LRFTrayMap.materials(mar6, id => id === 'tray-128' ? 0.11 : null, 2.8);
      return {
        traysCount: mat.trays,
        mix: Math.round(mat.mix * 1000) / 1000,
        trays: dt.trays.map(t => ({ at: t.at, of: t.of, parts: t.parts.map(p => [p.from, p.to]) }))
      };
    }""")
    check("#1063 (browser): plug trays p0098 + p0097 marked done together on Mar 6 draw 1 tray, the first of the set's 2, and 0.11 cu ft mix across reload",
          pl_read["traysCount"] == 1
          and abs(pl_read["mix"] - 0.11) < 1e-6
          and len(pl_read["trays"]) == 1
          and pl_read["trays"][0]["at"] == 1 and pl_read["trays"][0]["of"] == 2
          and pl_read["trays"][0]["parts"] == [[1, 8], [9, 12]],   # in the order Tasks lists them
          pl_read)
    pg_pl.context.close()

    # #1048: a set of five sheets sown a day late, ticked one variety at a time: the rows, the drawn sheets and the count stay
    pg_set = new_page(clock="2027-04-06T10:00:00")
    pg_set.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    read_set = """() => {
      const list = LRFSowView.figures().list;
      const at = id => { const l = list.find(x => x.members.some(m => m.p.id === id)); return l ? [l.rowsFrom ?? null, l.rowsTo ?? null] : null; };
      const lines = ['p0246', 'p0239', 'p0197'].map(id => list.find(x => x.members.some(m => m.p.id === id)));
      const all = list.filter(l => l.group && lines[1] && l.group.id === lines[1].group?.id);
      const dt = LRFTrayMap.dayTrays(all.length ? all : lines.filter(Boolean));
      return { rows: ['p0246', 'p0239', 'p0197'].map(at), sheets: dt.trays.map(t => t.at + ' of ' + t.of) };
    }"""
    seen_set = [pg_set.evaluate(read_set)]
    for n, pid in enumerate(["p0246", "p0239"]):
        pg_set.clock.set_fixed_time(f"2027-04-06T10:0{n + 1}:00")   # two ticks a minute apart, not one step
        pg_set.evaluate("id => { LRFApp.recordWork([{ id, kind: 'sow' }], { date: '2027-04-06' }); }", pid)
        pg_set.wait_for_timeout(200)
        seen_set.append(pg_set.evaluate(read_set))
    check("#1048 (browser): two of a five-sheet set ticked a day late, one at a time, leave every variety on its sheet and rows, and the drawn sheets as they were",
          all(x == seen_set[0] for x in seen_set) and seen_set[0]["rows"][0] == [56, 63] and len(seen_set[0]["sheets"]) == 5, seen_set)
    # a third ticked the day after, and the page read on the third morning: each day's sheets are its own, and nothing open is sent to sown rows
    pg_set.clock.set_fixed_time("2027-04-07T10:00:00")
    pg_set.evaluate("() => { LRFApp.recordWork([{ id: 'p0197', kind: 'sow' }], { date: '2027-04-07' }); }")
    pg_set.wait_for_timeout(200)
    read_days = """() => {
      const all = LRFSowView.figures().list, of = all.find(x => x.members.some(m => m.p.id === 'p0197')).group.set;
      const lines = all.filter(l => l.group && l.group.set === of), dt = LRFTrayMap.dayTrays(lines), need = LRFTrayMap.materials(lines, null, 0);
      return { days: dt.trays.map(t => [...new Set(t.parts.map(p => p.line.doneOn || 'open'))]), rows: dt.trays.flatMap(t => t.parts.map(p => t.at + ':' + p.from)), at: dt.trays.map(t => t.at),
        sown: ['p0246', 'p0239', 'p0197'].map(id => { const l = lines.find(x => x.members.some(m => m.p.id === id)); return [l.rowsFrom, l.rowsTo]; }), sheets: need.sheets, open: ['p0218', 'p0253'].map(id => { const l = lines.find(x => x.members.some(m => m.p.id === id)), per = l.group.tray.rows, t = Math.floor(l.rowsFrom / per); return [LRFTrayMapView.plantingTrays(id).textContent, `Sheet ${t + 1}, rows ${l.rowsFrom - t * per + 1}–${l.rowsTo - t * per}`]; }) };
    }"""
    second_day = pg_set.evaluate(read_days)
    pg_set.clock.set_fixed_time("2027-04-08T10:00:00")
    third_day = pg_set.evaluate(read_days)
    check("#1048 (browser): the same set on the third morning: every sheet drawn is of one day, no row is given twice, the sown ones have not moved the sheets to fill are the sheets drawn, and the drawn rows are the rows told",
          all(len(x) == 1 for x in third_day["days"]) and len(set(third_day["rows"])) == len(third_day["rows"]) and len(set(third_day["at"])) == len(third_day["at"])
          and third_day["sown"] == second_day["sown"] and len(third_day["at"]) > 3 and third_day["sown"][:2] == seen_set[0]["rows"][:2] and third_day["sheets"] == len(third_day["at"])
          and all(drawn == told for x in (second_day, third_day) for drawn, told in x["open"]) and second_day["open"] != third_day["open"], [second_day, third_day])
    pg_set.context.close()

    # #1064: recording late Jul 3 pair (p0021 + p0022) on Jul 4 stays apart from unsown Jul 4 p0080 (4 trays, 0.44 cu ft mix, no 17-row empty gap)
    pg_1064 = new_page(clock="2027-07-04T10:00:00")
    pg_1064.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    pg_1064.evaluate("""() => {
      LRFApp.recordWork([{ id: 'p0021', kind: 'sow' }], { date: '2027-07-04', follow: true });
      LRFApp.recordWork([{ id: 'p0022', kind: 'sow' }], { date: '2027-07-04', follow: true });
    }""")
    pg_1064.wait_for_timeout(200)
    if pg_1064.evaluate("LRFApp.storage() !== 'memory'"):
        pg_1064.wait_for_function("() => (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved'", timeout=10000)
        pg_1064.reload()
        pg_1064.wait_for_function("() => window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
    read_1064 = pg_1064.evaluate("""() => {
      const jul4 = LRFSowView.figures().list.filter(l => l.kind === 'plugs' && l.date === '2027-07-04' && l.crop && l.crop.id === 'lettuce_head');
      const by = id => {
        const l = jul4.find(x => x.members.some(m => m.p.id === id));
        return l ? { group: l.group ? l.group.id : null, from: l.rowsFrom ?? null, to: l.rowsTo ?? null, trays: l.trays } : null;
      };
      const dt = LRFTrayMap.dayTrays(jul4);
      const mat = LRFTrayMap.materials(jul4, id => id === 'tray-128' ? 0.11 : null, 2.8);
      return {
        p21: by('p0021'), p22: by('p0022'), p80: by('p0080'),
        trayCount: dt.trays.length, matTrays: mat.trays, mix: Math.round(mat.mix * 1000) / 1000
      };
    }""")
    check("#1064 (browser): recording late p0021 + p0022 on Jul 4 stays apart from unsown p0080 at 4 trays and 0.44 cu ft mix across reload",
          read_1064["p21"] and read_1064["p22"] and read_1064["p80"]
          and read_1064["p21"]["group"] is not None
          and read_1064["p21"]["group"] == read_1064["p22"]["group"]
          and read_1064["p80"]["group"] != read_1064["p21"]["group"]
          and read_1064["trayCount"] == 4 and read_1064["matTrays"] == 4
          and abs(read_1064["mix"] - 0.44) < 1e-6,
          read_1064)
    pg_1064.context.close()

    # #1048: the snapdragon tray (due Feb 15) sown Feb 16 and ticked one variety at a time on a phone keeps each variety's rows
    pg_1048 = new_page(clock="2027-02-16T10:00:00")
    pg_1048.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
    rows_1048 = """() => ['p0374', 'p0373', 'p0372'].map(id => {
      const l = LRFSowView.figures().list.find(x => x.members.some(m => m.p.id === id));
      return l ? [l.rowsFrom ?? null, l.rowsTo ?? null] : null;
    })"""
    seen_1048 = [pg_1048.evaluate(rows_1048)]
    for pid in ["p0374", "p0373", "p0372"]:
        pg_1048.evaluate("id => { LRFApp.recordWork([{ id, kind: 'sow' }], { date: '2027-02-16' }); }", pid)
        pg_1048.wait_for_timeout(200)
        seen_1048.append(pg_1048.evaluate(rows_1048))
    check("#1048 (browser): ticking the Feb 15 snapdragon tray a day late, one variety at a time, leaves every variety on the rows first said",
          all(x == [[0, 3], [3, 6], [6, 12]] for x in seen_1048), seen_1048)
    pg_1048.context.close()

    check("no error on the page", not errors, errors[:3])
    browser.close()

print(json.dumps({"passed": count - len(failed), "of": count, "failed": failed}))
