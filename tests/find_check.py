"""Find (js/find.js): one card that finds anything in the plan and takes the grower there, on the made-up farm, in a real browser.
usage: python3 -I find_check.py <app-or-site-dir> <shots-dir> [backup.zip]

The figure line: what Find says of a planting is what the Map shows. Its days are read here from the Map's own cropsAt, bed by bed and
day by day over three years (not from any formula of Find's): every planting's row names its bed and the first and last day the Map
shows it there ("stays planted" where it is still there at the end of the next year), and a crop with a month lists exactly that
crop's plantings the Map shows in that month. Typing a variety the farm plants in three beds lists it first under Varieties and its
three plantings under Plantings; Enter on one shows the Map on a day cropsAt has it, with that planting picked, and a Backspace
straight after removes nothing. Every crop Find lists opens on Crop data, those not in the plan too.
Every jump leaves the plan byte for byte as it was and adds no step to Undo. Found by hooks throughout.
"""
import functools, http.server, json, os, re, sys, threading, unicodedata
from pathlib import Path
from playwright.sync_api import sync_playwright

target, shots = Path(sys.argv[1]), Path(sys.argv[2])
backup = sys.argv[3] if len(sys.argv) > 3 else None
shots.mkdir(parents=True, exist_ok=True)
REPO = Path(__file__).resolve().parent.parent
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
passed, failed, errors = [], [], []


def check(name, ok, detail=None):
    if ok:
        passed.append(name)
    else:
        failed.append({"name": name, "detail": json.loads(json.dumps(detail, default=str)) if detail is not None else None})


def hook(name):
    return f'[data-hook="{name}"]'


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).lower()


def own_faces(page):
    """The repository's own typefaces, given to a page that would ask the network for them (as water_feed_check.py does)."""
    sheet = (REPO / "css/fonts.css").read_text().replace("url(../fonts/", "url(https://fonts.gstatic.com/own/")
    page.route("https://fonts.googleapis.com/**", lambda route: route.fulfill(status=200, content_type="text/css", body=sheet))
    page.route("https://fonts.gstatic.com/own/*", lambda route: route.fulfill(status=200, content_type="font/woff2",
               headers={"access-control-allow-origin": "*"}, body=(REPO / "fonts" / route.request.url.rsplit("/", 1)[1]).read_bytes()))


# the page's own helpers: the rows as Find draws them, and the plan as the planner holds it. `shown` is the oracle: the days the Map's
# own cropsAt has each planting in its bed, bed by bed and day by day over the year before the plan's, its own and the one after.
HELP = """(() => {
  const tab = v => document.querySelector('[data-hook="view-tab"][data-view-btn="' + v + '"]');
  window.__fd = {
    tab,
    open: () => !!document.querySelector('[data-hook="find"]') && document.querySelector('[data-hook="find"]').open,
    rows: () => [...document.querySelectorAll('[data-hook="find-row"]')].map(r => ({ kind: r.dataset.kind, id: r.dataset.id, group: r.closest('[data-hook="find-group"]').dataset.kind,
      name: r.querySelector('[data-hook="find-name"]').textContent, detail: r.querySelector('[data-hook="find-detail"]').textContent, word: r.querySelector('[data-hook="find-word"]').textContent,
      on: r.getAttribute('aria-selected') === 'true', pic: !!r.querySelector('[data-hook="find-pic"] img'), domId: r.id,
      nameWeight: +getComputedStyle(r.querySelector('[data-hook="find-name"]')).fontWeight, detailWeight: +getComputedStyle(r.querySelector('[data-hook="find-detail"]')).fontWeight })),
    groups: () => [...document.querySelectorAll('[data-hook="find-group"]')].map(g => ({ kind: g.dataset.kind, n: g.querySelectorAll('[data-hook="find-row"]').length,
      label: (document.getElementById(g.getAttribute('aria-labelledby')) || {}).textContent || '', all: !!g.querySelector('[data-hook="find-all"]') })),
    plan: () => JSON.stringify(LRFApp.state.plan),
    undo: () => LRFApp.state.undo.length,
    chip: () => ([...document.querySelectorAll('#sdFilters button')].find(b => b.getAttribute('aria-pressed') === 'true') || {}).textContent || '',
    chipTo: re => { const b = [...document.querySelectorAll('#sdFilters button')].find(b => new RegExp(re).test(b.textContent)); if (b) b.click(); return !!b; },
    inGround: (id, d) => { const e = LRFApp.state.engine, p = e.planting(id); return !!p && e.cropsAt(p.bedId, d || LRFApp.state.date).some(r => r.planting.id === id); },
    seen: el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; },
    shown: () => { if (window.__fd.kept) return window.__fd.kept; const P = LRFApp.state.plan, e = LRFApp.state.engine, y = LRFApp.planYear(), out = {};
      for (const b of P.beds) for (let d = new Date(y - 1, 0, 1); d <= new Date(y + 1, 11, 31); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1))
        for (const r of e.cropsAt(b.id, d)) { const o = out[r.planting.id] || (out[r.planting.id] = { first: +d, last: +d, months: [] }); o.last = +d; if (d.getFullYear() === y && !o.months.includes(d.getMonth())) o.months.push(d.getMonth()); }
      for (const [id, o] of Object.entries(out)) { const p = e.planting(id), b = e.bedOf(p.bedId), first = new Date(o.first), last = new Date(o.last), stays = o.last === +new Date(y + 1, 11, 31);
        const dd = d => LRFUI.day(d) + (d.getFullYear() === y ? '' : ', ' + d.getFullYear());   // a day in another year says its year
        o.text = LRFApp.bedLabel(b) + ' · ' + (stays ? (first <= new Date(y, 0, 1) ? 'Stays planted' : 'From ' + dd(first) + ' · stays planted') : dd(first) + ' – ' + dd(last));
        o.stays = stays; o.crop = p.cropId; o.variety = p.varietyId || ''; }
      return (window.__fd.kept = out); },
  };
  return true;
})()"""


def load(page):
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup)
        page.wait_for_function("!LRFApp.isSample() || !!document.querySelector('dialog[open] .btn.primary')")
        confirm = page.locator("dialog[open] .btn.primary")
        if confirm.is_visible():
            confirm.click()
        page.wait_for_function("!LRFApp.isSample()", timeout=60000)
    page.evaluate("LRFApp.setDate(new Date(LRFApp.planYear(), 4, 12))")
    page.wait_for_timeout(600)
    page.evaluate(HELP)


def typed(page, text):
    """Typed key by key, as a grower types; the time each keystroke's results took, read from the page."""
    times = []
    page.fill(hook("find-box"), "")
    for ch in text:
        page.keyboard.type(ch)
        times.append(page.evaluate("LRFFind.timing().last"))
    page.wait_for_timeout(60)
    return times


def find(page, text):
    """Open Find if it is shut, type, and give the rows."""
    if not page.evaluate("__fd.open()"):
        page.keyboard.press("Control+k")
        page.wait_for_timeout(120)
    page.fill(hook("find-box"), text)   # the rows are drawn in the box's own input event
    return page.evaluate("__fd.rows()")


def open_all(page, kind=None):
    """Press each row that opens the rest of a group (of one kind, or of all), and give the rows."""
    for _ in range(6):
        sel = f'{hook("find-all")}[data-kind="{kind}"]' if kind else hook("find-all")
        if not page.evaluate("s => !!document.querySelector(s)", sel):
            break
        page.click(sel)
    return page.evaluate("__fd.rows()")


def enter_on(page, kind, id_, wait=500):
    """Arrow down to the row of this thing, then Enter. False when it is not listed."""
    rows = page.evaluate("__fd.rows()")
    at = next((i for i, r in enumerate(rows) if r["kind"] == kind and r["id"] == id_), None)
    if at is None:
        page.keyboard.press("Escape")
        return False
    for _ in range(at):
        page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    page.wait_for_timeout(wait)
    return True


def from_today(shown, today):
    """The order a named variety's plantings stand in: in the ground on the day in hand, then to come (soonest first), then past (latest first)."""
    def key(pid):
        o = shown[pid]
        if o["first"] <= today <= o["last"]:
            return (0, o["first"])
        return (1, o["first"]) if o["first"] > today else (2, -o["last"])
    return key


