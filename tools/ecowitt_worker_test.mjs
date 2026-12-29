// The Ecowitt soil collector service (worker/lrf-ecowitt-collector.js), run in Node against a stand-in R2 bucket and Ecowitt API.
// Every credential, gateway identifier, MAC address and reading here is synthetic.
import {
  makeWorker,
  tokenLeft,
  isDeviceIdentifier,
  canonicalChannel,
  parseGateways,
  parseRealTimePayload,
  parseHistoryPayload
} from '../worker/lrf-ecowitt-collector.js';
import syncWorker from '../worker/lrf-plan-sync.js';
import { fakeBucket } from './fake_r2.mjs';
import { likeCloudflare } from './edge_fetch.mjs';

const results = [];
const check = (name, ok, detail) => {
  results.push((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail)));
  if (!ok) process.exitCode = 1;
};
process.on('exit', () => {
  console.log(results.join('\n'));
  console.log(results.filter(x => x.startsWith('ok')).length + ' of ' + results.length + ' passed');
});
process.on('uncaughtException', error => {
  results.push('FAIL the test ran to its end ' + JSON.stringify(String((error && error.stack) || error).slice(0, 300)));
  process.exitCode = 1;
  process.exit();
});

const SITE = 'https://loftyendeavors.github.io';
const BASE = 'https://soil.example/';
const SYNC_KEY = 'synthetic-sync-passphrase-secret';
const APP_KEY = 'synthetic-ecowitt-app-secret-01';
const API_KEY = 'synthetic-ecowitt-api-secret-02';
const MAC_1 = 'AA:BB:CC:DD:EE:01';
const MAC_2 = 'AA:BB:CC:DD:EE:02';
const IMEI_1 = '123456789012345';

const realDateNow = Date.now;
let sharedClock = Date.UTC(2026, 6, 15, 10, 0, 0);
Date.now = () => sharedClock;

const secOf = iso => Math.floor(Date.parse(iso) / 1000);
const isoOf = sec => new Date(sec * 1000).toISOString();

