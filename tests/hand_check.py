"""A crop carried from the library onto the Map is put down once it is planted (the grower, Dec 3: after a drop the "+" stayed and
it was not clear how to get back to picking a bed). A real mouse throughout: a crop clicked in the library is carried, named on the
map with Done, and the pointer is a cross; a drag of it onto a free bed plants it and nothing stays carried, so the next click on
a bed picks the bed and plants nothing; a click on a bed plants once and puts it down; a Shift-click plants and keeps it carried;
Done on the map puts it down; on a bed that is held, the same once the share question is answered.
usage: python3 -I hand_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1080, HEIGHT=550, CARD=1 (the card ticked on), STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1280")); HEIGHT = int(os.environ.get("HEIGHT", "900")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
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
       "const hook = name => document.querySelector('[data-hook=\"' + name + '\"]');"
       "const drawn = el => !!el && !el.hidden && !el.closest('[hidden]') && el.getClientRects().length > 0;"
       "const pill = () => { const p = hook('hand-pill'); return { shown: drawn(p), text: p ? p.textContent : '', done: drawn(hook('hand-done')) }; };"
       "const state = () => ({ n: S.plan.plantings.length, undo: S.undo.length, armed: S.armed ? { cropId: S.armed.cropId, varietyId: S.armed.varietyId || '' } : null, sel: S.sel ? { type: S.sel.type, id: S.sel.id } : null,"
       "  body: document.body.classList.contains('armed'), row: !!document.querySelector('#libList .lib-row.armed'), pill: pill(), cursor: getComputedStyle($('map')).cursor });")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": HEIGHT})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(900)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
        if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); page.wait_for_timeout(1500)
    js = lambda body, arg=None: page.evaluate("(arg) => { " + PRE + " " + body + " }", arg)
    wait = lambda ms=300: page.wait_for_timeout(ms)
    shot = lambda name: page.screenshot(path=str(shots / f"{name}-{WIDTH}.png"))
    if os.environ.get("CARD") == "1": js("LRFCard.turn(true); return null;"); wait(300)   # the card in place of the details panel ("Try the card")
    js("A.setView('map'); return null;"); wait(500)

    # ── a subject: a crop in the library and three soil beds of one garden that are wholly free for it on one day ──
    sub = js("""const rows = [...document.querySelectorAll('#libList .lib-row[data-crop]:not(.lib-var)')].filter(r => drawn(r));
      const y = A.planYear(), days = [new Date(y, 3, 1), new Date(y, 2, 15), new Date(y, 4, 1), new Date(y, 5, 1)];
      for (const row of rows) { const c = eng.crop(row.dataset.crop); if (!c || c.micro) continue;
        for (const d of days) { const byGarden = new Map();
          for (const b of S.plan.beds) { if (b.active === false || !eng.isSoilBed(b) || eng.plantingsIn(b.id).length) continue;
            if (A.preview({ cropId: c.id }, { bedId: b.id, date: d }).state !== 'ok') continue;
            const list = byGarden.get(b.gardenId) || []; list.push(b.id); byGarden.set(b.gardenId, list); }
          for (const [gardenId, beds] of byGarden) if (beds.length >= 3) return { cropId: c.id, label: A.cropLabel({ cropId: c.id }), date: E.d2s(d), gardenId, beds: beds.slice(0, 3) }; } }
      return null;""")
    check("a subject is found: a crop in the library and three empty beds of one garden it can go in whole", bool(sub), sub)
    if not sub: finish()
    js("A.setDate(E.s2d(arg.date)); LRFMap.fitGarden(arg.gardenId); return null;", sub); wait(900)

    def lib_row():
        return js("const el = document.querySelector('#libList .lib-row[data-crop=\"' + arg + '\"]:not(.lib-var)'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: Math.round(r.left + 60), y: Math.round(r.top + r.height / 2) };", sub["cropId"])
    def bed_at(bed_id):
        """The middle of a bed on screen, where a click lands on that bed and not on the card or anything over it."""
        for attempt in range(2):
            spot = js("""const el = document.querySelector('#mapBeds [data-bed="' + arg + '"]'); if (!el) return null; const r = el.getBoundingClientRect(), x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
              const at = document.elementFromPoint(x, y), on = at && at.closest('[data-bed]'); return { x, y, on: !!on && on.dataset.bed === arg };""", bed_id)
            if spot and spot["on"]: return spot
            js("A.select(null); LRFMap.fitGarden(arg.gardenId); return null;", sub); wait(700)
        return spot
    def press_row():
        """Click the crop in the library to carry it. A click on the crop already carried puts it down, so a crop still carried
        (as it would be under a fault) is put down first: each step below starts from the same click."""
        if js("return !!S.armed;"): js("A.arm(null); return null;"); wait(200)
        r = lib_row(); page.mouse.click(r["x"], r["y"]); wait(350)
    def click_bed(bed_id, shift=False):
        spot = bed_at(bed_id)
        if not spot: return False
        if shift: page.keyboard.down("Shift")
        page.mouse.click(spot["x"], spot["y"])
        if shift: page.keyboard.up("Shift")
        wait(600); return True
    def pill_bounds():
        return js("""const bounds = el => {
          if (!drawn(el)) return null;
          const { top, bottom } = el.getBoundingClientRect();
          return bottom > top ? { top, bottom } : null;
        };
        return { hand: bounds(hook('hand-pill')), mix: bounds($('mixPill')), footer: bounds($('mapBar')) };""")

    def above(pills, upper, lower):
        return pills[upper] and pills[lower] and pills[upper]["bottom"] <= pills[lower]["top"]

    before = js("return state();")
    check("to begin, nothing is carried and the map has no Planting pill", before["armed"] is None and not before["pill"]["shown"] and not before["body"], before)

    # ── clicked in the library: carried, said on the map, a cross for a pointer ──
    press_row()
    held = js("return state();")
    check("a crop clicked in the library is carried: its row is in ink and the pointer over the map is a cross", held["armed"] and held["armed"]["cropId"] == sub["cropId"] and held["row"] and held["cursor"] == "crosshair", held)
    check("the map names it, with Done: “Planting”, the crop, a click on a bed, Shift-click for more", held["pill"]["shown"] and held["pill"]["done"] and held["pill"]["text"].startswith("Planting") and sub["label"] in held["pill"]["text"] and "Shift-click to plant more" in held["pill"]["text"], held["pill"])
    pills = pill_bounds()
    check("the Planting pill on its own clears the Map footer", above(pills, "hand", "footer") and not pills["mix"], pills)
    shot("hand-carried")

    # ── dragged from the library onto a free bed (the grower's case): planted, and nothing stays carried ──
    r, b0 = lib_row(), bed_at(sub["beds"][0])
    page.mouse.move(r["x"], r["y"]); page.mouse.down(); page.mouse.move(r["x"] + 30, r["y"] + 10, steps=3); page.mouse.move(b0["x"], b0["y"], steps=12); wait(250)
    page.mouse.up(); wait(600)
    dropped = js("const now = state(), p = now.sel && now.sel.type === 'planting' ? eng.planting(now.sel.id) : null; return { ...now, bed: p ? p.bedId : null, crop: p ? p.cropId : null };")
    check("a drag of the carried crop onto a free bed plants it there, as one step, and picks the new planting", dropped["n"] == before["n"] + 1 and dropped["undo"] == before["undo"] + 1 and dropped["bed"] == sub["beds"][0] and dropped["crop"] == sub["cropId"], dropped)
    check("after the drop nothing is carried: no row in ink, no Planting pill, and the pointer over the map is no cross", dropped["armed"] is None and not dropped["row"] and not dropped["body"] and not dropped["pill"]["shown"] and dropped["cursor"] != "crosshair", dropped)
    shot("hand-dropped")
    click_bed(sub["beds"][0])
    picked = js("const now = state(), p = now.sel && now.sel.type === 'planting' ? eng.planting(now.sel.id) : null; return { ...now, bed: now.sel && now.sel.type === 'bed' ? now.sel.id : p ? p.bedId : null };")
    check("the next click on that bed picks the bed and plants nothing", picked["n"] == dropped["n"] and picked["undo"] == dropped["undo"] and picked["bed"] == sub["beds"][0] and picked["armed"] is None, picked)

    # ── carried by a click, planted by a click: once, then put down ──
    press_row()
    click_bed(sub["beds"][1])
    once = js("const now = state(), p = now.sel && now.sel.type === 'planting' ? eng.planting(now.sel.id) : null; return { ...now, bed: p ? p.bedId : null };")
    check("a click on a bed plants the carried crop there once, and puts it down", once["n"] == picked["n"] + 1 and once["bed"] == sub["beds"][1] and once["armed"] is None and not once["pill"]["shown"], once)

    # ── Shift-click: planted, and still carried for the next bed; Done on the map puts it down ──
    press_row()
    click_bed(sub["beds"][2], shift=True)
    kept = js("const now = state(), p = now.sel && now.sel.type === 'planting' ? eng.planting(now.sel.id) : null; return { ...now, bed: p ? p.bedId : null };")
    check("a Shift-click plants it and keeps it carried, still named on the map", kept["n"] == once["n"] + 1 and kept["bed"] == sub["beds"][2] and kept["armed"] and kept["armed"]["cropId"] == sub["cropId"] and kept["pill"]["shown"], kept)
    if not kept["armed"]: press_row()   # under a fault the Shift-click put it down: carried again, so that Done is still tried
    wait(400)   # the new planting's card (or the details panel) has slid in by now
    shown = js("""const p = pill(), b = hook('hand-done'); if (!p.done) return { ...p, clear: false };
      const r = b.getBoundingClientRect(), x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2), at = document.elementFromPoint(x, y);
      return { ...p, x, y, clear: !!at && (at === b || b.contains(at)), on: at ? (at.closest('[data-hook]') || at).getAttribute('data-hook') || at.tagName : null };""")
    check("with the new planting's card open, nothing lies over Done: its centre is the button", shown["clear"], shown)
    if shown["done"]: page.mouse.click(shown["x"], shown["y"]); wait(400)   # where a hand would press, whatever lies there
    down = js("return state();")
    check("Done on the map puts it down: nothing carried, the pill gone, nothing planted", shown["done"] and down["armed"] is None and not down["pill"]["shown"] and not down["row"] and down["n"] == kept["n"], [shown, down])
    click_bed(sub["beds"][0])
    after = js("return state();")
    check("after Done, a click on a bed plants nothing", after["n"] == down["n"] and after["armed"] is None, [down["n"], after])

    # ── a bed that is held asks first; once a way is chosen it is planted, and put down the same as on free ground (Codex on #151) ──
    def share(bed_id, shift=False):
        press_row()
        was = js("return state();")
        click_bed(bed_id, shift)
        asked = js("const el = $('shareAsk'); return el ? [...el.querySelectorAll('.fix-btn')].map(b => b.dataset.way) : null;")
        carried = js("return !!S.armed;")   # still carried while the question waits: nothing is planted yet
        way = next((w for w in (asked or []) if w != "replace"), None)
        if way: page.locator('#shareAsk .fix-btn[data-way="%s"]' % way).click(); wait(600)
        return was, asked, carried, way, js("const now = state(), p = now.sel && now.sel.type === 'planting' ? eng.planting(now.sel.id) : null; return { ...now, bed: p ? p.bedId : null };")
    was, asked, carried, way, split = share(sub["beds"][0])
    check("a click on a held bed asks how to share it, with the crop still carried until a way is chosen", bool(asked) and bool(way) and carried, [asked, carried])
    check("a way chosen plants it in that bed, and puts the crop down", split["n"] == was["n"] + 1 and split["bed"] == sub["beds"][0] and split["armed"] is None and not split["pill"]["shown"], split)
    pills = pill_bounds()
    check("the Mixing pill on its own clears the Map footer", above(pills, "mix", "footer") and not pills["hand"], pills)
    was, asked, carried, way, kept2 = share(sub["beds"][1], shift=True)
    check("on a held bed a Shift-click, once a way is chosen, plants it and keeps it carried", bool(way) and kept2["n"] == was["n"] + 1 and kept2["bed"] == sub["beds"][1] and kept2["armed"] and kept2["pill"]["shown"], [asked, kept2])
    pills = pill_bounds()
    check("with both pills shown, Planting clears Mixing and Mixing clears the Map footer", above(pills, "hand", "mix") and above(pills, "mix", "footer"), pills)
    wait(400)
    centre = """const b = arg === 'hand' ? hook('hand-done') : $('mixDone'); if (!b || !drawn(b)) return { clear: false };
      const r = b.getBoundingClientRect(), x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2), at = document.elementFromPoint(x, y);
      return { x, y, clear: !!at && (at === b || b.contains(at)), on: at ? (at.closest('[data-hook]') || at).getAttribute('data-hook') || at.tagName : null };"""
    two = {"hand": js(centre, "hand"), "mix": js(centre, "mix")}
    check("with both pills shown and the card open, nothing lies over either Done", two["hand"]["clear"] and two["mix"]["clear"], two)
    if two["mix"].get("x") is not None: page.mouse.click(two["mix"]["x"], two["mix"]["y"]); wait(400)
    mixed = js("return { mixing: !!A.mixing(), armed: !!S.armed };")
    check("the mixing pill's Done, pressed at its centre, ends the mixing and leaves the crop carried", not mixed["mixing"] and mixed["armed"], mixed)
    js("A.arm(null); A.endMixing(); return null;"); wait(300)

    # ── Undo takes all of it back, one step each ──
    end = js("return state();")
    for _ in range(end["undo"] - before["undo"]): js("A.undo(); return null;"); wait(250)
    back = js("return state();")
    check("Undo, once for each step, takes the five plantings out again", end["n"] == before["n"] + 5 and back["n"] == before["n"], [end["n"], back])

    def carry_in_details(width, height):
        page.set_viewport_size({"width": width, "height": height})
        js("A.arm(null); A.select(null); LRFCard.turn(false); LRFMap.fitGarden(arg.gardenId); return null;", sub); wait(700)
        press_row()

    # Below the card's docked width, Try the card replaces the side panel without making another selection.
    carry_in_details(1150, 800)
    click_bed(sub["beds"][0], shift=True)
    before_switch = js("return state();")
    page.locator('#mapHelp').click()
    tick = page.locator('[data-hook="card-try"]')
    if tick.is_visible(): tick.check()
    page.locator('#libSearch').click(); wait(600)   # dismiss help while the crop is still carried
    floating = js("return LRFCard.on() && drawn(hook('card')) && hook('card').dataset.kind === 'planting';")
    centre_after_switch = js(centre, 'hand')
    if centre_after_switch.get("x") is not None:
        page.mouse.click(centre_after_switch["x"], centre_after_switch["y"]); wait(400)
    stopped = js("return state();")
    click_bed(sub["beds"][1])
    next_bed = js("return state();")
    check("switch to the floating Map card while carrying a crop: Done puts it down and the next bed click adds nothing",
          before_switch["n"] == back["n"] + 1 and before_switch["armed"] and floating and centre_after_switch["clear"]
          and stopped["sel"] == before_switch["sel"] and stopped["armed"] is None and not stopped["pill"]["shown"]
          and next_bed["sel"] == {"type": "bed", "id": sub["beds"][1]} and next_bed["n"] == before_switch["n"],
          [before_switch, centre_after_switch, stopped, next_bed])

    # Observe a real opening transition in its first frames. Set it partway through before reading what the button would hit.
    carry_in_details(1080, 720)
    js("""A.on('sel', () => {
      if (S.sel?.type !== 'planting' || !S.armed) return;
      const panel = document.querySelector('.inspector');
      const watch = (tries = 0) => {
        const slide = panel.getAnimations().find(a => a.transitionProperty === 'transform');
        if (!slide) { if (tries < 8) requestAnimationFrame(() => watch(tries + 1)); return; }
        slide.pause(); slide.currentTime = slide.effect.getTiming().duration * 0.72;
        const b = hook('hand-done'), r = b && b.getBoundingClientRect();
        const at = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const edge = panel.getBoundingClientRect().left, rest = document.documentElement.clientWidth - panel.offsetWidth;
        window.doneDuringSlide = { moving: edge > rest + 0.5 && edge < window.innerWidth, clear: !!(b && b.contains(at)), edge, rest };
        slide.play();
      };
      requestAnimationFrame(() => watch());
    }); return null;""")
    click_bed(sub["beds"][2], shift=True)
    during = js("return window.doneDuringSlide || null;")
    check("while classic Details slide in after a Shift-plant, the center of Done stays reachable",
          during and during["moving"] and during["clear"], during)

    # ── #430: inactive gardens stay out of arming/survey, and Redo clears a deleted selection ──
    redo_ok = js("""const wasN = S.plan.plantings.length, id = S.sel && S.sel.type === 'planting' ? S.sel.id : null;
      if (!id) return { ok: false, why: 'no planting selected' };
      const p = eng.planting(id);
      A.removePlantings([id], 'Remove test planting');
      A.undo();
      A.select({ type: 'planting', id: p.id });
      A.redo();
      const selAfter = S.sel ? { ...S.sel } : null;
      A.undo();
      return { ok: selAfter === null && S.plan.plantings.length === wasN, selAfter, n: S.plan.plantings.length };""")
    check("Redo clears the selection when the selected planting is deleted again", redo_ok["ok"], redo_ok)

    inact_ok = js("""const g = S.plan.gardens.find(x => x.active !== false && S.plan.beds.some(b => b.gardenId === x.id && b.active !== false));
      const c = S.plan.crops.find(x => !x.micro);
      if (!g || !c) return { ok: false };
      const bedIds = new Set(S.plan.beds.filter(b => b.gardenId === g.id).map(b => b.id));
      const beforeBeds = LRFDrag.survey({ cropId: c.id }, S.date).filter(r => bedIds.has(r.bed.id)).length;
      const prev = g.active; g.active = false;
      const afterBeds = LRFDrag.survey({ cropId: c.id }, S.date).filter(r => bedIds.has(r.bed.id)).length;
      g.active = prev;
      return { ok: beforeBeds > 0 && afterBeds === 0, beforeBeds, afterBeds };""")
    check("inactive gardens are excluded when arming/surveying drops on the map", inact_ok["ok"], inact_ok)

    js("A.arm(null); while (S.undo.length > arg) A.undo(); return null;", before["undo"]); wait(300)
    finish()
