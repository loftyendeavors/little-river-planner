'use strict';
/* Which kitchens were counting on a planting that failed, the words to them, and who is still to be told (js/tellkitchens.js, #1721), with no browser.
 * The worked example: 90 ft of summer squash lost on June 9 in Long Rows 5, the farm's only squash, picked from July 13 to August 26.
 * usage: node tellkitchens_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.filter(r => r.ok).length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), W = req('week.js'), F = req('forecast.js'), T = req('tellkitchens.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), farm = raw.format ? IO.unpack(raw) : IO.split(raw).core, DAY = '2027-06-09', JULY = '2027-07-26';
const whole = E.create(farm, Lib), squash = farm.plantings.find(p => p.bedId === 'long-rows-5' && whole.crop(p.cropId).name === 'Summer squash'), KEY = squash.cropId + '|lb';
const BISTRO = 'c-corner-bistro', GROCER = 'c-grocer', STAND = 'c-farm-stand';
const order = (buyerId, amount, week = JULY, more = {}) => ({ id: `${buyerId}-${week}-${amount}`, buyerId, buyer: '', week, product: KEY, cropId: squash.cropId, name: 'Summer squash', unit: 'lb', thing: '', amount, ...more });
const yes = (weeks, more = {}) => ({ answer: 'yes', name: 'Summer squash', unit: 'lb', product: KEY, asked: '', at: '2027-02-01', told: '2027-02-02', weeks, ...more });
/** What is said of the squash failing on DAY: with these orders and answers, the other plantings beside it, and the day it is read. */
function lost({ orders = [], answers = {}, beside = [], today = DAY, edit = {}, customers = farm.customers, instead = null, unsure = false } = {}) {
  const mine = { ...squash, ...edit }, base = { ...farm, customers, plantings: farm.plantings.map(p => (p.id === squash.id ? mine : p)).concat(beside), lrfNext: { ...farm.lrfNext, buyerDemand: orders, kitchenAnswers: answers } };
  const after = { ...base, plantings: base.plantings.map(p => (p.id === squash.id ? W.fail(mine, DAY, 'x') : p)) };
  const alone = E.create(after, Lib), next = instead ? E.create({ ...after, plantings: [...after.plantings, instead] }, Lib) : alone;   // instead: what goes in its bed
  return T.counting(E.create(base, Lib), next, squash.id, { today, sure: unsure ? alone : null });
}
const who = out => out.who.map(k => `${k.name} ${k.lines.map(x => x.amounts.join('+')).join(' ')}`).join(', ');
const have = F.weekSupply(F.kept(whole, { year: 2027, use: 'commercial' }), whole, KEY, JULY, { use: 'commercial' }).available;
const again = (id, date) => ({ id, bedId: 'long-rows-5', cropId: squash.cropId, varietyId: squash.varietyId, date });   // the same squash later in the year

// ── who was counting on it ──
check('there is squash to lose in the last week of July', have > 30, have);
check('a kitchen with an order in a week that is lost is told', who(lost({ orders: [order(BISTRO, 20)] })) === 'Corner Bistro 20', who(lost({ orders: [order(BISTRO, 20)] })));
check('two are told, by name, each with its own amount', who(lost({ orders: [order(GROCER, 30), order(BISTRO, 20)] })) === 'Corner Bistro 20, Main Street Grocer 30');
check('of two weeks both are kept', who(lost({ orders: [order(BISTRO, 20), order(BISTRO, 25, '2027-08-02')] })) === 'Corner Bistro 20+25');
check('an order for a week outside the picking, or for another crop, tells nobody', !lost({ orders: [order(BISTRO, 20, '2027-10-04'), order(GROCER, 30, JULY, { product: 'kale|lb' })] }).who.length);
check('a week that is over tells nobody, and the week in hand does', !lost({ orders: [order(BISTRO, 20)], today: '2027-08-02' }).who.length && lost({ orders: [order(BISTRO, 20)], today: '2027-08-01' }).who.length === 1);
check('a yes that was sent counts, and one that never was does not', who(lost({ answers: { [`2027/${BISTRO}/a`]: yes({ [JULY]: 15 }), [`2027/${GROCER}/a`]: yes({ [JULY]: 15 }, { told: undefined }) } })) === 'Corner Bistro 15');
check('one sent before still stands while a new answer waits', who(lost({ answers: { [`2027/${BISTRO}/a`]: { ...yes({}), answer: 'no', told: undefined, was: yes({ [JULY]: 12 }) } } })) === 'Corner Bistro 12');
check('a later no takes back an earlier yes', !lost({ answers: { [`2027/${BISTRO}/a`]: yes({ [JULY]: 15 }), [`2027/${BISTRO}/b`]: { ...yes({ [JULY]: 15 }), answer: 'no', told: '2027-03-01' } } }).who.length);
check('of an order and a yes for one week the larger counts', who(lost({ orders: [order(BISTRO, 20)], answers: { [`2027/${BISTRO}/a`]: yes({ [JULY]: 25 }) } })) === 'Corner Bistro 25');
check('a yes for any amount counts where nothing is left', who(lost({ answers: { [`2027/${BISTRO}/a`]: yes({ [JULY]: 0 }) } })) === 'Corner Bistro 0');
check('the farm’s own stand has nobody to tell', !lost({ orders: [order(STAND, 20)], customers: farm.customers.map(c => (c.id === STAND ? { ...c, kind: 'retail' } : c)) }).who.length);
check('a kitchen no longer sold to has nobody to tell', !lost({ orders: [order(BISTRO, 20)], customers: farm.customers.map(c => (c.id === BISTRO ? { ...c, active: false } : c)) }).who.length);
check('an order by name alone is its kitchen’s', who(lost({ orders: [order(BISTRO, 20), order('', 5, JULY, { buyer: 'corner  bistro ' })] })) === 'Corner Bistro 25');
check('one grown for the house tells nobody', !lost({ orders: [order(BISTRO, 20)], edit: { use: 'personal' } }).who.length, who(lost({ orders: [order(BISTRO, 20)], edit: { use: 'personal' } })));

