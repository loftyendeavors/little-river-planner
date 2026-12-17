/* One record for each Dosatron set-up (#605, build 1): where it stands, its ratio, and its one or two stock tanks. Rules only.
 *
 * Kept in the water and feed book (plan.lrfNext.waterFeed):
 *   dosatrons.<id>  { id, name, gardenId (where it stands), ratio, tanks: { a, b? } }, a tank being { name, gallons, recipeId }.
 *                   Taken whole when two devices meet: a ratio and the weights mixed for it are one decision. A pair has one
 *                   ratio here, because both scales must read the same.
 *   fedBy.<place>   what feeds a garden ("garden:<id>") or one bed ("bed:<id>"): a Dosatron's id, or '' for plain water.
 *                   A place has one entry, so it can never be on two Dosatrons; a bed's own entry stands over its garden's.
 *                   No entry means nobody has said, which is not the same as plain water.
 * Refills and "empty" marks are dated reports in the book's own list (kinds refill and empty), only ever added. A tank's refills
 * are the ones js/waterfeed.js already counts for the shelf and for what was fed: tank a carries the Dosatron's id, tank b that
 * id with ":b".
 */
(function (root) {
  'use strict';
  const W = typeof module === 'object' && module.exports ? require('./waterfeed.js') : root.LRFWaterFeed;
  if (!W) throw Error('dosatrons needs js/waterfeed.js loaded first.');
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const SLOTS = ['a', 'b'];
  /** The owner's usual ratio, and the tanks he uses (Dec 16, 2026). Both are starting choices, never limits. */
  const USUAL_RATIO = 200;
  const TANK_SIZES = [5, 8, 20, 50];
  const DAY = 86400000;

  const all = book => W.values(book?.dosatrons).filter(d => isObj(d) && d.id).sort((x, y) => String(x.name).localeCompare(String(y.name)) || String(x.id).localeCompare(String(y.id)));
  const one = (book, id) => (id && isObj(book?.dosatrons?.[id]) ? book.dosatrons[id] : null);
  const tankId = (id, slot) => (slot === 'a' ? id : `${id}:${slot}`);

  function tank(fields, book, fallback) {
    const recipeId = String(fields?.recipeId || '');
    if (recipeId && !book?.recipes?.[recipeId]) throw Error('Choose a saved recipe for this tank, or leave it for later.');
    return { name: W.name(fields?.name || fallback, 'a tank name'), gallons: W.number(fields?.gallons, 'the tank size in gallons', 0.000001), recipeId };
  }
  function dosatron(id, fields, book) {
    const rowId = String(id || '').trim();
    if (!rowId || rowId.includes(':')) throw Error('Each Dosatron needs an identity of its own.');
    const pair = !!fields?.tanks?.b;
    const tanks = { a: tank(fields?.tanks?.a, book, pair ? 'Calcium nitrate' : 'Feed') };
    if (pair) tanks.b = tank(fields.tanks.b, book, 'The rest');
    return { id: rowId, name: W.name(fields?.name, 'a Dosatron name'), gardenId: String(fields?.gardenId || ''),
      ratio: W.number(fields?.ratio ?? USUAL_RATIO, 'the ratio on the scale (for example 1:200)', 1), tanks };
  }
  function save(book, id, fields) {
    const row = dosatron(id, fields, book);
    if (all(book).some(d => d.id !== row.id && String(d.name).trim().toLowerCase() === row.name.toLowerCase())) throw Error('Another Dosatron already has that name.');
    return W.put(book || {}, 'dosatrons', row);
  }
  /** Taken away: what it fed is back to "not said". Its refills stay, for the shelf and the season's totals. */
  function remove(book, id) {
    if (!one(book, id)) return book;
    const dosatrons = { ...book.dosatrons };
    delete dosatrons[id];
    const fedBy = Object.fromEntries(Object.entries(book.fedBy || {}).filter(([, d]) => d !== id));
    return { ...book, dosatrons, fedBy };
  }

  const place = (kind, id) => `${kind}:${id}`;
  /** Put a garden or a bed on a Dosatron; '' is plain water, null takes the entry back. */
  function feedPlace(book, kind, id, dosatronId) {
    if (!['garden', 'bed'].includes(kind) || !id) throw Error('Choose a garden or a bed.');
    if (dosatronId && !one(book, dosatronId)) throw Error('Choose one of your Dosatrons.');
    const fedBy = { ...(book?.fedBy || {}) };
    if (dosatronId == null) delete fedBy[place(kind, id)];
    else fedBy[place(kind, id)] = dosatronId;
    return { ...(book || {}), fedBy };
  }
  /** What feeds a bed: { dosatron }, { plain: true }, or null when nobody has said (an entry for one since removed says nothing). */
  function sourceOf(book, bed) {
    for (const key of [place('bed', bed?.id), place('garden', bed?.gardenId)]) {
      const said = book?.fedBy?.[key];
      if (said === '') return { plain: true, dosatron: null };
      const found = one(book, said);
      if (found) return { plain: false, dosatron: found };
    }
    return null;
  }
  /** Every bed a Dosatron feeds: what a change of its ratio or recipe would reach. */
  const bedsFed = (book, plan, id) => (plan?.beds || []).filter(b => b && b.active !== false && sourceOf(book, b)?.dosatron?.id === id);

  /** A Dosatron's tanks as the rows js/waterfeed.js mixes, refills and reminds by. */
  function tanksOf(d) {
    return SLOTS.filter(slot => isObj(d?.tanks?.[slot])).map(slot => {
      const t = d.tanks[slot];
      return { id: tankId(d.id, slot), slot, gardenId: d.gardenId, name: `${d.name} · ${t.name}`, recipeId: t.recipeId, gallons: t.gallons, ratio: d.ratio, beds: [] };
    });
  }
  const tankOf = (book, id, slot = 'a') => tanksOf(one(book, id)).find(t => t.slot === slot) || null;
  /** What to weigh into a tank now: its recipe for the gallons missing, so topping up never makes the mix stronger. */
  function weigh(book, t, left = 0) {
    const kept = W.number(left === '' || left == null ? 0 : left, 'the gallons left in the tank');
    if (kept > t.gallons) throw Error('There is more left than the tank holds.');
    return W.snapshot(book, t.recipeId, t.gallons - kept);
  }
  /** Feed at the emitter, ppm on a label basis: both tanks together. A tank with no recipe leaves it unknown. */
  function strength(book, d) {
    const parts = tanksOf(d).map(t => (book?.recipes?.[t.recipeId] ? W.recipeConcentration(book, t.recipeId, d.ratio) : null));
    const sum = key => (!parts.length || parts.some(p => p?.[key] == null) ? null : parts.reduce((total, p) => total + p[key], 0));
    return { n: sum('n'), p: sum('p'), k: sum('k') };
  }

  /** A refill of the tanks named. For a pair it is one press and two reports, each with its own weights. */
  function refill(book, id, opts) {
    const slots = opts.slots || tanksOf(one(book, id)).map(t => t.slot);
    const rows = slots.map(slot => {
      const t = tankOf(book, id, slot);
      if (!t) throw Error('This Dosatron has no such tank.');
      if (!book.recipes?.[t.recipeId]) throw Error(`Choose what goes in ${t.name} first.`);
      weigh(book, t, opts.left?.[slot]);
      return W.refill(book, t, { id: opts.id(), job: W.occurrence(book, t.id, opts.at, W.nextJob(book, W.cycle(book, t.id))), at: opts.at, entered: opts.entered,
        gallons: t.gallons, remainder: opts.left?.[slot] ?? null });
    });
    return { ...book, reports: { ...book.reports, ...Object.fromEntries(rows.map(r => [r.id, r])) } };
  }
  /** A tank marked empty. Two phones marking the same fill are one mark: the job is the fill that ran out. */
  function empty(book, id, slot, opts) {
    const t = tankOf(book, id, slot);
    if (!t) throw Error('This Dosatron has no such tank.');
    const last = W.lastMix(book, t.id);
    if (last && Date.parse(opts.at) < Date.parse(last.chosen.at)) throw Error('This tank was refilled after that time.');
    const job = W.nextJob(book, JSON.stringify(['empty', W.cycle(book, t.id)]));
    const row = { id: opts.id, job, at: opts.at, entered: opts.entered, kind: 'empty', gardenId: t.gardenId, tankId: t.id, beds: [], label: t.name };
    return W.put(book, 'reports', row);
  }
  const time = r => Date.parse(r.at);
  const marks = (book, kind, tid) => W.groups(book, kind).filter(g => g.chosen.tankId === tid).map(g => g.chosen);
  /** A tank as last marked: state full, empty or unknown, when, and how many days its last fills lasted (refilled to empty). */
  function level(book, t) {
    const fills = marks(book, 'refill', t.id), empties = marks(book, 'empty', t.id);
    const lasted = [];
    fills.forEach((f, i) => {
      const next = fills[i + 1] ? time(fills[i + 1]) : Infinity;
      const out = empties.find(e => time(e) >= time(f) && time(e) <= next);
      if (out) lasted.push((time(out) - time(f)) / DAY);
    });
    const fill = fills.at(-1), out = empties.at(-1);
    const state = !fill && !out ? 'unknown' : out && (!fill || time(out) >= time(fill)) ? 'empty' : 'full';
    return { state, at: state === 'empty' ? out.at : fill?.at || null, gallons: state === 'empty' ? 0 : fill?.gallons ?? null, lasted: lasted.slice(-3) };
  }
  /** A pair with one tank empty and the other not: the crop gets half its food and nothing looks wrong. */
  function outOfStep(book, d) {
    const states = tanksOf(d).map(t => level(book, t).state);
    return states.length === 2 && states.includes('empty') && !states.every(s => s === 'empty');
  }

  const api = { USUAL_RATIO, TANK_SIZES, all, one, dosatron, save, remove, feedPlace, sourceOf, bedsFed, tanksOf, tankOf, weigh, strength, refill, empty, level, outOfStep };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFDosatrons = api;
})(typeof self !== 'undefined' ? self : this);
