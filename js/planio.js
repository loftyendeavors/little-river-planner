/* Little River Farm Planner — plan import / export.
 *
 * The working plan ("core") is what the planning screens read and write.
 * Everything else a full backup carries — harvest logs, seed inventory, soil
 * tests, weather, the long supplier page captures on each variety — is kept
 * untouched in the "attic" and stitched back on export, so nothing a later
 * module needs is lost while those screens do not exist yet.
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./engine.js') : root.LRFEngine);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFPlanIO = api;
})(typeof self !== 'undefined' ? self : this, function (Engine) {
  'use strict';

  /** Top-level collections the core planning screens own. */
  const CORE_KEYS = ['v', 'gardens', 'beds', 'plantings', 'crops', 'varieties', 'customers', 'containers', 'map', 'settings', 'assumptions',
    'cropUnits', 'salesMix', 'products', 'nursery', 'planningPreferences', 'seedInventory', 'liveTrayPlans', 'lrfNext'];
  /** Bulky per-variety captures the planner never reads. */
  const HEAVY_VARIETY_FIELDS = ['webImport', 'webImportHistory', 'catalogSourceText'];
  const DERIVED_VARIETY_FIELDS = ['_basisFromText', '_pageTextBasis', '_catalogTextBasis'];
  const REQUIRED_LISTS = ['gardens', 'beds', 'plantings'];

  function assertPlan(plan) {
    if (!plan || typeof plan !== 'object' || Array.isArray(plan)) throw new Error('This file is not a farm plan.');
    for (const key of REQUIRED_LISTS) if (!Array.isArray(plan[key])) throw new Error(`This file is not a farm plan: "${key}" is missing.`);
  }

  /** A full backup's plan.json -> { core, attic }. The input object is not modified. */
  function split(plan) {
    assertPlan(plan);
    const core = {}, attic = { v: 1, rest: {}, varieties: {} };
    for (const [key, value] of Object.entries(plan)) {
      if (CORE_KEYS.includes(key)) core[key] = value; else attic.rest[key] = value;
    }
    for (const key of ['crops', 'varieties', 'customers', 'containers']) if (!Array.isArray(core[key])) core[key] = [];
    core.map = core.map && typeof core.map === 'object' ? core.map : {};
    core.settings = core.settings && typeof core.settings === 'object' ? core.settings : {};
    core.varieties = core.varieties.map(v => {
      const heavy = {}, lean = {};
      for (const [key, value] of Object.entries(v || {})) (HEAVY_VARIETY_FIELDS.includes(key) ? heavy : lean)[key] = value;
      if (Object.keys(heavy).length) {
        attic.varieties[v.id] = heavy;
        // The maturity clock's starting point may only be stated in the page text we are setting aside.
        lean._basisFromText = Engine.basisFromText(v.sourceText || v.catalogSourceText || v.dtmText || v.catalogDtmText || '');
        lean._pageTextBasis = Engine.basisFromText(v.sourceText || v.catalogSourceText || '');
        lean._catalogTextBasis = Engine.basisFromText(v.catalogSourceText || '');
      }
      return lean;
    });
    return { core, attic };
  }

  /** { core, attic } -> a full backup's plan.json. */
  function join(core, attic) {
    const plan = { ...((attic && attic.rest) || {}) };
    for (const [key, value] of Object.entries(core)) if (key !== 'lrfNext') plan[key] = value; // lrfNext is this app's own bookkeeping
    plan.varieties = (core.varieties || []).map(v => {
      const heavy = ((attic && attic.varieties) || {})[v.id], out = { ...v, ...(heavy || {}) };
      // Where a variety's maturity is counted from was read out of its supplier text when that text was set aside. With the text
      // going back into the file, split() reads it again; with no text to put back, what was read is all there is, and it stays.
      if (heavy && Object.keys(heavy).length) for (const key of DERIVED_VARIETY_FIELDS) delete out[key];
      return out;
    });
    return plan;
  }

  // ── compact plan: the copy of a farm's plan that ships with the page ──
  // Planning fields and each variety's supplier, product code and page address. Supplier page text, photos, price lists and
  // the provenance of generated plantings stay in the full backup.
  const VARIETY_PLANNING_FIELDS = ['id', 'cropId', 'name', 'stub', 'active', 'deleted', 'dtm', 'hw', 'gh', 'inRow', 'rowSp', 'rowsPerBed', 'germ', 'seedsPerFt',
    'summerOK', 'harvestMode', 'timingMode', 'timingEnvironmentReviewed', 'environmentDefaults', 'towerUsedSites', 'towerSitePreferenceEnabled',
    'catalogSourceChoice', 'catalogDtm', 'catalogDtmMax', 'catalogMaturityBasis',
    // shown in the seed library and used for seeds required
    'source', 'supplier', 'sku', 'url', 'catalogDtmText', 'catalogHarvestStage', 'seedsPerPacket', 'seedsPerOz', 'seedsPerG', 'seedsPerLb',
    // who its plants or bulbs are bought from, and the lot they are sold in: the order sheet rounds to it (N2)
    'buyFrom', 'buyLot',
    // its own seeds a cell, typed on Assumptions › Starting and nursery (N1)
    'spc'];
  const PLANTING_DROPPED_FIELDS = ['planningSource', 'flagReviews'];
  const isDeterminate = notes => /\bdeterminate\b/i.test(String(notes || '')) && !/\bindeterminate\b/i.test(String(notes || ''));
  /** Group records that differ only in a few fields: one shared template, one short row each. */
  function templated(list, rowOf, restOf) {
    const templates = [], index = new Map(), rows = [];
    for (const item of list) {
      const key = JSON.stringify(restOf(item));
      if (!index.has(key)) { index.set(key, templates.length); templates.push(JSON.parse(key)); }
      rows.push([...rowOf(item), index.get(key)]);
    }
    return { templates, rows };
  }
  /** core plan -> compact plan. Planting ids are not kept; everything the engine reads is. */
  function pack(core) {
    const bedIndex = new Map(core.beds.map((b, i) => [b.id, i])), varietyIndex = new Map(core.varieties.map((v, i) => [v.id, i]));
    const varieties = core.varieties.map(v => {
      const out = {};
      for (const key of VARIETY_PLANNING_FIELDS) if (v[key] !== undefined) out[key] = v[key];
      for (const key of ['_basisFromText', '_pageTextBasis', '_catalogTextBasis']) if (v[key] && v[key] !== 'unspecified') out[key] = v[key];
      if (isDeterminate(v.notes)) out._determinate = true;
      return out;
    });
    const beds = templated(core.beds, b => [b.id, b.bed, b.px ? b.px.x : null, b.px ? b.px.y : null, b.px ? b.px.rot || 0 : 0], b => { const { id, bed, px, ...rest } = b; return rest; });
    const plantings = templated(core.plantings, p => [bedIndex.get(p.bedId), p.date], p => {
      const { id, bedId, date, varietyId, ...rest } = p;
      for (const key of PLANTING_DROPPED_FIELDS) delete rest[key];
      if (varietyId != null) rest.v = varietyIndex.has(varietyId) ? varietyIndex.get(varietyId) : varietyId;
      return rest;
    });
    const out = { format: 'lrf-compact-plan-1' };
    // Left out on purpose: the farm's address and coordinates, the weather station, and the fertilizer price list.
    for (const [key, value] of Object.entries(core)) if (!['beds', 'plantings', 'varieties', 'lrfNext', 'products', 'map', 'settings', 'seedInventory'].includes(key)) out[key] = value;   // seed stock ships beside the plan, in its own file
    const map = core.map || {}, image = map.imageFile;
    out.map = { ftPerPx: map.ftPerPx, imgW: map.imgW, imgH: map.imgH, towerShape: map.towerShape, towerGap: map.towerGap, imageFile: image ? { name: image.name, mime: image.mime, sha256: image.sha256 } : undefined };
    out.settings = { ...core.settings };
    delete out.settings.weather; delete out.settings.whiteboard;
    return { ...out, varieties, bedTemplates: beds.templates, beds: beds.rows, plantingTemplates: plantings.templates, plantings: plantings.rows };
  }
  /** compact plan -> core plan. */
  function unpack(compact) {
    if (!compact || compact.format !== 'lrf-compact-plan-1') throw new Error('This is not a compact plan.');
    const { format, bedTemplates, plantingTemplates, ...core } = compact;
    core.beds = compact.beds.map(([id, bed, x, y, rot, t]) => ({ id, bed, ...bedTemplates[t], px: x == null ? null : { x, y, rot } }));
    core.plantings = compact.plantings.map(([bedIndex, date, t], i) => {
      const { v, ...rest } = plantingTemplates[t], p = { id: 'p' + String(i + 1).padStart(4, '0'), bedId: core.beds[bedIndex].id, date, ...rest };
      if (v != null) p.varietyId = typeof v === 'number' ? compact.varieties[v].id : v;
      return p;
    });
    assertPlan(core);
    return core;
  }

  // ── what was established here, carried onto a newer full backup ──
  // The plan itself (plantings, tray demand, seed stock) comes from the backup. What was said here about the farm does not have
  // to be said again: the assumptions list, this app's own settings, and changes made here to a crop, variety, garden or bed.
  // A change is put back only while the backup still holds the value it was changed from; where the backup has moved on, the backup's value stands.
  const FACT_LISTS = ['crops', 'varieties', 'gardens', 'beds'];
  const same = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
  // A crop's line that holds only a tick or the mark for personal use holds no figure: it is not counted as one.
  const MARKS = ['looked', 'house'];
  const figures = a => a ? ['crops', 'varieties'].reduce((n, k) => n + Object.values(a[k] || {}).reduce((m, envs) => m + Object.keys(envs || {}).length, 0), 0) + Object.keys(a.starts || {}).length + Object.values(a.sell || {}).filter(line => Object.keys(line || {}).some(k => !MARKS.includes(k))).length + Object.keys(a.sellV || {}).length : 0;
  // with the ticks of Starting and nursery (N1: assumptions.nursery.<crop>.looked), which hold no figure either
  const marks = a => a ? Object.values(a.sell || {}).filter(line => MARKS.some(k => line && line[k] != null)).length + Object.values(a.nursery || {}).filter(line => line && line.looked != null).length : 0;
  /**
   * Record the difference one edit makes to a crop, variety, garden or bed. facts: { crops: { id: { name, set, was } }, … }.
   * `was` is what the record held before it was first changed here; a field put back to that is forgotten.
   * A record made here over one of the planner's built-in crops is kept whole (`create`).
   */
  function note(facts, list, before, after, builtIn) {
    const out = { ...(facts || {}) }, group = { ...(out[list] || {}) };
    if (!after || !FACT_LISTS.includes(list)) return facts || null;
    const id = after.id, name = after.name || after.bed || '';
    if (!before) { if (!builtIn) return facts || null; group[id] = { name, create: after }; }
    else if (group[id] && group[id].create) group[id] = { name, create: after };
    else {
      const entry = { name, set: { ...((group[id] || {}).set || {}) }, was: { ...((group[id] || {}).was || {}) } };
      for (const field of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (field === 'id' || field.startsWith('_') || same(before[field], after[field])) continue;
        if (!(field in entry.was)) entry.was[field] = before[field] === undefined ? null : before[field];
        if (same(entry.was[field], after[field])) { delete entry.set[field]; delete entry.was[field]; } else entry.set[field] = after[field] === undefined ? null : after[field];
      }
      // Weeks and the optional exact interval are one edit, including when just the precision marker changed.
      if (list === 'crops' && (!same(before.gh, after.gh) || !same(before.startDays, after.startDays)) &&
          (before.startDays != null || after.startDays != null || 'startDays' in ((group[id] || {}).set || {}))) {
        const original = (group[id] || {}).was || {};
        const was = key => key in original ? original[key] : before[key] ?? null;
        const changed = !same(was('gh'), after.gh) || !same(was('startDays'), after.startDays);
        for (const key of ['gh', 'startDays']) {
          if (changed) { entry.was[key] = was(key); entry.set[key] = after[key] ?? null; }
          else { delete entry.was[key]; delete entry.set[key]; }
        }
      }
      if (Object.keys(entry.set).length) group[id] = entry; else delete group[id];
    }
    out[list] = group;
    return FACT_LISTS.some(k => Object.keys(out[k] || {}).length) ? out : null;
  }
  /**
   * prev: the plan being replaced. next: the core plan read from a backup. Returns { plan, keep, notes, gone }:
   * plan is next with what carries applied, keep goes into its lrfNext, notes say in words what was kept,
   * gone lists varieties that exist here and not in the backup.
   */
  function carry(prev, next) {
    const mine = (prev && prev.lrfNext) || {}, plan = { ...next }, keep = {}, notes = [];
    if (!prev || mine.sample) return { plan, keep, notes, gone: [] };
    if ((figures(prev.assumptions) || marks(prev.assumptions)) && !figures(next.assumptions) && !marks(next.assumptions)) {
      plan.assumptions = prev.assumptions; const n = figures(prev.assumptions);
      notes.push(n ? `your assumptions list (${n} figure${n === 1 ? '' : 's'})` : 'your ticks and marks on the assumptions list');
      // the farm's own switch for what is kept for personal use was thrown here, beside the list: it goes where the list goes
      if (prev.settings && prev.settings.houseKeeps === false && !(next.settings && 'houseKeeps' in next.settings)) { plan.settings = { ...(next.settings || {}), houseKeeps: false }; notes.push('the farm’s switch: everything it packs is sold'); }
    }
    for (const key of ['crates', 'trayStart', 'trays', 'groups', 'supplies']) if (mine[key]) keep[key] = mine[key];
    const nextOwn = (next && next.lrfNext) || {};
    for (const key of ['sales', 'saleItems']) {
      const local = mine[key];
      const incoming = nextOwn[key];
      const hasLocal = Array.isArray(local) ? local.length > 0 : !!(local && typeof local === 'object' && Object.keys(local).length > 0);
      const hasIncoming = Array.isArray(incoming) ? incoming.length > 0 : !!(incoming && typeof incoming === 'object' && Object.keys(incoming).length > 0);
      if (!hasLocal && !hasIncoming) continue;
      if (!hasLocal) {
        keep[key] = incoming;
        continue;
      }
      if (!hasIncoming) {
        keep[key] = local;
        continue;
      }
      if (Array.isArray(local) && Array.isArray(incoming)) {
        const seen = new Map();
        for (const rec of incoming) {
          if (rec && rec.id != null) seen.set(String(rec.id), rec);
        }
        const merged = incoming.slice();
        for (const rec of local) {
          if (rec && rec.id != null && !seen.has(String(rec.id))) {
            seen.set(String(rec.id), rec);
            merged.push(rec);
          }
        }
        keep[key] = merged;
      } else if (typeof local === 'object' && typeof incoming === 'object') {
        keep[key] = { ...local, ...incoming };
      } else {
        keep[key] = incoming;
      }
    }
    // Benches changed here are a statement about the farm: they stay as they were set, whatever the backup holds.
    if (prev.nursery && prev.nursery.lrfEdited === true) { plan.nursery = prev.nursery; notes.push('your benches'); }
    // Plantings waiting to be placed were made here and are not among a backup's plantings: they stay, still waiting.
    if (Array.isArray(mine.waiting) && mine.waiting.length) { keep.waiting = mine.waiting; notes.push(`${mine.waiting.length} planting${mine.waiting.length === 1 ? '' : 's'} waiting to be placed`); }
    const facts = {}, changed = [];
    for (const list of FACT_LISTS) {
      const entries = Object.entries((mine.facts || {})[list] || {});
      if (!entries.length) continue;
      const records = (plan[list] || []).slice(), index = new Map(records.map((x, i) => [x.id, i]));
      for (const [id, fact] of entries) {
        if (fact.create) {
          if (!index.has(id)) { records.push(fact.create); changed.push(fact.name || id); (facts[list] = facts[list] || {})[id] = fact; }
          continue;   // the backup has its own record of that crop now: it stands
        }
        if (!index.has(id)) { (facts[list] = facts[list] || {})[id] = fact; continue; }   // not in this backup; perhaps in a later one
        const record = { ...records[index.get(id)] }, set = {}, was = {};
        let applied = false;
        const edits = fact.set || {}, previous = fact.was || {};
        const interval = list === 'crops' && ('startDays' in edits || ('gh' in edits && record.startDays != null));
        if (interval) {
          // Old notes sometimes held just the day marker; the unchanged weeks are implicit in that marker.
          const implicit = (edits.startDays ?? previous.startDays) / 7;
          const oldWeeks = 'gh' in previous ? previous.gh : implicit, newWeeks = 'gh' in edits ? edits.gh : implicit;
          if (same(record.gh, oldWeeks) && same(record.startDays, previous.startDays) &&
              (!same(record.gh, newWeeks) || !same(record.startDays, edits.startDays))) {
            for (const [key, value] of [['gh', newWeeks], ['startDays', edits.startDays]]) {
              if (value == null) delete record[key]; else record[key] = value;
              set[key] = value ?? null;
            }
            was.gh = oldWeeks ?? null; was.startDays = previous.startDays ?? null; applied = true;
          }
        }
        for (const [field, value] of Object.entries(edits)) {
          if (interval && (field === 'gh' || field === 'startDays')) continue;
          if (same(record[field], value)) continue;                                // the backup already says so
          if (!same(record[field], (fact.was || {})[field])) continue;             // the backup has changed it since: the backup's value stands
          if (value === null) delete record[field]; else record[field] = value;
          set[field] = value; was[field] = fact.was[field]; applied = true;
        }
        if (applied) { records[index.get(id)] = record; changed.push(fact.name || id); (facts[list] = facts[list] || {})[id] = { name: fact.name, set, was }; }
      }
      plan[list] = records;
    }
    if (changed.length) notes.push(`what was changed here on ${changed.length} record${changed.length === 1 ? '' : 's'} (${changed.slice(0, 4).join(', ')}${changed.length > 4 ? '…' : ''})`);
    if (Object.keys(facts).length) keep.facts = facts;
    const have = new Set((next.varieties || []).map(v => v.id));
    const gone = (prev.varieties || []).filter(v => v && !v.deleted && v.active !== false && !have.has(v.id)).map(v => v.name || v.id);
    return { plan, keep, notes, gone };
  }

  /** What the page shows before a plan is loaded: a made-up layout with a few example plantings. */
  function sample(lib) {
    const year = new Date().getFullYear() + 1, at = (m, d) => `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const examples = [
      ['market-garden-1', 'lettuce_head', at(4, 20)], ['market-garden-2', 'lettuce_head', at(5, 4)], ['market-garden-3', 'lettuce_head', at(5, 18)],
      ['market-garden-5', 'carrot', at(4, 22)], ['market-garden-6', 'beet', at(4, 22)], ['market-garden-9', 'kale', at(4, 26)],
      ['market-garden-10', 'onion', at(4, 19)], ['market-garden-12', 'bean_bush', at(5, 24)], ['long-field-1', 'potato', at(4, 24)],
      ['long-field-2', 'winter_squash', at(5, 28)], ['greenhouse-1', 'tomato', at(4, 12)], ['greenhouse-2', 'cucumber', at(4, 26)],
      ['tunnel-1', 'pepper', at(4, 28)], ['tower-line-1', 'lettuce_head', at(4, 15)], ['tower-line-2', 'basil', at(5, 10)]
    ];
    return {
      v: 3, gardens: JSON.parse(JSON.stringify(lib.sampleGardens)), beds: JSON.parse(JSON.stringify(lib.sampleBeds)),
      plantings: examples.map(([bedId, cropId, date], i) => ({ id: 'sample-' + (i + 1), bedId, cropId, date })),
      crops: [], varieties: [], customers: JSON.parse(JSON.stringify(lib.sampleCustomers)), containers: [], map: {},
      settings: { ...JSON.parse(JSON.stringify(lib.defaults)), year }, cropUnits: {}, salesMix: {}, products: [],
      lrfNext: { sample: true, attic: 'none' }
    };
  }
  /**
   * A plan with nothing in it, for a grower who starts one of their own: the farm's name, its year and its five dates, the
   * library's other defaults (less what is one farm's own), and no ground, crop of its own or planting. As a file holds a plan (it is opened as one).
   */
  // What the library's defaults hold for one farm in particular (its name, frosts, product choices, costs, soil and bench figures):
  // a plan started by a grower carries none of it. Nothing in the planner reads these keys from a plan, and a plan that lacks one
  // is worked out as before, from the library (the frosts) or not at all.
  const OWNER_DEFAULTS = ['farm', 'frostLast', 'frostFirst', 'firstCoolField', 'firstWarmField', 'lastOutdoorField', 'benchTrays',
    'prodBase', 'prodN', 'prodP', 'prodK', 'compostCost', 'towerNut', 'cellCost', 'trayCost', 'soilN', 'soilP', 'soilK'];
  function neutral(defaults) {
    const out = JSON.parse(JSON.stringify(defaults));
    for (const key of OWNER_DEFAULTS) delete out[key];
    return out;
  }
  function blank(lib, start) {
    const settings = { ...neutral(lib.defaults), ...start.dates, farm: start.farm, year: start.year };
    // a new farm starts with every part of js/features.js switched off (#342): the grower switches on what the farm has
    settings.features = { ...(settings.features || {}), water: false, climate: false, towers: false, crates: false };
    return {
      v: 3, gardens: [], beds: [], plantings: [], crops: [], varieties: [], customers: [], containers: [], map: {},
      settings, cropUnits: {}, salesMix: {}, products: []
    };
  }
  /** The year a plan started today is most likely for: from October on, the year to come. */
  const seasonYear = today => (today || new Date()).getFullYear() + ((today || new Date()).getMonth() >= 9 ? 1 : 0);
  function summary(core) {
    return { gardens: core.gardens.length, beds: core.beds.length, plantings: core.plantings.length, varieties: core.varieties.length, year: core.settings && core.settings.year };
  }

  return { split, join, pack, unpack, sample, blank, seasonYear, summary, assertPlan, note, carry, CORE_KEYS, HEAVY_VARIETY_FIELDS };
});
