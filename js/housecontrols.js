/* What a greenhouse controller can be told, in a grower's terms (#505): no screen, nothing saved, nothing sent. js/climateset.js keeps a
 * change until it is sent, js/climateboard.js draws this.
 *
 * The controller keeps heat, cooling and vents as offsets from the set point in force; a grower thinks in temperatures. This file turns
 * one into the other. How the controller behaves, as seen on the owner's three (project notes, Dec 14 and 15, 2026):
 *   - an output is in AUTO, or OFF. ON, and a vent moved by hand, are a run: they end by themselves after `on2auto` minutes, in AUTO,
 *     whatever the output was in before. OFF never ends by itself, and holds a vent shut.
 *   - a vent opens in five steps, the first one step size over the set point. Rain or a wind alarm pulls it back to the first step.
 *   - alarms and the thermostats that hang in a house are plain temperatures: they do not follow the set point.
 * settings: the sync service's /houses/settings for one house:
 *   { set: { h1, h2, c1..c4: { mode, offset }, vent3, vent4: { mode, st, p1..p5, threshold, openTime, rainOR, wind1OR, wind2OR }, alarm1l,
 *     alarm1h, hc_delay, on2auto, dry, timer1, timer2, shade, steer: { lean, speed, at, night, day, pace } (the planner's, not the
 *     controller's: `at` the day it was last moved, the bounds only where they are not the recipe's) }, can: [keys it will send], run: may it start a run, guardF: the coldest
 *     the heat may come on at, runs: { key: { until, then } }, kept: { key: the day to be reminded of an output left off },
 *     shut: { at, was: { key: mode } } while the house is closed up for wind, strayed: { key: when } for a run whose switching off did not
 *     go through, pilot: { mode: 'hand' | 'suggest' | 'auto', log: [{ at, say, back }] } }
 */
