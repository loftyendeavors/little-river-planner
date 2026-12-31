/* A new farm's first plan without a page (js/firstplan.js): the day and the ground each crop gets, how the beds are shared, what is left
 * out and why, the second sowing Scout offers, the names a grower writes, and the days' work that follows.
 *     node firstplan_test.cjs <app-dir> <tests-dir> */
'use strict';
const fs = require('fs'), path = require('path');
const app = path.resolve(process.argv[2]), js = name => require(path.join(app, 'js', name));
const First = js('firstplan.js'), Lib = js('library.js'), E = js('engine.js'), Rails = js('rails.js'), Common = js('commoncrops.js'), Thumbs = js('thumbs.js');
const failed = [];
let of = 0;
function check(name, ok, detail) {
  of += 1;
  if (!ok) failed.push(detail === undefined ? name : `${name}: ${JSON.stringify(detail)}`);
}
const garden = (id, name, type) => ({ id, name, type, ...Lib.gardenTypes[type] }), bed = (g, i) => ({ id: `${g}-${i}`, gardenId: g, bed: String(i), order: i, type: 'Bed', w: 2.5, l: 50, active: true });
const beds = (g, n) => Array.from({ length: n }, (_, i) => bed(g, i + 1));
/** A field and an unheated tunnel, frosts May 12 and October 4. */
const farm = (field, tunnel, more = {}) => ({ settings: { year: 2027, frostLast: '05-12', frostFirst: '10-04', firstCoolField: '04-26', firstWarmField: '05-12', lastOutdoorField: '10-01' },
  gardens: [garden('f', 'Field 1', 'field'), garden('t', 'Tunnel 1', 'tunnel')], beds: [...beds('f', field), ...beds('t', tunnel)], plantings: [], crops: [], varieties: [], ...more });
const draft = (plan, crops, more = {}) => First.draft(plan, Lib, { crops: crops.split(' '), today: '2027-01-05', ...more });
const told = d => d.rows.map(r => `${r.id} ${r.beds.map(x => `${x.bed.id} ${x.p.date.slice(5)}`).join(', ')}`);
const FIVE = 'tomato basil lettuce_head carrot kale';

const d = draft(farm(8, 4), FIVE);
check('the example: tomatoes and basil in the tunnel on Apr 21, the rest in the field on Apr 26, two beds each', JSON.stringify(told(d)) === JSON.stringify([
  'tomato t-1 04-21, t-2 04-21', 'basil t-3 04-21, t-4 04-21', 'lettuce_head f-1 04-26, f-2 04-26', 'carrot f-3 04-26, f-4 04-26', 'kale f-5 04-26, f-6 04-26']), told(d));
check('and the two beds left over stay open', d.total === 10 && d.open.map(b => b.id).join() === 'f-7,f-8', d.open.map(b => b.id));

// what goes in the plan, read back by the engine as any planting is
const july = draft(farm(8, 4), FIVE, { today: '2027-07-10' });
function whole(plan, got, today, again) {
  const made = { ...plan, crops: got.records, plantings: got.plantings }, eng = E.create(made, Lib), bad = [], byBed = new Map();
  for (const p of got.plantings) {
    const r = eng.calc(p);
    if ((r.sow ? E.d2s(r.sow) : p.date) < today) bad.push(['past', p.bedId, p.date]);
    if (!(r.harvestDays > 0) || r.last.getFullYear() !== 2027) bad.push(['never picked', p.bedId, p.date]);
    for (const o of byBed.get(p.bedId) || []) if (r.field <= o.clear && o.field <= r.clear) bad.push(['booked twice', p.bedId]);
    byBed.set(p.bedId, (byBed.get(p.bedId) || []).concat(r));
    const alone = E.create({ ...made, plantings: got.plantings.filter(x => x !== p) }, Lib), say = Rails.propose(alone, { cropId: p.cropId }, { bedId: p.bedId, date: E.s2d(p.date) });
    if (say.state !== 'ok') bad.push(['the rails refuse it', p.bedId, say.state]);
  }
  return again && !got.offer ? ['no second sowing'] : bad;
}
const all = Common.wall.flatMap(g => g.crops.map(c => c.id)), can = all.filter(id => !First.held(farm(1, 0), Lib, id));
const cases = [['the example', farm(8, 4), FIVE, '2027-01-05'], ['with its second sowing', farm(8, 4), FIVE, '2027-01-05', true], ['begun in July', farm(8, 4), FIVE, '2027-07-10'], ['begun in September', farm(8, 4), 'lettuce_head salanova radicchio endive', '2027-09-05'], ['every crop at once', farm(120, 40), can.join(' '), '2027-01-05', false], ['every crop, begun in May', farm(120, 40), can.join(' '), '2027-05-20', true]];
for (const [name, plan, crops, today, again] of cases) {
  const got = draft(plan, crops, { today, again }), bad = whole(plan, got, today, again);
  check(`${name}: no day is past, every crop is picked this year, no bed is booked twice, and the planner's own rails take each planting`, got.plantings.length > 0 && !bad.length, bad.slice(0, 5));
}
check('begun on July 10 tomatoes are too late and say so', july.left.some(l => l.id === 'tomato' && /Too late/.test(l.why)) && !july.rows.some(r => r.id === 'tomato'), july.left);
check('begun in November nothing is planted', !draft(farm(8, 4), FIVE, { today: '2027-11-10' }).plantings.length);

