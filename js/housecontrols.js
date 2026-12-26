/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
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
  /* what can stand in a house and be worked. as: what it is to things(), where an output works it. hand: what working it by hand is called. */
  const GEAR = {
    heater: { name: 'Main heater', as: 'heater' },
    backup: { name: 'Backup heater', as: 'heater' },
    boiler: { name: 'Boiler', as: 'heater' },
    ridge: { name: 'Roof vent' },
    sides: { name: 'Side vents' },
    louvers: { name: 'Louvers', as: 'louvers' },
    exhaust: { name: 'Exhaust fan', as: 'exhaust', hand: 'Wall switch' },
    shutter: { name: 'Shutter fan', as: 'shutter', hand: 'Wall switch' },
    haf: { name: 'Circulation fans', hand: 'Wall switch' },
    paddle: { name: 'Ceiling fans', hand: 'Wall switch' },
    shade: { name: 'Shade curtain' },
    mist: { name: 'Misting' },
    lights: { name: 'Grow lights', hand: 'Wall switch' },
    siren: { name: 'Alarm siren' }
  };
  /* what is written down of a house and worked by nothing: there or not there, with no `by` (#1046) */
  const PARTS = ['house', 'doors', 'usual', 'cloth', 'net'];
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

  const FLOORS = { a: 34, b: 34, glass: 50 };
  /** The coldest temperature any AUTO heat stage may start at for a house: the stricter of the planner's rule and the service's guardF. */
  function heatFloor(houseId, settings) {
    const fc = root.LRFCore && root.LRFCore.HOUSES && root.LRFCore.HOUSES.heatOnFloor;
    const base = fc && Number.isFinite(fc[houseId]) ? fc[houseId] : FLOORS[houseId];
    const svc = settings && Number.isFinite(settings.guardF) ? settings.guardF : null;
    if (Number.isFinite(base) && svc !== null) {
      return Math.max(base, svc);
    }
    if (Number.isFinite(base)) {
      return base;
    }
    return svc;
  }
  /** The fields that make a thing come on at a temperature, as near as the controller and the freeze guard allow. */
  function startFields(thing, set, sp, at, settings) {
    if (thing.kind === 'vent') return { st: clamp(Math.round(at - sp), STEP[0], STEP[1]) };
    if (thing.kind === 'heat') {
      const floor = settings.house ? heatFloor(settings.house, settings) : settings.guardF;
      const least = settings.least === undefined ? sp : Math.min(sp, settings.least);
      const most = Math.min(OFFSET, least - floor);   // least: the lowest set point of the day, so that the night is held too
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
    const others = HEAT.filter(k => k !== thing.id && set[k].mode === 'AUTO' && !(names[k] && names[k].as === 'none'));   // one that is known to move nothing is no other heat
    if (others.some(k => names[k] && names[k].as === 'heater')) return '';
    return others.length ? `Stays in Auto: nobody has seen ${CODE[others[0]]} work a heater, so this may be the only one.` : 'Stays in Auto: it is the only heat on this controller.';
  }

  /** Why a change may not be sent, whatever way it was made: it would switch heat off and leave none in Auto that is known to work a heater.
   * Empty when it may. was, after: the settings as the controller has them, and as the change would leave them. */
  function coldAfter(was, after, names) {
    const goes = HEAT.some(k => after[k].mode === 'OFF' && was[k].mode !== 'OFF');
    return goes && !HEAT.some(k => after[k].mode === 'AUTO' && names[k] && names[k].as === 'heater') ? 'One heat that is known to work a heater has to stay in Auto.' : '';
  }

  /** Why a change that touches heat (a stage set point, a heat offset, or putting heat into Auto) fails the freeze floor.
   * Changes unrelated to heat (vents, cooling, alarms, stage start times) are allowed regardless of the existing programme.
   * Partial edits are validated against the full effective settings (all three stages and all AUTO heat stages). */
  function freezeAfter(houseId, was, after, wasProg, afterProg, settings) {
    const stages = ['difsp', 'daysp', 'nitsp'];
    const progMoved = !!wasProg && !!afterProg && stages.some(k => afterProg[k] !== wasProg[k]);
    const heatMoved = HEAT.some(k => {
      const a = after && after[k];
      const w = was && was[k];
      if (!a || !w) {
        return false;
      }
      return a.offset !== w.offset || (a.mode === 'AUTO' && w.mode !== 'AUTO');
    });
    if (!progMoved && !heatMoved) {
      return '';
    }
    const floor = heatFloor(houseId, settings);
    if (!Number.isFinite(floor)) {
      return `No freeze floor known for house ${houseId}.`;
    }
    const heatStages = HEAT.map(k => after && after[k]).filter(Boolean);
    const editProg = {};
    if (afterProg) {
      for (const k of stages) {
        if (!wasProg || afterProg[k] !== wasProg[k]) {
          editProg[k] = afterProg[k];
        }
      }
    }
    const fc = root.LRFCore && root.LRFCore.freezeGuard;
    if (fc) {
      const err = fc(houseId, editProg, heatStages, wasProg);
      if (err) {
        return err;
      }
    }
    const auto = heatStages.filter(h => h && h.mode === 'AUTO');
    if (!auto.length) {
      return 'No heat stage in AUTO: Houses refuses that.';
    }
    if (auto.some(h => !Number.isFinite(h.offset))) {
      return 'Effective heat start is unknown: every AUTO heat stage needs a finite offset.';
    }
    const effective = stages.map(k => (k in editProg ? editProg[k] : wasProg && wasProg[k]));
    if (effective.some(v => !Number.isFinite(v))) {
      return 'Effective minimum set point is unknown: complete effective settings are required.';
    }
    const lowest = Math.min(...effective) - Math.max(...auto.map(h => h.offset));
    if (lowest < floor) {
      return `Heat would come on at ${lowest} °F, under the ${floor} °F freeze floor.`;
    }
    return '';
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

  const STAGES = { day: 'daysp', nite: 'nitsp', dif: 'difsp' };
  const HOTTEST = 90;   // °F, the highest set point that may be sent: the greenhouse service's cap, and where setTo() in js/climateset.js stops
  const ALARMS = { alarm1l: ['cold', 32, 60], alarm1h: ['hot', 50, 131] }, APART = 5;   // °F, what the greenhouse service takes for each alarm, and how near they may come to each other
  /**
   * What has to move together for one thing to start at another temperature, as one change: nothing is sent, and nothing given is altered.
   * settings: the service's, as at the head of this file. prog: { daysp, nitsp, difsp }. list: things(). house: its id, for the freeze floor.
   * other: as clashes() takes it. id: a thing of the list, or 'alarm1l' or 'alarm1h'. stage: 'day' or 'nite'. wanted: °F.
   * The controller keeps a set point for each stage, and one distance from it for each output, day and night alike. So:
   *   vents or louvers by day   all three set points move, and every heat's distance by as much, so that heat stays where it was. The grower's own
   *                             Autopilot limits (steer.night, steer.day) are kept as set points: they move too, and mean the temperatures they meant
   *   heat by day               its own distance alone, and with it its night
   *   either by night           the night's set point, and before dawn while the two are equal. Heat, vents and louvers go together, and the day stays.
   *                             The Autopilot limits stay: no distance has moved, so they mean what they did
   *   an alarm                  its own temperature
   * No distance of a cooling output is moved, a fan's own number neither, and no vent step.
   * -> { fields: { [key]: fields }, each as edit() in js/climateset.js takes it, and empty when nothing moves;
   *      at: where the thing then starts, null for one that has no such temperature;
   *      why: '' when it goes all the way, else the limit it stopped at, or why it is not moved;
   *      stages: { day, nite, dif: { rungs: ladder(), clashes: clashes() } }, with the change made }
   */
  function moveStart({ settings, prog, list, house, other }, id, stage, wanted) {
    const set = settings.set;
    /* two vents are one thing: one that is off beside one that is not has no say in where the thing starts */
    const seen = list.map(t => (isOff(t, set) ? t : { ...t, keys: t.keys.filter(k => set[k].mode !== 'OFF') }));
    const thing = seen.find(t => t.id === id);
    const alarm = id in ALARMS;
    const heats = seen.filter(t => t.kind === 'heat' && !isOff(t, set));

    const change = by => {
      if (!by) return {};
      if (alarm) return { [id]: set[id] + by };
      const points = names => Object.fromEntries(names.map(k => [k, prog[k] + by]));
      if (stage === 'nite') return { prog1: points(prog.difsp === prog.nitsp ? ['nitsp', 'difsp'] : ['nitsp']) };
      if (thing.kind === 'heat') return { [id]: { offset: set[id].offset - by } };
      const out = { prog1: points(['daysp', 'nitsp', 'difsp']) };
      for (const t of heats) out[t.id] = { offset: set[t.id].offset + by };
      const own = ['night', 'day'].filter(k => set.steer && set.steer[k]);
      if (own.length) out.steer = Object.fromEntries(own.map(k => [k, set.steer[k].map(v => v + by)]));
      return out;
    };
    const made = ({ prog1, ...rest }) => ({
      prog: { ...prog, ...prog1 },
      set: { ...set, ...Object.fromEntries(Object.entries(rest).map(([k, f]) => [k, typeof f === 'object' ? { ...set[k], ...f } : f])) }
    });
    /* a heat that is on by hand goes back to Auto by itself: the freeze floor holds for it too */
    const settled = s => ({ ...s, ...Object.fromEntries(HEAT.filter(k => s[k].mode === 'ON').map(k => [k, { ...s[k], mode: 'AUTO' }])) });
    /** The limit a move would pass; empty when it may be made. */
    const limit = by => {
      const sent = change(by), then = made(sent);
      if (alarm) {
        const [name, low, high] = ALARMS[id];
        if (then.set[id] < low || then.set[id] > high) return `The ${name} alarm goes from ${low} to ${high}°F.`;
        if (then.set.alarm1h - then.set.alarm1l < APART) return `The two alarms stay ${APART}° apart or more.`;
      }
      /* the greenhouse service takes a set point or a heat only while Heat 1 is in Auto, and sends nothing to an output that is on by hand */
      if (sent.prog1 || HEAT.some(k => sent[k])) {
        const hand = HEAT.find(k => set[k].mode === 'ON' && (k === HEAT[0] || sent[k]));
        if (hand) return `${CODE[hand]} is on by hand. Put it back in Auto first.`;
        if (set[HEAT[0]].mode !== 'AUTO') return `${CODE[HEAT[0]]} is off, and it has to be in Auto before a set point or a heat is changed.`;
      }
      for (const t of heats) {
        const under = then.set[t.id].offset;
        if (under < 0) return `${t.name} would have to start over the set point, and the controller can’t do that.`;
        if (under > OFFSET) return `${t.name} would have to start more than ${OFFSET}° under the set point, and the controller can’t do that.`;
      }
      if (Object.values(STAGES).some(k => then.prog[k] !== prog[k] && then.prog[k] > HOTTEST)) return `A set point goes no higher than ${HOTTEST}°F.`;
      /* A vent or louver change can't break the order of Cool 1 to 4 on its own, because it moves none of their distances. An order that is
       * broken already is met here: the greenhouse service then refuses every change to the house. */
      const cool = COOL.filter(k => set[k].mode !== 'OFF'), early = cool.find((k, i) => i > 0 && then.set[k].offset < then.set[cool[i - 1]].offset);
      if (early) return `${CODE[early]} is set to start before ${CODE[cool[cool.indexOf(early) - 1]]}, and they have to start in order. Mend that first.`;
      return freezeAfter(house, settled(set), settled(then.set), prog, then.prog, settings);
    };
    const answer = (by, at, why) => {
      const fields = change(by), then = made(fields);
      const part = sp => ({ rungs: ladder({ list: seen, set: then.set, sp, other }), clashes: clashes(seen, then.set, sp, other) });
      return { fields, at, why, stages: Object.fromEntries(Object.entries(STAGES).map(([k, field]) => [k, part(then.prog[field])])) };
    };

    if (!alarm) {
      if (!thing) return answer(0, null, 'This house has nothing by that name to move.');
      if (isOff(thing, set)) return answer(0, null, `${thing.name}: off, so there is no temperature to move.`);
      if (stage !== 'day' && stage !== 'nite') return answer(0, null, 'Only the day’s and the night’s temperatures are moved here.');
    }
    const now = alarm ? set[id] : startsAt(thing, set, prog[STAGES[stage]]);
    if (!alarm && thing.kind === 'cool' && thing.as !== 'louvers') return answer(0, now, `${thing.name}: not moved here. Only vents, louvers, heat and the alarms are.`);
    if (!Number.isInteger(now)) return answer(0, null, 'Where it starts now could not be read.');   // the controller holds whole degrees
    if (!Number.isFinite(wanted)) return answer(0, now, 'No temperature was given.');
    /* from what was asked back toward where it stands, to the first that passes no limit */
    let by = clamp(Math.round(wanted), 0, 200) - now, why = '';
    while (by) {
      const stop = limit(by);
      if (!stop) break;
      why = stop;
      by -= Math.sign(by);
    }
    return answer(by, now + by, why);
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
  // ── what stands in a house: the start (js/housesdata.js) with what the plan has of it over it (plan.lrfNext.houses, #1046) ──
  const has = g => !!g && g.by !== 'none';
  /** One thing as it stands: the saved one, whole, over the start. `over` is how warm the house was measured to stay, so it is the start's alone. */
  function thingOf(own, base) {
    if (!own) return base;
    if (own.gone) return { ...base, by: 'none', next: '' };
    return base && base.over !== undefined ? { ...own, over: base.over } : own;
  }
  /** A house's record, start and saved together: every reader of its equipment goes through here. r: the start; saved: plan.lrfNext.houses[r.id]. */
  function record(r, saved) {
    const own = (saved && saved.gear) || {}, freed = (saved && saved.free) || {};
    if (!Object.keys(own).length && !Object.keys(freed).length) return r;
    const was = r.gear || {}, gear = { ...was }, drives = { ...r.drives }, out = { ...r, gear, drives };
    for (const kind of Object.keys(own)) gear[kind] = thingOf(own[kind], was[kind]);
    /* an output a thing stands on is not joined to nothing: a joined plan can say both, and two kinds can both be a heater */
    const held = new Set(Object.values(gear).filter(has).map(g => g.by));
    for (const key of Object.keys(freed)) if (freed[key] && !held.has(key)) drives[key] = { as: 'none' };
    for (const kind of Object.keys(own)) {
      const t = GEAR[kind], g = gear[kind];
      if (!t || !t.as || (was[kind] || {}).by === g.by) continue;   // a size written down moves no wire
      for (const [key, d] of Object.entries(drives)) if (d.as === t.as && (kind !== 'backup' || key === 'h2') && (kind !== 'heater' || key === 'h1') && !held.has(key)) drives[key] = { as: 'none' };
      if (CODE[g.by]) drives[g.by] = { as: t.as, name: kind === 'heater' ? 'Main heat' : t.name };
    }
    /* one output that works two things: both are kept, and it is named for both. A heater is what it is first of all, then louvers */
    for (const key of [...HEAT, ...COOL]) {
      const on = Object.keys(gear).filter(k => GEAR[k] && has(gear[k]) && gear[k].by === key);
      const lead = on.find(k => GEAR[k].as === 'heater') || on.find(k => GEAR[k].as === 'louvers') || on.find(k => GEAR[k].as);
      if (on.length > 1 && lead) drives[key] = { as: GEAR[lead].as, name: on.map((k, i) => (k === 'heater' ? 'Main heat' : i ? GEAR[k].name.toLowerCase() : GEAR[k].name)).join(' and ') };
    }
    if (own.backup && r.plan) {
      const g = gear.backup, heaters = r.plan.heaters || [], rest = heaters.filter(x => x.role !== 'backup'), old = heaters.find(x => x.role === 'backup');
      out.plan = { ...r.plan, heaters: g.by === 'own' && g.atF ? [...rest, { corner: 'se', ...old, role: 'backup', startsAtF: g.atF }] : rest };
    }
    if (own.boiler) out.ownThermostatF = gear.boiler.by === 'own' && gear.boiler.atF ? gear.boiler.atF + (gear.boiler.over || 0) : null;
    if (own.heater && r.gas) {
      const g = gear.heater;   // its size is what an hour of heat burns (a therm is 100,000 Btu); the price on the record is natural gas's alone
      out.gas = !has(g) ? null : { ...r.gas, ...(g.btu > 0 && { thermsPerHour: g.btu / 100000 }), ...(g.fuel && g.fuel !== 'natural-gas' && { dollarsPerTherm: null }) };
    }
    return out;
  }
  const records = (list, houses) => list.map(r => record(r, houses && houses[r.id]));
  const plain = g => {
    const out = { ...g };
    for (const k of ['gone', 'over', 'src', 'at']) delete out[k];
    if (!out.next) delete out.next;
    return out;
  };
  /** One thing of a house, changed: the house's saved record as it becomes, or null when nothing differs. A box emptied (0, '') brings the start's figure back. */
  function putThing(r, saved, kind, fields, at) {
    const base = (r.gear || {})[kind], now = thingOf(saved && saved.gear && saved.gear[kind], base) || { by: 'none' }, next = plain(now);
    if (PARTS.includes(kind) && fields.by === undefined && next.by === 'none') delete next.by;   // put (back) in: it is there once it is not 'none'
    for (const [k, v] of Object.entries(fields)) {
      if (k !== 'next' && (v === 0 || v === '' || v === null || v === undefined)) {
        if (base && base[k] !== undefined) next[k] = base[k];
        else delete next[k];
      } else next[k] = v;
    }
    if (!next.next) delete next.next;
    let free = saved && saved.free;
    const stale = !!(free && free[next.by]);   // the output it is on is also written down as joined to nothing: that word goes
    if (stale) {
      free = { ...free };
      delete free[next.by];
    }
    const keys = [...new Set([...Object.keys(next), ...Object.keys(plain(now))])];
    if (keys.every(k => next[k] === plain(now)[k])) return stale ? { ...saved, free } : null;
    const thing = { ...(has(next) || next.next ? next : { gone: true }), src: 'You', at };
    /* a backup thermostat's earlier setting is kept with the day it was changed: past days are counted by what was set then (#1133) */
    if (kind === 'backup') {
      // one taken out keeps its history and the setting it was taken out at, for when it is put back
      const old = saved && saved.gear && saved.gear.backup, before = old && old.gone && Number.isFinite(old.atF) ? old.atF : plain(now).atF;
      let was = (old && old.was) || [];
      if (thing.gone) {
        if (Number.isFinite(next.atF)) thing.atF = next.atF;
      } else if (Number.isFinite(before) && next.atF !== before) {
        const d = new Date(at), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
        if (!was.some(w => w.to === day)) was = [...was, { to: day, atF: before }];
      }
      if (was.length) thing.was = was;
    }
    const house = { ...saved, gear: { ...(saved && saved.gear), [kind]: thing } };
    if (stale) house.free = free;
    return house;
  }
  /** An output said to be joined to nothing; `kind`, what was on it, is no longer in the house. As putThing. */
  function freeOutput(r, saved, output, kind, at) {
    const d = record(r, saved).drives[output];   // as it stood before: taking its thing out leaves it with nothing, and that is still to be said
    let house = (kind && putThing(r, saved, kind, { by: 'none' }, at)) || saved;
    if (!d || d.as !== 'none') house = { ...house, free: { ...(house && house.free), [output]: true } };
    return house === saved ? null : house;
  }
  /**
   * What one browser remembered of the houses before the plan had a place for it, as the plan's map with it taken in; null when the plan
   * lacks nothing of it. owned: { [house]: { [kind]: fields } }, freed: { [house]: { [output]: true } }. What the plan already says stands.
   */
  function takeIn(list, houses, owned, freed, at) {
    let out = houses;
    const BY = new Set([...PORTS.map(p => p.key), 'own', 'always', 'hand', 'ask', 'none']);
    for (const r of list) {
      if (r.offController) continue;
      const plan = houses && houses[r.id], said = (owned && owned[r.id]) || {};
      let house = plan;
      for (const [kind, g] of Object.entries(said)) {
        if (!GEAR[kind] || !g || typeof g !== 'object' || (plan && plan.gear && plan.gear[kind])) continue;
        const fields = {};
        if (BY.has(g.by)) fields.by = g.by;
        if (g.next === '' || BY.has(g.next)) fields.next = g.next;
        for (const k of ['n', 'atF', 'btu', 'size', 'cfm', 'long', 'gap']) if (Number.isFinite(g[k])) fields[k] = g[k];
        if (kind === 'heater' && (r.id === 'a' || r.id === 'b') && fields.btu === 200000) delete fields.btu;   // the planner's own old figure, not his (#1046)
        house = putThing(r, house, kind, fields, at) || house;
      }
      for (const key of Object.keys((freed && freed[r.id]) || {})) {
        if (!PORTS.some(p => p.key === key) || (plan && plan.free && plan.free[key] !== undefined)) continue;
        // an output something was put on since it was freed is not free
        if (Object.values(said).some(g => g && g.by === key) || Object.values((plan && plan.gear) || {}).some(g => g.by === key)) continue;
        house = freeOutput(r, house, key, '', at) || house;
      }
      if (house !== plan) out = { ...out, [r.id]: house };
    }
    return out === houses ? null : out;
  }
  root.LRFHouseControls = { freeOutput, putThing, record, records, takeIn, CODE, COOL, FAST, FLOORS, GEAR, HEAT, LEAN, MOVES, OFFSET, OPENS, PACE, PORTS, STEP, VENT, WIDEST, aim, autoOf, clamp, clashes, closeUp, coldAfter, freezeAfter, heatFloor, isOff, ladder, limits, mayOff, mayPilot, moveStart, moved, openFields, openUp, same, startFields, startsAt, steps, suggest, things, whole };
  if (typeof module !== 'undefined') module.exports = root.LRFHouseControls;
})(typeof window !== 'undefined' ? window : globalThis);
