"""Deliberate faults for a run of successions (E4, stage 1). Each is put into a copy of the app folder, and a line that passed with
no fault in it must fail: of run_test.cjs (node: the solver, LRFSuccession.planRun, about 20 seconds a fault), of
succession_test.cjs (b2b: Back to back's laying rule, about 35 seconds a fault) or of run_check.py (page: the steps LRFApp.addRun
and LRFApp.removeRun, half a minute a fault). The faults of the joins are in mutate_merge.py, those of the plan's shape in
mutate_shape.py.
A solver fault is put to its own test first and to the other only where the first names no line, so a fault either test would
catch is still caught and one test's time is spent on most. The two used to run for every fault: with Back to back's faults that
was 50 faults at close to a minute each in one job, which the Faults job's 30 minutes could not hold (#157). Back to back's are a
mode of their own for the same reason: a mode that is not "node" is cut into pieces by the workflow.
usage: python3 -I mutate_runs.py <app-dir> <scratch-dir> <tests-dir> <plan.json> [node | b2b | page | list] [words…]     env FROM=, TO= to run a part"""
import json, os, shutil, signal, subprocess, sys, time
app, scratch, tests, plan = sys.argv[1:5]
rest = sys.argv[5:]; mode = rest.pop(0) if rest and rest[0] in ('node', 'b2b', 'page', 'list') else 'node'
only = rest
node_test = os.path.join(tests, 'run_test.cjs')
b2b_test = os.path.join(tests, 'succession_test.cjs')   # Back to back's laying rule (#148), with the scripts of the build before (OLD) where given
page_check = os.path.join(tests, 'run_check.py')
def alone(cmd, timeout, env=None, cwd=None):
    """Runs one check in a process group of its own. When it is done or out of time, that group is stopped, and so is whatever it
    started and left behind (known by a mark put in its environment): its own browsers and services, and nobody else's."""
    mark = "LRF_FAULT_RUN=%d.%d" % (os.getpid(), time.time_ns())
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=cwd, env={**(env or os.environ), **dict([mark.split("=")])}, start_new_session=True)
    try: out, err = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGTERM)
        try: out, err = p.communicate(timeout=10)
        except subprocess.TimeoutExpired: os.killpg(p.pid, signal.SIGKILL); out, err = p.communicate()
        out += "\ntimed out"
    try: os.killpg(p.pid, signal.SIGKILL)
    except OSError: pass
    for pid in [x for x in (os.listdir("/proc") if os.path.isdir("/proc") else []) if x.isdigit()]:
        try:
            if mark.encode() in open("/proc/%s/environ" % pid, "rb").read().split(b"\0"): os.kill(int(pid), signal.SIGKILL)
        except OSError: pass
    return out, err
