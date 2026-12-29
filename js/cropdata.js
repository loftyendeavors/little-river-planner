/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — Crop data: what the page shows of a crop, worked out and never drawn.
 *
 * The page (js/cropview.js) holds no figure of its own, and neither does this file. Everything here is read from the engine:
 * the days of a crop in each place it grows, what it yields there and what a bed foot of it comes to, what wants a look, and the
 * steps that set a figure kept on the crop's own record, a variety's, or the farm's.
 *
 * Days counted from. A crop's days to harvest may be kept from transplanting, from seeding in trays or from direct seeding
 * (engine startRule). The page shows the days in the bed, which is what `timingFor` calls `bed`. `daysToKeep` gives the figure to
 * save for a number of days in the bed, under the basis already kept: it is asked of the engine itself, so that what is typed is
 * what every planting gets. Nothing here changes a basis.
 *
 * No DOM and no storage. It runs in the browser and in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./forecast.js'), require('./nursery.js'));
  else root.LRFCropData = factory(root.LRFEngine, root.LRFForecast, root.LRFNursery);
})(typeof self !== 'undefined' ? self : this, function (E, F, N) {
  'use strict';
  const PLACE = { field: 'Field', tunnel: 'Unheated tunnel', heated: 'Heated greenhouse', tower: 'Towers', tray: 'Live trays' };
  const SHORT = { field: 'Field', tunnel: 'Tunnel', heated: 'Heated', tower: 'Towers', tray: 'Trays' };
  const IN = { field: 'in the field', tunnel: 'in the unheated tunnel', heated: 'in the heated greenhouse', tower: 'in the towers', tray: 'in live trays' };
  const FROM = { transplant: 'transplanting', seed: 'seeding in trays', direct: 'direct seeding' };
  const HOW = { tp: 'Transplants', pot: 'Transplants, in pots', ds: 'Direct seeding', plant: 'Bought-in plants', bulb: 'Bulbs', clove: 'Cloves', piece: 'Seed pieces', live: 'Live trays' };
  const COUNTED = ['each', 'head'];
  const ALL = { all: true, towers: true, crates: true, planting: () => true, bed: () => true };

  const given = v => v != null && v !== '' && Number.isFinite(+v);
  const plural = (n, one, many) => `${Number(n).toLocaleString('en-US')} ${n === 1 ? one : many || one + 's'}`;

  // ───────────────────────── what a crop is ─────────────────────────
  const ownRec = (plan, id) => (plan.crops || []).find(c => c && c.id === id) || null;
  const libCrop = (eng, id) => ((eng.lib && eng.lib.crops) || []).find(c => c.id === id) || null;
  const materialOf = c => c.plantingMaterial || (c.material === 'bulb' ? 'bulb' : 'seed');
  /** How a crop is started, as "Started as" says it. */
  function howOf(c) {
    if (c.micro) return 'live';
    const material = materialOf(c);
    if (material !== 'seed') return material;
    if (c.method !== 'TP') return 'ds';
    return c.prop === 'pot' ? 'pot' : 'tp';
  }
  /** Is it raised in the nursery, so that it has nursery days? */
  const raised = c => ['tp', 'pot'].includes(howOf(c));
  const isCover = (eng, c) => eng.isCoverCrop(c);
  /** A variety's name as the page says it: the supplier's page title cut to the variety. Shown only, never written. */
  function varietyName(v, c) {
    const first = String((c && c.name) || '').split(' ')[0].replace(/s$/, '').toLowerCase();
    const parts = String(v.name || '').split(' | ')[0].replace(/[®™]/g, '').split(/\s+[–-]\s*/);
    const own = parts[0].toLowerCase().startsWith(first) && parts[0].split(' ').length === 1 && parts[1] ? parts[1] : parts[0];
    const cut = own.replace(/ Seeds?$/, '').replace(/ (Cucumber|Pepper|Blackberry|Pak Choi|Shallot)$/, '').trim();
    return cut || String(v.name || 'Variety');
  }
  /** A crop's name in two parts: "Tomatoes (Indeterminate)" is Tomatoes, Indeterminate; "Micro - Arugula" is Arugula, Microgreens. */
  function nameOf(c) {
    const name = String(c.name || 'Crop');
    const micro = name.match(/^Micro\s*[·–-]\s*(.*)$/i);
    if (micro) return [micro[1], 'Microgreens'];
    const two = name.match(/^(.*?) \((.*)\)$/);
    return two ? [two[1], two[2].replace(/^./, x => x.toUpperCase())] : [name, c.micro ? 'Microgreens' : ''];
  }

  // ───────────────────────── steps on a record ─────────────────────────
  /** A figure of a crop: the grower's where the farm's own record says it, else the library's or the farm's. */
  function cropFig(eng, c, key, farm) {
    const own = ownRec(eng.plan, c.id), lib = libCrop(eng, c.id);
    const mine = own && given(own[key]) ? +own[key] : null;
    const fallback = farm != null ? +farm : lib && given(lib[key]) ? +lib[key] : null;
    return { mine, fallback, value: mine != null ? mine : fallback };
  }
  /** A change to the crop's own record, written over the library's where it has none: { key: value }; null clears a figure. */
  function cropOps(eng, c, change) {
    const before = ownRec(eng.plan, c.id), after = { ...(before || { id: c.id }) };
    for (const [key, value] of Object.entries(change)) {
      if (value === undefined) continue;
      if (value === null) delete after[key];
      else after[key] = value;
    }
    if (JSON.stringify(after) === JSON.stringify(before || { id: c.id })) return null;
    // a record of a library crop left holding nothing but its id is no record: it goes, with the note made when it was made
    if (Object.keys(after).length === 1 && before && libCrop(eng, c.id)) {
      const facts = (eng.plan.lrfNext || {}).facts || null;
      if (!(facts && facts.crops && facts.crops[c.id] && facts.crops[c.id].create)) return [{ kind: 'crop', before, after }];
      const crops = { ...facts.crops };
      delete crops[c.id];
      const rest = { ...facts, crops }, any = ['crops', 'varieties', 'gardens', 'beds'].some(k => Object.keys(rest[k] || {}).length);
      return [{ kind: 'crop', before, after: null }, { kind: 'own', key: 'facts', before: facts, after: any ? rest : null }];
    }
    return [{ kind: 'crop', before, after }];
  }
  /** The step that starts a crop another way. */
  function howOps(eng, c, to) {
    const seed = materialOf(c) !== 'seed' ? 'seed' : undefined;
    if (to === 'tp') return cropOps(eng, c, { method: 'TP', prop: c.prop === 'pot' ? null : undefined, plantingMaterial: seed });
    if (to === 'pot') return cropOps(eng, c, { method: 'TP', prop: 'pot', plantingMaterial: seed });
    if (to === 'ds') return cropOps(eng, c, { method: 'DS', plantingMaterial: seed });
    if (to === 'plant') return cropOps(eng, c, { plantingMaterial: 'plant' });
    return ['bulb', 'clove', 'piece'].includes(to) ? cropOps(eng, c, { plantingMaterial: to, method: 'DS' }) : null;
  }
  /** A variety's days from sowing to planting, where it has its own: each place's, and the one figure where they agree. */
  function varietyDays(v) {
    const cfg = v.environmentDefaults || {}, at = k => cfg[k] && given(cfg[k].gh) ? Math.round(+cfg[k].gh * 7) : null;
    const field = at('field'), greenhouse = at('greenhouse');
    return { field, greenhouse, one: field === greenhouse ? field : null, split: field !== greenhouse };
  }
  /** A variety's own figure: germ, spc, or days (from sowing to planting, kept as the variety's form keeps them). */
  function varietyOps(v, key, n) {
    const after = { ...v };
    if (key === 'days') {
      const cfg = v.environmentDefaults ? JSON.parse(JSON.stringify(v.environmentDefaults)) : null;
      if (n == null) {
        if (!cfg) return null;
        for (const k of ['field', 'greenhouse']) {
          if (!cfg[k] || !('gh' in cfg[k])) continue;
          delete cfg[k].gh;
          delete cfg[k].startDays;
          if (!Object.keys(cfg[k]).length) delete cfg[k];
        }
        if (Object.keys(cfg).some(k => k !== 'v')) after.environmentDefaults = cfg;
        else delete after.environmentDefaults;
      } else {
        const gh = n / 7, base = cfg || {};
        after.environmentDefaults = { ...base, v: base.v || 1, field: { ...(base.field || {}), gh, startDays: n }, greenhouse: { ...(base.greenhouse || {}), gh, startDays: n } };
      }
    } else if (n == null) delete after[key];
    else after[key] = n;
    return JSON.stringify(after) === JSON.stringify(v) ? null : [{ kind: 'variety', before: v, after }];
  }
  function settingsOps(plan, change) {
    const before = plan.settings, after = { ...before };
    for (const [key, value] of Object.entries(change)) {
      if (value == null) delete after[key];
      else after[key] = value;
    }
    return JSON.stringify(after) === JSON.stringify(before) ? null : [{ kind: 'settings', before, after }];
  }
  /** The farm's pots a carrier (Supplies' carrying tray); null only names the stock a crop's own carrier draws from. */
  function carrierOps(plan, pockets) {
    const before = (plan.lrfNext || {}).supplies || null;
    const after = pockets == null ? N.identifyCarriers(before) : N.setSupply(before, 'pockets', null, pockets);
    return JSON.stringify(after) === JSON.stringify(before) ? null : [{ kind: 'own', key: 'supplies', before, after }];
  }

  // ───────────────────────── days counted from ─────────────────────────
  /** The plan with one days-to-harvest figure of the list set, to ask the engine what it gives. Nothing is kept. */
  function withDays(eng, kind, id, env, days) {
    const list = eng.plan.assumptions || { v: 1, crops: {}, varieties: {} }, of = list[kind] || {}, row = of[id] || {};
    return E.create({ ...eng.plan, assumptions: { ...list, [kind]: { ...of, [id]: { ...row, [env]: { ...(row[env] || {}), dtm: days } } } } }, eng.lib);
  }
  /**
   * The figure to save so that a crop (or a variety) is `bed` days in the bed in a place, under the basis it is kept in now.
   * The engine is asked, because a variety's figure can be read by its supplier's clock until one is typed, and by its own after.
   */
  function daysToKeep(eng, kind, id, env, bed) {
    const cropId = kind === 'crops' ? id : (eng.variety(id) || {}).cropId, vId = kind === 'crops' ? null : id;
    let keep = Math.max(1, Math.round(bed + (eng.timingFor(cropId, vId, env).off || 0)));
    for (let i = 0; i < 3; i++) {
      const got = withDays(eng, kind, id, env, keep).timingFor(cropId, vId, env).bed;
      if (got === bed) return keep;
      keep = Math.max(1, keep + bed - got);
    }
    return keep;
  }

  // ───────────────────────── the plantings ─────────────────────────
  const studies = new WeakMap();
  const FRESH = () => ({ n: 0, worth: 0, places: new Map(), varieties: new Map(), units: new Map(), from: null, to: null, own: 0 });
  const SPOT = () => ({ n: 0, worth: 0, spans: [], firsts: [], lasts: [], per: new Map() });
  /** The part of its crates a flower fills, by its plants: all of them where it has them to itself. */
  function ofItsCrates(eng, r) {
    const mix = eng.sharedCrates(r.planting);
    if (!mix || !(r.plants > 0)) return 1;
    const all = mix.ids.map(id => eng.calc(eng.planting(id))).filter(x => x && x.field <= r.last && r.field <= x.last).reduce((n, x) => n + x.plants, 0);
    return Math.min(1, r.plants / Math.max(1, all));
  }
  /** What a planting covers, to say what one foot, site or container of it comes to. */
  function measure(eng, r) {
    if (r.tw) return ['a site', r.usedSites || r.plants || 0];
    if (r.ct) return ['a container', (r.len || 0) * ofItsCrates(eng, r)];
    if (r.rack) return ['a tray', r.len || 0];
    return ['a bed foot', (r.physicalLength || r.len || 0) * (r.totalRows > 0 && r.rows > 0 ? Math.min(1, r.rows / r.totalRows) : 1)];
  }
  /**
   * Every crop's plantings by place, and what the Forecast makes of them. Worked out once for an engine. `seen`: the engine of the
   * plan as the screens draw it (js/features.js), for the money; `shows` leaves out what a part switched off hides.
   */
  function study(eng, shows = ALL, seen = eng) {
    if (studies.has(eng)) return studies.get(eng);
    const crops = new Map(), row = id => { if (!crops.has(id)) crops.set(id, FRESH()); return crops.get(id); };
    const spot = (x, env) => { if (!x.places.has(env)) x.places.set(env, SPOT()); return x.places.get(env); };
    const envOf = p => { const b = eng.bedOf(p.bedId); return !b ? null : eng.isRack(b) ? 'tray' : eng.envOf(b) || 'tray'; };
    for (const p of eng.plan.plantings || []) {
      const env = envOf(p);
      if (!env || !shows.planting(p)) continue;
      const x = row(p.cropId), at = spot(x, env), r = eng.calc(p);
      x.n++;
      at.n++;
      if (p.varietyId) {
        const v = x.varieties.get(p.varietyId) || { n: 0, envs: new Map() };
        v.n++;
        v.envs.set(env, (v.envs.get(env) || 0) + 1);
        x.varieties.set(p.varietyId, v);
      }
      if (!r) continue;
      const start = r.sow || r.field, picked = r.harvestDays > 0;
      if (!x.from || start < x.from) x.from = start;
      if (!x.to || r.last > x.to) x.to = r.last;
      if (eng.pinned(p)) x.own++;
      if (!r.established) at.spans.push(E.dayDiff(r.first, r.field));
      if (picked) { at.firsts.push(r.first); at.lasts.push(r.last); }
    }
    const model = F.kept ? F.kept(seen) : F.build(seen);
    let worth = 0;
    for (const line of model.rows) {
      const x = row(line.cropId);
      x.worth += line.worth;
      worth += line.worth;
      const unit = x.units.get(line.key) || { unit: line.unit, group: line.group, total: 0, worth: 0, thing: line.thing || '' };
      unit.total += line.total;
      unit.worth += line.worth;
      x.units.set(line.key, unit);
      for (const q of line.plantings) {
        const env = envOf(q.p), r = env ? eng.calc(q.p) : null;
        if (!r || q.personal || !shows.planting(q.p)) continue;
        const at = spot(x, env), got = q.inYear * q.price, [what, size] = measure(eng, r);
        at.worth += got;
        const per = at.per.get(what) || { worth: 0, sizes: new Map() };
        per.worth += got;
        per.sizes.set(q.p.id, size);
        at.per.set(what, per);
      }
    }
    for (const x of crops.values()) for (const at of x.places.values()) at.spans.sort((a, b) => a - b);
    const out = { crops, worth, year: model.year };
    studies.set(eng, out);
    return out;
  }
  const NONE = FRESH();
  const of = (eng, id, shows, seen) => study(eng, shows, seen).crops.get(id) || NONE;

  // ───────────────────────── a line to a place ─────────────────────────
  /** Plants to a foot of bed in a place: by the rows and the spacing the crop stands at there. */
  function perFoot(eng, c, env) {
    const st = env === 'tower' || env === 'tray' ? null : eng.statedFor(c.id, env);
    const inRow = st ? st.inRow : given(c.inRow) && +c.inRow > 0 ? +c.inRow : 12;
    const rows = st ? st.rows : given(c.rowsPerBed) && +c.rowsPerBed > 0 ? +c.rowsPerBed : Math.max(1, Math.floor(36 / (+c.rowSp > 0 ? +c.rowSp : 12)));
    return rows * 12 / inRow;
  }
  /** What a foot of bed (a site, a container) comes to: from the plantings there, or, with none, from the crop's own figures. */
  function earns(eng, c, hc, env, at) {
    if (hc.micro) return null;
    const best = at ? [...at.per.entries()].map(([what, p]) => ({ what, worth: p.worth, size: [...p.sizes.values()].reduce((a, b) => a + b, 0) })).filter(p => p.size > 0).sort((a, b) => b.size - a.size)[0] : null;
    if (best) return { value: best.worth / best.size, per: best.what, planned: true };
    const cell = hc.cells[env];
    if (!cell || cell.total == null) return null;
    const one = cell.total * hc.price.value * hc.house.sold / 100;
    return env === 'tower' ? { value: one, per: 'a site', planned: false } : { value: hc.basis === 'ft' ? one : one * perFoot(eng, c, env), per: 'a bed foot', planned: false };
  }
  /** Is a yield the share of what is planted that is fit to sell (a head cut once), and so said as a percent? */
  const sellable = (hc, env) => {
    const cell = hc.cells[env];
    return !hc.micro && hc.pattern.value === 'once' && hc.basis === 'plant' && COUNTED.includes(hc.unit.value) && (!cell || cell.value == null || cell.value <= 1);
  };
  /** When picking ends in a place, for a crop picked to the season's end: the day in force, whose it is, and what cuts the grower's own day short. */
  function endOf(eng, c, hc, env, year) {
    const se = eng.seasonEndOf(c.id, env, year), md = (hc.until || {})[env] || null, mine = md ? E.monthDayDate(year, md) : null;
    if (!se && !mine) return null;
    const bounds = [mine, se && se.close, mine && se && se.frost].filter(Boolean).sort((a, b) => a - b);
    const date = mine ? bounds[0] : se.date;
    const cut = mine && date < mine ? (se.frost && +se.frost === +date ? 'frost' : 'close') : null;
    return { date, mine: md, typed: mine, by: mine ? 'mine' : se.by, fallback: se ? se.date : null, fallbackBy: se ? se.by : null, cut, frost: se ? se.frost : null };
  }
  /** One place's line: its days as stages, its yield, and what a foot of it comes to. */
  function placeOf(eng, c, hc, env, at, year) {
    const t = env === 'tray' ? null : eng.timingFor(c.id, null, env);
    const spans = at ? at.spans : [], bed = t && t.source !== 'none' ? t.bed : Math.max(1, Math.round(+c.dtm || 1));
    const varies = spans.length > 0 && !spans.includes(bed), middle = varies ? spans[spans.length >> 1] : bed;
    const line = { env, n: at ? at.n : 0, timing: t, bed, varies, days: middle, lo: varies ? spans[0] : bed, hi: varies ? spans[spans.length - 1] : bed };
    line.nursery = t && raised(c) ? t.nursery : 0;
    line.turnover = hc.micro ? 0 : hc.turnover.value;
    const once = hc.pattern.value === 'once', season = !hc.micro && hc.days.mine == null && hc.season;
    line.season = season;
    line.once = once;
    if (!hc.micro) {
      line.end = season ? endOf(eng, c, hc, env, year) : null;
      const first = at && at.firsts.length ? new Date(Math.min(...at.firsts)) : null;
      line.window = season ? (line.end && first ? Math.max(1, E.dayDiff(line.end.date, first) + 1) : hc.nominal) : hc.days.value;
      line.cell = hc.cells[env];
      line.sellable = sellable(hc, env);
      line.earns = earns(eng, c, hc, env, at);
    }
    line.length = line.nursery + line.days + (line.window || 0) + line.turnover;
    return line;
  }
  /** The places a crop's figures can be set for on this farm. */
  const openTo = (eng, hc, shows = ALL) => (hc.micro ? [] : eng.ENVS.filter(env => (env !== 'tower' || shows.towers) && hc.cells[env].used));
  /**
   * The places a crop has a line for: where it is planted, and where the grower has set a figure; with neither, one to set it by.
   * `asked`: places the grower has asked a line for, to set a figure there before anything is planted.
   */
  function placesOf(eng, c, hc, x, shows = ALL, asked = []) {
    if (hc.micro) return ['tray'];
    const open = eng.ENVS.filter(env => env !== 'tower' || shows.towers);
    const own = env => hc.cells[env].mine != null || !!(hc.until || {})[env] || !!eng.timingFor(c.id, null, env).mine;
    const list = open.filter(env => x.places.has(env));
    if (list.length) return list.concat(open.filter(env => !list.includes(env) && hc.cells[env].used && (asked.includes(env) || (own(env) && !sameEverywhere(eng, c, hc, env, list)))));
    const used = open.filter(env => hc.cells[env].used);
    const set = used.filter(own), shown = set.length ? set.filter((env, i) => !i || !sameEverywhere(eng, c, hc, env, set.slice(0, i))) : [used[0] || open[0]];
    return shown.concat(used.filter(env => asked.includes(env) && !shown.includes(env)));   // a place asked for is added to what is shown
  }
  /** The places a variety's own figures stand for: where it is planted, where it has one, and a place asked for; with none, its crop's. */
  function varietyPlaces(eng, m, v, shows = ALL) {
    const at = m.used.get(v.id), hv = eng.harvestFor(m.id, v.id);
    const list = eng.ENVS.filter(env => (env !== 'tower' || shows.towers) && ((at && at.envs.has(env)) || eng.timingFor(m.id, v.id, env).mine || hv.cells[env].mine != null));
    return list.length ? list.concat(m.asked.filter(env => !list.includes(env))) : m.places.map(p => p.env).filter(env => env !== 'tray');
  }
  /** A figure typed for every place at once says nothing of a place the crop is not planted in: no line for it. */
  function sameEverywhere(eng, c, hc, env, list) {
    const same = (a, b) => (a == null && b == null) || a === b;
    return list.some(other => same(hc.cells[env].mine, hc.cells[other].mine) && same((hc.until || {})[env], (hc.until || {})[other]) && same(eng.timingFor(c.id, null, env).mine, eng.timingFor(c.id, null, other).mine));
  }
  /** Is a crop's price confirmed for a year: ticked for it, or one of the grower's own unless its unit changed since (`looked: 0`)? The Forecast's note asks the same. */
  const priceConfirmed = (hc, year) => (hc.looked > 0 && hc.looked === year) || (hc.price.mine != null && hc.looked !== 0);
  const ownWindow = o => !!o && (o.harvestMode === 'season' || o.harvestMode === 'window' || (given(o.hw) && +o.hw >= 0));
  /** Does a planting take its harvest window from its crop? Not when it, or its variety, carries one of its own, or a last day. */
  function follows(eng, p) {
    const v = eng.variety(p.varietyId), b = eng.bedOf(p.bedId);
    return !ownWindow(p) && !p.harvestEnd && !(v && v.cropId === p.cropId && ownWindow(v)) && !!b && !eng.isRack(b);
  }
  // ───────────────────────── one harvest, sold by more than one unit (#599) ─────────────────────────
  // A second unit is a product packed from the crop's harvest (engine.thingsOf, `from: 'harvest'`) that has no name but its unit's.
  // Bouquets and seconds are packed from it too, under a name of their own: all of them are lines of the one table.
  const soldName = unit => (unit === 'each' ? 'each' : `by the ${unit}`);
  const isUnit = t => t.from === 'harvest' && t.name === soldName(t.unit);
  /** What one of a product comes to in the crop's own unit: a lb, where a bunch weighs half of one, is 2 bunches. Null until it is said. */
  function inOwnUnit(t) {
    const figure = t.of === t.source ? t[t.way] : null;
    if (!(figure > 0)) return null;
    return t.way === 'weighs' ? 1 / figure : figure;
  }
  /**
   * The lines a crop's harvest is sold on, its own unit first: none while it is sold by that unit alone. `share` is a percent of the
   * harvest (the first line has what the others leave), `part` and `pool` the same in the crop's own unit, over the plantings that are
   * split, and `each` what the crop's own unit brings when it is sold this way.
   */
  function soldLines(eng, m) {
    const packs = m.cover || m.hc.micro ? [] : eng.thingsOf(m.id).filter(t => t.from === 'harvest');
    if (!packs.length) return [];
    const row = (thing, unit) => m.units.find(u => u.thing === thing && u.unit === unit) || { total: 0, worth: 0 };
    const unit = m.hc.unit.value, first = row('', unit), counted = packs.filter(t => t.counts), known = counted.find(t => t.share > 0);
    const pool = known ? row(known.id, known.unit).total * inOwnUnit(known) / known.share * 100 : first.total;
    const left = 100 - counted.reduce((n, t) => n + t.share, 0);
    const line = (more, share, at) => ({ ...more, share, pool, part: share == null ? null : pool * share / 100, total: at.total, worth: at.worth });
    return [line({ id: '', unit, price: m.hc.price.value, each: m.hc.price.value }, left, first),
      ...packs.map(t => line({ id: t.id, t, unit: t.unit, name: isUnit(t) ? '' : t.name, price: t.price, each: t.price != null && inOwnUnit(t) ? t.price / inOwnUnit(t) : null }, t.share, t.counts ? row(t.id, t.unit) : { total: null, worth: null }))];
  }
  /** Everything the page shows of one crop. */
  function crop(eng, id, shows = ALL, seen = eng, asked = []) {
    const c = eng.crop(id);
    if (!c) return null;
    const hc = eng.harvestFor(id), x = of(eng, id, shows, seen), year = study(eng, shows, seen).year, cover = isCover(eng, c);
    const places = placesOf(eng, c, hc, x, shows, asked).map(env => placeOf(eng, c, hc, env, x.places.get(env), year));
    const main = places.slice().sort((a, b) => b.n - a.n)[0];
    const priced = !cover && x.worth > 0, confirmed = priceConfirmed(hc, year);
    const more = cover ? [] : openTo(eng, hc, shows).filter(env => !places.some(p => p.env === env));
    const m = { id, c, hc, year, cover, more, asked, how: howOf(c), name: nameOf(c), n: x.n, worth: x.worth, from: x.from, to: x.to, own: x.own, units: [...x.units.values()], used: x.varieties, places, main, confirmed, toConfirm: priced && !confirmed };
    m.lines = soldLines(eng, m);
    return m;
  }

  // ───────────────────────── a crop picked another way ─────────────────────────
  /** A figure worked out, kept exact enough that turning it there and back gives the one it started from: 5, and not 4.9999998. */
  function tidy(n) {
    for (const places of [3, 6]) {
      const short = +n.toFixed(places);
      if (Math.abs(short - n) < 1e-10) return short;
    }
    return +n.toFixed(12);
  }
  const forecastOf = eng => (F.kept ? F.kept(eng) : F.build(eng));
  /** The engine of one crop's plantings alone, under another list: all that is needed to say what the crop gives. */
  function aloneWith(eng, cropId, assumptions) {
    const plantings = (eng.plan.plantings || []).filter(p => p.cropId === cropId);
    return E.create({ ...eng.plan, assumptions, plantings }, eng.lib);
  }
  /** Lightweight engine with no plantings, for reading crop/variety yield rules under another assumptions list. */
  function rulesWith(eng, assumptions) {
    return E.create({ ...eng.plan, assumptions, plantings: [] }, eng.lib);
  }
  /** Normalize a sell record so absent pattern reads the same as the default `'spread'`. */
  function normSell(rec) {
    if (!rec || typeof rec !== 'object') return { pattern: 'spread' };
    const out = {};
    for (const k of Object.keys(rec).sort()) {
      if (rec[k] !== undefined) out[k] = rec[k];
    }
    if (!out.pattern) out.pattern = 'spread';
    return out;
  }
  /** The assumptions slice that affects one crop's plantings, for checking if `was` matches `eng.plan.assumptions`. */
  function cropAssumptionsKey(eng, cropId, list) {
    const a = list || {};
    const vars = {};
    for (const [vid, rec] of Object.entries(a.varieties || {})) {
      if ((eng.variety(vid) || {}).cropId === cropId && rec && Object.keys(rec).length) vars[vid] = rec;
    }
    const sellV = {};
    for (const [vid, rec] of Object.entries(a.sellV || {})) {
      if ((eng.variety(vid) || {}).cropId === cropId && rec && Object.keys(rec).length) sellV[vid] = rec;
    }
    const cropRec = (a.crops || {})[cropId];
    return JSON.stringify([
      cropRec && Object.keys(cropRec).length ? cropRec : null,
      normSell((a.sell || {})[cropId]),
      (a.starts || {})[cropId] || null,
      (a.nursery || {})[cropId] || null,
      vars,
      sellV
    ]);
  }
  /** Strip `pattern` and crop-level `yield` so we can verify two lists share identical dates/keep/share/timing. */
  function cropTimingKey(eng, cropId, list) {
    const a = list || {};
    const cropRec = {};
    for (const [env, cell] of Object.entries((a.crops || {})[cropId] || {})) {
      if (!cell || typeof cell !== 'object') continue;
      const keep = { ...cell };
      delete keep.yield;
      if (Object.keys(keep).length) cropRec[env] = keep;
    }
    const sell = { ...normSell((a.sell || {})[cropId]) };
    delete sell.pattern;
    const vars = {};
    for (const [vid, rec] of Object.entries(a.varieties || {})) {
      if ((eng.variety(vid) || {}).cropId === cropId && rec && Object.keys(rec).length) vars[vid] = rec;
    }
    return JSON.stringify([cropRec, sell, (a.starts || {})[cropId] || null, (a.nursery || {})[cropId] || null, vars]);
  }
  /**
   * What each yield on the list brings in the season: a map of "crops|id|place" or "varieties|id|place" to { env, amount, each }.
   * `amount` is what the plantings that follow the yield put in the forecast, `each` what they would put there for a yield of 1.
   * A planting with a yield of its own follows none, and neither does a product with its own.
   */
  function broughtBy(eng, cropId) {
    const out = new Map();
    const apart = new Set(eng.thingsOf(cropId).filter(t => t.from !== 'harvest').map(t => t.id));
    for (const row of forecastOf(eng).rows) {
      if (row.cropId !== cropId || apart.has(row.thing)) continue;
      for (const q of row.plantings) {
        const y = eng.yieldOf(q.p, q.r);
        const env = eng.envOf(q.r.b);
        const figure = y.pattern === 'weekly' ? y.perWeek : y.per;
        if (y.own || !env || !(figure > 0)) continue;
        const key = y.by === 'variety' ? `varieties|${q.p.varietyId}|${env}` : `crops|${cropId}|${env}`;
        const sum = out.get(key) || { env, amount: 0, each: 0 };
        sum.amount += q.inYear;
        sum.each += q.inYear / figure;
        out.set(key, sum);
      }
    }
    return out;
  }
  /**
   * Fast path for `broughtBy(target, cropId)` when `before` and `target` differ only in weekly vs spread pattern
   * and/or crop-level yields (no date or `once` pattern change, no secondary products): each planting's in-year
   * amount scales linearly with `target.yieldOf(p, r).units / q.units`. Returns null to fall back if any edge case applies.
   */
  function broughtByScaled(before, targetRules, cropId, sameTiming) {
    if (!sameTiming || before.thingsOf(cropId).length || targetRules.thingsOf(cropId).length) return null;
    const h0 = before.harvestFor(cropId);
    const h1 = targetRules.harvestFor(cropId);
    if (!h0 || !h1 || h0.pattern.value === 'once' || h1.pattern.value === 'once') return null;
    const out = new Map();
    for (const row of forecastOf(before).rows) {
      if (row.cropId !== cropId) continue;
      if (row.unset > 0) return null;
      for (const q of row.plantings) {
        if (q.pattern === 'once' || !(q.units > 0)) return null;
        const y = targetRules.yieldOf(q.p, q.r);
        if (!y || !y.set || !(y.units > 0) || y.pattern === 'once') return null;
        const env = targetRules.envOf(q.r.b);
        const figure = y.pattern === 'weekly' ? y.perWeek : y.per;
        if (y.own || !env || !(figure > 0)) continue;
        const inYear = q.inYear * (y.units / q.units);
        const key = y.by === 'variety' ? `varieties|${q.p.varietyId}|${env}` : `crops|${cropId}|${env}`;
        const sum = out.get(key) || { env, amount: 0, each: 0 };
        sum.amount += inYear;
        sum.each += inYear / figure;
        out.set(key, sum);
      }
    }
    return out;
  }
  /**
   * A crop's yields, turned between a total and a week's picking so that each place gives in the season what it gave (#587).
   * `was` and `now`: the list before and after, the same but for how the crop is picked. A crop picked to the season's end is
   * picked for longer than its stated harvest days, and not for as long in one place as in another, so each place is turned by
   * what its own plantings give. Returns [{ kind, id, env, yield }]: a place whose yield was a default is in it too, and a yield
   * of null goes back to the default, where that gives the same. With nothing planted, the stated harvest days are all there is.
   */
  function turnYields(eng, cropId, was, now) {
    const useEng = cropAssumptionsKey(eng, cropId, was) === cropAssumptionsKey(eng, cropId, eng.plan.assumptions);
    const before = useEng ? eng : aloneWith(eng, cropId, was);
    const afterRules = rulesWith(eng, now);
    const sameTiming = cropTimingKey(eng, cropId, was) === cropTimingKey(eng, cropId, now);
    const cellsOf = (list, kind, id) => Object.entries(((list[kind] || {})[id]) || {});
    const cropCells = cellsOf(now, 'crops', cropId);
    const hasOwnCropYield = cropCells.some(([, cell]) => cell && cell.yield != null);
    const gave = broughtBy(before, cropId);
    const givesScaled = broughtByScaled(before, afterRules, cropId, sameTiming);
    const gives = givesScaled || broughtBy(aloneWith(eng, cropId, now), cropId);
    let byDefault;
    if (!hasOwnCropYield) {
      byDefault = gives;
    } else {
      const bare = { ...now, crops: { ...now.crops, [cropId]: Object.fromEntries(cropCells.map(([env, cell]) => [env, { ...cell, yield: null }])) } };
      const bareScaled = givesScaled ? broughtByScaled(before, rulesWith(eng, bare), cropId, sameTiming) : null;
      byDefault = bareScaled || broughtBy(aloneWith(eng, cropId, bare), cropId);
    }
    const stated = before.harvestFor(cropId).nominal;
    const weekly = afterRules.harvestFor(cropId).weekly;
    const out = [];
    const done = new Set();
    for (const [key, sum] of gave) {
      const next = gives.get(key);
      if (!next) continue;
      const [kind, id, env] = key.split('|');
      const cell = ((now[kind] || {})[id] || {})[env] || {};
      const plain = byDefault.get(key);
      const same = kind === 'crops' && cell.rows == null && cell.inRow == null && plain && Math.abs(plain.amount / sum.amount - 1) < 1e-7;
      out.push({ kind, id, env, yield: same ? null : tidy(sum.amount / next.each) });
      done.add(key);
    }
    // a yield typed where nothing follows it yet is turned as the crop is in that place, or else by the stated days
    const each = (map, env) => [...map.values()].filter(x => x.env === env).reduce((n, x) => n + x.each, 0);
    const ids = [['crops', cropId], ...Object.keys(now.varieties || {}).filter(id => (eng.variety(id) || {}).cropId === cropId).map(id => ['varieties', id])];
    for (const [kind, id] of ids) {
      for (const [env, cell] of cellsOf(now, kind, id)) {
        if (!given(cell && cell.yield) || done.has(`${kind}|${id}|${env}`)) continue;
        const there = each(gave, env) / each(gives, env);
        const by = there > 0 && Number.isFinite(there) ? there : weekly ? 7 / stated : stated / 7;
        out.push({ kind, id, env, yield: tidy(+cell.yield * by) });
      }
    }
    return out;
  }
  /** The same for another product of the crop, which has one yield: what to multiply it by, or null where none is forecast. */
  function turnProduct(eng, cropId, id, was, now) {
    const total = list => F.build(aloneWith(eng, cropId, list)).rows.filter(r => r.thing === id).reduce((n, r) => n + r.total, 0);
    const before = total(was);
    const after = total(now);
    return before > 0 && after > 0 ? before / after : null;
  }

  // ───────────────────────── what wants a look ─────────────────────────
  /** The kinds of thing to check, in the order they are listed. */
  const KINDS = {
    end: ['No last picking', 'With no day set, the plan picks them to Dec 31.'],
    nursery: ['No nursery days', 'They get no sowing date until the days are typed, or they are set to bought-in plants.'],
    price: ['No price', 'They add nothing to projected revenue until they have one.'],
    yield: ['Yield not checked', 'The plan counts a starting value nobody has looked at.'],
    product: ['A unit or a product waits on a figure', 'It is not in the forecast until every figure is in.'],
    early: ['First pick looks early', 'The packet’s days may be read as counted from transplanting when they count from seeding.'],
    held: ['Bed held after one cut', 'Cleared in one cut, yet the bed stays taken.'],
    from: ['Published: where days are counted from', 'A grower’s guide says where these crops’ days start, and the plan does not use it yet.'],
    raise: ['Published nursery days', 'A published figure differs from the one in use.']
  };
  const KIND_IDS = Object.keys(KINDS);
  // onion is raised ten weeks from sowing to planting (the library says less)
  const PUBLISHED_NURSERY = { onion: 70 };
  /** What wants a look on a crop: [{ kind, say, env }]. Nothing is said of a crop that is not in the plan, but for a published start. */
  function issuesOf(eng, m) {
    const { c, hc, places } = m, out = [], planted = places.filter(p => p.n);
    if (m.cover) return out;
    if (hc.open.price && hc.price.mine == null && m.n) out.push({ kind: 'price', say: 'No price is set, so it adds nothing to projected revenue.' });
    if (hc.micro) return out;
    for (const p of planted) {
      if (p.season && !p.once && ['heated', 'tunnel'].includes(p.env) && p.end && p.end.by === 'year') out.push({ kind: 'end', env: p.env, say: `When does picking end ${IN[p.env]}?` });
    }
    if (planted.some(p => p.env !== 'tower') && raised(c) && !planted.find(p => p.env !== 'tower').nursery) out.push({ kind: 'nursery', say: 'Transplants with no nursery days get no sowing date. Type them, or set “Started as” to bought-in plants.' });
    if (m.n && hc.open.yield && planted.some(p => hc.cells[p.env].mine == null)) out.push({ kind: 'yield', say: 'The yield is a starting value nobody has checked.' });
    if (eng.thingsOf(m.id).some(t => t.from !== 'harvest' && !t.counts)) out.push({ kind: 'product', say: 'Another product waits on a figure, below.' });
    for (const t of m.lines.map(line => line.t).filter(t => t && !t.counts)) {
      const lead = `${!isUnit(t) ? t.name : t.unit === 'each' ? 'Sold each, it' : `The ${t.unit}`} is not in the forecast yet.`;
      t.waits.forEach((ask, i) => out.push({ kind: 'product', t, ask, say: i ? '' : lead }));
      if (!t.waits.length) out.push({ kind: 'product', t, ask: 'share', say: `${lead} The shares come to more than 100.` });
    }
    const main = m.main;
    if (m.n && raised(c) && main.varies && main.days < 25 && !eng.isPerennial(c)) out.push({ kind: 'early', env: main.env, say: `First picked ${main.days} days after planting, which looks early. Its packet’s days may count from seeding.` });
    if (m.n && hc.pattern.value === 'once' && !main.season && hc.days.value > 7) out.push({ kind: 'held', say: `Cleared in one cut, yet its bed is held for ${hc.days.value} harvest days.` });
    const hint = eng.startHint(m.id), rule = eng.startRule(m.id);
    const guessed = !!hint && !eng.startFixed(c) && eng.varietiesOf(m.id).some(v => eng.ENVS.some(env => eng.timingFor(m.id, v.id, env).startBy === 'guess'));
    if (hint && !rule.set && (hint.from !== 'transplant' || guessed)) out.push({ kind: 'from', hint, say: hint.from === 'transplant' ? 'It isn’t clear whether a variety’s days count from seeding or from transplanting. A grower’s guide counts this crop’s from transplanting.' : `A grower’s guide counts its days from ${FROM[hint.from]}. The plan counts them from transplanting.` });
    const raise = PUBLISHED_NURSERY[m.id], gh = cropFig(eng, c, 'gh');
    if (m.n && raise && raised(c) && gh.mine == null && gh.value != null && Math.round(gh.value * 7) !== raise) out.push({ kind: 'raise', days: raise, say: `Usually raised ${raise} days from seeding to planting. The plan has ${Math.round(gh.value * 7)}.` });
    return out;
  }

  // ───────────────────────── what a nursery figure moves ─────────────────────────
  /**
   * In a few words, what a step does to the sowings: how many are sown on another day, the cells, seed and plants to buy, and the
   * heated benches at their fullest. A figure of the nursery moves none of the dates of a harvest, so the page's answer says this.
   */
  function sowingsSaid(before, after) {
    let moved = 0, most = 0, gained = 0, lost = 0, potted = 0, hardened = 0, added = 0, skipped = 0;
    const same = (x, y) => (x ? +x : 0) === (y ? +y : 0);
    const sums = { cells: [0, 0], seeds: [0, 0], buy: [0, 0] };
    for (const p of before.plan.plantings || []) {
      const a = before.calc(p), q = after.planting(p.id), b = a && q ? after.calc(q) : null;
      if (!a || !b) continue;
      for (const key of Object.keys(sums)) {
        sums[key][0] += a[key] || 0;
        sums[key][1] += b[key] || 0;
      }
      // the nursery jobs after a sowing that stays where it is: they are said on their own
      if (a.sow && b.sow && same(a.sow, b.sow)) {
        if (!same(before.potUpPlanned(a), after.potUpPlanned(b))) potted++;
        const was = before.hardenStart(a), now = after.hardenStart(b);
        if (was && !now) skipped++;
        else if (!was && now) added++;
        else if (!same(was, now)) hardened++;
      }
      if (!a.sow && b.sow) gained++;
      if (a.sow && !b.sow) lost++;
      if (a.sow && b.sow && +a.sow !== +b.sow) {
        const by = E.dayDiff(b.sow, a.sow);
        moved++;
        if (Math.abs(by) > Math.abs(most)) most = by;
      }
    }
    const num = n => Math.round(n).toLocaleString('en-US'), said = [];
    if (moved) said.push(`${plural(moved, 'sowing')} ${Math.abs(most) === 1 ? '1 day' : `up to ${Math.abs(most)} days`} ${most < 0 ? 'earlier' : 'later'}`.replace(/^(1 sowing) up to/, '$1'));
    if (gained) said.push(`${plural(gained, 'planting')} ${gained === 1 ? 'gets' : 'get'} a sowing date`);
    if (lost) said.push(`${plural(lost, 'planting')} ${lost === 1 ? 'loses its' : 'lose their'} sowing date`);
    if (potted) said.push(`${plural(potted, 'planting')} ${potted === 1 ? 'is' : 'are'} potted up on another day`);
    if (added) said.push(`hardening off added for ${plural(added, 'planting')}`);
    if (skipped) said.push(`hardening off skipped for ${plural(skipped, 'planting')}`);
    if (hardened) said.push(`${plural(hardened, 'planting')} ${hardened === 1 ? 'starts' : 'start'} hardening off on another day`);
    for (const [key, word] of [['cells', 'cells'], ['seeds', 'seed'], ['buy', 'plants to buy']]) if (Math.abs(sums[key][0] - sums[key][1]) >= 0.5) said.push(`${word} ${num(sums[key][0])} to ${num(sums[key][1])}`);
    const full = eng => { try { return N.season(eng, +eng.plan.settings.year).weeks.reduce((n, w) => Math.max(n, w.pools && w.pools.heated ? w.pools.heated.used : 0), 0); } catch (_) { return null; } };
    const was = full(before), now = full(after);
    if (was != null && now != null && Math.abs(was - now) >= 0.5) said.push(`heated benches at their fullest ${num(was)} to ${num(now)} trays`);
    return said.join(' · ');
  }

  // ───────────────────────── days a grower uses ─────────────────────────
  /** Thanksgiving: the fourth Thursday of November. A month and day is what is saved, so the name holds for its own year only. */
  function thanksgiving(year) {
    const first = new Date(year, 10, 1).getDay();
    return new Date(year, 10, 1 + (11 - first) % 7 + 21);
  }
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  /** A day as it is typed ("Oct 15", "to oct 15", "10/15") as 'MM-DD'; null for anything that is not one. */
  function dayTyped(text, year) {
    const t = String(text).trim().replace(/^to\s+/i, ''), word = t.toLowerCase().match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2})$/), slash = t.match(/^(\d{1,2})[/-](\d{1,2})$/);
    const month = word ? MONTHS.indexOf(word[1]) : slash ? +slash[1] - 1 : -1, day = word ? +word[2] : slash ? +slash[2] : 0;
    if (month < 0 || month > 11 || !day) return null;
    const d = new Date(year, month, day);
    return d.getMonth() === month ? E.d2s(d).slice(5) : null;
  }
  /** One plain number as it is typed ("$4.75", "85 %"); null for anything else, so that "33-35" is refused and not taken as 33. */
  const numberTyped = text => (/^\$?\s*(\d+\.?\d*|\.\d+)\s*%?$/.test(String(text).trim().replace(/,(?=\d{3}\b)/g, '')) ? parseFloat(String(text).replace(/[$,\s]/g, '')) : null);

  return { PLACE, SHORT, IN, FROM, HOW, ALL, KINDS, KIND_IDS, plural, materialOf, howOf, raised, isCover, varietyName, nameOf, ownRec, libCrop, cropFig, cropOps, howOps, varietyDays, varietyOps, settingsOps, carrierOps,
    daysToKeep, study, crop, sellable, tidy, turnYields, turnProduct, soldName, isUnit, varietyPlaces, priceConfirmed, follows, issuesOf, perFoot, sowingsSaid, thanksgiving, dayTyped, numberTyped };
});
