/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — Water, Feed screen.
 * One card per Dosatron with D14MZ2 illustration over stock tanks, then the pressed card's fill:
 * ppm chart (js/watercharts.js) with the readings folded under it, what goes in the tanks,
 * and the recipe record.
 *
 * Reads only what main already keeps (dosatrons.js, waterfeed.js, equipment.js, labtests.js, advicelog.js)
 * and, when present, LRFCore.feedGuide (#856). No rule arithmetic in this screen; a Dosatron is always a hand job.
 */
(function (root) {
  'use strict';

  const App = root.LRFApp;
  const UI = root.LRFUI;
  const W = root.LRFWaterFeed;
  const D = root.LRFDosatrons;
  const WC = root.LRFWaterCharts;
  const LT = root.LRFLabTests;
  const E = root.LRFEquipment;
  const A = root.LRFAdviceLog;
  const { h, num } = UI;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const DAY = 86400000;
  const FULL_MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const FULL_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const LEFT_CHOICES = [[0, 'None'], [0.25, '¼'], [0.5, '½'], [0.75, '¾']];
  const CORE_ELEMENTS = [
    { symbol: 'N', name: 'Nitrogen', match: /nitrogen|\bno3\b|\bnh4\b|\btotal n\b|^n$/i },
    { symbol: 'P', name: 'Phosphorus', match: /phosphor|\bpo4\b|\bp2o5\b|^p$/i },
    { symbol: 'K', name: 'Potassium', match: /potass|\bk2o\b|^k$/i },
    { symbol: 'Ca', name: 'Calcium', match: /calcium|^ca$/i },
    { symbol: 'Mg', name: 'Magnesium', match: /magnes|^mg$/i }
  ];
  const EXTRA_ELEMENTS = {
    S: { symbol: 'S', name: 'Sulfur', match: /sulf|\bso4\b|^s$/i }
  };

  let svgSeq = 0;

  const ui = {
    selectedId: '',
    phoneTab: 'fill',
    phoneMore: false,
    whyEl: '',
    showPounds: false,
    askEmpty: '',
    askOldMix: '',
    leftByKey: {},
    weighedByKey: {},
    lastAction: null,
    order: null
  };

  const book = () => App.state.plan?.lrfNext?.waterFeed || {};
  const readOnly = () => !!App.windowState();
  const onPhone = () => document.body.classList.contains('phone') || window.innerWidth <= 720;
  const nowIso = () => new Date().toISOString();

  function todayIso() {
    if (typeof App.today === 'function') {
      const val = App.today();
      if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
        return val;
      }
    }
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function redraw() {
    if (root.LRFWaterView && typeof root.LRFWaterView.render === 'function') {
      root.LRFWaterView.render();
    }
    if (root.LRFSowView && typeof root.LRFSowView.render === 'function') {
      root.LRFSowView.render();
    }
  }

  function undoes(label) {
    const last = App.lastChange();
    return !!last && last.kind === 'saved' && last.canUndo && last.label === label;
  }

  function listWords(items) {
    if (items.length < 2) {
      return items.join('');
    }
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  }

  function formatFullDate(stamp) {
    if (!stamp) {
      return '—';
    }
    const str = String(stamp);
    let date;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (m) {
      date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    } else {
      date = new Date(str);
    }
    if (!Number.isFinite(+date)) {
      return '—';
    }
    return FULL_MONTHS[date.getMonth()] + ' ' + date.getDate();
  }

  function formatWeekday(daysFromNow) {
    const target = new Date(Date.now() + daysFromNow * DAY);
    if (daysFromNow <= 0) {
      return 'Today';
    }
    if (daysFromNow <= 6) {
      return FULL_DAYS[target.getDay()];
    }
    return FULL_MONTHS[target.getMonth()] + ' ' + target.getDate();
  }

  function formatClockTime(stamp) {
    if (!stamp) {
      return '';
    }
    const raw = new Date(stamp).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return WC ? WC.formatTime(raw) : raw;
  }

  function formatLb(lb) {
    if (!Number.isFinite(lb)) {
      return '—';
    }
    if (lb >= 10) {
      return num(lb, 1) + ' lb';
    }
    const rounded = Math.round(lb * 100) / 100;
    if (Math.abs(rounded * 10 - Math.round(rounded * 10)) < 0.001) {
      return num(rounded, 1) + ' lb';
    }
    return num(rounded, 2) + ' lb';
  }

  function formatGal(gal) {
    if (!Number.isFinite(gal)) {
      return '—';
    }
    if (Math.abs(gal - Math.round(gal)) < 0.05) {
      return num(Math.round(gal)) + ' gal';
    }
    return num(gal, 1) + ' gal';
  }

  function formatRateLb(lb) {
    if (!Number.isFinite(lb)) {
      return '—';
    }
    const r = Math.round(lb * 10000) / 10000;
    return String(r) + ' lb';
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

  /** Draw a realistic Dosatron D14MZ2 (blue bell housing, ported body, injector with ratio ring) over one stock tank. */
  function drawD14Unit(opts) {
    const o = opts || {};
    const prefix = 'fd-d14-' + (++svgSeq) + '-';
    const width = Number(o.width) || 46;
    const height = Math.round((width * 206) / 74);
    const pct = o.pct != null && Number.isFinite(o.pct) ? Math.max(0, Math.min(100, Math.round(o.pct))) : null;
    const muted = Boolean(o.muted);
    const liquidColor = o.liquidColor || '#c5d8ec';
    const labelText = pct != null ? pct + '%' : '—';

    const svgAttrs = {
      viewBox: '0 0 74 206',
      width: width,
      height: height,
      class: 'fd-d14-svg' + (muted ? ' fd-d14-svg--muted' : '')
    };
    if (o.decorative) {
      svgAttrs['aria-hidden'] = 'true';
    } else {
      svgAttrs.role = 'img';
      svgAttrs['aria-label'] = o.ariaLabel || ('Dosatron tank at ' + labelText);
    }
    const svg = sv('svg', svgAttrs);

    const defs = sv('defs', null, svg);
    const addGrad = function (id, stops) {
      const g = sv('linearGradient', { id: prefix + id, x1: '0', x2: '1' }, defs);
      for (let i = 0; i < stops.length; i++) {
        sv('stop', { offset: stops[i][0], 'stop-color': stops[i][1] }, g);
      }
    };
    addGrad('bell', [
      ['0', '#123f78'], ['0.22', '#2a6fc0'], ['0.42', '#4a92dc'],
      ['0.7', '#2464b0'], ['1', '#0f3566']
    ]);
    addGrad('dark', [['0', '#0e3361'], ['0.4', '#235fa6'], ['1', '#0c2c55']]);
    addGrad('stem', [['0', '#cfd8de'], ['0.35', '#ffffff'], ['0.7', '#eef2f5'], ['1', '#b3c0c9']]);
    addGrad('nut', [['0', '#1b2229'], ['0.45', '#4a535c'], ['1', '#161c22']]);
    addGrad('tank', [['0', '#dfe5e1'], ['0.3', '#ffffff'], ['1', '#cfd7d2']]);

    // Supply pipe across ported body
    sv('path', { d: 'M0 67h74', stroke: '#c9d2cc', 'stroke-width': '7', fill: 'none' }, svg);
    // Blue bell housing and specular gleam
    sv('path', { d: 'M19 13C19 6 27 2 37 2S55 6 55 13V53H19z', fill: 'url(#' + prefix + 'bell)' }, svg);
    sv('path', { d: 'M23.5 12v36', stroke: '#ffffff', 'stroke-width': '2.2', 'stroke-linecap': 'round', opacity: '0.35', fill: 'none' }, svg);
    sv('path', { d: 'M19.5 13.5C21 8 27 5 37 5', stroke: '#ffffff', 'stroke-width': '1.2', 'stroke-linecap': 'round', opacity: '0.45', fill: 'none' }, svg);
    // Brand nameplate strip
    sv('rect', { x: '24', y: '25', width: '26', height: '7', rx: '1.5', fill: '#ffffff', opacity: '0.92' }, svg);
    sv('path', { d: 'M27 28.5h20', stroke: '#1d5aa3', 'stroke-width': '2', opacity: '0.85', fill: 'none' }, svg);
    // Ribbed lock collar
    sv('rect', { x: '17', y: '50', width: '40', height: '7', rx: '2', fill: 'url(#' + prefix + 'dark)' }, svg);
    sv('path', { d: 'M21 50.6v5.8M25 50.6v5.8M29 50.6v5.8M33 50.6v5.8M37 50.6v5.8M41 50.6v5.8M45 50.6v5.8M49 50.6v5.8M53 50.6v5.8', stroke: '#0a2547', 'stroke-width': '0.7', opacity: '0.6', fill: 'none' }, svg);
    // Ported body with left and right unions and flow arrow
    sv('path', { d: 'M16 57h42v16c0 2-1.5 3.5-3.5 3.5h-35C17.5 76.5 16 75 16 73z', fill: 'url(#' + prefix + 'bell)' }, svg);
    sv('path', { d: 'M4 61.5h9l1.5 1.5v8l-1.5 1.5H4l-1.5-1.5v-8z', fill: 'url(#' + prefix + 'dark)' }, svg);
    sv('path', { d: 'M61 61.5h9l1.5 1.5v8l-1.5 1.5h-9l-1.5-1.5v-8z', fill: 'url(#' + prefix + 'dark)' }, svg);
    sv('rect', { x: '13', y: '63', width: '4', height: '8', fill: '#123f78' }, svg);
    sv('rect', { x: '57', y: '63', width: '4', height: '8', fill: '#123f78' }, svg);
    sv('path', { d: 'M29 67h13', stroke: '#ffffff', 'stroke-width': '1.8', 'stroke-linecap': 'round', opacity: '0.9', fill: 'none' }, svg);
    sv('path', { d: 'M40 64l3.5 3-3.5 3', stroke: '#ffffff', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: '0.9', fill: 'none' }, svg);
    // Lower nut, ribbed ratio sleeve, and graduated white injector stem
    sv('rect', { x: '23', y: '76', width: '28', height: '6', rx: '1.5', fill: 'url(#' + prefix + 'nut)' }, svg);
    sv('rect', { x: '25', y: '82', width: '24', height: '11', rx: '2', fill: 'url(#' + prefix + 'bell)' }, svg);
    sv('path', { d: 'M28 83v9M31 83v9M34 83v9M37 83v9M40 83v9M43 83v9M46 83v9', stroke: '#0a2547', 'stroke-width': '0.7', opacity: '0.55', fill: 'none' }, svg);
    sv('path', { d: 'M28 93h18v21c0 1.5-1 2.5-2.5 2.5h-13c-1.5 0-2.5-1-2.5-2.5z', fill: 'url(#' + prefix + 'stem)', stroke: '#9aa9b4', 'stroke-width': '0.7' }, svg);
    sv('path', { d: 'M31 97h6M31 100.5h3.5M31 104h6M31 107.5h3.5M31 111h6', stroke: '#1d5aa3', 'stroke-width': '1', fill: 'none' }, svg);
    // Suction barb and tube
    sv('rect', { x: '30', y: '116.5', width: '14', height: '5', rx: '1.2', fill: 'url(#' + prefix + 'nut)' }, svg);
    sv('path', { d: 'M33.5 121.5h7l-1.2 5h-4.6z', fill: '#2b333b' }, svg);
    sv('path', { d: 'M37 126.5V150', stroke: '#cfe3ef', 'stroke-width': '3.2', fill: 'none' }, svg);
    sv('path', { d: 'M37 126.5V150', stroke: '#7fa7bf', 'stroke-width': '1', opacity: '0.8', fill: 'none' }, svg);

    // Tapered stock tank
    sv('path', { d: 'M8 148h58l-4 56H12z', fill: 'url(#' + prefix + 'tank)', stroke: '#a9b5ae', 'stroke-width': '1' }, svg);
    if (pct != null && pct > 0) {
      const usableH = 52;
      const fillH = Math.max(3, (pct / 100) * usableH);
      const topY = 204 - fillH;
      const t = (topY - 148) / 56;
      const leftX = 8 + 4 * t;
      const rightX = 66 - 4 * t;
      const dPath = 'M' + leftX.toFixed(1) + ' ' + topY.toFixed(1) +
        'H' + rightX.toFixed(1) + 'L62 204H12z';
      sv('path', { d: dPath, fill: liquidColor, opacity: '0.92' }, svg);
      sv('path', { d: 'M' + leftX.toFixed(1) + ' ' + topY.toFixed(1) + 'H' + rightX.toFixed(1), stroke: '#ffffff', 'stroke-width': '1', opacity: '0.7', fill: 'none' }, svg);
    }
    sv('rect', { x: '6', y: '145', width: '62', height: '6', rx: '2', fill: '#f4f7f5', stroke: '#a9b5ae', 'stroke-width': '1' }, svg);
    // Suction tube inside tank and foot strainer
    sv('path', { d: 'M37 150v48', stroke: '#cfe3ef', 'stroke-width': '3', fill: 'none' }, svg);
    sv('rect', { x: '33', y: '196', width: '8', height: '5', rx: '1.5', fill: '#5e676d' }, svg);

    const textNode = sv('text', {
      x: '37',
      y: '190',
      'text-anchor': 'middle',
      'font-weight': '700',
      fill: pct != null ? '#13241c' : '#66756d'
    }, svg);
    textNode.setAttribute('font-size', '21');
    textNode.setAttribute('font-family', 'Instrument Sans, system-ui, -apple-system, sans-serif');
    textNode.textContent = labelText;

    return svg;
  }

  function tankLiquidColor(model, tankInfo) {
    if (tankInfo.state === 'empty' || (tankInfo.pct != null && tankInfo.pct <= 15)) {
      return '#f2c6a0';
    }
    if (model.pair) {
      return tankInfo.slot === 'a' ? '#e8dcae' : '#b7d4c0';
    }
    return '#bfd5eb';
  }

  function drawD14Rig(model, width, decorative) {
    const wrap = h('span.fd-rig');
    for (let i = 0; i < model.tankStates.length; i++) {
      const ti = model.tankStates[i];
      wrap.appendChild(drawD14Unit({
        width: width,
        pct: ti.pct,
        liquidColor: tankLiquidColor(model, ti),
        muted: !model.hasStrength && ti.state === 'unknown',
        decorative: decorative,
        ariaLabel: model.d.name + ', ' + ti.shortLabel + ' tank' + (ti.pct != null ? ' at ' + ti.pct + '%' : ', level not marked')
      }));
    }
    return wrap;
  }

  /** Safely query LRFCore.feedGuide (#856) when it exists on the page; null until #856 merges. */
  function readFeedGuide(d, b) {
    if (!root.LRFCore || typeof root.LRFCore.feedGuide !== 'function') {
      return null;
    }
    try {
      const ctx = {
        plan: App.state.plan,
        engine: App.state.engine,
        book: b,
        waterFeed: b
      };
      return root.LRFCore.feedGuide(ctx, d.id, todayIso()) || null;
    } catch {
      return null;
    }
  }

  function feedsSummary(b, d) {
    const plan = App.state.plan;
    const fedBeds = D.bedsFed(b, plan, d.id);
    const byGarden = new Map();
    for (let i = 0; i < fedBeds.length; i++) {
      const bed = fedBeds[i];
      if (!byGarden.has(bed.gardenId)) {
        byGarden.set(bed.gardenId, []);
      }
      byGarden.get(bed.gardenId).push(bed);
    }
    const parts = [];
    const gardenIds = [];
    const gardens = plan?.gardens || [];
    for (const [gid, beds] of byGarden.entries()) {
      gardenIds.push(gid);
      const g = gardens.find(x => x && x.id === gid);
      const gName = g ? g.name : gid;
      const allActive = (plan?.beds || []).filter(x => x && x.active !== false && x.gardenId === gid);
      if (beds.length >= allActive.length) {
        parts.push(gName);
      } else {
        const nums = beds.map(x => String(x.bed || x.id));
        parts.push(gName + ' (' + (nums.length > 1 ? 'beds ' : 'bed ') + listWords(nums) + ')');
      }
    }
    if (d.also) {
      parts.push(d.also + ' by hand');
    }
    return {
      gardenIds: gardenIds,
      beds: fedBeds,
      text: parts.length ? 'Feeds ' + listWords(parts) : 'Not assigned to any garden yet'
    };
  }

  function recipeLine(b, d, pair) {
    const ratioStr = '1:' + num(d.ratio);
    const phTail = d.ph ? ' · pH' : '';
    if (pair) {
      const f = D.FORMULAS[d.formula];
      if (!f) {
        return 'Calcium nitrate · strength not set' + phTail;
      }
      const second = d.formula === 'tomato' ? '4-18-38 + Epsom' : d.formula === 'lettuce' ? '8-15-36 + Epsom' : f.name;
      return 'Calcium nitrate · ' + second + ' · ' + ratioStr + phTail;
    }
    const prod = b.products?.[d.productId];
    if (prod && d.ppm > 0) {
      return prod.name + ', ' + num(d.ppm) + ' ppm · ' + ratioStr + phTail;
    }
    if (prod) {
      return prod.name + ' · strength not set' + phTail;
    }
    return 'Strength not set' + phTail;
  }

  /** Gather existing recorded readings on main for the gardens this Dosatron feeds (lab tests, EC checks, feed meter, soil probes). */
  function gatherReadings(b, d, gardenIds) {
    const labs = [];
    const seenLab = new Set();
    if (LT && typeof LT.forGarden === 'function') {
      for (let i = 0; i < gardenIds.length; i++) {
        const list = LT.forGarden(b, gardenIds[i]) || [];
        for (let j = 0; j < list.length; j++) {
          const t = list[j];
          if (!t || seenLab.has(t.id)) {
            continue;
          }
          seenLab.add(t.id);
          labs.push(t);
        }
      }
    }
    labs.sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')));

    const checks = [];
    if (W && typeof W.fertilityChecks === 'function') {
      const allChecks = W.fertilityChecks(b) || [];
      for (let i = 0; i < allChecks.length; i++) {
        const c = allChecks[i];
        if (c && gardenIds.includes(c.gardenId)) {
          checks.push(c);
        }
      }
    }
    checks.sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')));

    const probes = [];
    if (E && typeof E.activePlacements === 'function') {
      const placements = (E.activePlacements(b) || []).filter(p => gardenIds.includes(p.gardenId));
      const soilRows = W.values(b.soil).filter(r => r && !b.voids?.[r.id] && gardenIds.includes(r.gardenId));
      soilRows.sort((x, y) => String(y.at || '').localeCompare(String(x.at || '')));
      for (let i = 0; i < placements.length; i++) {
        const pl = placements[i];
        const latestEc = soilRows.find(r => r.kind === 'ec' && r.gardenId === pl.gardenId);
        const latestMoist = soilRows.find(r => r.kind === 'soilmoisture' && r.gardenId === pl.gardenId);
        probes.push({ placement: pl, ec: latestEc || null, moisture: latestMoist || null });
      }
    }

    return {
      labs: labs,
      checks: checks,
      probes: probes,
      feedEc: d.ec != null && Number.isFinite(d.ec) ? d.ec : null
    };
  }

  /** Gather actual pounds mixed or delivered in the last week from waterfeed.js reports for this Dosatron. */
  function gatherWeeklyPounds(b, d, gardenIds) {
    const cutoff = Date.now() - 7 * DAY;
    const runs = W.groups(b, 'run').filter(g => {
      const r = g.chosen;
      if (!r || !r.feed || r.feed.mode === 'plain') {
        return false;
      }
      if (D.feedOf(r.feed.tankId) !== d.id) {
        return false;
      }
      const ms = Date.parse(r.at);
      return Number.isFinite(ms) && ms >= cutoff;
    });

    const byGarden = new Map();
    const gardens = App.state.plan?.gardens || [];
    const nameOf = gid => gardens.find(g => g && g.id === gid)?.name || gid || 'Unassigned';

    for (let i = 0; i < runs.length; i++) {
      const g = runs[i];
      const del = W.feedDelivery(g);
      if (!del || del.held || del.plain || !del.totals) {
        continue;
      }
      const gid = g.chosen.gardenId || '';
      if (!byGarden.has(gid)) {
        byGarden.set(gid, { garden: nameOf(gid), gallons: 0, n: 0, runs: 0 });
      }
      const acc = byGarden.get(gid);
      acc.runs++;
      if (Number.isFinite(del.gallons)) {
        acc.gallons += del.gallons;
      }
      if (Number.isFinite(del.totals.n)) {
        acc.n += del.totals.n;
      }
    }

    const mixes = W.groups(b, 'refill').filter(g => {
      const r = g.chosen;
      if (!r || D.feedOf(r.tankId) !== d.id) {
        return false;
      }
      const ms = Date.parse(r.at);
      return Number.isFinite(ms) && ms >= cutoff;
    });
    let mixedN = 0;
    let mixedKnown = false;
    for (let i = 0; i < mixes.length; i++) {
      if (mixes[i].unsettled.length) {
        continue;
      }
      const totals = W.nutrientTotals(Object.values(mixes[i].chosen.items || {}));
      if (Number.isFinite(totals.n)) {
        mixedN += totals.n;
        mixedKnown = true;
      }
    }

    return {
      rows: [...byGarden.values()],
      mixCount: mixes.length,
      mixedN: mixedKnown ? mixedN : null,
      gardenCount: gardenIds.length
    };
  }

  /** Collect saved feed recipe answers/proposals from advicelog (book.weeks.*.changes['feed|recipe|<id>']). */
  function readAdviceEntries(b, d) {
    const out = [];
    const weeks = b?.weeks || {};
    const targetKey = 'feed|recipe|' + d.id;
    const entries = Object.values(weeks);
    for (let i = 0; i < entries.length; i++) {
      const w = entries[i];
      if (!w || !w.changes || !w.changes[targetKey]) {
        continue;
      }
      const ch = w.changes[targetKey];
      const fate = A && typeof A.fateOf === 'function' ? A.fateOf(ch) : (ch.answer?.fate || 'proposed');
      const stamp = ch.answer?.at || ch.proposal?.at || '';
      const text = ch.proposal?.to || ch.answer?.to || '';
      out.push({
        key: w.week + '|' + targetKey,
        week: w.week || '',
        at: stamp,
        dateLabel: formatFullDate(stamp),
        text: String(text || 'Recipe change'),
        fate: fate,
        from: ch.proposal?.from || ''
      });
    }
    out.sort((x, y) => String(x.at || '').localeCompare(String(y.at || '')));
    return out;
  }

  /** Build recipe record rows from recorded refills + advicelog feed suggestions/answers + active feedGuide suggestion. */
  function buildRecipeRecord(b, d, guide, adviceEntries) {
    const rows = [];
    const refills = W.groups(b, 'refill').filter(g => D.feedOf(g.chosen.tankId) === d.id);
    // Group Tank 1 + Tank 2 filled together (same minute) into one recipe record row
    const grouped = new Map();
    for (let i = 0; i < refills.length; i++) {
      const g = refills[i];
      const r = g.chosen;
      const bucket = String(r.at || '').slice(0, 16);
      if (!grouped.has(bucket)) {
        grouped.set(bucket, { at: r.at, ratio: r.ratio || d.ratio, parts: [], disputed: false });
      }
      const entry = grouped.get(bucket);
      if (g.unsettled.length) {
        entry.disputed = true;
      }
      const fresh = r.gallons != null ? r.gallons - (r.remainder || 0) : null;
      const items = Object.values(r.items || {});
      for (let j = 0; j < items.length; j++) {
        const it = items[j];
        if (!it) {
          continue;
        }
        const perGal = fresh > 0 && Number.isFinite(it.lb) ? it.lb / fresh : null;
        entry.parts.push({ name: it.name, perGal: perGal, lb: it.lb });
      }
    }

    const fillEntries = [...grouped.values()].sort((x, y) => String(x.at || '').localeCompare(String(y.at || '')));
    let prevSig = '';
    for (let i = 0; i < fillEntries.length; i++) {
      const fe = fillEntries[i];
      const descParts = fe.parts.map(p => p.perGal != null ? p.name + ' ' + formatRateLb(p.perGal) : p.name);
      const sig = descParts.join('|') + '@' + fe.ratio;
      const same = i > 0 && sig === prevSig;
      prevSig = sig;
      const desc = same
        ? 'Same recipe'
        : descParts.length
          ? descParts.join(', ') + ' a gallon of stock'
          : 'Refill recorded';
      const sub = i === 0
        ? 'First fill recorded · 1:' + num(fe.ratio)
        : same
          ? '1:' + num(fe.ratio)
          : '1:' + num(fe.ratio);
      rows.push({
        at: fe.at,
        dateLabel: formatFullDate(fe.at),
        text: desc,
        sub: sub,
        outcome: fe.disputed ? 'Under review' : i === 0 ? 'Set by you' : same ? 'No suggestion' : 'Set by you',
        tone: fe.disputed ? 'warn' : i === 0 ? 'muted' : 'muted',
        backedBy: ''
      });
    }

    for (let i = 0; i < adviceEntries.length; i++) {
      const ae = adviceEntries[i];
      const outcome = ae.fate === 'approved' ? 'Accepted' : ae.fate === 'declined' ? 'Denied' : 'Waiting for you';
      const tone = ae.fate === 'approved' ? 'good' : ae.fate === 'declined' ? 'muted' : 'waiting';
      rows.push({
        at: ae.at,
        dateLabel: ae.dateLabel,
        text: 'Suggested: ' + ae.text,
        sub: '',
        outcome: outcome,
        tone: tone,
        backedBy: ''
      });
    }

    if (guide && guide.suggestion) {
      const sug = guide.suggestion;
      const sugSummary = suggestionSummaryText(sug);
      const alreadyAnswered = adviceEntries.some(ae => ae.text === sugSummary && (ae.fate === 'approved' || ae.fate === 'declined'));
      if (!alreadyAnswered) {
        const basisWord = sug.basis === 'one' ? ' (one reading)' : ' (readings agree)';
        rows.push({
          at: '9999-12-31T23:59:59Z',
          dateLabel: sug.atFill ? formatFullDate(sug.atFill) : 'Next fill',
          text: 'Suggested: ' + sugSummary + basisWord,
          sub: '',
          outcome: 'Waiting for you',
          tone: 'waiting',
          backedBy: sug.backsIt || ''
        });
      }
    }

    rows.sort((x, y) => String(x.at || '').localeCompare(String(y.at || '')));
    return rows;
  }

  function suggestionSummaryText(sug) {
    if (!sug || !Array.isArray(sug.recipe) || !sug.recipe.length) {
      return 'new recipe at the fill';
    }
    return sug.recipe.map(item => {
      const tankWord = item.tank ? ', tank ' + item.tank : '';
      const rateWord = item.lbPerGal != null ? ' ' + formatRateLb(item.lbPerGal) + ' a gallon of stock' : '';
      return String(item.product || 'amendment') + rateWord + tankWord;
    }).join('; ');
  }

  function suggestionHeadline(sug, d) {
    if (!sug || !Array.isArray(sug.recipe) || !sug.recipe.length) {
      return '';
    }
    return sug.recipe.map(item => {
      const tankIdx = item.tank === 2 || item.tank === 'b' ? 'b' : 'a';
      const tankGal = d.tanks?.[tankIdx]?.gallons || d.tanks?.a?.gallons;
      const lbText = item.lbFullTank != null ? '+' + formatLb(item.lbFullTank) : '';
      const tankLabel = item.tank ? ' in tank ' + item.tank : '';
      const galText = tankGal ? ', for its full ' + formatGal(tankGal) : '';
      return (lbText ? lbText + ' ' : '') + String(item.product || '') + tankLabel + galText;
    }).join(' · ');
  }

  function safeOldMix(b, d, t) {
    if (!D.mixOf(b, d, t.slot)) {
      return null;
    }
    const reports = b.reports || {};
    let clean = null;
    for (const [id, r] of Object.entries(reports)) {
      if (r && r.kind === 'refill' && r.tankId === t.id && !r.items) {
        if (!clean) {
          clean = Object.assign({}, reports);
        }
        delete clean[id];
      }
    }
    return D.oldMix(clean ? Object.assign({}, b, { reports: clean }) : b, d, t.slot);
  }

  function buildModel(d, b) {
    const pair = D.isPair(d);
    const tanks = D.tanksOf(d);
    const phTank = D.phTankOf(d);
    const hasStrength = tanks.every(t => !!D.mixOf(b, d, t.slot));
    const guide = hasStrength ? readFeedGuide(d, b) : null;
    const feeds = feedsSummary(b, d);
    const adviceEntries = readAdviceEntries(b, d);
    const strengthN = hasStrength ? D.strength(b, d).n : null;

    const tankStates = tanks.map((t, idx) => {
      const lv = D.level(b, t);
      const usual = D.usualDays(lv.lasted);
      const elapsed = lv.state === 'full' && lv.at ? Math.max(0, Math.floor((Date.now() - Date.parse(lv.at)) / DAY)) : null;
      let daysToFill = null;
      let pct = null;
      if (lv.state === 'empty') {
        daysToFill = 0;
        pct = 0;
      } else if (lv.state === 'full' && usual != null && elapsed != null) {
        daysToFill = Math.max(0, usual - elapsed);
        pct = elapsed >= usual ? 0 : Math.max(4, Math.min(100, Math.round((1 - elapsed / usual) * 100)));
      } else if (lv.state === 'full' && elapsed === 0) {
        pct = 100;
      }
      const shortLabel = pair ? (t.slot === 'a' ? 'Calcium nitrate' : (D.FORMULAS[d.formula]?.name || 'The rest')) : 'Tank';
      return {
        index: idx + 1,
        slot: t.slot,
        tank: t,
        shortLabel: shortLabel,
        state: lv.state,
        at: lv.at,
        lasted: lv.lasted,
        usual: usual,
        elapsed: elapsed,
        daysToFill: daysToFill,
        pct: pct,
        oldRatio: safeOldMix(b, d, t)
      };
    });

    const emptySlots = tankStates.filter(ts => ts.state === 'empty').map(ts => ts.slot);
    const knownDays = tankStates.map(ts => ts.daysToFill).filter(x => x != null);
    let daysToFill = emptySlots.length ? 0 : knownDays.length ? Math.min.apply(null, knownDays) : null;
    if (guide && guide.fillDay && !emptySlots.length) {
      const diff = Math.round((Date.parse(guide.fillDay + 'T12:00:00Z') - Date.parse(todayIso() + 'T12:00:00Z')) / DAY);
      if (Number.isFinite(diff)) {
        daysToFill = Math.max(0, diff);
      }
    }

    const feedRefills = W.groups(b, 'refill').filter(g => D.feedOf(g.chosen.tankId) === d.id);
    let lastFeedRefillMs = NaN;
    let lastFeedRefillAt = null;
    for (let i = 0; i < feedRefills.length; i++) {
      const stamp = feedRefills[i].chosen?.at;
      const ms = Date.parse(stamp);
      if (Number.isFinite(ms) && (!Number.isFinite(lastFeedRefillMs) || ms > lastFeedRefillMs)) {
        lastFeedRefillMs = ms;
        lastFeedRefillAt = stamp;
      }
    }

    let pendingSuggestion = null;
    let acceptedSuggestion = null;
    let acceptedAnswerAt = null;
    if (guide && guide.suggestion) {
      const sugText = suggestionSummaryText(guide.suggestion);
      let latestAnswer = null;
      let latestAnswerRank = -Infinity;
      for (let i = 0; i < adviceEntries.length; i++) {
        const ae = adviceEntries[i];
        if (ae.text !== sugText || (ae.fate !== 'approved' && ae.fate !== 'declined')) {
          continue;
        }
        const ms = Date.parse(ae.at);
        const rank = Number.isFinite(ms) ? ms : i;
        if (!latestAnswer || rank >= latestAnswerRank) {
          latestAnswer = ae;
          latestAnswerRank = rank;
        }
      }
      if (!latestAnswer) {
        pendingSuggestion = guide.suggestion;
      } else if (latestAnswer.fate === 'approved') {
        const approvedMs = Date.parse(latestAnswer.at);
        const refilledAfter = Number.isFinite(approvedMs) && Number.isFinite(lastFeedRefillMs) && lastFeedRefillMs > approvedMs;
        if (!refilledAfter) {
          acceptedSuggestion = guide.suggestion;
          acceptedAnswerAt = latestAnswer.at;
        }
      }
    }

    const shownSuggestion = pendingSuggestion || acceptedSuggestion;
    const due = emptySlots.length > 0 || (daysToFill != null && daysToFill <= 2) || !!shownSuggestion;
    const outOfStep = D.outOfStep(b, d);
    const oldRatio = tankStates.map(ts => ts.oldRatio).find(Boolean) || null;
    const readings = gatherReadings(b, d, feeds.gardenIds);
    const weeklyPounds = gatherWeeklyPounds(b, d, feeds.gardenIds);
    const recordRows = buildRecipeRecord(b, d, guide, adviceEntries);

    // Direction badge only when #856 feedGuide gives an element change or explicit direction
    let badgeSpec = null;
    if (guide && shownSuggestion && Array.isArray(shownSuggestion.change) && shownSuggestion.change.length) {
      const leadChange = shownSuggestion.change.slice().sort((x, y) => Math.abs(y.ppm) - Math.abs(x.ppm))[0];
      if (leadChange && leadChange.ppm !== 0) {
        badgeSpec = {
          glyph: leadChange.el,
          dir: leadChange.ppm > 0 ? 'up' : 'down',
          amount: Math.abs(leadChange.ppm) >= 20 ? 2 : 1,
          basis: shownSuggestion.basis === 'one' ? 'one' : 'agree',
          iconOnly: true,
          height: 36
        };
      }
    } else if (guide && Array.isArray(guide.elements) && guide.elements.length) {
      badgeSpec = {
        glyph: guide.elements[0].el || 'N',
        dir: 'hold',
        amount: 0,
        basis: 'agree',
        iconOnly: true,
        height: 36
      };
    }

    // Card status line
    let statusText = '';
    let statusTone = 'normal';
    if (!hasStrength) {
      statusText = 'Strength not set · set it in Equipment';
      statusTone = 'muted';
    } else if (outOfStep) {
      const gone = emptySlots[0] === 'a' ? 'Calcium' : 'The rest';
      statusText = gone + ' empty · refill both together';
      statusTone = 'urgent';
    } else if (emptySlots.length) {
      statusText = 'Empty · fill today';
      statusTone = 'urgent';
    } else if (pendingSuggestion) {
      const basisWord = pendingSuggestion.basis === 'one' ? 'one reading' : 'readings agree';
      if (daysToFill === 0) {
        statusText = 'Fill today · new recipe, ' + basisWord;
        statusTone = 'urgent';
      } else if (daysToFill != null && daysToFill <= 3) {
        statusText = 'Fill by ' + formatWeekday(daysToFill) + ' · new recipe, ' + basisWord;
        statusTone = 'urgent';
      } else {
        const falling = (guide.elements || []).find(el => el.heading === 'falling');
        const fillWhen = pendingSuggestion.atFill ? formatFullDate(pendingSuggestion.atFill) : 'next fill';
        statusText = (falling ? falling.el + ' falling · ' : '') + 'new recipe at the ' + fillWhen + ' fill';
        statusTone = 'normal';
      }
    } else if (acceptedSuggestion) {
      if (daysToFill === 0) {
        statusText = 'New recipe accepted · fill today';
        statusTone = 'normal';
      } else if (daysToFill != null && daysToFill <= 3) {
        statusText = 'New recipe accepted · fill by ' + formatWeekday(daysToFill);
        statusTone = 'normal';
      } else {
        const fillWhen = acceptedSuggestion.atFill ? formatFullDate(acceptedSuggestion.atFill) : 'next';
        statusText = 'New recipe accepted · at the ' + fillWhen + ' fill';
        statusTone = 'normal';
      }
    } else if (oldRatio) {
      statusText = oldRatio !== d.ratio ? 'Scale changed · turn to 1:' + num(d.ratio) + ' at refill' : 'Old mix in tank · use up before refill';
      statusTone = 'warn';
    } else if (daysToFill != null && daysToFill <= 2) {
      statusText = daysToFill === 0 ? 'Fill today' : 'Fill by ' + formatWeekday(daysToFill);
      statusTone = 'warn';
    } else if (tankStates.every(ts => ts.state === 'unknown')) {
      statusText = 'Not marked yet · press Mixed and filled after mixing';
      statusTone = 'muted';
    } else {
      statusText = 'Same recipe every fill';
      statusTone = 'muted';
    }

    return {
      d: d,
      pair: pair,
      tanks: tanks,
      phTank: phTank,
      hasStrength: hasStrength,
      guide: guide,
      pendingSuggestion: pendingSuggestion,
      acceptedSuggestion: acceptedSuggestion,
      acceptedAnswerAt: acceptedAnswerAt,
      lastFeedRefillAt: lastFeedRefillAt,
      adviceEntries: adviceEntries,
      tankStates: tankStates,
      emptySlots: emptySlots,
      daysToFill: daysToFill,
      due: due,
      outOfStep: outOfStep,
      oldRatio: oldRatio,
      feeds: feeds,
      recipe: recipeLine(b, d, pair),
      strengthN: strengthN,
      readings: readings,
      weeklyPounds: weeklyPounds,
      recordRows: recordRows,
      badgeSpec: badgeSpec,
      statusText: statusText,
      statusTone: statusTone
    };
  }

  function rankModel(m) {
    if (m.emptySlots.length) {
      return -10;
    }
    if ((m.pendingSuggestion || m.acceptedSuggestion) && m.daysToFill != null && m.daysToFill <= 3) {
      return -5 + m.daysToFill;
    }
    if (m.daysToFill != null) {
      return m.daysToFill;
    }
    if (m.hasStrength) {
      return 100;
    }
    return 200;
  }

  function orderedModels(all) {
    const keys = all.map(m => m.d.id).sort().join(',');
    if (!ui.order || ui.order.keys !== keys) {
      const sorted = all.slice().sort((x, y) => rankModel(x) - rankModel(y) || String(x.d.name).localeCompare(String(y.d.name)));
      ui.order = { keys: keys, ids: sorted.map(m => m.d.id) };
    }
    return ui.order.ids.map(id => all.find(m => m.d.id === id)).filter(Boolean);
  }

  function saveTankMark(nextFn, label, dosatronId) {
    const was = book();
    let after;
    try {
      after = nextFn(was);
    } catch (error) {
      UI.toast(error.message);
      return false;
    }
    const fresh = Object.values(after.reports || {}).filter(r => !was.reports?.[r.id]);
    const undo = { ...after, voids: { ...after.voids, ...Object.fromEntries(fresh.map(r => [r.id, true])) } };
    for (let i = 0; i < fresh.length; i++) {
      const r = fresh[i];
      if (!W.groups(was, r.kind).some(g => g.id === r.job)) {
        undo.cancelled = { ...undo.cancelled, [r.job]: true };
      }
    }
    ui.askEmpty = '';
    ui.askOldMix = '';
    ui.lastAction = { id: dosatronId, label: label };
    return App.saveWaterFeed(after, label, undo);
  }

  function slotOldRatio(model, slot) {
    if (slot === 'ph') {
      return model.phTank ? safeOldMix(book(), model.d, model.phTank) : null;
    }
    return model.oldRatio;
  }

  function slotLeftFrac(model, slot) {
    if (model.emptySlots.includes(slot) || slotOldRatio(model, slot)) {
      return 0;
    }
    return ui.leftByKey[model.d.id + '|' + slot] ?? 0;
  }

  function needsOldMixConfirm(model, slots) {
    if (slots.length === 1 && slots[0] === 'ph') {
      if (!model.phTank) {
        return false;
      }
      return D.level(book(), model.phTank).state !== 'empty' && !!safeOldMix(book(), model.d, model.phTank);
    }
    return model.tankStates.some(ts => slots.includes(ts.slot) && ts.state !== 'empty' && !!ts.oldRatio);
  }

  function recordRefill(model, slotsOverride, opts) {
    const slots = slotsOverride || model.tanks.map(t => t.slot);
    const refillingFeed = slots.some(slot => slot !== 'ph');
    const rawMs = Date.now();
    const approvedMs = refillingFeed && model.acceptedAnswerAt ? Date.parse(model.acceptedAnswerAt) : NaN;
    const at = Number.isFinite(approvedMs) && rawMs <= approvedMs
      ? new Date(approvedMs + 1).toISOString()
      : new Date(rawMs).toISOString();
    if (!(opts && opts.confirmedOldMix) && needsOldMixConfirm(model, slots)) {
      ui.askOldMix = slots.length === 1 && slots[0] === 'ph' ? model.d.id + '|ph' : model.d.id;
      ui.askEmpty = '';
      ui.lastAction = null;
      redraw();
      return false;
    }
    const leftMap = {};
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const tank = slot === 'ph' ? model.phTank : model.tanks.find(t => t.slot === slot);
      if (!tank) {
        continue;
      }
      const frac = slotLeftFrac(model, slot);
      leftMap[slot] = frac * tank.gallons;
    }
    const label = slots.length === 1 && slots[0] === 'ph'
      ? 'Refilled · ' + model.d.name + ' pH'
      : 'Refilled · ' + model.d.name;
    const ok = saveTankMark(
      b => D.refill(b, model.d.id, { at: at, entered: at, plan: App.state.plan, id: () => App.uid(), slots: slots, left: leftMap }),
      label,
      model.d.id
    );
    if (ok) {
      for (let i = 0; i < slots.length; i++) {
        delete ui.leftByKey[model.d.id + '|' + slots[i]];
      }
      if (refillingFeed) {
        const prefix = model.d.id + '|';
        for (const key of Object.keys(ui.weighedByKey)) {
          if (key.startsWith(prefix)) {
            delete ui.weighedByKey[key];
          }
        }
      }
      redraw();
    }
    return ok;
  }

  function recordEmpty(model, slots) {
    const at = nowIso();
    const label = slots.length === 1 && slots[0] === 'ph'
      ? 'Empty · ' + model.d.name + ' pH'
      : 'Empty · ' + model.d.name;
    const ok = saveTankMark(
      b => slots.filter(slot => !model.emptySlots.includes(slot)).reduce(
        (next, slot) => D.empty(next, model.d.id, slot, { at: at, entered: at, plan: App.state.plan, id: App.uid() }),
        b
      ),
      label,
      model.d.id
    );
    if (ok) {
      redraw();
    }
    return ok;
  }

  /** Record Accept at the fill or Keep the recipe in advicelog (hand job only; nothing is ever sent). */
  function recordSuggestionAnswer(model, fate) {
    const sug = model.pendingSuggestion;
    if (!sug || !A) {
      return false;
    }
    const rawMs = Date.now();
    const lastRefillMs = model.lastFeedRefillAt ? Date.parse(model.lastFeedRefillAt) : NaN;
    const at = Number.isFinite(lastRefillMs) && rawMs <= lastRefillMs
      ? new Date(lastRefillMs + 1).toISOString()
      : new Date(rawMs).toISOString();
    const day = todayIso();
    const gid = D.gardenOf(book(), App.state.plan, model.d.id) || model.feeds.gardenIds[0] || ('dosatron:' + model.d.id);
    const toText = suggestionSummaryText(sug);
    const label = (fate === 'approved' ? 'Accepted fill recipe · ' : 'Kept recipe · ') + model.d.name;
    try {
      let next = A.propose(book(), gid, day, {
        module: 'feed',
        what: 'recipe',
        unitId: model.d.id,
        from: model.recipe,
        to: toText,
        at: at
      });
      next = A.answerChange(next, gid, day, {
        module: 'feed',
        what: 'recipe',
        unitId: model.d.id,
        fate: fate,
        to: toText,
        at: at
      });
      ui.lastAction = { id: model.d.id, label: label };
      const ok = App.saveWaterFeed(next, label);
      if (ok) {
        redraw();
      }
      return ok;
    } catch (error) {
      UI.toast(error.message);
      return false;
    }
  }

  function openSetup(id) {
    if (root.LRFWaterView && typeof root.LRFWaterView.openDosatrons === 'function') {
      root.LRFWaterView.openDosatrons('setup', id);
    }
  }

  /* ── Next fill summary banner (desktop) ── */
  function renderNextFillBanner(models) {
    const withSchedule = models.filter(m => m.daysToFill != null);
    const urgent = withSchedule.slice().sort((x, y) => x.daysToFill - y.daysToFill)[0] || null;
    if (!urgent) {
      return h('section.fd-banner.fd-banner--calm', { dataset: { hook: 'feed-banner' } },
        h('span.fd-banner-tag', 'Next fill'),
        h('strong.fd-banner-day', 'Not tracked yet'),
        h('p.fd-banner-copy', 'Press Mixed and filled when you mix a tank. Once a tank has been marked empty, this banner tracks your next fill.'));
    }

    const dayWord = formatWeekday(urgent.daysToFill);
    const tankDesc = urgent.tankStates.map(ts => {
      const name = ts.shortLabel.toLowerCase();
      if (ts.pct != null) {
        return name + ' at ' + ts.pct + '%';
      }
      if (ts.state === 'empty') {
        return name + ' at 0%';
      }
      return name + ' not tracked yet';
    }).join(', ');
    const pairHint = urgent.pair ? ' Refill both together.' : '';
    const sugHint = urgent.pendingSuggestion
      ? (' A new recipe for this fill (' + (urgent.pendingSuggestion.basis === 'one' ? 'one reading' : 'readings agree') + ').')
      : urgent.acceptedSuggestion
        ? ' New recipe accepted for this fill.'
        : '';

    return h('section.fd-banner' + (urgent.daysToFill <= 2 ? '.fd-banner--due' : ''), { dataset: { hook: 'feed-banner' } },
      h('span.fd-banner-tag', 'Next fill'),
      h('strong.fd-banner-day', dayWord),
      h('p.fd-banner-copy', urgent.d.name + ': ' + tankDesc + '.' + pairHint + sugHint));
  }

  /* ── Card timing display ── */
  function cardTiming(model) {
    if (model.daysToFill === 0) {
      return { big: 'Today', sub: 'is the fill day' };
    }
    if (model.daysToFill != null) {
      const unit = model.daysToFill === 1 ? 'day' : 'days';
      return { big: num(model.daysToFill) + ' ' + unit, sub: 'to the next fill' };
    }
    const fullOne = model.tankStates.find(ts => ts.state === 'full');
    if (fullOne) {
      if (fullOne.elapsed === 0) {
        return { big: 'Full', sub: 'filled ' + formatClockTime(fullOne.at) };
      }
      return { big: 'Day ' + num(fullOne.elapsed), sub: 'since last fill' };
    }
    return { big: '—', sub: 'not marked yet' };
  }

  /* ── Desktop Dosatron card ── */
  function renderDesktopCard(model, selected) {
    const timing = cardTiming(model);
    const cls = 'fd-card wc-card' + (selected ? ' wc-card--selected' : '');
    const badge = model.badgeSpec && WC ? WC.directionBadge(model.badgeSpec) : null;
    const btn = h('button', {
      type: 'button',
      className: cls,
      'aria-pressed': String(selected),
      dataset: { hook: 'feed-card', dosatron: model.d.id },
      onclick: () => {
        ui.selectedId = model.d.id;
        ui.whyEl = '';
        ui.askEmpty = '';
        ui.askOldMix = '';
        redraw();
      }
    },
      drawD14Rig(model, 46, true),
      h('span.fd-card-body',
        h('span.fd-card-name', model.d.name),
        h('span.fd-card-recipe', model.recipe),
        h('span.fd-card-mid',
          h('span.fd-card-timing',
            h('strong.fd-card-lead', timing.big),
            h('span.fd-card-sub', timing.sub)),
          badge ? h('span.fd-card-badge', badge) : null),
        h('span.fd-card-status.fd-card-status--' + model.statusTone, model.statusText)));
    return btn;
  }

  /* ── Header timing sentence inside expanded panel ── */
  function headerTimingCopy(model) {
    if (model.daysToFill === 0) {
      if (model.outOfStep) {
        const gone = model.emptySlots[0] === 'a' ? 'a' : 'b';
        const nShare = D.nitrogenWithout(book(), model.d, gone);
        if (gone === 'b') {
          return { big: 'Today', sub: 'is the fill day: no potassium, phosphorus or magnesium until you refill both.' };
        }
        return {
          big: 'Today',
          sub: 'is the fill day: no calcium' + (nShare != null ? ', and only ' + Math.round(nShare * 100) + '% of the nitrogen,' : '') + ' until you refill both.'
        };
      }
      return {
        big: 'Today',
        sub: model.pair ? 'is the fill day: refill both tanks together.' : 'is the fill day.'
      };
    }
    if (model.daysToFill != null) {
      const unit = model.daysToFill === 1 ? 'day' : 'days';
      const detail = model.tankStates.map(ts => {
        if (ts.daysToFill === 0) {
          return 'the ' + ts.shortLabel.toLowerCase() + ' tank is empty';
        }
        if (ts.daysToFill != null) {
          return 'the ' + ts.shortLabel.toLowerCase() + ' tank runs out ' + formatWeekday(ts.daysToFill) +
            (ts.usual ? ' (usual fill ' + num(ts.usual) + ' days)' : '');
        }
        return 'the ' + ts.shortLabel.toLowerCase() + ' tank is not tracked yet';
      }).join(', ');
      return { big: num(model.daysToFill) + ' ' + unit, sub: 'to the next fill: ' + detail + '.' };
    }
    const fullOne = model.tankStates.find(ts => ts.state === 'full');
    if (fullOne) {
      return {
        big: fullOne.elapsed === 0 ? 'Full' : 'Day ' + num(fullOne.elapsed),
        sub: fullOne.elapsed === 0
          ? 'filled at ' + formatClockTime(fullOne.at) + '. Once a fill runs out, this tracks days to the next fill.'
          : 'since the last fill. Once a fill runs out, this tracks days to the next fill.'
      };
    }
    return { big: '—', sub: 'not marked yet. Press Mixed and filled when you mix this Dosatron.' };
  }

  /* ── Build elements list for ppmChart and the readings bar ── */
  function resolveElements(model) {
    const shownSuggestion = model.pendingSuggestion || model.acceptedSuggestion;
    if (model.guide && Array.isArray(model.guide.elements) && model.guide.elements.length) {
      const changeMap = new Map();
      if (shownSuggestion && Array.isArray(shownSuggestion.change)) {
        for (let i = 0; i < shownSuggestion.change.length; i++) {
          const ch = shownSuggestion.change[i];
          changeMap.set(ch.el, Number(ch.ppm) || 0);
        }
      }
      return {
        fromGuide: true,
        chartElements: model.guide.elements.map(item => {
          const delta = changeMap.get(item.el) || 0;
          return {
            symbol: item.el,
            before: item.ppm,
            after: item.ppm + delta,
            aim: Array.isArray(item.aim) ? item.aim : null,
            trend: item.heading || 'no test'
          };
        }),
        items: model.guide.elements.map(item => ({
          symbol: item.el,
          name: (CORE_ELEMENTS.find(c => c.symbol === item.el) || EXTRA_ELEMENTS[item.el] || { name: item.el }).name,
          ppm: item.ppm,
          aim: Array.isArray(item.aim) ? item.aim : null,
          heading: item.heading || 'no test',
          basis: Array.isArray(item.basis) ? item.basis : [],
          delta: changeMap.get(item.el) || 0
        }))
      };
    }

    // Before #856 merges: only elemental N is already computed by dosatrons.js (strength.n).
    // P, K, Ca, Mg wait on #856 — shown as empty readings ("— · No test"), never guessed or faked as 0 ppm.
    const chartElements = model.strengthN != null && Number.isFinite(model.strengthN)
      ? [{ symbol: 'N', before: model.strengthN, after: model.strengthN, trend: 'no test' }]
      : [];
    const items = CORE_ELEMENTS.map(el => ({
      symbol: el.symbol,
      name: el.name,
      ppm: el.symbol === 'N' && model.strengthN != null ? model.strengthN : null,
      aim: null,
      heading: 'no test',
      basis: [],
      delta: 0
    }));
    return {
      fromGuide: false,
      chartElements: chartElements,
      items: items
    };
  }

  function elementReadingLines(model, item) {
    const lines = [];
    if (item.basis && item.basis.length) {
      for (let i = 0; i < item.basis.length; i++) {
        const b = item.basis[i];
        lines.push((b.date ? formatFullDate(b.date) + ' · ' : '') + (b.text || b.kind || 'Reading'));
      }
    }
    const meta = CORE_ELEMENTS.find(c => c.symbol === item.symbol) || EXTRA_ELEMENTS[item.symbol];
    if (meta && model.readings.labs.length) {
      for (let i = 0; i < model.readings.labs.length; i++) {
        const test = model.readings.labs[i];
        const rows = Array.isArray(test.readings) ? test.readings : [];
        for (let j = 0; j < rows.length; j++) {
          const r = rows[j];
          const label = String(r.analyte || r.name || '');
          if (meta.match.test(label)) {
            const valText = r.value != null ? num(r.value, 2) + (r.unit ? ' ' + r.unit : '') : 'recorded';
            const kindLabel = (LT && LT.KINDS && LT.KINDS[test.kind]) || test.kind || 'Lab test';
            lines.push(formatFullDate(test.date) + ' · ' + kindLabel + ': ' + label + ' ' + valText);
          }
        }
      }
    }
    if (model.readings.feedEc != null) {
      lines.push('Feed on the meter: ' + num(model.readings.feedEc, 2) + ' mS/cm');
    }
    if (model.readings.checks.length) {
      const latest = model.readings.checks[0];
      lines.push(formatFullDate(latest.date) + ' · ' + (latest.method || 'EC check') + ': ' + num(latest.ec, 2) + ' mS/cm');
    }
    for (let i = 0; i < model.readings.probes.length; i++) {
      const pr = model.readings.probes[i];
      if (pr.ec) {
        lines.push(formatFullDate(pr.ec.at) + ' · Soil EC: ' + num(pr.ec.value, 2) + ' ' + (pr.ec.unit || 'mS/cm'));
      }
    }
    return lines;
  }

  function trendWord(heading) {
    const key = String(heading || 'no test').toLowerCase();
    if (key === 'disagree' || key === 'readings disagree') {
      return 'Readings disagree';
    }
    if (key === 'rising' || key === 'steady' || key === 'falling') {
      return key.charAt(0).toUpperCase() + key.slice(1);
    }
    return 'No test';
  }

  function mixedThisWeekLine(wp) {
    return 'Mixed into tanks this week: ' + formatLb(wp.mixedN) + ' nitrogen across ' + num(wp.mixCount) + (wp.mixCount === 1 ? ' tank mix.' : ' tank mixes.');
  }

  /* ── Autopilot / ppm chart card ── */
  function renderPpmCard(model, phone) {
    const resolved = resolveElements(model);
    const pending = model.pendingSuggestion;
    const accepted = model.acceptedSuggestion;
    const sug = pending || accepted;
    const basisPillText = sug
      ? (sug.basis === 'one' ? 'Based on one reading' : 'Readings agree')
      : resolved.fromGuide
        ? 'No change at this fill'
        : 'No test yet';

    const headTitle = sug ? 'Autopilot' : 'At the dripper';
    const fillWhen = sug ? (sug.atFill ? formatFullDate(sug.atFill) : formatWeekday(model.daysToFill || 0)) : '';
    const headSub = pending
      ? ('· at the fill, ' + fillWhen)
      : accepted
        ? ('· accepted for the fill, ' + fillWhen)
        : '· current recipe';

    const chartWidth = phone ? 316 : 470;
    const chartEl = resolved.chartElements.length && WC && typeof WC.ppmChart === 'function'
      ? WC.ppmChart({
          width: chartWidth,
          elements: resolved.chartElements,
          basis: sug ? sug.basis : 'agree',
          showNowRow: true,
          title: sug ? 'ppm at the dripper, after the fill' : 'ppm at the dripper, current recipe',
          aimLegend: 'the crop’s aim'
        })
      : h('p.fd-empty-reading', 'No ppm reading yet.');

    // press-for-why buttons right under the chart (compact symbols when chart shows all elements; full empty-reading chips before #856)
    const chips = h('div.fd-el-chips', { role: 'group', 'aria-label': 'Readings by element' },
      resolved.fromGuide ? h('span.fd-why-label', 'Readings · press for why') : null,
      resolved.items.map(item => {
        const open = ui.whyEl === item.symbol;
        const ppmText = item.ppm != null ? Math.round(item.ppm) + ' ppm' : '—';
        const stateText = trendWord(item.heading);
        if (resolved.fromGuide) {
          return h('button.fd-el-chip.fd-el-chip--compact', {
            type: 'button',
            'aria-pressed': String(open),
            'aria-label': item.name + ' readings, ' + stateText,
            dataset: { hook: 'feed-el-why', element: item.symbol },
            onclick: () => {
              ui.whyEl = open ? '' : item.symbol;
              redraw();
            }
          }, h('strong.fd-el-sym', item.symbol));
        }
        return h('button.fd-el-chip', {
          type: 'button',
          'aria-pressed': String(open),
          dataset: { hook: 'feed-el-why', element: item.symbol },
          onclick: () => {
            ui.whyEl = open ? '' : item.symbol;
            redraw();
          }
        },
          h('strong.fd-el-sym', item.symbol),
          h('span.fd-el-ppm', ppmText),
          h('span.fd-el-state' + (item.heading === 'disagree' ? '.fd-el-state--warn' : ''), stateText));
      }));

    let whyBox = null;
    if (ui.whyEl) {
      const picked = resolved.items.find(x => x.symbol === ui.whyEl);
      if (picked) {
        const lines = elementReadingLines(model, picked);
        whyBox = h('div.fd-why-box', { dataset: { hook: 'feed-why-panel' } },
          h('div.fd-why-head',
            h('strong', picked.name + ' (' + picked.symbol + ')'),
            h('span.fd-why-ppm', picked.ppm != null ? Math.round(picked.ppm) + ' ppm now' : 'ppm not yet computed')),
          lines.length
            ? h('ul.fd-why-list', lines.map(line => h('li', line)))
            : h('p.fd-note', 'No test recorded for this Dosatron’s gardens yet.'));
      }
    }

    // Pounds of each element this week, by crop (toggle)
    const poundsBtn = h('button.fd-link-btn', {
      type: 'button',
      'aria-expanded': String(ui.showPounds),
      dataset: { hook: 'feed-pounds-toggle' },
      onclick: () => {
        ui.showPounds = !ui.showPounds;
        redraw();
      }
    }, ui.showPounds ? 'Hide pounds this week' : 'Pounds of each element this week, by crop');

    let poundsPanel = null;
    if (ui.showPounds) {
      const wp = model.weeklyPounds;
      poundsPanel = h('div.fd-pounds-box', { dataset: { hook: 'feed-pounds-panel' } },
        wp.rows.length
          ? h('ul.fd-pounds-list', wp.rows.map(r =>
              h('li',
                h('strong', r.garden),
                h('span', 'Nitrogen ' + formatLb(r.n) + (r.gallons > 0 ? ' · ' + num(Math.round(r.gallons)) + ' gal' : '') + ' · ' + num(r.runs) + (r.runs === 1 ? ' run' : ' runs')))))
          : wp.mixCount > 0 && wp.mixedN != null
            ? h('p.fd-note', mixedThisWeekLine(wp))
            : h('p.fd-note', 'No waterings or tank mixes recorded this week.'));
    }

    // Suggestion controls (pending Accept/Keep or accepted state with Undo while undoable)
    let actionBlock = null;
    if (pending) {
      const acceptBtn = WC.actionKey({
        kind: 'primary',
        label: 'Accept at the fill',
        fullWidth: true,
        disabled: readOnly(),
        onClick: () => recordSuggestionAnswer(model, 'approved')
      });
      acceptBtn.dataset.hook = 'feed-accept';
      const denyBtn = h('button.fd-quiet-key', {
        type: 'button',
        disabled: readOnly(),
        dataset: { hook: 'feed-deny' },
        onclick: () => recordSuggestionAnswer(model, 'declined')
      }, 'Keep the recipe');
      actionBlock = h('div.fd-sug-actions',
        h('p.fd-sug-summary', suggestionHeadline(pending, model.d)),
        acceptBtn,
        denyBtn);
    } else if (accepted) {
      const acceptLabel = 'Accepted fill recipe · ' + model.d.name;
      const canUndoAccept = !readOnly() && undoes(acceptLabel);
      let acceptedControl;
      if (canUndoAccept) {
        acceptedControl = WC.actionKey({
          kind: 'approved',
          label: 'Accepted · Undo',
          fullWidth: true,
          disabled: readOnly(),
          onClick: () => {
            ui.lastAction = null;
            App.undo();
          }
        });
        acceptedControl.dataset.hook = 'feed-accepted-undo';
      } else {
        acceptedControl = h('p.fd-answered', 'Accepted for this fill. The weights below are the new recipe.');
      }
      actionBlock = h('div.fd-sug-actions', { dataset: { hook: 'feed-accepted' } },
        h('p.fd-sug-summary', suggestionHeadline(accepted, model.d)),
        acceptedControl,
        canUndoAccept ? h('p.fd-answered', { role: 'status', 'aria-live': 'polite' }, 'Accepted. The weights below are the new recipe.') : null);
    }

    const card = h('div.fd-ppm-card', { dataset: { hook: 'feed-ppm-card' } },
      h('div.fd-ppm-head',
        h('strong.fd-ppm-title', headTitle),
        h('span.fd-ppm-sub', headSub)),
      h('span.fd-basis-pill' + (sug && sug.basis === 'agree' ? '.fd-basis-pill--agree' : ''), basisPillText),
      h('div.fd-ppm-wrap', chartEl),
      !resolved.fromGuide
        ? h('p.fd-note', 'Nitrogen ppm is worked out from this recipe. P, K, Ca and Mg ppm, crop aims, headings and fill suggestions show here once tests and feed tracking are active.')
        : null,
      chips,
      whyBox,
      actionBlock,
      !phone ? h('div.fd-pounds-wrap', poundsBtn, poundsPanel) : null);

    return h('div.fd-fill-top',
      card,
      sug && sug.backsIt ? h('p.fd-note.fd-backs', sug.backsIt) : null);
  }

  /* ── What goes in the tanks table (desktop) & Weigh checklist (phone) ── */
  function tankWeightRows(model) {
    const b = book();
    const out = [];
    for (let i = 0; i < model.tankStates.length; i++) {
      const ts = model.tankStates[i];
      const key = model.d.id + '|' + ts.slot;
      const frac = slotLeftFrac(model, ts.slot);
      const leftGal = frac * ts.tank.gallons;
      const waterToAdd = ts.tank.gallons - leftGal;
      const items = D.weigh(b, model.d, ts.slot, leftGal);
      const tankName = model.pair ? 'Tank ' + ts.index : 'Tank';
      if (items) {
        const vals = Object.values(items);
        for (let j = 0; j < vals.length; j++) {
          out.push({
            key: key + '|' + j,
            slot: ts.slot,
            tankLabel: tankName,
            product: vals[j].name,
            waterText: formatGal(waterToAdd),
            fullTank: false,
            weightText: formatLb(vals[j].lb),
            suggested: false
          });
        }
      }
    }
    const shownSuggestion = model.pendingSuggestion || model.acceptedSuggestion;
    if (shownSuggestion && Array.isArray(shownSuggestion.recipe)) {
      const accepted = !!model.acceptedSuggestion;
      for (let i = 0; i < shownSuggestion.recipe.length; i++) {
        const rec = shownSuggestion.recipe[i];
        out.push({
          key: model.d.id + '|sug|' + i,
          slot: rec.tank === 2 || rec.tank === 'b' ? 'b' : 'a',
          tankLabel: rec.tank ? 'Tank ' + rec.tank : 'Tank',
          product: '+ ' + String(rec.product || '') + (accepted ? ', accepted for this fill' : ', if you accept'),
          waterText: 'full tank',
          fullTank: true,
          weightText: rec.lbFullTank != null ? formatLb(rec.lbFullTank) : '—',
          suggested: true
        });
      }
    }
    return out;
  }

  function renderLeftSelector(model) {
    const choices = model.oldRatio ? [[0, 'None']] : LEFT_CHOICES;
    const shown = model.tankStates.filter(ts => ts.state !== 'empty');
    if (!shown.length) {
      return null;
    }
    return h('div.fd-left-wrap',
      shown.map(ts => {
        const key = model.d.id + '|' + ts.slot;
        const cur = slotLeftFrac(model, ts.slot);
        const title = model.pair ? 'Left in Tank ' + ts.index + ' (' + ts.shortLabel + ')' : 'Left in the tank';
        return h('div.fd-left-row',
          h('span.fd-left-label', title),
          h('div.seg.fd-left-seg', { role: 'group', 'aria-label': title },
            choices.map(([frac, text]) => h('button', {
              type: 'button',
              'aria-pressed': String(cur === frac),
              disabled: readOnly(),
              dataset: { hook: 'feed-left', slot: ts.slot },
              onclick: () => {
                ui.leftByKey[key] = frac;
                redraw();
              }
            }, text))));
      }));
  }

  function renderOldMixNotices(model) {
    const notices = [];
    if (model.oldRatio && model.oldRatio !== model.d.ratio) {
      notices.push('Turn ' + (model.pair ? 'both scales' : 'the scale') + ' to 1:' + num(model.d.ratio) + ' as you refill. What is in there now was mixed for 1:' + num(model.oldRatio) + '. Use it up or tip it out first.');
    } else if (model.oldRatio) {
      notices.push('What is in there now is the old mix. Use it up or tip it out first.');
    }
    if (D.tooThick(book(), model.d)) {
      notices.push('Tank 2 has more than will dissolve. Use a stronger setting, like 1:200.');
    }
    return notices.map(text => h('p.fd-warn', text));
  }

  function renderOldMixAsk(model, slotsOverride) {
    const confirmBtn = WC.actionKey({
      kind: 'primary',
      label: 'None',
      disabled: readOnly(),
      onClick: () => recordRefill(model, slotsOverride, { confirmedOldMix: true })
    });
    confirmBtn.dataset.hook = 'feed-old-confirm';
    confirmBtn.setAttribute('aria-label', 'Nothing was left, record the new fill');
    const cancelBtn = WC.actionKey({
      kind: 'secondary',
      label: 'Cancel',
      disabled: readOnly(),
      onClick: () => {
        ui.askOldMix = '';
        redraw();
      }
    });
    cancelBtn.dataset.hook = 'feed-old-cancel';
    return h('div.fd-empty-ask', { role: 'group', 'aria-label': 'Confirm old mix is gone', dataset: { hook: 'feed-old-ask' } },
      h('span.fd-empty-prompt', 'It holds the old mix. Use it up or tip it out first. Confirm nothing is left:'),
      h('div.fd-empty-btns', confirmBtn, cancelBtn));
  }

  function renderFillActions(model, phone) {
    const acceptInCard = !!model.acceptedSuggestion && !readOnly() && undoes('Accepted fill recipe · ' + model.d.name);
    const acted = !acceptInCard && ui.lastAction && ui.lastAction.id === model.d.id && undoes(ui.lastAction.label);
    const allEmpty = model.emptySlots.length === model.tanks.length;
    const askingOldMix = ui.askOldMix === model.d.id;
    const fillBtn = WC.actionKey({
      kind: 'primary',
      label: 'Mixed and filled',
      fullWidth: phone,
      disabled: readOnly() || !model.hasStrength || askingOldMix,
      onClick: () => recordRefill(model)
    });
    fillBtn.dataset.hook = 'feed-filled';

    const emptyBtn = allEmpty ? null : WC.actionKey({
      kind: 'secondary',
      label: 'Mark empty',
      disabled: readOnly(),
      onClick: () => {
        if (model.pair) {
          ui.askOldMix = '';
          ui.askEmpty = ui.askEmpty === model.d.id ? '' : model.d.id;
          redraw();
        } else {
          recordEmpty(model, ['a']);
        }
      }
    });
    if (emptyBtn) {
      emptyBtn.dataset.hook = 'feed-empty';
    }

    const undoBtn = acted ? WC.actionKey({
      kind: 'secondary',
      label: 'Undo',
      onClick: () => {
        ui.lastAction = null;
        App.undo();
      }
    }) : null;
    if (undoBtn) {
      undoBtn.dataset.hook = 'feed-undo';
    }

    let emptyChoices = null;
    if (ui.askEmpty === model.d.id && model.pair) {
      const opts = [
        ['Calcium nitrate', ['a']],
        [D.FORMULAS[model.d.formula]?.name || 'The rest', ['b']],
        ['Both', ['a', 'b']]
      ];
      emptyChoices = h('div.fd-empty-ask', { role: 'group', 'aria-label': 'Which tank is empty?' },
        h('span.fd-empty-prompt', 'Which tank is empty?'),
        h('div.fd-empty-btns', opts.map(([text, slots]) => {
          const b = WC.actionKey({
            kind: 'secondary',
            label: text,
            disabled: readOnly(),
            onClick: () => recordEmpty(model, slots)
          });
          b.dataset.hook = 'feed-empty-which';
          return b;
        })));
    }

    const oldMixChoices = askingOldMix ? renderOldMixAsk(model, null) : null;

    return h('div.fd-actions-wrap',
      h('div.fd-actions-row', fillBtn, emptyBtn, undoBtn),
      acted ? h('p.fd-answered', { role: 'status', 'aria-live': 'polite' }, ui.lastAction.label + '.') : null,
      emptyChoices,
      oldMixChoices);
  }

  function renderPhTankRow(model) {
    if (!model.phTank) {
      return null;
    }
    const b = book();
    const acid = D.acid(b, model.d);
    const phLevel = D.level(b, model.phTank);
    const askingPhOld = ui.askOldMix === model.d.id + '|ph';
    const doseText = acid && acid.flOz != null
      ? num(Math.round(acid.flOz)) + ' fl oz'
      : acid?.why === 'water'
        ? 'Water not set'
        : acid?.why === 'untested'
          ? 'Alkalinity not tested'
          : acid?.why === 'low'
            ? 'No acid needed'
            : 'Ask water lab';
    const phBtn = WC.actionKey({
      kind: 'secondary',
      label: 'pH tank refilled',
      disabled: readOnly() || askingPhOld,
      onClick: () => recordRefill(model, ['ph'])
    });
    phBtn.dataset.hook = 'feed-ph-filled';
    return h('div.fd-actions-wrap',
      h('div.fd-ph-row',
        h('div.fd-ph-copy',
          h('strong', 'pH tank · 1:' + num(model.d.ph.ratio)),
          h('span', (model.d.ph.way === 'down' ? '35% sulfuric acid' : 'pH up') + ' · ' + formatGal(model.phTank.gallons) + ' · ' + doseText + (phLevel.state === 'empty' ? ' · Empty' : ''))),
        phBtn),
      askingPhOld ? renderOldMixAsk(model, ['ph']) : null);
  }

  function renderTanksSection(model, phone) {
    const rows = tankWeightRows(model);
    const tankSummary = model.tankStates.map(ts => ts.pct != null ? ts.pct + '%' : ts.state === 'empty' ? '0%' : '—').join(' · ');
    const tankPrefix = model.pair ? 'tanks now ' : 'tank now ';

    if (phone) {
      const weighSubtitle = model.pendingSuggestion
        ? 'answer the suggestion first'
        : model.acceptedSuggestion
          ? 'the new recipe'
          : tankPrefix + tankSummary;
      return h('section.fd-weigh-card.wc-card', { dataset: { hook: 'feed-tanks' } },
        h('div.fd-tanks-head',
          h('h3.fd-sec-title', 'Weigh'),
          h('span.fd-tanks-now', weighSubtitle)),
        ...renderOldMixNotices(model),
        renderLeftSelector(model),
        h('div.fd-weigh-list', rows.map(row => {
          const checked = !!ui.weighedByKey[row.key];
          const caption = row.fullTank ? row.tankLabel + ', ' + row.waterText : row.tankLabel + ', ' + row.waterText + ' to full';
          return h('label.fd-weigh-item' + (row.suggested ? '.fd-weigh-item--sug' : ''),
            h('input.fd-weigh-check', {
              type: 'checkbox',
              checked: checked,
              onchange: e => {
                ui.weighedByKey[row.key] = e.target.checked;
              }
            }),
            h('span.fd-weigh-text',
              h('strong', row.product),
              h('small', caption)),
            h('strong.fd-weigh-lb', row.weightText));
        })),
        renderPhTankRow(model),
        renderFillActions(model, true));
    }

    return h('section.fd-tanks-sec', { dataset: { hook: 'feed-tanks' } },
      h('div.fd-tanks-head',
        h('h4.fd-tanks-title', 'What goes in the tanks'),
        h('span.fd-tanks-now', tankPrefix + tankSummary)),
      ...renderOldMixNotices(model),
      renderLeftSelector(model),
      h('div.fd-table-wrap', { tabIndex: 0, role: 'region', 'aria-label': 'What goes in the tanks' },
        h('table.fd-table',
          h('caption.fd-sr', 'What goes in the tanks for ' + model.d.name),
          h('thead',
            h('tr',
              h('th', { scope: 'col' }, 'Tank'),
              h('th', { scope: 'col' }, 'Product'),
              h('th.fd-num', { scope: 'col' }, 'Water to add'),
              h('th.fd-num', { scope: 'col' }, 'Weight'))),
          h('tbody', rows.map(row =>
            h('tr' + (row.suggested ? '.fd-row--sug' : ''),
              h('th', { scope: 'row' }, row.tankLabel),
              h('td', row.product),
              h('td.fd-num', row.waterText),
              h('td.fd-num.fd-bold', row.weightText)))))),
      h('p.fd-note', model.pair ? 'Fill both on the same day so they run down together.' : 'Weights are for the water you add.'),
      renderPhTankRow(model),
      renderFillActions(model, false));
  }

  /* ── Recipe record (desktop table / phone cards) ── */
  function renderRecipeRecord(model, phone) {
    const rows = model.recordRows;
    const hasDenied = rows.some(r => r.outcome === 'Denied');

    if (phone) {
      return h('section.fd-record-card.wc-card', { dataset: { hook: 'feed-record' } },
        h('h3.fd-sec-title', 'The record'),
        rows.length
          ? h('ul.fd-rec-list', rows.map(r =>
              h('li.fd-rec-item',
                h('div.fd-rec-top',
                  h('strong.fd-rec-date', r.dateLabel),
                  h('span.fd-chip.fd-chip--' + r.tone, r.outcome)),
                h('p.fd-rec-text', r.text),
                r.sub ? h('p.fd-rec-sub', r.sub) : null,
                r.backedBy ? h('p.fd-rec-sub', 'Backed by: ' + r.backedBy) : null)))
          : h('p.fd-note', 'No fills recorded yet. Press Mixed and filled after you mix this tank.'),
        hasDenied
          ? h('p.fd-note', 'New evidence: a leaf, sap or soil test taken after the denial, or the drain EC or the walk changing since. The same reading again is not new.')
          : null);
    }

    return h('section.fd-record-sec', { dataset: { hook: 'feed-record' } },
      h('h3.fd-col-label', '2 · Recipe record'),
      rows.length
        ? h('div.fd-table-wrap', { tabIndex: 0, role: 'region', 'aria-label': 'Recipe record' },
            h('table.fd-table.fd-rec-table',
              h('caption.fd-sr', 'Recipe record for ' + model.d.name),
              h('thead',
                h('tr',
                  h('th', { scope: 'col' }, 'Date'),
                  h('th', { scope: 'col' }, 'Recipe, or what was suggested'),
                  h('th.fd-num', { scope: 'col' }, 'Outcome'))),
              h('tbody', rows.map(r =>
                h('tr',
                  h('th.fd-rec-date-cell', { scope: 'row' }, r.dateLabel),
                  h('td',
                    h('div.fd-rec-main', r.text),
                    r.sub ? h('div.fd-rec-sub', r.sub) : null,
                    r.backedBy ? h('div.fd-rec-sub', 'Backed by: ' + r.backedBy) : null),
                  h('td.fd-num', h('span.fd-chip.fd-chip--' + r.tone, r.outcome)))))))
        : h('p.fd-note', 'No fills recorded for this Dosatron yet. Press Mixed and filled when you mix it.'),
      hasDenied
        ? h('p.fd-note.fd-denial-note', 'New evidence: a leaf, sap or soil test taken after the denial, or the drain EC or the walk changing since. The same reading again is not new.')
        : null);
  }

  /* ── Strength-not-set panel (matches Feed_front_fields.png) ── */
  function renderStrengthUnset(model, phone) {
    const tankLine = model.tanks.map(t => formatGal(t.gallons) + ' tank').join(' · ');
    const prod = book().products?.[model.d.productId];
    const desc = (prod ? prod.name + ', ' : '') + tankLine;
    return h('div.fd-unset-grid', { dataset: { hook: 'feed-unset' } },
      h('section.fd-unset-left',
        h('h3.fd-col-label', '1 · The fill'),
        h('div.fd-unset-row',
          h('span', desc),
          h('strong', 'Weights once the strength is set')),
        h('p.fd-note', 'Weights come from the strength.')),
      h('section.fd-unset-box',
        h('h4', 'Strength not set'),
        h('p.fd-note', 'Until it’s set there are no weights, no ppm and no arrows, and no suggestions.'),
        phone
          ? h('p.fd-note', 'Set the strength on a computer, in Water → Set-up.')
          : h('button.fd-link-btn', {
              type: 'button',
              dataset: { hook: 'feed-open-setup' },
              onclick: () => openSetup(model.d.id)
            }, 'Set the strength in Equipment ›')));
  }

  /* ── Desktop expanded Dosatron detail panel ── */
  function renderDesktopDetail(model) {
    const timing = headerTimingCopy(model);
    return h('section.fd-detail.wc-card', { dataset: { hook: 'feed-detail', dosatron: model.d.id } },
      h('header.fd-detail-head',
        drawD14Rig(model, 64, false),
        h('div.fd-detail-meta',
          h('p.fd-detail-eyebrow', model.recipe),
          h('h3.fd-detail-name', model.d.name),
          h('p.fd-detail-feeds', model.feeds.text),
          h('p.fd-detail-timing',
            h('strong.fd-detail-lead', timing.big),
            ' ',
            h('span.fd-detail-sub', timing.sub))),
        h('div.fd-detail-tools',
          h('button.btn.quiet', {
            type: 'button',
            dataset: { hook: 'feed-edit-setup' },
            onclick: () => openSetup(model.d.id)
          }, 'Set-up'))),
      model.hasStrength
        ? h('div.fd-detail-cols',
            h('div.fd-detail-fill',
              h('h3.fd-col-label', '1 · The fill'),
              renderPpmCard(model, false),
              renderTanksSection(model, false)),
            renderRecipeRecord(model, false))
        : renderStrengthUnset(model, false));
  }

  /* ── Phone layout (390 px) ── */
  function renderPhoneList(models, selected) {
    const visible = ui.phoneMore ? models : models.slice(0, 3);
    const hiddenCount = Math.max(0, models.length - visible.length);

    const rows = visible.map(m => {
      const isSel = m.d.id === selected.d.id;
      const badge = m.badgeSpec && WC ? WC.directionBadge(m.badgeSpec) : null;
      const rightBig = m.daysToFill === 0 ? 'Today' : m.daysToFill != null ? num(m.daysToFill) : '—';
      const rightSub = m.daysToFill === 0 ? '' : m.daysToFill === 1 ? 'day' : m.daysToFill != null ? 'days' : '';
      return h('button.fd-phone-row' + (isSel ? '.fd-phone-row--selected' : ''), {
        type: 'button',
        'aria-pressed': String(isSel),
        dataset: { hook: 'feed-card', dosatron: m.d.id },
        onclick: () => {
          ui.selectedId = m.d.id;
          ui.whyEl = '';
          ui.askEmpty = '';
          ui.askOldMix = '';
          redraw();
        }
      },
        drawD14Rig(m, 40, true),
        h('span.fd-phone-row-copy',
          h('strong.fd-phone-row-name', m.d.name),
          h('span.fd-card-status.fd-card-status--' + m.statusTone, m.statusText)),
        badge ? h('span.fd-phone-row-badge', badge) : null,
        h('span.fd-phone-row-days',
          h('strong', rightBig),
          rightSub ? h('small', rightSub) : null));
    });

    return h('section.fd-phone-list.wc-card',
      h('div.fd-phone-list-head',
        h('h3.fd-sec-title', 'Dosatrons'),
        h('span.fd-phone-hint', 'press one')),
      h('div.fd-phone-rows', rows),
      models.length > 3
        ? h('button.fd-link-btn.fd-phone-more', {
            type: 'button',
            'aria-expanded': String(ui.phoneMore),
            dataset: { hook: 'feed-phone-more' },
            onclick: () => {
              ui.phoneMore = !ui.phoneMore;
              redraw();
            }
          }, ui.phoneMore ? 'Show fewer' : num(hiddenCount) + ' more · fine, or strength not set')
        : null);
  }

  function renderPhoneReadings(model) {
    const resolved = resolveElements(model);
    const wp = model.weeklyPounds;
    return h('section.fd-phone-readings.wc-card', { dataset: { hook: 'feed-readings' } },
      h('h3.fd-sec-title', 'Readings'),
      h('ul.fd-read-list', resolved.items.map(item => {
        const lines = elementReadingLines(model, item);
        return h('li.fd-read-row',
          h('div.fd-read-head',
            h('strong', item.name + ' (' + item.symbol + ')'),
            h('span.fd-read-ppm', item.ppm != null ? Math.round(item.ppm) + ' ppm' : '—'),
            h('span.fd-el-state' + (item.heading === 'disagree' ? '.fd-el-state--warn' : ''), trendWord(item.heading))),
          lines.length
            ? h('p.fd-rec-sub', lines[0])
            : h('p.fd-rec-sub', 'No test recorded yet.'));
      })),
      h('div.fd-phone-pounds',
        h('h4.fd-tanks-title', 'Pounds of each element this week, by crop'),
        wp.rows.length
          ? h('ul.fd-pounds-list', wp.rows.map(r =>
              h('li',
                h('strong', r.garden),
                h('span', 'Nitrogen ' + formatLb(r.n)))))
          : wp.mixCount > 0 && wp.mixedN != null
            ? h('p.fd-note', mixedThisWeekLine(wp))
            : h('p.fd-note', 'No waterings or tank mixes recorded this week.')));
  }

  function renderPhonePage(models, selected) {
    const tankWords = selected.tankStates.map(ts => ts.shortLabel + ' ' + (ts.pct != null ? ts.pct + '%' : ts.state === 'empty' ? '0%' : 'unmarked')).join(', ');
    const headerCard = h('section.fd-phone-head.wc-card', { dataset: { hook: 'feed-detail', dosatron: selected.d.id } },
      drawD14Rig(selected, 52, false),
      h('div.fd-phone-head-copy',
        h('p.fd-detail-eyebrow', '1:' + num(selected.d.ratio)),
        h('h3.fd-phone-head-name', selected.d.name),
        h('p.fd-note', tankWords + (selected.pair && selected.daysToFill === 0 ? '. Fill both today.' : '.'))));

    const tabs = selected.hasStrength
      ? h('div.seg.fd-phone-tabs', { role: 'group', 'aria-label': 'Feed sections' },
          [['fill', 'The fill'], ['readings', 'Readings'], ['record', 'Record']].map(([key, label]) =>
            h('button', {
              type: 'button',
              'aria-pressed': String(ui.phoneTab === key),
              dataset: { hook: 'feed-phone-tab', tab: key },
              onclick: () => {
                ui.phoneTab = key;
                redraw();
              }
            }, label)))
      : null;

    let body;
    if (!selected.hasStrength) {
      body = h('div.wc-card', renderStrengthUnset(selected, true));
    } else if (ui.phoneTab === 'readings') {
      body = renderPhoneReadings(selected);
    } else if (ui.phoneTab === 'record') {
      body = renderRecipeRecord(selected, true);
    } else {
      body = h('div.fd-phone-fill',
        renderPpmCard(selected, true),
        renderTanksSection(selected, true));
    }

    return h('div.fd.fd--phone', { dataset: { hook: 'feed-view' } },
      renderPhoneList(models, selected),
      headerCard,
      tabs,
      body);
  }

  /* ── Empty state when no Dosatron is set up yet ── */
  function renderEmptyState(phone) {
    return h('section.fd-empty.wc-card', { dataset: { hook: 'feed-view' } },
      h('h3.fd-sec-title', 'No Dosatron is set up yet'),
      h('p.fd-note', phone
        ? 'Set up your Dosatrons on a computer, on the Water page under Set-up.'
        : 'Add a Dosatron to see its stock tanks, mix weights, ppm chart and recipe record.'),
      phone
        ? null
        : h('button.btn.primary', {
            type: 'button',
            disabled: readOnly(),
            dataset: { hook: 'dv-first' },
            onclick: () => {
              if (root.LRFDosatronView && typeof root.LRFDosatronView.startFirst === 'function') {
                root.LRFDosatronView.startFirst();
              } else {
                openSetup('');
              }
            }
          }, 'Set up the first one'));
  }

  function page() {
    const b = book();
    const phone = onPhone();
    const list = D.all(b);
    if (!list.length) {
      return renderEmptyState(phone);
    }

    const models = orderedModels(list.map(d => buildModel(d, b)));
    let selected = models.find(m => m.d.id === ui.selectedId) || models[0];
    ui.selectedId = selected.d.id;

    if (phone) {
      return renderPhonePage(models, selected);
    }

    return h('div.fd', { dataset: { hook: 'feed-view' } },
      renderNextFillBanner(models),
      h('div.fd-grid', { role: 'group', 'aria-label': 'Dosatrons' },
        models.map(m => renderDesktopCard(m, m.d.id === selected.d.id))),
      renderDesktopDetail(selected));
  }

  function todayFull() {
    const d = new Date();
    return FULL_DAYS[d.getDay()] + ', ' + FULL_MONTHS[d.getMonth()] + ' ' + d.getDate();
  }

  function select(id) {
    if (id) {
      ui.selectedId = id;
    }
    ui.whyEl = '';
    ui.askEmpty = '';
    ui.askOldMix = '';
    ui.order = null;
  }

  App.on('view', () => {
    ui.order = null;
    ui.askEmpty = '';
    ui.askOldMix = '';
    ui.lastAction = null;
  });

  /** A Dosatron as this page draws it, for a page that names one. full: how much of its tank is left, where that page works it out; else as Feed has it. */
  function rig(id, width, full) {
    const b = book(), model = buildModel(D.one(b, id), b);
    if (full != null) {
      model.tankStates.forEach(tank => { tank.pct = Math.round(full * 100); });
    }
    return drawD14Rig(model, width, true);
  }

  root.LRFFeedView = { page: page, select: select, todayFull: todayFull, rig: rig };
})(window);