// other squash beside it, picked in the same weeks
const other = farm.plantings.find(p => { const r = whole.calc(p); return p.id !== squash.id && r && r.g.type === 'field' && whole.isSoilBed(r.b) && !p.established; });
const beside = [{ id: 'more-squash', bedId: other.bedId, cropId: squash.cropId, varietyId: squash.varietyId, date: squash.date, ft: 20 }], some = lost({ beside, orders: [order(BISTRO, 5)] });
check('where enough is left for what was promised nobody is told', !some.who.length && some.from === '2027-07-13' && !some.none.length && !some.after, some);
check('where too little is left they are', who(lost({ beside, orders: [order(BISTRO, Math.floor(have))] })) === `Corner Bistro ${Math.floor(have)}`);
check('a yes for any amount is kept while some is left', !lost({ beside, answers: { [`2027/${BISTRO}/a`]: yes({ [JULY]: 0 }) } }).who.length);
const short = lost({ beside, orders: [order(BISTRO, 5, JULY), order(GROCER, 5000, '2027-09-20')] });
check('a week that was short already, and lost nothing, tells nobody', !short.who.length, who(short));

// ── where the other beds still pick ──
const spans = x => x.spans.map(y => `${y.from} ${y.to}`).join('+');
const AUG = '2027-08-02', LAST = '2027-08-09', most = Math.floor(have), lean = lost({ beside, orders: [order(BISTRO, 1, '2027-07-12'), order(BISTRO, most), order(BISTRO, most, AUG), order(BISTRO, 1, LAST)] }).short;
check('the weeks that come up short stand from the first day to the last, with what is left and what was promised', lean && [spans(lean), lean.want, lean.more, lean.all, lean.unit].join() === `${JULY} 2027-08-08,${most},true,true,lb` && lean.left > 0 && lean.left < most, lean);
check('nothing is said of the weeks after where none is promised', lost({ beside, orders: [order(BISTRO, most)] }).short.more === false);
check('a week already begun is short from today', lost({ beside, orders: [order(BISTRO, most)], today: '2027-07-28' }).short.spans[0].from === '2027-07-28');
check('weeks promised differently are told from weeks promised the same', lost({ beside, orders: [order(BISTRO, most), order(BISTRO, most - 5, AUG)] }).short.varies.want && !lean.varies.want);
const parted = lost({ beside, orders: [order(BISTRO, most), order(BISTRO, 1, AUG), order(BISTRO, most, LAST)] }).short;
check('a week between them with enough is not called short', spans(parted) === `${JULY} 2027-08-01+${LAST} 2027-08-15` && T.spanWords(parted.spans, DAY) === 'From July 26 to August 1 and from August 9 to August 15' && T.spanWords(parted.spans, JULY) === 'Until August 1 and from August 9 to August 15', parted);
check('the full amount is not promised where a later week is short anyway', lost({ beside, orders: [order(BISTRO, most), order(BISTRO, 20, '2027-09-20')] }).short.more === false);
check('a week only the farm’s own stand is short in is not named to a kitchen', spans(lost({ beside, orders: [order(BISTRO, most), order(STAND, most, LAST)] }).short) === `${JULY} 2027-08-01`);
const differ = lost({ beside, orders: [order(BISTRO, most), order(GROCER, most, AUG)] }).short;
check('kitchens short in different weeks are not each told it is what they asked for', differ.all === false && T.lessLetter({ crop: 'tomatoes', on: DAY, today: DAY, short: differ }).includes('less than we were asked for'), differ);
const uneven = lost({ beside, orders: [order(BISTRO, most, '2027-07-12'), order(BISTRO, most)] }).short;
check('where a week gives less than another, the least is said, and that it is the least', Math.round(uneven.left) === 11 && uneven.varies.left && Math.round(lost({ beside, orders: [order(BISTRO, most)] }).short.left) === 13 && !lean.varies.left, uneven);
check('nobody short, and no such weeks; and none where a week has nothing left', some.short === null && short.short === null && lost({ orders: [order(BISTRO, 20)] }).short === null);
const less = more => T.lessLetter({ crop: 'tomatoes', on: '2027-04-20', today: '2027-04-20', short: { spans: [{ from: '2027-06-14', to: '2027-07-11' }], more, all: true } });
check('the words name only those weeks', less(true) === 'We lost a bed of tomatoes this week. From June 14 to July 11 we’ll have less than you asked for. After that you should get your full amount. Sorry for the trouble.' && !less(false).includes('After that'), less(true));
check('and say until when, once they have begun', T.lessLetter({ crop: 'tomatoes', on: '2027-06-01', today: '2027-06-20', short: { spans: [{ from: '2027-06-20', to: '2027-07-11' }], more: false, all: true } }) === 'We lost a bed of tomatoes. Until July 11 we’ll have less than you asked for. Sorry for the trouble.');

