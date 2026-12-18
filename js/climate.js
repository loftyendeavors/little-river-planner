/* Greenhouse climate rules: a controller's log, a house's day, and what to set next. No screen, no saved data.
   Temperatures are °F as the controller logs them. Light is mol/m²/day. Every published figure names its source. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const G = node ? require('./cropguide.js') : root.LRFCropGuide;
  if (!G) {
    throw Error('climate needs js/cropguide.js loaded first.');
  }
  const STAGES = ['DIF', 'DAY', 'NITE'];
  const LEAN = 3;
  const TRIM = 3;
  /* Starting values with no page behind them, each the grower's to change once a season has been read: a night set point
     moved by 3 °F at most (TRIM); a day counted from overcast at a quarter of a clear day's light to cloudless at 85% of it
     (sunniness); wet air flagged at 2 hours a day at the crop's limit; an alarm at 6 hours a day; a clock at 10 minutes out;
     cooling counted against the heater within 20 minutes of it and flagged at an hour a day; a low alarm wanted 3 °F under
     the heater. Every crop figure lives in js/cropguide.js with its source, date and kind. */
  const SKY_SOURCE = 'https://www.fao.org/4/x0490e/x0490e07.htm';
  const SOURCES = { sky: SKY_SOURCE };
  for (const [key, meta] of Object.entries(G.SOURCES)) {
    if (meta && meta.url) {
      SOURCES[key] = meta.url;
    }
  }

  const mid = v => (Array.isArray(v) ? (v[0] + v[1]) / 2 : v);
  const bandOf = v => (Array.isArray(v) ? [v[0], v[1]] : [v, v]);
  function settleDays(settle) {
    if (!settle) {
      return 0;
    }
    if (typeof settle.days === 'number' && Number.isFinite(settle.days)) {
      return settle.days;
    }
    const start = mid(settle.start);
    const hold = Array.isArray(settle.holdDays) ? settle.holdDays[1] : settle.holdDays;
    return hold + Math.ceil((start - settle.endTemp) / settle.stepDownPerDay);
  }
  function settleTemp(settle, daysIn) {
    if (!settle || typeof daysIn !== 'number' || !Number.isFinite(daysIn) || daysIn < 0) {
      return null;
    }
    if (typeof settle.temp === 'number' && Number.isFinite(settle.temp)) {
      return daysIn < settle.days ? settle.temp : null;
    }
    const start = mid(settle.start);
    const hold = Array.isArray(settle.holdDays) ? settle.holdDays[1] : settle.holdDays;
    const step = settle.stepDownPerDay;
    const total = hold + Math.ceil((start - settle.endTemp) / step);
    const dayIndex = Math.floor(daysIn);
    if (dayIndex >= total) {
      return null;
    }
    if (dayIndex < hold) {
      return start;
    }
    return Math.max(settle.endTemp, start - step * (dayIndex - hold + 1));
  }
  function sendBlocker(crop, path, entry) {
    if (!entry) {
      return { crop, path, kind: null, opened: null, reason: 'missing' };
    }
    if (entry.kind === 'starting') {
      return { crop, path, kind: entry.kind, opened: null, reason: 'starting value' };
    }
    if (entry.kind === 'sourced' && entry.opened !== true) {
      return { crop, path, kind: entry.kind, opened: entry.opened ?? false, reason: 'source not opened' };
    }
    return null;
  }
  function urlsOf(entries) {
    const seen = new Set();
    for (const entry of entries) {
      if (!entry || !Array.isArray(entry.source)) {
        continue;
      }
      for (const key of entry.source) {
        const url = G.SOURCES[key] && G.SOURCES[key].url;
        if (url) {
          seen.add(url);
        }
      }
    }
    return [...seen];
  }

  const recipes = {};
  for (const [crop, entry] of Object.entries(G.crops)) {
    const c = entry.climate;
    const b = entry.bounds;
    const h = entry.humidity;
    const st = entry.stages;
    const pl = entry.plant;
    const climateEntries = [
      c.mean24, c.night, c.dayHeat, c.dayVent, c.dayAir, c.leanStep, c.paceStep,
      b.flowerFloor, b.dayFloweringMin, b.flowerDrop, b.blossomSunInjury, b.dayCeiling, b.rootZone,
      h.aimRh, h.aimHd, h.minHd, h.maxRh,
      st.settle, pl && pl.stem
    ];
    recipes[crop] = {
      night: [mid(c.night.value.dull), mid(c.night.value.bright)],
      nightBand: { dull: bandOf(c.night.value.dull), bright: bandOf(c.night.value.bright) },
      day: [mid(c.dayVent.value.dull), mid(c.dayVent.value.bright)],
      dayHeat: c.dayHeat ? [mid(c.dayHeat.value.dull), mid(c.dayHeat.value.bright)] : null,
      mean24: c.mean24 ? { dull: bandOf(c.mean24.value.dull), bright: bandOf(c.mean24.value.bright) } : null,
      dayAir: c.dayAir ? { dull: bandOf(c.dayAir.value.dull), bright: bandOf(c.dayAir.value.bright) } : null,
      ceiling: b.dayCeiling.value,
      floor: b.flowerFloor ? b.flowerFloor.value : b.flowerDrop.value[0],
      dayFloor: b.dayFloweringMin ? b.dayFloweringMin.value : null,
      step: c.leanStep.value,
      paceStep: mid(c.paceStep.value),
      settle: st.settle.value,
      settleDays: settleDays(st.settle.value),
      drop: b.flowerDrop.value,
      humid: h.maxRh.value,
      humidAim: h.aimRh ? h.aimRh.value : null,
      hdAim: h.aimHd ? h.aimHd.value : null,
      hdMin: h.minHd ? h.minHd.value : null,
      stem: pl && pl.stem ? pl.stem.value : null,
      sources: urlsOf(climateEntries)
    };
  }

  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const round = (v, places = 1) => Number(v.toFixed(places));
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  const num = raw => { if (finite(raw)) return raw; const s = String(raw ?? '').trim(); return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s) ? Number(s) : null; };
  const median = list => { const s = list.filter(finite).sort((a, b) => a - b); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const fToC = f => (f - 32) * 5 / 9, cToF = c => c * 9 / 5 + 32;
  const saturation = c => 0.6108 * Math.exp(17.27 * c / (c + 237.3));   // kPa over water (Tetens)
  const damp = rh => finite(rh) && rh > 0 && rh <= 100;

  /* How hard the air pulls water from a leaf, in kPa. */
  function vpd(tempF, rh) { return finite(tempF) && damp(rh) ? round(saturation(fToC(tempF)) * (1 - rh / 100), 2) : null; }
  /* The temperature at which that air would wet a leaf. */
  function dewPoint(tempF, rh) {
    if (!finite(tempF) || !damp(rh)) return null;
    const c = fToC(tempF), g = Math.log(rh / 100) + 17.27 * c / (c + 237.3);
    return round(cToF(237.3 * g / (17.27 - g)), 1);
  }

  function stamp(raw) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(raw || '').trim());
    if (!m) return NaN;
    const [mo, d, y, h, mi] = m.slice(1, 6).map(Number);
    const sec = m[6] ? Number(m[6]) : 0;
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || sec > 59) return NaN;
    return Date.UTC(y, mo - 1, d, h, mi, sec);
  }
  function minuteOfDay(raw) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(raw || '').trim());
    return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  const within = (v, low, high) => v !== null && v >= low && v <= high ? v : null;
  const running = raw => /^(1|on)$/i.test(String(raw || '').trim());

  const zoneFormatters = new Map();
  const slotOffsetCache = new Map();
  function zoneFormatter(timeZone) {
    let fmt = zoneFormatters.get(timeZone);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      });
      zoneFormatters.set(timeZone, fmt);
    }
    return fmt;
  }
  function validateZone(raw) {
    if (raw === undefined || raw === null) {
      return null;
    }
    if (typeof raw !== 'string') {
      throw Error('Choose a valid IANA time zone such as America/New_York.');
    }
    const tz = raw.trim();
    if (!tz) {
      return null;
    }
    try {
      zoneFormatter(tz);
    } catch {
      throw Error('Choose a valid IANA time zone such as America/New_York.');
    }
    return tz;
  }
  function zoneParts(utcMs, tz) {
    const map = {};
    for (const part of zoneFormatter(tz).formatToParts(new Date(utcMs))) {
      map[part.type] = part.value;
    }
    const hour = Number(map.hour) % 24;
    const minute = Number(map.minute);
    return {
      year: Number(map.year),
      month: Number(map.month),
      day: Number(map.day),
      hour,
      minute,
      date: `${map.year}-${map.month}-${map.day}`,
      minuteOfDay: hour * 60 + minute
    };
  }
  function wallInZone(utcMs, tz) {
    const p = zoneParts(utcMs, tz);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  }
  function wallOffsets(wallMs, tz) {
    const slot = Math.floor(wallMs / 900000);
    const cacheKey = `${tz}|${slot}`;
    let cached = slotOffsetCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    const base = slot * 900000;
    let guess = base;
    for (let i = 0; i < 3; i++) {
      const diff = base - wallInZone(guess, tz);
      if (diff === 0) {
        break;
      }
      guess += diff;
    }
    const probes = [
      wallInZone(guess - 3 * 3600000, tz) - (guess - 3 * 3600000),
      wallInZone(guess + 3 * 3600000, tz) - (guess + 3 * 3600000)
    ];
    const valid = [];
    for (const off of probes) {
      if (wallInZone(base - off, tz) === base && !valid.includes(off)) {
        valid.push(off);
      }
    }
    if (valid.length) {
      // Larger UTC offset (e.g. -4h EDT vs -5h EST) corresponds to the earlier instant (wall - off).
      cached = valid.sort((a, b) => b - a);
    } else {
      cached = [probes[0]];
    }
    slotOffsetCache.set(cacheKey, cached);
    return cached;
  }
  function wallCandidates(wallMs, tz) {
    return wallOffsets(wallMs, tz).map(off => wallMs - off);
  }

  /* A controller's log, one line a reading: createdAt, time, stage, alarm, ct1, hum, sp1, v3p, v4p, c1..c4, h1, h2, ll, dli.
     ll is the light as it falls (µmol/m²/s); dli is the controller's own running total (hundredths of a mol).
     createdAt is written month/day/year, the one order this controller's log has: a log with a month over 12 is refused
     whole, not read with its days and months changed over. Where there is no light sensor the ll column is empty, so
     254 and 255 there are light like any other; in the temperature and set point columns they mean no sensor.
     When options.timeZone (or options.plan.settings.timeZone) is given, createdAt is resolved to UTC instants in that
     IANA zone so repeated hours on fall-back nights stay in order and count in full, skipped hours on spring-forward
     nights count their true elapsed span, and overlapping downloads deduplicate by instant and line. Without a time zone,
     createdAt is kept on wall time (moved by options.offsetMinutes) with no zone's clock-change rules assumed.
     A reading the controller has no sensor for (254, 255, a humidity of 0) is null, never a figure. */
  function readLog(text, options = {}) {
    if (typeof text !== 'string' || !text.trim()) throw Error('Choose a controller log saved as text.');
    if (text.length > 40e6) throw Error('This log is too large. Download a shorter span.');
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim());
    const head = lines.shift().split(',').map(s => s.trim());
    const col = name => head.indexOf(name);
    if (col('createdAt') < 0 || col('ct1') < 0) throw Error('This is not a controller log. Its first line must name createdAt and ct1.');
    const shift = (num(options.offsetMinutes) || 0) * 60000;
    const explicitTz = validateZone(options.timeZone) || validateZone(options.plan && options.plan.settings && options.plan.settings.timeZone);
    const parsed = [];
    for (const line of lines) {
      const cell = line.split(',');
      const get = name => col(name) < 0 ? '' : (cell[col(name)] || '').trim();
      if (/^(1[3-9]|[2-9]\d)\/\d{1,2}\/\d{4}\b/.test(get('createdAt'))) {
        throw Error('This log writes its dates day first. It must write them month/day/year.');
      }
      const wall = stamp(get('createdAt'));
      if (!Number.isFinite(wall)) {
        continue;
      }
      parsed.push({ line, wall, get });
    }
    if (!parsed.length) throw Error('This log has no dated readings.');
    let ascSteps = 0;
    let descSteps = 0;
    for (let i = 1; i < parsed.length; i++) {
      const diff = parsed[i].wall - parsed[i - 1].wall;
      if (diff > 0) {
        ascSteps++;
      } else if (diff < 0) {
        descSteps++;
      }
    }
    const ordered = descSteps > ascSteps ? parsed.slice().reverse() : parsed;
    const seen = new Set();
    const rows = [];
    const candsList = explicitTz ? ordered.map(item => wallCandidates(item.wall, explicitTz)) : null;
    let prevWall = -Infinity;
    let prevLine = null;
    let prevAmbig = false;
    let inSecondPass = false;
    let runHasStepBack = false;
    for (let i = 0; i < ordered.length; i++) {
      const { line, wall, get } = ordered[i];
      let baseMs = wall;
      let key = line;
      if (explicitTz) {
        const cands = candsList[i];
        const ambig = cands.length > 1;
        if (!ambig) {
          inSecondPass = false;
          runHasStepBack = false;
        } else if (!prevAmbig) {
          inSecondPass = false;
          runHasStepBack = false;
          for (let j = i + 1; j < ordered.length && candsList[j].length > 1; j++) {
            if (ordered[j].wall < ordered[j - 1].wall) {
              runHasStepBack = true;
              break;
            }
          }
        } else if (wall < prevWall || (!runHasStepBack && wall === prevWall && line !== prevLine)) {
          inSecondPass = true;
        }
        const utc = ambig && inSecondPass ? cands[1] : cands[0];
        baseMs = utc;
        key = `${utc}|${line}`;
        prevWall = wall;
        prevLine = line;
        prevAmbig = ambig;
      }
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const total = within(num(get('dli')), 0, 100000);
      const row = {
        time: baseMs + shift,
        clock: minuteOfDay(get('time')),
        stage: STAGES.includes(get('stage')) ? get('stage') : null,
        alarm: get('alarm') || null,
        temp: within(num(get('ct1')), -40, 150),
        hum: within(num(get('hum')), 1, 100),
        set: within(num(get('sp1')), 35, 120),
        vent: Math.max(within(num(get('v3p')), 0, 100) ?? 0, within(num(get('v4p')), 0, 100) ?? 0),
        heat: running(get('h1')) || running(get('h2')),
        cool: ['c1', 'c2', 'c3', 'c4'].some(name => running(get(name))),
        flux: within(num(get('ll')), 0, 3000),
        light: total === null ? null : total / 100
      };
      if (explicitTz) {
        row.timeZone = explicitTz;
      }
      rows.push(row);
    }
    return rows.sort((a, b) => a.time - b.time);
  }

  /* Each day of a log as a house lived it. A reading stands for the minutes until the next one, and for no more than
     options.maxGapMinutes: a controller that was offline is not counted as having held its last temperature.
     Night is the NITE and DIF stages together; day is the DAY stage. A day with under 22 hours of readings is not complete.
     Light is added up from the light as it falls, less what the sensor reads in the dark: the controller's own total keeps
     counting that through the night and starts again at an hour of its own. Where a log has only the total, the day's
     largest is used. fightHours: cooling within 20 minutes of the heater. overshoot: how far past its set point the house
     coasts in the 10 minutes after the heater stops within a stage. */
  function days(rows, options = {}) {
    const rawHumid = num(options.humid);
    const humid = rawHumid !== null && rawHumid >= 0 ? rawHumid : 85;
    const rawWet = num(options.wet);
    const wet = rawWet !== null && rawWet >= 0 ? rawWet : 90;
    const rawGap = num(options.maxGapMinutes);
    const explicitGap = rawGap !== null && rawGap > 0 ? rawGap : null;
    const rowTz = rows.find(row => row && row.timeZone)?.timeZone || null;
    const tz = validateZone(options.timeZone) || rowTz;
    const rawSteps = rows.slice(1).map((row, i) => (row.time - rows[i].time) / 60000).filter(m => m > 0 && m <= 60);
    const baseStep = rawSteps.length >= 4 ? median(rawSteps) : null;
    const gap = explicitGap ?? (baseStep !== null && baseStep > 10 ? Math.min(60, Math.round(baseStep * 2)) : 10);
    const steps = rows.slice(1).map((row, i) => (row.time - rows[i].time) / 60000).filter(m => m > 0 && m <= gap);
    const usual = median(steps) ?? 2;
    const book = new Map();
    const dayOf = row => tz ? zoneParts(row.time, tz).date : new Date(row.time).toISOString().slice(0, 10);
    const minuteAt = row => tz ? zoneParts(row.time, tz).minuteOfDay : ((Math.floor(row.time / 60000) % 1440) + 1440) % 1440;
    const spanMinutes = (row, next) => {
      if (!next) {
        return usual;
      }
      const diff = (next.time - row.time) / 60000;
      if (diff < 0) {
        return 0;
      }
      return Math.min(diff, gap);
    };
    const open = key => {
      if (!book.has(key)) book.set(key, { minutes: 0, sum: 0, of: 0, part: { DAY: [0, 0], NITE: [0, 0], DIF: [0, 0] }, low: null, high: null, humid: 0, wet: 0, pull: [0, 0], light: null, fell: null, heat: 0, cool: 0, fight: 0, coast: [], vent: 0, alarms: {}, sets: { DAY: {}, NITE: {}, DIF: {} }, stage: { DAY: 0, NITE: 0, DIF: 0 }, drift: [] });
      return book.get(key);
    };
    const lit = rows.filter(row => row.flux !== null), sorted = lit.map(row => row.flux).sort((a, b) => a - b);
    const dark = lit.length ? Math.min(15, sorted[Math.floor(sorted.length * 0.05)]) : 0;
    lit.forEach((row, i) => {
      const next = lit[i + 1];
      const minutes = spanMinutes(row, next);
      const d = open(dayOf(row));
      d.fell = (d.fell ?? 0) + Math.max(0, row.flux - dark) * minutes * 60 / 1e6;
    });
    let heated = -Infinity;
    rows.forEach((row, i) => {
      const next = rows[i + 1];
      const minutes = spanMinutes(row, next);
      const d = open(dayOf(row));
      if (row.heat) heated = row.time;
      if (row.cool && row.time - heated <= 20 * 60000) d.fight += minutes;
      if (row.heat && next && !next.heat && next.stage === row.stage && row.set !== null) {
        let peak = null;
        for (let j = i + 1; j < rows.length && rows[j].time - row.time <= 10 * 60000; j++) {
          if (rows[j].temp !== null) peak = peak === null ? rows[j].temp : Math.max(peak, rows[j].temp);
        }
        if (peak !== null) d.coast.push(peak - row.set);
      }
      d.minutes += minutes;
      if (row.stage) d.stage[row.stage] += minutes;
      if (row.temp !== null) {
        d.sum += row.temp * minutes; d.of += minutes;
        d.low = d.low === null ? row.temp : Math.min(d.low, row.temp); d.high = d.high === null ? row.temp : Math.max(d.high, row.temp);
        if (row.stage) { d.part[row.stage][0] += row.temp * minutes; d.part[row.stage][1] += minutes; }
      }
      if (row.hum !== null) {
        if (row.hum >= humid) d.humid += minutes;
        if (row.hum >= wet) d.wet += minutes;
        const pull = vpd(row.temp, row.hum);
        if (pull !== null && row.stage === 'DAY') { d.pull[0] += pull * minutes; d.pull[1] += minutes; }
      }
      if (row.light !== null) d.light = d.light === null ? row.light : Math.max(d.light, row.light);
      if (row.heat) d.heat += minutes;
      if (row.cool) d.cool += minutes;
      d.vent = Math.max(d.vent, row.vent);
      if (row.alarm) d.alarms[row.alarm] = (d.alarms[row.alarm] || 0) + minutes;
      if (row.stage && row.set !== null) d.sets[row.stage][row.set] = (d.sets[row.stage][row.set] || 0) + minutes;
      if (row.clock !== null) {
        const now = minuteAt(row);
        d.drift.push(((row.clock - now + 2160) % 1440) - 720);
      }
    });
    const mean = ([sum, of]) => of ? round(sum / of) : null, hours = m => round(m / 60);
    const most = held => { const top = Object.entries(held).sort((a, b) => b[1] - a[1])[0]; return top ? Number(top[0]) : null; };
    return [...book].map(([date, d]) => {
      const day = mean(d.part.DAY), night = mean([d.part.NITE[0] + d.part.DIF[0], d.part.NITE[1] + d.part.DIF[1]]);
      const drift = median(d.drift), coast = median(d.coast);
      return {
        date, hours: hours(d.minutes), complete: d.minutes >= 22 * 60,
        mean: mean([d.sum, d.of]), day, night, spread: day !== null && night !== null ? round(day - night) : null,
        low: d.low, high: d.high, humidHours: hours(d.humid), wetHours: hours(d.wet), vpd: d.pull[1] ? round(d.pull[0] / d.pull[1], 2) : null,
        light: d.fell !== null ? round(d.fell, 2) : d.light, heatHours: hours(d.heat), coolHours: hours(d.cool), vent: d.vent,
        fightHours: hours(d.fight), overshoot: coast === null ? null : round(coast),
        alarmHours: hours(Object.entries(d.alarms).reduce((sum, [name, m]) => sum + (/^NONE$/i.test(name) ? 0 : m), 0)),
        alarms: Object.fromEntries(Object.entries(d.alarms).map(([name, m]) => [name, hours(m)])),
        set: { DIF: most(d.sets.DIF), DAY: most(d.sets.DAY), NITE: most(d.sets.NITE) },
        stageHours: { DIF: hours(d.stage.DIF), DAY: hours(d.stage.DAY), NITE: hours(d.stage.NITE) },
        drift: drift === null ? null : Math.round(drift)
      };
    });
  }

  /* The complete days of a span as one line: what the house averaged, its extremes, and its totals. */
  function week(list) {
    const full = list.filter(d => d.complete);
    if (!full.length) return null;
    const avg = key => { const v = full.map(d => d[key]).filter(finite); return v.length ? round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
    const total = key => round(full.reduce((a, d) => a + (d[key] || 0), 0));
    const alarms = {};
    for (const d of full) for (const [name, h] of Object.entries(d.alarms)) if (!/^NONE$/i.test(name)) alarms[name] = round((alarms[name] || 0) + h);
    const lows = full.map(d => d.low).filter(finite), highs = full.map(d => d.high).filter(finite), drift = median(full.map(d => d.drift));
    return {
      days: full.length, from: full[0].date, to: full[full.length - 1].date,
      mean: avg('mean'), day: avg('day'), night: avg('night'), spread: avg('spread'), vpd: avg('vpd'), light: avg('light'),
      low: lows.length ? Math.min(...lows) : null, high: highs.length ? Math.max(...highs) : null,
      humidHours: total('humidHours'), wetHours: total('wetHours'), heatHours: total('heatHours'), coolHours: total('coolHours'),
      fightHours: total('fightHours'), overshoot: avg('overshoot'), alarmHours: total('alarmHours'), alarms,
      drift: drift === null ? null : Math.round(drift), set: full[full.length - 1].set, stageHours: full[full.length - 1].stageHours
    };
  }

  /* The light a cloudless day gives outdoors at a latitude, and the day's length (FAO-56, equations 21 to 25 and 37:
     three quarters of the radiation above the air reaches the ground near sea level). 2.06 mol of growing light per MJ of sunlight. */
  function clearSky(latitude, date) {
    const at = Date.parse(`${date}T00:00:00Z`);
    if (!finite(latitude) || Math.abs(latitude) > 66 || !Number.isFinite(at)) throw Error('Give a latitude between 66 south and 66 north, and a date.');
    const turn = 2 * Math.PI * (Math.floor((at - Date.UTC(new Date(at).getUTCFullYear(), 0, 0)) / 86400000)) / 365;
    const lat = latitude * Math.PI / 180, tip = 0.409 * Math.sin(turn - 1.39), far = 1 + 0.033 * Math.cos(turn);
    const set = Math.acos(clamp(-Math.tan(lat) * Math.tan(tip), -1, 1));
    const above = 24 * 60 / Math.PI * 0.0820 * far * (set * Math.sin(lat) * Math.sin(tip) + Math.cos(lat) * Math.cos(tip) * Math.sin(set));
    return { light: round(0.75 * above * 2.06), dayHours: round(24 / Math.PI * set, 2) };
  }
  /* How bright a day was, 0 (overcast) to 1 (cloudless), from the light measured outdoors. A quarter of a cloudless day's
     light or less is 0; 85% or more is 1. share is what this sensor reads on a cloudless day, as a part of the light the
     sky gives (skyShare): a sensor shaded by a building for part of the day never reads the whole of it. */
  function sunniness(outdoorLight, latitude, date, share = 1) {
    if (!finite(outdoorLight) || outdoorLight < 0) return null;
    const part = finite(share) && share > 0 ? share : 1;
    return round(clamp((outdoorLight / (clearSky(latitude, date).light * part) - 0.25) / 0.6, 0, 1), 2);
  }
  /* What a light sensor reads on its clearest days, as a part of what a cloudless sky gives: the reading nine days in
     ten fall under, over days [{ date, light }]. Ten days at least, or there is no saying which were clear. */
  function skyShare(list, latitude) {
    const parts = (list || []).filter(d => d && finite(d.light) && d.light > 0).map(d => d.light / clearSky(latitude, d.date).light).sort((a, b) => a - b);
    return parts.length < 10 ? null : round(clamp(parts[Math.min(parts.length - 1, Math.floor(parts.length * 0.9))], 0.1, 1.2), 2);
  }
  /* The share of outdoor light a cover lets in: the middle one of the days that have both readings. Three days at least. */
  function lightFactor(pairs) {
    const shares = (pairs || []).filter(p => finite(p.indoor) && finite(p.outdoor) && p.outdoor >= 2 && p.indoor > 0).map(p => p.indoor / p.outdoor);
    return shares.length < 3 ? null : round(clamp(median(shares), 0.2, 1), 2);
  }

  /* The week's lean, -3 (all leaf) to 3 (all fruit), moved one step by how the plants look. A balanced week moves it back toward 0. */
  function lean(previous, balance) {
    const was = clamp(Math.round(num(previous) || 0), -LEAN, LEAN);
    if (balance === 'leafy') return Math.min(LEAN, was + 1);
    if (balance === 'fruity') return Math.max(-LEAN, was - 1);
    if (balance === 'balanced') return was - Math.sign(was);
    throw Error('Say how the plants look: leafy, balanced or fruity.');
  }
  /* A stem's thickness as a balance, for a crop whose recipe names a balanced stem. */
  function balanceFromStem(crop, millimetres) {
    const range = recipes[crop] && recipes[crop].stem;
    if (!range || !finite(millimetres) || millimetres <= 0) return null;
    return millimetres < range[0] ? 'fruity' : millimetres > range[1] ? 'leafy' : 'balanced';
  }

  function dayHours(settings) {
    const start = minuteOfDay(settings && settings.dayst), end = minuteOfDay(settings && settings.nitst);
    return start === null || end === null || end <= start ? null : (end - start) / 60;
  }

  /* What a house should be set to this week, and what to change.
     input: crop; daysIn (days since planting); sun (0 to 1, the week's brightness); lean (-3 to 3);
     settings (the controller's own: daysp1, nitsp1, difsp1, h1t, c1t, alarm1l, dayst, nitst, dhSp);
     measured (a week(), when there is one).
     The night target follows the light. A lean toward fruit raises the day by the recipe's step, to 9 °F at most and never
     to within 2 °F of the ceiling; a lean toward leaf lowers the day, never under the recipe's own day, and neither moves
     the night. A recipe with no step is not moved: levers names what its source steers by instead.
     A heater comes on at its stage's set point less its offset, so the night's set point is the night target plus that
     offset; cooling starts at the set point plus its offset, so the day's set point is the day target less that, floored
     at the crop's day heat target and day flowering floor plus the heater offset. Where holding that day floor pushes
     cooling start past the day vent target, day-band is flagged.
     Where a week was measured and its nights ran under where the set point in hand should have held them (that set
     point less the heater's offset), the night's set point is raised by that, by 3 °F at most: the same nights give the
     same advice whatever was set, and a heater that ran 3 °F or more short is flagged, not chased. Nights that ran over
     move nothing: warm weather does that, and no set point mends it. While a planting roots in, every stage is set to hold the one temperature, and the band
     the two offsets leave above it is flagged. starts gives, for the day and for the night, the temperature the heater
     comes on under and the one cooling starts over, as the set points and the offsets make them. A night average under
     the crop's limit is flagged too-cold; one reading over its upper limit too-hot, and over its ceiling vent-late.
     Nothing here writes to a controller. */
  function advise(input) {
    const cropKey = input && input.crop;
    const recipe = recipes[cropKey];
    const guideCrop = G.crops[cropKey];
    if (!recipe || !guideCrop) {
      throw Error('There is no climate recipe for this crop yet.');
    }
    const lit = finite(input.sun);
    const sun = lit ? clamp(input.sun, 0, 1) : 0.5;
    const asked = clamp(Math.round(num(input.lean) || 0), -LEAN, LEAN);
    const tilt = recipe.step ? asked : 0;
    const settled = settleTemp(recipe.settle, input.daysIn);
    const settling = settled !== null;
    const night = settling ? settled : recipe.night[0] + (recipe.night[1] - recipe.night[0]) * sun;
    const plain = recipe.day[0] + (recipe.day[1] - recipe.day[0]) * sun;
    const dayLow = Math.max(night + 2, recipe.dayFloor ?? -Infinity, Math.min(plain, recipe.day[0]));
    const day = settling ? settled : clamp(plain + recipe.step * tilt, dayLow, Math.max(plain, recipe.ceiling - 2));
    const plainHeat = recipe.dayHeat ? recipe.dayHeat[0] + (recipe.dayHeat[1] - recipe.dayHeat[0]) * sun : null;
    const dayHeat = plainHeat === null ? null : settling ? settled : clamp(plainHeat, recipe.dayFloor ?? -Infinity, day);
    const s = input.settings || {};
    const heat = clamp(num(s.h1t) ?? 0, 0, 20);
    const cool = clamp(num(s.c1t) ?? 0, 0, 20);
    const m = input.measured || null;
    const lightHours = dayHours(s) ?? 12;
    const base = Math.round(night + heat);
    const ventSet = Math.round(day - cool);
    const dayHeatFloor = Math.max(dayHeat ?? -Infinity, recipe.dayFloor ?? -Infinity);
    const heatSet = finite(dayHeatFloor)
      ? Math.max(Math.round(dayHeatFloor + heat), recipe.dayFloor !== null ? Math.ceil(recipe.dayFloor + heat) : -Infinity)
      : -Infinity;
    const set = { daysp1: settling ? base : Math.max(ventSet, base, heatSet), nitsp1: base };
    const why = { daysp1: settling ? 'settle' : tilt ? 'balance' : 'light', nitsp1: settling ? 'settle' : 'light' };
    const held = num(s.nitsp1);
    const flags = [];
    if (!settling && m && m.days >= 3 && finite(m.night) && held !== null) {
      const short = held - heat - m.night;
      if (short >= 1) {
        set.nitsp1 = Math.round(night + heat + Math.min(short, TRIM));
        why.nitsp1 = 'trim';
      }
      if (short >= TRIM) {
        flags.push({ code: 'heater-short', night: m.night, expected: held - heat, set: held });
      }
    }
    set.nitsp1 = clamp(set.nitsp1, 45, 90);
    set.daysp1 = clamp(Math.max(set.daysp1, set.nitsp1), 45, 90);
    set.difsp1 = set.nitsp1;
    why.difsp1 = why.nitsp1;
    const changes = ['daysp1', 'nitsp1', 'difsp1'].filter(key => num(s[key]) !== set[key]).map(key => ({ key, from: num(s[key]), to: set[key], why: why[key] }));

    const alarm = num(s.alarm1l);
    const heatOn = set.nitsp1 - heat;
    if (!lit) {
      flags.push({ code: 'no-light' });
    }
    if (settling && heat + cool > 3) {
      flags.push({ code: 'settle-band', low: settled, high: settled + heat + cool });
    }
    if (!settling && finite(dayHeatFloor) && set.daysp1 > ventSet && set.daysp1 + cool > day) {
      flags.push({ code: 'day-band', low: round(set.daysp1 - heat), high: round(set.daysp1 + cool), vent: round(day) });
    }
    if (alarm !== null && held !== null && held - heat - alarm < 3) {
      flags.push({ code: 'alarm-at-heat-now', heatOn: held - heat, alarm });
    }
    if (alarm !== null && heatOn - alarm < 3) {
      flags.push({ code: 'alarm-at-heat', heatOn, alarm, suggest: heatOn - 3 });
    }
    if (m) {
      if (finite(m.night) && m.night < recipe.drop[0]) flags.push({ code: 'too-cold', night: m.night, low: m.low ?? null, limit: recipe.drop[0] });
      if (finite(m.high) && m.high > recipe.drop[1]) flags.push({ code: 'too-hot', high: m.high, limit: recipe.drop[1] });
      else if (finite(m.high) && m.high > recipe.ceiling) flags.push({ code: 'vent-late', high: m.high, limit: recipe.ceiling });
      const rawWetLimit = num(input.wetLimit);
      const wetLimit = rawWetLimit !== null && rawWetLimit > 0 ? rawWetLimit : 2;
      if (finite(m.wetHours) && m.days && m.wetHours / m.days >= wetLimit) {
        flags.push({ code: 'humid', hours: m.wetHours, days: m.days, limit: recipe.humid });
      }
      if (finite(m.drift) && Math.abs(m.drift) > 10) flags.push({ code: 'clock', minutes: m.drift });
      if (finite(m.fightHours) && m.days && m.fightHours / m.days >= 1) {
        const coast = finite(m.overshoot) ? Math.ceil(m.overshoot) : null;
        flags.push({ code: 'heat-then-cool', hours: m.fightHours, days: m.days, overshoot: m.overshoot ?? null, cool, suggest: coast !== null && coast + 1 > cool ? coast + 1 : null, dehumidify: num(s.dhSp) || null });
      }
      const loud = Object.entries(m.alarms || {}).sort((a, b) => b[1] - a[1])[0];
      if (loud && m.days && loud[1] / m.days >= 6) flags.push({ code: 'alarm-standing', name: loud[0], hours: loud[1], days: m.days });
    }
    const levers = settling ? [] : !recipe.step ? (asked ? ['fruit-load', 'average'] : [])
      : asked > 0 ? ['spread-wider', 'evening-drop', 'drier-air', 'vent-more'] : asked < 0 ? ['day-lower', 'night-hold', 'damper-air', 'vent-less'] : [];

    const used = settling
      ? [['stages.settle', guideCrop.stages.settle]]
      : [
          ['climate.night', guideCrop.climate.night],
          ['climate.dayVent', guideCrop.climate.dayVent],
          ...(guideCrop.climate.dayHeat ? [['climate.dayHeat', guideCrop.climate.dayHeat]] : []),
          ['bounds.dayCeiling', guideCrop.bounds.dayCeiling],
          ...(guideCrop.bounds.dayFloweringMin ? [['bounds.dayFloweringMin', guideCrop.bounds.dayFloweringMin]] : []),
          ...(tilt ? [['climate.leanStep', guideCrop.climate.leanStep]] : [])
        ];
    const blockedBy = used.map(([path, entry]) => sendBlocker(cropKey, path, entry)).filter(Boolean);
    const canSend = blockedBy.length === 0;

    const targets = {
      night: round(night),
      day: round(day),
      mean: round((day * lightHours + night * (24 - lightHours)) / 24),
      spread: round(day - night),
      humid: recipe.humid
    };
    if (dayHeat !== null) {
      targets.dayHeat = round(dayHeat);
    }
    if (!settling && recipe.nightBand && recipe.nightBand.dull[0] !== recipe.nightBand.dull[1]) {
      targets.nightBand = [
        round(recipe.nightBand.dull[0] + (recipe.nightBand.bright[0] - recipe.nightBand.dull[0]) * sun),
        round(recipe.nightBand.dull[1] + (recipe.nightBand.bright[1] - recipe.nightBand.dull[1]) * sun)
      ];
    }
    if (!settling && recipe.mean24) {
      targets.mean24 = [
        round(recipe.mean24.dull[0] + (recipe.mean24.bright[0] - recipe.mean24.dull[0]) * sun),
        round(recipe.mean24.dull[1] + (recipe.mean24.bright[1] - recipe.mean24.dull[1]) * sun)
      ];
    }
    if (!settling && recipe.dayAir) {
      targets.dayAir = [
        round(recipe.dayAir.dull[0] + (recipe.dayAir.bright[0] - recipe.dayAir.dull[0]) * sun),
        round(recipe.dayAir.dull[1] + (recipe.dayAir.bright[1] - recipe.dayAir.dull[1]) * sun)
      ];
    }

    return {
      crop: cropKey, settling, sun, lean: tilt,
      targets,
      set, starts: { day: { heat: set.daysp1 - heat, cool: set.daysp1 + cool }, night: { heat: set.nitsp1 - heat, cool: set.nitsp1 + cool } },
      changes, flags, levers, sources: recipe.sources, canSend, blockedBy
    };
  }

  const api = { vpd, dewPoint, readLog, days, week, clearSky, sunniness, skyShare, lightFactor, lean, balanceFromStem, advise, sendBlocker, settleTemp, recipes, SOURCES };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFClimate = api;
})(typeof window === 'object' ? window : globalThis);
