"""Deliberate faults for step 5a: each is put into a copy of the app, and a named check must fail.
usage: python3 -I mutate5a.py <app> <scratch> <tests-dir> <plan.json> [node | page | list] [words…]     env FROM=, TO= to run a part
node: every fault against step5a_test.cjs (a minute or two; give OLD=<dir of the previous js> so a fault that moves a date by itself is caught). page: faults against step5a_check.py (several minutes each). list: how many faults there are of each kind, and nothing else.
"""
import json, os, shutil, signal, subprocess, sys, time
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
def alone(cmd, timeout, env=None, cwd=None):
    """Runs one check in a process group of its own. When it is done or out of time, that group is stopped, and so is whatever it
    started and left behind (known by a mark put in its environment): its own browsers and services, and nobody else's."""
    mark = "LRF_FAULT_RUN=%d.%d" % (os.getpid(), time.time_ns())
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=cwd, env={**(env or os.environ), **dict([mark.split("=")])}, start_new_session=True)
    try: out, err = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGTERM)   # the browser's driver closes its browsers when it is asked to stop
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
NODE = [
 ("early work pulls the planting too", "js/week.js", "if (!(days > 0)) return null;", "if (!days) return null;"),
 ("a push may leave the plan's year", "js/week.js", "return to.slice(0, 4) === String(p.date).slice(0, 4) ? { days, from: p.date, to } : { days, from: p.date, to: null };", "return { days, from: p.date, to };"),
 ("potting up pushes", "js/week.js", "const PUSHES = ['sow', 'harden'];", "const PUSHES = ['sow', 'potup', 'harden'];"),
 ("hardening off does not push", "js/week.js", "const PUSHES = ['sow', 'harden'];", "const PUSHES = ['sow'];"),
 ("follow: false is ignored", "js/week.js", "const push = input && input.follow === false ? null : SL.realDay(date)", "const push = SL.realDay(date)"),
 ("taking back does not put the planting back", "js/week.js", "    if (back) {\n      const planting = { ...result.planting, date: back.from };", "    if (false) {\n      const planting = { ...result.planting, date: back.from };"),
 ("taking back moves a planting he has moved since", "js/week.js", "return stack.length && stack[stack.length - 1].follow.to === (p && p.date) ? stack : [];", "return stack;"),
 ("lateness forgets the push", "js/week.js", "st.late = dayDiff(s2d(st.done), st.planned) + shift;", "st.late = dayDiff(s2d(st.done), st.planned);"),
 ("a late sowing pushes past work already recorded", "js/week.js", "if (!PUSHES.includes(kind) || AFTER[kind].some(k => done(p, k))) return null;", "if (!PUSHES.includes(kind)) return null;"),
 ("the order of work is not checked", "js/week.js", "if (first && second && first > second) throw", "if (false) throw"),
 ("a day after today is recorded", "js/week.js", "if (date > ctx.today) throw new Error('Work that has not happened yet", "if (false) throw new Error('Work that has not happened yet"),
 ("a job is recorded twice", "js/week.js", "if (st.done) throw new Error(`This ${SL.DONE_WORD[kind]} is already recorded", "if (false) throw new Error(`This ${SL.DONE_WORD[kind]} is already recorded"),
 ("seed sown in the ground is listed as planting out", "js/week.js", "        if (seedInGround) continue;\n", ""),
 ("a planting line mixes gardens", "js/week.js", "const key = [section, vkey, iso, there ? r.g.id : ''].join('|');", "const key = [section, vkey, iso, ''].join('|');"),
 ("a line stands on the planned day though the work was done on another", "js/week.js", "iso = st.done || d2s(st.planned), there", "iso = d2s(st.planned), there"),
 ("a set sowing day survives the push", "js/week.js", "if (planting.sowOn) { follow.sowOn = planting.sowOn; delete planting.sowOn; }", "if (planting.sowOn) { follow.sowOn = planting.sowOn; }"),
 ("a set sowing day is not restored", "js/week.js", "if (back.sowOn) planting.sowOn = back.sowOn;", ""),
 ("a taken-back record still counts", "js/week.js", "return x.action === 'complete' ? x : null;", "if (x.action === 'complete') return x;"),
 ("nothing is ever passed over", "js/week.js", "st.passed = !st.done && AFTER[st.kind].some(k => done(p, k));", "st.passed = false;"),
 ("planting out a transplant goes to the seed library", "js/week.js", "if (st.seed) result = SL.recordSowing(engine, inventory, p, input, ctx);", "if (st.seed || kind === 'field') result = SL.recordSowing(engine, inventory, p, input, ctx);"),
 ("a sowing is dated without its seed", "js/week.js", "if (st.seed) result = SL.recordSowing(engine, inventory, p, input, ctx);", "if (false) result = SL.recordSowing(engine, inventory, p, input, ctx);"),
 ("a tray batch gets a planting-out job", "js/week.js", "if (r.rack) push('sow', r.planned);\n    else {", "if (r.rack) push('sow', r.planned);\n    {"),
 ("the push is not written in the history", "js/week.js", "history[last] = { ...history[last], follow };", ""),
 ("the engine ignores the day hardening off was done", "js/engine.js", "const actual = canHarden(r) && doneOf(r.planting, 'harden');", "const actual = null;"),
 ("the engine ignores the day potting up was done", "js/engine.js", "const planned = potUpPlanned(r), actual = planned ? doneOf(r.planting, 'potup') : null;", "const planned = potUpPlanned(r), actual = null;"),
 ("the planned day of hardening off is the recorded one", "js/engine.js", "      return days ? new Date(Math.max(r.sow, addDays(r.field, -days))) : null;\n    }\n    // Tower", "      const a = doneOf(r.planting, 'harden'); return a ? s2d(a) : days ? new Date(Math.max(r.sow, addDays(r.field, -days))) : null;\n    }\n    // Tower"),
 ("hardening off moved by itself", "js/engine.js", "return days ? new Date(Math.max(r.sow, addDays(r.field, -days))) : null;", "return days ? new Date(Math.max(r.sow, addDays(r.field, -days - 1))) : null;"),
 ("hardening off recorded leaves the seed counted as still to sow", "js/seedlib.js", "const SOWN_KINDS = ['sow', 'potup', 'harden', 'field', 'move', 'harvest', 'flip'];", "const SOWN_KINDS = ['sow', 'field', 'harvest', 'flip'];"),
 ("moving out is not a job", "js/week.js", "      push('move', engine.outPlanned(p, r));\n", ""),
 ("towers are hardened off", "js/engine.js", "r && r.sow && !r.tw && !r.established && r.field > r.sow", "r && r.sow && !r.established && r.field > r.sow"),
 ("a sowing put off leaves its planting where it was", "js/week.js", "const planting = withTask({ ...p, date: to }, 'delay', kind,", "const planting = withTask({ ...p }, 'delay', kind,"),
 ("put off a second time, the first day is forgotten", "js/week.js", "days = dayDiff(s2d(date), st.planned), first = st.delayedFrom || was;", "days = dayDiff(s2d(date), st.planned), first = was;"),
 ("potting up put off moves the planting", "js/week.js", "    if (!MOVES.includes(kind)) {\n      const own = d2s(st.own);", "    if (false) {\n      const own = d2s(st.own);"),
 ("hardening off put off moves nothing", "js/week.js", "const MOVES = ['sow', 'harden', 'field'];", "const MOVES = ['sow', 'field'];"),
 ("a day chosen for potting up stands though the plan moved under it", "js/week.js", "else if (put && !MOVES.includes(st.kind) && (put.own === own ||", "else if (put && !MOVES.includes(st.kind) && (true ||"),
 ("a skipped job that is recorded still says skipped", "js/week.js", "st.skipped = !st.done && !st.passed ? skipOf(p, st.kind) : null;", "st.skipped = skipOf(p, st.kind);"),
 ("recorded work can be put off", "js/week.js", "    if (st.done) throw new Error(`This ${SL.DONE_WORD[kind] || 'work'} is already recorded, on ${st.done}.`);\n    if (!isDay(date)) throw new Error('Choose a real calendar date.');\n    const was", "    if (!isDay(date)) throw new Error('Choose a real calendar date.');\n    const was"),
 ("a job can be put off out of the plan's year", "js/week.js", "if (!SL.staysIn(engine, p, to)) {", "if (false) {"),
 # #782: potting up is not put off past hardening or planting out, and they are not brought forward past it
 ("#782: the limit is a day too late", "js/week.js", "limit && date > limit.date && date", "limit && dayDiff(s2d(date), s2d(limit.date)) > 1 && date"),
 ("#782: a skipped hardening is still the limit", "js/week.js", "!x.done && !x.passed && !x.skipped);", "!x.done && !x.passed);"),
 ("#782: a potting up set past hardening leaves the list", "js/week.js", "        pot.passed = false;\n", ""),
 ("#782: hardening is brought forward past a potting up put off", "js/week.js", "if (!anyDay && days < 0) {", "if (false) {"),
 ("#782: a potting up put off cannot be recorded after the hardening", "js/week.js", "|| SL.unheld(a, b, p)) continue;", ") continue;"),
 ("#782: the join of two devices drops one of the two records", "js/merge.js", "if (seeds().unheld(first, second, m, t)) continue;", ""),
 ("#782: a later record is refused over two that stand out of order", "js/week.js", "(a !== dk && b !== dk) || ", ""),
 ("#782: a sowing is refused over two that stand out of order", "js/seedlib.js", "      if (a !== s.kind && b !== s.kind) continue;\n", ""),
 ("#782: a late hardening drops the potting up he put off, sowing unrecorded", "js/week.js", "|| (st.kind === 'potup' && !done(p, 'sow') && put.own === d2s(addDays(st.planned, -pushShift(stack, 'harden'))))", ""),
 ("#782: a potting up never put off is let past the hardening too", "js/seedlib.js", "return !!put && realDay(put.from) && realDay(put.to);", "return true;"),
 ("a put-off with half its days is read as one", "js/week.js", "return x && isDay(x.from) && isDay(x.to) ? x : null; };", "return x && isDay(x.from) ? x : null; };"),
 ("a note cleared is kept as an empty one", "js/week.js", "if (value == null || value === '') delete group[kind]; else group[kind] = value;", "if (value == null) delete group[kind]; else group[kind] = value;"),
 ("a skip with no real day is kept", "js/week.js", "    if (day != null && !isDay(day)) throw new Error('Choose a real calendar date.');\n    return withTask(p, 'skip', kind, day);", "    return withTask(p, 'skip', kind, day);"),
 ("a copy of a planting carries what was put off, skipped and noted", "js/rails.js", " delete next.standId; delete next.tasks; delete next.failed; delete next.run; delete next.startedFrom;", " delete next.standId; delete next.failed; delete next.run; delete next.startedFrom;"),
 ("a skipped job is still listed as open", "js/week.js", "const open = line.members.filter(m => !m.st.done && !m.st.passed && !m.st.skipped), dated", "const open = line.members.filter(m => !m.st.done && !m.st.passed), dated"),
 ("a late sowing push with a set sowing day forgets sowOn and flips lateness", "js/week.js", "else if (st.kind === 'sow' && !r.sowSet && sowOrigin) {", "else if (false) {"),
 ("a later hardening-off push erases the sowing's lateness", "js/week.js", "if (x.cleared || PUSHES.indexOf(x.kind) < at) continue;", "if (x.cleared || x.kind !== kind) continue;"),
 ("harden-off counts trays instead of pots for a potted-up crop", "js/week.js", "if (line.section === 'potup' || m.r.tw || m.r.c.prop !== 'potup') return false;", "return false;"),
 ("harden-off says pots even before a crop is potted up", "js/week.js", "return !!(pd && pd <= at);", "return true;"),
 ("potting up loses its source trays when harden-off switches to pots", "js/week.js", "if (line.section === 'potup' || m.r.tw || m.r.c.prop !== 'potup') return false;", "if (m.r.tw || m.r.c.prop !== 'potup') return false;"),
 ("plant-out loses pots for a potted-up crop when only harden-off is checked", "js/week.js", "if (line.section === 'potup' || m.r.tw || m.r.c.prop !== 'potup') return false;", "if (line.section !== 'harden' || m.r.tw || m.r.c.prop !== 'potup') return false;"),
 ("recording a sowing drops its planned baseline (#675)", "js/seedlib.js", "if (planned) entry.planned = planned;", "if (false) entry.planned = planned;"),
 ("changing nursery days still shifts already-sown plannedSow (#675)", "js/engine.js", "const plannedGh = sowRec ? sowRec.planned : (sowOwn || gh);", "const plannedGh = sowOwn || gh;"),
 ("recorded sowing baseline ignores active push shift (#675)", "js/engine.js", "return { planned: pushShift ? addDays(recPlanned, pushShift) : recPlanned, baseline: 'recorded' };", "return { planned: recPlanned, baseline: 'recorded' };"),
 ("older sowing record without baseline invents lateness (#675)", "js/week.js", "else if (st.kind === 'sow' && r.sowBaseline === 'unknown') {", "else if (false && st.kind === 'sow' && r.sowBaseline === 'unknown') {"),
 ("older pushed sowing without history.planned forgets push baseline (#675)", "js/engine.js", "if (sowPush) {\n        return { planned: s2d(doneSow), baseline: 'pushed' };", "if (false && sowPush) {\n        return { planned: s2d(doneSow), baseline: 'pushed' };"),
 ("changing nursery days shifts already-sown harvest days (#675)", "js/engine.js", "if (anchor < planned) return dayDiff(planned, anchor);", "if (false) return dayDiff(planned, anchor);"),
 ("nursery maturity span ignores active push shift (#675)", "js/engine.js", "const anchor = pushShift ? addDays(recPlanned, pushShift) : recPlanned;", "const anchor = recPlanned;"),
 ("a half forgets its rows when its twin is sown another day (#1060)", "js/engine.js", "slot.medium === plan.medium && slot.to - slot.from >= need) {", "slot.medium === plan.medium && slot.to - slot.from === need) {"),
 ("a half sown apart moves when its twin joins the same day (#1060)", "js/engine.js", "if (!spans.some(Boolean) || spans.some(s => s && s.to - s.from >= need)) return asOne;", "return asOne;"),
 ("halves saved as one line are split apart (#1060)", "js/engine.js", "if (!spans.some(Boolean) || spans.some(s => s && s.to - s.from >= need)) return asOne;", "if (!spans.some(Boolean)) return asOne;"),
 ("halves ticked together off their day are split apart (#1067 reading)", "js/engine.js", "return slot && slot.shared ? slot : null; });", "return slot; });"),
 ("halves ticked together beside another sowing are split apart (#1067 reading)", "js/engine.js", "if (spans.some(s => spans.some(t => overlap(s, t)))) return asOne;", ""),
 ("off-day ownLocked slot keeps its old later-tray row despite empty leading rows (#1063)", "js/engine.js", "if (useLiteralOwn && sumOwn < maxOwnTo) useLiteralOwn = false;", "if (false && useLiteralOwn && sumOwn < maxOwnTo) useLiteralOwn = false;"),
 ("newly arriving unlocked sowing backfills rows below ownLocked and moves already-sown off-day rows (#1063)", "js/engine.js", "if (useLiteralOwn && sumOwn < maxOwnTo) useLiteralOwn = false;", "if (useLiteralOwn) { if (!sharedLocked.length) { for (const b of unlocked) { const n = needOf(b), p = firstFreeRow(tryOcc, n); tryOcc.push({ from: p, to: p + n }); } } if (tryOcc.reduce((n, o) => n + Math.max(0, Math.min(o.to, maxOwnTo) - o.from), 0) < maxOwnTo) useLiteralOwn = false; }"),
 ("repacked ownLocked varieties lose priority over unlocked varieties (#1063)", "js/engine.js", "for (const b of ownLocked) {\n            const need = needOf(b);", "unlocked.push(...ownLocked); for (const b of []) {\n            const need = needOf(b);"),
 ("contiguous merged off-day pair swaps rows when a third variety joins (#1063)", "js/engine.js", "let useLiteralOwn = ownLocked.length > 0;", "let useLiteralOwn = !sharedLocked.length && ownLocked.length > 0;"),
 ("sowBuild groups late sowings by pushed plannedSow instead of original planned day (#1064)", "js/engine.js", "plannedSowDate: dayText(sowGroupPlannedDate(p, r))", "plannedSowDate: dayText(r.plannedSow)"),
 ("older pushed sowing without history.planned forgets its unpushed planned day in sowBuild (#1064)", "js/engine.js", "if (sowPush) return addDays(s2d(doneSow), -sowPush.days);", "if (false && sowPush) return addDays(s2d(doneSow), -sowPush.days);"),
 ("a small tray ticked late one variety at a time sends the open ones to sown rows (#1048)", "js/engine.js", "          stay.push(b);", "          continue;\n          stay.push(b);"),
 ("a set of several trays is kept together when sown late (#1048, #1063)", "js/engine.js", "if (!size || size.rows > tray.rows || size.cells > tray.cells) continue;", "if (!size) continue;"),
 ("half a line leaves its twin when ticked late (#1048)", "js/engine.js", "if (batches.some(x => x !== b && x.id === b.off.id)) continue;", ""),
 ("a set partly filled on another day takes late ticks too (#1048, #678)", "js/engine.js", "if (stay.some(x => batchDoneDay(x) && batchDoneDay(x) !== b.off.done)) continue;", ""),
 ("two phones on two days share one tray (#1048)", "js/engine.js", "slot.shared = false;", "slot.shared = true;"),
 ("ticks synced from two late days are joined into one tray (#1048, #678)", "js/engine.js", " || slot.day > firstOff.get(slot.group)", ""),
 ("a late sowing in a set of several trays is saved without its place (#1048)", "js/engine.js", "        keep: s.keep === true && s.shared === true,", "        keep: false,"),
 ("one tray number given on two days is taken for one tray (#1048 reading)", "js/engine.js", "if (free(run)) hold(run); else moved.push(run);", "hold(run);"),
 ("a tick beside a renumbered tray is saved by the number shown (#1048 reading)", "js/engine.js", "by = run ? (run.a - run.at) * per : 0;", "by = 0;"),
 ("the next morning still offers the trays sown the day before (#1048 reading)", "js/sowview.js", "const w = eng.sowingAsOf(p, now),", "const w = r.sowing,"),
 ("half a line is saved with its own rows, not the line's (#1048, #1060)", "js/engine.js", "out.set(x.b, { ...twin.place });", "out.set(x.b, saved(spots.get(x.b).from, x.need));"),
 ("Mark all done leaves its sowings scattered over the set's trays (#1048, #1063)", "js/engine.js", "const together = lines.size > 1 &&", "const together = false &&"),
 ("Mark all done after a tick packs the rest onto other rows (#1048)", "js/engine.js", "lines.size > 1 && !set.facts.some(f => f.day === day);", "lines.size > 1;"),
 ("the later of two phones' sowings keeps rows both recorded (#1048, #678)", "js/engine.js", "text(x.at || '~', y.at || '~')", "text(y.at || '~', x.at || '~')"),
 ("what is left for a later day fills up the earlier day's trays (#1048, #678)", "js/engine.js", "if (held.has(t) ? held.get(t) !== d : t < start) return false;", ""),
 ("a crop's hardening days changed between two ticks part the sown from the open (#1048 reading)", "js/engine.js", "renamed.set(key, to);", "continue;"),
 ("rows kept for a line's other half push another variety out of its place (#1048)", "js/engine.js", "(!x.keptFor || (x.day === d && x.keptFor !== line))", "(!x.keptFor || x.day === d)"),
 ("the drawn trays of a set sown on two days are numbered day by day (#1048)", "js/traymap.js", "used + set.off, set.of));", "used + set.off));"),
 ("a kept shared group counts the empty trays before its rows as bench room (#791 reading)", "js/engine.js", "const trays = Math.max(extra.set ? 0 : Math.ceil(cells / tray.cells), touched.size);", "const trays = Math.max(extra.set ? 0 : Math.ceil(cells / tray.cells), touched.size ? Math.max(...touched) + 1 : 0);"),
 ("recording a sowing drops its physical traySlot (#678)", "js/seedlib.js", "if (traySlot) entry.traySlot = traySlot;", "if (false) entry.traySlot = traySlot;"),
 ("shareOut excludes unshared recorded sowings from sharing on a late day (#678)", "js/engine.js", "        if (slot && slot.shared) {", "        if (slot && !slot.shared) continue;\n        if (slot && slot.shared) {"),
 ("a job's lateness is counted from the plan as it stands now (#1350)", "js/week.js", "      } else if (kept) {", "      } else if (false) {"),
 ("a tray sowing's lateness moves with its planting (#1350)", "js/week.js", "(st.kind !== 'sow' || r.rack)", "st.kind !== 'sow'"),
 ("the planned day is not kept for work done in place (#1350)", "js/week.js", "if (kind !== 'sow') history.push(", "if (false) history.push("),
 ("the planned day kept is the day it was put off to (#1350)", "js/week.js", "Object.assign(entry, planKept(engine, p, kind, st.own));", "Object.assign(entry, planKept(engine, p, kind, st.planned));"),
 ("a late sowing taken back leaves its days on the hardening's planned day (#1350, #776)", "js/week.js", "if (same || !isDay(before.date)) return planned;", "return planned;"),
 ("a sowing recorded again that pushes nothing still counts as pushing (#1350)", "js/week.js", "if (then && x && then.date === x.date && then.push === x.push) {", "if (then && x && then.date === x.date) {"),
 ("a sowing recorded after the potting up has no say in its day (#1350)", "js/week.js", "if (x && !then && AFTER[kind].includes(k)) continue;", "if (x && !then) continue;"),
 ("a hardening recorded after the potting up moves the day it was due (#1350)", "js/week.js", "if (x && !then && AFTER[kind].includes(k)) continue;", ""),
 ("a hardening pushes only the days it was given when it was recorded (#1350)", "js/week.js", "const lateThen = k => (Number.isInteger(was[k].late) ? was[k].late : was[k].push);", "const lateThen = k => was[k].push;"),
 ("a push made part of the plan by a move is put on again (#1350)", "js/week.js", "at < 0 ? { ...x, held: true } :", "at < 0 ? x :"),
 ("a late job put right pushes a plan that had its days already (#1350)", "js/week.js", "then && then.held ? { ...x, held: true } : x;", "x;"),
 ("a push is counted with the crop's nursery days of now (#1350, #675)", "js/week.js", "const a = planWith(engine, p, before, was, lateThen);", "const a = planWith(engine, p, before, was, (k, date) => dayDiff(s2d(was[k].date), step(engine, { ...p, date, done: {}, workflow: { history: [] } }, k).own));"),
 ("the day the seed was planned for is not kept (#1350, #675)", "js/week.js", "...(sow ? { sow: d2s(sow) } : {}), ", ""),
 ("a hardening the crop no longer has keeps the days of the sowing before it (#1350, #675)", "js/week.js", "from && to ? dayDiff(to, from) : dayDiff(b.field(), a.field())", "from && to ? dayDiff(to, from) : 0"),
 ("a sowing day set by hand outlives the push that took it off (#1350)", "js/week.js", "sowOn: before.sow ? d2s(addDays(s2d(q.sowOn), late)) : undefined };", "sowOn: q.sowOn };"),
 ("a late job put right still carries the days of the one before it (#1350)", "js/week.js", "if (kept.has(k)) return lateThen(k) + dayDiff(s2d(a.at[k]), s2d(date));", "if (kept.has(k)) return lateThen(k);"),
 ("a push recorded on another device is counted with the days another late job holds (#1350)", "js/week.js", "return day ? dayDiff(s2d(now[k].date), day) : now[k].push;", "return now[k].push;"),
 ("the plan kept with a record already holds the late days before it (#1350)", "js/week.js", "const stack = pushStack(p), date = stack.length ? stack[0].follow.from : p.date", "const stack = pushStack(p), date = p.date"),
 ("a pull out forgets a late sowing before it (#1350)", "js/week.js", "out: ['sow', 'harden', 'field'] };", "out: [] };"),
 ("potting up forgets a late hardening before it (#1350, #782)", "js/week.js", "potup: ['sow', 'harden', 'field'],", "potup: ['sow'],"),
 ("a job recorded again is counted from its first planned day (#1350)", "js/week.js", "const line = lastRecord(p, kind);", "const line = objectOr(p.workflow, {}).history?.find(x => x && x.kind === doneKind(kind));"),
 ("late hardening moves a recorded sowing's day again (#1065)", "js/engine.js", "const pushShift = sowPush ? sowPush.days : 0;", "const pushShift = (sowPush ? sowPush.days : 0) + (hardenPush ? hardenPush.days : 0);"),
 ("a sowing's lateness counts the hardening's push though its day does not move (#1065)", "js/week.js", "pushShift(st.kind === 'sow' ? stack.filter(x => x.kind === 'sow' || x.cleared) : stack, st.kind)", "pushShift(stack, st.kind)"),
 ("an ended put-off comes back after a late sowing and hardening (#189)", "js/week.js", "st.kind === 'potup' && !done(p, 'sow') &&", "st.kind === 'potup' &&"),
 ("benches drop the put-off of an unrecorded sowing after a late hardening (#189)", "js/engine.js", "|| (hardenPush && put.own === d2s(addDays(planned, -hardenPush.days)))", ""),
 ("old sowing record without baseline shifts plannedSow by hardenPush (#1065)", "js/engine.js", "return { planned: s2d(doneSow), baseline: 'unknown' };", "return { planned: hardenPush ? addDays(s2d(doneSow), hardenPush.days) : s2d(doneSow), baseline: 'unknown' };"),
 ("already-sown batch key uses post-harden field date instead of pre-harden schedule (#1065)", "js/engine.js", "const field = hardenPush ? s2d(hardenPush.from) : r.planned;", "const field = r.field;"),
 ("already-sown batch key uses actual hardenStart instead of pre-harden hardenPlanned (#1065)", "js/engine.js", "hardenDate: dayText(hardenPlanned(atSow)) };", "hardenDate: dayText(hardenStart(r)) };"),
 ("traySlotFor ignores partners recorded on another day (#678)", "js/engine.js", "if (qDone && qDone !== date) {", "if (false && qDone && qDone !== date) {"),
 ("Week.record skips recomputing traySlot after pushing a late sowing (#678)", "js/week.js", "if (result.kind === 'sow' && typeof engine.traySlotFor === 'function') {", "if (false && result.kind === 'sow' && typeof engine.traySlotFor === 'function') {"),
 ("shareOut ignores locked traySlot and repacks completed varieties (#678)", "js/engine.js", "if (slot && slot.shared) {\n          b._lockedSlot = slot;", "if (false && slot && slot.shared) {\n          b._lockedSlot = slot;"),
 ("shareOut still pairs unsown varieties into an already-sown earlier tray (#678)", "js/engine.js", "const sealed = doneList.length > 0 && openList.length > 0 && !!(cutoff && doneDay && cutoff > doneDay);", "const sealed = false;"),
 ("shareOut drops a single remaining locked variety's row slot (#678)", "js/engine.js", "if (list.length < 2 && !hasLockedShared) return null;", "if (list.length < 2) return null;"),
 ("traySlotFor drops pre-edit row span on a one-step late shared-tray tick (#678)", "js/engine.js", "if (!g && origP) {", "if (false && !g && origP) {"),
 ("shareOut ignores unshared locked traySlot on a one-step late tick (#678)", "js/engine.js", "if (slot && !slot.shared) {", "if (false && slot && !slot.shared) {"),
 ("traySlotFor pre-edit span keeps partners already sown on another day (#678)", "js/engine.js", "if (otherDone && otherDone !== date) continue;", "if (false && otherDone && otherDone !== date) continue;"),
 ("packGroup lets colliding unshared locked slots overlap (#678)", "js/engine.js", "if (!clashes) {", "if (true) {"),
 ("packGroup lets colliding shared locked slots overlap (#678)", "js/engine.js", "if (!sharedClashes) {", "if (true) {"),
 ("packGroup keeps the later colliding shared locked slot instead of the earliest (#678)", "js/engine.js", "if (ta !== null && tb !== null && ta !== tb) return ta - tb;", "if (ta !== null && tb !== null && ta !== tb) return tb - ta;"),
 ("shareOut drops trayOffset on a sealed fresh tray group (#678)", "js/engine.js", "packGroup(id + '|open', openList, keptMax);", "packGroup(id + '|open', openList, 0);"),
 ("dayTrays ignores trayOffset on a sealed fresh tray group (#678)", "js/traymap.js", "off: (g && g.trayOffset) || 0,", "off: 0,"),
 ("#783: trays of two batches numbered alike are taken for one tray", "js/traymap.js", "id: `${set}|${t.at}`, at: t.at", "id: `${t.at}`, at: t.at"),
 ("#783: a row for part of a sowing claims every tray of it", "js/traymap.js", "if (part && trays.length > 1) unplaced = true;", ""),
 ("#783: a skipped sowing is said to share the trays", "js/traymap.js", "x !== l && !x.skipped", "x !== l"),
 ("#783: a planting no sowing lists is counted as found", "js/traymap.js", "all: found.size === want.size", "all: true"),
 ("#783: a hardening counts trays for plantings already in pots", "js/week.js", "m.potted = inPots(m);", "m.potted = false;"),
 ("partial grouped job counts all members instead of open members (#679)", "js/week.js", "const shown = line.state === 'part' ? open : left.length && dated.length ? line.members.filter(m => !m.st.skipped) : line.members;", "const shown = line.members;"),
 ("partial grouped job counts all plants instead of unfinished plants (#679)", "js/week.js", "line.plants = shown.reduce((n, m) => n + (m.r.plants || 0), 0);", "line.plants = line.members.reduce((n, m) => n + (m.r.plants || 0), 0);"),
 ("partial grouped pot-up counts all pots instead of unfinished pots (#679)", "js/week.js", "line.pots = shown.reduce((n, m) => n + ((m.r.plannedSow && m.r.sowing && !m.r.sowing.error && (line.section === 'potup' || inPots(m)) && m.r.sowing.potUpCells) || 0), 0);", "line.pots = line.members.reduce((n, m) => n + ((m.r.plannedSow && m.r.sowing && !m.r.sowing.error && (line.section === 'potup' || inPots(m)) && m.r.sowing.potUpCells) || 0), 0);"),
 ("partial grouped move-out counts all containers instead of unfinished containers (#679)", "js/week.js", "line.containers = shown.reduce((n, m) => n + (m.r.ct ? m.r.len : 0), 0);", "line.containers = line.members.reduce((n, m) => n + (m.r.ct ? m.r.len : 0), 0);"),
 ("partial grouped pull-out names all beds instead of unfinished beds (#679)", "js/week.js", "line.place = placeText(line.garden ? line.garden.name : '', shown.map(m => m.r.b.bed));", "line.place = placeText(line.garden ? line.garden.name : '', line.members.map(m => m.r.b.bed));"),
 ("partly skipped completed job keeps skipped member in done totals (#679)", "js/week.js", "const shown = line.state === 'part' ? open : left.length && dated.length ? line.members.filter(m => !m.st.skipped) : line.members;", "const shown = line.state === 'part' ? open : line.members;"),
 ("done job line with one ticked and one passed drops the passed member (#679)", "js/week.js", "const shown = line.state === 'part' ? open : left.length && dated.length ? line.members.filter(m => !m.st.skipped) : line.members;", "const shown = line.state === 'part' ? open : (dated.length > 0 && dated.length < line.members.length ? dated : line.members);"),
 ("done job line with ticked, passed, and skipped members drops the passed member (#679)", "js/week.js", "const shown = line.state === 'part' ? open : left.length && dated.length ? line.members.filter(m => !m.st.skipped) : line.members;", "const shown = line.state === 'part' ? open : left.length && dated.length ? dated : line.members;"),
 ("skipped job line with one passed and one skipped drops the skipped member (#679)", "js/week.js", "const shown = line.state === 'part' ? open : left.length && dated.length ? line.members.filter(m => !m.st.skipped) : line.members;", "const shown = line.state === 'part' ? open : left.length ? line.members.filter(m => !m.st.skipped) : line.members;"),
 ("dayShortages counts duplicate open jobs twice (#749)", "js/seedlib.js", "      if (itemKey && seen.has(itemKey)) continue;\n", ""),
 ("dayShortages mixes grams and seed counts under one stock key (#749)", "js/seedlib.js", "      const key = `${e.stockKey}|${e.stockUnit}`;", "      const key = `${e.stockKey}`;"),
 ("dayShortages counts ordered stock as usable on hand (#749)", "js/seedlib.js", "      const short = trim6(g.need - onHand);", "      const short = trim6(g.need - onHand - onOrder);"),
 ("dayShortages flags a single shared-batch task as a multi-job shortage (#749)", "js/seedlib.js", "      if (g.taskKeys.size < 2) continue;", "      if (g.taskKeys.size < 1) continue;"),
 ("seedUseSummary mixes different units into one total (#749)", "js/seedlib.js", "      let row = byUnit.get(unit);\n      if (!row) byUnit.set(unit, row = { unit,", "      let row = byUnit.get('all');\n      if (!row) byUnit.set('all', row = { unit,"),
 ("seedUseSummary double-counts a repeated batchId (#749)", "js/seedlib.js", "        if (seenBatches.has(r.batchId)) continue;\n", ""),
 ("seedUseSummary flags fully tracked use as having untracked seed (#749)", "js/seedlib.js", "    return { units, hasUntracked: units.some(u => u.untracked > 1e-9), affected: [...affectedMap.values()] };", "    return { units, hasUntracked: units.length > 0, affected: [...affectedMap.values()] };"),
 ("#777: blank string in recordSowing is read as the plan's count", "js/seedlib.js", "    if (raw === undefined || raw === null) quantity = amountOf(s.estimate, unit, 'Seed used');", "    if (raw === undefined || raw === null || String(raw).trim() === '') quantity = amountOf(s.estimate, unit, 'Seed used');"),
 ("#777: shareAmount loses remainder seeds across plantings", "js/seedlib.js", "    for (let k = 0; k < rem; k++) base[order[k % order.length].i]++;", "    for (let k = 0; k < 0; k++) base[order[k % order.length].i]++;"),
 ("#777: typedAmount reads blank as 0 instead of invalid", "js/seedlib.js", "    if (raw === '') {\n      return { ok: false, blank: true, value: null, planned: planNum, planText,", "    if (raw === '') {\n      return { ok: true, blank: true, value: 0, planned: planNum, planText,"),
 ("taking back sowing first hides its shift behind hardening off (#776)", "js/week.js", "while (i > 0 && stack[i - 1].cleared) i--;", "while (false && i > 0 && stack[i - 1].cleared) i--;"),
 ("a manual move between two late jobs is undone on take-back (#776)", "js/week.js", "if (stack.length && stack[stack.length - 1].follow.to !== f.from) stack.length = 0;", "if (false && stack.length && stack[stack.length - 1].follow.to !== f.from) stack.length = 0;"),
 ("an already-cleared sowing push is undone again by a later hardening off (#776)", "js/week.js", "if (stack[i].kind === x.kind) stack[i].cleared = true;\n        }\n        while (stack.length && stack[stack.length - 1].cleared) stack.pop();", "if (stack[i].kind === x.kind) stack[i].cleared = true;\n        }"),
 ("taking back two late jobs in sow-first order drops the custom sowing day (#776)", "js/week.js", "if (!sowOn && isDay(stack[j].follow.sowOn)) sowOn = stack[j].follow.sowOn;", "if (false && !sowOn && isDay(stack[j].follow.sowOn)) sowOn = stack[j].follow.sowOn;"),
 ("surviving hardening off keeps only its own lateness after sowing is taken back (#776)", "js/week.js", "shift += x.kind === kind ? combinedFollow(stack, i).days : x.follow.days;", "shift += x.follow.days;"),
 ("a cleared sowing's old custom sowing day hijacks a re-recorded sowing (#776)", "js/week.js", "const sowOrigin = stack.filter(x => !x.cleared).map(x => x.follow).find(f => isDay(f.sowOn) && f.sowOn < f.from);", "const sowOrigin = stack.map(x => x.follow).find(f => isDay(f.sowOn) && f.sowOn < f.from);"),
 ("taking back sowing first wrongly reverts p.date while hardening off survives (#776)", "js/week.js", "if (!stack.length || stack[stack.length - 1].kind !== kind) return null;\n    return combinedFollow(stack, stack.length - 1);", "const hit = stack.findIndex(x => x.kind === kind && !x.cleared);\n    return hit < 0 ? null : combinedFollow(stack, hit);"),
 ("#1345: create ignores the day set on the engine", "js/engine.js", ": givenToday;", ": null;"),
 ("#1345: the engine's day overrides a caller's own today", "js/engine.js", "options && options.today !== undefined ? (isIsoDay(options.today) ? options.today : null) : givenToday", "givenToday || (isIsoDay(options.today) ? options.today : null)"),
 ("#1345: setToday refuses to clear a day once set", "js/engine.js", "const next = isIsoDay(day) ? day : null;", "const next = isIsoDay(day) ? day : givenToday;"),
 ("#1345: traySlotFor seals a backdated sowing against today instead of its recorded day", "js/engine.js", "const simToday = isIsoDay(options.today) && options.today > date ? options.today : date;", "const simToday = todayOpt && todayOpt > date ? todayOpt : date;"),
 ("#1346: keptSets takes a renamed set's new name from the edited sown batch instead of the open batches", "js/engine.js", "let to = canOpen ? openTo : null;", "let to = null;"),
 ("#1346: keptSets treats an edited sown batch's key as still open and leaves open varieties out of the kept set", "js/engine.js", "if (openNames.has(key)) continue;", "if (allNames.has(key)) continue;"),
 ("#1346: keptSets merges two already-sown sets from separate benches into one", "js/engine.js", "const benchClash = (a, z, per) => isOut(a) !== isOut(z)", "const benchClash = (a, z, per) => false"),
 ("#1346 reading: keptSets ignores a completed set's current name in allNames when hardening days return to an earlier value", "js/engine.js", "const live = peers.filter(k => allNames.has(k)).sort(byLatest)[0];", "const live = null;"),
 ("#1358: a line half sown on its day stays one sowing the next morning", "js/engine.js", "if (!day || !open.length || whole.error", "if (true || !day || !open.length || whole.error"),
 ("#1358: a line is parted on the day it is being sown", "js/engine.js", ".some(d => d && d > day);", ".some(d => d && d >= day);"),
 ("#1358: a bed ticked the morning after for the day its line was sown takes fresh rows' seed", "js/seedlib.js", "engine.engineForSowingOn ? engine.engineForSowingOn(p, date) : null", "engine.engineForSowingOn ? null : null"),
 ("#1358: a bed planted out with its sowing never ticked is sown again", "js/engine.js", "DONE_KINDS.some(k => k !== 'amend' && doneOf(p, k));   // planted out", "doneOf(p, 'sow');   // planted out"),
 ("#1359: a sown tray changes size with the crop", "js/engine.js", ", sown: recordedTraySlot(p),", ","),
 ("#1359: a sown planting ignores the tray he names on it", "js/sowing.js", "!sown || now.source === 'planting' ||", "!sown ||"),
 ("#1359: a sown tray is known by its cells alone", "js/sowing.js", "const tray = named || known[0]", "const tray = known[0]"),
 ("#1359: a tray with the same rows passes for the one sown", "js/sowing.js", "like(now.tray) && (!named || named.id === now.tray.id)", "like(now.tray)"),
 ("#1359: open partners forget the tray filled before the crop's days changed", "js/engine.js", "setOf = group => since.get(group) || group;", "setOf = group => group;"),
 ("#1359: a kept set forgets it too", "js/engine.js", "renamed.get(slot.group) || since.get(slot.group) || slot.group", "renamed.get(slot.group) || slot.group"),
 ("#1360: a late potting up counts as done", "js/engine.js", "return waits ? addDays(s2d(todayOpt), 1) : due;", "return due;"),
 ("#1360: one due today counts as late", "js/engine.js", "d2s(due) < todayOpt && doneOf(p, 'sow')", "d2s(due) <= todayOpt && doneOf(p, 'sow')"),
 ("#1360: today's bench has it potted up already", "js/engine.js", "waits ? addDays(s2d(todayOpt), 1) : due", "waits ? s2d(todayOpt) : due"),
 ("#1360: later work does not close it", "js/engine.js", "!['potup', 'harden', 'field', 'move', 'harvest', 'flip'].some(k => doneOf(p, k));\n      return waits", "!['potup'].some(k => doneOf(p, k));\n      return waits"),
 ("#1361: a skipped sowing keeps its rows in the tray", "js/engine.js", "if (skippedStart(p, r)) { plans.set(p, sowSingle(p, r));", "if (false) { plans.set(p, sowSingle(p, r));"),
 ("#1361: a skipped sowing still orders seed", "js/seedlib.js", "if (engine.skippedStart && engine.skippedStart(p, r)) continue;", ""),
 ("#1361: a skipped sowing stands on the bench", "js/engine.js", "if (!r || offGround(p, r) || skippedStart(p, r)) continue;", "if (!r || offGround(p, r)) continue;"),
 ("#1361: a skipped sowing keeps its later jobs", "js/week.js", "if (notStarted && !st.skipped) continue;", ""),
 ("#1361: a skipped bed is listed with the sown one, not the open one", "js/engine.js", "const mates = parts.filter(", "const mates = lines.filter("),
 ("#1361: later work does not undo the skip", "js/engine.js", "'sow' : 'field']) && !DONE_KINDS.some(k => k !== 'amend' && doneOf(p, k));", "'sow' : 'field']) && !['sow', 'field'].some(k => doneOf(p, k));"),
 ("#1361: a planting out skipped counts as never started", "js/engine.js", "isIsoDay(skip[r.rack || r.plannedSow ? 'sow' : 'field'])", "(isIsoDay(skip.sow) || isIsoDay(skip.field))"),
 ("#1346 reading: keptSets merges an unedited indoor set into an open outdoor set across benches", "js/engine.js", "return cropFlipped(from, to, b) && (!allNames.has(from) || s.more);", "return true;"),
]
PAGE = [
 # #779: catching up never finishes work that is still to come (first, so that the check stops early on each)
 ("#779: the due day is read from before the sowing moved it", "js/appwork.js", "st = Week.step(state.engine, pushed, item.kind);", "st = Week.step(state.engine, state.engine.planting(item.id), item.kind);"),
 ("#779: what is said first differs from what is saved", "js/appwork.js", "jobStays(input));\n      const moved", "null);\n      const moved"),
 ("#779: the answer counts the jobs left open", "js/sowview.js", "const count = succeeded.length || done.done.length;", "const count = taskItems.length;"),
 ("#779: the box does not reach the record", "js/sowview.js", "finishAll(p.keys, k, p.together)", "finishAll(p.keys, k)"),
 ("#779: the jobs are worked in the order the list gave them", "js/appwork.js", "(stays ? inJobOrder(items || []) : items || [])", "(items || [])"),
 ("#783: a hardening row says the tray count without the shared trays", "js/sowview.js", "[load ? load.text : trays ?", "[trays ?"),
 ("#783: a tray two varieties share is counted twice in the sheet's trays in all", "js/sowview.js", "ids[load.word].add(id);", "ids[load.word].add(id + load.text);"),
 ("the calendar does not say what a late job pushes", "js/sowview.js", "${!moved.length ? firstsText(pre.firsts) || 'nothing moves' : pairs.length === 1", "${true ? firstsText(pre.firsts) || 'nothing moves' : pairs.length === 1"),
 ("a late job recorded from the calendar pushes nothing", "js/sowview.js", "const done = App.recordWork(items, { date, follow: true });\n    if (!done) return false;\n", "const done = App.recordWork(items, { date, follow: false });\n    if (!done) return false;\n"),
 ("the plan of record is taken every time", "js/appsave.js", "const same = mine.find(s => bareKey(s.key) === planKey && isPartialKey(s.key) === !readable);\n                if (same) {", "const same = mine.find(s => bareKey(s.key) === planKey && isPartialKey(s.key) === !readable);\n                if (false && same) {"),
 ("the plan of record is never taken", "js/appwork.js", "return mods.save.snapshot(`Plan of record ${year} (before the first work was recorded)`, { plan, why: 'record:' + year, supersede: true });", "return Promise.resolve(null);"),
 ("plan of record freezes on first undone tick instead of superseding (#485)", "js/appwork.js", "supersede: true", "supersede: false"),
 ("older plan of record is deleted instead of kept under another name (#485)", "js/appsave.js", "await Snaps.note(old.id, { name: earlierRecordName(old, yr), why: 'record-prior:' + yr });", "await Snaps.remove(old.id);"),
 ("message still claims plan of record was kept when no new snapshot is made (#485)", "js/appsave.js", "if (cur.partial === !atticReadable && bareKey(cur.key) === key) return false;", "if (false && cur.partial === !atticReadable && bareKey(cur.key) === key) return false;"),
 ("two devices with Plan of record for the same year show both under Plan of record (#485)", "js/appsave.js", "if (!seenRecord.has(yr)) {", "if (true || !seenRecord.has(yr)) {"),
 ("partial snapshot replaces and renames a whole plan of record (#485)", "js/appsave.js", "if (!readable && whole) {", "if (false && !readable && whole) {"),
 ("grower manual snapshot named Plan of record is renamed on supersede (#485)", "js/appsave.js", "const mine = allKept.filter(s => s.why === options.why);", "const mine = allKept.filter(s => s.why === options.why || /^Plan of record 2027/.test(s.name || ''));"),
 ("the calendar offers a day after today for a record", "js/sowview.js", "hi: mode === 'go' ? '9999-12-31' : mode === 'delay' ? last : now };", "hi: mode === 'go' ? '9999-12-31' : last };"),
 ("passed-over lines are drawn as waiting", "js/week.js", "const open = line.members.filter(m => !m.st.done && !m.st.passed && !m.st.skipped), dated", "const open = line.members.filter(m => !m.st.done && !m.st.skipped), dated"),
 ("the phone keeps the planner's other views", "css/parts.css", ".np-foot, .np-line, .np-back, .phone > .np-bar { display: none; }", ".np-foot, .np-line, .np-back { display: none; }"),
 ("on a phone a row's words run off the screen", "css/app.css", ".tk-sub { display: block; font-size: var(--type-13); color: var(--muted); overflow-wrap: anywhere; }", ".tk-sub { display: block; font-size: 13px; color: var(--muted); white-space: nowrap; }"),
 ("the printed sheet leaves the planner on the page", "css/app.css", ".wkp { white-space: normal;", ".wkp { white-space: pre-wrap;"),
 ("the schedule records the sowing without its seed", "js/panels.js", "!st.done && !st.passed && !st.seed && !open ? h('button.btn.small.job-tick'", "!st.done && !st.passed && !open ? h('button.btn.small.job-tick'"),
 ("unticking a done job does nothing", "js/sowview.js", ": App.takeBackWork(l.members.filter(m => m.st.done).map(m => ({ id: m.p.id, kind: l.kind })));", ": null;"),
 ("what is late is left off today's list", "js/sowview.js", "open: all.filter(t => isOpen(t) && (ui.day === now ? t.due <= now : ui.day > now && t.due === ui.day))", "open: all.filter(t => isOpen(t) && t.due === ui.day)"),
 ("a later week's sheet carries what is late", "js/sowview.js", "now === T.monday(App.today()) && earlier.length + earlierJobs.length ? [h('h2'", "earlier.length + earlierJobs.length ? [h('h2'"),
 ("a phone's opened row offers the map", "js/sowview.js", "isPhone() ? null : h('button.tk-link.map'", "false ? null : h('button.tk-link.map'"),
 ("what is late is not folded: its rows stand open under today's", "js/sowview.js", "    const open = !!ui.shown[id + ':late'];\n", "    const open = true;\n"),
 ("what is late stands before today's work, as it did", "js/sowview.js", "    return [head, lateLine(id, late, stock, now), earlierLine(s.earlier)];", "    return [lateLine(id, late, stock, now), head, earlierLine(s.earlier)];"),
 ("the calendar opens over the row it asks about", "js/sowview.js", "    if (row) { if (card.right + 12 + w <= W - 12) left = card.right + 12; else if (card.left - 12 - w >= 12) left = card.left - 12 - w; }\n", ""),
 ("the day a task was due is not marked in the calendar", "js/sowview.js", "due = p.mode === 'done' && !!t && k === t.due, cur", "due = false, cur"),
 ("a task can be put off to a day before today", "js/sowview.js", "mode === 'delay' ? (now > first ? now : first) : mode === 'all'", "mode === 'delay' ? first : mode === 'all'"),
 ("a task done on another day stays under Completed today", "js/sowview.js", "on: l.skipped || (l.state === 'done' ? l.doneOn : null),", "on: l.skipped || (l.state === 'done' ? App.today() : null),"),
 ("the message leaves out what moved", "js/sowview.js", "      said.text, ...moved, off && !moved.length && !sown ? 'nothing else moves' : '',\n      done.held", "      said.text, off && !moved.length && !sown ? 'nothing else moves' : '',\n      done.held"),
 ("Escape leaves the calendar open", "js/sowview.js", "      if (ui.pop) closePop();\n      else if (onNursery()", "      if (onNursery()"),
 ("on a phone the calendar is a small box, not a sheet", "css/app.css", "body.phone .tk-pop { left: 0 !important; right: 0; top: auto !important; bottom: 0; width: auto;", "body.phone .tk-pop { right: 0; bottom: 0;"),
 # a later step recorded from the planting's own panel closes a sowing never recorded (panel_closes_sowing in the check)
 ("the panel: the answer leaves out the sowing it closed", "js/panels.js", "${said.text ? ` · ${said.text}` : ''}${done.moved.length", "${''}${done.moved.length"),
 ("the panel: the answer offers no Take seed off stock", "js/panels.js", "the plan of record' : ''}`, said.actions);", "the plan of record' : ''}`, { label: 'Undo', run: App.undo });"),
 ("the panel: the seed comes off by itself, unpressed", "js/sowview.js", "after: () => { const closed = closedNow(quiet); return {", "after: () => { const closed = closedNow(quiet); if (closed.length) takeSeed(closed, sowOn); return {"),
 ("the panel: the offer records the sowing on the step's day, not the day it was planned", "js/sowview.js", "out.set(id, step && step < planned ? { kind: s.kind, date: step, early: true }", "out.set(id, step ? { kind: s.kind, date: step, early: true }"),
 ("the panel: the newest lot is drawn first", "js/seedlib.js", "(a.year || 9999) - (b.year || 9999)", "(b.year || 0) - (a.year || 0)"),
 ("the panel: the offer is offered again in its own answer", "js/sowview.js", "done.failed[0].why}` : ''].filter(Boolean).join(' · '), { label: 'Undo', run: App.undo });\n  }", "done.failed[0].why}` : ''].filter(Boolean).join(' · '), answerActions(ids, sowOn));\n  }"),
 # the reviewer of #133: what the new lines could not fail on
 ("review of #133: the panel's Undo of an answer that closes sowings does nothing", "js/sowview.js", "const answerActions = (closed, sowOn) => [{ label: 'Undo', run: App.undo }, closed.length", "const answerActions = (closed, sowOn) => [{ label: 'Undo', run: () => {} }, closed.length"),
 ("review of #133: the panel's stale offer still records the sowing (takeSeed's guard gone)", "js/sowview.js", "return s && at && !s.done && s.sown && s.kind === at.kind ? { id, kind: at.kind", "return s && at && s.kind === at.kind ? { id, kind: at.kind"),
 ("review of #133: the panel says and offers a skipped sowing", "js/sowview.js", "|| asked.has(p.id + '|' + s.kind) || Week.skipOf(p, s.kind)) continue;", "|| asked.has(p.id + '|' + s.kind)) continue;"),
 ("review of #133: the panel does not pass the day typed", "js/panels.js", "const closes = root.LRFSowView.closesSowings([{ id: p.id, kind: st.kind, date: input.value }]), done = App.recordWork", "const closes = root.LRFSowView.closesSowings([{ id: p.id, kind: st.kind }]), done = App.recordWork"),
 # the reviewer of #133, second reading
 ("review of #133, second reading: a two-button toast goes at 9 s", "js/ui.js", "const toastFor = n => (n > 1 ? 14000 : n ? 9000 : 4200);", "const toastFor = n => (n ? 9000 : 4200);"),
]
if mode == "list": print(json.dumps({"node": len(NODE), "page": len(PAGE)})); sys.exit(0)
faults = NODE if mode == "node" else PAGE
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True); return None
    if names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
    return set(names)
