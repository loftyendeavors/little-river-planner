"""The crew's sheets (#269): the map sheet holds every bed with field work on the day (sow in the ground, transplant, harvest),
each once with a numbered disc, and nothing else; past 18 the list carries on to a second page; ink only. The bench sheet holds
the week, with today's rows marked. "Print for the crew" shows with the Map, "Print week list" on the Nursery page.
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


# the day's field work worked out apart from the sheet: the beds of the plantings sown in the ground, planted out, first picked or cleared that day
EXPECTED = """(() => {
  const e = LRFApp.state.engine, date = LRFApp.state.date, key = LRFEngine.d2s(date), beds = new Set();
  for (const l of LRFSowView.figures().list) if (l.kind === 'direct' && l.date === key && !l.skipped) for (const m of l.members) beds.add(m.p.bedId);
  for (const j of LRFSowView.jobs()) if (j.section === 'plant' && j.date === key && !j.skipped && !j.passed) for (const m of j.members) beds.add(m.p.bedId);
  for (const p of LRFApp.state.plan.plantings) { const r = e.calc(p); if (!r || !(r.harvestDays > 0) || !e.pickingOn(p, r, date)) continue;
    const w = e.pickWindows(p, r); if (w.some(([a]) => LRFEngine.d2s(a) === key) || LRFEngine.d2s(w[w.length - 1][1]) === key) beds.add(p.bedId); }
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
        picking = page.evaluate("""(() => { const e = LRFApp.state.engine, date = LRFApp.state.date, key = LRFEngine.d2s(date), work = LRFCrewSheet.fieldWork(date), disc = new Set(work.beds.map(b => b.bed.id)), beds = new Set();
          for (const p of LRFApp.state.plan.plantings) { const r = e.calc(p); if (r && r.harvestDays > 0 && e.pickingOn(p, r, date) && !disc.has(p.bedId) && e.bedOf(p.bedId).active !== false) beds.add(p.bedId); }
          const line = document.querySelector('#printSheet [data-hook=crew-picking]'); return { n: beds.size, line: line ? line.textContent : '' }; })()""")
        check("beds picked as on other days are one line, counted, with no disc", (picking["n"] == 0 and not picking["line"]) or f"{picking['n']} bed" in picking["line"], picking)
        check("a short day: one page", got and (len(want) > 12 or got["pages"] == 1), got and got["pages"])

        # a long day: the list carries on to a second page and the map stays on the first (the page's room made small to see it)
        split = page.evaluate("""(() => { const y = LRFApp.planYear(); let at = null, n = -1;
          for (let m = 3; m <= 9; m++) for (let d = 1; d <= 28; d += 2) { const t = new Date(y, m, d), k = LRFCrewSheet.fieldWork(t).beds.length; if (k > n) { n = k; at = t; } }
          const all = n, el = LRFCrewSheet.mapSheet(at, { firstPage: 3 }), pages = el.querySelectorAll('.crew-page');
          return { all, pages: pages.length, first: pages[0].querySelectorAll('.crew-list tbody tr').length, maps: pages[0].querySelectorAll('svg').length + (pages[1] ? pages[1].querySelectorAll('svg').length * 10 : 0),
            numbers: [...el.querySelectorAll('.crew-n')].map(td => +td.textContent) }; })()""")
        check("past the page's room the list carries on to a second page, numbered on, the map on the first only", split["all"] > 3 and split["pages"] == 2 and split["first"] == 3 and split["maps"] == 1 and split["numbers"] == list(range(1, split["all"] + 1)), split)

        page.evaluate("LRFApp.setView('sow')")
        page.wait_for_timeout(200)
        check("not shown away from the Map", not page.is_visible("[data-hook=crew-print-map]"))

        # the bench sheet: the week, today marked
        page.evaluate("() => { const t = new Date(LRFApp.planYear(), 4, 12); LRFApp.today = () => LRFEngine.d2s(t); LRFApp.setDate(t); LRFApp.setView('trays'); }")
        page.wait_for_timeout(400)
        page.click("#nuPrint")
        check("The list alone is under Print on the Nursery page", page.is_visible("[data-hook=crew-print-bench]"))
        page.click("[data-hook=crew-print-bench]")
        bench = page.evaluate("""(() => { const s = document.querySelector('#printSheet [data-hook=crew-bench-sheet]'); if (!s) return null;
          const today = '2027-05-12'.replace('2027', String(LRFApp.planYear()));
          const sowToday = LRFSowView.figures().list.filter(l => l.kind !== 'direct' && l.date === today && !l.skipped).length;
          return { rows: s.querySelectorAll('.crew-week tbody tr').length, marked: s.querySelectorAll('tr.crew-today').length, sowToday, title: s.querySelector('h1').textContent }; })()""")
        check("the bench sheet is the week of the day", bench and "May 10" in bench["title"], bench)
        words = page.evaluate('''() => { const s = document.querySelector('#printSheet [data-hook=crew-bench-sheet]'), V = LRFSowView, days = new Set(), m = LRFTrays.monday(LRFApp.today());
          for (let i = 0; i < 7; i++) days.add(LRFTrays.add(m, i));
          const [sow, out] = [...s.querySelectorAll('.crew-week')].map(x => [...x.querySelectorAll('tbody tr')].map(r => r.textContent));
          const own = V.figures().list.filter(l => l.kind !== 'direct' && days.has(l.date) && !l.skipped), bulbs = V.jobs().filter(j => j.section === 'plant' && days.has(j.date) && j.members.every(x => !x.r.plannedSow));
          return { sow: sow.length, own: own.length, unsaid: own.filter(l => !sow.some(t => t.includes(l.name) && t.includes(V.handling(l)))).map(l => l.key), bulbs: bulbs.length, listed: bulbs.filter(j => out.some(t => t.includes(j.name))).map(j => j.name) }; }''')
        check("it says how much of each sowing in the list's own words, and nothing that never stood on a bench", words["sow"] == words["own"] > 0 and not words["unsaid"] and not words["listed"], words)
        check("today's rows are marked, and only today's", bench and bench["marked"] >= bench["sowToday"] and bench["marked"] < bench["rows"], bench)

        # #444: crew sheet lists one Pull out line per crop per bed on removalOf().out, keeps Clear X for clears-at-harvest,
        # includes LRFWeek.nextHere on soil beds, never says what is next on container groups, and never prints retired words.
        out_check = page.evaluate("""() => {
          const A = LRFApp, E = LRFEngine, W = LRFWeek, eng = A.state.engine, key0 = A.contentKey();
          const soilPull = A.state.plan.plantings.map(p => {
            const r = eng.calc(p);
            if (!r || !eng.isSoilBed(r.b) || r.b.active === false) return null;
            const rem = eng.removalOf(p, r);
            if (!rem || rem.kind !== 'pull' || !E.validDate(rem.out)) return null;
            const next = W.nextHere(eng, p, r, { rem });
            return next === 'Nothing planned here after this' ? { p, r, rem, next } : null;
          }).filter(Boolean)[0];
          const realBed = soilPull ? LRFCrewSheet.fieldWork(soilPull.rem.out).beds.find(x => x.bed.id === soilPull.r.b.id) : null;
          const realTitle = soilPull ? W.pullOutTitle(soilPull.r.c.name) : '';
          const realHits = realBed ? realBed.jobs.filter(j => j.what === realTitle) : [];

          const ctPull = A.state.plan.plantings.map(p => {
            const r = eng.calc(p);
            if (!r || !r.ct || r.b.active === false) return null;
            const rem = eng.removalOf(p, r);
            return rem && rem.kind === 'containers' && E.validDate(rem.out) ? { p, r, rem } : null;
          }).filter(Boolean)[0];
          const ctBed = ctPull ? LRFCrewSheet.fieldWork(ctPull.rem.out).beds.find(x => x.bed.id === ctPull.r.b.id) : null;
          const ctTitle = ctPull ? W.pullOutTitle(ctPull.r.c.name) : '';
          const ctHits = ctBed ? ctBed.jobs.filter(j => j.what === ctTitle) : [];

          // Staged Nov 24 scenario: two Tomato plantings on one bed -> one Pull out line; followed bed; crowded bed; Clear crop (pattern once).
          const y = A.planYear();
          const tom = eng.crops().find(c => /^tomato$/i.test(c.name)) || eng.crops().find(c => /tomato/i.test(c.name));
          const letC = eng.crops().find(c => /^lettuce$/i.test(c.name)) || eng.crops().find(c => /lettuce/i.test(c.name) && c.id !== tom.id);
          const onceCrop = eng.crops().find(c => c.id !== tom.id && c.id !== letC.id && !c.micro && !eng.isPerennial(c) && !eng.isCoverCrop(c) && c.material !== 'bulb');
          const house = A.state.plan.gardens.find(g => g.active !== false && A.state.plan.beds.some(b => b.gardenId === g.id && eng.isSoilBed(b)));
          const mkBed = (id, n) => ({ id, gardenId: house.id, bed: String(n), type: 'RB', l: 50, w: 3, active: true });
          const beds = [mkBed('cs444-1', 96), mkBed('cs444-2', 97), mkBed('cs444-3', 98), mkBed('cs444-4', 99)];
          const ps = [
            { id: 'cs444-t1', cropId: tom.id, bedId: 'cs444-1', date: `${y}-05-01`, ft: 25, harvestEnd: `${y}-11-24`, turnover: 2 },
            { id: 'cs444-t2', cropId: tom.id, bedId: 'cs444-1', date: `${y}-05-01`, ft: 25, harvestEnd: `${y}-11-24`, turnover: 2 },
            { id: 'cs444-f1', cropId: tom.id, bedId: 'cs444-2', date: `${y}-05-01`, ft: 50, harvestEnd: `${y}-11-24`, turnover: 7 },
            { id: 'cs444-f2', cropId: letC.id, bedId: 'cs444-2', date: `${y}-12-02`, ft: 50, harvestEnd: `${y}-12-30` },
            { id: 'cs444-c1', cropId: tom.id, bedId: 'cs444-3', date: `${y}-05-01`, ft: 50, harvestEnd: `${y}-11-24`, turnover: 7 },
            { id: 'cs444-c2', cropId: letC.id, bedId: 'cs444-3', date: `${y}-11-26`, ft: 50, harvestEnd: `${y}-12-30` },
            { id: 'cs444-o1', cropId: onceCrop.id, bedId: 'cs444-4', date: `${y}-09-01`, ft: 50, harvestEnd: `${y}-11-24`, turnover: 2 }
          ];
          const ok = A.commit('Stage #444 crew sheet check', [
            ...A.sellOps(onceCrop.id, { pattern: 'once' }),
            ...beds.map(b => ({ kind: 'bed', before: null, after: b })),
            ...ps.map(p => ({ before: null, after: p }))
          ], { unchecked: true });
          const dNov = E.s2d(`${y}-11-24`);
          const wNov = LRFCrewSheet.fieldWork(dNov);
          const sheetEl = LRFCrewSheet.mapSheet(dNov);
          const sheetText = sheetEl.textContent || '';
          const jobsOf = id => (wNov.beds.find(b => b.bed.id === id) || { jobs: [] }).jobs;
          const res = {
            realOk: realHits.length === 1 && realHits[0].amount === 'Nothing planned here after this',
            realHits,
            ctOk: ctHits.length === 1 && !/next here|nothing planned|already in|before the|nothing follows|day out/i.test(ctHits[0].amount || ''),
            ctHits,
            ok,
            tomTitle: W.pullOutTitle(tom.name),
            letName: W.cropName(letC.name),
            onceName: onceCrop.name,
            b1: jobsOf('cs444-1'),
            b2: jobsOf('cs444-2'),
            b3: jobsOf('cs444-3'),
            b4: jobsOf('cs444-4'),
            badWords: /nothing follows|day out/i.test(sheetText)
          };
          A.undo();
          res.undone = A.contentKey() === key0;
          return res;
        }""")
        check("crew sheet lists a soil crop on its day out once as Pull out <Crop> plants with Nothing planned here after this",
              out_check["realOk"], out_check["realHits"])
        check("crew sheet never prints what is next on a container group",
              out_check["ctOk"], out_check["ctHits"])
        check("crew sheet deduplicates two plantings of the same crop in one bed to one Pull out line, prints exact nextHere sentences, keeps Clear X for clears-at-harvest, and uses no retired words",
              out_check["ok"] and out_check["undone"] and not out_check["badWords"]
              and len(out_check["b1"]) == 1 and out_check["b1"][0] == {"what": out_check["tomTitle"], "amount": "Nothing planned here after this"}
              and len(out_check["b2"]) == 1 and out_check["b2"][0] == {"what": out_check["tomTitle"], "amount": f"Next here: {out_check['letName']}, Dec 2"}
              and len(out_check["b3"]) == 1 and out_check["b3"][0] == {"what": out_check["tomTitle"], "amount": f"{out_check['letName']} goes in Nov 26, before the 7 turnover days are over"}
              and len(out_check["b4"]) == 1 and out_check["b4"][0]["what"] == f"Clear {out_check['onceName']}",
              out_check)
        # #610: a sowing recorded done is not printed again, and a garden switched off puts nothing on the crew sheet
        clk_ctx = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 900}, service_workers="block")
        clk_page = clk_ctx.new_page()
        clk_page.set_default_timeout(20000)
        clk_page.clock.install(time="2027-04-13T12:00:00Z")
        clk_page.goto(url)
        clk_page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        # seed stock is read after the page is ready, and a sowing ticked before it is in is refused on purpose ("still loading")
        clk_page.wait_for_function("(() => { const s = LRFApp.state; return !!s.plan.seedInventory || s.inventoryRead === 'ready'; })()")
        done_check = clk_page.evaluate("""() => {
          const A = LRFApp, E = LRFEngine, V = LRFSowView, CS = LRFCrewSheet, now = A.today(), key0 = A.contentKey();
          const directByDate = new Map();
          for (const l of V.figures().list) {
            if (l.kind !== 'direct' || l.skipped || l.state !== 'open' || l.date > now) continue;
            if (!directByDate.has(l.date)) directByDate.set(l.date, []);
            directByDate.get(l.date).push(l);
          }
          const pickDay = [...directByDate.entries()].find(([, ls]) => ls.length >= 2) || [...directByDate.entries()][0];
          if (!pickDay) return { found: false };
          const [iso, lines] = pickDay, d = E.s2d(iso), target = lines[0];
          const sowCount = () => CS.fieldWork(d).beds.reduce((n, b) => n + b.jobs.filter(j => j.what.startsWith('Sow ')).length, 0);
          const before = sowCount();
          const rec = A.recordWork(target.open.map(m => ({ id: m.p.id, kind: m.s.kind })), { date: iso, follow: false });
          const after = sowCount();
          A.undo();
          const back = sowCount();
          // Also check bench sheet omits a recorded nursery sowing
          const benchLine = V.figures().list.find(l => l.kind !== 'direct' && !l.skipped && l.state === 'open' && l.date <= now && V.seen(l));
          let benchBefore = 0, benchAfter = 0, benchBack = 0;
          if (benchLine) {
            const bd = E.s2d(benchLine.date);
            const countBench = () => CS.benchSheet(bd).querySelectorAll('.crew-week')[0].querySelectorAll('tbody tr').length;
            benchBefore = countBench();
            A.recordWork(benchLine.open.map(m => ({ id: m.p.id, kind: m.s.kind })), { date: benchLine.date, follow: false });
            benchAfter = countBench();
            A.undo();
            benchBack = countBench();
          }
          return { found: true, iso, rec: !!rec, members: target.members.length, before, after, back, benchBefore, benchAfter, benchBack, clean: A.contentKey() === key0 };
        }""")
        clk_ctx.close()
        check("a direct sowing recorded done is left off the crew map sheet, and a recorded bench sowing off the bench sheet",
              done_check["found"] and done_check["rec"] and done_check["after"] == done_check["before"] - done_check["members"] and done_check["back"] == done_check["before"]
              and done_check["benchBefore"] > 0 and done_check["benchAfter"] == done_check["benchBefore"] - 1 and done_check["benchBack"] == done_check["benchBefore"] and done_check["clean"],
              done_check)

        garden_check = page.evaluate("""() => {
          const A = LRFApp, E = LRFEngine, CS = LRFCrewSheet, y = A.planYear(), key0 = A.contentKey();
          const g = A.state.plan.gardens.find(x => x.active !== false && A.state.plan.beds.some(b => b.gardenId === x.id && b.active !== false && A.state.plan.plantings.some(p => p.bedId === b.id)));
          if (!g) return { found: false };
          const gBeds = new Set(A.state.plan.beds.filter(b => b.gardenId === g.id).map(b => b.id));
          const scan = () => {
            let jobs = 0, also = 0, picking = 0;
            for (let dt = new Date(y, 0, 1); dt.getFullYear() === y; dt = E.addDays(dt, 1)) {
              const w = CS.fieldWork(dt);
              for (const b of w.beds) if (gBeds.has(b.bed.id)) jobs += b.jobs.length;
              for (const a of w.also) if (gBeds.has(a.bed.id)) also += 1;
              if (w.picking.some(x => x.garden === g.name)) picking += 1;
            }
            return { jobs, also, picking };
          };
          const before = scan();
          A.commit('Switch garden off for check', [{ kind: 'garden', before: g, after: { ...g, active: false } }], { unchecked: true });
          const off = scan();
          A.undo();
          const back = scan();
          return { found: true, garden: g.name, before, off, back, clean: A.contentKey() === key0 };
        }""")
        check("with a garden switched off, the crew sheet has no row of it; switched back on, its rows return",
              garden_check["found"] and garden_check["before"]["jobs"] > 0
              and garden_check["off"] == {"jobs": 0, "also": 0, "picking": 0}
              and garden_check["back"] == garden_check["before"] and garden_check["clean"],
              garden_check)
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
