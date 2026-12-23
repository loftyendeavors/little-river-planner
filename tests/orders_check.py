"""The restaurant Orders page (js/orders.js), in a real browser on the made-up farm, done as a grower does it.

The page talks to the order service's own code (orders_service.mjs) on a book in memory; three made-up kitchens order. He reviews
an order line by line, reads the harvest sheet, records each pick by its bed, packs one line short, and sends it out. Inventory's
figures are the service's. A short harvest is shared, and what fails at the service is said without emptying the page.
usage: python3 -I orders_check.py <app-dir> <shots-dir>     env: WIDTH=390
"""
import functools, http.server, json, os, subprocess, sys, threading, uuid
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
WIDTH = int(os.environ.get("WIDTH", "1440"))
HERE = Path(__file__).resolve().parent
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

DAY, LATER, WEEK, NOW = "2027-07-27", "2027-07-30", "2027-07-26", 1816696800000   # Tuesday July 27, 2027, 10 am in New York
CROPS = [("lettuce_head", "Lettuce", "head", 2.75, 105), ("cucumber", "Cucumbers", "lb", 2.25, 24),
         ("tomato_cherry", "Cherry tomatoes", "lb", 6, 16), ("basil", "Basil", "lb", 12, 3)]
PRICE = {c[0]: (c[2], round(c[3] * 100)) for c in CROPS}
KITCHENS = {"guest": "Guest Kitchen", "harbor": "Harbor Café", "dune": "Dune House"}
def sheet(id):
    return {"v": 1, "updated": DAY, "farm": {"name": "Example Farm"}, "restaurant": {"id": id, "name": KITCHENS[id]}, "mondays": [WEEK], "trays": {"mixes": []},
            "crops": [{"id": i, "kind": "veg", "name": n, "unit": u, "min": 0.5 if u == "lb" else 1, "price": p, "weekly": [cap], "photo": "", "varieties": []} for i, n, u, p, cap in CROPS]}
