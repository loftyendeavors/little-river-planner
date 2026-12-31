/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the seed library's rules, with no screen attached.
 *
 * What a supplier page becomes when it is saved as a variety (the fields a full backup holds
 * for a variety), which saved variety a page belongs to, and how many seeds
 * the plan needs of each variety.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFSeedLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const copy = x => JSON.parse(JSON.stringify(x));
  const norm = x => String(x || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  /** One key per supplier however its name is written ("Johnny's", "Johnny's Selected Seeds", "johnnyseeds.com"). */
  function supplierKey(x) {
    const key = norm(x).replace(/\b(?:selected|organic|inc|company|co|the|com)\b/g, '').replace(/\bseeds?\b/g, '').replace(/\s+/g, ' ').trim();
    const known = [['johnny', 'johnnys'], ['harris', 'harris'], ['osborne', 'osborne'], ['seedway', 'seedway'], ['territorial', 'territorial'], ['whaley', 'whaley'], ['high mowing', 'highmowing'], ['highmowing', 'highmowing'], ['paramount', 'paramount'], ['fedco', 'fedco'], ['berbee', 'berbee']];
    const hit = known.find(([part]) => key.includes(part));
    return hit ? hit[1] : key;
  }
  const varietyKey = x => norm(x).replace(/\b(?:f1|organic|non gmo|untreated|treated|raw|seeds?|tomatoes|tomato|lettuce|cucumber)\b/g, '').replace(/\s+/g, ' ').trim();
  /** A product address with tracking tags removed, or '' when it is not an https address. */
  function urlKey(value) {
    try { const u = new URL(value); if (u.protocol !== 'https:') return ''; u.hash = ''; for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$|srsltid$|mc_)/i.test(k)) u.searchParams.delete(k); return u.href; } catch (_) { return ''; }
  }
  /** The site of a web page's address ('' for anything that is not http or https: the seed tables link a variety's page only where this names one, #220). */
  const hostOf = value => { try { const u = new URL(value); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : ''; } catch (_) { return ''; } };

  /** Which crop a product page is most likely for, or ''. The grower confirms it. */
  function inferCrop(data, crops) {
    let path = '';
    try { path = decodeURIComponent(new URL(data.url).pathname); } catch (_) { /* no address */ }
    const name = norm(data.name), latin = norm(data.facts && data.facts.latin), evidence = norm([data.name, data.description, path].join(' '));
    const specific = [['tomato_cherry', /\b(?:cherry|grape) tomato(?:es)?\b|\btomato(?:es)? (?:cherry|grape)\b/], ['little_gem', /\blittle gem\b/], ['salanova', /\bsalanova\b/], ['cucumber_pickling', /\bpickling cucumber(?:s)?\b/], ['eggplant_asian', /\b(?:asian|japanese) eggplant(?:s)?\b/]];
    for (const [id, re] of specific) if (re.test(evidence) && crops.some(c => c.id === id)) return id;
    const ranked = crops.map(c => { const words = norm(c.name).split(' ').filter(w => !['seeds', 'seed', 'crop', 'microgreens', 'head'].includes(w)); return { c, score: words.length && words.every(w => name.includes(w)) ? words.join(' ').length : 0 }; }).filter(x => x.score).sort((a, b) => b.score - a.score);
    if (ranked.length && (!ranked[1] || ranked[0].score > ranked[1].score)) return ranked[0].c.id;
    const botanical = [['tomato', 'solanum lycopersicum'], ['lettuce_head', 'lactuca sativa'], ['eggplant', 'solanum melongena'], ['cucumber', 'cucumis sativus'], ['pepper', 'capsicum annuum']];
    const hit = botanical.find(([id, l]) => latin === l && crops.some(c => c.id === id));
    return hit ? hit[0] : '';
  }
  /** Saved varieties of this crop that a product page belongs to: same address, same supplier and code, or same name. */
  function matches(plan, data, cropId) {
    const key = urlKey(data.url), vendor = supplierKey(data.supplier), name = varietyKey(data.name);
    const codes = new Set([data.sku, ...(data.productCodes || []).map(x => x.value)].filter(Boolean).map(x => String(x).toLowerCase()));
    return (plan.varieties || []).filter(v => {
      if (v.active === false || v.deleted === true || v.cropId !== cropId) return false;
      const saved = supplierKey(v.supplier || v.source), manual = !saved || saved === 'farm entry';
      return (key && urlKey(v.url) === key) || (vendor && saved === vendor && v.sku && codes.has(String(v.sku).toLowerCase())) || (name && varietyKey(v.name) === name && (manual || (vendor && saved === vendor)));
    });
  }
  /** The same product saved under a different crop is refused. */
  const elsewhere = (plan, data, cropId) => (plan.varieties || []).find(v => v.active !== false && v.deleted !== true && v.cropId !== cropId && urlKey(data.url) && urlKey(v.url) === urlKey(data.url)) || null;

  function number(raw, min, max, what, whole) {
    if (raw == null || String(raw).trim() === '') return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) throw new Error(`${what}: enter ${whole ? 'a whole number' : 'a number'} from ${min} to ${max.toLocaleString('en-US')}, or leave it empty.`);
    return n;
  }
  const BASES = ['seed', 'direct', 'transplant', 'unspecified'], STAGES = ['unspecified', 'mature', 'baby', 'flower'];
  /**
   * Where a supplier's days start, from what its page was read as and the sentence it used. The reader knows two
   * answers; "from direct seeding" is a third: a figure for seed sown in place, which a transplant beats by about two weeks.
   */
  const startOf = (basis, statement) => basis === 'seed' && /direct/i.test(String(statement || '')) ? 'direct' : BASES.includes(basis) ? basis : 'unspecified';
  /**
   * The variety fields a reviewed supplier page fills. `data` is what the reader returned; `input` is the review form.
   * Returns { patch, cleared }: values to set, and names to remove when the form leaves them empty.
   */
  function fields(data, input, options = {}) {
    const name = String(input.name || '').trim(), cropId = String(input.cropId || ''), url = urlKey((data && data.url) || input.url || '');
    if (!name || name.length > 200) throw new Error('Give the variety a name of up to 200 characters.');
    if (!cropId) throw new Error('Choose the crop this variety belongs to.');
    if (data && !url && !options.pasteWithoutLink) throw new Error('The product address is not a complete https address.');
    const min = number(input.dtmMin, 1, 3650, 'Earliest days to maturity', true), max = number(input.dtmMax, 1, 3650, 'Latest days to maturity', true);
    if ((max != null && min == null) || (min != null && max != null && max < min)) throw new Error('Days to maturity: give the earliest day first, and a latest day on or after it.');
    const basis = BASES.includes(input.basis) ? input.basis : 'unspecified', stage = STAGES.includes(input.stage) ? input.stage : 'unspecified';
    const supplier = String(input.supplier || (data && data.supplier) || '').trim(), facts = (data && data.facts) || {};
    const patch = { name, cropId, source: supplier || 'Farm entry', sku: String(input.sku || '').trim() }, cleared = [];
    if (supplier) patch.supplier = supplier; else cleared.push('supplier');
    if (url) patch.url = url; else cleared.push('url');
    if (data) Object.assign(patch, { description: data.description || '', latin: facts.latin || '', depth: facts.depth || '', notes: data.description || '' });
    else if (input.notes !== undefined) patch.notes = String(input.notes || '').trim();
    if (min != null || data || options.hadSupplierDays) {
      Object.assign(patch, {
        catalogDtm: min, catalogDtmMax: min == null ? null : (max == null ? min : max), catalogMaturityBasis: basis,
        catalogDtmText: min == null ? '' : min === (max == null ? min : max) ? `${min} days` : `${min}–${max} days`, catalogHarvestStage: stage,
        catalogSupplier: patch.source, catalogTitle: (url ? 'Product page · ' : 'Entered by hand · ') + patch.source, catalogPage: null, catalogYear: null, catalogPdfPage: null, maturitySource: url || ''
      });
      if (min != null || data) patch.catalogSourceChoice = 'url';
    }
    const nurseryDays = number(input.nurseryDays, 0, 728, 'Days in nursery');
    const numeric = [['inRow', input.inRow, 0.01, 2400, 'In-row spacing'], ['rowSp', input.rowSp, 0.01, 2400, 'Row spacing'], ['gh', nurseryDays == null ? undefined : nurseryDays / 7, 0, 104, 'Days in nursery'], ['germ', input.germ, 0.1, 100, 'Germination'],
      ['seedsPerPacket', input.seedsPerPacket, 1, 1e9, 'Seeds per packet'], ['seedsPerOz', input.seedsPerOz, 1, 1e9, 'Seeds per ounce'], ['seedsPerLb', input.seedsPerLb !== undefined ? input.seedsPerLb : facts.seedsPerLb, 1, 1e10, 'Seeds per pound'], ['seedsPerG', input.seedsPerG !== undefined ? input.seedsPerG : facts.seedsPerG, 1, 1e9, 'Seeds per gram'], ['dtm', input.dtm, 1, 3650, 'Your own days to harvest']];
    for (const [key, raw, lo, hi, what] of numeric) {
      const n = number(raw, lo, hi, what, key === 'dtm');
      if (n != null) patch[key] = n; else if (options.edit && raw !== undefined) cleared.push(key);
    }
    if (input.rowsPerBed != null && String(input.rowsPerBed).trim()) patch.rowsPerBed = number(input.rowsPerBed, 1, 1000, 'Rows per bed', true); else if (options.edit && input.rowsPerBed !== undefined) cleared.push('rowsPerBed');
    if (data && data.prices && data.prices.length) { patch.prices = copy(data.prices); patch.supplierPacks = copy(data.prices); }
    for (const key of ['sku', 'description', 'latin', 'depth', 'notes']) if (key in patch && !patch[key]) { delete patch[key]; if (options.edit || !data) cleared.push(key); }
    return { patch, cleared, nurseryDays };
  }
  /** Apply a reviewed patch to a variety record (new, or a copy of the saved one). */
  function apply(variety, result) {
    const v = { ...variety, ...result.patch };
    for (const key of result.cleared) delete v[key];
    delete v.stub;
    if (v.active === false) { v.active = true; delete v.deleted; }
    if (result.nurseryDays != null) {
      const config = variety.environmentDefaults || {}, interval = { gh: result.patch.gh };
      if (Number.isInteger(result.nurseryDays) && result.patch.gh * 7 !== result.nurseryDays) interval.startDays = result.nurseryDays;
      v.environmentDefaults = { ...config, v: 1 };
      for (const place of ['field', 'greenhouse']) {
        const profile = { ...(config[place] || {}) };
        delete profile.startDays;
        v.environmentDefaults[place] = { ...profile, ...interval };
      }
    }
    return v;
  }
  /** The bulky record kept beside the plan: what the page said and what was confirmed. */
  function record(data, input, previous, now) {
    const stamp = (now || new Date()).toISOString();
    const webImport = { v: 1, url: data.url, retrievedAt: data.retrievedAt, extraction: data.extraction, productCodes: copy(data.productCodes || []), facts: copy(data.facts || {}), evidence: copy(data.evidence || {}),
      specifications: copy(data.specifications || []), sourceText: data.sourceText || '', textTruncated: data.textTruncated === true, prices: copy(data.prices || []), imageCandidates: copy(data.images || []), warnings: copy(data.warnings || []),
      reviewed: true, reviewedAt: stamp, reviewedFields: copy(input), sourceChoice: 'url' };
    const out = { webImport, catalogSourceText: data.sourceText || '' };
    const history = [...((previous && previous.webImportHistory) || []), ...(previous && previous.webImport ? [copy(previous.webImport)] : [])];
    if (history.length) out.webImportHistory = history;
    return out;
  }
  /** What the planner derives from page text that is set aside (see planio.split). */
  const derived = (Engine, text, dtmText) => ({ _basisFromText: Engine.basisFromText(text || dtmText || ''), _pageTextBasis: Engine.basisFromText(text || ''), _catalogTextBasis: Engine.basisFromText(text || '') });
  /** A new crop with starting values. The grower sets its real numbers on Crop data. */
  function newCrop(details, id) {
    const name = String(details.name || '').trim(), family = String(details.family || '').trim(), method = String(details.method || ''), material = String(details.material || 'seed');
    if (!name || name.length > 160) throw new Error('Name the new crop, using up to 160 characters.');
    if (!['DS', 'TP'].includes(method)) throw new Error('Say whether the new crop is direct sown or transplanted.');
    if (!['seed', 'piece', 'bulb', 'clove', 'plant'].includes(material)) throw new Error('Choose what the new crop is planted from.');
    return { id, name, family, method, plantingMaterial: material, perennial: details.perennial === true, inRow: 12, rowSp: 12, seedsFt: 0, gh: method === 'TP' ? 4 : 0, tray: 72, spc: 1, dtm: 60, hw: 21, n: 2.5, p: 2, k: 2.5,
      yBasis: 'plant', yield: 1, baseUnit: 'each', mk: 0.9, price: 2, seed1000: 10, tower: false, frostTender: false, rockwoolDays: 0, towerDays: 0 };
  }

  // ───────────────────────────── seeds required ─────────────────────────────
  const UNIT_WORD = { seeds: 'seeds', g: 'g of seed', plants: 'plants', bulbs: 'bulbs', cloves: 'cloves', pieces: 'seed pieces' };
  /**
   * What the plan needs, one row per variety (or per crop where no variety is chosen) and unit.
   * Counts are the engine's own: germination and the tray margin are already in them.
   * A planting marked sown, planted or harvested no longer needs seed; one marked established never did.
   */
  /** A live tray's seed is counted in seeds where the crop is sown in cells, and by weight where it is broadcast in an open tray. */
  const liveUnit = (engine, c) => (engine.liveSow && engine.liveSow(c).how === 'cells' ? 'seeds' : 'g');
  /**
   * What a planting is started from, as its row counts it: seed, bought-in plants, bulbs, cloves or seed pieces. The engine's own
   * rule (engine.startedFrom: the planting's own word over its crop's), and the crop's alone for an engine of a build before it.
   */
  function materialOf(engine, p, r) {
    if (r.rack) return 'seed';
    if (engine.startedFrom) return engine.startedFrom(p, r.c);
    return r.c.plantingMaterial || (r.c.material === 'bulb' ? 'bulb' : 'seed');
  }
  /** What one planting needs in its row's unit: seed by weight or by count, plants bought in with their spare, or bulbs, cloves and seed pieces. */
  const needOf = (r, unit) => (unit === 'g' ? r.seedG : unit === 'seeds' ? r.seeds : unit === 'plants' && r.boughtIn ? r.buy : (r.bulbs || Math.ceil(r.plants)));
  // ───────────────────────────── the season a planting is for ─────────────────────────────
  /** The year a planting is dated in (its own date: a transplant's planting out, a sowing in the ground, a tray batch's sowing), or null. */
  const yearOfDate = p => (p && /^\d{4}-\d{2}-\d{2}$/.test(String(p.date)) ? +String(p.date).slice(0, 4) : null);
  /**
   * The season (a year) a planting belongs to: the year of its first harvest, or for a live tray the day it is ready. So a
   * tray batch sown on Dec 21 for Jan 11, or garlic planted in the fall for next summer, is the season its produce is for, and a
   * sowing late in the year for a January harvest is the next one. A planting that gives nothing to pick (a cover crop) goes by
   * its own date. r is engine.calc(p) when the caller has it. Seeds and Tasks both read this one rule.
   */
  function seasonOf(engine, p, r) {
    const calc = r === undefined ? engine.calc(p) : r, own = yearOfDate(p);
    if (!calc || (engine.isCoverCrop && engine.isCoverCrop(calc.c))) return own;
    return calc.first instanceof Date && !Number.isNaN(+calc.first) ? calc.first.getFullYear() : own;
  }
  /**
   * Is a planting's work on Tasks for this plan year? The work of the season's own plantings, wherever it falls (a Dec 21 sowing
   * for Jan 11 trays), and the work of every planting dated in the year, whatever season it is for (it is done this year).
   */
  const onTasks = (engine, p, year, r) => yearOfDate(p) === +year || seasonOf(engine, p, r) === +year;
  /**
   * Can a planting's own date move to another day without leaving its year? It may cross the New Year only into the plan's own
   * year, when it is of the plan's season and stays so (a Dec 28 tray batch for January put off into January). Out of the plan's
   * year it would leave Tasks, Seeds and Take back with no other season to hold it.
   */
  function staysIn(engine, p, to) {
    if (String(to).slice(0, 4) === String(p.date).slice(0, 4)) return true;
    const year = +(engine.plan && engine.plan.settings && engine.plan.settings.year), season = seasonOf(engine, p);
    return +String(to).slice(0, 4) === year && season === year && seasonOf(engine, { ...p, date: to }) === season;
  }
  const isAgain = u => !!u && u.source === 'again';   // seed sown again into a tray already sown (sowAgain)
  const seedUses = p => { const x = p && p.workflow && typeof p.workflow === 'object' ? p.workflow.seedUse : null; return Array.isArray(x) ? x.filter(u => u && Number(u.quantity) > 0) : []; };
  const isPart = u => !!u && u.source === 'part';   // seed of a sowing stopped part-way (sowPart); the rest of it is still to sow
  const partLines = (p, unit) => seedUses(p).filter(u => isPart(u) && u.unit === stockUnit(unit));
  const againLines = (p, unit) => seedUses(p).filter(u => isAgain(u) && u.unit === stockUnit(unit));
  /**
   * The seed a sowing recorded as used, in the unit its lots are kept in. A sowing recorded through its review (recordSowing) says
   * what it used, none included: its batch's uses are counted, and a recorded nothing is 0. An older record says it only by its
   * uses. The parts it was sown in before it was finished are its own seed too. Null when nothing says it, or when it was recorded in another unit: the plan's own count stands then, and seed sown again
   * (againLines) is on top of it.
   */
  function seedUsedLines(p, unit) {
    const su = stockUnit(unit);
    const flow = p && p.workflow && typeof p.workflow === 'object' ? p.workflow : {};
    const uses = seedUses(p).filter(u => u.unit === su), again = uses.filter(isAgain);
    // the latest reviewed sowing, unless it was taken back after (a clear-work of its kind): planting out may still say it was sown
    const history = Array.isArray(flow.history) ? flow.history : [];
    const at = history.map(x => !!(x && x.action === 'complete' && x.sowingReview && x.sowingReview.batchId)).lastIndexOf(true);
    const last = at >= 0 && !history.slice(at + 1).some(x => x && x.action === 'clear-work' && x.kind === history[at].kind) ? history[at] : null;
    if (last) return last.sowingReview.unit && stockUnit(last.sowingReview.unit) !== su ? null : uses.filter(u => u.batchId === last.sowingReview.batchId || isPart(u)).concat(again);
    return uses.length > again.length ? uses : null;
  }
  function seedUsed(p, unit) {
    const lines = seedUsedLines(p, unit);
    return lines ? trim6(lines.reduce((n, u) => n + Number(u.quantity), 0)) : null;
  }
  /** The stock key each lot is filed under ("v:<variety>" or "c:<crop>"), by its id, a deleted lot's too. An id two lots share names none. */
  function lotKeys(inventory) {
    const lots = inventory && Array.isArray(inventory.lots) ? inventory.lots.filter(l => l && typeof l === 'object' && l.id) : [], seen = new Map(), keys = new Map();
    for (const l of lots) seen.set(l.id, (seen.get(l.id) || 0) + 1);
    for (const l of lots) if (seen.get(l.id) === 1 && typeof l.key === 'string' && /^[vc]:.+/.test(l.key)) keys.set(l.id, l.key);
    return keys;
  }
  /**
   * The stock key a line of seed used was sown from, or an empty string where nothing says. The lot says it, as it is filed now: a packet
   * found under the wrong name and refiled takes its sowings along. Seed of no counted lot is what the planting was called when it was sown.
   */
  const sownKey = (u, keys) => (u && (keys.get(u.lotId) || (typeof u.key === 'string' && /^v:.+/.test(u.key) ? u.key : ''))) || '';
  const isoOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  /**
   * What the plan needs: the plantings dated in its year, as before, and the plantings of its season (seasonOf) wherever their work
   * falls, so a tray batch sown on Dec 21 for Jan 11 is counted with the plan it is for. Nothing dated in the year is taken away:
   * a sowing late in the year for a harvest in the next is still counted here, where it is sown, and said (`outside.later`). Once a
   * plan holds a second season (HP8) such a sowing is dated in one season and is for the next, and the two must not both count it.
   * options.today ('YYYY-MM-DD', the real day when left out):
   * a planting dated before the plan's year whose seed was due before today and is not recorded is counted for the plan but not
   * as still to sow: the planner was not told whether it was sown, and seed is not ordered for a day that has passed
   * (Tasks says the same of its work in one line). `outside` counts, for the page to say: `later`, plantings dated in the plan's
   * year whose produce is for a later season (counted here all the same), and `seasons`, which; `earlier`, those not counted to
   * sow, and `years`, the years they are dated in. Each row's `planned` is the plan's own count, whatever was recorded as used.
   * Each row's `items` are its plantings still to sow ({ p, r, amount, start }), which add up to its `toSow`; `recorded`, those recorded as
   * sown. Both are kept off the row as data (not enumerable): a copy or a JSON of a row is what it was before the variety's card.
   * A planting recorded as sown counts for the plan the seed recorded as used, under the variety it was sown from (sownKey). One sown in
   * part counts that seed as used and only the rest as still to sow.
   */
  function required(engine, options = {}) {
    const plan = engine.plan, year = +(plan.settings && plan.settings.year), rows = new Map(), today = realDay(options.today) ? options.today : isoOf(new Date());
    const outside = { year, later: 0, seasons: [], earlier: 0, years: [] };
    const inv = options.inventory !== undefined ? options.inventory : plan.seedInventory;
    const keys = lotKeys(inv);
    const rowOf = (key, crop, variety, unit) => {
      let row = rows.get(key);
      if (!row) {
        rows.set(key, row = { key, crop, variety, unit, plantings: 0, waiting: 0, total: 0, planned: 0, toSow: 0, trays: 0, first: null, established: 0, earlier: 0 });
        // the plantings behind the row, for the variety's card: kept off the row as data (not enumerable), so the row reads as it always has
        Object.defineProperties(row, { items: { value: [] }, recorded: { value: [] }, used: { value: 0, writable: true } });
      }
      return row;
    };
    const unitOfCrop = (crop, su) => {
      if (su === 'g' || su === 'plants') return su;
      if (crop && crop.micro) {
        const lu = liveUnit(engine, crop);
        return stockUnit(lu) === su ? lu : 'seeds';
      }
      const mat = crop ? crop.plantingMaterial || (crop.material === 'bulb' ? 'bulb' : 'seed') : 'seed';
      return mat === 'bulb' || mat === 'clove' || mat === 'piece' ? mat + 's' : 'seeds';
    };
    const usedRowOf = (u, cropId, unit, fallback) => {
      const sk = sownKey(u, keys);
      if (!sk) return fallback;
      if (sk.startsWith('v:')) {
        const lv = engine.variety(sk.slice(2));
        if (!lv) return fallback;
        const lc = engine.crop(lv.cropId) || engine.crop(cropId);
        const lu = lv.cropId === cropId ? unit : unitOfCrop(lc, u.unit);
        return rowOf('v:' + lv.id + '|' + lu, lc, lv, lu);
      }
      const lc = engine.crop(sk.slice(2));
      if (!lc) return fallback;
      const lu = lc.id === cropId ? unit : unitOfCrop(lc, u.unit);
      return rowOf('c:' + lc.id + '|' + lu, lc, null, lu);
    };
    for (const p of plan.plantings || []) {
      const r = engine.calc(p);
      if (!r || engine.offGround(p, r)) continue;
      const done = p.done || {};
      const sown = SOWN_KINDS.some(k => typeof done[k] === 'string' && done[k]) || !!engine.harvestedOn(p);
      const failed = !!(engine.failedOn && engine.failedOn(p)) || !!(p.workflow && p.workflow.outcome === 'failed');
      const begun = !sown && seedUses(p).some(isPart);
      if (p.established !== true && !sown && !begun && failed) continue;   // a planting marked failed and never sown needs no seed
      if (engine.skippedStart && engine.skippedStart(p, r)) continue;   // nor does one whose sowing was skipped (#1361)
      const season = seasonOf(engine, p, r), dated = yearOfDate(p);
      if (season !== year && dated !== year) continue;
      if (dated === year && season > year) { outside.later++; if (!outside.seasons.includes(season)) outside.seasons.push(season); }
      const c = r.c, saved = engine.variety(p.varietyId), v = saved && saved.cropId === p.cropId ? saved : null;
      const material = materialOf(engine, p, r);
      const unit = r.rack ? liveUnit(engine, c) : material === 'seed' ? 'seeds' : material + 's';
      const key = (v ? 'v:' + v.id : 'c:' + p.cropId) + '|' + unit;
      const row = rowOf(key, engine.crop(p.cropId), v, unit);
      row.plantings++;
      if (p.established === true) { row.established++; continue; }
      const amount = needOf(r, unit);
      const said = sown ? seedUsedLines(p, unit) : null, lines = said || (sown ? againLines(p, unit) : partLines(p, unit));
      const left = begun ? (failed ? 0 : Math.max(0, trim6((amount || 0) - lines.reduce((n, u) => n + Number(u.quantity), 0)))) : amount || 0;   // of one sown in part, the rest
      row.total += (said ? 0 : left) + trim6(lines.reduce((n, u) => n + Number(u.quantity), 0)); row.planned += amount || 0;
      if (sown && !said) row.used = trim6(row.used + (amount || 0));
      for (const u of lines) {
        const target = usedRowOf(u, p.cropId, unit, row), q = Number(u.quantity);
        if (target !== row) { row.total = trim6(row.total - q); target.total = trim6(target.total + q); }
        target.used = trim6(target.used + q);
      }
      const start = r.sow || r.field;
      if (sown) row.recorded.push({ p, r, start });
      if (sown || failed) continue;
      if (dated !== null && dated < year && start && isoOf(start) < today) { outside.earlier++; row.earlier++; if (!outside.years.includes(dated)) outside.years.push(dated); continue; }
      // each planting still to sow, with what it needs and the day it is needed: what row.toSow adds up, one by one (the variety's card)
      row.waiting++; row.toSow += left; row.trays += r.trays || 0; row.items.push({ p, r, amount: left, start });
      if (start && (!row.first || start < row.first)) row.first = start;
    }
    const list = [...rows.values()].sort((a, b) => String(a.crop && a.crop.name).localeCompare(String(b.crop && b.crop.name)) || String((a.variety && a.variety.name) || '').localeCompare(String((b.variety && b.variety.name) || '')));
    outside.seasons.sort((a, b) => a - b); outside.years.sort((a, b) => a - b);
    return { rows: list, settings: { germ: +(plan.settings && plan.settings.germ) || 85, buffer: +(plan.settings && plan.settings.buffer) || 0 }, outside };
  }
  /**
   * Old packets poured into one (pourLots): the new lot says which lots are in it and with how much (pouredFrom), and each of those
   * stands at 0. It stays in the plan, since a sowing recorded from it names it, and is no longer a packet of its own: `pouredAway`
   * says so of a lot, for every list of what is on the shelf. One that holds seed is shown, so that no seed is ever out of sight.
   */
  const partsOf = lot => (lot && Array.isArray(lot.pouredFrom) ? lot.pouredFrom.filter(x => x && typeof x === 'object' && x.id) : []);
  function pouredAway(lots) {
    const parts = new Set(lots.flatMap(l => partsOf(l).map(x => x.id)));
    return lot => parts.has(lot.id) && !(Number(lot.quantity) > 0);
  }
  /**
   * Seed on hand and on order from the plan's lot records. A lot counts when it has a whole,
   * non-negative quantity, a yes-or-no "usable", and an identifier no other lot shares. "ordered" lots are on order;
   * usable lots are on hand; anything else is left out. Keys match required(): "v:<variety>|seeds".
   */
  function stock(inventory) {
    const out = {}, lots = inventory && Array.isArray(inventory.lots) ? inventory.lots.filter(l => l && typeof l === 'object') : [], seen = new Map(), gone = pouredAway(lots);
    for (const lot of lots) seen.set(lot.id, (seen.get(lot.id) || 0) + 1);
    for (const lot of lots) {
      if (lot.deleted === true || !lot.key || !lot.id || seen.get(lot.id) !== 1 || typeof lot.usable !== 'boolean' || lot.quantity == null || lot.quantity === '' || gone(lot)) continue;
      const q = Number(lot.quantity);
      if (!Number.isFinite(q) || q < 0 || (['seeds', 'plants'].includes(lot.unit) && !Number.isSafeInteger(q)) || !['seeds', 'g', 'plants'].includes(lot.unit)) continue;
      const life = typeof lot.status === 'string' ? lot.status : lot.usable === true ? 'usable' : 'excluded';
      const row = out[lot.key + '|' + lot.unit] || (out[lot.key + '|' + lot.unit] = { onHand: 0, onOrder: 0, lots: 0 });
      if (life === 'ordered') { row.onOrder += q; row.lots++; } else if (life === 'usable' && lot.usable === true) { row.onHand += q; row.lots++; }
    }
    return out;
  }
  // ───────────────────────────── editing stock ─────────────────────────────
  // Lots and their change log are written in the form a full backup holds them in.
  // Every function takes an inventory and returns a changed copy. ctx: { now: ISO time, uid(), year, name }.
  const STOCK_UNITS = ['seeds', 'g', 'plants'];
  const emptyInventory = () => ({ v: 1, lots: [], adjustments: [], legacyImported: {}, performanceNotes: {}, importReceipts: [] });
  /** Bulbs, cloves and seed pieces are kept under "seeds"; only plants and grams have their own unit. */
  const stockUnit = unit => (unit === 'g' || unit === 'plants' ? unit : 'seeds');
  const lifeOf = lot => (typeof lot.status === 'string' ? lot.status : lot.usable === true ? 'usable' : 'excluded');
  function readable(inventory) {
    const lib = inventory && typeof inventory === 'object' ? copy(inventory) : emptyInventory();
    for (const key of ['lots', 'adjustments']) if (!Array.isArray(lib[key])) throw new Error('The saved seed stock cannot be read. It is kept as it is; nothing was changed.');
    for (const key of ['legacyImported', 'performanceNotes']) if (!lib[key] || typeof lib[key] !== 'object' || Array.isArray(lib[key])) lib[key] = {};
    return lib;
  }
  /** The live lots for one variety or crop key ("v:<id>" or "c:<id>"), each with how it counts. One poured into another packet is not one of them. */
  function lotsFor(inventory, key) {
    const lots = inventory && Array.isArray(inventory.lots) ? inventory.lots : [], gone = pouredAway(lots);
    return lots.filter(l => l && typeof l === 'object' && l.deleted !== true && l.key === key && !gone(l)).map(l => ({ ...l, life: lifeOf(l) }));
  }
  function amountOf(raw, unit, what) {
    if (raw == null || String(raw).trim() === '') throw new Error(`${what}: enter a number. Use 0 for an empty packet.`);
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > Number.MAX_SAFE_INTEGER || (unit !== 'g' && !Number.isInteger(n))) throw new Error(`${what}: enter ${unit === 'g' ? 'a number' : 'a whole number'} of ${unit === 'g' ? 'grams' : unit}, 0 or more.`);
    return n;
  }
  function yearOf(raw) {
    if (raw == null || String(raw).trim() === '') return null;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1900 || n > 2200) throw new Error('Packed-for year: enter a year such as 2026, or leave it empty.');
    return n;
  }
  /** A germination as a lot keeps it, from the percent on the packet: no day is known for it. Empty takes it off. */
  function germOf(raw) {
    const text = raw == null ? '' : String(raw).replace('%', '').trim(), n = Number(text);
    if (text === '') return { percent: null, date: '' };
    if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error('Germination: enter a percent from 0 to 100, or leave it empty.');
    return { percent: n, date: '' };
  }
  /** The germination a lot has, in percent; null where none is known. */
  const percentOf = lot => { const g = lot && lot.germination, n = g && typeof g === 'object' && g.percent != null && g.percent !== '' ? Number(g.percent) : NaN; return Number.isFinite(n) ? n : null; };
  /**
   * The change log keeps, of the lot before and after, only the count and what changed (#223: with two whole copies of a lot in
   * every line the log had grown to some 530,000 characters, most of a browser's room). The count is all any reader takes from
   * a line (js/merge.js changeOf); the lot itself, kept in lots, holds the rest. A line already slim stays as it is.
   */
  const LOG_KEPT = ['quantity'];
  function slim(before, after) {
    const keys = new Set(LOG_KEPT);
    if (before && after) {
      for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (k !== 'updatedAt' && k !== 'pouredFrom' && JSON.stringify(before[k]) !== JSON.stringify(after[k])) keys.add(k);
      }
    }
    const pick = x => (x && typeof x === 'object' ? Object.fromEntries([...keys].filter(k => k in x).map(k => [k, copy(x[k])])) : null);
    return { before: pick(before), after: pick(after) };
  }
  const logged = (lib, kind, before, after, reason, ctx) => { lib.adjustments.push({ id: 'seed_adjustment_' + ctx.uid(), lotId: after.id, at: after.updatedAt, kind, reason: reason || '', ...slim(before, after) }); };
  /** The stock with every line of its log slimmed as new lines are; null when no line is wider than that (as most opens will find). */
  function slimLog(inventory) {
    if (!inventory || typeof inventory !== 'object' || !Array.isArray(inventory.adjustments)) return null;
    let changed = false;
    const adjustments = inventory.adjustments.map(e => {
      if (!e || typeof e !== 'object') return e;
      const was = { before: e.before === undefined ? null : e.before, after: e.after === undefined ? null : e.after }, now = slim(was.before, was.after);
      if (JSON.stringify(now) === JSON.stringify(was)) return e;
      changed = true;
      return { ...e, before: now.before, after: now.after };
    });
    return changed ? { ...inventory, adjustments } : null;
  }
  function findLot(lib, id) {
    const found = lib.lots.filter(l => l && l.id === id && l.deleted !== true);
    if (found.length !== 1) throw new Error('That lot is no longer there.');
    return found[0];
  }
  /** A new lot. input: { key, unit, quantity, about?, status: 'usable' | 'ordered' | 'excluded', year?, supplier?, note?, packSize?, packs?, packLabel?, orderDate?, productCode?, id? } id: where two devices may enter the same lot */
  function addLot(inventory, input, ctx) {
    const lib = readable(inventory), unit = STOCK_UNITS.includes(input.unit) ? input.unit : 'seeds', status = ['usable', 'ordered', 'excluded'].includes(input.status) ? input.status : 'usable';
    if (!/^[vc]:.+/.test(String(input.key || ''))) throw new Error('Choose the variety this seed belongs to.');
    const lot = { quantity: amountOf(input.quantity, unit, 'Quantity'), year: yearOf(input.year === undefined ? ctx.year : input.year), supplier: String(input.supplier || '').trim(), lotNumber: String(input.lotNumber || '').trim(), usable: status === 'usable',
      storageNote: String(input.storageNote || '').trim(), note: String(input.note || '').trim(), key: input.key, unit, status, id: input.id || 'seed_lot_' + ctx.uid(), createdAt: ctx.now, updatedAt: ctx.now, name: ctx.name || '' };
    if (input.about === true) lot.about = true;
    if (status !== 'ordered') lot.reviewedForYear = ctx.year;
    if (input.packSize > 0) { lot.packSize = amountOf(input.packSize, unit, 'A full packet'); lot.packs = Number.isInteger(input.packs) && input.packs > 1 ? input.packs : 1; }
    for (const key of ['packLabel', 'orderDate', 'productCode']) if (input[key]) lot[key] = String(input[key]);
    lib.lots.push(lot); logged(lib, 'add', null, lot, '', ctx);
    return lib;
  }
  /**
   * Change a lot. patch may hold quantity, status, year, lotNumber, storageNote, note, supplier, productCode, germination (a percent). `kind` is the change log's word for the change.
   * about: true says the quantity is an estimate, as a count from a photo is. It stays with the lot while seed is sown from it or comes
   * back, and a count that doesn't say it takes it off.
   */
  function updateLot(inventory, id, patch, kind, ctx, reason) {
    const lib = readable(inventory), before = findLot(lib, id), after = { ...before };
    if ('quantity' in patch) after.quantity = amountOf(patch.quantity, before.unit, 'Quantity');
    if (patch.about === true) after.about = true; else if ('about' in patch || ('quantity' in patch && kind === 'count')) delete after.about;
    if ('year' in patch) after.year = yearOf(patch.year);
    for (const key of ['lotNumber', 'storageNote', 'note', 'supplier', 'productCode']) if (key in patch) after[key] = String(patch[key] || '').trim();
    if ('germination' in patch) { const said = germOf(patch.germination); if (said.percent !== percentOf(before)) after.germination = said; }
    if ('status' in patch) {
      if (!['usable', 'ordered', 'excluded'].includes(patch.status)) throw new Error('Choose on hand, ordered or set aside.');
      after.status = patch.status; after.usable = patch.status === 'usable';
      if (patch.status !== 'ordered') after.reviewedForYear = ctx.year;
    }
    for (const key of ['receivedDate', 'reviewedForYear', 'packs', 'purchasedQuantity', 'purchaseWeightG', 'cost']) if (key in patch) after[key] = patch[key];
    if (JSON.stringify(after) === JSON.stringify(before)) return null;
    after.updatedAt = ctx.now; lib.lots[lib.lots.indexOf(before)] = after; logged(lib, kind || 'details', before, after, reason || '', ctx);
    return lib;
  }
  /** The day a change is made, where the grower is: ctx.today, or the day of ctx.now for a caller that gives none. */
  const dayOfChange = ctx => ctx.today || String(ctx.now).slice(0, 10);
  /** How many packets of a lot on the way can come one by one: its packets where it holds them whole, else 1. */
  const packetsApart = lot => (Number.isInteger(lot.packs) && lot.packs > 1 && lot.packSize > 0 && (lot.unit === 'g' || Number.isInteger(lot.packSize)) && Math.abs(lot.packSize * lot.packs - lot.quantity) < 0.01 ? lot.packs : 1);
  /**
   * An ordered lot arrives: it becomes seed on hand. details.packs: how many of its packets came, where not all did. Those stay the
   * lot, and the rest go on waiting as a lot of their own. The rest is named after the lot, so two devices that both say one of two
   * came write the same two lots, and joined they are still two. It also says which lot it came off and with how much (splitFrom,
   * splitQuantity), so that a join with a device that has not heard of it takes that much off the lot (js/merge.js, setApart).
   */
  function receiveLot(inventory, id, ctx, details = {}) {
    let lib = readable(inventory);
    const lot = findLot(lib, id), packs = packetsApart(lot), came = details.packs === undefined ? packs : details.packs;
    if (lifeOf(lot) !== 'ordered') throw new Error('That lot is not on order.');
    if (!Number.isInteger(came) || came < 1 || came > packs) throw new Error('Choose how many of the packets came.');
    const patch = { status: 'usable', year: details.year === undefined ? lot.year || ctx.year : details.year, lotNumber: details.lotNumber === undefined ? lot.lotNumber : details.lotNumber, receivedDate: dayOfChange(ctx), reviewedForYear: ctx.year };
    if (came < packs) {
      const share = n => { const part = { ...lot, packs: n, quantity: trim6(lot.packSize * n) }; for (const key of ['purchasedQuantity', 'purchaseWeightG', 'cost']) if (lot[key] > 0) part[key] = trim6(lot[key] * n / packs); return part; };
      let restId = `${lot.id}_rest`;
      for (let n = 2; lib.lots.some(l => l && l.id === restId); n++) restId = `${lot.id}_rest${n}`;
      const rest = share(packs - came), kept = { ...lot, quantity: trim6(lot.packSize * came), updatedAt: ctx.now }, at = lib.lots.indexOf(lot);
      rest.quantity = trim6(lot.quantity - kept.quantity);   // what is left and not packets times size, which can be a hair off the lot
      Object.assign(rest, { id: restId, updatedAt: ctx.now, splitFrom: lot.id, splitQuantity: rest.quantity });
      lib.lots.splice(at, 1, kept, rest);
      logged(lib, 'add', null, rest, 'Still on the way.', ctx);
      logged(lib, 'split', lot, kept, '', ctx);
      const bought = share(came);
      for (const key of ['packs', 'purchasedQuantity', 'purchaseWeightG', 'cost']) if (key in bought) patch[key] = bought[key];
    }
    return updateLot(lib, id, patch, 'received', ctx);
  }
  /** Whether a lot that came can still go back on the way: nothing has been done with it since, by the order of its log and by its times, as two devices' clocks can differ. */
  const canGoBack = (inventory, lot) => {
    const log = (inventory && Array.isArray(inventory.adjustments) ? inventory.adjustments : []).filter(e => e && e.lotId === lot.id && e.kind !== 'add' && e.kind !== 'split');   // being ordered, and other packets set apart, came before it, whatever the other device's clock said
    const latest = log.reduce((a, e) => (!a || String(e.at || '') >= String(a.at || '') ? e : a), null);
    return lifeOf(lot) === 'usable' && !!latest && latest.kind === 'received' && log[log.length - 1].kind === 'received';
  };
  /** A lot marked as come that did not: it goes back on the way. */
  function putBack(inventory, id, ctx) {
    const lib = readable(inventory), before = findLot(lib, id), after = { ...before, status: 'ordered', usable: false, updatedAt: ctx.now };
    if (!canGoBack(lib, before)) throw new Error('This packet has been sown from or counted since it came, so it stays on hand.');
    delete after.receivedDate; delete after.reviewedForYear;
    lib.lots[lib.lots.indexOf(before)] = after; logged(lib, 'put-back', before, after, '', ctx);
    return lib;
  }
  function deleteLot(inventory, id, ctx) {
    const lib = readable(inventory), before = findLot(lib, id), after = { ...before, deleted: true, deletedAt: ctx.now, usable: false, updatedAt: ctx.now };
    lib.lots[lib.lots.indexOf(before)] = after; logged(lib, 'delete', before, after, 'Deleted from available stock; previous count and import receipt retained.', ctx);
    return lib;
  }
  /** The lots in a packet as they were bought, for its label and its card: a packet that was itself poured is named by the lots in it. */
  function pouredIn(inventory, lot, seen = new Set()) {
    const lots = inventory && Array.isArray(inventory.lots) ? inventory.lots : [], out = [];
    for (const x of partsOf(lot)) {
      if (seen.has(x.id)) continue;
      seen.add(x.id);
      const part = lots.find(l => l && l.id === x.id);
      if (part) out.push(...(partsOf(part).length ? pouredIn(inventory, part, seen) : [part]));
    }
    return out;
  }
  /**
   * What a packet poured from these lots goes by: the oldest year and the lowest germination known, as an average would need to know how
   * much of each is in it. The supplier and the place it is kept only where all of them have the same.
   */
  function pouredAs(lots) {
    const years = lots.map(l => Number(l.year)).filter(y => y > 0), germs = lots.filter(l => percentOf(l) != null).sort((a, b) => percentOf(a) - percentOf(b)), all = key => { const said = new Set(lots.map(l => String(l[key] || '').trim())); return said.size === 1 ? [...said][0] : ''; };
    return { year: years.length ? Math.min(...years) : null, germination: germs.length ? copy(germs[0].germination) : null, supplier: all('supplier'), storageNote: all('storageNote') };
  }
  const COUNTED_IN = 'Counted as it was poured';
  /**
   * Packets of one variety poured into one. quantity: what is in it now, as the grower says. It is a new lot that names the lots in it; each
   * of them is left at 0 and is no longer drawn from. Nothing but Undo parts them again. Where the grower counts another amount than the lots
   * were said to hold, that is a count of the new packet, with a line of its own in the log: two devices that pour the same lots have each
   * found it, and it is to count once (js/merge.js pouredTwice).
   */
  function pourLots(inventory, ids, quantity, ctx) {
    const lib = readable(inventory), lots = [...new Set(ids)].map(id => findLot(lib, id)), [first] = lots;
    if (lots.length < 2) throw new Error('Choose two packets or more to pour into one.');
    if (lots.some(l => l.key !== first.key || l.unit !== first.unit)) throw new Error('Only packets of one variety, counted alike, can be poured into one.');
    if (lots.some(l => lifeOf(l) !== 'usable' || l.usable !== true || !(Number(l.quantity) > 0))) throw new Error('Only packets on hand with seed in them can be poured into one.');
    const { germination, ...as } = pouredAs(lots), marks = countMarks(lib, countId(lib, ctx.year));
    const lot = { quantity: amountOf(quantity, first.unit, 'In it now'), ...as, ...(germination ? { germination } : {}), lotNumber: '', usable: true, note: '', key: first.key, unit: first.unit, status: 'usable',
      id: 'seed_lot_' + ctx.uid(), createdAt: ctx.now, updatedAt: ctx.now, reviewedForYear: ctx.year, name: ctx.name || first.name || '', pouredFrom: lots.map(l => ({ id: l.id, quantity: Number(l.quantity) })) };
    if (!(lot.quantity > 0)) throw new Error('In it now: enter what is in the packet, more than 0.');
    for (const before of lots) {
      const after = { ...before, quantity: 0, updatedAt: ctx.now };
      lib.lots[lib.lots.indexOf(before)] = after; logged(lib, 'pour', before, after, `Poured into ${lot.id}`, ctx);
    }
    const held = lots.reduce((n, l) => n + Number(l.quantity), 0);
    // the sum of what they were said to hold is no surer than they were; another amount is a count of its own
    if (lots.some(l => l.about === true) && Math.abs(held - lot.quantity) < 1e-6) lot.about = true;
    const full = { ...lot, quantity: lot.unit === 'g' ? trim6(held) : held };
    lib.lots.push(lot); logged(lib, 'pour', null, full, 'Poured from ' + lots.map(l => l.id).join(', '), ctx);
    if (Math.abs(full.quantity - lot.quantity) > 1e-6) logged(lib, 'count', full, lot, COUNTED_IN, ctx);
    // a count in hand that has been through all of them has been through this one
    if (lots.every(l => marks[l.id])) markCounted(lib, lot.id, trim6(lots.reduce((n, l) => n + (marks[l.id].was != null ? Number(marks[l.id].was) || 0 : Number(l.quantity)), 0)), ctx, !lot.year && lots.some(l => marks[l.id].noYear));
    return lib;
  }
  /**
   * Seed that comes back to a lot poured away belongs in the packet it was poured into: there is no other to put it in. It changes the
   * inventory it is given. Where that packet is gone or is counted in another unit, the seed stays on the lot, which is shown again.
   */
  function passOn(lib, id, ctx) {
    for (let n = lib.lots.length; n > 0; n--) {
      const from = lib.lots.find(l => l && l.id === id && l.deleted !== true), q = from ? Number(from.quantity) : 0;
      const into = q > 0 ? lib.lots.find(l => l && l.deleted !== true && l.unit === from.unit && partsOf(l).some(x => x.id === id)) : null;
      if (!into) return lib;
      const left = { ...from, quantity: 0, updatedAt: ctx.now }, sum = (a, b) => (from.unit === 'g' ? trim6(a + b) : a + b);
      const after = { ...into, quantity: sum(Number(into.quantity) || 0, q), updatedAt: ctx.now, pouredFrom: into.pouredFrom.map(x => (x && x.id === id ? { ...x, quantity: sum(Number(x.quantity) || 0, q) } : x)) };
      lib.lots[lib.lots.indexOf(from)] = left; logged(lib, 'pour', from, left, `Poured into ${into.id}`, ctx);
      lib.lots[lib.lots.indexOf(into)] = after; logged(lib, 'pour', into, after, `Poured from ${id}`, ctx);
      id = into.id;
    }
    return lib;
  }
  /** A lot filed under the wrong variety or the wrong unit is refiled, and that is logged as a details change. to: { key?, unit?, name?, reason? } */
  function moveLot(inventory, id, to, ctx) {
    const lib = readable(inventory), before = findLot(lib, id), after = { ...before };
    if (to.key !== undefined) { if (!/^[vc]:.+/.test(String(to.key || ''))) throw new Error('Choose the variety this seed belongs to.'); after.key = to.key; }
    if (to.unit !== undefined) {
      if (!STOCK_UNITS.includes(to.unit)) throw new Error('Choose seeds, grams or plants.');
      after.unit = to.unit;
      if (to.quantity === undefined && after.quantity != null && after.quantity !== '') after.quantity = amountOf(after.quantity, to.unit, 'Quantity');
    }
    // a lot weighed where the plan counts seeds (or the other way round) is turned into the plan's unit by the vendor's seeds per gram
    if (to.quantity !== undefined) after.quantity = amountOf(to.quantity, after.unit, 'Quantity');
    if (to.name) after.name = to.name;
    if (JSON.stringify(after) === JSON.stringify(before)) return null;
    after.updatedAt = ctx.now; lib.lots[lib.lots.indexOf(before)] = after; logged(lib, 'details', before, after, to.reason || '', ctx);
    return lib;
  }
  /**
   * Lots that no row of the list counts: the variety was removed from the library, or the lot is recorded in a unit
   * the list does not use for that variety. Hidden stock makes seed already bought look like seed still to buy.
   * units: Map of 'v:<id>' → the unit that variety's row counts in.
   */
  function unlisted(inventory, plan, units) {
    const all = (plan && plan.varieties) || [], byId = new Map(all.map(v => [v.id, v])), isLive = v => !!v && v.active !== false && !v.deleted, out = [];
    for (const lot of inventory && Array.isArray(inventory.lots) ? inventory.lots : []) {
      if (!lot || typeof lot !== 'object' || lot.deleted === true || !/^v:/.test(String(lot.key || '')) || !STOCK_UNITS.includes(lot.unit)) continue;
      const life = lifeOf(lot);
      if ((life !== 'ordered' && !(life === 'usable' && lot.usable === true)) || !(Number(lot.quantity) > 0)) continue;
      // a variety may be counted in more than one unit (seed for one planting, plants bought in for another): units holds a list then
      const v = byId.get(lot.key.slice(2));
      const said = units.get(lot.key);
      const list = (Array.isArray(said) ? said : said ? [said] : []).map(stockUnit);
      const unit = list[0];
      if (isLive(v)) { if (unit && !list.includes(lot.unit)) out.push({ lot, life, why: 'unit', variety: v, unit }); continue; }
      const same = v ? all.filter(x => isLive(x) && varietyKey(x.name) === varietyKey(v.name)) : [];
      out.push({ lot, life, why: 'removed', variety: v || null, twin: same.find(x => x.cropId === v.cropId) || (same.length === 1 ? same[0] : null) });
    }
    return out;
  }
  /**
   * Set what is on hand for a variety in one step, from the list. With no lot on hand it makes one; with one it
   * recounts it; with several it cannot know which was meant, and says so.
   */
  function setOnHand(inventory, key, unit, quantity, ctx) {
    const su = stockUnit(unit);
    const held = lotsFor(inventory, key).filter(l => l.unit === su && l.life === 'usable' && l.usable === true);
    if (held.length > 1) throw new Error('This variety has several lots on hand. Count each one in the panel beside the list.');
    if (!held.length) return addLot(inventory, { key, unit: su, quantity, status: 'usable' }, ctx);
    return updateLot(inventory, held[0].id, { quantity, reviewedForYear: ctx.year }, 'count', ctx);
  }

  /**
   * A seed lot from one line: vendor, variety, year, amount.
   * input: { varietyId } for a variety in the library, or { name, cropId } for one that is not yet; vendor, year, quantity,
   * unit ('seeds' | 'g' | 'plants'), status ('usable' | 'ordered'). A new name that is already in the library under that crop
   * is that variety, not a second one. Returns { inventory, variety, added, lot, unit }: `added` is the new variety record, or null.
   * Throws in words when a field is wrong; nothing is changed then.
   */
  function quickLot(plan, inventory, input, ctx) {
    const all = (plan && plan.varieties) || [], isLive = v => !!v && v.active !== false && !v.deleted, vendor = String(input.vendor || '').trim();
    let variety = input.varietyId ? all.find(v => v.id === input.varietyId && isLive(v)) : null, added = null;
    if (input.varietyId && !variety) throw new Error('That variety is no longer in the library. Choose it again.');
    if (!variety) {
      const name = String(input.name || '').trim(), cropId = String(input.cropId || '');
      if (!name) throw new Error('Variety: type its name, and choose it from the list if it is there.');
      if (!cropId) throw new Error(`${name} is not in the library yet. Choose its crop and it is added with the lot.`);
      variety = all.find(v => isLive(v) && v.cropId === cropId && varietyKey(v.name) === varietyKey(name)) || null;
      if (!variety) { added = apply({ id: 'v_named_' + ctx.uid(), cropId }, fields(null, { name, cropId, supplier: vendor }, {})); variety = added; }
    }
    const unit = STOCK_UNITS.includes(input.unit) ? input.unit : 'seeds', word = unit === 'g' ? 'grams' : unit;
    if (input.quantity == null || String(input.quantity).trim() === '') throw new Error(`How many ${word}? Enter the amount.`);
    const quantity = amountOf(input.quantity, unit, 'Amount');
    if (!(quantity > 0)) throw new Error(`How many ${word}? Enter an amount above 0.`);
    const status = input.status === 'ordered' ? 'ordered' : 'usable';
    const next = addLot(inventory, { key: 'v:' + variety.id, unit, quantity, status, year: input.year == null ? '' : input.year, supplier: vendor || variety.supplier || '', lotNumber: input.lotNumber || '', storageNote: input.storageNote || '' }, { ...ctx, name: variety.name });
    return { inventory: next, variety, added, lot: next.lots[next.lots.length - 1], unit };
  }

  // ───────────────────────────── the sizes a vendor sells ─────────────────────────────
  // A packet is whatever its vendor says it is: 15 tomato seeds from one, 500 arugula seeds from another, and most seed
  // is not bought by the packet at all. Each variety carries the size list read from its vendor's page (supplierPacks).
  // What covers a shortfall is worked out from that list and from nothing else.
  const OZ_G = 28.349523125, LB_G = 453.59237;
  const grouped = n => Number(n).toLocaleString('en-US');
  const money = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const perGram = v => (!v ? null : v.seedsPerG > 0 ? +v.seedsPerG : v.seedsPerOz > 0 ? v.seedsPerOz / OZ_G : v.seedsPerLb > 0 ? v.seedsPerLb / LB_G : null);
  const plainNumber = text => { const s = String(text).replace(/,/g, '').trim(), f = s.match(/^(\d+)\s*\/\s*(\d+)$/); return f ? (+f[2] ? +f[1] / +f[2] : NaN) : Number(s); };
  const WEIGHT = /^(\d+\s*\/\s*\d+|\d[\d,]*(?:\.\d+)?)\s*(ounces?|oz|pounds?|lbs?|kg|grams?|g)\b/i;
  const isPacket = label => /^(packet|pkt)$/i.test(String(label || '').trim());
  /** What a size label says: { seeds } for a count, { grams } for a weight, {} when it names no size (a product code, "Listed offer"). */
  function sizeOf(label) {
    const text = String(label || '').trim();
    let m = text.match(/(?:^|[\s/·])(\d[\d,]*)\s*\+?\s*seeds?\b(?!\s*(?:\/|per\b))/i);   // "250 Seeds", "10+ Seeds", "100 seeds · treated"
    if (m) return { seeds: plainNumber(m[1]) };
    m = text.match(/^(\d[\d,]*(?:\.\d+)?)\s*M$/);                                           // the trade's thousand: "5 M"
    if (m) return { seeds: Math.round(plainNumber(m[1]) * 1000) };
    m = text.match(/-(\d+)(K?)SDS?$/i);                                                     // a coded size: "…-50SD", "…-1KSD"
    if (m) return { seeds: +m[1] * (m[2] ? 1000 : 1) };
    m = text.match(WEIGHT);                                                                 // "1/4 Pound", "1 Oz", "28g($)"
    if (m) { const n = plainNumber(m[1]), u = m[2].toLowerCase(), g = /^o/.test(u) ? n * OZ_G : /^[pl]/.test(u) ? n * LB_G : u === 'kg' ? n * 1000 : n; return Number.isFinite(g) && g > 0 ? { grams: g } : {}; }
    return {};
  }
  function sizeText(pack) {
    if (pack.stated === 'weight') {
      const m = pack.label.match(WEIGHT), u = m ? m[2].toLowerCase() : 'g';
      return m ? `${m[1].replace(/\s+/g, '')} ${/^o/.test(u) ? 'oz' : /^[pl]/.test(u) ? 'lb' : u === 'kg' ? 'kg' : 'g'}` : `${grouped(Math.round(pack.grams * 10) / 10)} g`;
    }
    return isPacket(pack.label) ? `packet of ${grouped(pack.seeds)}` : `${grouped(pack.seeds)} seeds`;
  }
  /** The longest run of sizes, smallest first, in which every larger size costs more: the ones outside it were misread. */
  function consistent(list, dim) {
    const rows = list.filter(p => p.price != null && p[dim] > 0).sort((a, b) => a[dim] - b[dim] || a.price - b.price), n = rows.length, len = new Array(n).fill(1), prev = new Array(n).fill(-1);
    let end = -1;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < i; j++) if ((rows[j][dim] === rows[i][dim] || rows[j].price < rows[i].price) && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; }
      if (end < 0 || len[i] > len[end]) end = i;
    }
    const keep = new Set();
    for (let i = end; i >= 0; i = prev[i]) keep.add(rows[i]);
    return rows.filter(p => !keep.has(p));
  }
  /**
   * The sizes a vendor sells one variety in: { list, notes, unsized, own }.
   * list: [{ label, text, price, seeds, grams, worked, stated }] smallest first. `seeds` and `grams` are what the vendor
   * states, or are worked out from one another with the page's own seeds per ounce, pound or gram (worked: 'seeds' or
   * 'grams'), so a quarter pound can be weighed against a count of seeds. Entries that name no size are left out.
   * notes: what was set right or left out, in words. `given`: a list kept beside the plan for a variety with none of its own.
   */
  function packs(v, given) {
    const own = v && [v.supplierPacks, v.prices].find(l => Array.isArray(l) && l.length), raw = own || (Array.isArray(given) ? given : []);
    const rate = perGram(v), notes = [], seen = new Set(), unsized = [];
    let list = [];
    for (const p of raw) {
      if (!p || typeof p !== 'object') continue;
      const currency = String(p.currency || '').toUpperCase();
      if (currency && currency !== 'USD' && currency !== '$') continue;
      const label = String(p.label || '').trim(), said = sizeOf(label), price = p.price == null || p.price === '' || !(Number(p.price) > 0) ? null : Number(p.price);
      let seeds = Number.isSafeInteger(p.seeds) && p.seeds > 0 ? p.seeds : said.seeds > 0 ? said.seeds : null, grams = Number(p.grams) > 0 ? Number(p.grams) : said.grams || null, worked = '';
      if (!seeds && !grams && isPacket(label) && v && v.seedsPerPacket > 0) seeds = Math.round(v.seedsPerPacket);
      if (!seeds && !grams) { if (isPacket(label) && price != null) unsized.push({ label, price }); continue; }
      const stated = seeds ? 'count' : 'weight';
      if (!seeds && rate) { seeds = Math.round(grams * rate); worked = 'seeds'; } else if (!grams && rate) { grams = seeds / rate; worked = 'grams'; }
      const key = `${stated === 'count' ? seeds : grams + 'g'}|${price}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ label, price, seeds: seeds || null, grams: grams || null, worked, stated });
    }
    // A size that holds more seed for less money than a smaller one was misread. Where its count is the page's seeds per
    // pound, ounce or gram, the reader took that figure for the packet's size, and the packet is put back.
    for (const dim of ['seeds', 'grams']) {
      const pool = dim === 'seeds' ? list : list.filter(p => !p.seeds);
      for (const bad of consistent(pool, dim)) {
        list = list.filter(p => p !== bad);
        const density = dim === 'seeds' && v && [['pound', v.seedsPerLb], ['ounce', v.seedsPerOz], ['gram', v.seedsPerG]].find(([, d]) => d > 0 && Math.round(d) === bad.seeds);
        const packet = v && v.seedsPerPacket > 0 ? Math.round(v.seedsPerPacket) : 0;
        if (density && packet && !list.some(p => p.seeds === packet) && list.every(p => p.price == null || !p.seeds || (p.seeds < packet ? p.price < bad.price : p.price > bad.price))) {
          list.push({ label: 'Packet', price: bad.price, seeds: packet, grams: rate ? packet / rate : null, worked: rate ? 'grams' : '', stated: 'count', repaired: true });
          notes.push(`“${bad.label}” at ${money(bad.price)} is the page’s seeds per ${density[0]}, read as a size. It is counted as the packet of ${grouped(packet)}.`);
        } else notes.push(`“${bad.label}” at ${money(bad.price)} is left out: it would hold more seed than a smaller size for less money, so the page was misread.`);
      }
    }
    for (const p of list) p.text = sizeText(p);
    list.sort((a, b) => (a.seeds || Infinity) - (b.seeds || Infinity) || (a.grams || 0) - (b.grams || 0) || (a.price || 0) - (b.price || 0));
    // a packet whose page gives no count cannot be weighed against the other sizes; it is named, not guessed at
    return { list, notes, unsized, own: !!own };
  }
  /**
   * The cheapest way to cover an amount from a vendor's sizes: least cost, and of equal costs the one with least left
   * over. unit: 'seeds' or 'g'.
   * Returns { items: [{ n, pack }], total, cost } or null when no size can be counted in that unit. A list with no
   * prices is covered with the least left over.
   */
  function cover(amount, list, unit) {
    const dim = unit === 'g' ? 'grams' : 'seeds';
    const target = Number(amount);
    if (!(target > 0) || target > Number.MAX_SAFE_INTEGER) return null;
    const usable = (list || []).filter(p => Number.isFinite(p[dim]) && p[dim] > 0);
    const priced = usable.filter(p => p.price > 0);
    const sizes = (priced.length ? priced : usable).sort((a, b) => b[dim] - a[dim]);
    if (!sizes.length) return null;

    // Six 1.2 g packs cover 7.2 g. Use integer units only if every original quantity round-trips exactly.
    let scale = 1;
    if (unit === 'g') {
      const weights = [target, ...sizes.map(p => p.grams)];
      for (let factor = 1; factor <= 1e15; factor *= 10) {
        if (weights.every(g => Number.isSafeInteger(Math.round(g * factor)) && Math.round(g * factor) / factor === g)) {
          scale = factor;
          break;
        }
      }
    }
    const unitsOf = value => scale === 1 ? value : Math.round(value * scale);
    const need = unitsOf(target);
    const sizeOfPack = pack => unitsOf(pack[dim]);
    // When a converted weight cannot use integer units, two equivalent sums can differ by a floating-point step.
    const atTarget = value => unit === 'g' && scale === 1 && Math.abs(value - need) <= Number.EPSILON * need ? need : value;
    // Check the product as well as the quotient. Dividing an exact multiple can land just above an integer.
    function toFinish(total, size) {
      const n = Math.floor((need - total) / size);
      return atTarget(total + n * size) >= need ? n : n + 1;
    }
    const better = (cost, total, count, current) => !current || cost < current.cost - 0.00001 ||
      (Math.abs(cost - current.cost) < 0.00001 && (total < current.total ||
        (!priced.length && total === current.total && count < current.count)));
    let best = null;
    function offer(items) {
      const total = atTarget(items.reduce((sum, i) => sum + i.n * sizeOfPack(i.pack), 0));
      if (total < need || !Number.isFinite(total)) return;
      const cost = priced.length ? items.reduce((sum, i) => sum + i.n * i.pack.price, 0) : 0;
      const count = items.reduce((sum, i) => sum + i.n, 0);
      if (better(cost, total, count, best)) best = { items, total, cost, count };
    }
    for (const pack of sizes) offer([{ n: toFinish(0, sizeOfPack(pack)), pack }]);

    const searchLimit = 250000;
    if (sizes.length > 1) {
      // Only index by a common step that divides the actual sizes. Never round a pack to make it fit the table.
      const gcd = (a, b) => b ? gcd(b, a % b) : a;
      const step = sizes.reduce((g, p) => gcd(g, sizeOfPack(p)), 0);
      const goal = toFinish(0, step);
      if (goal <= searchLimit) {
        const orders = new Array(goal + 1);
        orders[0] = { cost: 0, total: 0, count: 0 };
        for (let q = 0; q < goal; q++) {
          const order = orders[q];
          if (!order) continue;
          for (const pack of sizes) {
            const units = q + sizeOfPack(pack) / step;
            const next = Math.min(goal, units);
            const total = atTarget(units * step);
            const cost = order.cost + (priced.length ? pack.price : 0);
            const count = order.count + 1;
            if (better(cost, total, count, orders[next])) orders[next] = { cost, total, count, pack, previous: q };
          }
        }
        const counts = new Map();
        for (let q = goal; q > 0; q = orders[q].previous) {
          const pack = orders[q].pack;
          counts.set(pack, (counts.get(pack) || 0) + 1);
        }
        offer(sizes.filter(pack => counts.has(pack)).map(pack => ({ n: counts.get(pack), pack })));
      } else {
        // Mixed metric and ounce packs can have a tiny common step. Work in whole packs instead.
        let remaining = searchLimit;
        const items = [];
        const rates = [];
        for (let i = sizes.length - 1; i >= 0; i--) {
          rates[i] = Math.min(rates[i + 1] ?? Infinity, sizes[i].price / sizeOfPack(sizes[i]));
        }
        function mix(index, total, cost, count) {
          const pack = sizes[index];
          const n = toFinish(total, sizeOfPack(pack));
          // Even buying the rest at the best unit price, or in the largest remaining packs, must be able to help.
          if (priced.length && best && cost + (need - total) * rates[index] > best.cost + 0.00001) return;
          if (!priced.length && best && best.total === need && count + n >= best.count) return;
          if (n > 0 && items.length) offer([...items, { n, pack }]);
          if (index + 1 === sizes.length) return;
          const limit = priced.length && best ? Math.min(n - 1, Math.floor((best.cost - cost + 0.00001) / pack.price)) : n - 1;
          for (let k = limit; k >= 0 && remaining > 0; k--) {
            const nextCost = cost + (priced.length ? k * pack.price : 0);
            remaining--;
            if (k) items.push({ n: k, pack });
            mix(index + 1, total + k * sizeOfPack(pack), nextCost, count + k);
            if (k) items.pop();
          }
        }
        mix(0, 0, 0, 0);
      }
    }
    if (!best) return null;
    return { items: best.items, total: best.total / scale, cost: priced.length ? best.cost : null };
  }
  /**
   * What covers a shortfall of one variety, in its vendor's own sizes: { how: 'sizes', text, items, total, cost, sizes }
   * with text such as "1 × 250 seeds". Otherwise the nearest thing known, and `how` says which: 'unsized' when no sized
   * pack covers the amount and the vendor's packet gives no count; 'packet' or 'weight' when the size list is not on
   * file and only the page's packet size or seeds per ounce is. Null when nothing is known.
   */
  function toCover(amount, unit, v, given) {
    if (!v || !(amount > 0)) return null;
    // plants and bulbs are bought by the supplier's lot (a tray of plugs, bulbs by the 25), said on the variety (buyLot)
    if (unit !== 'seeds' && unit !== 'g') return lotsOf(amount, unit, v);
    const sizes = packs(v, given);
    const best = cover(amount, sizes.list, unit);
    if (best) return { ...best, how: 'sizes', sizes, text: best.items.map(i => `${grouped(i.n)} × ${i.pack.text}`).join(' + ') };
    const packet = sizes.unsized.slice().sort((a, b) => a.price - b.price)[0];
    if (unit === 'seeds' && packet) return { how: 'unsized', sizes, items: [], total: null, cost: null, packet, text: 'packet, count not given' };
    if (unit !== 'seeds') return null;
    if (v.seedsPerPacket > 0) { const n = Math.ceil(amount / v.seedsPerPacket); return { how: 'packet', sizes, items: [], total: n * v.seedsPerPacket, cost: null, text: `${grouped(n)} × packet of ${grouped(v.seedsPerPacket)}` }; }
    const weight = measures(amount, v).weight;
    return weight ? { how: 'weight', sizes, items: [], total: amount, cost: null, text: weight } : null;
  }

  /** So many packets of one size that cover an amount, as toCover gives them. pack: one of packs().list, or { seeds } for a size typed or chosen where none is on file. */
  function coverBy(amount, unit, pack) {
    const size = unit === 'g' ? pack.grams : pack.seeds;
    if (!(amount > 0) || !(size > 0)) return null;
    const n = Math.max(1, Math.ceil(amount / size - 1e-9)), of = pack.text ? pack : { ...pack, text: unit === 'g' ? `${grouped(size)} g` : `${grouped(size)} seeds` };
    return { how: 'sizes', items: [{ n, pack: of }], total: trim6(n * size), cost: of.price > 0 ? n * of.price : null, text: `${grouped(n)} × ${of.text}` };
  }

  /**
   * Bought in by the lot: so many lots of the variety's buyLot that cover an amount. { how: 'lots', items, total, cost, lot, text }
   * such as "2 × 50 plants", or null when no lot is on file.
   */
  function lotsOf(amount, unit, v) {
    const lot = Number(v && v.buyLot);
    if (!(Number.isSafeInteger(lot) && lot > 0) || !(amount > 0)) return null;
    const n = Math.ceil(amount / lot - 1e-9);
    return { how: 'lots', items: [], total: n * lot, cost: null, lot, text: `${grouped(n)} × ${grouped(lot)} ${UNIT_WORD[unit] || unit}` };
  }

  // ───────────────────────────── the order sheet ─────────────────────────────
  // Seed is ordered from October on and then through the season, so the sheet is not a yearly document: it is what is short
  // on the day it is opened, by supplier, in that supplier's own sizes. A line can be bought in another amount than its
  // shortfall, and a variety that is not short can be added (a top-up after a sowing that failed).
  const supplierOf = v => String((v && (v.supplier || v.catalogSupplier || (v.source === 'Farm entry' ? '' : v.source))) || '').trim();
  /**
   * Who a row is bought from. Seed, from the variety's supplier. Plants or bulbs, from whom the variety says they are bought
   * (buyFrom); failing that, from its supplier when the crop itself is planted from plants or bulbs, and from no one named when
   * plugs of a crop otherwise sown are bought in: a seed house is not where plugs come from.
   */
  function boughtFrom(r) {
    const v = r.variety, own = String((v && v.buyFrom) || '').trim();
    if (r.unit === 'seeds' || r.unit === 'g') return supplierOf(v);
    if (own) return own;
    const c = r.crop, crop = c ? c.plantingMaterial || (c.material === 'bulb' ? 'bulb' : 'seed') : 'seed';
    return crop === 'seed' ? '' : supplierOf(v);
  }
  /**
   * rows: the rows of required(), each with `short` worked out (what is still to sow, less seed on hand and on order).
   * coverFor(amount, unit, variety) names the sizes that cover an amount (toCover). amounts: { [row.key]: amount to buy instead }.
   * Returns { groups: [{ key, name, lines, cost, unpriced }], lines, cost, unpriced, loose }: `loose` are rows with no variety
   * chosen, which no supplier can be asked for by name.
   */
  function orderSheet(rows, coverFor, amounts = {}) {
    const groups = new Map(), loose = [], names = (a, b) => String(a || '').localeCompare(String(b || ''));
    for (const r of rows || []) {
      const asked = amounts[r.key], set = asked != null && asked !== '' && Number.isFinite(+asked) && +asked >= 0, amount = set ? +asked : r.short;
      if (!(amount > 0)) continue;
      if (!r.variety) { loose.push({ key: r.key, row: r, crop: r.crop, unit: r.unit, amount }); continue; }
      const v = r.variety, name = boughtFrom(r), key = name ? supplierKey(name) || norm(name) : '';
      const cover = coverFor(amount, r.unit, v), sized = !!cover && ['sizes', 'lots', 'packet'].includes(cover.how);
      // a product code is the supplier's own: plugs bought from a grower are not ordered by the seed house's code
      const house = r.unit === 'seeds' || r.unit === 'g' || name === supplierOf(v);
      const line = { key: r.key, row: r, variety: v, crop: r.crop, sku: house ? v.sku || '' : '', unit: r.unit, amount, short: r.short || 0, set: set && +asked !== r.short, cover,
        buy: sized && cover.total != null ? cover.total : amount, text: cover ? cover.text : '', sized, cost: cover && cover.cost != null ? cover.cost : null };
      let g = groups.get(key);
      if (!g) groups.set(key, g = { key, name: name || 'No supplier named', lines: [], cost: 0, unpriced: 0 });
      else if (name && /\./.test(g.name) && !/\./.test(name)) g.name = name;   // "Fedco Seeds" reads better than "fedcoseeds.com"
      g.lines.push(line);
      if (line.cost != null) g.cost += line.cost; else g.unpriced++;
    }
    const list = [...groups.values()].sort((a, b) => (a.key ? 0 : 1) - (b.key ? 0 : 1) || names(a.name, b.name));
    for (const g of list) g.lines.sort((a, b) => names(a.crop && a.crop.name, b.crop && b.crop.name) || names(a.variety.name, b.variety.name));
    return { groups: list, lines: list.reduce((n, g) => n + g.lines.length, 0), cost: list.reduce((n, g) => n + g.cost, 0), unpriced: list.reduce((n, g) => n + g.unpriced, 0), loose };
  }
  /** What one line of the sheet brings, as new lots: one for each size of packet, or the amount alone where no size is known. */
  function lotsOfLine(line) {
    const c = line.cover, grams = line.unit === 'g', round = n => (grams ? Math.round(n * 100) / 100 : Math.ceil(n - 1e-9));
    const of = (n, size, packLabel) => ({ quantity: round(n * round(size)), packSize: round(size), packs: n, ...(packLabel ? { packLabel } : {}) });
    if (line.sized && c.how === 'sizes') return c.items.map(i => of(i.n, grams ? i.pack.grams : i.pack.seeds, i.pack.text));
    if (line.sized && c.how === 'lots') return [of(Math.round(c.total / c.lot), c.lot)];
    if (line.sized) return [of(Math.round(c.total / line.variety.seedsPerPacket), line.variety.seedsPerPacket)];
    return [{ quantity: grams ? Math.round(line.buy * 10) / 10 : Math.ceil(line.buy) }];
  }
  /** Lines of the sheet marked as ordered: they are on the way, each packet size a lot, and stop counting as short. supplier: '' where none is named. */
  function orderLines(inventory, lines, supplier, ctx) {
    return lines.reduce((lib, line) => lotsOfLine(line).reduce((l, lot) => addLot(l, { ...lot, key: line.row.stockKey, unit: line.row.stockUnit, status: 'ordered', supplier, year: +dayOfChange(ctx).slice(0, 4), orderDate: dayOfChange(ctx) }, { ...ctx, name: line.variety.name }), lib), inventory);
  }
  /** The day a lot was ordered, 'YYYY-MM-DD': the date its order gives (an imported one is written 11/5/26), else the day it was entered. */
  function orderedOn(lot) {
    const said = String(lot.orderDate || ''), us = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(said);
    if (/^\d{4}-\d{2}-\d{2}/.test(said)) return said.slice(0, 10);
    if (us) return `${us[3].length === 2 ? '20' + us[3] : us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`;
    const at = new Date(lot.createdAt || NaN), two = n => String(n).padStart(2, '0');
    return Number.isNaN(+at) ? '' : `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  }
  /**
   * What is on the way, by order: [{ key, supplier, number, date, lots: [{ lot, came, back }], waiting }], the oldest order first. An order is
   * one supplier's of one day, or of one order number. It stands until all of it came and that day is over; what came of it stays
   * in its place, ticked. back: a second press can put it on the way again.
   */
  function onTheWay(inventory, today) {
    const groups = new Map();
    for (const lot of inventory && Array.isArray(inventory.lots) ? inventory.lots : []) {
      if (!lot || typeof lot !== 'object' || lot.deleted === true) continue;
      const waits = lifeOf(lot) === 'ordered', came = !waits && lifeOf(lot) === 'usable' && !!lot.receivedDate;
      if (!waits && !came) continue;
      const date = orderedOn(lot), number = String(lot.orderNumber || ''), supplier = String(lot.supplier || '').trim(), key = [supplierKey(supplier) || norm(supplier), number || date].join('|');
      if (!groups.has(key)) groups.set(key, { key, supplier, number, date, lots: [], waiting: 0 });
      const g = groups.get(key);
      g.lots.push({ lot, came, back: came && canGoBack(inventory, lot) }); if (waits) g.waiting++;
    }
    return [...groups.values()].filter(g => g.waiting || g.lots.some(x => x.lot.receivedDate === today)).sort((a, b) => a.date.localeCompare(b.date) || a.supplier.localeCompare(b.supplier));
  }
  const qty = (n, unit) => `${Number(n).toLocaleString('en-US', { maximumFractionDigits: unit === 'g' ? 1 : 0 })} ${UNIT_WORD[unit] === 'seeds' ? 'seeds' : unit === 'g' ? 'g' : UNIT_WORD[unit] || unit}`;
  /** The sheet as plain text, to paste into an order form or an email, or to print. info: { farm, year, date, notes: [] }. */
  function orderText(sheet, info = {}) {
    const lines = [`${info.farm || 'Farm'}: seed to order${info.date ? ', ' + info.date : ''}`, `What the ${info.year || ''} plan still has to sow, less seed on hand and on order.`.replace('  ', ' ')];
    for (const g of sheet.groups) {
      lines.push('', `${g.name} · ${g.lines.length} line${g.lines.length === 1 ? '' : 's'}${g.cost > 0 ? ' · ' + money(g.cost) : ''}${g.unpriced ? ` · ${g.unpriced} with no price on file` : ''}`);
      for (const l of g.lines) lines.push(`  ${l.crop ? l.crop.name + ' · ' : ''}${l.variety.name}${l.sku ? ' (' + l.sku + ')' : ''}: ${qty(l.amount, l.unit)}${l.text ? ' · ' + l.text : ' · size not on file'}${l.cost != null ? ' · ' + money(l.cost) : ''}`);
    }
    if (sheet.loose.length) { lines.push('', 'No variety chosen (nothing to order by name)'); for (const l of sheet.loose) lines.push(`  ${l.crop ? l.crop.name : 'Crop'}: ${qty(l.amount, l.unit)}`); }
    lines.push('', sheet.lines ? `Total: ${money(sheet.cost)} for ${sheet.lines - sheet.unpriced} of ${sheet.lines} line${sheet.lines === 1 ? '' : 's'}${sheet.unpriced ? `; ${sheet.unpriced} with no price on file ${sheet.unpriced === 1 ? 'is' : 'are'} not in it` : ''}.` : 'Nothing is short.');
    for (const n of info.notes || []) lines.push(n);
    return lines.join('\n');
  }
  function orderCsv(sheet) {
    const cell = x => { let t = x == null ? '' : String(x); if (/^\s*[=+\-@]/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const out = [['Supplier', 'Crop', 'Variety', 'Product code', 'To buy', 'Unit', 'Vendor size', 'Cost', 'Short', 'On hand', 'Ordered', 'Still to sow', 'First sowing']];
    const d2s = d => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
    for (const g of sheet.groups) for (const l of g.lines) out.push([g.name, l.crop ? l.crop.name : '', l.variety.name, l.sku, Math.round(l.amount * 10) / 10, l.unit, l.text, l.cost != null ? l.cost.toFixed(2) : '', l.short, l.row.onHand || 0, l.row.onOrder || 0, Math.round((l.row.toSow || 0) * 10) / 10, d2s(l.row.first)]);
    for (const l of sheet.loose) out.push(['', l.crop ? l.crop.name : '', '(no variety chosen)', '', Math.round(l.amount * 10) / 10, l.unit, '', '', l.amount, l.row.onHand || 0, l.row.onOrder || 0, Math.round((l.row.toSow || 0) * 10) / 10, d2s(l.row.first)]);
    return out.map(r => r.map(cell).join(',')).join('\r\n');
  }

  // ───────────────────────────── sowing draws stock down ─────────────────────────────
  // A planned sowing never touches stock. Recording that it happened does: the planting gets its actual date, and the
  // seed it used comes off the lots on hand. The records are the planting's done, workflow.history and workflow.seedUse,
  // and a "use" entry in the lot's change log.
  // Work that can only follow the sowing: once any of it is recorded, the seed is no longer counted as still to sow.
  // (Potting up, hardening off and moving out are recorded since the Week view.)
  const SOWN_KINDS = ['sow', 'potup', 'harden', 'field', 'move', 'harvest', 'flip'];
  const realDay = s => { if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d = new Date(s + 'T12:00:00Z'); return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s; };
  const YEAR_DAYS = 365;
  /** A day recorded a year or more before the day it was planned is almost always the wrong year typed: said, and not recorded. */
  function yearAway(date, planned) {
    const [y, m, dd] = date.split('-').map(Number), d = new Date(y, m - 1, dd), when = planned instanceof Date ? planned : null;
    if (!when || Number.isNaN(+when) || Math.round((new Date(when.getFullYear(), when.getMonth(), when.getDate()) - d) / 864e5) < YEAR_DAYS) return '';
    const pad = n => String(n).padStart(2, '0'), iso = `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
    return `That is a year or more before it was planned (${iso}). Check the year.`;
  }
  const doneDate = (p, kind) => { const v = p && p.done && typeof p.done === 'object' ? p.done[kind] : null; return realDay(v) ? v : null; };
  const DONE_ORDER = [['sow', 'potup'], ['sow', 'harden'], ['sow', 'field'], ['potup', 'harden'], ['potup', 'field'], ['harden', 'field'], ['amend', 'field'], ['field', 'move'], ['field', 'sidedress'], ['field', 'harvest'],
    ...['sow', 'potup', 'harden', 'amend', 'field', 'move', 'sidedress', 'harvest', 'care'].map(k => [k, 'flip'])];
  // The one order no record is held to (#782): a potting up put off, against the hardening off or planting after it. What really
  // happened is recorded, here, by js/week.js and where two devices' records meet (js/merge.js). `plantings`: the records at hand.
  const unheld = (first, second, ...plantings) => first === 'potup' && (second === 'harden' || second === 'field') && plantings.some(p => {
    const put = p && p.tasks && p.tasks.delay && p.tasks.delay.potup;
    return !!put && realDay(put.from) && realDay(put.to);
  });
  const DONE_WORD = { sow: 'sowing', potup: 'potting up', harden: 'hardening off', amend: 'amending', field: 'planting', move: 'moving out', sidedress: 'side-dressing', harvest: 'harvest', care: 'care', flip: 'clearing' };
  const trim6 = n => Math.round(n * 1e6) / 1e6;
  const listOf = (flow, key) => { const x = flow[key]; if (x != null && !Array.isArray(x)) throw new Error('The saved work history of this planting cannot be read. It is kept as it is; nothing was changed.'); return x || []; };
  /**
   * What sowing one planting uses, and where it stands; null when it needs nothing (an established planting).
   * kind is the work that uses the seed: 'sow' in the nursery or on a bench, 'field' when it goes straight into the ground.
   * unit is the unit its row is counted in; stockUnit the unit its lots are kept in.
   * part is the seed already in of a sowing stopped part-way, and begun the day that was first done; `estimate` is what it still takes.
   */
  function sowing(engine, p) {
    const r = engine.calc(p);
    if (!r || p.established === true) return null;
    const c = r.c, saved = engine.variety(p.varietyId), v = saved && saved.cropId === p.cropId ? saved : null;
    const material = materialOf(engine, p, r);
    const unit = r.rack ? liveUnit(engine, c) : material === 'seed' ? 'seeds' : material + 's', stock = stockUnit(unit);
    const kind = material === 'seed' && (r.rack || r.plannedSow) ? 'sow' : 'field';
    const amount = needOf(r, unit) || 0;
    const flow = p.workflow && typeof p.workflow === 'object' ? p.workflow : {}, uses = Array.isArray(flow.seedUse) ? flow.seedUse : [];
    const parts = kind === 'sow' && engine.partsSown ? engine.partsSown(p) : [], part = trim6(parts.reduce((n, x) => n + (Number(x.sown) || 0), 0));
    // the parts are read from the history, which a helper's phone has: the seed drawn for them is not sent to it (js/crewcopy.js)
    const prior = part + uses.reduce((n, u) => n + (u && !isAgain(u) && !isPart(u) && u.unit === stock && Number(u.quantity) > 0 ? Number(u.quantity) : 0), 0);
    const failed = !!(engine.failedOn && engine.failedOn(p));   // marked failed: nothing more is sown for it
    return { kind, unit, stockUnit: stock, key: v ? 'v:' + v.id : 'c:' + p.cropId, variety: v, crop: c, amount, prior, part, begun: parts.length ? parts[0].date : null, failed, estimate: failed ? 0 : Math.max(0, stock === 'g' ? trim6(amount - prior) : Math.ceil(amount - prior - 1e-9)),
      planned: kind === 'sow' && !r.rack ? r.plannedSow : r.planned, done: doneDate(p, kind), sown: SOWN_KINDS.some(k => doneDate(p, k)) || !!engine.harvestedOn(p), uses, r };
  }
  /** How many days ahead a sowing's short seed is said on its card. */
  const SHORT_WITHIN = 28;
  /**
   * Is there seed for one sowing? Usable seed on hand, less what the open sowings of the same seed that come before it take,
   * against what this one needs, in the unit its lots are kept in. Said only for a sowing due within SHORT_WITHIN days of
   * options.today ('YYYY-MM-DD') or late. Null where nothing is short, nothing is due, the planting is already sown, failed or
   * bought in as plants, or the farm keeps no seed lots at all.
   */
  function shortFor(engine, inventory, p, options = {}) {
    const s = sowing(engine, p), today = realDay(options.today) ? options.today : isoOf(new Date());
    if (!s || s.failed || s.sown || s.unit === 'plants' || !s.planned || !(s.estimate > 0)) return null;
    if (!(inventory && Array.isArray(inventory.lots) && inventory.lots.some(l => l && l.deleted !== true))) return null;
    const last = new Date(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10) + SHORT_WITHIN);
    if (isoOf(s.planned) > isoOf(last)) return null;
    const row = required(engine, { today, inventory }).rows.find(x => x.key === s.key + '|' + s.unit);
    const items = row ? row.items : [], at = items.findIndex(i => i.p.id === p.id);
    if (at < 0) return null;   // not counted as still to sow (Seeds says why)
    const mine = +items[at].start;
    const taken = items.filter((i, k) => +i.start < mine || (+i.start === mine && k < at)).reduce((n, i) => n + (sowing(engine, i.p) || { estimate: 0 }).estimate, 0);
    const held = stock(inventory)[s.key + '|' + s.stockUnit] || { onHand: 0, onOrder: 0 };
    const short = trim6(s.estimate - Math.max(0, held.onHand - taken));
    return short > 0 ? { short, unit: s.unit, stockUnit: s.stockUnit, onOrder: held.onOrder, variety: s.variety, crop: s.crop } : null;
  }
  /** Lots on hand for a sowing, in the order they are drawn from: oldest packed-for year first, then oldest record. */
  const lotsToUse = (inventory, key, unit) => {
    const su = stockUnit(unit);
    return lotsFor(inventory, key).filter(l => l.unit === su && l.life === 'usable' && l.usable === true && Number(l.quantity) > 0)
      .sort((a, b) => (a.year || 9999) - (b.year || 9999) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  };
  /**
   * Read a typed seed-used amount for sowing `s`, using amountOf (#777).
   * Blank is not a number; 0 is. Returns { ok, blank, value, planned, planText, why }.
   */
  function typedAmount(s, typed) {
    const unit = s && s.stockUnit ? s.stockUnit : stockUnit(s && s.unit);
    const word = s && s.unit && s.unit !== 'seeds' && s.unit !== 'g' ? s.unit : 'seed';
    const label = `${word.charAt(0).toUpperCase() + word.slice(1)} used`;
    const planNum = s && Number.isFinite(Number(s.estimate)) && Number(s.estimate) >= 0
      ? (unit === 'g' ? trim6(Number(s.estimate)) : Math.round(Number(s.estimate))) : null;
    const planText = planNum == null ? '' : unit === 'g' ? `${planNum} g` : String(planNum);
    const raw = typed == null ? '' : String(typed).trim();
    if (raw === '') {
      return { ok: false, blank: true, value: null, planned: planNum, planText,
        why: planText ? `Type the ${word} used, or use the planned ${planText}.` : `Type the ${word} used.` };
    }
    try {
      return { ok: true, blank: false, value: amountOf(raw, unit, label), planned: planNum, planText, why: '' };
    } catch (error) {
      return { ok: false, blank: false, value: null, planned: planNum, planText, why: error.message || `${label}: enter a valid amount.` };
    }
  }
  /**
   * Share a typed total across open plantings in proportion to their planned amounts (#777),
   * in whole seeds (or tenths for grams), so the shares sum to the exact typed total.
   */
  function shareAmount(total, weights, unit) {
    const list = Array.isArray(weights) ? weights : [];
    if (!list.length) return [];
    const su = stockUnit(unit), val = Math.max(0, Number(total) || 0);
    if (list.length === 1) return [su === 'g' ? trim6(val) : Math.round(val)];
    if (!(val > 0)) return list.map(() => 0);
    let w = list.map(x => Math.max(0, Number(x) || 0));
    let sumW = w.reduce((a, b) => a + b, 0);
    if (!(sumW > 0)) { w = list.map(() => 1); sumW = list.length; }
    const scale = su === 'g' ? 10 : 1;
    const scaled = Math.floor(val * scale + 1e-9);
    const base = w.map(x => Math.floor((scaled * x) / sumW));
    const rem = scaled - base.reduce((a, b) => a + b, 0);
    const order = w.map((x, i) => ({ i, frac: (scaled * x) / sumW - base[i], w: x }))
      .sort((a, b) => b.frac - a.frac || b.w - a.w || a.i - b.i);
    for (let k = 0; k < rem; k++) base[order[k % order.length].i]++;
    const shares = base.map(u => (scale === 1 ? u : trim6(u / scale)));
    if (su === 'g') {
      const diff = trim6(val - shares.reduce((a, b) => a + b, 0));
      if (Math.abs(diff) > 1e-9) shares[order[0].i] = trim6(shares[order[0].i] + diff);
    }
    return shares;
  }
  /** Take seed off the lots on hand, oldest first. entries: the lines the planting keeps of it, with what no lot covered as its own line. */
  function drawSeed(inventory, s, quantity, date, source, ctx) {
    const unit = s.stockUnit, batchId = ctx.uid(), used = [];
    let lib = inventory, left = quantity;
    for (const lot of lotsToUse(inventory, s.key, unit)) {
      if (!(left > 1e-9)) break;
      const take = Math.min(left, Number(lot.quantity));
      lib = updateLot(lib, lot.id, { quantity: unit === 'g' ? trim6(lot.quantity - take) : lot.quantity - take }, 'use', ctx, `Reviewed sowing ${batchId}: ${take} ${unit}`) || lib;
      used.push({ lotId: lot.id, quantity: take }); left = unit === 'g' ? trim6(left - take) : left - take;
    }
    const from = s.variety ? { key: s.key } : {};   // the variety it is sown from stays with it, whatever the planting is called later
    const entries = used.map(u => ({ lotId: u.lotId, quantity: u.quantity, unit, date, batchId, source, ...from }));
    if (left > 1e-9) entries.push({ lotId: null, quantity: left, unit, date, batchId, source, untracked: true, ...from });
    return { batchId, lib, used, left, entries };
  }
  /** Put the seed of those lines back on the lots it came off, or in the packet a lot was poured into since. Seed of a lot that is gone since is `lost`. */
  function returnSeed(inventory, lines, batchId, ctx) {
    let lib = inventory, returned = 0, lost = 0;
    for (const u of lines) {
      const q = Number(u.quantity);
      if (!u.lotId || !(q > 0)) continue;
      const lot = (lib && Array.isArray(lib.lots) ? lib.lots : []).find(l => l && l.id === u.lotId && l.deleted !== true && l.unit === u.unit);
      if (!lot) { lost = trim6(lost + q); continue; }
      lib = updateLot(lib, lot.id, { quantity: u.unit === 'g' ? trim6((Number(lot.quantity) || 0) + q) : (Number(lot.quantity) || 0) + q, about: lot.about === true }, 'count', ctx, `Sowing ${batchId} taken back: ${q} ${u.unit} returned`) || lib;
      passOn(lib, lot.id, ctx);
      returned = trim6(returned + q);
    }
    return { lib, returned, lost };
  }
  /** The times a sown tray was sown again, in the order they were recorded: [{ batchId, date, quantity, unit }]. */
  function sownAgain(p) {
    const out = new Map();
    for (const u of seedUses(p)) {
      if (!isAgain(u)) continue;
      const row = out.get(u.batchId) || { batchId: u.batchId, date: u.date, quantity: 0, unit: u.unit };
      row.quantity = trim6(row.quantity + Number(u.quantity));
      out.set(u.batchId, row);
    }
    return [...out.values()];
  }
  /** Why no more seed can be sown for a planting, or an empty string: it has to be sown in the nursery, by seed, and not planted out or failed. */
  function againRefused(engine, p) {
    const s = sowing(engine, p);
    if (!s || s.kind !== 'sow' || s.r.rack || (s.unit !== 'seeds' && s.unit !== 'g')) return 'Only a sowing raised in the nursery can be sown again.';
    if (!s.done) return 'Record the sowing first.';
    if (s.failed) return 'This planting is marked failed.';
    return SOWN_KINDS.some(k => !['sow', 'potup', 'harden'].includes(k) && doneDate(p, k)) ? 'It is planted out already.' : '';
  }
  /**
   * What the nursery holds that was sown, a row for each variety and day of sowing, the latest first: where too little came up, more of it
   * is sown (`can`). A planting that was sown again keeps its row for as long as that is recorded, whatever became of it since, because
   * that is where it is taken back. today: 'YYYY-MM-DD'.
   * [{ key, id: the planting more is recorded on (its largest), s: its sowing, ids, date, first: is the first sowing recorded, seeds: what it
   * took, can, why: what stands in the way, out: when the first of it goes out, again: [{ id, batchId, date, quantity, unit }] }]
   */
  function sownRows(engine, today) {
    const rows = new Map();
    for (const p of engine.plan.plantings || []) {
      const again = sownAgain(p).map(x => ({ ...x, id: p.id }));
      if (!again.length && !(p.done && p.done.sow)) continue;
      const s = sowing(engine, p);
      if (!s) continue;
      const out = s.r.field ? isoOf(s.r.field) : '', why = againRefused(engine, p) || (out && out >= today ? '' : 'Its planting day has passed.');
      if (why && !again.length) continue;
      const date = s.done || again[0].date, key = [s.key, date, s.done ? '' : 'open', why].join('|'), used = seedUsedLines(p, s.unit);
      const row = rows.get(key) || { key, date, first: !!s.done, ids: new Set(), seeds: 0, can: !why, why, out, again: [], s: null };
      row.ids.add(p.id);
      if (s.done) row.seeds = trim6(row.seeds + (used ? used.reduce((n, u) => n + (isAgain(u) ? 0 : Number(u.quantity)), 0) : s.amount));
      row.again.push(...again);
      if (!row.s || s.amount > row.s.amount) Object.assign(row, { s, id: p.id });
      if (out < row.out) row.out = out;
      rows.set(key, row);
    }
    const nameOf = x => String((x.s.variety || x.s.crop).name);
    return [...rows.values()].sort((a, b) => (a.date === b.date ? nameOf(a).localeCompare(nameOf(b)) : a.date < b.date ? 1 : -1));
  }
  /**
   * More seed sown for a planting already sown, where too little came up. input: { date, quantity }. The seed comes off the lots and is
   * counted as used for the season. The sowing day, the plants and every later date stay: the new seedlings take the place of the missing ones.
   */
  function sowAgain(engine, inventory, p, input, ctx) {
    const why = againRefused(engine, p), date = String((input && input.date) || '');
    if (why) throw new Error(why);
    const s = sowing(engine, p);
    if (!realDay(date)) throw new Error('Choose a real calendar date.');
    if (date > ctx.today) throw new Error('Work that has not happened yet cannot be recorded. Choose today or an earlier day.');
    if (date < s.done) throw new Error(`That is before it was first sown (${s.done}).`);
    const quantity = amountOf(input.quantity, s.stockUnit, 'Seed used');
    if (!(quantity > 0)) throw new Error('Type the seed used.');
    const { batchId, lib, used, left, entries } = drawSeed(inventory, s, quantity, date, 'again', ctx), flow = p.workflow && typeof p.workflow === 'object' ? p.workflow : {};
    return { planting: { ...p, workflow: { ...flow, seedUse: [...listOf(flow, 'seedUse'), ...entries] } }, inventory: used.length ? lib : null, used, untracked: left > 1e-9 ? left : 0, quantity, stockUnit: s.stockUnit, batchId };
  }
  /**
   * Take one of those back: its seed goes back on its lots. A line of 0 seeds stays in its place, for the join to tell a sowing taken
   * back from one the other device has not seen (js/merge.js).
   */
  function takeBackAgain(engine, inventory, p, batchId, ctx) {
    const flow = p.workflow && typeof p.workflow === 'object' ? p.workflow : {}, uses = listOf(flow, 'seedUse'), mine = uses.filter(u => isAgain(u) && u.batchId === batchId && Number(u.quantity) > 0);
    if (!mine.length) throw new Error('That sowing is no longer recorded.');
    const { lib, returned, lost } = returnSeed(inventory, mine, batchId, ctx);
    const { unit, date } = mine[0], none = { lotId: null, quantity: 0, unit, date, batchId, source: 'again' };
    return { planting: { ...p, workflow: { ...flow, seedUse: [...uses.filter(u => !mine.includes(u)), none] } }, inventory: returned ? lib : null, returned, lost, stockUnit: unit };
  }
  /** Is that a day this work can have been recorded on: a real one, not still to come, in its own year, and in order with the work recorded. Throws where not. */
  function checkDay(engine, p, s, date, ctx) {
    if (!realDay(date)) throw new Error('Choose a real calendar date.');
    if (date > ctx.today) throw new Error('Work that has not happened yet cannot be recorded. Choose today or an earlier day.');
    const far = yearAway(date, s.planned);
    if (far) throw new Error(far);
    if (p.done != null && (typeof p.done !== 'object' || Array.isArray(p.done))) throw new Error('The recorded work of this planting cannot be read. It is kept as it is; nothing was changed.');
    const done = { ...(p.done || {}), [s.kind]: date };
    for (const [a, b] of DONE_ORDER) {
      const first = doneDate({ done }, a), second = doneDate({ done }, b);
      if (a !== s.kind && b !== s.kind) continue;
      if (first && second && first > second) throw new Error(a === s.kind ? `That is after the ${DONE_WORD[b]} already recorded for this planting (${second}).` : `That is before the ${DONE_WORD[a]} already recorded for this planting (${first}).`);
    }
    const last = s.begun && engine.partsSown(p).pop();
    if (last && date < last.date) throw new Error(`Part of it was sown on ${last.date}. Choose that day or later.`);
    return done;
  }
  /**
   * Record that a sowing was stopped part-way: input { date, quantity: the seed that went in, note? }. Its seed comes off the lots and it keeps
   * its place in the tray from that day on, but it is not sown: it stays on the list for the rest, which recordSowing records. How late it
   * is, and what that moves, is worked out from the day the rest goes in. Each part is a line of history that names itself (`part`), so that it
   * can be taken back by itself. Returns what recordSowing returns.
   */
  function sowPart(engine, inventory, p, input, ctx) {
    const s = sowing(engine, p), date = String((input && input.date) || '');
    if (!s || s.kind !== 'sow' || s.r.rack || s.unit !== 'seeds') throw new Error('Only a sowing in the rows of a tray can be stopped part-way.');
    if (s.sown) throw new Error('It is recorded as sown already.');
    if (s.failed) throw new Error('This planting is marked failed.');
    checkDay(engine, p, s, date, ctx);
    const quantity = amountOf(input.quantity, s.stockUnit, 'Seed used');
    if (quantity > s.estimate) throw new Error(`Only ${s.estimate} seeds of it are left to sow.`);
    const flow = p.workflow && typeof p.workflow === 'object' ? p.workflow : {}, history = listOf(flow, 'history'), uses = listOf(flow, 'seedUse');
    const { batchId, lib, used, left, entries } = drawSeed(inventory, s, quantity, date, 'part', ctx);
    const entry = { action: 'part', part: batchId, sown: quantity, date, note: String((input && input.note) || '').trim(), at: ctx.now, kind: s.kind, sowingReview: { v: 1, batchId, unit: s.stockUnit } };
    if (s.planned instanceof Date && !Number.isNaN(+s.planned)) entry.planned = isoOf(s.planned);
    const workflow = { ...flow, history: [...history, entry] };
    if (entries.length) workflow.seedUse = [...uses, ...entries];
    const planting = { ...p, workflow }, place = !s.begun && typeof engine.traySlotFor === 'function' ? engine.traySlotFor(planting, date) : null;
    if (place) entry.traySlot = place;   // the first part says where in its tray it stands, for the rest as well
    return { planting, inventory: used.length ? lib : null, used, untracked: left > 1e-9 ? left : 0, quantity, kind: s.kind, unit: s.unit, stockUnit: s.stockUnit, stockKey: s.key, batchId };
  }
  const clearedPart = (x, returned, ctx) => ({ action: 'clear-work', part: x.part, kind: x.kind, previousActual: null, date: ctx.today, note: returned ? `${returned} ${x.sowingReview.unit} returned to stock` : '', at: ctx.now });
  /** Take the last part of a sowing stopped part-way back: its seed goes back on its lots, and an earlier part stands. Returns what takeBackSowing returns. */
  function takeBackPart(engine, inventory, p, ctx) {
    const s = sowing(engine, p), last = s && !s.sown ? engine.partsSown(p).pop() : null;
    if (!last) throw new Error('No sowing is recorded for this planting.');
    const { flow, history, mine, rest } = sowingLines(p, last);
    const { lib, returned, lost } = returnSeed(inventory, mine, last.part, ctx), workflow = { ...flow, history: [...history, clearedPart(last, returned, ctx)] };
    if (rest.length) workflow.seedUse = rest; else delete workflow.seedUse;
    return { planting: { ...p, workflow }, inventory: returned ? lib : null, returned, lost, kind: s.kind, unit: s.unit, stockUnit: s.stockUnit };
  }
  /**
   * Record a sowing. input: { date: 'YYYY-MM-DD', quantity?: what was used (the plan's own count when left out; of one sown in part, the rest), note? }.
   * ctx adds today: 'YYYY-MM-DD'. Seed comes off the lots on hand, oldest first; whatever was used beyond them is
   * recorded as used without a counted lot, and no lot goes below zero.
   * Returns { planting, inventory (null when no lot changed), used: [{ lotId, quantity }], untracked, quantity, kind, unit, stockUnit, batchId }.
   */
  function recordSowing(engine, inventory, p, input, ctx) {
    const s = sowing(engine, p);
    if (!s) throw new Error('This planting is already established, so there is nothing to sow.');
    if (s.done) throw new Error(`This ${DONE_WORD[s.kind]} is already recorded, on ${s.done}.`);
    const date = String((input && input.date) || ''), done = checkDay(engine, p, s, date, ctx);
    const flow = p.workflow && typeof p.workflow === 'object' ? p.workflow : {}, history = listOf(flow, 'history'), uses = listOf(flow, 'seedUse');
    const unit = s.stockUnit, raw = input ? input.quantity : undefined;
    let quantity;
    if (raw === undefined || raw === null) {
      const then = s.kind === 'sow' && engine.engineForSowingOn ? engine.engineForSowingOn(p, date) : null;
      quantity = amountOf(((then && sowing(then, p)) || s).estimate, unit, 'Seed used');
    }
    else {
      const read = typedAmount(s, raw);
      if (!read.ok) throw new Error(read.why);
      quantity = read.value;
    }
    const { batchId, lib, used, left, entries } = drawSeed(inventory, s, quantity, date, 'sowing', ctx);
    const planned = s.kind === 'sow' && s.planned instanceof Date && !Number.isNaN(+s.planned) ? isoOf(s.planned) : null;
    const entry = { action: 'complete', date, note: String((input && input.note) || '').trim(), at: ctx.now, kind: s.kind, previousActual: null, sowingReview: { v: 1, batchId, unit } };
    if (planned) entry.planned = planned;
    const workflow = { ...flow, history: [...history, entry] };
    if (entries.length) workflow.seedUse = [...uses, ...entries];
    const planting = { ...p, done, workflow };
    if (s.kind === 'sow' && typeof engine.traySlotFor === 'function') {
      const traySlot = engine.traySlotFor(planting, date);
      if (traySlot) entry.traySlot = traySlot;
    }
    return { planting, inventory: used.length ? lib : null, used, untracked: left > 1e-9 ? left : 0, quantity, kind: s.kind, unit: s.unit, stockUnit: unit, stockKey: s.key, batchId };
  }
  /**
   * Combined seed shortages across distinct open jobs for a working day (or week), grouped by stock key and stock unit (#749).
   * Entries: [{ id, kind, taskKey?, half?, due?, stockKey, stockUnit, unit?, name?, cropId?, varietyId?, amount }].
   * Deduplicates by planting id + job kind so shared trays, partial batches and the same job shown on two screens count once.
   * Keeps grams, counts and plants separate, and counts only usable on-hand stock from SL.stock(inventory).
   */
  function dayShortages(entries, stock) {
    if (!stock || typeof stock !== 'object') return [];
    const seen = new Set(), groups = new Map();
    for (const e of entries || []) {
      if (!e || !e.stockKey || !e.stockUnit) continue;
      const amt = Number(e.amount);
      if (!(amt > 1e-9)) continue;
      const itemKey = e.id != null ? `${e.id}|${e.kind || ''}` : null;
      if (itemKey && seen.has(itemKey)) continue;
      if (itemKey) seen.add(itemKey);
      const key = `${e.stockKey}|${e.stockUnit}`;
      let g = groups.get(key);
      if (!g) {
        groups.set(key, g = { key, stockKey: e.stockKey, stockUnit: e.stockUnit, unit: e.unit || e.stockUnit, name: e.name || '',
          cropId: e.cropId || null, varietyId: e.varietyId || (String(e.stockKey).startsWith('v:') ? String(e.stockKey).slice(2) : null),
          need: 0, taskKeys: new Set(), items: 0, halves: new Set(), days: new Set() });
      }
      g.need = trim6(g.need + amt);
      g.taskKeys.add(e.taskKey || itemKey || `${key}|${g.items}`);
      g.items++;
      if (e.half) g.halves.add(e.half);
      if (e.due) g.days.add(e.due);
      if (!g.name && e.name) g.name = e.name;
    }
    const out = [];
    for (const g of groups.values()) {
      if (g.taskKeys.size < 2) continue;
      const st = stock[g.key] || {};
      const onHand = Number(st.onHand) > 0 ? Number(st.onHand) : 0;
      const onOrder = Number(st.onOrder) > 0 ? Number(st.onOrder) : 0;
      const short = trim6(g.need - onHand);
      if (!(short > 1e-9)) continue;
      out.push({ key: g.key, stockKey: g.stockKey, stockUnit: g.stockUnit, unit: g.unit, name: g.name, cropId: g.cropId, varietyId: g.varietyId,
        need: g.need, onHand, onOrder, short, jobs: g.taskKeys.size, items: g.items, halves: [...g.halves], days: [...g.days].sort() });
    }
    out.sort((a, b) => String(a.name).localeCompare(String(b.name)) || String(a.stockUnit).localeCompare(String(b.stockUnit)) || String(a.stockKey).localeCompare(String(b.stockKey)));
    return out;
  }
  const SUMMARY_ORDER = ['seeds', 'g', 'plants'];
  /**
   * Summarize recorded seed use from successful work results (#749), keeping each unit separate and counting each lot deduction once.
   * Returns { units: [{ unit, stockUnit, total, fromInventory, untracked, jobs }], hasUntracked, affected: [{ stockKey, stockUnit, unit, varietyId, cropId }] }.
   */
  function seedUseSummary(done) {
    const byUnit = new Map(), affectedMap = new Map(), seenBatches = new Set();
    for (const r of done || []) {
      if (!r) continue;
      if (r.batchId) {
        if (seenBatches.has(r.batchId)) continue;
        seenBatches.add(r.batchId);
      }
      const unit = r.unit || r.stockUnit;
      if (!unit) continue;
      const fromLots = trim6((Array.isArray(r.used) ? r.used : []).reduce((n, u) => n + (Number(u && u.quantity) > 0 ? Number(u.quantity) : 0), 0));
      const untr = trim6(Math.max(0, Number(r.untracked) || 0));
      const total = trim6(fromLots + untr);
      if (!(total > 1e-9)) continue;
      let row = byUnit.get(unit);
      if (!row) byUnit.set(unit, row = { unit, stockUnit: r.stockUnit || stockUnit(unit), total: 0, fromInventory: 0, untracked: 0, jobs: 0 });
      row.total = trim6(row.total + total);
      row.fromInventory = trim6(row.fromInventory + fromLots);
      row.untracked = trim6(row.untracked + untr);
      row.jobs++;
      if (untr > 1e-9) {
        const p = r.planting || null;
        const stockKey = r.stockKey || (p && p.varietyId ? 'v:' + p.varietyId : p && p.cropId ? 'c:' + p.cropId : '');
        const su = r.stockUnit || stockUnit(unit);
        const aKey = `${stockKey}|${su}`;
        if (stockKey && !affectedMap.has(aKey)) {
          affectedMap.set(aKey, { stockKey, stockUnit: su, unit, varietyId: stockKey.startsWith('v:') ? stockKey.slice(2) : null, cropId: p ? p.cropId || null : null });
        }
      }
    }
    const rank = u => { const i = SUMMARY_ORDER.indexOf(u); return i >= 0 ? i : SUMMARY_ORDER.length; };
    const units = [...byUnit.values()].sort((a, b) => rank(a.unit) - rank(b.unit) || String(a.unit).localeCompare(String(b.unit)));
    return { units, hasUntracked: units.some(u => u.untracked > 1e-9), affected: [...affectedMap.values()] };
  }
  /** The sowing that stands recorded on a planting: its line of history and its seed lines, or null for one recorded without its seed. */
  function sowingRecord(p, kind) {
    const flow = p.workflow && typeof p.workflow === 'object' ? p.workflow : {}, history = listOf(flow, 'history'), uses = listOf(flow, 'seedUse');
    const line = history.slice().reverse().find(x => x && x.action === 'complete' && x.kind === kind && x.sowingReview && x.sowingReview.batchId) || null;
    return sowingLines(p, line);
  }
  /** A line of history that recorded a sowing or a part of one, with the seed lines that are its own and those that are not. */
  function sowingLines(p, line) {
    const flow = p.workflow && typeof p.workflow === 'object' ? p.workflow : {}, history = listOf(flow, 'history'), uses = listOf(flow, 'seedUse');
    const batchId = line ? line.sowingReview.batchId : null, mine = batchId ? uses.filter(u => u && u.batchId === batchId) : [];
    return { flow, history, line, batchId, mine, rest: uses.filter(u => !mine.includes(u)) };
  }
  const clearedLine = (s, returned, ctx) => ({ action: 'clear-work', kind: s.kind, previousActual: s.done, date: ctx.today, note: returned ? `${returned} ${s.stockUnit} returned to stock` : '', at: ctx.now });
  /**
   * Take a recorded sowing back: the date is cleared (a "clear-work" entry in its history), and the seed that came off counted lots goes
   * back onto them. Seed taken from a lot that has since been deleted cannot go back, and is reported as `lost`.
   * Returns { planting, inventory (null when no lot changed), returned, lost, kind, unit, stockUnit }.
   */
  function takeBackSowing(engine, inventory, p, ctx) {
    const s = sowing(engine, p);
    if (!s || !s.done) throw new Error('No sowing is recorded for this planting.');
    if (sownAgain(p).length) throw new Error('More was sown after it. Take that back first, under Sow more.');
    const { flow, history, batchId, mine, rest } = sowingRecord(p, s.kind);
    const { lib, returned, lost } = returnSeed(inventory, mine, batchId, ctx), done = { ...p.done };
    delete done[s.kind];
    const workflow = { ...flow, history: [...history, clearedLine(s, returned, ctx)] };
    if (rest.length) workflow.seedUse = rest; else delete workflow.seedUse;
    const planting = { ...p, workflow };
    if (Object.keys(done).length) planting.done = done; else delete planting.done;
    return { planting, inventory: returned ? lib : null, returned, lost, kind: s.kind, unit: s.unit, stockUnit: s.stockUnit };
  }
  /**
   * What a recorded sowing was sown from, a row for each variety in the order it was drawn: [{ key, variety, crop, quantity, lots }]. key is ''
   * where nothing says. Empty where the record says no seed. Seed sown again since is not in it.
   */
  function sownFrom(engine, inventory, p) {
    const s = sowing(engine, p), lines = s && s.done ? (seedUsedLines(p, s.unit) || []).filter(u => !isAgain(u)) : [], lots = (inventory && inventory.lots) || [], keys = lotKeys(inventory), rows = new Map();
    for (const u of lines) {
      const key = sownKey(u, keys), lot = u.lotId ? lots.find(l => l && l.id === u.lotId) : null, variety = key.startsWith('v:') ? engine.variety(key.slice(2)) || null : null;
      const row = rows.get(key) || { key, variety, crop: engine.crop(variety ? variety.cropId : key.slice(2)) || s.crop, quantity: 0, lots: [] };
      row.quantity = trim6(row.quantity + Number(u.quantity));
      if (lot && !row.lots.includes(lot)) row.lots.push(lot);
      rows.set(key, row);
    }
    return [...rows.values()];
  }
  /** Is a planting's sowing recorded from seed of another variety than the one it has now? One with no variety now has none to be put right to. */
  function sownElse(engine, inventory, p) {
    const s = sowing(engine, p);
    return !!s && !!s.variety && sownFrom(engine, inventory, p).some(x => x.key && x.key !== s.key);
  }
  /**
   * Put right what a sowing was sown from: all its seed goes back on the lots it came off, and as much comes off the lots of the variety the
   * planting has now, oldest first. Nothing else of the record changes: its day, the plan it moved and its place in the trays are carried
   * over, so the line that takes its place says it stands for the one before it (`corrected`, which js/week.js reads). Taken back and
   * recorded again in the history, so that two devices join it as they join any sowing (js/merge.js).
   * Returns { planting, inventory (null when no lot changed), returned, lost, used, untracked, quantity, kind, unit, stockUnit, stockKey, batchId }.
   */
  function correctSowing(engine, inventory, p, ctx) {
    const s = sowing(engine, p);
    if (!s || !s.done) throw new Error('No sowing is recorded for this planting.');
    if (sownAgain(p).length) throw new Error('More was sown after it. Take that back first, under Sow more.');
    if (!sownElse(engine, inventory, p)) throw new Error('Its seed is counted from that variety already.');
    const { flow, history, line, batchId } = sowingRecord(p, s.kind);
    if (!line) throw new Error('This older record does not say which sowing its seed belongs to. Take it back and record it again.');
    // sown in parts, every part is put right with it, each as a record of its own
    const lines = [...(engine.partsSown ? engine.partsSown(p) : []), line], out = { returned: 0, lost: 0, used: [], untracked: 0, quantity: 0 }, cleared = [], again = [];
    let lib = inventory, seedUse = listOf(flow, 'seedUse');
    for (const x of lines) {
      const { mine } = sowingLines(p, x), back = returnSeed(lib, mine, x.sowingReview.batchId, ctx);
      seedUse = seedUse.filter(u => !mine.includes(u)); lib = back.lib;
      out.returned = trim6(out.returned + back.returned); out.lost = trim6(out.lost + back.lost);
      cleared.unshift({ ...(x === line ? clearedLine(s, back.returned, ctx) : clearedPart(x, back.returned, ctx)), corrected: true });
    }
    let last = batchId;
    for (const x of lines) {
      const quantity = trim6(sowingLines(p, x).mine.reduce((n, u) => n + (Number(u.quantity) || 0), 0)), drawn = drawSeed(lib, s, quantity, x.date, x === line ? 'sowing' : 'part', ctx);
      lib = drawn.lib; last = drawn.batchId; seedUse = [...seedUse, ...drawn.entries];
      out.quantity = trim6(out.quantity + quantity); out.used.push(...drawn.used); out.untracked = trim6(out.untracked + (drawn.left > 1e-9 ? drawn.left : 0));
      again.push({ ...x, ...(x === line ? {} : { part: last }), sowingReview: { v: 1, batchId: last, unit: s.stockUnit }, corrected: true });
    }
    return { planting: { ...p, workflow: { ...flow, history: [...history, ...cleared, ...again], seedUse } }, inventory: out.returned || out.used.length ? lib : null, ...out, kind: s.kind, unit: s.unit, stockUnit: s.stockUnit, stockKey: s.key, batchId: last };
  }

  // ───────────────────────────── counting the seed ─────────────────────────────
  // A count goes down every packet once (#1261, js/seedcount.js). What is left is written on the lot, as any recount is. That a row was
  // counted is kept beside the lots, so a count that finds the figure right, "None" where nothing is entered and "Can't tell" are
  // remembered too, on every device:   seedInventory.counts['2027-1'].rows['<lot id>' or 'v:<variety>|seeds'] = { updatedAt, was?, noYear? }
  // was: what the lot held before this count (0 for a lot the count added). noYear: its year can't be told, so it isn't asked again.
  const COUNT_LEVELS = [1, 0.75, 0.5, 0.25, 0];
  const countIds = (inventory, year) => Object.keys((inventory && inventory.counts) || {}).map(k => /^(\d{4})-(\d+)$/.exec(k)).filter(m => m && +m[1] === +year).map(m => +m[2]);
  /** The count in hand for a season: the latest one started, or its first. */
  const countId = (inventory, year) => `${year}-${Math.max(1, ...countIds(inventory, year))}`;
  const countMarks = (inventory, id) => { const c = inventory && inventory.counts && inventory.counts[id]; return c && c.rows && typeof c.rows === 'object' ? c.rows : {}; };
  /**
   * What a lot held when it was first entered (a poured packet: what was counted in it as it was poured), and `by(field)`: what that field is multiplied by to read in the unit the lot is kept in
   * now, from the lines that refiled it since the field was last set: moveLot leaves the packet in the old unit, another hand may turn it
   * with the lot. 1 where nothing refiled it since, 0 where an empty lot was refiled, for then nothing says. No field: from the start.
   */
  function firstHeld(inventory, lot) {
    // a line a join wrote (js/merge.js) has no time of its own and says nothing of how the lot was entered
    const log = (Array.isArray(inventory.adjustments) ? inventory.adjustments : []).filter(e => e && e.lotId === lot.id && e.after && !/^Joined: /.test(e.reason || '')).sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
    const set = field => log.map(e => !!field && !!e.before && field in e.after && e.before[field] !== e.after[field]).lastIndexOf(true) + 1;
    const by = field => log.slice(set(field)).filter(e => e.before && e.after.unit && e.before.unit !== e.after.unit).reduce((k, e) => (e.before.quantity > 0 ? k * e.after.quantity / e.before.quantity : 0), 1);
    const poured = log.find(e => e.reason === COUNTED_IN), first = poured ? poured.after : log.length ? log[0].before || log[0].after : lot;
    return { held: Number(first.quantity) || 0, by };
  }
  /**
   * The full packet of a lot: { size, packs, grams, rate, unit }. size is in the lot's unit; grams what one packet weighs and rate its
   * seeds per gram, both only where the lot itself knows its seeds and its weight.
   */
  function packetOf(inventory, lot) {
    const packs = Number.isInteger(lot.packs) && lot.packs > 1 ? lot.packs : 1;
    const grams = sizeOf(lot.packLabel).grams || (lot.purchaseWeightG > 0 ? lot.purchaseWeightG / packs : null);
    const { held, by } = firstHeld(inventory, lot), bought = lot.purchasedQuantity > 0 ? lot.purchasedQuantity * by('purchasedQuantity') : held * by();
    const size = (lot.unit === 'g' && grams) || (lot.packSize > 0 ? lot.packSize * by('packSize') : bought / packs);
    return { size, packs, grams, rate: lot.unit === 'seeds' && grams && size ? size / grams : null, unit: lot.unit };
  }
  /** So many full packets, in whole seeds, or in grams (whole from 10 up). Always rounded down: a count never says more than there is. */
  function packetsHold(packet, n) {
    const q = packet.size * n;
    return packet.unit !== 'g' || q >= 10 ? Math.floor(q + 1e-9) : Math.floor(q * 10 + 1e-9) / 10;
  }
  /** What is typed for a packet: 130, 1/2, 1 1/2 or 18 g. Returns { quantity, about }; throws in words. */
  function readLeft(text, packet) {
    const t = String(text || '').trim().replace(/,/g, '').replace(/\s*([¼½¾])/g, (_, c) => ' ' + { '¼': '1/4', '½': '1/2', '¾': '3/4' }[c]).trim();
    const part = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(t), weighed = /^(\d*\.?\d+)\s*(?:g|grams?)$/i.exec(t);
    if (part && +part[3]) {
      if (!(packet.size > 0)) throw new Error('How much a full packet holds isn’t known. Type the whole amount.');
      return { quantity: packetsHold(packet, +(part[1] || 0) + part[2] / part[3]), about: false };
    }
    if (weighed && packet.unit === 'seeds') {
      if (!packet.rate) throw new Error('The weight of this packet isn’t known, so grams can’t be counted as seeds. Type the seeds, or 1/2.');
      return { quantity: Math.floor(weighed[1] * packet.rate + 1e-9), about: true };
    }
    const n = weighed ? +weighed[1] : t === '' ? NaN : Number(t);
    if (!Number.isFinite(n) || n < 0 || n > 1e9 || (packet.unit === 'seeds' && !Number.isInteger(n))) throw new Error(packet.unit === 'g' ? 'Type grams, such as 18, or 1/2 for half a packet.' : 'Type whole seeds, such as 130, or 1/2 for half a packet.');
    return { quantity: n, about: false };
  }
  /**
   * Every row of the count, by crop and variety, A to Z: each lot of seed on hand, and each variety still to be sown that has none.
   * Plants, bulbs, cloves, seed potatoes and lots on order are left out. need: what is still to sow of it (required()'s own row), late:
   * its sowings due by today and not recorded. have: what the variety's lots hold in that unit, and onOrder what is on its way; open: how many of its rows are not
   * counted yet; short: what is missing, null while one is open or the plan counts it in another unit.
   */
  function countList(engine, inventory, { today, year }) {
    const id = countId(inventory, year), marks = countMarks(inventory, id), needs = new Map(), rows = [], shelf = stock(inventory);
    for (const r of required(engine, { today, inventory }).rows) if ((r.unit === 'seeds' || r.unit === 'g') && r.toSow > 0) needs.set(r.key, r);
    const needFor = (key, unit) => needs.get(`${key}|${unit}`) || needs.get(`${key}|${unit === 'g' ? 'seeds' : 'g'}`) || null;
    const all = (inventory && Array.isArray(inventory.lots) ? inventory.lots : []).filter(l => l && typeof l === 'object'), gone = pouredAway(all);
    const seen = new Set(), lots = all.filter(l => l.deleted !== true && !gone(l) && l.usable === true && lifeOf(l) === 'usable' && (l.unit === 'seeds' || l.unit === 'g') && /^[vc]:.+/.test(String(l.key || '')));
    for (const lot of lots) {
      const variety = lot.key.startsWith('v:') ? engine.variety(lot.key.slice(2)) || null : null, crop = engine.crop(variety ? variety.cropId : lot.key.slice(2)) || null, need = needFor(lot.key, lot.unit);
      const material = crop ? crop.plantingMaterial || (crop.material === 'bulb' ? 'bulb' : 'seed') : 'seed';
      if (material !== 'seed' && !need) continue;
      const mark = marks[lot.id] || null, asksYear = !!mark && !lot.year && !mark.noYear && lot.quantity > 0;
      seen.add(lot.key);
      rows.push({ key: lot.id, stockKey: lot.key, unit: lot.unit, lot, variety, crop, name: variety ? variety.name : lot.name || (crop && crop.name) || 'Seed', supplier: lot.supplier || supplierOf(variety), packet: packetOf(inventory, lot), need, mark, asksYear, counted: !!mark && !asksYear });
    }
    for (const r of needs.values()) {
      const stockKey = r.key.slice(0, r.key.lastIndexOf('|'));
      if (!r.variety || seen.has(stockKey)) continue;
      const mark = marks[r.key] || null;
      rows.push({ key: r.key, stockKey, unit: r.unit, lot: null, variety: r.variety, crop: r.crop, name: r.variety.name, supplier: supplierOf(r.variety), packet: null, need: r, mark, asksYear: false, counted: !!mark });
    }
    const open = new Map(), held = new Map(), text = (a, b) => String(a || '').localeCompare(String(b || ''));
    for (const r of rows) {
      if (!r.counted) open.set(r.stockKey, (open.get(r.stockKey) || 0) + 1);
      if (r.lot) held.set(`${r.stockKey}|${r.unit}`, trim6((held.get(`${r.stockKey}|${r.unit}`) || 0) + (Number(r.lot.quantity) || 0)));
    }
    for (const r of rows) {
      const same = !!r.need && r.need.unit === r.unit;
      r.toSow = r.need ? r.need.toSow : 0;
      r.first = r.need ? r.need.first : null;
      r.late = r.need ? r.need.items.filter(i => i.start && isoOf(i.start) <= today) : [];
      r.have = held.get(`${r.stockKey}|${r.unit}`) || 0;
      r.onOrder = (shelf[`${r.stockKey}|${r.unit}`] || {}).onOrder || 0;
      r.open = open.get(r.stockKey) || 0;
      r.short = same && !r.open ? Math.max(0, trim6(r.toSow - r.have)) : null;
    }
    rows.sort((a, b) => text(a.crop && a.crop.name, b.crop && b.crop.name) || text(a.name, b.name) || text(a.lot && a.lot.createdAt, b.lot && b.lot.createdAt) || text(a.key, b.key));
    return { id, rows, counted: rows.filter(r => r.counted).length };
  }
  /** At the end: the varieties short now, soonest sowing first, and how many were short by the figures the count began with. */
  function countShort(list) {
    const by = new Map();
    for (const r of list.rows) {
      if (!r.need || r.need.unit !== r.unit) continue;
      const k = `${r.stockKey}|${r.unit}`, v = by.get(k) || { row: r, was: 0 };
      if (r.lot) v.was += r.mark && r.mark.was != null ? r.mark.was : Number(r.lot.quantity) || 0;
      by.set(k, v);
    }
    // seed on order is not short, as the order sheet has it: the two say the same
    const all = [...by.values()], lacks = (v, held) => held + v.row.onOrder < v.row.toSow;
    return { before: all.filter(v => lacks(v, v.was)).length,
      now: all.filter(v => lacks(v, v.row.have)).map(v => v.row).sort((a, b) => (a.first || Infinity) - (b.first || Infinity) || a.name.localeCompare(b.name)) };
  }
  /** Keep that a row was counted. It changes the inventory it is given, which is always a copy. */
  function markCounted(lib, key, was, ctx, noYear) {
    const id = countId(lib, ctx.year), counts = { ...(lib.counts || {}) }, rows = { ...countMarks(lib, id) }, old = rows[key];
    const mark = { updatedAt: ctx.now, ...(old && old.was != null ? { was: old.was } : was != null ? { was } : {}) };
    if (noYear === undefined ? old && old.noYear : noYear) mark.noYear = true;
    rows[key] = mark;
    lib.counts = { ...counts, [id]: { ...counts[id], rows } };
    return lib;
  }
  /**
   * A lot is counted. said: { quantity } what is left, with { about: true } where that is an estimate, { year } the year on it, or { noYear: true } when it can't be told, which takes a
   * wrong one off. A year alone counts nothing: before what is left is said, it is only kept on the lot.
   */
  function countLot(inventory, lotId, said, ctx) {
    const lib = readable(inventory), was = Number(findLot(lib, lotId).quantity) || 0, patch = { reviewedForYear: ctx.year };
    if (said.year !== undefined || said.noYear) patch.year = said.noYear ? null : said.year;
    if (said.quantity === undefined && !countMarks(lib, countId(lib, ctx.year))[lotId]) {
      if (said.noYear) throw new Error('Say what is left first, then that its year can’t be told.');
      return updateLot(inventory, lotId, { year: patch.year }, 'details', ctx);
    }
    if (said.quantity !== undefined) { patch.quantity = said.quantity; patch.about = said.about === true; }
    const counted = said.quantity !== undefined, after = updateLot(inventory, lotId, patch, counted ? 'count' : 'details', ctx, 'Seed count') || lib, lot = findLot(after, lotId);
    // A poured packet found to hold just what its lots were said to is counted all the same: with a line in the log, a join with another
    // device goes by this count and not by those lots (js/merge.js).
    if (counted && after === lib && partsOf(lot).length) logged(lib, 'count', lot, { ...lot, updatedAt: ctx.now }, 'Seed count', ctx);
    return markCounted(after, lotId, was, ctx, said.year ? false : said.noYear);
  }
  /** "None" where nothing is entered: nothing to change, and it is remembered. */
  const countNone = (inventory, rowKey, ctx) => markCounted(readable(inventory), rowKey, null, ctx);
  /** A packet found in the count that no lot stands for: a new lot, counted. packet: { key, unit, quantity, about?, packSize, supplier, year?, lotNumber? }. */
  function countAdd(inventory, packet, ctx) {
    const lib = addLot(inventory, { ...packet, status: 'usable', year: packet.year || '' }, ctx), lot = lib.lots[lib.lots.length - 1];
    markCounted(lib, lot.id, 0, ctx);
    delete countMarks(lib, countId(lib, ctx.year))[`${lot.key}|${lot.unit}`];   // its "None" no longer stands
    return lib;
  }
  /** Begin again at zero: the next count of the season. The counts before it, and every change they logged, stay. */
  function countAgain(inventory, ctx) {
    const lib = readable(inventory), next = Math.max(1, ...countIds(lib, ctx.year)) + 1;
    lib.counts = { ...(lib.counts || {}), [`${ctx.year}-${next}`]: { rows: {} } };
    return lib;
  }

  /** A seed count as a weight and as packets, where the variety's page gave the figures. */
  function measures(seeds, v) {
    const out = { weight: '', packets: '' };
    if (!v || !(seeds > 0)) return out;
    const fix = (n, unit) => `${n >= 100 ? Math.round(n).toLocaleString('en-US') : n >= 10 ? n.toFixed(1) : n.toFixed(2)} ${unit}`;
    const oz = v.seedsPerOz > 0 ? seeds / v.seedsPerOz : v.seedsPerLb > 0 ? seeds / v.seedsPerLb * 16 : null;
    if (oz != null) out.weight = oz >= 16 ? fix(oz / 16, 'lb') : oz >= 0.05 ? fix(oz, 'oz') : fix(oz * 28.3495, 'g');
    else if (v.seedsPerG > 0) { const g = seeds / v.seedsPerG; out.weight = g >= 28.3495 ? fix(g / 28.3495, 'oz') : fix(g, 'g'); }
    if (v.seedsPerPacket > 0) { const n = Math.ceil(seeds / v.seedsPerPacket); out.packets = `${n.toLocaleString('en-US')} × ${v.seedsPerPacket.toLocaleString('en-US')}`; }
    return out;
  }

  return { norm, startOf, BASES, supplierKey, varietyKey, urlKey, hostOf, inferCrop, matches, elsewhere, fields, apply, record, derived, newCrop, required, seasonOf, yearOfDate, onTasks, staysIn, seedUsed, stock, measures, emptyInventory, slimLog, stockUnit, lifeOf, lotsFor, addLot, quickLot, updateLot, receiveLot, deleteLot, pourLots, pouredAs, pouredIn, percentOf, moveLot, unlisted, setOnHand,
    COUNT_LEVELS, countId, packetOf, packetsHold, readLeft, countList, countShort, countLot, countNone, countAdd, countAgain,
    sizeOf, packs, cover, toCover, money, perGram, coverBy, orderSheet, lotsOfLine, orderLines, orderedOn, onTheWay, packetsApart, canGoBack, putBack, orderText, orderCsv, supplierOf, boughtFrom, lotsOf, materialOf, sowing, shortFor, lotsToUse, typedAmount, shareAmount, recordSowing, sowPart, takeBackPart, dayShortages, seedUseSummary, takeBackSowing, sownFrom, sownElse, correctSowing, sownAgain, againRefused, sownRows, sowAgain, takeBackAgain, doneDate, realDay, yearAway, YEAR_DAYS, SOWN_KINDS, DONE_ORDER, unheld, DONE_WORD, STOCK_UNITS, UNIT_WORD, STAGES };
});
