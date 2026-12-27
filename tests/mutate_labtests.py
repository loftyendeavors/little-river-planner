"""Deliberate faults of the unified lab test record (#628, build 2 of #416): each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_labtests.py <app> <work> <tests> <plan.json> [old-js] list | node [words…]

node: legacy reconciliation, disagreement reporting, printed readings, no cross-method comparison or averaging,
baseline renewal, remembered sample names, shape, guard, merge and backup count (labtests_test.cjs).
A fault names the first words of the line that has to fail.
"""

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests, plan = map(Path, sys.argv[1:5])
rest = sys.argv[5:]
if rest and rest[0] not in ("list", "node"):
    old = rest[0]
    rest = rest[1:]
else:
    old = os.environ.get("OLD", "")
mode, *terms = rest

faults = {
    "node": [
        ("same report in labReports and labs is not merged", "labtests.js",
         "if (groupsAgree) {",
         "if (false && groupsAgree) {",
         "expected example: same report in labReports and labs"),
        ("shared reading in labReports and labs is counted twice", "labtests.js",
         "if (idx >= 0) {\n        usedB.add(idx);",
         "if (false && idx >= 0) {\n        usedB.add(idx);",
         "expected example: same report in labReports and labs"),
        ("duplicate legacy labs rows are counted twice", "labtests.js",
         "if (sameValue(hit.value, item.value)) {\n          bucket.rowIds.push(mapKey);",
         "if (false && sameValue(hit.value, item.value)) {\n          bucket.rowIds.push(mapKey);",
         "duplicate readings in legacy labs are counted once"),
        ("soil-extract legacy row is not paired with labReports", "labtests.js",
         "const kindMatch = a.kind === b.kind || (isSoilFamily(a.kind) && isSoilFamily(b.kind));",
         "const kindMatch = a.kind === b.kind;",
         "soil and soil-extract legacy rows"),
        ("disagreeing labReports and labs merge instead of staying two", "labtests.js",
         "if (compareReadings(rep.readings, grp.readings).conflicts.length === 0) {",
         "if (true) {",
         "two reports in labReports and labs that disagree"),
        ("disagreeing reports stay two without saying so", "labtests.js",
         "a.disagrees.push({ withId: b.id, analyte: c.analyte, here: c.here, there: c.there, unit: c.unit, method: c.method });",
         "void c;",
         "two reports in labReports and labs that disagree"),
        ("two different sample names under one lab order are flagged as disagreeing", "labtests.js",
         "if (sa && sb && sa !== sb) {\n      return false;\n    }",
         "if (false && sa && sb && sa !== sb) {\n      return false;\n    }",
         "two different sample names under one lab order"),
        ("two different labs with the same report number pair together", "labtests.js",
         "if (aLab && bLab && aLab !== bLab) {\n      return false;\n    }",
         "if (false && aLab && bLab && aLab !== bLab) {\n      return false;\n    }",
         "a tissue test or another lab with the same report number"),
        ("legacy labs-only row is treated as a house baseline", "labtests.js",
         "baseline: false,\n          note: '',\n          readings: [item],",
         "baseline: true,\n          note: '',\n          readings: [item],",
         "legacy labs-only tests are not marked baseline"),
        ("editing a reconciled legacy labReport resurfaces paired labs rows", "labtests.js",
         "      reportList.push(fromLegacyReport(r));",
         "      if (!savedIds.has(rid)) reportList.push(fromLegacyReport(r));",
         "saving an edit to a legacy test under its id suppresses its legacy rows"),
        ("editing a legacy labs-only test duplicates the entry", "labtests.js",
         "const combined = [...savedList, ...reconciledLegacy.filter(t => !savedIds.has(t.id))];",
         "const combined = [...savedList, ...reconciledLegacy];",
         "saving an edit to a legacy test under its id suppresses its legacy rows"),
        ("saving an edit to a legacy test leaves old rows behind", "labtests.js",
         "    stripLegacyRows(book, nextBook, dropReports, dropLabs);\n    if (row.sampleName && row.gardenId) {",
         "    if (row.sampleName && row.gardenId) {",
         "saving an edit to a legacy test under its id suppresses its legacy rows"),
        ("second edit to a moved test drops its replaces list", "labtests.js",
         "    const prevReplaces = Array.isArray(prevSaved?.replaces) ? prevSaved.replaces : [];",
         "    const prevReplaces = [];",
         "saving an edit to a legacy test under its id suppresses its legacy rows"),
        ("parsePastedReadings accepts a five-column row", "labtests.js",
         "      if (cols.length < 2 || cols.length > 6 || cols.length === 5) {",
         "      if (cols.length < 2) {",
         "parsePastedReadings reads tab-separated columns"),
        ("soilFigures reads salts from a tissue test", "labtests.js",
         "    if (test.kind != null && String(test.kind).trim() !== '' && !isSoilFamily(kindKey(test.kind))) {",
         "    if (false && test.kind != null && String(test.kind).trim() !== '' && !isSoilFamily(kindKey(test.kind))) {",
         "soilFigures reads soil baseline figures strictly"),
        ("soilFigures misreads uS/cm salts as mS/cm", "labtests.js",
         "      if (unitKey(hit.unit, aKey) !== wantUnit) {",
         "      if (false && unitKey(hit.unit, aKey) !== wantUnit) {",
         "soilFigures reads soil baseline figures strictly"),
        ("below-detection reading parses as a number", "labtests.js",
         "if (/^[+-]?(?:\\d+\\.?\\d*|\\.\\d+)$/.test(text)) {",
         "if (/\\d/.test(text)) { const m = text.match(/[+-]?(?:\\d+\\.?\\d*|\\.\\d+)/); return m ? Number(m[0]) : null; } if (false) {",
         "one record holds soil, tissue, plant sap and water tests"),
        ("different extraction methods are compared as equal", "labtests.js",
         "return normText(a.method) === normText(b.method);",
         "return true;",
         "different extraction methods or units are never compared"),
        ("different units (mmhos/cm vs uS/cm) are compared as equal", "labtests.js",
         "if (unitKey(a.unit, aKey) !== unitKey(b.unit, bKey)) {\n      return false;\n    }\n    return normText(a.method) === normText(b.method);",
         "if (false) {\n      return false;\n    }\n    return normText(a.method) === normText(b.method);",
         "different extraction methods or units are never compared"),
        ("average combines readings from different extraction methods", "labtests.js",
         "if (!comparable(first, r)) {\n        return null;\n      }",
         "if (false && !comparable(first, r)) {\n        return null;\n      }",
         "different extraction methods or units are never compared"),
        ("series mixes saturated-media and 1:2 salts on one line", "labtests.js",
         "const key = JSON.stringify([t.kind, aKey, mKey, uKey]);",
         "const key = JSON.stringify([t.kind, aKey, uKey]);",
         "series keeps saturated-media and 1:2 salts on separate lines"),
        ("series crashes on a raw stored test without bedIds", "labtests.js",
         "const beds = Array.isArray(t.bedIds) ? t.bedIds : [];",
         "const beds = t.bedIds;",
         "series and readingsOf handle stored records missing bedIds or with non-object readings"),
        ("series crashes on a non-object reading", "labtests.js",
         "for (const r of t.readings) {\n        if (!isObj(r)) {\n          continue;\n        }",
         "for (const r of t.readings) {",
         "series and readingsOf handle stored records missing bedIds or with non-object readings"),
        ("readingsOf crashes on a non-object reading", "labtests.js",
         "return test.readings.filter(r => {\n      if (!isObj(r)) {\n        return false;\n      }",
         "return test.readings.filter(r => {",
         "series and readingsOf handle stored records missing bedIds or with non-object readings"),
        ("readingOf guesses one method when two methods exist on one test", "labtests.js",
         "return hits.length === 1 ? hits[0] : null;",
         "return hits[0] || null;",
         "different extraction methods or units are never compared"),
        ("non-baseline test gets a 12-month due date", "labtests.js",
         "if (!test || !test.baseline || !validDate(test.date)) {",
         "if (!test || !validDate(test.date)) {",
         "house baseline reads the baseline mark"),
        ("houseBaseline ignores the baseline mark and picks a tissue test", "labtests.js",
         "const tests = forGarden(book, gardenId, { bedId }).filter(t => t.baseline);",
         "const tests = forGarden(book, gardenId, { bedId });",
         "house baseline reads the baseline mark"),
        ("remembered sample name fails to find its garden and beds", "labtests.js",
         "const remembered = !rawGarden && !isWater ? rememberedArea(book, fields?.sampleName) : null;",
         "const remembered = null;",
         "a remembered sample name finds its garden and beds"),
        ("labTest accepts two disagreeing readings of the same analyte and method", "labtests.js",
         "if (!sameValue(existing.value, item.value)) {\n          throw Error(`Two readings in the same test disagree",
         "if (false && !sameValue(existing.value, item.value)) {\n          throw Error(`Two readings in the same test disagree",
         "invalid tests, bad dates, missing readings, wrong beds"),
        ("removing an unknown test adds an empty labTests list", "labtests.js",
         "if (!inSaved && !dropReports.size && !dropLabs.size) {\n      return book;\n    }",
         "if (false) {\n      return book;\n    }",
         "removing a saved test drops it cleanly"),
        ("removing a conflicted moved test leaves replaced legacy rows behind", "labtests.js",
         "    if (Array.isArray(prevSaved?.replaces)) {\n      for (const ref of prevSaved.replaces) {",
         "    if (false && Array.isArray(prevSaved?.replaces)) {\n      for (const ref of prevSaved.replaces) {",
         "a legacy test moved on one device drops unchanged old rows"),
        ("kept edited legacy row is hidden instead of surfaced in disagrees", "labtests.js",
         "    for (const [owner, legacyEntries] of keptLegacy.entries()) {",
         "    for (const [owner, legacyEntries] of []) {",
         "a legacy test moved on one device drops unchanged old rows"),
        ("concurrent edits to one test merge half from each device", "merge.js",
         "'lrfNext.waterFeed.labTests[]', ",
         "",
         "concurrent edits to one test take the cloud"),
        ("same lab test typed offline on two devices stays twice", "merge.js",
         "      plan = settleLabTests(ctx, start, mine, theirs, plan);\n",
         "",
         "the same lab test typed offline on both devices is kept once"),
        ("two distinct lab tests are paired as duplicates when settling", "merge.js",
         "const idx = leftTheirs.findIndex(y => sameLabTest(x, y));",
         "const idx = 0;",
         "the same lab test typed offline on both devices is kept once"),
        ("offline lab tests with readings in different order stay twice", "merge.js",
         "    normLabText(r.method),\n  ])).sort();",
         "    normLabText(r.method),\n  ]));",
         "the same lab test typed offline on both devices is kept once"),
        ("verify refuses deduplicated offline lab test without labTestOnce excuse", "merge.js",
         " && !labTestOnce(path, rec, after)",
         "",
         "the same lab test typed offline on both devices is kept once"),
        ("unchanged replaced legacy rows are not dropped by settleMovedLabs", "merge.js",
         "      plan = settleMovedLabs(ctx, start, mine, theirs, plan);\n",
         "",
         "a legacy test moved on one device drops unchanged old rows"),
        ("edited legacy labReport is silently dropped by settleMovedLabs", "merge.js",
         "          if (unchangedRow(sRep.get(rid), mRep.get(rid), tRep.get(rid))) {",
         "          if (true) {",
         "a legacy test moved on one device drops unchanged old rows"),
        ("edited legacy labs entry is silently dropped by settleMovedLabs", "merge.js",
         "          if (unchangedRow(sLabs[k], mLabs[k], tLabs[k])) {",
         "          if (true) {",
         "a legacy test moved on one device drops unchanged old rows"),
        ("reverse-order edited legacy labs entry is dropped when cloud moved the test", "merge.js",
         "    'lrfNext.waterFeed.labs.*': joinWholeKept,\n",
         "",
         "reverse cloud-sync order keeps edited legacy labs.* entries"),
        ("settleLabTests drops replaces when deduplicating concurrent offline tests", "merge.js",
         "        const mergedRefs = [...new Set([...cleanRefs(y.replaces), ...cleanRefs(x.replaces)])].sort();\n        if (mergedRefs.length) {\n          keptReplaces.set(y.id, mergedRefs);\n        }",
         "",
         "deduplicating concurrent offline labTests carries replaces"),
        ("whole-farm water test is reassigned by rememberedArea on save", "labtests.js",
         "    const remembered = !rawGarden && !isWater ? rememberedArea(book, fields?.sampleName) : null;",
         "    const remembered = !rawGarden ? rememberedArea(book, fields?.sampleName) : null;",
         "whole-farm water tests stay whole-farm and ignore rememberedArea on save"),
        ("labTests with duplicate ids are let through by plan guard", "planshape.js",
         "if (!idsOf(list)) {\n        out.push({ level: 'hold', where, what: 'has lab tests that are not records with ids, each id once' });",
         "if (false) {\n        out.push({ level: 'hold', where, what: 'has lab tests that are not records with ids, each id once' });",
         "duplicate or missing ids and non-text fields"),
        ("labTests reading with non-text object is let through by plan guard", "planshape.js",
         "const rk = isObj(r) ? badKeyIn(r, labReadingTextKeys) : null;",
         "const rk = null;",
         "duplicate or missing ids and non-text fields"),
        ("labTests replaces with non-array or non-text object is let through by plan guard", "planshape.js",
         "if (t.replaces != null && (!Array.isArray(t.replaces) || t.replaces.some(isNonTextObj))) {",
         "if (false) {",
         "duplicate or missing ids and non-text fields"),
        ("labTests bed from another garden is not noted by plan guard", "planshape.js",
         "} else if (given(bid) && (!given(t.gardenId) || bedGarden.get(bid) !== t.gardenId)) {",
         "} else if (false) {",
         "unknown kind, bad date, missing garden or bed"),
        ("backup summary forgets to count saved labTests or double-counts legacy pair", "planio.js",
         "const labs = LT ? LT.all(book).length : countList(book.labTests) + countList(book.labReports) + countMap(book.labs);",
         "const labs = countList(book.labReports) + countMap(book.labs);",
         "a backup counts saved labTests"),
        ("a lab word disagreeing with value and range is accepted", "labtests.js",
         "if (fromRange !== word) {",
         "if (false && fromRange !== word) {",
         "#1091 tissue/sap readings"),
        ("word-only reading is accepted on a soil test", "labtests.js",
         "if (item.value === '' && kind !== 'tissue' && kind !== 'sap') {",
         "if (false) {",
         "#1091 tissue/sap readings"),
        ("offline tissue tests with different words are deduplicated as one", "merge.js",
         "    normLabText(r.word),\n    normLabText(r.method),",
         "    normLabText(r.method),",
         "#1091 tissue/sap readings"),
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
    copy = Path(tmp) / "app"
    shutil.copytree(app, copy)
    (copy / "tests").mkdir()
    check = copy / "tests/labtests_test.cjs"
    shutil.copy2(tests / check.name, check)
    shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
    command = ["node", str(check), str(copy), str(plan)] + ([str(old)] if old else [])

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try:
            return result, json.loads(last[last.index("{"):])
        except Exception:
            return result, None

    baseline, said = run()
    if baseline.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (baseline.stderr or baseline.stdout)[-600:])

    for name, filename, before, after, line in selected:
        path = copy / "js" / filename
        original = path.read_text()
        if original.count(before) != 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        path.write_text(original.replace(before, after))
        try:
            result, said = run()
        finally:
            path.write_text(original)
        found = bool(said) and any(label.startswith(line) for label in said.get("failed", []))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)

print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
