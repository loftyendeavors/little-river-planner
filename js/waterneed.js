/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner: weekly bed water need against water received (#629 open ground, #638 under cover).
 * Pure rules only: no screen, no saved data, no network, nothing sent to a clock.
 *
 * Open ground uses FAO Irrigation and Drainage Paper 56 via js/farmcore.js (etoOutdoor and kcOn, never a second copy).
 * Under cover (greenhouses and tunnels) uses the published Almería Radiation Method (Bonachela et al. 2006;
 * Fernández et al. 2010; FAO Paper 217) from daily light — measured inside the house first, else outside light times
 * the cover's share, else no answer — paired with FAO-56 Kc and a vertically trained vine mid-season Kc of 1.20
 * (FAO-56 Ch. 6, Table 12, Footnote 2 for 1.5–2 m trellised vines; per-crop overrides read from js/cropguide.js if set).
 * This covered-bed rule stands over farmcore.etcDay for houses and tunnels.
 * Grow bags and crates are not soil beds and return "not worked out for bags yet".
 *
 * Got uses the bed ledger rules in js/waterfeed.js (groups, water, runBeds, ledger, bedBasis, inchesOver).
 * Both need and got are spread over the ledger's ground area (W.bedBasis: centre-to-centre bed + path outdoors when
 * pathFt is set, else bed length x bed width; floor share under cover) so inches and gallons compare on the same
 * ground. Outdoors, rain is shown apart from irrigation and its counted share must be explicit; under cover, the roof
 * keeps rain off the beds. A typed weekly target in inches always wins over the worked-out figure for any soil bed. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const W = node ? require('./waterfeed.js') : root.LRFWaterFeed;
  const Q = node ? require('./equipment.js') : root.LRFEquipment;
  const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
  const G = node ? require('./cropguide.js') : root.LRFCropGuide;
  const C = node ? require('./climate.js') : root.LRFClimate;
  const F = node ? require('./farmcore.js') : root.LRFCore;
  if (!E || !W || !Q || !A || !G || !C || !F) {
    throw Error('waterneed needs js/engine.js, waterfeed.js, equipment.js, advicelog.js, cropguide.js, climate.js and farmcore.js loaded first.');
  }

  /** Within ±15% of weekly need counts as on track. One named number, easy to change. */
  const ON_TRACK_BAND = 0.15;
  /** More than two missing weather or light days in a week gives no verdict. */
  const MAX_MISSING_WEATHER_DAYS = 2;
  const BAGS_REASON = 'not worked out for bags yet';
  const NOT_KNOWN = 'not known';
  const COVERED_ENVS = ['heated', 'tunnel'];
  const COVERED_GARDENS = ['greenhouse', 'tunnel'];
  const RAW_WEATHER_KEYS = [
    'tmaxF', 'tminF', 'rhMax', 'rhMin', 'dewPointF', 'eaKpa',
    'windMph', 'windHeightFt', 'solarWm2', 'solarMj', 'lightMol', 'sunHours'
  ];
  /** Unit conversions matching js/farmcore.js and js/climate.js. */
  const MM_PER_IN = 25.4;
  const MOL_PER_MJ = 2.06;
  const WM2_TO_MJ = 0.0864;
  /** Latent heat factor 1 / 2.45 (mm/day per MJ/m²/day, FAO-56 Eq. 6). */
  const MJ_TO_MM = 0.408;
  /** Almería Radiation Method seasonal slope parameters (Bonachela et al. 2006; Fernández et al. 2010). */
  const ALMERIA_PEAK_DAY = 220;
  const ALMERIA_RISE_INT = 0.288;
  const ALMERIA_RISE_SLOPE = 0.0019;
  const ALMERIA_FALL_INT = 1.339;
  const ALMERIA_FALL_SLOPE = 0.00288;
  /** Physical bounds matching js/farmcore.js solar radiation checks. */
  const MAX_SOLAR_MJ = 60;
  const MAX_SOLAR_WM2 = 1500;
  const MAX_LIGHT_MOL = 125;
  const LAT_LIMIT_DEG = 66;
  /** Mid-season Kc for greenhouse vines trained vertically to 1.5–2 m (FAO-56 Ch. 6, Table 12, Footnote 2). */
  const TRELLISED_VINE_KC_MID = 1.20;
  const LIGHT_SOURCE_INSIDE = 'inside';
  const LIGHT_SOURCE_OUTSIDE_COVER = 'outside-times-cover';
  const EPS = 1e-9;

  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const round = (v, p = 1) => {
    const n = Number(v.toFixed(p));
    return Object.is(n, -0) ? 0 : n;
  };
  const addDays = (iso, n) => E.d2s(E.addDays(E.s2d(iso), n));
  const hasOwnVal = (obj, key) => obj != null && obj[key] !== undefined && obj[key] !== null;
  const isValidCalendarDate = raw => typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) && E.validDate(E.s2d(raw));

  /** US gallons for a depth in inches over an area in square feet, reusing waterfeed.inchesOver. */
  function gallonsFor(inches, sqft) {
    if (!finite(inches) || !finite(sqft) || sqft <= 0) {
      return null;
    }
    const inPerGal = W.inchesOver(1, sqft);
    return inPerGal > 0 ? inches / inPerGal : null;
  }

  /** Monday-to-Sunday bounds for a YYYY-MM-DD calendar day or a YYYY-Www ISO week. */
  function weekBounds(weekOrDate) {
    const text = String(weekOrDate || '').trim();
    const isoMatch = /^(\d{4})-W(\d{2})$/.exec(text);
    let week;
    let from;
    if (isoMatch) {
      const year = Number(isoMatch[1]);
      const weekNum = Number(isoMatch[2]);
      const jan4 = E.s2d(`${String(year).padStart(4, '0')}-01-04`);
      if (!E.validDate(jan4) || weekNum < 1 || weekNum > 53) {
        throw Error('Enter a valid ISO week or date.');
      }
      const mon1 = E.addDays(jan4, -((jan4.getDay() + 6) % 7));
      from = E.d2s(E.addDays(mon1, (weekNum - 1) * 7));
      if (!from || A.weekOf(from) !== text) {
        throw Error('Enter a valid ISO week or date.');
      }
      week = text;
    } else {
      week = A.weekOf(text);
      const d = E.s2d(text);
      from = E.d2s(E.addDays(d, -((d.getDay() + 6) % 7)));
    }
    const days = [];
    for (let i = 0; i < 7; i++) {
      days.push(addDays(from, i));
    }
    return { week, from, to: days[6], days };
  }

  /** Judge water received (inches) against weekly need (inches) within ±band. */
  function judgeWater(gotIn, needIn, band = ON_TRACK_BAND) {
    if (!finite(band) || band < 0 || band >= 1) {
      throw Error('On-track band must be a number from 0 up to 1.');
    }
    if (!finite(gotIn) || !finite(needIn) || gotIn < 0 || needIn < 0) {
      return null;
    }
    if (needIn === 0) {
      return gotIn <= EPS ? 'on-track' : 'over';
    }
    const lo = needIn * (1 - band);
    const hi = needIn * (1 + band);
    if (gotIn < lo - EPS) {
      return 'short';
    }
    if (gotIn > hi + EPS) {
      return 'over';
    }
    return 'on-track';
  }

  function validateOpts(opts) {
    const band = opts.band !== undefined ? opts.band : ON_TRACK_BAND;
    if (!finite(band) || band < 0 || band >= 1) {
      throw Error('On-track band must be a number from 0 up to 1.');
    }
    let targetIn = null;
    if (hasOwnVal(opts, 'targetIn')) {
      if (!finite(opts.targetIn) || opts.targetIn < 0) {
        throw Error('Typed weekly target (inches) must be a non-negative finite number.');
      }
      targetIn = opts.targetIn;
    }
    let rainIn = null;
    if (hasOwnVal(opts, 'rainIn')) {
      if (!finite(opts.rainIn) || opts.rainIn < 0) {
        throw Error('Rain (inches) must be a non-negative finite number.');
      }
      rainIn = opts.rainIn;
    }
    let rainShare = null;
    if (hasOwnVal(opts, 'rainShare')) {
      if (!finite(opts.rainShare) || opts.rainShare < 0 || opts.rainShare > 1) {
        throw Error('Rain share must be a number from 0 to 1.');
      }
      rainShare = opts.rainShare;
    }
    let coverShare = null;
    const hasCoverShare = hasOwnVal(opts, 'coverShare');
    const hasTransmission = hasOwnVal(opts, 'transmission');
    if (hasCoverShare) {
      if (!finite(opts.coverShare) || opts.coverShare <= 0 || opts.coverShare > 1) {
        throw Error('Cover light share must be a number greater than 0 and up to 1.');
      }
      coverShare = opts.coverShare;
    }
    if (hasTransmission) {
      if (!finite(opts.transmission) || opts.transmission <= 0 || opts.transmission > 1) {
        throw Error('Cover light share must be a number greater than 0 and up to 1.');
      }
      if (hasCoverShare && Math.abs(opts.coverShare - opts.transmission) > EPS) {
        throw Error('Pass either coverShare or transmission, not two different values.');
      }
      coverShare = opts.transmission;
    }
    let media = null;
    if (hasOwnVal(opts, 'media')) {
      const cleanMedia = typeof opts.media === 'string' ? opts.media.trim().toLowerCase() : '';
      if (!F.BED_MEDIA.includes(cleanMedia)) {
        throw Error('Growing medium must be soil, bag, or container.');
      }
      media = cleanMedia;
    }
    let trellised = null;
    if (hasOwnVal(opts, 'trellised')) {
      if (typeof opts.trellised !== 'boolean') {
        throw Error('Trellised flag must be true or false.');
      }
      trellised = opts.trellised;
    }
    return { band, targetIn, rainIn, rainShare, coverShare, media, trellised };
  }

  function isCoveredBed(eng, bed, garden) {
    if (bed && COVERED_ENVS.includes(eng.envOf(bed))) {
      return true;
    }
    if (garden && COVERED_GARDENS.includes(garden.type)) {
      return true;
    }
    return false;
  }

  /** True for crates/pots (CT) and grow bags or containers (via bed.media, legacy use note, house link, or opts.media). */
  function isBagOrCrate(eng, bed, link, mediaOpt) {
    if (!bed) {
      return false;
    }
    if (typeof eng.isCt === 'function' && eng.isCt(bed)) {
      return true;
    }
    if (mediaOpt !== null) {
      return mediaOpt !== 'soil';
    }
    return F.methodOf(bed, link) !== 'soil';
  }

  /** Resolve cover light transmission share (never silently guessed): explicit opt, then climate.lightFactor(pairs), then garden field. */
  function resolveCoverShare(explicitShare, lightPairs, garden) {
    if (explicitShare !== null) {
      return { share: explicitShare, source: 'given', note: null };
    }
    let pairNote = null;
    if (Array.isArray(lightPairs) && lightPairs.length > 0) {
      const measured = C.lightFactor(lightPairs);
      if (finite(measured) && measured > 0 && measured <= 1) {
        return { share: measured, source: 'measured-pairs', note: null };
      }
      pairNote = 'fewer than 3 paired light days';
    }
    if (garden && typeof garden === 'object') {
      const gardenFields = ['coverShare', 'transmission', 'lightFactor'];
      for (const field of gardenFields) {
        if (hasOwnVal(garden, field) && finite(garden[field]) && garden[field] > 0 && garden[field] <= 1) {
          return { share: garden[field], source: 'garden', note: null };
        }
      }
    }
    return { share: null, source: null, note: pairNote };
  }

  /** Seasonal slope a(J) of the Almería Radiation Method (Bonachela et al. 2006; Fernández et al. 2010). */
  function almeriaSlope(date, lat) {
    const dObj = E.s2d(date);
    const rawJ = E.dayDiff(dObj, new Date(dObj.getFullYear(), 0, 1)) + 1;
    const J = finite(lat) && lat < 0 ? (((rawJ - 1 + 182) % 365) + 1) : rawJ;
    const a = J <= ALMERIA_PEAK_DAY
      ? (ALMERIA_RISE_INT + ALMERIA_RISE_SLOPE * J)
      : (ALMERIA_FALL_INT - ALMERIA_FALL_SLOPE * J);
    return { J, rawJ, a };
  }

  /** Read and physically validate a solar radiation / PAR light reading in MJ/m²/day. */
  function readLightMj(entry, specs, raMj) {
    if (!entry || typeof entry !== 'object') {
      return { present: false, ok: false, rsMj: null, field: null, reason: null };
    }
    let chosen = null;
    for (const [field, kind] of specs) {
      if (!hasOwnVal(entry, field)) {
        continue;
      }
      const v = entry[field];
      if (!finite(v)) {
        return { present: true, ok: false, rsMj: null, field, reason: `${field} must be a finite number` };
      }
      let rsMj = null;
      if (kind === 'mj') {
        if (v < 0 || v > MAX_SOLAR_MJ) {
          return { present: true, ok: false, rsMj: null, field, reason: `${field} ${v} is outside 0 to ${MAX_SOLAR_MJ}` };
        }
        rsMj = v;
      } else if (kind === 'wm2') {
        if (v < 0 || v > MAX_SOLAR_WM2) {
          return { present: true, ok: false, rsMj: null, field, reason: `${field} ${v} is outside 0 to ${MAX_SOLAR_WM2}` };
        }
        rsMj = v * WM2_TO_MJ;
      } else {
        if (v < 0 || v > MAX_LIGHT_MOL) {
          return { present: true, ok: false, rsMj: null, field, reason: `${field} ${v} is outside 0 to ${MAX_LIGHT_MOL}` };
        }
        rsMj = v / MOL_PER_MJ;
      }
      if (finite(raMj) && rsMj > raMj) {
        return { present: true, ok: false, rsMj: null, field, reason: `${field} exceeds extraterrestrial radiation for this date and latitude` };
      }
      if (!chosen) {
        chosen = { present: true, ok: true, rsMj, field, reason: null };
      }
    }
    if (chosen) {
      return chosen;
    }
    return { present: false, ok: false, rsMj: null, field: null, reason: null };
  }

  const INDOOR_LIGHT_SPECS = [
    ['indoorSolarMj', 'mj'],
    ['indoorSolarWm2', 'wm2'],
    ['indoorLightMol', 'mol']
  ];
  const BARE_LIGHT_SPECS = [
    ['solarMj', 'mj'],
    ['solarWm2', 'wm2'],
    ['lightMol', 'mol'],
    ['light', 'mol']
  ];
  const OUTDOOR_LIGHT_SPECS = [
    ['outdoorSolarMj', 'mj'],
    ['outdoorSolarWm2', 'wm2'],
    ['outdoorLightMol', 'mol'],
    ...BARE_LIGHT_SPECS
  ];

  /**
   * Daily greenhouse/tunnel reference evapotranspiration (ETo) via the Almería Radiation Method
   * (Bonachela et al. 2006; Fernández et al. 2010; FAO Paper 217): ETo_GH = a(J) * 0.408 * Rs_in.
   * Priority: measured inside light first; else outside light * coverShare; else missing.
   */
  function etoCovered(input) {
    const empty = (status, missing, reason) => ({
      ok: false,
      status,
      method: null,
      etoMm: null,
      etoIn: null,
      etoMmRaw: null,
      etoInRaw: null,
      rsInMj: null,
      rsInMjRaw: null,
      lightSource: null,
      coverShare: null,
      missing,
      reason,
      steps: null
    });
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return empty('invalid', [], 'covered light readings must be an object');
    }
    if (!hasOwnVal(input, 'date')) {
      return empty('missing', ['date'], 'missing date');
    }
    if (!isValidCalendarDate(input.date)) {
      return empty('invalid', [], 'date must be a real YYYY-MM-DD calendar day');
    }
    let lat = null;
    if (hasOwnVal(input, 'lat')) {
      if (!finite(input.lat) || Math.abs(input.lat) > LAT_LIMIT_DEG) {
        return empty('invalid', [], `latitude must be between -${LAT_LIMIT_DEG} and ${LAT_LIMIT_DEG}`);
      }
      lat = input.lat;
    }
    let coverShare = null;
    const hasShare = hasOwnVal(input, 'coverShare');
    const hasTrans = hasOwnVal(input, 'transmission');
    if (hasShare) {
      if (!finite(input.coverShare) || input.coverShare <= 0 || input.coverShare > 1) {
        return empty('invalid', [], 'cover light share must be greater than 0 and up to 1');
      }
      coverShare = input.coverShare;
    }
    if (hasTrans) {
      if (!finite(input.transmission) || input.transmission <= 0 || input.transmission > 1) {
        return empty('invalid', [], 'cover light share must be greater than 0 and up to 1');
      }
      if (hasShare && Math.abs(input.coverShare - input.transmission) > EPS) {
        return empty('invalid', [], 'coverShare and transmission disagree');
      }
      coverShare = input.transmission;
    }
    const solar = lat !== null ? F.solarGeometry(lat, input.date) : null;
    const raMj = solar ? solar.ra : null;

    const indoor = readLightMj(input, INDOOR_LIGHT_SPECS, raMj);
    let rsInMj = null;
    let lightSource = null;
    let usedCoverShare = null;
    if (indoor.present) {
      if (!indoor.ok) {
        return empty('invalid', [], indoor.reason);
      }
      rsInMj = indoor.rsMj;
      lightSource = LIGHT_SOURCE_INSIDE;
    } else {
      const outdoor = readLightMj(input, OUTDOOR_LIGHT_SPECS, raMj);
      if (outdoor.present) {
        if (!outdoor.ok) {
          return empty('invalid', [], outdoor.reason);
        }
        if (coverShare === null) {
          return empty('missing', ['coverShare'], 'cover light share not set');
        }
        rsInMj = outdoor.rsMj * coverShare;
        lightSource = LIGHT_SOURCE_OUTSIDE_COVER;
        usedCoverShare = coverShare;
      } else {
        return empty('missing', ['light'], 'no light reading');
      }
    }

    const { J, a } = almeriaSlope(input.date, lat);
    const rsInMm = MJ_TO_MM * rsInMj;
    const etoMmRaw = a * rsInMm;
    const etoInRaw = etoMmRaw / MM_PER_IN;
    return {
      ok: true,
      status: 'ok',
      method: 'almeria-radiation',
      etoMm: round(etoMmRaw, 2),
      etoIn: round(etoInRaw, 3),
      etoMmRaw,
      etoInRaw,
      rsInMj: round(rsInMj, 2),
      rsInMjRaw: rsInMj,
      lightSource,
      coverShare: usedCoverShare,
      missing: [],
      reason: null,
      steps: {
        J,
        a: round(a, 4),
        rsInMj: round(rsInMj, 3),
        rsInMm: round(rsInMm, 3)
      }
    };
  }

  /** Match a standing occupant to farmcore.KC (including kcOnly crops such as lettuce). */
  function kcKeyOf(eng, occ) {
    if (occ.crop && F.KC[occ.crop]) {
      return occ.crop;
    }
    const c = eng.crop(occ.cropId) || {};
    const raw = `${c.kind || ''} ${c.name || ''} ${c.id || ''} ${occ.cropId || ''}`.toLowerCase();
    return Object.keys(F.KC).find(k => raw.includes(k)) || null;
  }

  /** Mid-season Kc for a vertically trained greenhouse vine: per-crop trellisedMid from cropguide.js if set, else TRELLISED_VINE_KC_MID (1.20). */
  function trellisedKcMidFor(kcKey) {
    const entry = kcKey && G && G.crops && G.crops[kcKey];
    if (!entry) {
      return null;
    }
    const guideMid = entry.water && entry.water.kc && entry.water.kc.value && entry.water.kc.value.trellisedMid;
    return finite(guideMid) ? guideMid : TRELLISED_VINE_KC_MID;
  }

  /** Whether a covered crop is vertically trellised (applies to greenhouse vine crops in cropguide.js). */
  function isTrellisedUnderCover(eng, bed, plantingId, kcKey, covered, trellisedOpt) {
    if (!covered || !kcKey || !finite(trellisedKcMidFor(kcKey))) {
      return false;
    }
    if (trellisedOpt !== null) {
      return trellisedOpt;
    }
    const p = typeof eng.planting === 'function' ? eng.planting(plantingId) : null;
    const pType = p && p.lrfTrellis && typeof p.lrfTrellis.type === 'string' ? p.lrfTrellis.type.trim().toLowerCase() : '';
    if (pType === 'none') {
      return false;
    }
    if (pType === 'vertical') {
      return true;
    }
    const bType = bed && bed.lrfTrellis && typeof bed.lrfTrellis.type === 'string' ? bed.lrfTrellis.type.trim().toLowerCase() : '';
    if (bType === 'none') {
      return false;
    }
    return true;
  }

  /** Daily Kc reusing farmcore.kcOn directly when unmodified, and substituting trellisedKcMidFor for trellised vines under cover. */
  function kcForDay(kcKey, planted, out, date, trellised) {
    if (!kcKey || !planted) {
      return null;
    }
    const base = F.KC[kcKey];
    if (!base) {
      return null;
    }
    const trellisedMid = trellised ? trellisedKcMidFor(kcKey) : null;
    const mid = finite(trellisedMid) ? trellisedMid : base.mid;
    if (mid === base.mid) {
      return F.kcOn(kcKey, planted, out, date);
    }
    const total = base.stages.reduce((sum, n) => sum + n, 0);
    const hasOut = typeof out === 'string' && out.length > 0;
    const length = hasOut ? Math.max(E.dayDiff(E.s2d(out), E.s2d(planted)), 1) : total;
    const elapsed = E.dayDiff(E.s2d(date), E.s2d(planted));
    const f = Math.min(1, Math.max(0, elapsed / length));
    const [a, b, c] = base.stages.map(x => x / total);
    if (f <= a) {
      return base.ini;
    }
    if (f <= a + b) {
      return round(base.ini + (mid - base.ini) * (f - a) / b, 3);
    }
    if (f <= a + b + c) {
      return mid;
    }
    return round(mid + (base.end - mid) * (f - a - b - c) / (1 - a - b - c), 3);
  }

  function indexWeather(weather) {
    const byDate = new Map();
    if (Array.isArray(weather)) {
      for (const item of weather) {
        if (item && typeof item === 'object' && typeof item.date === 'string') {
          byDate.set(item.date.slice(0, 10), item);
        }
      }
    } else if (weather && typeof weather === 'object') {
      for (const [k, item] of Object.entries(weather)) {
        if (item && typeof item === 'object') {
          const d = typeof item.date === 'string' ? item.date.slice(0, 10) : k.slice(0, 10);
          byDate.set(d, item);
        }
      }
    }
    return byDate;
  }

  /** Evaluate each of the 7 days of the week through farmcore.etoOutdoor (or validate a given daily ETo). */
  function evaluateWeatherWeek(days, weather, location) {
    const byDate = indexWeather(weather);
    const dayRows = [];
    for (const d of days) {
      const entry = byDate.get(d);
      if (!entry) {
        dayRows.push({
          date: d,
          ok: false,
          status: 'missing',
          etoIn: null,
          etoMm: null,
          method: null,
          missing: ['weather'],
          reason: 'no weather reading',
          rainIn: null
        });
        continue;
      }
      let dailyRain = null;
      if (hasOwnVal(entry, 'rainIn')) {
        if (!finite(entry.rainIn) || entry.rainIn < 0) {
          throw Error(`Rain on ${d} must be a non-negative finite number.`);
        }
        dailyRain = entry.rainIn;
      }
      const hasRaw = RAW_WEATHER_KEYS.some(k => hasOwnVal(entry, k));
      if (hasRaw) {
        const merged = { ...(location || {}), ...entry, date: d };
        const res = F.etoOutdoor(merged);
        if (res.ok) {
          dayRows.push({
            date: d,
            ok: true,
            status: 'ok',
            etoIn: res.etoIn,
            etoMm: res.etoMm,
            method: res.method,
            missing: res.missing || [],
            reason: null,
            rainIn: dailyRain
          });
        } else {
          dayRows.push({
            date: d,
            ok: false,
            status: res.status || 'missing',
            etoIn: null,
            etoMm: null,
            method: null,
            missing: res.missing || [],
            reason: res.reason || 'weather reading unusable',
            rainIn: dailyRain
          });
        }
        continue;
      }
      const hasGiven = hasOwnVal(entry, 'etoIn') || hasOwnVal(entry, 'etoMm');
      if (hasGiven) {
        if (entry.ok === false || (entry.status && entry.status !== 'ok')) {
          dayRows.push({
            date: d,
            ok: false,
            status: entry.status || 'missing',
            etoIn: null,
            etoMm: null,
            method: null,
            missing: entry.missing || [],
            reason: entry.reason || 'weather reading unusable',
            rainIn: dailyRain
          });
          continue;
        }
        let etoIn = null;
        let etoMm = null;
        let badReason = null;
        if (hasOwnVal(entry, 'etoIn')) {
          if (!finite(entry.etoIn) || entry.etoIn < 0) {
            badReason = 'ETo (in) must be a non-negative finite number';
          } else {
            etoIn = entry.etoIn;
            etoMm = round(entry.etoIn * MM_PER_IN, 2);
          }
        } else {
          if (!finite(entry.etoMm) || entry.etoMm < 0) {
            badReason = 'ETo (mm) must be a non-negative finite number';
          } else {
            etoMm = entry.etoMm;
            etoIn = entry.etoMm / MM_PER_IN;
          }
        }
        if (badReason) {
          dayRows.push({
            date: d,
            ok: false,
            status: 'invalid',
            etoIn: null,
            etoMm: null,
            method: null,
            missing: [],
            reason: badReason,
            rainIn: dailyRain
          });
          continue;
        }
        const method = typeof entry.method === 'string' && entry.method ? entry.method : 'given';
        dayRows.push({
          date: d,
          ok: true,
          status: 'ok',
          etoIn,
          etoMm,
          method,
          missing: Array.isArray(entry.missing) ? entry.missing : [],
          reason: null,
          rainIn: dailyRain
        });
        continue;
      }
      dayRows.push({
        date: d,
        ok: false,
        status: 'missing',
        etoIn: null,
        etoMm: null,
        method: null,
        missing: ['weather'],
        reason: 'no weather reading',
        rainIn: dailyRain
      });
    }
    const valid = dayRows.filter(x => x.ok);
    const daysWithWeather = valid.length;
    const daysWithoutWeather = dayRows.length - daysWithWeather;
    const missingWeatherDates = dayRows.filter(x => !x.ok).map(x => x.date);
    const invalidWeatherDays = dayRows.filter(x => x.status === 'invalid').map(x => ({ date: x.date, reason: x.reason }));
    const etoMethods = [...new Set(valid.map(x => x.method).filter(Boolean))];
    const etoMethod = etoMethods.length === 0 ? null : etoMethods.length === 1 ? etoMethods[0] : 'mixed';
    const hargreavesMissing = [...new Set(valid.filter(x => x.method === 'hargreaves').flatMap(x => x.missing))];
    const measuredEtoIn = daysWithWeather ? valid.reduce((sum, x) => sum + x.etoIn, 0) : null;
    const meanEtoIn = daysWithWeather ? measuredEtoIn / daysWithWeather : null;
    return {
      covered: false,
      byDate: new Map(dayRows.map(x => [x.date, x])),
      dayRows,
      daysWithWeather,
      daysWithoutWeather,
      missingWeatherDates,
      invalidWeatherDays,
      daysWithLight: null,
      daysWithoutLight: null,
      missingLightDates: [],
      lightSource: null,
      lightSources: [],
      coverShare: null,
      coverShareSource: null,
      coverShareNote: null,
      missingCoverShareDays: 0,
      etoMethods,
      etoMethod,
      hargreavesMissing,
      measuredEtoIn,
      meanEtoIn
    };
  }

  /** Merge two date-indexed maps with the second overriding the first on matching dates. */
  function mergeDateMaps(base, override) {
    const out = new Map(base);
    for (const [k, v] of override.entries()) {
      out.set(k, v);
    }
    return out;
  }

  /** Evaluate each of the 7 days of a covered week using inside light first, else outside light x cover share. */
  function evaluateCoveredWeek(days, opts, garden, explicitCoverShare) {
    const coverInfo = resolveCoverShare(explicitCoverShare, opts.lightPairs, garden);
    const houseDaysMap = indexWeather(opts.houseDays);
    const indoorMap = mergeDateMaps(houseDaysMap, indexWeather(opts.indoorLight));
    const weatherMap = indexWeather(opts.weather);
    const outdoorMap = mergeDateMaps(weatherMap, indexWeather(opts.outdoorLight));
    const locLat = opts.location && hasOwnVal(opts.location, 'lat') ? opts.location.lat : null;
    const dayRows = [];
    for (const d of days) {
      const rawIn = indoorMap.get(d);
      const inEntry = rawIn && rawIn.complete === false ? null : rawIn;
      const outEntry = outdoorMap.get(d) || null;
      const dayInput = { date: d };
      if (inEntry) {
        if (hasOwnVal(inEntry, 'indoorSolarMj')) {
          dayInput.indoorSolarMj = inEntry.indoorSolarMj;
        } else if (hasOwnVal(inEntry, 'solarMj')) {
          dayInput.indoorSolarMj = inEntry.solarMj;
        }
        if (hasOwnVal(inEntry, 'indoorSolarWm2')) {
          dayInput.indoorSolarWm2 = inEntry.indoorSolarWm2;
        } else if (hasOwnVal(inEntry, 'solarWm2')) {
          dayInput.indoorSolarWm2 = inEntry.solarWm2;
        }
        if (hasOwnVal(inEntry, 'indoorLightMol')) {
          dayInput.indoorLightMol = inEntry.indoorLightMol;
        } else if (hasOwnVal(inEntry, 'lightMol')) {
          dayInput.indoorLightMol = inEntry.lightMol;
        } else if (hasOwnVal(inEntry, 'light')) {
          dayInput.indoorLightMol = inEntry.light;
        }
      }
      const hasInFromInEntry = INDOOR_LIGHT_SPECS.some(([k]) => hasOwnVal(dayInput, k));
      if (!hasInFromInEntry && outEntry) {
        for (const [k] of INDOOR_LIGHT_SPECS) {
          if (hasOwnVal(outEntry, k)) {
            dayInput[k] = outEntry[k];
          }
        }
      }
      if (outEntry) {
        for (const [k] of OUTDOOR_LIGHT_SPECS) {
          if (hasOwnVal(outEntry, k)) {
            dayInput[k] = outEntry[k];
          }
        }
      }
      if (coverInfo.share !== null) {
        dayInput.coverShare = coverInfo.share;
      }
      if (inEntry && hasOwnVal(inEntry, 'lat')) {
        dayInput.lat = inEntry.lat;
      } else if (outEntry && hasOwnVal(outEntry, 'lat')) {
        dayInput.lat = outEntry.lat;
      } else if (locLat !== null) {
        dayInput.lat = locLat;
      }
      const res = etoCovered(dayInput);
      if (res.ok) {
        dayRows.push({
          date: d,
          ok: true,
          status: 'ok',
          etoIn: res.etoInRaw,
          etoMm: res.etoMm,
          method: res.method,
          lightMj: res.rsInMj,
          lightSource: res.lightSource,
          missing: [],
          reason: null,
          rainIn: null
        });
      } else {
        dayRows.push({
          date: d,
          ok: false,
          status: res.status || 'missing',
          etoIn: null,
          etoMm: null,
          method: null,
          lightMj: null,
          lightSource: null,
          missing: res.missing || [],
          reason: res.reason || 'no light reading',
          rainIn: null
        });
      }
    }
    const valid = dayRows.filter(x => x.ok);
    const daysWithLight = valid.length;
    const daysWithoutLight = dayRows.length - daysWithLight;
    const missingLightDates = dayRows.filter(x => !x.ok).map(x => x.date);
    const invalidWeatherDays = dayRows.filter(x => x.status === 'invalid').map(x => ({ date: x.date, reason: x.reason }));
    const missingCoverShareDays = dayRows.filter(x => !x.ok && x.missing.includes('coverShare')).length;
    const lightSources = [...new Set(valid.map(x => x.lightSource).filter(Boolean))];
    const lightSource = lightSources.length === 0 ? null : lightSources.length === 1 ? lightSources[0] : 'mixed';
    const etoMethods = [...new Set(valid.map(x => x.method).filter(Boolean))];
    const etoMethod = etoMethods.length === 0 ? null : etoMethods.length === 1 ? etoMethods[0] : 'mixed';
    const measuredEtoIn = daysWithLight ? valid.reduce((sum, x) => sum + x.etoIn, 0) : null;
    const meanEtoIn = daysWithLight ? measuredEtoIn / daysWithLight : null;
    return {
      covered: true,
      byDate: new Map(dayRows.map(x => [x.date, x])),
      dayRows,
      daysWithWeather: daysWithLight,
      daysWithoutWeather: daysWithoutLight,
      missingWeatherDates: missingLightDates,
      invalidWeatherDays,
      daysWithLight,
      daysWithoutLight,
      missingLightDates,
      lightSource,
      lightSources,
      coverShare: coverInfo.share !== null ? round(coverInfo.share, 3) : null,
      coverShareSource: coverInfo.source,
      coverShareNote: coverInfo.note,
      missingCoverShareDays,
      etoMethods,
      etoMethod,
      hargreavesMissing: [],
      measuredEtoIn,
      meanEtoIn
    };
  }

  /** Rain on a line of its own; outdoors, how much counts must be explicit; under cover, the roof keeps rain off the beds. */
  function readRain(rainInOpt, rainShare, weatherWeek, areaSqFt, covered) {
    if (covered) {
      const totalIn = rainInOpt !== null ? rainInOpt : 0;
      const totalGalRaw = gallonsFor(totalIn, areaSqFt);
      return {
        totalIn: round(totalIn, 2),
        totalGal: totalGalRaw === null ? null : round(totalGalRaw, 1),
        share: 0,
        countedIn: 0,
        countedGal: totalGalRaw === null ? null : 0,
        countedInRaw: 0,
        countedGalRaw: totalGalRaw === null ? null : 0,
        known: true,
        status: 'known',
        reason: null
      };
    }
    let totalIn = null;
    if (rainInOpt !== null) {
      totalIn = rainInOpt;
    } else if (weatherWeek) {
      const daily = weatherWeek.dayRows.map(x => x.rainIn);
      const anyDaily = daily.some(v => v !== null);
      if (!anyDaily) {
        totalIn = 0;
      } else if (daily.every(v => v !== null)) {
        totalIn = daily.reduce((sum, v) => sum + v, 0);
      } else {
        totalIn = null;
      }
    } else {
      totalIn = 0;
    }
    if (totalIn === null) {
      return {
        totalIn: null,
        totalGal: null,
        share: rainShare,
        countedIn: null,
        countedGal: null,
        countedInRaw: null,
        countedGalRaw: null,
        known: false,
        status: NOT_KNOWN,
        reason: 'daily rain missing on some days'
      };
    }
    const totalGalRaw = gallonsFor(totalIn, areaSqFt);
    if (totalIn === 0) {
      return {
        totalIn: 0,
        totalGal: totalGalRaw === null ? null : 0,
        share: rainShare,
        countedIn: 0,
        countedGal: totalGalRaw === null ? null : 0,
        countedInRaw: 0,
        countedGalRaw: totalGalRaw === null ? null : 0,
        known: true,
        status: 'known',
        reason: null
      };
    }
    if (rainShare === null) {
      return {
        totalIn: round(totalIn, 2),
        totalGal: totalGalRaw === null ? null : round(totalGalRaw, 1),
        share: null,
        countedIn: null,
        countedGal: null,
        countedInRaw: null,
        countedGalRaw: null,
        known: false,
        status: NOT_KNOWN,
        reason: 'rain share not set'
      };
    }
    const countedInRaw = totalIn * rainShare;
    const countedGalRaw = gallonsFor(countedInRaw, areaSqFt);
    return {
      totalIn: round(totalIn, 2),
      totalGal: totalGalRaw === null ? null : round(totalGalRaw, 1),
      share: rainShare,
      countedIn: round(countedInRaw, 2),
      countedGal: countedGalRaw === null ? null : round(countedGalRaw, 1),
      countedInRaw,
      countedGalRaw,
      known: true,
      status: 'known',
      reason: null
    };
  }

  /** Irrigation for one bed and week through waterfeed.groups, water, runBeds and ledger. */
  function readBedIrrigation(book, bedId, basis, bounds, farmDay, allRuns) {
    const runsList = allRuns || W.groups(book, 'run', { untimed: true });
    const timeOf = group => [group.chosen, ...group.reports].map(r => r && r.at).find(farmDay);
    const touchesBed = group => [group.chosen, ...(group.pending || [])].some(r => {
      if (!r) {
        return false;
      }
      const inBeds = Array.isArray(r.beds) && r.beds.includes(bedId);
      const inFlow = Boolean(r.flow && r.flow.beds && Object.prototype.hasOwnProperty.call(r.flow.beds, bedId));
      return inBeds || inFlow;
    });
    let notCounted = 0;
    const ledgerRuns = [];
    const storedFlows = [];
    let runs = 0;
    let skipped = 0;
    let disputed = 0;
    let untimed = 0;
    for (const group of runsList) {
      if (!touchesBed(group)) {
        continue;
      }
      const runDay = farmDay(timeOf(group));
      if (!runDay) {
        const enteredDay = farmDay(group.reports[0] && group.reports[0].entered);
        const couldBeThisWeek = !(enteredDay && enteredDay < bounds.from);
        if (couldBeThisWeek && (group.workConflict || group.chosen.status !== 'Skipped')) {
          untimed++;
        }
        continue;
      }
      if (runDay < bounds.from || runDay > bounds.to) {
        continue;
      }
      if (!group.workConflict && group.chosen.status === 'Skipped') {
        skipped++;
        continue;
      }
      if (F.lostWater(book, group.chosen.zoneId, timeOf(group))) {
        notCounted++;
        continue;
      }
      const isDisputed = Boolean(
        group.workConflict || group.meterConflict || group.rateConflict ||
        group.flowConflict || group.shareConflict || group.scopeConflict
      );
      const amount = W.water(group);
      const shares = W.runBeds(group);
      let bedsForLedger;
      let gallonsForLedger = amount.gallons;
      if (group.scopeConflict) {
        bedsForLedger = [{ id: bedId, gpm: null }];
        gallonsForLedger = null;
        runs++;
      } else if (shares) {
        const mine = shares.find(b => b.id === bedId);
        if (mine && mine.gpm === 0) {
          continue;
        }
        bedsForLedger = mine ? shares : [...shares, { id: bedId, gpm: null }];
        runs++;
        if (mine && finite(mine.gpm) && mine.gpm > 0 && !isDisputed) {
          storedFlows.push({
            zoneId: group.chosen.zoneId || null,
            name: group.chosen.label || null,
            gpm: mine.gpm
          });
        }
      } else {
        const chosenBeds = Array.isArray(group.chosen.beds) ? group.chosen.beds : [];
        if (chosenBeds.length === 1 && chosenBeds[0] === bedId) {
          bedsForLedger = [{ id: bedId, gpm: 1 }];
        } else {
          const ids = chosenBeds.includes(bedId) ? chosenBeds : [...chosenBeds, bedId];
          bedsForLedger = ids.map(id => ({ id, gpm: null }));
        }
        runs++;
      }
      if (isDisputed) {
        disputed++;
      }
      ledgerRuns.push({
        week: bounds.from,
        gallons: gallonsForLedger,
        totals: null,
        beds: bedsForLedger
      });
    }
    const led = W.ledger(ledgerRuns, basis.areaOf, basis.area);
    const row = led.weeks.find(x => x.bed === bedId && x.week === bounds.from) || null;
    const ledgerUnknown = row ? row.unknown.water : 0;
    const unknown = ledgerUnknown + untimed;
    if (unknown > 0) {
      return {
        inches: null,
        gallons: null,
        inchesRaw: null,
        gallonsRaw: null,
        known: false,
        status: NOT_KNOWN,
        runs,
        skipped,
        disputed,
        unknown,
        untimed,
        storedFlows
      };
    }
    const gallonsRaw = row ? row.gallons : 0;
    const inchesRaw = row ? row.inches : 0;
    return {
      inches: inchesRaw === null ? null : round(inchesRaw, 2),
      gallons: round(gallonsRaw, 1),
      inchesRaw,
      gallonsRaw,
      known: inchesRaw !== null,
      status: notCounted ? 'not counted' : inchesRaw !== null ? 'known' : NOT_KNOWN,
      notCounted,
      runs,
      skipped,
      disputed,
      unknown: 0,
      untimed: 0,
      storedFlows
    };
  }

  /** Flow rate (gpm) on this bed's valve, from waterfeed's tape and zone rules. */
  function valveForBed(eng, book, bed, gardenId, refDay, storedFlows, zoneIdOpt) {
    const allZones = Object.values((book && book.zones) || {}).filter(z => z && Array.isArray(z.beds) && z.beds.includes(bed.id));
    let zone = null;
    let ambiguous = false;
    if (zoneIdOpt) {
      zone = allZones.find(z => z.id === zoneIdOpt) || (book && book.zones && book.zones[zoneIdOpt]) || null;
    } else if (allZones.length === 1) {
      zone = allZones[0];
    } else if (allZones.length > 1) {
      ambiguous = true;
    }
    let bedGpm = null;
    let flowBasis = null;
    if (zone) {
      const gFlow = gardenId ? W.gardenFlow(book, gardenId) : null;
      if (gFlow && refDay) {
        const on = W.zoneFlowOn(eng, { beds: [bed.id] }, gFlow.gpm, E.s2d(refDay));
        if (finite(on.gpm) && on.gpm > 0) {
          bedGpm = on.gpm;
          flowBasis = gFlow.basis;
        }
      }
      if (bedGpm === null && !gFlow) {
        if (zone.tapeRate != null && zone.lines != null && bed.l > 0) {
          try {
            const gpm = W.tapeFlow([bed], zone.lines, zone.tapeRate);
            if (finite(gpm) && gpm > 0) {
              bedGpm = gpm;
              flowBasis = 'Zone tape rate';
            }
          } catch {
            bedGpm = null;
          }
        } else if (Array.isArray(zone.beds) && zone.beds.length === 1 && zone.beds[0] === bed.id && finite(zone.rate) && zone.rate > 0) {
          bedGpm = zone.rate;
          flowBasis = 'Zone rate';
        }
      }
    }
    let zoneId = zone ? zone.id : null;
    let zoneName = zone ? (zone.name || null) : null;
    if (bedGpm === null && !ambiguous && storedFlows && storedFlows.length) {
      const first = storedFlows[0];
      const sameZone = storedFlows.every(x => x.zoneId === first.zoneId);
      const sameGpm = storedFlows.every(x => Math.abs(x.gpm - first.gpm) <= EPS);
      if (sameZone && sameGpm && (!zone || !first.zoneId || first.zoneId === zone.id)) {
        bedGpm = first.gpm;
        flowBasis = 'Stored run flow';
        if (!zoneId) {
          zoneId = first.zoneId;
        }
        if (!zoneName) {
          zoneName = first.name;
        }
      }
    }
    return {
      zoneId,
      name: zoneName,
      bedGpm: finite(bedGpm) && bedGpm > 0 ? round(bedGpm, 4) : null,
      bedGpmRaw: finite(bedGpm) && bedGpm > 0 ? bedGpm : null,
      basis: flowBasis,
      ambiguous
    };
  }

  /** Daily crop Kc and occupancy for one bed across the 7 days of the week, using farmcore.occupants and FAO-56 Kc. */
  function readBedCrops(eng, bed, days, covered, trellisedOpt) {
    const dayCrops = [];
    const cropStats = new Map();
    const missingKcMap = new Map();
    let plantedDays = 0;
    let lastPlantedDay = null;
    for (const d of days) {
      const occs = F.occupants(eng, [bed.id], d);
      if (!occs.length) {
        dayCrops.push({ date: d, planted: false, kc: null, missingKc: false });
        continue;
      }
      plantedDays++;
      lastPlantedDay = d;
      const pairs = [];
      let dayMissingKc = false;
      for (const o of occs) {
        const cropInfo = eng.crop(o.cropId) || {};
        const cropName = cropInfo.name || o.cropId;
        const kcKey = kcKeyOf(eng, o);
        const trellised = isTrellisedUnderCover(eng, bed, o.plantingId, kcKey, covered, trellisedOpt);
        const kcSource = !kcKey ? null : trellised ? 'fao-56-table-12-fn2' : 'fao-56-table-12';
        const planted = addDays(d, -o.ageDays);
        const kc = kcForDay(kcKey, planted, o.out, d, trellised);
        if (!cropStats.has(o.plantingId)) {
          cropStats.set(o.plantingId, {
            plantingId: o.plantingId,
            cropId: o.cropId,
            name: cropName,
            kcKey,
            trellised,
            kcSource,
            days: 0,
            weight: o.weight,
            kcSum: 0,
            kcCount: 0
          });
        }
        const st = cropStats.get(o.plantingId);
        st.days++;
        if (kc !== null) {
          st.kcSum += kc;
          st.kcCount++;
          pairs.push({ v: kc, w: o.weight });
        } else {
          dayMissingKc = true;
          if (!missingKcMap.has(o.cropId)) {
            missingKcMap.set(o.cropId, { cropId: o.cropId, name: cropName });
          }
        }
      }
      const totalW = pairs.reduce((s, p) => s + p.w, 0);
      const dayKc = !dayMissingKc && totalW > 0 ? pairs.reduce((s, p) => s + p.v * p.w, 0) / totalW : null;
      dayCrops.push({ date: d, planted: true, kc: dayKc, missingKc: dayMissingKc });
    }
    const crops = [...cropStats.values()].map(st => ({
      plantingId: st.plantingId,
      cropId: st.cropId,
      name: st.name,
      kcKey: st.kcKey,
      trellised: st.trellised,
      kcSource: st.kcSource,
      days: st.days,
      weight: round(st.weight, 1),
      avgKc: st.kcCount ? round(st.kcSum / st.kcCount, 3) : null
    }));
    const knownKcs = dayCrops.filter(x => x.kc !== null).map(x => x.kc);
    const meanKc = knownKcs.length ? round(knownKcs.reduce((s, v) => s + v, 0) / knownKcs.length, 3) : null;
    return {
      dayCrops,
      crops,
      missingKc: [...missingKcMap.values()],
      plantedDays,
      emptyDays: days.length - plantedDays,
      lastPlantedDay,
      meanKc
    };
  }

  function makeUnavailable(bedId, bed, garden, covered, bounds, status, reason, areaSqFt, areaBasis, band) {
    return {
      bedId,
      bed: bed ? (bed.bed || bed.id) : null,
      gardenId: garden ? garden.id : null,
      garden: garden ? (garden.name || garden.id) : null,
      covered,
      week: bounds.week,
      from: bounds.from,
      to: bounds.to,
      areaSqFt,
      areaBasis,
      status,
      verdict: null,
      reason,
      note: null,
      need: { inches: null, gallons: null, source: null },
      irrigation: {
        inches: null,
        gallons: null,
        known: false,
        status: NOT_KNOWN,
        runs: 0,
        skipped: 0,
        disputed: 0,
        unknown: 0,
        untimed: 0
      },
      rain: {
        totalIn: null,
        totalGal: null,
        share: null,
        countedIn: null,
        countedGal: null,
        known: false,
        status: NOT_KNOWN
      },
      got: { inches: null, gallons: null, known: false, status: NOT_KNOWN },
      diff: null,
      ratio: null,
      percent: null,
      band,
      valve: { zoneId: null, name: null, bedGpm: null, basis: null, ambiguous: false },
      restsOn: {
        daysWithWeather: 0,
        daysWithoutWeather: 7,
        missingWeatherDates: [...bounds.days],
        invalidWeatherDays: [],
        daysWithLight: covered ? 0 : null,
        daysWithoutLight: covered ? 7 : null,
        missingLightDates: covered ? [...bounds.days] : [],
        lightSource: null,
        lightSources: [],
        coverShare: null,
        coverShareSource: null,
        etoMethod: null,
        etoMethods: [],
        etoIn: null,
        hargreavesMissing: [],
        weatherGapFilled: false,
        estimatedWeatherDays: 0,
        measuredNeedIn: null,
        estimatedNeedIn: null,
        plantedDays: 0,
        emptyDays: 7,
        kc: null,
        crops: [],
        missingKc: [],
        days: []
      }
    };
  }

  /**
   * Compare what one bed needed in a week against what it got, in inches and gallons.
   * eng: LRFEngine instance; bedId: bed ID; weekOrDate: 'YYYY-MM-DD' or 'YYYY-Www'.
   * opts: { weather, indoorLight, houseDays, outdoorLight, coverShare, transmission, lightPairs,
   *         location, rainIn, rainShare, targetIn, band, book, zoneId, timeZone, link, links, media, trellised }.
   */
  function bedWaterNeed(eng, bedId, weekOrDate, opts = {}) {
    if (!eng || typeof eng.bedOf !== 'function') {
      throw Error('Pass an LRFEngine instance.');
    }
    const safeOpts = opts || {};
    const bounds = weekBounds(weekOrDate);
    const { band, targetIn, rainIn, rainShare, coverShare, media, trellised } = validateOpts(safeOpts);
    const bed = eng.bedOf(bedId);
    if (!bed) {
      return makeUnavailable(bedId, null, null, false, bounds, 'no-bed', 'bed not found', null, null, band);
    }
    const garden = eng.gardenOf(bed) || null;
    const covered = isCoveredBed(eng, bed, garden);
    const link = safeOpts.link || (safeOpts.links && garden ? safeOpts.links[garden.id] : null);
    if (isBagOrCrate(eng, bed, link, media)) {
      return makeUnavailable(bedId, bed, garden, covered, bounds, 'not-soil-bed', BAGS_REASON, null, null, band);
    }
    if (!eng.isSoilBed(bed)) {
      return makeUnavailable(bedId, bed, garden, covered, bounds, 'not-soil-bed', 'only soil beds are supported', null, null, band);
    }
    if (bed.active === false) {
      return makeUnavailable(bedId, bed, garden, covered, bounds, 'no-area', 'bed is inactive', null, null, band);
    }
    if (!garden) {
      return makeUnavailable(bedId, bed, null, covered, bounds, 'no-area', 'bed has no garden', null, null, band);
    }
    const basis = safeOpts._basis || W.bedBasis(eng, garden);
    const areaSqFt = basis.areaOf(bed.id);
    if (!(areaSqFt > 0)) {
      return makeUnavailable(bedId, bed, garden, covered, bounds, 'no-area', 'bed has no known area', 0, basis.label, band);
    }

    const book = safeOpts.book || F.waterFeedOf(eng);
    const timeZone = Q.farmTimeZone(safeOpts.timeZone || eng.plan);
    const farmDay = stamp => {
      try {
        return Q.farmDayOf(stamp, timeZone);
      } catch {
        return null;
      }
    };

    const reuseWeather = safeOpts._weatherWeek && safeOpts._weatherWeek.covered === covered;
    const weatherWeek = reuseWeather
      ? safeOpts._weatherWeek
      : (covered
        ? evaluateCoveredWeek(bounds.days, safeOpts, garden, coverShare)
        : evaluateWeatherWeek(bounds.days, safeOpts.weather, safeOpts.location));
    const cropInfo = readBedCrops(eng, bed, bounds.days, covered, trellised);
    const irr = readBedIrrigation(book, bed.id, basis, bounds, farmDay, safeOpts._allRuns);
    const rain = readRain(rainIn, rainShare, weatherWeek, areaSqFt, covered);
    const refDay = cropInfo.lastPlantedDay || bounds.to;
    const valve = valveForBed(eng, book, bed, garden.id, refDay, irr.storedFlows, safeOpts.zoneId);

    const gotKnown = irr.known && rain.known;
    const gotInRaw = gotKnown ? irr.inchesRaw + rain.countedInRaw : null;
    const gotGalRaw = gotKnown ? irr.gallonsRaw + rain.countedGalRaw : null;
    const got = {
      inches: gotInRaw === null ? null : round(gotInRaw, 2),
      gallons: gotGalRaw === null ? null : round(gotGalRaw, 1),
      known: gotKnown,
      status: gotKnown ? 'known' : NOT_KNOWN
    };
    const irrOut = {
      inches: irr.inches,
      gallons: irr.gallons,
      known: irr.known,
      status: irr.status,
      ...(irr.notCounted ? { notCounted: irr.notCounted } : {}),
      runs: irr.runs,
      skipped: irr.skipped,
      disputed: irr.disputed,
      unknown: irr.unknown,
      untimed: irr.untimed
    };
    const rainOut = {
      totalIn: rain.totalIn,
      totalGal: rain.totalGal,
      share: rain.share,
      countedIn: rain.countedIn,
      countedGal: rain.countedGal,
      known: rain.known,
      status: rain.status
    };
    const valveOut = {
      zoneId: valve.zoneId,
      name: valve.name,
      bedGpm: valve.bedGpm,
      basis: valve.basis,
      ambiguous: valve.ambiguous
    };

    let needInRaw = null;
    let needSource = null;
    let status = 'ok';
    let reason = null;
    const note = null;
    let weatherGapFilled = false;
    let estimatedWeatherDays = 0;
    let measuredNeedRaw = null;
    let estimatedNeedRaw = null;
    const dailyBreakdown = [];

    const lightMeta = dw => ({
      lightMj: dw && finite(dw.lightMj) ? dw.lightMj : null,
      lightSource: dw && dw.lightSource ? dw.lightSource : null
    });

    if (targetIn !== null) {
      needInRaw = targetIn;
      needSource = 'typed';
      for (let i = 0; i < bounds.days.length; i++) {
        const d = bounds.days[i];
        const dc = cropInfo.dayCrops[i];
        const dw = weatherWeek ? weatherWeek.byDate.get(d) : null;
        dailyBreakdown.push({
          date: d,
          planted: dc.planted,
          kc: dc.kc === null ? null : round(dc.kc, 3),
          etoIn: dw && dw.ok ? round(dw.etoIn, 3) : null,
          etoMethod: dw && dw.ok ? dw.method : null,
          weatherStatus: dw ? dw.status : 'missing',
          ...lightMeta(dw),
          etcIn: null,
          estimated: false
        });
      }
    } else if (cropInfo.plantedDays === 0) {
      needInRaw = 0;
      needSource = 'empty';
      status = 'empty';
      reason = 'nothing planted in this bed this week';
      for (let i = 0; i < bounds.days.length; i++) {
        const d = bounds.days[i];
        const dw = weatherWeek.byDate.get(d);
        dailyBreakdown.push({
          date: d,
          planted: false,
          kc: null,
          etoIn: dw.ok ? round(dw.etoIn, 3) : null,
          etoMethod: dw.ok ? dw.method : null,
          weatherStatus: dw.status,
          ...lightMeta(dw),
          etcIn: 0,
          estimated: false
        });
      }
    } else {
      needSource = covered ? 'almeria-radiation' : 'fao-56';
      const tooManyMissing = weatherWeek.daysWithoutWeather > MAX_MISSING_WEATHER_DAYS;
      const missingAnyKc = cropInfo.missingKc.length > 0;
      let measuredSum = 0;
      let estimatedSum = 0;
      let hadMeasuredCropDay = false;
      for (let i = 0; i < bounds.days.length; i++) {
        const d = bounds.days[i];
        const dc = cropInfo.dayCrops[i];
        const dw = weatherWeek.byDate.get(d);
        if (!dc.planted) {
          dailyBreakdown.push({
            date: d,
            planted: false,
            kc: null,
            etoIn: dw.ok ? round(dw.etoIn, 3) : null,
            etoMethod: dw.ok ? dw.method : null,
            weatherStatus: dw.status,
            ...lightMeta(dw),
            etcIn: 0,
            estimated: false
          });
          continue;
        }
        if (dc.kc === null) {
          dailyBreakdown.push({
            date: d,
            planted: true,
            kc: null,
            etoIn: dw.ok ? round(dw.etoIn, 3) : null,
            etoMethod: dw.ok ? dw.method : null,
            weatherStatus: dw.status,
            ...lightMeta(dw),
            etcIn: null,
            estimated: false
          });
          continue;
        }
        if (dw.ok) {
          const etc = dc.kc * dw.etoIn;
          measuredSum += etc;
          hadMeasuredCropDay = true;
          dailyBreakdown.push({
            date: d,
            planted: true,
            kc: round(dc.kc, 3),
            etoIn: round(dw.etoIn, 3),
            etoMethod: dw.method,
            weatherStatus: 'ok',
            ...lightMeta(dw),
            etcIn: round(etc, 3),
            estimated: false
          });
        } else if (!tooManyMissing && finite(weatherWeek.meanEtoIn)) {
          const etc = dc.kc * weatherWeek.meanEtoIn;
          estimatedSum += etc;
          estimatedWeatherDays++;
          weatherGapFilled = true;
          dailyBreakdown.push({
            date: d,
            planted: true,
            kc: round(dc.kc, 3),
            etoIn: round(weatherWeek.meanEtoIn, 3),
            etoMethod: weatherWeek.etoMethod,
            weatherStatus: dw.status,
            ...lightMeta(dw),
            etcIn: round(etc, 3),
            estimated: true
          });
        } else {
          dailyBreakdown.push({
            date: d,
            planted: true,
            kc: round(dc.kc, 3),
            etoIn: null,
            etoMethod: null,
            weatherStatus: dw.status,
            ...lightMeta(dw),
            etcIn: null,
            estimated: false
          });
        }
      }
      measuredNeedRaw = hadMeasuredCropDay ? measuredSum : null;
      estimatedNeedRaw = weatherGapFilled ? estimatedSum : 0;
      if (tooManyMissing) {
        status = 'missing-weather';
        if (covered) {
          if (weatherWeek.missingCoverShareDays > 0 && weatherWeek.missingCoverShareDays === weatherWeek.daysWithoutLight) {
            reason = weatherWeek.coverShareNote
              ? `cover light share not set (${weatherWeek.coverShareNote})`
              : 'cover light share not set';
          } else {
            reason = `${weatherWeek.daysWithoutLight} light days missing (more than ${MAX_MISSING_WEATHER_DAYS})`;
          }
        } else {
          reason = `${weatherWeek.daysWithoutWeather} weather days missing (more than ${MAX_MISSING_WEATHER_DAYS})`;
        }
      } else if (missingAnyKc) {
        status = 'missing-kc';
        reason = `no crop coefficient (Kc) for ${cropInfo.missingKc.map(x => x.name).join(', ')}`;
      } else {
        needInRaw = measuredSum + estimatedSum;
      }
    }

    const needGalRaw = needInRaw === null ? null : gallonsFor(needInRaw, areaSqFt);
    const need = {
      inches: needInRaw === null ? null : round(needInRaw, 2),
      gallons: needGalRaw === null ? null : round(needGalRaw, 1),
      source: needSource
    };

    let diff = null;
    let ratio = null;
    let percent = null;
    let verdict = null;

    if (needInRaw !== null && gotKnown) {
      const diffInRaw = gotInRaw - needInRaw;
      const diffGalRaw = gotGalRaw - needGalRaw;
      const diffMinRaw = valve.bedGpmRaw !== null ? diffGalRaw / valve.bedGpmRaw : null;
      diff = {
        inches: round(diffInRaw, 2),
        gallons: round(diffGalRaw, 1),
        minutes: diffMinRaw === null ? null : Math.round(diffMinRaw)
      };
      if (status !== 'empty') {
        verdict = judgeWater(gotInRaw, needInRaw, band);
        if (needInRaw > 0) {
          ratio = round(gotInRaw / needInRaw, 3);
          percent = round((gotInRaw / needInRaw) * 100, 1);
        } else if (gotInRaw <= EPS) {
          ratio = 1;
          percent = 100;
        }
      }
    } else if (status === 'ok' && !gotKnown) {
      status = 'not-known';
      if (!irr.known && !rain.known) {
        reason = `${NOT_KNOWN} (irrigation and ${rain.reason})`;
      } else if (!irr.known) {
        reason = NOT_KNOWN;
      } else {
        reason = rain.reason || NOT_KNOWN;
      }
    }

    const restsOn = {
      daysWithWeather: weatherWeek ? weatherWeek.daysWithWeather : 0,
      daysWithoutWeather: weatherWeek ? weatherWeek.daysWithoutWeather : 7,
      missingWeatherDates: weatherWeek ? weatherWeek.missingWeatherDates : [...bounds.days],
      invalidWeatherDays: weatherWeek ? weatherWeek.invalidWeatherDays : [],
      daysWithLight: weatherWeek ? weatherWeek.daysWithLight : (covered ? 0 : null),
      daysWithoutLight: weatherWeek ? weatherWeek.daysWithoutLight : (covered ? 7 : null),
      missingLightDates: weatherWeek ? weatherWeek.missingLightDates : (covered ? [...bounds.days] : []),
      lightSource: weatherWeek ? weatherWeek.lightSource : null,
      lightSources: weatherWeek ? weatherWeek.lightSources : [],
      coverShare: weatherWeek ? weatherWeek.coverShare : null,
      coverShareSource: weatherWeek ? weatherWeek.coverShareSource : null,
      etoMethod: weatherWeek ? weatherWeek.etoMethod : null,
      etoMethods: weatherWeek ? weatherWeek.etoMethods : [],
      etoIn: weatherWeek && weatherWeek.measuredEtoIn !== null ? round(weatherWeek.measuredEtoIn, 2) : null,
      hargreavesMissing: weatherWeek ? weatherWeek.hargreavesMissing : [],
      weatherGapFilled,
      estimatedWeatherDays,
      measuredNeedIn: measuredNeedRaw === null ? null : round(measuredNeedRaw, 2),
      estimatedNeedIn: estimatedNeedRaw === null ? null : round(estimatedNeedRaw, 2),
      plantedDays: cropInfo.plantedDays,
      emptyDays: cropInfo.emptyDays,
      kc: cropInfo.meanKc,
      crops: cropInfo.crops,
      missingKc: cropInfo.missingKc,
      days: dailyBreakdown
    };

    return {
      bedId: bed.id,
      bed: bed.bed || bed.id,
      gardenId: garden.id,
      garden: garden.name || garden.id,
      covered,
      week: bounds.week,
      from: bounds.from,
      to: bounds.to,
      areaSqFt: round(areaSqFt, 1),
      areaBasis: basis.label,
      status,
      verdict,
      reason,
      note,
      need,
      irrigation: irrOut,
      rain: rainOut,
      got,
      diff,
      ratio,
      percent,
      band,
      valve: valveOut,
      restsOn
    };
  }

  /** Weekly water need against water received for every active soil bed in a garden. */
  function gardenWaterNeed(eng, gardenId, weekOrDate, opts = {}) {
    if (!eng || !eng.plan) {
      throw Error('Pass an LRFEngine instance.');
    }
    const safeOpts = opts || {};
    const bounds = weekBounds(weekOrDate);
    const parsedOpts = validateOpts(safeOpts);
    const garden = (eng.plan.gardens || []).find(g => g && g.id === gardenId) || null;
    if (!garden) {
      return {
        gardenId,
        garden: null,
        covered: false,
        week: bounds.week,
        from: bounds.from,
        to: bounds.to,
        areaBasis: null,
        beds: []
      };
    }
    const basis = W.bedBasis(eng, garden);
    const covered = COVERED_GARDENS.includes(garden.type);
    const book = safeOpts.book || F.waterFeedOf(eng);
    const allRuns = W.groups(book, 'run', { untimed: true });
    const weatherWeek = covered
      ? evaluateCoveredWeek(bounds.days, safeOpts, garden, parsedOpts.coverShare)
      : evaluateWeatherWeek(bounds.days, safeOpts.weather, safeOpts.location);
    const targetsByBed = safeOpts.targetsByBed || {};
    const rainShareByBed = safeOpts.rainShareByBed || {};
    const beds = basis.beds.map(b => {
      const targetIn = hasOwnVal(targetsByBed, b.id) ? targetsByBed[b.id] : safeOpts.targetIn;
      const rainShare = hasOwnVal(rainShareByBed, b.id) ? rainShareByBed[b.id] : safeOpts.rainShare;
      return bedWaterNeed(eng, b.id, bounds.from, {
        ...safeOpts,
        targetIn,
        rainShare,
        book,
        _basis: basis,
        _allRuns: allRuns,
        _weatherWeek: weatherWeek
      });
    });
    return {
      gardenId: garden.id,
      garden: garden.name || garden.id,
      covered,
      week: bounds.week,
      from: bounds.from,
      to: bounds.to,
      areaBasis: basis.label,
      beds
    };
  }

  const api = {
    ON_TRACK_BAND,
    MAX_MISSING_WEATHER_DAYS,
    BAGS_REASON,
    NOT_KNOWN,
    MOL_PER_MJ,
    WM2_TO_MJ,
    MJ_TO_MM,
    ALMERIA_PEAK_DAY,
    TRELLISED_VINE_KC_MID,
    LIGHT_SOURCE_INSIDE,
    LIGHT_SOURCE_OUTSIDE_COVER,
    gallonsFor,
    weekBounds,
    judgeWater,
    trellisedKcMidFor,
    etoCovered,
    bedWaterNeed,
    gardenWaterNeed
  };
  if (node) {
    module.exports = api;
  } else {
    root.LRFWaterNeed = api;
  }
})(typeof self !== 'undefined' ? self : globalThis);
