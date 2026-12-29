"""Openings (js/openings.js): every opening on the farm in one list, on the made-up farm, in a real browser, as a grower uses it.
usage: python3 -I openings_check.py <app-or-site-dir> <shots-dir> [backup.zip]

The figure line: the list holds exactly the openings the beds' own panels show, bed by bed (LRFSuccession.openings, one bed at a
time, as js/ahead.js finds the one it shows), with the same dates, days and feet: by default those where the panel offers something,
the rest one press away; and for each, the first three crops its panel
offers (LRFAhead.fitsIn), in the same order, with the same amounts. A crop planted from the list is the planting the panel's own
"Add planting" makes, nothing else moves, and one Undo gives the plan back exactly. Found by hooks throughout.
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import go, on_timeline, shown as choose   # what the Forecast shows, chosen from its head

target, shots = Path(sys.argv[1]), Path(sys.argv[2])
backup = sys.argv[3] if len(sys.argv) > 3 else None
shots.mkdir(parents=True, exist_ok=True)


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


# the page's own helpers, read in the page: the rows as the list draws them, and the openings as the beds' panels find them
HELP = """(() => {
  window.__op = {
    rows: () => [...document.querySelectorAll('[data-hook="openings-row"]')].map(r => ({ id: r.dataset.opening, bed: r.dataset.bed, from: r.dataset.from, to: r.dataset.to, days: +r.dataset.days, ft: +r.dataset.ft,
      fits: [...r.querySelectorAll('[data-hook="openings-fit"]')].map(f => ({ crop: f.dataset.crop, amount: (f.querySelector('[data-hook="openings-amount"]') || {}).textContent,
        revenue: (f.querySelector('[data-hook="openings-revenue"]') || {}).textContent, spare: (f.querySelector('[data-hook="openings-spare"]') || {}).textContent,
        short: !!f.querySelector('[data-hook="openings-short"]'), frost: !!f.querySelector('[data-hook="openings-frost"]') })), nofit: (r.querySelector('[data-hook="openings-nofit"]') || {}).textContent || '' })),
    byBed: () => { const e = LRFApp.state.engine; if (window.__op.kept && window.__op.kept.e === e) return window.__op.kept.all;
      const all = []; for (const b of LRFApp.state.plan.beds) all.push(...LRFSuccession.openings(e, { bedId: b.id, empty: true })); window.__op.kept = { e, all }; return all; },
    find: id => window.__op.byBed().find(o => o.id === id) || null,
    said: t => { const F = LRFForecast, a = F.amount(t.units, t.unit, F.groupOf(t.crop, t.unit, (LRFApp.state.plan.lrfNext || {}).groups)); return /\\d$/.test(a) ? a + ' each' : a; },
    money: n => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }),
    worth: t => { const e = LRFApp.state.engine; if (LRFForecast.useOf(e, t.p).personal) return 'personal'; const g = e.givenOf(t.p, t.r), w = g ? g.units * g.price : 0; return w >= 1 ? window.__op.money(w) : '—'; },
    list: () => document.querySelector('[data-hook="openings-sheet"] [role="list"]'),
    shown: () => !!document.querySelector('[data-hook="openings-sheet"][open]'),
  };
  return true;
})()"""


# a week of a crop is opened by its own cell; an empty week of a crop with weeks of none opens Successions instead, so there the week is asked for by name
PERIOD = """const period = (crop, from) => { const tr = document.querySelector(`#hvTable tr.np-fc-row[data-crop="${crop}"]`), td = tr && tr.querySelector(`[data-hook="fc-period"][data-from="${from}"]`); if (!td) return false;
      if ('none' in tr.dataset && !td.textContent.trim()) return LRFHarvestView.showPeriod({ key: LRFHarvestView.model().rows.find(r => r.cropId === crop).key, from: LRFEngine.s2d(from), to: LRFEngine.s2d(td.dataset.to) }) !== false;
      td.click(); return true; };"""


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


def press(page, selector, wait=250):
    el = page.query_selector(selector)
    if el:
        el.click()
        page.wait_for_timeout(wait)
    return bool(el)


def fill_all(page):
    """Scroll the list end to end, so every row has drawn what fits it (they are drawn as they come into view)."""
    page.evaluate("""async () => { const l = __op.list(); if (!l) return; for (let y = 0; y <= l.scrollHeight; y += Math.max(200, l.clientHeight - 40)) { l.scrollTop = y; await new Promise(r => setTimeout(r, 60)); } l.scrollTop = 0; await new Promise(r => setTimeout(r, 60)); }""")


def run_page(page):
    load(page)
    go(page, 'timeline')
    page.wait_for_timeout(500)
    plan0 = page.evaluate("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)")

    # ── reached from the menu of the Timeline's head ──
    on_timeline(page, hook("openings-open"), 600)
    check("a line in the menu of the Timeline's head opens the Openings list", page.evaluate("__op.shown()"))
    if not page.evaluate("__op.shown()"):
        return
    # from the defaults, whatever this browser kept: every kind of ground, 21 days, no crop, longest first
    press(page, hook("openings-kind") + '[data-kind="all"]'); press(page, hook("openings-days") + '[data-days="21"]'); press(page, hook("openings-order") + '[data-order="longest"]')
    press(page, hook("openings-crop-clear"))

    # ── the figure line: the list is the beds' own openings, bed by bed; by default those where the panel offers something ──
    # as it opens (nothing of Show them is kept by the browser): only where something fits
    rows = page.evaluate("__op.rows()")
    want = page.evaluate("""() => { const e = LRFApp.state.engine; return __op.byBed().filter(o => o.days >= 21).map(o => ({ id: o.id, bed: o.bed.id, from: LRFEngine.d2s(o.from), to: LRFEngine.d2s(o.to), days: o.days, ft: o.length,
      fits: LRFAhead.fitsIn(e, o).length > 0 })); }""")
    key = lambda x: (x["id"], x["bed"], x["from"], x["to"], x["days"], round(x["ft"], 2))
    got_keys, want_fit, want_all = sorted(map(key, rows)), sorted(key(w) for w in want if w["fits"]), sorted(map(key, want))
    figs = page.evaluate("({ count: document.querySelector('[data-hook=\"openings-count\"]').textContent, total: document.querySelector('[data-hook=\"openings-total\"]').textContent, rest: (document.querySelector('[data-hook=\"openings-rest\"]') || {}).textContent || '' })")
    press(page, hook("openings-rest"), 400)
    every = sorted(map(key, page.evaluate("__op.rows()")))
    check("the list holds exactly the openings the beds' own panels show, bed by bed (count, bed, dates, days, feet): at first those where the panel offers a crop, the rest by Show them",
          len(want_fit) > 20 and len(want_all) > len(want_fit) and got_keys == want_fit and every == want_all and figs["rest"] == "Show them",
          {"rows": len(got_keys), "want": len(want_fit), "all": [len(every), len(want_all)], "only list": [k for k in got_keys if k not in want_fit][:3], "only beds": [k for k in want_fit if k not in got_keys][:3], "rest": figs["rest"]})
    check("the head counts the openings with a crop that fits and all of them",
          figs["count"].replace(",", "") == str(len(want_fit)) and figs["total"].replace(",", "") == str(len(want_all)), [figs, len(want_fit), len(want_all)])

    # ── a row: the first three crops its panel offers, in its order, with its amounts (every opening shown, those where nothing fits too) ──
    fill_all(page)
    rows = page.evaluate("__op.rows()")
    expect = page.evaluate("""ids => { const e = LRFApp.state.engine, out = {}; for (const id of ids) { const o = __op.find(id); if (!o) continue;
      out[id] = LRFAhead.fitsIn(e, o).slice(0, 3).map(t => ({ crop: t.crop.id, amount: t.units > 0 ? __op.said(t) : '—', revenue: __op.worth(t), spare: LRFUI.num(Math.max(0, t.spare)), short: t.covered != null && t.covered < 0.25, frost: !!t.frost })); } return out; }""", [r["id"] for r in rows])
    wrong = [(r["id"], r["fits"], expect.get(r["id"])) for r in rows if r["fits"] != expect.get(r["id"])]
    with_three = sum(1 for r in rows if len(r["fits"]) == 3)
    check("each row shows the first three crops its opening's panel offers, in the same order, with the same amount, revenue, days to spare and marks",
          not wrong and with_three > 20, {"wrong": wrong[:2], "rows": len(rows), "with three": with_three})
    empty_rows = [r for r in rows if not expect.get(r["id"])]
    check("a row where nothing fits says so, and nothing about its length", empty_rows and all(r["nofit"] == "No crop fits here, on your crop list or in the library." for r in empty_rows), [len(empty_rows), {r["nofit"] for r in empty_rows}])
    check("each crop named in the list has its photograph", page.evaluate("[...document.querySelectorAll('[data-hook=\"openings-fit\"]')].every(f => !!f.querySelector('.thumb, img, canvas'))"))
    page.screenshot(path=str(shots / "openings-list.png"))
    # the same three, read from the opening's own panel on the page (on the Map: the Timeline's shorter card stands before it), for three openings
    page.evaluate("LRFApp.setView('map')")
    sample = [r for r in rows if len(r["fits"]) == 3][:3]
    agree = []
    for r in sample:
        page.evaluate("id => { const o = __op.find(id); LRFApp.select({ type: 'opening', id: o.id, bedId: o.bed.id }); }", r["id"])
        page.wait_for_timeout(250)
        agree.append(page.evaluate("[...document.querySelectorAll('.lrf-card:not(.leaving) [data-hook=gc-fit]')].slice(0, 3).map(b => b.dataset.crop)") == [f["crop"] for f in r["fits"]])
    check("the three are the first three chips of the opening's own panel", len(agree) == 3 and all(agree), agree)
    page.evaluate("LRFApp.select(null); LRFApp.setView('timeline')")

    # ── the filters ──
    press(page, hook("openings-kind") + '[data-kind="cover"]', 300)
    cover = page.evaluate("""() => { const e = LRFApp.state.engine, rows = __op.rows(); return { n: rows.length, kinds: [...new Set(rows.map(r => { const o = __op.find(r.id); return LRFTimeline.sectionOf(e, o.bed, o.garden); }))],
      want: __op.byBed().filter(o => o.days >= 21 && LRFTimeline.sectionOf(e, o.bed, o.garden) === 'cover').length, pill: document.querySelector('[data-hook="openings-kind"][data-kind="cover"] small').textContent }; }""")
    check("Greenhouses and tunnels keeps only that ground, as the Timeline's own pill sorts it", cover["n"] > 0 and cover["kinds"] == ["cover"] and cover["n"] == cover["want"] and cover["pill"] == str(cover["want"]), cover)
    press(page, hook("openings-kind") + '[data-kind="all"]', 200)
    press(page, hook("openings-days") + '[data-days="60"]', 300)
    least = page.evaluate("({ rows: __op.rows(), want: __op.byBed().filter(o => o.days >= 60).length })")
    check("At least 60 d keeps the openings of 60 days or more, every one of them", least["rows"] and all(r["days"] >= 60 for r in least["rows"]) and len(least["rows"]) == least["want"], [len(least["rows"]), least["want"]])
    sizes = [r["days"] * r["ft"] for r in least["rows"]]
    check("longest first: days × feet, most first", sizes == sorted(sizes, reverse=True) and len(set(sizes)) > 2, sizes[:8])
    press(page, hook("openings-order") + '[data-order="soonest"]', 300)
    firsts = [r["from"] for r in page.evaluate("__op.rows()")]
    check("soonest first: the first day open, earliest first", firsts == sorted(firsts) and firsts != [r["from"] for r in least["rows"]], firsts[:8])
    press(page, hook("openings-order") + '[data-order="longest"]', 200)
    press(page, hook("openings-days") + '[data-days="21"]', 300)

    # an empty state that says something true: the first ground and length with no opening, else a crop that fits none there
    empty = page.evaluate("""() => { const e = LRFApp.state.engine, all = __op.byBed(), kinds = ['cover', 'field'], least = [90, 60, 45, 30, 21];
      for (const k of kinds) for (const n of least) if (!all.some(o => o.days >= n && LRFTimeline.sectionOf(e, o.bed, o.garden) === k)) return { kind: k, n, crop: null };
      for (const c of LRFSuccession.candidates(e, false)) if (!all.some(o => o.days >= 90 && LRFTimeline.sectionOf(e, o.bed, o.garden) === 'cover' && LRFAhead.fitsIn(e, o, { cropId: c.id }).length)) return { kind: 'cover', n: 90, crop: c.name };
      return null; }""")
    if empty and empty["crop"]:
        page.fill(hook("openings-crop"), empty["crop"]); page.press(hook("openings-crop"), "Enter"); page.wait_for_timeout(300)
    if empty:
        press(page, hook("openings-kind") + f'[data-kind="{empty["kind"]}"]', 200); press(page, hook("openings-days") + f'[data-days="{empty["n"]}"]', 300)
    said = page.evaluate("(document.querySelector('[data-hook=\"openings-empty\"]') || {}).textContent || ''")
    where = {"cover": "in the greenhouses and tunnels", "field": "in the field"}.get((empty or {}).get("kind"), "?")
    check("with nothing to list it says plainly what is not there", bool(empty) and not page.evaluate("__op.rows().length") and f"of {empty['n']} days or more {where}" in said and (not empty["crop"] or said.startswith(empty["crop"])), [empty, said])
    press(page, hook("openings-crop-clear"), 200); press(page, hook("openings-kind") + '[data-kind="all"]', 200); press(page, hook("openings-days") + '[data-days="21"]', 300)

    # ── only where this crop fits ──
    crop = page.evaluate("""() => { const e = LRFApp.state.engine, all = __op.byBed(); for (const c of LRFSuccession.candidates(e, false).slice().sort((a, b) => a.name.localeCompare(b.name))) {
      const n = all.filter(o => LRFAhead.fitsIn(e, o, { cropId: c.id }).length).length; if (n > 3 && n < all.length) return { id: c.id, name: c.name, n }; } return null; }""")
    # typed as a grower types it: the start of its name, as far as it is the only crop that starts so
    if crop:
        crop["typed"] = page.evaluate("""c => { const names = LRFSuccession.candidates(LRFApp.state.engine, false).map(x => x.name.toLowerCase()), n = c.toLowerCase();
          for (let i = 3; i <= n.length; i++) { const p = n.slice(0, i); if (names.filter(x => x.startsWith(p)).length === 1) return c.slice(0, i); } return c; }""", crop["name"])
        page.fill(hook("openings-crop"), crop["typed"]); page.press(hook("openings-crop"), "Enter"); page.wait_for_timeout(400)
    only = page.evaluate("__op.rows()")
    want_ids = page.evaluate("c => { const e = LRFApp.state.engine; return __op.byBed().filter(o => LRFAhead.fitsIn(e, o, { cropId: c }).length).map(o => o.id).sort(); }", crop["id"]) if crop else []
    amounts = page.evaluate("""c => { const e = LRFApp.state.engine; return __op.rows().every(r => { const t = LRFAhead.fitsIn(e, __op.find(r.id), { cropId: c })[0]; return t && r.fits[0].amount === (t.units > 0 ? __op.said(t) : '—') && r.fits[0].revenue === __op.worth(t); }); }""", crop["id"]) if crop else False
    check("a crop typed in keeps only the openings it fits, every row then showing that crop with what it would give there",
          bool(crop) and sorted(r["id"] for r in only) == want_ids and all(len(r["fits"]) == 1 and r["fits"][0]["crop"] == crop["id"] for r in only) and amounts, [crop, len(only), len(want_ids)])
    page.screenshot(path=str(shots / "openings-one-crop.png"))
    # text that names no crop is not taken, and the box says again the crop the list is on
    page.fill(hook("openings-crop"), "zzzz"); page.press(hook("openings-crop"), "Enter"); page.wait_for_timeout(300)
    kept = page.evaluate("({ box: document.querySelector('[data-hook=\"openings-crop\"]').value, crop: LRFOpenings.view().cropId, rows: __op.rows().length })")
    check("text that names no crop is not taken: the box says again the crop the list is on, and the list stays on it",
          bool(crop) and kept["box"] == crop["name"] and kept["crop"] == crop["id"] and kept["rows"] == len(only), [crop, kept, len(only)])
    # a start several crops share is kept as typed, with a few words under the box, and the list stays as it was
    shared = page.evaluate("""() => { const names = LRFSuccession.candidates(LRFApp.state.engine, false).map(x => x.name.toLowerCase());
      for (const n of names) { const p = n.slice(0, 2); if (names.filter(x => x.startsWith(p)).length > 1 && !names.includes(p)) return p; } return null; }""")
    if shared:
        page.fill(hook("openings-crop"), shared); page.press(hook("openings-crop"), "Enter"); page.wait_for_timeout(300)
    amb = page.evaluate("({ box: document.querySelector('[data-hook=\"openings-crop\"]').value, note: (n => n && !n.hidden && n.offsetWidth > 0 ? n.textContent : '')(document.querySelector('[data-hook=\"openings-crop-note\"]')), crop: LRFOpenings.view().cropId, rows: __op.rows().length })")
    check("a start several crops share is kept as typed and the box says to pick one; the list stays as it was",
          bool(shared) and amb["box"] == shared and "pick one" in amb["note"] and amb["crop"] == (crop or {}).get("id") and amb["rows"] == len(only), [shared, amb])
    # the crop is chosen each time: Done, then the Timeline's button, and the list is on every crop again
    press(page, hook("openings-done"), 200); on_timeline(page, hook("openings-open"), 500)
    again = page.evaluate("({ crop: LRFOpenings.view().cropId, box: document.querySelector('[data-hook=\"openings-crop\"]').value })")
    check("after Done, the Timeline's button opens the list on no crop", bool(crop) and again["crop"] == "" and again["box"] == "", again)
    press(page, hook("openings-crop-clear"), 300)

    # ── a press on a row: the opening on the Timeline with its panel, and the way back to the list where it was left ──
    press(page, hook("openings-kind") + '[data-kind="field"]', 300)   # a filter chosen, then scrolled down, then the row
    page.evaluate("__op.list().scrollTop = 900")
    page.wait_for_timeout(200)
    at = page.evaluate("""() => { const l = __op.list(), top = l.getBoundingClientRect().top; const r = [...document.querySelectorAll('[data-hook="openings-row"]')].find(r => r.getBoundingClientRect().top > top + 20);
      return r ? { id: r.dataset.opening, scroll: l.scrollTop } : null; }""")
    if at:
        page.click(f'{hook("openings-row")}[data-opening="{at["id"]}"] {hook("openings-show")}')
        page.wait_for_timeout(600)
    there = page.evaluate("({ sheet: __op.shown(), view: LRFApp.state.view, sel: LRFApp.state.sel, back: (document.querySelector('[data-hook=\"opening-back\"]') || {}).textContent || '', drawn: !!document.querySelector('[data-hook=\"tl-space\"][data-bed=\"' + (LRFApp.state.sel || {}).bedId + '\"]') })")
    check("a press on a row shows that opening on the Timeline with its panel, whose way back says Openings",
          bool(at) and not there["sheet"] and there["view"] == "timeline" and (there["sel"] or {}).get("type") == "opening" and (there["sel"] or {}).get("id") == at["id"] and there["back"].endswith("Openings") and there["drawn"], [at, there])
    page.screenshot(path=str(shots / "openings-shown-on-timeline.png"))
    press(page, hook("opening-back"), 500)
    back = page.evaluate("({ sheet: __op.shown(), scroll: __op.list() && __op.list().scrollTop, field: (document.querySelector('[data-hook=\"openings-kind\"][data-kind=\"field\"]') || {}).ariaPressed })")
    check("the way back opens the list where it was left: its filter and its place", back["sheet"] and at and at["scroll"] > 0 and abs(back["scroll"] - at["scroll"]) <= 2 and back["field"] == "true", [back, at])
    press(page, hook("openings-kind") + '[data-kind="all"]', 300)
    # a crop looked at from a row, then the same row pressed again, opens the panel with nothing picked
    page.evaluate("__op.list().scrollTop = 0"); fill_all(page)
    again = page.evaluate("""() => { const f = document.querySelector('[data-hook="openings-row"] [data-hook="openings-fit"]'); if (!f) return null; const r = f.closest('[data-hook="openings-row"]');
      f.querySelector('button').click(); return { id: r.dataset.opening, crop: f.dataset.crop }; }""")
    page.wait_for_timeout(500)
    first = page.evaluate("(document.querySelector('.lrf-card:not(.leaving) [data-hook=gc-fit][aria-pressed=true]') || {}).dataset?.crop || null")
    press(page, hook("opening-back"), 500)
    if again:
        page.click(f'{hook("openings-row")}[data-opening="{again["id"]}"] {hook("openings-show")}')
        page.wait_for_timeout(500)
    second = page.evaluate("({ picked: [...document.querySelectorAll('.lrf-card:not(.leaving) [data-hook=gc-fit][aria-pressed=true]')].length, review: !!document.querySelector('.lrf-card:not(.leaving) [data-hook=gc-add]')?.checkVisibility(), sel: (LRFApp.state.sel || {}).id })")
    check("a crop's name opens the panel with that crop picked; the row's bed pressed after it opens the panel with nothing picked",
          bool(again) and first == again["crop"] and second["picked"] == 0 and not second["review"] and second["sel"] == again["id"], [again, first, second])
    press(page, hook("opening-back"), 400)

    # nothing of the plan moved by looking, and nothing of the list was put in the plan
    check("looking, filtering and showing change nothing in the plan, and the list's choices are kept by the browser, not the plan",
          page.evaluate("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)") == plan0 and "openings" not in json.dumps(json.loads(plan0).get("lrfNext") or {}) and page.evaluate("!!localStorage.getItem('lrf-next:openings')"))

    # ── Plant: the panel's own "Add planting", answered on the row, with Undo ──
    page.evaluate("__op.list().scrollTop = 0")
    fill_all(page)
    target_row = next((r for r in page.evaluate("__op.rows()") if r["fits"]), None)
    plant = None
    if target_row:
        crop_id, oid = target_row["fits"][0]["crop"], target_row["id"]
        before = page.evaluate("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)")
        # first, what the opening's own panel makes of it: picked there, "Add planting", taken back
        page.evaluate("__op.panel = null")
        press(page, hook("openings-done"), 200)
        page.evaluate("LRFApp.setView('map')")
        page.evaluate("id => { const o = __op.find(id); LRFApp.select({ type: 'opening', id: o.id, bedId: o.bed.id }); }", oid)
        page.wait_for_timeout(250)
        press(page, f'.lrf-card:not(.leaving) [data-hook="gc-fit"][data-crop="{crop_id}"]', 250)
        n0 = page.evaluate("LRFApp.state.plan.plantings.length")
        press(page, hook("gc-add"), 300)
        panel = page.evaluate("n => { const p = LRFApp.state.plan.plantings.slice(n); return p.length === 1 ? (({ id, ...rest }) => rest)(p[0]) : null; }", n0)
        page.evaluate("LRFApp.undo(); LRFApp.select(null); document.getElementById('toast').classList.remove('show')")
        page.wait_for_timeout(250)
        panel_back = page.evaluate("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)") == before
        # then from the list
        page.evaluate("LRFApp.setView('timeline')")
        on_timeline(page, hook("openings-open"), 500)
        fill_all(page)
        page.click(f'{hook("openings-row")}[data-opening="{oid}"] {hook("openings-plant")}[data-crop="{crop_id}"]')
        page.wait_for_timeout(400)
        plant = page.evaluate("""([n, before]) => { const all = LRFApp.state.plan.plantings, made = all.slice(n), old = JSON.parse(before).plantings;
          return { made: made.length === 1 ? (({ id, ...rest }) => rest)(made[0]) : made, others: JSON.stringify(all.slice(0, n)) === JSON.stringify(old),
            gone: !document.querySelector('[data-hook="openings-row"][data-opening="' + %s + '"]'), answer: (document.querySelector('[data-hook="openings-answer"]') || {}).textContent || '',
            toast: document.getElementById('toast').classList.contains('show'), saidElsewhere: [...document.querySelectorAll('[data-hook="panel-saved"]')].some(e => e.dataset.state === 'saved'), sheet: __op.shown() }; }""" % json.dumps(oid), [n0, before])
        check("Plant puts in the very planting the opening's panel's Add planting makes (bed, dates, feet, variety), and moves no other planting",
              panel is not None and panel_back and plant["made"] == panel and plant["others"], [panel, plant["made"], panel_back, plant["others"]])
        check("Plant is answered once, on the row, with Undo, and the list is drawn again without that opening",
              plant["gone"] and "Undo" in plant["answer"] and plant["sheet"] and not plant["toast"] and not plant["saidElsewhere"], plant)
        page.screenshot(path=str(shots / "openings-planted.png"))
        press(page, hook("openings-undo"), 400)
        undone = page.evaluate("b => ({ same: JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) === b, row: !!document.querySelector('[data-hook=\"openings-row\"][data-opening=\"' + %s + '\"]'), answer: !!document.querySelector('[data-hook=\"openings-answer\"]') })" % json.dumps(oid), before)
        check("one Undo gives the plan back exactly (its records compared), and the opening back on the list", undone["same"] and undone["row"] and not undone["answer"], undone)
        # a double-click on Plant is one Plant: the Undo that comes where Plant was takes no press in a double-click's time
        fill_all(page)
        n1 = page.evaluate("LRFApp.state.plan.plantings.length")
        page.dblclick(f'{hook("openings-row")}[data-opening="{oid}"] {hook("openings-plant")}[data-crop="{crop_id}"]')
        page.wait_for_timeout(400)
        dbl = page.evaluate("n => ({ added: LRFApp.state.plan.plantings.length - n, answer: !!document.querySelector('[data-hook=\"openings-answer\"] [data-hook=\"openings-undo\"]') })", n1)
        check("a double-click on Plant plants once, and the answer stands with its Undo", dbl["added"] == 1 and dbl["answer"], dbl)
        page.wait_for_timeout(500)
        press(page, hook("openings-undo"), 400)
        check("its Undo, pressed after that moment, takes it back", page.evaluate("b => JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) === b", before))
    else:
        check("Plant puts in the very planting the opening's panel's Add planting makes (bed, dates, feet, variety), and moves no other planting", False, "no opening with a crop that fits")
        check("Plant is answered once, on the row, with Undo, and the list is drawn again without that opening", False, "no subject")
        check("one Undo gives the plan back exactly (its records compared), and the opening back on the list", False, "no subject")
        check("a double-click on Plant plants once, and the answer stands with its Undo", False, "no subject")
        check("its Undo, pressed after that moment, takes it back", False, "no subject")
    press(page, hook("openings-done"), 200)

    # ── from the Forecast: a short week of a crop, "Openings that fit", the list on that crop ──
    go(page, 'harvest')
    page.wait_for_timeout(700)
    # a week before a crop's season (nothing picked yet) is no short week: no link
    WEEKS = """which => { const e = LRFApp.state.engine, F = LRFForecast, m = LRFHarvestView.model(), cand = new Set(LRFSuccession.candidates(e, false).map(c => c.id)), at = d => m.index(LRFEngine.s2d(d));
      for (const tr of document.querySelectorAll('#hvTable tr.np-fc-row[data-crop]')) { if (!cand.has(tr.dataset.crop) || 'none' in tr.dataset) continue; const row = m.rows.find(r => r.cropId === tr.dataset.crop); if (!row) continue;
        const s = F.season(m, [row]), gaps = F.gaps(m, [row]), cells = [...tr.querySelectorAll('[data-hook="fc-period"]')].filter(td => !td.textContent.trim());
        const td = which === 'gap' ? cells.find(td => gaps.some(g => g.i0 <= at(td.dataset.from) && at(td.dataset.to) <= g.i1)) : cells.find(td => s && at(td.dataset.to) < s.i0);
        if (td) { td.click(); return tr.dataset.crop; } } return null; }"""
    early = page.evaluate(WEEKS, "before")
    page.wait_for_timeout(400)
    before_link = page.evaluate("!!document.querySelector('[data-hook=\"fc-openings\"]')")
    check("a week before a crop's season, with nothing picked yet, has no Openings that fit", bool(early) and not before_link, [early, before_link])
    page.keyboard.press("Escape"); page.wait_for_timeout(300)
    # #748 / #1214: the week clicked comes with the link. Search dates inside each opening respecting today and turnover.
    pick = page.evaluate("""() => { const e = LRFApp.state.engine, F = LRFForecast, m = LRFHarvestView.model(), cand = new Set(LRFSuccession.candidates(e, false).map(c => c.id)), at = d => m.index(LRFEngine.s2d(d)), out = { some: [], noneDef: null };
      for (const tr of document.querySelectorAll('#hvTable tr.np-fc-row[data-crop]')) { const crop = tr.dataset.crop; if (!cand.has(crop)) continue; const rows = m.rows.filter(r => r.cropId === crop); if (rows.length !== 1) continue; const row = rows[0];
        const gaps = F.gaps(m, [row]); if (!gaps.length) continue;
        const fits = __op.byBed().filter(o => o.days >= 21).map(o => LRFAhead.fitsIn(e, o, { cropId: crop })[0]).filter(Boolean);
        for (const td of tr.querySelectorAll('[data-hook="fc-period"]')) { const from = td.dataset.from, to = td.dataset.to; if (td.textContent.trim() || !gaps.some(g => g.i0 <= at(from) && at(to) <= g.i1)) continue;
          const a = LRFEngine.s2d(from), z = LRFEngine.s2d(to), n = fits.filter(t => t.r.first <= z && LRFEngine.addDays(t.r.last, Math.round((t.r.c.keep || 0) * 7)) >= a).length;
          const w = { crop, key: row.key, unit: row.unit, from, to };
          if (n >= 3 && out.some.filter(x => x.crop === crop).length < 3 && fits.length - n >= 2 && fits.filter(t => t.r.first <= z && t.r.last >= a).length >= 3) out.some.push(w);
          if (!out.noneDef && n === 0 && fits.length) out.noneDef = w; }
      }
      return out; }""")
    # Independent oracle: search every feasible planting date in each opening (respecting today, nursery lead time, turnover, use)
    # and measure what adding that planting adds to the week on the full Forecast (whole plan with planting, less plan as is).
    SUPPLY = """w => { const e = LRFApp.state.engine, F = LRFForecast, E = LRFEngine, S = LRFSuccession, crop = e.crop(w.crop), a = E.s2d(w.from), z = E.s2d(w.to), year = LRFApp.planYear();
      const use = w.use || (F.build(e, { year }).personal ? 'all' : 'commercial'), cutIso = w.today === null ? '' : (w.today || LRFApp.today());
      const have = g => F.spanSupply(F.build(g, { year, use }), g, w.key, a, z, { use }).available, base = have(e), out = {};
      for (const o of __op.byBed().filter(o => o.days >= 21)) {
        if (!S.suits(e, crop, o.bed)) continue;
        const personal = F.useOfBed(e, o.bed).personal;
        if (use === 'commercial' && personal) continue;
        if (use === 'personal' && !personal) continue;
        const first = e.firstFieldDate(crop, o.bed, o.from.getFullYear()), last = e.lastFieldDate(crop, o.bed, o.from.getFullYear());
        let lo = first && first > o.from ? first : o.from, hi = last && last < o.to ? last : o.to;
        if (lo > hi) continue;
        const pr = e.evaluate({ id: 'oracle-p', bedId: o.bed.id, cropId: crop.id, date: E.d2s(lo) });
        if (!pr) continue;
        const dtm = E.dayDiff(pr.first, pr.field), keep = Math.round((pr.c.keep || 0) * 7);
        const hi2 = E.addDays(z, -dtm); if (hi2 < hi) hi = hi2;
        if (pr.harvestMode !== 'season') { const lo2 = E.addDays(a, -(dtm + Math.max(1, pr.expectedHarvestDays || pr.c.hw || 1) + keep + 2)); if (lo2 > lo) lo = lo2; }
        let best = null;
        for (let d = new Date(lo); d <= hi; d = E.addDays(d, 1)) {
          const t = S.tryCrop(e, o, crop, { date: E.d2s(d), inner: true });
          if (!t.ok || !(t.r.harvestDays > 0)) continue;
          const st = t.r.sow || t.r.field;
          if (cutIso && (!E.validDate(st) || E.d2s(st) < cutIso)) continue;
          const proxy = { ...e, plan: { ...e.plan, plantings: [t.p] }, calc: q => (q === t.p ? t.r : e.calc(q)) };
          const raw = F.spanSupply(F.build(proxy, { year, use }), proxy, w.key, a, z, { use }).available;
          const n = F.sendShown(raw, w.unit);
          if (!(n > 0)) continue;
          const cf = t.frost ? 1 : 0, cs = t.r.blackoutDays || 0;
          if (!best || n > best.n || (n === best.n && (cf < best.cf || (cf === best.cf && (cs < best.cs || (cs === best.cs && raw > best.raw + 1e-6)))))) {
            best = { n, raw, cf, cs, date: t.p.date, sow: E.d2s(st), frost: !!t.frost, summer: cs > 0, blackoutDays: cs, hDays: E.dayDiff(t.r.last, t.r.first) + 1 };
          }
        }
        if (best) {
          const exact = F.sendShown(have(E.create({ ...e.plan, plantings: [...e.plan.plantings, { ...S.tryCrop(e, o, crop, { date: best.date, inner: true }).p, id: 'oracle' }] }, e.lib, { sowing: false })) - base, w.unit);
          if (exact > 0) out[o.id] = { ...best, n: exact, said: __op.said({ units: exact, unit: w.unit, crop }) };
        }
      }
      return out; }"""
    ask = "w => { " + PERIOD + " return period(w.crop, w.from); }"
    WEEK = """() => ({ week: (document.querySelector('[data-hook="openings-week"]') || {}).textContent || '', empty: (document.querySelector('[data-hook="openings-empty"]') || {}).textContent || '',
      all: !!document.querySelector('[data-hook="openings-all-dates"]'), rows: __op.rows().map(r => ({ id: r.id, bed: r.bed, crops: r.fits.map(f => f.crop) })),
      adds: [...document.querySelectorAll('[data-hook="openings-row"]')].map(r => (r.querySelector('[data-hook="openings-week-amount"]') || {}).textContent || ''),
      summer: [...document.querySelectorAll('[data-hook="openings-row"]')].map(r => (r.querySelector('[data-hook="openings-summer"]') || {}).textContent || ''),
      seed: [...document.querySelectorAll('[data-hook="openings-row"]')].map(r => { const s = r.querySelector('[data-hook="openings-seed"]'); return s ? { text: s.textContent, state: s.dataset.state || '' } : null; }) })"""
    general = lambda crop: page.evaluate("c => { LRFOpenings.open({ cropId: c }); const ids = __op.rows().map(r => r.id); LRFOpenings.close(); return ids; }", crop)
    none_def = pick["noneDef"]
    # of those, the first where the general list's longest-first order is not already the order by what each adds, or the order could not be told apart
    some = None
    for w in pick["some"]:
        ids, adds = general(w["crop"]), page.evaluate(SUPPLY, w)
        ns0 = [adds[i]["n"] for i in ids if i in adds]
        if len(adds) >= 2 and len(adds) < len(ids) and ns0 != sorted(ns0, reverse=True):
            some = w
            break
    link, got, want, shown = False, None, {}, []
    if some:
        every = general(some["crop"])
        page.evaluate(ask, some); page.wait_for_timeout(400)
        link = press(page, hook("fc-openings"), 600)
        got = page.evaluate(WEEK)
        pill = page.evaluate("document.querySelector('[data-hook=\"openings-kind\"][data-kind=\"all\"] small').textContent")
        want = page.evaluate(SUPPLY, some)
        shown = [r["id"] for r in got["rows"]]
        ns = [want[i]["n"] for i in shown if i in want]
    check("a short week on the Forecast (one of its own gaps of the crop) leads, by Openings that fit, to the openings with a date that supplies that week, and only those",
          bool(some) and link and len(want) >= 2 and len(want) < len(every) and sorted(shown) == sorted(want) and pill == str(len(want)) and all(r["crops"] == [some["crop"]] for r in got["rows"]), [some, link, len(shown), len(want)])
    check("they are listed by what they add in that week, most first, each saying how much, as the Forecast counts the plan with that planting in it",
          bool(want) and len(shown) == len(want) and ns == sorted(ns, reverse=True) and len(set(ns)) > 1 and all(want[i]["said"] in a for i, a in zip(shown, got["adds"])), [shown[:4], [want.get(i) for i in shown[:4]], got and got["adds"][:4]])
    check("the list names the week it answers and offers Show all dates", bool(got) and "week of" in got["week"] and got["all"], got and got["week"])
    page.screenshot(path=str(shots / "openings-from-forecast.png"))
    # the way to a bed on the Timeline and back keeps the week
    back = None
    if shown:
        press(page, f'{hook("openings-row")}[data-opening="{shown[0]}"] {hook("openings-show")}', 600)
        press(page, hook("opening-back"), 500)
        back = page.evaluate(WEEK)
        page.evaluate("LRFApp.select(null)")   # the opening's panel away again, or the Timeline below is measured beside it
    check("a row's way to the Timeline and back keeps the week asked about", bool(back) and [r["id"] for r in back["rows"]] == shown and "week of" in back["week"], back and back["week"])
    # Rule 5: see the bed on the map from the row, and return via Openings
    map_res = None
    if shown:
        bed0 = got["rows"][0]["bed"]
        clicked_map = press(page, f'{hook("openings-row")}[data-opening="{shown[0]}"] {hook("openings-map")}', 600)
        on_map = page.evaluate("({ sheet: __op.shown(), view: LRFApp.state.view, sel: LRFApp.state.sel, back: (document.querySelector('[data-hook=\"opening-back\"]') || {}).textContent || '' })")
        back_map = press(page, hook("opening-back"), 500) if clicked_map else False
        after_map = page.evaluate(WEEK)
        if clicked_map:
            page.evaluate("LRFApp.select(null)")
        map_res = {"clicked": clicked_map, "bed": bed0, "on_map": on_map, "back_map": back_map, "same": [r["id"] for r in after_map["rows"]] == shown and "week of" in after_map["week"]}
    check("a row's map link shows that bed on the Map with a way back to Openings",
          bool(map_res) and map_res["clicked"] and not map_res["on_map"]["sheet"] and map_res["on_map"]["view"] == "map" and (map_res["on_map"]["sel"] or {}).get("bedId") == map_res["bed"] and map_res["on_map"]["back"].endswith("Openings") and map_res["back_map"] and map_res["same"], map_res)
    # Rule 4: Plant from Forecast week closes Openings and brings you back to that week in Forecast with its new amount and Undo
    planted = None
    if shown:
        before = page.evaluate("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)")
        press(page, f'{hook("openings-row")}[data-opening="{shown[0]}"] {hook("openings-plant")}', 600)
        landed = page.evaluate("""w => { const m = LRFHarvestView.model(), r = m.rows.find(r => r.key === w.key);
          const amt = r ? LRFForecast.sendShown(LRFForecast.sum(r.days, m.index(LRFEngine.s2d(w.from)), m.index(LRFEngine.s2d(w.to))), w.unit) : 0;
          return { amt, sheet: __op.shown(), view: LRFApp.state.view, dlg: !!document.querySelector('[data-hook="fc-from"][open]'),
            lead: (document.querySelector('[data-hook="fc-from-lead"]') || {}).textContent || '',
            added: (document.querySelector('[data-hook="fc-from-added"]') || {}).textContent || '',
            undo: !!document.querySelector('[data-hook="fc-from-undo"]'),
            toast: document.getElementById('toast').classList.contains('show') }; }""", some)
        undid_click = press(page, hook("fc-from-undo"), 500)
        if not undid_click:
            page.evaluate("LRFApp.undo()"); page.wait_for_timeout(300)
        undid_same = page.evaluate("b => JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) === b", before)
        reopen = True if page.evaluate("__op.shown()") else press(page, hook("fc-openings"), 600)
        planted = {"landed": landed, "want": want[shown[0]]["n"] if shown[0] in want else None, "said": want[shown[0]]["said"] if shown[0] in want else "", "undid": undid_click and undid_same, "reopen": reopen}
    check("Plant on a Forecast week brings you back to that week in Forecast with its new amount and one Undo that takes it back",
          bool(planted) and not planted["landed"]["sheet"] and planted["landed"]["view"] == "harvest" and planted["landed"]["dlg"] and planted["landed"]["amt"] == planted["want"] and planted["said"] in planted["landed"]["lead"] and planted["landed"]["undo"] and not planted["landed"]["toast"] and planted["undid"], planted)
    # Show all dates: the general list on the crop, as it was before
    press(page, hook("openings-all-dates"), 400)
    after = page.evaluate(WEEK)
    check("Show all dates gives the list on that crop as it was: the same openings in the same order, with no week",
          bool(some) and [r["id"] for r in after["rows"]] == every and not after["week"] and not any(after["adds"]), [len(after["rows"]), some and len(every), after["week"]])
    press(page, hook("openings-done"), 200)
    # a week no default opening date supplied now finds dates that supply it
    found_def = None
    if none_def:
        every_none = general(none_def["crop"])
        want_none = page.evaluate(SUPPLY, none_def)
        page.evaluate(ask, none_def); page.wait_for_timeout(400)
        press(page, hook("fc-openings"), 600)
        got_none = page.evaluate(WEEK)
        press(page, hook("openings-all-dates"), 400)
        then_none = [r["id"] for r in page.evaluate(WEEK)["rows"]] == every_none and bool(every_none)
        found_def = {"want": len(want_none), "got": sorted(r["id"] for r in got_none["rows"]), "want_ids": sorted(want_none), "all": got_none["all"], "then": then_none}
    check("a week that no default opening date supplied now finds dates that supply it, and Show all dates still returns the full crop list",
          bool(found_def) and found_def["want"] > 0 and found_def["got"] == found_def["want_ids"] and found_def["all"] and found_def["then"], found_def)
    press(page, hook("openings-done"), 200)
    go(page, 'timeline'); page.wait_for_timeout(400)
    on_timeline(page, hook("openings-open"), 500)
    check("the Timeline's button opens the general list, on no week", not page.evaluate(WEEK)["week"] and page.evaluate("LRFOpenings.view().cropId") == "")
    press(page, hook("openings-done"), 200)
    # personal use: a bed marked personal supplies no commercial week, whether it has plantings (the Forecast then shows its
    # Commercial switch) or nothing planted (then there is no switch, and the week is still a sales week)
    def marked(empty):
        for w in pick["some"]:
            supply = page.evaluate(SUPPLY, w)
            oid = page.evaluate("([ids, empty]) => ids.find(id => !LRFApp.state.plan.plantings.some(p => p.bedId === __op.find(id).bed.id) === empty) || null", [list(supply), empty])
            if oid:
                break
        else:
            return None
        before = page.evaluate("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)")
        bed = page.evaluate("id => __op.find(id).bed.id", oid)
        page.evaluate("b => LRFApp.setUse('bed', [b], 'personal')", bed)
        go(page, 'harvest'); page.wait_for_timeout(500)
        choose(page, '#hvUse [data-hv-use="commercial"]', 500)
        page.evaluate(ask, w); page.wait_for_timeout(400)
        press(page, hook("fc-openings"), 600)
        ids = [r["id"] for r in page.evaluate(WEEK)["rows"]]
        expect = page.evaluate(SUPPLY, {**w, "use": "commercial"})
        press(page, hook("openings-done"), 200)
        choose(page, '#hvUse [data-hv-use="all"]', 300)
        page.evaluate("LRFApp.undo()")
        return [bed, len(ids), len(expect), oid in ids, sorted(ids) == sorted(expect), page.evaluate("b => JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) === b", before)]
    for empty, what in ((False, "a bed with plantings"), (True, "an empty bed")):
        got_p = marked(empty)
        check(f"read as commercial, a week is not supplied by {what} marked for personal use", bool(got_p) and bool(got_p[1]) and not got_p[3] and got_p[4] and got_p[5], got_p)
    press(page, hook("openings-crop-clear"), 200)

    # the clipping below is measured on the week's list, with its line above the tools
    go(page, 'harvest'); page.wait_for_timeout(500)
    if some:
        page.evaluate(ask, some); page.wait_for_timeout(400)
        press(page, hook("fc-openings"), 600)

    # ── clipping: the sheet, its tools and its columns inside the window, and the Timeline's head row in one line ──
    clip = {}
    for w in (1280, 1480, 1707, 3440):
        page.set_viewport_size({"width": w, "height": 900})
        page.wait_for_timeout(250)
        clip[w] = page.evaluate("""() => { const s = document.querySelector('[data-hook="openings-sheet"]'), b = s.getBoundingClientRect();
          const out = [...s.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > b.right + 1 || r.left < b.left - 1); }).length;
          const spill = [...s.querySelectorAll('button, b, span, small')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'hidden' && getComputedStyle(e).textOverflow !== 'ellipsis').length;
          return { inside: b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, out, spill }; }""")
    page.set_viewport_size({"width": 1707, "height": 900})
    press(page, hook("openings-done"), 200)
    go(page, 'timeline')
    page.set_viewport_size({"width": 1280, "height": 900})
    page.wait_for_timeout(300)
    page.click(hook("tl-menu-key")); page.wait_for_timeout(200)
    tools = page.evaluate("""(() => { const t = document.querySelector('#tlHead .np-head'), kids = [...t.children].map(e => e.getBoundingClientRect()).filter(r => r.width), b = document.querySelector('[data-hook="openings-open"]').getBoundingClientRect();
      return { out: kids.filter(r => r.right > t.getBoundingClientRect().right + 1).length, rows: new Set(kids.map(r => Math.round((r.top + r.height / 2) / 12))).size, button: b.width > 40 && b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight }; })()""")
    check("at 1280, 1480, 1707 and 3440 wide nothing of the sheet is cut off or spills, the way in stands whole in the Timeline's menu, and its head keeps one line",
          all(c["inside"] and not c["out"] and not c["spill"] for c in clip.values()) and tools["out"] == 0 and tools["rows"] == 1 and tools["button"], [clip, tools])


def fake(y, m, d):
    return f"(() => {{ const R = Date, off = new R({y}, {m - 1}, {d}, 10).getTime() - R.now(); class D extends R {{ constructor(...a) {{ if (a.length) super(...a); else super(R.now() + off); }} static now() {{ return R.now() + off; }} }} window.Date = D; }})();"


def run_june2(browser):
    """#1214: June 2, 2027 on the made-up farm — real today limit, Cilantro July 19 / Sep 20 / Jun 21,
    transplant nursery lead time, summer heat warning, seed short vs not known, gap left against target/demand, map link."""
    ctx = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", "1707")), "height": 900})
    page = ctx.new_page()
    page.add_init_script(fake(2027, 6, 2))
    load(page)
    page.wait_for_function("LRFApp.state.inventoryRead === 'ready' || !!LRFApp.state.plan.seedInventory", timeout=15000)
    go(page, 'harvest')
    page.wait_for_timeout(700)
    plan0 = page.evaluate("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)")

    SUPPLY = """w => { const e = LRFApp.state.engine, F = LRFForecast, E = LRFEngine, S = LRFSuccession, crop = e.crop(w.crop), a = E.s2d(w.from), z = E.s2d(w.to), year = LRFApp.planYear();
      const use = w.use || 'commercial', cutIso = LRFApp.today();
      const have = g => F.spanSupply(F.build(g, { year, use }), g, w.key, a, z, { use }).available, base = have(e), out = {};
      for (const o of __op.byBed().filter(o => o.days >= 21)) {
        if (!S.suits(e, crop, o.bed)) continue;
        if (use === 'commercial' && F.useOfBed(e, o.bed).personal) continue;
        const first = e.firstFieldDate(crop, o.bed, o.from.getFullYear()), last = e.lastFieldDate(crop, o.bed, o.from.getFullYear());
        let lo = first && first > o.from ? first : o.from, hi = last && last < o.to ? last : o.to;
        if (lo > hi) continue;
        const pr = e.evaluate({ id: 'oracle-p', bedId: o.bed.id, cropId: crop.id, date: E.d2s(lo) });
        if (!pr) continue;
        const dtm = E.dayDiff(pr.first, pr.field), keep = Math.round((pr.c.keep || 0) * 7);
        const hi2 = E.addDays(z, -dtm); if (hi2 < hi) hi = hi2;
        if (pr.harvestMode !== 'season') { const lo2 = E.addDays(a, -(dtm + Math.max(1, pr.expectedHarvestDays || pr.c.hw || 1) + keep + 2)); if (lo2 > lo) lo = lo2; }
        let best = null;
        for (let d = new Date(lo); d <= hi; d = E.addDays(d, 1)) {
          const t = S.tryCrop(e, o, crop, { date: E.d2s(d), inner: true });
          if (!t.ok || !(t.r.harvestDays > 0)) continue;
          const st = t.r.sow || t.r.field;
          if (!E.validDate(st) || E.d2s(st) < cutIso) continue;
          const proxy = { ...e, plan: { ...e.plan, plantings: [t.p] }, calc: q => (q === t.p ? t.r : e.calc(q)) };
          const raw = F.spanSupply(F.build(proxy, { year, use }), proxy, w.key, a, z, { use }).available;
          const n = F.sendShown(raw, w.unit);
          if (!(n > 0)) continue;
          const cf = t.frost ? 1 : 0, cs = t.r.blackoutDays || 0;
          if (!best || n > best.n || (n === best.n && (cf < best.cf || (cf === best.cf && (cs < best.cs || (cs === best.cs && raw > best.raw + 1e-6)))))) {
            best = { n, raw, cf, cs, date: t.p.date, sow: E.d2s(st) };
          }
        }
        if (best) {
          const exact = F.sendShown(have(E.create({ ...e.plan, plantings: [...e.plan.plantings, { ...S.tryCrop(e, o, crop, { date: best.date, inner: true }).p, id: 'oracle' }] }, e.lib, { sowing: false })) - base, w.unit);
          if (exact > 0) out[o.id] = { ...best, n: exact, said: __op.said({ units: exact, unit: w.unit, crop }) };
        }
      }
      return out; }"""
    READ = """() => ({
      open: __op.shown(),
      empty: (document.querySelector('[data-hook="openings-empty"]') || {}).textContent || '',
      all: !!document.querySelector('[data-hook="openings-all-dates"]'),
      week: (document.querySelector('[data-hook="openings-week"]') || {}).textContent || '',
      rows: [...document.querySelectorAll('[data-hook="openings-row"]')].map(r => ({
        id: r.dataset.opening, bed: r.dataset.bed,
        amt: (r.querySelector('[data-hook="openings-week-amount"]') || {}).textContent || '',
        summer: (r.querySelector('[data-hook="openings-summer"]') || {}).textContent || '',
        summerTitle: (r.querySelector('[data-hook="openings-summer"]') || {}).title || '',
        seed: r.querySelector('[data-hook="openings-seed"]') ? { text: r.querySelector('[data-hook="openings-seed"]').textContent, state: r.querySelector('[data-hook="openings-seed"]').dataset.state || '' } : null,
      })),
      fits: LRFOpenings.rows().map(x => ({ id: x.o.id, date: x.fit && x.fit.p.date, sow: x.fit && LRFEngine.d2s(x.fit.r.sow || x.fit.r.field), adds: x.adds })),
    })"""
    click_week = "([cropId, fromIso]) => { " + PERIOD + " return period(cropId, fromIso); }"

    cil = page.evaluate("""() => { const m = LRFHarvestView.model('commercial'), r = m.rows.find(x => x.cropId === 'cilantro'); return r ? { crop: r.cropId, key: r.key, unit: r.unit } : null; }""")

    # 1. Cilantro, week of July 19, on June 2, 2027: 9 openings, every row's amount matches Forecast after planting, summer warning on all 9, no false seed short
    jul = {**cil, "from": "2027-07-19", "to": "2027-07-25"} if cil else None
    jul_want = page.evaluate(SUPPLY, jul) if jul else {}
    jul_got, jul_exact, jul_map = None, [], None
    if jul and page.evaluate(click_week, [jul["crop"], jul["from"]]):
        page.wait_for_timeout(350)
        press(page, hook("fc-openings"), 600)
        jul_got = page.evaluate(READ)
        # verify every July 19 row's displayed amount equals what Forecast shows for July 19 after planting it
        for row in jul_got["rows"]:
            press(page, f'{hook("openings-row")}[data-opening="{row["id"]}"] {hook("openings-plant")}', 450)
            after_fc = page.evaluate("""w => { const m = LRFHarvestView.model('commercial'), r = m.rows.find(x => x.key === w.key);
              const amt = r ? LRFForecast.sendShown(LRFForecast.sum(r.days, m.index(LRFEngine.s2d(w.from)), m.index(LRFEngine.s2d(w.to))), w.unit) : 0;
              const td = document.querySelector('#hvTable tr.np-fc-row[data-crop="' + w.crop + '"] [data-hook="fc-period"][data-from="' + w.from + '"]');
              return { amt, cell: td ? td.textContent.trim() : '', dlg: !!document.querySelector('[data-hook="fc-from"][open]'),
                lead: (document.querySelector('[data-hook="fc-from-lead"]') || {}).textContent || '',
                shortfall: (document.querySelector('[data-hook="fc-shortfall"]') || {}).textContent || '',
                undo: !!document.querySelector('[data-hook="fc-from-undo"]') }; }""", jul)
            want_r = jul_want.get(row["id"])
            jul_exact.append({"id": row["id"], "got": after_fc["amt"], "want": want_r and want_r["n"], "cell": after_fc["cell"],
                              "in_row": bool(want_r and want_r["said"] in row["amt"]), "dlg": after_fc["dlg"], "undo": after_fc["undo"],
                              "in_fc": bool(want_r and after_fc["cell"] == str(want_r["n"]) and want_r["said"] in after_fc["shortfall"] and "1 planting" in after_fc["lead"])})
            if not press(page, hook("fc-from-undo"), 400):
                page.evaluate("LRFApp.undo()"); page.wait_for_timeout(300)
            if not page.evaluate("__op.shown()") and not press(page, hook("fc-openings"), 500):
                page.evaluate(click_week, [jul["crop"], jul["from"]]); page.wait_for_timeout(350); press(page, hook("fc-openings"), 500)
        # map link from a July 19 row opens the bed on the Map at the searched date with summer warning in its card
        if jul_got["rows"]:
            r0 = jul_got["rows"][0]
            f0 = jul_got["fits"][0]
            clicked_m = press(page, f'{hook("openings-row")}[data-opening="{r0["id"]}"] {hook("openings-map")}', 600)
            jul_map = page.evaluate("""() => ({ view: LRFApp.state.view, sel: LRFApp.state.sel, date: (document.querySelector('[data-hook="gc-add"]') || {}).dataset?.date || '',
              summer: (document.querySelector('[data-hook="opening-summer"]') || {}).textContent || '',
              back: (document.querySelector('[data-hook="opening-back"]') || {}).textContent || '' })""")
            jul_map["wantBed"] = r0["bed"]; jul_map["wantDate"] = f0["date"]
            if clicked_m:
                press(page, hook("opening-back"), 400)
                page.evaluate("LRFApp.select(null)")
        press(page, hook("openings-done"), 200)
        go(page, 'harvest'); page.wait_for_timeout(400)
    check("Cilantro, week of July 19, on June 2, 2027: finds every feasible opening and each row's amount is what Forecast shows after planting it",
          bool(jul_got) and len(jul_want) == 9 and len(jul_got["rows"]) == 9 and sorted(r["id"] for r in jul_got["rows"]) == sorted(jul_want) and all(f["sow"] >= "2027-06-02" for f in jul_got["fits"]) and len(jul_exact) == 9 and all(x["got"] == x["want"] and x["in_row"] and x["dlg"] and x["undo"] and x["in_fc"] for x in jul_exact),
          {"want": len(jul_want), "got": jul_got and len(jul_got["rows"]), "exact": [x for x in jul_exact if not (x["got"] == x["want"] and x["in_row"] and x["dlg"] and x["undo"] and x["in_fc"])][:3], "fits": jul_got and jul_got["fits"][:3]})
    check("every Cilantro option that picks in July carries its summer warning, and untracked seed stock is never said as short",
          bool(jul_got) and len(jul_got["rows"]) == 9 and all("summer" in r["summer"].lower() and "14 of 14" in (r["summer"] + " " + r["summerTitle"]) for r in jul_got["rows"]) and all(r["seed"] is None for r in jul_got["rows"]) and all("short" not in r["amt"].lower() for r in jul_got["rows"]),
          jul_got and jul_got["rows"][:3])
    check("opening a July 19 row on the Map selects that bed at the searched date with its summer warning and Openings back",
          bool(jul_map) and jul_map["view"] == "map" and (jul_map["sel"] or {}).get("bedId") == jul_map["wantBed"] and jul_map["date"] == jul_map["wantDate"] and "summer gap" in jul_map["summer"].lower() and jul_map["back"].endswith("Openings"), jul_map)

    # 2. Cilantro, week of September 20, on June 2, 2027: 16 openings, NONE carry a summer warning
    sep = {**cil, "from": "2027-09-20", "to": "2027-09-26"} if cil else None
    sep_want = page.evaluate(SUPPLY, sep) if sep else {}
    sep_got = None
    if sep and page.evaluate(click_week, [sep["crop"], sep["from"]]):
        page.wait_for_timeout(350)
        press(page, hook("fc-openings"), 600)
        sep_got = page.evaluate(READ)
        press(page, hook("openings-done"), 200)
    check("Cilantro, week of September 20, on June 2, 2027: finds its options and none carries a summer warning",
          bool(sep_got) and len(sep_want) == 16 and len(sep_got["rows"]) == 16 and sorted(r["id"] for r in sep_got["rows"]) == sorted(sep_want) and all(f["sow"] >= "2027-06-02" for f in sep_got["fits"]) and all(not r["summer"] for r in sep_got["rows"]),
          {"want": len(sep_want), "got": sep_got and len(sep_got["rows"]), "summers": sep_got and [r["summer"] for r in sep_got["rows"] if r["summer"]][:3]})

    # 3. Cilantro, week of June 21, on June 2, 2027: needed sowing before today -> no date left, no past date offered
    jun = {**cil, "from": "2027-06-21", "to": "2027-06-27"} if cil else None
    jun_got = None
    if jun and page.evaluate(click_week, [jun["crop"], jun["from"]]):
        page.wait_for_timeout(350)
        press(page, hook("fc-openings"), 600)
        jun_got = page.evaluate(READ)
        press(page, hook("openings-done"), 200)
    check("a week that needed a direct sowing before today says no date is left and offers no past date",
          bool(jun_got) and not jun_got["rows"] and "no date is left" in jun_got["empty"].lower() and jun_got["all"], jun_got)

    # 4. Transplant crop whose bed date could be after June 2, but nursery sow date is before June 2 -> no date left
    tp = page.evaluate("""() => { const e = LRFApp.state.engine, F = LRFForecast, E = LRFEngine, S = LRFSuccession, m = LRFHarvestView.model('commercial'), cut = E.s2d(LRFApp.today());
      const ops = __op.byBed().filter(o => o.days >= 21), periods = F.periods(m, 'week');
      for (const row of m.rows) { const c = e.crop(row.cropId); if (!c || c.method !== 'TP' || !(c.gh > 0)) continue;
        const gaps = F.gaps(m, [row]); if (!gaps.length) continue;
        for (const col of periods) { if (F.sum(row.days, col.i0, col.i1) > 1e-9 || !gaps.some(g => g.i0 <= col.i0 && col.i1 <= g.i1)) continue;
          let byField = 0, bySow = 0;
          for (const o of ops) { if (!S.suits(e, c, o.bed)) continue; const pr = e.evaluate({ id: 'tp', bedId: o.bed.id, cropId: c.id, date: E.d2s(o.from) }); if (!pr || !pr.sow) continue;
            const dtm = E.dayDiff(pr.first, pr.field), lo = new Date(Math.max(+o.from, +E.addDays(col.start, -(dtm + (pr.expectedHarvestDays || c.hw || 1))))), hi = new Date(Math.min(+o.to, +E.addDays(col.end, -dtm)));
            for (let d = new Date(lo); d <= hi; d = E.addDays(d, 1)) { const t = S.tryCrop(e, o, c, { date: E.d2s(d), inner: true }); if (!t.ok || !(t.r.harvestDays > 0) || t.r.first > col.end || t.r.last < col.start) continue;
              if (t.r.field >= cut) byField++; if (t.r.sow >= cut) bySow++; } }
          if (byField > 0 && bySow === 0) return { crop: row.cropId, from: E.d2s(col.start) }; } } return null; }""")
    tp_got = None
    if tp and page.evaluate(click_week, [tp["crop"], tp["from"]]):
        page.wait_for_timeout(350)
        press(page, hook("fc-openings"), 600)
        tp_got = page.evaluate(READ)
        press(page, hook("openings-done"), 200)
    check("a transplant whose nursery sowing would have fallen before today offers no date and says no date is left",
          bool(tp) and bool(tp_got) and not tp_got["rows"] and "no date is left" in tp_got["empty"].lower(), [tp, tp_got])

    # 5. What it fills: typed target and saved buyer demand say what is still short; unknown target says only what it adds
    gap_res = None
    if jul and jul_got and jul_got["fits"]:
        add0 = jul_got["fits"][0]["adds"]
        short_target = add0 + 15
        cover_target = max(1, add0 - 10)
        # typed target larger than first row
        page.evaluate(click_week, [jul["crop"], jul["from"]]); page.wait_for_timeout(350)
        page.fill(hook("fc-target"), str(short_target)); page.wait_for_timeout(150)
        press(page, hook("fc-openings"), 500)
        r_ts = page.evaluate(READ)["rows"]
        typed_short = r_ts[0]["amt"] if r_ts else ""
        press(page, hook("openings-done"), 200)
        # typed target smaller than first row (covered)
        page.evaluate(click_week, [jul["crop"], jul["from"]]); page.wait_for_timeout(350)
        page.fill(hook("fc-target"), str(cover_target)); page.wait_for_timeout(150)
        press(page, hook("fc-openings"), 500)
        r_tc = page.evaluate(READ)["rows"]
        typed_cover = r_tc[0]["amt"] if r_tc else ""
        press(page, hook("openings-done"), 200)
        # saved buyer demand (without typing in the popup)
        dem_target = add0 + 20
        page.evaluate("""([w, amt]) => { const before = LRFApp.state.plan.lrfNext?.buyerDemand || null;
          const rec = { id: JSON.stringify([w.from, w.key, 'name/bistro']), buyerId: 'name/bistro', buyer: 'Bistro', week: w.from, product: w.key, cropId: w.crop, name: 'Cilantro', unit: w.unit, amount: amt };
          LRFApp.commit('Test buyer demand', [{ kind: 'own', key: 'buyerDemand', before, after: [...(before || []), rec] }]); }""", [jul, dem_target])
        page.wait_for_timeout(300)
        page.evaluate(click_week, [jul["crop"], jul["from"]]); page.wait_for_timeout(350)
        press(page, hook("fc-openings"), 500)
        r_bs = page.evaluate(READ)["rows"]
        buyer_short = r_bs[0]["amt"] if r_bs else ""
        press(page, hook("openings-done"), 200)
        page.evaluate("LRFApp.undo()"); page.wait_for_timeout(300)
        gap_res = {"add0": add0, "typed_short": typed_short, "typed_cover": typed_cover, "buyer_short": buyer_short}
    check("where a typed target or buyer demand is known, the row says how much of the gap it fills and what is still short",
          bool(gap_res) and f"of the {gap_res['add0'] + 15}" in gap_res["typed_short"] and "15" in gap_res["typed_short"] and "still short" in gap_res["typed_short"]
          and f"fills the {max(1, gap_res['add0'] - 10)}" in gap_res["typed_cover"]
          and f"of the {gap_res['add0'] + 20}" in gap_res["buyer_short"] and "20" in gap_res["buyer_short"] and "still short" in gap_res["buyer_short"], gap_res)

    # 6. Seed short confirmed when all varieties of the crop are tracked and short
    seed_res = None
    if jul:
        untracked = page.evaluate("""cropId => { const e = LRFApp.state.engine, st = LRFApp.stockNow();
          return e.varietiesOf(cropId).filter(v => !(st['v:' + v.id + '|seeds'] && st['v:' + v.id + '|seeds'].lots > 0)).map(v => ({ id: v.id, name: v.name })); }""", jul["crop"])
        if untracked:
            page.evaluate("""vars => { LRFApp.editStock('Test low stock', (inv, ctx) => { let cur = inv;
              for (const v of vars) cur = LRFSeedLib.quickLot(LRFApp.state.plan, cur, { varietyId: v.id, name: v.name, cropId: '', vendor: '', year: ctx.year, quantity: 1, unit: 'seeds', status: 'usable' }, ctx).inventory;
              return cur; }); }""", untracked)
            page.wait_for_timeout(300)
            page.evaluate(click_week, [jul["crop"], jul["from"]]); page.wait_for_timeout(350)
            press(page, hook("fc-openings"), 500)
            seed_res = page.evaluate(READ)["rows"]
            press(page, hook("openings-done"), 200)
            page.evaluate("LRFApp.undo()"); page.wait_for_timeout(300)
    check("when seed stock is confirmed short for the crop, every row warns seed short before Plant",
          bool(seed_res) and len(seed_res) == 9 and all(r["seed"] and r["seed"]["state"] == "short" and "seed short" in r["seed"]["text"].lower() for r in seed_res), seed_res and seed_res[:3])

    # 7. Saved buyer demand is measured against commercial supply even with personal-use beds and Forecast on All or Personal
    pers_dem = None
    if jul:
        page.evaluate("""w => {
          LRFApp.addPlantings([{ id: 'test-pers-cil', bedId: 'new-ground-1', cropId: w.crop, date: '2027-06-02' }], 'Test personal cilantro', { quiet: true });
          LRFApp.setUse('bed', ['new-ground-1', 'new-ground-2'], 'personal');
          const before = LRFApp.state.plan.lrfNext?.buyerDemand || null;
          const rec = { id: JSON.stringify([w.from, w.key, 'name/bistro']), buyerId: 'name/bistro', buyer: 'Bistro', week: w.from, product: w.key, cropId: w.crop, name: 'Cilantro', unit: w.unit, amount: 25 };
          LRFApp.commit('Test personal buyer demand', [{ kind: 'own', key: 'buyerDemand', before, after: [...(before || []), rec] }]);
        }""", jul)
        page.wait_for_timeout(400)
        # Forecast on All: personal bed gives 27 (> 25 demand), commercial gives 0 (< 25 demand)
        choose(page, '#hvUse [data-hv-use="all"]', 400)
        page.evaluate(click_week, [jul["crop"], jul["from"]]); page.wait_for_timeout(350)
        all_link = press(page, hook("fc-openings"), 500)
        all_read = page.evaluate(READ) if all_link else None
        press(page, hook("openings-done"), 200)
        # Forecast on Personal: still commercial for buyer demand, never offers personal beds
        choose(page, '#hvUse [data-hv-use="personal"]', 400)
        page.evaluate(click_week, [jul["crop"], jul["from"]]); page.wait_for_timeout(350)
        pers_link = press(page, hook("fc-openings"), 500)
        pers_read = page.evaluate(READ) if pers_link else None
        press(page, hook("openings-done"), 200)
        choose(page, '#hvUse [data-hv-use="all"]', 300)
        page.evaluate("LRFApp.undo(); LRFApp.undo(); LRFApp.undo()"); page.wait_for_timeout(400)
        all_sf = next((r["amt"] for r in (all_read["rows"] if all_read else []) if r["bed"] == "south-field-15"), "")
        pers_sf = next((r["amt"] for r in (pers_read["rows"] if pers_read else []) if r["bed"] == "south-field-15"), "")
        pers_dem = {
            "all_link": all_link, "pers_link": pers_link,
            "all_week": all_read and all_read["week"], "pers_week": pers_read and pers_read["week"],
            "all_beds": all_read and [r["bed"] for r in all_read["rows"]],
            "pers_beds": pers_read and [r["bed"] for r in pers_read["rows"]],
            "all_sf": all_sf, "pers_sf": pers_sf,
        }
    check("saved buyer demand measures commercial supply only and never counts or offers personal-use beds, even with Forecast on All or Personal",
          bool(pers_dem) and pers_dem["all_link"] and pers_dem["pers_link"]
          and "25 bunches short" in (pers_dem["all_week"] or "") and "25 bunches short" in (pers_dem["pers_week"] or "")
          and "new-ground-2" not in (pers_dem["all_beds"] or []) and "new-ground-2" not in (pers_dem["pers_beds"] or [])
          and "of the 25 bunches short" in pers_dem["all_sf"] and "5 bunches still short" in pers_dem["all_sf"]
          and "of the 25 bunches short" in pers_dem["pers_sf"] and "5 bunches still short" in pers_dem["pers_sf"], pers_dem)

    # 8. Fractional existing and added supply round together (haveRaw + addRaw) so "fills" / "still short" agree with Forecast after Plant
    frac_res = None
    if jul:
        # 13 ft on new-ground-1 yields 8.775 bunches raw (8 shown); shade-house-1 (8 ft) adds 5.4 raw (5 shown); combined 14.175 -> 14 shown!
        page.evaluate("""w => { LRFApp.addPlantings([{ id: 'test-frac-cil', bedId: 'new-ground-1', cropId: w.crop, date: '2027-06-02', ft: 13 }], 'Test fractional cilantro', { quiet: true }); }""", jul)
        page.wait_for_timeout(400)
        page.evaluate(click_week, [jul["crop"], jul["from"]]); page.wait_for_timeout(350)
        page.fill(hook("fc-target"), "14"); page.wait_for_timeout(200)
        frac_link = press(page, hook("fc-openings"), 500)
        frac_read = page.evaluate(READ) if frac_link else None
        sh = next((r for r in (frac_read["rows"] if frac_read else []) if r["bed"] == "shade-house-1"), None)
        after_amt = None
        if sh:
            press(page, f'{hook("openings-row")}[data-opening="{sh["id"]}"] {hook("openings-plant")}', 500)
            after_amt = page.evaluate("""w => { const m = LRFHarvestView.model('commercial'), r = m.rows.find(x => x.key === w.key);
              return r ? LRFForecast.sendShown(LRFForecast.sum(r.days, m.index(LRFEngine.s2d(w.from)), m.index(LRFEngine.s2d(w.to))), w.unit) : 0; }""", jul)
            if not press(page, hook("fc-from-undo"), 400):
                page.evaluate("LRFApp.undo()"); page.wait_for_timeout(300)
            page.keyboard.press("Escape"); page.wait_for_timeout(200)
        else:
            press(page, hook("openings-done"), 200)
        page.evaluate("LRFApp.undo()"); page.wait_for_timeout(400)
        frac_res = {"link": frac_link, "sh": sh, "after_amt": after_amt}
    check("fractional existing and added supply round together so fills and still short match Forecast after Plant",
          bool(frac_res) and frac_res["link"] and bool(frac_res["sh"]) and frac_res["after_amt"] == 14
          and "fills the 6 bunches short" in frac_res["sh"]["amt"] and "still short" not in frac_res["sh"]["amt"], frac_res)

    # 9. Opening, looking, closing and Undoing leave the plan unchanged
    check("opening, looking, closing and Undoing on June 2, 2027 leave the plan unchanged",
          page.evaluate("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)") == plan0)
    ctx.close()


def run():
    chrome = os.environ.get("CHROME", "/usr/bin/google-chrome")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome, args=["--no-sandbox"])
        with browser.new_context(viewport={"width": int(os.environ.get("WIDTH", "1707")), "height": 900}) as context:
            run_page(context.new_page())
        run_june2(browser)
        browser.close()


try:
    run()
except Exception as error:
    check("the checks ran to their end", False, str(error))
check("no page errors", not errors, errors)
print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": [r["name"] for r in failed], "details": failed}))
sys.exit(bool(failed))
