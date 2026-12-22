/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — shared drawing pieces for Water, Feed, meters and the season (#857).
 * Pure drawing functions that take plain figure objects and return SVG or DOM elements.
 * Style standard: docs/design/water-and-steering/STYLE.md and round 21 boards (R21, ZoneChart, RootZone, Feed).
 * No rules math, no saved data, no page wiring.
 */
(function (root) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  let defsSeq = 0;

  const COLORS = Object.freeze({
    ground: 'var(--w-ground)', card: 'var(--w-card)', ink: 'var(--w-ink)', soft: 'var(--w-soft)', mute: 'var(--w-mute)',
    line: 'var(--w-line)', rowPale: 'var(--w-row-pale)', green: 'var(--w-green)', greenPale: 'var(--w-green-pale)',
    dry: 'var(--w-dry)', near: 'var(--w-near)', ideal: 'var(--w-ideal)', wet: 'var(--w-wet)',
    bandDry: 'var(--w-band-dry)', bandIdeal: 'var(--w-band-ideal)', bandWet: 'var(--w-band-wet)',
    amber: 'var(--w-amber)', amberFill: 'var(--w-amber-fill)', amberPale: 'var(--w-amber-pale)',
    steer: 'var(--w-steer)', steerPale: 'var(--w-steer-pale)', steerEdge: 'var(--w-steer-edge)',
    needs: 'var(--w-needs)', run: 'var(--w-run)', runDeep: 'var(--w-run-deep)', slate: 'var(--w-slate)',
    more: 'var(--w-more)', morePale: 'var(--w-more-pale)', less: 'var(--w-less)', lessPale: 'var(--w-less-pale)',
    hold: 'var(--w-hold)', holdPale: 'var(--w-hold-pale)', ghost: 'var(--w-ghost)', ghostFill: 'var(--w-ghost-fill)',
    barBase: 'var(--w-bar-base)', aimBand: 'var(--w-aim-band)', aimText: 'var(--w-aim-text)',
    refillLine: 'var(--w-refill-line)', refillBg: 'var(--w-refill-bg)', refillInk: 'var(--w-refill-ink)',
    meterEdge: 'var(--w-meter-edge)', trendBlue: 'var(--w-trend-blue)', leak: 'var(--w-leak)'
  });

  const CHART_TONES = Object.freeze({
    pillArrow: 'var(--w-pill-arrow)',
    gradWetTop: 'var(--w-grad-wet-top)', gradWetBot: 'var(--w-grad-wet-bot)',
    gradIdealTop: 'var(--w-grad-ideal-top)', gradIdealMid: 'var(--w-grad-ideal-mid)', gradIdealBot: 'var(--w-grad-ideal-bot)',
    gradNearTop: 'var(--w-grad-near-top)', gradNearBot: 'var(--w-grad-near-bot)',
    gradDryTop: 'var(--w-grad-dry-top)', gradDryMid: 'var(--w-grad-dry-mid)', gradDryBot: 'var(--w-grad-dry-bot)',
    gradRunFutTop: 'var(--w-grad-run-fut-top)', gradRunFutBot: 'var(--w-grad-run-fut-bot)',
    soilDot: 'var(--w-soil-dot)', soilDotDeep: 'var(--w-soil-dot-deep)',
    scaleInk: 'var(--w-scale-ink)', weekInk: 'var(--w-week-ink)',
    barLine: 'var(--w-bar-line)', barMaxLine: 'var(--w-bar-max-line)', barChanged: 'var(--w-bar-changed)',
    track: 'var(--w-track)'
  });

  const ELEMENT_NAMES = Object.freeze({
    N: 'nitrogen', P: 'phosphorus', K: 'potassium', Ca: 'calcium', Mg: 'magnesium', S: 'sulfur'
  });

  const RZ_META = Object.freeze({
    below: { word: 'Too dry', color: COLORS.dry, bandFill: COLORS.bandDry },
    near: { word: 'Getting dry', color: COLORS.near, bandFill: COLORS.amberPale },
    opt: { word: 'Ideal', color: COLORS.ideal, bandFill: COLORS.bandIdeal },
    full: { word: 'Too wet', color: COLORS.wet, bandFill: COLORS.bandWet }
  });

  const TREND_WORDS = Object.freeze({
    rising: 'rising',
    steady: 'steady',
    falling: 'falling',
    disagree: 'readings disagree',
    'readings disagree': 'readings disagree',
    none: 'no test',
    'no test': 'no test'
  });

  function n1(value) {
    return Number(value).toFixed(1);
  }

  function clamp(value, lo, hi) {
    return Math.min(hi, Math.max(lo, value));
  }

  function cleanNum(value) {
    const rounded = Math.round(Number(value) * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  /** State of the root zone from % of usable water and refill threshold %. */
  function rzState(level, refill) {
    const dry = Number.isFinite(refill) ? refill : 50;
    const val = Number(level);
    if (val < dry) {
      return 'below';
    }
    if (val < dry + 8) {
      return 'near';
    }
    if (val >= 96) {
      return 'full';
    }
    return 'opt';
  }

  function rzMeta(state) {
    return RZ_META[state] || RZ_META.opt;
  }

  /** Format minutes in the module's one word sheet (STYLE.md section 3). */
  function formatMins(mins, opts) {
    const o = opts || {};
    const val = Number(mins);
    if (!Number.isFinite(val)) {
      return '—';
    }
    const sign = o.delta ? (val > 0 ? '+' : val < 0 ? '−' : '') : '';
    const abs = Math.abs(val);
    let core;
    if (o.runs && o.runs > 1) {
      const perRun = o.perRun != null ? Number(o.perRun) : abs / Number(o.runs);
      core = cleanNum(perRun) + ' min × ' + Math.round(Number(o.runs)) + ' runs';
    } else {
      core = Math.round(abs) + ' min';
    }
    if (o.perDay) {
      return sign + core + ' a day';
    }
    return sign + core;
  }

  /** Format inches with a leading zero always (0.18 in, never .18 in). */
  function formatInches(val, suffix) {
    const num = Number(val);
    if (!Number.isFinite(num)) {
      return '—';
    }
    const out = num.toFixed(2) + ' in';
    return suffix ? out + ' ' + suffix : out;
  }

  /** Strip ":00" from clock times (6:00 am -> 6 am; 5:12 am stays 5:12 am). */
  function formatTime(text) {
    return String(text || '').replace(/:00(\s*(?:am|pm))\b/gi, '$1').trim();
  }

  /** Estimated text width in Instrument Sans for non-overlapping SVG placement. */
  function textW(text, size, weight) {
    const str = String(text || '');
    const fs = Number(size) || 11;
    const bold = Number(weight) >= 700 ? 1.04 : 0.98;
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

  /** Monotone cubic interpolation through points so the curve never overshoots between evenings. */
  function computeSlopes(points) {
    const count = points.length;
    const slopes = [];
    const tangents = [];
    for (let i = 0; i < count - 1; i++) {
      const dx = points[i + 1][0] - points[i][0];
      const dy = points[i + 1][1] - points[i][1];
      slopes.push(dx ? dy / dx : 0);
    }
    for (let i = 0; i < count; i++) {
      if (i === 0) {
        tangents.push(slopes[0]);
      } else if (i === count - 1) {
        tangents.push(slopes[count - 2]);
      } else if (slopes[i - 1] * slopes[i] <= 0) {
        tangents.push(0);
      } else {
        tangents.push(2 / (1 / slopes[i - 1] + 1 / slopes[i]));
      }
    }
    return tangents;
  }

  function monoPath(points) {
    if (!points || points.length < 2) {
      return '';
    }
    const tangents = computeSlopes(points);
    let path = 'M' + n1(points[0][0]) + ' ' + n1(points[0][1]);
    for (let i = 0; i < points.length - 1; i++) {
      const step = (points[i + 1][0] - points[i][0]) / 3;
      const c1x = n1(points[i][0] + step);
      const c1y = n1(points[i][1] + tangents[i] * step);
      const c2x = n1(points[i + 1][0] - step);
      const c2y = n1(points[i + 1][1] - tangents[i + 1] * step);
      path += 'C' + c1x + ' ' + c1y + ' ' + c2x + ' ' + c2y + ' ' + n1(points[i + 1][0]) + ' ' + n1(points[i + 1][1]);
    }
    return path;
  }

  function monoSegments(points) {
    const out = [];
    if (!points || points.length < 2) {
      return out;
    }
    const tangents = computeSlopes(points);
    for (let i = 0; i < points.length - 1; i++) {
      const step = (points[i + 1][0] - points[i][0]) / 3;
      const c1x = n1(points[i][0] + step);
      const c1y = n1(points[i][1] + tangents[i] * step);
      const c2x = n1(points[i + 1][0] - step);
      const c2y = n1(points[i + 1][1] - tangents[i + 1] * step);
      const d = 'M' + n1(points[i][0]) + ' ' + n1(points[i][1]) + 'C' + c1x + ' ' + c1y + ' ' + c2x + ' ' + c2y + ' ' + n1(points[i + 1][0]) + ' ' + n1(points[i + 1][1]);
      out.push({ i: i, d: d });
    }
    return out;
  }

  /** Map root-zone % to [0, 3] across Too dry [0..1], Ideal [1..2], Too wet [2..3]. */
  function stripPosition(level, refill) {
    const dry = Number.isFinite(refill) ? refill : 50;
    const val = Number(level);
    if (val < dry) {
      return clamp((val - (dry - 30)) / 30, 0, 1);
    }
    if (val < 96) {
      const span = Math.max(1, 96 - dry);
      return 1 + (val - dry) / span;
    }
    return 2 + clamp((val - 96) / 4, 0, 1);
  }

  /** Compute nice ppm axis ceiling (multiple of 50). */
  function ppmScale(elements) {
    let peak = 50;
    const list = elements || [];
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const aimHi = Array.isArray(item.aim) ? Number(item.aim[1]) : 0;
      const before = Number(item.before) || 0;
      const after = item.after != null ? Number(item.after) : before;
      peak = Math.max(peak, aimHi, before, after);
    }
    return Math.ceil((peak * 1.12) / 50) * 50;
  }

  /** Plain wording for a direction badge (STYLE.md section 1 and section 3). */
  function directionWords(spec) {
    const s = spec || {};
    const dir = s.dir === 'up' || s.dir === 'down' ? s.dir : 'hold';
    const amount = s.amount === 2 || s.amount === 'lot' ? 2 : dir === 'hold' ? 0 : 1;
    const basis = s.basis === 'one' ? 'one' : 'agree';
    const glyph = s.glyph || 'drop';
    const elementName = glyph !== 'drop' ? (ELEMENT_NAMES[glyph] || glyph) : '';
    let word = s.word;
    if (!word) {
      if (dir === 'hold') {
        word = 'No change';
      } else {
        const prefix = (dir === 'up' ? 'More' : 'Less') + (elementName ? ' ' + elementName : '');
        word = prefix + (amount === 2 ? ', a lot' : ', a little');
      }
    }
    if (basis === 'one' && !/one reading/i.test(word)) {
      word = word + ' · one reading';
    }
    const tone = dir === 'up' ? COLORS.more : dir === 'down' ? COLORS.less : COLORS.hold;
    const pale = dir === 'up' ? COLORS.morePale : dir === 'down' ? COLORS.lessPale : COLORS.holdPale;
    return { dir: dir, amount: amount, basis: basis, glyph: glyph, word: word, tone: tone, pale: pale };
  }

  /* ── DOM and SVG element helpers (sizes, corners and motion stay in css/app.css) ── */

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
      x: n1(x), y: n1(y), fill: o.fill || COLORS.mute,
      'text-anchor': o.anchor || 'start', 'font-weight': o.weight || 400, opacity: o.opacity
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
      x: n1(x), y: n1(y), width: n1(Math.max(0, width)), height: n1(Math.max(0, height)),
      rx: o.rx != null ? n1(o.rx) : null, fill: o.fill || 'none', stroke: o.stroke || null,
      'stroke-width': o.strokeWidth != null ? n1(o.strokeWidth) : null, opacity: o.opacity
    }, parent);
  }

  function svgPath(parent, d, opts) {
    const o = opts || {};
    if (!d) {
      return null;
    }
    return sv('path', {
      d: d, fill: o.fill || 'none', stroke: o.stroke || null,
      'stroke-width': o.strokeWidth != null ? n1(o.strokeWidth) : null,
      'stroke-linecap': o.linecap || 'round', 'stroke-linejoin': 'round', opacity: o.opacity
    }, parent);
  }

  function svgCircle(parent, cx, cy, r, opts) {
    const o = opts || {};
    return sv('circle', {
      cx: n1(cx), cy: n1(cy), r: n1(r), fill: o.fill || COLORS.card, stroke: o.stroke || null,
      'stroke-width': o.strokeWidth != null ? n1(o.strokeWidth) : null, opacity: o.opacity
    }, parent);
  }

  /** Tapered straight arrowhead (never dashed, never curved). */
  function drawArrowHead(parent, x, y, angle, length, width, color, opacity) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const pt = function (u, v) {
      return n1(x + u * cos - v * sin) + ' ' + n1(y + u * sin + v * cos);
    };
    const d = 'M' + pt(0, 0) +
      'Q' + pt(-length * 0.45, -width * 0.13) + ' ' + pt(-length, -width / 2) +
      'Q' + pt(-length * 0.74, -width * 0.1) + ' ' + pt(-length * 0.64, 0) +
      'Q' + pt(-length * 0.74, width * 0.1) + ' ' + pt(-length, width / 2) +
      'Q' + pt(-length * 0.45, width * 0.13) + ' ' + pt(0, 0) + 'Z';
    svgPath(parent, d, { fill: color, stroke: color, strokeWidth: 1.2, opacity: opacity });
  }

  /** Straight horizontal arrow with optional label and white halo. */
  function drawStraightArrow(parent, x0, x1, y, color, opts) {
    const o = opts || {};
    const sw = o.strokeWidth || 2;
    const hl = o.headLength || 8;
    const hw = o.headWidth || 8;
    const dir = x1 >= x0 ? 1 : -1;
    const fs = o.fontSize || 11;
    const label = o.label || '';
    let xStart = x0;
    if (label) {
      const lw = textW(label, fs, 700);
      if (Math.abs(x1 - x0) >= lw + hl + 18) {
        svgText(parent, dir > 0 ? x0 : x0 - lw, y + fs * 0.36, label, { size: fs, weight: 700, fill: color });
        xStart = x0 + dir * (lw + 6);
      } else {
        const minLeft = o.minLeft != null ? o.minLeft : 4;
        const canPlaceLeft = dir > 0 && (x0 - 6 - lw >= minLeft);
        if (canPlaceLeft) {
          svgText(parent, x0 - 6, y + fs * 0.36, label, { size: fs, weight: 700, anchor: 'end', fill: color });
        } else {
          svgText(parent, x0, y - 6, label, { size: fs, weight: 700, fill: color });
        }
      }
    }
    if (Math.abs(x1 - xStart) < hl + 3) {
      if (Math.abs(x1 - xStart) > 1) {
        svgPath(parent, 'M' + n1(xStart) + ' ' + n1(y) + 'H' + n1(x1), { stroke: color, strokeWidth: sw });
      }
      return;
    }
    const xEnd = x1 - dir * hl * 0.6;
    const angle = dir > 0 ? 0 : Math.PI;
    if (o.halo !== false) {
      svgPath(parent, 'M' + n1(xStart) + ' ' + n1(y) + 'H' + n1(xEnd), { stroke: COLORS.card, strokeWidth: sw + 3.4, opacity: 0.9 });
      drawArrowHead(parent, x1, y, angle, hl + 2.4, hw + 3.2, COLORS.card, 0.9);
    }
    svgPath(parent, 'M' + n1(xStart) + ' ' + n1(y) + 'H' + n1(xEnd), { stroke: color, strokeWidth: sw });
    drawArrowHead(parent, x1, y, angle, hl, hw, color, 1);
  }

  /** Draw chevrons (1 for a little, 2 for a lot) inside an SVG. */
  function drawChevrons(parent, cx, cy, dir, count, color, size, strokeWidth) {
    const sz = size || 3.4;
    const sw = strokeWidth || 2;
    const k = dir === 'up' ? -1 : 1;
    const gap = sz * 1.05;
    const y0 = cy - ((count - 1) * gap) / 2;
    for (let i = 0; i < count; i++) {
      const y = y0 + i * gap;
      const d = 'M' + n1(cx - sz) + ' ' + n1(y - k * sz * 0.5) + 'L' + n1(cx) + ' ' + n1(y + k * sz * 0.5) + 'L' + n1(cx + sz) + ' ' + n1(y - k * sz * 0.5);
      svgPath(parent, d, { stroke: color, strokeWidth: sw });
    }
  }

  /* ── Piece 1: The strip (Too dry · Ideal · Too wet) and its drawn key ── */

  /** Standalone drawn key: "Root zone: ○ now → ● Sunday" (marks drawn as SVG, never typed Unicode). */
  function stripKey(opts) {
    const o = opts || {};
    const wrap = el('div', 'wc-strip-key');
    wrap.dataset.hook = 'wc-strip-key';
    const prefix = el('span', 'wc-strip-key-lead', o.prefix || 'Root zone:');
    const nowMark = sv('svg', { viewBox: '0 0 14 14', width: 14, height: 14, 'aria-hidden': 'true', class: 'wc-mark' });
    svgCircle(nowMark, 7, 7, 4.6, { fill: COLORS.card, stroke: COLORS.soft, strokeWidth: 2 });
    const nowText = el('span', 'wc-strip-key-word', o.nowLabel || 'now');
    const arrowMark = sv('svg', { viewBox: '0 0 22 14', width: 22, height: 14, 'aria-hidden': 'true', class: 'wc-mark' });
    svgPath(arrowMark, 'M2 7H14', { stroke: COLORS.soft, strokeWidth: 1.7 });
    drawArrowHead(arrowMark, 20, 7, 0, 6.5, 7, COLORS.soft, 1);
    const endMark = sv('svg', { viewBox: '0 0 14 14', width: 14, height: 14, 'aria-hidden': 'true', class: 'wc-mark' });
    svgCircle(endMark, 7, 7, 5, { fill: COLORS.soft, stroke: COLORS.card, strokeWidth: 1.4 });
    const endText = el('span', 'wc-strip-key-word', o.endLabel || 'Sunday');
    wrap.append(prefix, nowMark, nowText, arrowMark, endMark, endText);
    return wrap;
  }

  /** Draw the key inside an SVG (drawn hollow dot, straight arrow, solid dot). */
  function drawSvgStripKey(parent, x0, y, opts) {
    const o = opts || {};
    const fs = o.fontSize || 11.5;
    let x = x0;
    const prefix = o.prefix || 'Root zone:';
    svgText(parent, x, y, prefix, { size: fs, weight: 700, fill: COLORS.ink });
    x += textW(prefix, fs, 700) + 10;
    svgCircle(parent, x, y - 4, 4.6, { fill: COLORS.card, stroke: COLORS.soft, strokeWidth: 2 });
    x += 9;
    const nowLabel = o.nowLabel || 'now';
    svgText(parent, x, y, nowLabel, { size: fs, weight: 700, fill: COLORS.ink });
    x += textW(nowLabel, fs, 700) + 8;
    svgPath(parent, 'M' + n1(x) + ' ' + n1(y - 4) + 'H' + n1(x + 12), { stroke: COLORS.soft, strokeWidth: 1.6 });
    drawArrowHead(parent, x + 17, y - 4, 0, 6, 7, COLORS.soft, 1);
    x += 25;
    svgCircle(parent, x, y - 4, 5, { fill: COLORS.soft, stroke: COLORS.card, strokeWidth: 1.5 });
    x += 9;
    const endLabel = o.endLabel || 'Sunday';
    svgText(parent, x, y, endLabel, { size: fs, weight: 700, fill: COLORS.ink });
  }

  /**
   * Root-zone strip: Too dry · Ideal · Too wet, hollow dot for now, solid dot for Sunday,
   * straight arrow above (purple for steer with planned low tick, green for one-off).
   */
  function strip(spec) {
    const s = spec || {};
    const W = Number(s.width) || 320;
    const refill = Number.isFinite(s.refill) ? s.refill : 50;
    const barH = Number(s.barHeight) || 10;
    const kind = s.kind || 'normal';
    const showKey = Boolean(s.showKey);
    const showWords = s.showWords !== false;
    const hasNow = s.now != null && Number.isFinite(Number(s.now)) && !s.landed;
    const hasEnd = s.end != null && Number.isFinite(Number(s.end));
    const hasLow = kind === 'steer' && s.low != null && Number.isFinite(Number(s.low));
    const hasTopArrow = kind === 'steer' || kind === 'oneoff' || Boolean(s.arrow);
    const hasTopLabel = Boolean(s.lowLabel) || Boolean(s.endLabel);
    const padX = 12;
    const trackW = Math.max(120, W - padX * 2);
    const gap = 3;
    const wd = trackW * 0.3;
    const wi = trackW * 0.55;
    const ww = trackW - wd - wi;

    let y = 10;
    if (showKey) {
      y += 22;
    }
    if (hasTopLabel) {
      y += 18;
    }
    if (hasTopArrow) {
      y += 14;
    }
    const barY = Math.max(16, y);
    const cy = barY + barH / 2;
    const H = Number(s.height) || (barY + barH + (showWords ? 22 : 12));

    const at = function (val) {
      const p = stripPosition(val, refill);
      if (p < 1) {
        return padX + (wd - gap) * p;
      }
      if (p < 2) {
        return padX + wd + (wi - gap) * (p - 1);
      }
      return padX + wd + wi + ww * (p - 2);
    };

    const endMeta = hasEnd ? rzMeta(rzState(s.end, refill)) : rzMeta('opt');
    const nowMeta = hasNow ? rzMeta(rzState(s.now, refill)) : endMeta;
    const ariaParts = ['Root zone strip:'];
    if (hasNow) {
      ariaParts.push('now ' + Math.round(s.now) + '% (' + nowMeta.word.toLowerCase() + ')');
    }
    if (hasEnd) {
      ariaParts.push('Sunday ' + Math.round(s.end) + '% (' + endMeta.word.toLowerCase() + ')');
    }
    if (hasLow) {
      ariaParts.push('planned low ' + Math.round(s.low) + '%');
    }
    const svg = sv('svg', {
      viewBox: '0 0 ' + W + ' ' + H, width: W, height: H,
      role: 'img', 'aria-label': s.label || ariaParts.join(', '), class: 'wc-svg wc-strip'
    });
    svg.dataset.hook = 'wc-strip';

    if (showKey) {
      drawSvgStripKey(svg, padX, 15, { fontSize: 11.5, prefix: s.keyPrefix, nowLabel: s.nowLabel, endLabel: s.sundayLabel });
    }

    svgRect(svg, padX, barY, wd - gap, barH, { rx: barH / 2, fill: COLORS.bandDry });
    svgRect(svg, padX + wd, barY, wi - gap, barH, { rx: barH / 2, fill: COLORS.bandIdeal });
    svgRect(svg, padX + wd + wi, barY, ww, barH, { rx: barH / 2, fill: COLORS.bandWet });

    const xNow = hasNow ? at(s.now) : null;
    const xEnd = hasEnd ? at(s.end) : null;
    const arrowY = cy - (barH / 2 + 10);

    if (kind === 'steer' && hasNow && hasEnd) {
      drawStraightArrow(svg, xNow, xEnd, arrowY, COLORS.steer, { strokeWidth: 2.1, headLength: 7.5, headWidth: 7.5 });
      if (hasLow) {
        const xLow = at(s.low);
        svgRect(svg, xLow - 1.8, cy - 8.5, 3.6, 17, { rx: 1.8, fill: COLORS.steer });
        if (s.lowLabel) {
          const lw = textW(s.lowLabel, 11, 700);
          const lx = clamp(xLow, padX + lw / 2, padX + trackW - lw / 2);
          svgText(svg, lx, arrowY - 9, s.lowLabel, { size: 11, weight: 700, anchor: 'middle', fill: COLORS.steer });
        }
      }
    } else if (kind === 'oneoff' && hasEnd) {
      const hasBefore = s.beforeFix != null && Number.isFinite(Number(s.beforeFix));
      const xBefore = hasBefore ? at(s.beforeFix) : xNow;
      if (hasNow && hasBefore) {
        svgPath(svg, 'M' + n1(xNow) + ' ' + n1(cy) + 'L' + n1(xBefore) + ' ' + n1(cy), { stroke: COLORS.amberFill, strokeWidth: 2 });
        svgCircle(svg, xBefore, cy, 4.8, { fill: COLORS.card, stroke: COLORS.amberFill, strokeWidth: 2 });
      }
      if (xBefore != null) {
        drawStraightArrow(svg, xBefore, xEnd, arrowY, COLORS.green, { strokeWidth: 2.1, headLength: 7.5, headWidth: 7.5 });
      }
    } else if (hasNow && hasEnd) {
      if (s.arrow) {
        drawStraightArrow(svg, xNow, xEnd, arrowY, endMeta.color, { strokeWidth: 2, headLength: 7.5, headWidth: 7.5 });
      } else {
        svgPath(svg, 'M' + n1(xNow) + ' ' + n1(cy) + 'L' + n1(xEnd) + ' ' + n1(cy), { stroke: endMeta.color, strokeWidth: 2.2, opacity: 0.72 });
      }
    }

    if (s.ghost != null && Number.isFinite(Number(s.ghost))) {
      svgCircle(svg, at(s.ghost), cy, 4.2, { fill: COLORS.card, stroke: COLORS.ghost, strokeWidth: 1.5 });
    }
    if (hasNow) {
      svgCircle(svg, xNow, cy, 5.5, { fill: COLORS.card, stroke: nowMeta.color, strokeWidth: 2.2 });
    }
    if (hasEnd) {
      svgCircle(svg, xEnd, cy, 7, { fill: endMeta.color, stroke: COLORS.card, strokeWidth: 2.4 });
      if (s.endLabel) {
        const ew = textW(s.endLabel, 11.5, 700);
        const ex = clamp(xEnd, padX + ew / 2, padX + trackW - ew / 2);
        const ey = hasTopArrow ? arrowY - 9 : barY - 8;
        svgText(svg, ex, ey, s.endLabel, { size: 11.5, weight: 700, anchor: 'middle', fill: endMeta.color });
      }
    }

    if (showWords) {
      const wordY = barY + barH + 16;
      svgText(svg, padX, wordY, 'Too dry', { size: 11, weight: 600, fill: COLORS.dry });
      svgText(svg, padX + wd + (wi - gap) / 2, wordY, 'Ideal', { size: 11, weight: 600, anchor: 'middle', fill: COLORS.ideal });
      svgText(svg, padX + trackW, wordY, 'Too wet', { size: 11, weight: 600, anchor: 'end', fill: COLORS.wet });
    }

    return svg;
  }

  /* ── Piece 2: The pills (last week grey, this week green with chevrons, purple steer, "at its max" amber words) ── */

  function resolvePillText(spec) {
    if (spec.text != null) {
      return String(spec.text);
    }
    if (spec.kind === 'nochange' || spec.kind === 'keep') {
      return 'No change';
    }
    if (spec.deltaMins != null) {
      return formatMins(spec.deltaMins, { delta: true, runs: spec.runs, perRun: spec.perRun });
    }
    if (spec.mins != null || spec.perRun != null) {
      const total = spec.mins != null ? spec.mins : Number(spec.perRun) * Number(spec.runs || 1);
      const base = formatMins(total, { runs: spec.runs, perRun: spec.perRun, perDay: spec.perDay });
      if (spec.kind === 'steer' && spec.skipDay) {
        return base + ', ' + spec.skipDay + ' off';
      }
      return base;
    }
    return '';
  }

  function pill(spec) {
    const s = spec || {};
    const kind = s.kind === 'sug' ? 'this' : s.kind === 'now' ? 'last' : s.kind === 'keep' ? 'nochange' : (s.kind || 'this');
    const text = resolvePillText(s);
    const wrap = el('span', 'wc-pill-wrap');
    const badge = el('span', 'wc-pill wc-pill--' + kind);
    badge.dataset.hook = 'wc-pill';
    badge.dataset.kind = kind;

    const chevCount = kind === 'this' ? (s.chevrons === 2 ? 2 : s.chevrons === 1 ? 1 : 0) : 0;
    if (chevCount > 0) {
      const dir = s.dir === 'down' ? 'down' : 'up';
      const ico = sv('svg', { viewBox: '0 0 12 14', width: 12, height: 14, 'aria-hidden': 'true', class: 'wc-pill-chev' });
      drawChevrons(ico, 6, 7, dir, chevCount, COLORS.card, 3.2, 2);
      badge.appendChild(ico);
    }

    badge.appendChild(el('span', 'wc-pill-text', text));
    wrap.appendChild(badge);
    if (s.atMax) {
      wrap.appendChild(el('span', 'wc-pill-max', s.maxText || 'at its max'));
    }
    return wrap;
  }

  function pillPair(spec) {
    const s = spec || {};
    const row = el('span', 'wc-pill-pair');
    row.dataset.hook = 'wc-pill-pair';
    if (s.last) {
      row.appendChild(pill(Object.assign({ kind: 'last' }, s.last)));
    }
    if (s.last && s.next) {
      const nextKind = s.next.kind;
      if (s.oneoff) {
        row.appendChild(el('span', 'wc-pill-plus', '+'));
      } else if (nextKind !== 'nochange' && nextKind !== 'keep') {
        const arr = sv('svg', { viewBox: '0 0 22 14', width: 22, height: 14, 'aria-hidden': 'true', class: 'wc-pill-arrow' });
        svgPath(arr, 'M2 7H14', { stroke: CHART_TONES.pillArrow, strokeWidth: 1.7 });
        drawArrowHead(arr, 20, 7, 0, 6.2, 7, CHART_TONES.pillArrow, 1);
        row.appendChild(arr);
      }
    }
    if (s.next) {
      row.appendChild(pill(Object.assign({ kind: 'this' }, s.next)));
    }
    return row;
  }

  /* ── Piece 3: The direction badge (water drop or element letter + chevrons, word beside it, never orange "1" seal) ── */

  function directionBadgeSvg(info, height, label) {
    const H = Math.max(30, Number(height) || 40);
    const W = Math.round(H * 1.45);
    const solid = info.basis !== 'one';
    const fg = solid ? COLORS.card : info.tone;
    const sw = Math.max(2, H * 0.075);
    const svg = sv('svg', {
      viewBox: '0 0 ' + W + ' ' + H, width: W, height: H,
      role: 'img', 'aria-label': label, class: 'wc-svg wc-dir-svg'
    });
    svgRect(svg, sw / 2, sw / 2, W - sw, H - sw, {
      rx: H * 0.26, fill: solid ? info.tone : info.pale,
      stroke: solid ? null : info.tone, strokeWidth: solid ? null : sw
    });
    const gx = H * 0.38;
    const gy = H / 2;
    if (info.glyph === 'drop') {
      const dropD = 'M' + n1(gx) + ' ' + n1(gy - H * 0.24) +
        'c' + n1(H * 0.1) + ' ' + n1(H * 0.13) + ' ' + n1(H * 0.17) + ' ' + n1(H * 0.22) + ' ' + n1(H * 0.17) + ' ' + n1(H * 0.31) +
        'a' + n1(H * 0.17) + ' ' + n1(H * 0.17) + ' 0 0 1 ' + n1(-H * 0.34) + ' 0' +
        'c0 ' + n1(-H * 0.09) + ' ' + n1(H * 0.07) + ' ' + n1(-H * 0.18) + ' ' + n1(H * 0.17) + ' ' + n1(-H * 0.31) + 'z';
      svgPath(svg, dropD, { fill: fg });
    } else {
      const glyphSize = Math.max(11, Math.round(H * (info.glyph.length > 1 ? 0.36 : 0.44)));
      svgText(svg, gx, gy + glyphSize * 0.35, info.glyph, { size: glyphSize, weight: 800, anchor: 'middle', fill: fg });
    }
    const cx = W - H * 0.44;
    const cw = H * 0.2;
    const ch = H * 0.13;
    const csw = Math.max(2.4, H * 0.095);
    if (info.dir === 'hold') {
      const barD = 'M' + n1(cx - cw) + ' ' + n1(gy - H * 0.09) + 'H' + n1(cx + cw) + 'M' + n1(cx - cw) + ' ' + n1(gy + H * 0.09) + 'H' + n1(cx + cw);
      svgPath(svg, barD, { stroke: fg, strokeWidth: csw });
    } else {
      const sg = info.dir === 'up' ? 1 : -1;
      const offsets = info.amount === 2 ? [-H * 0.12, H * 0.12] : [0];
      for (let i = 0; i < offsets.length; i++) {
        const yy = gy + offsets[i];
        const chevD = 'M' + n1(cx - cw) + ' ' + n1(yy + (sg * ch) / 2) + 'L' + n1(cx) + ' ' + n1(yy - (sg * ch) / 2) + 'L' + n1(cx + cw) + ' ' + n1(yy + (sg * ch) / 2);
        svgPath(svg, chevD, { stroke: fg, strokeWidth: csw });
      }
    }
    return svg;
  }

  function directionBadge(spec) {
    const s = spec || {};
    const info = directionWords(s);
    const aria = s.label || ((info.glyph === 'drop' ? 'Water: ' : 'Feed: ') + info.word);
    const svg = directionBadgeSvg(info, s.height || 40, aria);
    if (s.iconOnly) {
      svg.dataset.hook = 'wc-badge';
      return svg;
    }
    const wrap = el('div', 'wc-dir wc-dir--' + info.dir);
    wrap.dataset.hook = 'wc-badge';
    wrap.dataset.basis = info.basis;
    svg.setAttribute('aria-hidden', 'true');
    svg.removeAttribute('role');
    wrap.appendChild(svg);
    const copy = el('div', 'wc-dir-copy');
    copy.appendChild(el('span', 'wc-dir-word', info.word));
    if (s.detail) {
      copy.appendChild(el('span', 'wc-dir-detail', s.detail));
    }
    if (s.basisNote) {
      copy.appendChild(el('span', 'wc-dir-note', s.basisNote));
    }
    wrap.appendChild(copy);
    return wrap;
  }

  /* ── Piece 5: The forecast arrow (straight arrow labelled "forecast" above forecast days) ── */

  /** Draw the forecast arrow directly into a chart SVG. Never curved, never dashed. */
  function drawForecastArrow(parentSvg, opts) {
    const o = opts || {};
    drawStraightArrow(parentSvg, Number(o.x0) || 0, Number(o.x1) || 120, Number(o.y) || 12, o.color || COLORS.slate, {
      label: o.label || 'forecast', fontSize: o.fontSize || 11, strokeWidth: o.strokeWidth || 1.9,
      headLength: o.headLength || 8, headWidth: o.headWidth || 8, halo: o.halo !== false, minLeft: o.minLeft
    });
  }

  /** Standalone forecast arrow piece (with optional solid lighter line under it). */
  function forecastArrow(spec) {
    const s = spec || {};
    const W = Number(s.width) || 260;
    const showLine = s.showLine !== false;
    const H = Number(s.height) || (showLine ? 52 : 24);
    const x0 = Number(s.x0 != null ? s.x0 : 12);
    const x1 = Number(s.x1 != null ? s.x1 : W - 12);
    const svg = sv('svg', {
      viewBox: '0 0 ' + W + ' ' + H, width: W, height: H,
      role: 'img', 'aria-label': s.label || 'Forecast arrow over upcoming days', class: 'wc-svg wc-forecast-arrow'
    });
    svg.dataset.hook = 'wc-forecast-arrow';

    drawForecastArrow(svg, { x0: x0, x1: x1, y: 12, color: s.color || COLORS.slate, label: s.text || 'forecast', fontSize: 11, minLeft: 4 });

    if (showLine) {
      const lineY = 34;
      const span = Math.max(20, x1 - x0);
      svgRect(svg, x0, 22, span, 24, { rx: 4, fill: COLORS.rowPale, opacity: 0.7 });
      const samplePts = [[x0 + 4, lineY + 4], [x0 + span * 0.35, lineY - 2], [x0 + span * 0.7, lineY + 1], [x0 + span - 4, lineY - 4]];
      svgPath(svg, monoPath(samplePts), { stroke: COLORS.card, strokeWidth: 6, opacity: 0.9 });
      svgPath(svg, monoPath(samplePts), { stroke: s.lineColor || COLORS.green, strokeWidth: 3, opacity: 0.72 });
    }
    return svg;
  }

  /* ── Piece 4: The zone chart (% of usable water, bands, left scale on chips, meter dots, day bars to scale) ── */

  function addZoneDefs(svg, prefix) {
    const defs = sv('defs', null, svg);
    const grad = function (id, stops) {
      const g = sv('linearGradient', { id: prefix + '-' + id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      for (let i = 0; i < stops.length; i++) {
        sv('stop', { offset: stops[i][0], 'stop-color': stops[i][1], 'stop-opacity': stops[i][2] != null ? stops[i][2] : null }, g);
      }
    };
    grad('wet', [['0', CHART_TONES.gradWetTop], ['1', CHART_TONES.gradWetBot]]);
    grad('ideal', [['0', CHART_TONES.gradIdealTop], ['0.5', CHART_TONES.gradIdealMid], ['1', CHART_TONES.gradIdealBot]]);
    grad('near', [['0', CHART_TONES.gradNearTop], ['1', CHART_TONES.gradNearBot]]);
    grad('dry', [['0', CHART_TONES.gradDryTop], ['0.6', CHART_TONES.gradDryMid], ['1', CHART_TONES.gradDryBot]]);
    grad('water', [['0', COLORS.runDeep, 0.34], ['0.55', COLORS.run, 0.14], ['1', COLORS.run, 0.02]]);
    grad('waterF', [['0', COLORS.run, 0.16], ['1', COLORS.run, 0]]);
    grad('run', [['0', COLORS.run], ['1', COLORS.runDeep]]);
    grad('runF', [['0', CHART_TONES.gradRunFutTop], ['1', CHART_TONES.gradRunFutBot]]);
    const glow = sv('radialGradient', { id: prefix + '-glow' }, defs);
    sv('stop', { offset: '0', 'stop-color': COLORS.card, 'stop-opacity': '0.95' }, glow);
    sv('stop', { offset: '1', 'stop-color': COLORS.card, 'stop-opacity': '0' }, glow);
    const soil = sv('pattern', { id: prefix + '-soil', width: 9, height: 9, patternUnits: 'userSpaceOnUse' }, defs);
    sv('circle', { cx: 2, cy: 2, r: 0.9, fill: CHART_TONES.soilDot, 'fill-opacity': 0.45 }, soil);
    sv('circle', { cx: 6.5, cy: 6, r: 0.7, fill: CHART_TONES.soilDotDeep, 'fill-opacity': 0.35 }, soil);
  }

  function buildClockRightColumn(spec, wide) {
    const clk = [];
    const inn = [];
    if (Array.isArray(spec.clockLines) && spec.clockLines.length) {
      for (let i = 0; i < spec.clockLines.length; i++) {
        const entry = spec.clockLines[i];
        clk.push(typeof entry === 'string' ? { text: entry, bold: i === 0 } : entry);
      }
    } else if (spec.clock) {
      const c = spec.clock;
      if (c.runs && c.runs > 1) {
        const per = c.perRun != null ? c.perRun : Number(c.mins) / Number(c.runs);
        clk.push({ text: cleanNum(per) + ' min a run', bold: true });
        clk.push({ text: Math.round(Number(c.runs)) + ' runs a day', bold: false });
      } else if (c.mins != null) {
        if (wide) {
          clk.push({ text: Math.round(Number(c.mins)) + ' min a day', bold: true });
        } else {
          clk.push({ text: Math.round(Number(c.mins)) + ' min', bold: true });
          clk.push({ text: 'a day', bold: false });
        }
      }
      if (c.skipDay) {
        clk.push({ text: c.skipDay + ' off', bold: false });
      }
    }
    if (wide) {
      if (spec.inchesDay != null && Number.isFinite(Number(spec.inchesDay))) {
        inn.push({ text: formatInches(spec.inchesDay, 'a day'), bold: false });
      }
      if (spec.inchesWeek != null && Number.isFinite(Number(spec.inchesWeek))) {
        inn.push({ text: formatInches(spec.inchesWeek, 'a week'), bold: true });
      }
    } else if (spec.inchesWeek != null && Number.isFinite(Number(spec.inchesWeek))) {
      inn.push({ text: formatInches(spec.inchesWeek), bold: true });
      inn.push({ text: 'a week', bold: false });
    }
    return { clk: clk, inn: inn };
  }

  function zoneChart(spec) {
    const s = spec || {};
    const days = Array.isArray(s.days) ? s.days : [];
    const W = Number(s.width) || 640;
    const wide = W >= 520;
    const H = Number(s.height) || (wide ? 300 : 272);
    const refill = Number.isFinite(s.refill) ? s.refill : 50;
    const idealMid = Math.round((refill + 8 + 96) / 2);
    const n = days.length;
    const todayIdx = n ? clamp(s.todayIndex != null ? Number(s.todayIndex) : Math.min(6, n - 1), 0, n - 1) : 0;
    const prefix = 'wc' + (++defsSeq);
    const L = 4;
    const Rm = wide ? 106 : 86;
    const plotW = Math.max(120, W - L - Rm);
    const plotR = L + plotW;
    const top = 26;
    const bot = H - (wide ? 86 : 80);
    const barH = wide ? 26 : 22;
    const barBot = H - 24;
    const barTop = barBot - barH;
    const dx = n ? plotW / n : plotW;
    const xAt = function (k) {
      return L + dx * k + dx / 2;
    };

    const allLevels = [];
    for (let i = 0; i < n; i++) {
      if (days[i].level != null) {
        allLevels.push(Number(days[i].level));
      }
      if (days[i].autopilotLevel != null) {
        allLevels.push(Number(days[i].autopilotLevel));
      }
      if (days[i].meter != null) {
        allLevels.push(Number(days[i].meter));
      }
    }
    const minLvl = allLevels.length ? Math.min.apply(null, allLevels) : refill;
    const lo = Math.max(0, Math.min(refill - 24, minLvl) - 4);
    const hi = 104;
    const yAt = function (v) {
      return bot - ((clamp(Number(v), lo, hi) - lo) / (hi - lo)) * (bot - top);
    };
    const levelAtY = function (py) {
      return lo + ((bot - py) / (bot - top)) * (hi - lo);
    };
    const colorOfLevel = function (v) {
      return rzMeta(rzState(v, refill)).color;
    };

    const todayLevel = n && days[todayIdx].level != null ? Number(days[todayIdx].level) : idealMid;
    const todayMeta = rzMeta(rzState(todayLevel, refill));
    const defaultAria = (s.name ? s.name + ': ' : '') +
      'root zone ' + todayMeta.word.toLowerCase() + ' today, ' + Math.round(todayLevel) +
      '% of usable water; refill point ' + Math.round(refill) + '%' + (s.estimated ? ' (estimated)' : '') + '.';

    const svg = sv('svg', {
      viewBox: '0 0 ' + W + ' ' + H, width: W, height: H,
      role: 'img', 'aria-label': s.label || defaultAria, class: 'wc-svg wc-zone-chart'
    });
    svg.dataset.hook = 'wc-zone-chart';

    addZoneDefs(svg, prefix);

    if (!n) {
      svgText(svg, W / 2, H / 2, 'No zone readings yet', { size: 13, weight: 600, anchor: 'middle', fill: COLORS.mute });
      return svg;
    }

    /* ── bands ── */
    svgRect(svg, L, yAt(hi), plotW, yAt(96) - yAt(hi) + 1, { fill: 'url(#' + prefix + '-wet)' });
    svgRect(svg, L, yAt(96), plotW, yAt(refill + 8) - yAt(96) + 1, { fill: 'url(#' + prefix + '-ideal)' });
    svgRect(svg, L, yAt(refill + 8), plotW, yAt(refill) - yAt(refill + 8) + 1, { fill: 'url(#' + prefix + '-near)' });
    svgRect(svg, L, yAt(refill), plotW, bot - yAt(refill), { fill: 'url(#' + prefix + '-dry)' });
    svgRect(svg, L, yAt(refill), plotW, bot - yAt(refill), { fill: 'url(#' + prefix + '-soil)' });

    svgPath(svg, 'M' + n1(L) + ' ' + n1(yAt(idealMid)) + 'H' + n1(plotR), { stroke: COLORS.card, strokeWidth: 1.4, opacity: 0.72, linecap: 'butt' });
    svgPath(svg, 'M' + n1(L) + ' ' + n1(yAt(refill)) + 'H' + n1(plotR), { stroke: COLORS.refillLine, strokeWidth: 2.2, linecap: 'butt' });
    svgPath(svg, 'M' + n1(L) + ' ' + n1(yAt(96)) + 'H' + n1(plotR), { stroke: COLORS.wet, strokeWidth: 1.4, opacity: 0.7, linecap: 'butt' });

    const weekSplit = s.weekSplitIndex != null ? Number(s.weekSplitIndex) : 7;
    if (weekSplit > 0 && weekSplit < n) {
      svgRect(svg, L + dx * weekSplit, top, 1, bot - top, { fill: COLORS.card, opacity: 0.9 });
    }

    /* ── water fill under curve and forecast veil ── */
    const basePts = [];
    for (let i = 0; i < n; i++) {
      const lv = days[i].level != null ? days[i].level : idealMid;
      basePts.push([xAt(i), yAt(lv)]);
    }
    const pastPts = [[L, basePts[0][1]]].concat(basePts.slice(0, todayIdx + 1));
    const futPts = basePts.slice(todayIdx).concat([[plotR, basePts[n - 1][1]]]);
    const hasAutopilot = days.some(function (d, idx) {
      return idx > todayIdx && d.autopilotLevel != null;
    });
    const apPts = [];
    if (hasAutopilot) {
      apPts.push(basePts[todayIdx]);
      for (let i = todayIdx + 1; i < n; i++) {
        const lv = days[i].autopilotLevel != null ? days[i].autopilotLevel : days[i].level;
        apPts.push([xAt(i), yAt(lv != null ? lv : idealMid)]);
      }
      apPts.push([plotR, apPts[apPts.length - 1][1]]);
    }

    const drawArea = function (pts, gradName) {
      if (pts.length < 2) {
        return;
      }
      const areaD = monoPath(pts) + 'L' + n1(pts[pts.length - 1][0]) + ' ' + n1(bot) + 'L' + n1(pts[0][0]) + ' ' + n1(bot) + 'Z';
      svgPath(svg, areaD, { fill: 'url(#' + prefix + '-' + gradName + ')' });
    };
    drawArea(pastPts, 'water');
    drawArea(hasAutopilot ? apPts : futPts, 'waterF');

    const todayX = xAt(todayIdx);
    if (todayIdx < n - 1) {
      svgRect(svg, todayX, top, plotR - todayX, bot - top, { fill: COLORS.card, opacity: 0.3 });
    }

    /* ── curves (all solid, zero dashes) ── */
    svgPath(svg, monoPath(pastPts), { stroke: COLORS.card, strokeWidth: 8.5, opacity: 0.9 });
    const pastSegs = monoSegments(pastPts);
    for (let i = 0; i < pastSegs.length; i++) {
      const seg = pastSegs[i];
      const midY = (pastPts[seg.i][1] + pastPts[seg.i + 1][1]) / 2;
      svgPath(svg, seg.d, { stroke: colorOfLevel(levelAtY(midY)), strokeWidth: 4.5 });
    }

    if (todayIdx < n - 1) {
      if (hasAutopilot) {
        const ghostPts = basePts.slice(todayIdx);
        const ghostSegs = monoSegments(ghostPts);
        for (let i = 0; i < ghostSegs.length; i++) {
          const gseg = ghostSegs[i];
          const midY = (ghostPts[gseg.i][1] + ghostPts[gseg.i + 1][1]) / 2;
          svgPath(svg, gseg.d, { stroke: colorOfLevel(levelAtY(midY)), strokeWidth: 1.8, opacity: 0.55 });
        }
        const ghostEnd = ghostPts[ghostPts.length - 1];
        const ghostLvl = days[n - 1].level != null ? days[n - 1].level : idealMid;
        svgCircle(svg, ghostEnd[0], ghostEnd[1], 4.4, { fill: COLORS.card, stroke: colorOfLevel(ghostLvl), strokeWidth: 1.8 });
        svgPath(svg, monoPath(apPts), { stroke: COLORS.card, strokeWidth: 6.5, opacity: 0.9 });
        svgPath(svg, monoPath(apPts), { stroke: COLORS.green, strokeWidth: 3.2, opacity: 0.9 });
      } else {
        svgPath(svg, monoPath(futPts), { stroke: COLORS.card, strokeWidth: 6.5, opacity: 0.9 });
        const futSegs = monoSegments(futPts);
        for (let i = 0; i < futSegs.length; i++) {
          const fseg = futSegs[i];
          const midY = (futPts[fseg.i][1] + futPts[fseg.i + 1][1]) / 2;
          svgPath(svg, fseg.d, { stroke: colorOfLevel(levelAtY(midY)), strokeWidth: 3.2, opacity: 0.72 });
        }
      }
    }

    /* ── meter readings as hollow dots ── */
    for (let i = 0; i < n; i++) {
      if (days[i].meter != null && Number.isFinite(Number(days[i].meter))) {
        svgCircle(svg, xAt(i), yAt(days[i].meter), 3.6, { fill: COLORS.card, stroke: COLORS.meterEdge, strokeWidth: 1.9 });
      }
    }

    /* ── today line and today dot ── */
    svgRect(svg, todayX - 0.75, top, 1.5, bot - top, { fill: COLORS.slate, opacity: 0.5 });
    const todayY = yAt(todayLevel);
    const todayState = rzState(todayLevel, refill);
    svgCircle(svg, todayX, todayY, 16, { fill: 'url(#' + prefix + '-glow)' });
    if (todayState !== 'opt') {
      svgCircle(svg, todayX, todayY, 11, { fill: 'none', stroke: todayMeta.color, strokeWidth: 1.8 });
    }
    svgCircle(svg, todayX, todayY, 7, { fill: todayMeta.color, stroke: COLORS.card, strokeWidth: 2.6 });

    /* ── left scale inside the chart on small white chips (above curves) ── */
    const scaleFs = 11;
    let lastTickY = -99;
    const ticks = [100, 80, 60, 40, 20];
    for (let i = 0; i < ticks.length; i++) {
      const v = ticks[i];
      if (v < lo + 3) {
        continue;
      }
      const yy = yAt(v);
      if (yy < top + 14 || yy > bot - 10 || yy - lastTickY < 18) {
        continue;
      }
      lastTickY = yy;
      const tStr = v + '%';
      const chipW = textW(tStr, scaleFs, 700) + 8;
      svgRect(svg, L, yy - 0.6, 4, 1.2, { fill: CHART_TONES.scaleInk, opacity: 0.55 });
      svgRect(svg, L + 5, yy - 7.5, chipW, 15, { rx: 3.5, fill: COLORS.card, opacity: 0.92 });
      svgText(svg, L + 9, yy + 3.8, tStr, { size: scaleFs, weight: 700, fill: CHART_TONES.scaleInk });
    }

    /* ── week labels inside plot, clear of left chips and today line ── */
    if (wide && weekSplit > 0 && weekSplit < n) {
      const lwX = L + 48;
      const twX = L + dx * weekSplit + 8;
      if (twX - lwX > 72) {
        svgText(svg, lwX, top + 14, 'Last week', { size: 11, weight: 700, fill: CHART_TONES.weekInk, opacity: 0.85 });
      }
      if (plotR - twX > 66) {
        svgText(svg, twX, top + 14, 'This week', { size: 11, weight: 700, fill: COLORS.runDeep });
      }
    }

    /* ── top margin: axis title left, forecast arrow right ── */
    const axTitle = wide ? 'Root zone: % of usable water' : '% of usable water';
    const axW = textW(axTitle, 11, 700);
    svgText(svg, L, top - 8, axTitle, { size: 11, weight: 700, fill: COLORS.soft });
    if (todayIdx < n - 1) {
      const fcX0 = todayX + (Math.max(todayX + 4, L + axW + 12) < plotR - 36 ? 4 : 2);
      drawForecastArrow(svg, { x0: fcX0, x1: plotR - 4, y: top - 11, color: COLORS.slate, label: 'forecast', fontSize: 11, minLeft: L + axW + 10 });
    }

    /* ── right-hand band labels with non-overlapping spacing ── */
    const rx = plotR + 8;
    const tabH = 20;
    const drawBandTab = function (centerY, label, fg, bg) {
      const w2 = Math.min(Rm - 10, textW(label, 11, 700) + 14);
      svgRect(svg, rx, centerY - tabH / 2, w2, tabH, { rx: 10, fill: bg });
      svgText(svg, rx + w2 / 2, centerY + 3.8, label, { size: 11, weight: 700, anchor: 'middle', fill: fg });
    };

    const yWet = Math.max(top + 10, (yAt(hi) + yAt(96)) / 2);
    const yIdeal = Math.max(yWet + 23, yAt(idealMid));
    const yRefill = Math.max(yIdeal + 23, Math.min(bot - (s.estimated || s.calibratedOn ? 34 : 20), yAt(refill)));
    drawBandTab(yWet, 'Too wet', COLORS.card, COLORS.wet);
    drawBandTab(yIdeal, 'Ideal', COLORS.card, COLORS.ideal);
    drawBandTab(yRefill, 'Refill ' + Math.round(refill) + '%', COLORS.refillInk, COLORS.refillBg);

    let lastRightY = yRefill + 10;
    if (s.estimated) {
      const estY = lastRightY + 11;
      svgText(svg, rx + 2, estY, 'estimated', { size: 11, weight: 700, fill: COLORS.mute });
      lastRightY = estY + 4;
    } else if (s.calibratedOn) {
      const calY = lastRightY + 11;
      svgText(svg, rx + 2, calY, 'set ' + s.calibratedOn, { size: 11, weight: 700, fill: COLORS.green });
      lastRightY = calY + 4;
    }

    const dryLabelY = Math.min(bot - 2, Math.max(lastRightY + 12, yAt(refill) + 26));
    if (dryLabelY >= lastRightY + 10) {
      svgText(svg, rx + 2, dryLabelY, 'Too dry', { size: 11, weight: 700, fill: COLORS.dry });
      lastRightY = dryLabelY + 4;
    }

    /* ── day bars from zero, scaled to zone hard max a day ── */
    const barMins = [];
    const barChanged = [];
    for (let i = 0; i < n; i++) {
      const d = days[i];
      const useAp = hasAutopilot && i > todayIdx && d.autopilotMins != null;
      const m = useAp ? Number(d.autopilotMins) : Number(d.mins || 0);
      const changed = Boolean(d.changed) || (useAp && Number(d.autopilotMins) !== Number(d.mins || 0));
      barMins.push(Math.max(0, m));
      barChanged.push(changed);
    }
    const maxRun = Math.max.apply(null, barMins.concat([0]));
    const hardMax = s.maxDayMins != null && Number(s.maxDayMins) > 0 ? Number(s.maxDayMins) : 0;
    const scaleMax = Math.max(hardMax, maxRun, 1);

    svgRect(svg, L, barBot + 0.5, plotW - 4, 1, { fill: CHART_TONES.barLine });
    svgRect(svg, L, barTop - 0.5, plotW - 4, 1, { fill: CHART_TONES.barMaxLine });

    const barFs = 11;
    const barTopLabelY = [];
    const barLabelText = [];
    for (let i = 0; i < n; i++) {
      const m = barMins[i];
      const h = m > 0 ? Math.max(3, (m / scaleMax) * barH) : 0;
      barTopLabelY.push(barBot - h - 4);
      barLabelText.push(m > 0 ? String(Math.round(m)) : 'off');
    }

    if (hardMax > 0) {
      const maxLabel = 'max ' + Math.round(hardMax) + ' min a day';
      const maxW = textW(maxLabel, barFs, 600);
      let leftClear = true;
      let rightClear = true;
      for (let i = 0; i < n; i++) {
        const cx = xAt(i);
        const topY = Math.max(bot + 27, barTopLabelY[i]);
        if (topY - 11 < barTop - 2) {
          if (cx < L + maxW + 14) {
            leftClear = false;
          }
          if (cx > plotR - 4 - maxW - 14) {
            rightClear = false;
          }
        }
      }
      if (leftClear) {
        svgText(svg, L, barTop - 4, maxLabel, { size: barFs, weight: 600, fill: COLORS.mute });
      } else if (rightClear) {
        svgText(svg, plotR - 4, barTop - 4, maxLabel, { size: barFs, weight: 600, anchor: 'end', fill: COLORS.mute });
      } else {
        svgText(svg, L, bot + 13, maxLabel, { size: barFs, weight: 600, fill: COLORS.mute });
      }
    }

    let lastLabelRight = -999;
    for (let i = 0; i < n; i++) {
      const m = barMins[i];
      const c = barChanged[i];
      const fut = i > todayIdx;
      const bw = Math.max(6, dx * 0.52);
      const bx = L + dx * i + (dx - bw) / 2;
      const h = m > 0 ? Math.max(3, (m / scaleMax) * barH) : 0;
      if (m > 0) {
        svgRect(svg, bx, barBot - h, bw, h, {
          rx: Math.min(bw / 2, 3),
          fill: c ? CHART_TONES.barChanged : fut ? 'url(#' + prefix + '-runF)' : 'url(#' + prefix + '-run)',
          stroke: c ? COLORS.green : null, strokeWidth: c ? 1.5 : null
        });
      }
      const lab = barLabelText[i];
      const lw = textW(lab, barFs, 700);
      const cx = bx + bw / 2;
      const mustShow = wide || i === 0 || i === todayIdx + 1 || m === 0 || barMins[i - 1] !== m;
      const labelY = Math.max(bot + 27, barTopLabelY[i]);
      if (mustShow && cx - lw / 2 >= lastLabelRight + 3) {
        svgText(svg, cx, labelY, lab, {
          size: barFs, weight: 700, anchor: 'middle',
          fill: m > 0 ? (c ? COLORS.green : COLORS.runDeep) : COLORS.mute
        });
        lastLabelRight = cx + lw / 2;
      }
      svgText(svg, cx, H - 6, days[i].label || '', {
        size: 11, weight: i === todayIdx ? 700 : 500, anchor: 'middle',
        fill: i === todayIdx ? COLORS.ink : COLORS.mute
      });
    }

    /* ── right-hand column: clock setting, gap, then inches ── */
    const col = buildClockRightColumn(s, wide);
    const totalLines = col.clk.length + col.inn.length;
    if (totalLines > 0) {
      const step = 13;
      const groupGap = col.clk.length && col.inn.length ? 7 : 0;
      const colH = (totalLines - 1) * step + groupGap;
      let curY = Math.max(lastRightY + 14, (H - 6) - colH);
      for (let i = 0; i < col.clk.length; i++) {
        const line = col.clk[i];
        svgText(svg, rx + 2, curY, line.text, { size: 11, weight: line.bold ? 700 : 500, fill: line.bold ? COLORS.runDeep : COLORS.mute });
        curY += step;
      }
      curY += groupGap;
      for (let i = 0; i < col.inn.length; i++) {
        const line = col.inn[i];
        svgText(svg, rx + 2, curY, line.text, { size: 11, weight: line.bold ? 700 : 500, fill: line.bold ? COLORS.runDeep : COLORS.mute });
        curY += step;
      }
    }

    return svg;
  }

  /* ── Piece 6: The ppm chart (Feed option B: one ppm axis, >= 9 px aim band, ppm now + readings underneath) ── */

  function ppmChart(spec) {
    const s = spec || {};
    const elements = Array.isArray(s.elements) ? s.elements : [];
    const W = Number(s.width) || 470;
    const wide = W >= 400;
    const showNow = s.showNowRow !== false;
    const one = s.basis === 'one';
    const title = s.title || 'ppm at the dripper, after the fill';
    const aimLegend = s.aimLegend || 'the crop’s aim';

    const leftPad = wide ? 12 : 8;
    const rightPad = wide ? 12 : 8;
    const plotX = leftPad + 42;
    const plotW = Math.max(160, W - plotX - rightPad);
    const colW = plotW / Math.max(1, elements.length);
    const barW = Math.min(30, colW * 0.4);

    let anyWrapTrend = false;
    if (showNow) {
      for (let i = 0; i < elements.length; i++) {
        const tr = TREND_WORDS[String(elements[i].trend || 'none').toLowerCase()] || String(elements[i].trend || 'no test');
        if (tr.includes(' ') && textW(tr, 11, 700) > colW - 4) {
          anyWrapTrend = true;
        }
      }
    }

    const headerH = wide ? 26 : 42;
    const plotTop = headerH + 38;
    const plotH = wide ? 148 : 138;
    const baseY = plotTop + plotH;
    const footerH = showNow ? (anyWrapTrend ? 94 : 80) : 44;
    const H = Number(s.height) || (baseY + footerH);
    const M = ppmScale(elements);
    const yAt = function (v) {
      return baseY - (clamp(Number(v), 0, M) / M) * plotH;
    };

    const summary = elements.map(function (item) {
      const b = Math.round(Number(item.before) || 0);
      const a = item.after != null ? Math.round(Number(item.after)) : b;
      return item.symbol + ' ' + (a !== b ? b + ' to ' + a : a) + ' ppm';
    }).join(', ');
    const svg = sv('svg', {
      viewBox: '0 0 ' + W + ' ' + H, width: W, height: H,
      role: 'img', 'aria-label': s.label || ('Feed ppm chart: ' + (summary || 'no elements') + '.'),
      class: 'wc-svg wc-ppm-chart'
    });
    svg.dataset.hook = 'wc-ppm-chart';

    /* ── header and aim legend ── */
    svgText(svg, leftPad, 16, title, { size: 12, weight: 700, fill: COLORS.soft });
    const legX = wide ? leftPad + textW(title, 12, 700) + 16 : leftPad;
    const legY = wide ? 8 : 26;
    svgRect(svg, legX, legY, 16, 9, { rx: 3, fill: COLORS.aimBand });
    svgText(svg, legX + 21, legY + 8.5, aimLegend, { size: 11.5, weight: 500, fill: COLORS.soft });

    /* ── one ppm axis with horizontal gridlines ── */
    svgText(svg, plotX - 8, plotTop - 14, 'ppm', { size: 11, weight: 700, anchor: 'end', fill: COLORS.mute });
    const tickStep = M > 500 ? 200 : 100;
    for (let q = 0; q <= M; q += 50) {
      const yy = yAt(q);
      svgRect(svg, plotX - 4, yy - 0.5, plotW + 4, 1, { fill: q === 0 ? CHART_TONES.track : COLORS.rowPale });
      if (q % tickStep === 0 || q === M) {
        svgText(svg, plotX - 8, yy + 3.8, String(q), { size: 11, weight: 600, anchor: 'end', fill: COLORS.mute });
      }
    }

    /* ── elements: aim band (>= 9 px), bar, delta ppm, letter, aim range, now + readings ── */
    svgText(svg, plotX - 8, baseY + 36, 'aim', { size: 11, weight: 700, anchor: 'end', fill: COLORS.aimText });
    if (showNow) {
      svgText(svg, plotX - 8, baseY + 56, 'now', { size: 11, weight: 700, anchor: 'end', fill: COLORS.mute });
    }

    for (let i = 0; i < elements.length; i++) {
      const item = elements[i];
      const cx = plotX + colW * i + colW / 2;
      const bx = cx - barW / 2;
      const before = Number(item.before) || 0;
      const after = item.after != null ? Number(item.after) : before;
      const rBefore = Math.round(before);
      const rAfter = Math.round(after);
      const delta = rAfter - rBefore;
      const col = delta > 0 ? COLORS.green : delta < 0 ? COLORS.wet : COLORS.ink;

      let aimTopY = yAt(Math.max(before, after));
      if (Array.isArray(item.aim) && item.aim.length >= 2) {
        const rawTop = yAt(Number(item.aim[1]));
        const rawBot = yAt(Number(item.aim[0]));
        let bandH = rawBot - rawTop;
        let bandY = rawTop;
        if (bandH < 9) {
          bandH = 9;
          bandY = clamp((rawTop + rawBot) / 2 - bandH / 2, plotTop, baseY - bandH);
        }
        aimTopY = Math.min(aimTopY, bandY);
        const bandW = Math.min(colW * 0.74, barW + 24);
        const aimRect = svgRect(svg, cx - bandW / 2, bandY, bandW, bandH, { rx: 5, fill: COLORS.aimBand, opacity: 0.9 });
        aimRect.dataset.hook = 'wc-aim-band';
      }

      const baseTop = yAt(Math.min(before, after));
      svgRect(svg, bx, baseTop, barW, baseY - baseTop, { rx: 4, fill: COLORS.barBase });
      if (after > before + 0.5) {
        const capH = Math.max(3, yAt(before) - yAt(after));
        svgRect(svg, bx, yAt(after), barW, capH, {
          rx: 2, fill: one ? COLORS.greenPale : COLORS.green,
          stroke: one ? COLORS.green : null, strokeWidth: one ? 1.8 : null
        });
      } else if (after < before - 0.5) {
        const dropH = Math.max(3, yAt(after) - yAt(before));
        svgRect(svg, bx, yAt(before), barW, dropH, { rx: 2, fill: COLORS.ghostFill });
      }

      const labelY = Math.max(plotTop + 14, aimTopY - 7);
      svgText(svg, cx, labelY, String(rAfter), { size: wide ? 15 : 14, weight: 700, anchor: 'middle', fill: col });
      if (delta !== 0) {
        const deltaStr = (delta > 0 ? '+' : '−') + Math.abs(delta) + ' ppm';
        svgText(svg, cx, labelY - 17, deltaStr, { size: 11, weight: 700, anchor: 'middle', fill: col });
      }

      svgText(svg, cx, baseY + 20, item.symbol, { size: wide ? 15 : 14, weight: 700, anchor: 'middle', fill: delta !== 0 ? COLORS.ink : COLORS.mute });
      if (Array.isArray(item.aim) && item.aim.length >= 2) {
        svgText(svg, cx, baseY + 36, Math.round(item.aim[0]) + '–' + Math.round(item.aim[1]), { size: 11, weight: 500, anchor: 'middle', fill: COLORS.aimText });
      }

      if (showNow) {
        svgText(svg, cx, baseY + 56, rBefore + ' ppm', { size: 11, weight: 700, anchor: 'middle', fill: COLORS.ink });
        const rawTrend = String(item.trend || 'none').toLowerCase();
        const trendText = TREND_WORDS[rawTrend] || String(item.trend || 'no test');
        const isDisagree = trendText === 'readings disagree';
        const isNone = trendText === 'no test';
        const trendColor = isDisagree ? COLORS.dry : isNone ? COLORS.mute : COLORS.trendBlue;
        const trendWeight = isDisagree ? 700 : 500;
        if (trendText.includes(' ') && textW(trendText, 11, trendWeight) > colW - 4) {
          const parts = trendText.split(' ');
          const textEl = svgText(svg, cx, baseY + 71, null, { size: 11, weight: trendWeight, anchor: 'middle', fill: trendColor });
          const t1 = sv('tspan', { x: n1(cx), dy: '0' }, textEl);
          t1.textContent = parts[0] + ' ';
          const t2 = sv('tspan', { x: n1(cx), dy: '13' }, textEl);
          t2.textContent = parts.slice(1).join(' ');
        } else {
          svgText(svg, cx, baseY + 71, trendText, { size: 11, weight: trendWeight, anchor: 'middle', fill: trendColor });
        }
      }
    }

    return svg;
  }

  /* ── Piece 7: Small parts (Needs you numbers, offline chip, dark one-press key & white secondary key) ── */

  /** Needs you number badge (1, 2, 3 — red-orange, the only numbered badges). */
  function needsBadge(num, opts) {
    const o = opts || {};
    const cls = 'wc-needs-num' + (o.ring ? ' wc-needs-num--ring' : '') + (o.count ? ' wc-needs-num--count' : '');
    const node = el('span', cls, String(num));
    node.dataset.hook = 'wc-needs-num';
    if (o.ariaLabel) {
      node.setAttribute('aria-label', o.ariaLabel);
    } else if (o.decorative) {
      node.setAttribute('aria-hidden', 'true');
    }
    return node;
  }

  /** Offline chip: "offline since 5:12 am" (never shown as sent). */
  function offlineChip(spec) {
    const s = spec || {};
    const tag = s.onClick ? 'button' : s.href ? 'a' : 'span';
    const node = el(tag, 'wc-offline' + (tag !== 'span' ? ' wc-offline--interactive' : ''));
    node.dataset.hook = 'wc-offline';
    if (tag === 'button') {
      node.type = 'button';
      node.addEventListener('click', s.onClick);
    } else if (tag === 'a') {
      node.href = s.href;
    }
    const dot = el('i', 'wc-offline-dot');
    dot.setAttribute('aria-hidden', 'true');
    node.appendChild(dot);
    let text = s.text;
    if (!text) {
      const since = s.since ? 'offline since ' + formatTime(s.since) : 'offline';
      const head = s.clock ? s.clock + ' ' + since : since;
      text = s.waiting > 0 ? head + ' · ' + Math.round(Number(s.waiting)) + ' waiting' : head;
    }
    node.appendChild(el('span', 'wc-offline-text', text));
    return node;
  }

  /** Dark one-press key, white secondary key, or approved key (44 px target on phone). */
  function actionKey(spec) {
    const s = spec || {};
    const kind = s.kind === 'secondary' ? 'secondary' : s.kind === 'approved' ? 'approved' : 'primary';
    const tag = s.href ? 'a' : 'button';
    const cls = 'wc-key wc-key--' + kind + (s.fullWidth ? ' wc-key--full' : '');
    const node = el(tag, cls, s.label || '');
    node.dataset.hook = 'wc-key';
    node.dataset.kind = kind;
    if (tag === 'button') {
      node.type = s.type || 'button';
      if (s.disabled) {
        node.disabled = true;
      }
      if (typeof s.onClick === 'function') {
        node.addEventListener('click', s.onClick);
      }
    } else {
      node.href = s.href;
    }
    if (s.ariaLabel) {
      node.setAttribute('aria-label', s.ariaLabel);
    }
    return node;
  }

  const api = {
    COLORS: COLORS, rzState: rzState, rzMeta: rzMeta, formatMins: formatMins, formatInches: formatInches,
    formatTime: formatTime, monoPath: monoPath, monoSegments: monoSegments, stripPosition: stripPosition,
    ppmScale: ppmScale, directionWords: directionWords, strip: strip, stripKey: stripKey, pill: pill,
    pillPair: pillPair, directionBadge: directionBadge, drawForecastArrow: drawForecastArrow,
    forecastArrow: forecastArrow, zoneChart: zoneChart, ppmChart: ppmChart,
    needsBadge: needsBadge, offlineChip: offlineChip, actionKey: actionKey
  };

  root.LRFWaterCharts = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
