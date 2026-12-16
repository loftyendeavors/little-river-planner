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
 *     alarm1h, hc_delay, on2auto, dry, timer1, timer2, shade }, can: [keys it will send], run: may it start a run, guardF: the coldest
 *     the heat may come on at, runs: { key: { until, then } }, kept: { key: the day to be reminded of an output left off } }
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
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /** The things of a house a grower works, in the order they come on from cold to hot: each with the outputs behind it.
   * names: what each output moves, { [output]: { as, name } }, from the house's record and from what he has named since. */
  function things(set, names) {
    const out = [], lost = [];
    const named = key => names[key] || null;
    for (const key of HEAT) {
      const n = named(key), on = set[key].mode !== 'OFF';
      if (n && n.as === 'none') continue;
      if (n || on) out.push({ id: key, kind: 'heat', keys: [key], icon: 'flame', name: n ? n.name : CODE[key], code: CODE[key], known: !!n });
      else lost.push(key);
    }
    out.push({ id: 'vent', kind: 'vent', keys: VENT, icon: 'vent', name: 'Vents', code: 'Vent C and D', known: true });
    for (const key of COOL) {
      const n = named(key);
      if (n && n.as === 'none') continue;
      if (n) out.push({ id: key, kind: 'cool', keys: [key], icon: MOVES[n.as].icon, name: n.name, code: CODE[key], known: true });
      else if (set[key].mode !== 'OFF') out.push({ id: key, kind: 'cool', keys: [key], icon: 'fan', name: CODE[key], code: CODE[key], known: false });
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
      const most = Math.min(OFFSET, sp - settings.guardF);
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

  /** What does not go together, each beside the thing it is about: { [thing id]: sentence }. other: a heater on its own thermostat. */
  function clashes(list, set, sp, other) {
    const out = {}, put = (id, text) => { out[id] = out[id] || text; };
    const heat = list.filter(t => t.kind === 'heat' && !isOff(t, set)).map(t => startsAt(t, set, sp)), first = heat.length ? Math.max(...heat) : null;
    for (const t of list) {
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
   * What the rules would set differently, each as a change like any other: [{ id, key, fields, from, to, stage, title, why }], most worth doing
   * first, and empty when there is nothing. Written rules, each with its reason; nothing here is guessed and nothing is sent.
   * set, prog: as the controller has them. list: things(). advise(over): LRFClimate.advise() for the crop in the house, where `over` is how far
   * over the set point the first cooling comes on, with `sky` (how the day ahead is said) and `crop`; null for a house with no crop or no
   * recipe, which is then not steered at all.
   */
  function suggest({ set, prog, list, advise }) {
    const out = [], after = { ...prog }, vents = list.find(t => t.kind === 'vent'), open = vents && !isOff(vents, set);
    let over = open ? set.vent3.st : Math.min(...list.filter(t => t.kind === 'cool' && !isOff(t, set)).map(t => set[t.id].offset), 99);
    if (open) {
      const v = set.vent3, sp = prog.daysp, top = sp + v.st * 5, st = Math.max(STEP[0], Math.floor((set.alarm1h - 2 - sp) / 5));
      if (top > set.alarm1h && st < v.st) {
        over = st;   // the day's set point is worked out for the vents as they would be
        out.push({ id: 'vent', key: 'vent3', twin: 'vent4', fields: { st }, from: sp + v.st, to: sp + st, stage: 'day', title: 'Vents open sooner', why: `They are fully open only at ${top}°F, after the hot alarm at ${set.alarm1h}°F. This opens them fully by ${sp + st * 5}°F` });
      }
      for (const [k, other] of [VENT, [...VENT].reverse()]) if (!set[k].wind1OR && set[other].wind1OR) out.push({ id: 'vent', key: k, fields: { wind1OR: 1 }, title: `${CODE[k]} pulls back in wind`, why: `${CODE[other]} already does, and the two should match`, tune: true });
    }
    const advice = advise && over < 99 ? advise(over) : null, under = set.h1.offset;
    for (const c of advice ? advice.changes : []) {
      if (c.key === 'nitsp1') {
        const fields = { nitsp: c.to, ...(prog.difsp !== c.to && { difsp: c.to }) };   // the pre-dawn stage is night to the rules
        Object.assign(after, fields);
        out.push({ id: 'set', key: 'prog1', fields, from: c.from, to: c.to, stage: 'nite', title: 'Night set point', why: `${advice.sky}: the ${advice.crop} want nights of ${c.to - under}°F. The heat starts ${under}° under the set point` });
      } else if (c.key === 'daysp1') {
        after.daysp = c.to;
        out.push({ id: 'set', key: 'prog1', fields: { daysp: c.to }, from: c.from, to: c.to, stage: 'day', title: 'Day set point', why: `${advice.sky}: the ${advice.crop} want days of ${c.to + over}°F. Cooling starts ${over}° over the set point` });
      }
    }
    const heat = list.filter(t => t.kind === 'heat' && !isOff(t, set)).map(t => set[t.id].offset), least = Math.min(after.daysp, after.nitsp, after.difsp);
    if (heat.length && set.alarm1l >= least - Math.min(...heat)) {
      const to = least - Math.min(...heat) - 3;
      out.push({ id: 'alarm', key: 'alarm1l', fields: to, from: set.alarm1l, to, title: 'Cold alarm', why: `It would go before the heat has started, at ${least - Math.min(...heat)}°F` });
    }
    return out;
  }
  /** The fields of a value that a change moves, as the greenhouse service takes them: an output's mode and offset go together. */
  function moved(key, was, now) {
    if (typeof was !== 'object') return now;
    if (HEAT.includes(key) || COOL.includes(key)) return { mode: now.mode, offset: now.offset };
    return Object.fromEntries(Object.entries(now).filter(([k, v]) => !same(v, was[k])));
  }
  root.LRFHouseControls = { CODE, COOL, HEAT, MOVES, OFFSET, OPENS, STEP, VENT, WIDEST, autoOf, clamp, clashes, isOff, mayOff, moved, openFields, same, startFields, startsAt, steps, suggest, things };
  if (typeof module !== 'undefined') module.exports = root.LRFHouseControls;
})(typeof window !== 'undefined' ? window : globalThis);
