/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A crop put into the grower's list, with no screen attached: which crops can be offered for a typed name, and what is saved for the one
 * taken. A crop of js/commoncrops.js comes with its published figures, under its own id, so that it is one crop whichever page adds it.
 *
 *   LRFCropAdd.offers(eng, listed, text, shown) [{ id, name, common, days }]: listed is the ids in the list already. days: to the first
 *                                               picking, for a common crop; null where nobody publishes them. A crop whose whole name is typed comes first
 *   LRFCropAdd.taken(eng, text, shown)          the crop the text is the name of, there already or offered, or null. shown: how the page writes a name
 *   LRFCropAdd.same(a, b)                       two names are one crop, in the singular or the plural
 *   LRFCropAdd.counted(crop)                    the day its days are counted from, in words: 'planting', 'setting out' or 'sowing'
 *   LRFCropAdd.toSet(id, where)                 what the grower still sets for a common crop, in words. where: 'here' or 'on Crops'
 *   LRFCropAdd.steps(plan, pick)                what is saved: pick is { id }, { id, common: true, days } or { fresh: a new crop }
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./seedlib.js'), require('./commoncrops.js'));
  else root.LRFCropAdd = factory(root.LRFSeedLib, root.LRFCommonCrops);
})(typeof self !== 'undefined' ? self : this, function (SL, Common) {
  'use strict';
  const MOST_DAYS = 3650;
  /** One crop is one name, in the singular or the plural and with or without its accents: a farm's "Shallot" is the common "Shallots". */
  const plain = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '');
  const key = name => SL.norm(plain(name)).replace(/ies$/, 'y').replace(/s$/, '').replace(/e$/, '');
  const same = (a, b) => !!key(a) && key(a) === key(b);
  const unbracketed = name => String(name).replace(/\([^)]*\)/g, ' ');

  /** The common crops this farm hasn't got, by their id or by their name. */
  function common(eng, shown) {
    return Common.list.filter(x => !eng.crop(x.id) && !eng.crops().some(c => same(c.name, x.name) || same(shown(c.name), x.name)));
  }
  function offers(eng, listed, text, shown = String) {
    const q = plain(text).trim().toLowerCase(), called = x => [x.name, shown(x.name)], said = x => called(x).some(n => plain(n).toLowerCase().includes(q) || same(n, q));
    const whole = x => called(x).some(n => same(n, q));
    const known = eng.crops().filter(c => !listed.has(c.id) && said(c)).map(c => ({ id: c.id, name: c.name, common: false, days: null }));
    const more = common(eng, shown).filter(said).map(x => ({ id: x.id, name: x.name, common: true, days: Common.record(x.id).dtm || null }));
    return [...known, ...more].sort((a, b) => whole(b) - whole(a) || String(a.name).localeCompare(String(b.name)));
  }
  /** By its whole name first. "Onions" is then the "Onion (bulb)", the one crop it can be; "Cucumber" is neither of two kinds of them. */
  function taken(eng, text, shown = String) {
    const all = [...eng.crops(), ...common(eng, shown)], loose = all.filter(x => same(unbracketed(x.name), text));
    return all.find(x => same(x.name, text) || same(shown(x.name), text)) || (loose.length === 1 ? loose[0] : null);
  }
  const counted = c => (c.plantingMaterial && c.plantingMaterial !== 'seed' ? 'planting' : c.method === 'TP' ? 'setting out' : 'sowing');
  /** With no weeks of picking the engine counts one day, and frees the bed after it. */
  const toSet = (id, where) => (Common.gaps(id).includes('hw') ? `set its price and its harvest period ${where}, or it counts as picked on one day` : `set its price ${where}`);
  /** Days a grower can give: whole ones, from one up. */
  const daysOf = n => (Number.isInteger(n) && n >= 1 && n <= MOST_DAYS ? n : null);
  function steps(plan, pick) {
    const id = pick.fresh ? pick.fresh.id : pick.id, before = plan.settings || {}, had = before.cropTypeList;
    const list = had && had.v === 1 ? had : { v: 1, added: [], removed: [], deleted: [] }, without = L => (L || []).filter(x => x !== id);
    const listed = { kind: 'settings', before, after: { ...before, cropTypeList: { ...list, added: [...without(list.added), id], removed: without(list.removed), deleted: without(list.deleted) } } };
    if (pick.fresh) return [{ kind: 'crop', before: null, after: pick.fresh }, listed];
    if (!pick.common) return [listed];
    // without days the engine would count 30, a figure nobody gave
    const record = Common.record(pick.id), days = record.dtm > 0 ? null : daysOf(pick.days);
    if (!(record.dtm > 0) && !days) throw new Error('Give the days to the first picking.');
    return [{ kind: 'crop', before: (plan.crops || []).find(c => c.id === id) || null, after: days ? { ...record, dtm: days } : record }, listed];
  }
  return { offers, taken, same, counted, toSet, steps, daysOf };
});
