"""Deliberate faults in cloud sync and snapshots: each must be caught by a line of a test
that passes with no fault in it: any such line counts, and a check that stops with no line failed catches nothing.

usage: python3 -I mutate_sync.py <app-dir> <repo-dir> <scratch-dir> <sync_check.py> [node | page | list] [words...]     env FROM=, TO= to run a part

node faults (seconds each) are put into the Worker or js/sync.js and run against tools/sync_worker_test.mjs and
tools/sync_client_test.mjs. page faults (minutes each) are put into the app's own files and run against sync_check.py,
which stops at the first failing line: one to ten minutes each. list: how many faults there are of each kind, and nothing else.
("page" ran the ten quickest and "page-all" every one; FROM and TO now pick a part, so "page" is every one.)
"""
import json, os, shutil, signal, subprocess, sys, time
app, repo, scratch, checker = sys.argv[1:5]
mode = sys.argv[5] if len(sys.argv) > 5 else 'node'; words = sys.argv[6:]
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
  ("worker: sign-in by code: codes are served before the switch is on", 'worker/lrf-plan-sync.js', "const signinOpen = env => String(env.SIGNIN_OPEN || '').trim() === '1' && ", "const signinOpen = env => ", 'worker'),
  ("worker: sign-in by code: mail goes to an address nobody named", 'worker/lrf-plan-sync.js', '  if (!(await signinFarms(env, farms, who)).length && !(await growerWaiting(env, who))) return;\n', '', 'worker'),
  ("worker: sign-in by code: a page is told that an address is no farm's", 'worker/lrf-plan-sync.js', "    if (full) return wait(full);", "    if (full) return wait(full);\n    if (!(await signinFarms(env, farms, who)).length) return json(404, { error: 'nobody' }, origin);", 'worker'),
  ("worker: sign-in by code: a wrong code is not counted", 'worker/lrf-plan-sync.js', "n: right ? SIGNIN.tries : state.n + 1 }", "n: right ? SIGNIN.tries : state.n }", 'worker'),
  ("worker: sign-in by code: a code opens the door twice", 'worker/lrf-plan-sync.js', "n: right ? SIGNIN.tries : state.n + 1 }", "n: right ? state.n : state.n + 1 }", 'worker'),
  ("worker: sign-in by code: two devices send one code at once and both get in", 'worker/lrf-plan-sync.js', "{ ...state, n: right ? SIGNIN.tries : state.n + 1 }, etag)", "{ ...state, n: right ? SIGNIN.tries : state.n + 1 }, (await env.PLAN.head(key)).etag)", 'worker'),
  ("worker: sign-in by code: a code never ends", 'worker/lrf-plan-sync.js', ' || state.until <= now || state.n', ' || state.n', 'worker'),
  ("worker: sign-in by code: an address taken off the list still gets in", 'worker/lrf-plan-sync.js', "  return answer ? json(200, answer, origin) : json(401, { error: 'old' }, origin);\n}\n// ── the devices", "  return json(200, answer || { farms: [{ farm: '', ...(await newToken({ slug: null, key: env.SYNC_KEY }, now)) }] }, origin);\n}\n// ── the devices", 'worker'),
  ("worker: sign-in by code: a code opens every farm", 'worker/lrf-plan-sync.js', "return found.filter(Boolean);", "return found.some(Boolean) ? all.map(farm => ({ ...farm, email: '' })) : [];", 'worker'),
  ("worker: sign-in by code: codes for one address have no end", 'worker/lrf-plan-sync.js', "if ((next.each[who] || 0) >= SIGNIN.each) return next.day + SIGNIN.day;", "", 'worker'),
  ("worker: sign-in by code: codes for everybody have no end", 'worker/lrf-plan-sync.js', "if (next.all >= SIGNIN.all || (visitor", "if ((visitor", 'worker'),
  ("worker: sign-in by code: the log names the address", 'worker/lrf-plan-sync.js', "console.log(`signin: a code could not be sent (${Number(error.status) || 'no answer'})`)", "console.log('signin: a code could not be sent to ' + email)", 'worker'),
  ("worker: sign-in by code: the code's record names the address", 'worker/lrf-plan-sync.js', "signinAsk(env, who, now);", "signinAsk(env, who, now, { email });", 'worker'),
  ("worker: sign-in by code: old codes are never cleared away", 'worker/lrf-plan-sync.js', "  if (old.length) await env.PLAN.delete(old.slice(0, 1000));\n", "", 'worker'),
  ("worker: devices: one signed out still opens the farm", 'worker/lrf-plan-sync.js', ": { left: 0, out: true };", ": { left: +m[4] - now };", 'worker'),
  ("worker: devices: a token is good whatever device it names", 'worker/lrf-plan-sync.js', "|| !(await same(m[5], await sign(scope.key, `${m[1]}.${m[4]}`)))) return { left: 0 };", ") return { left: 0 };", 'worker'),
  ("worker: devices: one signed out while it asks is written back", 'worker/lrf-plan-sync.js', "{ ...device, seen: now }, device.etag)", "{ ...device, seen: now }, null)", 'worker'),
  ("worker: devices: a renewed token names no device", 'worker/lrf-plan-sync.js', "(await newToken(scope, now, id)).token", "(await newToken(scope, now)).token", 'worker'),
  ("worker: devices: anybody on the farm says who signs in", 'worker/lrf-plan-sync.js', '  if (!owner) return fail(403', '  if (false) return fail(403', 'worker'),
  ("worker: devices: anybody signs the owner's device out", 'worker/lrf-plan-sync.js', "const lost = mine.find(d => d.id === sent.out);", "const lost = { id: sent.out };", 'worker'),
  ("worker: devices: one taken off as the code is typed gets in", 'worker/lrf-plan-sync.js', 'if (state.people.some(p => p.id === farm.person.id && p.email === farm.person.email)) return', 'if (true) return', 'worker'),
  ("worker: devices: the owner can be taken off first", 'worker/lrf-plan-sync.js', 'if (all.length > 1 && all[0] === off)', 'if (false)', 'worker'),
  ("worker: devices: one from before there were records never gets one", 'worker/lrf-plan-sync.js', "signinOpen(env) && scope.path === '/state' ? await deviceKeep", "false ? await deviceKeep", 'worker'),
  ("worker: sign-in by code: one place uses up everybody's codes", 'worker/lrf-plan-sync.js', " || (visitor && (next.from[visitor] || 0) >= SIGNIN.from)", "", 'worker'),
  ('worker: photos go the way on which they may be kept', 'worker/lrf-plan-sync.js', "'cf-aig-zdr':'true', ", '', 'worker'),
  ('worker: a photo goes with where and when it was taken', 'worker/lrf-plan-sync.js', '    if (!note || (mark === 0xe2', '    if (note || (mark === 0xe2', 'worker'),
  ("worker: what follows a photo's end goes with it", 'worker/lrf-plan-sync.js', 'bytes.slice(i, end + 2)', 'bytes.slice(i)', 'worker'),
  ('worker: a request may say more than the crop, the names and the photos', 'worker/lrf-plan-sync.js', 'Object.keys(input).length !== 3 ||', 'false ||', 'worker'),
  ("worker: the month's money is not looked at", 'worker/lrf-plan-sync.js', 'takeOfDay(bucket, month, LOOK.HOLD, LOOK.MONTH)', 'takeOfDay(bucket, month, LOOK.HOLD, 1e12)', 'worker'),
  ('worker: what was set aside is never put right', 'worker/lrf-plan-sync.js', 'if (used.every(Number.isFinite)) await costs(', 'if (false) await costs(', 'worker'),
  ('worker: a call turned away is paid for', 'worker/lrf-plan-sync.js', '      await costs(0);\n', '', 'worker'),
  ('worker: late blight is guessed with nothing said of a lab', 'worker/lrf-plan-sync.js', "guesses.some(g => g.code === 'lateBlight') ? LOOK.BLIGHT : ''", "''", 'worker'),
  ('worker: a name that was not offered is guessed', 'worker/lrf-plan-sync.js', "(g?.code === 'healthy' || known.has(g?.code))", 'g?.code', 'worker'),
  ('worker: a guess it is not sure of is called the likeliest', 'worker/lrf-plan-sync.js', "!healthy && reply.sure !== 'cannot tell' &&", '!healthy &&', 'worker'),
  ('worker: a refusal is read as an answer', 'worker/lrf-plan-sync.js', "if (reply?.stop_reason !== 'end_turn') return", 'if (false) return', 'worker'),
  ("worker: google: a note for another app", 'worker/lrf-plan-sync.js', "who.aud !== env.GOOGLE_CLIENT.trim() || ", "", 'worker'),
  ("worker: google: a note from another asking", 'worker/lrf-plan-sync.js', " || !(await same(String(who.nonce), await googleNonce(env, sent.ticket)))", "", 'worker'),
  ("worker: google: an address it doesn't run is believed", 'worker/lrf-plan-sync.js', " || !(email.endsWith('@gmail.com') || (typeof who.hd === 'string' && who.hd))", "", 'worker'),
  ("worker: google: a company address given to someone new opens the farm", 'worker/lrf-plan-sync.js', "if (person.google) return person.google === mark;", "if (person.google) return true;", 'worker'),
  ("worker: passkey: an answer to another page is taken", 'worker/lrf-plan-sync.js', " || said.origin !== PASSKEY.origin || said.crossOrigin === true) return null;", ") return null;", 'worker'),
  ("worker: passkey: a question we never asked is taken", 'worker/lrf-plan-sync.js', "return +end > now && await same(String(mark), await sign(env.SYNC_KEY, `signin passkey ${use}\\n${end}.${some}`)) ? said.challenge : null;", "return +end > now ? said.challenge : null;", 'worker'),
  ("worker: passkey: the signature is not looked at", 'worker/lrf-plan-sync.js', "  if (!good) return no();\n", "", 'worker'),
  ("worker: passkey: a device that didn't know its owner gets in", 'worker/lrf-plan-sync.js', "(auth[32] & 5) === 5", "(auth[32] & 1) === 1", 'worker'),
  ("worker: passkey: one answer opens twice", 'worker/lrf-plan-sync.js', "if (!(await signinPut(env.PLAN, SIGNIN.ask + b64url(await sha('passkey used\\n' + asked)), { used: now }, null))) return no();", "", 'worker'),
  ("worker: passkey: a phone signed out keeps its passkey", 'worker/lrf-plan-sync.js', "if (lost && lost.key) await env.PLAN.delete(PASSKEY.dir + lost.key);", "", 'worker'),
  ("worker: passkey: one grower takes off another's", 'worker/lrf-plan-sync.js', "if ((await look()).some(k => k.id === sent.remove)) await", "await", 'worker'),
  ("worker: passkey: made on a question put to another device", 'worker/lrf-plan-sync.js', "use = 'make ' + device.id;", "use = 'make';", 'worker'),
  ("worker: invitations: one opens twice", 'worker/lrf-plan-sync.js', "if (!(await putIf(bucket, at, JSON.stringify(used), etag, inviteSay(used)))) return fail(401, 'invite');", "await putIf(bucket, at, JSON.stringify(used), etag, inviteSay(used));", 'worker'),
  ("worker: invitations: any key opens one", 'worker/lrf-plan-sync.js', " || !(await same(invite.hash, await inviteHash(sent.id, sent.key)))", "", 'worker'),
  ("worker: invitations: one never ends", 'worker/lrf-plan-sync.js', "if (!invite || invite.used || invite.until <= now ||", "if (!invite || invite.used ||", 'worker'),
  ("worker: invitations: a helper is given the whole farm", 'worker/lrf-plan-sync.js', "if (invite.kind !== 'farm') {", "if (false) {", 'worker'),
  ("worker: people: anybody makes a key that outlives them", 'worker/lrf-plan-sync.js', "if (device && method !== 'GET' && (/^\\/crew", "if (false && (/^\\/crew", 'worker'),
  ("worker: people: an address is changed with a code for another", 'worker/lrf-plan-sync.js', ' || (who && state.who !== who)', '', 'worker'),
  ("worker: people: one person's code changes another's address", 'worker/lrf-plan-sync.js', "(state.for || '') !== purpose", '(!state.for !== !purpose)', 'worker'),
  ("worker: people: a code for an address opens the door", 'worker/lrf-plan-sync.js', "(state.for || '') !== purpose", '(purpose && state.for !== purpose)', 'worker'),
  ("worker: people: the farm's first owner is replaced", 'worker/lrf-plan-sync.js', "(all.length ? 'This farm already has an owner. Sign in with your email or Google.' : '')", "''", 'worker'),
  ("worker: people: taking a person off leaves their devices in", 'worker/lrf-plan-sync.js', "for (let i = 0; i < theirs.length; i += 1000) await bucket.delete(theirs.slice(i, i + 1000));", "", 'worker'),
  ("worker: passkey: a device keeps the one it had before", 'worker/lrf-plan-sync.js', "  if (before) await env.PLAN.delete(PASSKEY.dir + before);\n", "", 'worker'),
  ("worker: farms: whoever started one can be taken off it", 'worker/lrf-plan-sync.js', "GROWER.slug.test(scope.slug || '') && all[0] === off", "false", 'worker'),
  ("worker: farms: a pass that isn't ours starts one", 'worker/lrf-plan-sync.js', " || !(await same(m[4], await sign(env.SYNC_KEY, 'signin start\\n' + m[1])))", "", 'worker'),
  ("worker: farms: one starts without the terms", 'worker/lrf-plan-sync.js', "if (typeof sent.agreed !== 'string' || !/^[\\w.-]{1,20}$/.test(sent.agreed)) return", "if (false) return", 'worker'),
  ("worker: farms: two presses make two", 'worker/lrf-plan-sync.js', "if (!state.people.some(p => p.email === grower.email && !p.farm))", "if (false)", 'worker'),
  ("worker: farms: any grower asks others", 'worker/lrf-plan-sync.js', "if (scope.slug || !(await signinOwner(scope, bucket, device)).owner) return", "if (!(await signinOwner(scope, bucket, device)).owner) return", 'worker'),
  ('worker: people: somebody invited to a farm with no owner becomes it', 'worker/lrf-plan-sync.js', 'return full || none ? null : [...all, person];', 'return full ? null : [...all, person];', 'worker'),
  ('worker: people: a farm with no owner sends invitations to all of it', 'worker/lrf-plan-sync.js', "if (sent.kind === 'farm' && !(await signinRead(bucket, SIGNIN.people, { people: [] })).state.people.length)", 'if (false)', 'worker'),
  ("worker: people: anybody's proved address is the owner's", 'worker/lrf-plan-sync.js', 'if (!me && first && first.email === email) me = first;', 'if (!me && first) me = first;', 'worker'),
  ("worker: people: the device it was done on stays nobody's", 'worker/lrf-plan-sync.js', '{ ...deviceOf(kept), who: mark }', 'deviceOf(kept)', 'worker'),
  ('worker: people: an old sign-in is given no new one', 'worker/lrf-plan-sync.js', 'if (!device) return say((await signInto(env, [{ ...scope, person: me }], sent.device, now))[0]);', 'if (!device) return say();', 'worker'),
  ("worker: people: the day's jobs are not there for whoever is invited", 'worker/lrf-plan-sync.js', 'metaOf(kept).n > 0 || metaOf(kept).asked > now', 'metaOf(kept).n > 0', 'worker'),
  ('worker: people: an invitation that ran out goes on asking', 'worker/lrf-plan-sync.js', '(metaOf(crew).asked > now ? { asked: true } : {})', '(metaOf(crew).asked ? { asked: true } : {})', 'worker'),
  ("worker: sign-in by code: one IPv6 machine is many places", 'worker/lrf-plan-sync.js', "  if (!ip.includes(':')) return ip;", "  return ip;", 'worker'),
  ('water records: a device that is behind may write them', 'worker/lrf-plan-sync.js', "  if (!plan || plan.etag !== request.headers.get('x-lrf-base')) {\n    return json(412", '  if (!plan) {\n    return json(412', 'client'),
  ('water records: another farm\'s are counted and read', 'worker/lrf-plan-sync.js', 'SELECT kind, taken_back, left_at, body FROM water_records WHERE farm = ? AND', 'SELECT kind, taken_back, left_at, body FROM water_records WHERE farm >= ? AND', 'client'),
  ('water records: one taken back is not marked', 'worker/lrf-plan-sync.js', 'back: m.takenBack === true ? 1 : 0', 'back: 0', 'client'),
  ('water records: a clock\'s run is judged by its own marks alone', 'js/waterfeed.js', "if (kind === 'soil-day' ? m.voided : !counted.has(r.id)) m.takenBack", "if (m.voided || book.cancelled?.[r.job]) m.takenBack", 'client'),
  ('water records: a page is not told that a copy failed', 'js/sync.js', "      st.historyNote = note;\n      emit();", "      st.historyNote = note;", 'client'),
  ('water records: the marks are left out of what is compared', 'js/waterfeed.js', 'canonical({ kind, r, m })', 'canonical({ kind, r, m: {} })', 'client'),
  ('water records: spreadings go too', 'js/waterfeed.js', "(r.kind === 'run' || r.kind === 'refill')", 'r.kind', 'client'),
  ('water records: soil meters\' days are left out', 'js/waterfeed.js', "if (r) add(r, 'soil-day', String(r.date));", '', 'client'),
  ('water records: one the plan no longer holds is not marked as left', 'js/sync.js', 'const left = [...held.keys()].filter(id => !here.has(id));', 'const left = [];', 'client'),
  ('water records: one that moved to another month is marked as left', 'js/sync.js', 'const left = [...held.keys()].filter(id => !here.has(id));', 'const left = [...held.keys()];', 'client'),
  ('water records: only the first part of many is sent', 'js/sync.js', 'for (const records of parts.filter(p => p.length)) {', 'for (const records of parts.slice(0, 1).filter(p => p.length)) {', 'client'),
  ('water records: a failed send counts as sent', 'js/sync.js', '      const base = cfg.base, same = () => inStep()', '      keep({ historySent: cfg.base });\n      const base = cfg.base, same = () => inStep()', 'client'),
  ('water records: they are sent again at every look', 'js/sync.js', ' || cfg.historySent === cfg.base) return;', ') return;', 'client'),
  ('water records: a service with no database is asked', 'js/sync.js', '!host.waterings || !st.history ||', '!host.waterings ||', 'client'),
  ('water records: a long stretch stops at its first page', 'worker/lrf-plan-sync.js', '    return json(200, { records, ...(rows.length > BOOK.page ? { after: Math.max(0, Math.floor(after)) + BOOK.page } : {}) }, origin);', '    return json(200, { records }, origin);', 'client'),
  ('worker: a write lands whatever the bucket holds', 'worker/lrf-plan-sync.js', "if ((base === 'none') !== !there || (there && there.etag !== base)) return json(412", "if (false) return json(412", 'worker'),
  ('worker: a listing reads the whole bucket, the order import\'s incoming/ with it', 'worker/lrf-plan-sync.js', "const got = await bucket.list({ prefix, cursor, include: ['customMetadata'] });", "const got = await bucket.list({ cursor, include: ['customMetadata'] });", 'worker'),
  ('worker: the write itself is not conditional', 'worker/lrf-plan-sync.js', "const put = await putIf(bucket, 'plan', bytes, there ? there.etag : null, {", "const put = await bucket.put('plan', bytes, {", 'worker'),
  ('worker: wrong passphrases are not counted', 'worker/lrf-plan-sync.js', "    next.n += 1;\n", "    next.n += 0;\n", 'worker'),
  ('worker: the count is rewritten without taking turns', 'worker/lrf-plan-sync.js', "const put = await putIf(bucket, GUARD.key, JSON.stringify(next), etag, {", "const put = await bucket.put(GUARD.key, JSON.stringify(next), {", 'worker'),
  ('worker: the passphrase is looked at before the turn is taken', 'worker/lrf-plan-sync.js', "        const turn = await claim(bucket, now);\n        if (!turn.go) return", "        const turn = (await same(given, scope.key)) ? { go: true, left: 5 } : await claim(bucket, now);\n        if (!turn.go) return", 'worker'),
  ('worker: locks do not grow', 'worker/lrf-plan-sync.js', "Math.min(GUARD.lock * 2 ** next.level, GUARD.longest)", "GUARD.lock", 'worker'),
  ('worker: a token is not checked against the passphrase', 'worker/lrf-plan-sync.js', "  const good = await same(m[3], await sign(scope.key, `${m[1]}.${m[2]}`));", "  const good = true;", 'worker'),
  ('worker: a token never ends', 'worker/lrf-plan-sync.js', "if (!m || +m[2] <= now) return 0;", "if (!m) return 0;", 'worker'),
  ('worker: any website is answered', 'worker/lrf-plan-sync.js', "const allowedOrigin = origin => PLANNERS.includes(origin) || isLocal(origin);", "const allowedOrigin = origin => true;", 'worker'),
  ('worker: no daily copy is kept', 'worker/lrf-plan-sync.js', "if (wasDay && wasDay !== dayOf(meta.savedAt) && !(await bucket.head(`day/${wasDay}`)))", "if (false)", 'worker'),
  ('worker: a replaced plan is not kept', 'worker/lrf-plan-sync.js', "    if (replace) {\n      autoBefore =", "    if (false) {\n      autoBefore =", 'worker'),
  ('worker: daily copies are never thinned', 'worker/lrf-plan-sync.js', "await prune(bucket, await listAll(bucket, 'day/'), season ? LIMITS.season : LIMITS.days);", "", 'worker'),
  ('worker: the count can be read from outside', 'worker/lrf-plan-sync.js', "  m = /^\\/(snap|day|hour)\\/([A-Za-z0-9-]{4,64})$/.exec(path);\n  if (m) {\n    const key = `${m[1]}/${m[2]}`;", "  m = /^\\/(snap|day|guard)\\/?([A-Za-z0-9-]{0,64})$/.exec(path);\n  if (m) {\n    const key = m[1] === 'guard' ? 'guard' : `${m[1]}/${m[2]}`;", 'worker'),
  ("worker: a friend's token opens another friend's farm", 'worker/lrf-plan-sync.js', "  if (scope.slug && m[1] !== `v2.${scope.slug}`) return 0;", "  if (false) return 0;", 'worker'),
  ("worker: the owner's root token opens a friend's farm", 'worker/lrf-plan-sync.js', "    ? /^Bearer (v2\\.[a-z0-9][a-z0-9-]{1,31})\\.(\\d{9,12})\\.([A-Za-z0-9_-]{20,90})$/.exec(raw)\n    : /^Bearer (v1)\\.(\\d{9,12})\\.([A-Za-z0-9_-]{20,90})$/.exec(raw);\n  if (!m || +m[2] <= now) return 0;\n  if (scope.slug && m[1] !== `v2.${scope.slug}`) return 0;", "    ? /^Bearer (v1|v2\\.[a-z0-9][a-z0-9-]{1,31})\\.(\\d{9,12})\\.([A-Za-z0-9_-]{20,90})$/.exec(raw)\n    : /^Bearer (v1)\\.(\\d{9,12})\\.([A-Za-z0-9_-]{20,90})$/.exec(raw);\n  if (!m || +m[2] <= now) return 0;\n  if (scope.slug && m[1] !== 'v1' && m[1] !== `v2.${scope.slug}`) return 0;", 'worker'),
  ("worker: a friend's data is written at the bucket root", 'worker/lrf-plan-sync.js', "return { slug, prefix: `farms/${slug}/`, key: farms.map[slug], path };", "return { slug, prefix: '', key: farms.map[slug], path };", 'worker'),
  ("worker: a friend's failed logins use the owner's lockout guard", 'worker/lrf-plan-sync.js', "const turn = await claim(bucket, now);", "const turn = await claim(env.PLAN, now);", 'worker'),
  ("worker: a friend's token is signed with the owner's passphrase", 'worker/lrf-plan-sync.js', "return json(200, await newToken(scope, now, signinOpen", "return json(200, await newToken({ ...scope, key: env.SYNC_KEY }, now, signinOpen", 'worker'),
  ("worker: a farm name that is not set up is told apart by a 404", 'worker/lrf-plan-sync.js', "    if (!Object.hasOwn(farms.map, slug)) return { slug, unset: true, prefix: null, key: '', path };", "    if (!Object.hasOwn(farms.map, slug)) return { error: 404, message: 'No farm is set up at that address.' };", 'worker'),
  ("worker: a farm name that is not set up takes an empty passphrase", 'worker/lrf-plan-sync.js', "        if (scope.unset || !right) return json(401,", "        if (!right) return json(401,", 'worker'),
  ("worker: a token signed with no passphrase opens a farm name that is not set up", 'worker/lrf-plan-sync.js', "  return good && !scope.unset ? +m[2] - now : 0;", "  return good ? +m[2] - now : 0;", 'worker'),
  ("worker: guesses at names not set up count on the owner's record", 'worker/lrf-plan-sync.js', "const prefix = scope.unset ? await unsetPrefix(env, scope.slug) : scope.prefix;", "const prefix = scope.unset ? '' : scope.prefix;", 'worker'),
  ("worker: each name guessed gets a record of its own, and the bucket grows", 'worker/lrf-plan-sync.js', "return `${UNSET.prefix}${hash[0] % UNSET.records}/`;", "return `${UNSET.prefix}${slug}/`;", 'worker'),
  ("worker: GET / prints the friends' farm names", 'worker/lrf-plan-sync.js', "Extra farms set in SYNC_FARMS: ${farms.invalid ? `${farms.count} (check SYNC_FARMS JSON)` : farms.count}", "Extra farms set in SYNC_FARMS: ${Object.keys(farms.map).join(',')}", 'worker'),
  ("worker: list strips nothing from a friend's snapshot keys", 'worker/lrf-plan-sync.js', "return { ...got, objects: (got.objects || []).map(strip), truncated: got.truncated, cursor: got.cursor };", "return { ...got, objects: got.objects || [], truncated: got.truncated, cursor: got.cursor };", 'worker'),
  ("worker: crew: a helper's key reaches the owner's routes", 'worker/lrf-plan-sync.js', "      if (scope.path === '/crew/my' || scope.path.startsWith('/crew/my/') || /^Bearer c1\\./.test(request.headers.get('authorization') || ''))", "      if (scope.path === '/crew/my' || scope.path.startsWith('/crew/my/'))", 'worker'),
  ("worker: crew: a helper's key is not checked", 'worker/lrf-plan-sync.js', "if (!person || !(await same(person.hash, await crewHash(m[1], m[2])))) return", "if (!person) return", 'worker'),
  ("worker: crew: someone taken off still gets in", 'worker/lrf-plan-sync.js', "  if (person.off) return json(403, { error: 'off' }, origin);", "  if (person.off && false) return json(403, { error: 'off' }, origin);", 'worker'),
  ("worker: crew: a new link leaves the old one good", 'worker/lrf-plan-sync.js', "      if (hash) person.hash = hash;", "", 'worker'),
  ("worker: crew: the key itself is kept", 'worker/lrf-plan-sync.js', 'hash: await crewHash(id, key) };\n  let full', 'hash: await crewHash(id, key), key };\n  let full', 'worker'),
  ("worker: crew: the list of people carries the digests", 'worker/lrf-plan-sync.js', "people: people.map(p => ({ id: p.id,", "people: people.map(p => ({ hash: p.hash, id: p.id,", 'worker'),
  ("worker: crew: a helper with only the jobs gets the walk's copy", 'worker/lrf-plan-sync.js', "const obj = await bucket.get(CREW.copy(person.kind)); return obj", "const obj = await bucket.get(CREW.copy('walk')); return obj", 'worker'),
  ("worker: crew: a helper with only the jobs sends a walk", 'worker/lrf-plan-sync.js', "  if (raw.kind === 'walk' && person.kind !== 'walk') return null;\n", "", 'worker'),
  ("worker: crew: and reads the others' walks", 'worker/lrf-plan-sync.js', "(r.kind !== 'walk' || person.kind === 'walk')", "true", 'worker'),
  ("worker: crew: the phone says who made a record", 'worker/lrf-plan-sync.js', "all.records.push({ seq: all.seq, ...record, by: person.id, name: person.name, got });", "all.records.push({ seq: all.seq, ...record, by: raw.by || person.id, name: raw.name || person.name, got });", 'worker'),
  ("worker: crew: a helper takes back another's record", 'worker/lrf-plan-sync.js', "if (!of || of.by !== person.id || of.kind === 'undo')", "if (!of || of.kind === 'undo')", 'worker'),
  ("worker: crew: two helpers both have one job", 'worker/lrf-plan-sync.js', "      if (first) { results.push({ id, no: 'held', by: first.name, at: first.at }); continue; }\n", "", 'worker'),
  ("worker: crew: a record sent twice is kept twice", 'worker/lrf-plan-sync.js', "const again = all.records.find(r => r.id === record.id);", "const again = null;", 'worker'),
  ("worker: crew: the crew's record is rewritten without taking turns", 'worker/lrf-plan-sync.js', "    if (await crewPut(bucket, key, JSON.stringify(value), etag, { customMetadata: { m: JSON.stringify(done || {}) }", "    if (await bucket.put(key, JSON.stringify(value), { customMetadata: { m: JSON.stringify(done || {}) }", 'worker'),
  ("worker: crew: a first record that meets another is written over it", 'worker/lrf-plan-sync.js', "const crewPut = (bucket, key, value, etag, options) => bucket.put(", "const crewPut = (bucket, key, value, etag, options) => putIf(bucket, key, value, etag, options); const unused = (bucket, key, value, etag, options) => bucket.put(", 'worker'),
  ("worker: crew: a full record stays full once the plan holds it", 'worker/lrf-plan-sync.js', "while (over > 0 && all.records.length && all.records[0].seq <= taken)", "while (false)", 'worker'),
  ("worker: crew: a record the plan has not taken in makes room", 'worker/lrf-plan-sync.js', "while (over > 0 && all.records.length && all.records[0].seq <= taken)", "while (over > 0 && all.records.length)", 'worker'),
  ("worker: crew: a record the plan has not taken in is thinned", 'worker/lrf-plan-sync.js', "all.records.filter(r => r.seq > taken || r.got > old)", "all.records.filter(r => r.got > old)", 'worker'),
  ("worker: crew: a copy of an older plan is stored for the crew", 'worker/lrf-plan-sync.js', "    if (!plan || plan.etag !== base) return json(412, { error: 'changed', plan: stamp(plan) }, origin);\n    // an older", "    // an older", 'worker'),
  ("worker: crew: an older planner's copy replaces a newer one's", 'worker/lrf-plan-sync.js', "    if (there && (metaOf(there).m || 0) > (meta.m || 0)) return fail(409, 'This device", "    if (false) return fail(409, 'This device", 'worker'),
  ("worker: crew: a record is dated by the phone's clock alone", 'worker/lrf-plan-sync.js', "const said = typeof raw.at === 'string' ? Date.parse(raw.at) : NaN, at = Math.min(now * 1000, Math.max(Date.parse(person.made), Number.isFinite(said) ? said : now * 1000));", "const said = Date.parse(raw.at), at = Number.isFinite(said) ? said : now * 1000;", 'worker'),
  ("worker: crew: one person records without end in a day", 'worker/lrf-plan-sync.js', "if (++today > CREW.aDay)", "if (false)", 'worker'),
  ("worker: crew: a record that can't be read shows what is in it", 'worker/lrf-plan-sync.js', "catch (_) { throw new Error('The crew’s record could not be read.'); }", "catch (e) { throw new Error(e.message + await (await bucket.get(key)).text()); }", 'worker'),
  ("client: a farm address loses its path, so a friend's sign-in lands on the owner's farm", 'js/sync.js', "return u.origin + u.pathname.replace(/\\/+$/, '');", "return u.origin;", 'client'),
  ('client: both changed, and it sends anyway', 'js/sync.js', "return dirty ? 'conflict' : 'newer';", "return dirty ? 'push' : 'newer';", 'client'),
  ('client: told the cloud has moved, it writes over it', 'js/sync.js', "        st.first = !cfg.base;\n", "        keep({ base: st.cloud.etag }); schedule('change', 10); set('in-step'); return;\n", 'client'),
  ('client: a newer plan is only offered on a page left open', 'js/sync.js', "{ if (!(await openNewer(reason === 'connect'))) set('newer'); }", "{ if (reason !== 'start' || !(await openNewer(false))) set('newer'); }", 'client'),
  ('client: a newer plan opens over a page in use', 'js/sync.js', "      if (!asked && busy()) return overdue() ? false : wait();\n", "", 'client'),
  ('client: a newer plan replaces a change made while it was on its way', 'js/sync.js', "stopped = host.mode() !== 'plan' || (host.key() !== cfg.key && !crewOnly() && !old()) || host", "stopped = host.mode() !== 'plan' || host", 'client'),
  ('client: a newer plan opens over a page taken into use while it was on its way', 'js/sync.js', "host.extrasKey() !== photos || (!asked && busy());", "host.extrasKey() !== photos;", 'client'),
  ('client: a photo added while the newer plan was on its way is replaced', 'js/sync.js', "&& !old()) || host.extrasKey() !== photos || ", "&& !old()) || ", 'client'),
  ('client: a photo that is only here is not sent before the plan beside it is replaced', 'js/sync.js', "      await photosUp(st.files).catch(error => { st.photoNote = error.message; });\n      return host", "      return host", 'client'),
  ('client: a farm photo changed on both devices is written over the cloud\'s', 'js/sync.js', "&& mapDigest((await host.extras()).map) !== (cfg.mapKey || null)) return false;", "&& false) return false;", 'client'),
  ('client: a farm photo that is not the cloud\'s stays beside the cloud\'s plan', 'js/sync.js', " && mapDigest((await host.extras()).map) === (cfg.mapKey || null);", ";", 'client'),
  ('client: a device left without its farm photo never gets it back', 'js/sync.js', "...photos.etags, ...bare, extrasKey });", "...photos.etags, extrasKey });", 'client'),
  ('client: a newer plan waits without end on a page left in use', 'js/sync.js', "return overdue() ? false : wait();", "return wait();", 'client'),
  ('client: a newer plan opens though a photo that is only here could not be sent', 'js/sync.js', "      return host.extrasKey() === cfg.extrasKey;\n", "      return true;\n", 'client'),
  ('client: a change made while the newer plan was on its way leaves the page saying nothing', 'js/sync.js', "      if (stopped) return wait();   // changed or in use meanwhile: the next look", "      if (stopped) return true;   // changed or in use meanwhile: the next look", 'client'),
  ('client: a plan the page could not open is tried again at every look', 'js/sync.js', "      if (st.refused === etag && !asked) return false;\n", "", 'client'),
  ('client: the sample plan is sent', 'js/sync.js', "if (!cloud) return sample ? 'nothing' : 'push-first';", "if (!cloud) return 'push-first';", 'client'),
  ('client: a plan in each, never synced: it sends', 'js/sync.js', "if (!base) return 'ask-first';", "if (!base) return 'push';", 'client'),
  ('client: the passphrase is kept in the browser', 'js/sync.js', "return enter(at, got.token, label, options);", "const done = await enter(at, got.token, label, options); keep({ pass: String(passphrase) }); return done;", 'client'),
  ('client: with no connection it says all is well', 'js/sync.js', "st.tries += 1; set('waiting', error.message);", "st.tries += 1; set('in-step');", 'client'),
  ('client: a stored plan that will not open is synced anyway', 'js/sync.js', "          if (mode === 'held') { set('held'); return; }\n", "", 'client'),
  ('client: after opening the cloud\'s plan it does not note what it holds', 'js/sync.js', "keep({ base: etag, key: opened.key, savedAt: meta.savedAt || null, line:", "keep({ base: etag, savedAt: meta.savedAt || null, line:", 'client'),
  ('client: a whole plan loaded over the open one is sent like any change', 'js/sync.js', "const whole = !!replace || loadedSince(), line", "const whole = !!replace, line", 'client'),
  ('client: "keep this plan" does not ask the cloud to keep the other', 'js/sync.js', "return solo(() => push(st.cloud.etag, true));", "return solo(() => push(st.cloud.etag, false));", 'client'),
  ('client: photos are sent every time', 'js/sync.js', "      if (mine === cfg.extrasKey) {\n", "      if (false) {\n", 'client'),
  ('client: a photo kept here as the cloud\'s plan opened is never sent', 'js/sync.js', "const extrasKey = opened.unsentPhotos ? null : await syncedExtrasKey({ ...cfg, ...photos.etags });", "const extrasKey = await host.extrasKey();", 'client'),
  ('client: photos added on another device are not fetched', 'js/sync.js', "? photosDown(remote) : false;", "? false : false;", 'client'),
  # the service's version 3, and the plan kept to compare with
  ('worker: an older planner writes over a newer one\'s plan', 'worker/lrf-plan-sync.js', "if (there && (metaOf(there).m || 0) > (meta.m || 0)) return json(409,", "if (false) return json(409,", 'worker'),
  ('worker: an older planner is refused with "sign in again"', 'worker/lrf-plan-sync.js', "return json(409, { error: 'This device is running an older planner. Reload the page.'", "return json(401, { error: 'This device is running an older planner. Reload the page.'", 'worker'),
  ('worker: a planner\'s number is not kept with the plan', 'worker/lrf-plan-sync.js', "  if (Number.isInteger(meta.m) && meta.m > 0 && meta.m < 1000) out.m = meta.m;", "  if (false) out.m = meta.m;", 'worker'),
  ('worker: a plan\'s line is not kept with it', 'worker/lrf-plan-sync.js', "'name', 'enc', 'why', 'line']", "'name', 'enc', 'why']", 'worker'),
  ('worker: the plan before a join is not kept', 'worker/lrf-plan-sync.js', "    if (meta.merged && !replace) {   // `merged` is true or absent: readMeta keeps nothing else\n", "    if (false) {\n", 'worker'),
  ('worker: the plans before a join are never thinned', 'worker/lrf-plan-sync.js', "  if (before) { try { await pruneMerges(bucket, now); } catch (_) {", "  if (before) { try { } catch (_) {", 'worker'),
  ('worker: a joined plan that did not land leaves its "plan before" behind', 'worker/lrf-plan-sync.js', "await dropStale(bucket, before, autoBefore);\n    const current", "await dropStale(bucket, autoBefore);\n    const current", 'worker'),
  ('worker: of the plans before a join only the last ten are kept, not the first of each hour', 'worker/lrf-plan-sync.js', "if (key >= since && !hours.has(hour)) {", "if (false) {", 'worker'),
  ('worker: a plan replaced on purpose by a joined plan is kept twice', 'worker/lrf-plan-sync.js', "    if (meta.merged && !replace) {", "    if (meta.merged) {", 'worker'),
  ('worker: any word under "merged" counts as a joined plan', 'worker/lrf-plan-sync.js', "  if (meta.merged === true) out.merged = true;", "  if (meta.merged) out.merged = true;", 'worker'),
  ('worker: a planner\'s number has no ceiling', 'worker/lrf-plan-sync.js', "meta.m > 0 && meta.m < 1000) out.m = meta.m;", "meta.m > 0) out.m = meta.m;", 'worker'),
  ('worker: a page can write a "plan before a join" of its own', 'worker/lrf-plan-sync.js', " && !m[2].startsWith('merge-')) {", ") {", 'worker'),
  ('client: the plan sent is not kept to compare with', 'js/sync.js', "      await keepPlan(done.plan.etag, p.text, p.key);   // what the cloud now holds is this very text. Last: nothing above waits for the database\n", "", 'client'),
  ('client: the plan opened from the cloud is not kept to compare with', 'js/sync.js', "      await keepPlan(etag, text, opened.key);\n", "", 'client'),
  ('client: a browser in step with no plan kept never fetches one', 'js/sync.js', "await ensureKept().catch(", "await Promise.resolve(false).catch(", 'client'),
  ('client: with a database that refuses, the cloud\'s plan is fetched at every look', 'js/sync.js', "if (st.kept === cfg.base || st.keptTried === cfg.base) return", "if (st.kept === cfg.base) return", 'client'),
  ('client: a kept plan that cannot be written fails the send', 'js/sync.js', "        st.kept = null; st.keptNote = (error && error.message) || 'The plan to compare with could not be kept.';", "        throw error;", 'client'),
  ('client: the page says a plan is kept when none is', 'js/sync.js', "kept: !!cfg.base && st.kept === cfg.base, keptNote", "kept: !!cfg.base, keptNote", 'client'),
  ('client: leaving the cloud leaves the kept plan behind', 'js/sync.js', "if (kept && !st.keptOff && !quiet()) Promise.resolve().then(() => kept.clear()).catch(() => {});", "", 'client'),
  ('client: a window that only shows the plan empties the kept plan', 'js/sync.js', "if (kept && !st.keptOff && !quiet()) Promise.resolve()", "if (kept && !st.keptOff) Promise.resolve()", 'client'),
  ('client: a fetch of the plan to keep that fails is not tried again', 'js/sync.js', "      const res = await call('GET', '/plan', { raw: true }), meta = readMeta(res), etag = res.headers.get('x-lrf-etag');   // a fetch that fails is tried again at the next look\n", "      st.keptTried = cfg.base;\n      const res = await call('GET', '/plan', { raw: true }), meta = readMeta(res), etag = res.headers.get('x-lrf-etag');\n", 'client'),
  ('client: a plan fetched after the cloud moved is kept all the same', 'js/sync.js', "      if (etag !== cfg.base) return false;   // the cloud moved between the look and the fetch: the next look says so\n", "", 'client'),
  ('client: a plan the database refused is fetched again at the next look', 'js/sync.js', "        st.keptTried = etag;   // refused for this very plan: the look that follows does not fetch it to be refused again\n", "", 'client'),
  ('client: the kept plan is asked of a database that did not answer', 'js/sync.js', "if (!kept || st.keptOff || !cfg.base || behind", "if (!kept || !cfg.base || behind", 'client'),
  ('client: a plan loaded while the sent plan is being kept is not marked as loaded', 'js/sync.js', "st.snoozed = null; st.loads = loads;\n      await keepPlan(done.plan.etag, p.text, p.key);", "st.snoozed = null;\n      await keepPlan(done.plan.etag, p.text, p.key); st.loads = host.loads();", 'client'),
  ('worker: a copy that cannot be taken away turns "changed" into an error', 'worker/lrf-plan-sync.js', "await dropStale(bucket, before, autoBefore);\n    const current", "if (before) await bucket.delete(before);\n    await dropStale(bucket, autoBefore);\n    const current", 'worker'),
  ('worker: a thinning that fails turns a stored plan into an error', 'worker/lrf-plan-sync.js', "  if (before) { try { await pruneMerges(bucket, now); } catch (_) {", "  if (before) { await pruneMerges(bucket, now); try { } catch (_) {", 'worker'),
  ('client: the kept plan is handed out after a whole plan was loaded over the open one', 'js/sync.js', "if (!kept || st.keptOff || !cfg.base || behind || loadedSince()) return null;   // a database that did not answer is not waited for again\n      const loads = host.loads(), base = cfg.base;\n      try { const k = await answered(kept.get()); return k && k.etag === base && cfg.base === base && !behind && host.loads() === loads && !loadedSince() ? k : null; }", "if (!kept || st.keptOff || !cfg.base || behind) return null;\n      const loads = host.loads(), base = cfg.base;\n      try { const k = await answered(kept.get()); return k && k.etag === base && cfg.base === base && !behind ? k : null; }", 'whole plan is loaded over the open one, the kept plan is not handed out'),
  ('client: the kept plan is handed out for a stored plan that is behind', 'js/sync.js', "if (!kept || st.keptOff || !cfg.base || behind || loadedSince()) return null;   // a database that did not answer is not waited for again\n      const loads = host.loads(), base = cfg.base;\n      try { const k = await answered(kept.get()); return k && k.etag === base && cfg.base === base && !behind && host.loads()", "if (!kept || st.keptOff || !cfg.base || loadedSince()) return null;\n      const loads = host.loads(), base = cfg.base;\n      try { const k = await answered(kept.get()); return k && k.etag === base && cfg.base === base && host.loads()", 'stored plan that is behind'),
  ('client: a plan kept under another stamp is handed out as the plan to compare with', 'js/sync.js', "return k && k.etag === base && cfg.base === base", "return k && cfg.base === base", 'kept under another stamp than the one'),
  ('client: the kept plan is handed out after a plan was loaded while it was read', 'js/sync.js', "&& cfg.base === base && !behind && host.loads() === loads && !loadedSince() ? k : null;", "? k : null;", 'while the kept plan is being read'),
  ('client: a page opened again does not read what it has kept', 'js/sync.js', "st.kept = n ? n.etag : null; }", "st.kept = null; }", 'client'),
  ('client: a database that never answers leaves the send waiting', 'js/sync.js', "try { await answered(kept.put({ etag, text, key, at: new Date().toISOString() }));", "try { await kept.put({ etag, text, key, at: new Date().toISOString() });", 'client'),
  ('client: a database that did not answer is asked again at every send', 'js/sync.js', "t = later(() => { st.keptOff = true; reject(", "t = later(() => { reject(", 'client'),
  ('client: the plan is kept before the stamp it is kept under is noted', 'js/sync.js', "      keep({ base: done.plan.etag, key: p.key, savedAt: p.savedAt, line, opened, sent: null, crewKey: null });\n", "      await keepPlan(done.plan.etag, p.text, p.key); keep({ base: done.plan.etag, key: p.key, savedAt: p.savedAt, line, opened, sent: null, crewKey: null });\n", 'client'),
  ('client: an invite sends a local plan to an empty slot', 'js/sync.js', "    if (!cloud && invite) return 'nothing';\n", "", 'client'),
  ('client: connecting via invite does not remember holdFirst', 'js/sync.js', "      keep({ holdFirst: holds ? true : null });\n", "", 'client'),
  ('client: signing in again to the same farm lets go a plan that waits for a word', 'js/sync.js', "sameHome ? cfg.holdFirst : ", "sameHome ? null : ", 'to that same farm'),
  ('client: a second window opens another farm over a closed one', 'js/sync.js', "!sameHome && host.mode() !== 'sample') throw", "!sameHome && host.mode() === 'plan') throw", 'in a second window either'),
  ('worker: copy ignores expectedEtag and copies a plan written after head', 'worker/lrf-plan-sync.js', "if (expectedEtag && obj.etag !== expectedEtag) {", "if (false) {", 'worker'),
  ('worker: day copy overwrites an existing daily copy instead of using onlyIfAbsent', 'worker/lrf-plan-sync.js', "if (onlyIfAbsent) {", "if (false) {", 'worker'),
  ('worker: stale day copy still proceeds to putIf instead of returning 412', 'worker/lrf-plan-sync.js', "if (copied === 'stale') return moved();\n      if (copied === 'copied') dayBefore", "if (copied === 'copied') dayBefore", 'worker'),
  ('worker: a farm that saves itself keeps thirty days', 'worker/lrf-plan-sync.js', "season ? LIMITS.season : LIMITS.days", "LIMITS.days", 'worker'),
  ('worker: no hours are kept', 'worker/lrf-plan-sync.js', "wasHour = season ? hour(was.savedAt) : null;", "wasHour = null;", 'worker'),
  ('worker: hours are kept for the farm at the root address', 'worker/lrf-plan-sync.js', "wasHour = season ? hour(was.savedAt) : null;", "wasHour = hour(was.savedAt);", 'worker'),
  ('worker: hours are never thinned', 'worker/lrf-plan-sync.js', "  if (hourBefore) await pruneHours(bucket, now);\n", "", 'worker'),
  ('worker: the hours are told as if they were named versions', 'worker/lrf-plan-sync.js', "...days.map(o => row(o, 'day'))]", "...days.map(o => row(o, 'day')), ...hours.map(o => row(o, 'hour'))]", 'worker'),
  ('worker: failed next-day write leaves behind premature day/ copy when same-day edit won', 'worker/lrf-plan-sync.js', "if (still(wasDay)) await dropStale(bucket, dayBefore);", "if (false) await dropStale(bucket, dayBefore);", 'worker'),
  ('worker: failed next-day write deletes day/ copy that concurrent next-day winner relied on', 'worker/lrf-plan-sync.js', "if (still(wasDay)) await dropStale(bucket, dayBefore);", "if (true) await dropStale(bucket, dayBefore);", 'worker'),
  ('worker: a new sheet drops the interview answers', 'worker/lrf-plan-sync.js', "_choices: previous?._choices, ", "", 'interview answers survive'),
  ('worker: interview answers written over a newer sheet', 'worker/lrf-plan-sync.js', "  if (input.version !== record.etag) return reply(412, { changed: true });\n  const at = new Date().toISOString(), day = at.slice(0, 10);\n  const count = (previous?.day", "  const at = new Date().toISOString(), day = at.slice(0, 10);\n  const count = (previous?.day", 'answers from an old sheet'),
  ('client: #530 syncedExtrasKey treats missing thumbsKey as matching any local thumbs', 'js/sync.js', "const cloudThumbsKey = 'thumbsKey' in next ? next.thumbsKey : (next.thumbsEtag ? null : thumbsDigest({}));", "const cloudThumbsKey = 'thumbsKey' in next ? next.thumbsKey : thumbsDigest(parseThumbs(ex && ex.thumbs));", 'client'),
  ('client: #530 pull overwrites unsent local variety photos when cloud thumbnails also changed', 'js/sync.js', "openThumbs = JSON.stringify(mergeThumbs(cfg.thumbBase || null, localThumbs, parseThumbs(photos.thumbs)));", "openThumbs = photos.thumbs;", 'client'),
  ('client: #530 photosDown overwrites a variety photo added while cloud thumbnails were fetching', 'js/sync.js', "if ((await host.extrasKey()) !== before) return false;", "if (false) return false;", 'client'),
  ('client: #530 photosDown marks a photo added during host.photos as already sent', 'js/sync.js', "const extrasKey = await syncedExtrasKey({ ...cfg, ...got.etags });", "const extrasKey = await host.extrasKey();", 'client'),
  ('client: #530 photosUp overwrites a variety photo added while merged thumbnails were uploading', 'js/sync.js', "if (applyThumbs != null && (exBefore !== exAfter || (await host.extrasKey()) !== exAfter)) {", "if (false) {", 'client'),
  ('client: #530 photosUp marks a photo added during host.photos as already sent', 'js/sync.js', "change.extrasKey = await syncedExtrasKey({ ...cfg, ...change });", "change.extrasKey = await host.extrasKey();", 'client'),
  ('client: #530 photosUp marks a photo added during host.extras read as already sent', 'js/sync.js', "change.extrasKey = exBefore === exAfter && matchesNext(ex, { ...cfg, ...change }) ? exAfter : null;", "change.extrasKey = exAfter;", 'client'),
  ("client: the crew's records are put in while the page is in use", 'js/sync.js', "        if (busy()) {\n          schedule('crew', timing.idle);\n          return;\n        }\n        st.crewNote", "        st.crewNote", 'client'),
  ("client: the crew's records are put in a plan the grower has changed since", 'js/sync.js', "&& !quiet() && host.key() === cfg.key && !loadedSince();", "&& !quiet() && !loadedSince();", 'client'),
  ("client: two devices with the crew's records alone ask which plan to keep", 'js/sync.js', "const crewOnly = () => !!cfg.crewKey &&", "const crewOnly = () => false && !!cfg.crewKey &&", 'client'),
  ("client: a plan with the grower's own change on the crew's is replaced with nobody asked", 'js/sync.js', "&& host.mode() === 'plan' && host.key() === cfg.crewKey;", "&& host.mode() === 'plan';", 'client'),
  ("client: the crew's records are put in and not sent", 'js/sync.js', "      keep({ crewKey: host.key() });\n      await push(cfg.base);", "      keep({ crewKey: host.key() });", 'client'),
  ("client: a list of the crew's that was begun again is not read from its start", 'js/sync.js', "st.crew.seq < upTo ? 0 : host.crew.since()", "host.crew.since()", 'client'),
  ("client: what was taken back is not read again after a join", 'js/sync.js', "st.crew.seq === upTo && host.crew.since() === upTo", "st.crew.seq === upTo", 'client'),
  ("client: a crew's list that can't be read stops the sync", 'js/sync.js', "        st.crewNote = (error && error.message) || 'What the crew sent could not be read.';\n        return;", "        throw error;", 'client'),
  ("client: the crew's copy is sent from a plan the cloud does not hold", 'js/sync.js', "const may = () => inStep() && (now || !busy()) && host.crew", "const may = () => (now || !busy()) && host.crew", 'client'),
  ("client: the crew's copy is sent again at every look", 'js/sync.js', "        if (!may() || cfg.crewSent === as(host.crew.copies())) return;\n", "        cfg.crewSent = null;\n", 'client'),
  ("client: what is to be picked changes, and the crew is not sent it", 'js/sync.js', "`${cfg.base} ${copy.m} ${copy.key}`", "`${cfg.base} ${copy.m}`", 'client'),
  ("client: the crew's copy says it holds none of their records", 'js/sync.js', "n: host.crew.upTo(), m: copy.m", "n: 0, m: copy.m", 'client'),
  ("client: the crew's copy goes before what was taken back is read again", 'js/sync.js', " && host.crew.since() === host.crew.upTo();\n      const as", ";\n      const as", 'client'),
  ("client: an order book read earlier takes the place of a newer one", 'js/sync.js', "        await host.crew.ready();\n", "", 'client'),
  ("client: the plan open here changes while the order book is read, and an unsent one goes", 'js/sync.js', "        await host.crew.ready();\n        if (!may()) return;\n", "        await host.crew.ready();\n", 'client'),
  ("client: the grower's own plan waits for the crew's copy", 'js/sync.js', "          await crewIn();\n      }).then(() => crewOut(reason === 'people'))", "          await crewIn();\n          await crewOut(reason === 'people');\n      })", 'client'),
  ("client: what changes while a copy is on its way is not sent after it", 'js/sync.js', "        while (asked) {", "        while (false) {", 'client'),
  ("client: a copy that is refused counts as sent", 'js/sync.js', "        // the cloud moved on while it was sent: the", "        keep({ crewSent: as(host.crew.copies()) });\n        // the cloud moved on while it was sent: the", 'client'),
  ("client: someone let in while the page is in use waits for the plan", 'js/sync.js', "inStep() && (now || !busy()) && host.crew", "inStep() && !busy() && host.crew", 'client'),
  ("client: someone let in after the last one was taken off elsewhere gets no copy", 'js/sync.js', "        keep({ crewSent: null });   // with", "        // with", 'client'),
  ("client: the key of someone let in stays in this browser", 'js/sync.js', "        await lookNow();\n        return got;", "        await lookNow();\n        keep({ crewKeys: got });\n        return got;", 'client'),
  ("client: the page of jobs is noted as sent after it was turned off", 'js/sync.js', "if (st.day === false && cfg.daySent) keep({ daySent: null });", "", 'client'),
  ("client: a page of jobs goes with orders that were read earlier", 'js/sync.js', "        if (due) await host.farmday.ready();\n", "", 'client'),
  ("client: a page of jobs goes at every look", 'js/sync.js', "        const due = inStep() && cfg.daySent !== as();\n", "        cfg.daySent = null;\n        const due = inStep();\n", 'client'),
  ("client: the orders change, and the page of jobs is not sent", 'js/sync.js', "`${cfg.base} ${host.farmday.key()}`", "`${cfg.base}`", 'client'),
  ("client: a page of jobs that another one came between is left", 'js/sync.js', "if (!there || there.etag !== base) throw error;", "throw error;", 'client'),
  ("client: a page of jobs that is refused is not said", 'js/sync.js', "note = (error && error.message) || 'The jobs", "note = '' && 'The jobs", 'client'),
  ("client: a page of jobs is sent from a plan the cloud does not hold", 'js/sync.js', "tries < 2 && st.day && inStep() && cfg", "tries < 2 && st.day && cfg", 'client'),
  ("client: a page of jobs is made while the page is in use", 'js/sync.js', "      if (used()) return;\n", "", 'client'),
  ("client: a page of jobs that finds the page in use waits for the next look", 'js/sync.js', "        dayWaits = later(() => dayOut(false), timing.idle);\n", "", 'client'),
  ("client: what waits for a look waits for the page of jobs too", 'js/sync.js', "then(() => { dayOut(reason === 'people'); })", "then(() => dayOut(reason === 'people'))", 'client'),
  ("client: what is not known yet is said to be off", 'js/sync.js', "day: st.day ?? null,", "day: !!st.day,", 'client'),
  ("client: turned on while the page is in use, no page of jobs goes", 'js/sync.js', "if (now || !busy()) return false;", "if (!busy()) return false;", 'client'),
  ("client: a page of jobs goes though the page came into use while the orders were read", 'js/sync.js', "        if (due && used()) return;\n", "", 'client'),
  ("client: what another window turns on or off is thought to be known", 'js/sync.js', "{ st.day = null; set('held'); return; }", "{ set('held'); return; }", 'client'),
  ("client: no page of jobs goes with a new key", 'js/sync.js', "        const { key } = await call('POST', '/farmday');\n        keep({ daySent: null });", "        const { key } = await call('POST', '/farmday');", 'client'),
  ("client: the key of the page of jobs stays in this browser", 'js/sync.js', "        const { key } = await call('POST', '/farmday');\n        keep({ daySent: null });", "        const { key } = await call('POST', '/farmday');\n        keep({ daySent: null, dayKey: key });", 'client'),
  ('worker: #908 friend farm /state leaks chefOrigin', 'worker/lrf-plan-sync.js', "chefOrigin: url.pathname.startsWith('/f/') ? undefined : chefPage(url, env),", "chefOrigin: chefPage(url, env),", 'worker'),
  ('worker: #908 friend farm can reach /chef/links', 'worker/lrf-plan-sync.js', "if ((path === '/chef/links' || path.startsWith('/chef/links/')) && !url.pathname.startsWith('/f/')) return chefLinks(request, bucket, origin, path);", "if (path === '/chef/links' || path.startsWith('/chef/links/')) return chefLinks(request, bucket, origin, path);", 'worker'),
  ('worker: #908 friend farm can reach /chef/requests', 'worker/lrf-plan-sync.js', "if (path === '/chef/requests' && method === 'GET' && !url.pathname.startsWith('/f/')) return chefRequests(request, bucket, origin);", "if (path === '/chef/requests' && method === 'GET') return chefRequests(request, bucket, origin);", 'worker'),
  ('worker: #908 pre-existing friend farm link stays publicly readable at /f/<slug>/chef/s/<token>', 'worker/lrf-plan-sync.js', "if (!ready || !chef.key || chef.unset || chef.slug) return chefUnknown(origin);", "if (!ready || !chef.key || chef.unset) return chefUnknown(origin);", 'worker'),
  ('worker: #908 pre-existing friend farm link still accepts /f/<slug>/chef/s/<token>/batches', 'worker/lrf-plan-sync.js', "if (!match || !ready || !chef.key || chef.unset || chef.slug) return chefUnknown(origin);", "if (!match || !ready || !chef.key || chef.unset) return chefUnknown(origin);", 'worker'),
  ('client: #908 cheflinks accepts /f/<slug> friend farm paths', 'js/cheflinks.js', "return new URL(service.base).pathname === '/' ? service : null;", "return /^\\/(?:f\\/[a-z0-9-]+\\/?)?$/.test(new URL(service.base).pathname) ? service : null;", 'worker'),
  ('client: #908 cheflinks ignores friendsFarm()', 'js/cheflinks.js', "if (app.friendsFarm?.()) return null;", "if (false && app.friendsFarm?.()) return null;", 'worker'),
  ('client: #908 cheflinks fabricates chefOrigin when absent', 'js/cheflinks.js', "if (!origin) return '';", "if (!origin) return 'https://chef.example';", 'worker'),
  ('client: #990 cheflinks waiting reports another window on a friend farm', 'js/cheflinks.js', "if (!ownerService()) return 'Kitchens are waiting for the farm’s cloud connection. Check Cloud sync, then try again.';", "if (false && !ownerService()) return 'Kitchens are waiting for the farm’s cloud connection. Check Cloud sync, then try again.';", 'worker'),
  ('worker: #1053 chefFood drops variety weekly amounts', 'worker/lrf-plan-sync.js', "        item.weekly = v.weekly;\n", "", 'worker'),
  ('worker: #1053 chefFood drops variety price', 'worker/lrf-plan-sync.js', "      if (v.price !== undefined) item.price = price(v.price);\n", "", 'worker'),
  ("worker: #1876 a likely week's amount reaches the kitchen", 'worker/lrf-plan-sync.js', "weekly: hold(item.weekly), likely:", "weekly: item.weekly, likely:", 'worker'),
  ("worker: #1876 a variety's amount in a likely week reaches the kitchen", 'worker/lrf-plan-sync.js', "v.weekly ? { ...v, weekly: hold(v.weekly) } : v", "v", 'worker'),
  ("worker: #1876 a tray's amount in a likely week reaches the kitchen", 'worker/lrf-plan-sync.js', "mixes: sheet.trays.mixes.map(line)", "mixes: sheet.trays.mixes", 'worker'),
  ("worker: #1876 a likely week turns on the world's midnight, not the farm's", 'worker/lrf-plan-sync.js', "const today = Date.parse(hsDay(now).day);", "const today = Date.parse(new Date(now * 1000).toISOString().slice(0, 10));", 'worker'),
  ("worker: #1876 a promise comes a week late", 'worker/lrf-plan-sync.js', "item.ahead * 604800000 > today", "(item.ahead - 1) * 604800000 > today", 'worker'),
  ("worker: #1876 a kitchen orders from a likely week", 'worker/lrf-plan-sync.js', "const shown = token ? chefKitchen(sheet) : sheet;", "const shown = sheet;", 'worker'),
  ("worker: #1876 the farm reviews an order without its own amounts", 'worker/lrf-plan-sync.js', "const shown = token ? chefKitchen(sheet) : sheet;", "const shown = chefKitchen(sheet);", 'worker'),
  ("worker: #1876 a likely week refuses an ask above the farm's figure", 'worker/lrf-plan-sync.js', "likely || total <= r.weekly[i] ||", "total <= r.weekly[i] ||", 'worker'),
  ("worker: #1876 a promised week takes any ask", 'worker/lrf-plan-sync.js', "total <= sums.get(key)", "r.ahead", 'worker'),
  ("worker: #1876 a higher ask not answered yet blocks the whole plan", 'worker/lrf-plan-sync.js', " || total <= sums.get(key)", "", 'worker'),
  ("worker: #1876 an ask for a week that ends with nothing blocks the whole plan", 'worker/lrf-plan-sync.js', "(offered || amount <= stands?.amount)", "offered", 'worker'),
  ("worker: #1876 an ask for a week that ends with nothing can grow", 'worker/lrf-plan-sync.js', "amount <= stands?.amount", "stands", 'worker'),
  ("worker: #1876 a standing ask loses its variety's name", 'worker/lrf-plan-sync.js', "      variantName ||= stands?.variantName || '';\n", "", 'worker'),
  ("worker: #1876 an ask above the amount stands on a crop with no promise", 'worker/lrf-plan-sync.js', "    if (!products.get(row)?.ahead) continue;\n", "", 'worker'),
  ("worker: #1876 an older planner page shows the amounts held back", 'worker/lrf-plan-sync.js', "const promises = sent || chefPromises(JSON.parse(text));", "const promises = sent || new Map();", 'worker'),
  ("worker: #1876 a promise is not remembered", 'worker/lrf-plan-sync.js', "if (sent && now !== text) await", "if (false) await", 'worker'),
  ("worker: #1876 a promise cannot be ended", 'worker/lrf-plan-sync.js', "    else delete row.ahead;\n  }", "  }", 'worker'),
  ("worker: #1876 a promise of no weeks is kept", 'worker/lrf-plan-sync.js', "Number.isInteger(n) && n >= 1", "Number.isInteger(n)", 'worker'),
  ("worker: #1876 a second unit of a promised crop shows its amounts", 'worker/lrf-plan-sync.js', " || promises.get(row.id.split('__')[0])", "", 'worker'),
  ("worker: #1876 a crop with no harvest left forgets the varieties a kitchen liked", 'worker/lrf-plan-sync.js', "    if (!liked?.length) continue;\n", "    continue;\n", 'worker'),
  ("worker: #1876 a page open since before the amount came is told its amounts are wrong", 'worker/lrf-plan-sync.js', "        chefItems(chefKitchen(food, 0), input.items, earlier);\n        return reply(412, { changed: true });", "        throw Error();", 'worker'),
]
PAGE = [
  ('app: a stored plan held at start-up is not held from sync', 'js/appsave.js', "mode: () => (state.unreadable || elsewhere() ? 'held'", "mode: () => (elsewhere() ? 'held'"),
  ('app: a change is not handed to sync', 'js/app.js', "    save.folderSoon();\n    save.touchSync();\n    emit('plan');\n  }", "    save.folderSoon();\n    emit('plan');\n  }"),
  ('app: the indicator says nothing of the cloud', 'js/appsave.js', "else if (c.status === 'in-step' && info.state === 'saved' && c.savedAt) { text = filed ?", "else if (false) { text = filed ?"),
  ('app: the plan\'s fingerprint counts its bookkeeping', 'js/app.js', "    const text = JSON.stringify({ ...plan, lrfNext: keep });", "    const text = JSON.stringify(plan);"),
  ('page: the newer-plan strip is not shown', 'js/backupui.js', "show = App.state.ready && (c.status === 'conflict' || !!c.offer || told);", "show = App.state.ready && (c.status === 'conflict' || told);"),
  ('app: the plan replaced by the cloud\'s is not kept', 'js/appsave.js', "      if (replacing) state.lastAuto = await snapshot(extra.why || `Before loading ${file.name}`, { auto: true, skipSame: true, join: !!extra.may });", "      if (replacing) state.lastAuto = extra.exact ? { id: 'none' } : await snapshot(extra.why || `Before loading ${file.name}`, { auto: true, skipSame: true, join: !!extra.may });"),
  ('app: a plan that opens by itself replaces a change made in the last moment', 'js/appsave.js', "      if (extra.may && !extra.may()) return false;   // nothing below waits: the plan replaced is the one just asked about\n", ""),
  ('app: plans that open by themselves push the start-of-day snapshots out', 'js/appsave.js', "skipSame: true, join: !!extra.may });", "skipSame: true });"),
  ('app: a plan that opens by itself puts up a question', 'js/appsave.js', "      if (extra.may && replacing && !state.lastAuto && !extra.older) return false;\n", ""),
  ('app: a newer plan is drawn over a form half filled in', 'js/appsave.js', "const halfTyped = () => [...typed].some(el => ", "const halfTyped = () => [...typed].some(el => !el.form && "),
  ('app: a newer plan is drawn over a figure typed on the Map', 'js/appsave.js', "dialog *, #pbar *')", "dialog *, #pbar *, #mapPage *')"),
  ('app: a search left with the cursor in it holds the newer plan back', 'js/appsave.js', "[type=\"search\"], ", ""),
  ('page: "keep this plan" does not ask', 'js/backupui.js', "confirmLabel: 'Save over the cloud’s', danger: true });\n    if (!ok) return false;", "confirmLabel: 'Save over the cloud’s', danger: true });"),
  ('page: "open the cloud\'s plan" over changed work does not ask', 'js/backupui.js', "    if (dirty) {\n      const m = (c.cloud && c.cloud.meta) || {};", "    if (false) {\n      const m = (c.cloud && c.cloud.meta) || {};"),
  ('app: with no connection the indicator shows alarm', 'js/appsave.js', "else if (c.status === 'waiting' && info.state === 'saved') { text = filed ?", "else if (c.status === 'waiting' && info.state === 'saved') { state2 = 'error'; text = filed ?"),
  ('app: no snapshot at the first change of a day', 'js/app.js', "    save.startOfDay();   // the plan as it stood before the first change of a day is kept as a snapshot\n", ""),
  ('app: a "start of day" snapshot at every opening of the page', 'js/appsave.js', "today = options.daily ? kept.find(s => s.why === 'day:' + options.daily) : null;", "today = null;"),
  ('app: a named snapshot is not copied to the cloud', 'js/appsave.js', "          if (!record.auto && !made.partial) sendSnapshot(record, made.text);", ""),
  ('app: going back to a snapshot does not ask', 'js/appsave.js', "      if (!options.asked) {\n        const at = new Date(row.at), ok =", "      if (false) {\n        const at = new Date(row.at), ok ="),
  ('app: going back cannot be taken back', 'js/appsave.js', "    const before = state.lastAuto;   // the plan as it was a moment ago, kept by importBackup", "    const before = null;"),
  ('app: deleting a snapshot leaves the cloud\'s copy', 'js/appsave.js', "      if (row.cloud && sync && sync.info().configured) await sync.dropSnap(row.kind, row.id);", ""),
  ('app: automatic snapshots are never thinned', 'js/snapshots.js', "    if (record.auto) await prune();", ""),
  ('kept: the plan is kept under a stamp of its own making, not the cloud\'s', 'js/kept.js', "const note = { etag: record.etag, key:", "const note = { etag: 'x' + record.etag, key:"),
  ('kept: the text is not written with its stamp', 'js/kept.js', "store.put(record.text, 'text'); return store.put(note, 'note');", "return store.put(note, 'note');"),
  ('app: a stored plan that will not open: sync is not even started', 'js/app.js', "      save.startSync();   // nothing is sent or opened by itself in this state; the cloud's plan can be asked for\n", ""),
  ('page: #908 Kitchens is a page without chefOrigin or on friend farms', 'js/harvestview.js', "const chefReady = () => chefOwner() && !!App.sync()?.chefOrigin?.() && (!root.LRFChefLinks || root.LRFChefLinks.available());", "const chefReady = () => !framed && App.syncInfo().configured;"),
  ('page: #908 Forecast ignores sync updates when chefOrigin arrives', 'js/harvestview.js', "if (syncKey() === drawnSync) return;", "if (true || syncKey() === drawnSync) return;"),
  ('page: #990 Kitchens has no page in a second window of the owner\'s farm', 'js/harvestview.js', "const chefShown = () => chefReady() || (chefOwner() && !!App.windowState());", "const chefShown = () => chefReady();"),
  ('page: #990 Kitchens is a page in a friend farm second window', 'js/harvestview.js', "const chefShown = () => chefReady() || (chefOwner() && !!App.windowState());", "const chefShown = () => chefReady() || (!framed && App.syncInfo().configured && !!App.windowState());"),
]

