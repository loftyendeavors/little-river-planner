"""Pests (js/pestspage.js, js/pestform.js, #1551) in a real browser on the made-up farm, on a pretended June 28, at WIDTH wide: a spray, a release and
a look are written down as a grower presses them, and each says at once what follows; what is due is hung and ordered; a find is answered by a look
with nothing there; an entry is put right, taken out and undone; the hours run down while the page is open; the record prints.
usage: python3 -I pests_check.py <app-dir> <shots-dir>     env: WIDTH=1440
"""
import base64, functools, http.server, json, os, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import press_page
target, shots, WIDTH = Path(sys.argv[1]), Path(sys.argv[2]), int(os.environ.get("WIDTH", "1440"))
shots.mkdir(parents=True, exist_ok=True)
PHONE, DAY = WIDTH < 700, "2027-06-28"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, errors = 0, [], []
def check(name, ok, detail=None):
    global passed
    if ok: passed += 1
    else: failed.append(f"{name}: {json.dumps(detail, default=str)[:600]}")
PIXEL = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")

def run(page):
    js = page.evaluate
    hook = lambda name: page.locator(f'[data-hook="{name}"]')
    shot = lambda name: page.screenshot(path=str(shots / f"{name}-{WIDTH}.png"))
    words = lambda where: " ".join(page.locator(where).inner_text().replace("\u00a0", " ").split())
    entries = lambda: js("LRFPestLog.entries(LRFApp.state.plan.lrfNext?.waterFeed || {})")
    wide = lambda sel: js("s => { const x = document.querySelector(s); return x.scrollWidth - x.clientWidth; }", sel)
    def write(kind, garden, product=None):
        page.locator('#pestsWrap [data-hook="pest-write"]').first.click()
        page.locator(f'[data-hook="pest-kind"][data-kind="{kind}"]').click()
        page.locator(f'[data-hook="pest-where"][data-garden="{garden}"]').click()
        if product is not None: page.locator(f'[data-hook="pest-product"][data-product="{product}"]').click()
    def save():
        hook("pest-save").click(); page.wait_for_selector(".np-pest-win", state="detached")

    js("LRFSowView.openPage('climate')"); press_page(page, "pests")
    check("Pests is the last page under Houses", js("LRFParts.pagesUnder('houses').map(x => x[0])") == ["climate", "water", "equipment", "pests"], js("LRFParts.pagesUnder('houses')"))
    check("a farm with nothing written down is shown what to look for, and not told twice to begin", hook("pest-sign").count() > 0 and hook("pest-empty").count() == 0 and hook("pest-out").count() == 0, words("#pestsWrap")); shot("empty")

    # what to look for on the walk: a photo a sign, answered in one press, and asked again in a week
    signs = lambda: hook("pest-sign").evaluate_all("all => all.map(x => [x.dataset.look, x.dataset.done])")
    first = signs(); check("four photos at most, each with its picture", 0 < len(first) <= 4 and all(not x[1] for x in first) and js("[...document.querySelectorAll('.np-pest-sign img')].every(x => x.complete && x.naturalWidth > 0)"), first)
    where = js("LRFPestLooks.LOOKS.find(x => x.id === document.querySelector('.np-pest-sign').dataset.look).code")
    hook("pest-sign").first.click(); hook("pest-sign-open").wait_for(); shot("sign")
    keys = hook("pest-sign-open").evaluate("x => [...x.querySelectorAll('.np-pest-foot button')].map(b => b.getBoundingClientRect()).map(r => Math.round(Math.min(r.width, r.height)))")
    check("the photo opens with its two answers, large enough to press", len(keys) == 2 and min(keys) >= 48 and wide(".np-pest-win") <= 1, keys)
    hook("pest-sign-none").click(); page.wait_for_selector(".np-pest-win", state="detached"); row = entries()
    check("Nothing There is kept for that sign alone, an entry for each place", len(row) > 0 and all(x.get("none") and x["code"] == where and x["day"] == DAY and len(x["places"]) == 1 for x in row), row)
    check("the photos keep their places, the answered one ticked", signs() == [[first[0][0], "none"]] + first[1:], signs()); shot("sign-none")
    page.clock.set_system_time("2027-06-29T14:00:00Z"); js("LRFPestsPage.draw()"); check("the next day it is not asked again", first[0][0] not in [x[0] for x in signs()], signs())
    page.clock.set_system_time("2027-07-05T14:00:00Z"); js("LRFPestsPage.draw()"); check("in a week it is", first[0][0] in [x[0] for x in signs()], signs())
    page.clock.set_system_time(f"{DAY}T14:05:00Z"); js("LRFApp.undo(); LRFPestsPage.draw()"); check("Undo takes it back whole", entries() == [] and signs() == first, [entries(), signs()])
    hook("pest-sign").first.click(); hook("pest-sign-found").click()
    if hook("pest-where").count(): hook("pest-where").first.click()
    if hook("pest-save").is_disabled(): hook("pest-bed").first.click()
    shot("sign-found"); save(); row = entries()
    check("Found It goes on to the beds, and keeps the sign with the day to look again", len(row) == 1 and row[0]["code"] == where and not row[0].get("none") and row[0]["again"] == "2027-07-05" and len(row[0]["places"][0]["bedIds"]) <= 1, row)
    js("LRFApp.undo(); LRFPestsPage.draw()")

    # a sign that the farm walk found today is ticked, and still opens: its photo and how to look, with nothing left to answer
    js("""() => { const P = LRFPestsPage; window.recordWas = P.record;
        const look = LRFPestLooks.LOOKS.find(x => x.id === document.querySelector('[data-hook="pest-sign"]').dataset.look);
        P.record = () => [...recordWas(), { id: 'w', walk: 'w', kind: 'look', day: LRFApp.today(), code: look.code, places: LRFApp.state.plan.gardens.map(g => ({ gardenId: g.id, bedIds: [] })) }]; P.draw(); }""")
    ticked = page.locator('[data-hook="pest-sign"][data-done="found"]'); seen = ticked.count()
    if seen: ticked.first.click(); page.wait_for_timeout(300)
    check("a photo that the farm walk answered opens, with no keys to answer it again", seen > 0 and hook("pest-sign-open").count() == 1 and hook("pest-sign-found").count() == 0, seen)
    check("the page and the open picture both say that it is an illustration", words("#pestsWrap").count("Illustrations, not photos") == 1 and "Illustration" in words('[data-hook="pest-sign-open"]'), words('[data-hook="pest-sign-open"]'))
    if hook("pest-sign-open").count(): page.keyboard.press("Escape"); page.wait_for_selector('[data-hook="pest-sign-open"]', state="detached")
    js("LRFPestsPage.record = window.recordWas; LRFPestsPage.draw()")
    broken = "[...document.querySelectorAll('#pestsWrap img')].filter(x => x.complete && !x.naturalWidth).length"
    page.clock.set_system_time("2027-05-28T14:00:00Z")
    js("""() => { const A = LRFApp, C = A.state.plan; window.pickedWas = LRFPestLooks.asked; const look = LRFPestLooks.LOOKS.find(x => !x.pic);
        LRFPestLooks.asked = () => ({ list: [{ look, places: [{ gardenId: 'g-house-a', bedIds: [] }], left: [{ gardenId: 'g-house-a', bedIds: [] }], found: [], clean: [], nights: [] }], more: 0 }); LRFPestsPage.draw(); }""")
    page.wait_for_timeout(300); check("a sign with no true picture shows its mark and its words, and no broken picture", js(broken) == 0 and hook("pest-sign").locator("svg").count() == 1 and "Illustrations" not in words("#pestsWrap"), js(broken))
    hook("pest-sign").first.click(); page.wait_for_timeout(300); told = words('[data-hook="pest-sign-open"]')
    check("and opened, it says how to look without calling itself an illustration", "yellow collar" in told and "Illustration" not in told and page.locator('[data-hook="pest-sign-open"] figure img').count() == 0, told); shot("sign-words")
    check("its words stand right under its name", js("document.querySelector('.np-pest-tell').getBoundingClientRect().top - document.querySelector('.np-pest-big figcaption').getBoundingClientRect().bottom") <= 40)
    page.keyboard.press("Escape"); page.wait_for_selector('[data-hook="pest-sign-open"]', state="detached")
    formed = []
    for sign in ("pepper-spots", "aphids"):
        js("id => LRFPestForm.find(LRFPestLooks.LOOKS.find(x => x.id === id), [{ gardenId: 'g-house-a', bedIds: [] }])", sign); page.wait_for_timeout(300)
        formed.append([page.locator(".np-pest-big img").count(), "Illustration" in words(".np-pest-big")]); hook("pest-close").click(); page.wait_for_timeout(300)
    check("found, a sign with no true picture borrows none from another crop, and one with a picture says it is an illustration", formed == [[0, False], [1, True]], formed)
    js("LRFPestLooks.asked = window.pickedWas; void 0"); page.clock.set_system_time(f"{DAY}T14:05:00Z"); js("LRFPestsPage.draw()")

    # nothing there for one sign is no find: the Map marks no bed for it, another find keeps its mark, and no spray is for it
    js("(async () => { LRFSowView.openPage('map'); await LRFMapPage.whenReady(); LRFSowView.openPage('pests'); })()"); hook("pest-sign").first.wait_for()
    js("""() => { const A = LRFApp, L = LRFPestLog, at = [{ gardenId: 'g-house-a', bedIds: [] }], again = '2027-07-04';
        window.looked = (id, code, day, more) => A.saveWaterFeed(L.save(A.state.plan.lrfNext?.waterFeed || {}, { id, kind: 'look', day, places: at, code, at: `${day}T13:00:00Z`, ...more }), id);
        window.marked = () => { LRFMapCare.changed('health'); return LRFMapCare.summary('health').marks.map(x => x.code); };
        looked('m', 'leafMold', '2027-06-27', { level: 'many', again }); looked('t', 'aphids', '2027-06-28', { none: true }); }""")
    check("on the Map a look that found no aphids is no mark, and leaves the leaf mold marked", js("marked()") == ["leafMold"], js("marked()"))
    write("spray", "g-house-a", "botanigard"); why = [hook("pest-why").input_value(), hook("pest-why").locator("option").all_inner_texts()]; hook("pest-close").click()
    check("a spray against aphids is not said to answer the look that found none", why[0] == "" and not any("Aphids," in x for x in why[1]) and any("Leaf mold," in x for x in why[1]), why)
    js("looked('c', 'leafMold', '2027-06-28', { none: true })"); check("a look that finds the leaf mold gone takes its mark away", js("marked()") == [], js("marked()"))
    js("LRFApp.undo(); LRFApp.undo(); LRFApp.undo(); LRFPestsPage.draw()"); check("and undone, nothing is left of it", entries() == [], entries())

    # the insects of the field have a date only where the farm says it is
    check("without a place the page asks for it, and dates no insect", hook("pest-place").count() == 1 and page.locator("[data-insect]").count() == 0, words("#pestsWrap"))
    js("window.placeWas = LRFApp.state.plan.settings.place; LRFApp.state.plan.settings.place = { lat: 41.65, lon: -70.28, name: 'Hyannis, MA' }; LRFPestsPage.draw()")
    alone = page.locator("[data-insect]").all_inner_texts(); check("with one, the next flights are named with their days", hook("pest-place").count() == 0 and len(alone) > 0 and all("about" in x or "Usually" in x for x in alone), alone); shot("place")

    # the beds to cover before a maggot's flight: a radish and two onions sown in May, and the first flies four days off
    js("""() => { const A = LRFApp, Heat = LRFInsectHeat; window.coversWas = LRFPestLooks.covers; window.standsWas = LRFPestLooks.plantings; const F = A.state.plan.beds.filter(b => b.gardenId === 'g-north-field').slice(0, 3);
        const real = A.state.plan.plantings.find(p => A.state.engine.cropsAt(p.bedId, new Date(2027, 5, 28)).length), crop = name => ({ name });
        window.coverBeds = F.map(b => b.id); LRFPestLooks.plantings = eng => [...standsWas(eng).filter(x => x.env !== 'field'), ...['Radish', 'Radish', 'Kale'].map((name, i) => ({ p: real, crop: crop(name), gardenId: 'g-north-field', bedId: F[i].id, from: '2027-05-20', to: '2027-08-20', out: '', env: 'field', soil: true }))];
        const insect = Heat.INSECTS.find(x => x.id === 'cabbage-maggot'); LRFPestLooks.covers = ctx => coversWas({ ...ctx, lines: [{ insect, event: insect.events[0], likely: '2027-07-15', first: '2027-07-02' }] });
        A.state.engine = Object.create(A.state.engine); A.state.plan.settings.place = { lat: 41.66, lon: -70.28, name: 'Hyannis, MA' }; LRFPestsPage.draw(); }""")
    ask = words(".np-pest-row:has([data-hook='pest-covered'])"); check("a week before the first flies Do Today says what to cover, where, and which beds to skip", "Cover radishes and kale" in ask and "from about July 2" in ask and "Skip beds that had brassicas last year" in ask, ask); shot("cover")
    check("an insect that is covered against is not left alone", page.locator('[data-insect="cabbage-maggot"]').count() == 0)
    js("LRFApp.setView('sow')"); page.wait_for_selector('[data-line="pest:cover:cabbage-maggot"]'); check("Today has the same job", "Cover radishes and kale" in words('[data-line="pest:cover:cabbage-maggot"]'), words('[data-line="pest:cover:cabbage-maggot"]')); shot("cover-today")
    # what may not be left out when the page is not at hand: the beds to skip, and until when the job can wait
    sent = js("LRFFarmDay.read().days[0].jobs.filter(j => j.name.startsWith('Cover '))"); check("the page of jobs for the phone's widget says which beds to skip, and is not late before the peak", len(sent) == 1 and "Skip beds that had brassicas last year" in sent[0]["place"] and sent[0]["due"] == "2027-07-14", sent)
    if PHONE:
        js("LRFOutdoors.open('job')"); page.wait_for_selector(".np-out h1"); out = words(".np-out"); shot("cover-outdoors")
        check("Outdoors says it too", "cover radishes and kale" in out.lower() and "Skip beds that had brassicas last year" in out, out); js("LRFOutdoors.close()")
    page.locator('[data-line="pest:cover:cabbage-maggot"] [data-hook="tasks-pest-tick"]').click(); page.wait_for_function("!document.querySelector('[data-line=\"pest:cover:cabbage-maggot\"]')"); check("ticked on Today it is written down", [x["kind"] for x in entries()] == ["cover"], entries())
    js("LRFApp.undo()"); page.wait_for_selector('[data-line="pest:cover:cabbage-maggot"]')
    two = js("LRFPestsPage.whereWords({ places: ['g-north-field', 'g-south-field'].map(gardenId => ({ gardenId, bedIds: LRFPestsPage.bedsOf(gardenId).slice(0, 2) })) })"); check("of two gardens each has its beds named the same way", two.count(", beds ") == 2, two)
    js("LRFSowView.openPage('pests')"); hook("pest-covered").click(); row = entries(); beds = js("coverBeds")
    check("Covered writes down the beds and the insect, and asks no more", len(row) == 1 and row[0]["kind"] == "cover" and row[0]["day"] == DAY and row[0]["why"] == "Cabbage maggot" and sorted(row[0]["places"][0]["bedIds"]) == sorted(beds) and hook("pest-covered").count() == 0, row)
    hook("pest-entry").first.click(); shot("cover-edit"); page.locator(f'[data-hook="pest-bed"][data-bed="{beds[0]}"]').click(); save(); row = entries()
    check("opened again, a bed left bare is taken off it, and asked for again", len(row) == 1 and beds[0] not in row[0]["places"][0]["bedIds"] and len(row[0]["places"][0]["bedIds"]) == 2 and row[0]["why"] == "Cabbage maggot" and "Cover radishes" in words("#pestsWrap"), row)
    hook("pest-entry").first.click(); hook("pest-out-key").click(); check("and it can be taken out", entries() == [] and hook("pest-covered").count() == 1, entries())
    js("LRFApp.undo(); LRFApp.undo(); LRFApp.undo(); LRFPestLooks.covers = window.coversWas; LRFPestLooks.plantings = window.standsWas; LRFPestsPage.draw()"); check("undone, nothing is left of it", entries() == [], entries())
    js("LRFApp.state.plan.settings.place = window.placeWas; LRFPestsPage.draw()")

    # a spray: what its label rules out isn't offered, and the foot says what the page then says
    write("spray", "g-house-a"); offered = hook("pest-product").evaluate_all("all => all.map(x => x.dataset.product)")
    check("what a label keeps off food crops is not offered in a house of tomatoes, and is named", "oso" in offered and "conserve" not in offered and "Conserve and Endeavor" in words('[data-hook="pest-left"]'), offered); shot("products")
    page.locator('[data-product="oso"]').click(); hook("pest-start").fill("08:55"); hook("pest-end").fill("09:25"); shot("spray")
    foot = words(".np-pest-foot")
    check("the form says until when to keep out, and that picking has no wait", "1:25 pm" in foot and "No wait" in foot, foot)
    check("nothing on the form runs off its side", wide(".np-pest-win") <= 1, wide(".np-pest-win"))
    save(); row = entries()[0]
    check("the spray is kept with its hours, its times and the whole house", (row["name"], row["start"], row["end"], row["rei"], row["phi"], row["places"]) == ("OSO", "08:55", "09:25", 4, 0, [{"gardenId": "g-house-a", "bedIds": []}]), row)
    hold = [y for y in (x.replace("\u00a0", " ") for x in hook("pest-sign").all_inner_texts()) if "House A" in y or "Houses A" in y]
    check("a photo to look for in the sprayed house says from which hour", len(hold) > 0 and all("After 1:25 pm" in x for x in hold), hold)
    check("the page says to keep out until the same hour", "Keep Out Until 1:25 pm" in words('[data-hook="pest-out"]'), words('[data-hook="pest-out"]'))

    # the farm walk says it too, before anybody is led in
    def walk(sel):
        page.clock.fast_forward(1000); page.wait_for_timeout(350); page.locator(sel).first.click(); page.wait_for_timeout(350)
    js("LRFWalkView.open()"); hook("walk-house").first.wait_for()
    cards = js("[...document.querySelectorAll('.np-walk-house')].map(x => [x.dataset.garden, x.querySelector('[data-hook=walk-held]')?.textContent.replace(/\\s/g, ' ') || ''])")
    check("the walk's list says until when, on the house, and leads with another", cards[-1] == ["g-house-a", "Keep Out Until 1:25 pm"] and not cards[0][1] and js("document.querySelector('.np-walk-house .np-key[data-look=go]').closest('.np-walk-house').dataset.garden") != "g-house-a", cards); shot("walk-list")
    walk('[data-garden="g-house-a"] [data-hook="walk-house"]')
    check("a sprayed house is said before its first question", "Keep Out Until 1:25 pm" in words('[data-hook="walk-kept"]') and hook("walk-other").count() == 1, words('[data-hook="walk"]')); shot("walk-kept")
    walk('[data-hook="walk-anyway"]')
    check("and the walk still goes in when told to", hook("walk-kept").count() == 0 and hook("walk-next").count() == 1, words('[data-hook="walk"]'))
    walk('[data-hook="walk-close"]')

    # a label nobody has read holds the place until it is entered, and is the farm's own from then on
    write("spray", "g-north-field", "radiant"); off = page.locator('[data-hook="pest-bed"][aria-pressed="true"]').first.get_attribute("data-bed"); page.locator(f'[data-bed="{off}"]').click(); hook("pest-rei").fill(""); hook("pest-phi").fill("")
    check("a label left blank keeps out, and says why", words(".np-pest-then").count("Its label is read") == 2, words(".np-pest-then")); save()
    held = [x for x in hook("pest-out").all_inner_texts() if "Its Label Is Read" in x]
    check("and so does the page", len(held) == 1, held)
    hook("pest-label").click(); hook("pest-rei").fill("4"); hook("pest-phi").fill("1")
    foot = words(".np-pest-foot"); check("a day's wait lets picking begin the day after it", "Wed, Jun 30" in foot, foot); save()
    write("spray", "g-north-field"); known = words('[data-product="radiant"]')
    check("its hours stand in the list next time, and its days are left to the crop", "4 h" in known and "By crop" in known, known); hook("pest-close").click()
    write("spray", "g-house-a"); known = words('[data-product="radiant-cover"]')
    check("a label read for the field says nothing of a house", "Label not entered" in known, known)

    # a published figure is the farm's own only once the grower says so
    own = lambda: js("LRFPestLog.products(LRFApp.state.plan.lrfNext.waterFeed).find(x => x.id === 'oso') || null")
    check("saved untouched, a published figure is not taken for one read off the label", own() is None, own())
    page.locator('[data-product="oso"]').click(); hook("pest-read").click(); hook("pest-close").click()
    js("id => LRFPestForm.edit(id)", row["id"]); hook("pest-rei").fill("12"); save()
    check("a figure put right on the last spray is the farm's own from then on", (own() or {}).get("rei") == 12 and own().get("phi") is None, own())
    write("spray", "g-house-a", "oso"); hook("pest-read").click(); save()
    check("both are, once the grower says the label reads so", own().get("rei") == 12 and own().get("phi") == 0, own()); js("LRFApp.undo(); LRFPestsPage.draw()")
    write("spray", "g-house-a", "oso"); check("and is offered next time", hook("pest-rei").input_value() == "12", hook("pest-rei").input_value()); hook("pest-close").click()
    js("id => LRFPestForm.edit(id)", row["id"]); hook("pest-rei").fill("4"); save()
    beds = next(x for x in entries() if x.get("name") == "Radiant")["places"][0]["bedIds"]
    check("a bed pressed off is not in the entry", len(beds) > 1 and off not in beds, [off, beds])

    # sachets hung four weeks ago
    write("release", "g-house-b", "swirskii"); hook("pest-day").fill("2027-05-31"); hook("pest-day").dispatch_event("change")
    page.locator("#pestCount").fill("100"); foot = words(".np-pest-foot")
    check("the form says when to hang the next, and by when to order it", "Mon, Jun 28" in foot and "Mon, Jun 21" in foot, foot); shot("release"); save()
    check("what is due today stands on the page", hook("pest-hung").count() == 1 and "House B, 100 sachets" in words("#pestsWrap"), words("#pestsWrap")); shot("due")
    hook("pest-hung").click(); new = [x for x in entries() if x["kind"] == "release"]
    check("Hung writes down the same sachets today, and asks no more", len(new) == 2 and new[0]["day"] == DAY and new[0]["count"] == 100 and hook("pest-hung").count() == 0, new)
    page.clock.set_system_time("2027-07-20T14:00:00Z"); js("LRFPestsPage.draw()")
    check("the next is to be ordered a week ahead", hook("pest-ordered").count() == 1, words("#pestsWrap")); hook("pest-ordered").click()
    check("and Ordered is asked once", hook("pest-ordered").count() == 0)
    page.clock.set_system_time(f"{DAY}T14:10:00Z"); js("LRFPestsPage.draw()")

    # a look: found with a photo, then nothing there
    write("look", "g-house-a"); check("the pictures are of what this crop gets", "thrips" in hook("pest-tile").evaluate_all("all => all.map(x => x.dataset.code)")); shot("look")
    page.locator('[data-hook="pest-tile"][data-code="thrips"]').click(); check("a find can't be saved before its beds are pressed", hook("pest-save").is_disabled())
    hook("pest-bed").nth(1).click(); hook("pest-photo").set_input_files({"name": "leaf.png", "mimeType": "image/png", "buffer": PIXEL}); page.get_by_text("Photo, 1 taken").wait_for(); shot("found"); save()
    seen = next(x for x in entries() if x["kind"] == "look")
    check("the find is kept with its bed, its photo and the day to look again", (seen["code"], seen["level"], len(seen["places"][0]["bedIds"]), len(seen["photos"]), seen["again"]) == ("thrips", "few", 1, 1, "2027-07-05") and js("id => !!LRFThumbs.get(id)", seen["photos"][0]), seen)
    page.clock.set_system_time("2027-07-05T14:00:00Z"); js("LRFPestsPage.draw()")
    check("a week later the page asks to look again", hook("pest-again").count() == 1, words("#pestsWrap")); hook("pest-again").click(); hook("pest-nothing").click(); page.wait_for_selector(".np-pest-win", state="detached")
    check("nothing there is one press, is kept, and answers it", any(x.get("none") for x in entries()) and hook("pest-again").count() == 0, entries())
    page.clock.set_system_time(f"{DAY}T14:10:00Z"); js("LRFApp.undo(); LRFPestsPage.draw()")

    # two sprays in one house, one with no label
    js("""() => { const A = LRFApp, L = LRFPestLog; let b = A.state.plan.lrfNext.waterFeed;
        b = L.save(b, { id: 'blank', kind: 'spray', day: '2027-06-28', places: [{ gardenId: 'g-house-a', bedIds: [] }], product: 'x', name: 'Other', start: '07:00', end: '07:10', at: '2027-06-28T11:10:00Z' });
        b = L.save(b, { id: 'old', kind: 'look', day: '2027-06-20', places: [{ gardenId: 'g-house-a', bedIds: [LRFPestsPage.bedsOf('g-house-a')[2]] }], code: 'mites', again: '2027-06-27', at: '2027-06-20T11:10:00Z' });
        A.saveWaterFeed(b, 'two'); LRFPestsPage.draw(); }""")
    check("a look in a house with an unread label names no hour", "After its label is read" in words("#pestsWrap") and "After 1:" not in words("#pestsWrap"), words("#pestsWrap")); js("LRFApp.undo(); LRFPestsPage.draw()")

    # what a second find, a closed bed and a late night must not do
    js("""() => { const A = LRFApp, L = LRFPestLog, at = new Date().toISOString(); let b = A.state.plan.lrfNext.waterFeed;
        const beds = LRFPestsPage.bedsOf('g-house-a'); b = L.save(b, { id: 'ap', kind: 'look', day: '2027-06-28', places: [{ gardenId: 'g-house-a', bedIds: [beds[3]] }], code: 'aphids', again: '2027-07-05', at });
        A.saveWaterFeed(b, 'aphids'); }""")
    page.clock.set_system_time("2027-07-05T14:00:00Z"); js("LRFPestsPage.draw()"); hook("pest-again").first.click(); hook("pest-nothing").click(); page.wait_for_selector(".np-pest-win", state="detached")
    check("nothing there at one find leaves the find of another bed to be looked at", hook("pest-again").count() == 1, words("#pestsWrap"))
    clean = next(x for x in entries() if x.get("none")); js("id => LRFPestForm.edit(id)", clean["id"])
    check("nothing there, opened again, asks for no numbers and no photo", hook("pest-photo").count() == 0 and "undefined" not in words(".np-pest-win"), words(".np-pest-win")); hook("pest-note").fill("Traps too"); save()
    check("and keeps its note", next(x for x in entries() if x["id"] == clean["id"]).get("note") == "Traps too", entries())
    page.clock.set_system_time("2027-07-06T03:50:00Z"); page.locator('#pestsWrap [data-hook="pest-write"]').first.click(); page.locator('[data-hook="pest-kind"][data-kind="spray"]').click(); page.locator('[data-hook="pest-where"][data-garden="g-house-b"]').click()
    page.clock.set_system_time("2027-07-06T04:10:00Z"); page.locator('[data-product="oso"]').click()
    check("a window left open over midnight stands on the new day, and its times with it", (hook("pest-day").input_value(), hook("pest-start").input_value(), hook("pest-end").input_value()) == ("2027-07-06", "00:00", "00:10"), hook("pest-start").input_value()); hook("pest-close").click()
    js("""() => { const A = LRFApp, L = LRFPestLog, beds = LRFPestsPage.bedsOf('g-house-b');
        A.saveWaterFeed(L.save(A.state.plan.lrfNext.waterFeed, { id: 'shut', kind: 'spray', day: '2027-06-01', places: [{ gardenId: 'g-house-b', bedIds: [beds[0], beds[1]] }], product: 'oso', name: 'OSO', start: '08:00', end: '08:30', rei: 4, phi: 0, at: new Date().toISOString() }), 'spray');
        window.shut = beds[1]; const bed = A.state.engine.plan.beds.find(b => b.id === beds[1]); bed.active = false; }""")
    js("LRFPestForm.edit('shut')"); hook("pest-note").fill("Again"); save(); kept = next(x for x in entries() if x["id"] == "shut")["places"][0]["bedIds"]
    check("a bed closed since stays named, and the spray stays off the others", len(kept) == 2 and js("window.shut") in kept, kept)
    js("LRFApp.state.engine.plan.beds.find(b => b.id === window.shut).active = true; for (let i = 0; i < 5; i++) LRFApp.undo();")
    page.clock.set_system_time(f"{DAY}T14:10:00Z"); js("LRFPestsPage.draw()")

    # a photo this browser can't keep
    js("window.keep = LRFApp.keepThumb; LRFApp.keepThumb = async () => false"); write("look", "g-house-a"); page.locator('[data-hook="pest-tile"]').first.click(); hook("pest-bed").first.click()
    hook("pest-photo").set_input_files({"name": "leaf.png", "mimeType": "image/png", "buffer": PIXEL}); page.get_by_text("Photo, 1 taken").wait_for(); count = len(entries()); hook("pest-save").click(); page.get_by_text("could not be kept in this browser").wait_for()
    check("a photo that could not be kept is not written down as if it was", len(entries()) == count and page.locator(".np-pest-win").count() == 1, entries()[0]); js("LRFApp.keepThumb = window.keep"); hook("pest-close").click()

    # an entry put right, taken out, and put back
    spray = next(x for x in entries() if x.get("name") == "OSO")
    def open_entry(id): js("id => { const x = document.querySelector(`#pestsWrap [data-hook=\"pest-entry\"][data-id=\"${id}\"]`); (x.querySelector('button') && x.matches('tr') ? x.querySelector('button') : x).click(); }", id)
    open_entry(spray["id"]); hook("pest-end").fill("09:45"); save()
    check("a time put right moves the hour, and stays one entry", "1:45 pm" in " ".join(hook("pest-out").all_inner_texts()).replace("\u00a0", " ") and len([x for x in entries() if x.get("name") == "OSO"]) == 1, hook("pest-out").all_inner_texts())
    open_entry(spray["id"]); hook("pest-out-key").click(); page.wait_for_selector(".np-pest-win", state="detached")
    check("taken out, it keeps nobody out", not [x for x in entries() if x.get("name") == "OSO"], entries()); js("LRFApp.undo()")
    check("Undo brings it back", len([x for x in entries() if x.get("name") == "OSO"]) == 1)
    shot("page"); check("the page runs off no side", wide("#pestsWrap") <= 1, wide("#pestsWrap"))
    if not PHONE:
        check("the season has a lane for each place", page.locator('[data-hook="pest-lane"]').evaluate_all("all => all.map(x => x.dataset.garden)") == ["g-house-a", "g-house-b", "g-north-field"], page.locator('[data-hook="pest-lane"]').evaluate_all("all => all.map(x => x.dataset.garden)"))
        page.locator("#pestsWrap").get_by_role("button", name="Released").click()
        check("the list can be cut to one kind", page.locator(".np-pest-table tr").count() == 2, page.locator(".np-pest-table tr").count()); page.locator("#pestsWrap").get_by_role("button", name="All", exact=True).click()
        js("window.print = () => { window.sheet = document.querySelector('[data-hook=\"pest-sheet\"]')?.innerText || ''; }"); hook("pest-print").click(); page.wait_for_function("window.sheet !== undefined")
        paper = " ".join(js("window.sheet").replace("\u00a0", " ").split())
        check("on paper each spray has its product, its place, its hours and its times", all(x in paper for x in ("OSO", "House A", "keep out 4 hours", "8:55 to 9:45 am", "Swirskii")), paper)

    # a farm that leaves its greenhouses out has the page under Field, with nothing of a house on it but the hours still running there
    sign = lambda: js("[LRFParts.wordOf('pests'), LRFPestsPage.record().some(x => x.places.some(p => p.gardenId === 'g-house-a')), LRFPestsPage.read().out.some(x => x.row.places.some(p => p.gardenId === 'g-house-a')), LRFParts.pagesUnder('houses').length > 0]")
    was = sign(); js("LRFApp.setFeature('greenhouses', false)"); page.wait_for_timeout(300); off = sign()
    check("with Greenhouses left out Pests stands under Field and names a house only while it keeps people out", was == ["houses", True, True, True] and off == ["field", False, True, False], [was, off])
    js("LRFSowView.openPage('pests')"); page.wait_for_selector("#pestsWrap .np-pest-row, #pestsWrap .np-pest-table")
    if PHONE: check("and a phone has it among the pages of Field", js("[LRFParts.wordOf('pests'), !!document.querySelector('#pageDrawer [data-page=pests][aria-current]')]") == ["field", True], words("#pageDrawer"))
    else:
        js("window.sheet = undefined"); hook("pest-print").click(); page.wait_for_function("window.sheet !== undefined")
        check("the printed record still has the sprays of the house", "House A" in js("window.sheet").replace("\u00a0", " "), js("window.sheet"))
    js("LRFApp.setFeature('greenhouses', true)"); page.wait_for_timeout(300)
    check("and what was written down there comes back with them", sign() == was, sign()); 

    # Pests left out on the farm's page: its page goes, what still holds is said first, and nothing written down is lost
    def turn():
        js("LRFSowView.openPage('farm')"); row = page.locator('[data-hook="feature-row"][data-feature="pests"]'); row.locator('[data-hook="feature-switch"]').click()
        said = row.inner_text(), hook("parts-stay-open").inner_text() if hook("parts-stay-open").is_visible() else ""
        page.locator('[data-hook="parts-save"]:visible').click(); page.wait_for_timeout(300)
        return said
    def seen():
        return [js("['houses', 'field'].flatMap(w => LRFParts.pagesUnder(w).map(x => x[0])).includes('pests')"), js("LRFScoutGrow.offered(LRFScoutGrow.request('Disease risk').index, LRFApp)"), js("LRFFind.search('pests').flatMap(g => g.items.map(x => x.name)).some(x => /pests/i.test(x))")]
    kept, had = entries(), seen(); held = turn()
    check("before Pests is left out, the page says that a spray still keeps people out", "entries kept" in held[0] and "What was sprayed still holds" in held[1], held)
    check("with every label read, it asks for none", "never entered" not in held[1], held)
    gone = seen()
    check("left out, no page, no answer of Scout's and no line of Find's is left of it, and every entry is kept", had == [True] * 3 and gone == [False] * 3 and entries() == kept, [had, gone])
    back = turn(); check("on again, it is all there", seen() == had and not back[1], back)
    js("""() => { const A = LRFApp; window.before = A.state.plan.lrfNext.waterFeed;
        A.saveWaterFeed(LRFPestLog.save(window.before, { id: 'u', kind: 'spray', day: A.today(), places: [{ gardenId: 'g-north-field', bedIds: [] }], product: 'own', name: 'Not read', start: '08:00', end: '08:10', rei: null, phi: null, at: new Date().toISOString() }), 'a spray with no label'); }""")
    asked = turn(); turn(); js("LRFApp.saveWaterFeed(window.before, 'without it')")
    check("a label never entered is asked for first, since without it the spray holds for good", "never entered" in asked[1], asked)
    js("LRFSowView.openPage('pests')"); page.wait_for_selector("#pestsWrap .np-pest-out")

    # left open, the page lets go by itself
    page.clock.run_for(4 * 3600 * 1000)
    check("the hours run down while the page is open", all("House A" not in x for x in hook("pest-out").all_inner_texts()), hook("pest-out").all_inner_texts())

    # the same record where the work is done: Today and the harvest sheet
    page.clock.set_system_time(f"{DAY}T14:10:00Z")
    js("""() => { const A = LRFApp, L = LRFPestLog, at = new Date().toISOString(), house = [{ gardenId: 'g-house-a', bedIds: [] }], field = [{ gardenId: 'g-north-field', bedIds: [] }];
        let b = { ...A.state.plan.lrfNext.waterFeed, pests: {} };
        b = L.save(b, { id: 'h', kind: 'spray', day: '2027-06-28', places: house, product: 'oso', name: 'OSO', start: '08:55', end: '09:25', rei: 4, phi: 0, at });
        b = L.save(b, { id: 'f', kind: 'spray', day: '2027-06-27', places: field, product: 'radiant', name: 'Radiant', why: 'thrips', start: '18:00', end: '18:20', rei: 4, phi: 1, at });
        b = L.save(b, { id: 's', kind: 'release', day: '2027-05-31', places: [{ gardenId: 'g-house-b', bedIds: [] }], product: 'swirskii', name: 'Swirskii', form: 'sachets', count: 100, weeks: 4, lead: 7, at });
        b = L.save(b, { id: 'l', kind: 'look', day: '2027-06-21', places: [{ gardenId: 'g-house-a', bedIds: [LRFPestsPage.bedsOf('g-house-a')[1]] }], code: 'thrips', level: 'few', again: '2027-06-28', at });
        A.saveWaterFeed(b, 'a day of it'); LRFSowView.openPage('sow'); }""")
    page.wait_for_selector("#tkLists"); out = words("#swWrap .np-pest-in"); lines = hook("tasks-pest")
    check("Today keeps people out of the house until the hour the Pests page gives", "Keep Out Until 1:25 pm" in out and "House A" in out and out.count("Keep Out") == 1, out)
    said = [" ".join(x.replace("\u00a0", " ").split()) for x in lines.all_inner_texts()]; shot("today")
    check("and has what is due among its jobs: sachets to hang, a find to look at again once the house is open", len(said) == 2 and "Hang swirskii House B 100 sachets" in said[0] and "Look again: thrips House A, bed 2. After 1:25 pm" in said[1], said)
    check("Today runs off no side", wide("#swWrap") <= 1, wide("#swWrap"))
    js("document.querySelector('[data-hook=\"tasks-pest-tick\"]').click(); document.querySelector('[data-hook=\"tasks-pest-tick\"]').click()"); page.wait_for_function("document.querySelectorAll('[data-hook=\"tasks-pest\"]').length === 1")
    check("its ring writes the hanging down", len([x for x in entries() if x["kind"] == "release" and x["day"] == DAY]) == 1, entries())
    check("a double press does nothing to the line that moved up", page.locator(".np-pest-win").count() == 0); page.wait_for_timeout(700)
    hook("tasks-pest-tick").first.click(); hook("pest-nothing").click(); page.wait_for_selector(".np-pest-win", state="detached")
    check("and the look is answered from there", lines.count() == 0, entries()); js("LRFApp.undo()")
    said = lambda: js("[LRFPestSay.jobs().length > 0, document.querySelectorAll('#swWrap .np-pest-out').length, LRFPestSay.picking([LRFApp.state.engine.bedOf(LRFPestsPage.bedsOf('g-north-field')[0])], '2027-06-28')?.brief]")
    was = said(); js("""() => { const s = LRFApp.state.plan.settings; LRFApp.commit('Pests left out', [{ kind: 'settings', before: s, after: LRFFeatures.set(s, 'pests', false) }], { unchecked: true }); }"""); page.wait_for_timeout(300); off = said(); js("LRFApp.undo()"); page.wait_for_timeout(300)
    check("with Pests left out the jobs go, but a keep out and a wait to pick are told until they end", was[0] and was[1] > 0 and off == [False, was[1], "Pick from tomorrow"], [was, off])
    js("LRFSowView.openPage('pick')"); page.wait_for_selector('[data-hook="pick-line"]')
    held, others = page.locator('[data-hook="pick-line"][data-line*="@g-north-field"]'), page.locator('[data-hook="pick-line"]:not([data-line*="@g-north-field"])')
    texts = held.all_inner_texts(); shot("harvest")
    check("a sprayed bed keeps its line, and says from which day it is picked", len(texts) > 0 and all("Pick from tomorrow" in " ".join(x.split()) for x in texts), texts)
    check("the beds nobody sprayed say nothing of it", others.count() > 0 and not any("Pick from" in x for x in others.all_inner_texts()), others.all_inner_texts())
    if PHONE:
        left = js("LRFParts.pagesUnder('harvest').length > 1 ? document.querySelector('#pageDrawer [data-page=\"pick\"]').dataset.count : document.querySelector('#pickWrap').innerText.match(/(\\d+) to pick/)?.[1]")
        check("and it isn't counted among what there is to pick", left == str(others.count()), [left, others.count()])
    paper = js("LRFHarvestPage.sheetOf('2027-06-28').lines.filter(x => x.waits).map(x => x.waits.paper)")
    paper = [x.replace("\u00a0", " ") for x in paper]
    check("the printed sheet gives the date, and the hour of a house to be picked later that day", paper.count("Don’t pick before Jun 29") == len(texts) and "Keep out until 1:25 pm on Jun 28" in paper, paper)
    # a sheet for tomorrow's delivery may be picked today: it warns as well, and the crop stays on it
    ahead = js("LRFHarvestPage.sheetOf('2027-06-29').lines.filter(x => x.garden === 'g-north-field' && x.waits).map(x => [x.waits.all, x.waits.brief, x.waits.paper.replaceAll('\u00a0', ' ')])")
    check("the sheet for tomorrow's delivery says not to pick before tomorrow", len(ahead) > 0 and all(x == [False, "From tomorrow", "Don’t pick before Jun 29"] for x in ahead), ahead)
    held.first.click(); check("the crop in hand says it was sprayed", "Sprayed. Pick from tomorrow." in words('[data-hook="pick-waits"]'), words("#pickWrap")); shot("harvest-crop")
    js("""() => { window.one = LRFPestSay.picking([LRFHarvestPage.line().plantings[0].bed, LRFApp.state.engine.bedOf(LRFPestsPage.bedsOf('g-house-b')[0])], '2027-06-28'); window.two = LRFPestSay.picking([LRFHarvestPage.line().plantings[0].bed, LRFApp.state.engine.bedOf(LRFPestsPage.bedsOf('g-house-a')[0])], '2027-06-28'); }""")
    check("where only some beds wait, those are named and the crop is still to pick", js("window.one.all") is False and "from tomorrow" in js("window.one.words"), js("window.one"))
    spent = js("""() => { const shut = LRFHarvestPage.line().plantings[0].bed, open = LRFApp.state.engine.bedOf(LRFPestsPage.bedsOf('g-house-b')[0]), of = giving => { const x = LRFPestSay.picking([shut, open], '2027-06-28', giving); return [x.all, x.brief, x.shut.has(shut.id)]; }; return [of([open]), of([shut])]; }""")
    check("a sprayed bed with nothing left is still named while another gives, and the crop waits once only the sprayed bed is left", spent[0][0] is False and "waits" in spent[0][1] and spent[0][2] and spent[1][:2] == [True, "Pick from tomorrow"], spent)
    two = js("window.two"); check("two beds held by different sprays are both told, the days of one and the hours of the other", not two["all"] and "pick from tomorrow" in two["words"] and "keep out until 1:25" in two["words"] and two["brief"].replace("\u00a0", " ") == "After 1:25 pm", two)
    js("""() => { const A = LRFApp, L = LRFPestLog, x = LRFHarvestPage.line(); window.bookWas = A.state.plan.lrfNext.waterFeed;
        A.saveWaterFeed(L.save(window.bookWas, { id: 'halfread', kind: 'spray', day: '2027-06-28', places: [{ gardenId: 'g-south-field', bedIds: [] }], product: 'radiant', name: 'Radiant', start: '08:55', end: '09:25', rei: 4, phi: null, at: new Date().toISOString() }), 'half read'); }""")
    half = js("LRFPestSay.onBed(LRFApp.state.engine.bedOf(LRFPestsPage.bedsOf('g-south-field')[0]))[0].textContent").replace("\u00a0", " ")
    check("a label with only its days missing still gives its hours", "Keep out until 1:25 pm, don’t pick before its label is entered" in half, half); js("LRFApp.undo()")
    pid = js("LRFHarvestPage.line().plantings[0].p.id"); js("LRFSowView.openPage('map')"); js("LRFMapPage.whenReady()"); js("id => LRFApp.select({ type: 'planting', id })", pid)
    hook("pest-say").first.wait_for(); page.wait_for_timeout(600); strip = words('[data-hook="pest-say"]'); shot("bed")
    check("the card of a sprayed bed says when, with what, for what and from which day it is picked", strip == "Sprayed Yesterday, Radiant For thrips. Pick from tomorrow, Jun 29", strip)
    js("LRFApp.select(null)"); clean = js("LRFPestSay.onBed(LRFApp.state.engine.bedOf(LRFPestsPage.bedsOf('g-house-b')[0]))")
    check("a bed no spray holds says nothing", clean is None, clean)
    js("LRFSowView.openPage('pick')"); page.wait_for_selector('[data-hook="pick-line"]'); before = page.locator('[data-hook="pick-line"]', has_text="After 1:25").count()
    page.clock.run_for(4 * 3600 * 1000); check("left open, the harvest sheet opens the house again by itself", before > 0 and page.locator('[data-hook="pick-line"]', has_text="After 1:25").count() == 0, before)
    page.clock.set_system_time(f"{DAY}T14:10:00Z"); js("LRFSowView.openPage('sow')"); page.wait_for_selector("#swWrap .np-pest-out")
    page.clock.run_for(4 * 3600 * 1000)
    check("left open, Today lets go of the house by itself", page.locator("#swWrap .np-pest-out").count() == 0, words("#swWrap .np-pest-in"))

