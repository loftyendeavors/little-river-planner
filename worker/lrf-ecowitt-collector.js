/* Little River Farm Planner — Ecowitt soil collector (Cloudflare Worker).
 *
 * Polls configured Ecowitt V3 gateways on a 10–15 minute Cron Trigger, normalizes WH52 and moisture-only soil
 * observations, the air and leaf sensors in a crop's canopy, and their battery status where sent, backfills bounded
 * history gaps without re-stamping old points, and records unrecoverable outages explicitly. Never reads or writes
 * the planner's plan JSON or Hydrawise records.
 *
 * Bindings & environment (set by the owner in Cloudflare; never typed or stored in this repository):
 *   R2 bucket binding:  SOIL                     (writes strictly under ecowitt/)
 *   Secret:             SYNC_KEY                 (verifies owner v1 Bearer tokens from lrf-plan-sync.js)
 *   Secrets:            ECOWITT_APPLICATION_KEY, ECOWITT_API_KEY
 *   Secret:             ECOWITT_GATEWAYS         JSON array of { id, label?, mac?, imei?, channels? }
 *                       (or single-gateway fallback: ECOWITT_MAC / ECOWITT_IMEI + ECOWITT_GATEWAY)
 *   Variable, optional: CADENCE_MINUTES          10..15 (default 15)
 *   Cron Trigger:       *\/15 * * * *            (or *\/10 * * * *)
 *
 * Routes (authenticated with owner v1 Bearer token; strictly read-only):
 *   GET /                 setup status and count of configured gateways (never names IDs, MACs, or secrets)
 *   GET /soil/status      per-gateway cursors, latest channel timestamps, battery status, and recorded gaps
 *   GET /soil/readings    normalized observations and gaps for a bounded UTC time window (?since&until&gateway&channel)
 */
const VERSION = 1;
const PLANNERS = ['https://loftyendeavors.github.io', 'https://planner.farmerjosh.com'];   // both open the same planner, and devices use either
const PREFIX = 'ecowitt/';
const LOCK_KEY = 'ecowitt/lock.json';
const STATE_KEY = 'ecowitt/state.json';
const ECOWITT_REAL_TIME = 'https://api.ecowitt.net/api/v3/device/real_time';
const ECOWITT_HISTORY = 'https://api.ecowitt.net/api/v3/device/history';

const LIMITS = {
  gateways: 8,
  cadenceMin: 10,
  cadenceMax: 15,
  cadenceDefault: 15,
  apiGapMs: 1100,
  timeoutMs: 12000,
  lockMs: 5 * 60 * 1000,
  overlapSec: 300,
  windowSec: 6 * 3600,
  maxBackfillSec: 72 * 3600,
  historyCallsPerGateway: 4,
  windowRetries: 3,
  maxPendingWindows: 24,
  maxGapsPerGateway: 60,
  readMaxDays: 31,
  minEpochSec: 946684800,
  futureSkewSec: 60,
  backoffBaseSec: 60,
  backoffMaxSec: 3600,
  retryAfterMaxSec: 86400
};

const ID_RE = /^[a-z0-9][a-z0-9_-]{0,39}$/i;
const LABEL_RE = /^[a-z0-9][a-z0-9 _-]{0,39}$/i;
const SOIL_CH_RE = /^soil_ch([1-9]|1[0-6])$/;
const WH52_CANON_RE = /^soil_moisture_ec_ch([1-9]|1[0-6])$/;
const WH52_ALT_RE = /^ch_soil_ec_temp_hum([1-9]|1[0-6])$/;
const AIR_RE = /^temp_and_humidity_ch([1-8])$/;
const LEAF_RE = /^leaf_ch([1-8])$/;
const MAC_COLON_RE = /(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}/i;
const MAC_HEX_RE = /^[0-9a-f]{12}$/i;
const IMEI_RE = /\d{15}/;

const enc = new TextEncoder();
const isLocal = origin => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
const allowedOrigin = origin => PLANNERS.includes(origin) || isLocal(origin);

const cors = origin => ({
  'access-control-allow-origin': origin && allowedOrigin(origin) ? origin : PLANNERS[0],
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-max-age': '86400',
  'cache-control': 'no-store',
  vary: 'origin'
});

const json = (status, body, origin, extra) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', ...cors(origin), ...(extra || {}) }
});

const plain = (status, text) => new Response(text, {
  status,
  headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
});

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, '-')
  .replace(/\//g, '_')
  .replace(/=+$/, '');

const sha = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));

