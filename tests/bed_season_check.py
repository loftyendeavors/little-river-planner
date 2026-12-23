"""The desktop bed's season, in the sidebar and the opt-in card, on the made-up farm.
usage: python3 -I bed_season_check.py <app-or-site-dir> <shots-dir> [backup.zip]
"""
import functools
import http.server
import json
import re
import os
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as this check was written for; the card is the default since #175


target, shots = Path(sys.argv[1]), Path(sys.argv[2])
backup = sys.argv[3] if len(sys.argv) > 3 else None
shots.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
passed, failed, errors = [], [], []


def check(name, ok, detail=None):
    if ok:
        passed.append(name)
    else:
        failed.append({"name": name, "detail": detail})


def hook(name):
    return f'[data-hook="{name}"]'


def planting(pid):
    return hook('card-planting') + f'[data-planting={json.dumps(pid)}]'


def item(pid):
    return hook('bed-planting-item') + f'[data-planting={json.dumps(pid)}]'


def opening(oid):
    return hook('card-opening') + f'[data-opening={json.dumps(oid)}]'


def load(page):
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready && LRFThumbs.count() > 0" if not backup else "window.LRFApp && LRFApp.state.ready")
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup)
        page.wait_for_function("!LRFApp.isSample() || !!document.querySelector('dialog[open] .btn.primary')")
        confirm = page.locator("dialog[open] .btn.primary")
        if confirm.is_visible():
            confirm.click()
        page.wait_for_function("!LRFApp.isSample() && LRFThumbs.count() > 0", timeout=60000)


SUBJECT = """() => {
  const a = LRFApp, e = a.state.engine, E = LRFEngine, S = LRFSuccession;
  for (const b of a.state.plan.beds) {
    if (!e.isSoilBed(b) || b.active === false || !LRFMap.element(b.id) || LRFForecast.useOfBed(e, b).personal) continue;
    const list = e.plantingsIn(b.id).map(p => ({p, r: e.calc(p)})).filter(x => x.r).sort((x,y) => x.r.field - y.r.field);
    if (list.length < 3) continue;
    const gaps = S.openings(e, {bedId: b.id, empty: true});
    const gap = gaps.map(o => ({o, fits: LRFAhead.fitsIn(e, o)})).find(x => x.o.after && x.fits.length > 3);
    if (!gap) continue;
    const subject = list.find(({p, r}) => p.varietyId && LRFThumbs.get(p.varietyId) && r.harvestDays > 0 &&
      +E.s2d(p.date) === +r.field && r.field.getDate() < 28 && e.varietiesOf(p.cropId).some(v => v.id !== p.varietyId) &&
      e.bedStatus(b, r.first).crops.some(x => x.planting.id === p.id));
    if (!subject) continue;
    const {p, r} = subject;
    const turnover = list.find(({p, r}) => {
      const day = E.addDays(r.last, 1), t = e.occupancyThrough(p, r);
      return E.validDate(t) && day >= e.occupancyFrom(p,r) && day <= t && e.bedStatus(b, day).resting;
    });
    if (!turnover) continue;
    const replacement = e.varietiesOf(p.cropId).find(v => v.id !== p.varietyId).id;
    return {bed: b.id, id: p.id, photo: LRFThumbs.get(p.varietyId), date: p.date, replacement,
      revised: E.d2s(E.addDays(E.s2d(p.date), 1)), picking: E.d2s(r.first),
      turnover: {id: turnover.p.id, day: E.d2s(E.addDays(turnover.r.last, 1)), clear: LRFUI.day(E.addDays(e.occupancyThrough(turnover.p, turnover.r), 1))},
      rows: list.map(x => x.p.id), gap: {id: gap.o.id, date: E.d2s(gap.o.from), label: LRFUI.day(gap.o.from), days: gap.o.days,
        after: [gap.o.after.r.c.vname, gap.o.after.r.c.name.toLowerCase()].filter(Boolean).join(' '), fits: gap.fits.slice(0, 3).map(f => f.crop.name),
        cropIds: gap.fits.slice(0, 3).map(f => f.crop.id), more: gap.fits.length - 3},
      empty: a.state.plan.beds.find(x => e.isSoilBed(x) && x.active !== false && x.px && !e.plantingsIn(x.id).length &&
        S.openings(e, {bedId: x.id, empty: true}).length)?.id};
  }
  return null;
}"""


