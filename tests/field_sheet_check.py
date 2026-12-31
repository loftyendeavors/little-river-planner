"""The field's sheet (#1310): a day's sheet holds every bed with work in the field that day and no other, says how far apart rows and plants
stand only where the plan's rows fit the bed, and no page of it is fuller than the paper. What waits for its bed stands apart with no box, a
bed is cleared before it is planted, and a grower's note is on the crew's sheets only where it was shared, as it was shared (#755).
usage: python3 -I field_sheet_check.py <app-dir>
"""
import functools
import http.server
import json
import os
import re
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
    out[iso] = { listed: uniq(pages.flatMap(p => [...p.querySelectorAll('[data-hook=field-line], [data-hook=field-held]')].flatMap(l => l.dataset.beds.split(' ')))),
      ready: uniq(pages.flatMap(p => [...p.querySelectorAll('[data-hook=field-line]')].flatMap(l => l.dataset.beds.split(' ')))),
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
        waiting = page.evaluate("LRFFieldSheet.days().filter(d => LRFFieldSheet.held(d).length)")
        look = sorted(set(busy + shared + waiting[:6] + days[::12]))
        drawn = page.evaluate(DRAWN, look)
        want = {d: page.evaluate(EXPECTED, d) for d in look}
        wrong = [d for d in look if drawn[d]["listed"] != want[d]]
        check("a day's sheet lists every bed with work in the field that day, and no other", want and all(want.values()) and not wrong, [(d, drawn[d]["listed"][:5], want[d][:5]) for d in wrong[:2]])
        check("a bed drawn black is one of the day's", all(set(drawn[d]["black"]) <= set(drawn[d]["ready"]) and bool(drawn[d]["black"]) == bool(drawn[d]["ready"]) for d in look), look)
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

        # beds shared by rows: what stands in the other row is not planted over, and a planting across the bed is not called one row
        sides = page.evaluate("""() => {
          const A = LRFApp, eng = A.state.engine, y = A.planYear(), key0 = A.contentKey(), crops = eng.crops().filter(c => !c.micro), find = re => crops.find(c => re.test(c.name));
          const one = find(/^lettuce/i), two = find(/^kale/i), three = find(/^(sweet )?pepper|^basil|^tomato/i), g = A.state.plan.gardens.find(g => g.active !== false && A.state.plan.beds.some(b => b.gardenId === g.id && eng.isSoilBed(b))), at = `${y}-06-03`;
          const bed = n => ({ id: 'ss-' + n, gardenId: g.id, bed: String(80 + n), type: 'RB', l: 40, w: 4, active: true });
          const plant = (id, crop, n, more, rows) => ({ id: 'ss-' + id, cropId: crop.id, bedId: 'ss-' + n, date: at, ft: 40, rowsPerBed: 2, rowSp: 24, inRow: 12, harvestEnd: `${y}-09-24`, turnover: 2, ...more, ...(rows ? { bedLayout: { v: 1, groupId: 'split:ss-' + n, rowStart: rows[0], rowCount: rows[1], startFt: rows[2] } } : {}) });
          const beds = [1, 2, 3].map(bed), many = Array.from({ length: 16 }, (_, i) => bed(4 + i));
          const ps = [plant('a', one, 1, {}, [1, 1, 0]), plant('b', one, 2, { ft: 20 }, [0, 1, 0]), plant('c', two, 2, { ft: 20 }, [1, 1, 0]), plant('d', three, 2, { ft: 20 }, [0, 2, 20]), plant('e', one, 3, { inRow: 36 }), ...many.map((b, i) => plant('m' + i, one, 4 + i, { inRow: 15 }))];
          const ok = A.commit('Stage shared beds', [...beds, ...many].map(b => ({ kind: 'bed', before: null, after: b })).concat(ps.map(p => ({ before: null, after: p }))), { unchecked: true });
          const day = LRFFieldSheet.days().find(d => LRFFieldSheet.lines(d).some(l => ['Plant', 'Sow'].includes(l.did) && l.beds.some(b => b.id === 'ss-1'))), res = { ok: !!ok, day };
          LRFPaper.lay(h => { LRFFieldSheet.draw(h, 'field', LRFFieldSheet.days().filter(d => LRFFieldSheet.lines(d).some(l => l.lay && l.beds.some(b => b.id.startsWith('ss-')))));
            const cells = [...h.querySelectorAll('[data-hook=field-spacing]')], text = n => [...h.querySelectorAll(`[data-hook=field-line][data-beds="ss-${n}"]`)].map(l => l.textContent).join(' ');
            const of = n => cells.filter(c => new RegExp(`\\\\b${80 + n}\\\\b`).test(c.children[1].textContent));
            res.right = [/right row/.test(text(1)), of(1).map(c => new Set([...c.querySelectorAll('circle')].map(o => o.getAttribute('cx'))).size)];
            res.names = Object.fromEntries([...h.querySelectorAll('.np-pr-name')].filter(n => n.dataset.line.startsWith('ss-')).map(n => [n.dataset.line, n.textContent]));
            res.wide = of(3).map(c => [...c.querySelectorAll('text')].some(x => x.textContent === '36 in'));
            res.fits = cells.every(c => { const r = c.getBoundingClientRect(), foot = c.closest('.np-sheet').querySelector('footer').getBoundingClientRect().top, under = [...c.parentElement.querySelectorAll('[data-hook=field-spacing]')].filter(o => o !== c && o.offsetLeft === c.offsetLeft && o.offsetTop > c.offsetTop);
              return r.bottom <= foot + 1 && under.every(o => r.bottom <= o.getBoundingClientRect().top + 1) && [...c.querySelectorAll('p')].every(p => p.scrollWidth <= p.clientWidth + 1); });
            res.every = of(4).some(c => Array.from({ length: 16 }, (_, i) => String(84 + i)).every(n => c.children[1].textContent.includes(n))); });
          A.undo(); res.undone = A.contentKey() === key0; return res; }""")
        check("a planting in one row of two says which row, and its drawing plants that row alone", sides["ok"] and sides["right"][0] and sides["right"][1] == [1], sides)
        names = sides["names"]
        check("in a bed of several varieties each says its row, and one across the bed says both", "Left row" in names.get("ss-b", "") and "Right row" in names.get("ss-c", "") and "Both rows" in names.get("ss-d", ""), names)
        check("plants 36 in apart are drawn with that figure between them", sides["wide"] == [True], sides["wide"])
        check("a spacing for many beds names every one, inside its half of the page", sides["fits"] and sides["every"] and sides["undone"], sides)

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

        # what waits for its bed: a day ahead of time, and then on the day the bed is free
        HOLD = """bed => { const A = LRFApp, out = {}, day = LRFFieldSheet.days().find(d => LRFFieldSheet.held(d).some(l => l.did === 'Plant' && (!bed || l.beds[0].id === bed))), l = LRFFieldSheet.held(day).find(l => l.did === 'Plant');
          const box = '.np-sheet-box', all = (name, form, days) => LRFPaper.lay(h => window[name].draw(h, form, days)), of = l.jobs[0];
          const field = all('LRFFieldSheet', 'field', [day]), row = field.querySelector(`[data-hook=field-held][data-beds="${l.beds[0].id}"]`), week = all('LRFWeekSheet', 'week', [day]), bench = all('LRFNurserySheet', 'page', [day]).querySelector('[data-held]');
          const stands = A.state.engine.conflicts(of.p, of.r).filter(o => o.p && o.from <= of.r.field && o.through >= of.r.field).map(o => o.through), free = LRFEngine.d2s(LRFEngine.addDays(new Date(Math.max(...stands)), 1));
          const [, month, date] = free.split('-').map(Number), when = `${LRFUI.MONTHS ? LRFUI.MONTHS[month - 1].slice(0, 3) : LRFEngine.s2d(free).toLocaleDateString('en-US', { month: 'short' })} ${date}`, says = el => !!el && el.textContent.includes(when) && el.textContent.includes(String(l.n)) && !el.querySelector(box);
          return { day, bed: l.beds[0].id, free, field: says(row) && row.textContent.includes(l.garden.name), week: [...week.querySelectorAll('[data-hook=week-held]')].some(says), bench: says(bench),
            todo: LRFFieldSheet.lines(day).some(x => x.jobs.some(j => j.p.id === of.p.id)), said: field.querySelector('.np-pr-note') === null }; }"""
        hold = page.evaluate(HOLD, None)
        check("a job whose bed is still taken stands apart on all three sheets with its place, its amount and the day it can be done, and no box, with no note shared", hold["field"] and hold["week"] and hold["bench"] and not hold["todo"] and hold["said"], hold)
        page.clock.set_fixed_time(f"{hold['free']}T12:00:00Z")
        later = page.evaluate("([day, bed]) => ({ held: LRFFieldSheet.held(day).some(l => l.beds[0].id === bed), todo: LRFFieldSheet.lines(day).some(l => l.did === 'Plant' && l.beds[0].id === bed) })", [hold["day"], hold["bed"]])
        page.clock.set_fixed_time("2027-04-13T12:00:00Z")
        check("printed again once the bed is free, it is a job to do", later == {"held": False, "todo": True}, later)

        # out and in again on one day: tower after tower in walking order, each step a line and a box of its own, and what is done is off
        turn = page.evaluate("""() => {
          const A = LRFApp, F = LRFFieldSheet, key0 = A.contentKey(), isTower = l => !!l.jobs[0].r.tw, out = l => l.did === 'Pull out';
          const day = F.days().map(d => [d, F.lines(d).filter(isTower)]).find(([d, l]) => l.length > 9 && l.some(out) && l.some(x => x.did === 'Plant'))[0], towers = F.lines(day).filter(isTower), at = towers.map(l => +l.beds[0].bed);
          const pairs = [...new Set(at)].map(n => towers.filter(l => +l.beds[0].bed === n)), left = F.work().get(day).filter(j => j.did === 'Pull out');
          const pages = LRFPaper.lay(h => F.draw(h, 'field', [day])), rows = [...pages.querySelectorAll('[data-hook=field-line]')], boxes = rows.every(r => r.querySelectorAll(':scope > .np-sheet-box').length === 1);
          let together = true;
          for (const d of F.days()) {
            const both = F.lines(d).filter((l, i, all) => isTower(l) && i && out(all[i - 1]) && all[i - 1].beds[0] === l.beds[0]).map(l => l.beds[0].id);
            if (both.length) LRFPaper.lay(h => { F.draw(h, 'field', [d]); for (const id of both) together = together && new Set([...h.querySelectorAll(`[data-hook=field-line][data-beds="${id}"]`)].map(r => r.closest('.np-sheet'))).size === 1; });
          }
          const named = pairs.every(p => p.filter(out).every(l => left.some(j => j.bed.id === l.beds[0].id && j.r.c.vname === l.name && l.name)));
          const [one] = pairs.find(p => p.length > 1), was = pairs.findIndex(p => p[0] === one);
          A.commit('Staged as pulled out', one.jobs.map(j => ({ before: j.p, after: { ...j.p, done: { ...(j.p.done || {}), flip: day } } })), { unchecked: true });
          const after = F.lines(day).filter(l => isTower(l) && l.beds[0].id === one.beds[0].id).map(l => l.did); A.undo();
          const fresh = F.days().flatMap(d => F.lines(d).filter(isTower).map(l => [d, l])).find(([d, l]) => l.did === 'Plant' && !F.work().get(d).some(j => j.did === 'Pull out' && j.bed.id === l.beds[0].id));
          return { day, order: at.every((n, i) => !i || n >= at[i - 1]), out: pairs.every(p => p.findIndex(out) < 1), two: pairs.filter(p => p.length === 2).length, boxes, together, named, after, was, fresh: fresh && F.lines(fresh[0]).filter(l => l.beds.some(b => b.id === fresh[1].beds[0].id)).map(l => l.did), clean: A.contentKey() === key0 }; }""")
        check("a tower out and in again the same day is two lines in walking order, first what leaves by its variety, each with its box and both on one page",
              turn["order"] and turn["out"] and turn["two"] > 3 and turn["boxes"] and turn["together"] and turn["named"], turn)
        check("a step that is recorded leaves the other to do, and a tower with nothing in it has only its planting", turn["after"] == ["Plant"] and turn["fresh"] == ["Plant"] and turn["clean"], turn)

        rows = page.evaluate("""() => {
          const F = LRFFieldSheet, S = LRFSowView, bad = [], seen = [];
          for (const t of S.tasks().filter(t => t.id === 'direct' && t.line.open.length === 1 && t.state === 'open')) {
            const [m] = t.line.open, l = F.lines(t.due).find(x => x.did === 'Sow' && x.jobs.length === 1 && x.jobs[0].p.id === m.p.id && x.size);
            if (!l) continue;
            const paper = LRFPaper.lay(h => F.draw(h, 'field', [t.due])).querySelector(`[data-hook=field-line][data-did=Sow][data-beds="${m.p.bedId}"]`).textContent, said = S.rowsWords(l.size);
            seen.push(said);
            if (l.size.rows !== m.r.rows || Math.abs(l.size.rows * l.size.ft - m.r.rows * m.r.physicalLength) > 0.01 || !paper.includes(said) || !S.desk.handling(t).join(' ').includes(said)) bad.push([paper, said, S.desk.handling(t)]);
            if (seen.length > 12) break;
          }
          // several crops of one day in one bed, beside each other or one after another along it
          const e = LRFApp.state.engine, beds = new Map(); let mixed = 0;
          for (const p of LRFApp.state.plan.plantings) { const r = e.calc(p); if (r && r.b && r.rows && !r.tw) { const k = r.b.id + LRFEngine.d2s(r.field); beds.set(k, [...(beds.get(k) || []), { p, r }]); } }
          for (const list of beds.values()) { const x = list.length > 1 && S.rowsBy(list); if (!x) continue; mixed++; if (Math.abs(x.rows * x.ft - list.reduce((n, m) => n + m.r.rows * m.r.physicalLength, 0)) > 0.1) bad.push([S.rowsWords(x), list.map(m => m.p.id)]); }
          return { n: seen.length, mixed, bad }; }""")
        check("a sowing says the same rows and feet on the job and on paper, as many row-feet as the plan sows", rows["n"] > 5 and rows["mixed"] > 5 and not rows["bad"], rows)

        # notes: one shared at a time, on every sheet that holds the job
        page.evaluate("""() => {
          window.sheets = day => ['LRFFieldSheet:field', 'LRFWeekSheet:week', 'LRFNurserySheet:page', 'LRFNurserySheet:drawn'].map(x => { const [name, form] = x.split(':'); return LRFPaper.lay(h => window[name].draw(h, form, [day])); });
          window.job = key => LRFSowView.tasks().find(t => t.key === key);
          const all = LRFSowView.tasks().filter(t => t.state === 'open'), day = LRFSowView.tasks().filter(t => t.id === 'direct' && t.state === 'open').map(t => t.due).find(d => d >= LRFApp.today() && all.some(t => t.id === 'plugs' && t.due === d));
          window.pair = { day, tray: all.find(t => t.id === 'plugs' && t.due === day).key, bed: all.find(t => t.id === 'direct' && t.due === day).key };
        }""")
        NOTES = """([tray, bed]) => { const A = LRFApp, { pair } = window, set = (key, text, on) => { const items = () => job(key).items(); A.noteWork(items(), text); if (on) A.noteWork(items(), text, true); };
          set(pair.tray, 'Use the blue trays', tray); set(pair.bed, 'Leave marker at bed end', bed);
          const got = sheets(pair.day).map(s => [s.textContent.includes('Use the blue trays'), s.textContent.includes('Leave marker at bed end')]); A.noteWork(job(pair.tray).items(), ''); A.noteWork(job(pair.bed).items(), ''); return got; }"""
        none, first, second = page.evaluate(NOTES, [False, False]), page.evaluate(NOTES, [True, False]), page.evaluate(NOTES, [False, True])
        cleared = page.evaluate("sheets(pair.day).some(s => s.querySelector('[data-hook=sheet-note]'))")
        check("a note is on no sheet until it is shared; shared, it is on every sheet with its job, and the other job's note on none; cleared, it is gone",
              none == [[False, False]] * 4 and first == [[False, False], [True, False], [True, False], [True, False]] and second == [[False, True], [False, True], [False, False], [False, False]] and not cleared, [none, first, second, cleared])

        # by hand, on the job's own card: nothing is shared by writing, and other words are private again
        page.evaluate("() => { LRFApp.setView('sow'); LRFSowView.desk.show(pair.day); }")
        page.locator("[data-line]").and_(page.locator(f"[data-line=\"{page.evaluate('pair.bed')}\"]")).locator("[data-act=open]").first.click()
        page.locator("[data-hook=tasks-card-more]").click()
        note, share = page.locator("[data-hook=tasks-note]"), page.locator("[data-hook=note-share] button")
        SHARED = "(() => { const s = LRFSowView.desk.shared(job(pair.bed)); return s.length ? s[0] : ''; })()"
        steps = [share.is_visible()]
        note.fill("Leave marker at bed end")
        steps += [share.is_visible(), share.get_attribute("aria-checked"), page.evaluate(SHARED)]
        share.click()
        steps += [share.get_attribute("aria-checked"), page.evaluate(SHARED)]
        note.fill("Private words")
        steps += [share.get_attribute("aria-checked")]
        note.press("Enter")
        steps += [page.evaluate(SHARED), page.evaluate("LRFSowView.desk.says(job(pair.bed)).note")]
        check("the switch is there once a note is written, off until it is pressed, and off again for other words",
              steps == [False, True, "false", "", "true", "Leave marker at bed end", "false", "", "Private words"], steps)
        page.evaluate("LRFApp.undo()")
        back = page.evaluate(SHARED)
        page.evaluate("LRFApp.undo()")
        undone = page.evaluate(SHARED)
        page.evaluate("LRFApp.redo()")
        page.evaluate("() => LRFApp.saveNow()")
        page.reload()
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        kept = page.evaluate("LRFApp.state.plan.plantings.flatMap(p => Object.entries((p.tasks || {}).share || {}).map(([kind]) => LRFWeek.sharedOf(p, kind)))")
        check("Undo takes the sharing back by itself, and it is there again after the page is loaded anew", back == "Leave marker at bed end" and undone == "" and kept == ["Leave marker at bed end"], [back, undone, kept])

        # one job of two beds, one free and one still taken, each with a note of its own
        two = page.evaluate("""([day, bed]) => { const A = LRFApp, S = LRFSowView, { p, r } = LRFFieldSheet.held(day).find(l => l.beds[0].id === bed).jobs[0], e = A.state.engine;
          for (const b of A.state.plan.beds.filter(b => b.gardenId === r.b.gardenId && b.id !== bed)) {
            const grown = { ...p, done: { sow: LRFEngine.d2s(r.sow), harden: LRFEngine.d2s(LRFEngine.addDays(r.field, -5)) } }, q = { ...grown, id: 'staged-two', bedId: b.id };
            if (S.groundFree(q, e.calc(q))) continue;
            A.commit('Staged', [{ kind: 'planting', before: null, after: LRFWeek.withNote(q, 'field', 'Second bed') }, { kind: 'planting', before: p, after: LRFWeek.withNote(grown, 'field', 'First bed') }], { unchecked: true });
            const t = S.tasks().find(t => t.id === 'plant' && t.items().some(i => i.id === q.id));
            return { ids: [p.id, q.id], key: t.key, n: t.line.open.length, free: b.id };
          } }""", [hold["day"], hold["bed"]])
        OWN = "ids => ids.map(id => { const p = LRFApp.state.engine.planting(id); return [LRFWeek.noteOf(p, 'field'), LRFWeek.sharedOf(p, 'field')]; })"
        page.clock.set_fixed_time(f"{hold['day']}T12:00:00Z")
        page.evaluate("([day]) => { LRFApp.setView('sow'); LRFSowView.desk.show(day); }", [hold["day"]])
        page.locator(f"[data-line=\"{two['key']}\"] [data-act=open]").first.click()
        if not page.locator("[data-hook=tasks-note]").count() or not page.locator("[data-hook=tasks-note]").is_visible():
            page.locator("[data-hook=tasks-card-more]").click()
        shows, before = page.locator("[data-hook=tasks-note]").input_value(), page.evaluate(OWN, two["ids"])
        page.locator("[data-hook=note-share] button").click()
        on = page.evaluate(OWN, two["ids"])
        page.locator("[data-hook=note-share] button").click()
        off = page.evaluate(OWN, two["ids"])
        # the other bed's note is the one shared: it is read first, and off and on again it is still the only one
        other = page.evaluate("""([ids, shown]) => { const A = LRFApp, id = ids.find(id => LRFWeek.noteOf(A.state.engine.planting(id), 'field') !== shown), text = LRFWeek.noteOf(A.state.engine.planting(id), 'field'); A.noteWork([{ id, kind: 'field' }], text, true); LRFSowView.desk.show(A.today()); return text; }""", [two["ids"], shows])
        page.locator(f"[data-line=\"{two['key']}\"] [data-act=open]").first.click()
        if not page.locator("[data-hook=tasks-note]").count() or not page.locator("[data-hook=tasks-note]").is_visible():
            page.locator("[data-hook=tasks-card-more]").click()
        again = [page.locator("[data-hook=tasks-note]").input_value()]
        for _ in range(2):
            page.locator("[data-hook=note-share] button").click()
            again.append(page.evaluate(OWN, two["ids"]))
        check("off and on again, the note that is read there is still the only one shared", again == [other, before, [[note, note if note == other else ""] for note, _ in before]], [other, again])
        want_on = [[note, note if note == shows else ""] for note, _ in before]
        check("the switch shares the note that is read there and leaves another bed's own note as it is, on and off", two["n"] == 2 and on == want_on and on != before and off == before, [two, shows, before, on, off])
        monday = page.evaluate("day => { const E = LRFEngine; return E.d2s(E.addDays(E.s2d(LRFWeek.monday(day)), 7)); }", hold["day"])
        page.clock.set_fixed_time(f"{monday}T12:00:00Z")
        late = page.evaluate("""([week, bed, free]) => { const A = LRFApp, name = id => A.bedLabel(A.state.engine.bedOf(id)).replace(' · ', ' '), s = LRFPaper.lay(h => LRFWeekSheet.draw(h, 'week', [week])).querySelector('[data-day=late]'), held = [...s.querySelectorAll('[data-hook=week-held]')].map(x => x.textContent);
          return { bed: name(bed), free: name(free), held, boxes: [...s.querySelectorAll('[data-hook=week-held] .np-sheet-box')].length, plant: [...s.querySelectorAll('p')].map(x => x.textContent).filter(x => x.startsWith('Plant')) }; }""", [monday, hold["bed"], two["free"]])
        check("late on the week's sheet, the bed that is still taken is on hold with its amount, and the free one is to plant",
              any(late["bed"] in x and not re.search(re.escape(late["free"]) + r"(?!\d)", x) and re.search(r"\d+ plants", x) for x in late["held"]) and not late["boxes"] and bool(late["plant"]), late)
        page.clock.set_fixed_time("2027-04-13T12:00:00Z")

        # the longest note a job takes, on every kind of job of a full day: nothing is cut or runs off a page
        long = page.evaluate("""day => {
          const A = LRFApp, words = 'Mind the hose at the end of the bed. '.repeat(12).trim().slice(0, 400), key0 = A.contentKey(), out = [];
          for (const t of LRFSowView.tasks().filter(t => t.due === day && t.state === 'open').slice(0, 14)) { A.noteWork(t.items(), words); A.noteWork(t.items(), words, true); }
          for (const [name, form] of [['LRFFieldSheet', 'field'], ['LRFWeekSheet', 'week'], ['LRFNurserySheet', 'page'], ['LRFNurserySheet', 'drawn']]) {
            LRFPaper.lay(h => { window[name].draw(h, form, [day]); const notes = [...h.querySelectorAll('[data-hook=sheet-note]')];
              out.push([form, notes.length, notes.every(n => n.textContent.includes(words)), [...h.children].every(p => { const b = p.querySelector('.np-sheet-body'), foot = p.querySelector('footer').getBoundingClientRect().top; return b.scrollHeight <= b.clientHeight + 1 && [...p.querySelectorAll('[data-hook=sheet-note]')].every(n => n.getBoundingClientRect().bottom <= foot + 1 && n.scrollWidth <= n.clientWidth + 1); })]); });
          }
          return out; }""", busy[0])
        check("the longest note is whole on every sheet and stays on its page", all(n and whole and fits for _, n, whole, fits in long), long)

        page.evaluate("() => { window.printed = 0; window.print = () => { window.printed += 1; }; }")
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
