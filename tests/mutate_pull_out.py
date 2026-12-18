"""Deliberate faults for Pull out rows on Tasks, Loose ends and Yield card (#443).
Each fault is put into a copy of the app, and a line of pull_out_test.cjs (node) or pull_out_check.py (page)
that passed with no fault in it must fail.
usage: python3 -I mutate_pull_out.py <app> <scratch> <tests-dir> <plan.json> [node | page | list] [words...]
"""
import json, os, shutil, signal, subprocess, sys, time
from pathlib import Path

app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]

def alone(cmd, timeout, env=None, cwd=None):
    mark = "LRF_FAULT_RUN=%d.%d" % (os.getpid(), time.time_ns())
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=cwd,
                         env={**(env or os.environ), **dict([mark.split("=")])}, start_new_session=True)
    try:
        out, err = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGTERM)
        try:
            out, err = p.communicate(timeout=10)
        except subprocess.TimeoutExpired:
            os.killpg(p.pid, signal.SIGKILL)
            out, err = p.communicate()
        out += "\ntimed out"
    try:
        os.killpg(p.pid, signal.SIGKILL)
    except OSError:
        pass
    for pid in [x for x in (os.listdir("/proc") if os.path.isdir("/proc") else []) if x.isdigit()]:
        try:
            if mark.encode() in open("/proc/%s/environ" % pid, "rb").read().split(b"\0"):
                os.kill(int(pid), signal.SIGKILL)
        except OSError:
            pass
    return out, err

WK, SV, PN, CSS = "js/week.js", "js/sowview.js", "js/panels.js", "css/app.css"

