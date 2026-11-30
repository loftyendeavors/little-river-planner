"""The polish release (0.98) in a real browser, measured in the planner's own typefaces.

  python3 -I polish_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]       env: STOP_AT_FAIL=1

The look: the tables in the text typeface with figures that line up, a Timeline bar's name on a plate, one edge and one top for
every page's title, the one control for saving, the farm's name in the header, the planner's own hint for a control's title, and
rows that read as text at rest. What the walk of Nov 29 left: a run that says which sowing found no bed, sowing days already
past said as such, Successions opening on no crop, typed dates taken as typed, and no request for a file the site does not have.
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
STOP = os.environ.get("STOP_AT_FAIL") == "1"
REPO = Path(__file__).resolve().parent.parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors, asked = [], [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok:
        failed.append(name)
        if STOP: finish()
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)

def fake(y, m, d):   # the page's clock: a day of the plan's year, ten in the morning
    return f"(() => {{ const R = Date, off = new R({y}, {m}, {d}, 10).getTime() - R.now(); class D extends R {{ constructor(...a) {{ if (a.length) super(...a); else super(R.now() + off); }} static now() {{ return R.now() + off; }} }} window.Date = D; }})();"
# The app folder asks the network for its typefaces: they are given here from the repository's own files, the ones the built site
# serves, so that everything measured in pixels is measured in them wherever this runs (as in water_feed_check.py).
SHEET = (REPO / "css/fonts.css").read_text().replace("url(../fonts/", "url(https://fonts.gstatic.com/own/")
def own_faces(page):
    page.route("https://fonts.googleapis.com/**", lambda route: route.fulfill(status=200, content_type="text/css", body=SHEET))
    page.route("https://fonts.gstatic.com/own/*", lambda route: route.fulfill(status=200, content_type="font/woff2",
               headers={"access-control-allow-origin": "*"}, body=(REPO / "fonts" / route.request.url.rsplit("/", 1)[1]).read_bytes()))

PRE = "const A = LRFApp, S = A.state, $ = id => document.getElementById(id), vis = e => !!e && !!(e.offsetWidth || e.offsetHeight) && e.getClientRects().length > 0;"
def run(pw):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    def open_page(width, height, day=(2027, 4, 5), water=False):
        ctx = browser.new_context(viewport={"width": width, "height": height})
        page = ctx.new_page(); own_faces(page); page.add_init_script(fake(*day))
        if water: page.add_init_script("localStorage.setItem('lrf.water', '1')")
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: asked.append(r.url))
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(900)
        if backup and page.evaluate("LRFApp.isSample()"):
            page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
            if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000)
        page.wait_for_function("/^Saved/.test(document.getElementById('saveState').textContent)", timeout=60000)
        page.evaluate("document.fonts.ready"); page.wait_for_timeout(600)
        return page
    # ══ 13. the built site asks for no file it does not have (first, on a page of its own: it needs no plan to be opened) ══
    ctx0 = browser.new_context(viewport={"width": 1280, "height": 720}); p0 = ctx0.new_page(); own_faces(p0)
    p0.on("request", lambda r: asked.append(r.url))
    p0.goto(url); p0.wait_for_function("window.LRFApp && LRFApp.state.ready"); p0.wait_for_timeout(1200); ctx0.close()
    site = (target / "manifest.webmanifest").exists() and 'rel="manifest"' in (target / "index.html").read_text()
    infos = [u for u in asked if u.endswith("/data/plan-info.json")]
    check("13. the built site asks for no plan of its own (data/plan-info.json); the app folder, which carries one, still does", (not infos) if site else bool(infos), {"site": site, "asked": len(infos)})

    page = open_page(1280, 720)
    js = lambda body, arg=None: page.evaluate("(arg) => { " + PRE + " " + body + " }", arg)
    view = lambda v: (js(f"A.setView('{v}'); return 1;"), page.wait_for_timeout(700))

    faces = js("return [...document.fonts].map(f => f.family.replace(/\"/g, '') + ' ' + f.status).sort();")
    check("the page is measured in the planner's own typefaces", len(faces) == 3 and all(f.endswith(" loaded") for f in faces), faces)

    # ══ 1. the tables in the text typeface, with figures in columns ══
    FACE = """const el = arg.sel ? document.querySelector(arg.sel) : null; if (!vis(el)) return { missing: arg.sel };
      const cs = getComputedStyle(el), probe = s => { const x = document.createElement('span'); x.style.cssText = 'position:absolute;white-space:pre;visibility:hidden'; x.style.font = cs.font; x.style.fontVariantNumeric = cs.fontVariantNumeric; x.textContent = s; document.body.append(x); const w = x.getBoundingClientRect().width; x.remove(); return w; };
      return { family: cs.fontFamily, numeric: cs.fontVariantNumeric, ones: probe('1111'), zeros: probe('0000') };"""
    def face_ok(f): return "missing" not in f and f["family"].startswith('"Instrument Sans"') and "tabular-nums" in f["numeric"] and abs(f["ones"] - f["zeros"]) < 0.01
    view("harvest")
    fc = [js(FACE, {"sel": s}) for s in ("#hvWrap td.hv-c", "#hvWrap .hv-total", "#hvWrap thead th")]
    check("1. the Forecast table is in the text typeface, with tabular figures (1111 and 0000 as wide)", all(face_ok(f) for f in fc), fc)
    rows = js("return [...document.querySelectorAll('#hvWrap tbody tr')].filter(r => r.querySelector('.hv-crop') && vis(r)).map(r => Math.round(r.getBoundingClientRect().height * 10) / 10);")
    check("1. the Forecast table keeps its density, every crop's row 30 high, as before", len(rows) > 20 and set(rows) == {30}, sorted(set(rows)))
    view("timeline")
    tf = [js(FACE, {"sel": s}) for s in ("#timelineView .tl-label small", "#timelineView .tl-month")]
    check("1. the Timeline's lengths and months are in the text typeface, with tabular figures", all(face_ok(f) for f in tf), tf)
    view("assume")
    af = [js(FACE, {"sel": s}) for s in ("#asTable .as-cell input", "#asTable th")]
    check("1. the Assumptions list is in the text typeface, with tabular figures", all(face_ok(f) for f in af), af)
    arows = js("return [...document.querySelectorAll('#asTable tbody tr')].filter(r => vis(r) && r.querySelector('.as-cell input')).map(r => Math.round(r.getBoundingClientRect().height * 10) / 10);")
    check("1. and the Assumptions list keeps its rows, a crop's row with figures is 36 high, or 54 with a second line, as before", arows.count(36) > 20 and set(arows) <= {36, 54}, sorted(set(arows)))

    # ══ 2. a Timeline bar's name on a light plate ══
    view("timeline")
    plate = js("""const bars = [...document.querySelectorAll('#timelineView .tl-bar')].filter(b => vis(b) && b.querySelector('.tl-name').textContent.trim()).slice(0, 60);
      const rgb = c => { const m = c.match(/[\\d.]+/g).map(Number); return c.startsWith('color(srgb') ? m.slice(0, 3).map(x => x * 255) : m.slice(0, 3); };
      const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const out = bars.map(b => { const n = b.querySelector('.tl-name'), cs = getComputedStyle(n), br = b.getBoundingClientRect(), nr = n.getBoundingClientRect();
        return { bg: cs.backgroundColor, above: Math.round((nr.top - br.top) * 10) / 10, below: Math.round((br.bottom - nr.bottom) * 10) / 10, ratio: cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? 0 : ratio(cs.color, cs.backgroundColor) }; });
      // every colour a crop can be drawn in (the families and the colour groups of the library), on a bar made for the purpose
      const L = LRFLibrary, hues = [...new Set([...Object.values(L.familyColors || {}), ...((L.colorGroups || {}).groups || []).map(g => g.color)])];
      const host = document.querySelector('#timelineView .tl-bar').parentElement, every = hues.map(hue => { const b = document.createElement('div'); b.className = 'tl-bar'; b.style.setProperty('--crop', hue); const n = document.createElement('span'); n.className = 'tl-name'; n.textContent = 'Name'; b.append(n); host.append(b); const cs = getComputedStyle(n), r = ratio(cs.color, cs.backgroundColor); b.remove(); return [hue, Math.round(r * 100) / 100]; });
      return { bars: out.length, worst: Math.min(...out.map(x => x.ratio)), edges: [...new Set(out.map(x => x.above + '/' + x.below))], every, hues: hues.length };""")
    check("2. a bar's name stands on a plate, with the bar showing 2 px above and below it", plate["bars"] > 20 and plate["edges"] == ["2/2"], plate)
    check("2. the name reads at 4.5:1 or more on its plate, on the farm's bars and in every crop colour", plate["worst"] >= 4.5 and plate["hues"] >= 20 and all(r >= 4.5 for _, r in plate["every"]), plate)

    # ══ 3. one edge and one top for every page's title ══
    TITLE = """const v = document.querySelector('.view-' + arg); const t = [...v.querySelectorAll('h2')].filter(vis).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
      if (!t) return null; const r = t.getBoundingClientRect(); return { left: Math.round(r.left * 10) / 10, top: Math.round(r.top * 10) / 10 };"""
    edges = {}
    for width, height in ((1280, 720), (1707, 960), (3440, 1440)):
        page.set_viewport_size({"width": width, "height": height}); page.wait_for_timeout(300)
        at = {}
        for v in ("succession", "harvest", "sow", "trays", "seeds", "assume"):
            view(v); at[v] = js(TITLE, v)
        view("trays"); js("LRFTraysView.setTab('supplies'); return 1;"); page.wait_for_timeout(400); at["supplies"] = js(TITLE, "trays"); js("LRFTraysView.setTab('room'); return 1;")
        edges[width] = at
        want = max(24, (width - 1480) / 2 + 24)
        check(f"3. at {width} wide every page's title starts at one edge, {want:g} px, and its top at one height", all(x and abs(x["left"] - want) <= 1 and 75.5 <= x["top"] <= 78.5 for x in at.values()), at)
    page.set_viewport_size({"width": 1280, "height": 720}); page.wait_for_timeout(300)

    # ══ 4. the one control for saving ══
    view("map")
    rest = js("""const s = $('saveState'), b = $('dataBtn'), r1 = s.getBoundingClientRect(), r2 = b.getBoundingClientRect();
      return { shown: s.innerText.trim(), text: s.textContent, state: s.dataset.state, backup: [...document.querySelectorAll('header.top button')].filter(vis).map(x => x.textContent.trim()).filter(t => t === 'Backup').length, joined: Math.abs(r2.left - r1.right) < 1 && Math.abs(r1.top - r2.top) < 1 };""")
    check("4. at rest the header's one control says Saved, with ▾ beside it, and there is no Backup button as well", rest["shown"] == "Saved" and rest["text"].startswith("Saved") and rest["state"] == "saved" and rest["backup"] == 0 and rest["joined"], rest)
    page.click("#saveState"); page.wait_for_timeout(200)
    menu = js("return { open: !$('dataMenu').hidden, said: ($('saveSaid') || {}).innerText || '', items: ['saveNowBtn', 'syncBtn', 'snapBtn', 'exportBtn', 'importBtn', 'photosBtn'].every(id => vis($(id))) };")
    check("4. pressed, it opens what Backup opened, and says the whole status first, where the plan is kept", menu["open"] and menu["items"] and menu["said"].startswith("Saved on this device") and "browser" in menu["said"], menu)
    page.keyboard.press("Escape"); page.mouse.click(640, 600); page.wait_for_timeout(200)
    page.click("#dataBtn"); page.wait_for_timeout(200)
    check("4. ▾ opens the same menu", js("return !$('dataMenu').hidden;"))
    page.mouse.click(640, 600); page.wait_for_timeout(200)
    # a save that fails: the browser refuses to store the plan
    js("""const set = Storage.prototype.setItem; window.__set = set; Storage.prototype.setItem = function (k, v) { if (/^lrf-next:plan/.test(k)) throw new Error('QuotaExceededError'); return set.call(this, k, v); };
      A.setOwn('crates', 'bench', 'A failing save'); return 1;""")
    page.wait_for_function("document.getElementById('saveState').dataset.state === 'error'", timeout=15000)
    bad = js("""const s = $('saveState'), cs = getComputedStyle(s), dot = getComputedStyle(s, '::before').backgroundColor, bad = getComputedStyle(document.documentElement).getPropertyValue('--bad').trim();
      const probe = document.createElement('i'); probe.style.color = bad; document.body.append(probe); const red = getComputedStyle(probe).color; probe.remove();
      return { shown: s.innerText.trim(), text: s.textContent, color: cs.color, dot, red, hiddenPart: [...s.querySelectorAll('*')].filter(x => !vis(x)).length };""")
    check("4. a failure is said in full in the header, in red with its red dot, as before the two were one", bad["shown"] == "Save failed · click to retry" and bad["text"] == bad["shown"] and bad["color"] == bad["red"] and bad["dot"] == bad["red"] and bad["hiddenPart"] == 0, bad)
    page.click("#dataBtn"); page.wait_for_timeout(200)
    act = js("const b = document.querySelector('#saveSaid [data-hook=\"save-act\"]'); return { said: $('saveSaid').innerText, act: b ? b.textContent : null };")
    check("4. the menu says it first, with Retry", act["said"].startswith("Save failed") and act["act"] == "Retry", act)
    js("Storage.prototype.setItem = window.__set; return 1;")
    if page.locator("#saveSaid [data-hook='save-act']").count(): page.click("#saveSaid [data-hook='save-act']")
    else: js("A.retrySave(); return 1;")   # a fault should fail its own line, not stop the check here
    page.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'", timeout=15000)
    check("4. Retry saves, and the control says Saved again", js("return $('saveState').innerText.trim();") == "Saved")
    js("A.undo(); return 1;"); page.wait_for_timeout(400)

    # ══ 5. the farm's name in the header ══
    farm = js("return { shown: document.querySelector('.brand-name').textContent, farm: S.plan.settings.farm };")
    check("5. the header names the farm whose plan is open", bool(farm["farm"]) and farm["shown"] == farm["farm"], farm)
    page.close()

    # the header at a laptop's widths, with Water on (nine tabs) and Loose ends counted, as a grower's page stands
    page = open_page(1280, 800, water=True)
    js = lambda body, arg=None: page.evaluate("(arg) => { " + PRE + " " + body + " }", arg)
    page.wait_for_function("!document.getElementById('settleBadge').hidden")
    FIT = """const nav = document.querySelector('nav.views'), nb = nav.getBoundingClientRect(), tabs = [...nav.querySelectorAll('button')].filter(vis), last = tabs[tabs.length - 1].getBoundingClientRect();
      const acts = [...document.querySelector('.top-actions').children].filter(vis).map(e => e.getBoundingClientRect()), brand = document.querySelector('.brand').getBoundingClientRect();
      return { tabs: tabs.length, fits: nav.scrollWidth <= nav.clientWidth && last.right <= nb.right + 1 && brand.right <= nb.left, spare: Math.round(Math.min(...acts.map(r => r.left)) - nb.right),
        long: getComputedStyle(document.querySelector('.brand-sub')).fontSize !== '0px', size: getComputedStyle(tabs[0]).fontSize, high: Math.round(document.querySelector('header.top').getBoundingClientRect().height) };"""
    fits = {}
    for width in (1280, 1366, 1401, 1440, 1441, 1536, 1600, 1681, 1707, 1761):
        page.set_viewport_size({"width": width, "height": 800}); page.wait_for_timeout(250); fits[width] = js(FIT)
    check("5. with Water on the nine tabs fit at every laptop's width, in their full size, the header one height", all(f["tabs"] == 9 and f["fits"] and f["spare"] >= 8 and f["size"] == "15px" and f["high"] == 52 for f in fits.values()), fits)
    check("5. the brand keeps its long form from 1441 wide, its short form to 1440", all(f["long"] == (w > 1440) for w, f in fits.items()), {w: f["long"] for w, f in fits.items()})
    js("const s = $('saveState'); s.textContent = 'Not saving · stored plan unreadable'; s.dataset.state = 'error'; return 1;")
    worst = {}
    for width in (1366, 1441, 1536, 1600, 1681, 1707):
        page.set_viewport_size({"width": width, "height": 800}); page.wait_for_timeout(250); worst[width] = js(FIT)
    check("5. a failure said in full still leaves the tabs in sight, the brand taking its short form to 1680 again", all(f["fits"] for f in worst.values()) and not worst[1600]["long"] and worst[1681]["long"], worst)
    page.close()

    # ══ 7. a control's title, said by the planner's own hint ══
    page = open_page(1280, 720)
    js = lambda body, arg=None: page.evaluate("(arg) => { " + PRE + " " + body + " }", arg)
    view = lambda v: (js(f"A.setView('{v}'); return 1;"), page.wait_for_timeout(700))
    SAME = """const norm = s => (s || '').replace(/[…\\s.:]+/g, ' ').trim().toLowerCase();
      return [...document.querySelectorAll('#mapView [title], #timelineView [title], #harvestView [title], #assumeView [title]')].filter(vis).filter(e => { const t = norm(e.title), l = norm(e.getAttribute('aria-label') || e.innerText); return t && t === l; }).map(e => e.title).slice(0, 8);"""
    hovers = {}
    for v, sel in (("map", "#mapView .map-tools [title]"), ("timeline", "#timelineView .tl-toolbar [title], #timelineView [title]:not(.tl-bar):not(.tl-bar *)"), ("harvest", "#hvWrap td.hv-c[title]"), ("assume", "#assumeView [title]")):
        view(v)
        same = js(SAME)
        el = page.locator(sel).filter(visible=True).first
        if not el.count(): hovers[v] = {"missing": sel}; continue
        want = el.get_attribute("title"); box = el.bounding_box()
        page.mouse.move(round(box["x"] + min(6, box["width"] / 2)), round(box["y"] + box["height"] / 2)); page.wait_for_timeout(450)
        on = js("const t = document.querySelector('[data-hook=\"tip\"]'); return { text: t ? t.textContent : null, native: document.querySelectorAll('#mapView [title], #timelineView [title], #harvestView [title], #assumeView [title]').length };")
        page.mouse.move(2, 715); page.wait_for_timeout(150)
        hovers[v] = {"want": want, "said": on["text"], "back": el.get_attribute("title") == want, "gone": js("return !document.querySelector('[data-hook=\"tip\"]');"), "same": same}
    check("7. on the Map, Timeline, Forecast and Assumptions a control's title is said by the planner's hint, and put back after", all(x.get("said") == x.get("want") and x.get("back") and x.get("gone") for x in hovers.values()), hovers)
    check("7. no title there only repeats its own label", all(not x.get("same") for x in hovers.values()), {v: x.get("same") for v, x in hovers.items()})
    view("harvest")
    page.locator("#hvWrap button[title]").filter(visible=True).first.focus(); page.keyboard.press("Shift+Tab"); page.keyboard.press("Tab"); page.wait_for_timeout(100)
    focused = js("const t = document.querySelector('[data-hook=\"tip\"]'), a = document.activeElement; return { tip: t ? t.textContent : null, on: a && (a.lrfTip || a.title) };")
    check("7. the keyboard's focus brings the hint at once", bool(focused["tip"]) and focused["tip"] == focused["on"], focused)

    # ══ 8. a row reads as text at rest ══
    view("seeds"); page.mouse.move(2, 715)
    row = page.locator("#sdBody .sd-var").filter(has=page.locator(".sd-from select")).first
    LOOK = "e => ({ arrow: getComputedStyle(e).backgroundImage !== 'none', native: getComputedStyle(e).appearance !== 'none', w: Math.round(e.getBoundingClientRect().width * 10) / 10, room: parseFloat(getComputedStyle(e).paddingRight) >= 20 })"
    at_rest = row.locator(".sd-from select").evaluate(LOOK)
    row.hover(position={"x": 60, "y": 10}); page.wait_for_timeout(150)
    under = row.locator(".sd-from select").evaluate(LOOK)
    view("assume"); page.mouse.move(2, 715)
    sel = page.locator("#asTable .as-from").first
    as_rest = sel.evaluate(LOOK); sel.hover(); page.wait_for_timeout(150); as_under = sel.evaluate(LOOK); page.mouse.move(2, 715)
    check("8. Seeds and Assumptions draw a box's arrow only on the row under the pointer or in focus, in a room kept for it, so the box is as wide either way",
          not at_rest["arrow"] and not at_rest["native"] and under["arrow"] and under["w"] == at_rest["w"] and not as_rest["arrow"] and not as_rest["native"] and as_under["arrow"] and as_under["w"] == as_rest["w"] and all(x["room"] for x in (at_rest, under, as_rest, as_under)), [at_rest, under, as_rest, as_under])

    # ══ 11. Successions opens on no crop, and asks for one ══
    js("LRFSuccessions.state.UI.planning = true; LRFSuccessions.state.D.fresh = true; A.setView('succession'); return 1;"); page.wait_for_timeout(800)
    first = js("const q = k => document.querySelectorAll('[data-hook=\"' + k + '\"]'); return { ask: q('succ-ask').length, cards: q('succ-card').length, crop: (document.querySelector('[data-hook=\"succ-crop\"]') || {}).value, D: LRFSuccessions.state.D.cropId };")
    check("11. opened from its tab, Successions asks for the crop and plans nothing yet", first["ask"] == 1 and first["cards"] == 0 and first["crop"] == "" and first["D"] == "", first)
    # a crop planted in a garden of one kind, and another the plan grows elsewhere that could go there too: the second does not keep it
    pair = js("""const L = LRFSuccession, eng = A.state.engine, SU = LRFSuccessions, all = eng.crops().filter(c => SU.plans(eng, c));
      const gs = c => L.runGardens(eng, c).filter(g => c.material !== 'bulb' || g.kind === 'containers');
      for (const a of all) for (const ga of gs(a).filter(g => g.planted)) for (const b of all) { if (b === a) continue; const gb = gs(b), there = gb.find(g => g.garden.id === ga.garden.id && g.kind === ga.kind);
        if (there && !there.planted && gb.some(g => g.planted) && ga.kind !== 'bed') return { a: a.id, b: b.id, garden: ga.garden.id, kind: ga.kind }; }
      return null;""")
    check("11. a subject: a crop planted in a garden that another crop, grown elsewhere, could also go in", bool(pair), pair)
    if pair:
        page.select_option('[data-hook="succ-crop"]', pair["a"]); page.wait_for_timeout(700)
        sel = js("const g = $('suGarden'), i = [...g.options].findIndex(o => o.value === arg.garden || o.value === arg.garden + '/' + arg.kind); if (i >= 0 && g.selectedIndex !== i) { g.selectedIndex = i; g.dispatchEvent(new Event('change')); } return { D: LRFSuccessions.state.D.gardenId, cards: document.querySelectorAll('[data-hook=\"succ-card\"]').length };", pair); page.wait_for_timeout(600)
        page.select_option('[data-hook="succ-crop"]', pair["b"]); page.wait_for_timeout(700)
        after = js("const D = LRFSuccessions.state.D, eng = A.state.engine, g = LRFSuccession.runGardens(eng, eng.crop(D.cropId)).find(x => x.garden.id === D.gardenId && x.kind === D.kind); return { crop: D.cropId, garden: D.gardenId, planted: !!(g && g.planted) };")
        check("11. a crop chosen, the run is drafted; another crop chosen does not keep a garden it is not grown in, it takes its own", sel["cards"] == 3 and sel["D"] == pair["garden"] and after["crop"] == pair["b"] and after["garden"] != pair["garden"] and after["planted"], [sel, after, pair])
    else: check("11. a crop chosen, the run is drafted; another crop chosen does not keep a garden it is not grown in, it takes its own", False, "no subject")

    # ══ 10. a sowing day already past the planning day is said ══
    past = js("""const SU = LRFSuccessions, eng = A.state.engine, day = LRFEngine.d2s(A.state.date);
      for (const c of eng.crops().filter(c => SU.plans(eng, c) && c.method === 'TP')) { SU.open({ cropId: c.id, by: 'beds' }); const rows = [...document.querySelectorAll('[data-hook="succ-row"]')];
        const sows = rows.map(r => r.querySelector('[data-hook="succ-sow"]')), flagged = sows.filter(x => x.dataset.past === 'true');
        if (flagged.length) return { crop: c.id, day, n: rows.length, flagged: flagged.length, words: flagged.map(x => x.textContent + ' ' + getComputedStyle(x, '::after').content), said: (document.querySelector('[data-hook="succ-past-said"]') || {}).textContent || '' }; }
      return null;""")
    check("10. a subject: a run drafted on the planning day with a sowing day already past", bool(past), past)
    if past:
        truth = js("const D = LRFSuccessions.state.D, r = LRFSuccession.planRun(A.state.engine, { cropId: D.cropId, kind: D.kind, sourceId: D.sourceId || undefined, varietyId: D.varietyId || undefined, by: D.by, every: +D.every, want: +D.want, margin: +D.margin, datesFor: D.datesFor, from: D.from, to: D.to, reach: 'spacing', wholeBeds: true, gardenIds: [D.gardenId], bedIds: [], then: D.then, drop: D.drop }); return r.sowings.filter(x => x.sow < A.state.date).length;")
        check("10. each sowing due before the planning day says past on its row, and one line says they have passed", past["flagged"] == truth and all(w.endswith('"past"') for w in past["words"]) and "before the planning day" in past["said"] and "passed" in past["said"], [past, truth])
    else: check("10. each sowing due before the planning day says past on its row, and one line says they have passed", False, "no subject")

    # ══ 9. a kept run says which number is missing ══
    kept = js("""const SU = LRFSuccessions, eng = A.state.engine;
      for (const c of eng.crops().filter(c => SU.plans(eng, c))) { SU.open({ cropId: c.id, by: 'beds' }); const rows = document.querySelectorAll('[data-hook="succ-row"]'); if (rows.length >= 3 && !document.querySelector('[data-hook="succ-unplaced"]')) return { crop: c.id, n: rows.length }; }
      return null;""")
    check("9. a subject: a run of three sowings or more, every one placed", bool(kept), kept)
    if kept:
        page.locator('[data-hook="succ-drop"]').nth(1).click(); page.wait_for_timeout(600)
        page.click('[data-hook="succ-add"]'); page.wait_for_timeout(900)
        gap = js("const rows = [...document.querySelectorAll('[data-hook=\"succ-kept-row\"], [data-hook=\"succ-kept-gap\"]')]; return rows.map(r => (r.dataset.hook === 'succ-kept-gap' ? 'gap ' : '') + r.dataset.n);")
        said = js("return (document.querySelector('[data-hook=\"succ-kept-gap\"]') || {}).textContent || '';")
        check("9. a kept run with a number missing says it, in its place among the rows", gap[:3] == ["1", "gap 2", "3"] and said.startswith("2 · not in the plan"), [gap, said])
        js("A.undo(); return 1;"); page.wait_for_timeout(500)
    else: check("9. a kept run with a number missing says it, in its place among the rows", False, "no subject")
    order = js("""const SU = LRFSuccessions, eng = A.state.engine;
      for (const c of eng.crops().filter(c => SU.plans(eng, c))) { SU.open({ cropId: c.id }); const ns = [...document.querySelectorAll('[data-hook="succ-row"], [data-hook="succ-unplaced"]')].map(r => +r.dataset.n), un = document.querySelectorAll('[data-hook="succ-unplaced"]').length;
        if (un && ns.length > un && Math.min(...[...document.querySelectorAll('[data-hook="succ-unplaced"]')].map(r => +r.dataset.n)) < Math.max(...[...document.querySelectorAll('[data-hook="succ-row"]')].map(r => +r.dataset.n))) return { crop: c.id, ns }; }
      return null;""")
    check("9. in a draft a sowing with no bed is said in its place among the rows, by its number", bool(order) and order["ns"] == sorted(order["ns"]), order)
    page.close()

with sync_playwright() as pw:
    try: run(pw)
    except Exception as e: errors.append(repr(e)[:400]); check("the check ran to its end", False, repr(e)[:400])
finish()
