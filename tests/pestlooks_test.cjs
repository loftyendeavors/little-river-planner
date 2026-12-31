'use strict';
// What a day's walk is asked to look for, and which insects are left alone (LRFPestLooks, #1307), on a small farm that can be held in the head: two
// houses, a field and a row of towers, with a bed or two each. Then a whole season on the plan given, every sign answered on its day.
// usage: node pestlooks_test.cjs <app-dir> <plan.json (backup or shipped)>
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), at = n => require(path.join(path.resolve(appDir), 'js', n));
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), Heat = at('insectheat.js'), Log = at('pestlog.js'), L = at('pestlooks.js');
const failed = [], state = { finished: false };
let of = 0;
const check = (name, ok, detail) => {
  of++;
  if (!ok) failed.push(name);
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 900)));
};
process.on('exit', () => console.log(JSON.stringify({ passed: of - failed.length, of, finished: state.finished, failed })));
const plus = (day, n) => E.d2s(E.addDays(E.s2d(day), n));

// ── a small farm ──
const BEDS = { A: ['a1', 'a2', 'a3', 'a4'], B: ['b1', 'b2'], F: ['f1', 'f2', 'f3', 'f4'], T: ['t1'] }, ORDER = ['A', 'B', 'T', 'F'];
const stand = (bedId, name, from, more) => ({ p: { id: `${bedId} ${name}` }, crop: { name }, bedId, gardenId: bedId[0].toUpperCase(), from, to: '2027-10-31', out: '', soil: bedId[0] === 'f', env: { a: 'house', b: 'house', t: 'tower', f: 'field' }[bedId[0]], ...more });
const flight = (insect, event, likely) => ({ from: likely, to: likely, insect: Heat.INSECTS.find(x => x.id === insect), event: Heat.INSECTS.find(x => x.id === insect).events.find(e => e.id === event), likely });
const ctx = (today, stands, more) => ({ today, stands, book: {}, lines: [], near: true, beds: g => BEDS[g] || [], order: g => ORDER.indexOf(g), ...more });
const ids = got => got.list.map(x => x.look.id).join(), sign = (got, id) => got.list.find(x => x.look.id === id), said = x => (x ? x.places.map(p => `${p.gardenId}:${p.bedIds.join('+') || 'all'}`).join(' ') : '');
const row = (day, code, gardenId, bedIds, more) => ({ id: `${day}${code}${gardenId}${bedIds}`, kind: 'look', day, places: [{ gardenId, bedIds }], none: true, code, at: `${day}T12:00:00Z`, ...more });
const found = { none: undefined, level: 'few' }, book = (...rows) => rows.reduce((b, r) => Log.save(b, r), {});
const TOMATOES = BEDS.A.map(id => stand(id, 'Tomato', '2027-04-01'));

