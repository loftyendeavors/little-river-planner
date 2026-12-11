/* Features: whole parts of the planner switched on or off for one farm (#342). Rules only; the sheet is js/featuresview.js.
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
  /** The parts offered in the sheet, in its order. owner: kept for the owner's own farm in 2027; not offered on a friend's. */
  const LIST = [
    { key: 'water', name: 'Water and feed', line: 'Irrigation and fertilizer records by garden: a Water page, refills on Tasks, fertilizer on Supplies.', owner: true },
    { key: 'climate', name: 'Climate', line: 'Greenhouse climate from the house controller: readings, set points and what to set next.', owner: true }
  ];
  /** Every key a plan keeps. towers and crates are written now (off on a new plan) and offered once a build hides them. */
  const KEYS = ['water', 'climate', 'towers', 'crates'];
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  /** True where this browser is signed in to a friend's farm of the sync service: its address ends /f/<name>. */
  function friends(url) {
    let path = '';
    try { path = new URL(String(url || '')).pathname; } catch (_) { return false; }
    return /(^|\/)f\/[^/]+\/?$/.test(path);
  }
  const ownerOnly = key => LIST.some(f => f.key === key && f.owner);
  /** Is a part on, on this plan? friend: the browser is signed in to a friend's farm. */
  function on(plan, key, friend) {
    if (friend && ownerOnly(key)) return false;
    const kept = isObj(plan) && isObj(plan.settings) && isObj(plan.settings.features) ? plan.settings.features[key] : undefined;
    return kept !== false;
  }
  /** The rows the sheet offers. */
  const rows = friend => LIST.filter(f => !(friend && f.owner));
  /** The switches a new plan starts with: every part off. */
  const blank = () => Object.fromEntries(KEYS.map(key => [key, false]));
  /** The plan's settings with one switch set; every other key, of features or of settings, as it was. */
  function set(settings, key, yes) {
    const was = isObj(settings) ? settings : {}, features = isObj(was.features) ? was.features : {};
    return { ...was, features: { ...features, [key]: !!yes } };
  }
  root.LRFFeatures = { LIST, KEYS, friends, on, rows, blank, set };
})(typeof window !== 'undefined' ? window : globalThis);
