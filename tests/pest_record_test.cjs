'use strict';
// What was looked at, sprayed and released (#1551), without a browser: the writers, and what they answer at once (js/pestlog.js): until
// when nobody goes in, from which day a bed is picked, the next release and its order day. Held to the plan's shape (plan_shape.cjs)
// and its notes (js/planshape.js), and joined from two phones that were both offline (js/merge.js).
// usage: node pest_record_test.cjs <app-dir> <plan.json: a backup's>
process.env.TZ = 'America/New_York';   // the farm's clock: a spray's hours are counted on it
const path = require('path'), fs = require('fs');
const [APP, PLAN] = process.argv.slice(2);
const results = [], failed = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String((e && e.stack) || e).split('\n').slice(0, 4).join(' | '); process.exit(1); });
process.on('exit', () => {
  if (!finished) {
    results.push(`FAIL (the test stopped before its end) ${stopped}`);
    failed.push('(the test stopped before its end)');
  }
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
});
function check(name, run) {
  let ok = false, detail;
  try { [ok, detail] = [].concat(run()); } catch (e) { detail = String(e && e.stack).split('\n').slice(0, 3).join(' | '); }
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 900)}`);
  if (!ok) failed.push(name);
}
const refused = run => { try { run(); return false; } catch (e) { return /^(Enter|Choose)/.test(e.message); } };
const same = (a, b) => { try { require('assert').deepStrictEqual(a, b); return true; } catch { return false; } };
global.window = global;
const req = f => require(path.join(path.resolve(APP), 'js', f));
const Lib = req('library.js'), IO = req('planio.js');
global.LRFLibrary = global.LRFLibrary || Lib;
const P = req('pestlog.js'), Shape = req('planshape.js'), M = req('merge.js');
const SH = require('./plan_shape.cjs');

const farm = IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core;
const bedsOf = id => farm.beds.filter(b => b.gardenId === id).map(b => b.id);
const A1 = 'g-house-a', B1 = 'g-house-b', [bed1, bed2] = bedsOf(A1), FIELD = farm.beds.find(b => b.gardenId !== A1 && b.gardenId !== B1), other = farm.beds.find(b => b.gardenId === FIELD.gardenId && b.id !== FIELD.id);
/** An hour of June 28, 2027 on the farm's clock, as the device gives it. */
const on = (day, time) => new Date(`${day}T${time}:00-04:00`).getTime();
const TODAY = '2027-06-28', at = (h, m = 0) => new Date(on(TODAY, `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)).toISOString();
const OSO = { id: 's1', kind: 'spray', day: TODAY, places: [{ gardenId: A1, bedIds: [] }], product: 'oso', name: 'OSO', start: '08:55', end: '09:25', why: 'leafMold', mixed: { n: 4, unit: 'gal' }, used: { n: 1, unit: 'oz' }, rei: 4, phi: 0, by: 'You', how: 'backpack sprayer', at: at(9, 26) };
const RADIANT = { id: 's2', kind: 'spray', day: '2027-06-27', places: [{ gardenId: FIELD.gardenId, bedIds: [FIELD.id] }], product: 'radiant', name: 'Radiant', start: '18:00', end: '18:20', why: 'thrips', rei: 4, phi: 1, at: at(7) };
const SWIRSKII = { id: 'r1', kind: 'release', day: '2027-05-31', places: [{ gardenId: B1, bedIds: [] }], product: 'swirskii', name: 'Swirskii', form: 'sachets', count: 100, came: 'alive', weeks: 4, lead: 7, at: at(6) };
const APHIDS = { id: 'l1', kind: 'look', day: '2027-06-21', places: [{ gardenId: A1, bedIds: [bed2] }], code: 'aphids', level: 'few', end: 'north', photos: ['ph1'], again: '2027-06-28', at: at(5) };
const book = (...rows) => rows.reduce((b, row) => P.save(b, row), { zones: {} });
const ALL = P.product(book(OSO, RADIANT, SWIRSKII, APHIDS), { id: 'radiant', kind: 'spray', name: 'Radiant', epa: '62719-545', rei: 4, phi: 1, at: at(7) });