// ── which sign, where and when ──
const may = L.asked(ctx('2027-05-03', [...TOMATOES, stand('b1', 'Pepper', '2027-04-25'), stand('f1', 'Tomato', '2027-04-20')]));
check('a month after the tomatoes went into House A: thrips, leaf mold, aphids and powdery mildew there, and more left for later', ids(may) === 'thrips,leaf-mold,aphids,tomato-powdery' && said(sign(may, 'leaf-mold')) === 'A:all' && may.more === 3, [ids(may), may.more]);
check('peppers eight days in the house are old enough for aphids, and not for thrips in the flowers', said(sign(may, 'aphids')) === 'A:all B:b1' && said(sign(may, 'thrips')) === 'A:all', may.list.map(said));
check('nothing is asked of a crop in its first week, nor of one that is out', !L.asked(ctx('2027-04-07', TOMATOES)).list.length && ids(L.asked(ctx('2027-04-08', TOMATOES))) !== '' && !L.asked(ctx('2027-11-01', TOMATOES)).list.length);
check('aphids are looked for outside from June', !L.asked(ctx('2027-05-31', [stand('f1', 'Pepper', '2027-05-01')])).list.some(x => x.look.id === 'aphids') && !!sign(L.asked(ctx('2027-06-01', [stand('f1', 'Pepper', '2027-05-01')])), 'aphids'));
check('a flower or a carrot has no sign', !L.asked(ctx('2027-07-20', [stand('f1', 'Zinnia', '2027-05-01'), stand('f2', 'Carrots', '2027-05-01')])).list.length);
const kinds = L.asked(ctx('2027-07-20', [stand('t1', 'Basil', '2027-06-01'), stand('f1', 'Cucumber', '2027-06-01')]));
check('from July 15 basil and cucumbers are looked at for downy mildew, each by its own sign', ['cucumber-downy', 'basil-downy'].every(id => sign(kinds, id)) && said(sign(kinds, 'basil-downy')) === 'T:all', ids(kinds));
check('a season known only for the farms near Hyannis is not told to another', !L.asked(ctx('2027-07-20', [stand('t1', 'Basil', '2027-06-01')], { near: false })).list.some(x => x.look.id === 'basil-downy'));
const beetle = day => !!sign(L.asked(ctx(day, [stand('f1', 'Cucumber', '2027-05-10')])), 'cucumber-beetle');
check('cucumber beetles are looked for in the field from May 20 to June 30, and again from August 1', [['2027-05-19', false], ['2027-05-20', true], ['2027-06-30', true], ['2027-07-01', false], ['2027-08-01', true]].every(([d, is]) => beetle(d) === is));
check('crates count as in the house until they are moved out', !!sign(L.asked(ctx('2027-05-10', [stand('f1', 'Pepper', '2027-04-10', { out: '2027-05-20' })])), 'thrips') && !sign(L.asked(ctx('2027-05-20', [stand('f1', 'Pepper', '2027-04-10', { out: '2027-05-20' })])), 'thrips'));

// ── the insects with a flight ──
const KALE = [stand('f1', 'Kale', '2027-04-15'), stand('a1', 'Kale', '2027-04-15'), stand('f2', 'Onion', '2027-04-15')], maggot = [flight('cabbage-maggot', 'peak-1', '2027-05-11')];
const on = (day, lines = maggot) => sign(L.asked(ctx(day, KALE, { lines })), 'cabbage-maggot');
check('cabbage maggot is looked for from the day its flight peaks and for three weeks, on the kale outside', !on('2027-05-10') && said(on('2027-05-11')) === 'F:f1' && !!on('2027-06-01') && !on('2027-06-02'), said(on('2027-05-11')));
check('its line comes with it, for the day the photo gives', on('2027-05-11')?.line?.likely === '2027-05-11');
check('without a date no insect is looked for', !on('2027-05-20', []) && !on('2027-05-20', [flight('cabbage-maggot', 'peak-1', null)]));
const full = L.asked(ctx('2027-05-11', [...TOMATOES, ...KALE], { lines: maggot }));
check('an insect on its flight has a place among the four, after the houses', ids(full) === 'thrips,leaf-mold,aphids,cabbage-maggot', ids(full));
const borer = lines => ids(L.asked(ctx('2027-08-05', [stand('f1', 'Beans', '2027-06-01')], { lines })));
check('corn borer’s holes are looked for in peppers, not in beans', borer([flight('corn-borer', 'hatch-2', '2027-08-01')]) === '' && !!sign(L.asked(ctx('2027-08-05', [stand('f1', 'Shishito', '2027-06-01')], { lines: [flight('corn-borer', 'hatch-2', '2027-08-01')] })), 'corn-borer'));

