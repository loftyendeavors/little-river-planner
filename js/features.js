/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Features: whole parts of the planner switched on or off for one farm (#342). Rules only; the switches are on the farm's page, js/farmpage.js.
 *
 * The switches are kept in the plan, at settings.features.<key>, so that every device on a farm agrees once it syncs. Off hides
 * a part; nothing it recorded is deleted, and it all comes back when the part is switched on again.
 *
 * A key the plan does not hold reads on: every plan made before this build, the owner's among them, looks as it did. A new plan
 * writes every key off (blank()). On a friend's farm in the sync service (a browser signed in at /f/<name>, #279 and #329),
 * a part kept for the owner's own farm reads off whatever the plan says, and its row is not offered: that mark is the browser's
 * sign-in to the service, not something a plan file can say.
 */
(function (root) {
  'use strict';
  /** The parts offered on the farm's page, in its order. owner: kept for the owner's own farm in 2027; not offered on a friend's. */
  const LIST = [
    { key: 'climate', name: 'Greenhouse climate', line: 'Greenhouse climate from the house controller: readings, set points and what to set next.', owner: true },
    { key: 'water', name: 'Water and feed', line: 'Irrigation and fertilizer records by garden: a Water page, refills on Tasks, fertilizer on Supplies.', owner: true },
    { key: 'towers', name: 'Towers', line: 'Aeroponic towers by site: tower gardens, rockwool sheets in the nursery, tower days on Crop data.' },
    { key: 'crates', name: 'Crates and pots', line: 'Crops in crates and pots: container groups, their types, and crates sheltered on the benches.' }
  ];
  /** Every key a plan keeps. */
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
  const rows = friend => LIST.filter(f => !(friend && f.owner));
  /** The switches a new plan starts with: every part off. */
  const blank = () => Object.fromEntries(KEYS.map(key => [key, false]));
  /** The plan's settings with one switch set; every other key, of features or of settings, as it was. */
  function set(settings, key, yes) {
    const was = isObj(settings) ? settings : {}, features = isObj(was.features) ? was.features : {};
    return { ...was, features: { ...features, [key]: !!yes } };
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
  root.LRFFeatures = { LIST, KEYS, friends, on, rows, blank, set, view, seenPlan };
})(typeof window !== 'undefined' ? window : globalThis);
