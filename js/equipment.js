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
  const gwToken = raw => String(raw || '').trim().toLowerCase().replace(/\s+/g, '-');
  const chToken = raw => {
    const clean = String(raw || '').trim();
    const wh52Alt = /^wh52[_-]?(?:ch)?([1-9]|1[0-6])$/i.exec(clean);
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
  function pairLabWithProbe(book, report, opts = {}) {
    if (!book || !report || !report.gardenId || !report.date) {
      return null;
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
    const maxHours = opts.maxHours ?? 48;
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
      const salt = typeof report.solubleSalts === 'number' ? report.solubleSalts : null;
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
      const latestEc = Number(ecArr[2]);
      const epochSec = Number(ecArr[3]);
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
    const salt = typeof report.solubleSalts === 'number' ? report.solubleSalts : null;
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
    return (Array.isArray(reports) ? reports : []).map(r => ({ report: r, probe: pairLabWithProbe(book, r, opts) }));
  }

  const api = {unpack, readFile, dayRecord, gatewayName, identity, candidates, station, measured, metrics, pairLabWithProbe, labProbePairs};
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFEquipment = api;
})(typeof window === 'object' ? window : globalThis);
