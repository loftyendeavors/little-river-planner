"""Pests (js/pestspage.js, js/pestform.js, #1551) in a real browser on the made-up farm, on a pretended June 28, at WIDTH wide: a spray, a release and
a look are written down as a grower presses them, and each says at once what follows; what is due is hung and ordered; a find is answered by a look
with nothing there; an entry is put right, taken out and undone; the hours run down while the page is open; the record prints.
usage: python3 -I pests_check.py <app-dir> <shots-dir>     env: WIDTH=1440
"""
import base64, functools, http.server, json, os, sys, threading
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
    check("a farm with nothing written down is asked to write", hook("pest-empty").is_visible() and hook("pest-out").count() == 0); shot("empty")

    # a spray: what its label rules out isn't offered, and the foot says what the page then says
    write("spray", "g-house-a"); offered = hook("pest-product").evaluate_all("all => all.map(x => x.dataset.product)")
    check("what a label keeps off food crops is not offered in a house of tomatoes, and is named", "oso" in offered and "conserve" not in offered and "Conserve and Endeavor" in words('[data-hook="pest-left"]'), offered); shot("products")
    page.locator('[data-product="oso"]').click(); hook("pest-start").fill("08:55"); hook("pest-end").fill("09:25"); shot("spray")
    foot = words(".np-pest-foot")
    check("the form says until when to keep out, and that picking has no wait", "1:25 pm" in foot and "No wait" in foot, foot)
    check("nothing on the form runs off its side", wide(".np-pest-win") <= 1, wide(".np-pest-win"))
    save(); row = entries()[0]
    check("the spray is kept with its hours, its times and the whole house", (row["name"], row["start"], row["end"], row["rei"], row["phi"], row["places"]) == ("OSO", "08:55", "09:25", 4, 0, [{"gardenId": "g-house-a", "bedIds": []}]), row)
    check("the page says to keep out until the same hour", "Keep Out Until 1:25 pm" in words('[data-hook="pest-out"]'), words('[data-hook="pest-out"]'))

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

    # a farm that leaves its greenhouses out has the page under Field, with nothing of a house on it
    sign = lambda: js("[LRFParts.wordOf('pests'), LRFPestsPage.record().some(x => x.places.some(p => p.gardenId === 'g-house-a')), LRFPestsPage.read().out.some(x => x.row.places.some(p => p.gardenId === 'g-house-a')), LRFParts.pagesUnder('houses').length > 0]")
    was = sign(); js("LRFApp.setFeature('greenhouses', false)"); page.wait_for_timeout(300); off = sign()
    check("with Greenhouses left out Pests stands under Field and names no house", was == ["houses", True, True, True] and off == ["field", False, False, False], [was, off])
    js("LRFSowView.openPage('pests')"); page.wait_for_selector("#pestsWrap .np-pest-row, #pestsWrap .np-pest-table")
    if PHONE: check("and a phone's page is headed Field", words("#pestsWrap h1") == "Field", words("#pestsWrap h1"))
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
    gone = seen()
    check("left out, no page, no answer of Scout's and no line of Find's is left of it, and every entry is kept", had == [True] * 3 and gone == [False] * 3 and entries() == kept, [had, gone])
    back = turn(); check("on again, it is all there", seen() == had and not back[1], back)
    js("LRFSowView.openPage('pests')"); page.wait_for_selector("#pestsWrap .np-pest-out")

    # left open, the page lets go by itself
    page.clock.run_for(4 * 3600 * 1000)
    check("the hours run down while the page is open", all("House A" not in x for x in hook("pest-out").all_inner_texts()), hook("pest-out").all_inner_texts())

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 900}, has_touch=PHONE, timezone_id="America/New_York").new_page()
    page.set_default_timeout(8000); page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time=f"{DAY}T14:05:00Z"); page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html"); page.wait_for_function("window.LRFApp && LRFApp.state.engine")
    try: run(page)
    except Exception as e: failed.append(f"the check ran to its end: {str(e)[:900]}"); page.screenshot(path=str(shots / f"stopped-{WIDTH}.png"))
    check("the page made no error", not errors, errors)
    b.close()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed, "details": [], "errors": errors}))
sys.stdout.flush(); os._exit(1 if failed else 0)
