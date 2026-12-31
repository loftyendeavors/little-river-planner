"""Count seed by photo (js/seedwall.js), gone through as a grower does: on a phone one bin from a pile of photos, with a photo that is of no
lot, one that is of another lot than the one named, and Undo; new packets known by the codes on their labels; the same out loud, with what Scout says and hears stood in for; then on a computer the wall with that bin
open and a photo for one lot.

usage: python3 -I seed_wall_check.py <app-dir> [<folder for pictures>]
"""
import base64, functools, http.server, json, os, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import seeds_on_phone

SHOTS = Path(sys.argv[2]) if len(sys.argv) > 2 else None
if SHOTS: SHOTS.mkdir(parents=True, exist_ok=True)
results, failed, errors, asked = [], [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok: failed.append(name)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_address[1]}/index.html"

# a sheet of paper with this many seeds on it, none touching; print: lines of letters over it, as on a packet; code: the packet's code beside them
DRAW = """([seeds, print, code]) => { const c = document.createElement('canvas'); c.width = 1200; c.height = 1500; const p = c.getContext('2d');
  p.fillStyle = '#f2f0ec'; p.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < seeds; i++) { p.save(); p.translate(150 + (i % 10) * 95 + (i * 37) % 21, 180 + Math.floor(i / 10) * 95 + (i * 53) % 21); p.rotate(i * 1.7); p.fillStyle = '#b8995f'; p.beginPath(); p.ellipse(0, 0, 18, 13, 0, 0, 7); p.fill(); p.restore(); }
  if (print) { p.fillStyle = '#28282c'; for (let i = 0; i < 9; i++) { p.font = `${28 + i * 9}px sans-serif`; p.fillText('Hybrid tomato, 100 seeds, lot 116529', 60, 160 + i * 140); } }
  if (code) code.split(' ').forEach((row, y) => [...parseInt(row, 36).toString(2).padStart(21, '0')].forEach((bit, x) => { p.fillStyle = bit === '0' ? '#1c1c1c' : '#f2f0ec'; p.fillRect(900 + x * 8, 1200 + y * 8, 8, 8); }));
  return c.toDataURL('image/png').split(',')[1]; }"""
# codes as a seed packet has them (product, size and lot), a row of the square to a number, dark where a bit is 0
CODES = {"5576.50-116529": "9z4 m18e c7fm c4gy c61u m1tq 8e8 18utb sa3p 2im3 vtuc lieu bfjn 18t2g b0l lzhh c77s c6jr c9ig lyqd c3t",
    "5576.48-116529": "6tc m11a c4v6 c59e c4o2 m1fi 8e8 18tmn q2zk kvus fqi4 vk5c pfix 18tvp 6jq m1ay c5gw c8ep c62a lzrk bdm",
    "9999.11-100000": "800 m20u c5gi c5nm c9lu ly9q 8e8 18v0f tjiq n1w4 11jjr r39a 3jbr 18st5 7hn lz6i c8xe c5k8 c7ne lyai btv"}
PACKETS = """codes => { const c = document.createElement('canvas'); c.width = 1500; c.height = 2000; const p = c.getContext('2d'); p.fillStyle = '#b89a72'; p.fillRect(0, 0, c.width, c.height);
  codes.forEach((rows, i) => { p.save(); p.translate(400 + (i % 2) * 700, 480 + Math.floor(i / 2) * 900); p.rotate([0.1, -0.2, 0.06, 1.7][i % 4]); p.fillStyle = '#f6f4ee'; p.fillRect(-240, -340, 480, 680); p.fillStyle = '#5f7f52'; p.fillRect(-200, -300, 400, 330);
    rows.split(' ').forEach((row, y) => [...parseInt(row, 36).toString(2).padStart(21, '0')].forEach((bit, x) => { p.fillStyle = bit === '0' ? '#1c1c1c' : '#f6f4ee'; p.fillRect(-84 + x * 8, 90 + y * 8, 8, 8); })); p.restore(); });
  return c.toDataURL('image/png').split(',')[1]; }"""
# Scout out loud, with what she says and hears stood in for
LOUD = """() => { window.said = []; window.heard = []; const B = LRFRiverBar; B.warm = () => {}; B.hearing = async () => 'ask'; B.agree = () => { window.agreed = true; };
  B.say = (text, done) => { said.push(text); const t = setTimeout(() => done(true), 30); LRFScoutDay.stop = () => clearTimeout(t); };
  B.ear = on => { const t = setInterval(() => { if (heard.length) { clearInterval(t); on.words(heard.shift()); } }, 20); return () => clearInterval(t); }; }"""
