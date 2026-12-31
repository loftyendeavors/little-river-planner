"""Deliberate faults for the sowings of one crop (#1305, js/cropsowings.js). Each is put into a copy of the
app's scripts, and a line of cropsowings_test.cjs that passed with no fault in it must fail.
usage: python3 -I mutate_cropsowings.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]     env FROM=, TO= to run a part
node: seconds a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]
CS = "js/cropsowings.js"
NODE = [
 ("a week with a little to pick counts as none", CS, "TINY = 1e-6", "TINY = 20"),
 ("a gap that has begun is named from its first week", CS, "from: iso(g.from < now.start ? now.start : g.from)", "from: iso(g.from)"),
 ("a gap that is over is still named", CS, "g.to >= now.start && ", ""),
 ("hot weeks are not told from the others", CS, ">= HOT;", ">= 99;"),
 ("a crop sold as two things is read by the one it gives most of", CS, "(!row.thing && had.thing) || (!row.thing === !had.thing && row.total > had.total)", "row.total > had.total"),
 ("as many as may be are laid, not the fewest", CS, "let n = Math.min(FEW, Math.max(1, Math.ceil(span / long))); n <= (ask.want ? MOST : FEW); n++", "let n = FEW; n <= FEW; n++"),
 ("an amount a week is not looked for", CS, "(ask.want && x.open === best.open && x.short < best.short - TINY)", "false"),
 ("what is there already is not counted toward the amount", CS, "has = k => c.have[k] + got.weeks[k]", "has = k => got.weeks[k]"),
 ("a garden left out is planted", CS, "&& !ask.off.includes(g.id))", ")"),
 ("a bed for personal use is planted", CS, "const sells = bed => !F.useOfBed(eng, bed).personal;", "const sells = () => true;"),
 ("the gardens stand as they come, not its own first", CS, ".sort((a, b) => b.own - a.own)", ""),
 ("a sowing left out goes in", CS, "drop: ask.out, today", "today"),
 ("sowings are laid from another day than today", CS, "drop: ask.out, today, ...", "drop: ask.out, today: '2026-01-01', ..."),
 ("a bed set by hand is not looked at", CS, "      byHand(c, ask, numbers);\n", ""),
 ("one set by hand leaves its succession", CS, "p: { ...x.p, run: p.run }", "p: x.p"),
 ("it doesn't say why a bed was refused", CS, "else s.why = why;", ""),
 ("set by hand they do not wait for one another", CS, "was = left.length;", "was = 0;"),
 ("set by hand it is not held against the others", CS, "const { x, why } = single(c, having(others),", "const { x, why } = single(c, having([]),"),
 ("beds the crop's own plan holds are offered", CS, "&& !on.conflicts(p, r).length", ""),
 ("beds the other sowings hold are offered", CS, "on = having(propose(id, ask).sowings.filter(x => x !== s).flatMap(x => x.list.map(y => y.p)))", "on = eng"),
 ("later leaves a day between", CS, ": add(c.last, 1));", ": add(c.last, 2));"),
 ("earlier goes in after the first picking", CS, "add(c.first, -every * n)", "add(c.first, every)"),
 ("towers go in as they were, however many were asked for", CS, "ask.each && ask.kind === 'tower'", "false"),
 ("the towers of the day that hold other crops go in too", CS, ".filter(t => t.parts.some(x => its(x.p)))", ""),
 ("each planting of towers forgets the one before", CS, "        on = got.next;\n        sowings.push", "        sowings.push"),
 ("towers with no room are not named", CS, "missed.push(aim);", ""),
 ("towers go on two days after the last", CS, "ask.way === 'earlier' ? -WEEK : WEEK", "ask.way === 'earlier' ? -WEEK : 5"),
 ("a sowing that is past is still offered to change", CS, "if (start(x.r) < begin || fast(x.p)) continue;", "if (fast(x.p)) continue;"),
 ("one with work on record is offered to change", CS, "if (start(x.r) < begin || fast(x.p)) continue;", "if (start(x.r) < begin) continue;"),
 ("one with work on record moves", CS, "if (list.some(fast)) return { why: BEGUN };", ""),
 ("one with work on record is taken out", CS, "list.some(fast) ? { why: BEGUN } : { ops: list.map", "{ ops: list.map"),
 ("a move goes before today", CS, "if (start(r) < begin) return", "if (false) return"),
 ("a move takes a bed that is held", CS, "return held ?", "return false ?"),
 ("a sowing day of its own stays behind", CS, "...(p.sowOn ? { sowOn: later(p.sowOn) } : {})", ""),
 ("a move out of season is let through", CS, "if (trouble && ", "if (false && "),
 ("what shares its towers stays behind", CS, "const list = withMates(mine);", "const list = mine;"),
 ("what shares its towers is taken out with it", CS, "const list = planned(ids);\n      return !list.length", "const list = withMates(planned(ids));\n      return !list.length"),
 ("weeks past helping are spaced over all the same", CS, "from = soonest(c, ask, long)", "from = day(ask.from)"),
 ("weeks past helping are not named", CS, "missed: [...late, ...laid.missed]", "missed: laid.missed"),
 ("towers that could still be started in time are left out", CS, "(apart(date, begin) < lead ? null : once(on, job, date, may))", "(apart(date, begin) < lead + 60 ? null : once(on, job, date, may))"),
 ("a planting for personal use is planted again to be sold", CS, "its = p => p.cropId === c.id && !F.useOf(eng, p).personal;", "its = p => p.cropId === c.id;"),
 ("one planting in round pots ends the search for crates", CS, "(kind === 'tower' || setOf(x))", "(kind === 'tower' || c.kinds[kind].every(setOf))"),
 ("beds go in with no record of the succession", CS, "return run ? { run, sowings", "return run && false ? { run, sowings"),
 ("a row of towers left out is planted", CS, "may = bed => gardens.has(bed.gardenId) && sells(bed)", "may = bed => sells(bed)"),
 ("a tower for personal use is planted", CS, "may = bed => gardens.has(bed.gardenId) && sells(bed)", "may = bed => gardens.has(bed.gardenId)"),
 ("one sowing without a bed ends the search", CS, "(!x.open && !(x.short > 0.05))) break;", "(!x.open && !(x.short > 0.05)) || x.sowings.length < n) break;"),
 ("one out of season is moved further out of it", CS, " && homeward(after, p, days))", ")"),
 ("one out of season is moved only the wrong way", CS, "const way = Math.sign(days)", "const way = -Math.sign(days)"),
 ("crates of one day are counted by the largest set", CS, "Math.round(Crates.together(eng, list))", "Math.round(Math.max(...list.map(x => x.r.len)))"),
 ("the variety's own summer is not looked at", CS, "w.start, w.end, c.grown)", "w.start, w.end)"),
 # a crop that is not in the plan
 ("a crop of the plan is among the others", CS, "S.candidates(eng, false).filter(c => !used.has(c.id))", "S.candidates(eng, false)"),
 ("what is set in the fall is offered for this year", CS, "unplanted().filter(c => !inFall(c)).map(other)", "unplanted().map(other)"),
 ("its first day is the Sunday after the season opens", CS, "for (let x = tries[0]; x; x = sown(add(tries[0].r.field, -1))) tries[0] = x;", ""),
 ("a day out of its season is taken for its first", CS, "start(r) >= begin && !S.seasonTrouble(eng, p, r) &&", "start(r) >= begin &&"),
 ("weeks too hot for it are said to be picked in", CS, "can = !warm && w.start <= last", "can = w.start <= last"),
 ("open ground is counted on to the end of the year", CS, "`${year}-${own && own.v === 1 && own.field || OPEN_UNTIL}`", "`${year}-12-31`"),
 ("the farm's own last picking is not looked at", CS, "own && own.v === 1 && own.field || OPEN_UNTIL", "OPEN_UNTIL"),
 ("one that should have been sown already is offered", CS, "r.first <= end && start(r) >= begin && !S", "r.first <= end && !S"),
 ("seed that is poured away or deleted is on hand", CS, "const shelf = Seeds.stock(eng.plan.seedInventory), held", "const shelf = {}, held"),
 ("seed that names no variety is not seen", CS, "loose = !seeds.length && anyOf(c)", "loose = false"),
 ("another variety than the one there is seed of is planned", CS, "...(c.isNew && c.grown ? { varietyId: c.grown.id } : {}), ", ""),
 ("seed kept by weight is not seen", CS, "(held(s.key, 'g') > 0 ? TINY : 0)", "0"),
 ("the seed of the first sowing only is counted", CS, "need: had.need + s.estimate", "need: s.estimate"),
 ("a packet counted this year is told as not counted", CS, "every(l => !!marks[l.id])", "every(l => !marks[l.id] && false)"),
 ("on a farm with no open ground a new crop has one garden only", CS, "(g.field || judged.includes(g.id))", "g.field"),
 ("a field kept for the farm itself hides what is under cover", CS, "seen(g) && bedsIn(c, g.garden.id).length)", "seen(g))"),
 ("a crop is judged by what is picked the year before", CS, "r.first >= weeks[0].start && ", ""),
 ("pieces on hand are not seen", CS, "s.amount > 0 && held(", "s.unit === 'seeds' && held("),
 # part of a bed
 ("a sowing takes its whole bed whatever was asked", CS, "      if (ask.ft) for (const [k, s] of numbers)", "      if (false) for (const [k, s] of numbers)"),
 ("a length as long as the bed is kept as a part of it", CS, "ft > 0 && ft < eng.capOf(r.b) - TINY ?", "ft > 0 ?"),
 ("made shorter it forgets why a bed was refused", CS, "{ ...s, ...sowing(sized(s.list[0], ask.ft), k) }", "sowing(sized(s.list[0], ask.ft), k)"),
 ("a foot more than enough is said to be the least", CS, "while (enough - short > 1) {", "while (enough - short > 2) {"),
 ("half a bed is said to give what the whole does", CS, "alone(sowings.map(s => sized(s.list[0], ft)), c)", "alone(sowings.map(s => s.list[0]), c)"),
 ("the length in hand is not among those offered", CS, "[cap, Math.round(cap / 2), ask.ft].filter", "[cap, Math.round(cap / 2)].filter"),
 ("cold ground is offered in midwinter", CS, " && !(cold && r.field < cold)", ""),
 ("a tender crop goes under cold cover before its last frost", CS, "new Date(Math.max(wakes(+g.frostOffset || 0), own || 0))", "wakes(+g.frostOffset || 0)"),
 ("cold cover is held to the field's own first day", CS, "|| '04-15'}`), -ahead)", "|| '04-15'}`), 0)"),
 ("the plan's first planting in cold ground is passed over", CS, "return first && first < cool ? first : cool;", "return cool;"),
 ("a late first planting shuts cold ground until then", CS, "return first && first < cool ? first : cool;", "return first || cool;"),
 ("a day the garden opens on is passed over", CS, "return eng.gWindow(g, year).open ? own : new", "return new"),
 ("a heated house is held to the day cold ground wakes up", CS, "g.type === 'greenhouse' || g.type === 'field') return null", "g.type === 'field') return null"),
 ("a run lays a sowing in cold ground in midwinter", CS, "drop: ask.out, today, ...held(c) }", "drop: ask.out, today }"),
 ("a sowing moved by hand goes into cold ground in midwinter", CS, "bedIds: [bedId], today, ...held(c), ", "bedIds: [bedId], today, "),
 ("a bed in cold ground is offered for a day in midwinter", CS, " && !(opens && r.field < opens)", ""),
 ("a crop is judged by a cold tunnel though a heated house takes it", CS, "all.filter(b => opens(b) === soonest)", "all"),
 ("a run passes over the day a bed is held to", "js/succession.js", "if (opens && res.r.field < opens)", "if (false)"),
]
if mode == "list":
    print(json.dumps({"node": len(NODE)}))
    sys.exit(0)
faults = NODE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-cropsowings"
caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    # cropsowings_test.cjs reads only the app's scripts
    shutil.copytree(app / "js", copy / "js")
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new:
            broken.append(name)
            print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True)
            continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "cropsowings_test.cjs"), str(copy), str(plan)]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=600).stdout
    except subprocess.TimeoutExpired:
        out = "timed out"
    try:
        d = json.loads(out[out.rfind('{"passed"'):])
        names = [str(x.get("name") if isinstance(x, dict) else x) for x in d["failed"]]
        ran = True
    except Exception:
        names = []
        ran = False
        print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    # a check that only stops has named no line: that is not a catch
    names = [n for n in names if n != "the test ran to its end"]
    if name is None:
        if not ran:
            print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
        elif names:
            print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
        already = set(names) if ran else None
        continue
    fails = len(names)
    names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
