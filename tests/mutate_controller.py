"""Deliberate faults of the irrigation controllers: each is put into a copy, and a line of its check has to fail.

  python3 -I mutate_controller.py <app> <work> <tests> <repository> list | node [words…]

node: the service's /hw routes (tools/hydrawise_worker_test.mjs), its /houses routes (tools/houses_worker_test.mjs) and the planner's
rules (tests/hydrawise_test.cjs).
"""
import json, os, shutil, subprocess, sys
from pathlib import Path

app, work, tests, repo = map(Path, sys.argv[1:5])
mode, *words = sys.argv[5:]
W, R, F = 'worker/lrf-plan-sync.js', 'js/hydrawise.js', 'js/waterfeed.js'
FAULTS = [
    ("service: a failure says the address Hydrawise was asked at, key and all", W, "catch (_) { throw hwProblem(502, 'Hydrawise could not be reached.'); }", "catch (_) { throw hwProblem(502, 'Hydrawise could not be reached at ' + address.href); }"),
    ("service: the controllers are shown with no key set", W, "    if (!keyed) return json(200, { configured: false }, origin);\n", ""),
    ("service: Hydrawise is asked in a way Cloudflare refuses, so nothing is ever read", W, "fetch(address.href, { redirect: 'manual', signal", "fetch(address.href, { redirect: 'error', signal"),
    ("service: an answer from another address is read", W, "  if (response.status >= 300 && response.status < 400) throw hwProblem(502, 'Hydrawise has moved to another address.');\n", ""),
    ("service: a read that fails leaves no trace", W, "    if (fault) state.fault = { since: (state.fault || {}).since || now, at: now, why: fault };\n    else delete state.fault;\n", ""),
    ("service: a fault is never cleared", W, "    else delete state.fault;\n", ""),
    ("service: a command is taken with no key set", W, "  if (!keyed) return json(503, { error: 'No Hydrawise key is set on this service (the secret HYDRAWISE_KEY).' }, origin);\n", ""),
    ("service: a station is read again inside the minute", W, "(state.asked || {})[c.id] || 0) >= HW.fresh)", "(state.asked || {})[c.id] || 0) >= 0)"),
    ("service: a command goes out without its controller", W, "params = { action, controller_id: controller.id };", "params = { action };"),
    ("service: a station of another controller is passed on", W, "if (!controller || (scope === 'zone' && !zone)) return json(404,", "if (!controller) return json(404,"),
    ("service: a run of any length is passed on", W, "if (seconds < HW.shortest || seconds > HW.longest) return json(400,", "if (false) return json(400,"),
    ("service: a suspension that has ended is passed on", W, "if (until <= now || until > now + 366 * 86400) return json(400,", "if (false) return json(400,"),
    ("service: a resume is sent as a new suspension", W, "params.period_id = 0; }", "params.period_id = 999; }"),
    ("service: commands are not counted", W, "if (command ? state.commands.length >= HW.commands || state.calls.length >= 29 : state.calls.length + n > HW.reads)", "if (!command && state.calls.length + n > HW.reads)"),
    ("service: reads are not counted", W, "  for (let i = 0; i < n; i++) state.calls.push(now);\n", ""),
    ("service: a refused command opens a run", W, "const refused = answer.message_type === 'error';", "const refused = false;"),
    ("service: a run the planner stops is kept at its planned length", W, "if (action === 'stop') halt([key]);", "if (action === 'stop') { /* left open */ }"),
    ("service: a planner run not seen yet is closed at once", W, "if (open.by === 'planner' && !open.confirmed && now - open.start < 120 && now < open.start + open.planned) continue;", ""),
    ("service: a run never seen is kept as seen", W, "by: open.by, confirmed: !!open.confirmed });", "by: open.by, confirmed: true });"),
    ("service: a scheduled run starts when it was first seen", W, "start: due ? now - (was.run - z.left) : now,", "start: now,"),
    ("service: a pause asked for is not kept", W, "    if (pause) state.wait = now + 60;\n", ""),
    ("service: the record is written back whole over a newer one", W, "if (await putIf(bucket, HW.state, JSON.stringify(state), etag, { httpMetadata: { contentType: 'application/json' } })) return { state, out };", "await bucket.put(HW.state, JSON.stringify(state), { httpMetadata: { contentType: 'application/json' } }); return { state, out };"),
    ("service: a month's runs are written back whole over a newer month", W, "put = await putIf(bucket, HW.log + month, JSON.stringify({ runs: [...kept, ...fresh].slice(-HW.perMonth) }), obj ? obj.etag : null,", "put = await bucket.put(HW.log + month, JSON.stringify({ runs: [...kept, ...fresh].slice(-HW.perMonth) }),"),
    ("service: a command's room is not taken before it is sent", W, "  if (command) state.commands.push(now);\n}", "}"),
    ("service: a read in hand is not marked, so a second asks again", W, "for (const c of due.controllers) state.asked[c.id] = now;", ""),
    ("service: a command that went is answered as failed when its record cannot be written", W, "} catch (_) { late = true; }", "} catch (error) { throw error; }"),
    ("service: a command that went is answered as failed when the bucket fails", W, "} catch (_) { late = true; }", "} catch (error) { if (!error.hw) throw error; late = true; }"),
    ("rules: a station two zones name is the first of them", R, "return all.length === 1 ? all[0] : null; };", "return all[0] || null; };"),
    ("rules: a zone whose station another zone names can still be started", R, "    if (zones && zonesOf(zones, zone.controller, zone.station).length > 1) return null;", "    if (false) return null;"),
    ("service: a scheduled run first seen late starts when it was seen", W, "now - was.next <= was.run + 180", "now - was.next <= 180"),
    ("service: the minute's read runs with no key", W, "if (!env || !env.PLAN || typeof env.HYDRAWISE_KEY !== 'string' || !env.HYDRAWISE_KEY) return;", "if (!env || !env.PLAN) return;"),
    ("service: runs before the day asked for are given", W, ".runs.filter(r => Date.parse(r.start) >= from));", ".runs);"),
    ("rules: a station is matched by its number alone", R, "zones.filter(z => z.controller && same(z.controller, controllerName) && z.station === station)", "zones.filter(z => z.controller && z.station === station)"),
    ("rules: two devices add a run twice", R, "      if (has(book, run)) continue;\n", "      if (book.reports && book.reports['hw:' + run.id]) continue;\n"),
    ("rules: a run taken back on one device is taken from every device", R, "id: 'hw:' + run.id + ':' + addId, at,", "id: 'hw:' + run.id, at,"),
    ("rules: two devices' reports of one run are two waterings", R, "r.reference = 'Hydrawise", "r.job = r.id; r.reference = 'Hydrawise"),
    ("rules: a run already in the plan is offered again", R, "      if (has(book, run)) continue;\n", ""),
    ("rules: a run near a typed watering is a watering of its own", F, "return (fromController(r) && joined.get(r.job)) || r.job;", "return r.job;"),
    ("rules: every run near a typed watering joins it", F, "if (!had || d < had.d || (d === had.d && r.job.localeCompare(had.run) < 0)) taken.set(job, { run: r.job, d });", "joined.set(r.job, job);"),
    ("rules: of two runs as near, the one taken depends on the order held", F, "(d === had.d && r.job.localeCompare(had.run) < 0)", "d === had.d"),
    ("service: a station just stopped that still reads running opens a second run", W, "    if (z.running && !open && stopped && now - stopped < 120) continue;\n", ""),
    ("service: Stop all leaves no mark on its stations", W, "if (action === 'stopall') halt(", "if (action === 'stopall') closeAll("),
    ("rules: a run half an hour away joins the typed watering", F, "const NEAR = 5 * 60000,", "const NEAR = 60 * 60000,"),
    ("rules: a run joins a typed watering of another zone", F, "x.zoneId === r.zoneId && gap(x, r) <= NEAR", "gap(x, r) <= NEAR"),
    ("schedule: a run over the zone's longest is sent", W, "  if (seconds > max) return no(", "  if (false) return no("),
    ("schedule: a zone with no longest run is sent", W, "  if (!Number.isSafeInteger(max) || max < HW.shortest || max > HW.longest) return no('Set its longest run on Clocks.');\n", ""),
    ("schedule: a save is reported done when the read after it differs", W, "s.took = s.kind === 'remove' ? !now_ : !!now_ && hsText(now_) === hsText(s.next);", "s.took = s.kind === 'remove' ? !now_ : !!now_;"),
    ("schedule: a station not named in the setting is changed", W, "w.why || !hsMay(env, clock.name, w.relay)", "w.why"),
    ("schedule: every station is open as it is put up", W, "const HS = { writes: '205:4',", "const HS = { writes: 'all',"),
    ("schedule: a program is saved with a neighbour at 0 minutes", W, "      : dry.length ?", "      : false ?"),
    ("schedule: a rule that waters longer passes the longest run", W, "      : adds ?", "      : false ?"),
    ("schedule: a rule nobody knows is let through", W, "!/^forecast below|chance of rain|rainfall last/i.test(n)", "/longer|often/i.test(n)"),
    ("schedule: a month over 100% passes the longest run", W, "p.months.some(m => m > 100)", "false"),
    ("schedule: a zone over 100% passes the longest run", W, "!anyway && !(percent[w.relay] >= 0", "false && !(percent[w.relay] >= 0"),
    ("schedule: a zone Hydrawise dropped at 0 min reads as a change", W, ".filter(([, m]) => m > 0).sort(", ".sort("),
    ("schedule: a send that did not go leaves its before", W, "if (none.length) await hsKeep(", "if (false) await hsKeep("),
    ("schedule: more is sent after a pause is asked for", W, "if (stop) { s.unsent", "if (false) { s.unsent"),
    ("schedule: a neighbour in the program loses its minutes", W, "zones: { ...p.zones, ...Object.fromEntries(list.map(w => [w.relay, w.minutes])) } };\n    const dry", "zones: Object.fromEntries(list.map(w => [w.relay, w.minutes])) };\n    const dry"),
    ("schedule: a day off for one is a day off for its neighbour", W, "(others.length && !like(list[0], p))", "false"),
    ("schedule: no water is sent as 0 minutes", W, "seconds < HW.shortest || seconds % 60", "seconds % 60"),
    ("schedule: starts closer than the program runs are sent", W, "  return total > least ?", "  return false ?"),
    ("schedule: a seventh program is made", W, ">= HS.programs ?", ">= 99 ?"),
    ("schedule: what was there before the planner is not kept", W, "if (sending.length) await hsKeep(env.PLAN, clock.id, kept => {", "if (false) await hsKeep(env.PLAN, clock.id, kept => {"),
    ("schedule: Put back gives the week before, not the one before the planner", W, "if (!Object.hasOwn(kept.zones, r)) { kept.zones[r] =", "{ kept.zones[r] ="),
    ("schedule: a schedule changed in Hydrawise is written over", W, "set[s.before.id] !== hsSets(s.before) && ask.over !== true", "false"),
    ("schedule: a weather rule taken off in Hydrawise holds a week back", W, "set[program] = hsSets(after)", "set[program] = hsText(after)"),
    ("schedule: two changes go at once", W, "if (state.sending && now - Number(state.sending.split(':')[0]) < HS.hold) throw", "if (false) throw"),
    ("schedule: the turn is never given back", W, "if (state.sending !== mine) return false; delete state.sending;", "return false;"),
    ("schedule: an answer in another shape is saved from", W, "  if (!ok) throw hwProblem(502, 'Hydrawise’s answer about its programs", "  if (false) throw hwProblem(502, 'Hydrawise’s answer about its programs"),
    ("schedule: a clock in Advanced Mode is changed", W, "if (!read.standard) throw", "if (false) throw"),
    ("schedule: Cancel gives back the week in between", W, "const before = old && !online ? old.before : s.before,", "const before = s.before,"),
    ("schedule: Cancel on a connected clock undoes the change before it too", W, "const before = old && !online ? old.before", "const before = old ? old.before"),
    ("schedule: a change that went is said to have failed when it cannot be written down", W, "try { await work(); return {}; } catch (_) { return { note:", "await work(); try { return {}; } catch (_) { return { note:"),
    ("schedule: a look that fails at night stops the morning's check", W, "await hsMark(env, now, error, hsNext(error, now)); throw error;", "await hsMark(env, now, error, { day: hsDay(now).day }); throw error;"),
    ("schedule: the clocks' connection is asked every minute", W, "(soon ? HS.soon : HS.listen) - 5", "0"),
    ("schedule: a send that could not be read back is never found out", W, "if (unread.length) return await hsReadAll(env, now, unread);", ""),
    ("schedule: a newer week waits beside the older", W, "    if (old) changes = changes.filter(c => c !== old);\n", ""),
    ("schedule: a change waits for ever", W, "c.reached = h.contact || h.at; }", "{ /* never */ } }"),
    ("schedule: a clock that is away is shown connected", W, "h.online ? { online: true }", "true ? { online: true }"),
    ("schedule: a sign-in refused repeats what was sent", W, "hwProblem(502, 'Hydrawise did not accept the planner’s sign-in.'), { signin: true });\n  if (!data", "hwProblem(502, 'Hydrawise did not accept the planner’s sign-in. ' + data.message), { signin: true });\n  if (!data"),
    ("schedule: a sign-in that ended is not taken again", W, "{ if (!again) continue; throw", "{ throw"),
    ("schedule: a refused password is tried every hour", W, "error.signin ? { day: hsDay(now).day } : { next: now + 3600 }", "{ next: now + 3600 }"),
    ("schedule: the morning's check never runs", W, "    try { await hsMorning(env, Math.floor(Date.now() / 1000)); }", "    try { /* nothing */ }"),
    ("schedule: a friend's farm reaches the clocks", W, "if (path.startsWith('/hw/')) return url.pathname.startsWith('/f/') ?", "if (path.startsWith('/hw/')) return false ?"),
    ("rules: a run joins the farther of two typed waterings", F, ".sort((a, b) => gap(a, r) - gap(b, r) || a.id.localeCompare(b.id))[0];\n      if (!near) continue;", ".sort((a, b) => gap(b, r) - gap(a, r))[0];\n      if (!near) continue;"),
    ("rules: a run set apart by the grower joins again", F, "live.filter(r => fromController(r) && book.review?.[r.id] !== 'separate')", "live.filter(r => fromController(r))"),
    ("rules: a run joins a typed watering that was taken back", F, "live.filter(r => !fromController(r) && !book.cancelled?.[own(r)])", "live.filter(r => !fromController(r))"),
    ("rules: a run's job is a typed watering's job at that minute", R, "    r.job = JSON.stringify([zone.id, at, 'hw']);\n", ""),
    ("rules: the join is stored on the report, from what one device holds", R, "      const r = report(made.zone, run, made.flow, addId);\n", "      const r = report(made.zone, run, made.flow, addId); r.job = (W.groups(next, 'run').find(g => g.chosen.zoneId === zone.id) || { id: r.job }).id;\n"),
    ("rules: Undo takes the typed watering a run joined", R, "undo: { ...next, voids: { ...next.voids, ...Object.fromEntries(added.map(r => [r.id, true])) } } };", "undo: { ...next, voids: { ...next.voids, ...Object.fromEntries(added.map(r => [r.id, true])) }, cancelled: Object.fromEntries(W.groups(next, 'run').filter(g => g.reports.some(x => added.includes(x))).map(g => [g.id, true])) } };"),
    ("rules: Undo leaves the run in the records", R, "voids: { ...next.voids, ...Object.fromEntries(added.map(r => [r.id, true])) } } };", "voids: { ...next.voids } } };"),
    ("rules: a start never seen running is offered as water applied", R, "if (run.confirmed === false) out.unseen.push({ run, zone });\n      else if (zone)", "if (zone)"),
    ("rules: a run cut short is Completed", R, "const short = run.planned > 0 && run.seconds < run.planned - 30;", "const short = false;"),
    ("rules: the flow worked for its day is dropped", R, "    if (flow) r.flow = flow;\n", ""),
    ("rules: any number of minutes is sent", R, "if (!Number.isFinite(m) || m < 1 || m > 240) throw", "if (false) throw"),
    ("houses: a friend's farm reads the owner's greenhouses", W, "if (method !== 'GET' || url.pathname.startsWith('/f/')) return", "if (method !== 'GET') return"),
    ("houses: any method reaches the Houses Worker", W, "if (method !== 'GET' || url.pathname.startsWith('/f/')) return", "if (url.pathname.startsWith('/f/')) return"),
    ("houses: any address is passed on by its name", W, "Object.hasOwn(HOUSE_READS, path) ? HOUSE_READS[path] : null;", "HOUSE_READS[path] || path.slice(8);"),
    ("houses: the whole address is passed on", W, "  for (const name of ['house', 'date']) {", "  for (const name of url.searchParams.keys()) {"),
    ("houses: another service's error is shown as it is", W, "  } catch (_) {\n    answer = null;", "  } catch (error) {\n    answer = { ok: false, status: 400, error: error.message };"),
    ("houses: a refusal is given as a reading", W, "  if (answer.ok !== true) return json(", "  if (false) return json("),
    ("houses: a forecast that failed is given as a reading", W, "typeof answer.data !== 'object' || answer.data.error) return", "typeof answer.data !== 'object') return"),
    ("houses: a service that never answers is waited for", W, "await Promise.race([env.HOUSES.read(what, ask), late]);", "await (late.catch(() => {}), env.HOUSES.read(what, ask));"),
    ("houses: a season of any length is asked for", W, " && Date.parse(ask.to) - Date.parse(ask.from) < 366 * 864e5", ""),
    ("houses: a season from another house is given", W, "answer?.ok !== true || d?.house !== ask.house || d.from", "answer?.ok !== true || d.from"),
    ("houses: a season's day outside its dates is given", W, " && x.date >= ask.from && x.date <= ask.to && Array", " && Array"),
    ("houses: one not joined is an error on the status line", W, "    if (what === 'status') return json(200, { configured: false }, origin);\n", ""),
    ("history: a run closed on refresh is not written to D1", W, "    if (done.length) {\n      keptMonths.push(...await hwKeep(bucket, done));   // before the record: a run closed is in its month before the record forgets it was open\n    }", "    if (done.length) {\n      await hwKeep(bucket, done);\n    }"),
    ("history: a run stopped by command is not written to D1", W, "    if (done.length) {\n      keptMonths.push(...await hwKeep(env.PLAN, done));\n    }", "    if (done.length) {\n      await hwKeep(env.PLAN, done);\n    }"),
    ("history: a run closed twice keeps another length in D1 than in the monthly file", W, "      runs: savedRuns.filter(run => ids.has(run.id)),", "      runs,"),
    ("history: duplicate runs fail instead of staying one row", W, "'INSERT OR IGNORE INTO waterings '", "'INSERT INTO waterings '"),
    ("history: a failing or full database breaks the clocks", W, "  } catch (_) {\n    // a missing, full, slow or failing database changes nothing for the plan, the clocks or the monthly file\n    return false;\n  }", "  } catch (error) {\n    throw error;\n  }"),
    ("history: a slow database is waited for forever", W, "    return await Promise.race([guarded, late]);", "    return await (late.catch(() => {}), guarded);"),
    ("history: missed rows are not caught up on the minute's read", W, "try { await historyCatchUp(env, '', env.PLAN, Math.floor(Date.now() / 1000)); }", "try { /* skipped */ }"),
    ("history: closing a later run in the same month skips catching up missed runs", W, "        if (!advanced) {\n          await historyInsertRuns(env.HISTORY, farm, item.allRuns, now, ctl);", "        if (false) {\n          await historyInsertRuns(env.HISTORY, farm, item.allRuns, now, ctl);"),
    ("history: steady-state catch-up re-reads every monthly file", W, "const stale = files.filter(f => !f.etag || synced.get(f.month) !== f.etag);", "const stale = files;"),
    ("history: a D1 failure flag is treated as empty history", W, "if (!got || got.success === false || !Array.isArray(got.results))", "if (!got || !Array.isArray(got.results))"),
    ("history: a JS boolean is bound to D1 confirmed column", W, "    confirmed: run.confirmed === false ? 0 : 1,", "    confirmed: run.confirmed !== false,"),
    ("history: a friend farm reads the owner's waterings", W, "  return fm ? `farms/${fm[1]}/` : null;", "  return '';"),
    ("history: missing parentheses around zone OR leaks across farms", W, "    where.push('(zone = ? OR zone_id = ?)');", "    where.push('zone = ? OR zone_id = ?');"),
    ("history: voided waterings are returned in query results", W, "  const where = ['farm = ?', 'voided_at IS NULL'];", "  const where = ['farm = ?'];"),
    ("history: date-only to bound misses runs during that day", W, "    return { ok: true, value: endOfDay ? `${raw}T23:59:59.999Z` : `${raw}T00:00:00.000Z` };", "    return { ok: true, value: `${raw}T00:00:00.000Z` };"),
    ("history: D1 internal error message is leaked to caller", W, "  try {\n    got = await historyWait(() => env.HISTORY.prepare(sql).bind(...binds).all(), HISTORY.readTimeout);\n  } catch (_) {\n    return json(502, { error: 'The watering history database could not be read. Try again shortly.' }, origin);\n  }", "  try {\n    got = await historyWait(() => env.HISTORY.prepare(sql).bind(...binds).all(), HISTORY.readTimeout);\n  } catch (err) {\n    return json(502, { error: String(err && err.message || err) }, origin);\n  }"),
    ("history: backfill answers GET instead of POST only", W, "  if (path === '/history/backfill' && method === 'POST') {", "  if (path === '/history/backfill') {"),
    ("history: multi-batch insert drops runs after the first batch", W, "  for (let i = 0; i < rows.length; i += HISTORY.batch) {", "  for (let i = 0; i < Math.min(rows.length, HISTORY.batch); i += HISTORY.batch) {"),
    ("history: missing HISTORY binding crashes instead of 503", W, "async function historyList(env, farm, origin, url) {\n  if (!hasHistory(env)) {\n    return json(503, { error: 'No watering history database is bound to this service (HISTORY).' }, origin);\n  }", "async function historyList(env, farm, origin, url) {"),
    ("history: backfill reports agree true even when counts differ", W, "        if (fc !== dc) {\n          agree = false;\n        }", "        if (fc !== dc) {\n          /* ignored */\n        }"),
    ("history: inverted from/to bounds are accepted instead of 400", W, "  if (from.value && to.value && from.value > to.value) {\n    return json(400, { error: 'from must not be after to.' }, origin);\n  }", "  if (false) {\n    return json(400, { error: 'from must not be after to.' }, origin);\n  }"),
]
if mode == 'list':
    print(json.dumps({'node': len(FAULTS)})); sys.exit()
