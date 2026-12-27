"""The Map on a phone (js/mappocket.js, #1392): the whole farm folded to the screen, a garden opened to fill it, a crop planted from an open bed,
taken to another, and both undone.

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

FARM = """() => { const lay = LRFMapPage.lay(), v = LRFMapPage.view(), bad = [], w = v.host.clientWidth;
  lay.gardens.forEach((a, i) => { const s = a.sheet, q = v.screen(s); if (q[0] < 0 || q[0] + q[2] > w) bad.push(a.name + ' past the side');
    lay.gardens.slice(i + 1).forEach(b => { const t = b.sheet; if (s[0] < t[0] + t[2] && t[0] < s[0] + s[2] && s[1] < t[1] + t[3] && t[1] < s[1] + s[3]) bad.push(a.name + ' over ' + b.name); }); });
  return bad; }"""
# gardens set down anywhere by hand, sixty farms of them: folded, no two lie on each other (a run of chance that is always the same one)
SCATTERED = """() => { const flat = LRFMapPage.flat(), v = LRFMapPage.view(), over = (s, t, name) => s[0] < t[0] + t[2] - .2 && t[0] < s[0] + s[2] - .2 && s[1] < t[1] + t[3] + name && t[1] < s[1] + s[3] + name, bad = [];
  for (let farm = 1; farm <= 60; farm++) { let r = farm * 7919; const chance = () => (r = r * 16807 % 2147483647) / 2147483647 - .5, set = [];
    const gardens = flat.gardens.map((g, n) => { const [x, y, w, h] = g.sheet; let q = null; for (let i = 0; i < 4000 && !q; i++) { q = [x + chance() * (80 + i / 20), y + chance() * (60 + i / 20), w, h]; if (set.some(t => over(q, t, 18.5))) q = null; }
      set.push(q = q || [x + 3000 + n * 400, y, w, h]); return { ...g, sheet: q, beds: g.beds.map(b => ({ ...b, q: [b.q[0] - x + q[0], b.q[1] - y + q[1], b.q[2], b.q[3]] })) }; });
    const out = LRFMapPocket.fold({ ...flat, gardens }, v.w - 24, v.h - LRFMapPocket.TOP - 24 - LRFMapPocket.FOOT - 10).gardens;
    out.forEach((a, i) => out.slice(i + 1).forEach(b => { if (over(a.sheet, b.sheet, -.2)) bad.push(farm + ': ' + a.name + ' over ' + b.name); })); }
  return bad; }"""
# every garden opened, and every bed, tower and crop of crates in it pressed: its card, the crops that can go in, or its details
PRESSED = """async day => { const P = LRFMapPage, A = P.acts(), bad = [], w = ms => new Promise(r => setTimeout(r, ms)); P.view().setDay(day);
  for (const g of P.lay().gardens) { A.goGarden(g.ids[0]); await w(420); const beds = A.garden.now.beds;
    const keys = Math.max(...[...document.querySelectorAll('.np-map .np-head .np-key')].map(k => k.getBoundingClientRect().bottom)); if (!(beds.closest('.np-open').getBoundingClientRect().top >= keys)) bad.push([g.name, 'over the keys at the top']);
    if (beds.scrollWidth > innerWidth || [...beds.querySelectorAll('button')].some(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.height < (b.dataset.lies === 'lying' ? 36 : 44); })) bad.push([g.name, 'past the side, or too small to press']);
    for (const b of [...beds.querySelectorAll('button')]) { const id = b.dataset.bed, open = g.kind !== 'crates' && !P.say().cropsOn(id, day).length && P.say().isOpen(id, day); b.click();
      const f = A.face(); if (open ? A.mode() !== 'crops' : !f || f.bed !== id) bad.push([g.name, id, f && f.kind, A.mode()]); if (open) A.esc(); else LRFApp.select(null); }
    A.whole(); }
  return bad.slice(0, 5); }"""
# every name on the page: none over another garden's beds or another name, and no two gardens called the same
NAMED = """() => { const v = LRFMapPage.view(), bad = [], at = v.host.getBoundingClientRect(), hit = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1;
  const names = [...v.names.values()].filter(n => n.text && n.seen !== false).map(n => { const r = n.el.getBoundingClientRect(); return { text: n.text, box: [r.left, r.top + 2, r.right, r.bottom - 2] }; });
  names.forEach((n, i) => { for (const g of v.lay.gardens) { const q = v.screen(g.sheet); if (hit(n.box, [q[0] + at.left, q[1] + at.top, q[0] + q[2] + at.left, q[1] + q[3] + at.top])) bad.push(n.text + ' over the beds of ' + g.name); }
    for (const m of names.slice(i + 1)) { if (m.text === n.text) bad.push('two are called ' + n.text); if (hit(n.box, m.box)) bad.push(n.text + ' over ' + m.text); } });
  return bad; }"""
# gardens whose names begin alike: with less room each still says what tells it from the others
SAYS = """() => { const names = ['Glass GH Garden (East) - Shade', 'Glass GH Front', 'Glass GH Garden South', 'Production House A', 'Production House B', 'Front Field South', 'Hoop (Lower) Left', 'Hoop (Lower) Right'], lay = LRFMapLay.whole(names.map((name, i) => ({ id: 'g' + i, name, beds: [], sheet: [i * 9, 0, 5, 5] })));
  return lay.gardens.map(g => lay.says(g)[lay.says(g).length - 1]); }"""
# one finger draws the farm: up as far as it goes on, and never off the side of the screen
DRAWN = """async ([dx, dy]) => { const v = LRFMapPage.view(), el = v.host, w = ms => new Promise(r => setTimeout(r, ms)), to = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, clientX: x, clientY: y, buttons: 1 }));
  const kept = el.setPointerCapture; el.setPointerCapture = () => {}; to('pointerdown', 200, 400); for (let i = 1; i <= 12; i++) { to('pointermove', 200 + dx * i / 12, 400 + dy * i / 12); await w(16); } await w(120); to('pointerup', 200 + dx, 400 + dy); el.setPointerCapture = kept;
  for (let i = 0; i < 100 && v.mode; i++) await w(50); const q = v.screen(v.lay.box); return [Math.round(q[0]), Math.round(q[0] + q[2]), Math.round(q[1])]; }"""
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
        at, sheet = f"{width} wide: ", page.locator(".np-doing")
        bad = page.evaluate(FARM); check(at + "the whole farm stands between the sides of the screen, no garden over another", not bad and page.evaluate("document.documentElement.scrollWidth <= innerWidth"), bad)
        bad = page.evaluate(NAMED); check(at + "a garden's name lies on no other garden and no other name, and is its own", not bad, bad)
        said = page.evaluate(SAYS); check(at + "gardens whose names begin alike are told apart by a short name", said == ["East", "Glass Front", "South", "House A", "House B", "Front South", "Left", "Right"], said)
        was = page.evaluate("(() => { const v = LRFMapPage.view(), q = v.screen(v.lay.box); return [Math.round(q[0]), Math.round(q[0] + q[2])]; })()"); drawn = page.evaluate(DRAWN, [-150, -60]); check(at + "a finger can't draw the farm off the side of the screen", drawn[:2] == was, [was, drawn])
        under = page.evaluate("[document.querySelector('#mapPage').hasAttribute('data-under'), (v => v.screen(v.lay.box)[1] - 24 < v.phone.top)(LRFMapPage.view())]"); check(at + "the head has ground of its own once a garden is under it", under[0] == under[1], under); page.evaluate("LRFMapPage.view().stand(LRFMapPage.view().home())")
        small = page.evaluate("['text', 'number', 'date', 'search'].map(type => { const i = document.createElement('input'); i.type = type; document.body.append(i); const s = parseFloat(getComputedStyle(i).fontSize); i.remove(); return s; }).filter(s => s < 16)"); check(at + "a box has letters an iPhone doesn't enlarge the page for", not small, small)
        bad = page.evaluate(SCATTERED); check(at + "however the gardens were set down by hand, none lies on another", not bad, bad[:5])
        bad = page.evaluate(PRESSED, 200); check(at + "every garden fills the screen under the keys at the top, and every bed, tower and crate in it answers a press", not bad, bad)

        # towers that say the same share their words, and each is still pressed as itself
        tower = page.evaluate("() => { const P = LRFMapPage; for (const g of P.lay().gardens.filter(g => g.kind === 'towers')) P.acts().goGarden(g.ids[0]); return [...document.querySelectorAll('.np-pocket [data-lies=towers]')].map(b => [...b.querySelectorAll('[data-piece]')].map(x => x.dataset.piece)).find(x => x.length > 1)?.at(-1) || ''; }")
        if tower:
            page.wait_for_timeout(500)
            page.locator(f'.np-pocket [data-piece="{tower}"]').click()
            check(at + "the last of several towers under one name opens, not the first", page.evaluate("id => { const A = LRFMapPage.acts(), f = A.face(); return A.mode() === 'crops' ? A.garden.now && !!document.querySelector(`.np-pocket [data-on] [data-piece=\"${id}\"]`) : !!f && f.bed === id; }", tower), tower)
            page.evaluate("LRFApp.select(null); LRFMapPage.acts().esc(); LRFMapPage.acts().whole()")
        else: check(at + "the farm has towers that share their words", False)

        def bed_of(id):
            # once its garden stands: a press sooner belongs to the press that opened the garden
            page.wait_for_function("id => { const now = LRFMapPage.acts().garden.now; return now && now.ok && now.garden.beds.some(b => b.id === id); }", arg=id)
            page.locator(f'.np-pocket [data-bed="{id}"]').click()

        # an open bed: its plus, a crop, Plant it, Undo
        bed = page.evaluate("() => { const P = LRFMapPage, d = 200; P.view().setDay(d); const g = P.lay().gardens.find(g => g.kind === 'beds' && g.beds.some(b => P.say().isOpen(b.id, d))), b = g.beds.find(b => P.say().isOpen(b.id, d)); P.acts().goGarden(g.ids[0]); return b.id; }")
        bed_of(bed)
        before = page.evaluate(PLACES, bed)
        crop = page.locator(".np-drawer:not([inert]) .np-map-row[data-crop]").first
        several = crop.get_attribute("aria-expanded") is not None
        crop.click()
        if several: page.locator(".np-drawer:not([inert]) .np-map-row[data-kind]").first.click()
        sheet.get_by_role("button", name="Plant it").click()
        page.wait_for_function("([id, n]) => LRFApp.state.engine.plantingsIn(id).length === n + 1", arg=[bed, len(before)])
        page.locator("#toast button", has_text="Undo").click()
        page.wait_for_function("([id, n]) => LRFApp.state.engine.plantingsIn(id).length === n", arg=[bed, len(before)])
        check(at + "a crop is planted from the plus of an open bed, and Undo takes it out", page.evaluate(PLACES, bed) == before)

        # a planting taken to the first bed offered, and back
        one = page.evaluate("""() => { const P = LRFMapPage, d = 200; for (const g of P.lay().gardens.filter(g => g.kind === 'beds')) for (const b of g.beds) { const on = P.say().cropsOn(b.id, d); if (on.length === 1 && !LRFApp.state.engine.plantingsIn(b.id).some(p => p.actuals && Object.keys(p.actuals).length)) { P.acts().goGarden(g.ids[0]); return b.id; } } }""")
        bed_of(one)
        was = page.evaluate(PLACES, one)
        page.locator(".np-drawer").get_by_role("button", name="Move to another bed").click()
        row = sheet.locator(".np-map-row", has_text="Free").first
        to = row.get_attribute("data-bed"); row.click()
        sheet.get_by_role("button", name="Move it").click()
        page.wait_for_function("([id, was]) => LRFApp.state.engine.plantingsIn(id).some(p => was.includes(p.id))", arg=[to, was])
        page.locator("#toast button", has_text="Undo").click()
        page.wait_for_function("([id, n]) => LRFApp.state.engine.plantingsIn(id).length === n", arg=[one, len(was)])
        check(at + "a planting is taken to a free bed from the list, and Undo brings it back", sorted(page.evaluate(PLACES, one)) == sorted(was))

        page.wait_for_function("() => { const A = LRFMapPage.acts(), now = A.garden.now; return !A.tool() && now && now.ok; }")   # the garden comes back once the move has ended
        for key, words in (("This week", "to"), ("Open", "Open ground")):
            page.evaluate("LRFMapPage.acts().whole()")
            page.locator(".np-map-three").get_by_role("button", name=key).click()
            said = sheet.locator("header b").inner_text(); sheet.get_by_role("button", name="Close").click()
            check(at + f"“{key}” comes up from the foot and goes again", words in said and page.evaluate("!LRFMapPage.acts().mode()"), said)
        page.evaluate("LRFMapPage.acts().week()")
        row = sheet.locator(".np-map-row", has_text="Plant").last
        want, name = row.get_attribute("data-bed"), row.locator("b").inner_text()
        row.click()
        page.wait_for_function("id => { const f = LRFMapPage.acts().face(); return f && f.bed === id; }", arg=want)
        check(at + "a line of This week for a crop still to go in opens that crop's card", name in page.locator(".np-drawer").inner_text(), [want, name])
        page.evaluate("LRFMapPage.acts().whole()")
        kept = page.evaluate("() => { document.querySelector('#mapPage .np-farm-map').focus(); return JSON.stringify(LRFApp.state.plan.gardens); }")
        page.keyboard.press("a")
        check(at + "the farm is not arranged on a phone, where it is folded", page.evaluate("LRFMapPage.acts().mode() !== 'arrange'") and page.evaluate("JSON.stringify(LRFApp.state.plan.gardens)") == kept)
        check(at + "no error", not errors, errors[:3])
        page.context.close()
    browser.close()
failed = [r for r in results if not r["ok"]]
print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": [r["name"] for r in failed], "details": failed}, ensure_ascii=False, default=str))
sys.stdout.flush(); os._exit(1 if failed else 0)