// ── what was written down ──
const mold = (rows, day = '2027-05-03', more = {}) => sign(L.asked(ctx(day, TOMATOES, { book: book(...rows), ...more })), 'leaf-mold');
check('no leaf mold in the house on Monday: asked again the next Monday, not before', !mold([row('2027-05-03', 'leafMold', 'A', [])], '2027-05-09') && !!mold([row('2027-05-03', 'leafMold', 'A', [])], '2027-05-10'));
check('it says nothing of thrips', !!sign(L.asked(ctx('2027-05-04', TOMATOES, { book: book(row('2027-05-03', 'leafMold', 'A', [])) })), 'thrips'));
check('nothing there at all answers every sign in the house', !L.asked(ctx('2027-05-04', TOMATOES, { book: book(row('2027-05-03', undefined, 'A', [])) })).list.length);
check('one bed of four looked at leaves the house to be gone over, two do not', !!mold([row('2027-05-02', 'leafMold', 'A', ['a1'])]) && !mold([row('2027-05-02', 'leafMold', 'A', ['a1', 'a2'])]));
const again = row('2027-05-02', 'leafMold', 'A', ['a1'], { ...found, again: '2027-05-09' });
check('a find in one bed stands for the house, and until it is looked at again the sign stays away', !mold([again]) && !mold([again], '2027-05-20'));
check('looked at again and gone, the week begins anew', !mold([again, row('2027-05-09', 'leafMold', 'A', ['a1', 'a2'])], '2027-05-15') && !!mold([again, row('2027-05-09', 'leafMold', 'A', ['a1', 'a2'])], '2027-05-16'));
check('a find on the farm walk counts too', !sign(L.asked(ctx('2027-05-04', TOMATOES, { walked: [{ ...row('2027-05-03', 'thrips', 'A', []), ...found, walk: true }] })), 'thrips'));

const downy = [stand('f1', 'Cucumber', '2027-06-01'), stand('f2', 'Basil', '2027-06-01')], leaf = rows => L.asked(ctx('2027-07-21', downy, { book: book(...rows) }));
check('downy mildew on the cucumbers says nothing of the basil beside them', (got => !sign(got, 'cucumber-downy') && !!sign(got, 'basil-downy'))(leaf([row('2027-07-20', 'downyMildew', 'F', ['f1'], { ...found, again: '2027-07-27' })])));

// ── the day it is answered ──
const both = [...TOMATOES, ...BEDS.B.map(id => stand(id, 'Tomato', '2027-04-01'))], half = sign(L.asked(ctx('2027-05-03', both, { book: book(row('2027-05-03', 'leafMold', 'A', [])) })), 'leaf-mold');
check('answered today, a sign stays in its place, with the house that is left', !!half && said(half) === 'A:all B:all' && half.left.map(p => p.gardenId).join() === 'B' && half.clean.length === 1 && !half.found.length, half);
const hit = sign(L.asked(ctx('2027-05-03', TOMATOES, { book: book(row('2027-05-03', 'leafMold', 'A', ['a2'], found)) })), 'leaf-mold');
check('a find today answers its house, and is told from nothing there', !!hit && !hit.left.length && hit.found.length === 1 && !hit.clean.length, hit);
check('the signs of the day don’t move up when one is answered', ids(L.asked(ctx('2027-05-03', TOMATOES, { book: book(row('2027-05-03', undefined, 'A', [])) }))) === ids(L.asked(ctx('2027-05-03', TOMATOES))));
const G = ['A', 'B', 'C', 'D', 'H'], wide = L.asked({ ...ctx('2027-04-10', G.map(g => ({ ...stand('a1', 'Lettuce', '2027-04-01'), gardenId: g, bedId: g }))), beds: g => [g], order: g => G.indexOf(g) });
check('a sign names three gardens at most, and says that more are left', said(wide.list[0]) === 'A:all B:all C:all' && wide.more === 1, [said(wide.list[0]), wide.more]);
check('a garden that is left out is not named', said(sign(L.asked({ ...ctx('2027-05-03', both), beds: g => (g === 'A' ? [] : BEDS[g]) }), 'leaf-mold')) === 'B:all');