// ── what a spray answers ──
check('House A sprayed until 9:25 with a 4 hour label: nobody in until 1:25 pm, and then it is open', () => {
  const b = book(OSO), out = P.keepOut(b, on(TODAY, '09:40'));
  return [out.length === 1 && out[0].until === on(TODAY, '13:25') && P.keepOut(b, on(TODAY, '13:24')).length === 1 && !P.keepOut(b, on(TODAY, '13:25')).length, out];
});
check('no wait on the label: the bed is not picked while nobody may go in, and has no wait after', () => {
  const b = book(OSO), now = P.picking(b, A1, bed1, on(TODAY, '09:40'));
  return [now.from === null && now.until === on(TODAY, '13:25') && !now.unknown && P.picking(b, A1, bed1, on(TODAY, '14:00')) === null, now];
});
check('one day on the label, sprayed Sunday evening: not picked Monday, picked Tuesday', () => {
  const b = book(RADIANT), now = P.picking(b, FIELD.gardenId, FIELD.id, on(TODAY, '09:40'));
  return [now.from === '2027-06-29' && now.until === null && P.picking(b, FIELD.gardenId, FIELD.id, on(TODAY, '23:59'))?.from === '2027-06-29' && P.picking(b, FIELD.gardenId, FIELD.id, on('2027-06-29', '06:00')) === null, now];
});
check('the bed beside a sprayed one, and another garden, are not held', () => [P.picking(book(RADIANT), FIELD.gardenId, other.id, on(TODAY, '09:40')) === null && P.picking(book(RADIANT), A1, bed1, on(TODAY, '09:40')) === null]);
check('of two sprays on a bed the later day and the later hour hold', () => {
  const b = book({ ...RADIANT, phi: 7 }, { ...RADIANT, id: 's3', day: TODAY, start: '08:00', end: '08:30', rei: 12, phi: 1 }), now = P.picking(b, FIELD.gardenId, FIELD.id, on(TODAY, '09:40'));
  const turned = P.picking(book({ ...RADIANT, rei: 24 }, { ...RADIANT, id: 's3', day: TODAY, start: '08:00', end: '08:30', rei: 4, phi: 7 }), FIELD.gardenId, FIELD.id, on(TODAY, '09:40'));
  return [now.from === '2027-07-05' && now.until === on(TODAY, '20:30') && now.rows.length === 2 && turned.from === '2027-07-06' && turned.until === on(TODAY, '18:20'), [now, turned]];
});
check('a figure never entered is said and never guessed: it holds until it is entered', () => {
  const b = book({ ...OSO, rei: '', phi: null }), late = on('2027-07-20', '12:00'), row = b.pests.log.s1;
  const mended = P.save(b, { ...OSO, at: at(12) });
  return [row.rei === null && row.phi === null && P.keepOut(b, late)[0].until === null && P.picking(b, A1, bed1, late).unknown && !P.keepOut(mended, late).length && P.picking(mended, A1, bed1, late) === null, row];
});
check('one figure of the two missing: the one that is known still holds', () => {
  const now = P.picking(book({ ...RADIANT, rei: null }), FIELD.gardenId, FIELD.id, on(TODAY, '09:40'));
  const days = P.picking(book({ ...OSO, phi: null }), A1, bed1, on(TODAY, '14:00'));
  return [now.from === '2027-06-29' && now.unknown && days.unknown && days.until === null, [now, days]];
});
check('a spray past midnight ends the next day, and its days count from there', () => {
  const b = book({ ...RADIANT, day: '2027-06-27', start: '23:30', end: '00:30' });
  return [P.keepOut(b, on(TODAY, '04:00'))[0]?.until === on(TODAY, '04:30') && P.picking(b, FIELD.gardenId, FIELD.id, on(TODAY, '09:40')).from === '2027-06-30'];
});
check('hours to stay out are real hours across the clock change in spring', () => {
  const b = book({ ...OSO, day: '2027-03-13', start: '09:00', end: '10:00', rei: 48 });
  return [P.keepOut(b, Date.parse('2027-03-15T13:59:00Z'))[0]?.until === Date.parse('2027-03-15T15:00:00Z')];
});
check('a label corrected later leaves an old spray as it was saved', () => {
  const b = P.product(ALL, { id: 'radiant', kind: 'spray', name: 'Radiant', rei: 12, phi: 3, at: at(12) });
  return [b.pests.log.s2.phi === 1 && b.pests.log.s2.rei === 4 && P.products(b)[0].phi === 3];
});

