/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Climate: a house's coming week (#1125).
 * Mounted on an open house's Readings tab, full width, under "Tonight".
 * Every figure comes from js/climate.js (houseWeather, climateModel, climateSkill) and js/farmcore.js (climateReadings),
 * using past days read once a day from /houses/season through LRFClimateSeason.seasonRows.
 * Read-only: sends nothing to a controller, writes nothing to the plan, and works out no figure of its own.
 */
(function (root) {
  'use strict';

  const ZONE = 'America/New_York';
  const HOUSES = ['a', 'b', 'glass'];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const DAY_MS = 86400000;
  const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const COLOR = {
    ink: '#13241c',
    soft: '#5d6c64',
    grid: '#d9e2dc',
    hot: '#b4471a',
    hotBand: '#d5dfe8',
    hotArrow: '#b4c5d4',
    hotZone: '#edf1f4',
    green: '#15803d',
    greenBand: '#cfe8d6',
    outBar: '#7d8d84',
    outBarInBand: '#4c5b53'
  };

  let dayFmt = null;
  let timeFmt = null;

  function finite(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function isFarmDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) {
      return false;
    }
    const ms = Date.parse(s);
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === s;
  }

  function addDays(iso, delta) {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) {
      return '';
    }
    return new Date(ms + delta * DAY_MS).toISOString().slice(0, 10);
  }

  function farmDateOf(ms) {
    if (!dayFmt) {
      dayFmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
    }
    return dayFmt.format(new Date(ms));
  }

  function farmPartsOf(ms) {
    if (!timeFmt) {
      timeFmt = new Intl.DateTimeFormat('en-US', {
        timeZone: ZONE,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
    }
    const parts = {};
    for (const p of timeFmt.formatToParts(new Date(ms))) {
      parts[p.type] = p.value;
    }
    return parts;
  }

  function formatMadeAt(ms) {
    if (!finite(ms)) {
      return '';
    }
    const p = farmPartsOf(ms);
    const month = MONTHS[Number(p.month) - 1] || '';
    const min = p.minute === '00' ? '' : ':' + p.minute;
    const ap = String(p.dayPeriod || '').toLowerCase();
    return 'made ' + month + ' ' + p.day + ', ' + p.hour + min + '\u00a0' + ap;
  }

  function utcDate(iso) {
    return new Date(iso + 'T12:00:00Z');
  }

  function fullDate(iso) {
    const d = utcDate(iso);
    return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate();
  }

  function shortDate(iso) {
    const d = utcDate(iso);
    return (d.getUTCMonth() + 1) + '/' + d.getUTCDate();
  }

  function shortWeekday(iso) {
    return SHORT_DAYS[utcDate(iso).getUTCDay()];
  }

  function longWeekday(iso) {
    return WEEKDAYS[utcDate(iso).getUTCDay()];
  }

  /** Format a list of ISO dates in full month names: "July 2", "July 2 and 3", "July 2 to 4", "June 30 to July 2". */
  function dateSpan(dates) {
    if (!dates.length) {
      return '';
    }
    if (dates.length === 1) {
      return fullDate(dates[0]);
    }
    const sorted = dates.slice().sort();
    let contiguous = true;
    for (let i = 1; i < sorted.length; i++) {
      if (addDays(sorted[i - 1], 1) !== sorted[i]) {
        contiguous = false;
        break;
      }
    }
    if (contiguous) {
      const a = utcDate(sorted[0]);
      const b = utcDate(sorted[sorted.length - 1]);
      const sameMonth = a.getUTCMonth() === b.getUTCMonth();
      const joiner = sorted.length === 2 ? ' and ' : ' to ';
      return fullDate(sorted[0]) + joiner + (sameMonth ? String(b.getUTCDate()) : fullDate(sorted[sorted.length - 1]));
    }
    const words = sorted.map(fullDate);
    return words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1];
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  }

  function nb(s) {
    return esc(s)
      .replace(/(\d) (°F|am|pm|h(?= a day))/g, '$1\u00a0$2')
      .replace(/(House|Heat) (A|B|1)\b/g, '$1\u00a0$2');
  }

  function dollars(v) {
    return '$' + Math.round(v).toLocaleString('en-US');
  }

  /**
   * Prepare season rows through LRFClimateSeason.seasonRows, deduplicating by date and keeping partial
   * heat days (heatHours < 22 with no paired daily h1h) from being read as whole heat days.
   */
  function normalizeSeason(house, rawDays, seasonRows) {
    if (!Array.isArray(rawDays) || !rawDays.length) {
      return { highRows: [], heatRows: [] };
    }
    const validDays = [];
    const pairedH1h = new Map();
    for (const d of rawDays) {
      if (!d || !isFarmDate(d.date) || !Array.isArray(d.reference)) {
        continue;
      }
      validDays.push(d);
      const paired = (d.reference.find(r => r && r.source === 'headgrower-hya-daily-v1') || {}).metrics || {};
      if (finite(paired.h1h)) {
        pairedH1h.set(d.date, paired.h1h);
      }
    }
    if (!validDays.length) {
      return { highRows: [], heatRows: [] };
    }
    const mapped = seasonRows(house, validDays);
    const byDate = new Map();
    for (const r of mapped) {
      if (r && isFarmDate(r.date)) {
        byDate.set(r.date, r);
      }
    }
    const ordered = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
    const highRows = [];
    const heatRows = [];
    for (const r of ordered) {
      if (r.samples === 0) {
        continue;
      }
      highRows.push(r);
      if (finite(r.heatHours) && r.heatHours < 22) {
        const clean = { ...r };
        if (pairedH1h.has(r.date)) {
          clean.h1h = pairedH1h.get(r.date);
        } else {
          delete clean.h1h;
        }
        heatRows.push(clean);
      } else {
        heatRows.push(r);
      }
    }
    return { highRows, heatRows };
  }

  /** Whether a season row represents a complete observed day (not null/missing and not a part day). */
  function isWholeDay(r, today) {
    if (!r || !isFarmDate(r.date) || r.date >= today) {
      return false;
    }
    if (r.n != null && (!finite(r.n) || r.n < 22)) {
      return false;
    }
    if (r.observedHours != null && (!finite(r.observedHours) || r.observedHours < 22)) {
      return false;
    }
    if (r.samples != null && (!finite(r.samples) || r.samples <= 0)) {
      return false;
    }
    const hasHigh = finite(r.max) && finite(r.omax);
    const hasHeat = finite(r.h1h) && finite(r.sp) && finite(r.omean);
    return hasHigh || hasHeat;
  }

  /** True if the house's current day or night set point differs by more than 1 °F from the reference day's. */
  function setPointChanged(house, refRow) {
    if (!refRow || !house || !house.controller || !house.controller.set) {
      return false;
    }
    const nowDay = house.controller.set.day;
    const nowNight = house.controller.set.nite;
    const hasSpd = finite(refRow.spd);
    const hasSpn = finite(refRow.spn);
    if (hasSpd && finite(nowDay) && Math.abs(nowDay - refRow.spd) > 1) {
      return true;
    }
    if (hasSpn && finite(nowNight) && Math.abs(nowNight - refRow.spn) > 1) {
      return true;
    }
    if (!hasSpd && !hasSpn && finite(refRow.sp) && finite(nowDay) && finite(nowNight)) {
      const lo = Math.min(nowDay, nowNight);
      const hi = Math.max(nowDay, nowNight);
      if (lo > refRow.sp + 1 || hi < refRow.sp - 1) {
        return true;
      }
    }
    return false;
  }

  /** Build the start date for houseWeather: today only at exact local midnight, else tomorrow. */
  function weatherStartDate(today, nowMs) {
    const parts = farmPartsOf(nowMs);
    const atMidnight = parts.hour === '12' && parts.minute === '00' && String(parts.dayPeriod || '').toLowerCase() === 'am' && nowMs % 60000 === 0;
    return atMidnight ? today : addDays(today, 1);
  }

  /** Compute the coming-week view model purely from climate.js and farmcore.js outputs, or null when nothing can be shown. */
  function compute({ house, rawDays, weather, weatherRows, weatherAt, savedHouses, nowMs, today, C, F, seasonRows }) {
    if (!house || !HOUSES.includes(house.id) || !weather || !Array.isArray(weatherRows) || !weatherRows.length) {
      return null;
    }
    const { highRows, heatRows } = normalizeSeason(house.id, rawDays, seasonRows);
    const whole = heatRows.filter(r => isWholeDay(r, today));
    if (!whole.length) {
      return null;
    }
    const newest = whole[whole.length - 1];
    const before = addDays(newest.date, 1);
    const highModel = C.climateModel(highRows, house.id, 'high', before);
    const rawHeatModel = C.climateModel(heatRows, house.id, 'heat', before);

    const heatRef = rawHeatModel.last
      ? heatRows.find(r => Math.round(Date.parse(r.date) / DAY_MS) === rawHeatModel.last.day) || newest
      : newest;
    const spChanged = setPointChanged(house, heatRef);
    const heatModel = spChanged ? null : rawHeatModel;

    if (!highModel.usable && !(heatModel && heatModel.usable)) {
      return null;
    }

    const readMs = Date.parse(weather.readAt);
    const madeMs = Date.parse(weather.madeAt);
    const fetchedMs = finite(weatherAt) && weatherAt > 0 ? weatherAt : nowMs;
    const received = finite(readMs)
      ? (readMs > nowMs && readMs - nowMs < 5 * 60000 ? nowMs : readMs)
      : fetchedMs;
    const issued = finite(madeMs)
      ? (madeMs > received && madeMs - received < 5 * 60000 ? received : madeMs)
      : received;

    const startDate = weatherStartDate(today, nowMs);
    const setPoints = {};
    if (!spChanged && finite(heatRef.sp)) {
      for (let i = 0; i < 7; i++) {
        setPoints[addDays(startDate, i)] = heatRef.sp;
      }
    }

    const coming = C.houseWeather({
      house: house.id,
      hours: weatherRows,
      date: startDate,
      received,
      issued,
      asOf: nowMs,
      setPoints,
      zone: ZONE
    });
    if (!coming.length) {
      return null;
    }

    const models = { high: highModel };
    if (heatModel) {
      models.heat = heatModel;
    }
    const readings = F.climateReadings({
      house: house.id,
      window: 'forecast',
      rows: coming,
      models,
      basis: 'Houses weather and season record',
      houses: savedHouses
    });
    const stress = readings.find(r => r.id === 'stress');
    const gas = readings.find(r => r.id === 'gas');
    if (!stress || !gas) {
      return null;
    }

    const highPts = new Map(stress.chart.points.map(p => [p.date, p.value]));
    const heatPts = new Map(gas.chart.points.map(p => [p.date, p.value]));
    const atLeastSet = new Set(stress.chart.atLeast || []);
    if (!highPts.size && !heatPts.size) {
      return null;
    }

    // If heat could not be totalled only because trailing day(s) lie beyond the 7-day horizon ("too far off"),
    // ask farmcore.js itself for the total and dollar cost over the in-horizon days.
    let gasSum = gas;
    let heatSpanDays = coming.length;
    if (!spChanged && gas.figure.value === null && heatModel && heatModel.usable) {
      const inHorizon = coming.filter(d => C.climateSkill(heatModel, d));
      if (inHorizon.length > 0 && inHorizon.length < coming.length) {
        const sub = F.climateReadings({
          house: house.id,
          window: 'forecast',
          rows: inHorizon,
          models: { heat: heatModel },
          basis: 'Houses weather and season record',
          houses: savedHouses
        });
        const subGas = sub.find(r => r.id === 'gas');
        if (subGas && finite(subGas.figure.value)) {
          gasSum = subGas;
          heatSpanDays = inHorizon.length;
        }
      }
    }

    const days = coming.map(d => {
      const hi = highPts.has(d.date) ? highPts.get(d.date) : null;
      const he = !spChanged && heatPts.has(d.date) ? heatPts.get(d.date) : null;
      const skHi = highModel.usable ? C.climateSkill(highModel, d) : null;
      const skHe = heatModel && heatModel.usable ? C.climateSkill(heatModel, d) : null;
      let highWhy = null;
      if (hi === null) {
        if (!highModel.usable) {
          highWhy = 'skill';
        } else if (!skHi) {
          highWhy = 'far';
        } else if (!skHi.beats) {
          highWhy = 'skill';
        } else {
          highWhy = 'untested';
        }
      }
      let heatWhy = null;
      if (he === null) {
        if (spChanged) {
          heatWhy = 'sp';
        } else if (!heatModel || !heatModel.usable) {
          heatWhy = 'skill';
        } else if (!skHe) {
          heatWhy = 'far';
        } else if (!skHe.beats) {
          heatWhy = 'skill';
        } else {
          heatWhy = 'untested';
        }
      }
      return {
        date: d.date,
        omax: d.omax,
        hi,
        he,
        atLeast: atLeastSet.has(d.date),
        eHi: hi !== null && skHi && finite(skHi.mae) ? skHi.mae : null,
        eHe: he !== null && skHe && finite(skHe.mae) ? skHe.mae : null,
        highWhy,
        heatWhy
      };
    });

    const singleDoor = house.id === 'glass' || (Array.isArray(house.plan && house.plan.doors) && house.plan.doors.length === 1);
    const noGasRate = house.id === 'glass' || !house.gas;
    const unpricedFuel = Boolean(house.gas && !finite(house.gas.dollarsPerTherm));

    return {
      house,
      today,
      madeAt: finite(madeMs) ? madeMs : received,
      newestDate: newest.date,
      days,
      stress,
      gas,
      gasSum,
      heatSpanDays,
      spChanged,
      singleDoor,
      noGasRate,
      unpricedFuel
    };
  }

  /** Choose the grower-facing sentence, action pill, and explanatory foot from the computed model. */
  function wordsOf(m) {
    const days = m.days;
    const hotDays = days.filter(d => d.hi !== null && d.hi >= 90);
    const calledHigh = days.filter(d => d.hi !== null);
    const uncalledHigh = days.filter(d => d.hi === null);
    const atLeastDays = days.filter(d => d.atLeast);
    const peakHi = calledHigh.length ? Math.max(...calledHigh.map(d => d.hi)) : null;
    const minOmax = Math.min(...days.map(d => d.omax));
    const isHot = hotDays.length > 0;

    // 1. Lead sentence
    let sentence = '';
    if (isHot) {
      const extra = atLeastDays.length
        ? ', and ' + dateSpan(atLeastDays.map(d => d.date)) + ' could go well past it.'
        : ', up to ' + Math.round(peakHi) + ' °F.';
      const hotPrefix = hotDays.length === calledHigh.length &&
        hotDays.every((d, idx) => days[idx] === d);
      if (hotDays.length === days.length) {
        sentence = 'Over 90 °F every day' + (atLeastDays.length ? extra : ', up to ' + Math.round(peakHi) + ' °F.');
      } else if (hotPrefix && hotDays.length > 1) {
        sentence = 'Over 90 °F for the next ' + hotDays.length + ' days' + extra;
      } else if (hotDays.length === 1) {
        sentence = 'Over 90 °F on ' + fullDate(hotDays[0].date) + extra;
      } else if (hotDays.length === calledHigh.length && uncalledHigh.length > 0) {
        sentence = 'Over 90 °F on ' + dateSpan(hotDays.map(d => d.date)) + extra;
      } else {
        sentence = 'Over 90 °F on ' + hotDays.length + ' of ' + days.length + ' days' + extra;
      }
    } else if (m.spChanged) {
      sentence = peakHi !== null
        ? 'Highs up to ' + Math.round(peakHi) + ' °F; Heat 1 hours are not said.'
        : 'Heat 1 hours are not said because the set point has just changed.';
    } else if (finite(m.gasSum.figure.value)) {
      const hVal = m.gasSum.figure.value;
      const span = m.heatSpanDays < days.length ? ' over the next ' + m.heatSpanDays + ' days' : '';
      const mild = peakHi !== null && peakHi >= 74 && minOmax >= 55;
      let cost = '';
      if (hVal >= 0.05) {
        if (finite(m.gasSum.chart.estimatedDollars)) {
          cost = ', ' + dollars(m.gasSum.chart.estimatedDollars);
        } else if (m.noGasRate) {
          cost = '; its gas is not known';
        } else if (m.unpricedFuel) {
          cost = '; fuel price not known';
        }
      } else if (m.noGasRate) {
        cost = '; its gas is not known';
      }
      if (hVal < 0.05) {
        sentence = (mild ? 'Mild days, and no' : 'No') + ' Heat 1 expected' + span + cost + '.';
      } else {
        const rounded = Math.round(hVal);
        const hWord = hVal < 1
          ? hVal.toFixed(1) + ' hours of heat'
          : rounded + (rounded === 1 ? ' hour of heat' : ' hours of heat');
        sentence = (mild ? 'Mild days, and about ' : 'About ') + hWord + span + cost + '.';
      }
    } else {
      sentence = peakHi !== null
        ? 'Highs up to ' + Math.round(peakHi) + ' °F; Heat 1 hours can’t be totalled for the week.'
        : 'Some days in the coming week can’t be called.';
    }

    // 2. Action pill (never says "Shade on"; an uncalled day >= 75 °F outside is never an all-clear)
    let action = 'No change needed';
    let actionKind = 'ok';
    if (m.stress.action || isHot) {
      action = m.singleDoor ? 'Door open by 9 am' : 'Doors open by 9 am';
      actionKind = 'act';
    } else if (uncalledHigh.length > 0) {
      const allCoolOutside = uncalledHigh.every(d => finite(d.omax) && d.omax < 75);
      if (!allCoolOutside) {
        const warmUncalled = uncalledHigh.filter(d => !finite(d.omax) || d.omax >= 75);
        action = 'Check ' + dateSpan(warmUncalled.map(d => d.date)) + ' closer to the day';
        actionKind = 'warn';
      }
    }

    // 3. Foot: usual error for nearest and farthest called days + forecast error + context notes
    const tomorrow = addDays(m.today, 1);
    const whenDay = iso => (iso === tomorrow ? 'tomorrow' : 'on ' + longWeekday(iso));
    const footParts = [];
    const hiErr = days.filter(d => d.hi !== null && finite(d.eHi));
    const heErr = !m.spChanged ? days.filter(d => d.he !== null && finite(d.eHe)) : [];
    if (hiErr.length) {
      const first = hiErr[0];
      const last = hiErr[hiErr.length - 1];
      let errLine = 'Usual error: ' + first.eHi.toFixed(1) + ' °F ' + whenDay(first.date);
      if (last !== first) {
        errLine += ', ' + last.eHi.toFixed(1) + ' °F ' + whenDay(last.date);
      }
      if (heErr.length) {
        const hf = heErr[0];
        const hl = heErr[heErr.length - 1];
        errLine += ' for the high; ' + hf.eHe.toFixed(1) + ' h a day ' + whenDay(hf.date);
        if (hl !== hf) {
          errLine += ', ' + hl.eHe.toFixed(1) + ' h a day ' + whenDay(hl.date);
        }
        errLine += ' for Heat 1';
      }
      errLine += ', plus whatever the forecast itself misses.';
      footParts.push(errLine);
    } else if (heErr.length) {
      const hf = heErr[0];
      const hl = heErr[heErr.length - 1];
      let errLine = 'Usual error: ' + hf.eHe.toFixed(1) + ' h a day ' + whenDay(hf.date);
      if (hl !== hf) {
        errLine += ', ' + hl.eHe.toFixed(1) + ' h a day ' + whenDay(hl.date);
      }
      errLine += ' for Heat 1, plus whatever the forecast itself misses.';
      footParts.push(errLine);
    }
    if (m.spChanged) {
      footParts.push('The set point has just changed, so Heat 1 hours are not said.');
    }
    if (atLeastDays.length) {
      footParts.push('“Over”, or + on a phone, marks days hotter outside than any this house has been tested on.');
    }
    if (m.noGasRate && !m.spChanged && days.some(d => d.he !== null)) {
      footParts.push('Its gas is not known, so Heat 1 has hours and no cost.');
    } else if (m.unpricedFuel && !m.spChanged && days.some(d => d.he !== null)) {
      footParts.push('The price of this heater’s fuel is not known, so Heat 1 has hours and no cost.');
    }
    if (uncalledHigh.some(d => d.highWhy === 'far')) {
      footParts.push('Days more than 7 days past the newest full summary are too far off to call.');
    }
    footParts.push('Humidity inside isn’t forecast: it did no better than yesterday’s.');

    return {
      isHot,
      sentence,
      action,
      actionKind,
      foot: footParts.join(' ')
    };
  }

  /** Compute a clean 10 °F scale [lo, hi] from the week's own figures. */
  function scaleOf(days) {
    const vals = [];
    let maxAtLeast = -Infinity;
    for (const d of days) {
      if (finite(d.omax)) {
        vals.push(d.omax);
      }
      if (finite(d.hi)) {
        if (d.atLeast) {
          vals.push(d.hi, d.hi + 8);
          maxAtLeast = Math.max(maxAtLeast, d.hi);
        } else {
          const e = finite(d.eHi) ? d.eHi : 0;
          vals.push(d.hi - e, d.hi + e);
        }
      }
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    let lo = Math.floor(rawMin / 10) * 10;
    let hi = Math.ceil(rawMax / 10) * 10;
    if (days.some(d => d.hi !== null && d.hi >= 90) && hi <= 90) {
      hi = 100;
    }
    if (Number.isFinite(maxAtLeast)) {
      hi = Math.max(hi, Math.ceil((maxAtLeast + 8) / 10) * 10);
    }
    while (hi - lo < 30) {
      if (lo > 0) {
        lo -= 10;
      } else {
        hi += 10;
      }
    }
    const ticks = [];
    for (let t = lo; t <= hi; t += 10) {
      ticks.push(t);
    }
    return { lo, hi, ticks, showHotZone: hi > 90 };
  }

  /** Shift a text baseline away from any horizontal gridline (and optional blocked y-intervals) so labels never touch lines. */
  function clearBaseline(ty, fs, gridYs, minY, maxY, preferDir, blocked, extraBelow) {
    const topOff = fs * 0.96;
    const botOff = fs * 0.28 + (extraBelow || 0);
    const linePad = 1.5;
    const blockPad = 0.5;
    const hits = y => {
      const la = y - topOff - linePad;
      const lb = y + botOff + linePad;
      for (const gy of gridYs) {
        if (gy >= la && gy <= lb) {
          return true;
        }
      }
      if (blocked) {
        const ba0 = y - topOff - blockPad;
        const bb0 = y + botOff + blockPad;
        for (const [ba, bb] of blocked) {
          if (bb0 >= ba && ba0 <= bb) {
            return true;
          }
        }
      }
      return false;
    };
    let best = Math.min(maxY, Math.max(minY, ty));
    if (!hits(best)) {
      return best;
    }
    for (let step = 1; step <= 64; step++) {
      const first = best + preferDir * step;
      if (first >= minY && first <= maxY && !hits(first)) {
        return first;
      }
      const second = best - preferDir * step;
      if (second >= minY && second <= maxY && !hits(second)) {
        return second;
      }
    }
    return best;
  }

  function sv(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v != null) {
        node.setAttribute(k, String(v));
      }
    }
    if (parent) {
      parent.appendChild(node);
    }
    return node;
  }

  const SMALL = 13;   // the smallest letter of the new look (css/parts.css), which every label of this chart is
  function svgText(parent, x, y, text, opts) {
    const o = opts || {};
    const node = sv('text', {
      x: Number(x).toFixed(1),
      y: Number(y).toFixed(1),
      'font-size': o.size || SMALL,
      fill: o.fill || COLOR.soft,
      'text-anchor': o.anchor || 'middle',
      'font-weight': o.weight || 500,
      class: o.cls || null
    }, parent);
    if (o.halo) {
      node.setAttribute('paint-order', 'stroke');
      node.setAttribute('stroke', o.halo);
      node.setAttribute('stroke-width', '4');
      node.setAttribute('stroke-linejoin', 'round');
    }
    if (text != null) {
      node.textContent = text;
    }
    return node;
  }

  function reasonLabel(why, compact) {
    if (why === 'far') {
      return compact ? ['too far', 'off'] : ['too far off'];
    }
    if (why === 'untested') {
      return compact ? ['not', 'tested'] : ['not tested'];
    }
    return compact ? ['not', 'called'] : ['not called'];
  }

  function heatValueText(d, compact) {
    if (finite(d.he)) {
      if (d.he === 0) {
        return '0 h';
      }
      return (d.he < 10 ? d.he.toFixed(1) : String(Math.round(d.he))) + ' h';
    }
    if (compact) {
      return '–';
    }
    if (d.heatWhy === 'far') {
      return 'too far off';
    }
    if (d.heatWhy === 'untested') {
      return 'not tested';
    }
    return 'not called';
  }

  function drawChart(box, m) {
    const width = Math.max(280, Math.round(box.clientWidth || 640));
    const compact = width < 480;
    const days = m.days;
    const n = days.length;
    const L = compact ? 36 : 42;
    const R = 8;
    const T = 30;
    const plotH = compact ? 180 : 196;
    const belowPlot = 24;
    const yDay = T + plotH + belowPlot + 12;
    const yDate = yDay + 18;
    const yDiv = yDate + 12;
    const yHeatHead = yDiv + 20;
    const yHeatVal = yHeatHead + 24;
    const H = yHeatVal + 10;

    const scale = scaleOf(days);
    const yOf = t => T + plotH * (scale.hi - t) / (scale.hi - scale.lo);
    const gridYs = scale.ticks.map(yOf);
    const y90 = scale.showHotZone ? yOf(90) : -Infinity;
    const haloAt = y => (scale.showHotZone && y < y90 ? COLOR.hotZone : '#ffffff');

    const slot = (width - L - R) / n;
    const barW = Math.min(Math.max(20, slot * 0.54), 56);
    const wideLabels = slot >= 76;

    const svg = sv('svg', {
      class: 'cw-svg',
      viewBox: '0 0 ' + width + ' ' + H,
      role: 'img',
      'aria-label': 'Expected high inside and Heat 1 hours each day for ' + m.house.name
    });

    // Zone over 90 °F only when the scale reaches past 90 °F
    if (scale.showHotZone) {
      const zoneBottom = yOf(Math.max(scale.lo, 90));
      sv('rect', {
        x: L,
        y: yOf(scale.hi),
        width: width - L - R,
        height: Math.max(0, zoneBottom - yOf(scale.hi)),
        rx: 8,
        fill: COLOR.hotZone
      }, svg);
    }

    // Solid horizontal gridlines and y-axis labels (no dotted or dashed lines anywhere)
    for (const t of scale.ticks) {
      const gy = yOf(t);
      const isHotLine = scale.showHotZone && t === 90;
      sv('line', {
        x1: L,
        x2: width - R,
        y1: gy.toFixed(1),
        y2: gy.toFixed(1),
        stroke: isHotLine ? COLOR.hot : COLOR.grid,
        'stroke-width': isHotLine ? 1.5 : 1
      }, svg);
      svgText(svg, L - 6, gy + 3.5, t + '°', {
        anchor: 'end',
        size: SMALL,
        fill: isHotLine ? COLOR.hot : COLOR.soft,
        weight: isHotLine ? 600 : 500
      });
    }

    const hiFs = SMALL;
    const outFs = SMALL;
    const noteFs = SMALL;

    days.forEach((d, i) => {
      const cx = L + i * slot + slot / 2;
      const blocked = [];

      if (d.hi !== null) {
        const col = d.hi >= 90 || d.atLeast ? COLOR.hot : COLOR.green;
        const yHi = yOf(d.hi);
        let topMarkY = yHi;
        if (d.atLeast) {
          const arrowH = Math.max(22, Math.min(36, yHi - T - 8));
          const tipY = Math.max(T + 4, yHi - arrowH);
          const shoulderY = Math.min(yHi, tipY + 9);
          const x0 = cx - barW / 2;
          const x1 = cx + barW / 2;
          sv('path', {
            d: 'M' + x0.toFixed(1) + ' ' + yHi.toFixed(1) +
              'V' + shoulderY.toFixed(1) +
              'L' + cx.toFixed(1) + ' ' + tipY.toFixed(1) +
              'L' + x1.toFixed(1) + ' ' + shoulderY.toFixed(1) +
              'V' + yHi.toFixed(1) + 'Z',
            fill: COLOR.hotArrow
          }, svg);
          topMarkY = tipY;
          blocked.push([tipY, yHi + 2]);
        } else {
          const e = finite(d.eHi) ? d.eHi : 0;
          const yTop = yOf(d.hi + e);
          const yBot = yOf(d.hi - e);
          sv('rect', {
            x: (cx - barW / 2).toFixed(1),
            y: yTop.toFixed(1),
            width: barW.toFixed(1),
            height: Math.max(4, yBot - yTop).toFixed(1),
            rx: 7,
            fill: d.hi >= 90 ? COLOR.hotBand : COLOR.greenBand
          }, svg);
          topMarkY = yTop;
          blocked.push([yTop, yBot]);
        }
        sv('rect', {
          x: (cx - barW / 2).toFixed(1),
          y: (yHi - 2).toFixed(1),
          width: barW.toFixed(1),
          height: 4,
          rx: 2,
          fill: col
        }, svg);

        const labelText = d.atLeast
          ? (wideLabels ? 'over ' + Math.round(d.hi) + '°' : Math.round(d.hi) + '°+')
          : Math.round(d.hi) + '°';
        const hiLabelY = clearBaseline(topMarkY - 4, hiFs, gridYs, hiFs + 1, T + plotH - 4, -1, blocked);
        svgText(svg, cx, hiLabelY, labelText, {
          size: hiFs,
          fill: col,
          weight: 700,
          halo: haloAt(hiLabelY - hiFs * 0.4)
        });
        blocked.push([yHi - 4, yHi + 4], [hiLabelY - hiFs - 2, hiLabelY + 4]);
      }

      // Outside high bar and label (shown on every day, including uncalled days)
      if (finite(d.omax)) {
        const yOut = yOf(d.omax);
        const insideBand = d.hi !== null && !d.atLeast && finite(d.eHi) && d.omax >= d.hi - d.eHi && d.omax <= d.hi + d.eHi;
        sv('rect', {
          x: (cx - 7).toFixed(1),
          y: (yOut - 1.5).toFixed(1),
          width: 14,
          height: 3,
          rx: 1.5,
          fill: insideBand ? COLOR.outBarInBand : COLOR.outBar
        }, svg);
        const outBlocked = d.hi !== null
          ? [[yOut - 4, yOut + 3], ...blocked.slice(-2)]
          : [[yOut - 4, yOut + 3]];
        const outY = clearBaseline(yOut + outFs + 4, outFs, gridYs, T + 12, yDay - 14, 1, outBlocked);
        svgText(svg, cx, outY, Math.round(d.omax) + '°', {
          size: outFs,
          fill: COLOR.soft,
          weight: 500,
          halo: haloAt(outY - outFs * 0.4)
        });
        blocked.push([yOut - 4, outY + 4]);
      }

      // Uncalled day: "too far off" / "not tested" / "not called" in place of the figure, never drawn as 0
      if (d.hi === null) {
        const lines = reasonLabel(d.highWhy, !wideLabels);
        const lineH = 16;
        const extraBelow = (lines.length - 1) * lineH;
        const blockH = lines.length * lineH;
        const yOut = finite(d.omax) ? yOf(d.omax) : T + plotH * 0.7;
        const preferAbove = yOut - T >= blockH + 22;
        const startY = preferAbove
          ? Math.min(yOut - blockH - 12, T + plotH * 0.42)
          : Math.min(yDay - blockH - 12, yOut + 34);
        const baseY = clearBaseline(
          startY,
          noteFs,
          gridYs,
          T + noteFs + 4,
          yDay - 14 - extraBelow,
          preferAbove ? -1 : 1,
          blocked,
          extraBelow
        );
        const tNode = svgText(svg, cx, baseY, null, {
          size: noteFs,
          fill: COLOR.soft,
          weight: 600,
          halo: haloAt(baseY - noteFs * 0.3)
        });
        lines.forEach((line, idx) => {
          const span = sv('tspan', {
            x: cx.toFixed(1),
            dy: idx ? String(lineH) : '0'
          }, tNode);
          span.textContent = line;
        });
      }

      // Day of week and date
      svgText(svg, cx, yDay, shortWeekday(d.date), { size: SMALL, fill: COLOR.ink, weight: 600 });
      svgText(svg, cx, yDate, shortDate(d.date), { size: outFs, fill: COLOR.soft, weight: 500 });
    });

    // Divider and Heat 1 row: heading on its own clear line well above the daily figures
    sv('line', {
      x1: 0,
      x2: width - R,
      y1: yDiv.toFixed(1),
      y2: yDiv.toFixed(1),
      stroke: COLOR.grid,
      'stroke-width': 1
    }, svg);
    svgText(svg, 0, yHeatHead, 'Heat 1, hours a day', {
      anchor: 'start',
      size: SMALL,
      fill: COLOR.soft,
      weight: 600
    });

    if (m.spChanged) {
      svgText(svg, 0, yHeatVal, 'Not said', {
        anchor: 'start',
        size: SMALL,
        fill: COLOR.soft,
        weight: 600
      });
    } else {
      days.forEach((d, i) => {
        const cx = L + i * slot + slot / 2;
        const val = heatValueText(d, !wideLabels);
        const known = finite(d.he);
        svgText(svg, cx, yHeatVal, val, {
          size: SMALL,
          fill: known ? COLOR.ink : COLOR.soft,
          weight: known ? 700 : 500
        });
      });
    }

    box.textContent = '';
    box.appendChild(svg);
  }

  function start({ ask, weather, weatherRows, weatherAt, saved }) {
    const C = root.LRFClimate;
    const F = root.LRFCore;
    const CS = root.LRFClimateSeason;
    let gen = 0;
    const cache = {};
    let active = null;

    function render(host, house) {
      const today = farmDateOf(Date.now());
      const entry = cache[house.id];
      if (!entry || entry.day !== today || entry.status !== 'ready') {
        host.hidden = true;
        return;
      }
      const model = compute({
        house,
        rawDays: entry.days,
        weather: weather(),
        weatherRows: weatherRows(),
        weatherAt: weatherAt(),
        savedHouses: saved(),
        nowMs: Date.now(),
        today,
        C,
        F,
        seasonRows: CS.seasonRows
      });
      if (!model) {
        host.hidden = true;
        return;
      }
      const w = wordsOf(model);
      const made = formatMadeAt(model.madeAt);
      const key = JSON.stringify([
        model.house.id,
        made,
        w,
        model.days,
        model.spChanged
      ]);
      host.hidden = false;
      if (host._cwKey !== key) {
        host._cwKey = key;
        host._cwModel = model;
        host.innerHTML =
          '<header class="cl-panel-h cw-head"><h4>Coming week</h4>' +
          (made ? '<small>' + nb('· ' + made) + '</small>' : '') +
          '</header>' +
          '<p class="cw-say">' + nb(w.sentence) + '</p>' +
          '<div class="cw-act-row"><span class="cw-act ' + w.actionKind + '">' + nb(w.action) + '</span></div>' +
          '<p class="cw-key"><b class="' + (w.isHot ? 'hot' : 'ok') + '">High inside</b>, with its usual error shaded · <b class="out">high outside</b></p>' +
          '<div class="cw-chart"></div>' +
          '<p class="cw-foot">' + nb(w.foot) + '</p>';
      } else {
        host._cwModel = model;
      }
      const chartBox = host.querySelector('.cw-chart');
      if (chartBox) {
        drawChart(chartBox, model);
      }
    }

    function mount(host, house) {
      if (!host) {
        return;
      }
      if (!house || !HOUSES.includes(house.id) || !C || !F || !CS) {
        host.hidden = true;
        return;
      }
      active = { host, house };
      const w = weather();
      const rows = weatherRows();
      if (!w || !Array.isArray(rows) || !rows.length) {
        host.hidden = true;
        return;
      }
      const today = farmDateOf(Date.now());
      const entry = cache[house.id];
      if (entry && entry.day === today) {
        if (entry.status === 'ready') {
          render(host, house);
        } else {
          host.hidden = true;
        }
        return;
      }
      host.hidden = true;
      const mine = gen;
      const from = addDays(today, -364);
      const record = { day: today, status: 'loading', days: [] };
      cache[house.id] = record;
      ask('/houses/season?house=' + encodeURIComponent(house.id) + '&from=' + from + '&to=' + today)
        .then(answer => {
          if (mine !== gen || cache[house.id] !== record) {
            return;
          }
          record.status = 'ready';
          record.days = Array.isArray(answer && answer.days) ? answer.days : [];
          // the page may have been drawn again meanwhile, with a new box in place of the one that asked
          if (active && active.house.id === house.id && active.host.isConnected) {
            render(active.host, active.house);
          }
        })
        .catch(error => {
          if (mine !== gen || cache[house.id] !== record) {
            return;
          }
          record.status = error && error.status === 404 ? 'missing' : 'failed';
          if (active && active.host === host) {
            host.hidden = true;
          }
        });
    }

    function draw(host, house) {
      if (!host || host.hidden || !host._cwModel) {
        return;
      }
      if (house && host._cwModel.house.id !== house.id) {
        return;
      }
      const chartBox = host.querySelector('.cw-chart');
      if (chartBox) {
        drawChart(chartBox, host._cwModel);
      }
    }

    function forget() {
      gen += 1;
      for (const id of Object.keys(cache)) {
        delete cache[id];
      }
      active = null;
    }

    return { mount, draw, forget };
  }

  const api = { start, compute, wordsOf, scaleOf };
  root.LRFClimateWeek = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
