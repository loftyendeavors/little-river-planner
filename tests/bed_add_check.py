"""Add one crop from the ⋯ of a bed's details on the Map, on the whole bed or an explicitly chosen opening."""
import functools
import http.server
import json
import os
from pathlib import Path
import sys
import threading

from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import as_typed, full_planner

target, shots = map(Path, sys.argv[1:3])
shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
width = int(os.environ.get("WIDTH", "1280"))
height = int(os.environ.get("HEIGHT", "720"))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results = []


def check(name, ok):
    results.append((name, bool(ok)))


def run(page):
    def hook(name):
        return page.locator(f'[data-hook="{name}"]')

    def js(body, arg=None):
        return page.evaluate("(arg) => { const A = LRFApp, S = A.state, E = LRFEngine; " + body + " }", arg)

    def records(bed):
        return js("""return S.engine.plantingsIn(arg).map(p => {
          const r = S.engine.calc(p), f = S.engine.footprint(p, r);
          return { p, len: r.physicalLength, start: f.a0, end: f.a1, crop: r.c.id };
        });""", bed)

    def details():
        """The picked bed's card on the Map."""
        page.wait_for_function("LRFMapPage.acts() && LRFMapPage.acts().face()")
        page.wait_for_function("document.querySelectorAll('[data-hook=card-more]').length === 1")   # the card before it has faded out

    def open_add():
        hook("card-more").click()
        page.locator('[data-hook="card-menu-item"][data-act="add"]').click()

    def offered():
        hook("card-more").click()
        n = page.locator('[data-hook="card-menu-item"][data-act="add"]').count()
        page.keyboard.press("Escape")
        return n

    def start(pick):
        open_add()
        hook("bed-add-query").fill(subject["name"])
        choice = hook("bed-add-choice").and_(page.locator(f'[data-crop="{subject["crop"]}"][data-variety="{subject["variety"]}"]'))
        if pick:
            choice.click()
        return choice

    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup)
        page.wait_for_function("!LRFApp.isSample() || !!document.querySelector('dialog[open] .btn.primary')")
        confirm = page.locator("dialog[open] .btn.primary")
        if confirm.is_visible():
            confirm.click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000)
    full_planner(page)   # with a plan open: a browser without one shows a new farm's setup
    subject = js("""const e = S.engine, year = A.planYear(), date = new Date(year, 4, 15);
      const beds = S.plan.beds.filter(b => b.active !== false && e.isSoilBed(b) && !e.plantingsIn(b.id).length && e.gardenOf(b)?.active !== false);
      const bed = beds.find(b => e.capOf(b) === 40) || beds[0];
      if (!bed || (e.capOf(bed) !== 40 && !A.updateBeds([bed.id], { l: 40 }, 'Size the test bed'))) return null;
      const live = S.engine, b = live.bedOf(bed.id);
      for (const c of live.crops()) {
        const v = live.varietiesOf(c.id)[0];
        if (!v || c.micro || live.isPerennial(c)) continue;
        const holder = { id: A.uid(), bedId: b.id, cropId: c.id, varietyId: v.id, ft: 28, date: E.d2s(E.addDays(date, 3)) };
        const h = live.fit(holder);
        if (!h.ok || h.through === Infinity || E.dayDiff(h.through, date) > 80) continue;
        const next = E.addDays(h.through, 1);
        if ([date, next].some(day => {
          const p = { ...holder, id: A.uid(), date: E.d2s(day) }, r = live.evaluate(p);
          return !r || !(r.harvestDays > 0) || LRFSuccession.seasonTrouble(live, p, r);
        })) continue;
        return { bed: b.id, garden: b.gardenId, crop: c.id, variety: v.id, name: v.name, date: E.d2s(date), next: E.d2s(next), holder };
      }
      return null;""")
    check("the made-up farm supplies a 40 ft bed and a variety that can go in", subject)
    if not subject:
        return
    js("A.setView('map'); A.setDate(E.s2d(arg.date)); A.select({ type: 'bed', id: arg.bed });", subject)
    details()
    bed = subject["bed"]
    # #178: the picker lists every crop and variety at once, and a crop's name keeps all of its varieties, with no cut-off.
    open_add()
    want = js("""const e = S.engine, crops = e.crops().filter(c => !c.micro);
      const big = crops.slice().sort((a, b) => e.varietiesOf(b.id).length - e.varietiesOf(a.id).length)[0];
      const q = big.name.toLowerCase();
      const named = crops.filter(c => `${c.name} ${c.family || ''}`.toLowerCase().includes(q));
      return { all: crops.length + crops.reduce((n, c) => n + e.varietiesOf(c.id).length, 0), name: big.name, crop: big.id,
        varieties: e.varietiesOf(big.id).map(v => v.id), named: named.length + named.reduce((n, c) => n + e.varietiesOf(c.id).length, 0) };""")
    check("the picker lists every crop and variety before anything is typed", hook("bed-add-choice").count() == want["all"])
    hook("bed-add-query").fill(want["name"])
    check("the picker's rows hold their pictures and never overlap", hook("bed-add-results").evaluate("""list => {
      const rows = [...list.querySelectorAll('[data-hook="bed-add-choice"]')].slice(0, 8).map(el => {
        const r = el.getBoundingClientRect(), t = el.firstElementChild.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, fits: t.top >= r.top - 0.5 && t.bottom <= r.bottom + 0.5 };
      });
      return rows.length > 2 && rows.every((r, i) => r.fits && (!i || r.top >= rows[i - 1].bottom - 0.5));
    }"""))
    shown = page.eval_on_selector_all('[data-hook="bed-add-choice"]', "els => els.map(el => [el.dataset.crop, el.dataset.variety])")
    check("a crop's name keeps every one of its varieties, with no cut-off", len(want["varieties"]) > 6 and len(shown) == want["named"] and
          all([want["crop"], v] in shown for v in want["varieties"]))
    hook("bed-add-query").press("ArrowDown")
    hook("bed-add-query").press("Enter")
    check("the arrow keys and Enter pick from the list", f'· {want["name"]}' in page.locator(".bed-add-chosen b").inner_text())
    hook("bed-add-cancel").click()
    open_add()
    only = js("""const e = S.engine;
      for (const c of e.crops().filter(c => !c.micro)) for (const v of e.varietiesOf(c.id)) {
        const own = `${c.name} ${c.family || ''}`.toLowerCase();
        if (!v.name.toLowerCase().split(/\\s+/).every(w => own.includes(w))) return { name: v.name, crop: c.name };
      }
      return null;""")
    hook("bed-add-query").fill(only["name"])
    hook("bed-add-query").press("Enter")
    check("a variety's name and Enter pick that variety, not its crop", page.locator(".bed-add-chosen b").inner_text() == f'{only["name"]} · {only["crop"]}')
    hook("bed-add-cancel").click()
    choice = start(pick=False)
    check("the form starts on the Map date and waits for a crop", hook("bed-add-date").input_value() == subject["date"] and not hook("bed-add-save").is_enabled())
    check("the crop search finds the saved variety", choice.count() == 1)
    if choice.count() != 1:
        return
    choice.click()
    check("a free 40 ft bed is offered in full before saving", "Full bed" in hook("bed-add-fit").inner_text() and not records(bed) and hook("bed-add-save").is_enabled())
    hook("card").evaluate("card => { card.scrollTop = 0; }")
    check("the fit and confirmation are visible when the form opens", hook("bed-add-save").evaluate("""button => {
      const card = button.closest('[data-hook="card"]'), f = card.querySelector('[data-hook="bed-add-fit"]');
      const box = card.getBoundingClientRect(), fit = f.getBoundingClientRect(), action = button.getBoundingClientRect();
      const bottom = Math.min(box.bottom, innerHeight);
      const hit = document.elementFromPoint((action.left + action.right) / 2, (action.top + action.bottom) / 2);
      return fit.top >= box.top && fit.bottom <= bottom && action.bottom <= bottom && button.contains(hit);
    }"""))
    page.screenshot(path=str(shots / "whole-bed.png"))
    undo = js("return S.undo.length;")
    hook("bed-add-save").click()
    rows = records(bed)
    check("one 40 ft planting with the chosen variety, bed and date is saved in one step",
          len(rows) == 1 and rows[0]["len"] == 40 and rows[0]["start"] == 0 and rows[0]["end"] == 40 and
          all(rows[0]["p"].get(k) == v for k, v in {"cropId": subject["crop"], "varietyId": subject["variety"], "date": subject["date"], "bedId": bed}.items())
          and "run" not in rows[0]["p"] and js("return S.undo.length;") == undo + 1)
    check("the bed card gives one answer with Undo", hook("card-undo").count() == 1 and hook("card-undo").is_visible())
    hook("card-undo").click()
    check("one Undo removes the whole-bed planting", not records(bed))
    check("28 ft is booked from a later day in the crop’s occupancy window",
          js("return A.addPlantings([arg], 'Book part of the test bed');", subject["holder"]))
    baseline = records(bed)
    details()
    start(pick=True)
    check("a later booking keeps the full-bed Add disabled on the Map date", not hook("bed-add-save").is_enabled() and
          "Full bed is booked" in hook("bed-add-fit").inner_text() and records(bed) == baseline)
    check("the full-bed date is the first day after the booking’s turnover", hook("bed-add-next").get_attribute("data-date") == subject["next"])
    hook("bed-add-next").click()
    check("choosing the later date updates the form without saving", hook("bed-add-date").input_value() == subject["next"] and
          hook("bed-add-save").is_enabled() and "Full bed" in hook("bed-add-fit").inner_text() and records(bed) == baseline)
    hook("bed-add-date").fill(subject["date"])
    check("the date can be changed back to the requested day", not hook("bed-add-save").is_enabled())
    check("the contiguous 12 ft is offered as an explicit choice", "12 ft" in hook("bed-add-part").inner_text())
    hook("bed-add-part").click()
    check("choosing the part shows 12 ft and still requires Add", hook("bed-add-save").is_enabled() and
          "12 ft" in hook("bed-add-fit").inner_text() and records(bed) == baseline)
    # Simulate a fresh fit after the confirmation was drawn, before the next redraw.
    # A different usable stretch must never be substituted into that confirmation.
    stale = js("""const was = S.engine, hold = arg.holder, other = { ...hold, id: A.uid(), ft: 4, startFt: 28 };
      S.engine = E.create({ ...S.plan, plantings: [...S.plan.plantings, other] }, LRFLibrary);
      document.querySelector('[data-hook="bed-add-save"]').click();
      const n = S.plan.plantings.length, said = A.lastChange()?.text || '';
      S.engine = was;
      A.select({ type: 'bed', id: arg.bed });
      return { n, said };""", subject)
    check("a changed fitting stretch requires a fresh confirmation", records(bed) == baseline and
          "fit changed" in stale["said"] and not hook("bed-add-save").is_enabled())
    if records(bed) != baseline:
        return
    hook("bed-add-part").click()
    hook("bed-add-save").click()
    rows = records(bed)
    new = [x for x in rows if x["p"]["id"] != subject["holder"]["id"]]
    check("Add saves exactly the 12 ft at the correct end without changing the first planting",
          len(rows) == 2 and rows[0] == baseline[0] and len(new) == 1 and
          new[0]["start"] == 28 and new[0]["end"] == 40 and new[0]["len"] == 12 and new[0]["p"]["date"] == subject["date"])
    hook("card-undo").click()
    check("Undo removes only the new 12 ft planting", records(bed) == baseline)
    details()
    start(pick=True)
    hook("bed-add-part").click()
    hook("bed-add-save").click()
    saved = records(bed)
    page.reload()
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    check("the saved part-bed planting persists on reload", len(saved) == 2 and records(bed) == saved)
    js("A.setView('timeline'); A.select({ type: 'bed', id: arg });", bed)
    # a phone's Timeline stands no card at all
    check("the Timeline does not offer this Map action", not offered() if hook("card-more").count() else js("return !document.querySelector('.lrf-card')"))
    full_planner(page)
    winter = js("""const e = S.engine, b = e.bedOf(arg), y = A.planYear(), end = new Date(y, 11, 31);
      for (const m of [7, 8, 9]) for (const crop of e.crops()) {
        if (crop.micro || e.isPerennial(crop)) continue;
        const date = new Date(y, m, 15), to = E.addDays(date, 5), next = E.addDays(to, 1);
        const p = { id: A.uid(), bedId: b.id, cropId: crop.id, date: E.d2s(next) }, fit = e.fit(p);
        if (fit.ok && fit.r.harvestDays > 0 && fit.through !== Infinity && fit.through > end && !LRFSuccession.seasonTrouble(e, p, fit.r)) {
          return { crop: crop.id, name: crop.name, date: E.d2s(date), to: E.d2s(to), next: E.d2s(next) };
        }
      }
      return null;""", bed)
    check("the made-up farm supplies a crop that can hold ground into next year", winter)
    if winter:
        js("""const b = S.engine.bedOf(arg.bed);
          A.updateBeds([arg.bed], { restPeriods: [{ from: arg.date, to: arg.to }] }, 'Rest the test bed');
          A.setView('map'); A.setDate(E.s2d(arg.date)); A.select(null); A.select({ type: 'bed', id: b.id });""", {"bed": bed, **winter})
        details()
        open_add()
        hook("bed-add-query").fill(winter["name"])
        hook("bed-add-choice").and_(page.locator(f'[data-crop="{winter["crop"]}"][data-variety=""]')).click()
        offer = hook("bed-add-next")
        check("the later full-bed date can hold ground past New Year", not hook("bed-add-save").is_enabled() and
              offer.count() == 1 and offer.get_attribute("data-date") == winter["next"])
        hook("bed-add-cancel").click()
    late = js("""A.updateBeds([arg], { restPeriods: null }, 'Clear the test rest');
      const e = S.engine, b = e.bedOf(arg), y = A.planYear();
      for (const m of [7, 8, 9]) for (const crop of e.crops()) {
        if (crop.micro || e.isPerennial(crop)) continue;
        const next = new Date(y, m, 18), bookedThrough = E.addDays(next, -1), date = E.addDays(next, -7);
        const p = { id: A.uid(), bedId: b.id, cropId: crop.id, date: E.d2s(next) }, fit = e.fit(p);
        if (fit.ok && !fit.r.harvestDays && fit.r.frostCut && !LRFSuccession.seasonTrouble(e, p, fit.r)) {
          return { crop: crop.id, name: crop.name, date: E.d2s(date), to: E.d2s(bookedThrough), next: E.d2s(next) };
        }
      }
      return null;""", bed)
    check("the made-up farm supplies a late date with ground but no forecast harvest", late)
    if late:
        js("""A.updateBeds([arg.bed], { restPeriods: [{ from: arg.date, to: arg.to }] }, 'Rest the test bed');
          A.setDate(E.s2d(arg.date)); A.select(null); A.select({ type: 'bed', id: arg.bed });""", {"bed": bed, **late})
        details()
        open_add()
        hook("bed-add-query").fill(late["name"])
        hook("bed-add-choice").and_(page.locator(f'[data-crop="{late["crop"]}"][data-variety=""]')).click()
        offer = hook("bed-add-next")
        if offer.count():
            offer.click()
        check("a suggested date always has a forecast harvest", "Full bed" not in hook("bed-add-fit").inner_text() or
              "None" not in hook("bed-add-fit").inner_text())
        hook("bed-add-date").fill(late["next"])
        check("the grower can still choose the no-harvest date and see the frost warning",
              hook("bed-add-save").is_enabled() and "None" in hook("bed-add-fit").inner_text() and "frost" in hook("bed-add-fit").inner_text().lower())

    # a house tomato sown in winter: its likely first pick stands under the year, and no date or forecast moves by it (#351)
    figures = "[A.contentKey(), JSON.stringify(S.engine.plan.plantings.map(p => { const r = S.engine.calc(p); return r && [+r.field, +r.first, +r.last]; })), LRFMapPage.say().total()]"
    js("""const beds = A.state.plan.beds.filter(b => S.engine.envOf(b) === 'heated' && S.engine.isSoilBed(b)).slice(0, 2), y = A.planYear(), out = {};
      A.updateBeds(beds.map(b => b.id), { restPeriods: [] }, 'No rest');
      A.removePlantings(beds.flatMap(b => S.engine.plantingsIn(b.id)).map(p => p.id));
      for (const [i, crop] of ['tomato', 'tomato_cherry'].entries()) {
        A.addPlantings([{ id: 'light-' + crop, bedId: beds[i].id, cropId: crop, date: `${y}-02-17`, dtm: 70, timingMode: 'manual', ft: 5 }], crop, { quiet: true });
        A.planSowings(['light-' + crop], `${y}-01-06`);
      }
      A.setView('map');""")
    page.evaluate("LRFMapPage.whenReady()")
    pick = lambda crop: js("A.select({ type: 'planting', id: 'light-' + arg });", crop)
    pick("tomato")
    row = hook("gc-light")
    row.wait_for()
    before = js(f"return {figures};")
    check("a tomato sown January 6 is likely picked first May 7 to 27, and the plan's day is 9 days sooner", "May 7 to 27" in row.inner_text() and "9 days later" in row.inner_text())
    row.click()
    page.locator(".np-light-says").wait_for()
    check("a press says what it is counted from, and moves nothing", "9 days sooner" in page.locator(".np-light-says").inner_text() and js(f"return {figures};") == before)
    page.get_by_role("button", name="Back to the bed").click()
    row.wait_for()
    pick("tomato_cherry")
    page.locator(".np-bed-card", has_text="Cherry").wait_for()
    check("a cherry tomato, which the sowings say nothing about, has no such line", not row.count())


with sync_playwright() as pw:
    browser = as_typed(pw.chromium.launch(executable_path=os.environ.get("LRF_CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"]))
    page = browser.new_page(viewport={"width": width, "height": height})
    page.set_default_timeout(6000)
    try:
        run(page)
    except Exception as error:
        check(f"the browser walk finished ({type(error).__name__}: {' '.join(str(error).splitlines()[:3])})", False)
    failed = [name for name, ok in results if not ok]
    if failed:
        page.screenshot(path=str(shots / "failure.png"))
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed}))
    sys.exit(bool(failed))
