/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* House disease risk rules (#1206 PR 1, rules.md, climate-charts round 7).
 * Pure rules only: no screen, no saved plan fields, no network, nothing sent to a controller, no product
 * named. Uses js/farmcore.js (standing crops), js/diseaseweather.js (wet leaves & reading helpers), and
 * js/climate.js (dew point, zero duplicated Tetens/Magnus formulas). Every figure carries its source and
 * final: false. Septoria's High line is left null after reading Madden et al. (1978) directly (#1206). */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const C = node ? require('./climate.js') : root.LRFClimate;
  const F = node ? require('./farmcore.js') : root.LRFCore;
  const DW = node ? require('./diseaseweather.js') : root.LRFDiseaseWeather;
  if (!C || !F || !DW || !DW._util) {
    throw Error('diseaserisk needs js/climate.js, js/farmcore.js and js/diseaseweather.js loaded first.');
  }

  const { localParts, isIsoDate, addIsoDays, isoDayDiff, localToUtcMs, flattenReadings, normalizeOne } = DW._util;
  const DAY_MS = 86400000;
  const EPS = 1e-9;
  const DEFAULT_TZ = 'America/New_York';
  const DEFAULT_LAT = 41.63;
  const DEFAULT_LON = -70.39;
  const CACHE_VERSION = 1;
  const DEFAULT_CACHE_PREFIX = `lrf.diseaserisk.v${CACHE_VERSION}`;

  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const round = (v, p = 1) => {
    const n = Number(v.toFixed(p));
    return Object.is(n, -0) ? 0 : n;
  };
  const pad2 = n => String(n).padStart(2, '0');
  const tzOf = cfg => (cfg && typeof cfg.timeZone === 'string' && cfg.timeZone.trim() ? cfg.timeZone.trim() : DEFAULT_TZ);

  /* ---------- Verified sources (docs/data/pests-and-diseases/sources.csv) ---------- */
  const UM = 'https://www.umass.edu/agriculture-food-environment/';
  const UV = `${UM}vegetable/fact-sheets/`;
  const UG = `${UM}greenhouse-floriculture/fact-sheets/`;
  const SOURCES = Object.fromEntries([
    ['um-lm', 'UMass: tomato leaf mold', `${UV}tomato-leaf-mold`],
    ['um-bot', 'UMass: Botrytis of greenhouse crops', `${UG}botrytis-blight-of-greenhouse-crops`],
    ['um-botcf', 'UMass: Botrytis of cut flowers', `${UG}botrytis-blight-of-cut-flowers`],
    ['um-sep', 'UMass: Septoria leaf spot', `${UV}solanaceous-septoria-leaf-spot`],
    ['um-tpm', 'UMass: tomato powdery mildew', `${UV}solanaceous-powdery-mildew`],
    ['um-bs', 'UMass: bacterial spot', `${UV}solanaceous-bacterial-spot`],
    ['um-speck', 'UMass: bacterial speck', `${UV}tomato-bacterial-speck`],
    ['um-cdm', 'UMass: cucurbit downy mildew', `${UV}cucurbits-downy-mildew`],
    ['um-cpm', 'UMass: cucurbit powdery mildew', `${UV}cucurbits-powdery-mildew`],
    ['um-bdm', 'UMass: basil downy mildew', `${UV}basil-downy-mildew`],
    ['um-ldm', 'UMass: lettuce downy mildew', `${UV}lettuce-downy-mildew`],
    ['um-pmo', 'UMass: ornamental powdery mildew', `${UG}powdery-mildew-diseases-of-ornamental-plants`],
    ['um-dmo', 'UMass: ornamental downy mildew', `${UG}downy-mildews-of-ornamental-plants`],
    ['um-notes', 'UMass Vegetable Notes 2026', `${UM}vegetable/newsletters/vegetable-notes/vegetable-notes-2026-vol-381`],
    ['umn-spot', 'Minnesota: bacterial spot', 'https://extension.umn.edu/disease-management/bacterial-spot-tomato-and-pepper'],
    ['osu-speck', 'Ohio State: bacterial speck', 'https://u.osu.edu/vegetablediseasefacts/?p=215'],
    ['ucipm-tomcast', 'UC IPM: FAST / TOM-CAST table', 'https://ipm.ucanr.edu/DISEASE/DATABASE/dsvtable.html'],
    ['uconn-eb', 'UConn: tomato early blight', 'https://ipm.cahnr.uconn.edu/early-blight-management-in-fresh-market-tomatoes/'],
    ['rut-tomcast', 'Rutgers: tomato report (2012)', 'https://plant-pest-advisory.rutgers.edu/wp-content/uploads/2013/01/7-31-12-Tomato-Report.pdf'],
    ['fast-1978', 'Madden et al. (1978) Phytopathology 68:1354', 'https://www.apsnet.org/publications/phytopathology/backissues/Documents/1978Articles/Phyto68n09_1354.pdf'],
    ['plant-dis-1986', 'Pscheidt & Stevenson (1986) Plant Disease 70:915', 'https://www.apsnet.org/publications/plantdisease/backissues/Documents/1986Articles/PlantDisease70n10_915.PDF'],
    ['osu-tpm', 'Ohio State: tomato powdery mildew', 'https://u.osu.edu/hightunneldiseasefacts/?p=202'],
    ['uconn-tpm', 'UConn: tomato powdery mildew', 'https://ipm.cahnr.uconn.edu/wp-content/uploads/sites/3216/2022/12/2020powderymildewongreenhousetomatoesfinal.pdf'],
    ['inrae-tpm', 'INRAE: tomato powdery mildew', 'https://ephytia.inrae.fr/en/C/5286/Tomato-Biology-epidemiology'],
    ['jacob', 'Jacob et al. (2008) Phytopathology 98:270', 'https://apsnet.org/publications/phytopathology/2008/March/Pages/98_3_270.aspx'],
    ['psu-bot', 'Penn State: greenhouse Botrytis', 'https://extension.psu.edu/managing-botrytis-or-gray-mold-in-the-greenhouse'],
    ['uconn-bot', 'UConn: Botrytis blight (2023)', 'https://ipm.cahnr.uconn.edu/wp-content/uploads/sites/3216/2023/12/2023botrytisblightfactsheetfinal.pdf'],
    ['omafra-ppm', 'Ontario: pepper powdery mildew', 'https://www.omafra.gov.on.ca/IPM/english/peppers/diseases-and-disorders/powdery-mildew.html'],
    ['ab-pep', 'Alberta: sweet pepper diseases', 'https://www.alberta.ca/diseases-of-sweet-pepper'],
    ['ont-cdm', 'Ontario: cucumber downy mildew', 'https://www.ontario.ca/page/downy-mildew-greenhouse-cucumber'],
    ['yunis', 'Yunis et al. (1990) cucumber gray mold', 'https://searchworks.jioinstitute.edu.in/articles/edb__71578421'],
    ['dw', 'js/diseaseweather.js (#349, #1018)', 'https://github.com/loftyendeavors/little-river-planner/issues/349'],
    ['owner', 'Owner farm record (#1018, #1206)', 'https://github.com/loftyendeavors/little-river-planner/issues/1206']
  ].map(([k, name, url]) => [k, { name, url }]));

  const setting = (value, unit, kind, source, note) => ({ value, unit, final: false, kind, source: Array.isArray(source) ? source : [source], note });

  const SETTINGS = {
    leafMold: {
      dampMinRhPct: setting(85, '% RH', 'sourced', ['um-lm', 'dw'], 'Damp >= 85% RH.'),
      dampTempRangeF: setting([50, 90], '°F', 'sourced', ['dw'], 'Active 50–90 °F.'),
      minObservedHoursPerDay: setting(12, 'hours', 'starting', ['owner'], 'Min valid h/day to scale 24 h damp total.'),
      windowDays: setting(14, 'days', 'starting', ['um-lm', 'dw'], 'Two-week rolling window (~one 10–12 d round).'),
      minValidDaysInWindow: setting(10, 'days', 'starting', ['owner'], 'Min valid days of 14 for average.'),
      highAvgDampHoursPerDay: setting(10, 'hours/day', 'fitted', ['owner'], 'Fitted to House A 2026: >= 10 damp h/day is High.'),
      mediumAvgDampHoursPerDay: setting(7, 'hours/day', 'starting', ['owner'], '7 to < 10 damp h/day is Medium.'),
      alertConsecutiveNights: setting(5, 'nights', 'fitted', ['owner'], 'Owner five-night alert line (#1018).'),
      alertNightMinHours: setting(8, 'hours', 'fitted', ['owner'], 'Owner per-night damp hours (#1018).'),
      alertReminderDays: setting(7, 'nights', 'starting', ['owner'], 'Weekly reminder cadence (#1018).')
    },
    grayMold: {
      tempRangeF: setting([55, 75], '°F', 'sourced', ['um-bot', 'psu-bot', 'uconn-bot'], 'Active 55–75 °F.'),
      highWetHours: setting(8, 'hours', 'sourced', ['um-bot', 'psu-bot', 'uconn-bot', 'dw'], '>= 8 wet h in 55–75 °F is High.'),
      mediumWetHours: setting(5, 'hours', 'sourced', ['dw'], '5 to < 8 wet h in 55–75 °F is Medium.')
    },
    septoria: {
      firstSeasonPoints: setting(35, 'points', 'sourced', ['fast-1978', 'rut-tomcast', 'uconn-eb'], '35 season points gate (Madden 1978, pp. 1355, 1357).'),
      minDaysInField: setting(35, 'days', 'sourced', ['fast-1978'], 'At least 5 weeks (35 d) in field (Madden 1978).'),
      rollingWindowDays: setting(7, 'days', 'sourced', ['fast-1978', 'plant-dis-1986'], 'Seven-night rolling sum (CS) of Table 1 points.'),
      highSevenDayPoints: setting(null, 'points', 'starting', ['fast-1978', 'plant-dis-1986'], 'Left null: Madden 1978 uses >= (not >) with CS >= 14 and CS >= 11 both optimal on tomato (#1206).'),
      mediumSevenDayPoints: setting(6, 'points', 'starting', ['owner'], '>= 6 pts in 7 nights (after gate) is Medium; <= 5 Low.')
    },
    flowerGrayMold: {
      tempRangeF: setting([55, 65], '°F', 'sourced', ['um-botcf'], 'Cut flower Botrytis 55–65 °F.'),
      highWetHours: setting(8, 'hours', 'sourced', ['um-botcf'], 'Blooms wet >= 8 h at 55–65 °F is High.')
    },
    bacterialSpot: {
      warmthRangeF: setting([75, 86], '°F', 'sourced', ['umn-spot', 'um-bs'], 'Warmth band shown on graph only; always No rule yet.')
    },
    nearRegions: setting(['MA', 'RI', 'CT', 'LI'], 'regions', 'starting', ['owner'], 'Near = reported this season in MA, RI, CT, or Long Island.'),
    coverage: {
      maxMissingShare: setting(0.5, 'share', 'starting', ['dw', 'owner'], 'Half or more of a night missing without Suits it -> No reading, never Low.')
    }
  };

  const OWNER_ORDER = {
    'tomato-powdery': 1, 'tomato-gray-mold': 2, 'tomato-leaf-mold': 3, 'bacterial-speck-spot': 4, 'tomato-septoria': 5,
    'cucumber-downy': 6, 'powdery-mildew': 7, 'cucumber-powdery': 7, 'pepper-powdery': 7,
    'gray-mold': 8, 'cucumber-gray-mold': 8, 'pepper-gray-mold': 8, 'bacterial-spot': 9,
    'basil-downy': 10, 'lettuce-downy': 11, 'flower-gray-mold': 12, 'flower-powdery': 13, 'flower-rust-downy': 14
  };
  const LEVEL_RANK = {
    High: 5, 'Weather suits it, none near': 4, Medium: 3,
    'No rule yet': 2, 'No reading': 2, 'Not known here': 2, 'Weekly look': 2,
    Low: 1, 'Low, none near': 1, 'Low, too early to count': 1
  };
  const WHO_LABELS = { walk: 'Monday’s walk', call: 'Tonight, your call', panel: 'Tonight, at the controller', wait: 'Waiting' };
  const CROP_NAMES = { tomato: 'Tomatoes', cucumber: 'Cucumbers', pepper: 'Peppers', basil: 'Basil', lettuce: 'Lettuce', flower: 'Cut flowers' };
  const CROP_MATCHERS = [
    ['tomato', /\btomato/i], ['cucumber', /\bcucumber|\bcuke/i], ['pepper', /\bpepper|\bjalapen|\bshishito|\bhabaner|\bpoblan/i],
    ['basil', /\bbasil/i], ['lettuce', /\blettuce|\bsalad mix|\bmesclun|\bromaine|\bbutterhead/i],
    ['flower', /\blil(y|ies)|\blisianthus|\bdahlia|\bzinnia|\bcosmos|\bsunflower|\bsnapdragon|\bstock\b|\bgladiolus|\byarrow|\bblack-eyed susan|\bcut flower|\bflower/i]
  ];

  function nextMondayOnOrAfter(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return addIsoDays(iso, dow === 1 ? 7 : (8 - dow) % 7);
  }

  /* NOAA clock hour of sunrise & sunset for Little River Farm (TZ-safe) */
  function sunHours(date, opts) {
    const cfg = opts || {};
    if (finite(cfg.sunriseHour) && finite(cfg.sunsetHour)) {
      return { sunriseHour: Math.round(cfg.sunriseHour), sunsetHour: Math.round(cfg.sunsetHour) };
    }
    const lat = finite(cfg.latitude) ? cfg.latitude : DEFAULT_LAT;
    const lon = finite(cfg.longitude) ? cfg.longitude : DEFAULT_LON;
    const noon = new Date(`${date}T17:00:00Z`);
    const day = Math.round((noon - Date.UTC(noon.getUTCFullYear(), 0, 1)) / DAY_MS);
    const g = (2 * Math.PI / 365) * day;
    const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g);
    const rad = Math.PI / 180;
    const ha = Math.acos(clamp(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(dec)) - Math.tan(lat * rad) * Math.tan(dec), -1, 1)) / rad;
    let off = localParts(noon.getTime(), tzOf(cfg)).hour - 17;
    if (off > 12) {
      off -= 24;
    } else if (off < -12) {
      off += 24;
    }
    return {
      sunriseHour: clamp(Math.round((720 - 4 * (lon + ha) - eq) / 60 + off), 3, 9),
      sunsetHour: clamp(Math.round((720 - 4 * (lon - ha) - eq) / 60 + off), 14, 22)
    };
  }

  /* Verified Madden et al. (1978) Table 1 daily severity points (0..4) */
  function septoriaDailyPoints(wetHours, meanWetTempF) {
    if (!finite(wetHours) || wetHours <= 0 || !finite(meanWetTempF)) {
      return 0;
    }
    const c = (meanWetTempF - 32) / 1.8;
    const bars = c >= 12.5 && c < 17.5 ? [7, 16, 21]
      : c >= 17.5 && c < 20.5 ? [4, 9, 16, 23]
      : c >= 20.5 && c < 25.5 ? [3, 6, 13, 21]
      : c >= 25.5 && c < 29.5 ? [4, 9, 16, 23] : null;
    return bars ? bars.filter(b => wetHours >= b - EPS).length : 0;
  }

  /* Invert LRFClimate.dewPoint(T, rh) via bisection (zero duplicated Tetens/Magnus formulas) */
  function rhAtTempForDewPoint(tempF, targetDpF) {
    if (!finite(tempF) || !finite(targetDpF)) {
      return null;
    }
    if (targetDpF >= tempF - EPS) {
      return 100;
    }
    let lo = 1;
    let hi = 100;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      const dp = C.dewPoint(tempF, mid);
      if (dp === null) {
        return null;
      }
      if (dp < targetDpF) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return round((lo + hi) / 2, 1);
  }

  function flattenAll(input) {
    if (input && typeof input === 'object' && !Array.isArray(input) && !Array.isArray(input.points)) {
      const out = [];
      for (const [k, v] of Object.entries(input)) {
        const list = Array.isArray(v) ? v : (v && typeof v === 'object' && Array.isArray(v.points) ? v.points : null);
        if (!list) {
          continue;
        }
        const fd = (v && typeof v === 'object' && v.date) || k;
        for (const pt of list) {
          if (pt && typeof pt === 'object') {
            out.push({ ...pt, date: pt.date || fd });
          }
        }
      }
      return out;
    }
    return flattenReadings(input);
  }

  /* ---------- Pure-weather daily summary (safe to cache per finished day) ---------- */
  function summarizeDay(house, date, readings, options) {
    const cfg = options || {};
    const tz = tzOf(cfg);
    const sun = sunHours(date, { ...cfg, timeZone: tz });
    const flat = flattenAll(readings);
    const byHour = new Map();
    for (const raw of flat) {
      const r = normalizeOne(raw, tz);
      if (!r || r.date !== date || r.hour === null) {
        continue;
      }
      if (!byHour.has(r.hour)) {
        byHour.set(r.hour, { t: [], rh: [] });
      }
      if (r.tempF !== null) {
        byHour.get(r.hour).t.push(r.tempF);
      }
      if (r.rh !== null) {
        byHour.get(r.hour).rh.push(r.rh);
      }
    }
    const lmMinRh = SETTINGS.leafMold.dampMinRhPct.value;
    const lmTemp = SETTINGS.leafMold.dampTempRangeF.value;
    const spotWarm = SETTINGS.bacterialSpot.warmthRangeF.value;
    let dayObservedTempHours = 0;
    let dayObservedRhHours = 0;
    let dayDampRaw = 0;
    let dayWarmHours = 0;
    let dayMinTempF = null;
    let dayMaxTempF = null;
    for (const b of byHour.values()) {
      const tMean = b.t.length ? b.t.reduce((a, v) => a + v, 0) / b.t.length : null;
      const rhMean = b.rh.length ? b.rh.reduce((a, v) => a + v, 0) / b.rh.length : null;
      if (tMean !== null) {
        dayObservedTempHours += 1;
        dayMinTempF = dayMinTempF === null ? tMean : Math.min(dayMinTempF, tMean);
        dayMaxTempF = dayMaxTempF === null ? tMean : Math.max(dayMaxTempF, tMean);
        if (tMean >= spotWarm[0] - EPS && tMean <= spotWarm[1] + EPS) {
          dayWarmHours += 1;
        }
      }
      if (tMean !== null && rhMean !== null) {
        dayObservedRhHours += 1;
        if (rhMean >= lmMinRh - EPS && tMean >= lmTemp[0] - EPS && tMean <= lmTemp[1] + EPS) {
          dayDampRaw += 1;
        }
      }
    }
    const dayDampHours = dayObservedRhHours >= SETTINGS.leafMold.minObservedHoursPerDay.value
      ? round(dayDampRaw * 24 / dayObservedRhHours, 2) : null;

    const night = DW.judgeNight({
      house, date, readings: flat, crops: ['tomato', 'cucumber', 'lettuce', 'basil'],
      timeZone: tz, sunriseHour: sun.sunriseHour, sunsetHour: sun.sunsetHour,
      offsets: cfg.offsets, preset: cfg.preset, rhShiftPct: cfg.rhShiftPct
    });
    const dq = night.dataQuality || {};
    const expected = finite(dq.expectedHours) ? dq.expectedHours : 0;
    const observed = finite(dq.observedHours) ? dq.observedHours : 0;
    const missing = finite(dq.missingHours) ? dq.missingHours : expected;
    const halfMissing = expected > 0 && missing >= expected * SETTINGS.coverage.maxMissingShare.value - EPS;
    const noHumiditySensor = night.status === 'no-humidity-sensor';
    const sensorSilent = night.status === 'sensor-silent' && observed === 0;
    const nightStatus = noHumiditySensor ? 'no-humidity-sensor' : sensorSilent ? 'sensor-silent' : halfMissing ? 'half-missing' : missing > 0 ? 'partial' : 'ok';

    const hours = night.hours || [];
    const gmCounts = DW.countInTempWindow(hours, SETTINGS.grayMold.tempRangeF.value);
    const flCounts = DW.countInTempWindow(hours, SETTINGS.flowerGrayMold.tempRangeF.value);
    const lmCounts = DW.countInTempWindow(hours, SETTINGS.leafMold.dampTempRangeF.value);
    const wetOrMaybe = hours.filter(h => !h.missing && (h.state === 'WET' || h.state === 'MAYBE'));
    const meanWetTempF = wetOrMaybe.length ? round(wetOrMaybe.reduce((s, h) => s + h.tempF, 0) / wetOrMaybe.length, 1) : null;
    const effWet = night.counts ? night.counts.effectiveWetHours : 0;
    const rMap = new Map((night.risks || []).map(r => [r.id, r]));
    const cdm = rMap.get('cucumber-downy-mildew');
    const bdm = rMap.get('basil-downy-mildew');
    const ldm = rMap.get('lettuce-downy-mildew');
    const nightTemps = hours.filter(h => !h.missing && finite(h.tempF)).map(h => h.tempF);

    return {
      v: CACHE_VERSION, date, sunriseHour: sun.sunriseHour, sunsetHour: sun.sunsetHour,
      nightStatus, noHumiditySensor, halfMissing,
      nightExpectedHours: expected, nightObservedHours: observed, nightMissingHours: missing,
      nightMissingSlots: dq.missingSlots || [], nightMissingNote: dq.missingNote || null, sensorNote: night.sensorNote || null,
      wetHours: night.counts ? night.counts.wetHours : 0, maybeHours: night.counts ? night.counts.maybeHours : 0,
      evapLagHours: night.counts ? night.counts.evapLagHours : 0, effectiveWetHours: effWet,
      maxContinuousWetHours: night.counts ? night.counts.maxContinuousWetHours : 0,
      rh85Hours: lmCounts.rh85Hours,
      leafMoldNightQualifies: !noHumiditySensor && !sensorSilent && lmCounts.rh85Hours >= SETTINGS.leafMold.alertNightMinHours.value,
      grayMoldEffectiveWetHours: gmCounts.effectiveWetHours, grayMoldWetHours: gmCounts.wetHours,
      flowerGrayMoldWetHours: flCounts.effectiveWetHours, meanWetTempF,
      septoriaPoints: noHumiditySensor || sensorSilent ? null : septoriaDailyPoints(effWet, meanWetTempF),
      cucumberDowny: cdm ? { level: cdm.level, effectiveWetHours: cdm.metrics.effectiveWetHours, wetHours: cdm.metrics.wetHours, meanWetTempF: cdm.metrics.meanWetTempF, neededHours: cdm.metrics.neededHours, watchHours: cdm.metrics.watchHours } : null,
      basilDowny: bdm ? { level: bdm.level, effectiveWetHours: bdm.metrics.effectiveWetHours, maxContinuousWetHours: bdm.metrics.maxContinuousWetHours, darkSporulationHours: bdm.metrics.darkSporulationHours, darkSporulationWatchHours: bdm.metrics.darkSporulationWatchHours } : null,
      lettuceDowny: ldm ? { level: ldm.level, wetHours: ldm.metrics.wetHours, effectiveWetHours: ldm.metrics.effectiveWetHours, postSunriseWetHours: ldm.metrics.postSunriseWetHours } : null,
      dayObservedTempHours, dayObservedRhHours, dayDampRaw, dayDampHours, dayWarmHours,
      dayMinTempF: dayMinTempF === null ? null : round(dayMinTempF, 1),
      dayMaxTempF: dayMaxTempF === null ? null : round(dayMaxTempF, 1),
      nightMinTempF: nightTemps.length ? round(Math.min(...nightTemps), 1) : null,
      nightMaxTempF: nightTemps.length ? round(Math.max(...nightTemps), 1) : null
    };
  }

  /* ---------- Finished-day device cache & history loader ---------- */
  function isDayFinished(date, nowMs, options) {
    if (!isIsoDate(date) || !finite(nowMs)) {
      return false;
    }
    const tz = tzOf(options);
    const sun = sunHours(date, { ...(options || {}), timeZone: tz });
    return nowMs >= localToUtcMs(addIsoDays(date, 1), sun.sunriseHour + DW.SETTINGS.phases.sunriseWindowHours.value + 1, tz);
  }

  function createDayCache(storage, prefix) {
    const pre = typeof prefix === 'string' && prefix.trim() ? prefix.trim() : DEFAULT_CACHE_PREFIX;
    const hasWeb = storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function';
    const mem = new Map();
    const keyOf = (id, d) => `${pre}:${String(id || 'house')}:${d}`;
    return {
      prefix: pre,
      get(id, d) {
        const k = keyOf(id, d);
        if (hasWeb) {
          try {
            const p = JSON.parse(storage.getItem(k) || 'null');
            return p && p.v === CACHE_VERSION ? p : null;
          } catch {
            return null;
          }
        }
        const h = mem.get(k);
        return h && h.v === CACHE_VERSION ? h : null;
      },
      set(id, d, s) {
        if (!s || s.v !== CACHE_VERSION) {
          return false;
        }
        const k = keyOf(id, d);
        if (hasWeb) {
          try {
            storage.setItem(k, JSON.stringify(s));
            return true;
          } catch {
            return false;
          }
        }
        mem.set(k, s);
        return true;
      },
      has(id, d) {
        return this.get(id, d) !== null;
      },
      clear(id) {
        const p = id ? `${pre}:${String(id)}:` : `${pre}:`;
        if (hasWeb && typeof storage.removeItem === 'function' && typeof storage.length === 'number' && typeof storage.key === 'function') {
          const drop = [];
          for (let i = 0; i < storage.length; i++) {
            const k = storage.key(i);
            if (typeof k === 'string' && k.startsWith(p)) {
              drop.push(k);
            }
          }
          for (const k of drop) {
            try {
              storage.removeItem(k);
            } catch {
              // ignore storage errors
            }
          }
          return;
        }
        for (const k of [...mem.keys()]) {
          if (k.startsWith(p)) {
            mem.delete(k);
          }
        }
      }
    };
  }

  const houseKeyOf = h => typeof h === 'string' ? h : (h && typeof h === 'object' ? String(h.id || h.gardenId || h.name || 'house') : 'house');

  function dateRange(fromDate, toDate) {
    const out = [];
    if (isIsoDate(fromDate) && isIsoDate(toDate) && fromDate <= toDate) {
      for (let d = fromDate; d <= toDate; d = addIsoDays(d, 1)) {
        out.push(d);
      }
    }
    return out;
  }

  function summarizeHistory(house, fromDate, toDate, readingsInput, options) {
    const cfg = options || {};
    const tz = tzOf(cfg);
    const byDate = new Map();
    if (readingsInput instanceof Map) {
      for (const [d, list] of readingsInput.entries()) {
        byDate.set(d, Array.isArray(list) ? list : flattenAll(list));
      }
    } else if (readingsInput && typeof readingsInput === 'object' && !Array.isArray(readingsInput) && !Array.isArray(readingsInput.points)) {
      for (const [d, val] of Object.entries(readingsInput)) {
        if (isIsoDate(d)) {
          byDate.set(d, flattenAll(val));
        }
      }
    } else {
      for (const raw of flattenAll(readingsInput)) {
        const n = normalizeOne(raw, tz);
        if (!n || !isIsoDate(n.date)) {
          continue;
        }
        if (!byDate.has(n.date)) {
          byDate.set(n.date, []);
        }
        byDate.get(n.date).push(raw);
      }
    }
    return dateRange(fromDate, toDate).map(d => summarizeDay(house, d, [...(byDate.get(d) || []), ...(byDate.get(addIsoDays(d, 1)) || [])], cfg));
  }

  async function loadHistory(house, fromDate, toDate, fetchDay, options) {
    const cfg = options || {};
    const houseId = houseKeyOf(house);
    const cache = cfg.cache || null;
    const nowMs = finite(cfg.nowMs) ? cfg.nowMs : Date.now();
    const rawCache = new Map();
    const fetchedDates = [];
    const cachedDates = [];
    const days = [];
    const readRaw = async d => {
      if (rawCache.has(d)) {
        return rawCache.get(d);
      }
      const res = await fetchDay(d);
      fetchedDates.push(d);
      rawCache.set(d, res);
      return res;
    };
    for (const d of dateRange(fromDate, toDate)) {
      const finished = isDayFinished(d, nowMs, cfg);
      if (cache && finished) {
        const hit = cache.get(houseId, d);
        if (hit) {
          cachedDates.push(d);
          days.push(hit);
          continue;
        }
      }
      const curRaw = await readRaw(d);
      const nextRaw = await readRaw(addIsoDays(d, 1));
      const summary = summarizeDay(house, d, [...flattenAll(curRaw), ...flattenAll(nextRaw)], cfg);
      if (cache && finished && curRaw !== null && curRaw !== undefined && nextRaw !== null && nextRaw !== undefined) {
        cache.set(houseId, d, summary);
      }
      days.push(summary);
    }
    return { houseId, fromDate, toDate, days, fetchedDates, cachedDates };
  }

  /* ---------- Standing crops, level matrix, step simulation & rolling series ---------- */
  function matchCropKey(raw) {
    const text = String(raw || '');
    for (const [key, re] of CROP_MATCHERS) {
      if (re.test(text)) {
        return key;
      }
    }
    return null;
  }

  function resolveStanding(place, date, options) {
    const cfg = options || {};
    const byCrop = new Map();
    const add = (key, info) => {
      if (!byCrop.has(key)) {
        byCrop.set(key, { crop: key, beds: [], planted: null, out: null, varieties: [] });
      }
      const e = byCrop.get(key);
      if (info.bedId && !e.beds.includes(info.bedId)) {
        e.beds.push(info.bedId);
      }
      if (isIsoDate(info.planted) && (!e.planted || info.planted < e.planted)) {
        e.planted = info.planted;
      }
      if (isIsoDate(info.out) && (!e.out || info.out > e.out)) {
        e.out = info.out;
      }
      if (info.varietyId && !e.varieties.includes(info.varietyId)) {
        e.varieties.push(info.varietyId);
      }
    };
    const gardenId = cfg.gardenId || (typeof place === 'string' ? place : place && (place.gardenId || place.id)) || null;
    if (cfg.engine && gardenId) {
      const planDate = isIsoDate(cfg.planDate) ? cfg.planDate : date;
      const u = F.units(cfg.engine, gardenId, planDate);
      for (const o of (u && u.climate && u.climate.occupants) || []) {
        const rec = typeof cfg.engine.crop === 'function' ? cfg.engine.crop(o.cropId) : null;
        const key = matchCropKey(`${o.crop || ''} ${(rec && rec.kind) || ''} ${(rec && rec.name) || ''} ${o.cropId || ''}`);
        if (!key) {
          continue;
        }
        add(key, {
          bedId: o.bedId || null,
          planted: finite(o.ageDays) ? addIsoDays(planDate, -Math.max(0, Math.round(o.ageDays))) : null,
          out: isIsoDate(o.out) ? o.out : null,
          varietyId: o.varietyId || null
        });
      }
      return byCrop;
    }
    for (const raw of Array.isArray(cfg.crops) ? cfg.crops : []) {
      const key = matchCropKey(raw);
      if (!key) {
        continue;
      }
      const planted = typeof cfg.planted === 'string' && isIsoDate(cfg.planted) ? cfg.planted : (cfg.planted && isIsoDate(cfg.planted[key]) ? cfg.planted[key] : null);
      const out = typeof cfg.out === 'string' && isIsoDate(cfg.out) ? cfg.out : (cfg.out && isIsoDate(cfg.out[key]) ? cfg.out[key] : null);
      const beds = Array.isArray(cfg.beds) ? cfg.beds : (cfg.beds && Array.isArray(cfg.beds[key]) ? cfg.beds[key] : []);
      for (const bedId of beds.length ? beds : [null]) {
        add(key, { bedId, planted, out });
      }
    }
    return byCrop;
  }

  function combineLevel(weatherState, aboutState) {
    if (weatherState === 'weekly-look') {
      return { level: 'Weekly look', tone: 'look' };
    }
    if (weatherState === 'no-rule-yet') {
      return { level: 'No rule yet', tone: 'none' };
    }
    if (weatherState === 'no-reading') {
      return { level: 'No reading', tone: 'none' };
    }
    if (weatherState === 'too-early') {
      return aboutState === 'found-here' ? { level: 'Medium', tone: 'warn' } : { level: 'Low, too early to count', tone: 'ok' };
    }
    if (aboutState === 'not-known') {
      return { level: 'Not known here', tone: 'none' };
    }
    if (aboutState === 'found-here') {
      return weatherState === 'suits' || weatherState === 'partly' ? { level: 'High', tone: 'bad' } : { level: 'Medium', tone: 'warn' };
    }
    if (aboutState === 'not-near') {
      return weatherState === 'suits' ? { level: 'Weather suits it, none near', tone: 'near' } : { level: 'Low, none near', tone: 'ok' };
    }
    return weatherState === 'suits' ? { level: 'High', tone: 'bad' } : weatherState === 'partly' ? { level: 'Medium', tone: 'warn' } : { level: 'Low', tone: 'ok' };
  }

  function applyStepToReadings(date, readings, step, options) {
    const tz = tzOf(options);
    const startHour = finite(step.startHour) ? step.startHour : 21;
    const endHour = finite(step.endHour) ? step.endHour : 9;
    const nextDate = addIsoDays(date, 1);
    const outsideDp = step.outsideDewPointByHour || null;
    const targetTempF = finite(step.targetTempF) ? step.targetTempF : null;

    return flattenAll(readings).map(raw => {
      const n = normalizeOne(raw, tz);
      if (!n || n.tempF === null || n.rh === null || n.hour === null || !((n.date === date && n.hour >= startHour) || (n.date === nextDate && n.hour <= endHour))) {
        return raw;
      }
      const dp = C.dewPoint(n.tempF, n.rh);
      if (dp === null) {
        return raw;
      }
      const t2 = targetTempF !== null ? Math.max(n.tempF, targetTempF) : n.tempF;
      let dp2 = dp;
      if (step.kind === 'dehumidify' && outsideDp) {
        const outDp = finite(outsideDp[n.hour]) ? outsideDp[n.hour] : (finite(outsideDp[`${n.date} ${pad2(n.hour)}`]) ? outsideDp[`${n.date} ${pad2(n.hour)}`] : null);
        if (outDp !== null) {
          dp2 = Math.min(dp, outDp);
        }
      }
      const rhRaw = rhAtTempForDewPoint(t2, dp2);
      const rh2 = rhRaw === null ? n.rh : Math.min(n.rh, rhRaw);
      const out = { ...raw };
      if ('tempF' in raw) {
        out.tempF = round(t2, 1);
      } else if ('temp' in raw) {
        out.temp = round(t2, 1);
      } else if (typeof raw.t === 'number') {
        out.t = round(t2, 1);
      } else {
        out.tempF = round(t2, 1);
      }
      if ('hum' in raw && !('rh' in raw)) {
        out.hum = round(rh2, 1);
      } else {
        out.rh = round(rh2, 1);
      }
      return out;
    });
  }

  function simulateNightStep(house, date, readings, step, options) {
    if (!step || !readings) {
      return null;
    }
    return { step, base: summarizeDay(house, date, readings, options), after: summarizeDay(house, date, applyStepToReadings(date, readings, step, options), options) };
  }

  function rollingLeafMold(dayMap, date) {
    const win = SETTINGS.leafMold.windowDays.value;
    const vals = [];
    for (let i = 0; i < win; i++) {
      const s = dayMap.get(addIsoDays(date, -i));
      if (s && finite(s.dayDampHours)) {
        vals.push(s.dayDampHours);
      }
    }
    return { avg: vals.length >= SETTINGS.leafMold.minValidDaysInWindow.value ? round(vals.reduce((a, b) => a + b, 0) / vals.length, 2) : null, validDays: vals.length, windowDays: win };
  }

  function leafMoldFiveNightAlert(dayMap, date) {
    let streak = 0;
    const today = dayMap.get(date);
    if (today && today.leafMoldNightQualifies) {
      streak = 1;
      for (let i = 1; i <= 180; i++) {
        const prev = dayMap.get(addIsoDays(date, -i));
        if (prev && prev.leafMoldNightQualifies) {
          streak += 1;
        } else {
          break;
        }
      }
    }
    const bar = SETTINGS.leafMold.alertConsecutiveNights.value;
    const active = streak >= bar;
    return {
      streakNights: streak, active, alertDue: active && (streak - bar) % SETTINGS.leafMold.alertReminderDays.value === 0,
      nightRh85Hours: today ? today.rh85Hours : 0,
      rule: `${SETTINGS.leafMold.alertNightMinHours.value} h >= ${SETTINGS.leafMold.dampMinRhPct.value}% RH, ${bar} nights (#1018)`
    };
  }

  function computeSeptoriaSeries(dayMap, plantedDate, date) {
    if (!isIsoDate(plantedDate)) {
      return { planted: null, seasonPoints: null, sevenDayPoints: null, tonightPoints: 0, daysInField: null, countingStarted: false, firstCountDate: null, weekSeries: [] };
    }
    const firstBar = SETTINGS.septoria.firstSeasonPoints.value;
    const minDays = SETTINGS.septoria.minDaysInField.value;
    const win = SETTINGS.septoria.rollingWindowDays.value;
    const allDates = dateRange(plantedDate, date);
    let seasonTotal = 0;
    let firstCountDate = null;
    const daily = [];
    const weekSeries = [];
    for (let i = 0; i < allDates.length; i++) {
      const d = allDates[i];
      const s = dayMap.get(d);
      const pts = s && finite(s.septoriaPoints) ? s.septoriaPoints : 0;
      seasonTotal += pts;
      daily.push({ date: d, points: pts });
      let w7 = 0;
      for (let j = Math.max(0, i - (win - 1)); j <= i; j++) {
        w7 += daily[j].points;
      }
      const daysInField = isoDayDiff(plantedDate, d);
      if (!firstCountDate && seasonTotal >= firstBar && daysInField >= minDays) {
        firstCountDate = d;
      }
      weekSeries.push({ date: d, sevenDayPoints: w7, seasonPoints: seasonTotal, daysInField });
    }
    const last = weekSeries.length ? weekSeries[weekSeries.length - 1] : { sevenDayPoints: 0, seasonPoints: 0, daysInField: 0 };
    return {
      planted: plantedDate, seasonPoints: last.seasonPoints, sevenDayPoints: last.sevenDayPoints,
      tonightPoints: daily.length ? daily[daily.length - 1].points : 0, daysInField: last.daysInField,
      countingStarted: firstCountDate !== null, firstCountDate, weekSeries
    };
  }

  function isReportedNear(reports, id, date) {
    const e = reports && reports[id];
    if (e === true) {
      return true;
    }
    if (!e || typeof e !== 'object') {
      return false;
    }
    return (!isIsoDate(e.date) || e.date <= date) && (e.reportedNear === true || (Boolean(e.region) && SETTINGS.nearRegions.value.includes(String(e.region).toUpperCase())));
  }

  const isFoundHere = (finds, ids) => Boolean(finds && ids.some(id => {
    const f = finds[id];
    return f === true || (f && typeof f === 'object' && f.active !== false && f.gone !== true);
  }));
  const cropText = (crops, standing) => `${crops.map(c => {
    const o = standing.get(c);
    return o && o.out ? `${CROP_NAMES[c] || c} until ${o.out}` : (CROP_NAMES[c] || c);
  }).join(' and ')}, standing`;
  const bedsOf = (crops, standing) => [...new Set(crops.flatMap(c => (standing.get(c) && standing.get(c).beds) || []))];
  const act = (kind, title, detail, step = null) => ({ kind, whoLabel: WHO_LABELS[kind], title, detail, autopilotAllowed: false, sendsToController: false, step });
  const nightState = (noRd, halfMiss, suits, partly) => (noRd ? 'no-reading' : suits ? 'suits' : halfMiss ? 'no-reading' : partly ? 'partly' : 'no');
  const stepNoMove = (level, sentence, fig = null) => ({ applied: true, moved: false, beforeLevel: level, afterLevel: level, beforeFigure: fig, afterFigure: fig, sentence });

  function sortThreatsBySeverity(threats) {
    return [...threats].sort((a, b) => (LEVEL_RANK[b.level] || 0) - (LEVEL_RANK[a.level] || 0) || (a.order || 99) - (b.order || 99));
  }

  /* ---------- Main entry point: threatsFor(place, date, options) ---------- */
  function threatsFor(place, date, options) {
    const cfg = options || {};
    if (!isIsoDate(date)) {
      throw Error(`threatsFor requires YYYY-MM-DD (got ${String(date)}).`);
    }
    const houseObj = typeof place === 'object' && place !== null ? place : null;
    const houseId = houseKeyOf(place);
    const houseName = (houseObj && (houseObj.name || houseObj.id)) || (typeof place === 'string' ? place : 'This house');
    const standing = resolveStanding(place, date, cfg);
    const cropKeys = [...standing.keys()];
    const walkDate = nextMondayOnOrAfter(date);
    if (!cropKeys.length) {
      return { place: houseId, house: houseName, date, status: 'no-crop', crops: [], threats: [], leafMoldAlert: null, dataQuality: null, stepSimulated: false };
    }

    const dayMap = new Map();
    if (Array.isArray(cfg.history)) {
      for (const s of cfg.history) {
        if (s && isIsoDate(s.date)) {
          dayMap.set(s.date, s);
        }
      }
    } else if (cfg.history instanceof Map) {
      for (const [d, s] of cfg.history.entries()) {
        if (isIsoDate(d) && s) {
          dayMap.set(d, s);
        }
      }
    }
    const stepSim = cfg.step && cfg.readings ? simulateNightStep(houseObj || houseName, date, cfg.readings, cfg.step, cfg) : null;
    if (cfg.readings && !dayMap.has(date)) {
      dayMap.set(date, stepSim ? stepSim.base : summarizeDay(houseObj || houseName, date, cfg.readings, cfg));
    }

    const today = dayMap.get(date) || null;
    const noReading = !today || today.noHumiditySensor || today.nightStatus === 'sensor-silent';
    const halfMissing = Boolean(today && today.halfMissing);
    const partialMissing = Boolean(today && today.nightMissingHours > 0);
    const finds = cfg.finds || {};
    const reports = cfg.reports || {};
    const lastYear = cfg.lastYear || {};
    const isHouseA = /house\s*a|^a$|^g-house-a$/i.test(`${houseId} ${houseName}`);
    const threats = [];
    let topLeafMoldAlert = null;

    const recentNights = field => Array.from({ length: 14 }, (_, i) => {
      const d = addIsoDays(date, i - 13);
      const s = dayMap.get(d);
      return { date: d, value: s && finite(s[field]) ? s[field] : null };
    });
    const withMiss = base => {
      const out = [...base];
      if (noReading) {
        out.unshift(today && today.sensorNote ? today.sensorNote : 'No humidity reading tonight.');
      } else if (partialMissing && today.nightMissingNote) {
        out.unshift(today.nightMissingNote);
      }
      return out;
    };
    const ans = (crops, weather, weatherState, about, aboutState, defences, whatNext) => ({ crop: cropText(crops, standing), weather, weatherState, about, aboutState, defences, whatNext });
    const push = (id, crops, spec) => threats.push({ id, crops, beds: bedsOf(crops, standing), order: OWNER_ORDER[id] || 99, ...spec });
    const nightStep = (bLvl, bFig, about, aFig, aSuits, aPartly, msg) => {
      if (!stepSim) {
        return null;
      }
      const aNo = stepSim.after.noHumiditySensor || stepSim.after.nightStatus === 'sensor-silent';
      const aLvl = combineLevel(nightState(aNo, stepSim.after.halfMissing, aSuits, aPartly), about);
      return { applied: true, moved: aFig !== bFig || aLvl.level !== bLvl, beforeLevel: bLvl, afterLevel: aLvl.level, beforeFigure: bFig, afterFigure: aFig, sentence: msg(aFig, aLvl.level) };
    };
    const pushWeekly = (id, crops, o) => {
      const f = isFoundHere(finds, o.ids);
      push(id, crops, {
        threatIds: o.ids, name: 'Powdery mildew', level: 'Weekly look', tone: 'look',
        figure: { value: null, unit: null, label: '' }, sentence: stepSim ? o.stepMsg : o.msg,
        answers: ans(crops, o.wx, 'weekly-look', f ? 'Found here this season.' : o.about, f ? 'found-here' : 'here-last-year', o.def, o.next),
        lookDate: walkDate, lookFor: o.look, series: { kind: 'weeks', lookDate: walkDate, fastDays: o.fast },
        action: act('walk', o.at, o.ad), stepEffect: stepSim ? stepNoMove('Weekly look', o.stepMsg) : null,
        missing: o.miss, trust: 'Weekly look', sources: o.src
      });
    };
    const pushNoRule = (id, crops, o) => {
      const f = isFoundHere(finds, o.ids);
      push(id, crops, {
        threatIds: o.ids, name: o.name, level: 'No rule yet', tone: 'none',
        figure: o.fig || { value: null, unit: null, label: 'No rule yet' }, sentence: o.msg,
        answers: ans(crops, o.wx, 'no-rule-yet', f ? 'Found here this season.' : o.about, f ? 'found-here' : (o.aboutState || 'not-known'), o.def, o.next),
        lookDate: walkDate, lookFor: o.look, series: o.series || null, action: o.action,
        stepEffect: o.stepEffect !== undefined ? o.stepEffect : (stepSim ? stepNoMove('No rule yet', `No rule yet for ${o.name.toLowerCase()}.`) : null),
        missing: o.miss, trust: 'No rule yet', sources: o.src
      });
    };

    if (standing.has('tomato')) {
      const tom = standing.get('tomato');
      pushWeekly('tomato-powdery', ['tomato'], {
        ids: ['tomato-powdery'], msg: 'Drying the house doesn’t stop it. Look on Monday.', stepMsg: 'A warmer night isn’t for powdery mildew.',
        wx: 'No line; four sources disagree on humidity (<80% to 99%).', about: 'From midsummer. First on your list.',
        def: ['High nitrogen', 'Shade', 'Overwintered tomato plants'], next: `Look ${walkDate}. Round as fast as 7 d.`,
        look: { places: ['tomato:low', 'tomato:stem'], notes: ['Lower leaves, on top: white patches', 'Stems; fruit stays clean'] },
        fast: 7, at: 'Look at the lower leaves', ad: 'White patches on top, then stems. Fruit stays clean.',
        miss: ['Four sources disagree on humidity.', 'Your dates; variety resistance.'], src: ['um-tpm', 'uconn-tpm', 'osu-tpm', 'inrae-tpm', 'jacob', 'owner']
      });

      const gmH = SETTINGS.grayMold.highWetHours.value;
      const gmM = SETTINGS.grayMold.mediumWetHours.value;
      const gmEff = today ? today.grayMoldEffectiveWetHours : null;
      const gmNom = today ? today.grayMoldWetHours : null;
      const gmSt = nightState(noReading, halfMissing, gmEff >= gmH - EPS, gmEff >= gmM - EPS);
      const gmAb = isFoundHere(finds, ['gray-mold']) ? 'found-here' : 'always';
      const gmLv = combineLevel(gmSt, gmAb);
      const gmStep = nightStep(gmLv.level, gmEff, gmAb, stepSim ? stepSim.after.grayMoldEffectiveWetHours : null,
        Boolean(stepSim && stepSim.after.grayMoldEffectiveWetHours >= gmH - EPS), Boolean(stepSim && stepSim.after.grayMoldEffectiveWetHours >= gmM - EPS),
        (v, lv) => lv === 'Low' ? `At ${stepSim.step.targetTempF || 72} °F, tonight is too short (${v} h).` : `Drops to ${v} wet h (${lv}).`);
      push('tomato-gray-mold', ['tomato'], {
        threatIds: ['gray-mold'], name: 'Gray mold', level: gmLv.level, tone: gmLv.tone,
        figure: gmSt === 'no-reading' ? { value: null, nominalWetHours: null, unit: 'wet hours', label: 'No reading' } : { value: gmEff, nominalWetHours: gmNom, unit: 'wet hours', label: `${gmEff} wet hours` },
        sentence: gmSt === 'no-reading' ? 'Not enough readings tonight to judge gray mold.' : gmLv.level === 'High' ? 'Tonight is long enough for gray mold to start.' : gmLv.level === 'Medium' ? 'Borderline wet night for gray mold.' : 'Too short a wet spell tonight for gray mold.',
        answers: ans(['tomato'], gmSt === 'no-reading' ? 'No reading tonight.' : `${gmEff} wet h at 55–75 °F (${gmNom} nominal; High ${gmH} h, Medium ${gmM} h).`, gmSt, gmAb === 'found-here' ? 'Found here this season.' : 'Always.', gmAb, ['Fresh pruning/picking cuts open ~24 h'], `Shows in 3–5 d (${addIsoDays(date, 3)} to ${addIsoDays(date, 5)}).`),
        lookDate: addIsoDays(date, 3), lookFor: { places: ['tomato:cut', 'tomato:truss'], notes: ['Cut stems: gray fuzz', 'Old flowers and fruit ends'] },
        series: { kind: 'nightbars', highLine: gmH, mediumLine: gmM, nights: recentNights('grayMoldEffectiveWetHours'), afterTonight: gmStep ? gmStep.afterFigure : null },
        action: act('call', 'Warm the night to 72 °F', 'Dries leaves, but 7 °F over tomatoes’ 62–65 °F night range (outside Autopilot); holds until put back.', { kind: 'warm', targetTempF: 72, startHour: 21, endHour: 9 }),
        stepEffect: gmStep, missing: withMiss(['No leaf sensor.', 'No farm dates; when last pruned.']),
        trust: 'Untested: you get it, no dates recorded.', sources: ['um-bot', 'psu-bot', 'uconn-bot', 'dw']
      });

      const lmRoll = rollingLeafMold(dayMap, date);
      const lmAlert = leafMoldFiveNightAlert(dayMap, date);
      topLeafMoldAlert = lmAlert;
      const lmH = SETTINGS.leafMold.highAvgDampHoursPerDay.value;
      const lmM = SETTINGS.leafMold.mediumAvgDampHoursPerDay.value;
      const lmVal = lmRoll.avg === null ? null : round(lmRoll.avg, 1);
      const lmSt = lmRoll.avg === null ? 'no-reading' : lmRoll.avg >= lmH - EPS ? 'suits' : lmRoll.avg >= lmM - EPS ? 'partly' : 'no';
      const hadLast = lastYear['leaf-mold'] !== false && (lastYear['leaf-mold'] === true || isHouseA);
      const lmAb = isFoundHere(finds, ['leaf-mold']) ? 'found-here' : hadLast ? 'here-last-year' : isReportedNear(reports, 'leaf-mold', date) ? 'near' : 'not-near';
      const lmLv = combineLevel(lmSt, lmAb);
      const lmBack = Array.from({ length: 29 }, (_, i) => {
        const d = addIsoDays(date, i - 28);
        return { date: d, avg: rollingLeafMold(dayMap, d).avg };
      });
      let lmStep = null;
      if (stepSim && lmRoll.avg !== null && !stepSim.base.noHumiditySensor && stepSim.base.nightStatus !== 'sensor-silent') {
        const past14 = [];
        for (let i = 13; i >= 0; i--) {
          const s = dayMap.get(addIsoDays(date, -i));
          if (s && finite(s.dayDampHours)) {
            past14.push(s.dayDampHours);
          }
        }
        const cut = Math.max(0, stepSim.base.rh85Hours - stepSim.after.rh85Hours);
        const r7 = past14.slice(-7);
        const asIsDay = r7.length ? r7.reduce((a, b) => a + b, 0) / r7.length : lmRoll.avg;
        const kept7 = past14.slice(7);
        const avgWith = v => kept7.length ? round((kept7.reduce((a, b) => a + b, 0) + v * 7) / (kept7.length + 7), 1) : round(v, 1);
        const asIsAhead = avgWith(asIsDay);
        const proj = avgWith(Math.max(0, asIsDay - cut));
        const pLv = combineLevel(proj >= lmH - EPS ? 'suits' : proj >= lmM - EPS ? 'partly' : 'no', lmAb);
        lmStep = { applied: true, moved: cut > 0 && (proj !== asIsAhead || pLv.level !== lmLv.level), beforeLevel: lmLv.level, afterLevel: pLv.level, beforeFigure: lmVal, asIsAhead, afterFigure: proj, sentence: cut > 0 ? `Warm nights all week bring it to ${proj} damp h/day (${pLv.level}).` : `Does not lower night damp hours (${proj} damp h/day ahead).` };
      }
      const lmMiss = ['2027 variety resistance.', 'Second humidity reading in canopy.'];
      if (lmRoll.avg === null) {
        lmMiss.unshift(`Need >= ${SETTINGS.leafMold.minValidDaysInWindow.value} valid days of 14 (have ${lmRoll.validDays}).`);
      } else if (partialMissing && today.nightMissingNote) {
        lmMiss.unshift(today.nightMissingNote);
      }
      push('tomato-leaf-mold', ['tomato'], {
        threatIds: ['leaf-mold'], name: 'Leaf mold', level: lmLv.level, tone: lmLv.tone,
        figure: lmVal === null ? { value: null, exact: null, unit: 'damp hours/day', windowDays: 14, label: 'No reading' } : { value: lmVal, exact: lmRoll.avg, unit: 'damp hours/day', windowDays: 14, label: `${lmVal} damp hours a day over two weeks` },
        leafMoldAlert: lmAlert,
        sentence: lmSt === 'no-reading' ? 'Not enough readings over two weeks to score leaf mold.' : lmLv.level === 'High' ? 'Two damp weeks have put it over the line.' : lmLv.level === 'Medium' ? 'Damp hours are building over two weeks.' : 'Below the two-week damp line.',
        answers: ans(['tomato'], lmVal === null ? `No reading (${lmRoll.validDays}/14 d).` : `${lmVal} damp h/day over 2 wk (High ${lmH}; 5-night streak: ${lmAlert.streakNights}).`, lmSt, lmAb === 'found-here' ? 'Found here this season.' : hadLast ? 'In House A late Aug 2026; spores last a year.' : lmAb === 'near' ? 'Reported in nearby tunnels.' : 'Not reported near.', lmAb, ['Resistant variety', 'Old leaves in house', 'Crowded lower leaves'], 'One round takes 10–12 d. Your five-night line stays the alert.'),
        lookDate: walkDate, lookFor: { places: ['tomato:low'], notes: ['Lower leaves: yellow patches on top, olive fuzz under (middle of house first)'] },
        series: { kind: 'slope', highLine: lmH, mediumLine: lmM, now: lmRoll.avg, back: lmBack, aheadAsIs: lmStep ? lmStep.asIsAhead : null, aheadWithStep: lmStep ? lmStep.afterFigure : null },
        action: act('walk', 'Take out old lower leaves', 'Remove crowded lower leaves; check for yellow patches with olive fuzz under.'),
        stepEffect: lmStep, missing: lmMiss, trust: 'Fair: fitted to House A 2026; five-night line stays the alert.', sources: ['um-lm', 'um-notes', 'dw', 'owner']
      });

      pushNoRule('bacterial-speck-spot', ['tomato'], {
        ids: ['bacterial-speck', 'bacterial-spot'], name: 'Speck and spot', msg: 'On a leaf they look the same. Check a green fruit.',
        wx: 'No rule yet (speck cool/wet; spot 75–86 °F wet; no hours published).', about: 'Not known; seed, old plants, weeds.',
        def: ['Working wet plants', 'Hand-watered plugs', 'Seed lot'], next: `Look at green fruit on ${walkDate}.`,
        look: { places: ['tomato:truss'], notes: ['Green fruit: flat black specks (speck) or raised brown scabs (spot)'] },
        series: { kind: 'fruits' }, action: act('walk', 'Check the green fruit', 'Flat black specks or raised brown scabs. Keep hands off wet plants.'),
        miss: ['No published hours rule; not the same as Low.', 'Lab or green fruit tells speck from spot.'], src: ['um-speck', 'osu-speck', 'um-bs', 'umn-spot']
      });

      const sept = computeSeptoriaSeries(dayMap, tom.planted, date);
      const sHigh = SETTINGS.septoria.highSevenDayPoints.value;
      const sMed = SETTINGS.septoria.mediumSevenDayPoints.value;
      const sFirst = SETTINGS.septoria.firstSeasonPoints.value;
      const sMinD = SETTINGS.septoria.minDaysInField.value;
      const septStOf = (p7, sPts, dIn, cnt, isNoRd, isHalf) => {
        if (isNoRd || sept.planted === null) {
          return 'no-reading';
        }
        if (cnt && sHigh !== null && p7 >= sHigh) {
          return 'suits';
        }
        if (isHalf && (cnt || (dIn >= sMinD && sPts + 4 >= sFirst))) {
          return 'no-reading';
        }
        return !cnt ? 'too-early' : p7 >= sMed ? 'partly' : 'no';
      };
      const sSt = septStOf(sept.sevenDayPoints, sept.seasonPoints, sept.daysInField, sept.countingStarted, noReading, halfMissing);
      const sAb = isFoundHere(finds, ['septoria']) ? 'found-here' : 'here-last-year';
      const sLv = combineLevel(sSt, sAb);
      let sStep = null;
      if (stepSim && sept.planted !== null) {
        const delta = (finite(stepSim.after.septoriaPoints) ? stepSim.after.septoriaPoints : 0) - sept.tonightPoints;
        const a7 = Math.max(0, sept.sevenDayPoints + delta);
        const aS = Math.max(0, sept.seasonPoints + delta);
        const aNo = stepSim.after.noHumiditySensor || stepSim.after.nightStatus === 'sensor-silent';
        const aLv = combineLevel(septStOf(a7, aS, sept.daysInField, aS >= sFirst && sept.daysInField >= sMinD, aNo, stepSim.after.halfMissing), sAb);
        sStep = { applied: true, moved: a7 !== sept.sevenDayPoints || aLv.level !== sLv.level, beforeLevel: sLv.level, afterLevel: aLv.level, beforeFigure: sept.sevenDayPoints, afterFigure: a7, sentence: `Dry leaves tonight keep the week at ${a7} points (${aLv.level}).` };
      }
      const sMiss = ['High line left out: Madden 1978 uses >= (not >) with CS >= 14 and CS >= 11 both optimal on tomato (#1206).', 'Nights only counted; wet days missed.', 'No farm Septoria dates.'];
      if (sept.planted === null) {
        sMiss.unshift('Planting date needed to count season Septoria points.');
      }
      push('tomato-septoria', ['tomato'], {
        threatIds: ['septoria', 'early-blight'], name: 'Septoria', level: sLv.level, tone: sLv.tone,
        figure: sSt === 'no-reading' ? { value: null, seasonPoints: sept.seasonPoints, sevenDayPoints: null, highLine: sHigh, unit: 'points', label: 'No reading' }
          : sSt === 'too-early' ? { value: sept.seasonPoints, seasonPoints: sept.seasonPoints, sevenDayPoints: sept.sevenDayPoints, daysInField: sept.daysInField, highLine: sHigh, unit: 'points for the season', label: `${sept.seasonPoints} points for the season` }
          : { value: sept.sevenDayPoints, seasonPoints: sept.seasonPoints, sevenDayPoints: sept.sevenDayPoints, daysInField: sept.daysInField, highLine: sHigh, unit: 'points in 7 nights', label: `${sept.sevenDayPoints} in seven nights` },
        sentence: sSt === 'no-reading' ? 'Not enough readings or planting date to update Septoria.' : sSt === 'too-early' ? `${sept.seasonPoints} points since planting (${sept.daysInField} d in). Counts from ${sFirst} and 5 wk.` : `${sept.sevenDayPoints} points in 7 nights (Medium from ${sMed}; High line left out per 1978 paper).`,
        answers: ans(['tomato'], sSt === 'no-reading' ? 'No reading tonight.' : sSt === 'too-early' ? `${sept.seasonPoints} season pts; starts at ${sFirst} and 5 wk.` : `${sept.sevenDayPoints} pts in 7 nights (${sept.seasonPoints} season; since ${sept.firstCountDate}).`, sSt, sAb === 'found-here' ? 'Found here this season.' : 'You get some; no date on record.', sAb, ['Old stakes and clips', 'Same bed as last year', 'Splashing (drip helps)'], `Look at lowest leaves on ${walkDate}. Early blight uses same points.`),
        lookDate: walkDate, lookFor: { places: ['tomato:lowest'], notes: ['Lowest leaves: round gray spots with dark edge and black dots'] },
        series: { kind: 'points', firstSeasonPoints: sFirst, highLine: sHigh, mediumLine: sMed, firstCountDate: sept.firstCountDate, points: sept.weekSeries, afterTonight: sStep ? sStep.afterFigure : null },
        action: act('walk', 'Take off spotted lower leaves', 'Remove spotted lowest leaves and bag them.'),
        stepEffect: sStep, missing: withMiss(sMiss), trust: 'Fair for Table 1 and 35-pt gate; High line held open per 1978 paper; untested on your dates.',
        sources: ['fast-1978', 'plant-dis-1986', 'ucipm-tomcast', 'rut-tomcast', 'uconn-eb', 'um-sep']
      });
    }

    const hasCuke = standing.has('cucumber');
    const hasPep = standing.has('pepper');
    if (hasCuke) {
      const cdm = today ? today.cucumberDowny : null;
      const cSt = nightState(noReading || !cdm, halfMissing, Boolean(cdm && cdm.level === 'bad'), Boolean(cdm && cdm.level === 'watch'));
      const cAb = isFoundHere(finds, ['cucumber-downy']) ? 'found-here' : isReportedNear(reports, 'cucumber-downy', date) ? 'near' : 'not-near';
      const cLv = combineLevel(cSt, cAb);
      const ac = stepSim && stepSim.after.cucumberDowny;
      const cStep = ac ? nightStep(cLv.level, cdm ? cdm.effectiveWetHours : null, cAb, ac.effectiveWetHours, ac.level === 'bad', ac.level === 'watch', (v, lv) => `Drops to ${v} wet h (${lv}).`) : null;
      push('cucumber-downy', ['cucumber'], {
        threatIds: ['cucumber-downy'], name: 'Downy mildew', level: cLv.level, tone: cLv.tone,
        figure: cSt === 'no-reading' || !cdm ? { value: null, neededHours: null, meanWetTempF: null, unit: 'wet hours', label: 'No reading' } : { value: cdm.effectiveWetHours, wetHours: cdm.wetHours, neededHours: cdm.neededHours, meanWetTempF: cdm.meanWetTempF, unit: 'wet hours', label: `${cdm.effectiveWetHours} wet hours` },
        sentence: cSt === 'no-reading' ? 'Not enough readings tonight to judge cucumber downy mildew.' : cAb === 'not-near' ? (cSt === 'suits' ? 'The night suits it, but none is reported near.' : 'Too short a night, and none is near.') : cLv.level === 'High' ? 'Reported near and tonight crosses the line.' : 'Reported near; watch wet nights.',
        answers: ans(['cucumber'], cSt === 'no-reading' || !cdm ? 'No reading tonight.' : `${cdm.effectiveWetHours} wet h${cdm.meanWetTempF !== null ? ` at ${cdm.meanWetTempF} °F (needs ${cdm.neededHours} h)` : ''}.`, cSt, cAb === 'found-here' ? 'Found here this season.' : cAb === 'near' ? 'Reported near (MA/RI/CT/LI).' : 'None reported near (first in MA 2026: Sep 16).', cAb, ['Resistant variety'], 'Shows 4–7 d after landing; watch Cuke Tunnel later in summer.'),
        lookDate: addIsoDays(date, 4), lookFor: { places: ['cucumber:low'], notes: ['Angular yellow patches, gray fuzz under (early in day)'] },
        series: { kind: 'season', nights: recentNights('effectiveWetHours'), afterTonight: cStep ? cStep.afterFigure : null },
        action: cAb === 'not-near' ? act('wait', 'Nothing to do until it is near', 'Turns High once reported in MA, RI, CT, or Long Island.') : act('panel', 'Turn on Dehumidify, nights', 'Planner cannot send Dehumidify yet; set at controller panel.', { kind: 'dehumidify', targetTempF: 65, startHour: 21, endHour: 9 }),
        stepEffect: cStep, missing: withMiss(['Live report feed (MA/RI/CT/LI).', 'No humidity sensor in Cuke Tunnel or field.']),
        trust: 'Weather alone: none. With a report: good.', sources: ['um-cdm', 'um-notes', 'ont-cdm', 'dw']
      });
    }

    if (hasCuke || hasPep) {
      const cp = [hasCuke ? 'cucumber' : null, hasPep ? 'pepper' : null].filter(Boolean);
      const pmIds = [hasCuke ? 'cucumber-powdery' : null, hasPep ? 'pepper-powdery' : null].filter(Boolean);
      const gmIds = [hasCuke ? 'cucumber-gray-mold' : null, hasPep ? 'pepper-gray-mold' : null].filter(Boolean);
      pushWeekly(cp.length === 2 ? 'powdery-mildew' : pmIds[0], cp, {
        ids: pmIds, msg: 'It doesn’t need wet leaves. Look on Monday.', stepMsg: 'Dehumidify isn’t for powdery mildew.',
        wx: 'No weather line; free water not required.', about: 'Cucumbers from early July, peppers from late June.',
        def: ['Crowding', 'Shade', 'High nitrogen', 'Resistant variety'], next: `Look ${walkDate}.${hasCuke ? ' Cucumber rounds 3–7 d.' : ''}`,
        look: { places: [hasCuke ? 'cucumber:low' : null, hasPep ? 'pepper:low' : null].filter(Boolean), notes: [hasCuke ? 'Cucumbers: white patches, both sides' : null, hasPep ? 'Peppers: brownish powder under leaf' : null].filter(Boolean) },
        fast: hasCuke ? 3 : 7, at: 'Look at the older leaves',
        ad: [hasCuke ? 'Cucumbers: white patches, both sides.' : null, hasPep ? 'Peppers: brownish powder under leaf.' : null].filter(Boolean).join(' '),
        miss: ['No weather line published; variety resistance.'], src: [hasCuke ? 'um-cpm' : null, hasPep ? 'omafra-ppm' : null, 'dw'].filter(Boolean)
      });

      const cpWet = noReading ? null : today.effectiveWetHours;
      let cpStep = null;
      if (stepSim) {
        const aW = stepSim.after.noHumiditySensor || stepSim.after.nightStatus === 'sensor-silent' ? null : stepSim.after.effectiveWetHours;
        cpStep = { applied: true, moved: aW !== cpWet, beforeLevel: 'No rule yet', afterLevel: 'No rule yet', beforeFigure: cpWet, afterFigure: aW, sentence: aW === null ? 'No reading tonight.' : `Drops to ${aW} wet h, still with no published line.` };
      }
      pushNoRule(cp.length === 2 ? 'gray-mold' : gmIds[0], cp, {
        ids: gmIds, name: 'Gray mold', aboutState: 'always',
        fig: cpWet === null ? { value: null, unit: 'wet hours', label: 'No reading' } : { value: cpWet, unit: 'wet hours', label: `${cpWet} wet hours counted` },
        msg: stepSim ? 'Far fewer wet hours, still with no line to judge them.' : cpWet === null ? 'No humidity reading tonight, and no published line.' : 'Wet hours counted; no published line says how many matter.',
        wx: cpWet === null ? 'No reading; no published line.' : `${cpWet} wet h tonight; no published line (nearest advice: < 85% RH).`,
        about: 'Always.', def: ['Old flowers on fruit', 'Wounded stems'], next: `Look at cuts on ${walkDate}. Your dates would settle a line.`,
        look: { places: [hasCuke ? 'cucumber:bloom' : null, hasCuke ? 'cucumber:cut' : null, hasPep ? 'pepper:cut' : null].filter(Boolean), notes: [hasCuke ? 'Cucumbers: fruit tips & cut stems' : null, hasPep ? 'Peppers: cut stems' : null].filter(Boolean) },
        series: { kind: 'nightbars', highLine: null, mediumLine: null, nights: recentNights('effectiveWetHours'), afterTonight: cpStep ? cpStep.afterFigure : null },
        action: act('panel', 'Turn on Dehumidify, nights', 'Planner cannot send Dehumidify yet; set at controller panel.', { kind: 'dehumidify', targetTempF: 65, startHour: 21, endHour: 9 }),
        stepEffect: cpStep, miss: withMiss(['No published wet-hour threshold; not the same as Low.']),
        src: [hasCuke ? 'yunis' : null, hasPep ? 'ab-pep' : null, 'um-bot'].filter(Boolean)
      });

      if (hasPep) {
        const wb = SETTINGS.bacterialSpot.warmthRangeF.value;
        const minT = today ? today.dayMinTempF : null;
        const maxT = today ? today.dayMaxTempF : null;
        pushNoRule('bacterial-spot', ['pepper'], {
          ids: ['bacterial-spot'], name: 'Bacterial spot',
          fig: minT !== null && maxT !== null ? { value: maxT, minTempF: minT, maxTempF: maxT, warmthRangeF: wb, unit: '°F', label: `${minT}–${maxT} °F` } : { value: null, warmthRangeF: wb, unit: '°F', label: 'No rule yet' },
          msg: maxT !== null && maxT < wb[0] ? 'Mostly cooler than it likes, but no rule says that is safe.' : 'No hours published for bacterial spot.',
          wx: `No rule yet; likes ${wb[0]}–${wb[1]} °F wet, no hours published.`, about: 'Not known; seed, volunteers, old crop.',
          def: ['Working wet plants', 'Hand-watered plugs', 'Seed lot'], next: `Look at green peppers on ${walkDate}.`,
          look: { places: ['pepper:fruit'], notes: ['Green fruit: raised brown scabs'] },
          series: { kind: 'warmth', warmthRangeF: wb, dayMinTempF: minT, dayMaxTempF: maxT, nightMinTempF: today ? today.nightMinTempF : null, nightMaxTempF: today ? today.nightMaxTempF : null },
          action: act('walk', 'Check the green peppers', 'Raised brown scabs on fruit. Keep hands off wet plants.'),
          stepEffect: stepSim ? stepNoMove('No rule yet', 'No rule yet for bacterial spot.', maxT) : null,
          miss: ['No published hours of wetness; not the same as Low.'], src: ['um-bs', 'umn-spot']
        });
      }
    }

    if (standing.has('basil')) {
      const bdm = today ? today.basilDowny : null;
      const bSt = nightState(noReading || !bdm, halfMissing, Boolean(bdm && bdm.level === 'bad'), Boolean(bdm && bdm.level === 'watch'));
      const bAb = isFoundHere(finds, ['basil-downy']) ? 'found-here' : isReportedNear(reports, 'basil-downy', date) ? 'near' : 'not-near';
      const bLv = combineLevel(bSt, bAb);
      const ab = stepSim && stepSim.after.basilDowny;
      const bStep = ab ? nightStep(bLv.level, bdm ? bdm.maxContinuousWetHours : null, bAb, ab.maxContinuousWetHours, ab.level === 'bad', ab.level === 'watch', (v, lv) => `Drops to ${v} continuous wet h (${lv}).`) : null;
      push('basil-downy', ['basil'], {
        threatIds: ['basil-downy'], name: 'Downy mildew', level: bLv.level, tone: bLv.tone,
        figure: bSt === 'no-reading' || !bdm ? { value: null, unit: 'wet hours', label: 'No reading' } : { value: bdm.maxContinuousWetHours, darkSporulationHours: bdm.darkSporulationHours, unit: 'continuous wet hours', label: `${bdm.maxContinuousWetHours} continuous wet h` },
        sentence: bSt === 'no-reading' ? 'Not enough readings tonight to judge basil downy mildew.' : bAb === 'not-near' ? (bSt === 'suits' ? 'Tonight suits it, none reported near.' : 'Below the line, none near.') : bLv.level === 'High' ? 'Reported near and tonight crosses the line.' : 'Reported near; watch night humidity.',
        answers: ans(['basil'], bSt === 'no-reading' || !bdm ? 'No reading tonight.' : `${bdm.maxContinuousWetHours} continuous wet h; ${bdm.darkSporulationHours} dark h >= 95% RH.`, bSt, bAb === 'found-here' ? 'Found here this season.' : bAb === 'near' ? 'Reported near.' : 'None reported near; blows in each summer.', bAb, ['Resistant variety'], `Shows 5–10 d (${addIsoDays(date, 5)} to ${addIsoDays(date, 10)}).`),
        lookDate: addIsoDays(date, 5), lookFor: { places: ['basil:low'], notes: ['Yellow between veins, gray dust under'] },
        series: { kind: 'nightbars', highLine: 4, mediumLine: null, nights: recentNights('maxContinuousWetHours'), afterTonight: bStep ? bStep.afterFigure : null },
        action: bAb === 'not-near' ? act('wait', 'Nothing to do until it is near', 'Turns High once reported in MA, RI, CT, or Long Island.') : act('walk', 'Check undersides of basil leaves', 'Yellow between veins, gray spores under.'),
        stepEffect: bStep, missing: withMiss(['No humidity reading at towers; UMass 85% vs 95% RH in diseaseweather.js.']),
        trust: 'Weather alone: none. With a report: good.', sources: ['um-bdm', 'um-notes', 'dw']
      });
    }

    if (standing.has('lettuce')) {
      const ldm = today ? today.lettuceDowny : null;
      const lSt = nightState(noReading || !ldm, halfMissing, Boolean(ldm && ldm.level === 'bad'), Boolean(ldm && ldm.level === 'watch'));
      const lAb = isFoundHere(finds, ['lettuce-downy']) ? 'found-here' : isReportedNear(reports, 'lettuce-downy', date) ? 'near' : lastYear['lettuce-downy'] === true ? 'here-last-year' : 'not-known';
      const lLv = combineLevel(lSt, lAb);
      const al = stepSim && stepSim.after.lettuceDowny;
      const lStep = al ? nightStep(lLv.level, ldm ? ldm.wetHours : null, lAb, al.wetHours, al.level === 'bad', al.level === 'watch', (v, lv) => `Drops to ${v} wet h (${lv}).`) : null;
      push('lettuce-downy', ['lettuce'], {
        threatIds: ['lettuce-downy'], name: 'Downy mildew', level: lLv.level, tone: lLv.tone,
        figure: lSt === 'no-reading' || !ldm ? { value: null, unit: 'wet hours', label: 'No reading' } : { value: ldm.wetHours, effectiveWetHours: ldm.effectiveWetHours, unit: 'wet hours', label: `${ldm.wetHours} wet hours` },
        sentence: lSt === 'no-reading' ? 'Not enough readings tonight to judge lettuce downy mildew.' : lLv.level === 'Not known here' ? 'Not settled whether lettuce downy mildew winters here.' : `${ldm.wetHours} wet hours at 41–75 °F.`,
        answers: ans(['lettuce'], lSt === 'no-reading' || !ldm ? 'No reading tonight.' : `${ldm.wetHours} wet h (${ldm.effectiveWetHours} effective) at 41–75 °F.`, lSt, lAb === 'not-known' ? 'Not settled whether it winters here.' : lAb === 'found-here' ? 'Found here this season.' : 'Reported near or here last year.', lAb, ['Resistant variety matched to race'], `Scout in 5–7 d (${addIsoDays(date, 5)} to ${addIsoDays(date, 7)}).`),
        lookDate: addIsoDays(date, 5), lookFor: { places: ['lettuce:low'], notes: ['Pale angular patches, white fuzz under'] },
        series: { kind: 'nightbars', highLine: 3, mediumLine: 2, nights: recentNights('wetHours'), afterTonight: lStep ? lStep.afterFigure : null },
        action: act('walk', 'Check older lettuce leaves', 'Pale angular patches with white fuzz under.'),
        stepEffect: lStep, missing: withMiss(['No humidity reading at towers.']), trust: 'Low without tower reading; overwintering not settled.', sources: ['um-ldm', 'dw']
      });
    }

    if (standing.has('flower')) {
      const flH = SETTINGS.flowerGrayMold.highWetHours.value;
      const flW = today ? today.flowerGrayMoldWetHours : null;
      const flSt = nightState(noReading, halfMissing, flW >= flH - EPS, false);
      const flAb = isFoundHere(finds, ['flower-gray-mold']) ? 'found-here' : 'always';
      const flLv = combineLevel(flSt, flAb);
      const flStep = nightStep(flLv.level, flW, flAb, stepSim ? stepSim.after.flowerGrayMoldWetHours : null, Boolean(stepSim && stepSim.after.flowerGrayMoldWetHours >= flH - EPS), false, (v, lv) => `Drops to ${v} wet h (${lv}).`);
      push('flower-gray-mold', ['flower'], {
        threatIds: ['flower-gray-mold'], name: 'Gray mold', level: flLv.level, tone: flLv.tone,
        figure: flSt === 'no-reading' ? { value: null, unit: 'wet hours', label: 'No reading' } : { value: flW, unit: 'wet hours', label: `${flW} wet hours` },
        sentence: flSt === 'no-reading' ? 'No humidity reading tonight.' : flLv.level === 'High' ? 'Blooms wet long enough for gray mold.' : 'Below the 8-hour cool wet-bloom line.',
        answers: ans(['flower'], flSt === 'no-reading' ? 'No reading tonight.' : `${flW} wet h at 55–65 °F (High ${flH} h).`, flSt, 'Always.', flAb, ['Old blooms', 'Crowding'], `Look at open blooms on ${walkDate}.`),
        lookDate: walkDate, lookFor: { places: ['flower:bloom'], notes: ['Tan petal flecks; lily leaf spots'] },
        series: { kind: 'nightbars', highLine: flH, mediumLine: null, nights: recentNights('flowerGrayMoldWetHours'), afterTonight: flStep ? flStep.afterFigure : null },
        action: act('walk', 'Check open blooms', 'Remove spent blooms; look for tan petal flecks.'),
        stepEffect: flStep, missing: withMiss(['Wetness at crates.']), trust: 'Low without reading at crates.', sources: ['um-botcf']
      });
      pushWeekly('flower-powdery', ['flower'], {
        ids: ['flower-powdery'], msg: 'Powdery mildew is a weekly look.', stepMsg: 'Powdery mildew is a weekly look.',
        wx: 'No weather line.', about: 'Lives over on old plants.', def: ['Crowding', 'Shade'], next: `Look ${walkDate}. Round 3–7 d.`,
        look: { places: ['flower:low'], notes: ['White patches on lower leaves'] }, fast: 3, at: 'Look at lower leaves', ad: 'White patches on lower leaves.', miss: [], src: ['um-pmo']
      });
      pushNoRule('flower-rust-downy', ['flower'], {
        ids: ['flower-rust-downy'], name: 'Rust and downy mildew', msg: 'No published hours line for rust or downy mildew on cut flowers.',
        wx: 'No rule yet: wet leaves and RH > 85%, no hours published.', about: 'Not known.', def: [], next: `Look under leaves on ${walkDate}.`,
        look: { places: ['flower:low'], notes: ['Rusty bumps or pale patches with fuzz under leaf'] },
        action: act('walk', 'Look under flower leaves', 'Rusty bumps or pale patches with fuzz under leaf.'),
        miss: ['Hours of wetness; no rule yet is not the same as Low.'], src: ['um-dmo']
      });
    }

    const ordered = cfg.sort === 'severity' ? sortThreatsBySeverity(threats) : [...threats].sort((a, b) => (a.order || 99) - (b.order || 99));
    return {
      place: houseId, house: houseName, date,
      status: noReading ? (today && today.noHumiditySensor ? 'no-humidity-sensor' : 'no-reading') : halfMissing ? 'half-missing' : 'ok',
      crops: cropKeys, threats: ordered, leafMoldAlert: topLeafMoldAlert,
      dataQuality: today ? { nightStatus: today.nightStatus, expectedHours: today.nightExpectedHours, observedHours: today.nightObservedHours, missingHours: today.nightMissingHours, missingSlots: today.nightMissingSlots, missingNote: today.nightMissingNote, sensorNote: today.sensorNote } : null,
      stepSimulated: Boolean(stepSim)
    };
  }

  const api = {
    CACHE_VERSION, SOURCES, SETTINGS, OWNER_ORDER, LEVEL_RANK,
    sunHours, septoriaDailyPoints, combineLevel, summarizeDay, summarizeHistory,
    isDayFinished, createDayCache, loadHistory, simulateNightStep, sortThreatsBySeverity, threatsFor
  };

  if (node) {
    module.exports = api;
  } else {
    root.LRFDiseaseRisk = api;
  }
})(typeof window === 'object' ? window : globalThis);
