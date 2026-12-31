"""Loading a newer backup over a plan that has things established here: what is kept, and that the page says so.
usage: python3 -I carry_check.py <site-dir> <backup.zip> <shots-dir>
"""
import functools, http.server, json, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

site, backup, shots = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
shots.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(site)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = {}, [], []


def check(name, ok, detail=None):
    results[name] = {"ok": bool(ok), **({"detail": detail} if detail is not None else {})}
    if not ok:
        failed.append(name)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    page = browser.new_context(viewport={"width": 1480, "height": 900}).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    js = lambda expr: page.evaluate(f"(() => {{ const A = LRFApp, S = A.state, E = LRFEngine, T = LRFTrays, eng = S.engine; return {expr}; }})()")

    def load(confirm):
        page.set_input_files("#importFile", backup)
        said = None
        if confirm:
            page.wait_for_selector("dialog.dialog", timeout=60000)
            said = page.locator("dialog.dialog p").inner_text()
            page.locator("dialog.dialog .btn.danger").click()
        page.wait_for_function("!LRFApp.isSample() && /Saved/.test(document.getElementById('saveState').textContent)", timeout=120000)
        page.wait_for_timeout(1500)
        return said

    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    page.wait_for_timeout(600)
    load(False)
    first = js("({plantings: S.plan.plantings.length, from: ((S.plan.liveTrayPlans || [])[0] || {}).from, own: Object.keys(S.plan.lrfNext).sort(), backup: S.plan.lrfNext.backup, toast: document.querySelector('#toast span').textContent})")
    # What the lines below are about is found in the backup, and said by name when it is not there: a backup says when it was made, and
    # the Monday rule needs a tray demand whose first day is not a Monday (and has a Monday before its last day) to have anything to move.
    opens = js("(f => ({ from: f || null, monday: f ? T.mondayOnOrAfter(f) : null, through: ((S.plan.liveTrayPlans || [])[0] || {}).through || null }))(((S.plan.liveTrayPlans || [])[0] || {}).from)")
    check("the backup says when it was made", bool(first["backup"]), first["backup"])
    check("the backup has a tray demand that opens mid-week, for the Monday rule to move", bool(opens["from"]) and opens["monday"] != opens["from"] and opens["monday"] <= (opens["through"] or ""), opens)
    check("a first load brings the backup as it is: nothing to carry, mid-week opening and all", first["plantings"] > 600 and "facts" not in first["own"] and "trayStart" not in first["own"] and first["backup"] and "Kept" not in first["toast"], first)

    # establish things here: an assumption, a seed rate, a garden's conditions, a bed's length, crates on benches, trays on Mondays
    made = page.evaluate("""(async () => { const A = LRFApp, S = A.state, eng = S.engine;
      await A.setAssumption('crops', 'carrot', 'field', 71, 'Carrot in the field: 71 days');
      const crop = S.plan.crops.find(c => c.micro); A.commit('seed', [{ kind: 'crop', before: crop, after: { ...crop, seedG: 14 } }], { unchecked: true });
      const garden = S.plan.gardens.find(g => g.type === 'greenhouse' && !g.liveTrayPool && g.name.includes('Shade')) || S.plan.gardens.find(g => g.type === 'greenhouse' && !g.liveTrayPool);
      await A.setGardenType(garden.id, 'tunnel');
      const dialog = document.querySelector('dialog.dialog'); if (dialog) dialog.querySelector('.btn.primary').click();
      await new Promise(r => setTimeout(r, 300));
      const bed = S.plan.beds.find(b => A.state.engine.isSoilBed(b) && A.state.engine.plantingsIn(b.id).length === 0); A.updateBeds([bed.id], { l: bed.l + 3 }, 'longer bed');
      A.setOwn('crates', 'bench', 'crates on benches');
      const moved = await A.traysToMonday();
      return { crop: crop.id, garden: garden.id, gardenType: A.state.plan.gardens.find(g => g.id === garden.id).type, bed: bed.id, bedL: bed.l + 3, moved, facts: A.state.plan.lrfNext.facts, from: A.state.plan.liveTrayPlans[0].from, plantings: A.state.plan.plantings.length }; })()""")
    check("changes made here are noted beside the plan", made["gardenType"] == "tunnel" and set(made["facts"].keys()) == {"crops", "gardens", "beds"} and made["facts"]["crops"][made["crop"]]["set"] == {"seedG": 14} and made["facts"]["beds"][made["bed"]]["set"]["l"] == made["bedL"] and made["from"] != first["from"] and len(made["moved"]) == 1, {k: made[k] for k in ("gardenType", "from", "moved", "plantings")})
    page.wait_for_timeout(1500)

    # the same backup again stands in for a newer one that still holds the old values
    said = load(True)
    after = js(f"""({{plantings: S.plan.plantings.length, list: ((S.plan.assumptions || {{}}).crops || {{}}).carrot, seedG: S.plan.crops.find(c => c.id === '{made['crop']}').seedG, garden: S.plan.gardens.find(g => g.id === '{made['garden']}').type,
      bedL: S.plan.beds.find(b => b.id === '{made['bed']}').l, crates: S.plan.lrfNext.crates, rule: S.plan.lrfNext.trayStart, from: S.plan.liveTrayPlans[0].from, facts: Object.keys(S.plan.lrfNext.facts || {{}}).sort(), bench: eng.cratesOnBenches,
      dtm: eng.timingFor('carrot', null, 'field').mine, toast: document.querySelector('#toast span').textContent, undo: S.undo.length}})""")
    check("the confirmation says what the backup replaces and what is kept", "Plantings, tray demand and seed stock are replaced" in said and "Kept from this copy" in said and "crops’ figures (1 figure)" in said and "3 records" in said and "opening on a Monday" in said, said)
    check("after the load, everything established here is still so", after["list"] == {"field": {"dtm": 71}} and after["dtm"] == 71 and after["seedG"] == 14 and after["garden"] == "tunnel" and after["bedL"] == made["bedL"] and after["crates"] == "bench" and after["bench"] and after["rule"] == "monday" and after["from"] == made["from"] and after["facts"] == ["beds", "crops", "gardens"] and after["plantings"] == made["plantings"] and "Kept from this copy" in after["toast"], after)
    page.screenshot(path=str(shots / "carry-after.png"))
    # and a reload keeps it
    page.reload()
    page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    page.wait_for_timeout(800)
    again = js(f"({{seedG: S.plan.crops.find(c => c.id === '{made['crop']}').seedG, crates: S.plan.lrfNext.crates, list: !!(S.plan.assumptions && S.plan.assumptions.crops.carrot)}})")
    check("and it is all there after a reload", again["seedG"] == 14 and again["crates"] == "bench" and again["list"], again)
    # a backup downloaded from here carries none of this app's own record, and the plan's own fields as changed
    exported = page.evaluate("""(async () => { const A = LRFApp, IO = LRFPlanIO; const plan = IO.join(A.state.plan, { v: 1, rest: {}, varieties: {} }); return { own: 'lrfNext' in plan, list: !!plan.assumptions, from: plan.liveTrayPlans[0].from }; })()""")
    check("a backup made here does not carry this app's own record", not exported["own"] and exported["list"] and exported["from"] == made["from"], exported)

    # #531: opening a backup and the water and feed book (Option A), plus the sales/saleItems carry seam
    def open_json_backup(payload_expr, filename, confirm_action="accept", extra_expr="{}"):
        page.evaluate(f"""(() => {{
          window.__importDone = undefined;
          const payload = {payload_expr};
          const file = new File([JSON.stringify(payload)], {json.dumps(filename)}, {{ type: 'application/json' }});
          void LRFApp.importBackup(file, {extra_expr}).then(ok => {{ window.__importDone = ok; }});
        }})()""")
        said_text = None
        if confirm_action in ("accept", "cancel"):
            page.wait_for_selector("dialog.dialog", timeout=60000)
            said_text = page.locator("dialog.dialog p").inner_text()
            if confirm_action == "accept":
                page.locator("dialog.dialog .btn.danger").click()
            else:
                page.locator("dialog.dialog button", has_text="Cancel").click()
        page.wait_for_function("window.__importDone !== undefined", timeout=60000)
        page.wait_for_timeout(400)
        return page.evaluate("window.__importDone"), said_text

    # Seed 42 waterings since Apr 3 in a greenhouse found on this plan
    house_id = page.evaluate("""() => {
      const A = LRFApp, plan = A.state.plan;
      const house = plan.gardens.find(g => g.type === 'greenhouse') || plan.gardens[0];
      const reports = {};
      for (let i = 0; i < 42; i++) {
        const d = new Date(Date.UTC(2027, 3, 3 + i));
        const iso = d.toISOString().slice(0, 10) + 'T12:00:00.000Z';
        const id = 'loc-' + (i + 1);
        reports[id] = { id, job: JSON.stringify(['z1', iso]), kind: 'run', gardenId: house.id, zoneId: 'z1', beds: [], label: 'Zone 1', at: iso, entered: iso, status: 'Completed', elapsed: 15, planned: 15, meter: null, rate: 2, source: 'manual' };
      }
      A.saveWaterFeed({ reports }, '42 waterings for backup check');
      return house.id;
    }""")
    water_state = lambda: js("({ ids: Object.keys(((S.plan.lrfNext || {}).waterFeed || {}).reports || {}).sort(), toast: (document.querySelector('#toast span') || {}).textContent || '' })")

    # 1. Opening an external backup with no water records keeps all 42 waterings and says so
    said_ext = load(True)
    after_ext = water_state()
    check("opening a backup with no water records keeps all 42 waterings and says so",
          "Kept from this copy" in said_ext and "42 waterings since Apr 3" in said_ext
          and "42 waterings since Apr 3" in after_ext["toast"]
          and len(after_ext["ids"]) == 42 and all(i.startswith("loc-") for i in after_ext["ids"]),
          {"said": said_ext, "count": len(after_ext["ids"]), "toast": after_ext["toast"]})

    # 2. Opening an app backup with an empty waterFeed: {} still keeps all 42 waterings (ownKeep must not wipe carried.keep)
    ok_empty, said_empty = open_json_backup("""(() => {
      const plan = LRFPlanIO.join(LRFApp.state.plan, { v: 1, rest: {}, varieties: {} });
      plan.lrfNextKeep = { v: 1, savedAt: '2027-05-01T00:00:00.000Z', keep: { waterFeed: {} } };
      return plan;
    })()""", "empty-water-backup.json", "accept")
    after_empty = water_state()
    check("opening an app backup with empty waterFeed keeps all 42 waterings in the opened plan",
          ok_empty is True and "Kept from this copy" in said_empty and "42 waterings since Apr 3" in said_empty
          and "42 waterings since Apr 3" in after_empty["toast"]
          and len(after_empty["ids"]) == 42 and all(i.startswith("loc-") for i in after_empty["ids"]),
          {"ok": ok_empty, "said": said_empty, "count": len(after_empty["ids"]), "toast": after_empty["toast"]})

    # 3. Opening a backup with 10 own waterings when snapshots are unavailable omits the snapshot promise, and Cancel keeps all 42
    backup10_expr = f"""(() => {{
      const plan = LRFPlanIO.join(LRFApp.state.plan, {{ v: 1, rest: {{}}, varieties: {{}} }});
      const reports = {{}};
      for (let i = 0; i < 10; i++) {{
        const d = new Date(Date.UTC(2027, 4, 1 + i));
        const iso = d.toISOString().slice(0, 10) + 'T12:00:00.000Z';
        const id = 'bak-' + (i + 1);
        reports[id] = {{ id, job: JSON.stringify(['z1', iso]), kind: 'run', gardenId: {json.dumps(house_id)}, zoneId: 'z1', beds: [], label: 'Zone 1', at: iso, entered: iso, status: 'Completed', elapsed: 10, planned: 10, meter: null, rate: 2, source: 'manual' }};
      }}
      plan.lrfNextKeep = {{ v: 1, savedAt: '2027-05-15T00:00:00.000Z', keep: {{ waterFeed: {{ reports }} }} }};
      return plan;
    }})()"""
    page.evaluate("() => { window.__origSnapsAvail = LRFSnaps.available; LRFSnaps.available = async () => false; }")
    ok_cancel, said_nosnap = open_json_backup(backup10_expr, "ten-water-backup.json", "cancel")
    page.evaluate("() => { LRFSnaps.available = window.__origSnapsAvail; }")
    after_cancel = water_state()
    check("when snapshots cannot be kept the water-replacement warning counts what goes and omits the snapshot claim",
          ok_cancel is False and "This copy has its own water and feed records" in said_nosnap
          and "42 waterings since Apr 3" in said_nosnap
          and "This plan is kept first" not in said_nosnap
          and "Kept from this copy: your water and feed" not in said_nosnap
          and len(after_cancel["ids"]) == 42 and all(i.startswith("loc-") for i in after_cancel["ids"]),
          {"ok": ok_cancel, "said": said_nosnap, "count": len(after_cancel["ids"])})

    # 4. Opening the 10-watering backup with snapshots working warns with the snapshot note, replaces with 10 (never combined), and restoring the auto snapshot brings all 42 back
    ok_rep, said_rep = open_json_backup(backup10_expr, "ten-water-backup.json", "accept")
    after_rep = water_state()
    check("replacing with a backup that has 10 waterings warns with count and snapshot note and leaves only those 10",
          ok_rep is True and "This copy has its own water and feed records" in said_rep
          and "42 waterings since Apr 3" in said_rep
          and "This plan is kept first, under Earlier versions." in said_rep
          and "your water and feed records" not in after_rep["toast"]
          and len(after_rep["ids"]) == 10 and all(i.startswith("bak-") for i in after_rep["ids"]),
          {"ok": ok_rep, "said": said_rep, "count": len(after_rep["ids"]), "toast": after_rep["toast"]})

    # Restore the automatic pre-load snapshot (exact: true): must restore all 42 local waterings
    restored_snap = page.evaluate("""async () => {
      const snaps = await LRFApp.snapshots();
      const row = snaps.rows.find(r => r.name.startsWith('Before loading ten-water-backup.json'));
      if (!row) return { found: false };
      const ok = await LRFApp.restoreSnapshot(row, { asked: true });
      const ids = Object.keys(((LRFApp.state.plan.lrfNext || {}).waterFeed || {}).reports || {});
      return { found: true, ok, count: ids.length, allLocal: ids.every(i => i.startsWith('loc-')) };
    }""")
    check("restoring the pre-load snapshot brings all 42 waterings back verbatim",
          restored_snap.get("found") and restored_snap.get("ok") and restored_snap.get("count") == 42 and restored_snap.get("allLocal"),
          restored_snap)

    # 5. Exact (cloud/snapshot) open with no waterFeed replaces verbatim without carrying local waterFeed
    ok_exact, _ = open_json_backup("""(() => {
      return LRFPlanIO.join(LRFApp.state.plan, { v: 1, rest: {}, varieties: {} });
    })()""", "cloud-plan.json", "none", "{ exact: true, asked: true, quiet: true, entry: 'cloud' }")
    after_exact = water_state()
    check("opening a cloud or snapshot plan (exact) with no waterFeed opens it verbatim without carrying local waterings",
          ok_exact is True and len(after_exact["ids"]) == 0,
          {"ok": ok_exact, "count": len(after_exact["ids"])})

    # Weeks left empty on purpose: a cloud plan from a planner too old to know them says nothing of them; one that knows them is taken at its word
    page.evaluate("""() => LRFApp.commit('Weeks left empty', [{ kind: 'own', key: 'gapsHidden', before: {}, after: { 'beet|lb|2027-08-02': '2027-08-29' } }], { unchecked: true })""")
    CLOUD = """(() => {
      const plan = LRFPlanIO.join(LRFApp.state.plan, { v: 1, rest: {}, varieties: {} });
      delete plan.lrfNext;
      plan.lrfNextKeep = { v: 1, savedAt: '2027-06-01T00:00:00.000Z', keep: %s };
      return plan;
    })()"""
    left = "(S.plan.lrfNext || {}).gapsHidden || {}"
    open_json_backup(CLOUD % "{}", "cloud-plan.json", "none", "{ exact: true, asked: true, quiet: true, entry: 'cloud' }")
    after_old = js(left)
    open_json_backup(CLOUD % "{ gapsHidden: {} }", "cloud-plan.json", "none", "{ exact: true, asked: true, quiet: true, entry: 'cloud' }")
    after_new = js(left)
    check("weeks left empty on purpose outlast a cloud plan from an older planner, and go when a newer one has shown them again",
          after_old == {"beet|lb|2027-08-02": "2027-08-29"} and after_new == {}, [after_old, after_new])

    # A harvest kept beside one alike (#745): a cloud plan from a planner too old to know the question keeps it while it holds the one that counts, and another plan gets no harvest it doesn't have
    page.evaluate("""() => { const p = LRFApp.state.plan.plantings[0], x = id => ({ id, plantingId: p.id, cropId: p.cropId, date: '2027-06-02', thing: '', unit: 'lb', marketable: 5, culls: 0 });
      window.__alike = x; LRFApp.commit('Two alike', [{ kind: 'own', key: 'harvestEntries', before: LRFApp.state.plan.lrfNext.harvestEntries || null, after: [x('am')] }, { kind: 'own', key: 'pickedTwice', before: null, after: { pm: { kept: 'am', pick: x('pm') } } }], { unchecked: true }); }""")
    held = "[LRFApp.harvestEntries().map(x => x.id), LRFApp.askedTwice().map(x => x.id)]"
    was_held = js(held)
    open_json_backup(CLOUD % "{ harvestEntries: [window.__alike('am')] }", "cloud-plan.json", "none", "{ exact: true, asked: true, quiet: true, entry: 'cloud' }")
    same_plan = js(held)
    open_json_backup(CLOUD % "{ harvestEntries: [window.__alike('other')] }", "cloud-plan.json", "none", "{ exact: true, asked: true, quiet: true, entry: 'cloud' }")
    another = js(held)
    check("a harvest kept beside one alike outlasts a cloud plan from an older planner, and is not put into another plan",
          was_held == same_plan == [["am"], ["pm"]] and another == [["other"], []], [was_held, same_plan, another])

    # Who bought, and the crops not compared with last year: the same for an older planner's plan of this farm, and never for a plan of another farm
    page.evaluate("""() => LRFApp.commit('Buyers', [{ kind: 'own', key: 'saleBuyers', before: {}, after: { 7: 'Customer A' } }, { kind: 'own', key: 'saleApart', before: {}, after: { '2026|kale': '2027-01-02' } }], { unchecked: true })""")
    buyers = "[(S.plan.lrfNext || {}).saleBuyers || {}, (S.plan.lrfNext || {}).saleApart || {}]"
    open_json_backup(CLOUD % "{}", "cloud-plan.json", "none", "{ exact: true, asked: true, quiet: true, entry: 'cloud' }")
    kept_buyers = js(buyers)
    ok_other, _ = open_json_backup("(() => { const plan = " + CLOUD % "{}" + "; plan.settings = { ...plan.settings, farm: 'Another Farm' }; plan.plantings = []; return plan; })()", "cloud-plan.json", "none", "{ exact: true, asked: true, quiet: true, entry: 'cloud' }")
    check("who bought and the crops left out outlast a cloud plan from an older planner, and never go into another farm's",
          kept_buyers == [{"7": "Customer A"}, {"2026|kale": "2027-01-02"}] and ok_other is True and js(buyers) == [{}, {}], [kept_buyers, ok_other, js(buyers)])

    # The same for a file of another farm, opened by hand: it keeps what it holds of its own and gets nothing sold here
    page.evaluate("""() => LRFApp.commit('Sold', [{ kind: 'own', key: 'sales', before: [], after: [{ id: 'north', cropId: 'kale', amount: 10, price: 4, date: '2026-07-10', customerId: '7' }] }, { kind: 'own', key: 'saleBuyers', before: {}, after: { 7: 'Customer A' } }, { kind: 'own', key: 'saleApart', before: {}, after: { '2026|okra': '2027-01-02' } }], { unchecked: true })""")
    ok_south, asks_south = open_json_backup("""(() => {
      const plan = LRFPlanIO.join(LRFApp.state.plan, { v: 1, rest: {}, varieties: {} });
      plan.settings = { ...plan.settings, farm: 'South Farm' };
      plan.lrfNextKeep = { v: 1, savedAt: '2027-06-01T00:00:00.000Z', keep: { saleBuyers: { 7: 'Customer B' } } };
      return plan;
    })()""", "south.json", "accept", "{ quiet: true }")
    south = js("[((S.plan.lrfNext || {}).sales || []).length, (S.plan.lrfNext || {}).saleBuyers || {}, (S.plan.lrfNext || {}).saleApart || {}]")
    check("a file of another farm keeps its own buyers and gets none of what sold here, and the question says so", ok_south is True and "what sold here is not carried" in (asks_south or "") and south == [0, {"7": "Customer B"}, {}], [ok_south, asks_south, south])

    # 6. Sales and saleItems carry seam through importBackup: app backups merge by id and empty arrays do not wipe local records
    page.evaluate("""async () => {
      const plan = LRFPlanIO.join(LRFApp.state.plan, { v: 1, rest: {}, varieties: {} });
      plan.lrfNextKeep = {
        v: 1,
        savedAt: '2027-06-01T00:00:00.000Z',
        keep: {
          sales: [{ id: 's1', cropId: 'lettuce_head', amount: 5 }, { id: 's2', cropId: 'kale', amount: 8 }],
          saleItems: [{ id: 'i1', name: 'Old item', product: 'lettuce_head|head' }, { id: 'i2', name: 'Local item', product: 'kale|bunch' }]
        }
      };
      await LRFApp.importBackup(new File([JSON.stringify(plan)], 'seed-sales.json', { type: 'application/json' }), { exact: true, asked: true, quiet: true });
    }""")
    ok_sales_merge, _ = open_json_backup("""(() => {
      const plan = LRFPlanIO.join(LRFApp.state.plan, { v: 1, rest: {}, varieties: {} });
      plan.lrfNextKeep = {
        v: 1,
        savedAt: '2027-06-02T00:00:00.000Z',
        keep: {
          sales: [{ id: 's1', cropId: 'lettuce_head', amount: 12 }, { id: 's3', cropId: 'carrot', amount: 9 }],
          saleItems: [{ id: 'i1', name: 'Backup item', product: 'lettuce_head|head' }, { id: 'i3', name: 'Backup carrot', product: 'carrot|bunch' }]
        }
      };
      return plan;
    })()""", "sales-backup.json", "none", "{ asked: true, quiet: true }")
    after_sales_merge = js("""({
      sales: Object.fromEntries(((S.plan.lrfNext || {}).sales || []).map(x => [x.id, x.amount])),
      items: Object.fromEntries(((S.plan.lrfNext || {}).saleItems || []).map(x => [x.id, x.name]))
    })""")
    ok_sales_empty, _ = open_json_backup("""(() => {
      const plan = LRFPlanIO.join(LRFApp.state.plan, { v: 1, rest: {}, varieties: {} });
      plan.lrfNextKeep = { v: 1, savedAt: '2027-06-03T00:00:00.000Z', keep: { sales: [], saleItems: [] } };
      return plan;
    })()""", "sales-empty-backup.json", "none", "{ asked: true, quiet: true }")
    after_sales_empty = js("""({
      sales: Object.fromEntries(((S.plan.lrfNext || {}).sales || []).map(x => [x.id, x.amount])),
      items: Object.fromEntries(((S.plan.lrfNext || {}).saleItems || []).map(x => [x.id, x.name]))
    })""")
    check("opening an app backup applies the existing sales and saleItems merge rule and keeps them when backup lists are empty",
          ok_sales_merge is True and ok_sales_empty is True
          and after_sales_merge["sales"] == {"s1": 12, "s2": 8, "s3": 9}
          and after_sales_merge["items"] == {"i1": "Backup item", "i2": "Local item", "i3": "Backup carrot"}
          and after_sales_empty == after_sales_merge,
          {"merge": after_sales_merge, "afterEmpty": after_sales_empty})

    # 7. A plan started fresh (fresh: true) is untouched and does not inherit the old plan's waterFeed
    page.evaluate(f"""() => {{
      const id = 'loc-fresh-1';
      LRFApp.saveWaterFeed({{ reports: {{ [id]: {{ id, job: 'jf', kind: 'run', gardenId: {json.dumps(house_id)}, zoneId: 'z1', at: '2027-04-03T12:00:00.000Z', status: 'Completed', elapsed: 10 }} }} }}, 'Before fresh plan');
    }}""")
    ok_fresh, _ = open_json_backup("""(() => {
      return LRFPlanIO.blank(LRFLibrary, { farm: 'Fresh Farm', year: 2027, dates: { frostLast: '2027-05-01', frostFirst: '2027-10-01', firstCoolField: '2027-04-01', firstWarmField: '2027-05-15', lastOutdoorField: '2027-09-15' } });
    })()""", "a new plan", "none", "{ quiet: true, fresh: true, asked: true, entry: 'new plan' }")
    after_fresh = js("({ source: (S.plan.lrfNext || {}).source, hasWater: 'waterFeed' in (S.plan.lrfNext || {}), hasSales: 'sales' in (S.plan.lrfNext || {}) })")
    check("starting a new plan (fresh) opens clean with no carried waterFeed or sales",
          ok_fresh is True and after_fresh == {"source": "new", "hasWater": False, "hasSales": False},
          after_fresh)

    browser.close()
server.shutdown()
check("no errors on the page", not errors, errors[:6])
print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "results": {k: v for k, v in results.items() if not v["ok"]}}, indent=1))
sys.exit(1 if failed else 0)
