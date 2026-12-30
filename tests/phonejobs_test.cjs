'use strict';
/* The page of the next seven days' jobs (js/farmday.js), with no browser: what of a job may stand on it, how it is cut to size, and that the service takes
 * what it makes. That the jobs are the ones Today shows is phonejobs_check.py's.
 * usage: node phonejobs_test.cjs <app-dir> */
const path = require('path'), F = require(path.join(process.argv[2], 'js', 'farmday.js'));
const fail = [];
let n = 0, finished = false;
process.on('exit', () => {
  if (!finished) fail.push('(the test stopped before its end)');
  console.log(JSON.stringify({ passed: n - fail.length, of: n, failed: fail }));
});
const check = (name, ok, detail) => { n += 1; if (!ok) { fail.push(name); console.log('FAIL', name, JSON.stringify(detail)); } };
const throws = run => { try { run(); return false; } catch (_) { return true; } };
const seven = jobs => Array.from({ length: 7 }, (_, i) => ({ day: `2027-07-${String(27 + i > 31 ? 0 : 27 + i).padStart(2, '0')}`, jobs: i ? [] : jobs })).map((d, i) => (i > 4 ? { ...d, day: `2027-08-0${i - 4}` } : d));
const made = '2027-07-27T15:02:00.000Z';

const job = { name: 'Pick salad mix', n: '18', unit: 'lb', place: 'South garden 3 and 4', state: 'todo' };
const more = { price: 9.75, revenue: 175.5, kitchens: [{ name: 'Chef Marguerite' }], customer: 'Guest Kitchen', note: 'The gate code', who: 'Maya', supplier: 'Seed house', since: '2027-07-20', line: { crop: { price: 12 } }, later: 'anything' };
const page = F.make({ made, days: seven([{ ...job, ...more }, { ...job, name: 'Sow basil', state: 'late', since: '2027-07-25', note: 'x' }]).map(d => ({ ...d, note: 'a day’s note' })), farm: 'an address', key: 'a key' });
check('a page says when it was made and names seven days', page.made === made && page.v === F.VERSION && page.days.length === 7 && Object.keys(page).sort().join() === 'days,made,v' && Object.keys(page.days[0]).join() === 'day,jobs', page);
check('of a job only its name, amount, unit, place and state go, and the day a late one was due', JSON.stringify(page.days[0].jobs) === JSON.stringify([job, { ...job, name: 'Sow basil', state: 'late', since: '2027-07-25' }]), page.days[0].jobs);
const cut = F.make({ made, days: seven([{ name: `  Sow\n  ${'long '.repeat(60)}`, n: 6, unit: undefined, place: 'House A\u00a03\u200b', state: 'done' }]) }).days[0].jobs[0];
check('words are one plain line, cut where they are too long, and say so', cut.name.length === 120 && /^Sow long .*…$/.test(cut.name) && cut.n === '6' && cut.unit === '' && cut.place === 'House A 3', cut);
check('fewer days, or a state nobody knows, is no page', throws(() => F.make({ made, days: seven([]).slice(1) })) && throws(() => F.make({ made, days: seven([{ ...job, state: 'maybe' }]) })) && throws(() => F.make({ made, days: seven([{ ...job, state: 'late' }]) })));
const known = F.make({ made, days: seven([{ ...job, crop: `Lettuce ${'x'.repeat(80)}`, by: '13:00', inside: false }, { ...job, crop: '', by: '', inside: undefined }, { ...job, by: '1 pm', inside: 'House A, set to 62' }]).map((d, i) => ({ ...d, out: ['13:00', 'Dune House at 1', '25:00'][i], stops: ['Dune House'] })) });
check('its crop, the hour it has to be ready and whether it is under a roof go where they are known, and nothing in their place', JSON.stringify(known.days[0].jobs) === JSON.stringify([{ ...job, crop: `Lettuce ${'x'.repeat(51)}…`, by: '13:00', inside: false }, job, job]), known.days[0].jobs);
const lasts = F.make({ made, days: seven([{ ...job, due: '2027-08-01' }, { ...job, due: '' }, { ...job, due: 'soon' }, { ...job, state: 'late', since: '2027-07-20', due: '2027-07-20' }]) }).days[0].jobs.map(j => j.due);
check('a job to do says the last day before it is late, or that it has none', JSON.stringify(lasts) === JSON.stringify(['2027-08-01', '', null, null]), lasts);
check('of the deliveries of a day only an hour goes', known.days[0].out === '13:00' && known.days.slice(1).every(d => !('out' in d)) && !/Dune/.test(JSON.stringify(known)), known.days);
finished = true;
process.exitCode = fail.length ? 1 : 0;