copy = scratch / "mutant"; caught, missed, broken = [], [], []
for name, rel, old, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("thumbs.json", "farm-map.jpg", "dev")) if mode == "node" else shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(old) != 1: broken.append((name, f"the text to change is there {s.count(old)} times")); print(f"BROKEN {name} :: {broken[-1][1]}", flush=True); continue
        f.write_text(s.replace(old, new), encoding="utf-8")
    if mode == "node":
        out = subprocess.run(["node", str(tests / "step5a_test.cjs"), str(copy), str(plan)] + ([os.environ["OLD"]] if os.environ.get("OLD") else []), capture_output=True, text=True, timeout=300).stdout
    else:
        out = alone([sys.executable, "-I", str(tests / "step5a_check.py"), str(copy), str(scratch / "mutant-shots")], 1500, env={**os.environ, "STOP_AT_FAIL": "1"})[0]
    try:
        d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else x for x in d["failed"]]
    except Exception: names = ["(the test did not finish: " + out[-200:].replace("\n", " ") + ")"]
    real = [n for n in names if n != "the test ran to its end" and not n.startswith("(the test did not finish")]
    if name is None: already = unfaulted(real, bool(real) or not names); continue
    real = [n for n in real if already is not None and n not in already]
    (caught if real else missed).append((name, (real or names)[:2]))
    print(("caught " if real else "MISSED ") + name + " :: " + "; ".join((real or names)[:2])[:230] + (" (which fails with no fault in it too)" if names and not real else ""), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": [m[0] for m in missed], "broken": [b[0] for b in broken]}))
