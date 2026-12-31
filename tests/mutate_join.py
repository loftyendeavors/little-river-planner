"""Deliberate faults in the joining of two devices' plans as the page does it (S1c): the switch, the order of taking in, the plan's
line, a send whose answer was lost, undo after a taking-in, "Use mine". Each takes one rule or guard out of a copy of the code, and
a named line of a check must then fail where it passed before. (The join rules themselves are tests/mutate_merge.py.)

usage: python3 -I mutate_join.py <app-dir> <repo-dir> <scratch-dir> <tests-dir> [node | page | itself | list] [words...]     env FROM=, TO= to run a part

node faults (seconds each) are put into js/sync.js or js/snapshots.js and run against tools/sync_client_test.mjs and
tests/snaps_test.cjs. page faults (a minute or two each) are put into a copy of the app folder and run against
tests/join_check.py in two real browsers; itself faults the same way, against tests/itself_check.py. list: how many faults there are of each kind, and nothing else.
"""
import json, os, shutil, signal, subprocess, sys, time
app, repo, scratch, tests = sys.argv[1:5]
mode = sys.argv[5] if len(sys.argv) > 5 else 'node'; words = [w.lower() for w in sys.argv[6:]]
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

# (the rule or guard taken out, file, as it is, as the fault has it, words of the line that must fail)
NODE = [
  ('itself: a farm that saves itself still asks', 'js/sync.js', "const itself = () => cfg.itself >= 1;", "const itself = () => false;", 'saves itself on every device'),
  ('itself: every farm saves itself, whatever the service says', 'js/sync.js', "const itself = () => cfg.itself >= 1;", "const itself = () => true;", 'the farm at the root does not save itself'),
  ('itself: a page opened with no signal has forgotten that the farm saves itself', 'js/sync.js', "try { cfg = JSON.parse(store.get() || '{}') || {}; }", "try { cfg = JSON.parse(store.get() || '{}') || {}; delete cfg.itself; }", 'a page opened then still knows'),
  ('itself: the plan from before the first join is not kept by name', 'js/sync.js', "first: !cfg.join && !cfg.firstKept", "first: false", 'before its first join'),
  ('itself: it is kept by name before every join', 'js/sync.js', "      if (got && got.kept) keep({ firstKept: true });\n", "", 'before its first join'),
  ('itself: two plans that cannot be joined are asked about', 'js/sync.js', "itself() && st.apart && await standAside()", "false", 'the cloud\'s is open and this device\'s was kept whole first'),
  ('itself: a join that may work at the next try replaces the plan here', 'js/sync.js', "itself() && st.apart && await standAside()", "itself() && await standAside()", 'could not be made this time replaces nothing'),
  ('itself: a database that did not answer is taken for one that holds nothing', 'js/sync.js', "      if (st.keptOff) return false;\n      try { const n = await answered(kept.note()); return !n || n.etag !== cfg.base; } catch (_) { return false; }", "      return true;", 'a database that does not answer'),
  ('itself: a change made while the plan is kept is replaced with it', 'js/sync.js', "host.mode() !== 'plan' || host.key() !== key || host.loads() !== loads", "host.mode() !== 'plan' || host.loads() !== loads", 'a change made while the plan was being kept is not lost'),
  ('itself: a plan is set aside while the page is in use', 'js/sync.js', "typeof host.aside !== 'function') return false;\n      if (busy()) return wait();\n", "typeof host.aside !== 'function') return false;\n", 'while the page is in use nothing is set aside'),
  ('itself: a plan that would not open is set aside for again at every look', 'js/sync.js', "if (st.refused === etag || typeof host.aside", "if (typeof host.aside", 'won\'t open leaves this device\'s open'),
  ('itself: the plan here is replaced though it could not be kept', 'js/sync.js', "      if (!name) { st.joinNote", "      if (false) { st.joinNote", 'can\'t be kept as a version is never replaced'),
  ('itself: a loaded plan is taken for an edited one once the page has been opened again', 'js/sync.js', "cfg.opened !== undefined && cfg.opened !== openedAt()", "false", 'has been closed and opened'),
  ('itself: when the plan was opened is not noted as it is sent', 'js/sync.js', "savedAt: p.savedAt, line, opened, sent: null", "savedAt: p.savedAt, line, sent: null", 'a loaded plan that was sent is the farm'),
  ('itself: a farm photo changed on both devices is written over', 'js/sync.js', "if (itself() && localMapKey && (", "if (false && localMapKey && (", 'a farm photo changed on both devices'),
  ('itself: a photo added again is not the one chosen', 'js/sync.js', "} else if (had.key === localMapKey && !(added > (had.added || ''))) apart = had;", "} else if (had) apart = had;", 'a photo added again on one of them'),
  ('itself: the same photo added again is not a choice', 'js/sync.js', "had.key === localMapKey && !(added > (had.added || ''))", "had.key === localMapKey", 'the same photo added again on a device'),
  ('itself: the photo both had before is not a choice', 'js/sync.js', "(cfg.mapApart || (mapChangedHere && mapChangedRemote))", "(mapChangedHere && mapChangedRemote)", 'put back on one of them, is the one chosen'),
  ('itself: the photo both had before, put back on the other device, is written over', 'js/sync.js', "(cfg.mapApart || (mapChangedHere && mapChangedRemote))", "((mapChangedHere || cfg.mapApart) && mapChangedRemote)", 'put back on the other device, is not written over'),
  ('itself: the photo both had before, put back here, is replaced a look later', 'js/sync.js', "      if (apart) change.extrasKey = null;", "      if (false) change.extrasKey = null;", 'put back here just as the other device sent another'),
  ('itself: a change stored as the next one was sent is sent over it', 'js/sync.js', " && !wentOn(sent)) {", ") {", 'still being stored stays in the account'),
  ('itself: two farm photos that are alike count as two', 'js/sync.js', "alike = (apart || had).theirs === localMapKey;", "alike = false;", 'whose answer was lost'),
  ('itself: the farm\'s own plan loaded again counts as another', 'js/sync.js', "if (own) st.loads = host.loads();", "", 'the same plan loaded again'),
  ('itself: a change made while a newer plan waits asks which to keep', 'js/sync.js', "if (st.status === 'newer' && !itself()) {", "if (st.status === 'newer') {", 'while a newer plan waits asks nothing'),
  ('a device left on "Ask me" joins all the same', 'js/sync.js', "mode === 'plan' && joins() && !superseded() && await takeIn()", "mode === 'plan' && !superseded() && await takeIn()", 'on a device left on "Ask me"'),
  ('the switch is not acted on when it is turned on', 'js/sync.js', "return on && configured() ? run('join') : Promise.resolve(info());", "return Promise.resolve(info());", 'the plan that waited for the choice is joined at once'),
  ('the switch is not kept in the browser', 'js/sync.js', "keep({ join: on ? true : null }); st.joinNote = ''; emit();", "cfg.join = !!on; st.joinNote = ''; emit();", 'turned off again, it asks again'),
  ('a plan of another line is fetched and joined', 'js/sync.js', "      if (lineOf(st.cloud && st.cloud.meta) !== (cfg.line || null)) return no('A whole plan was put in the cloud on another device (a backup or a snapshot loaded, or one plan kept over another). Whole plans are not joined.', true);\n", "", 'starts a new line, and is never joined'),
  ('a whole plan sent starts no new line', 'js/sync.js', "line = whole ? newLine() : cfg.line || null;", "line = cfg.line || null;", 'starts a new line, and is never joined'),
  ('a plan opened from the cloud does not bring its line', 'js/sync.js', "line: typeof meta.line === 'string' ? meta.line : null, sent: null, crewKey: null, ...photos.etags", "sent: null, crewKey: null, ...photos.etags", 'takes its line'),
  ('changes are taken in while the page is busy', 'js/sync.js', "      if (busy()) return wait();\n      const start = await keptPlan();", "      const start = await keptPlan();", 'while something is being dragged'),
  ('a joined plan that could not be saved is asked about instead of stopping', 'js/sync.js', "if (got && got.stop) {", "if (false) {", 'cannot be saved here is not noted and not sent'),
  ('after a join the browser notes itself in step with a plan it does not hold', 'js/sync.js', "key: got.same ? got.key : 'joined:' + etag,", "key: got.key,", 'both changed: the two plans are joined'),
  ('what was taken in is not said', 'js/sync.js', "if (typeof host.taken === 'function') host.taken(", "if (false) host.taken(", 'what was taken in is said'),
  ('the cloud moved again while a joined plan was on its way: the page asks', 'js/sync.js', "if (joins() && cfg.base && (!behind || itself())) { set('joining'); schedule('join', 200); } else if", "if", 'the join is set to be made again'),
  ('a send on its way is not noted', 'js/sync.js', "      keep({ sent: { savedAt: p.savedAt, key: p.key, bytes: p.text.length, line, opened, ...(was ? { n: was.n, stored: was.ok || !!(stored() || {}).ok } : {}) } });   // before the request: should its answer be lost, the next look knows this send again\n", "", 'known as this browser\'s own send'),
  ('a send whose answer was lost is taken for another device\'s plan', 'js/sync.js', "m.device === host.device() && m.savedAt === sent.savedAt && m.bytes === sent.bytes && !wentOn(sent)) {", "false) {", 'known as this browser\'s own send'),
  ('the plan from before a send whose answer was lost is sent over it', 'js/sync.js', "      if (without(sent)) behind = true;", "      if (itself() && without(sent)) behind = true;", 'opened again without it, the page asks'),
  ('what is noted of a send whose answer was lost is not put right', 'js/sync.js', "      if (sent.stored === undefined) return;", "      if (!itself() || sent.stored === undefined) return;", 'had heard of that send before it was closed'),
  ('a change stored on the plan from before a lost send counts as that send stored', 'js/sync.js', "cfg.sent.stored === false && cfg.sent.savedAt !== began.sent ?", "cfg.sent.stored === false ?", 'and the page closed once more'),
  ('a plan stored while it was packed for the trip counts as one that never was', 'js/sync.js', "stored: was.ok || !!(stored() || {}).ok }", "stored: was.ok }", 'stored only while it was packed'),
  ('a plan stored after its answer was lost counts as one that never was', 'js/sync.js', "      if (sent) keep({ sent: { ...sent, stored: true } });\n", "", 'stored only after its answer was lost'),
  ('a plan stored after the account was heard to have it counts as one that never was', 'js/sync.js', "      if (!before) noted = true;\n", "", 'stored only after the account was heard to have it'),
  ('a device that joins does not say the planner\'s number', 'js/sync.js', "...(joins() || cloudKnows() ? { m: KNOWS } : {})", "...{}", 'the joined plan says it is one'),
  ('every page says the planner\'s number, joining or not', 'js/sync.js', "...(joins() || cloudKnows() ? { m: KNOWS } : {})", "m: KNOWS", 'where no device is set to join'),
  ('a page of this build that had not seen the number is told to reload', 'js/sync.js', "if (m <= KNOWS && m > cloudKnows()) { st.cloud = there; set('checking'); schedule('recheck', 50); return; }", "", 'is not told to reload'),
  ('a device that joins does not say the number until it has a change to send', 'js/sync.js', "else if (act === 'in-step' && mode === 'plan' && joins() && (cfg.v || 0) >= 3 && cloudKnows() < KNOWS) await push(cfg.base);", "else if (false) await push(cfg.base);", 'says the planner\'s number at once'),
  ('a plan that carries no planner\'s number is joined', 'js/sync.js', "      if (cloudKnows() < KNOWS) return no('The cloud’s plan was sent by an older planner, which does not say whether it is a whole plan loaded there. Reload the planner on the other device.');\n", "", 'carries no planner\'s number is never joined'),
  ('a whole plan loaded here during the fetch is joined', 'js/sync.js', "      if (loadedSince()) return no('A whole plan was loaded here while the cloud’s was being fetched. Whole plans are not joined.', true);   // asked again after the waits\n", "", 'loaded here while the cloud\'s was being fetched'),
  ('a page no longer idle when the joined plan is ready: the page asks which plan to keep', 'js/sync.js', "        if (got && got.later) return wait();", "", 'a window opened while the plans were being joined'),
  ('a busy page asks the cloud every moment', 'js/sync.js', "      if (reason === 'join' && st.status === 'joining' && busy() && (joins() || !overdue())) { schedule('join', timing.idle); return Promise.resolve(info()); }", "", 'the cloud is not asked again'),
  ('a joined plan sent late is sent as an ordinary one', 'js/sync.js', "      joined = joined || String(cfg.key || '').startsWith('joined:');", "", 'sent as a joined plan when the connection is back'),
  ('the plans kept before a taking-in push the start-of-day snapshots out', 'js/snapshots.js', "all.filter(s => s.auto && !s.join && !stays(s)).slice(KEEP_AUTO)", "all.filter(s => s.auto && !stays(s)).slice(KEEP_AUTO)", 'kept apart from the 20'),
  ('itself: the starts of the days go with the newest 20', 'js/snapshots.js', "s.season && !short && /^day:/", "false && /^day:/", 'the start of every day stays all season'),
  ('itself: the season\'s days stay on every farm', 'js/snapshots.js', "s.season && !short && /^day:/", "!short && /^day:/", 'on any other farm are thinned as before'),
  ('itself: the hours of one day only', 'js/snapshots.js', "s.season && !short ? SEASON_HOURS : JOIN_HOURS", "JOIN_HOURS", 'each hour of the last two days'),
  ('of the plans kept before a taking-in only the newest five stay', 'js/snapshots.js', "if (s.at >= since(s) && !hours.has(hour)) { hours.add(hour); keep.add(s.id); }", "", 'the first of each hour'),
  ('the plans kept before a taking-in are never thinned', 'js/snapshots.js', "...joins.filter(s => !keep.has(s.id))];", "];", 'the newest 5 stay'),
  ('a snapshot from another farm uploads into this farm', 'js/snapshots.js', "    return record.space === space;", "    return true;", 'uploads to this farm only'),
  ('a partial snapshot is uploaded to the cloud', 'js/snapshots.js', "    if (String(record.key || '').startsWith('partial:')) return false;\n", "", 'partial snapshot never uploads'),
]
ITSELF = [
  ('itself: what both changed is forgotten when the page is opened again', 'js/appsave.js', "        if (rows.length) root.localStorage.setItem(APART", "        if (false) root.localStorage.setItem(APART", 'still there after the page is opened again'),
  ('itself: a second taking-in puts the first one\'s rows out', 'js/appsave.js', "[...rows, ...had].slice(0, APART_MOST)", "rows", 'a second taking-in'),
  ('itself: a value changed again since is still asked about', 'js/appsave.js', "      return r.item && same(now, plain(r.item.mine)) ? { ...r, item: null, used: true } : null;", "      return r.item && same(now, plain(r.item.mine)) ? { ...r, item: null, used: true } : r;", 'changed again since'),
  ('itself: Done is forgotten when the page is opened again', 'js/appsave.js', "try { root.localStorage.removeItem(APART); } catch (_) { /* nothing was kept */ }", "", 'Done takes it off the list for good'),
  ('itself: a plan set aside is not said', 'js/appsave.js', "aside: setAside, asided: sayAside,", "aside: setAside, asided: () => {},", 'and Loose ends says so'),
  ('itself: the page does not say when its plan was opened as a whole one', 'js/appsave.js', "opened: () => openedAt(state.plan), ", "", 'with no signal the phone waits'),
  ('itself: going back opens a whole plan', 'js/appsave.js', "      if (step) return goBack(row, text);\n", "", 'nobody was asked, nothing was set aside'),
  ('itself: going back keeps nothing first', 'js/appsave.js', "if (!wholeOf(await snapshot(`Before going back to", "if (false && !wholeOf(await snapshot(`Before going back to", 'the plan from before it is kept'),
  ('itself: Undo of a going back puts the whole plan back', 'js/app.js', "const plan = carriedOn(step.back.after, step.back.before);", "const plan = step.back.before;", 'the phone\'s record stays through both'),
  ('itself: a field left empty by an edit is a difference from the version', 'js/appsave.js', "const now = JSON.parse(JSON.stringify(plan)), back", "const now = plan, back", 'gone back to at once'),
  ('itself: no start of an hour is kept', 'js/appsave.js', "if (snapHour === hour || !savesItself()) return;", "return;", 'at the start of each hour with a change'),
  ('itself: with no room for a season nothing new is kept', 'js/snapshots.js', "if (!(await prune(true))) throw error; await put();", "throw error;", 'no room for the season drops back'),
  ('itself: going back takes out what was picked, read and sold since', 'js/merge.js', "held = parted(own(now), 'lrfNext')[1] || {}", "held = { crew: own(now).crew }", 'leaves every harvest, sale, reading'),
  ('itself: going back reads what the crew sent once more', 'js/merge.js', "if (sent !== undefined && out.crew === undefined) out.crew = sent;", "out.crew = sent;", 'doesn\'t come by itself again'),
  ('itself: going back judges whether the plan is as it was by the version alone', 'js/appsave.js', "same: M.same(M.bare(back.plan), M.bare(now))", "same: M.same(M.bare(then), M.bare(now))", 'the plan is already as it was'),
  ('itself: a page opened later in the day keeps no start of the hour', 'js/appsave.js', "Promise.resolve(opening).then(() => snapshot('Start", "if (!opening) Promise.resolve(opening).then(() => snapshot('Start", 'a page opened later in the day'),
  ('itself: the first change of a day keeps the plan twice', 'js/appsave.js', "{ auto: true, join: true, skipSame: true, why: 'hour:'", "{ auto: true, join: true, why: 'hour:'", 'the same plan is kept once'),
  ('itself: a version does not say that it is a season\'s', 'js/snapshots.js', "...(info.season && info.auto ? { season: true } : {}), ", "", 'stay when the browser signs out'),
  ('itself: every farm\'s versions are a season\'s', 'js/snapshots.js', "...(info.season && info.auto ? { season: true } : {}), ", "...(info.auto ? { season: true } : {}), ", 'neither marked nor packed'),
  ('itself: the choice of each device is still shown', 'js/backupui.js', "c.itself ? null : h('div.np-sync-row', h('b', 'When two", "h('div.np-sync-row', h('b', 'When two", 'has nothing to choose'),
  ('itself: the older plan is not replaced where no version of it can be kept', 'js/appsave.js', "may: o.may, older: o.older, image:", "may: o.may, image:", 'takes the account\'s plan over its own older one'),
  ('itself: a change this device can\'t keep is said to be kept', 'js/appsave.js', "(store.failing || st.backend === 'memory')", "false", 'with no room in either store'),
  ('itself: no room for another device\'s changes is said to be no signal', 'js/appsave.js', "      if (c.unfit && !isSample()) return", "      if (false) return", 'that this one has no room for'),
  ('itself: no signal is not said', 'js/appsave.js', "      if (!unreached || isSample()) return { quiet: true };", "      return { quiet: true };", 'no signal: one calm line'),
  ('itself: a service that has failed for a day still counts as no signal', 'js/appsave.js', ">= DAY) return", ">= 1e15) return", 'a service that has not answered for a day'),
  ('itself: a sign-in that has ended is not said', 'js/appsave.js', "      if (c.status === 'signin') return { text", "      if (false) return { text", 'a sign-in that has ended'),
]
PAGE = [
  ('an Undo after a join leaves the extra trays the join made', 'js/appsave.js', "for (const step of state.undo) step.joined = true;", "", 'and an Undo of the extras then takes all of them out'),
  ('a joined plan keeps the extra trays of weeks a kitchen no longer takes', 'js/appsave.js', "if (settled !== core) { core = settled; same = false; }", "", 'extra bench trays added on one device'),
  ('page: a device on "Ask me" takes in a run planned on the other', 'js/sync.js', "mode === 'plan' && joins() && !superseded() && await takeIn()", "mode === 'plan' && !superseded() && await takeIn()", 'the phone set to "Ask me"'),
  ('page: a run of successions added on both devices is kept twice', 'js/merge.js', "    for (const rec of m) {\n      if (T.has(rec.id)) continue;", "    for (const rec of m) {\n      if (T.has(rec.id) && S.has(rec.id)) continue;", 'the same run of successions added on both devices'),
  ('page: the last picking taken back on one device loses a new one recorded on the other (#739)', 'js/merge.js', "    return alike(pat).some(p => EMPTIED.has(p)) ? [] : v;\n", "    return v;\n", 'every picking taken back on one device while the other records a new one'),
  ('page: the switch turns on without a snapshot or a backup', 'js/backupui.js', "        const snap = await App.snapshot(`Before joining plans from two devices, ${UI.day(new Date())}`);\n        if (!snap) why = 'The plan could not be kept first, so nothing was turned on.';\n        else if (!(await App.exportBackup())) why = 'The copy was not saved, so nothing was turned on.';\n", "", 'a named snapshot is taken and a backup file downloaded first'),
  ('page: the switch turns on though the backup file was not saved', 'js/backupui.js', "        else if (!(await App.exportBackup())) why = 'The copy was not saved, so nothing was turned on.';\n", "        else await App.exportBackup();\n", 'when the backup file cannot be saved'),
  ('page: the choice of how two plans meet is two buttons again (L3)', 'js/backupui.js', "h('div.np-seg', { id: 'syncJoin'", "h('span', { id: 'syncJoin'", 'the choice is one switch'),
  ('page: the switch turns on without asking', 'js/backupui.js', "      if (!ok) return false;\n      switching = true; drawSync();", "      switching = true; drawSync();", 'Cancel leaves it off'),
  ('app: the plan that was here is not kept before changes are taken in', 'js/appsave.js', "      if (!before) return { ok: false, why: 'The plan here could not be kept first", "      if (false) return { ok: false, why: 'The plan here could not be kept first", 'cannot be kept first'),
  ('snapshots: a plan kept packed cannot be read back', 'js/snapshots.js', "    try { return new TextDecoder().decode(await viaStream(body.gz, new DecompressionStream('gzip'))); } catch (_) { return null; }", "    return null;", 'that snapshot reads back as the plan'),
  ('app: a plan sent again as it was is taken in like a change, with a snapshot of its own', 'js/appsave.js', "      if (r.same && !r.taken.any) return { ok: true, same: true, key: contentKey(plan), taken: r.taken, report: r.report, twice: 0 };\n", "", 'kept as a snapshot before anything is taken in'),
  ('app: a joined plan that is not saved leaves the joined records beside the old plan', 'js/appsave.js', "        catch (error) { shared.store.save(state.plan); if (!(await putBack())) return lost; return { ok: false, stop: true,", "        catch (error) { shared.store.save(state.plan); return { ok: false, stop: true,", 'the records kept beside the plan are as they were'),
  ('app: the records beside the plan are not taken in', 'js/appsave.js', "            await shared.store.saveBlob('attic', text); core = { ...core, lrfNext: { ...core.lrfNext, attic: 'cloud' } };\n", "", 'still there after the page is opened again'),
  ('app: interrupted: what was kept since is left as it was before the join', 'js/appsave.js', "            if (wasNew) await shared.store.saveBlob('attic-new', JSON.stringify(since));\n", "", 'what it had kept before the join is not read over it'),
  ('app: interrupted: records beside the plan that cannot be read are taken for none', 'js/appsave.js', 'await loadExtras(); } catch (error) { return { ok: false, why: `The records kept beside the plan could not be read', 'await loadExtras(); } catch (error) { if (false) return { ok: false, why: `The records kept beside the plan could not be read', 'cannot be read, nothing is joined'),
  ('app: interrupted: busy after the save, the joined records stay beside the old plan', 'js/appsave.js', '        if (loaded() || !idle()) { shared.store.save(state.plan); if (!(await putBack())) return lost; return (loaded() &&', '        if (loaded() || !idle()) { shared.store.save(state.plan); return (loaded() &&', 'the page turned busy just as the joined plan was saved'),
  ('app: interrupted: busy after the save, the joined plan stays stored under the old one', 'js/appsave.js', '        if (loaded() || !idle()) { shared.store.save(state.plan); if (!(await putBack())) return lost; return (loaded() &&', '        if (loaded() || !idle()) { if (!(await putBack())) return lost; return (loaded() &&', 'the page turned busy just as the joined plan was saved'),
  ('app: interrupted: changed during the save, the joined records stay beside the plan', 'js/appsave.js', '        if (state.plan !== plan) { shared.store.save(state.plan); if (!(await putBack())) return lost; continue; }', '        if (state.plan !== plan) { shared.store.save(state.plan); continue; }', 'the plan changed here as the joined plan was saved'),
  ('app: interrupted: changed as the records were written, they are not put back', 'js/appsave.js', '        if (state.plan !== plan) { if (!(await putBack())) return lost; continue; }\n        try { await shared.store.saveNow(core); }', '        if (state.plan !== plan) { continue; }\n        try { await shared.store.saveNow(core); }', 'the plan changed here as the records beside it were written'),
  ('app: records the join left empty are not taken as a change', 'js/appsave.js', "        newAttic = text !== JSON.stringify({ ...had, varieties: { ...(had.varieties || {}), ...extras.varieties } });", "        newAttic = text !== JSON.stringify({ ...had, varieties: { ...(had.varieties || {}), ...extras.varieties } }) && Object.keys(attic.rest || {}).length > 0;", 'the record the other device took out is gone here too'),
  ('app: taking in empties undo', 'js/appsave.js', "        state.redo.length = 0; state.last = null;\n        rebuild(); Thumbs.index(state.plan);", "        state.redo.length = 0; state.undo.length = 0; state.last = null;\n        rebuild(); Thumbs.index(state.plan);", 'undo and what was selected are kept'),
  ('app: changes are taken in with a window open', 'js/appsave.js', "&& !document.querySelector('dialog[open]:not(#syncDlg)') && !halfTyped()", "&& !halfTyped()", 'with a window open on the page nothing is taken in'),
  ('app: what was taken in is not said', 'js/appsave.js', "    if (line || rows.length || twice) toast(", "    if (false) toast(", 'says what was taken in'),
  ('app: undo puts a record back whole though another device has changed it', 'js/app.js', "    if (step.ops.every(op => alike(now(op), left(op)))) return { ops: step.ops, kept: 0 };", "    if (step.ops.length) return { ops: step.ops, kept: 0 };", 'takes out only what the step changed'),
  ('page: no strip when something was changed on both devices', 'js/backupui.js', "told = App.state.ready && !c.itself && !!j && j.rows.length > 0 && c.status !== 'conflict' && !c.offer,", "told = false,", 'a strip says something was changed on both devices'),
  ('app: "Use mine" leaves the other device\'s value', 'js/appsave.js', "    const done = commit('Used this device’s value', ops);", "    const done = true;", 'puts this device\'s value back'),
  ('app: undo leaves a batch the other device changed, though the demand plan no longer lists its week', 'js/app.js', "      for (const [op, is] of made) if ((alike(is, left(op)) || (records && !Trays.locked(plan, is, records))) && !listed(is)) ops.push({ ...op, after: is }); else kept++;", "      for (const [op, is] of made) if (alike(is, left(op)) && !listed(is)) ops.push({ ...op, after: is }); else kept++;", 'the week goes from the demand plan and its batches with it'),
  ('app: undo takes out a batch it made as made, though the plan still lists its week', 'js/app.js', "if ((alike(is, left(op)) || (records && !Trays.locked(plan, is, records))) && !listed(is))", "if (alike(is, left(op)) || (records && !Trays.locked(plan, is, records) && !listed(is)))", 'the week this device added keeps every batch'),
  ('app: undo reads no work in the records kept beside the plan', 'js/app.js', "(records && !Trays.locked(plan, is, records))", "!Trays.locked(plan, is)", 'the one with a harvest kept beside the plan stays'),
  ('app: the Delete key removes a batch that follows a demand plan', 'js/appplace.js', "    if (kept.length && !free.length) return refuse(", "    if (false) return refuse(", 'the Delete key on a batch that follows a weekly demand plan'),
  ('app: this device\'s own notes about its plan are taken from the joined file', 'js/appsave.js', "      for (const key of Object.keys(mine)) if (!OWN_KEYS.includes(key)) note[key] = mine[key];\n", "", 'what this device notes for itself'),
  ('page: one picking recorded on both devices stands twice', 'js/merge.js', "settleHarvests(ctx, start, mine, theirs, settlePickings(ctx, start, mine, theirs, plan))", "settleHarvests(ctx, start, mine, theirs, plan)", 'one picking recorded on both devices before either saw the other is counted once here'),
  ('page: a picking recorded on both devices is not among what differed', 'js/appsave.js', "      else if (x.kind === 'picked-twice') {", "      else if (x.kind === 'picked-twice-not') {", 'and the page says both'),
  ('page: the two amounts of a picking kept twice are not said', 'js/appsave.js', "(here ${here}; there ${there})", "", 'and the page says both'),
  ('page: the amounts of a picking kept twice are said in whole numbers', 'js/appsave.js', "`${UI.num(a.marketable, 3)} marketable, ${UI.num(a.culls, 3)} culls`", "`${UI.num(a.marketable)} marketable, ${UI.num(a.culls)} culls`", 'and the page says both'),
]
if mode == 'list': print(json.dumps({'node': len(NODE), 'page': len(PAGE), 'itself': len(ITSELF)})); sys.exit(0)

