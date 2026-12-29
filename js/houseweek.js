/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What Climate says of a house's week (#1014): the farm model's one move, in the words Water and the farm walk use for it, and the air it holds the house at.
 * It words what js/farmweek.js worked out from the plan and works out no figure of its own; nothing is kept, sent or drawn here.
 *
 * say({ week, over, notKnown, steer, silent }) gives { title, says: [sentences], air: { night, day, from: { night, day } } or null }.
 *   week, notKnown: a house's from farmWeek. over: the air of today once a move of a few days has run, or null. steer: the grower's own lever on the controller, { lean, speed }. others: crops here that have no climate figures, by name. silent: why the house can't be read, or ''.
 * weekOf(eng, farm, gardenId, day) is { week, over, others, notKnown } out of farmWeek's answer; now(gardenId) the same for the plan on the page, today.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const F = node ? require('./farmcore.js') : root.LRFCore;
  const FW = node ? require('./farmweek.js') : root.LRFFarmWeek;
  const Q = node ? require('./equipment.js') : root.LRFEquipment;
  const ON = { climate: 'on the air', water: 'on the water', feed: 'in the feed', hand: 'by hand' };
  const stop = text => (/[.!?]$/.test(text) ? text : text + '.');
  const cropsOf = list => list.map(c => F.MOVE_CROP_LABELS[c]?.plural || c).join(' and ');
  /** Crops by the figures they go by, where full-size and cherry tomatoes are one. */
  const kindsOf = list => list.map(x => (x.crop === 'tomato' ? 'tomatoes' : cropsOf([x.crop]))).join(' and ');

  /** Whether the grower's own lever asks for something else than the move does. Its lean is warmer days, toward fruit, or cooler ones, toward leaf, and one step of it is as far as a move goes. */
  function ownLever(steer, step) {
    const { lean = 0, speed = 0 } = steer || {};
    if (!lean && !speed) return false;
    return !(step && !speed && !step.night && lean === Math.sign(step.day));
  }

  function say({ week, over = null, notKnown = [], others = [], steer, silent = '' }) {
    const only = (title, ...says) => ({ title, says: says.filter(Boolean).map(stop), air: null });
    if (silent) return only('No advice now', silent);
    if (!week) return only('No advice for these crops', notKnown.includes('steered-crop') ? 'None of them has climate figures yet' : 'The plan does not say what this house needs');
    const d = F.digest(week), c = over || week.rows.climate, { move } = week, first = move.kind === 'move' ? move.first : null;
    if (week.mode === 'guard' || d.status === 'cant-tell') return only(d.say.plant, d.say.action);
    // no move for want of a walk; what the plants told at midday still has its say
    const unwalked = move.kind === 'none' && notKnown.includes('walk') && !week.rows.water.some(z => z.call?.why === 'turgor');
    const title = first ? `${first.label}, ${ON[first.lever]}` : unwalked ? 'Not walked yet this week' : d.headline;
    if (ownLever(steer, c.step)) return only('On your setting', 'You moved this house’s lever, so its air follows that', first ? `The week’s move is ${title}` : '');
    if (c.status === 'clash') return only('No air suits these crops together', `${stop(kindsOf(c.crops))} What one needs is past what the other can stand`);
    if (c.status !== 'ok') return only(title, d.say.plant, d.say.action === title ? '' : d.say.action);
    const says = first ? [d.say.plant, first.how, first.alsoReaches.length ? `The ${cropsOf(first.alsoReaches)} get it too` : '', over ? 'Those days are over: the air is back where their age and the light put it' : c.step ? '' : 'The air stays where their age and the light put it']
      : unwalked ? ['No move is made until it is. The air stays where their age and the light put it'] : [d.say.plant, d.say.action === title ? '' : d.say.action];
    if (c.compromise) says.push(`One air for the ${kindsOf(c.compromise)}, between what each would want alone`);
    if (others.length) says.push(`${others.join(' and ')} ${others.length > 1 ? 'have' : 'has'} no climate figures yet, so this air leaves ${others.length > 1 ? 'them' : 'it'} out`);
    if (notKnown.includes('forecast')) says.push('No forecast is read, so middling light is taken');
    // what it would be without the move, where nothing else holds the figure back
    const from = key => (c.step && c[key].layers.move && !c[key].layers.protection ? c[key].target - c[key].layers.move : null);
    return { title, says: says.filter(Boolean).map(stop), air: { night: c.night.target, day: c.day.target, from: { night: from('night'), day: from('day') } } };
  }

  function weekOf(eng, farm, gardenId, day) {
    const week = farm.weeks[gardenId] || null, unit = F.units(eng, gardenId, day, farm.links).climate, first = week?.move.kind === 'move' ? week.move.first : null, days = first?.step && first.lands.days;   // the move's own days: read again later in the week, the row of that day has no step left
    const over = days && !days.includes(day) ? F.climateFor(unit, { sun: week.rows.climate.sun }) : null;
    return { week, over, others: [...new Set(unit.occupants.filter(o => !o.crop).map(o => eng.crop(o.cropId).name))], notKnown: farm.notKnown[gardenId] || [] };
  }

  let kept = null;
  /** A house's week. Working out the farm's takes a moment on a phone, so it is done again only when the plan, the day, the weather or the air read changes. */
  function now(gardenId) {
    const { state } = root.LRFApp, eng = state.engine, day = Q.farmDayOf(Date.now(), Q.farmTimeZone(state.plan)), opts = FW.weekOpts(eng, day), mark = JSON.stringify([day, opts.houseAir, opts.forecast]);
    if (kept?.eng !== eng || kept.mark !== mark) kept = { eng, mark, farm: FW.farmWeek(eng, day, opts) };
    return weekOf(eng, kept.farm, gardenId, day);
  }

  const api = { say, weekOf, now };
  if (node) module.exports = api;
  else root.LRFHouseWeek = api;
})(typeof window !== 'undefined' ? window : globalThis);