node = subprocess.Popen(["node", str(HERE / "orders_service.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def ask(**line):
    node.stdin.write(json.dumps({"now": NOW, **line}) + "\n"); node.stdin.flush()
    return json.loads(node.stdout.readline())
ask(setup={k: sheet(k) for k in KITCHENS})
def order(kitchen, day, *lines, note=""):
    got = ask(path="/kitchen", kitchen=kitchen, input={"action": "submit", "id": str(uuid.uuid4()), "day": day, "note": note,
              "items": [{"row": r, "variant": "", "unit": PRICE[r][0], "amount": round(n * 1000), "cents": PRICE[r][1]} for r, n in lines]})
    if "error" in got: raise SystemExit("The made-up order was refused: " + got["error"])
order("guest", DAY, ("lettuce_head", 40), ("cucumber", 6), ("tomato_cherry", 4), ("basil", 1), note="Back door, please")
order("harbor", DAY, ("lettuce_head", 20), ("cucumber", 3))
order("dune", LATER, ("lettuce_head", 12), ("basil", 0.5))
state = {"fail": "", "harvest": [], "old": False, "noitem": False}

# The planner's own app, engine and save path; only the farm's connection stands in.
JOIN = """() => {
  const A = LRFApp, base = location.origin + '/';
  window.stamp = 1;
  const wait = { chefOrigin: () => base, ordersEnabled: () => true, chefBase: () => window.held ? null : 'plan-' + window.stamp,
    run: async why => { window.asked = why; if (window.held === 'push') window.held = false; } };
  A.linkService = () => ({ base, key: 'made-up' });
  A.sync = () => wait;
  A.emit('sync');
  LRFOrders.open(A);
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = browser.new_context(viewport={"width": WIDTH, "height": 844 if WIDTH < 600 else 900}, has_touch=WIDTH < 600).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time="2027-07-27T14:00:00Z")
    page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
    def orders(route):
        body = json.loads(route.request.post_data)
        state["harvest"] = body["harvest"]
        got = {"error": state["fail"], "status": 409} if state["fail"] else ask(path="/farm", input=body["input"], harvest=body["harvest"])
        state["fail"] = ""
        if state["old"]:                # an order service from before the choice of where invoices go
            got.pop("billing", None)
            for k in got.get("qb", {}).get("kitchens", []):
                for more in ("emails", "addresses", "address", "pick", "paper", "ready", "email", "customerName"): k.pop(more, None)
        if state["noitem"] and got.get("qb", {}).get("items"): got["qb"]["items"]["micro"]["item"] = ""
        route.fulfill(status=got.get("status", 200) if "error" in got else 200, content_type="application/json", body=json.dumps(got))
    page.route("**/orders", orders)
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFOrders")
    page.evaluate("() => { window.held = 'push'; }")
    page.evaluate(JOIN)
    fo = page.locator(".view-orders > .fo")
    page.wait_for_selector(".fo-tabs")
    text = lambda s: page.locator(s).first.inner_text().replace("\n", " ")
    go = lambda k, more="": page.locator(f'.fo [data-go="{k}"]{more}').first
    def settle(): page.wait_for_function("!document.querySelector('.view-orders > .fo').inert")
    def shot(name): page.screenshot(path=str(shots / f"orders_{WIDTH}_{name}.png"))
    def fits(name): check(f"{name}: nothing runs off the page's side", page.evaluate("(() => { const v = document.getElementById('ordersView'); return v.scrollWidth <= v.clientWidth + 1; })()"))
    view = lambda: ask(path="/farm", input={"action": "list"}, harvest=state["harvest"])
    def keys(name): return next(o["key"] for o in view()["orders"] if o["name"] == name)
    def pick(more=""):
        """One basket by its bed: choose the bed, review, save, and let the plan reach the cloud."""
        go("harvest", more).click()
        bed = page.locator(".fo-dialog [data-bed]")
        if not bed.input_value(): bed.select_option(index=1)
        page.locator(".fo-dialog [type=submit]").click(); said = text(".fo-dialog [role=status]")
        page.locator(".fo-dialog [type=submit]").click()
        page.wait_for_selector("text=Basket saved on this device")
        page.evaluate("() => { window.stamp++; LRFApp.emit('sync'); }")
        page.wait_for_selector(".fo-tabs"); settle()
        return said

    def show():
        """Where the list and the order take turns, open the order that is chosen."""
        if not page.locator(".fo-det").first.is_visible(): page.locator(".fo-order[aria-pressed=true]").click()
    def openo(key):
        if not page.locator(".fo-list").is_visible(): go("list").click()
        page.locator(f'.fo-order[data-key="{key}"]').click()
    # Opened in the seconds after a change, before the plan has reached the cloud
    check("opening Orders sends the waiting change at once", page.evaluate("window.asked") == "change" and page.locator(".fo-order").count() == 3)
    page.evaluate("() => { window.held = true; }"); page.reload()
    page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFOrders")
    page.evaluate("() => { window.held = true; }"); page.evaluate(JOIN); page.wait_for_selector(".view-orders > .fo [data-go=refresh]")
    check("a page that could not load says so", page.locator(".fo-tabs").count() == 0)
    page.evaluate("() => { window.held = false; LRFApp.emit('sync'); }"); page.wait_for_selector(".fo-tabs"); settle()
    check("and loads by itself once sync has finished", page.locator(".fo-order").count() == 3)

    # He reviews an order line by line
    check("one column shows the list first, a wide page the list and the order", page.locator(".fo-list").is_visible() and page.locator(".fo-det").is_visible() == (WIDTH > 1100))
    show()
    check("the three tabs are Orders, Harvest sheet and Inventory", [t.strip(" \n0123456789") for t in page.locator(".fo-tabs button").all_inner_texts()] == ["Orders", "Harvest sheet", "Inventory"], page.locator(".fo-tabs button").all_inner_texts())
    check("the first request to review is open", "Guest Kitchen" in text(".fo-det") and "Back door, please" in text(".fo-det"))
    check("a line with nothing picked says what to harvest", "pick 40 heads" in text(".fo-det"))
    check("an order nobody touched is approved as the kitchen asked, in one press", go("reserve").is_enabled() and text("#fo-total") == "$159.50", text("#fo-total"))
    shot("1_review"); fits("review")
    go("no", '[data-i="3"]').click()
    check("a crop taken off leaves the total", text("#fo-total") == "$147.50", text("#fo-total"))
    page.locator('[data-why="3"]').select_option("Unavailable")
    shot("2_partial")
    page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFOrders")
    page.evaluate(JOIN); page.wait_for_selector(".fo-tabs"); settle(); show()
    check("an unfinished review is still there when the page opens again", text("#fo-total") == "$147.50" and page.locator('[data-why="3"]').input_value() == "Unavailable")
    go("no", '[data-i="3"]').click()
    offer = page.locator('[data-offer="0"]')
    offer.fill("25")
    check("less than was asked for can be approved", text("#fo-total") == "$118.25" and "of 40" in text(".fo-rv") and "pick 25 heads" in text(".fo-rv"), text(".fo-det"))
    offer.fill("41")
    check("more cannot", go("reserve").is_disabled() and "up to 40" in text(".fo-rv"))
    offer.fill("0.5")
    check("nor part of a head", go("reserve").is_disabled())
    offer.fill("40")
    state["fail"] = "Orders changed. Refresh before deciding."
    go("reserve").click(); settle()
    check("a refusal is said and the order stays on the page", "Orders changed" in text(".fo-warn") and "Guest Kitchen" in text(".fo-det"))
    go("reserve").click(); settle()
    check("the answer offers Undo and the next order to review", page.locator(".fo-say [data-go=reopen]").count() == 1 and "Next" in text(".fo-say [data-go=choose]"))
    check("Confirm and Finish packing stay in reach on a long order", page.evaluate("(() => { const f = document.querySelector('.fo-det footer').getBoundingClientRect(), v = document.getElementById('ordersView').getBoundingClientRect(); return f.bottom <= v.bottom + 1; })()"))
    check("the approved order opens to pack", page.locator("[data-pack]").count() == 4 and "approved" in text(".fo-say"))
    check("a line cannot be packed before it is picked", go("pack").is_disabled() and "pick 40 heads" in text(".fo-pk"))
    shot("3_packing"); fits("packing")

    # The harvest sheet, and each pick by its bed
    go("sheet").click()
    row = lambda name: page.locator(".fo-table tbody tr", has_text=name).text_content().replace("\n", " ").replace("\t", " ")
    check("the harvest sheet has the approved order's crops in total, and says what still waits", page.locator(".fo-table tbody tr").count() == 4 and "40 heads" in row("Lettuce") and "1 still to review" in text(".fo-wait"))
    shot("4_sheet"); fits("harvest sheet")
    before = page.evaluate("LRFApp.harvestEntries().length")
    go("harvest", '[data-row="basil"]').click(); shot("5_pick")
    check("a pick names its bed", page.locator(".fo-dialog [data-bed] option").count() > 1 and page.locator(".fo-dialog [data-amount]").input_value() == "1")
    page.keyboard.press("Escape")
    check("Escape closes the form and saves nothing", page.locator(".fo-dialog").count() == 0 and page.evaluate("LRFApp.harvestEntries().length") == before)
    said = pick('[data-row="lettuce_head"]')
    check("the basket is read back before it is saved", "40 heads good" in said, said)
    check("the pick is in the farm's harvest log, on a bed of that crop", page.evaluate("(() => { const h = LRFApp.harvestEntries().at(-1); return h.marketable === 40 && LRFApp.state.engine.planting(h.plantingId).cropId === 'lettuce_head'; })()"))
    check("the picked crop is ticked on the sheet", page.locator(".fo-table tbody tr", has_text="Lettuce").locator("[aria-label=Picked]").count() == 1, row("Lettuce"))
    for crop in ("cucumber", "tomato_cherry", "basil"): pick(f'[data-row="{crop}"]')
    check("the whole sheet is picked", page.locator(".fo-table [data-go=harvest]").count() == 0)

    # He packs one line short
    go("packday").click()
    page.locator('[data-pack="1"]').fill("5.75")
    check("the total follows the packed weight", text("#fo-total") == "$158.94", text("#fo-total"))
    page.locator('[data-pack="1"]').fill("6.5")
    check("more than was approved cannot be packed", go("pack").is_disabled() and "up to 6 lb" in text("#fo-hint"))
    page.locator('[data-pack="1"]').fill("5.75"); go("all").click(); shot("6_packed")
    state["fail"] = "Could not confirm. Refresh orders before trying again."
    go("pack").click(); settle()
    check("a lost connection keeps the packed weights", page.locator('[data-pack="1"]').input_value() == "5.75" and not go("pack").is_disabled())
    go("pack").click(); settle()
    check("the final total is the packed weight times the price", text("#fo-total") == "$158.94" and "5.75 of 6" in text(".fo-det"), text(".fo-det"))
    check("no invoice button is shown before it works", "PDF" not in fo.inner_text() and "Send invoice" not in fo.inner_text())
    shot("7_ready"); fits("ready")
    go("dispatch").click()
    openo(keys("Harbor Café")); openo(keys("Guest Kitchen"))
    check("an open question is not carried to another order and back", go("dispatch-yes").count() == 0 and go("dispatch").count() == 1)
    go("dispatch").click(); go("dispatch-yes").click(); settle()
    check("the order is out for delivery", "Out for delivery" in text(".fo-det"))

    # Inventory is the service's own figures
    go("stock").click()
    figures = lambda name: page.locator(".fo-iv", has_text=name).locator("[data-part]").all_inner_texts()
    wrong = []
    for s in view()["stock"]:
        name = next(c[1] for c in CROPS if c[0] == s["row"])
        got = [g.replace("\n", " ").strip() for g in figures(name)]
        want = [f"{s[k] / 1000:g} {word}" for k, word in (("out", "sent"), ("held", "promised"), ("other", "other use"), ("free", "free"), ("needed", "to pick")) if s.get(k)]
        if got != want: wrong.append((name, got, want))
    check("Inventory's figures are the service's", not wrong, wrong)
    shot("8_inventory"); fits("inventory")
    free = page.locator(".fo-iv", has_text="Cucumbers")
    free.locator("[data-go=use]").click(); page.locator(".fo-dialog [data-amount]").fill("9"); page.locator(".fo-dialog [type=submit]").click()
    check("other use past what is free is refused in the form", "up to 0.25 lb" in text(".fo-dialog [role=status]"))
    page.locator(".fo-dialog [data-amount]").fill("0.25"); page.locator(".fo-dialog [data-go=reason]", has_text="Donation").click(); shot("9_use")
    page.locator(".fo-dialog [type=submit]").click(); settle()
    check("other use is taken from what is free", [g.split()[0] for g in figures("Cucumbers")] == ["5.75", "0.25"] and free.locator("[data-go=use]").count() == 0, figures("Cucumbers"))

    # A short harvest is shared among the requests still to review
    go("harvest", '[data-row="lettuce_head"]').click()
    if not page.locator(".fo-dialog [data-bed]").input_value(): page.locator(".fo-dialog [data-bed]").select_option(index=1)
    page.locator(".fo-dialog [data-amount]").fill("16")
    page.locator(".fo-dialog [type=submit]").click(); page.locator(".fo-dialog [type=submit]").click()
    page.evaluate("() => { window.stamp++; LRFApp.emit('sync'); }"); page.wait_for_selector(".fo-tabs"); settle()
    go("orders").click(); openo(keys("Harbor Café")); go("sharing").click()
    parts = [i.input_value() for i in page.locator('[data-split="0"]').all()]
    check("16 heads for 20 and 12 are shared 10 and 6", parts == ["10", "6"], parts)
    shot("10_share"); fits("share")
    page.locator('[data-split="0"]').first.fill("12")
    check("a share past the harvest is stopped", go("reviewSplit").is_disabled() and "Reduce by 2 heads" in text("#fo-balance-0"))
    page.locator('[data-split="0"]').nth(1).fill("3"); go("reviewSplit").click()
    check("the review opens with the shared amount", page.locator('[data-offer="0"]').input_value() == "12" and "of 20" in text(".fo-rv"))
    check("a crop not picked yet is named as what holds the shared order up", go("reserve").is_disabled() and "Harvest Cucumbers first" in text(".fo-det footer"), text(".fo-det footer"))
    go("no", '[data-i="1"]').click(); go("reserve").click(); settle()
    go("sheet").click(); hand = page.locator('[data-split="0"]').first.input_value() if page.locator('[data-split="0"]').count() else "no split"
    go("orders").click()
    check("approving a share is not told as a change to the harvest", page.locator(".fo-warn").count() == 0)
    kept = next(o for o in view()["orders"] if o["name"] == "Harbor Café")
    check("the kitchen is approved for its share", kept["state"] == "reserved" and [l["approved"] for l in kept["lines"]] == [12000, 0], kept)

    # An answer given by mistake is taken back
    go("orders").click(); openo(kept["key"])
    go("reopen").click(); settle(); go("deny-all").click(); go("refuse").click(); settle()
    check("a declined order costs nothing", "No charge" in text(".fo-det"))
    page.locator(".fo-say [data-go=reopen]").click(); settle(); shot("11_undone")
    back = next(o for o in view()["orders"] if o["key"] == kept["key"])
    check("Undo puts the whole request back in review", back["state"] == "pending" and [l["requested"] for l in back["lines"]] == [20000, 3000] and not any("approved" in l for l in back["lines"]), back)
    check("its earlier choices are still marked", page.locator("[data-why]").count() == 2 and go("refuse").count() == 1, text(".fo-det"))
    go("deny-all").click(); go("no", '[data-i="1"]').click()
    go("reserve").click(); settle()
    check("an approved order offers Undo once", go("reopen").count() == 1 and page.locator(".fo [data-go=reopen]").count() == 1)
    if go("all").is_enabled(): go("all").click()
    now = view()   # another device takes it back and approves other amounts while this page stands open
    link = {"key": kept["key"], "buyer": "harbor", "year": "2027"}
    for step in ({"action": "reopen"}, {"action": "reserve", "decisions": ["approve", "approve"], "amounts": [9000, 2000]}):
        now = ask(path="/farm", input={**link, **step, "revision": now["revision"]}, harvest=state["harvest"])
    page.locator(".fo-end [data-go=refresh]").click(); settle()
    check("packing starts afresh when the approval behind it changed", [i.input_value() for i in page.locator("[data-pack]").all()] == ["9", "2"] and text("#fo-count") == "0 of 2 packed", text("#fo-count"))
    page.locator(".fo-det header [data-go=reopen]").click(); settle()
    check("and is open to review again", go("reserve").count() == 1 and "To review" in text(".fo-det"))
    check("a share set by hand is still there after another kitchen's is approved", hand == "3", hand)
    if not go("find").is_visible(): go("list").click()
    go("find").click(); page.locator("[data-find]").press_sequentially("dune")
    check("search finds a kitchen", page.locator(".fo-order").count() == 1 and "Dune House" in text(".fo-order"), [page.locator("[data-find]").input_value(), page.locator(".fo-order").all_inner_texts()])

    # QuickBooks: he signs in, says it is his company, and the next packed order is billed, looked at and mailed
    go("find").click(); ask(books=True); page.locator(".fo-end [data-go=refresh]").click(); settle()
    page.locator(".fo-books [data-go=qb]").click(); settle()
    check("without keys it gives the return address Intuit asks for", page.locator(".fo-wideline input").input_value().split("://")[1].split("/", 1)[1] == "quickbooks/callback")
    page.wait_for_timeout(500); shot("12a_keys"); page.locator('.fo-dialog [data-go="close"]').last.click(); ask(books="keys")
    qb = lambda k: page.locator(f'.fo-dialog [data-go="{k}"]').first
    page.locator(".fo-books [data-go=qb]").click(); settle()
    check("QuickBooks is offered where it is missing, and asks for a sign-in on Intuit's page", "Connect QuickBooks" in text(".fo-dialog .ig-foot") and "never sees your password" in text(".fo-dialog"))
    page.wait_for_timeout(500); shot("12_connect")
    with page.expect_popup() as away: qb("qb-go").click()
    settle(); away.value.close(); ask(signedIn=True)
    state["noitem"] = True
    qb("qb-look").click(); settle()
    check("after signing in the company comes first", "Is this the farm’s company?" in text(".ig-head") and "Example Farm" in text(".ig-main") and page.locator(".ig-row").count() == 0, text(".fo-dialog"))
    shot("13a_company"); qb("qb-yes").click(); settle()
    who = lambda name: page.locator(".ig-row", has_text=name)
    check("the customers are listed, none ready, and no test invoice in the real books", page.locator(".ig-row").count() >= 3 and "Not ready" in who("Harbor").inner_text() and "No mailing address yet" in who("Harbor").inner_text() and qb("qb-test").count() == 0, text(".ig-main"))
    check("a crop with no item is asked what it bills under", page.locator(".fo-dialog [data-item]").count() == 1)
    state["noitem"] = False
    page.locator(".fo-dialog [data-item=micro]").select_option("6"); settle()
    check("and is not asked once chosen", page.locator(".fo-dialog [data-item]").count() == 0)
    page.wait_for_timeout(500); shot("13_list"); fits("the customer list")
    qb("close").click()
    check("the row under the tabs says who is not ready", "customers aren’t ready" in text(".fo-books"), text(".fo-books"))
    page.locator(".fo-books [data-go=qb]").click(); settle(); who("Harbor").click()
    body = lambda: text(".fo-dialog")
    check("a customer is matched by name, with its emails and addresses to choose", "In QuickBooks: HARBOR CAFE LLC" in body() and "books@harbor.example" in body() and page.locator("[data-ad]").count() == 2 and "Also updates HARBOR CAFE LLC in QuickBooks" in body(), body())
    check("the planner ticks nothing by itself", page.locator(".fo-dialog input:checked").count() == 0)
    qb("ig-save").click()
    check("saving with no email ticked is refused", "Tick at least one email." in body())
    field = lambda n: page.locator(f'.fo-dialog [data-field="{n}"]')
    opt = lambda sel: page.locator(".ig-opt", has=page.locator(sel)).click()
    opt('[data-em="0"]')
    qb("ig-back").click()
    check("Back with changes asks to save them", "Save your changes to Harbor Café?" in body())
    qb("ig-drop").click()
    check("and Don't save drops them", page.locator(".ig-row").count() >= 3)
    who("Harbor").click()
    check("nothing was kept", page.locator(".fo-dialog input:checked").count() == 0)
    opt('[data-em="0"]')
    qb("ig-addemail").click(); field("email").fill("chef@harbor"); page.locator(".ig-form [type=submit]").click()
    check("an address that is not an email is refused, and what was typed stays", "Check that email address." in body() and field("email").input_value() == "chef@harbor")
    field("email").fill("chef@harbor.example"); field("who").fill("Sam, chef"); page.locator(".ig-form [type=submit]").click()
    for extra in ("owner@harbor.example", "pay@harbor.example", "slip@harbor.example"):
        qb("ig-addemail").click(); field("email").fill(extra); page.locator(".ig-form [type=submit]").click()
    page.locator('.fo-dialog [data-go="ig-rmem"]').last.click()
    check("an email he added can be taken off again", page.locator("[data-em]").count() == 4 and "slip@" not in body())
    opt('[data-ad="1"]'); opt("[data-paper]")
    page.keyboard.press("Escape")
    check("Escape with changes asks too", "Save your changes to Harbor Café?" in body())
    # Four emails and two addresses, and a third typed but not yet added
    for i in (2, 3): opt(f'[data-em="{i}"]')
    seen = page.evaluate("(() => { const b = document.querySelector('.fo-dialog [data-go=ig-save]').getBoundingClientRect(), m = document.querySelector('.ig-main'); return b.bottom <= innerHeight && b.top >= 0 && m.scrollWidth <= m.clientWidth + 1; })()")
    check("with four emails and two addresses Save stays in view and nothing runs off the side", page.locator("[data-em]").count() == 4 and seen)
    page.wait_for_timeout(500); shot("13b_customer")
    qb("ig-addaddr").click()
    for n, v in (("street", "5 Wharf Lane"), ("town", "Exampletown"), ("zip", "02000")): field(n).fill(v)
    qb("ig-save").click(); settle()
    check("Save takes an address typed but not added, and says so", "Harbor Café saved" in body() and "5 Wharf Lane" in who("Harbor").inner_text(), body())
    row_says = who("Harbor").inner_text()
    check("the saved customer is ready, listed after those who are not", all(x in row_says for x in ("books@harbor.example", "chef@harbor.example", "Paper copy too")) and "Not ready" not in row_says and "Harbor" not in page.locator(".ig-row").first.inner_text(), row_says)
    who("Dune").click(); qb("ig-link").click(); opt('[data-link="new"]')
    check("Change offers to add the customer", "Also adds Dune House to QuickBooks" in body(), body())
    qb("close").click()
    if "Save your changes" in body(): qb("ig-drop").click()
    check("Close leaves the page", page.locator(".fo-dialog").count() == 0)
    openo(kept["key"]); go("no", '[data-i="1"]').click(); go("reserve").click(); settle()
    go("all").click(); go("pack").click(); settle(); ask(tick=True)
    if not page.locator(".fo-end [data-go=refresh]").is_visible(): go("list").click()
    page.locator(".fo-end [data-go=refresh]").click(); settle(); show()
    check("the packed order has its invoice", "Invoice 1082" in text(".fo-inv") and "Not sent yet" in text(".fo-inv"), text(".fo-inv"))
    shot("14_invoice")
    with page.expect_popup() as paper: go("pdf").click()
    paper.value.close(); settle()
    go("bill").click()
    asked = text(".fo-ask")
    check("Send names every email and the address, and mails nothing by itself", all(x in asked for x in ("books@harbor.example", "chef@harbor.example", "5 Wharf Lane", "Paper copy")) and not view()["orders"][-1].get("invoice", {}).get("mail"), asked)
    check("a paper copy can be printed", page.locator('[aria-label="Print the paper copy"]').count() == 1)
    check("the press that sends is in view, clear of the bar below it", page.evaluate("(() => { const b = document.querySelector('[data-go=bill-yes]').getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.bottom - 4); return !!hit.closest('[data-go=bill-yes]'); })()"))
    shot("15_send"); fits("sending an invoice")
    go("ig-change").click(); settle()
    check("Change opens that customer", "Harbor Café" in text(".ig-head"))
    page.locator('.fo-dialog [data-go="close"]').click()
    go("bill-yes").click(); settle()
    check("one press sends it, and the key is gone", all(x in text(".fo-inv") for x in ("Emailed", "books@harbor.example", "chef@harbor.example")) and go("bill").count() == 0, text(".fo-inv"))
    shot("16_sent")

    # An order service that has not had its update: one plain sentence, nothing to press that cannot work
    state["old"] = True
    if not page.locator(".fo-end [data-go=refresh]").is_visible(): go("list").click()
    page.locator(".fo-end [data-go=refresh]").click(); settle()
    check("an older service is said under the tabs", "needs the order service updated" in text(".fo-books"), text(".fo-books"))
    page.locator(".fo-books [data-go=qb]").click(); settle()
    check("and in the settings, which only offer to disconnect or close", "The order service needs its update first." in text(".fo-dialog") and page.locator(".fo-dialog .ig-foot button").all_inner_texts() == ["Close", "Disconnect"], text(".fo-dialog"))
    shot("17_older")
    # A fresh book over the same picked lettuce (56 heads), two days later: the first kitchens' day is past and was never sent
    node.kill()
    node = subprocess.Popen(["node", str(HERE / "orders_service.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
    ask(setup={k: sheet(k) for k in KITCHENS})
    order("harbor", DAY, ("lettuce_head", 40)); order("dune", LATER, ("lettuce_head", 30))
    state["old"] = False
    page.clock.set_system_time("2027-07-29T14:00:00Z")
    page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFOrders")
    page.evaluate(JOIN); page.wait_for_selector(".fo-tabs"); settle()
    go("sheet").click()
    check("the harvest sheet opens on the next day with work and names the older day not marked as sent", page.locator('[data-set="sheet"]').input_value() == LATER and "Not marked as sent: Tue, Jul 27" in text(".view-orders > .fo"), text(".view-orders > .fo")[:400])
    page.locator('[data-split="0"]').first.fill("30"); page.locator('[data-split="0"]').nth(1).fill("20")
    go("orders").click(); openo(keys("Harbor Café")); go("reserve").click(); settle()
    said = text(".fo-warn") if page.locator(".fo-warn").count() else ""
    go("sheet").click()
    left = page.locator('[data-split="0"]').first.input_value(); shot("18_unfit"); fits("a share that no longer fits")
    check("a share typed by hand that no longer fits stays as typed, and that is said", left == "20" and "Lettuce" in said and "Reduce by 4 heads" in text("#fo-balance-0"), [left, said])
    check("no script error", not errors, errors)
    browser.close()
node.kill()
finish()