def run_page(page):
    load(page)
    plan0, undo0 = page.evaluate("__fd.plan()"), page.evaluate("__fd.undo()")
    today = page.evaluate("+LRFApp.state.date")

    # ── the header's control: round, of the design's size, with its hint; it opens Find ──
    btn = page.evaluate("""(() => { const b = document.querySelector('[data-hook="find-open"]'); if (!b) return null; const s = getComputedStyle(b), r = b.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), round: parseFloat(s.borderTopLeftRadius) >= r.height / 2, title: b.title, label: b.getAttribute('aria-label'), lens: !!b.querySelector('svg'), header: !!b.closest('header') }; })()""")
    page.click(hook("find-open"))
    page.wait_for_timeout(200)
    opened = page.evaluate("({ open: __fd.open(), focus: document.activeElement && document.activeElement.dataset.hook })")
    check("a round button of 32 in the header, a magnifier with the hint “Find  Ctrl K”, opens Find with the keyboard in its box",
          bool(btn) and btn["w"] == 32 and btn["h"] == 32 and btn["round"] and btn["title"] == "Find  Ctrl K" and btn["label"] == "Find" and btn["lens"] and btn["header"] and opened["open"] and opened["focus"] == "find-box", [btn, opened])
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)

    # ── the card: rule 2's card, smaller; a dialog with a combobox and a listbox done properly ──
    page.keyboard.press("Control+k")
    page.wait_for_timeout(200)
    look = page.evaluate("""(() => { const d = document.querySelector('[data-hook="find"]'), s = getComputedStyle(d), box = document.querySelector('[data-hook="find-box"]'), list = document.getElementById(box.getAttribute('aria-controls'));
      const back = getComputedStyle(d, '::backdrop');
      return { tag: d.tagName, modal: d.matches(':modal'), label: d.getAttribute('aria-label'), corner: s.borderTopLeftRadius, shadow: s.boxShadow, blur: s.backdropFilter + ' ' + back.backdropFilter, backdrop: back.backgroundColor,
        role: box.getAttribute('role'), named: box.getAttribute('aria-label'), auto: box.getAttribute('aria-autocomplete'), expanded: box.getAttribute('aria-expanded'), list: list && list.getAttribute('role'), listHook: list && list.dataset.hook,
        active: box.getAttribute('aria-activedescendant'), groups: [...list.querySelectorAll('[role="group"]')].every(g => (document.getElementById(g.getAttribute('aria-labelledby')) || {}).textContent),
        options: [...list.querySelectorAll('[role="option"]')].length, picked: [...list.querySelectorAll('[role="option"][aria-selected="true"]')].map(o => o.id), place: box.placeholder }; })()""")
    shadow_ok = look["shadow"].replace(" ", "") != "none" and ("0.28" in look["shadow"] or "0.34" in look["shadow"])   # the strong shadow, before and in the look of Dec 11
    check("Find is the floating card: a modal dialog named Find, corner 20, the strong shadow, no blur and a clear backdrop",
          look["tag"] == "DIALOG" and look["modal"] and look["label"] == "Find" and look["corner"] == "20px" and shadow_ok and "blur" not in look["blur"] and look["backdrop"] in ("rgba(0, 0, 0, 0)", "transparent"), look)
    check("its box is a labelled combobox that owns a listbox; the row in hand is the one active descendant, the only option selected; each group is labelled",
          look["role"] == "combobox" and look["named"] and look["auto"] == "list" and look["expanded"] == "true" and look["list"] == "listbox" and look["listHook"] == "find-list"
          and look["options"] > 0 and look["picked"] == [look["active"]] and look["groups"], look)
    check("the box says what can be found: a bed, a crop, a variety, a planting, a month, a garden, a supplier",
          all(w in look["place"].lower() for w in ("bed", "crop", "variety", "planting", "month", "garden", "supplier")), look["place"])

    # ── with nothing typed: the views, as the header names them (Water while its tab shows), and Openings ──
    tabs = page.evaluate("[...document.querySelectorAll('[data-hook=\"view-tab\"]')].filter(b => !b.hidden).map(b => b.textContent.trim())")
    empty = page.evaluate("({ groups: __fd.groups(), rows: __fd.rows() })")
    page.screenshot(path=str(shots / "find-empty.png"))
    check("with nothing typed it lists the views the header shows, and Openings, under Views; nothing under Recent yet",
          [g["kind"] for g in empty["groups"]] == ["view"] and [r["name"] for r in empty["rows"]] == tabs + ["Openings"] and all(r["word"] == "View" for r in empty["rows"]), [tabs, empty])
    # the keys inside: End and Home with nothing typed, ↑ from the first row to the last, Tab keeps the keyboard in the box
    page.keyboard.press("End")
    end = page.evaluate("__fd.rows().findIndex(r => r.on)")
    page.keyboard.press("Home")
    home = page.evaluate("__fd.rows().findIndex(r => r.on)")
    page.keyboard.press("ArrowUp")
    wrap = page.evaluate("__fd.rows().findIndex(r => r.on)")
    page.keyboard.press("Tab")
    tabbed = page.evaluate("document.activeElement && document.activeElement.dataset.hook")
    n_rows = len(empty["rows"])
    check("End goes to the last row and Home to the first; ↑ from the first goes round to the last; Tab keeps the keyboard in the box",
          end == n_rows - 1 and home == 0 and wrap == n_rows - 1 and tabbed == "find-box", [end, home, wrap, tabbed, n_rows])
    # the "Esc" in the head closes Find as Esc does; a press outside the card closes it too, and the focus goes back each time
    page.keyboard.press("Escape")
    page.evaluate("__fd.tab('assume').focus()")
    page.keyboard.press("Control+k"); page.wait_for_timeout(150)
    page.click(hook("find-close")); page.wait_for_timeout(150)
    by_cap = page.evaluate("({ open: __fd.open(), focus: document.activeElement && document.activeElement.dataset.viewBtn })")
    page.keyboard.press("Control+k"); page.wait_for_timeout(150)
    edge = page.evaluate("(r => ({ x: r.left, b: r.bottom }))(document.querySelector('[data-hook=\"find\"]').getBoundingClientRect())")
    page.mouse.click(max(4, edge["x"] - 40), edge["b"] + 60); page.wait_for_timeout(150)
    by_press = page.evaluate("({ open: __fd.open(), focus: document.activeElement && document.activeElement.dataset.viewBtn })")
    check("the “Esc” in the head closes Find, and so does a press outside the card; each gives the focus back",
          not by_cap["open"] and by_cap["focus"] == "assume" and not by_press["open"] and by_press["focus"] == "assume", [by_cap, by_press])
    # Water
    water = page.evaluate("!__fd.tab('water').hidden")
    with_water = [r["name"] for r in find(page, "")] if water else []
    page.keyboard.press("Escape")
    check("with Water on, Water is among the views", water and "Water" in with_water, with_water)
    # nothing found: said in one line, and the list is said to be shut
    find(page, "qqxzv")
    nothing = page.evaluate("""({ said: (n => n && !n.hidden ? n.textContent : '')(document.querySelector('[data-hook="find-none"]')), status: document.querySelector('[data-hook="find"] [role="status"]').textContent,
      expanded: document.querySelector('[data-hook="find-box"]').getAttribute('aria-expanded'), rows: __fd.rows().length })""")
    page.screenshot(path=str(shots / "find-nothing.png"))
    check("nonsense lists nothing and says so in one line, to a screen reader too, and the box says its list is shut",
          nothing["rows"] == 0 and "qqxzv" in nothing["said"] and nothing["said"] in nothing["status"] and nothing["expanded"] == "false", nothing)
    page.keyboard.press("Escape")

    # ── the oracle: the days the Map shows each planting ──
    shown = page.evaluate("__fd.shown()")
    check("the oracle holds the plantings the Map shows, stands among them", len(shown) > 500 and any(o["stays"] for o in shown.values()), [len(shown), sum(o["stays"] for o in shown.values())])

    # ── the worked example: a variety planted in three beds ──
    subject = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine, by = new Map(), S = __fd.shown();
      for (const p of P.plantings) if (p.varietyId) { if (!by.has(p.varietyId)) by.set(p.varietyId, []); by.get(p.varietyId).push(p); }
      const live = P.varieties.filter(v => v.active !== false && !v.deleted && v.name);
      for (const v of live.slice().sort((a, b) => a.name.localeCompare(b.name))) { const ps = by.get(v.id) || []; if (ps.length === 3 && new Set(ps.map(p => p.bedId)).size === 3 && ps.every(p => S[p.id] && !S[p.id].stays && e.spaceKind(e.bedOf(p.bedId)) !== 'bench'))
        return { id: v.id, name: v.name, plantings: ps.map(p => ({ id: p.id, name: S[p.id].text, label: LRFApp.cropLabel(p) })), others: live.filter(x => x.id !== v.id).map(x => x.name) }; }
      return null; })()""")
    check("the made-up farm has a variety planted in three beds, three plantings in all", bool(subject), subject)
    if not subject:
        return
    subject["plantings"].sort(key=lambda p: from_today(shown, today)(p["id"]))
    n = fold(subject["name"])
    prefix = next((subject["name"][:i] for i in range(1, len(n) + 1) if not any(fold(o).startswith(n[:i]) for o in subject["others"])), subject["name"])
    page.evaluate("__fd.tab('timeline').focus()")
    page.keyboard.press("Control+k")
    page.wait_for_timeout(150)
    opening_ms = page.evaluate("LRFFind.timing().open")
    times = typed(page, prefix)
    rows, groups = page.evaluate("__fd.rows()"), page.evaluate("__fd.groups()")
    order = [g["kind"] for g in groups]
    first_variety = next((r for r in rows if r["group"] == "variety"), None)
    lead = [{"id": r["id"], "name": r["name"], "detail": r["detail"]} for r in rows if r["group"] == "planting"][:3]
    want = [{"id": p["id"], "name": p["name"], "detail": p["label"]} for p in subject["plantings"]]
    check("typing a variety's first letters lists it first under Varieties, above Plantings, with its photograph",
          bool(first_variety) and first_variety["id"] == subject["id"] and first_variety["word"] == "Variety" and first_variety["pic"] and "variety" in order and "planting" in order and order.index("variety") < order.index("planting"),
          {"typed": prefix, "order": order, "first": first_variety})
    check("its three plantings lead the Plantings from the day in hand, each named by its bed and the days the Map shows it there, the variety under them, with its photograph",
          lead == want and all(r["pic"] and r["word"] == "Planting" for r in rows if r["id"] in {p["id"] for p in subject["plantings"]}), [lead, want])
    check("the letters typed name the variety alone: its three plantings are listed and no other variety's (the word still typed starts a name, never “bed”)",
          sorted(r["id"] for r in rows if r["group"] == "planting") == sorted(p["id"] for p in subject["plantings"]), [(r["name"], r["detail"]) for r in rows if r["group"] == "planting"][:6])
    mine = [r for r in rows if r["group"] == "planting"]
    check("in a planting's row the bed and the days lead, in the heavier weight; what it is stands under them in the lighter",
          bool(mine) and all(r["nameWeight"] > r["detailWeight"] for r in mine), [(r["name"], r["nameWeight"], r["detailWeight"]) for r in mine[:2]])
    # timed twice more, the index dropped each time as a change to the plan drops it, and the best of three taken: a machine busy
    # with something else can stall one try (tests/README.md, "Running the checks")
    tries = [(opening_ms, max(times))]
    for _ in range(2):
        page.keyboard.press("Escape")
        page.evaluate("LRFApp.emit('plan')")
        page.keyboard.press("Control+k")
        page.wait_for_timeout(150)
        tries.append((page.evaluate("LRFFind.timing().open"), max(typed(page, prefix))))
    check("Find opens in under 100 ms and each keystroke's results stand in under 50 ms (the best of three tries)",
          min(t[0] for t in tries) < 100 and min(t[1] for t in tries) < 50, tries)
    page.screenshot(path=str(shots / "find-worked-example.png"))

    # Arrow down to the second planting, Enter
    second = subject["plantings"][1]["id"]
    rows = page.evaluate("__fd.rows()")
    at = next(i for i, r in enumerate(rows) if r["id"] == second)
    for _ in range(at):
        page.keyboard.press("ArrowDown")
    held = page.evaluate("({ rows: __fd.rows(), active: document.querySelector('[data-hook=\"find-box\"]').getAttribute('aria-activedescendant') })")
    on = [r for r in held["rows"] if r["on"]]
    check("the arrow keys move the row in hand, and the box names it to a screen reader", len(on) == 1 and on[0]["id"] == second and held["active"] == on[0]["domId"], [on, held["active"]])
    tint = page.evaluate("""(() => { const rows = [...document.querySelectorAll('[data-hook="find-row"]')], flag = getComputedStyle(document.documentElement).getPropertyValue('--flag').trim();
      const rgb = h => { const x = parseInt(h.slice(1), 16); return `rgb(${x >> 16}, ${(x >> 8) & 255}, ${x & 255})`; }, f = rgb(flag);
      const orange = el => { const s = getComputedStyle(el); return s.boxShadow.includes(f) || s.backgroundColor === f || s.color === f; };
      return rows.map(r => r.getAttribute('aria-selected') === 'true' ? orange(r) : !orange(r) && ![...r.querySelectorAll('*')].some(orange)); })()""")
    check("orange only for the row in hand", all(tint) and len(tint) > 2, tint)
    page.evaluate("LRFCard.turn(true)")   # the floating card in place of the side panel, as the grower has it
    page.keyboard.press("Enter")
    page.wait_for_timeout(700)
    there = page.evaluate("""id => ({ open: __fd.open(), view: LRFApp.state.view, sel: LRFApp.state.sel, ground: __fd.inGround(id), card: (c => c ? c.dataset.kind : null)(document.querySelector('[data-hook="card"]')),
      focus: !!document.activeElement && document.activeElement === document.querySelector('[data-hook="card"]'),
      shown: (() => { const b = document.querySelector('#map [data-bed="' + LRFApp.state.engine.planting(id).bedId + '"]'); return !!b && __fd.seen(b); })(), n: LRFApp.state.plan.plantings.length })""", second)
    check("Enter on a planting: the Map, on a day the Map shows it in its bed, that planting picked and its card open with the keyboard on it, the bed in sight",
          not there["open"] and there["view"] == "map" and (there["sel"] or {}).get("type") == "planting" and (there["sel"] or {}).get("id") == second and there["ground"] and there["card"] == "planting" and there["focus"] and there["shown"], there)
    page.screenshot(path=str(shots / "find-map-after-enter.png"))
    # a Backspace and a Delete straight after, as if still correcting what was typed: nothing is removed
    page.keyboard.press("Backspace"); page.keyboard.press("Delete"); page.wait_for_timeout(300)
    kept = page.evaluate("id => ({ n: LRFApp.state.plan.plantings.length, there: !!LRFApp.state.engine.planting(id), undo: LRFApp.state.undo.length })", second)
    check("a Backspace or a Delete pressed straight after the jump removes nothing", kept["n"] == there["n"] and kept["there"] and kept["undo"] == undo0, [there["n"], kept])
    # the moment passes: two seconds on, Delete removes the planting as it does anywhere, answered with Undo
    page.wait_for_timeout(2000)
    page.keyboard.press("Delete"); page.wait_for_timeout(400)
    later = page.evaluate("""id => ({ n: LRFApp.state.plan.plantings.length, there: !!LRFApp.state.engine.planting(id),
      said: [document.getElementById('toast'), ...document.querySelectorAll('[data-hook="card-said"]')].filter(e => e && e.offsetHeight > 0).map(e => e.textContent).join(' | ') })""", second)
    page.evaluate("LRFApp.undo()"); page.wait_for_timeout(300)
    check("two seconds after the jump the moment has passed: Delete removes the planting, answered with Undo, and Undo puts it back",
          later["n"] == there["n"] - 1 and not later["there"] and "Undo" in later["said"] and page.evaluate("__fd.plan()") == plan0, later)
    # a planting not in its bed on the day in hand moves the day to one it is; one that is keeps the day
    page.evaluate("id => { const r = LRFApp.state.engine.calc(LRFApp.state.engine.planting(id)); LRFApp.setDate(LRFEngine.addDays(r.field, -40)); }", second)
    find(page, subject["name"])
    enter_on(page, "planting", second)
    moved = page.evaluate("id => ({ ground: __fd.inGround(id), day: LRFEngine.d2s(LRFApp.state.date) })", second)
    middle = page.evaluate("""id => { const o = __fd.shown()[id]; for (let n = Math.floor((o.last - o.first) / 864e5 / 2); n > 0; n--) { const d = LRFEngine.addDays(new Date(o.first), n); if (__fd.inGround(id, d)) { LRFApp.setDate(d); return LRFEngine.d2s(d); } } return null; }""", second)
    find(page, subject["name"])
    enter_on(page, "planting", second)
    kept_day = page.evaluate("LRFEngine.d2s(LRFApp.state.date)")
    check("the day moves only when the Map does not show the planting on the day in hand", moved["ground"] and bool(middle) and middle != moved["day"] and kept_day == middle, [moved, middle, kept_day])

    # Ctrl+K again: an empty box, the planting just opened first under Recent; Esc gives the focus back
    page.evaluate("__fd.tab('seeds').focus()")
    page.keyboard.press("Control+k")
    page.wait_for_timeout(200)
    again = page.evaluate("({ box: document.querySelector('[data-hook=\"find-box\"]').value, groups: __fd.groups(), rows: __fd.rows() })")
    check("opened again, the box is empty and the planting just opened stands first under Recent, above the views",
          again["box"] == "" and [g["kind"] for g in again["groups"]][:2] == ["recent", "view"] and again["groups"][0]["label"] == "Recent" and again["rows"][0]["id"] == second and again["rows"][0]["on"], again["groups"])
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    back = page.evaluate("({ open: __fd.open(), focus: document.activeElement && document.activeElement.dataset.viewBtn, sel: LRFApp.state.sel })")
    kept_lists = page.evaluate("id => [localStorage, sessionStorage].some(st => Object.keys(st).some(k => /find|recent/i.test(k) || ((st.getItem(k) || '').includes('planting ' + id))))", second)
    check("nothing of the picks is put in the browser's storage", not kept_lists)
    check("Esc closes Find and gives the focus back to where it was, and the pick stays", not back["open"] and back["focus"] == "seeds" and (back["sel"] or {}).get("id") == second, back)

    # one Esc closes Find and nothing under it: a card's calendar open under Find stays open
    page.evaluate("LRFApp.setView('map')"); page.wait_for_timeout(300)
    cal = page.evaluate("(b => { if (!b) return false; b.click(); return true; })(document.querySelector('[data-hook=\"card-date\"]'))")
    page.wait_for_timeout(300)
    cal_open = page.evaluate("!!document.querySelector('[data-hook=\"card-cal\"]')")
    page.keyboard.press("Control+k"); page.wait_for_timeout(150)
    page.keyboard.press("Escape"); page.wait_for_timeout(150)
    after = page.evaluate("({ find: __fd.open(), cal: !!document.querySelector('[data-hook=\"card-cal\"]') })")
    page.keyboard.press("Escape"); page.wait_for_timeout(150)
    check("one Esc closes Find and nothing under it: a calendar open on the card stays open", cal and cal_open and not after["find"] and after["cal"], [cal, cal_open, after])

    # Recent holds five, the latest first
    picks = ["timeline", "harvest", "sow", "trays", "seeds", "assume"]
    names = page.evaluate("ids => ids.map(id => __fd.tab(id).textContent.trim())", picks)
    for v, nm in zip(picks, names):
        find(page, nm)
        enter_on(page, "view", "view:" + v, 250)
    find(page, "")
    rec = [r["id"] for r in page.evaluate("__fd.rows()") if r["group"] == "recent"]
    page.keyboard.press("Escape")
    check("Recent holds the last five picked, the latest first", rec == ["view:" + v for v in reversed(picks)][:5], rec)

    # ── the keys: ⌘K, and "/" where no box has the focus; in a box "/" is typed; on Seeds "/" stays the page's own; not over a sheet ──
    page.keyboard.press("Meta+k")
    page.wait_for_timeout(150)
    meta = page.evaluate("__fd.open()")
    page.keyboard.press("Escape")
    page.evaluate("LRFApp.setView('map'); document.activeElement.blur()")
    page.keyboard.press("/")
    page.wait_for_timeout(150)
    slash = page.evaluate("__fd.open()")
    page.keyboard.press("Escape")
    page.focus("#libSearch")
    page.keyboard.press("/")
    page.wait_for_timeout(150)
    in_box = page.evaluate("({ open: __fd.open(), value: document.getElementById('libSearch').value })")
    page.fill("#libSearch", "")
    page.evaluate("LRFApp.setView('seeds'); document.activeElement.blur()")
    page.wait_for_timeout(300)
    page.keyboard.press("/")
    page.wait_for_timeout(150)
    seeds_slash = page.evaluate("({ open: __fd.open(), focus: document.activeElement && document.activeElement.id })")
    page.keyboard.press("Escape")
    check("⌘K opens Find; so does “/” where no box has the focus; in a box “/” is typed; on Seeds “/” stays the page's own search",
          meta and slash and not in_box["open"] and in_box["value"] == "/" and not seeds_slash["open"] and seeds_slash["focus"] == "sdSearch", [meta, slash, in_box, seeds_slash])
    page.evaluate("LRFApp.setView('map'); document.activeElement.blur()")
    page.click("#buildChip"); page.wait_for_timeout(300)
    sheet = page.evaluate("!!document.querySelector('dialog[open]')")
    page.keyboard.press("Control+k"); page.wait_for_timeout(150)
    over = page.evaluate("__fd.open()")
    page.keyboard.press("Escape"); page.wait_for_timeout(200)
    check("with another sheet open Ctrl+K opens nothing over it", sheet and not over, [sheet, over])

    # ── where each kind goes ──
    page.evaluate("LRFApp.setView('map')")
    pick = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine, used = new Map(); for (const p of P.plantings) used.set(p.bedId, (used.get(p.bedId) || 0) + 1);
      const bed = P.beds.find(b => e.spaceKind(b) === 'bed' && used.get(b.id) && e.gardenOf(b)); const g = e.gardenOf(bed);
      const v = P.varieties.find(v => v.active !== false && !v.deleted && v.supplier && P.plantings.some(p => p.varietyId === v.id));
      return { bed: { id: bed.id, q: 'bed ' + g.name + ' ' + bed.bed }, garden: { id: g.id, q: g.name }, variety: { id: v.id, q: v.name }, supplier: { q: v.supplier, id: 'supplier:' + v.supplier.normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase() } }; })()""")
    # on Seeds beforehand: every crop's group collapsed, a filter that hides the variety, a search that hides everything
    page.evaluate("LRFApp.setView('seeds')"); page.wait_for_timeout(300)
    page.fill("#sdSearch", ""); page.wait_for_timeout(200)
    page.evaluate("(b => { if (b && /Collapse/.test(b.textContent)) b.click(); })(document.querySelector('[data-hook=\"seeds-fold\"]'))"); page.wait_for_timeout(200)
    folded = page.evaluate("(b => !!b && /Expand/.test(b.textContent))(document.querySelector('[data-hook=\"seeds-fold\"]'))")
    page.evaluate("__fd.chipTo('^On order')"); page.wait_for_timeout(200)
    page.evaluate("(b => { if (b && /Expand/.test(b.textContent)) b.click(); })(document.querySelector('[data-hook=\"seeds-fold\"]'))"); page.wait_for_timeout(200)
    hid = page.evaluate("id => ![...document.querySelectorAll('#seedsView [data-variety]')].some(r => r.dataset.variety === id && r.offsetHeight > 0)", pick["variety"]["id"])
    page.evaluate("(b => { if (b && /Collapse/.test(b.textContent)) b.click(); })(document.querySelector('[data-hook=\"seeds-fold\"]'))"); page.wait_for_timeout(200)
    page.fill("#sdSearch", "zzzz"); page.wait_for_timeout(200)
    page.evaluate("LRFApp.setView('map')")
    went = {}
    for kind in ("bed", "garden", "variety"):
        t = pick[kind]
        if kind == "garden":
            # the Map first framed on another garden, so that this one is out of sight until Find frames it
            went["garden-before"] = page.evaluate("""async id => { const P = LRFApp.state.plan, gs = P.gardens.filter(g => g.id !== id && P.beds.some(b => b.gardenId === g.id));
              const all = () => { const m = document.getElementById('map').getBoundingClientRect(); return P.beds.filter(b => b.gardenId === id).map(b => document.querySelector('#map [data-bed="' + b.id + '"]')).filter(Boolean)
                .every(el => { const r = el.getBoundingClientRect(); return r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1; }); };
              LRFApp.setView('map'); await new Promise(r => setTimeout(r, 200));
              for (const g of gs) { LRFMap.fitGarden(g.id); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); if (!all()) return false; } return true; }""", t["id"])
        rows = find(page, t["q"])
        first = rows[0] if rows else None
        ok_first = bool(first) and first["kind"] == kind and first["id"] == t["id"]
        enter_on(page, kind, t["id"])
        went[kind] = {"first": ok_first, **page.evaluate("""t => ({ view: LRFApp.state.view, sel: LRFApp.state.sel, open: __fd.open(),
          variety: (r => r && __fd.seen(r) && document.activeElement === r)(document.querySelector('#seedsView [data-variety="' + t.id + '"]')),
          card: (c => !!c && __fd.seen(c.querySelector('h2, h3') || c))(document.querySelector('[data-hook="seed-card"][data-variety="' + t.id + '"]')),
          filter: __fd.chip(), search: (document.getElementById('sdSearch') || {}).value })""", t)}
        if kind == "garden":
            page.wait_for_timeout(500)
            went[kind]["framed"] = page.evaluate("""id => { const m = document.getElementById('map').getBoundingClientRect();
              const mine = LRFApp.state.plan.beds.filter(b => b.gardenId === id).map(b => document.querySelector('#map [data-bed="' + b.id + '"]')).filter(Boolean);
              return mine.length > 0 && mine.every(el => { const r = el.getBoundingClientRect(); return r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1; }); }""", t["id"])
    check("a bed's name with “bed” finds it first; Enter: the Map with that bed picked",
          went["bed"]["first"] and went["bed"]["view"] == "map" and (went["bed"]["sel"] or {}).get("type") == "bed" and went["bed"]["sel"]["id"] == pick["bed"]["id"], went["bed"])
    check("a garden's name finds it first; Enter: the Map framed on that garden, from another garden it was out of sight in",
          went["garden"]["first"] and went["garden"]["view"] == "map" and went["garden"].get("framed") and went.get("garden-before") is False, [went["garden"], went.get("garden-before")])
    check("a variety's name finds it first; Enter: Seeds at that variety, its row in sight and in hand, its card open; the search and the filter that hid it cleared",
          hid and went["variety"]["first"] and went["variety"]["view"] == "seeds" and went["variety"]["variety"] and went["variety"].get("card") and went["variety"]["search"] == "" and went["variety"]["filter"].startswith("All"), [hid, went["variety"]])
    # a filter that does not hide it is left as it is
    page.evaluate("__fd.chipTo('^Planted')"); page.wait_for_timeout(200)
    page.evaluate("LRFApp.setView('map')")
    find(page, pick["variety"]["q"])
    enter_on(page, "variety", pick["variety"]["id"])
    keep = page.evaluate("__fd.chip()")
    check("a filter on Seeds that does not hide the variety is left as it was", keep.startswith("Planted"), keep)
    # the supplier: its varieties shown from the head of the list, the groups opened
    page.evaluate("__fd.chipTo('^All')"); page.wait_for_timeout(200)
    page.evaluate("(s => { if (s) s.scrollTop = s.scrollHeight; })(document.getElementById('sdScroll'))"); page.wait_for_timeout(150)
    page.evaluate("LRFApp.setView('map')")
    t = pick["supplier"]
    rows = find(page, t["q"])
    sup_first = bool(rows) and rows[0]["id"] == t["id"]
    enter_on(page, "supplier", t["id"], 700)
    sup = page.evaluate("""q => { const vis = [...document.querySelectorAll('#seedsView [data-variety]')].filter(r => r.offsetHeight > 0);
      return { view: LRFApp.state.view, search: document.getElementById('sdSearch').value, rows: [...new Set(vis.map(r => r.dataset.variety))].sort(), firstSeen: !!vis[0] && __fd.seen(vis[0]),
        theirs: LRFApp.state.plan.varieties.filter(v => v.active !== false && !v.deleted && String(v.supplier || v.source || '').toLowerCase().includes(q.toLowerCase())).map(v => v.id).sort() }; }""", t["q"])
    check("a supplier's name finds it first; Enter: Seeds with its name in the search box, every one of its varieties shown, the first in sight, the crops' groups collapsed and the list scrolled before",
          folded and sup_first and sup["view"] == "seeds" and sup["search"] == t["q"] and sup["rows"] == sup["theirs"] and sup["firstSeen"], [folded, sup_first, {k: (v if not isinstance(v, list) else len(v)) for k, v in sup.items()}])
    page.fill("#sdSearch", ""); page.wait_for_timeout(100)
    # a bench, and a planting on one: the Nursery's live trays, where a bench is seen (the Map does not draw one)
    bench = page.evaluate("""(() => { const e = LRFApp.state.engine, P = LRFApp.state.plan, b = P.beds.find(x => e.spaceKind(x) === 'bench'); if (!b) return null;
      const p = P.plantings.find(q => q.bedId === b.id && __fd.shown()[q.id]); return { bed: b.id, q: LRFApp.bedLabel(b), drawn: !!document.querySelector('#map [data-bed="' + b.id + '"]'), planting: p && p.id, pq: p && LRFApp.cropLabel(p) + ' ' + LRFApp.bedLabel(b) }; })()""")
    b1 = b2 = None
    if bench:
        page.evaluate("LRFApp.setView('map')")
        find(page, bench["q"])
        enter_on(page, "bed", bench["bed"])
        b1 = page.evaluate("({ view: LRFApp.state.view, tab: LRFTraysView.tab() })")
        page.evaluate("LRFApp.setView('map'); LRFApp.setDate(new Date(LRFApp.planYear(), 0, 1))")
        find(page, bench["pq"])
        enter_on(page, "planting", bench["planting"])
        b2 = page.evaluate("id => ({ view: LRFApp.state.view, tab: LRFTraysView.tab(), ground: __fd.inGround(id) })", bench["planting"])
    check("a bench, which the Map does not draw, and a planting on it open the Nursery's live trays, on a day the planting is there",
          bool(bench) and not bench["drawn"] and b1 == {"view": "trays", "tab": "live"} and b2["view"] == "trays" and b2["tab"] == "live" and b2["ground"], [bench, b1, b2])
    for name, view in (("Timeline", "timeline"), ("Forecast", "harvest")):
        rows = find(page, name.lower()[:4])
        enter_on(page, "view", "view:" + view)
        went[name] = {"first": bool(rows) and rows[0]["id"] == "view:" + view, "view": page.evaluate("LRFApp.state.view")}
    rows = find(page, "harvest")
    went["harvest"] = bool(rows) and rows[0]["id"] == "view:harvest"
    page.keyboard.press("Escape")
    find(page, "openings")
    enter_on(page, "view", "view:openings")
    went["Openings"] = page.evaluate("({ view: LRFApp.state.view, sheet: !!document.querySelector('[data-hook=\"openings-sheet\"][open]') })")
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    check("a view's first letters find it first, and “harvest” finds the Forecast; Enter opens it; Openings opens its list over the Timeline",
          all(went[nm]["first"] and went[nm]["view"] == v for nm, v in (("Timeline", "timeline"), ("Forecast", "harvest"))) and went["harvest"] and went["Openings"] == {"view": "timeline", "sheet": True}, {k: went[k] for k in ("Timeline", "Forecast", "harvest", "Openings")})
    # a press on a row goes as Enter does (Codex on #128): the second planting of the worked example, by the mouse
    page.evaluate("LRFApp.setView('timeline'); LRFApp.select(null)")
    find(page, subject["name"])
    page.click(f'{hook("find-row")}[data-kind="planting"][data-id="{second}"]')
    page.wait_for_timeout(500)
    clicked = page.evaluate("id => ({ open: __fd.open(), view: LRFApp.state.view, sel: LRFApp.state.sel, ground: __fd.inGround(id) })", second)
    check("a press on a row goes where Enter would: the planting on the Map, on a day it is in its bed, picked",
          not clicked["open"] and clicked["view"] == "map" and (clicked["sel"] or {}).get("id") == second and clicked["ground"], clicked)

    # ── every crop Find lists opens on Crop data: those not in the plan as well as those in it ──
    every_crop = page.evaluate("LRFApp.state.engine.crops().map(c => ({ id: c.id, name: c.name, n: LRFApp.state.plan.plantings.filter(p => p.cropId === c.id).length })).sort((a, b) => a.name.localeCompare(b.name))")
    pick3 = lambda xs: [xs[i] for i in sorted({0, len(xs) // 2, len(xs) - 1})] if xs else []   # the first, a middle and the last
    crops = pick3([c for c in every_crop if not c["n"]]) + pick3([c for c in every_crop if c["n"]])
    missed = []
    for c in crops:
        page.evaluate("LRFCropView.state.show = 'ask'; LRFApp.setView('map')"); page.wait_for_timeout(100)   # a list narrowed before
        find(page, c["name"])
        if not enter_on(page, "crop", c["id"], 120):
            missed.append((c["name"], "not listed"))
            continue
        ok = page.evaluate("id => ({ v: LRFApp.state.view, cur: LRFCropView.state.cur, sheet: __fd.seen(document.querySelector('#cdSheet h2')), row: !!document.querySelector('#cdList [data-crop=\"' + id + '\"].on') })", c["id"])
        if not (ok["v"] == "assume" and ok["cur"] == c["id"] and ok["sheet"] and ok["row"]):
            missed.append((c["name"], c["n"], ok))
    page.screenshot(path=str(shots / "find-crop-not-in-plan.png"))
    check("a crop opens on Crop data with its row lit in the list, whatever the list was narrowed to: three not in the plan and three in it",
          not missed and len([c for c in crops if not c["n"]]) == 3 and len([c for c in crops if c["n"]]) == 3, {"missed": missed[:6], "crops": [c["name"] for c in crops]})

    # ── it only looks ──
    page.evaluate("LRFApp.setView('map')")
    check("every find and every jump left the plan byte for byte as it was, and added no step to Undo",
          page.evaluate("__fd.plan()") == plan0 and page.evaluate("__fd.undo()") == undo0, page.evaluate("__fd.undo()") - undo0)

    # ── the figure line: every planting's row against the Map's own days, crop by crop (all of a crop named are listed) ──
    used = page.evaluate("(() => { const e = LRFApp.state.engine; return [...new Set(LRFApp.state.plan.plantings.map(p => p.cropId))].map(id => ({ id, name: e.crop(id).name })); })()")
    seen_rows, wrong = {}, []
    for c in used:
        find(page, c["name"])
        if page.evaluate("!!document.querySelector('[data-hook=\"find-all\"]')"):
            page.click(hook("find-all")); page.wait_for_timeout(80)
        for r in page.evaluate("__fd.rows()"):
            if r["group"] == "planting":
                seen_rows[r["id"]] = r["name"]
    page.keyboard.press("Escape")
    unlisted = [pid for pid in shown if pid not in seen_rows]
    wrong = [(pid, seen_rows[pid], o["text"]) for pid, o in shown.items() if pid in seen_rows and seen_rows[pid] != o["text"]]
    check("every planting the Map shows is listed when its crop is named, with its bed and the first and last day the Map shows it there (“stays planted” for a stand still there a year on)",
          not wrong and not unlisted, {"wrong": wrong[:5], "n wrong": len(wrong), "unlisted": unlisted[:5], "listed": len(seen_rows), "shown": len(shown)})
    # a stand: its row says it stays planted, and its crop with December finds it, as the Map has it in its bed then
    stand = next((pid for pid, o in shown.items() if o["stays"] and 11 in o["months"]), None)
    rows = []
    if stand:
        sc = page.evaluate("id => LRFApp.state.engine.crop(LRFApp.state.engine.planting(id).cropId).name", stand)
        page.set_viewport_size({"width": 1280, "height": 720})
        rows = find(page, f"{sc.split(' (')[0]} december")
        page.screenshot(path=str(shots / "find-stand-december-1280x720.png"))
        page.keyboard.press("Escape")
        page.set_viewport_size({"width": int(os.environ.get("WIDTH", "1707")), "height": 960})
    check("a stand's row says it stays planted, and its crop with December finds it", bool(stand) and "stays planted" in shown[stand]["text"].lower() and any(r["id"] == stand for r in rows), stand)
    # a crop and a month: exactly that crop's plantings the Map shows that month, for a crop of each kind of space
    kinds = page.evaluate("""(() => { const e = LRFApp.state.engine, P = LRFApp.state.plan, by = {};
      for (const p of P.plantings) { const c = e.crop(p.cropId), k = e.spaceKind(e.bedOf(p.bedId)) + (e.standKey(p) ? ' stand' : ''); (by[k] = by[k] || {})[c.id] = (by[k][c.id] || 0) + 1; }
      // the crop's name as words, as a grower types it ("micro amaranth", "raspberry perennial stand")
      return Object.entries(by).map(([k, cs]) => { const id = Object.entries(cs).sort((a, b) => b[1] - a[1])[0][0]; return { kind: k, id, name: e.crop(id).name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join(' ') }; }); })()""")
    month_wrong = []
    for k in kinds:
        theirs = {pid for pid, o in shown.items() if o["crop"] == k["id"]}
        for m in range(12):
            want_m = {pid for pid in theirs if m in shown[pid]["months"]}
            find(page, f"{k['name']} {MONTHS[m]}")
            got = {r["id"] for r in open_all(page, "planting") if r["group"] == "planting"}
            if got != want_m:
                month_wrong.append((k["name"], MONTHS[m], len(got), len(want_m), sorted(got ^ want_m)[:2]))
    page.keyboard.press("Escape")
    # a group cut short ends in the row that opens the rest: never "type more" where nothing more can be typed (review of #128)
    find(page, f"{kinds[0]['name']} {MONTHS[5]}")
    cut = page.evaluate("__fd.groups()")
    check("a group cut short ends in a row that opens the rest, and nothing says to type more",
          any(g["all"] for g in cut) and all(g["all"] or g["n"] <= 8 for g in cut) and not page.evaluate("/type more/i.test(document.querySelector('[data-hook=\"find-list\"]').textContent)"), cut)
    page.keyboard.press("Escape")
    check("a crop with a month lists exactly that crop's plantings the Map shows that month (the rest opened by its row), for a crop of each kind of space (bed, tower, bench, containers, stand)",
          not month_wrong and {"bed", "tower", "bench"} <= {k["kind"] for k in kinds} and any(k["kind"].endswith("stand") for k in kinds), {"wrong": month_wrong[:6], "kinds": [k["kind"] for k in kinds]})

    # ── a variety or a crop named: all of its plantings ──
    many = page.evaluate("""(() => { const P = LRFApp.state.plan, n = new Map(); for (const p of P.plantings) if (p.varietyId) n.set(p.varietyId, (n.get(p.varietyId) || 0) + 1);
      const best = [...n.entries()].filter(([id, k]) => k > 8 && k <= 40).sort((a, b) => b[1] - a[1])[0]; const v = best && P.varieties.find(x => x.id === best[0]); return v ? { id: v.id, name: v.name, n: best[1] } : null; })()""")
    order, expect, last_seen = [], [], False
    if many:
        page.set_viewport_size({"width": 1280, "height": 720})
        rows = find(page, many["name"])
        order = [r["id"] for r in rows if r["group"] == "planting"]
        expect = sorted(pid for pid, o in shown.items() if o["variety"] == many["id"])
        now = page.evaluate("+LRFApp.state.date")
        keys = [from_today(shown, now)(pid) for pid in order if pid in shown]
        page.screenshot(path=str(shots / "find-variety-many-1280x720.png"))
        page.keyboard.press("End"); page.wait_for_timeout(100)
        last_seen = page.evaluate("__fd.seen(document.querySelector('[data-hook=\"find-row\"][aria-selected=\"true\"]'))")
        page.keyboard.press("Escape")
        page.set_viewport_size({"width": int(os.environ.get("WIDTH", "1707")), "height": 960})
    check("a variety named whole lists every one of its plantings (more than eight), from the day in hand, the last reachable in the card's own scroll",
          bool(many) and sorted(order) == expect and len(keys) == len(order) and keys == sorted(keys) and last_seen, [many, len(order), len(expect), keys == sorted(keys), last_seen])
    big = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine, n = new Map(); for (const p of P.plantings) n.set(p.cropId, (n.get(p.cropId) || 0) + 1);
      const [id, k] = [...n.entries()].sort((a, b) => b[1] - a[1])[0]; return { id, name: e.crop(id).name, n: k }; })()""")
    find(page, big["name"])
    first40 = len([r for r in page.evaluate("__fd.rows()") if r["group"] == "planting"])
    has_all = page.evaluate("!!document.querySelector('[data-hook=\"find-all\"]')")
    if has_all:
        page.click(hook("find-all")); page.wait_for_timeout(150)
    every = {r["id"] for r in page.evaluate("__fd.rows()") if r["group"] == "planting"}
    page.keyboard.press("Escape")
    theirs = {pid for pid, o in shown.items() if o["crop"] == big["id"]}
    check("a crop named whole with more than forty plantings lists forty and a row that opens the rest, every one of them",
          big["n"] > 40 and first40 == 40 and has_all and theirs <= every, [big, first40, has_all, len(every), len(theirs)])

    # ── matching ──
    words = subject["name"].split()
    shout = subject["name"].upper().replace("A", "Á", 1).replace("E", "É", 1)
    variants = {"case and accents": shout, "word order": " ".join(reversed(words)) if len(words) > 1 else subject["name"],
                "the start of a later word": " ".join(w[:3] for w in words[1:]) + " " + words[0][:3] if len(words) > 1 else subject["name"][:3]}
    got = {k: (lambda rs: next((r["id"] for r in rs if r["group"] == "variety"), None))(find(page, q)) for k, q in variants.items()}
    check("matching forgives case and accents and word order, and matches the start of any word", len(words) > 1 and all(v == subject["id"] for v in got.values()), [variants, got])
    cm = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine, S = __fd.shown();
      for (const c of e.crops().filter(c => /^[A-Za-z]+$/.test(c.name) && !/s$/i.test(c.name)).sort((a, b) => a.name.localeCompare(b.name))) {
        const ps = P.plantings.filter(p => p.cropId === c.id && S[p.id]), inJuly = ps.filter(p => S[p.id].months.includes(6));
        if (inJuly.length >= 2 && inJuly.length < ps.length && inJuly.length <= 8) return { name: c.name, ids: inJuly.map(p => p.id).sort() }; }
      return null; })()""")
    got_ids = sorted(r["id"] for r in find(page, f"which beds have {cm['name'].lower()}s in July") if r["group"] == "planting") if cm else []
    check("“which beds have <crop>s in July” lists exactly that crop's plantings the Map shows in July (a plural and a question forgiven)", bool(cm) and got_ids == cm["ids"], cm and [cm, got_ids])
    berry = page.evaluate("(() => { const c = LRFApp.state.engine.crops().find(c => /^[A-Za-z]+y$/.test(c.name.split(' ')[0]) && c.name.split(' ')[0].length > 3); return c ? { id: c.id, q: c.name.split(' ')[0].slice(0, -1) + 'ies' } : null; })()")
    plural = [r["id"] for r in find(page, berry["q"]) if r["group"] == "crop"] if berry else []
    check("a plural in -ies finds the crop named in -y", bool(berry) and berry["id"] in plural, [berry, plural])
    # a figure or a letter among other words is a whole word, and matches a bed's name: "<garden> <bed>" lists that bed and its plantings
    bedq = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine; for (const b of P.beds) { const g = e.gardenOf(b);
      if (g && e.spaceKind(b) === 'bed' && /^\\d$/.test(String(b.bed)) && P.plantings.filter(p => p.bedId === b.id).length >= 2 && P.beds.some(x => x.gardenId === g.id && x.id !== b.id && String(x.bed).startsWith(String(b.bed))))
        { const first = g.name.toLowerCase().split(' ')[0]; if (g.name.split(' ').length < 2 || (P.gardens || []).some(o => o.id !== g.id && o.name.toLowerCase().split(/[^a-z0-9]+/).some(w => w.startsWith(first)))) continue;
          return { id: b.id, q: g.name.toLowerCase() + ' ' + b.bed, q2: first + ' ' + b.bed, ps: P.plantings.filter(p => p.bedId === b.id).map(p => p.id).sort() }; } } return null; })()""")
    rows = find(page, bedq["q"]) if bedq else []
    rows2 = find(page, bedq["q2"]) if bedq else []   # the figure not where the name has it ("south 5" for South Field · 5): still that number whole
    check("“<garden> <bed>”, the bed a single figure, lists that bed and its plantings and no bed whose number only starts so; and so does the garden's first word with the figure",
          bool(bedq) and all([r["id"] for r in rs if r["group"] == "bed"] == [bedq["id"]] and sorted(r["id"] for r in rs if r["group"] == "planting") == bedq["ps"] for rs in (rows, rows2)), [bedq, [(r["group"], r["name"]) for r in rows][:8], [(r["group"], r["name"]) for r in rows2][:8]])
    tw = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine; const t = P.beds.find(b => e.isTower(b) && P.beds.some(o => o.id !== b.id && e.isTower(o) && String(o.bed) === String(b.bed) && o.gardenId !== b.gardenId));
      return t ? { id: t.id, q: LRFApp.bedLabel(t).replace(' · Tower', ''), garden: e.gardenOf(t).name } : null; })()""")
    rows = find(page, tw["q"]) if tw else []
    check("a garden's name and a tower's number, a single letter among them (“Tower Line A 3”), list that tower alone, no other garden's",
          bool(tw) and [r["id"] for r in rows if r["group"] == "bed"] == [tw["id"]] and all(r["name"].startswith(tw["garden"] + " ") for r in rows if r["group"] == "planting"), [tw, [(r["group"], r["name"]) for r in rows][:6]])
    # a crop planted in a garden whose name ends in a letter ("House A") and in another as well: "where is a <crop>" is the whole crop
    qc = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine, ends = b => / a$/i.test(LRFApp.bedLabel(b).split(' · ')[0]);
      for (const c of e.crops().filter(c => /^[A-Za-z]+$/.test(c.name))) { const ps = P.plantings.filter(p => p.cropId === c.id && e.bedOf(p.bedId));
        const inA = ps.filter(p => ends(e.bedOf(p.bedId))).length; if (inA && inA < ps.length) return { id: c.id, name: c.name.toLowerCase().replace(/s$/, ''), all: ps.map(p => p.id).sort(), inA }; } return null; })()""")
    asked, plain = [], []
    if qc:
        asked = find(page, "where is a " + qc["name"]); asked_ps = sorted(r["id"] for r in open_all(page, "planting") if r["group"] == "planting")
        plain = find(page, qc["name"]); plain_ps = sorted(r["id"] for r in open_all(page, "planting") if r["group"] == "planting")
    check("a question that holds a letter some name holds (“where is a <crop>”, with a garden named “… A” that grows it) finds the crop and every planting of it, as the crop's name alone does: the letter is part of a name only where it follows the word before it there",
          bool(qc) and any(r["kind"] == "crop" and r["id"] == qc["id"] for r in asked) and asked_ps == plain_ps == qc["all"], qc and [qc["name"], qc["inA"], len(qc["all"]), len(asked_ps), len(plain_ps)])
    check("the first row of a question is what it asks for: “where is a <crop>” leads with the crop, as the crop's name alone does (a question word passed over adds nothing to a row's rank)",
          bool(qc) and bool(asked) and bool(plain) and asked[0]["kind"] == "crop" and asked[0]["id"] == qc["id"] and plain[0]["id"] == qc["id"], qc and [qc["name"], [(r["kind"], r["name"]) for r in asked][:3]])
    # a garden whose name ends in a letter, asked for with that letter the last thing typed: its plantings and no other garden's
    gl = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine; for (const g of P.gardens || []) { if (!/ [a-z]$/i.test(g.name)) continue;
      const beds = new Set(P.beds.filter(b => b.gardenId === g.id).map(b => b.id)), ps = P.plantings.filter(p => beds.has(p.bedId) && e.bedOf(p.bedId) && e.calc(p)).map(p => p.id).sort();
      const letter = g.name.slice(-1).toLowerCase(), words = s => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), stem = words(g.name).slice(0, -1);
      // a planting elsewhere that the letter, read as the start of a word, would let in: every other word of the garden's name is in its place, and a word of its name starts with the letter
      const other = P.plantings.some(p => { const b = e.bedOf(p.bedId); if (!b || beds.has(p.bedId) || !e.calc(p)) return false; const place = words(LRFApp.bedLabel(b)), all = [...place, ...words(LRFApp.cropLabel(p))];
        return stem.every(s => place.some(w => w.startsWith(s))) && all.some(w => w.length > 1 && w.startsWith(letter)); });
      if (ps.length && ps.length <= 40 && other) return { q: 'show me ' + g.name.toLowerCase(), ids: ps, name: g.name }; } return null; })()""")
    got_gl = None
    if gl:
        find(page, gl["q"])
        got_gl = sorted(r["id"] for r in open_all(page, "planting") if r["group"] == "planting")
    check("a garden named with a letter (“show me house b”), the letter the last thing typed, lists that garden's plantings and no other's: a letter that stands where a name has it is that letter whole, not the start of a word",
          bool(gl) and got_gl == gl["ids"], gl and [gl["q"], len(gl["ids"]), got_gl and len(got_gl)])
    # "bed <n>": the bed of that number before the towers of that number
    bn = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine; for (const b of P.beds) { if (e.spaceKind(b) !== 'bed' || !e.gardenOf(b)) continue;
      if (P.beds.some(o => e.spaceKind(o) !== 'bed' && e.gardenOf(o) && String(o.bed) === String(b.bed))) return { n: String(b.bed), beds: P.beds.filter(o => e.spaceKind(o) === 'bed' && e.gardenOf(o) && String(o.bed) === String(b.bed)).map(o => o.id) }; } return null; })()""")
    bedrows = [r for r in find(page, "bed " + bn["n"]) if r["group"] == "bed"] if bn else []
    asks = {q: find(page, q + " " + bn["n"]) for q in ("take me to bed", "go to bed", "open bed", "show me bed", "find bed", "get me to bed")} if bn else {}
    check("a request to be taken there (“take me to bed <n>”, “go to bed <n>”, “open bed <n>”, “show me bed <n>”, “find bed <n>”, “get me to bed <n>”) leads with a bed of that number, however it is asked: not with a tower whose name a question word starts, and not with a variety one starts",
          bool(bn) and all(rows and rows[0]["group"] == "bed" and rows[0]["id"] in bn["beds"] for rows in asks.values()), bn and {q: [(r["group"], r["name"]) for r in rows][:2] for q, rows in asks.items()})
    check("“bed <n>”, where a bed and a tower share the number, lists the beds of that number before any tower: a thing's own kind counts for more than the word every space answers to",
          bool(bn) and len(bedrows) >= 1 and all(r["id"] in bn["beds"] for r in bedrows[:min(len(bn["beds"]), len(bedrows))]), bn and [bn, [(r["id"], r["name"]) for r in bedrows][:5]])
    # the word still being typed starts a name or a place, never the kind of place every planting is in ("bed")
    kp = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine, words = s => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      for (const c of e.crops().filter(c => /^[A-Za-z]+$/.test(c.name))) { const ps = P.plantings.filter(p => p.cropId === c.id);
        const hit = p => [...words(LRFApp.bedLabel(e.bedOf(p.bedId))), ...words(LRFApp.cropLabel(p))].some(w => w.startsWith('be'));
        const some = ps.filter(hit); if (some.length && some.length < ps.length) return { q: c.name.toLowerCase() + ' be', ids: some.map(p => p.id).sort() }; } return null; })()""")
    if kp:
        find(page, kp["q"])
        got_kp = sorted(r["id"] for r in open_all(page, "planting") if r["group"] == "planting")
    check("the word still being typed starts a name or a place, never the word “bed” every planting carries: “<crop> be” lists that crop where a name starts so",
          bool(kp) and got_kp == kp["ids"], kp and [kp, got_kp])
    counts = {}
    for q in ("in", "beds", "plantings", "spaces"):
        # a bed is found by "bed", which is what it is; the others hold the word only in a count of their detail
        counts[q] = [r["name"] for r in find(page, q) if r["kind"] in ("garden", "variety", "crop", "supplier") + (() if q == "beds" else ("bed",)) and not any(w.startswith(q) for w in fold(r["name"]).replace("·", " ").split())]
    check("the counts in a row's detail are not matched: “in”, “beds”, “plantings” and “spaces” find nothing by them", not any(counts.values()), counts)
    rows = find(page, "s")
    gs = page.evaluate("__fd.groups()")
    check("a single letter lists a few of each kind, each group cut short ending in the row that opens the rest", len(rows) <= 40 and any(g["all"] for g in gs) and all(g["n"] <= 8 for g in gs), gs)
    check("a single letter starts a word of the name of every row it lists (a planting's: what it is)",
          bool(rows) and all(any(w.startswith("s") for w in fold(r["detail"] if r["kind"] == "planting" else r["name"]).replace("·", " ").split()) for r in rows), [r["name"] for r in rows][:6])
    page.keyboard.press("Escape")

    # ── the index follows the plan, and is built again while the browser is idle ──
    big2 = page.evaluate("""id => { const P = LRFApp.state.plan, n = new Map(), old = new Set(P.varieties.find(v => v.id === id).name.toLowerCase().split(/\\s+/));
      for (const p of P.plantings) if (p.varietyId) n.set(p.varietyId, (n.get(p.varietyId) || 0) + 1);
      const vs = P.varieties.filter(v => v.id !== id && v.active !== false && !v.deleted && /\\s/.test(v.name) && !old.has(v.name.split(/\\s+/)[0].toLowerCase())).sort((a, b) => (n.get(b.id) || 0) - (n.get(a.id) || 0));
      return vs.length ? { id: vs[0].id, word: vs[0].name.split(/\\s+/)[0] } : null; }""", subject["id"])
    renamed = page.evaluate("""([id, name]) => { const v = LRFApp.state.plan.varieties.find(x => x.id === id); return LRFApp.commit('rename', [{ kind: 'variety', before: v, after: { ...v, name } }]); }""", [subject["id"], big2["word"] if big2 else "Quokka"])
    built_soon = page.evaluate("async () => { const was = LRFFind.built(); for (let i = 0; i < 40 && !LRFFind.built(); i++) await new Promise(r => setTimeout(r, 100)); return [was, LRFFind.built()]; }")
    rows = find(page, big2["word"] if big2 else "quokka")
    page.keyboard.press("Escape")
    page.evaluate("LRFApp.undo()")
    page.wait_for_timeout(200)
    varieties = [r["id"] for r in rows if r["group"] == "variety"]
    check("the index is dropped when the plan changes and built again while the browser is idle, before Find is opened: a variety renamed is found by its new name",
          renamed and built_soon == [False, True] and subject["id"] in varieties, [built_soon, rows[:3]])
    check("the whole name typed ranks first: a variety renamed to the first word of the variety planted most stands above it", bool(big2) and varieties[:1] == [subject["id"]] and big2["id"] in varieties, [big2, varieties[:4]])
    check("and after Undo the plan is as it was", page.evaluate("__fd.plan()") == plan0)
    # what was picked lately is held in memory only: after a reload there is nothing under Recent
    page.reload()
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    page.wait_for_timeout(400)
    page.evaluate(HELP)
    page.keyboard.press("Control+k")
    page.wait_for_timeout(200)
    check("nothing of the picks is stored: after a reload Find lists the views alone", [g["kind"] for g in page.evaluate("__fd.groups()")] == ["view"], page.evaluate("__fd.groups()"))
    page.keyboard.press("Escape")


