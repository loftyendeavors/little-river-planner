"""Deliberate faults in what keeps two windows of one browser from losing a change, and a stored plan that is behind from being
sent: each takes one guard out of a copy of the code, and a named line of a check must then fail where it passed before.

usage: python3 -I mutate_windows.py <app-dir> <repo-dir> <scratch-dir> <tests-dir> [node | page | list] [words...]     env FROM=, TO= to run a part

node faults (seconds each) are put into js/store.js or js/sync.js and run against tests/store_test.cjs and
tools/sync_client_test.mjs. page faults (under a minute each) are put into a copy of the app folder and run against
tests/two_windows_check.py in a real browser. list: how many faults there are of each kind, and nothing else.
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

# (the guard taken out, file, as it is, as the fault has it, words of the line that must fail)
NODE = [
  ('a page told of a write it has already read stops all the same: a reload after a change leaves the window read-only', 'js/store.js',
   " && countNow() !== count) stop('changed'); });", ") stop('changed'); });", 'told of a write it has already read'),
  ('a page that finds the lock taken gives up at once: a reload can leave the one window read-only', 'js/store.js',
   "              if (!lock && ++tries < AGAIN && Date.now() - started < RETRY_MS) {\n                retry = setTimeout(ask, 150);\n                return undefined;\n              }", "", 'still letting go of the lock'),
  ('a throttled background tab ignores elapsed wall-clock time while retrying the lock', 'js/store.js',
   "if (!lock && ++tries < AGAIN && Date.now() - started < RETRY_MS)",
   "if (!lock && ++tries < AGAIN)",
   'throttled background tab stops retrying after 1.5 s'),
  ('a lock timeout leaves the window writable instead of failing closed', 'js/store.js',
   "        wait = setTimeout(() => {\n          if (settled) return;\n          stop('window');\n          go();\n        }, 3000);",
   "        wait = setTimeout(go, 3000);",
   'a lock that never answers fails closed'),
  ('a non-force folder save queued behind a forced overwrite drops force', 'js/folder.js',
   "const force = !!(options.force || (st.queued && st.queued.options && st.queued.options.force));",
   "const force = !!options.force;",
   'a non-force save queued behind a forced overwrite keeps force'),
  ('a queued folder save resolves immediately instead of waiting for its write', 'js/folder.js',
   "    if (st.busy) {\n      return new Promise(resolve => {\n        const force = !!(options.force || (st.queued && st.queued.options && st.queued.options.force));\n        const waiters = st.queued ? [...st.queued.waiters, resolve] : [resolve];\n        st.queued = { make, options: { ...options, ...(force ? { force: true } : {}) }, waiters };\n      });\n    }",
   "    if (st.busy) { st.queued = { make, options, waiters: [] }; return { queued: true }; }",
   'a queued folder save waits for its write'),
  ('an external write within the same second slips past the lastModified guard', 'js/folder.js',
   "      if (handle && !options.force) {",
   "      const modified = handle ? (await handle.getFile()).lastModified : null;\n      if (handle && !options.force && (!st.wrote || modified !== st.wrote.modified)) {",
   'a file changed within the same second triggers a conflict instead of being overwritten'),
  ('an unstamped folder plan replaced in the same second misses the stamp check', 'js/folder.js',
   "const sameFile = (there, wrote) => !!(there && wrote && !there.broken && there.stamp === wrote.stamp && (wrote.savedAt ? there.savedAt === wrote.savedAt : !there.savedAt));",
   "const sameFile = (there, wrote) => !!(there && wrote && !there.broken && (wrote.savedAt ? there.savedAt === wrote.savedAt : true));",
   'an unstamped file replaced in the same second triggers a conflict'),
  ('the count beside the stored plan is not checked before a write', 'js/store.js',
   "      if (countNow() !== count) { stop('changed'); return false; }\n      const before", "      const before", 'a moved count refuses the write'),
  ('the plan is written before the count', 'js/store.js',
   "        root.localStorage.setItem(COUNT_KEY, String(next));\n        count = next;\n        root.localStorage.setItem(DEVICE_KEY, text);\n",
   "        root.localStorage.setItem(DEVICE_KEY, text);\n        root.localStorage.setItem(COUNT_KEY, String(next));\n        count = next;\n", 'the count is written before the plan'),
  ('a write refused for room leaves the count moved', 'js/store.js',
   "        if (count !== from) uncount(before, from);\n", "", 'a write refused for room leaves the count as it was'),
  ('a count put back over what another window has written since', 'js/store.js',
   "      if (countNow() !== count) return;\n", "", 'another window that writes while a refused count is put back'),
  ('a first write refused leaves a count where there was none', 'js/store.js',
   "        if (before === null) root.localStorage.removeItem(COUNT_KEY);\n        else root", "        root", 'a first write refused for room leaves no count behind'),
  ('a write refused for room is not told apart: the page cannot say the browser is full or what to do', 'js/store.js',
   "        if (!isFull(error)) throw error;\n", "        throw error;\n", 'a write refused for room names the cause and the way out'),
  ('every refused write is called a full browser', 'js/store.js',
   "        if (!isFull(error)) throw error;\n", "", 'a write refused for another reason keeps its own words'),
  ('the size of the stored plan is not said: the page never warns as it nears the room', 'js/store.js',
   "      size = text.length;\n      moved = false;\n",
   "      moved = false;\n", 'a save says how many characters the stored plan takes'),
  ('a stored plan whose count is under the one noted is taken for a plan changed here', 'js/sync.js',
   "(Number.isInteger(cfg.n) && s.n < cfg.n) || ", "", 'a plan behind by its count, then a new start'),
  ('a plan that was sent and never stored: the older one found at the next start is taken for a plan changed here', 'js/sync.js',
   "(cfg.stored === false && host.key() !== cfg.key)", "false", 'a refused save, then a new start'),
  ('the second copy in lrf-next-plan is not written after a save', 'js/store.js',
   "      mirrorDevice(count, text);\n", "", 'after an edit, the second copy in lrf-next-plan equals the stored plan'),
  ('each save opens a fresh lrf-next-plan connection instead of reusing the open one', 'js/store.js',
   "      if (planDb) return planDb;\n", "", 'later edits reuse the open copy database'),
  ('startup recovery from lrf-next-plan is skipped when localStorage is empty', 'js/store.js',
   "        if (startCount === 0 || copyN >= startCount) {\n          const restored = restoreToDevice(copyN, copy.text);\n",
   "        if (false && (startCount === 0 || copyN >= startCount)) {\n          const restored = restoreToDevice(copyN, copy.text);\n",
   'when localStorage is empty, startup recovers the plan from lrf-next-plan'),
  ('startup recovery from lrf-next-plan is skipped when localStorage is behind by count', 'js/store.js',
   "      if (startCount > 0 && copyN > startCount && !smallNewerByTime && !copy.lead) {\n",
   "      if (false && startCount > 0 && copyN > startCount && !smallNewerByTime) {\n",
   'when localStorage is behind by count, startup recovers the newer backup copy'),
  ('an older backup copy is opened over a newer small store', 'js/store.js',
   "      if (startCount > 0 && copyN < startCount) {\n        size = text.length;\n        read = true;\n        return smallPlan;\n      }\n",
   "      if (startCount > 0 && copyN < startCount) {\n        restoreToDevice(copyN, copy.text);\n        read = true;\n        return copyPlan;\n      }\n",
   'an older backup copy is never opened over a newer small store'),
  ('an uncounted small store is auto-overwritten by the backup copy without asking', 'js/store.js',
   "      if (startCount > 0 && copyN > startCount && !smallNewerByTime && !copy.lead) {\n",
   "      if (copyN > startCount && !smallNewerByTime) {\n",
   'when unsure (uncounted small store vs different backup copy)'),
  ('same count with different text auto-opens the backup copy without asking', 'js/store.js',
   "      if (startCount > 0 && copyN > startCount && !smallNewerByTime && !copy.lead) {\n",
   "      if (startCount > 0 && copyN >= startCount && !smallNewerByTime) {\n",
   'same count with different text keeps both and asks instead of guessing'),
  ('missing localStorage with an older backup copy auto-opens it without asking', 'js/store.js',
   "        if (startCount === 0 || copyN >= startCount) {\n",
   "        if (copyN > 0) {\n",
   'when localStorage lost the plan and the backup copy has an older count'),
  ('a newer importedAt timestamp in the small store is ignored when backup count is higher', 'js/store.js',
   "      const smallNewerByTime = Number.isFinite(smallMs) && Number.isFinite(copyMs) && smallMs > copyMs;\n",
   "      const smallNewerByTime = false;\n",
   'a small store imported after the backup copy was saved is not silently overwritten'),
  ('startup recovery does not tell the grower', 'js/store.js',
   "    function sayRecovery(message, needBackup) {\n      recovered = message;\n      status('recovered', message);\n",
   "    function sayRecovery(message, needBackup) {\n      return;\n      recovered = message;\n      status('recovered', message);\n",
   'when localStorage is empty, startup recovers the plan from lrf-next-plan'),
  ('refused recovery write into localStorage leaves the moved count behind instead of rolling back', 'js/store.js',
   "          if (beforeCount === null) root.localStorage.removeItem(COUNT_KEY);\n          else root.localStorage.setItem(COUNT_KEY, beforeCount);\n",
   "          /* rollback skipped */\n",
   'if localStorage refuses the recovered plan, count and text roll back'),
  ('choosing the smaller copy does not advance the count past the backup copy', 'js/store.js',
   "        if (copyN >= startCount) {\n          const nextN = copyN + 1;\n",
   "        if (false && copyN >= startCount) {\n          const nextN = copyN + 1;\n",
   'choosing the smaller copy opens it, keeps the backup copy untouched and advances the count past it'),
  ('a damaged backup copy when localStorage is empty returns null instead of holding', 'js/store.js',
   "        heldRaw = copy.text;\n        read = true;\n        if (root.LRFLibrary && !root.LRFPlanShape) {\n          throw new Error('what is stored could not be checked (js/planshape.js is not loaded)');\n        }\n        throw new Error('The backup copy stored in this browser could not be opened.');\n",
   "        read = true;\n        return null;\n",
   'a damaged backup copy is ignored when localStorage is valid, and held with raw() downloadable'),
  ('a concurrent write during the recovery prompt is overwritten instead of stopping', 'js/store.js',
   "      const movedWhileAsking = () => countNow() !== startCount || root.localStorage.getItem(DEVICE_KEY) !== text;\n",
   "      const movedWhileAsking = () => false;\n",
   'if another window writes while the recovery prompt is open'),
  ('a concurrent write while reading lrf-next-plan is overwritten by automatic recovery', 'js/store.js',
   "      const copy = await readPlanCopy();\n      if (movedWhileAsking()) {\n",
   "      const copy = await readPlanCopy();\n      if (false && movedWhileAsking()) {\n",
   'if another window writes while lrf-next-plan is being read'),
  ('a reading window touches lrf-next-plan during start-up', 'js/store.js',
   "      if (readOnly) {\n        read = true;\n        return text ? JSON.parse(text) : null;\n      }\n",
   "      if (false && readOnly) {\n        read = true;\n        return text ? JSON.parse(text) : null;\n      }\n",
   'a window that only shows the plan writes nothing to the second copy'),
  ('a window that only shows the plan writes to the second copy', 'js/store.js',
   "      if (readOnly) { status('elsewhere', readOnly); return; }\n",
   "      if (readOnly) { if (readOnly === 'window') mirrorDevice(countNow(), JSON.stringify(core)); status('elsewhere', readOnly); return; }\n",
   'a window that only shows the plan writes nothing to the second copy'),
  ('rapid saves do not coalesce in the second copy', 'js/store.js',
   "      if (copying || copyOff || !copyWanted) return;\n",
   "      if (copyOff || !copyWanted) return;\n",
   'rapid saves coalesce so lrf-next-plan ends on the latest count and text'),
  ('a stale copy write overwrites a newer count in lrf-next-plan', 'js/store.js',
   "      if (!record.lead && (copyOff || countNow() !== record.n)) return;\n",
   "      if (!record.lead && copyOff) return;\n",
   'a stale copy write never overwrites a newer count in lrf-next-plan'),
  ('a save refused by the small store still writes the second copy', 'js/store.js',
   "        if (count !== from) uncount(before, from);\n        if (!isFull(error)) throw error;\n",
   "        if (count !== from) uncount(before, from);\n        mirrorDevice(count, text);\n        if (!isFull(error)) throw error;\n",
   'a save in the small store that is refused leaves the second copy as it was'),
  ('a failure in the second copy surfaces as a save error', 'js/store.js',
   "        } catch (_) {\n          // A failure in the second copy changes nothing: not the save line, not the count, no message.\n",
   "        } catch (error) {\n          failed = true; why = String((error && error.message) || error); status('error', why);\n",
   'with the database refusing'),
  ('a blocked lrf-next-plan open is ignored instead of failing cleanly', 'js/store.js',
   "        req.onblocked = () => fail(new Error('The plan copy is in use by another tab.'));\n",
   "        req.onblocked = () => {};\n",
   'with the database blocked by another window'),
  ('a late lrf-next-plan open after block or timeout is left open instead of closed', 'js/store.js',
   "          if (settled || copyOff) {\n            try { conn.close(); } catch (_) { /* already closed */ }\n            return;\n          }\n",
   "          if (settled || copyOff) return;\n",
   'with the database blocked by another window'),
  ('onversionchange does not close and clear the cached lrf-next-plan connection', 'js/store.js',
   "          conn.onversionchange = () => {\n            try { conn.close(); } catch (_) { /* already closed */ }\n            if (planDb === opening) planDb = null;\n          };\n",
   "          conn.onversionchange = () => {};\n",
   'onversionchange closes the cached database connection'),
  ('a hanging lrf-next-plan open keeps retrying on later saves instead of giving up for the session', 'js/store.js',
   "          copyOff = true;\n          copyWanted = null;\n",
   "          copyWanted = null;\n",
   'with the database never answering on open'),
  ('a hanging lrf-next-plan transaction does not close its connection on timeout', 'js/store.js',
   "            was.then(conn => {\n              try { conn.close(); } catch (_) { /* already closed */ }\n            }, () => {});\n",
   "            was.then(() => {}, () => {});\n",
   'with a transaction never answering'),
  # a farm that saves itself: the database takes what the small store has no room for
  ('a farm that saves itself is refused by a full small store like any other', 'js/store.js',
   "              if (!error.full || !leads()) throw error;\n", "              throw error;\n", 'a plan too large for the small store is saved in the database'),
  ("the database leads on a farm that doesn't save itself", 'js/store.js',
   "const leads = () => { try { return moved || !!(options.itself && options.itself()); }", "const leads = () => { try { return true; }", 'a write the browser refuses is said'),
  ('the mark is written before the database has the plan', 'js/store.js',
   "      await answeredPlanDb(writePlanCopy({ n, text, savedAt: new Date().toISOString(), lead: true, from: count }));\n",
   "      markMoved(n, core);\n      await answeredPlanDb(writePlanCopy({ n, text, savedAt: new Date().toISOString(), lead: true, from: count }));\n", 'a page that ends before the database has the plan'),
  ('the older plan is left in the small store', 'js/store.js',
   "      try { root.localStorage.setItem(DEVICE_KEY, markFor(n, plan)); }\n", "      try { /* no mark */ }\n", 'a mark stands where the older plan was'),
  ('the count is written before the mark', 'js/store.js',
   "      try { root.localStorage.setItem(DEVICE_KEY, markFor(n, plan)); }\n", "      try { root.localStorage.setItem(COUNT_KEY, String(n)); root.localStorage.setItem(DEVICE_KEY, markFor(n, plan)); }\n", 'a page that ends before the count'),
  ('a plan the database took is opened as one recovered, with a message', 'js/store.js',
   "      if (copyPlan && last) {", "      if (false && last) {", 'a page that ends before the mark'),
  ('a plan the database took opens over a small store that has gone on from an older one', 'js/store.js',
   "startCount > 0 && startCount === copy.from && copyN > startCount", "startCount > 0 && copyN > startCount", 'before the small store went on from its own'),
  ('it opens as one recovered, and takes the place of the plan in the small store', 'js/store.js',
   " && !smallNewerByTime && !copy.lead) {", " && !smallNewerByTime) {", 'before the small store went on from its own'),
  ('a first plan the database took is one recovered', 'js/store.js',
   " : startCount === copy.from || startCount === copyN);", " : startCount === copyN);", 'a first plan too large for the small store'),
  ('the save after a count that was left behind does not count on from the mark', 'js/store.js',
   "      else if (!readOnly && n > startCount) markMoved(n, plan);\n", "      tried = 0;\n", 'a page that ends before the count'),
  ('an older plan is opened for the mark', 'js/store.js',
   "      const plan = copy && n >= mark.n ? parseValidPlan(copy.text) : null;\n", "      const plan = copy ? parseValidPlan(copy.text) : null;\n", 'a mark whose plan the database has not got whole'),
  ('a mark with no plan behind it opens as an empty browser', 'js/store.js',
   "      if (!plan) {\n        throw new Error(!heldRaw", "      if (!copy) return null;\n      if (!plan) {\n        throw new Error(!heldRaw", 'a mark whose plan the database has not got whole'),
  ('the plan is handed over while a write to the database is under way', 'js/store.js',
   "      if (!saving) { end(); return; }\n", "      end();\n      if (!saving) return;\n", 'a hand-over waits for a write that is under way'),
  ('the window that asks takes the lock from one that is still writing', 'js/store.js',
   "        else if (event.data === 'saving' && more) more();\n", "", 'a hand-over waits for a write that is under way'),
  ('a window that lost the plan finishes its write over the one that took it', 'js/store.js',
   "      if (record.lead && (record.n !== tried || countNow() >= record.n)) throw new Error('Another save has come after this one.');\n", "", 'a window that lost the plan'),
  ('a plan that fits again stays in the database', 'js/store.js',
   "            try { kept = writeDevice(text); } catch (error) {", "            try { if (moved) throw Object.assign(new Error(FULL), { full: true }); kept = writeDevice(text); } catch (error) {", 'a plan that fits again goes back'),
  ('a stored plan that is behind is not known for the one from before a change that was sent', 'js/sync.js',
   "    const superseded = () => itself() && ", "    const superseded = () => false && ", "a change the device can't keep reaches the farm"),
  ("the farm's plan opens over one stored while the plan sent was on its way", 'js/sync.js',
   "(was && was.ok) || (now && now.ok), was));", "(was && was.ok) || (now && now.ok), now));", 'a change stored while an earlier one was on its way'),
  ("the farm's plan opens over one stored while the photos of the last one opened were being kept", 'js/sync.js',
   "keep(words(now, now && now.ok, was));", "keep(words(now, now && now.ok, now));", 'while the photos of a plan that has just opened'),
  ('a note that lacks the count the plan sent was made at is taken for one that has it', 'js/sync.js',
   "Number.isInteger(cfg.made) && began.n <= cfg.made", "Number.isInteger(cfg.n) && began.n <= (cfg.made || cfg.n)", 'a note that does not say which count'),
  ("the farm's plan opens over a change made since the page was opened", 'js/sync.js',
   " && host.key() === began.key && host.loads() === st.loads;", ";", 'changed again before the farm is reached'),
  ("a send whose answer was lost is not asked whether it was stored here", 'js/sync.js',
   "sent: null }); heardLate(sent); }", "sent: null }); }", 'where the answer to that send was lost'),
  ('since when the service has not answered is not noted', 'js/sync.js',
   "{ failing(unfit ? 'joining' : status); if", "{ if", 'since when the service has not answered'),
  ('time with no signal is counted as the service not answering', 'js/sync.js',
   "cfg.failedAt && ['waiting', 'in-step',", "cfg.failedAt && ['in-step',", 'time with no signal'),
  ('no room for the joined plan is a service that does not answer', 'js/sync.js',
   "'The joined plan could not be saved in this browser.', true);", "'The joined plan could not be saved in this browser.');", 'a joined plan this device has no room for'),
]
PAGE = [
  ("the lock's answer is ignored: a second window takes changes like the first", 'js/store.js',
   "              if (!lock) { stop('window'); go(); return undefined; }\n", "              if (!lock) { go(); return undefined; }\n", 'a second window says why it takes no change'),
  ('a window that only shows the plan takes a change all the same', 'js/app.js',
   "    if (elsewhere()) return refuse(elsewhere(), options.quiet);\n    // A sowing day set by hand", "    // A sowing day set by hand", 'every change a window took is in the stored plan'),
  ('nothing is saved as the page is hidden', 'js/store.js',
   "const hidden = () => { if (backend !== 'memory' && dirty && !saving) { clearTimeout(timer); flush(); } };", "const hidden = () => {};", 'within 0.2 s of the page being hidden'),
  ('the second copy in lrf-next-plan is not written after an edit in the browser', 'js/store.js',
   "      mirrorDevice(count, text);\n", "", 'after an edit, the second copy in lrf-next-plan equals the stored plan'),
  ('a reading window writes to the second copy when it opens the stored plan', 'js/store.js',
   "      if (readOnly) {\n        read = true;\n        return text ? JSON.parse(text) : null;\n      }\n",
   "      if (readOnly) {\n        if (text && count) mirrorDevice(count, text);\n        read = true;\n        return text ? JSON.parse(text) : null;\n      }\n",
   'a reading window writes nothing to the second copy'),
  ('startup recovery from lrf-next-plan is skipped in the browser', 'js/store.js',
   "      const copy = await readPlanCopy();\n",
   "      const copy = null;\n",
   'a browser killed 200 ms after Saved recovers'),
  ('an older copy in lrf-next-plan is opened over a newer localStorage plan in the browser', 'js/store.js',
   "      if (startCount > 0 && copyN < startCount) {\n        size = text.length;\n        read = true;\n        return smallPlan;\n      }\n",
   "      if (startCount > 0 && copyN < startCount) {\n        restoreToDevice(copyN, copy.text);\n        read = true;\n        return copyPlan;\n      }\n",
   'an older copy in lrf-next-plan is never opened over a newer plan in localStorage'),
  ('unsure browser copies auto-open the backup copy instead of keeping both and asking', 'js/store.js',
   "      if (startCount > 0 && copyN > startCount && !smallNewerByTime && !copy.lead) {\n",
   "      if (copyN > startCount && !smallNewerByTime) {\n",
   'when unsure which copy is newer, the page keeps both untouched and asks'),
  ('a failing lrf-next-plan database breaks saving in the browser', 'js/store.js',
   "        } catch (_) {\n          // A failure in the second copy changes nothing: not the save line, not the count, no message.\n",
   "        } catch (error) {\n          failed = true; why = String((error && error.message) || error); status('error', why);\n",
   'with lrf-next-plan missing, refusing, blocked or never answering'),
  ('a farm that saves itself hears in the bar what the strip already says', 'js/main.js',
   "saved.dataset.quiet !== undefined || ", "", "a plan too large for the browser's small store opens in a second window"),
  ('a window that only shows the plan does not look for it in the database', 'js/store.js',
   "      if (mark) return loadMoved(startCount, text, mark);\n", "      if (mark && !readOnly) return loadMoved(startCount, text, mark);\n", "a plan too large for the browser's small store opens in a second window"),
]
if mode == 'list': print(json.dumps({'node': len(NODE), 'page': len(PAGE)})); sys.exit(0)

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
        runs = [alone(['node', os.path.join(tests, 'store_test.cjs'), work], 120)[0], alone(['node', os.path.join(tests, 'folder_test.cjs'), work], 120)[0], alone(['node', os.path.join(work, 'tools', 'sync_client_test.mjs'), os.path.join(work, 'js'), os.path.join(os.path.dirname(app), 'old', 'js')], 120)[0]]
    else:
        runs = [alone([sys.executable, '-I', os.path.join(tests, 'two_windows_check.py'), work, os.path.join(scratch, 'fault-shots'), repo], 420)[0]]
    got = [failed_lines(out) for out in runs]
    return [name for names in got for name in (names or [])], all(names is not None for names in got)
STOPS = ('the test ran to its end', 'the check ran to its end')   # a check that only stops has named no line: that is not a catch

faults = [f for f in (NODE if mode == 'node' else PAGE) if not words or any(w in f[0].lower() for w in words)]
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