function ecowittWorld() {
  const w = {
    calls: [],
    realTime: new Map(),
    history: new Map(),
    rateLimit: false,
    retryAfter: null,
    historyError: null,
    malformedLive: false,
    malformedHistory: false,
    holdLive: null
  };
  w.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const q = Object.fromEntries(u.searchParams);
    const mac = q.mac || q.imei || '';
    const page = u.pathname.split('/').pop();
    w.calls.push({ page, mac, q, at: sharedClock, redirect: init.redirect });
    if (page === 'real_time' && w.holdLive) {
      const gate = w.holdLive;
      w.holdLive = null;
      gate.held();
      await gate.go;
    }
    if (w.rateLimit) {
      const headers = {};
      if (w.retryAfter != null) headers['retry-after'] = String(w.retryAfter);
      return new Response(JSON.stringify({ code: 429, msg: `Too many requests ${API_KEY}` }), { status: 429, headers });
    }
    if (q.application_key !== APP_KEY || q.api_key !== API_KEY) {
      return new Response(JSON.stringify({ code: 40010, msg: `Invalid key ${API_KEY} for ${mac}` }), { status: 200 });
    }
    if (page === 'real_time') {
      if (w.malformedLive === 'text') return new Response(`bad gateway ${MAC_1}`, { status: 200 });
      if (w.malformedLive === 'code') return new Response(JSON.stringify({ code: 40012, msg: `bad mac ${mac}` }), { status: 200 });
      if (w.malformedLive === 'http500') return new Response(`error ${APP_KEY}`, { status: 500 });
      const handler = w.realTime.get(mac);
      return new Response(JSON.stringify(handler ? handler(q) : { code: 0, data: {} }), { status: 200 });
    }
    if (page === 'history') {
      if (w.malformedHistory === 'text') return new Response('not-json', { status: 200 });
      if (w.malformedHistory === 'http500') return new Response('server error', { status: 500 });
      if (w.historyError) return new Response(JSON.stringify({ code: w.historyError, msg: `fail ${API_KEY}` }), { status: 200 });
      const handler = w.history.get(mac);
      return new Response(JSON.stringify(handler ? handler(q) : { code: 0, data: {} }), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  };
  w.holdNextLive = () => {
    let held;
    let release;
    const reached = new Promise(resolve => { held = resolve; });
    const go = new Promise(resolve => { release = resolve; });
    w.holdLive = { held, go };
    return { reached, release };
  };
  return w;
}

function makeHarness(overrides = {}) {
  let clock = overrides.startMs || Date.UTC(2026, 6, 15, 10, 0, 0);
  sharedClock = clock;
  const f = fakeBucket(overrides.bucketOpts);
  const w = ecowittWorld();
  const logs = [];
  const sleeps = [];
  const gateways = overrides.gateways || [
    { id: 'gw-north', label: 'North Field', mac: MAC_1 },
    { id: 'gw-south', label: 'South Tunnel', mac: MAC_2 }
  ];
  const env = {
    SOIL: f.bucket,
    SYNC_KEY,
    ECOWITT_APPLICATION_KEY: APP_KEY,
    ECOWITT_API_KEY: API_KEY,
    ECOWITT_GATEWAYS: JSON.stringify(gateways),
    CADENCE_MINUTES: '15',
    ...(overrides.env || {})
  };
  const worker = makeWorker({
    fetch: likeCloudflare((...asked) => w.fetch(...asked)),
    now: () => clock,
    sleep: async ms => {
      sleeps.push(ms);
      clock += ms;
      sharedClock = clock;
    },
    log: msg => logs.push(msg)
  });
  const advance = sec => {
    clock += sec * 1000;
    sharedClock = clock;
  };
  const ask = (path, { method = 'GET', token, origin = SITE } = {}) => worker.fetch(
    new Request(BASE + path, {
      method,
      headers: {
        ...(origin !== undefined ? { origin } : {}),
        ...(token ? { authorization: 'Bearer ' + token } : {})
      }
    }),
    env
  );
  return { ...f, w, logs, sleeps, env, worker, nowMs: () => clock, advance, ask };
}

async function mintTokens(nowMs) {
  sharedClock = nowMs;
  const b = fakeBucket();
  const FRIEND_KEY = 'meadow friend key synthetic';
  const syncEnv = {
    PLAN: b.bucket,
    SYNC_KEY,
    SYNC_FARMS: JSON.stringify({ meadow: FRIEND_KEY })
  };
  const ownerRes = await syncWorker.fetch(new Request('https://sync.example/login', {
    method: 'POST',
    headers: { origin: SITE },
    body: JSON.stringify({ key: SYNC_KEY })
  }), syncEnv);
  const friendRes = await syncWorker.fetch(new Request('https://sync.example/f/meadow/login', {
    method: 'POST',
    headers: { origin: SITE },
    body: JSON.stringify({ key: FRIEND_KEY })
  }), syncEnv);
  return {
    ownerToken: (await ownerRes.json()).token,
    friendToken: (await friendRes.json()).token
  };
}

// ── 1. Pure parsing, unit normalization, battery, channel keys, identifier safety ──
{
  const nowMs = Date.UTC(2026, 6, 15, 10, 0, 0);
  const t = Math.floor(nowMs / 1000) - 30;
  check('MAC addresses and IMEIs are rejected as opaque gateway ids or labels',
    isDeviceIdentifier(MAC_1) && isDeviceIdentifier('aabbccddeeff') && isDeviceIdentifier(IMEI_1) && !isDeviceIdentifier('gw-north'));
  check('gateway config rejects raw MAC as id or label, and duplicate ids',
    parseGateways({ ECOWITT_GATEWAYS: JSON.stringify([{ id: 'AA-BB-CC-DD-EE-01', label: 'North', mac: MAC_1 }]) }).invalid
    && parseGateways({ ECOWITT_GATEWAYS: JSON.stringify([{ id: 'aabbccddeeff', label: 'North', mac: MAC_1 }]) }).invalid
    && parseGateways({ ECOWITT_GATEWAYS: JSON.stringify([{ id: 'gw-a', label: 'AA-BB-CC-DD-EE-01', mac: MAC_1 }]) }).invalid
    && parseGateways({ ECOWITT_GATEWAYS: JSON.stringify([{ id: 'gw-a', mac: MAC_1 }, { id: 'GW-A', mac: MAC_2 }]) }).invalid);
  check('single-gateway env fallback builds opaque id from label',
    (() => {
      const g = parseGateways({ ECOWITT_MAC: MAC_1, ECOWITT_GATEWAY: 'North Greenhouse' });
      return !g.invalid && g.gateways.length === 1 && g.gateways[0].id === 'north-greenhouse' && g.gateways[0].label === 'North Greenhouse';
    })());
  check('canonicalChannel normalizes WH52 alternative history key',
    (() => {
      const a = canonicalChannel('ch_soil_ec_temp_hum3');
      const b = canonicalChannel('soil_ch16');
      const c = canonicalChannel('soil_ch17');
      return a && a.channel === 'soil_moisture_ec_ch3' && a.extended && b && b.channel === 'soil_ch16' && !b.extended && c === null;
    })());

  const live = parseRealTimePayload({
    code: 0,
    data: {
      soil_moisture_ec_ch1: {
        soilmoisture: { time: String(t), unit: '%', value: '0' },
        temperature: { time: t, unit: '℃', value: '20' },
        ec: { time: t, unit: 'μS/cm', value: '1450' },
        ad: { time: t, unit: '', value: '190' }
      },
      soil_ch2: {
        soilmoisture: { time: t, unit: '%', value: 44 },
        ec: { time: t, unit: 'uS/cm', value: 500 }
      },
      soil_ch17: { soilmoisture: { time: t, unit: '%', value: 99 } },
      rainfall: { daily: { time: t, unit: 'in', value: '0.5' } },
      battery: {
        soilmoisture_ec_sensor_ch1: { time: t, unit: 'V', value: '1.52' }
      }
    }
  }, 'gw-north', nowMs);
  check('live parser keeps true zero moisture, converts C->F and uS->mS, captures battery, drops weather and ad',
    live.observations.length === 4
    && live.observations.some(o => o.channel === 'soil_moisture_ec_ch1' && o.metric === 'soilmoisture' && o.value === 0 && o.unit === '%')
    && live.observations.some(o => o.channel === 'soil_moisture_ec_ch1' && o.metric === 'temperature' && o.value === 68 && o.unit === '°F')
    && live.observations.some(o => o.channel === 'soil_moisture_ec_ch1' && o.metric === 'ec' && o.value === 1.45 && o.unit === 'mS/cm')
    && live.observations.some(o => o.channel === 'soil_ch2' && o.metric === 'soilmoisture' && o.value === 44)
    && !live.observations.some(o => o.channel === 'soil_ch2' && o.metric === 'ec')
    && !live.observations.some(o => o.channel === 'soil_ch17' || o.metric === 'daily' || o.metric === 'ad')
    && live.channels.find(c => c.channel === 'soil_moisture_ec_ch1').battery.value === 1.52
    && live.channels.find(c => c.channel === 'soil_ch2').battery === null, live);

  const futureCheck = parseRealTimePayload({
    code: 0,
    data: {
      soil_moisture_ec_ch1: {
        soilmoisture: { time: t + 700, unit: '%', value: '50' },
        temperature: { time: t, unit: '°C', value: '999' },
        ec: { time: t, unit: 'ppm', value: '100' }
      }
    }
  }, 'gw-north', nowMs);
  check('future timestamps, out-of-range temperatures, and unsupported units are rejected',
    futureCheck.observations.length === 0 && futureCheck.channels[0].battery === null, futureCheck);

  const hist = parseHistoryPayload({
    code: 0,
    data: {
      ch_soil_ec_temp_hum1: {
        soilmoisture: { unit: '%', list: { [t - 900]: '48', [t - 600]: '--', [t + 600]: '99' } },
        ec: { unit: 'uS/cm', list: { [t - 900]: '1200' } }
      },
      outdoor: { temperature: { unit: 'F', list: { [t - 900]: '75' } } }
    }
  }, 'gw-north', nowMs);
  check('history parser keeps backfill points with exact source instant, skips --, future, and weather',
    hist.observations.length === 2
    && hist.observations[0].capture === 'backfill'
    && hist.observations[0].observedAt === isoOf(t - 900)
    && hist.observations[0].channel === 'soil_moisture_ec_ch1'
    && hist.observations.some(o => o.metric === 'ec' && o.value === 1.2 && o.unit === 'mS/cm'), hist);
}

// ── 2. Unconfigured & auth boundaries (using real v1 & v2 tokens from syncWorker) ──
{
  const h = makeHarness({
    env: { ECOWITT_APPLICATION_KEY: '', ECOWITT_API_KEY: '', ECOWITT_GATEWAYS: '' },
    gateways: []
  });
  const { ownerToken, friendToken } = await mintTokens(h.nowMs());
  const out = await h.worker.scheduled({}, h.env, null);
  check('unconfigured scheduled run makes zero fetches and writes nothing to R2',
    out.configured === false && h.w.calls.length === 0 && h.store.size === 0, out);

  const unauth = await h.ask('soil/status');
  const badOrigin = await h.ask('soil/status', { token: ownerToken, origin: 'https://other.example' });
  const friendRead = await h.ask('soil/readings', { token: friendToken });
  const friendTokenRejected = (await tokenLeft('meadow friend key synthetic', 'Bearer ' + friendToken, Math.floor(h.nowMs() / 1000))) === 0;
  const postAttempt = await h.ask('soil/status', { method: 'POST', token: ownerToken });
  const rootPage = await h.ask('', { origin: '' });
  const rootText = await rootPage.text();
  check('unauthenticated read, disallowed origin, friend v2 token, and POST are refused',
    unauth.status === 401 && badOrigin.status === 403 && friendRead.status === 401 && friendTokenRejected && postAttempt.status === 405,
    [unauth.status, badOrigin.status, friendRead.status, friendTokenRejected, postAttempt.status]);
  check('GET / reports missing credentials without leaking SYNC_KEY',
    rootPage.status === 200 && /ECOWITT_APPLICATION_KEY: NO/.test(rootText) && !rootText.includes(SYNC_KEY), rootText);

  const okUnconf = await h.ask('soil/status', { token: ownerToken });
  const okBody = await okUnconf.json();
  check('authenticated status with no Ecowitt credentials returns configured: false',
    okUnconf.status === 200 && okBody.configured === false && Array.isArray(okBody.gateways) && okBody.gateways.length === 0, okBody);

  const noSyncWorker = makeHarness({ env: { SYNC_KEY: '' } });
  const noSyncRes = await noSyncWorker.ask('soil/status', { token: ownerToken });
  check('missing SYNC_KEY fails closed with 503', noSyncRes.status === 503, noSyncRes.status);

  h.advance(200 * 86400);
  const expiredRes = await h.ask('soil/status', { token: ownerToken });
  check('expired owner token is refused with 401', expiredRes.status === 401, expiredRes.status);
}

// ── 3. Expected example: backfill fills missed window (including 48%), replay adds 0 points, unrecoverable stays blank ──
{
  const h = makeHarness({
    gateways: [{ id: 'gw-north', label: 'North Field', mac: MAC_1 }]
  });
  const { ownerToken } = await mintTokens(h.nowMs());
  let liveSec = Math.floor(h.nowMs() / 1000);
  let liveMoist = 46;
  let batteryV = '1.50';
  let historyPoints = {};
  let historyCalls = 0;

  h.w.realTime.set(MAC_1, () => ({
    code: 0,
    data: {
      soil_moisture_ec_ch1: {
        soilmoisture: { time: liveSec, unit: '%', value: String(liveMoist) },
        temperature: { time: liveSec, unit: 'F', value: '63.5' },
        ec: { time: liveSec, unit: 'ms/cm', value: '1.35' }
      },
      battery: batteryV == null ? {} : { soilmoisture_ec_sensor_ch1: { time: liveSec, unit: 'V', value: batteryV } }
    }
  }));
  h.w.history.set(MAC_1, q => {
    historyCalls += 1;
    const startSec = Math.floor(Date.parse(q.start_date.replace(' ', 'T') + 'Z') / 1000);
    const endSec = Math.floor(Date.parse(q.end_date.replace(' ', 'T') + 'Z') / 1000);
    const filtered = {};
    for (const [ts, val] of Object.entries(historyPoints)) {
      const s = Number(ts);
      if (s >= startSec && s <= endSec) filtered[ts] = val;
    }
    if (!Object.keys(filtered).length) return { code: 0, data: {} };
    return {
      code: 0,
      data: {
        soil_moisture_ec_ch1: {
          soilmoisture: { unit: '%', list: filtered }
        }
      }
    };
  });

  // Poll 1 at 10:00:00Z
  await h.worker.scheduled({}, h.env, null);
  const t0 = liveSec;

  // Missed window: 45 minutes pass; Ecowitt has 3 distinct 5-minute points (one 48%)
  h.advance(45 * 60);
  liveSec = Math.floor(h.nowMs() / 1000);
  liveMoist = 49;
  historyPoints = {
    [t0 + 15 * 60]: '47',
    [t0 + 20 * 60]: '48',
    [t0 + 25 * 60]: '48.5'
  };
  const r2Run = await h.worker.scheduled({}, h.env, null);
  check('history call requested 5min soil-only callbacks',
    (() => {
      const hc = h.w.calls.find(c => c.page === 'history');
      return hc && hc.q.cycle_type === '5min' && hc.q.call_back === 'soil_moisture_ec_ch1' && !/rain|outdoor|wind/.test(hc.q.call_back);
    })(), h.w.calls);

  const readingsRes = await h.ask(`soil/readings?since=${encodeURIComponent(isoOf(t0 - 60))}&until=${encodeURIComponent(isoOf(liveSec + 60))}`, { token: ownerToken });
  const body = await readingsRes.json();
  const moist = body.observations.filter(o => o.metric === 'soilmoisture');
  check('expected example: missed window receives 3 distinct 5-min moisture points including 48%, live points keep live capture',
    r2Run.gateways[0].backfillAdded === 3
    && moist.length === 5
    && moist.some(o => o.observedAt === isoOf(t0 + 20 * 60) && o.value === 48 && o.capture === 'backfill')
    && moist.find(o => o.observedAt === isoOf(t0)).capture === 'live'
    && body.gaps.length === 0,
    { moist, gaps: body.gaps });

  // Replay the same history window manually via state pendingWindows: adds zero points and keeps live capture intact
  const stateObj = JSON.parse(new TextDecoder().decode(h.store.get('ecowitt/state.json').bytes));
  stateObj.gateways['gw-north'].pendingWindows = [{ startSec: t0 - 300, endSec: liveSec, tries: 0 }];
  await h.bucket.put('ecowitt/state.json', JSON.stringify(stateObj), { httpMetadata: { contentType: 'application/json' } });
  const beforeCalls = historyCalls;
  const replayRun = await h.worker.scheduled({}, h.env, null);
  const afterReplay = await (await h.ask(`soil/readings?since=${encodeURIComponent(isoOf(t0 - 60))}&until=${encodeURIComponent(isoOf(liveSec + 60))}`, { token: ownerToken })).json();
  const afterMoist = afterReplay.observations.filter(o => o.metric === 'soilmoisture');
  check('replaying the same window adds zero points and preserves live capture',
    historyCalls === beforeCalls + 1
    && replayRun.gateways[0].backfillAdded === 0
    && afterMoist.length === 5
    && afterMoist.find(o => o.observedAt === isoOf(t0)).capture === 'live',
    { replayRun, len: afterMoist.length });

  // Unrecoverable gap: 60 minutes pass and Ecowitt returns empty history
  h.advance(60 * 60);
  const tGapStart = liveSec;
  liveSec = Math.floor(h.nowMs() / 1000);
  liveMoist = 45;
  batteryV = null;
  historyPoints = {};
  await h.worker.scheduled({}, h.env, null);
  const gapRes = await (await h.ask(`soil/readings?since=${encodeURIComponent(isoOf(t0 - 60))}&until=${encodeURIComponent(isoOf(liveSec + 60))}`, { token: ownerToken })).json();
  const gapMoist = gapRes.observations.filter(o => o.metric === 'soilmoisture');
  check('unrecoverable missed window leaves zero synthetic points and records an explicit gap',
    gapMoist.length === 6
    && gapRes.gaps.length === 1
    && gapRes.gaps[0].reason === 'no_vendor_history'
    && Date.parse(gapRes.gaps[0].startAt) === tGapStart * 1000
    && Date.parse(gapRes.gaps[0].endAt) === liveSec * 1000,
    gapRes.gaps);
  check('missing battery in later poll reports null instead of keeping stale or fabricated value',
    gapRes.gateways[0].channels.soil_moisture_ec_ch1.battery === null, gapRes.gateways[0].channels);

  // Backfill never resets lastLiveObservedAt
  const statusBeforeBackfill = await (await h.ask('soil/status', { token: ownerToken })).json();
  const liveBefore = statusBeforeBackfill.gateways[0].channels.soil_moisture_ec_ch1.lastLiveObservedAt;
  const st2 = JSON.parse(new TextDecoder().decode(h.store.get('ecowitt/state.json').bytes));
  st2.gateways['gw-north'].pendingWindows = [{ startSec: tGapStart - 60, endSec: liveSec, tries: 0 }];
  await h.bucket.put('ecowitt/state.json', JSON.stringify(st2), { httpMetadata: { contentType: 'application/json' } });
  historyPoints = {
    [tGapStart + 900]: '45.5',
    [tGapStart + 1800]: '46',
    [tGapStart + 2700]: '45.8'
  };
  await h.worker.scheduled({}, h.env, null);
  const statusAfterBackfill = await (await h.ask('soil/status', { token: ownerToken })).json();
  check('backfill clears filled gap without moving lastLiveObservedAt',
    statusAfterBackfill.gateways[0].gaps.length === 0
    && statusAfterBackfill.gateways[0].channels.soil_moisture_ec_ch1.lastLiveObservedAt === liveBefore,
    statusAfterBackfill.gateways[0]);
}

// ── 4. Second gateway on the same channel & stale timestamps ──
{
  const h = makeHarness();
  const { ownerToken } = await mintTokens(h.nowMs());
  const sameTs = Math.floor(h.nowMs() / 1000) - 60;
  h.w.realTime.set(MAC_1, () => ({
    code: 0,
    data: { soil_moisture_ec_ch1: { soilmoisture: { time: sameTs, unit: '%', value: '31' } } }
  }));
  h.w.realTime.set(MAC_2, () => ({
    code: 0,
    data: { soil_moisture_ec_ch1: { soilmoisture: { time: sameTs, unit: '%', value: '58' } } }
  }));

  await h.worker.scheduled({}, h.env, null);
  check('two gateways enforce >=1100ms spacing between Ecowitt calls',
    h.sleeps.length >= 1 && h.sleeps.every(ms => ms >= 1100), h.sleeps);

  // Poll 2 hours later with the exact same stale timestamp on gw-north
  h.advance(7200);
  const gw2FreshTs = Math.floor(h.nowMs() / 1000);
  h.w.realTime.set(MAC_2, () => ({
    code: 0,
    data: { soil_moisture_ec_ch1: { soilmoisture: { time: gw2FreshTs, unit: '%', value: '56' } } }
  }));
  await h.worker.scheduled({}, h.env, null);

  const all = await (await h.ask(`soil/readings?since=${encodeURIComponent(isoOf(sameTs - 60))}&until=${encodeURIComponent(isoOf(gw2FreshTs + 60))}`, { token: ownerToken })).json();
  const g1Obs = all.observations.filter(o => o.gatewayId === 'gw-north');
  const g2Obs = all.observations.filter(o => o.gatewayId === 'gw-south');
  const onlyG2 = await (await h.ask(`soil/readings?gateway=gw-south&channel=soil_moisture_ec_ch1&since=${encodeURIComponent(isoOf(sameTs - 60))}&until=${encodeURIComponent(isoOf(gw2FreshTs + 60))}`, { token: ownerToken })).json();
  check('second gateway on same channel stays isolated in readings, status, and gateway filter',
    g1Obs.length === 1 && g1Obs[0].value === 31
    && g2Obs.length === 2 && g2Obs[0].value === 58 && g2Obs[1].value === 56
    && onlyG2.observations.length === 2 && onlyG2.observations.every(o => o.gatewayId === 'gw-south'),
    { g1Obs, g2Obs, onlyG2 });
  check('stale live poll retains original observedAt and does not re-stamp to now',
    all.gateways.find(g => g.gatewayId === 'gw-north').channels.soil_moisture_ec_ch1.lastObservedAt === isoOf(sameTs),
    all.gateways);

  const badQuery = await h.ask(`soil/readings?since=${encodeURIComponent(isoOf(gw2FreshTs))}&until=${encodeURIComponent(isoOf(sameTs))}`, { token: ownerToken });
  const badPast = await h.ask('soil/readings?since=1970-01-01T00:00:00Z&until=1970-01-02T00:00:00Z', { token: ownerToken });
  const badFuture = await h.ask('soil/readings?until=2099-01-01T00:00:00Z', { token: ownerToken });
  const badMacFilter = await h.ask(`soil/readings?gateway=${encodeURIComponent(MAC_1)}`, { token: ownerToken });
  check('invalid time span or MAC gateway filter is refused with 400',
    badQuery.status === 400 && badPast.status === 400 && badFuture.status === 400 && badMacFilter.status === 400,
    [badQuery.status, badPast.status, badFuture.status, badMacFilter.status]);
}

// ── 5. Rate limit (429), malformed payloads, history retry cap, zero secret leaks ──
{
  const h = makeHarness({
    gateways: [{ id: 'gw-north', label: 'North Field', mac: MAC_1 }]
  });
  const { ownerToken } = await mintTokens(h.nowMs());
  const t0 = Math.floor(h.nowMs() / 1000);
  h.w.realTime.set(MAC_1, () => ({
    code: 0,
    data: { soil_ch1: { soilmoisture: { time: t0, unit: '%', value: '42' } } }
  }));
  await h.worker.scheduled({}, h.env, null);

  // Advance 45m -> triggers backfill window; force 429 with Retry-After: 180
  h.advance(45 * 60);
  h.w.rateLimit = true;
  h.w.retryAfter = 180;
  const r429 = await h.worker.scheduled({}, h.env, null);
  const callsDuring429 = h.w.calls.length;
  check('HTTP 429 sets backoffUntil from Retry-After and stops further API calls',
    r429.backoffUntil > h.nowMs() && r429.backoffUntil >= h.nowMs() + 179000, r429);

  h.advance(60);
  const skipped = await h.worker.scheduled({}, h.env, null);
  check('subsequent run inside backoff window skips Ecowitt API calls',
    skipped.skipped === 'backoff' && h.w.calls.length === callsDuring429, skipped);

  // After backoff expires, force malformed history 3 times -> records history_failed gap
  h.w.rateLimit = false;
  h.w.retryAfter = null;
  h.w.malformedHistory = 'http500';
  h.advance(180);
  const t1 = Math.floor(h.nowMs() / 1000);
  h.w.realTime.set(MAC_1, () => ({
    code: 0,
    data: { soil_ch1: { soilmoisture: { time: t1, unit: '%', value: '44' } } }
  }));
  await h.worker.scheduled({}, h.env, null); // try 1
  h.advance(15 * 60);
  await h.worker.scheduled({}, h.env, null); // try 2
  h.advance(15 * 60);
  await h.worker.scheduled({}, h.env, null); // try 3 -> history_failed
  const statusAfterFail = await (await h.ask('soil/status', { token: ownerToken })).json();
  check('malformed/500 history respects retry limit and records unrecoverable history_failed gap',
    statusAfterFail.gateways[0].pendingBackfillCount === 0
    && statusAfterFail.gateways[0].gaps.some(g => g.reason === 'history_failed'),
    statusAfterFail.gateways[0]);

  // Malformed real_time response does not advance cursorAt
  const prevCursor = statusAfterFail.gateways[0].cursorAt;
  h.advance(15 * 60);
  h.w.malformedLive = 'text';
  await h.worker.scheduled({}, h.env, null);
  h.w.malformedLive = 'code';
  await h.worker.scheduled({}, h.env, null);
  const statusMalformed = await (await h.ask('soil/status', { token: ownerToken })).json();
  check('malformed or error live payload does not advance cursorAt',
    statusMalformed.gateways[0].cursorAt === prevCursor && !!statusMalformed.gateways[0].lastError,
    statusMalformed.gateways[0]);

  // Zero secret or MAC leak across all responses, stored R2 objects, and logs
  const storedAll = [...h.store.entries()].map(([k, v]) => k + ':' + new TextDecoder().decode(v.bytes)).join('\n');
  const readAll = JSON.stringify(await (await h.ask(`soil/readings?since=${encodeURIComponent(isoOf(t0 - 60))}&until=${encodeURIComponent(isoOf(t1 + 3600))}`, { token: ownerToken })).json());
  const combinedText = [JSON.stringify(statusMalformed), readAll, storedAll, h.logs.join('\n')].join('\n');
  const leaked = [APP_KEY, API_KEY, SYNC_KEY, MAC_1, MAC_2, MAC_1.replace(/:/g, '')].filter(s => combinedText.includes(s));
  check('no secret, token passphrase, or vendor MAC appears in responses, R2 records, or logs',
    leaked.length === 0, leaked);
}

// ── 6. Plan / bucket isolation, corrupt R2 protection, concurrency lock ──
{
  const h = makeHarness({
    gateways: [{ id: 'gw-north', label: 'North Field', mac: MAC_1 }]
  });
  const { ownerToken } = await mintTokens(h.nowMs());
  const foreign = {
    'plan': '{"plan":"keep"}',
    'snap/1': '{"snap":1}',
    'day/2026-07-14': '{"day":1}',
    'hw/state': '{"hw":1}'
  };
  for (const [k, v] of Object.entries(foreign)) await h.bucket.put(k, v);
  const t0 = Math.floor(h.nowMs() / 1000);
  h.w.realTime.set(MAC_1, () => ({
    code: 0,
    data: { soil_ch1: { soilmoisture: { time: t0, unit: '%', value: '39' } } }
  }));

  // Concurrency lock test
  const gate = h.w.holdNextLive();
  const running = h.worker.scheduled({}, h.env, null);
  await gate.reached;
  const second = await h.worker.scheduled({}, h.env, null);
  gate.release();
  await running;
  check('concurrent scheduled run sees lock and exits without calling Ecowitt',
    second.busy === true && h.w.calls.length === 1, { second, calls: h.w.calls.length });

  // Verify foreign keys untouched and collector only touched ecowitt/*
  await h.ask('soil/readings', { token: ownerToken });
  const foreignPreserved = Object.entries(foreign).every(([k, v]) => new TextDecoder().decode(h.store.get(k).bytes) === v);
  const badOps = h.log.filter(([op, k]) => op === 'list' || (k && !String(k).startsWith('ecowitt/') && op !== 'put'));
  check('plan, snapshots, days, and Hydrawise records are never read, listed, modified, or deleted',
    foreignPreserved && !badOps.length, { foreignPreserved, badOps });

  // Corrupt R2 day shard stops the gateway write without overwriting prior data
  const dayShardKey = 'ecowitt/days/gw-north/' + isoOf(t0).slice(0, 10) + '.json';
  const beforeCorruptStatus = await (await h.ask('soil/status', { token: ownerToken })).json();
  const prevCursor = beforeCorruptStatus.gateways[0].cursorAt;
  await h.bucket.put(dayShardKey, '{corrupt json');
  h.advance(15 * 60);
  const tCorrupt = Math.floor(h.nowMs() / 1000);
  h.w.realTime.set(MAC_1, () => ({
    code: 0,
    data: { soil_ch1: { soilmoisture: { time: tCorrupt, unit: '%', value: '41' } } }
  }));
  const corruptRun = await h.worker.scheduled({}, h.env, null);
  const afterCorruptStatus = await (await h.ask('soil/status', { token: ownerToken })).json();
  const shardStillThere = new TextDecoder().decode(h.store.get(dayShardKey).bytes) === '{corrupt json';
  check('corrupt day shard stops the write rather than overwriting existing observations',
    !!corruptRun.gateways[0].error && afterCorruptStatus.gateways[0].cursorAt === prevCursor && shardStillThere,
    { corruptRun, shardStillThere });

  // Corrupt R2 state throws rather than resetting state
  await h.bucket.put('ecowitt/state.json', '{corrupt state');
  h.advance(15 * 60);
  let threwOnCorruptState = false;
  try {
    await h.worker.scheduled({}, h.env, null);
  } catch (_) {
    threwOnCorruptState = true;
  }
  const stateStillThere = new TextDecoder().decode(h.store.get('ecowitt/state.json').bytes) === '{corrupt state';
  check('corrupt collector state throws rather than resetting state',
    threwOnCorruptState && stateStillThere, { threwOnCorruptState, stateStillThere });
}

// ── 7. House A's canopy: air and leaf sensors on the gateway that carries the soil meters ──
{
  const isCanopy = key => /^(temp_and_humidity|leaf)_ch/.test(key);
  /** One night on one gateway: a soil meter that sends nothing between 4:00 and 5:00, and, with canopy, two air probes and a leaf sensor that go on sending. */
  const night = async canopy => {
    const h = makeHarness({ startMs: Date.UTC(2027, 3, 10, 8, 0, 0), gateways: [{ id: 'house-a', label: 'House A', mac: MAC_1 }] });
    const { ownerToken } = await mintTokens(h.nowMs());
    const start = Math.floor(h.nowMs() / 1000);
    const air = (sec, f, rh) => ({ temperature: { time: sec, unit: '℉', value: f }, humidity: { time: sec, unit: '%', value: rh }, dew_point: { time: sec, unit: '℉', value: '58' } });
    h.w.realTime.set(MAC_1, () => {
      const sec = Math.floor(h.nowMs() / 1000);
      return {
        code: 0,
        data: {
          indoor: air(sec, '70', '40'),
          outdoor: air(sec, '45', '80'),
          soil_moisture_ec_ch1: { soilmoisture: { time: sec, unit: '%', value: '31' }, temperature: { time: sec, unit: '℉', value: '62' }, ec: { time: sec, unit: 'ms/cm', value: '1.2' } },
          ...(canopy ? { temp_and_humidity_ch1: air(sec, '61.2', '93'), temp_and_humidity_ch2: air(sec, '60.8', '95'), temp_and_humidity_ch9: air(sec, '1', '1'), leaf_ch1: { leaf_wetness: { time: sec, unit: '%', value: '0' } } } : {}),
          battery: {
            soilmoisture_ec_sensor_ch1: { time: sec, unit: 'V', value: '1.5' },
            ...(canopy ? { temp_humidity_sensor_ch1: { time: sec, unit: '', value: '0' }, temp_humidity_sensor_ch2: { time: sec, unit: '', value: '1' }, leaf_wetness_sensor_ch1: { time: sec, unit: 'V', value: '1.6' } } : {})
          }
        }
      };
    });
    h.w.history.set(MAC_1, q => {
      const from = secOf(q.start_date.replace(' ', 'T') + 'Z'), to = secOf(q.end_date.replace(' ', 'T') + 'Z'), asked = q.call_back.split(',');
      const list = value => Object.fromEntries(Array.from({ length: Math.floor((to - from) / 300) + 1 }, (_, i) => [from + i * 300, value]));
      const data = {};
      for (const key of asked.filter(isCanopy)) data[key] = key.startsWith('leaf') ? { leaf_wetness: { unit: '%', list: list('35') } } : { temperature: { unit: '℉', list: list('60') }, humidity: { unit: '%', list: list('96') } };
      return { code: 0, data: Object.keys(data).length ? data : [] };
    });
    await h.worker.scheduled({}, h.env, null);
    h.advance(3600);
    await h.worker.scheduled({}, h.env, null);
    const span = `since=${encodeURIComponent(isoOf(start - 600))}&until=${encodeURIComponent(isoOf(start + 4000))}`;
    const read = async (more = '') => (await h.ask(`soil/readings?${span}${more}`, { token: ownerToken })).json();
    return { h, start, all: await read(), leaf: await read('&channel=leaf_ch1') };
  };
  const bare = await night(false), full = await night(true);
  const at4 = channel => Object.fromEntries(full.all.observations.filter(o => o.channel === channel && o.observedAt === isoOf(full.start)).map(o => [o.metric, `${o.value} ${o.unit} ${o.capture}`]));
  const channels = full.all.gateways[0].channels;
  check('at 4 am each canopy probe keeps its own temperature and humidity, and the leaf sensor its wetness, a dry leaf as 0',
    JSON.stringify([at4('temp_and_humidity_ch1'), at4('temp_and_humidity_ch2'), at4('leaf_ch1')]) === JSON.stringify([
      { humidity: '93 % live', temperature: '61.2 °F live' }, { humidity: '95 % live', temperature: '60.8 °F live' }, { leaf_wetness: '0 % live' }]),
    full.all.observations.filter(o => o.observedAt === isoOf(full.start)));
  check('each canopy sensor carries its own battery and the time it was last heard',
    channels.temp_and_humidity_ch1?.battery?.value === 0 && channels.temp_and_humidity_ch2?.battery?.value === 1
    && channels.leaf_ch1?.battery?.value === 1.6 && channels.leaf_ch1?.battery?.unit === 'V'
    && channels.leaf_ch1?.lastLiveObservedAt === isoOf(full.start + 3600), channels);
  check('the gateway\'s own indoor and outdoor air, dew points and a ninth air channel are not kept',
    Object.keys(channels).sort().join() === 'leaf_ch1,soil_moisture_ec_ch1,temp_and_humidity_ch1,temp_and_humidity_ch2'
    && !full.all.observations.some(o => o.metric === 'dew_point'), Object.keys(channels));
  const filled = full.all.observations.filter(o => o.capture === 'backfill');
  check('a missed hour of canopy readings is filled from Ecowitt\'s history',
    ['temp_and_humidity_ch1|humidity|96', 'temp_and_humidity_ch2|temperature|60', 'leaf_ch1|leaf_wetness|35'].every(want => filled.filter(o => [o.channel, o.metric, o.value].join('|') === want).length >= 11), filled.length);
  check('one canopy sensor can be asked for by its channel',
    full.leaf.observations?.length > 0 && full.leaf.observations.every(o => o.channel === 'leaf_ch1'), full.leaf);
  const soilOf = r => JSON.stringify([r.all.observations.filter(o => o.channel.startsWith('soil')), r.all.gateways[0].channels.soil_moisture_ec_ch1, r.all.gaps]);
  check('a soil meter\'s readings, battery and missing hour are the same with canopy sensors on its gateway as without',
    bare.all.gaps.length === 1 && soilOf(bare) === soilOf(full), [bare.all.gaps, full.all.gaps]);

  // The history call fails until the service gives up, and an air probe that came back is what asked for it. Polls every 15 minutes; soil and air say whether each is heard at a poll.
  const gapsAfter = async (soil, air, polls, brokenDay) => {
    const h = makeHarness({ startMs: Date.UTC(2027, 3, 10, 1, 0, 0), gateways: [{ id: 'house-a', mac: MAC_1 }] });
    const start = h.nowMs(), at = { soil: 0, air: 0 };
    h.w.realTime.set(MAC_1, () => ({
      code: 0,
      data: {
        soil_ch1: { soilmoisture: { time: at.soil, unit: '%', value: '31' } },
        temp_and_humidity_ch1: { humidity: { time: at.air, unit: '%', value: '93' } }
      }
    }));
    h.w.malformedHistory = 'http500';
    for (let i = 0; i < polls; i++) {
      h.advance((start + i * 900000 - h.nowMs()) / 1000);
      if (soil(i)) at.soil = secOf(isoOf(h.nowMs() / 1000));
      if (air(i)) at.air = secOf(isoOf(h.nowMs() / 1000));
      if (i === brokenDay) await h.bucket.put('ecowitt/days/house-a/2027-04-10.json', '{broken');
      await h.worker.scheduled({}, h.env, null);
    }
    const state = JSON.parse(new TextDecoder().decode(h.store.get('ecowitt/state.json').bytes)).gateways['house-a'];
    return { pending: state.pendingWindows.length, gaps: state.gaps.map(g => `${g.startAt.slice(11, 16)}-${g.endAt.slice(11, 16)} ${g.reason}`).join() };
  };
  const probeOut = await gapsAfter(() => true, i => i < 1 || i > 7, 12);
  check('a canopy probe that dropped out never marks hours the soil meter was read as missing, when the history can\'t be had either',
    probeOut.pending === 0 && probeOut.gaps === '', probeOut);
  const bothOut = await gapsAfter(i => i < 4 || i > 7, i => i < 6 || i > 11, 20);
  check('and an hour the soil meter did miss stays listed whole',
    bothOut.pending === 0 && bothOut.gaps === '01:45-02:10 history_failed,02:10-03:00 history_failed', bothOut);
  const cutShort = await gapsAfter(i => i < 4 || i > 7, i => i < 8 || i > 11, 20);
  check('nor does its end go missing where the probe was last heard just before it',
    cutShort.pending === 0 && cutShort.gaps === '01:45-02:40 history_failed,02:40-03:00 history_failed', cutShort);
  const broken = await gapsAfter(() => true, i => i < 1 || i > 7, 12, 9);
  check('a day that can\'t be read back counts as missing, and the service goes on',
    broken.gaps.includes('history_failed'), broken);

  const alone = makeHarness({ gateways: [{ id: 'canopy', mac: MAC_2, channels: ['temp_and_humidity_ch1', 'leaf_ch8'] }] });
  const { ownerToken } = await mintTokens(alone.nowMs());
  alone.w.realTime.set(MAC_2, () => ({ code: 0, data: { leaf_ch8: { leaf_wetness: { time: Math.floor(alone.nowMs() / 1000), unit: '%', value: '12' } } } }));
  const first = alone.nowMs();
  await alone.worker.scheduled({}, alone.env, null);
  alone.advance(3600);
  await alone.worker.scheduled({}, alone.env, null);
  const aloneStatus = await (await alone.ask('soil/status', { token: ownerToken })).json();
  check('a gateway with canopy sensors only is read, and says exactly which hour it is missing',
    aloneStatus.gateways[0]?.channels.leaf_ch8?.metrics.leaf_wetness?.value === 12 && aloneStatus.gateways[0].gaps.map(g => [g.startAt, g.endAt].join()).join(';') === [first, first + 3600000].map(ms => new Date(ms).toISOString()).join(), aloneStatus);
}

Date.now = realDateNow;