def run_header(context):
    """The row of views with Water on, measured in the planner's own typefaces, with the find button in the header."""
    page = context.new_page()
    own_faces(page)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    page.wait_for_function("!document.getElementById('settleBadge').hidden && /^Saved/.test(document.getElementById('saveState').textContent.trim())", timeout=20000)

    def fits(width):
        page.set_viewport_size({"width": width, "height": 840})
        page.evaluate("async () => { await Promise.all([...document.fonts].map(f => f.load().catch(() => null))); await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }")
        return page.evaluate("""() => { const nav = document.querySelector('.views'), box = nav.getBoundingClientRect(), chip = document.getElementById('buildChip').getBoundingClientRect(), f = document.querySelector('[data-hook="find-open"]').getBoundingClientRect();
          const tabs = [...document.querySelectorAll('[data-hook="view-tab"]')].filter(b => !b.hidden), last = tabs.at(-1).getBoundingClientRect();
          return tabs.length === 10 && nav.scrollWidth <= nav.clientWidth && last.right <= box.right + 1 && chip.right <= box.left && f.width === 32 && f.left >= box.right && f.right <= innerWidth && f.top >= 0; }""")
    widths = {w: fits(w) for w in (1281, 1340, 1341, 1401, 1681, 1761, 1920)}
    page.set_viewport_size({"width": 1281, "height": 840})
    page.wait_for_timeout(200)
    page.screenshot(path=str(shots / "find-header-1281-water.png"), clip={"x": 0, "y": 0, "width": 1281, "height": 64})
    own = page.evaluate("""() => { const tab = document.querySelector('[data-hook="view-tab"]'), name = document.querySelector('.brand-name');
        return { faces: [...document.fonts].map(f => f.family.replace(/"/g, '') + ' ' + f.status).sort(), tab: document.fonts.check(getComputedStyle(tab).font) && /^"?Instrument Sans/.test(getComputedStyle(tab).fontFamily),
                 brand: /^"?Instrument Sans/.test(getComputedStyle(name).fontFamily) }; }""")
    check("the header is measured in the planner's own typeface", own["tab"] and own["brand"] and "Instrument Sans loaded" in own["faces"], own)
    check("with Water on and the find button in, the row of ten views fits at 1281, 1340, 1341, 1401, 1681, 1761 and 1920: its last tab in sight, the build's number not covered, the button whole beside it",
          all(widths.values()), widths)
    # Water turned off (on by default on a plan that holds no switch, #342): nine views, their names at the size the header gives them without the button
    page.evaluate("LRFApp.setFeature('water', false)")   # the farm's switch (#342)
    page.wait_for_function("/^Saved/.test(document.getElementById('saveState').textContent.trim())", timeout=20000)

    def room(width):
        page.set_viewport_size({"width": width, "height": 840})
        page.evaluate("async () => { await Promise.all([...document.fonts].map(f => f.load().catch(() => null))); await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }")
        return page.evaluate("""() => { const nav = document.querySelector('.views'), box = nav.getBoundingClientRect(), chip = document.getElementById('buildChip').getBoundingClientRect(), fb = document.querySelector('[data-hook="find-open"]'), f = fb.getBoundingClientRect();
          const tabs = [...document.querySelectorAll('[data-hook="view-tab"]')].filter(b => !b.hidden), last = tabs.at(-1).getBoundingClientRect(), acts = [...fb.parentElement.children].filter(x => x.getBoundingClientRect().width > 0).map(x => x.getBoundingClientRect());
          return { tabs: tabs.length, fits: nav.scrollWidth <= nav.clientWidth && last.right <= box.right + 1 && chip.right <= box.left && f.width === 32 && f.left >= box.right && f.right <= innerWidth,
                   size: getComputedStyle(tabs[0]).fontSize, gap: acts.length > 1 ? Math.round(acts[1].left - acts[0].right) : -1 }; }""")
    off = {w: room(w) for w in (1281, 1300, 1340, 1341)}
    check("with Water off and the find button in, the row of nine views fits at 1281, 1300, 1340 and 1341 with its names at 13 and the header's buttons 8 apart, as without the button: the button costs the header nothing but its own room",
          all(o["tabs"] == 9 and o["fits"] and o["size"] == "13px" and o["gap"] == 8 for o in off.values()), off)
    # #431 keyboard: Save menu Escape restores focus to #dataBtn; modal Escape restores focus to #buildChip; Escape over Find keeps page ? hint open until Find closes first
    page.locator("#dataBtn").click()
    page.wait_for_timeout(150)
    page.evaluate("document.getElementById('saveNowBtn').focus()")
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    menu_esc = page.evaluate("({ closed: document.getElementById('dataMenu').hidden, focus: document.activeElement && document.activeElement.id })")
    check("Escape closes the Save menu and returns focus to its button (#431)", menu_esc["closed"] and menu_esc["focus"] == "dataBtn", menu_esc)
    page.locator("#buildChip").click()
    page.wait_for_timeout(200)
    dlg_open = page.evaluate("!!document.querySelector('dialog[open]')")
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    dlg_esc = page.evaluate("({ closed: !document.querySelector('dialog[open]'), focus: document.activeElement && document.activeElement.id })")
    check("Escape closes a modal dialog and returns focus to its opener button (#431)", dlg_open and dlg_esc["closed"] and dlg_esc["focus"] == "buildChip", [dlg_open, dlg_esc])
    help_btn = page.locator("#mapView .map-tools .help-btn").first
    help_ok = help_btn.count() > 0
    both_open = {"find": False, "hint": False}
    after_first = {"find": False, "hint": False}
    after_second = True
    chg_open = {"chg": False, "hint": False}
    chg_first = {"chg": True, "hint": False}
    chg_second = True
    if help_ok:
        help_btn.click()
        page.wait_for_timeout(150)
        page.keyboard.press("Control+k")
        page.wait_for_timeout(200)
        both_open = page.evaluate("({ find: !!(document.querySelector('[data-hook=\"find\"]') && document.querySelector('[data-hook=\"find\"]').open), hint: [...document.querySelectorAll('.hint[role=\"note\"]')].some(c => c.isConnected && c.getClientRects().length) })")
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        after_first = page.evaluate("({ find: !!(document.querySelector('[data-hook=\"find\"]') && document.querySelector('[data-hook=\"find\"]').open), hint: [...document.querySelectorAll('.hint[role=\"note\"]')].some(c => c.isConnected && c.getClientRects().length) })")
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        after_second = page.evaluate("[...document.querySelectorAll('.hint[role=\"note\"]')].some(c => c.isConnected && c.getClientRects().length)")
        help_btn.click()
        page.wait_for_timeout(150)
        page.evaluate("LRFChanges.open()")
        page.wait_for_timeout(200)
        chg_open = page.evaluate("({ chg: !!(document.getElementById('changesDlg') && document.getElementById('changesDlg').open), hint: [...document.querySelectorAll('.hint[role=\"note\"]')].some(c => c.isConnected && c.getClientRects().length) })")
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        chg_first = page.evaluate("({ chg: !!(document.getElementById('changesDlg') && document.getElementById('changesDlg').open), hint: [...document.querySelectorAll('.hint[role=\"note\"]')].some(c => c.isConnected && c.getClientRects().length) })")
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        chg_second = page.evaluate("[...document.querySelectorAll('.hint[role=\"note\"]')].some(c => c.isConnected && c.getClientRects().length)")
    check("Escape closes Find or Changes without dismissing the page ? hint behind it, and a second Escape closes the hint (#431)",
          help_ok and both_open["find"] and both_open["hint"] and not after_first["find"] and after_first["hint"] and not after_second and chg_open["chg"] and chg_open["hint"] and not chg_first["chg"] and chg_first["hint"] and not chg_second,
          [help_ok, both_open, after_first, after_second, chg_open, chg_first, chg_second])
    # The existing phone layout keeps field work in place. A wider view is a separate, labelled choice.
    page.set_viewport_size({"width": 390, "height": 800})
    page.wait_for_timeout(400)
    page.evaluate(HELP)
    before = page.evaluate("[__fd.plan(), __fd.undo()]")
    button = page.locator(hook("find-open"))
    exposed = button.is_visible() and (button.bounding_box() or {}).get("width", 0) >= 44
    if exposed:
        button.click()
    ready = page.evaluate("__fd.open()")
    rows = find(page, "River, show me tomorrow’s field tasks") if ready else []
    went = enter_on(page, "action", "tasks:tomorrow:field", 250) if rows else False
    field = page.evaluate("""() => {
      const due = LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(LRFApp.today()), 1));
      return document.body.classList.contains('phone') && LRFApp.state.view === 'sow'
        && LRFSowView.where().day === due && LRFSowView.where().tab === 'field' && !__fd.open();
    }""")
    check("River takes a phone to tomorrow’s field work and keeps the phone layout",
          exposed and ready and went and field and before == page.evaluate("[__fd.plan(), __fd.undo()]"), rows)
    rows = find(page, "River, where do I record a harvest?") if ready else []
    went = enter_on(page, "action", "action:record-harvest", 250) if rows else False
    picking = page.evaluate("""() => document.body.classList.contains('phone')
        && !!document.querySelector('dialog[open][aria-label="Record a harvest"]')""")
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    check("a phone reaches the harvest form without recording a pick",
          went and picking and before == page.evaluate("[__fd.plan(), __fd.undo()]"), rows)
    rows = find(page, "River take me to nursery supplies") if ready else []
    holds = page.evaluate("document.body.classList.contains('phone')")
    went = enter_on(page, "action", "nursery:supplies", 300) if rows else False
    opened = page.evaluate("""() => !document.body.classList.contains('phone') && LRFApp.state.view === 'trays'
        && LRFTraysView.tab() === 'supplies' && !__fd.open()""")
    check("a phone opens the full planner for supplies only after the grower chooses it",
          holds and went and opened and before == page.evaluate("[__fd.plan(), __fd.undo()]"), rows)
    page.close()


