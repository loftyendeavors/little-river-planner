/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* House disease risk rules (#1206).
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
    ['owner', 'Farm record (#1018, #1206)', 'https://github.com/loftyendeavors/little-river-planner/issues/1206']
  ].map(([k, name, url]) => [k, { name, url }]));

  const MOLD = DW.DISEASES['tomato-leaf-mold'].thresholds;   // the leaf mold line is js/diseaseweather.js's, and read here
  const setting = (value, unit, kind, source, note) => ({ value, unit, final: false, kind, source: Array.isArray(source) ? source : [source], note });

  const SETTINGS = {
    leafMold: {
      dampMinRhPct: setting(MOLD.rhMinPct.value, '% RH', 'sourced', ['um-lm', 'dw'], '>= 85% RH.'),
      dampTempRangeF: setting(MOLD.tempActiveF.value, '°F', 'sourced', ['dw'], '50–90 °F.'),
      minObservedHoursPerDay: setting(12, 'hours', 'starting', ['owner'], 'Min valid h/day to scale 24 h.'),
      windowDays: setting(14, 'days', 'starting', ['um-lm', 'dw'], '2-week window (~1 round).'),
      minValidDaysInWindow: setting(10, 'days', 'starting', ['owner'], 'Min 10/14 valid days.'),
      highAvgDampHoursPerDay: setting(10, 'hours/day', 'fitted', ['owner'], 'House A 2026: >= 10 High.'),
      mediumAvgDampHoursPerDay: setting(7, 'hours/day', 'starting', ['owner'], '7–<10 Medium.'),
      alertConsecutiveNights: setting(MOLD.consecutiveNightsForAlert.value, 'nights', 'fitted', ['owner'], '5-night alert (#1018).'),
      alertNightMinHours: setting(MOLD.nightMinHours.value, 'hours', 'fitted', ['owner'], '8 h/night (#1018).'),
      alertReminderDays: setting(MOLD.reminderIntervalNights.value, 'nights', 'starting', ['owner'], 'Weekly reminder (#1018).')
    },
    grayMold: {
      tempRangeF: setting([55, 75], '°F', 'sourced', ['um-bot', 'psu-bot', 'uconn-bot'], '55–75 °F.'),
      highWetHours: setting(8, 'hours', 'sourced', ['um-bot', 'psu-bot', 'uconn-bot', 'dw'], '>= 8 h High.'),
      mediumWetHours: setting(5, 'hours', 'sourced', ['dw'], '5–<8 h Medium.')
    },
    septoria: {
      firstSeasonPoints: setting(35, 'points', 'sourced', ['fast-1978', 'rut-tomcast', 'uconn-eb'], '35-pt gate (Madden 1978).'),
      minDaysInField: setting(35, 'days', 'sourced', ['fast-1978'], '5 weeks in field (Madden 1978).'),
      rollingWindowDays: setting(7, 'days', 'sourced', ['fast-1978', 'plant-dis-1986'], '7-night rolling CS.'),
      maxNightPoints: setting(4, 'points', 'sourced', ['fast-1978'], 'Most one night can give (Table 1): what a night not read may hide.'),
      maxUnreadSeasonShare: setting(0.05, 'share', 'starting', ['owner'], 'Up to 1 night in 20 since planting not read: the season count stands, gap named.'),
      highSevenDayPoints: setting(null, 'points', 'starting', ['fast-1978', 'plant-dis-1986'], 'Null: Madden 1978 uses >= (CS >= 14 or >= 11); High line held open (#1206).'),
      mediumSevenDayPoints: setting(6, 'points', 'starting', ['owner'], '>= 6 Medium; <= 5 Low.')
    },
    flowerGrayMold: {
      tempRangeF: setting([55, 65], '°F', 'sourced', ['um-botcf'], '55–65 °F.'),
      highWetHours: setting(8, 'hours', 'sourced', ['um-botcf'], '>= 8 h High.')
    },
    bacterialSpot: {
      warmthRangeF: setting([75, 86], '°F', 'sourced', ['umn-spot', 'um-bs'], 'Graph band only; No rule yet.')
    },
    nearRegions: setting(['MA', 'RI', 'CT', 'LI'], 'regions', 'starting', ['owner'], 'Near = MA, RI, CT, or LI.'),
    coverage: {
      maxMissingShare: setting(0.5, 'share', 'starting', ['dw', 'owner'], '>= 50% missing -> No reading, never Low.')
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

  /* What a day's summary rests on besides its readings: the time zone, the night's hours, the leaf offsets and the humidity
   * shift. A kept day is used again only for the same ones (#1206). */
  function summaryBasis(house, date, options) {
    const cfg = options || {};
    const tz = tzOf(cfg);
    const sun = sunHours(date, { ...cfg, timeZone: tz });
    const o = DW.resolveOffsets(cfg.preset || (house && typeof house === 'object' ? house : null) || 'doublePolyHaf', cfg.offsets);
    return [tz, sun.sunriseHour, sun.sunsetHour, o.duskF, o.nightF, o.sunriseWarmingF, o.sunriseFlatF, o.dayF, finite(cfg.rhShiftPct) ? cfg.rhShiftPct : 0].join('|');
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
      const b = byHour.get(r.hour) || { t: [], rh: [] };
      byHour.set(r.hour, b);
      if (r.tempF !== null) {
        b.t.push(r.tempF);
      }
      if (r.rh !== null) {
        b.rh.push(r.rh);
      }
    }
    const lmMinRh = SETTINGS.leafMold.dampMinRhPct.value;
    const lmTemp = SETTINGS.leafMold.dampTempRangeF.value;
    const spotWarm = SETTINGS.bacterialSpot.warmthRangeF.value;
    const rhShift = finite(cfg.rhShiftPct) ? cfg.rhShiftPct : 0;
    let dayObservedTempHours = 0;
    let dayObservedRhHours = 0;
    let dayDampRaw = 0;
    let dayWarmHours = 0;
    let dayMinTempF = null;
    let dayMaxTempF = null;
    for (const b of byHour.values()) {
      const tMean = b.t.length ? b.t.reduce((a, v) => a + v, 0) / b.t.length : null;
      const rhMean = b.rh.length ? clamp(b.rh.reduce((a, v) => a + v, 0) / b.rh.length + rhShift, 0, 100) : null;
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
    const dayDampHours = dayObservedRhHours >= SETTINGS.leafMold.minObservedHoursPerDay.value ? round(dayDampRaw * 24 / dayObservedRhHours, 2) : null;
    const night = DW.judgeNight({
      house, date, readings: flat, crops: ['tomato', 'cucumber', 'lettuce', 'basil'],
      timeZone: tz, sunriseHour: sun.sunriseHour, sunsetHour: sun.sunsetHour, offsets: cfg.offsets, preset: cfg.preset, rhShiftPct: cfg.rhShiftPct
    });
    const dq = night.dataQuality || {};
    const nc = night.counts || {};
    const expected = finite(dq.expectedHours) ? dq.expectedHours : 0;
    const observed = finite(dq.observedHours) ? dq.observedHours : 0;
    const missing = finite(dq.missingHours) ? dq.missingHours : expected;
    const halfMissing = expected > 0 && missing >= expected * SETTINGS.coverage.maxMissingShare.value - EPS;
    const noHumiditySensor = night.status === 'no-humidity-sensor';
    const sensorSilent = !noHumiditySensor && observed === 0;
    const notRead = noHumiditySensor || sensorSilent;
    const ifRead = v => (notRead ? null : v);
    const nightStatus = noHumiditySensor ? 'no-humidity-sensor' : sensorSilent ? 'sensor-silent' : halfMissing ? 'half-missing' : missing > 0 ? 'partial' : 'ok';
    const hours = night.hours || [];
    const gmCounts = DW.countInTempWindow(hours, SETTINGS.grayMold.tempRangeF.value);
    const flCounts = DW.countInTempWindow(hours, SETTINGS.flowerGrayMold.tempRangeF.value);
    const lmCounts = DW.countInTempWindow(hours, SETTINGS.leafMold.dampTempRangeF.value);
    const wetOrMaybe = hours.filter(h => !h.missing && (h.state === 'WET' || h.state === 'MAYBE'));
    const meanWetTempF = wetOrMaybe.length ? round(wetOrMaybe.reduce((s, h) => s + h.tempF, 0) / wetOrMaybe.length, 1) : null;
    const effWet = nc.effectiveWetHours || 0;
    const rMap = new Map((night.risks || []).map(r => [r.id, r]));
    const pickR = (id, ks) => {
      const r = rMap.get(id);
      return r ? Object.fromEntries([['level', r.level], ...ks.map(k => [k, r.metrics[k]])]) : null;
    };
    const nTemps = hours.filter(h => !h.missing && finite(h.tempF)).map(h => h.tempF);
    return {
      v: CACHE_VERSION, basis: summaryBasis(house, date, cfg), date, sunriseHour: sun.sunriseHour, sunsetHour: sun.sunsetHour,
      nightStatus, noHumiditySensor, halfMissing,
      nightExpectedHours: expected, nightObservedHours: observed, nightMissingHours: missing,
      nightMissingSlots: dq.missingSlots || [], nightMissingNote: dq.missingNote || null, sensorNote: night.sensorNote || null,
      wetHours: ifRead(nc.wetHours || 0), maybeHours: ifRead(nc.maybeHours || 0), evapLagHours: ifRead(nc.evapLagHours || 0),
      effectiveWetHours: ifRead(effWet), maxContinuousWetHours: ifRead(nc.maxContinuousWetHours || 0), rh85Hours: ifRead(lmCounts.rh85Hours),
      leafMoldNightQualifies: !notRead && lmCounts.rh85Hours >= SETTINGS.leafMold.alertNightMinHours.value,
      grayMoldEffectiveWetHours: ifRead(gmCounts.effectiveWetHours), grayMoldWetHours: ifRead(gmCounts.wetHours),
      flowerGrayMoldWetHours: ifRead(flCounts.effectiveWetHours), meanWetTempF,
      septoriaPoints: ifRead(septoriaDailyPoints(effWet, meanWetTempF)),
      cucumberDowny: pickR('cucumber-downy-mildew', ['effectiveWetHours', 'wetHours', 'meanWetTempF', 'neededHours', 'watchHours', 'countedHours', 'countedFromF']),
      basilDowny: pickR('basil-downy-mildew', ['effectiveWetHours', 'maxContinuousWetHours', 'darkSporulationHours', 'darkSporulationWatchHours']),
      lettuceDowny: pickR('lettuce-downy-mildew', ['wetHours', 'effectiveWetHours', 'postSunriseWetHours']),
      dayObservedTempHours, dayObservedRhHours, dayDampRaw, dayDampHours, dayWarmHours: dayObservedTempHours ? dayWarmHours : null,
      dayMinTempF: dayMinTempF === null ? null : round(dayMinTempF, 1), dayMaxTempF: dayMaxTempF === null ? null : round(dayMaxTempF, 1),
      nightMinTempF: nTemps.length ? round(Math.min(...nTemps), 1) : null, nightMaxTempF: nTemps.length ? round(Math.max(...nTemps), 1) : null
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
      get(id, d, basis) {
        const k = keyOf(id, d);
        try {
          const p = hasWeb ? JSON.parse(storage.getItem(k) || 'null') : mem.get(k);
          return p && p.v === CACHE_VERSION && (basis === undefined || p.basis === basis) ? p : null;
        } catch {
          return null;
        }
      },
      set(id, d, s) {
        if (!s || s.v !== CACHE_VERSION) {
          return false;
        }
        try {
          if (hasWeb) {
            storage.setItem(keyOf(id, d), JSON.stringify(s));
          } else {
            mem.set(keyOf(id, d), s);
          }
          return true;
        } catch {
          return false;
        }
      },
      has(id, d) {
        return this.get(id, d) !== null;
      },
      clear(id) {
        const p = id ? `${pre}:${String(id)}:` : `${pre}:`;
        if (hasWeb && typeof storage.removeItem === 'function' && typeof storage.length === 'number' && typeof storage.key === 'function') {
          const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(k => typeof k === 'string' && k.startsWith(p));
          for (const k of keys) {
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
        const arr = byDate.get(n.date) || [];
        arr.push(raw);
        byDate.set(n.date, arr);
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
        const hit = cache.get(houseId, d, summaryBasis(house, d, cfg));
        if (hit) {
          cachedDates.push(d);
          days.push(hit);
          continue;
        }
      }
      const curRaw = await readRaw(d);
      const nextRaw = await readRaw(addIsoDays(d, 1));
      const summary = summarizeDay(house, d, [...flattenAll(curRaw), ...flattenAll(nextRaw)], cfg);
      // a silent night is read again next time: its readings may only have been late
      const answered = curRaw !== null && curRaw !== undefined && nextRaw !== null && nextRaw !== undefined && summary.nightStatus !== 'sensor-silent';
      if (cache && finished && answered) {
        cache.set(houseId, d, summary);
      }
      days.push(summary);
    }
    return { houseId, fromDate, toDate, days, fetchedDates, cachedDates };
  }

  /* ---------- Standing crops, level matrix, step simulation & rolling series ---------- */
  function matchCropKey(raw) {
    const hit = CROP_MATCHERS.find(([, re]) => re.test(String(raw || '')));
    return hit ? hit[0] : null;
  }

  function resolveStanding(place, date, options) {
    const cfg = options || {};
    const byCrop = new Map();
    const add = (key, info) => {
      const e = byCrop.get(key) || { crop: key, beds: [], planted: null, out: null, varieties: [] };
      byCrop.set(key, e);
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
        if (key) {
          add(key, { bedId: o.bedId || null, planted: isIsoDate(o.planted) ? o.planted : (finite(o.ageDays) ? addIsoDays(planDate, -Math.max(0, Math.round(o.ageDays))) : null), out: isIsoDate(o.out) ? o.out : null, varietyId: o.varietyId || null });
        }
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
      const outDp = step.kind === 'dehumidify' && outsideDp ? (finite(outsideDp[n.hour]) ? outsideDp[n.hour] : (finite(outsideDp[`${n.date} ${pad2(n.hour)}`]) ? outsideDp[`${n.date} ${pad2(n.hour)}`] : null)) : null;
      const dp2 = outDp !== null ? Math.min(dp, outDp) : dp;
      const rhRaw = rhAtTempForDewPoint(t2, dp2);
      const rh2 = rhRaw === null ? n.rh : Math.min(n.rh, rhRaw);
      const out = { ...raw };
      const tKey = finite(raw.tempF) ? 'tempF' : (finite(raw.temp) ? 'temp' : (finite(raw.t) ? 't' : 'tempF'));
      out[tKey] = round(t2, 1);
      out[finite(raw.rh) ? 'rh' : (finite(raw.hum) ? 'hum' : 'rh')] = round(rh2, 1);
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

  const nightNotRead = s => !s || s.noHumiditySensor === true || s.nightStatus === 'sensor-silent';

  /* Nights running, counted back from this one to the day the tomatoes went in: damp before that never reached a leaf of theirs. A night
   * not read ends the run, as one with no reading and not as a dry one. `planted` left out counts every night there is. */
  function leafMoldFiveNightAlert(dayMap, date, planted) {
    const stood = d => !isIsoDate(planted) || d >= planted;
    const today = dayMap.get(date);
    const unknown = s => nightNotRead(s) || (s.halfMissing && !s.leafMoldNightQualifies);
    let streak = 0;
    let d = date;
    while (stood(d) && dayMap.has(d) && dayMap.get(d).leafMoldNightQualifies) {
      streak += 1;
      d = addIsoDays(d, -1);
    }
    const bar = SETTINGS.leafMold.alertConsecutiveNights.value;
    const active = streak >= bar;
    return {
      streakNights: unknown(today) ? null : streak, active, alertDue: active && (streak - bar) % SETTINGS.leafMold.alertReminderDays.value === 0,
      stoppedAtUnread: stood(d) && unknown(dayMap.get(d)) ? d : null,
      nightRh85Hours: today ? today.rh85Hours : null,
      rule: `${SETTINGS.leafMold.alertNightMinHours.value} h >= ${SETTINGS.leafMold.dampMinRhPct.value}% RH, ${bar} nights (#1018)`
    };
  }

  /* Points by the night since planting. A night not read, or half of it, is a gap: its points are not known, so the sums are the
   * least they can be, and seasonGap and weekGap are the most the gaps could add. */
  function computeSeptoriaSeries(dayMap, plantedDate, date) {
    const sept = {
      planted: null, seasonPoints: null, sevenDayPoints: null, tonightPoints: 0, tonightGap: 0, daysInField: null, countingStarted: false,
      firstCountDate: null, nights: 0, unread: [], unreadWeek: [], seasonGap: 0, weekGap: 0, weekSeries: []
    };
    if (!isIsoDate(plantedDate)) {
      return sept;
    }
    const firstBar = SETTINGS.septoria.firstSeasonPoints.value;
    const minDays = SETTINGS.septoria.minDaysInField.value;
    const win = SETTINGS.septoria.rollingWindowDays.value;
    const most = SETTINGS.septoria.maxNightPoints.value;
    const sum = (list, k) => list.reduce((a, n) => a + n[k], 0);
    const daily = [];
    let week = [];
    Object.assign(sept, { planted: plantedDate, seasonPoints: 0, sevenDayPoints: 0, daysInField: 0 });
    for (const d of dateRange(plantedDate, date)) {
      const s = dayMap.get(d);
      const read = Boolean(s) && finite(s.septoriaPoints);
      const points = read ? s.septoriaPoints : 0;
      const gap = read && !s.halfMissing ? 0 : Math.max(0, most - points);
      daily.push({ date: d, points, gap, whole: read && !s.halfMissing });
      week = daily.slice(-win);
      sept.seasonPoints += points;
      sept.seasonGap += gap;
      sept.daysInField = isoDayDiff(plantedDate, d);
      if (!sept.firstCountDate && sept.seasonPoints >= firstBar && sept.daysInField >= minDays) {
        sept.firstCountDate = d;
      }
      sept.weekSeries.push({ date: d, sevenDayPoints: read ? sum(week, 'points') : null, seasonPoints: sept.seasonPoints, daysInField: sept.daysInField, nightsNotRead: week.filter(n => !n.whole).length });
    }
    if (daily.length) {
      const tonight = daily[daily.length - 1];
      const datesOf = list => list.filter(n => !n.whole).map(n => n.date);
      Object.assign(sept, { tonightPoints: tonight.points, tonightGap: tonight.gap, sevenDayPoints: sum(week, 'points'), weekGap: sum(week, 'gap'), unread: datesOf(daily), unreadWeek: datesOf(week) });
    }
    sept.nights = daily.length;
    sept.countingStarted = sept.firstCountDate !== null;
    return sept;
  }

  /* "2026-06-08 to 2026-06-11, 2026-07-02": the last three spells, and how many before them */
  function spansText(dates) {
    const spans = [];
    for (const d of dates) {
      const last = spans[spans.length - 1];
      if (last && addIsoDays(last[1], 1) === d) {
        last[1] = d;
      } else {
        spans.push([d, d]);
      }
    }
    const shown = spans.slice(-3).map(([a, b]) => (a === b ? a : `${a} to ${b}`)).join(', ');
    return spans.length > 3 ? `${shown} and ${spans.length - 3} earlier` : shown;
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
    const noReading = nightNotRead(today);
    const halfMissing = Boolean(today && today.halfMissing);
    const partialMissing = Boolean(today && today.nightMissingHours > 0);
    const finds = cfg.finds || {};
    const reports = cfg.reports || {};
    const lastYear = cfg.lastYear || {};
    const garden = cfg.engine && cfg.engine.plan && (cfg.engine.plan.gardens || []).find(g => g.id === (cfg.gardenId || houseId));
    const isHouseA = [houseId, houseName, cfg.gardenId, garden && garden.name].some(v => /(^|[\s-])house[\s-]*a$|^a$/i.test(String(v || '').trim()));
    const threats = [];
    let topLeafMoldAlert = null;

    const NO_RD = 'No reading';
    const NO_RD_TX = 'No reading tonight.';
    const FOUND_TX = 'Found here this season.';
    const WAIT_NEAR = act('wait', 'Nothing to do until it is near', 'Turns High once reported in MA, RI, CT, or Long Island.');
    const DEHUM_PANEL = act('panel', 'Turn on Dehumidify, nights', 'Planner cannot send Dehumidify; set at controller panel.', { kind: 'dehumidify', targetTempF: 65, startHour: 21, endHour: 9 });
    const NO_LINE = 'No published hours; not Low.';
    const whereTx = { 'found-here': 'and it is here', near: 'and it is near', 'here-last-year': 'here last year', 'not-near': 'none near' };
    const recentNights = field => Array.from({ length: 14 }, (_, i) => {
      const d = addIsoDays(date, i - 13);
      const s = dayMap.get(d);
      return { date: d, value: !nightNotRead(s) && finite(s[field]) ? s[field] : null, incomplete: Boolean(s && s.halfMissing && !nightNotRead(s)) };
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
    const fig = (noRd, val, unit, label, extra) => (noRd ? { value: null, ...(extra || {}), unit, label: NO_RD } : { value: val, ...(extra || {}), unit, label });
    const push = (id, crops, spec) => threats.push({ id, crops, beds: bedsOf(crops, standing), order: OWNER_ORDER[id] || 99, ...spec });
    const nightStep = (bLvl, bFig, about, aFig, aSuits, aPartly, msg) => {
      if (!stepSim) {
        return null;
      }
      const aSt = nightState(nightNotRead(stepSim.after), stepSim.after.halfMissing, aSuits, aPartly);
      const aLvl = combineLevel(aSt, about);
      const shown = aSt === 'no-reading' ? null : aFig;
      return { applied: true, moved: shown !== bFig || aLvl.level !== bLvl, beforeLevel: bLvl, afterLevel: aLvl.level, beforeFigure: bFig, afterFigure: shown, sentence: shown === null ? NO_RD_TX : msg(shown, aLvl.level) };
    };
    const pushWeekly = (id, crops, o) => {
      const f = isFoundHere(finds, o.ids);
      push(id, crops, {
        threatIds: o.ids, name: 'Powdery mildew', level: 'Weekly look', tone: 'look',
        figure: { value: null, unit: null, label: '' }, sentence: stepSim ? o.stepMsg : o.msg,
        answers: ans(crops, o.wx, 'weekly-look', f ? FOUND_TX : o.about, f ? 'found-here' : 'here-last-year', o.def, o.next),
        lookDate: walkDate, lookFor: o.look, series: { kind: 'weeks', lookDate: walkDate, fastDays: o.fast },
        action: act('walk', o.at, o.ad),
        stepEffect: stepSim ? stepNoMove('Weekly look', o.stepMsg) : null,
        missing: o.miss, trust: 'Weekly look', sources: o.src
      });
    };
    const pushNoRule = (id, crops, o) => {
      const f = isFoundHere(finds, o.ids);
      push(id, crops, {
        threatIds: o.ids, name: o.name, level: 'No rule yet', tone: 'none',
        figure: o.fig || { value: null, unit: null, label: 'No rule yet' }, sentence: o.msg,
        answers: ans(crops, o.wx, 'no-rule-yet', f ? FOUND_TX : o.about, f ? 'found-here' : (o.aboutState || 'not-known'), o.def, o.next),
        lookDate: walkDate, lookFor: o.look, series: o.series || null, action: o.action,
        stepEffect: o.stepEffect !== undefined ? o.stepEffect : (stepSim ? stepNoMove('No rule yet', `No rule yet for ${o.name.toLowerCase()}.`) : null),
        missing: o.miss, trust: 'No rule yet', sources: o.src
      });
    };
    const pushNight = (id, crops, o) => {
      const st = nightState(noReading || o.noData, halfMissing, o.suits, o.partly);
      const lv = combineLevel(st, o.aboutState);
      const stp = stepSim && o.hasAfter !== false ? nightStep(lv.level, st === 'no-reading' ? null : o.val, o.aboutState, o.aVal, o.aSuits, o.aPartly, o.stepMsg || ((v, l) => `Drops to ${v} wet h (${l}).`)) : null;
      push(id, crops, {
        threatIds: o.ids, name: o.name, level: lv.level, tone: lv.tone,
        figure: fig(st === 'no-reading', o.val, o.unit || 'wet hours', o.figLabel || `${o.val} wet hours`, st === 'no-reading' ? (o.noRdExtra || {}) : (o.extra || {})),
        sentence: st === 'no-reading' ? NO_RD_TX : o.msg(st),
        answers: ans(crops, st === 'no-reading' ? NO_RD_TX : o.wx, st, o.about, o.aboutState, o.def, o.next),
        lookDate: o.lookDate, lookFor: o.look,
        series: { kind: o.sKind || 'nightbars', ...(o.sExtra || {}), nights: recentNights(o.field), afterTonight: stp ? stp.afterFigure : null },
        action: o.action, stepEffect: stp, missing: withMiss(o.miss), trust: o.trust, sources: o.src
      });
    };

    if (standing.has('tomato')) {
      const tom = standing.get('tomato');
      pushWeekly('tomato-powdery', ['tomato'], {
        ids: ['tomato-powdery'], msg: 'Drying the house doesn’t stop it. Look on Monday.', stepMsg: 'A warmer night isn’t for powdery mildew.',
        wx: 'No line; sources disagree (<80–99% RH).', about: 'Midsummer; first on list.',
        def: ['High N', 'Shade', 'Overwintered plants'], next: `Look ${walkDate} (7 d).`,
        look: { places: ['tomato:low', 'tomato:stem'], notes: ['Lower leaves: white patches on top', 'Stems; fruit clean'] },
        fast: 7, at: 'Look at the lower leaves', ad: 'White patches on top, then stems.',
        miss: ['Sources disagree on RH.', 'Farm dates; resistance.'], src: ['um-tpm', 'uconn-tpm', 'osu-tpm', 'inrae-tpm', 'jacob', 'owner']
      });

      const gmH = SETTINGS.grayMold.highWetHours.value;
      const gmM = SETTINGS.grayMold.mediumWetHours.value;
      const gmEff = today ? today.grayMoldEffectiveWetHours : null;
      const gmNom = today ? today.grayMoldWetHours : null;
      const gmAb = isFoundHere(finds, ['gray-mold']) ? 'found-here' : 'always';
      const gmA = stepSim ? stepSim.after.grayMoldEffectiveWetHours : null;
      pushNight('tomato-gray-mold', ['tomato'], {
        ids: ['gray-mold'], name: 'Gray mold', val: gmEff, suits: gmEff >= gmH - EPS, partly: gmEff >= gmM - EPS,
        aboutState: gmAb, about: gmAb === 'found-here' ? FOUND_TX : 'Always.',
        aVal: gmA, aSuits: Boolean(stepSim && gmA >= gmH - EPS), aPartly: Boolean(stepSim && gmA >= gmM - EPS),
        stepMsg: (v, lv) => lv === 'Low' ? `At ${stepSim.step.targetTempF || 72} °F, too short (${v} h).` : `Drops to ${v} wet h (${lv}).`,
        extra: { nominalWetHours: gmNom }, noRdExtra: { nominalWetHours: null },
        msg: st => st === 'suits' ? 'Long enough tonight for gray mold.' : st === 'partly' ? 'Borderline wet night.' : 'Too short tonight.',
        wx: `${gmEff} wet h at 55–75 °F (${gmNom} nominal; High ${gmH} h, Med ${gmM} h).`,
        def: ['Fresh cuts open ~24 h'], next: `Shows 3–5 d (${addIsoDays(date, 3)}–${addIsoDays(date, 5)}).`,
        lookDate: addIsoDays(date, 3), look: { places: ['tomato:cut', 'tomato:truss'], notes: ['Cut stems: gray fuzz', 'Old flowers/fruit ends'] },
        sExtra: { highLine: gmH, mediumLine: gmM }, field: 'grayMoldEffectiveWetHours',
        action: act('call', 'Warm the night to 72 °F', '7 °F over tomatoes’ 62–65 °F night range (outside Autopilot); holds until reset.', { kind: 'warm', targetTempF: 72, startHour: 21, endHour: 9 }),
        miss: ['No leaf sensor.', 'No farm dates; last pruning.'], trust: 'Untested: no dates.', src: ['um-bot', 'psu-bot', 'uconn-bot', 'dw']
      });

      const lmRoll = rollingLeafMold(dayMap, date);
      const lmAlert = leafMoldFiveNightAlert(dayMap, date, tom.planted);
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
      if (stepSim && lmRoll.avg !== null && !nightNotRead(stepSim.base)) {
        const last7 = Array.from({ length: 7 }, (_, i) => dayMap.get(addIsoDays(date, i - 6))).filter(s => s && finite(s.dayDampHours)).map(s => s.dayDampHours);
        const cut = Math.max(0, stepSim.base.rh85Hours - stepSim.after.rh85Hours);
        const asIsDay = last7.length ? last7.reduce((a, b) => a + b, 0) / last7.length : lmRoll.avg;
        const avgWith = v => last7.length ? round((last7.reduce((a, b) => a + b, 0) + v * 7) / (last7.length + 7), 1) : round(v, 1);
        const asIsAhead = avgWith(asIsDay);
        const proj = avgWith(Math.max(0, asIsDay - cut));
        const pLv = combineLevel(proj >= lmH - EPS ? 'suits' : proj >= lmM - EPS ? 'partly' : 'no', lmAb);
        lmStep = { applied: true, moved: cut > 0 && (proj !== asIsAhead || pLv.level !== lmLv.level), beforeLevel: lmLv.level, afterLevel: pLv.level, beforeFigure: lmVal, asIsAhead, afterFigure: proj, sentence: cut > 0 ? `Warm nights bring it to ${proj} damp h/day (${pLv.level}).` : `No reduction (${proj} ahead).` };
      }
      const lmMiss = ['2027 resistance.', 'Second canopy RH sensor.'];
      if (lmRoll.avg === null) {
        lmMiss.unshift(`Need >= ${SETTINGS.leafMold.minValidDaysInWindow.value}/14 days (have ${lmRoll.validDays}).`);
      } else if (noReading) {
        lmMiss.unshift(today && today.sensorNote ? today.sensorNote : 'No humidity reading tonight.');
      } else if (partialMissing && today.nightMissingNote) {
        lmMiss.unshift(today.nightMissingNote);
      }
      if (lmRoll.avg !== null && lmRoll.validDays < lmRoll.windowDays) {
        lmMiss.unshift(`${lmRoll.validDays} of 14 days read.`);
      }
      if (lmAlert.streakNights > 0 && lmAlert.stoppedAtUnread) {
        lmMiss.unshift(`Five-night count starts after ${lmAlert.stoppedAtUnread}, a night not read.`);
      }
      push('tomato-leaf-mold', ['tomato'], {
        threatIds: ['leaf-mold'], name: 'Leaf mold', level: lmLv.level, tone: lmLv.tone,
        figure: fig(lmVal === null, lmVal, 'damp hours/day', `${lmVal} damp hours a day over two weeks`, { exact: lmRoll.avg, windowDays: 14 }),
        leafMoldAlert: lmAlert,
        sentence: lmSt === 'no-reading' ? 'Not enough readings over two weeks.' : `${lmSt === 'suits' ? 'Two damp weeks over the line' : lmSt === 'partly' ? 'Damp hours building' : 'Below the two-week line'}, ${whereTx[lmAb]}.`,
        answers: ans(['tomato'], lmVal === null ? `${NO_RD} (${lmRoll.validDays}/14 d).` : `${lmVal} damp h/day (High ${lmH}; 5-night streak ${lmAlert.streakNights === null ? 'not read tonight' : lmAlert.streakNights}).`, lmSt, lmAb === 'found-here' ? FOUND_TX : hadLast ? 'House A late Aug 2026.' : lmAb === 'near' ? 'Near.' : 'Not near.', lmAb, ['Resistant variety', 'Old leaves', 'Crowded lower leaves'], '10–12 d round; 5-night alert stands.'),
        lookDate: walkDate, lookFor: { places: ['tomato:low'], notes: ['Lower leaves: yellow top, olive fuzz under'] },
        series: { kind: 'slope', highLine: lmH, mediumLine: lmM, now: lmRoll.avg, back: lmBack, aheadAsIs: lmStep ? lmStep.asIsAhead : null, aheadWithStep: lmStep ? lmStep.afterFigure : null },
        action: act('walk', 'Take out old lower leaves', 'Remove crowded lower leaves; check undersides.'),
        stepEffect: lmStep, missing: lmMiss, trust: 'Fair: fitted to House A 2026.', sources: ['um-lm', 'um-notes', 'dw', 'owner']
      });

      pushNoRule('bacterial-speck-spot', ['tomato'], {
        ids: ['bacterial-speck', 'bacterial-spot'], name: 'Speck and spot', msg: 'On a leaf they look the same. Check a green fruit.',
        wx: 'No rule yet (speck cool/wet; spot 75–86 °F wet).', about: 'Not known; seed, old plants, weeds.',
        def: ['Wet handling', 'Hand-watered plugs', 'Seed lot'], next: `Check green fruit ${walkDate}.`,
        look: { places: ['tomato:truss'], notes: ['Green fruit: flat black specks or raised brown scabs'] },
        series: { kind: 'fruits' }, action: act('walk', 'Check the green fruit', 'Flat black specks or raised brown scabs.'),
        miss: [NO_LINE, 'Lab or green fruit tells them apart.'], src: ['um-speck', 'osu-speck', 'um-bs', 'umn-spot']
      });

      const sept = computeSeptoriaSeries(dayMap, tom.planted, date);
      const sHigh = SETTINGS.septoria.highSevenDayPoints.value;
      const sMed = SETTINGS.septoria.mediumSevenDayPoints.value;
      const sFirst = SETTINGS.septoria.firstSeasonPoints.value;
      const sMinD = SETTINGS.septoria.minDaysInField.value;
      const sShare = SETTINGS.septoria.maxUnreadSeasonShare.value;
      /* The word for the points: p7 and season as counted, gap7 and gapS the most that nights not read could add to them. A line
       * already reached stands; one that a gap could hide the crossing of is "No reading", never Low. A few old gaps don't take the
       * season's count away. Where it is not known if counting has begun, a last week that is surely under Medium is Low either way. */
      const septStOf = (p7, gap7, season, gapS, isNoRd) => {
        if (isNoRd || sept.planted === null) {
          return 'no-reading';
        }
        if (sept.daysInField < sMinD) {
          return 'too-early';
        }
        if (season < sFirst) {
          if (season + gap7 < sFirst && (season + gapS < sFirst || sept.unread.length <= sept.nights * sShare + EPS)) {
            return 'too-early';
          }
          return p7 + gap7 < sMed ? 'no' : 'no-reading';
        }
        if (sHigh !== null && p7 >= sHigh) {
          return 'suits';
        }
        return p7 >= sMed ? 'partly' : p7 + gap7 >= sMed ? 'no-reading' : 'no';
      };
      const sSt = septStOf(sept.sevenDayPoints, sept.weekGap, sept.seasonPoints, sept.seasonGap, noReading);
      const sNoTx = noReading ? NO_RD_TX : sept.planted === null ? 'Planting date needed to count points.' : 'Too many nights not read to count points.';
      const sAb = isFoundHere(finds, ['septoria']) ? 'found-here' : 'here-last-year';
      const sLv = combineLevel(sSt, sAb);
      let sStep = null;
      if (stepSim && sept.planted !== null) {
        const delta = (finite(stepSim.after.septoriaPoints) ? stepSim.after.septoriaPoints : 0) - sept.tonightPoints;
        const a7 = Math.max(0, sept.sevenDayPoints + delta);
        const aS = Math.max(0, sept.seasonPoints + delta);
        const aGap = sept.tonightGap > 0 ? delta : 0;   // a half-read night can still reach the same most
        const aSt = septStOf(a7, sept.weekGap - aGap, aS, sept.seasonGap - aGap, nightNotRead(stepSim.after));
        const aLv = combineLevel(aSt, sAb);
        const bFig = sSt === 'no-reading' ? null : sSt === 'too-early' ? sept.seasonPoints : sept.sevenDayPoints;
        const aFig = aSt === 'no-reading' ? null : aSt === 'too-early' ? aS : a7;
        sStep = { applied: true, moved: aFig !== bFig || aLv.level !== sLv.level, beforeLevel: sLv.level, afterLevel: aLv.level, beforeFigure: bFig, afterFigure: aFig, sentence: aFig === null ? sNoTx : `Dry leaves keep count at ${aFig} pts (${aLv.level}).` };
      }
      const sMiss = ['High line null: Madden 1978 uses >= (CS >= 14 or >= 11); High line held open (#1206).', 'Nights only.', 'No farm dates.'];
      if (sept.planted === null) {
        sMiss.unshift('Planting date needed.');
      }
      if (sept.unread.length) {
        sMiss.unshift(`${sept.unread.length} of ${sept.nights} nights since planting not read in full (${spansText(sept.unread)}): points are at least these.`);
      }
      const sGaps = { nightsNotRead: sept.unreadWeek.length, seasonNightsNotRead: sept.unread.length };
      const s7Label = `${sept.weekGap > 0 ? 'at least ' : ''}${sept.sevenDayPoints} in seven nights`;
      const sExt = { ...sGaps, seasonPoints: sept.seasonPoints, sevenDayPoints: sept.sevenDayPoints, daysInField: sept.daysInField, highLine: sHigh };
      push('tomato-septoria', ['tomato'], {
        threatIds: ['septoria', 'early-blight'], name: 'Septoria', level: sLv.level, tone: sLv.tone,
        figure: sSt === 'no-reading' ? fig(true, null, 'points', NO_RD, { ...sGaps, seasonPoints: sept.seasonPoints, sevenDayPoints: null, highLine: sHigh })
          : sSt === 'too-early' ? fig(false, sept.seasonPoints, 'points for the season', `${sept.seasonPoints} points for the season`, sExt)
          : fig(false, sept.sevenDayPoints, 'points in 7 nights', s7Label, sExt),
        sentence: sSt === 'no-reading' ? sNoTx : sSt === 'too-early' ? `${sept.seasonPoints} pts (${sept.daysInField} d); gate ${sFirst} and 5 wk.` : `${sept.sevenDayPoints} pts in 7 nights (Med ${sMed}; High line null per 1978 paper).`,
        answers: ans(['tomato'], sSt === 'no-reading' ? sNoTx : sSt === 'too-early' ? `${sept.seasonPoints} season pts.` : `${sept.sevenDayPoints} in 7 nights (${sept.seasonPoints} season${sept.firstCountDate ? `; since ${sept.firstCountDate}` : ''}).`, sSt, sAb === 'found-here' ? FOUND_TX : 'Some Septoria; no dates.', sAb, ['Old stakes/clips', 'Same bed', 'Splashing'], `Lowest leaves ${walkDate}.`),
        lookDate: walkDate, lookFor: { places: ['tomato:lowest'], notes: ['Lowest leaves: round gray spots, dark edge, black dots'] },
        series: { kind: 'points', firstSeasonPoints: sFirst, highLine: sHigh, mediumLine: sMed, firstCountDate: sept.firstCountDate, points: sept.weekSeries, afterTonight: sStep ? sStep.afterFigure : null },
        action: act('walk', 'Take off spotted lower leaves', 'Remove spotted lowest leaves and bag them.'),
        stepEffect: sStep, missing: withMiss(sMiss), trust: 'Fair for Table 1 & 35-pt gate; High line held open.',
        sources: ['fast-1978', 'plant-dis-1986', 'ucipm-tomcast', 'rut-tomcast', 'uconn-eb', 'um-sep']
      });
    }

    const hasCuke = standing.has('cucumber');
    const hasPep = standing.has('pepper');
    if (hasCuke) {
      const cdm = today ? today.cucumberDowny : null;
      const cAb = isFoundHere(finds, ['cucumber-downy']) ? 'found-here' : isReportedNear(reports, 'cucumber-downy', date) ? 'near' : 'not-near';
      const ac = stepSim && stepSim.after.cucumberDowny;
      pushNight('cucumber-downy', ['cucumber'], {
        ids: ['cucumber-downy'], name: 'Downy mildew', noData: !cdm, val: cdm ? cdm.effectiveWetHours : null,
        suits: Boolean(cdm && cdm.level === 'bad'), partly: Boolean(cdm && cdm.level === 'watch'),
        aboutState: cAb, about: cAb === 'found-here' ? FOUND_TX : cAb === 'near' ? 'Reported near.' : 'None near (MA 2026: Sep 16).',
        hasAfter: Boolean(ac), aVal: ac ? ac.effectiveWetHours : null, aSuits: Boolean(ac && ac.level === 'bad'), aPartly: Boolean(ac && ac.level === 'watch'),
        extra: cdm ? { wetHours: cdm.wetHours, neededHours: cdm.neededHours, countedHours: cdm.countedHours, countedFromF: cdm.countedFromF, meanWetTempF: cdm.meanWetTempF } : {}, noRdExtra: { neededHours: null, meanWetTempF: null },
        msg: st => `${st === 'suits' ? 'Night suits it' : st === 'partly' ? 'Borderline wet night' : 'Too short tonight'}, ${whereTx[cAb]}.`,
        wx: cdm ? (cdm.neededHours === null ? `${cdm.effectiveWetHours} wet h.` : `${cdm.countedHours} wet h ${cdm.countedFromF === null ? `at ${cdm.meanWetTempF} °F` : `from ${cdm.countedFromF} °F up`} (needs ${cdm.neededHours} h).`) : NO_RD_TX,
        def: ['Resistant variety'], next: 'Shows 4–7 d; watch Cuke Tunnel.',
        lookDate: addIsoDays(date, 4), look: { places: ['cucumber:low'], notes: ['Angular yellow patches, gray fuzz under'] },
        sKind: 'season', field: 'effectiveWetHours', action: cAb === 'not-near' ? WAIT_NEAR : DEHUM_PANEL,
        miss: ['Live report feed.', 'No Cuke Tunnel RH sensor.'], trust: 'With report: good.', src: ['um-cdm', 'um-notes', 'ont-cdm', 'dw']
      });
    }

    if (hasCuke || hasPep) {
      const cp = [hasCuke ? 'cucumber' : null, hasPep ? 'pepper' : null].filter(Boolean);
      const pmIds = [hasCuke ? 'cucumber-powdery' : null, hasPep ? 'pepper-powdery' : null].filter(Boolean);
      const gmIds = [hasCuke ? 'cucumber-gray-mold' : null, hasPep ? 'pepper-gray-mold' : null].filter(Boolean);
      pushWeekly(cp.length === 2 ? 'powdery-mildew' : pmIds[0], cp, {
        ids: pmIds, msg: 'Doesn’t need wet leaves. Look on Monday.', stepMsg: 'Dehumidify isn’t for powdery mildew.',
        wx: 'No weather line.', about: 'Cucumbers early July, peppers late June.',
        def: ['Crowding', 'Shade', 'High N', 'Resistant variety'], next: `Look ${walkDate}.${hasCuke ? ' 3–7 d.' : ''}`,
        look: { places: [hasCuke ? 'cucumber:low' : null, hasPep ? 'pepper:low' : null].filter(Boolean), notes: [hasCuke ? 'Cucumbers: white patches both sides' : null, hasPep ? 'Peppers: brown powder under' : null].filter(Boolean) },
        fast: hasCuke ? 3 : 7, at: 'Look at the older leaves', ad: 'Check older leaves for white patches or powder under.',
        miss: ['No weather line; resistance.'], src: [hasCuke ? 'um-cpm' : null, hasPep ? 'omafra-ppm' : null, 'dw'].filter(Boolean)
      });

      const cpWet = noReading ? null : today.effectiveWetHours;
      const aW = stepSim ? stepSim.after.effectiveWetHours : null;
      const cpStep = stepSim ? { applied: true, moved: aW !== cpWet, beforeLevel: 'No rule yet', afterLevel: 'No rule yet', beforeFigure: cpWet, afterFigure: aW, sentence: aW === null ? NO_RD_TX : `Drops to ${aW} wet h, still no line.` } : null;
      pushNoRule(cp.length === 2 ? 'gray-mold' : gmIds[0], cp, {
        ids: gmIds, name: 'Gray mold', aboutState: 'always',
        fig: fig(cpWet === null, cpWet, 'wet hours', `${cpWet} wet hours counted`),
        msg: stepSim ? 'Fewer wet hours, still no line.' : cpWet === null ? NO_RD_TX : 'Wet hours counted; no line.',
        wx: cpWet === null ? NO_RD_TX : `${cpWet} wet h tonight; no line (<85% RH advice).`,
        about: 'Always.', def: ['Old flowers', 'Wounded stems'], next: `Look at cuts ${walkDate}.`,
        look: { places: [hasCuke ? 'cucumber:bloom' : null, hasCuke ? 'cucumber:cut' : null, hasPep ? 'pepper:cut' : null].filter(Boolean), notes: [hasCuke ? 'Cucumbers: fruit tips & cuts' : null, hasPep ? 'Peppers: cut stems' : null].filter(Boolean) },
        series: { kind: 'nightbars', highLine: null, mediumLine: null, nights: recentNights('effectiveWetHours'), afterTonight: cpStep ? cpStep.afterFigure : null },
        action: DEHUM_PANEL, stepEffect: cpStep, miss: withMiss([NO_LINE]),
        src: [hasCuke ? 'yunis' : null, hasPep ? 'ab-pep' : null, 'um-bot'].filter(Boolean)
      });

      if (hasPep) {
        const wb = SETTINGS.bacterialSpot.warmthRangeF.value;
        const minT = today ? today.dayMinTempF : null;
        const maxT = today ? today.dayMaxTempF : null;
        pushNoRule('bacterial-spot', ['pepper'], {
          ids: ['bacterial-spot'], name: 'Bacterial spot',
          fig: minT !== null && maxT !== null ? { value: maxT, minTempF: minT, maxTempF: maxT, warmthRangeF: wb, unit: '°F', label: `${minT}–${maxT} °F` } : { value: null, warmthRangeF: wb, unit: '°F', label: 'No rule yet' },
          msg: maxT !== null && maxT < wb[0] ? 'Cooler than it likes; no rule says safe.' : 'No hours published.',
          wx: `No rule yet; likes ${wb[0]}–${wb[1]} °F wet.`, about: 'Not known; seed, volunteers, old crop.',
          def: ['Wet handling', 'Hand-watered plugs', 'Seed lot'], next: `Check green peppers ${walkDate}.`,
          look: { places: ['pepper:fruit'], notes: ['Green fruit: raised brown scabs'] },
          series: { kind: 'warmth', warmthRangeF: wb, dayMinTempF: minT, dayMaxTempF: maxT, nightMinTempF: today ? today.nightMinTempF : null, nightMaxTempF: today ? today.nightMaxTempF : null },
          action: act('walk', 'Check the green peppers', 'Raised brown scabs; keep off wet plants.'),
          stepEffect: stepSim ? stepNoMove('No rule yet', 'No rule yet for bacterial spot.', maxT) : null,
          miss: [NO_LINE], src: ['um-bs', 'umn-spot']
        });
      }
    }

    if (standing.has('basil')) {
      const bdm = today ? today.basilDowny : null;
      const bAb = isFoundHere(finds, ['basil-downy']) ? 'found-here' : isReportedNear(reports, 'basil-downy', date) ? 'near' : 'not-near';
      const ab = stepSim && stepSim.after.basilDowny;
      pushNight('basil-downy', ['basil'], {
        ids: ['basil-downy'], name: 'Downy mildew', noData: !bdm, val: bdm ? bdm.maxContinuousWetHours : null,
        unit: 'continuous wet hours', figLabel: `${bdm ? bdm.maxContinuousWetHours : 0} continuous wet h`,
        suits: Boolean(bdm && bdm.level === 'bad'), partly: Boolean(bdm && bdm.level === 'watch'),
        aboutState: bAb, about: bAb === 'found-here' ? FOUND_TX : bAb === 'near' ? 'Near.' : 'None near.',
        hasAfter: Boolean(ab), aVal: ab ? ab.maxContinuousWetHours : null, aSuits: Boolean(ab && ab.level === 'bad'), aPartly: Boolean(ab && ab.level === 'watch'),
        extra: bdm ? { darkSporulationHours: bdm.darkSporulationHours } : {},
        msg: st => `${st === 'suits' ? 'Night suits it' : st === 'partly' ? 'Borderline night' : 'Below the line tonight'}, ${whereTx[bAb]}.`,
        wx: bdm ? `${bdm.maxContinuousWetHours} cont wet h; ${bdm.darkSporulationHours} dark h >= 95% RH.` : NO_RD_TX,
        def: ['Resistant variety'], next: `Shows 5–10 d (${addIsoDays(date, 5)}–${addIsoDays(date, 10)}).`,
        lookDate: addIsoDays(date, 5), look: { places: ['basil:low'], notes: ['Yellow between veins, gray dust under'] },
        sExtra: { highLine: 4, mediumLine: null }, field: 'maxContinuousWetHours',
        action: bAb === 'not-near' ? WAIT_NEAR : act('walk', 'Check basil leaf undersides', 'Yellow between veins, gray spores under.'),
        miss: ['No tower sensor; UMass 85% vs 95% RH.'], trust: 'With report: good.', src: ['um-bdm', 'um-notes', 'dw']
      });
    }

    if (standing.has('lettuce')) {
      const ldm = today ? today.lettuceDowny : null;
      const lAb = isFoundHere(finds, ['lettuce-downy']) ? 'found-here' : isReportedNear(reports, 'lettuce-downy', date) ? 'near' : lastYear['lettuce-downy'] === true ? 'here-last-year' : 'not-known';
      const al = stepSim && stepSim.after.lettuceDowny;
      pushNight('lettuce-downy', ['lettuce'], {
        ids: ['lettuce-downy'], name: 'Downy mildew', noData: !ldm, val: ldm ? ldm.wetHours : null,
        suits: Boolean(ldm && ldm.level === 'bad'), partly: Boolean(ldm && ldm.level === 'watch'),
        aboutState: lAb, about: lAb === 'not-known' ? 'Overwintering unsettled.' : lAb === 'found-here' ? FOUND_TX : 'Near or last year.',
        hasAfter: Boolean(al), aVal: al ? al.wetHours : null, aSuits: Boolean(al && al.level === 'bad'), aPartly: Boolean(al && al.level === 'watch'),
        extra: ldm ? { effectiveWetHours: ldm.effectiveWetHours } : {},
        msg: () => lAb === 'not-known' ? 'Overwintering not settled.' : `${ldm.wetHours} wet h at 41–75 °F.`,
        wx: ldm ? `${ldm.wetHours} wet h (${ldm.effectiveWetHours} eff) at 41–75 °F.` : NO_RD_TX,
        def: ['Race-matched resistant variety'], next: `Scout 5–7 d (${addIsoDays(date, 5)}–${addIsoDays(date, 7)}).`,
        lookDate: addIsoDays(date, 5), look: { places: ['lettuce:low'], notes: ['Pale angular patches, white fuzz under'] },
        sExtra: { highLine: 3, mediumLine: 2 }, field: 'wetHours',
        action: act('walk', 'Check older lettuce leaves', 'Pale angular patches, white fuzz under.'),
        miss: ['No tower RH sensor.'], trust: 'Low without tower reading.', src: ['um-ldm', 'dw']
      });
    }

    if (standing.has('flower')) {
      const flH = SETTINGS.flowerGrayMold.highWetHours.value;
      const flW = today ? today.flowerGrayMoldWetHours : null;
      const flAb = isFoundHere(finds, ['flower-gray-mold']) ? 'found-here' : 'always';
      const flA = stepSim ? stepSim.after.flowerGrayMoldWetHours : null;
      pushNight('flower-gray-mold', ['flower'], {
        ids: ['flower-gray-mold'], name: 'Gray mold', val: flW, suits: flW >= flH - EPS, partly: false,
        aboutState: flAb, about: 'Always.', aVal: flA, aSuits: Boolean(stepSim && flA >= flH - EPS), aPartly: false,
        msg: st => st === 'suits' ? 'Blooms wet long enough for gray mold.' : 'Below 8 h cool wet-bloom line.',
        wx: `${flW} wet h at 55–65 °F (High ${flH} h).`, def: ['Old blooms', 'Crowding'], next: `Open blooms ${walkDate}.`,
        lookDate: walkDate, look: { places: ['flower:bloom'], notes: ['Tan petal flecks; lily spots'] },
        sExtra: { highLine: flH, mediumLine: null }, field: 'flowerGrayMoldWetHours',
        action: act('walk', 'Check open blooms', 'Remove spent blooms; check tan flecks.'),
        miss: ['No crate sensor.'], trust: 'Low without crate reading.', src: ['um-botcf']
      });
      pushWeekly('flower-powdery', ['flower'], {
        ids: ['flower-powdery'], msg: 'Powdery mildew is a weekly look.', stepMsg: 'Powdery mildew is a weekly look.',
        wx: 'No weather line.', about: 'Old plants.', def: ['Crowding', 'Shade'], next: `Look ${walkDate} (3–7 d).`,
        look: { places: ['flower:low'], notes: ['White patches on lower leaves'] }, fast: 3, at: 'Look at lower leaves', ad: 'White patches on lower leaves.', miss: [], src: ['um-pmo']
      });
      pushNoRule('flower-rust-downy', ['flower'], {
        ids: ['flower-rust-downy'], name: 'Rust and downy mildew', msg: 'No published hours line.',
        wx: 'No rule yet (wet leaves, RH > 85%).', about: 'Not known.', def: [], next: `Under leaves ${walkDate}.`,
        look: { places: ['flower:low'], notes: ['Rusty bumps or pale patches with fuzz under'] },
        action: act('walk', 'Look under flower leaves', 'Rusty bumps or pale patches under.'),
        miss: [NO_LINE], src: ['um-dmo']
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
    isDayFinished, createDayCache, loadHistory, simulateNightStep, sortThreatsBySeverity, threatsFor, leafMoldFiveNightAlert
  };

  if (node) {
    module.exports = api;
  } else {
    root.LRFDiseaseRisk = api;
  }
})(typeof window === 'object' ? window : globalThis);
