/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the season timeline.
 *
 * One row per growing space, one bar per planting: pale while the crop grows, stronger while it is picked, in the crop's own soft
 * color (css/page-timeline.css holds how strong), and white after it until the ground is free again. A crop started in trays has a line that
 * leads in to its bar while Sowing days is on. A drop on a row plants on the date under the pointer; dragging a bar reschedules or
 * moves it. js/timelinecard.js is what stands beside the chart once a planting or open ground is pressed.
 *
 * The whole farm stands first, every garden under its name; a garden's name opens it alone, its beds as tall as the page allows, with
 * keys to the garden before and after. The head's tray leaves only the field, the houses, the towers or the crates. The crowded kinds
 * are drawn as a summary that opens: a bank of towers is one row until it is opened to single towers, a crate space is one row per crop
 * until a crop is opened to its plantings, and live trays are one strip of trays standing each week.
 *
 * Open ground is a white pill with a plus where a whole bed stands open and something on the crop list fits it without meeting a frost.
 * What fits takes a moment to work out, so it is done between frames once the bars are on the page, and kept for the plan it was
 * worked out for (openWork). Open ground, pressed in the head, leaves only the beds that have some.
 *
 * A crop carried from the library (clicked there, and not yet dropped) is drawn where it would grow: every other bar goes to half
 * strength, each opening of a whole bed it fits is lit, and the planting is drawn in it as any planting is, on the first day it can
 * go in, with one line of what it gives. A click there plants it, through the same step as a drop. A garden that is shut shows a thin
 * band of how full its ground is, week by week, and, while a crop is carried, the weeks it could start there.
 *
 * Two kinds of bar are not plantings in a bed. While the series tool is open, what it would add is drawn
 * as ghost bars in the rows it would go to: nothing is in the plan until its button is pressed. And
 * plantings that have no bed yet wait on a row of their own at the top, each on its own date, to be
 * dragged down onto a row.
 *
 * The scale is continuous, set under the head's Months key (or Ctrl and the wheel); the plain wheel scrolls the rows. Every position is
 * a day count multiplied by one number (--ppd, pixels per day) in the style sheet, so zooming changes that number and nothing is drawn
 * again; only the labels are fitted again, by measured width, so none is ever cut off. At rest April to December fill the page, and
 * January to March are a scroll to the left.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts;
  const { h, clear, day, span, num } = UI;
  const $ = UI.$;
  const SLIM = root.matchMedia('(max-width: 700px)'), slim = () => SLIM.matches;   // a phone's width: each name on a line over its bar, April to October across
  const onPhone = () => document.body.classList.contains('phone');   // the phone's planner, with its bar at the foot: the map, the library and the season strip are not in it
  const CROWDED = 6, OPENS_AT = 3, LAST_MONTH = 11;   // the year opens on April 1 and at rest runs to its last day
  const PREF_KEY = 'lrf-next:timeline';
  const FILTERS = [['all', 'Whole farm'], ['field', 'Field'], ['cover', 'Houses'], ['tower', 'Towers'], ['crate', 'Crates']];
  const SECTIONS = ['field', 'cover', 'tower', 'crate', 'trays'];
  const SECTION_NAME = { field: 'Field', cover: 'Houses', tower: 'Towers', crate: 'Crates and pots', trays: 'Live trays' };
  const TIERS = [['days', 'Days'], ['weeks', 'Weeks'], ['months', 'Months']];
  const BIG = root.matchMedia('(min-width: 2400px)');   // so wide that what is one press away stands open
  const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;

  // ── what this browser remembers about the timeline: the filter, the scale, what is opened or shut ──
  const prefs = { filter: 'all', ppd: 0, open: {}, shut: {}, openings: true, sowing: false, strip: false };
  // and what lasts only while the page is open: the garden that stands alone, and whether only beds with room are left
  const now = { alone: '', room: false, menu: false };
  function loadPrefs() {
    try {
      const kept = JSON.parse(root.localStorage.getItem(PREF_KEY) || 'null');
      if (!kept || typeof kept !== 'object') return;
      if (FILTERS.some(f => f[0] === kept.filter)) prefs.filter = kept.filter;
      if (kept.ppd > 0 && kept.ppd <= 400) prefs.ppd = +kept.ppd;
      for (const key of ['open', 'shut']) if (kept[key] && typeof kept[key] === 'object') prefs[key] = Object.fromEntries(Object.entries(kept[key]).filter(([, v]) => v === true));
      prefs.openings = kept.openings !== false; prefs.sowing = kept.sowing === true; prefs.strip = kept.strip === true;
    } catch (_) { /* nothing remembered: the defaults stand */ }
  }
  let saveTimer = 0;
  function writePrefs() {
    if (!saveTimer) return;
    clearTimeout(saveTimer); saveTimer = 0;
    try { root.localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (_) { /* a browser that keeps nothing still works */ }
  }
  /** Written a moment after the last change, so a run of the wheel is one write; and at once if the page is being left. */
  function savePrefs() { clearTimeout(saveTimer); saveTimer = setTimeout(writePrefs, 250); }
  root.addEventListener('pagehide', writePrefs);

  // ── the scale ──
  let labelW = 72, barH = 24, lanePitch = 27, lanePad = 3;   // the page's own steps, whole farm or one garden (steps)
  let ppd = 5.8, atFit = true, sized = false, dirty = true, headYear = 0, held = null;
  let lastScrollW = 0, lastPpd = 0, lastTier = '', drawnSelKey = '', firstScroll = false;
  let yCache = 0, yStart = null, yEnd = null, yDays = 365;
  function syncYear() {
    const y = App.planYear();
    if (y === yCache) return;
    yCache = y;
    yStart = new Date(y, 0, 1);
    yEnd = new Date(y, 11, 31);
    yDays = E.dayDiff(yEnd, yStart) + 1;
  }
  const yearStart = () => { syncYear(); return yStart; };
  const yearEnd = () => { syncYear(); return yEnd; };
  const yearDays = () => { syncYear(); return yDays; };
  const idx = d => E.dayDiff(d, yearStart());
  const xOf = d => idx(d) * ppd;
  const clampDay = d => d < yearStart() ? yearStart() : d > yearEnd() ? yearEnd() : d;
  // held through one drawing of the scale (showScale): to measure it after a bar has moved makes the browser lay the whole chart out again
  let roomHeld = 0;
  const laneRoom = () => roomHeld || Math.max(120, $('tlScroll').clientWidth - labelW);
  const opensAt = () => idx(new Date(App.planYear(), OPENS_AT, 1));
  /** Whether what starts on this day of the year can be slid under the names while the year from April 1 fits the page. A day over, as a name stands a little way in. */
  const beganEarly = a => a <= opensAt() + 1;
  /** The smallest scale: the whole year across the room there is. The plan is locked to its year, so there is nothing further out to see. */
  const leastPpd = () => laneRoom() / yearDays();
  /** The scale at rest, Months: April 1 to the year's end across the page; with a card beside the chart, to November 10, so the bars keep nearly their size; on a phone, to the end of October. */
  const fitPpd = () => laneRoom() / (idx(slim() ? new Date(App.planYear(), 9, 31) : document.querySelector('#timelineView').hasAttribute('data-beside') ? new Date(App.planYear(), 10, 10) : new Date(App.planYear(), LAST_MONTH, 31)) - opensAt() + 1);
  /** Weeks: about three months across, a week wide enough to read; Days: about four weeks across. */
  const weeksPpd = () => Math.max(8, laneRoom() / 98), daysPpd = () => Math.max(26, laneRoom() / 28);
  const mostPpd = () => daysPpd() * 1.8;
  const weeksAt = () => Math.sqrt(fitPpd() * weeksPpd()), daysAt = () => Math.max(16, Math.sqrt(weeksPpd() * daysPpd()));
  const tierOf = v => v >= daysAt() ? 'days' : v >= weeksAt() ? 'weeks' : 'months';
  const at = (a, n) => n == null ? { '--a': a } : { '--a': a, '--n': n };

  // where whole beds stand open (beds with nothing planned all year included, as the Openings list shows them), worked out once per plan state
  const openCache = new WeakMap();
  function openingsBy(eng) {
    if (openCache.has(eng)) return openCache.get(eng);
    const map = new Map();
    if (root.LRFSuccession) {
      for (const o of root.LRFSuccession.openings(eng, { empty: true })) {
        if (!o.whole) continue;
        if (!map.has(o.bed.id)) map.set(o.bed.id, []);
        map.get(o.bed.id).push(o);
      }
    }
    openCache.set(eng, map);
    return map;
  }
  // ── open ground: the openings something fits without meeting a frost, worked out between frames ──
  // The answer is kept for the plan it was worked out for; until a changed plan has its own, the page draws the last one known, by the
  // opening's own name (its bed and its days), so nothing blinks out while it is worked out again.
  const openWork = { eng: null, fits: new Map(), known: new Map(), done: false, turn: 0 };
  const idle = root.requestIdleCallback ? fn => root.requestIdleCallback(fn, { timeout: 400 }) : fn => setTimeout(() => fn({ timeRemaining: () => 6 }), 16);
  const hasRoom = o => (openWork.eng === App.state.engine && openWork.fits.has(o.id) ? openWork.fits.get(o.id) : openWork.known.get(o.id)) === true;
  /** Does anything on the crop list fit it, on a day that has not gone by, and not cut down by a frost? The crops that fit most stand first in `order`, so most answers come at once. */
  function takesAny(eng, o, order, today) {
    const S = root.LRFSuccession;
    for (let i = 0; i < order.length; i++) {
      if (!S.suits(eng, order[i], o.bed)) continue;
      const t = S.tryCrop(eng, o, order[i], { today });
      if (!t.ok || t.frost || !(t.r.harvestDays > 0)) continue;
      if (i) order.unshift(...order.splice(i, 1));
      return true;
    }
    return false;
  }
  function* workOpen(eng) {
    const today = App.today(), order = root.LRFSuccession.candidates(eng).slice().sort((a, b) => (a.dtm || 0) - (b.dtm || 0));
    for (const list of openingsBy(eng).values()) for (const o of list) {
      if (openWork.fits.has(o.id)) continue;
      openWork.fits.set(o.id, takesAny(eng, o, order, today));
      yield o;
    }
  }
  /** Work it out for the plan as it stands, a few thousandths of a second at a time, and draw each as it is known. `whole`: at once. */
  function findOpen(whole) {
    const eng = App.state.engine;
    if (!root.LRFSuccession) { openWork.done = true; return; }
    if (openWork.eng === eng && (openWork.done || (openWork.turn && !whole))) return;
    if (openWork.eng !== eng) {
      for (const [id, yes] of openWork.fits) openWork.known.set(id, yes);
      Object.assign(openWork, { eng, fits: new Map(), done: false });
    }
    const turn = ++openWork.turn, steps = workOpen(eng), late = [];
    const finish = () => {
      openWork.turn = 0; openWork.done = true;
      if (App.state.view !== 'timeline') { dirty = true; return; }   // worked out with another page up: drawn when the grower is back
      if (dirty || eng !== App.state.engine) return;
      if (now.room || late.some(o => openWork.known.has(o.id) && openWork.known.get(o.id) !== openWork.fits.get(o.id))) { render(); return; }
      for (const o of late) if (hasRoom(o) && spots.has(o.id)) spots.get(o.id)();
      if (slim()) refit();   // the words over the bars end where open ground begins
      sayRoom(); drawHeadRow();
    };
    if (whole) { for (const o of steps) late.push(o); openWork.turn = 0; openWork.done = true; return; }
    const step = left => {
      if (turn !== openWork.turn || eng !== App.state.engine) return;
      const until = performance.now() + Math.max(3, Math.min(8, left.timeRemaining()));
      for (;;) {
        const x = steps.next();
        if (x.done) { finish(); return; }
        late.push(x.value);
        if (performance.now() >= until) break;
      }
      idle(step);
    };
    idle(step);
  }
  /** What the page shows of an opening: from today where it began before, and in the open field no longer than to the first frost. Null where nothing is left of it. */
  function shownOpen(eng, o) {
    const today = E.s2d(App.today()), from = o.from < today ? today : o.from, frost = o.garden.type === 'field' ? eng.frostDates(App.planYear()).first : null;
    const cut = E.validDate(frost) && o.to >= frost && from < frost, to = cut ? E.addDays(frost, -1) : o.to;
    return to < from ? null : { from, to, starts: !o.after || o.from < today, ends: !o.before };
  }
  /**
   * Room for a crop: the crop carried from the library, and every opening of a whole bed whose days it fits, a bed with nothing planned
   * all year included, worked out by the same test the opening's own panel uses (LRFSuccession.tryCrop: the first day it may go in, the
   * last, what it gives). Null when nothing from the library is carried. Worked out once per plan state and crop.
   */
  const roomCache = new WeakMap();
  function roomFor(eng) {
    const armed = App.state.armed, S = root.LRFSuccession;
    if (!S || !armed || !armed.cropId || armed.plantingId || armed.waitingId) return null;
    const crop = eng.crop(armed.cropId);
    if (!crop) return null;
    const key = `${crop.id}|${armed.varietyId || ''}`;
    let kept = roomCache.get(eng);
    if (!kept) { kept = new Map(); roomCache.set(eng, kept); }
    if (kept.has(key)) return kept.get(key);
    const fits = new Map();
    for (const list of openingsBy(eng).values()) {
      for (const o of list) {
        if (!S.suits(eng, crop, o.bed)) continue;
        const t = S.tryCrop(eng, o, crop, armed.varietyId ? { varietyId: armed.varietyId } : {});
        if (t.ok) fits.set(o.id, { o, t });
      }
    }
    const out = { crop, varietyId: armed.varietyId || '', fits };
    kept.set(key, out);
    return out;
  }

  // ── labels: measured in their own typeface, each text once ──
  let ruler = null;
  const fonts = {}, widths = new Map();
  function fontProbe(kind) {
    const hidden = { style: { visibility: 'hidden' } };
    return kind === 'room' ? h('div.np-tl-room-say', hidden, h('b', 'x')) : kind === 'open' ? h('div.np-tl-open', hidden) : kind === 'cell' ? h('div.np-tl-cell', hidden, 'x') : h('div.np-tl-bar', hidden, h('span.np-tl-name', h('b', 'x'), ' x'));
  }
  const fontTarget = (kind, probe) => kind === 'name' || kind === 'room' ? probe.querySelector('b') : kind === 'bar' ? probe.firstChild : probe;
  function primeFonts(kinds) {
    const need = kinds.filter(k => !fonts[k]);
    if (!need.length) return;
    const host = $('tlBody'), probes = need.map(k => [k, fontProbe(k)]);
    const frag = document.createDocumentFragment();
    for (const [, p] of probes) frag.append(p);
    host.append(frag);
    for (const [k, p] of probes) {
      const cs = getComputedStyle(fontTarget(k, p));
      fonts[k] = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    }
    for (const [, p] of probes) p.remove();
  }
  function measure(kind, text) {
    const key = kind + '\n' + text;
    let w = widths.get(key);
    if (w !== undefined) return w;
    if (!ruler) ruler = document.createElement('canvas').getContext('2d');
    if (!fonts[kind]) primeFonts([kind]);
    ruler.font = fonts[kind];
    w = ruler.measureText(text).width;
    widths.set(key, w);
    return w;
  }
  const forgetFonts = () => { for (const key of Object.keys(fonts)) delete fonts[key]; widths.clear(); };
  // A bar says its crop, then its variety: "Carrots, Early Orange". Where that will not fit, the variety gives way to its first word, then
  // to nothing; the crop's name itself is the last thing to go, and its photo stands where not even that fits. The words stand in the pale
  // part, clear of the stronger days it is picked; a planting picked almost from its first day has them in the stronger part instead.
  // Nothing is ever cut off: the hover has it all. Each is [the crop, in bold; the rest].
  const CLEAR = 12, OPEN_PAD = 44, CELL_PAD = 5;
  const plainCrop = name => String(name || '').replace(/\s*\([^)]*\)\s*$/, '').trim() || String(name || '');
  const listName = c => UI.cropName(c.name || '');
  function namesOf(c, tail) {
    const crop = listName(c), short = plainCrop(crop), variety = c.vname || '', first = variety.split(/\s+/)[0], end = tail ? ' ' + tail : '';
    const tries = [...(variety ? [[crop + ',', ` ${variety}${end}`], [short + ',', ` ${variety}${end}`], ...(end || first.length < 3 ? [] : [[crop + ',', ' ' + first]])] : []), [crop, end], [short, end], ...(end ? [['', tail]] : [])];
    return tries.filter((t, i) => tries.findIndex(u => u[0] === t[0] && u[1] === t[1]) === i);
  }
  const wide = t => (t[0] ? measure('name', t[0]) : 0) + (t[1] ? measure('bar', t[1]) : 0);
  // everything whose words depend on the scale, fitted again whenever it changes
  let fitList = [];
  const sums = new Map();   // planting id → the summary bar that holds it
  // what is picked, as drawn: the bed whose row is edged, the planting whose bar is ringed, the bed to bring into view (pickOf)
  let pick = { row: null, bar: null, bed: null };
  function refit() { for (const fit of fitList) fit(); }

  /**
   * A crop's own hue, from the color it has in the plan. The strength is the sheet's (css/page-timeline.css: every crop alike, about half), so this
   * gives the hue, and how light and how full the plan's own color is, held to a narrow range there. No crop is gray, and none is warm:
   * orange red means "needs you now". A gray takes a leaf green, and the hues past blue, from violet through red to yellow are laid over the cool ones between blue and leaf, in order.
   */
  const hueCache = new Map();
  function hueOf(color) {
    let kept = hueCache.get(color);
    if (kept) return kept;
    const hex = /^#([0-9a-f]{6})$/i.exec(color || ''), n = parseInt(hex ? hex[1] : '7c8279', 16);
    const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    let C = Math.hypot(A, B), H = (Math.atan2(B, A) * 180 / Math.PI + 360) % 360;
    if (C < 0.03) { H = 138; C = 0.075; } else if (H < 112 || H > 272) H = 256 - (H + 88) % 360 / 200 * 144;
    kept = `--l:${Math.min(1, Math.max(0, (L - 0.32) / 0.45)).toFixed(3)};--c:${C.toFixed(4)};--h:${H.toFixed(1)}`;
    hueCache.set(color, kept);
    return kept;
  }
  /**
   * The color of a crop that stands in crates. The plan gives every flower one color, which would leave the Crates tab a page of one blue, so here
   * each crop has one of its own, from the greens and blues of the farm's land charts (css/parts.css, --np-hill): a crop often grown in crates keeps a
   * set one, and any other takes the first hue that no crop beside it has, looked for from a place its name decides, so that it keeps its color
   * from year to year. A color set on the crop itself is left to the beds, as it can be a warm one.
   */
  const NATURAL = [[/anemone/, '#3f76a8'], [/crocosmia/, '#2f8f7f'], [/freesia/, '#55649a'], [/snapdragon/, '#6fb58c'], [/\bstock\b/, '#3d93ab'], [/sunflower/, '#a3bd55'], [/lisianthus/, '#5f8fc0'],
    [/lettuce/, '#a3c25f'], [/basil/, '#2f7d57'], [/parsley/, '#6a9f4e'], [/scallion/, '#4fa59a'], [/spinach/, '#2e7f96'], [/chard/, '#4a6c9c']];
  const SPARE = ['#3f76a8', '#4f9068', '#2f8f7f', '#8fb04e', '#55649a', '#3d93ab', '#6fb58c', '#4a7f9c', '#6a9f4e', '#6a7bb0'];
  const hueAt = color => +/--h:([\d.]+)/.exec(hueOf(color))[1], apart = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
  const crateColor = new Map();   // 'space|crop' → its color, as last drawn
  const colorIn = (eng, bedId, crop) => crateColor.get(`${bedId}|${crop.id}`) || eng.cropColor(crop);
  function crateColors(eng, items) {
    const colors = new Map(), crops = [...new Map(items.map(x => [x.p.cropId, x.r.c])).values()].sort((a, b) => natural(a.name, b.name) || natural(a.id, b.id)), left = [];
    for (const c of crops) {
      const own = (NATURAL.find(([word]) => word.test(String(c.name || '').toLowerCase())) || [])[1];
      if (own && ![...colors.values()].includes(own)) colors.set(c.id, own); else left.push(c);
    }
    for (const c of left) {
      const start = [...String(c.name || c.id)].reduce((n, ch) => (n * 31 + ch.codePointAt(0)) % 9973, 7), used = [...colors.values()].map(hueAt);
      const order = SPARE.map((_, i) => SPARE[(start + i) % SPARE.length]), gap = x => Math.min(360, ...used.map(u => apart(u, hueAt(x))));
      colors.set(c.id, order.find(x => gap(x) >= 25) || order.reduce((best, x) => gap(x) > gap(best) ? x : best));
    }
    return colors;
  }
  const thumbCache = new Map();   // per-render clone cache for local data-URI bar icons
  function barThumb(pictured, color, alt) {
    const ICON = barH - 4;
    const T = root.LRFThumbs;
    const local = pictured.varietyId ? !!T.pic(pictured.varietyId) && !T.remoteOf(pictured.varietyId) : !!(T.forCrop && T.forCrop(pictured.cropId));
    if (!local) return T.el({ ...pictured, color, label: alt || '', size: ICON });
    const k = `${pictured.varietyId || 'c:' + pictured.cropId}|${color}|${ICON}`;
    let tmpl = thumbCache.get(k);
    if (!tmpl) { tmpl = T.el({ ...pictured, color, label: alt || '', size: ICON }); thumbCache.set(k, tmpl); }
    return tmpl.cloneNode(true);
  }

  /**
   * One bar. `x` gives the days it stands (from, to), its stretches (field, first, last, through, sow), its colour,
   * the words to try in order, a picture if it has one, and what it is: a planting, or a summary of several.
   */
  function barEl(x) {
    const from = clampDay(x.from), beforePick = E.addDays(x.first, -1), picks = x.last >= x.first, outDay = E.validDate(x.out) ? x.out : null;
    // what is drawn runs to the last picking, or the day it comes out where it stands on after that; what is left until the ground is free is
    // white. With nothing picked (the frost first) it grows to its last day.
    let done = outDay && outDay > x.last ? outDay : x.last < x.field ? x.to : x.last;
    if (done > x.to) done = x.to;
    if (done < x.from) done = x.from;
    if (done < yearStart() || x.from > yearEnd()) return null;
    const to = clampDay(done), a = idx(from), n = idx(to) - a + 1, cutL = x.from < yearStart(), cutR = done > yearEnd();
    const el = document.createElement('div');
    el.className = x.cls ? 'np-tl-bar ' + x.cls.slice(1).replace(/\./g, ' ') : 'np-tl-bar';
    el.style.cssText = `--a:${a};--n:${n};--lane:${x.lane};${hueOf(x.color)}`;
    if (x.dataset) Object.assign(el.dataset, x.dataset);
    if (beganEarly(a)) el.dataset.early = '';
    if (x.title) el.title = x.title;
    // Nursery time happens off the bed, so it is a line that leads in rather than part of the bar (Sowing days)
    if (x.sow && x.sow < x.field) {
      const s = clampDay(x.sow), lead = a - idx(s);
      if (lead > 0) {
        const nur = document.createElement('u');
        nur.className = 'ph-nursery';
        nur.style.cssText = `--a:${-lead};--n:${lead}`;
        nur.title = `Sow ${day(x.sow)}`;
        el.append(nur);
      }
    }
    const parts = [];
    const seg = (cls, s, e) => {
      s = clampDay(s < from ? from : s); e = clampDay(e > to ? to : e);
      if (e < s) return null;
      const i = document.createElement('i'), days = idx(e) - idx(s) + 1;
      i.className = cls;
      i.style.cssText = `--a:${idx(s) - a};--n:${days}`;
      el.append(i); parts.push(i);
      return { i, days };
    };
    const grow = seg('ph-grow', x.from, picks && beforePick < done ? beforePick : done);
    const pick = picks ? seg('ph-pick', x.first, x.last) : null;
    if (picks && outDay && outDay > x.last) seg('ph-grow', E.addDays(x.last, 1), outDay);
    if (!parts.length) return null;
    parts[0].classList.toggle('end-l', !cutL); parts[parts.length - 1].classList.toggle('end-r', !cutR);
    // its photo and its words ride along the bar's left edge as the chart is slid, and leave with it
    const photo = x.pictured ? barThumb(x.pictured, x.color, x.alt) : null, name = document.createElement('span'), bold = document.createElement('b'), rest = document.createTextNode('');
    name.className = 'np-tl-name';
    // where one bar holds several varieties, the photos of the next two stand half behind the first
    const more = photo ? (x.more || []).map(p => { const t = barThumb(p, x.color, ''); t.classList.add('np-tl-also'); return t; }) : [], ALSO = 0.62;
    if (photo) name.append(photo, ...more);
    name.append(bold, rest);
    el.append(name);
    let shown = null;
    if (slim()) {
      // over the bar, the crop alone: it may run on past the bar, as far as what stands next in its line
      const own = x.tries.filter(t => !t[0].endsWith(',')), most = () => { const next = x.next && x.next(); return ((next == null ? yearDays() : next) - (atFit && beganEarly(a) ? Math.max(a, opensAt()) : a)) * ppd - 4; }, inside = () => n * ppd - (photo ? barH + 6 : 10) - 8;
      if (photo) name.classList.add('pic');
      fitList.push(() => {
        const say = own.find(t => t[0] ? measure('name', t[0] + t[1]) <= most() : wide(t) <= inside()) || ['', ''];
        bold.textContent = say[0] ? say[0] + say[1] : ''; rest.data = say[0] ? '' : say[1];
        if (photo) photo.hidden = n * ppd < barH - 2;
        more.forEach((t, i) => { t.hidden = n * ppd < barH * (1 + ALSO * (i + 1)); });
      });
      return el;
    }
    fitList.push(() => {
      const also = more.filter((t, i) => n * ppd >= barH * (1.5 + ALSO * (i + 1))).length, start = (photo ? barH + 6 : 10) + also * barH * ALSO, room = grow ? grow.days * ppd - start - (pick ? CLEAR : barH / 2) : pick.days * ppd - start - CLEAR, later = grow && pick ? pick.days * ppd - 10 - CLEAR : 0;
      let text = x.tries.find(t => wide(t) <= room), past = 0;
      if (!text && later) { text = x.tries.find(t => wide(t) <= later); if (text) past = Math.max(0, grow.days * ppd + 10 - start); }
      const say = text || ['', ''], pic = !!photo && n * ppd >= barH - 2, key = `${say.join('')}|${Math.round(past)}|${pic}|${also}`;
      if (key === shown) return;
      shown = key;
      bold.textContent = say[0]; rest.data = say[1];
      if (photo) photo.hidden = !pic;
      more.forEach((t, i) => { t.hidden = i >= also; });
      name.style.setProperty('--past', past + 'px');
      name.classList.toggle('pic', pic);
    });
    return el;
  }
  const pictureOf = p => { const T = root.LRFThumbs; return p.varietyId && (T.has(p.varietyId) || T.pic(p.varietyId)) ? { varietyId: p.varietyId } : T.cropHas(p.cropId) ? { cropId: p.cropId } : null; };
  function plantingBar(item, lane, tray) {
    const { p, r } = item, eng = App.state.engine, through = eng.occupancyThrough(p, r);
    const sel = pick.bar === p.id;
    // what a series would add: drawn where it would go, and not yet a planting (it cannot be picked up or selected)
    if (item.ghost) return barEl({ from: eng.occupancyFrom(p, r), to: through === Infinity ? yearEnd() : through, through, field: r.field, first: r.first, last: r.last, sow: r.sow, lane, next: item.next, color: item.color || eng.cropColor(r.c),
      cls: '.np-tl-ghost-bar', dataset: { ghost: p.id }, tries: item.tries || namesOf(r.c), pictured: pictureOf(p), alt: r.c.name, title: `Not added yet: ${App.cropLabel(p)} would go in ${day(r.field)} · ${r.harvestDays > 0 ? 'harvest ' + span(r.first, r.last) : 'no harvest'}` });
    // a tray batch is named by its row and shows its trays; every other bar names its crop, then its variety
    // a planting marked failed stays on record, greyed, to the day before it failed (at least its first day, when it failed in the nursery)
    const from = eng.occupancyFrom(p, r), held = through === Infinity ? yearEnd() : through, failed = r.failed ? `Failed ${day(E.s2d(r.failed))} · ` : '';
    const warns = tray ? [] : eng.dateWarnings(p, r);
    const warnNote = warns.length ? ' · ' + warns.map(w => UI.plainDays(w.t)).join(' ') : '';
    const rem = eng.removalOf ? eng.removalOf(p, r) : null;
    const outDay = rem && rem.kind !== 'never-in-ground' && E.validDate(rem.out) ? rem.out : null;
    const nextText = outDay && root.LRFWeek && root.LRFWeek.nextHere ? root.LRFWeek.nextHere(eng, p, r, { rem }) : '';
    const outNote = outDay ? ` · Comes out ${day(outDay)}${nextText ? ` · ${nextText}` : ''}` : '';
    return barEl({ from, to: held < from ? from : held, through, field: r.field, first: r.first, last: r.last, out: tray ? null : outDay, sow: r.sow, lane, color: item.color || eng.cropColor(r.c),
      cls: (sel ? '.sel' : '') + (r.failed ? '.np-tl-failed' : ''), dataset: { hook: 'tl-planting', planting: p.id, ...(warns.length ? { warn: warns[0].k } : {}) }, tries: tray ? [['', num(r.len)]] : item.tries || namesOf(r.c), pictured: tray ? null : pictureOf(p), alt: r.c.name, next: item.next,
      title: failed + (tray ? `${root.LRFTrays.short(r.c.name)} · ${num(r.len)} tray${r.len === 1 ? '' : 's'} · sow ${day(r.field)} · ready ${day(r.first)}${outNote}` : `${App.cropLabel(p)} · in ${day(r.field)} · ${!(r.harvestDays > 0) ? 'no harvest' : 'harvest ' + span(r.first, r.last)}${outNote}${warnNote}`) });
  }
  /** Several plantings drawn as one bar: the same crop going in on the same day. It is not dragged; a click opens it to its plantings. */
  function summaryBar(g, lane, words) {
    const eng = App.state.engine, items = g.list, first = items[0], min = f => new Date(Math.min(...items.map(f))), max = f => new Date(Math.max(...items.map(f)));
    const endless = items.some(x => x.to === Infinity), through = endless ? Infinity : max(x => x.to), sows = items.filter(x => x.r.sow).map(x => +x.r.sow);
    const holdsSel = !!pick.bar && items.some(x => x.p.id === pick.bar), ghost = !!first.ghost;
    // plantings marked failed are summed apart from the others (their key says so), so a group is failed whole or not at all
    const failed = !ghost && items.every(x => x.r.failed), said = failed ? `Failed · ${words.title}` : words.title;
    const el = barEl({ from: new Date(g.from), to: endless ? yearEnd() : through, through, field: min(x => +x.r.field), first: min(x => +x.r.first), last: max(x => +x.r.last), sow: sows.length ? new Date(Math.min(...sows)) : null,
      lane, next: g.next, color: first.color || eng.cropColor(first.r.c), cls: ghost ? '.np-tl-ghost-bar' : '.np-tl-sum' + (holdsSel ? '.sel' : '') + (failed ? '.np-tl-failed' : ''), dataset: ghost ? { ghost: first.p.id } : { sum: g.key, first: first.p.id }, tries: words.tries, pictured: words.pictured, more: words.more, alt: first.r.c.name, title: ghost ? 'Not added yet. ' + words.title.replace(/\. Click to open[^.]*\.$/, '.') : said });
    if (el && !ghost) for (const x of items) sums.set(x.p.id, el);
    return el;
  }

  /** Stack plantings that share a bed at the same time into lanes. */
  function lanesFor(items) {
    const ends = [];
    for (const item of items.sort((a, b) => a.from - b.from)) {
      let lane = ends.findIndex(end => end < item.from);
      if (lane < 0) { lane = ends.length; ends.push(0); }
      ends[lane] = item.to; item.lane = lane;
    }
    if (slim()) nameRoom(items, []);
    return Math.max(1, ends.length);
  }
  // what the series tool would add, by the space it would go to; filled at the start of each drawing
  let ghostBy = new Map();
  const itemsOf = (eng, bed) => eng.plantingsIn(bed.id).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r).concat(ghostBy.get(bed.id) || []).map(x => {
    const through = eng.occupancyThrough(x.p, x.r);
    return { ...x, bed, from: +eng.occupancyFrom(x.p, x.r), to: through === Infinity ? Infinity : +through };
  });
  const laneEl = lanes => h('div.np-tl-lane', { style: { height: (lanes ? lanes * lanePitch + (slim() ? lanePad : 2 * lanePad) - lanePitch + barH : 0) + 'px' } });
  /** A row off the page is not drawn until it is scrolled to. It is given its height here so the page is as tall either way. */
  const rowEl = (spec, attrs, label, lane, two) => h(spec, { ...attrs, style: { containIntrinsicBlockSize: `auto ${Math.max(two ? 36 : 0, parseFloat(lane.style.height))}px` } }, label, lane);

  /** A bed in the open stands on ground that is cold before the last frost and after the first; under cover it is the same all year. */
  const inOpen = (eng, garden) => (eng.openGround(garden) ? '.in-open' : '');
  /** Which part of the farm a space belongs to, for the filters. A garden with towers and beds shows under both. */
  /** The benches stand with the Nursery's pages: left out, they have no rows here. */
  const benchRow = (eng, bed) => eng.isRack(bed) && !App.feature('nursery');
  function sectionOf(eng, bed, garden) {
    if (eng.isPool(bed)) return 'trays';
    if (eng.isTower(bed)) return 'tower';
    if (eng.isCt(bed)) return 'crate';
    return eng.isSoilBed(bed) && garden.type === 'field' ? 'field' : 'cover';
  }

  // ── the head: months, then weeks or days where there is room for their numbers ──
  function drawHead() {
    const year = App.planYear(), days = yearDays(), inner = $('tlInner');
    inner.style.setProperty('--days', days);
    if (headYear === year) return;
    headYear = year;
    const months = clear($('tlMonths'));
    for (let m = 0; m < 12; m++) {
      const a = idx(new Date(year, m, 1)), n = idx(new Date(year, m + 1, 0)) - a + 1;
      months.append(h('div.np-tl-month', { style: at(a, n) }, h('span', h('b.short', UI.MONTHS[m]), h('b.full', `${new Date(year, m, 1).toLocaleString('en-US', { month: 'long' })} ${year}`)), h('i', { style: at(14) }, '15')));
    }
    ruled = '';
  }
  /**
   * The numbers under the months and the rules down the chart, for the scale in use: Mondays once a week has room for
   * a number, every day once a day has. Only what shows is on the page, so the wide scales stay light to draw.
   */
  let ruled = '';
  function drawRules(tier) {
    const year = App.planYear(), frost = App.state.engine.frostDates(year), mode = `${year}|${tier}|${+frost.last}|${+frost.first}`;
    if (mode === ruled) return;
    ruled = mode;
    const days = yearDays(), ticks = clear($('tlTicks')), grid = clear($('tlGrid')), marks = clear($('tlMarks'));
    // every other month has a ground of its own, so a month is read down the whole chart without a rule
    for (let m = 0; m < 12; m += 2) grid.append(h('i.g-month', { style: at(idx(new Date(year, m, 1)), idx(new Date(year, m + 1, 0)) - idx(new Date(year, m, 1)) + 1) }));
    for (const [name, d, words] of [['--thaw', frost.last, 'last frost'], ['--frost', frost.first, 'first frost']]) {
      $('tlInner').style.setProperty(name, E.validDate(d) ? idx(d) : name === '--thaw' ? -99 : 999);   // a farm with no frost dates is warm all year
      if (!E.validDate(d) || d.getFullYear() !== year) continue;
      marks.append(h('span.np-tl-frost', { style: at(idx(d)), title: `${words.charAt(0).toUpperCase() + words.slice(1)}, ${day(d)}`, dataset: { hook: 'tl-frost' } }, words));
    }
    if (tier === 'months') return;
    // At the days scale there are a year of numbers and rules, most of them off the page: they are kept a month to a box,
    // and a month off the page is not drawn. (A number fits inside its own day there, so a box never cuts one off.)
    let tickBox = ticks, gridBox = grid, boxStart = 0;
    for (let i = 0; i < days; i++) {
      const d = E.addDays(yearStart(), i), monday = d.getDay() === 1;
      if (tier === 'days' && d.getDate() === 1) {
        const n = idx(new Date(year, d.getMonth() + 1, 0)) - i + 1;
        boxStart = i; tickBox = h('div.np-tl-tick-m', { style: at(i, n) }); gridBox = h('div.np-tl-grid-m', { style: at(i, n) });
        ticks.append(tickBox); grid.append(gridBox);
      }
      if (!monday && tier !== 'days') continue;
      tickBox.append(h('i.np-tl-tick' + (monday ? '.mon' : ''), { style: at(i - boxStart) }, String(d.getDate())));
      if (d.getDate() !== 1) gridBox.append(h('i.' + (monday ? 'g-week' : 'g-day'), { style: at(i - boxStart) }));
    }
  }
  /** The filters offered: Towers and Crates only while their parts are on in Features. */
  const filtersOn = () => { const v = App.shows(); return FILTERS.filter(([id]) => (id !== 'cover' || v.greenhouses) && (id !== 'tower' || v.towers) && (id !== 'crate' || v.crates)); };
  /** The filter in hand: one kept for a part switched off reads All, and is kept for when it is on again. */
  const filterNow = () => filtersOn().some(f => f[0] === prefs.filter) ? prefs.filter : 'all';
  // ── rows ──
  /**
   * A garden's name over its rows: pressed, the garden stands alone. One gray line says its beds, and at the right how many have room.
   * `fold` shuts it to one line and opens it again; it shows while the pointer is on the line, and always where the garden is shut.
   */
  function groupHead(name, note, { open, title, fold, beds, more } = {}) {
    const said = beds ? h('p.np-tl-has', { dataset: { hook: 'garden-room' } }) : null;
    if (said) roomSaid.push({ el: said, beds });
    return h('div.np-tl-group' + (fold && fold.shut ? '.shut' : ''), h('div', h('button.np-tl-group-name', { type: 'button', title: title || '', dataset: { hook: 'tl-garden' }, onclick: open }, h('b', name), P.icon('right')), h('small', note), more || null, said,
      fold ? h('button.np-tl-shut', { type: 'button', 'aria-expanded': String(!fold.shut), 'aria-label': fold.title, dataset: { hook: 'tl-fold' }, onclick: fold.press }, P.icon(fold.shut ? 'down' : 'up')) : null));
  }
  // where each garden's count of beds with room is said, and how each opening not yet known to take anything is drawn once it is
  let roomSaid = [], spots = new Map();
  const bedsWithRoom = beds => beds.filter(b => (openingsBy(App.state.engine).get(b.id) || []).some(hasRoom)).length;
  function sayRoom() {
    for (const { el, beds } of roomSaid) { const n = prefs.openings || now.room ? bedsWithRoom(beds) : 0; el.textContent = !n ? '' : slim() ? `${num(n)} with room` : `${plural(n, 'bed')} with room this season`; }
  }
  /** "4 beds, 80 ft each", or the shortest and the longest where they differ; for crates, how many there are. */
  function sizeWords(eng, spaces) {
    if (eng.isCt(spaces[0])) return inCrates(spaces.reduce((n, b) => n + (+eng.capOf(b) || 0), 0));
    const soil = eng.isSoilBed(spaces[0]), one = soil ? 'bed' : eng.isTower(spaces[0]) ? 'tower' : 'space', sizes = [...new Set(spaces.map(b => soil ? +b.l || 0 : +eng.capOf(b) || 0))].sort((a, b) => a - b), unit = soil ? 'ft' : eng.capUnit(spaces[0]);
    const said = sizes.length > 1 ? `${num(sizes[0], 1)} to ${num(sizes[sizes.length - 1], 1)} ${unit}` : `${num(sizes[0], 1)} ${unit}${spaces.length > 1 ? ' each' : ''}`;
    return `${plural(spaces.length, one)}, ${said}`;
  }
  /** A bed's label: its number in line with its first bar; a name in words (a crate's crop, a bank of towers) wraps in small letters. */
  const labelEl = (name, small, attrs = {}) => {
    const words = typeof name !== 'string' || name.length > 4;
    return h('div.np-tl-label' + (words ? '.words' : ''), { ...attrs, title: attrs.title || [typeof name === 'string' ? name : '', small].filter(Boolean).join(', ') }, typeof name === 'string' ? h('b', name) : name, small ? h('small', small) : null);
  };
  const flip = (bag, key) => () => { if (bag[key]) delete bag[key]; else bag[key] = true; savePrefs(); render(); };
  // the crop carried from the library, worked out for this drawing, and how many of the openings it fits are drawn on the page
  let room = null, roomHere = 0;
  function bedRow(body, eng, bed, items, open, label, small, extra) {
    const lanes = lanesFor(items), lane = laneEl(lanes), sel = App.state.sel;
    if (slim()) nameRoom(items, open);
    // an opening is drawn under the bars: ground free before, after or between what is planned
    for (const o of open || []) {
      const fit = room && room.fits.get(o.id), picked = sel && sel.type === 'opening' && sel.id === o.id;
      const draw = () => {
        const x = openEl(eng, o, fit, picked);
        if (x) { lane.prepend(x.el); fitList.push(x.fit); }
        return x;
      };
      if (fit || picked || hasRoom(o)) draw();
      else spots.set(o.id, () => { spots.delete(o.id); const x = draw(); if (x) x.fit(); });
      if (fit) { const a = idx(o.from); roomIn(lane, eng, o, fit, a, idx(o.to) - a + 1, lanes); }
    }
    for (const item of items) { const el = plantingBar(item, item.lane); if (el) lane.append(el); }
    const selBed = pick.row === bed.id, twice = lanes > 1 && eng.isSoilBed(bed) ? twiceIn(eng, items) : '';
    body.append(rowEl('div.np-tl-row' + (selBed ? '.sel' : '') + inOpen(eng, eng.gardenOf(bed)) + (extra && extra.cls || ''), { dataset: { hook: 'tl-space', bed: bed.id, ...(extra && extra.dataset || {}) } }, labelEl(label, small, twice ? { title: twice, dataset: { twice: '', hook: 'tl-twice' } } : {}), lane, !!extra));
  }
  /** Where the words over a bar have to end: at what comes next in the same line, a planting or open ground. Asked at each fitting, as open ground is found after the first drawing. */
  function nameRoom(items, open) {
    const starts = lane => [...items.filter(x => x.lane === lane).map(x => +x.from), ...(lane ? [] : (open || []).filter(hasRoom).map(o => +o.from))];
    for (const x of items) x.next = () => { const after = starts(x.lane).filter(d => d > +x.from); return after.length ? idx(new Date(Math.min(...after))) : null; };
  }
  /** What stands on the same ground on the same days in one bed, in a sentence for its orange tag; '' for none. */
  function twiceIn(eng, items) {
    for (const x of items) {
      const on = x.ghost ? [] : eng.conflicts(x.p, x.r).filter(o => !o.rest && o.p);
      if (on.length) return `Booked twice: ${App.cropLabel(x.p)} and ${App.cropLabel(on[0].p)} stand on the same ground`;
    }
    return '';
  }
  /** One opening: a white pill with a plus, and from when it is open. Where a carried crop fits, the pill is lit and the crop's own bar says the rest. */
  function openEl(eng, o, fit, picked) {
    const s = fit ? { from: o.from, to: o.to } : shownOpen(eng, o);
    if (!s) return null;
    const a = idx(clampDay(s.from)), n = idx(clampDay(s.to)) - a + 1, next = o.before ? `before the ${o.before.r.c.name.toLowerCase()}` : o.after ? `after the ${o.after.r.c.name.toLowerCase()}` : 'open';
    const tries = fit ? [] : s.starts && s.ends ? ['Open all season', 'All season'] : s.starts ? [`Open to ${day(s.to)}`, `To ${day(s.to)}`] : s.ends ? [`Open from ${day(s.from)}`, `From ${day(s.from)}`, ...(slim() ? [day(s.from)] : [])] : [`Open ${day(s.from)} to ${day(s.to)}`, `From ${day(s.from)}`];
    const text = document.createTextNode('');
    const el = h('div.np-tl-open' + (picked ? '.sel' : '') + (fit ? '.fit' : ''), { style: at(a, n), dataset: fit ? { opening: o.id, room: o.id, hook: 'room-opening' } : { opening: o.id, hook: 'tl-opening', ...(beganEarly(a) ? { early: '' } : {}) },
      title: fit ? '' : `Open ${span(o.from, o.to)}: ${num(o.days)} days ${next}. Press to see what fits.`, 'aria-label': `${num(o.days)} days open, ${span(o.from, o.to)}` }, h('span.np-tl-ow', P.icon('plus'), h('span', text)));
    // never cut off: the words in full where the clear part is wide enough, "From Aug 4" where it is not, the plus alone where even that will not fit
    return { el, fit: () => {
      // at rest the year opens in April: what began before it is read from there
      const w = (atFit && a < opensAt() && a + n > opensAt() ? a + n - opensAt() : n) * ppd - 4, label = tries.find(t => measure('open', t) + (slim() ? 0 : OPEN_PAD) <= w) || '';
      if (text.data !== label) text.data = label;
      el.classList.toggle('bare', !label); el.classList.toggle('slim', w < 28);
    } };
  }
  /** What a carried crop would give, in the unit it is sold in: "85 bunches". */
  function roomAmount(eng, t) {
    const F = root.LRFForecast;
    if (!F || !(t.units > 0)) return '';
    return F.amount(t.units, t.unit, F.groupOf(t.r.c, t.unit, (eng.plan.lrfNext || {}).groups));
  }
  const pickWords = r => +r.first === +r.last ? `pick ${day(r.first)}` : r.first.getMonth() === r.last.getMonth() ? `pick ${day(r.first)} to ${r.last.getDate()}` : `pick ${day(r.first)} to ${day(r.last)}`;
  /**
   * The carried crop drawn in an opening it fits: the Timeline's own bar, at the crop's days, on the first day it can go in; and one
   * line of words, beside the bar where the opening has room, under it where the row is tall enough, and otherwise left to the hint.
   */
  function roomIn(lane, eng, o, fit, a0, n0, lanes) {
    const t = fit.t, r = t.r, through = t.through, from = eng.occupancyFrom(t.p, r);
    const bar = barEl({ from, to: through === Infinity ? yearEnd() : through, through, field: r.field, first: r.first, last: r.last, sow: r.sow, lane: 0, color: eng.cropColor(r.c),
      cls: '.np-tl-room', dataset: { room: o.id, hook: 'room-bar' }, tries: namesOf(r.c), pictured: pictureOf(t.p), alt: r.c.name });
    if (!bar) return;
    roomHere++;
    lane.append(bar);
    const amount = roomAmount(eng, t), when = pickWords(r), a = idx(clampDay(from)), z = idx(through === Infinity ? yearEnd() : clampDay(through)) + 1, end = a0 + n0;
    const tall = lanes > 1, b = h('b'), rest = document.createTextNode(''), say = h('div.np-tl-room-say', { dataset: { hook: 'room-words', room: o.id }, hidden: true }, b, rest);
    lane.append(say);
    // a crop started in trays says the day its trays are sown first, where there is room for it
    const sown = r.sow && r.sow < r.field ? `sow ${day(r.sow)} · ` : '', tries = amount ? [...(sown ? [[amount, ` ${sown}${when}`]] : []), [amount, ` ${when}`], [amount, '']] : [['', sown + when], ['', when]];
    let shown = null;
    fitList.push(() => {
      const beside = (end - z) * ppd - 14, under = (end - a) * ppd - 10;
      let pick = null;
      for (const words of tries) {
        const w = measure('room', words[0] + words[1]);
        if (w <= beside) { pick = { words, at: 'beside' }; break; }
        if (tall && w <= under) { pick = { words, at: 'under' }; break; }
      }
      const key = pick ? pick.at + '|' + pick.words.join('') : '';
      if (key === shown) return;
      shown = key;
      say.hidden = !pick;
      if (!pick) return;
      b.textContent = pick.words[0]; rest.data = pick.words[1];
      say.classList.toggle('under', pick.at === 'under');
      say.style.setProperty('--x', pick.at === 'under' ? a : z);
    });
  }
  /** How much of a space is held on each day of the year, in feet or crates. `planted` leaves out ground set to rest. */
  function heldDays(eng, bed, planted) {
    const days = yearDays(), L = +eng.capOf(bed) || 0, mine = new Float64Array(days), there = eng.holders(bed, yearStart(), yearEnd(), null).filter(x => x.p || !planted), shared = there.filter(x => x.p && eng.sharedCrates(x.p));
    // crates that several flowers stand in are held once
    for (const { from, to, n } of eng.cratesInUse(bed, shared.map(x => ({ p: x.p, from: clampDay(x.from), to: x.through === Infinity ? E.addDays(yearEnd(), 1) : E.addDays(clampDay(x.through), 1), len: x.len })))) {
      for (let i = Math.max(0, idx(from)); i < Math.min(days, idx(to)); i++) mine[i] += n;
    }
    for (const x of there) {
      if (shared.includes(x)) continue;
      const f = x.rect, i0 = Math.max(0, idx(clampDay(x.from))), i1 = x.through === Infinity ? days - 1 : Math.min(days - 1, idx(clampDay(x.through)));
      const ft = Math.min(L, f ? Math.max(0, f.a1 - f.a0) * Math.max(0, f.x1 - f.x0) : +x.len || L);
      for (let i = i0; i <= i1; i++) mine[i] += ft;
    }
    return mine;
  }
  /**
   * A garden that is shut: an 8 px band of how full its ground is, week by week (the feet held on each day of the week, over the
   * feet it has, as an amount in ink), and while a crop is carried a green line under the weeks it could start there. What holds
   * the ground is what the openings and the guard rails count (eng.holders): each planting by its footprint, and a bed set to rest.
   */
  function shutBand(head, eng, spaces) {
    const days = yearDays(), feet = spaces.map(b => +eng.capOf(b) || 0), cap = feet.reduce((t, f) => t + f, 0);
    if (!(cap > 0)) return;
    const held = new Float64Array(days);
    spaces.forEach((bed, k) => {
      const L = feet[k], mine = heldDays(eng, bed);
      for (let i = 0; i < days; i++) held[i] += Math.min(L, mine[i]);
    });
    const band = h('div.np-tl-band', { dataset: { hook: 'garden-band' }, 'aria-hidden': 'true' });
    for (let i = 0; i < days;) {
      let j = i; while (j + 1 < days && E.addDays(yearStart(), j + 1).getDay() !== 1) j++;
      let sum = 0; for (let k = i; k <= j; k++) sum += held[k];
      const share = sum / (j - i + 1) / cap, pct = Math.round(share * 100);
      band.append(h('i', { style: { ...at(i, j - i + 1), '--p': share > 0 ? Math.round(12 + 70 * share) + '%' : '0%' }, title: `Week of ${day(E.addDays(yearStart(), i))}: ${pct}% of its ground held` }));
      i = j + 1;
    }
    if (room) {
      const ids = new Set(spaces.map(b => b.id)), here = [...room.fits.values()].filter(f => ids.has(f.o.bed.id));
      for (const f of here) { const s0 = idx(clampDay(f.t.earliest)), s1 = idx(clampDay(f.t.latest || f.t.earliest)); band.append(h('b', { style: at(s0, s1 - s0 + 1), dataset: { hook: 'band-start' } })); }
      if (here.length) head.querySelector('small').append(' · ', h('b.np-tl-fits', { dataset: { hook: 'band-fits' } }, `${plainCrop(room.crop.name)} fits ${num(here.length)}`));
    }
    head.classList.add('banded');
    head.append(band);
  }

  /** A bank of towers: one row, the towers that are planted alike drawn as one bar, until it is opened to single towers. */
  function bankRows(body, eng, group, key) {
    const { garden, spaces, count } = group, alone = now.alone === key, opened = alone || !!prefs.open[key];
    if (!alone) body.append(groupHead(garden.name, `${sizeWords(eng, spaces)}${opened ? '' : ', as one row'}`, { open: () => standAlone(key), title: `${garden.name} alone, every tower on a row of its own. ${plural(count, 'planting')}.`,
      fold: { shut: !opened, press: flip(prefs.open, key), title: opened ? 'Show the bank as one row' : 'Show every tower on a row of its own' } }));
    if (opened) { for (const bed of spaces) bedRow(body, eng, bed, itemsOf(eng, bed), null, String(bed.bed), `Tower ${bed.bed}, ${num(eng.capOf(bed))} ${eng.capUnit(bed)}`); return; }
    const merged = new Map();
    for (const bed of spaces) for (const item of itemsOf(eng, bed)) {
      const k = [item.p.cropId, item.p.varietyId || '', item.from, item.to, item.ghost ? 'ghost' : '', item.r.failed ? 'failed' : ''].join('|');   // a failed tower is summed apart, even where it ends the day a healthy one does
      if (!merged.has(k)) merged.set(k, { key: key + '|' + k, from: item.from, to: item.to, list: [] });
      merged.get(k).list.push(item);
    }
    const list = [...merged.values()], lanes = lanesFor(list), lane = laneEl(lanes);
    for (const g of list) {
      const c = g.list[0].r.c, n = g.list.length, towers = g.list.map(x => x.bed.bed).sort(natural);
      const el = summaryBar(g, g.lane, { tries: namesOf(c, n > 1 ? `× ${num(n)}` : ''), pictured: pictureOf(g.list[0].p),
        title: `${App.cropLabel(g.list[0].p)} · ${plural(n, 'tower')} (${towers.join(', ')}) · in ${day(g.list[0].r.field)} · harvest ${span(g.list[0].r.first, g.list[0].r.last)}. Click to open the bank.` });
      if (el) lane.append(el);
    }
    body.append(rowEl('div.np-tl-row.np-tl-bank' + inOpen(eng, garden), { dataset: { fold: key } }, labelEl('All towers', plural(spaces.reduce((s, b) => s + eng.capOf(b), 0), 'site'), { title: 'Show every tower on a row of its own' }), lane, true));
  }

  const inCrates = n => plural(n, 'crate');
  /** Over a space's crops, how many of its crates stand planted: one hill through the year, the most in each week, with the fullest week in words. */
  function crateHill(eng, bed) {
    const days = yearDays(), cap = +eng.capOf(bed) || 0, held = heldDays(eng, bed, true), weeks = [];
    for (let i = 0; i < days; i += 7) weeks.push(Math.max(...held.subarray(i, Math.min(days, i + 7))));
    const most = Math.max(...weeks);
    if (!(most > 0)) return null;
    // a full space reaches four fifths of the way up, so that its dot has room
    const high = v => 100 - 80 * v / Math.max(cap, most), mid = i => Math.min(days, i * 7 + 3.5), at0 = weeks.indexOf(most), id = `tlHill-${bed.id}`;
    let line = `M0 ${high(weeks[0])}L${mid(0)} ${high(weeks[0])}`;
    for (let i = 1; i < weeks.length; i++) { const half = (mid(i - 1) + mid(i)) / 2; line += `C${half} ${high(weeks[i - 1])} ${half} ${high(weeks[i])} ${mid(i)} ${high(weeks[i])}`; }
    line += `L${days} ${high(weeks[weeks.length - 1])}`;
    const make = (tag, attrs, ...inside) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); el.append(...inside); return el; };
    // its words stand under the dot, moved in from the edge of what the page shows of the year
    const words = [num(most), ` of ${num(cap)} planted${slim() ? '' : ', the fullest week'}`], say = h('span', h('b', words[0]), words[1]);
    fitList.push(() => { const w = wide(words), lo = atFit ? opensAt() * ppd : 0, hi = atFit ? lo + laneRoom() : days * ppd; say.style.left = Math.max(lo + 8, Math.min(hi - w - 8, mid(at0) * ppd - w / 2)) + 'px'; });
    return h('div.np-tl-hill', { dataset: { hook: 'crate-hill' }, title: `Week of ${day(E.addDays(yearStart(), at0 * 7))}: ${num(most)} of ${inCrates(cap)} planted, the most this year` },
      make('svg', { viewBox: `0 0 ${days} 100`, preserveAspectRatio: 'none', 'aria-hidden': 'true' },
        make('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, make('stop', { offset: 0 }), make('stop', { offset: 1 })),
        make('path', { d: `${line}V100H0Z`, fill: `url(#${id})` }), make('path', { d: line, 'vector-effect': 'non-scaling-stroke' })),
      h('i', { style: { ...at(mid(at0)), top: high(most) + '%' } }), say);
  }
  /** A space of crates with many plantings: one row per crop, each sowing drawn as one bar, until the crop is opened. */
  function crateRows(body, eng, bed, items) {
    const top = laneEl(0), hill = crateHill(eng, bed);
    if (hill) { top.append(hill); top.style.height = '88px'; }
    body.append(rowEl('div.np-tl-row.np-tl-space.np-tl-ct' + inOpen(eng, eng.gardenOf(bed)), { dataset: { bed: bed.id } }, labelEl(String(bed.bed), inCrates(+eng.capOf(bed) || 0)), top, true));
    const byCrop = new Map();
    for (const item of items) { if (!byCrop.has(item.p.cropId)) byCrop.set(item.p.cropId, []); byCrop.get(item.p.cropId).push(item); }
    const crops = [...byCrop.keys()].sort((a, b) => natural((eng.crop(a) || {}).name, (eng.crop(b) || {}).name)), together = list => eng.lengthTogether(bed, list.map(x => ({ p: x.p, len: x.r.len })));
    for (const cropId of crops) {
      const list = byCrop.get(cropId), key = `crop:${bed.id}:${cropId}`, opened = !!prefs.open[key], name = plainCrop((eng.crop(cropId) || {}).name) || 'Crop', hue = hueOf(list[0].color);
      const label = h('button.np-tl-fold', { type: 'button', 'aria-expanded': String(opened), title: opened ? 'Show each sowing as one bar' : 'Show every planting', onclick: flip(prefs.open, key) }, h('b', name), P.icon(opened ? 'up' : 'down'));
      const row = () => { body.lastChild.style.cssText += ';' + hue; };
      if (opened) { bedRow(body, eng, bed, list, null, label, plural(list.length, 'planting'), { cls: '.np-tl-crop', dataset: { crop: cropId } }); row(); continue; }
      const merged = new Map();
      for (const item of list) { const k = String(item.from) + (item.ghost ? '|ghost' : '') + (item.r.failed ? '|failed' : ''); if (!merged.has(k)) merged.set(k, { key: key + '|' + k, from: item.from, to: 0, list: [] }); const g = merged.get(k); g.list.push(item); g.to = Math.max(g.to, item.to); }
      const groups = [...merged.values()], lanes = lanesFor(groups), lane = laneEl(lanes);
      for (const g of groups) {
        const n = g.list.length, crates = inCrates(together(g.list)), names = [...new Set(g.list.map(x => x.r.c.vname).filter(Boolean))], rest = k => names.length > k ? ` +${num(names.length - k)}` : '';
        // its crates, then its varieties: all of them, or the first two, or the first, and how many more; the crates are the last to go
        const tries = [...new Set([names.length, 2, 1].filter(k => k && k <= names.length))].map(k => [crates, ` ${names.slice(0, k).join(', ')}${rest(k)}`]).concat([[crates, '']], slim() ? [[num(together(g.list)), '']] : []);
        // on a phone the words over a bar with nothing after it end where the page does
        if (slim() && atFit) { const after = g.next, end = idx(new Date(App.planYear(), 9, 31)) + 1; g.next = () => { const x = after(); return x == null && idx(clampDay(g.from)) < end ? end - 6 / ppd : x; }; }
        let el;
        if (n === 1) el = plantingBar({ ...g.list[0], next: g.next, tries }, g.lane);
        else {
          const pics = [...new Map(g.list.map(x => [x.p.varietyId || x.p.cropId, pictureOf(x.p)])).values()].filter(Boolean).slice(0, 3);
          el = summaryBar(g, g.lane, { tries, pictured: pics[0] || null, more: pics.slice(1),
            title: `${name} · ${plural(n, 'planting')} in ${crates}${names.length ? ` · ${names.slice(0, 6).join(', ')}${names.length > 6 ? ` and ${num(names.length - 6)} more` : ''}` : ''} · in ${day(new Date(g.from))}. Click to open ${name.toLowerCase()} to its plantings.` });
        }
        if (el) lane.append(el);
      }
      const planned = list.filter(x => !x.ghost && !x.r.failed), sowings = new Set(planned.map(x => x.from)).size;
      body.append(rowEl('div.np-tl-row.np-tl-crop' + inOpen(eng, eng.gardenOf(bed)), { dataset: { bed: bed.id, crop: cropId, fold: key } }, labelEl(label, planned.length ? `${inCrates(together(planned))}\nin ${plural(sowings, 'sowing')}` : list.some(x => x.r.failed) ? 'Failed' : 'Not added yet'), lane, true));
      row();
    }
  }

  /** Live trays: one strip, the most trays standing in each week, until it is opened to a row per crop. */
  function trayRows(body, eng, group, key) {
    const { garden, spaces, count } = group, opened = !!prefs.open[key];
    const say = opened ? 'Show the trays as one strip' : 'Show a row for each tray crop';
    body.append(groupHead(garden.name, `live trays, ${plural(count, 'batch', 'batches')}`, { open: flip(prefs.open, key), title: say, fold: { shut: !opened, press: flip(prefs.open, key), title: say } }));
    for (const bed of spaces) {
      const items = itemsOf(eng, bed), days = yearDays(), load = new Float64Array(days), y0 = +yearStart(), y1 = +yearEnd();
      for (const item of items) { const a = Math.max(0, idx(new Date(Math.max(item.from, y0)))), b = Math.min(days - 1, idx(new Date(Math.min(item.to, y1)))); for (let i = a; i <= b; i++) load[i] += item.r.len || 0; }
      const lane = laneEl(1), peak = Math.max(0, ...load), crops = new Set(items.map(x => x.p.cropId)).size;
      for (let i = 0; i < days;) {
        // a week runs Monday to Sunday; the year's first and last weeks may be short
        let j = i; while (j + 1 < days && E.addDays(yearStart(), j + 1).getDay() !== 1) j++;
        let most = 0; for (let k = i; k <= j; k++) most = Math.max(most, load[k]);
        if (most > 0) {
          const text = document.createTextNode(''), words = num(most), n = j - i + 1;
          const cell = h('div.np-tl-cell', { style: { ...at(i, n), '--p': Math.round(14 + 46 * most / peak) + '%' }, title: `Week of ${day(E.addDays(yearStart(), i))}: up to ${plural(most, 'live tray')} on the benches` }, text);
          fitList.push(() => { const label = measure('cell', words) + CELL_PAD <= n * ppd - 1 ? words : ''; if (text.data !== label) text.data = label; });
          lane.append(cell);
        }
        i = j + 1;
      }
      body.append(rowEl('div.np-tl-row.np-tl-pool.np-tl-strip', { dataset: { bed: bed.id, pool: '' }, title: 'Trays standing on the benches each week. Planned from weekly demand under Live trays, in the Nursery view.' },
        labelEl('Live trays', items.length ? `${plural(crops, 'crop')}, most ${num(peak)} at once` : 'no weekly demand yet'), lane, true));
      if (!opened) continue;
      // the benches are not one place, so each tray crop gets a row: each bar is a batch from sowing to ready, labelled with its trays
      const byCrop = new Map();
      for (const item of items) { const list = byCrop.get(item.p.cropId) || []; list.push(item); byCrop.set(item.p.cropId, list); }
      const names = [...byCrop.keys()].sort((a, b) => root.LRFTrays.short((eng.crop(a) || {}).name).localeCompare(root.LRFTrays.short((eng.crop(b) || {}).name)));
      for (const cropId of names) {
        const list = byCrop.get(cropId), lanes = lanesFor(list), row = laneEl(lanes);
        for (const item of list) { const el = plantingBar(item, item.lane, true); if (el) row.append(el); }
        body.append(rowEl('div.np-tl-row.np-tl-pool', { dataset: { bed: bed.id, pool: cropId }, title: 'Planned from weekly demand under Live trays, in the Nursery view' },
          labelEl(root.LRFTrays.short((eng.crop(cropId) || {}).name) || 'Trays', `${num(list.reduce((n, x) => n + x.r.len, 0))} trays`), row, true));
      }
    }
  }

  /**
   * Plantings with no bed yet, on a row of their own at the top: each on its own date, to be dragged down onto a row. Their days are
   * read off a space like the ones they are headed for. What the series tool would send here is drawn with them, as ghosts.
   */
  function waitRows(body, eng, ghosts) {
    const Ahead = root.LRFSuccession, list = App.waiting(), soon = (ghosts && ghosts.held) || [];
    if (!Ahead || (!list.length && !soon.length)) return;
    const sel = App.state.sel, items = [];
    for (const [w, ghost] of [...list.map(w => [w, false]), ...soon.map(w => [w, true])]) {
      const a = Ahead.about(eng, w), date = E.s2d(w.date), c = eng.crop(w.cropId) || { name: 'Crop' };
      // one that cannot be worked out anywhere still shows, as a week from its date
      const x = a ? { r: a.r, from: +a.from, to: a.through === Infinity ? Infinity : +a.through } : { r: { c, field: date, first: E.addDays(date, 7), last: E.addDays(date, 6), sow: null }, from: +date, to: +E.addDays(date, 6) };
      items.push({ w, ghost, ...x });
    }
    const lanes = lanesFor(items), lane = laneEl(lanes);
    for (const x of items) {
      const { w, r } = x, color = eng.cropColor(r.c), through = x.to === Infinity ? Infinity : new Date(x.to), label = App.cropLabel(w), nth = w.wait && w.wait.of > 1 ? ` · ${num(w.wait.k)} of ${num(w.wait.of)}` : '';
      const el = barEl({ from: new Date(x.from), to: through === Infinity ? yearEnd() : through, through, field: r.field, first: r.first, last: r.last, sow: r.sow, lane: x.lane, next: x.next, color,
        cls: x.ghost ? '.np-tl-ghost-bar' : sel && sel.type === 'waiting' && sel.id === w.id ? '.sel' : '', dataset: x.ghost ? { ghost: w.id } : { waiting: w.id }, tries: namesOf(r.c), pictured: pictureOf(w), alt: r.c.name,
        title: x.ghost ? `Not added yet: ${label} would wait to be placed, for ${day(r.field)}` : `${label}${nth} · goes in ${day(r.field)} · no bed yet. Drag it onto a row; it keeps its date.` });
      if (el) lane.append(el);
    }
    const n = list.length;
    body.append(h('div.np-tl-section.np-tl-waithead', { dataset: { section: 'waiting' }, title: 'Not in a bed yet, so not in the forecast, seed or sowing lists.' },
      h('div', h('h3', 'To place'), h('small', n ? `${plural(n, 'planting')} with no bed yet, counted nowhere until placed. Drag one onto a row.` : 'what the succession would leave to place'))));
    body.append(rowEl('div.np-tl-row.np-tl-wait', { dataset: { wait: '' } }, labelEl('No bed yet', 'drag onto a row', { title: 'Plantings waiting for a space. Drag one onto a row to place it.' }), lane, true));
  }

  const selKeyOf = (sel, p) => (sel ? `${sel.type}|${sel.id || ''}|${p.row || ''}|${p.bar || ''}|${p.bed || ''}` : '');
  function applyScaleStyle() {
    const inner = $('tlInner'), tier = tierOf(ppd);
    if (ppd !== lastPpd) {
      lastPpd = ppd;
      inner.style.setProperty('--ppd', ppd);
    }
    if (tier !== lastTier) {
      lastTier = tier;
      inner.dataset.tier = tier;
      drawHeadRow();
    }
    drawRules(tier);
    inner.toggleAttribute('data-fits', !slim() && yearDays() - laneRoom() / ppd <= opensAt() + 0.5);   // the chart can't be slid past April 1, so only what began before then has to hold its name in sight
    const out = $('tlZoomOut'), more = $('tlZoomIn');
    if (out) { out.disabled = ppd <= leastPpd() + 1e-6; more.disabled = ppd >= mostPpd() - 1e-6; }
  }
  /** Set the initial scale (or refit on a new year) while #tlBody is empty so bars mount once at the final --ppd. */
  function preSize(yearChanged) {
    if (sized && !(yearChanged && atFit)) return;
    const w = $('tlScroll').clientWidth;
    if (!w) return;
    ppd = sized || !prefs.ppd ? fitPpd() : Math.min(mostPpd(), Math.max(leastPpd(), prefs.ppd));
    atFit = sized || !prefs.ppd;
    if (!sized) firstScroll = true;
    sized = true; lastScrollW = w;
    applyScaleStyle();
  }
  /** How tall a bar and a row are, and how wide the column of names: a garden alone has the room, the whole farm is close; towers and crates have names, not numbers. */
  function steps() {
    const alone = !!now.alone, filter = filterNow(), words = filter === 'tower' || filter === 'crate',
      next = slim() ? [words || /^(crate|trays)/.test(now.alone) ? 96 : 40, 24, 24] : [alone && !/^(crate|trays)/.test(now.alone) ? 64 : words ? 140 : 72, alone ? 32 : filter === 'crate' ? 28 : 24, alone || filter === 'crate' ? 5 : 3];
    if (next[0] === labelW && next[1] === barH && next[2] === lanePad && $('tlInner').style.getPropertyValue('--ll')) return;
    if (next[1] !== barH) forgetFonts();
    const left = sized ? $('tlScroll').scrollLeft / ppd : 0, sameLabel = next[0] === labelW;
    [labelW, barH, lanePad] = next; lanePitch = barH + (slim() ? 24 : 3);
    const inner = $('tlInner');
    inner.dataset.alone = String(alone);
    for (const [name, v] of [['--ll', labelW], ['--hb', barH], ['--pitch', lanePitch], ['--pad', lanePad]]) inner.style.setProperty(name, v + 'px');
    if (sized && atFit && !sameLabel) { ppd = fitPpd(); applyScaleStyle(); $('tlScroll').scrollLeft = left * ppd; }
  }

  function render() {
    if (!App.state.ready || App.state.view !== 'timeline') { dirty = true; return; }
    draw($('tlScroll').scrollTop);
  }
  /** The rows drawn afresh, with the page as far down as it was: while they are away it is short, and the browser takes it to the top. */
  function draw(top) {
    dirty = false; fitList = []; sums.clear(); thumbCache.clear(); hideHint(); pick = pickOf(); roomSaid = []; spots = new Map();
    const eng = App.state.engine, plan = App.state.plan, shows = App.shows(eng);   // Towers or Crates and containers off: their rows are not drawn; nothing is left out of the plan
    const gardens = [...plan.gardens].filter(g => g.active !== false && shows.garden(g)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(String(b.name)));
    const sections = new Map(SECTIONS.map(s => [s, []]));
    counts = { all: 0 };
    for (const garden of gardens) {
      const parts = new Map();
      for (const bed of plan.beds.filter(b => b.gardenId === garden.id && b.active !== false && shows.bed(b) && !benchRow(eng, b)).sort((a, b) => natural(a.bed, b.bed))) { const s = sectionOf(eng, bed, garden); if (!parts.has(s)) parts.set(s, []); parts.get(s).push(bed); }
      for (const [s, spaces] of parts) {
        const count = spaces.reduce((n, b) => n + eng.plantingsIn(b.id).length, 0);
        counts[s] = (counts[s] || 0) + count; counts.all += count;
        sections.get(s).push({ garden, spaces, count });
      }
    }
    const filter = filterNow(), all = filter === 'all';
    drawn = (all ? SECTIONS : [filter]).flatMap(s => sections.get(s).map(group => ({ s, key: `${s}:${group.garden.id}`, ...group })));
    if (now.alone && !drawn.some(x => x.key === now.alone)) now.alone = '';
    steps();
    const host = clear($('tlBody')), body = document.createDocumentFragment();
    // the openings: all of them while Openings is on; while a crop is carried, the ones it fits whether or not
    room = roomFor(eng); roomHere = 0;
    const open = new Map();
    for (const [id, list] of openingsBy(eng)) { const shown = prefs.openings || now.room ? list : room ? list.filter(o => room.fits.has(o.id)) : []; if (shown.length) open.set(id, shown); }
    host.classList.toggle('room', !!room); host.classList.toggle('sowing', prefs.sowing);
    const ghosts = root.LRFSuccessions ? root.LRFSuccessions.ghosts() : null;
    ghostBy = new Map();
    for (const x of (ghosts && ghosts.placed) || []) { if (!ghostBy.has(x.bed.id)) ghostBy.set(x.bed.id, []); ghostBy.get(x.bed.id).push({ p: x.p, r: x.r, ghost: true }); }
    const yearChanged = headYear !== App.planYear();
    drawHead();
    waitRows(body, eng, ghosts);
    preSize(yearChanged);
    if (sized) applyScaleStyle();   // a new year's head has no rules yet, and a scale that stays put draws none by itself
    if (now.room) findOpen(true);
    const keep = bed => !now.room || (openingsBy(eng).get(bed.id) || []).some(hasRoom), alone = now.alone;
    let last = body.firstChild ? 'waiting' : '';
    for (const { s, key, garden, spaces, count } of drawn) {
      if (alone ? key !== alone : now.room && !spaces.some(keep)) continue;
      const group = { garden, spaces: spaces.filter(keep), count };
      // the kind of ground on top is said in the corner over the names, so only the next kinds have a line of their own
      if (all && !alone && s !== last && last) body.append(h('div.np-tl-section', { dataset: { section: s } }, h('div', h('h3', SECTION_NAME[s]))));
      last = s;
      if (s === 'trays') { trayRows(body, eng, group, key); continue; }
      if (s === 'tower') { bankRows(body, eng, group, key); continue; }
      const shut = !alone && !!prefs.shut[key];
      if (!alone) {
        const head = groupHead(garden.name, sizeWords(eng, spaces), { open: () => standAlone(key), title: `${garden.name} alone. ${plural(count, 'planting')}.`, beds: s === 'crate' ? null : spaces,
          fold: { shut, press: flip(prefs.shut, key), title: shut ? `Show the beds of ${garden.name}` : `Shut ${garden.name} to one line` } });
        body.append(head);
        if (shut) { if (s === 'field' || s === 'cover') shutBand(head, eng, spaces); continue; }
      }
      for (const bed of group.spaces) {
        const items = itemsOf(eng, bed);
        if (eng.isCt(bed)) { for (const [id, color] of crateColors(eng, items)) crateColor.set(`${bed.id}|${id}`, color); for (const x of items) x.color = colorIn(eng, bed.id, x.r.c); }
        if (eng.isCt(bed) && items.length > CROWDED && new Set(items.map(x => x.p.cropId)).size > 1) { crateRows(body, eng, bed, items); continue; }
        bedRow(body, eng, bed, items, open.get(bed.id), String(bed.bed), eng.isSoilBed(bed) ? `${num(bed.l, 1)} ft` : `${num(eng.capOf(bed))} ${eng.capUnit(bed)}`, eng.isCt(bed) ? { cls: '.np-tl-ct' } : null);
      }
    }
    if (!last || (last === 'waiting' && !drawn.length)) body.append(nothing(filter));
    $('tlInner').toggleAttribute('data-none', !last);
    corner(true);
    sayRoom();
    drawHeadRow();
    primeFonts(room ? ['name', 'bar', 'open', 'cell', 'room'] : ['name', 'bar', 'open', 'cell']);
    refit();
    host.append(body);
    if (top) { $('tlScroll').scrollTop = top; corner(); }
    drawnSelKey = selKeyOf(App.state.sel, pick);
    cursor();
    if (root.LRFTimelineCard) root.LRFTimelineCard.draw();
    findOpen();
  }
  /** Why there is nothing to see, in one sentence, with the one key that puts it right. */
  function nothing(filter) {
    const [say, words, press] = !drawn.length && filter === 'all' ? ['No garden or bed is drawn yet, so there is nothing to plan the season on.', 'Make a garden', () => root.LRFGardenMaker.open()]
      : now.room ? ['No bed has room this season for a crop on your list.', 'Show every bed', () => { now.room = false; render(); }]
        : [`This plan has no ${SECTION_NAME[filter].toLowerCase()}.`, 'Whole farm', () => setFilter('all')];
    return h('div.np-tl-none', { dataset: { hook: 'tl-none' } }, h('p', say), P.key(words, press, { look: 'go' }));
  }
  // the gardens of this drawing in their order, and how many plantings each kind of ground has
  let drawn = [], counts = { all: 0 };
  /** One garden alone, its beds taller, or the whole farm again. */
  function standAlone(key) {
    const was = now.alone;
    now.alone = key;
    render();
    const scroll = $('tlScroll');
    if (key) { scroll.scrollTop = 0; return; }
    const at = drawn.findIndex(x => x.key === was), head = at >= 0 && document.querySelectorAll('#tlBody .np-tl-group')[at];
    if (head) scroll.scrollTop = head.offsetTop;
  }
  /** What stands over the names: the kind of ground on top, which changes as the page is scrolled; for a garden alone, what its rows are. */
  let cornerSays = '';
  function corner(fresh) {
    const top = $('tlScroll').scrollTop + 8, heads = document.querySelectorAll('#tlBody .np-tl-section'), first = drawn[0];
    let says = now.alone ? { tower: 'Tower', crate: 'Crop', trays: 'Crop' }[now.alone.split(':')[0]] || 'Bed' : App.waiting().length ? '' : first ? SECTION_NAME[first.s] : '';
    if (!now.alone && !fresh) for (const el of heads) if (el.offsetTop <= top && el.dataset.section !== 'waiting') says = SECTION_NAME[el.dataset.section];
    says = says.split(' ')[0] === 'Crates' ? 'Crates' : says;
    if (says !== cornerSays) $('tlCorner').textContent = cornerSays = says;
  }

  // ── the head: Plan and its pages, which part of the farm, and what is done to the page ──
  const GONE = ['season', 'sowing', 'library', 'words', 'seg', 'name'];   // what leaves the head where it has no room, whole and in this order; the menu under Months has it then
  const wideOpen = () => BIG.matches;
  function setSowing(on) { prefs.sowing = on; savePrefs(); render(); }
  const libraryOn = () => !document.body.hasAttribute('data-lib-shut');
  const setLibrary = on => { if (on) root.LRFPanels.openLibrary(); else root.LRFPanels.setLibraryShut(true); };
  function setRoom(on) { now.room = on; if (!on || !now.alone) $('tlScroll').scrollTop = 0; render(); }
  function setStrip(on) { prefs.strip = on; savePrefs(); showStrip(); drawHeadRow(); }
  const showStrip = () => document.body.toggleAttribute('data-tl-strip', prefs.strip);
  function toDay(value) {
    App.setDate(E.s2d(value));
    const scroll = $('tlScroll'), x = xOf(App.state.date);
    if (x < scroll.scrollLeft || x > scroll.scrollLeft + laneRoom() - 40) scroll.scrollLeft = Math.max(0, x - laneRoom() / 3);
  }
  /** The one calendar, for the page's own day. */
  function askDay(anchor) {
    const y = App.planYear();
    root.LRFCard.pickDay(anchor, { title: 'Go to a day', value: E.d2s(App.state.date), min: `${y}-01-01`, max: `${y}-12-31`, says: v => [h('p', h('b', UI.dayLong(E.s2d(v))))], pick: v => { now.menu = false; toDay(v); drawHeadRow(); } });
  }
  const presetPpd = { months: fitPpd, weeks: weeksPpd, days: daysPpd };
  function setTier(id) {
    const scroll = $('tlScroll');
    if (id === 'months') { setScale(fitPpd()); scroll.scrollLeft = opensAt() * ppd; return; }
    const x = xOf(App.state.date) - scroll.scrollLeft, seen = x >= 0 && x <= laneRoom();
    setScale(presetPpd[id](), scroll.getBoundingClientRect().left + labelW + (seen ? x : laneRoom() / 3));
  }
  function tiers() {
    const el = P.segment('Show by', TIERS, tierOf(ppd), setTier);
    el.dataset.hook = 'tl-by';
    [...el.children].forEach((b, i) => Object.assign(b.dataset, { tlZoom: TIERS[i][0], key: 'by-' + TIERS[i][0], hook: 'tl-by-choice' }));
    return el;
  }
  const leaves = (what, key) => { key.dataset.for = what; return key; };
  /** A key's hook for the checks, and the name the head finds it again by when it is drawn anew under the grower's finger. */
  const said = (key, data, title) => { Object.assign(key.dataset, data, { key: data.hook }); if (title) key.title = title; return key; };
  /** What the Months key opens: the scale, the day, and what is not needed at every glance. */
  function menuEl() {
    const step = (id, data, sign, label, by) => { const k = said(P.key('', () => setScale(ppd * by), { icon: sign, label }), data); k.id = id; return k; };
    const line = (data, words, note, press, on) => said(h('button', { type: 'button', 'aria-pressed': on == null ? null : String(!!on), onclick: press }, h('b', words), h('small', note)), data);
    const swatch = (cls, words) => h('li', h('i.' + cls), words);
    return h('div.np-tl-menu', { role: 'group', 'aria-label': 'The page', dataset: { hook: 'tl-menu' } },
      h('div.np-tl-scale-row', tiers(), step('tlZoomOut', { hook: 'tl-zoom-out' }, 'minus', 'Zoom out', 1 / 1.5), step('tlZoomIn', { hook: 'tl-zoom-in' }, 'plus', 'Zoom in', 1.5)),
      h('div.np-tl-only', { dataset: { for: 'seg' } }, filterSeg()),
      line({ hook: 'tl-day' }, 'Go to a day', day(App.state.date), e => askDay(e.currentTarget)),
      h('div.np-tl-only', { dataset: { for: 'sowing' } }, line({ hook: 'tl-sowing' }, 'Sowing days', 'A line from the day its trays are sown', () => setSowing(!prefs.sowing), prefs.sowing)),
      h('div.np-tl-only', { dataset: { for: 'library' } }, line({ hook: 'tl-library' }, 'Crop library', 'Drag a crop onto a bed', () => setLibrary(!libraryOn()), libraryOn())),
      line({ hook: 'openings-open' }, 'List of open ground', 'Every opening on the farm, and what fits', () => { now.menu = false; drawHeadRow(); root.LRFOpenings.open({ cropId: '' }); }),
      line({ hook: 'tl-openings' }, 'Open ground on the chart', 'Where a whole bed has room', () => { prefs.openings = !prefs.openings; savePrefs(); render(); }, prefs.openings),
      onPhone() ? null : line({ hook: 'tl-strip' }, 'Season strip', 'How full the farm is, play the season, its dates', () => setStrip(!prefs.strip), prefs.strip),
      onPhone() ? null : line({ hook: 'card-try' }, 'Floating card', 'Off, what you pick opens in a side panel', () => { root.LRFCard.turn(!root.LRFCard.on()); drawHeadRow(); }, root.LRFCard.on()),
      h('ul.np-tl-key', { 'aria-label': 'What the chart shows' }, swatch('k-grow', 'growing'), swatch('k-pick', 'picked'), swatch('k-sow', 'in trays'), swatch('k-open', 'open ground'), swatch('k-watch', 'a day to check'), swatch('k-twice', 'bed booked twice')),
      h('p.np-mut', slim() ? 'Slide the chart with a finger, up or sideways. January to March stand at its left.' : 'Drag a bar to move it. Hold empty chart to slide it; Ctrl and the wheel change the scale.'));
  }
  function filterSeg() {
    const list = filtersOn(), el = P.segment('Which growing spaces to show', list, filterNow(), setFilter);
    [...el.children].forEach((b, i) => { const id = list[i][0]; Object.assign(b.dataset, { tlFilter: id, key: 'filter-' + id, hook: 'tl-filter' }); b.title = `${id === 'all' ? 'Every growing space' : `Only ${SECTION_NAME[id].toLowerCase()}`}, ${plural(counts[id] || 0, 'planting')}`; });
    return el;
  }
  function drawHeadRow() {
    const host = $('tlHead');
    if (!host || !App.state.ready || App.state.view !== 'timeline') return;
    const had = document.activeElement && document.activeElement.closest('#tlHead, #tlFoot') ? document.activeElement.dataset.key : '', one = now.alone && drawn.find(x => x.key === now.alone);
    let place = filterSeg();
    if (one) {
      const at = drawn.indexOf(one), go = by => standAlone(drawn[at + by].key);
      place = h('div.np-tl-one', said(P.key('Whole farm', () => standAlone(''), { icon: 'left', look: 'white' }), { hook: 'tl-whole' }), h('h2', { 'data-own': true, dataset: { hook: 'tl-alone' } }, one.garden.name),
        said(P.key('', () => go(-1), { icon: 'up', look: 'white', label: at > 0 ? `The garden before, ${drawn[at - 1].garden.name}` : 'The garden before', shut: at <= 0 }), { hook: 'tl-before' }),
        said(P.key('', () => go(1), { icon: 'down', look: 'white', label: at < drawn.length - 1 ? `The next garden, ${drawn[at + 1].garden.name}` : 'The next garden', shut: at >= drawn.length - 1 }), { hook: 'tl-after' }));
    }
    const beds = (one ? [one] : drawn).filter(x => x.s === 'field' || x.s === 'cover').flatMap(x => x.spaces), n = openWork.done ? bedsWithRoom(beds) : 0;
    const ground = beds.length ? said(P.key(['Open ground', n ? h('span.np-tl-n', `${plural(n, 'bed')}`, h('span', { dataset: { for: 'season' } }, ' this season')) : null], () => setRoom(!now.room), { look: 'white', on: now.room }), { hook: 'tl-room' }, 'Only the beds with room for a crop on your list') : null;
    const tier = TIERS.find(t => t[0] === tierOf(ppd))[1], big = wideOpen() || slim();
    const scale = said(P.key(big ? '' : [tier, P.icon('down')], () => { now.menu = !now.menu; drawHeadRow(); }, { look: 'white', label: big ? 'More' : null, icon: big ? 'more' : null }), { hook: 'tl-menu-key' }, 'The scale, a day to go to, and more');
    scale.setAttribute('aria-expanded', String(now.menu));
    const sowing = () => leaves('sowing', said(P.key('Sowing days', () => setSowing(!prefs.sowing), { look: 'white', on: prefs.sowing }), { hook: 'tl-sowing' }, 'A line from the day its trays are sown to the day it goes in the bed'));
    const foot = $('tlFoot'), menu = () => h('div.np-print', scale, now.menu ? menuEl() : null);
    foot.replaceChildren(...(slim() && !room ? [ground, sowing()].filter(Boolean) : []));
    if (slim()) {
      const head = one && !room ? P.phoneHead(UI.own(one.garden.name), { note: n ? `${num(n)} with room` : null, back: () => standAlone(''), keys: [...place.children].slice(2) })
        : onPhone() ? P.phoneHead('Timeline', { keys: [room ? roomLine() : menu()] })
          : P.head('Plan', { tabs: P.pagesOf('timeline'), view: 'timeline', open: v => root.LRFSowView.openPage(v), keys: [room ? roomLine() : menu()] });
      head.dataset.gone = GONE.join(' ');   // what has no room in a phone's head stands in its menu
      host.replaceChildren(head);
      if (had) refocus(had);
      return;
    }
    const keys = room ? null : [
      sowing(),
      leaves('library', said(P.key('Crop library', () => setLibrary(!libraryOn()), { look: 'white', on: libraryOn() }), { hook: 'tl-library' }, 'Your crops at the left, to drag onto a bed')),
      big ? tiers() : null, menu(), ground];
    const head = P.head('Plan', { tabs: P.pagesOf('timeline'), view: 'timeline', open: v => root.LRFSowView.openPage(v), keys: keys || [roomLine()] });
    head.querySelector('nav').after(place);
    host.replaceChildren(head);
    fitHead(head);
    if (had) refocus(had);
  }
  /** The head is drawn anew at a press: the key that was pressed keeps the keyboard, the one in the menu where the head has no room for its twin. With the menu shut, the menu's key has it. */
  function refocus(key) {
    const seen = name => [...document.querySelectorAll(`:is(#tlHead, #tlFoot) [data-key="${CSS.escape(name)}"]`)].find(el => el.offsetParent !== null), again = seen(key) || seen('tl-menu-key');
    if (again) again.focus({ preventScroll: true });
  }
  /** Where the head has no room, one whole thing after another leaves it. */
  function fitHead(head) {
    const gone = [];
    head.dataset.gone = '';
    for (const what of GONE) {
      if (head.scrollWidth <= head.clientWidth + 1) break;
      gone.push(what); head.dataset.gone = gone.join(' ');
    }
  }
  /** While a crop is carried, one line in the keys' place: its picture, where it fits, and × to put it down. */
  function roomLine() {
    const eng = App.state.engine, farm = room.fits.size, name = App.cropLabel({ cropId: room.crop.id, ...(room.varietyId ? { varietyId: room.varietyId } : {}) });
    const says = !farm ? 'fits no open ground on the farm' : `fits ${roomHere ? num(roomHere) : 'none'} here, ${num(farm)} on the farm`;
    return h('div.np-tl-room-line', { id: 'tlRoomLine', dataset: { hook: 'room-line' } }, P.tile({ ...(room.varietyId ? { varietyId: room.varietyId } : {}), cropId: room.crop.id, color: eng.cropColor(room.crop), label: room.crop.name }),
      h('b', name), h('span', { dataset: { hook: 'room-count' } }, says), said(P.key('', () => App.arm(null), { icon: 'close', label: `Put ${name} down` }), { hook: 'room-off' }));
  }
  /** What is picked, as the Timeline shows it: the bed whose row is edged (a bed picked, or an opening's bed); the planting
   *  whose bar is ringed (a planting picked, or the planting row open in the bed's card or panel, which follows the card as it is
   *  opened and closed); and the bed to bring into view. */
  function pickOf() {
    const sel = App.state.sel, C = root.LRFCard;
    if (!sel) return { row: null, bar: null, bed: null };
    if (sel.type === 'bed') return { row: sel.id, bar: (C && C.openRow && C.openRow()) || null, bed: sel.id };
    if (sel.type === 'opening') return { row: sel.bedId, bar: null, bed: sel.bedId };
    if (sel.type === 'planting') { const p = App.state.engine.planting(sel.id); return { row: null, bar: sel.id, bed: p ? p.bedId : null }; }
    return { row: null, bar: null, bed: null };
  }
  /** Show what is selected without drawing the chart again: the bar (or the summary that holds it), the bed's rows, the opening. */
  function markSel() {
    const sel = App.state.sel, next = pickOf(), key = selKeyOf(sel, next);
    if (key === drawnSelKey) { pick = next; return; }
    drawnSelKey = key;
    for (const el of document.querySelectorAll('#tlBody .sel')) el.classList.remove('sel');
    pick = next;
    if (!sel) return;
    const each = (query, fn) => { for (const el of document.querySelectorAll(query)) fn(el); }, on = el => el.classList.add('sel');
    if (pick.bar) { const bar = barOf(pick.bar); if (bar) on(bar); }
    if (sel.type === 'waiting') { each(`.np-tl-bar[data-waiting="${CSS.escape(sel.id)}"]`, on); return; }
    if (sel.type === 'opening') each(`.np-tl-open[data-opening="${CSS.escape(sel.id)}"]`, on);
    if (pick.row) each(`.np-tl-row[data-bed="${CSS.escape(pick.row)}"]:not(.np-tl-pool)`, on);
  }
  /** A planting's bar as drawn, or the summary bar that holds it. */
  function barOf(id) {
    const bar = document.querySelector(`#tlBody .np-tl-bar[data-planting="${CSS.escape(id)}"]`) || sums.get(id);
    return bar && bar.isConnected ? bar : null;
  }
  /** Bring the row of what is picked into view, up or down only, and only when none of it can be seen: the date stays where it
   *  is, and a row that shows at all is left where it is, so nothing jumps under the pointer (#88). */
  function showRow() {
    if (!pick.bar && !pick.bed) return;
    const scroll = $('tlScroll'), eng = App.state.engine;
    const find = () => { const bar = pick.bar && barOf(pick.bar); return (bar && bar.closest('.np-tl-row')) || (pick.bed && document.querySelector(`#tlBody .np-tl-row[data-bed="${CSS.escape(pick.bed)}"]`)); };
    let row = find();
    // hidden by the filter, a closed garden or a bank of towers: opened to, then found again on the page drawn afresh
    if (!row && pick.bed && revealSpace(eng, eng.bedOf(pick.bed))) row = find();
    if (!row || !scroll.clientHeight) return;
    const box = row.getBoundingClientRect(), view = scroll.getBoundingClientRect(), head = scroll.querySelector('.np-tl-head');
    const top = view.top + (head ? head.offsetHeight : 0), bottom = view.top + scroll.clientHeight;
    if (box.bottom > top && box.top < bottom) return;
    scroll.scrollTop += box.top - top - Math.max(0, (bottom - top - box.height) / 3);
  }
  /** One crop drawn in an opening it fits, ringed green, in place of the pill: what is chosen on the card beside the chart. Nothing is in the plan. */
  let tried = { id: '', at: null };
  function tryIn(id, x) {
    if (tried.id === id && tried.at === x && (!id || document.querySelector('#tlBody .np-tl-try'))) return;
    tried = { id, at: x };
    for (const el of document.querySelectorAll('#tlBody .np-tl-try')) el.remove();
    for (const el of document.querySelectorAll('#tlBody .np-tl-open.tried')) el.classList.remove('tried');
    const pill = id && x && document.querySelector(`#tlBody .np-tl-open[data-opening="${CSS.escape(id)}"]`);
    if (!pill) return;
    const eng = App.state.engine, r = x.r, through = eng.occupancyThrough(x.p, r), kept = fitList;
    fitList = [];
    const bar = barEl({ from: eng.occupancyFrom(x.p, r), to: through === Infinity ? yearEnd() : through, through, field: r.field, first: r.first, last: r.last, sow: r.sow, lane: 0, color: colorIn(eng, x.p.bedId, r.c), cls: '.np-tl-try', dataset: { hook: 'tl-try' }, tries: namesOf(r.c), pictured: pictureOf(x.p), alt: r.c.name, title: 'Not planted: how it would stand here' });
    for (const fit of fitList) fit();
    fitList = kept.concat(fitList);
    if (bar) { pill.classList.add('tried'); pill.parentNode.append(bar); }
  }
  /** Sowings that would move: each drawn on its new days with its number, the old place pale, and all else stepped back. None is in the plan. */
  let movesNow = [];
  function showMoves(list) {
    const body = $('tlBody'), eng = App.state.engine;
    if (!list.length && !movesNow.length) return;
    if (list === movesNow && body.querySelector('.np-tl-move')) return;
    const fresh = list !== movesNow;
    movesNow = list;
    for (const el of body.querySelectorAll('.np-tl-move')) el.remove();
    for (const el of body.querySelectorAll('.np-tl-was, .np-tl-moved')) el.classList.remove('np-tl-was', 'np-tl-moved');
    body.classList.toggle('moving', !!list.length);
    const kept = fitList;
    fitList = [];
    list.forEach((m, i) => {
      const old = barOf(m.p.id), through = eng.occupancyThrough(m.q, m.r);
      if (!old) return;
      const bar = barEl({ from: eng.occupancyFrom(m.q, m.r), to: through === Infinity ? yearEnd() : through, through, field: m.r.field, first: m.r.first, last: m.r.last, sow: m.r.sow, lane: +old.style.getPropertyValue('--lane') || 0, color: colorIn(eng, m.q.bedId, m.r.c), cls: '.np-tl-move', dataset: { hook: 'tl-move', move: String(i) }, tries: namesOf(m.r.c), pictured: pictureOf(m.p), alt: m.r.c.name, title: `Not moved yet: ${App.cropLabel(m.p)} would go in ${day(m.r.field)}, not ${day(m.was.field)}` });
      if (!bar) return;
      old.classList.add('np-tl-was');
      old.closest('.np-tl-row').classList.add('np-tl-moved');
      bar.prepend(h('em', num(i + 1)));
      old.parentNode.append(bar);
    });
    for (const fit of fitList) fit();
    fitList = kept.concat(fitList);
    if (list.length && fresh) seeMove(0);
  }
  /** Bring one of the moves into the middle of the chart, up or down only, where its row can't be seen. */
  function seeMove(i) {
    const bar = document.querySelector(`#tlBody .np-tl-move[data-move="${i}"]`), scroll = $('tlScroll');
    if (!bar) return;
    const box = bar.getBoundingClientRect(), view = scroll.getBoundingClientRect(), top = view.top + scroll.querySelector('.np-tl-head').offsetHeight;
    if (box.top < top + 24 || box.bottom > view.top + scroll.clientHeight) scroll.scrollTop += box.top - top - Math.max(0, (view.top + scroll.clientHeight - top - box.height) / 2);
  }
  /** The bed's card opened or closed one of its plantings: the Timeline rings it, and brings its row into view if it was hidden. */
  function showPick() {
    if (!App.state.ready || App.state.view !== 'timeline') return;
    markSel(); showRow();
  }
  function cursor() {
    if (!App.state.ready) return;
    const el = $('tlCursor');
    const hasRows = dirty || !!$('tlBody').querySelector('.np-tl-group, .np-tl-row'), said = $('tlToday');
    el.hidden = said.hidden = !hasRows;
    if (!hasRows) return underNames();
    for (const x of [el, said]) x.style.setProperty('--a', idx(App.state.date));
    said.textContent = UI.day(App.state.date);
    underNames();
  }
  /** The line of the day stops at the names: slid under them, it would run over the bed numbers. What shows then is all ahead of the day. */
  function underNames() {
    const day = idx(App.state.date), under = day + 0.5 < leftDay, line = $('tlCursor').hidden || under ? -999 : day;
    $('tlCursor').style.visibility = $('tlToday').style.visibility = under ? 'hidden' : '';
    if (line !== lined) $('tlInner').style.setProperty('--now', lined = line);   // every row and bar reads it: written only when it moves
  }
  let lined = null;

  // ── scale and filter ──
  function showScale() {
    roomHeld = laneRoom();
    try { applyScaleStyle(); refit(); } finally { roomHeld = 0; }
  }
  /** Change the scale, keeping the day under `anchorX` (a screen x; the middle of the lanes if none) where it is. */
  function setScale(next, anchorX, remember = true) {
    const scroll = $('tlScroll'), box = scroll.getBoundingClientRect(), fit = fitPpd();
    next = Math.min(mostPpd(), Math.max(leastPpd(), +next || fit));
    const offset = Math.max(0, (anchorX == null ? box.left + labelW + laneRoom() / 2 : anchorX) - box.left - labelW);
    // The page scrolls in whole pixels. Through one run of the wheel the day is worked out once and held, so the rounding of each step does not add up.
    const same = held && held.offset === offset && Math.abs(scroll.scrollLeft - held.left) <= 1 && performance.now() - held.at < 600;
    const dayAt = same ? held.day : (scroll.scrollLeft + offset) / ppd;
    ppd = next; atFit = Math.abs(next - fit) < 1e-6;
    showScale();
    scroll.scrollLeft = Math.max(0, dayAt * ppd - offset);
    held = { offset, day: dayAt, left: scroll.scrollLeft, at: performance.now() };
    if (remember) { prefs.ppd = atFit ? 0 : ppd; savePrefs(); }
  }
  function setFilter(id) {
    if (!filtersOn().some(f => f[0] === id) || id === filterNow()) return;
    prefs.filter = id; now.alone = ''; savePrefs();
    $('tlScroll').scrollTop = 0;
    render();
  }
  /** Open whatever summary holds this planting, so its own bar is on the page. */
  function reveal(plantingId) {
    const eng = App.state.engine, p = eng.planting(plantingId);
    return revealSpace(eng, p && eng.bedOf(p.bedId), p && p.cropId);
  }
  /** Open whatever hides a space's row: the filter that leaves its kind out, its garden closed, its bank of towers as one row, and
   *  (for a planting's crop) a crate's crop drawn as one bar. A bed picked is opened to as a planting picked is. */
  function revealSpace(eng, bed, cropId) {
    const garden = bed && eng.gardenOf(bed);
    if (!bed || !garden) return false;
    const shows = App.shows(eng);
    if (!shows.bed(bed) || !shows.garden(garden) || benchRow(eng, bed)) return false;   // a space a part switched off hides has no row to open to
    const s = sectionOf(eng, bed, garden), key = `${s}:${garden.id}`;
    let changed = false;
    if (now.alone && now.alone !== key) { now.alone = drawn.some(x => x.key === key) ? key : ''; changed = true; }   // beside a garden that stands alone, the other garden stands alone in its place
    if (now.room) { now.room = false; changed = true; }
    if (filterNow() !== 'all' && filterNow() !== s && s !== 'trays') { prefs.filter = s; changed = true; }
    if (s === 'tower' && !prefs.open[key]) { prefs.open[key] = true; changed = true; }
    if (s !== 'tower' && s !== 'trays' && prefs.shut[key]) { delete prefs.shut[key]; changed = true; }
    if (s === 'crate' && cropId) { const k = `crop:${bed.id}:${cropId}`; if (!prefs.open[k] && eng.plantingsIn(bed.id).length > CROWDED) { prefs.open[k] = true; changed = true; } }
    if (changed) { savePrefs(); render(); }
    return changed;
  }
  /** Bring what the series tool would add into sight: the first of its ghost bars. False when none is on the page. */
  function showGhosts() {
    const el = document.querySelector('#tlBody .np-tl-row[data-bed] .np-tl-ghost-bar') || document.querySelector('#tlBody .np-tl-ghost-bar');
    if (!el) return false;
    bringIntoView(null, el);
    return true;
  }
  function bringIntoView(plantingId, bar) {
    const el = bar || document.querySelector(`.np-tl-bar[data-planting="${CSS.escape(plantingId)}"]`), scroll = $('tlScroll');
    if (!el) return;
    const box = el.getBoundingClientRect(), view = scroll.getBoundingClientRect();
    if (box.top < view.top + 44 || box.bottom > view.bottom - 4) scroll.scrollTop += box.top - view.top - view.height / 2;
    if (box.right < view.left + labelW + 20 || box.left > view.right - 20) scroll.scrollLeft += box.left - view.left - labelW - 60;
  }

  /** Bed and date under a screen point. */
  function targetAt(cx, cy, grabDays = 0) {
    const scroll = $('tlScroll').getBoundingClientRect();
    if (cx < scroll.left || cx > scroll.right || cy < scroll.top || cy > scroll.bottom) return null;
    const el = document.elementFromPoint(cx, cy);
    const row = el && el.closest && el.closest('.np-tl-row');
    if (!row || !row.dataset.bed) return null;
    const label = row.querySelector('.np-tl-label');
    const nameRight = label ? label.getBoundingClientRect().right : scroll.left + labelW;
    if (cx < nameRight) return null;
    const lane = row.querySelector('.np-tl-lane').getBoundingClientRect();
    const dayIndex = Math.floor((cx - lane.left) / ppd) - grabDays;
    if (dayIndex < 0 || dayIndex >= yearDays()) return null;
    return { bedId: row.dataset.bed, date: E.addDays(yearStart(), dayIndex), row };
  }
  function showDrop(target) {
    for (const row of document.querySelectorAll('.np-tl-row.drop-target')) row.classList.remove('drop-target');
    const ghost = $('tlGhost');
    if (!target) { ghost.hidden = true; return; }
    const row = target.row && target.row.isConnected ? target.row : document.querySelector(`.np-tl-row[data-bed="${CSS.escape(target.bedId)}"]`);
    if (!row) { ghost.hidden = true; return; }
    row.classList.add('drop-target');
    const res = target.preview, inner = $('tlInner').getBoundingClientRect(), box = row.getBoundingClientRect();
    if (!res || !res.r || !res.from) { ghost.hidden = true; return; }
    const end = res.through === Infinity ? yearEnd() : clampDay(res.through);
    ghost.hidden = false; ghost.dataset.state = res.state;
    Object.assign(ghost.style, { left: (labelW + xOf(clampDay(res.from))) + 'px', width: Math.max(6, xOf(E.addDays(end, 1)) - xOf(clampDay(res.from))) + 'px', top: (box.top - inner.top + 3) + 'px', height: Math.max(8, box.height - 7) + 'px' });
  }

  /** The day at the chart's left edge. Kept as the chart is slid: when its room grows, the browser has already moved a chart that no longer reaches across. */
  let leftDay = 0, leftTop = 0;
  /** The first time the timeline is on the page, and whenever its room changes: the remembered scale, or the one at rest. The first day on the page stays the first. */
  function settle(wHint) {
    if (App.state.view !== 'timeline') return false;
    const scroll = $('tlScroll'), w = wHint != null ? Math.round(wHint) : scroll.clientWidth;
    if (!w) return false;
    const first = !sized;
    if (!first && w === lastScrollW) return false;
    lastScrollW = w;
    const from = leftDay;
    sized = true;
    if (first) { ppd = prefs.ppd || fitPpd(); atFit = !prefs.ppd; }
    else if (atFit) ppd = fitPpd();
    ppd = Math.min(mostPpd(), Math.max(leastPpd(), ppd));
    showScale();
    if (!first) { scroll.scrollLeft = from * ppd; leftDay = from; }
    drawHeadRow();
    return first;
  }
  /** What stands beside the chart: '' for nothing, 'short' for the page's own card, 'full' for everything about what is picked (js/card.js). The chart gives it its room. */
  function beside(what) {
    const view = $('timelineView');
    if ((view.dataset.beside || '') === (what || '')) return;
    if (what) view.dataset.beside = what; else delete view.dataset.beside;
    if (App.state.view !== 'timeline') return;
    settle();
    const bar = pick.bar && barOf(pick.bar), box = bar && bar.getBoundingClientRect(), v = $('tlScroll').getBoundingClientRect();
    if (box && (box.right < v.left + labelW + 20 || box.left > v.right - 20)) bringIntoView(null, bar);   // the narrower chart has cut the picked bar off
  }

  /** Plant the carried crop in an opening it fits, on the first day it can go in. The same step as a drop: App.place. */
  function plantRoom(openingId) {
    const fit = room && room.fits.get(openingId);
    if (!fit || !App.state.armed) return;
    hideHint();
    App.place(App.state.armed, fit.o.bed.id, E.s2d(fit.t.p.date));
  }
  let hint = null, hintFor = '';
  function hideHint() {
    if (hint) hint.hidden = true;
    hintFor = '';
    for (const el of document.querySelectorAll('#tlBody .np-tl-room.on')) el.classList.remove('on');
  }
  /** What a carried crop would be in one opening: where, the days it would go in, when it is picked, when the ground is free, what it gives. */
  function showHint(el) {
    const id = el.dataset.room, fit = room && room.fits.get(id);
    if (!fit) { hideHint(); return; }
    if (hintFor === id && hint && !hint.hidden) return;
    hideHint();
    hintFor = id;
    const eng = App.state.engine, { o, t } = fit, r = t.r, bar = document.querySelector(`#tlBody .np-tl-room[data-room="${CSS.escape(id)}"]`);
    if (!bar) return;
    bar.classList.add('on');
    if (!hint) { hint = h('div.np.np-tl-room-hint', { id: 'tlRoomHint', role: 'tooltip', dataset: { hook: 'room-hint' } }); document.body.append(hint); }
    const B = d => h('b', day(d)), later = t.latest && +t.latest > +t.earliest ? [', or any day to ', B(t.latest)] : [];
    const goes = r.sow && r.sow < r.field ? ['Sow in trays ', B(r.sow), ' · Plant out ', B(r.field), ...later] : ['Sow ', B(r.field), ...later];
    const free = t.through === Infinity ? ' · Holds it to the season’s end' : [' · Free ', B(E.addDays(t.through, 1))], amount = roomAmount(eng, t), name = App.cropLabel(t.p);
    clear(hint);
    hint.append(h('div.np-tl-rh-head', P.tile({ ...(t.p.varietyId ? { varietyId: t.p.varietyId } : {}), cropId: r.c.id, color: eng.cropColor(r.c), label: r.c.name }),
      h('div', h('b', name.charAt(0).toUpperCase() + name.slice(1)), h('small', `${App.bedLabel(o.bed)} · not planted yet`))),
      h('p', goes, ' · Pick ', B(r.first), ' to ', B(r.last), free),
      h('p', `${num(+r.physicalLength || +r.len, 1)} ft${amount ? ' · ' + amount : ''}`),
      t.frost ? h('p', { dataset: { hook: 'room-hint-frost' } }, UI.plainDays(t.frost)) : null,
      h('p.np-tl-rh-foot', 'Click to plant it here · Undo follows'));
    hint.hidden = false;
    const at = bar.getBoundingClientRect(), box = hint.getBoundingClientRect(), left = Math.max(8, Math.min(at.left, innerWidth - box.width - 8));
    const below = at.bottom + 8, top = below + box.height > innerHeight - 8 ? Math.max(8, at.top - box.height - 8) : below;
    hint.style.left = Math.round(left) + 'px'; hint.style.top = Math.round(top) + 'px';
  }

  function init() {
    loadPrefs();
    const scroll = $('tlScroll');
    let press = null, pan = null;
    const wheel = { factor: 1, x: 0, frame: 0 };
    const inLanes = e => e.clientX > scroll.getBoundingClientRect().left + labelW;
    scroll.addEventListener('pointerdown', e => {
      const barEl = e.target.closest('.np-tl-bar');
      press = { x: e.clientX, y: e.clientY, barEl, pointerType: e.pointerType };
      if (e.pointerType === 'touch' || e.button !== 0 || e.target.closest('button')) return;
      if (barEl && barEl.dataset.planting) {
        const p = App.state.engine.planting(barEl.dataset.planting), r = p && App.state.engine.calc(p);
        if (!r) return;
        const lane = barEl.parentElement.getBoundingClientRect(), grabDays = Math.floor((e.clientX - lane.left) / ppd) - idx(r.field);
        root.LRFDrag.watch(e, { payload: { plantingId: p.id }, label: App.cropLabel(p), color: colorIn(App.state.engine, p.bedId, r.c), grabDays });
      } else if (barEl && barEl.dataset.waiting) {
        const w = App.waitingOne(barEl.dataset.waiting), c = w && App.state.engine.crop(w.cropId);
        if (c) root.LRFDrag.watch(e, { payload: { waitingId: w.id }, label: App.cropLabel(w), color: App.state.engine.cropColor(c) });
      } else if (!barEl && inLanes(e) && !App.state.armed) {
        // empty chart under the pointer: holding and moving slides the whole chart, both ways
        pan = { x: e.clientX, y: e.clientY, left: scroll.scrollLeft, top: scroll.scrollTop, moved: false, id: e.pointerId };
      }
    });
    scroll.addEventListener('pointermove', e => {
      if (!pan || e.pointerId !== pan.id) return;
      const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
      if (!pan.moved) { if (Math.hypot(dx, dy) < 5) return; pan.moved = true; scroll.classList.add('panning'); try { scroll.setPointerCapture(e.pointerId); } catch (_) { /* the move still works without it */ } }
      scroll.scrollLeft = pan.left - dx; scroll.scrollTop = pan.top - dy;
    });
    const endPan = () => { if (pan && pan.moved) scroll.classList.remove('panning'); pan = null; };
    scroll.addEventListener('pointerup', endPan);
    scroll.addEventListener('pointercancel', endPan);
    // The wheel scrolls the rows, as it always did, and with Shift it scrolls sideways: the browser's own behaviour, left alone.
    // Only Ctrl and the wheel, or a pinch, change the scale,
    // about the day under the pointer.
    scroll.addEventListener('wheel', e => {
      if (!e.ctrlKey || !inLanes(e)) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? scroll.clientHeight : 1, dy = Math.max(-240, Math.min(240, e.deltaY * unit));
      // several notches can arrive between two frames: they are added up and drawn once
      wheel.factor *= Math.exp(-dy * 0.0018); wheel.x = e.clientX;
      if (!wheel.frame) wheel.frame = requestAnimationFrame(() => { const f = wheel.factor; wheel.frame = 0; wheel.factor = 1; setScale(ppd * f, wheel.x); });
    }, { passive: false });
    scroll.addEventListener('click', e => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) return;
      if (e.target.closest('button')) return;
      // a carried crop, clicked where it is drawn: planted there on the first day it can go, as a drop there plants it
      const roomEl = App.state.armed && e.target.closest('[data-room]');
      if (roomEl) { plantRoom(roomEl.dataset.room); return; }
      const barEl = e.target.closest('.np-tl-bar'), row = e.target.closest('.np-tl-row');
      if (barEl && barEl.dataset.planting) { App.select({ type: 'planting', id: barEl.dataset.planting }); return; }
      if (barEl && barEl.dataset.waiting) { App.select({ type: 'waiting', id: barEl.dataset.waiting }); return; }
      if (barEl && (barEl.dataset.ghost !== undefined || barEl.classList.contains('np-tl-try'))) return;   // not in the plan: there is nothing to pick
      if (row && row.dataset.wait !== undefined) return;
      if (barEl && barEl.dataset.first) { const id = barEl.dataset.first; reveal(id); App.select({ type: 'planting', id }); requestAnimationFrame(() => bringIntoView(id)); return; }
      if (!row) return;
      if (row.dataset.pool !== undefined) { if (root.LRFTraysView && root.LRFTraysView.open) root.LRFTraysView.open('live'); else App.setView('trays'); return; }
      if (!row.dataset.bed) { const fold = row.dataset.fold; if (fold && e.target.closest('.np-tl-label')) flip(prefs.open, fold)(); return; }
      const spot = targetAt(e.clientX, e.clientY);
      if (App.state.armed && spot) { App.place(App.state.armed, spot.bedId, spot.date); return; }
      const openEl = e.target.closest('.np-tl-open');
      if (openEl) { App.select({ type: 'opening', id: openEl.dataset.opening, bedId: row.dataset.bed }); return; }
      App.select({ type: 'bed', id: row.dataset.bed });
      // the date moves to the day clicked, and says so, with the way back (L3)
      if (spot && e.target.closest('.np-tl-lane')) {
        const was = App.state.date;
        App.setDate(spot.date);
        if (+App.state.date !== +was) UI.toast(`The date is now ${day(App.state.date)} (was ${day(was)})`, { label: 'Undo', run: () => App.setDate(was) });
      }
    });
    $('tlScale').addEventListener('click', e => {
      const box = $('tlScale').getBoundingClientRect(), index = Math.floor((e.clientX - box.left) / ppd);
      if (index >= 0 && index < yearDays()) App.setDate(E.addDays(yearStart(), index));
    });
    $('tlToday').addEventListener('click', e => { e.stopPropagation(); askDay($('tlToday')); });
    showStrip();
    document.addEventListener('pointerdown', e => { if (now.menu && !e.target.closest('#tlHead .np-print, .card-cal')) { now.menu = false; drawHeadRow(); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && now.menu && !document.querySelector('.card-cal')) { now.menu = false; drawHeadRow(); e.stopPropagation(); } }, true);
    BIG.addEventListener('change', drawHeadRow);
    SLIM.addEventListener('change', () => { if (App.state.view === 'timeline') render(); else dirty = true; });
    root.addEventListener('resize', () => { if (App.state.view === 'timeline') drawHeadRow(); });
    App.on('plan', render);
    App.on('ghost', render);
    App.on('armed', () => { hideHint(); if (App.state.view === 'timeline') render(); else dirty = true; });
    // the one hint card for a carried crop's planting, under the pointer
    scroll.addEventListener('pointerover', e => { const el = e.target.closest && e.target.closest('[data-room]'); if (el) showHint(el); else hideHint(); });
    scroll.addEventListener('pointerleave', hideHint);
    scroll.addEventListener('scroll', () => { hideHint(); corner(); if (scroll.clientWidth === lastScrollW) { leftDay = scroll.scrollLeft / ppd; leftTop = scroll.scrollTop; } underNames(); }, { passive: true });
    App.on('sel', () => {
      if (App.state.view !== 'timeline') return;
      // a planting chosen somewhere else (the panel, a list) is brought out of whatever summary holds it
      const sel = App.state.sel;
      if (sel && sel.type === 'planting' && !document.querySelector(`.np-tl-bar[data-planting="${CSS.escape(sel.id)}"]`) && reveal(sel.id)) { requestAnimationFrame(() => bringIntoView(sel.id)); return; }
      markSel();
      // picked somewhere else (the card, a list): its row is brought into view if it was hidden; a click here is on a row in view (#88)
      showRow();
    });
    App.on('date', cursor);
    // the typefaces arrive after the first draw: measure again in the real one
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { forgetFonts(); if (App.state.view === 'timeline') render(); else dirty = true; }).catch(() => {});
    if (root.ResizeObserver) new ResizeObserver(entries => {
      const rect = entries && entries[0] && entries[0].contentRect;
      const w = rect ? Math.round(rect.width) : 0;
      if (!w || App.state.view !== 'timeline') return;
      if (sized && w !== lastScrollW) settle(w);
    }).observe(scroll);
    for (const what of ['phone', 'library']) App.on(what, () => { if (App.state.view === 'timeline' && App.state.ready) drawHeadRow(); });
    App.on('view', () => {
      if (App.state.view !== 'timeline') return;
      if (dirty && App.state.ready) draw(leftTop); else markSel();   // the card may have opened another of the bed's plantings while the Timeline was away
      const sel = App.state.sel;
      if (sel && sel.type === 'planting' && !document.querySelector(`.np-tl-bar[data-planting="${CSS.escape(sel.id)}"]`) && reveal(sel.id)) { requestAnimationFrame(() => bringIntoView(sel.id)); return; }
      if (firstScroll || !sized || pick.bar || pick.bed) requestAnimationFrame(() => {
        const first = settle() || firstScroll;
        firstScroll = false;
        if (first) scroll.scrollLeft = Math.max(0, atFit ? opensAt() * ppd : xOf(App.state.date) - laneRoom() / 2);
        showRow();   // what the card holds, brought into view if it is hidden (#88)
      });
    });
  }

  root.LRFTimeline = { init, targetAt, showDrop, setScale, setFilter, reveal, showGhosts, showPick, sectionOf, scale: () => ppd, fit: fitPpd, prefs: () => prefs, beside, tryIn, showMoves, seeMove, hueOf, alone: standAlone, aloneNow: () => now.alone, refocus, get levels() { return { least: leastPpd(), weeks: weeksAt(), days: daysAt(), max: mostPpd() }; }, labelWidth: () => labelW, findOpen: () => findOpen(true) };
})(window);