N, B, P = 'node', 'b2b', 'page'
SU, AP = 'js/succession.js', 'js/app.js'
FAULTS = [
 # ── the solver (run_test.cjs) ──
 (N, 'a sowing may take part of a bed', SU, "if (!(res.r.tw || res.r.physicalLength >= (o.size ?? res.r.cap) - EPS)) return", "if (false) return"),
 (N, 'a tower sowing keeps a partial site count', SU, "if (o.kind === 'tower' && res.r && res.r.plants !== eng.capOf(bed))", "if (false)"),
 (N, 'a container sowing does not follow its block', SU, "const size = source && (kind === 'bench' || kind === 'containers')", "const size = source && kind === 'bench'"),
 (N, 'a bench accepts a weekly amount', SU, "kind !== 'bench' || !o0.sourceId || o0.by === 'amount'", "kind !== 'bench' || !o0.sourceId"),
 (N, 'a frost date stops a sowing', SU, "    const trouble = seasonTrouble(probe, res.p, res.r);\n", "    const trouble = seasonTrouble(probe, res.p, res.r) || frostNote(probe, res.p, res.r);\n"),
 (N, 'a run holds back a sowing the frost leaves nothing to pick', SU, "if (!(res.r.harvestDays > 0) && !res.r.frostCut) return { why: 'Nothing would be ready before the season ends' };", "if (!(res.r.harvestDays > 0)) return { why: 'Nothing would be ready before the season ends' };"),
 (N, 'a run counts every sowing as crossing a frost date', SU, ("frost: list.filter(x => x.frost).length },", 1, 2), "frost: list.length },"),
 (N, 'a sowing the frost touches is not marked', SU, "frost: frostNote(probe, p, r) || null, through: probe.occupancyThrough(p, r) });", "frost: null, through: probe.occupancyThrough(p, r) });"),
 (N, 'field dates and closed houses no longer stop a sowing', SU, "    const trouble = seasonTrouble(probe, res.p, res.r);\n", "    const trouble = null;\n"),
 (N, 'two sowings may take the same ground', SU, "      work = { ...work, plantings: [...work.plantings, p] };\n      probe = E.create(work, eng.lib, PROBE);", "      work = { ...work, plantings: [...work.plantings, p] };"),
 (N, 'the solver writes into the plan it is given', SU, "      work = { ...work, plantings: [...work.plantings, p] };\n      probe = E.create(work, eng.lib, PROBE);", "      work.plantings.push(p); work = { ...work };\n      probe = E.create(work, eng.lib, PROBE);"),
 (N, 'picking dates are not dated back', SU, "const date = E.addDays(target, -E.dayDiff(first.r.first, first.r.field));", "const date = target;"),
 (N, 'a trial planting does not carry its spacing', SU, "{ ...got.p, run: { id: o.record.id, n, gap } }", "{ ...got.p, run: { id: o.record.id, n } }"),
 (N, 'what has no bed is not told the gardens that have room', SU, "...(say ? { room: roomElse(probe, o, target) } : {})", "...(say ? { room: [] } : {})"),
 (N, 'the beds named are not taken in their order', SU, "if (bedIds.length) bedIds.map(id => eng.bedOf(id)).forEach(take);", "if (bedIds.length) bedIds.slice().reverse().map(id => eng.bedOf(id)).forEach(take);"),
 (N, 'a bed left out is counted as room in its own garden', SU, "      if (own.has(g.garden.id)) continue;\n", ""),
 (N, 'a garden named for when room runs out opens a bed left out of it', SU, " && !named.has(b.gardenId)) { seen.add(b.id); list.push({ bed: b, then: true }); }", ") { seen.add(b.id); list.push({ bed: b, then: true }); }"),
 (N, 'the gardens for when room runs out come first', SU, "list.push({ bed: b, then: true }); }", "list.unshift({ bed: b, then: true }); }"),
 (N, 'the overshoot is not said', SU, "last && last.lastPick > z ?", "last && last.lastPick > E.addDays(z, 400) ?"),
 (N, 'the overshoot is said for planting dates by beds too', SU, "const asksPicking = o.datesFor === 'picking' || o.by === 'amount';", "const asksPicking = true;"),
 (N, 'an amount is met with less than it on average', SU, "enough: run >= need - EPS }", "enough: run >= need * 0.75 }"),
 (N, 'the spacing found is not the widest that gives enough', SU, "if (at(mid).enough) good = mid; else bad = mid;", "bad = mid;"),
 (N, 'what the plan already gives is taken off the amount', SU, "need: wanted, short", "need: wanted == null ? null : Math.max(0, wanted - have), short"),
 (N, 'a week is judged short on what the plan gives with the run', SU, "short: wanted != null && run < wanted * (1 - NEAR) };", "short: wanted != null && have + run < wanted * (1 - NEAR) };"),
 (N, 'the margin is not added', SU, "wanted: want == null ? null : weeklyTarget(want, margin)", "wanted: want == null ? null : want"),
 (N, 'a yield nobody has checked plans an amount', SU, "      if (rests.open) return { unchecked: true, error: openWhy(o.crop) };\n", ""),
 (N, 'the short weeks are not named', SU, "short: weeks.weeks.filter(w => w.short)", "short: []"),
 (N, 'a run may make sizes of a sowing', SU, "if (!RUN_REACH.includes(reach)) return", "if (reach === 'none') return"),
 (N, 'a copy of a planting of a run stays in the run', 'js/rails.js', "delete next.run; delete next.startedFrom;", "delete next.startedFrom;"),
 (N, 'layRun ghost ignores commercial spaces when first bed is out of season', SU, "        for (const s of ghostSpaces) {\n          const g = sowIn(bare, o, s.bed, target);\n          if (g.p) {\n            ghosts.push(g.p);\n            break;\n          }\n        }", "        const g = sowIn(bare, o, o.spaces[0].bed, target);\n        if (g.p) ghosts.push(g.p);"),
 (N, 'layRun ghost picks personal first bed over commercial space', SU, "        const ghostSpaces = [\n          ...o.spaces.filter(s => !F.useOfBed(eng, s.bed).personal),\n          ...o.spaces.filter(s => F.useOfBed(eng, s.bed).personal),\n        ];", "        const ghostSpaces = o.spaces;"),
 # ── Back to back (#148): the laying rule, held by succession_test.cjs ──
 (B, 'back to back plants a bed again a week after it clears', SU, "return through === Infinity ? null : E.addDays(through, 1);", "return through === Infinity ? null : E.addDays(through, 8);"),
 (B, 'back to back spreads the first plantings rounded down', SU, "Math.max(1, Math.ceil(hold.days / o.beds))", "Math.max(1, Math.floor(hold.days / o.beds))"),
 (B, 'back to back keeps the spacing it worked out in the record', SU, "return { run: { ...o.record, placedSlots: list.length }, every, even: !o.every,", "return { run: { ...o.record, placedSlots: list.length, every }, every, even: !o.every,"),
 (B, 'back to back does not keep the last number it laid in the record', SU, "return { run: { ...o.record, placedSlots: list.length }, every, even: !o.every,", "return { run: { ...o.record }, every, even: !o.every,"),
 (B, 'back to back keeps the plantings of its first bed alone as the last number', SU, "run: { ...o.record, placedSlots: list.length }, every,", "run: { ...o.record, placedSlots: laid.lanes[0].sowings.length }, every,"),
 (B, 'back to back first plantings are off the spacing', SU, "const target = E.addDays(o.from, k * gap);\n      if (target > end) break;", "const target = E.addDays(o.from, k * (gap + 1));\n      if (target > end) break;"),
 (B, 'a bed held by another crop stops instead of waiting', SU, "        date = E.addDays(h.through, 1);\n", "        stop = { why: says }; break;\n"),
 (B, 'a bed that waits does not say how long', SU, "waited && { days: E.dayDiff(date, q.next),", "waited && { days: 0,"),
 (B, 'a bed that stops does not name what stops it', SU, "says = `Stops for ${what}, ${day(h.from)}`;", "says = 'Stops';"),
 (B, 'back to back plants past the last date', SU, "        if (date > end) {", "        if (date > E.addDays(end, 30)) {"),
 (B, 'back to back numbers its plantings bed by bed', SU, "placed.sort((x, y) => x.r.field - y.r.field || index.get(x.bed.id) - index.get(y.bed.id));", "placed.sort((x, y) => index.get(x.bed.id) - index.get(y.bed.id) || x.r.field - y.r.field);"),
 (B, 'a bed is planted again on ground another crop holds', SU, "const t = sowIn(probe, asPlanting, bed, date);", "const t = sowIn(E.create({ ...probe.plan, plantings: probe.plan.plantings.filter(p => p.bedId !== bed.id) }, eng.lib, PROBE), asPlanting, bed, date);"),
 (B, 'a bed the season ends is said to end for the season though its next planting would be picked past the last day', SU, "stop = o.datesFor === 'picking' && pick && pick > end ?", "stop = false ?"),
 (B, 'back to back may be planned to an amount', SU, "    if (refill && by !== 'beds') return", "    if (false) return"),
 (B, 'a later last day is offered even when frost leaves nothing to pick', SU, "if (started.ranOut) started.nextHarvest = nextFirstHarvest(eng, o, laid);", "if (started.ranOut) started.nextHarvest = 'harvest';"),
 (B, 'fewer beds than asked is said for each', SU, "const unplaced = short ? [{", "const unplaced = short ? [{}, {"),
 (B, 'back to back reads the days a bed is held off a planting not dated back from its picking day', SU, "planRefill(eng, o, base, a, z, ref, rests, unit)", "planRefill(eng, o, base, a, z, lead, rests, unit)"),
 (B, 'back to back replants where the frost leaves nothing to pick', SU, "          if (!(t.r.harvestDays > 0)) { stop = { why: `Stops: frost", "          if (false) { stop = { why: `Stops: frost"),
 (B, 'back to back offers another garden where the dates ran out', SU, "room: laid.passed ? roomElse(laid.probe, o, o.from) : [] }", "room: roomElse(laid.probe, o, o.from) }"),
 (B, 'back to back counts a date no bed took as one that did', SU, "      if (!lastTook) passed++;\n", ""),
 (B, 'back to back, dates for planting: the weeks stop at the first picking of the last date', SU, "\n    if (o.datesFor === 'planting') for (const x of laid.sowings)", "\n    if (false) for (const x of laid.sowings)"),
 (B, 'a run by days apart writes the beds into its record', SU, "reach: refill ? 'refill' : 'spacing', ...(refill ? { beds } : {}),", "reach: refill ? 'refill' : 'spacing', beds,"),
 (B, 'back to back counts every planting as crossing a frost date', SU, ("frost: list.filter(x => x.frost).length },", 2, 2), "frost: list.length },"),
 (B, 'a planting laid back to back does not carry its spacing', SU, "{ ...x.p, run: { id: o.record.id, n, gap } }", "{ ...x.p, run: { id: o.record.id, n } }"),
 (B, 'the chart of days apart on planting days stops at the first picking of the last day (#148, build 2)', SU, "weeks = runWeeks(eng, o, base, laid.work, unit, wa, wz);", "weeks = runWeeks(eng, o, base, laid.work, unit, a, z);"),
 (B, 'openings: unheated tunnel open date is overridden by unheatedStart', SU, "      const unheatedFloor = g.type === 'greenhouse' || (options.unheatedFrom === undefined && win.open) ? null : cold;", "      const unheatedFloor = g.type === 'greenhouse' ? null : cold;"),
 (B, 'openings: later partial-bed planting hides free remainder of the bed', SU, "              emit(rect, E.addDays(d, -1), hit[0]);\n              nextSpans.push(...subtract(rect, hit));", "              emit(rect, E.addDays(d, -1), hit[0]);"),
 (B, 'tryCrop: partial-bed length rounds up into neighbouring planting', SU, "      p.ft = Math.floor(ft * 100 + 1e-6) / 100;", "      p.ft = Math.round(ft * 100) / 100;"),
 # ── the steps (run_check.py) ──
 (P, 'adding a run leaves its record out', AP, "[...ps.map(p => ({ before: null, after: p })), runsOp([...runs(), result.run])]", "ps.map(p => ({ before: null, after: p }))"),
 (P, 'adding a run is not held to the guard rails', AP, "runsOp([...runs(), result.run])]);\n  }", "runsOp([...runs(), result.run])], { unchecked: true });\n  }"),
 (P, 'the same run can be added twice', AP, "    if (runs().some(r => r.id === result.run.id)) return refuse('That succession is already in the plan.');\n    const ps = result.sowings.map(s => s.p);\n    if (ps.some(p => !p || !p.run || p.run.id !== result.run.id || state.engine.planting(p.id))) return", "    const ps = result.sowings.map(s => s.p);\n    if (false) return"),
 (P, 'a run taken out leaves its mark on its plantings', AP, "const after = { ...before }; delete after.run; return { before, after };", "return { before, after: before };"),
 (P, 'a run taken out with its plantings leaves them', AP, "if (options.plantings) return { before, after: null };", "if (false) return { before, after: null };"),
 (P, 'a run taken out leaves its waiting planting marked (Codex on #103)', AP, "    if (held.length) ops.push(waitingOp(", "    if (false) ops.push(waitingOp("),
 (P, 'a run taken out leaves an empty list behind', AP, "after: after.length ? after : null });\n  /**\n   * Add a run", "after });\n  /**\n   * Add a run"),
 (N, 'an amount run over a multiple of 60 days is refused as over the limit', SU, "const most = Math.max(1, Math.ceil((span + 1) / LIMIT));", "const most = Math.max(1, Math.ceil(span / LIMIT));"),
 (N, 'an amount run over 59 or 119 days widens past 60 plantings', SU, "const most = Math.max(1, Math.ceil((span + 1) / LIMIT));", "const most = Math.max(1, Math.ceil((span + 2) / LIMIT));"),
 # #743: New Year full-week and partial-window succession targets
 (N, 'New Year picking window clamps supply to base year and drops January days', SU, "for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {", "for (let y = base.year; y <= base.year; y++) {"),
 (N, 'New Year picking window stops at Dec 31 instead of counting all 7 days', SU, "const to = sun > z ? z : sun;", "const to = sun > z ? z : (sun.getFullYear() > base.year ? new Date(base.year, 11, 31) : sun);"),
 (N, 'partial succession window keeps Monday start instead of exact from date', SU, "const from = mon < a ? a : mon;", "const from = mon;"),
 # #750: Optional shorter bed planting sizing
 (N, 'shorter planting rounds marketable units up instead of floor via sendShown', SU, "const addMarketable = F.sendShown(addRaw, unit);", "const addMarketable = Math.ceil(addRaw);"),
 (N, 'shorter planting double-counts existing supply in total target mode', SU, "const totalRaw = w.haveRaw + addRaw;", "const totalRaw = w.haveRaw * 2 + addRaw;"),
 (N, 'shorter planting ignores grower buffer margin', SU, "const bufferedWant = weeklyTarget(want, margin);", "const bufferedWant = want;"),
 (N, 'shorter planting allows non-soil spaces like towers and containers', SU, "if (!eng.isSoilBed(bed)) {", "if (false && !eng.isSoilBed(bed)) {"),
 (N, 'shorter planting hides row-split refusal when only some rows are free', SU, "if (hasRowSplitOn(eng, bed, plantDate, plantDate)) {", "if (false && hasRowSplitOn(eng, bed, plantDate, plantDate)) {"),
 (N, 'shorter planting omits seed stock shortage warning', SU, "if (stockInfo.state === 'short') {", "if (false && stockInfo.state === 'short') {"),
 # #766: unsown replacement timing guard, nursery lead time, occupancy push-out, partial-week overlap, and save-time recheck
 (N, '#766: sowIn skips minSow check and allows unsown past sowing', SU, "if (startDay && E.validDate(startDay) && E.d2s(startDay) < E.d2s(o.minSow)) {", "if (false && startDay && E.validDate(startDay) && E.d2s(startDay) < E.d2s(o.minSow)) {"),
 (N, '#766: sowIn checks field date instead of nursery sow date', SU, "const startDay = r0 ? (r0.sow || r0.field) : null;", "const startDay = r0 ? r0.field : null;"),
 (N, '#766: earliestFeasible skips bed-occupancy push-out via heldAt', SU, "        const h = heldAt(eng, asPlanting, bed, date);\n        if (h) {", "        const h = heldAt(eng, asPlanting, bed, date);\n        if (false && h) {"),
 (N, '#766: planRun skips partial-week layFrom shift for earliest feasible pick', SU, "        if (o.datesFor === 'picking' && earliest.firstPick > o.from && earliest.firstPick <= end) {", "        if (false && o.datesFor === 'picking' && earliest.firstPick > o.from && earliest.firstPick <= end) {"),
 (N, '#766: pastSowings misses unsown plantings dated before today', SU, "if (E.validDate(start) && E.d2s(start) < cutIso) out.push({ p, r, sow: start });", "if (false && E.validDate(start) && E.d2s(start) < cutIso) out.push({ p, r, sow: start });"),
 (P, '#766: addRun skips save-time pastSowings recheck', 'js/appplace.js', "if (!(options && options.allowPast === true)) {\n        const late = Ahead.pastSowings(state.engine, ps, todayText());", "if (false && !(options && options.allowPast === true)) {\n        const late = Ahead.pastSowings(state.engine, ps, todayText());"),
 (P, '#766: addPlantings skips save-time noPast recheck', 'js/appplace.js', "if (options && options.noPast === true) {\n        const late = Ahead.pastSowings(state.engine, items, todayText());", "if (false && options && options.noPast === true) {\n        const late = Ahead.pastSowings(state.engine, items, todayText());"),
]
if mode == 'list': print(json.dumps({k: len([f for f in FAULTS if f[0] == k]) for k in (N, B, P)})); sys.exit(0)
faults = [f for f in FAULTS if f[0] == mode and (not only or any(word in f[1] for word in only))]
faults = faults[int(os.environ.get('FROM', '0')):int(os.environ.get('TO', '999'))]
def unfaulted(names, ran):
    if not ran: print('with no fault in it the check gives no result: nothing can be shown to be caught', flush=True); return None
    if names: print('with no fault in it the check already fails, so these lines catch nothing: ' + '; '.join(names)[:700], flush=True)
    return set(names)
