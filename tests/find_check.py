"""Find (js/find.js): one card that finds anything in the plan and takes the grower there, on the made-up farm, in a real browser.
usage: python3 -I find_check.py <app-or-site-dir> <shots-dir> [backup.zip]

The figure line: what Find lists is the plan as the planner itself holds it. Typing a variety the farm plants in three beds lists
that variety first under Varieties and its three plantings under Plantings, each with its bed and its dates as the engine reckons
them; a crop and a month list exactly the plantings of that crop in the ground that month. Enter on a planting shows the Map on a
day the engine has it in its bed, with that planting picked. Every jump leaves the plan byte for byte as it was and adds no step to
Undo. Opening is under 100 ms and each keystroke's results under 50 ms. Found by hooks throughout.
"""
import functools, http.server, json, os, sys, threading, unicodedata
from pathlib import Path
from playwright.sync_api import sync_playwright

target, shots = Path(sys.argv[1]), Path(sys.argv[2])
backup = sys.argv[3] if len(sys.argv) > 3 else None
shots.mkdir(parents=True, exist_ok=True)
REPO = Path(__file__).resolve().parent.parent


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


# the page's own helpers: the rows as Find draws them, and the plan as the planner holds it
HELP = """(() => {
  window.__fd = {
    open: () => !!document.querySelector('[data-hook="find"]') && document.querySelector('[data-hook="find"]').open,
    rows: () => [...document.querySelectorAll('[data-hook="find-row"]')].map(r => ({ kind: r.dataset.kind, id: r.dataset.id, group: r.closest('[data-hook="find-group"]').dataset.kind,
      name: r.querySelector('[data-hook="find-name"]').textContent, detail: r.querySelector('[data-hook="find-detail"]').textContent, word: r.querySelector('[data-hook="find-word"]').textContent,
      on: r.getAttribute('aria-selected') === 'true', pic: !!r.querySelector('[data-hook="find-pic"] img'), domId: r.id })),
    groups: () => [...document.querySelectorAll('[data-hook="find-group"]')].map(g => ({ kind: g.dataset.kind, n: g.querySelectorAll('[data-hook="find-row"]').length,
      label: (document.getElementById(g.getAttribute('aria-labelledby')) || {}).textContent || '', more: (g.querySelector('[data-hook="find-more"]') || {}).textContent || '' })),
    plan: () => JSON.stringify(LRFApp.state.plan),
    undo: () => LRFApp.state.undo.length,
    when: p => { const e = LRFApp.state.engine, r = e.calc(p), end = r.actualClear || r.last; return LRFUI.span(r.field, end); },
    inGround: (id, d) => { const e = LRFApp.state.engine, p = e.planting(id); return !!p && e.cropsAt(p.bedId, d || LRFApp.state.date).some(r => r.planting.id === id); },
    seen: el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; },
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
    """Open Find with nothing in it, type, and give the rows."""
    if not page.evaluate("__fd.open()"):
        page.keyboard.press("Control+k")
        page.wait_for_timeout(120)
    page.fill(hook("find-box"), text)
    page.wait_for_timeout(80)
    return page.evaluate("__fd.rows()")


def enter_on(page, kind, id_):
    """Arrow down to the row of this thing, then Enter. False when it is not listed."""
    rows = page.evaluate("__fd.rows()")
    at = next((i for i, r in enumerate(rows) if r["kind"] == kind and r["id"] == id_), None)
    if at is None:
        page.keyboard.press("Escape")
        return False
    for _ in range(at):
        page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    page.wait_for_timeout(500)
    return True


def run_page(page):
    load(page)
    plan0, undo0 = page.evaluate("__fd.plan()"), page.evaluate("__fd.undo()")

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
      const root = getComputedStyle(document.documentElement), back = getComputedStyle(d, '::backdrop');
      return { tag: d.tagName, modal: d.matches(':modal'), label: d.getAttribute('aria-label'), corner: s.borderTopLeftRadius, shadow: s.boxShadow, float: root.getPropertyValue('--shadow-float').trim(), blur: s.backdropFilter + ' ' + back.backdropFilter, backdrop: back.backgroundColor,
        role: box.getAttribute('role'), named: box.getAttribute('aria-label'), auto: box.getAttribute('aria-autocomplete'), expanded: box.getAttribute('aria-expanded'), list: list && list.getAttribute('role'), listHook: list && list.dataset.hook,
        active: box.getAttribute('aria-activedescendant'), groups: [...list.querySelectorAll('[role="group"]')].every(g => (document.getElementById(g.getAttribute('aria-labelledby')) || {}).textContent),
        options: [...list.querySelectorAll('[role="option"]')].length, picked: [...list.querySelectorAll('[role="option"][aria-selected="true"]')].map(o => o.id) }; })()""")
    shadow_ok = look["shadow"].replace(" ", "") != "none" and "0.28" in look["shadow"]
    check("Find is the floating card: a modal dialog named Find, corner 20, the strong shadow, no blur and a clear backdrop",
          look["tag"] == "DIALOG" and look["modal"] and look["label"] == "Find" and look["corner"] == "20px" and shadow_ok and "blur" not in look["blur"] and look["backdrop"] in ("rgba(0, 0, 0, 0)", "transparent"), look)
    check("its box is a labelled combobox that owns a listbox; the row in hand is the one active descendant, the only option selected; each group is labelled",
          look["role"] == "combobox" and look["named"] and look["auto"] == "list" and look["expanded"] == "true" and look["list"] == "listbox" and look["listHook"] == "find-list"
          and look["options"] > 0 and look["picked"] == [look["active"]] and look["groups"], look)

    # ── with nothing typed: the views, as the header names them (Water while its tab shows), and Openings ──
    tabs = page.evaluate("[...document.querySelectorAll('[data-hook=\"view-tab\"]')].filter(b => !b.hidden).map(b => b.textContent.trim())")
    empty = page.evaluate("({ groups: __fd.groups(), rows: __fd.rows() })")
    page.screenshot(path=str(shots / "find-empty.png"))
    check("with nothing typed it lists the views the header shows, and Openings, under Views; nothing under Recent yet",
          [g["kind"] for g in empty["groups"]] == ["view"] and [r["name"] for r in empty["rows"]] == tabs + ["Openings"] and all(r["word"] == "View" for r in empty["rows"]), [tabs, empty])
    page.keyboard.press("Escape")
    page.evaluate("localStorage.setItem('lrf.water', '1'); LRFApp.emit && LRFApp.emit('plan')")
    water = page.evaluate("!document.querySelector('[data-view-btn=\"water\"]').hidden")
    if water:
        find(page, "")
        with_water = [r["name"] for r in page.evaluate("__fd.rows()")]
        check("with Water on, Water is among the views", "Water" in with_water, with_water)
        page.keyboard.press("Escape")
    else:
        check("with Water on, Water is among the views", False, "the Water tab could not be shown")

    # ── the worked example: a variety planted in three beds ──
    subject = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine, by = new Map();
      for (const p of P.plantings) if (p.varietyId) { if (!by.has(p.varietyId)) by.set(p.varietyId, []); by.get(p.varietyId).push(p); }
      const live = P.varieties.filter(v => v.active !== false && !v.deleted && v.name);
      for (const v of live.slice().sort((a, b) => a.name.localeCompare(b.name))) { const ps = by.get(v.id) || []; if (ps.length === 3 && new Set(ps.map(p => p.bedId)).size === 3 && ps.every(p => e.calc(p)))
        return { id: v.id, name: v.name, plantings: ps.map(p => ({ id: p.id, bed: LRFApp.bedLabel(e.bedOf(p.bedId)), when: __fd.when(p), field: +e.calc(p).field })).sort((a, b) => a.field - b.field), others: live.filter(x => x.id !== v.id).map(x => x.name) }; }
      return null; })()""")
    check("the made-up farm has a variety planted in three beds, three plantings in all", bool(subject), subject)
    if not subject:
        return
    # its first letters, as far as no other variety's name starts so
    n = fold(subject["name"])
    prefix = next((subject["name"][:i] for i in range(1, len(n) + 1) if not any(fold(o).startswith(n[:i]) for o in subject["others"])), subject["name"])
    page.evaluate("document.querySelector('[data-view-btn=\"timeline\"]').focus()")
    page.keyboard.press("Control+k")
    page.wait_for_timeout(150)
    opening_ms = page.evaluate("LRFFind.timing().open")
    times = typed(page, prefix)
    rows, groups = page.evaluate("__fd.rows()"), page.evaluate("__fd.groups()")
    order = [g["kind"] for g in groups]
    first_variety = next((r for r in rows if r["group"] == "variety"), None)
    mine = [r for r in rows if r["group"] == "planting" and r["id"] in {p["id"] for p in subject["plantings"]}]
    lead = [r["id"] for r in rows if r["group"] == "planting"][:3]
    want = [{"id": p["id"], "detail": f'{p["bed"]} · {p["when"]}'} for p in subject["plantings"]]
    check("typing a variety's first letters lists it first under Varieties, above Plantings, with its photograph",
          bool(first_variety) and first_variety["id"] == subject["id"] and first_variety["word"] == "Variety" and first_variety["pic"] and "variety" in order and "planting" in order and order.index("variety") < order.index("planting"),
          {"typed": prefix, "order": order, "first": first_variety})
    check("its three plantings lead the Plantings, earliest first, each with its bed and its dates as the engine reckons them, and its photograph",
          lead == [p["id"] for p in subject["plantings"]] and [{"id": r["id"], "detail": r["detail"]} for r in mine] == want and all(r["pic"] and r["word"] == "Planting" for r in mine), [lead, mine, want])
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
      shown: (() => { const b = document.querySelector('#map [data-bed="' + LRFApp.state.engine.planting(id).bedId + '"]'); return !!b && __fd.seen(b); })() })""", second)
    check("Enter on a planting: the Map, on a day the planting is in its bed, with that planting picked and its card open, the bed in sight",
          not there["open"] and there["view"] == "map" and (there["sel"] or {}).get("type") == "planting" and (there["sel"] or {}).get("id") == second and there["ground"] and there["card"] == "planting" and there["shown"], there)
    page.screenshot(path=str(shots / "find-map-after-enter.png"))
    # a planting not in its bed on the day in hand moves the day to one it is; one that is keeps the day
    page.evaluate("id => { const r = LRFApp.state.engine.calc(LRFApp.state.engine.planting(id)); LRFApp.setDate(LRFEngine.addDays(r.field, -40)); }", second)
    find(page, subject["name"])
    enter_on(page, "planting", second)
    moved = page.evaluate("id => ({ ground: __fd.inGround(id), day: LRFEngine.d2s(LRFApp.state.date) })", second)
    # a day in the middle of its time in the bed, not its first: kept as it is
    middle = page.evaluate("""id => { const e = LRFApp.state.engine, p = e.planting(id), r = e.calc(p), end = r.actualClear || r.last;
      for (let n = Math.floor(LRFEngine.dayDiff(end, r.field) / 2); n > 0; n--) { const d = LRFEngine.addDays(r.field, n); if (__fd.inGround(id, d)) { LRFApp.setDate(d); return LRFEngine.d2s(d); } } return null; }""", second)
    find(page, subject["name"])
    enter_on(page, "planting", second)
    kept = page.evaluate("LRFEngine.d2s(LRFApp.state.date)")
    check("the day moves only when the planting is not in its bed on the day in hand", moved["ground"] and bool(middle) and middle != moved["day"] and kept == middle, [moved, middle, kept])
    # a planting started in the nursery: its dates are its days in the bed, not its sowing
    raised = page.evaluate("""(() => { const e = LRFApp.state.engine; for (const c of e.crops().slice().sort((a, b) => a.name.localeCompare(b.name))) {
      const ps = LRFApp.state.plan.plantings.filter(p => p.cropId === c.id && e.calc(p)); if (ps.length >= 2 && ps.length <= 8 && ps.some(p => { const r = e.calc(p); return r.sow && +r.sow !== +r.field; }))
        return { name: c.name, want: ps.map(p => ({ id: p.id, detail: LRFApp.bedLabel(e.bedOf(p.bedId)) + ' · ' + __fd.when(p) })).sort((a, b) => a.id < b.id ? -1 : 1) }; } return null; })()""")
    shown = sorted(({"id": r["id"], "detail": r["detail"]} for r in find(page, raised["name"]) if r["group"] == "planting"), key=lambda x: x["id"]) if raised else []
    page.keyboard.press("Escape")
    check("a planting started in the nursery is listed with its days in the bed, as the engine reckons them", bool(raised) and shown == raised["want"], [raised, shown])

    # Ctrl+K again: an empty box, the planting just opened first under Recent; Esc gives the focus back
    page.evaluate("document.querySelector('[data-view-btn=\"seeds\"]').focus()")
    page.keyboard.press("Control+k")
    page.wait_for_timeout(200)
    again = page.evaluate("({ box: document.querySelector('[data-hook=\"find-box\"]').value, groups: __fd.groups(), rows: __fd.rows() })")
    check("opened again, the box is empty and the planting just opened stands first under Recent, above the views",
          again["box"] == "" and [g["kind"] for g in again["groups"]][:2] == ["recent", "view"] and again["groups"][0]["label"] == "Recent" and again["rows"][0]["id"] == second and again["rows"][0]["on"], again["groups"])
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    back = page.evaluate("({ open: __fd.open(), focus: document.activeElement && document.activeElement.dataset.viewBtn, sel: LRFApp.state.sel })")
    kept_lists = page.evaluate("""id => [localStorage, sessionStorage].some(st => Object.keys(st).some(k => /find|recent/i.test(k) || (st.getItem(k) || '').includes('planting ' + id)))""", second)
    check("nothing of the picks is put in the browser's storage", not kept_lists)
    check("Esc closes Find and gives the focus back to where it was, and the pick stays", not back["open"] and back["focus"] == "seeds" and (back["sel"] or {}).get("id") == second, back)

    # ── the keys: ⌘K, and "/" where no box has the focus; in a box "/" is typed; on Seeds "/" stays the page's own ──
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
    page.evaluate("LRFApp.setView('map')")

    # ── where each kind goes ──
    eng_pick = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine, used = new Map(); for (const p of P.plantings) used.set(p.bedId, (used.get(p.bedId) || 0) + 1);
      const bed = P.beds.find(b => e.spaceKind(b) === 'bed' && used.get(b.id) && e.gardenOf(b)); const g = e.gardenOf(bed);
      const crop = e.crops().slice().sort((a, b) => b.name.localeCompare(a.name)).find(c => P.plantings.some(p => p.cropId === c.id) && !e.crops().some(o => o.id !== c.id && o.name.toLowerCase().startsWith(c.name.toLowerCase())));
      const v = P.varieties.find(v => v.active !== false && !v.deleted && v.supplier && P.plantings.some(p => p.varietyId === v.id));
      return { bed: { id: bed.id, q: 'bed ' + g.name + ' ' + bed.bed }, garden: { id: g.id, q: g.name }, crop: { id: crop.id, q: crop.name }, variety: { id: v.id, crop: v.cropId, q: v.name }, supplier: { q: v.supplier, id: 'supplier:' + v.supplier.normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase() } }; })()""")
    # a filter and a search on Seeds that would hide the variety, set before the jump
    page.evaluate("LRFApp.setView('seeds')"); page.wait_for_timeout(300)
    page.fill("#sdSearch", ""); page.wait_for_timeout(200)
    # every crop's group collapsed (Codex on #128: a supplier's varieties must not stay hidden in them), then a search that hides all
    page.evaluate("(b => { if (b && /Collapse/.test(b.textContent)) b.click(); })(document.querySelector('[data-hook=\"seeds-fold\"]'))"); page.wait_for_timeout(200)
    folded = page.evaluate("(b => !!b && /Expand/.test(b.textContent))(document.querySelector('[data-hook=\"seeds-fold\"]'))")
    page.fill("#sdSearch", "zzzz"); page.wait_for_timeout(200)
    page.evaluate("LRFApp.setView('map')")
    went = {}
    for kind in ("bed", "garden", "crop", "variety", "supplier"):
        t = eng_pick[kind]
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
          crop: (r => r && __fd.seen(r))(document.querySelector('#ahBody [data-crop="' + t.id + '"]')), mode: LRFAssume.mode() + ' ' + LRFAssume.way(),
          variety: (r => r && __fd.seen(r) && document.activeElement === r)(document.querySelector('#seedsView [data-variety="' + t.id + '"]')),
          card: (c => !!c && __fd.seen(c.querySelector('h2, h3') || c))(document.querySelector('[data-hook="seed-card"][data-variety="' + t.id + '"]')),
          search: (document.getElementById('sdSearch') || {}).value,
          rows: [...document.querySelectorAll('#seedsView [data-variety]')].filter(r => r.offsetHeight > 0).map(r => r.dataset.variety) })""", t)}
        if kind == "garden":
            page.wait_for_timeout(500)
            went[kind]["framed"] = page.evaluate("""id => { const e = LRFApp.state.engine, m = document.getElementById('map').getBoundingClientRect();
              const mine = LRFApp.state.plan.beds.filter(b => b.gardenId === id).map(b => document.querySelector('#map [data-bed="' + b.id + '"]')).filter(Boolean);
              return mine.length > 0 && mine.every(el => { const r = el.getBoundingClientRect(); return r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1; }); }""", t["id"])
    check("a bed's name with “bed” finds it first; Enter: the Map with that bed picked",
          went["bed"]["first"] and went["bed"]["view"] == "map" and (went["bed"]["sel"] or {}).get("type") == "bed" and went["bed"]["sel"]["id"] == eng_pick["bed"]["id"], went["bed"])
    check("a garden's name finds it first; Enter: the Map framed on that garden, from another garden it was out of sight in", went["garden"]["first"] and went["garden"]["view"] == "map" and went["garden"].get("framed") and went.get("garden-before") is False, [went["garden"], went.get("garden-before"), eng_pick["garden"]])
    check("a crop's name finds it first; Enter: its row on the Assumptions list, in sight",
          went["crop"]["first"] and went["crop"]["view"] == "assume" and went["crop"]["mode"] == "harvest list" and went["crop"]["crop"], went["crop"])
    check("a variety's name finds it first; Enter: Seeds at that variety, its row in sight and in hand and its card open, a search that hid it cleared",
          went["variety"]["first"] and went["variety"]["view"] == "seeds" and went["variety"]["variety"] and went["variety"].get("card") and went["variety"]["search"] == "", went["variety"])
    theirs = page.evaluate("q => LRFApp.state.plan.varieties.filter(v => v.active !== false && !v.deleted && String(v.supplier || v.source || '').toLowerCase().includes(q.toLowerCase())).map(v => v.id).sort()", eng_pick["supplier"]["q"])
    check("a supplier's name finds it first; Enter: Seeds with the supplier's name in its search box and every one of its varieties shown, the crops' groups collapsed before",
          folded and went["supplier"]["first"] and went["supplier"]["view"] == "seeds" and went["supplier"]["search"] == eng_pick["supplier"]["q"] and sorted(set(went["supplier"]["rows"])) == theirs, [folded, went["supplier"]["search"], len(went["supplier"]["rows"]), len(theirs)])
    page.fill("#sdSearch", ""); page.wait_for_timeout(100)
    for name, view in (("Timeline", "timeline"), ("Forecast", "harvest")):
        find(page, name.lower()[:4])
        rows = page.evaluate("__fd.rows()")
        enter_on(page, "view", "view:" + view)
        went[name] = {"first": bool(rows) and rows[0]["id"] == "view:" + view, "view": page.evaluate("LRFApp.state.view")}
    # a press on a row goes as Enter does (Codex on #128): the second planting of the worked example, by the mouse
    page.evaluate("LRFApp.setView('timeline'); LRFApp.select(null)")
    find(page, subject["name"])
    page.click(f'{hook("find-row")}[data-kind="planting"][data-id="{second}"]')
    page.wait_for_timeout(500)
    clicked = page.evaluate("id => ({ open: __fd.open(), view: LRFApp.state.view, sel: LRFApp.state.sel, ground: __fd.inGround(id) })", second)
    check("a press on a row goes where Enter would: the planting on the Map, on a day it is in its bed, picked",
          not clicked["open"] and clicked["view"] == "map" and (clicked["sel"] or {}).get("id") == second and clicked["ground"], clicked)
    find(page, "openings")
    enter_on(page, "view", "view:openings")
    went["Openings"] = page.evaluate("({ view: LRFApp.state.view, sheet: !!document.querySelector('[data-hook=\"openings-sheet\"][open]') })")
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    check("a view's first letters find it first; Enter opens it; Openings opens its list over the Timeline",
          all(went[n]["first"] and went[n]["view"] == v for n, v in (("Timeline", "timeline"), ("Forecast", "harvest"))) and went["Openings"] == {"view": "timeline", "sheet": True}, {k: went[k] for k in ("Timeline", "Forecast", "Openings")})

    # ── it only looks ──
    check("every find and every jump left the plan byte for byte as it was, and added no step to Undo",
          page.evaluate("__fd.plan()") == plan0 and page.evaluate("__fd.undo()") == undo0, page.evaluate("__fd.undo()") - undo0)

    # ── matching ──
    page.evaluate("LRFApp.setView('map')")
    words = subject["name"].split()
    shout = subject["name"].upper().replace("A", "Á", 1).replace("E", "É", 1)
    variants = {"case and accents": shout, "word order": " ".join(reversed(words)) if len(words) > 1 else subject["name"],
                "the start of a later word": " ".join(w[:3] for w in words[1:]) + " " + words[0][:3] if len(words) > 1 else subject["name"][:3]}
    got = {k: (lambda rs: next((r["id"] for r in rs if r["group"] == "variety"), None))(find(page, q)) for k, q in variants.items()}
    check("matching forgives case and accents and word order, and matches the start of any word", len(words) > 1 and all(v == subject["id"] for v in got.values()), [variants, got])
    # a crop and a month: exactly the plantings of that crop in the ground that month
    cm = page.evaluate("""(() => { const P = LRFApp.state.plan, e = LRFApp.state.engine, y = LRFApp.planYear();
      for (const c of e.crops().filter(c => /^[A-Za-z]+$/.test(c.name) && !/s$/i.test(c.name)).sort((a, b) => a.name.localeCompare(b.name))) {
        const ps = P.plantings.filter(p => p.cropId === c.id && e.calc(p)), from = new Date(y, 6, 1), to = new Date(y, 6, 31);
        const inJuly = ps.filter(p => { const r = e.calc(p), end = r.actualClear || r.last; return r.field <= to && end >= from; });
        if (inJuly.length >= 2 && inJuly.length < ps.length && inJuly.length <= 8) return { name: c.name, ids: inJuly.map(p => p.id).sort() }; }
      return null; })()""")
    if cm:
        rows = find(page, f"which beds have {cm['name'].lower()}s in July")
        got_ids = sorted(r["id"] for r in rows if r["group"] == "planting")
        more = [g["more"] for g in page.evaluate("__fd.groups()") if g["kind"] == "planting"]
    check("“which beds have <crop>s in July” lists exactly that crop's plantings in the ground in July (a plural and a question forgiven)",
          bool(cm) and got_ids == cm["ids"] and more == [""], cm and [cm, got_ids, more])
    # a plural in -ies (Codex on #128): a crop whose name ends in y, typed as its plural, finds it
    berry = page.evaluate("(() => { const c = LRFApp.state.engine.crops().find(c => /^[A-Za-z]+y$/.test(c.name.split(' ')[0]) && c.name.split(' ')[0].length > 3); return c ? { id: c.id, q: c.name.split(' ')[0].slice(0, -1) + 'ies' } : null; })()")
    plural = [r["id"] for r in find(page, berry["q"]) if r["group"] == "crop"] if berry else []
    check("a plural in -ies finds the crop named in -y", bool(berry) and berry["id"] in plural, [berry, plural])
    # an exact name ranks first: a crop whose name starts another crop's name, and a word that names both a crop and a variety
    both = page.evaluate("""(() => { const e = LRFApp.state.engine, crops = e.crops(), vs = LRFApp.state.plan.varieties.filter(v => v.active !== false && !v.deleted && v.name);
      const longer = crops.find(c => crops.some(o => o.id !== c.id && o.name.toLowerCase().startsWith(c.name.toLowerCase() + ' ')) && !/\\s/.test(c.name));
      // the made-up farm has no variety named as a crop is: the longest start of a word shared by a crop's name and a variety's stands for it
      const w = (() => { let best = null; for (const c of crops) for (const word of c.name.toLowerCase().split(/[^a-z]+/).filter(x => x.length >= 3)) for (let n = word.length; n >= 3; n--) { const f = word.slice(0, n);
        if (vs.some(v => v.name.toLowerCase().split(/[^a-z]+/).some(x => x.startsWith(f)))) { if (!best || f.length > best.q.length) best = { crop: c.id, q: f, name: c.name }; break; } } return best; })();
      return { longer: longer && { id: longer.id, q: longer.name }, w }; })()""")
    first_exact = find(page, both["longer"]["q"])[0] if both["longer"] else None
    rows_w = find(page, both["w"]["q"]) if both["w"] else []
    kinds_w = {r["group"] for r in rows_w}
    check("the whole name typed ranks first, before a name that only starts with it; a word that is both a crop's and a variety's lists both",
          bool(first_exact) and first_exact["id"] == both["longer"]["id"] and {"crop", "variety"} <= kinds_w, [both, first_exact, sorted(kinds_w)])
    # nonsense, and a single letter
    rows = find(page, "qqxzv")
    said = page.evaluate("(n => n && !n.hidden ? n.textContent : '')(document.querySelector('[data-hook=\"find-none\"]'))")
    status = page.evaluate("document.querySelector('[data-hook=\"find\"] [role=\"status\"]').textContent")
    check("nonsense lists nothing and says so in one line, to a screen reader too", not rows and "qqxzv" in said and said in status, [said, status])
    page.screenshot(path=str(shots / "find-nothing.png"))
    rows = find(page, "s")
    gs = page.evaluate("__fd.groups()")
    check("a single letter lists a few of each kind and counts the rest, no group longer than a screenful", len(rows) <= 40 and any(g["more"] for g in gs) and all(g["n"] <= 8 for g in gs), gs)
    check("a single letter starts a word of the name of every row it lists", rows and all(any(w.startswith("s") for w in fold(r["name"]).replace("·", " ").split()) for r in rows), [r["name"] for r in rows if not any(w.startswith("s") for w in fold(r["name"]).split())])
    page.keyboard.press("Escape")

    # ── the index follows the plan: a change made after Find first opened is found ──
    # renamed as the first word of the variety planted most, which shares no word with its old name: the whole name typed
    # stands first, above the variety planted most, whose name only starts with it
    big = page.evaluate("""id => { const P = LRFApp.state.plan, n = new Map(), old = new Set(P.varieties.find(v => v.id === id).name.toLowerCase().split(/\\s+/));
      for (const p of P.plantings) if (p.varietyId) n.set(p.varietyId, (n.get(p.varietyId) || 0) + 1);
      const vs = P.varieties.filter(v => v.id !== id && v.active !== false && !v.deleted && /\\s/.test(v.name) && !old.has(v.name.split(/\\s+/)[0].toLowerCase())).sort((a, b) => (n.get(b.id) || 0) - (n.get(a.id) || 0));
      return vs.length ? { id: vs[0].id, word: vs[0].name.split(/\\s+/)[0] } : null; }""", subject["id"])
    renamed = page.evaluate("""([id, name]) => { const v = LRFApp.state.plan.varieties.find(x => x.id === id); return LRFApp.commit('rename', [{ kind: 'variety', before: v, after: { ...v, name } }]); }""", [subject["id"], big["word"] if big else "Quokka"])
    rows = find(page, big["word"] if big else "quokka")
    page.keyboard.press("Escape")
    page.evaluate("LRFApp.undo()")
    page.wait_for_timeout(200)
    varieties = [r["id"] for r in rows if r["group"] == "variety"]
    check("the index is dropped when the plan changes: a variety renamed is found by its new name", renamed and subject["id"] in varieties, rows[:3])
    check("the whole name typed ranks first: a variety renamed to the first word of the variety planted most stands above it", bool(big) and varieties[:1] == [subject["id"]] and big["id"] in varieties, [big, varieties[:4]])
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
    page.evaluate("localStorage.setItem('lrf.water', '1')")
    page.reload()
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    page.wait_for_function("!document.getElementById('settleBadge').hidden && /^Saved/.test(document.getElementById('saveState').textContent.trim())", timeout=20000)

    def fits(width):
        page.set_viewport_size({"width": width, "height": 840})
        page.evaluate("async () => { await Promise.all([...document.fonts].map(f => f.load().catch(() => null))); await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }")
        return page.evaluate("""() => { const nav = document.querySelector('.views'), box = nav.getBoundingClientRect(), chip = document.getElementById('buildChip').getBoundingClientRect(), f = document.querySelector('[data-hook="find-open"]').getBoundingClientRect();
          const tabs = [...nav.querySelectorAll('[data-view-btn]')].filter(b => !b.hidden), last = tabs.at(-1).getBoundingClientRect();
          return tabs.length === 9 && nav.scrollWidth <= nav.clientWidth && last.right <= box.right + 1 && chip.right <= box.left && f.width === 32 && f.left >= box.right && f.right <= innerWidth && f.top >= 0; }""")
    widths = {w: fits(w) for w in (1281, 1401, 1681, 1761, 1920)}
    page.set_viewport_size({"width": 1281, "height": 840})
    page.wait_for_timeout(200)
    page.screenshot(path=str(shots / "find-header-1281-water.png"), clip={"x": 0, "y": 0, "width": 1281, "height": 64})
    own = page.evaluate("""() => { const tab = document.querySelector('.views [data-view-btn]'), name = document.querySelector('.brand-name');
        return { faces: [...document.fonts].map(f => f.family.replace(/"/g, '') + ' ' + f.status).sort(), tab: document.fonts.check(getComputedStyle(tab).font) && /^"?Instrument Sans/.test(getComputedStyle(tab).fontFamily),
                 brand: /^"?Bricolage Grotesque/.test(getComputedStyle(name).fontFamily) }; }""")
    check("the header is measured in the planner's own typefaces", own["tab"] and own["brand"] and len(own["faces"]) == 3 and all(f.endswith(" loaded") for f in own["faces"]), own)
    check("with Water on and the find button in, the row of nine views fits at 1281, 1401, 1681, 1761 and 1920: its last tab in sight, the build's number not covered, the button whole beside it",
          all(widths.values()), widths)
    # a phone: no button, and no Find
    page.set_viewport_size({"width": 390, "height": 800})
    page.wait_for_timeout(400)
    phone = page.evaluate("({ phone: document.body.classList.contains('phone'), shown: (b => !!b && b.getBoundingClientRect().width > 0)(document.querySelector('[data-hook=\"find-open\"]')) })")
    page.keyboard.press("Control+k")
    page.wait_for_timeout(150)
    check("on the phone's layout there is no find button and Ctrl+K opens nothing",
          phone["phone"] and not phone["shown"] and not page.evaluate("(d => !!d && d.open)(document.querySelector('[data-hook=\"find\"]'))"), phone)
    page.close()


def run():
    chrome = os.environ.get("CHROME", "/usr/bin/google-chrome")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome, args=["--no-sandbox"])
        with browser.new_context(viewport={"width": int(os.environ.get("WIDTH", "1707")), "height": 960}) as context:
            run_page(context.new_page())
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
