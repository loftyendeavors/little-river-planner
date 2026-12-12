"""The tray map (js/traymapview.js): the Nursery's Sowing tab draws a day's tray sowings as the trays they fill, every variety's
rows counted as Tasks counts them; a tick records the sowing as Tasks does, with Undo; a day a week or more off records nothing;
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
DRAWN = """(() => { const host = document.querySelector('[data-hook="tray-map"]'), day = LRFTrayMapView.day();
  const lines = LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.date === day), model = LRFTrayMap.dayTrays(lines);
  const cur = [...host.querySelectorAll('.tm-thumb')].findIndex(b => b.getAttribute('aria-pressed') === 'true'), t = model.trays[cur];
  const bands = [...host.querySelectorAll('.tm-band')].map(g => ({ key: g.dataset.key, cells: g.querySelectorAll('.tm-cell').length }));
  const rows = [...host.querySelectorAll('.tm-row')].map(r => { const b = r.getBoundingClientRect(); return { key: r.dataset.key || '', top: b.top, bottom: b.bottom, done: r.classList.contains('done'), text: r.textContent }; });
  const perLine = lines.map(l => ({ key: l.key, want: l.batch && Number.isInteger(l.batch.rowsSown) ? l.batch.cells : null, got: model.trays.reduce((n, x) => n + x.parts.filter(p => p.key === l.key).reduce((k, p) => k + p.cells, 0), 0) }));
  return { day, thumbs: host.querySelectorAll('.tm-thumb').length, trays: model.trays.length, size: host.querySelector('.tm-size').textContent, want: t.cells, parts: t.parts.map(p => ({ key: p.key, cells: p.cells })), bands, rows, perLine,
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
        page.evaluate("d => LRFTrayMapView.open(d)", day)
        page.wait_for_selector('[data-hook="tray-map"] .tm-tray, [data-hook="tray-map"] .tm-none')
        page.wait_for_timeout(150)

    page = new_page()
    pick = page.evaluate(PICK)
    check("the made-up farm has a day with shared trays and a day with seven or more", bool(pick["shared"]) and bool(pick["big"]), pick)
    page.evaluate("LRFTraysView.open('sow')")
    page.wait_for_selector('[data-hook="tray-map"] .tm-tray')
    check("the Nursery has a Sowing tab, and it opens on the next day with a sowing in trays", page.evaluate("LRFTrayMapView.day()") == pick["first"] and page.evaluate("document.querySelector('#nuTabs [data-tab=\"sow\"]').getAttribute('aria-pressed')") == "true")

    open_day(page, pick["shared"])
    d = page.evaluate(DRAWN)
    check("a picture for each tray of the day", d["thumbs"] == d["trays"] and d["trays"] >= 2, d)
    check("the tray's size is its heading", str(d["want"]) + "-cell" in d["size"], d["size"])
    check("every variety's rows are drawn with its own cells", [b["cells"] for b in d["bands"]] == [x["cells"] for x in d["parts"]], [d["bands"], d["parts"]])
    check("every sowing's cells over the day's trays are the cells Tasks counts for it", all(x["want"] is None or x["want"] == x["got"] for x in d["perLine"]), d["perLine"])
    rows = [r for r in d["rows"]]
    check("a row for each variety, none over another", len([r for r in rows if r["key"]]) == len(d["parts"]) and all(rows[i]["top"] >= rows[i - 1]["bottom"] - 0.5 for i in range(1, len(rows))), rows)
    check("what to get ready says trays, mix and seed", all(w in d["ready"] for w in ("Get ready", "Trays", "Potting mix", "Seed")), d["ready"][:200])
    check("the page does not scroll sideways", not d["sideways"])
    nxt = page.evaluate("(() => { const b = document.querySelector('[data-hook=\"tray-map-next-day\"]'); return b ? b.dataset.day : null; })()")
    want_next = page.evaluate("d => { const days = LRFTrayMap.days(LRFSowView.figures().list); return days[days.indexOf(d) + 1] || null; }", pick["shared"])
    if nxt:
        page.click('[data-hook="tray-map-next-day"]')
        page.wait_for_timeout(200)
    check("Sown next starts with the next sowing day, and a press shows it", nxt is not None and nxt == want_next and page.evaluate("LRFTrayMapView.day()") == nxt, [nxt, want_next])
    open_day(page, pick["shared"])

    # a day a week or more off: a tick records nothing and says why
    before = page.evaluate("JSON.stringify(LRFApp.state.plan.plantings.map(p => p.done || null))")
    page.click(".tm-row[data-key]")
    page.wait_for_timeout(250)
    said = page.evaluate("(document.getElementById('toast') || {}).textContent || ''")
    check("a tick on a day a week or more off records nothing, and says to use Tasks", page.evaluate("JSON.stringify(LRFApp.state.plan.plantings.map(p => p.done || null))") == before and "Tasks" in said, said)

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
    page.context.close()

    # on the day itself: a tick records, the tray shows it, Undo takes it back; a whole tray is one step
    page = new_page(clock=pick["shared"] + "T10:00:00")
    open_day(page, pick["shared"])
    sown = "LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.state === 'done').length"
    check("nothing is sown to begin with", page.evaluate(sown) == 0)
    page.click(".tm-row[data-key]")
    page.wait_for_timeout(350)
    check("a tick records that sowing, and the answer offers Undo", page.evaluate(sown) == 1 and "Undo" in page.evaluate("document.getElementById('toast').textContent"), page.evaluate("document.getElementById('toast').textContent"))
    check("the tray shows it sown", page.evaluate("document.querySelectorAll('.tm-row.done').length") >= 1)
    page.evaluate("LRFApp.undo()")
    page.wait_for_timeout(250)
    check("Undo takes it back", page.evaluate(sown) == 0 and page.evaluate("document.querySelectorAll('.tm-row.done').length") == 0)
    multi = page.evaluate("""(() => { const day = LRFTrayMapView.day(), t = LRFTrayMap.dayTrays(LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.date === day)).trays; return t.findIndex(x => x.parts.length >= 2); })()""")
    page.click(f".tm-thumb:nth-child({multi + 1})")
    page.wait_for_timeout(150)
    parts = page.evaluate("document.querySelectorAll('.tm-row[data-key]').length")
    undo_before = page.evaluate("LRFApp.state.undo.length")
    page.click(".tm-foot .btn")
    page.wait_for_timeout(450)
    check("Whole tray sown records every variety of the tray as one step", page.evaluate("document.querySelectorAll('.tm-row.done').length") == parts and page.evaluate("LRFApp.state.undo.length") == undo_before + 1, [parts, page.evaluate("document.querySelectorAll('.tm-row.done').length")])
    page.click(".tm-row.done")
    page.wait_for_timeout(350)
    check("a tick on a recorded sowing takes it back", page.evaluate("document.querySelectorAll('.tm-row.done').length") == parts - 1)
    page.evaluate("LRFApp.setView('sow')")
    page.wait_for_timeout(300)
    # the same trays on Tasks: under each tray sowing's picture, and under Trays to fill; each opens its own tray
    seen = page.evaluate("""(() => { const day = LRFTrayMapView.day(), all = LRFSowView.figures().list.filter(l => LRFTrayMap.inTrays(l) && l.date === day), model = LRFTrayMap.dayTrays(all);
      const drawn = new Set(model.trays.flatMap(t => t.parts.map(p => p.key)));
      const rows = [...document.querySelectorAll('.tk-row')].filter(r => drawn.has(r.dataset.line) && r.offsetParent !== null);
      return { want: rows.length, got: rows.filter(r => r.querySelector('.tk-pic .tm-mini')).length,
        open: model.trays.filter(t => t.parts.some(p => p.state === 'open')).length, rail: document.querySelectorAll('[data-hook="tasks-trays-to-fill"] .tm-mini').length,
        last: rows.length ? [rows[rows.length - 1].dataset.line, model.trays.findIndex(t => t.parts.some(p => p.key === rows[rows.length - 1].dataset.line))] : null }; })()""")
    check("every tray sowing on Tasks shows its tray, and Trays to fill shows the trays still to sow", seen["want"] > 0 and seen["got"] == seen["want"] and seen["rail"] == seen["open"], seen)
    page.locator(f'.tk-row[data-line="{seen["last"][0]}"] .tk-pic .tm-mini').dispatch_event("click")
    page.wait_for_timeout(400)
    check("a row's tray opens that tray on the Sowing tab", page.evaluate("[LRFApp.state.view, LRFTraysView.tab(), LRFTrayMapView.tray()]") == ["trays", "sow", seen["last"][1]])
    ink = page.evaluate("""(() => { const pid = LRFSowView.figures().list.find(l => LRFTrayMap.inTrays(l) && l.date === LRFTrayMapView.day() && l.group).members[0].p.id;
      const sheet = document.createElement('div'); sheet.append(LRFSowView.sheet());
      return { sheet: sheet.querySelectorAll('.tm-mini.print').length, pid }; })()""")
    check("the week's printed sheet draws each tray sowing's trays in ink", ink["sheet"] > 0, ink)
    page.evaluate("LRFApp.setView('map')")
    page.wait_for_timeout(300)
    page.evaluate("pid => LRFApp.select({ type: 'planting', id: pid })", ink["pid"])
    page.wait_for_timeout(500)
    head = page.query_selector('[data-row="nursery"] .card-row-head')
    if head and head.get_attribute("aria-expanded") != "true":
        head.click()
        page.wait_for_timeout(300)
    check("the planting card shows the rows it takes in its tray", page.query_selector('[data-hook="card-trays"] .tm-mini') is not None)
    page.evaluate("LRFApp.select(null)")
    page.evaluate("LRFApp.setView('sow')")
    page.wait_for_timeout(300)
    link = page.query_selector('[data-hook="tasks-tray-map"]')
    check("Tasks' Trays to fill has a way in", link is not None)
    if link:
        link.click()
        page.wait_for_selector('[data-hook="tray-map"]')
        check("it opens the Nursery on Sowing", page.evaluate("LRFApp.state.view") == "trays" and page.evaluate("LRFTraysView.tab()") == "sow")
    page.context.close()

    # a day already past: a tick records nothing (Tasks asks which day), and says so
    later = (datetime.date.fromisoformat(pick["shared"]) + datetime.timedelta(days=3)).isoformat()
    page = new_page(clock=later + "T10:00:00")
    open_day(page, pick["shared"])
    page.click(".tm-row[data-key]")
    page.wait_for_timeout(250)
    said = page.evaluate("(document.getElementById('toast') || {}).textContent || ''")
    check("a tick on a day already past records nothing, and says to use Tasks", page.evaluate(sown) == 0 and "past" in said and "Tasks" in said, said)
    check("no error on the page", not errors, errors[:3])
    browser.close()

print(json.dumps({"passed": count - len(failed), "of": count, "failed": failed}))
