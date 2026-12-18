"""Deliberate faults for farm-wide last picking day (#555): engine, app setter, merge and plan shape.
usage: python3 -I mutate_last_picking.py <app> <scratch> <tests-dir> <plan.json> <old-dir> [node | page | list] [words...]
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

app, scratch, tests, plan, old = [Path(x).resolve() for x in sys.argv[1:6]]
mode = sys.argv[6] if len(sys.argv) > 6 else "node"
words = [w.lower() for w in sys.argv[7:]]

EN = "js/engine.js"
MG = "js/merge.js"
PL = "js/planio.js"
AA = "js/appassume.js"
AP = "js/app.js"

NODE = [
    (
        "farm last picking is never read in lineEnd",
        EN,
        "const md = own || (env ? farmLastPicking(env) : null);",
        "const md = own;",
    ),
    (
        "farm last picking overrides a crop's own last picking",
        EN,
        "const md = own || (env ? farmLastPicking(env) : null);",
        "const md = (env ? farmLastPicking(env) : null) || own;",
    ),
    (
        "farm last picking defaults heated to Thanksgiving when unset",
        EN,
        "if (!lp || typeof lp !== 'object' || Array.isArray(lp) || lp.v !== 1 || !ENVS.includes(env)) {\n        return null;\n      }",
        "if (!lp || typeof lp !== 'object' || Array.isArray(lp) || lp.v !== 1 || !ENVS.includes(env)) {\n        return env === 'heated' ? '11-25' : null;\n      }",
    ),
    (
        "farm last picking ignores the schema version v: 1",
        EN,
        "if (!lp || typeof lp !== 'object' || Array.isArray(lp) || lp.v !== 1 || !ENVS.includes(env)) {",
        "if (!lp || typeof lp !== 'object' || Array.isArray(lp) || !ENVS.includes(env)) {",
    ),
    (
        "farm last picking reads a heated date across every place",
        EN,
        "return typeof lp[env] === 'string' && validMonthDay(lp[env]) ? lp[env] : null;",
        "return typeof lp.heated === 'string' && validMonthDay(lp.heated) ? lp.heated : null;",
    ),
    (
        "farm last picking reaches a crop cleared in one cut",
        EN,
        "if (!md || ownHarvest(p) || rule.pattern === 'once') return null;",
        "if (!md || ownHarvest(p)) return null;",
    ),
    (
        "farm last picking reaches a planting with harvest days of its own",
        EN,
        "if (!md || ownHarvest(p) || rule.pattern === 'once') return null;",
        "if (!md || rule.pattern === 'once') return null;",
    ),
    (
        "farm last picking reaches a variety with harvest days of its own",
        EN,
        "if (v && v.cropId === p.cropId && ownHarvest(v)) return null;",
        "if (false) return null;",
    ),
    (
        "farm last picking empties a winter crop first picked after it",
        EN,
        "if (!own && day && validDate(first) && dayDiff(day, first) < 0) {",
        "if (false) {",
    ),
    (
        "farm last picking skips a crop first picked on the farm's day itself",
        EN,
        "if (!own && day && validDate(first) && dayDiff(day, first) < 0) {",
        "if (!own && day && validDate(first) && dayDiff(day, first) <= 0) {",
    ),
    (
        "a crop's own last picking before first harvest is ignored like the farm's",
        EN,
        "if (!own && day && validDate(first) && dayDiff(day, first) < 0) {",
        "if (day && validDate(first) && dayDiff(day, first) < 0) {",
    ),
    (
        "seasonEndOf does not report farm as its own reason",
        EN,
        "if (farm) ends.push([farm, 'farm']);",
        "if (farm) ends.push([farm, 'year']);",
    ),
    (
        "seasonEndOf ignores farm last picking",
        EN,
        "if (farm) ends.push([farm, 'farm']);",
        "if (false) ends.push([farm, 'farm']);",
    ),
    (
        "seasonEndOf reports farm for a crop cleared in one cut",
        EN,
        "const farm = sellRule(cropId).pattern === 'once' ? null : monthDayDate(year, farmLastPicking(env));",
        "const farm = monthDayDate(year, farmLastPicking(env));",
    ),
    (
        "seasonEndOf reports year instead of farm when farm day is Dec 31",
        EN,
        "ends.push([new Date(year, 11, 31), 'year']);\n      ends.sort((a, b) => a[0] - b[0]);",
        "ends.unshift([new Date(year, 11, 31), 'year']);\n      ends.sort((a, b) => a[0] - b[0]);",
    ),
    (
        "settings.lastPicking is joined key by key instead of whole",
        MG,
        "'settings.weeklyOverplanting', 'settings.lastPicking', ",
        "'settings.weeklyOverplanting', ",
    ),
    (
        "PlanIO.carry drops settings.lastPicking when opening an older backup",
        PL,
        "if (carriedLP) {",
        "if (false && carriedLP) {",
    ),
    (
        "PlanIO.carry skips settings.lastPicking when local plan has no Crop data",
        PL,
        "if (!nextHasAssumptions && !(next.settings && next.settings.lastPicking !== undefined)) {",
        "if ((figures(prev.assumptions) || marks(prev.assumptions)) && !nextHasAssumptions && !(next.settings && next.settings.lastPicking !== undefined)) {",
    ),
    (
        "PlanIO.carry overwrites an incoming backup's own settings.lastPicking",
        PL,
        "if (!nextHasAssumptions && !(next.settings && next.settings.lastPicking !== undefined)) {",
        "if (!nextHasAssumptions) {",
    ),
    (
        "PlanIO.carry overwrites settings.lastPicking onto a backup that already has Crop data",
        PL,
        "if (!nextHasAssumptions && !(next.settings && next.settings.lastPicking !== undefined)) {",
        "if (!(next.settings && next.settings.lastPicking !== undefined)) {",
    ),
    (
        "PlanIO.carry drops other settings fields or houseKeeps when carrying lastPicking",
        PL,
        "plan.settings = { ...(plan.settings || {}), lastPicking: carriedLP.setting };",
        "plan.settings = { lastPicking: carriedLP.setting };",
    ),
    (
        "PlanIO.carry omits the carry note for settings.lastPicking",
        PL,
        "notes.push(carriedLP.note);",
        "void carriedLP.note;",
    ),
    (
        "PlanIO.carry carries an empty lastPicking stub with no dates",
        PL,
        "if (!shown.length) {\n      return null;\n    }",
        "if (false) {\n      return null;\n    }",
    ),
    (
        "PlanIO.carry carries an unknown schema version of lastPicking",
        PL,
        "if (!lp || typeof lp !== 'object' || Array.isArray(lp) || lp.v !== 1) {",
        "if (!lp || typeof lp !== 'object' || Array.isArray(lp)) {",
    ),
]

PAGE = [
    (
        "App does not expose setLastPicking",
        AP,
        "lastPicking: assumeMod.lastPicking, setLastPicking: assumeMod.setLastPicking, ",
        "lastPicking: assumeMod.lastPicking, ",
    ),
    (
        "setLastPicking accepts an invalid month-day",
        AA,
        "if (value !== null && !validMonthDay(value)) {\n        return refuse('Enter a month and day (MM-DD), or leave it blank.');\n      }",
        "if (false) {\n        return refuse('Enter a month and day (MM-DD), or leave it blank.');\n      }",
    ),
    (
        "setLastPicking overwrites a future schema version",
        AA,
        "if (setting != null && (typeof setting !== 'object' || Array.isArray(setting) || setting.v !== 1)) {",
        "if (false) {",
    ),
    (
        "setLastPicking skips the pre-opt-in snapshot",
        AA,
        "if (!setting && !isSample()) {\n        const kept = await save.snapshot('Before setting last picking', { plan, quiet: true });",
        "if (false) {\n        const kept = await save.snapshot('Before setting last picking', { plan, quiet: true });",
    ),
    (
        "setLastPicking requires a snapshot on the temporary sample",
        AA,
        "if (!setting && !isSample()) {\n        const kept = await save.snapshot('Before setting last picking', { plan, quiet: true });",
        "if (!setting) {\n        const kept = await save.snapshot('Before setting last picking', { plan, quiet: true });",
    ),
    (
        "setLastPicking ignores a concurrent edit during its snapshot",
        AA,
        "if (state.plan !== plan) {\n          return refuse('The plan changed while its snapshot was being kept. Enter the last picking day again.');\n        }",
        "if (false) {\n          return refuse('The plan changed while its snapshot was being kept. Enter the last picking day again.');\n        }",
    ),
    (
        "setLastPicking drops other places when editing one place",
        AA,
        "const cur = key === env ? value : (setting && validMonthDay(setting[key]) ? setting[key] : null);",
        "const cur = key === env ? value : null;",
    ),
    (
        "clearing the last place leaves an empty lastPicking stub",
        AA,
        "if (Object.keys(next).length > 1) {\n        after.lastPicking = next;\n      } else {\n        delete after.lastPicking;\n      }",
        "after.lastPicking = next;",
    ),
]

if mode == "list":
    print(json.dumps({"node": len(NODE), "page": len(PAGE)}))
    sys.exit(0)

faults = PAGE if mode == "page" else NODE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")) : int(os.environ.get("TO", "999"))]

copy = scratch / f"mutant-last-picking-{mode}"
caught, missed, broken = [], [], []
already = None

for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    ignore = shutil.ignore_patterns("dev") if mode == "page" else shutil.ignore_patterns("thumbs.json", "farm-map.jpg", "dev")
    shutil.copytree(app, copy, ignore=ignore)
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new:
            broken.append(name)
            print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True)
            continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    try:
        if mode == "page":
            cmd = [sys.executable, "-I", str(tests / "last_picking_check.py"), str(copy), str(old)]
        else:
            old_js = os.environ.get("OLD")
            cmd = ["node", str(tests / "last_picking_test.cjs"), str(copy), str(plan)] + ([old_js] if old_js else [])
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=180).stdout
    except subprocess.TimeoutExpired:
        out = "timed out"
    try:
        d = json.loads(out[out.rfind('{"passed"') :])
        names = [str(x) for x in d["failed"]]
        ran = True
    except Exception:
        names = []
        ran = False
        print("   no result: " + out[-300:].replace("\n", " "), flush=True)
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
    print(
        ("caught " if names else "MISSED ")
        + name
        + " :: "
        + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"),
        flush=True,
    )

print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
