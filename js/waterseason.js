/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — house water season chart (#862).
 * Draws each house zone's root zone over the season: every evening in its band's colour
 * on a % of usable water scale, steers over their weeks, one-offs as amber drops, and the
 * share of evenings in Ideal. Uses shared pieces from js/watercharts.js (#857) and follows
 * docs/design/water-and-steering/STYLE.md and R21.dc.html / HouseA.dc.html / PhoneHouse.dc.html.
 * Read-only screen file: no rules math invented here, no saved data mutated, no fake figures.
 */
(function (root) {
  'use strict';

  const node = typeof module === 'object' && module.exports;
  const WC = node ? require('./watercharts.js') : root.LRFWaterCharts;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const VERDICT_COLORS = Object.freeze({
    worked: '#166534',
    partly: '#b7791f',
    'no change': '#4c5e54',
    'didn’t': '#c2410c',
    "didn't": '#c2410c'
  });

  let defsSeq = 0;
  let activeMount = null;
  let wiredEvents = false;

  /* ── helpers ── */

  function n1(value) {
    return Number(value).toFixed(1);
  }

  function clamp(value, lo, hi) {
    return Math.min(hi, Math.max(lo, value));
  }

  function isObj(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function el(tag, className, text) {
    const item = document.createElement(tag);
    if (className) {
      item.className = className;
    }
    if (text != null) {
      item.textContent = String(text);
    }
    return item;
  }

  function sv(tag, attrs, parent) {
    const item = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      const entries = Object.entries(attrs);
      for (let i = 0; i < entries.length; i++) {
        const key = entries[i][0];
        const value = entries[i][1];
        if (value == null || value === false) {
          continue;
        }
        item.setAttribute(key, String(value));
      }
    }
    if (parent) {
      parent.appendChild(item);
    }
    return item;
  }

  function textW(text, size, weight) {
    const str = String(text || '');
    const fs = Number(size) || 11;
    const bold = Number(weight) >= 700 ? 1.03 : 0.98;
    let units = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if ('ilI1|.,:;\'’! '.includes(ch)) {
        units += 0.32;
      } else if ('mwMW%×—–'.includes(ch)) {
        units += 0.85;
      } else if (ch >= 'A' && ch <= 'Z') {
        units += 0.66;
      } else {
        units += 0.55;
      }
    }
    return units * fs * bold;
  }

  function svgText(parent, x, y, text, opts) {
    const o = opts || {};
    const item = sv('text', {
      x: n1(x),
      y: n1(y),
      fill: o.fill || WC.COLORS.mute,
      'text-anchor': o.anchor || 'start',
      'font-weight': o.weight || 400,
      opacity: o.opacity
    }, parent);
    item.setAttribute('font-size', String(o.size || 11));
    item.setAttribute('font-family', 'Instrument Sans, system-ui, -apple-system, sans-serif');
    if (text != null) {
      item.textContent = String(text);
    }
    return item;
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
      'stroke-linejoin': o.linejoin || 'round',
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

  function parseIsoDate(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!match) {
      return null;
    }
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
      return null;
    }
    return dt;
  }

  function isoOfUtcDate(dt) {
    const y = String(dt.getUTCFullYear()).padStart(4, '0');
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function daysBetween(aIso, bIso) {
    const a = parseIsoDate(aIso);
    const b = parseIsoDate(bIso);
    if (!a || !b) {
      return 0;
    }
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function addDaysIso(iso, delta) {
    const dt = parseIsoDate(iso);
    if (!dt) {
      return '';
    }
    dt.setUTCDate(dt.getUTCDate() + delta);
    return isoOfUtcDate(dt);
  }

  function mondayOfIsoWeek(weekText) {
    const WN = node ? require('./waterneed.js') : root.LRFWaterNeed;
    if (WN && typeof WN.weekBounds === 'function') {
      try {
        return WN.weekBounds(weekText).from;
      } catch (err) {
        return '';
      }
    }
    const match = /^(\d{4})-W(\d{2})$/.exec(String(weekText || '').trim());
    if (!match) {
      return '';
    }
    const year = Number(match[1]);
    const weekNum = Number(match[2]);
    const jan4 = new Date(Date.UTC(year, 0, 4));
    const offset = (jan4.getUTCDay() + 6) % 7;
    jan4.setUTCDate(jan4.getUTCDate() - offset + (weekNum - 1) * 7);
    return isoOfUtcDate(jan4);
  }

  /** Full month and day ("May 3", "March 14"), never abbreviated (STYLE.md section 3). */
  function formatMonthDay(iso) {
    const dt = parseIsoDate(iso);
    if (!dt) {
      return String(iso || '');
    }
    return MONTHS[dt.getUTCMonth()] + ' ' + dt.getUTCDate();
  }

  function eveningCountWord(count, bandLabel, compact) {
    const n = Math.max(0, Math.round(Number(count) || 0));
    if (compact) {
      return n + ' ' + bandLabel;
    }
    return n + (n === 1 ? ' evening ' : ' evenings ') + bandLabel;
  }

  /* ── counts and band summary ── */

  /** Count evenings in each root-zone band using js/watercharts.js rzState. */
  function summarizeEvenings(evenings, refill) {
    const list = Array.isArray(evenings) ? evenings : [];
    const dry = Number.isFinite(Number(refill)) ? Number(refill) : 50;
    let ideal = 0;
    let wet = 0;
    let near = 0;
    let below = 0;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || !Number.isFinite(Number(item.level))) {
        continue;
      }
      const st = WC.rzState(Number(item.level), dry);
      if (st === 'opt') {
        ideal += 1;
      } else if (st === 'full') {
        wet += 1;
      } else if (st === 'near') {
        near += 1;
      } else {
        below += 1;
      }
    }
    const total = ideal + wet + near + below;
    const idealPct = total > 0 ? Math.round((ideal / total) * 100) : null;
    return { total: total, ideal: ideal, wet: wet, near: near, dry: below, idealPct: idealPct };
  }

  /* ── SVG chart drawing (solid strokes only, left % chips, steers, amber one-off drops) ── */

  function addSeasonDefs(svg, prefix) {
    const defs = sv('defs', null, svg);
    const addGrad = function (id, stops) {
      const grad = sv('linearGradient', { id: prefix + '-' + id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      for (let i = 0; i < stops.length; i++) {
        sv('stop', {
          offset: stops[i][0],
          'stop-color': stops[i][1]
        }, grad);
      }
    };
    addGrad('wet', [['0', '#8fb6e4'], ['1', '#c3d9f2']]);
    addGrad('ideal', [['0', '#dff0e3'], ['0.5', '#cde9d4'], ['1', '#e2f0e5']]);
    addGrad('near', [['0', '#f4ecd3'], ['1', '#f3e0b9']]);
    addGrad('dry', [['0', '#f1d3a3'], ['0.6', '#e2ad72'], ['1', '#cf8a52']]);
  }

  function drawSteerMark(parent, cx, cy, r) {
    const C = WC.COLORS;
    svgCircle(parent, cx, cy, r, { fill: C.steerPale, stroke: C.steer, strokeWidth: 1.6 });
    const d = 'M' + n1(cx - r * 0.45) + ' ' + n1(cy + r * 0.45) +
      'L' + n1(cx + r * 0.5) + ' ' + n1(cy - r * 0.5) +
      'L' + n1(cx + r * 0.05) + ' ' + n1(cy + r * 0.05) + 'Z';
    svgPath(parent, d, { fill: C.steer });
  }

  function drawOneOffDrop(parent, x, yy) {
    const d = 'M' + n1(x) + ' ' + n1(yy - 11) +
      'C' + n1(x + 3) + ' ' + n1(yy - 6) + ' ' + n1(x + 7) + ' ' + n1(yy - 2) + ' ' + n1(x + 7) + ' ' + n1(yy + 2) +
      'C' + n1(x + 7) + ' ' + n1(yy + 6) + ' ' + n1(x + 3) + ' ' + n1(yy + 8) + ' ' + n1(x) + ' ' + n1(yy + 8) +
      'C' + n1(x - 3) + ' ' + n1(yy + 8) + ' ' + n1(x - 7) + ' ' + n1(yy + 6) + ' ' + n1(x - 7) + ' ' + n1(yy + 2) +
      'C' + n1(x - 7) + ' ' + n1(yy - 2) + ' ' + n1(x - 3) + ' ' + n1(yy - 6) + ' ' + n1(x) + ' ' + n1(yy - 11) + 'Z';
    svgPath(parent, d, { fill: WC.COLORS.amberFill, stroke: '#ffffff', strokeWidth: 1.4 });
  }

  function layoutSteers(steers, xOfDate, L, plotR, wide) {
    const placed = [];
    const rowRights = [];
    const titleSize = wide ? 12 : 11;
    const verdictSize = 11;
    const markR = wide ? 6.5 : 5;
    const markPad = wide ? 20 : 15;
    for (let i = 0; i < steers.length; i++) {
      const st = steers[i];
      const x0 = clamp(xOfDate(st.date), L, plotR - 2);
      const endIso = addDaysIso(st.date, 7);
      const x1 = clamp(xOfDate(endIso), x0 + 4, plotR);
      const title = String(st.title || 'Steer');
      const verdict = wide && st.verdict ? String(st.verdict).toLowerCase() : '';
      const tw = textW(title, titleSize, 700);
      const vw = verdict ? textW(verdict, verdictSize, 600) : 0;
      const contentW = Math.max(tw, vw);
      const rightEdge = x0 + markPad + contentW;
      const flipRight = rightEdge > plotR - 2;
      const boxLeft = flipRight ? Math.max(L, plotR - contentW - markPad - 2) : x0;
      const boxRight = flipRight ? plotR : rightEdge;
      let row = 0;
      while (row < rowRights.length && boxLeft < rowRights[row] + 18) {
        row += 1;
      }
      rowRights[row] = boxRight;
      placed.push({
        steer: st,
        x0: x0,
        x1: x1,
        title: title,
        verdict: verdict,
        titleSize: titleSize,
        verdictSize: verdictSize,
        titleW: tw,
        markR: markR,
        flipRight: flipRight,
        contentW: contentW,
        row: row
      });
    }
    return { items: placed, rows: rowRights.length };
  }

  function buildSeasonSvg(spec, counts) {
    const C = WC.COLORS;
    const evenings = spec.evenings;
    const n = evenings.length;
    const W = Math.max(260, Math.round(Number(spec.width) || 680));
    const wide = W >= 560;
    const refill = Number.isFinite(Number(spec.refill)) ? Number(spec.refill) : 50;
    const idealMid = Math.round((refill + 8 + 96) / 2);
    const prefix = 'ws' + (++defsSeq);

    const calLabel = spec.estimated ? 'estimated' : (spec.calibratedOn ? 'set ' + spec.calibratedOn : '');
    const L = 4;
    const Rm = wide ? Math.max(102, Math.ceil(textW(calLabel, 11, 700)) + 20) : 8;
    const plotW = Math.max(160, W - L - Rm);
    const plotR = L + plotW;

    const firstDate = evenings[0].date;
    const lastDate = evenings[n - 1].date;
    const spanDays = Math.max(0, daysBetween(firstDate, lastDate));
    const plotPad = Math.min(8, plotW * 0.025);
    const xOfDate = function (iso) {
      if (spanDays <= 0) {
        return L + plotW / 2;
      }
      const d = clamp(daysBetween(firstDate, iso), 0, spanDays);
      return L + plotPad + (d / spanDays) * (plotW - plotPad * 2);
    };

    const visibleSteers = (spec.steers || []).filter(function (st) {
      if (!st || !parseIsoDate(st.date)) {
        return false;
      }
      const endDate = addDaysIso(st.date, 6);
      return endDate >= firstDate && st.date <= lastDate;
    });
    const visibleOneOffs = (spec.oneOffs || []).filter(function (o) {
      return o && parseIsoDate(o.date) && o.date >= firstDate && o.date <= lastDate;
    });

    const steerLayout = layoutSteers(visibleSteers, xOfDate, L, plotR, wide);
    const steerRowH = wide ? 34 : 20;
    const axisBandH = 20;
    const steerBlockH = steerLayout.rows > 0 ? steerLayout.rows * steerRowH + 8 : 0;
    const top = steerBlockH + axisBandH + 2;
    const plotH = wide ? 176 : 148;
    const bot = top + plotH;
    const H = bot + 28;

    let minLevel = refill;
    for (let i = 0; i < n; i++) {
      minLevel = Math.min(minLevel, Number(evenings[i].level));
    }
    const lo = Math.max(0, Math.min(refill - 26, minLevel - 4));
    const hi = 104;
    const yAt = function (val) {
      return bot - ((clamp(Number(val), lo, hi) - lo) / (hi - lo)) * (bot - top);
    };

    const ariaParts = [
      (spec.zoneName ? spec.zoneName + ' this season: ' : 'This season: ') +
      counts.idealPct + '% of evenings in Ideal',
      eveningCountWord(counts.wet, 'too wet', false),
      eveningCountWord(counts.near, 'getting dry', false),
      eveningCountWord(counts.dry, 'too dry', false)
    ];
    if (visibleSteers.length) {
      ariaParts.push(visibleSteers.length + (visibleSteers.length === 1 ? ' steer' : ' steers'));
    }
    if (visibleOneOffs.length) {
      ariaParts.push(visibleOneOffs.length + (visibleOneOffs.length === 1 ? ' one-off' : ' one-offs'));
    }
    if (spec.estimated) {
      ariaParts.push('refill ' + Math.round(refill) + '% (estimated)');
    } else if (spec.calibratedOn) {
      ariaParts.push('refill ' + Math.round(refill) + '% (set ' + spec.calibratedOn + ')');
    }

    const svg = sv('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      width: W,
      height: H,
      role: 'img',
      'aria-label': ariaParts.join(', ') + '.',
      class: 'wc-svg ws-svg'
    });
    svg.dataset.hook = 'ws-chart';

    addSeasonDefs(svg, prefix);

    /* ── axis title directly above plot ── */
    const axTitle = wide ? 'Root zone each evening: % of usable water' : '% of usable water';
    svgText(svg, L, top - 6, axTitle, { size: 11, weight: 700, fill: C.soft });

    /* ── root-zone bands (all solid, zero dashes) ── */
    svgRect(svg, L, yAt(hi), plotW, yAt(96) - yAt(hi) + 1, { fill: 'url(#' + prefix + '-wet)' });
    svgRect(svg, L, yAt(96), plotW, yAt(refill + 8) - yAt(96) + 1, { fill: 'url(#' + prefix + '-ideal)' });
    svgRect(svg, L, yAt(refill + 8), plotW, yAt(refill) - yAt(refill + 8) + 1, { fill: 'url(#' + prefix + '-near)' });
    svgRect(svg, L, yAt(refill), plotW, bot - yAt(refill), { fill: 'url(#' + prefix + '-dry)' });

    svgPath(svg, 'M' + n1(L) + ' ' + n1(yAt(idealMid)) + 'H' + n1(plotR), {
      stroke: '#ffffff', strokeWidth: 1.3, opacity: 0.72, linecap: 'butt'
    });
    svgPath(svg, 'M' + n1(L) + ' ' + n1(yAt(96)) + 'H' + n1(plotR), {
      stroke: C.wet, strokeWidth: 1.3, opacity: 0.65, linecap: 'butt'
    });
    svgPath(svg, 'M' + n1(L) + ' ' + n1(yAt(refill)) + 'H' + n1(plotR), {
      stroke: C.refillLine, strokeWidth: 2.1, linecap: 'butt'
    });

    /* ── steer week columns and marks above chart ── */
    for (let i = 0; i < steerLayout.items.length; i++) {
      const item = steerLayout.items[i];
      svgRect(svg, item.x0 + 1, top, Math.max(2, item.x1 - item.x0 - 2), bot - top, {
        fill: C.steer, opacity: 0.08
      });
      svgRect(svg, item.x0, top, 2, bot - top, { fill: C.steer, opacity: 0.5 });

      const baseY = 14 + item.row * steerRowH;
      if (item.flipRight) {
        const markX = Math.max(L + item.markR + 1, plotR - item.titleW - item.markR - 5);
        drawSteerMark(svg, markX, baseY - 3, item.markR);
        svgText(svg, plotR, baseY + 1, item.title, {
          size: item.titleSize, weight: 700, anchor: 'end', fill: C.steer
        });
        if (item.verdict) {
          svgText(svg, plotR, baseY + 15, item.verdict, {
            size: item.verdictSize,
            weight: 600,
            anchor: 'end',
            fill: VERDICT_COLORS[item.verdict] || C.soft
          });
        }
      } else {
        const markX = item.x0 + item.markR + 2;
        const tx = item.x0 + (wide ? 20 : 15);
        drawSteerMark(svg, markX, baseY - 3, item.markR);
        svgText(svg, tx, baseY + 1, item.title, {
          size: item.titleSize, weight: 700, fill: C.steer
        });
        if (item.verdict) {
          svgText(svg, tx, baseY + 15, item.verdict, {
            size: item.verdictSize,
            weight: 600,
            fill: VERDICT_COLORS[item.verdict] || C.soft
          });
        }
      }
    }

    /* ── evening root-zone curve colored by band ── */
    const pts = [];
    for (let i = 0; i < n; i++) {
      pts.push([xOfDate(evenings[i].date), yAt(evenings[i].level)]);
    }

    if (n >= 2) {
      svgPath(svg, WC.monoPath(pts), { stroke: '#ffffff', strokeWidth: 7, opacity: 0.9 });
      const segs = WC.monoSegments(pts);
      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        const midLvl = (Number(evenings[seg.i].level) + Number(evenings[seg.i + 1].level)) / 2;
        const color = WC.rzMeta(WC.rzState(midLvl, refill)).color;
        svgPath(svg, seg.d, { stroke: color, strokeWidth: 3.6 });
      }
      const avgStep = spanDays / Math.max(1, n - 1);
      if (avgStep > 2.2) {
        for (let i = 0; i < n - 1; i++) {
          const dotColor = WC.rzMeta(WC.rzState(evenings[i].level, refill)).color;
          svgCircle(svg, pts[i][0], pts[i][1], 3.4, {
            fill: dotColor, stroke: '#ffffff', strokeWidth: 1.5
          });
        }
      }
    }

    const lastPt = pts[n - 1];
    const lastColor = WC.rzMeta(WC.rzState(evenings[n - 1].level, refill)).color;
    svgCircle(svg, lastPt[0], lastPt[1], 6.5, {
      fill: lastColor, stroke: '#ffffff', strokeWidth: 2.5
    });

    /* ── left % scale on small white chips (above curve, never colliding) ── */
    const scaleTicks = [100, 80, 60, 40, 20];
    let lastTickY = -99;
    let leftChipRight = L + 42;
    for (let i = 0; i < scaleTicks.length; i++) {
      const v = scaleTicks[i];
      if (v < lo + 3) {
        continue;
      }
      const yy = yAt(v);
      const cy = Math.max(top + 8.5, yy);
      if (cy > bot - 12 || cy - lastTickY < 20) {
        continue;
      }
      lastTickY = cy;
      const tickLabel = v + '%';
      const chipW = textW(tickLabel, 11, 700) + 10;
      leftChipRight = Math.max(leftChipRight, L + 5 + chipW + 4);
      svgRect(svg, L, yy - 0.6, 4, 1.2, { fill: '#24352c', opacity: 0.55 });
      svgRect(svg, L + 5, cy - 7.5, chipW, 15, { rx: 3.5, fill: '#ffffff', opacity: 0.92 });
      svgText(svg, L + 9, cy + 3.8, tickLabel, { size: 11, weight: 700, fill: '#24352c' });
    }

    /* ── one-offs as amber drops along plot foot ── */
    const dropPositions = [];
    for (let i = 0; i < visibleOneOffs.length; i++) {
      const x = clamp(xOfDate(visibleOneOffs[i].date), L + 9, plotR - 9);
      dropPositions.push(x);
      drawOneOffDrop(svg, x, bot - 12);
    }
    if (dropPositions.length) {
      const label = 'one-off';
      const lw = textW(label, 11, 700);
      const labelY = bot - 8;
      for (let i = 0; i < dropPositions.length; i++) {
        const dx = dropPositions[i];
        const leftStart = dx - 10 - lw;
        const leftClear = leftStart >= leftChipRight + 4 && !dropPositions.some(function (other, idx) {
          return idx !== i && other > leftStart - 10 && other < dx;
        });
        if (leftClear) {
          svgText(svg, dx - 10, labelY, label, { size: 11, weight: 700, anchor: 'end', fill: '#7a4a0c' });
          break;
        }
        const rightEnd = dx + 10 + lw;
        const rightClear = rightEnd <= plotR - 4 && !dropPositions.some(function (other, idx) {
          return idx !== i && other > dx && other < rightEnd + 10;
        });
        if (rightClear) {
          svgText(svg, dx + 10, labelY, label, { size: 11, weight: 700, fill: '#7a4a0c' });
          break;
        }
      }
    }

    /* ── right-hand band tabs on laptop/wide screens ── */
    if (wide) {
      const rx = plotR + 8;
      const tabH = 20;
      const drawTab = function (cy, label, fg, bg) {
        const tw = Math.min(Rm - 12, textW(label, 11, 700) + 14);
        svgRect(svg, rx, cy - tabH / 2, tw, tabH, { rx: 10, fill: bg });
        svgText(svg, rx + tw / 2, cy + 3.8, label, { size: 11, weight: 700, anchor: 'middle', fill: fg });
      };
      const hasSub = Boolean(spec.estimated || spec.calibratedOn);
      const yWet = Math.max(top + 10, (yAt(hi) + yAt(96)) / 2);
      const yIdeal = Math.max(yWet + 23, yAt(idealMid));
      const yRefill = Math.max(yIdeal + 23, Math.min(bot - (hasSub ? 32 : 14), yAt(refill)));
      drawTab(yWet, 'Too wet', '#ffffff', C.wet);
      drawTab(yIdeal, 'Ideal', '#ffffff', C.ideal);
      drawTab(yRefill, 'Refill ' + Math.round(refill) + '%', C.refillInk, C.refillBg);
      let lastRightY = yRefill + 10;
      if (spec.estimated) {
        const estY = lastRightY + 12;
        svgText(svg, rx + 2, estY, 'estimated', { size: 11, weight: 700, fill: C.mute });
        lastRightY = estY + 4;
      } else if (spec.calibratedOn) {
        const calY = lastRightY + 12;
        svgText(svg, rx + 2, calY, 'set ' + spec.calibratedOn, { size: 11, weight: 700, fill: C.green });
        lastRightY = calY + 4;
      }
      const dryY = Math.min(bot - 2, Math.max(lastRightY + 13, yAt(refill) + 28));
      if (dryY >= lastRightY + 12 && dryY <= bot - 1) {
        svgText(svg, rx + 2, dryY, 'Too dry', { size: 11, weight: 700, fill: C.dry });
      }
    }

    /* ── bottom calendar ticks (full month names) and end-day label ── */
    const endLabel = spec.today && lastDate === spec.today ? 'today' : formatMonthDay(lastDate);
    const endW = textW(endLabel, 11.5, 700);
    const endLeft = plotR - endW;
    svgText(svg, plotR, bot + 20, endLabel, {
      size: 11.5, weight: 700, anchor: 'end', fill: C.slate
    });

    if (spanDays > 0) {
      const monthStarts = [];
      const startDt = parseIsoDate(firstDate);
      const endDt = parseIsoDate(lastDate);
      monthStarts.push({ iso: firstDate, label: MONTHS[startDt.getUTCMonth()] });
      let curY = startDt.getUTCFullYear();
      let curM = startDt.getUTCMonth() + 1;
      while (curY < endDt.getUTCFullYear() || (curY === endDt.getUTCFullYear() && curM <= endDt.getUTCMonth())) {
        if (curM > 11) {
          curM = 0;
          curY += 1;
          continue;
        }
        const mIso = String(curY).padStart(4, '0') + '-' + String(curM + 1).padStart(2, '0') + '-01';
        if (mIso > firstDate && mIso <= lastDate) {
          monthStarts.push({ iso: mIso, label: MONTHS[curM] });
        }
        curM += 1;
      }
      let lastMonthRight = -999;
      for (let i = 0; i < monthStarts.length; i++) {
        const m = monthStarts[i];
        const mx = i === 0 ? L : xOfDate(m.iso);
        const mw = textW(m.label, 11.5, 700);
        if (mx < lastMonthRight + 10) {
          continue;
        }
        if (mx + 3 + mw > endLeft - 10) {
          continue;
        }
        svgRect(svg, mx, bot, 1, 6, { fill: '#9aa8a0' });
        svgText(svg, mx + 3, bot + 20, m.label, { size: 11.5, weight: 700, fill: C.soft });
        lastMonthRight = mx + 3 + mw;
      }
    }

    return svg;
  }

  /* ── accessible collapsible data table (Modern Web Guidance: semantic table alternative) ── */

  function buildDetails(spec, counts) {
    const evenings = spec.evenings || [];
    const steers = spec.steers || [];
    const oneOffs = spec.oneOffs || [];
    const refill = Number.isFinite(Number(spec.refill)) ? Number(spec.refill) : 50;
    if (!evenings.length && !steers.length && !oneOffs.length) {
      return null;
    }
    const details = el('details', 'ws-details');
    if (spec.zoneId) {
      details.dataset.zoneId = String(spec.zoneId);
    }
    if (spec.detailsOpen) {
      details.open = true;
    }
    const bits = [];
    if (counts.total) {
      bits.push(counts.total + (counts.total === 1 ? ' evening' : ' evenings'));
    }
    if (steers.length) {
      bits.push(steers.length + (steers.length === 1 ? ' steer' : ' steers'));
    }
    if (oneOffs.length) {
      bits.push(oneOffs.length + (oneOffs.length === 1 ? ' one-off' : ' one-offs'));
    }
    details.appendChild(el('summary', 'ws-summary', 'Season readings · ' + bits.join(', ')));

    const body = el('div', 'ws-details-body');
    if (steers.length) {
      const tbl = el('table', 'ws-table');
      tbl.appendChild(el('caption', null, 'Steers this season'));
      const thead = el('thead');
      const hr = el('tr');
      const cols = ['Week', 'Steer', 'Outcome'];
      for (let i = 0; i < cols.length; i++) {
        const th = el('th', null, cols[i]);
        th.scope = 'col';
        hr.appendChild(th);
      }
      thead.appendChild(hr);
      tbl.appendChild(thead);
      const tbody = el('tbody');
      for (let i = 0; i < steers.length; i++) {
        const st = steers[i];
        const tr = el('tr');
        tr.appendChild(el('td', null, formatMonthDay(st.date)));
        tr.appendChild(el('td', null, st.title || 'Steer'));
        tr.appendChild(el('td', null, st.verdict || 'Not judged'));
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      body.appendChild(tbl);
    }

    if (oneOffs.length) {
      const list = el('ul', 'ws-oneoff-list');
      for (let i = 0; i < oneOffs.length; i++) {
        const o = oneOffs[i];
        const text = formatMonthDay(o.date) + ' · one-off' + (o.label ? ', ' + o.label : '');
        list.appendChild(el('li', null, text));
      }
      body.appendChild(list);
    }

    if (evenings.length) {
      const tbl = el('table', 'ws-table');
      tbl.appendChild(el('caption', null, 'Root zone each evening'));
      const thead = el('thead');
      const hr = el('tr');
      const cols = ['Date', 'Root zone', 'Band'];
      for (let i = 0; i < cols.length; i++) {
        const th = el('th', null, cols[i]);
        th.scope = 'col';
        hr.appendChild(th);
      }
      thead.appendChild(hr);
      tbl.appendChild(thead);
      const tbody = el('tbody');
      for (let i = evenings.length - 1; i >= 0; i--) {
        const ev = evenings[i];
        const meta = WC.rzMeta(WC.rzState(ev.level, refill));
        const tr = el('tr');
        tr.appendChild(el('td', null, formatMonthDay(ev.date)));
        tr.appendChild(el('td', null, Math.round(Number(ev.level)) + '% of usable water'));
        tr.appendChild(el('td', null, meta.word));
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      body.appendChild(tbl);
    }

    details.appendChild(body);
    return details;
  }

  function appendBasisText(p, refill, spec) {
    p.append('Refill ' + Math.round(refill) + '% of usable water');
    if (spec.estimated) {
      p.append(' · ');
      const est = el('span', 'ws-est', 'estimated');
      est.dataset.hook = 'ws-estimated';
      p.appendChild(est);
      p.append(' (soil table)');
    } else if (spec.calibratedOn) {
      p.append(' · set ' + spec.calibratedOn);
    }
    p.append('.');
    if (spec.sourceNote) {
      p.append(' ' + spec.sourceNote);
    }
  }

  /* ── Season chart card component ── */

  /**
   * Build one zone's season card: lead % of evenings in Ideal, counts in chart order
   * (too wet, getting dry, too dry), SVG root-zone chart with steers and one-offs, and basis line.
   */
  function seasonChart(spec) {
    const s = spec || {};
    const evenings = (Array.isArray(s.evenings) ? s.evenings : [])
      .filter(function (e) {
        return e && parseIsoDate(e.date) && Number.isFinite(Number(e.level));
      })
      .map(function (e) {
        return { date: e.date, level: clamp(Number(e.level), 0, 100), source: e.source || '' };
      })
      .sort(function (a, b) {
        return a.date.localeCompare(b.date);
      });

    const W = Math.max(260, Math.round(Number(s.width) || 680));
    const wide = W >= 560;
    const refill = Number.isFinite(Number(s.refill)) ? Number(s.refill) : 50;
    const counts = summarizeEvenings(evenings, refill);

    const card = el('article', 'wc-card ws-card' + (wide ? ' ws-card--wide' : ' ws-card--narrow'));
    card.dataset.hook = 'ws-card';

    if (s.zoneName) {
      const kicker = el('p', 'ws-zone-title');
      kicker.appendChild(el('strong', null, s.zoneName));
      if (s.zoneSub) {
        kicker.appendChild(el('span', 'ws-zone-sub', ' · ' + s.zoneSub));
      }
      card.appendChild(kicker);
    }

    if (!evenings.length) {
      const empty = el('div', 'ws-empty');
      empty.dataset.hook = 'ws-empty';
      empty.appendChild(el('p', 'ws-empty-lead', 'No evening root-zone readings recorded this season yet.'));
      const bandLine = el('p', 'ws-foot');
      appendBasisText(bandLine, refill, s);
      empty.appendChild(bandLine);
      card.appendChild(empty);
      const emptyDetails = buildDetails({
        zoneId: s.zoneId,
        detailsOpen: s.detailsOpen,
        evenings: [],
        steers: s.steers || [],
        oneOffs: s.oneOffs || [],
        refill: refill
      }, counts);
      if (emptyDetails) {
        card.appendChild(emptyDetails);
      }
      return card;
    }

    const head = el('header', 'ws-head');
    const lead = el('div', 'ws-lead');
    const pctEl = el('strong', 'ws-pct', counts.idealPct + '%');
    pctEl.dataset.hook = 'ws-lead-pct';
    lead.appendChild(pctEl);

    const leadCopy = el('div', 'ws-lead-copy');
    leadCopy.appendChild(el('span', 'ws-lead-title', 'of evenings in Ideal'));
    const startWord = s.sinceDate
      ? 'since planting, ' + formatMonthDay(s.sinceDate)
      : formatMonthDay(evenings[0].date) + ' to ' + formatMonthDay(evenings[evenings.length - 1].date);
    const subText = startWord + ' · ' + counts.total + (counts.total === 1 ? ' evening' : ' evenings');
    leadCopy.appendChild(el('span', 'ws-lead-sub', subText));
    lead.appendChild(leadCopy);
    head.appendChild(lead);

    const pills = el('div', 'ws-counts');
    pills.dataset.hook = 'ws-counts';
    const compact = !wide;
    const bandSpecs = [
      { cls: 'ws-count--wet', text: eveningCountWord(counts.wet, 'too wet', compact), band: 'wet' },
      { cls: 'ws-count--near', text: eveningCountWord(counts.near, 'getting dry', compact), band: 'near' },
      { cls: 'ws-count--dry', text: eveningCountWord(counts.dry, 'too dry', compact), band: 'dry' }
    ];
    for (let i = 0; i < bandSpecs.length; i++) {
      const b = bandSpecs[i];
      const chip = el('span', 'ws-count ' + b.cls, b.text);
      chip.dataset.hook = 'ws-count';
      chip.dataset.band = b.band;
      pills.appendChild(chip);
    }
    head.appendChild(pills);
    card.appendChild(head);

    const chartSpec = Object.assign({}, s, { evenings: evenings, width: W, refill: refill });
    card.appendChild(buildSeasonSvg(chartSpec, counts));

    const foot = el('p', 'ws-foot');
    appendBasisText(foot, refill, s);
    card.appendChild(foot);

    const details = buildDetails(chartSpec, counts);
    if (details) {
      card.appendChild(details);
    }
    return card;
  }

  /* ── Plan data adapter: reads only what main already keeps, zero made-up figures ── */

  function normName(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /** Match a Climate house object ({ id, name, gardenId? }) or gardenId to a covered garden in the plan. */
  function resolveGarden(eng, house) {
    if (!eng || !eng.plan || !Array.isArray(eng.plan.gardens)) {
      return null;
    }
    const F = node ? require('./farmcore.js') : root.LRFCore;
    const gardens = eng.plan.gardens;
    if (typeof house === 'string') {
      return gardens.find(function (g) {
        return g && g.id === house;
      }) || null;
    }
    if (!isObj(house)) {
      return null;
    }
    if (house.gardenId) {
      const byExplicit = gardens.find(function (g) {
        return g && g.id === house.gardenId;
      });
      if (byExplicit) {
        return byExplicit;
      }
    }
    const coveredSet = new Set(F && typeof F.houseIds === 'function' ? F.houseIds(eng) : []);
    const candidates = gardens.filter(function (g) {
      return g && (coveredSet.has(g.id) || g.type === 'greenhouse' || g.type === 'tunnel');
    });
    const byId = candidates.find(function (g) {
      return g.id === house.id;
    });
    if (byId) {
      return byId;
    }
    const hName = normName(house.name);
    const shortName = hName.replace(/^production\s+/, '');
    const byName = candidates.find(function (g) {
      const gn = normName(g.name);
      return gn === hName || gn === shortName;
    });
    if (byName) {
      return byName;
    }
    const hid = String(house.id || '').toLowerCase();
    if (hid === 'a' || hid === 'b') {
      const re = new RegExp('(?:^|[^a-z0-9])house[\\s_-]*' + hid + '(?:$|[^a-z0-9])', 'i');
      const matchAB = candidates.find(function (g) {
        return re.test(g.id) || re.test(g.name);
      });
      if (matchAB) {
        return matchAB;
      }
    }
    if (hid === 'glass' || /\bglass\b/i.test(house.name || '')) {
      const matchGlass = candidates.find(function (g) {
        return g.type === 'greenhouse' && /\bglass\b/i.test(normName(g.id) + ' ' + normName(g.name));
      });
      if (matchGlass) {
        return matchGlass;
      }
    }
    return null;
  }

  function steerTitleFor(intent, method, way) {
    if (way) {
      return way.label;
    }
    if (intent.label) {
      return String(intent.label);
    }
    if (intent.title) {
      return String(intent.title);
    }
    const lever = intent.lever;
    const dir = intent.direction;
    if (lever === 'climate') {
      return dir === 'fruit' ? 'Warmer days' : 'Cooler days';
    }
    if (lever === 'water') {
      if (method === 'bag') {
        return dir === 'fruit' ? 'Drier bags' : 'Wetter bags';
      }
      return dir === 'fruit' ? 'Drier beds' : 'Fuller beds';
    }
    if (lever === 'feed') {
      return dir === 'fruit' ? 'Stronger feed' : 'Softer feed';
    }
    if (intent.pace > 0) {
      return 'Warmer, day and night';
    }
    if (intent.pace < 0) {
      return 'Cooler, day and night';
    }
    return 'Steer';
  }

  function formatVerdictWord(raw) {
    const key = String(raw || '').trim().toLowerCase();
    if (key === 'worked') {
      return 'Worked';
    }
    if (key === 'partly') {
      return 'Partly';
    }
    if (key === 'no change' || key === 'none') {
      return 'No change';
    }
    if (key === 'didn’t' || key === "didn't" || key === 'did not') {
      return 'Didn’t';
    }
    return '';
  }

  function collectSteers(eng, book, gardenId, planYear, method) {
    const F = node ? require('./farmcore.js') : root.LRFCore;
    const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
    const K = node ? require('./walklog.js') : root.LRFWalkLog;
    const weeksMap = isObj(book && book.weeks) ? book.weeks : {};
    const list = Object.values(weeksMap)
      .filter(function (rec) {
        return isObj(rec) && rec.gardenId === gardenId && typeof rec.week === 'string';
      })
      .sort(function (a, b) {
        return a.week.localeCompare(b.week);
      });

    // a kept move is judged as the engine judges it, so the season never says one worked that the engine has ruled out
    const judged = new Map(F.judgeMoves(eng, gardenId, A.movesOf(list), K.walks(book, gardenId).map(K.checkinOf)).map(function (m) {
      return [m.week, m.answered];
    }));

    const out = [];
    for (let i = 0; i < list.length; i++) {
      const rec = list[i];
      const intent = isObj(rec.intent) ? rec.intent : null;
      if (!intent) {
        continue;
      }
      const move = isObj(intent.move) ? intent.move : null;
      const hasMove = Boolean(move || (intent.lever && intent.direction) || (intent.pace && intent.paceLever));
      if (!hasMove) {
        continue;
      }
      const monday = mondayOfIsoWeek(rec.week);
      if (!monday) {
        continue;
      }
      if (planYear && Number(rec.week.slice(0, 4)) !== planYear && Number(monday.slice(0, 4)) !== planYear) {
        continue;
      }
      let verdict = formatVerdictWord(rec.outcome || rec.verdict);
      if (!verdict && move) {
        const ans = judged.get(rec.week);
        verdict = ans === true ? 'Worked' : ans === false ? 'No change' : '';
      } else if (!verdict && F && typeof F.answered === 'function') {
        const nextWithRead = list.slice(i + 1).find(function (nextRec) {
          return isObj(nextRec.read) && (Number.isFinite(nextRec.read.score) || Number.isFinite(nextRec.read.paceScore));
        });
        if (nextWithRead) {
          const ans = F.answered(rec, nextWithRead.read);
          if (ans === true) {
            verdict = 'Worked';
          } else if (ans === false) {
            verdict = 'No change';
          }
        }
      }
      const zoneIds = [];
      if ((move || intent).lever === 'water' && isObj(rec.changes)) {
        const keys = Object.keys(rec.changes);
        for (let k = 0; k < keys.length; k++) {
          const parts = keys[k].split('|');
          if (parts[0] === 'water' && parts[2] && !zoneIds.includes(parts[2])) {
            zoneIds.push(parts[2]);
          }
        }
      }
      out.push({
        week: rec.week,
        date: monday,
        title: steerTitleFor(intent, method, move && F.moveWay(move.id)),
        verdict: verdict,
        lever: (move || intent).lever || intent.paceLever || '',
        zoneIds: zoneIds
      });
    }
    return out;
  }

  function collectOneOffs(book, gardenId, zoneId, planYear, timeZone) {
    const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
    const W = node ? require('./waterfeed.js') : root.LRFWaterFeed;
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const seen = new Map();
    const put = function (date, label) {
      if (!parseIsoDate(date)) {
        return;
      }
      if (planYear && Number(date.slice(0, 4)) !== planYear) {
        return;
      }
      if (!seen.has(date)) {
        seen.set(date, { date: date, label: label || '' });
      }
    };

    const weeksMap = isObj(book && book.weeks) ? book.weeks : {};
    const weekRecs = Object.values(weeksMap).filter(function (rec) {
      return isObj(rec) && rec.gardenId === gardenId;
    });
    for (let i = 0; i < weekRecs.length; i++) {
      const rec = weekRecs[i];
      if (isObj(rec.days)) {
        const dayEntries = Object.entries(rec.days);
        for (let j = 0; j < dayEntries.length; j++) {
          const dayKey = dayEntries[j][0];
          const dayVal = dayEntries[j][1];
          if (isObj(dayVal) && isObj(dayVal.oneOff)) {
            const zMatch = !dayVal.oneOff.zoneId || dayVal.oneOff.zoneId === zoneId;
            if (zMatch) {
              const mins = Number(dayVal.oneOff.minutes);
              put(dayKey, Number.isFinite(mins) && mins > 0 ? '+' + Math.round(mins) + ' min' : '');
            }
          }
        }
      }
      if (isObj(rec.changes) && A && typeof A.fateOf === 'function') {
        const chEntries = Object.entries(rec.changes);
        for (let j = 0; j < chEntries.length; j++) {
          const chKey = chEntries[j][0];
          const chVal = chEntries[j][1];
          const match = /^water\|one-?off\|(.+)$/i.exec(chKey);
          if (!match) {
            continue;
          }
          if (zoneId && match[1] !== zoneId) {
            continue;
          }
          if (A.fateOf(chVal) !== 'approved') {
            continue;
          }
          let dayIso = '';
          const atStamp = chVal.answer && chVal.answer.at;
          if (atStamp && Q && typeof Q.farmDayOf === 'function') {
            try {
              dayIso = Q.farmDayOf(atStamp, timeZone);
            } catch (err) {
              dayIso = '';
            }
          }
          if (!dayIso && typeof rec.week === 'string') {
            dayIso = mondayOfIsoWeek(rec.week);
          }
          const mins = Number(chVal.answer && chVal.answer.to);
          put(dayIso, Number.isFinite(mins) && mins > 0 ? '+' + Math.round(mins) + ' min' : '');
        }
      }
    }

    if (W && typeof W.groups === 'function' && zoneId) {
      const runs = W.groups(book, 'run');
      for (let i = 0; i < runs.length; i++) {
        const g = runs[i];
        const r = g && g.chosen;
        if (!r || g.workConflict || r.status === 'Skipped') {
          continue;
        }
        if (r.zoneId !== zoneId) {
          continue;
        }
        const isOneOff = r.oneOff === true || r.source === 'one-off';
        if (!isOneOff || !r.at) {
          continue;
        }
        let dayIso = '';
        if (Q && typeof Q.farmDayOf === 'function') {
          try {
            dayIso = Q.farmDayOf(r.at, timeZone);
          } catch (err) {
            dayIso = '';
          }
        }
        const mins = Number(g.elapsed != null ? g.elapsed : r.elapsed);
        put(dayIso, Number.isFinite(mins) && mins > 0 ? '+' + Math.round(mins) + ' min' : '');
      }
    }

    return Array.from(seen.values()).sort(function (a, b) {
      return a.date.localeCompare(b.date);
    });
  }

  function finiteNum(value) {
    if (value == null || value === '' || typeof value === 'boolean') {
      return null;
    }
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  function isVoided(voids, row, key) {
    if (!isObj(voids)) {
      return false;
    }
    if (row && row.id != null && voids[row.id]) {
      return true;
    }
    return key != null && Boolean(voids[key]);
  }

  /**
   * Read latest moisture and optional epoch seconds from a book.soilDays summary.soilmoisture array.
   * equipment.js writes 5-tuples: [min, max, latest, latestEpochSec, count].
   * Shorter legacy arrays ([min, latest] or [latest]) fall back to their last finite value.
   */
  function readSoilDayMoisture(arr) {
    if (!Array.isArray(arr) || !arr.length) {
      return null;
    }
    if (arr.length >= 3) {
      const latest = finiteNum(arr[2]);
      if (latest == null) {
        return null;
      }
      const rawSec = arr.length >= 4 ? finiteNum(arr[3]) : null;
      const epochSec = rawSec != null && rawSec > 0 ? rawSec : null;
      return { value: latest, epochSec: epochSec };
    }
    for (let i = arr.length - 1; i >= 0; i--) {
      const val = finiteNum(arr[i]);
      if (val != null) {
        return { value: val, epochSec: null };
      }
    }
    return null;
  }

  function placementBounds(pl) {
    const hasStart = Boolean(pl && pl.startAt != null && String(pl.startAt).trim() !== '');
    const hasEnd = Boolean(pl && pl.endAt != null && String(pl.endAt).trim() !== '');
    const startMs = hasStart ? Date.parse(pl.startAt) : NaN;
    const endMs = hasEnd ? Date.parse(pl.endAt) : Infinity;
    if (hasStart && !Number.isFinite(startMs)) {
      return null;
    }
    if (hasEnd && !Number.isFinite(endMs)) {
      return null;
    }
    if (hasStart && hasEnd && endMs <= startMs) {
      return null;
    }
    return { hasStart: hasStart, hasEnd: hasEnd, startMs: startMs, endMs: endMs };
  }

  /**
   * Read marked-meter daily usable-water evenings (forward-compatible with #801).
   * Unmarked Ecowitt probes are NEVER converted to % of usable water (farmcore.js line 844).
   */
  function collectMarkedMeterEvenings(book, placements, pFraction, planYear, timeZone) {
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const voids = isObj(book && book.voids) ? book.voids : {};
    const allPlacements = Q && typeof Q.activePlacements === 'function'
      ? Q.activePlacements(book)
      : (placements || []);
    const marked = (placements || []).filter(function (pl) {
      if (!pl || pl.steppedOut || isVoided(voids, pl, null)) {
        return false;
      }
      const m = pl.marks;
      if (!isObj(m) || !isObj(m.full) || !isObj(m.refill)) {
        return false;
      }
      const fullVal = finiteNum(m.full.reading);
      const refillVal = finiteNum(m.refill.reading);
      return fullVal != null && refillVal != null && fullVal > refillVal;
    });
    if (!marked.length) {
      return { evenings: [], calibratedOn: null };
    }

    let latestMarkDate = '';
    for (let i = 0; i < marked.length; i++) {
      const m = marked[i].marks;
      const dates = [m.full.at, m.refill.at];
      for (let j = 0; j < dates.length; j++) {
        const raw = String(dates[j] || '');
        const iso = parseIsoDate(raw.slice(0, 10)) ? raw.slice(0, 10) : '';
        if (iso && iso > latestMarkDate) {
          latestMarkDate = iso;
        }
      }
    }

    const byDateProbe = new Map();
    const recordPoint = function (dateIso, pl, sensorVal, obsMs) {
      if (!parseIsoDate(dateIso) || !Number.isFinite(sensorVal)) {
        return;
      }
      if (planYear && Number(dateIso.slice(0, 4)) !== planYear) {
        return;
      }
      const full = Number(pl.marks.full.reading);
      const ref = Number(pl.marks.refill.reading);
      const pctUsable = clamp(100 - pFraction * 100 * (full - sensorVal) / (full - ref), 0, 100);
      const probeKey = pl.id || (String(pl.gatewayId || pl.gateway || '') + '|' + String(pl.channel || ''));
      const ts = Number.isFinite(obsMs) ? obsMs : null;
      let perProbe = byDateProbe.get(dateIso);
      if (!perProbe) {
        perProbe = new Map();
        byDateProbe.set(dateIso, perProbe);
      }
      const prev = perProbe.get(probeKey);
      if (!prev) {
        perProbe.set(probeKey, { pctUsable: pctUsable, obsMs: ts });
        return;
      }
      if (ts != null && (prev.obsMs == null || ts > prev.obsMs)) {
        perProbe.set(probeKey, { pctUsable: pctUsable, obsMs: ts });
      } else if (ts === prev.obsMs && pctUsable < prev.pctUsable) {
        perProbe.set(probeKey, { pctUsable: pctUsable, obsMs: ts });
      }
    };

    const sameSource = function (row, pl) {
      if (!row) {
        return false;
      }
      if (Q && typeof Q.sameProbeSource === 'function') {
        return Q.sameProbeSource(row, pl);
      }
      return row.gateway === pl.gateway && row.channel === pl.channel;
    };

    const dayOfMs = function (ms, row) {
      if (!Number.isFinite(ms)) {
        return null;
      }
      if (Q && typeof Q.isLegacyUtcDay === 'function' && Q.isLegacyUtcDay(row)) {
        return new Date(ms).toISOString().slice(0, 10);
      }
      if (Q && typeof Q.farmDayOf === 'function') {
        const tz = row && row.timeZone ? row.timeZone : timeZone;
        if (tz) {
          try {
            return Q.farmDayOf(ms, tz);
          } catch (err) {
            /* fall back to UTC date string below */
          }
        }
      }
      return new Date(ms).toISOString().slice(0, 10);
    };

    const placementMatchesInstant = function (pl, row, obsMs) {
      if (!sameSource(row, pl)) {
        return false;
      }
      if (row.gardenId && pl.gardenId && row.gardenId !== pl.gardenId) {
        return false;
      }
      const bounds = placementBounds(pl);
      if (!bounds || !Number.isFinite(obsMs)) {
        return false;
      }
      if (bounds.hasStart && obsMs < bounds.startMs) {
        return false;
      }
      if (bounds.hasEnd && obsMs >= bounds.endMs) {
        return false;
      }
      if (Q && typeof Q.resolvePlacement === 'function' && allPlacements.length && pl.id) {
        const res = Q.resolvePlacement(allPlacements, row, new Date(obsMs).toISOString());
        if (res && res.status === 'conflict') {
          return false;
        }
        if (res && res.status === 'matched' && res.placement && res.placement.id !== pl.id) {
          return false;
        }
      }
      return true;
    };

    const placementMatchesSoilDay = function (pl, row, epochSec) {
      if (!sameSource(row, pl)) {
        return false;
      }
      if (row.gardenId && pl.gardenId && row.gardenId !== pl.gardenId) {
        return false;
      }
      const bounds = placementBounds(pl);
      if (!bounds) {
        return false;
      }
      if (epochSec != null) {
        return placementMatchesInstant(pl, row, epochSec * 1000);
      }
      if (bounds.hasStart) {
        const startDay = dayOfMs(bounds.startMs, row);
        if (startDay && row.date < startDay) {
          return false;
        }
      }
      if (bounds.hasEnd) {
        const endDay = dayOfMs(bounds.endMs - 1, row);
        if (endDay && row.date > endDay) {
          return false;
        }
      }
      return true;
    };

    const soilDayEntries = Object.entries(isObj(book && book.soilDays) ? book.soilDays : {});
    for (let i = 0; i < soilDayEntries.length; i++) {
      const key = soilDayEntries[i][0];
      const row = soilDayEntries[i][1];
      if (!isObj(row) || isVoided(voids, row, key) || !parseIsoDate(row.date)) {
        continue;
      }
      if (!isObj(row.summary) || !Array.isArray(row.summary.soilmoisture)) {
        continue;
      }
      const reading = readSoilDayMoisture(row.summary.soilmoisture);
      if (!reading) {
        continue;
      }
      const pl = marked.find(function (cand) {
        return placementMatchesSoilDay(cand, row, reading.epochSec);
      });
      if (!pl) {
        continue;
      }
      const obsMs = reading.epochSec != null ? reading.epochSec * 1000 : null;
      recordPoint(row.date, pl, reading.value, obsMs);
    }

    const soilEntries = Object.entries(isObj(book && book.soil) ? book.soil : {})
      .map(function (entry) {
        const row = entry[1];
        const value = isObj(row) ? finiteNum(row.value) : null;
        const obsMs = isObj(row) && row.at ? Date.parse(row.at) : NaN;
        return { key: entry[0], row: row, value: value, obsMs: obsMs };
      })
      .filter(function (item) {
        return isObj(item.row) && !isVoided(voids, item.row, item.key) &&
          item.row.kind === 'soilmoisture' && item.value != null && Number.isFinite(item.obsMs);
      })
      .sort(function (a, b) {
        return a.obsMs - b.obsMs;
      });
    for (let i = 0; i < soilEntries.length; i++) {
      const item = soilEntries[i];
      const row = item.row;
      const pl = marked.find(function (cand) {
        return placementMatchesInstant(cand, row, item.obsMs);
      });
      if (!pl) {
        continue;
      }
      let dayIso = '';
      if (Q && typeof Q.farmDayOf === 'function') {
        try {
          dayIso = Q.farmDayOf(row.at, timeZone);
        } catch (err) {
          dayIso = '';
        }
      }
      recordPoint(dayIso, pl, item.value, item.obsMs);
    }

    const evenings = Array.from(byDateProbe.entries())
      .sort(function (a, b) {
        return a[0].localeCompare(b[0]);
      })
      .map(function (pair) {
        let minPct = Infinity;
        pair[1].forEach(function (entry) {
          if (entry.pctUsable < minPct) {
            minPct = entry.pctUsable;
          }
        });
        return { date: pair[0], level: Number(minPct.toFixed(1)), source: 'meter' };
      });
    return {
      evenings: evenings,
      calibratedOn: latestMarkDate ? formatMonthDay(latestMarkDate) : null
    };
  }

  function plantingStartForBeds(eng, bedIds, planYear) {
    if (!eng || !eng.plan || !Array.isArray(eng.plan.plantings) || !bedIds.length) {
      return '';
    }
    const E = node ? require('./engine.js') : root.LRFEngine;
    const bedSet = new Set(bedIds);
    let earliest = '';
    for (let i = 0; i < eng.plan.plantings.length; i++) {
      const p = eng.plan.plantings[i];
      if (!p || !bedSet.has(p.bedId) || p.failed) {
        continue;
      }
      const calc = eng.calc(p);
      const dt = calc && (calc.field || calc.planned || calc.sow);
      if (!dt) {
        continue;
      }
      let iso = '';
      if (E && typeof E.d2s === 'function') {
        iso = E.d2s(dt);
      } else if (dt instanceof Date) {
        iso = isoOfUtcDate(dt);
      }
      if (!parseIsoDate(iso)) {
        continue;
      }
      if (planYear && Number(iso.slice(0, 4)) !== planYear) {
        continue;
      }
      if (!earliest || iso < earliest) {
        earliest = iso;
      }
    }
    return earliest;
  }

  function bedSummaryLabel(eng, bedIds) {
    if (!eng || !Array.isArray(bedIds) || !bedIds.length) {
      return '';
    }
    const labels = bedIds.map(function (id) {
      const b = eng.bedOf(id);
      const name = b && (b.bed || b.label || b.name);
      return name ? String(name) : id;
    });
    if (labels.length === 1) {
      return 'Bed ' + labels[0];
    }
    return 'Beds ' + labels.join(', ');
  }

  /**
   * Collect season chart data for one house from main's existing rules and saved records.
   * Never fabricates ETc, raw unmarked Ecowitt %, steers, or one-offs.
   */
  function collectHouseSeason(eng, house, opts) {
    const o = opts || {};
    const F = node ? require('./farmcore.js') : root.LRFCore;
    const K = node ? require('./walklog.js') : root.LRFWalkLog;
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const garden = resolveGarden(eng, house);
    const houseName = isObj(house) && house.name ? house.name : (garden ? garden.name : '');
    if (!garden || !F) {
      return { garden: null, houseName: houseName, zones: [] };
    }

    const book = F.waterFeedOf(eng);
    const timeZone = Q && typeof Q.farmTimeZone === 'function' ? Q.farmTimeZone(eng.plan) : 'America/New_York';
    const today = o.today || (Q && typeof Q.farmDayOf === 'function' ? Q.farmDayOf(Date.now(), timeZone) : new Date().toISOString().slice(0, 10));
    const planYear = Number(o.year || (eng.plan && eng.plan.settings && eng.plan.settings.year) || today.slice(0, 4));
    const units = F.units(eng, garden.id, today);
    const configuredZones = Object.values(isObj(book.zones) ? book.zones : {})
      .filter(function (z) {
        return isObj(z) && z.gardenId === garden.id;
      })
      .sort(function (a, b) {
        return (Number(a.station) || 999) - (Number(b.station) || 999) || String(a.name || '').localeCompare(String(b.name || ''));
      });

    const gardenBeds = (eng.plan.beds || []).filter(function (b) {
      return b && b.gardenId === garden.id && b.active !== false;
    });
    const zoneSpecs = configuredZones.length
      ? configuredZones.map(function (z) {
        const uZone = units.zones.find(function (u) {
          return u.id === z.id;
        });
        const bedIds = Array.isArray(z.beds) && z.beds.length ? z.beds : (uZone ? uZone.bedIds : []);
        const occ = uZone ? uZone.occupants : [];
        return { id: z.id, name: z.name || garden.name, bedIds: bedIds, occupants: occ, zone: z };
      })
      : [{
        id: 'house:' + garden.id,
        name: garden.name,
        bedIds: gardenBeds.map(function (b) {
          return b.id;
        }),
        occupants: units.climate ? units.climate.occupants : [],
        zone: null
      }];

    const walks = K ? K.walks(book, garden.id).filter(function (w) {
      return w.date <= today && (!planYear || Number(w.date.slice(0, 4)) === planYear);
    }) : [];
    const placements = Q && typeof Q.activePlacements === 'function' ? Q.activePlacements(book) : [];
    const houseMethod = zoneSpecs[0] && zoneSpecs[0].occupants[0] ? zoneSpecs[0].occupants[0].method : 'soil';
    const allSteers = collectSteers(eng, book, garden.id, planYear, houseMethod);

    const outZones = [];
    for (let i = 0; i < zoneSpecs.length; i++) {
      const zs = zoneSpecs[i];
      const crop = (zs.occupants || []).map(function (occ) {
        return occ.crop;
      }).find(Boolean) || undefined;
      let method = (zs.occupants && zs.occupants[0] && zs.occupants[0].method) || 'soil';
      if (!zs.occupants.length && zs.bedIds.length && typeof F.methodOf === 'function') {
        const firstBed = eng.bedOf(zs.bedIds[0]);
        if (firstBed) {
          method = F.methodOf(firstBed) || 'soil';
        }
      }
      const zoneArg = {
        id: zs.id,
        crop: crop,
        method: method,
        tawIn: zs.zone && Number.isFinite(Number(zs.zone.tawIn)) ? Number(zs.zone.tawIn) : undefined
      };

      const walkObs = [];
      for (let wIdx = 0; wIdx < walks.length; wIdx++) {
        const checkin = K.checkinOf(walks[wIdx]);
        const felt = F.feltIn(zs.zone ? zs.id : null, zs.bedIds, checkin);
        for (let fIdx = 0; fIdx < felt.length; fIdx++) {
          walkObs.push({ date: walks[wIdx].date, feel: felt[fIdx].feel, from: 'feel' });
        }
      }

      const baselineSoil = F.soilWater(zoneArg, [], []);
      let refill = Math.round((1 - baselineSoil.p) * 100);
      let estimated = true;
      let calibratedOn = null;
      if (isObj(baselineSoil.bands) && Number.isFinite(Number(baselineSoil.bands.refill))) {
        refill = Math.round(Number(baselineSoil.bands.refill));
        estimated = baselineSoil.bands.source !== 'meter';
        calibratedOn = baselineSoil.bands.markedOn ? formatMonthDay(baselineSoil.bands.markedOn) : null;
      }

      const zonePlacements = placements.filter(function (pl) {
        if (!pl || pl.gardenId !== garden.id) {
          return false;
        }
        if ((zs.zone && pl.zoneId === zs.id) || zs.bedIds.includes(pl.bedId)) {
          return true;
        }
        return zoneSpecs.length === 1 && !pl.zoneId && !pl.bedId;
      });
      const markedData = collectMarkedMeterEvenings(book, zonePlacements, baselineSoil.p, planYear, timeZone);
      if (markedData.calibratedOn) {
        estimated = false;
        calibratedOn = markedData.calibratedOn;
      }

      const dailyInput = isObj(o.dailyByZone) && Array.isArray(o.dailyByZone[zs.id]) ? o.dailyByZone[zs.id] : [];
      const eveningsMap = new Map();
      const sourceLabels = [];

      if (dailyInput.length) {
        const sortedDays = dailyInput
          .filter(function (d) {
            return d && parseIsoDate(d.date) && d.date <= today;
          })
          .sort(function (a, b) {
            return a.date.localeCompare(b.date);
          });
        for (let dIdx = 0; dIdx < sortedDays.length; dIdx++) {
          const slice = sortedDays.slice(0, dIdx + 1);
          const obsUpTo = walkObs.filter(function (ob) {
            return ob.date <= sortedDays[dIdx].date;
          });
          const sw = F.soilWater(zoneArg, slice, obsUpTo);
          if (sw && Number.isFinite(sw.drIn) && Number.isFinite(sw.tawIn) && sw.tawIn > 0) {
            const pct = clamp((1 - sw.drIn / sw.tawIn) * 100, 0, 100);
            eveningsMap.set(sortedDays[dIdx].date, { date: sortedDays[dIdx].date, level: Number(pct.toFixed(1)), source: 'balance' });
          }
        }
        sourceLabels.push('the daily balance');
      }

      if (markedData.evenings.length) {
        for (let mIdx = 0; mIdx < markedData.evenings.length; mIdx++) {
          eveningsMap.set(markedData.evenings[mIdx].date, markedData.evenings[mIdx]);
        }
        sourceLabels.push('marked soil meters');
      }

      if (!dailyInput.length && walkObs.length) {
        const walkByDate = new Map();
        for (let obIdx = 0; obIdx < walkObs.length; obIdx++) {
          const ob = walkObs[obIdx];
          if (eveningsMap.has(ob.date)) {
            continue;
          }
          const sw = F.soilWater(zoneArg, [{ date: ob.date, etcIn: 0, appliedIn: 0 }], [ob]);
          if (sw && Number.isFinite(sw.share)) {
            const pct = Number(clamp(100 - sw.share * (100 - refill), 0, 100).toFixed(1));
            const prev = walkByDate.get(ob.date);
            if (prev == null || pct < prev) {
              walkByDate.set(ob.date, pct);
            }
          }
        }
        walkByDate.forEach(function (pct, dateIso) {
          eveningsMap.set(dateIso, { date: dateIso, level: pct, source: 'walk' });
        });
        if (walkByDate.size) {
          sourceLabels.push('recorded walks');
        }
      }

      const evenings = Array.from(eveningsMap.values()).sort(function (a, b) {
        return a.date.localeCompare(b.date);
      });
      const zoneSteers = allSteers.filter(function (st) {
        return !st.zoneIds.length || !zs.zone || st.zoneIds.includes(zs.id);
      });
      const zoneOneOffs = collectOneOffs(book, garden.id, zs.zone ? zs.id : null, planYear, timeZone);
      const sinceDate = plantingStartForBeds(eng, zs.bedIds, planYear);
      const hasUnmarkedMeters = zonePlacements.length > 0 && !markedData.calibratedOn;

      let sourceNote = '';
      if (sourceLabels.length) {
        sourceNote = 'From ' + sourceLabels.join(' and ') + '.';
      } else if (hasUnmarkedMeters) {
        sourceNote = 'Soil meters are not marked yet; bands use the soil table until full and refill are marked.';
      }

      outZones.push({
        zoneId: zs.id,
        zoneName: zs.name,
        zoneSub: bedSummaryLabel(eng, zs.bedIds),
        refill: refill,
        estimated: estimated,
        calibratedOn: calibratedOn,
        sinceDate: sinceDate,
        today: today,
        evenings: evenings,
        steers: zoneSteers,
        oneOffs: zoneOneOffs,
        sourceNote: sourceNote
      });
    }

    return { garden: garden, houseName: houseName, zones: outZones };
  }

  /* ── Mounting onto a house's page (js/climateview.js) ── */

  function renderInto(host, house, opts) {
    if (!host) {
      return;
    }
    const App = root.LRFApp;
    if (!App || !App.state || !App.state.ready || !App.state.engine || !App.feature('water')) {
      host.hidden = true;
      host._wsWidth = 0;
      host.replaceChildren();
      return;
    }
    const data = collectHouseSeason(App.state.engine, house, opts);
    if (!data.garden) {
      host.hidden = true;
      host._wsWidth = 0;
      host.replaceChildren();
      return;
    }

    const openZones = new Set();
    const openNodes = host.querySelectorAll('details.ws-details[open]');
    for (let i = 0; i < openNodes.length; i++) {
      if (openNodes[i].dataset.zoneId) {
        openZones.add(openNodes[i].dataset.zoneId);
      }
    }

    host.hidden = false;
    const isPhone = typeof document !== 'undefined' && document.body.classList.contains('phone');
    const hostW = Math.round(host.clientWidth || 0);
    host._wsWidth = hostW;
    const narrow = hostW ? hostW < 592 : isPhone;
    const measured = hostW ? hostW - (narrow ? 24 : 32) : (isPhone ? 334 : 680);
    const chartWidth = Math.max(260, measured);

    const wrap = el('section', 'ws-section');
    wrap.dataset.hook = 'ws-section';
    const header = el('header', 'ws-section-head');
    header.appendChild(el('h4', 'ws-section-title', 'The season'));
    header.appendChild(el('span', 'ws-section-sub', data.garden.name + ', root zone each evening'));
    wrap.appendChild(header);

    const list = el('div', 'ws-zones');
    for (let i = 0; i < data.zones.length; i++) {
      const z = data.zones[i];
      list.appendChild(seasonChart(Object.assign({}, z, {
        width: chartWidth,
        detailsOpen: openZones.has(String(z.zoneId || ''))
      })));
    }
    wrap.appendChild(list);
    host.replaceChildren(wrap);
  }

  function mount(host, house, opts) {
    activeMount = { host: host, house: house, opts: opts || null };
    if (!wiredEvents && root.LRFApp && typeof root.LRFApp.on === 'function') {
      wiredEvents = true;
      root.LRFApp.on('plan', function () {
        if (!activeMount || !activeMount.host || !activeMount.host.isConnected) {
          activeMount = null;
          return;
        }
        renderInto(activeMount.host, activeMount.house, activeMount.opts);
      });
    }
    renderInto(host, house, opts);
  }

  function resize(host, house) {
    if (!host || host.hidden) {
      return;
    }
    const width = Math.round(host.clientWidth || 0);
    if (!width || width === host._wsWidth) {
      return;
    }
    const opts = activeMount && activeMount.host === host ? activeMount.opts : null;
    renderInto(host, house, opts);
  }

  const api = {
    summarizeEvenings: summarizeEvenings,
    formatMonthDay: formatMonthDay,
    resolveGarden: resolveGarden,
    collectHouseSeason: collectHouseSeason,
    seasonChart: seasonChart,
    mount: mount,
    resize: resize
  };

  root.LRFWaterSeason = api;
  if (node) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
