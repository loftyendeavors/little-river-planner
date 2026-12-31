"""Deliberate faults for Scout's look-ups about a house and its week, the weather, harvests and a zone's week, and for what goes with a follow-up: each is put into a copy of the app
folder, and scoutreads_check.py must fail.
usage: python3 -I mutate_scoutreads.py <app> <scratch> <tests-dir> [page | list] [words…]     about 10 seconds each"""
import json, os, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "page"
words = [w.lower() for w in sys.argv[5:]]
SR, CV, RB, HW = "js/scoutreads.js", "js/climateview.js", "js/riverbar.js", "js/houseweek.js"
PAGE = [
    ("an old reading passes for a new one", SR, "needsALook: state.level === 'ok' ? '' : state.word", "needsALook: ''"),
    ("last night is called by one day", SR, "from: named(E.addDays(day, -1))", "from: named(day)"),
    ("the coldest hour is the one with the lowest average", CV, "const low = p => Math.min(p.t, p.tmin ?? p.t)", "const low = p => p.t"),
    ("today's low is given as the whole day's", SR, "soFar: d.day && on === today ? 'The day is not over.' : '',", ""),
    ("the forecast's half days are given as whole ones", CV, "date === today || rows.length >= 23", "true"),
    ("the chance of rain is its first hour's", CV, "rainPct: round(most(rows, 'popPct'))", "rainPct: round(rows[0].popPct)"),
    ("nothing is read unless a page that shows the houses is open", CV, " || once > 0;", ";"),
    ("every question reads the houses again", CV, "      await load();\n      if (Date.now()", "      await load(true);\n      if (Date.now()"),
    ("a page changed while a question is read cuts the reading off", CV, "if (!busy || once > 0) return;", "if (!busy) return;"),
    ("a question counts as a page the houses are read for", CV, "const drawing = () => shown() || lent();", "const drawing = () => shown() || lent() || once > 0;"),
    ("an open Climate page loses its houses' settings", CV, "if (!shown() || !K.S) {", "if (true) {"),
    ("Climate opens after a question on houses without their settings", CV, "      drawn = NaN;", ""),
    ("days read hours ago pass for today's", CV, "if (Date.now() - live.at >= EVERY) await load();", "if (!live.at) await load();"),
    ("a day last read before it was over is given whole", CV, "(!hoursWanted(id, d, today) && (live.hours[id] || {})[d])", "(live.hours[id] || {})[d]"),
    ("old readings pass while the window is hidden", CV, "if (!live.now || Date.now() - live.at >= EVERY) return", "if (!live.now) return"),
    ("a total of two crops goes by the first one's name", SR, ".sort();   // \"tomatoes\"", ".sort().slice(0, 1);   // \"tomatoes\""),
    ("soil nobody can tell is given with no forecast", SR, "told = W.days.length > 0", "told = true"),
    ("a zone on hold and run by hand waits for a yes", SR, "W.zoneIds.includes(r.zoneId) ?", "is.state !== 'held' ?"),
    ("weather that has been is answered with the forecast", SR, "if (on < today) return", "if (false) return"),
    ("culls are counted as picked", SR, "rows.get(key).amount += x.marketable;", "rows.get(key).amount += x.marketable + x.culls;"),
    ("a week of picks is the seven days from the day asked", SR, "monday = F.monday(day)", "monday = day"),
    ("whom a pick is for is sent", SR, "tidy({ ...r, unit: F.unitWord", "tidy({ ...r, use: 'commercial', unit: F.unitWord"),
    ("the first of two zones is taken", SR, "if (mine.length !== 1) return { gap: mine.length", "if (!mine.length) return { gap: mine.length"),
    ("this week's water is given for another week", SR, "if (on < W.monday || on > sunday) return", "if (false) return"),
    ("every zone is approved once one is", SR, "W.approved?.zoneIds.includes(r.zoneId) ?", "W.approved ?"),
    ("an earlier question goes out unread by the guard", RB, "      .map(t => t.q)\n      .filter(q => !keptHere(q));", "      .map(t => t.q);"),
    ("a third question goes along", RB, "      .slice(-2)\n", "      .slice(-3)\n"),
    ("what was told to Scout goes along as a question", RB, ".filter(t => t.asked)", ".filter(t => t.q)"),
    ("a told note is sent once an older answer's button has written over it", RB, ".filter(t => t.asked)", ".filter(t => t.q && ANSWERED.has(t.kind))"),
    ("Scout stays on the old bed when a follow-up names another", RB, "        adoptSubj(subjOfBed(opts.bed, A.seenEngine()), true);\n", ""),
    ("a bed bare on the map's day is refused as an old question", RB, "        state = stamp();   // the map slides to the day that bed's crop stands on\n", ""),
    ("the next bed is always the one after the first", RB, "      if (t.bed) {", "      if (false) {"),
    ("a bed the plan answered for is forgotten", RB, "              bed: subject?.b?.id,\n", ""),
    ("a pick the AI helped to read is sent on", RB, "if (opts.kind === 'review') cur.asked = false;", ""),
    ("a bed's number is counted in the open bed's garden", RB, "      if (!garden) continue;", "      if (garden || !garden) continue;"),
    ("the last answer goes along", RB, "      .map(t => t.q)\n", "      .map(t => t.q + ' ' + t.speech)\n"),
    ("the open bed is left out", RB, "!keptHere(open) ? { open } : {}", "false ? { open } : {}"),
    ("a service from before it leaves a follow-up without an answer", RB, "res.status === 400 && Object.keys(about).length", "false"),
    ("a bed named after an answer from the AI is answered from the plan", RB, "const goesOn = q => turns", "const goesOn = q => false && turns"),
    ("a bed named after an answer from the plan goes to the AI", RB, "turns.at(-1)?.kind === 'ai' && ", ""),
    ("a look nobody saw is called a walk", HW, "walkedOn: read && !asked ?", "walkedOn: read ?"),
    ("one sign is given as a move", HW, "? 'nothing to change' : 'wait'", "? 'nothing to change' : 'move'"),
    ("a way ruled out is left without its reason", HW, "reason: w.ruledOut }))", "reason: '' }))"),
    ("the hours with no reading are left out", SR, "{ gaps, unasked: lost } = x ?", "{ gaps, unasked: lost } = false ?"),
    ("a day that was not fetched is given as one with no readings", SR, "date => LRFClimateView.askedAt(x.id, date)", "() => now"),
    ("the midday call is left out", HW, "      midday,\n", ""),
    ("a look the walk speaks against is answered all the same", SR, "if (it.other) return", "if (false) return"),
    ("a what-if passes for the week", SR, "whatIf: ask ? 'If the '", "whatIf: ask && false ? 'If the '"),
    ("a what-if answers for the walk", HW, "headScale: look, at:", "headScale: 0, at:"),
    ("another week is answered with this one", SR, "if (LRFAdviceLog.weekOf(E.d2s(day)) !== LRFAdviceLog.weekOf(today)) return", "if (false) return"),
    ("an old house passes for a read one", SR, "!x || !H.isOld(x, now) ? '' :", "true ? '' :"),
    ("a house's week is given with Water off", SR, "if (!page('water') || !A.feature('climate')) return", "if (false) return"),
    ("the bar answers before the houses are read", RB, "      await root.LRFClimateReads.readNow().catch(() => null);", "      "),
]
faults = [f for f in PAGE if not words or any(w in f[0].lower() for w in words)]
if mode == "list":
    print(json.dumps({"page": len(PAGE)}))
    sys.exit()


