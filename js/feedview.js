/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What Feed reads of a Dosatron, and what a press on it writes down: how full its tanks are, when they run out, the recipe and what is
 * suggested for it. js/tanksview.js, the Feed page, is drawn from this.
 * Here too is the page behind "Recipes and stock": the ppm at the dripper with the readings under it, the pH tank and the recipe record.
 *
 * Reads only what the planner keeps (dosatrons.js, waterfeed.js, equipment.js, labtests.js, advicelog.js) and, where it is there,
 * LRFCore.feedGuide (#856). A Dosatron is always a hand job: nothing is sent.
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

  const ui = { selectedId: '', phoneTab: 'readings', whyEl: '', showPounds: false, askOldPh: '' };

  const book = () => App.state.plan?.lrfNext?.waterFeed || {};
  const readOnly = () => !!App.windowState();
  const onPhone = () => document.body.classList.contains('phone') || window.innerWidth <= 720;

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

  /**
   * A Dosatron D14MZ2 (blue bell housing, ported body, injector with ratio ring) over one stock tank. words: what stands on the tank, its
   * percent where none are given. size: those words' height, in the drawing's own 206.
   */
  function drawD14Unit(opts) {
    const o = opts || {};
    const prefix = 'fd-d14-' + (++svgSeq) + '-';
    const width = Number(o.width) || 46;
    const height = Math.round((width * 206) / 74);
    const pct = o.pct != null && Number.isFinite(o.pct) ? Math.max(0, Math.min(100, Math.round(o.pct))) : null;
    const muted = Boolean(o.muted);
    const liquidColor = o.liquidColor || '#c5d8ec';
    const labelText = o.words != null ? o.words : pct != null ? pct + '%' : '—';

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
      'font-weight': '600',
      fill: pct != null ? '#13241c' : '#66756d'
    }, svg);
    textNode.setAttribute('font-size', String(o.size || 21));
    textNode.setAttribute('font-family', 'Instrument Sans, system-ui, -apple-system, sans-serif');
    textNode.textContent = labelText;

    return svg;
  }

  /** What stands in a tank, by its color: calcium nitrate, a pair's second tank, a single tank, and a tank nearly out. */
  const LIQUID = { a: '#9db9d6', b: '#8fae6a', one: '#7fb0a0', low: '#e59a78' };
  const NEARLY_OUT = 15;
  const tankLiquidColor = (model, tank) => (tank.state === 'empty' || (tank.pct != null && tank.pct < NEARLY_OUT) ? LIQUID.low : model.pair ? LIQUID[tank.slot] : LIQUID.one);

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
      const fresh = r.gallons != null ? D.wentIn(r) : null;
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

  /** The tank a suggested product goes in. */
  const suggestedSlot = (item, pair) => (pair && (item.tank === 2 || item.tank === 'b') ? 'b' : 'a');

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
        daysToFill = Math.max(0, lv.days - elapsed);
        pct = daysToFill === 0 ? 0 : Math.max(4, Math.min(100, Math.round((lv.share - elapsed / usual) * 100)));
      } else if (lv.state === 'full' && elapsed === 0) {
        pct = Math.round(lv.share * 100);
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
        share: lv.share,
        usual: usual,
        days: lv.days,
        elapsed: elapsed,
        daysToFill: daysToFill,
        pct: pct,
        oldRatio: safeOldMix(b, d, t)
      };
    });

    const emptySlots = tankStates.filter(ts => ts.state === 'empty').map(ts => ts.slot);
    const knownDays = tankStates.map(ts => ts.daysToFill).filter(x => x != null);
    let daysToFill = emptySlots.length ? 0 : knownDays.length ? Math.min.apply(null, knownDays) : null;
    // filled today, it goes by its own days: the day advised was for this fill
    if (guide && guide.fillDay && !emptySlots.length && !tankStates.every(ts => ts.elapsed === 0)) {
      const diff = Math.round((Date.parse(guide.fillDay + 'T12:00:00Z') - Date.parse(todayIso() + 'T12:00:00Z')) / DAY);
      if (Number.isFinite(diff)) {
        daysToFill = Math.max(0, diff);
      }
    }

    // an amendment belongs to one tank, so filling the other one leaves it standing
    const amended = new Set((guide?.suggestion?.recipe || []).map(item => suggestedSlot(item, pair)));
    const lastFills = tanks.filter(t => !amended.size || amended.has(t.slot)).map(t => W.lastMix(b, t.id)?.chosen.at || '');
    const lastFeedRefillAt = lastFills.sort()[0] || null;
    const lastFeedRefillMs = lastFeedRefillAt ? Date.parse(lastFeedRefillAt) : NaN;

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

    const outOfStep = D.outOfStep(b, d);
    const readings = gatherReadings(b, d, feeds.gardenIds);
    const weeklyPounds = gatherWeeklyPounds(b, d, feeds.gardenIds);
    const recordRows = buildRecipeRecord(b, d, guide, adviceEntries);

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
      outOfStep: outOfStep,
      feeds: feeds,
      recipe: recipeLine(b, d, pair),
      strengthN: strengthN,
      readings: readings,
      weeklyPounds: weeklyPounds,
      recordRows: recordRows
    };
  }

  // ── what a press writes down ──
  /** Marks are reports: undoing one voids it, so a late upload from another device cannot bring it back. */
  function saveTankMark(nextFn, label) {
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
    for (const r of fresh) {
      if (!W.groups(was, r.kind).some(g => g.id === r.job)) undo.cancelled = { ...undo.cancelled, [r.job]: true };
    }
    return App.saveWaterFeed(after, label, undo);
  }

  /** A tank's name in a save's words: "House B, tank 1", and a Dosatron of one tank by its own name. */
  const tankName = (model, slot) => model.d.name + (slot === 'ph' ? ', pH' : model.pair ? ', tank ' + (slot === 'a' ? 1 : 2) : '');
  const nameOf = (model, slots) => (slots.length > 1 ? model.d.name + ', both tanks' : tankName(model, slots[0]));
  /** Stock left from another mix, in a tank that still holds some: the new mix may not go on top of it. */
  const holdsOldMix = tank => tank.state !== 'empty' && !!tank.oldRatio;

  /**
   * Tanks marked filled. how: the water added to each, or what was left in it, as js/dosatrons.js takes them, so the pounds taken off the
   * shelf are those for that water.
   * The mark is timed after the yes to a new recipe, so that the yes is known to have been for this fill.
   */
  function fill(model, slots, how) {
    const rawMs = Date.now(), yes = model.acceptedAnswerAt ? Date.parse(model.acceptedAnswerAt) : NaN;
    const at = new Date(Number.isFinite(yes) && rawMs <= yes ? yes + 1 : rawMs).toISOString();
    return saveTankMark(b => D.refill(b, model.d.id, { at, entered: at, plan: App.state.plan, id: () => App.uid(), slots, ...how }), 'Filled · ' + nameOf(model, slots));
  }

  /** A tank marked empty, which says best how long it lasts. */
  function markEmpty(model, slot) {
    const at = new Date().toISOString();
    return saveTankMark(b => D.empty(b, model.d.id, slot, { at, entered: at, plan: App.state.plan, id: App.uid() }), 'Empty · ' + tankName(model, slot));
  }

  /** A tank's last fill taken back, by itself, whatever was written down since. */
  function unfill(model, slots) {
    const label = 'Filled · ' + nameOf(model, slots);
    if (undoes(label)) {
      App.undo();
      return true;
    }
    const next = slots.reduce((b, slot) => root.LRFGardenWater.without(b, W.lastMix(b, D.tankOf(b, model.d.id, slot).id)), book());
    return App.saveWaterFeed(next, 'Taken back · ' + nameOf(model, slots));
  }

  /** The answer to a suggested recipe, kept with what was suggested: 'approved' or 'declined'. One said yes to can still be declined before its fill. */
  function answer(model, fate) {
    const sug = model.pendingSuggestion || model.acceptedSuggestion;
    const rawMs = Date.now(), filled = model.lastFeedRefillAt ? Date.parse(model.lastFeedRefillAt) : NaN;
    const at = new Date(Number.isFinite(filled) && rawMs <= filled ? filled + 1 : rawMs).toISOString();
    const day = todayIso(), to = suggestionSummaryText(sug);
    const gid = D.gardenOf(book(), App.state.plan, model.d.id) || model.feeds.gardenIds[0] || ('dosatron:' + model.d.id);
    const change = { module: 'feed', what: 'recipe', unitId: model.d.id, to, at };
    try {
      const asked = A.propose(book(), gid, day, { ...change, from: model.recipe });
      return App.saveWaterFeed(A.answerChange(asked, gid, day, { ...change, fate }), answerLabel(model, fate));
    } catch (error) {
      UI.toast(error.message);
      return false;
    }
  }
  const answerLabel = (model, fate) => (fate === 'approved' ? 'Accepted fill recipe · ' : 'Kept recipe · ') + model.d.name;

  function openSetup(id) {
    if (root.LRFWaterView && typeof root.LRFWaterView.openDosatrons === 'function') {
      root.LRFWaterView.openDosatrons('setup', id);
    }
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
    const fillWhen = sug ? (sug.atFill ? formatFullDate(sug.atFill) : model.daysToFill ? 'in ' + num(model.daysToFill) + (model.daysToFill === 1 ? ' day' : ' days') : 'today') : '';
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
      sug ? h('p.fd-sug-summary', suggestionHeadline(sug, model.d)) : null,
      !phone ? h('div.fd-pounds-wrap', poundsBtn, poundsPanel) : null);

    return h('div.fd-fill-top',
      card,
      sug && sug.backsIt ? h('p.fd-note.fd-backs', sug.backsIt) : null);
  }

  /** The pH tank, with its dose and its own fill: it feeds nothing, so it stands apart from the tanks on Feed. */
  function renderPhTankRow(model) {
    if (!model.phTank) {
      return null;
    }
    const b = book(), acid = D.acid(b, model.d), level = D.level(b, model.phTank);
    const old = level.state !== 'empty' && !!safeOldMix(b, model.d, model.phTank), asking = old && ui.askOldPh === model.d.id;
    const NO_DOSE = { water: 'Water not set', untested: 'Alkalinity not tested', low: 'No acid needed' };
    const doseText = acid.flOz != null ? num(Math.round(acid.flOz)) + ' fl oz' : NO_DOSE[acid.why] || 'Ask water lab';
    const press = (label, hook, act, kind, shut) => {
      const key = WC.actionKey({ kind: kind || 'secondary', label: label, disabled: readOnly() || !!shut, onClick: act });
      key.dataset.hook = hook;
      return key;
    };
    const ask = id => {
      ui.askOldPh = id;
      redraw();
    };
    const filled = () => {
      ui.askOldPh = '';
      if (fill(model, ['ph'], { ph: 0 })) redraw();
    };
    return h('div.fd-actions-wrap',
      h('div.fd-ph-row',
        h('div.fd-ph-copy',
          h('strong', 'pH tank · 1:' + num(model.d.ph.ratio)),
          h('span', (model.d.ph.way === 'down' ? '35% sulfuric acid' : 'pH up') + ' · ' + formatGal(model.phTank.gallons) + ' · ' + doseText + (level.state === 'empty' ? ' · Empty' : ''))),
        press('pH tank refilled', 'feed-ph-filled', () => (old ? ask(model.d.id) : filled()), '', asking)),
      asking ? h('div.fd-empty-ask', { role: 'group', 'aria-label': 'Confirm old mix is gone', dataset: { hook: 'feed-old-ask' } },
        h('span.fd-empty-prompt', 'It holds the old mix. Use it up or tip it out first. Confirm nothing is left:'),
        h('div.fd-empty-btns', press('None', 'feed-old-confirm', filled, 'primary'), press('Cancel', 'feed-old-cancel', () => ask('')))) : null);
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
          : h('p.fd-note', 'No fills recorded yet. Mark its tank filled on Feed, and the fill stands here.'),
        hasDenied
          ? h('p.fd-note', 'New evidence: a leaf, sap or soil test taken after the denial, or the drain EC or the walk changing since. The same reading again is not new.')
          : null);
    }

    return h('section.fd-record-sec', { dataset: { hook: 'feed-record' } },
      h('h3.fd-col-label', 'Recipe record'),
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
        : h('p.fd-note', 'No fills recorded for this Dosatron yet. Mark its tank filled on Feed, and the fill stands here.'),
      hasDenied
        ? h('p.fd-note.fd-denial-note', 'New evidence: a leaf, sap or soil test taken after the denial, or the drain EC or the walk changing since. The same reading again is not new.')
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

  /** The page behind "Recipes and stock", one Dosatron at a time. */
  function recipes() {
    const list = D.all(book());
    if (!list.length) {
      return h('p.fd-note', { dataset: { hook: 'feed-recipes' } }, 'No Dosatron is set up yet.');
    }
    const phone = onPhone(), d = list.find(x => x.id === ui.selectedId) || list[0], model = buildModel(d, book());
    const choose = h('select.field', { 'aria-label': 'Dosatron', dataset: { hook: 'feed-which' }, onchange: () => {
      select(choose.value);
      redraw();
    } }, list.map(x => h('option', { value: x.id, selected: x.id === d.id }, x.name)));
    const head = h('header.fd-detail-head',
      drawD14Rig(model, phone ? 52 : 64, false),
      h('div.fd-detail-meta',
        h('label.fd-which', choose),
        h('p.fd-detail-eyebrow', model.recipe),
        h('p.fd-detail-feeds', model.feeds.text)),
      phone ? null : h('div.fd-detail-tools', h('button.btn.quiet', { type: 'button', dataset: { hook: 'feed-edit-setup' }, onclick: () => openSetup(d.id) }, 'Set-up')));
    const unset = h('p.fd-note', { dataset: { hook: 'feed-unset' } }, 'Until its strength is set there are no weights, no ppm and no suggestions.');
    const hooks = { dataset: { hook: 'feed-recipes', dosatron: d.id } };
    if (!phone) {
      return h('section.fd.fd-detail.wc-card', hooks, head, model.hasStrength ? h('div.fd-detail-cols', h('div.fd-detail-fill', renderPpmCard(model, false), renderPhTankRow(model)), renderRecipeRecord(model, false)) : [unset, renderPhTankRow(model)]);
    }
    const tabs = h('div.seg.fd-phone-tabs', { role: 'group', 'aria-label': 'Recipe and record' }, [['readings', 'Readings'], ['record', 'Record']].map(([key, label]) =>
      h('button', { type: 'button', 'aria-pressed': String(ui.phoneTab === key), dataset: { hook: 'feed-phone-tab', tab: key }, onclick: () => {
        ui.phoneTab = key;
        redraw();
      } }, label)));
    return h('div.fd.fd--phone', hooks, h('section.fd-detail.wc-card', head, model.hasStrength ? null : unset, renderPhTankRow(model)),
      model.hasStrength ? [tabs, ui.phoneTab === 'record' ? renderRecipeRecord(model, true) : [renderPpmCard(model, true), renderPhoneReadings(model)]] : null);
  }

  function select(id) {
    Object.assign(ui, { selectedId: id || ui.selectedId, whyEl: '', askOldPh: '' });
  }
  App.on('view', () => select(''));

  /** A Dosatron as Feed draws it, for a page that names one. full: how much of its tank is left, where that page works it out; else as Feed has it. */
  function rig(id, width, full) {
    const b = book(), model = buildModel(D.one(b, id), b);
    if (full != null) for (const tank of model.tankStates) tank.pct = Math.round(full * 100);
    return drawD14Rig(model, width, true);
  }

  root.LRFFeedView = { recipes, select, rig, unit: drawD14Unit, liquid: tankLiquidColor, model: d => buildModel(d, book()), holdsOldMix, suggestedSlot, fill, markEmpty, unfill, answer, answerLabel, undoes, openSetup };
})(window);
