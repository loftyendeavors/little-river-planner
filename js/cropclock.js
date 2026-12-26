/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Shadow-mode crop clock rules (#351, Builds A and B): pure hourly thermal and photothermal accumulation,
 * reference-climate requirement over the planner's own days to harvest, missing-hour set-point filling,
 * and dated two-phase climate source lookup for towers. Reads no DOM, stores nothing and moves no date.
 */
(function (root) {
  'use strict';

  const DAY_MS = 86400000;
  const ON_TIME_DAYS = 2;
  const DEFAULT_DAY_START_HOUR = 7;
  const DEFAULT_NIGHT_START_HOUR = 19;

  /* Sourced crop thermal rules. Every figure was verified by opening its cited source (#351):
   * - Tomato: Wolf, Rudich, Marani & Rekah 1986, J. Amer. Soc. Hort. Sci. 111(1):11-16 (10 °C threshold, 26 °C peak/flat).
   * - Cucumber: Perry et al. 1986, HortScience 21(3):419-423, as used in Wehner & Guner 2004, Acta Hort. 637:223-230
   *   (15.5 °C base, reducing 32 °C ceiling: [32 - (T - 32)] - 15.5 above 32 °C, applied per hour).
   * - Lettuce: Ko et al. 2026, Horticulturae 12(7):865 (4 °C GDD base, no upper ceiling; photothermal DLI / (DLI + 5)).
   * - Basil: left without a clock because the Produce Grower summary could not be opened online and the primary
   *   Iowa State study (Walters & Currey 2019, HortScience 54(11):1915-1920) gives 8.2 °C for node appearance
   *   and 11.3 °C for sweet basil fresh mass gain (11.1 °C dry weight gain), rather than 8.3 °C.
   * - Pepper and all other crops: no clock until a base is cited.
   */
  const CROPS = Object.freeze({
    tomato: Object.freeze({
      crop: 'tomato',
      environments: Object.freeze(['heated']),
      baseC: 10,
      ceilingC: 26,
      ceilingMode: 'flat',
      lightKm: null,
      source: 'Wolf, Rudich, Marani & Rekah 1986, J. Amer. Soc. Hort. Sci. 111(1):11-16'
    }),
    cucumber: Object.freeze({
      crop: 'cucumber',
      environments: Object.freeze(['heated']),
      baseC: 15.5,
      ceilingC: 32,
      ceilingMode: 'subtract',
      lightKm: null,
      source: 'Perry et al. 1986, HortScience 21(3):419-423, as used in Wehner & Guner 2004, Acta Hort. 637:223-230'
    }),
    lettuce: Object.freeze({
      crop: 'lettuce',
      environments: Object.freeze(['tower']),
      baseC: 4,
      ceilingC: null,
      ceilingMode: 'none',
      lightKm: 5,
      source: 'Ko et al. 2026, Horticulturae 12(7):865'
    })
  });

  const UNCLOCKED_NOTES = Object.freeze({
    basil: 'Produce Grower article could not be opened; Walters & Currey 2019 (Iowa State, HortScience 54(11):1915-1920) reports Tb = 8.2 C for node appearance and 11.3 C for fresh mass gain, not 8.3 C.',
    pepper: 'No cited base temperature yet.'
  });

  function fin(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function isObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function round1(v) {
    return Math.round(v * 10) / 10;
  }

  function fToC(tempF) {
    if (!fin(tempF)) {
      return null;
    }
    return (tempF - 32) / 1.8;
  }

  function cToF(tempC) {
    if (!fin(tempC)) {
      return null;
    }
    return tempC * 1.8 + 32;
  }

  function validDate(d) {
    if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      return false;
    }
    const ms = Date.parse(d + 'T12:00:00Z');
    if (!Number.isFinite(ms)) {
      return false;
    }
    return new Date(ms).toISOString().slice(0, 10) === d;
  }

  function addDays(dateStr, days) {
    const ms = Date.parse(dateStr + 'T12:00:00Z') + Math.round(days) * DAY_MS;
    return new Date(ms).toISOString().slice(0, 10);
  }

  function diffDays(fromDate, toDate) {
    const a = Date.parse(fromDate + 'T12:00:00Z');
    const b = Date.parse(toDate + 'T12:00:00Z');
    return Math.round((b - a) / DAY_MS);
  }

  function dateRange(fromDate, count) {
    const out = [];
    const n = Math.max(0, Math.round(count));
    for (let i = 0; i < n; i += 1) {
      out.push(addDays(fromDate, i));
    }
    return out;
  }

  function sameDatePriorYear(dateStr, yearsBack) {
    const back = fin(yearsBack) && yearsBack > 0 ? Math.round(yearsBack) : 1;
    const year = Number(dateStr.slice(0, 4)) - back;
    const month = dateStr.slice(5, 7);
    const day = dateStr.slice(8, 10);
    const candidate = String(year).padStart(4, '0') + '-' + month + '-' + day;
    if (validDate(candidate)) {
      return candidate;
    }
    if (month === '02' && day === '29') {
      return String(year).padStart(4, '0') + '-02-28';
    }
    return candidate;
  }

  function normalizeEnv(env) {
    if (typeof env !== 'string') {
      return null;
    }
    const key = env.trim().toLowerCase();
    if (key === 'heated' || key === 'greenhouse' || key === 'heated-house' || key === 'heated_house' || key === 'house') {
      return 'heated';
    }
    if (key === 'tower' || key === 'towers') {
      return 'tower';
    }
    if (key === 'field' || key === 'open' || key === 'open-ground') {
      return 'field';
    }
    if (key === 'tunnel' || key === 'high-tunnel' || key === 'unheated-tunnel') {
      return 'tunnel';
    }
    return key || null;
  }

  function normalizeCropKey(crop) {
    if (!crop) {
      return null;
    }
    if (isObj(crop)) {
      if (crop.micro === true) {
        return null;
      }
      const fromId = normalizeCropKey(crop.id || crop.cropId || '');
      if (fromId) {
        return fromId;
      }
      return normalizeCropKey(crop.name || '');
    }
    if (typeof crop !== 'string') {
      return null;
    }
    const raw = crop.trim().toLowerCase();
    if (!raw || raw.startsWith('mg_') || /^micro\b/.test(raw)) {
      return null;
    }
    if (raw === 'tomato' || raw === 'tomato_cherry' || raw === 'tomato_grape' || /\btomato(es)?\b/.test(raw)) {
      return 'tomato';
    }
    if (raw === 'cucumber' || raw === 'cucumber_pickling' || /\bcucumber(s)?\b/.test(raw)) {
      return 'cucumber';
    }
    if (
      raw === 'lettuce' ||
      raw === 'lettuce_head' ||
      raw === 'salanova' ||
      raw === 'little_gem' ||
      raw === 'lettuce_mix' ||
      /\b(lettuce|salanova|little\s+gem|romaine)\b/.test(raw)
    ) {
      return 'lettuce';
    }
    if (raw === 'basil' || /\bbasil\b/.test(raw)) {
      return 'basil';
    }
    if (raw === 'pepper' || /\bpepper(s)?\b/.test(raw)) {
      return 'pepper';
    }
    return null;
  }

  function ruleFor(crop, env) {
    const key = normalizeCropKey(crop);
    if (!key || !Object.prototype.hasOwnProperty.call(CROPS, key)) {
      return null;
    }
    const rule = CROPS[key];
    if (env === undefined) {
      return rule;
    }
    const normEnv = normalizeEnv(env);
    if (!normEnv || !rule.environments.includes(normEnv)) {
      return null;
    }
    return rule;
  }

  function effectiveTempC(tempC, rule) {
    if (!fin(tempC) || !rule || !fin(rule.baseC)) {
      return null;
    }
    if (rule.ceilingMode === 'flat' && fin(rule.ceilingC)) {
      return Math.min(tempC, rule.ceilingC);
    }
    if (rule.ceilingMode === 'subtract' && fin(rule.ceilingC)) {
      if (tempC <= rule.ceilingC) {
        return tempC;
      }
      return rule.ceilingC - (tempC - rule.ceilingC);
    }
    return tempC;
  }

  function hourDegreeDays(tempC, ruleOrCrop) {
    const rule = isObj(ruleOrCrop) && fin(ruleOrCrop.baseC) ? ruleOrCrop : ruleFor(ruleOrCrop);
    if (!rule || !fin(tempC)) {
      return null;
    }
    const eff = effectiveTempC(tempC, rule);
    return Math.max(0, eff - rule.baseC) / 24;
  }

  function lightScale(dli, ruleOrCrop) {
    const rule = isObj(ruleOrCrop) && Object.prototype.hasOwnProperty.call(ruleOrCrop, 'lightKm')
      ? ruleOrCrop
      : ruleFor(ruleOrCrop);
    if (!rule || !fin(rule.lightKm) || !fin(dli) || dli < 0) {
      return null;
    }
    return dli / (dli + rule.lightKm);
  }

  function parseHourSlot(value) {
    if (fin(value)) {
      const h = Math.trunc(value);
      if (h >= 0 && h <= 23 && h === value) {
        return h;
      }
      return null;
    }
    if (typeof value === 'string') {
      const m = /^(\d{1,2})(?::00)?$/.exec(value.trim());
      if (m) {
        const h = Number(m[1]);
        if (h >= 0 && h <= 23) {
          return h;
        }
      }
    }
    return null;
  }

  function parseStartHour(value) {
    if (fin(value)) {
      if (value >= 0 && value < 24) {
        return value;
      }
      return null;
    }
    if (typeof value === 'string') {
      const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
      if (m) {
        const h = Number(m[1]);
        const min = Number(m[2]);
        if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
          return h + min / 60;
        }
      }
      return parseHourSlot(value);
    }
    return null;
  }

  function readingTempC(row) {
    if (!isObj(row)) {
      return null;
    }
    if (fin(row.tempC)) {
      return row.tempC;
    }
    if (row.temp_c !== undefined && row.temp_c !== '' && fin(Number(row.temp_c))) {
      return Number(row.temp_c);
    }
    const fCandidates = [row.tempF, row.temp_f, typeof row.t === 'number' ? row.t : undefined];
    for (const v of fCandidates) {
      if (fin(v)) {
        return fToC(v);
      }
    }
    for (const key of ['tempF', 'temp_f']) {
      const raw = row[key];
      if (typeof raw === 'string' && raw.trim() !== '') {
        const parsed = Number(raw);
        if (fin(parsed)) {
          return fToC(parsed);
        }
      }
    }
    return null;
  }

  function indexReadings(readings) {
    const byDay = new Map();
    if (!Array.isArray(readings)) {
      return byDay;
    }
    for (const row of readings) {
      if (!isObj(row)) {
        continue;
      }
      const date = row.date || row.local_date;
      if (!validDate(date)) {
        continue;
      }
      const hour = parseHourSlot(
        row.hour !== undefined ? row.hour : row.local_hour !== undefined ? row.local_hour : row.t
      );
      if (hour === null) {
        continue;
      }
      const tc = readingTempC(row);
      if (tc === null) {
        continue;
      }
      let slots = byDay.get(date);
      if (!slots) {
        slots = new Array(24).fill(null);
        byDay.set(date, slots);
      }
      if (slots[hour] === null) {
        slots[hour] = tc;
      }
    }
    return byDay;
  }

  function resolveSetPointForHour(spec, date, hour) {
    if (!spec) {
      return null;
    }
    if (typeof spec === 'function') {
      return resolveSetPointForHour(spec(date, hour), date, hour);
    }
    if (fin(spec)) {
      return fToC(spec);
    }
    if (!isObj(spec)) {
      return null;
    }
    if (isObj(spec.byDate)) {
      if (spec.byDate[date] !== undefined) {
        const hit = resolveSetPointForHour(spec.byDate[date], date, hour);
        if (hit !== null) {
          return hit;
        }
      }
      if (spec.fallback !== undefined) {
        return resolveSetPointForHour(spec.fallback, date, hour);
      }
      return null;
    }
    if (Array.isArray(spec.hoursC) && fin(spec.hoursC[hour])) {
      return spec.hoursC[hour];
    }
    if (Array.isArray(spec.hoursF) && fin(spec.hoursF[hour])) {
      return fToC(spec.hoursF[hour]);
    }
    if (fin(spec.tempC)) {
      return spec.tempC;
    }
    if (fin(spec.tempF)) {
      return fToC(spec.tempF);
    }
    if (fin(spec.sp)) {
      return fToC(spec.sp);
    }
    const dayC = fin(spec.dayC)
      ? spec.dayC
      : fin(spec.dayF)
        ? fToC(spec.dayF)
        : fin(spec.set_day)
          ? fToC(spec.set_day)
          : fin(spec.daysp)
            ? fToC(spec.daysp)
            : fin(spec.day)
              ? fToC(spec.day)
              : null;
    const nightC = fin(spec.nightC)
      ? spec.nightC
      : fin(spec.nightF)
        ? fToC(spec.nightF)
        : fin(spec.set_night)
          ? fToC(spec.set_night)
          : fin(spec.nitsp)
            ? fToC(spec.nitsp)
            : fin(spec.night)
              ? fToC(spec.night)
              : fin(spec.nite)
                ? fToC(spec.nite)
                : null;
    const difC = fin(spec.difC)
      ? spec.difC
      : fin(spec.difF)
        ? fToC(spec.difF)
        : fin(spec.difsp)
          ? fToC(spec.difsp)
          : fin(spec.dif)
            ? fToC(spec.dif)
            : null;
    if (dayC === null && nightC === null) {
      return null;
    }
    if (dayC === null) {
      return nightC;
    }
    if (nightC === null) {
      return dayC;
    }
    const dayStart = parseStartHour(spec.dayStartHour ?? spec.dayst) ?? DEFAULT_DAY_START_HOUR;
    const nightStart = parseStartHour(spec.nightStartHour ?? spec.nitst) ?? DEFAULT_NIGHT_START_HOUR;
    const difStart = parseStartHour(spec.difStartHour ?? spec.difst);
    const mid = hour + 0.5;
    if (difC !== null && difStart !== null && difStart < dayStart && mid >= difStart && mid < dayStart) {
      return difC;
    }
    if (dayStart < nightStart) {
      return mid >= dayStart && mid < nightStart ? dayC : nightC;
    }
    return mid >= dayStart || mid < nightStart ? dayC : nightC;
  }

  function lookupDli(dliSource, date) {
    if (!dliSource) {
      return null;
    }
    if (typeof dliSource === 'function') {
      const v = dliSource(date);
      return fin(v) && v >= 0 ? v : null;
    }
    if (dliSource instanceof Map) {
      const v = dliSource.get(date);
      return fin(v) && v >= 0 ? v : null;
    }
    if (isObj(dliSource)) {
      const v = dliSource[date];
      return fin(v) && v >= 0 ? v : null;
    }
    return null;
  }

  function dateInSpans(date, spans) {
    if (typeof spans === 'function') {
      return !!spans(date);
    }
    if (!Array.isArray(spans)) {
      return false;
    }
    for (const span of spans) {
      if (!isObj(span)) {
        continue;
      }
      const from = span.from || span.start;
      const to = span.to || span.end;
      if (validDate(from) && validDate(to) && date >= from && date <= to) {
        return true;
      }
    }
    return false;
  }

  /**
   * Accumulates hourly thermal (and, for leafy tower crops with DLI, photothermal) degree-days
   * over an inclusive date span [fromDate, toDate].
   */
  function sumWindow(options) {
    const opts = isObj(options) ? options : {};
    const rule = isObj(opts.rule) && fin(opts.rule.baseC) ? opts.rule : ruleFor(opts.crop, opts.env);
    if (!rule) {
      return null;
    }
    const fromDate = opts.fromDate;
    const toDate = opts.toDate;
    if (!validDate(fromDate) || !validDate(toDate) || toDate < fromDate) {
      return null;
    }
    const daysCount = diffDays(fromDate, toDate) + 1;
    const dates = dateRange(fromDate, daysCount);
    const byDay = opts.indexedReadings instanceof Map ? opts.indexedReadings : indexReadings(opts.readings || []);
    const fillMissing = opts.fillMissing !== false;
    const setPoints = opts.setPoints || null;
    const dliMap = opts.dliByDate || opts.dli || null;

    let degreeDays = 0;
    let lightDegreeDays = 0;
    let observedHours = 0;
    let missingHours = 0;
    let filledHours = 0;
    let unfilledHours = 0;
    let missingDliDays = 0;
    const daily = [];

    for (const date of dates) {
      const slots = byDay.get(date) || null;
      let daySum = 0;
      let dayObs = 0;
      let dayMiss = 0;
      let dayFill = 0;
      for (let h = 0; h < 24; h += 1) {
        const measuredC = slots ? slots[h] : null;
        if (measuredC !== null) {
          dayObs += 1;
          daySum += hourDegreeDays(measuredC, rule);
        } else {
          dayMiss += 1;
          const spC = fillMissing ? resolveSetPointForHour(setPoints, date, h) : null;
          if (spC !== null) {
            dayFill += 1;
            daySum += hourDegreeDays(spC, rule);
          } else {
            unfilledHours += 1;
          }
        }
      }
      observedHours += dayObs;
      missingHours += dayMiss;
      filledHours += dayFill;
      degreeDays += daySum;

      let dayLightSum = null;
      let dli = null;
      if (fin(rule.lightKm)) {
        dli = lookupDli(dliMap, date);
        if (dli !== null) {
          dayLightSum = daySum * (dli / (dli + rule.lightKm));
          lightDegreeDays += dayLightSum;
        } else {
          missingDliDays += 1;
        }
      }
      daily.push({
        date,
        degreeDays: daySum,
        lightDegreeDays: dayLightSum,
        dli,
        observedHours: dayObs,
        missingHours: dayMiss,
        filledHours: dayFill
      });
    }

    return {
      crop: rule.crop,
      fromDate,
      toDate,
      days: daysCount,
      totalHours: daysCount * 24,
      observedHours,
      missingHours,
      filledHours,
      unfilledHours,
      degreeDays,
      degreeDaysRounded: round1(degreeDays),
      lightAvailable: fin(rule.lightKm) && missingDliDays === 0,
      lightDegreeDays: fin(rule.lightKm) && missingDliDays === 0 ? lightDegreeDays : null,
      lightDegreeDaysRounded: fin(rule.lightKm) && missingDliDays === 0 ? round1(lightDegreeDays) : null,
      missingDliDays: fin(rule.lightKm) ? missingDliDays : 0,
      daily
    };
  }

  function prepareClimateSources(rawSources) {
    const map = new Map();
    if (!isObj(rawSources)) {
      return map;
    }
    for (const [id, src] of Object.entries(rawSources)) {
      if (!isObj(src)) {
        continue;
      }
      const outdoor = src.outdoor === true || src.kind === 'outdoor';
      map.set(id, {
        id,
        outdoor,
        byDay: src.indexedReadings instanceof Map ? src.indexedReadings : indexReadings(src.readings || []),
        referenceByDay: src.referenceReadings
          ? indexReadings(src.referenceReadings)
          : null,
        setPoints: outdoor ? null : src.setPoints || null,
        inCrop: src.inCrop !== undefined ? src.inCrop : null,
        dli: src.dliByDate || src.dli || null,
        referenceDli: src.referenceDliByDate || src.referenceDli || src.dliByDate || src.dli || null
      });
    }
    return map;
  }

  function pickTowerSourceId(date, towerSchedule) {
    if (!Array.isArray(towerSchedule)) {
      return null;
    }
    for (const entry of towerSchedule) {
      if (!isObj(entry)) {
        continue;
      }
      const from = entry.from || entry.start;
      const to = entry.to || entry.end;
      const sourceId = entry.source || entry.sourceId || entry.house;
      if (typeof sourceId === 'string' && sourceId && validDate(from) && validDate(to) && date >= from && date <= to) {
        return sourceId;
      }
    }
    return null;
  }

  function computeDayActual(source, date, rule) {
    const slots = source.byDay.get(date) || null;
    let sum = 0;
    let observed = 0;
    let missing = 0;
    let filled = 0;
    let unfilled = 0;
    for (let h = 0; h < 24; h += 1) {
      const tc = slots ? slots[h] : null;
      if (tc !== null) {
        observed += 1;
        sum += hourDegreeDays(tc, rule);
      } else {
        missing += 1;
        const spC = source.outdoor ? null : resolveSetPointForHour(source.setPoints, date, h);
        if (spC !== null) {
          filled += 1;
          sum += hourDegreeDays(spC, rule);
        } else {
          unfilled += 1;
        }
      }
    }
    let lightSum = null;
    if (fin(rule.lightKm)) {
      const dli = lookupDli(source.dli, date);
      if (dli !== null) {
        lightSum = sum * (dli / (dli + rule.lightKm));
      }
    }
    return {
      sum,
      lightSum,
      observed,
      missing,
      filled,
      unfilled
    };
  }

  function computeDayReference(source, targetDate, rule, referenceYearOffset) {
    const refDate = sameDatePriorYear(targetDate, referenceYearOffset);
    const refTable = source.referenceByDay || source.byDay;
    const slots = refTable.get(refDate) || null;
    const hasReadings = !!slots && slots.some(v => v !== null);
    const inCrop = source.outdoor
      ? hasReadings
      : source.inCrop === null
        ? hasReadings
        : dateInSpans(refDate, source.inCrop);

    if (source.outdoor) {
      if (!hasReadings) {
        return { ok: false, reason: 'missing-outdoor-reference', refDate };
      }
      let sum = 0;
      let observed = 0;
      let missing = 0;
      for (let h = 0; h < 24; h += 1) {
        const tc = slots[h];
        if (tc !== null) {
          observed += 1;
          sum += hourDegreeDays(tc, rule);
        } else {
          missing += 1;
        }
      }
      if (missing > 0) {
        return { ok: false, reason: 'incomplete-outdoor-reference', refDate, missingHours: missing };
      }
      let lightSum = null;
      if (fin(rule.lightKm)) {
        const dli = lookupDli(source.referenceDli, refDate);
        if (dli !== null) {
          lightSum = sum * (dli / (dli + rule.lightKm));
        }
      }
      return {
        ok: true,
        basis: 'history',
        refDate,
        sum,
        lightSum,
        historyHours: observed,
        setPointHours: 0
      };
    }

    if (inCrop && hasReadings) {
      let sum = 0;
      let historyHours = 0;
      let setPointHours = 0;
      for (let h = 0; h < 24; h += 1) {
        const tc = slots[h];
        if (tc !== null) {
          historyHours += 1;
          sum += hourDegreeDays(tc, rule);
        } else {
          const spC = resolveSetPointForHour(source.setPoints, refDate, h)
            ?? resolveSetPointForHour(source.setPoints, targetDate, h);
          if (spC === null) {
            return { ok: false, reason: 'missing-reference-setpoints', refDate };
          }
          setPointHours += 1;
          sum += hourDegreeDays(spC, rule);
        }
      }
      let lightSum = null;
      if (fin(rule.lightKm)) {
        const dli = lookupDli(source.referenceDli, refDate);
        if (dli !== null) {
          lightSum = sum * (dli / (dli + rule.lightKm));
        }
      }
      return {
        ok: true,
        basis: setPointHours > 0 ? 'history-with-setpoints' : 'history',
        refDate,
        sum,
        lightSum,
        historyHours,
        setPointHours
      };
    }

    let sum = 0;
    for (let h = 0; h < 24; h += 1) {
      const spC = resolveSetPointForHour(source.setPoints, targetDate, h)
        ?? resolveSetPointForHour(source.setPoints, refDate, h);
      if (spC === null) {
        return { ok: false, reason: 'missing-reference-setpoints', refDate };
      }
      sum += hourDegreeDays(spC, rule);
    }
    let lightSum = null;
    if (fin(rule.lightKm)) {
      const dli = lookupDli(source.referenceDli, refDate) ?? lookupDli(source.dli, targetDate);
      if (dli !== null) {
        lightSum = sum * (dli / (dli + rule.lightKm));
      }
    }
    return {
      ok: true,
      basis: 'setpoints',
      refDate,
      sum,
      lightSum,
      historyHours: 0,
      setPointHours: 24
    };
  }

  function projectHarvest(startDate, plannedDays, needed, dailyRate, actualDailyValues) {
    if (!fin(needed) || needed <= 0 || !fin(dailyRate) || dailyRate <= 0) {
      return null;
    }
    let accumulated = 0;
    let reachedAtDays = null;
    for (let i = 0; i < actualDailyValues.length; i += 1) {
      const add = actualDailyValues[i];
      const next = accumulated + add;
      if (reachedAtDays === null && next >= needed) {
        const frac = add > 0 ? (needed - accumulated) / add : 0;
        reachedAtDays = i + Math.max(0, Math.min(1, frac));
      }
      accumulated = next;
    }
    const elapsedDays = actualDailyValues.length;
    const remaining = Math.max(0, needed - accumulated);
    const estimatedDays = reachedAtDays !== null
      ? reachedAtDays
      : elapsedDays + remaining / dailyRate;
    const daysAhead = plannedDays - estimatedDays;
    const shiftDays = estimatedDays - plannedDays;
    const status = Math.abs(daysAhead) < ON_TIME_DAYS
      ? 'on-time'
      : daysAhead > 0
        ? 'ahead'
        : 'behind';
    return {
      needed,
      neededRounded: round1(needed),
      referenceDailyRate: dailyRate,
      accumulated,
      accumulatedRounded: round1(accumulated),
      remaining,
      remainingRounded: round1(remaining),
      elapsedDays,
      plannedDays,
      estimatedDays,
      daysAhead,
      daysAheadRounded: round1(daysAhead),
      shiftDays,
      shiftDaysRounded: round1(shiftDays),
      status,
      plannedHarvestDate: addDays(startDate, plannedDays),
      estimatedHarvestDate: addDays(startDate, Math.round(estimatedDays))
    };
  }

  /**
   * Pure shadow-mode first-pick estimate for one planting.
   *
   * Inputs:
   * - crop: crop id, name, or crop object
   * - env: 'heated' (or 'greenhouse') | 'tower' (open 'field' and unheated 'tunnel' get no clock)
   * - startDate (or sowDate + fieldDate): YYYY-MM-DD start of the clocked growth span, with optional
   *   two-phase split [sowDate, fieldDate) in nurserySource and [fieldDate, harvest) on towerSchedule
   * - daysToHarvest: planner's own days from startDate to planned first pick
   * - asOfDate: last complete farm day observed (inclusive), or null/before startDate for day-one check
   * - house / nurserySource / towerSchedule: source id(s); towerSchedule is [{ from, to, source }]
   * - sources: { [sourceId]: { readings, referenceReadings?, setPoints?, inCrop?, outdoor?, dliByDate?, referenceDliByDate? } }
   */
  function estimatePlanting(input) {
    if (!isObj(input)) {
      return { supported: false, hasFigure: false, reason: 'invalid-input' };
    }
    const cropKey = normalizeCropKey(input.crop);
    const normEnv = normalizeEnv(input.env);
    if (!normEnv || (normEnv !== 'heated' && normEnv !== 'tower')) {
      return {
        supported: false,
        hasFigure: false,
        crop: cropKey,
        env: normEnv,
        reason: 'unsupported-environment'
      };
    }
    const rule = ruleFor(input.crop, normEnv);
    if (!rule) {
      return {
        supported: false,
        hasFigure: false,
        crop: cropKey,
        env: normEnv,
        reason: cropKey && UNCLOCKED_NOTES[cropKey] ? 'unverified-or-uncited-crop' : 'no-crop-clock',
        note: cropKey && UNCLOCKED_NOTES[cropKey] ? UNCLOCKED_NOTES[cropKey] : null
      };
    }

    const sowDate = validDate(input.sowDate) ? input.sowDate : null;
    const fieldDate = validDate(input.fieldDate) ? input.fieldDate : null;
    const startDate = validDate(input.startDate)
      ? input.startDate
      : normEnv === 'tower' && sowDate
        ? sowDate
        : fieldDate || sowDate;
    const plannedDays = fin(input.daysToHarvest) ? Math.round(input.daysToHarvest) : 0;
    if (!startDate || plannedDays <= 0) {
      return {
        supported: true,
        hasFigure: false,
        crop: rule.crop,
        env: normEnv,
        reason: 'invalid-planting-window'
      };
    }

    const sources = prepareClimateSources(
      isObj(input.sources)
        ? input.sources
        : typeof input.house === 'string' && input.house
          ? {
              [input.house]: {
                readings: input.readings || [],
                referenceReadings: input.referenceReadings || null,
                setPoints: input.setPoints || null,
                inCrop: input.inCrop !== undefined ? input.inCrop : null,
                dliByDate: input.dliByDate || null,
                referenceDliByDate: input.referenceDliByDate || null
              }
            }
          : {}
    );

    const plannedDates = dateRange(startDate, plannedDays);
    const asOfDate = validDate(input.asOfDate) ? input.asOfDate : null;
    const elapsedDays = asOfDate && asOfDate >= startDate ? diffDays(startDate, asOfDate) + 1 : 0;
    const allDatesCount = Math.max(plannedDays, elapsedDays);
    const allDates = dateRange(startDate, allDatesCount);

    const daySources = [];
    const unmappedDates = [];
    for (const d of allDates) {
      let sourceId = null;
      if (normEnv === 'tower') {
        if (sowDate && fieldDate && d >= sowDate && d < fieldDate) {
          sourceId = input.nurserySource || input.nurseryHouse || null;
        } else {
          sourceId = pickTowerSourceId(d, input.towerSchedule);
        }
      } else {
        if (sowDate && fieldDate && startDate === sowDate && d < fieldDate && (input.nurserySource || input.nurseryHouse)) {
          sourceId = input.nurserySource || input.nurseryHouse;
        } else {
          sourceId = input.house || input.source || null;
        }
      }
      if (!sourceId || !sources.has(sourceId)) {
        unmappedDates.push(d);
      } else {
        daySources.push({ date: d, source: sources.get(sourceId) });
      }
    }

    if (unmappedDates.length > 0) {
      return {
        supported: true,
        hasFigure: false,
        crop: rule.crop,
        env: normEnv,
        reason: normEnv === 'tower' ? 'outside-tower-climate-span' : 'missing-climate-source',
        unmappedDates
      };
    }

    const refOffset = fin(input.referenceYearOffset) ? input.referenceYearOffset : 1;
    let needed = 0;
    let neededLight = 0;
    let refLightOk = fin(rule.lightKm);
    let referenceHistoryHours = 0;
    let referenceSetPointHours = 0;
    for (let i = 0; i < plannedDays; i += 1) {
      const { date, source } = daySources[i];
      const ref = computeDayReference(source, date, rule, refOffset);
      if (!ref.ok) {
        return {
          supported: true,
          hasFigure: false,
          crop: rule.crop,
          env: normEnv,
          reason: ref.reason,
          failedDate: date,
          referenceDate: ref.refDate
        };
      }
      needed += ref.sum;
      referenceHistoryHours += ref.historyHours;
      referenceSetPointHours += ref.setPointHours;
      if (refLightOk) {
        if (ref.lightSum !== null) {
          neededLight += ref.lightSum;
        } else {
          refLightOk = false;
        }
      }
    }

    if (needed <= 0) {
      return {
        supported: true,
        hasFigure: false,
        crop: rule.crop,
        env: normEnv,
        reason: 'zero-reference-thermal-time'
      };
    }

    const actualThermalDays = [];
    const actualLightDays = [];
    let actualLightOk = refLightOk;
    let observedHours = 0;
    let missingHours = 0;
    let filledHours = 0;
    let unfilledHours = 0;

    for (let i = 0; i < elapsedDays; i += 1) {
      const { date, source } = daySources[i];
      const act = computeDayActual(source, date, rule);
      if (source.outdoor && act.unfilled > 0) {
        return {
          supported: true,
          hasFigure: false,
          crop: rule.crop,
          env: normEnv,
          reason: 'missing-outdoor-readings',
          failedDate: date,
          missingHours: act.missing
        };
      }
      if (!source.outdoor && act.unfilled > 0) {
        return {
          supported: true,
          hasFigure: false,
          crop: rule.crop,
          env: normEnv,
          reason: 'missing-setpoints-for-gap',
          failedDate: date,
          unfilledHours: act.unfilled
        };
      }
      observedHours += act.observed;
      missingHours += act.missing;
      filledHours += act.filled;
      unfilledHours += act.unfilled;
      actualThermalDays.push(act.sum);
      if (actualLightOk) {
        if (act.lightSum !== null) {
          actualLightDays.push(act.lightSum);
        } else {
          actualLightOk = false;
        }
      }
    }

    const thermal = projectHarvest(
      startDate,
      plannedDays,
      needed,
      needed / plannedDays,
      actualThermalDays
    );

    let light = null;
    if (fin(rule.lightKm)) {
      if (actualLightOk && neededLight > 0) {
        light = {
          available: true,
          ...projectHarvest(
            startDate,
            plannedDays,
            neededLight,
            neededLight / plannedDays,
            actualLightDays
          )
        };
      } else {
        light = {
          available: false,
          reason: 'missing-dli'
        };
      }
    }

    const usedSources = [...new Set(daySources.slice(0, Math.max(plannedDays, elapsedDays)).map(x => x.source.id))];
    const usesOutdoor = daySources.some(x => x.source.outdoor);

    return {
      supported: true,
      hasFigure: true,
      crop: rule.crop,
      env: normEnv,
      rule,
      startDate,
      asOfDate,
      plannedDays,
      plannedHarvestDate: plannedDates.length ? addDays(startDate, plannedDays) : startDate,
      sourcesUsed: usedSources,
      airBasedNote: normEnv === 'tower' && usesOutdoor
        ? 'Air-based: tower solution and root-zone temperature are not read and can part from outdoor air temperature.'
        : null,
      hours: {
        observed: observedHours,
        missing: missingHours,
        filledFromSetPoints: filledHours,
        unfilled: unfilledHours,
        referenceHistory: referenceHistoryHours,
        referenceSetPoints: referenceSetPointHours
      },
      thermal,
      light
    };
  }

  const api = Object.freeze({
    ON_TIME_DAYS,
    CROPS,
    UNCLOCKED_NOTES,
    fToC,
    cToF,
    addDays,
    diffDays,
    sameDatePriorYear,
    normalizeEnv,
    normalizeCropKey,
    ruleFor,
    effectiveTempC,
    hourDegreeDays,
    lightScale,
    indexReadings,
    resolveSetPointForHour,
    sumWindow,
    estimatePlanting
  });

  root.LRFCropClock = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
