"""A new farm's crops, its first plan and its first job, in a real browser on a computer and on a phone.
A grower with a field of 8 beds and a tunnel of 4 presses crops, is shown the whole season on their own beds, and plants it with one yes,
which one Undo takes back. No variety is asked. Until the yes nothing is in the plan. The days themselves are firstplan_test.cjs's.
The photo store is stood in for; the farm is made up.
usage: python3 -I firstplan_check.py <app-dir> <shots-dir>     env: WIDTHS=1707,1280,390,320
"""
import functools, http.server, json, os, sys, threading, traceback
from pathlib import Path

from playwright.sync_api import sync_playwright

app, shots = sys.argv[1], Path(sys.argv[2])
shots.mkdir(parents=True, exist_ok=True)
WIDTHS = [int(w) for w in os.environ.get("WIDTHS", "1707,390").split(",")]
HIGH = {1707: 842, 1280: 800, 3440: 1340, 390: 844, 320: 568}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=app))
threading.Thread(target=server.serve_forever, daemon=True).start()
ORIGIN = f"http://127.0.0.1:{server.server_address[1]}"
passed, failed, errors, early = [], [], [], {}
# the page's clock: Feb 1, 2027, or the day a part names
CLOCK = "(() => { const R = Date, off = new R(2027, %d, %d, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
SQUARE = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="43"><rect width="64" height="43" fill="#6b7f58"/></svg>'
STORE = {"photos": {"kale": {"640": [640, 425]}, "carrot": {"640": [640, 425]}}}
FIVE = ["tomato", "basil", "lettuce_head", "carrot", "kale"]
hook = lambda name: f'[data-hook="{name}"]'
PLAN = """() => { const A = LRFApp, E = LRFEngine, eng = A.state.engine, p = A.state.plan; return { step: document.body.dataset.setup || '', undo: A.state.undo.length, varieties: p.varieties.length, crops: p.crops.length,
  plantings: p.plantings.map(x => [x.cropId, eng.gardenOf(eng.bedOf(x.bedId)).name, x.date]).sort((a, b) => a.join() < b.join() ? -1 : 1), named: p.plantings.filter(x => x.varietyId || x.variety).length }; }"""
FITS = """() => { const el = document.querySelector('#farmSetup'), phone = document.body.classList.contains('phone'), out = [];
  for (const b of el.querySelectorAll('.np-key, .np-setup-box')) { const r = b.getBoundingClientRect(); if (!r.width || !b.checkVisibility({ visibilityProperty: true })) continue;
    if (r.left < -0.5 || r.right > innerWidth + 0.5) out.push(['wide', b.textContent, Math.round(r.right)]); if (phone && r.height < 47.5) out.push(['low', b.textContent, r.height]); }
  const go = [...el.querySelectorAll('.np-key[data-look="go"]')].filter(b => b.checkVisibility()); if (go.length !== 1) out.push(['green keys', go.length]);
  else { const r = go[0].getBoundingClientRect(); if (r.bottom > innerHeight + 0.5 || r.top < 0) out.push(['the green key is off the page', Math.round(r.bottom)]); }
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways'); return out; }"""


def check(label, ok, detail=None):
    (passed if ok else failed).append(label)
    if not ok and detail is not None:
        print("   ", label, "::", str(detail)[:900], file=sys.stderr)


