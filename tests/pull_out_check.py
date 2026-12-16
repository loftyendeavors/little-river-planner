"""Issue #443 in a real browser: Pull out rows on Tasks (heated houses and tunnels only), exact grower copy,
ticking early with forecast drop + Undo, "Keep picking longer..." ("Keep picking until") with overlap refusal + Undo,
Loose ends ("When you have a minute") on desktop and 390px phone ("Still picking..." and "Already out..."),
and the Yield card confirm line saying how many Pull out rows on Tasks move.
usage: python3 -I pull_out_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]   env: WIDTH=1280, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

target, shots = Path(sys.argv[1]), Path(sys.argv[2])
shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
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

def fake_clock(y, m, d):
    return (
        f"(() => {{ const R = Date, off = new R({y}, {m - 1}, {d}, 10).getTime() - R.now();"
        f" class D extends R {{ constructor(...a) {{ if (a.length) super(...a); else super(R.now() + off); }}"
        f" static now() {{ return R.now() + off; }} }} window.Date = D; }})();"
    )

PRE = (
    "const A = LRFApp, S = A.state, E = LRFEngine, W = LRFWeek, V = LRFSowView, F = LRFForecast, $ = id => document.getElementById(id);"
    "const hook = (n, el) => (el || document).querySelector(`[data-hook=\"${n}\"]`);"
    "const hooks = (n, el) => [...(el || document).querySelectorAll(`[data-hook=\"${n}\"]`)];"
    "const forecastTotal = () => F.build(S.engine).rows.reduce((t, r) => t + r.worth, 0);"
)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

    def open_page(width, height, ymd):
        ctx = browser.new_context(viewport={"width": width, "height": height}, color_scheme="light")
        page = ctx.new_page()
        page.add_init_script(fake_clock(*ymd))
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
        page.goto(url)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=60000)
        page.wait_for_timeout(800)
        if backup and page.evaluate("LRFApp.isSample()"):
            page.set_input_files("#importFile", backup)
            page.wait_for_timeout(400)
            if page.locator("dialog[open] .btn.primary").count():
                page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000)
            page.wait_for_timeout(1200)
        page.evaluate("LRFApp.state.undo.length = 0")
        return ctx, page

    def js(page, body, arg=None):
        return page.evaluate("(arg) => { " + PRE + " " + body + " }", arg)

    # ── Part 1: Tasks view on Nov 10, 2027 (14 days before a Nov 24 Pull out) ──
    ctx, page = open_page(WIDTH, 900, (2027, 11, 10))
    key0 = js(page, "return A.contentKey();")
    worth0 = js(page, "return forecastTotal();")

    # Verify real Pull out rows exist and only belong to heated/tunnel soil beds
    real_out = js(page, """
      const allOut = V.tasks().filter(t => t.id === 'out');
      const badEnv = allOut.filter(t => t.line.members.some(m => {
        const env = S.engine.envOf(m.r.b);
        return !S.engine.isSoilBed(m.r.b) || (env !== 'heated' && env !== 'tunnel');
      }));
      const badWord = allOut.filter(t => /\\b(remove|nothing follows|day out|flip|jobs?)\\b/i.test(`${t.title} ${t.line.place} ${t.line.next}`));
      return { n: allOut.length, badEnv: badEnv.length, badWord: badWord.map(t => [t.title, t.line.next]), sample: allOut.slice(0, 3).map(t => ({ title: t.title, place: t.line.place, next: t.line.next, due: t.due })) };
    """)
    check("Tasks lists real Pull out rows for heated houses and tunnels only, with no retired words",
          real_out["n"] > 0 and real_out["badEnv"] == 0 and len(real_out["badWord"]) == 0, real_out)

    # Stage 4 Pull out rows on Nov 24, 2027 (plus an Eggplant title check) via an undoable commit, so all 4 nextHere cases render together
    staged = js(page, """
      const eng = S.engine, y = A.planYear();
      const tom = eng.crops().find(c => /^tomato$/i.test(c.name)) || eng.crops().find(c => /tomato/i.test(c.name));
      const letC = eng.crops().find(c => /^lettuce$/i.test(c.name)) || eng.crops().find(c => /lettuce/i.test(c.name) && c.id !== tom.id);
      const egg = eng.crops().find(c => /eggplant/i.test(c.name));
      const house = S.plan.gardens.find(g => g.active !== false && S.plan.beds.some(b => b.gardenId === g.id && eng.isSoilBed(b) && eng.envOf(b) === 'heated'));
      const mkBed = (id, num) => ({ id, gardenId: house.id, bed: String(num), type: 'RB', l: 50, w: 3, active: true });
      const beds = [mkBed('po-b1', 91), mkBed('po-b2', 92), mkBed('po-b3', 93), mkBed('po-b4', 94), mkBed('po-b5', 95)];
      const mkP = (id, cropId, bedId, date, extra = {}) => ({ id, cropId, bedId, date, ft: 50, ...extra });
      const ps = [
        mkP('po-next', tom.id, 'po-b1', `${y}-05-01`, { harvestEnd: `${y}-11-24`, turnover: 7 }),
        mkP('po-next-f', letC.id, 'po-b1', `${y}-12-02`, { harvestEnd: `${y}-12-30` }),
        mkP('po-none', tom.id, 'po-b2', `${y}-05-01`, { harvestEnd: `${y}-11-24`, turnover: 7 }),
        mkP('po-turn', tom.id, 'po-b3', `${y}-05-01`, { harvestEnd: `${y}-11-24`, turnover: 7 }),
        mkP('po-turn-f', letC.id, 'po-b3', `${y}-11-26`, { harvestEnd: `${y}-12-30` }),
        mkP('po-in', tom.id, 'po-b4', `${y}-05-01`, { harvestEnd: `${y}-11-24`, turnover: 7 }),
        mkP('po-in-f', letC.id, 'po-b4', `${y}-11-20`, { harvestEnd: `${y}-12-30` })
      ];
      if (egg) ps.push(mkP('po-egg', egg.id, 'po-b5', `${y}-05-01`, { harvestEnd: `${y}-11-24`, turnover: 7 }));
      const ops = [...beds.map(b => ({ kind: 'bed', before: null, after: b })), ...ps.map(p => ({ before: null, after: p }))];
      const ok = A.commit('Stage Pull out check rows', ops, { unchecked: true });
      return { ok, house: house.name, tom: W.cropName(tom.name), letC: W.cropName(letC.name), egg: egg ? W.cropName(egg.name) : '' };
    """)
    check("staged four Pull out rows covering every what-is-next case", staged["ok"], staged)

    page.click('[data-view-btn="sow"]')
    page.wait_for_timeout(500)
    js(page, "V.show('2027-11-24');")
    page.wait_for_timeout(500)

    rendered = js(page, """
      const rows = hooks('tasks-row', $('swWrap')).filter(r => r.dataset.kind === 'out');
      const items = rows.map(r => {
        const put = r.querySelector('[data-hook="tasks-delay"]');
        return {
          line: r.dataset.line,
          title: (r.querySelector('.tk-title') || {}).textContent || '',
          sub: (r.querySelector('.tk-sub') || {}).textContent || '',
          btn: put ? put.textContent : '',
          titleAttr: put ? put.title : ''
        };
      });
      const text = ($('swWrap') || {}).innerText || '';
      const bad = /\\b(remove|nothing follows|day out|flip|jobs?)\\b/i.test(text);
      return { items, bad, side: document.querySelector('.view-sow').scrollWidth > document.querySelector('.view-sow').clientWidth + 1 };
    """)
    subs = [r["sub"] for r in rendered["items"]]
    titles = [r["title"] for r in rendered["items"]]
    hname = staged["house"]
    lname = staged["letC"]
    want_subs = [
        f"{hname}, bed 91 · Next here: {lname}, Dec 2",
        f"{hname}, bed 92 · Nothing planned here after this",
        f"{hname}, bed 93 · {lname} goes in Nov 26, before the 7 turnover days are over",
        f"{hname}, bed 94 · {lname} is already in this bed"
    ]
    check("all four approved Pull out row variants render with exact words and no forbidden terms",
          not rendered["bad"] and not rendered["side"] and all(w in subs for w in want_subs) and f"Pull out {staged['tom']} plants" in titles,
          {"want": want_subs, "got": subs, "titles": titles, "bad": rendered["bad"]})
    if staged["egg"]:
        check('Pull out title drops redundant "plants" for Eggplant',
              f"Pull out {staged['egg']}" in titles and f"Pull out {staged['egg']} plants" not in titles, titles)
    check('every Pull out row button says "Keep picking longer…", never "Delay"',
          len(rendered["items"]) >= 4 and all(r["btn"] == "Keep picking longer…" for r in rendered["items"]), rendered["items"])

    # Open drawer on a Pull out row: verify NO Skip button and drawer button says "Keep picking longer…"
    first_key = rendered["items"][0]["line"]
    page.locator(f'.tk-row[data-line="{first_key}"] [data-hook="tasks-open"]').click()
    page.wait_for_timeout(300)
    drawer = js(page, """
      const row = document.querySelector(`.tk-row[data-line="${arg}"]`);
      return {
        open: row.classList.contains('open'),
        skip: row.querySelectorAll('[data-act="skip"]').length,
        delayText: (row.querySelector('.tk-acts [data-hook="tasks-delay"]') || {}).textContent || ''
      };
    """, first_key)
    check('Pull out drawer has "Keep picking longer…" and no Skip button',
          drawer["open"] and drawer["skip"] == 0 and drawer["delayText"] == "Keep picking longer…", drawer)

    # Check 390px phone Tasks layout with all 4 Pull out rows visible
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    js(page, "V.setScope('field'); V.show('2027-11-24');")
    page.wait_for_timeout(400)
    phone_tasks = js(page, """
      const sw = document.querySelector('.view-sow');
      const rows = hooks('tasks-row', $('swWrap')).filter(r => r.dataset.kind === 'out');
      return {
        phone: document.body.classList.contains('phone'),
        count: rows.length,
        side: document.documentElement.scrollWidth > window.innerWidth + 1 || (sw && sw.scrollWidth > sw.clientWidth + 1)
      };
    """)
    check("Pull out rows fit cleanly at 390px phone width without horizontal overflow",
          phone_tasks["phone"] and phone_tasks["count"] >= 4 and not phone_tasks["side"], phone_tasks)
    page.set_viewport_size({"width": WIDTH, "height": 900})
    page.wait_for_timeout(500)
    js(page, "V.setScope('all'); V.show('2027-11-24');")
    page.wait_for_timeout(400)

    # Test "Keep picking longer…" -> popup titled "Keep picking until", overlap refusal says "Nothing changed", valid extension moves harvestEnd, Undo restores
    next_row_key = next(r["line"] for r in rendered["items"] if "bed 91" in r["sub"])
    page.locator(f'.tk-row[data-line="{next_row_key}"] .tk-put[data-hook="tasks-delay"]').click()
    page.wait_for_timeout(350)
    pop_head = js(page, "const p = $('tkPop'); return { open: !p.hidden, head: (p.querySelector('.tk-pophead strong') || {}).textContent || '' };")
    check('clicking "Keep picking longer…" opens popup titled "Keep picking until"',
          pop_head["open"] and pop_head["head"] == "Keep picking until", pop_head)

    # Pick Nov 27 -> turnover ends Dec 4 >= Dec 2 (Lettuce) -> REFUSED!
    key_before_delay = js(page, "return A.contentKey();")
    page.locator('#tkPop [data-pick="2027-11-27"]').click()
    page.wait_for_timeout(450)
    refused = js(page, """
      const s = hook('tasks-said', $('swWrap'));
      return { text: s ? s.textContent : '', key: A.contentKey(), end: S.engine.planting('po-next').harvestEnd };
    """)
    check('extending into a following crop turnover is refused on the row with "Nothing changed" and leaves the plan untouched',
          "Nothing changed" in refused["text"] and refused["key"] == key_before_delay and refused["end"] == "2027-11-24", refused)

    # Now pick a non-overlapping date on bed 92 (nothing planned after: Nov 24 -> Nov 28)
    none_row_key = next(r["line"] for r in rendered["items"] if "bed 92" in r["sub"])
    page.locator(f'.tk-row[data-line="{none_row_key}"] .tk-put[data-hook="tasks-delay"]').click()
    page.wait_for_timeout(350)
    page.locator('#tkPop [data-pick="2027-11-28"]').click()
    page.wait_for_timeout(500)
    extended = js(page, """
      const t = document.querySelector('#toast span');
      return { end: S.engine.planting('po-none').harvestEnd, toast: t ? t.textContent : '', delay: W.delayOf(S.engine.planting('po-none'), 'out') };
    """)
    check('valid "Keep picking longer…" moves harvestEnd and announces the new last picking day',
          extended["end"] == "2027-11-28" and "kept picking until Nov 28" in extended["toast"] and extended["delay"] and extended["delay"]["to"] == "2027-11-28",
          extended)
    js(page, "A.undo();")
    page.wait_for_timeout(400)
    check("Undo puts the extended Pull out back identically",
          js(page, "return A.contentKey();") == key_before_delay)

    # Test ticking 14 days early (clock is Nov 10, Pull out is Nov 24 -> 14 days early!)
    js(page, "V.show('2027-11-24');")
    page.wait_for_timeout(400)
    before_early = js(page, "return { key: A.contentKey(), worth: forecastTotal(), yield: V.yieldTotal(S.engine, ['po-none']) };")
    page.locator(f'.tk-row[data-line="{none_row_key}"] [data-hook="tasks-tick"]').click()
    page.wait_for_timeout(400)
    ahead_ask = js(page, "const a = hook('tasks-ahead-ask'); return { open: !$('tkPop').hidden, text: a ? a.textContent : '' };")
    check("ticking a Pull out row 14 days early asks first and previews the forecast drop",
          ahead_ask["open"] and "14 days" in ahead_ask["text"] and "forecast drops by" in ahead_ask["text"], ahead_ask)
    page.locator('[data-hook="tasks-ahead-yes"]').click()
    page.wait_for_timeout(600)
    ticked = js(page, """
      const p = S.engine.planting('po-none');
      const t = document.querySelector('#toast span');
      const acts = hooks('toast-action', $('toast')).map(b => b.textContent);
      return {
        flip: p.done && p.done.flip,
        outKey: p.done && p.done.out,
        toast: t ? t.textContent : '',
        acts,
        worth: forecastTotal(),
        yieldAfter: V.yieldTotal(S.engine, ['po-none'])
      };
    """)
    check("ticking early records done.flip, drops the forecast, and shows exact early-tick toast with Undo",
          ticked["flip"] == "2027-11-10" and not ticked["outKey"] and
          f"{staged['tom']} recorded as out on Nov 10, 14 days early. The forecast drops by " in ticked["toast"] and
          "Undo" in ticked["acts"] and ticked["worth"] < before_early["worth"] and
          ticked["yieldAfter"]["units"] < before_early["yield"]["units"], ticked)

    # Undo puts everything back identically
    js(page, "A.undo();")
    page.wait_for_timeout(450)
    after_undo_tick = js(page, "return { key: A.contentKey(), worth: forecastTotal(), done: S.engine.planting('po-none').done || null };")
    check("Undo after ticking Pull out restores plan and forecast identically",
          after_undo_tick["key"] == before_early["key"] and abs(after_undo_tick["worth"] - before_early["worth"]) < 1e-6 and not after_undo_tick["done"],
          after_undo_tick)

    # Undo the staged plantings back to the clean plan
    js(page, "A.undo();")
    page.wait_for_timeout(400)
    check("plan returns cleanly to its initial state after removing staged check rows",
          js(page, "return A.contentKey();") == key0 and abs(js(page, "return forecastTotal();") - worth0) < 1e-6)

    # ── Part 2: Yield card confirm line (js/yieldcard.js) ──
    page.click('[data-view-btn="assume"]')
    page.wait_for_timeout(500)
    page.click('[data-as-mode="harvest"]')
    page.wait_for_timeout(500)
    page.click('[data-ah-way="card"]')
    page.wait_for_timeout(500)
    yc_prep = js(page, """
      const eng = S.engine, y = A.planYear();
      const sell = (S.plan.assumptions && S.plan.assumptions.sell) || {};
      const cand = [...document.querySelectorAll('#ycList .yc-item')].map(b => b.dataset.crop).find(cid => {
        const lines = W.lines(eng, S.plan, y).filter(l => l.section === 'out' && l.crop.id === cid && l.open.length);
        const c = eng.crop(cid);
        const isSeason = c && c.harvestMode === 'season' && !(sell[cid] && sell[cid].days != null);
        return lines.length > 0 && isSeason && lines.some(l => l.members.some(m => eng.envOf(m.r.b) === 'heated'));
      });
      return { cid: cand || null };
    """)
    check("found a heated-house season crop with open Pull out rows for the Yield card check", bool(yc_prep["cid"]), yc_prep)
    if yc_prep["cid"]:
        page.click(f'#ycList .yc-item[data-crop="{yc_prep["cid"]}"]')
        page.wait_for_timeout(400)
        want_po = js(page, """
          const eng = S.engine, y = A.planYear(), cid = arg;
          const ops = A.sellOps(cid, { until: { heated: '10-15' } });
          const next = A.engineAfter(ops);
          const before = W.lines(eng, S.plan, y).filter(l => l.section === 'out' && l.crop.id === cid && l.open.length);
          let n = 0;
          for (const l of before) {
            if (l.open.some(m => { const q = next.planting(m.p.id); const st = q && W.step(next, q, 'out'); return !st || E.d2s(st.planned) !== l.date; })) n++;
          }
          const inp = $('ycCard').querySelector('[data-hook="harvest-until"][data-place="heated"]');
          if (inp) { inp.value = `${y}-10-15`; inp.dispatchEvent(new Event('change', { bubbles: true })); }
          return { n, fired: !!inp };
        """, yc_prep["cid"])
        page.wait_for_timeout(500)
        yc_dlg = js(page, """
          const d = document.querySelector('dialog[open]');
          const po = d && hook('harvest-pullouts', d);
          return { open: !!d, text: po ? po.textContent : '', n: po ? +po.dataset.n : 0 };
        """)
        check("Yield card confirm dialog says how many Pull out rows on Tasks move",
              want_po["fired"] and want_po["n"] > 0 and yc_dlg["open"] and yc_dlg["n"] == want_po["n"] and "Pull out row" in yc_dlg["text"] and "on Tasks" in yc_dlg["text"],
              {"want": want_po, "dlg": yc_dlg})
        page.locator("dialog[open] .dialog-actions .btn:not(.primary)").click()
        page.wait_for_timeout(300)

    ctx.close()

    # ── Part 3: Loose ends ("When you have a minute") on Nov 28, 2027 (past Nov 24 due date) ──
    ctx2, page2 = open_page(WIDTH, 900, (2027, 11, 28))
    # Stage a Nov 24 Tomato Pull out (and a Dec 2 Lettuce follower on a second bed to verify refusal + grouping!)
    li_stage = js(page2, """
      const eng = S.engine, y = A.planYear();
      const tom = eng.crops().find(c => /^tomato$/i.test(c.name)) || eng.crops().find(c => /tomato/i.test(c.name));
      const letC = eng.crops().find(c => /^lettuce$/i.test(c.name)) || eng.crops().find(c => /lettuce/i.test(c.name) && c.id !== tom.id);
      const house = S.plan.gardens.find(g => g.active !== false && S.plan.beds.some(b => b.gardenId === g.id && eng.isSoilBed(b) && eng.envOf(b) === 'heated'));
      const b1 = { id: 'li-b1', gardenId: house.id, bed: '81', type: 'RB', l: 50, w: 3, active: true };
      const b2 = { id: 'li-b2', gardenId: house.id, bed: '82', type: 'RB', l: 50, w: 3, active: true };
      const p1 = { id: 'li-p1', cropId: tom.id, bedId: 'li-b1', date: `${y}-05-01`, harvestEnd: `${y}-11-24`, turnover: 7, ft: 50 };
      const p2 = { id: 'li-p2', cropId: tom.id, bedId: 'li-b2', date: `${y}-05-01`, harvestEnd: `${y}-11-24`, turnover: 7, ft: 50 };
      const fol = { id: 'li-fol', cropId: letC.id, bedId: 'li-b2', date: `${y}-12-12`, harvestEnd: `${y}-12-30`, ft: 50 };
      const beforeNeeds = LRFPanels.needsYou(LRFPanels.looseEnds());
      A.commit('Stage overdue Pull out', [
        { kind: 'bed', before: null, after: b1 },
        { kind: 'bed', before: null, after: b2 },
        { before: null, after: p1 },
        { before: null, after: p2 },
        { before: null, after: fol }
      ], { unchecked: true });
      const afterNeeds = LRFPanels.needsYou(LRFPanels.looseEnds());
      const rows = LRFPanels.looseEnds();
      const target = rows.find(r => r.key.startsWith('pullout:' + tom.id + '|' + house.id + '|2027-11-24'));
      return { beforeNeeds, afterNeeds, house: house.name, key: target ? target.key : '', kind: target ? target.kind : '', name: target ? target.name : '' };
    """)
    page2.evaluate("LRFPanels.settled()")
    page2.wait_for_timeout(400)
    check('overdue Pull out sits under "When you have a minute", once per crop/house/day, and does not raise the orange badge count',
          li_stage["beforeNeeds"] == li_stage["afterNeeds"] and li_stage["kind"] == "minute" and
          li_stage["name"] == f"Are the tomatoes still in {li_stage['house']}, beds 81 and 82? They were due out Nov 24.", li_stage)

    key_li = js(page2, "return A.contentKey();")
    page2.click("#settleBadge")
    page2.wait_for_timeout(350)
    loose_ui = js(page2, """
      const box = $('looseList');
      const row = box && box.querySelector(`[data-hook="loose-pullout"][data-loose="${arg}"]`);
      return {
        open: !!box,
        found: !!row,
        text: row ? (row.querySelector('.loose-ask-text') || {}).textContent : '',
        still: row ? (hook('loose-still', row) || {}).textContent : '',
        out: row ? (hook('loose-out', row) || {}).textContent : ''
      };
    """, li_stage["key"])
    check('Loose ends displays the overdue prompt with "Still picking…" and "Already out…" buttons',
          loose_ui["open"] and loose_ui["found"] and loose_ui["still"] == "Still picking…" and loose_ui["out"] == "Already out…" and
          "Are the tomatoes still in" in loose_ui["text"], loose_ui)

    # Test Still picking… -> refusal when overlapping Dec 12 Lettuce (Dec 8 + 7d = Dec 15 >= Dec 12), then valid extension to Dec 2
    page2.locator(f'#looseList [data-loose="{li_stage["key"]}"] [data-hook="loose-still"]').click()
    page2.wait_for_timeout(350)
    still_open = js(page2, "const d = hook('loose-still-dlg'); return { open: !!d && d.open, h2: d ? (d.querySelector('h2') || {}).textContent : '' };")
    check('Still picking… opens modal dialog titled "Keep picking until"',
          still_open["open"] and still_open["h2"] == "Keep picking until", still_open)

    page2.fill('[data-hook="loose-still-date"]', "2027-12-08")
    page2.click('[data-hook="loose-still-save"]')
    page2.wait_for_timeout(350)
    still_ref = js(page2, """
      const d = hook('loose-still-dlg');
      const st = d && hook('loose-pull-status', d);
      return { stillOpen: !!d && d.open, status: st ? st.textContent : '', key: A.contentKey() };
    """)
    check("Still picking… refuses an overlapping extension inline inside the dialog and changes nothing",
          still_ref["stillOpen"] and "Nothing changed" in still_ref["status"] and still_ref["key"] == key_li, still_ref)

    page2.fill('[data-hook="loose-still-date"]', "2027-12-02")
    page2.click('[data-hook="loose-still-save"]')
    page2.wait_for_timeout(450)
    still_ok = js(page2, """
      return {
        closed: !hook('loose-still-dlg'),
        end1: S.engine.planting('li-p1').harvestEnd,
        end2: S.engine.planting('li-p2').harvestEnd,
        stillInLoose: LRFPanels.looseEnds().some(r => r.key === arg)
      };
    """, li_stage["key"])
    check("Still picking… with a valid date extends both beds and clears the Loose ends prompt",
          still_ok["closed"] and still_ok["end1"] == "2027-12-02" and still_ok["end2"] == "2027-12-02" and not still_ok["stillInLoose"], still_ok)
    js(page2, "A.undo();")
    page2.wait_for_timeout(400)
    check("Undo after Still picking… puts both beds back identically",
          js(page2, "return A.contentKey();") == key_li)

    # Test Already out… -> early date previews forecast drop, saves done.flip, clears Loose ends, Undo restores
    page2.click("#settleBadge")
    page2.wait_for_timeout(350)
    page2.locator(f'#looseList [data-loose="{li_stage["key"]}"] [data-hook="loose-out"]').click()
    page2.wait_for_timeout(350)
    page2.fill('[data-hook="loose-out-date"]', "2027-11-10")
    page2.wait_for_timeout(200)
    out_preview = js(page2, "const d = hook('loose-out-dlg'), st = d && hook('loose-pull-status', d); return { open: !!d && d.open, status: st ? st.textContent : '' };")
    check("Already out… previews early days and forecast drop inline",
          out_preview["open"] and "14 days early" in out_preview["status"] and "forecast drops by" in out_preview["status"], out_preview)

    page2.click('[data-hook="loose-out-save"]')
    page2.wait_for_timeout(500)
    out_saved = js(page2, """
      const p1 = S.engine.planting('li-p1'), p2 = S.engine.planting('li-p2');
      const t = document.querySelector('#toast span');
      return {
        closed: !hook('loose-out-dlg'),
        flip1: p1.done && p1.done.flip,
        flip2: p2.done && p2.done.flip,
        toast: t ? t.textContent : '',
        stillInLoose: LRFPanels.looseEnds().some(r => r.key === arg)
      };
    """, li_stage["key"])
    check("Already out… records done.flip on both beds, shows approved toast, and clears Loose ends",
          out_saved["closed"] and out_saved["flip1"] == "2027-11-10" and out_saved["flip2"] == "2027-11-10" and
          "Tomato recorded as out on Nov 10, 14 days early. The forecast drops by " in out_saved["toast"] and
          not out_saved["stillInLoose"], out_saved)
    js(page2, "A.undo();")
    page2.wait_for_timeout(400)
    check("Undo after Already out… puts both beds back identically",
          js(page2, "return A.contentKey();") == key_li)

    # Partial failure on Already out… (bed 82 already has harvest recorded Nov 12; saving Nov 10 records bed 81 and reports bed 82 left as it was)
    js(page2, """
      const p2 = S.engine.planting('li-p2');
      A.commit('Record harvest on bed 82', [{ before: p2, after: { ...p2, done: { ...(p2.done || {}), harvest: '2027-11-12' } } }], { unchecked: true });
    """)
    page2.wait_for_timeout(300)
    page2.click("#settleBadge")
    page2.wait_for_timeout(350)
    page2.locator(f'#looseList [data-loose="{li_stage["key"]}"] [data-hook="loose-out"]').click()
    page2.wait_for_timeout(350)
    page2.fill('[data-hook="loose-out-date"]', "2027-11-10")
    page2.click('[data-hook="loose-out-save"]')
    page2.wait_for_timeout(450)
    part_out = js(page2, """
      const p1 = S.engine.planting('li-p1'), p2 = S.engine.planting('li-p2');
      const t = document.querySelector('#toast span');
      return {
        closed: !hook('loose-out-dlg'),
        flip1: p1.done && p1.done.flip,
        flip2: p2.done && p2.done.flip,
        toast: t ? t.textContent : ''
      };
    """)
    check("Already out… on partial failure records the valid bed and names the skipped bed in the toast",
          part_out["closed"] and part_out["flip1"] == "2027-11-10" and not part_out["flip2"] and
          "Bed 82 left as it was:" in part_out["toast"], part_out)
    js(page2, "A.undo();")
    page2.wait_for_timeout(350)

    # Total failure on Already out… (both beds have later harvest recorded Nov 12 -> dialog stays open, no Undo step added)
    js(page2, """
      const p1 = S.engine.planting('li-p1');
      A.commit('Record harvest on bed 81', [{ before: p1, after: { ...p1, done: { ...(p1.done || {}), harvest: '2027-11-12' } } }], { unchecked: true });
    """)
    page2.wait_for_timeout(300)
    undo_before_fail = js(page2, "return S.undo.length;")
    page2.click("#settleBadge")
    page2.wait_for_timeout(350)
    page2.locator(f'#looseList [data-loose="{li_stage["key"]}"] [data-hook="loose-out"]').click()
    page2.wait_for_timeout(350)
    page2.fill('[data-hook="loose-out-date"]', "2027-11-10")
    page2.click('[data-hook="loose-out-save"]')
    page2.wait_for_timeout(350)
    all_fail_out = js(page2, """
      const d = hook('loose-out-dlg');
      const st = d && hook('loose-pull-status', d);
      return { open: !!d && d.open, status: st ? st.textContent : '', undo: S.undo.length };
    """)
    check("Already out… when every bed fails keeps the dialog open with inline status and commits nothing",
          all_fail_out["open"] and bool(all_fail_out["status"]) and all_fail_out["undo"] == undo_before_fail, all_fail_out)
    page2.keyboard.press("Escape")
    page2.wait_for_timeout(250)
    js(page2, "A.undo(); A.undo();")
    page2.wait_for_timeout(400)

    # Partial failure on Still picking… (bed 82 is an established stand due Nov 24 -> bed 81 moves, bed 82 is named as left where it was)
    js(page2, """
      const p2 = S.engine.planting('li-p2');
      A.commit('Make bed 82 a stand', [{ before: p2, after: { ...p2, established: true, standEnd: '2027-11-24' } }], { unchecked: true });
    """)
    page2.wait_for_timeout(300)
    page2.click("#settleBadge")
    page2.wait_for_timeout(350)
    page2.locator(f'#looseList [data-loose="{li_stage["key"]}"] [data-hook="loose-still"]').click()
    page2.wait_for_timeout(350)
    page2.fill('[data-hook="loose-still-date"]', "2027-12-02")
    page2.click('[data-hook="loose-still-save"]')
    page2.wait_for_timeout(450)
    part_still = js(page2, """
      const p1 = S.engine.planting('li-p1'), p2 = S.engine.planting('li-p2');
      const t = document.querySelector('#toast span');
      return {
        closed: !hook('loose-still-dlg'),
        end1: p1.harvestEnd,
        end2: p2.standEnd,
        toast: t ? t.textContent : ''
      };
    """)
    check("Still picking… on partial failure moves the valid bed and names the skipped bed in the toast",
          part_still["closed"] and part_still["end1"] == "2027-12-02" and part_still["end2"] == "2027-11-24" and
          "Bed 82 left where it was:" in part_still["toast"], part_still)
    js(page2, "A.undo(); A.undo();")
    page2.wait_for_timeout(400)

    # Test Loose ends Pull out row on a 390px phone sheet
    page2.set_viewport_size({"width": 390, "height": 844})
    page2.wait_for_timeout(500)
    page2.click("#settleBadge")
    page2.wait_for_timeout(350)
    phone_loose = js(page2, """
      const box = $('looseList');
      const row = box && box.querySelector(`[data-hook="loose-pullout"][data-loose="${arg}"]`);
      const sBtn = row && hook('loose-still', row);
      const oBtn = row && hook('loose-out', row);
      return {
        phone: document.body.classList.contains('phone'),
        sheet: !!box && box.classList.contains('loose-sheet'),
        found: !!row,
        stillH: sBtn ? Math.round(sBtn.getBoundingClientRect().height) : 0,
        outH: oBtn ? Math.round(oBtn.getBoundingClientRect().height) : 0,
        side: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    """, li_stage["key"])
    check("on a 390px phone Loose ends shows the overdue Pull out prompt with >= 44px buttons and no overflow",
          phone_loose["phone"] and phone_loose["sheet"] and phone_loose["found"] and
          phone_loose["stillH"] >= 44 and phone_loose["outH"] >= 44 and not phone_loose["side"], phone_loose)

    check("the page raised no error", not errors, errors[:4])
    ctx2.close()
    browser.close()

finish()
