/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — Soil meters: meter card, March To do, and meter scale sheet (#861).
 * Draws the meter card in % of usable water, the March To do ("Mark full and refill point", House A first),
 * and the meter's own scale sheet as a tank (rounds 18–21, STYLE.md, js/watercharts.js).
 * Reads % of usable water and mark bands through one seam (readMeterScale / applyMeterMark) so #801's
 * rule drops in without putting any rule arithmetic in the screen.
 */
(function (root) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MONTHS_FULL = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const MONTH_SHORT_MAP = {
    Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April',
    Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September',
    Sept: 'September', Oct: 'October', Nov: 'November', Dec: 'December'
  };
  const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const SPOT_ORDER = { door: 0, middle: 1, back: 2 };
  const STEPS = [
    ['Soak the bed', 'water it through the evening before'],
    ['Next morning: Mark full', 'its reading becomes the top of Ideal'],
    ['First hot day: Mark refill point', 'leaves droop at midday, recover by evening']
  ];

  let defsSeq = 0;
  let dialogSeq = 0;
  let activeDialog = null;
  let activeReturnFn = null;

  function wc() {
    return root.LRFWaterCharts || {};
  }

  function colors() {
    const base = wc().COLORS || {};
    return {
      ink: base.ink || '#13241c',
      soft: base.soft || '#5d6c64',
      mute: base.mute || '#66756d',
      line: base.line || '#d9e2dc',
      rowPale: base.rowPale || '#eef2ef',
      green: base.green || '#15803d',
      greenPale: base.greenPale || '#e3f1e7',
      dry: base.dry || '#b4471a',
      near: base.near || '#a8650f',
      ideal: base.ideal || '#15803d',
      wet: base.wet || '#1f5a99',
      steer: base.steer || '#6b4fa0',
      run: base.run || '#3f7fc0',
      runDeep: base.runDeep || '#1d4f8a',
      refillLine: base.refillLine || '#9a4b12',
      refillInk: base.refillInk || '#7a3e0c',
      ec: '#5b4a8a',
      temp: '#b0632a',
      tankEdge: '#9fb3bf',
      tankPaleLine: '#c3ccc6',
      tankPaleEdge: '#d3dbd6',
      tankPaleText: '#7d8c84',
      tankWet: '#e4eef9',
      tankIdeal: '#e3f1e7',
      tankNear: '#f4ecd3',
      tankDry: '#f3d6b4',
      plotBg: '#f6f8f7'
    };
  }

  function n1(value) {
    return Number(value).toFixed(1);
  }

  function clamp(value, lo, hi) {
    return Math.min(hi, Math.max(lo, value));
  }

  function finite(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function numOrNull(value) {
    if (value == null || value === '') {
      return null;
    }
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text != null) {
      node.textContent = String(text);
    }
    return node;
  }

  function sv(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      const entries = Object.entries(attrs);
      for (let i = 0; i < entries.length; i++) {
        const key = entries[i][0];
        const value = entries[i][1];
        if (value == null || value === false) {
          continue;
        }
        node.setAttribute(key, String(value));
      }
    }
    if (parent) {
      parent.appendChild(node);
    }
    return node;
  }

  function svgText(parent, x, y, text, opts) {
    const o = opts || {};
    const node = sv('text', {
      x: n1(x),
      y: n1(y),
      fill: o.fill || colors().mute,
      'text-anchor': o.anchor || 'start',
      'font-weight': o.weight || 400,
      opacity: o.opacity
    }, parent);
    node.setAttribute('font-size', String(o.size || 11));
    node.setAttribute('font-family', 'Instrument Sans, system-ui, -apple-system, sans-serif');
    if (text != null) {
      node.textContent = String(text);
    }
    return node;
  }

  function svgRect(parent, x, y, width, height, opts) {
    const o = opts || {};
    return sv('rect', {
      x: n1(x),
      y: n1(y),
      width: n1(Math.max(0, width)),
      height: n1(Math.max(0, height)),
      rx: o.rx != null ? n1(o.rx) : null,
      fill: o.fill || 'none',
      stroke: o.stroke || null,
      'stroke-width': o.strokeWidth != null ? n1(o.strokeWidth) : null,
      opacity: o.opacity
    }, parent);
  }

  function svgPath(parent, d, opts) {
    const o = opts || {};
    if (!d) {
      return null;
    }
    return sv('path', {
      d: d,
      fill: o.fill || 'none',
      stroke: o.stroke || null,
      'stroke-width': o.strokeWidth != null ? n1(o.strokeWidth) : null,
      'stroke-linecap': o.linecap || 'round',
      'stroke-linejoin': 'round',
      opacity: o.opacity
    }, parent);
  }

  function svgCircle(parent, cx, cy, r, opts) {
    const o = opts || {};
    return sv('circle', {
      cx: n1(cx),
      cy: n1(cy),
      r: n1(r),
      fill: o.fill || '#ffffff',
      stroke: o.stroke || null,
      'stroke-width': o.strokeWidth != null ? n1(o.strokeWidth) : null,
      opacity: o.opacity
    }, parent);
  }

  function textW(text, size, weight) {
    const str = String(text || '');
    const fs = Number(size) || 11;
    const bold = Number(weight) >= 700 ? 1.03 : 0.97;
    let units = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if ('ilI1|.,:;\'’! '.includes(ch)) {
        units += 0.32;
      } else if ('mwMW%×—–'.includes(ch)) {
        units += 0.84;
      } else if (ch >= 'A' && ch <= 'Z') {
        units += 0.66;
      } else {
        units += 0.56;
      }
    }
    return units * fs * bold;
  }

  function expandShortMonths(str) {
    return String(str || '').replace(/\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)\b\.?(?=\s+\d)/g, function (m) {
      return MONTH_SHORT_MAP[m.replace('.', '')] || m;
    });
  }

  function formatFullDate(raw) {
    if (!raw) {
      return '';
    }
    if (typeof raw === 'string' && !/^\d{4}-\d{2}-\d{2}/.test(raw.trim())) {
      return expandShortMonths(raw.trim());
    }
    const isoDate = typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())
      ? raw.trim() + 'T12:00:00'
      : raw;
    const dt = new Date(isoDate);
    if (!Number.isFinite(dt.getTime())) {
      return expandShortMonths(String(raw));
    }
    return MONTHS_FULL[dt.getMonth()] + ' ' + dt.getDate();
  }

  function formatClockTime(raw) {
    if (!raw) {
      return '';
    }
    const fmt = wc().formatTime || function (t) {
      return String(t || '').replace(/:00(\s*(?:am|pm))\b/gi, '$1').trim();
    };
    if (typeof raw === 'string' && !/^\d{4}-\d{2}-\d{2}/.test(raw.trim()) && !/^\d+$/.test(raw.trim())) {
      return fmt(raw.trim());
    }
    const dt = new Date(raw);
    if (!Number.isFinite(dt.getTime())) {
      return fmt(String(raw));
    }
    const hrs = dt.getHours();
    const mins = dt.getMinutes();
    const suffix = hrs >= 12 ? 'pm' : 'am';
    const h12 = hrs % 12 === 0 ? 12 : hrs % 12;
    const minStr = mins === 0 ? '' : ':' + String(mins).padStart(2, '0');
    return h12 + minStr + ' ' + suffix;
  }

  function formatRangeSpan(points, rangeKey) {
    if (!points || !points.length) {
      return rangeKey === '24h' ? 'Last 24 hours' : rangeKey === 'season' ? 'Season' : '7 days';
    }
    const first = points[0];
    const last = points[points.length - 1];
    if (!finite(first.ms) || !finite(last.ms)) {
      return '';
    }
    const d0 = new Date(first.ms);
    if (rangeKey === '24h') {
      return formatClockTime(d0) + ' to now';
    }
    if (rangeKey === 'season') {
      return formatFullDate(d0) + ' to ' + formatFullDate(new Date(last.ms));
    }
    return DAYS_SHORT[d0.getDay()] + ' ' + formatFullDate(d0) + ' to now';
  }

  function rzStateFor(level, refill) {
    if (typeof wc().rzState === 'function') {
      return wc().rzState(level, refill);
    }
    const dry = finite(refill) ? refill : 50;
    if (level < dry) {
      return 'below';
    }
    if (level < dry + 8) {
      return 'near';
    }
    if (level >= 96) {
      return 'full';
    }
    return 'opt';
  }

  function rzMetaFor(state) {
    if (typeof wc().rzMeta === 'function') {
      return wc().rzMeta(state);
    }
    const c = colors();
    const map = {
      below: { word: 'Too dry', color: c.dry },
      near: { word: 'Getting dry', color: c.near },
      opt: { word: 'Ideal', color: c.ideal },
      full: { word: 'Too wet', color: c.wet }
    };
    return map[state] || map.opt;
  }

  function makeActionKey(spec) {
    if (typeof wc().actionKey === 'function') {
      return wc().actionKey(spec);
    }
    const s = spec || {};
    const kind = s.kind === 'secondary' ? 'secondary' : s.kind === 'approved' ? 'approved' : 'primary';
    const btn = el('button', 'wc-key wc-key--' + kind + (s.fullWidth ? ' wc-key--full' : ''), s.label || '');
    btn.type = 'button';
    btn.dataset.hook = 'wc-key';
    btn.dataset.kind = kind;
    if (s.disabled) {
      btn.disabled = true;
    }
    if (typeof s.onClick === 'function') {
      btn.addEventListener('click', s.onClick);
    }
    if (s.ariaLabel) {
      btn.setAttribute('aria-label', s.ariaLabel);
    }
    return btn;
  }

  /* ── Single #801 rule seam: reads % of usable water, bands, and mark state (no rule arithmetic here) ── */

  function readBandsFromRules(placement, ctx) {
    const E = root.LRFEquipment;
    if (E && typeof E.bandsFor === 'function' && placement) {
      try {
        return E.bandsFor(placement, ctx || {});
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  function readCoreMeterFromRules(placement, ctx) {
    if (!placement) {
      return null;
    }
    const FC = root.LRFCore;
    if (FC && typeof FC.meterReading === 'function') {
      try {
        const out = FC.meterReading(placement, ctx || {});
        if (out != null) {
          return out;
        }
      } catch (_) {
        return null;
      }
    }
    if (ctx && ctx.soilWaterResult && typeof ctx.soilWaterResult === 'object') {
      const sw = ctx.soilWaterResult;
      const list = Array.isArray(sw.meters) ? sw.meters : [];
      const hit = list.find(function (m) {
        return m && placement.id != null && (m.placementId === placement.id || m.id === placement.id);
      });
      return {
        bands: sw.bands || null,
        reading: hit || null
      };
    }
    return null;
  }

  /**
   * The one function through which the meter card, March To do and scale sheet read
   * % of usable water, band source ('meter' | 'table'), and full/refill mark state.
   * Never computes #801's formula in the screen; when #801 is not merged yet,
   * pctUsable stays null and bands stay estimated.
   */
  function readMeterScale(input) {
    const src = input || {};
    const placement = src.placement || null;
    const directScale = src.scale || null;
    const directReading = src.meterReading || (directScale && directScale.reading) || null;
    const equipBands = (directScale && directScale.equipBands) || readBandsFromRules(placement, src) || null;
    const coreOut = directReading
      ? { bands: (directScale && directScale.bands) || src.bands || null, reading: directReading }
      : readCoreMeterFromRules(placement, src);
    const coreBands = (directScale && directScale.bands) || src.bands || (coreOut && coreOut.bands) || null;
    const readingObj = directReading || (coreOut && coreOut.reading) || null;

    const marks = (directScale && directScale.marks) ||
      (equipBands && equipBands.marks) ||
      (coreBands && coreBands.marks) ||
      (placement && placement.marks) ||
      {};
    const fullMark = marks.full || null;
    const refillMark = marks.refill || null;

    const markedFull = Boolean(fullMark && numOrNull(fullMark.reading) != null);
    const markedRefill = Boolean(refillMark && numOrNull(refillMark.reading) != null);
    const marked = markedFull && markedRefill;
    const step = marked ? 2 : markedFull ? 1 : 0;

    const fullSensor = markedFull
      ? numOrNull(fullMark.reading)
      : numOrNull(
        (directScale && directScale.fullSensor) ??
        (coreBands && (coreBands.fullSensor ?? coreBands.tableFull)) ??
        (equipBands && (equipBands.fullSensor ?? equipBands.tableFull ?? equipBands.full))
      );
    const refillSensor = markedRefill
      ? numOrNull(refillMark.reading)
      : numOrNull(
        (directScale && directScale.refillSensor) ??
        (coreBands && (coreBands.refillSensor ?? coreBands.tableRefill)) ??
        (equipBands && (equipBands.refillSensor ?? equipBands.tableRefill ?? equipBands.refill))
      );

    const sensor = numOrNull(
      (readingObj && readingObj.sensor) ??
      (directScale && directScale.sensor) ??
      src.sensor
    );
    const pctUsable = numOrNull(
      (readingObj && readingObj.pctUsable) ??
      (directScale && directScale.pctUsable)
    );
    const refillPct = numOrNull(
      (coreBands && coreBands.refill) ??
      (directScale && directScale.refillPct)
    );
    const idealPct = Array.isArray(coreBands && coreBands.ideal)
      ? coreBands.ideal
      : (Array.isArray(directScale && directScale.idealPct) ? directScale.idealPct : null);

    const rawSource = (coreBands && coreBands.source) ||
      (equipBands && equipBands.source) ||
      (directScale && directScale.source) ||
      (marked && pctUsable != null ? 'meter' : 'table');
    const source = rawSource === 'meter' && marked ? 'meter' : 'table';
    const estimated = source !== 'meter';

    const rawState = (readingObj && readingObj.state) || (directScale && directScale.state) || null;
    const state = rawState || (pctUsable != null && refillPct != null ? rzStateFor(pctUsable, refillPct) : null);

    const fullAt = (fullMark && fullMark.at)
      ? formatFullDate(fullMark.at)
      : (directScale && directScale.fullAt ? formatFullDate(directScale.fullAt) : null);
    const refillAt = (refillMark && refillMark.at)
      ? formatFullDate(refillMark.at)
      : (directScale && directScale.refillAt ? formatFullDate(directScale.refillAt) : null);
    const markedOn = (coreBands && coreBands.markedOn)
      ? formatFullDate(coreBands.markedOn)
      : (equipBands && equipBands.markedOn)
        ? formatFullDate(equipBands.markedOn)
        : (refillAt || fullAt || null);

    const ruleReady = Boolean(
      pctUsable != null ||
      (root.LRFEquipment && typeof root.LRFEquipment.bandsFor === 'function') ||
      (directScale && directScale.ruleReady)
    );

    const outMarks = {};
    if (fullMark) {
      outMarks.full = fullMark;
    }
    if (refillMark) {
      outMarks.refill = refillMark;
    }

    return {
      source: source,
      estimated: estimated,
      marked: marked,
      markedFull: markedFull,
      markedRefill: markedRefill,
      step: step,
      pctUsable: pctUsable,
      state: state,
      refillPct: refillPct,
      idealPct: idealPct,
      sensor: sensor,
      fullSensor: fullSensor,
      refillSensor: refillSensor,
      fullAt: fullAt,
      refillAt: refillAt,
      markedOn: markedOn,
      marks: outMarks,
      ruleReady: ruleReady
    };
  }

  function canSaveMarks(opts) {
    if (opts && typeof opts.onMark === 'function') {
      return true;
    }
    const E = root.LRFEquipment;
    return Boolean(E && (typeof E.markMeter === 'function' || typeof E.markProbe === 'function'));
  }

  /**
   * The one seam for persisting "Mark full" and "Mark refill point".
   * Never writes unschematized fields into plan.lrfNext before #801 merges.
   */
  function applyMeterMark(placement, which, reading, at, opts) {
    const o = opts || {};
    const kind = which === 'refill' ? 'refill' : 'full';
    const val = numOrNull(reading);
    const stamp = at || new Date().toISOString();

    if (typeof o.onMark === 'function') {
      return o.onMark({ placement: placement, which: kind, reading: val, at: stamp });
    }
    if (val == null) {
      return {
        ok: false,
        message: 'Read the meter first so this mark has a sensor reading.'
      };
    }
    const E = root.LRFEquipment;
    const App = root.LRFApp;
    const markFn = E && (typeof E.markMeter === 'function' ? E.markMeter : typeof E.markProbe === 'function' ? E.markProbe : null);
    if (markFn && App && placement) {
      try {
        const book = App.state.plan?.lrfNext?.waterFeed || {};
        const res = markFn(book, placement.id, kind, { reading: val, at: stamp }, { plan: App.state.plan, now: Date.now() });
        const label = kind === 'full' ? 'Meter marked full' : 'Meter refill point marked';
        const saved = App.saveWaterFeed(res.book, label, res.undoBook);
        if (saved && root.LRFUI && typeof root.LRFUI.toast === 'function') {
          root.LRFUI.toast(label, { label: 'Undo', run: App.undo });
        }
        return { ok: Boolean(saved), message: saved ? label + ' at ' + Math.round(val) + '%.' : 'Could not save mark.' };
      } catch (ex) {
        return { ok: false, message: ex && ex.message ? ex.message : 'Could not save mark.' };
      }
    }
    return {
      ok: false,
      waitingOn: 801,
      message: 'Marking meters is not available yet. Bands stay estimated from the soil table.'
    };
  }

  /* ── Probe icon and mini tank gauge ── */

  function probeIconSvg(statusTone) {
    const c = colors();
    const dotColor = statusTone === 'ok' ? '#7ee0a1' : statusTone === 'low' ? '#f59e0b' : '#9aa8a0';
    const svg = sv('svg', {
      viewBox: '0 0 20 26',
      width: 20,
      height: 26,
      'aria-hidden': 'true',
      class: 'mc-probe-ico'
    });
    svgRect(svg, 3, 1, 14, 13, { rx: 4, fill: c.ink });
    svgRect(svg, 5.5, 14, 2.4, 11, { rx: 1.2, fill: c.tankPaleText });
    svgRect(svg, 12.1, 14, 2.4, 11, { rx: 1.2, fill: c.tankPaleText });
    svgCircle(svg, 10, 7.5, 2, { fill: dotColor });
    return svg;
  }

  function miniTankSvg(scale) {
    const c = colors();
    const s = scale || {};
    const rd = numOrNull(s.sensor);
    const full = numOrNull(s.fullSensor);
    const refill = numOrNull(s.refillSensor);
    const lo = Math.min(10, refill != null ? refill - 5 : 10, rd != null ? rd - 4 : 10);
    const hi = Math.max(35, full != null ? full + 6 : 35, rd != null ? rd + 4 : 35);
    const gTop = 3;
    const gH = 54;
    const yAt = function (v) {
      return gTop + gH - ((clamp(v, lo, hi) - lo) / Math.max(1, hi - lo)) * gH;
    };

    const svg = sv('svg', {
      viewBox: '0 0 28 60',
      width: 28,
      height: 60,
      'aria-hidden': 'true',
      class: 'mc-mini-tank'
    });
    svgRect(svg, 4, gTop, 20, gH, { rx: 7, fill: '#ffffff', stroke: c.tankEdge, strokeWidth: 1.6 });
    if (rd != null) {
      const wy = yAt(rd);
      svgRect(svg, 6.5, wy, 15, Math.max(2, gTop + gH - 2.5 - wy), { rx: 3, fill: c.run, opacity: 0.3 });
    }
    if (full != null) {
      svgRect(svg, 1, yAt(full) - 0.8, 26, 1.6, { fill: s.markedFull ? c.ink : c.tankPaleLine });
    }
    if (refill != null) {
      svgRect(svg, 1, yAt(refill) - 0.8, 26, 1.6, { fill: s.markedRefill ? c.ink : c.tankPaleLine });
    }
    return svg;
  }

  /* ── Shared tank graphic (Option A: meter's own scale drawn as a tank, rounds 18–21) ── */

  function tankSvg(spec) {
    const c = colors();
    const s = spec || {};
    const compact = Boolean(s.compact);
    const W = Number(s.width) || 308;
    const H = compact ? 222 : 246;
    const tw = compact ? 74 : 90;
    const x0 = compact ? 72 : 82;
    const top = compact ? 30 : 34;
    const bot = H - (compact ? 16 : 24);
    const rd = numOrNull(s.reading);
    const full = numOrNull(s.fullSensor);
    const refill = numOrNull(s.refillSensor);

    const hasBounds = full != null && refill != null && full > refill;
    const displayFull = hasBounds ? full : (full != null ? full : 30);
    const displayRefill = hasBounds ? refill : (refill != null ? refill : 15);
    const lo = Math.min(10, displayRefill - 5, rd != null ? rd - 4 : 10);
    const hi = Math.max(35, displayFull + 6, rd != null ? rd + 4 : 35);
    const yAt = function (v) {
      return bot - ((clamp(v, lo, hi) - lo) / Math.max(1, hi - lo)) * (bot - top);
    };

    const rawTitle = s.title || 'The sensor’s own reading, %';
    const titleText = textW(rawTitle, 12, 700) <= W - 6 ? rawTitle : 'The sensor’s own reading, %';
    const ariaParts = ['The meter’s own scale:'];
    if (rd != null) {
      ariaParts.push('reading ' + Math.round(rd) + '%');
    } else {
      ariaParts.push('no sensor reading yet');
    }
    if (full != null) {
      ariaParts.push('full ' + Math.round(full) + '%' + (s.markedFull ? ' marked' : ' from the soil table'));
    } else {
      ariaParts.push('full estimated');
    }
    if (refill != null) {
      ariaParts.push('refill ' + Math.round(refill) + '%' + (s.markedRefill ? ' marked' : ' from the soil table'));
    } else {
      ariaParts.push('refill estimated');
    }

    const svg = sv('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      width: W,
      height: H,
      role: 'img',
      'aria-label': s.ariaLabel || ariaParts.join(', ') + '.',
      class: 'wc-svg mc-tank-svg'
    });
    svg.dataset.hook = 'meter-tank';

    svgText(svg, 2, 16, titleText, { size: 12, weight: 700, fill: c.soft });

    /* Tank shell */
    svgRect(svg, x0 - 3, top - 3, tw + 6, bot - top + 6, {
      rx: 18,
      fill: '#ffffff',
      stroke: c.tankEdge,
      strokeWidth: 2.4
    });

    /* Four interior bands on sensor % scale */
    const ix = x0 + 4;
    const iw = tw - 8;
    const nearSpan = Math.min(3, Math.max(1.5, (displayFull - displayRefill) * 0.22));
    const drawBand = function (a, b, fill) {
      const yTop = yAt(Math.min(hi, b));
      const yBot = yAt(Math.max(lo, a));
      if (yBot > yTop) {
        svgRect(svg, ix, yTop, iw, yBot - yTop, { fill: fill });
      }
    };
    drawBand(displayFull, hi, c.tankWet);
    drawBand(displayRefill + nearSpan, displayFull, c.tankIdeal);
    drawBand(displayRefill, displayRefill + nearSpan, c.tankNear);
    drawBand(lo, displayRefill, c.tankDry);

    /* Water level and solid gentle wave */
    const fullY = yAt(displayFull);
    const refillY = yAt(displayRefill);
    if (rd != null) {
      const wy = yAt(rd);
      svgRect(svg, ix, wy, iw, Math.max(2, bot - wy - 2), { rx: 4, fill: c.run, opacity: 0.16 });
      const waveD = 'M' + n1(ix) + ' ' + n1(wy) +
        'C' + n1(ix + iw * 0.17) + ' ' + n1(wy - 3) + ' ' + n1(ix + iw * 0.33) + ' ' + n1(wy - 3) + ' ' + n1(ix + iw / 2) + ' ' + n1(wy) +
        'C' + n1(ix + iw * 0.67) + ' ' + n1(wy + 3) + ' ' + n1(ix + iw * 0.83) + ' ' + n1(wy + 3) + ' ' + n1(ix + iw) + ' ' + n1(wy);
      svgPath(svg, waveD, { stroke: c.run, strokeWidth: 2.2 });

      const readFs = compact ? 15 : 17;
      let labelY = Math.min(bot - 10, wy + (compact ? 19 : 22));
      const nearRefill = Math.abs(wy - refillY) < 22 || Math.abs(labelY - refillY) < 12;
      const nearFull = Math.abs(wy - fullY) < 16 || Math.abs(labelY - fullY) < 12;
      const nearBot = bot - wy < 26;
      if (nearRefill || nearFull || nearBot) {
        labelY = Math.max(top + 18, wy - 9);
      }
      svgText(svg, x0 + tw / 2, labelY, Math.round(rd) + '%', {
        size: readFs,
        weight: 700,
        anchor: 'middle',
        fill: c.runDeep
      });
    } else {
      svgText(svg, x0 + tw / 2, (top + bot) / 2 + 4, 'No reading', {
        size: 11,
        weight: 600,
        anchor: 'middle',
        fill: c.mute
      });
    }

    /* Left band words with collision guard */
    const bandFs = 11;
    const rawWetY = (yAt(hi) + fullY) / 2 + 4;
    const rawIdealY = (fullY + yAt(displayRefill + nearSpan)) / 2 + 4;
    const rawDryY = (refillY + bot) / 2 + 4;
    const wetY = clamp(rawWetY, top + 12, bot - 48);
    const idealY = clamp(Math.max(rawIdealY, wetY + 20), top + 32, bot - 28);
    const dryY = clamp(Math.max(rawDryY, idealY + 20), top + 52, bot - 6);
    svgText(svg, x0 - 10, wetY, 'Too wet', { size: bandFs, weight: 700, anchor: 'end', fill: c.wet });
    svgText(svg, x0 - 10, idealY, 'Ideal', { size: bandFs, weight: 700, anchor: 'end', fill: c.green });
    svgText(svg, x0 - 10, dryY, 'Too dry', { size: bandFs, weight: 700, anchor: 'end', fill: c.dry });

    /* Right mark lines and pills with collision guard */
    const fullPillY = clamp(fullY, top + 12, bot - 62);
    const refillPillY = clamp(Math.max(refillY, fullPillY + 46), top + 58, bot - 22);
    const pillX = x0 + tw + 12;
    const maxPillW = Math.max(66, W - pillX - 4);

    const drawMark = function (lineY, pillY, label, isSet, dateStr, hasVal) {
      const lineStroke = isSet ? c.ink : c.tankPaleLine;
      const lineWidth = isSet ? 2.4 : 1.6;
      const d = Math.abs(lineY - pillY) < 1
        ? 'M' + n1(x0 - 3) + ' ' + n1(lineY) + 'H' + n1(pillX)
        : 'M' + n1(x0 - 3) + ' ' + n1(lineY) + 'H' + n1(x0 + tw + 4) + 'L' + n1(pillX) + ' ' + n1(pillY);
      svgPath(svg, d, { stroke: lineStroke, strokeWidth: lineWidth, linecap: 'butt' });

      const fs = 11;
      const pillW = Math.min(maxPillW, Math.max(66, textW(label, fs, 700) + 16));
      svgRect(svg, pillX, pillY - 10.5, pillW, 21, {
        rx: 10.5,
        fill: isSet ? c.ink : '#ffffff',
        stroke: isSet ? null : c.tankPaleEdge,
        strokeWidth: isSet ? null : 1.2
      });
      svgText(svg, pillX + 8, pillY + 4, label, {
        size: fs,
        weight: 700,
        fill: isSet ? '#ffffff' : c.tankPaleText
      });
      const subText = isSet
        ? (dateStr ? 'marked ' + formatFullDate(dateStr) : 'marked')
        : (hasVal ? 'from the soil table' : 'estimated');
      svgText(svg, pillX + 4, pillY + 23, subText, {
        size: 11,
        weight: 500,
        fill: isSet ? c.soft : c.mute
      });
    };

    const fullLabel = full != null ? 'Full ' + Math.round(full) + '%' : 'Full —';
    const refillLabel = refill != null ? 'Refill ' + Math.round(refill) + '%' : 'Refill —';
    drawMark(fullY, fullPillY, fullLabel, Boolean(s.markedFull), s.fullDate, full != null);
    drawMark(refillY, refillPillY, refillLabel, Boolean(s.markedRefill), s.refillDate, refill != null);

    return svg;
  }

  /* ── Three aligned history charts (Moisture, Soil EC, Soil temperature) on one timeline ── */

  function addMoistureDefs(svg, prefix) {
    const defs = sv('defs', null, svg);
    const grad = function (id, stops) {
      const g = sv('linearGradient', { id: prefix + '-' + id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      for (let i = 0; i < stops.length; i++) {
        sv('stop', { offset: stops[i][0], 'stop-color': stops[i][1] }, g);
      }
    };
    grad('wet', [['0', '#8fb6e4'], ['1', '#c3d9f2']]);
    grad('ideal', [['0', '#dff0e3'], ['0.5', '#cde9d4'], ['1', '#e2f0e5']]);
    grad('near', [['0', '#f4ecd3'], ['1', '#f3e0b9']]);
    grad('dry', [['0', '#f1d3a3'], ['0.6', '#e2ad72'], ['1', '#cf8a52']]);
  }

  function niceRange(values, step, minSpan, clampMin) {
    const nums = values.filter(finite);
    if (!nums.length) {
      return [0, step * 2];
    }
    const rawMin = Math.min.apply(null, nums);
    const rawMax = Math.max.apply(null, nums);
    let lo = Math.floor((rawMin - step * 0.4) / step) * step;
    let hi = Math.ceil((rawMax + step * 0.4) / step) * step;
    if (clampMin != null) {
      lo = Math.max(clampMin, lo);
    }
    if (hi - lo < minSpan) {
      const pad = (minSpan - (hi - lo)) / 2;
      lo = Math.floor((lo - pad) / step) * step;
      if (clampMin != null) {
        lo = Math.max(clampMin, lo);
      }
      hi = lo + Math.ceil(minSpan / step) * step;
    }
    return [lo, hi];
  }

  function buildTicks(lo, hi, step, formatFn) {
    const out = [];
    const start = Math.ceil(lo / step) * step;
    for (let v = start; v <= hi + 1e-9; v += step) {
      const rounded = Math.round(v * 100) / 100;
      if (rounded > lo + (hi - lo) * 0.06 && rounded < hi - (hi - lo) * 0.04) {
        out.push([rounded, formatFn(rounded)]);
      }
    }
    return out;
  }

  function filterRangeSeries(history, rangeKey) {
    const all = Array.isArray(history) ? history : [];
    if (!all.length) {
      return [];
    }
    if (rangeKey === 'season') {
      return all.slice();
    }
    const lastMs = all[all.length - 1].ms;
    if (!finite(lastMs)) {
      if (rangeKey === '24h') {
        return all.slice(-25);
      }
      return all.slice();
    }
    const spanMs = rangeKey === '24h' ? 24 * 3600000 : 7 * 24 * 3600000;
    const cutoff = lastMs - spanMs;
    const filtered = all.filter(function (pt) {
      return finite(pt.ms) && pt.ms >= cutoff;
    });
    return filtered.length >= 2 ? filtered : all.slice();
  }

  function historyChartsSvg(model, rangeKey, opts) {
    const c = colors();
    const o = opts || {};
    const W = Number(o.width) || 880;
    const wide = W >= 540;
    const scale = model.scale || {};
    const allPoints = model.ranges && model.ranges[rangeKey]
      ? model.ranges[rangeKey]
      : filterRangeSeries(model.history, rangeKey);
    const prefix = 'mc' + (++defsSeq);

    const cx0 = 4;
    const Rm = wide ? 104 : 58;
    const cw = Math.max(160, W - cx0 - Rm);
    const moistH = wide ? 124 : 102;
    const ecH = wide ? 66 : 56;
    const tempH = wide ? 58 : 48;
    const gapY = wide ? 34 : 30;

    const yMoist = 22;
    const yEc = yMoist + moistH + gapY;
    const yTemp = yEc + ecH + gapY;
    const yAxis = yTemp + tempH + 18;
    const H = yAxis + 8;

    const moistPts = allPoints.filter(function (p) {
      return numOrNull(p.pctUsable) != null || numOrNull(p.sensor) != null;
    });
    const hasUsable = Boolean(
      scale.pctUsable != null ||
      moistPts.some(function (p) {
        return numOrNull(p.pctUsable) != null;
      })
    );
    const ecPts = allPoints.filter(function (p) {
      return numOrNull(p.ec) != null;
    });
    const tempPts = allPoints.filter(function (p) {
      return numOrNull(p.temp) != null;
    });

    const stamps = allPoints.map(function (p) {
      return p.ms;
    }).filter(finite);
    const minMs = stamps.length ? Math.min.apply(null, stamps) : 0;
    const maxMs = stamps.length ? Math.max.apply(null, stamps) : 1;
    const spanMs = maxMs - minMs;

    const xOfPoint = function (pt, idx, total) {
      if (finite(pt.ms) && spanMs > 0) {
        return cx0 + ((pt.ms - minMs) / spanMs) * cw;
      }
      if (total <= 1) {
        return cx0 + cw * 0.5;
      }
      return cx0 + (idx / (total - 1)) * cw;
    };

    const ariaMoist = hasUsable && scale.pctUsable != null
      ? Math.round(scale.pctUsable) + '% of usable water'
      : (scale.sensor != null ? 'sensor ' + Math.round(scale.sensor) + '%' : 'no moisture readings');
    const ariaEc = model.nowEc != null ? ', soil EC ' + model.nowEc.toFixed(2) + ' mS/cm' : '';
    const ariaTemp = model.nowTemp != null ? ', soil temperature ' + Math.round(model.nowTemp) + '°F' : '';

    const svg = sv('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      width: W,
      height: H,
      role: 'img',
      'aria-label': 'Meter histories over ' + (rangeKey === '24h' ? '24 hours' : rangeKey === 'season' ? 'the season' : '7 days') + ': ' + ariaMoist + ariaEc + ariaTemp + '.',
      class: 'wc-svg mc-history-svg'
    });
    svg.dataset.hook = 'meter-history-svg';

    addMoistureDefs(svg, prefix);

    /* Vertical dividers across all three panels */
    const dividerXs = [];
    if (rangeKey === '7d' && spanMs > 24 * 3600000) {
      const dStart = new Date(minMs);
      dStart.setHours(0, 0, 0, 0);
      let cursor = dStart.getTime() + 24 * 3600000;
      while (cursor < maxMs - 3600000) {
        dividerXs.push(cx0 + ((cursor - minMs) / spanMs) * cw);
        cursor += 24 * 3600000;
      }
    } else if (rangeKey === '24h' && spanMs > 4 * 3600000) {
      for (let step = 1; step < 4; step++) {
        dividerXs.push(cx0 + (step / 4) * cw);
      }
    } else if (rangeKey === 'season' && spanMs > 7 * 24 * 3600000) {
      const count = wide ? 5 : 4;
      for (let step = 1; step < count; step++) {
        dividerXs.push(cx0 + (step / count) * cw);
      }
    }

    const drawDividers = function (y0, ph) {
      for (let i = 0; i < dividerXs.length; i++) {
        svgRect(svg, dividerXs[i], y0, 1, ph, { fill: '#ffffff', opacity: 0.9 });
      }
    };

    const drawLeftChips = function (y0, ph, ticks, yv) {
      const fs = 11;
      let lastY = -999;
      const sorted = ticks.slice().sort(function (a, b) {
        return yv(a[0]) - yv(b[0]);
      });
      for (let i = 0; i < sorted.length; i++) {
        const yy = yv(sorted[i][0]);
        if (yy < y0 + 3 || yy > y0 + ph - 4) {
          continue;
        }
        const cy = clamp(yy, y0 + 8.5, y0 + ph - 8.5);
        if (cy - lastY < 18) {
          continue;
        }
        lastY = cy;
        const label = sorted[i][1];
        const chipW = textW(label, fs, 700) + 8;
        svgRect(svg, cx0, yy - 0.6, 4, 1.2, { fill: '#24352c', opacity: 0.55 });
        svgRect(svg, cx0 + 5, cy - 7.5, chipW, 15, { rx: 3.5, fill: '#ffffff', opacity: 0.92 });
        svgText(svg, cx0 + 9, cy + 3.8, label, { size: fs, weight: 700, fill: '#24352c' });
      }
    };

    /* ── Panel 1: Moisture ── */
    const moistTitle = hasUsable
      ? 'Moisture: % of usable water'
      : 'Moisture: sensor reading, % · estimated';
    svgText(svg, cx0, yMoist - 7, moistTitle, { size: 12, weight: 700, fill: c.soft });

    const refillPct = scale.refillPct != null ? scale.refillPct : 58;
    if (hasUsable) {
      const usableVals = moistPts.map(function (p) {
        return numOrNull(p.pctUsable);
      }).filter(finite);
      const minU = usableVals.length ? Math.min.apply(null, usableVals) : refillPct;
      const sLo = Math.max(0, Math.min(refillPct - 22, minU - 8));
      const sHi = 105;
      const yv = function (v) {
        return yMoist + moistH - ((clamp(v, sLo, sHi) - sLo) / Math.max(1, sHi - sLo)) * moistH;
      };

      svgRect(svg, cx0, yv(sHi), cw, yv(96) - yv(sHi) + 0.5, { fill: 'url(#' + prefix + '-wet)' });
      svgRect(svg, cx0, yv(96), cw, yv(refillPct + 8) - yv(96) + 0.5, { fill: 'url(#' + prefix + '-ideal)' });
      svgRect(svg, cx0, yv(refillPct + 8), cw, yv(refillPct) - yv(refillPct + 8) + 0.5, { fill: 'url(#' + prefix + '-near)' });
      svgRect(svg, cx0, yv(refillPct), cw, yv(sLo) - yv(refillPct), { fill: 'url(#' + prefix + '-dry)' });
      drawDividers(yMoist, moistH);
      svgPath(svg, 'M' + n1(cx0) + ' ' + n1(yv(refillPct)) + 'H' + n1(cx0 + cw), {
        stroke: c.refillLine,
        strokeWidth: 1.6,
        linecap: 'butt'
      });

      if (wide) {
        const fullTag = scale.fullSensor != null
          ? 'Full · sensor ' + Math.round(scale.fullSensor) + '%' + (scale.estimated ? ' (estimated)' : '')
          : (scale.estimated ? 'Full · estimated' : '');
        const refillTag = scale.refillSensor != null
          ? 'Refill · sensor ' + Math.round(scale.refillSensor) + '%' + (scale.estimated ? ' (estimated)' : '')
          : (scale.estimated ? 'Refill · estimated' : '');
        if (fullTag) {
          svgText(svg, cx0 + cw - 6, yv(96) + 14, fullTag, { size: 11, weight: 700, anchor: 'end', fill: c.wet });
        }
        if (refillTag) {
          const rLabelY = Math.min(yMoist + moistH - 12, Math.max(yv(96) + 30, yv(refillPct) + 14));
          svgText(svg, cx0 + cw - 6, rLabelY, refillTag, { size: 11, weight: 700, anchor: 'end', fill: c.refillInk });
        }
      }

      /* Watering run ticks along bottom */
      const runMs = Array.isArray(model.runTimes) ? model.runTimes : [];
      for (let i = 0; i < runMs.length; i++) {
        const rms = runMs[i];
        if (finite(rms) && spanMs > 0 && rms >= minMs && rms <= maxMs) {
          const rx = cx0 + ((rms - minMs) / spanMs) * cw;
          svgRect(svg, rx - 1.2, yMoist + moistH - 7, 2.4, 6, { rx: 1.2, fill: c.run });
        }
      }
      for (let i = 0; i < allPoints.length; i++) {
        if (allPoints[i].run) {
          const rx = xOfPoint(allPoints[i], i, allPoints.length);
          svgRect(svg, rx - 1.2, yMoist + moistH - 7, 2.4, 6, { rx: 1.2, fill: c.run });
        }
      }

      /* Optional steer note inside plot */
      if (model.steerNote && model.steerNote.ms != null && spanMs > 0 && model.steerNote.ms >= minMs && model.steerNote.ms <= maxMs) {
        const sx = cx0 + ((model.steerNote.ms - minMs) / spanMs) * cw;
        const stText = wide ? (model.steerNote.wide || model.steerNote.short) : (model.steerNote.short || model.steerNote.wide);
        const stW = textW(stText, 11, 700);
        const clampedX = clamp(sx, cx0 + stW / 2 + 46, cx0 + cw - stW / 2 - (wide ? 120 : 8));
        svgText(svg, clampedX, yMoist + moistH - 12, stText, { size: 11, weight: 700, anchor: 'middle', fill: c.steer });
      }

      /* Moisture curve in band colours */
      const plotted = moistPts.filter(function (p) {
        return numOrNull(p.pctUsable) != null;
      });
      if (plotted.length >= 2) {
        const coords = plotted.map(function (p, i) {
          return [xOfPoint(p, i, plotted.length), yv(p.pctUsable)];
        });
        const fullD = 'M' + coords.map(function (pt) {
          return n1(pt[0]) + ' ' + n1(pt[1]);
        }).join('L');
        svgPath(svg, fullD, { stroke: '#ffffff', strokeWidth: 5, opacity: 0.9 });
        for (let i = 0; i < coords.length - 1; i++) {
          const segCol = rzMetaFor(rzStateFor(plotted[i].pctUsable, refillPct)).color;
          const segD = 'M' + n1(coords[i][0]) + ' ' + n1(coords[i][1]) + 'L' + n1(coords[i + 1][0]) + ' ' + n1(coords[i + 1][1]);
          svgPath(svg, segD, { stroke: segCol, strokeWidth: 2.6 });
        }
        const lastPt = coords[coords.length - 1];
        const lastVal = plotted[plotted.length - 1].pctUsable;
        const lastCol = rzMetaFor(rzStateFor(lastVal, refillPct)).color;
        svgCircle(svg, lastPt[0], lastPt[1], 5, { fill: lastCol, stroke: '#ffffff', strokeWidth: 2 });
        const ly = clamp(lastPt[1] + 4, yMoist + 14, yMoist + moistH - (wide ? 18 : 4));
        svgText(svg, cx0 + cw + 10, ly, Math.round(lastVal) + '%', { size: wide ? 15 : 13, weight: 700, fill: lastCol });
        if (wide) {
          const lastSensor = numOrNull(plotted[plotted.length - 1].sensor) ?? scale.sensor;
          if (lastSensor != null) {
            svgText(svg, cx0 + cw + 10, ly + 15, 'sensor ' + Math.round(lastSensor) + '%', { size: 11, weight: 500, fill: c.mute });
          }
        }
      } else if (plotted.length === 1) {
        const px = xOfPoint(plotted[0], 0, 1);
        const py = yv(plotted[0].pctUsable);
        const pCol = rzMetaFor(rzStateFor(plotted[0].pctUsable, refillPct)).color;
        svgCircle(svg, px, py, 5, { fill: pCol, stroke: '#ffffff', strokeWidth: 2 });
        svgText(svg, cx0 + cw + 10, clamp(py + 4, yMoist + 14, yMoist + moistH - 4), Math.round(plotted[0].pctUsable) + '%', {
          size: wide ? 15 : 13,
          weight: 700,
          fill: pCol
        });
      } else {
        svgText(svg, cx0 + cw / 2, yMoist + moistH / 2 + 4, 'No moisture readings in this span', {
          size: 12,
          weight: 500,
          anchor: 'middle',
          fill: c.mute
        });
      }

      const moistTicks = [100, 80, 60, 40, 20].filter(function (v) {
        return v >= sLo + 10;
      }).map(function (v) {
        return [v, v + '%'];
      });
      drawLeftChips(yMoist, moistH, moistTicks, yv);
    } else {
      /* Pre-#801 honest sensor-only moisture chart with estimated label */
      svgRect(svg, cx0, yMoist, cw, moistH, { rx: 6, fill: c.plotBg });
      drawDividers(yMoist, moistH);
      const rawVals = moistPts.map(function (p) {
        return numOrNull(p.sensor);
      }).filter(finite);
      const bounds = niceRange(rawVals.length ? rawVals : [15, 30], 5, 15, 0);
      const yv = function (v) {
        return yMoist + moistH - ((clamp(v, bounds[0], bounds[1]) - bounds[0]) / Math.max(1, bounds[1] - bounds[0])) * moistH;
      };

      const runMs = Array.isArray(model.runTimes) ? model.runTimes : [];
      for (let i = 0; i < runMs.length; i++) {
        const rms = runMs[i];
        if (finite(rms) && spanMs > 0 && rms >= minMs && rms <= maxMs) {
          const rx = cx0 + ((rms - minMs) / spanMs) * cw;
          svgRect(svg, rx - 1.2, yMoist + moistH - 7, 2.4, 6, { rx: 1.2, fill: c.run });
        }
      }

      const plotted = moistPts.filter(function (p) {
        return numOrNull(p.sensor) != null;
      });
      if (plotted.length >= 2) {
        const coords = plotted.map(function (p, i) {
          return [xOfPoint(p, i, plotted.length), yv(p.sensor)];
        });
        const d = 'M' + coords.map(function (pt) {
          return n1(pt[0]) + ' ' + n1(pt[1]);
        }).join('L');
        svgPath(svg, d, { stroke: c.runDeep, strokeWidth: 2.2 });
        const lastPt = coords[coords.length - 1];
        const lastVal = plotted[plotted.length - 1].sensor;
        svgCircle(svg, lastPt[0], lastPt[1], 5, { fill: c.runDeep, stroke: '#ffffff', strokeWidth: 2 });
        const ly = clamp(lastPt[1] + 4, yMoist + 14, yMoist + moistH - (wide ? 18 : 4));
        svgText(svg, cx0 + cw + 10, ly, Math.round(lastVal) + '%', { size: wide ? 15 : 13, weight: 700, fill: c.runDeep });
        if (wide) {
          svgText(svg, cx0 + cw + 10, ly + 15, 'estimated', { size: 11, weight: 500, fill: c.mute });
        }
      } else if (plotted.length === 1) {
        const px = xOfPoint(plotted[0], 0, 1);
        const py = yv(plotted[0].sensor);
        svgCircle(svg, px, py, 5, { fill: c.runDeep, stroke: '#ffffff', strokeWidth: 2 });
        svgText(svg, cx0 + cw + 10, clamp(py + 4, yMoist + 14, yMoist + moistH - 4), Math.round(plotted[0].sensor) + '%', {
          size: wide ? 15 : 13,
          weight: 700,
          fill: c.runDeep
        });
      } else {
        svgText(svg, cx0 + cw / 2, yMoist + moistH / 2 + 4, 'No moisture readings in this span', {
          size: 12,
          weight: 500,
          anchor: 'middle',
          fill: c.mute
        });
      }
      const tickStep = bounds[1] - bounds[0] > 30 ? 10 : 5;
      drawLeftChips(yMoist, moistH, buildTicks(bounds[0], bounds[1], tickStep, function (v) {
        return Math.round(v) + '%';
      }), yv);
    }

    /* ── Panel 2: Soil EC: mS/cm ── */
    svgText(svg, cx0, yEc - 7, 'Soil EC: mS/cm', { size: 12, weight: 700, fill: c.soft });
    svgRect(svg, cx0, yEc, cw, ecH, { rx: 6, fill: c.plotBg });
    drawDividers(yEc, ecH);
    if (ecPts.length) {
      const ecVals = ecPts.map(function (p) {
        return p.ec;
      });
      const ecBounds = niceRange(ecVals, 0.5, 1.0, 0);
      const yEcAt = function (v) {
        return yEc + ecH - ((clamp(v, ecBounds[0], ecBounds[1]) - ecBounds[0]) / Math.max(0.1, ecBounds[1] - ecBounds[0])) * ecH;
      };
      const ecCoords = ecPts.map(function (p, i) {
        return [xOfPoint(p, i, ecPts.length), yEcAt(p.ec)];
      });
      if (ecCoords.length >= 2) {
        const ecD = 'M' + ecCoords.map(function (pt) {
          return n1(pt[0]) + ' ' + n1(pt[1]);
        }).join('L');
        svgPath(svg, ecD, { stroke: c.ec, strokeWidth: 1.5, opacity: 0.6 });
      }
      /* Dawn EC dots */
      const dawnPts = ecPts.filter(function (p) {
        return Boolean(p.dawn);
      });
      for (let i = 0; i < dawnPts.length; i++) {
        const idx = ecPts.indexOf(dawnPts[i]);
        const pt = ecCoords[idx];
        svgCircle(svg, pt[0], pt[1], 3.6, { fill: c.ec, stroke: '#ffffff', strokeWidth: 1.5 });
      }
      const lastEc = ecCoords[ecCoords.length - 1];
      const lastEcVal = ecPts[ecPts.length - 1].ec;
      svgCircle(svg, lastEc[0], lastEc[1], 4.8, { fill: c.ec, stroke: '#ffffff', strokeWidth: 2 });
      const ecLy = clamp(lastEc[1] + 4, yEc + 14, yEc + ecH - (wide ? 16 : 4));
      svgText(svg, cx0 + cw + 10, ecLy, lastEcVal.toFixed(2), { size: wide ? 15 : 13, weight: 700, fill: c.ec });
      if (wide && model.dawnEc != null) {
        svgText(svg, cx0 + cw + 10, ecLy + 15, 'dawn ' + model.dawnEc.toFixed(2), { size: 11, weight: 500, fill: c.mute });
      }
      const ecStep = ecBounds[1] - ecBounds[0] > 2.5 ? 1.0 : 0.5;
      drawLeftChips(yEc, ecH, buildTicks(ecBounds[0], ecBounds[1], ecStep, function (v) {
        return v.toFixed(1);
      }), yEcAt);
    } else {
      svgText(svg, cx0 + cw / 2, yEc + ecH / 2 + 4, 'No soil EC readings in this span', {
        size: 12,
        weight: 500,
        anchor: 'middle',
        fill: c.mute
      });
    }

    /* ── Panel 3: Soil temperature: °F ── */
    svgText(svg, cx0, yTemp - 7, 'Soil temperature: °F', { size: 12, weight: 700, fill: c.soft });
    svgRect(svg, cx0, yTemp, cw, tempH, { rx: 6, fill: c.plotBg });
    drawDividers(yTemp, tempH);
    if (tempPts.length) {
      const tVals = tempPts.map(function (p) {
        return p.temp;
      });
      const tBounds = niceRange(tVals, 5, 14, -20);
      const yTempAt = function (v) {
        return yTemp + tempH - ((clamp(v, tBounds[0], tBounds[1]) - tBounds[0]) / Math.max(1, tBounds[1] - tBounds[0])) * tempH;
      };
      const tCoords = tempPts.map(function (p, i) {
        return [xOfPoint(p, i, tempPts.length), yTempAt(p.temp)];
      });
      if (tCoords.length >= 2) {
        const tD = 'M' + tCoords.map(function (pt) {
          return n1(pt[0]) + ' ' + n1(pt[1]);
        }).join('L');
        svgPath(svg, tD, { stroke: c.temp, strokeWidth: 1.8 });
      }
      const lastT = tCoords[tCoords.length - 1];
      const lastTVal = tempPts[tempPts.length - 1].temp;
      svgCircle(svg, lastT[0], lastT[1], 4.8, { fill: c.temp, stroke: '#ffffff', strokeWidth: 2 });
      const tLy = clamp(lastT[1] + 4, yTemp + 14, yTemp + tempH - 4);
      svgText(svg, cx0 + cw + 10, tLy, Math.round(lastTVal) + '°', { size: wide ? 15 : 13, weight: 700, fill: c.temp });
      const tStep = tBounds[1] - tBounds[0] > 24 ? 10 : 5;
      drawLeftChips(yTemp, tempH, buildTicks(tBounds[0], tBounds[1], tStep, function (v) {
        return Math.round(v) + '°';
      }), yTempAt);
    } else {
      svgText(svg, cx0 + cw / 2, yTemp + tempH / 2 + 4, 'No soil temperature readings in this span', {
        size: 12,
        weight: 500,
        anchor: 'middle',
        fill: c.mute
      });
    }

    /* ── Shared bottom time axis labels (non-overlapping, clipped to plot) ── */
    const axisLabels = [];
    if (spanMs > 0) {
      if (rangeKey === '7d') {
        const lastDate = new Date(maxMs);
        lastDate.setHours(12, 0, 0, 0);
        for (let k = 6; k >= 0; k--) {
          const dayMs = lastDate.getTime() - k * 24 * 3600000;
          if (dayMs >= minMs - 12 * 3600000 && dayMs <= maxMs + 12 * 3600000) {
            const dObj = new Date(dayMs);
            const rawX = cx0 + ((clamp(dayMs, minMs, maxMs) - minMs) / spanMs) * cw;
            const dayName = DAYS_SHORT[dObj.getDay()];
            axisLabels.push({
              x: rawX,
              text: wide ? dayName : dayName.charAt(0),
              bold: k === 0
            });
          }
        }
      } else if (rangeKey === '24h') {
        const count = wide ? 5 : 4;
        for (let i = 0; i < count; i++) {
          const frac = i / (count - 1);
          const ms = minMs + frac * spanMs;
          axisLabels.push({
            x: cx0 + frac * cw,
            text: i === count - 1 ? 'now' : formatClockTime(new Date(ms)),
            bold: i === count - 1
          });
        }
      } else {
        const count = wide ? 5 : 3;
        for (let i = 0; i < count; i++) {
          const frac = i / (count - 1);
          const ms = minMs + frac * spanMs;
          axisLabels.push({
            x: cx0 + frac * cw,
            text: formatFullDate(new Date(ms)),
            bold: i === count - 1
          });
        }
      }
    }
    let lastRight = -999;
    for (let i = 0; i < axisLabels.length; i++) {
      const item = axisLabels[i];
      const lw = textW(item.text, 11, item.bold ? 700 : 500);
      const ax = clamp(item.x, cx0 + lw / 2 + 1, cx0 + cw - lw / 2 - 1);
      if (ax - lw / 2 >= lastRight + 6) {
        svgText(svg, ax, yAxis, item.text, {
          size: 11,
          weight: item.bold ? 700 : 500,
          anchor: 'middle',
          fill: item.bold ? c.ink : c.mute
        });
        lastRight = ax + lw / 2;
      }
    }

    return svg;
  }

  /* ── Screen 1: The Meter Card ── */

  function renderCard(model, opts) {
    const o = opts || {};
    const m = model || {};
    const scale = readMeterScale(m);
    const cardModel = Object.assign({}, m, { scale: scale });
    const wrap = el('section', 'mc-card wc-card');
    wrap.dataset.hook = 'meter-card';

    let rangeKey = o.range || '7d';

    /* Header */
    const head = el('header', 'mc-head');
    const headLeft = el('div', 'mc-head-left');
    headLeft.appendChild(probeIconSvg(m.healthTone || (scale.sensor != null ? 'ok' : 'unknown')));
    const titleWrap = el('div', 'mc-head-copy');
    const titleTag = o.inDialog ? 'h1' : 'h3';
    const titleEl = el(titleTag, 'mc-title', m.title || 'Soil meter');
    if (o.titleId) {
      titleEl.id = o.titleId;
    }
    titleWrap.appendChild(titleEl);
    if (m.subtitle) {
      titleWrap.appendChild(el('span', 'mc-subtitle', m.subtitle));
    }
    headLeft.appendChild(titleWrap);
    head.appendChild(headLeft);

    const headRight = el('div', 'mc-head-right');
    if (m.statusLine) {
      headRight.appendChild(el('span', 'mc-status-line', m.statusLine));
    }
    if (typeof o.onClose === 'function') {
      const closeBtn = el('button', 'mc-close', 'Close');
      closeBtn.type = 'button';
      closeBtn.dataset.hook = 'meter-close';
      closeBtn.addEventListener('click', o.onClose);
      headRight.appendChild(closeBtn);
    }
    head.appendChild(headRight);
    wrap.appendChild(head);

    /* Three summary tiles */
    const tiles = el('div', 'mc-tiles');

    /* Tile 1: Moisture */
    const tMoist = el('div', 'mc-tile mc-tile--moisture');
    tMoist.dataset.hook = 'meter-tile-moisture';
    const tMoistMain = el('div', 'mc-tile-main');
    tMoistMain.appendChild(el('span', 'mc-tile-label', 'Moisture'));

    const leadRow = el('div', 'mc-tile-lead');
    if (scale.pctUsable != null) {
      const st = scale.state || rzStateFor(scale.pctUsable, scale.refillPct);
      const meta = rzMetaFor(st);
      const big = el('strong', 'mc-big mc-big--' + st, Math.round(scale.pctUsable) + '%');
      leadRow.appendChild(big);
      leadRow.appendChild(el('span', 'mc-lead-unit', 'of usable water'));
      tMoistMain.appendChild(leadRow);
      tMoistMain.appendChild(el('div', 'mc-state-word mc-state--' + st, meta.word));
    } else {
      const big = el('strong', 'mc-big mc-big--est', scale.sensor != null ? '—' : 'No reading');
      leadRow.appendChild(big);
      if (scale.sensor != null) {
        leadRow.appendChild(el('span', 'mc-lead-unit', 'of usable water'));
      }
      tMoistMain.appendChild(leadRow);
      tMoistMain.appendChild(el('div', 'mc-state-word mc-state--est', 'Estimated'));
    }

    let sensorLineText = 'No moisture reading yet';
    if (scale.sensor != null) {
      if (scale.fullSensor != null && scale.refillSensor != null) {
        sensorLineText = 'Sensor reads ' + Math.round(scale.sensor) + '% (refill ' + Math.round(scale.refillSensor) + '%, full ' + Math.round(scale.fullSensor) + '%)';
        if (scale.estimated) {
          sensorLineText += ' · estimated';
        }
      } else {
        sensorLineText = 'Sensor reads ' + Math.round(scale.sensor) + '% · bands estimated';
      }
    } else if (scale.estimated) {
      sensorLineText = 'Bands estimated from the soil table';
    }
    tMoistMain.appendChild(el('div', 'mc-tile-sub mc-tile-sub--muted', sensorLineText));

    const scaleTrigger = el('button', 'mc-scale-trigger');
    scaleTrigger.type = 'button';
    scaleTrigger.dataset.hook = 'meter-scale-open';
    scaleTrigger.appendChild(miniTankSvg(scale));
    scaleTrigger.appendChild(el('span', 'mc-scale-trigger-word', 'Meter scale'));
    scaleTrigger.addEventListener('click', function () {
      if (typeof o.onOpenScale === 'function') {
        o.onOpenScale(cardModel);
      } else {
        openScaleSheetModel(cardModel, o);
      }
    });

    tMoist.append(tMoistMain, scaleTrigger);
    tiles.appendChild(tMoist);

    /* Tile 2: Soil EC */
    const tEc = el('div', 'mc-tile mc-tile--ec');
    tEc.dataset.hook = 'meter-tile-ec';
    tEc.appendChild(el('span', 'mc-tile-label', 'Soil EC'));
    const ecRow = el('div', 'mc-tile-value-row');
    const ecLead = el('div', 'mc-tile-lead');
    if (m.nowEc != null) {
      ecLead.appendChild(el('strong', 'mc-big', m.nowEc.toFixed(2)));
      ecLead.appendChild(el('span', 'mc-unit', 'mS/cm'));
    } else {
      ecLead.appendChild(el('strong', 'mc-big mc-big--est', 'No test'));
    }
    ecRow.appendChild(ecLead);
    const ecSubText = m.ecSummary || (m.dawnEc != null
      ? 'at dawn ' + m.dawnEc.toFixed(2) + (m.ecTrend ? ' · ' + m.ecTrend + ' this week' : '')
      : (m.nowEc != null ? 'reading recorded' : 'moisture-only meter'));
    ecRow.appendChild(el('div', 'mc-tile-sub', ecSubText));
    tEc.appendChild(ecRow);
    if (m.nowEc != null) {
      tEc.appendChild(el('div', 'mc-tile-sub mc-tile-sub--muted mc-tile-sub--wide', 'in the soil, not the drip or the drain'));
    }
    tiles.appendChild(tEc);

    /* Tile 3: Soil temperature */
    const tTemp = el('div', 'mc-tile mc-tile--temp');
    tTemp.dataset.hook = 'meter-tile-temp';
    tTemp.appendChild(el('span', 'mc-tile-label', 'Soil temperature'));
    const tempRow = el('div', 'mc-tile-value-row');
    const tempLead = el('div', 'mc-tile-lead');
    if (m.nowTemp != null) {
      tempLead.appendChild(el('strong', 'mc-big', Math.round(m.nowTemp) + '°'));
      tempLead.appendChild(el('span', 'mc-unit', 'F'));
    } else {
      tempLead.appendChild(el('strong', 'mc-big mc-big--est', '—'));
    }
    tempRow.appendChild(tempLead);
    const tempSubText = m.tempSummary || (m.tempMin != null && m.tempMax != null
      ? Math.round(m.tempMin) + '–' + Math.round(m.tempMax) + '° this week'
      : (m.nowTemp != null ? 'latest reading' : 'no temperature sensor'));
    tempRow.appendChild(el('div', 'mc-tile-sub', tempSubText));
    tTemp.appendChild(tempRow);
    tiles.appendChild(tTemp);

    wrap.appendChild(tiles);

    /* Range bar + history chart container */
    const rangeBar = el('div', 'mc-range-bar');
    const seg = el('div', 'mc-range-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'History span');
    const spanLabel = el('span', 'mc-range-span');
    const chartHost = el('div', 'mc-charts');
    const caption = el('p', 'mc-caption');

    const rangeOpts = [
      ['24h', '24 h'],
      ['7d', '7 days'],
      ['season', 'Season']
    ];
    const rangeButtons = [];

    function drawCharts() {
      const vw = o.chartWidth || (o.width
        ? (o.width <= 560 ? Math.max(300, o.width - 24) : Math.min(880, o.width - 36))
        : (typeof window !== 'undefined' && window.innerWidth <= 720 ? Math.max(300, window.innerWidth - 48) : 880));
      const wide = vw >= 540;
      const pts = cardModel.ranges && cardModel.ranges[rangeKey]
        ? cardModel.ranges[rangeKey]
        : filterRangeSeries(cardModel.history, rangeKey);
      spanLabel.textContent = (m.rangeLabels && m.rangeLabels[rangeKey]) || formatRangeSpan(pts, rangeKey);
      chartHost.replaceChildren(historyChartsSvg(cardModel, rangeKey, { width: vw }));
      caption.textContent = wide
        ? 'Blue ticks: each watering run. Dots: soil EC at dawn, the figure to compare day to day (it rises and falls with the water).'
        : 'Ticks: watering runs. Dots: soil EC at dawn.';
      for (let i = 0; i < rangeButtons.length; i++) {
        rangeButtons[i].btn.setAttribute('aria-pressed', String(rangeButtons[i].key === rangeKey));
      }
    }

    for (let i = 0; i < rangeOpts.length; i++) {
      const key = rangeOpts[i][0];
      const label = rangeOpts[i][1];
      const btn = el('button', 'mc-range-btn', label);
      btn.type = 'button';
      btn.dataset.hook = 'meter-range';
      btn.dataset.range = key;
      btn.setAttribute('aria-pressed', String(key === rangeKey));
      btn.addEventListener('click', function () {
        rangeKey = key;
        drawCharts();
      });
      seg.appendChild(btn);
      rangeButtons.push({ key: key, btn: btn });
    }

    rangeBar.append(seg, spanLabel);
    wrap.append(rangeBar, chartHost, caption);
    drawCharts();

    return wrap;
  }

  /* ── Screen 2: The Meter Scale Sheet ── */

  function renderScaleSheet(model, opts) {
    const o = opts || {};
    const m = model || {};
    const wrap = el('section', 'mc-scale-sheet wc-card');
    wrap.dataset.hook = 'meter-scale-sheet';

    let redoing = Boolean(o.redoing);
    let statusMsg = '';

    function draw() {
      const currentModel = typeof o.getModel === 'function' ? o.getModel() : m;
      const scale = readMeterScale(currentModel);
      const wide = o.width ? o.width >= 560 : (typeof window === 'undefined' || window.innerWidth >= 560);
      wrap.replaceChildren();

      const head = el('header', 'mc-scale-head');
      const titleTag = o.inDialog ? 'h1' : 'h3';
      const bedHead = currentModel.shortName || currentModel.title || 'Meter';
      const titleEl = el(titleTag, 'mc-title', bedHead + ': its scale');
      if (o.titleId) {
        titleEl.id = o.titleId;
      }
      head.appendChild(titleEl);
      if (typeof o.onClose === 'function') {
        const closeBtn = el('button', 'mc-close', 'Close');
        closeBtn.type = 'button';
        closeBtn.dataset.hook = 'meter-scale-close';
        closeBtn.addEventListener('click', o.onClose);
        head.appendChild(closeBtn);
      }
      wrap.appendChild(head);

      const body = el('div', 'mc-scale-body');
      const tankTitle = (currentModel.tankLabel || bedHead) + ': the sensor’s own reading, %';
      body.appendChild(tankSvg({
        title: tankTitle,
        reading: scale.sensor,
        fullSensor: scale.fullSensor,
        refillSensor: scale.refillSensor,
        markedFull: scale.markedFull,
        markedRefill: scale.markedRefill,
        fullDate: scale.fullAt,
        refillDate: scale.refillAt,
        estimated: scale.estimated,
        compact: !wide,
        width: wide ? 308 : 300
      }));

      const right = el('div', 'mc-scale-side');
      const writable = canSaveMarks(o);
      const showMarkedSummary = scale.marked && (!redoing || !writable);

      if (showMarkedSummary) {
        const list = el('dl', 'mc-scale-facts');
        const facts = [
          [
            'Full ' + Math.round(scale.fullSensor) + '%',
            (scale.fullAt ? 'marked ' + scale.fullAt + ', ' : 'marked, ') + 'the morning after the soak'
          ],
          [
            'Refill ' + Math.round(scale.refillSensor) + '%',
            (scale.refillAt ? 'marked ' + scale.refillAt + ', ' : 'marked, ') + 'the first hot day'
          ],
          [
            'Ideal between them',
            'what the zone chart and autopilot aim for'
          ]
        ];
        for (let i = 0; i < facts.length; i++) {
          list.appendChild(el('dt', 'mc-scale-fact-title', facts[i][0]));
          list.appendChild(el('dd', 'mc-scale-fact-sub', facts[i][1]));
        }
        right.appendChild(list);

        if (writable) {
          const redoBtn = makeActionKey({
            kind: 'secondary',
            label: 'Mark them again',
            onClick: function () {
              redoing = true;
              statusMsg = '';
              draw();
            }
          });
          redoBtn.dataset.hook = 'meter-mark-again';
          const redoWrap = el('div', 'mc-scale-actions');
          redoWrap.appendChild(redoBtn);
          right.appendChild(redoWrap);
        }
      } else if (!writable) {
        const roNote = scale.sensor != null
          ? 'Sensor reads ' + Math.round(scale.sensor) + '% now. Bands stay estimated from the soil table until meter marking is turned on.'
          : 'No sensor reading saved yet. Bands stay estimated from the soil table until meter marking is turned on.';
        right.appendChild(el('p', 'mc-scale-note', roNote));
      } else {
        const noteText = scale.sensor != null
          ? 'Sensor reads ' + Math.round(scale.sensor) + '% now.' + (scale.estimated ? ' Bands stay estimated from the soil table until both marks exist.' : '')
          : 'No sensor reading saved yet. Read this meter first to mark its full or refill point.';
        right.appendChild(el('p', 'mc-scale-note', noteText));

        const actions = el('div', 'mc-scale-actions');
        const fullDone = scale.markedFull && !redoing;
        const refillDone = scale.markedRefill && !redoing;

        const fullBtn = makeActionKey({
          kind: fullDone ? 'approved' : 'primary',
          label: fullDone ? 'Full · marked' : 'Mark full',
          onClick: function () {
            const res = applyMeterMark(currentModel.placement, 'full', scale.sensor, null, o);
            statusMsg = res && res.message ? res.message : '';
            if (res && res.ok) {
              redoing = false;
            }
            draw();
          }
        });
        fullBtn.dataset.hook = 'meter-mark-full';

        const refillBtn = makeActionKey({
          kind: refillDone ? 'approved' : (scale.markedFull ? 'primary' : 'secondary'),
          label: refillDone ? 'Refill · marked' : 'Mark refill point',
          onClick: function () {
            const res = applyMeterMark(currentModel.placement, 'refill', scale.sensor, null, o);
            statusMsg = res && res.message ? res.message : '';
            if (res && res.ok) {
              redoing = false;
            }
            draw();
          }
        });
        refillBtn.dataset.hook = 'meter-mark-refill';

        actions.append(fullBtn, refillBtn);
        if (redoing && scale.marked) {
          const cancelRedo = el('button', 'btn quiet mc-scale-cancel', 'Cancel');
          cancelRedo.type = 'button';
          cancelRedo.addEventListener('click', function () {
            redoing = false;
            statusMsg = '';
            draw();
          });
          actions.appendChild(cancelRedo);
        }
        right.appendChild(actions);
      }

      const status = el('p', 'mc-status-note', statusMsg);
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.dataset.hook = 'meter-mark-status';
      status.hidden = !statusMsg;
      right.appendChild(status);

      body.appendChild(right);
      wrap.appendChild(body);
    }

    draw();
    return wrap;
  }

  /* ── Screen 3: The March To do ("Mark full and refill point", House A first) ── */

  function renderTodo(items, opts) {
    const o = opts || {};
    const list = Array.isArray(items) ? items : [];
    const getItems = typeof o.getItems === 'function' ? o.getItems : function () {
      return list;
    };
    const initial = getItems();
    const initialUnmarked = initial.filter(function (item) {
      return !readMeterScale(item).marked;
    });
    if (!initialUnmarked.length && !o.showDone) {
      return null;
    }

    const wrap = el('section', 'mc-todo');
    wrap.dataset.hook = 'meter-todo';
    let selectedId = o.activeId || (initialUnmarked[0] ? initialUnmarked[0].id : (initial[0] ? initial[0].id : ''));
    let statusMsg = '';

    function draw() {
      const currentList = getItems();
      const unmarked = currentList.filter(function (item) {
        return !readMeterScale(item).marked;
      });
      if (!unmarked.length && !o.showDone) {
        wrap.hidden = true;
        wrap.replaceChildren();
        return;
      }
      wrap.hidden = false;
      wrap.replaceChildren();

      const pool = unmarked.length ? unmarked : currentList;
      let active = pool.find(function (item) {
        return item.id === selectedId;
      });
      if (!active) {
        active = pool[0];
        selectedId = active ? active.id : '';
      }
      if (!active) {
        return;
      }

      const scale = readMeterScale(active);
      const step = scale.step;
      const done = step >= 2;
      const wide = o.width ? o.width >= 560 : (typeof window === 'undefined' || window.innerWidth >= 560);

      /* Header */
      const head = el('header', 'mc-todo-head');
      const headLeft = el('div', 'mc-todo-head-left');
      const badge = el('span', 'mc-todo-chip' + (done ? ' mc-todo-chip--done' : ''), done ? 'Done' : 'To do');
      badge.dataset.hook = 'meter-todo-chip';
      headLeft.appendChild(badge);
      const todoHeading = active.todoHeading || 'Mark full and refill point';
      headLeft.appendChild(el('h3', 'mc-title', todoHeading));
      const todoSub = active.todoSubtitle || active.todoTitle || active.shortName || active.title || '';
      if (todoSub) {
        headLeft.appendChild(el('span', 'mc-subtitle', '· ' + todoSub));
      }
      head.appendChild(headLeft);

      const whenText = done
        ? 'marked ' + (scale.fullAt || 'full') + (scale.refillAt ? ' and ' + scale.refillAt : '')
        : (active.todoWhen || '3rd week of March, before planting');
      head.appendChild(el('span', 'mc-todo-when', whenText));
      wrap.appendChild(head);

      /* Main 2-column body: Tank + 3 steps + 2 keys */
      const body = el('div', 'mc-todo-body');
      const tankTitle = (active.tankLabel || active.shortName || active.title || 'Meter') + ': the sensor’s own reading, %';
      body.appendChild(tankSvg({
        title: tankTitle,
        reading: scale.sensor,
        fullSensor: scale.fullSensor,
        refillSensor: scale.refillSensor,
        markedFull: scale.markedFull,
        markedRefill: scale.markedRefill,
        fullDate: scale.fullAt,
        refillDate: scale.refillAt,
        estimated: scale.estimated,
        compact: !wide,
        width: wide ? 308 : 300
      }));

      const right = el('div', 'mc-todo-side');
      const ol = el('ol', 'mc-steps');
      for (let i = 0; i < STEPS.length; i++) {
        const isDone = i === 0 ? step >= 1 : i === 1 ? step >= 1 : step >= 2;
        const isCurrent = !isDone && (i === (step === 0 ? 0 : 2));
        const li = el('li', 'mc-step' + (isDone ? ' is-done' : isCurrent ? ' is-current' : ''));
        const marker = el('span', 'mc-step-num');
        marker.setAttribute('aria-hidden', 'true');
        if (isDone) {
          const chk = sv('svg', { viewBox: '0 0 14 14', width: 14, height: 14, 'aria-hidden': 'true' });
          svgPath(chk, 'M3 7.2L5.8 10L11 4.2', { stroke: '#ffffff', strokeWidth: 2.2 });
          marker.appendChild(chk);
        } else {
          marker.textContent = String(i + 1);
        }
        const copy = el('div', 'mc-step-copy');
        copy.appendChild(el('strong', 'mc-step-title', STEPS[i][0]));
        copy.appendChild(el('span', 'mc-step-sub', STEPS[i][1]));
        li.append(marker, copy);
        ol.appendChild(li);
      }
      right.appendChild(ol);

      const actions = el('div', 'mc-todo-actions');
      const fullKey = makeActionKey({
        kind: scale.markedFull ? 'approved' : 'primary',
        label: scale.markedFull ? 'Full · marked' : 'Mark full',
        onClick: function () {
          const res = applyMeterMark(active.placement, 'full', scale.sensor, null, o);
          statusMsg = res && res.message ? res.message : '';
          draw();
        }
      });
      fullKey.dataset.hook = 'meter-todo-full';

      const refillKey = makeActionKey({
        kind: scale.markedRefill ? 'approved' : (scale.markedFull ? 'primary' : 'secondary'),
        label: scale.markedRefill ? 'Refill · marked' : 'Mark refill point',
        onClick: function () {
          const res = applyMeterMark(active.placement, 'refill', scale.sensor, null, o);
          statusMsg = res && res.message ? res.message : '';
          draw();
        }
      });
      refillKey.dataset.hook = 'meter-todo-refill';

      actions.append(fullKey, refillKey);
      right.appendChild(actions);

      const status = el('p', 'mc-status-note', statusMsg);
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.dataset.hook = 'meter-todo-status';
      status.hidden = !statusMsg;
      right.appendChild(status);

      body.appendChild(right);
      wrap.appendChild(body);

      /* Remaining unmarked meters list (House A first when unmarked meters sit in House A) */
      if (unmarked.length) {
        const foot = el('div', 'mc-todo-foot');
        const footHead = el('div', 'mc-todo-foot-head');
        const hasHouseA = unmarked.some(function (item) {
          return Boolean(item && isHouseA(item.garden));
        });
        const leftLabel = unmarked.length === 1
          ? '1 meter left'
          : unmarked.length + ' meters left' + (hasHouseA ? ' · House A first' : '');
        const leftCount = el('span', 'mc-todo-left', leftLabel);
        leftCount.dataset.hook = 'meter-todo-remaining';
        footHead.appendChild(leftCount);

        const openCardBtn = el('button', 'btn small mc-todo-open-card', 'Open meter card');
        openCardBtn.type = 'button';
        openCardBtn.dataset.hook = 'meter-todo-card-open';
        openCardBtn.addEventListener('click', function () {
          if (typeof o.onOpenCard === 'function') {
            o.onOpenCard(active);
          } else if (active.placement && active.placement.id) {
            openCard(active.placement.id);
          } else {
            openCardModel(active, o);
          }
        });
        footHead.appendChild(openCardBtn);
        foot.appendChild(footHead);

        if (unmarked.length > 1) {
          const pills = el('div', 'mc-todo-list');
          pills.setAttribute('role', 'group');
          pills.setAttribute('aria-label', 'Unmarked meters');
          for (let i = 0; i < unmarked.length; i++) {
            const item = unmarked[i];
            const itemScale = readMeterScale(item);
            const btn = el('button', 'mc-todo-item' + (item.id === active.id ? ' is-active' : ''));
            btn.type = 'button';
            btn.dataset.hook = 'meter-todo-item';
            btn.setAttribute('aria-pressed', String(item.id === active.id));
            btn.appendChild(el('span', 'mc-todo-item-name', item.listLabel || item.shortName || item.title));
            const tag = itemScale.markedFull
              ? 'full marked'
              : (itemScale.sensor != null ? Math.round(itemScale.sensor) + '%' : 'estimated');
            btn.appendChild(el('span', 'mc-todo-item-meta', tag));
            btn.addEventListener('click', function () {
              selectedId = item.id;
              statusMsg = '';
              draw();
            });
            pills.appendChild(btn);
          }
          foot.appendChild(pills);
        }
        wrap.appendChild(foot);
      }
    }

    draw();
    return wrap;
  }

  /* ── Native modal dialog (with light-dismiss fallback per Modern Web Guidance) ── */

  function attachLightDismissFallback(dialog) {
    if (typeof HTMLDialogElement === 'undefined' || 'closedBy' in HTMLDialogElement.prototype) {
      return;
    }
    const isOutside = function (e) {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', function (e) {
      pressedOutside = isOutside(e);
    });
    dialog.addEventListener('pointerup', function (e) {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    });
  }

  function close() {
    activeReturnFn = null;
    if (activeDialog) {
      const dlg = activeDialog;
      activeDialog = null;
      if (dlg.open) {
        dlg.close();
      }
      dlg.remove();
    }
  }

  function openDialog(buildContent, kind, onReturn) {
    close();
    const id = 'mcDlgTitle' + (++dialogSeq);
    const dialog = el('dialog', 'mc-dialog mc-dialog--' + kind);
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-labelledby', id);
    activeReturnFn = typeof onReturn === 'function' ? onReturn : null;

    const dismiss = function () {
      const ret = activeReturnFn;
      close();
      if (ret) {
        ret();
      }
    };
    const content = buildContent(id, dismiss);
    dialog.appendChild(content);
    attachLightDismissFallback(dialog);
    dialog.addEventListener('close', function () {
      if (activeDialog === dialog) {
        activeDialog = null;
        const ret = activeReturnFn;
        activeReturnFn = null;
        dialog.remove();
        if (ret) {
          ret();
        }
      }
    });
    document.body.appendChild(dialog);
    activeDialog = dialog;
    dialog.showModal();
    return dialog;
  }

  function openCardModel(model, opts) {
    const o = opts || {};
    return openDialog(function (titleId, dismiss) {
      return renderCard(model, Object.assign({}, o, {
        inDialog: true,
        titleId: titleId,
        onClose: dismiss,
        onOpenScale: function (cardModel) {
          openScaleSheetModel(cardModel, Object.assign({}, o, {
            returnToCard: function () {
              const refreshed = model.placement && model.placement.id
                ? buildLiveModel(model.placement.id) || cardModel
                : cardModel;
              openCardModel(refreshed, o);
            }
          }));
        }
      }));
    }, 'card');
  }

  function openScaleSheetModel(model, opts) {
    const o = opts || {};
    return openDialog(function (titleId, dismiss) {
      return renderScaleSheet(model, Object.assign({}, o, {
        inDialog: true,
        titleId: titleId,
        onClose: dismiss,
        getModel: function () {
          return model.placement && model.placement.id
            ? buildLiveModel(model.placement.id) || model
            : model;
        }
      }));
    }, 'scale', o.returnToCard);
  }

  /* ── Live plan adapters (reading from LRFApp, LRFEquipment, LRFWaterFeed) ── */

  function isHouseA(garden) {
    return Boolean(garden && /\bhouse\s*a\b/i.test(String(garden.name || '')));
  }

  function isCovered(garden) {
    return Boolean(garden && (garden.type === 'greenhouse' || garden.type === 'tunnel' || /\b(house|greenhouse|tunnel|hoop)\b/i.test(String(garden.name || ''))));
  }

  function formatBedShort(bedDisplay) {
    const raw = String(bedDisplay || '').trim();
    if (!raw) {
      return 'bed';
    }
    return /^bed\b/i.test(raw) ? raw.toLowerCase() : 'bed ' + raw;
  }

  function collectPlacementReadings(book, placement) {
    const E = root.LRFEquipment;
    const voids = book.voids || {};
    const soilRows = Object.values(book.soil || {}).filter(function (r) {
      return r && r.id && !voids[r.id];
    });
    const startMs = Date.parse(placement.startAt);
    const endMs = placement.endAt ? Date.parse(placement.endAt) : Infinity;

    const matched = soilRows.filter(function (r) {
      if (E && typeof E.sameProbeSource === 'function' && !E.sameProbeSource(r, placement)) {
        return false;
      }
      const ms = Date.parse(r.at);
      if (!Number.isFinite(ms)) {
        return false;
      }
      if (Number.isFinite(startMs) && ms < startMs) {
        return false;
      }
      if (Number.isFinite(endMs) && ms > endMs) {
        return false;
      }
      return true;
    }).sort(function (a, b) {
      return Date.parse(a.at) - Date.parse(b.at);
    });

    /* Group observations close in time (within 15 min) into combined timeline points */
    const points = [];
    for (let i = 0; i < matched.length; i++) {
      const r = matched[i];
      const ms = Date.parse(r.at);
      let bucket = points.length && Math.abs(ms - points[points.length - 1].ms) <= 15 * 60000
        ? points[points.length - 1]
        : null;
      if (!bucket) {
        bucket = { ms: ms, sensor: null, pctUsable: null, ec: null, temp: null, dawn: false };
        points.push(bucket);
      }
      if (r.kind === 'soilmoisture') {
        bucket.sensor = numOrNull(r.value);
      } else if (r.kind === 'ec') {
        bucket.ec = numOrNull(r.value);
      } else if (r.kind === 'temperature') {
        bucket.temp = numOrNull(r.value);
      }
    }

    /* Supplement season history from daily summaries (book.soilDays) inside this placement's window */
    const dayOfMs = function (ms, row) {
      if (!Number.isFinite(ms)) {
        return null;
      }
      if (E && typeof E.isLegacyUtcDay === 'function' && E.isLegacyUtcDay(row)) {
        return new Date(ms).toISOString().slice(0, 10);
      }
      if (E && typeof E.farmDayOf === 'function' && row && row.timeZone) {
        try {
          return E.farmDayOf(ms, row.timeZone);
        } catch (_) {
          /* fall back to UTC date string below */
        }
      }
      return new Date(ms).toISOString().slice(0, 10);
    };
    const allPlacements = E && typeof E.activePlacements === 'function' ? E.activePlacements(book) : [];
    const dayRows = Object.values(book.soilDays || {}).filter(function (r) {
      if (!r || !r.id || voids[r.id] || !r.summary) {
        return false;
      }
      if (r.gardenId && placement.gardenId && r.gardenId !== placement.gardenId) {
        return false;
      }
      if (E && typeof E.sameProbeSource === 'function' && !E.sameProbeSource(r, placement)) {
        return false;
      }
      if (r.date) {
        const startDay = dayOfMs(startMs, r);
        const endDay = Number.isFinite(endMs) ? dayOfMs(endMs, r) : null;
        if (startDay && r.date < startDay) {
          return false;
        }
        if (endDay && r.date > endDay) {
          return false;
        }
      }
      return true;
    }).sort(function (a, b) {
      return String(a.date || '').localeCompare(String(b.date || ''));
    });

    const seasonPoints = [];
    for (let i = 0; i < dayRows.length; i++) {
      const d = dayRows[i];
      const sum = d.summary || {};
      const latestSec = (sum.soilmoisture && sum.soilmoisture[3]) ||
        (sum.ec && sum.ec[3]) ||
        (sum.temperature && sum.temperature[3]) ||
        null;
      const ms = latestSec ? latestSec * 1000 : Date.parse(d.date + 'T12:00:00Z');
      if (!Number.isFinite(ms)) {
        continue;
      }
      if (latestSec) {
        if (Number.isFinite(startMs) && ms < startMs) {
          continue;
        }
        if (Number.isFinite(endMs) && ms > endMs) {
          continue;
        }
        if (E && typeof E.resolvePlacement === 'function' && allPlacements.length && placement.id) {
          const res = E.resolvePlacement(allPlacements, d, new Date(ms).toISOString());
          if (res && res.status === 'matched' && res.placement && res.placement.id !== placement.id) {
            continue;
          }
        }
      }
      seasonPoints.push({
        ms: ms,
        sensor: sum.soilmoisture ? numOrNull(sum.soilmoisture[2]) : null,
        pctUsable: null,
        ec: sum.ec ? numOrNull(sum.ec[2]) : null,
        temp: sum.temperature ? numOrNull(sum.temperature[2]) : null,
        dawn: Boolean(sum.ec)
      });
    }

    for (let i = 0; i < points.length; i++) {
      seasonPoints.push(points[i]);
    }
    seasonPoints.sort(function (a, b) {
      return a.ms - b.ms;
    });

    /* Mark one dawn EC dot per calendar day (closest reading to 6 am local) */
    const markDawn = function (arr) {
      const byDay = new Map();
      for (let i = 0; i < arr.length; i++) {
        const pt = arr[i];
        if (pt.ec == null || !finite(pt.ms)) {
          continue;
        }
        const dt = new Date(pt.ms);
        const key = dt.getFullYear() + '-' + dt.getMonth() + '-' + dt.getDate();
        const dist = Math.abs(dt.getHours() + dt.getMinutes() / 60 - 6);
        const prev = byDay.get(key);
        if (!prev || dist < prev.dist) {
          byDay.set(key, { pt: pt, dist: dist });
        }
      }
      byDay.forEach(function (entry) {
        entry.pt.dawn = true;
      });
    };
    markDawn(points);
    markDawn(seasonPoints);

    return {
      raw: matched,
      points: points,
      seasonPoints: seasonPoints
    };
  }

  function collectRunTimes(book, placement) {
    const W = root.LRFWaterFeed;
    if (!W || typeof W.groups !== 'function') {
      return [];
    }
    const groups = W.groups(book, 'run') || [];
    const out = [];
    for (let i = 0; i < groups.length; i++) {
      const r = groups[i].chosen;
      if (!r || r.status === 'Skipped') {
        continue;
      }
      const matchesZone = placement.zoneId && r.zoneId === placement.zoneId;
      const matchesBed = placement.bedId && Array.isArray(r.beds) && r.beds.includes(placement.bedId);
      const matchesGarden = !placement.zoneId && r.gardenId === placement.gardenId;
      if (!matchesZone && !matchesBed && !matchesGarden) {
        continue;
      }
      const ms = Date.parse(r.at);
      if (Number.isFinite(ms)) {
        out.push(ms);
      }
    }
    return out;
  }

  function summarizePoints(pts) {
    let latestMoist = null;
    let latestEc = null;
    let latestTemp = null;
    let latestAt = null;
    for (let i = pts.length - 1; i >= 0; i--) {
      const pt = pts[i];
      if (latestAt == null && finite(pt.ms)) {
        latestAt = pt.ms;
      }
      if (latestMoist == null && pt.sensor != null) {
        latestMoist = pt.sensor;
      }
      if (latestEc == null && pt.ec != null) {
        latestEc = pt.ec;
      }
      if (latestTemp == null && pt.temp != null) {
        latestTemp = pt.temp;
      }
    }
    const dawnEcs = pts.filter(function (p) {
      return p.dawn && p.ec != null;
    });
    const dawnEc = dawnEcs.length ? dawnEcs[dawnEcs.length - 1].ec : null;
    let ecTrend = '';
    if (dawnEcs.length >= 2) {
      const diff = dawnEcs[dawnEcs.length - 1].ec - dawnEcs[0].ec;
      ecTrend = Math.abs(diff) < 0.08 ? 'steady' : diff > 0 ? 'rising' : 'falling';
    }
    const temps = pts.map(function (p) {
      return p.temp;
    }).filter(finite);
    return {
      latestMoist: latestMoist,
      latestEc: latestEc,
      latestTemp: latestTemp,
      latestAt: latestAt,
      dawnEc: dawnEc,
      ecTrend: ecTrend,
      tempMin: temps.length >= 2 ? Math.min.apply(null, temps) : null,
      tempMax: temps.length >= 2 ? Math.max.apply(null, temps) : null
    };
  }

  function buildLiveModel(placementOrId) {
    const App = root.LRFApp;
    const E = root.LRFEquipment;
    if (!App || !App.state || !App.state.plan || !E) {
      return null;
    }
    const plan = App.state.plan;
    const book = plan.lrfNext?.waterFeed || {};
    const placements = E.activePlacements(book);
    const placement = typeof placementOrId === 'string'
      ? placements.find(function (p) {
        return p.id === placementOrId;
      })
      : placementOrId;
    if (!placement) {
      return null;
    }

    const desc = E.describePlacement(placement, plan, book);
    const garden = (plan.gardens || []).find(function (g) {
      return g.id === placement.gardenId;
    });
    const zone = placement.zoneId && book.zones ? book.zones[placement.zoneId] : null;
    const data = collectPlacementReadings(book, placement);
    const pts = data.points.length ? data.points : data.seasonPoints;
    const sum = summarizePoints(pts);

    const gardenSoil = Object.values(book.soil || {}).filter(function (r) {
      return r && !book.voids?.[r.id] && r.gardenId === placement.gardenId;
    });
    const runGroups = root.LRFWaterFeed ? root.LRFWaterFeed.groups(book, 'run') : [];
    const health = E.probeHealth({
      source: placement,
      readings: gardenSoil,
      placements: placements,
      waterings: runGroups,
      plan: plan,
      gardenId: placement.gardenId,
      now: Date.now()
    });

    const statusBits = [];
    if (health && health.battery && health.battery.status !== 'unknown') {
      statusBits.push(health.battery.low ? 'battery low' : 'battery good');
    }
    if (health && health.status === 'suspect') {
      statusBits.push('check meter');
    } else if (health && health.freshness && health.freshness.status === 'stale') {
      statusBits.push('over 15 min old');
    }

    const headPlace = desc.zoneName || desc.gardenName;
    const bedPart = formatBedShort(desc.bedDisplay);
    const bedCap = bedPart ? bedPart.charAt(0).toUpperCase() + bedPart.slice(1) : 'Bed';
    const spotPart = desc.spot ? ' · ' + desc.spot : '';
    const title = headPlace + ' · ' + bedPart + spotPart;
    const shortName = (desc.gardenName ? desc.gardenName + ' ' : '') + bedPart + (desc.spot ? ' (' + desc.spot + ')' : '') + ' meter';
    const tankLabel = bedCap + ' meter';
    const subParts = ['Ecowitt meter' + (placement.depthIn != null ? ', ' + placement.depthIn + ' in deep' : '')];
    if (sum.latestAt != null) {
      subParts.push('read ' + formatClockTime(new Date(sum.latestAt)));
    } else {
      subParts.push('no readings yet');
    }

    return {
      id: placement.id,
      placement: placement,
      book: book,
      plan: plan,
      zone: zone,
      garden: garden,
      title: title,
      shortName: shortName,
      tankLabel: tankLabel,
      listLabel: desc.gardenName + ' · ' + bedPart + spotPart,
      todoSubtitle: desc.gardenName + ' · ' + bedPart + spotPart,
      todoWhen: isCovered(garden) ? '3rd week of March, before planting' : 'At the bucket test',
      subtitle: subParts.join(' · '),
      statusLine: statusBits.join(' · '),
      healthTone: health && health.battery && health.battery.low ? 'low' : (sum.latestAt != null ? 'ok' : 'unknown'),
      sensor: sum.latestMoist,
      nowEc: sum.latestEc,
      dawnEc: sum.dawnEc,
      ecTrend: sum.ecTrend,
      nowTemp: sum.latestTemp,
      tempMin: sum.tempMin,
      tempMax: sum.tempMax,
      history: pts,
      ranges: {
        '24h': filterRangeSeries(pts, '24h'),
        '7d': filterRangeSeries(pts, '7d'),
        season: data.seasonPoints
      },
      runTimes: collectRunTimes(book, placement)
    };
  }

  function sortUnmarkedModels(models) {
    return models.slice().sort(function (a, b) {
      const ha = isHouseA(a.garden) ? 0 : isCovered(a.garden) ? 1 : 2;
      const hb = isHouseA(b.garden) ? 0 : isCovered(b.garden) ? 1 : 2;
      if (ha !== hb) {
        return ha - hb;
      }
      const ga = String(a.garden?.name || '');
      const gb = String(b.garden?.name || '');
      const gcmp = ga.localeCompare(gb);
      if (gcmp !== 0) {
        return gcmp;
      }
      const ba = String(a.placement?.bedLabel || a.placement?.bedId || '');
      const bb = String(b.placement?.bedLabel || b.placement?.bedId || '');
      const bcmp = ba.localeCompare(bb, undefined, { numeric: true });
      if (bcmp !== 0) {
        return bcmp;
      }
      const sa = SPOT_ORDER[a.placement?.spot] ?? 9;
      const sb = SPOT_ORDER[b.placement?.spot] ?? 9;
      if (sa !== sb) {
        return sa - sb;
      }
      return String(a.id || '').localeCompare(String(b.id || ''));
    });
  }

  function unmarkedLiveModels(gardenId) {
    const App = root.LRFApp;
    const E = root.LRFEquipment;
    if (!App || !App.state || !App.state.ready || !App.feature('water') || !E) {
      return [];
    }
    const book = App.state.plan?.lrfNext?.waterFeed || {};
    const current = E.activePlacements(book).filter(function (p) {
      if (p.endAt != null) {
        return false;
      }
      if (gardenId && p.gardenId !== gardenId) {
        return false;
      }
      return true;
    });
    const models = [];
    for (let i = 0; i < current.length; i++) {
      const m = buildLiveModel(current[i]);
      if (m && !readMeterScale(m).marked) {
        models.push(m);
      }
    }
    return sortUnmarkedModels(models);
  }

  function todoCard(gardenId, opts) {
    const App = root.LRFApp;
    if (!App || !App.state || !App.state.ready || !App.feature('water') || !canSaveMarks(opts)) {
      return null;
    }
    const items = unmarkedLiveModels(gardenId);
    if (!items.length) {
      return null;
    }
    return renderTodo(items, Object.assign({
      getItems: function () {
        return unmarkedLiveModels(gardenId);
      },
      onOpenCard: function (item) {
        openCard(item.id);
      }
    }, opts || {}));
  }

  function openCard(placementOrId, opts) {
    const model = placementOrId && typeof placementOrId === 'object' && placementOrId.title && !placementOrId.startAt
      ? placementOrId
      : buildLiveModel(placementOrId);
    if (!model) {
      return null;
    }
    return openCardModel(model, opts);
  }

  function openScaleSheet(placementOrId, opts) {
    const model = placementOrId && typeof placementOrId === 'object' && placementOrId.title && !placementOrId.startAt
      ? placementOrId
      : buildLiveModel(placementOrId);
    if (!model) {
      return null;
    }
    return openScaleSheetModel(model, opts);
  }

  function openForSource(gardenId, sampleRow, opts) {
    const App = root.LRFApp;
    const E = root.LRFEquipment;
    if (!App || !App.state || !App.state.plan || !E || !sampleRow) {
      return null;
    }
    const plan = App.state.plan;
    const book = plan.lrfNext?.waterFeed || {};
    const placements = E.activePlacements(book);
    const res = E.resolvePlacement(placements, sampleRow, sampleRow.at);
    if (res && res.status === 'matched' && res.placement) {
      return openCard(res.placement, opts);
    }
    const matching = placements.find(function (p) {
      return p.gardenId === gardenId && p.endAt == null && E.sameProbeSource(sampleRow, p);
    });
    if (matching) {
      return openCard(matching, opts);
    }
    const garden = (plan.gardens || []).find(function (g) {
      return g.id === gardenId;
    });
    const virtualPlacement = {
      id: 'unplaced-' + (sampleRow.gateway || '') + '-' + (sampleRow.channel || ''),
      gateway: sampleRow.gateway,
      gatewayId: sampleRow.gatewayId || E.gatewaySlug(sampleRow.gateway),
      channel: sampleRow.channel,
      gardenId: gardenId,
      bedId: '',
      bedLabel: 'unplaced',
      zoneId: null,
      startAt: '1970-01-01T00:00:00.000Z',
      endAt: null
    };
    const data = collectPlacementReadings(book, virtualPlacement);
    const pts = data.points.length ? data.points : data.seasonPoints;
    const sum = summarizePoints(pts);
    const chNum = String(sampleRow.channel || '').split('ch').at(-1);
    const gName = garden ? garden.name : 'Garden';
    return openCardModel({
      id: virtualPlacement.id,
      placement: null,
      book: book,
      plan: plan,
      garden: garden,
      title: gName + ' · channel ' + chNum,
      shortName: gName + ' channel ' + chNum + ' meter',
      subtitle: 'Ecowitt meter · not placed on a bed yet' + (sum.latestAt != null ? ' · read ' + formatClockTime(new Date(sum.latestAt)) : ''),
      statusLine: '',
      healthTone: sum.latestAt != null ? 'ok' : 'unknown',
      sensor: sum.latestMoist,
      nowEc: sum.latestEc,
      dawnEc: sum.dawnEc,
      ecTrend: sum.ecTrend,
      nowTemp: sum.latestTemp,
      tempMin: sum.tempMin,
      tempMax: sum.tempMax,
      history: pts,
      ranges: {
        '24h': filterRangeSeries(pts, '24h'),
        '7d': filterRangeSeries(pts, '7d'),
        season: data.seasonPoints
      },
      runTimes: []
    }, opts);
  }

  const api = {
    readMeterScale: readMeterScale,
    applyMeterMark: applyMeterMark,
    tankSvg: tankSvg,
    historyChartsSvg: historyChartsSvg,
    renderCard: renderCard,
    renderScaleSheet: renderScaleSheet,
    renderTodo: renderTodo,
    todoCard: todoCard,
    unmarkedMeters: unmarkedLiveModels,
    openCard: openCard,
    openScaleSheet: openScaleSheet,
    openForSource: openForSource,
    close: close
  };

  root.LRFMeterView = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
