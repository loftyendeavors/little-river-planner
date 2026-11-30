"""Deliberate faults for a variety's card on Seeds (js/seedcard.js, and the steps js/seeds.js hands it): how its days are counted
against the Seeds row, its answer, the day's switch, its lots, its Details and its rows. Each is put into a copy of the app folder,
and a line of seedcard_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_seedcard.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: about forty seconds a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "page"; words = [w.lower() for w in sys.argv[5:]]
SC, SD = "js/seedcard.js", "js/seeds.js"
PAGE = [
 ("plantings sown on one day are counted once", SC, "d.need.set(r, (d.need.get(r) || 0) + it.amount);", "d.need.set(r, it.amount);"),
 ("seed on order is not counted against the days", SC, "const order = Math.min(l.order, q(need - hand));", "const order = 0;"),
 ("the answer leads with the shortfall, not the order sheet's cover", SC, "return block('short', `Buy ${buyText(r, u)}`", "return block('short', `Buy ${u.txt(r.short)} ${u.word}`"),
 ("covered with seed on order has no Arrived", SC, "ordered.length ? h('button.btn.small', { type: 'button', dataset: { hook: 'seed-card-arrived' }", "false ? h('button.btn.small', { type: 'button', dataset: { hook: 'seed-card-arrived' }"),
 ("a variety with no plantings shows an answer", SC, "    if (!live.length) return null;", "    if (!live.length) return h('section.sc-answer', { dataset: { hook: 'seed-card-answer', state: 'covered' } });"),
 ("the switch sets only the first planting of the day", SC, "setFrom(kit, d.items, id, when)", "setFrom(kit, d.items.slice(0, 1), id, when)"),
 ("the switch takes a step for each planting", SC, "    if (await App.revise(`${kit.v.name}, ${when(ops.length)}: ${what}`, ops)) kit.redraw();", "    for (const op of ops) await App.revise(`${kit.v.name}, ${when(ops.length)}: ${what}`, [op]); kit.redraw();"),
 ("a lot added from the card is put on order", SD, "quantity: a.amount, unit, status: a.status }, ctx); }", "quantity: a.amount, unit, status: 'ordered' }, ctx); }"),
 ("Details shows a value the variety follows in bold", SC, "mine ? h('b', mine) : follows || '—'", "mine || follows ? h('b', mine || follows) : '—'"),
 ("Arrived receives only the first thing's order (Codex on #122)", SC, "ordered = rows.filter(x => x.onOrder > 0);", "ordered = rows.slice(0, 1).filter(x => x.onOrder > 0);"),
 ("the lots' totals add seeds and plants together (Codex on #122)", SC, "const units = [...new Set(counted.map(l => l.unit))]", "const units = [...new Set(counted.map(l => l.unit))].slice(0, 1), _u = 0"),
 ("a planting's own switch sets its whole day (the coordinator's review of #122)", SC, "setFrom(kit, [it], id, () => day(c.field))", "setFrom(kit, kit.rows.flatMap(r => r.items).filter(x => x.start && it.start && +x.start === +it.start), id, () => day(c.field))"),
 ("plantings with no day to sow are not on the card", SC, "also.length ? h('div.sc-also'", "false ? h('div.sc-also'"),
 ("a double press on Add adds two lots", SC, "if (a.spent) return; a.spent = true;", "a.spent = true;"),
 ("a lot the plan does not count is counted on the closed row", SC, "const counted = lots.filter(l => !odd.has(l.id))", "const counted = lots.filter(l => !!l)"),
 ("seed on order is counted before seed on hand", SC, "        const hand = Math.min(l.hand, need); l.hand = q(l.hand - hand);\n        const order = Math.min(l.order, q(need - hand)); l.order = q(l.order - order);", "        const order = Math.min(l.order, need); l.order = q(l.order - order);\n        const hand = Math.min(l.hand, q(need - order)); l.hand = q(l.hand - hand);"),
 ("“short from” names the last day short", SC, "short = waiting.find(d => d.short);", "short = [...waiting].reverse().find(d => d.short);"),
 ("the rows open are forgotten on a reload", SC, "open: new Set(readOpen())", "open: new Set()"),
 ("the place goes back into the line of the amount, and is cut", SC, "h('span.sc-day-place', { dataset: { hook: 'seed-day-place' } }, placeOf(d)),\n          h('span.sc-day-detail', h('span', { dataset: { hook: 'seed-day-amount' } }, amount)", "h('span.sc-day-detail', h('span.sc-day-place', { dataset: { hook: 'seed-day-place' } }, placeOf(d)), h('span', { dataset: { hook: 'seed-day-amount' } }, amount)"),
 ("the card's rows stand open", SC, "    const open = state.open.has(name);", "    const open = true;"),
]
if mode == "list": print(json.dumps({"page": len(PAGE)})); sys.exit(0)
faults = PAGE
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-seedcard"; caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["python3", "-I", str(tests / "seedcard_check.py"), str(copy), str(scratch / "shots-seedcard")]
    try: out = subprocess.run(cmd, capture_output=True, text=True, timeout=400).stdout
    except subprocess.TimeoutExpired: out = "timed out"
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [str(x.get("name") if isinstance(x, dict) else x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None:
        if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
        elif names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
        already = set(names) if ran else None
        continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
