"""The Map on a phone (js/mapfarm.js, #1540): the farm as a tile a garden with a list under it, a garden opened as its beds with a line a bed, a crop
planted from an open bed, taken to another, and both undone.

usage: python3 -I phone_map_check.py <app-dir> <plan.json>
"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

results = []
def check(name, ok, detail=None): results.append({"name": name, "ok": bool(ok), "detail": None if ok else detail})
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
plan = json.load(open(sys.argv[2]))

# one tile a garden, in sight from side to side, with a name that is its own and stands whole
TILES = """() => { const lay = LRFMapPage.lay(), tiles = [...document.querySelectorAll('.np-fm-tile')], bad = [], names = tiles.map(t => t.querySelector('b').textContent);
  if (tiles.map(t => t.dataset.garden).sort().join() !== lay.gardens.map(g => g.id).sort().join()) bad.push('not one tile a garden');
  tiles.forEach((t, i) => { const r = t.getBoundingClientRect(), b = t.querySelector('b'), beds = t.querySelector('.np-fm-beds').getBoundingClientRect(), n = document.createRange(); n.selectNodeContents(b); const said = n.getBoundingClientRect();
    if (r.left < 0 || r.right > innerWidth || r.height < 44) bad.push(names[i] + ': past the side, or too small to press');
    if (names.indexOf(names[i]) !== i) bad.push('two are called ' + names[i]);
    if (said.right > r.right || said.bottom > beds.top + 3) bad.push(names[i] + ': the name does not fit'); });
  return bad.concat(document.documentElement.scrollWidth > innerWidth ? ['the page goes past the side'] : []); }"""
# every garden opened from its tile, and every bed, tower and crop of crates in it pressed: its card, or the crops that can go in
PRESSED = """async day => { const P = LRFMapPage, A = P.acts(), bad = [], w = ms => new Promise(r => setTimeout(r, ms)); P.view().setDay(day);
  for (const g of P.lay().gardens) { document.querySelector(`.np-fm-tile[data-garden="${g.id}"]`).click(); await w(320); const ground = document.querySelector('.np-fm:not([hidden])');
    const keys = Math.max(...[...document.querySelectorAll('#mapPage .np-head .np-key')].map(k => k.getBoundingClientRect().bottom)); if (ground.getBoundingClientRect().top < keys) bad.push([g.name, 'over the keys at the top']);
    const all = () => [...document.querySelectorAll('.np-fm:not([hidden]) [data-bed]')], spots = g.kind === 'crates' ? all().map(b => b.dataset.bed) : g.beds.map(b => b.id);
    if (ground.scrollWidth > innerWidth || all().some(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || Math.max(r.width, r.height) < 34 || Math.min(r.width, r.height) < 17; })) bad.push([g.name, 'past the side, or too small to press']);
    for (const id of spots) { const open = g.kind !== 'crates' && !P.say().cropsOn(id, day).length && P.say().isOpen(id, day), b = all().find(b => b.dataset.bed === id); if (!b) { bad.push([g.name, id, 'not in its garden']); continue; } b.click();
      const f = A.face(); if (open ? !['crops', 'succession'].includes(A.mode()) : !f || f.bed !== id) bad.push([g.name, id, f && f.kind, A.mode()]); if (open) A.esc(); else LRFApp.select(null); }
    A.whole(); await w(60); }
  return bad.slice(0, 5); }"""
# The Year on a phone: a tile a garden there too; one pressed lists its beds, a key lists only its own, and the next question gives the tiles back
YEAR = """async day => { const P = LRFMapPage, Y = LRFMapYear, bad = [], w = ms => new Promise(r => setTimeout(r, ms)), rows = () => [...document.querySelectorAll('.np-year-list li')], lay = P.lay(); P.setAsk('year'); P.view().setDay(day); await w(300);
  const tiles = [...document.querySelectorAll('.np-fm-tile')], g = lay.gardens.find(g => g.kind === 'beds' && g.beds.length > 1), n = Y.on(day);
  if (tiles.map(t => t.dataset.garden).sort().join() !== lay.gardens.map(g => g.id).sort().join() || !document.querySelector('.np-year-tiles')) bad.push('not one tile a garden');
  for (const el of [...tiles, ...document.querySelectorAll('.np-year button, .np-year-hill')]) { const r = el.getBoundingClientRect(); if (r.width && (r.left < 0 || r.right > innerWidth || r.height < 40)) bad.push(['past the side, or too small to press', el.textContent]); }
  if (document.documentElement.scrollWidth > innerWidth) bad.push('the page goes past the side');
  document.querySelector(`.np-fm-tile[data-garden="${g.id}"]`).click(); await w(50); if (rows().length !== g.beds.length || (Y.lit().front || []).length !== g.beds.length) bad.push(['a garden pressed does not list its beds', rows().length, g.beds.length]);
  document.querySelector('.np-year-keys [data-look="pick"]').click(); await w(50); if ((Y.lit().front || []).length !== n.pick || !n.pick) bad.push(['a key does not light its beds alone', n.pick]);
  P.setAsk('name'); await w(300); if (document.querySelector('.np-year-tiles') || !document.querySelector('.np-fm-tile .np-fm-beds')) bad.push('the tiles do not come back'); return bad; }"""
# gardens whose names begin alike: with less room each still says what tells it from the others
SAYS = """() => { const names = ['Glass GH Garden (East) - Shade', 'Glass GH Front', 'Glass GH Garden South', 'Production House A', 'Production House B', 'Front Field South', 'Hoop (Lower) Left', 'Hoop (Lower) Right'], lay = LRFMapLay.whole(names.map((name, i) => ({ id: 'g' + i, name, beds: [], sheet: [i * 9, 0, 5, 5] })));
  return lay.gardens.map(g => lay.says(g)[lay.says(g).length - 1]); }"""
# the same farm on a computer's page and back: each has its own Map, and nothing is written
TURNED = """() => [!!document.querySelector('.np-fm:not([hidden]) .np-fm-tile, .np-fm:not([hidden]) .np-fm-row')?.getClientRects().length, !!document.querySelector('#mapPage .np-farm-map').getClientRects().length]"""
PLACES = "id => LRFApp.state.engine.plantingsIn(id).map(p => p.id)"

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for width, height in ((390, 844), (360, 740)):
        page, errors = browser.new_context(viewport={"width": width, "height": height}, has_touch=True, is_mobile=True, service_workers="block").new_page(), []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
        page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html")
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate("t => LRFApp.importBackup(new File([t], 'plan.json'), { exact: true, asked: true })", json.dumps(plan))
        page.wait_for_function("n => LRFApp.state.plan.beds.length === n", arg=len(plan["beds"]))
        page.click('#phoneBar [data-place="map"]')
        page.wait_for_selector("#mapPage[data-ready]")
        at, sheet, lines = f"{width} wide: ", page.locator(".np-doing"), page.locator(".np-fm-list .np-fm-row")
        bad = page.evaluate(TILES); check(at + "every garden has a tile in sight, with a whole name of its own", not bad, bad)
        said = page.evaluate(SAYS); check(at + "gardens whose names begin alike are told apart by a short name", said == ["East", "Glass Front", "South", "House A", "House B", "Front South", "Left", "Right"], said)
        small = page.evaluate("['text', 'number', 'date', 'search'].map(type => { const i = document.createElement('input'); i.type = type; document.body.append(i); const s = parseFloat(getComputedStyle(i).fontSize); i.remove(); return s; }).filter(s => s < 16)"); check(at + "a box has letters an iPhone doesn't enlarge the page for", not small, small)
        bad = page.evaluate(PRESSED, 200); check(at + "every garden opens from its tile, and every bed, tower and crate in it answers a press", not bad, bad)

        bad = page.evaluate(YEAR, 200); check(at + "The Year stands on the same tiles, a garden pressed lists its beds, a key lights only its own, and the tiles come back", not bad, bad)

        def bed_of(id):
            page.wait_for_function("id => { const now = LRFMapPage.acts().garden.now; return now && now.garden.beds.some(b => b.id === id); }", arg=id)
            page.locator(f'.np-fm-plot [data-bed="{id}"]').dispatch_event("click")   # a finger's second press in a hurry belongs to the one that opened the garden

        # an open bed: its plus, a crop, Plant it, Undo
        bed = page.evaluate("() => { const P = LRFMapPage, d = 200; P.view().setDay(d); const g = P.lay().gardens.find(g => g.kind === 'beds' && g.beds.some(b => P.say().isOpen(b.id, d))), b = g.beds.find(b => P.say().isOpen(b.id, d)); P.acts().goGarden(g.ids[0]); return b.id; }")
        bed_of(bed)
        before = page.evaluate(PLACES, bed)
        if page.evaluate("LRFMapPage.acts().mode() === 'succession'"):   # what fits the bed comes first; any other crop is behind it
            page.locator('[data-hook="su-all"]:visible, [data-hook="su-another"]:visible').first.click()
            if page.evaluate("LRFMapPage.acts().mode() === 'succession'"): page.locator('[data-hook="su-another"]:visible').click()
        crop = page.locator(".np-drawer:not([inert]) .np-map-row[data-crop]").first
        several = crop.get_attribute("aria-expanded") is not None
        crop.click()
        if several: page.locator(".np-drawer:not([inert]) .np-map-row[data-kind]").first.click()
        sheet.get_by_role("button", name="Plant it").click()
        page.wait_for_function("([id, n]) => LRFApp.state.engine.plantingsIn(id).length === n + 1", arg=[bed, len(before)])
        page.locator("#toast button", has_text="Undo").click()
        page.wait_for_function("([id, n]) => LRFApp.state.engine.plantingsIn(id).length === n", arg=[bed, len(before)])
        check(at + "a crop is planted from the plus of an open bed, and Undo takes it out", page.evaluate(PLACES, bed) == before)

        # a planting taken to a bed of another garden, from the list under the farm, and back
        one = page.evaluate("""() => { const P = LRFMapPage, d = 200; for (const g of P.lay().gardens.filter(g => g.kind === 'beds')) for (const b of g.beds) { const on = P.say().cropsOn(b.id, d); if (on.length === 1 && !LRFApp.state.engine.plantingsIn(b.id).some(p => p.actuals && Object.keys(p.actuals).length)) { P.acts().goGarden(g.ids[0]); return b.id; } } }""")
        bed_of(one)
        was, home = page.evaluate(PLACES, one), page.evaluate("LRFMapPage.acts().garden.now.garden.id")
        page.locator(".np-drawer").get_by_role("button", name="Move to another bed").click()
        page.wait_for_function("LRFMapPage.acts().tool()")
        if page.evaluate("!!LRFMapPage.acts().garden.now"): page.locator(".np-way .np-key").click()
        lines.first.wait_for()
        n = page.evaluate("home => [...document.querySelectorAll('.np-fm-list .np-fm-row')].findIndex(r => LRFMapPage.lay().bed(r.beds[0]).garden.id !== home)", home)
        lines.nth(n).click()
        if page.evaluate("!!LRFMapPage.acts().garden.now"): page.locator(".np-fm-body .np-fm-row").first.dispatch_event("click")   # several beds of a garden stand in one line, which opens it
        to = page.locator('.np-fm:not([hidden]) .np-fm-row[aria-pressed="true"]').first.get_attribute("data-bed")
        sheet.get_by_role("button", name="Move it").click()
        page.wait_for_function("([id, was]) => LRFApp.state.engine.plantingsIn(id).some(p => was.includes(p.id))", arg=[to, was])
        page.locator("#toast button", has_text="Undo").click()
        page.wait_for_function("([id, n]) => LRFApp.state.engine.plantingsIn(id).length === n", arg=[one, len(was)])
        check(at + "a planting is taken to a bed of another garden from the list, and Undo brings it back", sorted(page.evaluate(PLACES, one)) == sorted(was))

        page.evaluate("LRFMapPage.acts().whole()")
        page.wait_for_function("() => { const A = LRFMapPage.acts(); return !A.tool() && !A.garden.now; }")
        page.locator(".np-map-three button").first.click()   # it names the week the Map stands on
        want = page.evaluate("() => { const rows = [...document.querySelectorAll('.np-fm-list .np-fm-row')], r = rows.find(r => r.innerText.includes('Plant')) || rows[0]; return [r.beds, r.querySelector('b').textContent, rows.indexOf(r)]; }")
        lines.nth(want[2]).click()
        page.wait_for_function("beds => { const f = LRFMapPage.acts().face(); return f && beds.includes(f.bed); }", arg=want[0])
        check(at + "a line of This week opens the card of its crop", want[1] in page.locator(".np-drawer").inner_text(), want)
        page.evaluate("LRFMapPage.acts().whole()")
        page.locator(".np-map-three").get_by_role("button", name="Open").click()
        name = lines.first.locator("b").first.inner_text()
        lines.first.click()
        page.wait_for_function("LRFMapPage.acts().garden.now || LRFMapPage.acts().mode() === 'crops'")
        check(at + "a line of Open leads to that garden's open beds", page.evaluate("name => { const A = LRFMapPage.acts(), g = A.garden.now && A.garden.now.garden; return !!g && g.name === name && g.beds.some(b => LRFMapPage.say().isOpen(b.id, LRFMapPage.view().day)); }", name), name)
        page.evaluate("() => { const A = LRFMapPage.acts(); A.esc(); A.whole(); }")
        kept = page.evaluate("JSON.stringify(LRFApp.state.plan.gardens)")
        page.keyboard.press("a")
        check(at + "the farm is not arranged on a phone, where the gardens are tiles", page.evaluate("LRFMapPage.acts().mode() !== 'arrange'") and page.evaluate("JSON.stringify(LRFApp.state.plan.gardens)") == kept)
        page.set_viewport_size({"width": 1280, "height": 800}); page.wait_for_selector("#mapPage[data-ready]"); page.wait_for_function("!document.body.classList.contains('phone')"); wide = page.evaluate(TURNED)
        page.set_viewport_size({"width": width, "height": height}); page.wait_for_function("document.body.classList.contains('phone')"); page.wait_for_selector("#mapPage[data-ready]"); lines.first.wait_for(); narrow = page.evaluate(TURNED)
        check(at + "a window made wide has the computer's Map, and made narrow again the phone's; nothing is written", wide == [False, True] and narrow == [True, False] and page.evaluate("JSON.stringify(LRFApp.state.plan.gardens)") == kept, [wide, narrow])
        # made narrow while the computer's gardens still wait for their pictures, and wide again: they come, and nothing is left waiting
        page.evaluate("window.asked = 0; LRFMapPage.studio().idle = () => { window.asked++; return false; }")
        page.set_viewport_size({"width": 1280, "height": 800}); page.wait_for_function("window.asked > 3")   # the gardens stand unseen, and ask whether their pictures are here
        held = page.evaluate("document.querySelectorAll('#mapPage [data-waits]').length")
        # the pictures are here while the plan is still read for the phone: the reading is held until whoever waited for them (every 40 ms, js/mappage.js) has asked again
        page.evaluate("""() => { const of = LRFMapSay.of; window.reads = false;
          LRFMapSay.of = (...a) => { const say = of(...a), work = say.work; say.work = n => window.reads && work.call(say, n); return say; };
          LRFApp.on('phone', () => { delete LRFMapPage.studio().idle; setTimeout(() => { window.reads = true; }, 200); }); }""")
        page.set_viewport_size({"width": width, "height": height}); page.wait_for_function("document.body.classList.contains('phone')"); page.wait_for_selector("#mapPage[data-ready]")
        page.set_viewport_size({"width": 1280, "height": 800}); page.wait_for_selector("#mapPage[data-ready]"); page.wait_for_function("!document.body.classList.contains('phone')")
        check(at + "a window made narrow while the Map opens raises no error, and its gardens stand when it is wide again", held == 2 and page.evaluate("document.querySelectorAll('#mapPage [data-waits]').length") == 0 and not errors, [held, errors[:2]])
        check(at + "no error", not errors, errors[:3])
        page.context.close()
    browser.close()
failed = [r for r in results if not r["ok"]]
print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": [r["name"] for r in failed], "details": failed}, ensure_ascii=False, default=str))
sys.stdout.flush(); os._exit(1 if failed else 0)