LOTS = "LRFApp.state.plan.seedInventory.lots.filter(l => /^T[1-4]$/.test(l.lotNumber || '')).map(l => [l.lotNumber, l.quantity, l.about === true])"

with sync_playwright() as p, tempfile.TemporaryDirectory() as folder:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    def start(**size):
        page = browser.new_context(**size).new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: asked.append(r.url) if r.method != "GET" else None)
        page.context.route(lambda u: not u.startswith(("http://127.0.0.1", "blob:")), lambda r: r.abort())
        page.goto(URL)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate("Promise.race([LRFPanels.settled(), new Promise(r => setTimeout(r, 5000))])")
        page.wait_for_function("!LRFApp.stockBlock()")   # the seed stock is read after the plan, and no lot can be written before
        # one crop's bin: a sealed packet, two opened ones, and one with too much in it to tip out
        crop = page.evaluate("""() => { const E = LRFApp.state.engine, plan = LRFApp.state.plan, by = {}; for (const v of plan.varieties) if (v.active !== false) (by[v.cropId] = by[v.cropId] || []).push(v);
          const held = new Set(LRFApp.inventoryNow().lots.filter(l => l.quantity > 0).map(l => l.key)), crop = Object.keys(by).find(c => by[c].length > 3 && !held.has('c:' + c) && !by[c].some(v => held.has('v:' + v.id)));
          LRFApp.editStock('lots for the check', (lib, ctx) => { by[crop].slice(0, 4).forEach((v, i) => { lib = LRFSeedLib.addLot(lib, { key: 'v:' + v.id, unit: 'seeds', quantity: [50, 38, 60, 700][i], packSize: [50, 100, 100, 1000][i], packs: 1, lotNumber: 'T' + (i + 1), status: 'usable', year: 2026 }, ctx); }); return lib; });
          return crop; }""")
        return page, crop
    def shot(page, name):
        if SHOTS: page.screenshot(path=str(SHOTS / f"{name}.png"))
    lots = lambda page: {n: [q, about] for n, q, about in page.evaluate(LOTS)}
    def photos(page, names, press):
        with page.expect_file_chooser() as got: page.click(press)
        got.value.set_files([str(Path(folder) / n) for n in names])
    right = lambda page: page.wait_for_selector('#wallPage :text("Does that look right?")')

    # ── a phone: a pile of photos for one bin ──
    page, crop = start(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    for i, (name, seeds, print_) in enumerate([("a.png", 0, True), ("b.png", 47, False), ("c.png", 31, False)]):
        at = Path(folder) / name; at.write_bytes(base64.b64decode(page.evaluate(DRAW, [seeds, print_]))); os.utime(at, (1_760_000_000 + i * 60,) * 2)
    seeds_on_phone(page); page.click('#sdPhone .np-key:text-is("Count seed")'); page.click('#countPage .np-key:text-is("By photo")')
    page.wait_for_selector(f'#wallPage [data-bin="{crop}"]'); shot(page, "phone-1-wall")
    photos(page, ["c.png", "a.png", "b.png"], '#wallPage .np-key:text-is("Add photos")')
    page.click(f'#wallPage [data-bin="{crop}"]'); shot(page, "phone-2-sealed")
    page.click('#wallPage .np-key:has-text("as full")')
    check("the packet still sealed is counted full at its word, and nothing else is", lots(page) == {"T1": [50, False], "T2": [38, False], "T3": [60, False], "T4": [700, False]}, lots(page))
    page.click('#wallPage .np-key:text-is("Next photo")')   # there only once the first photo, by the time it was taken, is found to be no seed
    right(page); shot(page, "phone-3-count")
    number = page.locator("#wallPage .np-sw-ask").inner_text()
    check("a photo of 47 seeds is offered as 47, and not saved before the yes", "47" in number and lots(page)["T2"] == [38, False] and lots(page)["T3"] == [60, False], number)
    named = page.locator("#wallPage header").first.inner_text(); other = "T3" if "T2" in named else "T2"; first = "T2" if other == "T3" else "T3"
    page.click('#wallPage .np-key:text-is("Another lot")'); page.click(f'#wallPage button.np-sw-line:has-text("{other}")')
    check("the photo goes with the lot the grower says it is of", other in page.locator("#wallPage header").first.inner_text() and "47" in page.locator("#wallPage .np-sw-ask").inner_text())
    page.click('#wallPage .np-key:text-is("Yes")')
    check("yes saves it on that lot alone, as an estimate", lots(page)[other] == [47, True] and lots(page)[first][1] is False, lots(page))
    right(page)
    check("the next photo is counted without a press, for the lot not yet counted", first in page.locator("#wallPage header").first.inner_text() and "31" in page.locator("#wallPage .np-sw-ask").inner_text())
    page.click('#wallPage [data-hook="wall-count"]'); page.fill('#wallPage input.np-sw-many', "33"); page.click('#wallPage .np-key:text-is("That many")')
    check("a number typed over it says what it was", "Changed from 31" in page.locator("#wallPage .np-sw-ask").inner_text())
    page.click('#wallPage .np-key:text-is("Next lot")')
    check("the typed number is what is saved", lots(page)[first] == [33, True], lots(page))
    page.wait_for_selector('#wallPage :text("How full is")'); shot(page, "phone-4-level")
    page.click('#wallPage [data-hook="wall-level"] [data-value="0.75"]')
    check("a packet of 1,000 is judged by how full it is", lots(page)["T4"] == [750, False], lots(page))
    page.wait_for_selector('#wallPage :text("Which bin is next?")'); shot(page, "phone-5-done")
    page.click('#wallPage .np-key:text-is("Undo")')
    check("one press of Undo takes back one lot", lots(page)["T4"] == [700, False] and lots(page)[first] == [33, True], lots(page))
    # a lot kept in grams, a photo still being counted, a number typed meanwhile, and lots that are not there
    page.evaluate("() => { const l = LRFApp.inventoryNow().lots.find(l => l.lotNumber === 'T1'); LRFApp.editStock('grams for the check', (lib, ctx) => LRFSeedLib.addLot(LRFSeedLib.addLot(lib, { key: l.key, unit: 'g', quantity: 2, status: 'usable', lotNumber: 'T5' }, ctx), { key: l.key, unit: 'seeds', quantity: 40, status: 'usable', lotNumber: 'T6' }, ctx)); const count = LRFSeedShots.count; LRFSeedShots.count = c => new Promise(done => { window.landed = () => count(c).then(found => { done(found); return new Promise(r => setTimeout(r, 60)); }); }); }")
    page.click('#wallPage header button >> nth=0')
    photos(page, ["b.png", "c.png"], '#wallPage .np-key:text-is("Add photos")'); page.click(f'#wallPage [data-bin="{crop}"]')
    page.wait_for_function("!!window.landed"); page.click('#wallPage .np-key:text-is("Another lot")'); page.click('#wallPage button.np-sw-line:has-text("T5")')
    grams = lambda: page.evaluate("(l => [l.quantity, l.about === true])(LRFApp.state.plan.seedInventory.lots.find(l => l.lotNumber === 'T5'))")
    check("a count of seeds can't go to a lot kept in grams", page.locator('#wallPage :text("Which lot is this?")').count() == 1 and grams() == [2, False], grams())
    page.click('#wallPage button.np-sw-line:has-text("T4")'); page.evaluate("landed()"); right(page)
    check("a photo still being counted goes with the lot it is said to be of", "T4" in page.locator("#wallPage header").first.inner_text() and "47" in page.locator("#wallPage .np-sw-ask").inner_text(), page.locator("#wallPage").inner_text()[:300])
    page.evaluate("window.landed = null"); page.click('#wallPage .np-key:text-is("Yes")'); page.wait_for_function("!!window.landed")
    page.click('#wallPage .np-key:text-is("Type it")'); page.fill('#wallPage input.np-sw-many', "9"); page.evaluate("landed()")
    check("a count that comes in leaves the number being typed alone", page.input_value('#wallPage input.np-sw-many') == "9")
    page.click('#wallPage .np-key:text-is("That many")'); page.click('#wallPage .np-key:text-is("Next lot")')
    page.click('#wallPage .np-key:text-is("Another lot")'); page.click('#wallPage .np-key:text-is("Bin is done")'); page.click('#wallPage .np-key:text-is("None left")')
    ended = page.locator('#wallPage :text("Which bin is next?")').count() > 0 and grams()[0] == 0
    page.click('#wallPage .np-key:text-is("Undo")')
    check("the last lot that is not there ends the bin, and Undo brings it back", ended and grams() == [2, False], [ended, grams()])
    page.context.close()

    # ── a phone: the first photo of the pile is of the bin's new packets ──
    page, crop = start(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page.evaluate("""() => { const T = n => LRFApp.inventoryNow().lots.find(l => l.lotNumber === n), was = T('T4');
      LRFApp.editStock('a packet as it was ordered', (lib, ctx) => LRFSeedLib.addLot(LRFSeedLib.deleteLot(lib, was.id, ctx), { key: was.key, unit: 'seeds', quantity: 250, packSize: 250, packs: 1, year: '', productCode: '5576.50' }, ctx)); }""")
    at = Path(folder) / "new.png"; at.write_bytes(base64.b64decode(page.evaluate(PACKETS, [CODES[c] for c in ("5576.50-116529", "5576.48-116529", "5576.48-116529", "9999.11-100000")]))); os.utime(at, (1_750_000_000,) * 2)
    held = lambda: page.evaluate("LRFApp.inventoryNow().lots.filter(l => l.productCode && l.productCode.startsWith('5576')).map(l => [l.productCode, l.lotNumber, l.quantity])")
    page.evaluate("LRFSeedWall.open()"); before = page.evaluate("LRFApp.inventoryNow().lots.length")
    photos(page, ["b.png", "new.png"], '#wallPage .np-key:text-is("Add photos")'); page.click(f'#wallPage [data-bin="{crop}"]')
    page.wait_for_selector('#wallPage :text("packet say?")'); shot(page, "new-1-size")
    card = lambda: page.locator("#wallPage .np-sw-scout").inner_text()
    page.fill('#wallPage [data-hook="wall-size"]', "500"); page.click('#wallPage .np-key:text-is("That many")')
    page.wait_for_selector('#wallPage :text("3 new packets. Add them?")'); wrong = card()
    page.locator('#wallPage button[data-code="5576.48|116529"]').first.click(); shot(page, "new-2-fix"); asks = card()
    page.fill('#wallPage [data-hook="wall-size"]', "50"); page.click('#wallPage .np-key:text-is("That many")'); shot(page, "new-2-add")
    check("what a label was taken for is said before the yes, and a wrong size is put right", " of 500" in wrong and "116529" in asks and " of 50," in card() and " of 500" not in card() and held() == [["5576.50", "", 250]], [wrong, asks, card()])
    page.locator('#wallPage button[data-code="5576.50|116529"]').click(); page.click('#wallPage .np-key:text-is("Leave out")'); left = card()
    page.locator('#wallPage button[data-code="5576.50|116529"]').click(); page.click('#wallPage .np-key:text-is("That many")')
    check("a packet left out can be taken in again", "2 new packets" in left and "3 new packets" in card(), [left, card()])
    check("new packets are known by their labels, and one that is on no list is said", "1 not on your list" in page.locator("#wallPage .np-sw-scout").inner_text() and held() == [["5576.50", "", 250]], page.locator("#wallPage .np-sw-scout").inner_text())
    page.click('#wallPage .np-key:text-is("Add 3")')
    check("one yes takes them in: the one on the list as full, two of another size as a lot of their own", held() == [["5576.50", "116529", 250], ["5576.48", "116529", 100]] and page.evaluate("LRFApp.inventoryNow().lots.length") == before + 1, held())
    page.click('#wallPage .np-key:has-text("as full")'); right(page)
    check("then the old lots come up, with the next photo", "47" in page.locator("#wallPage .np-sw-ask").inner_text(), page.locator("#wallPage").inner_text()[:300]); shot(page, "new-3-then")
    page.click('#wallPage header button[aria-label="Undo"]'); page.click('#wallPage header button[aria-label="Undo"]')
    check("Undo takes the new packets back", held() == [["5576.50", "", 250]], held())
    page.context.close()

    # ── a phone: a pile that begins with one new packet by itself, then seed beside a packet no list has, then an old lot beside its own packet, then seed with no packet by it ──
    page, crop = start(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page.evaluate("""() => { const T = n => LRFApp.inventoryNow().lots.find(l => l.lotNumber === n), was = T('T4');
      LRFApp.editStock('a started packet', (lib, ctx) => LRFSeedLib.addLot(LRFSeedLib.deleteLot(lib, was.id, ctx), { key: was.key, unit: 'seeds', quantity: 100, packSize: 250, packs: 1, lotNumber: '116529', productCode: '5576.50' }, ctx)); }""")
    for i, (name, made) in enumerate([("one.png", page.evaluate(PACKETS, [CODES["5576.48-116529"]])), ("odd.png", page.evaluate(DRAW, [20, False, CODES["9999.11-100000"]])), ("own.png", page.evaluate(DRAW, [31, False, CODES["5576.50-116529"]]))]):
        at = Path(folder) / name; at.write_bytes(base64.b64decode(made)); os.utime(at, (1_750_000_000 + i * 60,) * 2)
    page.evaluate("LRFSeedWall.open()"); photos(page, ["b.png", "own.png", "odd.png", "one.png"], '#wallPage .np-key:text-is("Add photos")'); page.click(f'#wallPage [data-bin="{crop}"]')
    page.wait_for_selector('#wallPage :text("packet say?")'); page.fill('#wallPage [data-hook="wall-size"]', "50"); page.click('#wallPage .np-key:text-is("That many")')
    page.click('#wallPage .np-key:text-is("Add 1")'); check("one new packet alone in a photo is taken in too", held() == [["5576.50", "116529", 100], ["5576.48", "116529", 50]], held())
    page.click('#wallPage .np-key:has-text("as full")'); right(page)
    check("the seed beside a packet that was not taken in is still counted", "20" in page.locator("#wallPage .np-sw-ask").inner_text(), page.locator("#wallPage .np-sw-ask").inner_text())
    page.click('#wallPage .np-key:text-is("Another lot")'); page.click('#wallPage button.np-sw-line:has-text("T3")'); page.click('#wallPage .np-key:text-is("Yes")')
    page.wait_for_selector('#wallPage .np-sw-ask :text("31")'); shot(page, "new-4-own"); keys = lambda: page.locator("#wallPage .np-sw-scout .np-key").all_inner_texts()
    check("seed beside its own packet is counted for that lot", "116529" in page.locator("#wallPage header").first.inner_text() and "31" in page.locator("#wallPage .np-sw-ask").inner_text() and "Count Again" in keys(), keys())
    page.click('#wallPage .np-key:text-is("Yes")'); page.wait_for_selector('#wallPage .np-sw-ask :text("47")')
    check("and the next photo is once more one whose lot the grower says", "Another Lot" in keys() and held()[0] == ["5576.50", "116529", 31], [keys(), held()])
    page.context.close()

    # ── a phone, out loud: nothing is pressed from the bin's name to its end ──
    page, crop = start(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page.evaluate(LOUD)
    page.evaluate("LRFSeedWall.open()"); page.click('#wallPage .np-key:has-text("Count with Scout")')
    page.click('#wallPage .np-sw-eyes button:has-text("Meta glasses")'); page.wait_for_selector('#wallPage :text("What you can say")'); shot(page, "loud-1-start")
    page.click('#wallPage .np-key:text-is("Choose photos")')
    check("the microphone is asked for before it is used", page.locator('#wallPage :text("Answer out loud?")').count() > 0 and not page.evaluate("window.agreed")); shot(page, "loud-2-ask")
    photos(page, ["b.png", "c.png"], '#wallPage .np-key:text-is("Use the microphone")')
    heard = lambda words, then: (page.evaluate("w => { heard.push(w); }", words), page.wait_for_function("t => said[said.length - 1].includes(t)", arg=then))
    page.wait_for_function("said.length > 0"); name = page.locator(f'#wallPage [data-bin="{crop}"] b').inner_text().replace("\n", " ")
    heard(name, "still sealed")
    heard("yes", "47"); shot(page, "loud-3-count")
    check("she asks about the count, and nothing is saved yet", "Does that look right?" in page.evaluate("said[said.length - 1]") and lots(page)["T2"][1] is False and lots(page)["T3"][1] is False, page.evaluate("said"))
    heard("yes, all but a few", "Sorry")
    check("an answer she can use only in part saves nothing", lots(page)["T2"][1] is False and lots(page)["T3"][1] is False, lots(page))
    heard("make it ninety", "90. Is that right?"); heard("yes", "31"); heard("looks good", "How full is")
    check("a number said is said back, then saved, and the next photo is counted without a press", sorted([lots(page)["T2"], lots(page)["T3"]]) == [[31, True], [90, True]], lots(page))
    heard("three quarters", "is done")
    check("the bin is read out at its end", "about 90" in page.evaluate("said[said.length - 1]") and "Which bin is next?" in page.evaluate("said[said.length - 1]"), page.evaluate("said[said.length - 1]")); shot(page, "loud-4-done")
    heard("undo", "How full is"); heard("nineteen", "19. Is that right?")
    check("how much is left, said as a number, is said back before it is saved", lots(page)["T4"] == [700, False], lots(page))
    heard("no", "How full is"); heard("hold on", "Press me")
    page.evaluate("LRFApp.editStock('a second lot for the check', (lib, ctx) => LRFSeedLib.addLot(lib, { key: lib.lots.find(l => l.lotNumber === 'T2').key, unit: 'seeds', quantity: 20, status: 'usable', lotNumber: 'K7' }, ctx))")
    page.click('#wallPage [aria-label="Answer out loud"]'); heard("another lot", "Which lot is this?"); shot(page, "loud-5-which")
    twin = page.evaluate("LRFApp.state.engine.variety(LRFApp.inventoryNow().lots.find(l => l.lotNumber === 'K7').key.slice(2)).name")
    heard(twin, "Say its lot number"); heard("lot K 7", "Tip out " + twin)
    check("of two lots of one variety, the lot number says which", "K7" in page.locator("#wallPage header").first.inner_text(), page.locator("#wallPage header").first.inner_text())
    page.click('#wallPage [aria-label="Answer out loud"]'); page.evaluate("Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); heard.push('twelve')"); page.wait_for_timeout(300)
    check("nothing is heard while the page is put away", page.evaluate("heard.length") == 1, page.evaluate("said.slice(-2)"))
    page.evaluate("delete document.hidden; heard.length = 0; document.dispatchEvent(new Event('visibilitychange'))")
    page.click('#wallPage [aria-label="Pause"]'); quiet = page.evaluate("said.length"); page.evaluate("heard.push('yes')"); page.wait_for_timeout(300)
    check("after Pause she neither speaks nor hears", page.evaluate("said.length") == quiet and page.evaluate("heard.length") == 1 and lots(page)["T4"] == [700, False], page.evaluate("said.slice(-2)"))
    page.context.close()

    # ── a phone with no seed on hand and one packet on order: its first packets are taken in by photo, pressed and out loud ──
    for loud in (False, True):
        page, crop = start(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
        page.evaluate("""() => { const key = LRFApp.inventoryNow().lots.find(l => l.lotNumber === 'T4').key;
          LRFApp.editStock('nothing on hand', (lib, ctx) => LRFSeedLib.addLot(lib.lots.reduce((now, l) => LRFSeedLib.deleteLot(now, l.id, ctx), lib), { key, unit: 'seeds', quantity: 250, packSize: 250, packs: 1, year: '', status: 'ordered', productCode: '5576.50' }, ctx)); }""")
        at = Path(folder) / "first.png"; at.write_bytes(base64.b64decode(page.evaluate(PACKETS, [CODES["5576.50-116529"]])))
        name = page.evaluate("c => LRFApp.state.engine.crop(c).name", crop)
        if loud:
            page.evaluate(LOUD); page.evaluate("LRFSeedWall.open()"); page.click('#wallPage .np-key:has-text("Count with Scout")'); page.click('#wallPage .np-sw-eyes button:has-text("Meta glasses")'); page.click('#wallPage .np-key:text-is("Choose photos")')
            photos(page, ["first.png"], '#wallPage .np-key:text-is("Use the microphone")'); page.wait_for_function("said.length > 0"); page.evaluate("w => { heard.push(w); }", name)
        else:
            page.evaluate("LRFSeedWall.open()"); photos(page, ["first.png"], '#wallPage .np-key:text-is("Add photos")'); shot(page, "first-1-bins")
            empty = page.locator(f'#wallPage button[data-bin="{crop}"]')
            check("a phone shows a bin with nothing in it when it asks which bin the photos are of", empty.count() == 1, page.locator("#wallPage").inner_text()[:300])
            last = page.locator("#wallPage button[data-bin]").last
            if last.count(): last.evaluate("b => b.scrollIntoView()"); page.wait_for_timeout(100)
            at = last.bounding_box() if last.count() else None; shot(page, "first-1-last")
            check("the last bin can be scrolled to on a phone", at and at["y"] >= 0 and at["y"] + at["height"] <= 844, at)
            other = page.locator(f'#wallPage button[data-bin]:not([data-bin="{crop}"])').first; other.click(); page.wait_for_selector('#wallPage .np-key:has-text("Add 1")')
            check("a packet of another crop than the bin's says which bin it goes to", f"for the {name} bin" in page.locator("#wallPage .np-sw-scout").inner_text(), page.locator("#wallPage .np-sw-scout").inner_text()); shot(page, "first-1-other")
            page.click('#wallPage [aria-label="Pause"]'); photos(page, ["first.png"], '#wallPage .np-key:text-is("Add photos")'); empty.click()
        try: page.wait_for_selector('#wallPage .np-key:has-text("Add")', timeout=8000)
        except Exception: pass
        add = page.locator('#wallPage .np-sw-scout .np-key:has-text("Add")'); shot(page, f"first-2-{'loud' if loud else 'pressed'}")
        if add.count(): add.first.click()
        got = page.evaluate("LRFApp.inventoryNow().lots.filter(l => l.productCode && l.productCode.startsWith('5576')).map(l => [l.productCode, l.lotNumber, l.quantity, l.status])")
        if not loud:
            page.click('#wallPage header .np-key:text-is("Undo")'); page.evaluate("LRFApp.editStock('the order goes too', (lib, ctx) => lib.lots.filter(l => l.status === 'ordered' && l.productCode === '5576.50').reduce((now, l) => LRFSeedLib.deleteLot(now, l.id, ctx), lib))")
            bare = page.locator("#wallPage").inner_text(); shot(page, "first-3-undone")
            check("a bin with nothing in it is not said to be counted", "is empty" in bare and "counted" not in bare.lower() and page.locator("#wallPage .np-sw-back u").count() == 0, bare)
        check("out loud: a bin with nothing in it can be named" if loud else "the first packet of an empty bin is taken in from its photo", got == [["5576.50", "116529", 250, "usable"]], [got, page.locator("#wallPage").inner_text()[:300]])
        page.context.close()

    # ── a computer: the wall and the open bin side by side ──
    page, crop = start(viewport={"width": 1440, "height": 900})
    page.evaluate("LRFSeedWall.open()"); page.click(f'#wallPage [data-bin="{crop}"]')
    page.click('#wallPage .np-sw-row:has-text("T2")'); photos(page, ["b.png"], '#wallPage button:has-text("Add its photo")')
    right(page); shot(page, "desk-1-count"); page.click('#wallPage .np-key:text-is("Yes")')
    page.click('#wallPage .np-sw-row:has-text("T3")'); page.click('#wallPage .np-sw-row:has-text("T2")')
    page.wait_for_selector('#wallPage :text("47 counted from this photo")'); shot(page, "desk-2-kept")
    check("computer: the count is saved, and the lot opens again on the photo it was counted from", lots(page)["T2"] == [47, True], lots(page))
    page.click('#wallPage .np-key:text-is("Change")'); page.fill('#wallPage input.np-sw-many', "52"); page.click('#wallPage .np-key:text-is("That many")'); page.click('#wallPage .np-key:text-is("Yes")')
    check("computer: a count kept with its photo can be put right", lots(page)["T2"] == [52, True], lots(page))
    page.click('#wallPage .np-sw-row:has-text("T3")'); photos(page, ["c.png"], '#wallPage button:has-text("Add its photo")'); right(page)
    page.click('#wallPage .np-sw-row:has-text("T4")'); away = page.locator('#wallPage :text("Does that look right?")').count(); page.click('#wallPage .np-sw-row:has-text("T3")')
    check("computer: a photo taken for one lot stays with it while another is looked at", away == 0 and "31 seeds" in page.locator("#wallPage .np-sw-said").inner_text() and lots(page)["T3"] == [60, False], lots(page))
    check("no photo leaves the device", not asked, asked)
    browser.close()

check("no page errors", not errors, errors)
print(json.dumps({"passed": sum(r["ok"] for r in results), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]], "errors": errors}))
sys.exit(1 if failed else 0)
