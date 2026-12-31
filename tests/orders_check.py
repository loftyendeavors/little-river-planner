"""The restaurant Orders page (js/orders.js), in a real browser on the made-up farm, done as a grower does it.

The page talks to the order service's own code (orders_service.mjs) on a book in memory; three made-up kitchens order. He reviews
an order line by line, picks it from the harvest sheet (js/harvestpage.js), packs one line short, and sends it out. Inventory's
figures are the service's. A short harvest is shared, and what fails at the service is said without emptying the page.
usage: python3 -I orders_check.py <app-dir> <shots-dir>     env: WIDTH=390
"""
import functools, http.server, json, os, subprocess, sys, threading, uuid
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import as_typed, press_page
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
state = {"fail": "", "harvest": [], "noitem": False}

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
    browser = as_typed(p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"]))
    page = browser.new_context(viewport={"width": WIDTH, "height": 844 if WIDTH < 600 else 900}, has_touch=WIDTH < 600).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time="2027-07-27T14:00:00Z")
    page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
    def orders(route):
        body = json.loads(route.request.post_data)
        state["harvest"] = body["harvest"]
        got = {"error": state["fail"], "status": 409} if state["fail"] else ask(path="/farm", input=body["input"], harvest=body["harvest"])
        state["fail"] = ""
        if state["noitem"] and got.get("qb", {}).get("items"): got["qb"]["items"]["micro"]["item"] = ""
        route.fulfill(status=got.get("status", 200) if "error" in got else 200, content_type="application/json", body=json.dumps(got))
    page.route("**/orders", orders)
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFOrders")
    page.evaluate("() => { window.held = 'push'; }")
    page.evaluate(JOIN)
    fo = page.locator(".np-orders")
    page.wait_for_selector(".np-or-order")
    text = lambda s: page.locator(s).first.inner_text().replace("\n", " ")
    go = lambda k, more="": page.locator(f'.np-orders [data-go="{k}"]{more}').first
    def settle(): page.wait_for_function("!document.querySelector('.np-orders').inert")
    def shot(name): page.screenshot(path=str(shots / f"orders_{WIDTH}_{name}.png"))
    def fits(name): check(f"{name}: nothing runs off the page's side", page.evaluate("(() => { const v = document.getElementById('ordersView'); return v.scrollWidth <= v.clientWidth + 1; })()"))
    view = lambda: ask(path="/farm", input={"action": "list"}, harvest=state["harvest"])
    def keys(name): return next(o["key"] for o in view()["orders"] if o["name"] == name)
    def synced():
        """The plan reaches the cloud, with what was recorded a moment ago."""
        page.evaluate("() => { window.stamp++; LRFApp.emit('sync'); }")
    def pick(crop):
        """On the harvest sheet: the crop's line, then the one green key."""
        page.locator(f'#pickWrap [data-line^="{crop}|"]').first.click(); page.locator('#pickWrap [data-hook="pick-save"]').click()
    def show():
        """Where the list and the order take turns, open the order that is chosen."""
        if not page.locator("[data-panel]").is_visible(): page.locator(".np-or-order[aria-pressed=true]").click()
    def whole_list():
        """Every order again, where one column shows the order that is open."""
        if page.locator(".np-or-list").count() and page.locator(".np-or-list").is_visible(): return
        phone = page.locator('.np-orders-top [aria-label="Back"]')
        (phone if phone.count() else go("list")).click()
    def orders_page():
        if go("orders").count(): go("orders").click()
        elif not page.locator(".np-or-three").count(): page.locator('#pageDrawer [data-page="orders"], .np-orders-top [aria-label="Back"]').first.click()
    def order_text(): return " ".join(page.locator("[data-panel], .np-or-side").all_text_contents()) + (text(".np-orders-top") if WIDTH < 600 else "")
    def openo(key):
        whole_list()
        page.locator(f'.np-or-order[data-key="{key}"]').click()
    # Opened in the seconds after a change, before the plan has reached the cloud
    check("opening Orders sends the waiting change at once", page.evaluate("window.asked") == "change" and page.locator(".np-or-order").count() == 3)
    page.evaluate("() => { window.held = true; }"); page.reload()
    page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFOrders")
    page.evaluate("() => { window.held = true; }"); page.evaluate(JOIN); page.wait_for_selector(".np-orders [data-go=refresh]")
    check("a page that could not load says so", page.locator(".np-or-order").count() == 0)
    page.evaluate("() => { window.held = false; LRFApp.emit('sync'); }"); page.wait_for_selector(".np-or-order"); settle()
    check("and loads by itself once sync has finished", page.locator(".np-or-order").count() == 3)
    if WIDTH >= 600:
        COUNTS = "[...document.querySelectorAll('.np-words [data-word-btn][data-pending], #pageDrawer [data-pending]')].filter(b => b.checkVisibility({ visibilityProperty: true })).map(b => b.textContent + ' ' + b.dataset.pending)"
        there = page.evaluate(COUNTS); page.evaluate("LRFApp.setView('timeline')"); page.wait_for_timeout(300); away = page.evaluate(COUNTS)
        page.click('[data-word-btn="harvest"]'); first = page.evaluate("LRFApp.state.view")
        check("orders to review are counted on Orders in the drawer, and on Harvest from any other page; with something to pick, Harvest opens the harvest sheet", [there, away, first] == [["Orders 3"], ["Harvest 3"], "pick"], [there, away, first])
        press_page(page, "orders"); page.wait_for_selector(".np-or-order"); settle()

    # The grower reviews an order line by line
    check("one column shows the list first, a wide page the list and the order", page.locator(".np-or-list").is_visible() and page.locator("[data-panel]").is_visible() == (WIDTH > 1100))
    show()
    check("Inventory is one press from Orders", page.locator('#pageDrawer [data-page="stock"], [data-hook="orders-inventory"]').count() == (1 if WIDTH >= 600 or not page.locator('.np-orders-top [aria-label="Back"]').count() else 0))
    check("the first request to review is open", "Guest Kitchen" in order_text() and "Back door, please" in order_text())
    check("a line with nothing picked says what to harvest", "pick 40 heads" in order_text())
    check("an order nobody touched is approved as the kitchen asked, in one press", go("reserve").is_enabled() and text("#orTotal") == "$159.50", text("#orTotal"))
    shot("1_review"); fits("review")
    go("no", '[data-i="3"]').click()
    check("a crop taken off leaves the total", text("#orTotal") == "$147.50", text("#orTotal"))
    page.locator('[data-why="3"]').select_option("Unavailable")
    shot("2_partial")
    page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFOrders")
    page.evaluate(JOIN); page.wait_for_selector(".np-or-order"); settle(); show()
    check("an unfinished review is still there when the page opens again", text("#orTotal") == "$147.50" and page.locator('[data-why="3"]').input_value() == "Unavailable")
    go("no", '[data-i="3"]').click()
    offer = page.locator('[data-offer="0"]')
    offer.fill("25")
    check("less than was asked for can be approved", text("#orTotal") == "$118.25" and "of 40" in text("[data-rows=review]") and "pick 25 heads" in text("[data-rows=review]"), order_text())
    offer.fill("41")
    check("more cannot", go("reserve").is_disabled() and "up to 40" in text("[data-rows=review]"))
    offer.fill("0.5")
    check("nor part of a head", go("reserve").is_disabled())
    offer.fill("40")
    state["fail"] = "Orders changed. Refresh before deciding."
    go("reserve").click(); settle()
    check("a refusal is said and the order stays on the page", "Orders changed" in text(".np-or-warn") and "Guest Kitchen" in order_text())
    go("reserve").click(); settle()
    check("the answer offers Undo and the next order to review", page.locator(".np-or-say:not([hidden]) [data-go=reopen]").count() == 1 and "Next" in text(".np-or-say:not([hidden]) [data-go=choose]"))
    check("Confirm and Finish packing stay in reach on a long order", page.evaluate("(() => { const f = document.querySelector('.np-or-side').getBoundingClientRect(), v = document.getElementById('ordersView').getBoundingClientRect(); return f.bottom <= v.bottom + 1; })()"))
    check("the approved order opens to pack", page.locator("[data-pack]").count() == 4 and "approved" in text(".np-or-say:not([hidden])"))
    check("a line cannot be packed before it is picked", go("pack").is_disabled() and "pick 40 heads" in text("[data-rows=pack]"))
    shot("3_packing"); fits("packing")

    # The harvest sheet: what the approved order asks for, garden after garden, picked in one press a crop
    whole_list(); press_page(page, "pick"); page.wait_for_selector('#pickWrap [data-line^="lettuce_head|"]')
    lines = lambda: page.locator("#pickWrap [data-line]").all_inner_texts()
    check("the harvest sheet has the approved order's crops, and says what still waits", len(lines()) == 4 and any("Lettuce" in x and "40" in x for x in lines()) and "2 orders still to review" in text("#pickWrap"), lines())
    shot("4_sheet"); check("harvest sheet: nothing runs off the page's side", page.evaluate("(() => { const v = document.getElementById('pickView'); return v.scrollWidth <= v.clientWidth + 1; })()"))
    before = page.evaluate("LRFApp.harvestEntries().length")
    pick("lettuce_head")
    check("the pick is in the farm's harvest log, on beds of that crop", page.evaluate("n => { const all = LRFApp.harvestEntries().slice(n); return all.length > 0 && all.reduce((n, h) => n + h.marketable, 0) === 40 && all.every(h => LRFApp.state.engine.planting(h.plantingId).cropId === 'lettuce_head'); }", before))
    for crop in ("cucumber", "tomato_cherry", "basil"): pick(crop)
    page.wait_for_selector("#pickWrap >> text=Pack the orders")   # on a phone the last crop says it is picked first, then the page moves on
    check("the whole sheet is picked, before the orders are read again", page.locator('#pickWrap [data-hook="pick-save"]').count() == 0 and "Pack the orders" in text("#pickWrap"), text("#pickWrap"))
    synced(); page.evaluate("LRFSowView.openPage('sow')")
    if WIDTH >= 600: page.click('[data-word-btn="harvest"]')
    else: page.locator('[data-place="harvest"]').click()
    check("with all of it picked and an order to pack, Harvest opens Orders", page.evaluate("LRFApp.state.view") == "orders"); page.wait_for_selector(".np-or-order"); settle()

    # An approved order is changed before it is packed (#1308)
    saved = lambda name: next(o for o in view()["orders"] if o["name"] == name)
    amount = lambda i: page.locator(f'[data-amend="{i}"]')
    def told():
        """The card with the words for the kitchen: beside the order, or its own step where one column fits."""
        if go("tell").is_visible(): go("tell").click()
    openo(keys("Guest Kitchen")); go("change").click()
    check("nothing changed, nothing to save", go("save-told").is_disabled() and page.locator(".np-or-words").count() == 0)
    amount(0).fill("25"); amount(2).fill("0"); shot("5_change"); fits("changing an order")
    check("what a smaller amount frees is said, and the total follows", "15 heads free to sell" in order_text() and text("#orTotal") == "$94.25" and "$159.50" in text(".np-or-sum"), order_text())
    amount(0).fill("25.5"); check("part of a head can't be saved", go("save-told").is_disabled()); amount(0).fill("25"); told()
    check("the message says what changed and the new total", text(".np-or-words") == "Got it. Tuesday is now 25 heads of lettuce and no cherry tomatoes. The rest stays as it was. New total $94.25.", text(".np-or-words"))
    shot("5a_tell"); fits("telling the kitchen")
    go("words").click()
    if go("untell").is_visible(): go("untell").click()
    amount(0).fill("20"); told()
    check("words written for another amount are written again", "is now 20 heads" in text(".np-or-words"), text(".np-or-side"))
    if go("untell").is_visible(): go("untell").click()
    amount(0).fill("25"); told(); go("save-told").click(); settle()
    check("the order is changed, and what was asked for is kept", [(l["approved"], l["requested"]) for l in saved("Guest Kitchen")["lines"]] == [(25000, 40000), (6000, 6000), (0, 4000), (1000, 1000)], saved("Guest Kitchen"))
    check("what it freed is free to sell", next(x for x in view()["stock"] if x["row"] == "lettuce_head")["free"] == 15000)
    go("undo-change").click(); settle()
    check("Undo puts the amounts back", [l["approved"] for l in saved("Guest Kitchen")["lines"]] == [40000, 6000, 4000, 1000])
    def lower(first, third): go("change").click(); amount(0).fill(first); amount(2).fill(third); told(); go("save-told").click(); settle()
    lower("25", "0"); go("change").click(); go("cancel").click(); go("cancel-yes").click(); settle(); go("undo-cancel").click(); settle()
    check("Undo of a cancel keeps a lowered amount and a crop taken off", [(l["approved"], l.get("reservationReason")) for l in saved("Guest Kitchen")["lines"]] == [(25000, None), (6000, None), (0, "Taken off"), (1000, None)], saved("Guest Kitchen"))
    lower("40", "4")
    openo(keys("Dune House")); go("reserve").click(); settle(); go("change-day").click()
    go("to-day", '[data-day="2027-07-29"]').click(); shot("5b_day"); go("pop-crop").click(); settle(); page.wait_for_selector(".np-or-crops button"); shot("5c_crops"); fits("adding a crop")
    page.locator(".np-or-crops button", has_text="Cucumbers").click(); page.keyboard.type("2"); amount(2).fill("2"); told()
    check("a new day and a new crop are said", "Your order now comes Thursday, July 29. It is now 2 lb of cucumbers." in text(".np-or-words"), text(".np-or-words"))
    page.evaluate("() => addEventListener('click', e => { if (e.target.closest('[data-sms]')) { window.texted = true; e.preventDefault(); } })")
    go("words").click(); page.locator("[data-words]").fill("See you Thursday & thanks"); go("save-text").click(); settle()
    moved = saved("Dune House")
    check("the day and the crop are saved", moved["day"] == "2027-07-29" and [(l["name"], l["approved"]) for l in moved["lines"]] == [("Lettuce", 12000), ("Basil", 500), ("Cucumbers", 2000)], moved)
    check("the text opens in the grower's own messages with their words", page.evaluate("window.texted") is True and page.locator("[data-sms]").get_attribute("href") == "sms:?&body=See%20you%20Thursday%20%26%20thanks")
    held = saved("Dune House"); go("change").click(); go("cancel").click(); go("cancel-yes").click(); settle()
    check("canceling frees it all", saved("Dune House")["state"] == "declined"); go("undo-cancel").click(); settle(); again = saved("Dune House")
    check("Undo puts a canceled order back as it was approved, its day and its added crop too", again["state"] == "reserved" and again["day"] == held["day"] and [(l["name"], l["approved"], l["requested"]) for l in again["lines"]] == [(l["name"], l["approved"], l["requested"]) for l in held["lines"]], again)
    go("change").click(); page.locator('[data-go="unchange-draft"]:visible').click()
    check("a change that was not made leads back to packing", go("pack").is_visible())
    go("change").click(); go("pop-day").click(); go("to-day", f'[data-day="{LATER}"]').click(); go("pop-day").click() if go("to-day").count() else None
    amount(2).fill("0"); told(); go("save-told").click(); settle(); back = saved("Dune House")
    check("the crop comes off again and the day moves back", back["day"] == LATER and len(back["lines"]) == 2, back)
    go("change").click(); go("cancel").click(); shot("5d_cancel"); go("cancel-yes").click(); settle()
    check("the whole order can be canceled, and put back in review", saved("Dune House")["state"] == "declined"); go("reopen").click(); settle()
    check("it is to review again", saved("Dune House")["state"] == "pending")

    # The grower packs one line short
    openo(keys("Guest Kitchen"))
    page.locator('[data-pack="1"]').fill("5.75")
    check("the total follows the packed weight", text("#orTotal") == "$158.94", text("#orTotal"))
    page.locator('[data-pack="1"]').fill("6.5")
    check("more than was approved cannot be packed", go("pack").is_disabled() and "up to 6 lb" in text("#orHint"))
    page.locator('[data-pack="1"]').fill("5.75"); go("all").click(); shot("6_packed")
    state["fail"] = "Could not confirm. Refresh orders before trying again."
    go("pack").click(); settle()
    check("a lost connection keeps the packed weights", page.locator('[data-pack="1"]').input_value() == "5.75" and not go("pack").is_disabled())
    go("pack").click(); settle()
    check("the final total is the packed weight times the price", text("#orTotal") == "$158.94" and "5.75lbof 6" in order_text(), order_text())
    check("no invoice button is shown before it works", "PDF" not in fo.inner_text() and "Send invoice" not in fo.inner_text())
    shot("7_ready"); fits("ready")
    go("dispatch").click()
    openo(keys("Harbor Café")); openo(keys("Guest Kitchen"))
    check("an open question is not carried to another order and back", go("dispatch-yes").count() == 0 and go("dispatch").count() == 1)
    go("dispatch").click(); go("dispatch-yes").click(); settle()
    check("the order is out for delivery", "Out for delivery" in order_text())

    # Inventory is the service's own figures
    whole_list(); page.locator('#pageDrawer [data-page="stock"], [data-hook="orders-inventory"]').first.click()
    lots = lambda name: page.locator("[data-go=iv]:visible", has_text=name)
    def lot(name):
        """The card of one crop: beside the list, or its own step where one column fits."""
        if WIDTH <= 1100 and not page.locator(".np-iv-list").is_visible(): (page.locator('.np-orders-top [aria-label="Back"]')).click()
        (lots(name) if lots(name).count() else page.locator(f'.np-iv-done [aria-label="{name}"]')).first.click()
        return page.locator(".np-iv-one")
    shot("8_inventory"); fits("inventory")
    figures = lambda name: [g.replace("\n", " ").strip() for g in lot(name).locator("[data-part]").all_inner_texts()]
    wrong = []
    for s in view()["stock"]:
        name = next(c[1] for c in CROPS if c[0] == s["row"])
        want = [f"{s[k] / 1000:g} {word}" for k, word in (("picked", "picked"), ("out", "sent"), ("held", "promised"), ("other", "other use"), ("free", "free"), ("needed", "to pick")) if s.get(k) and s[k] > 0]
        if figures(name) != want: wrong.append((name, figures(name), want))
    check("Inventory's figures are the service's", not wrong, wrong)
    free = lot("Cucumbers"); shot("8a_offer"); fits("offering a crop")
    check("the words say what is free, when it was picked and the farm's price", "0.25 lb of cucumbers free, picked today, $2.50 a lb" in text(".np-iv-one .np-or-words"), text(".np-iv-one"))
    free.locator("[data-go=iv-who]", has_text="Dune House").click()
    check("the text is for the kitchen chosen, with its next delivery", "with Friday’s order?" in text(".np-iv-one .np-or-words") and "Dune%20" not in free.locator("[data-iv-sms]").get_attribute("href") and "Text Dune House" in free.inner_text(), free.inner_text())
    go("iv-words").click(); page.locator("[data-iv-words]").fill("Cukes & more")
    check("typed words are the ones sent", page.locator("[data-iv-sms]").get_attribute("href") == "sms:?&body=Cukes%20%26%20more")
    free.locator("[data-go=use]").click(); page.locator(".fo-dialog [data-amount]").fill("9"); page.locator(".fo-dialog [type=submit]").click()
    check("other use past what is free is refused in the form", "up to 0.25 lb" in text(".fo-dialog [role=status]"))
    page.locator(".fo-dialog [data-amount]").fill("0.25"); page.locator(".fo-dialog [data-go=reason]", has_text="Donation").click(); shot("9_use")
    page.locator(".fo-dialog [type=submit]").click(); settle()
    check("other use is taken from what is free, and the crop has nothing more to offer", figures("Cucumbers")[-1] == "0.25 other use" and page.locator(".np-iv-one [data-iv-sms]").count() == 0, figures("Cucumbers"))
    shot("9a_used"); page.locator(".np-or-say [data-go=use-undo]").click(); settle()
    check("Undo puts it back, free to sell again", figures("Cucumbers")[-1] == "0.25 free", figures("Cucumbers")); shot("9b_back")
    lot("Cucumbers").locator("[data-go=use]").click(); page.locator(".fo-dialog [data-amount]").fill("0.25"); page.locator(".fo-dialog [type=submit]").click(); settle()
    check("the crop itself keeps the way back", lot("Cucumbers").locator("[data-go=use-undo]").count() == 1, text(".np-iv-one"))
    # A short harvest is shared among the requests still to review
    # The page's own key with another week on it: a crop short that week has the same one
    plus = lambda week: page.locator(".np-iv-list [data-go=iv]").first.evaluate("(b, week) => { const k = document.createElement('button'); Object.assign(k.dataset, { go: 'harvest', row: 'lettuce_head', unit: 'head', week }); b.after(k); k.click(); k.remove(); }", week)
    plus("2027-08-02")
    check("a harvest for a later week's orders is not recorded in this one", page.locator("dialog.pick-sheet").count() == 0)
    plus("2027-07-26"); form = page.locator("dialog.pick-sheet")
    check("a harvest asked for a crop opens the one harvest window on that crop", all("Lettuce" in t for t in form.locator('[aria-label="Harvest planting"] option:not([value=""])').all_inner_texts()))
    planting = form.locator('[aria-label="Harvest planting"]')
    if not planting.input_value(): planting.select_option(index=1)
    form.locator('[aria-label="Marketable quantity"]').fill("16"); form.locator('[data-hook="pick-save"]').click(); synced(); page.wait_for_timeout(50); settle()
    orders_page(); openo(keys("Harbor Café")); go("sharing").click()
    parts = [i.input_value() for i in page.locator('[data-split="0"]').all()]
    check("16 heads for 20 and 12 are shared 10 and 6", parts == ["10", "6"], parts)
    shot("10_share"); fits("share")
    page.locator('[data-split="0"]').first.fill("12")
    check("a share past the harvest is stopped", go("reviewSplit").is_disabled() and "Reduce by 2 heads" in text("#fo-balance-0"))
    page.locator('[data-split="0"]').nth(1).fill("3"); go("reviewSplit").click()
    check("the review opens with the shared amount", page.locator('[data-offer="0"]').input_value() == "12" and "of 20" in text("[data-rows=review]"))
    check("a crop not picked yet is named as what holds the shared order up", go("reserve").is_disabled() and "Harvest Cucumbers first" in text(".np-or-side"), text(".np-or-side"))
    go("no", '[data-i="1"]').click(); go("reserve").click(); settle()
    hand = page.locator('[data-split="0"]').first.input_value()
    orders_page()
    check("approving a share is not told as a change to the harvest", page.locator(".np-or-warn").count() == 0)
    kept = next(o for o in view()["orders"] if o["name"] == "Harbor Café")
    check("the kitchen is approved for its share", kept["state"] == "reserved" and [l["approved"] for l in kept["lines"]] == [12000, 0], kept)

    # What is free goes on a kitchen's approved order as a change still to save
    orders_page(); whole_list(); page.locator('#pageDrawer [data-page="stock"], [data-hook="orders-inventory"]').first.click()
    lot("Lettuce"); shot("10a_offer"); page.locator(".np-iv-one [data-go=iv-who]", has_text="Harbor Café").click(); go("iv-add").click()
    put = page.evaluate("() => [...document.querySelectorAll('.np-orders input')].map(i => i.value)")
    check("the 4 heads left join the kitchen's 12, and nothing is saved yet", "16" in put and next(o for o in view()["orders"] if o["key"] == kept["key"])["lines"][0]["approved"] == 12000, put)
    shot("10b_added"); whole_list(); page.locator('#pageDrawer [data-page="stock"], [data-hook="orders-inventory"]').first.click()
    lot("Lettuce"); page.locator(".np-iv-one [data-go=iv-who]", has_text="Harbor Café").click(); go("iv-add").click()
    put = page.evaluate("() => [...document.querySelectorAll('.np-orders input')].map(i => i.value)")
    check("the same picking added twice counts once", "16" in put and "20" not in put, put)
    page.locator('[data-go="unchange-draft"]:visible').click()

    # An answer given by mistake is taken back
    orders_page(); openo(kept["key"])
    go("reopen").click(); settle(); go("deny-all").click(); go("refuse").click(); settle()
    check("a declined order costs nothing", "No charge" in order_text())
    page.locator(".np-or-say:not([hidden]) [data-go=reopen]").click(); settle(); shot("11_undone")
    back = next(o for o in view()["orders"] if o["key"] == kept["key"])
    check("Undo puts the whole request back in review", back["state"] == "pending" and [l["requested"] for l in back["lines"]] == [20000, 3000] and not any("approved" in l for l in back["lines"]), back)
    check("its earlier choices are still marked", page.locator("[data-why]").count() == 2 and go("refuse").count() == 1, order_text())
    go("deny-all").click(); go("no", '[data-i="1"]').click()
    go("reserve").click(); settle()
    check("an approved order offers Undo once", go("reopen").count() == 1 and page.locator(".np-orders [data-go=reopen]").count() == 1)
    if go("all").is_enabled(): go("all").click()
    now = view()   # another device takes it back and approves other amounts while this page stands open
    link = {"key": kept["key"], "buyer": "harbor", "year": "2027"}
    for step in ({"action": "reopen"}, {"action": "reserve", "decisions": ["approve", "approve"], "amounts": [9000, 2000]}):
        now = ask(path="/farm", input={**link, **step, "revision": now["revision"]}, harvest=state["harvest"])
    page.locator(".np-or-end [data-go=refresh]").click(); settle()
    check("packing starts afresh when the approval behind it changed", [i.input_value() for i in page.locator("[data-pack]").all()] == ["9", "2"] and text("#orCount") == "0 of 2 packed", text("#orCount"))
    page.locator("[data-panel] footer [data-go=reopen]").click(); settle()
    check("and is open to review again", go("reserve").count() == 1 and "To review" in order_text())
    check("a share set by hand is still there after another kitchen's is approved", hand == "3", hand)
    whole_list()
    go("find").click(); page.locator("[data-find]").press_sequentially("dune")
    check("search finds a kitchen", page.locator(".np-or-order").count() == 1 and "Dune House" in text(".np-or-order"), [page.locator("[data-find]").input_value(), page.locator(".np-or-order").all_inner_texts()])

    # Do invoices go here? The grower reads each kitchen's emails and address, changes a line where it stands, and one press says both are right (#1242)
    go("find").click(); card = lambda k: page.locator(f'[data-check="{k}"]'); row = lambda k: page.locator(f'.bc-r[data-id="{k}"]')
    bill = lambda k, n: card(k).locator(f'[data-bill="{n}"]')
    def refresh():
        whole_list()
        page.locator(".np-or-end [data-go=refresh]").click(); settle()
    kept_in = lambda: ask(path="/farm", harvest=[], input={"action": "list"})["billing"]
    names = [{"id": k, "name": n} for k, n in KITCHENS.items()]
    for n, (k, place) in enumerate((("guest", {"street": "10 Pier Road", "town": "Exampletown", "state": "MA", "zip": "02000"}), ("harbor", None))):
        ask(path="/farm", harvest=[], input={"action": "bill-contact", "kitchens": names, "kitchen": k, "business": {"guest": "Guest Kitchen", "harbor": "HARBOR CAFE LLC"}[k],
            "emails": [{"guest": "office@guest.example", "harbor": "books@harbor.example"}[k]], "address": place, "ok": False, "revision": n})
    refresh(); total = page.locator("[data-check], .bc-r").count()
    check("Orders opens on what is kept for each kitchen, none checked", f"0 of {total} checked" in text(".bc-h") and page.locator(".fo-dialog").count() == 0, text(".bc"))
    check("a phone opens one kitchen, a laptop all of them", page.locator("[data-check]").count() == (1 if WIDTH < 900 else total), page.locator("[data-check]").count())
    if WIDTH < 900: row("guest").click()
    check("the email and the whole address are there to read", all(x in card("guest").inner_text() for x in ("office@guest.example", "10 Pier Road", "Exampletown, MA 02000", "Yes, both are right")), card("guest").inner_text())
    page.wait_for_timeout(300); shot("12_check"); fits("the billing check")
    card("guest").locator('[data-line="emails"]').click()
    check("Change opens that one line, and Yes waits", bill("guest", "emails").input_value() == "office@guest.example" and card("guest").locator(".bc-yes").count() == 0)
    card("guest").locator('[data-go="bc-more"]').click(); bill("guest", "emails").nth(1).fill("ap@guest"); shot("12a_change")
    card("guest").locator('.main', has_text="Save").click()
    check("a wrong email is refused and what was typed stays", "Check that email address." in card("guest").inner_text() and bill("guest", "emails").nth(1).input_value() == "ap@guest")
    ask(path="/farm", harvest=[], input={"action": "bill-contact", "kitchens": names, "kitchen": "dune", "emails": ["ap@dune.example"], "address": None, "ok": False, "revision": 2})
    bill("guest", "emails").nth(1).fill("ap@guest.example"); bill("guest", "emails").nth(1).press("Enter"); settle()
    check("a refusal by the service keeps what was typed too", "changed" in card("guest").locator('[role="alert"]').inner_text() and bill("guest", "emails").nth(1).input_value() == "ap@guest.example")
    bill("guest", "emails").nth(1).press("Enter"); settle()
    check("a second email goes under the first, still not checked", kept_in()["guest"]["emails"] == ["office@guest.example", "ap@guest.example"] and not kept_in()["guest"]["checked"], card("guest").inner_text())
    card("guest").locator(".bc-yes").click(); settle()
    check("one press checks both, and the card folds to a row with the day", "checked Jul 27" in row("guest").inner_text() and kept_in()["guest"]["checked"] == DAY and card("guest").count() == 0, text(".bc"))
    if not card("harbor").count(): row("harbor").click()
    yes = card("harbor").locator(".bc-yes")
    check("a missing address is already a form, and the press waits for all of it", bill("harbor", "business").input_value() == "HARBOR CAFE LLC" and "Save, both are right" in yes.inner_text() and yes.is_disabled())
    bill("harbor", "street").fill("5 Wharf Lane"); bill("harbor", "town").fill("Exampletown"); bill("harbor", "zip").fill("0200")
    check("a short ZIP is not enough", yes.is_disabled()); page.wait_for_timeout(300); shot("12b_missing"); fits("a missing address")
    later = card("harbor").locator('[data-go="bc-later"]'); half = later.is_visible(); bill("harbor", "zip").fill("02000"); page.wait_for_timeout(200); shot("12d_later"); fits("saving for later"); later.click(); settle(); refresh()
    if not card("harbor").count(): row("harbor").click()
    held = kept_in()["harbor"]
    check("an address can be kept before the kitchen is checked", not half and held["address"] == ["5 Wharf Lane", "Exampletown, MA 02000"] and not held["checked"] and "Yes, both are right" in yes.inner_text() and later.count() == 0, [half, held])
    yes.click(); settle()
    check("and one press then checks both", kept_in()["harbor"]["address"] == ["5 Wharf Lane", "Exampletown, MA 02000"] and kept_in()["harbor"]["checked"] == DAY, text(".bc"))
    for _ in range(total):
        if not page.locator("[data-check]").count(): break
        k = page.locator("[data-check]").first.get_attribute("data-check")
        if bill(k, "emails").count(): bill(k, "emails").fill("ap@dune.example")
        if bill(k, "street").count(): bill(k, "street").fill("PO Box 7"); bill(k, "town").fill("Exampletown"); bill(k, "zip").fill("02000")
        card(k).locator(".bc-yes").click(); settle()
    check("all checked is one row a kitchen and the title is gone", page.locator(".bc-r").count() == total and page.locator(".bc-h").count() == 0, text(".bc"))
    page.wait_for_timeout(300); shot("12c_all"); row("dune").click()
    check("a row opens again, and folds with nothing changed", "Yes, both are right" in card("dune").inner_text())
    card("dune").locator('[data-go="bc-fold"]').click()
    check("folded", card("dune").count() == 0 and kept_in()["dune"]["checked"] == DAY)

    # A kitchen asks for a change on its own page: the new stands above the old, and one press answers it
    asks = lambda who, later=0, **more: ask(now=NOW + later * 60000, path="/kitchen", kitchen=who, input={"action": "bills-change", "business": KITCHENS[who], "address": {"street": "PO Box 7", "town": "Exampletown", "state": "MA", "zip": "02000"}, **more})
    asked = page.locator('[data-ask="dune"]'); before = kept_in()["dune"]["emails"]
    asks("dune", emails=["pat@dune.example"]); refresh()
    check("what the kitchen asked for is over what is used now, and nothing has changed", all(x in asked.inner_text() for x in ("pat@dune.example", "Instead of", before[0], "10:00")) and kept_in()["dune"]["emails"] == before, text(".bc"))
    check("only what would change is named", "Mailing address" not in asked.inner_text(), asked.inner_text())
    page.wait_for_timeout(300); shot("12e_asked"); fits("a kitchen's ask")
    asks("dune", 5, emails=["sam@dune.example"], at=NOW); asked.locator('[data-go="bc-take"]').click(); settle()
    check("an ask that changed meanwhile is shown and not taken unseen", "sam@dune.example" in asked.inner_text() and "Look again" in asked.inner_text() and kept_in()["dune"]["emails"] == before, asked.inner_text())
    asked.locator('[data-go="bc-no"]').click(); settle()
    check("Keep old leaves the kitchen as it was", asked.count() == 0 and kept_in()["dune"]["emails"] == before and "ap@dune.example" in row("dune").inner_text(), text(".bc"))
    asks("dune", 9, emails=["pat@dune.example"]); refresh(); asked.locator('[data-go="bc-take"]').click(); settle()
    check("Use the new one is used from now on, and the row says the kitchen said yes", asked.count() == 0 and kept_in()["dune"]["emails"] == ["pat@dune.example"] and "The kitchen said yes Jul 27" in row("dune").inner_text(), text(".bc"))
    page.wait_for_timeout(300); shot("12f_said")

    # QuickBooks, behind one quiet key at the foot: the grower signs in, confirms the company, and the next packed order is billed, looked at and mailed
    qbs = page.locator(".np-or-end [data-go=qb]"); ask(books=True); refresh(); qbs.click(); settle()
    check("without keys it gives the return address Intuit asks for", page.locator(".fo-wideline input").input_value().split("://")[1].split("/", 1)[1] == "quickbooks/callback")
    page.locator('.fo-dialog [data-go="close"]').last.click(); ask(books="keys")
    qb = lambda k: page.locator(f'.fo-dialog [data-go="{k}"]').first
    qbs.click(); settle()
    check("it asks for a sign-in on Intuit's page", "Connect QuickBooks" in text(".fo-dialog .ig-foot") and "never sees your password" in text(".fo-dialog"))
    with page.expect_popup() as away: qb("qb-go").click()
    settle(); away.value.close(); ask(signedIn=True)
    state["noitem"] = True
    qb("qb-look").click(); settle()
    check("after signing in the company comes first", "Is this the farm’s company?" in text(".ig-head") and "Example Farm" in text(".ig-main"), text(".fo-dialog"))
    qb("qb-yes").click(); settle()
    check("a crop with no item is asked what it bills under, and the real books make no test invoice", page.locator(".fo-dialog [data-item]").count() == 1 and qb("qb-test").count() == 0)
    state["noitem"] = False
    page.locator(".fo-dialog [data-item=micro]").select_option("6"); settle()
    check("and is not asked once chosen", page.locator(".fo-dialog [data-item]").count() == 0)
    page.wait_for_timeout(300); shot("13_books"); fits("the QuickBooks page")
    qb("ig-sure").click(); check("Disconnect asks first", "Disconnect QuickBooks?" in text(".ig-head")); qb("ig-keep").click(); page.keyboard.press("Escape")
    check("Escape closes it", page.locator(".fo-dialog").count() == 0)
    check("where QuickBooks has something else the row says so, and nothing there was changed", "QuickBooks has something else" in row("guest").inner_text(), text(".bc"))
    row("guest").click(); check("and the card shows both", "10 Pier Road\nWellfleet, MA 02667" in card("guest").inner_text(), card("guest").inner_text()); shot("13a_differs")
    ask(answers=False); card("guest").locator('[data-go="bc-replace"]').click(); settle(); ask(answers=True)
    was = kept_in()["guest"]["emails"]; row("guest").click(); card("guest").locator('[data-line="emails"]').click(); bill("guest", "emails").first.fill("half@guest.example")
    card("guest").locator('[data-go="bc-again"]').click(); settle()
    check("Try again asks QuickBooks again and leaves a half-typed email unsaved and unchecked", kept_in()["guest"]["emails"] == was and
          kept_in()["guest"]["books"]["state"] == "differs" and bill("guest", "emails").first.input_value() == "half@guest.example", kept_in()["guest"])
    if card("guest").locator('[data-go="bc-cancel"]').count(): card("guest").locator('[data-go="bc-cancel"]').click()
    card("guest").locator('[data-go="bc-replace"]').click(); settle()
    check("one press puts his there", "something else" not in row("guest").inner_text() and kept_in()["guest"]["books"]["state"] == "kept", row("guest").inner_text())
    openo(kept["key"]); go("no", '[data-i="1"]').click(); go("reserve").click(); settle()
    go("all").click(); go("pack").click(); settle(); ask(tick=True); refresh(); show()
    check("the packed order has its invoice", "Invoice 1082" in order_text() and "Not sent yet" in order_text(), order_text())
    whole_list(); page.locator('#pageDrawer [data-page="bills"], [data-hook="orders-invoices"]').first.click(); shot("14a_invoices"); fits("invoices")
    due = sum((l["final"] * l["cents"] + 500) // 1000 for l in next(o for o in view()["orders"] if o["key"] == kept["key"])["lines"]) / 100
    check("Invoices counts what is still to send", f"1 to send, ${due:.2f}" in text(".np-orders-top"), text(".np-orders-top"))
    page.locator(f'.np-bi-end [data-go=bi][data-key="{kept["key"]}"]').click(); shot("14b_invoice"); fits("an open invoice")
    check("the open invoice reads as it was packed, with where it goes over the press", f"${due:.2f}" in text(".np-bi-paper footer") and "books@harbor.example" in text(".np-bi-send") and go("bill-yes").inner_text() == f"Send, ${due:.2f}", text(".np-bi"))
    check("and nothing is mailed by looking", not view()["orders"][-1].get("invoice", {}).get("mail"))
    go("bi-order").click()
    with page.expect_popup() as paper: go("pdf").click()
    paper.value.close(); settle()
    go("bill").click()
    asked = order_text()
    check("Send names every email and the address, and mails nothing by itself", all(x in asked for x in ("books@harbor.example", "HARBOR CAFE LLC", "5 Wharf Lane")) and not view()["orders"][-1].get("invoice", {}).get("mail"), asked)
    check("the press that sends is in view, clear of the bar below it", page.evaluate("(() => { const b = document.querySelector('[data-go=bill-yes]').getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.bottom - 4); return !!hit.closest('[data-go=bill-yes]'); })()"))
    shot("15_send"); fits("sending an invoice")
    go("bc-show").click()
    check("Change opens that kitchen's card", card("harbor").is_visible() and "books@harbor.example" in card("harbor").inner_text())
    card("harbor").locator('[data-line="emails"]').click(); bill("harbor", "emails").fill("pay@harbor.example"); card("harbor").locator('.main', has_text="Save").click(); settle()
    openo(kept["key"])
    check("a changed email holds Send until it is checked", go("bill").count() == 0 and "Check email and address" in order_text(), order_text())
    go("bc-show").click(); card("harbor").locator(".bc-yes").click(); settle(); openo(kept["key"]); go("bill").click(); go("bill-yes").click(); settle()
    check("one press sends it, and the key is gone", all(x in order_text() for x in ("Emailed", "pay@harbor.example")) and go("bill").count() == 0, order_text())
    shot("16_sent")
    whole_list(); page.locator('#pageDrawer [data-page="bills"], [data-hook="orders-invoices"]').first.click()
    check("a sent invoice says so and waits for nothing", "Sent" in text(f'[data-bi="{kept["key"]}"]') and "to send" not in text(".np-orders-top"), text(".np-bi-list")); shot("16a_invoices")
    ask(left=0); page.clock.run_for(301000); page.locator(f'[data-bi="{kept["key"]}"] [data-go=bi]').first.click()
    page.wait_for_function("k => /Paid/.test(document.querySelector(`[data-bi=\"${k}\"]`)?.textContent)", arg=kept["key"])
    check("an invoice QuickBooks says is paid reads Paid", "Paid by" in text(".np-bi-send"), text(".np-bi-send")); shot("16b_paid"); fits("paid invoices")

    # A fresh book over the same picked lettuce (56 heads), two days later: the first kitchens' day is past and was never sent
    node.kill()
    node = subprocess.Popen(["node", str(HERE / "orders_service.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
    ask(setup={k: sheet(k) for k in KITCHENS})
    order("harbor", DAY, ("lettuce_head", 40)); order("dune", LATER, ("lettuce_head", 30))
    page.clock.set_system_time("2027-07-29T14:00:00Z")
    page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFOrders")
    page.evaluate(JOIN); page.wait_for_selector(".np-or-order"); settle()
    openo(keys("Harbor Café")); go("sharing").click()
    page.locator('[data-split="0"]').first.fill("30"); page.locator('[data-split="0"]').nth(1).fill("20")
    orders_page(); openo(keys("Harbor Café")); go("reserve").click(); settle()
    said = text(".np-or-warn") if page.locator(".np-or-warn").count() else ""
    openo(keys("Dune House")); go("sharing").click()
    left = page.locator('[data-split="0"]').first.input_value(); shot("18_unfit"); fits("a share that no longer fits")
    check("a share typed by hand that no longer fits stays as typed, and that is said", left == "20" and "Lettuce" in said and "Reduce by 4 heads" in text("#fo-balance-0"), [left, said])

    # Delivery days: a small window over Orders
    orders_page()
    dd, hook = page.locator(".np-dd"), lambda name: page.locator(f'[data-hook="{name}"]')
    def wheel(name, words):
        page.locator(f'.np-dd-wheel[aria-label="{name}"] [role=option]').get_by_text(words, exact=True).click()
    hook("orders-days").click()
    shot("20_days")
    check("nothing is set yet, and Save waits for a change", "Not set yet" in dd.inner_text() and hook("dd-save").is_disabled(), dd.inner_text())
    dd.get_by_role("button", name="Tuesday").click(); dd.get_by_role("button", name="Sunday").click()
    check("a day on needs a time before it is saved", hook("dd-save").is_disabled() and "Add a time" in text(".np-dd-note"), dd.inner_text())
    hook("dd-add").click(); hook("dd-done").click()
    hook("dd-add").click(); wheel("Starts", "9 am")
    check("a time over another one waits, and says why", hook("dd-done").is_disabled() and "8 to 9:30 am" in text(".np-dd-note"), dd.inner_text())
    wheel("Starts", "10 am"); wheel("Ends", "11:30 am"); page.wait_for_timeout(300); shot("21_time"); hook("dd-done").click()
    hook("dd-close").click(); page.locator('.np-dd-wheel[aria-label="Hour"]').press("ArrowDown"); wheel("Day", "2 days before"); page.wait_for_timeout(300); shot("22_close"); hook("dd-done").click()
    shot("23_set")
    state["fail"] = "Orders changed. Refresh before saving delivery times."; hook("dd-save").click(); settle()
    check("a save that fails says so in the window and keeps what was set", dd.is_visible() and "Orders changed" in text(".np-dd-note") and hook("dd-time").count() == 2, dd.inner_text() if dd.count() else None)
    hook("dd-save").click(); settle()
    check("the service keeps the days, the times and when orders close", view()["delivery"] == {"days": [2, 7], "by": "13:00", "before": 2,
          "times": [{"from": "08:00", "to": "09:30"}, {"from": "10:00", "to": "11:30"}]} and dd.count() == 0, view()["delivery"])
    hook("orders-days").click(); hook("dd-time").first.click(); hook("dd-remove").click()
    page.keyboard.press("Escape"); check("Escape closes the window with nothing saved", dd.count() == 0 and len(view()["delivery"]["times"]) == 2)
    hook("orders-days").click(); dd.get_by_role("button", name="Tuesday").click(); dd.get_by_role("button", name="Sunday").click()
    check("with no day on it says what that means", "Chefs can’t order" in dd.inner_text(), dd.inner_text())
    ask(path="/farm", harvest=state["harvest"], input={"action": "delivery-save", "revision": view()["revision"], "delivery": {**view()["delivery"], "days": [5]}})
    hook("dd-save").click(); settle()
    check("days saved on another device meanwhile are shown, not written over", view()["delivery"]["days"] == [5] and "another device" in text(".np-dd-note") and dd.get_by_role("button", name="Friday").get_attribute("aria-pressed") == "true", [view()["delivery"], dd.inner_text() if dd.count() else None])
    dd.get_by_role("button", name="Friday").click()
    hook("dd-save").click(); settle(); check("and that is saved", view()["delivery"]["days"] == [], view()["delivery"])

    # A week on, what is left of the lettuce is written off whole: the page goes on, and the crop keeps its Undo
    NOW += 7 * 86400000; page.clock.set_system_time("2027-08-03T14:00:00Z")
    page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFOrders")
    page.evaluate(JOIN); page.wait_for_selector(".np-or-order"); settle()
    whole_list(); page.locator('#pageDrawer [data-page="stock"], [data-hook="orders-inventory"]').first.click()
    over = next(s for s in view()["stock"] if s["row"] == "lettuce_head" and s["week"] == WEEK)["free"] / 1000
    lot("Lettuce").locator("[data-go=use]").click(); page.locator(".fo-dialog [data-amount]").fill(f"{over:g}"); page.locator(".fo-dialog [type=submit]").click(); settle()
    kept_undo = lambda: lot("Lettuce").locator("[data-go=use-undo]")
    check("a past week's crop written off whole stays, with its Undo", over > 0 and kept_undo().count() == 1 and page.locator(".fo-dialog").count() == 0, text(".np-iv")); shot("24_past")
    kept_undo().click(); settle()
    check("and its Undo makes it free again", figures("Lettuce")[-1] == f"{over:g} free", figures("Lettuce"))
    check("no script error", not errors, errors)
    browser.close()
node.kill()
finish()