def run_actions(page):
    """Grower actions and buyer names (#756): open destinations without writing, sending or printing; isolate buyers per farm."""
    load(page)
    plan0, undo0 = page.evaluate("__fd.plan()"), page.evaluate("__fd.undo()")
    page.evaluate("(() => { window.__fdPrintCount = 0; window.print = () => { window.__fdPrintCount++; }; })()")

    # controls: North Field 1, Openings, and the flower crop Stock stay first
    nf = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine;
      const b = P.beds.find(x => e.spaceKind(x) === 'bed' && e.gardenOf(x) && /^north field$/i.test(e.gardenOf(x).name) && String(x.bed) === '1')
        || P.beds.find(x => e.spaceKind(x) === 'bed' && e.gardenOf(x));
      return b ? { id: b.id, q: e.gardenOf(b).name + ' ' + b.bed } : null; })()""")
    nf_rows = find(page, nf["q"]) if nf else []
    op_rows = find(page, "Openings")
    stock_crop = page.evaluate("(() => { const c = LRFApp.state.engine.crops().find(x => /^stock$/i.test(x.name)); return c ? c.id : null; })()")
    stock_rows = find(page, "Stock")
    page.keyboard.press("Escape")
    check("controls stay first: North Field 1, Openings, and the crop Stock (#756)",
          bool(nf) and bool(nf_rows) and nf_rows[0]["kind"] == "bed" and nf_rows[0]["id"] == nf["id"]
          and bool(op_rows) and op_rows[0]["kind"] == "view" and op_rows[0]["id"] == "view:openings"
          and bool(stock_crop) and bool(stock_rows) and stock_rows[0]["kind"] == "crop" and stock_rows[0]["id"] == stock_crop,
          {"nf": nf_rows[:2], "op": op_rows[:2], "stock": stock_rows[:3]})

    # Record harvest -> opens existing harvest form on Tasks; "harvest" keeps Forecast first with Record harvest as alternative
    page.evaluate("LRFApp.setView('map')")
    rh_rows = find(page, "Record harvest")
    rh_first = bool(rh_rows) and rh_rows[0]["kind"] == "action" and rh_rows[0]["id"] == "action:record-harvest"
    rh_go = enter_on(page, "action", "action:record-harvest", 250)
    rh_open = page.evaluate("""(() => { const d = document.querySelector('dialog[open][aria-label="Record a harvest"]');
      return { view: LRFApp.state.view, open: !!d, focus: !!d && d.contains(document.activeElement), prints: window.__fdPrintCount }; })()""")
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    rh_esc = page.evaluate("({ closed: !document.querySelector('dialog[open]'), focus: document.activeElement && document.activeElement.dataset.hook })")
    harv_rows = find(page, "harvest")
    page.keyboard.press("Escape")
    check("Record harvest opens the existing harvest form on Tasks without recording, and “harvest” preserves Forecast and Record harvest (#756)",
          rh_first and rh_go and rh_open == {"view": "sow", "open": True, "focus": True, "prints": 0}
          and rh_esc == {"closed": True, "focus": "task-pick"} and bool(harv_rows) and harv_rows[0]["id"] == "view:harvest"
          and any(r["id"] == "action:record-harvest" for r in harv_rows),
          {"rh_rows": rh_rows[:3], "rh_open": rh_open, "rh_esc": rh_esc, "harv_rows": [(r["kind"], r["id"]) for r in harv_rows[:5]]})

    # Buyer demand -> opens Weekly buyer demand on Forecast without saving
    page.evaluate("LRFApp.setView('map')")
    bd_rows = find(page, "buyer demand")
    bd_first = bool(bd_rows) and bd_rows[0]["kind"] == "action" and bd_rows[0]["id"] == "action:buyer-demand"
    bd_go = enter_on(page, "action", "action:buyer-demand", 250)
    bd_open = page.evaluate("""(() => { const d = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
      return { view: LRFApp.state.view, open: !!d, focus: !!d && d.contains(document.activeElement), prints: window.__fdPrintCount }; })()""")
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    bd_esc = page.evaluate("({ closed: !document.querySelector('dialog[open]'), focus: document.activeElement && document.activeElement.dataset.hook })")
    check("buyer demand opens Weekly buyer demand on Forecast with focus inside and Escape returns focus (#756)",
          bd_first and bd_go and bd_open == {"view": "harvest", "open": True, "focus": True, "prints": 0}
          and bd_esc == {"closed": True, "focus": "fc-buyers"},
          {"bd_rows": bd_rows[:3], "bd_open": bd_open, "bd_esc": bd_esc})

    # Crew sheet -> field and nursery print choices, never starts printing
    page.evaluate("LRFApp.setView('seeds')")
    cs_rows = find(page, "crew sheet")
    cs_ids = [r["id"] for r in cs_rows if r["kind"] == "action"]
    cs_field_go = enter_on(page, "action", "action:print-crew", 250)
    cs_field = page.evaluate("""(() => { const b = document.getElementById('crewPrintMap');
      return { view: LRFApp.state.view, visible: !!b && !b.hidden, focus: document.activeElement === b, prints: window.__fdPrintCount }; })()""")
    find(page, "crew sheet")
    cs_nursery_go = enter_on(page, "action", "action:print-week-list", 300)
    cs_nursery = page.evaluate("""(() => { const b = document.querySelector('[data-hook="crew-print-bench"]');
      return { view: LRFApp.state.view, tab: LRFTraysView.tab(), visible: !!b && b.getClientRects().length > 0, focus: document.activeElement === b, prints: window.__fdPrintCount }; })()""")
    check("crew sheet lists field and nursery print choices and focuses each print button without starting a print job (#756)",
          bool(cs_rows) and cs_rows[0]["id"] == "action:print-crew" and "action:print-week-list" in cs_ids
          and cs_field_go and cs_field == {"view": "map", "visible": True, "focus": True, "prints": 0}
          and cs_nursery_go and cs_nursery == {"view": "trays", "tab": "week", "visible": True, "focus": True, "prints": 0},
          {"cs_ids": cs_ids, "cs_field": cs_field, "cs_nursery": cs_nursery})

    # Print -> available print choices (Map, Nursery, Tasks, plus printable preview dialogs), never calls window.print()
    page.evaluate("LRFApp.setView('map')")
    pr_rows = find(page, "print")
    pr_ids = [r["id"] for r in pr_rows if r["kind"] == "action"]
    pr_week_go = enter_on(page, "action", "action:print-week", 250)
    pr_week = page.evaluate("""(() => { const b = document.getElementById('wkPrint');
      return { view: LRFApp.state.view, visible: !!b && b.getClientRects().length > 0, focus: document.activeElement === b, prints: window.__fdPrintCount }; })()""")
    find(page, "print")
    pr_sow_go = enter_on(page, "action", "action:print-sowing-report", 300)
    pr_sow = page.evaluate("""(() => { const b = document.querySelector('[data-hook="tray-map-print"]'), any = document.querySelector('#trWrap .nu-print button:not(:disabled)');
      return { view: LRFApp.state.view, tab: LRFTraysView.tab(), visible: !!b && b.getClientRects().length > 0, focus: document.activeElement === (b && !b.disabled ? b : any), prints: window.__fdPrintCount }; })()""")
    find(page, "print")
    pr_share_go = enter_on(page, "action", "action:list-to-send", 250)
    pr_share = page.evaluate("""(() => { const d = document.querySelector('#hvShare[open]');
      return { view: LRFApp.state.view, open: !!d, focus: !!d && d.contains(document.activeElement), prints: window.__fdPrintCount }; })()""")
    page.keyboard.press("Escape"); page.wait_for_timeout(150)
    find(page, "print")
    pr_order_go = enter_on(page, "action", "action:order-sheet", 250)
    pr_order = page.evaluate("""(() => { const d = document.querySelector('#orderDlg[open]');
      return { view: LRFApp.state.view, open: !!d, focus: !!d && d.contains(document.activeElement), prints: window.__fdPrintCount }; })()""")
    page.keyboard.press("Escape"); page.wait_for_timeout(150)
    check("print lists available print choices and opens each destination without calling window.print (#756)",
          {"action:print-crew", "action:print-week-list", "action:print-sowing-report", "action:print-week", "action:list-to-send", "action:order-sheet"} <= set(pr_ids)
          and pr_week_go and pr_week == {"view": "sow", "visible": True, "focus": True, "prints": 0}
          and pr_sow_go and pr_sow == {"view": "trays", "tab": "week", "visible": True, "focus": True, "prints": 0}
          and pr_share_go and pr_share == {"view": "harvest", "open": True, "focus": True, "prints": 0}
          and pr_order_go and pr_order == {"view": "seeds", "open": True, "focus": True, "prints": 0},
          {"pr_ids": pr_ids, "pr_week": pr_week, "pr_sow": pr_sow, "pr_share": pr_share, "pr_order": pr_order})

    # Seed stock -> opens Seed inventory (Seeds List tab) above flower varieties of Stock
    page.evaluate("LRFApp.setView('seeds')"); page.wait_for_timeout(200)
    page.click('[data-sd-tab="gallery"]'); page.wait_for_timeout(150)
    page.fill("#sdSearch", "zzzz"); page.wait_for_timeout(150)
    page.evaluate("LRFApp.setView('map')")
    ss_rows = find(page, "Seed stock")
    ss_first = bool(ss_rows) and ss_rows[0]["kind"] == "action" and ss_rows[0]["id"] == "action:seed-stock"
    ss_go = enter_on(page, "action", "action:seed-stock", 300)
    ss_there = page.evaluate("""(() => { const tab = document.querySelector('[data-sd-tab="list"]'), tbl = document.querySelector('[data-hook="seeds-table"]'), box = document.getElementById('sdSearch');
      return { view: LRFApp.state.view, listPressed: tab && tab.getAttribute('aria-pressed'), tableShown: !!tbl && !tbl.hidden, query: box && box.value, focus: document.activeElement === box, prints: window.__fdPrintCount }; })()""")
    check("Seed stock ranks above Stock flower varieties and opens Seed inventory (Seeds List) with search cleared (#756)",
          ss_first and ss_go and ss_there == {"view": "seeds", "listPressed": "true", "tableShown": True, "query": "", "focus": True, "prints": 0},
          {"ss_rows": [(r["kind"], r["id"], r["name"]) for r in ss_rows[:4]], "ss_there": ss_there})

    # River previews a recount, then opens the real variety. Nothing goes to Recent, the seed ledger or Undo.
    page.evaluate("LRFApp.setView('map')")
    river_before = page.evaluate("[JSON.stringify(LRFApp.inventoryNow()), LRFFind.recent()]")
    river_rows = find(page, "River count 30 seeds Sable Sprite")
    river_go = enter_on(page, "river", "river-0", 400)
    river_open = page.evaluate("""() => {
      const v = LRFApp.state.plan.varieties.find(v => v.name === 'Sable Sprite');
      return LRFApp.state.view === 'seeds' && !!v &&
        document.querySelector('[data-hook="seed-card"]')?.dataset.variety === v.id;
    }""")
    check("River previews a count and opens the matching variety without changing stock or remembering the draft",
          len(river_rows) == 2 and "30" in river_rows[0]["name"] and river_go and river_open
          and river_before == page.evaluate("[JSON.stringify(LRFApp.inventoryNow()), LRFFind.recent()]")
          and page.evaluate("__fd.plan()") == plan0 and page.evaluate("__fd.undo()") == undo0, river_rows)

    # The same destination lookup works from the other views. It stages a choice and never navigates on its own.
    route = page.evaluate("""() => {
      const current = LRFApp.state.view;
      const nav = query => LRFFind.river.call('find_destination', { query }).choices;
      const tabs = [...document.querySelectorAll('[data-hook="view-tab"]')].filter(b => !b.hidden);
      const misses = tabs.filter(b => !nav('River, take me to ' + b.textContent.trim()).some(t =>
        t.id === 'view:' + b.dataset.viewBtn || (b.dataset.viewBtn === 'sow' && t.id === 'tasks:today:all')));
      const bed = nav("River, take me to " + LRFApp.bedLabel(LRFApp.state.plan.beds[0]));
      const stale = LRFFind.river.call('find_destination', { query: 'Seeds', save: true });
      return { misses: misses.map(b => b.dataset.viewBtn), same: current === LRFApp.state.view, stale: stale.status,
        named: bed.some(r => r.kind === 'bed' && !r.go), today: nav('What do I need to do today?')[0]?.id };
    }""")
    check("River resolves every visible planner tab, a named bed and today's list without executing a tool",
          route == {"misses": [], "same": True, "stale": "invalid", "named": True, "today": "tasks:today:all"}, route)
    page.evaluate("LRFApp.setView('map')")
    staged = page.evaluate("LRFFind.ask('Show me nursery supplies')")
    entered = enter_on(page, "action", "nursery:supplies", 250)
    nursery = page.evaluate("LRFApp.state.view === 'trays' && LRFTraysView.tab() === 'supplies'")
    back = find(page, "River, go back")
    returned = enter_on(page, "view", "view:map", 250)
    check("River opens Nursery at Supplies and goes back to the previous page",
          staged and entered and nursery and returned and page.evaluate("LRFApp.state.view === 'map'"), back)
    page.evaluate("LRFFind.ask('River, show me live trays')")
    page.evaluate("__fd.tab('trays').hidden = true")
    page.keyboard.press("Enter")
    held = page.evaluate("__fd.open() && LRFApp.state.view === 'map' && !__fd.rows().length")
    page.evaluate("__fd.tab('trays').hidden = false")
    page.keyboard.press("Escape")
    check("a hidden destination drops out between asking and choosing", held)
    ai = page.evaluate("""async () => {
      const routes = [{ id: 'view:map', name: 'Map' }];
      const model = answer => ({
        availability: async () => 'available',
        create: async () => ({ prompt: async () => JSON.stringify({ id: answer }), destroy() {} })
      });
      const suggest = (m, signal = new AbortController().signal) => LRFRiverNav.suggest(m, 'find a location', routes, signal);
      const cancel = new AbortController();
      const later = suggest(model('view:map'), cancel.signal);
      cancel.abort();
      let started = false;
      const offline = { availability: async () => 'downloadable', create: () => { started = true; } };
      return [await suggest(model('view:map')), await suggest(model('view:climate')), await later, await suggest(offline), started];
    }""")
    check("a model can only suggest an available destination and never starts a download", ai == ["view:map", None, None, None, False], ai)

    # Walk by a named bed, then by short follow-ups. Inputs are final transcripts from a local test double.
    walk = page.evaluate("""async () => {
      const engine = LRFApp.seenEngine();
      const beds = engine.plan.beds.filter(b => b.active !== false && engine.isSoilBed(b) && engine.gardenOf(b)?.active !== false);
      const garden = engine.gardenOf(beds[0]);
      const list = beds.filter(b => b.gardenId === garden.id).sort((a, b) => String(a.bed).localeCompare(String(b.bed), undefined, { numeric: true }));
      const resolve = (query, id) => LRFRiverWalk.resolve(query, engine, id, LRFApp.state.date);
      const first = resolve('Start a walk in ' + garden.name);
      const next = resolve('Next bed', first.id);
      const last = resolve('Next bed', list.at(-1).id);
      const back = resolve('Previous bed', next.id);
      const duplicate = beds.find(b => beds.some(other => b.id !== other.id && b.bed === other.bed));
      const ambiguous = duplicate && resolve('bed ' + duplicate.bed);
      LRFFind.ask('River, walk ' + garden.name);
      const row = document.querySelector('[data-hook="find-row"][data-kind="river"]');
      row?.click();
      const moved = __fd.open() && __fd.rows()[0]?.id === next.id;
      LRFFind.close(true);
      let heard = '', local = false, done = false, mic;
      class Speech {
        get processLocally() { return local; }
        set processLocally(on) { local = on; }
        start() { mic = this; }
        abort() {}
        static async available() { return 'available'; }
      }
      const supported = await LRFRiverWalk.supported(Speech);
      const stop = LRFRiverWalk.listen(Speech, q => { heard = q; return ''; }, () => { done = true; });
      await Promise.resolve();
      const result = Object.assign([{ transcript: 'Next bed' }], { isFinal: true });
      mic.onresult({ resultIndex: 0, results: [result] });
      mic.onend();
      stop();
      return [first.id === list[0].id, next.id === list[1].id, back.id === first.id, !last.id && !!last.message,
        !!ambiguous && !ambiguous.id, !resolve('Next bed', null).id, moved, supported && local && done && heard === 'Next bed'];
    }""")
    check("a walk follows bed numbers, needs a clear location and ends at the garden boundary without changing the plan",
          all(walk) and page.evaluate("__fd.plan()") == plan0 and page.evaluate("__fd.undo()") == undo0, walk)

    # Active buyer name (Corner Bistro) -> opens existing Weekly buyer demand view while Accounts (#713) is unavailable
    buyer = page.evaluate("""(() => { const cs = (LRFApp.state.plan.customers || []).filter(c => c && c.active !== false && !c.deleted && c.name);
      const cb = cs.find(c => /corner bistro/i.test(c.name)) || cs[0]; return cb ? { id: cb.id, name: cb.name } : null; })()""")
    page.evaluate("LRFApp.setView('map')")
    cb_rows = find(page, buyer["name"]) if buyer else []
    cb_first = bool(buyer) and bool(cb_rows) and cb_rows[0]["kind"] == "buyer" and cb_rows[0]["name"] == buyer["name"]
    cb_go = enter_on(page, "buyer", cb_rows[0]["id"], 250) if cb_first else False
    cb_open = page.evaluate("""(() => { const d = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
      return { view: LRFApp.state.view, open: !!d, focus: !!d && d.contains(document.activeElement), prints: window.__fdPrintCount }; })()""")
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    check("an active buyer name (Corner Bistro) ranks first and opens Weekly buyer demand without a dead link (#756)",
          bool(buyer) and cb_first and cb_go and cb_open == {"view": "harvest", "open": True, "focus": True, "prints": 0},
          {"buyer": buyer, "cb_rows": cb_rows[:3], "cb_open": cb_open})

    # Accessibility: inaccessible destinations hidden when their view tab is hidden
    page.evaluate("document.querySelector('[data-view-btn=\"sow\"]').hidden = true")
    hid_rows = find(page, "Record harvest")
    page.keyboard.press("Escape")
    page.evaluate("document.querySelector('[data-view-btn=\"sow\"]').hidden = false")
    check("actions whose view is inaccessible are not listed in Find (#756)",
          not any(r["id"] == "action:record-harvest" for r in hid_rows), hid_rows[:3])

    # Every action and buyer jump left plan, undo, and print count untouched
    check("opening every grower action and buyer result leaves plan data, Undo, and print state unchanged (#756)",
          page.evaluate("__fd.plan()") == plan0 and page.evaluate("__fd.undo()") == undo0 and page.evaluate("window.__fdPrintCount") == 0,
          {"undo_diff": page.evaluate("__fd.undo()") - undo0, "prints": page.evaluate("window.__fdPrintCount")})

    # Farm isolation: switching plans never exposes the previous farm's buyers (including in Recent) or inactive accounts,
    # and a buyer with saved demand opens Weekly buyer demand on that product and week
    saved_slot = page.evaluate("""(() => {
      const next = JSON.parse(JSON.stringify(LRFApp.state.plan));
      next.customers = [
        { id: 'c-harbor', name: 'Harbor Cafe', kind: 'wholesale', share: 50, prices: {} },
        { id: 'c-retired', name: 'Retired Bistro', kind: 'wholesale', share: 0, active: false, prices: {} },
      ];
      const eng = LRFEngine.create(next, LRFLibrary);
      const m = LRFForecast.kept(eng, { year: LRFApp.planYear(), use: 'commercial' });
      const row = m.rows.find(r => r.total > 0);
      const wk = LRFForecast.periods(m, 'week')[20] || LRFForecast.periods(m, 'week')[0];
      next.lrfNext = next.lrfNext || {};
      if (row && wk) {
        next.lrfNext.buyerDemand = [{ id: JSON.stringify([wk.key, row.key, 'c-harbor']), buyerId: 'c-harbor', buyer: 'Harbor Cafe', week: wk.key, product: row.key, cropId: row.cropId, name: row.name, unit: row.unit, amount: 12 }];
      } else delete next.lrfNext.buyerDemand;
      LRFApp.state.plan = next;
      LRFApp.state.engine = eng;
      LRFApp.emit('plan');
      return row && wk ? { product: row.key, week: wk.key } : null;
    })()""")
    page.wait_for_timeout(150)
    rec_after = find(page, "")
    old_buyer = find(page, buyer["name"]) if buyer else []
    inactive_buyer = find(page, "Retired Bistro")
    new_buyer = find(page, "Harbor Cafe")
    hb_go = enter_on(page, "buyer", "buyer:c-harbor", 250)
    hb_open = page.evaluate("""(() => { const d = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
      if (!d) return null;
      const p = d.querySelector('select[aria-label="Demand product"]'), w = d.querySelector('select[aria-label="Demand week"]');
      const b = d.querySelector('input[aria-label="Buyer"]');
      return { product: p && p.value, week: w && w.value, buyer: b && b.value }; })()""")
    page.keyboard.press("Escape")
    check("switching farms drops the previous farm's buyers from search and Recent, hides inactive accounts, and opens saved buyer demand on its week (#756)",
          bool(buyer) and not any(r["kind"] == "buyer" and r["name"] == buyer["name"] for r in rec_after)
          and not old_buyer and not inactive_buyer
          and bool(new_buyer) and new_buyer[0]["kind"] == "buyer" and new_buyer[0]["name"] == "Harbor Cafe"
          and hb_go and bool(saved_slot) and hb_open == {"product": saved_slot["product"], "week": saved_slot["week"], "buyer": "Harbor Cafe"},
          {"rec_buyers": [r["name"] for r in rec_after if r["kind"] == "buyer"], "old": old_buyer[:2], "inactive": inactive_buyer[:2], "new": new_buyer[:2], "saved_slot": saved_slot, "hb_open": hb_open})


def run_touch_actions(context):
    """Touch selection where Find is available (tablet/desktop width with touch enabled, #756)."""
    page = context.new_page()
    load(page)
    page.evaluate("(() => { window.__fdPrintCount = 0; window.print = () => { window.__fdPrintCount++; }; })()")
    page.evaluate("__fd.tab('timeline').focus()")
    page.locator(hook("find-open")).tap()
    page.wait_for_timeout(150)
    opened = page.evaluate("__fd.open()")
    page.fill(hook("find-box"), "Record harvest")
    page.wait_for_timeout(100)
    row = page.locator(f'{hook("find-row")}[data-kind="action"][data-id="action:record-harvest"]')
    tapped = row.count() > 0
    if tapped:
        row.tap()
        page.wait_for_timeout(250)
    state = page.evaluate("""(() => { const d = document.querySelector('dialog[open][aria-label="Record a harvest"]');
      return { findOpen: __fd.open(), view: LRFApp.state.view, dlgOpen: !!d, prints: window.__fdPrintCount }; })()""")
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    check("touch opens Find and selects an action row cleanly where Find is available (#756)",
          opened and tapped and state == {"findOpen": False, "view": "sow", "dlgOpen": True, "prints": 0},
          {"opened": opened, "tapped": tapped, "state": state})
    page.close()


def run():
    chrome = os.environ.get("CHROME", "/usr/bin/google-chrome")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome, args=["--no-sandbox"])
        with browser.new_context(viewport={"width": int(os.environ.get("WIDTH", "1707")), "height": 960}) as context:
            run_page(context.new_page())
        with browser.new_context(viewport={"width": int(os.environ.get("WIDTH", "1707")), "height": 960}) as context:
            run_actions(context.new_page())
        with browser.new_context(viewport={"width": 1024, "height": 768}, has_touch=True) as context:
            run_touch_actions(context)
        with browser.new_context(viewport={"width": 1281, "height": 840}) as context:
            run_header(context)
        browser.close()


try:
    run()
except Exception as error:
    check("the checks ran to their end", False, str(error))
check("no page errors", not errors, errors)
print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": [r["name"] for r in failed], "details": failed}))
sys.exit(bool(failed))
