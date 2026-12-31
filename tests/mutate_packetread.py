"""Deliberate faults for new packets known by their labels (js/packetread.js, and the lot it writes in js/seedlib.js, #1384). Each is put into
a copy of the app folder, and the line of packet_read_test.cjs named beside it must fail.
usage: python3 -I mutate_packetread.py <app> <scratch> <tests-dir> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "node"; words = [w.lower() for w in sys.argv[5:]]
FAULTS = [
 ("a label that says its product twice is two packets", "return ours.filter(c => !used.has(c));", "return ours;", "says its product twice"),
 ("two looks at one table are added up", "if (!by.has(id) || by.get(id).n < one.n) by.set(id, one);", "by.set(id, { ...one, n: one.n + (by.has(id) ? by.get(id).n : 0) });", "three packets seen"),
 ("a code on two varieties is the first one's", "ids.size === 1 ? byName", "ids.size ? byName", "on two varieties"),
 ("the two sellers' numbers are one", "return !seller || seller === 'farm entry' ||", "return true ||", "other seller"),
 ("a lot of packets kept by weight is not seen", "l.unit === 'g' && l.quantity > 0 &&", "false &&", "kept in grams"),
 ("a size nobody has given is not asked", "out.ask = !out.size && !sizes.has(p.code);", "out.ask = false;", "an unknown size is asked first"),
 ("a counted lot is not used up", "x.free -= n;", "if (!x.mark) x.free -= n; else p.left += n;", "one packet seen uses up one counted lot"),
 ("a started packet is not said", "(x.past || x.whole < x.packs) &&", "x.past &&", "a started packet is not filled up"),
 ("a started packet is counted full", "Math.floor(x.lot.quantity / x.packet.size + 1e-9)", "Math.ceil(x.lot.quantity / x.packet.size)", "a started packet is not filled up"),
 ("part of a lot counts for all of it", "x.whole === x.packs && n === x.packs) p.does", "true) p.does", "one of a lot’s three packets"),
 ("another number of seeds in the packet is passed over", "else if (x.packet.size !== p.size) {", "else if (false) {", "one with other seeds to the packet"),
 ("a lot is used up by the first label", "x.free -= n;", "x.free = 0;", "two lot numbers"),
 ("an order that comes with two lot numbers is taken in once", "rest.get(step.receive) ||", "", "two lot numbers"),
 ("a packet left out holds on to the order", "for (const p of turns) {", "for (const p of all) {", "holds on to no order"),
 ("a used-up packet is not said", "!x.waits && (x.past ||", "!x.past && !x.waits && (", "used up, poured away or set aside"),
 ("an order hides the started packet", "if (p.takes) p.why = '';", "if (p.takes) p.why = '';\n      if (p.does.some(d => d.receive)) p.open = false;", "while more is on order"),
 ("a lot with no number comes before the packet's own", "for (const sure of [true, false])", "for (const sure of [false, true])", "the lot of the very number comes first"),
 ("all of an order arrives with its first packet", "{ packs: step.n, lotNumber: p.lot || undefined }", "{ lotNumber: p.lot || undefined }", "one of two, and the other goes on waiting"),
 ("the packet's lot number is not kept", "if (!lot.lotNumber && p.lot) says", "if (false) says", "takes its lot number"),
 ("the packet's code is not kept on its lot", "if (codeText(lot.productCode) !== p.code) says", "if (false) says", "entered without a product code"),
 ("a new lot loses its product code", "for (const key of ['packLabel', 'orderDate', 'productCode'])", "for (const key of ['packLabel', 'orderDate'])", "two sizes of packet", "js/seedlib.js"),
 ("two devices each make a lot of the same packets", "id: input.id || 'seed_lot_' + ctx.uid()", "id: 'seed_lot_' + ctx.uid()", "have them once when joined", "js/seedlib.js"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-packetread"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
def run():
    out = subprocess.run(["node", str(tests / "packet_read_test.cjs"), str(copy)], capture_output=True, text=True, timeout=120)
    try: return json.loads(out.stdout.strip().splitlines()[-1])
    except Exception: return None
base = run()
if not base or not base.get("passed") or base["failed"]: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
caught, missed, broken = [], [], []
for name, was, new, line, *file in faults:
    target = copy / (file[0] if file else "js/packetread.js"); original = target.read_text(encoding="utf-8")
    if original.count(was) != 1: broken.append(name); print("BROKEN", name, "count=", original.count(was), flush=True); continue
    target.write_text(original.replace(was, new), encoding="utf-8")
    said = run(); target.write_text(original, encoding="utf-8"); found = bool(said) and any(line in f for f in said["failed"])
    (caught if found else missed).append(name); print("caught" if found else "MISSED", name, flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
