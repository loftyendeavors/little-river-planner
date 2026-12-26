"""L1 (#367) in a real browser: on a brand-new plan starting on Jan 1, Carrots planted on a field bed from the Map
stand on Apr 24 (not Jan 1), pick date moves to Jul 3, heated greenhouses stay on Jan 1, a second crop on the same bed
meets the Apr 24 occupant and asks how to share, and moving a planting too early (Tomatoes to Apr 26)
shows the engine's warning on the calendar, planting card, bed-season card, classic side panels, Timeline bar + hover hint,
and as a single-line flag on Tasks.

usage: python3 -I first_planting_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]
"""
import functools, http.server, json, os, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import full_planner

target, shots = Path(sys.argv[1]), Path(sys.argv[2])
shots.mkdir(parents=True, exist_ok=True)
WIDTH = int(os.environ.get("WIDTH", "1280"))
STOP = os.environ.get("STOP_AT_FAIL") == "1"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []


def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok:
        failed.append(name)
        if STOP:
            finish()


def finish():
    print(json.dumps({
        "passed": len(results) - len(failed),
        "of": len(results),
        "failed": failed,
        "details": [r for r in results if not r["ok"]][:12],
        "errors": errors[:6]
    }, default=str))
    sys.stdout.flush()
    os._exit(1 if failed else 0)


