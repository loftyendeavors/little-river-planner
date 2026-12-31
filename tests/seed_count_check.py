"""Count seed (js/seedcount.js, #1261), gone through as a grower does: on a phone by thumb alone, stopped halfway and gone on with after a
reload, and on a computer by the keyboard alone.

usage: python3 -I seed_count_check.py <app-dir> [<folder for pictures>]
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import seeds_on_phone

SHOTS = Path(sys.argv[2]) if len(sys.argv) > 2 else None
if SHOTS: SHOTS.mkdir(parents=True, exist_ok=True)
results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok: failed.append(name)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_address[1]}/index.html"

LIST = "(() => { const l = LRFSeedLib.countList(LRFApp.state.engine, LRFApp.inventoryNow(), { today: LRFApp.today(), year: LRFApp.planYear() }); return { counted: l.counted, rows: l.rows.map(r => ({ key: r.key, stock: r.stockKey, name: r.name, crop: r.crop.name, lot: r.lot && { q: r.lot.quantity, year: r.lot.year, size: r.packet.size, packs: r.packet.packs }, counted: r.counted, asksYear: r.asksYear, toSow: r.toSow, open: r.open })) }; })()"
# small: keys under 44 high; off: what runs off the page's side; fine: letters under 13 px
FRAME = """(() => { const p = document.getElementById('countPage'), seen = e => e.getClientRects().length > 0, box = e => e.getBoundingClientRect(), all = [...p.querySelectorAll('*')].filter(seen);
  const scrolls = e => { for (let x = e; x && x !== p; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX) && x.scrollWidth > x.clientWidth + 1) return true; return false; };
  return { small: [...p.querySelectorAll('button, input, select')].filter(seen).filter(e => box(e).height < 43.5 && !e.closest('.np-find')).map(e => e.outerHTML.slice(0, 90)),
    off: all.filter(e => (box(e).right > innerWidth + 1 || box(e).left < -1) && !scrolls(e)).map(e => e.outerHTML.slice(0, 90)).slice(0, 4),
    fine: all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).map(e => e.outerHTML.slice(0, 90)).slice(0, 4),
    side: document.documentElement.scrollWidth > innerWidth }; })()"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    def start(context):
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
        page.goto(URL)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate("Promise.race([LRFPanels.settled(), new Promise(r => setTimeout(r, 5000))])")
        page.wait_for_function("!LRFApp.stockBlock()")   # the seed stock is read after the plan, and no lot can be written before
        return page
    def shot(page, name):
        if SHOTS: page.screenshot(path=str(SHOTS / f"{name}.png"))
    def right(page, at):
        f = page.evaluate(FRAME)
        check(at + "keys are 44 high or more, letters 13 px or more, and nothing runs off the side", not any(f.values()), f)
    def open_count(page):
        seeds_on_phone(page); page.click('#sdPhone .np-key:text-is("Count seed")'); page.wait_for_selector("#countPage .np-row")
    cell = lambda key, name: f'[data-row="{key}"] [data-cell="{name}"]'

    # ── a phone, by thumb alone ──
    phone = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page = start(phone)
    # lots of the kinds the grower's own lots have: two packets in one, and one that knows its seeds and its weight
    page.evaluate("""() => LRFApp.editStock('lots for the check', (lib, ctx) => { const eng = LRFApp.state.engine, l = LRFSeedLib.countList(eng, lib, { today: LRFApp.today(), year: LRFApp.planYear() }), free = l.rows.filter(r => !r.lot);
      const add = (row, more) => { lib = LRFSeedLib.addLot(lib, { key: row.stockKey, unit: 'seeds', quantity: more.quantity, status: 'usable', year: 2026 }, ctx); Object.assign(lib.lots[lib.lots.length - 1], more); };
      add(free[0], { quantity: 100, packSize: 50, packs: 2 }); add(free[2], { quantity: 15000, packSize: 15000, packs: 1, purchaseWeightG: 56.7, packLabel: '2 Ounces' }); return lib; })""")
    rows = page.evaluate(LIST)["rows"]; total = len(rows)
    open_count(page)
    right(page, "phone, the list: ")
    shot(page, "phone-1-list")
    check("phone: it opens from Seed on every row, crops A to Z, none counted", page.locator("#countPage [data-row]").count() == total and f"0 of {total} counted" in page.locator("#countPage h1").inner_text())

    undated = next(r for r in rows if r["lot"] and not r["lot"]["year"] and r["lot"]["packs"] == 1)
    page.locator(f'[data-row="{undated["key"]}"]').scroll_into_view_if_needed()
    page.click(f'[data-row="{undated["key"]}"] [data-pics] [data-value="0.5"]')
    now = next(r for r in page.evaluate(LIST)["rows"] if r["key"] == undated["key"])
    strip = page.locator(f'[data-row="{undated["key"]}"] .np-pick')
    check("phone: the half packet saves half, rounded down, and the year is asked in the pictures' place", now["lot"]["q"] == undated["lot"]["size"] // 2 and now["asksYear"] and strip.count() == 1 and "Can’t tell" in strip.inner_text(), now)
    shot(page, "phone-3-year")
    strip.locator('[data-value="no"]').click()
    now = next(r for r in page.evaluate(LIST)["rows"] if r["key"] == undated["key"])
    check("phone: a year that can't be told stays blank, is not asked again, and the row folds", now["lot"]["year"] is None and now["counted"] and page.locator(f'[data-row="{undated["key"]}"][data-done]').count() == 1, now)
    page.click('#countPage [aria-label="Undo"]')
    check("phone: one press of Undo takes back the year alone", next(r for r in page.evaluate(LIST)["rows"] if r["key"] == undated["key"])["asksYear"])
    page.click(f'[data-row="{undated["key"]}"] [data-value="old"]')
    for c in "2019": page.click(f'.np-pad button:text-is("{c}")')
    page.click('#countPage [data-look="go"]')
    now = next(r for r in page.evaluate(LIST)["rows"] if r["key"] == undated["key"])
    check("phone: Older asks which year", now["lot"]["year"] == 2019 and now["counted"], now)

    two = next(r for r in rows if r["lot"] and r["lot"]["packs"] == 2); row = page.locator(f'[data-row="{two["key"]}"]')
    row.scroll_into_view_if_needed()
    check("phone: two packets in a lot: the pictures wait until the unopened ones are said, and an open one is never full", row.locator("[data-pics] button").count() == 4 and row.locator("[data-pics] button").first.is_disabled())
    row.locator('[aria-label="Unopened packets"] [data-value="1"]').click()
    shot(page, "phone-4-two")
    row.locator('[data-pics] [data-value="0.5"]').click()
    check("phone: one unopened and one half full of 50 is 75, in the one lot", next(r for r in page.evaluate(LIST)["rows"] if r["key"] == two["key"])["lot"]["q"] == 75)
    shot(page, "phone-2-enough")

    row.locator(".np-row-head").click(); row.locator('[aria-label="Unopened packets"] [data-value="2"]').click(); row.locator(".np-row-head").click()
    check("phone: with both unopened there is no open one to press", all(b.is_disabled() for b in row.locator("[data-pics] button").all()) and next(r for r in page.evaluate(LIST)["rows"] if r["key"] == two["key"])["lot"]["q"] == 100)
    row.locator(".np-row-head").click()

    heavy = next(r for r in rows if r["lot"] and r["lot"]["size"] == 15000); row = page.locator(f'[data-row="{heavy["key"]}"]')
    row.scroll_into_view_if_needed(); row.locator(".np-box").click()
    page.click('#countPage .np-seg button:text-is("Weight")')
    for c in "18": page.click(f'.np-pad button:text-is("{c}")')
    said = page.locator(".np-pad-said").inner_text()
    right(page, "phone, the number pad: "); shot(page, "phone-6-weigh")
    page.click('#countPage [data-look="go"]')
    check("phone: 18 g counts as seeds by the packet's own weight, and says about", "About 4,761 seeds" in said and next(r for r in page.evaluate(LIST)["rows"] if r["key"] == heavy["key"])["lot"]["q"] == 4761, said)

    bare = [r for r in page.evaluate(LIST)["rows"] if not r["lot"]]
    page.click('#countPage .np-chips button:has-text("Nothing entered")')
    a, b = bare[0], bare[1]
    page.click(f'[data-row="{a["key"]}"] .np-key:text-is("None")')
    row = page.locator(f'[data-row="{b["key"]}"]'); row.locator('.np-key:text-is("I have a packet")').click()
    row.locator('[aria-label="A full packet"] [data-value="1000"]').click(); shot(page, "phone-5-nothing")
    right(page, "phone, nothing entered: ")
    row.locator('[data-pics] [data-value="0.5"]').click()
    after = page.evaluate(LIST)["rows"]; made = [r for r in after if r["stock"] == b["stock"]]
    check("phone: None is remembered, and a packet of 1,000 half full is a new lot of 500 that asks its year", next(r for r in after if r["key"] == a["key"])["counted"] and len(made) == 1 and made[0]["lot"]["q"] == 500 and made[0]["lot"]["year"] is None and made[0]["asksYear"], made)
    page.click(f'[data-row="{made[0]["key"]}"] .np-pick button >> nth=1')

    # the packet a pad stands for is taken back while the pad is open
    c = [r for r in page.evaluate(LIST)["rows"] if not r["lot"] and not r["counted"]][0]; row = page.locator(f'[data-row="{c["key"]}"]')
    row.locator('.np-key:text-is("I have a packet")').click(); row.locator('[aria-label="A full packet"] [data-value="100"]').click(); row.locator('[data-pics] [data-value="1"]').click()
    one = next(r for r in page.evaluate(LIST)["rows"] if r["stock"] == c["stock"]); page.click(f'[data-row="{one["key"]}"] .np-box'); page.click('#countPage [aria-label="Undo"]')
    check("phone: Undo on the pad of a packet just added goes back to the list", page.locator("#countPage").get_attribute("data-page") == "list" and page.locator("#countPage [data-row]").count() > 1)

    # another packet of one the grower has, and one the planner has never heard of
    page.click('#countPage [data-hook="count-find"]'); page.fill('#countPage input[type="search"]', b["name"].lower())
    check("phone: Find brings up the packet by its name", b["name"] in page.locator("#countPage .np-count-list").inner_text())
    shot(page, "phone-7-find"); right(page, "phone, Find: ")
    page.locator("#countPage .np-row-head").first.click(); page.locator("#countPage .np-box").first.click(); page.click('#countPage [aria-label="Back to the list"]')
    check("phone: the pad opened from Find goes back to Find, with what he typed", page.locator("#countPage").get_attribute("data-page") == "find" and page.input_value('#countPage input[type="search"]') == b["name"].lower())
    page.click('#countPage .np-key:text-is("Another packet")')
    page.click('#countPage [aria-label="A full packet"] [data-value="250"]'); page.click('#countPage [data-pics] [data-value="1"]')
    twins = [r for r in page.evaluate(LIST)["rows"] if r["stock"] == b["stock"]]
    check("phone: another packet of it is a second lot, beside the first", sorted(r["lot"]["q"] for r in twins) == [250, 500], twins)
    page.click('#countPage .np-key:text-is("Add one")'); page.click('#countPage .np-key:text-is("Not on the list")')
    page.fill('#countPage [data-cell="name"]', "Harbr"); page.select_option('#countPage [data-cell="crop"]', index=1)
    page.click('#countPage [aria-label="A full packet"] [data-value="100"]'); page.fill('#countPage [data-cell="name"]', "Harbor Test"); shot(page, "phone-7b-new"); page.click('#countPage [data-pics] [data-value="0.25"]')
    check("phone: one that isn't in the library is added with its packet", page.evaluate("LRFApp.state.plan.varieties.some(v => v.name === 'Harbor Test')") and any(r["name"] == "Harbor Test" and r["lot"]["q"] == 25 for r in page.evaluate(LIST)["rows"]))

    # stopped halfway, and gone on with
    halfway = page.evaluate(LIST)["counted"]
    page.click('#countPage [aria-label="Close"]'); page.wait_for_timeout(1200)
    page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(400)
    open_count(page)
    check("phone: after a reload every counted row is still counted", halfway >= 5 and page.evaluate(LIST)["counted"] == halfway and str(halfway) in page.locator("#countPage h1").inner_text(), halfway)
    for _ in range(400):
        if page.locator("#countPage").get_attribute("data-page") == "end": break
        open_row = page.locator("#countPage [data-row]:not([data-done])").first
        if open_row.locator('.np-key:text-is("None")').count(): open_row.locator('.np-key:text-is("None")').tap()
        elif open_row.locator('.np-pick[aria-label="Year on the packet"]').count(): open_row.locator('.np-pick button').nth(1).tap()
        else: open_row.locator('[data-pics] button:not([disabled])').first.tap()
    end = page.locator("#countPage").inner_text(); left = page.evaluate(LIST); shot(page, "phone-8-end")
    check("phone: the whole list is done by thumb alone, and then it says what is short now and before", left["counted"] == len(left["rows"]) and "short" in end and "Before the count it was" in end, end[:200])
    right(page, "phone, the end: ")
    page.click('#countPage .np-key:text-is("Open the order sheet")')
    page.wait_for_selector('#sdPhone [data-hook="order-pack"]')
    check("phone: it opens what to order, and the count is out of the way", not page.locator("#countPage").is_visible())
    page.click('#sdPhone .np-tabs button >> nth=0'); page.click('#sdPhone .np-key:text-is("Count seed")'); page.click('#countPage .np-key:text-is("Start a new count")')
    check("phone: a new count begins at zero", page.evaluate(LIST)["counted"] == 0 and "0 of" in page.locator("#countPage h1").inner_text())
    phone.close()

    # ── a computer, by the keyboard alone ──
    def keys(page, *some):
        """Words are typed, names of keys pressed; then a moment, as between a hand's keys."""
        for k in some: (page.keyboard.press if k in ("Tab", "Enter", "Escape", "Control+a") else page.keyboard.type)(k)
        page.wait_for_timeout(20)
    for width in (1280, 3440):
        at = f"{width} wide: "
        page = start(browser.new_context(viewport={"width": width, "height": 900}))
        page.evaluate("LRFApp.setView('seeds')"); page.wait_for_timeout(300); page.focus("#sdCount"); page.keyboard.press("Enter"); page.wait_for_selector("#countPage .np-table")
        rows = page.evaluate(LIST)["rows"]
        right(page, at); shot(page, f"laptop-{width}")
        check(at + "it opens under the bar, with the keyboard in the first row", page.evaluate("[document.activeElement.closest('[data-row]').dataset.row, document.getElementById('countPage').getBoundingClientRect().top >= document.querySelector('header.np-bar').getBoundingClientRect().bottom]") == [rows[0]["key"], True])
        if width > 1280: page.context.close(); continue
        i = next(k for k, r in enumerate(rows) if r["lot"] and not r["lot"]["year"] and k + 1 < len(rows)); r = rows[i]
        page.focus(cell(r["key"], "left")); keys(page, "1/2", "Tab")
        got = next(x for x in page.evaluate(LIST)["rows"] if x["key"] == r["key"])
        check(at + "1/2 saves half and lights its picture, and Tab goes across to the year", got["lot"]["q"] == r["lot"]["size"] // 2 and page.locator(f'[data-row="{r["key"]}"] [data-value="0.5"][aria-pressed="true"]').count() == 1 and page.evaluate("document.activeElement.dataset.cell") == "year", got)
        keys(page, "2025", "Enter")
        check(at + "a year typed and Enter goes to the next row", next(x for x in page.evaluate(LIST)["rows"] if x["key"] == r["key"])["counted"] and page.evaluate("document.activeElement.closest('[data-row]').dataset.row") == rows[i + 1]["key"])
        u = next(x for x in page.evaluate(LIST)["rows"] if x["lot"] and not x["lot"]["year"] and not x["asksYear"] and not x["counted"])
        page.focus(cell(u["key"], "year")); keys(page, "2025", "Enter")
        check(at + "a year typed before what is left counts nothing", (lambda x: x["lot"]["year"] == 2025 and not x["counted"])(next(x for x in page.evaluate(LIST)["rows"] if x["key"] == u["key"])))
        n = next(x for x in rows if not x["lot"])
        page.focus(cell(n["key"], "size")); keys(page, "200", "Enter"); keys(page, "half", "Enter")
        wrong = page.locator(f'[data-row="{n["key"]}"] [role="alert"]').count()
        keys(page, "Control+a", "1/2", "Enter")
        lots = [x for x in page.evaluate(LIST)["rows"] if x["stock"] == n["stock"]]
        check(at + "nothing entered: the size of the packet, then how much is left; what can't be read is said and nothing is saved", wrong == 1 and [x["lot"]["q"] for x in lots] == [100], [wrong, lots])
        shot(page, "laptop-typed")
        # a lot entered at 0 and set to 300 later: nothing says what its packet holds, so no picture may answer for it
        z = next(x for x in rows if not x["lot"] and x["stock"] != n["stock"])
        page.evaluate("""k => { const L = LRFSeedLib, had = new Set(LRFApp.inventoryNow().lots.map(l => l.id)); LRFApp.editStock('a lot', (i, c) => L.addLot(i, { key: k, unit: 'seeds', quantity: 0, year: 2025 }, c), 'x');
          const id = LRFApp.inventoryNow().lots.find(l => !had.has(l.id)).id; LRFApp.editStock('a lot', (i, c) => L.updateLot(i, id, { quantity: 300 }, 'count', c, 'On hand'), 'x'); }""", z["stock"])
        page.wait_for_timeout(300); now = lambda: next(x for x in page.evaluate(LIST)["rows"] if x["stock"] == z["stock"]); z = now()
        for picture in ("0.5", "1"): page.locator(f'[data-row="{z["key"]}"] [data-value="{picture}"]').click()
        pressed, said = now(), page.locator(f'[data-row="{z["key"]}"] [role="alert"]').count()
        page.focus(cell(z["key"], "left")); keys(page, "150", "Enter")
        check(at + "a lot whose packet size isn't known: a picture saves nothing and says to type it, and the typed figure is taken", z["lot"]["size"] == 0 and pressed["lot"]["q"] == 300 and not pressed["counted"] and said == 1 and now()["lot"]["q"] == 150 and now()["counted"], [z, pressed, said, now()])
        for _ in range(900):
            if page.locator("#countPage").get_attribute("data-page") == "end": break
            where = page.evaluate("(() => { const e = document.activeElement, r = e.closest && e.closest('[data-row]'); return r ? [e.dataset.cell || '', !!r.dataset.done, !!r.querySelector('[data-asks]')] : null; })()")
            if not where: keys(page, "Tab"); continue
            if where[1]: keys(page, "Enter"); continue
            if where[0] == "size": keys(page, "0", "Enter")
            elif where[0] == "left" and not where[2]: keys(page, "1/2", "Tab")
            elif where[0] == "left": keys(page, "Tab")
            elif where[0] == "year": keys(page, *(["?"] if where[2] else []), "Enter")
            else: keys(page, "Tab")
        left = page.evaluate(LIST); stands = page.evaluate("document.activeElement.outerHTML.slice(0, 160)")
        check(at + "the whole list is done by the keyboard alone", left["counted"] == len(left["rows"]) and page.locator("#countPage").get_attribute("data-page") == "end", [left["counted"], len(left["rows"]), stands, [r for r in left["rows"] if not r["counted"]][:2]])
        shot(page, "laptop-end")
        page.keyboard.press("Escape")
        check(at + "Escape closes it, the page behind answers again, and Seeds has the figures", page.locator("#countPage").is_hidden() and not page.evaluate("document.querySelector('.work').inert") and page.evaluate("document.activeElement.id") == "sdCount")
        page.context.close()
    browser.close()
check("no error was written", not errors, errors[:5])
print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12]}, default=str))
sys.stdout.flush(); os._exit(1 if failed else 0)
