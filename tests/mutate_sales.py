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
        ("a line's description is not read", "sales.js",
         "description: text(l.Description), date: rawDate };", "description: '', date: rawDate };",
         "a line under a general item is placed by its description"),
        ("a description is read whatever item it is under", "sales.js",
         " && (!spelling(r.name) || spelling(r.name) === name));", ");",
         "the same words under two items are two crops"),
        ("a row that goes by a description takes every line of its item", "sales.js",
         "const general = rows.filter(r => !spelling(r.description));", "const general = rows;",
         "a row that goes by a description takes no line by its item"),
        ("a described row's SKU is not asked for", "sales.js",
         " && (!text(r.sku) || text(r.sku) === sku)", "",
         "a row with a description and an SKU needs both"),
        ("an item's name is read before the description", "sales.js",
         "      general.filter(r => sku && text(r.sku) === sku),\n", "      general.filter(r => sku && text(r.sku) === sku),\n      general.filter(r => name && spelling(r.name) === name),\n",
         "the table is read by SKU, then by description"),
        ("a description is read before the table's SKU", "sales.js",
         "    const steps = [\n", "    const steps = [\n      said,\n",
         "the table is read by SKU, then by description"),
        ("the first of two rows that disagree is taken", "sales.js",
         "return new Set(found.map(r => text(r.product))).size === 1 ? keyParts(found[0].product) : null;", "return found.length ? keyParts(found[0].product) : null;",
         "a line that two rows place on two products is held"),
        ("the days a row stands for are not read", "sales.js",
         "rows = (Array.isArray(items) ? items : []).filter(r => r && stands(r, text(line.date)));", "rows = (Array.isArray(items) ? items : []).filter(r => r);",
         "a crop sold by the head and later by the pound"),
        ("the last day a row stands for is left out", "sales.js",
         "(!to || date <= to)", "(!to || date < to)",
         "a crop sold by the head and later by the pound"),
        ("a day that does not read as one is compared as text", "sales.js",
         "if (!validDay(date) || (from && !validDay(from)) || (to && !validDay(to))) return false;", "",
         "a row whose day does not read as one"),
        ("a held line loses its description", "sales.js",
         "line.description ? { description: line.description } : {}", "{}",
         "a held line keeps its description"),
        ("a placed line keeps its free text", "sales.js",
         "return Object.assign(rec, where);", "return Object.assign(rec, where, { description: line.description });",
         "a line that is placed keeps none of its free text"),
        ("a description that is not text is let into the plan", "planshape.js",
         "'customerId', 'item', 'sku', 'description', 'product'", "'customerId', 'item', 'sku', 'product'",
         "a description, and the days a row stands for, fit"),
        ("a line nothing places is counted, not held", "sales.js",
         "if (!where) return hold('unplaced');", "",
         "an unmapped line is held"),
        ("a sale is joined half from each device", "merge.js",
         "    'lrfNext.sales[]': joinSale,\n", "",
         "the later read of an invoice stands whole"),
        ("the join does not ask which read of an invoice is the later: the cloud's stands", "merge.js",
         "const order = laterRead(m, t);", "const order = 0;",
         "the later read of an invoice stands whole"),
        ("a stale read resurrects a line deleted before first sync", "sales.js",
         "if (invKept && older(rec, invKept)) continue;", "",
         "a stale SyncToken read does not resurrect a line deleted before first sync"),
        ("a pre-deleted invoice with no lines is not marked gone", "sales.js",
         "if (gone(inv) && !lines.some(l => text(l.Id)) && !realInv.has(id)) {", "if (false) {",
         "a pre-deleted invoice with no lines is kept as a mark"),
        ("duplicate invoice ids keep the last copy instead of the later read", "sales.js",
         "if (!prev || !older(invStamp(inv), invStamp(prev))) last.set(id, inv);", "last.set(id, inv);",
         "duplicate invoice ids in one read keep the later read"),
        ("an unversioned read overwrites a versioned record", "sales.js",
         "if (!versioned(now) && versioned(kept)) return true;", "if (!versioned(now) && !versioned(kept)) return false;",
         "an unversioned read never overwrites a versioned record"),
        ("GroupLineDetail sub-line ids collide with outer or sibling lines", "sales.js",
         "out.push({ ...l, Id: `${prefix}/${sub}` });", "out.push(l);",
         "GroupLineDetail sub-line ids do not collide"),
        ("invalid calendar dates like Feb 30 are placed as valid sales", "sales.js",
         "return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;", "return true;",
         "invalid calendar dates are held rather than placed"),
        ("negative UnitPrice is placed as a sale", "sales.js",
         "const badPrice = Number.isFinite(price) && price < 0;", "const badPrice = false;",
         "a negative UnitPrice or negative Qty is held rather than placed"),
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
