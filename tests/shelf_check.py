"""The shelf's offer on Seeds (js/swap.js, js/seeds.js), in a real browser on the made-up farm: a variety that is short of seed says
which other variety of its crop, with seed on hand or on order, could cover it; one click opens the swap sheet with that variety chosen
and nothing in the plan changes until the sheet's own button; with nothing on the shelf nothing is shown; and a lot no planting uses
says, in its panel, which short varieties of its crop it could stand in for.
The farm has no variety short of seed, so the stock is set here through the page's own step (editStock); the plan's plantings are
not touched. Every subject is found on the plan the page was given: nothing here names a crop, a variety, a bed or a number of any plan.
usage: python3 -I shelf_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1280, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1280")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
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
# the page's clock: December 1 of the plan's year, so that a sowing planned in the season can be recorded as done
FAKE = "(() => { const R = Date, off = new R(2027, 11, 1, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, W = LRFSwap, SL = LRFSeedLib, UI = LRFUI, $ = id => document.getElementById(id), eng = S.engine;"
       "const wait = ms => new Promise(r => setTimeout(r, ms));"
       "const hook = n => document.querySelector('[data-hook=\"' + n + '\"]'), hooks = n => [...document.querySelectorAll('[data-hook=\"' + n + '\"]')];"
       "const drawn = el => !!el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none';"
       "const sowDay = r => r ? r.sow || r.field : null, iso = d => E.validDate(d) ? E.d2s(d) : null, worth = e => F.build(e).rows.reduce((n, r) => n + r.worth, 0);"
       "const sheet = () => { const d = hook('swap-sheet'); return d && d.open ? d : null; };"
       "const row = id => hooks('swap-row').find(r => r.dataset.planting === id);")
def js(page, body, arg=None):
    return page.evaluate("async (arg) => { %s %s }" % (PRE, body), arg)
def press(page, selector, ms=300):
    """A thing a fault has taken away is not pressed: the named line after it fails, and the check goes on."""
    hit = page.locator(selector)
    if not hit.count() or not hit.first.is_visible(): return False
    hit.first.click(timeout=3000); page.wait_for_timeout(ms); return True

def run(pw):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 960}); ctx.add_init_script(FAKE); page = ctx.new_page()
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
        if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); page.wait_for_timeout(1500)
    js(page, "await A.loadInventory(); return null;")

    # ── the subject: a planted variety counted in seeds, whose crop has two other varieties that no planting uses and that hold no seed ──
    pick = js(page, """
      const stock = A.stockNow(), used = new Set(S.plan.plantings.map(p => p.varietyId).filter(Boolean));
      const empty = v => !['seeds', 'g', 'plants'].some(u => { const s = stock['v:' + v.id + '|' + u]; return s && (s.onHand || s.onOrder); });
      const reqRows = SL.required(eng, { today: A.today() }).rows;
      for (const r of reqRows) {
        if (!r.variety || r.unit !== 'seeds' || !(r.toSow >= 8) || r.variety.deleted) continue;
        const others = W.choices(eng, r.variety.id).filter(v => !used.has(v.id) && empty(v)).sort((a, b) => (a.catalogDtm || a.dtm || 0) - (b.catalogDtm || b.dtm || 0));
        if (others.length < 2 || !W.choices(eng, r.variety.id).every(empty)) continue;
        const otherPlanted = reqRows.filter(x => x.variety && x.variety.cropId === r.variety.cropId && x.variety.id !== r.variety.id && SL.stockUnit(x.unit) === 'seeds' && x.toSow > 0)
          .map(x => ({ id: x.variety.id, name: x.variety.name, toSow: Math.ceil(x.toSow) }));
        return { from: r.variety.id, name: r.variety.name, crop: r.variety.cropId, toSow: Math.ceil(r.toSow), full: others[0].id, part: others[1].id, otherPlanted, rest: W.choices(eng, r.variety.id).map(v => v.id) };
      }
      return null;""")
    check("the plan has a planted variety counted in seeds, with two unused varieties of its crop and no seed on any variety of the crop, for the check to work on", pick)
    if not pick: finish()
    SET = """const [id, qty] = arg; return !!A.editStock('Stock, set by the check', (lib, ctx) => SL.setOnHand(lib, 'v:' + id, 'seeds', qty, ctx), 'check');"""
    def stock(id, qty): return js(page, SET, [id, qty])
    row = '#sdBody .sd-var[data-variety="%s"]' % pick["from"]
    def show(vid=None):
        js(page, "A.setView('seeds'); await wait(300); LRFSeeds.select({ type: 'variety', id: arg }); await wait(600); return null;", vid or pick["from"])
    # cover other planted varieties of the crop so only pick["from"] is short, and test #484 spare-only rules on a planted candidate
    stock(pick["from"], 0)
    for op in pick["otherPlanted"]:
        stock(op["id"], op["toSow"])
    if pick["otherPlanted"]:
        op0 = pick["otherPlanted"][0]
        # holding its own exact need (0 spare): never offered as cover
        show()
        exact = js(page, "const b = document.querySelector('#sdBody .sd-var[data-variety=\"' + arg.from + '\"] [data-hook=\"shelf-offer\"]'); return { has: !!b, text: b ? b.textContent : '' };", pick)
        check("#484: a planted variety holding only its own need (0 spare) is not offered on Seeds", not exact["has"], exact)
        # holding less than its own need (short itself): never offered
        stock(op0["id"], max(1, op0["toSow"] - 5)); page.wait_for_timeout(200); show()
        short_cand = js(page, "const b = document.querySelector('#sdBody .sd-var[data-variety=\"' + arg.from + '\"] [data-hook=\"shelf-offer\"]'); return { has: !!b, text: b ? b.textContent : '' };", pick)
        check("#484: a candidate that is short itself is not offered on Seeds", not short_cand["has"], short_cand)
        # holding own need + small spare (< from's shortfall): offers only the spare, never "covers it"
        spare_n = max(1, min(10, pick["toSow"] - 1))
        stock(op0["id"], op0["toSow"] + spare_n); page.wait_for_timeout(200); show()
        part_planted = js(page, "const b = document.querySelector('#sdBody .sd-var[data-variety=\"' + arg.from + '\"] [data-hook=\"shelf-offer\"]'); return { offer: b ? b.dataset.offer : '', text: b ? b.textContent : '' };", pick)
        check("#484: a planted candidate offers only its spare beyond its own need on Seeds",
              part_planted["offer"] == op0["id"] and f"covers {spare_n} of {pick['toSow']}" in part_planted["text"] and "covers it" not in part_planted["text"], part_planted)
        stock(op0["id"], op0["toSow"])
    # the variety is short of all it needs; one other holds more than that, one holds a part of it
    stock(pick["full"], pick["toSow"] + 40); stock(pick["part"], max(1, pick["toSow"] // 4)); page.wait_for_timeout(300)
    show()
    offer = js(page, """const tr = document.querySelector('#sdBody .sd-var[data-variety="' + arg.from + '"]'), b = tr && tr.querySelector('[data-hook="shelf-offer"]');
      const short = SL.required(eng, { today: A.today() }).rows.find(r => r.variety && r.variety.id === arg.from);
      return { row: !!tr, drawn: drawn(b), text: b ? b.textContent : '', offer: b ? b.dataset.offer : '', all: hooks('shelf-offer').length, toSow: short ? short.toSow : 0,
        names: { full: (eng.variety(arg.full) || {}).name, part: (eng.variety(arg.part) || {}).name } };""", pick)
    check("a short variety whose crop has seed on the shelf shows one quiet line on its row", offer["row"] and offer["drawn"], offer)
    check("the line names the variety that covers the whole shortfall, before the one that covers part, and says it covers it", offer["offer"] == pick["full"] and offer["names"]["full"] in offer["text"] and "covers it" in offer["text"], offer)
    every = js(page, "const short = new Set(SL.required(eng, { today: A.today() }).rows.filter(r => r.variety && r.short !== 0).map(r => r.variety.id)); return hooks('shelf-offer').every(b => { const tr = b.closest('tr'); return !!tr && tr.dataset.variety && S.plan.plantings.some(p => p.varietyId === tr.dataset.variety); });")
    check("a line is only on the row of a variety that is planted", every)
    page.screenshot(path=str(shots / "row.png"))
    # clicking opens the swap sheet with that variety chosen; nothing is written
    before = js(page, "return { plan: JSON.stringify(S.plan), key: A.contentKey(), undo: S.undo.length };")
    press(page, row + ' [data-hook="shelf-offer"]', 600)
    opened = js(page, """const d = hook('swap-sheet'), on = hooks('swap-pick').filter(p => p.querySelector('input').checked).map(p => p.dataset.variety);
      return { open: !!(d && d.open), on, apply: !!hook('swap-apply') && !hook('swap-apply').disabled, rows: hooks('swap-row').length, key: A.contentKey(), plan: JSON.stringify(S.plan), undo: S.undo.length, head: d ? d.querySelector('header .row-name').textContent : '' };""")
    check("clicking the line opens the swap sheet with that variety chosen", opened["open"] and opened["on"] == [pick["full"]] and opened["head"] == pick["name"], opened)
    check("the sheet shows what the swap would do, and nothing in the plan has changed while it is open", opened["rows"] > 0 and opened["key"] == before["key"] and opened["plan"] == before["plan"] and opened["undo"] == before["undo"], opened["key"])
    page.screenshot(path=str(shots / "sheet.png"))
    press(page, '[data-hook="swap-cancel"]', 400)
    after = js(page, "return { open: !!hook('swap-sheet') && hook('swap-sheet').open, key: A.contentKey(), undo: S.undo.length };")
    check("Cancel closes the sheet and the plan is as it was", not after["open"] and after["key"] == before["key"] and after["undo"] == before["undo"], after)
    # the variety's panel: beside "Put another in its place…"
    press(page, '[data-hook="seed-card-more"]', 300)
    menu = js(page, "const o = hook('shelf-offer-menu'), s = hook('swap-open'); return { drawn: drawn(o), text: o ? o.textContent : '', beside: !!o && !!s && o.parentElement === s.parentElement };")
    check("the variety's panel offers the same beside “Put another in its place…”", menu["drawn"] and menu["beside"] and "covers it" in menu["text"], menu)
    press(page, '[data-hook="shelf-offer-menu"]', 600)
    viaMenu = js(page, "const d = hook('swap-sheet'); return { open: !!(d && d.open), on: hooks('swap-pick').filter(p => p.querySelector('input').checked).map(p => p.dataset.variety), key: A.contentKey() };")
    check("the panel's offer opens the sheet with that variety chosen, and changes nothing", viaMenu["open"] and viaMenu["on"] == [pick["full"]] and viaMenu["key"] == before["key"], viaMenu)
    press(page, '[data-hook="swap-cancel"]', 400)
    # with only a part on the shelf: the part is offered, and says how much
    stock(pick["full"], 0); page.wait_for_timeout(300); show()
    part = js(page, "const b = document.querySelector('#sdBody .sd-var[data-variety=\"' + arg.from + '\"] [data-hook=\"shelf-offer\"]'); return { offer: b ? b.dataset.offer : '', text: b ? b.textContent : '' };", pick)
    check("when only part of the shortfall is on the shelf, that is offered and says how much it covers", part["offer"] == pick["part"] and " of " in part["text"] and "covers it" not in part["text"], part)
    # an unused lot's panel lists what it could stand in for
    stock(pick["full"], pick["toSow"] + 40); page.wait_for_timeout(300); show(pick["full"])
    stand = js(page, "const p = hook('shelf-standin'), items = hooks('shelf-standin-item'); return { drawn: drawn(p), items: items.map(i => ({ v: i.dataset.variety, text: i.textContent })), inPanel: !!p && !!p.closest('#sdPanel') };")
    check("a lot no planting uses lists, in its panel, the short variety of its crop it could stand in for", stand["drawn"] and stand["inPanel"] and pick["from"] in [i["v"] for i in stand["items"]] and all("covers" in i["text"] for i in stand["items"]), stand)
    page.screenshot(path=str(shots / "lot.png"))
    before = js(page, "return { key: A.contentKey(), undo: S.undo.length };")
    press(page, '[data-hook="shelf-standin-item"][data-variety="%s"]' % pick["from"], 600)
    from_lot = js(page, "const d = hook('swap-sheet'); return { open: !!(d && d.open), on: hooks('swap-pick').filter(p => p.querySelector('input').checked).map(p => p.dataset.variety), head: d ? d.querySelector('header .row-name').textContent : '', key: A.contentKey(), undo: S.undo.length };")
    check("clicking it opens the sheet for the short variety with this lot's variety chosen, and changes nothing", from_lot["open"] and from_lot["on"] == [pick["full"]] and from_lot["head"] == pick["name"] and from_lot["key"] == before["key"] and from_lot["undo"] == before["undo"], from_lot)
    press(page, '[data-hook="swap-cancel"]', 400)
    # #484: shared spare across two short varieties of the same crop is clearly marked shared on row and stand-in panel
    if pick["otherPlanted"]:
        op0 = pick["otherPlanted"][0]
        stock(op0["id"], 0)
        stock(pick["full"], pick["toSow"] + max(1, min(20, op0["toSow"] - 1)))
        page.wait_for_timeout(300); show()
        sh_row = js(page, "const b = document.querySelector('#sdBody .sd-var[data-variety=\"' + arg.from + '\"] [data-hook=\"shelf-offer\"]'); return { offer: b ? b.dataset.offer : '', text: b ? b.textContent : '' };", pick)
        show(pick["full"])
        sh_stand = js(page, "return hooks('shelf-standin-item').map(i => ({ v: i.dataset.variety, text: i.textContent }));")
        check("#484: spare offered to several short varieties says it is shared on both the row and Could stand in for",
              sh_row["offer"] == pick["full"] and "shared" in sh_row["text"] and "covers it" not in sh_row["text"]
              and len(sh_stand) >= 2 and all("shared" in i["text"] and "covers it" not in i["text"] for i in sh_stand),
              {"row": sh_row, "stand": sh_stand})
        stock(op0["id"], op0["toSow"])
    # a variety that is not short, and a lot in front of a variety that is not short, show nothing
    stock(pick["from"], pick["toSow"] + 100); page.wait_for_timeout(300); show(pick["full"])
    notshort = js(page, "return { standin: hooks('shelf-standin-item').filter(i => i.dataset.variety === arg).length, offers: hooks('shelf-offer').filter(b => b.closest('tr').dataset.variety === arg).length };", pick["from"])
    check("when the variety is no longer short, no line is shown on its row and the lot stands in for nothing", notshort["standin"] == 0 and notshort["offers"] == 0, notshort)
    # nothing on the shelf: nothing shows
    stock(pick["from"], 0); stock(pick["full"], 0); stock(pick["part"], 0); page.wait_for_timeout(300); show()
    none = js(page, "return { offers: hooks('shelf-offer').filter(b => b.closest('tr').dataset.variety === arg.from).length, menu: !!hook('shelf-offer-menu'), shortRow: SL.required(eng, { today: A.today() }).rows.some(r => r.variety && r.variety.id === arg.from && r.toSow > 0) };", pick)
    check("with no seed of its crop on the shelf, a short variety shows no line", none["offers"] == 0 and none["shortRow"], none)
    press(page, '[data-hook="seed-card-more"]', 300)
    check("and its panel offers nothing beside “Put another in its place…”", not js(page, "return !!hook('shelf-offer-menu') && drawn(hook('shelf-offer-menu'));"))
    browser.close()

with sync_playwright() as pw:
    try: run(pw)
    except Exception as e: check("the check ran to its end", False, repr(e)[:600])
check("no error on the page", not [e for e in errors if "pageerror" in e], errors[:4])
finish()