def new_farm(browser, width, day=(1, 1)):
    """A farm set up as far as its two gardens, by its own functions: the pages before have their own check."""
    phone = width < 700
    ctx = browser.new_context(viewport={"width": width, "height": HIGH[width]}, has_touch=phone, is_mobile=phone, locale="en-US", timezone_id="America/New_York", service_workers="block")
    ctx.add_init_script(CLOCK % day)
    ctx.route("**/data/**", lambda r: r.abort())   # no plan comes with the page
    ctx.route("**/MapServer/**", lambda r: r.abort())
    ctx.route("**/ImageServer/**", lambda r: r.abort())
    ctx.route("**/photos/**", lambda r: r.fulfill(json=STORE) if "index.json" in r.request.url else r.fulfill(body=SQUARE, content_type="image/svg+xml"))
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"{width}: {(e.stack or str(e))[:700]}"))
    page.set_default_timeout(12000)
    page.goto(f"{ORIGIN}/index.html")
    page.wait_for_function("window.LRFApp?.state.ready")
    page.evaluate("o => LRFThumbs.setStoreOrigin(o)", ORIGIN)
    open_early = "() => [...document.querySelectorAll('.np-setup-bar li button:not([aria-current])')].filter(b => !b.disabled).map(b => b.textContent)"
    early[width] = page.evaluate(open_early)
    page.click(hook("setup-without"))
    for name, value in {"setup-farm": "Hollow Oak Farm", "setup-last": "2027-05-12", "setup-first": "2027-10-04"}.items():
        page.fill(hook(name), value)
    page.evaluate("() => document.activeElement.blur()")
    page.wait_for_function("() => !document.querySelector('[data-hook=\"setup-yes\"]').disabled")
    early[width] += page.evaluate(open_early)
    page.click(hook("setup-yes"))
    for kind, beds in (("Field", 8), ("Tunnel", 4)):
        if kind == "Tunnel":
            page.click(hook("setup-another"))
            page.wait_for_selector("#gmKeep")
            page.wait_for_timeout(300)
            page.click(f'#gmKind button:has-text("{kind}")')
        page.wait_for_selector("#gmKeep")
        page.fill("#gmBeds", str(beds))
        page.press("#gmBeds", "Tab")
        page.click("#gmKeep")
        if phone and kind == "Tunnel":
            page.click(hook("maker-go"))
        page.wait_for_function("() => document.body.dataset.setup === 'gardens'")
    page.click(hook("setup-crops"))
    return ctx, page


def shot(page, name):
    page.wait_for_timeout(300)
    page.screenshot(path=str(shots / f"{name}.png"))


def press(page, crops):
    for crop in crops:
        page.click(f'.np-first-groups .np-first-tile[data-crop="{crop}"]')


sums = lambda page: page.locator(hook("setup-sum")).text_content()
rows = lambda page: page.evaluate("() => [...document.querySelectorAll('[data-hook=\"setup-row\"]')].map(r => [r.querySelector('button b:not(.np-first-pic b)').textContent, r.querySelector('em, output').textContent])")


