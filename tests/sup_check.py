"""The supplies corrections (preview 0.33) in a real browser: plug trays used once, cases, carrying trays, mix in cubic feet
and bags with round figures he can type over, crates in the mix, and that looking changes nothing.
usage: python3 -I sup_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1280
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import save_crops
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1280"))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok: failed.append(name)
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)
PRE = "const A = LRFApp, S = A.state, N = LRFNursery, $ = id => document.getElementById(id), row = id => document.querySelector(`#bnSupplies tr[data-supply=\"${id}\"]`), sup = () => N.supplies(S.engine, A.planYear(), (S.plan.lrfNext || {}).supplies || null);"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, color_scheme="light")
    page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(900)
    if backup:   # the built site carries no plan: load the one given, as the other site checks do
        page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
        if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); page.wait_for_timeout(4500)
    def js(body): return page.evaluate("(() => { " + PRE + body + " })()")
    def wait(ms=350): page.wait_for_timeout(ms)
    def typed(sel, value):   # a field a fault has removed is not typed into: the named line after it fails
        if not page.locator(sel).count(): return False
        page.fill(sel, value); page.locator(sel).blur(); wait(); return True
    def undo(): js("A.undo();"); wait()

    check("the build says its own label", (os.environ.get("LRF_LABEL") or "(LRF_LABEL is not set)") in (js("return LRFChanges.running()") or ""))
    key0 = js("return A.contentKey()")
    js("A.setView('trays'); LRFTraysView.setTab('supplies');"); wait(500)
    check("Supplies is drawn, on the Nursery's own tab", js("return !!$('bnSupplies') && LRFTraysView.tab() === 'supplies'"))
    text = js("return ($('bnSupplies') || {}).textContent || ''") or ""
    low = text.lower()
    check("no quarts anywhere in Supplies", " qt" not in low and "quart" not in low, low[:200])
    check("mix is headed in cubic feet", "Mix each, cu ft" in text and "Mix, cu ft" in text)
    check("the notes say what is used once and what comes back", "used once" in text and "come back" in text and "type your own over it" in text)

    plug = js("return sup().rows.filter(r => /^tray-/.test(r.id)).map(r => ({ id: r.id, need: r.need, fills: r.fills, buy: r.buy, pack: r.pack, cells: row(r.id) ? [...row(r.id).cells].map(c => c.textContent) : null }))") or []
    check("there are plug trays to look at", len(plug) > 0)
    check("a plug tray is used once: needed is every tray filled, and the page shows that figure", bool(plug) and all(p["cells"] and p["need"] == p["fills"] and p["cells"][1].replace(",", "") == str(p["need"]) and "at once" not in p["cells"][2] and "thrown out" in p["cells"][2] for p in plug), plug[:2])
    check("plug trays are bought by the case of 50, rounded up", bool(plug) and all(p["pack"] and p["pack"]["size"] == 50 and p["pack"]["n"] == -(-p["buy"] // 50) and (f'{p["pack"]["n"]} case' in p["cells"][4]) and "of 50" in p["cells"][4] for p in plug), plug[:2])
    wool = js("const r = sup().rows.find(r => r.id === 'rockwool'); return r ? { pack: r.pack, buy: r.buy, cell: row('rockwool') ? row('rockwool').cells[4].textContent : '' } : null")
    check("rockwool is bought by the case of 30", bool(wool) and wool["pack"]["size"] == 30 and wool["pack"]["n"] == -(-wool["buy"] // 30) and "of 30" in wool["cell"], wool)

    first = plug[0]["id"] if plug else "tray-50"
    each = js(f"const i = row('{first}') && row('{first}').querySelector('[data-f=mix]'), r = sup().rows.find(r => r.id === '{first}'); return i ? {{ value: i.value, placeholder: i.placeholder, round: r.mixDefault, own: r.mixOwn, bag: row('{first}').querySelector('.bn-bag') ? row('{first}').querySelector('.bn-bag').textContent : '' }} : null")
    check("a tray starts from a round figure, shown in grey and not as his", bool(each) and each["value"] == "" and each["own"] is False and each["round"] and float(each["placeholder"]) == each["round"], each)
    check("beside the figure is about how many a bag fills", bool(each) and each["bag"].startswith("about ") and each["bag"].endswith(" a bag"), each)
    m0 = js("return sup().mix")
    mixtext = js("return row('mix') ? [...row('mix').cells].map(c => c.textContent) : null")
    check("mix is added up in cubic feet and in bags of 2.8, rounded up", bool(mixtext) and m0["counted"] > 0 and m0["bags"] == -(-m0["need"] // 2.8) and "cu ft" in mixtext[1] and f'{m0["bags"]} bags of 2.8 cu ft' in mixtext[2] and f'{m0["buy"]} bag' in mixtext[4], mixtext)
    check("the mix row says how many crates were counted", m0["crates"]["n"] > 0 and bool(mixtext) and f'{m0["crates"]["n"]} crates counted' in mixtext[2], mixtext)
    page.screenshot(path=str(shots / f"supplies-{WIDTH}.png"), full_page=False)
    fit = js("const t = document.querySelector('#bnSupplies .tr-scroll'), tb = t && t.querySelector('table'); if (!tb) return null; const out = { scroll: t.scrollWidth, client: t.clientWidth, clipped: [] }; for (const el of tb.querySelectorAll('th, td b, small, span')) if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') out.clipped.push(el.textContent.slice(0, 30)); const r = tb.getBoundingClientRect(), w = document.querySelector('.tr-wrap').getBoundingClientRect(); out.left = r.left - w.left; out.right = w.right - r.right; return out;")
    check("the table fits its place: nothing scrolls sideways and no label is clipped", bool(fit) and fit["scroll"] <= fit["client"] + 1 and not fit["clipped"], fit)
    check("looking has changed nothing", js("return A.contentKey()") == key0)

    # the grower's own figure over the round one
    ok = typed(f'#bnSupplies tr[data-supply="{first}"] [data-f=mix]', "0.25")
    a = js(f"const r = sup().rows.find(r => r.id === '{first}'); return {{ each: r.mixEach, own: r.mixOwn, cuft: r.mixCuFt, fills: r.fills, need: sup().mix.need, shown: row('{first}').querySelector('[data-f=mix]').value, toast: (document.querySelector('.toast') || {{}}).textContent || '' }}")
    check("his own figure is taken over the round one, and said", ok and a["own"] is True and a["each"] == 0.25 and abs(a["cuft"] - a["fills"] * 0.25) < 1e-9 and a["shown"] == "0.25" and abs(a["need"] - (m0["need"] + a["fills"] * (0.25 - each["round"]))) < 1e-6 and "0.25 cu ft of mix each" in a["toast"], a)
    ok = typed(f'#bnSupplies tr[data-supply="{first}"] [data-f=mix]', "")
    b = js(f"const r = sup().rows.find(r => r.id === '{first}'); return {{ each: r.mixEach, own: r.mixOwn, need: sup().mix.need }}")
    check("clearing it goes back to the round figure", ok and b["own"] is False and b["each"] == each["round"] and abs(b["need"] - m0["need"]) < 1e-9, b)
    undo(); undo()
    check("two undos put everything back", js("return A.contentKey()") == key0)
    crate = js("const r = sup().rows.find(r => r.crates); return r ? { id: r.id, name: r.name, cuft: r.mixCuFt, fills: r.fills, need: r.need } : null")
    check("there is a crate row to look at", bool(crate))
    if crate:
        ok = typed(f'#bnSupplies tr[data-supply="{crate["id"]}"] [data-f=mix]', "0")
        c = js(f"const r = sup().rows.find(r => r.id === '{crate['id']}'), m = sup().mix; return {{ each: r.mixEach, cuft: r.mixCuFt, need: m.need, bags: m.bags, crates: m.crates, missing: m.missing }}")
        check("a crate said to take no mix is counted at nothing, and is not listed as wanting a figure", ok and c["each"] == 0 and c["cuft"] == 0 and abs(c["need"] - (m0["need"] - crate["cuft"])) < 1e-6 and c["bags"] < m0["bags"] and c["missing"] == m0["missing"] and crate.get("name") not in c["missing"], c)   # the list of what waits for a figure is as it was: the crate is not on it
        undo()
    ok = typed('#bnSupplies tr[data-supply="mix"] [data-f=have]', "10")
    d = js("const m = sup().mix; return { have: m.have, haveCuFt: m.haveCuFt, buy: m.buy, bags: m.bags, own: (S.plan.lrfNext || {}).supplies, cell: row('mix').cells[4].textContent }")
    check("bags on hand come off the bags to buy", ok and d["have"] == 10 and d["haveCuFt"] == 28 and d["buy"] == m0["bags"] - 10 and d["own"] == {"have": {"mixCuFt": 28}} and f'{d["buy"]} bag' in d["cell"], d)
    undo()

    # #785: potting mix stock as volume, fractional bags, bag size changes, correction link, small needs, backup round trip
    def redo(): js("A.redo();"); wait()
    def clear_undo():
        while js("return S.undo.length > 0"):
            js("A.undo();")
        wait()

    # 1. With no stock on hand, changing bag size shows no correction link
    ok = typed('[data-hook="supply-bag-size"]', "3.8")
    nostock = js("""return {
      bag: sup().mix.bag,
      kept: !!document.querySelector('[data-hook="supply-bag-kept"]'),
      link: !!document.querySelector('[data-hook="supply-bag-reinterpret"]'),
    };""")
    check("#785: changing bag size with no stock on hand shows no correction link", ok and nostock["bag"] == 3.8 and not nostock["kept"] and not nostock["link"], nostock)
    undo()

    # 2. Fractional bags (0.5), 10 bags, size change to 3.8 (default kept), undo/redo, another edit dismisses link, repeated size change, correction link + undo/redo, reuse trays, excess stock, backup round trip
    # Bring total demand to 238.63 cu ft on both compact and backup plans (0.10 cu ft on the four 288-cell trays, plus exact adjustment if the backup plan differs)
    steps_base = 0
    bare_ids = js("return sup().rows.filter(r => r.fills > 0 && r.mixDefault == null).map(r => r.id)") or []
    for bid in bare_ids:
        if typed(f'#bnSupplies tr[data-supply="{bid}"] [data-f=mix]', "0.10"):
            steps_base += 1
    adj_info = js("""const s = sup(), diff = s.mix.need - 238.63;
      if (Math.abs(diff) <= 1e-6) return null;
      const r = s.rows.find(x => x.fills > 0 && x.mixEach != null && x.mixCuFt >= diff && Math.abs(Math.round((x.mixEach - diff / x.fills) * 1000) / 1000 * x.fills - (x.mixCuFt - diff)) < 1e-6);
      return r ? { id: r.id, val: String(Math.round((r.mixEach - diff / r.fills) * 1000) / 1000) } : null;""")
    if adj_info:
        if typed(f'#bnSupplies tr[data-supply="{adj_info["id"]}"] [data-f=mix]', adj_info["val"]):
            steps_base += 1
    inputs_meta = js(f"""const mixIn = row('mix').querySelector('[data-f=have]'), otherIn = row('{first}').querySelector('[data-f=have]');
      return {{ mixStep: mixIn.getAttribute('step'), mixMode: mixIn.inputMode, otherStep: otherIn.getAttribute('step'), otherMode: otherIn.inputMode, need: sup().mix.need }};""")
    check("#785: potting mix on-hand accepts fractional bags (step any) while other supplies stay whole numbers",
      abs(inputs_meta["need"] - 238.63) < 1e-6 and inputs_meta["mixStep"] == "any" and inputs_meta["mixMode"] == "decimal" and inputs_meta["otherStep"] == "1" and inputs_meta["otherMode"] == "numeric", inputs_meta)

    ok = typed('#bnSupplies tr[data-supply="mix"] [data-f=have]', "0.5")
    half = js("""const m = sup().mix, i = row('mix').querySelector('[data-f=have]');
      return { valid: i.checkValidity(), shown: i.value, have: m.have, haveCuFt: m.haveCuFt, buy: m.buy, cell: row('mix').cells[4].textContent, own: (S.plan.lrfNext || {}).supplies.have };""")
    check("#785: half a bag of 2.8 cu ft (1.4 cu ft) buys 85 bags on 238.63 cu ft, not 86",
      ok and half["valid"] and half["shown"] == "0.5" and half["have"] == 0.5 and half["haveCuFt"] == 1.4 and half["own"] == {"mixCuFt": 1.4} and half["buy"] == 85 and half["cell"] == "85 bags", half)

    ok = typed('#bnSupplies tr[data-supply="mix"] [data-f=have]', "10")
    ten = js("const m = sup().mix; return { have: m.have, haveCuFt: m.haveCuFt, buy: m.buy, cell: row('mix').cells[4].textContent };")
    check("#785: 10 bags of 2.8 cu ft (28 cu ft) buys 76 bags",
      ok and ten["have"] == 10 and ten["haveCuFt"] == 28 and ten["buy"] == 76 and ten["cell"] == "76 bags", ten)

    ok = typed('[data-hook="supply-bag-size"]', "3.8")
    kept = js("""const m = sup().mix, line = document.querySelector('[data-hook="supply-bag-kept"]'), link = document.querySelector('[data-hook="supply-bag-reinterpret"]'), i = row('mix').querySelector('[data-f=have]');
      return { have: m.have, haveCuFt: m.haveCuFt, bag: m.bag, buy: m.buy, shown: i.value, cell: row('mix').cells[4].textContent, line: line ? line.textContent : '', link: link ? link.textContent : '', own: (S.plan.lrfNext || {}).supplies };""")
    check("#785: changing bag size to 3.8 keeps 28 cu ft on hand (7.37 bags), buys 56, and shows the inline correction link",
      ok and kept["bag"] == 3.8 and kept["haveCuFt"] == 28 and kept["have"] == 7.37 and kept["shown"] == "7.37" and kept["buy"] == 56 and kept["cell"] == "56 bags"
      and kept["own"]["have"] == {"mixCuFt": 28} and "10 bags on hand kept as 28 cu ft" in kept["line"] and kept["link"] == "They are 3.8 cu ft bags too", kept)

    # Backup download + restore + reload round trip keeps mixCuFt and bagCuFt
    with page.expect_download() as download:
        page.evaluate("LRFApp.exportBackup()")
    exported = json.loads(Path(download.value.path()).read_text())
    rctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, color_scheme="light")
    rpage = rctx.new_page()
    rpage.on("pageerror", lambda e: errors.append(str(e)))
    rpage.goto(url); rpage.wait_for_function("window.LRFApp && LRFApp.state.ready"); rpage.wait_for_timeout(500)
    rpage.evaluate("async b => LRFApp.importBackup(new File([JSON.stringify(b)], 'supplies-785.json', {type: 'application/json'}), {quiet: true, asked: true})", exported)
    rpage.wait_for_function("LRFApp.state.plan.lrfNext && LRFApp.state.plan.lrfNext.supplies && LRFApp.state.plan.lrfNext.supplies.have && LRFApp.state.plan.lrfNext.supplies.have.mixCuFt === 28", timeout=20000)
    rpage.reload(); rpage.wait_for_function("window.LRFApp && LRFApp.state.ready"); rpage.wait_for_timeout(500)
    restored_state = rpage.evaluate("""(() => {
      LRFApp.setView('trays'); LRFTraysView.setTab('supplies');
      const m = LRFNursery.supplies(LRFApp.state.engine, LRFApp.planYear(), (LRFApp.state.plan.lrfNext || {}).supplies || null).mix;
      return { own: (LRFApp.state.plan.lrfNext || {}).supplies, have: m.have, haveCuFt: m.haveCuFt, bag: m.bag, buy: m.buy };
    })()""")
    rctx.close()
    check("#785: backup download, restore, and browser reload keep mixCuFt and bagCuFt",
      exported.get("lrfNextKeep", {}).get("keep", {}).get("supplies", {}).get("have", {}).get("mixCuFt") == 28
      and restored_state["own"]["have"] == {"mixCuFt": 28} and restored_state["bag"] == 3.8 and restored_state["have"] == 7.37 and restored_state["haveCuFt"] == 28 and restored_state["buy"] == 56, restored_state)

    # Undo and redo of the size change
    undo()
    u_size = js("const m = sup().mix; return { bag: m.bag, have: m.have, haveCuFt: m.haveCuFt, buy: m.buy, kept: !!document.querySelector('[data-hook=\"supply-bag-kept\"]') };")
    redo()
    r_size = js("const m = sup().mix; return { bag: m.bag, have: m.have, haveCuFt: m.haveCuFt, buy: m.buy };")
    check("#785: undo and redo of the bag size change restore 2.8 (buy 76) and 3.8 (buy 56) cleanly",
      u_size["bag"] == 2.8 and u_size["have"] == 10 and u_size["buy"] == 76 and not u_size["kept"]
      and r_size["bag"] == 3.8 and r_size["haveCuFt"] == 28 and r_size["buy"] == 56, {"undo": u_size, "redo": r_size})

    # Another edit clears the inline line
    undo()
    typed('[data-hook="supply-bag-size"]', "3.8")
    had_line_before = js('return !!document.querySelector(\'[data-hook="supply-bag-kept"]\')')
    typed('#bnSupplies .bn-bag-name', "Other blend")
    gone_after_edit = js('return !document.querySelector(\'[data-hook="supply-bag-kept"]\')')
    undo()
    check("#785: the inline correction line disappears on the next render after another edit", had_line_before and gone_after_edit, {"before": had_line_before, "gone": gone_after_edit})

    # Repeated size change keeps shed volume at 28 cu ft
    ok = typed('[data-hook="supply-bag-size"]', "6.5")
    rep = js('const m = sup().mix, l = document.querySelector(\'[data-hook="supply-bag-kept"]\'); return { bag: m.bag, haveCuFt: m.haveCuFt, line: l ? l.textContent : "" };')
    check("#785: repeated bag size changes keep the shed volume at 28 cu ft", ok and rep["bag"] == 6.5 and rep["haveCuFt"] == 28 and "kept as 28 cu ft" in rep["line"] and "6.5 cu ft bags too" in rep["line"], rep)
    undo(); undo()

    # Clicking "They are 3.8 cu ft bags too" rewrites mixCuFt to 38, shows toast, buys 53, and supports undo/redo
    typed('[data-hook="supply-bag-size"]', "3.8")
    link_loc = page.locator('[data-hook="supply-bag-reinterpret"]')
    clicked_fix = bool(link_loc.count())
    if clicked_fix:
        link_loc.click(); wait()
    fixed = js("""const m = sup().mix;
      return { have: m.have, haveCuFt: m.haveCuFt, bag: m.bag, buy: m.buy, cell: row('mix').cells[4].textContent,
        kept: !!document.querySelector('[data-hook="supply-bag-kept"]'),
        toast: (document.querySelector('.toast') || {}).textContent || '',
        own: (S.plan.lrfNext || {}).supplies };""")
    check("#785: clicking the correction link rewrites mixCuFt to 38 cu ft (10 × 3.8), buys 53, shows a toast, and hides the link",
      clicked_fix and fixed["have"] == 10 and fixed["haveCuFt"] == 38 and fixed["buy"] == 53 and fixed["cell"] == "53 bags"
      and fixed["own"]["have"] == {"mixCuFt": 38} and not fixed["kept"] and "38 cu ft" in fixed["toast"] and "Undo" in fixed["toast"], fixed)
    undo()
    u_fix = js("const m = sup().mix; return { haveCuFt: m.haveCuFt, bag: m.bag, buy: m.buy, kept: !!document.querySelector('[data-hook=\"supply-bag-kept\"]') };")
    redo()
    r_fix = js("const m = sup().mix; return { haveCuFt: m.haveCuFt, bag: m.bag, buy: m.buy };")
    check("#785: undo and redo of the correction switch cleanly between 28 cu ft (buy 56) and 38 cu ft (buy 53)",
      u_fix["haveCuFt"] == 28 and u_fix["bag"] == 3.8 and u_fix["buy"] == 56 and not u_fix["kept"]
      and r_fix["haveCuFt"] == 38 and r_fix["bag"] == 3.8 and r_fix["buy"] == 53, {"undo": u_fix, "redo": r_fix})

    # Reuse plug trays & pots on still counts every fill in potting mix
    page.locator('#bnSupplies .bn-sup-check input').click(); wait()
    reused_mix = js("const s = sup(); return { reuse: !!s.reuseTrays, need: s.mix.need, buy: s.mix.buy };")
    check("#785: Reuse plug trays & pots on keeps potting mix need and bags to buy unchanged",
      reused_mix["reuse"] and abs(reused_mix["need"] - 238.63) < 1e-6 and reused_mix["buy"] == 53, reused_mix)
    undo()

    # On hand above need shows "—"
    typed('#bnSupplies tr[data-supply="mix"] [data-f=have]', "100")
    excess = js("const m = sup().mix; return { buy: m.buy, cell: row('mix').cells[4].textContent };")
    check("#785: on hand above need shows a dash in To buy", excess["buy"] == 0 and excess["cell"] == "—", excess)

    # Small need (0.40 cu ft and < 0.1 cu ft) uses cuft() precision instead of rounding to 0 cu ft
    clear_undo()
    all_mix_ids = js("return sup().rows.filter(r => r.fills > 0).map(r => r.id)") or []
    for rid in all_mix_ids:
        typed(f'#bnSupplies tr[data-supply="{rid}"] [data-f=mix]', "0.10" if rid in bare_ids else "0")
    small_row = js("const m = sup().mix; return { need: m.need, buy: m.buy, cells: [...row('mix').cells].map(c => c.textContent) };")
    check("#785: small need of 0.40 cu ft buys 1 bag and shows 0.4 cu ft, never 0 cu ft",
      abs(small_row["need"] - 0.4) < 1e-6 and small_row["buy"] == 1 and small_row["cells"][1] == "0.4 cu ft" and small_row["cells"][1] != "0 cu ft" and small_row["cells"][4] == "1 bag" and small_row["cells"][6] == "0.4", small_row)
    if bare_ids:
        typed(f'#bnSupplies tr[data-supply="{bare_ids[0]}"] [data-f=mix]', "0.011")
        tiny_row = js("const m = sup().mix; return { need: m.need, buy: m.buy, cells: [...row('mix').cells].map(c => c.textContent) };")
        check("#785: very small need under 0.1 cu ft shows 3 decimals",
          abs(tiny_row["need"] - 0.044) < 1e-6 and tiny_row["buy"] == 1 and tiny_row["cells"][1] == "0.044 cu ft" and tiny_row["cells"][6] == "0.044", tiny_row)
    clear_undo()

    car = js("const r = sup().rows.find(r => r.id === 'carrier'); return r ? { need: r.need, pockets: r.pockets, link: !!row('carrier').querySelector('[data-hook=supply-carrier-setting]') } : null")
    check("the legacy stock row shows its 15-pot capacity and opens the farm carrier setting", bool(car) and car["pockets"] == 15 and car["link"] and car["need"] > 0, car)
    if car and car.get("link"):
        page.locator('[data-hook=supply-carrier-setting]').first.click(); wait()
        page.locator('[data-key="farm|carrier"]').select_option("10"); save_crops(page); wait()
    e = js("const r = sup().rows.find(r => r.pockets === 10); return r ? { need: r.need, own: S.plan.lrfNext.supplies, bench: S.engine.potsPerCarrier({}) } : null")
    check("choosing 10 on Crop data, where the link leads, changes both bench and stock capacity and takes no fewer trays", bool(e) and car and e["need"] >= car["need"] and e["own"].get("carrierSize") == 10 and e["bench"] == 10, e)
    if e: undo()
    check("at the end the plan is as it was found", js("return A.contentKey()") == key0 and js("return (S.plan.lrfNext || {}).supplies || null") is None)

    # ── #781: delayed potting governs bench details, peak, Supplies, Undo, and browser reload ──
    iso_gm = js("""const yr = String(A.planYear());
      const gm = S.plan.plantings.filter(p => {
        const r = S.engine.calc(p), v = p.varietyId && S.engine.variety(p.varietyId);
        return r && !r.tw && r.c.prop === 'potup' && v && /gable moon/i.test(v.name) && String(p.date).slice(0, 4) === yr;
      }).sort((a, b) => S.engine.calc(b).plants - S.engine.calc(a).plants);
      if (gm.length !== 2) return null;
      const core = JSON.parse(JSON.stringify(S.plan));
      core.plantings = gm.map(p => JSON.parse(JSON.stringify(p)));
      delete core.lrfNext;
      const e0 = LRFEngine.create(core, LRFLibrary);
      const r0 = e0.calc(core.plantings[0]);
      const orig = LRFEngine.d2s(e0.potUpPlanned(r0));
      return {
        plan: core,
        sowDay: LRFEngine.d2s(r0.plannedSow),
        origPot: orig,
        delayDay: LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(orig), 7)),
        midDay: LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(orig), 3)),
        altDay: LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(orig), 5)),
        bed0: core.plantings[0].bedId,
        bed1: core.plantings[1].bedId
      };""")
    check("#781: isolated Gable Moon pair found for browser verification", iso_gm is not None)
    if iso_gm:
        dctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, color_scheme="light")
        dpage = dctx.new_page()
        dpage.on("pageerror", lambda e: errors.append(str(e)))
        dpage.goto(url); dpage.wait_for_function("window.LRFApp && LRFApp.state.ready"); dpage.wait_for_timeout(500)
        dpage.evaluate("async b => LRFApp.importBackup(new File([JSON.stringify(b)], 'gm-781.json', {type: 'application/json'}), {quiet: true, asked: true})", iso_gm["plan"])
        dpage.wait_for_function("LRFApp.state.plan.plantings.length === 2", timeout=20000); dpage.wait_for_timeout(500)
        djs = lambda body: dpage.evaluate("(() => { " + PRE + body + " })()")
        sow_day, orig_pot, delay_day, mid_day, alt_day = iso_gm["sowDay"], iso_gm["origPot"], iso_gm["delayDay"], iso_gm["midDay"], iso_gm["altDay"]
        bed0 = iso_gm["bed0"]
        djs(f"""let inv = S.plan.seedInventory || LRFSeedLib.emptyInventory(), seq = 0;
          const ctx = d => ({{ today: {json.dumps(str(iso_gm['sowDay'][:4]) + '-12-31')}, now: d + 'T12:00:00Z', uid: () => 'u781-' + (++seq) }});
          const recOps = (kind, d) => {{
            const ops = [];
            let cur = S.plan;
            for (const p of cur.plantings) {{
              const e = LRFEngine.create(cur, LRFLibrary);
              const res = LRFWeek.record(e, inv, e.planting(p.id), kind, {{ date: d }}, ctx(d));
              ops.push({{ before: p, after: res.planting }});
              cur = {{ ...cur, plantings: cur.plantings.map(x => x.id === p.id ? res.planting : x) }};
              if (res.inventory) inv = res.inventory;
            }}
            if (inv !== S.plan.seedInventory) ops.push({{ kind: 'inventory', before: S.plan.seedInventory || null, after: inv }});
            return ops;
          }};
          A.revise('sow Gable Moon', recOps('sow', {json.dumps(sow_day)}));
          A.delayWork(S.plan.plantings.map(p => ({{ id: p.id, kind: 'potup' }})), {json.dumps(delay_day)});
          A.setView('trays'); LRFTraysView.setTab('benches'); LRFTraysView.benchesOn({json.dumps(mid_day)});""")
        dpage.wait_for_timeout(500)
        dpage.locator('[data-hook="bench-day-list"][data-pool="heated"]').click(); dpage.wait_for_timeout(250)
        mid_ui = djs("""const dlg = document.querySelector('[data-hook="bench-day-details"]');
          const detail = dlg ? dlg.textContent : '';
          if (dlg) dlg.close();
          const peak = (document.querySelector('[data-hook="bench-peak-day"]') || {}).textContent || '';
          const potLine = LRFWeek.lines(S.engine, S.plan, A.planYear()).find(l => l.section === 'potup');
          LRFTraysView.setTab('supplies');
          return { detail, peak, task: potLine ? { date: potLine.date, pots: potLine.pots } : null };""")
        dpage.wait_for_timeout(350)
        sup_del = djs("""const r = id => row(id) ? [...row(id).cells].map(c => c.textContent) : null;
          return { tray: r('tray-50'), pot: r('pot-4.5'), car: r('carrier'), mix: r('mix') };""")
        check("#781: delayed potting keeps May 3 bench in plug trays, moves peak and carriers to May 7, and keeps 21 pots",
          mid_ui["task"] == {"date": delay_day, "pots": 21}
          and "1 plug tray in batch" in mid_ui["detail"] and "pot carrier" not in mid_ui["detail"]
          and "May 7" in mid_ui["peak"]
          and sup_del["tray"] and sup_del["tray"][1] == "1" and sup_del["tray"][6] == "0.2"
          and sup_del["pot"] and sup_del["pot"][1] == "21" and sup_del["pot"][6] == "0.42"
          and sup_del["car"] and sup_del["car"][1] == "2" and "May 7" in sup_del["car"][2]
          and sup_del["mix"] and sup_del["mix"][1] == "0.62 cu ft",
          {"mid_ui": mid_ui, "sup_del": sup_del})

        # Fail bed 1 on May 3, reload browser, and verify Tasks, bench details on May 7, single-use and reused Supplies
        djs(f"""const p = S.plan.plantings.find(x => x.bedId === {json.dumps(bed0)});
          A.revise('bed 1 failed May 3', [{{ before: p, after: LRFWeek.fail(p, {json.dumps(mid_day)}, {json.dumps(mid_day + 'T15:00:00Z')}) }}]);""")
        dpage.wait_for_timeout(500)
        dpage.reload(); dpage.wait_for_function("window.LRFApp && LRFApp.state.ready && LRFApp.state.plan.plantings.length === 2", timeout=20000); dpage.wait_for_timeout(600)
        djs(f"A.setView('trays'); LRFTraysView.setTab('benches'); LRFTraysView.benchesOn({json.dumps(delay_day)});")
        dpage.wait_for_timeout(450)
        dpage.locator('[data-hook="bench-day-list"][data-pool="heated"]').click(); dpage.wait_for_timeout(250)
        fail_ui = djs(f"""const dlg = document.querySelector('[data-hook="bench-day-details"]');
          const detail = dlg ? dlg.textContent : '';
          if (dlg) dlg.close();
          const midBench = S.engine.benchDay(LRFEngine.s2d({json.dumps(mid_day)}));
          const potLine = LRFWeek.lines(S.engine, S.plan, A.planYear()).find(l => l.section === 'potup');
          LRFTraysView.setTab('supplies');
          return {{ detail, midPot: midBench.pot, midTray: midBench.tray, task: potLine ? {{ date: potLine.date, pots: potLine.pots }} : null }};""")
        dpage.wait_for_timeout(350)
        sup_fail = djs("""const r = id => row(id) ? [...row(id).cells].map(c => c.textContent) : null;
          return { tray: r('tray-50'), pot: r('pot-4.5'), car: r('carrier'), mix: r('mix') };""")
        dpage.locator('#bnSupplies .bn-sup-check input').click(); dpage.wait_for_timeout(350)
        sup_reuse = djs("""const r = id => row(id) ? [...row(id).cells].map(c => c.textContent) : null;
          return { tray: r('tray-50'), pot: r('pot-4.5'), car: r('carrier'), mix: r('mix') };""")
        check("#781: after bed 1 fails May 3 and reloads, Tasks, May 7 bench details, and single-use/reused Supplies show 10 pots (0.2 cu ft), 1 carrier (May 7), 1 tray (0.2 cu ft), and 0.4 cu ft total mix",
          fail_ui["task"] == {"date": delay_day, "pots": 10}
          and fail_ui["midPot"] == 0 and fail_ui["midTray"] > 0
          and "1 pot carrier in batch" in fail_ui["detail"]
          and sup_fail["tray"] and sup_fail["tray"][1] == "1" and sup_fail["tray"][6] == "0.2"
          and sup_fail["pot"] and sup_fail["pot"][1] == "10" and sup_fail["pot"][6] == "0.2"
          and sup_fail["car"] and sup_fail["car"][1] == "1" and "May 7" in sup_fail["car"][2]
          and sup_fail["mix"] and sup_fail["mix"][1] == "0.4 cu ft"
          and sup_reuse["pot"] and sup_reuse["pot"][1] == "10" and "May 7" in sup_reuse["pot"][2]
          and sup_reuse["car"] and sup_reuse["car"][1] == "1" and "May 7" in sup_reuse["car"][2]
          and sup_reuse["mix"] and sup_reuse["mix"][1] == "0.4 cu ft",
          {"fail_ui": fail_ui, "sup_fail": sup_fail, "sup_reuse": sup_reuse})

        # Remove failure, record actual May 5, then Undo back to May 7, then remove delay back to Apr 30
        djs("A.undo();")   # undo reuseTrays toggle
        dpage.wait_for_timeout(250)
        djs(f"""const p = S.plan.plantings.find(x => x.bedId === {json.dumps(bed0)});
          A.revise('unfail bed 1', [{{ before: p, after: LRFWeek.fail(p, null) }}]);
          const inv = S.plan.seedInventory || LRFSeedLib.emptyInventory();
          let seq = 0, cur = S.plan;
          const ops = [];
          for (const q of cur.plantings) {{
            const e = LRFEngine.create(cur, LRFLibrary);
            const res = LRFWeek.record(e, inv, e.planting(q.id), 'potup', {{ date: {json.dumps(alt_day)} }}, {{ today: {json.dumps(str(iso_gm['sowDay'][:4]) + '-12-31')}, now: {json.dumps(alt_day + 'T12:00:00Z')}, uid: () => 'p781-' + (++seq) }});
            ops.push({{ before: q, after: res.planting }});
            cur = {{ ...cur, plantings: cur.plantings.map(x => x.id === q.id ? res.planting : x) }};
          }}
          A.revise('potted up May 5', ops);""")
        dpage.wait_for_timeout(350)
        rec_alt = djs("return { car: row('carrier') ? [...row('carrier').cells].map(c => c.textContent) : null, pot: row('pot-4.5') ? row('pot-4.5').cells[1].textContent : null };")
        djs("A.undo();")   # undo actual May 5 recording -> back to May 7 delay
        dpage.wait_for_timeout(300)
        after_undo_rec = djs("return row('carrier') ? [...row('carrier').cells].map(c => c.textContent) : null;")
        djs(f"A.delayWork(S.plan.plantings.map(x => ({{ id: x.id, kind: 'potup' }})), {json.dumps(orig_pot)});")
        dpage.wait_for_timeout(300)
        after_remove = djs("return row('carrier') ? [...row('carrier').cells].map(c => c.textContent) : null;")
        djs("A.undo();")   # undo removing delay -> back to May 7
        dpage.wait_for_timeout(300)
        after_undo_rm = djs("return row('carrier') ? [...row('carrier').cells].map(c => c.textContent) : null;")
        dctx.close()
        check("#781: recording actual May 5, removing the delay, and Undo update Supplies carriers cleanly",
          rec_alt["pot"] == "21" and rec_alt["car"] and "May 5" in rec_alt["car"][2]
          and after_undo_rec and "May 7" in after_undo_rec[2]
          and after_remove and "Apr 30" in after_remove[2]
          and after_undo_rm and "May 7" in after_undo_rm[2],
          {"rec_alt": rec_alt, "undo_rec": after_undo_rec, "removed": after_remove, "undo_rm": after_undo_rm})

    check("the page raised no error", not errors, errors[:3])
    finish()