// ── what a release answers ──
check('sachets hung May 31 for 4 weeks: the next on June 28, ordered by June 21; hung again, July 26 by July 19', () => {
  const [due] = P.nextReleases(book(SWIRSKII)), again = P.nextReleases(book(SWIRSKII, { ...SWIRSKII, id: 'r2', day: TODAY }));
  return [due.due === TODAY && due.orderBy === '2027-06-21' && again.length === 1 && again[0].due === '2027-07-26' && again[0].orderBy === '2027-07-19' && again[0].id === 'r2', [due, again]];
});
check('hung again on one bed only: the rest of the beds still wait for theirs', () => {
  const [b1, b2] = bedsOf(B1), next = P.nextReleases(book({ ...SWIRSKII, places: [{ gardenId: B1, bedIds: [b1, b2] }] }, { ...SWIRSKII, id: 'r2', day: TODAY, places: [{ gardenId: B1, bedIds: [b1] }] }));
  return [next.length === 2 && same(next[0].bedIds, [b2]) && next[0].due === TODAY && same(next[1].bedIds, [b1]) && next[1].due === '2027-07-26', next];
});
check('loose ones let go on an outbreak do not refill the sachets, and have their own next day', () => {
  const LOOSE = { ...SWIRSKII, id: 'r2', day: '2027-06-10', form: 'loose', weeks: '', why: 'thrips' }, once = P.nextReleases(book(SWIRSKII, LOOSE)), both = P.nextReleases(book(SWIRSKII, { ...LOOSE, weeks: 2 }));
  return [once.length === 1 && once[0].id === 'r1' && once[0].due === TODAY && once[0].orderBy === '2027-06-21' && same(both.map(x => [x.form, x.due]), [['loose', '2027-06-24'], ['sachets', TODAY]]), [once, both]];
});
check('a house hung whole, then bed by bed: each bed hung again is answered, and the house with its last', () => {
  const [first, ...rest] = bedsOf(B1), again = (id, bedIds, day) => ({ ...SWIRSKII, id, day, places: [{ gardenId: B1, bedIds }] });
  const one = P.nextReleases(book(SWIRSKII, again('r2', [first], TODAY)), null, bedsOf), all = P.nextReleases(book(SWIRSKII, again('r2', [first], TODAY), again('r3', rest, '2027-06-29')), null, bedsOf);
  const whole = P.nextReleases(book(SWIRSKII), null, bedsOf), over = P.nextReleases(book(again('r0', [first], '2027-05-30'), SWIRSKII), null, bedsOf);
  return [rest.length > 0 && one.length === 2 && one[0].due === TODAY && same(one[0].bedIds, rest) && same(one[1].bedIds, [first]) && same(all.map(x => x.due), ['2027-07-26', '2027-07-27'])
    && whole.length === 1 && !whole[0].bedIds.length && over.length === 1 && over[0].id === 'r1', [one, all, whole, over]];
});
check('a release with no next one, and a place where nothing grows by then, ask for nothing', () => [
  !P.nextReleases(book({ ...SWIRSKII, weeks: '' })).length && !P.nextReleases(book(SWIRSKII), () => false).length && P.nextReleases(book(SWIRSKII), (g, beds, day) => g === B1 && !beds.length && day === TODAY).length === 1]);
check('ordered is kept on the release and can be taken back', () => {
  const b = P.order(book(SWIRSKII), 'r1', '2027-06-20', at(8)), back = P.order(b, 'r1', null, at(8));
  return [P.nextReleases(b)[0].ordered === '2027-06-20' && P.nextReleases(back)[0].ordered === null && refused(() => P.order(book(OSO), 's1', TODAY, at(8)))];
});

// ── looks ──
check('a look that found nothing is kept, and answers the find that asked to be looked at again', () => {
  const none = { id: 'l2', kind: 'look', day: TODAY, places: [{ gardenId: A1, bedIds: [] }], none: true, at: at(10) }, b = book(APHIDS, none);
  return [P.entries(b).length === 2 && P.entries(b)[0].none === true && P.looksAgain(book(APHIDS)).length === 1 && !P.looksAgain(b).length];
});
check('a look at another bed, or at something else, does not answer it', () => [
  P.looksAgain(book(APHIDS, { ...APHIDS, id: 'l2', day: TODAY, places: [{ gardenId: A1, bedIds: [bed1] }], again: '' })).length === 1 && P.looksAgain(book(APHIDS, { ...APHIDS, id: 'l2', day: TODAY, code: 'thrips', again: '' })).length === 1
  && !P.looksAgain(book(APHIDS, { ...APHIDS, id: 'l2', day: TODAY, again: '' })).length]);