// ── with the same crop in its bed again ──
const SEPT = '2027-09-06', refill = again('next-squash', '2027-06-30'), filled = lost({ orders: [order(BISTRO, 20), order(GROCER, 5, SEPT), order(BISTRO, 5, '2027-08-23')], instead: refill });
check('a kitchen whose week the new crop fills is not told, and one short before it is', who(filled) === 'Corner Bistro 20' && who(lost({ orders: [order(BISTRO, 20), order(BISTRO, 5, '2027-08-23')] })) === 'Corner Bistro 20+5', who(filled));
check('none is said only until the new crop is picked', JSON.stringify(filled.none) === JSON.stringify([{ from: '2027-07-13', to: E.d2s(E.addDays(whole.evaluate(refill).first, -1)) }]), filled.none);
const promise = unsure => lost({ beside, orders: [order(BISTRO, most), order(BISTRO, 40, '2027-08-23')], instead: refill, unsure }).short;
check('the full amount is promised by the new crop, but not where its weekly amount is not one to go by', promise(false).more === true && promise(true).more === false && spans(promise(true)) === `${JULY} 2027-08-01`, [promise(false), promise(true)]);

// ── from when, and until when ──
const all = lost();
check('there is none from the first day it would have been picked', all.from === '2027-07-13' && JSON.stringify(all.none) === '[{"from":"2027-07-13","to":null}]' && all.to === null && !all.after, all);
check('for one being picked it is from today', lost({ today: '2027-07-20' }).from === '2027-07-20');
const eve = date => E.d2s(E.addDays(whole.evaluate(again('x', date)).first, -1)), late = eve('2027-07-20'), mid = eve('2027-06-30');   // the day before one planted then is picked
const later = lost({ beside: [again('late-squash', '2027-07-20')] });
check('where a later planting gives some again, until the day before it', JSON.stringify(later.none) === JSON.stringify([{ from: '2027-07-13', to: late }]) && later.to === late && !later.after, later);
const early = { ...beside[0], id: 'early-squash', date: '2027-05-01' }, second = { ...beside[0], date: '2027-06-30' };
const soon = lost({ beside: [early] });
check('where another gives some for a while, less at first and then none', soon.from === '2027-07-13' && soon.none.length === 1 && soon.none[0].from > soon.from && !soon.none[0].to && !soon.after, soon);
const over = lost({ beside: [second] });
check('where another begins before the lost one would have ended, none until then and less after', JSON.stringify(over.none) === JSON.stringify([{ from: '2027-07-13', to: mid }]) && mid === '2027-08-20' && over.after && over.to === '2027-08-26', over);
const apart = lost({ beside: [beside[0], again('late-squash', '2027-07-20')] });
check('less ends with the lost picking, though the next one begins weeks later', apart.from === '2027-07-13' && apart.to === '2027-08-26' && !apart.none.length && late > '2027-09-01', apart);
const between = lost({ beside: [early, second] });
check('none between two others', between.none.length === 1 && between.none[0].from === soon.none[0].from && between.none[0].to === mid && between.from === '2027-07-13' && between.after, between);

