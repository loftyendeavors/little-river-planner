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
  function unpack(payload, now = Date.now()) {
    if (payload?.code !== 0 || !payload.data || typeof payload.data !== 'object') throw Error('Choose an Ecowitt V3 real-time JSON snapshot with a successful response.');
    const probes = [];
    for (const [key, fields] of Object.entries(payload.data)) {
      const match = channelPattern.exec(key);
      if (!match || !fields || typeof fields !== 'object') continue;
      const extended = match[1] === 'soil_moisture_ec_ch';
      const probe = {key, label:(extended ? 'WH52' : 'Moisture probe')+' · channel '+ match[2], readings:[], missing:[]};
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
  function readFile(payload, now = Date.now()) {
    if (payload?.format !== 'ecowitt-soil-day-v1') return unpack(payload,now);
    gatewayName(payload.gateway);
    if (!Array.isArray(payload.snapshots) || !payload.snapshots.length || payload.snapshots.length>150) throw Error('This daily archive is empty or too large.');
    const channels = new Map();
    for (const snapshot of payload.snapshots) {
      for (const probe of unpack(snapshot,now)) {
        if (!channels.has(probe.key)) channels.set(probe.key,{...probe,readings:[],missing:[]});
        const joined = channels.get(probe.key);
        joined.readings.push(...probe.readings);
        joined.missing = probe.missing;
      }
    }
    const all=[...channels.values()];
    const date=payload.date || all.flatMap(p=>p.readings.map(r=>r.at.slice(0,10))).sort().at(-1);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw Error('The archive needs a UTC capture date.');
    for (const p of all) {
      const seen=new Map(), summary={};
      p.readings.sort((a,b)=>b.at.localeCompare(a.at));
      for (const r of p.readings) {
        if (r.at.slice(0,10)!==date) continue;
        const key=r.kind+' '+r.at;
        if (seen.has(key)) {
          if (seen.get(key)!==r.value) throw Error('Two different values share one sensor timestamp. Check the source archive.');
          continue;
        }
        seen.set(key,r.value);
        // Per metric: smallest, largest, latest, latest sensor epoch, count of distinct timestamps.
        const a=summary[r.kind] ||= [r.value,r.value,r.value,Date.parse(r.at)/1000,0];
        a[0]=Math.min(a[0],r.value); a[1]=Math.max(a[1],r.value); a[4]++;
      }
      p.missing=Object.keys(metrics).filter(k=>(k==='soilmoisture' || p.key.startsWith('soil_moisture_ec_')) && !summary[k]).map(k=>metrics[k]);
      p.day={date,summary};
      p.readings=p.readings.filter((r,i,all)=>all.findIndex(other=>other.kind===r.kind)===i);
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
      const row = {...r,gardenId,gateway:name,channel:probe.key,id};
      saved.set(identity(name,probe.key,r),[row]);
      result.push(row);
    }
    return result;
  }
  function dayRecord(existing,gateway,probe,gardenId) {
    const name=gatewayName(gateway), {date,summary}=probe.day;
    if (!gardenId || !Object.keys(summary).length) throw Error('This channel has no timestamped observations on that UTC day.');
    const fingerprint=Object.keys(metrics).map(kind=>summary[kind] || []);
    const id=JSON.stringify(['day',name.toLowerCase(),probe.key,date,gardenId,...fingerprint]);
    const same=existing.filter(r=>r.gateway.toLowerCase()===name.toLowerCase() && r.channel===probe.key && r.date===date);
    if (same.some(r=>r.id!==id)) throw Error('A different summary already exists for this gateway, channel and day. Review the saved day and its garden.');
    if (same.length) throw Error('This daily summary is already saved.');
    return {id,gardenId,gateway:name,channel:probe.key,date,summary};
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
    if (opts && opts.now != null && ms > opts.now + 60000) {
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
  function optionalNote(raw) {
    if (raw == null) return null;
    const text = String(raw).trim();
    if (!text) return null;
    if (text.length > 240) throw Error('Keep the placement note at 240 characters or less.');
    return text;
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
    return {
      gardenName,
      gardenRemoved,
      bedName,
      bedRemoved,
      bedDisplay,
      zoneName,
      zoneRemoved,
      zoneDisplay,
      geometry: parts.join(' · ')
    };
  }
  const api = {
    unpack,
    readFile,
    dayRecord,
    gatewayName,
    identity,
    candidates,
    station,
    measured,
    metrics,
    CHANNEL_OPTIONS,
    normalizeGatewayId,
    gatewaySlug,
    canonicalChannel,
    normalizeProbeId,
    sourceKey,
    safeSourceKey,
    zonesForBed,
    activePlacements,
    placementRecord,
    placeProbe,
    moveProbe,
    endPlacement,
    relinkChannel,
    placementConflicts,
    resolvePlacement,
    attributeReadings,
    placementBoundaries,
    describePlacement
  };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFEquipment = api;
})(typeof window === 'object' ? window : globalThis);