// ── a house whose nights suited a disease ──
// 9 wet-leaf hours in the night of June 10, and the cut stems looked at the day before it: gray mold shows 3 to 5 days after such a night
const wet = (night, value = 9, gardenId = 'A') => ({ gardenId, risk: 'tomato-gray-mold', night, value }), damp = (night, value = 10.2) => ({ ...wet(night, value), risk: 'tomato-leaf-mold' });
const none = (day, code, g = 'A') => row(day, code, g, []), stems = (day, nights, rows = [none('2027-06-09', 'grayMold')], stands = TOMATOES, more = {}) => L.asked(ctx(day, stands, { nights, book: book(...rows), ...more }));
const cut = (...a) => sign(stems(...a), 'gray-mold'), days_ = (from, n) => Array.from({ length: n }, (_, i) => plus(from, i)), JUNE = [none('2027-06-09', undefined)];
const daysOf = (nights, rows, id = 'gray-mold', from = '2027-06-09') => days_(from, 9).filter(day => sign(stems(day, nights, rows), id)).join();
check('a night wet enough for gray mold brings the cut stems forward on the third day after it, till the fifth', daysOf([wet('2027-06-10')], JUNE) === '2027-06-13,2027-06-14,2027-06-15' && daysOf([], JUNE) === '', [daysOf([wet('2027-06-10')], JUNE), daysOf([], JUNE)]);
check('it stands first, with the night it comes from', (got => got.list[0].look.id === 'gray-mold' && got.list[0].nights.length === 1 && got.list[0].nights[0].value === 9)(stems('2027-06-13', [wet('2027-06-10')])), ids(stems('2027-06-13', [wet('2027-06-10')])));
check('before the flights too, while the page keeps those after the houses', ids(L.asked(ctx('2027-05-11', [...TOMATOES, ...KALE], { lines: maggot, nights: [wet('2027-05-08')] }))) === 'gray-mold,thrips,leaf-mold,cabbage-maggot', ids(L.asked(ctx('2027-05-11', [...TOMATOES, ...KALE], { lines: maggot, nights: [wet('2027-05-08')] }))));
check('looked at from that day on, the night is answered; a look before it could show leaves it open', !cut('2027-06-17', [wet('2027-06-12')], [none('2027-06-15', 'grayMold')]) && !!cut('2027-06-17', [wet('2027-06-12')], [none('2027-06-14', 'grayMold')]));
let seen = [none('2027-06-09', undefined)], asks = [];
for (const day of days_('2027-06-10', 14)) if (cut(day, days_('2027-06-08', 14).map(n => wet(n)), seen)) { asks.push(day); seen = [...seen, none(day, 'grayMold')]; }
check('wet night after wet night, it is asked for every third day and not daily', asks.join() === '2027-06-12,2027-06-15,2027-06-18,2027-06-21', asks);
check('only the house that was wet is brought forward, and it is named first', (got => said(got) === 'B:all' && got.nights[0].gardenId === 'B')(cut('2027-06-13', [wet('2027-06-10', 9, 'B')], [none('2027-06-09', 'grayMold'), none('2027-06-09', 'grayMold', 'B')], both)) && said(cut('2027-06-20', [wet('2027-06-16', 9, 'B')], [], both)) === 'B:all A:all');
check('of two wet nights the worse one is said', cut('2027-06-14', [wet('2027-06-10', 8), wet('2027-06-11', 11)])?.nights[0].value === 11);
check('not in the tomatoes’ first three weeks, nor outside, nor beside a find with a second look of its own', !cut('2027-04-20', [wet('2027-04-17')], []) && !cut('2027-06-13', [wet('2027-06-10', 9, 'F')], [], [stand('f1', 'Tomato', '2027-05-01')]) && !cut('2027-06-13', [wet('2027-06-10')], [row('2027-06-09', 'grayMold', 'A', ['a1'], { ...found, again: '2027-06-16' })]));
check('gray mold’s nights say nothing of leaf mold', !stems('2027-06-13', [wet('2027-06-10')], JUNE).list.some(x => x.look.id !== 'gray-mold'));
const spell = from => days_(from, 9).map(n => damp(n)), leaves = nights => daysOf(nights, [none('2027-06-08', undefined)], 'leaf-mold', '2027-06-11');
check('the two weeks’ damp reaching High brings the lowest leaves forward two days later', leaves(spell('2027-06-11')) === '2027-06-13,2027-06-14,2027-06-15,2027-06-16,2027-06-17,2027-06-18,2027-06-19', leaves(spell('2027-06-11')));
check('only its first night in a week does, so that a spell asks once and then weekly', !sign(stems('2027-06-17', spell('2027-06-08'), [none('2027-06-12', 'leafMold')]), 'leaf-mold') && !sign(stems('2027-06-17', [damp('2027-06-08'), damp('2027-06-14')], [none('2027-06-12', 'leafMold')]), 'leaf-mold') && !!sign(stems('2027-06-17', [damp('2027-06-14')], [none('2027-06-12', 'leafMold')]), 'leaf-mold'));
const after = rows => days_('2027-06-16', 8).filter(day => sign(stems(day, [damp('2027-06-14')], rows), 'leaf-mold')).join();
check('one look answers it until the week is up', after([none('2027-06-12', undefined), none('2027-06-16', 'leafMold')]) === '2027-06-16,2027-06-23', after([none('2027-06-12', undefined), none('2027-06-16', 'leafMold')]));
check('answered, it stays in its place for the day', (got => got.list[0].look.id === 'gray-mold' && !got.list[0].left.length && got.list[0].nights.length === 1)(stems('2027-06-13', [wet('2027-06-10')], [none('2027-06-09', 'grayMold'), none('2027-06-13', 'grayMold')])));
const ahead = L.next(ctx('2027-06-11', TOMATOES, { nights: [wet('2027-06-10')], book: book(none('2027-06-10', undefined)) }));
check('with nothing else due, the next look is the one that night asks for', ahead?.day === '2027-06-13' && ahead.look.id === 'gray-mold', ahead && [ahead.day, ahead.look.id]);
check('every sign with such nights names a disease of js/diseaserisk.js', (R => L.LOOKS.filter(x => x.risk).length === 2 && L.LOOKS.filter(x => x.risk).every(x => R.OWNER_ORDER[x.risk]))(at('diseaserisk.js')));

