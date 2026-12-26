"""Deliberate faults of the polish release (0.99): each is put into a copy of the app, and the line written for it has to fail.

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
        ("the Forecast's sums and foot row lose their tabular figures", "app.css",
         ".hv tr.hv-sum td, .hv tfoot td { font: 600 var(--type-13) var(--body); font-variant-numeric: tabular-nums;", ".hv tr.hv-sum td, .hv tfoot td { font: 600 var(--type-13) var(--body);",
         "1. the Forecast table is in the text typeface"),
        ("the Timeline's lengths lose their tabular figures", "app.css",
         ".tl-label small { font: 500 var(--type-11) var(--body); font-variant-numeric: tabular-nums; color: var(--muted); }", ".tl-label small { font: 500 var(--type-11) var(--body); color: var(--muted); }",
         "1. the Timeline's lengths, months and counts"),
        ("Crop data's figures lose their tabular figures", "app.css",
         ".cd-list.typed .cd-f { font-variant-numeric: tabular-nums; }", ".cd-list.typed .cd-f { font-variant-numeric: normal; }",
         "1. Crop data is in the text typeface"),
        ("the Forecast's rows grow with the new face", "app.css",
         ".hv td.hv-c { min-width: 42px;", ".hv td.hv-c { padding-block: 9px; min-width: 42px;",
         "1. the Forecast table keeps its density"),
        ("the plate is a strong tint of the crop", "app.css",
         ".tl-bar .tl-name { background: color-mix(in srgb, var(--crop) 26%, #fff);", ".tl-bar .tl-name { background: color-mix(in srgb, var(--crop) 80%, #fff);",
         "2. the name reads at 4.5:1"),
        ("the plate sits at the top of the bar", "app.css",
         "height: 12px; line-height: 12px; margin-top: 2px; text-shadow: none; }", "height: 12px; line-height: 12px; margin-top: 0px; text-shadow: none; }",
         "2. a bar's name stands on a plate"),
        ("the tables' pages go back to being centred each in its own width", "app.css",
         ".as-wrap { max-width: 1040px; margin: 0 auto 0 var(--frame-edge);", ".as-wrap { max-width: 1040px; margin: 0 auto;",
         "3. at"),
        ("Tasks stands at the frame's edge", "app.css",
         ".sw-wrap { max-width: 1040px; margin-inline: auto;", ".sw-wrap { max-width: 1040px;",
         "3. at"),
        ("Water stands at the frame's edge", "app.css",
         "#wfWrap { max-width: 1040px; margin-inline: auto;", "#wfWrap { max-width: 1040px; margin-inline: var(--frame-edge) auto;",
         "3. at"),
        ("Seeds starts its list at the frame's edge", "app.css",
         ".sd-main { display: grid; grid-template-rows: auto auto auto minmax(0, 1fr); min-width: 0; min-height: 0; }", ".sd-main { display: grid; grid-template-rows: auto auto auto minmax(0, 1fr); min-width: 0; min-height: 0; padding-left: var(--frame-edge); }",
         "3. at"),
        ("every Saved line is cut to its first word", "app.js",
         "const rest = state2 === 'saved' && text === 'Saved on this device' ? text.slice(5) : '';", "const rest = state2 === 'saved' && /^Saved./.test(text) ? text.slice(5) : '';",
         "4. the cloud waiting"),
        ("every cloud failure is said as Saved", "app.js",
         "    sayStatus(el, text, state2, title, ask, state2 === 'error' && !f.conflict && info.state !== 'held');", "    if (ask) { text = 'Saved on this device'; state2 = 'saved'; }\n    sayStatus(el, text, state2, title, ask, state2 === 'error' && !f.conflict && info.state !== 'held');",
         "4. the cloud waiting"),
        ("a failed save is said as Saved", "app.js",
         "    sayStatus(el, text, state2, title, ask, state2 === 'error' && !f.conflict && info.state !== 'held');", "    if (info.state === 'error') { text = 'Saved on this device'; state2 = 'saved'; }\n    sayStatus(el, text, state2, title, ask, state2 === 'error' && !f.conflict && info.state !== 'held');",
         "4. a save that fails is said as failed"),
        ("a failure is cut to its first word like Saved", "app.js",
         "const rest = state2 === 'saved' && text === 'Saved on this device' ? text.slice(5) : '';", "const rest = (state2 === 'saved' || state2 === 'error') && text.length > 5 ? text.slice(5) : '';",
         "4. a failure is said in full"),
        ("the menu does not say the status", "app.js",
         "const said = document.getElementById('saveSaid');", "const said = null;",
         "4. pressed, it opens what Backup opened"),
        ("the status is said whole at rest", "app.js",
         "el.replaceChildren(rest ? 'Saved' : text);", "el.replaceChildren(text);",
         "4. at rest on this device"),
        ("with a plan folder a click on the status opens the menu", "main.js",
         "    if (f.connected && !f.conflict) { App.saveNow(); return; }\n", "",
         "4. with a plan folder"),
        ("the farm's name is a small target", "parts.css",
         ".np-farm-key { display: flex; align-items: baseline; gap: var(--np-space-4); max-width: 100%; height: var(--np-key-bar); padding: var(--np-space-8) var(--np-space-8) var(--np-space-8) var(--np-space-16);", ".np-farm-key { display: flex; align-items: baseline; gap: var(--np-space-4); max-width: 100%; height: 24px; padding: 0 var(--np-space-8);",
         "4. the farm's name, which opens the Save menu"),
        ("saving that goes well is said in the bar", "main.js",
         "saved.hidden = !['error', 'unsaved'].includes(saved.dataset.state) && WELL.test(said);", "saved.hidden = false;",
         "4. at rest on this device the bar says nothing"),
        ("the cloud waiting is taken for all being well", "main.js",
         "^Saved(?!.*cloud waiting$)/", "^Saved/",
         "4. the cloud waiting"),
        ("the header keeps the planner's name for every farm", "main.js",
         "document.querySelector('.np-farm-name').textContent =", "document.querySelector('.np-farm-name').title =",
         "5. the header names the farm"),
        ("nothing leaves the bar where room is short", "main.js",
         "    for (let n = 1; !fits() && n <= LEAVES.length; n++) bar.dataset.gone = LEAVES.slice(0, n).join(' ');\n", "",
         "5. for a farm's name of 12, 30 and 60"),
        ("the farm's name is never cut shorter", "main.js",
         "'tail', 'mic', 'name', 'snug'];", "'tail', 'mic'];",
         "5. for a farm's name of 12, 30 and 60"),
        ("the header is measured again only when the window changes, not when its parts grow", "main.js",
         "    if (!fitQueued) {\n", "    if (false) {\n",
         "5. for a farm's name of 12, 30 and 60"),
        ("everything leaves the bar at once", "main.js",
         "LEAVES.slice(0, n).join(' ')", "LEAVES.join(' ')",
         "5. a thing leaves the bar only as far"),
        ("the planner's hint is on the Map alone", "ui.js",
         "const TIP_IN = '#mapPage, #mapView, #timelineView, #harvestView, #assumeView'", "const TIP_IN = '#mapPage'",
         "7. on the Map, Timeline, Forecast and Crop data"),
        ("an arrow in a drop-down leaves the keyboard's mark, and the focus given back brings the hint", "ui.js",
         "(!e.key.startsWith('Arrow') || e.target.matches('input, textarea, select'))", "!e.key.startsWith('Arrow')",
         "7. an arrow that changes a drop-down's value"),
        ("a press on the status closes the open menu", "main.js",
         "$('dataMenu').hidden = false; $('dataBtn').setAttribute('aria-expanded', 'true');   // the farm's name is the toggle", "$('dataMenu').hidden = !$('dataMenu').hidden; $('dataBtn').setAttribute('aria-expanded', 'true');   // the farm's name is the toggle",
         "4. with the menu open, a press on the status"),
        ("a focus given back after Enter brings the hint", "ui.js",
         "    else if (e.key !== 'Shift' && (!e.key.startsWith('Arrow') || e.target.matches('input, textarea, select'))) byKeys = false;\n", "",
         "7. a figure typed and Enter"),
        ("the farm's name is squeezed where there is room", "parts.css",
         ".np-farm-name { max-width: 240px;", ".np-farm-name { max-width: 120px;",
         "5. a 30-letter name at 1600"),
        ("a word whose pages are switched off keeps its place", "main.js",
         "      word.hidden = !pages.length;", "      word.hidden = false;",
         "6. with water, climate and orders off"),
        ("the hint reaches Tasks", "ui.js",
         "const TIP_IN = '#mapPage, #mapView, #timelineView, #harvestView, #assumeView'", "const TIP_IN = '#mapPage, #timelineView, #harvestView, #assumeView, #sowView'",
         "7. on Tasks no hint stands"),
        ("the title is not put back after the hint", "ui.js",
         "if (tipFor.lrfTip && !tipFor.hasAttribute('title')) tipFor.setAttribute('title', tipFor.lrfTip);", "",
         "7. on the Map, Timeline, Forecast and Crop data"),
        ("the keyboard's focus brings no hint", "ui.js",
         "if (el && byKeys) tipOn(el, true);", "if (el && false) tipOn(el, true);",
         "7. the keyboard's focus"),
        ("a press into a box brings the hint, and it stays while typing", "ui.js",
         "if (el && byKeys) tipOn(el, true);", "if (el && e.target.matches(':focus-visible')) tipOn(el, true);",
         "7. a press into a figure box"),
        ("Successions opens on a draft of the first crop again", "successions.js",
         "if (UI_STATE.planning && D.fresh) startDraft();", "if (UI_STATE.planning && D.fresh) startDraft({});",
         "11. opened from its tab"),
        ("New succession drafts without asking for the crop", "successions.js",
         "  function newRun() { startDraft(); render(); }", "  function newRun() { startDraft({}); render(); }",
         "11. New succession asks"),
        ("a garden picked by hand is dropped on a change of crop", "successions.js",
         "const suits = was && D.gardenHand;", "const suits = false;",
         "11. a garden picked by hand is kept"),
        ("the garden the planner chose keeps the mark of one picked by hand", "successions.js",
         "    if (!suits) D.gardenHand = false;", "    if (!suits) void 0;",
         "11. the garden the planner chose for the second crop"),
        ("a garden is kept whatever the next crop", "successions.js",
         "const suits = was && D.gardenHand;", "const suits = true;",
         "11. a garden picked by hand is kept"),
        ("a sowing day already past is not said", "successions.js",
         "past = kept ? [] : all.filter(x => E.validDate(x.sow) && E.d2s(x.sow) < E.d2s(today));", "past = [];",
         "10. each planting due before"),
        ("a sowing due on the real day is said past", "successions.js",
         "past = kept ? [] : all.filter(x => E.validDate(x.sow) && E.d2s(x.sow) < E.d2s(today));", "past = kept ? [] : all.filter(x => E.validDate(x.sow) && x.sow < today);",
         "10. a sowing due on the real day"),
        ("a later plan year marks sowings before the Map day past", "successions.js",
         "const today = new Date(), past = kept", "const today = App.state.date, past = kept",
         "10. a later plan year shows no past sowings"),
        ("a kept run's missing number is not said", "successions.js",
         "if (!have.has(k)) gaps.push(k);", "if (!have.has(k) && false) gaps.push(k);",
         "9. a kept succession with numbers missing"),
        ("a kept run says nothing of the numbers after its last kept one", "successions.js",
         "for (let k = 1; k <= Math.max(span, Math.max(0, ...have) - 1); k++)", "for (let k = 1; k <= Math.max(0, ...have) - 1; k++)",
         "9. a kept succession with numbers missing"),
        ("the app folder stops asking for its own plan", "app.js",
         "const site = !!document.querySelector('link[rel=\"manifest\"]');", "const site = true;",
         "13. the built site asks for no plan"),
        ("Seeds' boxes give up the room of their arrow", "app.css",
         ".sd-var .sd-from select { appearance: none; padding-right: var(--space-24);", ".sd-var .sd-from select { appearance: none; padding-right: var(--space-4);",
         "8. Seeds draws a box's arrow"),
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
