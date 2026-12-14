"""Deliberate faults in the order import service (worker/lrf-order-import.js): each is put into a copy of the Worker and must
make tools/order_import_test.mjs fail a line that passes with no fault in it.

usage: python3 -I mutate_orders.py <repo-dir> <scratch-dir> [worker | list] [words...]
"""
import json, os, shutil, subprocess, sys
repo, scratch = sys.argv[1:3]
mode = sys.argv[3] if len(sys.argv) > 3 else 'worker'; words = sys.argv[4:]
W = 'worker/lrf-order-import.js'
FAULTS = [
  ('the same message is read again when delivered twice', "if (await env.ORDERS.get(seenKey)) { tally.skipped++; continue; }", "if (false) { tally.skipped++; continue; }"),
  ('a message already on a record is applied again', "if (rec.sources.some(s => s.message === msgId || (rfc && s.rfc === rfc))) {", "if (false) {"),
  ('a forwarded copy adds its lines again', "if (!rec.lines.length && !rec.ignored) {", "if (true) {"),
  ('mail the owner sent is read', "if (own.includes(mail.from) || ", "if ("),
  ('status mail adds lines', "if (x.kind === 'order') {", "if (x.kind === 'order' || x.kind === 'status') {"),
  ('a confirmation after shipping sets the order back to placed', "if (!rec.status || status === 'cancelled' || (rec.status !== 'cancelled' && RANK[status] > RANK[rec.status])) rec.status = status;", "rec.status = status;"),
  ('a status before its order is not marked as waiting', "if (!was) rec.awaiting_confirmation = true;", ""),
  ('an order with no lines is not flagged for a look', "if (!kept.length && !rec.ignored) note(rec, NO_LINES);", "if (false) note(rec, NO_LINES);"),
  ('PDFs are not sent as documents', "...pdfs.map(p => ({ type: 'document'", "...[].map(p => ({ type: 'document'"),
  ('card numbers are sent to be read', "${scrub(mail.text)}", "${mail.text}"),
  ('keys outside the shape are kept', "const out = { kind: raw.kind,", "const out = { ...raw, kind: raw.kind,"),
  ('ignored lines are kept', "const kept = x.lines.filter(l => l.category !== 'ignore');", "const kept = x.lines;"),
  ('a stale history id stops the run', "if (e.status !== 404) throw e;", "throw e;"),
  ('a failed message is dropped, not queued', "if (q.tries + 1 < LIMITS.tries) left.push", "if (false) left.push"),
  ('the place read to is not kept', "if (found.historyId) await env.ORDERS.put('history:'", "if (false) await env.ORDERS.put('history:'"),
  ('the OAuth state is not checked', "if (m[3] !== await signState(env, `${m[1]}.${m[2]}`)) return null;", ""),
  ('a token for another account is kept', "if (lower(profile.emailAddress) !== mailbox) return page(400, `You signed", "if (false) return page(400, `You signed"),
  ('any 404 is taken for a deleted message', "if (e.gone) { tally.skipped++; continue; }", "if (e.status === 404) { tally.skipped++; continue; }"),
  ('a known sender takes the vendor name the mail gives', "if (known) x.vendor = known.name;", "if (known && !x.vendor) x.vendor = known.name;"),
  ('the record key uses the vendor name as read', "`incoming/orders/${slug(vendorKey(vendor) || 'unknown')}--", "`incoming/orders/${slug(vendor)}--"),
  ('the index is not written again for a message already on its record', "await writeIndex(env, [was, ...paired], at, stub ? [] : await stubsOf(env, key, msgId, mail));", ""),
  ('a listing past its pages moves the place read to', "if (found.more) await env.ORDERS.put('paging:'", "if (false) await env.ORDERS.put('paging:'"),
  ('the model variable is not used', "model: modelOf(env),", "model: MODEL,"),
  ('a long order number is scrubbed as a card', "replace(CARD, cardRun)", "replace(CARD, '[removed]')"),
  ('an order number is scrubbed when read back', "order_number: codeField(raw.order_number, 40),", "order_number: str(raw.order_number, 40),"),
  ('a classifier reply out of its shape is taken for no', "if (!got || typeof got.order_mail !== 'boolean') throw", "if (false) throw"),
  ('a message past its last try leaves no record', "await apply(env, mailbox, q.id, { from: '', subject: '', text: '', rfcId", "await (async () => {})(env, mailbox, q.id, { from: '', subject: '', text: '', rfcId"),
  ('a later order mail with other lines is not flagged', "} else if (lineSet(x.lines.filter(l => l.category !== 'ignore')) !== lineSet(rec.lines)) {", "} else if (false) {"),
  ('an alias matches inside another name', "v.aliases.some(a => a && k === vendorKey(a))", "v.aliases.some(a => a && k.includes(vendorKey(a)))"),
  ('a stale carried page stops the mailbox', "if (!(carried && e.status === 400)) throw e;", "throw e;"),
  ('a run-wide failure is charged to each message as a try', "if (e.runWide) { stopped", "if (false) { stopped"),
  ('a refused key is taken for one message\'s trouble', "const runWideStatus = s => s === 401 ||", "const runWideStatus = s => s === 1 ||"),
  ('a status with no order number makes a record of its own', "if (x.kind === 'status' && !x.order_number) return", "if (false) return"),
  ('the PDFs in one request are not capped in total', "total + size > LIMITS.pdfTotal", "false"),
  ('PDFs left out do not flag the order', "leftOut ? `${leftOut} PDF", "false ? `${leftOut} PDF"),
  ('a mail in two mailboxes is applied twice', "s.message === msgId || (rfc && s.rfc === rfc)", "s.message === msgId"),
  ('a mail with no number is keyed by its Gmail id', "recordKey(vendor, x.order_number, mailId(msgId, mail))", "recordKey(vendor, x.order_number, msgId)"),
  ('a stub is left beside its order once read', "for (const k of removed) await env.PLAN.delete(k).catch(stopsRun('delete', k));", ""),
  ('a stub counts as its mail applied', "const was = found && found.stub && !stub ? null : found;", "const was = found;"),
  ('stubs are taken away only for a numbered reading', "await writeIndex(env, [rec, ...pair], at, stub ? [] :", "await writeIndex(env, [rec, ...pair], at, stub || !x.order_number ? [] :"),
  ('a mail already applied does not sweep the stub it left', "await writeIndex(env, [was, ...paired], at, stub ? [] : await stubsOf(env, key, msgId, mail));", "await writeIndex(env, [was, ...paired], at);"),
  ('the Message-ID is not kept on the queue', "if (q && mail.rfcId) q.rfc = mail.rfcId;", ""),
  ('a stub taken away stays in the index', "if (removed.length) index.orders = ", "if (false) index.orders = "),
  ('a reading out of its shape is kept as an empty order', "if (!got.ok) throw new Error('The reading was not in its shape (' + got.why + ')');", "if (!got.ok) return { ok: true, value: { kind: 'order', vendor: 'Unknown vendor', order_number: null, status: null, lines: [], order_date: null, carrier: null } };"),
  ('a reading cut off at its length limit is taken as read', "if (body && body.stop_reason === 'max_tokens')", "if (false)"),
  ('a reading is held to 4000 tokens', "readTokens: 16000", "readTokens: 4000"),
  ('a no-number order and its numbered status mail are not flagged', "const firstRule = e => sameVendor &&", "const firstRule = e => false &&"),
  ('the front page names the mailboxes', "lines.push(`${on} of", "lines.push(all.join(', ') + ` ${on} of"),
  ('a reading with no vendor name is filed under one shared name', "else if (!canonicalVendor(x.vendor)) { x.vendor =", "else if (false) { x.vendor ="),
  ('the state never expires', "if (!m || +m[2] < Math.floor(now() / 1000)) return null;", "if (!m) return null;"),
  ('one order under two spellings of its vendor is not flagged', "(p.startsWith(q) || q.startsWith(p))", "false"),
  ('a stored object that cannot be read is taken for absent', "catch (_) { const e = new Error('A stored object could not be read (' + String(key).slice(0, 60) + ')'); e.runWide = true; throw e; }", "catch (_) { return null; }"),
  ('a forwarded copy with the same lines is not flagged', "|| (!!mine && e.lines > 0 && e.ls === fnv(mine) &&", "|| (false &&"),
  ('a status note whose vendor came from its sender is not flagged', "|| (x.kind === 'status' && !!x.order_number && !!x.vendorFromSender &&", "|| (false &&"),
  ('a repeat order under another number is flagged', "(!x.order_number || !e.order_number || e.order_number === x.order_number)", "true"),
  ('a new order opens every record the index lists', "if (!old && !onEntry(o)) continue;", ""),
  ('a refused bucket read is charged to the message as a try', "const o = await bucket.get(key).catch(stopsRun('read', key));", "const o = await bucket.get(key);"),
  ('a confirmation after a sender-named status note of its number is not flagged', "|| (x.kind === 'order' && !!x.order_number && !!e.awaiting && !!e.fs &&", "|| (false &&"),
  ('a stub is made beside the record its mail is already on', "if (other && !other.stub && (other.sources || []).some(x => x.rfc === rfc)) return", "if (false) return"),
  ('an unreadable stored value is taken for absent', "catch (_) { const e = new Error('A stored value could not be read (' + String(key).slice(0, 60) + ')'); e.runWide = true; throw e; }", "catch (_) { return fallback; }"),
  ('a refused stub on the last try does not stop the run', "if (e2 && e2.runWide) {", "if (false) {"),
  ('a 404 from the Claude API is charged to each message', "|| r.status === 404 ||", "||"),
  ('a PDF-only mail from an unknown sender is passed over unread', "if (!known && !mail.pdfs.length && !ORDERY.test(", "if (!known && !ORDERY.test("),
  ('the classifier is not shown the PDF', "classified = await classify(env, mail, pdfs.slice(0, 1));", "classified = await classify(env, mail, []);"),
  ('filling in a waiting record clears its duplicate flag', "else if (rec.needs_look) { rec.needs_look = rec.needs_look.replace(NO_LINES, '').trim(); if (!rec.needs_look) delete rec.needs_look; }", "else delete rec.needs_look;"),
  ('a later warning writes over an earlier one', "if (!r.needs_look) r.needs_look = text; else if (!r.needs_look.includes(text)) r.needs_look += ' ' + text;", "r.needs_look = text;"),
  ('a stub landing on a real record marks it a stub', "if (stub && (!found || found.stub)) rec.stub = true;", "if (stub) rec.stub = true;"),
  ('a free mail domain is taken for a vendor', "return d ? (FREE_MAIL.has(d) ? a : d) : '';", "return d;"),
  ('a refused delete of a stub is charged to the mail as a try', "await env.PLAN.delete(k).catch(stopsRun('delete', k));", "await env.PLAN.delete(k);"),
  ('an alias inside a longer name gives a known vendor\'s name', "v.aliases.some(a => a && k === vendorKey(a))", "v.aliases.some(a => a && (k === vendorKey(a) || (' ' + n.replace(/[^a-z0-9']+/g, ' ') + ' ').includes(' ' + a + ' ')))"),
  ('the index is written over another run\'s write', "else put = await putIfAbsent(env, KEY, body, opts);", "else put = await env.PLAN.put(KEY, body, opts);"),
  ('a run does not wait for another to finish', "if (held && +held.until > now()) return null;", ""),
  ('the lock is taken without a condition', "{ until: now() + LOCK_MS }), { onlyIf: { etagMatches: o.etag } })", "{ until: now() + LOCK_MS }))"),
  ('an existing index is written over another run\'s write', "put = await env.PLAN.put(KEY, body, { ...opts, onlyIf: { etagMatches: o.etag } })", "put = await env.PLAN.put(KEY, body, opts)"),
  ('a card number far from card wording is sent', "return (digits.length === 15 || digits.length === 16) &&", "return false &&"),
  ('the first lock is made without a condition', "const made = await putIfAbsent(env, LOCK, JSON.stringify({ until: now() + LOCK_MS }), {});", "const made = await env.PLAN.put(LOCK, JSON.stringify({ until: now() + LOCK_MS }));"),
  ('any failure of a conditional first write falls back to a plain write', "if (e instanceof TypeError) return", "if (true) return"),
  ('a retry indexes only its own record, not the ones flagged with it', "for (const k of was.may_match || []) { const o = await getJson(env.PLAN, k); if (o) paired.push(o); }", ""),
  ('a last four after asterisks is sent', "|\\*{2,}[ \\u00a0./-]?)\\d{4}\\b/gi;   // a run of *", "|\\b\\*{2,}[ \\u00a0./-]?)\\d{4}\\b/gi;   // a run of *"),
  ('an unchanged queue is written again', "if (text === storedQueue) return;", ""),
  ('a queue write refused with a 429 is not made again', "await sleep(1000);\n        await env.ORDERS.put('queue:' + mailbox, text);", "throw e;"),
  ('a card followed by its expiry is sent', "const seps = [...run.matchAll(/[ \\u00a0./-]/g)].map(m => m.index);", "const seps = [];"),
  ('a backorder update does not move its line\'s date', "for (const l of x.lines) for (const mine of rec.lines) if (l.backorder_until && l.item_code && l.item_code === mine.item_code) mine.backorder_until = l.backorder_until;", ""),
  # #405: OAuth hardening, untrusted-sender isolation, and extended card scrubbing
  ('ADMIN_KEY is ignored on /oauth/start', "if (!given || !(await sameSecret(given, adminKey))) return page(401, 'Sign-in requires the admin key.');", ""),
  ('OAuth callback accepts a missing browser cookie', "if (!cookieNonce || !(await sameSecret(cookieNonce, nonce))) return page(400, 'This sign-in did not start in this browser. Start again from /oauth/start.');", ""),
  ('OAuth callback state can be replayed', "await env.ORDERS.delete('oauth:' + nonce);", ""),
  ('untrusted sender can cancel or poison a known vendor order', "const isolate = untrustedKnown && !(x.kind === 'order' && baseFound && !baseFound.stub && !baseFound.awaiting_confirmation && baseFound.lines.length > 0);", "const isolate = false;"),
  ('untrusted sender duplicate order can still alter status', "const canChangeStatus = !(untrustedKnown && !isolate);", "const canChangeStatus = true;"),
  ('isolated unverified order with no base record is left unflagged', "if (isolate) note(rec, 'This mail named a known supplier from an outside address. Open the mail before accepting it.');", "if (isolate && (x.kind === 'status' || baseFound)) note(rec, 'This mail named a known supplier from an outside address. Open the mail before accepting it.');"),
  ('index entry drops unverified flag for isolated orders', "unverified: !!r.unverified_sender,", "unverified: false,"),
  ('card text in order_number is kept by codeField', "if (t.includes('[removed]') || CARD_WORDS.test(t) || CARD_CODE.test(t)) return null;", "if (t.includes('[removed]')) return null;"),
  # #425: balanced JSON parsing, record-before-may_match writes, and mid-run queue checkpointing
  ('Claude reply uses greedy brace regex instead of parsing', "return extractJsonObject(text);", "const m = /\\{[\\s\\S]*\\}/.exec(text); if (!m) return null; try { return JSON.parse(m[0]); } catch (_) { return null; }"),
  ('may_match partners are updated before the new record is saved', "await putJson(env.PLAN, key, rec);\n    if (pair.length) {\n      await linkPartners(env, rec, pair, at);\n    }", "if (pair.length) {\n      await linkPartners(env, rec, pair, at);\n    }\n    await putJson(env.PLAN, key, rec);"),
  ('retry path does not backfill missing may_match partner links', "await linkPartners(env, was, paired, at);", ""),
  ('queue progress is not checkpointed mid-run', "if (!stopped && (checkpoint || now() - lastQueueWrite >= 1000)) {", "if (false && !stopped && (checkpoint || now() - lastQueueWrite >= 1000)) {"),
  ('queue progress is not flushed when the loop aborts unexpectedly', "if (!queueWriteFailed) {", "if (false && !queueWriteFailed) {"),
]
picked = [f for f in FAULTS if all(w in f[0] for w in words)]
if mode == 'list': print(json.dumps({'worker': len(picked)})); sys.exit(0)
def copy():
    d = os.path.join(scratch, 'orders'); shutil.rmtree(d, ignore_errors=True)
    os.makedirs(os.path.join(d, 'worker')); shutil.copytree(os.path.join(repo, 'tools'), os.path.join(d, 'tools'))
    shutil.copy(os.path.join(repo, W), os.path.join(d, W)); return d
def run(d):
    p = subprocess.run(['node', 'tools/order_import_test.mjs'], cwd=d, capture_output=True, text=True, timeout=120)
    return {l[5:].split(' {')[0].split(' [')[0].split(' "')[0] for l in p.stdout.splitlines() if l.startswith('FAIL ')}, p.stdout
d = copy(); base, out = run(d)
if base: print('the check fails with no fault in it: ' + ', '.join(sorted(base))); sys.exit(1)
caught, missed, broken = 0, [], []
for name, old, new in picked:
    d = copy(); path = os.path.join(d, W); src = open(path).read()
    if src.count(old) != 1: broken.append(name); print('BROKEN  ' + name); continue
    open(path, 'w').write(src.replace(old, new)); failed, _ = run(d)
    if failed: caught += 1; print('caught  ' + name + '  (' + sorted(failed)[0] + ')')
    else: missed.append(name); print('MISSED  ' + name)
print(json.dumps({'set': 'orders', 'mode': 'worker', 'faults': len(picked), 'caught': caught, 'missed': missed, 'broken': broken}))
sys.exit(0 if caught == len(picked) else 1)