(function (root) {
  'use strict';
  const HEAT = ['h1', 'h2'], COOL = ['c1', 'c2', 'c3', 'c4'], VENT = ['vent3', 'vent4'];
  const OPENS = ['p1', 'p2', 'p3', 'p4', 'p5'];
  const OFFSET = 31, STEP = [1, 12], WIDEST = 99;   // how far the controller lets an offset and a vent step go, and a vent open
  const CODE = { h1: 'Heat 1', h2: 'Heat 2', c1: 'Cool 1', c2: 'Cool 2', c3: 'Cool 3', c4: 'Cool 4', vent3: 'Vent C', vent4: 'Vent D' };
  /* what an output can turn out to move. `none` is nothing joined to it: it is then left off every screen */
  const MOVES = {
    louvers: { name: 'Louvers', icon: 'louver' },
    exhaust: { name: 'Exhaust fan', icon: 'fan' },
    shutter: { name: 'Shutter fan', icon: 'shutter' },
    heater: { name: 'Heater', icon: 'flame' },
    none: { name: 'Nothing joined', icon: 'none' }
  };
  /* Everything the controller has a terminal for (Bartlett's ClimateBoss manual for louver and fan houses, 2025, pages 3, 8 to 9, 17 and 24 to 30),
   * with what it does there, in the order they stand on the panel. `page`: may it be worked from this page */
  const PORTS = [
    { key: 'h1', name: 'Heat 1', page: true, takes: ['heater', 'boiler'], does: 'Comes on first when the house falls under the set point.' },
    { key: 'h2', name: 'Heat 2', page: true, takes: ['heater', 'backup'], does: 'Comes on when Heat 1 is not keeping up.' },
    { key: 'c1', name: 'Cool 1', page: true, takes: ['louvers', 'exhaust', 'shutter'], does: 'Comes on first as the house warms. Cool 2, 3 and 4 wait 30 seconds for it, so that louvers are open before a fan pulls on them.' },
    { key: 'c2', name: 'Cool 2', page: true, takes: ['exhaust', 'shutter', 'louvers'], does: 'Starts 30 seconds after Cool 1, once the louvers are open. The place for a first exhaust fan.' },
    { key: 'c3', name: 'Cool 3', page: true, takes: ['exhaust', 'shutter', 'louvers'], does: 'A second fan, or a faster speed of the first.' },
    { key: 'c4', name: 'Cool 4', page: true, takes: ['exhaust', 'shutter', 'louvers'], does: 'The last cooling to come on.' },
    { key: 'vent3', name: 'Vent C', page: true, takes: ['ridge', 'sides'], does: 'Opens and closes a motor in five steps.' },
    { key: 'vent4', name: 'Vent D', page: true, takes: ['ridge', 'sides'], does: 'A second motor in five steps: the other half of the roof, or motorized sides.' },
    { key: 'haf1', name: 'HAF 1', page: false, takes: ['haf', 'paddle'], does: 'Circulation fans. It can stop them while the vents are open. Set at the keypad.' },
    { key: 'haf2', name: 'HAF 2', page: false, takes: ['haf', 'paddle'], does: 'A second set of circulation fans. Set at the keypad.' },
    { key: 'timer1', name: 'Timer 1', page: true, takes: ['shade', 'lights', 'mist'], does: 'A shade curtain, lights or mist, by the clock.' },
    { key: 'timer2', name: 'Timer 2', page: true, takes: ['lights', 'mist'], does: 'Lights or mist, by the clock.' },
    { key: 'alarm', name: 'Alarm', page: false, takes: ['siren'], does: 'A siren or a phone dialer: too hot, too cold, or the power is out. Not free while Timer 1 draws a shade.' }
  ];
  /* what can stand in a house. many: counted. as: what it is to things(), where an output works it. atF: what its thermostat is set to until it is said.
   * What can work it beside the controller's outputs: own (a thermostat or timer of its own, in words), always (it runs all the time), hand (in words).
   * asks: what is written down of it, and only what a figure on the page is worked out from: the fans' air, the openings, the gas. No make, no model. */
  const GEAR = {
    heater: { name: 'Main heater', as: 'heater', asks: ['btu'] },
    backup: { name: 'Backup heater', as: 'heater', own: 'Own thermostat', atF: 40 },
    boiler: { name: 'Boiler', as: 'heater', own: 'Own thermostat', atF: 50 },
    ridge: { name: 'Roof vent', hand: 'By hand', asks: ['long', 'gap'] },
    sides: { name: 'Roll-up sides', hand: 'By hand', asks: ['long', 'gap'] },
    louvers: { name: 'Louvers', as: 'louvers', many: true, own: 'Own thermostat', hand: 'By hand', asks: ['size'] },
    exhaust: { name: 'Exhaust fan', as: 'exhaust', many: true, own: 'Own thermostat', hand: 'Wall switch', asks: ['size', 'cfm'] },
    shutter: { name: 'Shutter fan', as: 'shutter', many: true, own: 'Own thermostat', hand: 'Wall switch', asks: ['size', 'cfm'] },
    haf: { name: 'Circulation fans', many: true, always: true, own: 'Own thermostat', hand: 'Wall switch', asks: ['size', 'cfm'] },
    paddle: { name: 'Ceiling fans', many: true, always: true, own: 'Own thermostat', hand: 'Wall switch' },
    shade: { name: 'Shade curtain', hand: 'By hand' },
    mist: { name: 'Misting', own: 'Own timer', hand: 'By hand' },
    lights: { name: 'Grow lights', many: true, own: 'Own timer', hand: 'Wall switch' },
    siren: { name: 'Alarm siren' }
  };
  /* a figure written down of a thing. low, high: what is taken for a slip of the finger beyond them */
  const ASKS = {
    size: { name: 'Size', unit: 'in. across', low: 6, high: 96 },
    cfm: { name: 'Air, each', unit: 'cfm', low: 50, high: 60000 },
    long: { name: 'Length', unit: 'ft', low: 1, high: 500 },
    gap: { name: 'Opens by', unit: 'in.', low: 1, high: 144 },
    btu: { name: 'Gas burned at full fire', unit: 'Btu an hour', low: 10000, high: 3000000 }
  };
  /* Rules of thumb for a house in full sun with no shade cloth, opened at their source on Dec 17, 2026:
   *   fans    8 cfm for a square foot of floor keeps the far end 8 to 10 °F over the air coming in (eXtension, Greenhouse Ventilation; UMass: 8 to 10 cfm, 7 to 10 °F)
   *   inlets  louvers at least 1.25 times the fans' openings (eXtension)
   *   roof    the ridge vent 15 to 20% of the floor, and as much again low down (ASABE, by UMass, Ventilation for Greenhouses)
   *   mixing  2 cfm of circulation fans for a square foot of floor (UConn, Horizontal Air Flow Systems). It evens the air out and takes no heat away. */
  const AIR = { fans: 8, rise: [8, 10], inlets: 1.25, roof: [15, 20], mixing: 2, near: 0.9 };   // near: a rule of thumb is met from there
  const round = (v, to) => Math.round(v / to) * to;
  /**
   * Whether a house has the air it wants in summer, by what is written down of its equipment: [{ id, kind, have, want, unit, asks, ... }], have null
   * while a figure is missing, and asks { kind, field } the first one that is. Only what stands in the house has a row.
   * short: it goes less than `near` of the way
   *   fans    have and want in cfm; rise: [low, high] °F over outside on those fans alone, where they are short; planned: cfm left for a fan to come
   *   inlets  square feet of louver, against the fans' openings
   *   roof    per cent of the floor; low: square feet open low down, to match `area`, null while not known
   *   mixing  cfm of circulation fans
   */
  function air(gear, plan) {
    const floor = plan && plan.widthFt * plan.lengthFt;
    if (!floor) return null;
    const there = kind => !!gear[kind] && gear[kind].by !== 'none', n = kind => gear[kind].n || 1;
    const lacks = (kind, ...fields) => fields.filter(f => !gear[kind][f]).map(field => ({ kind, field }))[0] || null;
    const rows = [], fans = ['shutter', 'exhaust'].filter(there), planned = ['exhaust', 'shutter'].find(k => gear[k] && !there(k) && gear[k].next);
    if (fans.length || planned) {
      const asks = fans.map(k => lacks(k, 'cfm')).find(Boolean) || null, want = round(floor * AIR.fans, 100), have = asks ? null : fans.reduce((sum, k) => sum + n(k) * gear[k].cfm, 0);
      rows.push({ id: 'fans', kind: fans[0] || planned, have, want, unit: 'cfm', asks, rise: have && have < want * AIR.near ? AIR.rise.map(d => Math.round((d * want) / have)) : null, planned: planned && have !== null && have < want * AIR.near ? round(want - have, 100) : 0, plans: !!planned });
    }
    const louvers = there('louvers') && !lacks('louvers', 'size') ? n('louvers') * (gear.louvers.size / 12) ** 2 : null;
    if (there('louvers') && fans.length) {
      const asks = lacks('louvers', 'size') || fans.map(k => lacks(k, 'size')).find(Boolean) || null, openings = asks ? null : fans.reduce((sum, k) => sum + n(k) * Math.PI * (gear[k].size / 24) ** 2, 0);
      rows.push({ id: 'inlets', kind: 'louvers', have: asks ? null : Math.round(louvers), want: asks ? null : Math.ceil(openings * AIR.inlets), unit: 'sq ft', asks });
    }
    if (there('ridge')) {
      const asks = lacks('ridge', 'long', 'gap'), area = asks ? null : (gear.ridge.long * gear.ridge.gap) / 12, sides = there('sides') && !lacks('sides', 'long', 'gap') ? (gear.sides.long * gear.sides.gap) / 12 : null;
      rows.push({ id: 'roof', kind: 'ridge', have: asks ? null : Math.round((area / floor) * 100), want: AIR.roof[0], unit: '% of the floor', asks, area: asks ? null : Math.round(area), low: louvers === null && sides === null ? null : Math.round((louvers || 0) + (sides || 0)) });
    }
    if (there('haf')) {
      const asks = lacks('haf', 'cfm');
      rows.push({ id: 'mixing', kind: 'haf', have: asks ? null : n('haf') * gear.haf.cfm, want: round(floor * AIR.mixing, 100), unit: 'cfm', asks });
    }
    return { floor: Math.round(floor), rows: rows.map(r => ({ ...r, short: r.have !== null && r.have < r.want * AIR.near })) };
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /** Whether a house's settings hold all that the page draws from: each output, each vent and the two alarms. */
  const whole = set => !!set && [...HEAT, ...COOL, ...VENT].every(k => set[k] && set[k].mode) && Number.isFinite(set.alarm1l) && Number.isFinite(set.alarm1h);

  /** The things of a house a grower works, in the order they come on from cold to hot: each with the outputs behind it.
   * names: what each output moves, { [output]: { as, name } }, from the house's record and from what he has named since. */
  function things(set, names) {
    const out = [], lost = [];
    const named = key => names[key] || null;
    for (const key of HEAT) {
      const n = named(key), on = set[key].mode !== 'OFF';
      if (n && n.as === 'none') continue;
      if (n || on) out.push({ id: key, kind: 'heat', as: 'heater', keys: [key], icon: 'flame', name: n ? n.name : CODE[key], code: CODE[key], known: !!n });
      else lost.push(key);
    }
    out.push({ id: 'vent', kind: 'vent', as: 'ridge', keys: VENT, icon: 'vent', name: 'Vents', code: 'Vent C and D', known: true });
    for (const key of COOL) {
      const n = named(key);
      if (n && n.as === 'none') continue;
      if (n) out.push({ id: key, kind: 'cool', as: n.as, keys: [key], icon: MOVES[n.as].icon, name: n.name, code: CODE[key], known: true });
      else if (set[key].mode !== 'OFF') out.push({ id: key, kind: 'cool', as: 'exhaust', keys: [key], icon: 'fan', name: CODE[key], code: CODE[key], known: false });
      else lost.push(key);
    }
    return { things: out, lost };
  }
  /** The temperature a thing comes on at, for a set point. */
  function startsAt(thing, set, sp) {
    const v = set[thing.keys[0]];
    return thing.kind === 'heat' ? sp - v.offset : thing.kind === 'cool' ? sp + v.offset : sp + v.st;
  }
  const isOff = (thing, set) => thing.keys.every(k => set[k].mode === 'OFF');
  const autoOf = thing => (thing.kind === 'vent' ? '5-STEP' : 'AUTO');
  /** A vent's five steps: the temperature each starts at and how far it opens. */
  const steps = (v, sp) => OPENS.map((p, i) => ({ p, at: sp + v.st * (i + 1), open: v[p] }));

  /** The fields that make a thing come on at a temperature, as near as the controller and the freeze guard allow. */
  function startFields(thing, set, sp, at, settings) {
    if (thing.kind === 'vent') return { st: clamp(Math.round(at - sp), STEP[0], STEP[1]) };
    if (thing.kind === 'heat') {
      const most = Math.min(OFFSET, (settings.least === undefined ? sp : Math.min(sp, settings.least)) - settings.guardF);   // least: the lowest set point of the day, so that the night is held too
      return { offset: clamp(Math.round(sp - at), 0, Math.max(0, most)) };
    }
    const i = COOL.indexOf(thing.id), low = i ? set[COOL[i - 1]].offset : 3, high = i < 3 ? set[COOL[i + 1]].offset : OFFSET;
    return { offset: clamp(Math.round(at - sp), low, high) };   // the four rise in order
  }
  /** How far a vent opens at one step: the five rise in order. */
  function openFields(v, p, open) {
    const i = OPENS.indexOf(p), low = i ? v[OPENS[i - 1]] : 0, high = i < 4 ? v[OPENS[i + 1]] : WIDEST;
    return { [p]: clamp(Math.round(open), low, high) };
  }
  /** Why a thing may not be switched off; empty when it may. One heat stays in Auto, and it has to be one that is known to drive a heater:
   * the greenhouse service counts any heat stage, and a stage joined to nothing would let the house freeze. */
  function mayOff(thing, set, names) {
    if (thing.kind !== 'heat') return '';
    const others = HEAT.filter(k => k !== thing.id && set[k].mode === 'AUTO');
    if (others.some(k => names[k] && names[k].as === 'heater')) return '';
    return others.length ? `Stays in Auto: nobody has seen ${CODE[others[0]]} work a heater, so this may be the only one.` : 'Stays in Auto: it is the only heat on this controller.';
  }

  /** Why a change may not be sent, whatever way it was made: it would switch heat off and leave none in Auto that is known to work a heater.
   * Empty when it may. was, after: the settings as the controller has them, and as the change would leave them. */
  function coldAfter(was, after, names) {
    const goes = HEAT.some(k => after[k].mode === 'OFF' && was[k].mode !== 'OFF');
    return goes && !HEAT.some(k => after[k].mode === 'AUTO' && names[k] && names[k].as === 'heater') ? 'One heat that is known to work a heater has to stay in Auto.' : '';
  }

  /** What does not go together, each beside the thing it is about: { [thing id]: sentence }. other: a heater on its own thermostat. */
  function clashes(list, set, sp, other) {
    const out = {}, put = (id, text) => { out[id] = out[id] || text; };
    const heat = list.filter(t => t.kind === 'heat' && !isOff(t, set)).map(t => startsAt(t, set, sp)), first = heat.length ? Math.max(...heat) : null;
    const inlets = list.filter(t => t.as === 'louvers'), roof = list.find(t => t.kind === 'vent'), noAir = inlets.length && inlets.every(t => isOff(t, set)) && (!roof || isOff(roof, set));
    for (const t of list) {
      if (noAir && ['exhaust', 'shutter'].includes(t.as) && !isOff(t, set)) put(t.id, 'The louvers and the vents are off, so this fan would pull on a closed house.');
      const at = startsAt(t, set, sp);
      if (t.kind === 'heat') {
        if (other && at < other.atF && t === list[0]) put(t.id, `The ${other.name.toLowerCase()} comes on first, at ${other.atF}°F. This heat only runs if the house still falls to ${at}°F.`);
        continue;
      }
      if (isOff(t, set)) continue;
      if (other && at <= other.atF) put(t.id, `Comes on at ${at}°F while the ${other.name.toLowerCase()} still heats to ${other.atF}°F.`);
      if (t.kind === 'vent' && sp + set[t.keys[0]].st * 5 > set.alarm1h) put(t.id, `Fully open only at ${sp + set[t.keys[0]].st * 5}°F. The hot alarm goes first, at ${set.alarm1h}°F.`);
      if (t.kind === 'cool' && at >= set.alarm1h) put(t.id, `Comes on at ${at}°F, after the hot alarm at ${set.alarm1h}°F.`);
    }
    if (first !== null && set.alarm1l >= first) put('alarm', `The cold alarm would go before the heat comes on, at ${first}°F.`);
    return out;
  }

  /**
   * What the rules would set differently, each as a change like any other: [{ kind, id, key, fields, from, to, stage, title, why }], most worth
   * doing first, and empty when there is nothing. Written rules, each with its reason; nothing here is guessed and nothing is sent.
   * set, prog: as the controller has them. list: things(). advise(over, lean): LRFClimate.advise() for the crop in the house, where `over` is how
   * far over the set point the first cooling comes on, with `sky` (how the day ahead is said) and `crop`; null for a house with no crop or no
   * recipe, which is then not steered at all. steer: { lean, speed } in force; boundsAt(over): the bounds in force; walk: { lean, saw }, what the
   * last farm walk asks for. Each is of one kind:
   *   light   the set points following the day's light, at the steering in force: the baseline, and the one kind Autopilot may do by itself
   *   steer   the week's one steering move, from how the plants looked on the walk
   *   mend    settings that work against each other, whatever is growing
   */
  function suggest({ set, prog, list, advise, steer, boundsAt, walk }) {
    const out = [], after = { ...prog }, vents = list.find(t => t.kind === 'vent'), open = vents && !isOff(vents, set);
    let over = open ? set.vent3.st : Math.min(...list.filter(t => t.kind === 'cool' && !isOff(t, set)).map(t => set[t.id].offset), 99);
    if (open) {
      const v = set.vent3, sp = prog.daysp, top = sp + v.st * 5, st = Math.max(STEP[0], Math.floor((set.alarm1h - 2 - sp) / 5));
      if (top > set.alarm1h && st < v.st) {
        over = st;   // the day's set point is worked out for the vents as they would be
        out.push({ kind: 'mend', id: 'vent', key: 'vent3', twin: 'vent4', fields: { st }, from: sp + v.st, to: sp + st, stage: 'day', title: 'Vents open sooner', brief: 'Vents', why: `They are fully open only at ${top}°F, after the hot alarm at ${set.alarm1h}°F. This opens them fully by ${sp + st * 5}°F` });
      }
      for (const [k, other] of [VENT, [...VENT].reverse()]) if (!set[k].wind1OR && set[other].wind1OR) out.push({ kind: 'mend', id: 'vent', key: k, fields: { wind1OR: 1 }, title: `${CODE[k]} pulls back in wind`, why: `${CODE[other]} already does, and the two should match`, tune: true });
    }
    if (advise && over < 99) {
      const now = steer || { lean: 0, speed: 0 }, told = advise(over, now.lean), bounds = boundsAt ? boundsAt(over) : { night: [0, 199], day: [0, 199] }, { night, day } = aim({ advise, over, steer: now, bounds }), under = set.h1.offset;
      const counted = now.lean || now.speed ? ', your steering counted' : '';
      if (prog.nitsp !== night) {
        const fields = { nitsp: night, ...(prog.difsp !== night && { difsp: night }) };   // the pre-dawn stage is night to the rules
        Object.assign(after, fields);
        out.push({ kind: 'light', id: 'set', key: 'prog1', fields, from: prog.nitsp, to: night, stage: 'nite', title: 'Night set point', brief: 'Night', why: `${told.sky}: the ${told.crop} want nights of ${night - under}°F${counted}. The heat starts ${under}° under the set point` });
      }
      if (prog.daysp !== day) {
        after.daysp = day;
        out.push({ kind: 'light', id: 'set', key: 'prog1', fields: { daysp: day }, from: prog.daysp, to: day, stage: 'day', title: 'Day set point', brief: 'Day', why: `${told.sky}: the ${told.crop} want days of ${day + over}°F${counted}. Cooling starts ${over}° over the set point` });
      }
      if (walk && walk.lean !== now.lean) {
        const to = aim({ advise, over, steer: { ...now, lean: walk.lean }, bounds }).day, fruit = walk.lean > now.lean;
        if (to !== day) out.push({ kind: 'steer', id: 'set', key: 'steer', fields: { lean: walk.lean }, from: day, to, stage: 'day', title: fruit ? 'Steer to fruit, warmer days' : 'Steer to leaf, cooler days', brief: fruit ? 'Day, toward fruit' : 'Day, toward leaf', why: `${walk.saw}. This is the week’s one steering move. Look again on the next walk before making another` });
      }
    }
    const heat = list.filter(t => t.kind === 'heat' && !isOff(t, set)).map(t => set[t.id].offset), least = Math.min(after.daysp, after.nitsp, after.difsp);
    if (heat.length && set.alarm1l >= least - Math.min(...heat)) {
      const to = least - Math.min(...heat) - 3;
      out.push({ kind: 'mend', id: 'alarm1l', key: 'alarm1l', fields: to, from: set.alarm1l, to, title: 'Cold alarm', why: `It would go before the heat has started, at ${least - Math.min(...heat)}°F` });
    }
    return out;
  }
  /** What it takes to close a house up for wind: { [key]: fields } for every vent and every cooling output that is not off already, named or
   * not, and the drying cycle, which would open them again by the clock. Heat is never in it. Empty when the house is closed up. */
  function closeUp(set) {
    const out = Object.fromEntries([...VENT, ...COOL].filter(k => set[k].mode !== 'OFF').map(k => [k, { mode: 'OFF' }]));
    if (set.dry && set.dry.mode !== 'off') out.dry = { mode: 'off' };
    return out;
  }
  /** And to open it again: what was moved goes back as it was, unless somebody has set it otherwise since. was: { [key]: mode } */
  const openUp = (set, was) => Object.fromEntries(Object.entries(was || {}).filter(([k, mode]) => set[k] && mode !== set[k].mode && ['OFF', 'off'].includes(set[k].mode)).map(([k, mode]) => [k, { mode }]));

  /**
   * What happens at each temperature, the warmest first: [{ id, at, kind, name, says, thing, key }]. What is switched off has no place in it.
   * kind: alarm, vent, cool, now, set, heat, other (a heater on a thermostat of its own).
   */
  function ladder({ list, set, sp, other, now }) {
    const out = [{ id: 'alarm1h', at: set.alarm1h, kind: 'alarm', name: 'Hot alarm', says: 'tells you' }, { id: 'alarm1l', at: set.alarm1l, kind: 'alarm cold', name: 'Cold alarm', says: 'tells you' }, { id: 'set', at: sp, kind: 'set', name: 'Set point' }];
    for (const t of list) {
      if (isOff(t, set)) continue;
      const at = startsAt(t, set, sp);
      if (t.kind === 'vent') {
        const v = set[t.keys[0]];
        out.push({ id: 'vent', at, kind: 'vent', name: 'Vents start to open', says: `${v.p1}% first`, thing: t }, { id: 'ventfull', at: sp + v.st * 5, kind: 'vent', name: 'Vents fully open', says: `a step every ${v.st}°` });
      } else out.push({ id: t.id, at, kind: t.kind, name: `${t.name} ${t.as === 'louvers' ? 'open' : 'starts'}`, says: t.code, thing: t });
    }
    /* a thermostat can stand lower than the house is measured to stay: both numbers are said */
    if (other) out.push({ id: 'other', at: other.atF, kind: 'other', ...(other.setF && other.setF !== other.atF ? { name: 'Boiler holds the house', says: `its thermostat is set at ${other.setF}°` } : { name: `${other.name} starts`, says: 'its own thermostat' }) });
    if (now !== null && now !== undefined) out.push({ id: 'now', at: now, kind: 'now', name: 'Inside now' });
    const rank = { alarm: 0, vent: 1, cool: 2, now: 3, set: 4, other: 5, heat: 6, 'alarm cold': 7 };
    return out.sort((a, b) => b.at - a.at || rank[a.kind] - rank[b.kind]);
  }

  /* How a crop is steered by the air, on the planner's two levers (js/farmcore.js, the week's plan):
   *   lean   balance, -3 (leaf) to 3 (fruit): the day by the recipe's own step, inside the recipe's bounds. No step in the recipe, no lever.
   *   speed  the 24-hour average, -2 (slower) to 2 (faster): day and night together, SPEED °F a step, a starting value as it is there
   * and the bounds the set points stay inside, with the °F a day Autopilot may go: night and day [lowest, highest], pace. */
  const LEAN = 3, FAST = 2, SPEED = 1, PACE = 3;   // PACE: Alberta moves the 24-hour average 2 to 3 °F at a time (crop-steering-knowledge, section 7)
  /** The recipe's own bounds, as set points. recipe: LRFClimate.recipes[crop]. under, over: how far under the set point the heat starts, and over it the first cooling. */
  function limits(recipe, under, over) {
    /* whole degrees, rounded as advise() rounds its own: a controller holds no half. The day is never held under the coolest night, however late the cooling starts. */
    const low = Math.round(recipe.night[0] + under), high = Math.max(low, Math.floor(recipe.ceiling - 2 - over));
    return { night: [low, Math.round(recipe.night[1] + under) + FAST * SPEED], day: [Math.min(Math.max(low, Math.round(recipe.day[0] - over) - FAST * SPEED), high), high], pace: PACE };
  }
  /** Where the rules want the day and the night for the light, at a lean and a speed. advise(over, lean): LRFClimate.advise() for the crop in the house. */
  function aim({ advise, over, steer, bounds }) {
    const { daysp1, nitsp1 } = advise(over, steer.lean).set, by = steer.speed * SPEED, wanted = clamp(nitsp1 + by, ...bounds.night), day = clamp(Math.max(daysp1 + by, wanted), ...bounds.day);
    return { night: Math.max(Math.min(wanted, day), bounds.night[0]), day };   // a day held low holds the night with it
  }
  const mayPilot = s => s.kind === 'light' && s.key === 'prog1';

  /** The fields of a value that a change moves, as the greenhouse service takes them: an output's mode and offset go together. */
  function moved(key, was, now) {
    if (typeof was !== 'object') return now;
    if (HEAT.includes(key) || COOL.includes(key)) return { mode: now.mode, offset: now.offset };
    return Object.fromEntries(Object.entries(now).filter(([k, v]) => !same(v, was[k])));
  }
  root.LRFHouseControls = { AIR, ASKS, CODE, COOL, FAST, GEAR, HEAT, LEAN, MOVES, OFFSET, OPENS, PACE, PORTS, STEP, VENT, WIDEST, aim, air, autoOf, clamp, clashes, closeUp, coldAfter, isOff, ladder, limits, mayOff, mayPilot, moved, openFields, openUp, same, startFields, startsAt, steps, suggest, things, whole };
  if (typeof module !== 'undefined') module.exports = root.LRFHouseControls;
})(typeof window !== 'undefined' ? window : globalThis);