def walk(browser, width):
    phone, at = width < 700, f"at {width}"
    ctx, page = new_farm(browser, width)
    page.wait_for_selector(hook("setup-plan"))
    check(f"{at}: before there is a farm no later step can be pressed", early[width] == [], early)
    check(f"{at}: with no crop chosen there is nothing to plan", page.locator(hook("setup-plan")).is_disabled())
    page.wait_for_function("() => document.querySelectorAll('.np-first-tile img').length >= 2")
    seen = page.evaluate("() => [...document.querySelectorAll('.np-first-groups section')].map(s => s.querySelectorAll('.np-first-tile').length)")
    check(f"{at}: six groups of crops to press", len(seen) == 6 and min(seen) >= 8, seen)
    press(page, FIVE)
    check(f"{at}: five crops pressed: Plan these 5", page.locator(hook("setup-plan")).text_content() == "Plan these 5" and page.locator('.np-first-groups [aria-pressed="true"]').count() == 5)
    # one that can't be in a first plan is found, and says why
    page.fill(hook("setup-find-crop"), "raspb")
    got = page.evaluate("() => [document.querySelector('.np-first-found').textContent, document.querySelectorAll('.np-first-found button').length]")
    check(f"{at}: raspberries are found with the reason they wait, and can't be pressed", "Raspberries" in got[0] and "for years" in got[0] and got[1] == 0, got)
    # a list pasted does the same as pressing
    page.fill(hook("setup-find-crop"), "")
    page.evaluate("""() => { const t = new DataTransfer(); t.setData('text', 'beets\\ngravel'); document.querySelector('[data-hook="setup-find-crop"]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: t, bubbles: true, cancelable: true })); }""")
    got = [page.locator(hook("setup-plan")).text_content(), page.locator(hook("setup-said")).text_content()]
    check(f"{at}: a pasted list chooses its crops and says what it didn't find", got[0] == "Plan these 6" and "Beets" in got[1] and "gravel" in got[1], got)
    press(page, ["beet"])
    check(f"{at}: every key of the crops page is on it", page.evaluate(FITS) == [], page.evaluate(FITS))
    shot(page, f"{width}-1-crops")

    page.click(hook("setup-plan"))
    page.wait_for_selector(hook("setup-row"))
    check(f"{at}: five crops on two beds each, two left open, and nothing in the plan yet", rows(page) == [[n, "2 beds"] for n in ("Tomatoes", "Basil", "Head lettuce", "Carrots", "Kale")] and "10 beds" in sums(page) and "2 beds stay open" in sums(page) and page.evaluate(PLAN)["plantings"] == [], [rows(page), sums(page)])
    check(f"{at}: every key of the first plan is on it", page.evaluate(FITS) == [], page.evaluate(FITS))
    shot(page, f"{width}-2-plan")
    carrots = page.locator(hook("setup-row")).nth(3)
    carrots.locator("button").first.click()
    more = page.locator('.np-first-row[data-on] .np-step button').last
    more.click()
    more = page.locator('.np-first-row[data-on] .np-step button').last
    more.click()
    got = [rows(page)[3], page.locator('.np-first-row[data-on] .np-step button').last.is_disabled(), sums(page)]
    check(f"{at}: the two open beds go to carrots, and then there is no more to give", got[0][1] == "4" and got[1] and "12 beds" in got[2] and "open" not in got[2], got)
    page.locator('.np-first-row[data-on] .np-step button').first.click()
    page.locator('.np-first-row[data-on] .np-step button').first.click()
    shot(page, f"{width}-3-row")
    offer = page.locator(hook("setup-offer"))
    check(f"{at}: Scout offers one second sowing where the lettuce is over", offer.count() == 1 and "lettuce" in offer.text_content() and "Carrots" in offer.text_content(), offer.count())
    page.click(hook("setup-again"))
    page.click(hook("setup-plant"))
    page.wait_for_function("() => document.body.dataset.setup === 'job'")
    plan = page.evaluate(PLAN)
    field, tunnel = [x for x in plan["plantings"] if x[1] == "Field 1"], [x for x in plan["plantings"] if x[1] == "Tunnel 1"]
    check(f"{at}: one yes plants it: tomatoes and basil in the tunnel on Apr 21, lettuce, carrots and kale in the field on Apr 26, and the second carrots later",
          tunnel == [["basil", "Tunnel 1", "2027-04-21"]] * 2 + [["tomato", "Tunnel 1", "2027-04-21"]] * 2 and [x for x in field if x[2] == "2027-04-26"] == [["carrot", "Field 1", "2027-04-26"]] * 2 + [["kale", "Field 1", "2027-04-26"]] * 2 + [["lettuce_head", "Field 1", "2027-04-26"]] * 2 and len([x for x in field if x[2] > "2027-06"]) == 2 and len(field) == 8, plan)
    check(f"{at}: no variety was asked or made up", plan["named"] == 0 and plan["varieties"] == 0, plan)
    first = page.locator(hook("setup-first-job")).text_content()
    check(f"{at}: the first job is the first tray to sow, on its day", "Sow tomatoes" in first and "in trays" in first and "Mar" in first, first)
    check(f"{at}: every key of the first job is on it", page.evaluate(FITS) == [], page.evaluate(FITS))
    shot(page, f"{width}-4-job")
    page.click(hook("setup-undo"))
    page.wait_for_function("() => document.body.dataset.setup === 'plan'")
    plan = page.evaluate(PLAN)
    check(f"{at}: one Undo takes every planting back, and the same plan is there to change", plan["plantings"] == [] and plan["crops"] == 0 and len(rows(page)) == 5, plan)
    page.click(hook("setup-plant"))
    page.wait_for_function("() => document.body.dataset.setup === 'job'")
    page.click(hook("setup-today"))
    page.wait_for_function("() => !document.querySelector('#farmSetup')")
    page.wait_for_function("() => document.getElementById('saveState').dataset.state === 'saved'")
    got = page.evaluate("() => [LRFApp.state.view, document.querySelectorAll('[data-hook=\"setup-card\"]').length, /at a computer/.test(document.body.innerText)]")
    check(f"{at}: Open Today shows Today, with nothing left to set up", got == ["sow", 0, False], got)
    ctx.close()