NODE = [
    # scope: heated houses and tunnels soil beds only
    ("pullOutPlanned includes field crops", WK, "if (env !== 'heated' && env !== 'tunnel') return null;", "if (false) return null;"),
    ("pullOutPlanned leaves out tunnel crops", WK, "if (env !== 'heated' && env !== 'tunnel') return null;", "if (env !== 'heated') return null;"),
    ("pullOutPlanned includes non-soil containers inside heated houses", WK, "if (!r || !engine.isSoilBed(r.b)) return null;", "if (!r) return null;"),
    ("pullOutPlanned omits established stand with standEnd", WK, "push('out', pullOutPlanned(engine, p, r));\n      if (!out.length) return [];", "if (!out.length) return [];"),
    ("steps respects stale skip on out", WK, "if (st.kind === 'out') st.skipped = null;", "if (false) st.skipped = null;"),
    # wording helpers
    ("pullOutTitle repeats plants on Eggplant", WK, "if (/(?:\\bplants?\\b|plant\\s*$)/i.test(crop) || /^cover\\b/i.test(crop)) return `Pull out ${crop}`;", "if (false) return `Pull out ${crop}`;"),
    ("placeText omits contiguous bed range", WK, "if (end - start >= 2) {", "if (false) {"),
    ("leftInPrompt uses singular for tomatoes", WK, "const hit = COUNTABLE_TAIL.exec(worded);", "const hit = null;"),
    # shared nextHere helper
    ("nextHere prints retired Nothing follows", WK, "return 'Nothing planned here after this';", "return 'Nothing follows';"),
    ("nextHere does not return empty for benches and containers", WK, "if (!calc || calc.rack || calc.ct) return '';\n    const rem = (options && options.rem) || (engine.removalOf ? engine.removalOf(p, calc) : null);\n    if (!rem || rem.kind === 'never-in-ground' || rem.kind === 'bench' || rem.kind === 'containers') return '';", "if (!calc) return '';\n    const rem = (options && options.rem) || (engine.removalOf ? engine.removalOf(p, calc) : null);\n    if (!rem || rem.kind === 'never-in-ground') return '';"),
    ("nextHere misses already-in when fFrom <= rem.out", WK, "if (validDate(fFrom) && (fFrom <= rem.out || inBedAlready)) {", "if (validDate(fFrom) && inBedAlready) {"),
    ("nextHere ignores done.field already-in while open", WK, "const inBedAlready = !rem.actual && !!(SL.doneDate(rem.follows, 'field') && !SL.doneDate(rem.follows, 'flip'));", "const inBedAlready = false;"),
    ("nextHere still says already-in after current crop is recorded out", WK, "const inBedAlready = !rem.actual && !!(SL.doneDate(rem.follows, 'field') && !SL.doneDate(rem.follows, 'flip'));", "const inBedAlready = !!(SL.doneDate(rem.follows, 'field') && !SL.doneDate(rem.follows, 'flip'));"),
    ("nextHere omits turnover warning", WK, "if (validDate(fFrom) && validDate(rem.cleanUpThrough) && fFrom <= rem.cleanUpThrough && turn > 0) {", "if (false) {"),
    ("nextHere ignores crowded earlier crop when follows is null", WK, "if (rem.crowded && validDate(rem.cleanUpThrough)) {", "if (false) {"),
    ("nextHere ignores split-bed footprint when checking crowded holders", WK, "&& crosses(mine, o.rect) && o.from < clean", "&& o.from < clean"),
    ("nextHere says this bed for a tower", WK, "const space = calc.tw ? 'this tower' : 'this bed';", "const space = 'this bed';"),
    # recording as done.flip
    ("record writes done.out instead of done.flip", WK, "const doneKind = kind => (kind === 'out' ? 'flip' : kind);", "const doneKind = kind => kind;"),
    ("record allows Pull out before field date", WK, "if (validDate(start) && date < d2s(start)) {", "if (false) {"),
    ("record checks r.field instead of occupancyFrom for established stands", WK, "const start = r && engine.occupancyFrom ? engine.occupancyFrom(p, r) : r && r.field;", "const start = r && r.field;"),
    # shared standId mate clearing (#664)
    ("steps ignores mateClearDate on shared stands", WK, "if (!st.done && st.kind === 'out' && standCleared) {\n        st.passed = true;\n      }", "if (false) {\n        st.passed = true;\n      }"),
    ("mateClearDate clears stands in other beds", WK, "for (const q of engine.plantingsIn(p.bedId)) {", "for (const q of engine.plan.plantings) {"),
    ("record allows recording Pull out on a mate whose stand is already cleared", WK, "if (mateOut) {\n        throw new Error(`This pull out is already recorded, on ${mateOut}.`);\n      }", "if (false) {\n        throw new Error(`This pull out is already recorded, on ${mateOut}.`);\n      }"),
    ("lines leaves passed shared-stand mate on old planned date", WK, "if (section === 'out' && !st.done && st.passed) {\n          const mateOut = mateClearDate(engine, p);\n          if (mateOut) {\n            iso = mateOut;\n          }\n        }", "if (false) {\n          const mateOut = mateClearDate(engine, p);\n          if (mateOut) {\n            iso = mateOut;\n          }\n        }"),
    # delaying harvestEnd (and refusing perennial stands)
    ("delay writes unshaped standEnd on a stand instead of refusing", WK, "if (engine.isStandingCrop && engine.isStandingCrop(p, r)) {\n        throw new Error('A perennial stand’s end day is not moved from Tasks.');\n      }", "if (false) {\n        throw new Error('A perennial stand’s end day is not moved from Tasks.');\n      }"),
    ("delay leaves synthetic harvestEnd when returned to first day", WK, "if (date === first) {", "if (false) {"),
    ("delay allows Pull out past plan year", WK, "if (maxYear && +date.slice(0, 4) > maxYear) {", "if (false) {"),
    ("delay allows Pull out before field date", WK, "if (kind === 'out') {\n      const r = engine.calc(p);\n      if (!r) throw new Error('This planting has no such work to put off.');\n      if (validDate(r.field) && date < d2s(r.field)) {", "if (kind === 'out') {\n      const r = engine.calc(p);\n      if (!r) throw new Error('This planting has no such work to put off.');\n      if (false) {"),
    # no Skip
    ("skip allows skipping Pull out", WK, "if (kind === 'out' && day != null) throw new Error('Pull out cannot be skipped.');", "if (false) throw new Error('Pull out cannot be skipped.');"),
    # grouping and leftIn
    ("lines groups Pull out by variety instead of crop", WK, "const lineKey = section === 'out' ? [section, 'c:' + p.cropId, iso, r.g.id, nextText].join('|') : key;", "const lineKey = key;"),
    ("lines omits nextText from Pull out grouping key", WK, "const lineKey = section === 'out' ? [section, 'c:' + p.cropId, iso, r.g.id, nextText].join('|') : key;", "const lineKey = section === 'out' ? [section, 'c:' + p.cropId, iso, r.g.id].join('|') : key;"),
    ("leftIn includes Pull out due today", WK, "if (line.section !== 'out' || !line.open.length || !(line.date < today)) continue;", "if (line.section !== 'out' || !line.open.length || !(line.date <= today)) continue;"),
    ("leftIn splits same crop/house/day by nextText", WK, "const key = `pullout:${line.crop.id}|${gId}|${line.date}`;", "const key = `pullout:${line.crop.id}|${gId}|${line.date}|${line.next}`;"),
]

