/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Setting up a watering zone (#1489): the beds one valve waters, its clock and station, its longest run, and the drip tape of its garden,
 * from which the gallons a minute are worked out.
 * Pure rules only: no screen, nothing saved here, nothing sent to a clock.
 *
 * A draft is the zone as it stands on the page: { id, gardenId, name, beds, clock, station, longest, flow, rate, kit }. flow says where its
 * gallons a minute come from: 'tape' (the garden's drip tape, `kit`) or 'typed' (`rate`, or the figures it was saved with). was: the zone as
 * it stood when the page took it up; stood: its garden's tape and parts then. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const W = node ? require('./waterfeed.js') : root.LRFWaterFeed;
  const Q = node ? require('./equipment.js') : root.LRFEquipment;
  const H = node ? require('./hydrawise.js') : root.LRFHydrawise;

  const zonesOf = (book, gardenId) => W.values(book.zones).filter(z => !gardenId || z.gardenId === gardenId);
  const bedsOf = (eng, gardenId) => eng.plan.beds.filter(b => b.gardenId === gardenId && b.active !== false);
  /** The beds a zone waters: those it names, or, naming none, every bed of its garden that no other zone names. */
  function watersOf(eng, book, zone) {
    if (zone.beds?.length) return zone.beds;
    const named = new Set(zonesOf(book, zone.gardenId).flatMap(z => z.beds || []));
    return bedsOf(eng, zone.gardenId).map(b => b.id).filter(id => !named.has(id));
  }
  const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  // ── the draft ──
  /** The drip tape and its parts a garden stands on, as they are chosen on the page. Nothing chosen yet: the farm's usual ones. */
  function kitOf(book, gardenId) {
    const own = book.setups?.[gardenId], now = W.gardenKit(book, gardenId);
    return { gardenId, tape: own ? own.tape : W.standard(book, 'tapes').id, regulator: now.regulator.id, injector: now.injector.id, psi: own?.psi ?? null, catchMl: own?.catchMl ?? null };
  }
  /** A garden keeps typed flows where it has no tape and one of its zones has a flow, and where it has no soil bed for a tape to lie on. */
  function typedIn(eng, book, gardenId) {
    return !book.setups?.[gardenId] && (zonesOf(book, gardenId).some(z => z.rate != null || z.tapeRate != null) || !bedsOf(eng, gardenId).some(b => eng.isSoilBed(b)));
  }
  /** One zone as it is saved, or a new one where zoneId names none. */
  function draftOf(eng, book, gardenId, zoneId = '') {
    const zone = book.zones?.[zoneId] || null, limits = W.readZoneLimits(zone);
    // a name made from its station or its beds is made again as they change, so only one that was typed is kept
    const made = zone && calledBy(eng, { gardenId, name: '', clock: zone.controller, station: zone.station, beds: new Set(watersOf(eng, book, zone)) });
    return { id: zone ? zone.id : '', gardenId, name: zone && zone.name !== made ? zone.name : '', beds: new Set(zone ? watersOf(eng, book, zone) : []), clock: zone?.controller || '', station: zone?.station || '', longest: limits.maxMinutes ?? '',
      ...waysOf(eng, book, gardenId), rate: '', chosen: false, was: zone ? JSON.stringify(zone) : '' };
  }
  const stands = (book, gardenId) => JSON.stringify([book.setups?.[gardenId] || null, kitOf(book, gardenId)]);
  /** Where a garden's gallons a minute come from as it is saved: read again while nothing else was chosen on the page (`chosen`: a pressure, a part or a typed flow), so a change from another device is never put back. */
  const waysOf = (eng, book, gardenId) => ({ flow: typedIn(eng, book, gardenId) ? 'typed' : 'tape', kit: kitOf(book, gardenId), stood: stands(book, gardenId) });
  /** Throws where a tape or a part of the garden was changed on another device after one was chosen on the page: the page holds the whole set-up, and would put the old one back. */
  function unmoved(book, draft) {
    if (draft.chosen && stands(book, draft.gardenId) !== draft.stood) throw Error('This garden’s drip tape was changed on another device. Go back and open it again.');
  }
  /** The clocks there are to choose from: the ones the sync service reads, then any a zone names, then the draft's own (`now`). */
  function clocks(book, status, now) {
    const names = [...(status?.controllers || []).map(c => c.name), ...zonesOf(book).map(z => z.controller), now].filter(Boolean);
    return names.filter((name, i) => names.findIndex(x => same(x, name)) === i);
  }
  /**
   * The other zones that name this draft's station: { here, away, gone }. gardens: the ones the farm shows. away: those of a garden in a part
   * that is left out: its valve is still there, so it keeps its station. gone: those of a garden that is no longer on the farm or is switched off.
   * No page opens them, so the station is let go of by them when it is set for another.
   */
  function holders(eng, book, draft, gardens = eng.plan.gardens.filter(g => g.active !== false)) {
    const all = draft.clock && draft.station ? H.zonesOf(zonesOf(book), draft.clock, Number(draft.station)).filter(z => z.id !== draft.id) : [], shown = z => gardens.some(g => g.id === z.gardenId), stands = z => eng.plan.gardens.some(g => g.id === z.gardenId && g.active !== false);
    return { here: all.filter(shown), away: all.filter(z => !shown(z) && stands(z)), gone: all.filter(z => !shown(z) && !stands(z)) };
  }
  /** The first station of a clock no zone names: among those the clock has where it was read, else the next number. */
  function freeStation(book, status, clock) {
    const read = (status?.controllers || []).find(c => same(c.name, clock))?.zones || [], free = n => !H.zonesOf(zonesOf(book), clock, n).length;
    const named = read.map(s => s.relay).filter(free).sort((a, b) => a - b);
    return named[0] ?? Array.from({ length: 99 }, (_, i) => i + 1).find(free) ?? '';
  }
  /** What a zone is called where no name was typed: its station, or its beds. */
  function calledBy(eng, draft) {
    if (draft.name.trim()) return draft.name.trim();
    if (draft.clock && draft.station) return `Station ${draft.station}`;
    const beds = bedsOf(eng, draft.gardenId), on = beds.filter(b => draft.beds.has(b.id));
    return !on.length || on.length === beds.length ? 'All of it' : `Bed${on.length === 1 ? '' : 's'} ${on.map(b => b.bed).join(', ')}`;
  }

  // ── what it gives ──
  /** A bed's drip lines: those of the day, else those of what comes next in it, else of what stood in it last. null where none are known. */
  function linesIn(eng, bed, day) {
    const now = W.assumedBedLinesOn(eng, bed, day);
    if (now.plantings.length) return now.lines;
    const date = +E.s2d(day), rows = eng.plantingsIn(bed.id).map(p => ({ p, span: (r => (r ? W.spanOf(eng, p, r) : [NaN]))(eng.calc(p)) })).filter(x => Number.isFinite(x.span[0])).sort((a, b) => a.span[0] - b.span[0]);
    const near = [...rows.filter(x => x.span[0] > date), ...rows.filter(x => x.span[1] < date).reverse()];
    for (const { p } of near) {
      const { lines } = W.linesOf(eng, p);
      if (lines != null) return lines;
    }
    return null;
  }
  /** The day a bed is drawn on: today, or, while its whole garden is bare, the day the next crop goes into it. */
  function shownOn(eng, gardenId, day) {
    const date = +E.s2d(day), beds = bedsOf(eng, gardenId), planted = beds.some(b => W.bedLinesOn(eng, b, E.s2d(day)).plantings.length);
    return bed => {
      const next = planted ? [] : eng.plantingsIn(bed.id).map(p => (r => (r ? W.spanOf(eng, p, r)[0] : NaN))(eng.calc(p))).filter(x => x > date);
      return next.length ? E.d2s(new Date(Math.min(...next))) : day;
    };
  }
  /** The count most of some beds have: what an open bed that never had a crop is taken to have, as its neighbors do. The smaller of two that tie. */
  function usualLines(lines) {
    const known = lines.filter(n => n > 0), votes = n => known.filter(x => x === n).length;
    return known.length ? known.reduce((best, n) => (votes(n) > votes(best) || (votes(n) === votes(best) && n < best) ? n : best)) : null;
  }
  const kitFor = (book, draft) => W.gardenKit({ ...book, setups: { ...book.setups, [draft.gardenId]: draft.kit } }, draft.gardenId);
  /**
   * What the zone gives with every one of its beds on: { gpm, why, minutes, gallons, inches, usual }. It is what the valve gives as it is laid,
   * open beds too; a watering is worked out from the beds planted on its day. minutes: its longest run, or an hour where none is set.
   * usual: how many of its beds are taken to have the lines of their neighbors.
   */
  function gives(eng, book, draft, day) {
    const garden = eng.plan.gardens.find(g => g.id === draft.gardenId), basis = W.bedBasis(eng, garden), beds = bedsOf(eng, draft.gardenId).filter(b => draft.beds.has(b.id)), minutes = draft.longest === '' ? 60 : draft.longest;
    let gpm = null, why = '', usual = 0;
    if (draft.flow === 'typed') {
      const saved = book.zones?.[draft.id];
      gpm = draft.rate !== '' ? draft.rate : saved ? W.zoneRate({ ...saved, beds: beds.map(b => b.id) }, eng.plan.beds) : null;
      if (gpm === null) why = 'No flow is typed for it yet';
    } else {
      const kit = kitFor(book, draft), soil = beds.filter(b => eng.isSoilBed(b)), known = new Map(bedsOf(eng, draft.gardenId).filter(b => eng.isSoilBed(b)).map(b => [b.id, linesIn(eng, b, day)]));
      const most = usualLines(soil.map(b => known.get(b.id))) ?? usualLines([...known.values()]), short = soil.find(b => !(b.l > 0));
      if (!kit.tape) why = 'The drip tape saved here isn’t on the list any more';
      else if (short) why = `Bed ${short.bed} has no length`;
      else if (soil.length && most === null) why = 'None of these beds has its drip lines set yet';
      else if (soil.length) {
        const { gpm: per } = W.zoneFactor(kit.tape, draft.kit);
        usual = soil.filter(b => known.get(b.id) == null).length;
        gpm = soil.reduce((sum, b) => sum + W.bedGpm(per, b.l, known.get(b.id) ?? most), 0);
      }
    }
    const area = beds.reduce((sum, b) => sum + (basis.areaOf(b.id) || 0), 0), gallons = gpm === null ? null : gpm * minutes;
    return { gpm, why, minutes, gallons, inches: gallons !== null && area > 0 ? W.inchesOver(gallons, area) : null, usual };
  }
  /** What the parts say of a flow: under the regulator's floor, over the injector's top, a regulator too strong for the tape. */
  const warnings = (book, draft, gpm) => (draft.flow === 'tape' ? W.kitWarnings(kitFor(book, draft), [{ name: draft.name || 'This zone', gpm }]) : []);

  // ── saving ──
  const setupsWithout = (book, gardenId) => Object.fromEntries(Object.entries(book.setups || {}).filter(([id]) => id !== gardenId));
  /** The book with the garden's tape and parts as chosen. farm: they are the farm's usual ones from now on as well. Past waterings stay as they are. */
  function withKit(book, kit, farm) {
    if (!W.piece(book, 'tapes', kit.tape)) throw Error('Choose a drip tape.');
    for (const [value, words] of [[kit.psi, 'the pressure at the tape'], [kit.catchMl, 'the millilitres caught']]) if (value !== null) W.number(value, words, 0.000001);
    return { ...book, setups: { ...book.setups, [kit.gardenId]: { ...kit } }, ...(farm ? { standard: { ...book.standard, tapes: kit.tape, regulators: kit.regulator, injectors: kit.injector } } : {}) };
  }
  /** The beds pressed that another valve waters now: a bed has one header, so they come over to this one. */
  function comingOver(eng, book, draft) {
    const was = book.zones?.[draft.id], before = new Set(was ? watersOf(eng, book, was) : []);
    return zonesOf(book, draft.gardenId).filter(z => z.id !== draft.id).map(zone => ({ zone, beds: watersOf(eng, book, zone).filter(id => draft.beds.has(id) && !before.has(id)) })).filter(x => x.beds.length);
  }
  /**
   * The book with the zone saved: { book, zone }. id: what a new one is kept under; gardens: as for `holders`. It throws, in the grower's words, where it can't be:
   * another zone has its station, or a valve would be left with no bed: naming none, it would read as one that waters the whole garden.
   */
  function saved(eng, book, draft, id, gardens) {
    if (draft.id && JSON.stringify(book.zones?.[draft.id]) !== draft.was) throw Error('This zone was changed on another device. Go back and open it again.');
    unmoved(book, draft);
    const old = book.zones?.[draft.id] || {}, beds = bedsOf(eng, draft.gardenId).filter(b => draft.beds.has(b.id)).map(b => b.id);
    const clock = Q.station(draft.clock, draft.clock ? draft.station : ''), { here: [held], away, gone } = holders(eng, book, draft, gardens);
    if (held) throw Error(`Station ${draft.station} already waters ${held.name}${held.gardenId === draft.gardenId ? '' : `, in ${eng.plan.gardens.find(g => g.id === held.gardenId)?.name || 'another garden'}`}. Choose a free one.`);
    if (away.length) throw Error(`Station ${draft.station} already waters a zone of a part you left out. Choose a free one.`);
    if (!beds.length && bedsOf(eng, draft.gardenId).length) throw Error('Press the beds this valve waters first.');
    let next = book;
    for (const { zone, beds: moved } of comingOver(eng, book, draft)) {
      const left = watersOf(eng, book, zone).filter(x => !moved.includes(x));
      if (!left.length) throw Error(`${zone.name} would have no bed left. Give it another bed first.`);
      next = W.put(next, 'zones', { ...zone, beds: left });
    }
    const offClock = ({ controller: _clock, station: _station, ...rest }) => rest, rest = offClock(old), typed = draft.flow === 'typed' && draft.rate !== '';
    const zone = { ...rest, id: draft.id || id, gardenId: draft.gardenId, name: W.name(calledBy(eng, draft), 'a name for the zone'), beds, ...clock,
      ...(typed ? { rate: W.number(draft.rate, 'the gallons a minute', 0.000001), tapeRate: null, lines: null } : { rate: old.rate ?? null, tapeRate: old.tapeRate ?? null, lines: old.lines ?? null }) };
    for (const z of gone) next = W.put(next, 'zones', offClock(z));
    next = W.setZoneLimits(W.put(next, 'zones', zone), zone.id, { maxMinutes: draft.longest });
    const own = book.setups?.[draft.gardenId];
    if (draft.flow === 'typed') {
      if (draft.chosen && own) next = { ...next, setups: setupsWithout(next, draft.gardenId) };
    } else if (draft.chosen || !own) next = withKit(next, draft.kit);
    return { book: next, zone: next.zones[zone.id] };
  }

  // ── past waterings ──
  /** The flow a garden's setup gives a watering, from the beds planted on its own day: what is stored on it. With no tape, none. */
  function flowFor(eng, book, setup, gardenId) {
    const kit = W.gardenKit({ ...book, setups: { ...book.setups, [gardenId]: setup } }, gardenId);
    if (!kit.tape) return () => null;
    const per = W.zoneFactor(kit.tape, setup).gpm, basis = W.flowBasis(kit), zone = Q.farmTimeZone(eng.plan);
    return r => (W.hasTime(r.at) ? W.runFlowOn(eng, r, per, E.s2d(Q.farmDayOf(r.at, zone)), basis) : undefined);
  }
  /**
   * What working a garden's past waterings out again with its tape of now would do: { book, runs, before, after, unknownBefore, unknownAfter, left }.
   * runs: how many change; left: how many stay because nothing was planted there that day, or a bed is gone. null where none changes.
   */
  function past(eng, book, gardenId) {
    const again = W.reflowRuns(book, gardenId, flowFor(eng, book, book.setups?.[gardenId], gardenId)), sum = key => again.zones.reduce((n, z) => n + z[key], 0), runs = sum('runs');
    return runs ? { book: again.book, runs, before: sum('before'), after: sum('after'), unknownBefore: sum('unknownBefore'), unknownAfter: sum('unknownAfter'), left: sum('left') + sum('leftRemoved') } : null;
  }

  const api = { zonesOf, bedsOf, watersOf, draftOf, waysOf, kitOf, clocks, unmoved, holders, freeStation, calledBy, linesIn, shownOn, usualLines, gives, warnings, comingOver, withKit, saved, flowFor, past, count };
  if (node) module.exports = api;
  else root.LRFZoneSetup = api;
})(typeof window === 'undefined' ? globalThis : window);
