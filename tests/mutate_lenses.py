"""Deliberate faults of the map's lenses and the year: each is put into a copy of the app, and the line written for it has to fail.

  python3 -I mutate_lenses.py <app> <work> <tests> list | page [words…]

page: the map in a real browser (map_lenses_check.py), at 1707 wide: the key's heading and its menu, the lenses, the year, Year and the date. A fault names the first words of the line that has to catch it.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests = map(Path, sys.argv[1:4])
mode, *terms = sys.argv[4:]
faults = {
    "page": [
        ("the map's total counts the shared benches it does not draw", "maplens.js",
         "const list = [...spaces.values()], onMap = list.reduce((n, x) => n + x.revenue, 0);", "const list = [...spaces.values()], onMap = all;",
         "Revenue: the spaces add up"),
        ("revenue per bed-foot is worked out over the bed's width", "maplens.js",
         "spaces.set(b.id, { bed: b, soil, cap, revenue, per: cap > 0 ? revenue / cap : 0,", "spaces.set(b.id, { bed: b, soil, cap, revenue, per: cap > 0 ? revenue / (soil ? +b.w || 1 : cap) : 0,",
         "Revenue: a bed's card says its revenue"),
        ("a bed's figure is never written on it", "map.js",
         "show = layers.labels && !!lensText && across >= 12", "show = false && !!lensText && across >= 12",
         "Revenue: close up, a bed has"),
        ("ground for personal use says no revenue over a planting for sale in it", "maplens.js",
         "      if (!(x.revenue > 0) && x.planted) {", "      if (x.use.personal) return 'Grown for personal use · no revenue';\n      if (!(x.revenue > 0) && x.planted) {",
         "Revenue: a planting for sale in ground for the house"),
        ("the year's key leaves out the scale of towers and containers", "maplens.js",
         "places ? scale('rev', top.place, dollars, `per ${placesSaid(fig)} in the month`) : null,", "null,",
         "the year in Revenue: its key"),
        ("the key counts every bench and tower per site", "maplens.js",
         "return words.length > 1 ? `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}` : words[0] || 'place';", "return 'site';",
         "Revenue: the key's second scale names"),
        ("Escape in the year also lets go of what is picked", "maplens.js",
         "if (year) { e.preventDefault(); e.stopImmediatePropagation(); closeYear(); }", "if (year) { closeYear(); }",
         "Escape closes the year and keeps"),
        ("the hover hint says another figure than the card", "maplens.js",
         "h('i.lens-swatch', { style: { background: look(eng, b).fill } }), h('b', lead),", "h('i.lens-swatch', { style: { background: look(eng, b).fill } }), h('b', lead.split(' ')[0]),",
         "Revenue: the hover hint and the side panel"),
        ("a month's revenue takes in the first day of the next", "maplens.js",
         "i1 = m.index(new Date(year, k + 1, 0)), spaces = new Map();", "i1 = m.index(new Date(year, k + 1, 1)), spaces = new Map();",
         "the year in Revenue: each month says"),
        ("the year's best month is the one most planted", "maplens.js",
         "best = list.reduce((a, mo) => (mo.revenue > a.revenue ? mo : a), list[0]);", "best = list.reduce((a, mo) => (mo.planted > a.planted ? mo : a), list[0]);",
         "the year in Revenue: its head says"),
        ("the year stays over the window when Loose ends is pressed", "maplens.js",
         "document.addEventListener('pointerdown', e => { if (year && !year.contains(e.target)", "document.addEventListener('pointerdown', e => { if (false && year && !year.contains(e.target)",
         "Loose ends, pressed while the year is open"),
        ("ground for personal use is not said to earn nothing", "maplens.js",
         "if (x.grown === 'personal') return 'Grown for personal use · no revenue';", "if (false) return 'Grown for personal use · no revenue';",
         "Revenue: a bed marked for personal use"),
        ("a space with plantings counts as in use all season", "maplens.js",
         "if (eng.cropsAt(b.id, d).length) held++;", "if (eng.plantingsIn(b.id).length) held++;",
         "In use: a bed's share of the season"),
        ("the season is counted a day long, so full ground never reads 100%", "maplens.js",
         "share: held / season.days, use,", "share: held / (season.days + 1), use,",
         "In use: a bed planted all season"),
        ("the lens is not kept for the browser", "maplens.js",
         "try { root.localStorage.setItem(KEY, choice); }", "try { root.localStorage.removeItem(KEY); }",
         "the lens is kept across a reload"),
        ("the lens is written into the plan", "maplens.js",
         "    choice = key; lens = lensOf(key);\n", "    choice = key; lens = lensOf(key); App.state.plan.settings.mapLens = key;\n",
         "the lens is kept across a reload"),
        # the key's heading as the menu of the four (#139, build 1)
        ("the key's heading opens nothing when pressed", "maplens.js",
         "btn.addEventListener('click', () => openMenu());", "btn.addEventListener('click', () => {});",
         "the menu holds the four"),
        ("the colours' menu has no chevron", "app.css",
         ".tool-btn.lens-btn::after { content: \"\";", ".tool-btn.lens-btn::after { content: none;",
         "the colours' menu is one of the map's tools"),
        ("the colours' menu stands left of Edit layout", "maplens.js",
         "$('mapLabelToggle').after(btn);", "$('mapEditToggle').before(btn);",
         "the colours' menu is one of the map's tools"),
        ("the colours' menu opens over its button", "maplens.js",
         "menu.style.top = Math.round(r.bottom + 6) + 'px';", "menu.style.top = Math.round(r.top - 6 - menu.offsetHeight) + 'px';",
         "the menu holds the four"),
        ("the key's heading keeps On this date whatever is chosen", "map.js",
         "$('mapBar').querySelector('.bar-title').textContent = Lens.legend(host);", "Lens.legend(host);",
         "each of the four, chosen one at a time"),
        ("the menu leaves Whole season out", "maplens.js",
         "    ['season', 'Whole season', 'Every crop each space grows this year, in bands'],\n", "",
         "the menu holds the four"),
        ("the heading says On this date over the season's bands", "map.js",
         "$('mapBar').querySelector('.bar-title').textContent = seasonOn() ? 'Whole season' : 'On this date';", "$('mapBar').querySelector('.bar-title').textContent = 'On this date';",
         "each of the four, chosen one at a time"),
        ("the season, asked for over a lens, keeps the lens's colours", "maplens.js",
         "    choice = key; lens = lensOf(key);\n", "    choice = key; if (key !== 'season') lens = lensOf(key);\n",
         "Whole season and a lens cannot both be on"),
        ("the arrow keys do not go round the menu", "maplens.js",
         "const to = { ArrowDown: (i + 1) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];", "const to = { ArrowDown: Math.min(i + 1, n - 1), ArrowUp: Math.max(i - 1, 0), Home: 0, End: n - 1 }[e.key];",
         "the menu works from the keyboard"),
        ("Escape in the menu also lets go of what is picked", "maplens.js",
         "if (menu) { e.preventDefault(); e.stopImmediatePropagation(); closeMenu(true); return; }", "if (menu) { closeMenu(true); return; }",
         "the menu works from the keyboard"),
        ("Whole season is not kept", "maplens.js",
         "try { root.localStorage.setItem(KEY, choice); }", "try { root.localStorage.setItem(KEY, lens); }",
         "Whole season is kept across a reload"),
        ("moving the date leaves the map on the whole season", "map.js",
         "if (seasonOn() && detail && detail.moved && App.state.view === 'map' && root.LRFMapLens) root.LRFMapLens.toDate();", "if (seasonOn()) { /* nothing */ }",
         "moving the map's date shows that day"),
        ("moving the date keeps On this date in the browser", "maplens.js",
         "if (!(opts && opts.passing)) try {", "try {",
         "moving the map's date shows that day"),
        ("an earlier build's In the ground is kept", "maplens.js",
         "old === 'revenue' || old === 'use' ? old : null;", "known(old) ? old : null;",
         "a choice kept by an earlier build"),
        ("a kept value this build does not know is taken as it is", "maplens.js",
         "const start = known(kept) ? kept :", "const start = kept != null ? kept :",
         "a kept value this build does not know"),
        ("Year goes back among the map's tools", "maplens.js",
         "$('dateNext').after(yearBtn);", "document.querySelector('.map-tools').append(yearBtn);",
         "the map's top right is one row of eight"),
        ("Year stays on the Timeline", "app.css",
         "body[data-layout] #mapYearBtn, body:not([data-view=\"map\"]) #mapYearBtn { display: none; }", "body[data-layout] #mapYearBtn { display: none; }",
         "Year stands beside the map's date"),
        ("the map's date opens no calendar", "season.js",
         "$('dateOpen').addEventListener('click', () => { if (playing) stop(); openCalendar(); });", "$('dateOpen').addEventListener('click', () => { if (playing) stop(); });",
         "the map's date opens the planner's own calendar"),
        ("the date's calendar opens over the date, not above it", "season.js",
         "says, hook: 'map-date', above: true,", "says, hook: 'map-date', above: false,",
         "the map's date opens the planner's own calendar"),
        ("Edit layout leaves the season's bands off when it closes", "mapedit.js",
         "    if (M.wholeSeason()) M.repaint();\n", "",
         "Whole season comes back after Edit layout"),
        ("a change of the plan closes the map's own calendar", "card.js",
         "    if (!own) { closePops(); return; }", "    { closePops(); return; }",
         "the map's date calendar stays open when the plan changes"),
        ("a change of the plan leaves a side panel's calendar open on a button that is gone", "card.js",
         "const own = cal && cal.lrfAnchor && cal.lrfAnchor.id === 'dateOpen' && cal.lrfAnchor.isConnected;", "const own = cal && cal.lrfAnchor && cal.lrfAnchor.isConnected && !cal.lrfAnchor.closest('.lrf-card');",
         "a calendar opened from the side panel's planting date"),
        ("a day picked in the date's calendar is taken a day late", "season.js",
         "pick: value => { const d = E.s2d(value); if (E.validDate(d)) App.setDate(d); } });", "pick: value => { const d = E.s2d(value); if (E.validDate(d)) App.setDate(E.addDays(d, 1)); } });",
         "a day picked in the calendar is the map's date"),
        ("the lens's colours stay while a planting is carried", "app.css",
         "body:not(.armed):not([data-layout]) #map.lens-on:not(.dropping) .bed.lensed .bed-fill {", "body:not(.armed):not([data-layout]) #map.lens-on .bed.lensed .bed-fill {",
         "in a lens a planting is dragged"),
        ("Edit layout draws the ground in the lens's colours", "app.css",
         "body:not(.armed):not([data-layout]) #map.lens-on:not(.dropping) .bed.lensed .bed-base {", "body:not(.armed) #map.lens-on:not(.dropping) .bed.lensed .bed-base {",
         "Edit layout draws the ground"),
        ("a month's map draws a space as planted whenever it is planted at all", "maplens.js",
         "here = status.crops.length > 0,", "here = x.planted,",
         "the year: a space empty on a month's 15th"),
        ("a month counts the spaces planted on its first day, not its 15th", "maplens.js",
         "const status = eng.bedStatus(x.bed, date),", "const status = eng.bedStatus(x.bed, new Date(year, k, 1)),",
         "the year: a space empty on a month's 15th"),
        ("a press on a month takes the map to the month before", "maplens.js",
         "App.setDate(new Date(App.planYear(), k, 15));", "App.setDate(new Date(App.planYear(), k - 1, 15));",
         "a press on a month closes the year"),
        ("the year stands at the left of a wide window", "app.css",
         "repeat(var(--year-cols), var(--year-w)); gap: var(--space-16); justify-content: center;", "repeat(var(--year-cols), var(--year-w)); gap: var(--space-16); justify-content: start;",
         "the year fits the window"),
    ],
}
if mode == "list":
    print(json.dumps({k: len(v) for k, v in faults.items()}))
    sys.exit()

selected = [f for f in faults[mode] if not terms or any(t.lower() in f[0] for t in terms)]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]
missed, broken, caught = [], [], []
work.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=work) as tmp:
    copy = Path(tmp) / "app"
    shutil.copytree(app, copy)
    check = tests / "map_lenses_check.py"
    command = ["python3", "-I", str(check), str(copy), str(Path(tmp) / "shots")]
    env = {**os.environ, "WIDTHS": "1707"}
    lines = check.read_text().replace("\\'", "'")   # the lines as they read, without their escapes

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=600, env=env)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    baseline, said = run()
    if baseline.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

    for name, filename, before, after, line in selected:
        path = copy / ("css" if filename.endswith(".css") else "js") / filename
        original = path.read_text()
        if original.count(before) != 1 or lines.count("'" + line) + lines.count('"' + line) < 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        path.write_text(original.replace(before, after))
        try:
            result, said = run()
        finally:
            path.write_text(original)
        found = bool(said) and any(label.split(": ", 1)[-1].startswith(line) for label in said.get("failed", []))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