check('a find in the whole house is answered by looks that took a bed each, and not before the last of them', () => {
  const [first, ...rest] = bedsOf(A1), FIND = { ...APHIDS, places: [{ gardenId: A1, bedIds: [] }] }, look = (id, bedIds, day) => ({ id, kind: 'look', day, places: [{ gardenId: A1, bedIds }], none: true, at: at(10) });
  const some = book(FIND, look('l2', [first], TODAY)), every = P.save(some, look('l3', rest, '2027-06-29'));
  return [rest.length > 0 && P.looksAgain(some, bedsOf).length === 1 && !P.looksAgain(every, bedsOf).length && P.looksAgain(every).length === 1];
});
check('a look for one problem that found none of it answers a find of that problem, and of no other', () => {
  const none = code => ({ id: 'l2', kind: 'look', day: TODAY, places: [{ gardenId: A1, bedIds: [] }], none: true, code, at: at(10) }), b = book(APHIDS, none('aphids'));
  return [b.pests.log.l2.code === 'aphids' && !P.looksAgain(b).length && P.looksAgain(book(APHIDS, none('thrips'))).length === 1 && !('code' in book(none('')).pests.log.l2), b.pests.log.l2];
});
check('the photos of a look are named, so a plan opened over this one keeps them', () => [same([...P.photoIds(ALL)], ['ph1']) && same([...P.photoIds(P.remove(ALL, 'l1', TODAY, at(11)))], ['ph1'])]);

// ── the list, and what is refused ──
check('the list is the newest day first, and an entry taken out is gone from all of it', () => {
  const b = P.remove(ALL, 's1', TODAY, at(11));
  return [same(P.entries(ALL).map(x => x.id), ['s1', 's2', 'l1', 'r1']) && same(P.entries(b).map(x => x.id), ['s2', 'l1', 'r1']) && !P.keepOut(b, on(TODAY, '09:40')).length];
});
check('what cannot be a record is refused', () => [[{ ...OSO, places: [] }, { ...OSO, day: '2027-02-30' }, { ...OSO, day: '2027-13-01' }, { ...OSO, end: '9:25' }, { ...OSO, rei: -1 }, { ...OSO, phi: 1.5 }, { ...OSO, rei: 'four' }, { ...OSO, kind: 'note' }, { ...OSO, id: '' },
  { ...APHIDS, code: '' }, { ...APHIDS, again: '2027-06-21' }, { ...APHIDS, photos: ['a', 'b', 'c', 'd'] }, { ...SWIRSKII, weeks: 0 }, { ...SWIRSKII, form: '' }].every(x => refused(() => P.save({}, x)))
  && refused(() => P.save(book(OSO), { ...SWIRSKII, id: 's1' })) && refused(() => P.remove({}, 'x', TODAY, at(9)))]);
check('a garden named whole beside one of its beds is whole', () => [same(book({ ...OSO, places: [{ gardenId: A1, bedIds: [bed1] }, { gardenId: A1 }] }).pests.log.s1.places, [{ gardenId: A1, bedIds: [] }])]);

