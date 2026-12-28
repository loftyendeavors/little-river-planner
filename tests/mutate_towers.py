"""Deliberate faults for towers and crates: a tower's ports and how varieties share towers (js/towers.js), a crate's plants under its
net (js/net.js), and what the engine, the guard rails, Supplies, a job put off and the merge make of them. Each is put into a copy of
js/, and towers_test.cjs, which passes with no fault in it, must fail.
usage: python3 -I mutate_towers.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
TW, NT, EN, RL, NU, WK, MG = "towers.js", "net.js", "engine.js", "rails.js", "nursery.js", "week.js", "merge.js"
NODE = [
 ("a tower is reckoned at 36 ports", TW, "const n = Math.max(1, Math.floor(+total || 0)), known", "const n = 36, known"),
 ("the lowest section is planted too", TW, "if (rec.scheme === 'twoUp' && s === k.sections - 1) continue;", ""),
 ("the top section is left empty, not the lowest", TW, "if (rec.scheme === 'twoUp' && s === k.sections - 1) continue;", "if (rec.scheme === 'twoUp' && s === 0) continue;"),
 ("the pair does not turn", TW, "Math.floor(section / 2) % Math.max(1, per / 2)", "0"),
 ("a port the tower has not got is planted", TW, "if (whole(n) && n >= 0 && n < k.total) out.push(n);", "if (whole(n) && n >= 0) out.push(n);"),
 ("a record of a later kind is read as this one", TW, "rec.v !== 1 || ", ""),
 ("an opposite pair leaves the rest of its section open", TW, "if (!held || rec.scheme === 'own' || rec.scheme === 'all') return held;", "return held;"),
 ("a planting that names no ports meets nothing", TW, "if (!x || !y) return true;", "if (!x || !y) return false;"),
 ("whole towers are not filled first", TW, "if (t.next === 0 && wants(x) && fills(t, x)) give(t, x);", ""),
 ("what finds no room is not said", TW, "x.units == null && x.plants > 0", "false"),
 ("a sheet is said to be saved however far apart the days are", TW, "&& Math.abs(at(o.day) - at(lot.day)) <= days)", ")"),
 ("a sheet is said to be saved where none is", TW, ".filter(x => x.saves > 0)", ""),
 ("the net is laid for the farthest plant, not the most", NT, "held > best.held || (held === best.held && near > best.near + EPS)", "near > best.near + EPS"),
 ("the net is laid anywhere the most plants stand", NT, " || (held === best.held && near > best.near + EPS)", ""),
 ("a plant stands on a crate's side", NT, "if (side < SIDE - EPS) continue;", "if (side < -EPS) continue;"),
 ("the space between crates is not counted", NT, "const pitch = size + gap;", "const pitch = size;"),
 ("every other square is every second line", NT, "perOf(per) === 0.5 && nth % 2", "perOf(per) === 0.5 && s.line % 2"),
 ("two to a square is counted as one", NT, "Math.max(1, perOf(o.per) || 1)", "1"),
 ("two flowers are given the same squares", NT, "{ lines: outer, turn: [i, k - 1] }", "{ lines: outer }"),
 ("the ports a planting names are not counted", EN, "if (ports) return ports.length;", ""),
 ("a net is laid over round pots", EN, "if (ctOf(b).shape === 'round') return null;\n      const rec", "const rec"),
 ("the flower's plants to a square stand over the number typed on the planting", EN, "positive(p.perC, 0) ? null : crops", "crops"),
 ("two varieties in one tower are in each other's way", EN, "if (isTower(b)) return !!p.ports && !!q.ports && !Towers.meet(p.ports, q.ports, sites(b));", "if (isTower(b)) return false;"),
 ("two varieties in one tower are never in each other's way", EN, "!!q.ports && !Towers.meet(p.ports, q.ports, sites(b))", "!!q.ports"),
 ("flowers that want the same squares share crates", EN, "const meets = () => Net.meet(a, z, netBox(b, Math.max(lenOf(p, b), lenOf(q, b)), Number.isInteger(p.seat) ? p.seat : q.seat));", "const meets = () => false;"),
 ("crates several flowers share are counted for each", EN, "if (lot) lot.push(x);\n        else { lots.push([x]); sum += x.len || 0; }", "sum += x.len || 0;"),
 ("a flower in shared crates is told there is no room", EN, "&& !(asks && x.all && x.all.every(q => standApart(b, asks, q))));", ");"),
 ("a neighbour in the tower is said to follow", EN, "|| !shareGround(ground, footprint(q, x)) || standApart(r.b, p, q)) continue;", "|| !shareGround(ground, footprint(q, x))) continue;"),
 ("a neighbour's planting ends a crop's last day", EN, "y.r.field >= x.r.last && !standApart(x.r.b, x.p, y.p)", "y.r.field >= x.r.last"),
 ("a tower is full with one variety in it", EN, "(here.length ? portsHeld(b, here.map(r => r.planting)) : 0)", "(here.length ? cap : 0)"),
 ("a copy keeps its source's ports", RL, "if (payload.copy) { delete next.ports; if", "if (payload.copy) { if"),
 ("a copy keeps its source's squares", RL, "next.net = { v: next.net.v, ...(next.net.per ? { per: next.net.per } : {}) }", "next.net = { ...next.net }"),
 ("ports go to a tower that has not got them", RL, "if (!eng.isTower(target) || portsMissing(eng, source, target)) delete next.ports;", "if (!eng.isTower(target)) delete next.ports;"),
 ("a scheme is lost with a move to a tower of another size", RL, "if (!ports || (ports.scheme !== 'own' && ports.from == null && ports.to == null)) return false;", "if (!ports) return false;"),
 ("sheltered crates are counted for each flower in them", EN, "if (mix) counted.add(mix);", ""),
 ("sheltered crates leave the bench with the first flower to fail", EN, "(mix ? mix.ids.map(id => plantingById.get(id)) : [p]).flatMap(inside)", "[p].flatMap(inside)"),
 ("shared crates are filled once for each flower", NU, "key = mix || p;", "key = p;"),
 ("a set of crates is in use from the flower listed first", NU, "row.spans.push(...spans);", "row.spans.push({ ...spans[0], from: list[0].from });"),
 ("crates are one set only while every flower that was in them stands", EN, "|| !standApart(b, x.p, y.p)) continue;\n          for", "|| !mine.every(z => standApart(b, z.p, y.p))) continue;\n          for"),
 ("shared crates hang on the order of the list", EN, ".sort((a, z) => (z.len || 0) - (a.len || 0) || (a.p.id < z.p.id ? -1 : 1))", ""),
 ("a trade takes a neighbour that wants none of the ports", RL, ".filter(o => o.rest || !eng.standApart(B, probe, o.p));", ";"),
 ("ports of a planting that waited go to a tower that has not got them", "succession.js", "if (Rails.portsMissing(eng, { ...source, bedId: w.wait?.from }, bed)) delete source.ports;", ""),
 ("a copy forgets that its crates are counted by the net", RL, "...(next.net.per ? { per: next.net.per } : {}) }", "...(next.net.per ? { per: next.net.per } : {}) }; if (next.net && !next.net.per) delete next.net; if (0) next.net = {}"),
 ("shared crates are counted for each flower where a job is put off", WK, "engine.lengthTogether(b, here) + len", "here.reduce((sum, o) => sum + o.len, 0) + len"),
 ("ports are joined apart from the tower they are in", MG, "'seat', 'ports', 'net']", "'seat', 'net']"),
]
if mode == "list": print(json.dumps({"node": len(NODE)})); sys.exit(0)
faults = [f for f in NODE if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-towers"; caught, missed, broken = [], [], []
for name, file, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app / "js", copy / "js")
    if name is not None:
        f = copy / "js" / file; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = subprocess.run(["node", str(tests / "towers_test.cjs"), str(copy), str(plan)], capture_output=True, text=True, timeout=300)
    try: names = json.loads(out.stdout[out.stdout.rfind('{"passed"'):])["failed"]
    except Exception: names = ["the check stops: " + out.stderr.strip().splitlines()[-1][:120]] if name and out.stderr.strip() else None
    if name is None:
        if names != []: print("with no fault in it the test does not pass: " + (out.stdout + out.stderr)[-600:]); sys.exit(1)
        continue
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + "; ".join((names or [])[:2])[:200], flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
