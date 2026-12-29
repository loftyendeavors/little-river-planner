/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Normalize only documented Ecowitt V3 soil fields. Shared with the local reader. */
(function (root) {
  'use strict';
  const channelPattern = /^(soil_ch|soil_moisture_ec_ch)([1-9]|1[0-6])$/;
  const metrics = {soilmoisture:'Soil moisture', ec:'Soil EC', temperature:'Soil temperature'};
  function gatewayName(raw) {
    const name = String(raw || '').trim();
    if (!/^[a-z0-9][a-z0-9 _-]{0,39}$/i.test(name)) throw Error('Give this gateway a stable name of 1 to 40 letters, digits, spaces, dashes or underscores.');
    return name;
  }
  function decimal(raw) {
    if (typeof raw === 'number') return raw;
    return typeof raw === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw.trim()) ? Number(raw) : NaN;
  }
  function extractBattery(data, extended, slot, fields, now) {
    const bag = data && data.battery && typeof data.battery === 'object' && !Array.isArray(data.battery) ? data.battery : null;
    const keys = extended
      ? ['soilmoisture_ec_sensor_ch' + slot, 'soil_moisture_ec_sensor_ch' + slot, 'soil_ec_sensor_ch' + slot]
      : ['soilmoisture_sensor_ch' + slot, 'soil_sensor_ch' + slot];
    let entry = null;
    if (bag) {
      for (const k of keys) {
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
    const unitNorm = typeof entry.unit === 'string'
      ? entry.unit.trim().normalize('NFKC').replace(/[º°]/g, '').toLowerCase()
      : '';
    let outUnit = null;
    if (unitNorm === 'v' && raw <= 20) outUnit = 'V';
    else if (unitNorm === '%' && raw <= 100) outUnit = '%';
    else if (unitNorm === '' && Number.isInteger(raw) && raw <= 6) outUnit = '';
    else return null;
    let observedAt = null;
    if (entry.time != null && String(entry.time).trim() !== '') {
      const sec = decimal(entry.time);
      if (!Number.isSafeInteger(sec) || sec <= 0 || sec * 1000 > now + 60000) return null;
      observedAt = new Date(sec * 1000).toISOString();
    }
    return { value: Number(raw.toFixed(6)), unit: outUnit, observedAt };
  }
  function unpack(payload, now = Date.now()) {
    if (payload?.code !== 0 || !payload.data || typeof payload.data !== 'object') throw Error('Choose an Ecowitt V3 real-time JSON snapshot with a successful response.');
    const probes = [];
    for (const [key, fields] of Object.entries(payload.data)) {
      const match = channelPattern.exec(key);
      if (!match || !fields || typeof fields !== 'object') continue;
      const extended = match[1] === 'soil_moisture_ec_ch';
      const battery = extractBattery(payload.data, extended, match[2], fields, now);
      const probe = {key, label:(extended ? 'WH52' : 'Moisture probe')+' · channel '+ match[2], battery, readings:[], missing:[]};
      for (const kind of extended ? Object.keys(metrics) : ['soilmoisture']) {
        const item = fields[kind], seconds = decimal(item?.time), raw = decimal(item?.value);
        const unit = typeof item?.unit === 'string' ? item.unit.trim().normalize('NFKC').replace(/[º°]/g,'').replace(/μ/g,'u').toLowerCase() : '';
        let value = raw, displayUnit;
        if (kind === 'soilmoisture' && unit === '%' && raw >= 0 && raw <= 100) displayUnit = '%';
        if (kind === 'ec' && ['us/cm','ms/cm'].includes(unit) && raw >= 0) {
          value = unit === 'us/cm' ? raw / 1000 : raw;
          if (value <= 10) displayUnit = 'mS/cm';
        }
        if (kind === 'temperature' && ['f','c','of','oc'].includes(unit)) {
          value = unit.endsWith('c') ? raw * 9 / 5 + 32 : raw;
          if (value >= -40 && value <= 140) displayUnit = '°F';
        }
        if (!displayUnit || !Number.isFinite(value) || !Number.isSafeInteger(seconds) || seconds <= 0 || seconds * 1000 > now + 60000) {
          probe.missing.push(metrics[kind]); continue;
        }
        probe.readings.push({kind, value:Number(value.toFixed(6)), unit:displayUnit, at:new Date(seconds * 1000).toISOString()});
      }
      probes.push(probe);
    }
    if (!probes.length) throw Error('No supported soil channels were found in this snapshot.');
    return probes;
  }
  const DEFAULT_TIME_ZONE = 'America/New_York';
  const IANA_TZ_RE = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+$/;
  const FIXED_TZ_RE = /^(?:Etc\/|UTC|GMT)/i;
  const TZ_DAY_SUFFIX_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;
  const dayFormatters = new Map();
  function dayFormatterFor(timeZone) {
    let fmt = dayFormatters.get(timeZone);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
      dayFormatters.set(timeZone, fmt);
    }
    return fmt;
  }
  function validateFarmTimeZone(raw) {
    const tz = typeof raw === 'string' ? raw.trim() : '';
    if (!tz || !IANA_TZ_RE.test(tz) || FIXED_TZ_RE.test(tz)) {
      throw Error('Choose an IANA farm timezone such as America/New_York, not a fixed offset.');
    }
    try {
      dayFormatterFor(tz);
    } catch {
      throw Error('Choose a valid IANA farm timezone such as America/New_York.');
    }
    return tz;
  }
  function farmTimeZone(planOrTz) {
    if (typeof planOrTz === 'string' && planOrTz.trim()) {
      return validateFarmTimeZone(planOrTz);
    }
    if (planOrTz && typeof planOrTz === 'object') {
      const raw = planOrTz.settings?.timeZone ?? planOrTz.timeZone;
      if (typeof raw === 'string' && raw.trim()) {
        return validateFarmTimeZone(raw);
      }
    }
    return DEFAULT_TIME_ZONE;
  }
  function farmDayOf(instant, timeZone = DEFAULT_TIME_ZONE) {
    const tz = validateFarmTimeZone(timeZone);
    let ms = NaN;
    if (typeof instant === 'number') ms = instant;
    else if (instant instanceof Date) ms = instant.getTime();
    else if (typeof instant === 'string' && TZ_DAY_SUFFIX_RE.test(instant.trim())) ms = Date.parse(instant.trim());
    if (!Number.isFinite(ms)) {
      throw Error('Enter a valid timestamp with UTC or timezone offset.');
    }
    let year = '';
    let month = '';
    let day = '';
    for (const part of dayFormatterFor(tz).formatToParts(new Date(ms))) {
      if (part.type === 'year') year = part.value;
      if (part.type === 'month') month = part.value;
      if (part.type === 'day') day = part.value;
    }
    return year + '-' + month + '-' + day;
  }
  function isLegacyUtcDay(row) {
    return typeof row?.timeZone !== 'string' || !row.timeZone.trim() || row.timeZone.trim().toUpperCase() === 'UTC';
  }
  function dayLabel(row) {
    if (!row?.date) return '';
    if (isLegacyUtcDay(row)) return row.date + ' UTC (legacy)';
    return row.date + ' · ' + row.timeZone;
  }
  function utcDayOf(instant) {
    const ms = typeof instant === 'number' ? instant : Date.parse(String(instant || ''));
    if (!Number.isFinite(ms)) {
      throw Error('Enter a valid timestamp with UTC or timezone offset.');
    }
    return new Date(ms).toISOString().slice(0, 10);
  }
  function readFile(payload, now = Date.now()) {
    if (payload?.format !== 'ecowitt-soil-day-v1') return unpack(payload, now);
    gatewayName(payload.gateway);
    if (!Array.isArray(payload.snapshots) || !payload.snapshots.length || payload.snapshots.length > 150) {
      throw Error('This daily archive is empty or too large.');
    }
    const legacy = payload.timeZone === undefined || payload.timeZone === null;
    const tz = legacy ? 'UTC' : validateFarmTimeZone(payload.timeZone);
    const channels = new Map();
    for (const snapshot of payload.snapshots) {
      for (const probe of unpack(snapshot, now)) {
        if (!channels.has(probe.key)) channels.set(probe.key, { ...probe, readings: [], missing: [] });
        const joined = channels.get(probe.key);
        joined.readings.push(...probe.readings);
        joined.missing = probe.missing;
      }
    }
    const all = [...channels.values()];
    const dayKeyOf = legacy ? utcDayOf : (iso => farmDayOf(iso, tz));
    const allDays = [...new Set(all.flatMap(p => p.readings.map(r => dayKeyOf(r.at))))].sort();
    if (!allDays.length) {
      throw Error('No timestamped soil observations were found in this archive.');
    }
    let date = '';
    if (payload.date != null) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(payload.date))) {
        throw Error('The archive needs a valid capture date.');
      }
      date = String(payload.date);
      if (allDays.length > 1 || allDays[0] !== date) {
        throw Error('Archive timestamps (' + allDays.join(', ') + ') do not match ' + date + ' in ' + tz + '. Do not re-bucket partial day archives.');
      }
    } else {
      if (legacy) {
        throw Error('Legacy daily archives need a capture date.');
      }
      if (allDays.length > 1) {
        throw Error('This archive spans multiple farm days (' + allDays.join(', ') + ') in ' + tz + '.');
      }
      date = allDays[0];
    }
    for (const p of all) {
      const seen = new Map();
      const summary = {};
      p.readings.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      for (const r of p.readings) {
        if (dayKeyOf(r.at) !== date) continue;
        const ms = Date.parse(r.at);
        const key = r.kind + ' ' + ms;
        if (seen.has(key)) {
          if (seen.get(key) !== r.value) throw Error('Two different values share one sensor timestamp. Check the source archive.');
          continue;
        }
        seen.set(key, r.value);
        // Per metric: smallest, largest, latest, latest sensor epoch, count of distinct timestamps.
        const a = summary[r.kind] ||= [r.value, r.value, r.value, ms / 1000, 0];
        a[0] = Math.min(a[0], r.value);
        a[1] = Math.max(a[1], r.value);
        a[4] += 1;
      }
      p.missing = Object.keys(metrics).filter(k => (k === 'soilmoisture' || p.key.startsWith('soil_moisture_ec_')) && !summary[k]).map(k => metrics[k]);
      p.day = { date, timeZone: tz, summary };
      const dayReadings = p.readings.filter(r => dayKeyOf(r.at) === date);
      p.readings = dayReadings.filter((r, i, arr) => arr.findIndex(other => other.kind === r.kind) === i);
    }
    return all;
  }
  function identity(gateway, channel, r) {
    return JSON.stringify([gatewayName(gateway).toLowerCase(),channel,r.kind,r.at]);
  }
  function candidates(existing, gateway, probe, gardenId) {
    const name = gatewayName(gateway), saved = new Map();
    if (!gardenId) throw Error('Choose the garden where this probe was installed.');
    for (const row of existing) {
      const key = identity(row.gateway,row.channel,row);
      if (!saved.has(key)) saved.set(key,[]);
      saved.get(key).push(row);
    }
    const result = [];
    for (const r of probe.readings) {
      const known = saved.get(identity(name,probe.key,r)) || [];
      if (known.some(v=>v.value !== r.value || v.gardenId !== gardenId)) throw Error('A reading at this time has a different value or garden. Check the gateway and placement in reading history.');
      if (known.length) continue;
      // Diverging offline assignments survive a merge as separate evidence.
      const id = JSON.stringify(['soil',identity(name,probe.key,r),gardenId,r.value]);
      // the battery is kept with the moisture it came with, so the meter's page can say when it runs low
      const power = r.kind === 'soilmoisture' && formatBattery(probe.battery).status !== 'unknown' ? {battery:{value:probe.battery.value,unit:probe.battery.unit}} : {};
      const row = {...r,...power,gardenId,gateway:name,channel:probe.key,id};
      saved.set(identity(name,probe.key,r),[row]);
      result.push(row);
    }
    return result;
  }
  function dayRecord(existing, gateway, probe, gardenId) {
    const name = gatewayName(gateway);
    const { date, summary, timeZone } = probe.day;
    const legacy = isLegacyUtcDay(probe.day);
    const tz = legacy ? 'UTC' : validateFarmTimeZone(timeZone);
    if (!gardenId || !Object.keys(summary).length) {
      throw Error('This channel has no timestamped observations on that day.');
    }
    const fingerprint = Object.keys(metrics).map(kind => summary[kind] || []);
    const keyParts = legacy
      ? ['day', name.toLowerCase(), probe.key, date, gardenId, ...fingerprint]
      : ['day', name.toLowerCase(), probe.key, date, tz, gardenId, ...fingerprint];
    const id = JSON.stringify(keyParts);
    const same = existing.filter(r =>
      r.gateway.toLowerCase() === name.toLowerCase() &&
      r.channel === probe.key &&
      r.date === date &&
      (legacy ? isLegacyUtcDay(r) : (!isLegacyUtcDay(r) && r.timeZone === tz))
    );
    if (same.some(r => r.id !== id)) {
      throw Error('A different summary already exists for this gateway, channel and day. Review the saved day and its garden.');
    }
    if (same.length) {
      throw Error('This daily summary is already saved.');
    }
    if (legacy) {
      return { id, gardenId, gateway: name, channel: probe.key, date, summary };
    }
    return { id, gardenId, gateway: name, channel: probe.key, date, timeZone: tz, summary };
  }
  function summarizeFarmDays(readings, options = {}) {
    const tz = validateFarmTimeZone(options.timeZone ?? farmTimeZone(options.plan));
    const buckets = new Map();
    for (const r of (readings || [])) {
      const ts = r?.observedAt ?? r?.at;
      const tsText = typeof ts === 'string' ? ts.trim() : '';
      const ms = tsText && TZ_DAY_SUFFIX_RE.test(tsText) ? Date.parse(tsText) : NaN;
      if (!Number.isFinite(ms) || !Number.isFinite(r?.value) || !metrics[r?.kind]) continue;
      let gwName = '';
      let gwId = '';
      let ch = '';
      try {
        gwName = r.gateway ? gatewayName(r.gateway) : (r.gatewayLabel ? gatewayName(r.gatewayLabel) : normalizeGatewayId(r.gatewayId));
        gwId = r.gatewayId ? normalizeGatewayId(r.gatewayId) : gatewaySlug(gwName);
        ch = canonicalChannel(r.channel);
      } catch {
        continue;
      }
      const date = farmDayOf(ms, tz);
      const bucketKey = gwId + '|' + ch + '|' + date;
      if (!buckets.has(bucketKey)) {
        buckets.set(bucketKey, { gateway: gwName, gatewayId: gwId, channel: ch, date, timeZone: tz, seen: new Map(), summary: {} });
      }
      const bucket = buckets.get(bucketKey);
      const obsKey = r.kind + '|' + ms;
      if (bucket.seen.has(obsKey)) {
        if (bucket.seen.get(obsKey) !== r.value) throw Error('Two different values share one sensor timestamp. Check the source archive.');
        continue;
      }
      bucket.seen.set(obsKey, r.value);
      const existing = bucket.summary[r.kind];
      if (!existing) {
        bucket.summary[r.kind] = [r.value, r.value, r.value, ms / 1000, 1];
      } else {
        existing[0] = Math.min(existing[0], r.value);
        existing[1] = Math.max(existing[1], r.value);
        if (ms > existing[3] * 1000) {
          existing[2] = r.value;
          existing[3] = ms / 1000;
        }
        existing[4] += 1;
      }
    }
    return [...buckets.values()]
      .map(b => ({ gateway: b.gateway, gatewayId: b.gatewayId, channel: b.channel, date: b.date, timeZone: b.timeZone, legacy: false, summary: b.summary }))
      .sort((a, b) => a.date.localeCompare(b.date) || (a.gatewayId + '|' + a.channel).localeCompare(b.gatewayId + '|' + b.channel));
  }
  function separateLegacyDays(rebuiltDays, savedDays) {
    const farmDays = [];
    const seen = new Set();
    for (const day of (rebuiltDays || [])) {
      if (!day || isLegacyUtcDay(day)) continue;
      const key = JSON.stringify([safeSourceKey(day), day.date, day.timeZone]);
      seen.add(key);
      farmDays.push(day);
    }
    const legacyDays = [];
    for (const row of (savedDays || [])) {
      if (!row) continue;
      if (isLegacyUtcDay(row)) {
        legacyDays.push(row);
        continue;
      }
      const key = JSON.stringify([safeSourceKey(row), row.date, row.timeZone]);
      if (!seen.has(key)) {
        seen.add(key);
        farmDays.push(row);
      }
    }
    return { farmDays, legacyDays };
  }
  function station(controller, stationNumber) {
    const clock = String(controller || '').trim(), slot = String(stationNumber ?? '').trim();
    if (!clock && !slot) return {};
    if (!clock || clock.length > 60 || !/^[1-9]\d?$/.test(slot)) throw Error('Enter the controller name and its numbered station together.');
    return {controller:clock,station:Number(slot)};
  }
  function measured(raw, unit) {
    const value = decimal(raw);
    if (!Number.isFinite(value) || value < 0 || !['US gal','L'].includes(unit)) throw Error('Enter the measured volume for this run in US gallons or litres.');
    return unit === 'L' ? value / 3.785411784 : value;
  }
  const CHANNEL_OPTIONS = [
    ...Array.from({ length: 16 }, (_, i) => ['soil_moisture_ec_ch' + (i + 1), 'WH52 · channel ' + (i + 1)]),
    ...Array.from({ length: 16 }, (_, i) => ['soil_ch' + (i + 1), 'Moisture probe · channel ' + (i + 1)])
  ];
  const WH52_ALT_RE = /^ch_soil_ec_temp_hum([1-9]|1[0-6])$/;
  const ID_TOKEN_RE = /^[a-z0-9][a-z0-9_-]{0,39}$/i;
  const MAC_COLON_RE = /(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}/i;
  const MAC_HEX_RE = /^[0-9a-f]{12}$/i;
  const IMEI_RE = /\d{15}/;
  const TZ_SUFFIX_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;
  const REASONS = ['placed', 'moved', 'relinked'];
  const SPOTS = ['door', 'middle', 'back'];
  function round2(n) {
    const r = Math.round(n * 100) / 100;
    return Object.is(r, -0) ? 0 : r;
  }
  function rejectHardwareSecret(raw, what) {
    const text = String(raw || '').trim();
    if (MAC_COLON_RE.test(text) || MAC_HEX_RE.test(text) || IMEI_RE.test(text)) {
      throw Error('Do not store hardware MAC addresses or IMEIs in ' + what + '.');
    }
  }
  function normalizeGatewayId(raw) {
    const text = String(raw || '').trim().toLowerCase();
    rejectHardwareSecret(text, 'gateway ID');
    if (!ID_TOKEN_RE.test(text)) {
      throw Error('Give this gateway an ID of 1 to 40 letters, digits, dashes or underscores.');
    }
    return text;
  }
  function gatewaySlug(raw) {
    const name = gatewayName(raw);
    rejectHardwareSecret(name, 'gateway name');
    return name.toLowerCase().replace(/\s+/g, '-');
  }
  function canonicalChannel(raw) {
    const key = String(raw || '').trim();
    if (channelPattern.test(key)) return key;
    const alt = WH52_ALT_RE.exec(key);
    if (alt) return 'soil_moisture_ec_ch' + alt[1];
    throw Error('Choose a supported Ecowitt soil probe channel (WH52 or moisture channel 1–16).');
  }
  function normalizeProbeId(raw) {
    if (raw == null || String(raw).trim() === '') return null;
    const text = String(raw).trim();
    rejectHardwareSecret(text, 'probe ID');
    if (!ID_TOKEN_RE.test(text)) {
      throw Error('Give the hardware probe ID 1 to 40 letters, digits, dashes or underscores.');
    }
    return text;
  }
  function sourceKey(source) {
    const gwId = source?.gatewayId ? normalizeGatewayId(source.gatewayId) : gatewaySlug(source?.gateway);
    const ch = canonicalChannel(source?.channel);
    return gwId + '|' + ch;
  }
  function safeSourceKey(source) {
    try { return sourceKey(source); } catch { return ''; }
  }
  function parseInstant(raw, label, opts) {
    const text = String(raw || '').trim();
    if (!text || !TZ_SUFFIX_RE.test(text)) {
      throw Error('Enter ' + label + ' with a valid UTC or timezone-offset timestamp.');
    }
    const ms = Date.parse(text);
    if (!Number.isFinite(ms) || ms < Date.UTC(2000, 0, 1)) {
      throw Error('Enter ' + label + ' as a valid timestamp.');
    }
    const nowMs = opts ? decimal(opts.now) : NaN;
    if (Number.isFinite(nowMs) && ms > nowMs + 60000) {
      throw Error('Enter ' + label + ' up to the current time.');
    }
    return new Date(ms).toISOString();
  }
  function optionalMeasure(raw, label, max) {
    if (raw == null || String(raw).trim() === '') return null;
    const value = decimal(raw);
    if (!Number.isFinite(value) || value < 0 || value > max) {
      throw Error('Enter ' + label + ' between 0 and ' + max + ' inches.');
    }
    return Number(value.toFixed(3));
  }
  /** How far along its bed a meter stands, in feet from the end the page draws at the top. */
  function optionalFeet(raw, bed) {
    if (raw == null || String(raw).trim() === '') return null;
    const value = decimal(raw), most = bed?.l > 0 ? bed.l : 5280;
    if (!Number.isFinite(value) || value < 0 || value > most) throw Error(`Bed ${bed?.bed ?? ''} is ${most} feet long. Choose a spot on it.`);
    return Number(value.toFixed(1));
  }
  function optionalNote(raw) {
    if (raw == null) return null;
    const text = String(raw).trim();
    if (!text) return null;
    if (text.length > 240) throw Error('Keep the placement note at 240 characters or less.');
    return text;
  }
  function optionalSpot(raw) {
    if (raw == null || String(raw).trim() === '') {
      return null;
    }
    if (typeof raw === 'object') {
      throw Error('Choose the spot in the bed: door, middle or back.');
    }
    const spot = String(raw).trim();
    if (!SPOTS.includes(spot)) {
      throw Error('Choose the spot in the bed: door, middle or back.');
    }
    return spot;
  }
  function optionalMapPoint(raw) {
    if (raw == null || raw === '') {
      return null;
    }
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      throw Error('Enter a map point with x and y coordinates.');
    }
    const x = decimal(raw.x);
    const y = decimal(raw.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw Error('Enter a map point with finite x and y coordinates.');
    }
    return { x: round2(x), y: round2(y) };
  }
  function parseSince(raw, label, opts) {
    if (typeof raw !== 'string') {
      throw Error('Enter ' + label + ' as YYYY-MM-DD or a timestamp with timezone.');
    }
    const text = raw.trim();
    const dayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (dayMatch) {
      const y = Number(dayMatch[1]);
      const mo = Number(dayMatch[2]);
      const d = Number(dayMatch[3]);
      const dt = new Date(Date.UTC(y, mo - 1, d));
      if (y < 2000 || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
        throw Error('Enter ' + label + ' as a valid calendar day.');
      }
      return text;
    }
    return parseInstant(text, label, opts);
  }
  function optionalSteppedOut(raw, opts) {
    if (raw == null || raw === '') {
      return null;
    }
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      throw Error('Enter stepped-out details with since and why.');
    }
    const since = parseSince(raw.since, 'when the meter was stepped out', opts);
    if (raw.why == null || typeof raw.why === 'object') {
      throw Error('Enter why the meter was stepped out.');
    }
    const why = String(raw.why).trim();
    if (!why) {
      throw Error('Enter why the meter was stepped out.');
    }
    if (why.length > 240) {
      throw Error('Keep the stepped-out reason at 240 characters or less.');
    }
    return { since, why };
  }
  function intervalEnd(endAt) {
    return endAt == null ? Infinity : Date.parse(endAt);
  }
  function intervalOverlap(aStart, aEnd, bStart, bEnd) {
    return aStart < bEnd && bStart < aEnd;
  }
  function zoneList(zones) {
    if (Array.isArray(zones)) return zones.filter(Boolean);
    if (zones && typeof zones === 'object') return Object.values(zones).filter(Boolean);
    return [];
  }
  function zonesForBed(zones, gardenId, bedId) {
    const inGarden = zoneList(zones).filter(z => z.gardenId === gardenId);
    const serving = inGarden.filter(z => Array.isArray(z.beds) && z.beds.length > 0 && z.beds.includes(bedId));
    const unspecified = inGarden.filter(z => !Array.isArray(z.beds) || z.beds.length === 0);
    return { serving, unspecified };
  }
  function activePlacements(book) {
    const map = book?.probePlacements;
    if (!map || typeof map !== 'object') return [];
    const voids = book?.voids || {};
    return Object.values(map).filter(p => p && p.id && !voids[p.id]);
  }
  const DEEP_METER_DEPTH_IN = 12;
  const MARK_KINDS = ['full', 'refill'];
  function isDeepMeter(placement) {
    if (!placement || placement.depthIn == null || placement.depthIn === '') {
      return false;
    }
    const depth = decimal(placement.depthIn);
    return Number.isFinite(depth) && depth >= DEEP_METER_DEPTH_IN;
  }
  function isCalendarDay(text) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!m) {
      return false;
    }
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return y >= 2000 && dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }
  function normalizeDay(raw, timeZone = DEFAULT_TIME_ZONE) {
    if (raw instanceof Date) {
      const ms = raw.getTime();
      return Number.isFinite(ms) ? farmDayOf(ms, timeZone) : null;
    }
    if (typeof raw === 'number') {
      return Number.isFinite(raw) ? farmDayOf(raw, timeZone) : null;
    }
    if (typeof raw !== 'string') {
      return null;
    }
    const text = raw.trim();
    if (!text) {
      return null;
    }
    if (isCalendarDay(text)) {
      return text;
    }
    if (!TZ_SUFFIX_RE.test(text)) {
      return null;
    }
    const ms = Date.parse(text);
    if (!Number.isFinite(ms) || ms < Date.UTC(2000, 0, 1)) {
      return null;
    }
    return farmDayOf(ms, timeZone);
  }
  function parseMarkReading(raw) {
    if (raw == null || typeof raw === 'boolean' || typeof raw === 'object') {
      throw Error('Enter a sensor reading between 0 and 100%.');
    }
    if (typeof raw === 'string' && raw.trim() === '') {
      throw Error('Enter a sensor reading between 0 and 100%.');
    }
    const value = decimal(raw);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      throw Error('Enter a sensor reading between 0 and 100%.');
    }
    const rounded = Number(value.toFixed(4));
    return Object.is(rounded, -0) ? 0 : rounded;
  }
  function markEntryMs(at) {
    if (typeof at !== 'string') {
      return NaN;
    }
    const text = at.trim();
    if (!TZ_SUFFIX_RE.test(text)) {
      return NaN;
    }
    return Date.parse(text);
  }
  function readValidMark(raw, kind, timeZone) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return null;
    }
    if (raw.reading == null || typeof raw.reading === 'boolean' || typeof raw.reading === 'object') {
      return null;
    }
    if (typeof raw.reading === 'string' && raw.reading.trim() === '') {
      return null;
    }
    const reading = decimal(raw.reading);
    if (!Number.isFinite(reading) || reading < 0 || reading > 100) {
      return null;
    }
    const day = normalizeDay(raw.at, timeZone);
    if (!day) {
      return null;
    }
    const at = typeof raw.at === 'string' ? raw.at.trim() : day;
    const rounded = Number(reading.toFixed(4));
    return {
      kind,
      reading: Object.is(rounded, -0) ? 0 : rounded,
      at,
      day,
      ms: markEntryMs(at)
    };
  }
  function markEntriesOf(marks, timeZone = DEFAULT_TIME_ZONE) {
    if (!marks || typeof marks !== 'object' || Array.isArray(marks)) {
      return [];
    }
    const byKey = new Map();
    const put = entry => {
      if (!entry) {
        return;
      }
      const key = entry.kind + '|' + entry.day;
      const prev = byKey.get(key);
      if (!prev) {
        byKey.set(key, entry);
        return;
      }
      if (Number.isFinite(entry.ms) && Number.isFinite(prev.ms)) {
        if (entry.ms >= prev.ms) {
          byKey.set(key, entry);
        }
        return;
      }
      byKey.set(key, entry);
    };
    if (Array.isArray(marks.history)) {
      for (const item of marks.history) {
        if (!item || !MARK_KINDS.includes(item.kind)) {
          continue;
        }
        put(readValidMark(item, item.kind, timeZone));
      }
    }
    for (const kind of MARK_KINDS) {
      if (marks[kind] != null) {
        put(readValidMark(marks[kind], kind, timeZone));
      }
    }
    return [...byKey.values()].sort((a, b) =>
      a.day.localeCompare(b.day) || (a.kind === b.kind ? 0 : a.kind === 'full' ? -1 : 1)
    );
  }
  function activeMarksOn(entries, day) {
    let full = null;
    let refill = null;
    for (const e of entries) {
      if (e.day > day) {
        continue;
      }
      if (e.kind === 'full') {
        full = e;
      } else if (e.kind === 'refill') {
        refill = e;
      }
    }
    return { full, refill };
  }
  function assertMarkOrder(entries) {
    const days = [...new Set(entries.map(e => e.day))].sort();
    for (const d of days) {
      const { full, refill } = activeMarksOn(entries, d);
      if (full && refill && refill.reading >= full.reading) {
        throw Error('Refill mark must be lower than the full mark.');
      }
    }
  }
  function packMarks(entries) {
    if (!entries.length) {
      return null;
    }
    const sorted = entries.slice().sort((a, b) =>
      a.day.localeCompare(b.day) || (a.kind === b.kind ? 0 : a.kind === 'full' ? -1 : 1)
    );
    let latestFull = null;
    let latestRefill = null;
    for (const e of sorted) {
      if (e.kind === 'full') {
        latestFull = e;
      } else if (e.kind === 'refill') {
        latestRefill = e;
      }
    }
    const out = {};
    if (latestFull) {
      out.full = { reading: latestFull.reading, at: latestFull.at };
    }
    if (latestRefill) {
      out.refill = { reading: latestRefill.reading, at: latestRefill.at };
    }
    const latestCount = (latestFull ? 1 : 0) + (latestRefill ? 1 : 0);
    if (sorted.length > latestCount) {
      out.history = sorted.map(e => ({ kind: e.kind, reading: e.reading, at: e.at }));
    }
    return out;
  }
  function optionalMarks(raw, ctx = {}) {
    if (raw == null || raw === '') {
      return null;
    }
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      throw Error('Enter meter marks with full and refill readings.');
    }
    const tz = farmTimeZone(ctx.timeZone ?? ctx.plan);
    const byKey = new Map();
    const ingest = (item, kind) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw Error('Enter each meter mark with reading and date.');
      }
      const reading = parseMarkReading(item.reading);
      const at = parseSince(item.at, kind + ' mark date', ctx);
      const day = normalizeDay(at, tz);
      const entry = { kind, reading, at, day, ms: markEntryMs(at) };
      byKey.set(kind + '|' + day, entry);
    };
    if (raw.history !== undefined && raw.history !== null) {
      if (!Array.isArray(raw.history)) {
        throw Error('Meter mark history must be a list.');
      }
      for (const item of raw.history) {
        if (!item || typeof item !== 'object' || Array.isArray(item) || !MARK_KINDS.includes(item.kind)) {
          throw Error("Choose 'full' or 'refill' for each meter mark.");
        }
        ingest(item, item.kind);
      }
    }
    for (const kind of MARK_KINDS) {
      if (raw[kind] != null) {
        ingest(raw[kind], kind);
      }
    }
    const entries = [...byKey.values()].sort((a, b) =>
      a.day.localeCompare(b.day) || (a.kind === b.kind ? 0 : a.kind === 'full' ? -1 : 1)
    );
    assertMarkOrder(entries);
    return packMarks(entries);
  }
  /**
   * Record a full or refill mark on an active open probe placement (#801).
   * Redoing a mark on a later day keeps earlier marks in history so earlier days do not change.
   */
  function markMeter(book, placementId, kind, input, ctx = {}) {
    if (!MARK_KINDS.includes(kind)) {
      throw Error("Choose 'full' or 'refill' for a meter mark.");
    }
    const current = book || {};
    const prior = !current.voids?.[placementId] ? current.probePlacements?.[placementId] : null;
    if (!prior) {
      throw Error('The active probe placement could not be found.');
    }
    if (prior.endAt != null) {
      throw Error('Cannot mark a meter placement that has already ended.');
    }
    const reading = parseMarkReading(input?.reading);
    const at = parseSince(input?.at, kind + ' mark date', ctx);
    const tz = farmTimeZone(ctx.timeZone ?? ctx.plan);
    const day = normalizeDay(at, tz);
    const existing = markEntriesOf(prior.marks, tz);
    const byKey = new Map();
    for (const e of existing) {
      byKey.set(e.kind + '|' + e.day, e);
    }
    byKey.set(kind + '|' + day, { kind, reading, at, day, ms: markEntryMs(at) });
    const entries = [...byKey.values()].sort((a, b) =>
      a.day.localeCompare(b.day) || (a.kind === b.kind ? 0 : a.kind === 'full' ? -1 : 1)
    );
    assertMarkOrder(entries);
    const marks = packMarks(entries);
    const updated = { ...prior, marks };
    const nextBook = {
      ...current,
      probePlacements: { ...current.probePlacements, [prior.id]: updated }
    };
    return { book: nextBook, placement: updated, mark: { kind, reading, at }, undoBook: current };
  }
  /**
   * Meter scale bands on a given farm day for a crop depletion fraction p (#801 rule 2).
   * Returns { source: 'meter' | 'table', markedOn, pct(reading, held) } (with active full/refill when source is 'meter').
   * pct is held between 0 and 100, as a figure to show; held false gives it as it comes, for how far a reading moved.
   */
  function bandsFor(placement, day, p, opts = {}) {
    const fallback = { source: 'table', markedOn: null, pct: () => null };
    if (!placement || typeof placement !== 'object') {
      return fallback;
    }
    const pVal = decimal(p);
    if (!Number.isFinite(pVal) || pVal <= 0 || pVal > 1) {
      return fallback;
    }
    const tz = farmTimeZone(opts.timeZone ?? opts.plan);
    const targetDay = normalizeDay(day, tz);
    if (!targetDay) {
      return fallback;
    }
    const entries = markEntriesOf(placement.marks, tz);
    if (!entries.length) {
      return fallback;
    }
    const { full, refill } = activeMarksOn(entries, targetDay);
    if (!full || !refill || full.reading <= refill.reading) {
      return fallback;
    }
    const fullVal = full.reading;
    const refillVal = refill.reading;
    const span = fullVal - refillVal;
    const markedOn = full.day >= refill.day ? full.day : refill.day;
    function pct(reading, held = true) {
      if (reading == null || typeof reading === 'boolean' || typeof reading === 'object') {
        return null;
      }
      if (typeof reading === 'string' && reading.trim() === '') {
        return null;
      }
      const s = decimal(reading);
      if (!Number.isFinite(s)) {
        return null;
      }
      const raw = 100 - pVal * 100 * (fullVal - s) / span;
      const out = Number((held ? Math.max(0, Math.min(100, raw)) : raw).toFixed(6));
      return Object.is(out, -0) ? 0 : out;
    }
    return {
      source: 'meter',
      markedOn,
      full: fullVal,
      refill: refillVal,
      pct
    };
  }
  /** List active shallow meter placements still needing full and refill marks on day (deep meters >= 12 in are excluded). */
  function unmarked(book, day, opts = {}) {
    if (!book || typeof book !== 'object') {
      return [];
    }
    const tz = farmTimeZone(opts.timeZone ?? opts.plan);
    const hasDay = day !== undefined && day !== null;
    const targetDay = hasDay ? normalizeDay(day, tz) : null;
    if (hasDay && !targetDay) {
      return [];
    }
    const out = [];
    for (const p of activePlacements(book)) {
      if (isDeepMeter(p)) {
        continue;
      }
      if (targetDay) {
        const startDay = normalizeDay(p.startAt, tz);
        if (!startDay || startDay > targetDay) {
          continue;
        }
        if (p.endAt != null) {
          const endDay = normalizeDay(p.endAt, tz);
          if (!endDay || endDay <= targetDay) {
            continue;
          }
        }
        if (bandsFor(p, targetDay, 0.5, { timeZone: tz }).source === 'meter') {
          continue;
        }
      } else {
        if (p.endAt != null) {
          continue;
        }
        const entries = markEntriesOf(p.marks, tz);
        const latestDay = entries.length ? entries[entries.length - 1].day : null;
        if (latestDay && bandsFor(p, latestDay, 0.5, { timeZone: tz }).source === 'meter') {
          continue;
        }
      }
      out.push(p);
    }
    const spotRank = s => (s === 'door' ? 0 : s === 'middle' ? 1 : s === 'back' ? 2 : 3);
    out.sort((a, b) =>
      String(a.gardenId || '').localeCompare(String(b.gardenId || '')) ||
      String(a.bedId || '').localeCompare(String(b.bedId || '')) ||
      (spotRank(a.spot) - spotRank(b.spot)) ||
      String(a.id || '').localeCompare(String(b.id || ''))
    );
    return out;
  }
  function placementRecord(input, ctx = {}) {
    const data = input || {};
    const gateway = gatewayName(data.gateway);
    rejectHardwareSecret(gateway, 'gateway name');
    const gatewayId = data.gatewayId ? normalizeGatewayId(data.gatewayId) : gatewaySlug(gateway);
    const channel = canonicalChannel(data.channel);
    const probeId = normalizeProbeId(data.probeId);
    const gardenId = String(data.gardenId || '').trim();
    if (!gardenId) throw Error('Choose the garden where this probe is placed.');
    const gardens = ctx.gardens || ctx.plan?.gardens;
    if (Array.isArray(gardens) && !gardens.some(g => g.id === gardenId)) {
      throw Error('Choose a valid garden for this probe placement.');
    }
    const bedId = String(data.bedId || '').trim();
    if (!bedId) throw Error('Choose the bed where this probe is placed.');
    const beds = ctx.beds || ctx.plan?.beds;
    let bed = null;
    if (Array.isArray(beds)) {
      bed = beds.find(b => b.id === bedId);
      if (!bed || bed.active === false || bed.gardenId !== gardenId) {
        throw Error('Choose an active bed in this garden for this probe placement.');
      }
    }
    const bedLabel = String(bed?.bed || data.bedLabel || bedId).trim();
    const rawZoneId = data.zoneId == null ? '' : String(data.zoneId).trim();
    let zoneId = null;
    let zoneName = null;
    if (rawZoneId) {
      zoneId = rawZoneId;
      const hasZones = ctx.zones !== undefined || ctx.book != null;
      let zone = null;
      if (hasZones) {
        const list = zoneList(ctx.zones !== undefined ? ctx.zones : ctx.book?.zones);
        zone = list.find(z => z.id === zoneId);
        if (!zone || zone.gardenId !== gardenId) {
          throw Error('Choose an irrigation zone in this garden.');
        }
        if (Array.isArray(zone.beds) && zone.beds.length > 0 && !zone.beds.includes(bedId)) {
          throw Error('This irrigation zone serves other beds, not the selected bed.');
        }
      }
      zoneName = String(zone?.name || data.zoneName || zoneId).trim();
    }
    const spot = optionalSpot(data.spot);
    const at = optionalMapPoint(data.at);
    const atUpdatedAt = optionalMarkStamp(data.atUpdatedAt, 'map point time');
    const fromTopFt = optionalFeet(data.fromTopFt, bed);
    const fromTopAt = optionalMarkStamp(data.fromTopAt, 'time its spot was given');
    const steppedOut = optionalSteppedOut(data.steppedOut, ctx);
    const steppedOutAt = optionalMarkStamp(data.steppedOutAt, 'step-out time');
    const marks = optionalMarks(data.marks, ctx);
    const depthIn = optionalMeasure(data.depthIn, 'probe depth', 72);
    const distanceTapeIn = optionalMeasure(data.distanceTapeIn, 'distance from drip tape', 120);
    const startAt = parseInstant(data.startAt, 'placement start time', ctx);
    const endAt = data.endAt == null || data.endAt === '' ? null : parseInstant(data.endAt, 'placement end time', ctx);
    if (endAt !== null && Date.parse(endAt) <= Date.parse(startAt)) {
      throw Error('Placement end time must be after its start time.');
    }
    const reason = data.reason == null || data.reason === '' ? 'placed' : String(data.reason).trim();
    if (!REASONS.includes(reason)) {
      throw Error('Invalid placement reason.');
    }
    const priorPlacementId = data.priorPlacementId == null || data.priorPlacementId === '' ? null : String(data.priorPlacementId).trim();
    const note = optionalNote(data.note);
    const generated = typeof ctx.uid === 'function' ? String(ctx.uid()) : 'pl_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
    const id = data.id ? String(data.id).trim() : generated;
    rejectHardwareSecret(id, 'placement ID');
    return {
      id,
      gateway,
      gatewayId,
      channel,
      probeId,
      gardenId,
      bedId,
      bedLabel,
      zoneId,
      zoneName,
      spot,
      at,
      atUpdatedAt,
      fromTopFt,
      fromTopAt,
      steppedOut,
      steppedOutAt,
      marks,
      depthIn,
      distanceTapeIn,
      startAt,
      endAt,
      reason,
      priorPlacementId,
      note
    };
  }
  function overlapsAny(candidate, others) {
    const aStart = Date.parse(candidate.startAt);
    const aEnd = intervalEnd(candidate.endAt);
    for (const other of others) {
      if (other.id === candidate.id) continue;
      const bStart = Date.parse(other.startAt);
      const bEnd = intervalEnd(other.endAt);
      if (intervalOverlap(aStart, aEnd, bStart, bEnd)) return other;
    }
    return null;
  }
  function placeProbe(book, input, ctx = {}) {
    const current = book || {};
    const mergedCtx = { ...ctx, book: current, zones: ctx.zones !== undefined ? ctx.zones : current.zones };
    const rec = placementRecord({ ...input, reason: 'placed', priorPlacementId: null }, mergedCtx);
    const key = sourceKey(rec);
    const sameSource = activePlacements(current).filter(p => safeSourceKey(p) === key);
    if (overlapsAny(rec, sameSource)) {
      throw Error('This gateway and channel already has a placement covering that time. Move the probe, end the earlier placement, or relink the channel.');
    }
    if (sameSource.length && !ctx.allowReuse) {
      const sameProbe = rec.probeId !== null && sameSource.every(p => p.probeId === rec.probeId);
      if (!sameProbe) {
        throw Error('This gateway and channel was already used. Move the active probe or explicitly relink the channel.');
      }
    }
    const nextBook = {
      ...current,
      probePlacements: { ...current.probePlacements, [rec.id]: rec }
    };
    const undoBook = {
      ...nextBook,
      voids: { ...current.voids, [rec.id]: true }
    };
    return { book: nextBook, placed: rec, undoBook };
  }
  function moveProbe(book, placementId, nextInput, ctx = {}) {
    const current = book || {};
    const prior = !current.voids?.[placementId] ? current.probePlacements?.[placementId] : null;
    if (!prior) {
      throw Error('The active probe placement could not be found.');
    }
    if (prior.endAt != null) {
      throw Error('This probe placement has already ended.');
    }
    const moveAt = parseInstant(nextInput?.startAt ?? nextInput?.moveAt, 'move time', ctx);
    if (Date.parse(moveAt) <= Date.parse(prior.startAt)) {
      throw Error('Move time must be after the current placement started.');
    }
    const ended = { ...prior, endAt: moveAt };
    const mergedCtx = { ...ctx, book: current, zones: ctx.zones !== undefined ? ctx.zones : current.zones };
    const placed = placementRecord({
      gardenId: nextInput?.gardenId ?? prior.gardenId,
      bedId: nextInput?.bedId,
      zoneId: nextInput?.zoneId ?? null,
      spot: nextInput?.spot ?? null,
      at: nextInput?.at ?? null,
      atUpdatedAt: null,
      fromTopFt: nextInput?.fromTopFt ?? null,
      fromTopAt: nextInput?.fromTopAt ?? null,
      steppedOut: null,
      steppedOutAt: null,
      marks: null,
      depthIn: nextInput?.depthIn ?? null,
      distanceTapeIn: nextInput?.distanceTapeIn ?? null,
      note: nextInput?.note ?? null,
      gateway: prior.gateway,
      gatewayId: prior.gatewayId,
      channel: prior.channel,
      probeId: nextInput?.probeId !== undefined ? nextInput.probeId : prior.probeId,
      startAt: moveAt,
      endAt: null,
      reason: 'moved',
      priorPlacementId: prior.id
    }, mergedCtx);
    const key = safeSourceKey(prior);
    const others = activePlacements(current).filter(p => p.id !== prior.id && safeSourceKey(p) === key);
    if (overlapsAny(ended, others) || overlapsAny(placed, others)) {
      throw Error('Moving this probe would overlap another saved placement on this channel.');
    }
    const placements = { ...current.probePlacements, [prior.id]: ended, [placed.id]: placed };
    const nextBook = { ...current, probePlacements: placements };
    const undoBook = {
      ...current,
      probePlacements: { ...placements, [prior.id]: prior },
      voids: { ...current.voids, [placed.id]: true }
    };
    return { book: nextBook, previous: ended, placed, undoBook };
  }
  function endPlacement(book, placementId, endAtRaw, ctx = {}) {
    const current = book || {};
    const prior = !current.voids?.[placementId] ? current.probePlacements?.[placementId] : null;
    if (!prior) {
      throw Error('The active probe placement could not be found.');
    }
    if (prior.endAt != null) {
      throw Error('This probe placement has already ended.');
    }
    const endAt = parseInstant(endAtRaw, 'end time', ctx);
    if (Date.parse(endAt) <= Date.parse(prior.startAt)) {
      throw Error('End time must be after the placement started.');
    }
    const ended = { ...prior, endAt };
    const key = safeSourceKey(prior);
    const others = activePlacements(current).filter(p => p.id !== prior.id && safeSourceKey(p) === key);
    if (overlapsAny(ended, others)) {
      throw Error('Ending this placement at that time overlaps another placement on this channel.');
    }
    const nextBook = {
      ...current,
      probePlacements: { ...current.probePlacements, [prior.id]: ended }
    };
    return { book: nextBook, ended, undoBook: current };
  }
  function relinkChannel(book, input, ctx = {}) {
    if (ctx.confirmed === false) {
      throw Error('Confirm relinking this channel before saving.');
    }
    const current = book || {};
    const mergedCtx = { ...ctx, book: current, zones: ctx.zones !== undefined ? ctx.zones : current.zones };
    const placed = placementRecord({ ...input, reason: 'relinked', priorPlacementId: null }, mergedCtx);
    const key = sourceKey(placed);
    const sameSource = activePlacements(current).filter(p => safeSourceKey(p) === key);
    const open = sameSource.filter(p => p.endAt == null);
    if (open.length > 1) {
      throw Error('Resolve overlapping placements on this channel before relinking it.');
    }
    let closedPrior = null;
    let others = sameSource;
    if (open.length === 1) {
      if (!ctx.replaceActive) {
        throw Error('This channel already has an active placement. End it first or confirm replacing it.');
      }
      const openPrior = open[0];
      if (Date.parse(placed.startAt) <= Date.parse(openPrior.startAt)) {
        throw Error('The relinked placement must start after the current placement began.');
      }
      closedPrior = { ...openPrior, endAt: placed.startAt };
      others = sameSource.filter(p => p.id !== openPrior.id);
      if (overlapsAny(closedPrior, others)) {
        throw Error('Closing the current placement at that time overlaps another placement.');
      }
    }
    if (overlapsAny(placed, others)) {
      throw Error('This relinked placement overlaps another saved placement on this channel.');
    }
    const placements = { ...current.probePlacements, [placed.id]: placed };
    if (closedPrior) placements[closedPrior.id] = closedPrior;
    const nextBook = { ...current, probePlacements: placements };
    const undoPlacements = { ...placements };
    if (closedPrior) undoPlacements[closedPrior.id] = open[0];
    const undoBook = {
      ...current,
      probePlacements: undoPlacements,
      voids: { ...current.voids, [placed.id]: true }
    };
    return { book: nextBook, placed, previous: closedPrior, undoBook };
  }
  /** Resolve the irrigation zone serving a placement from its bed (and garden). */
  function zoneOfPlacement(placement, bookOrZones) {
    if (!placement || !placement.gardenId || !placement.bedId) {
      return null;
    }
    const rawZones = Array.isArray(bookOrZones)
      ? bookOrZones
      : (bookOrZones && bookOrZones.zones !== undefined ? bookOrZones.zones : bookOrZones);
    const { serving, unspecified } = zonesForBed(rawZones, placement.gardenId, placement.bedId);
    if (serving.length === 1) {
      return serving[0];
    }
    if (serving.length > 1) {
      if (placement.zoneId) {
        return serving.find(z => z.id === placement.zoneId) || null;
      }
      return null;
    }
    if (placement.zoneId) {
      const explicit = zoneList(rawZones).find(z => z.id === placement.zoneId && z.gardenId === placement.gardenId);
      if (explicit) {
        return explicit;
      }
    }
    if (unspecified.length === 1) {
      return unspecified[0];
    }
    return null;
  }
  function optionalMarkStamp(raw, what) {
    if (raw == null || raw === '') {
      return null;
    }
    const text = String(raw).trim();
    const ms = Date.parse(text);
    if (!Number.isFinite(ms)) {
      throw Error('Enter a valid ' + what + '.');
    }
    return new Date(ms).toISOString();
  }
  function markStamp(previousStamp, raw) {
    const text = raw == null || raw === '' ? new Date().toISOString() : String(raw).trim();
    const ms = Date.parse(text);
    if (!Number.isFinite(ms)) {
      throw Error('Enter a valid timestamp.');
    }
    const prevMs = typeof previousStamp === 'string' ? Date.parse(previousStamp) : NaN;
    const nextMs = Number.isFinite(prevMs) && prevMs >= ms ? prevMs + 1 : ms;
    return new Date(nextMs).toISOString();
  }
  /** Set or clear a map point ({ x, y }, or null for unknown) on an active open probe placement. */
  function placeOnMap(book, placementId, at, ctx = {}) {
    const current = book || {};
    const prior = !current.voids?.[placementId] ? current.probePlacements?.[placementId] : null;
    if (!prior) {
      throw Error('The active probe placement could not be found.');
    }
    if (prior.endAt != null) {
      throw Error('This probe placement has already ended.');
    }
    const point = optionalMapPoint(at);
    const atUpdatedAt = markStamp(prior.atUpdatedAt, ctx.now);
    const updated = { ...prior, at: point, atUpdatedAt };
    const nextBook = {
      ...current,
      probePlacements: { ...current.probePlacements, [prior.id]: updated }
    };
    return { book: nextBook, placement: updated, undoBook: current };
  }
  /** Say where along its bed a standing meter is. Its history goes on: the meter is not moved by it. */
  function placeAlong(book, placementId, ft, ctx = {}) {
    const current = book || {};
    const prior = !current.voids?.[placementId] ? current.probePlacements?.[placementId] : null;
    if (!prior || prior.endAt != null) throw Error('That meter doesn’t stand there any more.');
    const beds = ctx.beds || ctx.plan?.beds || [];
    const fromTopFt = optionalFeet(ft, beds.find(b => b.id === prior.bedId));
    const updated = { ...prior, fromTopFt, fromTopAt: markStamp(prior.fromTopAt, ctx.now) };
    return { book: { ...current, probePlacements: { ...current.probePlacements, [prior.id]: updated } }, placement: updated, undoBook: current };
  }
  const METER_SIDES = ['above', 'below'];
  function isSteppedOut(placement) {
    return Boolean(placement && placement.steppedOut && typeof placement.steppedOut.since === 'string' && placement.steppedOut.since.trim() !== '');
  }
  /**
   * Whether the grower's walk soil feel disagrees with a meter. Where the meter stands well 'above' or 'below' the others on its crop, the
   * hand says which of them is wrong: dry soil by the high one, damp soil by the low one. Else its own reading is held against its lines:
   * damp under the dry line, or dry at full.
   */
  function soilDisagreesWithMeter(feel, meter) {
    const feltDamp = feel === 'moist' || feel === 'wet' || feel === 'soggy';
    const feltDry = feel === 'dry';
    if ((!feltDamp && !feltDry) || !meter || typeof meter !== 'object' || Array.isArray(meter)) {
      return null;
    }
    if (METER_SIDES.includes(meter.side)) {
      return (meter.side === 'above') === feltDry ? 'Felt ' + feel + ' where the meter read well ' + meter.side + ' the others' : null;
    }
    const val = decimal(meter.value);
    const pctFull = decimal(meter.pctFull);
    const dryLine = decimal(meter.dryLine);
    const fullLine = decimal(meter.fullLine);
    const ratio = decimal(meter.ratio);
    const hasNumericBounds = Number.isFinite(dryLine) && Number.isFinite(fullLine);
    if (hasNumericBounds && dryLine >= fullLine) {
      return null;
    }
    let underDryLine = meter.underDryLine === true || meter.feel === 'dry';
    if (!underDryLine && Number.isFinite(ratio)) {
      underDryLine = ratio < 0.8;
    }
    if (!underDryLine && Number.isFinite(val) && Number.isFinite(dryLine)) {
      underDryLine = val < dryLine;
    }
    if (!underDryLine && Number.isFinite(pctFull) && Number.isFinite(dryLine)) {
      underDryLine = pctFull < dryLine;
    }
    let readsFull = meter.full === true || meter.feel === 'wet' || meter.feel === 'soggy' || meter.feel === 'full';
    if (!readsFull && Number.isFinite(ratio)) {
      readsFull = ratio >= 0.95;
    }
    if (!readsFull && Number.isFinite(val) && Number.isFinite(fullLine)) {
      readsFull = val >= fullLine;
    }
    if (!readsFull && Number.isFinite(pctFull)) {
      const fullAt = Number.isFinite(fullLine) ? fullLine : 95;
      readsFull = pctFull >= fullAt;
    }
    if (underDryLine && readsFull) {
      return null;
    }
    if (feltDamp && underDryLine) {
      return 'Felt ' + feel + ' where the meter read under its dry line';
    }
    if (feltDry && readsFull) {
      return 'Felt dry where the meter read full';
    }
    return null;
  }
  /** Mark an active open probe placement as stepped out until reseated. */
  function stepOutProbe(book, placementId, details, ctx = {}) {
    const current = book || {};
    const prior = !current.voids?.[placementId] ? current.probePlacements?.[placementId] : null;
    if (!prior) {
      throw Error('The active probe placement could not be found.');
    }
    if (prior.endAt != null) {
      throw Error('This probe placement has already ended.');
    }
    const steppedOut = optionalSteppedOut(details, ctx);
    if (!steppedOut) {
      throw Error('Enter stepped-out details with since and why.');
    }
    const steppedOutAt = markStamp(prior.steppedOutAt, ctx.now);
    const updated = { ...prior, steppedOut, steppedOutAt };
    const nextBook = {
      ...current,
      probePlacements: { ...current.probePlacements, [prior.id]: updated }
    };
    return { book: nextBook, placement: updated, undoBook: current };
  }
  /** Mark a stepped-out active open probe placement as reseated. */
  function reseatProbe(book, placementId, ctx = {}) {
    const current = book || {};
    const prior = !current.voids?.[placementId] ? current.probePlacements?.[placementId] : null;
    if (!prior) {
      throw Error('The active probe placement could not be found.');
    }
    if (prior.endAt != null) {
      throw Error('This probe placement has already ended.');
    }
    const steppedOutAt = markStamp(prior.steppedOutAt, ctx.now);
    const updated = { ...prior, steppedOut: null, steppedOutAt };
    const nextBook = {
      ...current,
      probePlacements: { ...current.probePlacements, [prior.id]: updated }
    };
    return { book: nextBook, placement: updated, undoBook: current };
  }
  /** Step out any active open meter in (bedId, spot) whose reading disagrees with the walk's soil feel. */
  function stepOutFromSoil(book, input, ctx = {}) {
    const current = book || {};
    const data = input || {};
    const bedId = String(data.bedId || '').trim();
    const spot = data.spot == null ? '' : String(data.spot).trim();
    const gardenId = String(data.gardenId || '').trim();
    if (!bedId || !SPOTS.includes(spot) || !data.meter) {
      return { book: current, steppedOut: [] };
    }
    const matches = activePlacements(current).filter(p =>
      p.endAt == null &&
      p.bedId === bedId &&
      p.spot === spot &&
      (!gardenId || p.gardenId === gardenId) &&
      !isSteppedOut(p)
    );
    let nextBook = current;
    const steppedOut = [];
    for (const p of matches) {
      const reading = typeof data.meter === 'function' ? data.meter(p) : data.meter;
      const why = soilDisagreesWithMeter(data.feel, reading);
      if (!why) {
        continue;
      }
      const res = stepOutProbe(nextBook, p.id, { since: data.since, why }, ctx);
      nextBook = res.book;
      steppedOut.push(res.placement);
    }
    return { book: nextBook, steppedOut };
  }
  /**
   * The job to reseat the soil meter ticked, or its tick taken off. Ticked, a meter set aside at that spot counts again, whatever a squeeze
   * says since. Taken off, it is set aside as it was, by the squeeze the job came from: { feel, side, since }. A meter put there since was
   * never set aside, and is left alone.
   */
  function reseatFromJob(book, { gardenId, bedId, spot }, done, squeeze, ctx = {}) {
    const there = activePlacements(book).filter(p => p.endAt == null && p.gardenId === gardenId && p.bedId === bedId && p.spot === spot);
    if (done) {
      return there.filter(isSteppedOut).reduce((next, p) => reseatProbe(next, p.id, ctx).book, book);
    }
    const why = squeeze && soilDisagreesWithMeter(squeeze.feel, { side: squeeze.side });
    return there.filter(p => why && !isSteppedOut(p) && p.steppedOutAt)
      .reduce((next, p) => stepOutProbe(next, p.id, { since: squeeze.since, why }, ctx).book, book);
  }
  function placementConflicts(placements) {
    const list = Array.isArray(placements) ? placements.filter(Boolean) : activePlacements(placements);
    const bySource = new Map();
    for (const p of list) {
      const key = safeSourceKey(p);
      if (!key) continue;
      if (!bySource.has(key)) bySource.set(key, []);
      bySource.get(key).push(p);
    }
    const out = [];
    for (const [key, group] of bySource) {
      group.sort((a, b) => String(a.startAt || '').localeCompare(String(b.startAt || '')) || String(a.id).localeCompare(String(b.id)));
      for (let i = 0; i < group.length; i++) {
        const a = group[i];
        const aStart = Date.parse(a.startAt);
        const aEnd = intervalEnd(a.endAt);
        if (!Number.isFinite(aStart) || (!Number.isFinite(aEnd) && aEnd !== Infinity) || aEnd <= aStart) continue;
        for (let j = i + 1; j < group.length; j++) {
          const b = group[j];
          const bStart = Date.parse(b.startAt);
          const bEnd = intervalEnd(b.endAt);
          if (!Number.isFinite(bStart) || (!Number.isFinite(bEnd) && bEnd !== Infinity) || bEnd <= bStart) continue;
          if (!intervalOverlap(aStart, aEnd, bStart, bEnd)) continue;
          const overlapEnd = Math.min(aEnd, bEnd);
          out.push({
            sourceKey: key,
            a,
            b,
            overlapStart: new Date(Math.max(aStart, bStart)).toISOString(),
            overlapEnd: overlapEnd === Infinity ? null : new Date(overlapEnd).toISOString()
          });
        }
      }
    }
    return out;
  }
  function resolvePlacement(placements, source, observedAt) {
    const list = Array.isArray(placements) ? placements.filter(Boolean) : activePlacements(placements);
    const when = observedAt !== undefined ? observedAt : (source?.observedAt !== undefined ? source.observedAt : source?.at);
    const whenText = typeof when === 'string' ? when.trim() : '';
    const obsMs = whenText && TZ_SUFFIX_RE.test(whenText) ? Date.parse(whenText) : NaN;
    if (!Number.isFinite(obsMs) || !source?.channel) {
      return { status: 'unplaced', placement: null, matches: [] };
    }
    const key = safeSourceKey(source);
    if (!key) return { status: 'unplaced', placement: null, matches: [] };
    const matches = [];
    for (const p of list) {
      if (safeSourceKey(p) !== key) continue;
      const startMs = Date.parse(p.startAt);
      const endMs = intervalEnd(p.endAt);
      if (!Number.isFinite(startMs) || (!Number.isFinite(endMs) && endMs !== Infinity) || endMs <= startMs) continue;
      if (obsMs >= startMs && obsMs < endMs) matches.push(p);
    }
    if (!matches.length) {
      return { status: 'unplaced', placement: null, matches: [] };
    }
    if (matches.length > 1) {
      return { status: 'conflict', reason: 'overlap', placement: null, matches };
    }
    if (source.gardenId && matches[0].gardenId !== source.gardenId) {
      return { status: 'conflict', reason: 'garden-mismatch', placement: null, matches };
    }
    return { status: 'matched', placement: matches[0], matches };
  }
  function attributeReadings(readings, placements) {
    return (readings || []).map(reading => ({
      reading,
      ...resolvePlacement(placements, reading, reading?.observedAt !== undefined ? reading.observedAt : reading?.at)
    }));
  }
  function placementBoundaries(placements, source) {
    const list = Array.isArray(placements) ? placements.filter(Boolean) : activePlacements(placements);
    const key = safeSourceKey(source);
    if (!key) return [];
    const seen = new Set();
    for (const p of list) {
      if (safeSourceKey(p) !== key) continue;
      const sMs = Date.parse(p.startAt);
      if (Number.isFinite(sMs)) seen.add(new Date(sMs).toISOString());
      if (p.endAt != null) {
        const eMs = Date.parse(p.endAt);
        if (Number.isFinite(eMs)) seen.add(new Date(eMs).toISOString());
      }
    }
    return [...seen].sort((a, b) => Date.parse(a) - Date.parse(b));
  }
  function describePlacement(placement, plan, book) {
    if (!placement) return null;
    const gardens = Array.isArray(plan?.gardens) ? plan.gardens : [];
    const beds = Array.isArray(plan?.beds) ? plan.beds : [];
    const zones = book?.zones || plan?.lrfNext?.waterFeed?.zones || {};
    const garden = gardens.find(g => g.id === placement.gardenId);
    const gardenRemoved = gardens.length > 0 && !garden;
    const gardenName = garden?.name || (gardenRemoved ? 'Former garden' : placement.gardenId);
    const bed = beds.find(b => b.id === placement.bedId);
    const bedRemoved = !bed || bed.active === false;
    const bedName = String(bed?.bed || placement.bedLabel || placement.bedId);
    const bedDisplay = bedRemoved ? bedName + ' (removed)' : bedName;
    let zoneName = null;
    let zoneRemoved = false;
    let zoneDisplay = 'No zone linked';
    if (placement.zoneId) {
      const zone = zones[placement.zoneId];
      zoneRemoved = !zone;
      zoneName = String(zone?.name || placement.zoneName || placement.zoneId);
      zoneDisplay = zoneRemoved ? zoneName + ' (removed)' : zoneName;
    }
    const parts = [];
    if (placement.depthIn != null) parts.push(placement.depthIn + ' in deep');
    if (placement.distanceTapeIn != null) parts.push(placement.distanceTapeIn + ' in from drip tape');
    const spot = typeof placement.spot === 'string' && SPOTS.includes(placement.spot) ? placement.spot : null;
    const at = placement.at && typeof placement.at === 'object' && Number.isFinite(placement.at.x) && Number.isFinite(placement.at.y)
      ? { x: placement.at.x, y: placement.at.y }
      : null;
    const steppedOut = isSteppedOut(placement)
      ? { since: placement.steppedOut.since, why: String(placement.steppedOut.why || '') }
      : null;
    return {
      gardenName,
      gardenRemoved,
      bedName,
      bedRemoved,
      bedDisplay,
      zoneName,
      zoneRemoved,
      zoneDisplay,
      spot,
      at,
      steppedOut,
      geometry: parts.join(' · ')
    };
  }
  const HEALTH_DEFAULTS = Object.freeze({
    cadenceSeconds: 900,
    jitterSeconds: 300,
    moistureJump: 15,
    ecJump: 1.0,
    tempJump: 18,
    maxJumpWindowSeconds: 10800,
    minFlatlineSamples: 8,
    minFlatlineHours: 12,
    contextFlatlineSamples: 6,
    contextFlatlineHours: 6
  });
  function formatBattery(battery) {
    const raw = battery && typeof battery === 'object' ? battery.value : null;
    const val = decimal(raw);
    const unitRaw = battery && typeof battery.unit === 'string'
      ? battery.unit.trim().normalize('NFKC').replace(/[º°]/g, '').toLowerCase()
      : null;
    if (!battery || typeof battery !== 'object' || !Number.isFinite(val) || val < 0 || unitRaw == null) {
      return { status: 'unknown', low: false, value: null, unit: null, observedAt: null, label: 'Battery Unknown' };
    }
    let unit = null;
    if (unitRaw === 'v' && val <= 20) unit = 'V';
    else if (unitRaw === '%' && val <= 100) unit = '%';
    else if (unitRaw === '' && Number.isInteger(val) && val <= 6) unit = '';
    if (unit == null) {
      return { status: 'unknown', low: false, value: null, unit: null, observedAt: null, label: 'Battery Unknown' };
    }
    const rounded = Number(val.toFixed(6));
    const hasObs = typeof battery.observedAt === 'string' && TZ_SUFFIX_RE.test(battery.observedAt.trim());
    const obsMs = hasObs ? Date.parse(battery.observedAt.trim()) : NaN;
    const observedAt = Number.isFinite(obsMs) ? new Date(obsMs).toISOString() : null;
    let low = false;
    let label = '';
    if (unit === 'V') {
      low = rounded <= 1.2;
      label = 'Battery ' + rounded + ' V' + (low ? ' (low)' : '');
    } else if (unit === '%') {
      low = rounded <= 15;
      label = 'Battery ' + rounded + '%' + (low ? ' (low)' : '');
    } else {
      low = rounded <= 1;
      label = 'Battery level ' + rounded + (low ? ' (low)' : '');
    }
    return {
      status: low ? 'low' : 'ok',
      low,
      value: rounded,
      unit,
      observedAt,
      label
    };
  }
  function parseBoundedStampMs(raw, nowMs) {
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text || !TZ_SUFFIX_RE.test(text)) return NaN;
    const ms = Date.parse(text);
    if (!Number.isFinite(ms) || ms <= 0 || ms > nowMs + 60000) return NaN;
    return ms;
  }
  function normalizeWaterings(input) {
    const book = input?.book || input?.plan?.lrfNext?.waterFeed || null;
    const voids = book?.voids || {};
    const items = [];
    if (Array.isArray(input?.waterings)) {
      for (const entry of input.waterings) {
        if (!entry) continue;
        const row = entry.chosen || entry;
        if (entry.voided || voids[row?.id]) continue;
        const startMs = row?.at && TZ_SUFFIX_RE.test(String(row.at).trim()) ? Date.parse(String(row.at).trim()) : Date.parse(String(row?.at || ''));
        if (!Number.isFinite(startMs)) continue;
        const rawElapsed = entry.elapsed ?? row?.elapsed;
        const elapsedNum = Number(rawElapsed);
        const elapsed = Number.isFinite(elapsedNum) && elapsedNum > 0 ? elapsedNum : 30;
        const status = row?.status || 'Completed';
        const workConflict = Boolean(entry.workConflict);
        if (status === 'Skipped' && !workConflict) continue;
        items.push({
          startMs,
          endMs: startMs + Math.max(15, elapsed) * 60000,
          gardenId: row?.gardenId || null,
          zoneId: row?.zoneId || null,
          beds: Array.isArray(row?.beds) ? row.beds : [],
          status,
          workConflict
        });
      }
      return items;
    }
    const reportsObj = book?.reports;
    if (!reportsObj || typeof reportsObj !== 'object') return items;
    const byJob = new Map();
    for (const r of Object.values(reportsObj)) {
      if (!r || !r.id || voids[r.id] || r.kind !== 'run') continue;
      const key = r.job || r.id;
      if (!byJob.has(key)) byJob.set(key, []);
      byJob.get(key).push(r);
    }
    for (const group of byJob.values()) {
      const nonSkipped = group.filter(r => r.status !== 'Skipped');
      const hasSkipped = group.some(r => r.status === 'Skipped');
      if (!nonSkipped.length) continue;
      const latest = group.slice().sort((a, b) => String(b.entered || b.at || '').localeCompare(String(a.entered || a.at || '')))[0];
      const stamps = new Set(group.map(r => r.at).filter(Boolean));
      const zones = new Set(group.map(r => r.zoneId || ''));
      const workConflict = hasSkipped || stamps.size > 1 || zones.size > 1;
      const startMs = Date.parse(String(latest?.at || ''));
      if (!Number.isFinite(startMs)) continue;
      const elapsedNum = Number(latest?.elapsed);
      const elapsed = Number.isFinite(elapsedNum) && elapsedNum > 0 ? elapsedNum : 30;
      items.push({
        startMs,
        endMs: startMs + Math.max(15, elapsed) * 60000,
        gardenId: latest?.gardenId || null,
        zoneId: latest?.zoneId || null,
        beds: Array.isArray(latest?.beds) ? latest.beds : [],
        status: latest?.status || 'Completed',
        workConflict
      });
    }
    return items;
  }
  function wateringMatchesProbe(run, placementRes, gardenId) {
    if (placementRes && placementRes.status === 'matched') {
      const p = placementRes.placement;
      if (run.zoneId && p.zoneId) return run.zoneId === p.zoneId;
      if (Array.isArray(run.beds) && run.beds.length > 0 && p.bedId) return run.beds.includes(p.bedId);
      return Boolean(run.gardenId && run.gardenId === p.gardenId);
    }
    if (gardenId) return Boolean(run.gardenId && run.gardenId === gardenId);
    return false;
  }
  function evaluateWateringJump(runs, prevMs, currMs, placementRes, gardenId) {
    let matched = false;
    let conflicting = false;
    for (const run of runs) {
      if (!wateringMatchesProbe(run, placementRes, gardenId)) continue;
      const inWindow = run.startMs <= currMs && run.endMs >= prevMs - 30 * 60000 && currMs - run.startMs <= 6 * 3600000;
      if (!inWindow) continue;
      if (run.workConflict) conflicting = true;
      else matched = true;
    }
    return { matched, conflicting };
  }
  function resolveRainContext(input, effectiveGardenId, prevMs, currMs) {
    let isCovered = null;
    if (typeof input?.covered === 'boolean') {
      isCovered = input.covered;
    } else if (effectiveGardenId && Array.isArray(input?.plan?.gardens)) {
      const garden = input.plan.gardens.find(g => g && g.id === effectiveGardenId);
      if (garden) {
        const gType = String(garden.type || '');
        if (/tunnel|greenhouse|house|indoor|hoop/i.test(gType)) isCovered = true;
        else if (gType.toLowerCase() === 'field') isCovered = false;
      }
    }
    const rain = input?.rain;
    if (rain === true || rain?.occurred === true) {
      return { isCovered, rainState: 'occurred' };
    }
    if (Array.isArray(rain)) {
      const hit = rain.some(ev => {
        if (!ev) return false;
        const start = Date.parse(String(ev.startAt ?? ev.at ?? ''));
        const end = ev.endAt != null ? Date.parse(String(ev.endAt)) : start;
        if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
        return start <= currMs && end >= prevMs - 30 * 60000;
      });
      return { isCovered, rainState: hit ? 'occurred' : 'ruled-out' };
    }
    if (rain === false || rain?.occurred === false || isCovered === true) {
      return { isCovered, rainState: 'ruled-out' };
    }
    return { isCovered, rainState: 'unknown' };
  }
  function seriesForMetric(readings, kind) {
    const byObs = new Map();
    for (const r of readings) {
      if (r.kind !== kind) continue;
      byObs.set(r.obsMs, r);
    }
    return [...byObs.values()].sort((a, b) => a.obsMs - b.obsMs);
  }
  function optionLimit(raw, fallback, allowZero = false) {
    const value = decimal(raw);
    if (!Number.isFinite(value)) {
      return fallback;
    }
    if (allowZero ? value < 0 : value <= 0) {
      return fallback;
    }
    return value;
  }
  function probeHealth(input) {
    const opts = input || {};
    const nowMs = Number.isFinite(opts.now) ? opts.now : Date.now();
    const cadenceSeconds = optionLimit(opts.cadenceSeconds, HEALTH_DEFAULTS.cadenceSeconds);
    const defaultJitter = Math.min(900, Math.max(180, Math.round(cadenceSeconds / 3)));
    const jitterSeconds = optionLimit(opts.jitterSeconds, defaultJitter, true);
    const staleAfterSeconds = optionLimit(opts.staleAfterSeconds, cadenceSeconds + jitterSeconds);
    let srcObj = opts.source || null;
    if (!srcObj && Array.isArray(opts.readings)) {
      srcObj = opts.readings.find(r => Boolean(safeSourceKey(r))) || null;
    }
    const srcKey = safeSourceKey(srcObj);
    const normalized = [];
    for (const r of (opts.readings || [])) {
      if (!r || typeof r !== 'object') continue;
      const rKey = safeSourceKey(r);
      if (srcKey && rKey && rKey !== srcKey) continue;
      if (srcKey && !rKey) continue;
      const kind = r.kind || r.metric;
      const value = decimal(r.value);
      if (!metrics[kind] || !Number.isFinite(value)) continue;
      const rawObs = r.observedAt !== undefined ? r.observedAt : r.at;
      const obsMs = parseBoundedStampMs(rawObs, nowMs);
      if (!Number.isFinite(obsMs)) continue;
      const colMs = r.collectedAt != null ? parseBoundedStampMs(r.collectedAt, nowMs) : NaN;
      const capture = r.capture === 'backfill' ? 'backfill' : 'live';
      normalized.push({ kind, value, obsMs, colMs, capture, gardenId: r.gardenId || null });
    }
    normalized.sort((a, b) => a.obsMs - b.obsMs);
    const cs = opts.channelStatus || null;
    let lastObservedMs = NaN;
    let lastLiveObservedMs = NaN;
    let lastCollectedMs = NaN;
    for (const r of normalized) {
      if (!Number.isFinite(lastObservedMs) || r.obsMs > lastObservedMs) lastObservedMs = r.obsMs;
      if (r.capture !== 'backfill' && (!Number.isFinite(lastLiveObservedMs) || r.obsMs > lastLiveObservedMs)) {
        lastLiveObservedMs = r.obsMs;
      }
      if (Number.isFinite(r.colMs) && (!Number.isFinite(lastCollectedMs) || r.colMs > lastCollectedMs)) {
        lastCollectedMs = r.colMs;
      }
    }
    if (cs) {
      const csObs = parseBoundedStampMs(cs.lastObservedAt, nowMs);
      const csLive = parseBoundedStampMs(cs.lastLiveObservedAt, nowMs);
      const csCol = parseBoundedStampMs(cs.lastCollectedAt, nowMs);
      if (Number.isFinite(csObs) && (!Number.isFinite(lastObservedMs) || csObs > lastObservedMs)) lastObservedMs = csObs;
      if (Number.isFinite(csLive) && (!Number.isFinite(lastLiveObservedMs) || csLive > lastLiveObservedMs)) lastLiveObservedMs = csLive;
      if (Number.isFinite(csCol) && (!Number.isFinite(lastCollectedMs) || csCol > lastCollectedMs)) lastCollectedMs = csCol;
    }
    let freshnessStatus = 'unknown';
    let freshnessLabel = 'Unknown';
    let ageSeconds = null;
    let lateArrival = false;
    let backfillOnly = false;
    if (Number.isFinite(lastLiveObservedMs)) {
      ageSeconds = Math.max(0, Math.round((nowMs - lastLiveObservedMs) / 1000));
      lateArrival = Number.isFinite(lastCollectedMs) && (lastCollectedMs - lastLiveObservedMs > staleAfterSeconds * 1000);
      if (ageSeconds > staleAfterSeconds) {
        freshnessStatus = 'stale';
        freshnessLabel = lateArrival ? 'Stale (late arrival)' : 'Stale';
      } else {
        freshnessStatus = 'fresh';
        freshnessLabel = 'Fresh';
      }
    } else if (Number.isFinite(lastObservedMs)) {
      ageSeconds = Math.max(0, Math.round((nowMs - lastObservedMs) / 1000));
      lateArrival = Number.isFinite(lastCollectedMs) && (lastCollectedMs - lastObservedMs > staleAfterSeconds * 1000);
      freshnessStatus = 'stale';
      freshnessLabel = 'Stale (backfill only)';
      backfillOnly = true;
    }
    const freshness = {
      status: freshnessStatus,
      label: freshnessLabel,
      ageSeconds,
      staleAfterSeconds,
      cadenceSeconds,
      jitterSeconds,
      lateArrival,
      backfillOnly
    };
    const batteryInput = opts.battery !== undefined ? opts.battery : (cs?.battery ?? opts.probe?.battery);
    const battery = formatBattery(batteryInput);
    const rawPlacements = opts.placements || opts.book || opts.plan?.lrfNext?.waterFeed;
    const placements = Array.isArray(rawPlacements) ? rawPlacements.filter(Boolean) : activePlacements(rawPlacements);
    const lastObservedAt = Number.isFinite(lastObservedMs) ? new Date(lastObservedMs).toISOString() : null;
    const lastLiveObservedAt = Number.isFinite(lastLiveObservedMs) ? new Date(lastLiveObservedMs).toISOString() : null;
    const lastCollectedAt = Number.isFinite(lastCollectedMs) ? new Date(lastCollectedMs).toISOString() : null;
    const boundaries = srcObj ? placementBoundaries(placements, srcObj) : [];
    let baselineResetMs = null;
    if (Number.isFinite(lastObservedMs)) {
      for (const bIso of boundaries) {
        const bMs = Date.parse(bIso);
        if (Number.isFinite(bMs) && bMs <= lastObservedMs) baselineResetMs = bMs;
      }
    }
    const baselineResetAt = baselineResetMs != null ? new Date(baselineResetMs).toISOString() : null;
    const latestPlacementRes = srcObj && lastObservedAt
      ? resolvePlacement(placements, srcObj, lastObservedAt)
      : { status: 'unplaced', placement: null, matches: [] };
    const latestGardenFromReadings = normalized.length ? normalized.at(-1).gardenId : null;
    const effectiveGardenId = latestPlacementRes.status === 'matched'
      ? latestPlacementRes.placement.gardenId
      : (opts.gardenId || srcObj?.gardenId || latestGardenFromReadings || null);
    const baselineReadings = baselineResetMs != null
      ? normalized.filter(r => r.obsMs >= baselineResetMs)
      : normalized;
    const moistureSeries = seriesForMetric(baselineReadings, 'soilmoisture');
    const ecSeries = seriesForMetric(baselineReadings, 'ec');
    const tempSeries = seriesForMetric(baselineReadings, 'temperature');
    const sampleCount = moistureSeries.length;
    const spanHours = sampleCount >= 2 ? Number(((moistureSeries.at(-1).obsMs - moistureSeries[0].obsMs) / 3600000).toFixed(4)) : 0;
    const runs = normalizeWaterings(opts);
    const hasWateringContext = opts.waterings !== undefined || opts.book !== undefined || opts.wateringRuledOut === true;
    const jumpThresholds = {
      soilmoisture: optionLimit(opts.moistureJump, HEALTH_DEFAULTS.moistureJump),
      ec: optionLimit(opts.ecJump, HEALTH_DEFAULTS.ecJump),
      temperature: optionLimit(opts.tempJump, HEALTH_DEFAULTS.tempJump)
    };
    const maxJumpWinSec = optionLimit(opts.maxJumpWindowSeconds, HEALTH_DEFAULTS.maxJumpWindowSeconds);
    const anomaly = {
      status: 'none',
      kind: null,
      metric: null,
      delta: null,
      sampleCount,
      spanHours,
      cannotRuleOut: [],
      detail: null
    };
    if (latestPlacementRes.status === 'conflict') {
      anomaly.status = 'uncertain';
      anomaly.kind = 'placement-conflict';
      anomaly.cannotRuleOut = ['movement'];
      anomaly.detail = 'Overlapping or mismatched probe placement — check placement history';
    }
    if (anomaly.status === 'none') {
      const checkSeries = [
        ['soilmoisture', moistureSeries],
        ['ec', ecSeries],
        ['temperature', tempSeries]
      ];
      for (const [kind, series] of checkSeries) {
        if (series.length < 2) continue;
        const prev = series.at(-2);
        const curr = series.at(-1);
        const dtSec = (curr.obsMs - prev.obsMs) / 1000;
        const delta = Number((curr.value - prev.value).toFixed(6));
        if (dtSec <= 0 || dtSec > maxJumpWinSec) continue;
        if (Math.abs(delta) < jumpThresholds[kind]) continue;
        anomaly.metric = kind;
        anomaly.delta = delta;
        const canWaterExplain = (kind === 'soilmoisture' && delta > 0) || kind === 'ec';
        const waterEval = canWaterExplain
          ? evaluateWateringJump(runs, prev.obsMs, curr.obsMs, latestPlacementRes, effectiveGardenId)
          : { matched: false, conflicting: false };
        const rainCtx = resolveRainContext(opts, effectiveGardenId, prev.obsMs, curr.obsMs);
        if (waterEval.matched) {
          anomaly.status = 'explained';
          anomaly.kind = 'watering-jump';
          anomaly.detail = 'Jump after recorded watering';
        } else if (kind === 'soilmoisture' && delta > 0 && rainCtx.rainState === 'occurred') {
          anomaly.status = 'explained';
          anomaly.kind = 'rain-jump';
          anomaly.detail = 'Jump after recorded rain';
        } else {
          const cannotRuleOut = [];
          const prevRes = srcObj ? resolvePlacement(placements, srcObj, new Date(prev.obsMs).toISOString()) : { status: 'unplaced', placement: null };
          const placementDiffers = prevRes.status !== 'matched' || latestPlacementRes.status !== 'matched' || prevRes.placement.id !== latestPlacementRes.placement.id;
          if (opts.movementRuledOut === false || (opts.movementRuledOut !== true && placementDiffers)) {
            cannotRuleOut.push('movement');
          }
          if (canWaterExplain && (opts.wateringRuledOut === false || waterEval.conflicting || (!hasWateringContext && opts.wateringRuledOut !== true))) {
            cannotRuleOut.push('watering');
          }
          if (((kind === 'soilmoisture' && delta > 0) || kind === 'ec') && rainCtx.rainState === 'unknown') {
            cannotRuleOut.push('rain');
          }
          const established = series.length >= 3 || opts.baselineEstablished === true;
          anomaly.cannotRuleOut = cannotRuleOut;
          if (cannotRuleOut.length > 0 || !established) {
            anomaly.status = 'uncertain';
            anomaly.kind = 'jump';
            const reasonStr = cannotRuleOut.length ? cannotRuleOut.join(', ') + ' cannot be ruled out; ' : 'limited baseline; ';
            anomaly.detail = 'Possible jump — ' + reasonStr + 'check the probe';
          } else {
            anomaly.status = 'suspect';
            anomaly.kind = 'unexplained-jump';
            anomaly.detail = 'Unexplained jump — check the probe';
          }
        }
        break;
      }
    }
    if (anomaly.status === 'none' && sampleCount >= 2) {
      let minVal = moistureSeries[0].value;
      let maxVal = moistureSeries[0].value;
      for (const point of moistureSeries) {
        if (point.value < minVal) minVal = point.value;
        if (point.value > maxVal) maxVal = point.value;
      }
      const spread = Number((maxVal - minVal).toFixed(6));
      if (spread === 0) {
        const startMs = moistureSeries[0].obsMs;
        const endMs = moistureSeries.at(-1).obsMs;
        const minFlatSamples = optionLimit(opts.minFlatlineSamples, HEALTH_DEFAULTS.minFlatlineSamples);
        const minFlatHours = optionLimit(opts.minFlatlineHours, HEALTH_DEFAULTS.minFlatlineHours);
        const ctxSamples = optionLimit(opts.contextFlatlineSamples, HEALTH_DEFAULTS.contextFlatlineSamples);
        const ctxHours = optionLimit(opts.contextFlatlineHours, HEALTH_DEFAULTS.contextFlatlineHours);
        const wateredDuring = runs.some(run =>
          !run.workConflict &&
          wateringMatchesProbe(run, latestPlacementRes, effectiveGardenId) &&
          run.startMs >= startMs &&
          run.startMs <= endMs - 15 * 60000
        );
        let companionTempFrozen = false;
        if (tempSeries.length >= ctxSamples) {
          const tempSpanHours = (tempSeries.at(-1).obsMs - tempSeries[0].obsMs) / 3600000;
          if (tempSpanHours >= ctxHours) {
            let tMin = tempSeries[0].value;
            let tMax = tempSeries[0].value;
            for (const tp of tempSeries) {
              if (tp.value < tMin) tMin = tp.value;
              if (tp.value > tMax) tMax = tp.value;
            }
            if (tMax - tMin === 0) companionTempFrozen = true;
          }
        }
        const pureFlatline = sampleCount >= minFlatSamples && spanHours >= minFlatHours;
        const contextFlatline = sampleCount >= ctxSamples && spanHours >= ctxHours && (wateredDuring || companionTempFrozen);
        if (pureFlatline || contextFlatline) {
          anomaly.status = 'suspect';
          anomaly.kind = 'flatline';
          anomaly.metric = 'soilmoisture';
          anomaly.delta = 0;
          anomaly.detail = wateredDuring
            ? 'Possible flatline — moisture unchanged after watering; check the probe'
            : 'Possible flatline — readings unchanged; check the probe';
        }
      }
    }
    let status = 'healthy';
    let label = 'Healthy';
    if (freshnessStatus === 'unknown') {
      status = 'unknown';
      label = 'Unknown';
    } else if (anomaly.status === 'suspect') {
      status = 'suspect';
      label = 'Suspect';
    } else if (freshnessStatus === 'stale') {
      status = 'stale';
      label = 'Stale';
    } else if (anomaly.status === 'uncertain') {
      status = 'uncertain';
      label = 'Uncertain';
    }
    const ineligibleReasons = [];
    if (freshnessStatus === 'unknown') ineligibleReasons.push('unknown');
    if (freshnessStatus === 'stale') ineligibleReasons.push('stale');
    if (anomaly.status === 'suspect') {
      ineligibleReasons.push('suspect');
      if (anomaly.kind) ineligibleReasons.push(anomaly.kind);
    }
    if (anomaly.status === 'uncertain') ineligibleReasons.push('uncertain');
    if (latestPlacementRes.status === 'matched' && isSteppedOut(latestPlacementRes.placement)) {
      ineligibleReasons.push('stepped-out');
    }
    const eligibleForSuggestions = ineligibleReasons.length === 0;
    const summaryBits = [label];
    if (anomaly.detail) summaryBits.push(anomaly.detail);
    else if (freshnessStatus === 'stale') summaryBits.push(freshnessLabel);
    summaryBits.push(lastObservedAt ? 'Last observed ' + lastObservedAt : 'Last observed Unknown');
    summaryBits.push(battery.label);
    return {
      status,
      label,
      freshness,
      battery,
      anomaly,
      baselineResetAt,
      lastObservedAt,
      lastLiveObservedAt,
      lastCollectedAt,
      eligibleForSuggestions,
      ineligibleReasons,
      summary: summaryBits.join(' · ')
    };
  }
  const gwToken = raw => String(raw || '').trim().toLowerCase().replace(/\s+/g, '-');
  const chToken = raw => {
    const clean = String(raw || '').trim();
    const wh52Alt = /^(?:wh52[_-]?(?:ch)?|ch_soil_ec_temp_hum)([1-9]|1[0-6])$/i.exec(clean);
    return wh52Alt ? 'soil_moisture_ec_ch' + wh52Alt[1] : clean;
  };
  function sameProbeSource(a, b) {
    const chA = chToken(a?.channel);
    const chB = chToken(b?.channel);
    if (!chA || !chB || chA !== chB) {
      return false;
    }
    const idA = gwToken(a?.gatewayId);
    const idB = gwToken(b?.gatewayId);
    if (idA && idB) {
      return idA === idB;
    }
    const listA = [idA, gwToken(a?.gateway)].filter(Boolean);
    const listB = [idB, gwToken(b?.gateway)].filter(Boolean);
    return listA.some(tok => listB.includes(tok));
  }
  function resolveReadingPlacement(book, reading, obsMs) {
    const map = book?.probePlacements;
    if (!map || typeof map !== 'object') {
      return { status: 'unplaced', placement: null };
    }
    const voids = book?.voids || {};
    if (!chToken(reading?.channel) || (!gwToken(reading?.gatewayId) && !gwToken(reading?.gateway)) || !Number.isFinite(obsMs)) {
      return { status: 'unplaced', placement: null };
    }
    const matches = [];
    for (const p of Object.values(map)) {
      if (!p || !p.id || voids[p.id]) {
        continue;
      }
      if (!sameProbeSource(reading, p)) {
        continue;
      }
      const startMs = Date.parse(p.startAt);
      const endMs = p.endAt == null ? Infinity : Date.parse(p.endAt);
      if (!Number.isFinite(startMs) || (!Number.isFinite(endMs) && endMs !== Infinity) || endMs <= startMs) {
        continue;
      }
      if (obsMs >= startMs && obsMs < endMs) {
        matches.push(p);
      }
    }
    if (!matches.length) {
      return { status: 'unplaced', placement: null };
    }
    if (matches.length > 1) {
      return { status: 'conflict', placement: null };
    }
    if (reading?.gardenId && matches[0].gardenId !== reading.gardenId) {
      return { status: 'conflict', placement: null };
    }
    return { status: 'matched', placement: matches[0] };
  }
  const labTestsApi = () => root.LRFLabTests || (typeof module === 'object' && module.exports ? require('./labtests.js') : null);
  function labSolubleSalts(report) {
    const LT = labTestsApi();
    if (LT && Array.isArray(report?.readings)) {
      return LT.soilFigures(report).solubleSalts;
    }
    return typeof report?.solubleSalts === 'number' && Number.isFinite(report.solubleSalts) ? report.solubleSalts : null;
  }
  function pairLabWithProbe(book, report, opts = {}) {
    if (!book || !report || !report.gardenId || !report.date) {
      return null;
    }
    if (report.kind != null && String(report.kind).trim() !== '') {
      const LT = labTestsApi();
      const soilOk = LT ? LT.isSoil(report) : (report.kind === 'soil' || report.kind === 'soil-extract');
      if (!soilOk) {
        return null;
      }
    }
    const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(report.date).trim());
    if (!dm) {
      return null;
    }
    const dy = Number(dm[1]);
    const dmo = Number(dm[2]);
    const dd = Number(dm[3]);
    const dt = new Date(Date.UTC(dy, dmo - 1, dd, 12));
    if (dt.getUTCFullYear() !== dy || dt.getUTCMonth() !== dmo - 1 || dt.getUTCDate() !== dd) {
      return null;
    }
    const midMs = dt.getTime();
    if (!Number.isFinite(midMs)) {
      return null;
    }
    const maxHours = optionLimit(opts.maxHours, 48, true);
    const maxMs = maxHours * 3600000;
    const voids = book.voids || {};
    const reportBeds = Array.isArray(report.bedIds) ? report.bedIds.filter(Boolean) : [];
    const acceptable = (resolved, gardenId) => {
      if (resolved.status === 'conflict') {
        return false;
      }
      if (resolved.status === 'matched') {
        if (resolved.placement.gardenId !== report.gardenId) {
          return false;
        }
        return !reportBeds.length || reportBeds.includes(resolved.placement.bedId);
      }
      return gardenId === report.gardenId && reportBeds.length === 0;
    };
    const soilCandidates = [];
    for (const r of Object.values(book.soil || {})) {
      if (!r || voids[r.id] || r.kind !== 'ec' || !Number.isFinite(r.value)) {
        continue;
      }
      const atText = String(r.observedAt !== undefined ? r.observedAt : r.at || '');
      const obsMs = Date.parse(atText);
      if (!Number.isFinite(obsMs)) {
        continue;
      }
      const dist = Math.abs(obsMs - midMs);
      if (dist > maxMs) {
        continue;
      }
      const resolved = resolveReadingPlacement(book, r, obsMs);
      if (!acceptable(resolved, r.gardenId)) {
        continue;
      }
      const sameDay = atText.slice(0, 10) === report.date;
      soilCandidates.push({
        source: 'soil',
        readingId: r.id,
        gateway: r.gateway,
        channel: r.channel,
        ec: r.value,
        unit: r.unit || 'mS/cm',
        at: new Date(obsMs).toISOString(),
        placement: resolved.placement,
        sameDay,
        dist,
      });
    }
    const sortBest = (a, b) => (a.sameDay === b.sameDay ? a.dist - b.dist || a.at.localeCompare(b.at) : a.sameDay ? -1 : 1);
    const chosenDirect = soilCandidates.sort(sortBest)[0];
    if (chosenDirect) {
      const salt = labSolubleSalts(report);
      return {
        source: 'soil',
        readingId: chosenDirect.readingId,
        gateway: chosenDirect.gateway,
        channel: chosenDirect.channel,
        ec: chosenDirect.ec,
        unit: chosenDirect.unit,
        at: chosenDirect.at,
        labSolubleSalts: salt,
        delta: salt == null ? null : Number((chosenDirect.ec - salt).toFixed(4)),
        scope: chosenDirect.placement ? 'bed' : 'garden',
        placementId: chosenDirect.placement?.id || null,
        bedId: chosenDirect.placement?.bedId || null,
        zoneId: chosenDirect.placement?.zoneId || null,
      };
    }
    const reportDayMs = Date.parse(report.date + 'T00:00:00Z');
    const dayCandidates = [];
    for (const d of Object.values(book.soilDays || {})) {
      if (!d || voids[d.id] || !d.summary || !Array.isArray(d.summary.ec) || !d.date) {
        continue;
      }
      const dayMs = Date.parse(d.date + 'T00:00:00Z');
      if (!Number.isFinite(dayMs) || Math.abs(dayMs - reportDayMs) > 86400000) {
        continue;
      }
      const ecArr = d.summary.ec;
      const latestEc = decimal(ecArr[2]);
      const epochSec = decimal(ecArr[3]);
      if (!Number.isFinite(latestEc) || !Number.isFinite(epochSec) || epochSec <= 0) {
        continue;
      }
      const obsMs = epochSec * 1000;
      const resolved = resolveReadingPlacement(book, d, obsMs);
      if (!acceptable(resolved, d.gardenId)) {
        continue;
      }
      const sameDay = d.date === report.date;
      dayCandidates.push({
        source: 'soilDays',
        readingId: d.id,
        gateway: d.gateway,
        channel: d.channel,
        ec: latestEc,
        unit: 'mS/cm',
        at: new Date(obsMs).toISOString(),
        placement: resolved.placement,
        sameDay,
        dist: Math.abs(obsMs - midMs),
      });
    }
    const chosenDay = dayCandidates.sort(sortBest)[0];
    if (!chosenDay) {
      return null;
    }
    const salt = labSolubleSalts(report);
    return {
      source: 'soilDays',
      readingId: chosenDay.readingId,
      gateway: chosenDay.gateway,
      channel: chosenDay.channel,
      ec: chosenDay.ec,
      unit: chosenDay.unit,
      at: chosenDay.at,
      labSolubleSalts: salt,
      delta: salt == null ? null : Number((chosenDay.ec - salt).toFixed(4)),
      scope: chosenDay.placement ? 'bed' : 'garden',
      placementId: chosenDay.placement?.id || null,
      bedId: chosenDay.placement?.bedId || null,
      zoneId: chosenDay.placement?.zoneId || null,
    };
  }
  function labProbePairs(book, reports, opts = {}) {
    const LT = labTestsApi();
    const list = Array.isArray(reports) ? reports : (reports == null && LT ? LT.all(book).filter(LT.isSoil) : []);
    return list.map(r => ({ report: r, probe: pairLabWithProbe(book, r, opts) }));
  }
  const MIN_PROBE_MATCH_CHECKS = 3;
  function resolveRowGatewayId(row) {
    const hasId = row?.gatewayId != null && String(row.gatewayId).trim() !== '';
    const hasName = row?.gateway != null && String(row.gateway).trim() !== '';
    if (!hasId && !hasName) {
      return { gatewayId: null, reason: 'missing-gateway' };
    }
    if (hasId) {
      try {
        return { gatewayId: normalizeGatewayId(row.gatewayId), reason: null };
      } catch {
        if (!hasName) {
          return { gatewayId: null, reason: 'invalid-gateway' };
        }
      }
    }
    if (hasName) {
      try {
        return { gatewayId: gatewaySlug(row.gateway), reason: null };
      } catch {
        return { gatewayId: null, reason: 'invalid-gateway' };
      }
    }
    return { gatewayId: null, reason: 'missing-gateway' };
  }
  function attachSkipped(list, skipped) {
    Object.defineProperty(list, 'skipped', { value: skipped, enumerable: false });
    return list;
  }
  function probeSeriesForPlanting(book, planting, plan, opts = {}) {
    const skipped = [];
    if (!book || !planting || !planting.bedId) {
      return attachSkipped([], skipped);
    }
    const beds = Array.isArray(plan?.beds) ? plan.beds : [];
    const bed = beds.find(b => b.id === planting.bedId);
    const gardenId = bed?.gardenId || '';
    const voids = book.voids || {};
    const placements = activePlacements(book);
    const hasPlacementFor = row => placements.some(p => sameProbeSource(row, p));
    const acceptable = (resolved, rowGardenId, row) => {
      if (resolved.status === 'conflict') {
        return false;
      }
      if (resolved.status === 'matched') {
        if (resolved.placement.bedId !== planting.bedId) {
          return false;
        }
        return !gardenId || resolved.placement.gardenId === gardenId;
      }
      if (opts.requireBedPlacement || hasPlacementFor(row)) {
        return false;
      }
      return Boolean(gardenId) && rowGardenId === gardenId;
    };
    const recordSkip = entry => {
      if (opts.fromDay && entry.day && entry.day < opts.fromDay) {
        return;
      }
      if (opts.toDay && entry.day && entry.day > opts.toDay) {
        return;
      }
      skipped.push(entry);
      if (Array.isArray(opts.skipped)) {
        opts.skipped.push(entry);
      }
    };
    const tz = opts.timeZone || (plan && plan.settings && plan.settings.timeZone) || DEFAULT_TIME_ZONE;
    const direct = [];
    const directDays = new Set();
    for (const r of Object.values(book.soil || {})) {
      if (!r || voids[r.id] || r.kind !== 'ec' || !Number.isFinite(r.value)) {
        continue;
      }
      const atText = String(r.observedAt !== undefined ? r.observedAt : r.at || '');
      const obsMs = Date.parse(atText);
      if (!Number.isFinite(obsMs)) {
        continue;
      }
      const resolved = resolveReadingPlacement(book, r, obsMs);
      if (!acceptable(resolved, r.gardenId, r)) {
        continue;
      }
      let day = r.date || atText.slice(0, 10);
      try {
        day = r.date || farmDayOf(obsMs, tz);
      } catch {
        day = r.date || atText.slice(0, 10);
      }
      const gw = resolveRowGatewayId(r);
      if (!gw.gatewayId) {
        recordSkip({
          source: 'soil',
          readingId: r.id || null,
          day,
          reason: gw.reason
        });
        continue;
      }
      const srcKey = `${gw.gatewayId}|${chToken(r.channel)}|${day}`;
      directDays.add(srcKey);
      direct.push({
        source: 'soil',
        readingId: r.id,
        gateway: r.gateway,
        gatewayId: gw.gatewayId,
        channel: chToken(r.channel) || r.channel,
        day,
        at: new Date(obsMs).toISOString(),
        ms: obsMs,
        ec: Number(r.value.toFixed(4)),
        unit: r.unit || 'mS/cm',
        scope: resolved.placement ? 'bed' : 'garden',
        placementId: resolved.placement?.id || null,
        bedId: resolved.placement?.bedId || null,
        spot: resolved.placement?.spot || null,
        steppedOut: resolved.placement?.steppedOut || null
      });
    }
    const daily = [];
    for (const d of Object.values(book.soilDays || {})) {
      if (!d || voids[d.id] || !d.summary || !Array.isArray(d.summary.ec) || !d.date) {
        continue;
      }
      const ecArr = d.summary.ec;
      const latestEc = decimal(ecArr[2]);
      const epochSec = decimal(ecArr[3]);
      if (!Number.isFinite(latestEc)) {
        continue;
      }
      const obsMs = Number.isFinite(epochSec) && epochSec > 0 ? epochSec * 1000 : Date.parse(d.date + 'T12:00:00Z');
      if (!Number.isFinite(obsMs)) {
        continue;
      }
      const resolved = resolveReadingPlacement(book, d, obsMs);
      if (!acceptable(resolved, d.gardenId, d)) {
        continue;
      }
      const gw = resolveRowGatewayId(d);
      if (!gw.gatewayId) {
        recordSkip({
          source: 'soilDays',
          readingId: d.id || null,
          day: d.date,
          reason: gw.reason
        });
        continue;
      }
      const srcKey = `${gw.gatewayId}|${chToken(d.channel)}|${d.date}`;
      if (directDays.has(srcKey)) {
        continue;
      }
      daily.push({
        source: 'soilDays',
        readingId: d.id,
        gateway: d.gateway,
        gatewayId: gw.gatewayId,
        channel: chToken(d.channel) || d.channel,
        day: d.date,
        at: new Date(obsMs).toISOString(),
        ms: obsMs,
        ec: Number(latestEc.toFixed(4)),
        unit: 'mS/cm',
        scope: resolved.placement ? 'bed' : 'garden',
        placementId: resolved.placement?.id || null,
        bedId: resolved.placement?.bedId || null,
        spot: resolved.placement?.spot || null,
        steppedOut: resolved.placement?.steppedOut || null
      });
    }
    const all = [...direct, ...daily];
    const filtered = all.filter(pt => (!opts.fromDay || pt.day >= opts.fromDay) && (!opts.toDay || pt.day <= opts.toDay));
    const sorted = filtered.sort((a, b) => a.ms - b.ms || a.at.localeCompare(b.at));
    return attachSkipped(sorted, skipped);
  }
  function matchProbeToChecks(book, planting, checks, plan, opts = {}) {
    const series = Array.isArray(opts.series) ? opts.series : probeSeriesForPlanting(book, planting, plan, opts);
    const skipped = Array.isArray(series.skipped) ? series.skipped : [];
    const list = Array.isArray(checks) ? checks : (Array.isArray(book?.fertilityChecks) ? book.fertilityChecks : []);
    const voids = book?.voids || {};
    const maxHours = optionLimit(opts.maxHours, 48, true);
    const maxMs = maxHours * 3600000;
    const seenIds = new Set();
    const matched = [];
    for (const chk of list) {
      if (!chk || voids[chk.id] || !Number.isFinite(chk.ec) || !chk.date) {
        continue;
      }
      if (chk.id && seenIds.has(chk.id)) {
        continue;
      }
      if (chk.plantingId && planting?.id && chk.plantingId !== planting.id) {
        continue;
      }
      if (!chk.plantingId && chk.bedId && planting?.bedId && chk.bedId !== planting.bedId) {
        continue;
      }
      const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(chk.date).trim());
      if (!dm) {
        continue;
      }
      const dy = Number(dm[1]);
      const dmo = Number(dm[2]);
      const dd = Number(dm[3]);
      const dt = new Date(Date.UTC(dy, dmo - 1, dd, 12));
      if (dt.getUTCFullYear() !== dy || dt.getUTCMonth() !== dmo - 1 || dt.getUTCDate() !== dd) {
        continue;
      }
      const midMs = dt.getTime();
      const candidates = [];
      for (const r of series) {
        const sameDay = r.day === chk.date;
        const dist = Math.abs(r.ms - midMs);
        if (!sameDay && dist > maxMs) {
          continue;
        }
        candidates.push({ reading: r, sameDay, dist });
      }
      candidates.sort((a, b) => (a.sameDay === b.sameDay ? a.dist - b.dist || a.reading.at.localeCompare(b.reading.at) : a.sameDay ? -1 : 1));
      const best = candidates[0]?.reading;
      if (!best) {
        continue;
      }
      if (chk.id) {
        seenIds.add(chk.id);
      }
      matched.push({
        checkId: chk.id || null,
        date: chk.date,
        method: chk.method || null,
        checkEc: chk.ec,
        probeEc: best.ec,
        readingId: best.readingId,
        at: best.at,
        sameDay: best.day === chk.date,
        delta: Number((best.ec - chk.ec).toFixed(4))
      });
    }
    const matchedCount = matched.length;
    const calibrated = matchedCount >= MIN_PROBE_MATCH_CHECKS;
    const faint = !calibrated;
    const needed = Math.max(0, MIN_PROBE_MATCH_CHECKS - matchedCount);
    const latest = series.length ? series[series.length - 1] : null;
    const meanDelta = matchedCount ? Number((matched.reduce((sum, m) => sum + m.delta, 0) / matchedCount).toFixed(4)) : null;
    return {
      series,
      latest,
      matched,
      matchedCount,
      needed,
      calibrated,
      faint,
      meanDelta,
      verdict: null,
      skipped
    };
  }
  const api = {
    unpack,
    readFile,
    dayRecord,
    DEFAULT_TIME_ZONE,
    validateFarmTimeZone,
    farmTimeZone,
    farmDayOf,
    isLegacyUtcDay,
    dayLabel,
    summarizeFarmDays,
    separateLegacyDays,
    HEALTH_DEFAULTS,
    formatBattery,
    probeHealth,
    gatewayName,
    identity,
    candidates,
    station,
    measured,
    metrics,
    CHANNEL_OPTIONS,
    SPOTS,
    normalizeGatewayId,
    gatewaySlug,
    canonicalChannel,
    normalizeProbeId,
    sourceKey,
    safeSourceKey,
    zonesForBed,
    zoneOfPlacement,
    activePlacements,
    DEEP_METER_DEPTH_IN,
    isDeepMeter,
    markMeter,
    bandsFor,
    unmarked,
    placementRecord,
    placeProbe,
    moveProbe,
    endPlacement,
    relinkChannel,
    placeOnMap,
    placeAlong,
    isSteppedOut,
    soilDisagreesWithMeter,
    stepOutProbe,
    reseatProbe,
    stepOutFromSoil,
    reseatFromJob,
    placementConflicts,
    resolvePlacement,
    attributeReadings,
    placementBoundaries,
    describePlacement,
    sameProbeSource,
    pairLabWithProbe,
    labProbePairs,
    MIN_PROBE_MATCH_CHECKS,
    probeSeriesForPlanting,
    matchProbeToChecks
  };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFEquipment = api;
})(typeof window === 'object' ? window : globalThis);