// ── the next look ──
const soon = L.next(ctx('2027-04-02', TOMATOES));
check('with nothing due, the first day that asks for something is named', soon?.day === '2027-04-08' && soon.look.id === 'leaf-mold', soon && [soon.day, soon.look.id]);
check('tomorrow too', L.next(ctx('2027-04-07', TOMATOES))?.day === '2027-04-08');
check('and none where nothing is planted', L.next(ctx('2027-04-02', [])) === null);

// ── the covers ──
const fly = [{ ...flight('cabbage-maggot', 'peak-1', '2027-05-11'), first: '2027-04-24' }, flight('cabbage-maggot', 'peak-2', '2027-06-18')];
const GREENS = [stand('f1', 'Radish', '2027-04-15'), stand('f2', 'Kale', '2027-04-06'), stand('f3', 'Radish', '2027-05-03')];
const cover = (day, stands = GREENS, more = {}) => L.covers(ctx(day, stands, { lines: fly, ...more }))[0], laid = (day, bedIds) => ({ id: day, kind: 'cover', day, places: [{ gardenId: 'F', bedIds }], why: 'Cabbage maggot', at: `${day}T12:00:00Z` });
check('a cover is asked for from a week before the first flies until the day before the peak', !cover('2027-04-16') && said(cover('2027-04-17')) === 'F:f1+f2' && !!cover('2027-05-10') && !cover('2027-05-11'), said(cover('2027-04-17')));
check('what is sown later joins on its day, and the crop in most beds is named first', !cover('2027-05-02').places[0].bedIds.includes('f3') && said(cover('2027-05-03')) === 'F:f1+f2+f3' && cover('2027-05-03').crops.join() === 'Radish,Kale', cover('2027-05-03')?.crops);
check('nothing is asked for in a house, a tower or crates, nor for onions against cabbage maggot', !cover('2027-05-03', [stand('a1', 'Kale', '2027-04-06'), stand('t1', 'Kale', '2027-04-06'), stand('f1', 'Stock', '2027-04-06', { soil: false }), stand('f2', 'Onion', '2027-04-06')]));
check('nor for a crop that is out before the first flies, or that has stood since last year', !cover('2027-04-20', [stand('f1', 'Radish', '2027-03-10', { to: '2027-04-23' }), stand('f2', 'Kale', '2026-10-01')]));
const old = (name, from, to) => stand('f1', name, from, { to });
check('a bed that grew the family last year is left out: its flies would come up under the cover', said(cover('2027-05-03', [...GREENS, old('Cabbage', '2026-08-01', '2026-11-10')])) === 'F:f2+f3' && !cover('2027-05-03', [GREENS[0], old('Cabbage', '2026-08-01', '2026-11-10')]));
// a stand that was there before the plan began stands from January 1 of its first record's year
const there = stand('f1', 'Kale', '2027-01-01');
check('a stand from before the plan began is no young crop, and its bed is left out as last year’s', !cover('2027-05-03', [there]) && said(cover('2027-05-03', [...GREENS, there])) === 'F:f2+f3');
check('next year’s record of a stand set out this spring doesn’t hide it', said(cover('2027-05-03', [stand('f1', 'Kale', '2027-04-15'), stand('f1', 'Kale', '2027-04-15', { p: { id: 'next', established: true }, to: '2028-10-31' })])) === 'F:f1');
check('two years ago, or another family, is no reason to leave it out', [old('Cabbage', '2025-08-01', '2025-11-10'), old('Carrots', '2026-05-01', '2026-08-10')].every(x => said(cover('2027-05-03', [...GREENS, x])).includes('f1')));
check('where the plan doesn’t say what a bed grew last year, the row says so', cover('2027-05-03', [GREENS[0]]).unsure && !cover('2027-05-03', [GREENS[0], old('Carrots', '2026-05-01', '2026-08-10')]).unsure);
check('a bed that was covered is not asked about again, and the others still are', said(cover('2027-05-03', GREENS, { book: book(laid('2027-05-03', ['f1', 'f2'])) })) === 'F:f3' && !cover('2027-05-03', GREENS, { book: book(laid('2027-05-03', [])) }));
check('a cover laid on the crop before says nothing of the one that follows', said(cover('2027-05-03', GREENS, { book: book(laid('2027-05-01', [])) })) === 'F:f3');
check('a cover answers no sign to look for', !!sign(L.asked(ctx('2027-05-11', KALE, { lines: maggot, book: book({ ...laid('2027-05-10', []), at: '2027-05-10T12:00:00Z' }) })), 'cabbage-maggot'));
check('a flight with no date asks for nothing', !L.covers(ctx('2027-05-03', GREENS, { lines: [flight('cabbage-maggot', 'peak-1', null)] })).length && !L.covers(ctx('2027-05-03', GREENS)).length);
check('and a garden left out is not named', !cover('2027-05-03', GREENS, { beds: () => [] }));