def run(cmd, timeout, env=None):
    out, err = alone(cmd, timeout, env=env)
    return out.replace('\ntimed out', '') + '\n' + err + ('\nTIMEOUT' if out.endswith('\ntimed out') else '')
def fails(out):
    seen = [l[5:].strip()[:110] for l in out.splitlines() if l.startswith('FAIL ')]
    return seen or (['THE TEST STOPPED WITHOUT A REPORT'] if ' passed' not in out and '"passed"' not in out else [])

if mode == 'list': print(json.dumps({'node': len(NODE), 'page': len(PAGE)})); sys.exit(0)
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print('with no fault in it the check gives no result: nothing can be shown to be caught', flush=True); return None
    if names: print('with no fault in it the check already fails, so these lines catch nothing: ' + '; '.join(names)[:700], flush=True)
    return set(names)
faults = [f for f in (NODE if mode == 'node' else PAGE) if not words or any(w in f[0] for w in words)]
faults = faults[int(os.environ.get('FROM', '0')):int(os.environ.get('TO', '999'))]
out = []
STOPS = ('the test ran to its end', 'the check ran to its end', 'THE TEST STOPPED')   # a test that only stops has named no line: that is not a catch
for fault in ([(None, None, None, None)] if faults else []) + faults:
    name, rel, a, b = fault[:4]
    if mode == 'node':
        work = os.path.join(scratch, 'mut-node'); shutil.rmtree(work, ignore_errors=True)
        shutil.copytree(os.path.join(app, 'js'), os.path.join(work, 'js')); shutil.copytree(os.path.join(repo, 'worker'), os.path.join(work, 'worker')); shutil.copytree(os.path.join(repo, 'tools'), os.path.join(work, 'tools'), ignore=shutil.ignore_patterns('reader', '*.py'))
    else:
        work = os.path.join(scratch, 'mut-page'); shutil.rmtree(work, ignore_errors=True); shutil.copytree(app, work)
    if name is not None:
        path = os.path.join(work, rel); src = open(path, encoding='utf-8').read()
        if src.count(a) != 1:
            out.append({'fault': name, 'broken': True, 'caught': False, 'by': 'THE FAULT DID NOT APPLY (%d places)' % src.count(a)}); print('BROKEN ' + json.dumps(out[-1]), flush=True); continue
        open(path, 'w', encoding='utf-8').write(src.replace(a, b))
    if mode == 'node':
        seen = fails(run(['node', os.path.join(work, 'tools', 'sync_worker_test.mjs')], 120)) + fails(run(['node', os.path.join(work, 'tools', 'sync_client_test.mjs'), os.path.join(work, 'js'), os.path.join(os.path.dirname(app), 'old', 'js')], 120))   # with the build before's client beside it, as the run of every push has it
        if name is None and seen:   # these two print a failing line with its figures after its name, so the lines of two runs cannot be matched by name
            print('with no fault in it the tests already fail: nothing can be shown to be caught: ' + '; '.join(seen)[:500], flush=True); already = None; continue
    else:
        got = run([sys.executable, '-I', checker, work, os.path.join(scratch, 'mut-shots'), repo], 900, env={**os.environ, 'STOP_AT_FAIL': '1'})
        try: seen = [str(x) for x in json.loads(got[got.rindex('{"passed"'):].split('\n')[0])['failed']]   # the names of the lines that failed, as the check's last line gives them
        except Exception: seen = ['THE TEST STOPPED WITHOUT A REPORT']
    named = [x for x in seen if not x.startswith(STOPS)]
    if name is None: already = unfaulted(named, bool(named) or not seen); continue
    named = [x for x in named if already is not None and x not in already]
    out.append({'fault': name, 'caught': bool(named), 'by': (named or [x + ' (which fails with no fault in it too)' if not x.startswith(STOPS) else x for x in seen])[:2]}); print(('caught ' if named else 'MISSED ') + json.dumps(out[-1]), flush=True)
print(json.dumps({'mode': mode, 'faults': len(out), 'caught': sum(1 for o in out if o['caught']), 'missed': [o['fault'] for o in out if not o['caught'] and not o.get('broken')], 'broken': [o['fault'] for o in out if o.get('broken')]}))
