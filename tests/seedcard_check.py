"""A variety's card on Seeds (js/seedcard.js; DESIGN.md rule 2), in a real browser, on the made-up farm, done as a grower does it.

He opens a variety to ask: is it covered for the season, and if not, what do I buy? The card answers at its top (figures for each
thing bought, a meter, one tinted answer with its one button), then three rows that open in place: Seed lots (Add a lot), Sowings
and plugs (a row a day, a Seed | Plugs switch that sets every planting of the day in one step with one Undo), Details (Edit, Save).

The figure line: on every variety of the farm the card's days add up to the Seeds row's "to sow", and their shortfalls to its
short, unit by unit, and its figures are the row's own. The card stands under 760 px tall with its rows closed at 1280 and 1707.
Every subject is found on the plan the page was given: nothing here names a crop, a variety, a bed or a number of any plan.
usage: python3 -I seedcard_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1707, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import full_planner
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
# the page's clock: November 19 of the year before the plan's, the ordering season
FAKE = "(() => { const R = Date, off = new R(2026, 10, 19, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, SL = LRFSeedLib, UI = LRFUI, $ = id => document.getElementById(id), eng = S.engine;"
       "const hook = n => document.querySelector('[data-hook=\"' + n + '\"]'), hooks = n => [...document.querySelectorAll('[data-hook=\"' + n + '\"]')];"
       "const drawn = el => !!el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none';"
       "const card = () => hook('seed-card'), row = n => hooks('seed-card-row').find(r => r.dataset.row === n) || null;"
       "const figs = () => Object.fromEntries(hooks('seed-card-fig').map((f, i) => [f.dataset.fig + (hooks('seed-card-fig').slice(0, i).some(g => g.dataset.fig === f.dataset.fig) ? '2' : ''), f.querySelector('b').textContent]));"
       # the Seeds list's own rows for each variety, as the page puts them together (js/seeds.js model()): to sow, on hand, on order, short
       "const rowsOf = () => { const stock = A.stockNow(), by = {}; for (const r of SL.required(S.engine, { today: A.today() }).rows) { if (!r.variety) continue; const s = stock['v:' + r.variety.id + '|' + SL.stockUnit(r.unit)] || { onHand: 0, onOrder: 0 };"
       "  (by[r.variety.id] = by[r.variety.id] || []).push({ unit: r.unit, toSow: r.toSow, onHand: s.onHand, onOrder: s.onOrder, items: r.items.length, short: Math.max(0, r.unit === 'g' ? Math.round((r.toSow - s.onHand - s.onOrder) * 10) / 10 : Math.ceil(r.toSow - s.onHand - s.onOrder)), cover: r.toSow > s.onHand + s.onOrder ? A.coverFor(Math.max(0, Math.ceil(r.toSow - s.onHand - s.onOrder)), r.unit, r.variety) : null }); } return by; };"
       "const frame = () => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));")
def js(page, body, arg=None):
    return page.evaluate("async (arg) => { %s %s }" % (PRE, body), arg)
def settle(page, frames=2):
    page.evaluate(
        "(n) => new Promise(res => { const step = k => k <= 0 ? res() : requestAnimationFrame(() => step(k - 1)); step(n); })",
        frames,
    )
def wait_until(page, body, arg=None, timeout=3000):
    try:
        page.wait_for_function("(arg) => { %s return Boolean(%s); }" % (PRE, body), arg=arg, timeout=timeout)
        return True
    except Exception:
        return False
def press(page, selector):
    """A thing a fault has taken away is not pressed: the named line after it fails, and the check goes on."""
    hit = page.locator(selector)
    if not hit.count() or not hit.first.is_visible():
        return False
    hit.first.click()   # a busy machine draws the card late: a press waits for it to stand still
    settle(page)
    return True
def open_variety(page, vid):
    js(page, "A.setView('seeds'); LRFSeeds.select({ type: 'variety', id: arg }); await frame(); await frame(); return null;", vid)
def toggle(page, name, to=None):
    """Open or close a row of the card; with `to`, only if it is not so already (the rows open are kept by the browser)."""
    if to is None or is_open(page, name) != to:
        press(page, f'[data-hook="seed-card-row"][data-row="{name}"] [data-hook="seed-card-row-head"]')
def is_open(page, name):
    return js(page, "const r = row(arg); return !!r && r.querySelector('[data-hook=\"seed-card-row-head\"]').getAttribute('aria-expanded') === 'true';", name)

def run(pw):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 948}); ctx.add_init_script(FAKE); page = ctx.new_page()
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup)
        wait_until(page, "!!document.querySelector('dialog[open] .btn.primary') || (S.plan.plantings.length > 600 && !A.isSample())", timeout=60000)
        if page.locator("dialog[open] .btn.primary").count():
            page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample() && (LRFApp.storage() === 'memory' || (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved')", timeout=60000)
    settle(page)

    # ── the subjects, by the planner's own figures ──
    pick = js(page, """A.setView('seeds'); await A.loadInventory(); await frame(); const by = rowsOf(), out = {}, rs_ok = rs => rs.every(r => r.unit === 'seeds' || !(r.toSow > 0)); let most = 0;
      for (const [id, rs] of Object.entries(by)) {
        const s = rs.find(r => r.unit === 'seeds'), p = rs.find(r => r.unit === 'plants');
        if (s && s.short > 0 && s.cover && s.cover.how === 'sizes' && s.items > most) { most = s.items; out.short = id; }
        if (s && p && s.toSow > 0 && p.toSow > 0 && !out.plugs) out.plugs = id;
        if (s && s.toSow > 0 && s.onOrder > 0 && s.short === 0 && rs.every(r => r.short === 0) && !out.ordered) out.ordered = id;
      }
      // a plan with no seed on order (the backup file carries no seed lots) is given an order, by the page's own step, of enough of one variety's seed
      if (!out.ordered) { const [id, s] = Object.entries(by).map(([id, rs]) => [id, rs.find(r => r.unit === 'seeds')]).find(([id, s]) => s && s.toSow > 0 && !s.onHand && !s.onOrder && rs_ok(by[id])) || [];
        if (id && A.editStock('An order to cover it', (lib, ctx) => SL.addLot(lib, { key: 'v:' + id, unit: 'seeds', quantity: Math.ceil(s.toSow) + 65, status: 'ordered', year: 2027 }, ctx))) out.ordered = id; }
      const none = S.plan.varieties.find(v => v.active !== false && !v.deleted && !S.plan.plantings.some(p => p.varietyId === v.id));
      out.none = none ? none.id : null; await frame(); out.plan = A.contentKey(); return out;""")
    check("the farm has a variety short of seed with many plantings, one with seed and plugs, one covered with seed on order and one with no plantings", all(pick.get(k) for k in ("short", "plugs", "ordered", "none")), pick)
    if not all(pick.get(k) for k in ("short", "plugs", "ordered", "none")): finish()

    # ── the figure line: on every variety, the card's days add up to the Seeds row, unit by unit, and its figures are the row's ──
    sums = js(page, """A.setView('seeds'); await frame(); const by = rowsOf(), bad = []; let n = 0, days = 0;
      for (const v of S.plan.varieties.filter(v => v.active !== false && !v.deleted)) {
        LRFSeeds.select({ type: 'variety', id: v.id }); await frame();
        const r = row('days'); if (r && r.querySelector('[data-hook="seed-card-row-head"]').getAttribute('aria-expanded') !== 'true') { r.querySelector('[data-hook="seed-card-row-head"]').click(); await frame(); }
        const all = hook('seed-days-all'); if (all && /^All/.test(all.textContent)) { all.click(); await frame(); }
        const need = {}, short = {}, add = (into, text) => { for (const part of (text || '').split(' ').filter(Boolean)) { const [u, x] = part.split('='); into[u] = (into[u] || 0) + Number(x); } };
        for (const d of hooks('seed-day')) { add(need, d.dataset.need); add(short, d.dataset.short); days++; }
        const f = figs();
        for (const want of by[v.id] || []) {
          if (!(want.toSow > 0)) continue; n++;
          const q = x => (want.unit === 'g' ? Math.round(x * 10) / 10 : Math.round(x * 1000) / 1000), got = q(need[want.unit] || 0), gotShort = want.unit === 'g' ? q(short[want.unit] || 0) : Math.ceil(q(short[want.unit] || 0));
          const fig = want.unit === 'seeds' ? f.needed : want.unit === 'plants' ? (by[v.id].some(x => x.unit === 'seeds' && x.toSow > 0) ? f.needed2 : f.needed) : null;
          const figOk = fig == null || fig === UI.num(want.toSow);
          if (got !== q(want.toSow) || gotShort !== want.short || !figOk) bad.push({ v: v.id, unit: want.unit, toSow: want.toSow, days: got, short: want.short, dayShort: gotShort, fig });
        }
      }
      const back = row('days'); if (back && back.querySelector('[data-hook="seed-card-row-head"]').getAttribute('aria-expanded') === 'true') { back.querySelector('[data-hook="seed-card-row-head"]').click(); await frame(); }
      LRFSeeds.select(null); await frame(); return { n, days, bad: bad.slice(0, 6), bads: bad.length };""")
    check("on every variety the card's days add up to the Seeds row's to sow, and their shortfalls to its short, unit by unit; its needed is the row's", sums["n"] > 80 and sums["days"] > sums["n"] and sums["bads"] == 0, sums)

    # ── a variety short of seed, with many plantings: the head, the figures, the answer ──
    open_variety(page, pick["short"])
    head = js(page, """const c = card(), v = eng.variety(arg.short), rs = rowsOf()[arg.short], s = rs.find(r => r.unit === 'seeds'), a = hook('seed-card-answer'), f = figs();
      const name = hook('seed-card-name'), page_ = hook('seed-card-page'), m = hook('seed-card-meter');
      return { card: drawn(c), radius: getComputedStyle(c).borderTopLeftRadius, border: getComputedStyle(c).borderTopWidth, name: name ? name.textContent : '', size: name ? getComputedStyle(name).fontSize : '', link: page_ ? { href: page_.href, under: getComputedStyle(page_).textDecorationLine } : null, url: v.url || '',
        plantings: f.plantings, needed: f.needed, onhand: f.onhand, want: { plantings: UI.num(S.plan.plantings.filter(p => p.varietyId === arg.short).length), needed: UI.num(s.toSow), onhand: UI.num(s.onHand) },
        figSize: c.querySelector('[data-hook="seed-card-fig"] b') ? getComputedStyle(c.querySelector('[data-hook="seed-card-fig"] b')).fontSize : '', meter: drawn(m) ? { hand: m.dataset.hand, order: m.dataset.order } : null,
        meterWant: { hand: (Math.round(Math.min(1, s.onHand / s.toSow) * 1000) / 10) + '%' },
        state: a ? a.dataset.state : '', lead: (hook('seed-card-lead') || {}).textContent || '', why: hooks('seed-card-why').map(x => x.textContent), cover: s.cover ? { text: s.cover.text, cost: s.cover.cost != null ? SL.money(s.cover.cost) : null } : null, short: UI.num(s.short),
        order: drawn(hook('seed-card-order')), tinted: [...c.querySelectorAll('*')].filter(el => { const b = getComputedStyle(el).backgroundColor; return el.closest('[data-hook="seed-card"]') === c && b !== 'rgba(0, 0, 0, 0)' && b !== getComputedStyle(c).backgroundColor && !el.matches('button, button *, input, .sc-meter, .sc-meter *, .thumb, .thumb *, img'); }).map(el => el.dataset.hook || el.className) };""", pick)
    check("the card is the one card: corner 20, no border; its name at 24, the supplier a link to the variety's page, underlined", head["card"] and head["radius"] == "20px" and head["border"] == "0px" and head["size"] == "24px" and (not head["url"] or (head["link"] and head["link"]["href"] == head["url"] and "underline" in head["link"]["under"])), head)
    check("its figures are the Seeds row's: plantings, seeds needed, seeds on hand, each at 24", head["plantings"] == head["want"]["plantings"] and head["needed"] == head["want"]["needed"] and head["onhand"] == head["want"]["onhand"] and head["figSize"] == "24px", head)
    check("a meter under the figures shows what is on hand of what is needed", head["meter"] and head["meter"]["hand"] == head["meterWant"]["hand"], [head["meter"], head["meterWant"]])
    check("short: the answer reads Buy and the order sheet's own cover, over the shortfall and its cost, with Order sheet as its one button", head["state"] == "short" and head["lead"] == "Buy " + head["cover"]["text"] and head["why"] and head["why"][0].startswith(head["short"] + " short") and (head["cover"]["cost"] is None or head["cover"]["cost"] in head["why"][0]) and head["order"], head)
    check("the answer is the card's one tinted block", head["tinted"] == ["seed-card-answer"], head["tinted"])
    press(page, '[data-hook="seed-card-order"]')
    sheet = js(page, "const d = $('orderDlg'); return !!d && d.open;")
    check("Order sheet opens the order sheet", sheet)
    page.keyboard.press("Escape")
    settle(page)
    closed = js(page, "return hooks('seed-card-row').map(r => ({ row: r.dataset.row, figs: (r.querySelector('[data-hook=\"seed-card-row-figs\"]') || {}).textContent || '', open: r.querySelector('[data-hook=\"seed-card-row-head\"]').getAttribute('aria-expanded') }));")
    check("closed, Seed lots, Sowings and plugs and Details each show their figures", [r["row"] for r in closed] == ["lots", "days", "details"] and all(r["figs"] and r["open"] == "false" for r in closed), closed)
    page.screenshot(path=str(shots / "short.png"))

    # ── the card's height, with its rows closed, at 1280 and 1707, on the four kinds of variety ──
    tall = {}
    for w in (1280, 1707):
        page.set_viewport_size({"width": w, "height": 948})
        settle(page)
        for k in ("short", "plugs", "ordered", "none"):
            open_variety(page, pick[k])
            tall[f"{k}@{w}"] = js(page, "const c = card(); return c ? Math.round(c.getBoundingClientRect().height) : 9999;")
    page.set_viewport_size({"width": WIDTH, "height": 948})
    settle(page)
    check("with its rows closed the card stands under 760 px at 1280 and 1707, short, with plugs, covered on order, with no plantings", all(h < 760 for h in tall.values()), tall)

    # ── Sowings and plugs: a row a day, in order, the next three, All N days ──
    open_variety(page, pick["short"]); toggle(page, "days", True)
    d = js(page, """const ds = hooks('seed-day'), keys = ds.map(x => x.dataset.day), all = hook('seed-days-all');
      return { shown: ds.length, keys, sorted: keys.every((k, i) => i === 0 || keys[i - 1] <= k || k === 'undated'), all: all ? all.textContent : '', sw: ds.map(x => !!x.querySelector('[data-hook="day-from"]')),
        line: ds[0] ? ds[0].querySelector('[data-hook="seed-day-open"] b').textContent : '', word: ds[0] ? (ds[0].querySelector('[data-hook="seed-day-word"]') || {}).textContent : '', figs: (row('days').querySelector('[data-hook="seed-card-row-figs"]') || {}).textContent };""")
    n_days = int(re.search(r"(\d+) days?", d["figs"]).group(1)) if re.search(r"(\d+) days?", d["figs"] or "") else 0
    check("open, the next three days still to do stand in the order they are needed, each with its switch, the first reading its day and sow", d["shown"] == min(3, n_days) and d["sorted"] and all(d["sw"]) and re.match(r"^\w{3} \d+ · (sow|plant out)$", d["line"] or ""), d)
    check("the row closed reads its days, the next, and from when it is short", re.match(r"^\d+ days? · next \w{3} \d+ · short from \w{3} \d+$", d["figs"] or "") is not None, d["figs"])
    press(page, '[data-hook="seed-days-all"]')
    alln = js(page, "return hooks('seed-day').length;")
    check("All N days shows them all", d["all"] == f"All {n_days} days" and alln == n_days, [d["all"], alln, n_days])

    # ── Plugs on a seed day: every planting of that day bought in, one step, the card counts plugs; one Undo gives it back ──
    before = js(page, "return { plan: JSON.stringify(S.plan.plantings), key: A.contentKey(), undo: S.undo.length };")
    # the day sown from seed with the most plantings: the switch has to set each of them
    target_day = js(page, "const s = hooks('day-from').filter(x => x.dataset.from === 'seed').sort((a, b) => b.dataset.plantings.split(' ').length - a.dataset.plantings.split(' ').length)[0]; return s ? { day: s.closest('[data-hook=\"seed-day\"]').dataset.day, ids: s.dataset.plantings.split(' ') } : null;")
    check("a day of the short variety, with more than one planting, is sown from seed, with its switch at Seed", target_day and len(target_day["ids"]) > 1, target_day)
    if target_day:
        js(page, "const s = hooks('day-from').find(x => x.closest('[data-hook=\"seed-day\"]').dataset.day === arg); const b = s && s.querySelector('button[data-to=\"plant\"]'); if (b) b.click(); return null;", target_day["day"])
        settle(page)
        after = js(page, """const ps = arg.ids.map(id => S.engine.planting(id)); return { bought: ps.every(p => S.engine.boughtInOf(p)), own: ps.map(p => p.startedFrom || ''), undo: S.undo.length, plugs: figs().needed2 || '', want: (rowsOf()[arg.v] || []).find(r => r.unit === 'plants'),
          toast: ($('toast') || {}).textContent || '' };""", {**target_day, "v": pick["short"]})
        check("Plugs on a seed day sets every planting of that day bought in, in one step, writing each planting's own word", after["bought"] and after["undo"] == before["undo"] + 1 and all(o == "plant" for o in after["own"]), after)
        check("the card then counts plugs: a second line of plugs needed, the row's own", after["want"] and after["plugs"] == js(page, "return UI.num(arg);", after["want"]["toSow"]), after)
        check("the answer says it where it happened, with Undo", "bought in" in after["toast"] and "Undo" in after["toast"], after["toast"])
        page.screenshot(path=str(shots / "plugs-pressed.png"))
        js(page, "A.undo(); return null;")
        settle(page)
        back = js(page, "return { plan: JSON.stringify(S.plan.plantings), key: A.contentKey(), undo: S.undo.length };")
        check("one Undo gives the plan back exactly (its records compared)", back["plan"] == before["plan"] and back["key"] == before["key"] and back["undo"] == before["undo"])
    else:
        for n in ("Plugs on a seed day sets every planting of that day bought in, in one step, writing each planting's own word", "the card then counts plugs: a second line of plugs needed, the row's own", "the answer says it where it happened, with Undo", "one Undo gives the plan back exactly (its records compared)"): check(n, False)
    check("the rows that are open are kept by this browser, not in the plan", js(page, "return !!localStorage.getItem('lrf.seedCardRows') && A.contentKey() === arg;", pick["plan"]))

    # ── one planting of a several-planting day, by its own switch: it alone is bought in (the only control that sets one planting) ──
    if target_day:
        js(page, "const d = hooks('seed-day').find(x => x.dataset.day === arg), b = d && d.querySelector('[data-hook=\"seed-day-open\"]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); return null;", target_day["day"])
        settle(page)
        one, others = target_day["ids"][0], target_day["ids"][1:]
        was = js(page, "return arg.map(id => JSON.stringify(S.engine.planting(id)));", others)
        js(page, "const s = hooks('planting-from').find(x => x.dataset.planting === arg); const b = s && s.querySelector('button[data-to=\"plant\"]'); if (b) b.click(); return null;", one)
        settle(page)
        o = js(page, "return { bought: S.engine.boughtInOf(S.engine.planting(arg.one)), others: arg.others.map(id => JSON.stringify(S.engine.planting(id))), undo: S.undo.length, day: (hooks('day-from').find(x => x.dataset.day === arg.day) || { dataset: {} }).dataset.from };", {"one": one, "others": others, "day": target_day["day"]})
        check("Plugs on one planting of a day with several sets that planting alone bought in, in one step; the others are as they were", o["bought"] and o["others"] == was and o["undo"] == before["undo"] + 1, {k: v for k, v in o.items() if k != "others"})
        page.screenshot(path=str(shots / "one-planting.png"))
        js(page, "A.undo(); return null;")
        settle(page)
    else:
        check("Plugs on one planting of a day with several sets that planting alone bought in, in one step; the others are as they were", False)

    # ── a planting with no day to sow (here a stand set in place, through the page's own step): still on the card, under the days ──
    k3 = js(page, "return A.contentKey();")
    stand = js(page, """const p = S.plan.plantings.find(p => p.varietyId === arg && !p.established); A.revise('In place', [{ before: p, after: { ...p, established: true } }]); return p.id;""", pick["short"])
    wait_until(page, "!!document.querySelector('dialog[open] .btn.primary') || !!S.engine.planting(arg)?.established", stand, timeout=3000)
    # a stand holds its ground all season, so the page may ask first, as it does for any change that books ground twice: Apply
    if page.locator("dialog[open] .btn.primary").count():
        page.locator("dialog[open] .btn.primary").click()
        wait_until(page, "!!S.engine.planting(arg)?.established", stand, timeout=3000)
    settle(page)
    open_variety(page, pick["short"]); toggle(page, "days", True)
    al = js(page, "const g = hook('seed-also'), r = g && [...g.querySelectorAll('[data-hook=\"seed-planting\"]')].find(b => b.dataset.planting === arg); return { group: drawn(g), row: !!r, word: r ? r.parentElement.textContent : '' };", stand)
    check("a planting with no day to sow, a stand in place, is still on the card: in the last group under the days, as the plan's list gave it", al["group"] and al["row"] and "in place" in al["word"], al)
    js(page, "A.undo(); return null;")
    settle(page)
    if js(page, "return A.contentKey();") != k3: check("the stand made for the check is taken back", False)

    # ── seed on hand, then on order, counted against the days in date order; "short from" names the first day short ──
    k4 = js(page, "return A.contentKey();")
    walk = js(page, """const r = SL.required(S.engine, { today: A.today() }).rows.find(x => x.variety && x.variety.id === arg && x.unit === 'seeds'), by = new Map();
      for (const it of r.items) { const k = it.start ? E.d2s(it.start) : 'undated'; by.set(k, (by.get(k) || 0) + it.amount); }
      const keys = [...by.keys()].sort(), need = keys.map(k => by.get(k)), hand = need[0] + Math.floor(need[1] / 2), order = Math.ceil(need[1] / 2) + need[2];
      A.editStock('Part on hand, part on order', (lib, ctx) => SL.addLot(SL.addLot(lib, { key: 'v:' + arg, unit: 'seeds', quantity: hand, status: 'usable', year: 2026 }, ctx), { key: 'v:' + arg, unit: 'seeds', quantity: order, status: 'ordered', year: 2027 }, ctx));
      let h = hand, o = order; const words = keys.map((k, i) => { const n = need[i], a = Math.min(h, n); h -= a; const b = Math.min(o, n - a); o -= b; const s = n - a - b; return s > 0 ? (s >= n ? 'short' : UI.num(s) + ' short') : b > 0 ? 'on order' : 'on hand'; });
      const first = keys[words.findIndex(w => /short/.test(w))];
      return { keys, words, first: first ? UI.day(E.s2d(first)) : null };""", pick["short"])
    settle(page)
    open_variety(page, pick["short"]); toggle(page, "days", True)
    js(page, "const a = hook('seed-days-all'); if (a && /^All/.test(a.textContent)) a.click(); return null;")
    settle(page)
    seen = js(page, "return { words: hooks('seed-day').map(d => (d.querySelector('[data-hook=\"seed-day-word\"]') || {}).textContent), figs: (row('days').querySelector('[data-hook=\"seed-card-row-figs\"]') || {}).textContent };")
    check("seed on hand is counted before seed on order, against the days in date order: each day says how it is covered", seen["words"] == walk["words"] and walk["words"][0] == "on hand" and "on order" in walk["words"], [seen["words"][:6], walk["words"][:6]])
    check("“short from” names the first day that is short", walk["first"] and seen["figs"].endswith("short from " + walk["first"]), [seen["figs"], walk["first"]])
    js(page, "A.undo(); return null;")
    settle(page)
    if js(page, "return A.contentKey();") != k4: check("the lots made for the check are taken back", False)

    # ── the rows that were open come back after a reload ──
    page.reload()
    page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    settle(page)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup)
        wait_until(page, "!!document.querySelector('dialog[open] .btn.primary') || (S.plan.plantings.length > 600 && !A.isSample())", timeout=60000)
        if page.locator("dialog[open] .btn.primary").count():
            page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample() && (LRFApp.storage() === 'memory' || (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved')", timeout=60000)
    open_variety(page, pick["short"])
    check("the rows that were open come back after a reload", is_open(page, "days") and not is_open(page, "lots"))
    toggle(page, "days", False)

    # ── seed and plugs ──
    open_variety(page, pick["plugs"])
    p = js(page, "const f = hooks('seed-card-fig').map(x => x.querySelector('span').textContent), a = hook('seed-card-answer'); return { labels: f, meters: hooks('seed-card-meter').length, answer: a ? a.textContent : '' };")
    check("seed and plugs: a line for each, seeds needed and on hand over plugs (or plants) needed and on hand, a meter under each", p["labels"][:3] == ["plantings", "seeds needed", "seeds on hand"] and len(p["labels"]) == 5 and re.match(r"(plugs|plants) needed", p["labels"][3]) and p["meters"] == 2, p)

    # ── seed and plugs both on order: the lots' totals kept by unit, and Arrived receives both, in one step ──
    k2 = js(page, "return { key: A.contentKey(), undo: S.undo.length };")
    both = js(page, """const rs = rowsOf()[arg], s = rs.find(r => r.unit === 'seeds'), p = rs.find(r => r.unit === 'plants');
      A.editStock('Both on order', (lib, ctx) => SL.addLot(SL.addLot(lib, { key: 'v:' + arg, unit: 'seeds', quantity: Math.ceil(s.toSow) + 500, status: 'ordered', year: 2027 }, ctx), { key: 'v:' + arg, unit: 'plants', quantity: Math.ceil(p.toSow) + 7, status: 'ordered', year: 2027 }, ctx));
      LRFSeeds.select({ type: 'variety', id: arg }); await frame(); await frame();
      return { seeds: Math.ceil(s.toSow) + 500, plants: Math.ceil(p.toSow) + 7, figs: (row('lots').querySelector('[data-hook="seed-card-row-figs"]') || {}).textContent || '', state: (hook('seed-card-answer') || { dataset: {} }).dataset.state, undo: S.undo.length };""", pick["plugs"])
    check("closed, Seed lots keeps seeds and plants apart: neither added to the other", both["figs"] == "2 lots · %s + %s plants on order" % (f'{both["seeds"]:,}', f'{both["plants"]:,}'), both)
    press(page, '[data-hook="seed-card-arrived"]')
    got = js(page, "const st = A.stockNow(); return { seeds: (st['v:' + arg + '|seeds'] || {}).onOrder, plants: (st['v:' + arg + '|plants'] || {}).onOrder, undo: S.undo.length };", pick["plugs"])
    check("seed and plugs both on order: Arrived counts both as on hand, in one step", both["state"] == "covered" and got["seeds"] == 0 and got["plants"] == 0 and got["undo"] == both["undo"] + 1, [both, got])
    js(page, "A.undo(); A.undo(); return null;")
    settle(page)
    if js(page, "return A.contentKey();") != k2["key"]: check("the orders made for the check are taken back", False)

    # ── covered, with seed on order: Covered, what is on order and to spare; Arrived ──
    open_variety(page, pick["ordered"])
    o = js(page, "const s = rowsOf()[arg].find(r => r.unit === 'seeds'); return { state: (hook('seed-card-answer') || { dataset: {} }).dataset.state, lead: (hook('seed-card-lead') || {}).textContent, why: hooks('seed-card-why').map(x => x.textContent), arrived: drawn(hook('seed-card-arrived')), want: UI.num(s.onOrder) + ' on order · ' + UI.num(s.onHand + s.onOrder - s.toSow) + ' seeds to spare', bg: hook('seed-card-answer') ? getComputedStyle(hook('seed-card-answer')).backgroundColor : '' };", pick["ordered"])
    check("covered with seed on order: Covered, over what is on order and what is to spare, with Arrived", o["state"] == "covered" and o["lead"] == "Covered" and o["why"][:1] == [o["want"]] and o["arrived"], o)
    check("the covered block is tinted otherwise than the short one", o["bg"] and o["bg"] != js(page, "const d = document.createElement('div'); d.className = 'sc-answer'; d.dataset.state = 'short'; card().append(d); const b = getComputedStyle(d).backgroundColor; d.remove(); return b;"), o["bg"])
    k0 = js(page, "return A.contentKey();")
    press(page, '[data-hook="seed-card-arrived"]')
    rec = js(page, "const st = A.stockNow()['v:' + arg + '|seeds'] || {}; return { onOrder: st.onOrder, state: (hook('seed-card-answer') || { dataset: {} }).dataset.state, arrived: drawn(hook('seed-card-arrived')) };", pick["ordered"])
    check("Arrived counts the order as on hand: still covered, and no button", rec["onOrder"] == 0 and rec["state"] == "covered" and not rec["arrived"], rec)
    js(page, "A.undo(); return null;")
    settle(page)
    check("Undo puts it back on order", js(page, "return A.contentKey();") == k0)

    # ── no plantings: 0 plantings, on hand, on order; Seed lots and Details; no answer ──
    open_variety(page, pick["none"])
    z = js(page, "return { figs: hooks('seed-card-fig').map(f => f.dataset.fig), plantings: figs().plantings, answer: !!hook('seed-card-answer'), rows: hooks('seed-card-row').map(r => r.dataset.row) };")
    check("a variety with no plantings: 0 plantings, on hand and on order; Seed lots and Details; no answer block", z["figs"] == ["plantings", "onhand", "onorder"] and z["plantings"] == "0" and not z["answer"] and z["rows"] == ["lots", "details"], z)

    # ── Seed lots: Add a lot in place; Cancel adds nothing; Add adds it with Undo ──
    open_variety(page, pick["short"]); toggle(page, "lots", True)
    k1 = js(page, "return { key: A.contentKey(), lots: (A.inventoryNow().lots || []).filter(l => !l.deleted).length };")
    press(page, '[data-hook="seeds-add-lot"]')
    form = js(page, "const f = hook('seed-lot-form'); return { form: drawn(f), inCard: !!f && !!f.closest('[data-hook=\"seed-card\"]'), focus: document.activeElement === hook('seed-lot-amount'), supplier: (hook('seed-lot-supplier') || {}).value, year: (hook('seed-lot-year') || {}).value };")
    check("Add a lot opens its boxes in place, the amount ready to type, the supplier and the year filled in", form["form"] and form["inCard"] and form["focus"] and form["year"] and form["supplier"] is not None, form)
    press(page, '[data-hook="seed-lot-cancel"]')
    check("Cancel closes it and adds nothing", js(page, "return !hook('seed-lot-form') && A.contentKey() === arg;", k1["key"]))
    press(page, '[data-hook="seeds-add-lot"]')
    page.fill('[data-hook="seed-lot-amount"]', "321")
    press(page, '[data-hook="seed-lot-add"]')
    lot = js(page, "const lots = (A.inventoryNow().lots || []).filter(l => !l.deleted), l = lots[lots.length - 1]; return { n: lots.length, key: l.key, q: l.quantity, life: SL.lifeOf(l), shown: hooks('seed-lot').some(x => x.dataset.lot === l.id), undo: S.undo.length, figs: (row('lots').querySelector('[data-hook=\"seed-card-row-figs\"]') || {}).textContent };")
    check("Add puts the lot on the variety, on hand, and it appears in place", lot["n"] == k1["lots"] + 1 and lot["key"] == "v:" + pick["short"] and lot["q"] == 321 and lot["life"] == "usable" and lot["shown"], lot)
    page.screenshot(path=str(shots / "lots.png"))
    js(page, "A.undo(); return null;")
    settle(page)
    check("one Undo takes the lot back", js(page, "return A.contentKey();") == k1["key"])
    # one press, one step: a double press on Add adds one lot
    press(page, '[data-hook="seeds-add-lot"]')
    page.fill('[data-hook="seed-lot-amount"]', "50"); u1 = js(page, "return S.undo.length;")
    if page.locator('[data-hook="seed-lot-add"]').count():
        page.dblclick('[data-hook="seed-lot-add"]')
        settle(page)
    dbl = js(page, "return { lots: (A.inventoryNow().lots || []).filter(l => !l.deleted).length, undo: S.undo.length };")
    check("a double press on Add adds one lot, in one step", dbl["lots"] == k1["lots"] + 1 and dbl["undo"] == u1 + 1, [dbl, k1["lots"], u1])
    js(page, "A.undo(); return null;")
    settle(page)
    # a lot in a unit the plan does not count: the closed row says what counts, and names the rest as not counted
    js(page, "A.editStock('A lot by weight', (lib, ctx) => SL.addLot(lib, { key: 'v:' + arg, unit: 'g', quantity: 12, status: 'usable', year: 2026 }, ctx)); return null;", pick["short"])
    settle(page)
    open_variety(page, pick["short"])
    odd = js(page, "return { figs: (row('lots').querySelector('[data-hook=\"seed-card-row-figs\"]') || {}).textContent, onhand: figs().onhand };")
    check("a lot in a unit the plan does not count: the closed row reads none counted, and names it not counted", odd["figs"] == "None counted · 1 lot of 12 g not counted" and odd["onhand"] == "0", odd)
    js(page, "A.undo(); return null;")
    settle(page)
    if js(page, "return A.contentKey();") != k1["key"]: check("the lots made for the check are taken back", False)
    toggle(page, "lots", False)

    # ── Details: the record, its own figures in ink, those it follows in grey; Edit, Save changes what the form's Save changes ──
    toggle(page, "details", True)
    det = js(page, "const dd = hooks('seed-card-detail'); return { n: dd.length, own: dd.filter(x => x.dataset.held === 'own').map(x => getComputedStyle(x.querySelector('b') || x).fontWeight), follows: dd.filter(x => x.dataset.held === 'follows').map(x => x.querySelector('b') ? 'bold' : getComputedStyle(x).color), ink: getComputedStyle(document.documentElement).getPropertyValue('--muted') };")
    check("Details lists the record, a value the variety holds in bold, a value it follows in grey", det["n"] == 10 and det["own"] and all(int(w) >= 600 for w in det["own"]) and det["follows"] and len(set(det["follows"])) == 1 and "bold" not in det["follows"], det)
    v0 = js(page, "return JSON.stringify(eng.variety(arg));", pick["short"])
    press(page, '[data-hook="seed-card-edit"]')
    press(page, '[data-hook="seed-card-form"] .btn:not(.primary)')
    check("Edit, then Cancel, changes nothing", js(page, "return JSON.stringify(eng.variety(arg));", pick["short"]) == v0 and not js(page, "return !!hook('seed-card-form');"))
    # the same edit through the variety's own form, as a sheet, as before the card: what its Save writes is what the card's must write
    js(page, "LRFSeeds.openVariety(eng.variety(arg)); return null;", pick["short"])
    wait_until(page, "!!document.querySelector('dialog[open] input[name=\"seedsPerPacket\"]')", timeout=3000)
    settle(page)
    page.locator('dialog[open] input[name="seedsPerPacket"]').fill("777")
    page.locator('dialog[open] button[type="submit"]').click()
    wait_until(page, "!document.querySelector('dialog[open]')", timeout=3000)
    settle(page)
    by_form = js(page, "return JSON.stringify(S.engine.variety(arg));", pick["short"])
    js(page, "A.undo(); return null;")
    settle(page)
    open_variety(page, pick["short"])
    if not is_open(page, "details"): toggle(page, "details", True)
    press(page, '[data-hook="seed-card-edit"]')
    u0 = js(page, "return S.undo.length;")
    page.locator('[data-hook="seed-card-form"] input[name="seedsPerPacket"]').fill("777")
    press(page, '[data-hook="seed-card-save"]')
    ed = js(page, "const a = S.engine.variety(arg.v), b = JSON.parse(arg.f), keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])); return { keys, packet: a.seedsPerPacket, undo: S.undo.length, form: !!hook('seed-card-form') };", {"v": pick["short"], "f": by_form})
    check("Save changes what the variety form's Save changes and nothing else, in one step, and the rows read again", by_form != v0 and ed["keys"] == [] and ed["packet"] == 777 and ed["undo"] == u0 + 1 and not ed["form"], ed)

    # #431: SeedCard redraw keeps focus on the activated control, and closing returns focus to the variety row
    toggle_el = page.locator('[data-hook="seed-card-row"][data-row="details"] [data-hook="seed-card-row-head"]').first
    toggle_el.focus()
    page.keyboard.press("Enter")
    settle(page)
    kept_focus = js(page, "const el = document.activeElement; return !!el && el.dataset && el.dataset.hook === 'seed-card-row-head' && el.closest('[data-row]').dataset.row === 'details';")
    press(page, '[data-hook="seed-card-close"]')
    row_focus = js(page, "const el = document.activeElement; return !!el && el.dataset && el.dataset.variety === arg;", pick["short"])
    check("SeedCard preserves focus across redraw and closing returns focus to the variety row", kept_focus and row_focus, {"kept_focus": kept_focus, "row_focus": row_focus})
    open_variety(page, pick["short"])
    js(page, "A.undo(); return null;")
    settle(page)
    check("Undo gives the record back", js(page, "return JSON.stringify(eng.variety(arg));", pick["short"]) == v0)
    toggle(page, "details", False)

    # ── More (⋯): its page again, the photo, the swap; Escape closes it ──
    press(page, '[data-hook="seed-card-more"]')
    menu = js(page, "const m = hook('seed-card-menu'); return m ? [...m.querySelectorAll('[role=menuitem]')].map(b => b.dataset.hook) : null;")
    page.keyboard.press("Escape")
    settle(page)
    check("⋯ holds Read its page again, the photo and Put another in its place; Escape closes it", menu and "seeds-photo" in menu and "swap-open" in menu and ("seeds-read-again" in menu) == bool(js(page, "return !!eng.variety(arg).url;", pick["short"])) and not js(page, "return !!hook('seed-card-menu');"), menu)

    # ── nothing spills, at 1280, 1480, 1707 and 3440, with its days open ──
    spill = {}
    toggle(page, "days", True)
    for w in (1280, 1480, 1707, 3440):
        page.set_viewport_size({"width": w, "height": 948})
        settle(page)
        spill[w] = js(page, """const c = card(), p = $('sdPanel'), cr = c.getBoundingClientRect(), pr = p.getBoundingClientRect();
          const out = [...c.querySelectorAll('*')].filter(el => el.getClientRects().length && (el.getBoundingClientRect().right > cr.right + 0.5 || el.getBoundingClientRect().left < cr.left - 0.5) && !el.closest('.card-menu')).map(el => el.dataset.hook || el.className).slice(0, 4);
          return { inside: cr.right <= pr.right + 0.5 && cr.left >= pr.left - 0.5, out, scroll: p.scrollWidth <= p.clientWidth };""")
    check("nothing on the card spills, at 1280, 1480, 1707 and 3440", all(s["inside"] and not s["out"] and s["scroll"] for s in spill.values()), spill)
    # with a several-planting day open, no place on a day's line or a planting's row is cut ("row details must not be clipped")
    cut = {}
    if target_day:
        js(page, "const a = hook('seed-days-all'); if (a && /^All/.test(a.textContent)) a.click(); return null;")
        settle(page)
        js(page, "const d = hooks('seed-day').find(x => x.dataset.day === arg), b = d && d.querySelector('[data-hook=\"seed-day-open\"]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); return null;", target_day["day"])
        settle(page)
        for w in (1280, 1707):
            page.set_viewport_size({"width": w, "height": 948})
            settle(page)
            cut[w] = js(page, """const els = [...hooks('seed-day-place'), ...hooks('seed-planting-place')];
              return { places: hooks('seed-day-place').length, plantings: hooks('seed-planting-place').length, cut: els.filter(el => el.scrollWidth > el.clientWidth + 0.5).map(el => el.textContent).slice(0, 4) };""")
    check("with a day of several plantings open, at 1280 and 1707, no place on a day's line or a planting's row is cut", target_day and all(c["places"] > 1 and c["plantings"] > 1 and not c["cut"] for c in cut.values()) and len(cut) == 2, cut)
    page.set_viewport_size({"width": WIDTH, "height": 948})
    settle(page)

    # ── #534: On hand formatted as a person writes it, no-variety rows counted in filters, filter row fits at 1366 & 390, loose() right with Seeds closed ──
    js(page, "LRFSeeds.select(null); await frame(); return null;")
    fmt = js(page, """const u0 = S.undo.length, stock = A.stockNow();
      const plainVar = S.plan.varieties.find(x => x.active !== false && !x.deleted && !S.plan.plantings.some(p => p.varietyId === x.id) && !SL.STOCK_UNITS.some(u => stock['v:' + x.id + '|' + u]));
      A.editStock('Set 50000 seeds', (lib, ctx) => SL.setOnHand(lib, 'v:' + arg.short, 'seeds', 50000, ctx));
      if (plainVar) A.editStock('Set 113.3980 g', (lib, ctx) => SL.setOnHand(lib, 'v:' + plainVar.id, 'g', 113.3980, ctx));
      await frame(); await frame();
      const inpS = document.querySelector('#sdBody tr.sd-var[data-variety="' + arg.short + '"] input.sd-stock');
      const seedRest = inpS ? inpS.value : '', seedClip = inpS ? inpS.scrollWidth > inpS.clientWidth + 1 : true;
      inpS.focus(); const seedFocus = inpS.value;
      inpS.value = '25,000 seeds'; inpS.dispatchEvent(new Event('change', { bubbles: true })); inpS.blur();
      await frame(); await frame();
      const seedEdited = (document.querySelector('#sdBody tr.sd-var[data-variety="' + arg.short + '"] input.sd-stock') || {}).value || '';
      const seedRaw = (A.stockNow()['v:' + arg.short + '|seeds'] || {}).onHand;
      let gramRest = '', gramFocus = '', gramBlur = '', gramNoop = -1, gramRaw = null;
      if (plainVar) {
        const inpG = document.querySelector('#sdBody tr.sd-var[data-variety="' + plainVar.id + '"] input.sd-stock');
        gramRest = inpG ? inpG.value : '';
        const uG = S.undo.length;
        inpG.focus(); gramFocus = inpG.value; inpG.blur(); await frame();
        gramBlur = inpG.value; gramNoop = S.undo.length - uG;
        gramRaw = (A.stockNow()['v:' + plainVar.id + '|g'] || {}).onHand;
      }
      while (S.undo.length > u0) A.undo();
      await frame(); await frame();
      return { seedRest, seedClip, seedFocus, seedEdited, seedRaw, hasGram: !!plainVar, gramRest, gramFocus, gramBlur, gramNoop, gramRaw };""", pick)
    check("On hand shows formatted figures with units (50,000 seeds, 113 g), reveals raw values on focus, keeps unchanged floats with no undo step, and parses edited figures", fmt["seedRest"] == "50,000 seeds" and not fmt["seedClip"] and fmt["seedFocus"] == "50000" and fmt["seedEdited"] == "25,000 seeds" and fmt["seedRaw"] == 25000 and (not fmt["hasGram"] or (fmt["gramRest"] == "113 g" and fmt["gramFocus"] == "113.398" and fmt["gramBlur"] == "113 g" and fmt["gramNoop"] == 0 and fmt["gramRaw"] == 113.398)), fmt)

    nv = js(page, """const need = SL.required(S.engine, { today: A.today() }).rows, stock = A.stockNow();
      const plainShort = need.filter(r => { if (r.variety || !(r.toSow > 0)) return false; const s = stock['c:' + (r.crop && r.crop.id) + '|' + SL.stockUnit(r.unit)] || { onHand: 0, onOrder: 0 }; return r.toSow - s.onHand - s.onOrder > 0; });
      const shortBtn = [...document.querySelectorAll('#sdFilters .chip')].find(b => b.firstChild.textContent === 'Short of seed or plant material');
      const panelFigs = [...document.querySelectorAll('#sdFigs span')].map(s => s.textContent);
      if (shortBtn) shortBtn.click();
      await frame(); await frame();
      const groupedNeed = document.querySelectorAll('#sdBody tr.sd-need').length;
      const sort = $('sdSort'); sort.value = 'tosow'; sort.dispatchEvent(new Event('change', { bubbles: true }));
      await frame(); await frame();
      const flatNeed = document.querySelectorAll('#sdBody tr.sd-need').length;
      sort.value = 'crop'; sort.dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('#sdFilters .chip').click();
      await frame(); await frame();
      return { want: plainShort.length, chip: shortBtn ? shortBtn.textContent : '', groupedNeed, flatNeed, panelShort: panelFigs.some(x => x.endsWith(' short of seed')) };""")
    check("no-variety rows that are short appear under “Short of seed or plant material” (grouped and flat) while the panel keeps “short of seed”", nv["want"] > 0 and nv["chip"].startswith("Short of seed or plant material") and nv["groupedNeed"] == nv["want"] and nv["flatNeed"] == nv["want"] and nv["panelShort"], nv)

    reconcile = js(page, """const parseTitle = () => {
        const t = $('sdTitle').textContent.trim();
        const mAll = t.match(/^All (\\d+) (?:rows?|variet(?:y|ies))$/);
        if (mAll) return { shown: +mAll[1], total: +mAll[1], text: t };
        const mOf = t.match(/^(\\d+) of (\\d+) (?:rows?|variet(?:y|ies))$/);
        return mOf ? { shown: +mOf[1], total: +mOf[2], text: t } : { shown: -1, total: -1, text: t };
      };
      const chips = () => [...document.querySelectorAll('#sdFilters .chip')].map(c => ({ label: c.firstChild.textContent, n: +c.querySelector('small').textContent }));
      const chipEl = label => [...document.querySelectorAll('#sdFilters .chip')].find(b => b.firstChild.textContent === label);
      const list = [];
      for (const c of chips()) {
        chipEl(c.label).click(); await frame(); await frame();
        const rows = document.querySelectorAll('#sdBody tr.sd-var, #sdBody tr.sd-need').length;
        const zeroGroup = [...document.querySelectorAll('#sdBody tr.sd-crop small')].filter(s => /^0 varieties\\b/.test(s.textContent)).map(s => s.textContent);
        list.push({ label: c.label, chip: c.n, title: parseTitle(), rows, zeroGroup });
      }
      // flat sort under Short reconciles too
      chipEl('Short of seed or plant material').click(); await frame(); await frame();
      const shortPill = +chipEl('Short of seed or plant material').querySelector('small').textContent;
      const sortEl = $('sdSort');
      sortEl.value = 'tosow'; sortEl.dispatchEvent(new Event('change', { bubbles: true })); await frame(); await frame();
      const flatShort = { title: parseTitle(), rows: document.querySelectorAll('#sdBody tr.sd-var, #sdBody tr.sd-need').length };
      sortEl.value = 'crop'; sortEl.dispatchEvent(new Event('change', { bubbles: true })); await frame(); await frame();
      // search query on a crop that has a no-variety short row reconciles title and rendered rows
      const stNow = A.stockNow();
      const plainNeed = SL.required(S.engine, { today: A.today() }).rows.find(r => {
        if (r.variety || !r.crop || !(r.toSow > 0)) return false;
        const s = stNow['c:' + r.crop.id + '|' + SL.stockUnit(r.unit)] || { onHand: 0, onOrder: 0 };
        return r.toSow - s.onHand - s.onOrder > 0;
      });
      let searchCheck = { ok: true };
      if (plainNeed) {
        const searchEl = $('sdSearch');
        searchEl.value = plainNeed.crop.name; searchEl.dispatchEvent(new Event('input', { bubbles: true })); await frame(); await frame();
        const sTitle = parseTitle();
        const sRows = document.querySelectorAll('#sdBody tr.sd-var, #sdBody tr.sd-need').length;
        searchCheck = { ok: sRows > 0 && sTitle.shown === sRows, title: sTitle, rows: sRows };
        searchEl.value = ''; searchEl.dispatchEvent(new Event('input', { bubbles: true })); await frame(); await frame();
      }
      // Order sheet reconciles with Short filter pill
      LRFSeeds.openOrder(); await frame(); await frame();
      const od = LRFSeeds.order(), sheet = od.sheet();
      const odTotal = ($('odTotal') || {}).textContent || '';
      const looseHead = (document.querySelector('#orderDlg [data-supplier="loose"] .od-head') || {}).textContent || '';
      od.close(); await frame();
      // cover only the seed side of a dual-unit variety so only its bought-in plant row remains short
      const u0 = S.undo.length;
      const dualVar = eng.variety(arg.plugs);
      const dualSeed = rowsOf()[arg.plugs].find(x => x.unit === 'seeds');
      const dualPlants = rowsOf()[arg.plugs].find(x => x.unit === 'plants');
      A.editStock('Cover seed half only', (lib, ctx) => SL.setOnHand(lib, 'v:' + arg.plugs, 'seeds', dualSeed.toSow, ctx));
      await frame(); await frame();
      const afterPill = +chipEl('Short of seed or plant material').querySelector('small').textContent;
      const afterRows = document.querySelectorAll('#sdBody tr.sd-var, #sdBody tr.sd-need').length;
      const dualEls = [...document.querySelectorAll('#sdBody tr[data-variety="' + arg.plugs + '"], #sdBody tr[data-alt-for="' + arg.plugs + '"]')];
      const dualText = dualEls[0] ? dualEls[0].textContent : '';
      const afterTitle = parseTitle();
      LRFSeeds.openOrder(); await frame(); await frame();
      const afterOd = LRFSeeds.order();
      const afterSheet = afterOd.sheet();
      afterOd.close(); await frame();
      // place the bought-in plant half on order: On order pill, title, table rows, and sidebar figure all agree
      A.editStock('Order plants half only', (lib, ctx) => SL.addLot(lib, { key: 'v:' + arg.plugs, unit: 'plants', quantity: Math.ceil(dualPlants.toSow), status: 'ordered', year: 2027 }, ctx));
      await frame(); await frame();
      chipEl('On order').click(); await frame(); await frame();
      const ordPill = +chipEl('On order').querySelector('small').textContent;
      const ordTitle = parseTitle();
      const ordRows = document.querySelectorAll('#sdBody tr.sd-var, #sdBody tr.sd-need').length;
      const ordDual = document.querySelectorAll('#sdBody tr[data-variety="' + arg.plugs + '"], #sdBody tr[data-alt-for="' + arg.plugs + '"]').length;
      const ordPanel = [...document.querySelectorAll('#sdFigs span')].map(s => s.textContent).find(t => t.endsWith(' on order')) || '';
      while (S.undo.length > u0) A.undo();
      await frame(); await frame();
      // Gallery counts match named varieties across Short and All
      chipEl('Short of seed or plant material').click(); await frame(); await frame();
      document.querySelector('[data-sd-tab="gallery"]').click(); await frame(); await frame();
      const galShort = {
        chip: +chipEl('Short of seed or plant material').querySelector('small').textContent,
        title: parseTitle(),
        cards: document.querySelectorAll('#sdGallery .sd-card').length,
      };
      chipEl('All').click(); await frame(); await frame();
      const galAll = {
        chip: +chipEl('All').querySelector('small').textContent,
        title: parseTitle(),
        cards: document.querySelectorAll('#sdGallery .sd-card').length,
      };
      document.querySelector('[data-sd-tab="list"]').click(); await frame(); await frame();
      return { list, shortPill, flatShort, searchCheck, sheetTotal: sheet.lines + sheet.loose.length, sheetLines: sheet.lines, looseLen: sheet.loose.length, odTotal, looseHead, afterPill, afterRows, dualShown: dualEls.length, dualNamed: dualText.includes(dualVar.name) && dualText.includes('Bought in as plants'), afterTitle, afterSheetTotal: afterSheet.lines + afterSheet.loose.length, ordPill, ordTitle, ordRows, ordDual, ordPanel, galShort, galAll };""", pick)
    check("Seeds heading, filter pills, rendered rows, sidebar, and Order sheet reconcile across filters, flat sort, search, dual-unit stock, and Gallery",
          all(x["chip"] == x["title"]["shown"] == x["rows"] and x["zeroGroup"] == [] for x in reconcile["list"])
          and reconcile["flatShort"]["title"]["shown"] == reconcile["flatShort"]["rows"] == reconcile["shortPill"]
          and reconcile["searchCheck"]["ok"]
          and reconcile["shortPill"] == reconcile["sheetTotal"]
          and str(reconcile["shortPill"]) in reconcile["odTotal"]
          and str(reconcile["looseLen"]) in reconcile["looseHead"]
          and reconcile["afterPill"] == reconcile["shortPill"] - 1
          and reconcile["afterPill"] == reconcile["afterTitle"]["shown"] == reconcile["afterRows"] == reconcile["afterSheetTotal"]
          and reconcile["dualShown"] == 1
          and reconcile["dualNamed"]
          and reconcile["ordPill"] == reconcile["ordTitle"]["shown"] == reconcile["ordRows"]
          and reconcile["ordDual"] == 1
          and reconcile["ordPanel"] == f"{reconcile['ordPill']} on order"
          and reconcile["galShort"]["chip"] == reconcile["galShort"]["title"]["shown"] == reconcile["galShort"]["cards"]
          and reconcile["galAll"]["chip"] == reconcile["galAll"]["title"]["shown"] == reconcile["galAll"]["cards"], reconcile)

    fit = {}
    for w, h in ((1366, 900), (390, 844)):
        page.set_viewport_size({"width": w, "height": h})
        settle(page)
        full_planner(page)
        settle(page)
        js(page, "A.setView('seeds'); await frame(); await frame(); return null;")
        fit[w] = js(page, """const f = $('sdFilters'), items = [...f.querySelectorAll('button, select')];
          return { rows: new Set(items.map(el => Math.round(el.getBoundingClientRect().top))).size, wide: f.scrollWidth > f.clientWidth + 1, clipped: [...f.querySelectorAll('button')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent), side: document.documentElement.scrollWidth > innerWidth + 1 };""")
    page.set_viewport_size({"width": WIDTH, "height": 948})
    settle(page)
    check("the Seeds filter row stays on one line with no clipped button at 1366 and 390", fit[1366]["rows"] == 1 and not fit[1366]["wide"] and not fit[1366]["clipped"] and not fit[1366]["side"] and fit[390]["rows"] == 1 and not fit[390]["clipped"] and not fit[390]["side"], fit)

    loose_off = js(page, """A.setView('map'); await frame();
      const u0 = S.undo.length;
      const before = LRFSeeds.loose().filter(x => x.key === 'lots').map(x => x.n);
      A.editStock('Stray gram lot while Seeds closed', (lib, ctx) => SL.addLot(lib, { key: 'v:' + arg.short, unit: 'g', quantity: 5, status: 'usable', year: 2027 }, ctx));
      const during = LRFSeeds.loose().filter(x => x.key === 'lots').map(x => x.n);
      while (S.undo.length > u0) A.undo();
      const after = LRFSeeds.loose().filter(x => x.key === 'lots').map(x => x.n);
      return { before, during, after };""", pick)
    check("LRFSeeds.loose() spots an unlisted lot added while Seeds is closed and clears it on Undo", loose_off["before"] == [] and loose_off["during"] == [1] and loose_off["after"] == [], loose_off)

    check("nothing the card did is left in the plan", js(page, "return A.contentKey();") == pick["plan"])
    check("no error on the page", not errors, errors[:4])
    finish()

with sync_playwright() as pw:
    try:
        run(pw)
    except Exception as e:
        errors.append(repr(e)[:400]); check("the check ran to its end", False, repr(e)[:400]); finish()
