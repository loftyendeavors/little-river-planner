"""Deliberate faults of the sales read from invoice lines (#347): each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_sales.py <app> <work> <tests> <plan.json> list | node [words...]

node: the read's rules, the join of two devices, and that the records move no figure of the plan (sales_test.cjs). A fault
names the first words of the line that has to fail.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests, plan = map(Path, sys.argv[1:5])
mode, *terms = sys.argv[5:]
faults = {
    "node": [
        ("a sale's price leaks into the planting's price", "engine.js",
         "if (p && p.price != null && p.price !== '') return nonNegative(p.price);",
         "{ const sold = ((plan.lrfNext || {}).sales || []).find(s => s.cropId === c.id && s.price > 0); if (sold) return sold.price; } if (p && p.price != null && p.price !== '') return nonNegative(p.price);",
         "records do not move a planting's dates"),
        ("the forecast keeps a crop longer once it has sold", "forecast.js",
         "const keepOf = y => Math.max(1, Math.round((y.keep || 0) * 7));",
         "const keepOf = y => Math.max(1, Math.round((y.keep || 0) * 7)) + (((plan.lrfNext || {}).sales || []).length ? 7 : 0);",
         "records do not move the forecast"),
        ("a line read again with another amount is a second sale", "sales.js",
         "const rec = { id: idOf(text(inv.Id), text(l.Id)),", "const rec = { id: idOf(text(inv.Id), text(l.Id)) + ':' + text(d.Qty),",
         "an edited line is corrected"),
        ("a voided invoice keeps its records", "sales.js",
         "const rec = gone(inv) ? markOf(", "const rec = false ? markOf(",
         "a voided invoice removes its records"),
        ("a mark of a sale gone is counted as a sale", "sales.js",
         "const live = records => (Array.isArray(records) ? records : []).filter(r => r && !r.gone);",
         "const live = records => (Array.isArray(records) ? records : []).filter(r => r);",
         "a voided invoice removes its records"),
        ("a read that lands late replaces a newer edit or a void", "sales.js",
         "if (older(now, r)) {", "if (false) {",
         "a read that lands late"),
        ("the table's spelling is read before an SKU that is the planner's key", "sales.js",
         "if (sku && known.has(sku)) return keyParts(sku);", "",
         "an SKU that is the planner's key wins"),
        ("a line nothing places is counted, not held", "sales.js",
         "if (!where) {", "if (!where && false) {",
         "an unmapped line is held"),
        ("a sale is joined half from each device", "merge.js",
         ", 'lrfNext.sales[]': joinSale };", " };",
         "the later read of an invoice stands whole"),
        ("the join does not ask which read of an invoice is the later: the cloud's stands", "merge.js",
         "const order = laterRead(m, t);", "const order = 0;",
         "the later read of an invoice stands whole"),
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
    if mode == "node":
        (copy / "tests").mkdir()
        check = copy / "tests/sales_test.cjs"
        shutil.copy2(tests / check.name, check)
        shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
        command = ["node", str(check), str(copy), str(plan)]

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    baseline, said = run()
    if baseline.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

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