def wet_house(browser, day):
    """Pests on a day, with House A's leaves wet through the night of June 25 and every other hour of both houses dry; the first photo, and what it says opened."""
    context = browser.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 900}, has_touch=PHONE, timezone_id="America/New_York", reduced_motion="reduce")
    page = context.new_page(); page.set_default_timeout(8000); page.on("pageerror", lambda e: errors.append(str(e)))
    def hours(route):
        ask = dict(x.split("=") for x in route.request.url.split("?")[1].split("&"))
        wet = lambda h: ask["house"] == "a" and (ask["date"] == "2027-06-25" and h >= 22 or ask["date"] == "2027-06-26" and h < 6)
        route.fulfill(json=[{"date": ask["date"], "hour": h, "n": 30, "t": 62, "rh": 97 if wet(h) else 60} for h in range(24)])
    page.route("**/sync/houses/**", lambda r: hours(r) if "/houses/hours" in r.request.url else r.fulfill(status=503, json={}))
    page.clock.install(time=f"{day}T14:05:00Z"); page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html"); page.wait_for_function("window.LRFApp && LRFApp.state.engine")
    page.evaluate("LRFApp.linkService = () => ({ base: location.origin + '/sync', key: 'made-up', v: 1 }); LRFSowView.openPage('pests')")
    first = page.locator('[data-hook="pest-sign"]').first
    try: page.wait_for_function("document.querySelector('[data-hook=\"pest-sign\"]').dataset.look === 'gray-mold'", timeout=4000)
    except Exception: pass
    page.screenshot(path=str(shots / f"wet-{day}-{WIDTH}.png")); look = first.get_attribute("data-look"); first.click()
    said = " ".join(page.locator('[data-hook="pest-sign-open"]').inner_text().replace("\u00a0", " ").split()); page.screenshot(path=str(shots / f"wet-{day}-open-{WIDTH}.png")); context.close()
    return look, said

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 900}, has_touch=PHONE, timezone_id="America/New_York").new_page()
    page.set_default_timeout(8000); page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time=f"{DAY}T14:05:00Z"); page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html"); page.wait_for_function("window.LRFApp && LRFApp.state.engine")
    try: run(page)
    except Exception as e: failed.append(f"the check ran to its end: {str(e)[:900]}"); page.screenshot(path=str(shots / f"stopped-{WIDTH}.png"))
    shut, there = [wet_house(b, day) for day in ("2027-06-27", "2027-06-28")]
    check("a house whose leaves were wet through a night has its cut stems first on the third day, with the night it rests on, and not the day before", shut[0] != "gray-mold" and there[0] == "gray-mold" and re.search(r"House A.* In House A the leaves were wet [\d.]+ hours in the night of June 25\. Gray mold shows 3 to 5 days later\.", there[1]), [shut, there])
    check("the page made no error", not errors, errors)
    b.close()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed, "details": [], "errors": errors}))
sys.stdout.flush(); os._exit(1 if failed else 0)
