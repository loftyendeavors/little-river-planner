"""Deliberate faults for Seed. Packets poured into one (js/seedlib.js, js/merge.js), and Orders: what an order and a delivery write (js/seedlib.js) and the page that asks for them
(js/seedorders.js, and the steps js/seeds.js and js/seedpage.js hand it). Each is put into a copy of the app folder, and a line that
passes with no fault in it must fail.
usage: python3 -I mutate_seedorders.py <app> <scratch> <tests-dir> <plan.json> [node | pour | page | list] [words…]     env FROM=, TO= to run a part
  node  against seed_orders_test.cjs (under a second each)
  pour  against seed_pour_test.cjs (4 seconds each)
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
 ("packets set apart are a change to the lot they came off", JN, "e.kind !== 'split' && ", ""),
 ("a join does not take packets set apart off the lot", JN, " + apart(lot.id) - (lt ? apartT : apartM)(lot.id)), clash", "), clash"),
 ("a lot drawn below zero gets nothing back from the packets split from it", JN, "if (!(part || whole || poured) || !to) continue;", "if (!(whole || poured) || !to) continue;"),
 ("a split loses the hair an order is off its packets", LB, "rest.quantity = trim6(lot.quantity - kept.quantity);", ""),
 ("seeds set apart are taken off grams", JN, "if (before && lot.unit !== before.unit && !near(", "if (false && !near("),
 ("a packet of the order gets nothing back from the lot it was split from", JN, "if (!(part || whole || poured) || !to) continue;", "if (!(part || poured) || !to) continue;"),
 ("a packet that came with the lot still waits", JN, "if (to.q < 1e-6 && lots[j].status === 'ordered') lots[j]", "if (false) lots[j]"),
 ("packets lose the lot they came off when that one is taken back", JN, "return !usable(from) || from === lot.splitFrom ? lot : { ...lot, splitFrom: from };", "return lot;"),
]
POUR = [
 ("the packet goes by the newest year", LB, "year: years.length ? Math.min(...years)", "year: years.length ? Math.max(...years)"),
 ("the packet goes by the highest germination", LB, "percentOf(a) - percentOf(b)), all", "percentOf(b) - percentOf(a)), all"),
 ("two suppliers are one", LB, "said.size === 1 ? [...said][0] : ''", "[...said][0]"),
 ("a packet on order is poured", LB, "lifeOf(l) !== 'usable' || l.usable !== true || !(Number(l.quantity) > 0)", "!(Number(l.quantity) > 0)"),
 ("seeds and grams are poured together", LB, "l.key !== first.key || l.unit !== first.unit", "l.key !== first.key"),
 ("the old packets stay on the shelf", LB, "l.key === key && !gone(l)", "l.key === key"),
 ("the old packets are still to be counted", LB, "l.deleted !== true && !gone(l) &&", "l.deleted !== true &&"),
 ("the old packets are still counted as lots", LB, "lot.quantity === '' || gone(lot)", "lot.quantity === ''"),
 ("seed on a lot that was poured is hidden", LB, "parts.has(lot.id) && !(Number(lot.quantity) > 0)", "parts.has(lot.id)"),
 ("seed taken back stays on the old lot", LB, "      passOn(lib, lot.id, ctx);\n", ""),
 ("seed taken back stops at the first packet", LB, "      id = into.id;\n", "      return lib;\n"),
 ("a count in hand asks for the packet again", LB, "if (lots.every(l => marks[l.id]))", "if (false)"),
 ("a packet with one lot not counted yet is counted", LB, "if (lots.every(l => marks[l.id]))", "if (lots.some(l => marks[l.id]))"),
 ("a pour is a change to the old lot's count", JN, "e.kind !== 'pour' && ", ""),
 ("a join does not know what was poured", JN, "for (const x of partsOf(lot)) { add(lot.id, num(x.quantity)); add(x.id, -num(x.quantity)); }", ""),
 ("seed sown from an old lot elsewhere does not come off the packet", JN, "poured = partsOf(lots[j]).some(x => x.id === lots[i].id)", "poured = false"),
 ("two counts of one pour both count", JN, "for (const [id, twice] of pouredTwice(start, mine, theirs, plan))", "for (const [id, twice] of [])"),
 ("two different counts of one pour are not said", JN, "      if (say) said(ctx,", "      if (false) said(ctx,"),
 ("the cloud's count stands where only this device counted", JN, ": newHere ? there :", ": newHere ? here :"),
 ("this device's count stands where both counted", JN, "const less = both ? here :", "const less = both ? there :"),
 ("a pour that was undone and made again keeps the first count", JN, "seenThere ? there : here, stands", "here, stands"),
 ("only what was typed at the pour counts once, and not a count on the card after it", JN, "batchIn(e) == null && isObj(e.before) && isObj(e.after));", "/poured/.test(e.reason) && isObj(e.before) && isObj(e.after));"),
 ("a packet is known by the packets poured into it and not by the lots in those", JN, "if (all.has(id)) within(all.get(id), seen); ", ""),
 ("two counts with different other seed are joined all the same", JN, "? seenHere === seenThere && !old :", "? true :"),
 ("a count of seeds is taken off grams", JN, "same.some(x => x.turned || x.unit !== same[0].unit)", "false"),
 ("as many lots counted on both are taken for the same lots", JN, ".sort().join('\\u0000'), bears", ".length || '', bears"),
 ("a new pour with no count takes away an old count of other lots", JN, "|| lots(here) === lots(there);", "|| true;"),
 ("a count put right to what the lots held is no count", JN, "bears = x => x.counted || !near(x.found, 0)", "bears = x => !near(x.found, 0)"),
 ("a count stands on a packet that is not in the joined plan", JN, " || stands.some(x => bears(x) && !joined.has(x.id))", ""),
 ("a packet undone here is gone from under the one poured from it elsewhere", JN, "if (gone) { here.add(id); held.push(gone); }", ""),
 ("the packet that gave way is said to a third device", JN, "!(near(num(l.quantity), 0) && log.some(e => e.reason === ONCE)) &&", ""),
 ("the packet whose count was left out keeps the seed", JN, ".sort((a, b) => second(b) - second(a));", ";"),
 ("a full packet is what the lots were said to hold, not what was counted", LB, "const poured = log.find(e => e.reason === COUNTED_IN),", "const poured = null,"),
 ("a line a join wrote says how the lot was entered", LB, " && !/^Joined: /.test(e.reason || '')", ""),
 ("the count left out has no line in the log", JN, "if (found && Array.isArray(log)) log = [...log, { id: `seed_adjustment_joined_${lot.id}_twice", "if (false) log = [...log, { id: `seed_adjustment_joined_${lot.id}_twice"),
 ("a packet that stays after an Undo loses its lines", JN, "stays.has(e.lotId) && batchIn(e) == null", "false"),
 ("two packets of the same lots don't even out", JN, "for (const { id } of partsOf(lots[i])) {", "for (const { id } of []) {"),
 ("seed that came back to an old lot elsewhere stays there", JN, "if (!from || !(from.q > 1e-6)) continue;", "continue;"),
]
PAGE = [
 ("an order is dated in UTC", LB, "orderDate: dayOfChange(ctx) }", "orderDate: ctx.now.slice(0, 10) }"),
 ("another size changes nothing", OR, "else ask.sizes.set(l.key, sizes[+to]);", ""),
 ("the least cost can't be gone back to", OR, "else if (to === 'least') ask.sizes.delete(l.key);", "else if (to === 'least') ;"),
 ("another amount is not kept", OR, "!(n >= 0)) delete ask.amounts[l.key]; else ask.amounts[l.key] = n;", "!(n >= 0)) delete ask.amounts[l.key];"),
 ("one that is not short can't be added", OR, "ask.added.add(pick.value);", ""),
 ("a supplier's lines are ordered at the shortfall, not as shown", SD, "SL.orderLines(lib, g.lines, g.key ? g.name : '', ctx)", "SL.orderLines(lib, g.lines.map(l => ({ ...l, sized: false, buy: l.short })), g.key ? g.name : '', ctx)"),
 ("the order names no supplier", SD, "SL.orderLines(lib, g.lines, g.key ? g.name : '', ctx)", "SL.orderLines(lib, g.lines, '', ctx)"),
 ("a line is left off the order", OR, "g.lines.slice().sort(byDay).map(orderLine));", "g.lines.slice(1).sort(byDay).map(orderLine));"),
 ("the total leaves a supplier out", OR, "h('b.np-so-total', { dataset: { hook: 'order-total' } }, SL.money(sheet.cost),", "h('b.np-so-total', { dataset: { hook: 'order-total' } }, SL.money(sheet.cost - sheet.groups[1].cost),"),
 ("the sheet does not say that doubly booked ground is counted twice", SD, "const notes = [pairs ? `Seed for both plantings is counted", "const notes = [false ? `Seed for both plantings is counted"),
 ("a second press counts the packet as come again", OR, "came ? step(`${name}: back on the way`, (lib, ctx) => SL.putBack(lib, lot.id, ctx), name) :", "came ? null :"),
 ("a part of an order takes in all of it", OR, "SL.receiveLot(lib, lot.id, ctx, { packs })", "SL.receiveLot(lib, lot.id, ctx)"),
 ("All of it came takes in the first line", OR, "left.reduce((l, x) => SL.receiveLot(l, x.lot.id, ctx), lib)", "left.slice(0, 1).reduce((l, x) => SL.receiveLot(l, x.lot.id, ctx), lib)"),
 ("the day it came is the day in UTC", "js/appwork.js", "today: todayText(), uid", "uid"),
 ("the way back leaves the focus nowhere", SP, "const el = $('sdOrder'); if (el) el.focus({ preventScroll: true });", ""),
 ("what was typed and not ordered comes back", OR, "leave: () => { ask = fresh(); opened.clear(); }", "leave: () => { opened.clear(); }"),
 ("Seed opens on Orders after another page", SD, "else { shutOrders(); root.LRFSeedOrders.leave(); }", "else root.LRFSeedOrders.leave();"),
 ("a variety opened from elsewhere stays behind Orders", SD, "    shutOrders();   // what", "    // what"),
]
if mode == "list": print(json.dumps({"node": len(NODE), "pour": len(POUR), "page": len(PAGE)})); sys.exit(0)
faults = [f for f in {"node": NODE, "pour": POUR}.get(mode, PAGE) if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / f"mutant-seedorders-{mode}{os.environ.get('FROM', '')}"; caught, missed, broken = [], [], []
def run():
    """The lines that fail, or None when the check gives no result."""
    cmd = ["node", str(tests / ("seed_pour_test.cjs" if mode == "pour" else "seed_orders_test.cjs")), str(copy), str(plan)] if mode in ("node", "pour") else ["python3", "-I", str(tests / "seedorders_check.py"), str(copy), str(copy) + "-shots"]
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
