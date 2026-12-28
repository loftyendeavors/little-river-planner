"""Seed: the list of every variety and the card of the one that is opened (js/seedpage.js, js/seedcard.js; DESIGN.md, "Seed"), in a real
browser, on the made-up farm, done as a grower does it.

It is opened to ask: is there enough, and if not, what is there to buy? The list says it on every line; the card says it first, then the
packets there are with a place to enter one, each day it is sown with its Seed | Plugs switch, its days and its details.

The figure line: on every variety of the farm the list's line, the card's figures and the card's days all come to the plan's own need, stock
and shortage, unit by unit. Every subject is found on the plan the page was given: nothing here names a crop, a variety, a bed or a number.
usage: python3 -I seedcard_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1707, STOP_AT_FAIL=1
"""
import datetime, functools, http.server, json, os, sys, threading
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
       "const card = () => hook('seed-card'), part = n => hook(`seed-card-${n}`), stockSaid = () => (hook('seed-card-stock') || {}).textContent || '';"
       "const click = async el => { if (el) el.click(); await frame(); return !!el; }, everyDay = async () => { const a = hook('seed-days-all'); if (a && /^All/.test(a.textContent)) await click(a); };"
       "const lines = () => [...document.querySelectorAll('#sdBody [data-line]')], lineOf = (id, unit) => lines().find(l => (l.dataset.variety === id && (!unit || unit === (rowsOf()[id] || [{}])[0].unit)) || (l.dataset.altFor === id && (!unit || l.dataset.unit === unit)));"
       "const pill = id => document.querySelector('#sdFilters [data-filter=\"' + id + '\"]'), counted = id => Number(pill(id).querySelector('small').textContent.replace(/,/g, ''));"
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

    # ── the figure line: on every variety, the list's line, the card's figures and its days all come to the plan's own rows, unit by unit ──
    sums = js(page, """A.setView('seeds'); await frame(); const by = rowsOf(), bad = [], q = (u, x) => (u === 'g' ? Math.round(x * 10) / 10 : Math.round(x * 1000) / 1000); let n = 0, days = 0;
      for (const v of S.plan.varieties.filter(v => v.active !== false && !v.deleted)) {
        LRFSeeds.select({ type: 'variety', id: v.id }); await frame(); await everyDay();
        const need = {}, short = {}, add = (into, text) => { for (const part of (text || '').split(' ').filter(Boolean)) { const [u, x] = part.split('='); into[u] = (into[u] || 0) + Number(x); } };
        for (const d of hooks('seed-day')) { add(need, d.dataset.need); add(short, d.dataset.short); days++; }
        const f = figs();
        for (const want of by[v.id] || []) {
          if (!(want.toSow > 0)) continue; n++;
          const got = q(want.unit, need[want.unit] || 0), lack = q(want.unit, short[want.unit] || 0), gotShort = want.unit === 'g' ? lack : Math.ceil(lack);
          const fig = want.unit === 'seeds' ? f.needed : want.unit === 'plants' ? (by[v.id].some(x => x.unit === 'seeds' && x.toSow > 0) ? f.needed2 : f.needed) : null;
          const line = lineOf(v.id, want.unit), bar = line && line.querySelector('.np-level'), kind = want.short > 0 ? (want.onHand > 0 || want.onOrder > 0 ? 'short' : 'none') : want.onHand < want.toSow ? 'coming' : 'enough';
          const said = line ? line.textContent.includes(want.unit === 'g' ? UI.num(want.toSow, 1) + ' g' : UI.num(want.toSow)) : false;
          if (got !== q(want.unit, want.toSow) || gotShort !== want.short || (fig != null && fig !== UI.num(want.toSow)) || !bar || bar.dataset.kind !== kind || !said) bad.push({ v: v.id, unit: want.unit, toSow: want.toSow, days: got, short: want.short, dayShort: gotShort, fig, kind, bar: bar && bar.dataset.kind, said });
        }
      }
      LRFSeeds.select(null); await frame(); return { n, days, bad: bad.slice(0, 6), bads: bad.length };""")
    check("on every variety the list's line, the card's figures and its days come to what the plan needs and is short of, unit by unit", sums["n"] > 80 and sums["days"] > sums["n"] and sums["bads"] == 0, sums)

    # ── a variety short of seed: the answer says how much, when it is needed and what to buy, and opens the order ──
    open_variety(page, pick["short"])
    head = js(page, """const v = eng.variety(arg.short), s = rowsOf()[arg.short].find(r => r.unit === 'seeds'), a = part('answer'), f = figs(), link = hook('seed-card-page');
      return { figs: [f.needed, f.onhand, f.plantings], want: [UI.num(s.toSow), UI.num(s.onHand), UI.num(S.plan.plantings.filter(p => p.varietyId === arg.short).length)], link: link ? link.href : '', url: v.url || '',
        state: a && a.dataset.state, lead: (part('lead') || {}).textContent || '', why: hooks('seed-card-why').map(x => x.textContent).join(' '), short: UI.num(s.short), sizes: s.cover.items.map(i => UI.num(i.pack.seeds)), cost: s.cover.cost != null ? SL.money(s.cover.cost) : '', first: E.d2s(SL.required(eng, { today: A.today() }).rows.find(r => r.variety && r.variety.id === arg.short && r.unit === 'seeds').first).slice(5).replace('-', ' ') };""", pick)
    month_day = datetime.date(2000, *map(int, head["first"].split()))
    check("its figures are the plan's, and its supplier links to its page", head["figs"] == head["want"] and (not head["url"] or head["link"] == head["url"]), head)
    check("short: the answer gives the shortfall, the packets that cover it, the day it is needed and what it costs", head["state"] == "short" and head["lead"].startswith(head["short"] + " short") and head["sizes"] and all(x in head["lead"] for x in head["sizes"]) and f"{month_day:%B} {month_day.day}" in head["why"] and head["cost"] in head["why"], head)
    press(page, '[data-hook="seed-card-order"]')
    check("its key opens the order", js(page, "return drawn($('sdOrders')) && !!$('sdOrders').querySelector('[data-line=\"v:' + arg + '|seeds\"]');", pick["short"]))
    press(page, '[data-hook="orders-back"]')
    settle(page)
    page.screenshot(path=str(shots / "short.png"))

    # ── its days: in the order they are needed, the next four first ──
    d = js(page, """const ds = hooks('seed-day').map(x => x.dataset.day), all = hook('seed-days-all'), was = all ? all.textContent : ''; await everyDay(); const every = hooks('seed-day').map(x => x.dataset.day);
      return { shown: ds, all: was, every, sorted: every.every((k, i) => i === 0 || every[i - 1] <= k || k === 'undated') };""")
    check("the next four days stand in the order they are needed, and the rest are one press away", d["shown"] == d["every"][:4] and d["sorted"] and (len(d["every"]) <= 4 or str(len(d["every"])) in d["all"]), d)

    # ── Plugs on a seed day: every planting of that day bought in, one step, the card counts plugs; one Undo gives it back ──
    before = js(page, "return { plan: JSON.stringify(S.plan.plantings), key: A.contentKey(), undo: S.undo.length };")
    # the day sown from seed with the most plantings: the switch has to set each of them
    target = js(page, """let best = null; for (const k of hooks('seed-day').map(x => x.dataset.day)) { const at = () => hooks('seed-day').find(x => x.dataset.day === k), open = () => at().querySelector('[data-hook="seed-day-open"]'); await click(open());
        const s = at().querySelector('[data-hook="day-from"]'), ids = s && s.dataset.from === 'seed' ? s.dataset.plantings.split(' ') : []; if (ids.length > (best ? best.ids.length : 1)) best = { day: k, ids }; await click(open()); } return best;""")
    names = ("Plugs on a seed day sets every planting of that day bought in, in one step, writing each planting's own word", "the card then counts plugs: a second figure of plugs to buy, the plan's own", "the answer says it where it happened, with Undo", "one Undo gives the plan back exactly (its records compared)", "Plugs on one planting of a day with several sets that planting alone bought in, in one step; the others are as they were")
    if not target:
        for n in names: check(n, False)
    else:
        open_day = "const at = () => hooks('seed-day').find(x => x.dataset.day === arg.day); await everyDay(); if (!at().dataset.open) await click(at().querySelector('[data-hook=\"seed-day-open\"]'));"
        js(page, open_day + "await click(at().querySelector('[data-hook=\"day-from\"] [data-to=\"plant\"]')); return null;", target)
        settle(page)
        after = js(page, """const ps = arg.ids.map(id => S.engine.planting(id)); return { bought: ps.every(p => S.engine.boughtInOf(p)), own: ps.map(p => p.startedFrom || ''), undo: S.undo.length, plugs: figs().needed2 || '', want: UI.num(((rowsOf()[arg.v] || []).find(r => r.unit === 'plants') || {}).toSow),
          toast: ($('toast') || {}).textContent || '' };""", {**target, "v": pick["short"]})
        check(names[0], after["bought"] and after["undo"] == before["undo"] + 1 and all(o == "plant" for o in after["own"]), after)
        check(names[1], after["plugs"] and after["plugs"] == after["want"], after)
        check(names[2], "bought in" in after["toast"] and "Undo" in after["toast"], after["toast"])
        page.screenshot(path=str(shots / "plugs-pressed.png"))
        js(page, "A.undo(); return null;")
        settle(page)
        back = js(page, "return { plan: JSON.stringify(S.plan.plantings), key: A.contentKey(), undo: S.undo.length };")
        check(names[3], back == before)
        # one planting of the day, by its own switch: it alone is bought in (the only control that sets one planting)
        one, others = target["ids"][0], target["ids"][1:]
        was = js(page, open_day + "return arg.others.map(id => JSON.stringify(S.engine.planting(id)));", {"day": target["day"], "others": others})
        o = js(page, "await click(document.querySelector('[data-hook=\"planting-from\"][data-planting=\"' + arg.one + '\"] [data-to=\"plant\"]')); await frame(); return { bought: S.engine.boughtInOf(S.engine.planting(arg.one)), others: arg.others.map(id => JSON.stringify(S.engine.planting(id))), undo: S.undo.length };", {"one": one, "others": others})
        check(names[4], o["bought"] and o["others"] == was and o["undo"] == before["undo"] + 1, [o["bought"], o["undo"], before["undo"]])
        page.screenshot(path=str(shots / "one-planting.png"))
        js(page, "while (S.undo.length > arg) A.undo(); return null;", before["undo"])
        settle(page)

    # ── a planting with no day to sow (here a stand set in place, through the page's own step): still on the card, under the days ──
    k3 = js(page, "return A.contentKey();")
    stand = js(page, """const p = S.plan.plantings.find(p => p.varietyId === arg && !p.established); A.revise('In place', [{ before: p, after: { ...p, established: true } }]); return p.id;""", pick["short"])
    wait_until(page, "!!document.querySelector('dialog[open] .btn.primary') || !!S.engine.planting(arg)?.established", stand, timeout=3000)
    # a stand holds its ground all season, so the page may ask first, as it does for any change that books ground twice: Apply
    if page.locator("dialog[open] .btn.primary").count():
        page.locator("dialog[open] .btn.primary").click()
        wait_until(page, "!!S.engine.planting(arg)?.established", stand, timeout=3000)
    settle(page)
    open_variety(page, pick["short"])
    check("a planting with no day to sow, a stand in place, is still on the card, under the days", js(page, "const g = hook('seed-also'); return drawn(g) && !!g.querySelector('[data-hook=\"seed-planting\"][data-planting=\"' + arg + '\"]');", stand))
    js(page, "A.undo(); return null;")
    settle(page)
    if js(page, "return A.contentKey();") != k3: check("the stand made for the check is taken back", False)

    # ── seed on hand, then on order, counted against the days in date order; the first day it does not cover is the one that is said ──
    k4 = js(page, "return A.contentKey();")
    walk = js(page, """const r = SL.required(S.engine, { today: A.today() }).rows.find(x => x.variety && x.variety.id === arg && x.unit === 'seeds'), by = new Map();
      for (const it of r.items) { const k = it.start ? E.d2s(it.start) : 'undated'; by.set(k, (by.get(k) || 0) + it.amount); }
      const keys = [...by.keys()].sort(), need = keys.map(k => by.get(k)), hand = need[0] + Math.floor(need[1] / 2), order = Math.ceil(need[1] / 2) + need[2];
      A.editStock('Part on hand, part on order', (lib, ctx) => SL.addLot(SL.addLot(lib, { key: 'v:' + arg, unit: 'seeds', quantity: hand, status: 'usable', year: 2026 }, ctx), { key: 'v:' + arg, unit: 'seeds', quantity: order, status: 'ordered', year: 2027 }, ctx));
      let h = hand, o = order; const lacks = keys.map((k, i) => { const n = need[i], a = Math.min(h, n); h -= a; const b = Math.min(o, n - a); o -= b; return n - a - b; }), first = keys[lacks.findIndex(x => x > 0)];
      return { keys, lacks, waits: need.map((n, i) => i === 1 || i === 2), first: first ? E.s2d(first).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : null };""", pick["short"])
    settle(page)
    open_variety(page, pick["short"])
    seen = js(page, "await everyDay(); const ds = hooks('seed-day'); return { keys: ds.map(d => d.dataset.day), lacks: ds.map(d => Number((d.dataset.short.match(/seeds=([\\d.]+)/) || [])[1] || 0)), words: ds.map(d => d.querySelector('[data-hook=\"seed-day-word\"]').textContent), why: (hook('seed-card-why') || {}).textContent || '' };")
    check("seed on hand is counted before seed on order, against the days in date order", seen["keys"] == walk["keys"] and seen["lacks"] == walk["lacks"] and seen["words"][0] == "Enough" and seen["words"][1:3] == ["On order", "On order"], [seen, walk])
    check("the answer names the first day that what there is does not cover", walk["first"] and walk["first"] in seen["why"], [seen["why"], walk["first"]])
    js(page, "A.undo(); return null;")
    settle(page)
    if js(page, "return A.contentKey();") != k4: check("the lots made for the check are taken back", False)

    # ── seed and plugs both on order: the totals kept by unit, and "It came" receives both, in one step ──
    k2 = js(page, "return { key: A.contentKey(), undo: S.undo.length };")
    both = js(page, """const rs = rowsOf()[arg], s = rs.find(r => r.unit === 'seeds'), p = rs.find(r => r.unit === 'plants');
      A.editStock('Both on order', (lib, ctx) => SL.addLot(SL.addLot(lib, { key: 'v:' + arg, unit: 'seeds', quantity: Math.ceil(s.toSow) + 500, status: 'ordered', year: 2027 }, ctx), { key: 'v:' + arg, unit: 'plants', quantity: Math.ceil(p.toSow) + 7, status: 'ordered', year: 2027 }, ctx));
      LRFSeeds.select({ type: 'variety', id: arg }); await frame(); await frame();
      return { seeds: UI.num(Math.ceil(s.toSow) + 500), plants: UI.num(Math.ceil(p.toSow) + 7), said: stockSaid(), state: (part('answer') || { dataset: {} }).dataset.state, undo: S.undo.length };""", pick["plugs"])
    check("seeds and plants are kept apart: neither is added to the other", both["seeds"] in both["said"] and both["plants"] in both["said"], both)
    press(page, '[data-hook="seed-card-arrived"]')
    got = js(page, "const st = A.stockNow(); return { seeds: (st['v:' + arg + '|seeds'] || {}).onOrder, plants: (st['v:' + arg + '|plants'] || {}).onOrder, undo: S.undo.length };", pick["plugs"])
    check("seed and plugs both on order: It came counts both as on hand, in one step", both["state"] == "coming" and got["seeds"] == 0 and got["plants"] == 0 and got["undo"] == both["undo"] + 1, [both, got])
    js(page, "A.undo(); A.undo(); return null;")
    settle(page)
    if js(page, "return A.contentKey();") != k2["key"]: check("the orders made for the check are taken back", False)

    # ── covered once the order comes ──
    open_variety(page, pick["ordered"])
    o = js(page, "const s = rowsOf()[arg].find(r => r.unit === 'seeds'); return { state: (part('answer') || { dataset: {} }).dataset.state, why: hooks('seed-card-why').map(x => x.textContent).join(' '), came: drawn(hook('seed-card-arrived')), want: [UI.num(s.onOrder), UI.num(s.onHand + s.onOrder - s.toSow)] };", pick["ordered"])
    check("covered by an order: what is on order, what is to spare, and a key for when it comes", o["state"] == "coming" and all(x in o["why"] for x in o["want"]) and o["came"], o)
    k0 = js(page, "return A.contentKey();")
    press(page, '[data-hook="seed-card-arrived"]')
    rec = js(page, "return { onOrder: (A.stockNow()['v:' + arg + '|seeds'] || {}).onOrder, state: (part('answer') || { dataset: {} }).dataset.state, came: drawn(hook('seed-card-arrived')) };", pick["ordered"])
    check("It came counts the order as on hand: enough, and no key left to press", rec["onOrder"] == 0 and rec["state"] == "covered" and not rec["came"], rec)
    js(page, "A.undo(); return null;")
    settle(page)
    check("Undo puts it back on order", js(page, "return A.contentKey();") == k0)

    open_variety(page, pick["none"])
    z = js(page, "return { figs: figs(), answer: !!part('answer'), days: !!part('days'), lots: !!part('lots') };")
    check("a variety with no plantings has no answer and no days, and still takes a packet", z["figs"].get("plantings") == "0" and not z["answer"] and not z["days"] and z["lots"], z)

    # ── a packet entered: typed, or by what is left in it; one step, one lot, one Undo ──
    open_variety(page, pick["short"])
    stock = "(A.inventoryNow().lots || []).filter(l => !l.deleted)"
    k1 = js(page, f"return {{ key: A.contentKey(), lots: {stock}.length, undo: S.undo.length }};")
    page.fill("#scLotAmount", "a few")
    press(page, '[data-hook="seed-lot-add"]')
    bad = js(page, "return { same: A.contentKey() === arg, said: hook('seed-lot-say').textContent, kept: $('scLotAmount').value };", k1["key"])
    check("an amount that can't be read is not saved: it says so and stays to be mended", bad["same"] and bad["said"] and bad["kept"] == "a few", bad)
    page.fill("#scLotAmount", "32")
    page.keyboard.press("ArrowLeft")
    js(page, "A.editStock('Elsewhere', (lib, ctx) => SL.addLot(lib, { key: 'v:' + arg, unit: 'seeds', quantity: 5, status: 'usable' }, ctx)); return null;", pick["plugs"])
    settle(page)
    page.keyboard.type("9")
    typing = js(page, "return { value: $('scLotAmount').value, here: document.activeElement === $('scLotAmount') };")
    check("the list drawn again while a packet is typed keeps what was typed, and the cursor where it was", typing == {"value": "392", "here": True}, typing)
    js(page, "A.undo(); return null;")
    settle(page)
    page.fill("#scLotAmount", "321")
    settle(page)
    page.dblclick('[data-hook="seed-lot-add"]')
    settle(page)
    lot = js(page, f"const L = {stock}, l = L[L.length - 1]; return {{ n: L.length, key: l.key, q: l.quantity, life: SL.lifeOf(l), shown: hooks('seed-lot').some(x => x.closest('[data-lot]').dataset.lot === l.id), undo: S.undo.length, entry: !!hook('seed-lot-form'), hand: figs().onhand }};")
    check("a packet typed and saved, even by a double press, is one lot on hand in one step, and the card counts it", lot["n"] == k1["lots"] + 1 and lot["undo"] == k1["undo"] + 1 and lot["key"] == "v:" + pick["short"] and lot["q"] == 321 and lot["life"] == "usable" and lot["shown"] and lot["hand"] == "321" and not lot["entry"], lot)
    page.screenshot(path=str(shots / "lots.png"))
    press(page, '[data-hook="seeds-add-lot"]')
    press(page, '[data-key="size|other"]')
    page.fill("#scLotSize", "")
    page.locator("#scLotSize").type("1,000")
    settle(page)
    left = js(page, "return [...document.querySelectorAll('[data-key^=\"left|\"]')].map(b => [b.textContent, b.disabled]);")
    check("a packet size typed under Other wakes the pictures of what is left, each with its own amount", left == [["1,000", False], ["750", False], ["500", False], ["250", False], ["None", False]] and js(page, "return document.activeElement === $('scLotSize') && $('scLotSize').value;") == "1,000", left)
    press(page, '[data-hook="seed-lot-cancel"]')
    press(page, '[data-hook="seeds-add-lot"]')
    opened = js(page, "return document.activeElement === $('scLotAmount');")
    press(page, '[data-hook="seed-lot-cancel"]')
    check("Enter another packet opens ready to type, and Cancel adds nothing", opened and js(page, f"return !hook('seed-lot-form') && {stock}.length;") == k1["lots"] + 1)
    js(page, "A.undo(); return null;")
    settle(page)
    check("one Undo takes the packet back", js(page, "return A.contentKey();") == k1["key"])
    half = js(page, """const size = [...hook('seed-lot-form').querySelectorAll('[aria-label="In a full packet"] button')].map(b => Number(b.dataset.value)).find(x => x > 1); const at = (name, v) => hook('seed-lot-form').querySelector('[aria-label="' + name + '"] [data-value="' + v + '"]');
      await click(at('In a full packet', size)); await click(at('What is left in it', 0.5)); await click(at('Year on the packet', A.planYear() - 1)); return size;""")
    press(page, '[data-hook="seed-lot-add"]')
    by_look = js(page, f"const L = {stock}, l = L[L.length - 1]; return {{ n: L.length, q: l.quantity, size: l.packSize, year: String(l.year), want: String(A.planYear() - 1), marks: Object.keys(Object.values(A.inventoryNow().counts || {{}})[0]?.rows || {{}}).includes(l.id) }};")
    check("a half-full packet, pressed and not typed, holds half its size, with its year, and counts as counted", half and by_look["n"] == k1["lots"] + 1 and by_look["q"] == round(half / 2) and by_look["size"] == half and by_look["year"] == by_look["want"] and by_look["marks"], [half, by_look])
    js(page, "A.undo(); return null;")
    settle(page)

    # ── two old packets poured into one: which, what is in it now, what to write on it; one step, one Undo ──
    two = js(page, """A.editStock('Two old packets', (lib, ctx) => { let next = lib; for (const [quantity, year, lotNumber, germination] of [[20, 2025, '53616', 96], [64, 2026, '65785', 97]]) { next = SL.addLot(next, { key: 'v:' + arg, unit: 'seeds', quantity, year, lotNumber }, ctx); next = SL.updateLot(next, next.lots[next.lots.length - 1].id, { germination }, 'details', ctx); } return next; });
      await frame(); return { key: A.contentKey(), undo: S.undo.length, ids: SL.lotsFor(A.inventoryNow(), 'v:' + arg).map(l => l.id) };""", pick["short"])
    press(page, '[data-hook="seed-lot-cancel"]')   # with nothing on the shelf the place to enter a packet stood open
    press(page, '[data-hook="seed-pour-open"]')
    form = js(page, "return { on: hooks('seed-pour-lot').map(b => b.getAttribute('aria-pressed')), n: ($('scPourAmount') || {}).value, label: (hook('seed-pour-label') || {}).textContent };")
    check("of two packets both are ticked, their seeds are added up, and what to write on the packet is the older year, the lower germination and both lots", form["on"] == ["true", "true"] and form["n"] == "84" and all(x in form["label"] for x in ("2025", "96%", "53616", "65785")) and "2026" not in form["label"], form)
    press(page, f'[data-hook="seed-pour-lot"][data-lot="{two["ids"][0]}"]')
    press(page, '[data-hook="seed-pour-go"]')
    alone = js(page, "return { same: A.contentKey() === arg, said: (hook('seed-pour-say') || {}).textContent };", two["key"])
    press(page, f'[data-hook="seed-pour-lot"][data-lot="{two["ids"][0]}"]')
    if page.locator("#scPourAmount").count(): page.fill("#scPourAmount", "some")
    press(page, '[data-hook="seed-pour-go"]')
    unread = js(page, "return { same: A.contentKey() === arg, said: (hook('seed-pour-say') || {}).textContent, kept: ($('scPourAmount') || {}).value };", two["key"])
    check("one packet alone, or an amount that can't be read, is not poured: it says so, and what was typed stays", alone["same"] and alone["said"] and unread["same"] and unread["said"] and unread["kept"] == "some", [alone, unread])
    if page.locator("#scPourAmount").count():
        page.fill("#scPourAmount", "80")
        page.dblclick('[data-hook="seed-pour-go"]')
        settle(page)
    one = js(page, """const L = SL.lotsFor(A.inventoryNow(), 'v:' + arg); return { lots: L.map(l => [l.quantity, l.year, SL.percentOf(l)]), rows: hooks('seed-lot').length, hand: figs().onhand, undo: S.undo.length, form: !!hook('seed-pour') };""", pick["short"])
    check("poured, even by a double press: one packet of what was typed, in one step, and the card counts it", one["lots"] == [[80, 2025, 96]] and one["rows"] == 1 and one["hand"] == "80" and one["undo"] == two["undo"] + 1 and not one["form"], one)
    press(page, '[data-hook="seed-lot"]')
    inside = js(page, "return (hook('seed-lot-poured') || {}).textContent || '';")
    check("opened, the packet names each lot in it with its year and germination", all(x in inside for x in ("53616", "2025, 96%", "65785", "2026, 97%")), inside)
    page.screenshot(path=str(shots / "poured.png"))
    js(page, "A.undo(); return null;")
    settle(page)
    check("one Undo parts them again", js(page, "return A.contentKey();") == two["key"])
    js(page, "A.undo(); return null;")
    settle(page)

    # ── a lot changed where it stands: its amount, and a lot in a unit the plan does not count ──
    js(page, "A.editStock('Two lots', (lib, ctx) => SL.addLot(SL.addLot(lib, { key: 'v:' + arg, unit: 'seeds', quantity: 50000, status: 'usable', year: 2026 }, ctx), { key: 'v:' + arg, unit: 'g', quantity: 113.398, status: 'usable', year: 2026 }, ctx)); return null;", pick["short"])
    settle(page)
    open_variety(page, pick["short"])
    odd = js(page, "return { hand: figs().onhand, said: stockSaid(), stray: hooks('seed-lot-stray').length, ways: hooks('seeds-fix').length };")
    check("a lot by weight on a variety counted in seeds is not added in: it is named, with a way to put it right", odd["hand"] == "50,000" and "50,000" in odd["said"] and "113" not in odd["said"] and odd["stray"] == 1 and odd["ways"] >= 1, odd)
    edit = js(page, """const at = unit => (A.inventoryNow().lots || []).find(l => !l.deleted && l.key === 'v:' + arg && l.unit === unit), open = async id => { await click(document.querySelector('[data-lot="' + id + '"] [data-hook="seed-lot"]')); return hook('seed-lot-quantity'); }, u = S.undo.length;
      let box = await open(at('g').id); const raw = box.value; box.focus(); box.blur(); await frame(); const still = S.undo.length - u;
      box = await open(at('seeds').id); box.value = '25000'; box.dispatchEvent(new Event('change', { bubbles: true })); await frame(); await frame(); return { raw, still, now: at('seeds').quantity, steps: S.undo.length - u, hand: figs().onhand };""", pick["short"])
    check("a lot opens on its exact amount; leaving it as it was takes no step; a new count is one step", edit == {"raw": "113.398", "still": 0, "now": 25000, "steps": 1, "hand": "25,000"}, edit)
    js(page, "while (S.undo.length > arg) A.undo(); return null;", k1["undo"])
    settle(page)
    if js(page, "return A.contentKey();") != k1["key"]: check("the lots made for the check are taken back", False)

    # ── its details: Edit and Save change what the form's own Save changes ──
    press(page, '[data-hook="seed-card-details-open"]')
    own = js(page, "const v = eng.variety(arg), D = hooks('seed-card-detail'); return { n: D.length, bold: D.every(d => !!d.querySelector('b') === (d.dataset.held === 'own')), follows: D.some(d => d.dataset.held === 'follows'), code: !v.sku || D.some(d => d.dataset.held === 'own' && d.textContent === v.sku) };", pick["short"])
    check("its details show in bold what is the variety's own, and what follows its crop plainly", own["n"] >= 8 and own["bold"] and own["follows"] and own["code"], own)
    v0 = js(page, "return JSON.stringify(eng.variety(arg));", pick["short"])
    press(page, '[data-hook="seed-card-edit"]')
    press(page, '[data-hook="seed-card-form"] .btn:not(.primary)')
    check("Edit, then Cancel, changes nothing", js(page, "return JSON.stringify(eng.variety(arg));", pick["short"]) == v0 and not js(page, "return !!hook('seed-card-form');"))
    # the same edit through the variety's own form, as a sheet: what its Save writes is what the card's must write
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
    if not js(page, "return !!hook('seed-card-edit');"): press(page, '[data-hook="seed-card-details-open"]')
    press(page, '[data-hook="seed-card-edit"]')
    u0 = js(page, "return S.undo.length;")
    box = page.locator('[data-hook="seed-card-form"] input[name="seedsPerPacket"]')
    box.fill("77")
    js(page, "A.editStock('Elsewhere', (lib, ctx) => SL.addLot(lib, { key: 'v:' + arg, unit: 'seeds', quantity: 5, status: 'usable' }, ctx)); return null;", pick["plugs"])
    settle(page)
    page.keyboard.type("7")
    check("its details half typed are kept as the page is drawn again, and the keyboard stays in the box", box.input_value() == "777", box.input_value())
    js(page, "A.undo(); return null;")
    settle(page)
    press(page, '[data-hook="seed-card-save"]')
    ed = js(page, "const a = S.engine.variety(arg.v), b = JSON.parse(arg.f), keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])); return { keys, packet: a.seedsPerPacket, undo: S.undo.length, form: !!hook('seed-card-form') };", {"v": pick["short"], "f": by_form})
    check("Save changes what the variety form's Save changes and nothing else, in one step", by_form != v0 and ed["keys"] == [] and ed["packet"] == 777 and ed["undo"] == u0 + 1 and not ed["form"], ed)
    js(page, "A.undo(); return null;")
    settle(page)
    check("Undo gives the record back", js(page, "return JSON.stringify(eng.variety(arg));", pick["short"]) == v0)

    # ── by the keyboard: a control keeps the focus as the card is drawn again; closing goes back to the line it was opened from ──
    page.locator('[data-hook="seed-card-details-open"]').focus()
    page.keyboard.press("Enter")
    settle(page)
    kept = js(page, "return document.activeElement === hook('seed-card-details-open');")
    page.locator('[data-hook="seed-card-more"]').focus()
    page.keyboard.press("Enter")
    settle(page)
    menu = js(page, "const m = part('menu'); return m ? [...m.querySelectorAll('button')].map(b => b.dataset.hook) : [];")
    page.locator('[data-hook="swap-open"]').focus()
    js(page, "A.editStock('Elsewhere', (lib, ctx) => SL.addLot(lib, { key: 'v:' + arg, unit: 'seeds', quantity: 5, status: 'usable' }, ctx)); return null;", pick["plugs"])
    settle(page)
    again = js(page, "return { open: !!part('menu'), here: document.activeElement === hook('swap-open') };")
    check("the page drawn again leaves the card's open menu open, and the keyboard where it was in it", again == {"open": True, "here": True}, again)
    js(page, "A.undo(); return null;")
    settle(page)
    page.keyboard.press("Escape")
    settle(page)
    shut = js(page, "return { menu: !!part('menu'), card: !!card(), focus: document.activeElement === hook('seed-card-more') };")
    check("⋯ holds its page to read again, its photo and the swap; Escape shuts it and leaves the card open", "seeds-photo" in menu and "swap-open" in menu and ("seeds-read-again" in menu) == bool(head["url"]) and shut == {"menu": False, "card": True, "focus": True}, [menu, shut])
    press(page, '[data-hook="seed-card-close"]')
    check("the focus stays on what was pressed, and closing the card puts it on the variety's line", kept and js(page, "const l = document.activeElement.closest('[data-line]'); return !!l && l.dataset.variety === arg && !card();", pick["short"]), kept)
    page.keyboard.press("ArrowDown")
    settle(page)
    walked = js(page, "const all = lines(), i = all.findIndex(l => l.dataset.variety === arg), l = document.activeElement.closest('[data-line]'); return { next: !!l && l === all[i + 1], open: !!l && l.hasAttribute('data-on') && !!card() };", pick["short"])
    check("the down arrow opens the line under it", walked == {"next": True, "open": True}, walked)

    # ── nothing spills, at 1280, 1480, 1707 and 3440, with a day of several plantings open ──
    open_variety(page, pick["short"])
    if target: js(page, open_day + "return null;", target)
    spill = {}
    for w in (1280, 1480, 1707, 3440):
        page.set_viewport_size({"width": w, "height": 948})
        settle(page)
        spill[w] = js(page, """const c = card(), p = $('sdPanel'), cr = c.getBoundingClientRect(), pr = p.getBoundingClientRect(), side = el => { const b = el.getBoundingClientRect(); return b.right > cr.right + 0.5 || b.left < cr.left - 0.5; };
          return { inside: cr.right <= pr.right + 0.5 && cr.left >= pr.left - 0.5, out: [...c.querySelectorAll('*')].filter(el => el.getClientRects().length && side(el)).map(el => el.dataset.hook || String(el.className)).slice(0, 4), scroll: p.scrollWidth <= p.clientWidth && document.documentElement.scrollWidth <= innerWidth,
            cut: hooks('seed-planting-place').filter(el => el.scrollWidth > el.clientWidth + 0.5).map(el => el.textContent).slice(0, 4) };""")
    check("nothing on the card spills, and no planting's place is cut, at 1280, 1480, 1707 and 3440", all(s["inside"] and not s["out"] and s["scroll"] and not s["cut"] for s in spill.values()), spill)
    page.set_viewport_size({"width": WIDTH, "height": 948})
    settle(page)

    # ── the list: each choice counts what it shows, whatever the order, the search or the photos, and Short is what the order asks for ──
    js(page, "LRFSeeds.select(null); await frame(); return null;")
    same = js(page, """const u0 = S.undo.length, plain = SL.required(S.engine, { today: A.today() }).rows.filter(r => { if (r.variety || !(r.toSow > 0)) return false; const s = A.stockNow()['c:' + (r.crop && r.crop.id) + '|' + SL.stockUnit(r.unit)] || { onHand: 0, onOrder: 0 }; return r.toSow - s.onHand - s.onOrder > 0; });
      const show = async id => { await click(pill(id)); await frame(); return { n: counted(id), rows: lines().length }; }, sortBy = async id => { await click(document.querySelector('#sdHeadings [data-sort="' + id + '"]')); await frame(); }, out = { choices: {}, sorts: {} };
      const photos = async () => { const key = () => document.querySelector('[data-sd-tab="gallery"]'); if (!key()) { await click(hook('seeds-more')); await frame(); } await click(key()); await frame(); };   // a line of More in a narrower window
      for (const id of ['all', 'planted', 'tosow', 'short', 'ordered']) out.choices[id] = await show(id);
      out.stray = LRFSeeds.loose().filter(x => x.key === 'lots').reduce((n, x) => n + x.n, 0); out.choices.open = await show('open'); out.choices.open.rows += out.stray;
      const short = await show('short'); out.need = lines().filter(l => l.dataset.need).length; out.plain = plain.length;
      for (const id of ['name', 'crop', 'enough', 'supplier', 'days', 'plantings', 'first']) { await sortBy(id); out.sorts[id] = lines().length; }
      out.head = Number(($('sdFigs').querySelector('b') || {}).textContent.replace(/,/g, ''));
      const find = async q => { const el = $('sdSearch'); el.value = q; el.dispatchEvent(new Event('input', { bubbles: true })); await frame(); await frame(); return lines(); };
      if (plain.length) out.found = (await find(plain[0].crop.name)).some(l => l.dataset.need); await find('');
      LRFSeeds.openOrder(); await frame(); await frame(); const sheet = LRFSeedOrders.sheet(); out.order = sheet.lines + sheet.loose.length; await click(hook('orders-back')); await frame();
      // the seed half of a variety that is sown and bought in is covered: only its plants are still short, on a line of their own
      const seed = rowsOf()[arg.plugs].find(x => x.unit === 'seeds'), mine = () => lines().filter(l => l.dataset.variety === arg.plugs || l.dataset.altFor === arg.plugs);
      out.two = mine().length; A.editStock('Cover the seed', (lib, ctx) => SL.setOnHand(lib, 'v:' + arg.plugs, 'seeds', seed.toSow, ctx)); await frame(); await frame();
      out.after = { n: counted('short'), rows: lines().length, mine: mine().length, plants: mine().every(l => l.dataset.unit === 'plants' || l.dataset.variety) };
      while (S.undo.length > u0) A.undo(); await frame(); await frame();
      await photos(); out.photos = { short: lines().length }; out.photos.all = await show('all'); await photos();
      return { ...out, short };""", pick)
    check("each choice counts the lines it shows; so do every order, the photos and the head's own figure; and Short is what the order asks for",
          all(x["n"] == x["rows"] for x in same["choices"].values()) and set(same["sorts"].values()) == {same["short"]["n"]} and same["head"] == same["short"]["n"] == same["order"] == same["photos"]["short"] and same["photos"]["all"]["n"] == same["photos"]["all"]["rows"], same)
    check("a crop planted with no variety chosen is on the list while it is short, and is found by its name", same["plain"] > 0 and same["need"] == same["plain"] and same["found"], same)
    check("a variety both sown and bought in is two lines, each short on its own: covering its seed leaves its plants", same["two"] == 2 and same["after"]["n"] == same["after"]["rows"] == same["short"]["n"] - 1 and same["after"]["mine"] == 1, same)
    # the head names the first day that there is not seed for: with one variety left short, a lot that covers its first sowing alone moves the day on to its second
    soon = js(page, """const u0 = S.undo.length, day = d => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }), said = () => $('sdFigs').textContent;
      const need = SL.required(S.engine, { today: A.today() }).rows, short = () => Object.entries(rowsOf()).flatMap(([id, rs]) => rs.filter(r => r.short > 0).map(r => ({ id, ...r }))), days = r => [...new Set(r.items.map(i => +i.start))].sort((a, b) => a - b);
      const plain = Math.min(...need.filter(r => !r.variety && r.first).map(r => +r.first)), bare = new Set(short().filter(r => r.short === r.toSow).map(r => r.id + r.unit));   // a crop with no variety chosen can't be given seed: the one looked at is sown twice before it
      const one = need.find(r => r.variety && r.unit === 'seeds' && bare.has(r.variety.id + r.unit) && days(r).length > 1 && days(r)[1] < plain), [first, second] = days(one).map(t => new Date(t)), key = 'v:' + one.variety.id;
      A.editStock('All but one', (lib, ctx) => short().filter(r => r.id !== one.variety.id).reduce((l, r) => SL.setOnHand(l, 'v:' + r.id, r.unit, r.toSow, ctx), lib)); await frame(); await frame();
      const left = short().length, was = said();
      A.editStock('Its first day', (lib, ctx) => SL.addLot(lib, { key, unit: 'seeds', quantity: Math.ceil(one.items.filter(i => +i.start === +first).reduce((n, i) => n + i.amount, 0)), status: 'usable', year: 2026 }, ctx));
      await frame(); await frame(); const now = said(); while (S.undo.length > u0) A.undo(); await frame(); await frame();
      return { name: one.variety.name, left, first: day(first), second: day(second), was, now };""")
    check("the head's day is the first there is not seed for: seed for the first sowing alone moves it on to the second, and the variety is still short",
          soon["left"] == 1 and soon["first"] in soon["was"] and soon["second"] in soon["now"] and soon["first"] not in soon["now"], soon)

    # ── a packet of seed half entered, and the variety turned to plugs, or its crop to bulbs, under it: seed and bulbs are kept in the same unit ──
    turned = {}
    for to in ("plugs", "bulbs"):
        open_variety(page, pick["short"])
        k2 = js(page, "return S.undo.length;")
        press(page, '[data-key^="size|"]:not([data-key="size|other"])')
        press(page, '[data-key="left|0.5"]')
        js(page, """const id = arg[0], crop = S.engine.crop(S.engine.variety(id).cropId);
          A.commit('Started another way', arg[1] === 'bulbs' ? LRFCropData.howOps(S.engine, crop, 'bulb') : S.plan.plantings.filter(p => p.varietyId === id).map(p => ({ kind: 'planting', before: p, after: { ...p, startedFrom: 'plant' } })), { unchecked: true }); return null;""", [pick["short"], to])
        settle(page)
        was = js(page, "return { undo: S.undo.length, lots: (A.inventoryNow().lots || []).length, pictures: document.querySelectorAll('[data-hook=\"seed-lot-form\"] [data-key^=\"left|\"]').length };")
        press(page, '[data-hook="seed-lot-add"]')
        turned[to] = {**was, "steps": was["undo"] - k2, **js(page, "return { saved: (A.inventoryNow().lots || []).length - arg.lots, more: S.undo.length - arg.undo, said: (hook('seed-lot-say') || {}).textContent };", was)}
        js(page, "for (let n = S.undo.length - arg; n > 0; n--) A.undo(); await frame(); return null;", k2)
        settle(page)
    check("a packet of seed half entered is not saved as plugs or as bulbs when the variety becomes that under it", all(t["steps"] == 1 and not t["pictures"] and not t["saved"] and not t["more"] and t["said"] for t in turned.values()), turned)
    # Save the packet with the card's menu open: the first press saves, though the page is drawn between the pointer going down and coming up
    open_variety(page, pick["short"])
    press(page, '[data-key^="size|"]:not([data-key="size|other"])')
    press(page, '[data-key="left|0.5"]')
    press(page, '[data-hook="seed-card-more"]')
    lots = js(page, "return (A.inventoryNow().lots || []).length;")
    page.locator('[data-hook="seed-lot-add"]').hover()
    page.mouse.down()
    settle(page)
    page.mouse.up()
    settle(page)
    saved = js(page, "const out = { lots: (A.inventoryNow().lots || []).length, menu: !!hook('seed-card-menu') }; A.undo(); await frame(); return out;")
    check("with the card's menu open, one press on Save the packet saves it", saved == {"lots": lots + 1, "menu": False}, [lots, saved])

    fit = {}
    for w, h in ((1366, 900), (390, 844)):
        page.set_viewport_size({"width": w, "height": h})
        settle(page)
        full_planner(page)
        settle(page)
        js(page, "A.setView('seeds'); await frame(); await frame(); return null;")
        fit[w] = js(page, "return { cut: [...document.querySelectorAll('#sdHead button, #sdBar button')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent), side: document.documentElement.scrollWidth > innerWidth + 1 };")
        open_variety(page, pick["short"])
        press(page, '[data-hook="seed-card-more"]')
        fit[w]["off"] = js(page, "const r = hook('seed-card-menu').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth ? [] : [['the card', Math.round(r.left), Math.round(r.right)]];")
        js(page, "LRFSeeds.select(null); await frame(); await frame(); return null;")
        for name in ("seeds-add", "seeds-more"):
            press(page, f'[data-hook="{name}"]')
            fit[w]["off"] += js(page, "const r = document.querySelector('#sdHead .np-pop').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth ? [] : [[arg, Math.round(r.left), Math.round(r.right)]];", name)
        # with a menu open, the first press on another key is that key's own; the page is drawn between the pointer going down and coming up, as under a finger
        fit[w]["count"] = []
        for menu_open in (True, False):
            page.locator('[data-hook="count-seed"]').hover()
            page.mouse.down()
            settle(page)
            page.mouse.up()
            settle(page)
            fit[w]["count"].append(js(page, "const n = $('countPage').hidden ? 0 : $('countPage').querySelectorAll('[data-row]').length; LRFSeedCount.close(); return n;"))
            settle(page)
    page.set_viewport_size({"width": WIDTH, "height": 948})
    settle(page)
    check("no key of the page's head is cut, and nothing runs off the side, at 1366 and 390", all(not f["cut"] and not f["side"] for f in fit.values()), fit)
    check("Add, ⋯ and a card's ⋯ open whole on the screen, at 1366 and 390", all(not f["off"] for f in fit.values()), fit)
    check("with a menu open, one press on Count seed opens it, and it lists the packets the second time as the first", all(f["count"][0] == f["count"][1] > 0 for f in fit.values()), fit)

    loose_off = js(page, """A.setView('map'); await frame();
      const u0 = S.undo.length, lots = () => LRFSeeds.loose().filter(x => x.key === 'lots').map(x => x.n), before = lots();
      A.editStock('A lot by weight, with Seed closed', (lib, ctx) => SL.addLot(lib, { key: 'v:' + arg.short, unit: 'g', quantity: 5, status: 'usable', year: 2027 }, ctx));
      const during = lots(); while (S.undo.length > u0) A.undo(); return { before, during, after: lots() };""", pick)
    check("Loose ends names a lot that no line counts while Seed is closed, and drops it on Undo", loose_off == {"before": [], "during": [1], "after": []}, loose_off)

    check("nothing the check did is left in the plan", js(page, "return A.contentKey();") == pick["plan"])
    check("no error on the page", not errors, errors[:4])
    finish()

with sync_playwright() as pw:
    try:
        run(pw)
    except Exception as e:
        errors.append(repr(e)[:400]); check("the check ran to its end", False, repr(e)[:400]); finish()
