/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A garden's own settings (#1415): its name, its kind, the days it is open and how many days it holds frost off, and what a change of them moves.
 *
 * They are kept on the garden's record and touch no planting: a harvest moves because the plan is worked out from them, so Undo puts all of it
 * back. A garden is always meant by its id; a name can be another garden's.
 *
 *   LRFGardenSet.KINDS                              [{ type, name, words, grows }]: the kinds a grower can choose
 *   LRFGardenSet.read(garden)                       { name, type, open, close, frost, days }: as they stand. open, close: 'MM-DD', or '' for all year;
 *                                                   frost: false where the garden keeps frost out
 *   LRFGardenSet.after(garden, change, lib, one)    the record with a change of any of { name, type, open, close, days }; the same record when nothing
 *                                                   differs. one: the garden has a place of its own on the Map, so its name there is this one
 *   LRFGardenSet.wrong(plan, garden)                why the record can't stand, or ''. sound(garden): its days open make a season
 *   LRFGardenSet.label(before, after)               the change in a line, for Undo
 *   LRFGardenSet.ownFrost(garden, lib)              the grower's own days of frost, where they aren't those of the garden's kind; else null
 *   LRFGardenSet.moves(before, after, id, tools)    what the change does to the plan, from the engines before and after it
 *
 * No DOM and no storage. It runs in the browser and in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./farmdates.js'));
  else root.LRFGardenSet = factory(root.LRFEngine, root.LRFFarmDates);
})(typeof self !== 'undefined' ? self : this, function (E, FD) {
  'use strict';
  /** grows: the same kind as `growingEnvironment` says it, where a garden's record carries one; the engine goes by that first. */
  const KINDS = [
    { type: 'field', name: 'Open field', words: 'an open field', grows: 'outdoor' },
    { type: 'tunnel', name: 'Unheated tunnel', words: 'an unheated tunnel', grows: 'unheated' },
    { type: 'greenhouse', name: 'Heated greenhouse', words: 'a heated greenhouse', grows: 'heated' }
  ];
  const LEAST = 0, MOST = 60;   // days of frost a grower can set
  const kindOf = type => KINDS.find(k => k.type === type);
  const day = md => (FD.validMonthDay(md) ? md : '');
  const read = g => ({ name: String(g.name || ''), type: g.type || '', open: day(g.open), close: day(g.close), frost: !!g.frost, days: Number.isFinite(+g.frostOffset) ? +g.frostOffset : 0 });
  const same = (a, b) => JSON.stringify(read(a)) === JSON.stringify(read(b));

  function after(garden, change, lib, one = false) {
    const out = { ...garden }, to = { ...change }, own = to.type && to.type !== garden.type && lib.gardenTypes[to.type];
    if (typeof to.name === 'string') out.name = to.name.replace(/\s+/g, ' ').trim();
    if (own) {
      Object.assign(out, { type: to.type, dtmFactor: own.dtmFactor, frost: own.frost, frostOffset: own.frostOffset });
      const env = garden.growingEnvironment;
      if (env && env.v === 1 && kindOf(to.type)) out.growingEnvironment = { ...env, kind: kindOf(to.type).grows };
    }
    if (Number.isFinite(to.days)) out.frostOffset = to.days;
    for (const end of ['open', 'close']) if (typeof to[end] === 'string') out[end] = day(to[end]);
    if (same(garden, out)) return garden;
    if (one && out.name !== garden.name && out.onMap && out.onMap.name) {
      const { name: _, ...on } = out.onMap;
      if (Object.keys(on).length) out.onMap = on;
      else delete out.onMap;
    }
    return out;
  }
  const sound = garden => {
    const x = read(garden);
    return !(x.open && x.close) || x.open < x.close;
  };
  function wrong(plan, garden) {
    const x = read(garden);
    if (!x.name) return 'Give the garden a name.';
    if (x.name.length > 60) return 'A name of 60 letters or fewer.';
    // two gardens that share a name already may keep it: what is refused is a new name that another has
    const others = (plan.gardens || []).filter(g => g.id !== garden.id), stood = (plan.gardens || []).find(g => g.id === garden.id);
    if (!(stood && read(stood).name === x.name) && others.some(g => g.name === x.name)) return `Another garden is already called ${x.name}.`;
    return sound(garden) ? '' : 'The garden has to close after it opens.';
  }
  const span = x => (x.open && x.close ? `${FD.word(x.open)} to ${FD.word(x.close)}` : x.open ? `from ${FD.word(x.open)}` : x.close ? `until ${FD.word(x.close)}` : 'all year');
  function label(before, now) {
    const a = read(before), b = read(now), said = [];
    if (a.name !== b.name) said.push(['name', `Rename ${a.name} to ${b.name}`]);
    if (a.type !== b.type) said.push(['kind', `${b.name} is ${(kindOf(b.type) || { words: b.type }).words}`]);
    if (a.open !== b.open || a.close !== b.close) said.push(['days open', `${b.name} is open ${span(b)}`]);
    if (a.type === b.type && (a.days !== b.days || a.frost !== b.frost)) said.push(['days of frost', `${b.name} holds frost off ${b.days} day${b.days === 1 ? '' : 's'}`]);
    const names = said.map(x => x[0]);
    return said.length === 1 ? said[0][1] : `${b.name}: ${names.slice(0, -1).join(', ')} and ${names.at(-1)} changed`;
  }
  function ownFrost(garden, lib) {
    const x = read(garden), own = lib.gardenTypes[x.type];
    return own && x.frost && !(own.frost && own.frostOffset === x.days) ? x.days : null;
  }

  /** Is it in the ground or its seed sown, by the grower's own record? */
  const begun = p => ['sow', 'field'].some(k => typeof (p.done || {})[k] === 'string');
  /** Why a crop is picked on no day, in the engine's own words: the frost, or a harvest that starts after the last day its ground allows. */
  function unpicked(eng, p, r) {
    const said = eng.warnings(p, r), of = kind => said.find(w => w.k === kind);
    return ((r.frostCut ? of('frost') : of('timing')) || of('outcome') || { t: '' }).t;
  }
  /**
   * { picks, stops, starts, first, last, longer, shifted, sown, held, sowings, fresh, settled, unfit, fits, worth }
   *   picks      the plantings that pick on other days, by id. longer: { least, most } days their last pick moves where no first pick does (later is
   *              more than 0); shifted: the days first and last pick both move, where they do so together; else null
   *   stops      the plantings that are no longer picked at all: ready after the frost or the garden's last day. starts: those that now are. Such a
   *              planting has a last day for the engine, before its first, and no pick on it: that day is never said
   *   first      [was, now]: the first pick of all three together; last: the last one; null where it stays, and where none picks both before and after
   *   sown       how many of the three are sown or planted already: their own day stays
   *   held       plantings that pick on the same days, or nothing, but free their ground on another
   *   sowings    plantings still to be sown whose sowing, planting or moving out falls on another day
   *   fresh, settled   pairs booked into the same ground: new ones, and those that are no more
   *   unfit      { id, why }: plantings that no longer fit the days here; fits: how many fit again
   *   worth      the season's projected revenue, [was, now]
   */
  function moves(before, now, id, tools = {}) {
    const here = eng => {
      const mine = new Set((eng.plan.beds || []).filter(b => b.gardenId === id || (b.shelter && b.shelter.gardenId === id)).map(b => b.id));
      return p => mine.has(p.bedId) || !!(p.shelter && p.shelter.gardenId === id);
    };
    const x = FD.compare(before, now, { ...tools, of: here(now) }), dayOf = d => E.d2s(d), picks = [], stops = [], starts = [], ends = [];
    const touched = new Set([...x.harvest, ...x.dates].map(m => m.id));
    for (const pid of touched) {
      const p = now.planting(pid), a = before.calc(before.planting(pid)), b = now.calc(p), was = [dayOf(a.first), dayOf(a.last)], is = [dayOf(b.first), dayOf(b.last)];
      if (now.isCoverCrop(b.c) || !(a.harvestDays > 0 || b.harvestDays > 0) || (was[0] === is[0] && was[1] === is[1])) continue;
      (a.harvestDays > 0 ? b.harvestDays > 0 ? picks : stops : starts).push(pid);
      ends.push({ p, was: a.harvestDays > 0 && was, is: b.harvestDays > 0 && is, first: E.dayDiff(b.first, a.first), last: E.dayDiff(b.last, a.last), why: b.harvestDays > 0 ? '' : unpicked(now, p, b) });
    }
    const both = ends.filter(e => e.was && e.is), edge = (i, pick) => {
      if (!both.length) return null;
      const [was, is] = ['was', 'is'].map(k => ends.filter(e => e[k]).map(e => e[k][i]).sort().at(pick));
      return was === is ? null : [was, is];
    };
    const lasts = both.map(e => e.last), one = new Set(both.map(e => `${e.first}|${e.last}`)).size === 1 && both[0];
    const unfit = [...ends.filter(e => e.why).map(e => ({ id: e.p.id, why: e.why })), ...x.outside, ...x.frosted].filter((m, i, all) => all.findIndex(o => o.id === m.id) === i).map(m => ({ id: m.id, why: m.why }));
    const kept = new Set([...picks, ...stops, ...starts]);
    return {
      picks, stops, starts, first: edge(0, 0), last: edge(1, -1),
      longer: both.length && both.every(e => !e.first) && (lasts.every(d => d > 0) || lasts.every(d => d < 0)) ? { least: Math.min(...lasts.map(Math.abs)) * Math.sign(lasts[0]), most: Math.max(...lasts.map(Math.abs)) * Math.sign(lasts[0]) } : null,
      shifted: one && one.first && one.first === one.last ? one.first : null,
      sown: ends.filter(e => begun(e.p)).length,
      held: x.harvest.filter(m => !kept.has(m.id)).length,
      sowings: new Set([...x.dates.filter(m => m.was.sow !== m.now.sow || m.was.field !== m.now.field), ...x.out].map(m => m.id)).size,
      fresh: x.ground.fresh.length, settled: x.ground.settled.length, unfit, fits: x.inside.length, worth: x.worth, same: x.same
    };
  }
  return { KINDS, LEAST, MOST, read, after, sound, wrong, label, span, ownFrost, moves };
});
