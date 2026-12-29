'use strict';
/* The likely first pick of a winter tomato (js/winterlight.js, #351): the days it gives for known sowings, beside what ripened, and how
 * far a planned first pick stands from them.
 * usage: node tests/winterlight_test.cjs <repo-dir>
 */
const path = require('node:path'), assert = require('node:assert/strict');
const L = require(path.join(path.resolve(process.argv[2] || path.join(__dirname, '..')), 'js', 'winterlight.js'));
const failed = [], day = d => `${d.getMonth() + 1}/${d.getDate()}`;
let n = 0;
function t(name, fn) {
  n++;
  try { fn(); } catch (e) { failed.push({ name, detail: String(e.message).slice(0, 300) }); }
}
t('sown January 6, the first ripe fruit is likely May 7 to 27; sown February 1, May 22 to June 11', () => {
  const span = (...sow) => { const l = L.firstRipe(new Date(...sow)); return [day(l.from), day(l.to)]; };
  assert.deepEqual(span(2027, 0, 6), ['5/7', '5/27']);
  assert.deepEqual(span(2027, 1, 1), ['5/22', '6/11']);
});
t('it holds for the sowings it was taken from', () => {
  for (const [y, m, d, days] of [[2001, 0, 8, 132], [2002, 0, 30, 122], [1999, 2, 18, 108]]) assert.ok(Math.abs(L.firstRipe(new Date(y, m, d)).days - days) <= 3, `${y}: ${L.firstRipe(new Date(y, m, d)).days}, was ${days}`);
});
t('a plan of April 28 is 9 days too soon, May 24 is inside, June 12 is 16 days late', () => {
  const l = L.firstRipe(new Date(2027, 0, 6));
  assert.deepEqual([[3, 28], [4, 24], [4, 7], [4, 27], [5, 12]].map(([m, d]) => L.apart(l, new Date(2027, m, d))), [-9, 0, 0, 0, 16]);
});
console.log(JSON.stringify({ passed: n - failed.length, of: n, failed: failed.map(f => f.name), details: failed }));
process.exitCode = failed.length ? 1 : 0;