def run(i, fault):
    """The lines that fail with this fault in a copy of its own, or None with no result."""
    copy = scratch / f"mutant-scoutreads-{i}"
    shutil.rmtree(copy, ignore_errors=True)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    try:
        if fault:
            f = copy / fault[1]
            s = f.read_text(encoding="utf-8")
            if s.count(fault[2]) != 1:
                return "broken"
            f.write_text(s.replace(fault[2], fault[3]), encoding="utf-8")
        out = subprocess.run([sys.executable, "-I", str(tests / "scoutreads_check.py"), str(copy)], capture_output=True, text=True, timeout=300).stdout
        return json.loads(out[out.rfind('{"passed"'):])["failed"] if '{"passed"' in out else None
    finally:
        shutil.rmtree(copy, ignore_errors=True)


already = run("none", None)
if already != []:
    print("with no fault in it the check already fails: " + "; ".join(already or ["no result"]), flush=True)
    sys.exit(1)
caught, missed, broken = [], [], []
with ThreadPoolExecutor(3) as pool:
    for fault, lines in zip(faults, pool.map(lambda x: run(*x), enumerate(faults))):
        # a check that only stops has named no line: that is not a catch
        kind, where = ("BROKEN", broken) if lines == "broken" else ("caught", caught) if lines else ("MISSED", missed)
        where.append(fault[0])
        print(f"{kind} {fault[0]} :: " + ("the text to change is not there once" if lines == "broken" else "; ".join(lines or ["no line of its own"])[:240]), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