# Oct 15, 2026 so seasonYear defaults to 2027 and a brand-new empty plan opens on Jan 1, 2027.
FAKE = "(() => { const R = Date, off = new R(2026, 9, 15, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
ISO_RE = re.compile(r"\b202\d-\d{2}-\d{2}\b")
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, $ = id => document.getElementById(id), eng = () => S.engine;"
       "const hook = n => document.querySelector('[data-hook=\"' + n + '\"]');"
       "const hooks = n => [...document.querySelectorAll('[data-hook=\"' + n + '\"]')];"
       "const drawn = el => !!el && !el.hidden && !el.closest('[hidden]') && el.getClientRects().length > 0;")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, locale="en-US")
    ctx.add_init_script(FAKE)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)[:300]))
    page.on("console", lambda m: errors.append(m.text[:300]) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.set_default_timeout(20000)
    page.route("**/data/**", lambda r: r.abort())

    js = lambda body, arg=None: page.evaluate("(arg) => { " + PRE + " " + body + " }", arg)
    wait = lambda ms=300: page.wait_for_timeout(ms)
    try:
        page.goto(url)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000)
        wait(400)

        # Start a blank farm with May 10 / Oct 10 frosts
        page.click("#firstStart")
        wait(200)
        page.fill('[data-hook="start-farm"]', "Hollow Oak Farm")
        page.fill('[data-hook="start-frostLast"]', "2027-05-10")
        page.fill('[data-hook="start-frostFirst"]', "2027-10-10")
        page.click('[data-hook="start-go"]')
        page.wait_for_function("!LRFApp.isSample()", timeout=20000)
        wait(600)

        # Add a field garden (2 beds) and a heated greenhouse (1 bed), then exit Edit layout.
        setup = js("""const k = 1 / LRFMap.feetPerPx();
          const kF = LRFLibrary.gardenTypes.field, kG = LRFLibrary.gardenTypes.greenhouse;
          const gf = { id: 'g-field', name: 'Field', type: 'field', active: true, order: 1, ...kF, notes: '' };
          const gg = { id: 'g-gh', name: 'House', type: 'greenhouse', active: true, order: 2, ...kG, notes: '' };
          const bf1 = { id: 'b-f1', bed: '1', gardenId: gf.id, type: 'IG', orient: 'EW', w: 2.5, l: 40, note: '', active: true, px: { x: 400, y: 120, rot: 90 } };
          const bf2 = { id: 'b-f2', bed: '2', gardenId: gf.id, type: 'IG', orient: 'EW', w: 2.5, l: 40, note: '', active: true, px: { x: 400, y: Math.round(120 + 7 * k), rot: 90 } };
          const bg1 = { id: 'b-g1', bed: '1', gardenId: gg.id, type: 'IG', orient: 'EW', w: 2.5, l: 40, note: '', active: true, px: { x: 400, y: Math.round(120 + 16 * k), rot: 90 } };
          A.commit('Set up gardens', [
            { kind: 'garden', before: null, after: gf },
            { kind: 'garden', before: null, after: gg },
            { kind: 'bed', before: null, after: bf1 },
            { kind: 'bed', before: null, after: bf2 },
            { kind: 'bed', before: null, after: bg1 }
          ]);
          return { day: E.d2s(S.date), edit: LRFMapEdit.on() };""")
        if setup["edit"]:
            page.click("#leDone")
            wait(300)
        js("A.setView('timeline'); A.select(null); return null;")
        wait(500)
        check("new 2027 plan opens on Jan 1", setup["day"] == "2027-01-01", setup)

        def crop_on(crop, crop_id, bed_id):
            """On the Map at January 1: a crop picked from the list and a bed pressed."""
            js("A.setView('map'); A.setDate(E.s2d('2027-01-01')); return null;")
            page.evaluate("async () => { await LRFMapPage.whenReady(); LRFMapPage.acts().crops(); }")
            wait(400)
            page.fill(".np-drawer input", crop)
            page.click(f'.np-drawer .np-map-row[data-crop="{crop_id}"]')
            wait(500)
            js("LRFMapPage.acts().tool().press(arg); return null;", bed_id)
            wait(400)
            return js("""const d = $('shareAsk'), strip = document.querySelector('.np-doing');
              return { day: E.d2s(LRFMapPage.day()), ask: !!d, says: strip ? strip.innerText : '' };""")

        def plant_it(crop_id):
            page.get_by_role("button", name="Plant it").click()
            wait(600)
            return js("""const p = S.plan.plantings.find(x => x.cropId === arg), r = p && eng().calc(p);
              return p ? { id: p.id, bed: p.bedId, date: p.date, first: r && E.d2s(r.first), last: r && E.d2s(r.last), warns: eng().dateWarnings(p).length, undo: S.undo.length } : null;""", crop_id)

        # ── 1. Carrots onto Field 1 while the Map is on Jan 1 ──
        lit = crop_on("Carrots", "carrot", "b-f1")
        check("Carrots pressed onto a field bed on Jan 1 are laid there on Apr 24, the first planting day", lit["day"] == "2027-04-24" and "Pick Jul 3" in lit["says"], lit)
        car = plant_it("carrot")
        check("and are planted on Apr 24, to pick Jul 3 – Aug 1, with no warning",
              bool(car) and car["bed"] == "b-f1" and car["date"] == "2027-04-24" and car["first"] == "2027-07-03" and car["last"] == "2027-08-01" and not car["warns"] and car["undo"], car)

        # ── 2. Tomatoes onto Field 2 ──
        lit = crop_on("Tomatoes", "tomato", "b-f2")
        tom = plant_it("tomato")
        check("Tomatoes laid on Field 2 on Jan 1 are planted on May 10",
              bool(tom) and tom["date"] == "2027-05-10" and tom["bed"] == "b-f2", [lit, tom])

        # ── 3. Beets onto Field 1 run into the Carrots of Apr 24 ──
        lit = crop_on("Beets", "beet", "b-f1")
        check("Beets pressed on Field 1 on Jan 1 meet the Apr 24 Carrots: how the bed is shared is asked, and nothing is planted yet",
              lit["ask"] and js("return S.plan.plantings.length;") == 2, lit)
        page.keyboard.press("Escape")
        wait(250)
        page.keyboard.press("Escape")

        # ── 4. Heated greenhouse stays on Jan 1 ──
        lit = crop_on("Carrots", "carrot", "b-g1")
        page.get_by_role("button", name="Plant it").click()
        wait(600)
        gh = js("const p = S.plan.plantings.find(x => x.bedId === 'b-g1'); return p ? { date: p.date } : null;")
        check("Carrots laid in a heated greenhouse with no open window stay on Jan 1",
              bool(gh) and gh["date"] == "2027-01-01", [lit, gh])
        js("A.setView('timeline'); return null;")
        wait(400)

        # ── 5. Move Tomatoes to Apr 26 via calendar -> warnings appear across all views ──
        js("A.select({ type: 'planting', id: arg }); return null;", tom["id"])
        wait(350)
        page.click('[data-cell="plant"]')
        wait(250)
        # Navigate calendar back one month from May to April, focus Apr 26, read preview warnings, click Apr 26
        page.click('.card-cal-month button[aria-label="The month before"]')
        wait(200)
        apr26 = '[data-hook="card-cal-day"][data-day="2027-04-26"]'
        page.focus(apr26)
        wait(200)
        cal_warns = js("""return hooks('card-cal-season').map(el => ({ kind: el.dataset.kind, text: el.textContent }));""")
        check("calendar preview for Apr 26 Tomatoes shows warm-season and frost warnings in plain days",
              any(w["kind"] == "field" and "May 10" in w["text"] for w in cal_warns)
              and any(w["kind"] == "frost" and "May 10" in w["text"] for w in cal_warns)
              and not any(ISO_RE.search(w["text"]) for w in cal_warns), cal_warns)
        page.click(apr26)
        wait(450)

        every = """const b = hook('gc-worth'); if (b && !hook('gc-more')) b.click();"""   # every date warning stands under the card's revenue
        js(every)
        wait(250)
        card_warns = js("""return drawn(hook('planting-warn')) ? [...hook('planting-warn').querySelectorAll('p')].map(p => ({ kind: p.dataset.kind, text: p.textContent })) : [];""")
        check("Tomatoes card shows both field-start and last-frost warnings in plain days",
              any(w["kind"] == "field" and "May 10" in w["text"] for w in card_warns)
              and any(w["kind"] == "frost" and "May 10" in w["text"] for w in card_warns)
              and not any(ISO_RE.search(w["text"]) for w in card_warns), card_warns)

        # Check expanded row in bed-season card for Field 2
        js("LRFCard.openBedFromMap('b-f2', arg); return null;", tom["id"])
        wait(400)
        js(every)
        wait(250)
        bed_card_warns = js("""return drawn(hook('planting-warn')) ? [...hook('planting-warn').querySelectorAll('p')].map(p => ({ kind: p.dataset.kind, text: p.textContent })) : [];""")
        check("a planting opened from Field 2 on the Map shows its date warnings on its card",
              any(w["kind"] == "frost" and "May 10" in w["text"] for w in bed_card_warns), bed_card_warns)

        # Switch to classic side panels (planting inspector + bed panel)
        js("LRFCard.turn(false); A.select({ type: 'planting', id: arg }); return null;", tom["id"])
        wait(350)
        insp_warns = js("""const box = document.querySelector('#inspectorBody [data-hook="planting-warn"]');
          return drawn(box) ? [...box.querySelectorAll('p')].map(p => ({ kind: p.dataset.kind, text: p.textContent })) : [];""")
        check("classic planting inspector shows date warnings",
              any(w["kind"] == "field" and "May 10" in w["text"] for w in insp_warns)
              and any(w["kind"] == "frost" and "May 10" in w["text"] for w in insp_warns), insp_warns)

        page.set_viewport_size({"width": 650, "height": 900})
        wait(250)
        full_planner(page)
        wait(250)
        js("A.setView('timeline'); A.select({ type: 'bed', id: 'b-f2' }); return null;")
        wait(350)
        bed_row_warn = js("""const el = hook('bed-planting-warn'); return el && drawn(el) ? el.textContent : '';""")
        check("classic bed panel planting row shows early planting warning",
              "May 10" in bed_row_warn and not ISO_RE.search(bed_row_warn), bed_row_warn)
        page.set_viewport_size({"width": WIDTH, "height": 900})
        wait(250)

        # Timeline: bar data-warn, title, and hover hint card
        js("LRFCard.turn(true); A.setView('timeline'); A.select(null); LRFTimeline.setScale(LRFTimeline.fit(), null, false); return null;")
        wait(600)
        tl_bar = js("""const bar = document.querySelector('#tlBody [data-hook="tl-planting"][data-planting="' + arg + '"]');
          if (!bar) return null;
          const r = bar.getBoundingClientRect();
          return { warn: bar.dataset.warn || '', title: bar.getAttribute('title') || '', x: Math.round(r.left + Math.min(r.width / 2, 12)), y: Math.round(r.top + r.height / 2) };""", tom["id"])
        check("Timeline bar carries data-warn and warning text in its title",
              bool(tl_bar) and tl_bar["warn"] in ("field", "frost") and "May 10" in tl_bar["title"] and not ISO_RE.search(tl_bar["title"]), tl_bar)
        if tl_bar:
            page.mouse.move(tl_bar["x"], tl_bar["y"])
            wait(550)
            hint_warns = js("""const box = hook('card-hint'); return drawn(box) ? hooks('card-hint-warn').map(el => el.textContent) : [];""")
            check("Timeline hover card displays warning lines in plain days",
                  len(hint_warns) >= 1 and any("May 10" in t for t in hint_warns) and not any(ISO_RE.search(t) for t in hint_warns), hint_warns)

        # Tasks: Apr 26 Tomato transplant row shows single-line season/frost flag
        js("A.setView('sow'); LRFSowView.show('2027-04-26'); return null;")
        wait(500)
        tk_flag = js("""const row = document.querySelector('#swWrap [data-hook="tasks-row"][data-kind="plant"]');
          const flag = row && row.querySelector('.tk-flag'), cs = flag && getComputedStyle(flag);
          return flag ? { text: flag.textContent, title: flag.getAttribute('title') || '', wrap: cs.whiteSpace, h: flag.getBoundingClientRect().height, lh: parseFloat(cs.lineHeight) || 17 } : null;""")
        check("Tasks open planting row shows single-line warning flag referencing May 10",
              bool(tk_flag) and "May 10" in tk_flag["text"] and tk_flag["wrap"] == "nowrap"
              and tk_flag["h"] <= tk_flag["lh"] * 1.5 + 1 and not ISO_RE.search(tk_flag["text"]) and not ISO_RE.search(tk_flag["title"]), tk_flag)

        # Undo restores Tomato date back to May 10 and clears its warning
        js("A.undo(); return null;")
        wait(350)
        undone = js("""const p = eng().planting(arg); return { date: p && p.date, warns: p ? eng().dateWarnings(p).length : -1 };""", tom["id"])
        check("Undo moves Tomato back to May 10 and clears its date warnings",
              undone["date"] == "2027-05-10" and undone["warns"] == 0, undone)

        page.screenshot(path=str(shots / f"first-planting-{WIDTH}.png"))
        check("no console or page errors", errors == [], errors[:4])
    except Exception as exc:
        check("the check ran to its end", False, repr(exc)[:300])
    finish()