// the beds, shared
const last = draft(farm(2, 1), 'cauliflower parsley pumpkins');
check('pumpkins, sown in the ground, have the field though they were named last, and a cool crop goes under cover', last.rows.find(r => r.id === 'pumpkins').beds[0].bed.gardenId === 'f' && last.total === 3, told(last));
const few = draft(farm(3, 0), 'lettuce_head carrot kale beet');
check('with more crops than beds the first ones named have a bed and the rest say there is none', few.rows.map(r => r.id).join() === 'lettuce_head,carrot,kale' && few.left.length === 1 && few.left[0].id === 'beet' && /No bed/.test(few.left[0].why), [few.rows.map(r => r.id), few.left]);
const fall = crops => draft(farm(8, 4), crops, { today: '2027-09-05' }), tight = fall('lettuce_head salanova radicchio endive'), pair = fall('lettuce_head salanova');
check('too late for the field, four crops have one of the tunnel\'s four beds each, and two have two each', told(tight).join() === 'lettuce_head t-1 10-03,salanova t-2 10-03,radicchio t-3 10-03,endive t-4 10-03' && !tight.left.length && pair.rows.map(r => r.count).join() === '2,2', [told(tight), tight.left, told(pair)]);
const way = draft(farm(1, 1), 'cucumber ginger', { today: '2027-06-01' });
check('a crop that can stand in either ground makes way for one that has only the tunnel', way.rows.map(r => `${r.id} ${r.beds.map(x => x.bed.id)}`).join() === 'cucumber f-1,ginger t-1' && !way.left.length, [told(way), way.left]);
const more = draft(farm(8, 0), 'lettuce_head carrot kale', { counts: { lettuce_head: 2, carrot: 3, kale: 2 } });
check('one more bed of a crop comes from the open ones and no other crop loses one', more.rows.map(r => r.count).join() === '2,3,2' && more.open.length === 1, more.rows.map(r => r.count));
const much = draft(farm(8, 0), 'lettuce_head carrot kale', { counts: { lettuce_head: 20, carrot: 2, kale: 2 } });
check('more beds than there are is never planted', much.total <= 8 && much.rows.length === 3 && much.rows.every(r => r.count >= 1) && much.rows.every(r => !r.more), much.rows.map(r => r.count));
const some = farm(8, 0), sown = draft(some, 'kale', { counts: { kale: 1 } }).plantings[0], after = draft({ ...some, plantings: [sown] }, 'carrot', { counts: { carrot: 8 } });
check('a bed that has a planting is left alone', after.total === 7 && !after.plantings.some(p => p.bedId === sown.bedId), after.plantings.map(p => p.bedId));
const three = draft({ ...farm(3, 0), plantings: [sown] }, 'lettuce_head carrot beet');
check('and is not counted: of three beds two are given, to the first two crops named', three.rows.map(r => r.id).join() === 'lettuce_head,carrot' && three.left.map(l => l.id).join() === 'beet', [three.rows.map(r => r.id), three.left]);