// ── the words ──
const base = { crop: 'summer squash', on: DAY, today: DAY, from: '2027-07-13', none: [{ from: '2027-07-13', to: null }], to: null, after: false }, next = { again: true, crop: 'summer squash', on: DAY, ready: '2027-08-21', sown: true };
const gap = (from, to = null) => ({ from, to }), say = more => T.letter({ ...base, next: null, ...more });
check('the same crop sown again', say({ next }) === 'Our summer squash failed this week, so there won’t be any from July 13. We’re sowing more today and should pick again from August 21. Sorry for the trouble.', say({ next }));
check('another crop in its place', say({ next: { ...next, again: false, crop: 'beets', ready: '2027-07-28' } }).includes('We’re sowing beets today instead, ready about July 28.'), say({ next: { ...next, again: false, crop: 'beets', ready: '2027-07-28' } }));
check('the bed left open', say({}) === 'Our summer squash failed this week, so there won’t be any from July 13. Sorry for the trouble.', say({}));
check('some left', say({ none: [] }).includes('there will be less from July 13.') && say({ none: [gap('2027-08-02')] }).includes('less from July 13, and none from August 2.'));
check('some again later is not called picking again', say({ none: [gap('2027-07-13', '2027-08-10')], to: '2027-08-10', next }).includes('any from July 13 to August 10. We’re sowing more today, ready about August 21.'), say({ none: [gap('2027-07-13', '2027-08-10')], to: '2027-08-10', next }));
check('the day before the first new pick is not said twice', say({ none: [gap('2027-07-13', '2027-08-20')], to: '2027-08-20', next }) === say({ next }), say({ none: [gap('2027-07-13', '2027-08-20')], to: '2027-08-20', next }));
const part = { none: [gap('2027-07-13', '2027-08-20')], to: '2027-08-26', after: true };
check('none at first and less after', say(part).includes('so there won’t be any from July 13 to August 20, and less after that until August 26.'), say(part));
check('none in the middle', say({ ...part, none: [gap('2027-08-02', '2027-08-20')] }).includes('so there will be less from July 13 to August 26, with none from August 2 to August 20.'), say({ ...part, none: [gap('2027-08-02', '2027-08-20')] }));
check('none twice, the second time to the end', say({ none: [gap('2027-07-13', '2027-07-20'), gap('2027-08-05')] }).includes('less from July 13 on, with none from July 13 to July 20 or from August 5 on.'), say({ none: [gap('2027-07-13', '2027-07-20'), gap('2027-08-05')] }));
check('less on one day', say({ none: [], to: '2027-07-13' }).includes('there will be less on July 13.'));
check('none on one day', say({ ...part, none: [gap('2027-08-02', '2027-08-02')] }).includes('with none on August 2.'));
check('one put in on a later day, and one failed weeks ago', say({ on: '2027-05-20', next: { ...next, on: '2027-06-20', sown: false } }).startsWith('Our summer squash failed, so') && say({ next: { ...next, on: '2027-06-20', sown: false } }).includes('We’re planting more on June 20'));

// ── who is still to be told ──
const failed = W.fail(squash, DAY, 'x'), kept = T.keep(failed, [{ id: BISTRO, name: 'Corner Bistro', told: DAY, lines: [] }, { id: GROCER, name: 'Main Street Grocer', lines: [] }], 'Words'), waits = p => T.waiting({ plantings: [squash, p] }).filter(k => !k.told).map(k => k.name).join();
check('the kitchens and the words are kept on the failure, with nothing else of them', JSON.stringify(kept.failed) === JSON.stringify({ on: DAY, at: 'x', tell: [{ id: BISTRO, name: 'Corner Bistro', told: DAY }, { id: GROCER, name: 'Main Street Grocer' }], words: 'Words' }), kept.failed);
check('the one not told waits, until it is told, and again when that is taken back', waits(kept) === 'Main Street Grocer' && waits(T.tick(kept, GROCER, DAY)) === '' && waits(T.tick(T.tick(kept, GROCER, DAY), GROCER, null)) === 'Main Street Grocer');
check('words changed when one is told are kept, and stay when it is taken back', T.tick(kept, GROCER, DAY, 'New').failed.words === 'New' && T.tick(kept, GROCER, null).failed.words === 'Words');
check('taking the mark off takes the kitchens with it', waits(W.fail(kept, null)) === '');
check('with nobody to tell the planting stays as it is', T.keep(failed, [], 'Words') === failed);
finished = true;