def run_surface(context, floating):
    page = context.new_page()
    mode = "floating card" if floating else "sidebar"
    verify = lambda name, ok, detail=None: check(f"{mode}: {name}", ok, detail)
    loc = lambda name: page.locator(hook(name))
    load(page)
    page.evaluate("LRFApp.setView('map')")
    if floating:
        page.locator("#mapHelp").click()
        loc("card-try").check()
        page.keyboard.press("Escape")
    sample = page.evaluate(SUBJECT)
    verify("the fixture has photos, several rows, turnover, and an opening with crop fits", bool(sample and sample["empty"]))
    if not sample or not sample["empty"]:
        return

    def select_bed(bid):
        page.evaluate("bedId => LRFApp.select({type: 'bed', id: bedId})", bid)

    def date(day):
        page.evaluate("day => LRFApp.setDate(LRFEngine.s2d(day))", day)

    def record(pid):
        return page.evaluate("id => LRFApp.state.engine.planting(id)", pid)

    def key():
        return page.evaluate("LRFApp.contentKey()")

    def selection():
        return page.evaluate("LRFApp.state.sel")

    def undo():
        if floating and loc("card-undo").is_visible():
            loc("card-undo").click()
        else:
            page.keyboard.press("Control+z")

    row = page.locator(planting(sample["id"]))
    date(sample["picking"])
    page.evaluate("id => LRFMap.fitSpaces([id], false, .65)", sample["bed"])
    fill = page.locator(f'#mapBeds [data-planting={json.dumps(sample["id"])}]').first
    fill.click()
    season = loc("bed-season")
    verify("an ordinary click on a painted planting opens its bed's season", selection() == {"type": "bed", "id": sample["bed"]} and season.is_visible(), selection())
    if not season.is_visible():
        select_bed(sample["bed"])
    verify("a painted planting opens its own date and variety row", row.get_attribute("aria-expanded") == "true" and loc("bed-planting-date").is_visible() and loc("bed-planting-variety").is_visible())
    year = loc("card-year")
    months = year.locator("span").all_text_contents()
    verify("the season strip labels every month clearly and the plantings are in chronological order",
           year.is_visible() and months == "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
           and loc("card-planting").evaluate_all("rows => rows.map(r => r.dataset.planting)") == sample["rows"], months)
    image = row.locator("img")
    verify("a kept variety photo renders at 40 px in the row", image.count() == 1 and image.get_attribute("src") == sample["photo"] and image.evaluate("el => el.getBoundingClientRect().width") == 40)
    # the row's word: in its head while it is shut, in its open part (beside the map's date) while it is open
    picking = page.locator(item(sample["id"])).locator(hook("bed-planting-status") + '[data-state="picking"]')
    verify("the picking row is marked in words", picking.is_visible() and picking.inner_text() == "Picking")
    page.screenshot(path=str(shots / ("floating-card.png" if floating else "sidebar.png")))
    if row.get_attribute("aria-expanded") == "true":
        row.click()

    if floating:
        # Frame a bed that can take the planting; put the card over it without editing the layout.
        bed = page.evaluate("""id => {
          const a = LRFApp, e = a.state.engine, p = e.planting(id), date = LRFEngine.s2d(p.date);
          return e.plan.beds.find(b => b.id !== p.bedId && LRFMap.element(b.id) && e.isSoilBed(b) &&
            !e.plantingsIn(b.id).length && a.preview({plantingId: id}, {bedId: b.id, date}).state === 'ok')?.id;
        }""", sample["id"])
        before = key()
        if bed:
            page.evaluate("id => LRFMap.fitSpaces([id], false, .65)", bed)
            end = page.evaluate("""id => {
              const r = LRFMap.element(id).querySelector('.bed-base').getBoundingClientRect();
              return {x: r.left + r.width / 2, y: r.top + r.height / 2};
            }""", bed)
            card = loc("card")
            row.scroll_into_view_if_needed()
            start = row.bounding_box()
            card.evaluate("(el, offset) => { el.style.transform = `translate(${offset.x}px,${offset.y}px)`; }",
                          {"x": end["x"] - start["x"] - 40, "y": end["y"] - start["y"] - start["height"] / 2})
            covered = page.evaluate("""({id, x, y}) =>
              document.elementFromPoint(x, y)?.closest('.lrf-card') &&
              document.elementsFromPoint(x, y).some(el => el.closest('#map [data-bed]')?.dataset.bed === id) &&
              document.elementFromPoint(x - 12, y)?.closest('.lrf-card') != null""", {"id": bed, **end})
            page.mouse.move(end["x"] - 12, end["y"])
            page.mouse.down()
            page.mouse.move(end["x"], end["y"])
            page.mouse.up()
            verify("a drag that ends inside the card cannot drop into the covered map bed", covered and key() == before)
            if key() != before:
                page.evaluate("LRFApp.undo()")
                select_bed(sample["bed"])
            card.evaluate("el => { el.style.transform = ''; }")
            row.scroll_into_view_if_needed()
            start = row.bounding_box()
            page.mouse.move(start["x"] + 40, start["y"] + start["height"] / 2)
            page.mouse.down()
            page.mouse.move(end["x"], end["y"], steps=8)
            page.mouse.up()
            verify("a drag out of the card can still move a planting into a visible bed", record(sample["id"])["bedId"] == bed)
            if key() != before:
                page.evaluate("LRFApp.undo()")
            select_bed(sample["bed"])
            page.evaluate("id => LRFMap.fitSpaces([id], false, .65)", sample["bed"])
        else:
            verify("a drag that ends inside the card cannot drop into the covered map bed", False, "no bed takes the planting")
            verify("a drag out of the card can still move a planting into a visible bed", False, "no bed takes the planting")

    date(sample["turnover"]["day"])
    turn = sample["turnover"]
    marker = page.locator(item(turn["id"])).locator(hook("bed-planting-status") + '[data-state="turnover"]')
    hatch = page.evaluate("id => LRFMap.element(id).classList.contains('is-resting')", sample["bed"])
    verify("on a hatched day, the corresponding row shows the engine's turnover date", hatch and marker.is_visible() and turn["clear"] in marker.inner_text())
    gap = sample["gap"]
    date(gap["date"])
    gap_card = page.locator(opening(gap["id"]))
    fits = gap_card.locator(hook("bed-opening-fit")).all_text_contents() if gap_card.count() else []
    verify("an opening shows the engine's days, predecessor, three crop fits with amounts each with its unit (a crop sold each says each), and remaining count", gap_card.is_visible() and all(part in gap_card.inner_text() for part in (f"Open {gap['days']} days", gap["after"], f"+{gap['more']} more")) and len(fits) == 3 and all(re.fullmatch(re.escape(name) + r" [\d,.]+ [a-z]+.*", fit) for name, fit in zip(gap["fits"], fits)), fits)
    verify("the planning date marks the opening that contains it", gap_card.locator(hook("bed-opening-now")).is_visible() and gap["label"] in gap_card.locator(hook("bed-opening-now")).inner_text())
    opening_clear = page.evaluate("""() => {
      const e = LRFApp.state.engine, S = LRFSuccession;
      let tested = 0, bad = [];
      for (const b of LRFApp.state.plan.beds) {
        if (!e.isSoilBed(b) || b.active === false) continue;
        const ops = S.openings(e, { bedId: b.id, empty: true }).filter(o => o.before || o.after);
        if (!ops.length) continue;
        LRFApp.setDate(ops[0].from);
        LRFApp.select({ type: 'bed', id: b.id });
        const row = document.querySelector('[data-hook="bed-opening-now"]')?.closest('.bed-opening');
        if (!row) continue;
        tested++;
        const copy = row.querySelector('.bed-opening-copy'), now = row.querySelector('[data-hook="bed-opening-now"]');
        const nr = now.getBoundingClientRect();
        const hit = [...copy.querySelectorAll('.row-name, .row-detail, .bed-opening-fits, .dpart')].some(el => {
          const r = document.createRange(); r.selectNodeContents(el);
          return [...r.getClientRects()].some(bx => bx.right > nr.left - 0.5 && bx.left < nr.right + 0.5 && bx.bottom > nr.top + 0.5 && bx.top < nr.bottom - 0.5);
        });
        if (hit || copy.scrollWidth > copy.clientWidth + 1) bad.push(b.id);
        if (tested >= 12) break;
      }
      return { tested, bad };
    }""")
    verify("an opening's text never prints over its “Open on” badge", opening_clear["tested"] >= 5 and not opening_clear["bad"], opening_clear)
    select_bed(sample["bed"])
    date(gap["date"])
    gap_card.click()
    top_fits = page.locator("#ahFits button[data-crop]").evaluate_all("chips => chips.slice(0, 3).map(chip => chip.dataset.crop)")
    verify("opening details rank the same first three crops and show the full count", top_fits == gap["cropIds"] and f"{gap['more'] + 3:,}" in page.locator("#ahFits h3").inner_text(), top_fits)
    page.locator("#ahToBed").click()

    row.click()
    date_field, variety_field, full = loc("bed-planting-date"), loc("bed-planting-variety"), loc("bed-planting-full")
    verify("opening one row gives date, variety and the full record while the bed stays selected", row.get_attribute("aria-expanded") == "true" and date_field.is_visible() and variety_field.is_visible() and full.is_visible() and selection()["type"] == "bed")
    second = page.locator(planting(next(pid for pid in sample["rows"] if pid != sample["id"])))
    second.click()
    verify("only one row can be open at a time", row.get_attribute("aria-expanded") == "false" and second.get_attribute("aria-expanded") == "true" and date_field.count() == variety_field.count() == 1)
    row.click()
    full.click()
    if floating:   # the card holds the full record: every row of the planting's card opens in place (#130)
        verify("the full record opens the planting's card with every row open in place", selection()["type"] == "planting" and loc("card-date").is_visible() and loc("card-variety").is_visible()
               and page.evaluate("(() => { const r = [...document.querySelectorAll('[data-hook=\"card-row\"]')]; return r.length >= 4 && r.every(x => x.classList.contains('open')); })()"))
    else:
        verify("the full record still opens its existing inspector controls", selection()["type"] == "planting" and page.locator("#fDate").is_visible() and page.locator("#fVariety").is_visible() and page.locator("#fUse").is_visible())
    loc("bed-planting-back").click()
    verify("the bed name returns to the same open row", selection() == {"type": "bed", "id": sample["bed"]} and row.get_attribute("aria-expanded") == "true")

    initial = key()
    old = record(sample["id"])
    variety_field.select_option(sample["replacement"])
    revised = record(sample["id"])
    verify("changing variety writes only the chosen variety and keeps the entered date", revised["varietyId"] == sample["replacement"] and revised["date"] == old["date"])
    undo()
    verify("one Undo restores the planting after a variety change", key() == initial)
    date_field.click()
    choice = page.locator(hook("card-cal-day") + f'[data-day={json.dumps(sample["revised"])}]')
    choice.focus()
    says = loc("card-cal-says").inner_text()
    verify("choosing a calendar day previews when picking starts and when the bed is free before saving", "first pick" in says and "ground free" in says and key() == initial, says)
    page.keyboard.press("Escape")
    verify("Escape closes the calendar, restores focus to the date, and leaves the plan alone", not loc("card-cal").is_visible() and date_field.evaluate("el => document.activeElement === el") and key() == initial)
    date_field.click()
    choice.click()
    verify("changing the date uses the plan's edit path and leaves the variety in place", record(sample["id"])["date"] == sample["revised"] and record(sample["id"])["varietyId"] == old["varietyId"])
    undo()
    verify("one Undo restores the planting after a date change", key() == initial)

    sale = loc("card-sale")
    sale.focus()
    page.keyboard.press("Space")
    impact = loc("card-said") if floating else page.locator("#toast")
    verify("the sale checkbox reports which plantings and season worth changed", not sale.is_checked() and "left out of revenue" in impact.inner_text() and "projected revenue" in impact.inner_text() and "Undo" in impact.inner_text())
    verify("the sale checkbox keeps keyboard focus after it changes", sale.evaluate("el => document.activeElement === el"))
    undo()
    verify("one Undo restores the previous sale status", sale.is_checked() and key() == initial)

    # with the card on, the full record is the planting's card, and its × is the card's (#130)
    close = (lambda: loc("card-close").click()) if floating else (lambda: page.locator('#inspectorBody button[aria-label="Close"]').click())
    full.click()
    close()
    verify("the full inspector's × closes the selection", selection() is None and not season.is_visible())
    page.evaluate("id => LRFApp.select({type: 'planting', id})", sample["id"])
    if floating:
        loc("card-full").click()
    close()
    verify("the full inspector's × also closes a planting opened directly", selection() is None and not season.is_visible())

    # Two crops share the same painted bed on this date in the bundled farm.
    split_bed = "north-field-1"
    date("2027-04-20")
    page.evaluate("id => LRFMap.fitSpaces([id], false, .6)", split_bed)
    first_fill = page.locator('#mapBeds [data-planting="p0001"]').first
    second_fill = page.locator('#mapBeds [data-planting="p0002"]').first
    first_fill.click()
    first_open = page.locator(planting("p0001")).get_attribute("aria-expanded") == "true"
    second_fill.click()
    verify("the second painted crop in a split bed replaces the first open row",
           first_open and selection() == {"type": "bed", "id": split_bed} and
           page.locator(planting("p0001")).get_attribute("aria-expanded") == "false" and
           page.locator(planting("p0002")).get_attribute("aria-expanded") == "true" and
           loc("bed-planting-date").count() == loc("bed-planting-variety").count() == 1 and key() == initial)

    select_bed(sample["empty"])
    empty_opening = loc("card-opening").first
    empty_opening.click()
    verify("an empty bed's opening opens the full fit planner", selection()["type"] == "opening" and page.locator("#ahTitle").is_visible())
    page.evaluate("""() => {
      const { type, id, bedId } = LRFApp.state.sel;
      LRFApp.select({ type, id, bedId });
    }""")
    verify("an empty bed's opening resolves when reached without the bed-season route", page.locator("#ahTitle").is_visible())
    page.locator("#ahToBed").click()

    layout_bed = "north-field-7"
    def worth():
        return page.evaluate("Math.round(LRFForecast.kept(LRFApp.state.engine).rows.reduce((total, r) => total + r.worth, 0))")

    select_bed(layout_bed)
    loc("card-layout").click()
    length = page.locator("#fLayL")
    before = float(length.input_value())
    was = worth()
    length.fill(str(before - 4))
    length.press("Tab")
    shorten = loc("layout-shorten-impact")
    now = worth()
    verify("shortening a planted bed reports the exact before and after forecast values beside Undo",
           float(length.input_value()) == before - 4 and was != now and shorten.is_visible() and f"projected revenue goes from ${was:,} to ${now:,}" in shorten.inner_text(), {"before": was, "after": now})
    loc("layout-shorten-undo").click()
    verify("the layout Undo restores the original length, forecast and plan", float(length.input_value()) == before and worth() == was and key() == initial)
    page.locator("#leDone").click()
    verify("Done returns to the same bed's season", selection() == {"type": "bed", "id": layout_bed} and season.is_visible())
    loc("card-layout").click()
    page.keyboard.press("Escape")
    verify("Escape returns to the same bed's season", selection() == {"type": "bed", "id": layout_bed} and season.is_visible())
    loc("card-layout").click()
    page.evaluate("id => LRFMap.fitSpaces([id], false, .65)", split_bed)
    # the bed is pressed where it can be seen: the look of Dec 11 lays plates over the map's edges, so its middle may lie under one
    spot = page.evaluate("""id => { const b = document.querySelector('#mapBeds [data-bed="' + id + '"] .bed-base').getBoundingClientRect();
      for (const f of [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9]) { const x = b.left + b.width / 2, y = b.top + b.height * f, e = document.elementFromPoint(x, y); if (e && e.closest('[data-bed="' + id + '"]')) return { x, y, seen: true }; }
      const x = b.left + b.width / 2, y = b.top + b.height / 2, e = document.elementFromPoint(x, y); return { x, y, seen: false, over: e && (e.tagName + '.' + (e.getAttribute('class') || '')) }; }""", split_bed)
    page.mouse.click(spot["x"], spot["y"])
    other_picked = page.evaluate("LRFMapEdit.picked()") == [split_bed]
    page.keyboard.press("Escape")
    verify("Escape clears a different layout pick without closing Edit layout",
           other_picked and page.evaluate("LRFMapEdit.on() && LRFMapEdit.picked().length === 0"), {"spot": spot, "picked": other_picked})
    page.keyboard.press("Escape")
    verify("Escape after clearing layout picks returns to the original bed", selection() == {"type": "bed", "id": layout_bed} and season.is_visible())
    loc("card-layout").click()
    page.locator("#leClose").click()
    verify("the layout's × leaves no selection", selection() is None and not season.is_visible())

    date(sample["picking"])
    select_bed(sample["bed"])
    failed_date = page.evaluate("""id => {
      const a = LRFApp, p = a.state.engine.planting(id), r = a.state.engine.calc(p);
      const failureDate = LRFEngine.d2s(r.first);
      const change = {workflow: {...p.workflow, outcome: 'failed', failureDate}, done: {...p.done, flip: failureDate}};
      if (a.updatePlanting(id, change, 'Record a legacy failure and clearance')) {
        return LRFUI.day(r.first);
      }
      return null;
    }""", sample["id"])
    failed_marker = page.locator(item(sample["id"])).locator(hook("bed-planting-status") + '[data-state="failed"]')
    strip_title = season.locator(hook("card-year")).evaluate("el => Array.from(el.querySelectorAll('[title]'), item => item.title)")
    verify("an older failed planting has a Failed row and is marked on the season strip",
           failed_date and failed_marker.is_visible() and failed_marker.inner_text() == "Failed" and
           any(f" · Failed {failed_date}" in title for title in strip_title))
    if failed_date:
        undo()
    verify("Undo restores the crop's picking status and plan", key() == initial and picking.is_visible())

    # an open row: what its head cannot hold, then its two ways out, Remove at the far end of the line from Planting details
    select_bed(sample["bed"])
    if row.get_attribute("aria-expanded") != "true":
        row.click()
    mine = page.locator(item(sample["id"]))
    held = mine.locator(hook("bed-planting-held"))
    want = page.evaluate("""id => { const e = LRFApp.state.engine, p = e.planting(id), r = e.calc(p), t = e.occupancyThrough(p, r);
      return t === Infinity || !LRFEngine.validDate(t) ? null : LRFUI.span(e.occupancyFrom(p, r), t); }""", sample["id"])
    verify("an open row says the days it holds the bed and how it stands on the map's date, and its head no longer carries that word",
           held.is_visible() and want is not None and held.inner_text() == want and mine.locator(hook("bed-planting-said")).locator(hook("bed-planting-status")).is_visible()
           and row.locator(hook("bed-planting-status")).count() == 0, [held.inner_text() if held.count() else None, want])
    remove = mine.locator(hook("bed-planting-remove"))
    spot = page.evaluate("""() => { const q = n => document.querySelector('[data-hook="' + n + '"]'), f = q('bed-planting-full'), x = q('bed-planting-remove');
      if (!f || !x || f.parentElement !== x.parentElement) return null; const a = f.getBoundingClientRect(), b = x.getBoundingClientRect(), o = x.parentElement.getBoundingClientRect(), cs = getComputedStyle(f);
      return { line: Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2), gap: b.left - a.right, ends: Math.abs(a.left - o.left) < 2 && Math.abs(b.right - o.right) < 2, under: cs.textDecorationLine.includes('underline'), edge: parseFloat(cs.borderTopWidth) > 0 || cs.boxShadow !== 'none', tag: f.tagName }; }""")
    plain = page.evaluate("id => LRFRails.fixed(LRFApp.state.engine, { p: LRFApp.state.engine.planting(id) }) !== 'recorded'", sample["id"])
    verify("Planting details is an edged button (a border, or the ring the look draws) and Remove stands on its line at the far end, said plainly for a planting with no recorded work",
           bool(spot) and spot["line"] < 2 and spot["ends"] and spot["gap"] > 24 and not spot["under"] and spot["edge"] and spot["tag"] == "BUTTON" and plain and remove.inner_text().strip() == "Remove", spot)
    answer = (lambda: loc("card-said").inner_text()) if floating else (lambda: page.locator("#toast").inner_text())
    before, rows_before = key(), loc("card-planting").count()
    remove.click()
    verify("one click on Remove takes the planting out, the bed stays picked, its row is gone, and the answer offers Undo",
           record(sample["id"]) is None and selection() == {"type": "bed", "id": sample["bed"]} and loc("card-planting").count() == rows_before - 1
           and "Removed" in answer() and "Undo" in answer(), [selection(), answer()])
    undo()
    verify("one Undo after Remove brings the planting back with its row open", key() == before and row.get_attribute("aria-expanded") == "true")
    # a removal refused for a recorded harvest says why, keeps the harvest, and offers no Undo: an Undo there would take back the
    # harvest (#152, the running review)
    harvested = page.evaluate("""id => { const a = LRFApp, p = a.state.engine.planting(id), x = (a.harvestProducts(p) || [])[0];
      if (!x) return null;
      // put in as a record already in the plan: the page's own clock is before the sample's season, when no pick can be recorded (#742)
      const ok = a.commit('Record harvest', [{ kind: 'own', key: 'harvestEntries', before: a.state.plan.lrfNext?.harvestEntries || null, after: [...a.harvestEntries(),
        { id: 'h-check-152', plantingId: id, cropId: p.cropId, date: a.today(), name: x.name, unit: x.unit, thing: x.thing, space: '', marketable: 10, culls: 1 }] }]);
      return ok === false ? null : a.harvestEntries().filter(h => h.plantingId === id).length; }""", sample["id"])
    with_harvest = key()
    page.locator(item(sample["id"])).locator(hook("bed-planting-remove")).click()
    refused = answer()
    undo_offered = page.evaluate("""() => { const q = n => [...document.querySelectorAll('[data-hook="' + n + '"]')].filter(b => b.getClientRects().length > 0);
      return q('card-undo').length + q('toast-action').filter(b => /undo/i.test(b.textContent)).length; }""")
    entries = page.evaluate("id => LRFApp.harvestEntries().filter(h => h.plantingId === id).length", sample["id"])
    verify("a removal refused for a recorded harvest keeps the planting and its harvest, says why, and offers no Undo",
           bool(harvested) and record(sample["id"]) is not None and key() == with_harvest and entries == harvested and "Removed" not in refused and "harvest" in refused and undo_offered == 0,
           [harvested, entries, refused, undo_offered])
    # the same refusal from a picked planting (Delete with the keyboard on the map): the pick stays on it and the refusal is said there
    page.evaluate("id => LRFApp.select({ type: 'planting', id })", sample["id"])
    # Restoring the selected planting can redraw a busy map and card before the refusal is shown.
    page.evaluate("""id => {
      const a = LRFApp;
      window.harvestRefusalReselected = false;
      a.on('sel', () => {
        if (window.harvestRefusalReselected || a.state.sel?.type !== 'planting' || a.state.sel.id !== id) return;
        window.harvestRefusalReselected = true;
        const until = performance.now() + 80;
        while (performance.now() < until) { /* mimic a slow redraw */ }
      });
    }""", sample["id"])
    page.locator("body").focus()
    page.keyboard.press("Delete")
    page.wait_for_timeout(200)
    told = answer()
    delayed = page.evaluate("window.harvestRefusalReselected")
    undo_there = page.evaluate("""() => [...document.querySelectorAll('[data-hook="card-undo"], [data-hook="toast-action"]')].filter(b => b.getClientRects().length > 0 && /undo/i.test(b.textContent)).length""")
    verify("Delete on a picked planting with a recorded harvest keeps it picked, says why, and offers no Undo",
           delayed and record(sample["id"]) is not None and key() == with_harvest and selection() == {"type": "planting", "id": sample["id"]} and "harvest" in told and "Removed" not in told and undo_there == 0,
           [selection(), delayed, told, undo_there])
    page.evaluate("LRFApp.undo()")
    verify("Undo then takes back the harvest, and the plan is as it was", key() == before, key() == with_harvest)
    select_bed(sample["bed"])
    if row.get_attribute("aria-expanded") != "true":
        row.click()
    row.focus()
    page.keyboard.press("Delete")
    by_key = record(sample["id"]) is None and selection() == {"type": "bed", "id": sample["bed"]}
    undo()
    back = key() == before
    if row.get_attribute("aria-expanded") == "true":
        row.click()
    row.focus()
    page.keyboard.press("Delete")
    verify("the Delete key removes an open row's planting (Undo brings it back), and with no row open it removes nothing", by_key and back and key() == before, [by_key, back])
    row.click()
    # Check the shortcut and its row-removal helper during the view change, before the floating card has finished leaving.
    leaving = page.evaluate("""() => {
      LRFApp.setView('seeds');
      const button = document.querySelector('[inert] [data-hook="bed-planting-remove"]');
      const stillDrawn = !!button && button.getClientRects().length > 0;
      document.body.dispatchEvent(new KeyboardEvent('keydown', {key: 'Delete', bubbles: true, cancelable: true}));
      return { stillDrawn, acted: LRFCard.removeOpenRow() };
    }""")
    away = key() == before and record(sample["id"]) is not None
    if not away and record(sample["id"]) is None:
        page.evaluate("LRFApp.undo()")
    page.evaluate("LRFApp.setView('map')")
    select_bed(sample["bed"])
    verify("with the row open and another view on screen, Delete removes nothing and the row's Remove is inactive",
           away and not leaving["acted"] and leaving["stillDrawn"] == floating and row.get_attribute("aria-expanded") == "true",
           {"leaving": leaving, "kept": away})
    # a day focused in the open row's date picker: Delete and Backspace are the picker's, and remove nothing (#152, the running review)
    picker = page.locator(item(sample["id"])).locator(hook("bed-planting-date"))
    picker.click()
    cal = loc("card-cal")
    days = cal.locator(hook("card-cal-day"))
    has_days = days.count() > 0
    if has_days:
        days.first.focus()
    kept_keys = []
    for k in ("Delete", "Backspace"):
        page.keyboard.press(k)
        kept_keys.append(key() == before and record(sample["id"]) is not None and cal.is_visible())
    page.keyboard.press("Escape")
    verify("with a day focused in the open row's date picker, Delete and Backspace remove nothing", has_days and all(kept_keys), kept_keys)
    # the other things that can stand over the pick (Codex on #152): the share question on the map, the backup menu, and another view
    def both_keys(still):
        out = []
        for k in ("Delete", "Backspace"):
            page.keyboard.press(k)
            out.append(key() == before and record(sample["id"]) is not None and still())
        return out
    asked_here = page.evaluate("""a => { const p = LRFApp.state.engine.planting(a.id); LRFApp.setDate(LRFEngine.s2d(a.day));
      LRFApp.place({ cropId: p.cropId, varietyId: p.varietyId || undefined }, a.bed, LRFEngine.s2d(a.day), {}); return !!document.getElementById('shareAsk'); }""",
      {"id": sample["id"], "bed": sample["bed"], "day": sample["picking"]})
    share_keys = both_keys(lambda: page.locator("#shareAsk").count() == 1) if asked_here else []
    page.keyboard.press("Escape")
    verify("with the share question open, Delete and Backspace remove nothing and leave it open", asked_here and all(share_keys) and page.locator("#shareAsk").count() == 0, [asked_here, share_keys])
    select_bed(sample["bed"])
    if row.get_attribute("aria-expanded") != "true":
        row.click()
    page.click("#dataBtn")
    menu_open = page.evaluate("!document.getElementById('dataMenu').hidden")
    menu_keys = both_keys(lambda: page.evaluate("!document.getElementById('dataMenu').hidden")) if menu_open else []
    page.keyboard.press("Escape")
    page.evaluate("(() => { document.getElementById('dataMenu').hidden = true; })()")
    verify("with the backup menu open, Delete and Backspace remove nothing", menu_open and all(menu_keys), [menu_open, menu_keys])
    page.evaluate("id => LRFApp.select({ type: 'planting', id })", sample["id"])
    page.evaluate("LRFApp.setView('sow')")
    page.locator("body").focus()
    task_keys = both_keys(lambda: True)
    verify("with a planting picked and Tasks on screen, Delete and Backspace remove nothing", all(task_keys), task_keys)
    for _ in range(2):   # a fault removed it (once for each key at most): put it back before reading its row
        if key() != before:
            page.evaluate("LRFApp.undo()")
    page.evaluate("LRFApp.setView('map')")
    select_bed(sample["bed"])
    if row.count() and row.get_attribute("aria-expanded") != "true":
        row.click()
    # A real modal leaves the row drawn behind it, but the row's shortcut must be out of reach.
    dialog = page.locator("dialog:modal")
    in_dialog = lambda: dialog.is_visible() and dialog.evaluate("sheet => sheet.contains(document.activeElement)")
    kept_behind_dialog = {}
    for shortcut in ("Delete", "Backspace"):
        page.locator("#buildChip").click()
        focused = in_dialog()
        page.keyboard.press(shortcut)
        kept_behind_dialog[shortcut] = focused and in_dialog() and key() == before and record(sample["id"]) is not None
        page.keyboard.press("Escape")
        if record(sample["id"]) is None:
            undo()
    verify("Delete and Backspace in What changed leave the open row and its planting alone",
           all(kept_behind_dialog.values()) and row.get_attribute("aria-expanded") == "true", kept_behind_dialog)
    # recorded work: Remove asks first, Mark as failed before Remove anyway, and Escape leaves the plan alone
    page.evaluate("""id => { const a = LRFApp, p = a.state.engine.planting(id);
      return a.updatePlanting(id, { done: { ...(p.done || {}), sow: a.today() } }, 'Record a sowing'); }""", sample["id"])
    kept = key()
    can_fail = page.evaluate("id => !!LRFApp.failedRange(LRFApp.state.engine.planting(id))", sample["id"])
    remove = page.locator(item(sample["id"])).locator(hook("bed-planting-remove"))
    label = remove.inner_text().strip() if remove.count() else None
    remove.click()
    menu = loc("card-menu")
    acts = menu.locator(hook("card-menu-item")).evaluate_all("items => items.map(b => b.dataset.act)") if menu.count() else []
    verify("with its work recorded, Remove reads Remove… and asks first: Mark as failed… (where it can fail) before Remove anyway, and nothing is removed yet",
           label == "Remove…" and acts == (["fail", "remove"] if can_fail else ["remove"]) and key() == kept and can_fail, [acts, can_fail])
    page.keyboard.press("Escape")
    verify("Escape closes that question and leaves the plan alone", not menu.is_visible() and key() == kept)
    # the Delete key asks the same question (Codex on #152)
    row.focus()
    page.keyboard.press("Delete")
    keyed = menu.locator(hook("card-menu-item")).evaluate_all("items => items.map(b => b.dataset.act)") if menu.count() else []
    asked = key() == kept and keyed == acts
    page.keyboard.press("Escape")
    verify("with its work recorded, the Delete key asks the same question first, and Escape leaves the plan alone", asked and not menu.is_visible() and key() == kept, keyed)
    # with the question open, a Delete or Backspace in it neither removes nor closes it (#152)
    remove.click()
    stays = []
    for k in ("Delete", "Backspace"):
        page.keyboard.press(k)
        stays.append(key() == kept and menu.is_visible())
    page.keyboard.press("Escape")
    verify("with the question open, Delete and Backspace remove nothing", all(stays) and key() == kept, stays)
    if can_fail:
        remove.click()
        menu.locator(hook("card-menu-item") + '[data-act="fail"]').click()
        verify("Mark as failed… from that question opens the failure calendar, which says what the day would do", page.locator(hook("card-cal") + '[data-use="card-fail-cal"]').is_visible() and key() == kept)
        page.keyboard.press("Escape")
    remove.click()
    menu.locator(hook("card-menu-item") + '[data-act="remove"]').click()
    gone = record(sample["id"]) is None
    undo()
    verify("Remove anyway takes it out, and Undo brings it back with its record", gone and key() == kept, gone)
    undo()
    verify("Undo of the recorded sowing leaves the plan as it was", key() == before)

    select_bed(sample["bed"])
    second_page = context.new_page()
    load(second_page)
    second_page.wait_for_function("!!LRFApp.windowState()")
    second_page.evaluate("id => { LRFApp.setView('map'); LRFApp.select({type: 'bed', id}); }", sample["bed"])
    second_page.locator(planting(sample["id"])).click()
    verify("a secondary window can browse the season but cannot change date, variety, or sale use", second_page.locator(hook("bed-season")).is_visible() and second_page.locator(hook("bed-planting-date")).is_disabled() and second_page.locator(hook("bed-planting-variety")).is_disabled() and second_page.locator(hook("card-sale")).is_disabled())
    verify("a secondary window has no Remove on an open row", second_page.locator(hook("bed-season")).is_visible() and second_page.locator(hook("bed-planting-remove")).count() == 0)
    second_page.close()

    if floating:
        # ── #444: Comes out + nextHere on Map bed card & tip, Timeline bar end mark & tip, Find a crop for this bed -> Openings ──
        subjects = page.evaluate("""() => {
          const A = LRFApp, E = LRFEngine, W = LRFWeek, eng = A.state.engine;
          const all = A.state.plan.plantings.map(p => {
            const r = eng.calc(p);
            if (!r || r.b.active === false) return null;
            const rem = eng.removalOf(p, r);
            if (!rem || rem.kind === 'never-in-ground' || !E.validDate(rem.out)) return null;
            const next = W.nextHere(eng, p, r, { rem });
            return { id: p.id, bed: r.b.id, crop: r.c.name, soil: eng.isSoilBed(r.b), env: eng.envOf(r.b), ct: !!r.ct, rack: !!r.rack,
              onMap: !!LRFMap.element(r.b.id), out: E.d2s(rem.out), outLabel: LRFUI.day(rem.out),
              freeFrom: E.validDate(rem.freeFrom) ? E.d2s(rem.freeFrom) : '',
              mid: E.d2s(E.addDays(r.field, Math.max(1, Math.floor(E.dayDiff(rem.out, r.field) / 2)))),
              hasOpen: !!(eng.isSoilBed(r.b) && !rem.follows && !rem.crowded && E.validDate(rem.freeFrom) && rem.freeUntil === null && LRFOpenings.forBed(r.b.id, rem.freeFrom).length),
              next };
          }).filter(Boolean);
          const pick = fn => all.find(fn) || null;
          return {
            followed: pick(x => x.soil && x.onMap && x.next.startsWith('Next here:')),
            crowded: pick(x => x.soil && x.onMap && x.next.includes('before the ')),
            openAfter: pick(x => x.soil && x.onMap && x.env === 'heated' && /tomato/i.test(x.crop) && x.hasOpen)
              || pick(x => x.soil && x.onMap && x.hasOpen),
            ct: pick(x => x.ct && x.onMap),
            rack: pick(x => x.rack)
          };
        }""")
        verify("fixture has followed, crowded, open-after, container and bench subjects for #444",
               all(subjects[k] for k in ("followed", "crowded", "openAfter", "ct", "rack")), subjects)
        if all(subjects[k] for k in ("followed", "crowded", "openAfter", "ct", "rack")):
            # 1. Bed card wording for followed, crowded, open-after + zero overlap
            for kind, sub, want_btn in (("followed", subjects["followed"], False), ("crowded", subjects["crowded"], False), ("openAfter", subjects["openAfter"], True)):
                date(sub["mid"])
                select_bed(sub["bed"])
                page.wait_for_timeout(200)
                got = page.evaluate("""id => {
                  const it = document.querySelector('[data-hook="bed-planting-item"][data-planting="' + id + '"]');
                  if (!it) return null;
                  const out = it.querySelector('[data-hook="bed-planting-out"]');
                  const btn = it.querySelector('[data-hook="card-find-crop"]');
                  const copy = it.querySelector('.bed-planting-copy');
                  const tail = it.querySelector('.bed-planting-tail');
                  let hit = false;
                  if (out && tail) {
                    const tr = tail.getBoundingClientRect();
                    const rng = document.createRange(); rng.selectNodeContents(out);
                    hit = [...rng.getClientRects()].some(bx => bx.right > tr.left - 0.5 && bx.left < tr.right + 0.5 && bx.bottom > tr.top + 0.5 && bx.top < tr.bottom - 0.5);
                  }
                  return { text: out ? out.textContent : '', btn: btn ? btn.textContent : '', from: btn ? btn.dataset.from : '',
                    hit, spill: copy ? copy.scrollWidth > copy.clientWidth + 1 : false, bad: /nothing follows|day out/i.test(it.textContent || '') };
                }""", sub["id"])
                want_text = f"Comes out {sub['outLabel']} · {sub['next']}"
                verify(f"#444 bed card ({kind}) shows exact Comes out sentence, right button state, no overlap, no retired words",
                       bool(got) and got["text"] == want_text and (got["btn"] == "Find a crop for this bed" if want_btn else got["btn"] == "")
                       and (not want_btn or got["from"] == sub["freeFrom"]) and not got["hit"] and not got["spill"] and not got["bad"],
                       {"want": want_text, "got": got})

            # 2. "Find a crop for this bed" opens Openings on that bed from freeFrom, and Show all beds clears the scope
            oa = subjects["openAfter"]
            page.locator(f'[data-hook="bed-planting-item"][data-planting={json.dumps(oa["id"])}] [data-hook="card-find-crop"]').click()
            page.wait_for_timeout(400)
            op_state = page.evaluate("""() => {
              const sheet = document.querySelector('[data-hook="openings-sheet"][open]');
              const scope = document.querySelector('[data-hook="openings-bed-scope"]');
              const rows = [...document.querySelectorAll('[data-hook="openings-row"]')].map(r => ({ bed: r.dataset.bed, from: r.dataset.from }));
              return { open: !!sheet, bed: scope ? scope.dataset.bed : '', from: scope ? scope.dataset.from : '', rows };
            }""")
            verify("#444 Find a crop for this bed opens Openings on that bed from freeFrom",
                   op_state["open"] and op_state["bed"] == oa["bed"] and op_state["from"] == oa["freeFrom"]
                   and len(op_state["rows"]) > 0 and all(r["bed"] == oa["bed"] and r["from"] >= oa["freeFrom"] for r in op_state["rows"]),
                   op_state)
            page.locator(hook("openings-bed-clear")).click()
            page.wait_for_timeout(300)
            cleared = page.evaluate("""bed => ({ scope: !!document.querySelector('[data-hook="openings-bed-scope"]'),
              otherBeds: [...document.querySelectorAll('[data-hook="openings-row"]')].some(r => r.dataset.bed !== bed) })""", oa["bed"])
            verify("#444 Show all beds clears the bed filter on Openings", not cleared["scope"] and cleared["otherBeds"], cleared)
            page.locator(hook("openings-done")).click()
            page.wait_for_timeout(200)

            # 3. Map hover tip shows Comes out + nextHere
            page.evaluate("LRFApp.select(null)")
            date(oa["mid"])
            page.evaluate("id => LRFMap.fitSpaces([id], false, .65)", oa["bed"])
            page.wait_for_timeout(250)
            pt = page.evaluate("""id => {
              const b = document.querySelector('#mapBeds [data-bed="' + id + '"] .bed-base').getBoundingClientRect();
              for (const f of [0.5, 0.35, 0.65, 0.25, 0.75]) {
                const x = Math.round(b.left + b.width / 2), y = Math.round(b.top + b.height * f);
                if (document.elementFromPoint(x, y)?.closest('[data-bed="' + id + '"]')) return { x, y };
              }
              return null;
            }""", oa["bed"])
            if pt:
                page.mouse.move(pt["x"], pt["y"])
                page.wait_for_timeout(300)
            tip_out = page.evaluate("""() => {
              const tip = document.querySelector('[data-hook="map-tip"]');
              const outs = [...document.querySelectorAll('[data-hook="map-tip-out"]')].map(el => el.textContent);
              return { visible: !!(tip && !tip.hidden), outs, bad: /nothing follows|day out/i.test((tip && tip.textContent) || '') };
            }""")
            want_oa = f"Comes out {oa['outLabel']} · {oa['next']}"
            verify("#444 Map hover tip shows exact Comes out sentence",
                   tip_out["visible"] and want_oa in tip_out["outs"] and not tip_out["bad"], {"want": want_oa, "got": tip_out})
            page.mouse.move(5, 5)
            page.wait_for_timeout(150)

            # 4. Containers and benches never say what is next and never show Find a crop for this bed
            for label, sub in (("container group", subjects["ct"]), ("bench", subjects["rack"])):
                if label == "container group":
                    select_bed(sub["bed"])
                else:
                    page.evaluate("id => LRFApp.select({ type: 'planting', id })", sub["id"])
                page.wait_for_timeout(250)
                shared = page.evaluate("""() => {
                  const card = document.querySelector('[data-hook="card"]');
                  const outs = [...card.querySelectorAll('[data-hook="bed-planting-out"], [data-hook="card-out"]')].map(el => el.textContent);
                  const findBtns = card.querySelectorAll('[data-hook="card-find-crop"]').length;
                  const leaks = outs.filter(t => /next here|nothing planned|already in|before the|nothing follows|day out/i.test(t));
                  return { n: outs.length, findBtns, leaks, outs: outs.slice(0, 3) };
                }""")
                verify(f"#444 {label} never says what is next and offers no Find a crop button",
                       shared["findBtns"] == 0 and not shared["leaks"], shared)

            # 5. Timeline bar end mark, clean-up days, opening after, and Timeline hover tip (including staged Nov 24 + 2 turnover days -> Nov 27)
            page.evaluate("LRFApp.select(null); LRFApp.setView('timeline');")
            page.wait_for_timeout(500)
            staged = page.evaluate("""bedId => {
              const A = LRFApp, E = LRFEngine, eng = A.state.engine, y = A.planYear();
              const tom = eng.crops().find(c => /^tomato$/i.test(c.name)) || eng.crops().find(c => /tomato/i.test(c.name));
              const old = eng.plantingsIn(bedId).map(p => ({ before: p, after: null }));
              const p = { id: 'bs444-nov24', cropId: tom.id, bedId, date: `${y}-05-01`, ft: eng.capOf(eng.bedOf(bedId)), harvestEnd: `${y}-11-24`, turnover: 2 };
              const ok = A.commit('Stage #444 Nov 24 tomato', [...old, { before: null, after: p }], { unchecked: true });
              return { ok, id: p.id, bedId, freeFrom: `${y}-11-27` };
            }""", oa["bed"])
            page.wait_for_timeout(500)
            page.evaluate("id => { const b = document.querySelector('#tlBody .tl-bar[data-planting=\"' + id + '\"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); }", staged["id"])
            page.wait_for_timeout(300)
            tl_geom = page.evaluate("""({ id, bedId, freeFrom }) => {
              const b = document.querySelector('#tlBody .tl-bar[data-planting="' + id + '"]');
              if (!b) return null;
              const mark = b.querySelector('[data-hook="tl-out-mark"]');
              const turn = b.querySelector('.ph-turn');
              const row = b.closest('.tl-row');
              const open = row ? row.querySelector('.tl-open[data-opening^="' + bedId + '|' + freeFrom + '|"]') : null;
              const br = b.getBoundingClientRect(), mr = mark && mark.getBoundingClientRect(), tr = turn && turn.getBoundingClientRect();
              return {
                x: Math.round(br.left + Math.min(24, br.width / 2)),
                y: Math.round(br.top + br.height / 2),
                hasMark: !!(mr && mr.width > 0),
                hasTurn: !!(tr && tr.width > 0),
                markBeforeTurn: !!(mr && tr && Math.abs(mr.right - tr.left) <= 2.5),
                hasOpenAfter: !!open,
                title: b.getAttribute('title') || ''
              };
            }""", staged)
            verify("#444 Timeline bar ends with end mark, 2 clean-up days, and Nov 27 opening",
                   bool(tl_geom) and tl_geom["hasMark"] and tl_geom["hasTurn"] and tl_geom["markBeforeTurn"] and tl_geom["hasOpenAfter"]
                   and "Comes out Nov 24 · Nothing planned here after this" in tl_geom["title"], tl_geom)
            if tl_geom:
                page.mouse.move(tl_geom["x"], tl_geom["y"])
                page.wait_for_timeout(600)
                tl_hint = page.evaluate("""() => {
                  const h = document.querySelector('[data-hook="card-hint"]');
                  const out = h && h.querySelector('[data-hook="card-hint-out"]');
                  return { visible: !!(h && h.getClientRects().length), text: out ? out.textContent : '', bad: /nothing follows|day out/i.test((h && h.textContent) || '') };
                }""")
                verify("#444 Timeline hover tip reads exact Comes out Nov 24 sentence",
                       tl_hint["visible"] and tl_hint["text"] == "Comes out Nov 24 · Nothing planned here after this" and not tl_hint["bad"], tl_hint)
                page.mouse.move(5, 5)
                page.wait_for_timeout(150)
            page.evaluate("id => LRFApp.select({ type: 'planting', id })", staged["id"])
            page.wait_for_timeout(300)
            page.locator(hook("card-find-crop")).click()
            page.wait_for_timeout(400)
            nov_op = page.evaluate("""() => {
              const scope = document.querySelector('[data-hook="openings-bed-scope"]');
              const rows = [...document.querySelectorAll('[data-hook="openings-row"]')].map(r => ({ bed: r.dataset.bed, from: r.dataset.from }));
              return { bed: scope ? scope.dataset.bed : '', from: scope ? scope.dataset.from : '', rows };
            }""")
            verify("#444 Find a crop for this bed from Nov 24 planting opens on that bed from Nov 27",
                   nov_op["bed"] == staged["bedId"] and nov_op["from"] == staged["freeFrom"]
                   and any(r["bed"] == staged["bedId"] and r["from"] == staged["freeFrom"] for r in nov_op["rows"]), nov_op)
            page.locator(hook("openings-done")).click()
            page.wait_for_timeout(200)
            page.evaluate("LRFApp.select(null); LRFApp.undo(); LRFApp.setView('map');")
            page.wait_for_timeout(300)
            verify("#444 Undo after staged Nov 24 check restores the plan", key() == initial)


def run():
    chrome = os.environ.get("LRF_CHROME", "/usr/bin/google-chrome")
    width = int(os.environ.get("WIDTH", "1280"))
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome, args=["--no-sandbox"])
        for floating in (False, True):
            with browser.new_context(viewport={"width": width, "height": 900}) as context:
                context.add_init_script(SIDE_PANEL)
                run_surface(context, floating)
        browser.close()


try:
    run()
    check("no page errors", not errors, errors)
except Exception as error:
    check("the checks ran to their end", False, str(error))
print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": [r["name"] for r in failed], "details": failed}))
sys.exit(bool(failed))