// ── the plan itself ──
const plan = IO.split(JSON.parse(fs.readFileSync(planFile, 'utf8'))).core, eng = E.create(plan, Lib), stands = L.plantings(eng), named = id => plan.gardens.findIndex(g => g.id === id);
const real = (today, more) => ({ today, stands, eng, book: {}, lines: [], near: true, beds: g => plan.beds.filter(b => b.gardenId === g && b.active !== false).map(b => b.id), order: named, ...more });
check('every planting that stands in a bed is read, with its days', stands.length > 100 && stands.every(x => /^\d{4}-\d\d-\d\d$/.test(x.from) && x.to >= x.from && ['house', 'tower', 'field'].includes(x.env)), stands.length);
const kale = stands.find(x => x.env === 'field' && /kale/i.test(x.crop.name) && x.from < '2027-06-30'), before = plus(kale.from, 5);
const lines = [flight('cabbage-maggot', 'peak-1', plus(before, 10)), flight('cabbage-maggot', 'peak-2', plus(before, 40))], left = L.alone(real(before, { lines })), kept = left.filter(x => x.id === 'cabbage-maggot');
check('an insect whose flight is to come is left alone, once, on its next day, with a planting it comes to', kept.length === 1 && kept[0].day === plus(before, 10) && kept[0].event === 'peak' && !!plan.plantings.find(p => p.id === kept[0].plantingId), left);
check('once a flight and its three weeks are over, the next one is', L.alone(real(plus(before, 32), { lines })).find(x => x.id === 'cabbage-maggot')?.day === plus(before, 40));
check('while it is looked for it is not left alone', !L.alone(real(plus(before, 12), { lines })).some(x => x.id === 'cabbage-maggot'));
check('nor while its flies are about and the kale is still too young to be asked about', (fresh => !L.alone(real(before, { stands: fresh, lines: [flight('cabbage-maggot', 'peak-1', plus(before, -1)), flight('cabbage-maggot', 'peak-2', plus(before, 60))] })).some(x => x.id === 'cabbage-maggot'))([{ ...kale, from: before }]));
check('corn borer’s eggs are told from its moths', L.alone(real('2027-06-20', { lines: [flight('corn-borer', 'hatch-2', '2027-07-20')] })).find(x => x.id === 'corn-borer')?.event === 'hatch');
check('nor is one whose only beds are in a garden left out', !L.alone(real(before, { lines, beds: () => [] })).length);
check('nor is one whose beds are to be covered now', !L.alone(real(before, { lines, covered: ['cabbage-maggot'] })).some(x => x.id === 'cabbage-maggot'));
const beans = L.alone(real('2027-04-25', { lines: [flight('seedcorn-maggot', 'peak-1', '2027-05-10')] })).find(x => x.id === 'seedcorn-maggot'), picture = beans && eng.crop(plan.plantings.find(p => p.id === beans.plantingId).cropId).name;
check('an insect of several crops names them, and its picture is of one it names', !!beans && beans.crops.length > 0 && beans.crops.some(c => picture.toLowerCase().includes(c.slice(0, 3))), [beans, picture]);

