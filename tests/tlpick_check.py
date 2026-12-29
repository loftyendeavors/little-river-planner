"""The Timeline shows the bed the card is showing (#88), in a real browser, and an opening's way back to its bed.
A bed picked has its name in green on its Timeline row; the planting row open in the bed's season (in the side panel, with the card
off) has its bar ringed, and the ring follows as rows are opened and closed. Going to the Timeline, or a pick
made anywhere but on the Timeline, brings the row into view when none of it could be seen, up or down only; a row that shows at all is
left where it is. An opening's panel leads with "‹" and the bed's name as the way back, and it goes back to
the bed; "Everything in ..." is no longer at its foot.
Every subject is found on the plan the page was given: nothing here names a crop, a bed, a garden or a number of any plan.
usage: python3 -I tlpick_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1707, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import save_crops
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
# What the page shows of the pick, read from what is drawn: the rows whose name is in the picked green, the bars ringed in ink,
# where the row of a bed stands in the Timeline's window, and the Timeline's scroll.
PRE = ("const A = LRFApp, S = A.state, eng = S.engine, sc = document.getElementById('tlScroll');"
       "const sleep = ms => new Promise(r => setTimeout(r, ms));"
       "const hook = n => document.querySelector('[data-hook=\"' + n + '\"]');"
       "const drawn = el => !!el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none';"
       "const shade = v => { const d = document.createElement('i'); d.style.color = 'var(' + v + ')'; document.getElementById('timelineView').append(d); const c = getComputedStyle(d).color; d.remove(); return c; };"
       "const rowOf = id => document.querySelector('#tlBody [data-hook=\"tl-space\"][data-bed=\"' + CSS.escape(id) + '\"]');"
       "const barOf = id => document.querySelector('#tlBody [data-hook=\"tl-planting\"][data-planting=\"' + CSS.escape(id) + '\"]');"
       "const edged = () => { const green = shade('--np-g4'); return [...document.querySelectorAll('#tlBody [data-hook=\"tl-space\"]')].filter(r => getComputedStyle(r.querySelector('.np-tl-label')).color === green).map(r => r.dataset.bed); };"
       "const ringed = () => { const ink = shade('--np-ink'); return [...document.querySelectorAll('#tlBody [data-hook=\"tl-planting\"]')].filter(b => getComputedStyle(b).boxShadow.includes(ink)).map(b => b.dataset.planting); };"
       "const seen = id => { const r = rowOf(id); if (!r) return null; const b = r.getBoundingClientRect(), v = sc.getBoundingClientRect(), top = v.top + sc.querySelector('.np-tl-head').offsetHeight, bottom = v.top + sc.clientHeight; return b.bottom > top && b.top < bottom; };"
       "const at = () => ({ top: Math.round(sc.scrollTop), left: Math.round(sc.scrollLeft) });")
def run_js(page, body, arg=None):
    return page.evaluate("async (arg) => { %s %s }" % (PRE, body), arg)

def run(pw):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    page = browser.new_context(viewport={"width": WIDTH, "height": 960}).new_page()
    page.clock.set_fixed_time("2027-01-04T16:00:00Z")   # the example farm's year, with its field season still ahead
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    js = lambda body, arg=None: run_js(page, body, arg)
    wait = page.wait_for_timeout
    def open_page():
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
        if backup and page.evaluate("LRFApp.isSample()"):
            page.set_input_files("#importFile", backup); wait(400)
            if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); wait(1500)
    open_page()
    page.evaluate("try { localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}")
    open_page()

    # ── the subjects: field beds whose plantings are drawn as bars of their own, with an opening; the lowest on the Timeline, and another ──
    pick = js("""A.setView('timeline'); await sleep(700); sc.scrollTop = 0; await sleep(200);
      const fits = [...document.querySelectorAll('#tlBody [data-hook="tl-space"]')].map(row => {
        const b = eng.bedOf(row.dataset.bed);
        if (!b || !eng.isSoilBed(b) || b.active === false || !LRFCard.bedSeasonOn(b) || !LRFSuccession.openings(eng, { bedId: b.id }).length) return null;
        const own = eng.plantingsIn(b.id).filter(p => eng.calc(p) && barOf(p.id) && barOf(p.id).closest('[data-hook="tl-space"]') === row).map(p => p.id);
        return own.length >= 2 ? { bed: b.id, label: A.bedLabel(b), own, y: Math.round(row.getBoundingClientRect().top) } : null;
      }).filter(Boolean).sort((a, b) => a.y - b.y);
      const low = fits[fits.length - 1], other = fits.find(x => x !== low && x.y > sc.getBoundingClientRect().top + sc.clientHeight + 200);
      return low && other && !seen(low.bed) && !seen(other.bed) ? { low, other, left: at().left } : null;""")
    check("the plan has two field beds out of sight on the Timeline, each with an opening and two plantings drawn as bars of their own, for the check to work on", bool(pick), pick)
    if not pick: finish()
    BED, P1, P2, OTHER = pick["low"]["bed"], pick["low"]["own"][0], pick["low"]["own"][1], pick["other"]["bed"]
    arg = {"bed": BED, "p1": P1, "p2": P2, "other": OTHER, "label": pick["low"]["label"]}

    # ══ the card off: the bed's season stands in the side panel ══
    # zoomed in, so the year runs past the window and there is a date across to keep
    went = js("""LRFTimeline.setScale(LRFTimeline.scale() * 4); await sleep(400); sc.scrollLeft = Math.round((sc.scrollWidth - sc.clientWidth) / 2); sc.scrollTop = 0; await sleep(200); const before = at();
      A.setView('timeline'); await sleep(300); A.select({ type: 'bed', id: arg.bed }); await sleep(300);
      A.setView('timeline'); await sleep(800);
      return { edged: edged(), ringed: ringed(), seen: seen(arg.bed), before, after: at() };""", arg)
    check("a bed picked on the Map has its name in green on its Timeline row, and no other row is; no bar is ringed while no planting is open", went["edged"] == [BED] and went["ringed"] == [], went)
    check("going to the Timeline with that bed picked, its row out of sight, brings the row into view", went["seen"] is True and went["after"]["top"] > went["before"]["top"], went)
    check("it is brought into view up or down only: the date across stays where it was", went["before"]["left"] > 0 and went["after"]["left"] == went["before"]["left"], went)

    rows = js("""const trig = id => document.querySelector('.inspector [data-hook="card-planting"][data-planting="' + CSS.escape(id) + '"]');
      const out = {}; if (!trig(arg.p1)) return { none: true };
      trig(arg.p1).click(); await sleep(300); out.one = ringed();
      trig(arg.p2).click(); await sleep(300); out.two = ringed();
      trig(arg.p2).click(); await sleep(300); out.shut = ringed(); out.edged = edged();
      return out;""", arg)
    check("with the card off, opening one of the bed's plantings in the side panel rings its bar on the Timeline, and no other bar", rows.get("one") == [P1], rows)
    check("opening another of its plantings moves the ring to that one's bar", rows.get("two") == [P2], rows)
    check("closing the open row takes the ring away, and the bed stays edged", rows.get("shut") == [] and rows.get("edged") == [BED], rows)
    # the Timeline hears a new pick before the card has let go of the row it had open: the ring must not stay on the first bed's planting
    moved = js("""const trig = id => document.querySelector('.inspector [data-hook="card-planting"][data-planting="' + CSS.escape(id) + '"]');
      if (!trig(arg.p1)) return { none: true };
      trig(arg.p1).click(); await sleep(300); const open = ringed();
      A.select({ type: 'bed', id: arg.other }); await sleep(400);
      return { open, ringed: ringed(), edged: edged() };""", arg)
    check("with a planting open in the bed's season, another bed picked takes the ring off it: only the new bed is edged", moved.get("open") == [P1] and moved.get("ringed") == [] and moved.get("edged") == [OTHER], moved)

    far = js("""A.select(null); await sleep(150); sc.scrollTop = 0; await sleep(200); const before = at(), hidden = seen(arg.bed);
      A.select({ type: 'bed', id: arg.bed }); await sleep(400);
      return { hidden, seen: seen(arg.bed), edged: edged(), before, after: at() };""", arg)
    check("a bed picked from elsewhere while the Timeline is shown (as from the card), its row out of sight, is brought into view, up or down only", far["hidden"] is False and far["seen"] is True and far["edged"] == [BED] and far["before"]["left"] > 0 and far["after"]["left"] == far["before"]["left"], far)

    edge = js("""A.select(null); await sleep(150);
      const r = rowOf(arg.other), v = sc.getBoundingClientRect(), bottom = v.top + sc.clientHeight;
      sc.scrollTop += r.getBoundingClientRect().top - (bottom - 10); await sleep(250);
      const before = at(), part = seen(arg.other);
      A.select({ type: 'bed', id: arg.other }); await sleep(400);
      return { part, before, after: at(), edged: edged() };""", arg)
    check("a bed picked from elsewhere whose row shows at all, if only its edge, is left where it is: nothing jumps", edge["part"] is True and edge["after"] == edge["before"] and edge["edged"] == [OTHER], edge)

    plant = js("""A.select(null); await sleep(150); sc.scrollTop = 0; await sleep(200); const before = at(), hidden = seen(arg.bed);
      A.select({ type: 'planting', id: arg.p1 }); await sleep(400);
      return { hidden, seen: seen(arg.bed), ringed: ringed(), before, after: at() };""", arg)
    check("a planting picked from elsewhere, its row out of sight, is ringed and brought into view, up or down only", plant["hidden"] is False and plant["seen"] is True and plant["ringed"] == [P1] and plant["before"]["left"] > 0 and plant["after"]["left"] == plant["before"]["left"], plant)

    # ── hidden by the Timeline's own settings, kept by the browser: its kind filtered out, its garden closed ──
    hid = js("""const T = LRFTimeline, P = T.prefs(), g = eng.gardenOf(eng.bedOf(arg.bed)).id;
      A.select(null); await sleep(150);
      let left = null;
      for (const k of ['field', 'cover', 'tower', 'crate']) { T.setFilter(k); await sleep(300); if (!rowOf(arg.bed)) { left = k; break; } }
      const out = { left };
      if (left) {
        A.setView('timeline'); await sleep(300); A.select({ type: 'bed', id: arg.bed }); await sleep(300);
        A.setView('timeline'); await sleep(800);
        out.filtered = { row: !!rowOf(arg.bed), edged: edged(), seen: seen(arg.bed) };
      }
      T.setFilter('all'); await sleep(300); A.select(null); await sleep(150);
      P.shut['field:' + g] = true; P.shut['cover:' + g] = true; T.setFilter('field'); T.setFilter('all'); await sleep(400);
      out.shutRow = !!rowOf(arg.bed);
      A.select({ type: 'bed', id: arg.bed }); await sleep(500);
      out.shut = { row: !!rowOf(arg.bed), edged: edged(), seen: seen(arg.bed) };
      delete P.shut['field:' + g]; delete P.shut['cover:' + g]; T.setFilter('field'); T.setFilter('all'); await sleep(300);
      return out;""", arg)
    f = hid.get("filtered") or {}
    check("with the Timeline filtered to another kind of space, going to it with a bed picked opens its kind, and its row is edged and in view", bool(hid.get("left")) and f.get("row") and f.get("edged") == [BED] and f.get("seen") is True, hid)
    s = hid.get("shut") or {}
    check("with the bed's garden closed on the Timeline, a bed picked from elsewhere opens its garden, and its row is edged and in view", hid.get("shutRow") is False and s.get("row") and s.get("edged") == [BED] and s.get("seen") is True, hid)

    back = js("""A.select(null); await sleep(150); A.select({ type: 'bed', id: arg.bed }); await sleep(400);
      const op = document.querySelector('.inspector [data-hook="card-opening"]');
      if (!op) return { opening: false };
      op.click(); await sleep(400);
      const b = hook('opening-back'), head = b && b.closest('header');
      const out = { opening: S.sel && S.sel.type, first: !!head && head.firstElementChild === b, text: b ? b.textContent : null,
        foot: document.querySelector('.inspector').innerText.includes('Everything in') };
      if (!b) return out;
      b.click(); await sleep(400);
      return { ...out, sel: S.sel, edged: edged() };""", arg)
    check("an opening of the bed's season opens with the way back first in its head: ‹ and the bed's name", back.get("opening") == "opening" and back.get("first") and bool(back.get("text")) and back["text"].startswith("‹") and pick["low"]["label"] in back["text"], back)
    check("and the old way back, “Everything in …” at its foot, is gone", back.get("opening") == "opening" and back.get("foot") is False, back)
    check("the way back goes back to the bed", isinstance(back.get("sel"), dict) and back["sel"].get("type") == "bed" and back["sel"].get("id") == BED and back.get("edged") == [BED], back)

    # ══ the card on ══
    page.evaluate("try { localStorage.setItem('lrf.tryCard', '1'); } catch (_) {}")
    open_page()
    # ── #609: sticky name column drops nothing, just right of it works, and Alt switches move to copy with the pointer still ──
    drop_setup = js("""A.select(null); A.setView('timeline'); await sleep(400);
      LRFTimeline.setScale(40); await sleep(250);
      sc.scrollLeft = 1200; sc.scrollTop = 0; await sleep(150);
      const sr = sc.getBoundingClientRect(), headH = sc.querySelector('.np-tl-head').offsetHeight;
      let chosen = null;
      for (const bar of document.querySelectorAll('#tlBody [data-hook="tl-planting"]')) {
        const row = bar.closest('[data-hook="tl-space"]');
        if (!row || !row.dataset.bed) continue;
        const p = eng.planting(bar.dataset.planting), r = p && eng.calc(p);
        if (!r) continue;
        const lane = row.querySelector('.np-tl-lane');
        const bx = bar.offsetLeft;
        if (bx < 1500) continue;
        sc.scrollLeft = Math.max(1200, Math.round(bx - 160));
        sc.scrollTop = Math.max(0, row.offsetTop - 120);
        await sleep(100);
        const br = bar.getBoundingClientRect(), rr = row.getBoundingClientRect(), lr = row.querySelector('.np-tl-label').getBoundingClientRect();
        const barX = Math.round(Math.max(br.left + 4, lr.right + 12));
        const barY = Math.round(br.top + br.height / 2);
        if (barX > Math.min(br.right - 2, sr.right - 20) || barY < sr.top + headH + 6 || barY > sr.bottom - 10) continue;
        const overX = Math.round(sr.left + 60);
        const rightX = Math.round(lr.right + 8);
        const overTarget = LRFTimeline.targetAt(overX, barY);
        const rightTarget = LRFTimeline.targetAt(rightX, barY);
        if (!rightTarget) continue;
        // find a visible empty day on any visible row where copying this planting previews 'ok'
        let copySpot = null;
        const grabDays = Math.floor((barX - lane.getBoundingClientRect().left) / LRFTimeline.scale()) - LRFEngine.dayDiff(r.field, new Date(A.planYear(), 0, 1));
        for (const r2 of document.querySelectorAll('#tlBody [data-hook="tl-space"]')) {
          const b2 = r2.getBoundingClientRect();
          if (b2.top < sr.top + headH + 4 || b2.bottom > sr.bottom - 4) continue;
          const y2 = Math.round(b2.top + b2.height / 2);
          for (let x2 = Math.round(lr.right + 60); x2 < sr.right - 20; x2 += 40) {   // the middle of a day, never the line between two
            const t = LRFTimeline.targetAt(x2, y2, grabDays);
            if (!t) continue;
            const prev = A.preview({ plantingId: p.id, copy: true }, t);
            if (prev && prev.state === 'ok') { copySpot = { x: x2, y: y2 }; break; }
          }
          if (copySpot) break;
        }
        if (!copySpot) continue;
        chosen = {
          id: p.id, date: p.date, count: S.plan.plantings.length, undo: S.undo.length,
          barX, barY, overX, rightX, copySpot,
          overTarget: overTarget ? { bedId: overTarget.bedId, date: LRFEngine.d2s(overTarget.date) } : null,
          rightTarget: { bedId: rightTarget.bedId, date: LRFEngine.d2s(rightTarget.date) },
          rowBed: row.dataset.bed
        };
        break;
      }
      return chosen;""")
    check("scrolled right on the Timeline, targetAt returns nothing over the sticky name column and answers just right of it",
          bool(drop_setup) and drop_setup["overTarget"] is None and drop_setup["rightTarget"]["bedId"] == drop_setup["rowBed"], drop_setup)
    if drop_setup:
        page.mouse.move(drop_setup["barX"], drop_setup["barY"])
        page.mouse.down()
        page.mouse.move(drop_setup["rightX"], drop_setup["barY"], steps=4)
        wait(100)
        on_lane = js("const g = document.querySelector('.drag-ghost'), tl = document.getElementById('tlGhost'); return { active: LRFDrag.active(), ghostShown: !!tl && !tl.hidden, hint: g ? g.querySelector('.drag-hint').textContent : '' };")
        page.mouse.move(drop_setup["overX"], drop_setup["barY"], steps=4)
        wait(100)
        on_name = js("const g = document.querySelector('.drag-ghost'), tl = document.getElementById('tlGhost'); return { active: LRFDrag.active(), ghostHidden: !!tl && tl.hidden, hint: g ? g.querySelector('.drag-hint').textContent : '' };")
        page.mouse.up()
        wait(150)
        after_name_drop = js("const p = eng.planting(arg.id); return { count: S.plan.plantings.length, date: p ? p.date : null, undo: S.undo.length };", drop_setup)
        check("dragging over the sticky name column hides the drop preview and dropping there plants or moves nothing",
              on_lane["active"] and on_lane["ghostShown"] and on_name["active"] and on_name["ghostHidden"] and on_name["hint"] == "Drop on a row at a date" and after_name_drop["count"] == drop_setup["count"] and after_name_drop["date"] == drop_setup["date"] and after_name_drop["undo"] == drop_setup["undo"],
              [on_lane, on_name, after_name_drop])

        alt_spot = drop_setup.get("copySpot") or {"x": drop_setup["rightX"] + 40, "y": drop_setup["barY"]}
        alt_res = {}
        try:
            page.mouse.move(drop_setup["barX"], drop_setup["barY"])
            page.mouse.down()
            page.mouse.move(alt_spot["x"], alt_spot["y"], steps=4)
            wait(100)
            alt_res["before"] = js("const g = document.querySelector('.drag-ghost'); return !!g && g.classList.contains('copying');")
            page.keyboard.down("Alt")
            wait(80)
            alt_res["down"] = js("const g = document.querySelector('.drag-ghost'); return !!g && g.classList.contains('copying');")
            page.keyboard.up("Alt")
            wait(80)
            alt_res["up"] = js("const g = document.querySelector('.drag-ghost'); return !!g && g.classList.contains('copying');")
            if drop_setup.get("copySpot"):
                page.keyboard.down("Alt")
                wait(80)
                page.mouse.up()
                page.keyboard.up("Alt")
                wait(250)
                alt_res["dropped"] = js("return { count: S.plan.plantings.length, origThere: !!eng.planting(arg.id), undo: S.undo.length };", drop_setup)
                if alt_res["dropped"]["undo"] > drop_setup["undo"]:
                    page.evaluate("LRFApp.undo()"); wait(200)
            else:
                page.evaluate("LRFDrag.cancel()"); page.mouse.up()
        finally:
            try: page.keyboard.up("Alt")
            except Exception: pass
        check("pressing and releasing Alt with the pointer still switches a drag between move and copy, and dropping copies",
              bool(drop_setup.get("copySpot")) and alt_res.get("before") is False and alt_res.get("down") is True and alt_res.get("up") is False and alt_res.get("dropped", {}).get("count") == drop_setup["count"] + 1 and alt_res.get("dropped", {}).get("origThere") is True,
              alt_res)

    # ── #1236: returning to the Timeline keeps scale and scroll; editing growing days on Crop data updates its bar ──
    keep_tl = js("""A.select(null); A.setView('timeline'); await sleep(300);
      LRFTimeline.setScale(12); await sleep(200);
      sc.scrollTop = Math.min(320, Math.max(0, sc.scrollHeight - sc.clientHeight));
      sc.scrollLeft = Math.min(400, Math.max(0, sc.scrollWidth - sc.clientWidth));
      await sleep(150);
      const before = { scale: LRFTimeline.scale(), ...at() };
      A.setView('assume'); await sleep(250);
      A.setView('timeline'); await sleep(300);
      const after = { scale: LRFTimeline.scale(), ...at() };
      A.arm(null); await sleep(150);
      const redrawn = at();
      A.setView('assume'); await sleep(150); A.arm(null); A.setView('timeline'); await sleep(300);
      return { before, after, redrawn, redrawnAway: at() };""")
    check("returning to the Timeline with nothing picked keeps its scale and scroll place (#1236)",
          keep_tl["before"]["top"] > 40 and keep_tl["before"]["left"] > 40
          and abs(keep_tl["after"]["scale"] - keep_tl["before"]["scale"]) < 1e-6
          and abs(keep_tl["after"]["top"] - keep_tl["before"]["top"]) <= 2
          and abs(keep_tl["after"]["left"] - keep_tl["before"]["left"]) <= 2,
          keep_tl)
    check("the Timeline drawn afresh, in sight or behind another page, stays as far down as the grower left it",
          keep_tl["before"]["top"] > 40 and all(abs(keep_tl[k]["top"] - keep_tl["before"]["top"]) <= 2 for k in ("redrawn", "redrawnAway")),
          keep_tl)

    fresh_cand = js("""const yearEnd = new Date(A.planYear(), 10, 15);
      for (const bar of document.querySelectorAll('#tlBody [data-hook="tl-planting"]')) {
        const p = eng.planting(bar.dataset.planting);
        if (!p || p.days != null) continue;
        const b = eng.bedOf(p.bedId), r = eng.calc(p);
        if (!b || !eng.isSoilBed(b) || !r || r.failed || r.last >= yearEnd) continue;
        const env = eng.envOf(b);
        if (env !== 'field') continue;
        const m = LRFCropData.crop(eng, p.cropId, A.shows(eng));
        const pl = m && m.places.find(x => x.env === 'field');
        if (!pl || pl.varies || pl.season || pl.bed < 20) continue;
        const n0 = parseFloat(bar.style.getPropertyValue('--n'));
        if (!Number.isFinite(n0)) continue;
        return { id: p.id, cropId: p.cropId, bed: pl.bed, n0 };
      }
      return null;""")
    fresh_tl = None
    if fresh_cand:
        page.evaluate("cid => LRFCropView.open(cid)", fresh_cand["cropId"])
        wait(350)
        box_sel = f'#cdSheet [data-key="strip|{fresh_cand["cropId"]}|field|growing"]'
        grow_box = page.query_selector(box_sel)
        if grow_box:
            grow_box.click()
            grow_box.fill(str(int(fresh_cand["bed"]) - 5))
            grow_box.press("Enter")
            save_crops(page)
        fresh_tl = js("""A.setView('timeline'); await sleep(400);
          const b1 = barOf(arg.id), n1 = b1 ? parseFloat(b1.style.getPropertyValue('--n')) : null;
          A.setView('assume'); await sleep(200);
          A.undo({ quiet: true }); await sleep(250);
          A.setView('timeline'); await sleep(400);
          const b2 = barOf(arg.id), n2 = b2 ? parseFloat(b2.style.getPropertyValue('--n')) : null;
          return { n0: arg.n0, n1, n2, boxFound: arg.boxFound };""", {**fresh_cand, "boxFound": bool(grow_box)})
    check("editing a crop's growing days on Crop data updates its Timeline bar when opened, and Undo restores it (#1236)",
          bool(fresh_tl) and fresh_tl.get("boxFound") and fresh_tl.get("n1") == fresh_tl.get("n0") - 5
          and fresh_tl.get("n2") == fresh_tl.get("n0"),
          fresh_tl or fresh_cand)

    # ── open ground: the crop chosen is planted as it is drawn, one planting and one step; Undo leaves the plan as it was, to the letter ──
    ground = js("""A.select(null); A.setView('timeline'); await sleep(200);
      const o = LRFSuccession.openings(S.engine).find(o => o.whole && o.garden.type === 'field' && LRFSuccession.fits(S.engine, o).length > 3), was = JSON.stringify(S.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v), n = S.plan.plantings.length, steps = S.undo.length;
      A.select({ type: 'opening', id: o.id, bedId: o.bed.id });
      for (let i = 0; i < 60 && !hook('tl-fit-plan'); i++) await sleep(100);
      const others = document.querySelectorAll('[data-hook="tl-fit"]'); if (others.length > 1) others[1].click(); await sleep(150);
      const crop = document.querySelector('[data-hook="tl-fit"][aria-pressed="true"]').dataset.crop, dated = document.querySelector('#tlSide footer b').textContent;
      hook('tl-fit-plan').click(); await sleep(300);
      const added = S.plan.plantings.filter(p => !JSON.parse(was).plantings.some(q => q.id === p.id)), p = added[0], r = p && S.engine.calc(p), first = r && (r.sow || r.field);
      const out = { crop, one: added.length === 1 && S.plan.plantings.length === n + 1, planted: p && p.cropId, bed: p && p.bedId === o.bed.id, inside: !!r && r.field >= o.from && LRFEngine.addDays(r.end || r.last, 0) <= LRFEngine.addDays(o.to, 1),
        dated, sow: first && first.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), steps: S.undo.length - steps, others: JSON.stringify(S.plan.plantings.filter(q => q !== p)) === JSON.stringify(JSON.parse(was).plantings), picked: S.sel && S.sel.id === (p || {}).id };
      A.undo({ quiet: true }); await sleep(200);
      return { ...out, back: JSON.stringify(S.plan.plantings) === JSON.stringify(JSON.parse(was).plantings) };""")
    check("open ground: the crop chosen is planted in that bed on the day the card says, one planting and one step, nothing else moves, and Undo takes it back",
          ground["one"] and ground["planted"] == ground["crop"] and ground["bed"] and ground["inside"] and ground["dated"] == f"Sow {ground['sow']}" and ground["steps"] == 1 and ground["others"] and ground["picked"] and ground["back"], ground)

    # ── a crop whose usual week needs less than the bed: the farm is given yields of its own, so that a gap's offer is cut to that week ──
    part = js("""const own = S.engine, Lib = LRFLibrary, plan = JSON.parse(JSON.stringify(S.plan)), crops = (plan.assumptions = plan.assumptions || {}).crops = (plan.assumptions || {}).crops || {};
      for (const c of own.crops()) for (const env of ['field', 'tunnel', 'heated']) { const cell = own.harvestFor(c.id).cells[env]; if (cell.mine == null && cell.value > 0) (crops[c.id] = crops[c.id] || {})[env] = { ...(crops[c.id][env] || {}), yield: cell.value }; }
      const listed = LRFEngine.create(plan, Lib), done = g => { let x; do x = g.next(); while (!x.done); return x.value.list; };
      const all = done(LRFSuccession.fillGaps(listed, { today: A.today() })).filter(q => q.ft < q.opening.length - 1), q = all[0];
      if (!q) return null;
      S.engine = listed; A.select(null); await sleep(100); A.select({ type: 'opening', id: q.opening.id, bedId: q.bed.id });
      const mine = () => document.querySelector(`[data-hook="tl-fit"][data-crop="${q.crop.id}"]`);
      for (let i = 0; i < 100 && !mine(); i++) { if (hook('tl-fit-all')) hook('tl-fit-all').click(); await sleep(100); }
      if (mine()) mine().click(); await sleep(150);
      const said = document.querySelector('#tlSide footer small').textContent;
      const was = new Set(S.plan.plantings.map(p => p.id)); hook('tl-fit-plan').click(); await sleep(300);
      const added = S.plan.plantings.filter(p => !was.has(p.id)), ft = added.length === 1 ? added[0].ft : null;
      if (added.length) A.undo({ quiet: true }); else S.engine = own;
      A.select(null); await sleep(200);
      return { ft, offer: q.ft, back: S.plan.plantings.length === was.size, crop: q.crop.id, bed: q.bed.id, want: `${LRFUI.num(q.ft, 1)} of ${LRFUI.num(q.opening.length, 1)} ft`, said };""")
    check("a crop that needs only part of the bed says how many feet of it go in, and that many are planted", bool(part) and part["said"].startswith(part["want"]) and part["ft"] is not None and abs(part["ft"] - part["offer"]) < 0.01 and part["back"], part)

    # ── a crop that comes too much at once: the moves are drawn before any is made, "Keep as it is" leaves the plan, and one press moves them all as one step ──
    moved = js("""A.select(null); await sleep(150);
      const was = JSON.stringify(S.plan.plantings), steps = S.undo.length, days = () => [...document.querySelectorAll('#tlBody [data-hook="tl-move"]')].length;
      let p = null;
      for (const q of S.plan.plantings) {
        const r = eng.calc(q), rows = r && r.harvestDays > 0 && eng.isSoilBed(r.b) ? LRFHarvestView.model().rows.filter(x => x.cropId === q.cropId && x.total > 1e-6) : [];
        if (!rows.length) continue;
        const it = LRFSuccession.betterDays(eng, rows.find(x => !x.thing) || rows[0], { plantingId: q.id, today: A.today() });
        let x; do x = it.next(); while (!x.done);
        if (x.value.spread && x.value.spread.moves.length > 1) { p = q; break; }
      }
      if (!p) return { found: false };
      A.select({ type: 'planting', id: p.id });
      for (let i = 0; i < 60 && !hook('tl-card-spread'); i++) await sleep(100);
      hook('tl-card-spread').click(); await sleep(200);
      const lines = document.querySelectorAll('[data-hook="tl-moves-bed"]').length, onChart = days(), asked = JSON.stringify(S.plan.plantings) === was;
      hook('tl-moves-keep').click(); await sleep(200);
      const kept = JSON.stringify(S.plan.plantings) === was && !days() && !!hook('tl-card-spread') && S.undo.length === steps;
      hook('tl-card-spread').click(); await sleep(200);
      hook('tl-moves-go').click(); await sleep(400);
      const then = JSON.parse(was), changed = S.plan.plantings.filter((q, i) => JSON.stringify(q) !== JSON.stringify(then[i])), shifts = changed.map(q => Math.abs(LRFEngine.dayDiff(LRFEngine.s2d(q.date), LRFEngine.s2d(then.find(o => o.id === q.id).date))));
      const out = { found: true, lines, onChart, asked, kept, changed: changed.length, shifts, step: S.undo.length - steps, gone: !days(), card: S.sel && S.sel.id === p.id };
      A.undo({ quiet: true }); await sleep(200);
      return { ...out, back: JSON.stringify(S.plan.plantings) === was };""")
    check("a crop that comes too much at once: the moves are drawn first and kept or made, all in one step, and Undo takes them back",
          moved["found"] and moved["lines"] == moved["onChart"] == moved["changed"] > 1 and moved["asked"] and moved["kept"] and all(n in (7, 14) for n in moved["shifts"]) and moved["step"] == 1 and moved["gone"] and moved["card"] and moved["back"], moved)

    # ── a planting between two gaps: the card's heading names the gap that its key ends, not the nearer one. Four beds of beans, as a plan of their own ──
    two = js("""const own = S.engine, g = own.plan.gardens.find(g => g.type === 'field' && own.plan.beds.filter(b => b.gardenId === g.id && own.isSoilBed(b)).length > 3), beds = own.plan.beds.filter(b => b.gardenId === g.id && own.isSoilBed(b)), y = A.planYear();
      const plantings = [['05-18', 0], ['07-13', 1], ['07-13', 2], ['08-24', 3]].map(([d, i]) => ({ id: 'gap' + i, bedId: beds[i].id, cropId: 'bean_bush', date: `${y}-${d}`, dtm: 55, hw: 21 }));
      S.engine = LRFEngine.create({ ...JSON.parse(JSON.stringify(S.plan)), plantings }, LRFLibrary); A.select(null); await sleep(100); A.select({ type: 'planting', id: 'gap1' });
      for (let i = 0; i < 60 && !hook('tl-card-fill'); i++) await sleep(100);
      const model = LRFHarvestView.model(), row = model.rows.find(r => r.cropId === 'bean_bush' && r.total > 0), it = row && LRFSuccession.betterDays(S.engine, row, { plantingId: 'gap1', today: A.today(), model });
      let x; if (it) do x = it.next(); while (!x.done);
      const fill = x && x.value.fill, head = document.querySelector('#tlSide section h3'), date = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const out = { gaps: row ? LRFSuccession.emptyWeeks(S.engine, model, row).length : 0, fill: fill && [date(fill.gap.from), date(fill.gap.to)], days: fill && fill.days, head: head && head.textContent, key: !!hook('tl-card-fill-go') };
      S.engine = own; A.select(null); await sleep(100);
      return out;""")
    check("a planting between two gaps: its card names the gap that its key ends", two["gaps"] > 1 and bool(two["fill"]) and two["key"] and all(d in two["head"] for d in two["fill"]), two)

    # ── #1260: a plan of another year opened while the Timeline is out of sight and zoomed in is ruled with its own Mondays ──
    mondays = js("""const shown = () => { const y = A.planYear(), d = new Date(y, 0, 1); while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
        return { year: y, first: [...document.querySelectorAll('#tlTicks .np-tl-tick.mon')].slice(0, 3).map(e => +e.textContent), want: [0, 7, 14].map(n => d.getDate() + n) }; };
      A.select(null); A.setView('timeline'); await sleep(200); LRFTimeline.setScale(LRFTimeline.levels.weeks * 1.05); await sleep(200);
      const was = shown(), plan = JSON.parse(JSON.stringify(A.state.plan)); delete plan.lrfNext; plan.settings.year = was.year - 1;
      A.setView('map'); await sleep(200);
      await A.importBackup(new File([JSON.stringify(plan)], 'the cloud', { type: 'application/json' }), { exact: true, asked: true, quiet: true, entry: 'cloud' });
      await sleep(300); A.setView('timeline'); await sleep(400);
      return { was, now: shown() };""")
    check("a plan of another year opened from another page is ruled with its own Mondays",
          mondays["now"]["year"] == mondays["was"]["year"] - 1 and all(m["first"] == m["want"] for m in mondays.values()), mondays)

    page.screenshot(path=str(shots / "tlpick.png"))
    check("no error on the page", not [e for e in errors if "pageerror" in e], errors[:4])
    page.evaluate("try { localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}")
    browser.close()

try:
    with sync_playwright() as pw: run(pw)
except Exception as e:
    check("the check ran to its end", False, repr(e)[:600])
finish()
