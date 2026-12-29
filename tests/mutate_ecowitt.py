"""Deliberate faults in the Ecowitt soil collector (worker/lrf-ecowitt-collector.js): each is put into a copy of the
Worker and must make tools/ecowitt_worker_test.mjs fail a line that passes with no fault in it.

usage: python3 -I mutate_ecowitt.py <repo-dir> <scratch-dir> [worker | list] [words...]
"""
import json, os, shutil, subprocess, sys

repo, scratch = sys.argv[1:3]
mode = sys.argv[3] if len(sys.argv) > 3 else 'worker'
words = sys.argv[4:]
W = 'worker/lrf-ecowitt-collector.js'

FAULTS = [
  ('asked in a way Cloudflare refuses, so no probe is ever read', "redirect: 'manual', signal", "redirect: 'error', signal"),
  ('unauthenticated read is allowed', "if (!left) return json(401, { error: 'signin' }, origin);", "if (false) return json(401, { error: 'signin' }, origin);"),
  ('expired owner token is accepted', "if (!m || +m[2] <= nowSec) return 0;", "if (!m) return 0;"),
  ('friend v2 token is accepted', r"const m = /^Bearer (v1)\.(\d{9,12})\.([A-Za-z0-9_-]{20,90})$/.exec(raw);", r"const m = /^Bearer (v1|v2\.[a-z0-9-]+)\.(\d{9,12})\.([A-Za-z0-9_-]{20,90})$/.exec(raw);"),
  ('any origin is answered', "const allowedOrigin = origin => PLANNERS.includes(origin) || isLocal(origin);", "const allowedOrigin = () => true;"),
  ('POST is allowed on read-only endpoints', "if (request.method !== 'GET') return json(405, { error: 'Use GET.' }, origin);", "if (false) return json(405, { error: 'Use GET.' }, origin);"),
  ('missing SYNC_KEY fails open', "if (!syncKey) return json(503, { error: 'No passphrase is set on this Worker (the secret SYNC_KEY).' }, origin);", "if (false) return json(503, { error: 'No passphrase is set on this Worker (the secret SYNC_KEY).' }, origin);"),
  ('replay dedupe is skipped', "if (seen.has(sig)) {", "if (false && seen.has(sig)) {"),
  ('backfill re-stamps observedAt to collection time', "observedAt: new Date(sec * 1000).toISOString(),\n          collectedAt,\n          capture: 'backfill'", "observedAt: collectedAt,\n          collectedAt,\n          capture: 'backfill'"),
  ('stale live poll re-stamps observedAt to collection time', "observedAt: new Date(sec * 1000).toISOString(),\n        collectedAt,\n        capture: 'live'", "observedAt: collectedAt,\n        collectedAt,\n        capture: 'live'"),
  ('backfill moves lastLiveObservedAt', "gwState.channels[obs.channel] = {\n      ...prev,\n      lastObservedAt: maxObsAt,\n      metrics\n    };", "gwState.channels[obs.channel] = {\n      ...prev,\n      lastObservedAt: maxObsAt,\n      lastLiveObservedAt: obs.observedAt,\n      metrics\n    };"),
  ('moisture-only channel invents extended metrics', "return info.extended ? ['soilmoisture', 'temperature', 'ec'] : ['soilmoisture'];", "return ['soilmoisture', 'temperature', 'ec'];"),
  ('history request asks for all instead of soil callbacks', "call_back: callbacks.join(',')", "call_back: 'all'"),
  ('second gateway overwrites first gateway day shard', "const dayKey = (gatewayId, date) => `${PREFIX}days/${gatewayId}/${date}.json`;", "const dayKey = (gatewayId, date) => `${PREFIX}days/${date}.json`;"),
  ('HTTP 429 backoff window is ignored', "if (Number.isFinite(state.backoffUntil) && startMs < state.backoffUntil) {", "if (false && startMs < state.backoffUntil) {"),
  ('Retry-After header is ignored on 429', "const retryAfterSec = parseRetryAfterSeconds(response.headers && response.headers.get('retry-after'), now());", "const retryAfterSec = null;"),
  ('API call spacing sleep is skipped', "if (apiGate.lastCallMs > 0 && elapsed < LIMITS.apiGapMs) {", "if (false && elapsed < LIMITS.apiGapMs) {"),
  ('cursorAt advances even on failed live poll', "gwReport.error = safeMsg;", "gwState.cursorAt = pollSec;\n          gwReport.error = safeMsg;"),
  ('history retry cap is bypassed', "if (tries >= LIMITS.windowRetries) {", "if (false) {"),
  ('MAC address is accepted as opaque gateway id', "if (!ID_RE.test(rawId) || isDeviceIdentifier(rawId)) {", "if (!ID_RE.test(rawId)) {"),
  ('MAC address is accepted as gateway label', "if (!LABEL_RE.test(rawLabel) || isDeviceIdentifier(rawLabel)) {", "if (!LABEL_RE.test(rawLabel)) {"),
  ('vendor MAC is persisted in state', "const freshGatewayState = gw => ({\n  id: gw.id,\n  label: gw.label,", "const freshGatewayState = gw => ({\n  id: gw.id,\n  mac: gw.mac,\n  label: gw.label,"),
  ('corrupt day shard is overwritten as empty', "throw new Error(`Stored soil day ${date} could not be read.`);", "return { shard: { v: VERSION, gatewayId, date, observations: [] }, etag: obj.etag, exists: true };"),
  ('corrupt collector state resets silently', "throw new Error('Stored collector state could not be read.');", "return { state: freshState(cadenceSeconds), etag: obj.etag };"),
  ('unrecoverable history hole leaves no gap record', "if (b - a > holeThreshold || (i === 1 && goesOnBefore) || (i === edges.length - 1 && goesOnAfter)) {", "if (false) {"),
  ('unconfigured scheduled run still polls Ecowitt', "if (!appKey || !apiKey || gwConfig.invalid || !gwConfig.gateways.length) {", "if (false) {"),
  ('concurrency lock does not block second run', "if (!lockEtag) {", "if (false) {"),
  ('future sensor timestamps are accepted', "if (!Number.isSafeInteger(sec) || sec < LIMITS.minEpochSec || sec > nowSec + LIMITS.futureSkewSec) {", "if (!Number.isSafeInteger(sec) || sec < LIMITS.minEpochSec) {"),
  ('missing battery keeps stale battery instead of null', "battery: ch.battery,", "battery: ch.battery || prev.battery,"),
  ('true zero moisture reading is dropped', "if (!Number.isFinite(raw)) return null;", "if (!raw || !Number.isFinite(raw)) return null;"),
  ('Celsius temperature is not converted to Fahrenheit', "const value = unit.endsWith('c') ? raw * 9 / 5 + 32 : raw;", "const value = raw;"),
  ('microsiemens EC is not divided to mS/cm', "const value = unit === 'us/cm' ? raw / 1000 : raw;", "const value = raw;"),
  ('canopy air probes are dropped', "const AIR_RE = /^temp_and_humidity_ch([1-8])$/;", "const AIR_RE = /^never$/;"),
  ('a leaf sensor is read as an air probe', "extended: false, canopy: 'leaf' };", "extended: false, canopy: 'air' };"),
  ('a canopy probe takes the soil meter battery', "? ['temp_humidity_sensor_ch']", "? ['soilmoisture_ec_sensor_ch']"),
  ('canopy sensors hide the missing hours of a soil meter', "const obsSecs = readingsForGaps(gwState, storedInWin).map(", "const obsSecs = storedInWin.map("),
  ('a gateway with canopy sensors only calls the hours it did hear missing', "return Object.keys(gwState.channels).some(isSoil) ? observations.filter(o => isSoil(o.channel)) : observations;", "return observations.filter(o => isSoil(o.channel));"),
  ('a canopy probe that dropped out marks hours the soil meter was read as missing', "stored = readingsForGaps(gwState, await readObservationsInSpan(bucket, gwState.id, win.startSec * 1000, win.endSec * 1000, null));", "stored = [];"),
  ('the end of a gap is lost where a window cuts it', "(i === 1 && goesOnBefore) || ", ""),
  ('a day that can not be read back stops the service', "  } catch (_) {\n    stored = [];\n  }", "  } finally {}"),
  ('inverted reading time span is accepted', "if (sinceMs > untilMs) return json(400, { error: 'The start time must be before the end time.' }, origin);", "if (false) return json(400, { error: 'The start time must be before the end time.' }, origin);"),
]

