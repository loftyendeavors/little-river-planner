"""Deliberate faults of the crop guide (#495): each is put into a copy of the repo, and the named line has to fail.

  python3 -I mutate_cropguide.py <repo> <work> <tests> <plan.json> list | node [words…]

Covers js/cropguide.js (data-only, source/date/kind/opened metadata, 18-month staleness, Dec 16 tomato figures,
pepper/cucumber parity), js/climate.js and js/farmcore.js (send gate for opened: false and starting values,
ramped settling, dayHeat/dayVent, flower/flowering floors, crop paceStep, no inline crop tables), index.html
load order, and docs/crop-guide.md sync with tools/crop_guide_doc.cjs.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

repo, work, tests, plan = map(Path, sys.argv[1:5])
mode, *terms = sys.argv[5:]

faults = {
    "node": [
        ("cropguide exports a function instead of data only", "js/cropguide.js",
         "const data = { KINDS, SOURCES, crops, kcOnly, problems, work };",
         "const data = { KINDS, SOURCES, crops, kcOnly, problems, work, helper: () => 1 };",
         "js/cropguide.js is data only"),
        ("a tomato figure loses its source", "js/cropguide.js",
         "source: ['nederhoff2021', 'ontario836c'],",
         "source: [],",
         "every figure in js/cropguide.js carries a valid kind"),
        ("a figure names an unknown source key", "js/cropguide.js",
         "source: ['nederhoff2021', 'ontario836c'],",
         "source: ['unknownSource'],",
         "every figure in js/cropguide.js carries a valid kind"),
        ("a figure carries an impossible calendar date", "js/cropguide.js",
         "          label: '24-hour average',\n          value: { dull: [64, 65], bright: [72, 75] },\n          unit: '°F',\n          source: ['nederhoff2021', 'ontario836c'],\n          checked: '2026-12-15',",
         "          label: '24-hour average',\n          value: { dull: [64, 65], bright: [72, 75] },\n          unit: '°F',\n          source: ['nederhoff2021', 'ontario836c'],\n          checked: '2026-02-30',",
         "every figure in js/cropguide.js carries a valid kind"),
        ("a sourced figure omits opened", "js/cropguide.js",
         "          label: '24-hour average',\n          value: { dull: [64, 65], bright: [72, 75] },\n          unit: '°F',\n          source: ['nederhoff2021', 'ontario836c'],\n          checked: '2026-12-15',\n          kind: 'sourced',\n          opened: false",
         "          label: '24-hour average',\n          value: { dull: [64, 65], bright: [72, 75] },\n          unit: '°F',\n          source: ['nederhoff2021', 'ontario836c'],\n          checked: '2026-12-15',\n          kind: 'sourced'",
         "every figure in js/cropguide.js carries a valid kind"),
        ("a bare number sneaks outside a figure object", "js/cropguide.js",
         "measure: 'headMm',\n        paceField: 'newClusters',",
         "measure: 'headMm',\n        paceField: 'newClusters',\n        strayTemp: 72,",
         "every figure in js/cropguide.js carries a valid kind"),
        ("a figure not reviewed for over 18 months passes", "js/cropguide.js",
         "          label: '24-hour average',\n          value: { dull: [64, 65], bright: [72, 75] },\n          unit: '°F',\n          source: ['nederhoff2021', 'ontario836c'],\n          checked: '2026-12-15',",
         "          label: '24-hour average',\n          value: { dull: [64, 65], bright: [72, 75] },\n          unit: '°F',\n          source: ['nederhoff2021', 'ontario836c'],\n          checked: '2024-01-01',",
         "no figure in js/cropguide.js is older than 18 months"),
        ("a Dec 16 tomato figure is marked opened true before checking", "js/cropguide.js",
         "          label: 'Day, heat to',\n          value: { dull: 66, bright: 70 },\n          unit: '°F',\n          source: ['ontario836c'],\n          sourceDetail: 'Table 2 (19 and 21 °C)',\n          checked: '2026-12-15',\n          kind: 'sourced',\n          opened: false",
         "          label: 'Day, heat to',\n          value: { dull: 66, bright: 70 },\n          unit: '°F',\n          source: ['ontario836c'],\n          sourceDetail: 'Table 2 (19 and 21 °C)',\n          checked: '2026-12-15',\n          kind: 'sourced',\n          opened: true",
         "every tomato figure from the Dec 16 guide carries kind sourced"),
        ("sendBlocker lets an opened: false figure pass", "js/climate.js",
         "if (entry.kind === 'sourced' && entry.opened !== true) {",
         "if (false && entry.kind === 'sourced' && entry.opened !== true) {",
         "nothing that can send to a controller accepts"),
        ("sendBlocker lets a starting value pass", "js/climate.js",
         "if (entry.kind === 'starting') {",
         "if (false && entry.kind === 'starting') {",
         "nothing that can send to a controller accepts"),
        ("farmcore climateFor skips the paceStep send blocker", "js/farmcore.js",
         "      if (paceSteps) {\n        const paceBlock = C.sendBlocker(crop, 'climate.paceStep', guideCrop.climate.paceStep);",
         "      if (false && paceSteps) {\n        const paceBlock = C.sendBlocker(crop, 'climate.paceStep', guideCrop.climate.paceStep);",
         "nothing that can send to a controller accepts"),
        ("toHouses always marks canSend true", "js/farmcore.js",
         "canSend: !!c.canSend,",
         "canSend: true,",
         "nothing that can send to a controller accepts"),
        ("a crop source URL returns to js/climate.js", "js/climate.js",
         "const SKY_SOURCE = 'https://www.fao.org/4/x0490e/x0490e07.htm';",
         "const SKY_SOURCE = 'https://nevegetable.org/crops/tomato-greenhouse-and-high-tunnel';",
         "no crop steering, climate or water-model figure table sits in any other file of js/"),
        ("numeric PACE_STEP returns to js/farmcore.js", "js/farmcore.js",
         "const PACE_STEP = Object.fromEntries(Object.entries(C.recipes).map(([crop, recipe]) => [crop, recipe.paceStep]));",
         "const PACE_STEP = 1;",
         "no crop steering, climate or water-model figure table sits in any other file of js/"),
        ("an inline crop figure table sneaks into another js file", "js/farmweek.js",
         "const SAME_WEEK = 7;",
         "const SAME_WEEK = 7;\n  const _sneaky = { tomato: 70, pepper: 70 };",
         "no crop steering, climate or water-model figure table sits in any other file of js/"),
        ("index.html loads cropguide.js after climate.js", "index.html",
         '<script src="js/cropguide.js"></script>\n<script src="js/climate.js"></script>',
         '<script src="js/climate.js"></script>\n<script src="js/cropguide.js"></script>',
         "no crop steering, climate or water-model figure table sits in any other file of js/"),
        ("climate advise drops dayHeat from tomato targets", "js/climate.js",
         "    if (dayHeat !== null) {\n      targets.dayHeat = round(dayHeat);\n    }",
         "    if (false && dayHeat !== null) {\n      targets.dayHeat = round(dayHeat);\n    }",
         "tomato advice matches the Dec 16 guide"),
        ("climate advise ignores dayHeat and dayFloor when computing daysp1", "js/climate.js",
         "const set = { daysp1: settling ? base : Math.max(ventSet, base, heatSet), nitsp1: base };",
         "const set = { daysp1: settling ? base : Math.max(ventSet, base), nitsp1: base };",
         "tomato advice matches the Dec 16 guide"),
        ("climate advise omits day-band flag when holding day heat pushes cooling past vent-at", "js/climate.js",
         "if (!settling && finite(dayHeatFloor) && set.daysp1 > ventSet && set.daysp1 + cool > day) {",
         "if (false && !settling && finite(dayHeatFloor) && set.daysp1 > ventSet && set.daysp1 + cool > day) {",
         "tomato advice matches the Dec 16 guide"),
        ("tomato settling stops ramping down by 2 °F a day", "js/climate.js",
         "return Math.max(settle.endTemp, start - step * (dayIndex - hold + 1));",
         "return start;",
         "tomato advice matches the Dec 16 guide"),
        ("tomato flowerFloor (60 °F) is ignored in climate recipes", "js/climate.js",
         "floor: b.flowerFloor ? b.flowerFloor.value : b.flowerDrop.value[0],",
         "floor: b.flowerDrop.value[0],",
         "tomato advice matches the Dec 16 guide"),
        ("tomato dayFloweringMin (64 °F) is ignored for dayHeat in farmcore", "js/farmcore.js",
         "const dayHeat = hasHeat ? stack('dayHeat', dayFloor, dayT.target) : null;",
         "const dayHeat = hasHeat ? stack('dayHeat', floor, dayT.target) : null;",
         "tomato advice matches the Dec 16 guide"),
        ("tomato paceStep falls back to 1 °F", "js/climate.js",
         "paceStep: mid(c.paceStep.value),",
         "paceStep: 1,",
         "tomato advice matches the Dec 16 guide"),
        ("a pepper target drifts from climate.js", "js/cropguide.js",
         "value: { dull: 70, bright: 75 },\n          unit: '°F',\n          source: ['albertaPepper'],",
         "value: { dull: 70, bright: 76 },\n          unit: '°F',\n          source: ['albertaPepper'],",
         "pepper and cucumber targets, bounds, settling"),
        ("docs/crop-guide.md drifts from js/cropguide.js", "docs/crop-guide.md",
         "| Day, heat to | 66 °F | 70 °F |",
         "| Day, heat to | 67 °F | 70 °F |",
         "docs/crop-guide.md matches what tools/crop_guide_doc.cjs writes"),
        ("wilt is given a water signal", "js/cropguide.js",
         "      label: 'Wilting plants',\n      signals: { task: 'Check the stem base and the roots before you water.' },",
         "      label: 'Wilting plants',\n      signals: { soil: 'drier', task: 'Check the stem base and the roots before you water.' },",
         "walk problem names (#1087)"),
        ("a feeding sign leans the feed", "js/cropguide.js",
         "      label: 'Looks like low potassium',\n      element: 'K',",
         "      label: 'Looks like low potassium',\n      element: 'K',\n      balance: 'leafy',",
         "walk feeding signs and fruit troubles (#1088)"),
        ("thrips is flagged as a leaf disease", "js/cropguide.js",
         "    thrips: {\n      problemKind: 'pest',\n      label: 'Thrips',",
         "    thrips: {\n      problemKind: 'pest',\n      leafDisease: true,\n      label: 'Thrips',",
         "leaf disease flag (#1112)"),
    ],
}

if mode == "list":
    print(json.dumps({k: len(v) for k, v in faults.items()}))
    sys.exit()

selected = [f for f in faults[mode] if not terms or any(t.lower() in f[0].lower() for t in terms)]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]
missed, broken, caught = [], [], []
work.mkdir(parents=True, exist_ok=True)

with tempfile.TemporaryDirectory(dir=work) as tmp:
    copy = Path(tmp) / "repo"
    shutil.copytree(repo / "js", copy / "js")
    (copy / "docs").mkdir()
    shutil.copy2(repo / "docs" / "crop-guide.md", copy / "docs" / "crop-guide.md")
    shutil.copy2(repo / "index.html", copy / "index.html")
    (copy / "tools").mkdir()
    shutil.copy2(repo / "tools" / "crop_guide_doc.cjs", copy / "tools" / "crop_guide_doc.cjs")
    (copy / "tests").mkdir()
    check = copy / "tests" / "cropguide_test.cjs"
    shutil.copy2(tests / "cropguide_test.cjs", check)

    def run():
        result = subprocess.run(
            ["node", str(check), str(copy), str(plan), str(copy / "docs" / "crop-guide.md")],
            capture_output=True, text=True, timeout=120
        )
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try:
            return result, json.loads(last[last.index("{"):])
        except Exception:
            return result, None

    baseline, said = run()
    if baseline.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

    for name, relpath, before, after, line in selected:
        target = copy / relpath
        original = target.read_text()
        if original.count(before) != 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        target.write_text(original.replace(before, after))
        try:
            result, ran = run()
        finally:
            target.write_text(original)
        found = bool(ran and any(f["name"].startswith(line) for f in ran.get("failed", [])))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)

print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
