"""The card, part 1 (redesign build 5), in a real browser: on by default since #170, its tick "Floating card".
Off (as the page opens with nothing kept): nothing of the card is drawn, the side panel holds a bed and a planting as before.
The tick is in the Map's "?", and the browser keeps it across a reload. On: on the Map and the Timeline the side panel leaves; a
bed or a planting picked opens one floating card; the bed's name in a planting's card is the way back; x closes. Every change made
through the card gives the planting the panel's own control gives it, for a date, a variety, a share of the bed and "Grown for sale",
and its Undo gives the plan back. A drop is answered on the card, not in a toast. The menu (the card's "..." and a right-click), the
calendar and the hint on a bar. What the card does not hold stands in the side panel. To place's two lines, in his words of Nov 17.
Every subject is found on the plan the page was given: nothing here names a crop, a bed, a garden or a number of any plan.
usage: python3 -I trycard_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1707, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1707")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok:
        failed.append(name)
        if STOP: finish()
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, $ = id => document.getElementById(id), eng = S.engine;"
       "const hook = n => document.querySelector('[data-hook=\"' + n + '\"]'), hooks = n => [...document.querySelectorAll('[data-hook=\"' + n + '\"]')];"
       "const drawn = el => !!el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none';"
       "const card = () => hook('card'), shown = () => drawn(card()), panel = () => drawn(document.querySelector('.inspector'));"
       "const rec = id => JSON.stringify(S.plan.plantings.find(p => p.id === id) || null), all = () => JSON.stringify(S.plan.plantings);"
       "const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');")
def run_js(page, body, arg=None):
    return page.evaluate("(arg) => { %s %s }" % (PRE, body), arg)
def press(page, selector, ms=300, button="left"):
    """A thing a fault has taken away (or left greyed) is not pressed: the named line after it fails, and the check goes on."""
    hit = page.locator(selector)
    if not hit.count() or not hit.first.is_visible() or not hit.first.is_enabled(): return False   # a button a fault has left greyed is not pressed either
    hit.first.click(timeout=3000, button=button); page.wait_for_timeout(ms); return True

def run(pw):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    page = browser.new_context(viewport={"width": WIDTH, "height": 960}).new_page()
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    js = lambda body, arg=None: run_js(page, body, arg)
    # A pause, then until what moves has stopped (#263, #286): the map's view, the card and the map's tools unchanged for eight
    # frames running, three seconds at most. A slow runner measured a slide still on its way after a fixed 700 ms; a fast one
    # waits no longer than before. A thing meant to stay put stays put either way; nothing here hides a move that should not be.
    SETTLE = """() => new Promise(done => {
      const at = () => { const v = window.LRFMap && LRFMap.view ? LRFMap.view() : {}, c = document.querySelector('.lrf-card'), t = document.querySelector('.map-tools');
        const r = e => { if (!e) return ''; const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(n => Math.round(n)).join(','); };
        return [v.x, v.y, v.z, r(c), r(t)].join('|'); };
      const end = performance.now() + 3000; let last = at(), still = 0;
      const tick = () => { const now = at(); still = now === last ? still + 1 : 0; last = now; if (still >= 8 || performance.now() > end) done(); else requestAnimationFrame(tick); };
      requestAnimationFrame(tick); })"""
    def wait(ms):
        page.wait_for_timeout(ms)
        if ms >= 300:
            try: page.evaluate(SETTLE)
            except Exception: pass   # a page going away (a reload, a navigation) has nothing to settle
    def settled():
        # no fixed time: until the map, the card and the tools have held still (SETTLE), then the read follows
        try: page.evaluate(SETTLE)
        except Exception: pass   # a page going away has nothing to settle
    def open_page():
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
        if backup and page.evaluate("LRFApp.isSample()"):
            page.set_input_files("#importFile", backup); wait(400)
            if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); wait(1500)
    open_page()
    page.evaluate("try { localStorage.removeItem('lrf.tryCard'); } catch (_) {}")
    open_page()

    # ── the subjects: a field bed with three plantings or more and an opening, a planting in it with a variety and another variety to swap to ──
    pick = js("""const S2 = LRFSuccession;
      for (const b of S.plan.beds) {
        if (!eng.isSoilBed(b) || b.active === false) continue;
        const list = eng.plantingsIn(b.id).filter(p => { const r = eng.calc(p); return r && !eng.isPool(r.b); });
        if (list.length < 3 || !S2.openings(eng, { bedId: b.id }).length) continue;
        const p = list.find(p => { const r = eng.calc(p), f = eng.footprint(p, r); return p.varietyId && !LRFForecast.useOf(eng, p).personal && eng.varietiesOf(p.cropId).length >= 2 && r.cap >= 8 && !r.layout && f && !(f.rows && f.rows.count < f.rows.total); });
        if (!p) continue;
        return { bed: b.id, bedName: String(b.bed), label: A.bedLabel(b), n: eng.plantingsIn(b.id).filter(q => eng.calc(q)).length, open: S2.openings(eng, { bedId: b.id }).length, p: p.id, crop: p.cropId, other: eng.varietiesOf(p.cropId).find(v => v.id !== p.varietyId).id, cap: eng.calc(p).cap, date: p.date, title: eng.calc(p).c.vname || eng.calc(p).c.name };
      } return null;""")
    check("the plan has a field bed with three plantings or more and an opening, and in it a planting whose variety can be changed, for the check to work on", bool(pick), pick)
    if not pick: finish()
    BED, PID = pick["bed"], pick["p"]

    # ══ on by default (his word, Dec 4): nothing kept, the card ══
    def opened():
        return js(f"""A.setView('map'); A.select({{ type: 'bed', id: '{BED}' }}); await new Promise(r => setTimeout(r, 400));
          const bed = {{ card: !!card(), panel: panel(), dims: !!$('bedDims'), attr: document.body.dataset.card || null }};
          A.select({{ type: 'planting', id: '{PID}' }}); await new Promise(r => setTimeout(r, 400));
          const pl = {{ card: !!card(), panel: panel(), date: !!$('fDate') }};
          let kept = 'x'; try {{ kept = localStorage.getItem('lrf.tryCard'); }} catch (_) {{}}
          A.select(null); return {{ bed, pl, kept, on: LRFCard.on() }};""".replace("await new Promise(r => setTimeout(r, 400));", ""))
    first = opened()
    check("on, as the page opens with nothing kept: a bed and a planting open in the card, with no side panel, and nothing is written to the browser",
          first and first["bed"]["card"] and not first["bed"]["panel"] and first["bed"]["attr"] == "on" and first["pl"]["card"] and not first["pl"]["panel"] and first["kept"] is None and first["on"], first)

    # ══ the tick, in the Map's "?": unticked keeps 0 and gives the side panel back, past a reopening ══
    press(page, "#mapHelp", 400)
    tick = js("const t = hook('card-try'), c = $('mapHelpCard'); return { there: !!t && !!c && c.contains(t), checked: t ? t.checked : null, said: t ? t.closest('dd').previousElementSibling.textContent : '' };")
    check("the Map's “?” holds a tick, “Floating card”, ticked", tick["there"] and tick["checked"] is True and tick["said"] == "Floating card", tick)
    press(page, "[data-hook='card-try']", 400)
    page.keyboard.press("Escape"); wait(200)
    open_page(); wait(300)
    off = opened()
    check("unticked and opened again: the browser keeps 0, and a bed and a planting open in the side panel as before, with nothing of the card",
          off and not off["bed"]["card"] and off["bed"]["panel"] and off["bed"]["dims"] and not off["bed"]["attr"] and not off["pl"]["card"] and off["pl"]["panel"] and off["pl"]["date"] and off["kept"] == "0" and not off["on"], off)
    js("A.setView('map'); return null;"); wait(300)
    press(page, "#mapHelp", 400)
    press(page, "[data-hook='card-try']", 400)
    turned = js("let kept = null; try { kept = localStorage.getItem('lrf.tryCard'); } catch (_) {} return { kept, attr: document.body.dataset.card || null, panel: panel(), card: !!card() };")
    check("ticked again: the browser keeps 1, and with nothing picked there is no side panel and no card", turned["kept"] == "1" and turned["attr"] == "on" and not turned["panel"] and not turned["card"], turned)
    page.keyboard.press("Escape"); wait(200)
    open_page(); wait(300)
    again = js("return { on: LRFCard.on(), attr: document.body.dataset.card || null, panel: panel() };")
    check("the tick is still on after the page is opened again", again["on"] and again["attr"] == "on" and not again["panel"], again)

    # ══ the Map: a bed's card, over a map that runs the whole width under it (his word, Dec 2) and moves only when it must (Dec 3) ══
    js(f"A.setView('map'); A.select(null); return null;"); wait(700)
    zoom0 = js("return LRFMap.zoom();")
    VIEW = "const v = LRFMap.view(), m = $('mapView').getBoundingClientRect();"
    def where():
        return js(VIEW + " return { x: v.x, y: v.y, z: v.z, w: Math.round(m.width), h: Math.round(m.height) };")
    def same(a, b, tol=1.0):
        return bool(a) and bool(b) and abs(a["x"] - b["x"]) <= tol and abs(a["y"] - b["y"]) <= tol and abs(a["z"] - b["z"]) < 1e-9
    # the subjects on the map as the page fits it: a space in plain view in the map's left half, and a space at its right, where the card stands
    SPACES = """const m = $('mapView').getBoundingClientRect(), t = document.querySelector('.map-tools').getBoundingClientRect(), k = $('mapBar').getBoundingClientRect();
      const top = t.bottom + 40, bottom = k.top - 40;
      const found = S.plan.beds.filter(b => b.active !== false && !eng.isPool(b)).map(b => ({ id: b.id, el: document.querySelector(`#map [data-bed="${b.id}"] .bed-base`) })).filter(x => x.el)
        .map(x => { const r = x.el.getBoundingClientRect(); return { id: x.id, l: r.left, r: r.right, t: r.top, b: r.bottom, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })
        .filter(x => x.r - x.l >= 8 && x.b - x.t >= 8 && x.t > top && x.b < bottom && x.l > m.left + 24)
        .filter(x => { const e = document.elementFromPoint(x.x, x.y); return e && e.closest('[data-bed]')?.dataset.bed === x.id; });
      const plain = found.filter(x => x.r < m.left + m.width * 0.5).sort((a, b) => a.l - b.l)[0] || null;
      // in the card's upper part, where even a short card stands over it
      const right = found.filter(x => x.l > m.right - 384 - 24 && x.r < m.right - 12 && x.b < Math.max(top + 60, m.top + 360)).sort((a, b) => b.r - a.r)[0] || null;
      return { plain, right };"""
    subj = js(SPACES)
    PHOTO_NOW = "const p = $('mapPhoto').getBoundingClientRect(), m = $('map').getBoundingClientRect(); return { pl: p.left - m.left, pr: m.right - p.right, pt: p.top - m.top, pb: m.bottom - p.bottom, pw: p.width, ph: p.height, mw: m.width, mh: m.height };"
    v0 = where()
    if subj["plain"]: page.mouse.click(subj["plain"]["x"], subj["plain"]["y"]); wait(700)
    plain = js(VIEW + " const sel = S.sel, p = sel && sel.type === 'planting' ? eng.planting(sel.id) : null; return { x: v.x, y: v.y, z: v.z, w: Math.round(m.width), card: !!card(), of: sel ? (sel.type === 'planting' ? p && p.bedId : sel.id) : null };")
    check("a space clicked in plain view: its card comes, and the map neither moves, zooms nor changes size",
          bool(subj["plain"]) and plain["card"] and plain["of"] == subj["plain"]["id"] and same(v0, plain) and plain["w"] == v0["w"], [subj["plain"], v0, plain])

    box = js(f"const el = document.querySelector('#map [data-bed=\"{BED}\"]'); if (!el) return null; const r = el.getBoundingClientRect(); return {{ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }};")
    if box: page.mouse.click(box["x"], box["y"]); wait(700)
    bed = js(f"""const c = card(); if (!c) return null; const r = c.getBoundingClientRect(), v = $('mapView').getBoundingClientRect(), t = document.querySelector('.map-tools').getBoundingClientRect(), use = LRFForecast.useOfBed(eng, eng.bedOf('{BED}'));
      const lr = t, k = $('mapBar').getBoundingClientRect(), s = document.querySelector('.stage').getBoundingClientRect(), b = document.querySelector('#map [data-bed="{BED}"] .bed-base').getBoundingClientRect();
      const probe = document.createElement('div'); probe.style.boxShadow = 'var(--shadow-float)'; document.body.append(probe); const floatShadow = getComputedStyle(probe).boxShadow; probe.remove();
      return {{ kind: c.dataset.kind, title: hook('card-title').textContent, rows: hooks('card-planting').length, opens: hooks('card-opening').length, year: drawn(hook('card-year')), layout: drawn(hook('card-layout')), sale: hook('card-sale') ? hook('card-sale').checked : null, saleWant: !use.personal,
        panel: panel(), sel: S.sel && S.sel.id, w: Math.round(r.width), radius: getComputedStyle(c).borderTopLeftRadius, zoom: LRFMap.zoom(), mapW: Math.round(v.width), pad: getComputedStyle(document.querySelector('.stage')).paddingRight,
        right: Math.round(v.right - r.right), under: Math.round(r.top - lr.bottom), above: Math.round(k.top - (r.top + parseFloat(getComputedStyle(c).maxHeight))), shadow: getComputedStyle(c).boxShadow === floatShadow,
        clear: b.right <= r.left - 11 || b.left >= r.right || b.bottom <= r.top || b.top >= r.bottom }};""")
    check("a click on a bed on the map opens its card in place of the side panel: the bed's name, Edit layout as a button, the bed's year, its plantings and its openings, Grown for sale as a tick",
          bool(bed) and bed["kind"] == "bed" and bed["title"].endswith(" " + pick["bedName"]) and bed["rows"] == pick["n"] and bed["opens"] == pick["open"] and bed["year"] and bed["layout"] and bed["sale"] == bed["saleWant"] and not bed["panel"] and bed["sel"] == BED, [bed, pick])
    # the look of Dec 11 sets the map 12 in from the window, its tools and the card at the map's own edge: 0 to 16 from it
    check("on the Map the card floats over the map, which keeps its whole width: 384 wide on a corner of 20 at the right, under the map's tools, never reaching down to its key, with a floating thing's shadow",
          bool(bed) and bed["w"] == min(384, WIDTH) and bed["radius"] == "20px" and 0 <= bed["right"] <= 16 and bed["under"] >= 4 and bed["above"] >= 4 and bed["mapW"] == v0["w"] and bed["pad"] == "0px" and bed["shadow"], [bed, v0])
    # what follows from the card in the page's own layout (the key wrapping) moves nothing either
    js("$('mapBar').style.paddingBottom = '40px'; return null;"); wait(400)
    zoom2 = js("const z = LRFMap.zoom(); $('mapBar').style.paddingBottom = ''; return z;"); wait(300)
    check("the card coming leaves the map's zoom as it was, and the bed clicked in view and not under the card; the key changing height under it leaves the zoom too",
          bool(bed) and abs(bed["zoom"] - zoom0) < 1e-9 and bed["clear"] and zoom2 is not None and abs(zoom2 - zoom0) < 1e-9, [bed, zoom0, zoom2])
    js("A.select(null); return null;"); wait(800)
    back0 = where()
    check("nothing picked: the map is where it was before the first card came", same(v0, back0), [v0, back0])

    # a space at the map's right, where the card stands: the map slides it clear, the least distance, eased, the zoom as it was.
    # On a wide screen the fitted farm may stand clear of where the card comes: zoomed in about the map's left edge until a space is there
    def under_card():
        js("A.select(null); LRFMap.fit(); return null;"); settled()
        # each wheel step's zoom is eased: the spaces are read only once the map has stopped (wait() settles from 300 ms). Read
        # while it still moved, a slow runner wheeled on past the space, or clicked where the space had been (#286)
        for _ in range(14):
            got = js(SPACES)["right"]
            if got: return got
            m0 = js("const m = $('mapView').getBoundingClientRect(); return { x: Math.round(m.left + 30), y: Math.round(m.top + m.height / 2) };")
            page.mouse.move(m0["x"], m0["y"]); page.mouse.wheel(0, -160); settled()
        return None
    subj["right"] = under_card()
    check("the map has a space in plain view in its left half and one at its right, where the card stands, for the check to click", bool(subj["plain"]) and bool(subj["right"]), subj)
    ON_RIGHT = (f"const c = card(), el = document.querySelector('#map [data-bed=\"{subj['right']['id']}\"] .bed-base');" if subj["right"] else "const c = card(), el = null;") + \
        " if (!c || !el) return null; const r = c.getBoundingClientRect(), b = el.getBoundingClientRect(); return { gap: Math.round(r.left - b.right), over: b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom };"
    v1 = where(); mid = None; slid = None
    if subj["right"]:
        # every frame's view, recorded from before the click (a recorder started after the click returns can first see the slide
        # already landed, Codex on #146): an eased slide has frames strictly between where it was and where it stops; a jump has none
        page.evaluate("() => { window.__frames = []; const f = () => { window.__frames.push(LRFMap.view().x); if (window.__frames.length < 120) requestAnimationFrame(f); }; requestAnimationFrame(f); }")
        page.mouse.click(subj["right"]["x"], subj["right"]["y"])
        wait(700)
        # on a loaded runner the slide (and the card's own arrival) can still be moving at 700 ms (#286): measured once the view and
        # the card have held still over three looks 120 ms apart, for at most 3 s more
        last, still = None, 0
        for _ in range(25):
            now = [where()["x"], js(ON_RIGHT)]
            still = still + 1 if now == last else 0
            if still >= 2:
                break
            last = now
            wait(120)
        slid = {**where(), **(js(ON_RIGHT) or {})}
        xs = page.evaluate("() => window.__frames")
        between = [x for x in xs if slid["x"] + 1 < x < v1["x"] - 1]
        mid = {"x": between[0], "frames": len(xs), "between": len(between)} if between else {"x": None, "frames": len(xs), "between": 0}
    check("a space the card would cover: the map slides it out from under the card, only as far as it must (a gap of 36 px), and keeps its zoom",
          bool(slid) and slid.get("over") is False and 30 <= slid.get("gap", -1) <= 42 and abs(slid["z"] - v1["z"]) < 1e-9 and slid["x"] < v1["x"] - 1, [subj["right"], v1, slid])
    check("the slide is eased: a moment after the click the map is on its way, neither where it was nor where it stops",
          bool(mid) and bool(slid) and mid["x"] is not None and slid["x"] + 1 < mid["x"] < v1["x"] - 1, [v1, mid, slid])
    gone = None
    if press(page, "[data-hook='card-close']", 40):
        gone = js("const l = document.querySelector('.stage > .lrf-card.leaving'); return { leaving: !!l, inert: !!l && l.inert, hooked: !!card(), presses: !!l && getComputedStyle(l).pointerEvents === 'none' };")
    wait(700)
    after = {**where(), "cards": js("return document.querySelectorAll('.stage > .lrf-card').length;")}
    check("× : the card goes with a slide, inert and with no hook on its way, then leaves the page",
          bool(gone) and gone["leaving"] and gone["inert"] and not gone["hooked"] and gone["presses"] and after["cards"] == 0, [gone, after])
    check("as the card goes the map glides back to where it was before the space was picked", same(v1, after), [v1, after])
    # moved by hand while the card is open, the map stays where the hand put it when the card goes
    hand = None
    if subj["right"]:
        page.mouse.click(subj["right"]["x"], subj["right"]["y"]); wait(700)
        g = js("""const v = $('mapView').getBoundingClientRect(), c = card() ? card().getBoundingClientRect() : v; let p = null;
          for (let y = v.top + v.height * 0.45; y < v.bottom - 120 && !p; y += 17) for (let x = v.left + 40; x < c.left - 40 && !p; x += 17) { const e = document.elementFromPoint(x, y); if (e && e.closest('#map') && !e.closest('#mapBeds > g') && !e.closest('.garden-label')) p = { x: Math.round(x), y: Math.round(y) }; }
          return p;""")
        if g:
            page.mouse.move(g["x"], g["y"]); page.mouse.down()
            for k in range(1, 11): page.mouse.move(g["x"] + 6 * k, g["y"] - 2 * k); wait(20)
            page.mouse.up(); wait(700)
            held = where(); js("A.select(null); return null;"); wait(700)
            hand = {"held": held, "after": where(), "photo": js(PHOTO_NOW)}
    def on_farm(p, tol=1.5):
        """the photo covers the map on an axis where it is the larger, and lies wholly on it where it is the smaller"""
        ax = lambda lo_gap, hi_gap, w, size: (lo_gap <= tol and hi_gap <= tol) if w >= size - tol else (lo_gap >= -tol and hi_gap >= -tol)
        return ax(p["pl"], p["pr"], p["pw"], p["mw"]) and ax(p["pt"], p["pb"], p["ph"], p["mh"])
    # where the hand left it inside the room the card gave, the card's going holds it to the farm, and no further (Codex on #146)
    check("moved by hand while the card is open: when it goes the map stays where the hand put it, held only to the farm, and does not go back to where the pick found it",
          bool(hand) and (same(hand["held"], hand["after"]) or on_farm(hand["photo"])) and abs(hand["after"]["z"] - hand["held"]["z"]) < 1e-9 and not same(hand["after"], v1), hand)
    # moved by the wheel while the card is open (not by a drag): when it goes the map stays at the wheel's zoom (the reviewer of #146)
    wheeled = None
    if subj["right"]:
        js("A.select(null); return null;"); wait(700); vw = where()
        js(f"A.select({{ type: 'bed', id: '{subj['right']['id']}' }}); return null;"); wait(700)
        c0 = js("const m = $('mapView').getBoundingClientRect(); return { x: Math.round(m.left + m.width * 0.3), y: Math.round(m.top + m.height * 0.5) };")
        page.mouse.move(c0["x"], c0["y"]); page.mouse.wheel(0, -100); wait(400)
        z1 = where(); js("A.select(null); return null;"); wait(800)
        wheeled = {"before": vw, "wheeled": z1, "after": where()}
    check("moved by the wheel while the card is open: when the card goes the map keeps the wheel's zoom and does not glide back (the reviewer of #146)",
          bool(wheeled) and abs(wheeled["after"]["z"] - wheeled["wheeled"]["z"]) < 1e-9 and abs(wheeled["after"]["z"] - wheeled["before"]["z"]) > 1e-6, wheeled)
    # Fit farm with the card open frames the farm left of it: no space under the card (the reviewer of #146)
    fitted_open = None
    subj["right"] = under_card()
    if subj["right"]:
        js(f"A.select({{ type: 'bed', id: '{subj['right']['id']}' }}); return null;"); wait(700)
        page.click("#mapFit"); wait(800)
        fitted_open = js("""const c = card(); if (!c) return null; const r = c.getBoundingClientRect(); let n = 0;
          for (const el of document.querySelectorAll('#map [data-bed] .bed-base')) { const b = el.getBoundingClientRect(); if (b.width && b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom) n++; } return { under: n };""")
        js("A.select(null); return null;"); wait(800)
    check("Fit farm pressed with the card open frames the farm in the part left of the card: no space under it (the reviewer of #146)", bool(fitted_open) and fitted_open["under"] == 0, fitted_open)
    # a space below a short card, picked: not under the card, so the map does not move (Codex on #146)
    beside = None; zoomed_in = False
    js("LRFMap.fit(); const s = document.createElement('style'); s.id = '__short'; s.textContent = '.lrf-card { max-height: 180px !important; }'; document.head.append(s); return null;"); wait(400)
    if subj["plain"]:
        js(f"A.select({{ type: 'bed', id: '{subj['plain']['id']}' }}); return null;"); wait(700)
        BELOW = """const c = card(); if (!c) return null; const r = c.getBoundingClientRect(), k = $('mapBar').getBoundingClientRect(), m = $('map').getBoundingClientRect();
          const sp = [...document.querySelectorAll('#map [data-bed]')].map(g => ({ id: g.dataset.bed, b: g.querySelector('.bed-base').getBoundingClientRect() }))
            .filter(x => x.b.width >= 6 && x.b.height >= 6 && x.b.left > r.left + 4 && x.b.right < r.right - 4 && x.b.top > r.bottom + 30 && x.b.bottom < k.top - 30)
            .filter(x => { const e = document.elementFromPoint(x.b.left + x.b.width / 2, x.b.top + x.b.height / 2); return e && e.closest('[data-bed]')?.dataset.bed === x.id; });
          if (sp[0]) return { id: sp[0].id, x: Math.round(sp[0].b.left + sp[0].b.width / 2), y: Math.round(sp[0].b.top + sp[0].b.height / 2) };
          // none there (a window so wide that the framed farm stops short of the card): where to take hold of the map, and how far to move it
          let right = -Infinity; for (const g of document.querySelectorAll('#mapBeds > g')) { const b = g.getBoundingClientRect(); if (b.width) right = Math.max(right, b.right); }
          let free = null; for (let y = m.top + m.height * 0.45; y < m.bottom - 120 && !free; y += 13) for (let x = m.left + 40; x < m.left + m.width * 0.5 && !free; x += 13) { const e = document.elementFromPoint(x, y); if (e && e.closest('#map') && !e.closest('#mapBeds > g') && !e.closest('.garden-label')) free = { x: Math.round(x), y: Math.round(y) }; }
          return { id: null, free, dx: Math.round(r.right - 8 - right) };"""
        below = js(BELOW)
        if below and not below["id"] and below["free"] and below["dx"] > 0:
            f = below["free"]; page.mouse.move(f["x"], f["y"]); page.mouse.down(); page.mouse.move(f["x"] + below["dx"], f["y"], steps=12); page.mouse.up(); wait(700)
            below = js(BELOW)
        if below and not below["id"] and below["free"]:
            # a photo smaller than the map is held in the middle of it and cannot be dragged aside (the Map study, Dec 4): zoomed in
            # until the photo is the larger, the map can be taken hold of and a space brought below the card
            f = below["free"]; page.mouse.move(f["x"], f["y"]); page.mouse.wheel(0, -400); wait(900); zoomed_in = True
            below = js(BELOW)
            if below and not below["id"] and below["free"] and below["dx"]:   # zoomed in, the spaces may now run past the card: either way
                f = below["free"]; g = max(f["x"], f["x"] - below["dx"]) if below["dx"] < 0 else f["x"]
                page.mouse.move(g, f["y"]); page.mouse.down(); page.mouse.move(g + below["dx"], f["y"], steps=12); wait(80); page.mouse.up(); wait(900)
                below = js(BELOW)
        if below and not below["id"]: below = None
        if below:
            vb = where(); page.mouse.click(below["x"], below["y"]); wait(700)
            beside = {"space": below, "before": vb, "after": where(), "sel": js("const s = S.sel, p = s && s.type === 'planting' ? eng.planting(s.id) : null; return s ? (p ? p.bedId : s.id) : null;")}
    # the card then grows over it where it stands (its full height again, as a section or a bed's row opening makes it): the space is moved clear
    js("document.getElementById('__short').remove(); return null;"); wait(900)
    grew = js(f"""const c = card(), el = document.querySelector('#map [data-bed="{beside['space']['id'] if beside else ''}"] .bed-base'); if (!c || !el) return null;
      const r = c.getBoundingClientRect(), b = el.getBoundingClientRect(); return {{ h: Math.round(r.height), over: b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom }};""") if beside else None
    js("A.select(null); return null;"); wait(600)
    if zoomed_in: js("LRFMap.fit(); return null;"); wait(500)
    check("a space below a short card, picked: it is not under the card, so the map does not move (Codex on #146)",
          bool(beside) and beside["sel"] == beside["space"]["id"] and same(beside["before"], beside["after"]), beside)
    check("the card then grown over that space where it stands: the space is moved clear of it (Codex on #146, 6f8c670)",
          bool(grew) and grew["over"] is False and grew["h"] > 200, grew)
    # a pick made while the card is on its way out takes it back: one card in the page, never two
    twice = None
    if subj["right"]:
        js(f"A.select({{ type: 'bed', id: '{subj['right']['id']}' }}); return null;"); wait(600)
        if press(page, "[data-hook='card-close']", 30):
            COUNT = "return { n: document.querySelectorAll('.stage > .lrf-card').length, leaving: document.querySelectorAll('.stage > .lrf-card.leaving').length, kind: card() && card().dataset.kind, sel: S.sel && S.sel.id };"
            soon = js(f"A.select({{ type: 'bed', id: '{BED}' }}); return new Promise(ok => requestAnimationFrame(() => ok((() => {{ {COUNT} }})())));"); wait(600)
            twice = {**js(COUNT), "soon": soon}
    check("a bed picked while the last card is on its way out: one card in the page, the bed's, at once and after, and none left leaving", bool(twice) and twice["soon"]["n"] == 1 and twice["n"] == 1 and twice["leaving"] == 0 and twice["kind"] == "bed" and twice["sel"] == BED, twice)

    # panned into the room the card gives at the right, then the card closed: the map is held to the farm again (Codex on #146)
    roomy = None
    if subj["right"]:
        js(f"A.select({{ type: 'bed', id: '{subj['right']['id']}' }}); return null;"); wait(700)
        g3 = js("""const v = $('mapView').getBoundingClientRect(), c = card() ? card().getBoundingClientRect() : v; let p = null;
          for (let y = v.top + v.height * 0.45; y < v.bottom - 120 && !p; y += 17) for (let x = c.left - 60; x > v.left + 40 && !p; x -= 17) { const e = document.elementFromPoint(x, y); if (e && e.closest('#map') && !e.closest('#mapBeds > g') && !e.closest('.garden-label')) p = { x: Math.round(x), y: Math.round(y) }; }
          return p;""")
        if g3:
            page.mouse.move(g3["x"], g3["y"]); page.mouse.down()
            for k in range(1, 16): page.mouse.move(g3["x"] - 60 * k, g3["y"]); wait(20)
            page.mouse.up(); wait(700)
            open_ = js(PHOTO_NOW); js("A.select(null); return null;"); wait(800)
            roomy = {"open": open_, "closed": js(PHOTO_NOW)}
    check("panned into the room the card gives at the right, then the card closed: the map is held to the farm again, the photo's right edge no further in than the map's (Codex on #146)",
          # on a screen so wide that the photo already lies clear of the card, the card gives no room and there is nothing to take back
          bool(roomy) and (roomy["open"]["pr"] > 1.5 + max(0, roomy["open"]["mw"] - roomy["open"]["pw"]) or roomy["open"]["pw"] <= roomy["open"]["mw"] - 420) and on_farm(roomy["closed"]), roomy)

    # moved clear, then the Timeline, and nothing picked there: back on the Map, the map is where the pick found it (Codex on #146)
    away = None
    subj["right"] = under_card()
    if subj["right"]:
        before = where()
        js(f"A.select({{ type: 'bed', id: '{subj['right']['id']}' }}); return null;"); wait(700)
        moved = where()
        js("A.setView('timeline'); return null;"); wait(400); js("A.select(null); return null;"); wait(400)
        js("A.setView('map'); return null;"); wait(800)
        away = {"before": before, "moved": moved, "after": where()}
    check("a space moved clear of the card, then the Timeline, nothing picked there: back on the Map, the map is where the pick found it (Codex on #146)",
          bool(away) and not same(away["before"], away["moved"]) and same(away["before"], away["after"]), away)

    # the map held to the farm: a drag past the photo's edge gives a little and springs back; zoomed out, the whole photo and no further
    js("A.select(null); LRFMap.fit(); return null;"); wait(700)
    PHOTO = "const p = $('mapPhoto').getBoundingClientRect(), m = $('map').getBoundingClientRect(); return { pl: p.left - m.left, pr: m.right - p.right, pt: p.top - m.top, pb: m.bottom - p.bottom, pw: p.width, ph: p.height, mw: m.width, mh: m.height, photo: !!S.mapImageUrl && $('mapPhoto').style.display !== 'none' };"
    def covers(p, tol=1.5):
        """the photo covers the map on an axis where it is the larger, and lies wholly on it where it is the smaller"""
        ok_x = (p["pl"] <= tol and p["pr"] <= tol) if p["pw"] >= p["mw"] - tol else (p["pl"] >= -tol and p["pr"] >= -tol)
        ok_y = (p["pt"] <= tol and p["pb"] <= tol) if p["ph"] >= p["mh"] - tol else (p["pt"] >= -tol and p["pb"] >= -tol)
        return ok_x and ok_y
    fitted = js(PHOTO); fit_z = js("return LRFMap.zoom();")
    g2 = js("""const v = $('mapView').getBoundingClientRect(); let p = null; for (let y = v.top + v.height * 0.4; y < v.bottom - 120 && !p; y += 17) for (let x = v.left + 40; x < v.left + v.width * 0.5 && !p; x += 17) { const e = document.elementFromPoint(x, y); if (e && e.closest('#map') && !e.closest('#mapBeds > g') && !e.closest('.garden-label')) p = { x: Math.round(x), y: Math.round(y) }; } return p;""")
    # dragged to the right: free until the photo's right edge meets the map's (smaller) or its left edge does (larger), then 400 px past
    # (a photo smaller than the map is held in the middle of it, the Map study of Dec 4: no free travel, it gives from the first pixel)
    small = bool(fitted) and fitted["pw"] < fitted["mw"] - 1.5
    slack = (0 if small else -fitted["pl"]) if fitted else 0
    DX = slack + 400
    pulled = sprung = None
    if g2:
        page.mouse.move(g2["x"], g2["y"]); page.mouse.down()
        for k in range(1, 16): page.mouse.move(g2["x"] + DX * k / 15, g2["y"]); wait(20)
        pulled = js(PHOTO); page.mouse.up(); wait(700); sprung = js(PHOTO)
    check("the map as the page fits it holds the farm photo edge to edge, or wholly on the map where the photo is the smaller", fitted["photo"] and covers(fitted), fitted)
    check("dragged 400 px past the photo's edge the map gives a little, not all, and springs back when let go, the photo's edge at the map's (or the photo in the middle of a map wider than it)",
          bool(pulled) and slack + 40 <= pulled["pl"] - fitted["pl"] <= slack + 300 and covers(sprung) and (abs(sprung["pl"] - sprung["pr"]) <= 1.5 if small else (abs(sprung["pl"]) <= 1.5 or abs(sprung["pr"]) <= 1.5)), [fitted, pulled, sprung])
    # the same drag cancelled part way (a touch interrupted, the pointer lost) springs back as well (Codex on #146)
    cancelled = None
    if g2:
        page.mouse.move(g2["x"], g2["y"]); page.mouse.down()
        for k in range(1, 16): page.mouse.move(g2["x"] + DX * k / 15, g2["y"]); wait(20)
        held_out = js(PHOTO)
        js("$('map').dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true })); return null;"); wait(700)
        cancelled = {"out": held_out, "after": js(PHOTO)}; page.mouse.up(); wait(300)
    check("a drag past the photo's edge that is cancelled part way springs back too (Codex on #146)",
          bool(cancelled) and cancelled["out"]["pl"] > sprung["pl"] + 20 and covers(cancelled["after"]), cancelled)
    for _ in range(12): page.mouse.move(g2["x"] if g2 else 600, g2["y"] if g2 else 500); page.mouse.wheel(0, 900); wait(40)
    wait(700); out = js(PHOTO); out_z = js("return LRFMap.zoom();")
    # the floor is the whole photo with 48 px of paper about it on the axis that holds it, in the middle of the map, or Fit farm's own
    # view of every space where that is the further out (a wide, short window). The wheel may pass it a little and is brought back.
    EDGE = 96
    check("zoomed out as far as the wheel goes: the whole photo in the middle of the map with a margin of paper about it, or Fit farm's own view where that is further out, and no further",
          covers(out) and out["pw"] <= out["mw"] - EDGE + 1.5 and out["ph"] <= out["mh"] - EDGE + 1.5 and abs(out["pl"] - out["pr"]) <= 1.5 and abs(out["pt"] - out["pb"]) <= 1.5
          and (abs(out["pw"] - (out["mw"] - EDGE)) <= 1.5 or abs(out["ph"] - (out["mh"] - EDGE)) <= 1.5 or abs(out_z - fit_z) < 1e-6), [out, out_z, fit_z])
    # zoomed all the way out on the photo, the photo hidden: the view is held to the beds at once, not left tiny in blank paper (Codex on #146)
    page.click("#mapPhotoToggle"); wait(500)
    BARE = ("""const m = $('map').getBoundingClientRect(); let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
      for (const g of document.querySelectorAll('#mapBeds > g')) { const x = g.getBoundingClientRect(); if (!x.width) continue; l = Math.min(l, x.left); t = Math.min(t, x.top); r = Math.max(r, x.right); b = Math.max(b, x.bottom); }
      return { inside: l >= m.left - 1.5 && r <= m.right + 1.5 && t >= m.top - 1.5 && b <= m.bottom + 1.5, fw: (r - l) / m.width, fh: (b - t) / m.height, photo: $('mapPhoto').style.display };""")
    bare = js(BARE)
    page.click("#mapPhotoToggle"); wait(500)
    # the photo hidden while a zoom glides: the bounds are taken again when it lands (Codex on #146)
    js("LRFMap.fit(); return null;"); wait(400)
    for _ in range(12): page.mouse.move(g2["x"] if g2 else 600, g2["y"] if g2 else 500); page.mouse.wheel(0, 900); wait(40)
    wait(300); js("$('mapZoomOut').click(); $('mapPhotoToggle').click(); return null;"); wait(900)
    bare2 = js(BARE)
    page.click("#mapPhotoToggle"); wait(500)
    check("the photo hidden while a zoom is still gliding: once it lands the beds fill most of the map, every one in view (Codex on #146)",
          bare2["photo"] == "none" and bare2["inside"] and max(bare2["fw"], bare2["fh"]) >= 0.6, bare2)
    check("zoomed all the way out with the photo, then the photo hidden: the beds fill most of the map at once, every one in view (Codex on #146)",
          bare["photo"] == "none" and bare["inside"] and max(bare["fw"], bare["fh"]) >= 0.6, bare)
    # the other way: the photo hidden, the map zoomed out as far as the beds allow, which is further out than the photo allows; the photo
    # shown again: the map is held to the photo at once, and so when it is shown while a zoom glides (Codex on #146)
    page.click("#mapPhotoToggle"); wait(500); js("LRFMap.fit(); return null;"); wait(400)
    for _ in range(12): page.mouse.move(g2["x"] if g2 else 600, g2["y"] if g2 else 500); page.mouse.wheel(0, 900); wait(40)
    wait(300); low_z = js("return LRFMap.zoom();")
    page.click("#mapPhotoToggle"); wait(500); shown = {**js(PHOTO), "z": js("return LRFMap.zoom();"), "low_z": low_z, "floor": min(out_z, fit_z)}
    page.click("#mapPhotoToggle"); wait(500)
    for _ in range(12): page.mouse.move(g2["x"] if g2 else 600, g2["y"] if g2 else 500); page.mouse.wheel(0, 900); wait(40)
    wait(300); page.click("#mapZoomIn"); wait(500)
    js("$('mapZoomOut').click(); $('mapPhotoToggle').click(); return null;"); wait(900)
    shown2 = {**js(PHOTO), "z": js("return LRFMap.zoom();"), "low_z": low_z, "floor": min(out_z, fit_z)}
    # held to the photo: on the map as the photo's bounds ask, and zoomed in again from where the beds' bounds let it go, as far as the
    # wheel's floor with the photo (the photo meeting the map's edges, or Fit farm's view where that is further out)
    held_to = lambda p: covers(p) and p["z"] > p["low_z"] + 1e-6 and p["z"] >= p["floor"] - 1e-6
    check("zoomed out further than the photo allows while it is hidden, then the photo shown: the map is held to the photo at once, zoomed in again as far as the photo asks (Codex on #146)",
          shown["photo"] and low_z < min(out_z, fit_z) - 1e-6 and held_to(shown), shown)
    check("the photo shown while a zoom out past it is still gliding: once the zoom lands the map is held to the photo (Codex on #146)",
          shown2["photo"] and held_to(shown2), shown2)
    SHEET = ("""const sh = $('mapSheet'), m = $('map'), a = sh.getBoundingClientRect(), p = $('mapPhoto').getBoundingClientRect(), s = getComputedStyle(sh).boxShadow;
      const blurs = [...s.matchAll(/(-?[\\d.]+)px (-?[\\d.]+)px (-?[\\d.]+)px/g)].map(x => +x[3]);
      return { fits: Math.abs(a.left - p.left) < 1.5 && Math.abs(a.top - p.top) < 1.5 && Math.abs(a.width - p.width) < 1.5 && Math.abs(a.height - p.height) < 1.5, shown: getComputedStyle(sh).display !== 'none', blur: Math.max(0, ...blurs), dots: getComputedStyle(m).backgroundImage, under: getComputedStyle(sh).position === 'absolute' && sh.nextElementSibling === m };""")
    sheet = js(SHEET)
    # and again zoomed in and moved: the sheet follows the photo (the reviewer of #146: an svg has no offsetLeft)
    s0 = js("const m = $('map').getBoundingClientRect(); return { x: Math.round(m.left + m.width * 0.4), y: Math.round(m.top + m.height * 0.5) };")
    page.mouse.move(s0["x"], s0["y"])
    for _ in range(4): page.mouse.wheel(0, -200); wait(80)
    page.mouse.down(); page.mouse.move(s0["x"] - 90, s0["y"] - 40, steps=8); page.mouse.up(); wait(600)
    moved_sheet = js(SHEET)
    check("the photo lies on the page as a sheet: exactly under the photo, zoomed out or zoomed in and moved, the planner's plain paper around it, a soft shadow of 32 px under it at any zoom, no dotted ground",
          sheet["fits"] and moved_sheet["fits"] and sheet["shown"] and sheet["blur"] >= 24 and sheet["dots"] == "none" and sheet["under"], [sheet, moved_sheet])
    js("LRFMap.fit(); return null;"); wait(500)
    # Put a bed under the map's tools but wholly above the card. Moving down alone would put it behind the card.
    # Measured on a day's map, as these were written (the map opens on the whole season since Dec 12, 2026; the tools' row is then a little wider)
    js("LRFMap.wholeSeason(false); LRFMap.fit(); return null;"); wait(400)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(700)
    col = js("const r = card() ? card().getBoundingClientRect() : null; return r ? { l: r.left, t: r.top } : null;")
    js("A.select(null); return null;"); wait(800); js("LRFMap.fit(); return null;"); wait(500)
    TOP = """const [column, id] = arg, m = $('map').getBoundingClientRect(), lens = document.querySelector('.map-tools').getBoundingClientRect();
      const photo = $('mapPhoto').getBoundingClientRect(), x = (lens.left + lens.right) / 2;
      const bed = key => {
        const shape = LRFMap.element(key)?.querySelector('.bed-base');
        if (!shape) return null;
        const r = shape.getBoundingClientRect(), y = Math.min((lens.top + lens.bottom) / 2, column.t - r.height / 2 - 16);
        const dx = x - (r.left + r.right) / 2, dy = y - (r.top + r.bottom) / 2;
        const under = lens.left < r.right && lens.right > r.left && lens.top < r.bottom && lens.bottom > r.top;
        const fits = r.width >= 6 && r.height >= 6 && r.width < 150 && y > lens.top + 3 && x + r.width / 2 > column.l + 4 &&
          photo.left + dx <= m.left + 2 && photo.right + dx >= m.right - 2 && photo.top + dy <= m.top + 2 && photo.bottom + dy >= m.bottom - 2;
        return { id: key, dx, dy, fits, under, above: r.bottom < column.t - 12, inColumn: r.right > column.l + 4 };
      };
      const beds = column ? (id ? [bed(id)] : LRFMap.spaces().filter(key => !eng.isPool(eng.bedOf(key))).map(bed)) : [];
      const candidate = id ? beds[0] : beds.filter(b => b && b.fits).sort((a,b) => Math.hypot(a.dx,a.dy) - Math.hypot(b.dx,b.dy))[0];
      return { candidate: candidate || null, x: (m.left + m.right) / 2, y: (m.top + m.bottom) / 2 };"""

    def bare_map_point(dx=0, dy=0):
        return js("""const [dx, dy] = arg, m = $('map').getBoundingClientRect();
          for (let y = m.top + m.height * 0.45; y < m.bottom - 120; y += 13) {
            for (let x = m.left + 40; x < m.left + m.width * 0.5; x += 13) {
              if (x + dx < m.left + 12 || x + dx > m.right - 12 || y + dy < m.top + 12 || y + dy > m.bottom - 12) continue;
              const el = document.elementFromPoint(x, y);
              if (el?.closest('#map') && !el.closest('#mapBeds > g, .garden-label')) return { x: Math.round(x), y: Math.round(y) };
            }
          } return null;""", [dx, dy])

    def lens_pick():
        scene = js(TOP, [col, None])
        for _ in range(12):
            if scene["candidate"]: break
            page.mouse.move(scene["x"], scene["y"]); page.mouse.wheel(0, -160); settled(); scene = js(TOP, [col, None])
        topped = scene["candidate"]
        if topped:
            for _ in range(12):
                if abs(topped["dx"]) < 6 and abs(topped["dy"]) < 6: break
                dx, dy = (max(-300, min(300, topped[k])) for k in ("dx", "dy"))
                start = bare_map_point(dx, dy)
                if not start: break
                x, y = start["x"], start["y"]
                page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + dx, y + dy, steps=12); page.mouse.up(); settled()
                topped = js(TOP, [col, topped["id"]])["candidate"]
        cleared = None; zoom_before = None
        in_place = topped and topped["under"] and topped["above"] and topped["inColumn"]
        if in_place:
            zoom_before = js("return LRFMap.zoom();")
            js("A.select({type: 'bed', id: arg});", topped["id"]); settled()
            cleared = js("""const b = LRFMap.element(arg).querySelector('.bed-base').getBoundingClientRect(), c = card();
              const overlaps = r => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top;
              return { under: [document.querySelector('.map-tools')].some(el => el && overlaps(el.getBoundingClientRect())),
                behind: c && overlaps(c.getBoundingClientRect()), card: !!c, zoom: LRFMap.zoom() };""", topped["id"])
            js("A.select(null); return null;"); settled()
        return topped, cleared, in_place, zoom_before
    topped, cleared, in_place, zoom_before = lens_pick()
    check("a space under the map's tools, picked: the map brings it below them, though the farm already fills the map, and not behind the card (Codex on #146)",
          in_place and cleared and cleared["card"] and not cleared["under"] and not cleared["behind"] and abs(cleared["zoom"] - zoom_before) < 1e-6, [topped, cleared])
    # the same with the map's tools narrowed, so the move left that clears the card also takes the space out from under them: the two moves
    # must not undo each other and leave it behind the card (Codex on #146, 86b4ab5)
    js("const s = document.createElement('style'); s.id = '__lens'; s.textContent = '.map-tools { max-width: 150px !important; overflow: hidden !important; }'; document.head.append(s); LRFMap.fit(); return null;"); wait(600)
    n_topped, n_cleared, n_in_place, n_zoom = lens_pick()
    js("document.getElementById('__lens').remove(); LRFMap.fit(); return null;"); wait(500)
    check("the tools narrowed, a space under them and wholly above the card, picked: moved down and left together, under neither and not behind the card (Codex on #146, 86b4ab5)",
          n_in_place and n_cleared and n_cleared["card"] and not n_cleared["under"] and not n_cleared["behind"] and abs(n_cleared["zoom"] - n_zoom) < 1e-6, [n_topped, n_cleared])
    # while a space is picked the map may be held lower by the height of its tools, so that a space under them can come below them:
    # the map zoomed until the photo is taller than it, a space picked, the map dragged down past the photo's top and let go
    js("LRFMap.fit(); return null;"); wait(400)
    held_low = None
    tall = js("const m = $('map').getBoundingClientRect(); return { x: Math.round(m.left + m.width * 0.3), y: Math.round(m.top + m.height * 0.5) };")
    for _ in range(10):
        if js("const p = $('mapPhoto').getBoundingClientRect(), m = $('map').getBoundingClientRect(); return p.top < m.top - 80 && p.bottom > m.bottom + 80;"): break
        page.mouse.move(tall["x"], tall["y"]); page.mouse.wheel(0, -200); wait(250)
    if subj["plain"]:
        js(f"A.select({{ type: 'bed', id: '{subj['plain']['id']}' }}); return null;"); wait(800)
        f = bare_map_point()
        if f:
            # the page selected as Ctrl+A selects it: a press on the map then starts the browser's own drag, which the map must refuse, or
            # the browser takes the pointer and the pan stops part way (GPT Zoom Out on #146: a real selection, and the drag seen to start)
            js("document.activeElement && document.activeElement.blur && document.activeElement.blur(); window.__drags = []; window.addEventListener('dragstart', e => window.__drags.push({ trusted: e.isTrusted, refused: e.defaultPrevented }));  return null;")
            page.keyboard.press("Control+A")
            pre = js(PHOTO)["pt"]; page.mouse.move(f["x"], f["y"]); page.mouse.down(); page.mouse.move(f["x"], f["y"] + 350, steps=7); mid = js(PHOTO)["pt"]
            page.mouse.move(f["x"], f["y"] + 700, steps=7); page.mouse.up(); wait(800)
            top_room = js("const t = document.querySelector('.map-tools').getBoundingClientRect().bottom, m = $('map').getBoundingClientRect(); return Math.round(t - m.top);")
            held_low = {**js(PHOTO), "tools": top_room, "before": pre, "mid": mid, "drags": js("return window.__drags;")}
            js("getSelection().removeAllRanges(); return null;")
        js("A.select(null); return null;"); wait(800)
    check("a space picked, the page selected with Ctrl+A, the map dragged down past the photo's top: the browser's own drag starts and is refused, the map pans all the way, then springs back to hold the photo's top lower by about the tools' height, room for a space under them (Codex on #146)",
          bool(held_low) and any(d["trusted"] and d["refused"] for d in held_low["drags"]) and held_low["mid"] > held_low["before"] + 80 and held_low["pt"] > 0.5 * held_low["tools"] and held_low["pt"] < held_low["tools"] + 60, held_low)
    js("LRFMap.fit(); return null;"); wait(500)

    # the map's key opened with a card open: the card is placed again above it, and the key's "Less" can be pressed (GPT Zoom Out on #146)
    js("A.setDate(new Date(A.planYear(), 5, 15)); A.select(null); LRFMap.fit(); return null;"); wait(700)   # the plan opens on its first sowing day now; the key has chips once beds are planted, mid-June
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(700)
    KEY = """const c = card(), k = $('mapBar').getBoundingClientRect(), b = $('legendMore'), r = c ? c.getBoundingClientRect() : null, q = b.getBoundingClientRect();
      const e = q.width ? document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2) : null;
      return { shown: !b.hidden && q.width > 0, open: b.getAttribute('aria-expanded'), gap: r ? Math.round(k.top - r.bottom) : null, reach: !!e && (e === b || b.contains(e)) };"""
    key_shut = js(KEY); key_open = None
    if key_shut["shown"]:
        page.click("#legendMore"); wait(400); key_open = js(KEY)
        if key_open["reach"]: page.click("#legendMore"); wait(300)
        else: js("$('legendMore').click(); return null;"); wait(300)
    check("the map's key opened with a card open: the card stands above the opened key, and its Less can be pressed (GPT Zoom Out on #146)",
          bool(key_open) and key_open["open"] == "true" and key_open["gap"] is not None and key_open["gap"] >= 4 and key_open["reach"], [key_shut, key_open])
    js("A.select(null); return null;"); wait(600)
    # 720 wide: the widest space under the card that still fits in the clear part left of it is brought clear, with what gap there is (GPT Zoom Out on #146)
    page.set_viewport_size({"width": 720, "height": 900}); wait(600); js("LRFMap.fit(); return null;"); wait(500)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(700)
    narrow_room = js("""const c = card(), m = $('map').getBoundingClientRect(); if (!c) return null; const r = c.getBoundingClientRect(); return { l: r.left, t: r.top, b: r.bottom, clear: r.left - 12 - (m.left + 12) };""")
    js("A.select(null); return null;"); wait(700); js("LRFMap.fit(); return null;"); wait(500)
    tight = None
    if narrow_room:
        cand = js(f"""const C = {json.dumps(narrow_room)}, m = $('map').getBoundingClientRect();
          const list = S.plan.beds.filter(b => b.active !== false && !eng.isPool(b)).map(b => ({{ id: b.id, el: document.querySelector(`#map [data-bed="${{b.id}}"] .bed-base`) }})).filter(x => x.el).map(x => ({{ id: x.id, r: x.el.getBoundingClientRect() }}))
            .filter(x => x.r.width >= 6 && x.r.height >= 6 && x.r.right > C.l + 4 && x.r.top > C.t + 4 && x.r.bottom < C.b - 4 && x.r.width < C.clear - 2).sort((a, b) => b.r.width - a.r.width);
          return list.length ? {{ id: list[0].id, w: Math.round(list[0].r.width) }} : null;""")
        if cand:
            js(f"A.select({{ type: 'bed', id: '{cand['id']}' }}); return null;"); wait(900)
            tight = {**cand, "clear": round(narrow_room["clear"]), **js(f"""const c = card(), b = document.querySelector('#map [data-bed="{cand['id']}"] .bed-base').getBoundingClientRect(), r = c.getBoundingClientRect(), m = $('map').getBoundingClientRect();
              return {{ over: b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom, left: Math.round(b.left - m.left), gap: Math.round(r.left - b.right) }};""")}
            js("A.select(null); return null;"); wait(700)
    page.set_viewport_size({"width": 1280, "height": 960}); wait(700); js("LRFMap.fit(); return null;"); wait(500)
    check("720 wide, the widest space under the card that fits left of it, picked: it is brought clear of the card, inside the map (GPT Zoom Out on #146)",
          bool(tight) and tight["over"] is False and tight["left"] >= 0, tight)
    # below 1200 wide the card floats under the map's tools over the map, as it does wider, and the map keeps its width
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
    page.set_viewport_size({"width": 1100, "height": 960}); wait(500)
    narrow = js("""const c = card(), s = document.querySelector('.stage'), v = $('mapView').getBoundingClientRect(), t = document.querySelector('.map-tools').getBoundingClientRect(), r = c ? c.getBoundingClientRect() : null;
      return { card: !!c, pad: getComputedStyle(s).paddingRight, over: r ? r.left < v.right && r.right <= v.right + 1 : null, under: r ? r.top >= t.bottom : null, mapW: Math.round(v.width) };""")
    check("below 1200 wide the card floats under the map's tools over the map, and the map keeps the stage's width (Codex on #85)", narrow["card"] and narrow["pad"] == "0px" and narrow["over"] and narrow["under"] and narrow["mapW"] > 700, narrow)
    # a window made narrower and wider with a space picked just left of the card: narrower, the card would come over it unless the
    # map moves it clear; the map framed when it was picked is not framed again (it keeps its zoom, which the farm's bounds allow)
    resized = None; kept = None
    page.set_viewport_size({"width": 1480, "height": 960}); js("A.select(null); return null;"); wait(800); js("LRFMap.fit(); return null;"); wait(500)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(700)
    wide_card = js("const r = card() ? card().getBoundingClientRect() : null; return r ? { l: r.left, t: r.top, b: r.bottom } : null;")
    # Fit farm pressed with the card open, nothing moved since: narrower, the map is not framed again and keeps its zoom
    page.click("#mapFit"); wait(800); held = js("return LRFMap.view();")
    page.set_viewport_size({"width": 1280, "height": 960}); wait(900); kept = [held, js("return LRFMap.view();")]
    page.set_viewport_size({"width": 1480, "height": 960}); wait(700)
    js("A.select(null); return null;"); wait(800); js("LRFMap.fit(); return null;"); wait(500)
    if wide_card:
        right_id = js(f"""const m = $('map').getBoundingClientRect(), top = document.querySelector('.map-tools').getBoundingClientRect().bottom, C = {json.dumps(wide_card)};
          const list = S.plan.beds.filter(b => b.active !== false && !eng.isPool(b)).map(b => ({{ id: b.id, el: document.querySelector(`#map [data-bed="${{b.id}}"] .bed-base`) }})).filter(x => x.el).map(x => ({{ id: x.id, r: x.el.getBoundingClientRect() }}))
            .filter(x => x.r.width >= 6 && x.r.height >= 6 && x.r.width < 120 && x.r.right > C.l + 4 && x.r.top > Math.max(top, C.t) + 8 && x.r.bottom < C.b - 8 && x.r.bottom < m.bottom - 60);
          list.sort((a, b) => a.r.left - b.r.left); return list.length ? list[0].id : null;""")
        if right_id:
            AT = f"""const c = card(), el = document.querySelector('#map [data-bed="{right_id}"] .bed-base'); if (!c || !el) return null; const r = c.getBoundingClientRect(), b = el.getBoundingClientRect();
              return {{ left: Math.round(r.left), right: Math.round(b.right), over: b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom }};"""
            js(f"A.select({{ type: 'bed', id: '{right_id}' }}); return null;"); wait(800); wide = js(AT)
            page.set_viewport_size({"width": 1280, "height": 960}); wait(900); two = js(AT)
            page.set_viewport_size({"width": 1480, "height": 960}); wait(900); one = js(AT)
            # narrowed while the pick's own glide is still going: where the glide lands, it is not under the card (Codex on #146, abe414d)
            js("A.select(null); return null;"); wait(800); js("LRFMap.fit(); return null;"); wait(500)
            # the map narrowed a few frames into the glide, from inside the page, so the change lands while the glide is surely going
            js(f"""A.select({{ type: 'bed', id: '{right_id}' }}); return new Promise(ok => {{ let n = 0; const f = () => {{ if (++n < 4) return requestAnimationFrame(f);
              const s = document.createElement('style'); s.id = '__narrow'; s.textContent = '.stage {{ margin-right: 200px !important; }}'; document.head.append(s); ok(null); }}; requestAnimationFrame(f); }});""")
            wait(900); glid = js(AT); js("document.getElementById('__narrow').remove(); return null;"); wait(700)
            resized = {"id": right_id, "wide": wide, "narrow": two, "wide again": one, "narrowed mid-glide": glid}
    page.set_viewport_size({"width": 1280, "height": 960}); wait(700)
    check("a space picked just left of the card, the window made narrower, so the card would come over it, and wider again: it is never left under the card (Codex on #85)",
          bool(resized) and all(resized[k] and resized[k]["over"] is False for k in ("wide", "narrow", "wide again", "narrowed mid-glide")) and resized["wide"]["right"] > resized["narrow"]["left"], resized)
    check("Fit farm pressed with a card open, then the window made narrower: the farm is not framed again, the map keeps its zoom",
          bool(kept) and abs(kept[0]["z"] - kept[1]["z"]) < 1e-6, kept)
    # the same with a planting picked: a window made wider asks the map to move the planting's bed clear, as it does for a bed picked (Codex on #85, on 4cf52d7)
    page.set_viewport_size({"width": 1100, "height": 960}); wait(500)
    js(f"A.select({{ type: 'planting', id: '{PID}' }}); return null;"); wait(500)
    js("window.__asked = []; const o = LRFMap.revealBed; window.__putBack = () => { LRFMap.revealBed = o; }; LRFMap.revealBed = function (id) { window.__asked.push(id); return o.apply(this, arguments); }; return null;")
    page.set_viewport_size({"width": 1280, "height": 960}); wait(900)
    asked = js("const a = window.__asked; window.__putBack(); return { asked: a, kind: card() && card().dataset.kind, sel: S.sel && S.sel.type + ':' + S.sel.id };")
    check("a planting picked: the window made wider asks the map to move the planting's bed clear of the card (Codex on #85)",
          asked["asked"] and set(asked["asked"]) == {BED} and asked["kind"] == "planting" and asked["sel"] == "planting:" + PID, asked)
    # a length being typed in the card when the window narrows past 1200: the card is placed again, not drawn again, so the box keeps
    # what is typed and the keyboard, and gives it to the planting when it is left (Codex on #85, on 84db107)
    typed = js(f"const p = eng.planting('{PID}'), r = eng.calc(p); let n = Math.round(r.cap * 0.3); if (Math.abs(n - r.physicalLength) < 1) n = Math.round(r.cap * 0.7); return String(Math.max(1, n));")
    if not page.locator("[data-hook='card-length']").count(): press(page, "[data-hook='card-row'][data-row='share'] .card-row-head", 300)
    page.locator("[data-hook='card-length']").click(); page.keyboard.press("Control+A"); page.keyboard.type(typed); wait(150)
    was = js(f"window.__box = hook('card-length'); return rec('{PID}');")
    page.set_viewport_size({"width": 1100, "height": 960}); wait(500)
    mid = js(f"const b = window.__box; return {{ same: !!b && b.isConnected && b === hook('card-length'), focus: document.activeElement === b, value: b ? b.value : null, held: rec('{PID}') === arg }};", was)
    page.keyboard.press("Tab"); wait(500)
    left = js(f"return {{ moved: rec('{PID}') !== arg, box: hook('card-length') ? hook('card-length').value : null }};", was)
    js("A.undo(); return null;"); wait(400)
    check("a length typed in the card and not yet left is kept when the window narrows past 1200: the same box, with the keyboard, and given to the planting when it is left (Codex on #85)",
          mid["same"] and mid["focus"] and mid["value"] == typed and mid["held"] and left["moved"] and left["box"] == typed, [typed, mid, left])
    # a bench, a tower or containers clicked with no card open: the card comes and the map is asked to keep that space clear of it, as a bed (Codex on #85)
    page.set_viewport_size({"width": 1280, "height": 960}); js("A.select(null); LRFMap.fit(); return null;"); wait(700)
    sp = js("""const v = $('mapView').getBoundingClientRect(), t = document.querySelector('.map-tools').getBoundingClientRect(), k = $('mapBar').getBoundingClientRect();
      const list = S.plan.beds.filter(b => b.active !== false && !eng.isSoilBed(b) && !eng.isPool(b)).map(b => ({ id: b.id, el: document.querySelector(`#map [data-bed="${b.id}"] .bed-base`) })).filter(x => x.el)
        .map(x => { const r = x.el.getBoundingClientRect(); return { id: x.id, kind: eng.spaceKind(eng.bedOf(x.id)), w: r.width, h: r.height, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), t: r.top, b: r.bottom }; })
        .filter(x => x.w >= 12 && x.h >= 12 && x.t > t.bottom + 50 && x.b < k.top - 10).filter(x => { const e = document.elementFromPoint(x.x, x.y); return e && e.closest('[data-bed]')?.dataset.bed === x.id; }).sort((a, b) => b.x - a.x);
      return list[0] || null;""")
    if sp:
        js("window.__asked = []; const o = LRFMap.revealBed; window.__putBack = () => { LRFMap.revealBed = o; }; LRFMap.revealBed = function (id) { window.__asked.push(id); return o.apply(this, arguments); }; return null;")
        page.mouse.click(sp["x"], sp["y"]); wait(900)
    bench = js(f"""const a = window.__asked || []; if (window.__putBack) window.__putBack(); const c = card(), el = document.querySelector('#map [data-bed="{sp['id'] if sp else ''}"] .bed-base'), b = el ? el.getBoundingClientRect() : null, r = c ? c.getBoundingClientRect() : null, sel = S.sel, p = sel && sel.type === 'planting' ? eng.planting(sel.id) : null;
      return {{ asked: a, card: !!c, of: sel ? (sel.type === 'bed' ? sel.id : p && p.bedId) : null, over: !!b && !!r && b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom }};""")
    check("a bench, a tower or containers clicked with no card open: the card comes, the map is asked to keep that space clear, and it is not under the card (Codex on #85)",
          bool(sp) and bench["card"] and bench["of"] == sp["id"] and bench["asked"] and set(bench["asked"]) == {sp["id"]} and not bench["over"], [sp, bench])
    # a planting picked on the Timeline: back on the Map with its card, the map is asked to keep its bed clear, and it is not under the card (Codex on #85)
    js("A.select(null); return null;"); wait(600)
    js(f"A.setView('timeline'); A.select({{ type: 'planting', id: '{PID}' }}); return null;"); wait(600)
    on_tl = js("return { kind: card() && card().dataset.kind, docked: LRFCard.docked() };")
    js("window.__asked = []; const o = LRFMap.revealBed; window.__putBack = () => { LRFMap.revealBed = o; }; LRFMap.revealBed = function (id) { window.__asked.push(id); return o.apply(this, arguments); }; return null;")
    js("A.setView('map'); return null;"); wait(900)
    back_map = js(f"""const a = window.__asked; window.__putBack(); const c = card(), m = $('mapView').getBoundingClientRect(), b = document.querySelector('#map [data-bed="{BED}"] .bed-base').getBoundingClientRect(), r = c ? c.getBoundingClientRect() : null;
      return {{ asked: a, kind: c && c.dataset.kind, docked: LRFCard.docked(), seen: b.left >= m.left - 1 && b.right <= m.right + 1 && b.top >= m.top - 1 && b.bottom <= m.bottom + 1, over: !!r && b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom }};""")
    check("a planting picked on the Timeline, where the card is docked: back on the Map the card floats, and the planting's bed is in view and not under it (Codex on #85)",
          on_tl["kind"] == "planting" and on_tl["docked"] and back_map["asked"] and set(back_map["asked"]) == {BED} and back_map["kind"] == "planting" and not back_map["docked"] and back_map["seen"] and not back_map["over"], [on_tl, back_map])
    # below 1200 wide on the Timeline the card floats too: it does not dock, and the Timeline keeps its width
    js("A.setView('timeline'); return null;"); page.set_viewport_size({"width": 1100, "height": 960}); wait(600)
    tl_narrow = js("const c = card(); return { card: !!c, docked: LRFCard.docked(), pad: c ? getComputedStyle(c.parentElement).paddingRight : null };")
    page.set_viewport_size({"width": 1280, "height": 960}); js("A.setView('map'); return null;"); wait(900)
    check("below 1200 wide on the Timeline the card floats over it: it does not dock, and the Timeline keeps its width (Codex on #85)",
          tl_narrow["card"] and not tl_narrow["docked"] and tl_narrow["pad"] == "0px", tl_narrow)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(300)
    page.set_viewport_size({"width": WIDTH, "height": 960}); wait(500)
    page.screenshot(path=str(shots / f"map-bed-{WIDTH}.png"))

    # a planting picked directly (for example from a Timeline bar), the bed's name back, x to close.
    # Bed season rows have their own disclosure and full-record route, covered in bed_season_check.py.
    js(f"A.select({{ type: 'planting', id: '{PID}' }}); return null;"); wait(400)
    pl = js(f"""const c = card(), p = S.plan.plantings.find(x => x.id === '{PID}'); if (!c) return null;
      return {{ kind: c.dataset.kind, title: hook('card-title').textContent, bed: hook('card-bed') ? hook('card-bed').textContent : '', date: hook('card-date') ? hook('card-date').textContent : '', want: LRFUI.day(E.s2d(p.date)), variety: hook('card-variety') ? hook('card-variety').value : null, bar: drawn(hook('card-bar')), sums: hook('card-sums') ? hook('card-sums').textContent : '', rows: hooks('card-row').map(x => x.dataset.row), panel: panel() }};""")
    check("a planting selected directly opens the planting's card: its name, the bed's name, its life as a bar, what it comes to, its date and variety, its rows",
          bool(pl) and pl["kind"] == "planting" and pl["title"] == pick["title"] and pl["bed"] == pick["label"] and pl["date"] == pl["want"] and pl["variety"] and pl["bar"] and len(pl["sums"]) > 4 and pl["rows"] == ["work", "share", "days", "nursery"] + (["succession"] if js(f"const p = S.plan.plantings.find(x => x.id === '{PID}'); return LRFSuccessions.plans(eng, eng.crop(p.cropId)) && eng.spaceKind(eng.bedOf(p.bedId)) === 'bed';") else []) and not pl["panel"], pl)
    page.screenshot(path=str(shots / f"map-planting-{WIDTH}.png"))
    press(page, "[data-hook='card-bed']", 400)
    back = js("return { kind: card() && card().dataset.kind, sel: S.sel && S.sel.type + ':' + S.sel.id };")
    check("the bed's name in a planting's card goes back to the bed's card", back["kind"] == "bed" and back["sel"] == "bed:" + BED, back)
    press(page, "[data-hook='card-close']", 400)
    closed = js("return { card: !!card(), sel: S.sel, panel: panel() };")
    check("× closes the card, and with nothing picked there is no side panel", not closed["card"] and closed["sel"] is None and not closed["panel"], closed)

    # ══ the Timeline: a bar, a row ══
    js("A.setView('timeline'); A.select(null); return null;"); wait(800)
    js("for (let k = 0; k < 60; k++) { const b = document.querySelector('#tlBody .tl-group-name[aria-expanded=\"false\"]'); if (!b) break; b.click(); } return null;"); wait(300)
    tb = js("""const v = $('timelineView').getBoundingClientRect(); const bar = [...document.querySelectorAll('#tlBody .tl-bar[data-planting]')].find(b => { const r = b.getBoundingClientRect(); const p = eng.planting(b.dataset.planting), x = p && eng.calc(p); return x && !eng.isPool(x.b) && r.width > 40 && r.top > v.top + 140 && r.bottom < v.bottom - 260 && r.right < v.right - 420; });
      if (!bar) return null; const r = bar.getBoundingClientRect(); return { id: bar.dataset.planting, x: Math.round(r.left + Math.min(20, r.width / 2)), y: Math.round(r.top + r.height / 2), bed: eng.planting(bar.dataset.planting).bedId };""")
    check("the Timeline has a bar clear of where the card stands, for the check to click", bool(tb), tb)
    if tb:
        page.mouse.click(tb["x"], tb["y"]); wait(500)
        t1 = js("const c = card(), s = document.querySelector('.stage').getBoundingClientRect(), r = c ? c.getBoundingClientRect() : null, v = $('timelineView').getBoundingClientRect(), m = document.querySelector('.tl-months'); return { kind: c && c.dataset.kind, sel: S.sel && S.sel.id, panel: panel(), top: r ? Math.round(r.top - s.top) : null, clear: r ? Math.round(r.left - v.right) : null, monthsClear: r && m ? Math.round(r.left - m.getBoundingClientRect().right) : null };")
        check("on the Timeline a click on a bar opens the planting's card in place of the side panel, docked where it stands on the Map, and the Timeline and its months make room for it",
              t1["kind"] == "planting" and t1["sel"] == tb["id"] and not t1["panel"] and t1["top"] is not None and 8 <= t1["top"] <= 16 and t1["clear"] is not None and t1["clear"] >= 0 and (t1["monthsClear"] is None or t1["monthsClear"] >= 0), t1)
        page.screenshot(path=str(shots / f"timeline-planting-{WIDTH}.png"))
        press(page, "[data-hook='card-bed']", 400)
        t2 = js("return { kind: card() && card().dataset.kind, sel: S.sel && S.sel.type + ':' + S.sel.id };")
        check("on the Timeline the bed's name goes back to the bed's card", t2["kind"] == "bed" and t2["sel"] == "bed:" + tb["bed"], t2)
        press(page, "[data-hook='card-close']", 300)
        # the hint on a bar, in place of its hover text
        page.mouse.move(tb["x"], tb["y"]); wait(800)
        hn = js(f"const h = hook('card-hint'), b = document.querySelector('#tlBody .tl-bar[data-planting=\"{tb['id']}\"]'), p = eng.planting('{tb['id']}'), r = eng.calc(p); return {{ hint: drawn(h), text: h ? h.textContent : '', crop: r.c.name, title: b ? b.getAttribute('title') : 'gone', field: LRFUI.day(r.field) }};")
        check("held over a bar, a hint card says what it is (its crop, its days, how to open it), and the bar's own hover text is held back", hn["hint"] and hn["crop"] in hn["text"] and hn["field"] in hn["text"] and "right-click for more" in hn["text"] and hn["title"] is None, hn)
        page.mouse.move(5, 300); wait(300)
        hn2 = js(f"const b = document.querySelector('#tlBody .tl-bar[data-planting=\"{tb['id']}\"]'); return {{ hint: !!hook('card-hint'), title: b ? b.getAttribute('title') : null }};")
        check("the pointer gone, the hint goes and the bar's hover text is back", not hn2["hint"] and bool(hn2["title"]), hn2)
        # the right-click menu
        page.mouse.click(tb["x"], tb["y"], button="right"); wait(400)
        mn = js("const m = hook('card-menu'); return { menu: drawn(m), acts: hooks('card-menu-item').map(x => x.dataset.act), sel: S.sel && S.sel.id, card: card() && card().dataset.kind };")
        check("a right-click on a bar opens the card's menu where the pointer is: Open, Change the date…, Planting details…, Send to To place, Remove planting; the planting is picked",
              mn["menu"] and all(a in mn["acts"] for a in ["open", "date", "full", "wait", "remove"]) and mn["sel"] == tb["id"] and mn["card"] == "planting", mn)
        page.screenshot(path=str(shots / f"timeline-menu-{WIDTH}.png"))
        press(page, "[data-hook='card-menu-item'][data-act='date']", 400)
        cl = js("return { menu: !!hook('card-menu'), cal: drawn(hook('card-cal')), days: hooks('card-cal-day').length };")
        check("“Change the date…” in the menu opens the calendar", not cl["menu"] and cl["cal"] and cl["days"] >= 28, cl)
        page.keyboard.press("Escape"); wait(200)
        check("Escape closes the calendar", not js("return !!hook('card-cal');"))
    js("A.setView('map'); A.select(null); return null;"); wait(500)

    # ══ the same result as the side panel, and Undo, for a date, a variety, a share of the bed and Grown for sale ══
    def set_value(selector, value):
        """A box given a value and left, once: one change, as a hand makes it."""
        page.evaluate("([s, v]) => { const el = document.querySelector(s); if (!el) return; el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }", [selector, value])
    def quiet():
        page.evaluate("document.getElementById('toast').classList.remove('show')")
    def through_panel(do, read=None, pid=None):
        js("LRFCard.turn(false); return null;"); js(f"A.select({{ type: 'planting', id: '{pid or PID}' }}); return null;"); wait(400)
        before = js("return all();")
        do(); wait(500)
        after = read(before) if read else js(f"return rec('{PID}');")
        js("A.undo(); return null;"); wait(400)
        back = js("return all();") == before
        return after, back, before
    def through_card(do, read=None, undo_link=True, pid=None):
        js("LRFCard.turn(true); return null;"); js(f"A.select({{ type: 'planting', id: '{pid or PID}' }}); return null;"); wait(400)
        before = js("return all();")
        quiet(); do(); wait(500)
        after = read(before) if read else js(f"return rec('{PID}');")
        said = js("const s = hook('card-said'); return { said: drawn(s) ? s.textContent : '', undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show') };")
        if undo_link and said["undo"]: press(page, "[data-hook='card-undo']", 500)
        else: js("A.undo(); return null;"); wait(400)
        back = js("return all();") == before
        return after, back, said, before
    target_day = js(f"const d = E.addDays(E.s2d('{pick['date']}'), 5); return iso(d);")
    def panel_date():
        set_value("#fDate", target_day)
    def card_date():
        press(page, "[data-hook='card-date']", 300)
        if not page.locator(f"[data-hook='card-cal-day'][data-day='{target_day}']").count(): press(page, ".card-cal-month .icon-btn >> nth=1", 200)
        hit = page.locator(f"[data-hook='card-cal-day'][data-day='{target_day}']")
        if hit.count():
            hit.first.hover(); wait(200)
            says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';")
            check("pointed at, a day of the calendar says what it would move before it is picked: the day, how far, the first pick and the ground free", "5 days later" in says and "first pick" in says and "ground free" in says, says)
            hit.first.click(); wait(300)
    a, aback, _ = through_panel(panel_date)
    b, bback, bsaid, _ = through_card(card_date)
    check("a date picked on the card's calendar gives the planting what the panel's date box gives it", a == b and a != js(f"return rec('{PID}');") and target_day in (b or ""), [a, b])
    check("the card's change of date is answered on the card, “Saved” with Undo, and not in a toast as well", "Saved" in bsaid["said"] and bsaid["undo"] and not bsaid["toast"], bsaid)
    check("Undo on the card after its change of date gives the plan back as it was (and so does the panel's)", aback and bback, [aback, bback])

    def panel_variety(): page.select_option("#fVariety", pick["other"])
    def card_variety(): page.select_option("[data-hook='card-variety']", pick["other"])
    a, aback, _ = through_panel(panel_variety)
    b, bback, bsaid, _ = through_card(card_variety)
    check("a variety chosen on the card gives the planting what the panel's variety box gives it, said on the card with an Undo that gives the plan back", a == b and pick["other"] in (b or "") and aback and bback and bsaid["undo"] and not bsaid["toast"], [a, b, aback, bback, bsaid])

    half = js(f"const p = eng.planting('{PID}'), r = eng.calc(p); let n = Math.round(r.cap * 0.4); if (Math.abs(n - r.physicalLength) < 1) n = Math.round(r.cap * 0.6); return n;")
    def panel_length(): set_value("#fLength", str(half))
    def card_length():
        if not page.locator("[data-hook='card-length']").count(): press(page, "[data-hook='card-row'][data-row='share'] .card-row-head", 300)
        set_value("[data-hook='card-length']", str(half))
    a, aback, _ = through_panel(panel_length)
    b, bback, bsaid, _ = through_card(card_length)
    check("a share of the bed typed in the card's row gives the planting what the panel's length box gives it, said on the card with an Undo that gives the plan back", a == b and a != js(f"return rec('{PID}');") and aback and bback and bsaid["undo"] and not bsaid["toast"], [a, b, aback, bback, bsaid])

    def panel_sale(): press(page, "#fUse button[data-use='personal']", 300)
    def card_sale(): page.locator("[data-hook='card-sale']").uncheck(); wait(200)
    a, aback, _ = through_panel(panel_sale)
    b, bback, bsaid, _ = through_card(card_sale)
    check("“Grown for sale” unticked on the card gives the planting what the panel's “Personal use” gives it, and Undo gives the plan back", a == b and '"use":"personal"' in (b or "") and aback and bback, [a, b, aback, bback])
    check("its answer, with what it does to the season's worth, is said on the card with Undo, and not in a toast as well", "projected revenue" in bsaid["said"] and bsaid["undo"] and not bsaid["toast"], bsaid)

    def card_row(name):
        if not page.locator(f"[data-hook='card-row'][data-row='{name}'].open").count(): press(page, f"[data-hook='card-row'][data-row='{name}'] .card-row-head", 300)
    days = js(f"const p = eng.planting('{PID}'), r = eng.calc(p); return {{ dtm: String(Math.max(1, (p.dtm > 0 ? +p.dtm : +r.c.dtm) - 5)), hw: String((p.hw > 0 ? +p.hw : r.harvestDays) + 5) }};")
    a, aback, _ = through_panel(lambda: set_value("#fDtm", days["dtm"]))
    b, bback, bsaid, _ = through_card(lambda: (card_row("days"), set_value("[data-hook='card-dtm']", days["dtm"])))
    check("days to harvest typed in the card's row give the planting what the panel's box gives it, said on the card with an Undo that gives the plan back", a == b and f'"dtm":{days["dtm"]}' in (b or "") and aback and bback and bsaid["undo"] and not bsaid["toast"], [a, b, aback, bback, bsaid])
    a, aback, _ = through_panel(lambda: set_value("#fHw", days["hw"]))
    b, bback, bsaid, _ = through_card(lambda: (card_row("days"), set_value("[data-hook='card-hw']", days["hw"])))
    check("harvest days typed in the card's row give the planting what the panel's box gives it, said on the card with an Undo that gives the plan back", a == b and f'"hw":{days["hw"]}' in (b or "") and aback and bback and bsaid["undo"] and not bsaid["toast"], [a, b, aback, bback, bsaid])
    # the growing space: the card's list is the only way to move a planting to another space with the tick on (Codex on #130)
    # a space of its kind that takes it on its date, found by trying the step and taking it back (the plan is compared after)
    was_sp = js("return all();")
    to_space = js(f"""const p = eng.planting('{PID}'), b = eng.bedOf(p.bedId);
      for (const x of S.plan.beds) {{ if (x.id === b.id || x.active === false || eng.spaceKind(x) !== eng.spaceKind(b)) continue;
        if (A.place({{ plantingId: p.id }}, x.id, E.s2d(p.date), {{ noSwap: true }})) {{ A.undo(); return x.id; }} }} return null;""")
    wait(300); quiet()
    to_space = to_space if js("return all();") == was_sp else None
    a, aback, _ = through_panel(lambda: page.select_option("#fSpace", to_space) if to_space else None)
    b, bback, bsaid, _ = through_card(lambda: (card_row("share"), page.select_option("[data-hook='card-space']", to_space) if to_space else None))
    check("a growing space chosen in the card's Share of the bed moves the planting as the panel's own list moves it, said on the card with an Undo that gives the plan back",
          bool(to_space) and a == b and f'"bedId":"{to_space}"' in (b or "") and aback and bback and bsaid["undo"] and not bsaid["toast"], [to_space, (a or "")[:160], (b or "")[:160], aback, bback, bsaid])

    # a succession of it: the card's row and the panel's button open the Successions page on the same run (0.84: where "Repeat as a series" added plantings)
    opened = lambda: js("const D = LRFSuccessions.state.D; return JSON.stringify({ view: S.view, crop: D.cropId, variety: D.varietyId, garden: D.gardenId, by: D.by, dates: D.datesFor, from: D.from, to: D.to, every: D.every, n: S.plan.plantings.length });")
    js("LRFCard.turn(false); return null;"); js(f"A.setView('map'); A.select({{ type: 'planting', id: '{PID}' }}); return null;"); wait(500)
    press(page, "[data-hook='panel-succession']", 1500); a = opened()
    js("LRFCard.turn(true); return null;"); js(f"A.setView('map'); A.select({{ type: 'planting', id: '{PID}' }}); return null;"); wait(500)
    card_row("succession"); press(page, "[data-hook='card-succession']", 1500); b = opened()
    js("A.setView('map'); return null;"); wait(400)
    check("“Plan a succession of this…” in the card's row opens the Successions page on the run the panel's own button opens it on, and adds nothing", a == b and '"view":"succession"' in (a or "") and json.loads(a or "{}").get("n") == js("return S.plan.plantings.length;"), [a, b])

    # the menu's Send to To place and Remove planting, against the panel's buttons
    whole = lambda before: js("return JSON.stringify([S.plan.plantings, A.waiting()]);")
    def card_menu(act):
        press(page, "[data-hook='card-more']", 300); press(page, f"[data-hook='card-menu-item'][data-act='{act}']", 400)
    def panel_menu(act):   # L3: the panel keeps them in "⋯" at its head, as the card does
        press(page, "[data-hook='panel-more']", 300); press(page, f"[data-hook='card-menu-item'][data-act='{act}']", 400)
    a, aback, _ = through_panel(lambda: panel_menu("wait"), whole)
    b, bback, bsaid, _ = through_card(lambda: card_menu("wait"), whole)
    check("“Send to To place” in the card's menu does what the panel's button does; the bed's card says it, with an Undo that gives the plan back",
          a == b and PID in json.dumps(json.loads(a)[1]) and aback and bback and "To place" in bsaid["said"] and bsaid["undo"] and not bsaid["toast"], [a[:300] if a else a, b[:300] if b else b, aback, bback, bsaid])
    a, aback, _ = through_panel(lambda: panel_menu("remove"), whole)
    b, bback, bsaid, _ = through_card(lambda: card_menu("remove"), whole)
    check("“Remove planting” in the card's menu does what the panel's button does; the bed's card says it, with an Undo that gives the plan back",
          a == b and f'"id":"{PID}"' not in a and aback and bback and "Removed" in bsaid["said"] and bsaid["undo"] and not bsaid["toast"], [aback, bback, bsaid])

    # a sowing day set by hand: the calendar says what the step will do, which lets that day go and works the sowing out again
    js(f"LRFCard.turn(true); A.select({{ type: 'planting', id: '{PID}' }}); return null;"); wait(300)
    own = js(f"const p = eng.planting('{PID}'), r = eng.calc(p); if (!r.sow || !(r.sow < r.field)) return null; const d = iso(E.addDays(r.sowDefault || r.sow, -3)); A.planSowings(['{PID}'], d); const q = eng.planting('{PID}'); return {{ set: !!S.engine.planting('{PID}').sowOn, sow: LRFUI.day(S.engine.calc(S.engine.planting('{PID}')).sow) }};")
    check("the planting can carry a sowing day set by hand, for the check to work on", bool(own) and own["set"], own)
    if own and own["set"]:
        quiet(); press(page, "[data-hook='card-date']", 300)
        if not page.locator(f"[data-hook='card-cal-day'][data-day='{target_day}']").count(): press(page, ".card-cal-month .icon-btn >> nth=1", 200)
        hit = page.locator(f"[data-hook='card-cal-day'][data-day='{target_day}']")
        says = ""
        if hit.count(): hit.first.hover(); wait(200); says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';"); hit.first.click(); wait(400)
        got = js(f"const p = S.engine.planting('{PID}'), r = S.engine.calc(p); return {{ sow: LRFUI.day(r.sow), own: !!p.sowOn, date: p.date }};")
        check("with a sowing day set by hand, the calendar says the sowing day the move will give (that day goes, as the step lets it go)", got["date"] == target_day and not got["own"] and ("→ " + got["sow"]) in says and "sow " in says, [own, got, says])
        js("A.undo(); A.undo(); return null;"); wait(300)

    # the bed's card: Grown for sale, against Edit layout's own box for the bed
    bedrec = lambda before: js(f"return JSON.stringify([S.plan.beds.find(b => b.id === '{BED}'), S.plan.plantings]);")
    def bed_through(card_on, do):
        js(f"LRFCard.turn({'true' if card_on else 'false'}); A.setView('map'); A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
        before = js("return all() + JSON.stringify(S.plan.beds);"); quiet(); do(); wait(500)
        after = bedrec(None)
        said = js("const s = hook('card-said'); return { said: drawn(s) ? s.textContent : '', undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show') };")
        if card_on and said["undo"]: press(page, "[data-hook='card-undo']", 500)
        else: js("A.undo(); return null;"); wait(400)
        return after, js("return all() + JSON.stringify(S.plan.beds);") == before, said
    def layout_box():
        js(f"LRFMapEdit.open({{ bedId: '{BED}', field: 'leUse' }}); return null;"); wait(400)
        if page.locator("#leUse").count(): page.select_option("#leUse", "personal"); wait(300)
        press(page, "#leDone", 400)
    a, aback, _ = bed_through(False, layout_box)
    b, bback, bsaid = bed_through(True, lambda: page.locator("[data-hook='card-sale']").uncheck())
    check("“Grown for sale” unticked on a bed's card gives the bed what Edit layout's “Grown for” box gives it; said on the card with an Undo that gives the plan back",
          a == b and '"use":"personal"' in (b or "") and aback and bback and "personal use" in bsaid["said"] and bsaid["undo"] and not bsaid["toast"], [a[:200] if a else a, b[:200] if b else b, aback, bback, bsaid])

    # a bench, a tower or containers keeps the card it had before a bed's season (L2), with its own "Grown for sale": it sets the
    # space, never its garden (Codex on #66)
    OTHER = js("const b = S.plan.beds.find(b => b.active !== false && !eng.isSoilBed(b) && !eng.isPool(b) && !LRFForecast.useOfBed(eng, b).personal); return b ? b.id : null;")
    osale = None
    if OTHER:
        js(f"LRFCard.turn(true); A.setView('map'); A.select({{ type: 'bed', id: '{OTHER}' }}); return null;"); wait(400)
        rec_space = f"const b = S.plan.beds.find(b => b.id === '{OTHER}'); return {{ bed: JSON.stringify(b), garden: JSON.stringify(S.plan.gardens.find(g => g.id === b.gardenId) || null), plan: all() + JSON.stringify(S.plan.beds) + JSON.stringify(S.plan.gardens) }};"
        before = js(rec_space); quiet()
        tick = js(f"const t = hook('card-sale'); return {{ there: drawn(t), checked: !!t && t.checked, season: !!LRFCard.bedSeasonOn(eng.bedOf('{OTHER}')) }};")
        if tick["there"]: page.locator("[data-hook='card-sale']").uncheck(); wait(500)
        after = js(rec_space)
        js("A.undo(); return null;"); wait(400)
        osale = {"tick": tick, "personal": '"use":"personal"' in (after["bed"] or ""), "garden": after["garden"] == before["garden"], "back": js(rec_space)["plan"] == before["plan"]}
    check("“Grown for sale” unticked on the card of a bench, a tower or containers marks that space for personal use and leaves its garden as it was; Undo gives the plan back (Codex on #66)",
          bool(osale) and osale["tick"]["there"] and osale["tick"]["checked"] and not osale["tick"]["season"] and osale["personal"] and osale["garden"] and osale["back"], [OTHER, osale])

    # a word from elsewhere (a newer version ready) stays a toast while a card is open
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(300); quiet()
    js("LRFUI.toast('A newer version of the planner is ready.', { label: 'Reload', run: () => {} }); return null;"); wait(200)
    al = js("const s = hook('card-said'); return { card: !!card(), said: drawn(s) ? s.textContent : '', toast: $('toast').classList.contains('show') ? $('toast').textContent : '' };")
    check("with a card open, a word that is not the answer to something done on it (a newer version ready) stays in the toast, with its button", al["card"] and "newer version" not in al["said"] and "newer version" in al["toast"] and "Reload" in al["toast"], al)
    quiet()

    # one that cannot be sent to To place keeps its card, which says why
    FX = js("return (S.plan.plantings.find(p => { const r = eng.calc(p); return r && !eng.isPool(r.b) && LRFRails.fixed(eng, { p }); }) || {}).id || null;")
    check("the plan has a planting that cannot be sent to To place (recorded, or standing for years), for the check to work on", bool(FX), FX)
    if FX:
        js(f"LRFCard.turn(true); A.select({{ type: 'planting', id: '{FX}' }}); return null;"); wait(400); quiet()
        before = js("return all();")
        press(page, "[data-hook='card-more']", 300); press(page, "[data-hook='card-menu-item'][data-act='wait']", 400)
        fx = js(f"const s = hook('card-said'); return {{ same: all() === arg, sel: S.sel && S.sel.type + ':' + S.sel.id, kind: card() && card().dataset.kind, said: drawn(s) ? s.textContent : '', toast: $('toast').classList.contains('show') }};", before)
        check("“Send to To place” on one that cannot go changes nothing, keeps its card, and says why there", fx["same"] and fx["sel"] == "planting:" + FX and fx["kind"] == "planting" and "stays where it is" in fx["said"] and not fx["toast"], fx)

    # a change made in the side panel is not said on the next card opened
    # with the tick on there is no side panel: a change made with no card open (a step of the header's Undo, say) is the case
    js("LRFCard.turn(true); A.select(null); return null;"); wait(300)
    was_dtm = js("return all();")
    js(f"A.updatePlanting('{PID}', ...LRFPanels.edit.dtm(eng.planting('{PID}'), '{days['dtm']}')); return null;"); wait(300)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
    stale = js("const s = hook('card-said'); return { card: !!card(), said: drawn(s) ? s.textContent : '', changed: all() !== arg };", was_dtm)
    check("a change made with no card open is not said, with its Undo, on the bed's card opened after it", stale["card"] and stale["changed"] and stale["said"] == "", stale)
    js("A.undo(); A.select(null); return null;"); wait(300)

    # ══ a drop: answered on the card ══
    js("LRFCard.turn(true); A.setView('map'); A.select(null); return null;"); wait(400); quiet()
    drop = js("""const before = all(), date = S.date; let bed = null, crop = null;
      const c = S.plan.plantings.map(p => eng.crop(p.cropId)).find(c => c && eng.varietiesOf(c.id).length >= 2 && +c.dtm > 0 && !c.micro);
      if (!c) return null; let p = null;
      for (const b of S.plan.beds) { if (b.active === false || !eng.isSoilBed(b) || eng.plantingsIn(b.id).length) continue; p = A.place({ cropId: c.id }, b.id, date); if (p) { bed = b; break; } }
      if (!p) return { placed: false };
      return { placed: true, id: p.id, before, crop: c.name };""")
    wait(400)
    if drop and drop.get("placed"):
        dr = js(f"const s = hook('card-said'), v = hook('card-variety'); return {{ kind: card() && card().dataset.kind, sel: S.sel && S.sel.id, said: drawn(s) ? s.textContent : '', undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show'), ask: !!v && v.classList.contains('ask') && !v.value }};")
        check("a crop dropped on a bed opens its planting's card, which says what was planted with Undo; no toast; the variety box is ringed when no variety came with it",
              dr["kind"] == "planting" and dr["sel"] == drop["id"] and drop["crop"] in dr["said"] and dr["undo"] and not dr["toast"] and dr["ask"], dr)
        page.screenshot(path=str(shots / f"map-drop-{WIDTH}.png"))
        press(page, "[data-hook='card-undo']", 500)
        un = js(f"return {{ same: all() === {json.dumps(drop['before'])}, sel: S.sel, card: !!card() }};")
        check("Undo on the card takes the drop back: the plan is as it was, and the card closes", un["same"] and un["sel"] is None and not un["card"], un)
    else:
        check("a crop dropped on a bed opens its planting's card, which says what was planted with Undo; no toast; the variety box is ringed when no variety came with it", False, drop)
        check("Undo on the card takes the drop back: the plan is as it was, and the card closes", False, drop)

    # ══ Edit layout: its boxes in the card, its figures in its own bar, no side panel (#130) ══
    js(f"LRFCard.turn(true); A.setView('map'); A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
    press(page, "[data-hook='card-layout']", 500)
    lay = js("const c = card(), lp = $('leUse'); return { on: document.body.dataset.layout === 'on', kind: c && c.dataset.kind, panel: panel(), box: drawn(lp) && !!c && c.contains(lp), attr: document.body.dataset.card || null };")
    check("“Edit layout” on a bed's card opens Edit layout with its boxes in the card, where the card stands, and no side panel", lay["on"] and lay["kind"] == "layout" and not lay["panel"] and lay["box"] and lay["attr"] == "on", lay)
    press(page, "#leDone", 500)
    lay2 = js("return { on: document.body.dataset.layout === 'on', panel: panel(), attr: document.body.dataset.card || null, kind: card() && card().dataset.kind, sel: S.sel && S.sel.type };")
    check("Done in Edit layout closes it, back on the bed's card, and no side panel", not lay2["on"] and not lay2["panel"] and lay2["attr"] == "on" and lay2["kind"] == "bed" and lay2["sel"] == "bed", lay2)
    js("A.select(null); return null;"); wait(400)
    press(page, "#mapEditToggle", 500)
    lf = js("const f = hook('layout-figures'), st = id => $(id) ? $(id).querySelector('b').textContent : null; return { card: !!card(), panel: panel(), text: drawn(f) ? f.textContent : '', g: st('leGardens'), s: st('leSpaces'), q: st('leGround'), help: drawn(hook('layout-help')) };")
    words = lambda n, w: f"{n} {w}{'' if n == '1' else 's'}"
    check("Edit layout with nothing picked: no card and no side panel; the farm's ground on one line in its own bar, the panel's own figures, with a “?” there",
          not lf["card"] and not lf["panel"] and lf["help"] and bool(lf["g"]) and lf["text"] == f"{words(lf['g'], 'garden')} · {words(lf['s'], 'growing space')} · {lf['q']} sq ft of beds", lf)
    press(page, "[data-hook='layout-help']", 300)
    hp = js("const c = hook('layout-help-card'); return { text: c ? c.textContent : '' };")
    press(page, "[data-hook='layout-help-card'] [data-hook='layout-tape']", 400)
    tp = js("return { tool: LRFMapEdit.tool(), kind: card() && card().dataset.kind, panel: panel() };")
    check("that “?” says how Edit layout works and the photo's scale, and its “Measure…” opens Measure with its boxes in the card", "One pixel of the photo is" in hp["text"] and "Shift" in hp["text"] and tp["tool"] == "tape" and tp["kind"] == "layout" and not tp["panel"], [hp, tp])
    press(page, "#leDone", 500)
    lay3 = js("return { on: document.body.dataset.layout === 'on', panel: panel(), card: !!card(), attr: document.body.dataset.card || null, sel: S.sel };")
    check("Edit layout opened from the Map's own button and closed with Done, nothing picked: no card and no side panel",
          not lay3["on"] and not lay3["card"] and not lay3["panel"] and lay3["attr"] == "on" and lay3["sel"] is None, lay3)
    press(page, "#mapEditToggle", 500)
    press(page, "[data-hook='layout-help']", 300)
    page.keyboard.press("Escape"); wait(300)
    esc1 = js("return { on: LRFMapEdit.on(), hint: drawn(hook('layout-help-card')) };")
    page.keyboard.press("Escape"); wait(400)
    esc2 = js("return { on: LRFMapEdit.on() };")
    check("Escape on the “?” hint in Edit layout's bar closes the hint and leaves Edit layout open; a second Escape closes Edit layout as before", esc1["on"] and not esc1["hint"] and not esc2["on"], [esc1, esc2])
    press(page, "#mapEditToggle", 500)
    js("LRFCard.turn(false); return null;"); wait(400)
    t_off = js("return { figs: !!hook('layout-figures'), help: !!hook('layout-help'), panel: panel() };")
    js("LRFCard.turn(true); return null;"); wait(400)
    t_on = js("return { figs: drawn(hook('layout-figures')), help: drawn(hook('layout-help')), panel: panel() };")
    press(page, "#leDone", 400)
    check("the tick turned while Edit layout is open with nothing picked: off, its bar loses the figures and its “?” and the side panel is back; on again, they are back in the bar and the side panel goes", not t_off["figs"] and not t_off["help"] and t_off["panel"] and t_on["figs"] and t_on["help"] and not t_on["panel"], [t_off, t_on])

    # ══ everything else the side panel held, in the card (#130); looking changes nothing in the plan ══
    looked = js("return all() + JSON.stringify(S.plan.beds);")
    js(f"A.select({{ type: 'planting', id: '{PID}' }}); return null;"); wait(400)
    press(page, "[data-hook='card-full']", 400)
    fl = js("""const c = card(); return { card: c && c.dataset.kind, panel: panel(), open: hooks('card-row').filter(r => r.classList.contains('open')).map(r => r.dataset.row), rows: hooks('card-row').map(r => r.dataset.row),
      dates: c ? c.querySelectorAll('input[type=date]').length : -1, work: hooks('card-job').length, empty: !$('inspectorBody').children.length, space: drawn(hook('card-space')), days: hook('card-days-said') ? hook('card-days-said').textContent : '', qty: hook('card-quantities') ? hook('card-quantities').textContent : '' };""")
    check("“Planting details” opens every row of the card in place (Work, Share of the bed, Days and yield, In the nursery): its jobs, its growing space, where its days come from, its quantities; no side panel, nothing drawn unseen in it, and no date box but the calendar",
          fl["card"] == "planting" and not fl["panel"] and fl["empty"] and fl["open"] == fl["rows"] and fl["rows"][:4] == ["work", "share", "days", "nursery"] and fl["work"] >= 1 and fl["space"] and len(fl["days"]) > 5 and "Plants" in fl["qty"] and fl["dates"] == 0, fl)
    js("for (const r of document.querySelectorAll('[data-hook=\"card-row\"].open .card-row-head')) r.click(); return null;"); wait(300)
    closed_n = js("return hooks('card-row').filter(r => r.classList.contains('open')).length;")
    opens = []
    for _ in range(2):
        press(page, "[data-hook='card-more']", 300); press(page, "[data-hook='card-menu-item'][data-act='full']", 400)
        opens.append(js("const r = hooks('card-row'); return r.length >= 4 && r.every(x => x.classList.contains('open'));"))
    check("“Planting details…” in the card's “⋯” opens every row in place, and pressed again leaves them open", closed_n == 0 and opens == [True, True], [closed_n, opens])
    press(page, "[data-hook='card'] [data-hook='card-several']", 400)
    sv = js("const c = card(), m = $('mixPick'); return { inCard: !!c && !!m && c.contains(m), panel: panel() };")
    check("“Several varieties in this bed…” in the card's Share of the bed opens its box there, not in a side panel", sv["inCard"] and not sv["panel"], sv)
    press(page, "#mixCancel", 300)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
    press(page, "[data-hook='card-opening']", 500)
    op = js("""const c = card(), sel = S.sel, o = sel && LRFSuccession.openings(eng, { bedId: sel.bedId, empty: true }).find(o => o.id === sel.id);
      return { kind: c && c.dataset.kind, panel: panel(), sel: sel && sel.type, title: hook('card-title') ? hook('card-title').textContent : '', want: o ? LRFUI.span(o.from, o.to) : null, fits: c ? c.querySelectorAll('#ahFits .ah-fit').length : 0 };""")
    check("an opening in the bed's card opens in the card: its days as the title, and what fits there; no side panel",
          op["kind"] == "opening" and not op["panel"] and op["sel"] == "opening" and bool(op["want"]) and op["title"] == op["want"] and op["fits"] >= 1, op)
    press(page, "[data-hook='card'] [data-hook='opening-back']", 400)
    ob = js("return { kind: card() && card().dataset.kind, sel: S.sel && S.sel.type + ':' + S.sel.id };")
    check("the bed's name on the opening's card goes back to the bed's card", ob["kind"] == "bed" and ob["sel"] == "bed:" + BED, ob)
    added_before = js("return all();")
    press(page, "[data-hook='card-opening']", 500)
    press(page, "[data-hook='card'] #ahFits .ah-fit", 300); quiet()
    press(page, "[data-hook='card'] #ahAdd", 700)
    add = js("const s = hook('card-said'), p = S.sel && S.sel.type === 'planting' ? eng.planting(S.sel.id) : null; return { kind: card() && card().dataset.kind, isNew: !!p && !arg.includes('\"' + p.id + '\"'), said: drawn(s) ? s.textContent : '', undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show'), last: (A.lastChange() || {}).label || '' };", added_before)
    press(page, "[data-hook='card-undo']", 600)
    check("“Add planting” in an opening's card opens the new planting's card, which says what was added with Undo, and no toast; Undo gives the plan back",
          add["kind"] == "planting" and add["isNew"] and len(add["said"]) > 6 and add["undo"] and not add["toast"] and js("return all();") == added_before, add)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
    tray = js("const p = S.plan.plantings.find(p => p.liveTray && eng.calc(p) && A.sowingOf(p) && !A.sowingOf(p).done); return p ? p.id : null;")
    if tray: js(f"A.select({{ type: 'planting', id: '{tray}' }}); return null;"); wait(400)
    tr = js("const c = card(), s = hook('card-sow'); return { kind: c && c.dataset.kind, panel: panel(), sow: drawn(s) && c.contains(s), dates: c ? c.querySelectorAll('input[type=date]').length : -1, live: !!c && !!c.querySelector('[data-hook=\"panel-live-trays\"]'), trays: !!c && !!c.querySelector('.stats') };")
    check("a live tray batch opens in the card: its trays, days and plan, the variety sown, and its sowing on the calendar; no side panel and no date box",
          bool(tray) and tr["kind"] == "tray" and not tr["panel"] and tr["sow"] and tr["dates"] == 0 and tr["live"] and tr["trays"], [tray, tr])
    js("A.select(null); return null;"); wait(300)
    check("opening the card on a planting in full, an opening and a live tray batch changed nothing in the plan", js("return all() + JSON.stringify(S.plan.beds);") == looked)
    js(f"A.sendToWait('{PID}'); return null;"); wait(400)
    wid = js(f"const w = A.waiting().find(w => w.id === '{PID}') || A.waiting()[A.waiting().length - 1]; return w ? w.id : null;")
    if wid: js(f"A.select({{ type: 'waiting', id: '{wid}' }}); return null;"); wait(400)
    wt = js("const c = card(); return { kind: c && c.dataset.kind, panel: panel(), homes: !!c && !!c.querySelector('#wtHomes'), variety: !!c && !!c.querySelector('#wtVariety'), title: hook('card-title') ? hook('card-title').textContent : '' };")
    check("a planting waiting for a bed (To place) opens in the card: its date, its variety and where it is free; no side panel", bool(wid) and wt["kind"] == "waiting" and not wt["panel"] and wt["homes"] and wt["variety"] and len(wt["title"]) > 1, [wid, wt])
    js("A.select(null); A.undo(); return null;"); wait(400)

    # ══ what to settle, walked on the bed's own card (#130, scope 2) ══
    items = js("""return LRFPanels.settleItems().map(x => ({ beds: x.beds, says: x.says, label: A.bedLabel(x.bed), mends: x.mends.map(m => ({ label: m.label, opens: !!m.opens })),
      mates: S.plan.beds.filter(b => b.gardenId === x.bed.gardenId && b.active !== false && eng.isSoilBed(b)).map(b => b.id).sort() }));""")
    js("LRFCard.turn(false); A.select(null); LRFPanels.showSettle(); return null;"); wait(600)
    listed = js("return [...document.querySelectorAll('#toSettle .fix')].map(f => ({ says: f.querySelector(':scope > p:not(.help)').textContent, mends: [...f.querySelectorAll('.fix-btn b')].map(b => b.textContent) }));")
    js("LRFCard.turn(true); A.select(null); return null;"); wait(400)
    n_settle = len(items)
    drawn_beds = set(js("return LRFMap.spaces();"))
    rings = lambda: js("return [...document.querySelectorAll('#mapBeds [data-bed]')].filter(g => g.classList.contains('to-settle')).map(g => g.dataset.bed).sort();")
    before_walk = js("return all();")
    js("A.setView('map'); A.select(null); LRFPanels.drawLoose(); return null;"); wait(500)
    d0 = js("return E.d2s(S.date);")
    press(page, "#settleBadge", 300); press(page, "#looseList [data-loose='ground']", 700)
    w1 = js("return { sel: S.sel && S.sel.type === 'bed' ? S.sel.id : null, count: hook('card-settle-count') ? hook('card-settle-count').textContent : '', says: hook('card-settle-says') ? hook('card-settle-says').textContent : '', mends: hooks('card-settle-mend').map(b => b.querySelector('b').textContent), panel: panel(), toSettle: !!$('toSettle') };")
    want_rings = sorted({b for x in items for b in x["beds"]} & drawn_beds)
    r1 = rings()
    check("Loose ends' row for ground booked twice opens the first thing to settle on its bed's card: “To settle 1 of N”, the list's own sentence and mends, as the side panel says them; no side panel",
          n_settle >= 2 and listed == [{"says": x["says"], "mends": [m["label"] for m in x["mends"]]} for x in items] and w1["sel"] in items[0]["beds"] and w1["count"] == f"To settle 1 of {n_settle}" and w1["says"] == items[0]["says"] and w1["mends"] == [m["label"] for m in items[0]["mends"]] and not w1["panel"] and not w1["toSettle"], [n_settle, w1, items[:1]])
    check("while it is walked every bed with something to settle carries an orange ring on the map, and no other", len(want_rings) >= 2 and r1 == want_rings, [r1[:8], want_rings[:8]])
    press(page, "[data-hook='card-settle-next']", 600)
    w2 = js("return { sel: S.sel && S.sel.type === 'bed' ? S.sel.id : null, count: hook('card-settle-count') ? hook('card-settle-count').textContent : '' };")
    press(page, "[data-hook='card-settle-prev']", 600)
    w3 = js("return { sel: S.sel && S.sel.type === 'bed' ? S.sel.id : null, count: hook('card-settle-count') ? hook('card-settle-count').textContent : '' };")
    check("› goes to the next thing to settle on its bed's card, “To settle 2 of N”, and ‹ back to the first", n_settle >= 2 and w2["sel"] in items[1]["beds"] and w2["count"] == f"To settle 2 of {n_settle}" and w3["count"] == f"To settle 1 of {n_settle}" and w3["sel"] in items[0]["beds"], [w2, w3])
    # a mend: the list's own step, answered once on the card with Undo, naming the bed it mended, and the card goes on to what is next
    k = next((i for i, m in enumerate(items[0]["mends"]) if not m["opens"]), None)
    quiet()
    if k is not None: press(page, f"[data-hook='card-settle-mend'] >> nth={k}", 700)
    mended = js("""const s = hook('card-said'); return { plan: all(), said: drawn(s) ? s.textContent : '', undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show'), count: hook('card-settle-count') ? hook('card-settle-count').textContent : '', sel: S.sel && S.sel.id,
      left: LRFPanels.settleItems().map(x => x.beds), n: LRFPanels.settleItems().length };""")
    press(page, "[data-hook='card-undo']", 700)
    undone = js("return { plan: all(), sel: S.sel && S.sel.id, count: hook('card-settle-count') ? hook('card-settle-count').textContent : '' };")
    if k is not None: js(f"LRFPanels.settleItems()[0].mends[{k}].run(); return null;"); wait(400)
    direct = js("return { plan: all(), label: (A.lastChange() || {}).label || '' };"); js("A.undo(); return null;"); wait(400); quiet()
    want_said = f"{items[0]['label']}: {direct['label']}Undo"
    check("a mend pressed on the card takes the list's own step, is answered once on the card with Undo and no toast, naming the bed it mended, and the card moves on to what is next",
          k is not None and mended["plan"] != before_walk and mended["plan"] == direct["plan"] and bool(direct["label"]) and mended["said"] == want_said and mended["undo"] and not mended["toast"]
          and mended["n"] >= 1 and mended["sel"] in mended["left"][0] and mended["count"] == f"To settle 1 of {mended['n']}", [k, want_said, {x: mended[x] for x in mended if x != 'plan'}])
    check("its Undo gives the plan back as it was before the mend, and the card goes back to the bed it undid", undone["plan"] == before_walk and undone["sel"] in items[0]["beds"] and undone["count"] == f"To settle 1 of {n_settle}", {x: undone[x] for x in undone if x != 'plan'})
    # a mend that opens Edit layout: its beds picked there; Done, and the walk goes on where it was
    ko = next((i for i, m in enumerate(items[0]["mends"]) if m["opens"]), None)
    if ko is not None: press(page, f"[data-hook='card-settle-mend'] >> nth={ko}", 700)
    lay_open = js("return { on: LRFMapEdit.on(), picked: LRFMapEdit.picked().sort() };")
    press(page, "#leDone", 700)
    resumed = js("return { card: card() && card().dataset.kind, sel: S.sel && S.sel.id, walking: LRFCard.walking(), count: hook('card-settle-count') ? hook('card-settle-count').textContent : '', rings: [...document.querySelectorAll('#mapBeds [data-bed]')].filter(g => g.classList.contains('to-settle')).length, plan: all() === arg };", before_walk)
    check("a mend that opens Edit layout picks every bed of the garden there, as the list's own does",
          ko is not None and lay_open["on"] and lay_open["picked"] == items[0]["mates"], [ko, lay_open, items[0]["mates"]])
    check("Done in that Edit layout and the walk goes on: the card on the bed to settle, “To settle 1 of N”, the rings still on the map, and nothing changed",
          resumed["card"] == "bed" and resumed["sel"] in items[0]["beds"] and resumed["walking"] and resumed["count"] == f"To settle 1 of {n_settle}" and resumed["rings"] >= 2 and resumed["plan"], resumed)
    press(page, "[data-hook='card-close']", 500)
    back_d = js("return E.d2s(S.date);")
    check("× ends the walk: no bed is ringed on the map any more, and the planning date is back where the walk found it", rings() == [] and not js("return !!card();") and back_d == d0, [rings()[:5], back_d, d0])
    # walked again, with the date changed by hand on the way: × leaves his date
    press(page, "#settleBadge", 300); press(page, "#looseList [data-loose='ground']", 700)
    hand = js("const d = E.addDays(S.date, 3); A.setDate(d); return E.d2s(d);"); wait(300)
    press(page, "[data-hook='card-close']", 500)
    check("a date he changed during the walk is his: × leaves it", js("return E.d2s(S.date);") == hand and rings() == [], [hand, js("return E.d2s(S.date);")])
    # his date set mid-walk, then ›: × gives back his date, not the walk's (Codex on #130)
    press(page, "#settleBadge", 300); press(page, "#looseList [data-loose='ground']", 700)
    hand2 = js("const d = E.addDays(S.date, 5); A.setDate(d); return E.d2s(d);"); wait(300)
    press(page, "[data-hook='card-settle-next']", 600)
    moved = js("return E.d2s(S.date);")
    press(page, "[data-hook='card-close']", 500)
    check("his date set mid-walk, then › to the next thing to settle, then ×: the date left is his, not the walk's", js("return E.d2s(S.date);") == hand2 and rings() == [], [hand2, moved, js("return E.d2s(S.date);")])
    # a walk started by a mend on a bed picked on the map gives the date back as well
    js(f"A.setDate(E.s2d('{pick['date']}')); A.select({{ type: 'bed', id: arg }}); return null;", items[0]["beds"][0]); wait(500)
    if k is not None: press(page, f"[data-hook='card-settle-mend'] >> nth={k}", 700)
    started = js("return { walking: LRFCard.walking(), d: E.d2s(S.date) };")
    press(page, "[data-hook='card-undo']", 600)
    press(page, "[data-hook='card-close']", 500)
    check("a walk started by a mend on a bed picked on the map: Undo, then ×, and the planning date is back where the walk found it",
          started["walking"] and js("return E.d2s(S.date);") == pick["date"] and rings() == [] and js("return all();") == before_walk, [started, js("return E.d2s(S.date);"), pick["date"]])
    # his change of view wins: to Seeds mid-walk (with Edit layout open from a mend, and without), and the walk ends there
    press(page, "#settleBadge", 300); press(page, "#looseList [data-loose='ground']", 700)
    if ko is not None: press(page, f"[data-hook='card-settle-mend'] >> nth={ko}", 700)
    lay_mid = js("return LRFMapEdit.on();")
    js("A.setView('seeds'); return null;"); wait(600)
    on_seeds = js("return { view: S.view, walking: LRFCard.walking(), d: E.d2s(S.date) };")
    js("A.setView('map'); return null;"); wait(600)
    after_map = {"rings": rings(), "card": js("return !!card();")}
    press(page, "#settleBadge", 300); press(page, "#looseList [data-loose='ground']", 700)
    js("A.setView('seeds'); return null;"); wait(500)
    plain = js("return { view: S.view, walking: LRFCard.walking() };")
    js("A.setView('map'); return null;"); wait(500)
    check("a change of view to Seeds mid-walk, with Edit layout open from a mend or not, stays on Seeds and ends the walk: no rings when the Map is opened again, and the date given back",
          lay_mid and on_seeds["view"] == "seeds" and not on_seeds["walking"] and on_seeds["d"] == pick["date"] and after_map["rings"] == [] and plain["view"] == "seeds" and not plain["walking"] and rings() == [], [lay_mid, on_seeds, after_map, plain])
    # an answer goes only with the pick its own press made: a bed's change, then a quick press on one of its rows, and the planting's card says nothing of it (Codex on #130)
    js(f"A.setDate(E.s2d('{pick['date']}')); A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(500)
    before_c = js("return all() + JSON.stringify(S.plan.beds);"); quiet()
    page.locator("[data-hook='card'] [data-hook='card-sale']").first.click()
    page.locator(f"[data-hook='card'] [data-hook='card-planting'][data-planting='{PID}']").first.click()
    page.locator("[data-hook='card'] [data-hook='bed-planting-full']").first.click(); wait(400)
    carried = js("const s = hook('card-said'); return { kind: card() && card().dataset.kind, said: drawn(s) ? s.textContent : '', undo: drawn(hook('card-undo')) };")
    js("A.undo(); return null;"); wait(400); quiet()   # the Undo's own toast must not lie over the list opened next
    check("a bed's change answered on its card, then a quick press that opens one of its plantings: the planting's card says nothing of the bed's change, and offers no Undo for it",
          carried["kind"] == "planting" and carried["said"] == "" and not carried["undo"] and js("return all() + JSON.stringify(S.plan.beds);") == before_c, carried)
    js(f"A.setDate(E.s2d('{pick['date']}')); return null;")

    # ══ the plan's figure, in the map's key (#130, scope 4) ══
    kf = js("""const f = hook('map-key-figure'), sp = S.plan.beds.filter(b => b.active !== false && !eng.isPool(b)), day = { text: drawn(f) ? f.textContent : '', want: sp.filter(b => eng.cropsAt(b.id, S.date).length).length + ' of ' + sp.length + ' spaces' };
      LRFMap.wholeSeason(true); const season = { text: drawn(f) ? f.textContent : '', want: S.plan.plantings.length + ' plantings' }; LRFMap.wholeSeason(false); return { day, season, title: document.querySelector('#mapBar .bar-title').textContent };""")
    check("the map's key carries the plan's figure: the spaces planted of all spaces on the planning date, and with Whole season the season's plantings",
          kf["day"]["text"] == kf["day"]["want"].replace(",", "") and kf["season"]["text"].replace(",", "") == kf["season"]["want"] and kf["title"] == "On this date", kf)

    # ══ a newer plan that came with this copy: a row of Loose ends, not a notice in a panel ══
    js("S.newer = { backup: '2027-01-12T09:00:00Z', held: '2026-12-01T09:00:00Z', counts: { plantings: 600 } }; LRFPanels.drawLoose(); return null;"); wait(400)
    press(page, "#settleBadge", 300)
    nw = js("return [...document.querySelectorAll('#looseList [data-loose]')].map(r => r.dataset.loose);")
    press(page, "#looseList [data-loose='newer']", 500)
    sheet = js("const d = document.querySelector('dialog[open]'); return { text: d ? d.textContent : '', keep: !!d && !!d.querySelector('[data-hook=\"newer-keep\"]') };")
    if sheet["text"]: page.keyboard.press("Escape"); wait(300)
    js("S.newer = null; LRFPanels.drawLoose(); return null;"); wait(300)
    check("with the card on, a newer plan that came with this copy is a row of Loose ends, needing him first, and opens a sheet with its two choices; no panel says it",
          nw[:1] == ["newer"] and "A newer plan came with this copy" in sheet["text"] and sheet["keep"] and not js("return panel();"), [nw, sheet])
    js("window.__gaps = A.photoGaps; A.photoGaps = () => ({ map: true, varieties: 0 }); window.__file = 0; $('photosFile').click = () => { window.__file++; }; LRFPanels.drawLoose(); return null;"); wait(400)
    press(page, "#settleBadge", 300)
    pr = js("const r = document.querySelector('#looseList [data-loose=\"photos\"]'); return { row: !!r, kind: r ? r.previousElementSibling && [...document.querySelectorAll('#looseList [data-kind], #looseList [data-loose]')].reverse().find(x => x.dataset.kind && x.compareDocumentPosition(r) & 4)?.dataset.kind : null };")
    press(page, "#looseList [data-loose='photos']", 500)
    ps = js("const d = document.querySelector('dialog[open]'); return { text: d ? d.textContent : '' };")
    press(page, "dialog[open] .btn.primary", 400)
    pf = js("return window.__file;")
    js("A.photoGaps = window.__gaps; delete $('photosFile').click; LRFPanels.drawLoose(); return null;"); wait(300)
    check("with the card on, pictures missing are a row of Loose ends, when he has a minute: it opens a sheet that says what is missing, and its “Add photos…” opens the file picker",
          pr["row"] and pr["kind"] == "minute" and "The farm photo" in ps["text"] and pf == 1, [pr, ps, pf])
    js("A.select(null); return null;"); wait(300)

    # ══ To place's two lines, in his words ══
    wt = js(f"""A.sendToWait('{PID}'); LRFPanels.setScope('wait'); return {{ lead: hook('waiting-lead') ? hook('waiting-lead').textContent : '', foot: hook('lib-hint') ? hook('lib-hint').textContent : '' }};""")
    wait(200)
    check("To place chosen: the line under the switch reads “Not in a bed yet, so not in the forecast, seed or sowing lists.” and the line at the library's foot “Drag one onto a bed or a row. It keeps its date.”",
          wt["lead"] == "Not in a bed yet, so not in the forecast, seed or sowing lists." and wt["foot"] == "Drag one onto a bed or a row. It keeps its date.", wt)
    js("A.undo(); LRFPanels.setScope('mine'); A.select(null); return null;"); wait(300)

    # ══ on a phone: whatever is pressed on the card, its menu and its calendar is 44 high ══
    page.set_viewport_size({"width": 390, "height": 844}); wait(400)
    js(f"if ($('wkFull') && drawn($('wkFull'))) $('wkFull').click(); A.setView('map'); A.select({{ type: 'planting', id: '{PID}' }}); return null;"); wait(600)
    hi = lambda sel: js("const el = document.querySelector(arg); return el ? Math.round(el.getBoundingClientRect().height) : 0;", sel)
    ph = {"x": hi("[data-hook='card-close']"), "date": hi("[data-hook='card-date']"), "variety": hi("[data-hook='card-variety']"), "row": hi("[data-hook='card-row'] .card-row-head")}
    press(page, "[data-hook='card-more']", 300); ph["menu"] = hi("[data-hook='card-menu-item']"); page.keyboard.press("Escape"); wait(200)
    press(page, "[data-hook='card-date']", 300); ph["day"] = hi("[data-hook='card-cal-day']"); page.keyboard.press("Escape"); wait(200)
    ph["help"] = hi("[data-hook='card'] [data-hook='use-help']"); ph["full"] = hi("[data-hook='card-full']")
    ph["inside"] = js("const c = card(); if (!c) return false; const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth;")
    check("on a phone (390 wide) the card stands inside the screen, and its ×, date, variety, rows, menu and calendar days, Grown for sale's \"?\" and Planting details are 44 high", ph["inside"] and all(ph[k] >= 44 for k in ["x", "date", "variety", "row", "menu", "day", "help", "full"]), ph)
    page.set_viewport_size({"width": WIDTH, "height": 960}); wait(400)
    js("A.setView('map'); return null;"); wait(300)

    # ══ Find (#128) opens a bed and a planting in the docked card, with the tick on: no side panel ══
    def found(text, kind, id_):
        js("A.setView('map'); A.select(null); return null;"); wait(300)
        if not js("return LRFFind.isOpen();"): page.keyboard.press("Control+k"); wait(200)
        if page.locator("[data-hook='find-box']").count(): page.fill("[data-hook='find-box']", text); wait(300)
        row = page.locator(f"[data-hook='find-row'][data-kind='{kind}'][data-id='{id_}']")
        if not row.count():
            for _ in range(6):
                more = page.locator(f"[data-hook='find-all'][data-kind='{kind}']")
                if not more.count(): break
                more.first.click(); wait(200)
            row = page.locator(f"[data-hook='find-row'][data-kind='{kind}'][data-id='{id_}']")
        hit = row.count() > 0
        if hit: row.first.click(); wait(700)
        return {"hit": hit, **js("return { kind: card() && card().dataset.kind, sel: S.sel && S.sel.type + ':' + S.sel.id, panel: panel(), view: S.view, find: LRFFind.isOpen() };")}
    fb = found(pick["label"], "bed", BED)
    fp = found(pick["title"], "planting", PID)
    js("A.select(null); return null;"); wait(300)
    check("Find opens a bed and a planting from its results in the docked card, with no side panel (tick on)",
          fb["hit"] and fb["kind"] == "bed" and fb["sel"] == "bed:" + BED and not fb["panel"] and fb["view"] == "map" and fp["hit"] and fp["kind"] == "planting" and fp["sel"] == "planting:" + PID and not fp["panel"], [fb, fp])

    # ══ unticked: as before ══
    js("A.setView('map'); return null;"); wait(300)
    press(page, "#mapHelp", 400); press(page, "[data-hook='card-try']", 400); page.keyboard.press("Escape"); wait(200)
    js(f"A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(400)
    un = js("let kept = 'x'; try { kept = localStorage.getItem('lrf.tryCard'); } catch (_) {} return { kept, card: !!card(), panel: panel(), dims: drawn($('bedDims')), attr: document.body.dataset.card || null };")
    check("unticked, the browser keeps 0 and a bed opens in the side panel again, with nothing of the card", un["kept"] == "0" and not un["card"] and un["panel"] and un["dims"] and not un["attr"], un)
    js("A.select(null); return null;")

    # ══ Work, on a pretended day in the season (May 5 of the plan's year, ten in the morning): jobs, the sowing and a failure, each
    # recorded from the card on the one calendar, which says what a day would do before it is picked (#130, scope 3) ══
    year = js("return A.planYear();")
    page = browser.new_context(viewport={"width": WIDTH, "height": 960}).new_page()
    page.add_init_script(f"(() => {{ const R = Date, off = new R({year}, 4, 5, 10).getTime() - R.now(); class D extends R {{ constructor(...a) {{ if (a.length) super(...a); else super(R.now() + off); }} static now() {{ return R.now() + off; }} }} window.Date = D; try {{ localStorage.setItem('lrf.tryCard', '1'); }} catch (_) {{}} }})();")
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    open_page(); wait(400)
    strip = "const strip = t => t.replace(/\\d{4}-\\d\\d-\\d\\dT[0-9:.]+Z/g, 'T').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'U');"   # the moment a record was made, and the batch it was given
    job = js("""for (const p of S.plan.plantings) { const r = eng.calc(p); if (!r || eng.isPool(r.b) || !eng.isSoilBed(r.b) || p.failed) continue;
        const st = LRFWeek.steps(eng, p).find(st => !st.done && !st.passed && !st.seed && st.kind !== 'sow'); if (st) return { id: p.id, kind: st.kind }; } return null;""")
    today = js("return A.today();")
    def open_work(pid):
        js(f"A.setView('map'); A.select({{ type: 'planting', id: '{pid}' }}); return null;"); wait(400)
        if not js("const r = document.querySelector('[data-hook=\"card-row\"][data-row=\"work\"]'); return !!r && r.classList.contains('open');"): press(page, "[data-hook='card-row'][data-row='work'] .card-row-head", 300)
    jr = None
    if job:
        open_work(job["id"]); before = js("return all();"); quiet()
        press(page, f"[data-hook='card-job-record'][data-job='{job['kind']}']", 300)
        dayb = page.locator(f"[data-hook='card-cal-day'][data-day='{today}']")
        says = ""
        if dayb.count(): dayb.first.hover(); wait(200); says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';"); dayb.first.click(); wait(500)
        got = js(strip + f"return {{ rec: strip(rec('{job['id']}')), said: drawn(hook('card-said')) ? hook('card-said').textContent : '', undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show'), back: drawn(hook('card-job-back')) }};")
        js("A.undo(); return null;"); wait(300)
        want = js(strip + f"A.recordWork([{{ id: '{job['id']}', kind: '{job['kind']}' }}], {{ date: '{today}' }}); const w = strip(rec('{job['id']}')); A.undo(); return w;"); wait(300)
        jr = {"says": says, "same": got["rec"] == want, "said": got["said"], "undo": got["undo"], "toast": got["toast"], "back": got["back"], "plan": js("return all();") == before}
    check("a job recorded from the card's Work on the calendar: the day says how it stands against the plan's day before it is picked, the planting gets what Tasks' own record gives it, answered on the card with Undo",
          bool(jr) and "(planned" in jr["says"] and ("late" in jr["says"] or "early" in jr["says"]) and jr["same"] and jr["undo"] and not jr["toast"] and jr["plan"], [job, jr])
    tb = None
    if job:
        open_work(job["id"]); before = js("return all();")
        js(f"A.recordWork([{{ id: '{job['id']}', kind: '{job['kind']}' }}], {{ date: '{today}' }}); return null;"); wait(400)
        press(page, f"[data-hook='card-job-back'][data-job='{job['kind']}']", 500)
        tb = {"got": js(strip + f"return strip(rec('{job['id']}'));"), "said": js("return drawn(hook('card-said')) ? hook('card-said').textContent : '';")}
        js("A.undo(); return null;"); wait(300)
        tb["want"] = js(strip + f"A.takeBackWork([{{ id: '{job['id']}', kind: '{job['kind']}' }}]); const w = strip(rec('{job['id']}')); A.undo(); return w;"); wait(300)
        js("A.undo(); return null;"); wait(300)
        tb["back"] = tb["got"] == tb["want"] and js("return all();") == before
    check("“Take back” on a recorded job in the card's Work gives the planting what Tasks' own take back gives it, said on the card", bool(tb) and tb["back"] and "taken back" in tb["said"], [job, tb])
    # a later step recorded from the card closes its sowing, never recorded: said before on the calendar and after on the card, in
    # Tasks' words, with Take seed off stock beside Undo on the card (js/sowview.js closesSowings: one reading for Tasks, the panel
    # and the card). With seed on hand (an older lot and a newer, given newest first): taken on the press only, on the day it was
    # planned, the plan's own amount from the older lot first, as a step of its own
    cs = js("""const V = LRFSowView, SL = LRFSeedLib, today = A.today(), open = t => t.state === 'open' || t.state === 'part', late = new Set(V.tasks().filter(t => t.sow && open(t) && t.due < today).flatMap(t => t.items().map(i => i.id)));
      for (const t of V.tasks().filter(t => !t.sow && open(t) && t.due === today && t.half === 'nursery')) for (const i of t.items()) if (late.has(i.id)) { const p = eng.planting(i.id), s = SL.sowing(eng, p), r = eng.calc(p);
        if (r && !eng.isPool(r.b) && s.stockUnit === 'seeds' && s.estimate >= 3) return { id: i.id, kind: i.kind, key: s.key, need: s.estimate, sow: s.kind, planned: E.d2s(s.planned), said: LRFUI.DAYS[s.planned.getDay()] + ' ' + LRFUI.day(s.planned), whole: JSON.stringify(S.plan) }; }
      return null;""")
    check("the card: today's nursery work holds a planting whose sowing is late and was never recorded, counted in seeds, for the check", cs, cs)
    if cs:
        old, new = cs["need"] // 3, cs["need"] * 2
        lots = "((S.plan.seedInventory || {}).lots || []).filter(l => l.key === " + json.dumps(cs["key"]) + " && l.deleted !== true).map(l => ({ id: l.id, year: l.year, q: Number(l.quantity) })).sort((a, b) => a.year - b.year)"
        js(f"""A.editStock('Seed for the check', (lib, ctx) => LRFSeedLib.addLot(LRFSeedLib.addLot(lib, {{ key: {json.dumps(cs['key'])}, unit: 'seeds', quantity: {new}, status: 'usable', year: 2026 }}, ctx), {{ key: {json.dumps(cs['key'])}, unit: 'seeds', quantity: {old}, status: 'usable', year: 2025 }}, ctx), 'check'); return null;""")
        given = js(f"return {{ lots: {lots}, plan: JSON.stringify(S.plan) }};")
        open_work(cs["id"]); quiet()
        press(page, f"[data-hook='card-job-record'][data-job='{cs['kind']}']", 300)
        dayb = page.locator(f"[data-hook='card-cal-day'][data-day='{today}']")
        says = ""
        if dayb.count(): dayb.first.hover(); wait(200); says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';")
        unpicked = js("return JSON.stringify(S.plan);") == given["plan"]
        check("the card: before a day is picked, its calendar says that the sowing never recorded will count as done and its seed stays in stock, and nothing has changed",
              "1 sowing never recorded will count as done; its seed stays in stock" in says and unpicked, {"says": says, "unpicked": unpicked})
        if dayb.count(): dayb.first.click(); wait(700)
        step = js(f"const p = eng.planting({json.dumps(cs['id'])}), s = hook('card-said'); return {{ said: drawn(s) ? s.textContent : '', undo: drawn(hook('card-undo')) ? hook('card-undo').textContent : null, offer: hooks('card-said-action').filter(drawn).map(b => b.textContent), toast: $('toast').classList.contains('show'), lots: {lots}, done: (p.done || {{}})[{json.dumps(cs['kind'])}] || null, plan: JSON.stringify(S.plan) }};")
        check("the card: picked, its answer on the card says, in Tasks' words, that the sowing never recorded now counts as done and its seed stays in stock, with Undo and then Take seed off stock, and no seed has come off",
              step["done"] == today and "1 sowing never recorded now counts as done; its seed stays in stock" in step["said"] and step["undo"] == "Undo" and step["offer"] == ["Take seed off stock"] and not step["toast"] and step["lots"] == given["lots"], step)
        press(page, "[data-hook='card-said-action']", 800)
        took = js(f"const p = eng.planting({json.dumps(cs['id'])}), u = ((p.workflow || {{}}).seedUse || []), s = hook('card-said'); return {{ said: drawn(s) ? s.textContent : '', offer: hooks('card-said-action').filter(drawn).length + [...document.querySelectorAll('#toast [data-hook=\"toast-action\"]')].filter(b => b.textContent === 'Take seed off stock').length, undo: drawn(hook('card-undo')), lots: {lots}, day: (p.done || {{}})[{json.dumps(cs['sow'])}] || null, used: u.reduce((n, x) => n + (Number(x.quantity) || 0), 0), date: p.date }};")
        was_date = next(p["date"] for p in json.loads(step["plan"])["plantings"] if p["id"] == cs["id"])
        check("the card: Take seed off stock records the sowing on the day it was planned, with the plan's own amount, and moves no date", took["day"] == cs["planned"] and took["used"] == cs["need"] and took["date"] == was_date, {**took, "want": cs})
        check("the card: the seed came off the older lot first, the rest from the newer, none below zero",
              [l["q"] for l in took["lots"]] == [0, new - (cs["need"] - old)] and [l["id"] for l in took["lots"]] == [l["id"] for l in given["lots"]], {"before": given["lots"], "after": took["lots"]})
        check("the card: its answer on the card says the day and the amount in Tasks' words, with Undo alone, so the seed cannot be taken twice",
              took["said"].startswith(f"1 sowing recorded on {cs['said']}, the day it was planned · {cs['need']:,} seeds off stock") and took["undo"] and took["offer"] == 0, took)
        js("A.undo(); return null;"); wait(400)
        u1 = js(f"return {{ plan: JSON.stringify(S.plan), lots: {lots} }};")
        check("the card: one Undo gives back the plan and the lots as the step left them", u1["plan"] == step["plan"] and u1["lots"] == given["lots"])
        js("A.undo(); return null;"); wait(400)
        check("the card: a second Undo gives back the plan as it was before the step", js("return JSON.stringify(S.plan);") == given["plan"])
        js("A.undo(); return null;"); wait(400)   # and the lots the check gave
        check("the card: the plan is exactly as the check found it", js("return JSON.stringify(S.plan);") == cs["whole"])

    def card_answer_more(cs):
        """The card's answer with two buttons (the reviewer of #133): its buttons in order, by hook and place; laid out under the
        words and covering none, at 1280 and 1707; standing as long as the page's toast would; its own Undo pressed; dropped when the
        step is undone from the header, and a stale offer pressed then draws nothing; a sowing skipped or recorded is neither said nor
        offered; a day picked before the planned sowing is the day the sowing is recorded on."""
        if not cs: return
        lots = "((S.plan.seedInventory || {}).lots || []).filter(l => l.key === " + json.dumps(cs["key"]) + " && l.deleted !== true).map(l => ({ id: l.id, year: l.year, q: Number(l.quantity) })).sort((a, b) => a.year - b.year)"
        js(f"""A.editStock('Seed for the check', (lib, ctx) => LRFSeedLib.addLot(lib, {{ key: {json.dumps(cs['key'])}, unit: 'seeds', quantity: {cs['need'] * 2}, status: 'usable', year: 2025 }}, ctx), 'check'); return null;""")
        given = js(f"return {{ lots: {lots}, plan: JSON.stringify(S.plan) }};")
        def step(pid, kind, day):
            open_work(pid); quiet()
            press(page, f"[data-hook='card-job-record'][data-job='{kind}']", 300)
            d = page.locator(f"[data-hook='card-cal-day'][data-day='{day}']")
            says = ""
            if d.count(): d.first.hover(); wait(200); says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';"); d.first.click(); wait(700)
            return says
        ANSWER = "const s = hook('card-said'); return { drawn: drawn(s), text: drawn(s) ? (hook('card-said-text') || s).textContent : '', buttons: drawn(s) ? [...s.querySelectorAll('button')].map(b => [b.dataset.hook, b.textContent]) : [] };"
        step(cs["id"], cs["kind"], today); t0 = __import__("time").time()
        a = js(ANSWER)
        check("the card's answer: Undo first, then Take seed off stock, read by their hooks in the order they stand",
              a["buttons"] == [["card-undo", "Undo"], ["card-said-action", "Take seed off stock"]], a)
        # laid out: every button under the last line of the words, none cut, at 1280 and at 1707
        LAYOUT = """const s = hook('card-said'), t = hook('card-said-text'); if (!drawn(s) || !t) return null; const r = document.createRange(); r.selectNodeContents(t); const lines = [...r.getClientRects()], last = lines[lines.length - 1], box = s.getBoundingClientRect();
          const bs = [...s.querySelectorAll('button')].map(b => b.getBoundingClientRect()), meets = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
          return { lines: lines.length, over: bs.filter(b => lines.some(l => meets(b, l))).length, under: bs.every(b => b.top >= last.bottom - 0.5), inside: bs.every(b => b.top >= box.top - 0.5 && b.bottom <= box.bottom + 0.5 && b.left >= box.left - 0.5 && b.right <= box.right + 0.5), cut: s.scrollHeight > s.clientHeight + 1 || t.scrollHeight > t.clientHeight + 1,
            gap: bs.length ? Math.min(...bs.map(b => b.top)) - last.bottom : null, step: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--space-8')) };"""
        laid = {}
        for w in (1280, 1707):
            page.set_viewport_size({"width": w, "height": 960}); wait(300); laid[w] = js(LAYOUT)
        page.set_viewport_size({"width": WIDTH, "height": 960}); wait(300)
        check("the card's answer with two buttons: at 1280 and at 1707 the buttons stand under the last line of its words, meet none of them, and nothing of the answer is cut",
              all(x and x["over"] == 0 and x["under"] and x["inside"] and not x["cut"] and x["step"] > 0 and x["gap"] >= x["step"] - 0.5 for x in laid.values()), laid)
        # it stands as long as the page's toast would hold an answer with two buttons, not the card's 8 s
        hold = js("return LRFUI.toastFor(2);")
        wait(max(0, int((hold / 1000 - 1.5 - (__import__("time").time() - t0)) * 1000)))
        late = js(ANSWER)
        check("the card's answer with two buttons still stands, with both, as long as the page's toast would hold it", hold > 8000 and late["drawn"] and late["buttons"] == a["buttons"], {"hold": hold, **late})
        # its own Undo, pressed: the step goes, and the plan is as before it
        press(page, "[data-hook='card-said'] [data-hook='card-undo']", 600)
        ud = js("const s = hook('card-said'); return { plan: JSON.stringify(S.plan), said: drawn(s) ? s.textContent : '', offers: [...document.querySelectorAll('button')].filter(b => b.textContent === 'Take seed off stock' && drawn(b)).length, toast: $('toast').classList.contains('show') ? $('toast').textContent : '' };")
        check("the card's answer: its Undo, pressed, takes the step back: the plan is as it was before it, the card says “Undid: …”, and no offer stands anywhere",
              ud["plan"] == given["plan"] and ud["said"].startswith("Undid: ") and ud["offers"] == 0 and "Take seed off stock" not in ud["toast"], {k: ud[k] for k in ("said", "offers", "toast")})
        # an answer with one button (the offer's own) goes after about 8 s, not the two-button answer's time
        step(cs["id"], cs["kind"], today); press(page, "[data-hook='card-said-action']", 300); t1 = __import__("time").time()
        one = js(ANSWER)
        wait(max(0, int((9.3 - (__import__("time").time() - t1)) * 1000)))
        gone = js(ANSWER)
        check("the card: an answer with one button (the offer taken) is said, and is gone again by about 9 s", one["buttons"] == [["card-undo", "Undo"]] and not gone["drawn"], {"one": one, "after": gone})
        js("A.undo(); A.undo(); return null;"); wait(400)
        # a later change on the same card (its variety) while the answer shows: the answer never comes back when the later line runs out
        other = js(f"const p = eng.planting({json.dumps(cs['id'])}), v = eng.varietiesOf(p.cropId).find(v => v.id !== p.varietyId); return v ? v.id : null;")
        step(cs["id"], cs["kind"], today); t2 = __import__("time").time(); wait(800)
        if other and page.locator("[data-hook='card-variety']").count(): page.select_option("[data-hook='card-variety']", other); wait(400)
        wait(max(0, int((12.5 - (__import__("time").time() - t2)) * 1000)))
        back = js("const s = hook('card-said'); return { said: drawn(s) ? s.textContent : '', offers: [...document.querySelectorAll('button')].filter(b => b.textContent === 'Take seed off stock').length, undo: S.undo.length };")
        check("the card: the variety changed on the same card a second after the step, the step's answer never comes back: 12 s on, no answer of it and no Take seed off stock anywhere",
              bool(other) and "never recorded" not in back["said"] and back["offers"] == 0, {"other": other, **back})
        js("A.undo(); A.undo(); return null;"); wait(400)
        # two steps: a Tasks offer (14 s toast) for one planting, then the card's step for another: the old Tasks toast closes (#483),
        # its stale Undo leaves the card's step intact, and a later sowing on the other planting drops the card's answer for good
        two = js(f"""const V = LRFSowView, today = A.today(), open = t => t.state === 'open' || t.state === 'part', late = new Set(V.tasks().filter(t => t.sow && open(t) && t.due < today).flatMap(t => t.items().map(i => i.id)));
          const t = V.tasks().find(t => !t.sow && open(t) && t.due === today && t.half === 'nursery' && t.items().length === 1 && t.items()[0].id !== {json.dumps(cs['id'])} && late.has(t.items()[0].id)); return t ? {{ key: t.key, id: t.items()[0].id }} : null;""")
        tw = None
        if two:
            js("A.select(null); A.setView('sow'); return null;"); wait(800)
            js("const r = hooks('tasks-row').find(r => r.dataset.line === arg); if (r) r.scrollIntoView({ block: 'center' }); return null;", two["key"]); wait(200)
            row_tick = page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(two["key"])}] [data-hook="tasks-tick"]')
            if row_tick.count(): row_tick.click(); wait(1200)
            js("window.__staleTasksUndo = [...document.querySelectorAll('#toast [data-hook=\"toast-action\"]')].find(b => b.textContent === 'Undo') || null; return null;")
            step(cs["id"], cs["kind"], today); t3 = __import__("time").time()
            tasks_toast_gone = not js("return $('toast').classList.contains('show') || !!document.querySelector('#toast [data-hook=\"toast-action\"]');")
            js("if (window.__staleTasksUndo) window.__staleTasksUndo.click(); return null;"); wait(400)
            card_still_done = js(f"return !!((eng.planting({json.dumps(cs['id'])}).done || {{}})[{json.dumps(cs['kind'])}]);")
            js("const s = LRFSeedLib.sowing(eng, eng.planting(arg)); if (s) A.recordSowing(arg, { date: E.d2s(s.planned), follow: false }); return null;", two["id"]); wait(500)
            wait(max(0, int((11 - (__import__("time").time() - t3)) * 1000)))
            tw = {"gone": tasks_toast_gone, "kept": card_still_done, **js("const s = hook('card-said'); return { said: drawn(s) ? s.textContent : '', offers: hooks('card-said-action').filter(drawn).length, sown: !!(eng.planting(arg).done || {})[LRFSeedLib.sowing(eng, eng.planting(arg)).kind] };", two["id"])}
            for _ in range(3): js("A.undo(); return null;"); wait(300)
        check("the card: a newer step on the card closes an earlier Tasks toast, its stale Undo leaves the card's step intact, and a later step drops the card's answer for good",
              bool(tw) and tw["gone"] and tw["kept"] and tw["sown"] and "never recorded" not in tw["said"] and tw["offers"] == 0, {"subject": two, **(tw or {})})
        check("the card: the plan is as it was after the answers' walks", js("return JSON.stringify(S.plan);") == given["plan"], None)
        # undone from the header while the answer shows: the answer goes, as the page's toast does; a stale offer pressed draws nothing
        step(cs["id"], cs["kind"], today)
        js("window.__offer = hook('card-said-action') || null; return null;")
        press(page, "#undoBtn", 600)
        st = js(f"const p = eng.planting({json.dumps(cs['id'])}); return {{ offer: hooks('card-said-action').filter(drawn).length, undo: drawn(hook('card-undo')) && hook('card-said').textContent.includes('never recorded'), plan: JSON.stringify(S.plan) }};")
        check("the card: the step undone from the header, its answer goes, with its Undo and its offer", st["offer"] == 0 and not st["undo"] and st["plan"] == given["plan"], {k: st[k] for k in ("offer", "undo")})
        js("if (window.__offer) window.__offer.click(); return null;"); wait(600)
        stale = js(f"const p = eng.planting({json.dumps(cs['id'])}); return {{ sown: (p.done || {{}})[{json.dumps(cs['sow'])}] || null, lots: {lots}, plan: JSON.stringify(S.plan) }};")
        check("the card: a stale Take seed off stock pressed after the step was undone records no sowing and draws no seed", js("return !!window.__offer;") and stale["sown"] is None and stale["lots"] == given["lots"] and stale["plan"] == given["plan"], stale)
        # a sowing skipped, and a sowing recorded: neither said before nor after, nor offered
        for how in ("skipped", "recorded"):
            js(f"""const p = eng.planting({json.dumps(cs['id'])}); if ('{how}' === 'skipped') A.skipWork([{{ id: p.id, kind: {json.dumps(cs['sow'])} }}], A.today()); else A.recordSowing(p.id, {{ date: {json.dumps(cs['planned'])} }}); return null;"""); wait(300)
            says = step(cs["id"], cs["kind"], today); b = js(ANSWER)
            check(f"the card: a sowing {how} is not said before the step, nor after it, and nothing is offered", "never recorded" not in says and b["drawn"] and "never recorded" not in b["text"] and b["buttons"] == [["card-undo", "Undo"]], {"says": says, **b})
            js("A.undo(); A.undo(); return null;"); wait(400)
        check("the card: the plan is as it was, after the sowing skipped and recorded", js("return JSON.stringify(S.plan);") == given["plan"])
        js("A.undo(); return null;"); wait(400)   # the lot the check gave
        # a day picked on the card's calendar before the planned sowing: the sowing is recorded on that day, and said so
        ea = js("""const V = LRFSowView, SL = LRFSeedLib, today = A.today(), open = t => t.state === 'open' || t.state === 'part';
          for (const t of V.tasks().filter(t => t.half === 'nursery' && !t.sow && open(t) && t.due > today)) for (const i of t.items()) { const p = eng.planting(i.id), s = SL.sowing(eng, p), r = eng.calc(p);
            if (r && !eng.isPool(r.b) && s && !s.done && !s.sown && s.stockUnit === 'seeds' && E.d2s(s.planned) > today && SL.onTasks(eng, p, A.planYear())) return { id: i.id, kind: i.kind, sow: s.kind, day: E.d2s(E.addDays(E.s2d(today), -2)), plan: JSON.stringify(S.plan) }; }
          return null;""")
        check("the card: a planting whose sowing is planned after today has a later step to record now, for the check", ea, ea)
        if ea:
            step(ea["id"], ea["kind"], ea["day"])
            press(page, "[data-hook='card-said-action']", 700)
            er = js(f"const p = eng.planting({json.dumps(ea['id'])}), s = hook('card-said'); return {{ day: (p.done || {{}})[{json.dumps(ea['sow'])}] || null, said: drawn(s) ? s.textContent : '' }};")
            check("the card: a day picked before the planned sowing is the day the sowing is recorded on, and the answer says it is the day of the step that followed", er["day"] == ea["day"] and "the day of the step that followed" in er["said"], {**er, "want": ea["day"]})
            js("A.undo(); A.undo(); return null;"); wait(400)
            check("the card: the plan is exactly as found, after the day picked early", js("return JSON.stringify(S.plan);") == ea["plan"])
    card_answer_more(cs)
    sow = js("""for (const p of S.plan.plantings) { const r = eng.calc(p), s = A.sowingOf(p); if (!r || eng.isPool(r.b) || p.failed || !s || s.done || s.sown || s.failed || (s.unit !== 'seeds' && s.unit !== 'g')) continue;
        if (E.d2s(s.planned) > A.today()) return { id: p.id }; } return null;""")
    sr = None
    if sow:
        open_work(sow["id"]); before = js("return all();"); quiet()
        page.locator("[data-hook='card-sow-quantity']").fill("7"); wait(100)
        press(page, "[data-hook='card-sow-record']", 300)
        dayb = page.locator(f"[data-hook='card-cal-day'][data-day='{today}']")
        says = ""
        if dayb.count(): dayb.first.hover(); wait(200); says = js("const s = hook('card-cal-says'); return s ? s.textContent : '';"); dayb.first.click(); wait(500)
        got = js(strip + f"return {{ rec: strip(rec('{sow['id']}')), inv: strip(JSON.stringify(S.plan.seedInventory || null)), undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show') }};")
        js("A.undo(); return null;"); wait(300)
        want = js(strip + f"A.recordSowing('{sow['id']}', {{ date: '{today}', quantity: '7' }}); const w = {{ rec: strip(rec('{sow['id']}')), inv: strip(JSON.stringify(S.plan.seedInventory || null)) }}; A.undo(); return w;"); wait(300)
        sr = {"says": says, "rec": got["rec"] == want["rec"], "inv": got["inv"] == want["inv"], "undo": got["undo"], "toast": got["toast"], "plan": js("return all();") == before}
    check("a sowing recorded from the card with the seed typed: the calendar says the day against the plan's and what stock is left before it is picked, and the planting and the seed get what the panel's Record gives them, with Undo on the card",
          bool(sr) and "(planned" in sr["says"] and ("left after this" in sr["says"] or "on hand" in sr["says"]) and sr["rec"] and sr["inv"] and sr["undo"] and not sr["toast"] and sr["plan"], [sow, sr])
    sb = None
    if sow:
        before = js("return all();")
        js(f"A.recordSowing('{sow['id']}', {{ date: '{today}', quantity: '7' }}); return null;"); wait(300)
        open_work(sow["id"]); quiet()
        press(page, "[data-hook='card-sow-back']", 500)
        sb = {"got": js(strip + f"return {{ rec: strip(rec('{sow['id']}')), inv: strip(JSON.stringify(S.plan.seedInventory || null)) }};"), "undo": js("return drawn(hook('card-undo'));"), "toast": js("return $('toast').classList.contains('show');")}
        js("A.undo(); return null;"); wait(300)
        sb["want"] = js(strip + f"A.takeBackSowing('{sow['id']}'); const w = {{ rec: strip(rec('{sow['id']}')), inv: strip(JSON.stringify(S.plan.seedInventory || null)) }}; A.undo(); return w;"); wait(300)
        js("A.undo(); return null;"); wait(300)
        sb["back"] = js("return all();") == before
    check("“Take it back” on a recorded sowing in the card's Work gives the planting and the seed what the panel's own gives them, with Undo on the card",
          bool(sb) and sb["got"] == sb["want"] and sb["undo"] and not sb["toast"] and sb["back"], sb)
    fail = js("""for (const p of S.plan.plantings) { const r = eng.calc(p); if (!r || eng.isPool(r.b) || !eng.isSoilBed(r.b) || p.failed) continue; const g = A.failedRange(p); if (g && g.lo < g.hi) return { id: p.id, lo: g.lo, hi: g.hi }; } return null;""")
    fr = None
    if fail:
        js(f"A.setView('map'); A.select({{ type: 'planting', id: '{fail['id']}' }}); return null;"); wait(400)
        before = js("return all();"); quiet()
        press(page, "[data-hook='card-more']", 300)
        item = page.locator("[data-hook='card-menu-item'][data-act='fail']")
        hasitem = item.count() > 0
        if hasitem: item.first.click(); wait(500)
        cal = js("""const c = document.querySelector('[data-hook="card-cal"][data-use="card-fail-cal"]');
          if (!c) return { cal: false, off: 0 };
          const en = c.querySelector('[data-hook="card-cal-day"]:not(:disabled)');
          const dis = c.querySelector('[data-hook="card-cal-day"]:disabled');
          const es = en && getComputedStyle(en), ds = dis && getComputedStyle(dis);
          return { cal: true, off: [...c.querySelectorAll('[data-hook="card-cal-day"]')].filter(b => b.disabled && b.dataset.day > arg).length,
            distinct: !!(es && ds && es.color !== ds.color && ds.cursor === 'default'), enBg: es ? es.backgroundColor : '' };""", fail["hi"])
        dis_hover_bg = ""
        dis_day = page.locator("[data-hook='card-cal'][data-use='card-fail-cal'] [data-hook='card-cal-day']:disabled")
        if dis_day.count():
            dis_day.first.hover(); wait(100)
            dis_hover_bg = dis_day.first.evaluate("el => getComputedStyle(el).backgroundColor")
        dayb = page.locator(f"[data-hook='card-cal-day'][data-day='{fail['hi']}']")
        says = ""
        if dayb.count(): dayb.first.hover(); wait(200); says = js("const s = hook('card-fail-says'); return s ? s.textContent : '';"); dayb.first.click(); wait(500)
        got = js(f"const p = eng.planting('{fail['id']}'); return {{ on: p.failed && p.failed.on, line: drawn(hook('card-failed')) ? hook('card-failed').textContent : '', back: drawn(hook('card-failed-back')), undo: drawn(hook('card-undo')), toast: $('toast').classList.contains('show') }};")
        press(page, "[data-hook='card-failed-back']", 500)
        off = js(f"const p = eng.planting('{fail['id']}'); return !p.failed;")
        js("A.undo(); A.undo(); return null;"); wait(300)
        fr = {"item": hasitem, "cal": cal, "dis_hover_bg": dis_hover_bg, "says": says, "got": got, "off": off, "plan": js("return all();") == before}
    check("“Mark as failed…” in the card's “⋯” opens the calendar on the days it can have failed, which says what that day would do before it is picked; picked, the card says it failed under its head, with its way back, and Undo",
          bool(fr) and fr["item"] and fr["cal"]["cal"] and "Its bed is free from" in fr["says"] and fr["got"]["on"] == fail["hi"] and "Failed" in fr["got"]["line"] and fr["got"]["back"] and fr["got"]["undo"] and not fr["got"]["toast"], [fail, fr])
    check("disabled days in the failure calendar look off and do not fill dark when pointed at",
          bool(fr) and (fr["cal"]["off"] == 0 or (fr["cal"]["distinct"] and fr["dis_hover_bg"] == fr["cal"]["enBg"])), fr and {"cal": fr["cal"], "hover": fr["dis_hover_bg"]})
    check("“Take the mark off” on a failed planting's card takes it off, and Undo gives the plan back", bool(fr) and fr["off"] and fr["plan"], fr)
    if fail:
        open_work(fail["id"])
    fw = js("const b = hook('card-fail'); return { foot: drawn(b) && !!b.closest('[data-row=\"work\"]') };")
    check("“Mark as failed…” stands at the foot of the card's Work too", fw["foot"], fw)
    # a planting that failed frees its ground: an opening on the bed's card, which opens in the card; Undo, and separately "Take the
    # mark off", give the planting back and the plan as it was (the project's rule for this build, with Tasks in)
    fo = None
    if fail:
        before = js("return all();")
        js(f"A.setView('map'); A.select({{ type: 'planting', id: '{fail['id']}' }}); return null;"); wait(400)
        press(page, "[data-hook='card-more']", 300); press(page, "[data-hook='card-menu-item'][data-act='fail']", 500)
        press(page, f"[data-hook='card-cal-day'][data-day='{fail['hi']}']", 600)
        bed_of = js(f"return eng.planting('{fail['id']}').bedId;")
        js(f"A.select({{ type: 'bed', id: '{bed_of}' }}); return null;"); wait(500)
        o = js(f"const o = LRFSuccession.openings(eng, {{ bedId: '{bed_of}', empty: true }}).find(o => E.d2s(o.from) === '{fail['hi']}'); return o ? o.id : null;")
        row = page.locator(f"[data-hook='card'] [data-hook='card-opening'][data-opening='{o}']") if o else None
        shown = bool(row) and row.count() > 0
        if shown: row.first.click(); wait(500)
        opened = js("return { kind: card() && card().dataset.kind, sel: S.sel && S.sel.type, panel: panel() };")
        js("A.undo(); return null;"); wait(400)
        undone = js("return all();") == before
        js(f"A.select({{ type: 'planting', id: '{fail['id']}' }}); return null;"); wait(400)
        press(page, "[data-hook='card-more']", 300); press(page, "[data-hook='card-menu-item'][data-act='fail']", 500)
        press(page, f"[data-hook='card-cal-day'][data-day='{fail['hi']}']", 600)
        press(page, "[data-hook='card-failed-back']", 500)
        off_same = js("return all();") == before
        js("A.undo(); A.undo(); return null;"); wait(400)
        fo = {"opening": o, "shown": shown, "opened": opened, "undone": undone, "off_same": off_same, "back": js("return all();") == before}
    check("a planting marked failed on its card leaves its ground an opening on the bed's card, which opens in the card; Undo, and separately “Take the mark off”, give the plan back as it was",
          bool(fo) and fo["shown"] and fo["opened"]["kind"] == "opening" and fo["opened"]["sel"] == "opening" and not fo["opened"]["panel"] and fo["undone"] and fo["off_same"] and fo["back"], [fail, fo])
    # Tasks' "Show on the map" opens the planting in the docked card with the tick on (#129 taken in)
    js("A.select(null); A.setView('sow'); return null;"); wait(800)
    tk = None
    for k in range(js("return document.querySelectorAll('#swWrap [data-act=\"open\"]').length;") or 0):
        page.locator("#swWrap [data-act='open']").nth(k).click(); wait(300)
        if page.locator("#swWrap [data-act='map']").count(): break
    if page.locator("#swWrap [data-act='map']").count():
        page.locator("#swWrap [data-act='map']").first.click(); wait(800)
        tk = js("return { view: S.view, kind: card() && card().dataset.kind, sel: S.sel && S.sel.type, panel: panel() };")
    check("on Tasks, “Show on the map” opens the planting in the docked card on the Map, with no side panel (tick on)",
          bool(tk) and tk["view"] == "map" and tk["kind"] == "planting" and tk["sel"] == "planting" and not tk["panel"], tk)
    # #486: showing or hiding the card's message never shifts any field inside the card
    steady = {}
    js(f"A.setView('map'); A.select({{ type: 'planting', id: '{PID}' }}); return null;"); wait(400)
    for w in (1280, 1707):
        page.set_viewport_size({"width": w, "height": 960}); wait(300)
        before_y = js("""const d = hook('card-date'), v = hook('card-variety'), s = hook('card-said');
          return d && v ? { date: d.getBoundingClientRect().top, variety: v.getBoundingClientRect().top, said: drawn(s) } : null;""")
        page.select_option("[data-hook='card-variety']", pick["other"]); wait(350)
        during_y = js("""const d = hook('card-date'), v = hook('card-variety'), s = hook('card-said'), mb = $('mapBar');
          return d && v ? { date: d.getBoundingClientRect().top, variety: v.getBoundingClientRect().top,
            said: drawn(s), clearBar: !mb || mb.hidden || !drawn(s) || s.getBoundingClientRect().bottom <= mb.getBoundingClientRect().top + 0.5 } : null;""")
        if w == 1707:
            page.wait_for_function("() => { const s = document.querySelector('[data-hook=\"card-said\"]'); return !s || s.hidden; }", timeout=12000)
            gone_y = js("""const d = hook('card-date'), v = hook('card-variety'), s = hook('card-said');
              return d && v ? { date: d.getBoundingClientRect().top, variety: v.getBoundingClientRect().top, said: drawn(s) } : null;""")
        else:
            gone_y = None
        js("A.undo(); return null;"); wait(350)
        steady[w] = {"before": before_y, "during": during_y, "gone": gone_y}
    page.set_viewport_size({"width": WIDTH, "height": 960}); wait(300)
    check("#486: the card's fields do not move when its message comes or goes at 1280 and 1707",
          all(x["before"] and x["during"] and x["during"]["said"] and x["during"]["clearBar"]
              and abs(x["during"]["date"] - x["before"]["date"]) <= 0.5
              and abs(x["during"]["variety"] - x["before"]["variety"]) <= 0.5
              for x in steady.values())
          and steady[1707]["gone"] and not steady[1707]["gone"]["said"]
          and abs(steady[1707]["gone"]["date"] - steady[1707]["before"]["date"]) <= 0.5
          and abs(steady[1707]["gone"]["variety"] - steady[1707]["before"]["variety"]) <= 0.5, steady)
    # #533: multi-line single-Undo card message never overlaps its text at 1366, and card-sums amount × price agrees with shown dollars
    page.set_viewport_size({"width": 1366, "height": 900}); wait(250)
    js(f"A.setView('map'); A.select({{ type: 'bed', id: '{BED}' }}); return null;"); wait(300)
    press(page, "[data-hook='card-sale']", 300)
    one_said = js("""const s = hook('card-said'), t = hook('card-said-text'), u = hook('card-undo');
      if (!drawn(s) || !t || !u) return null;
      const r = document.createRange(); r.selectNodeContents(t);
      const lines = [...r.getClientRects()], ub = u.getBoundingClientRect();
      const over = lines.filter(l => l.left < ub.right - 0.5 && ub.left < l.right - 0.5 && l.top < ub.bottom - 0.5 && ub.top < l.bottom - 0.5).length;
      return { lines: lines.length, over };""")
    js("A.undo(); return null;"); wait(250)
    page.set_viewport_size({"width": WIDTH, "height": 960}); wait(200)
    check("a multi-line card message with Undo never covers its text at 1366",
          bool(one_said) and one_said["lines"] >= 2 and one_said["over"] == 0, one_said)
    sums_agree = js("""const F = LRFForecast; let tested = 0; const bad = [];
      for (const p of S.plan.plantings) {
        const r = eng.calc(p); if (!r || eng.isPool(r.b)) continue;
        const y = eng.yieldOf(p, r); if (!y || F.useOf(eng, p).personal) continue;
        const parts = eng.soldOf(p, r, y) || [y];
        if (!parts.some(x => x.price > 0 && x.units > 0 && Math.round(F.shown(x.units) * x.price) !== Math.round(x.units * x.price))) continue;
        A.select({ type: 'planting', id: p.id });
        const txt = (hook('card-sums') || {}).textContent || '';
        const segs = txt.split('; ');
        tested++;
        for (let i = 0; i < parts.length; i++) {
          const x = parts[i]; if (!(x.price > 0) || !(x.units > 0)) continue;
          const m = (segs[i] || '').match(/([\\d,.]+)(?:\\s+[^$]+?)?\\s+at\\s+\\$([\\d,.]+)\\s+·\\s+\\$([\\d,.]+)/);
          const amt = m ? parseFloat(m[1].replace(/,/g, '')) : NaN;
          const pr = m ? parseFloat(m[2].replace(/,/g, '')) : NaN;
          const dol = m ? parseFloat(m[3].replace(/,/g, '')) : NaN;
          if (!m || Math.round(amt * pr) !== dol || dol !== Math.round(x.units * x.price)) bad.push({ id: p.id, seg: segs[i], want: Math.round(x.units * x.price) });
        }
        if (tested >= 12) break;
      }
      A.select(null);
      return { tested, bad };""")
    check("the planting card's shown amount × price agrees with its rounded dollars without changing the figure",
          sums_agree["tested"] >= 5 and not sums_agree["bad"], sums_agree)
    browser.close()

with sync_playwright() as pw:
    try: run(pw)
    except Exception as e:  # noqa: BLE001 — a check that stops says why, as a failed line
        check("the check ran to its end", False, repr(e)[:600])
finish()
