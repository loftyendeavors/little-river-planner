/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Features: whole parts of the planner switched on or off for one farm (#342). Rules only; the switches are on the farm's page, js/farmpage.js.
 *
 * The switches are kept in the plan, at settings.features.<key>, so that every device on a farm agrees once it syncs. Off hides
 * a part; nothing it recorded is deleted, and it all comes back when the part is switched on again.
 *
 * A key the plan does not hold reads on: a plan made before the switches existed looks as it did. A new plan
 * writes every key it offers off (blank()). On a friend's farm in the sync service (a browser signed in at /f/<name>, #279 and #329),
 * a part kept for the owner's own farm reads off whatever the plan says, and its row is not offered: that mark is the browser's
 * sign-in to the service, not something a plan file can say.
 *
 * With a part off, the forecast (js/forecast.js) counts what was picked of it before it was left out, and nothing after. So the
 * day it was switched off is kept beside the switch, at settings.features.<key>Off: read against today's date instead, the harvest
 * of a closed house would come back into the revenue a day at a time. Beside it, not in a list of its own: two devices are joined
 * key by key only inside an object that both of them hold, and a list that comes and goes would lose a day the switch still needs.
 */
(function (root) {
  'use strict';
  /**
   * The parts, in the order of the farm's page. owner: kept for the owner's own farm in 2027; not offered on a friend's.
   * unseen: its rules are here and its switch is not on the page yet, nor in a new plan: a part that starts off with no switch to
   * bring it back would take a new farm's crops out of the forecast for good.
   */
  const LIST = [
    { key: 'climate', name: 'Greenhouse climate', line: 'Greenhouse climate from the house controller: readings, set points and what to set next.', owner: true },
    { key: 'water', name: 'Water and feed', line: 'Irrigation and fertilizer records by garden: a Water page, refills on Tasks, fertilizer on Supplies.', owner: true },
    { key: 'towers', name: 'Towers', line: 'Aeroponic towers by site: tower gardens, rockwool sheets in the nursery, tower days on Crops.' },
    { key: 'crates', name: 'Crates and pots', line: 'Crops in crates and pots: container groups, their types, and crates sheltered on the benches.' },
    { key: 'greenhouses', name: 'Greenhouses', unseen: true },
    { key: 'nursery', name: 'Nursery', unseen: true },
    { key: 'restaurants', name: 'Restaurants', unseen: true },
    { key: 'pests', name: 'Pests and diseases', unseen: true }
  ];
  /** The keys a new plan writes. */
  const KEYS = ['water', 'climate', 'towers', 'crates'];
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  /** True where this browser is signed in to a friend's farm of the sync service: its address ends /f/<name>. */
  function friends(url) {
    if (!url) return false;
    const raw = typeof url === 'string' ? url : String(url);
    if (!raw.includes('f/')) return false;
    let path = '';
    try { path = new URL(raw).pathname; } catch (_) { return false; }
    return /(^|\/)f\/[^/]+\/?$/.test(path);
  }
  const ownerOnly = key => LIST.some(f => f.key === key && f.owner);
  /** Is a part on, on this plan? friend: the browser is signed in to a friend's farm. */
  function on(plan, key, friend) {
    if (friend && ownerOnly(key)) return false;
    const kept = isObj(plan) && isObj(plan.settings) && isObj(plan.settings.features) ? plan.settings.features[key] : undefined;
    return kept !== false;
  }
  /** The parts the page offers. */
  const rows = friend => LIST.filter(f => !f.unseen && !(friend && f.owner));
  /** The switches a new plan starts with: every part off. */
  const blank = () => Object.fromEntries(KEYS.map(key => [key, false]));
  /** The plan's settings with one switch set, off from `day` (YYYY-MM-DD); every other key, of features or of settings, as it was. */
  function set(settings, key, yes, day) {
    const was = isObj(settings) ? settings : {}, { [key + 'Off']: _, ...features } = isObj(was.features) ? was.features : {};
    return { ...was, features: { ...features, [key]: !!yes, ...(!yes && day ? { [key + 'Off']: day } : {}) } };
  }
  /**
   * From which day a part is left out: null while it is on, else its day (YYYY-MM-DD), or '' where the plan holds none. A part off
   * with no day gives nothing at all: it was never on, or was switched off before the day was kept.
   */
  function offFrom(plan, key) {
    if (on(plan, key)) return null;
    const day = plan.settings.features[key + 'Off'];
    return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
  }
  /**
   * The part whose crops stand in a space, or null where its dollars are on no switch. One part a space, so that no dollar is on two
   * switches: what the space is comes first, its garden second, because tower rows are often kept as greenhouse gardens (for their
   * days and their frost). A bench is no part's: without the Nursery pages its microgreens are still grown and sold.
   */
  function partOf(eng, bed) {
    if (!bed || eng.isRack(bed)) return null;
    if (eng.isTower(bed)) return 'towers';
    if (eng.isCt(bed)) return 'crates';
    const env = eng.envOf(bed);
    return env === 'heated' || env === 'tunnel' ? 'greenhouses' : null;
  }
  /**
   * What a screen may draw, with Towers or Crates and containers off (#355): tests of a space, a garden and a planting. A screen
   * asks these before it draws; nothing is left out of the plan, of the engine or of any list an edit is built from, so an edit
   * made while a part is hidden cannot drop one of its records. A garden is hidden when it is a towers garden with Towers off,
   * or when it holds spaces and every one of them is hidden. A planting is hidden when its space is; one waiting for a space shows.
   * eng: the engine (js/engine.js) of the plan as it stands.
   */
  const ALL = Object.freeze({ towers: true, crates: true, all: true, bed: () => true, garden: () => true, planting: () => true });
  const views = new WeakMap();
  function view(eng, friend) {
    const plan = eng && eng.plan, towers = on(plan, 'towers', friend), crates = on(plan, 'crates', friend);
    if (towers && crates) return ALL;
    const memo = views.get(eng), mark = `${towers}${crates}`;
    if (memo && memo.mark === mark) return memo.view;
    const bed = b => !b || !((!towers && eng.isTower(b)) || (!crates && eng.isCt(b)));
    const kept = new Map();
    for (const b of (plan && plan.beds) || []) {
      const was = kept.get(b.gardenId) || { any: false, shown: false };
      kept.set(b.gardenId, { any: true, shown: was.shown || bed(b) });
    }
    const garden = g => {
      if (!g) return true;
      if (!towers && g.type === 'towers') return false;
      const k = kept.get(g.id);
      return !k || !k.any || k.shown;
    };
    const planting = p => !p || !p.bedId || bed(eng.bedOf(p.bedId));
    const out = Object.freeze({ towers, crates, all: false, bed, garden, planting });
    if (eng && typeof eng === 'object') views.set(eng, { mark, view: out });
    return out;
  }
  /**
   * The plan as a screen that only adds up what it draws sees it (the bench room, the supplies): without the spaces, gardens and
   * plantings view() hides. For reading only: no edit is ever built from it, and the plan itself is never replaced by it.
   */
  function seenPlan(plan, v) {
    if (!v || v.all || !plan) return plan;
    const beds = (plan.beds || []).filter(b => v.bed(b)), kept = new Set(beds.map(b => b.id));
    const gardens = (plan.gardens || []).filter(g => v.garden(g));
    const plantings = (plan.plantings || []).filter(p => !p.bedId || kept.has(p.bedId));
    return { ...plan, gardens, beds, plantings };
  }
  root.LRFFeatures = { LIST, KEYS, friends, on, rows, blank, set, offFrom, partOf, view, seenPlan };
  if (typeof module === 'object' && module.exports) module.exports = root.LRFFeatures;
})(typeof window !== 'undefined' ? window : globalThis);
