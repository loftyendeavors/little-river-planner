"""The polish release (0.99) in a real browser, measured in the planner's own typefaces.

  python3 -I polish_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]       env: STOP_AT_FAIL=1

The look: the tables in the text typeface with figures that line up, a Timeline bar's name on a plate, one edge and one top for
every page's title, the one control for saving, the farm's name in the header, the planner's own hint for a control's title, and
rows that read as text at rest. What the walk of Nov 29 left: a run that says which sowing found no bed, sowing days already
past said as such, Successions opening on no crop, typed dates taken as typed, and no request for a file the site does not have.
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plan_store
from pages import bar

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
class _StopEarly(Exception):
    pass
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok:
        failed.append(name)
        if STOP: raise _StopEarly()
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); sys.exit(1 if failed else 0)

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
def run(browser, open_pages, close_page):
    def open_page(width, height, day=(2027, 4, 5)):
        ctx = browser.new_context(viewport={"width": width, "height": height})
        page = ctx.new_page(); open_pages.append(page); own_faces(page); page.add_init_script(fake(*day))
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: asked.append(r.url))
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(900)
        if backup and page.evaluate("LRFApp.isSample()"):
            page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
            if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000)
        page.wait_for_function("/^Saved/.test(document.getElementById('saveState').textContent)", timeout=60000)
        # Bound document.fonts.ready with wait_for_function instead of an unbounded page.evaluate() promise.
        page.evaluate("() => { window.__lrfFontsReady = false; document.fonts.ready.then(() => { window.__lrfFontsReady = true; }); }")
        page.wait_for_function("window.__lrfFontsReady === true", timeout=30000); page.wait_for_timeout(600)
        return page
    # ══ 13. the built site asks for no file it does not have (first, on a page of its own: it needs no plan to be opened) ══
    ctx0 = browser.new_context(viewport={"width": 1280, "height": 720}); p0 = ctx0.new_page(); open_pages.append(p0); own_faces(p0)
    p0.on("request", lambda r: asked.append(r.url))
    p0.goto(url); p0.wait_for_function("window.LRFApp && LRFApp.state.ready"); p0.wait_for_timeout(1200); close_page(p0)
    site = (target / "manifest.webmanifest").exists() and 'rel="manifest"' in (target / "index.html").read_text()
    infos = [u for u in asked if u.endswith("/data/plan-info.json")]
    check("13. the built site asks for no plan of its own (data/plan-info.json); the app folder, which carries one, still does", (not infos) if site else bool(infos), {"site": site, "asked": len(infos)})

    page = open_page(1280, 720)
    js = lambda body, arg=None: page.evaluate("(arg) => { " + PRE + " " + body + " }", arg)
    view = lambda v: (js(f"A.setView('{v}'); return 1;"), page.wait_for_timeout(700))

    faces = js("return [...document.fonts].map(f => f.family.replace(/\"/g, '') + ' ' + f.status).sort();")
    check("the page is measured in the planner's own typeface", "Instrument Sans loaded" in faces, faces)

    # ══ 1. the tables in the text typeface, with tabular figures in every column of figures ══
    EVERY = """const out = [];
      for (const sel of arg) { const els = [...document.querySelectorAll(sel)].filter(vis); if (!els.length) { out.push([sel, 'none found']); continue; }
        const bad = els.filter(e => { const cs = getComputedStyle(e); return !cs.fontFamily.startsWith('"Instrument Sans"') || !cs.fontVariantNumeric.includes('tabular-nums'); });
        if (bad.length) out.push([sel, bad.length + ' of ' + els.length, getComputedStyle(bad[0]).fontFamily.slice(0, 24), getComputedStyle(bad[0]).fontVariantNumeric]); }
      const one = document.querySelector(arg[0]), cs = one && getComputedStyle(one), probe = s => { const x = document.createElement('span'); x.style.cssText = 'position:absolute;white-space:pre;visibility:hidden'; x.style.font = cs.font; x.style.fontVariantNumeric = cs.fontVariantNumeric; x.textContent = s; document.body.append(x); const w = x.getBoundingClientRect().width; x.remove(); return w; };
      if (cs && Math.abs(probe('1111') - probe('0000')) > 0.01) out.push(['1111 and 0000 differ', probe('1111'), probe('0000')]);
      return out;"""
    view("harvest")
    fc = js(EVERY, ['[data-hook="fc-period"]', '#hvWrap .hv-total', '#hvWrap thead th', '#hvWrap tr.hv-sum td:not(.hv-name)', '#hvWrap tfoot td:not(.hv-name)'])
    check("1. the Forecast table is in the text typeface, with tabular figures in every column of figures (its weeks, totals, sums and foot)", fc == [], fc)
    rows = js("return [...document.querySelectorAll('[data-hook=\"fc-row\"]')].filter(vis).map(r => Math.round(r.getBoundingClientRect().height * 10) / 10);")
    check("1. the Forecast table keeps its density, every crop's row 30 high, as before", len(rows) > 20 and set(rows) == {30}, sorted(set(rows)))
    view("timeline")
    tf = js(EVERY, ['#timelineView .tl-label small', '#timelineView .tl-month', '#timelineView .tl-group-name small'])
    check("1. the Timeline's lengths, months and counts are in the text typeface, with tabular figures", tf == [], tf)
    view("assume")
    js("LRFCropView.open(LRFCropView.crops().list[0].id); return 1;"); page.wait_for_timeout(500)
    af = js(EVERY, ['#cdList .c-price', '#cdList .c-price .cd-f'])
    sf = js("""const els = [...document.querySelectorAll('#cdSheet input.cd-f:not(.cd-tn)')].filter(vis);
      if (!els.length) return ['none found'];
      const bad = els.filter(e => { const cs = getComputedStyle(e); return !cs.fontFamily.startsWith('"Instrument Sans"') || !cs.fontVariantNumeric.includes('proportional-nums') || cs.fontVariantNumeric.includes('tabular-nums'); });
      return bad.length ? [bad.length + ' of ' + els.length, getComputedStyle(bad[0]).fontFamily.slice(0, 24), getComputedStyle(bad[0]).fontVariantNumeric] : [];""")
    check("1. Crop data is in the text typeface, with tabular figures in every column of figures", af == [] and sf == [], [af, sf])
    arows = js("return [...document.querySelectorAll('#cdList .cd-r')].filter(vis).map(r => Math.round(r.getBoundingClientRect().height * 10) / 10);")
    check("1. and its list keeps one height to a crop", len(arows) > 8 and len(set(arows)) == 1, sorted(set(arows)))

    # ══ 2. a Timeline bar's name on a light plate ══
    view("timeline")
    plate = js("""const bars = [...document.querySelectorAll('#timelineView [data-hook="tl-planting"]')].filter(b => vis(b) && b.querySelector('.tl-name').textContent.trim()).slice(0, 60);
      const rgb = c => { const m = c.match(/[\\d.]+/g).map(Number); return c.startsWith('color(srgb') ? m.slice(0, 3).map(x => x * 255) : m.slice(0, 3); };
      const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const out = bars.map(b => { const n = b.querySelector('.tl-name'), cs = getComputedStyle(n), br = b.getBoundingClientRect(), nr = n.getBoundingClientRect();
        return { above: Math.round((nr.top - br.top) * 10) / 10, below: Math.round((br.bottom - nr.bottom) * 10) / 10, ratio: cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? 0 : ratio(cs.color, cs.backgroundColor) }; });
      // every colour a crop can be drawn in (the families and the colour groups of the library), on a bar made for the purpose
      const L = LRFLibrary, hues = [...new Set([...Object.values(L.familyColors || {}), ...((L.colorGroups || {}).groups || []).map(g => g.color)])], first = document.querySelector('#timelineView [data-hook="tl-planting"]');
      const every = !first ? [] : hues.map(hue => { const b = document.createElement('div'); b.className = 'tl-bar'; b.style.setProperty('--crop', hue); const n = document.createElement('span'); n.className = 'tl-name'; n.textContent = 'Name'; b.append(n); first.parentElement.append(b); const cs = getComputedStyle(n), r = ratio(cs.color, cs.backgroundColor); b.remove(); return [hue, Math.round(r * 100) / 100]; });
      return { bars: out.length, worst: out.length ? Math.min(...out.map(x => x.ratio)) : 0, edges: [...new Set(out.map(x => x.above + '/' + x.below))], every, hues: hues.length };""")
    check("2. a bar's name stands on a plate, with the bar showing 2 px above and below it", plate["bars"] > 20 and plate["edges"] == ["2/2"], plate)
    check("2. the name reads at 4.5:1 or more on its plate, on the farm's bars (some found) and in every crop colour", plate["bars"] > 0 and plate["worst"] >= 4.5 and plate["hues"] >= 20 and len(plate["every"]) == plate["hues"] and all(r >= 4.5 for _, r in plate["every"]), plate)

    # ══ 3. the pages that are read stand in one frame ══
    TITLE = """const v = document.querySelector('.view-' + arg); const t = [...v.querySelectorAll('h2')].filter(vis).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
      const w = v.querySelector('.as-wrap, .sd-main, #cdWrap'), wr = w && w.getBoundingClientRect(), r = t && t.getBoundingClientRect();
      return t ? { left: Math.round(r.left * 10) / 10, top: Math.round(r.top * 10) / 10, wrapLeft: Math.round(wr.left), wrapRight: Math.round(innerWidth - wr.right) } : null;"""
    js("document.querySelector('[data-view-btn=\"water\"]').hidden = false; return 1;")
    for width, height in ((1280, 720), (1707, 960), (3440, 1440)):
        page.set_viewport_size({"width": width, "height": height}); page.wait_for_timeout(300)
        at = {}
        for v in ("succession", "harvest", "trays", "assume", "sow", "water", "seeds"):
            view(v); at[v] = js(TITLE, v)
        view("trays"); js("LRFTraysView.setTab('supplies'); return 1;"); page.wait_for_timeout(400); at["supplies"] = js(TITLE, "trays"); js("LRFTraysView.setTab('week'); return 1;")
        # the look of Dec 11 (DESIGN.md, "One frame"): a page that is read has one width in one place, so its name does not move from
        # tab to tab; the sheets' names stand at one height, Tasks' and Water's (cards on the ground) at one of their own; Forecast and
        # Seeds may run wider, never narrower
        framed = {k: at[k] for k in ("succession", "trays", "supplies", "sow", "water")}
        edge = framed["succession"] and framed["succession"]["left"]
        check(f"3. at {width} wide the pages in the frame (Successions, Nursery and its supplies, Tasks, Water) put their name at one edge", all(x and abs(x["left"] - edge) <= 1 for x in framed.values()), framed)
        sheets, desk = [at[k] for k in ("succession", "trays", "supplies", "assume")], [at[k] for k in ("sow", "water")]
        check(f"3. at {width} wide the sheets' names stand at one height, and Tasks' and Water's at one of their own", all(x and abs(x["top"] - sheets[0]["top"]) <= 1 for x in sheets) and all(x and abs(x["top"] - desk[0]["top"]) <= 1 for x in desk), {"sheets": [x and x["top"] for x in sheets], "desk": [x and x["top"] for x in desk]})
        wide = {k: at[k] for k in ("harvest", "seeds", "assume")}
        check(f"3. at {width} wide Forecast, Seeds and Crop data run at least as wide as the frame", all(x and x["left"] <= edge + 1 for x in wide.values()), [wide, edge])
    js("document.querySelector('[data-view-btn=\"water\"]').hidden = true; return 1;")
    page.set_viewport_size({"width": 1280, "height": 720}); page.wait_for_timeout(300)

    # ══ 4. the one control for saving ══
    view("map")
    rest = js("""const s = $('saveState'), r = $('dataBtn').getBoundingClientRect();
      return { shown: vis(s), text: s.textContent, state: s.dataset.state, backup: [...document.querySelectorAll('header.np-bar button')].filter(vis).filter(x => x.textContent.trim() === 'Backup').length, open: [Math.round(r.width), Math.round(r.height)] };""")
    check("4. at rest on this device the bar says nothing about saving, and there is no Backup button as well", not rest["shown"] and rest["text"] == "Saved on this device" and rest["state"] == "saved" and rest["backup"] == 0, rest)
    check("4. the farm's name, which opens the Save menu, is a target of 32 by 32 or more", rest["open"][0] >= 32 and rest["open"][1] >= 32, rest["open"])
    page.click("#dataBtn"); page.wait_for_timeout(200)
    menu = js("return { open: !$('dataMenu').hidden, said: ($('saveSaid') || {}).innerText || '', items: ['saveNowBtn', 'syncBtn', 'snapBtn', 'exportBtn', 'importBtn', 'photosBtn'].every(id => vis($(id))) };")
    check("4. pressed, it opens what Backup opened, and says the whole status first, where the plan is kept", menu["open"] and menu["items"] and menu["said"].startswith("Saved on this device") and "browser" in menu["said"], menu)
    js("$('saveState').click(); return 1;"); page.wait_for_timeout(200)
    check("4. with the menu open, a press on the status leaves it open, as on main", js("return !$('dataMenu').hidden;"))
    page.click("#dataBtn"); page.wait_for_timeout(200)
    check("4. and the farm's name closes it", js("return $('dataMenu').hidden;"))
    page.mouse.click(640, 600); page.wait_for_timeout(200)
    # with a plan folder, a click on the status writes the file now, as it always did (the folder held as the page's own function gives it)
    folder = js("""const f0 = A.folder, s0 = A.saveNow; let n = 0; A.folder = () => ({ ...f0(), connected: true, conflict: null }); A.saveNow = () => { n++; };
      $('saveState').click(); const out = { saved: n, menu: !$('dataMenu').hidden }; A.folder = f0; A.saveNow = s0; $('dataMenu').hidden = true; return out;""")
    check("4. with a plan folder a click on the status saves now, as before, and opens no menu", folder == {"saved": 1, "menu": False}, folder)
    # the cloud: the bar is silent while it is in step; waiting and each trouble stand there in their own words
    CLOUD = """const s = A.sync(); if (!s) return { none: true }; const was = s.info; s.info = () => ({ ...was.call(s), configured: true, status: arg, savedAt: new Date().toISOString(), error: 'The cloud did not answer.' });
      A.setOwn('crates', 'bench', 'A cloud ' + arg); await new Promise(r => setTimeout(r, 1500)); const el = $('saveState'), out = { shown: vis(el), text: el.textContent, short: el.dataset.short, state: el.dataset.state };
      s.info = was; A.undo(); await new Promise(r => setTimeout(r, 900)); return out;"""
    said = {k: page.evaluate("async (arg) => { " + PRE + " " + CLOUD + " }", k) for k in ("waiting", "in-step", "conflict", "newer", "signin", "error")}
    words = {"waiting": "Saved here · cloud waiting", "conflict": "Cloud holds another plan · click", "newer": "Newer plan in the cloud · click", "signin": "Cloud needs the passphrase · click", "error": "Cloud sync failed · click"}
    check("4. the cloud waiting and each of its troubles are said in the bar in their own words, with a first part that can stand alone; in step, the bar is silent",
          all(said[k].get("shown") and said[k].get("text") == w for k, w in words.items()) and all(said[k]["text"].startswith(said[k]["short"]) for k in words if k != "waiting") and said["waiting"]["short"] == "Cloud waiting"
          and said["in-step"].get("shown") is False and said["in-step"].get("text", "").startswith("Saved · cloud "), said)
    # a save that fails: the browser refuses to store the plan
    page.evaluate(plan_store.refuse_js(quota=False))
    js("A.setOwn('crates', 'bench', 'A failing save'); return 1;")
    try: page.wait_for_function("document.getElementById('saveState').dataset.state === 'error'", timeout=8000)
    except Exception: pass
    bad = js("""const s = $('saveState'), cs = getComputedStyle(s), of = name => { const i = document.createElement('i'); i.style.color = `var(${name})`; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; };
      return { state: s.dataset.state, shown: vis(s), text: s.textContent, color: cs.color, ground: cs.backgroundColor, want: [of('--np-hot-ink'), of('--np-hot-soft')] };""")
    check("4. a save that fails is said as failed", bad["state"] == "error", bad)
    check("4. a failure stands in the bar in today's words, in the color of what needs him now", bad["shown"] and bad["text"] == "Save failed · click to retry" and [bad["color"], bad["ground"]] == bad["want"], bad)
    page.click("#dataBtn"); page.wait_for_timeout(200)
    act = js("const b = document.querySelector('#saveSaid [data-hook=\"save-act\"]'); return { said: $('saveSaid').innerText, act: b ? b.textContent : null };")
    check("4. the menu says it first, with Retry", act["said"].startswith("Save failed") and act["act"] == "Retry", act)
    page.evaluate(plan_store.allow_js())
    if page.locator("#saveSaid [data-hook='save-act']").count(): page.click("#saveSaid [data-hook='save-act']")
    else: js("A.retrySave(); return 1;")   # a fault should fail its own line, not stop the check here
    try: page.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'", timeout=15000)
    except Exception: pass
    check("4. Retry saves, and the bar is silent again", js("return $('saveState').textContent.startsWith('Saved') && !vis($('saveState'));"))
    js("A.undo(); return 1;"); page.wait_for_timeout(400)

    # ══ 5. the farm's name in the header ══
    farm = js("return { shown: document.querySelector('.np-farm-name').textContent, farm: S.plan.settings.farm };")
    check("5. the header names the farm whose plan is open", bool(farm["farm"]) and farm["shown"] == farm["farm"], farm)
    close_page(page)

    # the bar with every page on and Loose ends counted, open at its widest word, for a farm's name short and long, and with 90 px more taken from it
    page = open_page(1280, 800)   # Water and feed on: the made-up farm holds no switch (#342)
    js = lambda body, arg=None: page.evaluate("(arg) => { " + PRE + " " + body + " }", arg)
    page.wait_for_function("!document.getElementById('settleBadge').hidden")
    js("A.setView('timeline'); return 1;")
    TAKE = "const e = document.getElementById('lrfTake90'); if (!arg) { if (e) e.remove(); return 1; } if (!e) { const x = document.createElement('span'); x.id = 'lrfTake90'; x.style.cssText = 'display:inline-block;flex:none;width:90px;height:8px'; document.querySelector('.np-acts').prepend(x); } return 1;"
    names = {"short": "Example Farm", "30": "Thirty Letters Of A Farm Name.", "60": "A Farm Name Of Sixty Letters, Which Is Long For Any Header.."}
    whole = {}
    for k, name in names.items():
        js("S.plan.settings.farm = arg; A.emit('plan'); return 1;", name)
        for width in (1280, 1366, 1440, 1441, 1500, 1536, 1707):
            page.set_viewport_size({"width": width, "height": 800}); page.wait_for_timeout(250)
            # the 90 px are taken at the width in hand, the window unchanged: the bar has to see its own keys grow
            for extra in (0, 90):
                js(TAKE, extra); page.wait_for_timeout(250); whole[(k, extra, width)] = bar(page)
            js(TAKE, 0)
    js(TAKE, 0); js("S.plan.settings.farm = arg; A.emit('plan'); return 1;", names["short"])
    bad5 = {f"{k} +{e} @{w}": f for (k, e, w), f in whole.items() if not (f["pages"] == 10 and f["whole"] and f["sizes"] == ["15px"] and f["high"] == 56)}
    check("5. for a farm's name of 12, 30 and 60 letters, the six words and the pages beside the open one are whole on one line at every laptop's width, and still with 90 px more taken", not bad5, bad5)
    gone = {w: whole[("short", 0, w)]["gone"] for w in (1280, 1707)}
    check("5. a thing leaves the bar only as far as the room asks: nothing on a wide window, the year first on a small laptop, the farm's name cut last", gone[1707] == [] and gone[1280][:2] == ["year", "acts"] and "name" not in gone[1280] and "name" in whole[("60", 90, 1280)]["gone"], [gone, whole[("60", 90, 1280)]])
    js("const s = $('saveState'); s.textContent = 'Not saving · stored plan unreadable'; s.dataset.state = 'error'; return 1;")
    worst = {}
    for width in (1280, 1366, 1441, 1536, 1600, 1681, 1707):
        page.set_viewport_size({"width": width, "height": 800}); page.wait_for_timeout(250); worst[width] = bar(page)
    check("5. a save's trouble stands in the bar and still leaves every word whole from 1280 up", all(f["whole"] and f["said"] for f in worst.values()), worst)
    # and so for a long name or one with no spaces
    tight = {}
    for k, name in {**names, "nospace": "Nospacesinthisfarmnameatallforthirty"}.items():
        js("S.plan.settings.farm = arg; A.emit('plan'); return 1;", name)
        for width in (1280, 1300):
            page.set_viewport_size({"width": width, "height": 800}); page.wait_for_timeout(250); tight[f"{k} @{width}"] = bar(page)
    check("5. with a save's trouble, every word is whole at 1280 and 1300 for a farm's name of any length, one with no spaces too", all(f["whole"] for f in tight.values()), tight)
    js("const s = $('saveState'); s.textContent = 'Saved'; s.dataset.state = 'saved'; S.plan.settings.farm = arg; A.emit('plan'); return 1;", names["30"])
    page.set_viewport_size({"width": 1600, "height": 800}); page.wait_for_timeout(250)
    shown = js("const n = document.querySelector('.np-farm-name'); return { gone: document.querySelector('header.np-bar').dataset.gone || '', shown: n.clientWidth, whole: n.scrollWidth };")
    check("5. a 30-letter name at 1600 is shown as far as its own cap, and cut only where that does not fit", "name" not in shown["gone"] and shown["shown"] >= min(shown["whole"], 240) - 1, shown)
    js("S.plan.settings.farm = arg; A.emit('plan'); return 1;", names["short"])

    # ══ 6. the six words ══
    page.set_viewport_size({"width": 1707, "height": 842}); page.wait_for_timeout(250)
    says = {}
    for word in ("today", "plan", "nursery", "houses", "harvest", "crops"):
        page.click(f'[data-word-btn="{word}"]'); page.wait_for_timeout(200)
        b = bar(page); says[word] = [js("return S.view;"), b["beside"], js("return [...document.querySelectorAll('.np-words [data-here]')].filter(vis).length;")]
    check("6. each of the six words opens its page and shows its pages beside it, one page marked; a word with one page shows none",
          bar(page)["words"] == ["Today", "Plan", "Nursery", "Houses & Fields", "Harvest", "Crops"]
          and says == {"today": ["sow", [], 1], "plan": ["map", ["Map", "Timeline", "Successions"], 1], "nursery": ["trays", [], 1], "houses": ["climate", ["Climate", "Water"], 1], "harvest": ["harvest", [], 1], "crops": ["assume", ["Figures", "Seed"], 1]}, says)
    # Orders with something to review: its count is on the word, and on the page's own name once that is beside it. Harvest opens there on a day something is packed or sent
    js("const t = document.querySelector('[data-view-btn=\"orders\"]'); t.hidden = false; t.dataset.pending = '3'; return 1;"); page.wait_for_timeout(100)
    COUNT = "return [...document.querySelectorAll('.np-words [data-pending]')].filter(vis).map(b => b.textContent + ' ' + b.dataset.pending);"
    away = js(COUNT); page.click('[data-word-btn="harvest"]'); page.wait_for_timeout(200); there = [js("return S.view;"), js(COUNT)]
    js("LRFOrders.today = () => true; A.setView('sow'); return 1;"); page.click('[data-word-btn="harvest"]'); day = js("return document.body.dataset.view;")
    js("const t = document.querySelector('[data-view-btn=\"orders\"]'); t.hidden = true; delete t.dataset.pending; A.setView('map'); return 1;"); page.wait_for_timeout(100)
    check("6. orders to review are counted on Harvest, then on Orders once it is beside; Harvest opens Forecast, and Orders on a day something is packed or sent", away == ["Harvest 3"] and there == ["harvest", ["Orders 3"]] and day == "orders", [away, there, day])
    js("for (const v of ['water', 'climate']) document.querySelector(`[data-view-btn=\"${v}\"]`).hidden = true; return 1;"); page.wait_for_timeout(100)
    shut = bar(page)
    gap = js("const k = [...document.querySelectorAll('.np-word')].filter(vis).map(w => w.getBoundingClientRect()); return k.slice(1).map((r, i) => Math.round(r.left - k[i].right));")
    check("6. with water, climate and orders off, Houses & Fields goes and the bar closes up", shut["words"] == ["Today", "Plan", "Nursery", "Harvest", "Crops"] and set(gap) == {4}, [shut, gap])
    close_page(page)

    # ══ 7. a control's title, said by the planner's own hint ══
    page = open_page(1280, 720)
    js = lambda body, arg=None: page.evaluate("(arg) => { " + PRE + " " + body + " }", arg)
    view = lambda v: (js(f"A.setView('{v}'); return 1;"), page.wait_for_timeout(700))
    SAME = """const norm = s => (s || '').replace(/[…\\s.:]+/g, ' ').trim().toLowerCase();
      return [...document.querySelectorAll('#mapView [title], #timelineView [title], #harvestView [title], #assumeView [title]')].filter(vis).filter(e => { const t = norm(e.title), l = norm(e.getAttribute('aria-label') || e.innerText); return t && t === l; }).map(e => e.title).slice(0, 8);"""
    TIP = "const t = document.querySelector('[data-hook=\"tip\"]'); return t ? t.textContent : null;"
    hovers = {}
    for v, sel in (("map", "#mapView .map-tools [title]"), ("timeline", "#timelineView .tl-toolbar [title], #timelineView [title]:not(.tl-bar):not(.tl-bar *)"), ("harvest", '#hvWrap [data-hook="fc-period"][title]'), ("assume", "#assumeView [title]")):
        view(v)
        same = js(SAME)
        el = page.locator(sel).filter(visible=True).first
        if not el.count(): hovers[v] = {"missing": sel}; continue
        want = el.get_attribute("title"); box = el.bounding_box()
        page.mouse.move(round(box["x"] + min(6, box["width"] / 2)), round(box["y"] + box["height"] / 2)); page.wait_for_timeout(450)
        on = js(TIP)
        page.mouse.move(2, 715); page.wait_for_timeout(150)
        hovers[v] = {"want": want, "said": on, "back": el.get_attribute("title") == want, "gone": js("return !document.querySelector('[data-hook=\"tip\"]');"), "same": same}
    check("7. on the Map, Timeline, Forecast and Crop data a control's title is said by the planner's hint, and put back after", all(x.get("said") == x.get("want") and x.get("back") and x.get("gone") for x in hovers.values()), hovers)
    check("7. no title there only repeats its own label", all(not x.get("same") for x in hovers.values()), {v: x.get("same") for v, x in hovers.items()})
    view("harvest")
    page.locator("#hvWrap button[title]").filter(visible=True).first.focus(); page.keyboard.press("Shift+Tab"); page.keyboard.press("Tab"); page.wait_for_timeout(100)
    focused = js("const t = document.querySelector('[data-hook=\"tip\"]'), a = document.activeElement; return { tip: t ? t.textContent : null, on: a && (a.lrfTip || a.title) };")
    check("7. the keyboard's focus brings the hint at once", bool(focused["tip"]) and focused["tip"] == focused["on"], focused)
    # with Find (#128) in the header: its button keeps its title (the hint is not the header's), and Ctrl+K over a hint opens Find, the hint gone
    view("harvest")
    cell = page.locator('#hvWrap [data-hook="fc-period"][title]').filter(visible=True).first
    cb = cell.bounding_box(); page.mouse.move(round(cb["x"] + 6), round(cb["y"] + cb["height"] / 2)); page.wait_for_timeout(450)
    over = js(TIP)
    page.keyboard.press("Control+k"); page.wait_for_timeout(400)
    found = js("const d = document.querySelector('[data-hook=\"find\"]'), b = document.querySelector('[data-hook=\"find-open\"]'); return { open: !!(d && d.open), title: b ? b.getAttribute('title') : null, tip: !!document.querySelector('[data-hook=\"tip\"]') };")
    page.keyboard.press("Escape"); page.wait_for_timeout(200)
    fb = page.locator('[data-hook="find-open"]'); fb.hover(); page.wait_for_timeout(450)
    kept_title = js("const b = document.querySelector('[data-hook=\"find-open\"]'); return { title: b.getAttribute('title'), tip: !!document.querySelector('[data-hook=\"tip\"]') };"); page.mouse.move(2, 715)
    check("7. with Find in the header, Ctrl+K over a hint opens Find and takes the hint away, and Find's button keeps its own title", bool(over) and found["open"] and not found["tip"] and bool(found["title"]) and kept_title["title"] == found["title"] and not kept_title["tip"], [over, found, kept_title])
    # Tasks (#129) is not the hint's: a title there stays the browser's, and no hint stands over its rows
    view("sow")
    tk = page.locator("#swWrap [title]").filter(visible=True).first
    tasks = {"subject": tk.count() > 0}
    if tk.count():
        want = tk.get_attribute("title"); tb = tk.bounding_box(); page.mouse.move(round(tb["x"] + min(6, tb["width"] / 2)), round(tb["y"] + tb["height"] / 2)); page.wait_for_timeout(450)
        tasks.update({"tip": js(TIP), "title": tk.get_attribute("title") == want}); page.mouse.move(2, 715)
    check("7. on Tasks no hint stands over the rows and a title stays where it is", tasks.get("subject") and tasks.get("tip") is None and tasks.get("title"), tasks)
    # a press into a figure box of Crop data brings no hint; a box reached by the keyboard does, and the first key typed takes it away
    js("LRFCropView.open(LRFCropView.crops().list.find(m => m.worth && !m.hc.micro).id); return 1;"); page.wait_for_timeout(500)
    box = page.locator("#cdSheet input.cd-f[title]").filter(visible=True).first
    typed = {"subject": box.count() > 0}
    if box.count():
        box.click(); page.wait_for_timeout(350); typed["pressed"] = js(TIP)
        page.mouse.move(2, 715); page.keyboard.press("Shift+Tab"); page.keyboard.press("Tab"); page.wait_for_timeout(150); typed["keyed"] = js(TIP)
        page.keyboard.press("ArrowRight"); page.wait_for_timeout(100); typed["typing"] = js(TIP)
        page.keyboard.press("Escape"); js("document.activeElement && document.activeElement.blur(); return 1;")
        # down a column: Tab into a box, a figure typed and Enter; the box drawn again and given focus back brings no hint
        undo0 = js("return S.undo.length;")
        page.mouse.move(2, 715); box.focus(); page.keyboard.press("Shift+Tab"); page.keyboard.press("Tab"); page.wait_for_timeout(150)
        page.keyboard.press("Control+a"); page.keyboard.type("30"); page.keyboard.press("Enter"); page.wait_for_timeout(500)
        typed["entered"] = js(TIP); typed["changed"] = js("return S.undo.length;") > undo0; typed["focus"] = js("return !!(document.activeElement && document.activeElement.matches('input'));")
        if typed["changed"]: js("A.undo(); return 1;"); page.wait_for_timeout(300)
        js("document.activeElement && document.activeElement.blur(); return 1;")
    # an arrow in a drop-down changes its value; the table drawn again gives the new drop-down the focus: no hint
    pick = page.locator("#cdSheet select.cd-f[title]").filter(visible=True).first
    arrow = {"subject": pick.count() > 0}
    if pick.count():
        u0 = js("return S.undo.length;")
        page.mouse.move(2, 715); pick.focus(); page.keyboard.press("Shift+Tab"); page.keyboard.press("Tab"); page.wait_for_timeout(150)
        arrow["keyed"] = js(TIP); page.keyboard.press("ArrowDown"); page.wait_for_timeout(500)
        arrow.update({"changed": js("return S.undo.length;") > u0, "after": js(TIP), "focus": js("return document.activeElement.tagName;")})
        if arrow["changed"]: js("A.undo(); return 1;"); page.wait_for_timeout(300)
        js("document.activeElement && document.activeElement.blur(); return 1;")
    check("7. an arrow that changes a drop-down's value, the drop-down given focus back brings no hint", arrow.get("subject") and bool(arrow.get("keyed")) and arrow.get("changed") and arrow.get("after") is None, arrow)
    check("7. a figure typed and Enter down a column, the box given focus back brings no hint", typed.get("subject") and typed.get("changed") and typed.get("entered") is None, typed)
    check("7. a press into a figure box brings no hint; reached by the keyboard it does, and the first key typed takes it away", typed.get("subject") and typed.get("pressed") is None and bool(typed.get("keyed")) and typed.get("typing") is None, typed)

    # ══ 8. a row reads as text at rest ══
    view("seeds"); page.mouse.move(2, 715)
    row = page.locator("#sdBody .sd-var").filter(has=page.locator(".sd-from select")).first
    LOOK = "e => ({ arrow: getComputedStyle(e).backgroundImage !== 'none', native: getComputedStyle(e).appearance !== 'none', w: Math.round(e.getBoundingClientRect().width * 10) / 10, room: parseFloat(getComputedStyle(e).paddingRight) >= 20 })"
    at_rest = row.locator(".sd-from select").evaluate(LOOK)
    row.hover(position={"x": 60, "y": 10}); page.wait_for_timeout(150)
    under = row.locator(".sd-from select").evaluate(LOOK)
    # the look of Dec 11 draws every box's arrow, at rest too; what is quiet at rest in a row is the box's ring (DESIGN.md, "Quiet until wanted")
    check("8. Seeds draws a box's arrow in a room kept for it, so the box is as wide at rest as under the pointer",
          not at_rest["native"] and under["arrow"] and under["w"] == at_rest["w"] and all(x["room"] for x in (at_rest, under)), [at_rest, under])

    # ══ 11. Successions opens on no crop, and asks for one ══
    js("LRFSuccessions.state.UI.planning = true; LRFSuccessions.state.D.fresh = true; A.setView('succession'); return 1;"); page.wait_for_timeout(800)
    ASKS = "const q = k => document.querySelectorAll('[data-hook=\"' + k + '\"]'); return { ask: q('succ-ask').length, cards: q('succ-card').length, crop: (document.querySelector('[data-hook=\"succ-crop\"]') || {}).value, D: LRFSuccessions.state.D.cropId };"
    first = js(ASKS)
    check("11. opened from its tab, Successions asks for the crop and plans nothing yet", first["ask"] == 1 and first["cards"] == 0 and first["crop"] == "" and first["D"] == "", first)
    G = """const L = LRFSuccession, eng = A.state.engine, SU = LRFSuccessions, all = eng.crops().filter(c => SU.plans(eng, c)), gs = c => L.runGardens(eng, c).filter(g => c.material !== 'bulb' || g.kind === 'containers');"""
    # kept: a garden of beds picked by hand for one crop, then another crop the plan grows elsewhere that can go there too
    pair = js(G + """for (const a of all) for (const ga of gs(a).filter(g => g.kind === 'bed' && !g.planted)) for (const b of all) { if (b === a) continue; const gb = gs(b), there = gb.find(g => g.garden.id === ga.garden.id && g.kind === 'bed');
        if (there && !there.planted && gb.some(g => g.planted)) return { a: a.id, b: b.id, garden: ga.garden.id, kind: 'bed' }; }
      return null;""")
    # replaced: a garden picked by hand whose kind of space cannot grow the next crop
    cannot = js(G + """for (const a of all) for (const ga of gs(a).filter(g => g.kind !== 'bed')) for (const b of all) { if (b === a) continue; const gb = gs(b);
        if (!gb.some(g => g.garden.id === ga.garden.id && g.kind === ga.kind) && gb.some(g => g.planted)) return { a: a.id, b: b.id, garden: ga.garden.id, kind: ga.kind }; }
      return null;""")
    PICK = "const g = $('suGarden'), i = [...g.options].findIndex(o => o.value === arg.garden || o.value === arg.garden + '/' + arg.kind); if (i >= 0) { g.selectedIndex = i; g.dispatchEvent(new Event('change')); }   /* picked by hand, even where it was chosen already */ return { D: LRFSuccessions.state.D.gardenId, cards: document.querySelectorAll('[data-hook=\"succ-card\"]').length };"
    NOW = "const D = LRFSuccessions.state.D, eng = A.state.engine, g = LRFSuccession.runGardens(eng, eng.crop(D.cropId)).find(x => x.garden.id === D.gardenId && x.kind === D.kind); return { crop: D.cropId, garden: D.gardenId, kind: D.kind, planted: !!(g && g.planted) };"
    check("11. subjects: a garden of beds two crops can go in, and a garden of another kind the second cannot", bool(pair) and bool(cannot), [pair, cannot])
    if pair:
        js("LRFSuccessions.open({ cropId: arg }); return 1;", pair["a"]); page.wait_for_timeout(600)
        picked = js(PICK, pair); page.wait_for_timeout(500)
        page.select_option('[data-hook="succ-crop"]', pair["b"]); page.wait_for_timeout(700)
        kept_g = js(NOW)
        js("LRFSuccessions.open({ cropId: arg }); return 1;", pair["a"]); page.wait_for_timeout(600)
        page.select_option('[data-hook="succ-crop"]', pair["b"]); page.wait_for_timeout(700)
        fresh_g = js(NOW)
        check("11. a garden picked by hand is kept for the next crop where it can grow it; one nobody picked is the next crop's own", picked["cards"] == 3 and picked["D"] == pair["garden"] and kept_g["crop"] == pair["b"] and kept_g["garden"] == pair["garden"] and kept_g["kind"] == "bed" and fresh_g["planted"], [picked, kept_g, fresh_g, pair])
    else: check("11. a garden picked by hand is kept for the next crop where it can grow it; one nobody picked is the next crop's own", False, "no subject")
    if cannot:
        js("LRFSuccessions.open({ cropId: arg }); return 1;", cannot["a"]); page.wait_for_timeout(600)
        picked = js(PICK, cannot); page.wait_for_timeout(500)
        page.select_option('[data-hook="succ-crop"]', cannot["b"]); page.wait_for_timeout(700)
        swapped = js(NOW)
        check("11. a garden picked by hand whose kind of space cannot grow the next crop gives way to that crop's own", picked["D"] == cannot["garden"] and swapped["crop"] == cannot["b"] and swapped["garden"] != cannot["garden"] and swapped["planted"], [picked, swapped, cannot])
    else: check("11. a garden picked by hand whose kind of space cannot grow the next crop gives way to that crop's own", False, "no subject")
    # and the garden the planner chose then is not taken for a pick: a third crop that can grow there, but would not be put there by
    # itself, has its own (Codex on #131)
    triple = js(G + """const own = c => { const g = gs(c); return g.find(x => x.planted && x.garden.type === 'field' && x.kind === 'bed') || g.find(x => x.planted) || g.find(x => x.garden.type === 'field' && x.kind === 'bed') || g[0]; };
      for (const a of all) for (const ga of gs(a).filter(g => g.kind !== 'bed')) for (const b of all) { if (b === a) continue; const gb = gs(b);
        if (gb.some(g => g.garden.id === ga.garden.id && g.kind === ga.kind) || !gb.some(g => g.planted)) continue; const ob = own(b);
        for (const c of all) { if (c === a || c === b) continue; const there = gs(c).find(g => g.garden.id === ob.garden.id && g.kind === ob.kind), oc = own(c);
          if (there && oc && (oc.garden.id !== ob.garden.id || oc.kind !== ob.kind)) return { a: a.id, garden: ga.garden.id, kind: ga.kind, b: b.id, landed: ob.garden.id, c: c.id, own: oc.garden.id }; } }
      return null;""")
    if triple:
        js("LRFSuccessions.open({ cropId: arg }); return 1;", triple["a"]); page.wait_for_timeout(600)
        js(PICK, triple); page.wait_for_timeout(500)
        page.select_option('[data-hook="succ-crop"]', triple["b"]); page.wait_for_timeout(600); second = js(NOW)
        page.select_option('[data-hook="succ-crop"]', triple["c"]); page.wait_for_timeout(600); third = js(NOW)
        check("11. the garden the planner chose for the second crop is not kept for a third as though it were picked", second["garden"] == triple["landed"] and third["crop"] == triple["c"] and third["garden"] == triple["own"], [second, third, triple])
    else: check("11. the garden the planner chose for the second crop is not kept for a third as though it were picked", False, "no subject")
    page.click('[data-hook="succ-new"]'); page.wait_for_timeout(500)
    again = js(ASKS)
    check("11. New succession asks for the crop too", again["ask"] == 1 and again["cards"] == 0 and again["D"] == "", again)

    # ══ 10. a sowing day already past the real day is blocked until marked already started, then said; one due on the real day is not ══
    TRUTH = "const D = LRFSuccessions.state.D, r = LRFSuccession.planRun(A.state.engine, { cropId: D.cropId, kind: D.kind, sourceId: D.sourceId || undefined, varietyId: D.varietyId || undefined, by: D.by, every: +D.every, want: +D.want, margin: +D.margin, datesFor: D.datesFor, from: D.from, to: D.to, reach: 'spacing', wholeBeds: true, gardenIds: [D.gardenId], bedIds: [], then: D.then, drop: D.drop, today: LRFEngine.d2s(new Date()), alreadyStarted: true }), day = LRFEngine.d2s(new Date()); return r.sowings.filter(x => LRFEngine.d2s(x.sow) < day).length;"
    past = js("""const SU = LRFSuccessions, eng = A.state.engine, E = LRFEngine, day = E.d2s(new Date());
      for (const c of eng.crops().filter(c => SU.plans(eng, c) && c.method === 'TP')) {
        for (const g of LRFSuccession.runGardens(eng, c).filter(g => g.kind === 'bed' && g.garden.type === 'field')) {
          SU.open({ cropId: c.id, by: 'beds', gardenId: g.garden.id, from: day });
          const blockedByDefault = document.querySelectorAll('[data-hook="succ-sow"] > span[data-past="true"]').length === 0;
          const tick = document.querySelector('[data-hook="succ-already-started"]');
          if (!tick) continue;
          tick.click();
          const sows = [...document.querySelectorAll('[data-hook="succ-sow"] > span')], flagged = sows.filter(x => x.dataset.past === 'true');   // one line a planting, in its bed's row
          if (flagged.length) return { crop: c.id, day, blockedByDefault, n: sows.length, flagged: flagged.length, words: flagged.map(x => x.textContent + ' ' + getComputedStyle(x, '::after').content), said: (document.querySelector('[data-hook="succ-past-said"]') || {}).textContent || '' };
        }
      }
      return null;""")
    check("10. a subject: a run drafted on the real day with a sowing day already past", bool(past), past)
    if past:
        truth = js(TRUTH)
        check("10. each planting due before the real day says past on its line, and one line says they have passed", past["blockedByDefault"] and past["flagged"] == truth and all(w.endswith('"past"') for w in past["words"]) and "sowing date" in past["said"] and "passed" in past["said"], [past, truth])
    else: check("10. each planting due before the real day says past on its line, and one line says they have passed", False, "no subject")
    # The Map still shows today, including the time at which the page opened.
    today = js("""const SU = LRFSuccessions, eng = A.state.engine, E = LRFEngine, day = E.d2s(A.state.date), hour = A.state.date.getHours() + A.state.date.getMinutes();
      for (const b of A.state.plan.beds.filter(b => eng.isSoilBed(b))) { if (!SU.canStartHere(eng, b)) continue; SU.open({ bedId: b.id, from: day });
        const line = [...document.querySelectorAll('[data-hook="succ-sow"] > span')].find(x => x.textContent === LRFUI.day(A.state.date));
        if (line) return { bed: b.id, day, hour, past: line.dataset.past, said: (document.querySelector('[data-hook="succ-past-said"]') || {}).textContent || '' }; }
      return null;""")
    check("10. a sowing due on the real day itself, on a page whose day carries the hour it opened, is not said past", bool(today) and today["hour"] > 0 and today["past"] == "false" and "Sowing 1 " not in today["said"], today)

    future_page = open_page(1280, 720, day=(2026, 11, 4))
    future = future_page.evaluate("(arg) => { " + PRE + """const SU = LRFSuccessions, E = LRFEngine, year = A.planYear(), eng = A.state.engine;
      const c = eng.crop(arg);
      if (!c || new Date().getFullYear() >= year) return null;
      A.setDate(new Date(year, 5, 15));   // a plan for a later year opens on its first sowing day now: the check stands on mid-June, as it did
      for (const g of LRFSuccession.gardensFor(eng, c).filter(g => g.kind === 'bed' && g.garden.type === 'field')) {
        SU.open({ cropId: c.id, by: 'beds', gardenId: g.garden.id, from: year + '-05-01' });
        const sows = [...document.querySelectorAll('[data-hook="succ-sow"] > span')];
        if (SU.current()?.sowings.some(x => x.sow < S.date && x.sow >= new Date()))
          return { n: sows.length, marked: sows.filter(x => x.dataset.past === 'true').length, said: !!document.querySelector('[data-hook="succ-past-said"]') };
      }
      return null; }""", past["crop"] if past else None)
    close_page(future_page)
    check("10. a later plan year shows no past sowings or notice even before the Map day", bool(future) and future["n"] > 0
          and future["marked"] == 0 and not future["said"], future)

    # ══ 9. a kept run says which numbers are missing, those after its last kept one too ══
    kept = js("""const SU = LRFSuccessions, eng = A.state.engine;
      for (const c of eng.crops().filter(c => SU.plans(eng, c))) { SU.open({ cropId: c.id, by: 'beds' }); const bars = document.querySelectorAll('[data-hook="succ-bar"]'); if (bars.length >= 4 && !document.querySelector('[data-hook="succ-unplaced"]')) return { crop: c.id, n: bars.length }; }
      return null;""")
    check("9. a subject: a succession of four plantings or more, every one placed", bool(kept), kept)
    if kept:
        n = kept["n"]
        for k in (2, n):   # the second and the last left out, each from its bar
            page.locator(f'[data-hook="succ-bar"][data-n="{k}"]').click(); page.wait_for_timeout(500)
            page.click('[data-hook="succ-leave-out"]'); page.wait_for_timeout(600)
        page.click('[data-hook="succ-add"]'); page.wait_for_timeout(900)
        gap = js("return [...document.querySelectorAll('[data-hook=\"succ-kept-gap\"]')].map(r => r.dataset.n);")
        said = js("return (document.querySelector('[data-hook=\"succ-kept-gap\"]') || {}).textContent || '';")
        check("9. a kept succession with numbers missing says them once, those after its last kept one too", gap == [f"2,{n}"] and said.startswith(f"Plantings 2 and {n} are not in the plan"), [gap, said, n])
        js("A.undo(); return 1;"); page.wait_for_timeout(500)
    else: check("9. a kept succession with numbers missing says them once, those after its last kept one too", False, "no subject")
    close_page(page)

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        open_pages = []
        def close_page(p):
            if p in open_pages: open_pages.remove(p)
            try: p.unroute_all(behavior="ignoreErrors")
            except Exception: pass
            try: p.context.close()
            except Exception: pass
        try: run(browser, open_pages, close_page)
        except _StopEarly: pass
        except Exception as e: errors.append(repr(e)[:400]); check("the check ran to its end", False, repr(e)[:400])
        finally:
            for p in list(open_pages): close_page(p)
            browser.close()
finally:
    server.shutdown()
    server.server_close()
finish()