def left(browser, width):
    """Left at the crops and gone on with; ten crops on twelve beds; and a farm begun too late."""
    at = f"at {width}"
    ctx, page = new_farm(browser, width)
    ten = ["lettuce_head", "carrot", "kale", "tomato_cherry", "basil", "pepper", "cucumber", "bean_bush", "radish", "spinach"]
    press(page, ten)
    page.click(hook("setup-later"))
    page.wait_for_selector(hook("setup-card"))
    check(f"{at}: Go on later says on Today that the crops are next", "crops" in page.locator(hook("setup-card")).text_content())
    page.wait_for_function("() => document.getElementById('saveState').dataset.state === 'saved'")
    page.reload()
    page.wait_for_function("window.LRFApp?.state.ready")
    page.evaluate("() => LRFApp.setView('sow')")
    page.click(hook("setup-on"))
    page.wait_for_selector(hook("setup-plan"))
    check(f"{at}: opened again the ten crops are still chosen", page.locator(hook("setup-plan")).text_content() == "Plan these 10")
    page.click(hook("setup-plan"))
    page.click(hook("setup-plant"))
    page.wait_for_function("() => document.body.dataset.setup === 'job'")
    plan = page.evaluate(PLAN)
    check(f"{at}: ten crops pressed are a first plan on ten beds, with no variety asked", len(plan["plantings"]) == 10 and len({x[0] for x in plan["plantings"]}) == 10 and plan["named"] == 0, plan)
    ctx.close()
    ctx, page = new_farm(browser, width, (8, 20))
    press(page, ["tomato", "basil"])
    page.click(hook("setup-plan"))
    page.wait_for_selector(hook("setup-farm-again"))
    got = page.evaluate("() => [document.querySelectorAll('[data-hook=\"setup-plant\"]').length, document.querySelector('[data-hook=\"setup-sum\"]').textContent]")
    check(f"{at}: begun in late September tomatoes and basil have nothing to plant, and it says so", got[0] == 0 and "too late" in got[1], got)
    shot(page, f"{width}-5-late")
    page.click(hook("setup-farm-again"))
    page.click('button[aria-label*="Year of the plan"]:last-of-type, [aria-label="Year of the plan"] button:last-of-type')
    page.click(hook("setup-yes"))
    page.click(hook("setup-crops"))
    page.click(hook("setup-plan"))
    page.wait_for_selector(hook("setup-plant"))
    check(f"{at}: with the plan turned to the next year they fit", len(rows(page)) == 2 and page.evaluate("() => LRFApp.planYear()") == 2028, rows(page))
    ctx.close()