PAGE = [
    ("Pull out row title drops Week.pullOutTitle", SV, "title: id === 'out' ? Week.pullOutTitle(l.crop.name) : `${ACT[id]} ${cropWord(l.crop.name)}`", "title: `${ACT[id]} ${cropWord(l.crop.name)}`"),
    ("Pull out button says Delay instead of Keep picking longer", SV, "late ? `${days(late)} late` : isOut ? 'Keep picking longer…' : 'Delay'", "late ? `${days(late)} late` : 'Delay'"),
    ("Pull out drawer still shows Skip this task", SV, "isOut ? null : h('button.tk-link', { type: 'button', dataset: { act: 'skip' } }, 'Skip this task')", "h('button.tk-link', { type: 'button', dataset: { act: 'skip' } }, 'Skip this task')"),
    ("Pull out delay popup says Delay it to instead of Keep picking until", SV, "p.mode === 'delay' ? (t && t.id === 'out' ? 'Keep picking until' : 'Delay it to')", "p.mode === 'delay' ? 'Delay it to'"),
    ("early Pull out toast drops forecast drop text", SV, "const dropText = drop > 0 && F && F.shown(drop) > 0 ? ` The forecast drops by ${F.amount(drop, beforeYield.unit, beforeYield.group)}.` : '';", "const dropText = '';"),
    ("ahead confirm drops forecast drop preview", SV, "Ticked now, picking ends today${dropText ? ` and the forecast drops by ${dropText}` : ''}", "Ticked now, picking ends today"),
    ("overdue Pull out row raises orange Needs you badge count", PN, "kind: 'minute',\n        order: 1.5,", "kind: 'needs',\n        order: 1.5,"),
    ("Loose ends omits pullOutLooseRows", PN, "if (all) rows.push(...pullOutLooseRows());", "if (false) rows.push(...pullOutLooseRows());"),
    ("Still picking dialog hides inline overlap refusal", PN, "status.textContent = why ? (/nothing changed/i.test(why) ? why : `${why}. Nothing changed.`) : 'Nothing moved. Nothing changed.';", "status.textContent = 'Saved.';"),
    ("Still picking dialog hides partial failure beds", PN, "return `${who} left where ${verb}: ${failed[0].why}`;", "return '';"),
    ("Already out dialog skips early forecast drop preview", PN, "status.textContent = `${num(n)} day${n === 1 ? '' : 's'} early.${drop ? ` The forecast drops by ${drop}.` : ''}`;", "status.textContent = 'Early.';"),
    ("Already out dialog hides partial failure beds", PN, "return `${who} left as ${verb}: ${failed[0].why}`;", "return '';"),
    ("phone Loose ends pull out buttons lose 44px touch height", CSS, "body.phone .loose-ask-acts .btn { min-height: var(--control-phone); }", "body.phone .loose-ask-acts .btn { min-height: 0; }"),
]

if mode == "list":
    print(json.dumps({"node": len(NODE), "page": len(PAGE)}))
    sys.exit(0)

faults = NODE if mode == "node" else PAGE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]

copy = scratch / ("mutant-pull-out-" + mode)
caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    if mode == "node":
        shutil.copytree(app / "js", copy / "js")
    else:
        shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new:
            broken.append(name)
            print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True)
            continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    if mode == "node":
        old_dir = os.environ.get("OLD", "")
        cmd = ["node", str(tests / "pull_out_test.cjs"), str(copy), str(plan)] + ([old_dir] if old_dir else [])
        try:
            out = subprocess.run(cmd, capture_output=True, text=True, timeout=300).stdout
        except subprocess.TimeoutExpired:
            out = "timed out"
    else:
        out = alone([sys.executable, "-I", str(tests / "pull_out_check.py"), str(copy), str(scratch / "mutant-pull-out-shots")], 400,
                    env={**os.environ, "STOP_AT_FAIL": "1"})[0]
    try:
        d = json.loads(out[out.rfind('{"passed"'):])
        names = [str(x.get("name") if isinstance(x, dict) else x) for x in d["failed"]]
        ran = True
    except Exception:
        names = []
        ran = False
        print("   no result: " + out[-300:].replace("\n", " "), flush=True)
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
