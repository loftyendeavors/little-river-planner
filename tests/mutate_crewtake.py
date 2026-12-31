"""Deliberate faults for taking in what the crew recorded (js/crewtake.js, #482). Each is put into a copy of the app folder, and the line of
crewtake_test.cjs named beside it must fail.
usage: python3 -I mutate_crewtake.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
T, M, A = "js/crewtake.js", "js/merge.js", "js/recording.js"
FAULTS = [
 ("a late sowing moves nothing", T, "const input = { date: day, follow: true };", "const input = { date: day, follow: false };", "does what the owner’s own press does"),
 ("a sowing draws no seed", T, "if (inventory) next.seedInventory = inventory;", "", "does what the owner’s own press does"),
 ("the seed one sowing drew is there again for the next", A, "          inventory = result.inventory;\n", "", "two sowings of one variety"),
 ("every line of a planting's history is given the helper's name", T, "(i < had ? x : signed(at.r, x))", "signed(at.r, x)", "names the helper for theirs alone"),
 ("no name is kept", T, "({ ...x, who: words(r.name, 40), rec: r.id })", "({ ...x, rec: r.id })", "says who and when"),
 ("a job the owner recorded first is worked again", T, " && !(Week.step(eng, eng.planting(i.id), i.kind) || {}).done);", ");", "of two plantings in one job"),
 ("a day still to come is taken as sent", T, "(r.day > today ? today : r.day)", "r.day", "a day still to come"),
 ("the plan before the first job is not handed back", T, "if (!before && !recorded(now) && recorded(got.plan)) before = now;", "", "the plan before the year’s first job"),
 ("a record sent again under a new number is worked twice", T, "if (second || !known.has(r.id)) {", "if (true) {", "is counted once"),
 ("records are taken by their number alone", T, "for (const x of [...(next.harvestEntries || []), ...besideIn(next).map(([, x]) => x.pick)]) if (x.rec) known.add(x.rec);", "return new Set();", "is counted once"),
 ("a sowing goes ahead with the seed unread", T, "if (!stockOf(at) && items.some(i => drawsSeed(eng, i))) return { wait: 'seed' };", "", "a sowing waits while"),
 ("what comes after one that waits is taken past it", T, "          if (second) again = { undoFrom: from };\n          break;", "          continue;", "a sowing waits while"),
 ("a kind not known is passed over", T, "        stopped = 'newer';\n        break;", "        last = r.seq;\n        continue;", "a kind this planner does not know"),
 ("a list begun again is not read", T, "const had = o.seq < upTo(plan) ? 0 : upTo(plan);", "const had = upTo(plan);", "a list that begins again"),
 ("one that can't be read stops all after it", T, "      return { plan: keep(at, at.plan, { ...what(at), why: (error && error.message) || 'It could not be read.' }) };", "      throw error;", "waits for the owner and holds nothing back"),
 ("a job whose planting is gone is dropped", T, "const left = [...step.failed.map(f => ({ id: f.id, kind: f.kind })), ...gone];", "const left = step.failed.map(f => ({ id: f.id, kind: f.kind }));", "waits for the owner and holds nothing back"),
 ("one that is settled stays on the list", T, "Object.entries(openOf(now)).filter(([, x]) => waits(eng(), now, x))", "Object.entries(openOf(now))", "is gone once the job is recorded"),
 ("a pick is not signed", T, "{ ...numbered(r, made.record), at: r.at }", "{ ...made.record, at: r.at }", "a pick is on the harvest record"),
 ("a pick that can't stand is lost", T, "return { plan: left.length ? keep(at, next, { ...what(at), picks: left, why }) : next };", "return { plan: next };", "of a picking from two beds"),
 ("the owner's To do is given the name of whoever ticked it", T, "t => ({ ...t, tick: numbered(r, t.tick) })", "t => signed(r, { ...t, tick: numbered(r, t.tick) })", "an added job stands on the list"),
 ("“Can't do it” waits after the job was put off", T, " && E.d2s(st.planned) === i.due", "", "changes no planting, and waits"),
 ("“Can't do it” is never answered by the job", T, "st && !st.done && !st.skipped &&", "st &&", "changes no planting, and waits"),
 ("an answered one stays on the list", T, "    delete left[id];\n", "", "an answered one stays"),
 ("the seed of a sowing taken back is not put back", T, "if (inventory) next.seedInventory = inventory;", "if (inventory && at.r.kind !== 'undo') next.seedInventory = inventory;", "a helper takes back their own sowing"),
 ("a job the owner put right is taken back", T, " && !Week.lastRecord(p, kind).corrected)", ")", "since put right"),
 ("a pick taken back stays", T, "picks.filter(x => !sent(x))", "picks", "are taken back too"),
 ("a pick the grower put right is taken back with the helper's own", T, "x.rec === r.of && !x.updatedAt;", "x.rec === r.of;", "a pick the grower has since put right"),
 ("a pick put right on a device that lags is lost", T, "waits(x) || x.updatedAt);", "waits(x));", "put right on the device that had not heard"),
 ("a job the owner recorded again is taken back", T, "return !!x && x.rec === id;", "return !!x;", "taking back does not touch a job"),
 ("what is written says when it was taken in", T, "return { now: r.at, uid:", "return { now: new Date().toISOString() + Math.random(), uid:", "the same plan, letter for letter"),
 ("two devices give a drawing of seed two ids", T, "`${r.id}-${++n}`", "`${r.id}-${++n}-${Math.random()}`", "letter for letter"),
 ("the lower of two numbers stands after a join", M, "'lrfNext.crew.upTo': (ctx, pat, path, s, m, t) => (m > t ? m : t),", "'lrfNext.crew.upTo': (ctx, pat, path, s, m, t) => (m > t ? t : m),", "the two are joined with every record once"),
 ("a device that lags brings back what was taken back", T, "if (!far || !isObj(side)) return side;", "return side;", "what a helper took back stays taken back"),
 ("it brings back a pick", T, "if (picks.length < picksOf(side).length) out", "if (false) out", "what a helper took back stays taken back"),
 ("it brings back an added job", T, "if (tasks) out", "if (false) out", "what a helper took back stays taken back"),
 ("it brings back what was answered", T, "if (open) out", "if (false) out", "and so does what the grower took out"),
 ("it brings them back in a saved plan alone", T, "if (kept !== saved(side))", "if (false)", "what a helper took back stays taken back"),
 ("it brings them back in an open plan alone", T, "if (next !== side.lrfNext)", "if (false)", "what a helper took back stays taken back"),
 ("what one device has not come to is taken out", T, "Number.isInteger(x.seq) && x.seq <= far;", "Number.isInteger(x.seq);", "what one device has not come to yet"),
 ("a pick corrected on one device is lost with nothing said", T, "[start, other].flatMap(picksOf)", "[other].flatMap(picksOf)", "corrected on one device and taken out on the other"),
 ("a job the grower did is lost when two devices join", T, "asSent(t) && (!isDone(t) || come(t.tick))", "asSent(t)", "done on the device that lags stays done"),
 ("a pick the other device could not record is lost from both", T, " || known.has(x.id) || waits(x) ||", " || known.has(x.id) ||", "a pick one device recorded and the other could not"),
 ("a pick waits though the other device has it on record", T, "const open = without(waitOf, (x, id) => !stood(id, x));", "const open = null;", "a pick one device recorded and the other could not"),
 ("one the grower answered comes back where another of the same job stands", T, "listOf(x.items).some(i => stands(other.plantings.find(p => p.id === i.id) || {}, i.kind, id))", "other.plantings.some(p => Week.ORDER.some(kind => stands(p, kind, id)))", "stays answered after a join"),
 ("what was taken back is not read again after a join", M, "'lrfNext.crew': joinCrew,", "'lrfNext.crew': joinKept,", "once its taking back is read again"),
 ("what else was sent since is read again with it", T, "      if (second && r.kind !== 'undo') continue;\n", "", "once its taking back is read again"),
 ("a second reading that waits for the seed is given up", T, "          if (second) again = { undoFrom: from };\n", "", "once its taking back is read again"),
 ("a bed pulled out can't be put back", T, "const x = Week.lastRecord(p, kind);\n    return !!x && x.rec === id;", "const x = historyOf(p).filter(y => y.kind === kind).pop();\n    return !!x && x.action === 'complete' && x.rec === id;", "a bed pulled out by a helper"),
 ("a bed taken out of a picking comes back", T, "const known = new Set([...[start, other].flatMap(picksOf).map(x => x.id), ...[start, other].flatMap(besideIn).map(([id]) => id)]);", "const known = { has: id => [start, other].flatMap(picksOf).some(x => id.includes(x.rec)) };", "one of two beds the grower took out"),
 ("a job neither recorded nor waiting is told to nobody", T, "(x, id) => !stood(id, x)", "() => true", "still waits where the join lets it go"),
 ("a helper's tick heard to be taken back keeps the job", T, "(!isDone(t) || come(t.tick))", "!isDone(t)", "ticked, unticked and then taken back"),
 ("a helper can't take back a job they ticked themselves", T, "!(isDone(t) && t.tick.who !== t.who)", "!isDone(t)", "ticked, unticked and then taken back"),
 ("taking back an added job takes the grower's tick with it", T, " && !(isDone(t) && t.tick.who !== t.who)) plan =", ") plan =", "an added job the grower has since done"),
 ("taking back an added job takes the grower's words with it", T, "const asSent = t => isObj(t.body) && t.body.at === t.at;", "const asSent = () => true;", "an added job the grower has since done"),
 ("a late job moves a planting already picked", T, "if (!fixed.size) return step;", "return step;", "a late job never moves a planting"),
 ("seed is drawn for the one left out", T, "const rest = run(items.filter(i => !fixed.has(i.id)));", "const rest = { ...step, ops: step.ops.filter(op => !fixed.has(op.before.id)) };", "a late job never moves a planting"),
 ("a job that moves nothing waits on a planting already picked", A, "      && (!op.after || op.after.date !== op.before.date || op.after.bedId !== op.before.bedId))", ")", "a job that moves nothing is recorded"),
 ("taking back a late job moves a planting already picked", T, "const step = stepOf({ ...at, plan }, mine, (p, item, inventory, ctx) => Week.takeBack(eng, inventory, p, item.kind, ctx), day, null);", "const step = Recording.jobs(eng, stockOf(at), mine, (p, item, inventory, ctx) => Week.takeBack(eng, inventory, p, item.kind, ctx), { ctx: contextOf(at, day), label: at.o.say.crop, stays: null });", "nor does taking back a late job"),
 ("a helper's picking the grower has too counts beside it", T, "o.asks ? {", "false ? {", "a helper and the grower record the same picking"),
 ("a picking the helper knew of is asked about", A, " && !(seen[x.id] || []).includes(y.id)", "", "whose phone showed the picking"),
 ("two pickings of one helper are taken for one", A, "y.who !== x.who && ", "", "two pickings alike by one helper"),
 ("two of a helper's stand behind one of the grower's", A, " && !met(y)", "", "two pickings alike by one helper"),
 ("the grower's question is put on the helper's own phone", T, "o.asks ? {", "true ? {", "on the helper’s own phone"),
 ("what a picking gave stays when its helper takes it back", A, "back[key], was.pick[key])) delete back[key];", "back[key], was.pick[key])) continue;", "records it again from other rows"),
 ("a planner that does not know the crew's records loses them", M, "['houses', 'gapsHidden', 'crew', 'kitchenAnswers', 'pickedTwice', 'saleBuyers', 'saleApart']", "['houses', 'gapsHidden', 'kitchenAnswers', 'pickedTwice', 'saleBuyers', 'saleApart']", "one answered on the phone"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-crewtake"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (T, M, A)}
def run():
    out = subprocess.run(["node", str(tests / "crewtake_test.cjs"), str(copy), str(plan), str(tests / "farm/data/inventory.json")], capture_output=True, text=True, timeout=120)
    try: return json.loads(out.stdout.strip().splitlines()[-1])
    except Exception: return None
base = run()
if not base or base["failed"]: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
caught, missed, broken = [], [], []
for name, file, was, new, line in faults:
    text = originals[file]
    if text.count(was) != 1: broken.append(name); print("BROKEN", name, "count=", text.count(was), flush=True); continue
    (copy / file).write_text(text.replace(was, new), encoding="utf-8")
    said = run(); found = bool(said) and any(line in f for f in said["failed"])
    (caught if found else missed).append(name); print("caught" if found else "MISSED", name, "" if found else json.dumps(said), flush=True)
    (copy / file).write_text(text, encoding="utf-8")
print(json.dumps({"set": "crewtake", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
