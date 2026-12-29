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
function lost({ orders = [], answers = {}, beside = [], today = DAY, edit = {}, customers = farm.customers } = {}) {
  const mine = { ...squash, ...edit }, base = { ...farm, customers, plantings: farm.plantings.map(p => (p.id === squash.id ? mine : p)).concat(beside), lrfNext: { ...farm.lrfNext, buyerDemand: orders, kitchenAnswers: answers } };
  const after = { ...base, plantings: base.plantings.map(p => (p.id === squash.id ? W.fail(mine, DAY, 'x') : p)) };
  return T.counting(E.create(base, Lib), E.create(after, Lib), squash.id, { today });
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
check('an order by name alone is its kitchen’s', who(lost({ orders: [order(BISTRO, 20), order('', 5, JULY, { buyer: 'corner bistro ' })] })) === 'Corner Bistro 25');
check('one grown for the house tells nobody', !lost({ orders: [order(BISTRO, 20)], edit: { use: 'personal' } }).who.length, who(lost({ orders: [order(BISTRO, 20)], edit: { use: 'personal' } })));

// other squash beside it, picked in the same weeks
const other = farm.plantings.find(p => { const r = whole.calc(p); return p.id !== squash.id && r && r.g.type === 'field' && whole.isSoilBed(r.b) && !p.established; });
const beside = [{ id: 'more-squash', bedId: other.bedId, cropId: squash.cropId, varietyId: squash.varietyId, date: squash.date, ft: 20 }], some = lost({ beside, orders: [order(BISTRO, 5)] });
check('where enough is left for what was promised nobody is told', !some.who.length && some.from === '2027-07-13' && some.noneFrom === null, some);
check('where too little is left they are', who(lost({ beside, orders: [order(BISTRO, Math.floor(have))] })) === `Corner Bistro ${Math.floor(have)}`);
check('a yes for any amount is kept while some is left', !lost({ beside, answers: { [`2027/${BISTRO}/a`]: yes({ [JULY]: 0 }) } }).who.length);
const short = lost({ beside, orders: [order(BISTRO, 5, JULY), order(GROCER, 5000, '2027-09-20')] });
check('a week that was short already, and lost nothing, tells nobody', !short.who.length, who(short));

// ── from when, and until when ──
const all = lost();
check('there is none from the first day it would have been picked', all.from === '2027-07-13' && all.noneFrom === '2027-07-13' && all.to === null, all);
check('for one being picked it is from today', lost({ today: '2027-07-20' }).from === '2027-07-20');
const later = lost({ beside: [again('late-squash', '2027-07-20')] });
check('where a later planting gives some again, until the day before it', later.noneFrom === '2027-07-13' && later.to === E.d2s(E.addDays(whole.evaluate(again('late-squash', '2027-07-20')).first, -1)), later);
const soon = lost({ beside: [{ ...beside[0], date: '2027-05-01' }] });
check('where another gives some for a while, less at first and then none', soon.from === '2027-07-13' && soon.noneFrom > soon.from, soon);

// ── the words ──
const base = { crop: 'summer squash', on: DAY, today: DAY, from: '2027-07-13', noneFrom: '2027-07-13', to: null }, next = { again: true, crop: 'summer squash', on: DAY, ready: '2027-08-21', sown: true };
const say = more => T.letter({ ...base, next: null, ...more });
check('the same crop sown again', say({ next }) === 'Our summer squash failed this week, so there won’t be any from July 13. We’re sowing more today and should pick again from August 21. Sorry for the trouble.', say({ next }));
check('another crop in its place', say({ next: { ...next, again: false, crop: 'beets', ready: '2027-07-28' } }).includes('We’re sowing beets today instead, ready about July 28.'), say({ next: { ...next, again: false, crop: 'beets', ready: '2027-07-28' } }));
check('the bed left open', say({}) === 'Our summer squash failed this week, so there won’t be any from July 13. Sorry for the trouble.', say({}));
check('some left', say({ noneFrom: null }).includes('there will be less from July 13.') && say({ noneFrom: '2027-08-02' }).includes('less from July 13, and none from August 2.'));
check('some again later is not called picking again', say({ to: '2027-08-10', next }).includes('any from July 13 to August 10. We’re sowing more today, ready about August 21.'), say({ to: '2027-08-10', next }));
check('one put in on a later day, and one failed weeks ago', say({ on: '2027-05-20', next: { ...next, on: '2027-06-20', sown: false } }).startsWith('Our summer squash failed, so') && say({ next: { ...next, on: '2027-06-20', sown: false } }).includes('We’re planting more on June 20'));

// ── who is still to be told ──
const failed = W.fail(squash, DAY, 'x'), kept = T.keep(failed, [{ id: BISTRO, name: 'Corner Bistro', told: DAY, lines: [] }, { id: GROCER, name: 'Main Street Grocer', lines: [] }], 'Words'), waits = p => T.waiting({ plantings: [squash, p] }).filter(k => !k.told).map(k => k.name).join();
check('the kitchens and the words are kept on the failure, with nothing else of them', JSON.stringify(kept.failed) === JSON.stringify({ on: DAY, at: 'x', tell: [{ id: BISTRO, name: 'Corner Bistro', told: DAY }, { id: GROCER, name: 'Main Street Grocer' }], words: 'Words' }), kept.failed);
check('the one not told waits, until it is told, and again when that is taken back', waits(kept) === 'Main Street Grocer' && waits(T.tick(kept, GROCER, DAY)) === '' && waits(T.tick(T.tick(kept, GROCER, DAY), GROCER, null)) === 'Main Street Grocer');
check('taking the mark off takes the kitchens with it', waits(W.fail(kept, null)) === '');
check('with nobody to tell the planting stays as it is', T.keep(failed, [], 'Words') === failed);
finished = true;
