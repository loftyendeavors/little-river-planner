/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What every bed on the Map says to a crop that looks for one (#1391): js/mapplant.js and js/mapmove.js ask, and draw what they are told.
 *
 * The planner decides (App.preview): this file asks it for every bed and puts the answers in order. Nothing is changed here.
 *
 *   const ask = LRFMapAnswer.of(engine, lay, say)     lay: js/maplay.js, say: js/mapsay.js. Kept while the plan and the beds stand
 *   ask.bed(payload, id, day)      { id, how, first, last, res }. how: 'whole' it goes in, and its first pick comes before the ground closes;
 *                                  'part' only a part of the bed is free; 'late' it goes in, too late to be picked; 'taken' the ground is
 *                                  held, and can be shared; 'trade' a planting that is moved would change places with the one there; 'worse'
 *                                  a planting that is moved or copied, or one it trades with, would be out of season there, and is not where
 *                                  it stands, or is less so; 'no' it cannot stand there that day. day: also a date, for a planting that keeps its own.
 *                                  gone: of a new crop, the day its trays were to be sown, where that is before today. Only a grower who has the
 *                                  plants can set it out, so no list offers it and no first day is one of these
 *   ask.all(payload, day)          every bed's answer: a map by id
 *   ask.offered(payload, day)      { beds: the answers a crop is offered, the best first, each with `tier` (1 to 4), `why` and `words`, all }
 *   ask.firstDay(payload, day)     the first day from it on that a bed takes the crop whole and it can still be sown for, the weeks its plants are
 *                                  raised counted from today; else the first such day of the year, not before today; null: none does
 *   ask.crops(day, bed)            every crop on the grower's list with its varieties: { crop, name, kinds, whole, first, sown }: how many beds take it
 *                                  that day (or whether that one bed does), the day of its first pick, and the day it is sown
 *   ask.answer(payload, day, bed)  { whole, first, sown, field, gone }: the same for one crop; gone: a bed would take it, but its seed was due before today
 *
 * payload is App.preview's: { cropId, varietyId }, { waitingId } or { plantingId }. A day is counted from January 1 of the plan's year.
 *
 * Best first: the bed that has just finished a crop, then one that was open all season; before that, a bed as
 * long as the ones the grower plants this crop in, and last one where the same family has just stood.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, Ahead = root.LRFSuccession;
  const PART = 4;

  function read(eng, lay, say, today) {
    const beds = lay.gardens.filter(g => g.kind !== 'crates').flatMap(g => g.beds), last = say.days - 1, clampDay = d => Math.max(0, Math.min(last, d));
    const field = b => eng.envOf(b.bed) === 'field', used = new Map();
    for (const p of eng.plan.plantings) used.set(p.cropId, (used.get(p.cropId) || 0) + 1);

    // ── one bed ──
    /** Picked in a later year on purpose: what stands for years, and what is planted in fall for the next season. */
    const overWinter = c => eng.isPerennial(c) || eng.isCoverCrop(c) || ['bulb', 'clove'].includes(c.plantingMaterial || c.material);
    function late(b, r) {
      if (overWinter(r.c)) return field(b) && say.dayOf(r.field) > say.season.closes;
      const pick = E.validDate(r.first) ? say.dayOf(r.first) : Infinity;
      return pick > (field(b) ? say.season.to : last) || (field(b) && say.dayOf(r.field) > say.season.closes);
    }
    const goesOut = r => (r.out > r.field ? r.out : r.field), sound = (p, r) => eng.firstSoundDate(r.c, r.b, goesOut(r), p);
    /** What a new planting is refused for on its day: ground not ready, the field closed, no pick before the season ends. */
    const outOfSeason = (p, r) => sound(p, r) > goesOut(r) || late({ bed: r.b }, r) || !!Ahead.seasonTrouble(eng, p, r);
    /** By how much, each on its own: days too early, days past the last field day, days picked after its garden closes; then no pick that year, none before the field's frost, none at all. */
    function howFar(p, r) {
      const out = goesOut(r), year = out.getFullYear(), past = (a, z) => (E.validDate(a) && E.validDate(z) ? Math.max(0, E.dayDiff(a, z)) : 0);
      const pick = E.validDate(r.first) ? r.first : Infinity, yearly = !overWinter(r.c), shuts = E.validDate(r.last) ? E.monthDayDate(r.last.getFullYear(), (r.g || {}).close) : null;
      return [past(sound(p, r), out), past(out, eng.lastFieldDate(r.c, r.b, year)), past(r.last, shuts), +(yearly && pick > new Date(year, 11, 31)), +(yearly && field({ bed: r.b }) && pick > eng.frostDates(year).first), +(r.harvestDays === 0 && !eng.isCoverCrop(r.c))];
    }
    /** A planting may already stand out of season, by the grower's choice: it may go wherever that grows no worse. */
    function worse(before, after) {
      const r = eng.evaluate(after), was = eng.calc(before);
      if (!r || !outOfSeason(after, r)) return false;
      if (!was || !outOfSeason(before, was)) return true;
      const now = howFar(before, was);
      return howFar(after, r).some((n, i) => n > now[i]);
    }
    function bed(payload, id, day) {
      const b = lay.bed(id), res = App.preview(payload, { bedId: id, date: E.validDate(day) ? day : say.dateOf[day], survey: true }), { r } = res, out = { id, res, how: 'no' };
      if (r && !eng.isCoverCrop(r.c)) Object.assign(out, { first: r.first, last: r.last });   // a cover crop is never picked
      if (res.state === 'split') out.how = 'taken';
      else if (res.state === 'swap') out.how = 'trade';
      else if (r && !res.shiftedFrom && (res.state === 'ok' || res.state === 'partial')) out.how = !payload.plantingId && !payload.waitingId && (late(b, r) || Ahead.seasonTrouble(eng, res.p, r)) ? 'late' : res.state === 'ok' ? 'whole' : 'part';
      const due = !payload.plantingId && !payload.waitingId && Ahead.seedGone(r, today);
      if (due) out.gone = due;
      if (payload.plantingId && ['whole', 'part', 'trade'].includes(out.how) && (res.ops || [{ before: eng.planting(payload.plantingId), after: res.p }]).some(o => worse(o.before, o.after))) out.how = 'worse';
      return out;
    }
    const cropOf = payload => {
      const p = payload.plantingId ? eng.planting(payload.plantingId) : payload.waitingId ? App.waitingOne(payload.waitingId) : payload;
      return p ? eng.crop(p.cropId) : null;
    };
    const suited = crop => beds.filter(b => Ahead.suits(eng, crop, b.bed));
    const all = (payload, day) => new Map(suited(cropOf(payload)).map(b => [b.id, bed(payload, b.id, day)]));

    // ── the order, and the one fact that sets a bed apart ──
    /** The length of the beds the grower plants this crop in; 0 where there is no habit. */
    function usual(cropId) {
      const n = new Map();
      for (const b of beds) for (const p of eng.isSoilBed(b.bed) ? eng.plantingsIn(b.id) : []) if (p.cropId === cropId) n.set(eng.capOf(b.bed), (n.get(eng.capOf(b.bed)) || 0) + 1);
      return ([...n].sort((a, z) => z[1] - a[1])[0] || [0])[0];
    }
    const lower = w => w.charAt(0).toLowerCase() + w.slice(1), feet = n => `${UI.num(n, 1)} ft`;
    function part(a) {
      const { r, rect } = a.res, b = lay.bed(a.id), rows = rect && rect.rows && rect.rows.count < rect.rows.total ? `${rect.rows.count} of ${rect.rows.total} rows` : '', ft = `${UI.num(r.physicalLength, 1)} ${eng.capUnit(b.bed)}`;
      return rows ? [`${ft}, ${rows}`, rows] : [ft];
    }
    function offered(payload, day) {
      const crop = cropOf(payload), answers = all(payload, day), room = [...answers.values()].filter(a => ['whole', 'part'].includes(a.how)), timely = room.some(a => !a.gone);
      // plants are raised for fewer days for a tower than for a bed: where some ground can still be sown for, the rest is not offered beside it
      const open = timely ? room.filter(a => !a.gone) : room, whole = open.filter(a => a.how === 'whole'), soil = a => eng.isSoilBed(lay.bed(a.id).bed), cap = a => eng.capOf(lay.bed(a.id).bed);
      const habit = usual(crop.id), length = whole.some(a => soil(a) && cap(a) === habit) ? habit : 0;
      const list = whole.map(a => {
        const L = cap(a), was = soil(a) ? say.stood(a.id, day) : null, kin = !!was && was.some(x => (eng.crop(x.cropId) || {}).family === crop.family), other = soil(a) && length && L !== length;
        const after = was ? `After ${lower(was[was.length - 1].crop)}` : '', why = kin ? after : other ? `${L < length ? 'Short' : 'Long'}, ${feet(L)}` : after || 'Open all season';
        const v = (kin ? 8 : 0) + (eng.dateWarnings(a.res.p, a.res.r).length ? 4 : 0) + (other ? (L < length ? 2 : 1) : 0) + (was ? 0 : 0.5);
        return { ...a, kin, why, words: why === 'Open all season' ? [why, 'All season'] : [why], v };
      }).sort((a, z) => a.v - z.v);
      list.forEach((a, i) => {
        a.tier = a.kin ? 3 : i ? 2 : 1;
      });
      const parts = open.filter(a => a.how === 'part').map(a => ({ ...a, tier: PART, words: part(a), why: part(a)[0] }));
      return { beds: [...list, ...parts], whole: list, all: answers };
    }

    // ── the first day ──
    /** The days on which something may change for a crop in a bed: the day asked for, and the days its ground comes free. */
    function daysOf(id, day) {
      const free = eng.plantingsIn(id).map(p => {
        const r = eng.calc(p), through = r && eng.occupancyThrough(p, r);
        return E.validDate(through) ? say.dayOf(through) + 1 : -1;
      });
      return [day, ...free.filter(d => d > day && d <= last)];
    }
    function firstFrom(payload, day) {
      const crop = cropOf(payload);
      let best = null;
      for (const b of suited(crop)) for (const d of daysOf(b.id, day)) {
        const sound = eng.firstSoundDate(crop, b.bed, say.dateOf[clampDay(d)]);
        let at = sound ? say.dayOf(sound) : -1;
        if (at < day || at > last || (best != null && at >= best)) continue;
        let a = bed(payload, b.id, at);
        if (a.gone) {   // as many days later as its sowing is late
          at += E.dayDiff(today, a.gone);
          if (at > last || (best != null && at >= best)) continue;
          a = bed(payload, b.id, at);
        }
        if (a.how === 'whole' && !a.gone) best = at;
      }
      return best;
    }
    /** Looked for again from the year's start; from today or a day still to come, from today. */
    const firstDay = (payload, day) => firstFrom(payload, day) ?? (day ? firstFrom(payload, say.dateOf[day] >= today ? Math.max(0, say.dayOf(today)) : 0) : null);

    // ── the grower's crops ──
    /** Where a crop has no season on a day, or its seed was due before today, that holds for every bed of that kind: asked once for each kind. */
    function wholeFor(payload, day, only) {
      const crop = cropOf(payload), shut = new Set(), out = [];
      for (const b of suited(crop)) {
        const kind = eng.envOf(b.bed) + eng.spaceKind(b.bed);
        if ((only && b.id !== only) || shut.has(kind) || say.cropsOn(b.id, day).length) continue;
        const a = bed(payload, b.id, day);
        if (a.how === 'whole') out.push(a);
        if (a.gone || a.res.shiftedFrom || a.how === 'late') shut.add(kind);
      }
      return out;
    }
    const listed = c => used.has(c.id) || eng.varietiesOf(c.id).length > 0;
    function kindsOf(cropId) {
      const n = new Map();
      for (const p of eng.plan.plantings) if (p.cropId === cropId) n.set(p.varietyId, (n.get(p.varietyId) || 0) + 1);
      return eng.varietiesOf(cropId).slice().sort((a, z) => (n.get(z.id) || 0) - (n.get(a.id) || 0)).map(v => ({ id: v.id, name: root.LRFMapSay.varietyWord(v.name, (eng.crop(cropId) || {}).name), uses: n.get(v.id) || 0 }));
    }
    const seen = new Map();
    function answer(payload, day, only) {
      const key = [payload.cropId, payload.varietyId || '', day, only || ''].join();
      if (!seen.has(key)) {
        const all = wholeFor(payload, day, only), list = all.filter(a => !a.gone), first = list.length ? list.reduce((a, z) => (z.first < a.first ? z : a)) : null, r = first && first.res.r;
        seen.set(key, { whole: list.length, first: first ? first.first || null : null, sown: r ? r.sow || r.field : null, field: r ? r.field : null, gone: !list.length && all.length > 0 });
      }
      return seen.get(key);
    }
    /** All that can stand on the Map; those not on the grower's list are only found by their name. */
    function crops() {
      return eng.crops().filter(c => !c.micro && suited(c).length).map(c => ({ crop: c, name: root.LRFMapSay.cropWord(c.name), listed: listed(c), uses: used.get(c.id) || 0, kinds: kindsOf(c.id) }));
    }
    return { beds, bed, all, offered, firstDay, crops, answer, cropOf, kindsOf, last };
  }

  let kept = null;
  function of(eng, lay, say) {
    const today = App.today();
    if (!kept || kept.eng !== eng || kept.lay !== lay || kept.say !== say || kept.today !== today) kept = { eng, lay, say, today, reader: read(eng, lay, say, E.s2d(today)) };
    return kept.reader;
  }
  root.LRFMapAnswer = { of, PART };
})(window);
