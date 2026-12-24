"""Weeks with none in the Forecast, pressed (#1281; js/gapcard.js), in a real browser: the card with its offers, the one picked dashed in
the table, Successions opened with it filled in and the very planting put in by Add, the plan untouched until then; "On purpose, hide
it" and its way back; the week's own window and the open beds still a press away. What is offered is held by gap_test.cjs. Subjects are
found on the plan the page was given, whose crops are first given a yield of their own (the figure their record already gives).
usage: python3 -I gap_check.py <app-dir> <shots-dir>
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2])
shots.mkdir(parents=True, exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if not ok else {})})
    if not ok: failed.append(name)
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)
hook = lambda n: f'[data-hook="{n}"]'
READY = "() => { const s = LRFGapCard.state(); return !!s && (!!s.result || !s.fits); }"
CELL = """([crop, from]) => { const td = document.querySelector(`#hvTable tr.hv-row[data-crop="${crop}"] td[data-from="${from}"]`); if (!td) return null;
  td.scrollIntoView({ block: 'center', inline: 'center' }); const r = td.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; }"""
CARD = """() => { const c = document.querySelector('[data-hook="gap-card"]'); if (!c) return null; const r = c.getBoundingClientRect(), t = document.getElementById('hvTable');
  return { offers: [...c.querySelectorAll('[data-hook="gap-offer"]')].map(o => ({ ...o.dataset, text: o.innerText })), title: c.querySelector('h3').textContent, says: c.querySelector('[data-hook="gap-says"]').textContent,
    dashed: [...t.querySelectorAll('td.hv-dash')].map(td => td.dataset.from + '=' + td.textContent), ghost: !!t.querySelector('[data-hook="gap-row"]'), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 }; }"""
PLAN = "JSON.stringify(LRFApp.state.plan)"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    page = browser.new_context(viewport={"width": 1280, "height": 860}).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html"); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(900)
    subjects = page.evaluate("""() => { const A = LRFApp, E = LRFEngine, S = LRFSuccession, F = LRFForecast, was = A.state.plan.assumptions || null, a = JSON.parse(JSON.stringify(was || {})), e = A.state.engine; a.crops = a.crops || {};
      for (const c of e.crops()) { const cells = e.harvestFor(c.id).cells; for (const env of ['field', 'tunnel', 'heated']) if (cells[env].mine == null && cells[env].value > 0) (a.crops[c.id] = a.crops[c.id] || {})[env] = { ...(a.crops[c.id][env] || {}), yield: cells[env].value }; }
      A.commit('Yields of their own', [{ kind: 'assume', before: was, after: a }], { unchecked: true });
      const eng = A.state.engine, m = LRFHarvestView.model(), out = { own: null, summer: null };
      for (const row of m.rows) { const crop = eng.crop(row.cropId); if (row.thing || !S.candidates(eng, false).includes(crop)) continue;
        for (const g of F.gaps(m, [row])) { if (g.weeks < 3) continue; const kind = S.coolSummer(eng, crop, g.start, g.end) ? 'summer' : 'own', x = { crop: row.cropId, name: row.name, from: E.d2s(g.start), weeks: g.weeks };
          // the crop in its season whose offer is cut to its usual week, so that Successions has to open on the shorter planting
          if (kind === 'summer') { out.summer = out.summer || x; continue; }
          if (out.own && out.own.short) continue;
          const it = S.fillGap(eng, { row, model: m, from: g.start, to: g.end, openings: S.openings(eng, { empty: true }), use: 'commercial', today: A.today() }); let s; do s = it.next(); while (!s.done);
          if (s.value.list.length === 2) out.own = { ...x, short: s.value.list[0].short, focus: s.value.list[0].focus, p: s.value.list[0].p }; } }
      return out; }""")
    def forecast():
        page.evaluate("LRFApp.setView('harvest')"); page.wait_for_timeout(700)
    def press(x):
        at = page.evaluate(CELL, [x["crop"], x["from"]])
        if not at: return None
        page.wait_for_timeout(150)
        at = page.evaluate(CELL, [x["crop"], x["from"]])
        page.mouse.click(*at)
        try: page.wait_for_function(READY, timeout=60000)
        except Exception: return None
        page.wait_for_timeout(200)
        return page.evaluate(CARD)
    own, summer = subjects["own"], subjects["summer"]
    check("the farm has a gap of a crop in its season with two offers, and one in a cool-season crop's summer", bool(own) and bool(summer), subjects)
    if not own or not summer: finish()
    forecast()
    plan, season = page.evaluate(PLAN), page.inner_text(hook("fc-season-total"))
    says = page.evaluate("x => { const td = document.querySelector(`#hvTable tr.hv-row[data-crop=\"${x.crop}\"] td[data-from=\"${x.from}\"]`); return td && td.dataset.gap; }", own)
    check("the row says how many weeks have none", says == f"{own['weeks']} weeks none", says)
    first = press(own)
    check("pressed, it offers two beds of the crop itself, with a bed, a sowing date, an amount and dollars, inside the window", bool(first) and len(first["offers"]) == 2 and all(o["crop"] == own["crop"] and "Sow " in o["text"] and "$" in o["text"] and float(o["units"]) > 0 for o in first["offers"]) and first["offers"][0]["bed"] != first["offers"][1]["bed"] and first["inside"], first)
    check("the one picked is dashed in the crop's own row, in weeks that had nothing", bool(first) and len(first["dashed"]) > 0 and not first["ghost"] and all(d.split("=")[1] for d in first["dashed"]), first)
    page.screenshot(path=str(shots / "gap-own.png"))
    # another crop's offers differ in their weeks or amounts: the dashed weeks follow the one picked
    other = press(summer)
    check("a cool-season crop's summer is offered other crops, the picked one in a dashed row of its own", bool(other) and len(other["offers"]) >= 1 and all(o["crop"] != summer["crop"] for o in other["offers"]) and other["ghost"] and other["dashed"], other)
    page.screenshot(path=str(shots / "gap-summer.png"))
    if other and len(other["offers"]) > 1:
        page.locator(hook("gap-offer")).nth(1).click(); page.wait_for_timeout(150)
        after = page.evaluate(CARD)
        check("picking the other offer changes the dashed weeks", after["dashed"] and after["dashed"] != other["dashed"], [other["dashed"], after["dashed"]])
    page.click(hook("gap-anyway")); page.wait_for_function(READY, timeout=60000); page.wait_for_timeout(200)
    itself = page.evaluate(CARD)
    check("“anyway” asks for the cool-season crop itself", bool(itself) and all(o["crop"] == summer["crop"] for o in itself["offers"]) and not itself["ghost"], itself)
    page.keyboard.press("Escape"); page.wait_for_timeout(150)
    check("Escape closes it and leaves the table as it was", page.evaluate(CARD) is None and page.evaluate("!document.querySelector('.hv-dash, .hv-ghost, .hv-picked')"))
    # Successions, filled in; away again without Add; then with it
    press(own); page.click(hook("gap-plan")); page.wait_for_timeout(1500)
    f = own["focus"]
    at = page.evaluate("""() => { const q = n => document.querySelector(`[data-hook="${n}"]`); return { view: LRFApp.state.view, crop: q('succ-crop').value, want: +q('succ-want').value, from: q('succ-from').value, to: q('succ-to').value,
      beds: [...document.querySelectorAll('[data-hook="succ-bed-pick"]')].filter(b => b.getAttribute('aria-pressed') === 'false').map(b => b.dataset.bed), add: q('succ-add').textContent, error: !!q('succ-error') }; }""")
    check("one press opens Successions with the crop, the amount, the weeks and the bed set", at["view"] == "succession" and at["crop"] == f["cropId"] and abs(at["want"] - f["want"]) < 1e-9 and at["from"] == f["from"] and at["to"] == f["to"] and at["beds"] == [f["bedId"]] and not at["error"], [at, f])
    forecast()
    check("leaving without Add changes nothing in the plan, nor the page's revenue", page.evaluate(PLAN) == plan and page.inner_text(hook("fc-season-total")) == season)
    press(own); page.click(hook("gap-plan")); page.wait_for_timeout(1500); page.click(hook("succ-add")); page.wait_for_timeout(700)
    got = page.evaluate("b => { const had = new Set(JSON.parse(b).plantings.map(p => p.id)); return LRFApp.state.plan.plantings.filter(p => !had.has(p.id)); }", plan)
    p = own["p"]
    check("Add there puts in the very planting offered: one, in that bed, on that day, that long", len(got) == 1 and got[0]["bedId"] == p["bedId"] and got[0]["cropId"] == p["cropId"] and got[0]["date"] == p["date"] and got[0].get("ft") == p.get("ft"), [got, p])
    page.evaluate("LRFApp.undo()"); page.wait_for_timeout(300)
    # hidden on purpose: kept with the plan, one Undo, and a way back
    forecast(); press(own); page.click(hook("gap-hide")); page.wait_for_timeout(500)
    GAP = "x => { const td = document.querySelector(`#hvTable tr.hv-row[data-crop=\"${x.crop}\"] td[data-from=\"${x.from}\"]`); return !!td.dataset.gap; }"
    hid = [page.evaluate(GAP, own), page.evaluate("Object.keys((LRFApp.state.plan.lrfNext || {}).gapsHidden || {}).length")]
    page.evaluate("LRFApp.undo()"); page.wait_for_timeout(400)
    undone = page.evaluate(GAP, own) and page.evaluate(PLAN) == plan
    press(own); page.click(hook("gap-hide")); page.wait_for_timeout(500)
    press(own); page.click(hook("gap-show")); page.wait_for_timeout(500)
    check("“On purpose, hide it” takes the words out of the row and is kept with the plan; Undo, or the card again, brings them back", hid == [False, 1] and undone and page.evaluate(GAP, own) and page.evaluate("!(LRFApp.state.plan.lrfNext || {}).gapsHidden"), [hid, undone])
    # nothing the page did before is gone: the week's own window, and the beds open then
    press(own); page.click(hook("gap-week")); page.wait_for_timeout(400)
    window = page.evaluate("!!document.querySelector('[data-hook=\"fc-from\"][open] [data-hook=\"fc-target\"]')")
    page.keyboard.press("Escape"); page.wait_for_timeout(200)
    press(own); page.click(hook("gap-beds")); page.wait_for_timeout(700)
    beds = page.evaluate("({ open: !!document.querySelector('[data-hook=\"openings-sheet\"][open]'), crop: LRFOpenings.view().cropId })")
    page.click(hook("openings-done")); page.wait_for_timeout(200)
    check("the week's own window and all the open beds are each one press away", window and beds["open"] and beds["crop"] == own["crop"], [window, beds])
    page.set_viewport_size({"width": 390, "height": 844}); page.wait_for_timeout(900)
    if page.locator("#wkFull").is_visible(): page.click("#wkFull"); page.wait_for_timeout(600)
    forecast()
    page.evaluate("([c, f]) => document.querySelector(`#hvTable tr.hv-row[data-crop=\"${c}\"] td[data-from=\"${f}\"]`).click()", [own["crop"], own["from"]])
    page.wait_for_function(READY, timeout=60000); page.wait_for_timeout(300)
    phone = page.evaluate(CARD)
    small = page.evaluate("[...document.querySelectorAll('[data-hook=\"gap-card\"] button')].filter(b => b.offsetHeight < 44).map(b => b.textContent)")
    check("on a phone the card stands inside the screen and its buttons are 44 high", phone["inside"] and not small, [phone["inside"], small])
    page.screenshot(path=str(shots / "gap-phone.png"))
    check("no script error", not errors, errors)
    finish()
