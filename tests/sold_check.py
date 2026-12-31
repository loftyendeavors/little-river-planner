"""Sold on the Forecast (js/soldpage.js, js/soldlast.js, js/salesfile.js), in a real browser on the made-up farm, on January 4, 2027.
A file of 2026's invoices is made from the plan itself, so each crop's place is known. Buyers are made up.
  first crop    a quarter of what is planned was sold, by two kitchens
  second        three times what is planned was sold
  third         a quarter as well, and the file says to leave it out
  every other   not sold
  and one line of $123 that is no crop
The rules under test: the file is asked about before anything is saved; the same file twice adds nothing; one Undo takes it all out; the plantings,
crops and settings are as they were; a crop left out leaves the sums, and one Undo brings it back; the kitchens' list opens on the crops named.
usage: python3 -I sold_check.py <app-dir> [folder for stills]
"""
import functools
import http.server
import json
import os
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
stills = sys.argv[2] if len(sys.argv) > 2 else None
failed, count, wrong = [], 0, []


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {json.dumps(detail, default=str)[:900]}", file=sys.stderr)


MADE = """() => {
  const eng = LRFApp.state.engine, m = LRFHarvestView.model('commercial'), sums = new Map();
  for (const r of m.rows) sums.set(r.cropId, (sums.get(r.cropId) || 0) + (r.worth || 0));
  const [first, second, third] = [...sums].filter(x => x[1] > 1500).sort((a, b) => b[1] - a[1]), name = id => eng.crop(id).name, unit = id => eng.unitOf(eng.crop(id)), round = n => Math.round(n);
  const line = (id, words, dollars) => ({ Id: String(id), LineNum: id, DetailType: 'SalesItemLineDetail', Description: words, SalesItemLineDetail: { ItemRef: { value: '1', name: 'Produce' }, Qty: 1, UnitPrice: dollars } });
  const invoice = (id, date, who, lines) => ({ Id: String(id), DocNumber: String(1000 + id), TxnDate: date, CustomerRef: { value: who }, Line: lines }), sold = { first: round(first[1] / 4), second: round(second[1] * 3), third: round(third[1] / 4) }, most = round(sold.first * 0.75);
  const file = { kind: 'lrf-sales', v: 1, year: 2026, invoices: [invoice(1, '2026-07-10', '7', [line(1, 'First', most), line(2, 'Second', sold.second)]), invoice(2, '2026-08-14', '8', [line(1, 'First', sold.first - most), line(2, 'Third', sold.third), line(3, 'A mixed box', 123)])],
    saleItems: [['First', first], ['Second', second], ['Third', third]].map(([words, [id]]) => ({ id: 'was-' + words, name: 'Produce', description: words, product: id + '|' + unit(id) })), buyers: [{ id: '7', name: 'Customer A' }, { id: '8', name: 'Customer B' }], apart: [third[0]] };
  return { file: JSON.stringify(file), first: first[0], second: second[0], third: third[0], sold, plan: { first: first[1], second: second[1], third: third[1] }, all: [...sums.values()].reduce((a, b) => a + b, 0), names: [first, second, third].map(x => LRFUI.cropName(name(x[0]))) };
}"""
# all but the four records of sales, and the week's forecast, which the planner writes down by itself before the first change (js/forecastlog.js)
REST = "(() => { const { lrfNext, ...plan } = LRFApp.state.plan, { sales, saleItems, saleBuyers, saleApart, waterFeed, ...own } = lrfNext, { forecasts, ...feed } = waterFeed || {}; return JSON.stringify([plan, own, feed]); })()"
SALES = "(({ sales = [], saleItems = [], saleBuyers = {}, saleApart = {} }) => JSON.stringify([sales, saleItems, saleBuyers, saleApart]))(LRFApp.state.plan.lrfNext)"
ROWS = "Object.fromEntries([...document.querySelectorAll('.np-sl-list h3')].map(h => [h.textContent, [...h.nextElementSibling.querySelectorAll('[data-hook=\"sl-crop\"]')].map(b => b.dataset.key)]))"
SUMS = "[...document.querySelectorAll('.np-sl-sums b')].map(b => +b.textContent.replace(/[$,]/g, ''))"


def opened(browser, width, height, **more):
    context = browser.new_context(viewport={"width": width, "height": height}, timezone_id="America/New_York", **more)
    page = context.new_page()
    page.set_default_timeout(20000)
    page.on("pageerror", lambda e: wrong.append(str(e)))
    page.clock.install(time="2027-01-04T08:00:00-05:00")
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    page.evaluate("LRFSowView.openPage('harvest')")
    page.locator('.np-seg[aria-label="What to show"] button', has_text="Sold").click()
    return page


