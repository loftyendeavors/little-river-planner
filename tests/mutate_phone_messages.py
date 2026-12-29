"""Deliberate faults in messages on the grower's phone (worker/messages/, and the way to it in worker/lrf-plan-sync.js): each is put
into a copy and must make tools/messages_worker_test.mjs fail a line that passes with no fault in it.

usage: python3 -I mutate_phone_messages.py <repo-dir> <scratch-dir> [worker | list] [words...]
"""
import json, os, shutil, subprocess, sys

repo, scratch = sys.argv[1:3]
mode = sys.argv[3] if len(sys.argv) > 3 else 'worker'
words = sys.argv[4:]
P, S, Y = 'worker/messages/push.mjs', 'worker/messages/service.mjs', 'worker/lrf-plan-sync.js'

FAULTS = [
  (P, 'any address on the internet is written to', "HOSTS.some(host => host.test(url.hostname))", "true"),
  (P, 'an address with a port is written to', " && !url.port", ""),
  (P, 'a name that only starts like Apple is written to', r"/^[a-z0-9-]+\.push\.apple\.com$/", r"/^[a-z0-9-]+\.push\.apple\.com/"),
  (P, 'a key off the curve is kept, and found out at the first freeze', "    await point(bytesOf(p256dh));\n", ""),
  (P, 'the words are sealed without their end mark', "Uint8Array.of(2)", "Uint8Array.of(0)"),
  (P, 'the phone\'s own secret is left out of the encryption', "hkdf(shared, bytesOf(phone.auth)", "hkdf(shared, new Uint8Array(16)"),
  (P, 'a message too long is sent anyway', "if (text.length > MOST)", "if (false)"),
  (P, 'the signature names the wrong push service', "aud: origin", "aud: about"),
  (P, 'the signature lasts longer than Apple takes', "life: 12 * 3600", "life: 48 * 3600"),
  (P, 'a new signature for every message', "if (old && old.key", "if (false && old.key"),
  (P, 'an old signature is used until it has run out', "old.exp - now > SIGNED.spare", "old.exp - now > 0"),
  (P, 'an old key\'s signature is used after the key was changed', "old.key === key.open", "true"),
  (P, 'the secret\'s own words come out in an error', "  } catch (_) {\n    // the cause is not passed on: a parser's own words can quote the secret\n    throw new Error('The secret MESSAGE_KEY can’t be read.');", "  } catch (error) {\n    throw new Error('The secret can’t be read: ' + error.message + secret);"),
  (P, 'asked in a way Cloudflare refuses, so nothing is ever sent', "redirect: 'manual'", "redirect: 'error'"),
  (P, 'an elsewhere is followed', "redirect: 'manual'", "redirect: 'follow'"),
  (P, 'no answer is taken for sent', "return { ok: false, status: 0, why: '' };", "return { ok: true };"),
  (P, 'any refusal is taken for sent', "if (response.ok) return", "if (response.status) return"),
  (P, 'a phone is dropped when its push service is down', "response.status === 404 || response.status === 410", "response.status >= 400"),
  (P, 'a 404 does not end an address', "response.status === 404 || ", ""),
  (P, 'Apple\'s reason is lost', "? said : ''", "? '' : ''"),
  (P, 'an iPhone may hold the message back', "ttl: String(ttl), urgency,", "ttl: String(ttl), urgency: 'low',"),
  (S, 'an ended address is never forgotten', "if (result.gone) await forget(bucket, phone.id);", ""),
  (S, 'an ended address is not told to the phone', "if (result.gone) return off();", ""),
  (S, 'forgetting one phone forgets all', "phones.filter(p => p.id !== id) : false", "[] : false"),
  (S, 'a test goes to the first phone on the list', "phones.find(p => p.id === ask.id)", "phones.at(-1)"),
  (S, 'addresses are sent back to the planner', "phones.map(({ id, name, at }) => ({ id, name, at }))", "phones"),
  (S, 'a list that can\'t be read is started again empty', "if (!Array.isArray(kept?.phones)) throw new Error('The list of phones can’t be read.');", "if (!Array.isArray(kept?.phones)) return { phones: [], etag: obj.etag };"),
  (S, 'two phones turned on at once: one is lost', "{ onlyIf, httpMetadata", "{ httpMetadata"),
  (S, 'phones without end', "full = others.length >= LIMITS.phones;", "full = false;"),
  (S, 'a phone already on a full list can\'t say yes again', "full = others.length >= LIMITS.phones;", "full = phones.length >= LIMITS.phones;"),
  (S, 'turned on twice, listed twice', "phones.filter(p => p.id !== id);\n    full", "phones.slice();\n    full"),
  (S, 'a damaged signature stops every message', "  } catch (_) { /* none yet */ }", "  } finally { /* none yet */ }"),
  (S, 'the message is not in the form an iPhone shows by itself', "{ web_push: 8030", "{ web_push: 1"),
  (S, 'an unanswered test is called a refusal', "if (!result.status) return fail(504", "if (false) return fail(504"),
  (Y, 'anyone signed in to a friend\'s farm reaches the messages', "return url.pathname.startsWith('/f/') ? json(404, { error: 'Nothing is served at that address.' }, origin) : messages(", "return messages("),
  (Y, 'the sign-in goes on to the message service', "{ method, body: bytes, signal", "{ method, headers: request.headers, body: bytes, signal"),
  (Y, 'without the binding the planner gets an error', "if (!env.MESSAGES) return method === 'GET' ?", "if (!env.MESSAGES) return method === 'NONE' ?"),
  (Y, 'the inner error is shown', "{ error: 'The message service did not answer.' }", "{ error: 'inner detail' }"),
]

picked = [f for f in FAULTS if all(w in f[1] for w in words)]
if mode == 'list':
  print(json.dumps({'worker': len(picked)}))
  sys.exit(0)

def copy():
  d = os.path.join(scratch, 'phonemessages')
  shutil.rmtree(d, ignore_errors=True)
  shutil.copytree(os.path.join(repo, 'tools'), os.path.join(d, 'tools'), ignore=shutil.ignore_patterns('node_modules'))
  shutil.copytree(os.path.join(repo, 'worker'), os.path.join(d, 'worker'))
  return d

def run(d):
  p = subprocess.run(['node', 'tools/messages_worker_test.mjs'], cwd=d, capture_output=True, text=True, timeout=60)
  return {l[5:] for l in p.stdout.splitlines() if l.startswith('FAIL ')}, p.stdout

base, out = run(copy())
if base or ' passed' not in out:
  print('the check fails with no fault in it: ' + ', '.join(sorted(base)))
  sys.exit(1)

caught, missed, broken = 0, [], []
for file, name, old, new in picked:
  d = copy()
  path = os.path.join(d, file)
  with open(path, encoding='utf8') as f:
    src = f.read()
  if src.count(old) != 1:
    broken.append(name)
    print('BROKEN  ' + name)
    continue
  with open(path, 'w', encoding='utf8') as f:
    f.write(src.replace(old, new))
  failed, _ = run(d)
  if failed:
    caught += 1
    print('caught  ' + name + '  (' + sorted(failed)[0].split(' {')[0][:70] + ')')
  else:
    missed.append(name)
    print('MISSED  ' + name)

print(json.dumps({'set': 'phonemessages', 'mode': 'worker', 'faults': len(picked), 'caught': caught, 'missed': missed, 'broken': broken}))
sys.exit(0 if caught == len(picked) else 1)
