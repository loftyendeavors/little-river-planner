"""Invoice names (js/invoicenames.js), in a real browser on the made-up farm: an order is seen in the crops' own names, one name is typed over,
and one press makes the items in a made-up QuickBooks (orders_service.mjs), which stops halfway once and answers again.
usage: python3 -I invoicenames_check.py <app-dir> <shots-dir>     env: WIDTH=390
"""
import functools, http.server, json, os, re, subprocess, sys, threading, uuid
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

DAY, WEEK, NOW = "2027-07-27", "2027-07-26", 1816696800000   # Tuesday July 27, 2027, 10 am in New York
CROPS = [("lettuce_head", "Lettuce", "head", 2.75, 40), ("cucumber", "Cucumbers", "lb", 2.25, 6), ("tomato_cherry", "Cherry tomatoes", "lb", 6, 4)]
SHEET = {"v": 1, "updated": DAY, "farm": {"name": "Example Farm"}, "restaurant": {"id": "harbor", "name": "Harbor Café"}, "mondays": [WEEK], "trays": {"mixes": []},
         "crops": [{"id": i, "kind": "veg", "name": n, "unit": u, "min": 1, "price": p, "weekly": [200], "photo": "", "varieties": []} for i, n, u, p, _ in CROPS]}
node = subprocess.Popen(["node", str(HERE / "orders_service.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def ask(**line):
    node.stdin.write(json.dumps({"now": NOW, **line}) + "\n"); node.stdin.flush()
    return json.loads(node.stdout.readline())
ask(setup={"harbor": SHEET})
ask(path="/kitchen", kitchen="harbor", input={"action": "submit", "id": str(uuid.uuid4()), "day": DAY, "note": "",
    "items": [{"row": i, "variant": "", "unit": u, "amount": n * 1000, "cents": round(p * 100)} for i, _, u, p, n in CROPS]})
ask(books="keys")
listed = lambda: ask(listed=True)["items"][3:]   # after the three general items
state = {"old": False, "lose": 0, "held": None}

with sync_playwright() as p:
    page = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"]).new_context(viewport={"width": WIDTH, "height": 844 if WIDTH < 600 else 900}, has_touch=WIDTH < 600).new_page()
    page.set_default_timeout(15000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time="2027-07-27T14:00:00Z")
    page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
    def orders(route):
        body = json.loads(route.request.post_data)
        if state["held"] == [] and body["input"]["action"] == "names": return state["held"].append(route)
        got = ask(path="/farm", input=body["input"], harvest=body["harvest"])
        if state["lose"] and body["input"]["action"] == "names-make" and len(listed()) >= state["lose"]:   # made, and the answer lost on its way to the page
            state["lose"] = 0; return route.abort()
        if state["old"]: got.pop("itemsMade", None)   # a service from before it knew names
        route.fulfill(status=got.get("status", 200) if "error" in got else 200, content_type="application/json", body=json.dumps(got))
    page.route("**/orders", orders)
    def opened():
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.engine && window.LRFOrders")
        page.evaluate("""() => { const A = LRFApp, base = location.origin + '/', wait = { chefOrigin: () => base, ordersEnabled: () => true, chefBase: () => 'plan-1', run: async () => {} };
          A.linkService = () => ({ base, key: 'made-up' }); A.sync = () => wait; A.emit('sync'); LRFOrders.open(A, 'bills'); }""")
        page.wait_for_selector(".np-or-end")
    cn, card = page.locator(".np-cn"), page.locator(".np-cn-in")
    key = page.locator(".np-cn-head .np-key[data-look=go], .np-cn-bar .np-key[data-look=go]")
    back = page.locator('.np-cn-head [aria-label="Back to Invoices"], .np-orders-top [aria-label="Back"]').first
    way_in = page.locator('.np-orders [data-go="names"]')
    ready = lambda: page.wait_for_function("(() => { const c = document.querySelector('.np-cn'); return c && !c.inert && !c.closest('.np-orders').inert && !document.querySelector('.np-cn-made'); })()")
    said = lambda: cn.inner_text().replace("\n", " ")
    def shot(name): page.wait_for_timeout(350); page.screenshot(path=str(shots / f"names_{WIDTH}_{name}.png"))
    def fits(name): check(f"{name}: nothing runs off the page's side", page.evaluate("(() => { const v = document.getElementById('ordersView'); return v.scrollWidth <= v.clientWidth + 1; })()"))

    state["old"] = True; opened(); way_in.click(); page.wait_for_selector(".np-cn-row"); shot("0_older")
    check("while the older service answers, the page says what it can't do, and nothing can be typed or made", "needs its own update" in said() and cn.locator("button.np-cn-row, .np-cn-name").count() == 0 and key.is_disabled(), said()[:300])
    state["old"] = False
    if WIDTH >= 600:   # Invoices reads the names by itself; an order comes in elsewhere, and the names arrive when Orders is open again
        state["held"] = []
        with page.expect_request(lambda r: r.url.endswith("/orders") and '"names"' in (r.post_data or "")): opened()
        page.locator('#pageDrawer [data-page="orders"]').click(); approve = page.locator('.np-orders [data-go="reserve"]'); approve.wait_for()
        ask(path="/kitchen", kitchen="harbor", input={"action": "submit", "id": str(uuid.uuid4()), "day": "2027-07-28", "note": "", "items": [{"row": "lettuce_head", "variant": "", "unit": "head", "amount": 1000, "cents": 275}]})
        late, state["held"] = state["held"], None
        with page.expect_event("requestfinished"): orders(late[0])
        approve.click(); page.wait_for_selector(".np-or-warn")
        check("a press on an order counts on the book on the screen, though the names came with a newer one", len(late) == 1 and "Orders changed" in page.locator(".np-or-warn").inner_text(), [len(late), page.locator(".np-orders").inner_text()[:300]])
    opened()
    check("Invoices says how many names need a look", "New Invoices Can Name Each Crop" in card.inner_text() and "need a look first" in card.inner_text(), card.inner_text())
    shot("1_way_in"); way_in.click(); page.wait_for_selector("button.np-cn-row"); ready()
    check("before QuickBooks is connected the names can be read, and the key waits", "Connect QuickBooks" in said() and key.is_disabled())
    go = ask(path="/farm", harvest=[], input={"action": "qb-connect"}); ask(signedIn=True)
    ask(path="/farm", harvest=[], input={"action": "qb-company", "company": "Example Farm"}); ask(sellAs="Kale (bunch)")
    opened(); way_in.click(); page.wait_for_selector(".np-cn-taken"); ready(); shot("2_names"); fits("the names")
    paper = cn.locator(".np-cn-paper").last.inner_text()
    check("a real order stands in the crops' own names", all(x in paper for x in ("Harbor Café", "Lettuce (head)", "Cherry tomatoes (lb)", "$147.50")) and "Vegetables" not in paper, paper)
    check("a name QuickBooks has already is said, and nothing can be made until it is settled", "already has an item" in said() and key.is_disabled() and len(listed()) == 1)
    cn.get_by_role("button", name="Use That Item").click(); page.wait_for_function("!document.querySelector('.np-cn-taken')"); ready()
    looks = lambda: int(re.search(r"(\d+) Names? To Look At", said()).group(1))
    before = looks(); cn.get_by_role("button", name="Onions (lb) reads right").click(); page.wait_for_function("document.querySelector('.np-cn-right[data-done]')"); ready()
    check("one press says a name reads right: it is kept, one fewer waits, and nothing is made", looks() == before - 1 and len(listed()) == 1, [before, said()[:300]])
    opened(); way_in.click(); page.wait_for_selector("button.np-cn-row"); ready(); check("and it is still so after the page is opened again", looks() == before - 1, said()[:300])
    cn.locator(".np-cn-paper").last.locator("button.np-cn-name", has_text="Cucumbers").click(); page.keyboard.press("Escape"); cn.locator("button.np-cn-row", has_text="Cucumbers (lb)").first.click()
    check("the line of the name in hand is lit on the new invoice, and today's stays quiet", page.evaluate("(() => { const lit = document.querySelector('.np-cn-ln[data-on=\"true\"]'); return !!lit && getComputedStyle(lit,'::after').backgroundColor !== 'rgba(0, 0, 0, 0)'; })()")
          and (WIDTH < 600 or page.evaluate("getComputedStyle(document.querySelector('.np-cn-paper[data-old=\"true\"]')).color !== getComputedStyle(document.querySelector('.np-cn-paper[data-old=\"false\"]')).color")))
    page.keyboard.press("Escape")
    cn.locator("button.np-cn-row", has_text="Snack").click(); box = cn.locator(".np-cn-typing input"); box.fill("Bush tomatoes")
    box.fill("Mini: cucumbers"); shot("3_typing")
    check("a colon is never taken", box.input_value() == "Mini cucumbers"); box.press("Enter"); page.wait_for_function("!document.querySelector('.np-cn-typing')"); ready()
    check("the name typed is kept, and no item was made by it", "Mini cucumbers (each)" in said() and len(listed()) == 1, said()[:900])
    n = int(re.search(r"Make (\d+) Items", key.inner_text()).group(1)); ask(room=3 + 12); key.click()
    dialog = page.locator(".np-cn-dialog"); shot("4_ask")
    check("the press asks first, and says whose account and tax the items take", "Same account and tax as Vegetables" in dialog.inner_text() and len(listed()) == 1, dialog.inner_text())
    dialog.get_by_role("button", name=f"Make {n} Items").click(); page.wait_for_selector(".np-cn-late"); ready(); shot("5_stopped"); fits("a run that stopped")
    check("when QuickBooks stops, the page says how many are made", f"12 of {n + 1} are made" in said() and len(listed()) == 12, [said()[:200], len(listed())])
    ask(room=None); state["lose"] = 1; key.click(); page.wait_for_function("document.querySelector('.np-cn-late') && /17 of/.test(document.querySelector('.np-cn-late').textContent)"); ready()
    check("items whose answer never reached the page are counted all the same", len(listed()) == 17 and f"Make The Other {n + 1 - 17}" in key.inner_text(), [said()[:200], len(listed())])
    state["lose"] = n + 1; key.click(); page.wait_for_selector('.np-cn[data-stage="settled"]'); ready()
    made = {i.get("Sku"): i for i in listed()}
    check("the next press makes the others, each once, with the planner's key and the general item's account", len(listed()) == n + 1 and any(i["Name"] == "Mini cucumbers (each)" for i in listed()) and
          made["lettuce_head|head"]["IncomeAccountRef"]["value"] == "80" and key.count() == 0, [len(listed()), n])
    shot("6_made"); fits("every name made"); ask(rename=["Mini cucumbers (each)", "Cukes"])
    back.click(); check("with every crop named, Invoices keeps a quiet way in", card.count() == 0 and way_in.count() == 1)
    way_in.click(); page.wait_for_selector(".np-cn-differs"); shot("7_changed"); fits("a name changed in QuickBooks")
    check("on the real books a name can't be written over from here", cn.get_by_role("button", name=re.compile("^Put back")).count() == 0)
    cn.get_by_role("button", name="Keep Cukes").click(); page.wait_for_function("!document.querySelector('.np-cn-differs')"); ready()
    check("one press keeps the name QuickBooks has, and writes nothing there", "Cukes" in said() and any(i["Name"] == "Cukes" for i in listed()) and len(listed()) == n + 1)
    ask(away="Cukes"); page.clock.fast_forward(400000); back.click(); page.wait_for_function("document.querySelector('.np-cn-in') && /1 New Crop/.test(document.querySelector('.np-cn-in').textContent)"); way_in.click(); ready()
    key.click()
    check("a crop with no item later is asked about first, though the last run lost an answer", dialog.count() == 1 and "Make 1 Item" in key.inner_text() and "No answer" not in said() and len(listed()) == n + 1, [key.inner_text(), said()[:200]])
    check("no page error", not errors, errors)
finish()