def choose(page, hook, path):
    with page.expect_file_chooser() as asked:
        page.locator(f'[data-hook="{hook}"]').click()
    asked.value.set_files(path)


def still(page, name):
    if stills:
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(stills, name + ".png"))


def bring(page, folder):
    """The file made from this page's own plan, asked about and brought in."""
    made = page.evaluate(MADE)
    path = os.path.join(folder, "sales.json")
    with open(path, "w", encoding="utf-8") as out:
        out.write(made["file"])
    choose(page, "sl-bring", path)
    page.locator("dialog[open]").wait_for()
    return made, path


def near(a, b):
    return abs(a - b) <= 1


with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    try:
        for name, size in (("laptop", (1280, 800)), ("wide", (1707, 842))):
            page = opened(browser, *size, device_scale_factor=2 if stills else 1)
            check(f"{name}: before any sale, the page says what it is for", page.locator('[data-hook="sl-early"]').count() == 1)
            still(page, name + "-early")
            rest, none = page.evaluate(REST), page.evaluate(SALES)
            made, path = bring(page, folder)
            total = sum(made["sold"].values()) + 123
            asks = page.locator("dialog[open]").inner_text()
            check(f"{name}: it asks first, with the sum and the invoices, and has saved nothing", all(w in asks for w in (f"${total:,}", "2 invoices")) and page.evaluate(SALES) == none, asks)
            still(page, name + "-asks")
            page.locator("dialog[open] button", has_text="Cancel").click()
            check(f"{name}: Cancel saves nothing", page.evaluate(SALES) == none and page.locator('[data-hook="sl-early"]').count() == 1)
            choose(page, "sl-bring", path)
            page.locator("dialog[open] .btn.primary").click()
            page.locator('[data-hook="sold"]').wait_for()
            rows, sums = page.evaluate(ROWS), page.evaluate(SUMS)
            check(f"{name}: the first crop has more to sell, the second less than sold, the third is not compared", rows.get("More than you sold") == [made["first"]] and rows.get("Less than you sold") == [made["second"]] and rows.get("Not compared") == [made["third"]], rows)
            check(f"{name}: the sums leave the third crop out, and nothing is said of what has sold so far", len(sums) == 2 and near(sums[0], made["sold"]["first"] + made["sold"]["second"]) and near(sums[1], made["all"] - made["plan"]["third"]), [sums, made["sold"], made["plan"], made["all"]])
            check(f"{name}: $123 that is no crop is said", "$123" in page.locator(".np-sl-list").inner_text())
            check(f"{name}: no planting, crop or setting is changed", page.evaluate(REST) == rest)
            saved = page.evaluate(SALES)
            still(page, name + "-in")
            page.locator("#hvMoreKey").click()
            choose(page, "fc-bring", path)
            page.get_by_text("Nothing was added").wait_for()
            check(f"{name}: the same file again adds nothing and asks nothing", page.evaluate(SALES) == saved and page.locator("dialog[open]").count() == 0)
            who = page.locator(".np-sl-who").inner_text()
            check(f"{name}: it opens on the first crop, with who bought it, the most first", page.locator('[data-hook="sl-crop"][aria-current="true"]').get_attribute("data-key") == made["first"] and 0 < who.find("Customer A") < who.find("Customer B"), who)
            july = page.locator('[data-hook="sl-month"][data-month="6"]')
            july.click()
            check(f"{name}: a month pressed says what sold in it last year", july.get_attribute("aria-pressed") == "true" and "July" in page.locator(".np-sl-pin").inner_text() and f"${round(made['sold']['first'] * 0.75):,} last year" in july.get_attribute("aria-label"), july.get_attribute("aria-label"))
            page.locator(f'[data-hook="sl-crop"][data-key="{made["second"]}"]').click()
            check(f"{name}: another crop pressed opens beside the list", made["names"][1] in page.locator('[data-hook="sl-one"] h2').inner_text() and page.locator('[data-hook="sl-one"]').count() == 1)
            page.set_viewport_size({"width": size[0] - 40, "height": size[1]})
            page.wait_for_timeout(300)
            page.set_viewport_size({"width": size[0], "height": size[1]})
            page.locator(f'[data-hook="sl-crop"][data-key="{made["first"]}"]').click()
            fit = page.evaluate("[...document.querySelectorAll('.np-sl > section')].map(s => [s.scrollWidth - s.clientWidth, document.documentElement.scrollHeight - innerHeight])")
            check(f"{name}: nothing is wider than its card, and the page does not scroll", all(a <= 0 and b <= 0 for a, b in fit), fit)
            page.locator('[data-hook="sl-leave"]').click()
            check(f"{name}: a crop left out leaves the sums", rows != page.evaluate(ROWS) and near(page.evaluate(SUMS)[0], made["sold"]["second"]) and made["first"] in page.evaluate(ROWS)["Not compared"], page.evaluate(ROWS))
            check(f"{name}: and it is still the crop on screen", page.locator('[data-hook="sl-crop"][aria-current="true"]').get_attribute("data-key") == made["first"] and "not compared" in page.locator('[data-hook="sl-one"] h2').inner_text())
            still(page, name + "-left-out")
            page.evaluate("LRFApp.undo()")
            check(f"{name}: and one Undo brings it back", page.evaluate(ROWS) == rows and page.evaluate(SALES) == saved)
            page.locator('[data-hook="sl-send"]').click()
            sheet = page.locator("#hvSheet").inner_text()
            check(f"{name}: the list for the kitchens opens on the crop named, and on no other", made["names"][0].lower() in sheet.lower() and made["names"][1].lower() not in sheet.lower(), sheet)
            still(page, name + "-list")
            page.locator("#hvShare button", has_text="Close").click()
            page.evaluate("LRFApp.undo()")
            page.locator('[data-hook="sl-early"]').wait_for()
            check(f"{name}: one Undo takes the whole file out", page.evaluate("LRFApp.state.plan.lrfNext.sales.length") == 0 and page.evaluate(REST) == rest)
            with open(path, "w", encoding="utf-8") as out:
                out.write('{"kind":"something else"}')
            choose(page, "sl-bring", path)
            page.get_by_text("This file holds no sales").wait_for()
            check(f"{name}: another file is refused in words, and nothing is saved", page.locator("dialog[open]").count() == 0 and page.evaluate("LRFApp.state.plan.lrfNext.sales.length") == 0)
            with open(path, "w", encoding="utf-8") as out:
                out.write(made["file"].replace("2026", "2025"))
            choose(page, "sl-bring", path)
            page.get_by_text("This file holds the sales of 2025").wait_for()
            check(f"{name}: so is a file of another year than the one before this plan's", page.locator("dialog[open]").count() == 0 and page.evaluate("LRFApp.state.plan.lrfNext.sales.length") == 0)
            page.context.close()

        for width in (393, 360):
            page = opened(browser, width, 852, device_scale_factor=2 if stills else 1, has_touch=True, is_mobile=True)
            still(page, f"phone-{width}-early")
            made, path = bring(page, folder)
            still(page, f"phone-{width}-asks")
            page.locator("dialog[open] .btn.primary").click()
            page.locator('[data-hook="sold"]').wait_for()
            check(f"{width} wide: the crops stand alone", page.locator('[data-hook="sl-one"]').count() == 0 and page.locator('[data-hook="sl-crop"]').count() > 3)
            still(page, f"phone-{width}-list")
            page.locator(f'[data-hook="sl-crop"][data-key="{made["first"]}"]').click()
            wide = page.evaluate("document.documentElement.scrollWidth - innerWidth")
            low = page.evaluate("[...document.querySelectorAll('[data-hook=\"sl-month\"], [data-hook=\"sl-leave\"]')].map(b => b.getBoundingClientRect()).filter(r => r.height < 48).length")
            check(f"{width} wide: a press opens one crop, no wider than the screen, its months big enough to press", page.locator('[data-hook="sl-one"]').count() == 1 and page.locator('[data-hook="sl-crop"]').count() == 0 and wide <= 0 and low == 0, [wide, low])
            pin = page.evaluate("(() => { const p = document.querySelector('.np-sl-pin').getBoundingClientRect(), c = document.querySelector('[data-hook=\"sl-one\"]').getBoundingClientRect(); return [p.left - c.left, c.right - p.right]; })()")
            check(f"{width} wide: what the month says stays on the card", min(pin) >= 0, pin)
            still(page, f"phone-{width}-crop")
            page.get_by_role("button", name="Back", exact=True).click()
            check(f"{width} wide: and back to them all", page.locator('[data-hook="sl-crop"]').count() > 3)
            page.context.close()
        check("no error on any page", not wrong, wrong)
    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
