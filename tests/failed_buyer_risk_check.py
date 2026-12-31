"""Issue #767 in a real browser: showing weekly buyer requests/approvals at risk when marking a crop failed.

Covers:
  1. Exact June 25, 2027 (America/New_York) basil scenario on House B bed 3 (p0140):
     3 lb marketable + 1 lb culls harvested Jun 24, 12 lb Corner Bistro + 11 lb Lake Cafe for Jun 21-27.
     Preview shows seasonal impact + inline provisional buyer risk ("Basil · Jun 21–27 · 23 lb requested · 21 lb forecast · 2 lb short"),
     keeps harvested separate from forecast, Review buyers opens Weekly buyer demand without committing,
     confirming matches Weekly buyer demand (21 forecast, 2 more needed), and Undo restores 24 forecast.
  2. Unaffected week (forecast still covers commitments, or commitments in an unaffected week): no warning.
  3. Several affected weeks: first gap inline, "+ 2 more weeks at risk" collapsed on demand,
     weeks without a gap excluded, Review buyers on an extra week opens that exact week without committing.
  4. Personal-use planting: no commercial forecast change, so no buyer-risk warning.
  5. Previously approved/allocated amounts losing coverage: requests distinguished from approvals,
     request + allocation for the same buyer never double-counted.
  6. Side panel Mark as failed preview works identically without committing; buyer details stay grower-only
     and buyer records are never altered.

usage: python3 -I failed_buyer_risk_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]   env: WIDTH=1280, STOP_AT_FAIL=1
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


FAKE_JUNE_25 = (
    "(() => { const fixed = new Date('2027-06-25T14:00:00Z').valueOf();"
    " const R = Date;"
    " class D extends R { constructor(...a) { super(...(a.length ? a : [fixed])); }"
    " static now() { return fixed; } }"
    " window.Date = D; })();"
)

PRE = (
    "const A = LRFApp, S = A.state, E = LRFEngine, W = LRFWeek, F = LRFForecast;"
    "const hook = (n, el) => (el || document).querySelector('[data-hook=\"' + n + '\"]');"
    "const hooks = (n, el) => [...(el || document).querySelectorAll('[data-hook=\"' + n + '\"]')];"
    "const drawn = el => !!el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none';"
)


def js(page, body, arg=None):
    return page.evaluate("(arg) => { %s %s }" % (PRE, body), arg)


def set_demand(page, demand, allocations=None):
    js(page, """
      const [demand, allocations] = arg;
      const before = S.plan.lrfNext?.buyerDemand || null;
      A.commit('Set buyer demand for check', [{ kind: 'own', key: 'buyerDemand', before, after: demand && demand.length ? demand : null }]);
      if (allocations !== null) {
        const next = { ...S.plan, lrfNext: { ...(S.plan.lrfNext || {}) } };
        if (allocations.length) next.lrfNext.buyerAllocations = allocations;
        else delete next.lrfNext.buyerAllocations;
        S.plan = next;
        S.engine = E.create(next, LRFLibrary);
      } else if (S.plan.lrfNext && S.plan.lrfNext.buyerAllocations) {
        const next = { ...S.plan, lrfNext: { ...S.plan.lrfNext } };
        delete next.lrfNext.buyerAllocations;
        S.plan = next;
        S.engine = E.create(next, LRFLibrary);
      }
      return null;
    """, [demand, allocations])
    page.wait_for_timeout(150)


def open_card_fail_cal(page, planting_id="p0140"):
    js(page, """
      LRFCard.turn(true);
      A.setDate(E.s2d('2027-06-25'));
      A.setView('timeline');
      A.select({ type: 'planting', id: arg });
      LRFTimelineCard.more();
      return null;
    """, planting_id)
    page.wait_for_timeout(250)
    page.locator("[data-hook='card-more']").click()
    page.wait_for_timeout(150)
    page.locator("[data-hook='card-menu-item'][data-act='fail']").click()
    page.wait_for_timeout(250)


def close_open_dialogs(page):
    js(page, """
      for (const d of document.querySelectorAll('dialog[open]')) d.close();
      return null;
    """)
    page.wait_for_timeout(150)


def run(pw):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, timezone_id="America/New_York", color_scheme="light")
    ctx.add_init_script(FAKE_JUNE_25)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=60000)
    page.wait_for_timeout(600)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup)
        page.wait_for_timeout(400)
        if page.locator("dialog[open] .btn.primary").count():
            page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000)
        page.wait_for_timeout(1000)

    # ── 1. Exact #767 June 25, 2027 basil scenario on House B bed 3 (p0140) ──
    setup_info = js(page, """
      const p = S.engine.planting('p0140');
      if (!p) return null;
      const steps = W.steps(S.engine, p).filter(st => !st.done && E.d2s(st.planned) < '2027-06-25');
      for (const st of steps) A.recordWork([{ id: p.id, kind: st.kind }], { date: E.d2s(st.planned) });
      const rec = A.recordHarvest({ id: 'h-basil-jun24', plantingId: 'p0140', date: '2027-06-24', thing: '', unit: 'lb', marketable: 3, culls: 1 });
      const beforeDemand = S.plan.lrfNext?.buyerDemand || null;
      const demand = [
        { id: JSON.stringify(['2027-06-21', 'basil|lb', 'c-corner-bistro']), buyerId: 'c-corner-bistro', buyer: 'Corner Bistro', week: '2027-06-21', product: 'basil|lb', cropId: 'basil', name: 'Basil', unit: 'lb', amount: 12 },
        { id: JSON.stringify(['2027-06-21', 'basil|lb', 'name/lake cafe']), buyerId: 'name/lake cafe', buyer: 'Lake Cafe', week: '2027-06-21', product: 'basil|lb', cropId: 'basil', name: 'Basil', unit: 'lb', amount: 11 }
      ];
      A.commit('Save weekly buyer demand', [{ kind: 'own', key: 'buyerDemand', before: beforeDemand, after: demand }]);
      return { id: p.id, rec, today: A.today() };
    """)
    check("setup: basil p0140 has earlier work, 3 lb marketable + 1 lb culls on Jun 24, and 23 lb requests on Jun 21-27",
          bool(setup_info) and setup_info["rec"] is True and setup_info["today"] == "2027-06-25", setup_info)
    if not setup_info:
        finish()

    open_card_fail_cal(page, "p0140")
    page.screenshot(path=str(shots / "fail-preview-basil.png"))

    preview = js(page, """
      const cal = document.querySelector('[data-hook="card-cal"][data-use="card-fail-cal"]');
      const says = hook('card-fail-says', cal);
      const risk = hook('fail-buyer-risk', cal);
      const first = hook('fail-buyer-risk-first', cal);
      const picked = hook('fail-buyer-harvested', cal);
      const review = hook('fail-buyer-review', cal);
      const more = hook('fail-buyer-more', cal);
      return {
        cal: drawn(cal),
        says: says ? says.textContent : '',
        provisional: risk ? risk.dataset.provisional : null,
        first: first ? first.textContent : '',
        picked: picked ? picked.textContent : '',
        reviewText: review ? review.textContent : '',
        reviewProduct: review ? review.dataset.product : '',
        reviewWeek: review ? review.dataset.week : '',
        hasMore: !!more,
        failedNow: !!(S.engine.planting('p0140').failed && S.engine.planting('p0140').failed.on)
      };
    """)
    check("#767: failure preview keeps seasonal impact (52 lb, $635, 1 task) and shows inline provisional gap for Jun 21-27",
          preview["cal"]
          and "52 lb comes off the forecast" in preview["says"]
          and "$635 of projected revenue" in preview["says"]
          and "1 task leaves Tasks" in preview["says"]
          and preview["provisional"] == "true"
          and "Preview" in preview["first"]
          and "Basil · Jun 21–27 · 23 lb requested · 21 lb forecast · 2 lb short" in preview["first"]
          and not preview["hasMore"]
          and not preview["failedNow"],
          preview)
    check("#767: harvested amount (3 lb marketable, no culls) is shown separately and never added to 21 lb forecast",
          "3 lb marketable harvested" in preview["picked"]
          and "21 lb forecast" in preview["first"]
          and "cull" not in preview["picked"].lower(),
          preview)
    check("#767: Review buyers targets basil|lb and 2027-06-21",
          preview["reviewText"] == "Review buyers"
          and preview["reviewProduct"] == "basil|lb"
          and preview["reviewWeek"] == "2027-06-21",
          preview)

    # Clicking Review buyers from preview opens Weekly buyer demand WITHOUT committing the failure
    page.locator("[data-hook='card-cal'] [data-hook='fail-buyer-review']").first.click()
    page.wait_for_timeout(300)
    provisional_review = js(page, """
      const dlg = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
      const prod = dlg && dlg.querySelector('select[aria-label="Demand product"]');
      const week = dlg && dlg.querySelector('select[aria-label="Demand week"]');
      const status = dlg && dlg.querySelector('[role="status"]');
      const calStillOpen = !!document.querySelector('[data-hook="card-cal"][data-use="card-fail-cal"]');
      return {
        open: !!dlg,
        product: prod ? prod.value : '',
        week: week ? week.value : '',
        status: status ? status.textContent : '',
        calStillOpen,
        failed: !!(S.engine.planting('p0140').failed && S.engine.planting('p0140').failed.on)
      };
    """)
    check("#767: clicking Review buyers in preview opens Weekly buyer demand on Basil/Jun 21 and does NOT commit the loss",
          provisional_review["open"]
          and provisional_review["product"] == "basil|lb"
          and provisional_review["week"] == "2027-06-21"
          and "23 ordered · 24 forecast available · 1 above orders" in provisional_review["status"]
          and not provisional_review["calStillOpen"]
          and not provisional_review["failed"],
          provisional_review)
    close_open_dialogs(page)

    # Dismissing the calendar with Escape does NOT commit the loss
    open_card_fail_cal(page, "p0140")
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    dismissed = js(page, """
      return {
        calOpen: !!document.querySelector('[data-hook="card-cal"][data-use="card-fail-cal"]'),
        failed: !!(S.engine.planting('p0140').failed && S.engine.planting('p0140').failed.on)
      };
    """)
    check("#767: dismissing the failure preview leaves the planting unfailed",
          not dismissed["calOpen"] and not dismissed["failed"], dismissed)

    # Confirm failure on Jun 25; Weekly buyer demand must agree (21 forecast, 2 more needed); buyer records untouched
    demand_before_confirm = js(page, "return JSON.stringify(S.plan.lrfNext?.buyerDemand || []);")
    open_card_fail_cal(page, "p0140")
    page.locator("[data-hook='card-cal'][data-use='card-fail-cal'] [data-hook='card-cal-day'][data-day='2027-06-25']").click()
    # what goes in the bed is asked next; leaving it there keeps the failure, and the card says what it did
    page.wait_for_selector("[data-hook='fail-page']")
    page.keyboard.press("Escape")
    page.wait_for_selector("[data-hook='fail-page']", state="detached")
    after_confirm = js(page, """
      const p = S.engine.planting('p0140');
      const cardFailed = hook('card-failed');
      const risk = hook('fail-buyer-risk', cardFailed);
      const first = hook('fail-buyer-risk-first', cardFailed);
      return {
        failedOn: p.failed && p.failed.on,
        demandSame: JSON.stringify(S.plan.lrfNext?.buyerDemand || []) === arg,
        provisional: risk ? risk.dataset.provisional : null,
        first: first ? first.textContent : ''
      };
    """, demand_before_confirm)
    check("#767: confirming failure keeps buyer records unchanged and shows confirmed gap on the failed card",
          after_confirm["failedOn"] == "2027-06-25"
          and after_confirm["demandSame"]
          and after_confirm["provisional"] == "false"
          and "Basil · Jun 21–27 · 23 lb requested · 21 lb forecast · 2 lb short" in after_confirm["first"]
          and "Preview" not in after_confirm["first"],
          after_confirm)

    page.locator("[data-hook='card-failed'] [data-hook='fail-buyer-review']").first.click()
    page.wait_for_timeout(300)
    confirmed_review = js(page, """
      const dlg = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
      const prod = dlg && dlg.querySelector('select[aria-label="Demand product"]');
      const week = dlg && dlg.querySelector('select[aria-label="Demand week"]');
      const status = dlg && dlg.querySelector('[role="status"]');
      const comp = dlg && hook('fc-week-comparison', dlg);
      return {
        open: !!dlg,
        product: prod ? prod.value : '',
        week: week ? week.value : '',
        status: status ? status.textContent : '',
        comp: comp ? comp.textContent : ''
      };
    """)
    check("#767: after confirmation, Weekly buyer demand agrees with preview (21 forecast, 2 more needed) and keeps 3 marketable / 1 culls",
          confirmed_review["open"]
          and confirmed_review["product"] == "basil|lb"
          and confirmed_review["week"] == "2027-06-21"
          and "23 ordered · 21 forecast available · 2 more needed" in confirmed_review["status"]
          and "3 marketable picked · 1 culls" in confirmed_review["comp"],
          confirmed_review)
    close_open_dialogs(page)

    # Undo restores the prior position cleanly
    js(page, "A.undo(); return null;")
    page.wait_for_timeout(300)
    LRF_after_undo = js(page, """
      LRFHarvestView.openBuyerDemand('basil|lb', '2027-06-21');
      const dlg = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
      const status = dlg ? dlg.querySelector('[role="status"]').textContent : '';
      if (dlg) dlg.close();
      return { failed: !!(S.engine.planting('p0140').failed && S.engine.planting('p0140').failed.on), status };
    """)
    check("#767: Undo restores p0140 and restores Weekly buyer demand to 24 forecast available",
          not LRF_after_undo["failed"] and "23 ordered · 24 forecast available · 1 above orders" in LRF_after_undo["status"],
          LRF_after_undo)

    # ── 2. Unaffected week (covered after failure + unrelated week) -> NO warning ──
    set_demand(page, [
        {"id": json.dumps(["2027-06-21", "basil|lb", "c-corner-bistro"]), "buyerId": "c-corner-bistro", "buyer": "Corner Bistro", "week": "2027-06-21", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 20},
        {"id": json.dumps(["2027-05-17", "basil|lb", "c-corner-bistro"]), "buyerId": "c-corner-bistro", "buyer": "Corner Bistro", "week": "2027-05-17", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 50}
    ])
    open_card_fail_cal(page, "p0140")
    unaffected = js(page, """
      const cal = document.querySelector('[data-hook="card-cal"][data-use="card-fail-cal"]');
      return { hasRisk: !!hook('fail-buyer-risk', cal), risks: A.previewFailed('p0140', '2027-06-25').buyerRisks.length };
    """)
    check("#767 edge case: no warning when forecast still covers commitments or demand is in unaffected weeks",
          not unaffected["hasRisk"] and unaffected["risks"] == 0, unaffected)
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)

    # ── 3. Several affected weeks (with a gapless week in between) ──
    set_demand(page, [
        {"id": json.dumps(["2027-06-21", "basil|lb", "c-corner-bistro"]), "buyerId": "c-corner-bistro", "buyer": "Corner Bistro", "week": "2027-06-21", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 12},
        {"id": json.dumps(["2027-06-21", "basil|lb", "name/lake cafe"]), "buyerId": "name/lake cafe", "buyer": "Lake Cafe", "week": "2027-06-21", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 11},
        # Covered week: 15 lb requested vs 17 lb after failure -> NO gap!
        {"id": json.dumps(["2027-06-28", "basil|lb", "c-corner-bistro"]), "buyerId": "c-corner-bistro", "buyer": "Corner Bistro", "week": "2027-06-28", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 15},
        # Short week 2: 20 lb requested vs 17 lb after failure -> 3 lb short
        {"id": json.dumps(["2027-07-05", "basil|lb", "c-corner-bistro"]), "buyerId": "c-corner-bistro", "buyer": "Corner Bistro", "week": "2027-07-05", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 20},
        # Short week 3: 19 lb requested vs 17 lb after failure -> 2 lb short
        {"id": json.dumps(["2027-07-12", "basil|lb", "name/lake cafe"]), "buyerId": "name/lake cafe", "buyer": "Lake Cafe", "week": "2027-07-12", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 19}
    ])
    open_card_fail_cal(page, "p0140")
    multi_collapsed = js(page, """
      const cal = document.querySelector('[data-hook="card-cal"][data-use="card-fail-cal"]');
      const more = hook('fail-buyer-more', cal);
      const sum = hook('fail-buyer-more-summary', cal);
      return {
        first: hook('fail-buyer-risk-first', cal)?.textContent || '',
        hasMore: !!more,
        open: more ? more.open : null,
        summary: sum ? sum.textContent : ''
      };
    """)
    check("#767 edge case: several affected weeks show first gap inline and '+ 2 more weeks at risk' collapsed (excluding gapless Jun 28)",
          "Jun 21–27" in multi_collapsed["first"]
          and multi_collapsed["hasMore"]
          and multi_collapsed["open"] is False
          and multi_collapsed["summary"] == "+ 2 more weeks at risk",
          multi_collapsed)

    page.locator("[data-hook='card-cal'] [data-hook='fail-buyer-more-summary']").click()
    page.wait_for_timeout(200)
    page.screenshot(path=str(shots / "fail-preview-multi-weeks.png"))
    multi_open = js(page, """
      const cal = document.querySelector('[data-hook="card-cal"][data-use="card-fail-cal"]');
      const items = hooks('fail-buyer-risk-item', cal).map(li => ({ week: li.dataset.week, text: li.textContent }));
      return { items };
    """)
    check("#767 edge case: expanding details shows Jul 5-11 (3 lb short) and Jul 12-18 (2 lb short) and omits gapless Jun 28",
          len(multi_open["items"]) == 2
          and multi_open["items"][0]["week"] == "2027-07-05"
          and "3 lb short" in multi_open["items"][0]["text"]
          and multi_open["items"][1]["week"] == "2027-07-12"
          and "2 lb short" in multi_open["items"][1]["text"],
          multi_open)

    # Clicking Review buyers on the Jul 5 extra week opens Weekly buyer demand on Jul 5 without committing
    page.locator("[data-hook='card-cal'] [data-hook='fail-buyer-risk-item'][data-week='2027-07-05'] [data-hook='fail-buyer-review']").click()
    page.wait_for_timeout(250)
    extra_review = js(page, """
      const dlg = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
      const week = dlg && dlg.querySelector('select[aria-label="Demand week"]');
      const prod = dlg && dlg.querySelector('select[aria-label="Demand product"]');
      return { open: !!dlg, product: prod ? prod.value : '', week: week ? week.value : '', failed: !!(S.engine.planting('p0140').failed && S.engine.planting('p0140').failed.on) };
    """)
    check("#767 edge case: Review buyers on an extra week opens that exact week without committing failure",
          extra_review["open"] and extra_review["product"] == "basil|lb" and extra_review["week"] == "2027-07-05" and not extra_review["failed"],
          extra_review)
    close_open_dialogs(page)

    # ── 4. Personal-use planting -> NO buyer-risk warning ──
    js(page, "A.setUse('planting', ['p0140'], 'personal'); return null;")
    page.wait_for_timeout(200)
    open_card_fail_cal(page, "p0140")
    personal = js(page, """
      const cal = document.querySelector('[data-hook="card-cal"][data-use="card-fail-cal"]');
      return {
        use: S.engine.planting('p0140').use || null,
        hasRisk: !!hook('fail-buyer-risk', cal),
        risks: A.previewFailed('p0140', '2027-06-25').buyerRisks.length
      };
    """)
    check("#767 edge case: personal-use planting shows no buyer-risk warning",
          personal["use"] == "personal" and not personal["hasRisk"] and personal["risks"] == 0, personal)
    page.keyboard.press("Escape")
    js(page, "A.undo(); return null;")
    page.wait_for_timeout(200)

    # ── 5. Approved/allocated amounts & no double-counting of request + allocation ──
    # 5a. Same buyer has 12 lb request + 12 lb allocation -> counts once (12 <= 21 -> NO warning!)
    set_demand(page, [
        {"id": "req-cb-jun21", "buyerId": "c-corner-bistro", "buyer": "Corner Bistro", "week": "2027-06-21", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 12}
    ], allocations=[
        {"id": "alloc-cb-jun21", "buyerId": "c-corner-bistro", "buyer": "Corner Bistro", "week": "2027-06-21", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 12}
    ])
    nodouble = js(page, "return A.previewFailed('p0140', '2027-06-25').buyerRisks;")
    check("#767 edge case: request + matching allocation for same buyer is never double-counted (12 <= 21 gives 0 risks)",
          len(nodouble) == 0, nodouble)

    # 5b. Previously approved 22 lb loses coverage (with matching 22 lb request too -> still 22 lb approved, 1 lb short, NOT 44!)
    set_demand(page, [
        {"id": "req-cb-jun21", "buyerId": "c-corner-bistro", "buyer": "Corner Bistro", "week": "2027-06-21", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 22},
        {"id": "app-cb-jun21", "buyerId": "c-corner-bistro", "buyer": "Corner Bistro", "week": "2027-06-21", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 22, "status": "approved"}
    ], allocations=[])
    open_card_fail_cal(page, "p0140")
    approved_only = js(page, """
      const cal = document.querySelector('[data-hook="card-cal"][data-use="card-fail-cal"]');
      return {
        first: hook('fail-buyer-risk-first', cal)?.textContent || '',
        risks: A.previewFailed('p0140', '2027-06-25').buyerRisks
      };
    """)
    check("#767 edge case: previously approved 22 lb losing coverage reads '22 lb approved · 21 lb forecast · 1 lb short' without double-counting",
          len(approved_only["risks"]) == 1
          and approved_only["risks"][0]["approved"] == 22
          and approved_only["risks"][0]["requested"] == 0
          and approved_only["risks"][0]["approvedLostCoverage"] is True
          and "22 lb approved · 21 lb forecast · 1 lb short" in approved_only["first"],
          approved_only)
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)

    # 5c. Mixed approved (18 lb) + unapproved request (5 lb) on Jul 5 (forecast 24 -> 17: 6 lb short total, 1 lb approved short)
    set_demand(page, [
        {"id": "app-cb-jul5", "buyerId": "c-corner-bistro", "buyer": "Corner Bistro", "week": "2027-07-05", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 18, "status": "approved"},
        {"id": "req-lc-jul5", "buyerId": "name/lake cafe", "buyer": "Lake Cafe", "week": "2027-07-05", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 5}
    ], allocations=[])
    open_card_fail_cal(page, "p0140")
    mixed = js(page, """
      const cal = document.querySelector('[data-hook="card-cal"][data-use="card-fail-cal"]');
      return {
        first: hook('fail-buyer-risk-first', cal)?.textContent || '',
        risks: A.previewFailed('p0140', '2027-06-25').buyerRisks
      };
    """)
    check("#767 edge case: mixed approved + requested distinguishes both and flags approved coverage loss",
          len(mixed["risks"]) == 1
          and "18 lb approved · 5 lb requested · 17 lb forecast · 6 lb short (1 lb approved short)" in mixed["first"],
          mixed)
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)

    # ── 6. Side panel Mark as failed preview + grower-only check ──
    set_demand(page, [
        {"id": json.dumps(["2027-06-21", "basil|lb", "c-corner-bistro"]), "buyerId": "c-corner-bistro", "buyer": "Corner Bistro", "week": "2027-06-21", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 12},
        {"id": json.dumps(["2027-06-21", "basil|lb", "name/lake cafe"]), "buyerId": "name/lake cafe", "buyer": "Lake Cafe", "week": "2027-06-21", "product": "basil|lb", "cropId": "basil", "name": "Basil", "unit": "lb", "amount": 11}
    ], allocations=[])
    js(page, """
      LRFCard.turn(false);
      A.setView('timeline');
      A.select({ type: 'planting', id: 'p0140' });
      return null;
    """)
    page.wait_for_timeout(250)
    page.locator("[data-hook='panel-fail']").click()
    page.wait_for_timeout(250)
    panel_preview = js(page, """
      const box = hook('panel-fail-box');
      const first = hook('fail-buyer-risk-first', box);
      const review = hook('fail-buyer-review', box);
      return {
        box: drawn(box),
        first: first ? first.textContent : '',
        hasReview: drawn(review)
      };
    """)
    check("#767: side panel Mark as failed preview shows the same inline buyer risk and Review buyers link",
          panel_preview["box"]
          and "Basil · Jun 21–27 · 23 lb requested · 21 lb forecast · 2 lb short" in panel_preview["first"]
          and panel_preview["hasReview"],
          panel_preview)
    page.locator("[data-hook='panel-fail-box'] [data-hook='fail-buyer-review']").click()
    page.wait_for_timeout(250)
    panel_review = js(page, """
      const dlg = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
      const failed = !!(S.engine.planting('p0140').failed && S.engine.planting('p0140').failed.on);
      if (dlg) dlg.close();
      return { open: !!dlg, failed };
    """)
    check("#767: Review buyers in side panel preview opens Weekly buyer demand without committing failure",
          panel_review["open"] and not panel_review["failed"], panel_review)

    # Buyer-facing season sheet stays grower-only (never leaks other buyers or failure preview prompts)
    privacy = js(page, """
      const m = LRFHarvestView.model('commercial');
      const buyer = F.buyers(S.plan).find(b => b.id === 'c-corner-bistro');
      const txt = F.seasonText(m, { farm: S.plan.settings.farm || 'Farm', buyer, prices: true, demand: S.plan.lrfNext?.buyerDemand || [], customers: S.plan.customers || [], engine: S.engine });
      return { hasOther: txt.includes('Lake Cafe'), hasPrompt: txt.includes('Review buyers') };
    """)
    check("#767: buyer-facing season sheet stays private (never leaks Lake Cafe or grower Review buyers prompt)",
          not privacy["hasOther"] and not privacy["hasPrompt"], privacy)

    check("no console or page errors", len(errors) == 0, errors)
    browser.close()
    finish()


with sync_playwright() as pw:
    run(pw)
