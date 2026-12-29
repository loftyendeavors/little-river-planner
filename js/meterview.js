/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Marking a soil meter: the To do ("Mark full and refill point", House A first) and the meter's own scale, drawn as a tank. Its page is
 * js/soilmeterview.js. The rules work the figures out; readMeterScale reads them and applyMeterMark keeps a mark. */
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
  const SPOT_ORDER = { door: 0, middle: 1, back: 2 };
  const STEPS = [
    ['Soak the bed', 'water it through the evening before'],
    ['Next morning: Mark full', 'its reading becomes the top of Ideal'],
    ['First hot day: Mark refill point', 'leaves droop at midday, recover by evening']
  ];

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
      steer: base.steer || '#2d6585',
      run: base.run || '#3f7fc0',
      runDeep: base.runDeep || '#1d4f8a',
      refillLine: base.refillLine || '#3f566a',
      refillInk: base.refillInk || '#24394b',
      ec: '#3a5a86',
      temp: '#2b7a78',
      tankEdge: '#9fb3bf',
      tankPaleLine: '#c3ccc6',
      tankPaleEdge: '#d3dbd6',
      tankPaleText: '#7d8c84',
      tankWet: '#e4eef9',
      tankIdeal: '#e3f1e7',
      tankNear: '#dcebe6',
      tankDry: '#cdd8e0',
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

  /* ── A meter on its own scale: % of usable water, its bands and its marks, all from the rules ── */

  /**
   * The one function through which the meter card, March To do and scale sheet read
   * % of usable water, band source ('meter' | 'table'), and full/refill mark state.
   * The rules work the figures out (LRFCore.meterReading, in buildLiveModel). Until a meter is marked, pctUsable stays null and
   * bands stay estimated.
   */
  function readMeterScale(input) {
    const src = input || {};
    const placement = src.placement || null;
    const directScale = src.scale || null;
    const coreBands = src.bands || null;
    const readingObj = src.meterReading || null;

    const marks = (directScale && directScale.marks) ||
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
        (coreBands && (coreBands.fullSensor ?? coreBands.tableFull))
      );
    const refillSensor = markedRefill
      ? numOrNull(refillMark.reading)
      : numOrNull(
        (directScale && directScale.refillSensor) ??
        (coreBands && (coreBands.refillSensor ?? coreBands.tableRefill))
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
      : (refillAt || fullAt || null);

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
      marks: outMarks
    };
  }

  /** A window that only looks saves nothing. */
  function canSaveMarks(opts) {
    const App = root.LRFApp;
    return typeof opts?.onMark === 'function' || Boolean(App && !App.windowState?.());
  }
  /** Marks are kept with a meter's place on a bed. A deep meter tells whether water passes the roots, so it is never marked. */
  function canMark(opts, placement) {
    return typeof opts?.onMark === 'function' || Boolean(placement && canSaveMarks(opts) && !root.LRFEquipment.isDeepMeter(placement));
  }

  const MARK_WITHIN_MS = 3 * 3600000;   // the ground moves in hours: a mark on an older reading would set the scale wrong
  /** Keep "Mark full" or "Mark refill point" with the meter's reading of now. */
  function applyMeterMark(model, which, opts) {
    const o = opts || {};
    const placement = model.placement;
    const kind = which === 'refill' ? 'refill' : 'full';
    const val = numOrNull(model.sensor);
    const stamp = new Date().toISOString();

    if (typeof o.onMark === 'function') {
      return o.onMark({ placement: placement, which: kind, reading: val, at: stamp });
    }
    if (val == null) {
      return { ok: false, message: 'Read the meter first so this mark has a sensor reading.' };
    }
    if (Date.now() - model.readAt > MARK_WITHIN_MS) {
      return { ok: false, message: 'Its last reading is from ' + formatFullDate(model.readAt) + ', ' + formatClockTime(new Date(model.readAt)) + '. Mark it on a fresh one.' };
    }
    const App = root.LRFApp;
    try {
      const book = App.state.plan?.lrfNext?.waterFeed || {};
      const res = root.LRFEquipment.markMeter(book, placement.id, kind, { reading: val, at: stamp }, { plan: App.state.plan, now: Date.now() });
      const label = (model.listLabel || model.shortName || 'Meter') + (kind === 'full' ? ': marked full' : ': refill point marked');
      const saved = App.saveWaterFeed(res.book, label, res.undoBook);
      if (saved && root.LRFUI && typeof root.LRFUI.toast === 'function') {
        root.LRFUI.toast(label, { label: 'Undo', run: App.undo });
      }
      return { ok: Boolean(saved), message: saved ? label + ' at ' + Math.round(val) + '%.' : 'Could not save mark.' };
    } catch (ex) {
      return { ok: false, message: ex && ex.message ? ex.message : 'Could not save mark.' };
    }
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

  /* ── The scale sheet ── */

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
      const writable = canMark(o, currentModel.placement);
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
        const deep = currentModel.placement && root.LRFEquipment.isDeepMeter(currentModel.placement);
        right.appendChild(el('p', 'mc-scale-note', (scale.sensor != null ? 'Sensor reads ' + Math.round(scale.sensor) + '% now. ' : 'No sensor reading saved yet. ') +
          (deep ? 'A deep meter shows whether water passes the roots. It needs no marks.'
            : !currentModel.placement ? 'Place it on a bed first. Then its full and refill points can be marked.'
              : 'Bands stay estimated from the soil table until it is marked.')));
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
            const res = applyMeterMark(currentModel, 'full', o);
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
            const res = applyMeterMark(currentModel, 'refill', o);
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

  /* ── The To do ("Mark full and refill point", House A first) ── */

  function renderTodo(items, opts) {
    const o = opts || {};
    const list = Array.isArray(items) ? items : [];
    const getItems = typeof o.getItems === 'function' ? o.getItems : function () {
      return list;
    };
    const initial = list.length ? list : getItems();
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

    function draw(known) {
      const currentList = known || getItems();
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
        headLeft.appendChild(el('span', 'mc-subtitle', todoSub));
      }
      head.appendChild(headLeft);

      const whenText = done
        ? 'marked ' + (scale.fullAt || 'full') + (scale.refillAt ? ' and ' + scale.refillAt : '')
        : (active.todoWhen || 'At the bucket test');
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
          const res = applyMeterMark(active, 'full', o);
          statusMsg = res && res.message ? res.message : '';
          draw();
        }
      });
      fullKey.dataset.hook = 'meter-todo-full';

      const refillKey = makeActionKey({
        kind: scale.markedRefill ? 'approved' : (scale.markedFull ? 'primary' : 'secondary'),
        label: scale.markedRefill ? 'Refill · marked' : 'Mark refill point',
        onClick: function () {
          const res = applyMeterMark(active, 'refill', o);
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

        const openCardBtn = el('button', 'btn small mc-todo-open-card', 'Open its page');
        openCardBtn.type = 'button';
        openCardBtn.dataset.hook = 'meter-todo-card-open';
        openCardBtn.addEventListener('click', function () {
          o.onOpenCard(active);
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
              if (o.onChoose) {
                o.onChoose(item.id);
              }
              draw();
            });
            pills.appendChild(btn);
          }
          foot.appendChild(pills);
        }
        wrap.appendChild(foot);
      }
    }

    draw(initial);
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

  const MARK_AHEAD_DAYS = 14;
  /** When a meter's marks are wanted: from two weeks before its bed is planted, since the soak before planting sets "full", and as
      long as a crop stands there. An empty bed in winter asks for nothing. `next` is the planting an empty bed waits for. */
  function marksDue(placement) {
    const App = root.LRFApp;
    const eng = App.state.engine;
    const today = root.LRFEngine.s2d(App.today());
    const planted = eng.cropsAt(placement.bedId, today).length > 0;
    const next = planted ? null : eng.nextPlanting(placement.bedId, today)?.field || null;
    return { next: next, now: planted || Boolean(next && root.LRFEngine.dayDiff(next, today) <= MARK_AHEAD_DAYS) };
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
    const own = root.LRFSoilMeter.look(App.state.engine, book, placement, Date.now());
    const readAt = own.points.findLast(function (p) {
      return p.sensor !== null;
    })?.ms ?? null;

    const due = marksDue(placement);
    const bedPart = formatBedShort(desc.bedDisplay);
    const bedCap = bedPart ? bedPart.charAt(0).toUpperCase() + bedPart.slice(1) : 'Bed';
    const spotPart = desc.spot ? ' · ' + desc.spot : '';
    const shortName = (desc.gardenName ? desc.gardenName + ' ' : '') + bedPart + (desc.spot ? ' (' + desc.spot + ')' : '') + ' meter';
    const tankLabel = bedCap + ' meter';
    return {
      id: placement.id,
      placement: placement,
      book: book,
      plan: plan,
      garden: garden,
      shortName: shortName,
      tankLabel: tankLabel,
      listLabel: desc.gardenName + ' · ' + bedPart + spotPart,
      todoSubtitle: desc.gardenName + ' · ' + bedPart + spotPart,
      todoWhen: due.next && isCovered(garden) ? 'Before planting, ' + formatFullDate(due.next) : 'At the bucket test',
      bands: own.bands,
      meterReading: { sensor: own.sensor, pctUsable: own.level },
      sensor: own.sensor,
      readAt: readAt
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

  function unmarkedLiveModels(gardenId, dueOnly) {
    const App = root.LRFApp;
    const E = root.LRFEquipment;
    if (!App || !App.state || !App.state.ready || !App.feature('water') || !E) {
      return [];
    }
    const book = App.state.plan?.lrfNext?.waterFeed || {};
    const models = E.unmarked(book, App.today(), { plan: App.state.plan })
      .filter(p => !E.isSteppedOut(p) && (!gardenId || p.gardenId === gardenId) && App.shows().inGarden(p.gardenId) && (!dueOnly || marksDue(p).now))
      .map(buildLiveModel).filter(Boolean);
    return sortUnmarkedModels(models);
  }

  let todoMeter = '';   // the meter chosen in the To do: Today draws the card again every minute, and a key must not go back to the first one
  /** The meters to mark, of one garden or of all. With `dueOnly`, those whose marks are wanted now. */
  function todoCard(gardenId, opts) {
    const App = root.LRFApp;
    if (!App || !App.state || !App.state.ready || !App.feature('water') || !canSaveMarks(opts)) {
      return null;
    }
    const items = unmarkedLiveModels(gardenId, opts?.dueOnly);
    if (!items.length) {
      return null;
    }
    return renderTodo(items, Object.assign({
      getItems: function () {
        return unmarkedLiveModels(gardenId, opts?.dueOnly);
      },
      onOpenCard: function (item) {
        root.LRFWaterView.openGarden(item.placement.gardenId, { show: 'meters', meter: item.id });
      },
      activeId: todoMeter,
      onChoose: function (id) {
        todoMeter = id;
      }
    }, opts || {}));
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

  const api = {
    readMeterScale: readMeterScale,
    applyMeterMark: applyMeterMark,
    tankSvg: tankSvg,
    renderScaleSheet: renderScaleSheet,
    renderTodo: renderTodo,
    todoCard: todoCard,
    unmarkedMeters: unmarkedLiveModels,
    openScaleSheet: openScaleSheet,
    close: close
  };

  root.LRFMeterView = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
