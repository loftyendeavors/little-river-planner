"""The harvest sheet (js/harvestpage.js) in a real browser on the made-up farm, which has no restaurants, on a pretended July 27, at WIDTH wide:
the crops to pick stand in the order the gardens are walked; part of a bed is picked by its rows, with a row left out and the handle pulled, on a
computer and a phone; the rest is left, taken back and undone; the walking order is set; another day's harvest and its culls are recorded in the
one window; a harvest recorded wrong is put right in its place; a sheet for a later day records nothing; the sheet prints; an order the beds can't fill, and a sheet left open over midnight, record
nothing by themselves.
usage: python3 -I harvest_check.py <app-dir> <shots-dir>     env: WIDTH=1440
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import TimeoutError as Late, sync_playwright
target, shots, WIDTH = Path(sys.argv[1]), Path(sys.argv[2]), int(os.environ.get("WIDTH", "1440"))
shots.mkdir(parents=True, exist_ok=True)
PHONE, DAY = WIDTH < 700, "2027-07-27"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, errors = 0, [], []
def check(name, ok, detail=None):
    global passed
    if ok: passed += 1
    else: failed.append(f"{name}: {json.dumps(detail, default=str)[:600]}")

def run(page):
    js = page.evaluate
    hook = lambda name: page.locator(f'[data-hook="{name}"]')
    shot = lambda name: page.screenshot(path=str(shots / f"{name}-{WIDTH}.png"))
    entries = lambda: js("LRFApp.harvestEntries().map(h => ({ ...h }))")
    line = lambda: js("(() => { const x = LRFHarvestPage.line(); return { key: x.key, name: x.name, unit: x.unit, have: x.have, need: x.need, done: x.done, left: x.left, beds: x.plantings.length, latest: x.latest && x.latest.id }; })()")
    keys = lambda: page.locator('#pickWrap [data-line]').evaluate_all("all => all.map(x => x.dataset.line)")
    pick_line = lambda key: page.locator(f'#pickWrap [data-line="{key}"]').click()
    later = lambda: page.clock.run_for(1000)   # a second press at once is taken for the first
    off_side = lambda: js("(() => { const v = document.getElementById('pickView'); return v.scrollWidth - v.clientWidth; })()") > 1
    def fresh():
        """The page as it opens: on a phone from the bar below, else from Harvest above."""
        js("LRFSowView.openPage('sow')")
        if PHONE: page.locator('[data-place="harvest"]').click()
        else: page.locator('[data-word-btn="harvest"]').click()
        page.wait_for_selector("#pickWrap [data-line]")

    fresh()
    check("Harvest opens the sheet while there is something to pick", js("LRFApp.state.view") == "pick")
    first = keys()
    order = js("LRFPlanShape.harvestOrder(LRFApp.state.plan)")
    walked = [order.index(k.split("@")[1].rstrip("+")) for k in first]
    check("the crops stand in the order the gardens are walked", len(first) > 5 and walked == sorted(walked), first)
    check("nothing is said of kitchens on a farm that has none", "order" not in page.locator("#pickWrap").inner_text().replace("The order I walk", "") and page.locator(".np-segment").count() == 0, page.locator("#pickWrap").inner_text()[:300])
    check("the list keeps inside the page", not off_side()); shot("list")

    # part of a bed: the heads of lettuce, in beds that have rows
    key = next(k for k in first if k.startswith("lettuce_head|head@g-north-field"))
    pick_line(key); was = line()
    told = page.locator("#pickWrap [data-bed]").evaluate_all("all => all.map(b => b.getAttribute('aria-label'))"); share = page.locator("#pickWrap [data-bed] > strong").all_inner_texts()
    check("each bed of heads says how far to cut it, how many heads that is and what share of the bed", len(told) == was["beds"] and all("ft, " in t and "head" in t for t in told) and len(share) == len(told), [told, share])
    # a bed is painted when the browser has laid it out, which can be after the press is answered: until then its canvas is clear
    try: page.wait_for_function("(() => { const c = document.querySelector('#pickWrap [data-bed] canvas'); return c.getContext('2d').getImageData(Math.round(c.width * 0.98), 1, 1, 1).data[3] > 0; })()", timeout=10000)
    except Late: pass   # the check below says it
    colored = js("(() => { const c = document.querySelector('#pickWrap [data-bed] canvas'), g = c.getContext('2d'), at = x => [...g.getImageData(Math.round(c.width * x), 1, 1, 1).data].slice(0, 3); return [at(0.02), at(0.98), c.width > 200]; })()")
    check("and its plants are drawn, in color from its start and not to its end where only a part is cut", colored[2] and (colored[0] != colored[1] or share[0] == "100%"), [colored, share])
    check("a forecast is not recorded as it stands: it is gray until an amount is written", hook("pick-amount").input_value() == "" and hook("pick-amount").get_attribute("placeholder") != "")
    hook("pick-part").click(); rows, grip = page.locator("#pickWrap [data-row]"), hook("pick-grip")
    n = rows.count(); feet = float(grip.first.get_attribute("aria-valuemax"))
    check("a bed opens to its rows, all of them marked, under one handle", n > 1 and grip.count() == 1 and page.locator('#pickWrap [data-row][aria-checked="true"]').count() == n, [n, grip.count()])
    rows.nth(n - 1).click()
    check("a row pressed is left out", page.locator('#pickWrap [data-row][aria-checked="true"]').count() == n - 1 and grip.count() == 1)
    box, track = grip.bounding_box(), rows.first.bounding_box(); x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.mouse.move(x, y); page.mouse.down()
    x = track["x"] + track["width"] * 0.4
    page.mouse.move(x, y, steps=6); page.mouse.up(); at = float(grip.first.get_attribute("aria-valuenow")); box = grip.bounding_box()
    check("the handle pulled says how far the rows are picked, and stays under the finger", abs(at - feet * 0.4) <= feet * 0.06 and abs(box["x"] + box["width"] / 2 - x) < 8 and abs(box["y"] + box["height"] / 2 - y) < 8, [at, feet, box, x, y])
    less, whole = js("[Number(document.querySelector('[data-hook=pick-amount]').placeholder), LRFHarvestPage.line().plantings.find(x => x.bed.id === document.querySelector('.np-hv-field[data-open]').dataset.bed).all]")
    check("and the amount follows the rows as they are marked", abs(less - whole * (n - 1) / n * at / feet) <= 1, [less, whole, n, at, feet])
    grip.first.press("End"); grip.first.press("ArrowLeft"); to = float(grip.first.get_attribute("aria-valuenow"))
    check("the arrow keys move the handle, a step at a time", feet - 1.01 <= to < feet, [to, feet])
    shot("rows"); hook("pick-amount").fill("17"); hook("pick-save").click()
    new = entries()[-1]
    check("the harvest keeps the amount, and which rows were picked and how far", new["marketable"] == 17 and new["date"] == DAY and [(r["row"], r["from"], r["to"]) for r in new["part"]] == [(i + 1, 0, to) for i in range(n - 1)], new)
    if PHONE: pick_line(key) if hook("pick-line").count() else None
    now = line(); later()
    check("the crop is begun, with the rest still to pick", now["key"] == key and now["have"] == 17 and now["need"] > 0 and not now["done"], now)
    hook("pick-part").click() if hook("pick-part").count() else page.locator('#pickWrap [data-bed]').first.click()
    if page.locator("#pickWrap [data-row]").count():
        starts = js("LRFApp.harvestRows(LRFHarvestPage.line().latest.plantingId)")
        check("a bed opened again begins where the picking stopped", starts and page.locator("#pickWrap [data-row]").count() > 0, starts); shot("again")
        hook("pick-all").click()

    # the rest is left, and each step can be taken back
    hook("pick-leave").click(); left = next(h for h in entries() if h["id"] == new["id"])
    check("Leave ends the crop at what was picked, and the page goes on to the next", left.get("left") is True and (line()["key"] != key), [left, line()]); shot("left")
    js("LRFApp.undo()")
    check("Undo opens it again", not next(h for h in entries() if h["id"] == new["id"]).get("left"))
    js("LRFApp.redo()")
    if PHONE: hook("pick-tally").click()
    pick_line(key); check("a crop that is done says so, and offers no second harvest", line()["done"] and hook("pick-save").count() == 0); shot("done")
    count = len(entries()); hook("pick-back").click()
    check("Take back removes the harvest, and the crop is to be picked again", len(entries()) == count - 1 and not js("k => LRFHarvestDay && LRFHarvestPage.line().key === k && LRFHarvestPage.line().done", key))

    # an amount written over more than one bed
    fresh(); pick_line(key); count = len(entries()); beds = line()["beds"]; hook("pick-amount").fill("40"); hook("pick-save").click(); added = entries()[count:]
    if PHONE: check("on a phone the key that was pressed says what is recorded, in place of both keys", "40 heads picked" in page.locator(".np-hv-keys").inner_text() and hook("pick-save").count() == 0, page.locator("#pickWrap").inner_text()[-200:]); shot("said"); later(); later()
    check("the sheet says what was recorded where it was picked, and covers nothing with a message", hook("pick-undo").count() == 1 and not page.locator("#toast.show").count(), page.locator("#pickWrap").inner_text()[-200:]); shot("saved")
    hook("pick-undo").click(); undone = len(entries()); hook("pick-amount").fill("40"); hook("pick-save").click(); later(); later(); added = entries()[count:]
    check("its Undo takes back what one press wrote in every bed, and has the crop in hand again", undone == count and line()["key"] != key and len(added) >= 1, [undone, count, line()])
    check("an amount written once is shared over the beds it comes from", sum(h["marketable"] for h in added) == 40 and 1 <= len(added) <= beds, [added, beds])
    js("id => { const was = LRFApp.harvestEntries().find(h => h.id === id); LRFApp.correctHarvest(was, { marketable: was.marketable + 1, culls: 0 }); }", added[0]["id"]); after = hook("pick-undo").count(); js("LRFApp.undo()")
    check("once it is corrected the sheet no longer says the old amount, nor offers the Undo that would take all of it back", [after, hook("pick-undo").count()] == [0, 1], [after, hook("pick-undo").count()])
    if PHONE: hook("pick-tally").click()
    pick_line(key); hook("pick-back").click(); check("Take back removes all that one press wrote", len(entries()) == count, entries()[count:]); js("LRFApp.undo()")
    js("LRFApp.undo()"); check("one Undo takes all of it back", len(entries()) == count)

    # towers have no rows to color, and are picked all the same
    NO_ROWS = "(() => { const x = LRFHarvestPage.line(); return !x.done && x.need > 0 && x.plantings.length > 0 && x.plantings.every(p => !LRFApp.state.engine.isSoilBed(p.bed)); })()"
    for tower in first:
        fresh(); pick_line(tower)
        if js(NO_ROWS): break
    said = page.locator("#pickWrap h4").first.inner_text()
    check("a crop that is ready in towers is not said to have nothing to pick", js(NO_ROWS) and "Nothing" not in said, [tower, said]); shot("tower")

    # the order the gardens are walked in
    fresh()
    if PHONE: hook("pick-more-menu").click(); hook("pick-walk").click()
    else: page.get_by_role("button", name="The order I walk").click()
    window = page.locator('dialog[open]'); names = window.locator("[aria-pressed]"); last = names.nth(names.count() - 1); word = last.inner_text().strip(); last.click()
    shot("walk"); window.get_by_role("button", name="Save this order").click()
    now = js("LRFPlanShape.harvestOrder(LRFApp.state.plan)")
    check("the garden pressed first is walked first, and the others follow as they stood", now[0] == order[-1] and now[1:] == order[:-1], [word, now, order])
    js("LRFApp.undo()"); check("and Undo gives the old order back", js("LRFPlanShape.harvestOrder(LRFApp.state.plan)") == order)

    # the one window for another day, with culls
    if PHONE: hook("pick-more-menu").click(); hook("pick-form").click()
    else: js("LRFHarvestForm.open()")
    form = page.locator('dialog[open]'); form.get_by_label("Harvest date").fill("2027-07-26"); form.get_by_label("Harvest date").dispatch_event("change")
    form.get_by_label("Find planting").fill("tomato"); form.get_by_label("Marketable quantity").fill("6"); form.get_by_label("Cull quantity").fill("2"); shot("form"); hook("pick-save").last.click()
    new = entries()[-1]
    check("another day's harvest is recorded with its culls", [new["date"], new["marketable"], new["culls"]] == ["2027-07-26", 6, 2], new)

    # a harvest recorded wrong, put right where it stands: two pickings of one basil on one day, the first typed as 3 lb where it was 5
    BASIL, JUNE = "p0140", "2027-06-25"; js("LRFHarvestPage.setDay('')")
    for id, good, bad in (("first", 3, 1), ("second", 8, 2)): js("a => LRFApp.recordHarvest(a)", {"id": id, "plantingId": BASIL, "date": JUNE, "thing": "", "unit": "lb", "marketable": good, "culls": bad})
    of_day = lambda: [[h["id"], h["marketable"], h["culls"]] for h in entries() if h["date"] == JUNE]
    week = lambda: js("""day => { const F = LRFForecast, on = LRFApp.harvestEntries().filter(h => h.cropId === 'basil' && h.unit === 'lb' && F.monday(LRFEngine.s2d(h.date)) - F.monday(LRFEngine.s2d(day)) === 0); return on.reduce((n, h) => n + h.marketable, 0); }""", JUNE)
    window, fixing = page.locator("dialog[open]"), hook("pick-correcting")
    good, bad, keep = fixing.get_by_label("Correct amount"), fixing.get_by_label("Correct culls"), hook("pick-correct")
    def edit():
        if not window.count(): js("day => LRFHarvestForm.open({ date: day })", JUNE)
        hook("pick-edit").first.click(); page.wait_for_selector('[data-hook="pick-correcting"]')
    before = entries(); steps = js("LRFApp.state.undo.length"); edit()
    check("a harvest of the day opens in the same window, alone, at its amount, with nothing to save yet", [good.input_value(), bad.input_value()] == ["3", "1"] and good.evaluate("x => x === document.activeElement") and not keep.is_enabled() and window.count() == 1 and not hook("pick-save").last.is_visible(), [good.input_value(), bad.input_value()])
    shut = []
    for wrong in ("-5", "", "0"):
        good.fill(wrong); bad.fill("0"); shut.append(keep.is_enabled()); good.press("Enter")
    check("an amount that is none is not saved, by the key or by Enter", not any(shut) and entries() == before, shut)
    good.fill("5"); good.press("Escape")
    check("Escape closes the harvest and not the window, with the harvest as it was", entries() == before and window.count() == 1 and fixing.count() == 0)
    edit(); good.fill("5"); window.get_by_role("button", name="Close").click()
    check("and so does Close, back to the day", entries() == before and js("LRFApp.state.undo.length") == steps and window.count() == 1 and fixing.count() == 0, entries()[-2:])
    if PHONE: page.set_viewport_size({"width": WIDTH, "height": 844 - 336})
    edit(); good.fill("5"); shot("correct")
    room = fixing.evaluate("d => { const r = d.querySelector('input').getBoundingClientRect(), k = d.querySelector('[data-hook=pick-correct]').getBoundingClientRect(), w = d.closest('dialog'); return { top: r.top, keys: k.bottom, tall: innerHeight, wide: w.scrollWidth - w.clientWidth }; }")
    check("it keeps to the page" + (", its amount and its Save clear of a keyboard of 336 points" if PHONE else ""), room["top"] >= 0 and room["wide"] <= 0 and room["keys"] <= room["tall"], room)
    keep.click()
    if PHONE: page.set_viewport_size({"width": WIDTH, "height": 844})
    check("the amount put right is the same harvest with the same id, in one step; the other is untouched, and the day comes to 13 lb and 3 of culls", of_day() == [["first", 5, 1], ["second", 8, 2]] and week() == 13 and js("LRFApp.state.undo.length") == steps + 1, [of_day(), week()])
    said = " ".join(window.locator(".np-hv-day-entries").inner_text().split()); check("the day's list says the new amounts, and what it was", all(x in said for x in ("5 lb", "8 lb", "3 lb")), said)
    hook("pick-undo").click(); check("one Undo beside it gives it back as it was", entries() == before and week() == 11 and hook("pick-undo").count() == 0, of_day())
    edit(); hook("pick-back").click(); gone = of_day(); js("LRFApp.undo()"); check("Take back stands beside it for one that was never picked", gone == [["second", 8, 2]] and entries() == before, gone)
    window.get_by_role("button", name="Close").click()
    # changed on another device while the row stood open
    edit(); js("() => { const l = LRFApp.state.plan.lrfNext, at = l.harvestEntries.findIndex(h => h.id === 'first'); l.harvestEntries = l.harvestEntries.map((h, i) => (i === at ? { ...h, marketable: 4 } : h)); }"); good.fill("6"); keep.click()
    check("nothing is written over what another device made of it in the meantime, and that is said", of_day()[0] == ["first", 4, 1] and fixing.count() == 1 and "another device" in fixing.inner_text(), [of_day(), fixing.inner_text()])
    window.get_by_role("button", name="Close").click(); window.get_by_role("button", name="Close").click()
    # as saved
    js("LRFApp.takeBackHarvest('first')"); js("a => LRFApp.recordHarvest(a)", {"id": "again", "plantingId": BASIL, "date": JUNE, "thing": "", "unit": "lb", "marketable": 3, "culls": 1})
    js("LRFHarvestForm.open({ date: '%s' })" % JUNE); hook("pick-edit").last.click(); good.fill("5"); good.press("Enter"); window.get_by_role("button", name="Close").click(); held = of_day()
    page.wait_for_function("!LRFApp.pending()"); later(); page.wait_for_function("!LRFApp.pending()"); page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    check("what was put right is there after the page is loaded again", of_day() == held == [["second", 8, 2], ["again", 5, 1]] and week() == 13, [held, of_day()])
    fresh()

    # one harvest after another from one garden: its name finds its own plantings first, and the next is asked for, not taken for granted
    js("day => LRFHarvestForm.open({ date: day })", JUNE); window.get_by_label("Find planting").fill("House B")
    place, HERE = window.locator("select").first, "ids => { const e = LRFApp.state.engine; return ids.map(id => e.gardenOf(e.bedOf(e.planting(id).bedId)).name === 'House B'); }"
    here = js(HERE, [x for x in place.locator("option").evaluate_all("all => all.map(x => x.value)") if x])
    check("a garden searched for by name has its own plantings first, and one of them chosen", here[0] and here == sorted(here, reverse=True) and js(HERE, [place.input_value()]) == [True], here)
    other = place.locator("option").evaluate_all("all => all.map(x => x.value)")[here.index(False)]; place.select_option(other)
    when = window.get_by_label("Harvest date"); when.fill("2027-06-24"); when.dispatch_event("change")
    check("a planting chosen by hand further down stays chosen when the day is changed", place.input_value() == other, [other, place.input_value()])
    when.fill(JUNE); when.dispatch_event("change")
    place.select_option(BASIL); window.get_by_label("Marketable quantity").fill("4"); hook("pick-save").last.click(); page.get_by_role("button", name="Another in House B").click()
    check("Another in House B opens on the same day with its plantings, and none is chosen", [window.get_by_label("Harvest date").input_value(), place.input_value(), hook("pick-save").last.is_enabled()] == [JUNE, "", False] and js(HERE, [place.locator("option").nth(1).get_attribute("value")]) == [True])
    window.get_by_role("button", name="Close").click(); js("LRFApp.undo()"); fresh()

    # a later day: what will be ready, and nothing to record yet
    js("LRFHarvestPage.setDay('2027-08-17')")
    if PHONE: page.locator("#pickWrap [data-line]").first.click()
    check("a sheet for a later week lists its crops, and says when a picking is recorded", len(keys()) + PHONE > 0 and hook("pick-save").count() == 0 and "recorded on the day it is made" in page.locator("#pickWrap").inner_text(), page.locator("#pickWrap").inner_text()[:300])
    js("LRFHarvestPage.setDay('')")

    # on paper
    SHEET = "() => { const s = document.getElementById('printSheet'); return { rows: [...s.querySelectorAll('[data-hook=pick-row]')].map(r => r.dataset.line).sort(), slips: [...s.querySelectorAll('[data-hook=pick-slip]')].map(x => x.dataset.kitchen), text: s.textContent }; }"
    js("() => { window.prints = 0; window.print = () => { window.prints += 1; }; }"); fresh()
    if PHONE: hook("pick-more-menu").click()
    hook("pick-print").click(); hook("print-go").click(); paper = js(SHEET); js("LRFPrint.close()")
    check("the printed sheet has every crop of the day once, and no crate slip without an order", js("window.prints") == 1 and paper["rows"] == sorted(first) and not paper["slips"] and "Lettuce" in paper["text"], [paper["rows"][:5], first[:5]])

    # orders the beds can't fill: a crop that stands in no bed, and one whose beds have nothing left by the forecast
    js("""day => { const { read } = LRFHarvestDay, ask = (name, unit) => ({ name, unit, total: 10, need: 10, kitchens: [{ name: 'Kitchen', amount: 10 }] });
        Object.assign(LRFOrders, { lastBook: () => ({}), bookIsOld: () => false, deliveryDays: () => [{ day, sent: 0, pending: 0, orders: [{ state: 'reserved', name: 'Kitchen' }] }],
          wanted: () => new Map([['artichoke|head', ask('Artichokes', 'head')], ['lettuce_head|head', ask('Lettuce', 'head')]]) });
        window.dry = false; LRFHarvestDay.read = o => { const got = read(o); if (window.dry) for (const x of got.lines) if (x.garden !== null) { x.ripe = 0; for (const p of x.plantings) p.ripe = 0; } return got; }; }""", DAY)
    fresh(); asked = keys()
    if PHONE: hook("pick-more-menu").click()
    hook("pick-print").click(); hook("print-go").click(); paper = js(SHEET); js("LRFPrint.close()")
    check("with orders the printed sheet has what is ordered, and a slip for each kitchen's crates", paper["rows"] == sorted(asked) and paper["slips"] == ["Kitchen"], paper)
    pick_line(next(k for k in asked if k.startswith("artichoke")))
    check("a crop ordered that stands in no bed opens, and its harvest can be recorded", hook("pick-form").count() == 1 and "no bed" in page.locator("#pickWrap").inner_text(), [asked, page.locator("#pickWrap").inner_text()[:300]])
    lettuce = next(k for k in asked if k.startswith("lettuce_head")); box = hook("pick-amount"); fresh(); pick_line(lettuce); count = len(entries()); hook("pick-save").dblclick()
    check("a double press records once", sum(h["marketable"] for h in entries()[count:]) == 10, entries()[count:])
    fresh(); pick_line(lettuce); count = len(entries()); box.click(); page.keyboard.type("1"); js("LRFHarvestPage.draw()"); page.keyboard.type("2."); js("LRFHarvestPage.draw()"); page.keyboard.type("5")
    check("a page drawn again while an amount is typed keeps what is typed", box.input_value() == "12.5", box.input_value())
    box.fill("4"); box.press("Enter"); page.keyboard.press("Enter")
    check("and so does Enter pressed twice", sum(h["marketable"] for h in entries()[count:]) == 4, entries()[count:])
    js("LRFApp.state.plan.plantings.filter(p => p.cropId === 'lettuce_head').slice(0, 2).forEach(p => { p.use = 'personal'; })")
    js("LRFHarvestForm.open({ product: { cropId: 'lettuce_head', unit: 'head', thing: '' }, amount: 10, week: '2027-07-26' })"); form = page.locator('dialog[open]')
    offered, own = form.get_by_label("Harvest planting").locator("option").evaluate_all("all => all.map(o => o.value)"), js("LRFApp.state.plan.plantings.filter(p => p.use === 'personal').map(p => p.id)")
    check("for an order the window offers what is grown for sale in its week, and asks which", offered[0] == "" and len(offered) > 2 and not set(own) & set(offered) and form.get_by_label("Harvest date").get_attribute("min") == "2027-07-26" and form.locator('[data-hook="pick-save"]').is_disabled(), [offered, own])
    page.keyboard.press("Escape"); js("() => { for (const p of LRFApp.state.plan.plantings) if (p.use === 'personal') delete p.use; window.dry = true; }")
    fresh(); pick_line(lettuce); hook("pick-part").click(); count = len(entries()); hook("pick-save").click()
    check("part of a bed the forecast has nothing for is not recorded without an amount", page.locator("#pickWrap [data-row]").count() > 0 and len(entries()) == count, entries()[count:])

    # a sheet left open over midnight
    fresh(); pick_line(lettuce); hook("pick-amount").fill("3"); page.clock.set_system_time("2027-07-28T14:00:00Z"); hook("pick-save").click()
    check("a sheet left open over midnight records nothing for the day before", not [h for h in entries()[count:] if h["date"] == DAY], entries()[count:])

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 900}, has_touch=PHONE).new_page()
    page.set_default_timeout(8000); page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time=f"{DAY}T14:00:00Z"); page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html"); page.wait_for_function("window.LRFApp && LRFApp.state.engine")
    try: run(page)
    except Exception as e: failed.append(f"the check ran to its end: {str(e)[:900]}"); page.screenshot(path=str(shots / f"stopped-{WIDTH}.png"))
    check("the page made no error", not errors, errors)
    b.close()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed, "details": [], "errors": errors}))
sys.stdout.flush(); os._exit(1 if failed else 0)
