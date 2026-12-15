"""Deliberate faults for L1 (#367: first sensible planting date on new-plan drops and early/late date warnings across screens):
each is put into a copy of the app folder, and a line of first_planting_test.cjs (node) or first_planting_check.py (page) that
passed with no fault in it must fail.
usage: python3 -I mutate_first_planting.py <app-dir> <scratch-dir> <tests-dir> <plan.json> [node | page | list] [words…]
"""
import json, os, shutil, signal, subprocess, sys, time
from pathlib import Path

app, scratch, tests, plan = sys.argv[1:5]
rest = sys.argv[5:]
mode = rest.pop(0) if rest and rest[0] in ("node", "page", "list") else "node"
only = [w.lower() for w in rest]
NODE_TEST = os.path.join(tests, "first_planting_test.cjs")
PAGE_CHECK = os.path.join(tests, "first_planting_check.py")
OLD = os.environ.get("OLD") or ""


def alone(cmd, timeout, env=None, cwd=None):
    mark = "LRF_FAULT_RUN=%d.%d" % (os.getpid(), time.time_ns())
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=cwd, env={**(env or os.environ), **dict([mark.split("=")])}, start_new_session=True)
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


N, P = "node", "page"
EN, AP, CD, PN, TL, SV = "js/engine.js", "js/appplace.js", "js/card.js", "js/panels.js", "js/timeline.js", "js/sowview.js"
FAULTS = [
    # ── node (engine.firstSoundDate and engine.dateWarnings) ──
    (N, "firstSoundDate returns the unadjusted drop date", EN,
     "    function firstSoundDate(c, b, date, options = {}) {\n      if (!c || !b || !validDate(date)) return null;\n",
     "    function firstSoundDate(c, b, date, options = {}) {\n      if (!c || !b || !validDate(date)) return null;\n      return date;\n"),
    (N, "firstSoundDate ignores firstFieldDate", EN,
     "      const first = firstFieldDate(c, b, year, options, true);\n      if (validDate(first)) floors.push(first);\n", ""),
    (N, "firstSoundDate ignores outdoor field window for fieldSeason none crops", EN,
     "      if (!isRack(b) && !c.micro && !sheltered) {\n        const win = fieldPlantingWindow(b, year);\n        if (validDate(win.from)) floors.push(win.from);\n      }\n", ""),
    (N, "firstSoundDate shifts sheltered containers onto outdoor window", EN,
     "      const sheltered = shelterValid(b) && (isTower(b) || isCt(b));\n",
     "      const sheltered = false;\n"),
    (N, "firstSoundDate drops the frost-tender date term", EN,
     "      const first = firstFieldDate(c, b, year, options, true);\n",
     "      const first = firstFieldDate(c, b, year, options, false);\n"),
    (N, "dateWarnings returns empty list", EN,
     "      const all = warnings(p, r);\n",
     "      return [];\n      const all = warnings(p, r);\n"),
    (N, "dateWarnings keeps duplicate field warning when earliness is frost-only", EN,
     "        if (w.k === 'field' && frostOnly && w.t === frostOnly) return false;\n", ""),
    (N, "dateWarnings drops closed-garden warnings", EN,
     "        if (w.k !== 'field' && w.k !== 'frost' && w.k !== 'closed') return false;\n",
     "        if (w.k !== 'field' && w.k !== 'frost') return false;\n"),
    (N, "dateWarnings drops outdoor start warning for fieldSeason none crops", EN,
     "      if (!out.some(w => w.k === 'field') && !p.established && !isRack(r.b) && !r.c.micro) {\n",
     "      if (false && !p.established) {\n"),

    # ── page (drop shift, split/replace on shifted day, warnings across screens) ──
    (P, "map library drop stays on Jan 1 without advancing to firstSoundDate", AP,
     "    function dropTarget(eng, payload, target) {\n",
     "    function dropTarget(eng, payload, target) {\n      return { target, shiftedFrom: null };\n"),
    (P, "sharing checks held ground on unshifted map date instead of drop target", AP,
     "        const sh = sharing(eng, payload, at);\n",
     "        const sh = sharing(eng, payload, target);\n"),
    (P, "calendar preview hides field and frost warnings", CD,
     "    return { by, a, b, freeA: free(p, a), freeB: free(q, b), clash, rest: blockers.find(o => o.rest), warns: e.dateWarnings(q, b) };\n",
     "    return { by, a, b, freeA: free(p, a), freeB: free(q, b), clash, rest: blockers.find(o => o.rest), warns: [] };\n"),
    (P, "planting card hides season and frost warnings", CD,
     "      P.seasonNotes(e, p, r, 'card-warn'),\n", ""),
    (P, "expanded bed-season row hides season and frost warnings", CD,
     "      root.LRFPanels.seasonNotes(e, p, r, 'card-warn'),\n", ""),
    (P, "Timeline hover card hides season and frost warnings", CD,
     "      ...e.dateWarnings(p, r).map(w => h('p.card-cal-warn', { dataset: { hook: 'card-hint-warn', kind: w.k } }, UI.plainDays(w.t))),\n", ""),
    (P, "classic planting inspector hides season and frost warnings", PN,
     "        yieldLine(eng, p, r),\n        seasonNotes(eng, p, r, 'insp-warn')),\n",
     "        yieldLine(eng, p, r)),\n"),
    (P, "classic bed panel planting row hides warning", PN,
     "        warns.length ? h('small.p-warn', { dataset: { hook: 'bed-planting-warn' } }, UI.plainDays(warns[0].t)) : null));\n",
     "        null));\n"),
    (P, "Timeline bar drops warn attribute and title text", TL,
     "    const warns = tray ? [] : eng.dateWarnings(p, r);\n",
     "    const warns = [];\n"),
    (P, "Tasks omits season and frost planting flag", SV,
     "    const sf = !baseFlag && open ? seasonFlag(t) : null;\n",
     "    const sf = null;\n"),
]

