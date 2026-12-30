/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Features: whole parts of the planner switched on or off for one farm (#342). Rules only; the switches are on the farm's page, js/farmparts.js.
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
   * within: the pages of this part go with that one. A farm can have its houses without the controller's pages, so it keeps a switch of
   * its own, offered only while it is off: once on, Greenhouses is the one switch for both.
   * needs: its pages stand among those of these parts, so its switch is offered only while one of them is on.
   */
  const LIST = [
    { key: 'greenhouses', name: 'Greenhouses', line: 'Heated houses and tunnels: their gardens, what grows in them, and their climate.' },
    { key: 'climate', name: 'Greenhouse climate', line: 'Greenhouse climate from the house controller: readings, set points and what to set next.', owner: true, within: 'greenhouses' },
    { key: 'water', name: 'Irrigation and feed', line: 'Irrigation and fertilizer records by garden: a Water page, refills on Tasks, the fertilizer shelf.', owner: true },
    { key: 'towers', name: 'Towers', line: 'Aeroponic towers by site: tower gardens, rockwool sheets in the nursery, tower days on Crops.' },
    { key: 'crates', name: 'Crates and pots', line: 'Crops in crates and pots: container groups, their types, and when sheltered crates go out.' },
    { key: 'nursery', name: 'Nursery', line: 'The week’s sowings tray by tray, the benches, live trays and supplies. Left out, what is sown and when still stands on Today.' },
    { key: 'restaurants', name: 'Restaurants', line: 'The kitchens you sell to: what they ask for, their own pages, and their orders from picking to invoice.' },
    { key: 'pests', name: 'Pests and diseases', line: 'What was seen, sprayed and released, bed by bed, and each house’s disease risk. Left out, the farm walk still asks what you find.', needs: ['climate', 'water'] }
  ];
  /** The keys a new plan writes. Greenhouses is not one: a new farm's first tunnel is drawn on the ground like any other garden. */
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
  const partOn = key => LIST.find(f => f.key === key) || {};
  /** Is a part on, on this plan? friend: the browser is signed in to a friend's farm. */
  function on(plan, key, friend) {
    const { owner, within } = partOn(key);
    if ((friend && owner) || (within && !on(plan, within, friend))) return false;
    const kept = isObj(plan) && isObj(plan.settings) && isObj(plan.settings.features) ? plan.settings.features[key] : undefined;
    return kept !== false;
  }
  /** The parts a farm is offered; with its plan, only those that carry a switch of their own on the page now. */
  const rows = (friend, plan) => LIST.filter(f => !(friend && f.owner) && !(plan && f.needs && !f.needs.some(key => on(plan, key, friend))) && !(plan && f.within && (on(plan, f.key, friend) || !on(plan, f.within, friend))));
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
  /** Does a picking of a planting on a day (YYYY-MM-DD) count? One from a part that is off counts where it was picked before the switch, as in the forecast. */
  function counts(eng, p, date) {
    const day = offFrom(eng.plan, partOf(eng, eng.bedOf(p.bedId)));
    return day === null || date < day;
  }
  /**
   * What a screen may draw, with Greenhouses, Towers or Crates and containers off (#355): tests of a space, a garden and a planting. A
   * screen asks these before it draws; nothing is left out of the plan, of the engine or of any list an edit is built from, so an edit
   * made while a part is hidden cannot drop one of its records. A garden is hidden when it holds spaces and every one of them is hidden,
   * or when it holds none and is of a kind that is off. A planting is hidden when its space is; one waiting for a space shows.
   * inGarden(id): may what names this garden show (a zone, a watering, a meter)? What names none, or one no longer on the plan, does.
   * env(name): may a place of the crop figures ('field', 'tunnel', 'heated', 'tower') be named?
   * eng: the engine (js/engine.js) of the plan as it stands.
   */
  const ALL = Object.freeze({ greenhouses: true, towers: true, crates: true, all: true, bed: () => true, garden: () => true, inGarden: () => true, planting: () => true, env: () => true });
  const HOUSES = ['greenhouse', 'tunnel'];
  const views = new WeakMap();
  function view(eng, friend) {
    const plan = eng && eng.plan, greenhouses = on(plan, 'greenhouses', friend), towers = on(plan, 'towers', friend), crates = on(plan, 'crates', friend);
    if (greenhouses && towers && crates) return ALL;
    const memo = views.get(eng), mark = `${greenhouses}${towers}${crates}`;
    if (memo && memo.mark === mark) return memo.view;
    const shown = { greenhouses, towers, crates }, bed = b => !b || shown[partOf(eng, b)] !== false;
    const kept = new Map();
    for (const b of (plan && plan.beds) || []) {
      const was = kept.get(b.gardenId) || { any: false, shown: false };
      kept.set(b.gardenId, { any: true, shown: was.shown || bed(b) });
    }
    const garden = g => {
      if (!g) return true;
      if (!towers && g.type === 'towers') return false;
      const k = kept.get(g.id);
      return k && k.any ? k.shown : greenhouses || !HOUSES.includes(g.type);
    };
    const gardens = new Map(((plan && plan.gardens) || []).filter(Boolean).map(g => [g.id, g])), inGarden = id => garden(gardens.get(id));
    const planting = p => !p || !p.bedId || bed(eng.bedOf(p.bedId));
    const places = new Set(((plan && plan.beds) || []).filter(bed).map(eng.envOf));   // a crate that is shown may stand in a house
    const env = name => (name === 'tower' ? towers : !['heated', 'tunnel'].includes(name) || greenhouses || places.has(name));
    const out = Object.freeze({ greenhouses, towers, crates, all: false, bed, garden, inGarden, planting, env });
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
  /**
   * Words about raising seedlings, for a farm with the Nursery left out: its trays are still sown on their day, so they are said by the
   * tray and not by the place. "Sow in nursery" is "Sow in trays", "nursery days" are "tray days".
   */
  const trayWords = (text, nursery) => (nursery || typeof text !== 'string' ? text : text
    .replace(/\b([Ii]n) (?:the )?[Nn]ursery\b/g, '$1 trays')
    .replace(/\b([Nn])ursery(?= (?:days?|weeks?|tasks|figures|sow|sowing)\b)/g, (_, n) => (n === 'N' ? 'Tray' : 'tray'))
    .replace(/\b([Nn])ursery\b/g, (_, n) => (n === 'N' ? 'Trays' : 'trays')));
  root.LRFFeatures = { LIST, KEYS, friends, on, rows, blank, set, offFrom, partOf, counts, view, seenPlan, trayWords };
  if (typeof module === 'object' && module.exports) module.exports = root.LRFFeatures;
})(typeof window !== 'undefined' ? window : globalThis);
