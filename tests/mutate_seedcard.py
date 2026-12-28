"""Deliberate faults for Seed: a variety's card (js/seedcard.js, and the steps js/seeds.js hands it) and the list beside it
(js/seedpage.js): how its days are counted against the plan's figures, its answer, the switches, its packets, its details, and what the
list counts and opens. Each is put into a copy of the app folder, and a line of seedcard_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_seedcard.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: about forty seconds a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "page"; words = [w.lower() for w in sys.argv[5:]]
SC, SD, SP, CT = "js/seedcard.js", "js/seeds.js", "js/seedpage.js", "js/seedcount.js"
PAGE = [
 ("what is typed for the poured packet is not what is saved", SC, "kit.pourLots(on, n);", "kit.pourLots(on, on.reduce((k, l) => k + l.quantity, 0));"),
 ("the poured packet does not say what is in it", SC, "at && inIt.length ? h(", "false ? h("),
 ("plantings sown on one day are counted once", SC, "d.need.set(r, (d.need.get(r) || 0) + it.amount);", "d.need.set(r, it.amount);"),
 ("seed on order is not counted against the days", SC, "const order = Math.min(l.order, q(need - hand));", "const order = 0;"),
 ("the answer says what is short and not what to buy", SC, "buy = plug(kit.buySaid(r));", "buy = '';"),
 ("covered with seed on order has no It came", SC, "ordered.length ? key('It came', () => kit.receive(ordered)", "false ? key('It came', () => kit.receive(ordered)"),
 ("a variety with no plantings shows an answer", SC, "    if (!live.length) return null;\n    const short", "    if (!live.length) return h('section.np-sd-answer', { dataset: { hook: 'seed-card-answer', state: 'covered' } });\n    const short"),
 ("the switch sets only the first planting of the day", SC, "id => setFrom(items, id, when)", "id => setFrom(items.slice(0, 1), id, when)"),
 ("the switch takes a step for each planting", SC, "    if (await App.revise(`${kit.name}, ${when(ops.length)}: ${what}`, ops)) kit.redraw();", "    for (const op of ops) await App.revise(`${kit.name}, ${when(ops.length)}: ${what}`, [op]); kit.redraw();"),
 ("a planting's own switch sets its whole day", SC, "id => setFrom([it], id, () => day(c.field))", "id => setFrom(kit.rows.flatMap(r => r.items).filter(x => x.start && it.start && +x.start === +it.start), id, () => day(c.field))"),
 ("plantings with no day to sow are not on the card", SC, "also.length ? h('div.np-sd-also', { dataset: { hook: 'seed-also' } }", "false ? h('div.np-sd-also', { dataset: { hook: 'seed-also' } }"),
 ("It came receives only the first thing's order", SC, "ordered = rows.filter(x => x.onOrder > 0);", "ordered = rows.slice(0, 1).filter(x => x.onOrder > 0);"),
 ("a double press on Save adds two packets", SC, "      if (state.entry !== e) return;", ""),
 ("a packet being typed is lost when the list is drawn again", SC, "    if (state.id !== id) state = fresh(id);", "    state = fresh(id);"),
 ("a packet entered on the card is not in the season's count", SD, "return SL.countAdd(lib, { key: stockKey, unit: u.unit, quantity: a.quantity, packSize: a.packSize,", "return SL.addLot(lib, { status: 'usable', key: stockKey, unit: u.unit, quantity: a.quantity, packSize: a.packSize,"),
 ("a lot the plan does not count is counted in what there is", SC, "counted = lots.filter(l => !odd.has(l.id));", "counted = lots.filter(l => !!l);"),
 ("seed on order is counted before seed on hand", SC, "        const hand = Math.min(l.hand, need); l.hand = q(l.hand - hand);\n        const order = Math.min(l.order, q(need - hand)); l.order = q(l.order - order);", "        const order = Math.min(l.order, need); l.order = q(l.order - order);\n        const hand = Math.min(l.hand, q(need - order)); l.hand = q(l.hand - hand);"),
 ("its details show what follows the crop in bold", SC, "mine ? h('b', mine) : follows || '–'", "mine || follows ? h('b', mine || follows) : '–'"),
 ("a variety short with some on hand reads as enough in the list", SP, "return { kind: 'short', soon, hand, order,", "return { kind: 'enough', soon, hand, order,"),
 ("a crop with no variety chosen is left out of the list", SP, "    for (const rows of m.byCrop.values()) for (const r of rows) if (r.toSow > 0 || r.onOrder > 0) out.push(", "    for (const rows of m.byCrop.values()) for (const r of rows) if (r.onOrder > 0) out.push("),
 ("the head names the first sowing though there is seed for it", SP, "    if (!(r.short > 0) || !(r.onHand > 0 || r.onOrder > 0)) return r.first;", "    if (r) return r.first;"),
 ("a packet half entered is carried over to a unit it was not entered in", SC, "if (state.entry && !kit.units.some(u => u.unit === state.entry.unit && u.shown === state.entry.shown)) state.entry = null;", "if (state.entry && !kit.units.some(u => u.unit === state.entry.unit)) Object.assign(state.entry, { unit: kit.units[0].unit, shown: kit.units[0].shown });"),
 ("a packet of seed half entered is saved as bulbs", SC, "u.unit === state.entry.unit && u.shown === state.entry.shown", "u.unit === state.entry.unit"),
 ("an open menu on the card takes the press on Save the packet", SC, "state.menu = false; requestAnimationFrame(menuGone);", "state.menu = false; menuGone();"),
 ("a size typed under Other does not wake the pictures", SC, "if (name === 'other' || isReady() !== e.ready) paint();", "if (isReady() !== e.ready) paint();"),
 ("an open menu takes the press on another key", SP, "document.addEventListener('click', e => { if (ui.menu", "document.addEventListener('pointerdown', e => { if (ui.menu"),
 ("Count seed opens empty the second time", CT, "    delete page().dataset.page;", "    void page().dataset.page;"),
 ("a drawing of the page shuts the card's menu", SP, "if (!is || ui.sel.type === 'unlisted') root.LRFSeedCard.close();", "root.LRFSeedCard.close();"),
 ("the arrow keys do not open the next line", SP, "    if (to) open(to, true);", ""),
 ("closing the card leaves the keyboard nowhere", SP, "    if (!ui.sel && ui.restore) {", "    if (false) {"),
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