caught, missed, broken, already = [], [], [], None
for kind, name, rel, a, b in ([(mode, None, None, None, None)] if faults else []) + faults:
    work = os.path.join(scratch, 'mutant')
    shutil.rmtree(work, ignore_errors=True); shutil.copytree(app, work)
    if name is not None:
        p = os.path.join(work, rel); s = open(p, encoding='utf-8').read()
        a, nth, of = a if isinstance(a, tuple) else (a, 1, 1)   # a line that stands in two places is named with which one, of how many
        if s.count(a) != of: broken.append(name); print('BROKEN [' + kind + '] ' + name + ': the text to change is there %d times' % s.count(a), flush=True); continue
        at = -1
        for _ in range(nth): at = s.index(a, at + 1)
        open(p, 'w', encoding='utf-8').write(s[:at] + b + s[at + len(a):])
    if kind in (N, B):
        tail = {'failed': []}
        suites = [['node', node_test, work, plan], ['node', b2b_test, work, plan] + ([os.environ['OLD']] if os.environ.get('OLD') else [])]
        for cmd in (suites if kind == N else suites[::-1]):   # its own test first
            run = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
            try: tail['failed'] += json.loads(run.stdout.strip().split('\n')[-1]).get('failed') or []
            except Exception: tail['crash'] = (run.stderr or run.stdout)[-300:]
            # with a fault in it, a line that passed before and fails now is the catch: the other test is not needed. With no fault
            # in it both run, since what already fails in either catches nothing
            if name is not None and already is not None and any(str(f.get('name') if isinstance(f, dict) else f) not in already and not str(f.get('name') if isinstance(f, dict) else f).startswith('(the test stopped') for f in tail['failed']): break
    else:
        out, err = alone([sys.executable, '-I', page_check, work, os.path.join(scratch, 'mutant-shots')], 600)
        try: tail = json.loads(out.strip().split('\n')[-1])
        except Exception: tail = {'failed': [], 'crash': (err or out)[-300:]}
    named = [str(n.get('name')) if isinstance(n, dict) else str(n) for n in tail.get('failed') or []]; named = [n for n in named if not n.startswith('(the test stopped')]   # a check that only stops has named no line
    if name is None: already = unfaulted(named, 'crash' not in tail); continue
    fails = len(named); named = [n for n in named if already is not None and n not in already]
    (caught if named else missed).append(name)
    print(('caught ' if named else 'MISSED ') + '[' + kind + '] ' + name + ': ' + ('; '.join(map(str, named[:2]))[:220] if named else '(only what fails with no fault in it too)' if fails else '(no line of the check failed)' if 'crash' not in tail else '(the check stopped and named no line) <<' + tail['crash'].replace(chr(10), ' ')[-260:]), flush=True)
print(json.dumps({'mode': mode, 'faults': len(faults), 'caught': len(caught), 'missed': missed, 'broken': broken}))