async function same(a, b) {
  const [x, y] = await Promise.all([sha('a\n' + a), sha('a\n' + b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) {
    diff |= x[i] ^ y[i];
  }
  return diff === 0;
}

async function signOwnerToken(secret, text) {
  const key = await crypto.subtle.importKey(
    'raw',
    await sha('lrf-plan-sync token v1\n' + secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

/** Verify owner v1 Bearer token from lrf-plan-sync.js. Friend v2 tokens are never accepted. */
export async function tokenLeft(secret, header, nowSec) {
  if (typeof secret !== 'string' || !secret.length) return 0;
  const raw = String(header || '');
  const m = /^Bearer (v1)\.(\d{9,12})\.([A-Za-z0-9_-]{20,90})$/.exec(raw);
  if (!m || +m[2] <= nowSec) return 0;
  const expected = await signOwnerToken(secret, `${m[1]}.${m[2]}`);
  return (await same(m[3], expected)) ? +m[2] - nowSec : 0;
}

export function isDeviceIdentifier(raw) {
  const text = String(raw == null ? '' : raw).trim();
  if (!text) return false;
  if (MAC_COLON_RE.test(text)) return true;
  if (MAC_HEX_RE.test(text)) return true;
  if (IMEI_RE.test(text)) return true;
  return false;
}

export function canonicalChannel(vendorKey) {
  const key = String(vendorKey || '').trim();
  let m = SOIL_CH_RE.exec(key);
  if (m) {
    const slot = Number(m[1]);
    return { channel: 'soil_ch' + slot, vendorKey: key, slot, extended: false };
  }
  m = WH52_CANON_RE.exec(key);
  if (m) {
    const slot = Number(m[1]);
    return { channel: 'soil_moisture_ec_ch' + slot, vendorKey: key, slot, extended: true };
  }
  m = WH52_ALT_RE.exec(key);
  if (m) {
    const slot = Number(m[1]);
    return { channel: 'soil_moisture_ec_ch' + slot, vendorKey: key, slot, extended: true };
  }
  m = AIR_RE.exec(key);
  if (m) return { channel: key, vendorKey: key, slot: Number(m[1]), extended: false, canopy: 'air' };
  m = LEAF_RE.exec(key);
  if (m) return { channel: key, vendorKey: key, slot: Number(m[1]), extended: false, canopy: 'leaf' };
  return null;
}

/** What a channel measures. The gateway's own indoor and outdoor air never reach here: they are not in the crop. */
function metricsOf(info) {
  if (info.canopy === 'air') return ['temperature', 'humidity'];
  if (info.canopy === 'leaf') return ['leaf_wetness'];
  return info.extended ? ['soilmoisture', 'temperature', 'ec'] : ['soilmoisture'];
}

/** The readings that say whether a gateway's history has a hole: its soil meters' where it has any, so a canopy sensor that went on sending never hides their missing hours. */
function readingsForGaps(gwState, observations) {
  const isSoil = channel => !canonicalChannel(channel)?.canopy;
  return Object.keys(gwState.channels).some(isSoil) ? observations.filter(o => isSoil(o.channel)) : observations;
}

function parseCadenceSeconds(env) {
  const raw = env && env.CADENCE_MINUTES != null ? String(env.CADENCE_MINUTES).trim() : '';
  if (!raw) return LIMITS.cadenceDefault * 60;
  const minutes = Number(raw);
  if (!Number.isInteger(minutes) || minutes < LIMITS.cadenceMin || minutes > LIMITS.cadenceMax) {
    return LIMITS.cadenceDefault * 60;
  }
  return minutes * 60;
}

function normalizeGatewayEntry(entry, index) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return { error: `Gateway entry ${index} is not an object.` };
  }
  const rawId = String(entry.id || '').trim();
  if (!ID_RE.test(rawId) || isDeviceIdentifier(rawId)) {
    return { error: `Gateway entry ${index} needs an opaque id.` };
  }
  const id = rawId.toLowerCase();
  const rawLabel = entry.label != null && String(entry.label).trim() ? String(entry.label).trim() : rawId;
  if (!LABEL_RE.test(rawLabel) || isDeviceIdentifier(rawLabel)) {
    return { error: `Gateway ${id} needs a plain display label without device identifiers.` };
  }
  const mac = typeof entry.mac === 'string' ? entry.mac.trim() : '';
  const imei = typeof entry.imei === 'string' ? entry.imei.trim() : '';
  if ((!mac && !imei) || /[\s]/.test(mac) || /[\s]/.test(imei) || mac.length > 40 || imei.length > 40) {
    return { error: `Gateway ${id} needs a valid MAC or IMEI.` };
  }
  let channels = null;
  if (entry.channels != null) {
    if (!Array.isArray(entry.channels) || entry.channels.length > 32) {
      return { error: `Gateway ${id} channels must be a list of channel keys.` };
    }
    channels = [];
    for (const ch of entry.channels) {
      const info = canonicalChannel(ch);
      if (!info) return { error: `Gateway ${id} lists an unsupported channel.` };
      if (!channels.includes(info.vendorKey)) channels.push(info.vendorKey);
    }
  }
  return { gateway: { id, label: rawLabel, mac, imei, channels } };
}

export function parseGateways(env) {
  const rawList = env && typeof env.ECOWITT_GATEWAYS === 'string' ? env.ECOWITT_GATEWAYS.trim() : '';
  if (rawList) {
    let parsed;
    try {
      parsed = JSON.parse(rawList);
    } catch (_) {
      return { gateways: [], invalid: true, error: 'ECOWITT_GATEWAYS is not valid JSON.' };
    }
    if (!Array.isArray(parsed) || !parsed.length || parsed.length > LIMITS.gateways) {
      return { gateways: [], invalid: true, error: 'ECOWITT_GATEWAYS must list 1 to 8 gateways.' };
    }
    const gateways = [];
    const seen = new Set();
    for (let i = 0; i < parsed.length; i++) {
      const got = normalizeGatewayEntry(parsed[i], i);
      if (got.error) return { gateways: [], invalid: true, error: got.error };
      if (seen.has(got.gateway.id)) return { gateways: [], invalid: true, error: 'Duplicate gateway id in ECOWITT_GATEWAYS.' };
      seen.add(got.gateway.id);
      gateways.push(got.gateway);
    }
    return { gateways, invalid: false, error: '' };
  }
  const mac = env && typeof env.ECOWITT_MAC === 'string' ? env.ECOWITT_MAC.trim() : '';
  const imei = env && typeof env.ECOWITT_IMEI === 'string' ? env.ECOWITT_IMEI.trim() : '';
  const label = env && typeof env.ECOWITT_GATEWAY === 'string' ? env.ECOWITT_GATEWAY.trim() : '';
  if (!mac && !imei && !label) return { gateways: [], invalid: false, error: '' };
  if ((!mac && !imei) || !label) {
    return { gateways: [], invalid: true, error: 'Set ECOWITT_MAC (or ECOWITT_IMEI) and ECOWITT_GATEWAY together.' };
  }
  if (!LABEL_RE.test(label) || isDeviceIdentifier(label)) {
    return { gateways: [], invalid: true, error: 'ECOWITT_GATEWAY must be an opaque gateway label.' };
  }
  const slug = label.toLowerCase().replace(/\s+/g, '-');
  const got = normalizeGatewayEntry({ id: slug, label, mac, imei }, 0);
  if (got.error) return { gateways: [], invalid: true, error: got.error };
  return { gateways: [got.gateway], invalid: false, error: '' };
}

function collectSecrets(env, gateways) {
  const out = [];
  for (const key of ['ECOWITT_APPLICATION_KEY', 'ECOWITT_API_KEY', 'SYNC_KEY', 'ECOWITT_MAC', 'ECOWITT_IMEI']) {
    const val = env && typeof env[key] === 'string' ? env[key].trim() : '';
    if (val.length >= 4) out.push(val);
  }
  for (const gw of gateways) {
    if (gw.mac && gw.mac.length >= 4) {
      out.push(gw.mac);
      const compact = gw.mac.replace(/[:-]/g, '');
      if (compact.length >= 4) out.push(compact);
    }
    if (gw.imei && gw.imei.length >= 4) out.push(gw.imei);
  }
  return [...new Set(out)].sort((a, b) => b.length - a.length);
}

function redact(text, secrets) {
  let s = String(text == null ? '' : text);
  s = s.replace(/\?(?:[^#\s]*)/g, '?[redacted]');
  s = s.replace(/(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}/gi, '[redacted]');
  for (const secret of secrets) {
    const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(escaped, 'gi'), '[redacted]');
  }
  return s;
}

function decimal(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== 'string') return NaN;
  const trimmed = raw.trim();
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed) ? Number(trimmed) : NaN;
}

function normalizeUnit(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().normalize('NFKC').replace(/[º°]/g, '').replace(/μ/g, 'u').toLowerCase();
}

function parseEpoch(raw, nowSec) {
  let sec = NaN;
  if (typeof raw === 'number') {
    sec = Number.isSafeInteger(raw) ? raw : NaN;
  } else if (typeof raw === 'string') {
    const t = raw.trim();
    if (/^\d{1,12}$/.test(t)) sec = Number(t);
  }
  if (!Number.isSafeInteger(sec) || sec < LIMITS.minEpochSec || sec > nowSec + LIMITS.futureSkewSec) {
    return NaN;
  }
  return sec;
}

function normalizeMetric(kind, rawValue, rawUnit) {
  const raw = decimal(rawValue);
  if (!Number.isFinite(raw)) return null;
  const unit = normalizeUnit(rawUnit);
  if (kind === 'soilmoisture' || kind === 'humidity' || kind === 'leaf_wetness') {
    if (unit === '%' && raw >= 0 && raw <= 100) return { value: Number(raw.toFixed(6)), unit: '%' };
    return null;
  }
  if (kind === 'ec') {
    if ((unit === 'us/cm' || unit === 'ms/cm') && raw >= 0) {
      const value = unit === 'us/cm' ? raw / 1000 : raw;
      if (value <= 10) return { value: Number(value.toFixed(6)), unit: 'mS/cm' };
    }
    return null;
  }
  if (kind === 'temperature') {
    if (unit === 'f' || unit === 'c' || unit === 'of' || unit === 'oc') {
      const value = unit.endsWith('c') ? raw * 9 / 5 + 32 : raw;
      if (value >= -40 && value <= 140) return { value: Number(value.toFixed(6)), unit: '°F' };
    }
    return null;
  }
  return null;
}

function extractBattery(data, info, fields, nowSec) {
  const bag = data && data.battery && typeof data.battery === 'object' && !Array.isArray(data.battery) ? data.battery : null;
  const names = info.canopy === 'air'
    ? ['temp_humidity_sensor_ch']
    : info.canopy === 'leaf'
      ? ['leaf_wetness_sensor_ch']
      : info.extended
        ? ['soilmoisture_ec_sensor_ch', 'soil_moisture_ec_sensor_ch', 'soil_ec_sensor_ch']
        : ['soilmoisture_sensor_ch', 'soil_sensor_ch'];
  const candidates = names.map(name => name + info.slot);
  let entry = null;
  if (bag) {
    for (const k of candidates) {
      if (bag[k] && typeof bag[k] === 'object') {
        entry = bag[k];
        break;
      }
    }
  }
  if (!entry && fields && fields.battery && typeof fields.battery === 'object') {
    entry = fields.battery;
  }
  if (!entry) return null;
  const raw = decimal(entry.value);
  if (!Number.isFinite(raw) || raw < 0) return null;
  const unitNorm = normalizeUnit(typeof entry.unit === 'string' ? entry.unit : '');
  let outUnit = null;
  if (unitNorm === 'v' && raw <= 20) outUnit = 'V';
  else if (unitNorm === '%' && raw <= 100) outUnit = '%';
  else if (unitNorm === '' && Number.isInteger(raw) && raw <= 6) outUnit = '';
  else return null;
  let observedAt = null;
  if (entry.time != null && String(entry.time).trim() !== '') {
    const sec = parseEpoch(entry.time, nowSec);
    if (!Number.isSafeInteger(sec)) return null;
    observedAt = new Date(sec * 1000).toISOString();
  }
  return { value: Number(raw.toFixed(6)), unit: outUnit, observedAt };
}

export function parseRealTimePayload(payload, gatewayId, nowMs) {
  if (!payload || payload.code !== 0 || !payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
    throw new Error('Ecowitt real-time response was malformed.');
  }
  const nowSec = Math.floor(nowMs / 1000);
  const collectedAt = new Date(nowMs).toISOString();
  const observations = [];
  const channels = [];
  const vendorChannels = {};
  for (const [vendorKey, fields] of Object.entries(payload.data)) {
    const info = canonicalChannel(vendorKey);
    if (!info || !fields || typeof fields !== 'object' || Array.isArray(fields)) continue;
    vendorChannels[info.channel] = info.vendorKey;
    for (const metric of metricsOf(info)) {
      const item = fields[metric];
      if (!item || typeof item !== 'object') continue;
      const norm = normalizeMetric(metric, item.value, item.unit);
      const sec = parseEpoch(item.time, nowSec);
      if (!norm || !Number.isSafeInteger(sec)) continue;
      observations.push({
        gatewayId,
        channel: info.channel,
        metric,
        value: norm.value,
        unit: norm.unit,
        observedAt: new Date(sec * 1000).toISOString(),
        collectedAt,
        capture: 'live'
      });
    }
    channels.push({
      channel: info.channel,
      vendorKey: info.vendorKey,
      battery: extractBattery(payload.data, info, fields, nowSec)
    });
  }
  return { observations, channels, vendorChannels };
}

export function parseHistoryPayload(payload, gatewayId, nowMs) {
  if (!payload || payload.code !== 0 || payload.data == null || typeof payload.data !== 'object') {
    throw new Error('Ecowitt history response was malformed.');
  }
  if (Array.isArray(payload.data)) {
    if (payload.data.length === 0) return { observations: [], vendorChannels: {} };
    throw new Error('Ecowitt history response was malformed.');
  }
  const nowSec = Math.floor(nowMs / 1000);
  const collectedAt = new Date(nowMs).toISOString();
  const observations = [];
  const vendorChannels = {};
  for (const [vendorKey, fields] of Object.entries(payload.data)) {
    const info = canonicalChannel(vendorKey);
    if (!info || !fields || typeof fields !== 'object' || Array.isArray(fields)) continue;
    vendorChannels[info.channel] = info.vendorKey;
    for (const metric of metricsOf(info)) {
      const series = fields[metric];
      if (!series || typeof series !== 'object') continue;
      if (typeof series.unit !== 'string') continue;
      if (!series.list || typeof series.list !== 'object') continue;
      if (Array.isArray(series.list)) continue;
      for (const [tsKey, rawVal] of Object.entries(series.list)) {
        if (rawVal == null || rawVal === '' || rawVal === '--' || rawVal === '-') continue;
        const sec = parseEpoch(tsKey, nowSec);
        if (!Number.isSafeInteger(sec)) continue;
        const norm = normalizeMetric(metric, rawVal, series.unit);
        if (!norm) continue;
        observations.push({
          gatewayId,
          channel: info.channel,
          metric,
          value: norm.value,
          unit: norm.unit,
          observedAt: new Date(sec * 1000).toISOString(),
          collectedAt,
          capture: 'backfill'
        });
      }
    }
  }
  return { observations, vendorChannels };
}

// ── R2 storage helpers (strictly under ecowitt/) ──

async function putIf(bucket, key, value, etag, options) {
  if (etag) return bucket.put(key, value, { ...options, onlyIf: { etagMatches: etag } });
  try {
    return await bucket.put(key, value, { ...options, onlyIf: new Headers({ 'if-none-match': '*' }) });
  } catch (error) {
    if (error instanceof TypeError) return bucket.put(key, value, options);
    throw error;
  }
}

async function putIfAbsent(bucket, key, value, options) {
  try {
    return await bucket.put(key, value, { ...options, onlyIf: new Headers({ 'if-none-match': '*' }) });
  } catch (error) {
    if (error instanceof TypeError) return bucket.put(key, value, options);
    throw error;
  }
}

async function takeLock(bucket, nowMs) {
  const obj = await bucket.get(LOCK_KEY);
  const body = JSON.stringify({ until: nowMs + LIMITS.lockMs });
  const opts = { httpMetadata: { contentType: 'application/json' } };
  if (!obj) {
    const made = await putIfAbsent(bucket, LOCK_KEY, body, opts);
    return made ? made.etag : null;
  }
  let held = null;
  try {
    held = JSON.parse(await obj.text());
  } catch (_) {
    held = null;
  }
  if (held && Number.isFinite(held.until) && held.until > nowMs) return null;
  const mine = await bucket.put(LOCK_KEY, body, { ...opts, onlyIf: { etagMatches: obj.etag } });
  return mine ? mine.etag : null;
}

const freshGatewayState = gw => ({
  id: gw.id,
  label: gw.label,
  cursorAt: 0,
  lastPollAt: null,
  lastSuccessAt: null,
  lastError: null,
  vendorChannels: {},
  pendingWindows: [],
  gaps: [],
  channels: {}
});

const freshState = cadenceSeconds => ({
  v: VERSION,
  cadenceSeconds,
  backoffUntil: 0,
  consecutive429: 0,
  lastRunAt: null,
  gateways: {}
});

async function readState(bucket, cadenceSeconds) {
  const obj = await bucket.get(STATE_KEY);
  if (!obj) return { state: freshState(cadenceSeconds), etag: null };
  let parsed;
  try {
    parsed = JSON.parse(await obj.text());
  } catch (_) {
    throw new Error('Stored collector state could not be read.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.gateways || typeof parsed.gateways !== 'object') {
    throw new Error('Stored collector state is out of shape.');
  }
  return { state: { ...freshState(cadenceSeconds), ...parsed }, etag: obj.etag };
}

async function writeState(bucket, state, etag) {
  const put = await putIf(
    bucket,
    STATE_KEY,
    JSON.stringify(state),
    etag,
    { httpMetadata: { contentType: 'application/json' } }
  );
  if (!put) throw new Error('Collector state changed while saving.');
  return put.etag;
}

const dayKey = (gatewayId, date) => `${PREFIX}days/${gatewayId}/${date}.json`;

const obsKey = obs => `${obs.channel}|${obs.metric}|${obs.observedAt}`;

function compareObs(a, b) {
  if (a.observedAt !== b.observedAt) return a.observedAt < b.observedAt ? -1 : 1;
  if (a.gatewayId !== b.gatewayId) return a.gatewayId < b.gatewayId ? -1 : 1;
  if (a.channel !== b.channel) return a.channel < b.channel ? -1 : 1;
  if (a.metric !== b.metric) return a.metric < b.metric ? -1 : 1;
  return 0;
}

async function readDayShard(bucket, gatewayId, date) {
  const key = dayKey(gatewayId, date);
  const obj = await bucket.get(key);
  if (!obj) return { shard: { v: VERSION, gatewayId, date, observations: [] }, etag: null, exists: false };
  let parsed;
  try {
    parsed = JSON.parse(await obj.text());
  } catch (_) {
    throw new Error(`Stored soil day ${date} could not be read.`);
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.observations)) {
    throw new Error(`Stored soil day ${date} is out of shape.`);
  }
  return { shard: parsed, etag: obj.etag, exists: true };
}

/** Merge new observations into per-UTC-day shards with etag CAS and strict dedupe. */
async function appendObservations(bucket, gatewayId, observations) {
  if (!observations.length) return { added: 0, skipped: 0 };
  const byDate = new Map();
  for (const obs of observations) {
    const date = obs.observedAt.slice(0, 10);
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(obs);
  }
  let added = 0;
  let skipped = 0;
  for (const [date, items] of byDate) {
    const key = dayKey(gatewayId, date);
    let saved = false;
    let dateAdded = 0;
    let dateSkipped = 0;
    for (let turn = 0; turn < 8 && !saved; turn++) {
      const { shard, etag, exists } = await readDayShard(bucket, gatewayId, date);
      const seen = new Set(shard.observations.map(obsKey));
      const fresh = [];
      let localSkipped = 0;
      for (const item of items) {
        const sig = obsKey(item);
        if (seen.has(sig)) {
          localSkipped += 1;
          continue;
        }
        seen.add(sig);
        fresh.push(item);
      }
      if (!fresh.length && exists) {
        dateAdded = 0;
        dateSkipped = localSkipped;
        saved = true;
        break;
      }
      const next = {
        v: VERSION,
        gatewayId,
        date,
        observations: [...shard.observations, ...fresh].sort(compareObs)
      };
      const put = await putIf(bucket, key, JSON.stringify(next), etag, { httpMetadata: { contentType: 'application/json' } });
      if (put) {
        dateAdded = fresh.length;
        dateSkipped = localSkipped;
        saved = true;
      }
    }
    if (!saved) throw new Error(`Could not save soil readings for ${date}.`);
    added += dateAdded;
    skipped += dateSkipped;
  }
  return { added, skipped };
}

async function readObservationsInSpan(bucket, gatewayId, sinceMs, untilMs, channelFilter) {
  const out = [];
  const startDay = new Date(sinceMs).toISOString().slice(0, 10);
  const endDay = new Date(untilMs).toISOString().slice(0, 10);
  const cursor = new Date(`${startDay}T00:00:00.000Z`);
  const last = new Date(`${endDay}T00:00:00.000Z`);
  while (cursor.getTime() <= last.getTime()) {
    const date = cursor.toISOString().slice(0, 10);
    const { shard, exists } = await readDayShard(bucket, gatewayId, date);
    if (exists) {
      for (const obs of shard.observations) {
        if (channelFilter && obs.channel !== channelFilter) continue;
        const ms = Date.parse(obs.observedAt);
        if (Number.isFinite(ms) && ms >= sinceMs && ms <= untilMs) out.push(obs);
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
}

// ── Backfill window queue and unrecoverable gap tracking ──

function enqueueWindows(gwState, startSec, endSec, nowSec) {
  const floorSec = nowSec - LIMITS.maxBackfillSec;
  const from = Math.max(startSec, floorSec);
  const to = Math.min(endSec, nowSec);
  if (to <= from) return;
  const added = [];
  let s = from;
  while (s < to) {
    const e = Math.min(to, s + LIMITS.windowSec);
    added.push({ startSec: s, endSec: e, tries: 0 });
    s = e;
  }
  const merged = [];
  const combined = [...(gwState.pendingWindows || []), ...added]
    .filter(w => Number.isFinite(w.startSec) && Number.isFinite(w.endSec) && w.endSec > w.startSec)
    .sort((a, b) => a.startSec - b.startSec || a.endSec - b.endSec);
  for (const w of combined) {
    const prev = merged.at(-1);
    if (prev && w.startSec <= prev.endSec && Math.max(prev.endSec, w.endSec) - prev.startSec <= LIMITS.windowSec) {
      prev.endSec = Math.max(prev.endSec, w.endSec);
      prev.tries = Math.max(prev.tries, w.tries || 0);
    } else if (prev && w.startSec < prev.endSec) {
      if (w.endSec > prev.endSec) merged.push({ startSec: prev.endSec, endSec: w.endSec, tries: w.tries || 0 });
    } else {
      merged.push({ startSec: w.startSec, endSec: w.endSec, tries: w.tries || 0 });
    }
  }
  gwState.pendingWindows = merged.slice(-LIMITS.maxPendingWindows);
}

function recordGap(gwState, startSec, endSec, reason, checkedAt) {
  if (endSec <= startSec) return;
  const startAt = new Date(startSec * 1000).toISOString();
  const endAt = new Date(endSec * 1000).toISOString();
  const next = (gwState.gaps || []).filter(g => Date.parse(g.endAt) <= startSec * 1000 || Date.parse(g.startAt) >= endSec * 1000);
  next.push({ startAt, endAt, reason, checkedAt });
  next.sort((a, b) => a.startAt.localeCompare(b.startAt));
  gwState.gaps = next.slice(-LIMITS.maxGapsPerGateway);
}

function reconcileWindowGaps(gwState, startSec, endSec, obsSecs, cadenceSeconds, checkedAt, reason = 'no_vendor_history') {
  const holeThreshold = Math.max(cadenceSeconds + 300, 1200);
  const startMs = startSec * 1000;
  const endMs = endSec * 1000;
  const kept = [];
  for (const g of gwState.gaps || []) {
    const gs = Date.parse(g.startAt);
    const ge = Date.parse(g.endAt);
    if (ge <= startMs || gs >= endMs) {
      kept.push(g);
    } else {
      if (gs < startMs) kept.push({ ...g, endAt: new Date(startMs).toISOString() });
      if (ge > endMs) kept.push({ ...g, startAt: new Date(endMs).toISOString() });
    }
  }
  gwState.gaps = kept;
  // A hole the window's edge cuts in two is one hole: its piece in here is listed however short, where the rest already is.
  const goesOnBefore = kept.some(g => Date.parse(g.endAt) === startMs), goesOnAfter = kept.some(g => Date.parse(g.startAt) === endMs);
  const unique = [...new Set(obsSecs.filter(s => s >= startSec && s <= endSec))].sort((a, b) => a - b);
  if (!unique.length) {
    if (goesOnBefore || goesOnAfter || endSec - startSec >= cadenceSeconds) recordGap(gwState, startSec, endSec, reason, checkedAt);
    return;
  }
  const edges = [startSec, ...unique, endSec];
  for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1];
    const b = edges[i];
    if (b - a > holeThreshold || (i === 1 && goesOnBefore) || (i === edges.length - 1 && goesOnAfter)) {
      recordGap(gwState, a, b, reason, checkedAt);
    }
  }
}

/** Gives up on a window whose history can't be had. What was read live in it stands, so only its holes are missing; where a stored day can't be read back, all of it counts as missing. */
async function giveUpWindow(bucket, gwState, win, cadenceSeconds, checkedAt, reason) {
  let stored = [];
  try {
    stored = readingsForGaps(gwState, await readObservationsInSpan(bucket, gwState.id, win.startSec * 1000, win.endSec * 1000, null));
  } catch (_) {
    stored = [];
  }
  reconcileWindowGaps(gwState, win.startSec, win.endSec, stored.map(o => Math.floor(Date.parse(o.observedAt) / 1000)), cadenceSeconds, checkedAt, reason);
}

function updateChannelsFromLive(gwState, parsed, nowMs) {
  const collectedAt = new Date(nowMs).toISOString();
  const byCh = new Map();
  for (const obs of parsed.observations) {
    if (!byCh.has(obs.channel)) byCh.set(obs.channel, []);
    byCh.get(obs.channel).push(obs);
  }
  for (const ch of parsed.channels) {
    const prev = gwState.channels[ch.channel] || {
      channel: ch.channel,
      lastObservedAt: null,
      lastLiveObservedAt: null,
      lastCollectedAt: null,
      battery: null,
      metrics: {}
    };
    const items = byCh.get(ch.channel) || [];
    let maxObsAt = prev.lastObservedAt;
    let maxLiveAt = prev.lastLiveObservedAt;
    const metrics = { ...(prev.metrics || {}) };
    for (const obs of items) {
      if (!maxObsAt || obs.observedAt > maxObsAt) maxObsAt = obs.observedAt;
      if (!maxLiveAt || obs.observedAt > maxLiveAt) maxLiveAt = obs.observedAt;
      const cur = metrics[obs.metric];
      if (!cur || obs.observedAt >= cur.observedAt) {
        metrics[obs.metric] = { value: obs.value, unit: obs.unit, observedAt: obs.observedAt, capture: 'live' };
      }
    }
    gwState.channels[ch.channel] = {
      channel: ch.channel,
      lastObservedAt: maxObsAt,
      lastLiveObservedAt: maxLiveAt,
      lastCollectedAt: collectedAt,
      battery: ch.battery,
      metrics
    };
  }
}

function updateChannelsFromBackfill(gwState, observations) {
  for (const obs of observations) {
    const prev = gwState.channels[obs.channel] || {
      channel: obs.channel,
      lastObservedAt: null,
      lastLiveObservedAt: null,
      lastCollectedAt: null,
      battery: null,
      metrics: {}
    };
    const maxObsAt = !prev.lastObservedAt || obs.observedAt > prev.lastObservedAt ? obs.observedAt : prev.lastObservedAt;
    const metrics = { ...(prev.metrics || {}) };
    const cur = metrics[obs.metric];
    if (!cur || obs.observedAt > cur.observedAt) {
      metrics[obs.metric] = { value: obs.value, unit: obs.unit, observedAt: obs.observedAt, capture: 'backfill' };
    }
    gwState.channels[obs.channel] = {
      ...prev,
      lastObservedAt: maxObsAt,
      metrics
    };
  }
}

function defaultSoilCallbacks() {
  const keys = [];
  for (let i = 1; i <= 16; i++) {
    keys.push('soil_ch' + i);
    keys.push('soil_moisture_ec_ch' + i);
  }
  return keys;
}

const fmtEcowittUtc = sec => new Date(sec * 1000).toISOString().slice(0, 19).replace('T', ' ');

function parseRetryAfterSeconds(header, nowMs) {
  if (!header) return null;
  const trimmed = String(header).trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const n = Math.ceil(Number(trimmed));
    return Math.max(LIMITS.backoffBaseSec, Math.min(LIMITS.retryAfterMaxSec, n));
  }
  const targetMs = Date.parse(trimmed);
  if (Number.isFinite(targetMs)) {
    const delta = Math.ceil((targetMs - nowMs) / 1000);
    return Math.max(LIMITS.backoffBaseSec, Math.min(LIMITS.retryAfterMaxSec, delta));
  }
  return null;
}

export function makeWorker(deps = {}) {
  const doFetch = deps.fetch || ((...args) => globalThis.fetch(...args));
  const now = deps.now || (() => Date.now());
  const sleep = deps.sleep || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const log = deps.log || (() => {});

  async function ecowittGet(endpoint, params, secrets, apiGate) {
    const elapsed = now() - apiGate.lastCallMs;
    if (apiGate.lastCallMs > 0 && elapsed < LIMITS.apiGapMs) {
      await sleep(LIMITS.apiGapMs - elapsed);
    }
    apiGate.lastCallMs = now();
    const url = new URL(endpoint);
    url.search = new URLSearchParams(params).toString();
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), LIMITS.timeoutMs);
    let response;
    let text;
    try {
      response = await doFetch(url.href, { redirect: 'manual', signal: stop.signal });   // not followed: the keys are in the address ('error' is refused by Cloudflare)
      text = await response.text();
    } catch (error) {
      const msg = redact(error && error.name === 'AbortError' ? 'Ecowitt request timed out.' : 'Ecowitt could not be reached.', secrets);
      throw Object.assign(new Error(msg), { transient: true });
    } finally {
      clearTimeout(timer);
    }
    if (response.status === 429) {
      const retryAfterSec = parseRetryAfterSeconds(response.headers && response.headers.get('retry-after'), now());
      throw Object.assign(new Error('Ecowitt limited requests.'), { rateLimited: true, retryAfterSec });
    }
    if (!response.ok) {
      throw Object.assign(new Error(`Ecowitt returned HTTP ${response.status}.`), { transient: true });
    }
    let body;
    try {
      body = JSON.parse(text);
    } catch (_) {
      throw Object.assign(new Error('Ecowitt returned unreadable JSON.'), { malformed: true });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw Object.assign(new Error('Ecowitt response was malformed.'), { malformed: true });
    }
    if (body.code === 429 || body.code === 45001) {
      throw Object.assign(new Error('Ecowitt limited requests.'), { rateLimited: true, retryAfterSec: null });
    }
    if (body.code !== 0) {
      throw Object.assign(new Error(`Ecowitt returned error code ${String(body.code)}.`), { providerError: true });
    }
    return body;
  }

  async function runScheduled(env) {
    if (!env || !env.SOIL || typeof env.SOIL.get !== 'function') {
      return { configured: false, reason: 'missing_bucket' };
    }
    const appKey = typeof env.ECOWITT_APPLICATION_KEY === 'string' ? env.ECOWITT_APPLICATION_KEY.trim() : '';
    const apiKey = typeof env.ECOWITT_API_KEY === 'string' ? env.ECOWITT_API_KEY.trim() : '';
    const gwConfig = parseGateways(env);
    if (!appKey || !apiKey || gwConfig.invalid || !gwConfig.gateways.length) {
      return { configured: false, reason: gwConfig.invalid ? 'invalid_gateways' : 'missing_credentials' };
    }

    const secrets = collectSecrets(env, gwConfig.gateways);
    const cadenceSeconds = parseCadenceSeconds(env);
    const gapTriggerSec = Math.round(cadenceSeconds * 1.5);
    const startMs = now();
    let lockEtag = null;

    try {
      lockEtag = await takeLock(env.SOIL, startMs);
      if (!lockEtag) {
        return { configured: true, busy: true };
      }
      const { state, etag: initialStateEtag } = await readState(env.SOIL, cadenceSeconds);
      let stateEtag = initialStateEtag;
      state.cadenceSeconds = cadenceSeconds;

      if (Number.isFinite(state.backoffUntil) && startMs < state.backoffUntil) {
        return { configured: true, skipped: 'backoff', backoffUntil: new Date(state.backoffUntil).toISOString() };
      }

      const apiGate = { lastCallMs: 0 };
      const summary = [];
      let hitRateLimit = false;

      for (const gw of gwConfig.gateways) {
        if (hitRateLimit) break;
        const gwState = { ...freshGatewayState(gw), ...(state.gateways[gw.id] || {}), id: gw.id, label: gw.label };
        state.gateways[gw.id] = gwState;
        const pollMs = now();
        const pollSec = Math.floor(pollMs / 1000);
        const pollIso = new Date(pollMs).toISOString();
        const gwReport = { gatewayId: gw.id, liveAdded: 0, liveSkipped: 0, backfillAdded: 0, backfillSkipped: 0, historyCalls: 0, error: null };

        if (gwState.cursorAt > 0 && pollSec - gwState.cursorAt > gapTriggerSec) {
          enqueueWindows(gwState, gwState.cursorAt - LIMITS.overlapSec, pollSec, pollSec);
        }

        const prevObsByChannel = {};
        for (const [chKey, chState] of Object.entries(gwState.channels || {})) {
          if (chState && chState.lastObservedAt) {
            const ms = Date.parse(chState.lastObservedAt);
            if (Number.isFinite(ms)) prevObsByChannel[chKey] = Math.floor(ms / 1000);
          }
        }

        const deviceParam = gw.mac ? { mac: gw.mac } : { imei: gw.imei };
        gwState.lastPollAt = pollIso;
        try {
          const rawLive = await ecowittGet(
            ECOWITT_REAL_TIME,
            { application_key: appKey, api_key: apiKey, ...deviceParam, call_back: 'all' },
            secrets,
            apiGate
          );
          const parsedLive = parseRealTimePayload(rawLive, gw.id, pollMs);
          Object.assign(gwState.vendorChannels, parsedLive.vendorChannels);
          for (const obs of parsedLive.observations) {
            const prevSec = prevObsByChannel[obs.channel];
            const obsSec = Math.floor(Date.parse(obs.observedAt) / 1000);
            if (Number.isFinite(prevSec) && obsSec - prevSec > gapTriggerSec) {
              enqueueWindows(gwState, prevSec - LIMITS.overlapSec, obsSec, pollSec);
            }
          }
          const writtenLive = await appendObservations(env.SOIL, gw.id, parsedLive.observations);
          gwReport.liveAdded = writtenLive.added;
          gwReport.liveSkipped = writtenLive.skipped;
          updateChannelsFromLive(gwState, parsedLive, pollMs);
          gwState.cursorAt = pollSec;
          gwState.lastSuccessAt = pollIso;
          gwState.lastError = null;
          state.consecutive429 = 0;
          state.backoffUntil = 0;
        } catch (error) {
          const safeMsg = redact(error && error.message ? error.message : 'Ecowitt poll failed.', secrets);
          gwState.lastError = safeMsg;
          gwReport.error = safeMsg;
          if (error && error.rateLimited) {
            const pauseSec = error.retryAfterSec || Math.min(LIMITS.backoffBaseSec * 2 ** (state.consecutive429 || 0), LIMITS.backoffMaxSec);
            state.consecutive429 = (state.consecutive429 || 0) + 1;
            state.backoffUntil = now() + pauseSec * 1000;
            hitRateLimit = true;
            log(`ecowitt collector: ${gw.id}: rate limited for ${pauseSec}s`);
          } else {
            log(`ecowitt collector: ${gw.id}: ${safeMsg}`);
          }
        }

        const callbacks = gw.channels && gw.channels.length
          ? gw.channels
          : Object.keys(gwState.vendorChannels).length
            ? [...new Set(Object.values(gwState.vendorChannels))]
            : defaultSoilCallbacks();

        const nextPending = [];
        let callsMade = 0;
        for (const win of gwState.pendingWindows || []) {
          const stepMs = now();
          const stepSec = Math.floor(stepMs / 1000);
          const stepIso = new Date(stepMs).toISOString();
          if (win.endSec <= stepSec - LIMITS.maxBackfillSec) {
            await giveUpWindow(env.SOIL, gwState, win, cadenceSeconds, stepIso, 'expired');
            continue;
          }
          if (hitRateLimit || callsMade >= LIMITS.historyCallsPerGateway) {
            nextPending.push(win);
            continue;
          }
          callsMade += 1;
          gwReport.historyCalls += 1;
          try {
            const rawHist = await ecowittGet(
              ECOWITT_HISTORY,
              {
                application_key: appKey,
                api_key: apiKey,
                ...deviceParam,
                start_date: fmtEcowittUtc(win.startSec),
                end_date: fmtEcowittUtc(win.endSec),
                cycle_type: '5min',
                call_back: callbacks.join(',')
              },
              secrets,
              apiGate
            );
            const parsedHist = parseHistoryPayload(rawHist, gw.id, stepMs);
            Object.assign(gwState.vendorChannels, parsedHist.vendorChannels);
            const writtenHist = await appendObservations(env.SOIL, gw.id, parsedHist.observations);
            gwReport.backfillAdded += writtenHist.added;
            gwReport.backfillSkipped += writtenHist.skipped;
            updateChannelsFromBackfill(gwState, parsedHist.observations);
            const storedInWin = await readObservationsInSpan(env.SOIL, gw.id, win.startSec * 1000, win.endSec * 1000, null);
            const obsSecs = readingsForGaps(gwState, storedInWin).map(o => Math.floor(Date.parse(o.observedAt) / 1000));
            reconcileWindowGaps(gwState, win.startSec, win.endSec, obsSecs, cadenceSeconds, stepIso);
            state.consecutive429 = 0;
            state.backoffUntil = 0;
          } catch (error) {
            const safeMsg = redact(error && error.message ? error.message : 'Ecowitt history failed.', secrets);
            gwState.lastError = safeMsg;
            if (error && error.rateLimited) {
              const pauseSec = error.retryAfterSec || Math.min(LIMITS.backoffBaseSec * 2 ** (state.consecutive429 || 0), LIMITS.backoffMaxSec);
              state.consecutive429 = (state.consecutive429 || 0) + 1;
              state.backoffUntil = now() + pauseSec * 1000;
              hitRateLimit = true;
              nextPending.push(win);
              log(`ecowitt collector: ${gw.id}: history rate limited for ${pauseSec}s`);
            } else {
              const tries = (win.tries || 0) + 1;
              if (tries >= LIMITS.windowRetries) {
                await giveUpWindow(env.SOIL, gwState, win, cadenceSeconds, stepIso, 'history_failed');
              } else {
                nextPending.push({ ...win, tries });
              }
              log(`ecowitt collector: ${gw.id}: history error (${safeMsg})`);
            }
          }
        }
        gwState.pendingWindows = nextPending;
        summary.push(gwReport);
      }

      state.lastRunAt = new Date(now()).toISOString();
      await writeState(env.SOIL, state, stateEtag);
      return { configured: true, gateways: summary, backoffUntil: state.backoffUntil || 0 };
    } catch (error) {
      const safe = redact(error && error.message ? error.message : String(error), secrets);
      log(`ecowitt collector: run stopped (${safe})`);
      throw new Error(safe);
    } finally {
      if (lockEtag) {
        await env.SOIL.put(LOCK_KEY, JSON.stringify({ until: 0 }), { onlyIf: { etagMatches: lockEtag } }).catch(() => null);
      }
    }
  }

  function publicGatewayView(gwState) {
    const channels = {};
    for (const [k, v] of Object.entries(gwState.channels || {})) {
      channels[k] = {
        channel: v.channel,
        lastObservedAt: v.lastObservedAt || null,
        lastLiveObservedAt: v.lastLiveObservedAt || null,
        lastCollectedAt: v.lastCollectedAt || null,
        battery: v.battery || null,
        metrics: v.metrics || {}
      };
    }
    return {
      gatewayId: gwState.id,
      label: gwState.label,
      cursorAt: gwState.cursorAt ? new Date(gwState.cursorAt * 1000).toISOString() : null,
      lastPollAt: gwState.lastPollAt || null,
      lastSuccessAt: gwState.lastSuccessAt || null,
      lastError: gwState.lastError || null,
      pendingBackfillCount: (gwState.pendingWindows || []).length,
      channels,
      gaps: gwState.gaps || []
    };
  }

  function statusSummary(env) {
    const ready = !!(env && env.SOIL && typeof env.SOIL.get === 'function');
    const syncKeyed = !!(env && typeof env.SYNC_KEY === 'string' && env.SYNC_KEY.length > 0);
    const appKeyed = !!(env && typeof env.ECOWITT_APPLICATION_KEY === 'string' && env.ECOWITT_APPLICATION_KEY.trim());
    const apiKeyed = !!(env && typeof env.ECOWITT_API_KEY === 'string' && env.ECOWITT_API_KEY.trim());
    const gwConfig = parseGateways(env);
    const gwLine = gwConfig.invalid
      ? 'invalid (check gateway configuration)'
      : String(gwConfig.gateways.length);
    return [
      `Little River Ecowitt soil collector is running (version ${VERSION}).`,
      `Bucket bound as SOIL: ${ready ? 'yes' : 'NO'}`,
      `Owner token key set as SYNC_KEY: ${syncKeyed ? 'yes' : 'NO'}`,
      `Ecowitt application key set as ECOWITT_APPLICATION_KEY: ${appKeyed ? 'yes' : 'NO'}`,
      `Ecowitt API key set as ECOWITT_API_KEY: ${apiKeyed ? 'yes' : 'NO'}`,
      `Gateways configured: ${gwLine}`
    ].join('\n') + '\n';
  }

  async function handleSoilStatus(env, origin) {
    const gwConfig = parseGateways(env);
    const appKey = env && typeof env.ECOWITT_APPLICATION_KEY === 'string' ? env.ECOWITT_APPLICATION_KEY.trim() : '';
    const apiKey = env && typeof env.ECOWITT_API_KEY === 'string' ? env.ECOWITT_API_KEY.trim() : '';
    const configured = !!(appKey && apiKey && !gwConfig.invalid && gwConfig.gateways.length);
    const cadenceSeconds = parseCadenceSeconds(env);
    const { state } = await readState(env.SOIL, cadenceSeconds);
    const ids = new Set([
      ...gwConfig.gateways.map(g => g.id),
      ...Object.keys(state.gateways || {})
    ]);
    const gateways = [];
    for (const id of [...ids].sort()) {
      const cfgGw = gwConfig.gateways.find(g => g.id === id);
      const savedGw = state.gateways[id];
      const merged = savedGw
        ? { ...savedGw, id, label: cfgGw ? cfgGw.label : savedGw.label }
        : freshGatewayState(cfgGw);
      gateways.push(publicGatewayView(merged));
    }
    return json(200, {
      v: VERSION,
      configured,
      cadenceSeconds: state.cadenceSeconds || cadenceSeconds,
      lastRunAt: state.lastRunAt || null,
      backoffUntil: state.backoffUntil ? new Date(state.backoffUntil).toISOString() : null,
      gateways
    }, origin);
  }

  async function handleSoilReadings(env, origin, url, nowMs) {
    const gwConfig = parseGateways(env);
    const appKey = env && typeof env.ECOWITT_APPLICATION_KEY === 'string' ? env.ECOWITT_APPLICATION_KEY.trim() : '';
    const apiKey = env && typeof env.ECOWITT_API_KEY === 'string' ? env.ECOWITT_API_KEY.trim() : '';
    const configured = !!(appKey && apiKey && !gwConfig.invalid && gwConfig.gateways.length);
    const cadenceSeconds = parseCadenceSeconds(env);

    const minMs = LIMITS.minEpochSec * 1000;
    const maxMs = nowMs + 86400 * 1000;
    const untilRaw = url.searchParams.get('until');
    const sinceRaw = url.searchParams.get('since');
    const untilMs = untilRaw == null || untilRaw === '' ? nowMs : Date.parse(untilRaw);
    if (!Number.isFinite(untilMs) || untilMs < minMs || untilMs > maxMs) {
      return json(400, { error: 'Give a valid ISO timestamp for until.' }, origin);
    }
    const sinceMs = sinceRaw == null || sinceRaw === '' ? untilMs - 24 * 3600 * 1000 : Date.parse(sinceRaw);
    if (!Number.isFinite(sinceMs) || sinceMs < minMs || sinceMs > maxMs) {
      return json(400, { error: 'Give a valid ISO timestamp for since.' }, origin);
    }
    if (sinceMs > untilMs) return json(400, { error: 'The start time must be before the end time.' }, origin);
    if (untilMs - sinceMs > LIMITS.readMaxDays * 86400 * 1000) {
      return json(400, { error: `Read at most ${LIMITS.readMaxDays} days at a time.` }, origin);
    }

    const gatewayParam = url.searchParams.get('gateway');
    let gatewayFilter = null;
    if (gatewayParam != null && gatewayParam !== '') {
      const trimmed = gatewayParam.trim();
      if (!ID_RE.test(trimmed) || isDeviceIdentifier(trimmed)) {
        return json(400, { error: 'Give a valid gateway id.' }, origin);
      }
      gatewayFilter = trimmed.toLowerCase();
    }

    const channelParam = url.searchParams.get('channel');
    let channelFilter = null;
    if (channelParam != null && channelParam !== '') {
      const info = canonicalChannel(channelParam.trim());
      if (!info || info.vendorKey !== info.channel) {
        return json(400, { error: 'Give a valid canonical channel key.' }, origin);
      }
      channelFilter = info.channel;
    }

    const { state } = await readState(env.SOIL, cadenceSeconds);
    const knownIds = new Set([
      ...gwConfig.gateways.map(g => g.id),
      ...Object.keys(state.gateways || {})
    ]);
    const targetIds = gatewayFilter
      ? (knownIds.has(gatewayFilter) ? [gatewayFilter] : [])
      : [...knownIds].sort();

    const observations = [];
    const gaps = [];
    const gateways = [];
    for (const id of targetIds) {
      const cfgGw = gwConfig.gateways.find(g => g.id === id);
      const savedGw = state.gateways[id];
      const merged = savedGw
        ? { ...savedGw, id, label: cfgGw ? cfgGw.label : savedGw.label }
        : freshGatewayState(cfgGw);
      gateways.push(publicGatewayView(merged));
      const rows = await readObservationsInSpan(env.SOIL, id, sinceMs, untilMs, channelFilter);
      observations.push(...rows);
      for (const g of merged.gaps || []) {
        const gs = Date.parse(g.startAt);
        const ge = Date.parse(g.endAt);
        if (Number.isFinite(gs) && Number.isFinite(ge) && ge >= sinceMs && gs <= untilMs) {
          gaps.push({ gatewayId: id, ...g });
        }
      }
    }
    observations.sort(compareObs);
    gaps.sort((a, b) => a.startAt.localeCompare(b.startAt) || a.gatewayId.localeCompare(b.gatewayId));

    return json(200, {
      v: VERSION,
      configured,
      since: new Date(sinceMs).toISOString(),
      until: new Date(untilMs).toISOString(),
      cadenceSeconds: state.cadenceSeconds || cadenceSeconds,
      gateways,
      observations,
      gaps
    }, origin);
  }

  return {
    async fetch(request, env) {
      const origin = request.headers.get('origin') || '';
      const url = new URL(request.url);
      const nowMs = now();
      const nowSec = Math.floor(nowMs / 1000);
      const gwConfig = parseGateways(env);
      const secrets = collectSecrets(env, gwConfig.gateways);

      try {
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
        if (url.pathname === '/' && request.method === 'GET') return plain(200, statusSummary(env));
        if (!allowedOrigin(origin)) return json(403, { error: 'This service answers the planner only.' }, origin);
        if (request.method !== 'GET') return json(405, { error: 'Use GET.' }, origin);

        const ready = !!(env && env.SOIL && typeof env.SOIL.get === 'function');
        if (!ready) return json(503, { error: 'No bucket is bound to this Worker under the name SOIL.' }, origin);
        const syncKey = env && typeof env.SYNC_KEY === 'string' ? env.SYNC_KEY : '';
        if (!syncKey) return json(503, { error: 'No passphrase is set on this Worker (the secret SYNC_KEY).' }, origin);

        const left = await tokenLeft(syncKey, request.headers.get('authorization'), nowSec);
        if (!left) return json(401, { error: 'signin' }, origin);

        const path = url.pathname.replace(/\/+$/, '') || '/';
        if (path === '/soil/status') return await handleSoilStatus(env, origin);
        if (path === '/soil/readings') return await handleSoilReadings(env, origin, url, nowMs);
        return json(404, { error: 'Nothing is served at that address.' }, origin);
      } catch (error) {
        const safe = redact(error && error.message ? error.message : String(error), secrets).slice(0, 200);
        return json(500, { error: 'The soil collector failed: ' + safe }, origin);
      }
    },
    async scheduled(event, env, ctx) {
      const job = runScheduled(env);
      if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(job);
      return job;
    },
    runScheduled
  };
}

export default makeWorker();