def failed_lines(out):
    """The names of the lines a check failed, from its own report; None when it gave none."""
    i = out.rfind('{"passed"')
    if i >= 0:
        try: return [str(x) for x in json.loads(out[i:].split('\n')[0])['failed']]
        except Exception: return None
    if ' passed' not in out: return None
    return [l[5:].strip() for l in out.splitlines() if l.startswith('FAIL ')]   # the sync client's test prints its lines and a count
def copy():
    work = os.path.join(scratch, 'fault'); shutil.rmtree(work, ignore_errors=True)
    if mode == 'node':
        shutil.copytree(os.path.join(app, 'js'), os.path.join(work, 'js'))
        shutil.copytree(os.path.join(repo, 'worker'), os.path.join(work, 'worker')); shutil.copytree(os.path.join(repo, 'tools'), os.path.join(work, 'tools'), ignore=shutil.ignore_patterns('reader', '*.py'))
    else:
        shutil.copytree(app, work)
    return work
def run(work):
    """Every line that failed, and whether each check gave a report at all."""
    if mode == 'node':
        runs = [alone(['node', os.path.join(tests, 'snaps_test.cjs'), work], 120)[0], alone(['node', os.path.join(work, 'tools', 'sync_client_test.mjs'), os.path.join(work, 'js'), os.path.join(os.path.dirname(app), 'old', 'js')], 300)[0]]
    else:
        runs = [alone([sys.executable, '-I', os.path.join(tests, 'itself_check.py' if mode == 'itself' else 'join_check.py'), work, os.path.join(scratch, 'fault-shots'), repo], 600)[0]]
    got = [failed_lines(out) for out in runs]
    return [name for names in got for name in (names or [])], all(names is not None for names in got)
