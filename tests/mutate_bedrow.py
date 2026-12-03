"""Deliberate faults of a bed's open row with Remove (0.107): each is put into a copy of the app, and the line written for it has to fail.

  python3 -I mutate_bedrow.py <app> <work> <tests> list | page [words…]

page: the bed's season in a real browser, in the side panel and on the card (bed_season_check.py). A fault names the first words
of the line that has to catch it.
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
        ("a planting with recorded work is removed without asking", "card.js",
         "    if (!recordedWork(p)) { App.removePlantings([p.id]); return; }", "    if (true) { App.removePlantings([p.id]); return; }",
         "with its work recorded, Remove reads Remove…"),
        ("the question never offers Mark as failed", "card.js",
         "        canFail ? ['fail', 'Mark as failed…', () => markFailed(p, anchor)] : null,", "        null,",
         "with its work recorded, Remove reads Remove…"),
        ("Mark as failed in the question opens nothing", "card.js",
         "['fail', 'Mark as failed…', () => markFailed(p, anchor)]", "['fail', 'Mark as failed…', () => {}]",
         "Mark as failed… from that question"),
        ("Remove anyway removes nothing", "card.js",
         "        ['remove', 'Remove anyway', () => App.removePlantings([p.id]), null, 'bad']].filter(Boolean) }, anchor);", "        ['remove', 'Remove anyway', () => {}, null, 'bad']].filter(Boolean) }, anchor);",
         "Remove anyway takes it out"),
        ("Remove sits beside Planting details, not at the far end", "app.css",
         ".bed-planting-acts { display: flex; align-items: center; justify-content: space-between;", ".bed-planting-acts { display: flex; align-items: center; justify-content: flex-start;",
         "Planting details is a bordered button and Remove"),
        ("Planting details is drawn as a link again", "card.js",
         "h('button.btn.small', { type: 'button', dataset: { hook: 'bed-planting-full' }", "h('button.link', { type: 'button', dataset: { hook: 'bed-planting-full' }",
         "Planting details is a bordered button and Remove"),
        ("Remove on a planting with no record removes nothing", "card.js",
         "    if (!recordedWork(p)) { App.removePlantings([p.id]); return; }", "    if (!recordedWork(p)) return;",
         "one click on Remove takes the planting out"),
        ("the Delete key does not reach the open row", "main.js",
         "App.state.sel.type === 'bed' && root.LRFCard && root.LRFCard.removeOpenRow()) {", "App.state.sel.type === 'bed' && false) {",
         "the Delete key removes an open row's planting"),
        ("Delete on another view removes the row left open", "card.js",
         " && b.getClientRects().length > 0 && !b.closest('[hidden], [inert]'));", ");",
         "with the row open and another view on screen"),
        ("the row's Remove acts on a floating card during its exit", "card.js",
         "b.closest('[hidden], [inert]')", "b.closest('[hidden]')",
         "with the row open and another view on screen"),
        ("Delete or Backspace in a modal removes the row behind it", "main.js",
         "const OVER = ['dialog:modal', '.card-cal',", "const OVER = ['.card-cal',",
         "Delete and Backspace in What changed leave the open row"),
        ("the Delete key removes recorded work without asking", "card.js",
         "    if (!btn) return false;\n    removeRow(p, btn);", "    if (!btn) return false;\n    App.removePlantings([p.id]);",
         "with its work recorded, the Delete key asks"),
        ("Delete in the open row's date picker removes the planting", "main.js",
         "'dialog:modal', '.card-cal', '.card-menu',", "'dialog:modal', '.card-menu',",
         "with a day focused in the open row's date picker"),
        ("Delete in the open question removes without the question's word", "main.js",
         "'.card-cal', '.card-menu', '#shareAsk']", "'.card-cal', '#shareAsk']",
         "with the question open, Delete and Backspace"),
        ("a refusal from a picked planting is said nowhere", "app.js",
         "select(was); if (why) { toast(why); emit('refused'); } }", "select(was); }",
         "Delete on a picked planting with a recorded harvest"),
        ("Delete under the share question removes the open row", "main.js",
         "'.card-menu', '#shareAsk']", "'.card-menu']",
         "with the share question open, Delete and Backspace"),
        ("Delete under the data menu removes the open row", "main.js",
         "    if (removing && (document.querySelector(OVER) || !menu.hidden)) return;", "    if (removing && document.querySelector(OVER)) return;",
         "with the backup menu open, Delete and Backspace"),
        ("Delete on Tasks removes the planting picked on the Map", "main.js",
         "    if (removing && App.state.view !== 'map' && App.state.view !== 'timeline') return;\n", "",
         "with a planting picked and Tasks on screen"),
        ("a refused removal still says Removed and offers Undo", "app.js",
         "ops)) {\n      if (was !== state.sel) select(was);\n      return false;\n    }", "ops) && false) {\n      if (was !== state.sel) select(was);\n      return false;\n    }",
         "a removal refused for a recorded harvest"),
        ("the days in the bed end a day late", "card.js",
         "E.validDate(through) ? span(from, through) :", "E.validDate(through) ? span(from, E.addDays(through, 1)) :",
         "an open row says the days it holds the bed"),
        ("a second window can remove", "card.js",
         "        readOnly ? null : h('button.btn.quiet.small.bed-planting-remove'", "        false ? null : h('button.btn.quiet.small.bed-planting-remove'",
         "a secondary window has no Remove"),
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
    check = tests / "bed_season_check.py"
    command = ["python3", "-I", str(check), str(copy), str(Path(tmp) / "shots")]
    env = dict(os.environ)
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
