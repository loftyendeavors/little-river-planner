/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — planning engine.
 *
 * Pure functions over a plan. A plan is read in the record shapes a full
 * backup holds (schema v3), so a backup loads without transformation.
 *
 * No DOM and no storage in this file. It runs in the browser and in Node.
 *
 *   const engine = LRFEngine.create(plan, LRFLibrary);
 *   engine.calc(planting)          -> dates, plant counts, occupancy
 *   engine.cropsAt(bedId, date)    -> what stands in a bed on a date
 *   engine.fit(draftPlanting)      -> does a proposed planting fit?
 *
 * An engine is a snapshot: build a new one after the plan changes.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports, api = node ? factory(require('./sowing.js'), require('./towers.js'), require('./net.js')) : factory(root.LRFSowing, root.LRFTowers, root.LRFNet);
  if (node) module.exports = api; else root.LRFEngine = api;
})(typeof self !== 'undefined' ? self : this, function (Sow, Towers, Net) {
  'use strict';

  // ───────────────────────── calendar-day helpers ─────────────────────────
  // Farm dates are calendar days in local time, never UTC timestamps.
  const pad = n => String(n).padStart(2, '0');
  const validDate = d => d instanceof Date && Number.isFinite(d.getTime());
  const d2s = d => validDate(d) ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : '';
  const s2d = s => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return new Date(NaN);
    const y = +m[1], mo = +m[2], day = +m[3], d = new Date(y, mo - 1, day);
    return y >= 100 && d.getFullYear() === y && d.getMonth() === mo - 1 && d.getDate() === day ? d : new Date(NaN);
  };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const serial = d => { d = new Date(d); return validDate(d) ? Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000 : NaN; };
  const dayDiff = (a, b) => serial(a) - serial(b);
  const yearLen = y => (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 366 : 365;
  const validMonthDay = s => /^\d{2}-\d{2}$/.test(String(s || '')) && validDate(s2d('2000-' + s));
  const monthDayDate = (year, md) => validMonthDay(md) ? s2d(`${year}-${md === '02-29' && yearLen(year) === 365 ? '02-28' : md}`) : null;
  const minDate = list => new Date(Math.min(...list));
  const maxDate = list => new Date(Math.max(...list));
  const isIsoDay = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && validDate(s2d(x));
  const partsSown = Sow && Sow.partsSown ? Sow.partsSown : () => [];

  let givenToday = null;
  function setToday(day) {
    const next = isIsoDay(day) ? day : null;
    if (next === givenToday) return false;
    givenToday = next;
    return true;
  }
  const today = () => givenToday;

  const finite = (v, fallback = 0) => v !== null && v !== '' && Number.isFinite(+v) ? +v : fallback;
  const positive = (v, fallback = 1) => finite(v) > 0 ? +v : fallback;
  const nonNegative = (v, fallback = 0) => finite(v, fallback) >= 0 ? finite(v, fallback) : fallback;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);
  const deepCopy = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));

  /** Whole rows per bed: null = follow spacing, NaN = invalid entry. */
  function rowsPerBedValue(value) {
    if (value == null || value === '' || (typeof value === 'string' && !value.trim())) return null;
    if (typeof value !== 'number' && typeof value !== 'string') return NaN;
    const n = +value;
    return Number.isSafeInteger(n) && n >= 1 && n <= 1000 ? n : NaN;
  }

  const DONE_KINDS = ['sow', 'potup', 'harden', 'amend', 'field', 'move', 'sidedress', 'harvest', 'care', 'flip'];
  const VARIETY_ENV_FIELDS = ['inRow', 'rowSp', 'rowsPerBed', 'dtm', 'gh', 'hw'];

  /** The three places a crop's days can start, and how many days a transplant saves on a figure for seed sown in place. */
  const STARTS = ['transplant', 'seed', 'direct'], START_LESS = 14;
  /** Days in the bed, from a figure that starts at `basis`. */
  function inBed(figure, basis, method, nursery, less) {
    if (method !== 'TP' || (basis !== 'seed' && basis !== 'direct')) return { days: figure, off: 0, conversion: 'none' };
    const off = Math.max(0, Math.round(basis === 'direct' ? less : nursery));
    return { days: figure - off, off, conversion: basis === 'direct' ? 'direct-less' : 'seed-minus-nursery' };
  }
  /** Does a catalog's maturity clock start at sowing or at transplanting? */
  function basisFromText(text) {
    const s = String(text || '').toLowerCase();
    const seed = /(?:from|after)\s+(?:the\s+)?(?:date\s+of\s+)?(?:direct\s+)?(?:sowing|seeding|seed\b)/.test(s);
    const transplant = /(?:from|after)\s+(?:the\s+)?(?:date\s+of\s+)?(?:field\s+)?transplant(?:ing|s)?\b/.test(s);
    return seed !== transplant ? (seed ? 'seed' : 'transplant') : 'unspecified';
  }

  // ───────────────────────────── crop colours ─────────────────────────────
  function hexToHsl(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return [0, 0, 50];
    const r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l * 100];
    const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s * 100, l * 100];
  }
  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return '#' + [f(0), f(8), f(4)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  }
  const shade = (hex, dl) => { const [h, s, l] = hexToHsl(hex); return hslToHex(h, s, clamp(l + dl, 0, 100)); };

  // ───────────────────────────────── engine ────────────────────────────────
  function create(plan, lib, options = {}) {
    const S = plan, settings = S.settings || {}, DEF = lib.defaults;
    const todayOpt = options && options.today !== undefined ? (isIsoDay(options.today) ? options.today : null) : givenToday;
    // A number means what it says: no month multiplier, house factor or row-cover saving is laid over a default.
    const libraryDtm = new Map((lib.crops || []).map(c => [c.id, c.dtm]));
    /** The published guide's figure for a crop, unless the grower has changed that crop's own default. */
    const guideFor = c => { const g = lib.guide && c && lib.guide.crops[c.id]; return g && libraryDtm.get(c.id) === c.dtm ? g : null; };

    // Indexes. Where two records share an id, the first wins.
    const firstWins = (list, key = 'id') => { const m = new Map(); for (const x of list || []) if (x && !m.has(x[key])) m.set(x[key], x); return m; };
    const bedById = firstWins(S.beds), gardenById = firstWins(S.gardens), varietyById = firstWins(S.varieties);
    const plantingById = firstWins(S.plantings);
    const byBed = new Map();
    for (const p of S.plantings || []) { if (!byBed.has(p.bedId)) byBed.set(p.bedId, []); byBed.get(p.bedId).push(p); }
    const plantingsIn = bedId => byBed.get(bedId) || [];

    // ── crop library: built-in crops, overlaid by the farm's own records ──
    const hasHarvestDays = o => !!o && o.hw != null && o.hw !== '' && Number.isFinite(+o.hw) && +o.hw >= 0;
    const deletedCrops = new Set(settings.cropTypeList && settings.cropTypeList.v === 1 && Array.isArray(settings.cropTypeList.deleted) ? settings.cropTypeList.deleted : []);
    const cropMap = new Map(lib.crops.filter(c => !deletedCrops.has(c.id)).map(c => [c.id, c]));
    for (const c of S.crops || []) {
      if (!c || !c.id || deletedCrops.has(c.id)) continue;
      const merged = { ...(cropMap.get(c.id) || {}), ...c };
      if (hasHarvestDays(c) && !['season', 'window'].includes(c.harvestMode)) merged.harvestMode = 'window';
      if (c.harvestMode === 'season' && hasHarvestDays(c) && c.yieldDays == null) merged.yieldDays = positive(c.hw, 1);
      cropMap.set(c.id, merged);
    }
    let cropListCache = null;
    const crops = () => {
      if (!cropListCache) {
        cropListCache = [...cropMap.values()].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      }
      return cropListCache;
    };
    const crop = id => cropMap.get(id);
    const variety = id => id ? varietyById.get(id) : null;
    const isCoverCrop = c => !!c && (/^cover_/.test(String(c.id || '')) || String(c.family || '').trim().toLowerCase() === 'cover crop');
    const isPerennial = c => !!c && (typeof c.perennial === 'boolean' ? c.perennial : /perennial|raspberry|blackberry/i.test(c.name || ''));

    // The colour of a crop is the colour of its group: ten groups a grower would name, far enough apart to be told at a
    // glance, with the microgreens and whatever belongs to none of them beside. Flowers and microgreens are the groups the
    // forecast keeps (forecast.js, groupOf: what the plan says of the crop, then its unit, then its name); every other
    // crop goes by its plant family. A colour given to the crop itself still wins.
    function colorGroup(c) {
      const look = lib.colorGroups || {}, groups = look.groups || [], by = id => groups.find(g => g.id === id) || { id: 'other', name: 'Other crops', color: '#7c8279' };
      if (!c) return by('other');
      const F = typeof LRFForecast === 'object' && LRFForecast ? LRFForecast : typeof require === 'function' ? require('./forecast.js') : null;
      const kind = F ? F.groupOf(c, recordUnit(c), (plan.lrfNext || {}).groups) : c.micro ? 'micro' : 'produce';
      return by(kind === 'micro' ? 'micro' : kind === 'flower' ? 'flowers' : (look.byFamily || {})[c.family] || 'other');
    }
    // Each crop in a group wears its own shade of the group's colour, so that two crops of one
    // group side by side on the map can be told apart. The crops of a group, by name, are spread evenly across a band of hue
    // either side of the group's, and step through three lightnesses, so neighbours by name differ in both. A crop's shade
    // depends only on the crops the library and the plan define, not on what is planted.
    let shadeOrder = null;
    function shadeOf(c, g) {
      if (!shadeOrder) {
        shadeOrder = new Map();
        for (const x of [...crops()].filter(x => !x.color).sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))) {
          const id = colorGroup(x).id;
          (shadeOrder.get(id) || shadeOrder.set(id, []).get(id)).push(x.id);
        }
      }
      const list = shadeOrder.get(g.id) || [], i = list.indexOf(c.id), n = list.length;
      if (i <= 0 || n < 2) return [0, 0];
      return [-22 + 44 * i / (n - 1), [0.06, 0.15, -0.12][i % 3]];
    }
    function shade(hex, dh, dl) {
      const n = parseInt(String(hex).slice(1), 16), r = (n >> 16) / 255, gg = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, d = mx - mn;
      let h = 0, sat = 0;
      if (d) {
        sat = d / (1 - Math.abs(2 * l - 1));
        h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
        h *= 60;
      }
      const H = (((h + dh) % 360) + 360) % 360, L = clamp(l + dl, 0.2, 0.82), C = (1 - Math.abs(2 * L - 1)) * sat, X = C * (1 - Math.abs(((H / 60) % 2) - 1)), m = L - C / 2;
      const [a, bb, cc] = H < 60 ? [C, X, 0] : H < 120 ? [X, C, 0] : H < 180 ? [0, C, X] : H < 240 ? [0, X, C] : H < 300 ? [X, 0, C] : [C, 0, X];
      return '#' + [a, bb, cc].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
    }
    function cropColor(c) {
      if (!c) return '#9a9d94';
      if (c.color) return c.color;
      const g = colorGroup(c), [dh, dl] = shadeOf(c, g);
      return dh || dl ? shade(g.color, dh, dl) : g.color;
    }

    // ── growing spaces: soil beds, towers, living-tray benches, containers ──
    const bedOf = id => bedById.get(id);
    const gardenOf = b => gardenById.get(b && b.gardenId);
    const isCt = b => !!b && b.type === 'CT';
    const isTower = b => !!b && b.type !== 'CT' && (/site/i.test(b.type || '') || (gardenOf(b) || {}).type === 'towers');
    const isRack = b => !!b && b.type !== 'CT' && ((gardenOf(b) || {}).type === 'micro' || /^(rack|bench)$/i.test(b.type || ''));
    const isSoilBed = b => !!b && !isTower(b) && !isRack(b) && !isCt(b);
    const spaceKind = b => isTower(b) ? 'tower' : isRack(b) ? 'bench' : isCt(b) ? 'containers' : 'bed';
    const containerTypes = () => (S.containers && S.containers.length ? S.containers : []);
    const ctOf = b => containerTypes().find(x => x.id === b.ct) || containerTypes()[0] || { id: '', name: 'container', shape: 'rect', w: 1, l: 1, plants: 1 };
    const ctDims = ct => ct.shape === 'round' ? [(+ct.diam || 12) / 12, (+ct.diam || 12) / 12] : [+ct.w || 1, +ct.l || 1];
    const sites = b => {
      if (Number.isInteger(b && b.sites) && b.sites > 0) return b.sites;
      const m = /(\d+)\s*site/i.exec((b && b.type) || '');
      return m ? Math.max(1, +m[1]) : positive(b && b.sites, 42);
    };
    // Heated nursery benches. Plug trays, sheltered crates and live trays all stand on them, so their room is one pool,
    // counted in 10 × 20-inch tray spaces: bench area × packing ÷ one tray's footprint.
    const TRAY_FT2 = 200 / 144;
    // Crates sheltered under heat until they move outdoors stand on the floor, so they take no bench room.
    // `crates: 'bench'` in the planner's own settings counts each by its footprint as bench room instead.
    const cratesOnBenches = !!(S.lrfNext && S.lrfNext.crates === 'bench');
    const benches = () => Array.isArray(S.nursery && S.nursery.spaces) ? S.nursery.spaces.filter(x => x && typeof x === 'object') : [];
    const benchPacking = () => clamp(positive(S.nursery && S.nursery.packing, 85) / 100, 0.3, 1);
    // Three kinds of bench: under heat, under cover without heat, and outside, where seedlings harden off.
    const benchKind = sp => sp.kind === 'outside' ? 'outside' : sp.kind === 'unheated' ? 'unheated' : 'heated';
    const benchEstimate = sp => Math.floor(nonNegative(sp.w) * nonNegative(sp.l) * benchPacking() / TRAY_FT2);
    /** The grower's own count of what a bench holds, where one is given. */
    const benchHolds = sp => sp.holds != null && sp.holds !== '' && Number.isFinite(+sp.holds) && +sp.holds >= 0 ? Math.floor(+sp.holds) : null;
    /** What a bench holds, in tray spaces: the grower's own count, else its area × packing ÷ one tray. */
    const benchCap = sp => { const mine = benchHolds(sp); return mine == null ? benchEstimate(sp) : mine; };
    const benchMdPart = v => (validMonthDay(v) ? v : v && validDate(s2d(v)) ? String(v).slice(5) : '');
    const mdInRange = (md, from, to) => (from && to && from > to ? (md >= from || md <= to) : (!from || md >= from) && (!to || md <= to));
    let benchRoomCache = null;
    function benchRoomData() {
      if (benchRoomCache) return benchRoomCache;
      let heated = 0;
      let unheated = 0;
      let outsideAlways = 0;
      const outsideTimed = [];
      for (const sp of benches()) {
        if (sp.active === false) continue;
        const kind = benchKind(sp);
        const cap = benchCap(sp);
        if (kind === 'heated') {
          heated += cap;
        } else if (kind === 'unheated') {
          unheated += cap;
        } else {
          const from = benchMdPart(sp.from);
          const to = benchMdPart(sp.to);
          if (!from && !to) outsideAlways += cap;
          else outsideTimed.push({ cap, from, to });
        }
      }
      benchRoomCache = { heated, unheated, outsideAlways, outsideTimed };
      return benchRoomCache;
    }
    const heatedTraySpaces = () => benchRoomData().heated;
    /** Tray spaces on each kind of bench on a day. */
    function benchRoom(date) {
      const data = benchRoomData();
      let outside = data.outsideAlways;
      if (data.outsideTimed.length) {
        const md = d2s(date).slice(5);
        for (const sp of data.outsideTimed) {
          if (mdInRange(md, sp.from, sp.to)) outside += sp.cap;
        }
      }
      return { heated: data.heated, unheated: data.unheated, outside };
    }
    // Crops grown on without heat: `nursery.cool = [{ cropId, from: 'MM-DD', to: 'MM-DD', after: days }]`. Between those
    // dates the crop's plug trays and pots stand on the unheated benches once they have had `after` days under heat to come up.
    const coolRules = () => (Array.isArray(S.nursery && S.nursery.cool) ? S.nursery.cool.filter(x => x && typeof x === 'object' && x.cropId) : []);
    let coolRuleMapCache = null;
    function coolRuleMap() {
      if (coolRuleMapCache) return coolRuleMapCache;
      const map = new Map();
      for (const x of coolRules()) {
        if (!map.has(x.cropId)) {
          map.set(x.cropId, {
            from: validMonthDay(x.from) ? x.from : '',
            to: validMonthDay(x.to) ? x.to : '',
            after: Math.max(0, Math.round(finite(x.after, 0)))
          });
        }
      }
      coolRuleMapCache = map;
      return map;
    }
    /** The stand-in space live trays are filed under: it is every heated bench at once, and has no place of its own. */
    const isPool = b => !!b && b.liveTrayPool === true && isRack(b);
    /** Capacity in the space's own unit: tower sites, trays, containers or bed-feet. */
    const capOf = b => !b ? 0 : isTower(b) ? sites(b) : isRack(b) ? (b.liveTrayPool ? heatedTraySpaces() : nonNegative(b.trays)) : isCt(b) ? nonNegative(b.count) : nonNegative(b.l);
    const capUnit = b => isTower(b) ? 'sites' : isRack(b) ? 'trays' : isCt(b) ? 'containers' : 'ft';
    const lenOf = (p, b) => { if (isTower(b)) return 0; const cap = capOf(b), want = isRack(b) ? finite(p.trays) : finite(p.ft); return want > 0 ? want : cap; };
    /** The ports a planting names on its tower (js/towers.js); null where it names none and holds the whole tower. */
    const portsOf = (p, b) => (p && p.ports && isTower(b) ? Towers.portsIn(p.ports, sites(b)) : null);
    const usedSites = (p, b, c) => {
      const ports = portsOf(p, b);
      if (ports) return ports.length;
      const capacity = Math.floor(sites(b)), value = p && p.towerUsedSites != null && p.towerUsedSites !== '' ? p.towerUsedSites : c && c.towerUsedSites;
      return value == null || value === '' ? capacity : Math.min(capacity, Math.max(1, Math.round(positive(value, capacity))));
    };
    /** The squares a planting stands in under the net over its crates (js/net.js); null where it says nothing of them. */
    const netOf = (p, b) => (p && p.net && p.net.v === 1 && isCt(b) && ctOf(b).shape !== 'round' ? p.net : null);
    const netBox = (b, n, seat) => { const [w, l] = ctDims(ctOf(b)); return { w: Net.inches(w), l: Net.inches(l), n: Math.round(n), seat, layout: b.potLayout }; };
    /** How a planting fills its crates by the net, or null where they are counted at so many plants a crate. */
    function underNet(p, b, c, n) {
      if (ctOf(b).shape === 'round') return null;
      const rec = netOf(p, b), crops = Net.perOf(c.netPer), per = rec ? Net.perOf(rec.per) || crops || 1 : positive(p.perC, 0) ? null : crops;
      if (!per) return null;
      const box = netBox(b, n, p.seat);
      return Net.squares(box).list.length ? Net.count({ ...box, per, net: rec }) : null;   // a container too small for a square is not under a net
    }
    const shelterValid = b => !!(b && b.shelter && b.shelter.gardenId && (b.shelter.gardenId === 'nursery' || gardenById.has(b.shelter.gardenId)));
    const plantingBed = p => { const b = bedOf(p.bedId); return b && own(p, 'shelter') ? { ...b, shelter: p.shelter } : b; };
    const fieldGardenFor = b => {
      let g = gardenOf(b) || {};
      if (shelterValid(b) && (isTower(b) || isCt(b))) g = gardenById.get(b.shelter.gardenId) || { type: 'greenhouse', frost: false };
      return g;
    };
    const gGap = g => (g && g.gapMode) || 'crop';
    const gWindow = (g, year) => ({ open: monthDayDate(year, g && g.open), close: monthDayDate(year, g && g.close) });
    const frostDates = year => ({
      last: monthDayDate(year, settings.frostLast) || monthDayDate(year, DEF.frostLast),
      first: monthDayDate(year, settings.frostFirst) || monthDayDate(year, DEF.frostFirst)
    });

    // ── recorded work (actual dates) stays separate from planned dates ──
    const doneOf = (p, kind) => { const v = p && p.done && p.done[kind]; return typeof v === 'string' && validDate(s2d(v)) ? v : null; };
    const clearDateOf = p => { const v = doneOf(p, 'flip'); return v ? s2d(v) : null; };
    // A planting marked failed (its panel's "Mark as failed…"): from that day its bed is free and nothing more is picked. It stays on record.
    const failedOn = p => { const f = p && p.failed, v = f && typeof f === 'object' && !Array.isArray(f) ? f.on : null; return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && validDate(s2d(v)) ? s2d(v) : null; };
    const sowDateOf = (p, planned) => { const d = doneOf(p, 'sow'); return d ? s2d(d) : (validDate(planned) ? new Date(planned) : null); };
    function lastWorkRecord(p, kind) {
      const history = p && p.workflow && Array.isArray(p.workflow.history) ? p.workflow.history : null;
      if (!history) return null;
      for (let i = history.length - 1; i >= 0; i--) {
        const x = history[i];
        if (!x || typeof x !== 'object' || x.kind !== kind) continue;
        return x.action === 'complete' ? x : null;
      }
      return null;
    }
    /** The plants the grower counted as set out, where that isn't what the spacing plans; null for a full stand. The bed, the seed and the days stay the plan's. */
    function setOut(p) {
      const n = doneOf(p, 'field') ? (lastWorkRecord(p, 'field') || {}).plants : null;
      return Number.isInteger(n) && n >= 0 ? n : null;
    }
    /**
     * The line of history that put a sowing's seed in its tray, and the day it did. One stopped part-way stands from its first part on, with its
     * rows kept for the rest: in the trays it is a sowing of that day, also once the rest is recorded on a later one.
     */
    const firstPart = p => partsSown(p).find(x => isIsoDay(x.date)) || null;
    const trayLine = p => firstPart(p) || (doneOf(p, 'sow') ? lastWorkRecord(p, 'sow') : null);
    const trayDay = p => { const part = firstPart(p); return part ? part.date : doneOf(p, 'sow'); };
    /** Physical tray row position locked when a tray/rockwool sowing was recorded (#678). */
    function recordedTraySlot(p) {
      const rec = trayLine(p);
      const s = rec && rec.traySlot;
      if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
      if (!Number.isInteger(s.from) || s.from < 0 || !Number.isInteger(s.to) || !(s.to > s.from)) return null;
      if (!Number.isInteger(s.rows) || !(s.rows > 0) || !Number.isInteger(s.cols) || !(s.cols > 0)) return null;
      if (!Number.isInteger(s.cells) || !(s.cells > 0) || (s.medium !== 'plugs' && s.medium !== 'rockwool')) return null;
      if (typeof s.group !== 'string' || !s.group) return null;
      return {
        from: s.from,
        to: s.to,
        rows: s.rows,
        cols: s.cols,
        cells: s.cells,
        medium: s.medium,
        group: s.group,
        shared: s.shared === true,
        // a late sowing in a set of several trays: its tray and rows, counted from the set's first tray on the day it was sown (#1048)
        keep: s.keep === true && s.shared === true,
        more: typeof s.more === 'boolean' ? s.more : null,
        cropOut: typeof s.cropOut === 'boolean' ? s.cropOut : null,
        at: typeof rec.at === 'string' ? rec.at : '',
        day: trayDay(p)
      };
    }
    function sowPushState(p) {
      let at = p && p.date;
      let sowPush = null;
      let hardenPush = null;
      for (const kind of ['harden', 'sow']) {
        const rec = lastWorkRecord(p, kind);
        const f = rec && rec.follow;
        if (f && typeof f === 'object' && f.to === at && isIsoDay(f.from) && Number.isFinite(f.days)) {
          if (kind === 'harden') hardenPush = f;
          else sowPush = f;
          at = f.from;
        }
      }
      return { sowPush, hardenPush };
    }
    function hasFrozenNursery(p, tw) {
      if (tw) {
        const cyc = p && p.towerCycle;
        return !!(cyc && cyc.v === 1 && Number.isInteger(cyc.nurseryDays) && cyc.nurseryDays >= 0 && cyc.nurseryDays <= 366);
      }
      const snap = p && p.growingDefaults;
      return !!(snap && snap.v === 1 && snap.cropId === p.cropId && snap.crop && own(snap.crop, 'gh'));
    }
    /** Planned sowing baseline for a transplant already recorded sown, immune to later crop nursery-day edits (#675). */
    function recordedSowBaseline(p, gh, sowOwn, tw) {
      const doneSow = doneOf(p, 'sow');
      if (!doneSow) return null;
      const rec = lastWorkRecord(p, 'sow');
      const recPlanned = rec && isIsoDay(rec.planned) ? s2d(rec.planned) : null;
      const { sowPush, hardenPush } = sowPushState(p);
      // Only the sowing's own push moves its day: hardening off recorded late moves the field and what follows it (#1065).
      const pushShift = sowPush ? sowPush.days : 0;
      const sowOrigin = [hardenPush, sowPush].find(f => f && isIsoDay(f.sowOn) && f.sowOn < f.from);
      if (sowOrigin && !sowOwn) {
        return { planned: s2d(sowOrigin.sowOn), baseline: 'manual' };
      }
      if (recPlanned) {
        return { planned: pushShift ? addDays(recPlanned, pushShift) : recPlanned, baseline: 'recorded' };
      }
      if (sowOwn) {
        return { planned: sowOwn, baseline: 'manual' };
      }
      if (sowPush) {
        return { planned: s2d(doneSow), baseline: 'pushed' };
      }
      if (hasFrozenNursery(p, tw) && gh) {
        return { planned: hardenPush ? addDays(gh, -hardenPush.days) : gh, baseline: 'frozen' };
      }
      // An older sowing has no recorded planned day, so its lateness is uncertain (js/week.js adds no push for it).
      return { planned: s2d(doneSow), baseline: 'unknown' };
    }
    /** Unpushed planned sowing day used to keep sowings planned for different days apart when recorded dates meet (#1064). */
    function sowGroupPlannedDate(p, r) {
      if (!r || !r.plannedSow) return null;
      const doneSow = doneOf(p, 'sow'), part = firstPart(p);
      if (part && isIsoDay(part.planned)) return s2d(part.planned);   // put off once begun, it stays in its tray
      if (!doneSow) return r.plannedSow;
      const { sowPush, hardenPush } = sowPushState(p);
      const sowOrigin = [hardenPush, sowPush].find(f => f && isIsoDay(f.sowOn) && f.sowOn < f.from);
      if (sowOrigin && !r.sowSet) return s2d(sowOrigin.sowOn);
      const rec = lastWorkRecord(p, 'sow');
      if (rec && isIsoDay(rec.planned)) return s2d(rec.planned);
      if (sowPush) return addDays(s2d(doneSow), -sowPush.days);
      // r.plannedSow already leaves the late hardening's days out
      if ((sowPush || hardenPush) && hasFrozenNursery(p, r.tw)) return addDays(r.plannedSow, -(sowPush ? sowPush.days : 0));
      return hardenPush ? s2d(doneSow) : r.plannedSow;
    }

    // ── which crop / variety numbers apply to this planting ──
    // A planting may carry a snapshot of library values (growingDefaults) so a
    // later change to the Crop Library does not silently rewrite it.
    function growingRecord(p, kind) {
      const original = kind === 'crop' ? crop(p.cropId) : variety(p.varietyId), snap = p.growingDefaults;
      if (!original || !snap || snap.v !== 1 || snap.cropId !== p.cropId || (kind === 'variety' && snap.varietyId !== (p.varietyId || ''))) return original;
      const fields = snap[kind];
      if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return original;
      const result = { ...original };
      // An older planting that froze its nursery weeks also froze their original date arithmetic.
      if (kind === 'crop' && own(fields, 'gh') && !own(fields, 'startDays')) delete result.startDays;
      for (const [key, entry] of Object.entries(fields)) {
        if (!entry || typeof entry !== 'object') continue;
        if (entry.present === false) delete result[key]; else if (entry.present === true) result[key] = deepCopy(entry.value);
      }
      return result;
    }
    const growingCrop = p => growingRecord(p, 'crop');
    const varietyEnvironment = b => { if (!b || isRack(b) || isTower(b)) return ''; const t = (gardenOf(b) || {}).type; return t === 'field' ? 'field' : ['greenhouse', 'tunnel'].includes(t) ? 'greenhouse' : ''; };
    function varietyEnvironmentValid(config) {
      if (config == null) return true;
      if (typeof config !== 'object' || Array.isArray(config) || config.v !== 1) return false;
      for (const env of ['field', 'greenhouse']) {
        const values = config[env];
        if (values == null) continue;
        if (typeof values !== 'object' || Array.isArray(values)) return false;
        for (const key of VARIETY_ENV_FIELDS) {
          if (!own(values, key)) continue;
          const v = values[key];
          if (typeof v !== 'number' || !Number.isFinite(v) || v < (key === 'gh' ? 0 : 0.01) || (key === 'rowsPerBed' && Number.isNaN(rowsPerBedValue(v))) || (['dtm', 'hw'].includes(key) && (!Number.isInteger(v) || v < 1))) return false;
        }
      }
      return true;
    }
    const varietyEnvironmentProfile = (v, b) => { const cfg = v && v.environmentDefaults; return cfg && varietyEnvironmentValid(cfg) ? cfg[varietyEnvironment(b)] || null : null; };
    function growingVariety(p) {
      const v = growingRecord(p, 'variety'), profile = varietyEnvironmentProfile(v, plantingBed(p));
      if (!profile) return v;
      const result = { ...v };
      for (const key of VARIETY_ENV_FIELDS) if (own(profile, key)) result[key] = profile[key];
      if (profile.dtm > 0) result.timingMode = 'manual';
      return result;
    }

    const fieldDateOf = p => { const b = bedOf(p.bedId), c = growingCrop(p); return doneOf(p, 'field') || ((isRack(b) || (c && c.micro)) ? doneOf(p, 'sow') : null) || p.date; };

    // ── days to maturity: the crop's figure, the variety's, the supplier's clock ──
    const fieldSeasonFor = c => c && ['cool', 'warm', 'none'].includes(c.fieldSeason) ? c.fieldSeason : lib.fieldSeasons[c && c.id] || 'none';
    function harvestModeFor(c, v, p) {
      for (const o of [p, v]) {
        if (!o) continue;
        if (o.harvestMode === 'season' || o.harvestMode === 'window') return o.harvestMode;
        if (hasHarvestDays(o)) return 'window';
      }
      const determinate = v && (v._determinate != null ? v._determinate === true : /\bdeterminate\b/i.test(String(v.notes || '')) && !/\bindeterminate\b/i.test(String(v.notes || '')));
      if (c && ['tomato', 'tomato_cherry'].includes(c.id) && determinate) return 'window';
      return c && c.harvestMode === 'season' ? 'season' : 'window';
    }

    /** Layer 1 — crop numbers with variety, garden and per-planting overrides. */
    function baseEffective(p) {
      const c = growingCrop(p), b = plantingBed(p);
      if (!c || !b) return null;
      const vv = growingVariety(p), v = vv && vv.cropId === p.cropId ? vv : null, profile = varietyEnvironmentProfile(v, b);
      const e = { ...c, vname: '' }, published = guideFor(c);
      if (published) e.dtm = published.dtm;
      if (profile && own(profile, 'gh')) { e.gh = profile.gh; e.startDays = profile.startDays; }
      if (v) {
        if (v.rowsPerBed != null) e.rowsPerBed = v.rowsPerBed;
        if (v.towerSitePreferenceEnabled === true && v.towerUsedSites != null) e.towerUsedSites = v.towerUsedSites;
        if (v.dtm > 0) e.dtm = v.dtm;
        if (v.inRow > 0) e.inRow = v.inRow;
        if (v.rowSp > 0) e.rowSp = v.rowSp;
        if (v.germ > 0) e.germ = v.germ;
        // N1: a variety's own seeds a cell, typed on Crop data. None is written by anything else.
        if (v.spc > 0) e.spc = v.spc;
        if (v.cost1000 > 0) e.seed1000 = v.cost1000;
        if (v.hw > 0) e.hw = v.hw;
        if (v.seedsPerFt > 0 && e.method === 'DS') e.seedsFt = v.seedsPerFt;
        e.vname = v.active === false || v.deleted === true ? '' : v.name;
      }
      e.dtm = positive(e.dtm, 30); e.hw = nonNegative(e.hw); e.baseDtm = e.dtm;
      const date = s2d(fieldDateOf(p));
      if (!validDate(date)) return null;
      if (isTower(b)) {
        e.dtm = Math.max(1, Math.round(positive(e.towerDays, e.dtm)));
        const cyc = p.towerCycle;
        e.ghDays = cyc && cyc.v === 1 && Number.isInteger(cyc.nurseryDays) && cyc.nurseryDays >= 0 && cyc.nurseryDays <= 366 ? cyc.nurseryDays : nonNegative(e.rockwoolDays, 21);
        e.method = 'TP';
      } else if (isRack(b) || c.micro) e.method = 'DS';
      else e.dtm = Math.max(1, Math.round(e.dtm));
      if (Number.isFinite(+p.dtm) && p.dtm > 0) e.dtm = Math.round(+p.dtm);
      if (p.hw != null && p.hw !== '' && Number.isFinite(+p.hw) && +p.hw >= 0) e.hw = Math.round(+p.hw);
      e.summerOK = !!(v && v.summerOK);
      e.harvestMode = harvestModeFor(c, v, p);
      return e;
    }

    /** Layer 2 — a selected variety uses its printed catalog clock unless told otherwise. */
    const TIMING_MODES = ['catalog', 'manual', 'learned'];
    const wholeDays = x => x !== '' && x != null && Number.isInteger(+x) && +x > 0 && +x <= 3650 ? +x : null;
    function catalogInfo(entry) {
      const min = wholeDays(entry.printedMin ?? entry.dtmMin ?? entry.catalogDtm ?? entry.dtm);
      const max = wholeDays(entry.printedMax ?? entry.dtmMax ?? entry.catalogDtmMax ?? entry.dtm2) || min;
      const stated = entry.basis || entry.dtmBasis || entry.catalogMaturityBasis || entry.dtmFrom;
      const basis = STARTS.includes(stated) ? stated
        : entry._basisFromText || basisFromText(entry.sourceText || entry.catalogSourceText || entry.dtmText || entry.catalogDtmText || '');
      // What the supplier's page text suggests when no starting point is stated (see catalogDays).
      const pageTextBasis = entry._pageTextBasis || basisFromText(entry.sourceText || entry.catalogSourceText || '');
      return { printedMin: min, printedMax: max, basis, said: STARTS.includes(stated), pageTextBasis, harvestStage: entry.harvestStage || entry.catalogHarvestStage || 'unspecified', catalogStatus: entry.catalogStatus || '', needsCropReview: entry.needsCropReview === true };
    }
    function catalogSource(v) {
      if (!v) return null;
      if (['url', 'snapshot'].includes(v.catalogSourceChoice)) {
        const value = wholeDays(v.catalogDtm) || wholeDays(v.catalogDtmMax) ? catalogInfo(v) : null;
        if (value) { value.basis = v.catalogMaturityBasis || 'unspecified'; value.said = STARTS.includes(value.basis); value.harvestStage = v.catalogHarvestStage || 'unspecified'; }
        return value;
      }
      if (wholeDays(v.catalogDtm) || wholeDays(v.catalogDtmMax)) {
        const value = catalogInfo(v);
        // Older builds copied one crop's convention onto unrelated varieties.
        if (/peione-parsley-seed-5551/.test(v.maturitySource || '') && v.cropId !== 'parsley' && !v.catalogId) { value.basis = v._catalogTextBasis || basisFromText(v.catalogSourceText || ''); value.said = false; }
        return value;
      }
      return null; // bundled-catalog SKU lookup is not part of this build
    }
    /**
     * Printed catalog days converted to days from the field date.
     * When the variety does not say where its days are counted from,
     * the supplier page text is searched for "from sowing" / "from transplant"
     * and the match decides. That guess can be wrong (a page that says "weeks
     * from sowing to transplant" reads as a seed clock), so the result records
     * `inferred` and the planner flags it.
     */
    function catalogDays(source, c, { method, environment, environmentReviewed, nurseryDays, rule }) {
      if (source.catalogStatus === 'legacy-invalid' || source.needsCropReview || !source.printedMin) return null;
      if (source.printedMax && source.printedMax < source.printedMin) return null;
      if (['tower', 'living-tray'].includes(environment) && environmentReviewed !== true) return null;
      // Who says where the printed days start: the variety itself, then the crop's rule on the list.
      // Only where neither speaks is the page text read for it, and the result marked as a guess.
      const stated = STARTS.includes(source.basis), set = !!(rule && rule.set) && source.said !== true;
      const basis = set ? rule.from : stated ? source.basis : (options.inferBasisFromPageText !== false ? source.pageTextBasis : 'unspecified');
      if (method === 'DS' && basis === 'transplant') return null;
      const turn = inBed(source.printedMin, basis, method, nurseryDays, rule ? rule.less : START_LESS);
      if (turn.days < 1) return null;
      return { days: turn.days, basis, conversion: turn.conversion, off: turn.off, inferred: !set && !stated && basis !== 'unspecified', by: source.said === true ? 'variety' : set ? 'crop' : stated ? 'variety' : basis !== 'unspecified' ? 'guess' : 'none', printed: source.printedMin, nurseryDays };
    }
    /** Days between sowing and going into the bed: recorded dates, manual sowing day, tower cycle nursery days, or crop default. */
    function nurseryOf(p, e, c, b) {
      const sow = doneOf(p, 'sow');
      const field = doneOf(p, 'field');
      if (sow && field && s2d(field) >= s2d(sow)) return dayDiff(s2d(field), s2d(sow));
      const baseDays = isTower(b) ? Math.max(0, Math.round(e.ghDays ?? c.rockwoolDays ?? 21)) : Math.max(0, Math.round((e.gh || 0) * 7));
      const planned = s2d(p.date);
      if (sow && validDate(planned)) {
        const rec = lastWorkRecord(p, 'sow');
        const recPlanned = rec && isIsoDay(rec.planned) ? s2d(rec.planned) : null;
        if (recPlanned) {
          const { sowPush, hardenPush } = sowPushState(p);
          const pushShift = (sowPush ? sowPush.days : 0) + (hardenPush ? hardenPush.days : 0);
          const anchor = pushShift ? addDays(recPlanned, pushShift) : recPlanned;
          if (anchor < planned) return dayDiff(planned, anchor);
        }
      }
      if (baseDays > 0 && typeof p.sowOn === 'string' && validDate(s2d(p.sowOn)) && validDate(planned) && s2d(p.sowOn) < planned) {
        const sowOwn = s2d(p.sowOn);
        const target = field && validDate(s2d(field)) ? s2d(field) : planned;
        if (target >= sowOwn) return dayDiff(target, sowOwn);
      }
      return baseDays;
    }
    function timingMode(p, v) {
      if (TIMING_MODES.includes(p && p.timingMode)) return p.timingMode;
      if (TIMING_MODES.includes(v && v.timingMode)) return v.timingMode;
      return v ? 'catalog' : 'manual';
    }
    function withCatalogTiming(p) {
      const v = growingVariety(p), mode = timingMode(p, v);
      const e = baseEffective(mode === 'learned' ? { ...p, dtm: undefined } : p);
      if (!e) return e;
      const c = growingCrop(p), b = bedOf(p.bedId);
      const result = { mode, activeMode: 'manual', days: e.dtm };
      if (c && b && mode !== 'manual') {
        const source = v && v.cropId === p.cropId ? catalogSource(v) : null;
        result.activeMode = 'fallback';
        if (source) {
          const environment = isTower(b) ? 'tower' : isRack(b) ? 'living-tray' : 'field';
          const reviewed = p.timingEnvironmentReviewed === true || (v.timingEnvironmentReviewed && v.timingEnvironmentReviewed[environment] === true);
          const nurseryDays = nurseryOf(p, e, c, b);
          const conv = catalogDays(source, c, { method: isTower(b) ? 'TP' : e.method, environment, environmentReviewed: reviewed, nurseryDays: (isTower(b) ? 'TP' : e.method) === 'TP' ? nurseryDays : 0, rule: startRule(p.cropId) });
          if (conv) {
            Object.assign(result, { activeMode: 'catalog', baseDays: conv.days, days: Math.max(1, Math.round(conv.days)), printed: conv.printed, basis: conv.basis, conversion: conv.conversion, inferredBasis: conv.inferred, nurseryDays: conv.nurseryDays, off: conv.off, basisBy: conv.by });
            e.baseDtm = conv.days;
          }
        }
      }
      e.catalogTiming = result; e.dtm = result.days;
      return e;
    }
    const computed = p => withCatalogTiming(p);

    // ── the figures of Crop data (`assumptions`): the grower's own days to harvest, by growing condition ──
    // plan.assumptions = { v: 1, crops: { cropId: { field|tunnel|heated|tower: { dtm } } }, varieties: { varietyId: {…} } }
    // Order of authority: a number typed on the planting, then the grower's number for the variety,
    // then the variety's own figure (the supplier's, or one kept on the variety), then the grower's
    // number for the crop, then the library default. A number from the list is used as it is:
    // no month or house factor is laid over it.
    const ENVS = ['field', 'tunnel', 'heated', 'tower'];
    const envOf = b => !b || isRack(b) || isCt(b) && false ? '' : isTower(b) ? 'tower' : ({ field: 'field', tunnel: 'tunnel', greenhouse: 'heated' })[(gardenOf(b) || {}).type] || (isRack(b) ? '' : 'field');
    const listed = (kind, id, env) => { const a = S.assumptions, x = a && a[kind] && a[kind][id] && a[kind][id][env]; return x && Number.isFinite(+x.dtm) && +x.dtm > 0 ? Math.round(+x.dtm) : null; };
    const pinned = p => Number.isFinite(+p.dtm) && +p.dtm > 0;
    // ── where days start ──
    // plan.assumptions.starts = { cropId: { from: 'transplant' | 'seed' | 'direct', less: days } }
    //   transplant  the figure is days in the bed
    //   seed        the figure counts from sowing in the nursery: the nursery time comes off
    //   direct      the figure is for seed sown in place: as a transplant the crop is in the bed `less` days fewer
    // A variety that says where its own printed days start keeps that. A crop with no rule set counts
    // from the day it goes in the bed, unless the supplier's page text suggested otherwise (shown as a guess).
    function startRule(cropId) {
      const x = S.assumptions && S.assumptions.starts ? S.assumptions.starts[cropId] : null;
      const from = x && STARTS.includes(x.from) ? x.from : null, less = x && x.less != null && Number.isFinite(+x.less) && +x.less >= 0 ? Math.round(+x.less) : null;
      return { from: from || 'transplant', less: less == null ? START_LESS : less, set: !!from, lessSet: less != null };
    }
    /** Can this crop's starting point be chosen at all? Sown in place, or planted as a bulb, clove, piece or bought plant, it cannot. */
    const plantedMat = c => !!c && ['bulb', 'clove', 'piece'].includes(c.plantingMaterial || (c.material === 'bulb' ? 'bulb' : 'seed'));
    const startFixed = c => !c ? 'sown' : c.micro ? 'tray' : plantedMat(c) || c.plantingMaterial === 'plant' ? 'planted' : c.method === 'TP' ? null : 'sown';
    /** The published starting point for a crop, where a guide gives one and the crop's can be chosen. */
    const startHint = cropId => { const c = crop(cropId); return c && !startFixed(c) && lib.guide && lib.guide.startFor ? lib.guide.startFor(c) : null; };
    /** Where the numbers in a row of the list start. */
    const rowStart = (c, v, rule) => startFixed(c) ? 'transplant' : v && STARTS.includes(v.catalogMaturityBasis) ? v.catalogMaturityBasis : rule.from;
    /** Does the variety bring its own days to harvest for this planting? */
    function varietyFigure(p, e) {
      const v = growingVariety(p);
      if (!v || v.cropId !== p.cropId) return null;
      if (e.catalogTiming && e.catalogTiming.activeMode === 'catalog') return 'supplier';
      return v.dtm > 0 ? 'variety' : null;
    }
    // ── what is picked, and what it is sold as: the second half of the list ──
    // plan.assumptions.sell  = { cropId: { unit, price, pattern, days, keep, share, turnover, house, looked } }
    // plan.assumptions.sellV = { varietyId: { unit, price } }
    // and a yield beside the days in a cell of it: assumptions.crops[cropId][env].yield (the same for varieties)
    //   pattern   spread  the yield is a total, picked evenly over the harvest days (held, and taken to demand)
    //             weekly  the yield is what is picked each week, for as many weeks as the harvest lasts
    //             once    the yield is a total, all of it counted the day the crop is ready
    //   days      harvest days · keep  weeks it stores after picking · share  the marketable part, in percent
    //   turnover  days the ground is held after the last harvest
    //   until     a crop picked to the season's end: the last picking, as a month and day, for each place that has one
    //             ({ field: '10-31', heated: '11-25' }). It stands for the season's end there; a place with none keeps it
    //   house     true: the crop is marked as partly kept for personal use (a crop whose share is under 100 is shown so without it)
    //   looked    the year its figures were last looked at and said to be right
    // Nothing set means the crop's own figures. The two marks are words about the line: no figure is worked out from them.
    //   things    more than one thing sold from the crop: { thingId: { id, n, name, from, place, unit, price, pattern, days, share, yield,
    //             counted, weighs, holds, of, before } }. The line itself is the first thing; these are the others (thingsOf, below).
    //   young     a cane stand (a perennial crop) by its age: [the percent of a mature stand's yield it gives the year it is planted,
    //             the percent the year after]; from the third year it gives all of it. Each is the grower's; an empty one is the published
    //             figure where there is one (YOUNG, below), else all of it. Read only for a stand whose year is typed (standAge).
    // settings.houseKeeps === false is the farm's own switch: nothing is kept for personal use, and all that is packed counts as sold.
    const PATTERNS = ['spread', 'weekly', 'once'];
    const amount0 = x => x != null && x !== '' && Number.isFinite(+x) && +x >= 0 ? +x : null;
    const word = x => typeof x === 'string' && x.trim() ? x.trim() : null;
    function sellRule(cropId) {
      const x = (S.assumptions && S.assumptions.sell && S.assumptions.sell[cropId]) || {}, share = amount0(x.share), turn = amount0(x.turnover);
      return { unit: word(x.unit), price: amount0(x.price), pattern: PATTERNS.includes(x.pattern) ? x.pattern : null, days: wholeDays(x.days), keep: amount0(x.keep),
        share: share != null && share <= 100 ? share : null, turnover: turn == null ? null : Math.round(turn), house: x.house === true ? true : null, looked: Number.isInteger(x.looked) ? x.looked : null, until: untilOf(x.until), young: youngOf(x.young) };
    }
    /** A line's shares for a young stand: [the year it is planted, the year after], each a percent 0 to 100 or null; null for none. */
    function youngOf(x) {
      if (!Array.isArray(x)) return null;
      const out = [0, 1].map(i => { const n = x[i]; return n != null && n !== '' && Number.isFinite(+n) && +n >= 0 && +n <= 100 ? +n : null; });
      return out.some(n => n != null) ? out : null;
    }
    /** A line's last pickings by place: { field: '10-31', … } with only the places that hold a month and day; null for none. */
    function untilOf(x) {
      if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
      const out = {};
      for (const env of ENVS) if (validMonthDay(x[env])) out[env] = x[env];
      return Object.keys(out).length ? out : null;
    }
    const sellsAll = settings.houseKeeps === false;
    function sellVRule(varietyId) {
      const x = (varietyId && S.assumptions && S.assumptions.sellV && S.assumptions.sellV[varietyId]) || {};
      return { unit: word(x.unit), price: amount0(x.price) };
    }
    // ── E2d: a figure of the list that says the rows, or the spacing, it was typed for ──
    // A sown crop's figure on the list is for a foot of a bed. Typed in the card's box ("A 30-ft bed of 2 rows gives") it says those
    // rows beside it (`rows`), and a planting then gives it in proportion to its own rows: the row-foot yield, figure ÷ rows, is what
    // holds. A figure typed a plant says the spacing in the row it was typed at (`inRow`), and is held a row-foot the same way where
    // a planting's spacing differs. A figure that says neither is read as it always was: where the two are equal the factor is
    // exactly 1, so nothing moves by a bit. Soil beds only: a tower, a crate and a tray are counted as before.
    const listedCell = (kind, id, env) => { const a = S.assumptions, x = a && a[kind] && a[kind][id] && a[kind][id][env]; return x && typeof x === 'object' ? x : null; };
    const forRows = v => Number.isSafeInteger(v) && v >= 1 && v <= 1000 ? v : null, forInRow = v => typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
    const heldScale = (cell, basis, r) => !cell || r.tw || r.ct || r.rack ? 1 : basis === 'ft' && forRows(cell.rows) ? r.totalRows / forRows(cell.rows) : basis === 'plant' && forInRow(cell.inRow) ? r.inRow / forInRow(cell.inRow) : 1;
    const listedYield = (kind, id, env) => { const a = S.assumptions, x = a && a[kind] && a[kind][id] && a[kind][id][env]; return x ? amount0(x.yield) : null; };
    /** The harvest days a total is spoken of over: what turns a total into a weekly figure and back. */
    const nominalDays = c => c.harvestBy === 'list' ? Math.max(1, c.hw) : c.harvestMode === 'season' ? positive(c.yieldDays, positive(c.hw, 1)) : Math.max(1, nonNegative(c.hw));
    const ownHarvest = o => !!o && (o.harvestMode === 'season' || o.harvestMode === 'window' || hasHarvestDays(o));
    /** The list's harvest days reach a planting that has none of its own, and whose variety brings none. */
    function withHarvestRule(p, e) {
      if (!e || e.micro) return e;
      const days = sellRule(p.cropId).days;
      if (days == null || ownHarvest(p)) return e;
      const b = plantingBed(p), v = growingVariety(p);
      if (!b || isRack(b) || (v && v.cropId === p.cropId && ownHarvest(v))) return e;
      return { ...e, hw: days, harvestMode: 'window', harvestBy: 'list', harvestWas: { mode: e.harvestMode, hw: e.hw } };
    }
    const effective = p => withHarvestRule(p, effectiveDays(p));
    function effectiveDays(p) {
      const e = computed(p);
      if (!e || !S.assumptions || pinned(p)) return e;
      const b = plantingBed(p), env = envOf(b);
      if (!env || isRack(b) || e.micro) return e;
      const v = variety(p.varietyId), own = v && v.cropId === p.cropId ? v : null, mineV = own ? listed('varieties', v.id, env) : null;
      // A number from the list counts from where its row says days start; what the planting needs is days in the bed.
      const mine = (typed, level) => {
        const rule = startRule(p.cropId), c = growingCrop(p), method = isTower(b) ? 'TP' : e.method, basis = rowStart(c, level === 'variety' ? own : null, rule);
        const turn = inBed(typed, basis, method, method === 'TP' ? nurseryOf(p, e, c, b) : 0, rule.less);
        return { ...e, dtm: Math.max(1, turn.days), assumed: { level, env, typed, basis, off: turn.off, conversion: turn.conversion } };
      };
      if (mineV) return mine(mineV, 'variety');
      if (varietyFigure(p, e)) return e;
      const mineC = listed('crops', p.cropId, env);
      return mineC ? mine(mineC, 'crop') : e;
    }
    /**
     * One cell of the list: days to harvest for a crop (or one of its varieties) in one growing condition.
     * `fallback` is what the planner uses when the grower has set nothing.
     */
    function timingFor(cropId, varietyId, env) {
      const bed = (S.beds || []).find(b => b.active !== false && envOf(b) === env && !isRack(b) && !isCt(b)) || (S.beds || []).find(b => b.active !== false && envOf(b) === env);
      const v = varietyId ? variety(varietyId) : null, mine = varietyId ? listed('varieties', varietyId, env) : listed('crops', cropId, env);
      if (!bed || !crop(cropId)) return { mine, fallback: null, value: mine, source: 'none' };
      const probe = { id: '\u0000probe', cropId, bedId: bed.id, date: `${positive(settings.year, new Date().getFullYear())}-06-15`, ...(v ? { varietyId: v.id } : {}) };
      const e = computed(probe);
      if (!e) return { mine, fallback: null, value: mine, source: 'none' };
      const figure = v ? varietyFigure(probe, e) : null, published = guideFor(crop(cropId));
      const base = e.catalogTiming && e.catalogTiming.activeMode === 'catalog' ? e.catalogTiming.baseDays : isTower(bed) ? positive(e.towerDays, e.baseDtm) : e.baseDtm;
      let inBedDays = Math.max(1, Math.round(base)), source = figure || (published && !(isTower(bed) && e.towerDays > 0) ? 'guide' : 'library');
      // A variety with no figure of its own takes whatever the crop row says.
      if (v && !figure) { const c = timingFor(cropId, null, env); inBedDays = c.bed; source = c.mine ? 'crop-mine' : 'crop'; }
      // The row's numbers are shown, and typed, counted from where the row says days start. `bed` is what a planting gets.
      const c0 = crop(cropId), rule = startRule(cropId), fixed = startFixed(c0), method = isTower(bed) ? 'TP' : e.method, ct = e.catalogTiming || {};
      const nursery = method === 'TP' && !fixed ? nurseryOf(probe, e, growingCrop(probe), bed) : 0;
      // The supplier's figure is shown by the start it is being read with (a guess included); a number of the grower's own by the row's.
      const read = figure === 'supplier' && !fixed && !mine, start = read ? (STARTS.includes(ct.basis) ? ct.basis : 'transplant') : rowStart(c0, v && v.cropId === cropId ? v : null, rule);
      const by = fixed ? 'fixed' : read ? ct.basisBy : v && v.cropId === cropId && STARTS.includes(v.catalogMaturityBasis) ? 'variety' : rule.set ? 'crop' : 'none';
      const off = inBed(0, start, method, nursery, rule.less).off;
      const fallback = figure === 'supplier' ? ct.printed : inBedDays + off, days = mine ? Math.max(1, mine - off) : inBedDays;
      return { mine, fallback, value: mine || fallback, bed: days, nursery, total: nursery + days, off, start, startBy: by, fixed, less: rule.less, method,
        source, guide: source === 'guide' ? published : null, printed: figure === 'supplier' ? ct.printed : null, basis: figure === 'supplier' ? ct.basis : null };
    }

    // ── field-season rules ──
    function fieldPlantingWindow(b, year) {
      const g = gardenOf(b) || {}, kind = g.growingEnvironment && g.growingEnvironment.v === 1 ? g.growingEnvironment.kind : null;
      const outdoor = kind ? kind === 'outdoor' : g.type === 'field' || (g.type === 'towers' && g.frost === true);
      if (!b || isRack(b) || !outdoor || !Number.isInteger(year)) return { from: null, to: null };
      const starts = [monthDayDate(year, settings.firstCoolField) || monthDayDate(year, '04-15'), monthDayDate(year, settings.firstWarmField) || monthDayDate(year, '05-01')].filter(validDate);
      return { from: starts.length ? minDate(starts) : null, to: monthDayDate(year, settings.lastOutdoorField) || monthDayDate(year, '10-01') };
    }
    const rowCoverAdvance = (o, b, c) => {
      const raw = o && o.rowCoverAdvance, n = raw == null || raw === '' ? 0 : (Number.isSafeInteger(+raw) && +raw >= 0 && (typeof raw === 'number' || (typeof raw === 'string' && raw.trim())) ? +raw : null);
      return o && o.rowCover === true && b && !isRack(b) && !(c && c.micro) && fieldGardenFor(b).type === 'field' && n != null ? n : 0;
    };
    function firstFieldDate(c, b, year, options = {}, frost = true) {   // frost false: without the last spring frost's term (fieldFrostOnly)
      if (!c || !b || !Number.isInteger(year)) return null;
      const g = fieldGardenFor(b), starts = [], win = gWindow(g, year), category = fieldSeasonFor(c), advance = rowCoverAdvance(options, b, c);
      const shift = d => { const earlier = addDays(d, -advance); return validDate(earlier) ? earlier : d; };
      if (win.open) starts.push(win.open);
      if (!isRack(b) && !c.micro && g.type === 'field' && (validMonthDay(c.firstSafeField) || category !== 'none')) {
        starts.push(shift(monthDayDate(year, validMonthDay(c.firstSafeField) ? c.firstSafeField : settings[category === 'warm' ? 'firstWarmField' : 'firstCoolField']) || monthDayDate(year, category === 'warm' ? '05-01' : '04-15')));
      }
      if (frost && c.frostTender && g.frost) starts.push(shift(addDays(frostDates(year).last, -finite(g.frostOffset))));
      const requested = s2d(options.earliestField);
      if (validDate(requested)) starts.push(requested);
      return starts.length ? maxDate(starts) : null;
    }
    const lastFieldDate = (c, b, year) => c && c.micro ? null : fieldPlantingWindow(b, year).to;
    /** First sound planting date for `c` in `b` on or after `date`: advances an early outdoor or closed-garden drop to the season floor. */
    function firstSoundDate(c, b, date, options = {}) {
      if (!c || !b || !validDate(date)) return null;
      if (options && options.established === true) return date;
      const year = date.getFullYear();
      const floors = [date];
      const first = firstFieldDate(c, b, year, options, true);
      if (validDate(first)) floors.push(first);
      const sheltered = shelterValid(b) && (isTower(b) || isCt(b));
      if (!isRack(b) && !c.micro && !sheltered) {
        const win = fieldPlantingWindow(b, year);
        if (validDate(win.from)) floors.push(win.from);
      }
      return maxDate(floors);
    }

    // ── harvest period ──
    const blackoutOf = c => c.blackout === null ? null : (c.blackout || lib.blackout[c.id] || null);
    function blackoutDates(c, year) {
      const b = blackoutOf(c);
      if (!b || !validMonthDay(b[0]) || !validMonthDay(b[1])) return null;
      return { from: monthDayDate(year, b[0]), to: monthDayDate(b[1] < b[0] ? year + 1 : year, b[1]) };
    }
    function blackoutOverlapDays(c, a, b, v, g) {
      if (!validDate(a) || !validDate(b) || b < a || (v && v.summerOK) || (g && gGap(g) === 'none')) return 0;
      let n = 0;
      for (let y = a.getFullYear() - 1; y <= b.getFullYear(); y++) {
        const bo = blackoutDates(c, y);
        if (!bo) continue;
        const s = Math.max(a, bo.from), e = Math.min(b, bo.to);
        if (e >= s) n += dayDiff(e, s) + 1;
      }
      return n;
    }
    /** First fall frost in `g` that hits a frost-tender planting exposed from `exposed` with first harvest `first`. */
    function fallFrostFor(g, exposed, first) {
      const fy = exposed.getFullYear();
      const off = finite(g.frostOffset);
      const f0 = addDays(frostDates(fy).first, off);
      return first.getFullYear() > fy && exposed > f0 ? addDays(frostDates(fy + 1).first, off) : f0;
    }
    function seasonHarvestEnd(c, b, exposed, first, p) {
      const g = gardenOf(b) || {};
      const year = first.getFullYear();
      const ends = [new Date(year, 11, 31)];
      const win = gWindow(g, year);
      if (win.close) ends.push(win.close);
      // the grower's own last picking for the place stands for the season's end there, in place of the frost's and the crop record's; the
      // garden's close still bounds it, since nothing is picked in a closed garden (the card says so beside the date)
      const mine = p ? lineEnd(p, b, year, first) : null;
      if (mine) ends.push(mine);
      else {
        if (c.frostTender && g.frost) ends.push(fallFrostFor(g, exposed, first));
        const custom = monthDayDate(year, c.harvestUntil);
        if (custom) ends.push(custom);
      }
      return minDate(ends);
    }
    /** The farm's own last picking for a place, as a month and day; null until the grower sets it. */
    function farmLastPicking(env) {
      const lp = settings.lastPicking;
      if (!lp || typeof lp !== 'object' || Array.isArray(lp) || lp.v !== 1 || !ENVS.includes(env)) {
        return null;
      }
      return typeof lp[env] === 'string' && validMonthDay(lp[env]) ? lp[env] : null;
    }
    /** The crop line's own last picking for the place a planting is in, or the farm's where the crop sets none, as a date of the
     *  year; null where neither is set, or where the planting or its variety carries a harvest window of its own (it does not follow the line).
     *  Where the date is the farm's and falls before the planting's first picking, it does not stand in. */
    function lineEnd(p, b, year, first) {
      const rule = sellRule(p.cropId);
      const until = rule.until;
      const env = b && !isRack(b) ? envOf(b) : '';
      const own = until && env ? until[env] : null;
      const md = own || (env ? farmLastPicking(env) : null);
      if (!md || ownHarvest(p) || rule.pattern === 'once') return null;   // a crop cleared in one day has no last picking
      const v = growingVariety(p);
      if (v && v.cropId === p.cropId && ownHarvest(v)) return null;
      const day = monthDayDate(year, md);
      if (!own && day && validDate(first) && dayDiff(day, first) < 0) {
        return null;
      }
      return day;
    }
    // ── the first fall frost, in open ground ──
    /** Is a garden open ground, where a frost-tender crop dies at the first fall frost? Not under cover, whatever its frost days. */
    function openGround(g) {
      if (!g || !g.frost) return false;
      const kind = g.growingEnvironment && g.growingEnvironment.v === 1 ? g.growingEnvironment.kind : null;
      return kind ? kind === 'outdoor' : g.type === 'field' || g.type === 'towers';
    }
    /**
     * Where a crop picked to the season's end stops in a place when its line sets no date there: { date, by, frost, close }. by: 'frost'
     * (the first fall frost), 'cover' (the frost and the days a covered garden keeps it off), 'close' (the garden closes), 'farm'
     * (the farm's own last picking for the place), 'record' (the crop record's own "picked until") or 'year' (the plan's year ends).
     * frost: in open ground, the day the first fall frost cuts short a date set past it; null under cover. close: the day the garden
     * closes, which ends a date set past it too (nothing is picked in a closed garden); null when it sets none. Read from the place's
     * first space, as timingFor reads days; null with none.
     */
    function seasonEndOf(cropId, env, year) {
      const c = crop(cropId), here = b => b.active !== false && (gardenOf(b) || {}).active !== false && envOf(b) === env && !isRack(b);
      const bed = (S.beds || []).find(b => here(b) && !isCt(b)) || (S.beds || []).find(here);
      if (!c || !bed || !Number.isInteger(year)) return null;
      const g = gardenOf(bed) || {}, win = gWindow(g, year), ends = [], frost = c.frostTender && g.frost ? addDays(frostDates(year).first, finite(g.frostOffset)) : null;
      const farm = sellRule(cropId).pattern === 'once' ? null : monthDayDate(year, farmLastPicking(env));
      if (win.close) ends.push([win.close, 'close']);
      if (farm) ends.push([farm, 'farm']);
      else {
        if (frost) ends.push([frost, openGround(g) ? 'frost' : 'cover']);
        const custom = monthDayDate(year, c.harvestUntil);
        if (custom) ends.push([custom, 'record']);
      }
      ends.push([new Date(year, 11, 31), 'year']);
      ends.sort((a, b) => a[0] - b[0]);
      return { date: ends[0][0], by: ends[0][1], frost: frost && openGround(g) ? frost : null, close: win.close || null };
    }
    /** The day the first fall frost ends a frost-tender crop's harvest in open ground, for a planting exposed from `exposed` with first harvest `first`; null elsewhere. */
    function frostEnd(c, b, exposed, first) {
      const g = gardenOf(b);
      return c && c.frostTender && b && !isRack(b) && openGround(g) ? fallFrostFor(g, exposed, first) : null;
    }

    // A perennial or established stand shares one identity across season records.
    const turnoverDays = () => Math.max(0, Math.round(finite(settings.turnover, 7)));
    const turnoverFor = p => {
      if (p && p.turnover != null) return Math.max(0, Math.round(finite(p.turnover, turnoverDays())));
      const mine = p ? sellRule(p.cropId).turnover : null;
      return mine != null ? mine : turnoverDays();
    };
    const isStandingCrop = (p, r) => !!p && (p.established === true || isPerennial((r && r.c) || growingCrop(p)));
    const standKey = p => isStandingCrop(p) ? (p.standId || p.id) : null;
    const standMates = p => { const key = standKey(p); return [p, ...plantingsIn(p.bedId).filter(q => q !== p && standKey(q) === key)]; };
    function standEndDate(p) {
      if (!standKey(p)) return null;
      const models = standMates(p), actual = models.map(clearDateOf).filter(validDate);
      const ends = actual.length ? actual : models.map(q => s2d(q.standEnd)).filter(validDate);
      return ends.length ? minDate(ends) : null;
    }
    function harvestPeriod(c, b, field, p, shelteredTill) {
      if (c.micro && isRack(b)) { const first = addDays(field, c.dtm); return { harvestMode: 'window', first, last: first, modeledLast: first, automaticEnd: first, harvestDays: 1, expectedDays: 1, removal: null }; }
      const mode = harvestModeFor(c, null, p), first = addDays(field, c.dtm);
      const exposed = shelteredTill && shelteredTill > field ? shelteredTill : field;
      const automaticEnd = mode === 'season' ? seasonHarvestEnd(c, b, exposed, first, p) : addDays(first, Math.max(0, c.hw - 1));
      const explicit = s2d(p.harvestEnd), own = validDate(explicit), modeledLast = own ? explicit : automaticEnd, removal = standEndDate(p);
      const last = removal && removal < modeledLast ? removal : modeledLast;
      const expectedDays = Math.max(mode === 'season' ? positive(c.yieldDays, positive(c.hw, 1)) : 0, dayDiff(automaticEnd, first) + 1);
      // In open ground the first fall frost ends a frost-tender crop's harvest where its days would run past it (calcRaw decides,
      // knowing what was recorded and where the planting stands). A last day of the planting's own stands over it.
      const frost = own ? null : frostEnd(c, b, exposed, first);
      return { harvestMode: mode, first, last, modeledLast, automaticEnd, harvestDays: Math.max(0, dayDiff(last, first) + 1), expectedDays, removal,
        frost: frost && last > frost ? { day: frost, planned: last, plannedDays: Math.max(0, dayDiff(last, first) + 1) } : null };   // to a stand's end, where it comes first
    }

    // ── mixed beds: one planting per row range / length block ──
    function bedSplitGeometry(p, b) {
      const x = p && p.bedLayout;
      if (x == null) return null;
      if (!x || typeof x !== 'object' || Array.isArray(x) || x.v !== 1) return { issue: 'unsupported layout' };
      const totalRows = rowsPerBedValue(p.rowsPerBed), physicalLength = Number(p.ft);
      if (!isSoilBed(b) || typeof x.groupId !== 'string' || !x.groupId.trim() || !Number.isInteger(totalRows) || !Number.isInteger(x.rowStart) || x.rowStart < 0
        || !Number.isInteger(x.rowCount) || x.rowCount < 1 || x.rowStart + x.rowCount > totalRows || typeof x.startFt !== 'number' || !Number.isFinite(x.startFt) || x.startFt < 0
        || !Number.isFinite(physicalLength) || physicalLength <= 0 || x.startFt + physicalLength > capOf(b) + 1e-8 || !Number.isFinite(+p.inRow) || +p.inRow <= 0 || !Number.isFinite(+p.rowSp) || +p.rowSp <= 0) return { issue: 'layout out of range' };
      const capacity = x.rowCount * Math.floor((physicalLength * 12 + 1e-8) / +p.inRow);
      if (own(x, 'plantCount') && (!Number.isSafeInteger(x.plantCount) || x.plantCount < 1 || x.plantCount > capacity)) return { issue: 'plant count out of range' };
      return { ...x, totalRows, physicalLength, fraction: x.rowCount / totalRows };
    }
    const splitIntersects = (a, b) => a.rowStart / a.totalRows < (b.rowStart + b.rowCount) / b.totalRows - 1e-9 && b.rowStart / b.totalRows < (a.rowStart + a.rowCount) / a.totalRows - 1e-9
      && a.startFt < b.startFt + b.physicalLength - 1e-9 && b.startFt < a.startFt + a.physicalLength - 1e-9;

    // ── the central calculation ──
    const cache = new Map();
    function calc(p) {
      if (!p || typeof p !== 'object') return null;
      if (cache.has(p)) return cache.get(p);
      let r = sowingOn ? baseOf(p) : calcRaw(p);
      if (r && sowingOn) {
        // what is sown replaces the bare plant count. The base record is left as it was.
        const sowing = sowingFor(p, r);
        if (sowing && !sowing.error) r = { ...r, cells: sowing.cells, seeds: sowing.seeds, trays: sowing.trays, sowing };
      }
      cache.set(p, r);
      return r;
    }

    // ── practical sowing: whole rows of a plug tray, and plantings of one variety sown as one batch ──
    const sowingOn = options.sowing !== false && !!Sow;
    const dayText = value => value && validDate(value) ? d2s(value) : '';
    const baseCache = new Map();
    /** The planting before sowing practice is applied: one seed-cell per buffered plant. */
    function baseOf(p) {
      if (baseCache.has(p)) return baseCache.get(p);
      const r = calcRaw(p);
      baseCache.set(p, r);
      return r;
    }
    // No crop means the farm default. Zero is an explicit choice to skip the job.
    const hardenOverride = c => c && Number.isInteger(c.hardenDays) && c.hardenDays >= 0 && c.hardenDays <= 21 ? c.hardenDays : null;
    const nsHarden = c => hardenOverride(c) ?? Math.round(clamp(nonNegative(S.nursery && S.nursery.harden, 7), 0, 21));
    const canHarden = r => r && r.sow && !r.tw && !r.established && r.field > r.sow;
    // The seedling's starting bench is independent of its eventual bed and of room for hardening.
    // A recorded move to harden off is evidence this batch was raised under cover.
    const raisedOutside = r => !!(canHarden(r) && (r.planting.raisedOutside ?? r.c.raisedOutside) === true && !doneOf(r.planting, 'harden'));
    /** When seedlings move out to harden off: so many days before planting, or the day recorded. */
    function hardenStart(r) {
      const actual = canHarden(r) && doneOf(r.planting, 'harden');
      return actual ? s2d(actual) : hardenPlanned(r);
    }
    /** The day the plan works out for hardening off, whatever was recorded for it. */
    function hardenPlanned(r) {
      if (!canHarden(r) || raisedOutside(r)) return null;
      const days = nsHarden(r.c);
      return days ? new Date(Math.max(r.sow, addDays(r.field, -days))) : null;
    }
    // Tower seedlings are sown in the grower's rockwool sheets (98 cubes, 14 rows of 7).
    const sheet = Sow && Sow.ROCKWOOL_SHEET;
    // Plantings are batched by the plan's potting day: one delayed or potted late keeps the tray it was sown in with the others (#781).
    const sowOptions = (p, r) => ({ id: p.id, plants: r.plants, crop: r.c, planting: p, settings, nursery: S.nursery, tower: r.tw, rack: r.rack, sheet: r.tw ? sheet : null, boughtIn: r.boughtIn === true, sown: recordedTraySlot(p),
      sowDate: firstPart(p) ? trayDay(p) : dayText(r.sow), plannedSowDate: dayText(sowGroupPlannedDate(p, r)), fieldDate: dayText(r.field), potUpDate: dayText(potUpPlanned(r)), hardenDate: dayText(hardenStart(r)) });
    function defaultRowSpan(plan) {
      if (!plan || plan.error || plan.legacy || plan.medium === 'pots') return {};
      if (!Number.isInteger(plan.rowsSown) || !(plan.rowsSown > 0)) return {};
      return { rowsFrom: 0, rowsTo: plan.rowsSown };
    }
    function sowSingle(p, r) {
      const plan = Sow.sowingPlan(sowOptions(p, r));
      if (!plan || plan.error) return plan;
      const span = defaultRowSpan(plan);
      const batch = { ...plan, ...span };
      return { ...batch, batchId: 'individual:' + p.id, batch, memberIds: [p.id], shared: false, allocation: false };
    }
    /** The day a begun sowing was to go in the bed as it was begun: its trays stand as they were filled that day, so neither a day it was put
     *  off to since nor how late it was finished counts. */
    function fieldAsBegun(p, r) {
      const part = firstPart(p), rec = doneOf(p, 'sow') ? lastWorkRecord(p, 'sow') : null, { sowPush, hardenPush } = sowPushState(p);
      const now = rec ? isIsoDay(rec.planned) && s2d(rec.planned) : r.plannedSow, field = sowPush || hardenPush ? s2d((sowPush || hardenPush).from) : r.planned;
      return field && now && isIsoDay(part.planned) ? addDays(field, -dayDiff(now, s2d(part.planned))) : field;
    }
    /** A planting already sown is batched by the field and hardening days it had when sown, so hardening off recorded
     *  later does not split it from the trays it stands in (#1065). */
    function asSown(p, r, opts) {
      const part = firstPart(p);
      if (!part && !doneOf(p, 'sow')) return opts;
      if (part) {
        // as the beds of its line that were sown whole that day: a late day moves the field by as much
        const sow = s2d(part.date), begun = fieldAsBegun(p, r), late = isIsoDay(part.planned) ? Math.max(0, dayDiff(sow, s2d(part.planned))) : 0;
        const at = { ...r, sow, field: begun && addDays(begun, late) };
        return { ...opts, fieldDate: dayText(at.field), hardenDate: dayText(hardenPlanned(at)), potUpDate: dayText(potUpPlanned(at)) };
      }
      const { hardenPush } = sowPushState(p);
      const field = hardenPush ? s2d(hardenPush.from) : r.planned;
      const atSow = field && +field !== +r.field ? { ...r, field } : r;
      return { ...opts, fieldDate: dayText(field), hardenDate: dayText(hardenPlanned(atSow)) };
    }
    /** For a sowing recorded on another day than planned: the day, and the batch key it had before it was sown, the one its
     *  still-open partners have (#1048). */
    function offDay(members) {
      let done = null, key = null;
      for (const { p, r } of members) {
        const d = trayDay(p), planned = sowGroupPlannedDate(p, r);
        if (!d || !planned || d === dayText(planned)) return null;
        if (!done || d > done) done = d;
        if (key) continue;
        const { sowPush, hardenPush } = sowPushState(p), from = (sowPush || hardenPush || {}).from;
        const at = { ...r, sow: planned, field: firstPart(p) ? fieldAsBegun(p, r) : from ? s2d(from) : r.field };
        const opts = { ...sowOptions(p, at), sowDate: dayText(planned), hardenDate: dayText(hardenPlanned(at)) };
        key = JSON.stringify([Sow.batchKey(opts, p.id), dayText(planned), ...(raisedOutside(r) ? ['outside'] : [])]);
      }
      return { done, id: key };
    }
    const DAY_PAST = 'day past';   // and of a sown half whose open beds went on without it (#1358)
    const APART = 'sown apart';   // marks the id of a half that keeps its own rows; shareOut leaves it out when it matches trays
    /** One line's plantings as the batches they stand in: [id, members, sowing]. A line stays one batch while any half was saved
     *  with the whole line's rows, or none was saved. Halves saved only with fewer rows of a shared tray were sown apart, so each
     *  keeps its own rows instead of moving to where the whole line would fit (#1060). Halves ticked together off their day
     *  are each saved as if alone, in trays of their own or in rows that overlap: they stay one batch (#1067 reading). */
    function apartWhereSown(key, members, keptIn) {
      const sow = list => Sow.sowingBatch({ members: list.map(x => x.opts) });
      const apart = (at, list) => [JSON.stringify([...JSON.parse(key), [APART, at]]), list, sow(list)];
      // Halves with a kept place (#1048) stand with those kept in the same rows, where the rows hold them all, and with no other.
      const places = new Map(), others = [], now = sow(members).plan;
      for (const x of members) {
        const saved = recordedTraySlot(x.p), slot = saved && now && now.tray && sameTray(saved, now) ? saved : null;
        // one sown on its day, in a set that has a kept sowing, is parted from its open half the same way
        if (!slot || !(slot.keep || (slot.shared && keptIn.has(slot.group) && members.some(y => !trayDay(y.p))))) { others.push(x); continue; }
        const at = JSON.stringify([slot.group, slot.from, slot.to]);
        if (!places.has(at)) places.set(at, { rows: slot.to - slot.from, list: [] });
        places.get(at).list.push(x);
      }
      if (places.size) {
        const parts = [...places].flatMap(([at, { rows, list }]) => {
          const as = sow(list);
          return list.length < 2 || (!as.error && as.plan.rowsSown <= rows) ? [apart(at, list)] : list.map(x => apart(JSON.stringify([at, x.p.id]), [x]));
        });
        if (others.length) return [...apartWhereSown(key, others, keptIn), ...parts];
        return parts.length > 1 ? parts : [[key, members, parts[0][2]]];
      }
      const whole = sow(members), need = whole.plan && whole.plan.rowsSown, asOne = [[key, members, whole]];
      if (members.length < 2 || whole.error || !Number.isInteger(need)) return asOne;
      const spans = members.map(x => { const slot = recordedTraySlot(x.p); return slot && slot.shared ? slot : null; });
      if (!spans.some(Boolean) || spans.some(s => s && s.to - s.from >= need)) return asOne;
      const overlap = (s, t) => s && t && s !== t && s.group === t.group && (s.from !== t.from || s.to !== t.to) && s.from < t.to && t.from < s.to;
      if (spans.some(s => spans.some(t => overlap(s, t)))) return asOne;
      const bySpan = new Map(), rest = [];
      members.forEach((x, i) => {
        if (!spans[i]) { rest.push(x); return; }
        const at = JSON.stringify([spans[i].group, spans[i].from, spans[i].to]);
        if (!bySpan.has(at)) bySpan.set(at, []);
        bySpan.get(at).push(x);
      });
      const parts = [...bySpan].map(([at, list]) => apart(at, list));
      return rest.length ? [[key, rest, sow(rest)], ...parts] : parts;
    }
    /** What the sown trays of one kind are counted by: a crop's plugs apart from every other's, and the towers' sheets together. */
    const sowScope = (plan, members) => plan.medium === 'rockwool' ? 'rockwool' : 'crop:' + (members[0] && members[0].r.c.id || '');
    /**
     * A line sown on its day for some of its beds only. Once that day is past, what is sown stands in watered trays, so the beds still
     * open are a sowing of their own, in whole rows on fresh trays (#1358). `passed(plan, members, day)` says whether the day is over.
     */
    function apartOnceSown([key, members, whole], passed) {
      const sown = p => trayDay(p) || DONE_KINDS.some(k => k !== 'amend' && doneOf(p, k)) || !!harvestedOn(p);   // planted out or picked with its sowing never ticked: it was sown all the same
      const done = members.filter(x => sown(x.p)), open = members.filter(x => !sown(x.p)), day = done.map(x => trayDay(x.p)).find(Boolean);
      if (!day || !open.length || whole.error || !whole.plan || !whole.plan.tray || !passed(whole.plan, members, day)) return [[key, members, whole]];
      const sow = list => Sow.sowingBatch({ members: list.map(x => x.opts) }), parts = [sow(open), sow(done)];
      if (parts.some(x => x.error)) return [[key, members, whole]];
      return [[key, open, parts[0]], [JSON.stringify([...JSON.parse(key), [APART, DAY_PAST]]), done, parts[1]]];
    }
    /**
     * Skipped at its start: the sowing, or the planting of what is sown or set in place, and nothing recorded since. Nothing was started,
     * so it takes no seed, no tray and no bench, and has no later jobs (#1361). Its place in the ground and its harvest stay in the plan.
     */
    function skippedStart(p, r) {
      const skip = p && p.tasks && p.tasks.skip;
      if (!skip || typeof skip !== 'object' || p.established === true) return false;
      r = r || calc(p);
      return !!r && !firstPart(p) && isIsoDay(skip[r.rack || r.plannedSow ? 'sow' : 'field']) && !DONE_KINDS.some(k => k !== 'amend' && doneOf(p, k)) && !harvestedOn(p);
    }
    let picks = null;   // the first day of each planting with a harvest on record
    /**
     * The first day a harvest is on record for a planting, or null. It is kept in the harvest log, not among the planting's own jobs, and what
     * was picked was sown and planted: whatever asks if that work is still to do asks this too. The day it was done stays unknown.
     */
    function harvestedOn(p) {
      if (!picks) {
        picks = new Map();
        for (const x of (S.lrfNext || {}).harvestEntries || []) if (x && isIsoDay(x.date) && !(picks.get(x.plantingId) <= x.date)) picks.set(x.plantingId, x.date);
      }
      return picks.get(p.id) || null;
    }
    /** Is it sown or planted, by the grower's own record? Whatever can only follow a sowing says so where the sowing itself was never ticked. A stand from before the plan is too. */
    function begun(p) {
      return p.established === true || DONE_KINDS.some(k => k !== 'amend' && doneOf(p, k)) || !!firstPart(p) || !!harvestedOn(p);
    }
    /** Is nothing planned here any more? What was sown in a bed before it was taken off the ground was sown, so it still counts. */
    const offGround = (p, r) => r.g.active === false || (r.b.active === false && !begun(p));
    let sowBuilt = null, sowBuiltAsOf = null;
    /** Every sowing batch and each planting's share of one. `asOf` is a later day to lay the kept sets out for (sowingAsOf). */
    function sowBuild(asOf = '') {
      const groups = new Map(), plans = new Map(), batches = [], skipped = new Map(), place = new Map();
      for (const [i, p] of (S.plantings || []).entries()) {
        const r = baseOf(p);
        if (!r || offGround(p, r)) continue;
        // a planting marked failed before it was sown is sown with nobody: it takes no cells or trays of a lot it would have shared
        if (failedOn(p) && !firstPart(p) && !['sow', 'field'].some(k => doneOf(p, k))) { plans.set(p, sowSingle(p, r)); continue; }
        const opts = asSown(p, r, sowOptions(p, r)), key = Sow.batchKey(opts, p.id);
        if (!key) continue;
        // sowings planned for different days stay apart even when their recorded dates happen to meet
        // Separate benches need separate trays, even if neither batch has a hardening date.
        const groupKey = JSON.stringify([key, opts.plannedSowDate, ...(raisedOutside(r) ? ['outside'] : [])]);
        place.set(p, i);
        // one skipped is sown with nobody either; Tasks still lists it on the line it was part of
        if (skippedStart(p, r)) { plans.set(p, sowSingle(p, r)); skipped.set(groupKey, [...(skipped.get(groupKey) || []), p]); continue; }
        if (!groups.has(groupKey)) groups.set(groupKey, []);
        groups.get(groupKey).push({ p, r, opts });
      }
      const keptIn = new Set((S.plantings || []).map(recordedTraySlot).filter(s => s && s.keep).map(s => s.group));
      const lines = [...groups].flatMap(([key, members]) => apartWhereSown(key, members, keptIn)), lastSown = new Map(), lineId = new Map();
      for (const [, members, { plan }] of lines) for (const { p } of members) {
        const d = plan && trayDay(p), scope = d && sowScope(plan, members);
        if (d && !(lastSown.get(scope) >= d)) lastSown.set(scope, d);
      }
      // options.sowingDay: the one day a sowing is being recorded for, whatever today is
      const passed = (plan, members, day) => (options.sowingDay ? [options.sowingDay] : [todayOpt, asOf, lastSown.get(sowScope(plan, members))]).some(d => d && d > day);
      const parts = lines.flatMap(line => apartOnceSown(line, passed));
      // with the part of its line still open, or the sown one where nothing is
      for (const [key, left] of skipped) {
        const mates = parts.filter(([id]) => id === key || lineOf({ id }) === key).sort((x, y) => x[1].some(m => trayDay(m.p)) - y[1].some(m => trayDay(m.p)))[0];
        const all = [...left, ...(mates ? mates[1].map(m => m.p) : [])].sort((x, y) => place.get(x) - place.get(y));
        for (const p of all) lineId.set(p, all[0].id);
        for (const p of left) plans.set(p, { ...plans.get(p), line: all[0].id });
      }
      for (const [key, members, result] of parts) {
        if (result.error) { for (const item of members) plans.set(item.p, sowSingle(item.p, item.r)); continue; }
        const memberIds = members.map(x => x.p.id);
        const shared = members.length > 1;
        const batch = { ...result.plan, ...defaultRowSpan(result.plan) };
        for (const item of members) {
          const allocation = result.members.find(x => x.id === item.p.id);
          plans.set(item.p, { ...batch, ...allocation, batchId: key, batch, memberIds, ...(lineId.has(item.p) ? { line: lineId.get(item.p) } : {}), shared, allocation: shared, targetPlants: allocation.plants, extraCells: Math.max(0, allocation.cells - allocation.minimumCells) });
        }
        batches.push({ id: key, plan: batch, memberIds, members: members.map(x => ({ p: x.p, r: x.r })), off: offDay(members) });
      }
      const waits = shareTrays ? shareOut(batches, plans, asOf) : null, built = { plans, batches, waits, known: new Set(S.plantings || []) };
      if (!asOf) sowBuilt = built;
      return built;
    }
    /**
     * Varieties of one crop sown the same day into the same kind of tray stand in the same trays.
     * Each variety still fills whole rows; the trays are counted once for the lot and shared out
     * by cells, so four varieties taking 24 rows of a 16-row tray hold two trays, not four. Seeds and cells do not change.
     *
     * Rockwool for the towers is freer still. A sheet is perforated, so any crops sown the same day share it (basil beside
     * lettuce), and they need not leave for the towers on the same day. Every sheet, whole or part, rides in one open
     * 10 × 20 tray, which is the room it takes on the bench.
     */
    const shareTrays = sowingOn && !(S.lrfNext && S.lrfNext.trays === 'variety');
    const shortCropName = s => String(s || '').replace(/^micro\s*[·-]?\s*/i, '').trim();
    function batchSlotOrderKey(b, wool) {
      const m = b.members[0];
      const v = m ? variety(m.p.varietyId) : null;
      const cropName = m && m.r && m.r.c ? String(m.r.c.name || '') : '';
      const name = v ? String(v.name || '') : shortCropName(cropName);
      const firstId = String((b.memberIds && b.memberIds[0]) || '');
      return { wool, cropName, name, firstId };
    }
    function compareBatchSlot(a, b, wool) {
      const ka = batchSlotOrderKey(a, wool);
      const kb = batchSlotOrderKey(b, wool);
      if (wool) {
        const byCrop = ka.cropName.localeCompare(kb.cropName);
        if (byCrop) return byCrop;
      }
      const byName = ka.name.localeCompare(kb.name);
      if (byName) return byName;
      return ka.firstId.localeCompare(kb.firstId);
    }
    function firstFreeRow(occupied, need) {
      let pos = 0;
      let moved = true;
      while (moved) {
        moved = false;
        for (const o of occupied) {
          if (pos < o.to && pos + need > o.from) {
            pos = o.to;
            moved = true;
          }
        }
      }
      return pos;
    }
    const rowsOf = plan => Number.isInteger(plan.rowsSown) && plan.rowsSown > 0 ? plan.rowsSown : Math.ceil(plan.cells / (plan.tray.columns || 1));
    // What sowings must have alike to share trays; null for a planting that stands alone, which has no dates to match on.
    function shareKey(id, medium) {
      let outer;
      try { outer = JSON.parse(id); } catch (_) { return null; }
      if (!Array.isArray(outer) || typeof outer[0] !== 'string' || outer[0][0] !== '[') return null;
      const inner = JSON.parse(outer[0]);
      // rockwool: the sowing day and the sheet, nothing else has to match.
      // Plug trays: crop, nursery dates, propagation kind, tower flag, and tray shape — not per-variety germ, buffer, spc or station.
      return JSON.stringify([medium === 'rockwool' ? ['rockwool', inner[2], ...inner.slice(8, 14)] : [inner[0], ...inner.slice(2, 14)], ...outer.slice(1).filter(x => !(Array.isArray(x) && x[0] === APART))]);
    }
    /** The line a batch is of, as planned: a sown half and its open half say the same. */
    const lineOf = b => b.off ? b.off.id : JSON.stringify(JSON.parse(b.id).filter(x => !(Array.isArray(x) && x[0] === APART)));
    const sameTray = (slot, plan) => slot.rows === plan.tray.rows && slot.cols === plan.tray.columns && slot.cells === plan.tray.cells && slot.medium === plan.medium;
    const sownDay = b => b.members.reduce((day, m) => { const d = trayDay(m.p); return d && (!day || d > day) ? d : day; }, null);
    /**
     * A tray filled before its crop's nursery days were changed is saved under the days it had then, and its open partners go by the new
     * ones: still one set, so what is open goes in after the rows already filled (#1359). Gives, by the name saved, the set's name now.
     */
    function renamedSince(batches) {
      const now = new Map(), out = new Map();
      for (const b of batches) if (b.plan && b.plan.tray && b.plan.medium === 'plugs' && !b.plan.legacy) now.set(b, shareKey(b.off ? b.off.id : b.id, 'plugs'));
      const live = new Set(now.values()), daysAside = k => { const [inner, ...rest] = JSON.parse(k); return JSON.stringify([inner.filter((_, i) => i !== 3 && i !== 4), ...rest]); };
      for (const [b, to] of now) for (const { p } of to ? b.members : []) {
        const slot = recordedTraySlot(p);
        if (slot && slot.shared && !live.has(slot.group) && sameTray(slot, b.plan) && daysAside(slot.group) === daysAside(to)) out.set(slot.group, to);
      }
      return out;
    }
    /**
     * The sets of several trays laid out by what is known (#1048). Where a variety was sown is a fact saved with its sowing: the
     * day, the tray as numbered that day and the rows. A tray is of one day, so a day and a tray number name one real tray.
     * Gives, by set, { tray, medium, facts, open }: the sowings recorded and the batches still open. Only sets with a kept
     * sowing, or those asked for in `also`; every other set is laid out as it always was.
     */
    function keptSets(batches, also = new Set()) {
      const sets = new Map(), all = [], keyOf = b => shareKey(b.off ? b.off.id : b.id, b.plan.medium);
      const inTrays = batches.filter(({ plan }) => plan && plan.tray && !plan.legacy && plan.medium !== 'pots' && plan.cells);
      const parseKey = k => {
        try {
          const o = JSON.parse(k);
          return Array.isArray(o) && Array.isArray(o[0]) ? o : null;
        } catch (_) {
          return null;
        }
      };
      const sameCrop = (k, b) => {
        const bk = keyOf(b), x = parseKey(k), y = bk && parseKey(bk);
        return !!(x && y && x[0][0] === y[0][0]);
      };
      // a place is known only in the tray it was saved in: a crop given another tray since has its sown and its open ones apart
      const saved = new Map(), slotsByGroup = new Map(), rowsByKey = new Map();
      for (const b of inTrays) {
        const k = keyOf(b), cur = k && (rowsByKey.get(k) || { rows: 0, cells: 0 });
        if (k) rowsByKey.set(k, { rows: cur.rows + rowsOf(b.plan), cells: cur.cells + b.plan.cells });
        for (const m of b.members) {
          const s = recordedTraySlot(m.p);
          if (!s || !s.keep || !sameTray(s, b.plan)) continue;
          if (!saved.has(s.group) || sameCrop(s.group, b)) saved.set(s.group, b);
          slotsByGroup.set(s.group, [...(slotsByGroup.get(s.group) || []), s]);
        }
      }
      if (!also.size && !saved.size) return sets;
      const stemOf = k => {
        const o = parseKey(k), h = o && o[0];
        return h ? JSON.stringify(h[0] === 'rockwool' ? ['rockwool', h[1], h[3], h[4], h[5], o[1]] : [h[0], h[1], h[2], h[6], h[8], h[9], h[10], o[1]]) : null;
      };
      const isOut = k => {
        const o = parseKey(k);
        return !!(o && o.includes('outside'));
      };
      const benchClash = (a, z, per) => isOut(a) !== isOut(z) && (slotsByGroup.get(a) || []).some(x => (slotsByGroup.get(z) || []).some(y =>
        x.day === y.day ? x.from < y.to && y.from < x.to : Math.floor(x.from / per) <= Math.floor((y.to - 1) / per) && Math.floor(y.from / per) <= Math.floor((x.to - 1) / per)));
      const firstAt = k => (slotsByGroup.get(k) || []).reduce((t, s) => !t || (s.at && s.at < t) ? (s.at || t) : t, '');
      const latestSlot = k => (slotsByGroup.get(k) || []).reduce((best, s) => !best || (s.at || '') >= (best.at || '') ? s : best, null);
      const cropOutNow = b => !!(b.members[0] && raisedOutside({ ...b.members[0].r, planting: {} }));
      const cropFlipped = (from, to, b) => {
        const s = latestSlot(from);
        return !!(s && s.cropOut !== null && s.cropOut === isOut(from) && cropOutNow(b) === isOut(to));
      };
      const openNames = new Set(inTrays.filter(b => !sownDay(b) && !b.off).map(keyOf).filter(Boolean));
      const allNames = new Set(rowsByKey.keys()), openByStem = new Map(), savedByStem = new Map();
      const crossOk = (from, to, b, per) => {
        if (isOut(from) === isOut(to)) return true;
        if (benchClash(from, to, per)) return false;
        const s = latestSlot(from);
        if (!s || s.more === null || s.cropOut === null) return !allNames.has(from);
        return cropFlipped(from, to, b) && (!allNames.has(from) || s.more);
      };
      for (const k of openNames) {
        const st = stemOf(k);
        if (st) openByStem.set(st, [...(openByStem.get(st) || []), k]);
      }
      for (const [k, b] of saved) {
        const st = sameCrop(k, b) && stemOf(k);
        if (st) savedByStem.set(st, [...(savedByStem.get(st) || []), k]);
      }
      // sowings saved under a name no open set has now (the crop's nursery days were changed since) go with the open set they belong to (#1346)
      const renamed = new Map(), byLatest = (x, y) => (firstAt(y) > firstAt(x) ? 1 : firstAt(y) < firstAt(x) ? -1 : 0);
      for (const [key, b] of saved) {
        if (openNames.has(key)) continue;
        const per = b.plan.tray.rows, st = sameCrop(key, b) && stemOf(key), at = firstAt(key), curSlot = latestSlot(key);
        const list = ((st && openByStem.get(st)) || []).filter(k => crossOk(key, k, b, per));
        const openTo = list.find(k => isOut(k) === isOut(key)) || list[0];
        const canOpen = openTo && (!allNames.has(key) || (curSlot && curSlot.more === true && (!slotsByGroup.has(openTo) || (at && at < firstAt(openTo)))));
        let to = canOpen ? openTo : null;
        if (!to && st) {
          const peers = (savedByStem.get(st) || []).filter(k => k !== key && crossOk(key, k, b, per));
          if (allNames.has(key)) {
            if (curSlot && curSlot.more === true) {
              to = peers.filter(k => allNames.has(k) && at && at < firstAt(k)).sort(byLatest)[0] || null;
            }
          } else {
            const live = peers.filter(k => allNames.has(k)).sort(byLatest)[0];
            if (live) {
              to = live;
            } else {
              const newest = [key, ...peers].sort(byLatest)[0], nb = saved.get(newest), nk = nb && keyOf(nb);
              to = nk && crossOk(key, nk, b, per) ? nk : keyOf(b);
            }
          }
        } else if (!to && !allNames.has(key)) {
          to = keyOf(b);
        }
        if (to && to !== key && !benchClash(key, to, per)) renamed.set(key, to);
      }
      for (const [k, v] of [...renamed]) {
        const seen = new Set([k]);
        let cur = v;
        while (renamed.has(cur) && !seen.has(cur)) {
          seen.add(cur);
          cur = renamed.get(cur);
        }
        if (seen.has(cur)) renamed.delete(k);
        else if (cur !== v) renamed.set(k, cur);
      }
      const since = renamedSince(inTrays);
      for (const b of inTrays) {
        const plan = b.plan;
        const day = sownDay(b), slots = day ? b.members.map(m => recordedTraySlot(m.p)).filter(s => s && s.shared && sameTray(s, plan)) : [];
        const slot = slots.sort((x, y) => (y.keep - x.keep) || (x.at < y.at ? -1 : x.at > y.at ? 1 : 0))[0] || null;
        const key = slot ? renamed.get(slot.group) || since.get(slot.group) || slot.group : b.off ? null : keyOf(b);
        if (!key) continue;
        all.push({ b, day, slot, key });
        if ((slot && slot.keep) || also.has(key)) sets.set(key, { key, tray: plan.tray, medium: plan.medium, facts: [], open: [] });
      }
      for (const { b, day, slot, key } of all) {
        const set = sets.get(key);
        if (!set) continue;
        const need = rowsOf(b.plan);
        if (!day) { set.open.push(b); continue; }
        // a half keeps its whole line's rows, for the half still to come; it stands in the first of them
        set.facts.push({ b, day, need, line: lineOf(b), at: slot ? slot.at : '', place: slot && (slot.keep || slot.to - slot.from >= need) ? { from: slot.from, to: slot.to } : null });
      }
      return sets;
    }
    /**
     * One kept set, with the open batches laid out for `day` around what is sown. Sown varieties stand where they were recorded.
     * Only what two devices recorded without knowing of each other can meet: a tray number given on two days is two trays, and
     * the later day's takes the next free number, its rows and partners with it; rows given twice on one day stay the first
     * one's, and the later variety takes the next free rows (#678). Neither depends on anything sown afterwards.
     * Gives spots (each batch to { day, from, to }, as it reads), and two ways to lay out what is open, each giving the place to
     * save for a batch when it is sown: layOpen() all of it, with `also`, or fill([{ b, need }]) only these.
     */
    function layKept(set, day, also = []) {
      const per = set.tray.rows, meet = (x, y) => x.from < y.to && y.from < x.to, text = (x, y) => x < y ? -1 : x > y ? 1 : 0;
      const trayOf = row => Math.floor(row / per), facts = set.facts.slice().sort((x, y) => text(x.at || '~', y.at || '~') || text(x.day, y.day) || compareBatchSlot(x.b, y.b, set.medium === 'rockwool'));
      const sure = [], loose = [], samePlace = (x, y) => x.from === y.from && x.to === y.to;
      /** How far into a saved place `need` rows stand: the first of its rows that are free, or its last with a row that two halves part between them. Null: nowhere. */
      const within = (place, need, open, halves) => {
        const last = place.to - place.from - need;
        for (let n = 0; n <= last; n++) if (open(n, need)) return n;
        return last >= 0 && need > 1 && halves(last) && open(last + 1, need - 1) ? last : null;
      };
      for (const f of facts) {
        const { place } = f;
        if (!place) { loose.push(f); continue; }
        // its rows are the first of its place: what a half keeps beyond them is its line's, for the half still to come
        const need = Math.min(f.need, place.to - place.from), day = sure.filter(g => g.day === f.day), at = (n, rows) => ({ from: place.from + n, to: place.from + n + rows });
        f.after = within(place, need, (n, rows) => !day.some(g => meet(at(n, rows), g.rows)), n => day.some(g => samePlace(g.place, place) && meet(at(n, 1), g.rows)));
        if (f.after === null) { loose.push(f); continue; }
        f.rows = at(f.after, need);
        sure.push(f);
      }
      // trays of one day tied by a sowing that runs from one onto the next go together
      const runs = [];
      for (const f of sure.slice().sort((x, y) => text(x.day, y.day) || x.rows.from - y.rows.from)) {
        const a = trayOf(f.rows.from), z = trayOf(f.rows.to - 1), last = runs[runs.length - 1];
        if (last && last.day === f.day && a <= last.z) { last.z = Math.max(last.z, z); last.facts.push(f); } else runs.push({ day: f.day, a, z, at: a, facts: [f] });
      }
      const held = new Map();   // tray number (from 0) to the day it was filled
      const free = run => { for (let i = 0; i <= run.z - run.a; i++) if (held.has(run.at + i)) return false; return true; };
      const hold = run => { for (let i = 0; i <= run.z - run.a; i++) held.set(run.at + i, run.day); };
      const moved = [];
      for (const run of runs) if (free(run)) hold(run); else moved.push(run);
      for (const run of moved) { while (!free(run)) run.at++; hold(run); }
      const runAt = (t, d) => runs.find(run => run.day === d && t >= run.at && t <= run.at + run.z - run.a);
      const taken = [], spots = new Map();
      /** Can `need` rows from `from` be filled on day `d`: rows nobody has, on that day's own trays or trays nobody has from `start` on.
       *  Rows kept for a line's other half are kept that day only, and not from it (`line`, the place of its line). */
      const fits = (from, need, d, start, line = null) => {
        const rows = { from, to: from + need };
        if (taken.some(x => meet(rows, x) && (!x.keptFor || (x.day === d && x.keptFor !== line)))) return false;
        const first = runAt(trayOf(from), d);
        for (let t = trayOf(from); t <= trayOf(rows.to - 1); t++) {
          if (held.has(t) ? held.get(t) !== d : t < start) return false;
          const run = runAt(t, d);
          // a place is saved by its tray's number on its day: a renumbered tray runs onto no other, and its old number is not given again
          if ((moved.includes(run) || moved.includes(first)) && run !== first) return false;
          if (!run && moved.some(m => m.day === d && t >= m.a && t <= m.z)) return false;
        }
        return true;
      };
      const put = (b, d, from, need) => { taken.push({ from, to: from + need }); spots.set(b, { day: d, from, to: from + need }); }, nameOf = place => `${place.from}-${place.to}`;
      const firstFit = (need, d, start) => { let from = 0; while (!fits(from, need, d, start)) from++; return from; };
      for (const run of runs) for (const f of run.facts) {
        const by = (run.at - run.a) * per;
        put(f.b, f.day, f.rows.from + by, f.rows.to - f.rows.from);
        taken.push({ from: f.place.from + by, to: f.place.to + by, day: f.day, keptFor: nameOf(f.place) });
      }
      for (const f of loose) {
        const need = f.place ? Math.min(f.need, f.place.to - f.place.from) : f.need, from = firstFit(need, f.day, 0);
        put(f.b, f.day, from, need);
        for (let t = trayOf(from); t <= trayOf(from + need - 1); t++) held.set(t, f.day);
      }
      // what is left for a later day takes trays after the ones already filled (#678)
      const start = [...held].reduce((n, [t, d]) => d < day ? Math.max(n, t + 1) : n, 0);
      const saved = (from, need) => { const run = runAt(trayOf(from), day), by = run ? (run.a - run.at) * per : 0; return { from: from + by, to: from + by + need }; };
      /** Batches ([{ b, need }]) filled one after another into the first rows free that day. */
      const fill = list => new Map(list.map(({ b, need }) => { const from = firstFit(need, day, start); put(b, day, from, need); return [b, saved(from, need)]; }));
      const order = list => list.slice().sort((x, y) => compareBatchSlot(x.b, y.b, set.medium === 'rockwool'));
      const layOpen = () => {
        const out = new Map(), rest = [];
        for (const x of [...set.open.map(b => ({ b, need: rowsOf(b.plan) })), ...also]) {
          // the other half of a line sown that day: the rows its line has left, which were kept for it
          const line = lineOf(x.b), twins = sure.filter(f => f.day === day && f.line === line);
          const twin = twins.find(f => {
            if (f.b === x.b) return true;
            const first = spots.get(f.b).from - f.after, own = nameOf(f.place);
            const n = within(f.place, x.need, (at, rows) => fits(first + at, rows, day, 0, own), at => twins.some(g => samePlace(g.place, f.place) && meet({ from: f.place.from + at, to: f.place.from + at + 1 }, g.rows)));
            if (n !== null) spots.set(x.b, { day, from: first + n, to: first + n + x.need });
            return n !== null;
          });
          if (twin) out.set(x.b, { ...twin.place }); else rest.push(x);
        }
        for (const [b, rows] of fill(order(rest))) out.set(b, rows);
        return out;
      };
      return { spots, layOpen, fill: list => fill(order(list)) };
    }
    /** Shares the trays out. Gives the earliest day after which a kept set with something still open is laid out anew, or null. */
    function shareOut(batches, plans, asOf = '') {
      const latestByScope = new Map();
      for (const b of batches) {
        const plan = b.plan;
        if (!plan || plan.legacy || plan.medium === 'pots') continue;
        const scope = sowScope(plan, b.members);
        for (const m of b.members) {
          const d = trayDay(m.p);
          if (d && (!latestByScope.has(scope) || d > latestByScope.get(scope))) latestByScope.set(scope, d);
        }
      }
      let waits = null;
      const cutoffFor = list => {
        const plan = list[0] && list[0].plan;
        const scope = plan && plan.medium === 'rockwool' ? 'rockwool' : 'crop:' + (list[0] && list[0].members[0] && list[0].members[0].r.c.id || '');
        const latest = latestByScope.get(scope) || null;
        return todayOpt && (!latest || todayOpt > latest) ? todayOpt : latest;
      };

      const batchDoneDay = b => {
        let day = null;
        for (const m of b.members) {
          const d = trayDay(m.p);
          if (d && (!day || d > day)) day = d;
        }
        return day;
      };
      const slotTime = s => {
        const t = s && s.at ? Date.parse(s.at) : NaN;
        return Number.isFinite(t) ? t : null;
      };
      const compareLockedSlot = (a, b) => {
        const sa = a._lockedSlot;
        const sb = b._lockedSlot;
        const ta = slotTime(sa);
        const tb = slotTime(sb);
        if (ta !== null && tb !== null && ta !== tb) return ta - tb;
        if (ta !== null || tb !== null) return ta !== null ? -1 : 1;
        const atA = (sa && sa.at) || '';
        const atB = (sb && sb.at) || '';
        if (atA !== atB) return atA < atB ? -1 : 1;
        return sa.from - sb.from
          || sa.to - sb.to
          || String((a.memberIds && a.memberIds[0]) || '').localeCompare(String((b.memberIds && b.memberIds[0]) || ''));
      };
      const batchLockedSlot = b => {
        const plan = b.plan;
        const tray = plan && plan.tray;
        if (!tray) return null;
        const need = Number.isInteger(plan.rowsSown) && plan.rowsSown > 0 ? plan.rowsSown : Math.ceil(plan.cells / (tray.columns || 1));
        let best = null;
        for (const m of b.members) {
          const slot = recordedTraySlot(m.p);
          if (!slot) continue;
          // A slot saved for the whole line is wider than one half needs once its twin is sown another day: that half keeps the first of those rows (#1060).
          if (slot.rows === tray.rows && slot.cols === tray.columns && slot.cells === tray.cells && slot.medium === plan.medium && slot.to - slot.from >= need) {
            slot.to = slot.from + need;
            if (!best) {
              best = slot;
            } else {
              const tSlot = slotTime(slot);
              const tBest = slotTime(best);
              if (tSlot !== null && (tBest === null || tSlot < tBest)) best = slot;
            }
          }
        }
        return best;
      };

      const since = renamedSince(batches), setOf = group => since.get(group) || group;

      // Each set as planned: its size, the same before the first tick and after the last, and whether any of it was sown on the day.
      const planned = new Map();
      for (const b of batches) {
        const key = b.plan && b.plan.tray && shareKey(b.off ? b.off.id : b.id, b.plan.medium);
        if (!key) continue;
        const set = planned.get(key) || { rows: 0, cells: 0, onDay: false };
        planned.set(key, { rows: set.rows + b.plan.rowsSown, cells: set.cells + b.plan.cells, onDay: set.onDay || (!b.off && !!batchDoneDay(b)) });
      }

      // Phones that had not synced can each save the planned tray from a different day: the earliest of those days keeps it.
      const sets = keptSets(batches), kept = new Set([...sets.values()].flatMap(x => [...x.open, ...x.facts.map(f => f.b)]));
      const firstOff = new Map();
      for (const b of batches) {
        const slot = !kept.has(b) && b.off && batchLockedSlot(b);
        if (slot && slot.shared && !(firstOff.get(setOf(slot.group)) <= slot.day)) firstOff.set(setOf(slot.group), slot.day);
      }

      const groups = new Map();
      for (const b of batches) {
        const plan = b.plan;
        if (!plan || plan.legacy || plan.medium === 'pots' || !plan.cells || kept.has(b)) continue;
        const slot = batchLockedSlot(b);
        // Ticked late on one phone while another had sown a partner on the day, or on an earlier late day: two days, so two trays (#678).
        if (slot && slot.shared && b.off && ((planned.get(setOf(slot.group)) || {}).onDay || slot.day > firstOff.get(setOf(slot.group)))) slot.shared = false;
        if (slot && slot.shared) {
          b._lockedSlot = slot;
          const at = setOf(slot.group);
          if (!groups.has(at)) groups.set(at, []);
          groups.get(at).push(b);
          continue;
        }
        if (slot && !slot.shared) {
          b._lockedSlot = slot;
        }
        const key = shareKey(b.id, plan.medium);
        if (!key) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(b);
      }

      // A small tray sown late and ticked one variety at a time is still the one tray (#1048): until that late day is past,
      // the ticked ones stay with their partners planned for the same day, so each open one is told rows still empty.
      // Only when they all fit one tray: a larger set keeps the place of each sowing (keptSets).
      for (const [from, list] of [...groups]) {
        for (const b of list.slice()) {
          const tray = b.plan.tray;
          if (!b.off || !tray || (b._lockedSlot && b._lockedSlot.shared) || cutoffFor([b]) > b.off.done) continue;
          // Half a line, with its other half still open: the half keeps its own tray rows until the line is ticked whole.
          if (batches.some(x => x !== b && x.id === b.off.id)) continue;
          const to = shareKey(b.off.id, b.plan.medium), stay = to && to !== from && groups.get(to);
          if (!stay) continue;   // no partner, open or ticked, is left on the planned day
          if (stay.some(x => batchDoneDay(x) && batchDoneDay(x) !== b.off.done)) continue;   // filled on another day (#678)
          const size = planned.get(to);
          if (!size || size.rows > tray.rows || size.cells > tray.cells) continue;
          stay.push(b);
          list.splice(list.indexOf(b), 1);
          if (!list.length) groups.delete(from);
        }
      }

      function packGroup(id, list, trayOffset = 0) {
        const hasLockedShared = list.some(b => b._lockedSlot && b._lockedSlot.shared);
        if (list.length < 2 && !hasLockedShared) return null;
        const tray = list[0].plan.tray;
        const wool = list[0].plan.medium === 'rockwool';
        const occupied = [];
        const sharedLocked = [];
        const ownLocked = [];
        const unlocked = [];
        for (const b of list) {
          if (b._lockedSlot && b._lockedSlot.shared) {
            sharedLocked.push(b);
          } else if (b._lockedSlot) {
            ownLocked.push(b);
          } else {
            unlocked.push(b);
          }
        }
        sharedLocked.sort(compareLockedSlot);
        for (const b of sharedLocked) {
          const from = b._lockedSlot.from;
          const to = b._lockedSlot.to;
          const sharedClashes = occupied.some(o => from < o.to && to > o.from);
          if (!sharedClashes) {
            b._rowsFrom = from;
            b._rowsTo = to;
            occupied.push({ from, to });
          } else {
            unlocked.push(b);
          }
        }
        const needOf = b => (Number.isInteger(b.plan.rowsSown) && b.plan.rowsSown > 0 ? b.plan.rowsSown : Math.ceil(b.plan.cells / (tray.columns || 1)));
        ownLocked.sort(compareLockedSlot);
        // Unshared off-day slots carry pre-edit row offsets from their old planned-day group. Keep those literal
        // positions only when ownLocked alone partitions [0, maxOwnTo) from row 0 with no overlap or empty gap
        // (preserving one-step full-tray batch ticks); never let newly arriving unlocked items
        // backfill rows below ownLocked, or an already-sown off-day variety moves when a partner joins (#1063).
        let useLiteralOwn = ownLocked.length > 0;
        if (useLiteralOwn) {
          const tryOcc = occupied.map(o => ({ from: o.from, to: o.to }));
          let maxOwnTo = 0;
          let sumOwn = 0;
          for (const b of ownLocked) {
            const from = b._lockedSlot.from;
            const to = b._lockedSlot.to;
            const clashes = tryOcc.some(o => from < o.to && to > o.from);
            if (!clashes) {
              tryOcc.push({ from, to });
              if (to > maxOwnTo) maxOwnTo = to;
              sumOwn += to - from;
            } else {
              useLiteralOwn = false;
              break;
            }
          }
          if (useLiteralOwn && sumOwn < maxOwnTo) useLiteralOwn = false;
        }
        if (useLiteralOwn) {
          for (const b of ownLocked) {
            b._rowsFrom = b._lockedSlot.from;
            b._rowsTo = b._lockedSlot.to;
            occupied.push({ from: b._rowsFrom, to: b._rowsTo });
          }
        } else {
          for (const b of ownLocked) {
            const need = needOf(b);
            const pos = firstFreeRow(occupied, need);
            b._rowsFrom = pos;
            b._rowsTo = pos + need;
            occupied.push({ from: b._rowsFrom, to: b._rowsTo });
          }
        }
        unlocked.sort((a, b) => compareBatchSlot(a, b, wool));
        for (const b of unlocked) {
          const need = needOf(b);
          const pos = firstFreeRow(occupied, need);
          b._rowsFrom = pos;
          b._rowsTo = pos + need;
          occupied.push({ from: b._rowsFrom, to: b._rowsTo });
        }
        return bookGroup(id, list, { ...(hasLockedShared ? { locked: true } : {}), ...(trayOffset > 0 ? { trayOffset } : {}) });
      }

      /** Books one group's trays, counted once and shared out by cells, over batches whose rows are set. */
      function bookGroup(id, list, extra) {
        const tray = list[0].plan.tray, wool = list[0].plan.medium === 'rockwool';
        const ordered = list.slice().sort((a, b) => a._rowsFrom - b._rowsFrom);
        const cells = ordered.reduce((n, b) => n + b.plan.cells, 0);
        // The trays the rows touch, each once: a kept group whose locked rows sit on sheet 3 holds one sheet, not three (#791 reading).
        const touched = new Set();
        if (tray.rows > 0) for (const b of ordered) for (let i = Math.floor(b._rowsFrom / tray.rows); i <= Math.floor((b._rowsTo - 1) / tray.rows); i++) touched.add(i);
        // A kept set holds the trays its recorded rows are on, whatever a sowing's size was changed to since.
        const trays = Math.max(extra.set ? 0 : Math.ceil(cells / tray.cells), touched.size);
        const area = tray.widthIn * tray.lengthIn;
        const group = {
          id,
          tray,
          cells,
          trays,
          eq: trays * area / Sow.STANDARD_AREA_IN2,
          ft2: trays * area / 144,
          apart: ordered.reduce((n, b) => n + b.plan.trays, 0),
          medium: ordered[0].plan.medium,
          crops: new Set(ordered.map(b => b.members[0].r.c.id)).size,
          carriers: wool ? trays : 0,
          ...extra,
          parts: ordered.map(b => ({ batchId: b.id, first: b.memberIds[0], cells: b.plan.cells, rows: b.plan.rowsSown, from: b._rowsFrom, to: b._rowsTo }))
        };
        for (const b of ordered) {
          const own = b.plan;
          const share = own.cells / cells;
          b.plan = {
            ...own,
            trays: trays * share,
            eq: group.eq * share,
            ft2: group.ft2 * share,
            ownTrays: own.trays,
            rowsFrom: b._rowsFrom,
            rowsTo: b._rowsTo,
            trayGroup: group
          };
          for (const m of b.members) {
            const mine = plans.get(m.p);
            const part = own.cells ? mine.cells / own.cells : 0;
            plans.set(m.p, {
              ...mine,
              batch: b.plan,
              trays: b.plan.trays * part,
              eq: b.plan.eq * part,
              ft2: b.plan.ft2 * part,
              traySpace: b.plan.eq * part,
              rowsFrom: b._rowsFrom,
              rowsTo: b._rowsTo,
              trayGroup: group
            });
          }
        }
        return group;
      }

      for (const [id, list] of groups) {
        const doneList = [];
        const openList = [];
        let doneDay = null;
        for (const b of list) {
          const d = batchDoneDay(b);
          if (b._lockedSlot || d) {
            doneList.push(b);
            if (d && (!doneDay || d < doneDay)) doneDay = d;
          } else {
            openList.push(b);
          }
        }
        const cutoff = cutoffFor(list);
        const sealed = doneList.length > 0 && openList.length > 0 && !!(cutoff && doneDay && cutoff > doneDay);
        if (sealed) {
          const doneGroup = packGroup(id, doneList);
          const per = doneGroup && doneGroup.tray && doneGroup.tray.rows > 0 ? doneGroup.tray.rows : 0;
          const keptMax = doneGroup && per > 0
            ? doneList.reduce((m, b) => Math.max(m, Math.ceil(b._rowsTo / per)), 0)
            : 0;
          packGroup(id + '|open', openList, keptMax);
        } else {
          packGroup(id, list);
        }
      }

      // The kept sets: a group for each day's trays, with rows counted from the set's first tray and `of`, its last tray's number.
      for (const set of sets.values()) {
        let day = [cutoffFor([...set.open, ...set.facts.map(f => f.b)]), ...set.facts.map(f => f.day)].reduce((a, d) => d && d > a ? d : a, '');
        if (set.open.length && (!waits || day < waits)) waits = day;
        if (asOf > day) day = asOf;
        const laid = layKept(set, day), byDay = new Map();
        laid.layOpen();
        for (const [b, spot] of laid.spots) {
          b._rowsFrom = spot.from;
          b._rowsTo = spot.to;
          if (!byDay.has(spot.day)) byDay.set(spot.day, []);
          byDay.get(spot.day).push(b);
        }
        const of = Math.ceil(Math.max(...[...laid.spots.values()].map(x => x.to)) / set.tray.rows);
        for (const [d, list] of byDay) bookGroup(set.key + '|' + d, list, { locked: true, set: set.key, of });
      }
      return waits;
    }
    /** A planting's sowing: its share of a shared batch, or its own when it is not in the plan or stands alone. */
    function sowingFor(p, r) {
      const built = sowBuilt || sowBuild();
      if (!built.known.has(p)) return sowSingle(p, r);
      return built.plans.get(p) || sowSingle(p, r);
    }
    /**
     * The engine to ask what a sowing recorded for `date` used. A bed ticked the morning after, for the day the rest of its line was
     * sown, went into the line's own rows with it, not into the fresh ones it would take today (#1358). Null: this engine will do.
     */
    function engineForSowingOn(p, date) {
      const batches = sowingOn && isIsoDay(date) && !trayDay(p) ? (sowBuilt || sowBuild()).batches : [], mine = batches.find(b => b.memberIds.includes(p.id));
      const half = mine && batches.find(b => b !== mine && sownDay(b) === date && b.id.includes(DAY_PAST) && lineOf(b) === lineOf(mine));
      return half ? create({ ...S, plantings: [...half.members, ...mine.members].map(m => m.p) }, lib, { ...options, sowingDay: date }) : null;
    }
    /** A planting's sowing as it is to be done on `day`: what a kept set still has open takes fresh trays once its last sowing day is past. */
    function sowingAsOf(p, day) {
      const r = calc(p), built = r && r.sowing && (sowBuilt || sowBuild());
      if (!built || !built.waits || !isIsoDay(day) || day <= built.waits || !built.known.has(p)) return r ? r.sowing : null;
      if (!sowBuiltAsOf || sowBuiltAsOf.day !== day) sowBuiltAsOf = { day, plans: sowBuild(day).plans };
      return sowBuiltAsOf.plans.get(p) || r.sowing;
    }
    /**
     * The plantings just recorded in one step (`at`, its time of record), worked from this engine, the plan as it stood before it.
     * Each sowing off its day into a set of several trays, or on any day into a set that already has one, is given the place
     * its row said: from then on that is where it is (#1048). Two varieties or more in one step (Mark all done), the first of
     * their day, fill that day's trays from row 1 instead (#1063); not where one of them was stopped part-way, whose rows were counted on the tray as drawn.
     */
    function keepTraySlots(made, at) {
      const steps = new Map(), built = shareTrays ? sowBuilt || sowBuild() : { batches: [] };
      const fresh = made.filter(p => { const rec = trayLine(p); return rec && rec.at === at; });
      if (!fresh.length || !shareTrays) return made;
      const batchOf = new Map(built.batches.flatMap(b => b.memberIds.map(id => [id, b]))), sizes = new Map();
      const kept = keptSets(built.batches), setOf = b => [...kept.values()].find(x => x.open.includes(b) || x.facts.some(f => f.b === b));
      const keyOf = b => b.plan && b.plan.tray && (setOf(b) || { key: shareKey(b.off ? b.off.id : b.id, b.plan.medium) }).key;
      for (const b of built.batches) {
        const key = keyOf(b), n = sizes.get(key) || { rows: 0, cells: 0 };
        if (key) sizes.set(key, { rows: n.rows + b.plan.rowsSown, cells: n.cells + b.plan.cells });
      }
      for (const p of fresh) {
        const b = batchOf.get(p.id), key = b && keyOf(b), day = trayDay(p);
        if (!key || b.off || !(b.plan.tray.rows > 0 && b.plan.tray.columns > 0) || !(Number.isInteger(b.plan.rowsSown) && b.plan.rowsSown > 0)) continue;
        const size = sizes.get(key), tray = b.plan.tray, late = day !== JSON.parse(b.id)[1];
        if (!kept.has(key) && !(late && (size.rows > tray.rows || size.cells > tray.cells))) continue;
        const step = JSON.stringify([key, day]);
        if (!steps.has(step)) steps.set(step, { key, day, lines: new Map() });
        const lines = steps.get(step).lines;
        lines.set(b, [...(lines.get(b) || []), p]);
      }
      const freshIds = new Set(fresh.map(p => p.id)), places = new Map();
      for (const { key, day, lines } of steps.values()) {
        const set = keptSets(built.batches, new Set([key])).get(key);
        if (!set) continue;   // recorded all the same, without a kept place
        const more = [...set.open, ...set.facts.map(f => f.b)].some(b => b.members.some(m => !trayDay(m.p) && !freshIds.has(m.p.id)));
        const some = new Map([...lines].map(([b, list]) => {
          const open = b.members.filter(m => !trayDay(m.p)), ids = new Set(list.map(p => p.id)), part = open.filter(m => ids.has(m.p.id));
          const alone = part.length === b.members.length ? null : Sow.sowingBatch({ members: part.map(m => sowOptions(m.p, m.r)) }).plan, need = rowsOf(alone || b.plan);
          return [b, { b, need, begun: open.length < b.members.length }];
        }));
        const stopped = [...lines.values()].flat().some(p => !doneOf(p, 'sow'));
        const together = lines.size > 1 && !stopped && !set.facts.some(f => f.day === day);
        // a half whose other half was sown on its day is no longer of that line's rows: it is laid out as a sowing of its own
        const laid = layKept(set, day, [...some.values()].filter(x => x.begun)), rows = together ? laid.fill([...some.values()]) : laid.layOpen();
        for (const [b, list] of lines) {
          const cropOut = !!(b.members[0] && raisedOutside({ ...b.members[0].r, planting: {} }));
          for (const p of list) places.set(p.id, { ...rows.get(b), rows: b.plan.tray.rows, cols: b.plan.tray.columns, cells: b.plan.tray.cells, medium: b.plan.medium, group: key, shared: true, keep: true, more, cropOut });
        }
      }
      return made.map(p => {
        const traySlot = places.get(p.id), rec = traySlot && trayLine(p);
        return traySlot ? { ...p, workflow: { ...p.workflow, history: p.workflow.history.map(x => x === rec ? { ...x, traySlot } : x) } } : p;
      });
    }
    /** Every sowing batch in the plan: the rounded plan, and the plantings it is raised for. */
    const sowingBatches = () => sowingOn ? (sowBuilt || sowBuild()).batches : [];
    /** Physical tray slot for a tray/rockwool sowing recorded on `date` (#678).
     *  Decides sharing from the tray group this planting falls into once sown on `date`,
     *  and marks it shared only when every partner already recorded in that group was sown on `date`. */
    function traySlotFor(draft, date) {
      if (!sowingOn || !draft || typeof draft !== 'object' || !isIsoDay(date)) return null;
      if (doneOf(draft, 'sow') && firstPart(draft)) return null;   // its first part says where it stands
      const baseDraft = calcRaw(draft);
      if (!baseDraft || baseDraft.rack || !baseDraft.sow || baseDraft.b.active === false || baseDraft.g.active === false) return null;
      const cleanHistory = draft.workflow && Array.isArray(draft.workflow.history)
        ? draft.workflow.history.map((x, i, arr) => {
            if (i === arr.length - 1 && x && x.action === 'complete' && x.kind === 'sow' && own(x, 'traySlot')) {
              const copyEntry = { ...x };
              delete copyEntry.traySlot;
              return copyEntry;
            }
            return x;
          })
        : null;
      const simP = cleanHistory ? { ...draft, workflow: { ...draft.workflow, history: cleanHistory } } : draft;
      const isWool = baseDraft.tw;
      const scopePlantings = [];
      let origP = null;
      for (const q of S.plantings || []) {
        if (q.id === simP.id) {
          origP = q;
          scopePlantings.push(simP);
          continue;
        }
        if (isWool) {
          const qb = plantingBed(q);
          if (qb && isTower(qb)) scopePlantings.push(q);
        } else if (q.cropId === simP.cropId) {
          scopePlantings.push(q);
        }
      }
      if (!origP) scopePlantings.push(simP);
      const simToday = isIsoDay(options.today) && options.today > date ? options.today : date;
      const sim = create({ ...S, plantings: scopePlantings }, lib, { ...options, today: simToday });
      const r = sim.calc(simP);
      if (!r || r.rack || !r.sowing) return null;
      const w = r.sowing;
      const b = w.batch || w;
      const tray = b && ((w.trayGroup && w.trayGroup.tray) || b.tray);
      if (!b || b.legacy || b.medium === 'pots' || !tray) return null;
      if (!Number.isInteger(b.rowsSown) || !(b.rowsSown > 0) || !(tray.rows > 0) || !(tray.columns > 0)) return null;
      const g = w.trayGroup || null;
      let shared = !!(g && Number.isInteger(w.rowsFrom) && w.rowsFrom >= 0 && Number.isInteger(w.rowsTo) && w.rowsTo > w.rowsFrom);
      if (shared) {
        const selfIds = new Set(w.memberIds || [simP.id]);
        for (const q of scopePlantings) {
          if (selfIds.has(q.id)) continue;
          const qr = sim.calc(q);
          const qw = qr && qr.sowing;
          if (!qw || !qw.trayGroup || qw.trayGroup.id !== g.id) continue;
          const qDone = trayDay(q);
          if (qDone && qDone !== date) {
            shared = false;
            break;
          }
        }
      }
      let from = shared ? w.rowsFrom : 0;
      let to = shared ? w.rowsTo : b.rowsSown;
      if (!g && origP) {
        // When a shared tray is ticked late/early in one step against one pre-edit engine, each item is alone in `sim`
        // while partners still sit on the planned day; preserve its pre-edit row span (apart from partners already sown
        // on another day) so partners recorded together on `date` stay locked in their rows (#678).
        const prePlantings = [];
        for (const q of scopePlantings) {
          const item = q === simP ? origP : q;
          if (item !== origP) {
            const otherDone = trayDay(item);
            if (otherDone && otherDone !== date) continue;
          }
          prePlantings.push(item);
        }
        const pre = create({ ...S, plantings: prePlantings }, lib, { ...options, today: simToday });
        const pr = pre.calc(origP);
        const pw = pr && pr.sowing;
        const pb = pw && (pw.batch || pw);
        const pTray = pb && ((pw.trayGroup && pw.trayGroup.tray) || pb.tray);
        if (pw && pw.trayGroup && pb && !pb.legacy && pb.medium === b.medium && pTray
          && pTray.rows === tray.rows && pTray.columns === tray.columns && pTray.cells === tray.cells
          && Number.isInteger(pw.rowsFrom) && pw.rowsFrom >= 0
          && Number.isInteger(pw.rowsTo) && pw.rowsTo > pw.rowsFrom) {
          from = pw.rowsFrom;
          to = pw.rowsTo;
        }
      }
      const firstId = (w.memberIds && w.memberIds[0]) || simP.id || '';
      return {
        from,
        to,
        rows: tray.rows,
        cols: tray.columns,
        cells: tray.cells,
        medium: b.medium,
        shared,
        group: shared ? g.id : `own:${firstId}|${date}`
      };
    }
    function plannedOutDate(p, r) {
      const b = r.b, sh = b.shelter;
      if (!shelterValid(b)) return null;
      if (p.out) return validDate(s2d(p.out)) ? s2d(p.out) : null;
      const field = r.planned || r.field, g = gardenOf(b), dt = monthDayDate(field.getFullYear(), sh.until || (g && g.open) || settings.frostLast);
      return dt && dt > field ? dt : null;
    }
    const outDate = (p, r) => { const actual = doneOf(p, 'move'); return actual ? s2d(actual) : plannedOutDate(p, r); };

    /**
     * How a live-tray crop is sown, as the grower has said: { how: 'cells', cells, perCell, seeds (a tray), set } or
     * { how: 'open', grams (a tray), set }. Nothing is assumed: a crop said to be sown in cells counts no seed until both figures are there.
     */
    function liveSow(c) {
      const x = c && c.micro && c.liveSow && typeof c.liveSow === 'object' ? c.liveSow : null, grams = c && finite(c.seedG) > 0 ? +c.seedG : 0;
      // Tray crops are sown by the cell (pea shoots by weight). So a crop with nothing said about it, and that has
      // no weight to count, is taken as sown in cells; it still counts nothing until its two figures are there.
      const how = x && (x.how === 'cells' || x.how === 'open') ? x.how : grams > 0 || !(c && c.micro) ? 'open' : 'cells';
      if (how === 'cells') { const cells = Math.round(positive(x && x.cells, 0)), perCell = positive(x && x.perCell, 0), set = cells > 0 && perCell > 0; return { how: 'cells', cells, perCell, set, seeds: set ? cells * perCell : 0, said: !!x }; }
      return { how: 'open', grams, set: grams > 0, said: !!x };
    }
    /**
     * What a planting is started from (N2): 'plant' when it is bought in as plants or plugs, otherwise its crop's "Planted from"
     * ('seed', 'bulb', 'clove', 'piece'). A planting of a crop raised from seed or bought in as plants may say which for itself
     * (plantings[].startedFrom), as the first planting of a season is bought in as plugs and the later ones sown. Its crop is read
     * as the planting holds it (growingCrop), so a planting made while its crop was set to bought-in plants keeps that. A live
     * tray is always sown. `c` is the crop as the planting reads it, when the caller has it.
     */
    const SOURCES = ['seed', 'plant'];
    function startedFrom(p, c) {
      const held = c || (p ? growingCrop(p) : null);
      if (!held || held.micro) return 'seed';
      const said = held.plantingMaterial || (held.material === 'bulb' ? 'bulb' : 'seed');
      if (!SOURCES.includes(said)) return said;
      // nursery work recorded on it (a sowing, a potting up, a hardening off) says it was raised here, whatever else says otherwise:
      // a sowing ticked on Tasks before a crop was bought in, or joined from another device, stays on record and can be taken back
      if (['sow', 'potup', 'harden'].some(k => doneOf(p, k))) return 'seed';
      return SOURCES.includes(p.startedFrom) ? p.startedFrom : said;
    }
    /**
     * Is a planting bought in, so that it has no sowing, trays, mix or bench room (N2)? Where it is started from plants
     * (startedFrom), and either the grower said so (the planting's own Seed | Bought in, or a crop set to bought-in plants where
     * the library sows it, or a crop the grower added), or it has no nursery work to lose: no weeks in the nursery and no sowing day set
     * by hand. A crop that is bought in only by the library's word (raspberry, blackberry), with nursery weeks given to it or a
     * sowing day set, is raised as it was before N2, its sowing, trays and bench room kept; Seeds still counts it in plants.
     * A crop record or a planting's record of its crop that repeats the library's word is not the grower's choice: editing its timing writes one.
     */
    const libraryMaterial = new Map((lib.crops || []).map(c => [c.id, c.plantingMaterial || (c.material === 'bulb' ? 'bulb' : 'seed')]));
    function nurseryTimed(p, c, b) {
      if (typeof p.sowOn === 'string' && validDate(s2d(p.sowOn))) return true;
      if (!b || isRack(b) || (plantedMat(c) && !isTower(b))) return false;
      return isTower(b) ? c.ghDays > 0 : c.method === 'TP' && c.gh > 0;
    }
    function boughtInOf(p, given) {
      const b = p ? plantingBed(p) : null, c = given || (p ? effective(p) : null);
      if (!b || !c || isRack(b) || p.established === true || startedFrom(p, c) !== 'plant') return false;
      if (p.startedFrom === 'plant') return true;
      const said = c.plantingMaterial || (c.material === 'bulb' ? 'bulb' : 'seed'), library = libraryMaterial.get(p.cropId);
      return library !== said || !nurseryTimed(p, c, b);
    }
    /** N1: a crop's own spare, percent of the plants a bed takes, or null where it has none and the farm's stands. */
    const spareOf = c => c && c.spare !== null && c.spare !== '' && Number.isFinite(+c.spare) && +c.spare >= 0 && +c.spare <= 100 ? +c.spare : null;
    /** N1: a cell of several seeds is one station in the bed, so no cells are sown over for germination. Only where the grower has said so. */
    const stationOf = c => !!c && c.station === true && positive(c.spc, 1) > 1;
    function calcRaw(p) {
      const b = plantingBed(p), c = effective(p);
      if (!b || !c || !p.date || !validDate(s2d(p.date))) return null;
      const g = gardenOf(b) || {};
      const planned = s2d(p.date), field = s2d(fieldDateOf(p));
      const inRow = positive(p.inRow, positive(c.inRow, 12)), rowSp = positive(p.rowSp, positive(c.rowSp, 12));
      // N1: a crop's own spare (crops[].spare) beats the farm's, where one is typed; with none, the farm's as before
      const germ = clamp(positive(c.germ, positive(settings.germ, 85)), 0.1, 100) / 100, buffer = 1 + nonNegative(spareOf(c) != null ? spareOf(c) : settings.buffer) / 100;
      const tw = isTower(b), rack = isRack(b), ct = isCt(b), physicalLength = lenOf(p, b);
      const split = bedSplitGeometry(p, b), layout = split && !split.issue ? split : null, len = layout ? physicalLength * layout.fraction : physicalLength;
      let rows = 1, plants, seeds, trays = 0, cells = 0, gh = null, seedG = 0, bulbs = 0, net = null;
      // New day entries carry an exact interval. Legacy weeks retain their date, including fractional weeks.
      const nurseryDays = Number.isInteger(c.startDays) && c.startDays >= 0 && c.startDays / 7 === +c.gh ? c.startDays : 7 * c.gh;
      // A cell kept as one station needs no seed over for germination.
      const plugNeeds = () => { cells = Math.ceil(plants * buffer); seeds = Math.ceil(cells * positive(c.spc, 1) / (stationOf(c) ? 1 : germ)); trays = Math.ceil(cells / positive(c.tray, 72)); };

      // A live tray is sown in cells (so many seeds a cell: its seed is counted in seeds) or broadcast in an open tray (grams a tray).
      const live = rack && c.micro ? liveSow(c) : null;
      if (rack && live && live.how === 'cells') { plants = len; seeds = Math.ceil(len * live.seeds - 1e-9); seedG = 0; }
      else if (rack) { plants = len; seedG = len * (c.seedG || 0); seeds = 0; }
      else if (ct) {
        net = underNet(p, b, c, len);
        plants = net ? net.plants : len * positive(p.perC, positive(ctOf(b).plants, 1));
        if (c.method === 'TP') { plugNeeds(); gh = c.gh > 0 ? addDays(planned, -nurseryDays) : null; } else seeds = Math.ceil(plants / germ);
      } else if (tw) {
        plants = usedSites(p, b, c); plugNeeds(); gh = c.ghDays > 0 ? addDays(planned, -c.ghDays) : null;
      } else {
        const chosen = rowsPerBedValue(own(p, 'rowsPerBed') ? p.rowsPerBed : c.rowsPerBed);
        rows = layout ? layout.rowCount : Number.isFinite(chosen) ? chosen : Math.max(1, Math.floor(b.w * 12 / rowSp));
        const fixedCount = layout && own(layout, 'plantCount');
        plants = fixedCount ? layout.plantCount : rows * Math.floor((physicalLength * 12 + 1e-8) / inRow);
        if (c.method === 'TP') { plugNeeds(); gh = c.gh > 0 ? addDays(planned, -nurseryDays) : null; }
        else seeds = fixedCount ? Math.ceil(plants / germ) : c.seedsFt ? Math.ceil(rows * physicalLength * c.seedsFt) : Math.ceil(plants / germ);
      }
      if (plantedMat(c) && !tw && !rack) {
        bulbs = Math.ceil(plants);
        seeds = 0;
        seedG = 0;
        cells = 0;
        trays = 0;
        gh = null;
      }
      // Bought in as plants or plugs: nothing is sown, so no sowing day, cells, trays, seed or mix, and no room on a bench. What is
      // bought is the plants the bed takes and the spare the plan's own plugs get, so a bought tray and a sown one give as many.
      const boughtIn = boughtInOf(p, c);
      const buy = boughtIn ? Math.ceil(plants * buffer - 1e-9) : 0;
      if (boughtIn) { seeds = 0; seedG = 0; cells = 0; trays = 0; gh = null; }
      if (p.established === true) { seeds = 0; seedG = 0; cells = 0; trays = 0; bulbs = 0; gh = null; }
      // The day a transplant is sown can be set by hand. It holds while it falls before the day the planting goes out.
      const sowDefault = gh;
      const sowOwnAny = typeof p.sowOn === 'string' && validDate(s2d(p.sowOn)) && s2d(p.sowOn) < planned ? s2d(p.sowOn) : null;
      const sowOwn = gh ? sowOwnAny : null;
      const canHaveSow = !rack && !boughtIn && !plantedMat(c) && p.established !== true && (tw || c.method === 'TP');
      const sowRec = canHaveSow ? recordedSowBaseline(p, gh, sowOwnAny, tw) : null;
      const plannedGh = sowRec ? sowRec.planned : (sowOwn || gh);
      gh = plannedGh ? sowDateOf(p, plannedGh) : null;

      const shelteredTill = shelterValid(b) && (tw || ct) ? outDate(p, { b, planned, field }) : null;
      const period = harvestPeriod(c, b, field, p, shelteredTill), { first } = period;
      const actualClear = clearDateOf(p), failure = p.workflow && p.workflow.outcome === 'failed' ? s2d(p.workflow.failureDate) : null;
      // The frost cuts the harvest short in open ground, and what is not picked is lost (yieldOf follows the days left). Not where
      // work is recorded (a clear or a failure says what happened), and not for a crate or tower still under shelter on the frost.
      // a failure recorded counts with its day or without, and so does a planting marked failed (its panel's "Mark as failed…")
      const recorded = !!actualClear || !!(p.workflow && p.workflow.outcome === 'failed') || !!failedOn(p);
      const frostCut = period.frost && !recorded && !(shelteredTill && shelteredTill > period.frost.day) && period.frost.day < period.last ? period.frost : null;
      let last = frostCut ? frostCut.day : period.last;
      if (validDate(failure) && failure < last) last = failure;
      if (actualClear && actualClear < last) last = actualClear;
      const lost = failedOn(p);
      if (lost && addDays(lost, -1) < last) last = addDays(lost, -1);
      const harvestDays = Math.max(0, dayDiff(last, first) + 1), days = Math.max(1, dayDiff(last, field) + 1);
      const blackoutDays = last >= first ? blackoutOverlapDays(c, first, last, { summerOK: c.summerOK }, g) : 0;
      const result = {
        planting: p, b, g, c, tw, rack, ct, kind: tw ? 'tower' : rack ? 'bench' : ct ? 'containers' : 'bed',
        established: p.established === true, layout, physicalLength, len, cap: capOf(b), partial: !tw && len < capOf(b),
        rows, totalRows: layout ? layout.totalRows : rows, inRow, rowSp, plants, seeds, seedG, bulbs, cells, trays,
        usedSites: tw ? plants : null, totalSites: tw ? sites(b) : null, ...(net ? { net } : {}),
        planned, field, sow: gh, plannedSow: plannedGh, sowDefault, sowSet: !!sowOwn, start: gh || field, slip: dayDiff(field, planned),
        first, last, modeledLast: period.modeledLast, automaticEnd: period.automaticEnd, harvestMode: period.harvestMode,
        harvestDays, expectedHarvestDays: period.expectedDays, removal: period.removal, actualClear, ...(lost ? { failed: d2s(lost) } : {}),
        // the first fall frost ended the harvest (and nothing after it did): { day, planned: the last day it was to be picked, plannedDays }.
        // Only a planting the frost cut carries the key, so that every other planting's reckoning reads as it did before the rule.
        ...(frostCut ? { frostCut } : {}),
        // bought in as plants or plugs (startedFrom): how many to buy, the spare in it. Only such a planting carries the keys.
        ...(boughtIn ? { boughtIn: true, buy } : {}),
        ...(sowRec && sowRec.baseline === 'unknown' ? { sowBaseline: 'unknown' } : {}),
        area: tw || rack || ct ? 0 : (+b.w || 0) * len, days, blackoutDays,
        occupiedDays: actualClear ? Math.max(1, dayDiff(actualClear, field) + 1) + turnoverFor(p) : days + turnoverFor(p)
      };
      result.out = outDate(p, result);
      if (sameDayTowerCycle(p, result) && (!actualClear || actualClear <= last)) result.occupiedDays = Math.max(1, dayDiff(last, field));
      return result;
    }

    // ── occupancy: when and how much of a space a planting holds ──
    function sameDayTowerCycle(p, r) {
      const cyc = p.towerCycle;
      return r.tw && !!cyc && cyc.v === 1 && cyc.replantSameDay === true && Number.isInteger(cyc.days) && cyc.days > 0 && p.harvestMode === 'window' && +p.hw === 1 && turnoverFor(p) === 0 && r.harvestDays === 1;
    }
    function occupancyFrom(p, r) {
      if (p.established !== true) return r.field;
      // a planting of the stand marked failed does not start it: what is left of the stand holds from its own days
      const models = standMates(p).filter(q => q === p || !failedOn(q)), actual = models.map(q => s2d(doneOf(q, 'field') || (q.established !== true ? fieldDateOf(q) : null))).filter(validDate);
      if (actual.length) return minDate(actual);
      const dates = models.map(q => s2d(q.date)).filter(validDate), first = dates.length ? minDate(dates) : r.field;
      return new Date(first.getFullYear(), 0, 1);
    }
    /** Last day the space is held, turnover days included. Infinity = open-ended stand. A planting marked failed holds it to the day before. */
    function occupancyThrough(p, r) {
      const held = heldThrough(p, r), lost = failedOn(p);
      return lost && addDays(lost, -1) < held ? addDays(lost, -1) : held;
    }
    /** True when a planting never occupies its space (for example, marked failed before it reached the ground). */
    function neverInGround(p, r) {
      r = r || calc(p);
      if (!r) return true;
      return occupancyThrough(p, r) < occupancyFrom(p, r);
    }
    function heldThrough(p, r) {
      if (r.rack && r.c.micro) { const end = addDays(r.first, -1), clear = clearDateOf(p); return clear && clear < end ? clear : end; }
      if (p.workflow && p.workflow.outcome === 'failed') {
        const shared = isStandingCrop(p, r) ? standMates(p).map(clearDateOf).filter(validDate) : [];
        const cleared = clearDateOf(p) || (shared.length ? minDate(shared) : null);
        if (!cleared) return Infinity;
        return p.established === true ? cleared : new Date(Math.max(r.field, cleared));
      }
      if (isStandingCrop(p, r)) {
        const end = standEndDate(p);
        if (!end) return Infinity;
        return addDays(end, turnoverFor(p));
      }
      const cleared = clearDateOf(p);
      if (sameDayTowerCycle(p, r) && (!cleared || cleared <= r.last)) return new Date(Math.max(r.field, addDays(r.last, -1)));
      const end = new Date(Math.max(r.field, cleared || r.last));
      return addDays(end, turnoverFor(p));
    }
    /** The last day a planting stands in its bed as crop (turnover days are not crop): Infinity for a stand that stays planted. */
    function standsThrough(p, r) {
      const until = (r.rack && r.c.micro) || (p.workflow && p.workflow.outcome === 'failed') ? occupancyThrough(p, r)
        : isStandingCrop(p, r) ? (standEndDate(p) || Infinity) : (clearDateOf(p) || r.last);
      const lost = failedOn(p);
      return lost && addDays(lost, -1) < until ? addDays(lost, -1) : until;
    }
    /** The last day cropsAt shows a planting: standsThrough, less the last day of a tower cycle replanted the same day it ends,
     *  which gives way to the next cycle in the same space (Find, js/find.js, names its days by it). */
    function shownThrough(p, r) {
      const until = standsThrough(p, r);
      if (!sameDayTowerCycle(p, r)) return until;
      const held = occupancyThrough(p, r);
      if (!(held < until)) return until;
      const next = plantingsIn(p.bedId).some(q => {
        if (q.id === p.id) return false;
        const x = calc(q);
        return !!x && !neverInGround(q, x) && x.field >= r.last && occupancyFrom(q, x) <= until && !standApart(r.b, p, q);
      });
      return next ? held : until;
    }
    const standingCache = new Map();
    function standingIn(bedId) {
      let list = standingCache.get(bedId);
      if (list) return list;
      list = [];
      for (const p of plantingsIn(bedId)) {
        const r = calc(p);
        if (!r) continue;
        list.push({
          p,
          r,
          from: occupancyFrom(p, r),
          through: standsThrough(p, r),
          occThrough: occupancyThrough(p, r),
          estYear: p.established === true ? r.planned.getFullYear() : -Infinity,
          sameDayTower: sameDayTowerCycle(p, r),
          stand: standKey(p)
        });
      }
      list.sort((a, b) => b.r.field - a.r.field);
      standingCache.set(bedId, list);
      return list;
    }
    /** Plantings standing in a bed on a date (turnover days are not shown as crop). */
    function cropsAt(bedId, date) {
      const list = standingIn(bedId);
      if (!list.length) return [];
      const year = date.getFullYear();
      const matches = [];
      for (const x of list) {
        if (!(x.from <= date)) continue;
        if (x.estYear > year) continue;
        if (date <= x.through) matches.push(x);
      }
      if (!matches.length) return [];
      if (matches.length === 1 && !matches[0].sameDayTower) return [matches[0].r];
      const seen = new Set();
      const out = [];
      for (const x of matches) {
        if (x.sameDayTower && x.occThrough < date && matches.some(y => y.p.id !== x.p.id && y.r.field >= x.r.last && !standApart(x.r.b, x.p, y.p))) continue;
        if (x.stand) {
          if (seen.has(x.stand)) continue;
          seen.add(x.stand);
        }
        out.push(x.r);
      }
      if (out.length > 1) out.sort((a, b) => b.len - a.len || b.field - a.field);
      return out;
    }
    // When each planting holds its space, worked out once per space: a crate group or a bench can hold a hundred plantings,
    // and every one of them is asked about every other.
    const heldCache = new Map();
    function heldIn(b) {
      let list = heldCache.get(b.id);
      if (list) return list;
      list = [];
      for (const q of plantingsIn(b.id)) {
        const r = calc(q);
        if (r && !neverInGround(q, r)) list.push({ p: q, r, field: occupancyFrom(q, r), last: occupancyThrough(q, r), len: r.tw ? portsHeld(b, [q]) : r.len, key: standKey(q) });
      }
      heldCache.set(b.id, list);
      return list;
    }

    // ── several crops in one tower, or in the same crates ──
    /** The ports taken by plantings that stand in a tower together: all of them, where one of them names none. */
    const portsHeld = (b, list) => capOf(b) - Towers.openPorts(list.map(q => q.ports), sites(b)).length;
    /** Do two plantings share a tower, or the same crates, and want no port or square of each other's? */
    function standApart(b, p, q) {
      if (!p || !q) return false;
      if (isTower(b)) return !!p.ports && !!q.ports && !Towers.meet(p.ports, q.ports, sites(b));
      const a = netOf(p, b), z = netOf(q, b);
      if (!a || !z || !a.mix || a.mix !== z.mix || (Number.isInteger(p.seat) && Number.isInteger(q.seat) && p.seat !== q.seat)) return false;
      const meets = () => Net.meet(a, z, netBox(b, Math.max(lenOf(p, b), lenOf(q, b)), Number.isInteger(p.seat) ? p.seat : q.seat));
      if (plantingById.get(p.id) !== p || plantingById.get(q.id) !== q) return !meets();
      const key = p.id < q.id ? p.id + '|' + q.id : q.id + '|' + p.id;   // two of the plan's own are asked about again on every day either stands there
      if (!meetCache.has(key)) meetCache.set(key, meets());
      return !meetCache.get(key);
    }
    const meetCache = new Map();
    const inMix = (p, b) => !!(p && (netOf(p, b) || {}).mix);
    const mixCache = new Map();
    /**
     * The crates of a group that several flowers stand in together: planting id -> { id, n, ids }, for the plantings that share theirs.
     * Two share crates that are there on the same day and want none of each other's squares; so one flower may follow another in the
     * squares it left, while a third stands beside both. `n` is the most crates they are in on one day.
     */
    function mixesIn(b) {
      let out = mixCache.get(b.id);
      if (out) return out;
      out = new Map();
      const all = isCt(b) ? heldIn(b).filter(h => inMix(h.p, b)) : [], groupOf = new Map(all.map(x => [x, [x]]));
      all.forEach((x, i) => {
        for (const y of all.slice(0, i)) {
          const mine = groupOf.get(x), theirs = groupOf.get(y);
          if (mine === theirs || x.field > y.last || y.field > x.last || !standApart(b, x.p, y.p)) continue;
          for (const z of theirs) { mine.push(z); groupOf.set(z, mine); }
        }
      });
      for (const g of new Set(groupOf.values())) {
        if (g.length < 2) continue;
        const ids = g.map(x => x.p.id).sort(), mix = { id: 'mix:' + ids[0], n: Math.max(...g.map(x => lengthTogether(b, g.filter(y => y.field <= x.field && y.last >= x.field)))), ids };
        for (const x of g) out.set(x.p.id, mix);
      }
      mixCache.set(b.id, out);
      return out;
    }
    const sharedCrates = p => { const b = bedOf(p.bedId); return (b && mixesIn(b).get(p.id)) || null; };
    /** How much of a space plantings take that stand there on one day, [{ p, len }]: crates that several flowers share are counted once. */
    function lengthTogether(b, list) {
      const lots = [];
      let sum = 0;
      for (const x of list) if (!inMix(x.p, b)) sum += x.len || 0;
      // the longest first, so that what they come to does not hang on the order the plan lists them in
      for (const x of list.filter(y => inMix(y.p, b)).sort((a, z) => (z.len || 0) - (a.len || 0) || (a.p.id < z.p.id ? -1 : 1))) {
        const lot = lots.find(l => l.every(y => standApart(b, x.p, y.p)));
        if (lot) lot.push(x);
        else { lots.push([x]); sum += x.len || 0; }
      }
      return sum;
    }
    /** The containers of a group that plantings are in through the season, [{ p, from, to, len }], as spans [{ from, to, n }]. `to` is the day after, theirs and here. */
    function cratesInUse(b, list) {
      const days = [...new Set(list.flatMap(x => [+x.from, +x.to]))].sort((a, z) => a - z), out = [];
      days.slice(0, -1).forEach((d, i) => {
        const n = lengthTogether(b, list.filter(x => +x.from <= d && +x.to > d)), last = out[out.length - 1];
        if (!n) return;
        if (last && last.n === n && +last.to === d) last.to = new Date(days[i + 1]);
        else out.push({ from: new Date(d), to: new Date(days[i + 1]), n });
      });
      return out;
    }
    function occupants(b, ignoreId, extra) {
      const ignore = plantingById.get(ignoreId), ignoreStand = ignore ? standKey(ignore) : null, byStand = new Map(), out = [];
      for (const held of heldIn(b)) {
        if (held.p.id === ignoreId || (ignoreStand && held.key === ignoreStand)) continue;
        const x = { p: held.p, r: held.r, field: held.field, last: held.last, len: held.len, all: [held.p] }, key = held.key;
        if (key) {
          const prev = byStand.get(key);
          if (prev) { prev.field = new Date(Math.min(prev.field, x.field)); prev.last = Math.max(prev.last, x.last); prev.len = Math.max(prev.len, x.len); prev.all.push(held.p); }
          else { byStand.set(key, x); out.push(x); }
        } else out.push(x);
      }
      for (const rest of b.restPeriods || []) {
        if (rest.active !== false && validDate(s2d(rest.from)) && validDate(s2d(rest.to)) && rest.to >= rest.from) out.push({ field: s2d(rest.from), last: s2d(rest.to), len: capOf(b), rest: true });
      }
      for (const x of extra || []) if (x.bedId === b.id) out.push({ ...x, last: x.last === Infinity ? Infinity : addDays(x.last, turnoverFor(x)) });
      return out;
    }
    /** Free capacity of a space over [from, to] (bed-feet, trays or containers), ignoring one planting. `who`: the planting that asks, where it is not in the plan as it stands. */
    function roomFor(b, from, to, ignoreId, extra, candidateTurnover, who) {
      if (!b || !validDate(from) || (to !== Infinity && !validDate(to)) || to < from) return 0;
      const ignore = plantingById.get(ignoreId);
      const proposed = candidateTurnover == null ? turnoverFor(ignore) : Math.max(0, Math.round(finite(candidateTurnover)));
      const through = to === Infinity ? Infinity : addDays(to, proposed);
      const asks = who || ignore, oc = occupants(b, ignoreId, extra).filter(x => x.field <= through && x.last >= from && !(asks && x.all && x.all.every(q => standApart(b, asks, q))));
      if (isTower(b)) return oc.length ? 0 : capOf(b);
      const L = capOf(b);
      if (!oc.length) return L;
      if (!(ignore && ignore.bedLayout) && plantingsIn(b.id).some(q => {
        if (q.id === ignoreId || !q.bedLayout) return false;
        const r = calc(q);
        return r && !neverInGround(q, r) && occupancyFrom(q, r) <= through && occupancyThrough(q, r) >= from;
      })) return 0;
      // The fullest moment is at the start or on a day something else arrives. Dates are compared as numbers: with a hundred
      // plantings in one group of crates this runs a million times.
      const n = oc.length, a = new Array(n), z = new Array(n), F = +from, T = +through;
      for (let i = 0; i < n; i++) { a[i] = +oc[i].field; z[i] = +oc[i].last; }
      const heldAt = mixesIn(b).size ? t => lengthTogether(b, oc.filter((x, i) => a[i] <= t && z[i] >= t)) : t => { let sum = 0; for (let i = 0; i < n; i++) if (a[i] <= t && z[i] >= t) sum += oc[i].len; return sum; };
      let min = Math.min(L, L - heldAt(F));
      for (let i = 0; i < n; i++) if (a[i] > F && a[i] <= T) min = Math.min(min, L - heldAt(a[i]));
      return min;
    }
    function overlap(p, q) {
      if (p.bedId !== q.bedId || p.id === q.id || (standKey(p) && standKey(p) === standKey(q))) return false;
      const a = calc(p);
      const b = calc(q);
      if (!a || !b || neverInGround(p, a) || neverInGround(q, b) || standApart(a.b, p, q)) return false;
      return occupancyFrom(p, a) <= occupancyThrough(q, b) && occupancyFrom(q, b) <= occupancyThrough(p, a);
    }
    function splitOverlaps(p, r) {
      if (!r || !r.layout || neverInGround(p, r)) return [];
      const from = occupancyFrom(p, r);
      const through = occupancyThrough(p, r);
      return plantingsIn(p.bedId).filter(q => {
        if (q === p || q.id === p.id) return false;
        const t = calc(q);
        return t && t.layout && !neverInGround(q, t) && occupancyFrom(q, t) <= through && occupancyThrough(q, t) >= from && splitIntersects(r.layout, t.layout);
      });
    }

    // ── planning flags ──
    /** The field warning of a planting that goes in before its first field day: its text, or null. frost false: as if the last spring frost set no day. */
    function fieldStartWarning(p, r, frost = true) {
      const g = r.g || {}, od = outDate(p, r), covered = !!od, category = fieldSeasonFor(r.c), firstField = firstFieldDate(r.c, r.b, r.field.getFullYear(), p, frost);
      if (!p.established && g.type === 'field' && (category !== 'none' || validMonthDay(r.c.firstSafeField)) && firstField && r.field < firstField && !(covered && od >= firstField)) {
        return `${validMonthDay(r.c.firstSafeField) ? 'Crop-specific' : category === 'warm' ? 'Warm-season' : 'Cool-season'} field planting starts ${d2s(firstField)} here; this goes in ${d2s(r.field)}.`;
      }
      return null;
    }
    /** A planting early for its first field day only because of the last spring frost: that field warning's text; null otherwise (the frost rule, #100). */
    function fieldFrostOnly(p, r) {
      r = r || calc(p);
      if (!r) return null;
      const t = fieldStartWarning(p, r);
      return t && !fieldStartWarning(p, r, false) ? t : null;
    }
    /** @returns {{k:string,t:string,day?:string,side?:string}[]} k = field | frost | closed | season | rotation | overlap | timing | outcome */
    function warnings(p, r) {
      r = r || calc(p);
      if (!r) return [];
      const out = [], g = r.g || {}, od = outDate(p, r), covered = !!od, year = r.field.getFullYear();
      const coverAdvance = rowCoverAdvance(p, r.b, r.c), early = fieldStartWarning(p, r);
      if (early) out.push({ k: 'field', side: 'early', day: d2s(firstFieldDate(r.c, r.b, year, p, true)), t: early });
      const outdoorField = shelterValid(r.b) && (isTower(r.b) || isCt(r.b)) ? outDate(p, r) || r.field : r.field, lastOutdoor = lastFieldDate(r.c, r.b, outdoorField.getFullYear());
      if (!p.established && lastOutdoor && outdoorField > lastOutdoor) out.push({ k: 'field', side: 'late', day: d2s(lastOutdoor), t: `Outdoor planting ends ${d2s(lastOutdoor)}; this goes in ${d2s(outdoorField)}.` });
      if (failedOn(p)) out.push({ k: 'outcome', t: `Marked failed ${p.failed.on}: its bed is free from that day.` });
      else if (p.workflow && p.workflow.outcome === 'failed') out.push({ k: 'outcome', t: `Crop failure recorded ${p.workflow.failureDate}.` });
      else if (!isCoverCrop(r.c) && r.harvestDays === 0 && !r.frostCut) out.push({ k: 'timing', t: `First harvest (${d2s(r.first)}) falls after the harvest period ends (${d2s(r.last)}).` });
      if (!isCoverCrop(r.c) && r.harvestMode === 'season' && r.harvestDays > 0 && r.harvestDays < positive(r.c.yieldDays, positive(r.c.hw, 1)) && !r.frostCut) {   // the frost's own note says it when it cuts
        out.push({ k: 'season', t: `Only ${r.harvestDays} harvest days remain of a ${r.expectedHarvestDays}-day season; yield is reduced in proportion.` });
      }
      if (!isCoverCrop(r.c) && p.harvestEnd && r.harvestMode === 'season' && r.last > r.automaticEnd) out.push({ k: 'season', t: `Harvest end ${d2s(r.last)} runs past the automatic season end ${d2s(r.automaticEnd)}.` });
      if (r.frostCut && !isCoverCrop(r.c)) {
        const fc = r.frostCut, once = sellRule(p.cropId).pattern === 'once';
        out.push({ k: 'frost', side: 'fall', day: d2s(fc.day), t: !r.harvestDays ? `Ready ${d2s(r.first)}, after the first frost (${d2s(fc.day)}): nothing is picked.`
          : once ? `Cleared before the first frost (${d2s(fc.day)}), which ends its harvest days.`
            : `The first frost (${d2s(fc.day)}) ends its harvest: ${r.harvestDays} of ${fc.plannedDays} days are picked, and the yield follows.` });
      }
      // E2c part 2: something it sells first picked before its days to harvest, and a young stand's share, said quietly
      if (!isCoverCrop(r.c)) {
        const y = yieldOf(p, r), parts = y ? soldOf(p, r, y) : null;
        for (const x of parts || []) {
          if (x.thing && x.age && x.age.season === 0 && +x.first !== +r.first) out.push({ k: 'stand', t: `${x.name} first picked ${d2s(x.first)}, before the stand is planted (${x.age.year}): none counted that year.` });
          if (!x.asked) continue;
          // what was asked and what applies, with the day it goes into its bed named: never a number that is not so
          out.push({ k: 'pick', t: x.ahead === x.asked ? `${x.name} first picked ${d2s(x.first)}, ${x.ahead} day${x.ahead === 1 ? '' : 's'} before its days to harvest (${d2s(r.first)}).`
            : x.ahead ? `${x.name} first picked ${d2s(x.first)}, ${x.ahead} of the ${x.asked} days early asked: it goes into its bed ${d2s(r.field)}.`
              : `${x.name}: ${x.asked} days early asked; none can apply: it goes into its bed ${d2s(r.field)} and is first picked with ${r.c.name} on ${d2s(x.first)}.` });
        }        if (y && y.age && y.age.season === 0) out.push({ k: 'stand', t: `First picked ${d2s(r.first)}, before the stand is planted (${y.age.year}): none counted that year.` });
        else if (y && y.age && y.age.season < 3) out.push({ k: 'stand', t: y.age.share > 0 ? `Planted in ${y.age.year}, its ${y.age.season === 1 ? 'first' : 'second'} season: ${Math.round(y.age.share * 10) / 10}% of a mature stand’s yield.` : `Planted in ${y.age.year}, its ${y.age.season === 1 ? 'first' : 'second'} season: nothing is picked.` });
      }
      if (r.c.frostTender && g.frost) {
        const exposed = od && od > r.field ? od : r.field;
        if (exposed <= r.last) {
          const off = finite(g.frostOffset), spring = addDays(frostDates(exposed.getFullYear()).last, -off - coverAdvance);
          if (exposed < spring) out.push({ k: 'frost', side: 'spring', day: d2s(spring), ...(coverAdvance > 0 ? { covered: true } : {}), t: `Goes out ${d2s(exposed)}, before the last-frost planning date ${d2s(spring)} in ${g.name}.` });
          const fall = addDays(frostDates(r.last.getFullYear()).first, off);
          if (r.last > fall) out.push({ k: 'frost', side: 'fall', day: d2s(fall), t: `Harvest runs past the first frost (${d2s(fall)}).` });
        }
      }
      const win = gWindow(g, year);
      if (win.open && r.field < win.open && !(covered && od >= win.open)) out.push({ k: 'closed', t: `${g.name} opens ${d2s(win.open)}; this goes in ${d2s(r.field)}.` });
      const winEnd = gWindow(g, r.last.getFullYear()).close;
      if (winEnd && r.last > winEnd) out.push({ k: 'closed', t: `${g.name} closes ${d2s(winEnd)}; harvest runs to ${d2s(r.last)}.` });
      if (r.blackoutDays > 0) out.push({ k: 'season', t: `${r.blackoutDays} of ${dayDiff(r.last, r.first) + 1} harvest days fall in ${r.c.name}'s summer gap; expect bolting or bitterness.` });

      const ct = r.c.catalogTiming;
      if (ct && ct.inferredBasis && ct.conversion === 'seed-minus-nursery') {
        out.push({ k: 'model', t: `Maturity is a guess: the supplier prints ${ct.printed} days without saying from when. Its page text mentions sowing, so ${ct.nurseryDays} nursery days were subtracted, leaving ${ct.baseDays}. Say what this variety's days are counted from.` });
      }
      const prev = neverInGround(p, r) ? null : plantingsIn(p.bedId).filter(q => q.id !== p.id).map(q => ({ q, x: calc(q) })).filter(x => x.x && !neverInGround(x.q, x.x) && x.x.field < r.field).sort((a, b) => b.x.field - a.x.field)[0];
      const years = settings.rotationYears || 3;
      if (prev && !r.tw && !r.rack && !r.ct && prev.x.c.family === r.c.family && prev.x.c.id !== r.c.id && prev.x.c.family !== 'Cover crop' && dayDiff(r.field, prev.x.field) < 365 * years) {
        out.push({ k: 'rotation', t: `${r.c.family} follows ${prev.x.c.name} (${d2s(prev.x.field)}) in this bed within ${years} years.` });
      }
      const clashes = conflicts(p, r);
      if (clashes.length) {
        if (r.tw) out.push({ k: 'overlap', t: 'Overlaps another planting in this tower.' });
        else if (r.layout && splitOverlaps(p, r).length) out.push({ k: 'overlap', t: 'Row/block allocations overlap in the bed.' });
        else {
          const room = roomFor(r.b, occupancyFrom(p, r), occupancyThrough(p, r), p.id, null, 0, p);
          const u = capUnit(r.b);
          out.push({ k: 'overlap', t: room <= 0 || room >= r.len - 0.01 ? 'Overlaps another planting here (turnover days count).' : `Only ${Math.max(0, Math.floor(room))} ${u} free while these ${+r.len.toFixed(2)} ${u} are in use.` });
        }
      }
      return out;
    }
    /** Field-season, frost and garden-open/close notes for one planting, deduplicated when the frost note alone explains an early field date. */
    function dateWarnings(p, r) {
      r = r || calc(p);
      if (!r) return [];
      const all = warnings(p, r);
      const hasFrost = all.some(w => w.k === 'frost');
      const frostOnly = hasFrost ? fieldFrostOnly(p, r) : null;
      const out = all.filter(w => {
        if (w.k !== 'field' && w.k !== 'frost' && w.k !== 'closed') return false;
        if (w.k === 'field' && frostOnly && w.t === frostOnly) return false;
        return true;
      });
      if (!out.some(w => w.k === 'field') && !p.established && !isRack(r.b) && !r.c.micro) {
        const win = fieldPlantingWindow(r.b, r.field.getFullYear());
        const od = outDate(p, r);
        if (validDate(win.from) && r.field < win.from && !(od && od >= win.from)) {
          out.unshift({ k: 'field', t: `Outdoor planting starts ${d2s(win.from)} here; this goes in ${d2s(r.field)}.` });
        }
      }
      return out;
    }

    // ── footprints and guard rails ──
    // A planting in a soil bed covers a rectangle:
    // feet along the bed and a share of its width. Two plantings collide when they
    // hold the same ground at the same time. Benches and container groups still
    // share by count; a tower is held whole, or by the ports its plantings name.
    function footprint(p, r) {
      if (!r || !isSoilBed(r.b)) return null;
      if (r.layout) {
        const y = r.layout;
        return { a0: y.startFt, a1: y.startFt + r.physicalLength, x0: y.rowStart / y.totalRows, x1: (y.rowStart + y.rowCount) / y.totalRows, rows: { start: y.rowStart, count: y.rowCount, total: y.totalRows } };
      }
      const len = r.physicalLength, a0 = len >= r.cap - 1e-6 ? 0 : Math.max(0, finite(p.startFt));
      return { a0, a1: a0 + len, x0: 0, x1: 1, rows: null };
    }
    const rectsCross = (f, g) => f.a0 < g.a1 - 1e-6 && g.a0 < f.a1 - 1e-6 && f.x0 < g.x1 - 1e-6 && g.x0 < f.x1 - 1e-6;
    /**
     * Bench room is shown as a load and never enforced. So nothing is ever "too long" or "booked twice" on the stand-in space
     * live trays are filed under, on a bench that has no tray count of its own (a stand-in by another name), or for a tray
     * batch made from weekly demand wherever it stands.
     */
    const unbounded = (p, b) => isPool(b) || (isRack(b) && (!(capOf(b) > 0) || !!(p && p.liveTray)));
    /** Does a planting ask for more than its space holds? */
    function overflow(p, r) {
      if (!r || r.tw || unbounded(p, r.b)) return false;
      const f = footprint(p, r);
      return f ? f.a1 > r.cap + 1e-6 : r.len > r.cap + 1e-6;
    }
    /** Everything that holds part of a space at some point in [from, through], and the part it holds. */
    function holders(b, from, through, ignoreId) {
      if (!b || !validDate(from) || (through !== Infinity && !validDate(through)) || through < from) return [];
      const ignore = plantingById.get(ignoreId), ignoreStand = ignore ? standKey(ignore) : null, out = [], cap = capOf(b);
      for (const held of heldIn(b)) {
        if (held.p.id === ignoreId || (ignoreStand && held.key === ignoreStand)) continue;
        if (held.field <= through && held.last >= from) out.push({ p: held.p, r: held.r, from: held.field, through: held.last, rect: footprint(held.p, held.r), len: held.len });
      }
      for (const rest of b.restPeriods || []) {
        const a = s2d(rest.from), z = s2d(rest.to);
        if (rest.active !== false && validDate(a) && validDate(z) && z >= a && a <= through && z >= from) out.push({ rest: true, from: a, through: z, rect: { a0: 0, a1: cap, x0: 0, x1: 1, rows: null }, len: cap });
      }
      return out;
    }
    /** What a planting, saved or proposed, collides with. */
    function conflicts(p, r) {
      r = r || calc(p);
      if (!r || unbounded(p, r.b) || neverInGround(p, r)) return [];
      const from = occupancyFrom(p, r), through = occupancyThrough(p, r), others = holders(r.b, from, through, p.id).filter(o => o.rest || !standApart(r.b, p, o.p));
      if (!others.length || r.tw) return others;
      const mine = footprint(p, r);
      if (mine) return others.filter(o => rectsCross(mine, o.rect));
      return roomFor(r.b, from, through, p.id, null, 0, p) >= r.len - 0.01 ? [] : others;
    }
    /** Work out a planting that is not in the plan (yet), without caching it. */
    const evaluate = draft => calcRaw(draft);
    /** Check a proposed planting against the guard rails. */
    function fit(draft) {
      const r = calcRaw(draft);
      if (!r) return { ok: false, r: null, blockers: [], over: false };
      const blockers = conflicts(draft, r), over = overflow(draft, r);
      return { ok: !blockers.length && !over, r, from: occupancyFrom(draft, r), through: occupancyThrough(draft, r), blockers, over, rect: footprint(draft, r) };
    }
    /** Occupied length and free length of a space on one date. */
    function bedStatus(b, date) {
      const here = cropsAt(b.id, date), cap = capOf(b);
      const used = isTower(b) ? (here.length ? portsHeld(b, here.map(r => r.planting)) : 0) : Math.min(cap, lengthTogether(b, here.map(r => ({ p: r.planting, len: r.len }))));
      // Turnover days after the last harvest still hold the bed.
      const resting = !here.length && standingIn(b.id).some(x => x.from <= date && date <= x.occThrough);
      return { crops: here, cap, used, free: Math.max(0, cap - used), resting };
    }
    // ── heated bench room in use ──
    const ctFt2 = ct => { const [w, l] = ctDims(ct); return w * l; };
    /** Still-applicable deliberate delay for potting up (`tasks.delay.potup`), matching Week.steps(). */
    function potUpDelay(p, planned) {
      const put = p && p.tasks && p.tasks.delay && p.tasks.delay.potup;
      if (!put || typeof put !== 'object' || Array.isArray(put)) return null;
      if (!isIsoDay(put.from) || !isIsoDay(put.to)) return null;
      // where the sowing was never recorded, a late hardening moves the plan's own potting day too (#782)
      const hardenPush = doneOf(p, 'sow') ? null : sowPushState(p).hardenPush;
      return put.own === d2s(planned) || (hardenPush && put.own === d2s(addDays(planned, -hardenPush.days))) ? s2d(put.to) : null;
    }
    function potUpDate(r) {
      const planned = potUpPlanned(r), actual = planned ? doneOf(r.planting, 'potup') : null;
      if (actual) return s2d(actual);
      return planned ? (potUpDelay(r.planting, planned) || planned) : null;
    }
    /**
     * The first day its seedlings count in pots on the benches. A potting up whose day is past and is not recorded has not been done:
     * what was sown still stands in its plug tray, today too, until it is recorded, skipped, or later work is (#1360).
     */
    function pottedFrom(r) {
      const due = potUpDate(r), p = r && r.planting, skip = p && p.tasks && p.tasks.skip && p.tasks.skip.potup;
      const waits = due && todayOpt && d2s(due) < todayOpt && doneOf(p, 'sow') && !skip && !['potup', 'harden', 'field', 'move', 'harvest', 'flip'].some(k => doneOf(p, k));
      return waits ? addDays(s2d(todayOpt), 1) : due;
    }
    /** The day the plan works out for potting up, whatever was recorded for it. */
    function potUpPlanned(r) {
      if (!r || !r.sow || r.c.prop !== 'potup' || r.tw || r.established) return null;
      return addDays(r.sow, Math.round(Math.max(0, finite(r.c.potUpWk, 2)) * 7));
    }
    // A capacity chosen on the nursery card applies to both the bench and the stock of carriers.
    // Plans from before that choice retain the bench's crop value and Supplies' historical default.
    function carrierSize(c, supplies = (S.lrfNext || {}).supplies) {
      if (c && [10, 15].includes(c.carrierSize)) return c.carrierSize;
      return supplies && [10, 15].includes(supplies.carrierSize) ? supplies.carrierSize : null;
    }
    const potsPerCarrier = c => carrierSize(c) || Math.max(1, Math.round(positive(c.perCarrier, 10)));
    const propEndOf = (p, r) => {
      const failure = failedOn(p) || (p.workflow && p.workflow.outcome === 'failed' ? s2d(p.workflow.failureDate) : null);
      return validDate(failure) && failure < r.field ? failure : r.field;
    };
    /**
     * What one planting's seedlings take up on a date: trays, or carriers of pots once potted up.
     * A planting in a shared batch takes its share of the batch's whole trays or whole carriers.
     */
    function propOf(r, date) {
      if (!r || !r.sow || !r.cells) return null;
      const c = r.c, pd = pottedFrom(r), plan = r.sowing, pot = !r.tw && (c.prop === 'pot' || (c.prop === 'potup' && (!date || (pd && date >= pd))));
      if (pot) {
        const per = potsPerCarrier(c), size = positive(c.potSize, 4.5), cells = plan && plan.potUpCells != null ? plan.potUpCells : r.cells;
        let batchCells = plan && plan.batch && plan.batch.potUpCells != null ? plan.batch.potUpCells : cells;
        if (plan && plan.shared && Array.isArray(plan.memberIds) && plan.memberIds.length > 1) {
          let active = 0;
          let selfActive = false;
          for (const id of plan.memberIds) {
            const mp = plantingById.get(id);
            const mr = mp && calc(mp);
            if (!mr || !mr.sow || !mr.cells || offGround(mp, mr)) continue;
            const mEnd = propEndOf(mp, mr);
            const mFrom = mr.c.prop === 'pot' ? mr.sow : pottedFrom(mr);
            if (!mFrom || mFrom >= mEnd) continue;
            if (date && (date < mFrom || date >= mEnd)) continue;
            active += mr.sowing && mr.sowing.potUpCells != null ? mr.sowing.potUpCells : mr.cells;
            if (r.planting && id === r.planting.id) selfActive = true;
          }
          if (selfActive && active > 0) batchCells = active;
        }
        const n = plan && plan.shared && batchCells ? Math.ceil(batchCells / per) * cells / batchCells : Math.ceil(cells / per), ft2 = n * size * size * per / 144;
        return { kind: 'pot', n, eq: ft2 / TRAY_FT2, ft2 };
      }
      const n = plan && plan.trays != null ? plan.trays : (r.trays || Math.ceil(r.cells / positive(c.tray, 72)));
      return { kind: r.tw ? 'rockwool' : 'tray', n, eq: plan && plan.eq != null ? plan.eq : n, ft2: plan && plan.ft2 != null ? plan.ft2 : n * TRAY_FT2 };
    }
    /** The day a sheltered crate leaves the bench: when it moves out, the day it failed there, or the day after it was cleared. */
    function underCoverTill(p) {
      const r = calc(p), lost = failedOn(p), out = lost && lost < r.out ? lost : r.out;
      return r.actualClear && r.actualClear < out ? addDays(r.actualClear, 1) : out;
    }
    let benchItemsCache = null;
    /** Everything that stands on a heated bench at some time: live trays, seedlings, and crates sheltered until they move out. */
    function benchItems() {
      if (benchItemsCache) return benchItemsCache;
      const items = [], counted = new Set();
      for (const p of S.plantings) {
        const r = calc(p);
        if (!r || offGround(p, r) || skippedStart(p, r)) continue;
        const propEnd = propEndOf(p, r);
        if (r.rack && r.c.micro && r.b.liveTrayPool) { const to = addDays(occupancyThrough(p, r), 1); if (to > r.field) items.push({ p, r, kind: 'live', from: r.field, to, n: r.len, eq: r.len }); }
        if (r.sow && r.cells && r.sow < propEnd) items.push({ p, r, kind: 'prop', from: r.sow, to: propEnd });
        if (r.ct && r.b.shelter && r.b.shelter.gardenId === 'nursery' && r.out && r.out > r.field) {
          const mix = sharedCrates(p), inside = q => { const x = calc(q); return x && !offGround(q, x) && !skippedStart(q, x) && x.out && x.out > x.field && underCoverTill(q) > x.field ? [{ p: q, from: x.field, to: underCoverTill(q), len: x.len }] : []; };
          if (counted.has(mix)) continue;
          if (mix) counted.add(mix);
          for (const { from, to, n } of cratesInUse(r.b, (mix ? mix.ids.map(id => plantingById.get(id)) : [p]).flatMap(inside))) items.push({ p, r, kind: 'crate', from, to, n, eq: n * ctFt2(ctOf(r.b)) / TRAY_FT2, floor: !cratesOnBenches });
        }
      }
      return (benchItemsCache = items);
    }
    const dayIndexKey = date => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
    let benchIndexCache = null;
    /** Day-bucketed index of `benchItems()` with precomputed pot-up, hardening, cool-rule and tray metadata. */
    function benchIndex() {
      if (benchIndexCache) return benchIndexCache;
      const byDay = new Map();
      const longItems = [];
      const coolMap = coolRuleMap();
      for (const it of benchItems()) {
        let meta;
        if (it.kind === 'prop') {
          const pd = pottedFrom(it.r);
          const prePot = propOf(it.r, it.from);
          const postPot = pd && pd < it.to ? propOf(it.r, pd) : prePot;
          const hs = hardenStart(it.r);
          const outdoor = raisedOutside(it.r);
          const coolEntry = it.r.tw || outdoor ? null : coolMap.get(it.p.cropId) || null;
          const coolAfter = coolEntry ? addDays(it.r.sow, coolEntry.after) : null;
          const plan = it.r.sowing;
          const potStart = it.r.c.prop === 'pot' ? it.from : pd;
          let potDynamic = false;
          if (!it.r.tw && (it.r.c.prop === 'pot' || it.r.c.prop === 'potup') && potStart && potStart < it.to && plan && plan.shared && Array.isArray(plan.memberIds) && plan.memberIds.length > 1) {
            for (const id of plan.memberIds) {
              if (id === it.p.id) continue;
              const mp = plantingById.get(id);
              const mr = mp && calc(mp);
              if (!mr || !mr.sow || !mr.cells || offGround(mp, mr)) continue;
              const mEnd = propEndOf(mp, mr);
              const mFrom = mr.c.prop === 'pot' ? mr.sow : pottedFrom(mr);
              if (!mFrom || mFrom >= mEnd) continue;
              if ((mFrom > potStart && mFrom < it.to) || (mEnd > potStart && mEnd < it.to)) {
                potDynamic = true;
                break;
              }
            }
          }
          const tray = plan && plan.tray;
          const group = (plan && plan.trayGroup) || null;
          const lotKey = group || (plan && plan.batchId) || it.p.id;
          const cells = positive(it.r.c.tray, 72);
          let slotStart = -1;
          let slotEnd = -1;
          if (group && !it.r.tw) {
            const gt = group.tray || tray;
            const per = gt && gt.rows > 0 ? gt.rows : gt && gt.cells > 0 && gt.columns > 0 ? gt.cells / gt.columns : 0;
            if (per > 0 && Number.isInteger(plan.rowsFrom) && plan.rowsFrom >= 0 && Number.isInteger(plan.rowsTo) && plan.rowsTo > plan.rowsFrom) {
              slotStart = Math.floor(plan.rowsFrom / per);
              slotEnd = Math.floor((plan.rowsTo - 1) / per);
            }
          }
          meta = {
            it,
            pd,
            prePot,
            postPot,
            potDynamic,
            hs,
            outdoor,
            coolEntry,
            coolAfter,
            lotKey,
            groupTrays: group && group.trays > 0 ? Math.ceil(group.trays - 1e-9) : 0,
            slotStart,
            slotEnd,
            trayName: tray ? tray.name : `${cells}-cell plug tray`,
            trayId: tray ? tray.id : 'tray-' + cells
          };
        } else {
          meta = {
            it,
            fixed: { kind: it.kind, n: it.n, eq: it.eq }
          };
        }
        const fromDay = dayIndexKey(it.from);
        const toDay = dayIndexKey(it.to);
        if (!Number.isFinite(fromDay) || !Number.isFinite(toDay) || toDay - fromDay > 1500) {
          longItems.push(meta);
        } else {
          for (let d = fromDay; d <= toDay; d++) {
            let bucket = byDay.get(d);
            if (!bucket) {
              bucket = [];
              byDay.set(d, bucket);
            }
            bucket.push(meta);
          }
        }
      }
      benchIndexCache = { byDay, longItems };
      return benchIndexCache;
    }
    const benchCandidates = date => {
      const idx = benchIndex();
      const bucket = idx.byDay.get(dayIndexKey(date));
      if (!idx.longItems.length) return bucket || [];
      return bucket ? bucket.concat(idx.longItems) : idx.longItems;
    };
    const propFromMeta = (meta, date) => (meta.it.kind === 'prop' ? (meta.pd && date >= meta.pd ? meta.postPot : meta.prePot) : meta.fixed);
    function addLotSlot(lot, meta) {
      if (meta.slotStart >= 0) {
        if (!lot.slots) lot.slots = new Set();
        for (let i = meta.slotStart; i <= meta.slotEnd; i++) lot.slots.add(i);
      } else {
        lot.hasSlots = false;
      }
    }
    function lotTrays(lot) {
      if (lot.hasSlots && lot.slots && lot.slots.size > 0) {
        return lot.groupTrays > 0 ? Math.min(lot.groupTrays, lot.slots.size) : lot.slots.size;
      }
      return Math.ceil(lot.n - 1e-9);
    }
    /** Heated bench room on one day, in tray spaces: what is there by kind, the total, and what the benches hold. */
    function benchDay(date, withLocations = false) {
      const row = { date: new Date(date), cap: heatedTraySpaces(), live: 0, crate: 0, tray: 0, pot: 0, rockwool: 0, total: 0, harden: 0, cool: 0, floorCrates: 0, items: [] };
      const hard = { live: 0, crate: 0, tray: 0, pot: 0, rockwool: 0 }, cool = { live: 0, crate: 0, tray: 0, pot: 0, rockwool: 0 };
      const outdoors = { live: 0, crate: 0, tray: 0, pot: 0, rockwool: 0 };
      let outdoorLoad = 0;
      const trayLots = new Map();
      let md = '';
      for (const meta of benchCandidates(date)) {
        const it = meta.it;
        if (date < it.from || date >= it.to) continue;
        if (it.floor) { row.floorCrates += it.n; continue; }   // under cover, but standing on the floor: no bench room
        const baseU = propFromMeta(meta, date);
        const u = meta.potDynamic && baseU && baseU.kind === 'pot' ? propOf(it.r, date) : baseU;
        if (!u) continue;
        // from the day hardening off starts (planned, or recorded) a seedling can stand outside
        const hardening = Boolean(meta.hs && date >= meta.hs);
        // a crop grown on without heat stands on the unheated benches by rule, hardening or not
        let byRule = false;
        if (!hardening && meta.coolEntry && date >= meta.coolAfter) {
          if (!md) md = d2s(date).slice(5);
          byRule = mdInRange(md, meta.coolEntry.from, meta.coolEntry.to);
        }
        const entry = { p: it.p, r: it.r, kind: u.kind, n: u.n, eq: u.eq, harden: hardening, cool: byRule, outdoor: !!meta.outdoor, ...(withLocations ? {release:it.to} : {}) };
        if (u.kind === 'tray' || u.kind === 'rockwool') {
          const key = meta.lotKey;
          let lot = trayLots.get(key);
          if (!lot) {
            lot = { kind: u.kind, n: 0, entries: [], hasSlots: meta.slotStart >= 0, slots: null, groupTrays: meta.groupTrays };
            trayLots.set(key, lot);
          }
          lot.n += entry.n;
          addLotSlot(lot, meta);
          lot.entries.push(entry);
        }
        row[u.kind] += u.eq; row.total += u.eq; row.items.push(entry);
        if (meta.outdoor) { outdoors[u.kind] += u.eq; outdoorLoad += u.eq; }
        else if (hardening) { hard[u.kind] += u.eq; row.harden += u.eq; } else if (byRule) { cool[u.kind] += u.eq; row.cool += u.eq; }
      }
      // Shared plug trays and rockwool sheets hold whole physical trays on the bench for as long as any surviving start remains, matching traysOn().
      for (const lot of trayLots.values()) {
        const whole = lotTrays(lot);
        if (!(lot.n > 0) || Math.abs(whole - lot.n) <= 1e-9) continue;
        const scale = whole / lot.n;
        const kind = lot.kind;
        for (const entry of lot.entries) {
          const addEq = entry.eq * (scale - 1);
          entry.n *= scale;
          entry.eq += addEq;
          row[kind] += addEq;
          row.total += addEq;
          if (entry.outdoor) {
            outdoors[kind] += addEq;
            outdoorLoad += addEq;
          } else if (entry.harden) {
            hard[kind] += addEq;
            row.harden += addEq;
          } else if (entry.cool) {
            cool[kind] += addEq;
            row.cool += addEq;
          }
        }
      }
      // Where it all stands. What is grown on without heat is on the unheated benches. What hardens off goes onto the
      // unheated benches too, as far as they have room left, then outside, and what fits on neither stays under heat.
      // Starts raised outdoors occupy space first. A shortfall is shown on the outdoor bench.
      const room = benchRoom(date), available = Math.max(0, room.outside - outdoorLoad);
      const un = Math.min(row.harden, Math.max(0, room.unheated - row.cool)), out = Math.min(row.harden - un, available), part = n => row.harden > 0 ? n / row.harden : 0;
      const pool = (cap, used, of) => { const p = { cap, used, over: Math.max(0, used - cap) }; for (const k of Object.keys(hard)) p[k] = of(k); return p; };
      row.hardenIn = row.harden - un - out;   // hardening off, and still under heat for want of room
      row.pools = {
        heated: pool(room.heated, row.total - outdoorLoad - row.cool - un - out, k => row[k] - outdoors[k] - cool[k] - hard[k] * part(un + out)),
        unheated: pool(room.unheated, row.cool + un, k => cool[k] + hard[k] * part(un)),
        outside: pool(room.outside, outdoorLoad + out, k => outdoors[k] + hard[k] * part(out)) };
      if (withLocations) {
        for (const item of row.items) {
          const unheated = item.cool ? item.eq : item.harden ? item.eq * part(un) : 0;
          const outside = item.outdoor ? item.eq : item.harden ? item.eq * part(out) : 0;
          item.space = {unheated, outside, heated:Math.max(0, item.eq - unheated - outside)};
        }
      }
      row.over = row.pools.heated.over;
      return row;
    }
    /**
     * The trays themselves, on one day: plug trays by kind, the open 10 × 20 trays that carry rockwool sheets, and live trays.
     * A lot counts whole trays for as long as any of it is still in the nursery; once seedlings are potted up they are in pots.
     */
    function traysOn(date) {
      const plug = new Map(), lots = new Map();
      let carriers = 0, live = 0;
      for (const meta of benchCandidates(date)) {
        const it = meta.it;
        if (date < it.from || date >= it.to) continue;
        if (it.kind === 'live') { live += it.n; continue; }
        if (it.kind !== 'prop') continue;
        const u = propFromMeta(meta, date);
        if (!u || u.kind === 'pot') continue;
        const key = meta.lotKey;
        let lot = lots.get(key);
        if (!lot) {
          lot = { n: 0, wool: u.kind === 'rockwool', name: meta.trayName, id: meta.trayId, hasSlots: meta.slotStart >= 0, slots: null, groupTrays: meta.groupTrays };
          lots.set(key, lot);
        }
        lot.n += u.n;
        addLotSlot(lot, meta);
      }
      for (const lot of lots.values()) {
        const n = lotTrays(lot);
        if (lot.wool) carriers += n; else { const row = plug.get(lot.id) || { id: lot.id, name: lot.name, n: 0 }; row.n += n; plug.set(lot.id, row); }
      }
      return { date: new Date(date), plug: [...plug.values()].sort((a, b) => b.n - a.n), carriers, live, flats: carriers + live };
    }

    // ── what a planting is expected to yield ──
    const cropUnits = () => (S.cropUnits && typeof S.cropUnits === 'object' ? S.cropUnits : {});
    /** The unit a crop is counted and sold in: trays for microgreens, else the farm's own unit for it, else the crop's. */
    const recordUnit = c => String((cropUnits()[c.id] && cropUnits()[c.id].base) || c.baseUnit || 'each');
    const unitOf = (c, v) => !c ? 'each' : c.micro ? 'tray' : String((v && v.cropId === c.id && sellVRule(v.id).unit) || sellRule(c.id).unit || recordUnit(c));
    /** What one unit sells for: the planting's own price, the variety's line, the crop's line, the crop's record. */
    function priceOf(p, c, v) {
      if (p && p.price != null && p.price !== '') return nonNegative(p.price);
      const mine = v && v.cropId === c.id ? sellVRule(v.id).price : null, crops = sellRule(c.id).price;
      return mine != null ? mine : crops != null ? crops : nonNegative(c.price);
    }
    /**
     * Marketable yield of one planting over its whole harvest: how many of what it is counted by (plants, bed-feet, trays,
     * containers) × yield each × the marketable share × the part of the expected harvest period that is really there.
     * Live trays are sown to order, so a tray sown is a tray to sell: no share is taken off. An extra tray, sown in case another fails, is
     * nobody's order: like a cover crop it takes room and seed and gives nothing to sell.
     */
    function yieldOf(p, r) {
      r = r || calc(p);
      if (!r || isCoverCrop(r.c) || isSpare(p)) return null;
      const c = r.c, own = p.yield != null && p.yield !== '', liveTray = r.rack && !!c.micro, rule = sellRule(p.cropId);
      const saved = variety(p.varietyId), v = saved && saved.cropId === p.cropId ? saved : null, env = liveTray ? '' : envOf(r.b);
      const fromV = !own && v && env ? listedYield('varieties', v.id, env) : null, fromC = !own && fromV == null && env ? listedYield('crops', p.cropId, env) : null, mine = fromV != null ? fromV : fromC;
      const basis = r.rack ? 'tray' : r.ct ? (p.yieldBasis === 'container' ? 'container' : 'plant') : c.yBasis === 'ft' && !r.tw ? 'ft' : 'plant';
      const went = setOut(p), stood = basis === 'plant' || went === 0 ? went : null, count = stood != null ? stood : basis !== 'plant' ? r.len : r.plants;   // none set out gives nothing, by the foot too
      // A planting's own yield is a total, as it always was, and is worked out as it always was. A figure that follows the list is in
      // the crop's pattern: a total, or what is picked each week (then a longer harvest gives more, and a shorter one less).
      const pattern = liveTray ? 'spread' : rule.pattern || 'spread', weekly = pattern === 'weekly' && !own, nominal = nominalDays(c);
      // What is planted to be picked in July counts in July: nothing is taken off for a harvest day inside a crop's "summer gap".
      // A crop cleared in one day loses nothing to a frost that comes after the day it is ready.
      const mk = liveTray || sellsAll ? 1 : rule.share != null ? rule.share / 100 : clamp(finite(c.mk, 0.9), 0, 1), part = clamp(pickedDays(r, pattern) / Math.max(1, r.expectedHarvestDays), 0, 1);
      const set = liveTray || (c.yield != null && c.yield !== '' && Number.isFinite(+c.yield)) || own || mine != null;
      const figure = liveTray ? 1 : nonNegative(own ? p.yield : mine != null ? mine : c.yield);
      const perWeek = weekly ? (mine != null ? mine : figure * 7 / nominal) : null, each = weekly ? perWeek * r.harvestDays / 7 : figure;
      // the crop's own figure on the list, where it says its rows or its spacing (E2d); a variety's figure, a planting's own and the crop's record say neither
      const cell = fromC != null ? listedCell('crops', p.cropId, env) : null, scale = heldScale(cell, basis, r), soil = !r.tw && !r.ct && !r.rack, rowsFor = basis === 'ft' && cell && soil ? forRows(cell.rows) : null, inRowFor = basis === 'plant' && cell && soil ? forInRow(cell.inRow) : null;
      // a young stand gives its share of the list's yield; a yield of the planting's own is the grower's for that planting, and stands
      const age = own || liveTray ? null : standAge(p, r), young = age ? age.share / 100 : 1;
      return { basis, count, per: each, mk, part: weekly ? 1 : part, units: count * each * mk * (weekly ? 1 : part) * young * scale, scale, ...(rowsFor ? { rowsFor, rowFeet: r.rows * r.physicalLength, perRowFt: each / rowsFor } : {}), ...(inRowFor ? { inRowFor } : {}), ...(age ? { age } : {}), ...(stood != null ? { stood } : {}), unit: unitOf(c, v), set, own, price: priceOf(p, c, v),
        pattern: own && pattern === 'weekly' ? 'spread' : pattern, perWeek, nominal, by: own ? 'own' : fromV != null ? 'variety' : fromC != null ? 'crop' : 'default', keep: liveTray ? 0 : rule.keep || 0 };
    }
    /**
     * The days a thing is first picked before a planting's own first picking: its `before`, but never so many that it would be
     * picked before the planting is in its bed (it is first picked the day after at the earliest), and none for a planting that
     * is not picked at all. 0 where it has none.
     */
    const aheadOf = (t, r) => t && t.before && r && r.harvestDays > 0 ? Math.max(0, Math.min(t.before, dayDiff(r.first, r.field) - 1)) : 0;
    // ── a cane stand by its age (E2c part 2) ──
    // A stand gives less while it is young. Published figures for the share of a mature stand's yield it gives the year it is planted
    // and the year after, for the crops whose name says what they are (as isPerennial reads it). They count only for a stand whose
    // year is typed on its planting (`plantedIn`), and the grower's own figures on Crop data (`assumptions.sell[crop].young`) replace
    // them. An empty year is a mature stand, as before. From the third year a stand gives all of it.
    //   raspberry   0, 80   Johnny's Selected Seeds, raspberry growing instructions (8859): summer-bearing canes are not picked
    //                       the year they are planted. University of Idaho, Raspberries: 1991 production costs in Northern Idaho
    //                       (Levi et al., 1992), for a commercial planting: 5,200 lb an acre the second year against 6,500 in full
    //                       production. Fall-bearing raspberries crop the first fall (Johnny's): there the grower types a figure.
    //   blackberry  0, 80   NC State, Safley, Boldea and Fernandez (2006), costs of producing blackberries in the southeastern US,
    //                       for a commercial planting: 0 lb an acre the year planted, 10,000 the second, 12,500 from the third.
    const YOUNG = [
      { name: /raspberr/i, shares: [0, 80], said: ['Johnny’s Selected Seeds (Maine), its raspberry growing instructions: summer-bearing canes are not picked the year they are planted. Fall-bearing ones crop the first fall: type your own',
        'University of Idaho, a commercial planting in Northern Idaho (1992 costs): 5,200 lb an acre the second year, against 6,500 in full production'] },
      { name: /blackberr/i, shares: [0, 80], said: ['NC State, commercial plantings in the southeastern US (2006 costs): no picking the year they are planted',
        'NC State, the same budget: 10,000 lb an acre the second year, against 12,500 from the third'] }];
    /** A perennial crop's shares for a young stand: two cells, each { mine, fallback, value }; null for a crop that is not perennial. */
    function youngFor(cropId) {
      const c = crop(cropId);
      if (!c || !isPerennial(c) || c.micro || isCoverCrop(c)) return null;
      const seed = YOUNG.find(x => x.name.test(c.name || '')), mine = sellRule(cropId).young;
      return [0, 1].map(i => { const m = mine ? mine[i] : null, fallback = seed ? seed.shares[i] : null; return { mine: m, fallback, value: m != null ? m : fallback, source: seed ? seed.said[i] : null }; });
    }
    /**
     * How old a stand is: { year, season, share } for a planting of a perennial crop whose year is typed, where `season` is 1 in the
     * year it was planted, 2 the year after, 3 from then on, counted to the year it is picked in, and `share` the percent of a mature
     * stand's yield it gives then: 0 in a year before it is planted (season 0). null where no year is typed (a mature stand, as before).
     * `year`: the year to count to, where not the year of the planting's first picking (something else it sells, picked earlier).
     */
    function standAge(p, r, year) {
      r = r || calc(p);
      const y = p && p.plantedIn, at = year != null ? year : r && r.first instanceof Date ? r.first.getFullYear() : null;
      if (!r || !Number.isInteger(y) || y < 1900 || at == null || !isPerennial(r.c)) return null;
      // picked in a year before the stand is planted (its date moved, or something it sells picked early across the New Year): nothing
      // is counted from it that year, and its season is 0, so that the screens say so
      if (y > at) return { year: y, season: 0, share: 0, at };
      const season = Math.min(3, at - y + 1), cell = season < 3 ? (youngFor(p.cropId) || [])[season - 1] : null;
      return { year: y, season, share: cell && cell.value != null ? cell.value : 100, at };
    }
    /**
     * The earliest year a stand is picked in: that of its first picking, or of something else its crop sells picked before it. The
     * latest year planted the stand's box takes (a year after its earliest picking is no year for it).
     */
    function standYear(p, r) {
      r = r || calc(p);
      if (!r || !(r.first instanceof Date)) return null;
      // the things it is picked for, as soldOf gives them (#84): its bed's place thing where one counts, else the bed's by grownFor
      const env = envOf(r.b), list = thingsOf(p.cropId).filter(t => t.counts), there = list.find(t => t.from === 'place' && t.place === env), g = grownFor(p);
      const early = there ? [there] : g === 'first' ? [] : list.filter(t => t.from === 'bed' && (!g || g === t.id));
      const ahead = early.reduce((n, t) => Math.max(n, aheadOf(t, r)), 0);
      return (ahead ? addDays(r.first, -ahead) : r.first).getFullYear();
    }
    /**
     * The days a planting is picked, for the screens that say "picking" (the map, the bed's season): a list of windows [from, to], in
     * order, joined where they touch. Where what it is grown for has a day before or a stand's age in it (E2c part 2), the own days of
     * each sold part that gets something (not one picked before its stand is planted, nor one with a share or an amount of 0); a gap
     * between two parts stays a gap. Otherwise its harvest period, as before. Empty where it is not picked.
     */
    function pickWindows(p, r) {
      r = r || calc(p);
      if (!r || !(r.harvestDays > 0)) return [];
      const y = yieldOf(p, r), parts = y ? soldOf(p, r, y) || [y] : null;
      if (!parts || !parts.some(x => x && (x.asked || x.age))) return [[r.first, r.last]];
      const list = parts.filter(x => x && x.units > 0 && !(x.age && !(x.age.share > 0))).map(x => [x.first || r.first, x.last || r.last]).sort((a, b) => a[0] - b[0]), out = [];
      for (const [a, b] of list) { const last = out[out.length - 1]; if (last && +a <= +addDays(last[1], 1)) { if (b > last[1]) last[1] = b; } else out.push([a, b]); }
      return out;
    }
    /** The first day a planting is picked, for those screens: its first window's. */
    const pickedFrom = (p, r) => { const w = pickWindows(p, r); return w.length ? w[0][0] : (r || calc(p) || {}).first || null; };
    /** Is a planting being picked on a day, for those screens: inside one of its windows. */
    const pickingOn = (p, r, date) => pickWindows(p, r).some(([a, b]) => date >= a && date <= b);
    /** Is this a day the crop is picked? Any day of its harvest period. */
    const pickedOn = (r, date) => date >= r.first && date <= r.last;
    /** The harvest days a total is shared over: those there are, but for a crop cleared in one day before the frost cut its days short. */
    const pickedDays = (r, pattern) => pattern === 'once' && r.frostCut && r.harvestDays > 0 ? r.frostCut.plannedDays : r.harvestDays;

    // ── more than one thing sold from a crop ──
    // A crop's own line (its unit, price, yields and picking) is the first thing it sells. Each other thing is a record of its
    // own inside that line, with an id that never changes, and is one of three kinds (`from`):
    //   place     a different thing from one growing place: every planting of the crop there is sold as this, and not as the first
    //   bed       a part of each bed is grown for it (`share`, percent): its own yield and its own picking
    //   harvest   a part of the first thing's harvest (`share`) is packed as it: so many of the crop's own unit to one of this
    //             (`holds`), or what one of them weighs in this thing's unit (`weighs`), typed while the crop was sold by `of`
    // A `place` or `bed` thing has a yield of its own, for a plant or a bed-foot as the crop is counted, in its own unit; where
    // it is sold by weight and its yield is typed in something counted (`counted`), `weighs` turns the one into the other.
    // Nothing else turns a unit into another. A thing counts for nothing until every figure it needs is there: until then the
    // crop is worked out exactly as if the thing had never been added.
    // A `place` or `bed` thing may be first picked `before` days ahead of the crop's own days to harvest (E2c part 2: baby carrots,
    // pulled before the big ones are cleared). Its picking then starts that many days before the planting's first picking, and its
    // own days count from there; it is never picked before the planting is in its bed, nor after the planting's last picking. No
    // date of the planting moves: its bed, its first and last picking and its turnover stay as they are. Empty: picked with the crop.
    const THING_KINDS = ['place', 'bed', 'harvest'], WEIGHED = ['lb', 'oz', 'kg', 'g'], COUNTED = ['each', 'head'];
    const thingCache = new Map();
    /**
     * The other things a crop sells, in the order they were added. Each: its figures as typed (null where empty), `way`
     * ('yield', 'holds' or 'weighs': how its amount is got), `waits` (the figures still missing, by key), `counts` (it is
     * complete and in force) and `why` (what stops a complete thing from counting: its place is taken, or the shares pass 100).
     */
    function thingsOf(cropId) {
      if (thingCache.has(cropId)) return thingCache.get(cropId);
      const c = crop(cropId), line = S.assumptions && S.assumptions.sell && S.assumptions.sell[cropId], raw = line && line.things, out = [];
      if (c && !c.micro && !isCoverCrop(c) && raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const own = unitOf(c, null), positive0 = x => { const n = amount0(x); return n != null && n > 0 ? n : null; };
        for (const [id, x] of Object.entries(raw)) {
          if (!x || typeof x !== 'object' || !THING_KINDS.includes(x.from)) continue;
          const unit = word(x.unit) || own, share = amount0(x.share), from = x.from, counted = from !== 'harvest' && WEIGHED.includes(unit) && COUNTED.includes(x.counted) ? x.counted : null;
          const t = { id, n: Number.isFinite(+x.n) ? +x.n : 0, name: word(x.name) || 'Something else', from, place: from === 'place' && ENVS.includes(x.place) ? x.place : null, unit, price: amount0(x.price),
            pattern: PATTERNS.includes(x.pattern) ? x.pattern : 'spread', patternMine: PATTERNS.includes(x.pattern) ? x.pattern : null, days: wholeDays(x.days), share: share == null || share > 100 ? null : share,
            yield: amount0(x.yield), counted, weighs: positive0(x.weighs), holds: positive0(x.holds), of: word(x.of), source: own, before: from !== 'harvest' ? wholeDays(x.before) : null, waits: [], counts: false, why: null };
          t.way = from !== 'harvest' ? 'yield' : WEIGHED.includes(unit) && !WEIGHED.includes(own) ? 'weighs' : 'holds';
          if (t.price == null) t.waits.push('price');
          if (from !== 'place' && t.share == null) t.waits.push('share');
          if (from !== 'harvest') { if (t.yield == null) t.waits.push('yield'); if (counted && t.weighs == null) t.waits.push('weighs'); }
          else if (t[t.way] == null || t.of !== own) t.waits.push(t.way);
          out.push(t);
        }
        out.sort((a, b) => a.n - b.n || String(a.id).localeCompare(String(b.id)));
        // what cannot both hold: two things on one place, or shares of one kind that pass 100. The one added first stands.
        const taken = new Set(), sum = { bed: 0, harvest: 0 };
        for (const t of out) {
          if (t.waits.length) continue;
          if (t.from === 'place') { if (!t.place) t.why = 'place'; else if (taken.has(t.place)) t.why = 'taken'; else { taken.add(t.place); t.counts = true; } }
          else if (sum[t.from] + t.share > 100 + 1e-9) t.why = 'over';
          else { sum[t.from] += t.share; t.counts = true; }
        }
      }
      thingCache.set(cropId, out);
      return out;
    }
    /**
     * What a planting is grown for (`gives`), read against the things its crop sells from the bed that are in force: 'first' (the
     * crop's own line alone), a thing's id (that thing on the whole of it), or null (nothing said, or a word that names no thing in
     * force, taken away or not counted yet: every one of them by the crop's shares). soldOf, standYear and the days-before guard all
     * read it here, so that they cannot drift (#84).
     */
    function grownFor(p) {
      const g = p && p.gives;
      if (!g) return null;
      if (g === 'first') return 'first';
      return thingsOf(p.cropId).some(t => t.counts && t.from === 'bed' && t.id === g) ? g : null;
    }
    /**
     * What one planting gives of each thing its crop sells: null where only the crop's own line applies (no thing counts, or the
     * planting is a live tray, or grows a variety sold by a unit of its own; one that carries a yield of its own gives that
     * harvest, and is split only among what is packed from it), and then yieldOf is the whole of it, as it always was. Else a list, one part for each thing the planting feeds. A part reads as yieldOf's
     * result does (units, unit, price, pattern, keep, set) and says which thing it is (`thing`: null for the first, `name`) and,
     * for a thing picked on days of its own, the first and last of them (`first`, `last`). A thing moves no date: it is first
     * picked the day the planting is, and never after the planting's own last picking.
     */
    function soldOf(p, r, y) {
      r = r || calc(p);
      if (!r) return null;
      const all = thingsOf(p.cropId);
      if (!all.some(t => t.counts)) return null;
      y = y || yieldOf(p, r);
      if (!y || (r.rack && !!r.c.micro)) return null;
      const saved = variety(p.varietyId), v = saved && saved.cropId === p.cropId ? saved : null;
      if (v && sellVRule(v.id).unit) return null;
      // a planting's own yield stands, so nothing with a yield of its own is taken from its bed; how its harvest is sold is the crop's (#599)
      const env = envOf(r.b), list = all.filter(t => t.counts && (!y.own || t.from === 'harvest'));
      // a thing with a yield of its own, from `part` of what the planting is counted by; `ahead`: the days it is first picked before
      // the planting's first picking (aheadOf), counted in its days; a young stand gives its share of it too
      const own = (t, part) => {
        const ahead = aheadOf(t, r), start = ahead ? addDays(r.first, -ahead) : r.first;
        // a young stand gives its share of it by the year this part is first picked in: a December picking is that year's
        const age = y.age ? standAge(p, r, start.getFullYear()) : null, young = age ? age.share / 100 : 1;
        const there = pickedDays(r, t.pattern) + ahead, days = t.days ? Math.min(t.days, there) : there, nominal = t.days || Math.max(1, r.expectedHarvestDays + ahead), weekly = t.pattern === 'weekly';
        const each = weekly ? t.yield * days / 7 : t.yield, cut = weekly ? 1 : clamp(days / Math.max(1, nominal), 0, 1), k = t.counted ? t.weighs : 1;
        return { thing: t.id, name: t.name, from: t.from, basis: y.basis, count: y.count * part, ...(y.stood != null ? { stood: y.stood } : {}), per: each * k, mk: y.mk, part: cut, units: y.count * part * each * k * y.mk * cut * young, unit: t.unit, set: true, own: false,
          price: t.price, pattern: t.pattern, perWeek: weekly ? t.yield * k : null, nominal, by: 'thing', keep: y.keep, first: start, last: addDays(start, Math.max(0, Math.min(days, r.harvestDays + ahead) - 1)), slice: part, ...(ahead ? { ahead } : {}), ...(t.before && r.harvestDays > 0 ? { asked: t.before } : {}), ...(age ? { age } : {}) };
      };
      const there = list.find(t => t.from === 'place' && t.place === env);
      if (there) return [own(there, 1)];
      // Where two things come out of one bed, a planting may say which of them it is grown for (`gives`): 'first', the crop's
      // own line and none of the bed's other things; a thing's id, that thing on the whole of it; nothing, both by the crop's shares.
      // A word that names no thing in force is read as nothing said (grownFor).
      const shared = list.filter(t => t.from === 'bed'), g = grownFor(p), only = g && g !== 'first' ? shared.find(t => t.id === g) : null;
      if (only) return [own(only, 1)];
      const beds = g === 'first' ? [] : shared, packs = list.filter(t => t.from === 'harvest');
      if (!beds.length && !packs.length) return null;
      const bedLeft = 1 - beds.reduce((n, t) => n + t.share, 0) / 100, packLeft = 1 - packs.reduce((n, t) => n + t.share, 0) / 100, source = y.units * Math.max(0, bedLeft);
      const parts = [{ ...y, units: source * Math.max(0, packLeft), thing: null, name: null, slice: Math.max(0, bedLeft) * Math.max(0, packLeft) }];
      for (const t of beds) parts.push(own(t, t.share / 100));
      // packed from the first thing's harvest: picked when it is, kept as it keeps
      for (const t of packs) parts.push({ ...y, thing: t.id, name: t.name, from: t.from, units: source * t.share / 100 * (t.way === 'weighs' ? t.weighs : 1 / t.holds), unit: t.unit, price: t.price, by: 'thing', perWeek: null,
        packed: { of: y.unit, share: t.share, way: t.way, n: t.way === 'weighs' ? t.weighs : t.holds, left: Math.max(0, bedLeft) } });   // `per` stays the crop's own yield, in the crop's own unit: this says how it becomes the thing
      return parts;
    }
    /**
     * What one planting gives, read as one figure: yieldOf's own result where the planting gives the crop's own line alone.
     * Where it gives more than one thing, the things together: `units` the sum of what it gives of each, `unit` their units
     * side by side ("bunch + lb"), `price` what a unit of that sum is worth, so that units × price is the planting's worth,
     * and `parts` each thing by itself. For a reading that compares a planting with itself before and after a change.
     */
    function givenOf(p, r) {
      r = r || calc(p);
      const y = r ? yieldOf(p, r) : null, parts = y ? soldOf(p, r, y) : null;
      if (!parts) return y;
      const units = parts.reduce((n, x) => n + x.units, 0), worth = parts.reduce((n, x) => n + x.units * x.price, 0);
      return { ...y, units, unit: [...new Set(parts.map(x => x.unit))].join(' + '), price: units > 0 ? worth / units : 0, parts };
    }

    const usedEnvs = new Set((S.beds || []).filter(b => b.active !== false).map(envOf).filter(Boolean));
    /**
     * One row of the list's second table: what a crop, or one of its varieties, is sold as, how it is picked and what it yields.
     * Each figure says what is set (`mine`) and what is used when nothing is (`fallback`). A yield is in the crop's pattern:
     * a total, or what is picked each week; `total` and `weekly` give both, over the crop's nominal harvest days.
     */
    function harvestFor(cropId, varietyId) {
      const c = crop(cropId);
      if (!c) return null;
      const saved = varietyId ? variety(varietyId) : null, v = saved && saved.cropId === cropId ? saved : null, rule = sellRule(cropId), ruleV = sellVRule(v && v.id), micro = !!c.micro;
      const season = c.harvestMode === 'season', nominal = rule.days || nominalDays(c), pattern = micro ? 'once' : rule.pattern || 'spread', weekly = pattern === 'weekly';
      const has = c.yield != null && c.yield !== '' && Number.isFinite(+c.yield), total0 = micro ? 1 : has ? nonNegative(c.yield) : null, unit0 = micro ? 'tray' : recordUnit(c), price0 = nonNegative(c.price);
      const cells = {};
      for (const env of ENVS) {
        const fromC = listedYield('crops', cropId, env), mine = micro ? null : v ? listedYield('varieties', v.id, env) : fromC;
        const fallback = v && fromC != null ? fromC : total0 == null ? null : weekly ? total0 * 7 / nominal : total0, value = mine != null ? mine : fallback;
        const held = !micro && env !== 'tower' && (v ? mine == null && fromC != null : mine != null) ? listedCell('crops', cropId, env) : null;
        cells[env] = { used: usedEnvs.has(env), mine, fallback, value, by: mine != null ? 'mine' : v && fromC != null ? 'crop-mine' : 'default', rows: held && c.yBasis === 'ft' ? forRows(held.rows) : null, inRow: held && c.yBasis !== 'ft' ? forInRow(held.inRow) : null,
          total: value == null ? null : weekly ? value * nominal / 7 : value, weekly: value == null ? null : weekly ? value : value * 7 / nominal };
      }
      let trayPrice = null;
      if (micro) {
        const year = positive(settings.year, new Date().getFullYear());
        const rackAll = [];
        for (const p of S.plantings || []) {
          if (p.cropId !== cropId || isSpare(p)) continue;   // an extra tray has no price: its 0 is not one of the crop's
          const b = bedOf(p.bedId);
          if (!b || !isRack(b)) continue;
          rackAll.push(p);
        }
        const rackYear = rackAll.filter(p => {
          const r = calc(p);
          return r && validDate(r.first) && r.first.getFullYear() === year;
        });
        const rack = rackYear.length ? rackYear : rackAll;
        const priceSet = new Set();
        let own = 0;
        let fromPlan = 0;
        for (const p of rack) {
          if (p.liveTray) fromPlan++;
          if (p.price != null && p.price !== '' && Number.isFinite(+p.price)) {
            own++;
            priceSet.add(nonNegative(p.price));
          }
        }
        const planSet = new Set();
        const plans = (S.liveTrayPlans || []).filter(tp => tp.extra !== true);
        const yearPlans = plans.filter(tp => tp.year === year);
        const activePlans = yearPlans.length ? yearPlans : plans;
        for (const tp of activePlans) {
          for (const r of tp.rows || []) {
            if (r.cropId !== cropId) continue;
            if (r.price != null && r.price !== '' && Number.isFinite(+r.price)) planSet.add(nonNegative(r.price));
          }
        }
        const prices = [...priceSet].sort((a, b) => a - b);
        const planPrices = [...planSet].sort((a, b) => a - b);
        const shownPrices = prices.length ? prices : planPrices;
        const single = shownPrices.length === 1 ? shownPrices[0] : null;
        trayPrice = {
          prices: shownPrices,
          single,
          own,
          total: rack.length,
          fromPlan,
          allOwn: rack.length > 0 && own === rack.length,
          cropPrice: price0
        };
      }
      const microPrice = micro && trayPrice && trayPrice.single != null ? trayPrice.single : price0;
      const openPrice = micro && trayPrice && trayPrice.prices.length > 0 ? !trayPrice.prices.some(pr => pr > 0) : !(price0 > 0);
      const pick = (mine, fallback) => ({ mine, fallback, value: mine != null ? mine : fallback });
      // what is kept for personal use: `sold` is the share in force; `part` says the crop is shown as partly kept (marked so, or under 100 today)
      const share0 = micro ? 100 : rule.share != null ? rule.share : Math.round(clamp(finite(c.mk, 0.9), 0, 1) * 100), sold = micro || sellsAll ? 100 : share0;
      return { micro, trayPrice, basis: micro ? 'tray' : c.yBasis === 'ft' ? 'ft' : 'plant', season, nominal, weekly, cells,
        house: { farm: !sellsAll, marked: !micro && !!rule.house, sold, part: !micro && !sellsAll && (!!rule.house || share0 < 100) }, looked: rule.looked,
        unit: pick(micro ? null : v ? ruleV.unit : rule.unit, v ? rule.unit || unit0 : unit0), price: pick(v ? ruleV.price : rule.price, v ? (rule.price != null ? rule.price : microPrice) : microPrice),
        pattern: pick(micro ? null : rule.pattern, micro ? 'once' : 'spread'), days: pick(micro ? null : rule.days, micro || season ? null : Math.max(1, Math.round(nonNegative(c.hw)))),
        share: pick(micro ? null : rule.share, micro ? 100 : Math.round(clamp(finite(c.mk, 0.9), 0, 1) * 100)), keep: pick(micro ? null : rule.keep, 0), turnover: pick(micro ? null : rule.turnover, micro ? 0 : turnoverDays()),
        // the last picking set for each place, as a month and day (the line's `until`); a place not named keeps the season's end there
        until: micro ? {} : { ...(rule.until || {}) },
        // a perennial crop's shares for a young stand (E2c part 2): null for any other crop
        young: youngFor(cropId),
        // figures nobody has looked at: the new-crop starting values, or nothing at all
        open: { yield: !micro && (total0 == null || (total0 === 1 && unit0 === 'each')), price: openPrice } };
    }

    /**
     * The bed a crop's box speaks of in a place (E2d): the commonest among the crop's plantings on soil beds there, by the bed's
     * length and the rows the planting stands on, with the commonest spacing in the row; with nothing planted there, the commonest
     * soil bed of the place, with the rows and the spacing the crop's record gives on it. null where the place has no soil bed.
     * { ft, rows, inRow, n: the plantings counted (0 where it is read off the beds), mixed: the crop stands on more than one row count there,
     *   spacings: how many spacings in the row it stands at there }
     */
    const statedCache = new Map();
    function statedFor(cropId, env) {
      const key = cropId + '|' + env;
      if (statedCache.has(key)) return statedCache.get(key);
      const c = crop(cropId), tally = () => new Map(), beds = tally(), spacings = tally(), rowsSeen = new Set(), bump = (m, k, v) => { const x = m.get(k) || { n: 0, v }; x.n++; m.set(k, x); };
      const top = m => [...m.values()].sort((a, b) => b.n - a.n)[0];
      let out = null, n = 0;
      if (c && !c.micro && env !== 'tower') {
        for (const p of S.plantings || []) {
          if (p.cropId !== cropId) continue;
          const r = calc(p);
          if (!r || r.tw || r.ct || r.rack || envOf(r.b) !== env) continue;
          n++; rowsSeen.add(r.totalRows); bump(beds, r.cap + '|' + r.totalRows, { ft: r.cap, rows: r.totalRows }); bump(spacings, String(r.inRow), r.inRow);
        }
        if (!n) for (const b of S.beds || []) {
          if (b.active === false || !isSoilBed(b) || envOf(b) !== env || !(capOf(b) > 0)) continue;
          const chosen = rowsPerBedValue(c.rowsPerBed), rows = Number.isFinite(chosen) ? chosen : Math.max(1, Math.floor(b.w * 12 / positive(c.rowSp, 12)));
          bump(beds, capOf(b) + '|' + rows, { ft: capOf(b), rows });
        }
        const bed = top(beds);
        if (bed) out = { ft: bed.v.ft, rows: bed.v.rows, inRow: n ? top(spacings).v : positive(c.inRow, 12), n, mixed: rowsSeen.size > 1, spacings: spacings.size };
      }
      statedCache.set(key, out);
      return out;
    }
    /**
     * What a yield is counted by, in the page's words (E2d: every screen says it from here). `rows`: the figure says its rows.
     * `short`: where the words stand inside a longer phrase ("a bed-foot of its 30 %"), a figure with no rows is "a bed-foot".
     */
    const perSaid = (basis, rows, short) => basis === 'tray' ? 'a tray' : basis === 'container' ? 'a container' : basis === 'ft' ? (rows ? 'a row-foot' : short ? 'a bed-foot' : 'a bed-foot, rows not said') : 'a plant';

    const benchList = () => benches().map(sp => ({ id: sp.id, name: sp.name || 'Bench', area: (((S.nursery || {}).benchAreas || []).find(a => a.id === (sp.benchLayout || {}).areaId) || {}).name || '', areaId: (sp.benchLayout || {}).areaId || '',
      w: nonNegative(sp.w), l: nonNegative(sp.l), kind: benchKind(sp), heated: sp.kind !== 'outside', active: sp.active !== false, cap: benchCap(sp), holds: benchHolds(sp), estimate: benchEstimate(sp) }));

    function nextPlanting(bedId, date) {
      return plantingsIn(bedId).map(calc).filter(r => r && !neverInGround(r.planting, r) && r.field > date).sort((a, b) => a.field - b.field)[0] || null;
    }
    // two footprints on the same ground (a split bed's other part is not "what follows"); with no footprint (a tower) the whole space
    const shareGround = (f, g) => !f || !g || rectsCross(f, g);
    /**
     * The plan's own last day for a planting that is not a stand: its last picking as if nothing had been said of its end. A clear,
     * a failure and the failed mark each pull calc's `last` in and put the frost aside, so where one is recorded the planting is
     * reckoned again without them, on a copy that is kept nowhere. The first fall frost still ends it, and a recorded plant-out day
     * still moves it, as it moves the rest of the plan.
     */
    function plannedLast(p, r) {
      const failed = !!(p.workflow && p.workflow.outcome === 'failed');
      if (!clearDateOf(p) && !failedOn(p) && !failed) return r.last;
      return calcRaw({ ...p, done: { ...p.done, flip: null }, failed: null, workflow: null }).last;
    }
    /**
     * A planting's day out (#442): the day its crop comes out of the bed, and what the bed holds after, whether or not another
     * crop follows. Read only: every figure is one the engine already works out.
     *   planned        the last day the crop stands in the bed by the plan (the last picking, or the first fall frost; the end set
     *                  for a stand; Infinity for a stand that stays), whatever clear or failure was recorded (plannedLast)
     *   actual         the day the bed was cleared (a recorded "flip", on any season's record of a stand) or the day the crop was
     *                  marked failed, the earlier where both are recorded; null while neither is
     *   out            the day it comes out as things stand: actual where it falls inside the days the engine holds the bed, else
     *                  the engine's own day (the bed's first held day when a clear is dated before plant-out; planned or r.last
     *                  when a failure or clear is dated after the bed is already free). An older failure record is no actual day:
     *                  out is then its failure day where that falls before the plan's last day, and the stand's planned end for a stand
     *   cleanUpThrough the last day the bed is held, turnover days included (occupancyThrough)
     *   follows        the next planting in the same ground, whether or not the turnover days are done: the first to go in on or after
     *                  the day out, or sooner than that where it went in after this one and still holds the ground on the day after
     *                  cleanUpThrough (a bed booked twice, or a clear recorded late); null when there is none
     *   crowded        true when another planting is in this ground before the turnover days are done: the one that follows, or, with
     *                  follows null, one that was there first and holds it still. A crop that frees its bed on the very day it comes
     *                  out (it failed, or a tower is replanted the day it is cut) crowds nothing that goes in that day; a bed
     *                  cleared and replanted on one day does read as crowded, since a cleared bed is held through that day
     *                  and its turnover days
     *   freeFrom       the first free day, the day after cleanUpThrough; null when there is none: a stand that stays, a crowded
     *                  bed, or a planting that follows on that very day
     *   freeUntil      the last free day, the day before what follows goes in. With freeFrom set, null means free for the rest of the
     *                  plan; with freeFrom null it is null too, so a crowded bed never reads as a window that ends before it starts.
     *                  No other planting holds the ground between the two. A bed's rest periods (restPeriods) are not counted here
     *   kind           'pull' (a crop taken out after picking), 'clears-at-harvest' (cleared in one day: the harvest is the
     *                  removal), 'stand' (a perennial or established stand), 'tower-cycle', 'bench', 'containers', or
     *                  'never-in-ground' (it failed before it reached its bed: no day out, every date null)
     * A bench and a container group are shared by count, so a later planting there takes room and not this one's place: follows and
     * freeUntil are always null for them, which says nothing of what else goes in, and freeFrom is the day this planting's own trays
     * or containers are given back.
     */
    function removalOf(p, r = calc(p)) {
      if (!p || !r) return null;
      if (neverInGround(p, r)) return { planned: null, actual: null, out: null, cleanUpThrough: null, freeFrom: null, follows: null, freeUntil: null, crowded: false, kind: 'never-in-ground' };
      const stand = isStandingCrop(p, r);
      const kind = r.tw ? 'tower-cycle' : r.rack ? 'bench' : r.ct ? 'containers' : stand ? 'stand' : sellRule(p.cropId).pattern === 'once' ? 'clears-at-harvest' : 'pull';
      const mates = stand ? standMates(p) : [p];
      const standEnds = mates.map(q => s2d(q.standEnd)).filter(validDate);
      const planned = !stand ? plannedLast(p, r) : standEnds.length ? minDate(standEnds) : Infinity;
      const recorded = [...mates.map(clearDateOf), failedOn(p)].filter(validDate);
      const actual = recorded.length ? minDate(recorded) : null;
      const cleanUpThrough = occupancyThrough(p, r);
      const clean = cleanUpThrough === Infinity ? null : addDays(cleanUpThrough, 1);
      const start = occupancyFrom(p, r);
      const lost = failedOn(p);
      const failedInBed = !!actual && !!lost && !!clean && +actual === +lost && +actual === +clean
        && (cleanUpThrough < heldThrough(p, r) || (!stand && validDate(r.modeledLast) && lost <= r.modeledLast));
      const actualInBed = !!actual && actual >= start && (actual <= cleanUpThrough || failedInBed);
      const out = actualInBed ? actual : actual && actual < start ? start : (stand ? planned : r.last);
      const near = clean && !r.rack && !r.ct ? othersOnGround(p, r, new Set(mates.map(q => q.id))) : [];
      const next = near.find(x => x.from >= out || (x.from > start && x.through >= clean)) || null;
      const crowded = near.some(x => x.from < clean && (x === next || x.through >= clean));
      const room = !!clean && !crowded && !(next && next.from <= clean);
      return { planned, actual, out, cleanUpThrough, freeFrom: room ? clean : null, follows: next ? next.q : null, freeUntil: room && next ? addDays(next.from, -1) : null, crowded, kind };
    }
    /** The other plantings that hold a planting's ground at any time, the first to go in first: { q, from, through }. `mates`: the ids of its own stand. */
    function othersOnGround(p, r, mates) {
      const ground = footprint(p, r), out = [];
      for (const q of plantingsIn(p.bedId)) {
        if (mates.has(q.id)) continue;
        const x = calc(q);
        if (!x || neverInGround(q, x) || !shareGround(ground, footprint(q, x)) || standApart(r.b, p, q)) continue;
        out.push({ q, from: occupancyFrom(q, x), through: occupancyThrough(q, x) });
      }
      return out.sort((a, b) => a.from - b.from);
    }

    return {
      plan: S, settings, lib,
      crops, crop, variety, cropColor, colorGroup, isCoverCrop, isPerennial,
      varietiesOf: cropId => (S.varieties || []).filter(v => v.cropId === cropId && v.active !== false && !v.deleted).sort((a, b) => String(a.name).localeCompare(String(b.name))),
      bedOf, gardenOf, isTower, isRack, isCt, isSoilBed, isPool, spaceKind, capOf, capUnit, ctOf, ctDims, sites,
      heatedTraySpaces, benchRoom, coolRules, benchList, benchItems, benchDay, traysOn, liveSow, hardenDays: nsHarden, hardenOverride, raisedOutside, cratesOnBenches, carrierSize, potsPerCarrier, propOf, potUpDate, pottedFrom, hardenStart, potUpPlanned, hardenPlanned, outPlanned: plannedOutDate,
      yieldOf, setOut, statedFor, perSaid, unitOf, priceOf, pickedOn, sellRule, sellVRule, harvestFor, thingsOf, soldOf, grownFor, givenOf, WEIGHED, COUNTED, PATTERNS, nominalDays, fieldPlantingWindow, gWindow, fieldSeasonFor, blackoutOverlapDays, isStandingCrop,
      aheadOf, standAge, standYear, youngFor, pickedFrom, pickingOn, pickWindows,
      sowingBatches, sowingOn, partsSown, trayDay, skippedStart, harvestedOn, begun, offGround, shareTrays, sowingAsOf, engineForSowingOn, traySlotFor, keepTraySlots, base: baseOf,
      plantingsIn, planting: id => plantingById.get(id),
      effective, ENVS, envOf, timingFor, pinned, startRule, startFixed, startHint, STARTS, START_LESS, calc, evaluate, warnings, dateWarnings, cropsAt, bedStatus, nextPlanting, roomFor, overlap, fit,
      footprint, overflow, unbounded, holders, conflicts, portsOf, standApart, sharedCrates, lengthTogether, cratesInUse,
      occupancyFrom, occupancyThrough, neverInGround, standsThrough, shownThrough, removalOf, failedOn, startedFrom, boughtInOf, turnoverFor, frostDates, firstFieldDate, firstSoundDate, fieldFrostOnly, lastFieldDate, standKey, seasonEndOf, openGround
    };
  }

  /** A bench tray sown as an extra, in case another fails: by its mark, or by the season's record it belongs to (js/trays.js). */
  const isSpare = p => p.spare === true || !!(p.liveTray && String(p.liveTray.planId).startsWith('tray-extra-'));
  return { create, isSpare, partsSown, setToday, today, s2d, d2s, addDays, dayDiff, validDate, monthDayDate, basisFromText, shade, hexToHsl, hslToHex, rowsPerBedValue, DONE_KINDS };
});
