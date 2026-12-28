"""The field's sheet (#1310): a day's sheet holds every bed with work in the field that day and no other, says how far apart rows and plants
stand only where the plan's rows fit the bed, and no page of it is fuller than the paper.
usage: python3 -I field_sheet_check.py <app-dir>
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


# the day's beds worked out apart from the sheet: what is sown in the ground, planted out, moved out or cleared that day
EXPECTED = """iso => {
  const A = LRFApp, E = LRFEngine, e = A.state.engine, beds = new Set(), on = id => { const b = e.bedOf(id); return b && b.active !== false && e.gardenOf(b).active !== false; };
  for (const l of LRFSowView.figures().list) if (l.kind === 'direct' && l.date === iso) for (const m of l.open) beds.add(m.p.bedId);
  for (const j of LRFSowView.jobs()) if (['plant', 'move'].includes(j.section) && j.date === iso && !j.passed) for (const m of j.open) beds.add(m.p.bedId);
  for (const p of A.state.plan.plantings) { const r = e.calc(p), rem = r && e.removalOf(p, r); if (rem && !rem.actual && !['never-in-ground', 'bench'].includes(rem.kind) && E.validDate(rem.out) && E.d2s(rem.out) === iso) beds.add(p.bedId); }
  return [...beds].filter(on).sort();
}"""
DRAWN = """list => {
  const uniq = a => [...new Set(a)].sort(), out = {};
  const host = LRFPaper.lay(h => LRFFieldSheet.draw(h, 'field', list));
  for (const iso of list) {
    const pages = [...host.querySelectorAll(`[data-day="${iso}"]`)];
    out[iso] = { listed: uniq(pages.flatMap(p => [...p.querySelectorAll('[data-hook=field-line]')].flatMap(l => l.dataset.beds.split(' ')))),
      black: uniq(pages.flatMap(p => [...p.querySelectorAll('[data-on=true]')].map(b => b.dataset.bed))) };
  }
  return out;
}"""
# pages where something stands past the paper's edge or on the foot, over a run of days
FULL = """list => { const bad = [];
  LRFPaper.lay(h => { LRFFieldSheet.draw(h, 'field', list);
    for (const p of h.children) { const at = p.getBoundingClientRect(), foot = p.querySelector('footer').getBoundingClientRect().top;
      for (const el of p.querySelectorAll('.np-pr-row > *, .np-pr-cell text, .np-pr-name *, .np-pr-at text, .np-pr-gardens text')) { const r = el.getBoundingClientRect();
        if (r.width && (r.right > at.right - 30 || r.left < at.left + 30 || r.bottom > foot + 1)) { bad.push([p.dataset.day, el.textContent.slice(0, 30)]); break; } } } });
  return bad; }"""


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 900}, service_workers="block")
    page = context.new_page()
    page.set_default_timeout(20000)
    page.clock.set_fixed_time("2027-04-13T12:00:00Z")
    try:
        page.goto(url)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        # seed stock is read after the page is ready, and a sowing ticked before it is in is refused on purpose ("still loading")
        page.wait_for_function("(() => { const s = LRFApp.state; return !!s.plan.seedInventory || s.inventoryRead === 'ready'; })()")
        page.evaluate("() => { window.printed = 0; window.print = () => { window.printed += 1; }; }")

        days = page.evaluate("LRFFieldSheet.days()")
        busy = page.evaluate("LRFFieldSheet.days().map(d => [LRFFieldSheet.lines(d).length, d]).sort((a, b) => b[0] - a[0]).slice(0, 6).map(x => x[1])")
        shared = page.evaluate("LRFFieldSheet.days().filter(d => LRFFieldSheet.lines(d).some(l => l.several)).slice(0, 6)")
        look = sorted(set(busy + shared + days[::12]))
        drawn = page.evaluate(DRAWN, look)
        want = {d: page.evaluate(EXPECTED, d) for d in look}
        wrong = [d for d in look if drawn[d]["listed"] != want[d]]
        check("a day's sheet lists every bed with work in the field that day, and no other", want and all(want.values()) and not wrong, [(d, drawn[d]["listed"][:5], want[d][:5]) for d in wrong[:2]])
        check("a bed drawn black is one of the day's", all(drawn[d]["black"] and set(drawn[d]["black"]) <= set(want[d]) for d in look), look)
        full = page.evaluate(FULL, look)
        check("nothing stands past the edge of a page or on its foot", not full, full[:4])

        # rows as the plan has them where they fit; two rows of tomatoes that do not fit stand 20 in apart; otherwise a line to write on
        lays = page.evaluate("""() => {
          const A = LRFApp, eng = A.state.engine, y = A.planYear(), key0 = A.contentKey(), crops = eng.crops().filter(c => !c.micro);
          const tom = crops.find(c => /tomato/i.test(c.name)), other = crops.find(c => /^lettuce/i.test(c.name)), once = crops.find(c => /^(kale|beet|radish)/i.test(c.name));
          const g = A.state.plan.gardens.find(g => g.active !== false && A.state.plan.beds.some(b => b.gardenId === g.id && eng.isSoilBed(b)));
          const bed = (n, w) => ({ id: 'fs-' + n, gardenId: g.id, bed: String(90 + n), type: 'RB', l: 40, w, active: true }), at = `${y}-06-01`;
          const plant = (id, crop, n, rowSp, more) => ({ id: 'fs-' + id, cropId: crop.id, bedId: 'fs-' + n, date: at, ft: 40, rowSp, inRow: 12, harvestEnd: `${y}-09-24`, turnover: 2, ...more });
          const beds = [bed(1, 4), bed(2, 4), bed(3, 4), bed(4, 4), bed(5, 4)];
          const ps = [plant('a', other, 1, 12), plant('b', once, 2, 12), plant('c', tom, 3, 48), plant('d', tom, 4, 24, { ft: 20 }), plant('e', tom, 4, 24, { ft: 20, startFt: 20 })];
          const own = (A.state.plan.crops || []).find(c => c.id === once.id) || null;
          const ok = A.commit('Stage the field sheet', [{ kind: 'crop', before: own, after: { ...(own || { id: once.id }), rowsPerBed: 5 } }, ...beds.map(b => ({ kind: 'bed', before: null, after: b })), ...ps.map(p => ({ before: null, after: p }))], { unchecked: true });
          const all = LRFFieldSheet.days().flatMap(d => LRFFieldSheet.lines(d).filter(l => l.beds.some(b => b.id.startsWith('fs-'))));
          const laid = n => all.filter(l => l.lay && l.beds[0].id === 'fs-' + n).map(l => [l.lay.rows, l.lay.gap, l.lay.inRow]), out = n => all.filter(l => ['Pull out', 'Clear'].includes(l.did) && l.beds.some(b => b.id === 'fs-' + n));
          const res = { ok: !!ok, fits: laid(1), tight: laid(2), tomato: laid(3), one: laid(4), out: out(4).length, shares: out(3)[0] && out(3)[0].beds.map(b => b.id).filter(id => id.startsWith('fs-')).sort() };
          A.undo(); res.undone = A.contentKey() === key0; return res; }""")
        check("rows stand as the plan has them where they fit the bed; where they do not, the sheet leaves a line, and two rows of tomatoes stand 20 in apart",
              lays["ok"] and lays["fits"] == [[4, 12, 12]] and lays["tight"] == [[5, 0, 12]] and lays["tomato"] == [[2, 20, 12]], lays)
        check("one variety planned twice in a bed is one line to plant and one to pull out, and beds of one crop to pull out share it", lays["one"] == [[2, 24, 12]] and lays["out"] == 1 and lays["shares"] == ["fs-3", "fs-4"] and lays["undone"], lays)

        done = page.evaluate("""() => {
          const A = LRFApp, key0 = A.contentKey(), l = LRFSowView.figures().list.find(l => l.kind === 'direct' && !l.skipped && l.state === 'open' && l.date <= A.today()), ids = l.open.map(m => m.p.bedId);
          const on = () => LRFFieldSheet.lines(l.date).filter(x => x.did === 'Sow' && x.beds.some(b => ids.includes(b.id))).length, before = on();
          const rec = A.recordWork(l.open.map(m => ({ id: m.p.id, kind: m.s.kind })), { date: l.date, follow: false }), after = on(); A.undo();
          return { rec: !!rec, before, after, back: on(), clean: A.contentKey() === key0 }; }""")
        check("a sowing recorded done is left off", done["rec"] and done["before"] > done["after"] and done["back"] == done["before"] and done["clean"], done)
        off = page.evaluate("""() => {
          const A = LRFApp, key0 = A.contentKey(), all = () => LRFFieldSheet.days().flatMap(d => LRFFieldSheet.lines(d)), g = all()[0].garden, n = () => all().filter(l => l.garden.id === g.id).length, before = n();
          A.commit('Switch garden off for check', [{ kind: 'garden', before: g, after: { ...g, active: false } }], { unchecked: true }); const gone = n(); A.undo();
          return { before, gone, back: n(), clean: A.contentKey() === key0 }; }""")
        check("a garden switched off has no work on the sheet", off["before"] > 0 and off["gone"] == 0 and off["back"] == off["before"] and off["clean"], off)

        page.evaluate("day => LRFPrint.open('field', { day })", busy[0])
        shown = page.locator("#printCard .np-pr-page").count()
        page.locator("[data-hook=print-go]").click()
        went = page.evaluate("[window.printed, document.querySelectorAll('#printSheet [data-hook=field-sheet]').length]")
        check("Print sends the pages the window shows", shown > 0 and went == [1, shown], [shown, went])
        page.locator("#printCard [data-sheet=nursery]").click()
        check("the window turns to the Nursery's sheet for the same day", page.locator("#printCard [data-hook=print-go], #printCard [data-hook=print-next]").count() == 1 and page.locator("#printCard [data-hook=field-sheet]").count() == 0)
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