// ── in the plan ──
const withBook = b => ({ ...farm, lrfNext: { ...(farm.lrfNext || {}), waterFeed: b } });
const asFile = b => ({ ...farm, lrfNextKeep: { v: 1, keep: { waterFeed: b } } });
const notes = b => Shape.notes(withBook(b)).filter(x => x.where.includes('.pests.'));
check('every entry fits the plan’s shape, with nothing to note', () => {
  const b = P.remove(P.save(P.order(ALL, 'r1', TODAY, at(8)), { id: 'l3', kind: 'look', day: TODAY, places: [{ gardenId: A1 }], none: true, at: at(9) }), 's1', TODAY, at(12));
  const said = SH.check(withBook(b)), file = SH.check(asFile(b)), here = x => JSON.stringify(x).includes('pests');
  return [![...said.unknown, ...said.wrong, ...file.unknown, ...file.wrong].some(here) && !notes(b).length, [said, notes(b)]];
});
check('an entry that does not read is noted', () => {
  const bad = { zones: {}, pests: { log: { x: { kind: 'spray', day: 'June', places: [{ gardenId: 'gone', bedIds: ['none'] }], start: '9', end: '10:00', rei: -4, phi: 0, at: 'now' } }, products: {} } };
  const said = notes(bad).map(x => x.where.split('.').pop());
  return [['at', 'day', 'places', 'start', 'rei'].every(k => said.includes(k)) && said.filter(k => k === 'places').length === 2 && P.keepOut(bad, 0)[0].until === null, said];
});
check('a spray that does not read holds, and stops no page', () => {
  const late = on('2027-07-20', '12:00'), of = row => ({ pests: { log: { x: { ...book(OSO).pests.log.s1, ...row } } } });
  const holds = [{ day: undefined, end: '08:00' }, { day: 20270628 }, { end: undefined }, { rei: 'abc' }, { rei: -4 }, { phi: 'abc' }, { phi: -1 }, { phi: 1e300 }].map(row => [row, P.picking(of(row), A1, bed1, late)?.unknown === true]);
  const nowhere = [undefined, 'House A', []].map(places => P.keepOut(of({ places }), on(TODAY, '09:40')).length === 1);
  const rest = { pests: { log: { r: { ...book(SWIRSKII).pests.log.r1, weeks: 1e300 }, l: { ...book(APHIDS).pests.log.l1, places: null } } } };
  return [holds.every(x => x[1]) && P.keepOut(of({ day: undefined, end: '08:00' }), late)[0].until === null && nowhere.every(Boolean) && !P.nextReleases(rest).length && P.looksAgain(rest).length === 1, [holds, nowhere]];
});
const join = (start, mine, theirs, form = withBook) => {
  const r = M.merge(form(start), form(mine), form(theirs)), plan = r.ok ? r.plan : {};
  return { ok: r.ok, why: r.why, book: (form === asFile ? plan.lrfNextKeep?.keep : plan.lrfNext)?.waterFeed || {}, said: (r.report?.items || []).map(x => x.kind) };
};
const bothWays = (start, one, two, test) => {
  const runs = [withBook, asFile].flatMap(form => [join(start, one, two, form), join(start, two, one, form)]);
  return [runs.every(r => r.ok && test(r.book, r.said)), runs];
};
const BARE = { zones: {} };
check('two phones offline, one sprays and one releases, on a farm with no entry yet: both stand', () => bothWays(BARE, P.save(BARE, OSO), P.save(BARE, SWIRSKII), (b, said) => same(Object.keys(b.pests.log).sort(), ['r1', 's1']) && !said.length));
check('one spray put right on both: the later one whole, never the hours of one with the end of the other', () => {
  const start = book(OSO);
  return bothWays(start, P.save(start, { ...OSO, end: '09:40', at: at(10) }), P.save(start, { ...OSO, rei: 12, at: at(11) }), (b, said) => b.pests.log.s1.end === '09:25' && b.pests.log.s1.rei === 12 && !said.length);
});
check('a look for one problem and an entry of a kind this page does not know pass whole through two phones, and through an entry saved beside them', () => {
  const none = { id: 'l2', kind: 'look', day: TODAY, places: [{ gardenId: A1, bedIds: [bed1] }], none: true, code: 'thrips', at: at(10) };
  const later = { kind: 'later', day: TODAY, places: [{ gardenId: FIELD.gardenId, bedIds: [FIELD.id] }], cover: { on: TODAY, parts: [1, 2] }, at: at(9) };
  const start = book(APHIDS), theirs = P.save(start, none), whole = { ...theirs, pests: { ...theirs.pests, log: { ...theirs.pests.log, k1: later } } }, had = whole.pests.log;
  const kept = b => same(b.pests.log.l2, had.l2) && same(b.pests.log.k1, later);
  const met = bothWays(start, P.save(start, OSO), whole, (b, said) => kept(b) && !!b.pests.log.s1 && !said.length), over = P.save(whole, SWIRSKII);
  return [met[0] && kept(over) && kept(P.remove(over, 'r1', TODAY, at(11))) && P.entries(whole).length >= 2, met[1]];
});
check('an entry taken out on one phone does not come back from the other', () => {
  const start = book(OSO);
  return bothWays(start, P.remove(start, 's1', TODAY, at(11)), P.save(start, SWIRSKII), b => b.pests.log.s1.gone === TODAY && !!b.pests.log.r1);
});
check('a note written offline does not put back the hours the other phone put right, nor an entry it took out', () => {
  const start = book({ ...OSO, note: 'windy' }), noted = P.save(start, { ...OSO, note: 'still, dry', at: at(12) });
  const put = bothWays(start, P.save(start, { ...OSO, note: 'windy', by: 'Ana', rei: 12, at: at(11) }), noted, (b, said) => b.pests.log.s1.rei === 12 && b.pests.log.s1.note === 'still, dry' && b.pests.log.s1.by === 'Ana' && b.pests.log.s1.at === at(12) && !said.length);
  const out = bothWays(start, P.remove(start, 's1', TODAY, at(11)), noted, b => b.pests.log.s1.gone === TODAY);
  const bare = bothWays(start, P.save(start, { ...OSO, note: '', at: at(11) }), P.save(start, { ...OSO, note: 'windy', rei: 12, at: at(12) }), b => b.pests.log.s1.rei === 12 && !('note' in b.pests.log.s1));
  return [put[0] && out[0] && bare[0], [put[1], out[1], bare[1]]];
});
check('an order pressed on one phone stands beside a count put right on the other, and beside a note', () => {
  const start = book(SWIRSKII), ordered = P.order(start, 'r1', '2027-06-20', at(10));
  const count = bothWays(start, ordered, P.save(start, { ...SWIRSKII, count: 60, at: at(11) }), b => b.pests.log.r1.count === 60 && b.pests.log.r1.ordered === '2027-06-20');
  const note = bothWays(start, ordered, P.save(start, { ...SWIRSKII, note: 'late box', at: at(11) }), b => b.pests.log.r1.note === 'late box' && b.pests.log.r1.ordered === '2027-06-20');
  return [count[0] && note[0], [count[1], note[1]]];
});
check('a label put right on one phone stands when the other only renames the product or stops offering it', () => {
  const label = (rei, more) => ({ id: 'radiant', kind: 'spray', name: 'Radiant', rei, phi: 1, ...more }), start = P.product(BARE, label(4, { at: at(9) }));
  return bothWays(start, P.product(start, label(12, { at: at(11) })), P.product(start, label(4, { off: true, name: 'Radiant SC', at: at(12) })), b => same([b.pests.products.radiant.rei, b.pests.products.radiant.off, b.pests.products.radiant.name], [12, true, 'Radiant SC']));
});
check('a cover is kept with its beds and the insect it keeps out, is no fault of the plan, and keeps nobody out or from picking', () => {
  const b = book({ ...RADIANT, id: 'c1', kind: 'cover', why: 'Cabbage maggot' }), row = P.entries(b)[0], plan = { ...farm, lrfNext: { ...farm.lrfNext, waterFeed: b } };
  return [same(b.pests.log.c1, { kind: 'cover', day: RADIANT.day, places: RADIANT.places, why: 'Cabbage maggot', at: at(7) }) && row.kind === 'cover' && !Shape.check(plan).some(x => x.where.includes('pests')) && !P.keepOut(b, on(TODAY, '09:40')).length && !P.picking(b, FIELD.gardenId, FIELD.id, on(TODAY, '09:40')), [b.pests.log, Shape.check(plan).slice(0, 3)]];
});
check('a cover written down on one phone and a spray on the other both stand', () => {
  const start = book(OSO);
  return bothWays(start, P.save(start, { ...RADIANT, id: 'c1', kind: 'cover', at: at(11) }), P.save(start, SWIRSKII), (b, said) => b.pests.log.c1?.kind === 'cover' && !!b.pests.log.r1 && !said.length);
});
check('a phone whose book was emptied takes the other’s entries in', () => {
  const r = join(BARE, P.save(BARE, OSO), undefined);
  return [r.ok && !!r.book.pests?.log.s1, r];
});
check('a backup that holds only these entries says what it holds', () => [/2 pest entries/.test((IO.waterFeedSummary({ pests: { log: book(OSO, APHIDS).pests.log } }) || {}).summary)]);
finished = true;
