"""The crew's sheets (#269): the map sheet holds every bed with field work on the day (sow in the ground, transplant, harvest),
each once with a numbered disc, and nothing else; past 18 the list carries on to a second page; ink only. The bench sheet holds
the week, with today's rows marked. "Print for the crew" shows with the Map, and on the Nursery page.
usage: python3 -I crew_sheet_check.py <app-dir>
"""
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
failed = []
count = 0


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {detail}", file=sys.stderr)


# the day's field work worked out apart from the sheet: the beds of the plantings sown in the ground, planted out or picked that day
EXPECTED = """(() => {
  const e = LRFApp.state.engine, date = LRFApp.state.date, key = LRFEngine.d2s(date), beds = new Set();
  for (const l of LRFSowView.figures().list) if (l.kind === 'direct' && l.date === key && !l.skipped) for (const m of l.members) beds.add(m.p.bedId);
  for (const j of LRFSowView.jobs()) if (j.section === 'plant' && j.date === key && !j.skipped && !j.passed) for (const m of j.members) beds.add(m.p.bedId);
  for (const p of LRFApp.state.plan.plantings) { const r = e.calc(p); if (r && r.harvestDays > 0 && e.pickingOn(p, r, date)) beds.add(p.bedId); }
  return [...beds].filter(id => { const b = e.bedOf(id); return b && b.active !== false; }).sort();
})()"""
SHEET = """() => {
  const host = document.getElementById('printSheet'), sheet = host && host.querySelector('[data-hook=crew-map-sheet]');
  if (!sheet) return null;
  const fills = [...sheet.querySelectorAll('.crew-bed')].map(el => getComputedStyle(el).fill);
  const grey = c => { const m = c.match(/\\d+/g); return !m || (m[0] === m[1] && m[1] === m[2]); };
  return { listed: [...sheet.querySelectorAll('.crew-list tbody tr')].map(tr => tr.dataset.bed).sort(), discs: sheet.querySelectorAll('.crew-disc').length,
    numbers: [...sheet.querySelectorAll('.crew-n')].map(td => +td.textContent), pages: sheet.querySelectorAll('.crew-page').length,
    firstPage: sheet.querySelector('.crew-page').querySelectorAll('.crew-list tbody tr').length, ink: fills.every(grey), photo: !!sheet.querySelector('image') };
}"""


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 900}, service_workers="block")
    page = context.new_page()
    page.set_default_timeout(20000)
    try:
        page.goto(url)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate("() => { window.printed = 0; window.print = () => { window.printed += 1; }; }")
        page.evaluate("LRFApp.setView('map'); LRFApp.setDate(new Date(LRFApp.planYear(), 4, 12))")
        page.wait_for_timeout(500)
        check("Print for the crew shows with the Map", page.is_visible("[data-hook=crew-print-map]"))
        page.click("[data-hook=crew-print-map]")
        got = page.evaluate(SHEET)
        want = page.evaluate(EXPECTED)
        check("the print window is asked for", page.evaluate("window.printed") == 1)
        check("the map sheet lists every bed with field work on the day, each once, and no other", got and got["listed"] == want and len(want) > 0, [got and got["listed"][:5], want[:5]])
        check("each listed bed has one numbered disc on the map, numbered from 1", got and got["discs"] == len(want) and got["numbers"] == list(range(1, len(want) + 1)), got and [got["discs"], got["numbers"][:5]])
        check("ink only: beds white or grey, no farm photo", got and got["ink"] and not got["photo"], got)
        check("a short day: one page", got and (len(want) > 12 or got["pages"] == 1), got and got["pages"])

        # a day with more than 18 beds at work: the season's busiest
        busiest = page.evaluate("""(() => { const y = LRFApp.planYear(); let best = null, n = -1;
          for (let m = 4; m <= 9; m++) for (let d = 1; d <= 28; d += 3) { const at = new Date(y, m, d), k = LRFCrewSheet.fieldWork(at).beds.length; if (k > n) { n = k; best = +at; } }
          return { at: best, n }; })()""")
        if busiest["n"] > 18:
            page.evaluate("t => LRFApp.setDate(new Date(t))", busiest["at"])
            page.wait_for_timeout(300)
            page.click("[data-hook=crew-print-map]")
            got = page.evaluate(SHEET)
            check("past 18 jobs the list carries on to a second page, the map on the first", got and got["pages"] == 2 and 0 < got["firstPage"] <= 18 and len(got["listed"]) == busiest["n"], got and [got["pages"], got["firstPage"], len(got["listed"])])
        else:
            check("the made-up farm has a day with more than 18 beds at work", False, busiest)

        page.evaluate("LRFApp.setView('sow')")
        page.wait_for_timeout(200)
        check("not shown away from the Map", not page.is_visible("[data-hook=crew-print-map]"))

        # the bench sheet: the week, today marked
        page.evaluate("() => { const t = new Date(LRFApp.planYear(), 4, 12); LRFApp.today = () => LRFEngine.d2s(t); LRFApp.setDate(t); LRFApp.setView('trays'); }")
        page.wait_for_timeout(400)
        check("Print for the crew is on the Nursery page", page.is_visible("[data-hook=crew-print-bench]"))
        page.click("[data-hook=crew-print-bench]")
        bench = page.evaluate("""(() => { const s = document.querySelector('#printSheet [data-hook=crew-bench-sheet]'); if (!s) return null;
          const today = '2027-05-12'.replace('2027', String(LRFApp.planYear()));
          const sowToday = LRFSowView.figures().list.filter(l => l.kind !== 'direct' && l.date === today && !l.skipped).length;
          return { rows: s.querySelectorAll('.crew-week tbody tr').length, marked: s.querySelectorAll('tr.crew-today').length, sowToday, title: s.querySelector('h1').textContent }; })()""")
        check("the bench sheet is the week of the day", bench and "May 10" in bench["title"], bench)
        check("today's rows are marked, and only today's", bench and bench["marked"] >= bench["sowToday"] and bench["marked"] < bench["rows"], bench)
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
