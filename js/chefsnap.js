/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Chef snapshot: what one restaurant's chef link is allowed to know (chef link, stage 1).
 *
 * The farm builds a snapshot for one restaurant and publishes it to that restaurant's link (#712). This file is the contract:
 * `clean` copies only the fields a chef may see, so a snapshot can never carry the farm's whole harvest, another buyer,
 * a cost or a private note, whatever the farm side handed it. `audit` says what is wrong with a snapshot in plain words.
 *
 * Shape (v 1):
 *   { v: 1, sample?: true, updated: 'YYYY-MM-DD',
 *     farm: { name, grower, phone? }, restaurant: { id, name },   phone: the farm's number for the chef's text key, digits only
 *     mondays: ['YYYY-MM-DD', …],               every Monday of the season, in order, one week apart
 *     crops: [{ id, name, unit, price, kind: 'veg' | 'flower', photo, weekly: [amount per Monday],
 *               min?: the smallest weekly amount worth promising, countWord?: [one, many]
               (for crops sold 'each': ['bulb', 'bulbs']), varieties?: [{ id, name, photo, weeks?: number[], weekly?: number[], price?: number }] }],
 *     trays?: { photo, mixes: [{ id, name, photo, price, weekly: [trays per Monday] }] },   microgreens by the tray, each with its price
               and this restaurant's trays a week
 *     monthPhotos?: { 'YYYY-MM': photo },
 *     kinds?: ['veg' | 'flower' | 'micro'] }     what the farm offers this restaurant; absent means all
 * A crop or mix handed in as `empty` stays with every amount 0, so that what a kitchen has asked of it is not lost with its harvest.
 * Amounts are this restaurant's share, never the farm's total. A price of 0 or less means "not set" and is dropped.
 */
