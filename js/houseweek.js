/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What Climate says of a house's week (#1014): the farm model's one move, in the words Water and the farm walk use for it, and the air it holds the house at.
 * It words what js/farmweek.js worked out from the plan and works out no figure of its own; nothing is kept, sent or drawn here.
 *
 * say({ week, over, notKnown, steer, silent }) gives { title, says: [sentences], air: { night, day, from: { night, day } } or null }.
 *   week, notKnown: a house's from farmWeek. over: the air of today once a move of a few days has run, or null. steer: the grower's own lever on the controller, { lean, speed }. others: crops here that have no climate figures, by name. silent: why the house can't be read, or ''.
 * told(eng, farm, gardenId, day, more) gives the same week as a record for Scout, who explains it and decides nothing: every word of it is the model's or a plain name for one of its inputs.
 * whatIf(eng, gardenId, day, opts, { crops, look }) is { eng, farm, asked } with those crops read that way on this week's walk: the model is asked again, and the plan is not touched. asked: there is no walk this week, so the look stands alone. other: the model still reads those crops another way.
 * weekOf(eng, farm, gardenId, day) is { week, over, others, notKnown } out of farmWeek's answer; now(gardenId) the same for the plan on the page, today.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const F = node ? require('./farmcore.js') : root.LRFCore;
  const FW = node ? require('./farmweek.js') : root.LRFFarmWeek;
  const Q = node ? require('./equipment.js') : root.LRFEquipment;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
  const K = node ? require('./walklog.js') : root.LRFWalkLog;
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

  // ── the same week, for Scout to explain (#1016) ──
  /** What a move can rest on (farmcore.ENGINE_INPUTS), and what farmWeek can lack that the grower or a service could give, as a grower names them. */
  const RESTS = { forecast: 'the forecast', houseAir: 'how warm the house has been', cropStage: 'the age of the crop', dripFlow: 'the drip flow', pastWater: 'the water it has had', soilMeter: 'the soil meter', ec: 'the salts at the roots', walkSoilDrain: 'the soil and drain on the walk',
    walkBalance: 'how the plants looked on the walk', pastMoves: 'the weeks before', fruitLoad: 'the fruit on the plants', tankStrength: 'the strength of the feed', soilTest: 'the soil test', leafSapTest: 'the leaf or sap test' };
  const LACKS = { walk: 'a walk this week', forecast: 'the forecast', lab: 'a soil test with salts', probe: 'a probe for salts in the soil', 'probe-check': 'lab tests to check the salts probe by', valves: 'which beds share a water valve', 'house-air': 'how warm the house has been',
    'soil-meter': 'a soil meter reading', 'past-water': 'the water it has had', 'leaf-test': 'a leaf or sap test', 'water-ec': 'the salts in the water' };
  const LOOKS = { '-1': 'Lean', 0: 'Balanced', 1: 'Lush' };
  const named = day => E.s2d(day).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  const full = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v && !(Array.isArray(v) && !v.length)));

  /** more: { steer, silent } as say() takes them; asked: a look nobody saw stands in for a walk that was not made, so no walk is named.
   *  decision is one of: move, wait, midday call (what the plants' midday look asks of the water now, which midday holds), nothing to change, not this week, no walk this week, no walk for two weeks, set by hand, empty house. */
  function told(eng, farm, gardenId, day, { steer, silent = '', asked = false } = {}) {
    const got = weekOf(eng, farm, gardenId, day), { week, over, others, notKnown } = got;
    if (!week) return { gap: notKnown.includes('steered-crop') ? 'None of the crops there has climate figures yet, so no move is worked out' : 'The plan does not say what this house needs' };
    const d = F.digest(week), { move } = week, first = move.kind === 'move' ? move.first : null, from = move.declined || move;
    const midday = week.rows.water.find(z => z.call?.why === 'turgor')?.call.action, unwalked = notKnown.includes('walk') && !midday;
    const decision = week.mode === 'guard' ? 'empty house' : midday && !first ? 'midday call' : week.mode === 'hand' ? 'set by hand' : d.status === 'cant-tell' ? 'no walk for two weeks' : first ? 'move' : move.declined ? 'not this week' : unwalked ? 'no walk this week' : move.kind === 'none' ? 'nothing to change' : 'wait';
    if (decision === 'empty house') return { decision, plants: d.say.plant, action: d.say.action };
    const read = !notKnown.includes('walk'), mix = on => JSON.stringify(F.units(eng, gardenId, on, farm.links).climate.occupants.map(o => o.plantingId).sort());
    const days = first && Array.isArray(first.lands.days) && first.lands.days.length < 7 ? first.lands.days : [];   // seven is the whole week
    return full({
      decision,
      midday,
      walkedOn: read && !asked ? named(week.date) : '',
      plants: unwalked ? '' : d.say.plant,
      move: first?.label,
      how: first?.how,
      why: first?.why,
      onDays: days.map(named),
      alsoReaches: first ? first.alsoReaches.map(c => F.MOVE_CROP_LABELS[c]?.plural || c) : [],
      action: first ? '' : unwalked && decision === 'no walk this week' ? 'No move is made until it is walked' : d.say.action,
      changesWith: { wait: move.kind === 'watch' && !move.disagree.length ? 'a second sign or the next walk' : 'the next walk', 'nothing to change': 'the next walk', 'not this week': 'the next Monday, or a way chosen on the walk', 'no walk this week': 'a walk this week', 'no walk for two weeks': 'a walk this week' }[decision],
      ruledOut: from.ways.filter(w => w.ruledOut).map(w => ({ way: w.label, reason: w.ruledOut })),
      alsoOpen: from.ways.filter(w => !w.ruledOut && w !== first).map(w => w.label),
      restsOn: unwalked ? [] : move.rests.filter(k => !(asked && k === 'walkBalance')).map(k => RESTS[k]),
      missing: notKnown.filter(k => LACKS[k]).map(k => LACKS[k]),
      mind: [silent, week.rows.climate.status === 'clash' ? `No air suits the ${kindsOf(week.rows.climate.crops)} together: what one needs is past what the other can stand` : '', ownLever(steer, (over || week.rows.climate).step) ? 'You moved this house’s lever, so its air follows that' : '', over ? 'Its days are over: the air is back where their age and the light put it' : '',
        read && mix(week.date) !== mix(day) ? 'The plantings have changed since that walk' : '', others.length ? `No climate figures yet for ${others.slice(0, 4).join(' and ')}${others.length > 4 ? ` and ${others.length - 4} more` : ''}, so this leaves ${others.length > 1 ? 'them' : 'it'} out` : '']
        .filter(Boolean)
    });
  }

  function whatIf(eng, gardenId, day, opts, { crops, look }) {
    const farm = FW.farmWeek(eng, day, opts), walked = !!farm.weeks[gardenId] && !(farm.notKnown[gardenId] || []).includes('walk'), on = walked ? farm.weeks[gardenId].date : day, week = A.weekOf(day);
    const those = F.units(eng, gardenId, on, opts.links).climate.occupants.filter(o => crops.includes(F.moveCropOf(eng, o))), ids = new Set(those.map(o => o.plantingId));
    if (!those.length) return null;
    let book = F.waterFeedOf(eng);
    // what was read of those plants this week gives way whole: a stem measured on the real walk would speak against the look asked about. So does a way chosen for the real reading.
    const walks = Object.fromEntries(Object.entries(book.walks || {}).map(([key, w]) => {
      if (!w || w.gardenId !== gardenId || !(w.date <= day) || A.weekOf(w.date) !== week) return [key, w];
      const { way, ...picks } = w.picks || {};
      return [key, { ...w, plants: Object.fromEntries(Object.entries(w.plants || {}).filter(([, row]) => !ids.has(row?.plantingId))), picks }];
    }));
    book = { ...book, walks };
    for (const plantingId of ids) book = K.plant(book, gardenId, on, { plantingId, varietyId: those.find(o => o.plantingId === plantingId).varietyId, headScale: look, at: `${on}T16:00:00.000Z` });
    const asked = E.create({ ...eng.plan, lrfNext: { ...eng.plan.lrfNext, waterFeed: book } }, node ? require('./library.js') : root.LRFLibrary);
    const tried = FW.farmWeek(asked, day, opts), looks = tried.weeks[gardenId]?.move.looks || {};
    return { eng: asked, farm: tried, asked: !walked, other: crops.some(c => looks[c] !== undefined && Math.sign(looks[c]) !== look) };
  }

  let kept = null;
  /** A house's week. Working out the farm's takes a moment on a phone, so it is done again only when the plan, the day, the weather or the air read changes. */
  function now(gardenId) {
    const { state } = root.LRFApp, eng = state.engine, day = Q.farmDayOf(Date.now(), Q.farmTimeZone(state.plan)), opts = FW.weekOpts(eng, day), mark = JSON.stringify([day, opts.houseAir, opts.forecast]);
    if (kept?.eng !== eng || kept.mark !== mark) kept = { eng, mark, farm: FW.farmWeek(eng, day, opts) };
    return weekOf(eng, kept.farm, gardenId, day);
  }

  const api = { say, weekOf, told, whatIf, RESTS, LACKS, LOOKS, now };
  if (node) module.exports = api;
  else root.LRFHouseWeek = api;
})(typeof window !== 'undefined' ? window : globalThis);