faults = [f for f in FAULTS if not words or any(w in f[0] for w in words)][int(os.environ.get('FROM', '0')):int(os.environ.get('TO', '999'))]

def failing(copy):
    out = []
    for cmd in (['node', str(copy / 'tools/hydrawise_worker_test.mjs')], ['node', str(copy / 'tools/houses_worker_test.mjs')], ['node', str(copy / 'tests/hydrawise_test.cjs')]):
        try: text = subprocess.run(cmd, capture_output=True, text=True, timeout=120).stdout
        except subprocess.TimeoutExpired: text = 'FAIL THE TEST STOPPED'
        out += [line[5:].split(' {')[0].split(' [')[0].strip() for line in text.splitlines() if line.startswith('FAIL ')]
        last = text.strip().splitlines()[-1] if text.strip() else ''
        if last.startswith('{'):
            try: out += [f if isinstance(f, str) else f.get('name', '?') for f in json.loads(last)['failed']]
            except Exception: out.append('THE TEST STOPPED WITHOUT A REPORT')
        elif ' passed' not in last: out.append('THE TEST STOPPED WITHOUT A REPORT')
    return out

def copy_of():
    copy = work / 'mut'; shutil.rmtree(copy, ignore_errors=True)
    for part in ('worker', 'tools', 'js'): shutil.copytree(repo / part, copy / part, ignore=shutil.ignore_patterns('node_modules', 'api', 'reader'))
    (copy / 'tests').mkdir(); shutil.copy(tests / 'hydrawise_test.cjs', copy / 'tests')
    return copy

already = failing(copy_of()); out = []
if already: print('with no fault in it the tests already fail: ' + '; '.join(already)[:400], flush=True)
for name, rel, a, b in faults:
    copy = copy_of(); src = (copy / rel).read_text(encoding='utf-8')
    if src.count(a) != 1:
        out.append({'fault': name, 'broken': True, 'caught': False}); print('BROKEN %s (%d places)' % (name, src.count(a)), flush=True); continue
    (copy / rel).write_text(src.replace(a, b), encoding='utf-8')
    seen = [x for x in failing(copy) if x not in already and not x.startswith('THE TEST STOPPED')]
    out.append({'fault': name, 'caught': bool(seen)}); print(('caught ' if seen else 'MISSED ') + name + ((' :: ' + seen[0][:90]) if seen else ''), flush=True)
print(json.dumps({'mode': mode, 'faults': len(out), 'caught': sum(o['caught'] for o in out), 'missed': [o['fault'] for o in out if not o['caught'] and not o.get('broken')], 'broken': [o['fault'] for o in out if o.get('broken')]}))
