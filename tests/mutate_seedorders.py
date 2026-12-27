"""Deliberate faults for Orders on Seed: what an order and a delivery write (js/seedlib.js) and the page that asks for them
(js/seedorders.js, and the steps js/seeds.js and js/seedpage.js hand it). Each is put into a copy of the app folder, and a line that
passes with no fault in it must fail.
usage: python3 -I mutate_seedorders.py <app> <scratch> <tests-dir> <plan.json> [node | page | list] [words…]     env FROM=, TO= to run a part
  node  against seed_orders_test.cjs (under a second each)
  page  against seedorders_check.py (about 20 seconds each)
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
LB, OR, SD, SP, JN = "js/seedlib.js", "js/seedorders.js", "js/seeds.js", "js/seedpage.js", "js/merge.js"
NODE = [
 ("two sizes of packet become one lot", LB, "return c.items.map(i => of(i.n, grams ? i.pack.grams : i.pack.seeds, i.pack.text));", "return [{ quantity: round(c.total) }];"),
 ("a packet with one known size is ordered as the shortfall", LB, "sized = !!cover && ['sizes', 'lots', 'packet'].includes(cover.how);", "sized = !!cover && ['sizes', 'lots'].includes(cover.how);"),
 ("one packet of two takes in both", LB, "kept = { ...lot, quantity: trim6(lot.packSize * came),", "kept = { ...lot,"),
 ("what is left of an order is not kept", LB, "lib.lots.splice(at, 1, kept, rest);", "lib.lots.splice(at, 1, kept);"),
 ("what is left of an order takes the whole cost with it", LB, "part[key] = trim6(lot[key] * n / packs); return part;", "part[key] = lot[key]; return part;"),
 ("more packets can come than were ordered", LB, "came < 1 || came > packs) throw", "came < 1) throw"),
 ("two devices split one order into two rests", LB, "let restId = `${lot.id}_rest`;", "let restId = `${lot.id}_rest${ctx.uid()}`;"),
 ("a packet that was sown from goes back on the way", LB, "return lifeOf(lot) === 'usable' && !!latest && latest.kind === 'received' && log[log.length - 1].kind === 'received';", "return lifeOf(lot) === 'usable';"),
 ("an order is gone once the day it came is still running", LB, "g.waiting || g.lots.some(x => x.lot.receivedDate === today)", "g.waiting"),
 ("an order date from a spreadsheet is not read", LB, "if (us) return `${us[3].length", "if (false) return `${us[3].length"),
 ("packets set apart are a change to the lot they came off", JN, "e.kind !== 'split' && isObj(e.before)", "isObj(e.before)"),
 ("a join does not take packets set apart off the lot", JN, " + apart(lot.id) - (lt ? apartT : apartM)(lot.id)), clash", "), clash"),
 ("a lot drawn below zero gets nothing back from the packets split from it", JN, "if (!(part || whole) || !to) continue;", "if (!whole || !to) continue;"),
 ("a split loses the hair an order is off its packets", LB, "rest.quantity = trim6(lot.quantity - kept.quantity);", ""),
 ("seeds set apart are taken off grams", JN, "if (before && lot.unit !== before.unit && !near(", "if (false && !near("),
 ("a packet of the order gets nothing back from the lot it was split from", JN, "if (!(part || whole) || !to) continue;", "if (!part || !to) continue;"),
 ("a packet that came with the lot still waits", JN, "if (to.q < 1e-6 && lots[j].status === 'ordered') lots[j]", "if (false) lots[j]"),
 ("packets lose the lot they came off when that one is taken back", JN, "return !usable(from) || from === lot.splitFrom ? lot : { ...lot, splitFrom: from };", "return lot;"),
]
PAGE = [
 ("an order is dated in UTC", LB, "orderDate: dayOfChange(ctx) }", "orderDate: ctx.now.slice(0, 10) }"),
 ("another size changes nothing", OR, "else ask.sizes.set(l.key, sizes[+to]);", ""),
 ("the least cost can't be gone back to", OR, "else if (to === 'least') ask.sizes.delete(l.key);", "else if (to === 'least') ;"),
 ("another amount is not kept", OR, "else ask.amounts[l.key] = n;", ""),
 ("one that is not short can't be added", OR, "ask.added.add(pick.value);", ""),
 ("a supplier's lines are ordered at the shortfall, not as shown", SD, "SL.orderLines(lib, g.lines, g.key ? g.name : '', ctx)", "SL.orderLines(lib, g.lines.map(l => ({ ...l, sized: false, buy: l.short })), g.key ? g.name : '', ctx)"),
 ("the order names no supplier", SD, "SL.orderLines(lib, g.lines, g.key ? g.name : '', ctx)", "SL.orderLines(lib, g.lines, '', ctx)"),
 ("a line is left off the order", OR, "g.lines.slice().sort(soonest).map(orderLine));", "g.lines.slice(1).sort(soonest).map(orderLine));"),
 ("the total leaves a supplier out", OR, "h('b.np-so-total', { dataset: { hook: 'order-total' } }, SL.money(sheet.cost),", "h('b.np-so-total', { dataset: { hook: 'order-total' } }, SL.money(sheet.cost - sheet.groups[1].cost),"),
 ("the sheet does not say that doubly booked ground is counted twice", SD, "const notes = [pairs ? `Seed for both plantings is counted", "const notes = [false ? `Seed for both plantings is counted"),
 ("a second press counts the packet as come again", OR, "came ? step(`${name}: back on the way`, (lib, ctx) => SL.putBack(lib, lot.id, ctx), name) :", "came ? null :"),
 ("a part of an order takes in all of it", OR, "SL.receiveLot(lib, lot.id, ctx, { packs })", "SL.receiveLot(lib, lot.id, ctx)"),
 ("All of it came takes in the first line", OR, "left.reduce((l, x) => SL.receiveLot(l, x.lot.id, ctx), lib)", "left.slice(0, 1).reduce((l, x) => SL.receiveLot(l, x.lot.id, ctx), lib)"),
 ("the day it came is the day in UTC", "js/appwork.js", "today: todayText(), uid", "uid"),
 ("the way back leaves the focus nowhere", SP, "const el = $('sdOrder'); if (el) el.focus({ preventScroll: true });", ""),
 ("what was typed and not ordered comes back", OR, "leave: () => { ask = fresh(); }", "leave: () => {}"),
 ("Seed opens on Orders after another page", SD, "      else shutOrders();\n", ""),
 ("a variety opened from elsewhere stays behind Orders", SD, "    shutOrders();   // what", "    // what"),
 ("on a phone Escape leaves the window open", SD, "{ id: 'orderDlg', oncancel: e => { e.preventDefault(); close(); } },", "{ id: 'orderDlg', oncancel: e => { e.preventDefault(); } },"),
]
if mode == "list": print(json.dumps({"node": len(NODE), "page": len(PAGE)})); sys.exit(0)
faults = [f for f in (NODE if mode == "node" else PAGE) if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / f"mutant-seedorders-{mode}{os.environ.get('FROM', '')}"; caught, missed, broken = [], [], []
def run():
    """The lines that fail, or None when the check gives no result."""
    cmd = ["node", str(tests / "seed_orders_test.cjs"), str(copy), str(plan)] if mode == "node" else ["python3", "-I", str(tests / "seedorders_check.py"), str(copy), str(copy) + "-shots"]
    try: out = subprocess.run(cmd, capture_output=True, text=True, timeout=200).stdout
    except subprocess.TimeoutExpired: return None
    try: return [str(x.get("name") if isinstance(x, dict) else x) for x in json.loads(out[out.rfind('{"passed"'):])["failed"]]
    except Exception: return None
def fresh():
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
fresh(); base = run()
if base is None or base: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
for name, rel, was, new in faults:
    f = copy / rel; s = f.read_text(encoding="utf-8")
    if s.count(was) != 1: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
    f.write_text(s.replace(was, new), encoding="utf-8"); said = run(); f.write_text(s, encoding="utf-8")
    (caught if said else missed).append(name)
    print(("caught " if said else "MISSED ") + name + " :: " + ("; ".join(said[:2])[:200] if said else "no result" if said is None else "nothing failed"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
