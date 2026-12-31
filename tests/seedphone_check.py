"""Seed on a phone (js/seedphone.js, js/seedorders.js; DESIGN.md, "Seed"), in a real browser, on the made-up farm in the week before its first
sowings, done as a grower does it by thumb: every variety by its first sowing, what can't wait and what can, the packets a line can be bought in, a
supplier marked as ordered, and what came. What an order and a delivery write is held by seed_orders_test.cjs, the same steps on a computer by
seedorders_check.py; here it is that a phone reaches them, says the same figures, and that nothing on it is too small, cut or off the side.
usage: python3 -I seedphone_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import more, seeds_on_phone
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
STOP = os.environ.get("STOP_AT_FAIL") == "1"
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
FAKE = "(() => { const R = Date, off = new R(2027, 1, 8, 12).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
PRE = ("const A = LRFApp, S = A.state, SL = LRFSeedLib, OR = LRFSeedOrders, num = LRFUI.num, $ = id => document.getElementById(id), host = $('sdPhone'), drawn = el => !!el && el.getClientRects().length > 0, money = t => Math.round(100 * Number((String(t).match(/\\$([\\d,.]+)/) || [0, '0'])[1].replace(/,/g, '')));"
       "const frame = () => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res))), all = (sel, on = host) => [...on.querySelectorAll(sel)], lots = () => A.inventoryNow().lots, lines = () => OR.sheet().groups.flatMap(g => g.lines), line = k => lines().find(l => l.key === k), required = () => SL.required(S.engine, { today: A.today(), inventory: A.inventoryNow() }).rows.filter(r => r.plantings > 0);"
       "const stock = k => { const [v, unit] = k.split('|'), s = A.stockNow()[`${v}|${SL.stockUnit(unit)}`] || {}; return [s.onHand || 0, s.onOrder || 0]; }, back = async n => { for (let i = 0; i < 9 && S.undo.length > n; i++) A.undo(); await frame(); }, at = () => host.dataset.at, more = async () => { for (const b of all('[data-hook=\"order-more\"]')) b.click(); await frame(); };")
# small: keys under 44 high; fine: letters under 13 px; off: what runs off the side; cut: words cut short that are no name
FRAME = """const seen = e => e.getClientRects().length > 0, box = e => e.getBoundingClientRect(), root = document.querySelector('dialog[open]') || host, el = [...root.querySelectorAll('*')].filter(seen);
  return { small: [...root.querySelectorAll('button, input, select, label.np-sp-opt')].filter(seen).filter(e => !e.closest('.np-find, .np-sp-opt, .np-sp-typed') && box(e).height < 43.5).map(e => e.outerHTML.slice(0, 120)),
    fine: el.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).map(e => e.outerHTML.slice(0, 90)).slice(0, 4),
    off: el.filter(e => box(e).width && (box(e).right > innerWidth + 1 || box(e).left < -1) && !e.closest('svg')).map(e => e.outerHTML.slice(0, 120)).slice(0, 4),
    cut: el.filter(e => /^(B|SMALL|SPAN|BUTTON|H2)$/.test(e.tagName) && getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent).slice(0, 6), side: document.documentElement.scrollWidth > innerWidth };"""
def js(page, body, arg=None):
    return page.evaluate("async (arg) => { %s %s }" % (PRE, body), arg)
def settle(page, frames=3):
    page.evaluate("(n) => new Promise(res => { const step = k => k <= 0 ? res() : requestAnimationFrame(() => step(k - 1)); step(n); })", frames)
def press(page, selector):
    """A thing a fault has taken away is not pressed: the named line after it fails, and the check goes on."""
    hit = page.locator(selector)
    if not hit.count(): return False
    hit.first.tap(); settle(page)
    return True
tab = lambda page, i: press(page, f"#sdPhone .np-tabs button >> nth={i}")
def right(page, at):
    f = js(page, FRAME)
    check(at + ": keys are 44 high or more, letters 13 px or more, no word is cut and nothing runs off the side", not any(f.values()), f)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, timezone_id="America/New_York")
    context.add_init_script(FAKE)
    page = context.new_page(); page.set_default_timeout(8000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=25000)
    if backup:
        page.set_input_files("#planFile", backup); page.click("dialog.dialog[open] .btn.primary"); page.wait_for_function("LRFApp.state.plan.plantings.length > 0")
    page.wait_for_function("!LRFApp.stockBlock()", timeout=25000)
    # a season half bought: some varieties have enough, some a part of it, and most have none
    js(page, """const share = [0.6, 0, 1.3, 2, 0.35, 1.1], L = required().filter(r => r.variety && r.unit === 'seeds' && r.short > 0).sort((a, b) => a.first - b.first).slice(0, 24);
      A.editStock('A season half bought, for the check', (lib, ctx) => L.reduce((x, r, i) => (share[i % 6] ? SL.addLot(x, { key: 'v:' + r.variety.id, unit: 'seeds', quantity: Math.ceil(r.short * share[i % 6]), status: 'usable', year: 2027 }, ctx) : x), lib)); return 1;""")
    settle(page)

    # ── every variety, by its first sowing ──
    seeds_on_phone(page); settle(page)
    o = js(page, "return { view: S.view, at: at(), phone: document.body.classList.contains('phone'), wide: drawn($('sdWrap')), rows: all('[data-hook=\"seed-phone-row\"]').length };")
    check("Seed opens from More as a page of the phone, on its varieties", o["view"] == "seeds" and o["at"] == "list" and o["phone"] and not o["wide"] and o["rows"] > 0, o)
    right(page, "the varieties")
    page.screenshot(path=str(shots / "varieties.png"))
    for _ in range(12):
        n = page.locator('[data-hook="seed-phone-row"]').count()
        js(page, "const b = host.querySelector('.np-sp-body'); b.scrollTop = b.scrollHeight; await frame(); await frame(); return 1;")
        if page.locator('[data-hook="seed-phone-row"]').count() == n: break
    v = js(page, """const need = required().filter(r => r.toSow > 0), rows = new Map(all('[data-hook="seed-phone-row"]').map(r => [r.dataset.line, r])), of = r => rows.get(r.variety ? `v:${r.variety.id}` : r.key) || rows.get(r.key), days = [...rows.values()].map(r => (r.querySelector('.np-sp-say small') || {}).textContent).filter(Boolean).map(t => +new Date(`${t} 2027`)).filter(d => !isNaN(d));
      const seen = need.filter(r => r.variety && ['seeds', 'g'].includes(r.unit)); return { of: seen.length, missing: seen.filter(r => !of(r)).map(r => r.variety.name), wrong: seen.filter(r => r.short > 0 && of(r) && !of(r).textContent.includes(`${num(r.short, r.unit === 'g' ? 1 : 0)}${r.unit === 'g' ? ' g' : ''} short`)).map(r => [r.variety.name, r.short, of(r).textContent]).slice(0, 4), order: days.every((d, i) => !i || d >= days[i - 1]) };""")
    check("scrolled to its end it has every variety still to be sown, the first sowing first, each short by what the plan says", v["of"] > 20 and not v["missing"] and not v["wrong"] and v["order"], v)
    first = js(page, "const l = lines().filter(x => x.unit === 'seeds' && x.short > 0 && x.cost != null && x.cover.how === 'sizes').sort((a, b) => a.row.first - b.row.first)[0]; return { key: l.key, id: l.variety.id, name: l.variety.name, short: l.short };")
    page.fill("#spSearch", first["name"][:6]); settle(page)
    f = js(page, "return { rows: all('[data-hook=\"seed-phone-row\"]').map(r => r.textContent), focus: document.activeElement.id };")
    check("the list is what is typed in Find a variety, and the keyboard stays up", 0 < len(f["rows"]) < v["of"] and all(first["name"][:6].lower() in r.lower() for r in f["rows"]) and f["focus"] == "spSearch", f)

    # ── one variety ──
    press(page, f'[data-hook="seed-phone-row"][data-line^="v:{first["id"]}"]')
    c = js(page, "return { at: at(), head: host.querySelector('.np-top').textContent, says: host.querySelector('[data-hook=\"seed-card-answer\"]').textContent };")
    check("a variety opens as a page of its own, and says first how much is short", c["at"] == "one" and first["name"] in c["head"] and f'{first["short"]:,}' in c["says"] and "short" in c["says"], [first, c])
    right(page, "a variety")
    press(page, '#sdPhone [data-hook="seeds-add-lot"]'); right(page, "entering a packet")
    page.screenshot(path=str(shots / "packet.png"))
    press(page, '#sdPhone [data-hook="seed-card-order"]')
    c = js(page, "const l = host.querySelector(`[data-line=\"${CSS.escape(arg)}\"]`), r = l && l.getBoundingClientRect(), b = host.querySelector('.np-sp-body').getBoundingClientRect(); return { at: at(), seen: !!r && r.top >= b.top - 1 && r.bottom <= b.bottom + 1 };", first["key"])
    check("its key to the order opens To order with its line in sight", c["at"] == "order" and c["seen"], c)
    page.evaluate("LRFSeeds.select(null)"); settle(page)
    press(page, '#pageDrawer [data-page="week"]'); up = js(page, "return A.state.view;"); press(page, '#pageDrawer [data-page="seeds"]')
    check("the Nursery's week is one press from Seeds, and Seeds one press from there", up == "trays" and js(page, "return at();") == "list", up)

    # ── what to order ──
    tab(page, 1); right(page, "to order")
    page.screenshot(path=str(shots / "to-order.png"))
    late = js(page, """await more(); const soon = +LRFEngine.addDays(LRFEngine.s2d(A.today()), 14), groups = all('[data-supplier]'), sheet = OR.sheet(), out = { of: sheet.lines, rows: all('[data-hook="order-pack"]').length, missing: lines().filter(l => !host.querySelector(`[data-line="${CSS.escape(l.key)}"]`)).length, wrong: [], hot: 0 };
      for (const l of lines().filter(x => ['seeds', 'g'].includes(x.unit))) { const el = host.querySelector(`[data-line="${CSS.escape(l.key)}"]`); let head = el.previousElementSibling; while (head && !head.matches('.np-sp-part')) head = head.previousElementSibling;
        // the day it is short for: what is there goes to the first sowings
        let left = stock(l.key)[0] + stock(l.key)[1], day = null; for (const x of l.row.days || []) { left -= x.amount; if (left < -0.01) { day = x.date; break; } }
        const now = !!el.querySelector('.np-sp-hot'), part = head && head.querySelector('b').textContent; if (now) out.hot++; if (now !== (part === 'Order now') || +l.row.first > soon && now) out.wrong.push([l.variety.name, part, now, String(l.row.first)]); }
      return { ...out, wrong: out.wrong.slice(0, 5), total: money(host.querySelector('.np-sp-tools b').textContent), cost: Math.round(100 * sheet.cost) };""")
    check("every line that is short stands under its supplier, and the total is what they come to", late["rows"] == late["of"] > 0 and not late["missing"] and late["total"] == late["cost"] > 0, late)
    check("what is short for a sowing within two weeks stands under Order now, and nothing sown later does", late["hot"] > 0 and not late["wrong"], late)

    # ── the packets one line can be bought in ──
    pick = f'[data-hook="order-pack"][data-line="{first["key"]}"]'
    press(page, pick); right(page, "the packets of a line")
    page.screenshot(path=str(shots / "packets.png"))
    s = js(page, "const d = document.querySelector('[data-hook=\"order-packs\"]'), l = line(arg); return { opts: [...d.querySelectorAll('input[type=radio]')].map(x => x.value), on: d.querySelector(':checked').value, cost: l.cost, buy: l.buy, sizes: SL.packSizes ? 1 : 0 };", first["key"])
    page.keyboard.press("Escape"); settle(page)
    shut = js(page, "return { gone: !document.querySelector('[data-hook=\"order-packs\"]'), same: line(arg.key).buy === arg.buy, focus: document.activeElement.dataset.key };", {**first, "buy": s["buy"]})
    check("a line opens the packets it is sold in with the least cost chosen, and Escape leaves it as it was, the focus on its line", len(s["opts"]) >= 3 and s["on"] == "least" and s["opts"][-1] == "amount" and shut["gone"] and shut["same"] and shut["focus"] == f'pack|{first["key"]}', [s, shut])
    other = s["opts"][-2]
    press(page, pick); press(page, f'.np-sp-packs label:has(input[value="{other}"])'); press(page, '[data-hook="order-pack-keep"]')
    k = js(page, "const l = line(arg.key), el = host.querySelector(`[data-line=\"${CSS.escape(arg.key)}\"]`); return { size: l.cover.items[0].pack.seeds, covers: l.buy >= l.short, reads: el.querySelector('.np-sp-buy').textContent, cost: Math.round(100 * l.cost), total: money(host.querySelector('.np-sp-tools b').textContent), all: Math.round(100 * OR.sheet().cost) };", first)
    check("another size is kept: the line, its price and the total are that packet's", str(k["size"]) == other and k["covers"] and f'{k["size"]:,}' in k["reads"] and f'{k["cost"] / 100:,.2f}' in k["reads"] and k["total"] == k["all"], k)
    press(page, pick); press(page, '.np-sp-packs label:has(input[value="amount"])')
    typed = page.locator(".np-sp-typed input"); typed.fill("9,999"); right(page, "an amount typed"); typed.press("Enter"); settle(page)
    a = js(page, "const l = line(arg); return { gone: !document.querySelector('[data-hook=\"order-packs\"]'), amount: l.amount, buy: l.buy };", first["key"])
    check("an amount typed is what is bought for", a["gone"] and a["amount"] == 9999 <= a["buy"], a)

    # ── one that is not short, put on and taken off ──
    press(page, '#sdPhone [data-hook="order-add"]')
    spare = js(page, "const short = new Set(lines().map(l => l.variety.id)); return ([...document.querySelector('#sdPhone [data-key=\"add-variety\"]').options].slice(1).find(o => !short.has(o.value)) || {}).value;")
    page.select_option('#sdPhone [data-key="add-variety"]', spare); page.fill('#sdPhone [data-key="add-amount"]', "25"); right(page, "adding one"); press(page, '#sdPhone [data-hook="order-add-save"]')
    key = js(page, "await more(); return (lines().find(l => l.variety.id === arg) || {}).key;", spare)
    press(page, f'[data-hook="order-pack"][data-line="{key}"]'); press(page, '[data-hook="order-pack-off"]')
    check("a variety that is not short can be put on the order, and taken off it again", key and not js(page, "return line(arg);", key), [spare, key])

    # ── a supplier marked as ordered, and what comes ──
    g = js(page, "const g = OR.sheet().groups.find(x => x.key && x.lines.some(l => l.key === arg)); return { key: g.key, lines: g.lines.map(l => [l.key, l.buy, ...stock(l.key)]), undo: S.undo.length, ids: lots().map(x => x.id), plan: A.contentKey() };", first["key"])
    press(page, f'#sdPhone [data-supplier="{g["key"]}"] [data-hook="order-mark"]')
    d = js(page, "return { steps: S.undo.length - arg.undo, gone: !host.querySelector(`[data-supplier=\"${CSS.escape(arg.key)}\"]`), wrong: arg.lines.filter(([k, buy, hand, on]) => Math.abs(stock(k)[1] - on - buy) > 0.11 || stock(k)[0] !== hand).length, ids: lots().filter(x => !arg.ids.includes(x.id)).map(x => x.id) };", g)
    check("Mark as ordered puts a supplier's lines on the way in one step, in the packets that were kept", d["steps"] == 1 and d["gone"] and not d["wrong"] and len(d["ids"]) >= len(g["lines"]), d)
    tab(page, 2); right(page, "on the way")
    page.screenshot(path=str(shots / "on-the-way.png"))
    w = js(page, "const id = arg.find(x => SL.packetsApart(lots().find(l => l.id === x)) > 1), one = arg.find(x => !(SL.packetsApart(lots().find(l => l.id === x)) > 1)), k = i => { const l = lots().find(x => x.id === i); return `${l.key}|${l.unit}`; }; return { listed: arg.every(x => host.querySelector(`[data-lot=\"${CSS.escape(x)}\"]`)), id, one, of: id && SL.packetsApart(lots().find(l => l.id === id)), packet: id && lots().find(l => l.id === id).packSize, q: lots().find(l => l.id === one).quantity, k: id && k(id), k1: k(one), was: id && stock(k(id)), was1: stock(k(one)) };", d["ids"])
    check("On the way has every packet of it", w["listed"], w)
    came = f'#sdPhone [data-lot="{w["one"]}"] [data-hook="order-came"]'
    press(page, came); t1 = js(page, "return stock(arg);", w["k1"]); press(page, came); t2 = js(page, "return stock(arg);", w["k1"])
    check("a line pressed when it comes is on hand, and pressed again is back on the way", t1 == [w["was1"][0] + w["q"], w["was1"][1] - w["q"]] and t2 == w["was1"], [w, t1, t2])
    page.select_option(f'#sdPhone [data-lot="{w["id"]}"] [data-hook="order-part"]', "1"); settle(page)
    part = js(page, "return stock(arg);", w["k"])
    check("one packet of several came, chosen on its line, and the rest still waits", w["of"] > 1 and part == [w["was"][0] + w["packet"], w["was"][1] - w["packet"]], [w, part])
    press(page, f'#sdPhone [data-order]:has([data-lot="{w["one"]}"]) [data-hook="order-all-came"]')
    left = js(page, "return arg.filter(id => lots().find(l => l.id === id).status === 'ordered').length;", d["ids"])
    check("All of it came leaves nothing of the order waiting", left == 0, left)
    check("undone step by step the plan is what it was", js(page, "await back(arg.undo); return A.contentKey();", g) == g["plan"])

    # ── the doors from other pages ──
    page.click('#phoneBar [data-place="today"]'); settle(page)
    line = page.locator('[data-hook="farm-line"][data-card="seed"]')
    if line.count(): line.first.tap(); settle(page)
    from_today = js(page, "return { view: S.view, at: at(), phone: document.body.classList.contains('phone') };")
    page.click('#phoneBar [data-place="today"]'); settle(page); page.evaluate("LRFSeeds.openOrder()"); settle(page)
    order = js(page, "return { view: S.view, at: at() };")
    page.click('#phoneBar [data-place="today"]'); settle(page); seeds_on_phone(page); settle(page)
    check("a variety short on Today opens as its page here, the order opens on To order, and Seed from More on its varieties", from_today == {"view": "seeds", "at": "one", "phone": True} and order == {"view": "seeds", "at": "order"} and js(page, "return at();") == "list", [from_today, order])

    # ── to the full planner and back, with Seed on the screen ──
    tab(page, 1); more(page, "full-planner"); settle(page)
    wide = js(page, "return { view: S.view, phone: drawn(host), orders: drawn($('sdOrders')) && $('sdOrders').querySelectorAll('.np-so-r').length };")
    check("the full planner opens on Seed as a computer has it, on the same orders", wide["view"] == "seeds" and not wide["phone"] and wide["orders"] > 0, wide)
    g = js(page, "const g = OR.sheet().groups.find(x => x.key); return { key: g.key, lines: g.lines.map(l => [l.key, l.buy, ...stock(l.key)]), undo: S.undo.length };")
    page.evaluate("(k) => { const b = document.querySelector(`#sdOrders [data-supplier=\"${CSS.escape(k)}\"] [data-hook=\"order-mark\"]`); if (b) b.click(); else LRFSeeds.page.markOrdered(LRFSeedOrders.sheet().groups.find(x => x.key === k)); }", g["key"]); settle(page)
    page.click("#phoneBack"); settle(page)
    press(page, f'#sdPhone [data-supplier="{g["key"]}"] [data-hook="order-mark"]')
    twice = js(page, "return { view: S.view, at: at(), steps: S.undo.length - arg.undo, wrong: arg.lines.filter(([k, buy, hand, on]) => Math.abs(stock(k)[1] - on - buy) > 0.11).length };", g)
    check("what was ordered there is not offered again on the phone", twice["view"] == "seeds" and twice["at"] == "order" and twice["steps"] == 1 and not twice["wrong"], twice)
    js(page, "await back(arg); return 1;", g["undo"])

    # ── what is open and is gone, and what was chosen and not ordered ──
    js(page, """const v = { ...S.plan.varieties.find(x => x.id === arg), id: 'v_for_the_check', name: 'One for the check' }; A.commit('A variety for the check', [{ kind: 'variety', before: null, after: v }], { unchecked: true }); LRFSeeds.select({ type: 'variety', id: v.id }); await frame(); return 1;""", first["id"])
    one = js(page, "return { at: at(), head: host.querySelector('.np-top').textContent };")
    js(page, "A.undo(); await frame(); await frame(); return 1;")
    gone = js(page, "return { at: at(), rows: all('[data-hook=\"seed-phone-row\"]').length };")
    check("a variety taken back while its page is open leads to the list", one["at"] == "one" and "One for the check" in one["head"] and gone["at"] == "list" and gone["rows"] > 0, [one, gone, errors[:1]])
    more(page, "full-planner"); settle(page); page.evaluate("(id) => LRFSeeds.select({ type: 'variety', id })", first["id"]); settle(page); page.click("#phoneBack"); settle(page); more(page, "full-planner"); settle(page)
    press(page, '#sdPanel [data-hook="seed-card-more"]')
    check("a variety's card in the full planner still answers after the phone's page has shown it", js(page, "return drawn($('sdPanel').querySelector('[data-hook=\"seed-card-menu\"]'));"))
    page.click("#phoneBack"); settle(page); page.evaluate("LRFSeeds.select(null)"); settle(page)
    more(page, "full-planner"); settle(page); page.evaluate("LRFSeeds.select({ type: 'unlisted' })"); settle(page); page.click("#phoneBack"); settle(page)
    check("lots to put right, which a phone has no page for, leave the list there", js(page, "return at() === 'list' && all('[data-hook=\"seed-phone-row\"]').length > 0;"), errors[:1])
    tab(page, 1); js(page, "await more(); return 1;"); press(page, pick); press(page, '.np-sp-packs label:has(input[value="amount"])'); typed = page.locator(".np-sp-typed input")
    if typed.count(): typed.fill("9,999"); typed.press("Enter"); settle(page)
    tab(page, 0); tab(page, 1); kept = js(page, "return (line(arg) || {}).amount;", first["key"]); tab(page, 0)
    page.click('#phoneBar [data-place="today"]'); settle(page); seeds_on_phone(page); settle(page)
    check("an amount chosen stays while the grower looks at another tab, and is forgotten on leaving Seed", kept == 9999 and js(page, "return (line(arg) || {}).amount !== 9999;", first["key"]), kept)

    # ── on the narrowest phone, and with long names ──
    page.set_viewport_size({"width": 320, "height": 640}); settle(page)
    js(page, "S.plan.varieties.forEach((v, i) => { if (i % 3 === 0) v.name = 'Benary’s Giant Salmon Rose'; }); LRFSeeds.page.redraw(); await frame(); return 1;")
    for i, name in enumerate(("the varieties", "to order")):
        tab(page, i); right(page, f"320 wide, {name}")
    press(page, '#sdPhone [data-hook="order-pack"]'); right(page, "320 wide, the packets of a line")
    page.screenshot(path=str(shots / "narrow.png"))
    check("no error on the page", not errors, errors[:3])
finish()
