"""Orders on Seed (js/seedorders.js; DESIGN.md, "Seed"), in a real browser, on the made-up farm, done as a grower does it: what is short by
supplier in the packets it sells, another size, a supplier marked as ordered, and what came, all of it or one packet of several.

What an order and a delivery write is held by seed_orders_test.cjs; here it is that the page asks for the right thing and says what was
done. Every subject is found on the plan the page was given.
usage: python3 -I seedorders_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1707, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import full_planner, more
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
# the page's clock: the evening of November 19 before the plan's year, when it is already the 20th in UTC
FAKE = "(() => { const R = Date, off = new R(2026, 10, 19, 21).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
PRE = ("const A = LRFApp, S = A.state, SL = LRFSeedLib, OR = LRFSeedOrders, $ = id => document.getElementById(id), money = t => Math.round(100 * Number((t.match(/\\$([\\d,.]+)/) || [0, '0'])[1].replace(/,/g, '')));"
       "const frame = () => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res))), host = $('sdOrders'), drawn = el => !!el && el.getClientRects().length > 0;"
       "const hooks = n => [...document.querySelectorAll('[data-hook=\"' + n + '\"]')], lineOf = k => host.querySelector(`[data-line=\"${CSS.escape(k)}\"]`), lotOf = id => host.querySelector(`[data-lot=\"${CSS.escape(id)}\"]`), groupOf = k => host.querySelector(`[data-supplier=\"${CSS.escape(k)}\"]`);"
       "const orderOf = id => lotOf(id) && lotOf(id).closest('[data-order]').dataset.order, lots = () => A.inventoryNow().lots, lot = id => lots().find(l => l.id === id), stock = l => { const s = A.stockNow()[`${l.row.stockKey}|${l.row.stockUnit}`] || { onHand: 0, onOrder: 0 }; return [s.onHand, s.onOrder]; };"
       "const pick = async (el, value) => { el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); await frame(); }, click = async el => { if (el) el.click(); await frame(); return !!el; }, back = async n => { for (let i = 0; i < 9 && S.undo.length > n; i++) A.undo(); await frame(); };")
def js(page, body, arg=None):
    return page.evaluate("async (arg) => { %s %s }" % (PRE, body), arg)
def settle(page, frames=2):
    page.evaluate("(n) => new Promise(res => { const step = k => k <= 0 ? res() : requestAnimationFrame(() => step(k - 1)); step(n); })", frames)
def press(page, selector):
    """A thing a fault has taken away is not pressed: the named line after it fails, and the check goes on."""
    hit = page.locator(selector)
    if not hit.count() or not hit.first.is_visible(): return False
    hit.first.click(); settle(page)
    return True
def ready(page):
    page.wait_for_function("window.LRFApp && LRFApp.state.ready && !LRFApp.stockBlock()", timeout=25000)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": WIDTH, "height": 960}, accept_downloads=True, timezone_id="America/New_York")
    context.add_init_script(FAKE)
    page = context.new_page(); page.set_default_timeout(8000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    if backup:
        page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=25000)
        page.set_input_files("#planFile", backup); page.click("dialog.dialog[open] .btn.primary"); page.wait_for_function("LRFApp.state.plan.plantings.length > 0")
    ready(page)
    js(page, "A.setView('seeds'); return 1;"); settle(page)
    start = js(page, "return { key: A.contentKey(), undo: S.undo.length, short: Number(document.querySelector('#sdFigs b').textContent.replace(/,/g, '')) };")

    # ── opened: every line that is short, under its supplier ──
    press(page, "#sdOrder")
    o = js(page, """const s = OR.sheet(), rows = [...host.querySelectorAll('[data-line]')], first = [...host.querySelectorAll('[data-supplier]:not([data-supplier="loose"])')].map(g => [g.dataset.supplier, [...g.querySelectorAll('[data-line]')].map(r => r.dataset.line).sort()]);
      return { open: drawn(host), list: drawn($('sdWork')) || drawn($('sdBar')), focus: document.activeElement.dataset.key, lines: s.lines, rows: rows.length, loose: s.loose.length, same: JSON.stringify(first) === JSON.stringify(s.groups.map(g => [g.key || '-', g.lines.map(l => l.key).sort()])),
        total: money(hooks('order-total')[0].textContent), cost: Math.round(s.cost * 100), head: Number(document.querySelector('#sdFigs b').textContent.replace(/,/g, '')),
        went: s.groups.flatMap(g => g.lines).filter(l => l.short > 0).every(l => ((lineOf(l.key) || {}).textContent || '').includes(UINUM(l.short) + (l.unit === 'g' ? ' g' : '') + ' short')), greens: [...document.querySelectorAll('#seedsView .np-key.go, #seedsView .np-key[data-look="go"]')].filter(drawn).length,
        wide: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll('#sdHead button, #sdOrders .np-key, #sdOrders .np-so-cost, #sdOrders .np-so-short > *')].filter(b => drawn(b) && b.scrollWidth > b.clientWidth + 1).map(b => b.textContent) };""".replace("UINUM", "LRFUI.num"))
    check("Orders stands in the list's place, and the way back to it has the focus", o["open"] and not o["list"] and o["focus"] == "orders-back", o)
    check("every variety that is short is a line under its supplier, with how much, as many as the list says are short", o["rows"] == o["lines"] + o["loose"] == start["short"] == o["head"] and o["same"] and o["went"], o)
    check("the total is what its lines come to", o["total"] == o["cost"] > 0, o)
    said = js(page, "return { pairs: LRFAudit.pairs(S.engine).size, notes: host.querySelector('.np-sd-foot').textContent };")
    check("it says that seed is counted twice where ground is booked twice", not said["pairs"] or "booked twice" in said["notes"], said)
    check("nothing is cut and the page does not run sideways", o["wide"] <= 0 and not o["cut"], o)
    page.screenshot(path=str(shots / "orders.png"))

    # ── another size, and another amount ──
    s = js(page, """const all = OR.sheet().groups.flatMap(g => g.lines), l = all.find(x => x.unit === 'seeds' && x.cover.how === 'sizes' && x.cover.items.length === 1 && lineOf(x.key) && lineOf(x.key).querySelectorAll('option').length > 3 && x.cost != null), row = () => lineOf(l.key), was = [money(row().querySelector('.np-so-cost').textContent), money(hooks('order-total')[0].textContent)];
      const others = [...row().querySelectorAll('option')].filter(o => /^\\d+$/.test(o.value) && /\\$/.test(o.textContent)), to = others[others.length - 1], said = to.textContent; await pick(row().querySelector('select'), to.value);
      const now = OR.sheet().groups.flatMap(g => g.lines).find(x => x.key === l.key), out = { key: l.key, was, said, reads: row().querySelector('.np-so-pick > span').textContent, cost: money(row().querySelector('.np-so-cost').textContent), total: money(hooks('order-total')[0].textContent), covers: now.buy >= l.short, one: now.cover.items.length, pack: now.cover.items[0].pack.seeds };
      await pick(row().querySelector('select'), 'least'); out.back = [money(row().querySelector('.np-so-cost').textContent), money(hooks('order-total')[0].textContent)]; return out;""")
    check("another size is as many of that packet as cover the shortfall: the line, its cost and the total follow", s["said"].startswith(s["reads"]) and s["covers"] and s["one"] == 1 and s["cost"] == round(100 * float(s["said"].split("$")[1].replace(",", ""))) and s["total"] - s["was"][1] == s["cost"] - s["was"][0] != 0, s)
    check("the least cost can be gone back to", s["back"] == s["was"], s)
    js(page, "await pick(lineOf(arg).querySelector('select'), 'amount'); return 1;", s["key"]); settle(page)
    box = page.locator(f'[data-key="amount|{s["key"]}"]'); typed = box.count() == 1 and js(page, "return document.activeElement.dataset.key === 'amount|' + arg;", s["key"])
    if typed: box.fill("99,999"); box.press("Enter"); settle(page)
    a = js(page, "const l = OR.sheet().groups.flatMap(g => g.lines).find(x => x.key === arg); return { amount: l.amount, buy: l.buy, text: lineOf(arg).textContent, total: money(hooks('order-total')[0].textContent) };", s["key"])
    check("another amount is typed on the line, and is what is bought instead of the shortfall", typed and a["amount"] == 99999 <= a["buy"] and "for 99,999" in a["text"] and a["total"] > s["was"][1], a)
    js(page, "await pick(lineOf(arg).querySelector('select'), 'amount'); return 1;", s["key"]); settle(page)
    if box.count(): box.fill(""); box.press("Enter"); settle(page)
    check("cleared, the line is its shortfall again", js(page, "return money(hooks('order-total')[0].textContent);") == s["was"][1])

    # ── one that is not short; and what leaves the planner ──
    press(page, '[data-hook="order-add"]')
    n = js(page, "const el = document.querySelector('[data-key=\"add-variety\"]'); return { focus: document.activeElement === el, id: ([...(el || {}).options || []].slice(1).find(o => !SL.required(S.engine, { today: A.today() }).rows.some(r => r.variety && r.variety.id === o.value)) || (el && el.options[1]) || {}).value };")
    if n["id"]:
        page.select_option('[data-key="add-variety"]', n["id"]); page.fill('[data-key="add-amount"]', "25"); press(page, '[data-hook="order-add-save"]')
    m = js(page, "const l = OR.sheet().groups.flatMap(g => g.lines).find(x => x.variety.id === arg); return l && { amount: l.amount, text: lineOf(l.key).textContent };", n["id"])
    check("a variety that is not short can be put on the order, with the amount wanted", n["focus"] and m and m["amount"] == 25 and "Not short" in m["text"], [n, m])
    with page.expect_download() as got: page.click('[data-hook="orders-download"]')
    csv = Path(got.value.path()).read_text(encoding="utf-8-sig")
    names = js(page, "return OR.sheet().groups.flatMap(g => g.lines.map(l => l.variety.name));")
    check("Download is the order as it stands on the page: a row for every line", got.value.suggested_filename.endswith(".csv") and all(x in csv for x in names) and len(csv.strip().splitlines()) > len(names), len(names))
    check("choosing, typing and downloading have changed nothing in the plan", js(page, "return A.contentKey() === arg.key && S.undo.length === arg.undo;", start))

    # ── a supplier marked as ordered: its lines are on the way in the packets shown ──
    g = js(page, """const s = OR.sheet(), g = s.groups.find(x => x.key && x.lines.some(l => l.key === arg)), l = g.lines.find(x => x.key === arg), sel = lineOf(arg).querySelector('select'), size = [...sel.options].filter(o => /^\\d+$/.test(o.value)).map(o => o.value).pop();
      await pick(sel, size); const now = OR.sheet().groups.find(x => x.key === g.key), mine = now.lines.find(x => x.key === arg); return { key: g.key, name: g.name, n: now.lines.length, short: Number(document.querySelector('#sdFigs b').textContent.replace(/,/g, '')), lines: now.lines.map(l => [l.key, l.buy, ...stock(l)]), pack: mine.cover.items[0].pack.seeds, packs: mine.cover.items[0].n, ids: lots().map(x => x.id) };""", s["key"])
    press(page, f'[data-supplier="{g["key"]}"] [data-hook="order-mark"]')
    d = js(page, """const fresh = lots().filter(x => !arg.ids.includes(x.id)), mine = fresh.find(x => `${x.key}|${x.unit}` === arg.mine), need = SL.required(S.engine, { today: A.today() }).rows;
      return { undo: S.undo.length, gone: !groupOf(arg.key), short: Number(document.querySelector('#sdFigs b').textContent.replace(/,/g, '')), all: fresh.length >= arg.n && fresh.every(x => x.status === 'ordered' && x.supplier === arg.name && lotOf(x.id)), order: mine && lotOf(mine.id).closest('[data-order]').textContent.slice(0, 80), mine: mine && { id: mine.id, packs: mine.packs, packSize: mine.packSize, day: mine.orderDate, reads: lotOf(mine.id).textContent },
        amounts: arg.lines.filter(([k, buy, , onOrder]) => { const [v, unit] = k.split('|'), s = A.stockNow()[`${v}|${SL.stockUnit(unit)}`] || {}; return Math.abs((s.onOrder || 0) - onOrder - buy) > 0.11; }) };""", {**g, "mine": s["key"]})
    check("Mark as ordered puts that supplier's lines on the way in one step, and they are no longer short", d["undo"] == start["undo"] + 1 and d["gone"] and d["all"] and d["short"] == g["short"] - g["n"] + (0 if not m else 1) and not d["amounts"], [g["n"], g["short"], d])
    check("the size that was chosen is what is on the way, under today's date here", d["mine"] and d["mine"]["packSize"] == g["pack"] and (d["mine"]["packs"] or 1) == g["packs"] and d["mine"]["day"] == "2026-11-19" and f'{g["packs"]:,} of {g["pack"]:,}' in d["mine"]["reads"] and "ordered November 19" in d["order"], d)
    u = js(page, "await back(arg.undo); return { key: A.contentKey(), group: !!groupOf(arg.group) };", {**start, "group": g["key"]})
    check("one Undo takes the order back, and its lines are short again", u["key"] == start["key"] and u["group"], u)
    press(page, f'[data-supplier="{g["key"]}"] [data-hook="order-mark"]')
    kept = js(page, "return { key: A.contentKey(), ids: lots().filter(x => !arg.includes(x.id)).map(x => x.id) };", g["ids"])
    page.reload(); ready(page)
    js(page, "A.setView('seeds'); return 1;"); settle(page); press(page, "#sdOrder")
    check("opened again after the page was closed, the order still waits", len(kept["ids"]) >= g["n"] and js(page, "return A.contentKey() === arg.key && arg.ids.every(id => lotOf(id));", kept))
    page.screenshot(path=str(shots / "ordered.png"))

    # ── it comes: one packet of several, one line, and the rest ──
    w = js(page, """const id = arg.find(x => (lot(x).packs || 1) === 1), l = lot(id), of = [...host.querySelectorAll('[data-lot]')].filter(r => orderOf(r.dataset.lot) === orderOf(id)).length, had = A.stockNow()[`${l.key}|${l.unit}`]; return { id, q: l.quantity, key: `${l.key}|${l.unit}`, had, of, undo: S.undo.length };""", kept["ids"])
    tick = f'[data-lot="{w["id"]}"] [data-hook="order-came"]'
    press(page, tick)
    c = js(page, "const s = A.stockNow()[arg.key], el = lotOf(arg.id); return { s, status: lot(arg.id).status, day: lot(arg.id).receivedDate, pressed: el && el.querySelector('button').getAttribute('aria-pressed'), text: el && el.textContent, undo: S.undo.length, focus: document.activeElement.dataset.key };", w)
    check("a line pressed when it comes is on hand from today, stays ticked in its place, and is one step", c["s"]["onHand"] == w["had"]["onHand"] + w["q"] and c["s"]["onOrder"] == w["had"]["onOrder"] - w["q"] and c["pressed"] == "true" and "Came November 19" in c["text"] and c["day"] == "2026-11-19" and c["undo"] == w["undo"] + 1 and c["focus"] == f'came|{w["id"]}', c)
    press(page, tick)
    c = js(page, "return { s: A.stockNow()[arg.key], status: lot(arg.id).status, pressed: lotOf(arg.id).querySelector('button').getAttribute('aria-pressed') };", w)
    check("pressed again, it is back on the way", c["s"]["onHand"] == w["had"]["onHand"] and c["s"]["onOrder"] == w["had"]["onOrder"] and c["status"] == "ordered" and c["pressed"] == "false", c)
    t = js(page, """const el = hooks('order-part')[0]; if (!el) return null; const id = el.dataset.key.split('|')[1], l = lot(id), n = el.options.length - 1, k = `${l.key}|${l.unit}`, had = A.stockNow()[k], ids = lots().map(x => x.id); await pick(el, '1');
      const s = A.stockNow()[k], rest = lots().find(x => !ids.includes(x.id)); return { n, q: l.quantity, came: s.onHand - had.onHand, waits: had.onOrder - s.onOrder, one: l.packSize, rest: rest && { packs: rest.packs || 1, ticked: lotOf(rest.id).querySelector('button').getAttribute('aria-pressed') }, mine: lotOf(id).querySelector('button').getAttribute('aria-pressed') };""")
    check("one packet of several came: it is on hand, and the others still wait on a line of their own", t and t["n"] > 1 and t["came"] == t["waits"] == t["one"] and t["mine"] == "true" and t["rest"] and t["rest"]["packs"] == t["n"] - 1 and t["rest"]["ticked"] == "false", t)
    f = js(page, """const order = orderOf(arg.id), box = () => [...host.querySelectorAll('[data-order]')].find(x => x.dataset.order === order), ids = [...box().querySelectorAll('[data-lot]')].map(x => x.dataset.lot), undo = S.undo.length; await click(box().querySelector('[data-hook="order-all-came"]'));
      const out = { steps: S.undo.length - undo, all: ids.every(id => lot(id).status !== 'ordered'), key: !!box() && !!box().querySelector('[data-hook="order-all-came"]') }; await back(0); return out;""", w)
    check("All of it came takes in every line of that order still waiting, in one step", f["steps"] == 1 and f["all"] and not f["key"], f)

    # ── the ways out, and in ──
    js(page, "await pick(host.querySelector('[data-key^=\"size|\"]'), 'amount'); return 1;"); settle(page)
    last = page.locator('[data-key^="amount|"]'); last.fill("88888"); last.press("Enter"); settle(page)
    typed = js(page, "return host.textContent.includes('88,888');")
    press(page, '[data-hook="orders-back"]'); settle(page, 4)
    e = js(page, "return { list: drawn($('sdWork')), orders: drawn(host), focus: document.activeElement.id };")
    check("back on the list, the key that opened Orders has the focus", e["list"] and not e["orders"] and e["focus"] == "sdOrder", e)
    press(page, "#sdOrder")
    check("what was typed and not ordered is not kept", typed and not js(page, "return host.textContent.includes('88,888');"))
    js(page, "A.setView('map'); await frame(); A.setView('seeds'); await frame(); return 1;")
    check("coming back to Seed from another page opens the list", js(page, "return drawn($('sdWork')) && !drawn(host);"))
    press(page, "#sdOrder")
    v = js(page, "const id = S.plan.varieties.find(v => S.plan.plantings.some(p => p.varietyId === v.id)).id; LRFSeeds.select({ type: 'variety', id }); await frame(); await frame(); return { list: drawn($('sdWork')), card: drawn(hooks('seed-card')[0]) };")
    check("a variety opened from elsewhere opens on the list", v["list"] and v["card"], v)
    said = js(page, "LRFSeeds.select({ type: 'variety', id: lot(arg).key.slice(2) }); await frame(); await frame(); const el = [...document.querySelectorAll('[data-lot]')].find(x => x.dataset.lot === arg && x.querySelector('[data-hook=\"seed-lot\"]')); await click(el && el.querySelector('[data-hook=\"seed-lot\"]')); const at = hooks('seed-lot-edit')[0]; return at && at.textContent;", w["id"])
    check("the packet's own card says the day it was ordered in words", "ordered November 19, 2026" in (said or ""), said)
    js(page, "LRFSeeds.openOrder(); await frame(); LRFSeeds.showFound({ query: '' }); await frame(); return 1;")
    check("so does the whole seed stock, from Find", js(page, "return drawn($('sdWork')) && !drawn(host);"))
    js(page, "LRFSeedCount.open(); await frame(); return 1;")
    js(page, "return click([...document.querySelectorAll('#countPage button')].find(x => x.textContent.trim() === 'What is short now'));")
    closed = js(page, "const k = [...document.querySelectorAll('#countPage .np-key')].find(x => x.textContent === 'Open the order sheet'); if (!k) return null; await click(k); await frame(); return { count: drawn($('countPage')), orders: drawn(host) };")
    check("the end of a seed count opens Orders, with the count closed", closed and closed["orders"] and not closed["count"], closed)

    # ── on a phone the order is a window over the page ──
    page.set_viewport_size({"width": 390, "height": 844}); page.wait_for_function("document.body.classList.contains('phone')"); settle(page, 4)
    js(page, "LRFSeeds.openOrder(); await frame(); return 1;")
    q = js(page, """const d = $('orderDlg'); if (!d) return null; const o = LRFSeeds.order(), s = o.sheet(), g = s.groups.find(x => x.key), undo = S.undo.length, n = lots().length, out = { rows: d.querySelectorAll('tr[data-line]').length, lines: s.lines };
      await click(d.querySelector(`[data-ordered="${CSS.escape(g.key)}"]`)); out.steps = S.undo.length - undo; out.on = lots().slice(n).every(x => x.status === 'ordered') && lots().length >= n + g.lines.length; out.left = o.sheet().lines === s.lines - g.lines.length; await back(undo); return out;""")
    page.keyboard.press("Escape"); settle(page)
    check("on a phone the order's window lists every line, orders a supplier in one step, and Escape closes it", q and q["rows"] == q["lines"] and q["steps"] == 1 and q["on"] and q["left"] and not js(page, "return !!$('orderDlg');"), q)
    check("at the end only that order is left in the plan", js(page, "await back(0); return A.contentKey();") == kept["key"])
    check("no error on the page", not errors, errors[:3])
finish()