// what waits
const why = id => First.held(farm(1, 0), Lib, id);
check('raspberries, garlic, microgreens and a crop no source dates are not in a first plan, each with its reason', /years/.test(why('raspberry')) && /next year/.test(why('garlic')) && /Trays/.test(why('mg_mix')) && all.filter(id => /No source/.test(why(id))).length > 0 && !why('carrot'), ['raspberry', 'garlic', 'mg_mix', 'carrot'].map(why));
const store = fs.readFileSync(path.resolve(process.argv[3], 'photo-store-ids.txt'), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')), catalog = { photos: Object.fromEntries(store.map(id => [id, {}])) };
const bare = new Set(Common.list.filter(c => !c.photo).map(c => c.id)), shown = can.filter(id => !bare.has(id)), noPhoto = shown.filter(id => !catalog.photos[Thumbs.cropStoreId(Lib.crops.find(c => c.id === id) || Common.record(id), catalog)]);
check('every crop on the wall has a photo in the store', shown.length > 100 && !noPhoto.length, [shown.length, noPhoto]);
const alone = shown.filter(id => !draft(farm(2, 2), id).plantings.length);
check('and goes into a plan by itself', !alone.length, alone);

// the crops' records
const own = draft(farm(4, 0, { crops: [{ ...Common.record('bok_choy'), id: 'mine', name: 'Bok choy', dtm: 61 }] }), 'bok_choy');
check('a crop the plan has by that name is used as the grower keeps it, and not added again', !own.records.length && own.plantings.every(p => p.cropId === 'mine'), [own.records.length, own.plantings[0]]);
const one = First.cropFor(farm(1, 0, { crops: [{ id: 'mine', name: 'Shallot', dtm: 100 }] }), Lib, 'shallot');
check('a crop the grower calls Shallot is the wall’s Shallots, and no second one is made', one.own && one.id === 'mine', one);
const fresh = draft(farm(4, 0), 'bok_choy kale');
check('a crop new to the planner comes with its record, once, and one of its library without', fresh.records.map(c => c.id).join() === 'bok_choy', fresh.records.map(c => c.id));
check('a crop left out leaves no record', !draft(farm(4, 0), 'bok_choy', { today: '2027-11-10' }).records.length);

// the second sowing
const o = d.offer;
check('one crop goes in again where lettuce is over, picked whole before the season ends', o && o.was === 'lettuce_head' && o.id === 'carrot' && o.beds.length === 2 && o.beds.every(x => ['f-1', 'f-2'].includes(x.bed.id)) && o.last < new Date(2027, 11, 31), o && [o.was, o.id]);
check('it is in the plan only once it was said yes to', d.plantings.length === 10 && draft(farm(8, 4), FIVE, { again: true }).plantings.length === 12);
const endless = all.find(id => !why(id) && Common.record(id) && !(Common.record(id).hw > 0)), open = draft(farm(4, 0), `${endless} carrot`);
check('a crop no source gives a picking length says so, and opens no bed for another', open.rows[0].open && !(open.offer && open.offer.was === endless), [endless, open.rows[0].open, open.offer && open.offer.was]);

// names
const read = text => First.read(Lib, text);
check('a list as growers write it', JSON.stringify(read('Tomatoes, basil & head lettuce\ncarrots\nKALE').ids) === JSON.stringify(['tomato', 'basil', 'lettuce_head', 'carrot', 'kale']), read('Tomatoes, basil & head lettuce\ncarrots\nKALE'));
check('said without commas, the longest name wins', JSON.stringify(read('cherry tomatoes hot peppers sweet corn').ids) === JSON.stringify(['tomato_cherry', 'hot_peppers', 'corn']), read('cherry tomatoes hot peppers sweet corn').ids);
check('what is no crop is said back', JSON.stringify(read('kale, gravel')) === JSON.stringify({ ids: ['kale'], lost: ['gravel'] }), read('kale, gravel'));
check('every crop is found by its own name', !all.filter(id => why(id) !== why('mg_mix') && !read(Common.wall.flatMap(g => g.crops).find(c => c.id === id).name).ids.includes(id)).length, all.filter(id => why(id) !== why('mg_mix') && !read(Common.wall.flatMap(g => g.crops).find(c => c.id === id).name).ids.includes(id)));

// the work
const jobs = First.jobs(d.rows.flatMap(r => r.beds)).map(j => `${j.day.slice(5)} ${j.kind} ${j.ids.join('+')}`);
check('the days\' work in order: trays first, then what is sown in the beds and set out', /^0[1-3]-\d\d tray /.test(jobs[0]) && jobs.includes('04-26 bed carrot') && jobs.includes('04-26 set lettuce_head+kale') && jobs.includes('04-21 set tomato+basil') && jobs.join() === [...jobs].sort((a, b) => a.slice(0, 5).localeCompare(b.slice(0, 5))).join(), jobs);
const berries = First.jobs(draft(farm(4, 0), 'strawberry dahlia carrot').rows.flatMap(r => r.beds)).map(j => `${j.kind} ${j.ids.join('+')}`);
check('what comes as plants or tubers is set out, not sown', berries.includes('set strawberry') && berries.includes('set dahlia') && berries.includes('bed carrot'), berries);

console.log(JSON.stringify({ passed: of - failed.length, of, failed }));
process.exit(failed.length ? 1 : 0);
