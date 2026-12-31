/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The nitrogen and the potash a crop was fed, side by side, as a garden's card on Water and a bed's card on the Map show them. They are two
 * figures and never one: a bed can have all its nitrogen and be short of potash. The figures are js/cropfeed.js's; nothing here works one out. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, C = root.LRFCropFeed, T = root.LRFCropTargets, D = root.LRFDosatrons, P = root.LRFParts;
  const { h, num } = UI;
  const NAMES = { n: 'Nitrogen', k: 'Potassium (K₂O)' };
  const monthDay = iso => root.LRFEngine.s2d(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const book = () => App.state.plan.lrfNext?.waterFeed || {};
  const today = () => root.LRFEquipment.farmDayOf(Date.now(), root.LRFEquipment.farmTimeZone(App.state.plan));

  function figure(k, x, provisional) {
    const name = h('em', NAMES[k]);
    if (x.have === null) return h('span', { dataset: { food: k } }, h('span', name), h('span', 'Not known'));
    const pounds = h('b', num(x.have, 0));
    if (x.percent === null) return h('span', { dataset: { food: k } }, h('span', name), h('span', pounds, ' lb/acre'), h('span', 'No target yet'));
    return h('span', { dataset: { food: k } }, h('span', name, h('span', `${num(Math.floor(x.percent), 0)}%`)), h('span', pounds, ` of ${num(x.goal, 0)} lb/acre`),
      h('i', { 'aria-hidden': 'true' }, h('s', { style: { width: `${Math.min(100, x.percent)}%` } })), provisional ? h('span', 'Provisional') : null);
  }
  /** The line under the two: the targets reached, when the others are at the last week's rate or the pounds they stop at, and any feeding left out. */
  function line(x) {
    const foods = [['nitrogen', x.n], ['potassium', x.k]], and = of => of.map(f => f[0]).join(' and '), up = words => words.replace(/^./, c => c.toUpperCase());
    const there = foods.filter(f => f[1].reached), on = foods.filter(f => f[1].on), by = foods.filter(f => f[1].by !== null);
    return [there.length ? `${up(and(there))} target${there.length > 1 ? 's' : ''} reached` : '',
      on.length ? `At last week’s rate ${on.map((f, i) => `${f[0]} ${i ? '' : 'gets there '}about ${monthDay(f[1].on)}`).join(' and ')}` : '',
      by.length ? `By the last pick, ${monthDay(x.last)}, ${by.map((f, i) => `${f[0]} ${i ? '' : 'stops '}near ${num(f[1].by, 0)}`).join(' and ')}` : '',
      !x.unknown ? '' : foods.every(f => f[1].have === null) ? 'Its waterings don’t say what feed they carried' : 'Some waterings don’t say what feed they carried, so they aren’t counted',
      x.organic ? `Organic fertilizer counts at ${num(C.FIRST_YEAR * 100, 0)}% of its nitrogen` : '',
      x.compost ? 'Compost’s nitrogen isn’t counted' : ''].filter(Boolean).join('. ');
  }
  /** The two figures, or null where no crop is in the soil. Where nothing was written down it says so: a bed with no record isn't known to have had nothing. */
  function draw(x, foot) {
    if (!x) return null;
    if (!x.feedings) return h('span.np-fed', { dataset: { hook: 'crop-feed' } }, h('small', 'No feed or watering written down for this crop yet'));
    const words = line(x);
    return h('span.np-fed', { dataset: { hook: 'crop-feed' } }, C.FOODS.map(k => figure(k, x[k], k === 'k' && x.goal?.provisional)), words ? h('small', words) : null, foot);
  }
  const raiseTo = (p, n, words) => App.updatePlanting(p.id, { raisedN: n }, words);
  /** Under a bed's figures: the key that raises its nitrogen once picking is on plan, and the one that takes it back. */
  function raising(p, x, day) {
    const { goal } = x, eng = App.state.engine, look = { shut: !!App.windowState() };
    if (goal?.raised) return h('span.np-fed-raise', h('small', `Raised by hand from ${num(goal.start)}`), P.key(`Back to ${num(goal.start)}`, () => raiseTo(p, null, `Nitrogen target back to ${num(goal.start)} lb/acre`), { ...look, hook: 'feed-lower' }));
    const can = T.offer(eng, p, goal, day);
    return can ? h('span.np-fed-raise', h('small', `Picked ${num(can.picked, 0)} lb, ${num(can.planned, 0)} planned by now`), P.key(`Raise nitrogen to ${num(can.to)}`, () => raiseTo(p, can.to, `Nitrogen target raised to ${num(can.to)} lb/acre`), { ...look, hook: 'feed-raise' })) : null;
  }
  const GROUND = { bag: 'bags', container: 'pots', tower: 'towers' };
  /** A crop out of the ground has no acre and goes by the grower's own recipe: what is in it and how strong it is, held to no published figure. */
  function offGround(bed) {
    const b = book(), eng = App.state.engine, ground = GROUND[C.growsIn(eng, bed)], d = D.sourceOf(b, bed)?.dosatron;
    if (!ground) return null;
    if (!d) return h('span.np-fed', { dataset: { hook: 'crop-feed' } }, h('small', `In ${ground}: goes by your own recipe`));
    const { n } = D.strength(b, d), mix = [...new Set(D.tanksOf(d).flatMap(t => Object.keys(D.mixOf(b, d, t.slot) || {})))].map(id => (b.products?.[id] || D.PRODUCTS[id])?.name).filter(Boolean).join(', ');
    const says = [mix, n == null ? '' : `${num(n, 0)} ppm nitrogen`, d.ec > 0 ? `EC ${num(d.ec, 1)}` : ''].filter(Boolean).join(', ');
    return h('span.np-fed', { dataset: { hook: 'crop-feed' } }, h('small', `In ${ground}, on your own recipe${says ? `: ${says}` : ''}`));
  }
  // a garden's cards are drawn again at every press on the page, and its figures move only with the plan or the day
  let kept = {};
  function garden(id) {
    const eng = App.state.engine, b = book(), day = today();
    if (kept.eng !== eng || kept.b !== b || kept.day !== day) kept = { eng, b, day, of: new Map() };
    if (!kept.of.has(id)) kept.of.set(id, C.ofGarden(eng, b, id, day));
    const beds = eng.plan.beds.filter(x => x.gardenId === id && x.active !== false && eng.plantingsIn(x.id).length);
    return draw(kept.of.get(id)) || (beds.length && new Set(beds.map(x => C.growsIn(eng, x))).size === 1 ? offGround(beds[0]) : null);
  }
  /** A bed's own block. A crew's copy holds no waterings, so nothing is said there. */
  function planting(p) {
    if (!App.feature('water') || App.crew) return null;
    const eng = App.state.engine, bed = eng.bedOf(p.bedId), day = today();
    if (bed && C.growsIn(eng, bed) !== 'soil') return offGround(bed);
    const x = C.ofPlanting(eng, book(), p, day);
    return x && draw(x, raising(p, x, day));
  }

  root.LRFCropFeedView = { garden, planting, draw };
})(window);