(function (root) {
  'use strict';
  const UNITS = ['lb', 'head', 'bunch', 'stem', 'each', 'pint', 'oz'];
  const KINDS = ['veg', 'flower'];
  const DAY = 86400000;
  const text = (s, n) => typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : '';
  const key = s => typeof s === 'string' && /^[a-z0-9_-]{1,60}$/i.test(s) ? s : '';
  const iso = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) ? s : '';
  const monday = s => iso(s) && new Date(s + 'T00:00:00Z').getUTCDay() === 1;
  const amount = n => Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : 0;

  function cleanCrop(c, weeks) {
    const price = Number(c.price);
    const weekly = Array.from({ length: weeks }, (_, i) => amount(Number((c.weekly || [])[i])));
    const out = {
      id: key(c.id),
      name: text(c.name, 40),
      unit: UNITS.includes(c.unit) ? c.unit : '',
      price: Number.isFinite(price) && price > 0 ? Math.round(price * 100) / 100 : 0,
      kind: KINDS.includes(c.kind) ? c.kind : 'veg',
      photo: key(c.photo),
      weekly,
    };
    const min = Number(c.min);
    if (Number.isFinite(min) && min > 0) out.min = Math.round(min * 10) / 10;
    if (Array.isArray(c.countWord) && c.countWord.length === 2 && c.countWord.every(w => text(w, 20))) out.countWord = c.countWord.map(w => text(w, 20));
    const varieties = [];
    for (const v of Array.isArray(c.varieties) ? c.varieties : []) {
      if (!v || !key(v.id) || !text(v.name, 40)) continue;
      const item = { id: key(v.id), name: text(v.name, 40), photo: key(v.photo) };
      // Week indexes are relative to this season's fixed Monday list.
      // Weekly figures are this kitchen's own share, never the farm's total. A second planting can leave a gap.
      if (v.weeks != null) {
        if (!Array.isArray(v.weeks)) continue;
        item.weeks = [...new Set(v.weeks.filter(i => Number.isInteger(i) && i >= 0 && i < weeks && weekly[i] > 0))].sort((a, b) => a - b);
        if (!item.weeks.length) continue;
      }
      if (v.weekly != null) {
        if (!Array.isArray(v.weekly)) continue;
        const listed = item.weeks ? new Set(item.weeks) : null;
        item.weekly = Array.from({ length: weeks }, (_, i) => {
          if (listed && !listed.has(i)) return 0;
          return Math.min(amount(Number(v.weekly[i])), weekly[i]);
        });
      }
      if (v.price != null) {
        const vp = typeof v.price === 'boolean' ? NaN : Math.round(Number(v.price) * 100) / 100;
        if (Number.isFinite(vp) && vp > 0) item.price = vp;
      }
      varieties.push(item);
    }
    if (varieties.length) out.varieties = varieties;
    return out;
  }

  /** A copy holding only what a chef may see. Unknown fields are dropped, never passed through. */
  function clean(snap) {
    if (!snap || typeof snap !== 'object') throw new Error('A chef snapshot must be an object.');
    const mondays = (Array.isArray(snap.mondays) ? snap.mondays : []).filter(monday);
    const none = new Set([snap.crops, snap.trays && snap.trays.mixes].flatMap(list => (Array.isArray(list) ? list : [])).filter(c => c && c.empty === true).map(c => key(c.id)));
    const crops = (Array.isArray(snap.crops) ? snap.crops : []).map(c => cleanCrop(c || {}, mondays.length))
      .filter(c => c.id && c.name && c.unit && c.price > 0 && (c.weekly.some(Boolean) || none.has(c.id)));
    const out = {
      v: 1,
      updated: iso(snap.updated),
      farm: { name: text(snap.farm && snap.farm.name, 60), grower: text(snap.farm && snap.farm.grower, 30) },
      restaurant: { id: key(snap.restaurant && snap.restaurant.id), name: text(snap.restaurant && snap.restaurant.name, 60) },
      mondays,
      crops,
    };
    const phone = String((snap.farm && snap.farm.phone) || '').replace(/\D/g, '');
    if (phone.length >= 10 && phone.length <= 15) out.farm.phone = phone;
    if (snap.sample === true) out.sample = true;
    const kinds = (Array.isArray(snap.kinds) ? snap.kinds : []).filter(k => ['veg', 'flower', 'micro'].includes(k));
    if (kinds.length) {
      out.kinds = [...new Set(kinds)];
      out.crops = out.crops.filter(c => out.kinds.includes(c.kind));
    }
    const mixes = (snap.trays && Array.isArray(snap.trays.mixes) ? snap.trays.mixes : []).map(m => {
      const price = Number(m && m.price);
      return { id: key(m && m.id), name: text(m && m.name, 40), photo: key(m && m.photo), price: Number.isFinite(price) && price > 0 ? Math.round(price * 100) / 100 : 0,
        weekly: Array.from({ length: mondays.length }, (_, i) => Math.floor(amount(Number(((m && m.weekly) || [])[i])))) };
    }).filter(m => m.id && m.name && m.price > 0 && (m.weekly.some(Boolean) || none.has(m.id)));
    if (mixes.length && (!out.kinds || out.kinds.includes('micro'))) out.trays = { photo: key(snap.trays.photo) || mixes[0].photo, mixes };
    if (snap.monthPhotos && typeof snap.monthPhotos === 'object') {
      const photos = {};
      for (const [k, v] of Object.entries(snap.monthPhotos)) if (/^\d{4}-\d{2}$/.test(k) && key(v)) photos[k] = v;
      out.monthPhotos = photos;
    }
    return out;
  }

  /** What is wrong with a snapshot, in plain words; empty when it is fit to publish. */
  function audit(snap) {
    const problems = [];
    const s = snap || {};
    const mondays = Array.isArray(s.mondays) ? s.mondays : [];
    if (!s.restaurant || !key(s.restaurant.id) || !text(s.restaurant.name, 60)) problems.push('No restaurant named.');
    if (!mondays.length) problems.push('No weeks in the season.');
    if (mondays.some(m => !monday(m))) problems.push('A week does not start on a Monday.');
    for (let i = 1; i < mondays.length; i++) if (Date.parse(mondays[i]) - Date.parse(mondays[i - 1]) !== 7 * DAY) { problems.push('The weeks are not one week apart from ' + mondays[i - 1] + '.'); break; }
    const crops = Array.isArray(s.crops) ? s.crops : [];
    for (const c of crops) {
      const name = text(c && c.name, 40) || '(unnamed crop)';
      if (!(Number(c && c.price) > 0)) problems.push(name + ': no price set, left off the link.');
      if (!UNITS.includes(c && c.unit)) problems.push(name + ': unit "' + (c && c.unit) + '" is not one a chef can order by.');
      if (Array.isArray(c && c.weekly) && c.weekly.length !== mondays.length) problems.push(name + ': ' + c.weekly.length + ' weekly amounts for ' + mondays.length + ' weeks.');
      for (const v of Array.isArray(c && c.varieties) ? c.varieties : []) {
        const vName = text(v && v.name, 40) || '(unnamed variety)';
        if (v && v.weekly != null) {
          if (!Array.isArray(v.weekly) || v.weekly.length !== mondays.length) problems.push(name + ' · ' + vName + ': weekly amounts do not match ' + mondays.length + ' weeks.');
          else if (Array.isArray(c.weekly) && v.weekly.some((q, i) => !(Number.isFinite(q) && q >= 0 && q <= c.weekly[i]))) problems.push(name + ' · ' + vName + ': weekly amount exceeds the crop offer.');
        }
        if (v && v.price != null && !(Number.isFinite(Number(v.price)) && Number(v.price) > 0)) problems.push(name + ' · ' + vName + ': invalid price.');
      }
    }
    const ids = crops.map(c => c && c.id);
    if (new Set(ids).size !== ids.length) problems.push('Two crops share an id.');
    return problems;
  }

  /** Every field name in an object, at any depth: used to prove a cleaned snapshot carries nothing else. */
  function fieldNames(o, into = new Set()) {
    if (Array.isArray(o)) for (const x of o) fieldNames(x, into);
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { into.add(k); fieldNames(v, into); }
    return into;
  }

  const ALLOWED = new Set(['v', 'sample', 'updated', 'farm', 'name', 'grower', 'phone', 'restaurant', 'id', 'mondays', 'crops', 'unit', 'price', 'kind', 'photo', 'min', 'countWord', 'weekly', 'weeks', 'varieties', 'trays', 'mixes', 'monthPhotos', 'kinds']);
  /** Field names outside the contract, other than month keys of monthPhotos. */
  function stray(snap) {
    const months = new Set(Object.keys((snap && snap.monthPhotos) || {}));
    return [...fieldNames(snap)].filter(k => !ALLOWED.has(k) && !months.has(k));
  }

  const api = { clean, audit, stray, UNITS };
  root.LRFChefSnap = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
