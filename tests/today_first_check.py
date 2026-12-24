"""Tasks with Today first (js/sowview.js; owner, Nov 30), in a real browser on the made-up farm, on a pretended May 5 of the plan's
year with nothing recorded, so that both halves hold work due today and a long run of late work:
  today's day view and This week put the Today group first, and what is late is one line under it, in the orange kept for late
  work, saying how many, its trays and the day it goes back to; a press opens its rows in place (the half's late tasks, oldest
  first, with Mark all done), another folds them, and each half stays as the grower left it while the page is open; with nothing
  due today one quiet line says so, with the Late line directly under it; another week or another day has no Late line;
  a delay the plan turns down is said on its row, once (Not delayed, what it would overlap, that nothing changed), with no
  message, nothing changed and nothing to undo; a late record that books ground twice says so second in its one answer, naming
  the pair and Loose ends; Upcoming weeks follows a later week on screen; a task planned later is put off from its own day;
  at 1707 × 960 both halves show Today above the fold, and on a 390 × 844 phone the title, the week, Today and its first two rows
  are on the first screen.
Every subject is found on the plan the page was given: nothing here names a crop, a variety, a bed or a number of any plan.
usage: python3 -I today_first_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1707, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as this check was written for; the card is the default since #175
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
# the page's clock: May 5 of the made-up farm's year, with nothing recorded, so that the early season is late
FAKE = "(() => { const R = Date, off = new R(2027, 4, 5, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, V = LRFSowView, T = LRFTrays, UI = LRFUI, $ = id => document.getElementById(id);"
       "const hook = n => document.querySelector('[data-hook=\"' + n + '\"]'), hooks = n => [...document.querySelectorAll('[data-hook=\"' + n + '\"]')];"
       "const now = A.today(), plus = (iso, n) => E.d2s(E.addDays(E.s2d(iso), n)), open = t => t.state === 'open' || t.state === 'part';"
       "const short = iso => { const d = E.s2d(iso); return UI.DAYS[d.getDay()] + ' ' + UI.day(d); }, list = half => document.querySelector('#swWrap .tk-list[data-half=\"' + half + '\"]');"
       "const lateOf = half => V.tasks().filter(t => t.half === half && open(t) && t.due < now), dueOf = half => V.tasks().filter(t => t.half === half && open(t) && t.due === now);"
       # trays as Trays to fill counts them: shared trays once, live trays whole, rockwool sheets as sheets
       "const fills = rows => { let trays = 0, sheets = 0; const seen = new Set(); for (const t of rows) { const l = t.line; if (!t.sow || l.kind === 'direct' || !open(t)) continue; if (l.kind === 'live') { trays += Math.ceil(l.trays - 1e-9); continue; } const b = l.batch; if (!b || b.medium === 'pots') continue; const g = l.group, k = g ? 'g' + g.id : 'b' + l.key; if (seen.has(k)) continue; seen.add(k); const n = Math.ceil((g ? g.trays : b.trays) - 1e-9); if (l.kind === 'rockwool') sheets += n; else trays += n; } return { trays, sheets }; };"
       "const nn = n => n.toLocaleString('en-US'), pl = (n, w) => nn(n) + ' ' + w + (n === 1 ? '' : 's');"
       "const tally = rows => { const f = fills(rows); return [nn(rows.length), f.trays ? pl(f.trays, 'tray') : '', f.sheets ? pl(f.sheets, 'rockwool sheet') : ''].filter(Boolean).join(' · '); };"
       "const ownOf = half => V.tasks().filter(t => t.half === half && t.due === now), leadOf = half => { const o = ownOf(half), n = o.filter(open).length; return { open: n, done: o.length - n, late: lateOf(half).length }; };"
       "const card = half => { const l = list(half), c = l.querySelector('[data-hook=\"tasks-count\"]'), j = l.querySelector('[data-hook=\"tasks-late-jump\"]'), f = l.querySelector('header .tk-ring .fill'); return { count: c ? c.textContent : null, jump: j ? j.textContent : null, ring: f ? f.style.strokeDashoffset : null }; };"
       "const tab = half => { const b = hooks('tasks-tab').find(x => x.dataset.half === half); return b ? { text: b.querySelector('small').textContent, dot: !!b.querySelector('[data-hook=\"tasks-tab-late\"]') } : null; };"
       "const lateLine = half => list(half) && list(half).querySelector('[data-hook=\"tasks-late\"]'), lateGroup = half => list(half) && list(half).querySelector('[data-hook=\"tasks-late-group\"]');"
       "const rowOf = key => hooks('tasks-row').find(r => r.dataset.line === key) || null;")
def js(page, body, arg=None):
    return page.evaluate("(arg) => { %s %s }" % (PRE, body), arg)
def settle(page, frames=2):
    page.evaluate(
        "(n) => new Promise(res => { const step = k => k <= 0 ? res() : requestAnimationFrame(() => step(k - 1)); step(n); })",
        frames,
    )
def wait_until(page, body, arg=None, timeout=5000):
    try:
        page.wait_for_function("(arg) => { %s return Boolean(%s); }" % (PRE, body), arg=arg, timeout=timeout)
        return True
    except Exception:
        return False
def wait_scroll_settled(page):
    page.evaluate("""() => new Promise(res => {
      const box = document.getElementById('swWrap')?.parentElement;
      if (!box) { requestAnimationFrame(() => requestAnimationFrame(res)); return; }
      let done = false, last = box.scrollTop, steady = 0, limit = 180;
      const finish = () => {
        if (done) return;
        done = true;
        box.removeEventListener('scrollend', onEnd);
        requestAnimationFrame(res);
      };
      const onEnd = () => finish();
      box.addEventListener('scrollend', onEnd, { once: true });
      const step = () => {
        if (done) return;
        const now = box.scrollTop;
        steady = Math.abs(now - last) < 0.5 ? steady + 1 : 0;
        last = now;
        if (steady >= 6 || --limit <= 0) finish();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(() => requestAnimationFrame(step));
    })""")
def snap(page): return js(page, "return { plan: JSON.stringify(S.plan), undo: S.undo.length };")
def late_line(page, half): return page.locator(f'.tk-list[data-half="{half}"] [data-hook="tasks-late"]')
# where each thing stands in a list, top to bottom: the Today group, the quiet line, the Late line, a later day's group
ORDER = """const l = list(arg), parts = [...l.querySelectorAll('.tk-sec, [data-hook="tasks-late"], [data-hook="tasks-none-today"], [data-hook="tasks-row"]')];
  return parts.map(e => e.dataset.hook === 'tasks-late' ? 'late' : e.dataset.hook === 'tasks-none-today' ? 'none' : e.dataset.hook === 'tasks-row' ? (e.closest('[data-hook="tasks-late-rows"]') ? 'laterow' : 'row:' + e.dataset.due) : 'sec:' + e.querySelector('.tk-sec-name').textContent);"""

def open_page(pw, width, height, phone=False, when=(4, 5)):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": width, "height": height}, is_mobile=phone, has_touch=phone, device_scale_factor=2 if phone else 1); ctx.add_init_script(FAKE.replace("2027, 4, 5,", "2027, %d, %d," % when)); page = ctx.new_page()
    ctx.add_init_script(SIDE_PANEL)
    # The app folder asks the network for its typefaces, and what reaches a machine decides what is measured here: in a stand-in
    # typeface a row is taller or shorter by tens of pixels (#127). They are given from the repository's own files, the ones the
    # built site serves, and a line below says that they were used.
    faces = Path(__file__).resolve().parent.parent
    sheet = (faces / "css/fonts.css").read_text().replace("url(../fonts/", "url(https://fonts.gstatic.com/own/")
    page.route("https://fonts.googleapis.com/**", lambda route: route.fulfill(status=200, content_type="text/css", body=sheet))
    page.route("https://fonts.gstatic.com/own/*", lambda route: route.fulfill(status=200, content_type="font/woff2", headers={"access-control-allow-origin": "*"}, body=(faces / "fonts" / route.request.url.rsplit("/", 1)[1]).read_bytes()))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup)
        wait_until(page, "!!document.querySelector('dialog[open] .btn.primary') || (S.plan.plantings.length > 600 && !A.isSample())", timeout=60000)
        if page.locator("dialog[open] .btn.primary").count():
            page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample() && (LRFApp.storage() === 'memory' || (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved')", timeout=60000)
    js(page, "A.setView('sow'); return null;")
    page.evaluate("async () => { await Promise.all([...document.fonts].map(f => f.load().catch(() => null))); await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }")
    return browser, page
OWN = """const t = document.getElementById('wkTitle'), row = document.querySelector('[data-hook="tasks-row"]');
  return { faces: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')), body: !!row && document.fonts.check(getComputedStyle(row).font) && /^"?Instrument Sans/.test(getComputedStyle(row).fontFamily), title: !!t && /^"?Instrument Sans/.test(getComputedStyle(t).fontFamily) };"""

def amount(n, unit):   # seed as the answers say it (js/sowview.js amountText), for seeds
    return "%s seed%s" % (f"{n:,}", "" if n == 1 else "s") if unit == "seeds" else None
# Lots of the subject's varieties, an older and a newer, given in that order the wrong way round (the newer first), so that
# "oldest first" is the year's doing and not the order they were made in. `case`: "covered" holds more than the plan's amount,
# "short" less. Returns what was given, a key at a time.
LOTS_GIVE = """const add = arg.reduce((l, a) => LRFSeedLib.addLot(LRFSeedLib.addLot(l, { key: a.key, unit: a.unit, quantity: a.new, status: 'usable', year: 2026 }, ctx), { key: a.key, unit: a.unit, quantity: a.old, status: 'usable', year: 2025 }, ctx), lib);"""
def farm_seed(page):
    """The made-up farm's 25 Sable Sprite seeds. The app folder ships its stock beside the plan; the backup the built site loads holds none."""
    if backup and not js(page, "return (A.stockNow()['v:v_named_m2zp87|seeds'] || {}).onHand || 0;"):
        js(page, "A.editStock('Farm seed', (lib, ctx) => LRFSeedLib.addLot(lib, { key: 'v:v_named_m2zp87', unit: 'seeds', quantity: 25, status: 'usable', year: 2026 }, ctx), 'check'); V.render(); return null;")
        settle(page)
def farm_stock(page):
    """All of the made-up farm's seed on hand, for checks that count a packet down (#777): the built site's backup holds none."""
    if backup and not js(page, "return ((S.plan.seedInventory || {}).lots || []).length;"):
        lots = json.loads((Path(__file__).resolve().parent / "farm/data/inventory.json").read_text())["lots"]
        js(page, "A.editStock('Farm seed', (lib, ctx) => arg.reduce((l, a) => LRFSeedLib.addLot(l, { key: a.key, unit: a.unit, quantity: a.quantity, status: 'usable', year: 2026 }, ctx), lib), 'check'); V.render(); return null;",
           [{k: a[k] for k in ("key", "unit", "quantity")} for a in lots if a.get("usable")])
        settle(page)
LOTS_OF = "const lotsOf = key => ((S.plan.seedInventory || {}).lots || []).filter(l => l.key === key && l.deleted !== true).map(l => ({ id: l.id, year: l.year, q: Number(l.quantity) }));"
def give_lots(page, subjects, case):
    keys = {}
    for s in subjects: keys.setdefault(s["key"], {"key": s["key"], "unit": s["unit"], "need": 0}); keys[s["key"]]["need"] += s["need"]
    plan = [{**k, "old": max(1, k["need"] // 3), "new": k["need"] * 2 if case == "covered" else max(1, k["need"] // 3)} for k in keys.values()]
    ok = js(page, "return A.editStock('Seed for the check', (lib, ctx) => { " + LOTS_GIVE + " return add; }, 'check') !== false;", plan)
    return plan, ok
def lots_drawn(plan, b0, b1):
    """Each key: what came off, against the plan's amount and what was on hand; no lot below zero; the older lot drawn first."""
    out = []
    for a, x0, x1 in zip(plan, b0, b1):
        had = sum(l["q"] for l in x0); took = had - sum(l["q"] for l in x1)
        o0 = next((l for l in x0 if l["year"] == 2025), None); n0 = next((l for l in x0 if l["year"] == 2026), None)
        o1 = next((l for l in x1 if o0 and l["id"] == o0["id"]), None); n1 = next((l for l in x1 if n0 and l["id"] == n0["id"]), None)
        out.append({"key": a["key"], "need": a["need"], "had": had, "took": took, "amount": abs(took - min(had, a["need"])) < 1e-6, "zero": all(l["q"] >= 0 for l in x1),
                    "oldest": bool(o0 and o1 and n0 and n1) and o0["q"] - o1["q"] == min(o0["q"], a["need"]) and (o1["q"] == 0 or n1["q"] == n0["q"])})
    return out

def seed_on_hand(page, SOWN):
    """Take seed off stock (#132) with seed of the subject's varieties on hand: the made-up farm holds none, so the lines before see
    only "none on hand". Mark all done on today's nursery work closes the sowings never recorded; their seed is taken off only on
    the press, on the day each was planned, the plan's own amount from the oldest lot first, as a step of its own."""
    sub = js(page, SOWN + """return [...quiet].map(id => { const p = S.engine.planting(id), s = LRFSeedLib.sowing(S.engine, p); return { id, key: s.key, unit: s.stockUnit, need: s.estimate, kind: s.kind, planned: E.d2s(s.planned) }; });""")
    check("seed on hand: today's nursery work closes sowings never recorded, all counted in seeds and planned before today, for the check", len(sub) >= 1 and all(s["unit"] == "seeds" and s["need"] > 0 and s["planned"] < js(page, "return now;") for s in sub), sub)
    if not sub: return
    for case in ("covered", "short"):
        plan, ok = give_lots(page, sub, case)
        before = js(page, LOTS_OF + "return { lots: arg.map(a => lotsOf(a.key)), plan: JSON.stringify(S.plan) };", plan)
        check(f"seed on hand [{case}]: each variety holds an older lot and a newer one", ok and all(len(l) == 2 for l in before["lots"]), before["lots"])
        js(page, "$('toast').classList.remove('show'); $('toast').textContent = ''; return null;")
        page.locator('.tk-list[data-half="nursery"] [data-hook="tasks-mark-all"]').first.click()
        settle(page)
        mid = js(page, LOTS_OF + "return { toast: $('toast').textContent, acts: [...$('toast').querySelectorAll('[data-hook=\"toast-action\"]')].map(b => b.textContent), lots: arg.map(a => lotsOf(a.key)), plan: JSON.stringify(S.plan) };", plan)
        check(f"seed on hand [{case}]: Mark all done says the sowings now count as done and their seed stays in stock, offers Undo and Take seed off stock, and no lot has moved",
              "seed stays in stock" in mid["toast"] and mid["acts"][:2] == ["Undo", "Take seed off stock"] and mid["lots"] == before["lots"], {"toast": mid["toast"], "acts": mid["acts"], "before": before["lots"], "after": mid["lots"]})
        page.locator('[data-hook="toast-action"]', has_text="Take seed off stock").click()
        settle(page)
        post = js(page, LOTS_OF + """return { toast: $('toast').textContent, acts: [...$('toast').querySelectorAll('[data-hook=\"toast-action\"]')].map(b => b.textContent), lots: arg.plan.map(a => lotsOf(a.key)), plan: JSON.stringify(S.plan),
          rec: arg.sub.map(w => { const p = S.engine.planting(w.id), u = ((p.workflow || {}).seedUse || []); return { id: w.id, day: (p.done || {})[w.kind] || null, planned: w.planned, date: p.date, need: w.need, used: u.reduce((n, x) => n + (Number(x.quantity) || 0), 0) }; }),
          dates: S.plan.plantings.map(p => p.id + '|' + p.date).join(',') };""", {"plan": plan, "sub": sub})
        check(f"seed on hand [{case}]: pressed, each sowing is recorded on the day it was planned, with the plan's own amount as its seed",
              all(r["day"] == r["planned"] and abs(r["used"] - r["need"]) < 1e-6 for r in post["rec"]), post["rec"])
        check(f"seed on hand [{case}]: the dates of the plan are as Mark all done left them: taking the seed off moves no planting",
              post["dates"] == js(page, "const P = JSON.parse(arg); return P.plantings.map(p => p.id + '|' + p.date).join(',');", mid["plan"]))
        drawn = lots_drawn(plan, before["lots"], post["lots"])
        check(f"seed on hand [{case}]: off the lots came the plan's amount, or all on hand where that is less; no lot is below zero; the older lot is drawn first", all(d["amount"] and d["zero"] and d["oldest"] for d in drawn), drawn)
        need = sum(a["need"] for a in plan); had = sum(sum(l["q"] for l in b) for b in before["lots"])
        if case == "covered": want, bad = [f"· {amount(need, 'seeds')} off stock"], ["not from a counted lot", "none on hand"]
        else: want, bad = [f"· {amount(had, 'seeds')} off stock · {amount(need - had, 'seeds')} not from a counted lot"], ["none on hand"]
        check(f"seed on hand [{case}]: the answer says what came off stock" + (" and nothing about seed not from a counted lot" if case == "covered" else " and what was not from a counted lot"),
              all(w in post["toast"] for w in want) and not any(b in post["toast"] for b in bad), {"want": want, "toast": post["toast"]})
        # once taken it cannot be taken twice: its answer offers Undo alone, and a button left anywhere is pressed to see
        left = page.locator('[data-hook="toast-action"], [data-hook="card-said-action"]', has_text="Take seed off stock")
        stays = left.count() > 0 and left.first.is_visible()
        if stays:
            left.first.click()
            settle(page)
        again = js(page, LOTS_OF + "return arg.map(a => lotsOf(a.key));", plan)
        check(f"seed on hand [{case}]: once taken, the offer is gone (its answer offers Undo alone) and no seed comes off a second time", post["acts"] == ["Undo"] and not stays and again == post["lots"], {"acts": post["acts"], "stays": stays})
        js(page, "A.undo(); return null;")
        settle(page)
        one = js(page, LOTS_OF + "return { plan: JSON.stringify(S.plan), lots: arg.map(a => lotsOf(a.key)) };", plan)
        check(f"seed on hand [{case}]: one Undo gives back the plan and the lots exactly as Mark all done left them", one["plan"] == mid["plan"] and one["lots"] == before["lots"])
        js(page, "A.undo(); return null;")
        settle(page)
        check(f"seed on hand [{case}]: a second Undo gives back the plan exactly as before Mark all done", snap(page)["plan"] == before["plan"])
        js(page, "A.undo(); return null;")   # and the lots the check gave
        settle(page)

def skipped_or_recorded(page, SOWN):
    """A sowing skipped, and one recorded, among the sowings today's nursery work would close: Mark all done neither says them nor
    offers their seed (the reviewer of #133)."""
    sub = js(page, SOWN + "return [...quiet].map(id => ({ id, kind: LRFSeedLib.sowing(S.engine, S.engine.planting(id)).kind, planned: E.d2s(LRFSeedLib.sowing(S.engine, S.engine.planting(id)).planned) }));")
    if not sub: return
    plan = snap(page)["plan"]
    js(page, "A.skipWork([{ id: arg[0].id, kind: arg[0].kind }], now); if (arg[1]) A.recordSowing(arg[1].id, { date: arg[1].planned }); return null;", sub[:2])
    settle(page)
    js(page, "$('toast').classList.remove('show'); $('toast').textContent = ''; return null;")
    page.locator('.tk-list[data-half="nursery"] [data-hook="tasks-mark-all"]').first.click()
    settle(page)
    got = js(page, "return { toast: $('toast').textContent, acts: [...$('toast').querySelectorAll('[data-hook=\"toast-action\"]')].map(b => b.textContent) };")
    n = len(sub) - min(2, len(sub))
    said = "%d sowing%s never recorded now count%s as done" % (n, "" if n == 1 else "s", "s" if n == 1 else "")
    check("a sowing skipped, and one recorded, among those today's nursery work closes: Mark all done says only the others, and offers their seed only where there are any",
          ("recorded today" in got["toast"] or "tasks recorded" in got["toast"]) and (said in got["toast"] if n else "never recorded" not in got["toast"]) and got["acts"][:2 if n else 1] == (["Undo", "Take seed off stock"] if n else ["Undo"]) and (n > 0 or "Take seed off stock" not in got["acts"]), {"want": said if n else None, **got})
    # Mark all done's own Undo, pressed in its answer; then the skip and the record taken back
    page.locator('#toast [data-hook="toast-action"]', has_text="Undo").first.click()
    settle(page)
    for _ in range(min(2, len(sub))):
        js(page, "A.undo(); return null;")
    settle(page)
    check("the plan is exactly as before the sowing was skipped and recorded", snap(page)["plan"] == plan)

def sowing_row(page, SOWN):
    """A sowing closed by later work and never recorded keeps an offer on its own Sowing row, panel and card (#140): the day it was
    planned (never after the later step), the plan's amount, Take off stock; recorded as Take seed off stock records it, with Undo and
    Take it back. Lots of the check's own; a sowing in grams made for it; a planting that is not grown from seed keeps its sentence."""
    SAID = "Counted as sown: later work is recorded. No seed was taken off stock for it."
    sub = js(page, SOWN + "const id = [...quiet][0]; if (!id) return null; const s = LRFSeedLib.sowing(S.engine, S.engine.planting(id)); return { id, key: s.key, need: s.estimate, planned: E.d2s(s.planned), said: short(E.d2s(s.planned)) };")
    check("the Sowing row: today's nursery work closes a sowing never recorded, for the check", sub, sub)
    if not sub: return
    start = snap(page)["plan"]; N = sub["need"]
    LOTS = "((S.plan.seedInventory || {}).lots || []).filter(l => l.key === arg && l.deleted !== true).map(l => Number(l.quantity))"
    ROW = """const c = document.querySelector('[data-sowing="' + arg + '"]'); return c ? { state: c.dataset.state, said: (hook('sow-later-said') || {}).textContent || '', note: (hook('sow-later-note') || {}).textContent || '', day: (hook('sow-later-date') || {}).value, max: (hook('sow-later-date') || {}).max, amount: (hook('sow-later-quantity') || {}).value,
      buttons: [...c.querySelectorAll('button')].map(b => b.textContent), text: c.innerText } : null;"""
    def panel():
        js(page, "A.setView('map'); A.select({ type: 'planting', id: arg }); $('toast').classList.remove('show'); return null;", sub["id"])
        settle(page)
    def press(sel):
        b = page.locator(sel)
        if b.count() and b.first.is_visible():
            b.first.click()
            settle(page)
            return True
        return False
    toast = lambda: js(page, "return $('toast').classList.contains('show') ? $('toast').textContent : '';")
    # 1 Mark all done: the answer offers, it is not pressed; with no lot on hand first
    js(page, "V.show(now); A.setView('sow'); return null;")
    settle(page)
    page.locator('.tk-list[data-half="nursery"] [data-hook="tasks-mark-all"]').first.click()
    settle(page)
    # 2 its row, panel
    panel(); r = js(page, ROW, sub["id"])
    check("the Sowing row, panel: after a later step closed it, it says it is counted as sown with no seed taken off stock, what is on hand, offers the day it was planned and the plan's amount, and one button, Take off stock",
          bool(r) and r["state"] == "later" and r["said"] == SAID and r["day"] == sub["planned"] and float(r["amount"]) == N and r["buttons"] == ["Take off stock"] and r["max"] == js(page, "return now;")
          # with no lot on hand, the note under it says so, in the open form's words
          and r["note"].startswith("No seeds on hand for ") and r["note"].endswith("so nothing comes off stock."), r)
    # 5 with no lot on hand: recorded, nothing off stock
    press('[data-hook="sow-later-take"]')
    t5 = toast(); d5 = js(page, "return LRFSeedLib.sowing(S.engine, S.engine.planting(arg)).done;", sub["id"])
    check("the Sowing row: with no seed on hand, Take off stock records the sowing on its planned day and says nothing came off stock",
          d5 == sub["planned"] and t5.startswith(f"1 sowing recorded on {sub['said']}, the day it was planned · nothing off stock: none on hand"), [d5, t5])
    js(page, "A.undo(); return null;")
    settle(page)
    # a lot of 100, then 3 pressed
    js(page, "A.editStock('Seed for the check', (lib, ctx) => LRFSeedLib.addLot(lib, { key: arg, unit: 'seeds', quantity: 100, status: 'usable', year: 2026 }, ctx), 'check'); return null;", sub["key"]); panel()
    press('[data-hook="sow-later-take"]')
    t3 = toast(); r3 = js(page, ROW, sub["id"]); l3 = js(page, "return " + LOTS + ";", sub["key"])
    check("the Sowing row: pressed, the sowing is recorded on the day it was planned with the plan's amount, said in Take seed off stock's words, and the row reads as a recorded sowing with Take it back",
          t3.startswith(f"1 sowing recorded on {sub['said']}, the day it was planned · {N:,} seeds off stock") and l3 == [100 - N] and bool(r3) and r3["state"] == "done" and "Take it back" in r3["buttons"] and SAID not in r3["text"], [t3, l3, r3])
    # 4 the answer's Undo, then Take it back from the row: each gives back the row's offer and the lot
    press('#toast [data-hook="toast-action"]')
    r4 = js(page, ROW, sub["id"]); l4 = js(page, "return " + LOTS + ";", sub["key"])
    press('[data-hook="sow-later-take"]'); press('[data-sowing] [data-hook="sow-back"]')
    r4b = js(page, ROW, sub["id"]); l4b = js(page, "return " + LOTS + ";", sub["key"])
    check("the Sowing row: Undo, and Take it back from the row, each put the lot back and the row back to its offer",
          l4 == [100] and bool(r4) and r4["state"] == "later" and r4["buttons"] == ["Take off stock"] and l4b == [100] and bool(r4b) and r4b["state"] == "later" and r4b["buttons"] == ["Take off stock"], [l4, r4, l4b, r4b])
    js(page, "A.undo(); A.undo(); return null;")   # the take-back and the record
    settle(page)
    # 6 a later step on an earlier day: a day after it refused in a sentence; 30 typed takes 30
    GIVE = "A.editStock('Seed for the check', (lib, ctx) => LRFSeedLib.addLot(lib, { key: arg, unit: 'seeds', quantity: 100, status: 'usable', year: 2026 }, ctx), 'check'); return null;"
    js(page, "A.undo(); A.undo(); A.recordWork([{ id: arg.id, kind: 'harden' }], { date: plus(now, -4) }); return null;", sub)   # the lot, Mark all done; the step four days ago
    js(page, GIVE, sub["key"]); panel()
    r6 = js(page, ROW, sub["id"])
    page.fill('[data-hook="sow-later-date"]', js(page, "return plus(now, -2);")); press('[data-hook="sow-later-take"]')
    t6 = toast(); d6 = js(page, "return LRFSeedLib.sowing(S.engine, S.engine.planting(arg)).done;", sub["id"])
    check("the Sowing row: its day can go no later than the later step's, and a day typed after it is refused in a sentence, with nothing recorded",
          bool(r6) and r6["max"] == js(page, "return plus(now, -4);") and d6 is None and "That is after the hardening off already recorded" in t6, [r6, d6, t6])
    page.fill('[data-hook="sow-later-date"]', sub["planned"]); page.fill('[data-hook="sow-later-quantity"]', "30"); press('[data-hook="sow-later-take"]')
    l6 = js(page, "return " + LOTS + ";", sub["key"])
    check("the Sowing row: an amount of 30 typed takes 30", l6 == [70], l6)
    js(page, "A.undo(); return null;"); panel()
    # a day of his own, neither the planned day nor the later step's: said as that day; a day of the year before: said with its year
    own = js(page, "return plus(arg, 15);", sub["planned"]); page.fill('[data-hook="sow-later-date"]', own); press('[data-hook="sow-later-take"]'); to = toast()
    js(page, "A.undo(); return null;"); panel()
    yb = js(page, "return E.d2s(E.addDays(E.s2d(arg), 2 - LRFSeedLib.YEAR_DAYS));", sub["planned"]); page.fill('[data-hook="sow-later-date"]', yb); press('[data-hook="sow-later-take"]'); ty = toast()
    js(page, "A.undo(); return null;"); panel()
    check("the Sowing row: a day of his own is said as that day and not as the day it was planned, and a day of the year before with its year",
          to.startswith(f"1 sowing recorded on {js(page, 'return short(arg);', own)} ·") and "the day it was planned" not in to and ty.startswith(f"1 sowing recorded on {js(page, 'return short(arg);', yb)}, {yb[:4]} ·"), [own, to, yb, ty])
    page.fill('[data-hook="sow-later-quantity"]', "0"); press('[data-hook="sow-later-take"]')
    t0 = toast(); d0 = js(page, "return LRFSeedLib.sowing(S.engine, S.engine.planting(arg)).done;", sub["id"])
    page.fill('[data-hook="sow-later-quantity"]', ""); press('[data-hook="sow-later-take"]')
    tb = toast(); lb = js(page, "return " + LOTS + ";", sub["key"])
    check("the Sowing row: 0 typed is refused in a sentence and nothing is recorded; the box emptied takes the plan's own amount and says it",
          d0 is None and t0.startswith("Nothing taken off stock: type the seed that was used") and f"· {N:,} seeds off stock" in tb and lb == [100 - N], [t0, d0, tb, lb])
    js(page, "A.undo(); A.undo(); A.undo(); return null;")   # the record, the lot, the earlier step
    settle(page)
    # the card, from the same code: Mark all done again, the card on
    js(page, GIVE, sub["key"]); js(page, "A.recordWork([{ id: arg, kind: 'harden' }], { date: plus(now, -4) }); return null;", sub["id"])
    js(page, "LRFCard.turn(true); return null;"); panel()
    if not js(page, "const r = document.querySelector('[data-hook=\"card-row\"][data-row=\"work\"]'); return !!r && r.classList.contains('open');"):
        press("[data-hook='card-row'][data-row='work'] .card-row-head")
    c = js(page, "const c = hook('card-sow'); return c ? { state: c.dataset.state, said: (hook('card-sow-later-said') || {}).textContent, amount: (hook('card-sow-later-quantity') || {}).value, buttons: [...c.querySelectorAll('button')].map(b => b.textContent) } : null;")
    cw = js(page, "return { when: (hook('card-sow-later-when') || {}).textContent, note: (hook('card-sow-later-note') || {}).textContent };")
    page.fill("[data-hook='card-sow-later-quantity']", "30"); press("[data-hook='card-sow-later-take']")
    c30 = js(page, "const c = hook('card-cal'); return { cal: c ? c.innerText : '', note: (hook('card-sow-later-note') || {}).textContent };")
    page.keyboard.press("Escape")
    settle(page)
    page.fill("[data-hook='card-sow-later-quantity']", "0"); press("[data-hook='card-sow-later-take']")
    c0 = js(page, "const c = hook('card-cal'); return { cal: c ? c.innerText : '', note: (hook('card-sow-later-note') || {}).textContent };")
    page.keyboard.press("Escape")
    settle(page)
    check("the Sowing row, card: its box says the day as planned, not as sown; the note says what is on hand and what 30 would leave, as the calendar says 30 used; 0 is said as refused, never as an amount",
          cw["when"] == "Planned " + js(page, "return LRFUI.day(E.s2d(arg));", sub["planned"]) and cw["note"].startswith("100 seeds on hand:")
          and "30 seeds used" in c30["cal"] and c30["note"] == "100 seeds on hand: 70 seeds left after this." and not re.search(r"· [\d,.]+ (seeds?|g) used", c0["cal"]) and c0["note"].startswith("Nothing taken off stock: type the seed that was used"), [cw, c30, c0])
    page.fill("[data-hook='card-sow-later-quantity']", "")
    press("[data-hook='card-sow-later-take']")
    says = js(page, "const s = hook('card-cal-says'); return s ? s.textContent : '';"); calsub = js(page, "const c = hook('card-cal'); return c ? c.innerText : '';")
    # the month the later step is in (the month buttons have no hook: found by their names); its days after the step not offered
    by = js(page, "return plus(now, -4);"); today_ = js(page, "return now;")
    HAS = "return !!document.querySelector('[data-hook=\"card-cal-day\"][data-day=\"' + arg + '\"]');"
    for _ in range(12):
        if js(page, HAS, by): break
        page.get_by_role("button", name="The month after").first.click()
        settle(page, 1)
    days = js(page, "return [...document.querySelectorAll('[data-hook=\"card-cal-day\"]')].filter(b => b.dataset.day >= arg.by && b.dataset.day <= arg.now).map(b => [b.dataset.day, b.disabled]);", {"by": by, "now": today_})
    after_ok = len([d for d in days if d[0] > by and not d[1]]) + (0 if [by, False] in days else 1)
    for _ in range(12):
        if js(page, HAS, sub["planned"]): break
        page.get_by_role("button", name="The month before").first.click()
        settle(page, 1)
    press(f"[data-hook='card-cal-day'][data-day='{sub['planned']}']")
    cs = js(page, "const s = hook('card-said'); return { said: s && !s.hidden ? s.textContent : '', lots: " + LOTS.replace("arg", "arg.key") + ", state: (hook('card-sow') || {}).dataset ? hook('card-sow').dataset.state : null };", sub)
    check("the Sowing row, card: the same sentence and amount, one Take off stock…; its calendar opens on the day it was planned and offers no day after the later step; picked, the card says it in the same words and the row reads as recorded",
          bool(c) and c["state"] == "later" and c["said"] == SAID and float(c["amount"]) == N and c["buttons"] == ["Take off stock…"] and "the day it was planned" in says and after_ok == 0 and len(days) == 5 and f"{N:,} seeds used" in calsub
          and cs["said"].startswith(f"1 sowing recorded on {sub['said']}, the day it was planned · {N:,} seeds off stock") and cs["lots"] == [100 - N] and cs["state"] == "done", [c, says, days, calsub, cs])
    press("[data-hook='card-said'] [data-hook='card-undo']")
    check("the Sowing row, card: the answer's Undo gives the lot back and the row its offer", js(page, "return " + LOTS + ";", sub["key"]) == [100] and js(page, "return (hook('card-sow') || { dataset: {} }).dataset.state;") == "later")
    js(page, "LRFCard.turn(false); A.undo(); A.undo(); return null;")   # the step four days ago, the lot
    settle(page)
    check("the Sowing rows leave the plan as they found it (seeds)", snap(page)["plan"] == start)
    # a sowing in grams: a live tray sown by weight, its flip written by a step (no control writes done.flip today); a lot of 20 g
    g = js(page, """const own = new Set((S.plan.crops || []).filter(c => c.micro).map(c => c.id)); for (const p of S.plan.plantings) { const r = S.engine.calc(p); if (!r || !r.rack || !own.has(p.cropId)) continue; const s = LRFSeedLib.sowing(S.engine, p); if (!s || s.done || s.sown || E.d2s(s.planned) >= now) continue;
      A.setLiveSow(p.cropId, { how: 'open', grams: 12.5 }); A.updatePlanting(p.id, { done: { flip: now } }, 'flip, for the check'); const t = LRFSeedLib.sowing(S.engine, S.engine.planting(p.id));
      A.editStock('Seed for the check', (lib, ctx) => LRFSeedLib.addLot(lib, { key: t.key, unit: 'g', quantity: 20, status: 'usable', year: 2026 }, ctx), 'check'); return { id: p.id, key: t.key, need: t.estimate, unit: t.unit, planned: E.d2s(t.planned), said: short(E.d2s(t.planned)) }; } return null;""")
    check("the Sowing row: a live tray sown by weight, its sowing closed by a flip, is a sowing in grams, for the check", bool(g) and g["unit"] == "g" and g["need"] > 20, g)
    if g:
        sub = g; panel(); rg = js(page, ROW, g["id"])
        press('[data-hook="sow-later-take"]'); tg = toast(); lg = js(page, "return " + LOTS + ";", g["key"])
        miss = round(g["need"] - 20, 6); fmt = lambda n: js(page, "return LRFUI.num(arg, arg < 10 ? 1 : 0) + ' g';", n)   # grams as the answer says them (js/sowview.js amountText): whole grams from 10 up
        check("the Sowing row, in grams: the same offer, the amount in grams, and pressed all 20 g on hand comes off and the rest is said not from a counted lot",
              bool(rg) and rg["state"] == "later" and rg["said"] == SAID and abs(float(rg["amount"]) - g["need"]) < 1e-6 and "(g)" in rg["text"].lower()
              and f"· 20 g off stock · {fmt(miss)} not from a counted lot" in tg and lg == [0], [rg, tg, lg])
        js(page, "A.undo(); A.undo(); A.undo(); A.undo(); return null;")   # the record, the lot, the flip, the tray's way
        settle(page)
    # two later steps, both before the planned sowing (pot up, then harden off): the first one's day is the default and the limit; the card's
    # box says it as what it is; and a sowing with seed use already on record (an older record, another device) is not offered
    two = js(page, """for (const p of S.plan.plantings) { const s = LRFSeedLib.sowing(S.engine, p), st = LRFWeek.steps(S.engine, p).map(x => x.kind), r = S.engine.calc(p);
        if (!s || s.unit !== 'seeds' || s.done || s.sown || s.prior > 0 || !st.includes('potup') || !st.includes('harden') || !r || S.engine.isPool(r.b) || E.d2s(s.planned) > now) continue;
        const pu = plus(E.d2s(s.planned), -4), hd = plus(E.d2s(s.planned), -2);
        if (A.recordWork([{ id: p.id, kind: 'potup' }], { date: pu }) && A.recordWork([{ id: p.id, kind: 'harden' }], { date: hd })) return { id: p.id, potup: pu, harden: hd, planned: E.d2s(s.planned) }; } return null;""")
    check("the Sowing row: a planting potted up and hardened off before its planned sowing, for the check", two, two)
    if two:
        sub = two; panel(); r2 = js(page, ROW, two["id"])
        js(page, "LRFCard.turn(true); return null;"); panel()
        if not js(page, "const r = document.querySelector('[data-hook=\"card-row\"][data-row=\"work\"]'); return !!r && r.classList.contains('open');"):
            press("[data-hook='card-row'][data-row='work'] .card-row-head")
        w2 = js(page, "return (hook('card-sow-later-when') || {}).textContent;"); press("[data-hook='card-sow-later-take']")
        s2 = js(page, "const s = hook('card-cal-says'), c = document.querySelector('[data-hook=\"card-cal-day\"][aria-current=\"date\"]'); return [s ? s.textContent : '', c ? c.dataset.day : null];")
        page.keyboard.press("Escape")
        settle(page)
        js(page, "LRFCard.turn(false); return null;")
        D = lambda iso: js(page, "return LRFUI.day(E.s2d(arg));", iso)
        check("the Sowing row: with two later steps before the planned sowing, the first one's day is the default and the limit; the card's box says the planned day and the potting up's, and its calendar opens on that day",
              bool(r2) and r2["day"] == two["potup"] and r2["max"] == two["potup"] and w2 == f"Planned {D(two['planned'])} · potting up {D(two['potup'])}" and s2[1] == two["potup"] and "the day of the step that followed" in s2[0], [r2, w2, s2])
        js(page, "A.updatePlanting(arg, { workflow: { ...(S.engine.planting(arg).workflow || {}), seedUse: [{ lotId: null, quantity: 5, unit: 'seeds', date: now, source: 'sowing', untracked: true }] } }, 'seed use, for the check'); return null;", two["id"]); panel()
        ru = js(page, ROW, two["id"])
        check("the Sowing row: a sowing with seed use already on record is not offered, and keeps today's sentence", bool(ru) and ru["state"] == "later" and "no longer counted as still to sow" in ru["text"] and ru["buttons"] == [], ru)
        # the same in the other unit (a live tray changed between cells and an open tray keeps its old lines), which `prior` does not count
        js(page, "A.undo(); A.updatePlanting(arg, { workflow: { ...(S.engine.planting(arg).workflow || {}), seedUse: [{ lotId: null, quantity: 2.5, unit: 'g', date: now, source: 'sowing', untracked: true }] } }, 'seed use in grams, for the check'); return null;", two["id"]); panel()
        rg2 = js(page, ROW, two["id"]); pr = js(page, "return LRFSeedLib.sowing(S.engine, S.engine.planting(arg)).prior;", two["id"])
        check("the Sowing row: a sowing in seeds with seed use on record in grams (which its own count of seed used passes over) is not offered either",
              pr == 0 and bool(rg2) and rg2["state"] == "later" and "no longer counted as still to sow" in rg2["text"] and rg2["buttons"] == [], [pr, rg2])
        js(page, "A.undo(); A.undo(); A.undo(); return null;")   # the seed use, the hardening off, the potting up
        settle(page)
    # closed by moving out alone, which the record's order rule does not hold against a sowing: a day typed after it is still refused
    mv = js(page, """for (const p of S.plan.plantings) { const s = LRFSeedLib.sowing(S.engine, p), st = LRFWeek.steps(S.engine, p).map(x => x.kind), r = S.engine.calc(p);
        if (!s || s.unit !== 'seeds' || s.done || s.sown || s.prior > 0 || !st.includes('move') || !r || S.engine.isPool(r.b) || E.d2s(s.planned) > plus(now, -3)) continue;
        if (A.recordWork([{ id: p.id, kind: 'move' }], { date: plus(now, -3) })) return { id: p.id, move: plus(now, -3) }; } return null;""")
    check("the Sowing row: a planting whose sowing was closed by moving out alone, for the check", mv, mv)
    if mv:
        sub = mv; panel(); page.fill('[data-hook="sow-later-date"]', js(page, "return plus(now, -1);")); press('[data-hook="sow-later-take"]')
        tm = toast(); dm = js(page, "return LRFSeedLib.sowing(S.engine, S.engine.planting(arg)).done;", mv["id"])
        check("the Sowing row: a day typed after the moving out that closed it is refused in a sentence, though the record's order rule does not hold moving out against a sowing; nothing is recorded",
              dm is None and tm.startswith(f"That is after the moving out already recorded for this planting ({mv['move']})"), [tm, dm])
        js(page, "A.undo(); return null;")
        settle(page)
    # a planting not grown from seed (bulbs, canes, plants) keeps the sentence it had, and offers nothing
    nb = js(page, """for (const p of S.plan.plantings) { const s = LRFSeedLib.sowing(S.engine, p); if (!s || s.unit === 'seeds' || s.unit === 'g' || s.done || s.sown) continue; const st = LRFWeek.steps(S.engine, p).find(x => x.kind !== s.kind && !x.seed && !x.done); if (!st) continue;
      if (A.recordWork([{ id: p.id, kind: st.kind }], { date: now })) return { id: p.id, unit: s.unit }; } return null;""")
    check("the Sowing row: a planting not grown from seed with later work recorded, for the check", nb, nb)
    if nb:
        js(page, "A.setView('map'); A.select({ type: 'planting', id: arg }); return null;", nb["id"])
        settle(page)
        rb = js(page, "const c = document.querySelector('[data-sowing=\"' + arg + '\"]'); return c ? { state: c.dataset.state, text: c.innerText, buttons: c.querySelectorAll('button').length } : null;", nb["id"])
        check("the Sowing row: a planting not grown from seed keeps today's sentence and offers nothing", bool(rb) and rb["state"] == "later" and "no longer counted as still to sow" in rb["text"] and rb["buttons"] == 0, [nb, rb])
        js(page, "A.undo(); return null;")
        settle(page)
    js(page, "A.select(null); A.setView('sow'); V.show(now); return null;")
    settle(page)

def run(pw):
    browser, page = open_page(pw, WIDTH, 960)
    base = js(page, "return { halves: ['nursery', 'field'].map(h => ({ half: h, late: lateOf(h).length, due: dueOf(h).length })), where: V.where(), recorded: S.plan.plantings.some(p => p.done && Object.keys(p.done).length) };")
    check("both halves hold work due today and work that is late on the pretended day, with nothing recorded, for the check", not base["recorded"] and base["where"]["day"] == js(page, "return now;") and all(h["late"] >= 3 and h["due"] >= 1 for h in base["halves"]), base)
    start = snap(page)

    # ── today's day view: Today first, Late one line under it ──
    for half in ("nursery", "field"):
        order = js(page, ORDER, half)
        today_at = order.index("sec:Today") if "sec:Today" in order else -1
        check(f"{half}: the Today group stands first and the Late line under its rows, with no late row shown while it is folded",
              today_at == 0 and order.count("late") == 1 and order.index("late") == len([x for x in order if x.startswith("row:")]) + 1 and all(x == "row:" + js(page, "return now;") for x in order[1:order.index("late")]) and "laterow" not in order, order[:8] + ["…"] + order[-3:])
    said = js(page, """return ['nursery', 'field'].map(h => { const b = lateLine(h), rows = lateOf(h); return { half: h, text: b ? b.textContent : null, want: 'Late' + tally(rows) + ' · since ' + short(rows[0].due), expanded: b && b.getAttribute('aria-expanded'),
      color: b && getComputedStyle(b.querySelector('.tk-sec-name')).color, orange: hook('tasks-day-late') ? getComputedStyle(hook('tasks-day-late')).backgroundColor : null, all: !!lateGroup(h).querySelector('[data-hook="tasks-mark-all"]') }; });""")
    check("the Late line says Late, how many and its trays as a group's line counts them, and the day it goes back to", all(s["text"] == s["want"] for s in said), said)
    check("the Late line is in the orange kept for what is late (the late dot on today in the week's strip)", all(s["color"] == s["orange"] and s["color"] not in ("rgb(0, 0, 0)", "") for s in said), said)
    check("folded, it holds no Mark all done and says it is folded", all(s["expanded"] == "false" and not s["all"] for s in said), said)
    fold = js(page, """const box = $('swWrap').parentElement; box.scrollTop = 0; return ['nursery', 'field'].map(h => { const l = list(h), sec = [...l.querySelectorAll('.tk-sec')].find(s => s.querySelector('.tk-sec-name').textContent === 'Today'), row = l.querySelector('[data-hook="tasks-row"]');
      return { half: h, sec: sec ? Math.round(sec.getBoundingClientRect().top) : null, row: row ? Math.round(row.getBoundingClientRect().bottom) : null, H: innerHeight }; });""")
    own = page.evaluate("() => { " + OWN + " }")
    check("the page is measured in the planner's own typeface, not in whatever stands in for it", own["body"] and own["title"] and "Instrument Sans" in own["faces"], own)
    if WIDTH >= 1280:
        check(f"at {WIDTH} wide both halves show Today and its first row above the fold", all(f["sec"] is not None and f["row"] is not None and f["row"] <= f["H"] for f in fold), fold)
    page.screenshot(path=str(shots / f"today-first-{WIDTH}.png"))
    # what leads is today's own work; what is late is said beside it, once, in the late orange, as the Late line counts it
    lead = js(page, """const L = ['nursery', 'field'].map(h => ({ h, ...leadOf(h), card: card(h), tab: tab(h), line: lateLine(h) ? lateLine(h).textContent : '' })), open_ = L.reduce((n, x) => n + x.open, 0), late = L.reduce((n, x) => n + x.late, 0), cell = hooks('tasks-day').find(x => x.dataset.day === now);
      return { L, range: $('tkRange').textContent, want: (open_ ? nn(open_) + ' to do' : 'all done') + ' · ' + nn(late) + ' late', cell: cell.querySelector('em').textContent, cellWant: nn(open_), dot: !!cell.querySelector('[data-hook="tasks-day-late"]'), late: (hook('tasks-range-late') || {}).textContent };""")
    check("today's figures lead: the head, today's cell, the tabs and each card count today's own work, and the late figure beside them is the Late line's own count",
          lead["range"].endswith(lead["want"]) and lead["cell"] == lead["cellWant"] and lead["dot"] and all(x["card"]["count"] == f"{x['done']} of {x['open'] + x['done']}" and x["tab"]["text"] == f"{x['open']} left" and x["tab"]["dot"] and x["card"]["jump"] == f"{x['late']:,} late" and x["line"].startswith(f"Late{x['late']:,} ·") for x in lead["L"]), lead)
    fillt = js(page, """const f = hook('tasks-trays-to-fill'), t = f ? f.querySelector('.tk-sec-n').textContent : '', want = fills(dueOf('nursery')); return { t, want, trays: (t.match(/([\\d,]+) trays?/) || [0, '0'])[1], sheets: (t.match(/([\\d,]+) rockwool sheets?/) || [0, '0'])[1], today: [...list('nursery').querySelectorAll('.tk-sec')].map(s => s.textContent).find(x => x.startsWith('Today')) };""")
    whole = js(page, """const f = hook('tasks-trays-to-fill'), n = f.querySelector('.tk-sec-n'), figs = [...n.querySelectorAll('.tk-fig')].map(e => e.textContent); return { text: n.textContent, figs, want: figs.join(' · ') };""")
    check("Trays to fill reads as its figures with a dot between each two, none run into the next", len(whole["figs"]) > 1 and whole["text"] == whole["want"] and all(re.fullmatch(r"[\d,.]+ [a-z][a-z ]*", x) for x in whole["figs"]), whole)
    check("while Late is folded, Trays to fill counts what Today lists, and Today's heading gives its count of jobs only (the trays said once)", fillt["t"] and int(fillt["trays"].replace(",", "")) == fillt["want"]["trays"] and int(fillt["sheets"].replace(",", "")) == fillt["want"]["sheets"] and fillt["want"]["trays"] + fillt["want"]["sheets"] > 0 and fillt["today"] and fillt["today"].startswith("Today" + js(page, "return nn(dueOf('nursery').length);") + "Mark all done"), fillt)
    seen = js(page, """return ['nursery', 'field'].map(h => { const l = list(h), sec = [...l.querySelectorAll('.tk-sec')].find(s => s.querySelector('.tk-sec-name').textContent === 'Today'), rows = [...l.querySelectorAll('[data-hook="tasks-row"]')], b = lateLine(h), y = e => e.getBoundingClientRect();
      return { h, ok: !!sec && rows.length > 0 && !!b && y(sec).bottom <= y(rows[0]).top + 1 && rows.every((r, i) => !i || y(rows[i - 1]).bottom <= y(r).top + 1) && y(rows[rows.length - 1]).bottom <= y(b).top + 1 }; });""")
    check("on screen, not only in the page's order: Today's heading, then its rows, then the Late line, top to bottom", all(x["ok"] for x in seen), seen)
    mh = js(page, "const b = [...list('nursery').querySelectorAll('[data-hook=\"tasks-mark-all\"]')][0]; return b ? Math.round(b.getBoundingClientRect().height) : 0;")
    check("Mark all done is as high as a control inside a card (28)", mh >= 28, mh)

    # ── a press opens Late in place, another folds it; it stays as the grower left it ──
    late_line(page, "field").click()
    settle(page)
    opened = js(page, """const g = lateGroup('field'), b = lateLine('field'), rows = g ? [...g.querySelectorAll('[data-hook="tasks-late-rows"] [data-hook="tasks-row"]')].map(r => r.dataset.line) : [], all = g && g.querySelector('[data-hook="tasks-mark-all"]');
      return { rows, want: lateOf('field').map(t => t.key), dues: lateOf('field').map(t => t.due), expanded: b.getAttribute('aria-expanded'), text: b.textContent, want2: 'Late' + tally(lateOf('field')) + ' · since ' + short(lateOf('field')[0].due), keys: all ? JSON.parse(all.dataset.keys) : null, nursery: lateLine('nursery').getAttribute('aria-expanded'), nurseryRows: lateGroup('nursery').querySelectorAll('[data-hook="tasks-row"]').length };""")
    check("pressed, Late opens in place: exactly the half's late tasks, oldest first, in the plan's own order", opened["expanded"] == "true" and opened["rows"] == opened["want"] and opened["dues"] == sorted(opened["dues"]) and len(opened["rows"]) >= 3, {k: opened[k] for k in ("expanded", "rows", "want")})
    check("opened, its line says the same, and field work has no Mark all done (#758)", opened["text"] == opened["want2"] and opened["keys"] is None, {k: opened[k] for k in ("text", "want2", "keys")})
    check("the other half's Late stays folded", opened["nursery"] == "false" and opened["nurseryRows"] == 0, opened)
    page.screenshot(path=str(shots / f"late-open-{WIDTH}.png"))
    js(page, "V.show(plus(now, 1)); return null;")
    settle(page)
    away = js(page, "return { late: hooks('tasks-late').length, day: V.where().day, want: plus(now, 1), rows: hooks('tasks-row').length };")
    check("another day has no Late line", away["late"] == 0 and away["day"] == away["want"] and away["rows"] > 0, away)
    js(page, "V.show(now); return null;")
    settle(page)
    back = js(page, "return { field: lateLine('field').getAttribute('aria-expanded'), nursery: lateLine('nursery').getAttribute('aria-expanded') };")
    check("back on today, each half's Late is as the grower left it", back == {"field": "true", "nursery": "false"}, back)
    late_line(page, "field").click()
    settle(page)
    shut = js(page, "const g = lateGroup('field'); return { expanded: lateLine('field').getAttribute('aria-expanded'), rows: g.querySelectorAll('[data-hook=\"tasks-row\"]').length, all: !!g.querySelector('[data-hook=\"tasks-mark-all\"]'), text: lateLine('field').textContent, want: 'Late' + tally(lateOf('field')) + ' · since ' + short(lateOf('field')[0].due) };")
    check("pressed again, Late folds: its rows and Mark all done are gone, and its line says the same", shut["expanded"] == "false" and shut["rows"] == 0 and not shut["all"] and shut["text"] == shut["want"], shut)
    check("opening and folding Late changed nothing in the plan", snap(page)["plan"] == start["plan"])
    # the head's late figure presses: on a computer it opens Late in each list that has any, and brings the first into view
    rl = page.locator('[data-hook="tasks-range-late"]')
    if rl.count():
        rl.first.click()
        wait_scroll_settled(page)
    hl = js(page, """const box = $('swWrap').parentElement.getBoundingClientRect(), of = h => { const b = lateLine(h), r = b.getBoundingClientRect(), first = lateGroup(h).querySelector('[data-hook="tasks-row"]'), f = first ? first.getBoundingClientRect() : null;
        return { open: b.getAttribute('aria-expanded'), top: Math.round(r.top), bottom: Math.round(r.bottom), first: f ? Math.round(f.top) : null }; };
      const n = of('nursery'), f = of('field'), high = n.top <= f.top ? n : f;
      return { tag: (hook('tasks-range-late') || {}).tagName, n, f, box: Math.round(box.top), H: innerHeight, highTop: high.top, highBottom: high.bottom };""")
    check("the head's late figure is a button: pressed, it opens Late in each list and brings the one that stands highest to the top, so that no list's oldest late row is left above the view under its line",
          hl["tag"] == "BUTTON" and hl["n"]["open"] == "true" and hl["f"]["open"] == "true" and abs(hl["highTop"] - hl["box"]) <= 2 and hl["highBottom"] <= hl["H"]
          and all(x["first"] is not None and x["first"] >= x["bottom"] - 1 for x in (hl["n"], hl["f"])) and hl["n"]["top"] != hl["f"]["top"], hl)
    for half in ("nursery", "field"):
        if js(page, "return lateLine(arg).getAttribute('aria-expanded');", half) == "true":
            late_line(page, half).click()
            settle(page)
    # the late figure beside today's opens Late and brings its line into view
    # (Nursery's, whose Late line stands below the first screen under today's rows)
    js(page, "$('swWrap').parentElement.scrollTop = 0; return null;")
    below = js(page, "return Math.round(lateLine('nursery').getBoundingClientRect().top) > innerHeight;")
    jl = page.locator('.tk-list[data-half="nursery"] [data-hook="tasks-late-jump"]')
    if jl.count():
        jl.click()
        wait_scroll_settled(page)
    jumped = js(page, "const b = lateLine('nursery'), r = b.getBoundingClientRect(); return { expanded: b.getAttribute('aria-expanded'), top: Math.round(r.top), bottom: Math.round(r.bottom), H: innerHeight };")
    check("the late figure beside today's opens Late and brings its line into view", below and jumped["expanded"] == "true" and 0 <= jumped["top"] and jumped["bottom"] <= jumped["H"], {"below": below, **jumped})
    if jumped["expanded"] == "true":
        late_line(page, "nursery").click()
        settle(page)
    js(page, "$('swWrap').parentElement.scrollTop = 0; return null;")
    late_line(page, "field").click()
    settle(page)
    # opened, the line is the head of what is being read: it stays at the top of the view, and folding from there leaves today in reach
    deep = js(page, """const rows = [...lateGroup('field').querySelectorAll('[data-hook="tasks-row"]')], r = rows[Math.min(59, rows.length - 1)]; r.scrollIntoView({ block: 'center' }); return rows.length;""")
    settle(page)
    held = js(page, "const b = lateLine('field').getBoundingClientRect(), box = $('swWrap').parentElement.getBoundingClientRect(); hit = document.elementFromPoint(Math.round(b.left + 24), Math.round(b.top + b.height / 2)); return { top: Math.round(b.top), box: Math.round(box.top), bottom: Math.round(b.bottom), H: innerHeight, hit: !!hit && !!hit.closest('[data-hook=\"tasks-late\"]') };")
    check("with its rows read far down, the Late line stays at the top of the view, above its rows: a press there reaches the line", deep >= 30 and abs(held["top"] - held["box"]) <= 2 and held["bottom"] <= held["H"] and held["hit"], {"rows": deep, **held})
    late_line(page, "field").click()
    settle(page)
    back2 = js(page, "const b = lateLine('field'), r = b.getBoundingClientRect(), rows = [...list('field').querySelectorAll('[data-hook=\"tasks-row\"]')], last = rows[rows.length - 1]; return { expanded: b.getAttribute('aria-expanded'), top: Math.round(r.top), bottom: Math.round(r.bottom), H: innerHeight, today: !!last && last.getBoundingClientRect().bottom > 0 };")
    check("folded from there, the Late line is in view with today's rows just above it", back2["expanded"] == "false" and 0 <= back2["top"] and back2["bottom"] <= back2["H"] and back2["today"], back2)
    # opened, Trays to fill takes the late sowings in
    js(page, "$('swWrap').parentElement.scrollTop = 0; return null;")
    late_line(page, "nursery").click()
    settle(page)
    fo = js(page, """const f = hook('tasks-trays-to-fill'), t = f ? f.querySelector('.tk-sec-n').textContent : '', want = fills([...dueOf('nursery'), ...lateOf('nursery')]); return { t, want, today: [...list('nursery').querySelectorAll('.tk-sec')].map(s => s.textContent).find(x => x.startsWith('Today')), todayWant: 'Today' + tally(dueOf('nursery')), trays: (t.match(/([\\d,]+) trays?/) || [0, '0'])[1], sheets: (t.match(/([\\d,]+) rockwool sheets?/) || [0, '0'])[1] };""")
    check("with Late open, Trays to fill takes the late sowings in, and Today's heading says its own trays, counted the same way", int(fo["trays"].replace(",", "")) == fo["want"]["trays"] and int(fo["sheets"].replace(",", "")) == fo["want"]["sheets"] and fo["want"]["trays"] > fillt["want"]["trays"] and bool(fo["today"]) and fo["today"].startswith(fo["todayWant"] + "Mark all done"), fo)
    late_line(page, "nursery").click()
    settle(page)
    # a fold pressed while a ticked row folds away answers at once; the tick was recorded in its press
    before_e = snap(page)
    key_e = js(page, "const t = dueOf('field')[0]; return t ? t.key : null;")
    page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(key_e)}] [data-hook="tasks-tick"]').click()
    settle(page, 1)
    late_line(page, "field").click()
    settle(page)
    e = js(page, "return { expanded: lateLine('field').getAttribute('aria-expanded'), done: !open(V.tasks().find(t => t.key === arg)), undo: S.undo.length };", key_e)
    check("Late pressed while a ticked row folds away opens at once, and the tick is recorded", e["expanded"] == "true" and e["done"] and e["undo"] == before_e["undo"] + 1, e)
    late_line(page, "field").click()
    settle(page)
    js(page, "A.undo(); return null;")
    settle(page)
    check("Undo gives back the plan exactly (the tick)", snap(page)["plan"] == before_e["plan"])

    # ── This week: Today, then Late, then the days after today ──
    page.locator('#tkMode [data-mode="week"]').click()
    settle(page)
    for half in ("nursery", "field"):
        order = js(page, ORDER, half)
        secs = [x for x in order if x.startswith("sec:") or x == "late"]
        check(f"{half}, This week: the Today group first, then the Late line, then the days after today", secs[:2] == ["sec:Today", "late"] and all(x.startswith("sec:") and x != "sec:Today" for x in secs[2:]), secs)
    wk = js(page, """const end = plus(T.monday(now), 6), f = hook('tasks-trays-to-fill'), t = f ? f.querySelector('.tk-sec-n').textContent : '', want = fills(V.tasks().filter(t => t.half === 'nursery' && open(t) && t.due >= now && t.due <= end)), today = fills(dueOf('nursery'));
      return { t, want, today, trays: +(t.match(/([\\d,]+) trays?/) || [0, '0'])[1].replace(/,/g, ''), sheets: +(t.match(/([\\d,]+) rockwool sheets?/) || [0, '0'])[1].replace(/,/g, '') };""")
    check("on This week, with Late folded, Trays to fill counts the rest of the week's sowings", wk["trays"] == wk["want"]["trays"] and wk["sheets"] == wk["want"]["sheets"] and (wk["want"]["trays"], wk["want"]["sheets"]) != (wk["today"]["trays"], wk["today"]["sheets"]), wk)
    js(page, "V.showWeek(plus(now, 7)); return null;")
    settle(page)
    nw = js(page, "return { late: hooks('tasks-late').length, week: V.where().week, want: plus(T.monday(now), 7), rows: hooks('tasks-row').length };")
    check("next week has no Late line", nw["late"] == 0 and nw["week"] == nw["want"] and nw["rows"] > 0, nw)
    js(page, "V.show(now); return null;")
    settle(page)

    # ── nothing due today: one quiet line, with the Late line directly under it ──
    before = snap(page)
    js(page, "A.skipWork(dueOf('field').flatMap(t => t.items()), now); return null;")
    settle(page)
    q = js(page, "const n = list('field').querySelector('[data-hook=\"tasks-none-today\"]'); return { text: n ? n.textContent : null, next: !!n && !!n.nextElementSibling && n.nextElementSibling.dataset.hook === 'tasks-late-group', due: dueOf('field').length, tab: tab('field').text };")
    check("with everything due today skipped, the half says one thing of it, on its tab and in one quiet line, and the Late line stands directly under it", q["due"] == 0 and q["text"] == "Nothing is left for today." and q["tab"] == "nothing left" and q["next"], q)
    js(page, "A.undo(); return null;")
    settle(page)
    # some of a list's work today skipped and the rest done, the other list all done: each list says its own, and the head says what is true of the day
    mixed = js(page, "const f = dueOf('field'), n = dueOf('nursery'); return { field: f.length, nursery: n.length };")
    if mixed["field"] >= 2 and mixed["nursery"] >= 1:
        js(page, "const f = dueOf('field'); A.recordWork(f.slice(0, 1).flatMap(t => t.items()), { date: now, follow: true }); A.skipWork(f.slice(1).flatMap(t => t.items()), now); A.recordWork(dueOf('nursery').flatMap(t => t.items()), { date: now, follow: true }); return null;")
        settle(page)
        mx = js(page, """const late = lateOf('nursery').length + lateOf('field').length, q = h => (list(h).querySelector('[data-hook="tasks-none-today"]') || {}).textContent || null;
          return { range: $('tkRange').textContent, want: 'nothing left · ' + nn(late) + ' late', field: tab('field').text, nursery: tab('nursery').text, qf: q('field'), qn: q('nursery'), due: dueOf('field').length + dueOf('nursery').length };""")
        js(page, "A.undo(); A.undo(); A.undo(); return null;")
        settle(page)
    else: mx = None
    check("with some of one list's work today skipped and the rest done, and the other list all done: the head says nothing left, the list with the skip says nothing left on its tab and in its quiet line, and the other says done",
          bool(mx) and mx["due"] == 0 and mx["range"].endswith(mx["want"]) and mx["field"] == "nothing left" and mx["qf"] == "Nothing is left for today." and mx["nursery"] == "done" and mx["qn"] == "Everything due today is done.", {**mixed, **(mx or {})})
    check("undoing those three steps puts the plan back", snap(page)["plan"] == before["plan"])
    # recorded early, the day before: the day view says the same as the week (Codex on #129)
    js(page, "A.recordWork(dueOf('field').flatMap(t => t.items()), { date: plus(now, -1), follow: true }); return null;")
    settle(page)
    q1 = js(page, "const n = list('field').querySelector('[data-hook=\"tasks-none-today\"]'); return { text: n ? n.textContent : null, due: dueOf('field').length };")
    js(page, "V.showWeek(T.monday(now)); return null;")
    settle(page)
    q1w = js(page, "const n = list('field').querySelector('[data-hook=\"tasks-none-today\"]'); return n ? n.textContent : null;")
    js(page, "A.undo(); V.show(now); return null;")
    settle(page)
    js(page, "A.recordWork([...dueOf('nursery'), ...dueOf('field')].flatMap(t => t.items()), { date: plus(now, -2), follow: true }); return null;")
    settle(page)
    a2 = js(page, """const L = ['nursery', 'field'].map(h => ({ h, ...leadOf(h), card: card(h), tab: tab(h), quiet: (list(h).querySelector('[data-hook="tasks-none-today"]') || {}).textContent })), late = L.reduce((n, x) => n + x.late, 0), cell = hooks('tasks-day').find(x => x.dataset.day === now);
      return { L, range: $('tkRange').textContent, want: 'all done · ' + nn(late) + ' late', cell: cell.querySelector('em').textContent, cellWant: '✓' };""")
    js(page, "A.undo(); return null;")
    settle(page)
    check("with all of today's work ticked on an earlier day, every figure says today is done: the head, today's cell (the tick alone, not the earlier day's number again), the tabs, full rings, and the quiet lines",
          a2["range"].endswith(a2["want"]) and a2["cell"] == a2["cellWant"] and all(x["open"] == 0 and x["done"] > 0 and x["card"]["count"] == f"{x['done']} of {x['done']}" and float(x["card"]["ring"] or 1) == 0 and x["tab"]["text"] == "done" and x["quiet"] == "Everything due today is done." for x in a2["L"]), a2)
    check("with today's work recorded early, on the day before, the day and the week both say everything due today is done", q1["due"] == 0 and q1["text"] == "Everything due today is done." and q1w == q1["text"], {**q1, "week": q1w})
    # with nothing late (the half's late work skipped the day before, through the page's own step, so that nothing is recorded today): today's work recorded the day before reads as done
    # for today, on the day as on the week; and with today's work put off, as nothing planned
    js(page, "A.skipWork(lateOf('field').flatMap(t => t.items()), plus(now, -1)); A.recordWork(dueOf('field').flatMap(t => t.items()), { date: plus(now, -1), follow: true }); return null;")
    settle(page)
    q3 = js(page, "const l = list('field'); return { late: lateOf('field').length, due: dueOf('field').length, done: !!l.querySelector('[data-hook=\"tasks-finished\"]'), none: !!l.querySelector('[data-hook=\"tasks-nothing-planned\"]'), quiet: !!l.querySelector('[data-hook=\"tasks-none-today\"]') };")
    check("with nothing late and today's work recorded on the day before, the day says the half is done for today, not that nothing is planned", q3["late"] == 0 and q3["due"] == 0 and q3["done"] and not q3["none"] and not q3["quiet"], q3)
    js(page, "A.undo(); return null;")
    settle(page)
    js(page, "A.delayWork(dueOf('field').flatMap(t => t.items()), plus(now, 1)); return null;")
    settle(page)
    q4 = js(page, "const l = list('field'); return { late: lateOf('field').length, due: dueOf('field').length, done: !!l.querySelector('[data-hook=\"tasks-finished\"]'), none: !!l.querySelector('[data-hook=\"tasks-nothing-planned\"]') };")
    check("with nothing late and nothing due today, the day says nothing is planned for today", q4["late"] == 0 and q4["due"] == 0 and q4["none"] and not q4["done"], q4)
    js(page, "A.undo(); A.undo(); return null;")
    settle(page)
    check("Undo gives back the plan exactly (nothing late)", snap(page)["plan"] == before["plan"])
    put = js(page, "const r = A.delayWork(dueOf('field').flatMap(t => t.items()), plus(now, 1)); return !!r && !r.refused;")
    settle(page)
    check("today's field work is put off to tomorrow through the page's own step, for the check", put)
    q2 = js(page, "const n = list('field').querySelector('[data-hook=\"tasks-none-today\"]'); return { text: n ? n.textContent : null, next: !!n && !!n.nextElementSibling && n.nextElementSibling.dataset.hook === 'tasks-late-group', rows: list('field').querySelectorAll('[data-hook=\"tasks-row\"]').length };")
    check("with nothing due today, the half says so in one quiet line, and the Late line stands directly under it", q2["text"] == "Nothing is due today." and q2["next"] and q2["rows"] == 0, q2)
    page.screenshot(path=str(shots / f"nothing-today-{WIDTH}.png"))
    if put:
        js(page, "A.undo(); return null;")
        settle(page)
    check("Undo gives back the plan exactly (nothing due today)", snap(page)["plan"] == before["plan"])

    # ── a delay the plan turns down is said on its row, once ──
    # looked for in a page of its own, so that whatever looking does cannot touch the plan the press is made on
    sb, sp = open_page(pw, WIDTH, 960)
    no = js(sp, """for (const t of V.tasks().filter(t => open(t) && t.due < now)) { const r = A.delayWork(t.items(), plus(now, 1), { quiet: true }); if (r && r.refused) return { key: t.key, half: t.half, why: r.refused }; if (r) A.undo(); } return null;""")
    sb.close()
    check("the plan has a late task the guard rails will not put off to tomorrow, for the check", no)
    if no:
        if js(page, "return lateLine(arg).getAttribute('aria-expanded');", no["half"]) == "false":
            late_line(page, no["half"]).click()
            settle(page)
        before = snap(page)
        js(page, "rowOf(arg).scrollIntoView({ block: 'center' }); return null;", no["key"])
        settle(page)
        js(page, "$('toast').classList.remove('show'); return null;")
        last0 = js(page, "return JSON.stringify(A.lastChange());")   # the message of the search's own Undo, put away: the answer looked for is the press's
        # the calendar no longer offers a day the save refuses (#759, delay_fit_check.py), so it is told the day fits: the save checks again, and answers
        js(page, "window.__ask = A.delayCheck; A.delayCheck = () => ({ ok: true, engine: S.engine, failed: [] }); return null;")
        dl = page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(no["key"])}] [data-hook="tasks-delay"]')
        if dl.count():
            dl.first.click()
            settle(page)
        quick = js(page, "const q = hook('tasks-quick'); return q ? { pick: q.dataset.pick, text: q.textContent, want: plus(now, 1) } : null;")
        check("a late task put off is offered tomorrow first", quick and quick["pick"] == quick["want"] and quick["text"].startswith("Tomorrow"), quick)
        if page.locator('[data-hook="tasks-quick"]').count():
            page.locator('[data-hook="tasks-quick"]').click()
            settle(page)
        ans = js(page, """const r = rowOf(arg.key), s = hooks('tasks-said'); return { n: s.length, here: !!r && s.length === 1 && r.contains(s[0]), text: s[0] ? s[0].textContent : '', toast: $('toast').classList.contains('show') ? $('toast').textContent : '', state: r && r.dataset.state, still: !!V.tasks().find(t => t.key === arg.key) && open(V.tasks().find(t => t.key === arg.key)),
          last: JSON.stringify(A.lastChange()), tick: !!r && !!s[0] && [...r.querySelectorAll('button')].every(b => { const x = b.getBoundingClientRect(), y = s[0].getBoundingClientRect(); return !x.width || x.right <= y.left || x.left >= y.right || x.bottom <= y.top || x.top >= y.bottom; }) };""", no)
        check("a delay the plan turns down is said on its row: Not delayed, the day asked, what it would overlap, and that nothing changed",
              ans["here"] and ans["text"].startswith("Not delayed to " + js(page, "return short(plus(now, 1));") + ": ") and no["why"] in ans["text"] and "would overlap" in ans["text"] and ans["text"].endswith("Nothing changed."), ans)
        check("it is said once: on the row, in no message, and not kept as the last change for a panel to say again", ans["n"] == 1 and ans["toast"] == "" and ans["last"] == last0, {**ans, "was": last0})
        check("the answer lies over no control of its row", ans["tick"], ans)
        js(page, "A.delayCheck = window.__ask; return null;")
        after = snap(page)
        check("nothing changed: the plan is as it was, the job is still late, and there is nothing new to undo", after["plan"] == before["plan"] and after["undo"] == before["undo"] and ans["still"] and ans["state"] == "open", {"undo": [before["undo"], after["undo"]], "state": ans["state"]})
        page.screenshot(path=str(shots / f"refused-{WIDTH}.png"))
        page.keyboard.press("Escape")
        settle(page)
        op = page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(no["key"])}] [data-hook="tasks-open"]')
        if op.count():
            op.first.click()
            settle(page)   # the next press, on the same row, which stays on screen
        gone = js(page, "return { said: hooks('tasks-said').length, row: !!rowOf(arg) };", no["key"])
        check("the answer goes with the next press on the page", gone["said"] == 0 and gone["row"], gone)
        late_line(page, no["half"]).click()
        settle(page)
        # the Map's side panel, opened on that planting within its eight seconds, does not say the refusal a second time (Codex on #129)
        js(page, "A.setView('map'); A.select({ type: 'planting', id: V.tasks().find(t => t.key === arg).line.members[0].p.id }); return null;", no["key"])
        settle(page)
        panel = js(page, "return hooks('panel-saved').filter(e => e.getClientRects().length).map(e => e.textContent);")
        check("the Map's side panel does not say the refused delay again", len(panel) > 0 and not any("Not changed" in t or no["why"] in t for t in panel), panel)
        js(page, "A.select(null); A.setView('sow'); V.show(now); return null;")
        settle(page)

    # ── a late record that books ground twice says so in its one answer ──
    before = snap(page)
    two = js(page, """const P = LRFPanels; for (const t of V.tasks().filter(t => open(t) && t.due < now && t.sow)) { const d = plus(t.due, 1); if (d >= now) continue;
        const pre = A.previewWork(t.items(), { date: d, follow: true }, {}); if (pre.overlaps === 1) return { key: t.key, half: t.half, due: t.due, day: d, n: P.settleCount(), ids: t.line.members.map(m => m.p.id) }; } return null;""")
    check("the plan has a late sowing that, recorded the day after it was due, books ground twice, for the check", two)
    if two:
        js(page, "V.show(now); return null;")
        settle(page)
        if js(page, "return lateLine(arg).getAttribute('aria-expanded');", two["half"]) == "false":
            late_line(page, two["half"]).click()
            settle(page)
        js(page, "rowOf(arg).scrollIntoView({ block: 'center' }); return null;", two["key"])
        settle(page)
        page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(two["key"])}] [data-hook="tasks-tick"]').first.click()
        settle(page)
        for _ in range(6):
            if page.locator(f'#tkPop [data-pick="{two["day"]}"]').count(): break
            page.locator('#tkPop [data-month="-1"]').click()
            settle(page, 1)
        page.locator(f'#tkPop [data-pick="{two["day"]}"]').click()
        settle(page)
        rec = js(page, """const P = LRFPanels, ids = arg.ids, parts = ($('toast').firstChild || {}).textContent || '';
          const pairs = []; for (const id of ids) { const p = S.engine.planting(id), r = S.engine.calc(p); for (const o of S.engine.conflicts(p, r)) if (!o.rest && o.p) pairs.push(A.cropLabel(p) + ' now overlaps ' + (A.cropLabel(o.p) === A.cropLabel(p) ? 'another planting of it' : A.cropLabel(o.p)) + ' in ' + A.bedLabel(S.engine.bedOf(p.bedId))); }
          return { text: parts, parts: parts.split(' · '), pairs, n: P.settleCount(), was: arg.n, said: hooks('tasks-said').length, state: ids.every(id => !!(LRFSeedLib.sowing(S.engine, S.engine.planting(id)) || {}).done) ? 'done' : 'open' };""", two)
        check("recorded late, the sowing is done and its one answer says so first", rec["state"] == "done" and len(rec["parts"]) > 1 and " sown " + js(page, "return short(arg);", two["day"]) + ", 1 day late" in rec["parts"][0], rec["parts"][:2])
        check("and says second what it now overlaps, and that it is one thing to settle, under Loose ends", any(rec["text"].startswith(rec["parts"][0] + " · " + p + ": one thing to settle, under Loose ends") for p in rec["pairs"]) and "To settle" not in rec["text"], {"said": rec["text"][:300], "pairs": rec["pairs"]})
        check("it is said once: no second notice, and Loose ends lists it", rec["said"] == 0 and sum("to settle" in p for p in rec["parts"]) == 1 and rec["n"] == rec["was"] + 1, rec)
        js(page, "A.undo(); return null;")
        settle(page)
        check("Undo gives back the plan exactly (the late record)", snap(page)["plan"] == before["plan"])

    # ── Upcoming weeks follows the week on screen, and a later task is put off from its own day ──
    js(page, "V.showWeek(plus(T.monday(now), 63)); return null;")
    settle(page)
    up = js(page, "const cur = T.monday(now), a = plus(cur, 63); return { weeks: hooks('tasks-upcoming-week').map(r => r.dataset.week), want: [1, 2, 3, 4].map(i => plus(a, 7 * i)), small: hooks('tasks-upcoming-week').map(r => r.querySelector('small').textContent) };")
    check("with a week nine weeks ahead on screen, Upcoming weeks lists the four weeks after it, each saying how far it is from this week", up["weeks"] == up["want"] and up["small"] == ["in 10 weeks", "in 11 weeks", "in 12 weeks", "in 13 weeks"], up)
    later = js(page, "const a = plus(T.monday(now), 63), t = V.tasks().find(t => open(t) && t.due >= a && t.due <= plus(a, 6) && rowOf(t.key)); return t ? { key: t.key, due: t.due, a: plus(t.due, 1) } : null;")
    check("that week holds a task still to do, for the check", later)
    if later:
        page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(later["key"])}] [data-hook="tasks-delay"]').first.click(force=True)
        settle(page)
        lq = js(page, "const q = hook('tasks-quick'); return q ? { pick: q.dataset.pick, text: q.textContent } : null;")
        check("a task planned weeks ahead, put off, is offered a day later than its own day, not tomorrow", lq and lq["pick"] == later["a"] and lq["text"].startswith("A day later"), {"quick": lq, "want": later["a"]})
        page.keyboard.press("Escape")
        settle(page)
    js(page, "V.show(plus(now, 63)); return null;")
    settle(page)
    upd = js(page, "const a = T.monday(plus(now, 63)); return { day: V.where().day, weeks: hooks('tasks-upcoming-week').map(r => r.dataset.week), want: [1, 2, 3, 4].map(i => plus(a, 7 * i)) };")
    check("with a day nine weeks ahead on screen, Upcoming weeks lists the four weeks after its week", upd["day"] == js(page, "return plus(now, 63);") and upd["weeks"] == upd["want"], upd)
    js(page, "V.show(now); return null;")
    settle(page)
    cur = js(page, "const cur = T.monday(now); return { weeks: hooks('tasks-upcoming-week').map(r => r.dataset.week), want: [1, 2, 3, 4].map(i => plus(cur, 7 * i)), first: hooks('tasks-upcoming-week')[0].querySelector('b').textContent };")
    check("on today, Upcoming weeks lists the four weeks after this one, the first called Next week", cur["weeks"] == cur["want"] and cur["first"] == "Next week", cur)
    js(page, "V.showWeek(plus(T.monday(now), -14)); return null;")
    settle(page)
    past = js(page, "const cur = T.monday(now); return { weeks: hooks('tasks-upcoming-week').map(r => r.dataset.week), want: [1, 2, 3, 4].map(i => plus(cur, 7 * i)), late: hooks('tasks-late').length };")
    check("on a week gone by, Upcoming weeks still lists the four after this one, and there is no Late line", past["weeks"] == past["want"] and past["late"] == 0, past)
    js(page, "V.show(now); return null;")
    settle(page)
    check("the plan is exactly as the check found it", snap(page)["plan"] == start["plan"])

    # ── a later step recorded counts a sowing never recorded as done (js/seedlib.js SOWN_KINDS): said, not silent ──
    # the plantings in today's nursery work, other than sowing, whose own sowing is late and was never recorded
    SOWN = """const late = new Set(lateOf('nursery').filter(t => t.sow).flatMap(t => t.items().map(i => i.id)));
      const quiet = new Set(dueOf('nursery').filter(t => !t.sow).flatMap(t => t.items().map(i => i.id)).filter(id => late.has(id)));"""
    sb = js(page, SOWN + " return { quiet: [...quiet], lateSow: lateOf('nursery').filter(t => t.sow).map(t => t.key), today: dueOf('nursery').length, plan: JSON.stringify(S.plan) };")
    check("today's nursery work holds a planting to harden off whose sowing is late and was never recorded, and three jobs or more, for the check", len(sb["quiet"]) >= 1 and sb["today"] >= 3, {k: sb[k] for k in ("quiet", "today")})
    js(page, "$('toast').classList.remove('show'); $('toast').textContent = ''; return null;")
    page.locator('.tk-list[data-half="nursery"] [data-hook="tasks-mark-all"]').first.click()
    settle(page)
    sa = js(page, """const gone = arg.filter(k => !lateOf('nursery').some(t => t.sow && t.key === k)); return { toast: $('toast').textContent, gone, left: V.tasks().filter(t => gone.includes(t.key)).flatMap(t => t.line.members.map(m => m.p.id)), due: dueOf('nursery').length };""", sb["lateSow"])
    n = len(sb["quiet"]); want = "%d sowing%s never recorded now count%s as done; %s seed stays in stock" % (n, "" if n == 1 else "s", "s" if n == 1 else "", "its" if n == 1 else "their")
    check("Mark all done on today's nursery work says how many sowings never recorded now count as done, and that their seed stays in stock, and not that nothing else moves",
          sa["due"] == 0 and want in sa["toast"] and "nothing else moves" not in sa["toast"], {"want": want, **sa})
    check("exactly the sowings of those plantings left Late, as many as the answer says", sorted(set(sa["left"]) & set(sb["quiet"])) == sorted(sb["quiet"]) and len(sa["gone"]) >= 1 and all(i in sb["quiet"] for i in sa["left"]), {"quiet": sb["quiet"], **sa})
    # the answer offers to take those sowings' seed off stock; not pressed, nothing changes (his word, Dec 1)
    acts = js(page, "return [...$('toast').querySelectorAll('[data-hook=\"toast-action\"]')].map(b => b.textContent);")
    check("its answer offers Take seed off stock beside Undo", acts[:2] == ["Undo", "Take seed off stock"], acts)
    LOTS = "const lots = ids => { const keys = new Set(ids.map(id => LRFSeedLib.sowing(S.engine, S.engine.planting(id)).key)); return ((S.plan.seedInventory || {}).lots || []).filter(l => keys.has(l.key || l.stockKey || l.varietyKey || '')).reduce((n, l) => n + (Number(l.quantity) || 0), 0); };"
    pre = js(page, LOTS + """return { plan: JSON.stringify(S.plan), lots: lots(arg), want: arg.map(id => { const p = S.engine.planting(id), s = LRFSeedLib.sowing(S.engine, p); return { id, day: [E.d2s(s.planned), now].sort()[0], kind: s.kind }; }) };""", sb["quiet"])
    page.locator('[data-hook="toast-action"]', has_text="Take seed off stock").click()
    settle(page)
    post = js(page, LOTS + """return { toast: $('toast').textContent, lots: lots(arg.ids), rec: arg.want.map(w => { const p = S.engine.planting(w.id), u = ((p.workflow || {}).seedUse || []); return { id: w.id, day: (p.done || {})[w.kind] || null, want: w.day, used: u.reduce((n, x) => n + (Number(x.quantity) || 0), 0) }; }), lateSow: lateOf('nursery').filter(t => t.sow).length };""", {"ids": sb["quiet"], "want": pre["want"]})
    n = len(sb["quiet"])
    check("pressed, each of those sowings is recorded on the day it was planned, its seed comes off the lots it was drawn from, and the answer says so",
          all(r["day"] and r["day"] == r["want"] for r in post["rec"]) and ("%d sowing%s recorded" % (n, "" if n == 1 else "s")) in post["toast"] and "off stock" in post["toast"]
          # with seed on hand it comes off the lots, never more than was used; with none, nothing comes off and the answer says the seed was not from a counted lot
          and (0 < pre["lots"] - post["lots"] <= sum(r["used"] for r in post["rec"]) + 1e-6 if pre["lots"] > 0 else post["lots"] == 0 and "none on hand" in post["toast"] and "not from a counted lot" in post["toast"])
          and all(r["used"] > 0 for r in post["rec"]), {"pre": pre["want"], **post, "lotsBefore": pre["lots"]})
    js(page, "A.undo(); return null;")
    settle(page)
    check("taking the seed off is a step of its own: one Undo gives back the plan as Mark all done left it", snap(page)["plan"] == pre["plan"])
    js(page, "A.undo(); return null;")
    settle(page)
    check("Undo gives back the plan exactly (Mark all done)", snap(page)["plan"] == sb["plan"])
    # ticked a week or more ahead, the question asked first says the same before anything is recorded
    ah = js(page, """const t = V.tasks().find(t => t.half === 'nursery' && !t.sow && open(t) && t.due >= plus(now, 7) && t.items().some(i => { const p = S.engine.planting(i.id), s = p && LRFSeedLib.sowing(S.engine, p); return s && !s.done && !s.sown; }));
      if (!t) return null; const n = new Set(t.items().filter(i => { const p = S.engine.planting(i.id), s = p && LRFSeedLib.sowing(S.engine, p); return s && !s.done && !s.sown; }).map(i => i.id)).size; V.show(t.due); return { key: t.key, n };""")
    check("a job planned a week or more ahead holds a planting whose sowing was never recorded, for the check", ah)
    if ah:
        js(page, "const r = rowOf(arg); if (r) r.scrollIntoView({ block: 'center' }); return null;", ah["key"])
        settle(page)
        page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(ah["key"])}] [data-hook="tasks-tick"]').click()
        settle(page)
        ask = js(page, "const a = hook('tasks-ahead-ask'); return a ? a.textContent : null;")
        n = ah["n"]; want2 = "%d sowing%s never recorded will count as done; %s seed stays in stock" % (n, "" if n == 1 else "s", "its" if n == 1 else "their")
        check("ticked ahead of its day, the question asked first says how many sowings never recorded will count as done, and not that nothing else moves", bool(ask) and want2 in ask and "nothing else moves" not in ask, {"want": want2, "ask": ask})
        page.locator('[data-hook="tasks-ahead-no"]').click()
        settle(page)
    # a later step recorded ahead of a sowing planned later still: taking the seed off records the sowing on the step's day, and says so
    early = js(page, """const t = V.tasks().find(t => t.half === 'nursery' && !t.sow && open(t) && t.due >= plus(now, 7) && t.items().length === 1 && t.items().some(i => { const p = S.engine.planting(i.id), s = p && LRFSeedLib.sowing(S.engine, p); return s && !s.done && !s.sown && E.d2s(s.planned) > now; }));
      if (!t) return null; V.show(t.due); return { key: t.key, id: t.items()[0].id, kind: LRFSeedLib.sowing(S.engine, S.engine.planting(t.items()[0].id)).kind, plan: JSON.stringify(S.plan) };""")
    check("a job planned a week or more ahead holds a planting whose sowing is planned after today and was never recorded, for the check", early)
    if early:
        js(page, "const r = rowOf(arg); if (r) r.scrollIntoView({ block: 'center' }); return null;", early["key"])
        settle(page)
        page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(early["key"])}] [data-hook="tasks-tick"]').click()
        settle(page)
        page.locator('[data-hook="tasks-ahead-yes"]').click()
        settle(page)
        page.locator('[data-hook="toast-action"]', has_text="Take seed off stock").click()
        settle(page)
        er = js(page, "const p = S.engine.planting(arg.id); return { toast: $('toast').textContent, day: (p.done || {})[arg.kind] || null };", early)
        check("taken off for a sowing planned after the step, the sowing is recorded on the step's day, and the answer says it is that day, not the day it was planned",
              er["day"] == js(page, "return now;") and "the day of the step that followed" in er["toast"] and "the day it was planned" not in er["toast"], er)
        js(page, "A.undo(); A.undo(); return null;")
        settle(page)
        check("Undo twice gives back the plan exactly (recorded ahead, seed taken off)", snap(page)["plan"] == early["plan"])
    js(page, "V.show(now); return null;")
    settle(page)
    # the calendars say it too, before a day is chosen: a late job's own ("When was it done?") and Mark all done's ("When were they done?")
    CLOSES = """const closes = items => new Set(items.filter(i => { const p = S.engine.planting(i.id), s = p && LRFSeedLib.sowing(S.engine, p); return s && (s.unit === 'seeds' || s.unit === 'g') && !s.done && !s.sown && !(s.failed && !s.done) && i.kind !== s.kind && !items.some(j => j.id === i.id && j.kind === s.kind) && !LRFWeek.skipOf(p, s.kind); }).map(i => i.id)).size;"""
    def said(n, ahead):
        return "%d sowing%s never recorded %s as done" % (n, "" if n == 1 else "s", "will count" if ahead else ("now counts" if n == 1 else "now count"))
    one = js(page, CLOSES + "const t = lateOf('nursery').find(t => !t.sow && closes(t.items()) > 0); return t ? { key: t.key, n: closes(t.items()) } : null;")
    check("a late nursery job, other than sowing, holds a planting whose sowing was never recorded, for the check", one)
    if one:
        js(page, "if (!lateLine('nursery') || lateLine('nursery').getAttribute('aria-expanded') !== 'true') lateLine('nursery').click(); const r = rowOf(arg); if (r) r.scrollIntoView({ block: 'center' }); return null;", one["key"])
        settle(page)
        page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(one["key"])}] [data-hook="tasks-tick"]').click()
        settle(page)
        rest = js(page, "return $('tkHint') ? $('tkHint').textContent : null;")
        page.locator('#tkPop [data-hook="tasks-quick"]').hover()
        settle(page)
        dh = js(page, "return $('tkHint') ? $('tkHint').textContent : null;")
        # it opens with its first choice in focus, whose own hint stands in place of the calendar's general one
        check("a late job's calendar says, on the choice it opens on and on the day pointed at, how many sowings never recorded will count as done",
              bool(rest) and said(one["n"], True) in rest and bool(dh) and said(one["n"], True) in dh, {"want": said(one["n"], True), "rest": rest, "day": dh})
        page.keyboard.press("Escape")
        settle(page)
    # field work is finished an area at a time (#758): the calendar is the one an area's button opens, for that button's jobs
    al = js(page, CLOSES + """if (lateLine('field').getAttribute('aria-expanded') !== 'true') lateLine('field').click();
      const all = [...lateGroup('field').querySelectorAll('[data-hook="tasks-area-all"]')], at = all.findIndex(b => closes(JSON.parse(b.dataset.jobs)) > 0);
      return at < 0 ? null : { at, n: closes(JSON.parse(all[at].dataset.jobs)) };""")
    check("the field's late work holds plantings whose sowing was never recorded, for the check", al and al["n"] > 0, al)
    if al and al["n"] > 0:
        js(page, "if (lateLine('field').getAttribute('aria-expanded') !== 'true') lateLine('field').click(); return null;")
        settle(page)
        page.locator('.tk-list[data-half="field"] [data-hook="tasks-late-group"] [data-hook="tasks-area-all"]').nth(al["at"]).click()
        settle(page)
        each = page.locator('[data-hook="tasks-mark-all-each"]')
        small = each.locator('small').text_content() if each.count() else None
        rest2 = js(page, "return $('tkHint') ? $('tkHint').textContent : null;")
        if each.count():
            each.hover()
            settle(page)
        dh2 = js(page, "return $('tkHint') ? $('tkHint').textContent : null;")
        n = al["n"]; short = "%d sowing%s %s as done" % (n, "" if n == 1 else "s", "counts" if n == 1 else "count")
        check("an area button's calendar says it on Each on the day it was due, on the choice it opens on and on the choice pointed at",
              bool(small) and short in small and bool(rest2) and said(n, True) in rest2 and bool(dh2) and dh2.startswith("Each on the day it was due") and said(n, True) in dh2, {"want": said(n, True), "small": small, "rest": rest2, "day": dh2})
        page.keyboard.press("Escape")
        settle(page)
        js(page, "if (lateLine('field').getAttribute('aria-expanded') === 'true') lateLine('field').click(); return null;")
        settle(page)
    js(page, "V.show(now); return null;")
    settle(page)
    check("the plan is exactly as the check found it, after the sowings said with later work", snap(page)["plan"] == start["plan"])
    seed_on_hand(page, SOWN)
    skipped_or_recorded(page, SOWN)
    sowing_row(page, SOWN)
    check("the plan is exactly as the check found it, after the Sowing rows", snap(page)["plan"] == start["plan"])
    check("the plan is exactly as the check found it, after the seed taken off stock with seed on hand", snap(page)["plan"] == start["plan"])
    browser.close()

    # ── Mar 10: nothing due today, a little late work: every figure says nothing is due, and nothing to fill stands above it ──
    browser, mp = open_page(pw, WIDTH, 960, when=(2, 10))
    m = js(mp, """const L = ['nursery', 'field'].map(h => ({ h, ...leadOf(h), card: card(h), tab: tab(h), quiet: (list(h).querySelector('[data-hook="tasks-none-today"]') || {}).textContent })), late = L.reduce((n, x) => n + x.late, 0);
      return { L, range: $('tkRange').textContent, want: 'nothing to do · ' + nn(late) + ' late', late, fill: !!hook('tasks-trays-to-fill') && hook('tasks-trays-to-fill').getClientRects().length > 0 };""")
    check("on a day with nothing due and late work, every figure says nothing is due today, and Trays to fill does not stand above it",
          m["late"] > 0 and m["range"].endswith(m["want"]) and not m["fill"] and all(x["open"] + x["done"] == 0 and x["card"]["count"] == "" and x["tab"]["text"] == "none due" and x["quiet"] == "Nothing is due today." for x in m["L"]), m)
    mp.screenshot(path=str(shots / f"mar10-{WIDTH}.png"))
    browser.close()

    # ── a phone on a day with late work in one list only, the other on screen: the head's late figure goes to the list that has it ──
    b0, p0 = open_page(pw, 390, 844, phone=True)
    one = js(p0, """const all = V.tasks(); for (let k = plus(now, -1); k >= now.slice(0, 4) + '-01-01'; k = plus(k, -1)) { const n = h => all.filter(t => t.half === h && open(t) && t.due < k && !t.before).length, a = n('nursery'), b = n('field');
        if ((a > 0) !== (b > 0)) return { day: k, with: a ? 'nursery' : 'field', without: a ? 'field' : 'nursery' }; } return null;""")
    b0.close()
    check("the plan has a day, before the pretended one, with late work in one list and none in the other, for the check", one)
    if one:
        b1, p1 = open_page(pw, 390, 844, phone=True, when=(int(one["day"][5:7]) - 1, int(one["day"][8:10])))
        p1.locator(f'#tkTabs [data-half="{one["without"]}"]').click()
        settle(p1)
        if p1.locator('[data-hook="tasks-range-late"]').count():
            p1.locator('[data-hook="tasks-range-late"]').first.click()
            wait_scroll_settled(p1)
        sw = js(p1, """const t = hooks('tasks-tab').find(x => x.getAttribute('aria-selected') === 'true'), b = lateLine(arg.with), r = b ? b.getBoundingClientRect() : null, tr = t ? t.getBoundingClientRect() : null;
          return { day: now, tab: t ? t.dataset.half : null, tabSeen: !!tr && tr.top >= 0 && tr.bottom <= innerHeight, rows: lateGroup(arg.with) ? lateGroup(arg.with).querySelectorAll('[data-hook="tasks-row"]').length : 0, open: b ? b.getAttribute('aria-expanded') : null, shown: b ? getComputedStyle(b.closest('.tk-list')).display !== 'none' : false, top: r ? Math.round(r.top) : null, bottom: r ? Math.round(r.bottom) : null, H: innerHeight, stale: V.tasks().filter(t => t.half === arg.without && open(t) && t.due < now).length };""", one)
        check(f"on a phone, with the list without late work on screen, the head's late figure goes to the list that has it: its tab chosen and still on screen to say which list this is, its Late line open and in view", sw["day"] == one["day"] and sw["tab"] == one["with"] and sw["tabSeen"] and sw["rows"] > 0 and sw["open"] == "true" and sw["shown"] and sw["top"] is not None and 0 <= sw["top"] and sw["bottom"] <= sw["H"] and sw["stale"] == 0, {**sw, **one})
        p1.screenshot(path=str(shots / "phone-late-other-list.png"))
        # and again, with that Late line left open: back on the list without late work, the press still goes to the other
        p1.locator(f'#tkTabs [data-half="{one["without"]}"]').click()
        settle(p1)
        back = js(p1, "const t = hooks('tasks-tab').find(x => x.getAttribute('aria-selected') === 'true'); return t ? t.dataset.half : null;")
        if p1.locator('[data-hook="tasks-range-late"]').count():
            p1.locator('[data-hook="tasks-range-late"]').first.click()
            wait_scroll_settled(p1)
        sw2 = js(p1, """const t = hooks('tasks-tab').find(x => x.getAttribute('aria-selected') === 'true'), b = lateLine(arg.with), r = b ? b.getBoundingClientRect() : null;
          return { tab: t ? t.dataset.half : null, open: b ? b.getAttribute('aria-expanded') : null, shown: b ? getComputedStyle(b.closest('.tk-list')).display !== 'none' : false, top: r ? Math.round(r.top) : null, bottom: r ? Math.round(r.bottom) : null, H: innerHeight };""", one)
        check("on a phone, back on the list without late work with the other's Late line left open, the head's late figure goes there again: its tab chosen, its Late line in view",
              back == one["without"] and sw2["tab"] == one["with"] and sw2["open"] == "true" and sw2["shown"] and sw2["top"] is not None and 0 <= sw2["top"] and sw2["bottom"] <= sw2["H"], {"back": back, **sw2, **one})
        b1.close()
        # a narrow phone, where the late figure wraps to a line of its own under the day's button: the day's button keeps its whole box
        b2, p2 = open_page(pw, 320, 568, phone=True, when=(int(one["day"][5:7]) - 1, int(one["day"][8:10])))
        nar = js(p2, """const late = hook('tasks-range-late'), date = $('tkDate'), range = $('tkRange'); range.style.display = 'block'; range.style.maxWidth = '230px';   // narrow enough to wrap on any machine
          const a = date.getBoundingClientRect(), b = late.getBoundingClientRect(); let pts = 0, mine = 0;
          for (let x = Math.ceil(Math.max(a.left, b.left)) + 2; x < Math.floor(Math.min(a.right, b.right)) - 2; x += 2) for (let y = Math.ceil(Math.max(a.top, b.top)) + 2; y < Math.floor(Math.min(a.bottom, b.bottom)) - 2; y += 2) { pts++; const e = document.elementFromPoint(x, y); if (e && e.closest('#tkDate')) mine++; }
          return { pts, mine, under: Math.round(b.top) < Math.round(a.bottom) && Math.round(late.getClientRects()[0].top) >= Math.round(a.top), date: [Math.round(a.top), Math.round(a.bottom)], late: [Math.round(b.top), Math.round(b.bottom)] };""")
        check("on a narrow phone, with the late figure wrapped under the day's button, every point the two share presses the day's button", nar["pts"] > 0 and nar["mine"] == nar["pts"], nar)
        p2.screenshot(path=str(shots / "phone-320-late-under-date.png"))
        b2.close()

    # ── phones: 375 × 667 and 390 × 844 ──
    for (pw_w, pw_h, rows_wanted) in ((375, 667, 1), (390, 844, 2)):
        browser, pp = open_page(pw, pw_w, pw_h, phone=True)
        tag = f"{pw_w} × {pw_h}"
        pown = pp.evaluate("() => { " + OWN + " }")
        check(f"on a {tag} phone too, the page is measured in the planner's own typeface", pown["body"] and pown["title"], pown)
        if pw_w == 390:
            sizes = js(pp, """const f = [...hooks('tasks-trays-to-fill')].find(x => x.getClientRects().length), s = f ? [...f.querySelectorAll('span')].filter(x => /\\d/.test(x.textContent) && x.querySelector('b')) : [];
              return { n: s.length, tags: s.filter(x => { const c = getComputedStyle(x); return c.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(c.paddingLeft) > 0; }).length };""")
            check("on a phone the tray sizes under Trays to fill are words, not tags", sizes["n"] >= 1 and sizes["tags"] == 0, sizes)
        for half in ("nursery", "field"):
            pp.locator(f'#tkTabs [data-half="{half}"]').click()
            settle(pp)
            ph = js(pp, """const box = $('swWrap').parentElement; box.scrollTop = 0; const l = list(arg.half), H = innerHeight;
              const sec = [...l.querySelectorAll('.tk-sec')].find(s => s.querySelector('.tk-sec-name').textContent === 'Today'), rows = [...l.querySelectorAll('[data-hook="tasks-row"]')].slice(0, arg.n), b = r => Math.round(r.getBoundingClientRect().bottom);
              // a row carrying a single-line warning flag (seed short / on order / bed held) adds one ~21 px line under its detail (#677); on 375 × 667 check the row's own body stays on the first screen
              const rowBottom = r => { const f = r.querySelector('.tk-flag'); return Math.round(r.getBoundingClientRect().bottom - (f ? f.getBoundingClientRect().height + 4 : 0)); };
              // what a grower reads, on any machine: each figure of Trays to fill and of the Late line lies whole on one line; the label is
              // on the first line; the sizes start after a break of their own. (Wholeness and order, no bound in pixels.)
              const one = e => { const r = [...e.getClientRects()].filter(x => x.width > 0); return r.length > 0 && r.every(x => Math.abs(x.top - r[0].top) < 1); };
              const fill = l.querySelector('[data-hook="tasks-trays-to-fill"]'), name = fill && fill.querySelector('.tk-sec-name'), figs = fill ? [...fill.querySelectorAll('.tk-fig')] : [], sizes = fill && fill.querySelector('.tk-fill-sizes');
              const headFigs = fill ? [...fill.querySelectorAll('.tk-fill-head .tk-fig')] : [], firstTop = headFigs.length ? headFigs[0].getClientRects()[0].top : 0, headBottom = Math.max(0, ...headFigs.flatMap(e => [...e.getClientRects()].map(r => r.bottom)), name ? name.getBoundingClientRect().bottom : 0);
              const lateN = l.querySelector('[data-hook="tasks-late"] .tk-sec-n'), lateFigs = lateN ? [...lateN.querySelectorAll('.tk-fig')].filter(e => e.getClientRects().length) : [];
              const nh = name ? (one(name) && Math.abs(name.getBoundingClientRect().top - firstTop) < 12 ? 1 : 2) : 0;
              const lateBtn = lateN && lateN.closest('[data-hook="tasks-late"]'), lateOk = !lateN || (lateFigs.length > 0 && one(lateN) && !/tray|sheet/.test(lateN.innerText) && lateN.getBoundingClientRect().right <= lateBtn.getBoundingClientRect().right + 1);
              // and whatever the width: squeezed to a narrow block, still no figure breaks inside itself
              let squeezed = true; if (fill) { const w = fill.style.width; fill.style.width = '150px'; squeezed = figs.every(one); fill.style.width = w; }
              // and the sizes' break is their own, not the luck of a full line: with room for everything on one line, they still start under the figures
              // (where the words happen to fill the first line, sizes that merely run on land on the next line too, and nothing would tell the two apart)
              let ownBreak = true; if (fill && sizes) { const w = fill.style.width, mw = fill.style.maxWidth; fill.style.maxWidth = 'none'; fill.style.width = '1400px';
                const hb = Math.max(0, ...headFigs.flatMap(e => [...e.getClientRects()].map(r => r.bottom)), name ? name.getBoundingClientRect().bottom : 0), wide = fill.getBoundingClientRect().width;
                ownBreak = wide > 1000 && headFigs.every(e => Math.abs(e.getClientRects()[0].top - headFigs[0].getClientRects()[0].top) < 1) && sizes.getBoundingClientRect().top >= hb - 1; fill.style.width = w; fill.style.maxWidth = mw; }
              const flows = (!fill || (figs.length > 1 && figs.every(one) && squeezed && ownBreak && !!sizes && sizes.getBoundingClientRect().top >= headBottom - 1)) && lateOk;
              return { phone: document.body.classList.contains('phone'), jobs: dueOf(arg.half).length, title: b($('wkTitle')), week: b($('tkBar')), today: sec ? b(sec) : null, rows: rows.map(rowBottom), H, label: nh, flows };""", {"half": half, "n": rows_wanted})
            check(f"on a {tag} phone, {half} ({ph['jobs']} jobs today): the title, the week, Today and its first {'row' if rows_wanted == 1 else 'two rows'} are on the first screen; every figure of Trays to fill and of the Late line is whole on one line (squeezed too), the label first, the sizes after a break, the Late line one line with no trays",
                  ph["phone"] and ph["today"] is not None and len(ph["rows"]) == rows_wanted and max([ph["title"], ph["week"], ph["today"], *ph["rows"]]) <= ph["H"] and ph["label"] <= 1 and ph["flows"], ph)
            pp.screenshot(path=str(shots / f"phone-{pw_w}-{half}.png"))
        # Record harvest keeps its whole box where the head's late figure (44 high) reaches under it, and the figure lies over no other control
        js(pp, "$('swWrap').parentElement.scrollTop = 0; return null;")
        ov = js(pp, """const a = hook('task-pick').getBoundingClientRect(), b = hook('tasks-range-late').getBoundingClientRect(), m = $('tkMode').getBoundingClientRect();
          const x0 = Math.ceil(Math.max(a.left, b.left)), x1 = Math.floor(Math.min(a.right, b.right)), y0 = Math.ceil(Math.max(a.top, b.top)), y1 = Math.floor(Math.min(a.bottom, b.bottom)); let pts = 0, pick = 0;
          const rr = parseFloat(getComputedStyle(hook('task-pick')).borderTopLeftRadius) || 0, inPick = (x, y) => { const cx = Math.min(Math.max(x, a.left + rr), a.right - rr), cy = Math.min(Math.max(y, a.top + rr), a.bottom - rr); return (x - cx) ** 2 + (y - cy) ** 2 <= rr * rr; };   // inside its rounded corners
          for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) { if (!inPick(x + 0.5, y + 0.5)) continue; pts++; const e = document.elementFromPoint(x + 0.5, y + 0.5); if (e && e.closest('[data-hook="task-pick"]')) pick++; }
          const meets = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom; return { pts, pick, mode: meets(b, m) };""")
        check(f"on a {tag} phone, every point Record harvest shares with the head's late figure presses Record harvest, and the figure lies over no other control", ov["pick"] == ov["pts"] and not ov["mode"], ov)
        if pw_w == 390:
            js(pp, "$('swWrap').parentElement.scrollTop = 0; return null;")
            hb = js(pp, "const b = hook('tasks-range-late'); return b ? Math.round(b.getBoundingClientRect().height) : 0;")
            if pp.locator('[data-hook="tasks-range-late"]').count():
                pp.locator('[data-hook="tasks-range-late"]').first.click()
                wait_scroll_settled(pp)
            hp = js(pp, "const r = lateLine('field').getBoundingClientRect(); return { f: lateLine('field').getAttribute('aria-expanded'), n: lateLine('nursery').getAttribute('aria-expanded'), top: Math.round(r.top), bottom: Math.round(r.bottom), H: innerHeight };")
            check("on a phone the head's late figure is 44 high and opens Late in the list on screen, brought into view", hb >= 44 and hp["f"] == "true" and hp["n"] == "false" and 0 <= hp["top"] and hp["bottom"] <= hp["H"], {"height": hb, **hp})
            late_line(pp, "field").click()
            settle(pp)
            pf = js(pp, """const box = $('swWrap').parentElement; box.scrollTop = 0; const b = lateLine('field'), r = b.getBoundingClientRect(), rows = [...list('field').querySelectorAll('[data-hook="tasks-row"]')], last = rows[rows.length - 1];
              return { top: Math.round(r.top), height: Math.round(r.height), H: innerHeight, under: !!last && last.getBoundingClientRect().bottom <= r.top + 1 };""")
            check("on a phone, the Late line stands directly under Today's rows, within one short scroll, and is 44 high for a thumb", pf["under"] and pf["top"] + pf["height"] <= pf["H"] * 1.5 and pf["height"] >= 44, pf)
            late_line(pp, "field").click()
            settle(pp)
            po = js(pp, """const g = lateGroup('field'), all = g.querySelector('[data-hook="tasks-area-all"]'), d = g.querySelector('[data-hook="tasks-row"] [data-hook="tasks-delay"]'), W = document.documentElement.clientWidth;
              return { rows: g.querySelectorAll('[data-hook="tasks-row"]').length, want: lateOf('field').length, all: all ? Math.round(all.getBoundingClientRect().height) : 0, delay: d ? Math.round(d.getBoundingClientRect().height) : 0, wide: [...document.querySelectorAll('#swWrap *')].filter(el => el.getClientRects().length && el.getBoundingClientRect().right > W + 1).length };""")
            check("on a phone, Late opens its rows in place; an area's button and a late row's way to put it off are 44 high; nothing runs off the side", po["rows"] == po["want"] and po["all"] >= 44 and po["delay"] >= 44 and po["wide"] == 0, po)
            pp.screenshot(path=str(shots / "phone-late-open.png"))
        browser.close()

    # ── #749: combined working-day seed shortage warning (April 12, 430 px & Nursery Week) + bulk/individual seed use confirmation (June 25, 390 & 430 px) ──
    b749, p749 = open_page(pw, 430, 900, phone=True, when=(3, 12))
    wait_until(p749, "!!S.plan.seedInventory || S.inventoryRead === 'ready'", timeout=15000)
    settle(p749)
    st749 = js(p749, """const SL = LRFSeedLib, k = 'v:v_named_gcid34';
      A.editStock('Pewter Heart 100 usable + 50 ordered + 200 excluded', (lib, ctx) => {
        let next = lib;
        for (const l of SL.lotsFor(next, k)) next = SL.deleteLot(next, l.id, ctx);
        next = SL.addLot(next, { key: k, unit: 'seeds', quantity: 100, status: 'usable', year: 2026 }, ctx);
        next = SL.addLot(next, { key: k, unit: 'seeds', quantity: 50, status: 'ordered', year: 2027 }, ctx);
        return SL.addLot(next, { key: k, unit: 'seeds', quantity: 200, status: 'excluded', year: 2024 }, ctx);
      }, 'Pewter Heart');
      V.render();
      const lines = hooks('tasks-seed-short-line').filter(e => e.dataset.stockKey === k);
      const rows = hooks('tasks-row').filter(r => r.dataset.line === 'batch:p0426|2027-04-12' || r.dataset.line === 'batch:p0296|2027-04-12');
      const rowFlags = rows.map(r => (r.querySelector('.tk-flag') || {}).textContent || '');
      return { count: lines.length, text: lines[0] ? lines[0].querySelector('.card-cal-warn').textContent : '',
        stockBtn: !!(lines[0] && lines[0].querySelector('[data-hook="tasks-seed-short-stock"]')),
        swapBtn: !!(lines[0] && lines[0].querySelector('[data-hook="tasks-seed-short-swap"]')),
        rowFlags, W: document.documentElement.clientWidth,
        wide: lines[0] ? lines[0].getBoundingClientRect().right > document.documentElement.clientWidth + 1 : true };""")
    check("#749: at 430 px Pewter Heart shows one inline combined shortage (46 short, 146 needed today, 100 on hand, 50 on order) without per-row seed alerts",
          st749["count"] == 1 and "Pewter Heart · 46 seeds short · 146 needed today · 100 on hand · 50 on order" == st749["text"]
          and st749["stockBtn"] and st749["swapBtn"] and not any("Seed short" in f for f in st749["rowFlags"]) and not st749["wide"], st749)

    # Substitutes button opens Swap dialog and cancel leaves plan untouched
    before_swap = snap(p749)["plan"]
    p749.locator('[data-hook="tasks-seed-short-line"][data-stock-key="v:v_named_gcid34"] [data-hook="tasks-seed-short-swap"]').click()
    settle(p749)
    swap_open = js(p749, "return !!document.querySelector('dialog[open] [data-hook=\"swap-apply\"]');")
    if swap_open:
        p749.locator('dialog[open] [data-hook="swap-cancel"]').click()
        settle(p749)
    check("#749: Substitutes opens swap sheet on demand and Cancel leaves plan unchanged", swap_open and snap(p749)["plan"] == before_swap)

    # Recording 48 leaves 52 against 98; Undo restores warning; reverse order (98 first) leaves 2 against 48; skip clears warning; receipt clears warning; still-loading hides warning
    flow749 = js(p749, """const SL = LRFSeedLib, k = 'v:v_named_gcid34';
      const pewLine = () => hooks('tasks-seed-short-line').find(e => e.dataset.stockKey === k);
      const flagOf = line => { const r = rowOf(line); return (r && r.querySelector('.tk-flag') || {}).textContent || ''; };
      A.recordWork([{ id: 'p0426', kind: 'sow' }], { date: '2027-04-12', follow: true }); V.render();
      const after48 = { line: !!pewLine(), flag98: flagOf('batch:p0296|2027-04-12'), onHand: (A.stockNow()[k + '|seeds'] || {}).onHand };
      A.undo(); V.render();
      const afterUndo1 = { line: !!pewLine(), onHand: (A.stockNow()[k + '|seeds'] || {}).onHand };
      A.recordWork([{ id: 'p0296', kind: 'sow' }], { date: '2027-04-12', follow: true }); V.render();
      const after98 = { line: !!pewLine(), flag48: flagOf('batch:p0426|2027-04-12'), onHand: (A.stockNow()[k + '|seeds'] || {}).onHand };
      A.undo(); V.render();
      A.skipWork([{ id: 'p0426', kind: 'sow' }], '2027-04-12'); V.render();
      const afterSkip = { line: !!pewLine(), flag98: flagOf('batch:p0296|2027-04-12') };
      A.undo(); V.render();
      const ordLot = SL.lotsFor(A.inventoryNow(), k).find(l => l.life === 'ordered');
      A.editStock('Receive Pewter Heart', (lib, ctx) => SL.receiveLot(lib, ordLot.id, ctx), 'Pewter Heart'); V.render();
      const afterReceive = { line: !!pewLine(), onHand: (A.stockNow()[k + '|seeds'] || {}).onHand };
      A.undo(); V.render();
      // Still-loading state hides combined shortage
      const savedInv = S.plan.seedInventory, savedRead = S.inventoryRead;
      S.plan.seedInventory = null; S.inventoryRead = 'loading'; V.render();
      const whileLoading = hooks('tasks-seed-short').length;
      S.plan.seedInventory = savedInv; S.inventoryRead = savedRead; V.render();
      return { after48, afterUndo1, after98, afterSkip, afterReceive, whileLoading };""")
    check("#749: recording 48 leaves 52 vs 98, reverse order leaves 2 vs 48, skip/receipt clear warning, Undo restores it, and loading hides it",
          not flow749["after48"]["line"] and flow749["after48"]["onHand"] == 52 and "52 of 98 seeds" in flow749["after48"]["flag98"]
          and flow749["afterUndo1"]["line"] and flow749["afterUndo1"]["onHand"] == 100
          and not flow749["after98"]["line"] and flow749["after98"]["onHand"] == 2 and "2 of 48 seeds" in flow749["after98"]["flag48"]
          and not flow749["afterSkip"]["line"] and "Seed short" not in flow749["afterSkip"]["flag98"]
          and not flow749["afterReceive"]["line"] and flow749["afterReceive"]["onHand"] == 150
          and (flow749["whileLoading"] == 0 or backup), flow749)   # the built site holds its plan's stock already: nothing there is ever loading

    # Review stock link leaves phone mode and opens Seeds on Pewter Heart
    p749.locator('[data-hook="tasks-seed-short-line"][data-stock-key="v:v_named_gcid34"] [data-hook="tasks-seed-short-stock"]').click()
    settle(p749)
    opened_seeds = js(p749, "return { view: S.view, phone: document.body.classList.contains('phone'), panel: ($('sdPanel') || {}).textContent || '' };")
    check("#749: Review stock link from phone opens Seeds on Pewter Heart",
          opened_seeds["view"] == "seeds" and not opened_seeds["phone"] and "Pewter Heart" in opened_seeds["panel"], opened_seeds)
    b749.close()

    # Nursery Week view at 1280 px also shows Pewter Heart combined shortage once
    bn749, pn749 = open_page(pw, 1280, 900, phone=False, when=(3, 12))
    wait_until(pn749, "!!S.plan.seedInventory || S.inventoryRead === 'ready'", timeout=15000)
    nursery_short = js(pn749, """const SL = LRFSeedLib, k = 'v:v_named_gcid34';
      A.editStock('Pewter Heart 100', (lib, ctx) => {
        let next = lib;
        for (const l of SL.lotsFor(next, k)) next = SL.deleteLot(next, l.id, ctx);
        return SL.addLot(next, { key: k, unit: 'seeds', quantity: 100, status: 'usable', year: 2026 }, ctx);
      }, 'Pewter Heart');
      LRFTraysView.open('week');
      const lines = [...document.querySelectorAll('#trWrap [data-hook="tasks-seed-short-line"]')].filter(e => e.dataset.stockKey === k);
      return { count: lines.length, text: lines[0] ? lines[0].querySelector('.card-cal-warn').textContent : '' };""")
    check("#749: Nursery Week view shows Pewter Heart combined shortage once",
          nursery_short["count"] == 1 and "Pewter Heart · 46 seeds short · 146 needed today · 100 on hand" == nursery_short["text"], nursery_short)
    bn749.close()

    # Part 2: June 25, 2027 at 390 px (Mark all done -> 450 seeds used, 25 from inventory, 425 untracked + Review stock, reload, Undo, individual, fully tracked, partial failure)
    b25, p25 = open_page(pw, 390, 844, phone=True, when=(5, 25))
    wait_until(p25, "!!S.plan.seedInventory || S.inventoryRead === 'ready'", timeout=15000)
    farm_seed(p25)
    settle(p25)
    before25 = snap(p25)
    p25.locator('#swWrap .tk-list[data-half="nursery"] .tk-sec [data-hook="tasks-mark-all"]').click()
    settle(p25)
    bulk25 = js(p25, """const ids = ['p0017', 'p0018', 'p0078', 'p0138', 'p0316'];
      const uses = ids.flatMap(id => ((S.engine.planting(id).workflow || {}).seedUse || []));
      return { toast: ($('toast').querySelector('span') || {}).textContent || '',
        acts: [...$('toast').querySelectorAll('[data-hook="toast-action"]')].map(b => b.textContent),
        tracked: uses.filter(u => !u.untracked).reduce((n, u) => n + u.quantity, 0),
        untracked: uses.filter(u => u.untracked).reduce((n, u) => n + u.quantity, 0),
        sableLeft: (A.stockNow()['v:v_named_m2zp87|seeds'] || {}).onHand || 0 };""")
    check("#749 P2: June 25 Mark all done summarizes 5 sowings completed, 450 seeds used, 25 from inventory, 425 untracked with Undo and Review stock",
          "5 sowings completed · 450 seeds used · 25 from inventory · 425 untracked" in bulk25["toast"]
          and bulk25["acts"] == ["Undo", "Review stock"] and bulk25["tracked"] == 25 and bulk25["untracked"] == 425 and bulk25["sableLeft"] == 0, bulk25)

    # Reload preserves recorded amounts and inventory balance (when browser storage is persistent)
    if js(p25, "return A.storage() !== 'memory';"):
        wait_until(p25, "(($('saveState') || {}).dataset || {}).state === 'saved'", timeout=10000)
        p25.reload()
        p25.wait_for_function("window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
        reloaded25 = js(p25, """const ids = ['p0017', 'p0018', 'p0078', 'p0138', 'p0316'];
          const uses = ids.flatMap(id => ((S.engine.planting(id).workflow || {}).seedUse || []));
          return { allDone: ids.every(id => (S.engine.planting(id).done || {}).sow === '2027-06-25'),
            total: uses.reduce((n, u) => n + u.quantity, 0), sableLeft: (A.stockNow()['v:v_named_m2zp87|seeds'] || {}).onHand || 0 };""")
        check("#749 P2: reload preserves all 5 sowings, 450 recorded seeds, and 0 remaining in Sable Sprite lot",
              reloaded25["allDone"] and reloaded25["total"] == 450 and reloaded25["sableLeft"] == 0, reloaded25)
        b25.close()
        b25, p25 = open_page(pw, 390, 844, phone=True, when=(5, 25))
        wait_until(p25, "!!S.plan.seedInventory || S.inventoryRead === 'ready'", timeout=15000)
        farm_seed(p25)
        settle(p25)
        before25 = snap(p25)
        p25.locator('#swWrap .tk-list[data-half="nursery"] .tk-sec [data-hook="tasks-mark-all"]').click()
        settle(p25)

    # Undo restores all 5 sowings and Sable Sprite stock (25)
    js(p25, "A.undo(); return null;")
    settle(p25)
    check("#749 P2: Undo after bulk completion restores plan and Sable Sprite stock exactly",
          snap(p25)["plan"] == before25["plan"] and js(p25, "return (A.stockNow()['v:v_named_m2zp87|seeds'] || {}).onHand || 0;") == 25)

    # Individual completion with partially tracked seed, fully tracked bulk, partial failure, and Review stock button
    extra25 = js(p25, """const SL = LRFSeedLib;
      // 1) Individual sowing with partial stock (p0017: 136 needed, 25 on hand -> 25 from inventory, 111 untracked)
      const r1 = document.querySelector('#swWrap .tk-row[data-line="batch:p0017|2027-06-25"] .tk-tick');
      r1.click();
      const indivToast = ($('toast').querySelector('span') || {}).textContent || '';
      const indivActs = [...$('toast').querySelectorAll('[data-hook="toast-action"]')].map(b => b.textContent);
      A.undo(); V.render();
      // 2) Fully tracked bulk: top up all 5 varieties so nothing is untracked -> short confirmation, no Review stock
      const ids = ['p0017', 'p0018', 'p0078', 'p0138', 'p0316'];
      A.editStock('cover June 25', (lib, ctx) => {
        let next = lib;
        for (const id of ids) { const s = SL.sowing(S.engine, S.engine.planting(id)); next = SL.addLot(next, { key: s.key, unit: 'seeds', quantity: 500, status: 'usable', year: 2026 }, ctx); }
        return next;
      }, 'check');
      V.render();
      document.querySelector('#swWrap .tk-list[data-half="nursery"] .tk-sec [data-hook="tasks-mark-all"]').click();
      const fullToast = ($('toast').querySelector('span') || {}).textContent || '';
      const fullActs = [...$('toast').querySelectorAll('[data-hook="toast-action"]')].map(b => b.textContent);
      A.undo(); A.undo(); V.render();
      // 3) Partial failure: pre-record hardening off on p0018 on an earlier day so p0018's sowing on Jun 25 fails order check
      A.recordWork([{ id: 'p0018', kind: 'harden' }], { date: '2027-06-20', follow: false });
      const pf = A.recordWork([{ id: 'p0017', kind: 'sow' }, { id: 'p0018', kind: 'sow' }], { date: '2027-06-25', follow: true });
      const pfSum = pf && pf.seedSummary;
      A.undo(); A.undo(); V.render();
      return { indivToast, indivActs, fullToast, fullActs, pfOk: !!pf && pf.done.length === 1 && pf.failed.length === 1 && pfSum.units[0].total === 136 && pfSum.units[0].fromInventory === 25 && pfSum.units[0].untracked === 111 };""")
    check("#749 P2: individual partially tracked sowing summarizes 136 used / 25 inventory / 111 untracked with Review stock",
          "136 seeds used · 25 from inventory · 111 untracked" in extra25["indivToast"] and extra25["indivActs"] == ["Undo", "Review stock"], extra25)
    check("#749 P2: fully tracked bulk sowing keeps short confirmation (450 seeds off stock) and omits Review stock",
          "450 seeds off stock" in extra25["fullToast"] and "untracked" not in extra25["fullToast"] and extra25["fullActs"] == ["Undo"], extra25)
    check("#749 P2: partial failure counts only successfully recorded jobs and actual usage", extra25["pfOk"], extra25)

    # Review stock button in toast navigates from phone to Seeds on an affected variety (also checked at 430 px)
    p25.set_viewport_size({"width": 430, "height": 900})
    settle(p25)
    p25.locator('#swWrap .tk-list[data-half="nursery"] .tk-sec [data-hook="tasks-mark-all"]').click()
    settle(p25)
    t430 = js(p25, "const t = $('toast'); const r = t.getBoundingClientRect(); return { text: (t.querySelector('span') || {}).textContent || '', ok: r.width > 0 && r.left >= -1 && r.right <= document.documentElement.clientWidth + 1 };")
    check("#749 P2: June 25 bulk confirmation also fits cleanly at 430 px",
          "5 sowings completed · 450 seeds used · 25 from inventory · 425 untracked" in t430["text"] and t430["ok"], t430)
    p25.locator('#toast [data-hook="toast-action"]', has_text="Review stock").click()
    settle(p25)
    rev25 = js(p25, "return { view: S.view, phone: document.body.classList.contains('phone'), panel: ($('sdPanel') || {}).textContent || '' };")
    check("#749 P2: Review stock from bulk toast opens Seeds on an affected variety",
          rev25["view"] == "seeds" and not rev25["phone"] and any(v in rev25["panel"] for v in ("Sable Gold", "Sable Sprite", "Meadow Tide", "Kestrel Dawn", "Copper Drift")), rev25)
    b25.close()

    # ── #777: Seeds used preview matches stock deduction (card, panel, grams, phone 390/430 px, multi-planting share, late, cancel, reload, Undo, take-back) ──
    b777, p777 = open_page(pw, 1280, 900, phone=False, when=(2, 17))
    farm_stock(p777)
    wait_until(p777, "!!S.plan.seedInventory || S.inventoryRead === 'ready'", timeout=15000)
    settle(p777)
    # Desktop expanded sowing row does NOT show Adjust seed used
    p777.locator('[data-hook="tasks-row"][data-line="batch:p0001|2027-03-17"] [data-hook="tasks-open"]').click()
    settle(p777)
    desk_adj = js(p777, "return hooks('tasks-adjust-seed').length;")
    check("#777: desktop Tasks expanded sowing row does not show Adjust seed used", desk_adj == 0, desk_adj)

    # Card on Marsh Spire p0001 (100 on hand, 80 planned): blank, Use planned 80, -5, 2.5, 0, 40, reload, Undo, take-back
    js(p777, "LRFCard.turn(true); A.setView('map'); A.select({ type: 'planting', id: 'p0001' }); return null;")
    settle(p777)
    if not js(p777, "const r = document.querySelector('[data-hook=\"card-row\"][data-row=\"work\"]'); return !!r && r.classList.contains('open');"):
        p777.locator('[data-hook="card-row"][data-row="work"] .card-row-head').click()
        settle(p777)
    card777 = js(p777, """const inp = hook('card-sow-quantity'), rec = hook('card-sow-record'), planBtn = hook('card-sow-planned'), note = () => (hook('card-sow-note') || {}).textContent || '';
      const set = v => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); };
      const init = { val: inp.value, note: note(), dis: rec.disabled, ph: planBtn.hidden };
      set(''); const blank = { note: note(), dis: rec.disabled, ph: planBtn.hidden, pt: planBtn.textContent };
      planBtn.click(); const usedPlan = { val: inp.value, note: note(), dis: rec.disabled, ph: planBtn.hidden };
      set('-5'); const neg = { note: note(), dis: rec.disabled, ph: planBtn.hidden };
      set('2.5'); const frac = { note: note(), dis: rec.disabled, ph: planBtn.hidden };
      set('0'); const zero = { note: note(), dis: rec.disabled };
      set('40'); const forty = { note: note(), dis: rec.disabled };
      return { init, blank, usedPlan, neg, frac, zero, forty };""")
    check("#777 card: blank disables Sown on and offers Use planned 80; -5 and 2.5 disabled; 0 and 40 match stock preview",
          card777["init"]["val"] == "80" and not card777["init"]["dis"] and card777["init"]["ph"]
          and card777["blank"]["dis"] and not card777["blank"]["ph"] and card777["blank"]["pt"] == "Use planned 80"
          and "Type the seed used, or use the planned 80" in card777["blank"]["note"]
          and card777["usedPlan"]["val"] == "80" and not card777["usedPlan"]["dis"] and card777["usedPlan"]["ph"]
          and card777["neg"]["dis"] and card777["neg"]["ph"] and card777["frac"]["dis"] and card777["frac"]["ph"]
          and not card777["zero"]["dis"] and "100 seeds left after this" in card777["zero"]["note"]
          and not card777["forty"]["dis"] and "60 seeds left after this" in card777["forty"]["note"], card777)

    # Record 40 via card calendar, verify 60 left, take back -> 100, record 0 -> 100, Undo -> 100
    p777.locator('[data-hook="card-sow-record"]').click()
    settle(p777)
    p777.locator('[data-hook="card-cal-day"][data-day="2027-03-17"]').click()
    settle(p777)
    c40_left = js(p777, "const s = LRFSeedLib.sowing(S.engine, S.engine.planting('p0001')); return { done: s.done, onHand: (A.stockNow()[s.key + '|seeds'] || {}).onHand };")
    p777.locator('[data-hook="card-sow-back"]').click()
    settle(p777)
    c40_back = js(p777, "const s = LRFSeedLib.sowing(S.engine, S.engine.planting('p0001')); return { done: s.done, onHand: (A.stockNow()[s.key + '|seeds'] || {}).onHand };")
    check("#777 card: recording 40 leaves 60 on hand and Take it back returns 40 -> 100",
          c40_left["done"] == "2027-03-17" and c40_left["onHand"] == 60 and c40_back["done"] is None and c40_back["onHand"] == 100, [c40_left, c40_back])

    # Details panel form: blank, Use planned 80, -5, 2.5, 0, 40, Record, Undo
    js(p777, "LRFCard.turn(false); A.select({ type: 'planting', id: 'p0001' }); return null;")
    settle(p777)
    panel777 = js(p777, """const box = document.querySelector('[data-sowing="p0001"]');
      const inp = box.querySelector('[data-sow="quantity"]'), rec = box.querySelector('[data-sow="record"]'), planBtn = hook('sow-use-planned'), note = () => (box.querySelector('[data-sow="note"]') || {}).textContent || '';
      const set = v => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); };
      set(''); const blank = { note: note(), dis: rec.disabled, ph: planBtn.hidden, pt: planBtn.textContent };
      planBtn.click(); const restored = { val: inp.value, dis: rec.disabled, ph: planBtn.hidden };
      set('-5'); const negDis = rec.disabled;
      set('2.5'); const fracDis = rec.disabled;
      set('0'); rec.click();
      const s0 = LRFSeedLib.sowing(S.engine, S.engine.planting('p0001'));
      const after0 = { done: s0.done, onHand: (A.stockNow()[s0.key + '|seeds'] || {}).onHand };
      A.undo();
      const box2 = document.querySelector('[data-sowing="p0001"]'), inp2 = box2.querySelector('[data-sow="quantity"]'), rec2 = box2.querySelector('[data-sow="record"]');
      inp2.value = '40'; inp2.dispatchEvent(new Event('input', { bubbles: true })); rec2.click();
      const after40 = { done: LRFSeedLib.sowing(S.engine, S.engine.planting('p0001')).done, onHand: (A.stockNow()[s0.key + '|seeds'] || {}).onHand };
      A.undo();
      const afterUndo = (A.stockNow()[s0.key + '|seeds'] || {}).onHand;
      return { blank, restored, negDis, fracDis, after0, after40, afterUndo };""")
    check("#777 panel: blank disables Record with Use planned 80; -5/2.5 disabled; 0 leaves 100; 40 leaves 60; Undo restores 100",
          panel777["blank"]["dis"] and not panel777["blank"]["ph"] and panel777["blank"]["pt"] == "Use planned 80"
          and "Type the seed used, or use the planned 80" in panel777["blank"]["note"]
          and panel777["restored"]["val"] == "80" and not panel777["restored"]["dis"] and panel777["restored"]["ph"]
          and panel777["negDis"] and panel777["fracDis"]
          and panel777["after0"]["done"] == "2027-03-17" and panel777["after0"]["onHand"] == 100
          and panel777["after40"]["done"] == "2027-03-17" and panel777["after40"]["onHand"] == 60
          and panel777["afterUndo"] == 100, panel777)

    # Grams on card & panel (turn p0472 live tray into gram-weighed microgreen with 10 g on hand, 12.5 g planned)
    gram777 = js(p777, """const p0 = S.engine.planting('p0472'), crop = S.plan.crops.find(x => x.id === p0.cropId);
      A.commit('gram check', [{ kind: 'crop', before: crop, after: { ...crop, liveSow: { how: 'open' }, seedG: 12.5 } }], { unchecked: true });
      const s = LRFSeedLib.sowing(S.engine, S.engine.planting('p0472'));
      A.editStock('gram lot', (lib, ctx) => LRFSeedLib.addLot(lib, { key: s.key, unit: 'g', quantity: 10, status: 'usable', year: 2026 }, ctx), 'gram');
      LRFCard.turn(false); A.select({ type: 'planting', id: 'p0472' });
      const box = document.querySelector('[data-sowing="p0472"]'), inp = box.querySelector('[data-sow="quantity"]'), rec = box.querySelector('[data-sow="record"]'), note = () => (box.querySelector('[data-sow="note"]') || {}).textContent || '';
      const set = v => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); };
      set(''); const blankNote = note(), blankDis = rec.disabled;
      set('2.5'); const okNote = note(), okDis = rec.disabled;
      rec.click();
      const left = (A.stockNow()[s.key + '|g'] || {}).onHand;
      A.undo(); A.undo(); A.undo();
      return { unit: s.stockUnit, blankNote, blankDis, okNote, okDis, left };""")
    check("#777 grams: 2.5 g previews 7.5 g left and deducts 2.5 g cleanly while blank is disabled",
          gram777["unit"] == "g" and gram777["blankDis"] and "Type the seed used" in gram777["blankNote"]
          and not gram777["okDis"] and "7.5 g left after this" in gram777["okNote"] and abs(gram777["left"] - 7.5) < 1e-6, gram777)
    b777.close()

    # Phone widths (390 px and 430 px) on March 17: Adjust seed used, Cancel, blank, 0, 40, reload, Undo, take-back, round tick, late calendar, two-planting share (25)
    for w777 in (390, 430):
        bp, pp = open_page(pw, w777, 844, phone=True, when=(2, 17))
        farm_stock(pp)
        wait_until(pp, "!!S.plan.seedInventory || S.inventoryRead === 'ready'", timeout=15000)
        settle(pp)
        # Round tick still records planned 80 immediately; Undo restores 100
        pp.locator('[data-hook="tasks-row"][data-line="batch:p0001|2027-03-17"] [data-hook="tasks-tick"]').click()
        settle(pp)
        rt = js(pp, "const s = LRFSeedLib.sowing(S.engine, S.engine.planting('p0001')); return { done: s.done, onHand: (A.stockNow()[s.key + '|seeds'] || {}).onHand };")
        js(pp, "A.undo(); return null;")
        settle(pp)
        check(f"#777 phone {w777} px: round tick still records planned 80 at once and Undo restores 100",
              rt["done"] == "2027-03-17" and rt["onHand"] == 20 and js(pp, "const s = LRFSeedLib.sowing(S.engine, S.engine.planting('p0001')); return (A.stockNow()[s.key + '|seeds'] || {}).onHand;") == 100, rt)

        # Open row -> Adjust seed used -> verify blank, Use planned 80, -5, 2.5, 0, Cancel, then 40 -> Record
        pp.locator('[data-hook="tasks-row"][data-line="batch:p0001|2027-03-17"] [data-hook="tasks-open"]').click()
        settle(pp)
        pp.locator('[data-hook="tasks-adjust-seed"]').click()
        settle(pp)
        ph777 = js(pp, """const inp = hook('tasks-seed-input'), unit = (hook('tasks-seed-unit') || {}).textContent || '', rec = hook('tasks-seed-record'), plan = hook('tasks-seed-planned'), note = () => (hook('tasks-seed-note') || {}).textContent || '';
          const set = v => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); };
          const wide = [...document.querySelectorAll('#swWrap *')].filter(el => el.getClientRects().length && el.getBoundingClientRect().right > document.documentElement.clientWidth + 1).length;
          const init = { val: inp.value, unit, note: note(), dis: rec.disabled, ph: plan.hidden, wide };
          set(''); const blank = { note: note(), dis: rec.disabled, ph: plan.hidden, pt: plan.textContent };
          plan.click(); const backPlan = { val: inp.value, dis: rec.disabled, ph: plan.hidden };
          set('-5'); const negDis = rec.disabled;
          set('2.5'); const fracDis = rec.disabled;
          set('0'); const zeroNote = note(), zeroDis = rec.disabled;
          return { init, blank, backPlan, negDis, fracDis, zeroNote, zeroDis };""")
        pp.locator('[data-hook="tasks-seed-cancel"]').click()
        settle(pp)
        after_cancel = js(pp, "const s = LRFSeedLib.sowing(S.engine, S.engine.planting('p0001')); return { closed: !hook('tasks-seed-adjust'), done: s.done, onHand: (A.stockNow()[s.key + '|seeds'] || {}).onHand };")
        check(f"#777 phone {w777} px: Adjust seed used shows unit, handles blank/Use planned 80/-5/2.5/0 cleanly without overflow, and Cancel saves nothing",
              ph777["init"]["val"] == "80" and ph777["init"]["unit"] == "seeds" and ph777["init"]["wide"] == 0
              and ph777["blank"]["dis"] and not ph777["blank"]["ph"] and ph777["blank"]["pt"] == "Use planned 80"
              and "Type the seed used, or use the planned 80" in ph777["blank"]["note"]
              and ph777["backPlan"]["val"] == "80" and not ph777["backPlan"]["dis"]
              and ph777["negDis"] and ph777["fracDis"] and not ph777["zeroDis"] and "100 seeds left after this" in ph777["zeroNote"]
              and after_cancel["closed"] and after_cancel["done"] is None and after_cancel["onHand"] == 100, [ph777, after_cancel])

        # An amount still in the open box holds the round tick (another amount, blank, not valid); the plan's own keeps one press
        pp.locator('[data-hook="tasks-adjust-seed"]').click()
        settle(pp)
        HELD = """const s = LRFSeedLib.sowing(S.engine, S.engine.planting('p0001')), inp = hook('tasks-seed-input');
          return { done: s.done || null, onHand: (A.stockNow()[s.key + '|seeds'] || {}).onHand, box: inp ? inp.value : null, focus: !!inp && document.activeElement === inp, cal: !$('tkPop').hidden, said: $('toast').classList.contains('show') && !!$('toast').textContent };"""
        tick777 = '[data-hook="tasks-row"][data-line="batch:p0001|2027-03-17"] [data-hook="tasks-tick"]'
        held = []
        for typed in ("40", "", "-5", "80"):
            pp.locator('[data-hook="tasks-seed-input"]').fill(typed)
            js(pp, "document.activeElement.blur(); $('toast').classList.remove('show'); $('toast').textContent = ''; return null;")
            pp.locator(tick777).click()
            settle(pp)
            held.append({"typed": typed, **js(pp, HELD)})
            if held[-1]["done"]: break
        check(f"#777 phone {w777} px: the round tick waits while the open box holds another amount, blank or -5",
              len(held) == 4 and all(h["done"] is None and h["onHand"] == 100 and h["box"] == h["typed"] and h["focus"] and h["said"] and not h["cal"] for h in held[:3]), held)
        check(f"#777 phone {w777} px: with the box holding the planned 80 the round tick records it at one press",
              len(held) == 4 and held[3]["done"] == "2027-03-17" and held[3]["onHand"] == 20, held)
        if held[-1]["done"]:
            js(pp, "A.undo(); return null;")
            settle(pp)
        if pp.locator('[data-hook="tasks-seed-cancel"]').count():
            pp.locator('[data-hook="tasks-seed-cancel"]').click()
            settle(pp)
        if not pp.locator('[data-hook="tasks-adjust-seed"]').count():
            pp.locator('[data-hook="tasks-row"][data-line="batch:p0001|2027-03-17"] [data-hook="tasks-open"]').click()
            settle(pp)

        # Record 40 on phone, verify reload (when persistent), Undo, and take-back
        pp.locator('[data-hook="tasks-adjust-seed"]').click()
        settle(pp)
        pp.locator('[data-hook="tasks-seed-input"]').fill("40")
        pp.locator('[data-hook="tasks-seed-record"]').click()
        settle(pp)
        ph40 = js(pp, "const s = LRFSeedLib.sowing(S.engine, S.engine.planting('p0001')); return { done: s.done, onHand: (A.stockNow()[s.key + '|seeds'] || {}).onHand };")
        if js(pp, "return A.storage() !== 'memory';"):
            wait_until(pp, "(($('saveState') || {}).dataset || {}).state === 'saved'", timeout=10000)
            pp.reload()
            pp.wait_for_function("window.LRFApp && LRFApp.state.ready && (!!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready')", timeout=20000)
            ph40_rel = js(pp, "const s = LRFSeedLib.sowing(S.engine, S.engine.planting('p0001')); return { done: s.done, onHand: (A.stockNow()[s.key + '|seeds'] || {}).onHand };")
            check(f"#777 phone {w777} px: reload preserves 40 seeds used and 60 remaining", ph40_rel["done"] == "2027-03-17" and ph40_rel["onHand"] == 60, ph40_rel)
            # Take back via takeBackSowings restores 100
            js(pp, "A.takeBackSowings(['p0001']); return null;")
            settle(pp)
            ph40_tb = js(pp, "const s = LRFSeedLib.sowing(S.engine, S.engine.planting('p0001')); return { done: s.done, onHand: (A.stockNow()[s.key + '|seeds'] || {}).onHand };")
            check(f"#777 phone {w777} px: take-back after reload returns exact 40 -> 100", ph40_tb["done"] is None and ph40_tb["onHand"] == 100, ph40_tb)
        else:
            check(f"#777 phone {w777} px: recording 40 leaves 60 on hand", ph40["done"] == "2027-03-17" and ph40["onHand"] == 60, ph40)
            js(pp, "A.undo(); return null;")
            settle(pp)
            check(f"#777 phone {w777} px: Undo restores 100 on hand", js(pp, "const s = LRFSeedLib.sowing(S.engine, S.engine.planting('p0001')); return (A.stockNow()[s.key + '|seeds'] || {}).onHand;") == 100)
        bp.close()

    # Multi-planting row (batch:p0043|2027-03-14, Dapple Brook cabbage: p0043=39 + p0084=123) sharing 25 as whole seeds + late calendar check on March 18
    bm, pm = open_page(pw, 390, 844, phone=True, when=(2, 18))
    farm_stock(pm)
    wait_until(pm, "!!S.plan.seedInventory || S.inventoryRead === 'ready'", timeout=15000)
    settle(pm)
    js(pm, """const k = 'v:v_named_q3r895';
      A.editStock('Dapple Brook 100', (lib, ctx) => {
        let next = lib;
        for (const l of LRFSeedLib.lotsFor(next, k)) next = LRFSeedLib.deleteLot(next, l.id, ctx);
        return LRFSeedLib.addLot(next, { key: k, unit: 'seeds', quantity: 100, status: 'usable', year: 2026 }, ctx);
      }, 'Dapple Brook');
      if (lateLine('nursery').getAttribute('aria-expanded') !== 'true') lateLine('nursery').click();
      return null;""")
    settle(pm)
    pm.locator('[data-hook="tasks-row"][data-line="batch:p0043|2027-03-14"] [data-hook="tasks-open"]').click()
    settle(pm)
    pm.locator('[data-hook="tasks-adjust-seed"]').click()
    settle(pm)
    pm.locator('[data-hook="tasks-seed-input"]').fill("25")
    pm.locator('[data-hook="tasks-seed-record"]').click()
    settle(pm)
    # Late sowing opens calendar first; Escape cancels cleanly
    cal_open = js(pm, "return !$('tkPop').hidden && $('tkPop').textContent.includes('When was it done?') && $('tkPop').textContent.includes('25 seeds used');")
    pm.keyboard.press("Escape")
    settle(pm)
    after_esc = js(pm, "return (A.stockNow()['v:v_named_q3r895|seeds'] || {}).onHand;")
    # Record again and pick Today -> 6 + 19 = 25 whole seeds, 75 left; Undo restores 100
    pm.locator('[data-hook="tasks-seed-record"]').click()
    settle(pm)
    pm.locator('#tkPop [data-hook="tasks-quick"]').click()
    settle(pm)
    shared = js(pm, """const u = id => ((S.engine.planting(id).workflow || {}).seedUse || []).reduce((n, x) => n + x.quantity, 0);
      return { q1: u('p0043'), q2: u('p0084'), left: (A.stockNow()['v:v_named_q3r895|seeds'] || {}).onHand };""")
    js(pm, "A.undo(); return null;")
    settle(pm)
    shared_undo = js(pm, "return (A.stockNow()['v:v_named_q3r895|seeds'] || {}).onHand;")
    check("#777 phone late + multi-planting: late sowing asks its day (Escape cancels), and 25 shares as 6 + 19 whole seeds leaving 75 (Undo -> 100)",
          cal_open and after_esc == 100 and shared["q1"] == 6 and shared["q2"] == 19 and shared["left"] == 75 and shared_undo == 100,
          {"cal_open": cal_open, "after_esc": after_esc, "shared": shared, "shared_undo": shared_undo})

    def open_box(key, typed=None):
        if not pm.locator('[data-hook="tasks-adjust-seed"]').count() or js(pm, "const r = hook('tasks-adjust-seed').closest('.tk-row'); return r.dataset.line;") != key:
            pm.locator(f'[data-hook="tasks-row"][data-line="{key}"] [data-hook="tasks-open"]').click()
            settle(pm)
        if not pm.locator('[data-hook="tasks-seed-input"]').count():
            pm.locator('[data-hook="tasks-adjust-seed"]').click()
            settle(pm)
        if typed is not None:
            pm.locator('[data-hook="tasks-seed-input"]').fill(typed)
    def press_all(key):
        js(pm, "document.activeElement.blur(); $('toast').classList.remove('show'); $('toast').textContent = ''; return null;")
        pm.locator(f'[data-hook="tasks-mark-all"][data-keys*="{key}"]').click()
        settle(pm)
        return js(pm, """const inp = hook('tasks-seed-input'), keys = JSON.parse(document.querySelector('[data-hook="tasks-mark-all"][data-keys*="' + arg + '"]')?.dataset.keys || '[]');
          return { open: V.tasks().filter(t => keys.includes(t.key) && t.state === 'open').length, of: keys.length, box: inp ? inp.value : null, focus: !!inp && document.activeElement === inp, cal: !$('tkPop').hidden, said: $('toast').classList.contains('show') && !!$('toast').textContent };""", key)

    # Today's Mark all done waits for another amount in an open box; with the plan's own, or the box closed, it is one press
    today777 = "batch:p0042|2027-03-18"
    open_box(today777)
    plan777 = pm.locator('[data-hook="tasks-seed-input"]').input_value()
    open_box(today777, str(int(plan777) + 1))
    all_held = press_all(today777)
    check("#777 phone: Mark all done waits while an open box holds another amount than the plan's",
          all_held["of"] == 3 and all_held["open"] == 3 and all_held["box"] == str(int(plan777) + 1) and all_held["focus"] and all_held["said"] and not all_held["cal"], all_held)
    # A tick on the row beside it leaves the box and its amount alone, so the box's own tick still waits
    def tick_777(key):
        pm.locator(f'[data-hook="tasks-row"][data-line={json.dumps(key)}] [data-hook="tasks-tick"]').first.click()
    tick_777("batch:p0118|2027-03-18")
    tick_777(today777)
    settle(pm)
    beside = js(pm, """const inp = hook('tasks-seed-input'); return { done: S.engine.planting('p0042').done?.sow || null, other: S.engine.planting('p0118').done?.sow || null, box: inp ? inp.value : null };""")
    check("#777 phone: ticking another row keeps the typed amount, and the box's own tick still waits",
          beside["done"] is None and beside["other"] == "2027-03-18" and beside["box"] == str(int(plan777) + 1), beside)
    js(pm, "A.undo(); return null;")
    settle(pm)
    one_press = []
    for how in ("planned", "closed"):
        if how == "planned": open_box(today777, plan777)
        js(pm, "$('toast').textContent = ''; return null;")
        pm.locator(f'[data-hook="tasks-mark-all"][data-keys*="{today777}"]').click()
        settle(pm)
        one_press.append(js(pm, "return V.tasks().filter(t => ['batch:p0042|2027-03-18', 'batch:p0118|2027-03-18', 'batch:p0117|2027-03-18'].includes(t.key) && t.state === 'open').length;"))
        js(pm, "A.undo(); return null;")
        settle(pm)
    check("#777 phone: Mark all done keeps its one press with the box holding the planned amount or closed", one_press == [0, 0], one_press)

    # The Late group's Mark all done waits too, before its calendar opens
    late777 = "batch:p0043|2027-03-14"
    open_box(late777, "25")
    late_held = press_all(late777)
    check("#777 phone: the late Mark all done opens no calendar while an open box holds a typed amount",
          not late_held["cal"] and late_held["box"] == "25" and late_held["focus"] and late_held["said"], late_held)
    if late_held["cal"]:
        pm.keyboard.press("Escape")
        settle(pm)

    # One planting of the shared row recorded elsewhere: a typed total (in the calendar or still in the box) is not put on the other
    # p0084 (123 planned) is the one recorded: the row keeps its key, which is p0043's
    js(pm, "A.editStock('Dapple Brook 100 more', (lib, ctx) => LRFSeedLib.addLot(lib, { key: 'v:v_named_q3r895', unit: 'seeds', quantity: 100, status: 'usable', year: 2026 }, ctx), 'Dapple Brook'); return null;")
    settle(pm)
    ELSEWHERE = "A.recordWork([{ id: 'p0084', kind: LRFSeedLib.sowing(S.engine, S.engine.planting('p0084')).kind }], { date: now }); return null;"
    AFTER = "return { cal: !$('tkPop').hidden, box: !!hook('tasks-seed-input'), other: LRFSeedLib.sowing(S.engine, S.engine.planting('p0043')).done || null, onHand: (A.stockNow()['v:v_named_q3r895|seeds'] || {}).onHand };"
    for where in ("calendar", "box"):
        open_box(late777, "25")
        if where == "calendar":
            pm.locator('[data-hook="tasks-seed-record"]').click()
            settle(pm)
        js(pm, ELSEWHERE)
        settle(pm)
        gone = js(pm, AFTER)
        check(f"#777 phone: a shared row's planting recorded elsewhere closes the {where} holding a typed total, and only that planting's 123 are taken",
              not gone["cal"] and not gone["box"] and gone["other"] is None and gone["onHand"] == 77, gone)
        if gone["cal"]:
            pm.keyboard.press("Escape")
            settle(pm)
        js(pm, "A.undo(); return null;")
        settle(pm)
    bm.close()

with sync_playwright() as pw:
    try: run(pw)
    except Exception as e: check("the check ran to its end", False, repr(e)[:600])
check("no error on the page", not [e for e in errors if "pageerror" in e], errors[:4])
finish()