STOPS = ('the test ran to its end', 'the check ran to its end')   # a check that only stops has named no line: that is not a catch

faults = [f for f in {'node': NODE, 'itself': ITSELF}.get(mode, PAGE) if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get('FROM', '0')):int(os.environ.get('TO', '999'))]
caught, missed, broken, already = [], [], [], None
if faults:
    # What the checks do with no fault in them, which is looked at first: a line that fails then can catch nothing, and a check that gives no report can catch nothing at all.
    names, ran = run(copy())
    if not ran: print('with no fault in it a check gives no report: nothing can be shown to be caught', flush=True)
    else:
        already = set(names)
        if names: print('with no fault in it the check already fails, so these lines catch nothing: ' + '; '.join(names)[:700], flush=True)
for n, (what, rel, now, fault, line) in enumerate(faults):
    work = copy(); path = os.path.join(work, rel); src = open(path, encoding='utf-8').read()
    if src.count(now) != 1:
        broken.append(what); print('BROKEN %d: %s -> the text to change is there %d times' % (n, what, src.count(now)), flush=True); continue
    open(path, 'w', encoding='utf-8').write(src.replace(now, fault))
    names, _ = run(work)
    hit = [x for x in names if line.lower() in x.lower() and already is not None and x not in already and not x.startswith(STOPS)]
    (caught if hit else missed).append(what)
    print(('caught ' if hit else 'MISSED ') + '%d: %s -> ' % (n, what) + (hit[0][:140] if hit else 'failed lines: %s' % names[:4]), flush=True)
print(json.dumps({'mode': mode, 'faults': len(caught) + len(missed) + len(broken), 'caught': len(caught), 'missed': missed, 'broken': broken}, ensure_ascii=False))