picked = [f for f in FAULTS if all(w in f[0] for w in words)]
if mode == 'list':
  print(json.dumps({'worker': len(picked)}))
  sys.exit(0)

def copy():
  d = os.path.join(scratch, 'ecowitt')
  shutil.rmtree(d, ignore_errors=True)
  os.makedirs(os.path.join(d, 'worker'))
  shutil.copytree(os.path.join(repo, 'tools'), os.path.join(d, 'tools'))
  shutil.copy(os.path.join(repo, W), os.path.join(d, W))
  shutil.copy(os.path.join(repo, 'worker/lrf-plan-sync.js'), os.path.join(d, 'worker/lrf-plan-sync.js'))
  return d

def run(d):
  p = subprocess.run(['node', 'tools/ecowitt_worker_test.mjs'], cwd=d, capture_output=True, text=True, timeout=60)
  return {l[5:] for l in p.stdout.splitlines() if l.startswith('FAIL ')}, p.stdout

d = copy()
base, out = run(d)
if base:
  print('the check fails with no fault in it: ' + ', '.join(sorted(base)))
  sys.exit(1)

caught, missed, broken = 0, [], []
for name, old, new in picked:
  d = copy()
  path = os.path.join(d, W)
  src = open(path).read()
  if src.count(old) != 1:
    broken.append(name)
    print('BROKEN  ' + name)
    continue
  open(path, 'w').write(src.replace(old, new))
  failed, _ = run(d)
  if failed:
    caught += 1
    print('caught  ' + name + '  (' + sorted(failed)[0].split(' {')[0][:60] + ')')
  else:
    missed.append(name)
    print('MISSED  ' + name)

print(json.dumps({'set': 'ecowitt', 'mode': 'worker', 'faults': len(picked), 'caught': caught, 'missed': missed, 'broken': broken}))
sys.exit(0 if caught == len(picked) else 1)
