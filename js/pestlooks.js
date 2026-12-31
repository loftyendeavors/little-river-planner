/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What to look for on the day's walk, which beds to cover before a flight, and which insects to leave alone until later (#1307). Rules only: no screen, nothing saved.
 *
 * A look is one sign, on one part of the plant, in the beds that can have it. It is due where nobody has looked for it in a week, or in as many days
 * as its own `every` says, and sooner in a house whose nights suited its disease (`shows`). A day asks for four signs at most, those of such nights first and
 * then those of an insect on its flight; what is left over comes the next day.
 *
 *   plantings(eng)                                  what stands where, and from which day to which
 *   asked({ today, stands, book, nights, … })       today's signs: { look, places, left, found, clean, nights }, and how many more are due
 *   next({ … })                                     the first day after today that asks for one: { day, look, places }
 *   covers({ today, stands, book, lines, beds, order })  the beds to cover before the first flight of a maggot, a row an insect
 *   alone({ today, stands, eng, lines, near, covered })  the next flight of each insect that has beds, and no sign to look for yet
 *
 * A day's signs are worked out from what was written down before that day, so that a sign stays in its place, answered, until the day is over.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine, Log = node ? require('./pestlog.js') : root.LRFPestLog, Heat = node ? require('./insectheat.js') : root.LRFInsectHeat;
  if (!E || !Log || !Heat) throw Error('pestlooks needs js/engine.js, js/pestlog.js and js/insectheat.js loaded first.');

  const WEEK = 7;          // days between two looks for one sign
  const SETTLED = 7;       // days a crop stands before a sign on it can show
  const SOON = 3;          // days between two looks for a sign whose nights go on suiting it: gray mold shows on three days, so a look in three misses none, and nobody is sent every day
  const MOST = 4;          // signs a day
  const PLACES = 3;        // gardens to a sign: one press says of all of them that nothing was there, so they are few enough to have been walked
  const ROWS = 3;          // insects to leave alone that are named at once
  const FAR = 200;         // days ahead the next look is searched for
  const NOTICE = 7;        // days before the first flies a cover is asked for: a week holds one dry, still day to lay it, and a date that near is a day or two off

  const named = words => c => words.test(c.name || ''), any = (...tests) => c => tests.some(t => t(c));
  const TOMATO = named(/\btomato(es)?\b/i), PEPPER = named(/\b(peppers?|shishitos?|habaneros?|poblanos?)\b|\bjalape/i), CUCUMBER = named(/\bcucumbers?\b/i), BASIL = named(/\bbasil\b/i);
  const CUCURBIT = any(CUCUMBER, named(/\b(squash|zucchini|pumpkins?|melons?|gourds?)\b/i)), TENDER = any(TOMATO, PEPPER, CUCUMBER, BASIL, named(/\b(eggplants?|lettuces?)\b/i));
  const event = (insect, id) => Heat.INSECTS.find(x => x.id === insect).events.find(e => e.id === id);

  /* The signs, in the order they are asked for. code: what a find of it is saved as, one of the farm walk's own or, for a field insect, its name.
   * title: the part of the plant. pic: its illustration, or '' where there is no true one: words alone are better than a beetle of the wrong colors. windows: where it is looked for (house, tower or field) and, for a sign with a season, from and to which day of
   * the year; the seasons are southern New England's, by docs/data/pests-and-diseases/threats.csv. after: days a crop has stood.
   * flights: the insect's flights by js/insectheat.js, wait: days from the flight to its sign, runs: days it is looked for. The published sums
   * give the day of the flight and none gives the day its damage shows: three weeks from a maggot flight's peak is a choice.
   * risk: the house's disease by js/diseaserisk.js whose High nights bring the sign forward, shows: from and to how many days after such a night. Gray mold's
   * 3 to 5 days are that file's. Leaf mold's High is an average of two weeks and no night of its own, so only its first night in a week counts (first), and
   * from the second morning, because its last day is read whole only in the course of the first; from then on a weekly look is enough for a round of 10 to 12 days. */
  const HOUSE = [{ in: ['house'] }], EVERYWHERE = ['house', 'tower', 'field'];
  const LOOKS = [
    { id: 'seedcorn-maggot', code: 'Seedcorn maggot', title: 'Gaps in the row', pic: 's-maggot', say: 'Dig up a seed that did not come up. White maggots inside it, or a chewed sprout.', told: 'Its flight peaked about',
      insect: 'seedcorn-maggot', flights: ['peak-1', 'peak-2'], wait: 0, runs: 21 },
    { id: 'cabbage-maggot', code: 'Cabbage maggot', title: 'Wilted plants', pic: 'b-maggot', say: 'Pull one that wilts on a sunny day. White maggots and brown tunnels in the root. Look for eggs like small rice where the stem meets the soil.', told: 'Its flight peaked about',
      insect: 'cabbage-maggot', flights: ['peak-1', 'peak-2', 'peak-3', 'peak-4'], wait: 0, runs: 21 },
    { id: 'onion-maggot', code: 'Onion maggot', title: 'Single wilted onions', pic: 'o-maggot', say: 'Pull it. A soft brown base with white maggots.', told: 'Its flight peaked about',
      insect: 'onion-maggot', flights: ['peak-1', 'peak-2', 'peak-3'], wait: 0, runs: 21 },
    // the flies are about for five to seven weeks
    { id: 'allium-leafminer', code: 'Allium leafminer', title: 'Onion leaf tips', pic: 'o-leafminer', say: 'Rows of white dots near the tips of the tallest leaves. It is not known to be on Cape Cod yet.', told: 'The flies were due about',
      insect: 'allium-leafminer', flights: ['flight-1'], wait: 0, runs: 42 },
    // UMass has peppers sprayed usually through August; the eggs hatch in the first days of it
    { id: 'corn-borer', code: 'European corn borer', title: 'By the pepper’s cap', pic: 'p-borer', say: 'Brown sawdust at the edge of the cap. The hole goes in under it.', told: 'The eggs were due to hatch about',
      insect: 'corn-borer', flights: ['hatch-2'], on: PEPPER, wait: 0, runs: 28 },
    // twice a week while the adults come in (UMass)
    { id: 'cucumber-beetle', code: 'Cucumber beetle', title: 'Flowers and young leaves', pic: '', say: 'Beetles a quarter inch long: black head, yellow collar, and three black stripes down a yellow back. A runner that wilts by day has the wilt they carry.', on: CUCURBIT, every: 3, after: 0,
      windows: [{ in: ['field'], from: '05-20', to: '06-30' }, { in: ['field'], from: '08-01', to: '09-15' }] },
    { id: 'thrips', code: 'thrips', title: 'Tap the flowers', pic: 'p-thrips', say: 'Tap a flower over white paper. Thrips are thin, and yellow or brown.', on: any(TOMATO, PEPPER, CUCUMBER), after: 14, windows: HOUSE },
    { id: 'leaf-mold', code: 'leafMold', title: 'Lowest leaves', pic: 't-mold', say: 'Turn a low leaf over. Yellow on top, olive velvet underneath.', on: TOMATO, windows: HOUSE, risk: 'tomato-leaf-mold', first: true, shows: [2, 8] },
    { id: 'aphids', code: 'aphids', title: 'Under new leaves', pic: 'p-aphids', say: 'Soft clusters, with white cast skins.', on: TENDER, windows: [{ in: ['house', 'tower'] }, { in: ['field'], from: '06-01', to: '10-15' }] },
    { id: 'tomato-powdery', code: 'powderyMildew', title: 'Tops of low leaves', pic: 't-pm', say: 'White powder on top that rubs off.', on: TOMATO, windows: HOUSE },
    { id: 'gray-mold', code: 'grayMold', title: 'Cut stems', pic: 't-graystem', say: 'A tan canker with gray fuzz, at a pruning or a picking cut.', on: TOMATO, after: 21, windows: HOUSE, risk: 'tomato-gray-mold', shows: [3, 5] },
    { id: 'tomato-spots', code: 'bacterial', title: 'Leaves with small spots', pic: 't-bact', say: 'Small greasy spots. A green fruit nearby tells speck from spot.', on: TOMATO, windows: [{ in: EVERYWHERE }] },
    { id: 'cucumber-downy', code: 'downyMildew', title: 'Cucumber leaves, early', pic: 'c-dm', say: 'Yellow, boxed in by the veins. Gray-purple fuzz underneath, early in the day.', on: CUCUMBER, windows: [{ in: EVERYWHERE, from: '07-15', to: '10-31' }] },
    { id: 'cucumber-powdery', code: 'powderyMildew', title: 'Older cucumber leaves', pic: 'c-pm', say: 'White powder on both sides that rubs off. Boxed in by veins would be downy.', on: CUCUMBER, windows: [{ in: EVERYWHERE, from: '07-01', to: '10-31' }] },
    { id: 'basil-downy', code: 'downyMildew', title: 'Under basil leaves', pic: 'n-downy', say: 'Yellow between the veins on top, gray dust underneath.', on: BASIL, windows: [{ in: EVERYWHERE, from: '07-15', to: '10-31' }] },
    { id: 'pepper-spots', code: 'bactSpot', title: 'Pepper leaves', pic: '', say: 'Small greasy spots. Spotted leaves yellow and fall.', on: PEPPER, windows: [{ in: EVERYWHERE }] },
    { id: 'septoria', code: 'septoria', title: 'Oldest leaves', pic: 't-sept', say: 'Gray centers with black dots. Lowest leaves first.', on: TOMATO, windows: [{ in: EVERYWHERE, from: '07-15', to: '10-01' }] }
  ].map(x => ({ every: WEEK, after: SETTLED, ...x, events: (x.flights || []).map(id => ({ id, on: x.on || event(x.insect, id).on })) }));
  /* An insect with no published sum has a usual day in words of its own. */
  const USUAL = [{ id: 'cucumber-beetle', name: 'Cucumber beetle', on: CUCURBIT, day: '05-20', says: 'Usually from late May' }];
  /* What the next flight of an insect is called, and the crops it is named with where it is not called after them. */
  const CALLED = { 'seedcorn-maggot': [['peas', /\bpeas?\b/i], ['beans', /\bbeans?\b/i], ['corn', /\bcorn\b/i]], 'corn-borer': [['peppers', { test: name => PEPPER({ name }) }], ['beans', /\bbeans?\b/i], ['potatoes', /\bpotato/i], ['corn', /\bcorn\b/i]] };
  /** The picture of what was saved under a code the farm walk has none for. */
  const PICS = Object.fromEntries(LOOKS.filter(x => x.insect).map(x => [x.code, x.pic]));

  const plus = Log.plus;

  /** A day, or the last one there is for a stand that stays planted. */
  const dayOf = date => (date instanceof Date && Number.isFinite(+date) ? E.d2s(date) : '9999-12-31');
  /** Every planting that stands in a bed or a tower of the farm: { p, crop, gardenId, bedId, from, to, out, env, soil }. soil: in a bed, and not in crates. Trays on a rack are left out. */
  function plantings(eng) {
    const out = [];
    for (const p of eng.plan.plantings) {
      const r = eng.calc(p), bed = eng.bedOf(p.bedId);
      if (!r || !bed || bed.active === false || r.rack || eng.neverInGround(p, r)) continue;
      const env = eng.envOf(bed);
      out.push({ p, crop: r.c, gardenId: bed.gardenId, bedId: bed.id, from: E.d2s(eng.occupancyFrom(p, r)), to: dayOf(eng.standsThrough(p, r)), out: r.out ? E.d2s(r.out) : '', soil: eng.isSoilBed(bed),
        env: r.tw || env === 'tower' ? 'tower' : ['heated', 'tunnel'].includes(env) ? 'house' : 'field' });
    }
    return out;
  }
  /** Where a planting stands on a day: crates are in a house until they are moved out. */
  const envOn = (x, day) => (x.out && x.out > day ? 'house' : x.env);

  /** The flight a sign is looked for after on a day, or null: { event, line }. */
  function flightOf(look, day, lines) {
    for (const e of look.events) {
      const line = (lines || []).find(l => l.insect.id === look.insect && l.event.id === e.id);
      if (line?.likely && day >= plus(line.likely, look.wait) && day <= plus(line.likely, look.wait + look.runs)) return { event: e, line };
    }
    return null;
  }
  /** Whether a sign can be there on a planting that day. An insect with a flight must first get into a house, so it is looked for outside. */
  function fits(look, x, day, flight, near) {
    if (x.from > plus(day, -look.after) || x.to < day) return false;
    const env = envOn(x, day), date = day.slice(5);
    if (look.insect) return !!flight && env === 'field' && flight.event.on(x.crop);
    return look.on(x.crop) && look.windows.some(w => w.in.includes(env) && (!w.from || (near && date >= w.from && date <= w.to)));
  }

  /**
   * What was written down, for one sign: nothing there stands only for the beds it names, a find for all the beds of its garden that can have the
   * sign. A find in none of them is of another crop: downy mildew on the cucumbers says nothing of the basil.
   */
  const finds = (row, look, gardenId, all) => row.code === look.code && all.some(id => Log.covers(row, gardenId, id));
  const answers = (row, look, gardenId, bedId, all) => row.kind === 'look' && (row.none ? (!row.code || row.code === look.code) && Log.covers(row, gardenId, bedId) : finds(row, look, gardenId, all));

  /** The nights in a garden that can have brought a sign by a day, the worst first. */
  function nightsFor(look, gardenId, day, nights) {
    const all = look.risk ? (nights || []).filter(n => n.risk === look.risk && n.gardenId === gardenId) : [];
    return all.filter(n => day >= plus(n.night, look.shows[0]) && day <= plus(n.night, look.shows[1]) && !(look.first && all.some(o => o.night < n.night && o.night >= plus(n.night, -WEEK)))).sort((a, b) => b.value - a.value);
  }

  /**
   * The gardens a sign is due in on a day, those brought forward by a night first and then houses first: { map: Map(gardenId -> [bedId]), with every bed that
   * can have it, brought: Map(gardenId -> night) }. A garden is gone over as one: it has been looked at once half of those beds have, so that a bed planted
   * later joins the next round and never makes a round of its own. A night is answered only by a look from the day its sign can show.
   * rows: what was written down up to then; again: the finds still to be looked at again, which have a day of their own.
   */
  function due(look, day, { stands, lines, near, beds, order, nights }, rows, again) {
    const flight = flightOf(look, day, lines), at = new Map(), brought = new Map();
    if (look.insect && !flight) return { map: at, brought };
    for (const x of stands) if (fits(look, x, day, flight, near)) at.set(x.gardenId, (at.get(x.gardenId) || new Set()).add(x.bedId));
    const out = [];
    for (const [gardenId, ids] of at) {
      const bedIds = beds(gardenId).filter(id => ids.has(id)), lookedSince = from => {
        const recent = rows.filter(row => row.day <= day && row.day >= from);
        return bedIds.filter(id => recent.some(row => answers(row, look, gardenId, id, bedIds))).length * 2 >= bedIds.length;
      };
      if (again.some(row => finds(row, look, gardenId, bedIds))) continue;
      const night = lookedSince(plus(day, 1 - SOON)) ? null : nightsFor(look, gardenId, day, nights).find(n => !lookedSince(plus(n.night, look.shows[0])));
      if (night) brought.set(gardenId, night);
      if (night || !lookedSince(plus(day, 1 - look.every))) out.push([gardenId, bedIds]);
    }
    return { map: new Map(out.sort(([a], [b]) => brought.has(b) - brought.has(a) || order(a) - order(b))), brought };
  }
  /** Every sign that is due on a day, those brought forward by a night first. */
  function dueOn(day, ctx, rows, again) {
    const all = LOOKS.map(look => ({ look, ...due(look, day, ctx, rows, again) })).filter(x => x.map.size);
    return [...all.filter(x => x.brought.size), ...all.filter(x => !x.brought.size)];
  }
  const placesOf = (map, beds) => [...map].map(([gardenId, ids]) => ({ gardenId, bedIds: ids.length === beds(gardenId).length ? [] : ids, all: ids }));
  /** The book as it stood when the day began: a look written down on the day itself answers a sign, and never takes it away. */
  function before(book, day) {
    const pests = (book || {}).pests || {};
    return { ...book, pests: { ...pests, log: Object.fromEntries(Object.entries(pests.log || {}).filter(([, row]) => row && row.day < day)) } };
  }

  /**
   * Today's signs.
   * @param {{ today: string, stands: object[], book: object, walked?: object[], lines?: object[], nights?: object[], near: boolean, beds: (gardenId: string) => string[], order: (gardenId: string) => number }} ctx
   *   walked: the finds of the farm walk as entries of the record; lines: LRFInsectHeat.due(); near: the seasons above are this farm's;
   *   nights: the houses' nights at High, { gardenId, risk, night, value }, night: the day it began, value: the hours it is judged by;
   *   beds: a garden's beds, none for one that is left out; order: where a garden stands among the others, a number
   * @returns {{ list: { look, places, left, found, clean, line, nights }[], more: number }}  nights: those that brought it forward; left: the places nobody has answered today; found and clean:
   *   today's entries that did; more: how many are left for the next days
   */
  function asked(ctx) {
    const { today, book, walked = [], beds } = ctx, then = before(book, today), rows = [...Log.entries(then), ...walked.filter(x => x.day < today)], again = Log.looksAgain(then, beds);
    const now = [...Log.entries(book), ...walked].filter(x => x.day === today && x.kind === 'look');
    const all = dueOn(today, ctx, rows, again);
    const wait = all.slice(MOST).concat(all.slice(0, MOST).filter(x => x.map.size > PLACES)).length;
    const list = all.slice(0, MOST).map(({ look, map, brought }) => {
      const places = placesOf([...map].slice(0, PLACES), beds), open = p => p.all.filter(id => !now.some(row => answers(row, look, p.gardenId, id, p.all)));
      const left = placesOf(new Map(places.map(p => [p.gardenId, open(p)]).filter(([, ids]) => ids.length)), beds);
      const mine = now.filter(row => places.some(p => p.all.some(id => answers(row, look, p.gardenId, id, p.all))));
      return { look, places, left, found: mine.filter(row => !row.none), clean: mine.filter(row => row.none), line: flightOf(look, today, ctx.lines)?.line || null, nights: places.map(p => brought.get(p.gardenId)).filter(Boolean) };
    });
    // the signs on the houses' crops stand first and those of a flight after them, as the walk goes
    return { list: [...list.filter(x => !x.look.insect), ...list.filter(x => x.look.insect)], more: wait };
  }

  /** The next day that asks for a sign, looking on from today with all that is written down, or null. */
  function next(ctx) {
    const { today, book, walked = [], beds } = ctx, rows = [...Log.entries(book), ...walked], again = Log.looksAgain(book, beds);
    for (let n = 1; n <= FAR; n++) {
      const day = plus(today, n), [first] = dueOn(day, ctx, rows, again);
      if (first) return { day, look: first.look, places: placesOf([...first.map].slice(0, PLACES), beds) };
    }
    return null;
  }

  /**
   * The beds to cover before a maggot's first flight, one row an insect, the soonest first. A cover is asked for from a week before the first flies,
   * for what is sown later from the day it is in the ground, and until the day before the flight peaks: by then eggs are laid, and the plants are looked at instead.
   *
   * Only a crop sown or set out in a bed outside this year is asked about: a cover is for young plants (UMass), and crates hold potting mix or come out of the house grown.
   * A stand that was there before the plan began has January 1 as its first day (js/engine.js occupancyFrom). A bed where the insect's family stood last year, as garlic does over the winter, is left out, because the flies that wintered in it come up under the cover (UMass, Minnesota).
   * Later flights are not asked about: no source read advises a cover for them.
   * @returns {{ insect, line, code, crops: string[], places, plantingId, unsure: boolean }[]}  crops: their names, the one in most beds first;
   *   unsure: the plan does not say what grew last year in one of these beds, so the grower has to
   */
  function covers({ today, stands, book, lines, beds, order }) {
    const year = today.slice(0, 4), start = `${year}-01-01`, lastYear = `${+year - 1}-01-01`, laid = Log.entries(book).filter(row => row.kind === 'cover'), out = [];
    for (const line of lines || []) {
      const { insect, first, likely } = line;
      if (!first || today < plus(first, -NOTICE) || today >= likely) continue;
      const last = bedId => stands.filter(y => y.bedId === bedId && y.from <= start && y.to >= lastYear);
      const at = stands.filter(x => x.env === 'field' && x.soil && insect.on(x.crop) && x.from <= today && x.to >= today && x.to >= first && beds(x.gardenId).includes(x.bedId)
        && !last(x.bedId).some(y => insect.on(y.crop)) && !laid.some(row => row.day >= x.from && Log.covers(row, x.gardenId, x.bedId)));
      if (!at.length) continue;
      const gardens = new Map(), crops = new Map();
      for (const x of at) {
        gardens.set(x.gardenId, (gardens.get(x.gardenId) || new Set()).add(x.bedId));
        crops.set(x.crop.name, [...(crops.get(x.crop.name) || []), x]);
      }
      const ranked = [...crops].sort((a, b) => b[1].length - a[1].length);
      out.push({ insect, line, code: LOOKS.find(look => look.insect === insect.id).code, crops: ranked.map(([name]) => name), plantingId: ranked[0][1][0].p.id, unsure: at.some(x => !last(x.bedId).length),
        places: placesOf(new Map([...gardens].sort(([a], [b]) => order(a) - order(b)).map(([id, ids]) => [id, beds(id).filter(b => ids.has(b))])), beds) });
    }
    return out.sort((a, b) => (a.line.first < b.line.first ? -1 : 1));
  }

  /** The insects to leave alone: the next flight of each that has beds outside to come to, the soonest first. none of those whose beds are being looked at or covered now. */
  function alone({ today, stands, eng, lines, near, beds, covered = [] }) {
    const out = [], seen = new Set(covered), year = today.slice(0, 4), shown = id => beds(eng.bedOf(id)?.gardenId).includes(id);
    const looked = look => !!flightOf(look, today, lines) && stands.some(x => beds(x.gardenId).includes(x.bedId) && fits({ ...look, after: 0 }, x, today, flightOf(look, today, lines), near));
    for (const look of LOOKS) if (look.insect && looked(look)) seen.add(look.insect);
    for (const line of lines || []) {
      if (!line.likely || line.likely <= today || seen.has(line.insect.id)) continue;
      const at = Heat.bedsAt(eng, line).filter(x => !x.covered && shown(x.bedId));
      if (!at.length) continue;
      seen.add(line.insect.id);
      const called = (CALLED[line.insect.id] || []).filter(([, words]) => at.some(x => words.test(x.crop))), one = at.find(x => called[0]?.[1].test(x.crop)) || at[0];
      out.push({ id: line.insect.id, name: line.insect.name, crops: called.map(([many]) => many), day: line.likely, event: line.event.id.split('-')[0], plantingId: one.plantingId });
    }
    if (near) for (const x of USUAL) {
      const day = `${year}-${x.day}`, at = stands.find(s => day > today && envOn(s, day) === 'field' && x.on(s.crop) && s.from <= `${year}-06-30` && s.to >= day && beds(s.gardenId).includes(s.bedId));
      if (at) out.push({ id: x.id, name: x.name, crops: [], day, says: x.says, plantingId: at.p.id });
    }
    return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)).slice(0, ROWS);
  }

  const api = { LOOKS, PICS, MOST, plantings, asked, next, covers, alone };
  if (node) module.exports = api;
  else root.LRFPestLooks = api;
})(typeof window !== 'undefined' ? window : globalThis);