def changed(browser, width):
    """Crops, year and beds changed after a first plan was seen: what stands on the page is the plan as it is now."""
    phone, at = width < 700, f"at {width}"
    ctx, page = new_farm(browser, width)
    offer = lambda: page.locator(hook("setup-offer")).text_content() if page.locator(hook("setup-offer")).count() else ""
    press(page, FIVE)
    page.click(hook("setup-plan"))
    page.wait_for_selector(hook("setup-row"))
    first = offer()
    page.click(hook("setup-back"))
    press(page, ["carrot"])
    page.click(hook("setup-plan"))
    page.wait_for_selector(hook("setup-row"))
    now = offer()
    check(f"{at}: Scout's second sowing is of the plan on the page, from its first look and after a crop is taken out", "Carrots" in first and "Carrots" not in now and "fit there" in now, [first, now])
    named = now.split(". ")[-1].split(" fit there")[0]
    page.click(hook("setup-again"))
    page.click(hook("setup-plant"))
    page.wait_for_function("() => document.body.dataset.setup === 'job'")
    late = page.evaluate("() => { const e = LRFApp.state.engine; return LRFApp.state.plan.plantings.filter(p => p.date > '2027-06').map(p => e.crop(p.cropId).name); }")
    check(f"{at}: the crop Scout named is the one that is planted", len(late) > 0 and all(named.lower() in n.lower() or n.lower() in named.lower() for n in late), [named, late])
    page.click(hook("setup-undo"))
    page.wait_for_function("() => document.body.dataset.setup === 'plan'")
    # another year: the picture stands in it
    page.click('button[aria-label="A week later"]')
    for _ in range(3 if phone else 0):
        page.click(hook("setup-back"))
    if not phone:
        page.click('.np-setup-bar li button:has-text("Farm")')
    page.click('[aria-label="Year of the plan"] button:last-of-type')
    page.click(hook("setup-yes"))
    page.click(hook("setup-crops"))
    page.click(hook("setup-plan"))
    page.wait_for_selector(hook("setup-row"))
    got = page.evaluate("() => [document.querySelector('[aria-label=\"A week earlier\"]').disabled, document.querySelectorAll('.np-first-bed[data-how=\"pick\"]').length]")
    check(f"{at}: with the plan turned to another year the picture stands on a day of that year", got[0] is False and got[1] > 0, got)
    # a crop no source gives the weeks of picking for
    page.click(hook("setup-back"))
    press(page, [c for c in FIVE if c != "carrot"])
    if not phone:
        check(f"{at}: with every crop taken out the bar leads to no first plan", page.locator('.np-setup-bar li button:has-text("First plan")').is_disabled())
    press(page, ["collards"])
    page.click(hook("setup-plan"))
    page.wait_for_selector(hook("setup-row"))
    page.click('button[aria-label="A week later"]')
    got = [sums(page), page.locator('.np-first-bed[data-how="pick"]').count(), page.locator('.np-first-bed[data-how="done"]').count()]
    check(f"{at}: a crop with no known end of its picking is given none", " to " not in got[0] and got[1:] == [12, 0], got)
    page.click(hook("setup-plant"))
    page.wait_for_function("() => document.body.dataset.setup === 'job'")
    if not phone:   # a phone's first job leads on, not back
        page.click('.np-setup-bar li button:has-text("Garden")')
        page.click(hook("setup-crops"))
        press(page, ["radish"])
        page.click(hook("setup-plan"))
        page.wait_for_selector(hook("setup-sum"))
        got = [sums(page), page.locator('#farmSetup .np-key[data-look="go"]').text_content()]
        check(f"{at}: with a planting in every bed it says so, and does not send the grower to another year", "late" not in got[0] and "bed" in got[0] and got[1] == "Another garden", got)
    shot(page, f"{width}-6-changed")
    ctx.close()


def twice(browser, width):
    """A second first plan on the beds the first left open, and its Undo: the first stays, and the second is there to be looked at again."""
    ctx, page = new_farm(browser, width)
    press(page, FIVE)
    page.click(hook("setup-plan"))
    page.click(hook("setup-plant"))
    page.wait_for_function("() => document.body.dataset.setup === 'job'")
    page.click('.np-setup-bar li button:has-text("Garden")')
    page.click(hook("setup-crops"))
    press(page, ["radish"])
    page.click(hook("setup-plan"))
    page.click(hook("setup-plant"))
    page.wait_for_function("() => document.body.dataset.setup === 'job'")
    both = len(page.evaluate(PLAN)["plantings"])
    page.click(hook("setup-undo"))
    page.wait_for_function(f"() => LRFApp.state.plan.plantings.length < {both}")
    now = page.evaluate(PLAN)
    check(f"at {width}: Undo of a second first plan leaves the first and brings its crops back", both == 12 and len(now["plantings"]) == 10 and now["step"] == "plan" and len(rows(page)) == 1, [both, now, rows(page) if now["step"] == "plan" else None])
    ctx.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for part, args in [(walk, (w,)) for w in WIDTHS] + [(part, (w,)) for part in (left, changed) for w in WIDTHS if w in (1707, 390)] + [(twice, (w,)) for w in WIDTHS if w == 1707]:
        try:
            part(browser, *args)
        except Exception as e:
            failed.append(f"{part.__name__} {args}: {str(e)[:500]} at line {[f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename == __file__][-1]}")
            for ctx in browser.contexts:
                for page in ctx.pages:
                    page.screenshot(path=str(shots / f"stopped-{part.__name__}{args[0]}.png"))
                ctx.close()
    check("no script error", not errors, errors)
    browser.close()
print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": failed}))
sys.exit(1 if failed else 0)