let days = 0, most = 0, stuck = 0, doubled = 0, held = {};
const last = new Map();
for (let day = '2027-03-01'; day <= '2027-11-09'; day = plus(day, 1)) {
  held = { pests: { log: Object.fromEntries(Object.entries(held.pests?.log || {}).filter(([, x]) => x.day >= plus(day, -14))) } };   // no sign asks further back
  const got = L.asked(real(day, { book: held }));
  if (got.list.length) days++;
  most = Math.max(most, got.list.length, ...got.list.map(x => x.places.length));
  for (const x of got.list) for (const p of x.places) {
    const key = `${x.look.id} ${p.gardenId}`, seen = p.all.filter(id => last.has(key + id) && E.dayDiff(E.s2d(day), E.s2d(last.get(key + id))) < x.look.every);
    if (seen.length * 2 >= p.all.length) doubled++;
    for (const id of p.all) last.set(key + id, day);
    held = Log.save(held, row(day, x.look.code, p.gardenId, p.bedIds, { id: `${day} ${key}` }));
  }
  if (L.asked(real(day, { book: held })).list.some(x => x.left.length)) stuck++;
}
check('a season on the plan: four signs a day at most, each answered in one press, and no garden asked again while half of it was looked at', days > 60 && most <= 4 && !stuck && !doubled, { days, most, stuck, doubled });

// ── what the photos stand on ──
const pictures = path.join(path.resolve(appDir), 'pictures');
check('every sign has its picture, or none where no true one is there', L.LOOKS.filter(x => x.pic).length > 12 && L.LOOKS.filter(x => x.pic).every(x => fs.existsSync(path.join(pictures, `find-${x.pic}.webp`))), L.LOOKS.filter(x => !fs.existsSync(path.join(pictures, `find-${x.pic}.webp`))).map(x => x.pic));
state.finished = true;