if mode == "list":
    print(json.dumps({k: len([f for f in FAULTS if f[0] == k]) for k in (N, P)}))
    sys.exit(0)
faults = [f for f in FAULTS if f[0] == mode and (not only or any(w in f[1].lower() for w in only))]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]


def unfaulted(names, ran):
    if not ran:
        print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
        return None
    if names:
        print("with no fault in it the check already fails: " + "; ".join(names)[:700], flush=True)
    return set(names)


caught, missed, broken = [], [], []
already = set()
for kind, name, rel, a, b in ([(mode, None, None, None, None)] if faults else []) + faults:
    work = os.path.join(scratch, "mutant-fp")
    shutil.rmtree(work, ignore_errors=True)
    shutil.copytree(app, work, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        p = os.path.join(work, rel)
        s = open(p, encoding="utf-8").read()
        if s.count(a) != 1 or a == b:
            broken.append(name)
            print("BROKEN [%s] %s: text occurs %d times" % (kind, name, s.count(a)), flush=True)
            continue
        open(p, "w", encoding="utf-8").write(s.replace(a, b))
    if kind == N:
        cmd = ["node", NODE_TEST, work, plan] + ([OLD] if OLD else [])
        run = subprocess.run(cmd, capture_output=True, text=True)
        try:
            tail = json.loads(run.stdout.strip().split("\n")[-1])
        except Exception:
            tail = {"failed": [], "crash": (run.stderr or run.stdout)[-300:]}
    else:
        out, err = alone([sys.executable, "-I", PAGE_CHECK, work, os.path.join(scratch, "mutant-fp-shots")], 600, env={**os.environ, "STOP_AT_FAIL": "1"})
        try:
            tail = json.loads(out[out.rfind('{"passed"'):])
        except Exception:
            tail = {"failed": [], "crash": (err or out)[-300:]}
    named = [str(n.get("name")) if isinstance(n, dict) else str(n) for n in (tail.get("failed") or [])]
    named = [n for n in named if "ran to its end" not in n]
    if name is None:
        already = unfaulted(named, "crash" not in tail)
        continue
    fails = len(named)
    named = [n for n in named if already is not None and n not in already]
    (caught if named else missed).append(name)
    print(("caught " if named else "MISSED ") + "[" + kind + "] " + name + ": " + ("; ".join(named[:2])[:220] if named else "(only baseline fail)" if fails else tail.get("crash", "(no failure)")[:200]), flush=True)

print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
