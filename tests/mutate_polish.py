"""Deliberate faults of the polish release (0.98): each is put into a copy of the app, and the line written for it has to fail.

  python3 -I mutate_polish.py <app> <work> <tests> list | page [words…]

page: polish_check.py in a real browser, in the planner's own typefaces. A fault names the first words of the line that has to catch it.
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
        ("the Forecast's cells go back to the mono face", "app.css",
         ".hv td.hv-c { min-width: 42px; text-align: right; font: 500 var(--type-13) var(--body); font-variant-numeric: tabular-nums;", ".hv td.hv-c { min-width: 42px; text-align: right; font: 500 var(--type-13) var(--mono);",
         "1. the Forecast table is in the text typeface"),
        ("the Timeline's lengths lose their tabular figures", "app.css",
         ".tl-label small { font: 500 var(--type-11) var(--body); font-variant-numeric: tabular-nums; color: var(--muted); }", ".tl-label small { font: 500 var(--type-11) var(--body); color: var(--muted); }",
         "1. the Timeline's lengths and months"),
        ("the Forecast's rows grow with the new face", "app.css",
         ".hv td.hv-c { min-width: 42px;", ".hv td.hv-c { padding-block: 9px; min-width: 42px;",
         "1. the Forecast table keeps its density"),
        ("the plate is a strong tint of the crop", "app.css",
         ".tl-bar .tl-name { background: color-mix(in srgb, var(--crop) 26%, #fff);", ".tl-bar .tl-name { background: color-mix(in srgb, var(--crop) 80%, #fff);",
         "2. the name reads at 4.5:1"),
        ("the plate sits at the top of the bar", "app.css",
         "height: 12px; line-height: 12px; margin-top: 2px; text-shadow: none; }", "height: 12px; line-height: 12px; margin-top: 0px; text-shadow: none; }",
         "2. a bar's name stands on a plate"),
        ("the pages go back to being centred each in its own width", "app.css",
         ".as-wrap { max-width: 1040px; margin: 0 auto 0 var(--frame-edge);", ".as-wrap { max-width: 1040px; margin: 0 auto;",
         "3. at"),
        ("Seeds' title keeps its old top", "app.css",
         "padding: var(--space-24) var(--space-16) var(--space-8); flex-wrap: wrap; }", "padding: var(--space-12) var(--space-16) var(--space-8); flex-wrap: wrap; }",
         "3. at"),
        ("a failure is cut to its first word like Saved", "app.js",
         "const rest = state2 === 'saved' && /^Saved./.test(text) ? text.slice(5) : ''", "const rest = (state2 === 'saved' || state2 === 'error') && text.length > 5 ? text.slice(5) : ''",
         "4. a failure is said in full"),
        ("the menu does not say the status", "app.js",
         "const said = document.getElementById('saveSaid');", "const said = null;",
         "4. pressed, it opens what Backup opened"),
        ("the status is said whole at rest", "app.js",
         "el.replaceChildren(rest ? 'Saved' : busy ? '' : text);\n    if (rest || busy) el.append(h('span.save-more', rest || text));", "el.replaceChildren(text);",
         "4. at rest the header's one control says Saved"),
        ("the header keeps the planner's name for every farm", "main.js",
         "document.querySelector('.brand-name').textContent =", "document.querySelector('.brand-name').title =",
         "5. the header names the farm"),
        ("the brand's short form stays to 1680", "app.css",
         "@media (max-width: 1440px) { .top { gap: var(--space-12); } .brand-sub", "@media (max-width: 1680px) { .top { gap: var(--space-12); } .brand-sub",
         "5. the brand keeps its long form"),
        ("a failure said in full leaves the brand long", "app.css",
         "  .top:has(.save-state:is([data-state=\"error\"], [data-state=\"unsaved\"])) .brand-sub { font-size: 0; letter-spacing: 0; }\n", "",
         "5. a failure said in full still leaves"),
        ("the planner's hint is on the Map alone", "ui.js",
         "const TIP_IN = '#mapView, #timelineView, #harvestView, #assumeView'", "const TIP_IN = '#mapView'",
         "7. on the Map, Timeline, Forecast and Assumptions"),
        ("the title is not put back after the hint", "ui.js",
         "if (tipFor.lrfTip && !tipFor.hasAttribute('title')) tipFor.setAttribute('title', tipFor.lrfTip);", "",
         "7. on the Map, Timeline, Forecast and Assumptions"),
        ("the keyboard's focus brings no hint", "ui.js",
         "if (el && e.target.matches(':focus-visible')) tipOn(el, true);", "if (el && false) tipOn(el, true);",
         "7. the keyboard's focus"),
        ("Successions opens on a draft of the first crop again", "successions.js",
         "if (UI_STATE.planning && (D.fresh || !eng.crop(D.cropId))) blank();", "if (UI_STATE.planning && (D.fresh || !eng.crop(D.cropId))) seed({ cropId: eng.crop(D.cropId) ? D.cropId : undefined });",
         "11. opened from its tab"),
        ("another crop keeps any garden it can go in", "successions.js",
         "const suits = was && (was.planted || (!grown && was.kind === 'bed'));", "const suits = was;",
         "11. a crop chosen, the run is drafted"),
        ("a sowing day already past is not said", "successions.js",
         "const past = result.sowings.filter(x => E.validDate(x.sow) && x.sow < planning);", "const past = [];",
         "10. each sowing due before"),
        ("a kept run's missing number is not said", "successions.js",
         "if (!have.has(k)) gaps.push(k);", "if (!have.has(k) && false) gaps.push(k);",
         "9. a kept run with a number missing"),
        ("a sowing with no bed is said below the table again", "successions.js",
         "while (unplaced.length && unplaced[0].n < x.n) out.push(none(unplaced.shift()));", "",
         "9. in a draft a sowing with no bed"),
        ("the app folder stops asking for its own plan", "app.js",
         "const site = !!document.querySelector('link[rel=\"manifest\"]');", "const site = true;",
         "13. the built site asks for no plan"),
        ("Seeds' rows draw their arrows at rest", "app.css",
         ".sd-var:is(:hover, :focus-within) .sd-from select, #asTable", ".sd-var .sd-from select, #asTable",
         "8. Seeds and Assumptions draw"),
        ("the Assumptions' boxes give up the room of their arrow at rest", "app.css",
         "#asTable .as-from { appearance: none; padding-right: var(--space-24);", "#asTable .as-from { appearance: none; padding-right: var(--space-4);",
         "8. Seeds and Assumptions draw"),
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
    check = tests / "polish_check.py"
    command = ["python3", "-I", str(check), str(copy), str(Path(tmp) / "shots")]
    env = {**os.environ}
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
