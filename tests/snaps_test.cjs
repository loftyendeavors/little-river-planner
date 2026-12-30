'use strict';
// Which snapshots are kept and which go (js/snapshots.js), without a browser: the plans kept before another device's changes
// were taken in are thinned by a rule of their own, apart from the 20 automatic snapshots.
// usage: node snaps_test.cjs <app-dir>
const path = require('path');
const results = [], fail = [];
let finished = false;
process.on('exit', () => { if (!finished) { results.push('FAIL (the test stopped before its end)'); fail.push('(the test stopped before its end)'); } console.log(results.join('\n')); console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail })); });
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`); if (!ok) fail.push(name); };
const S = require(path.join(process.argv[2], 'js/snapshots.js'));
const NOW = Date.UTC(2027, 4, 5, 18, 0, 0), at = minutesAgo => new Date(NOW - minutesAgo * 60000).toISOString();
const newestFirst = list => list.slice().sort((a, b) => (a.at < b.at ? 1 : -1));
// a day of two devices: 40 take-ins, one every 7 minutes, the last a minute ago; 25 automatic snapshots over the weeks before; 3 named
const joins = Array.from({ length: 40 }, (_, i) => ({ id: 'j' + i, auto: true, join: true, at: at(1 + 7 * (39 - i)) }));
const autos = Array.from({ length: 25 }, (_, i) => ({ id: 'a' + i, auto: true, at: at(600 + 1440 * i) }));
const named = Array.from({ length: 3 }, (_, i) => ({ id: 'n' + i, auto: false, at: at(50000 + i) }));
const all = newestFirst([...joins, ...autos, ...named]), gone = new Set(S.outgrown(all, NOW).map(s => s.id)), left = all.filter(s => !gone.has(s.id));
check('the plans kept before a taking-in are kept apart from the 20 automatic snapshots: 40 of them push none of the 20 out, and a named one never goes',
  left.filter(s => s.auto && !s.join).length === S.KEEP_AUTO && autos.slice(0, 20).every(s => !gone.has(s.id)) && named.every(s => !gone.has(s.id)), [left.filter(s => s.auto && !s.join).length]);
const keptJoins = left.filter(s => s.join).map(s => s.id), hours = new Set(joins.map(s => s.at.slice(0, 13)));
check('of the plans kept before a taking-in, the newest 5 stay, and the first of each hour of the last day', joins.slice(-S.KEEP_JOIN).every(s => keptJoins.includes(s.id)) && [...hours].every(h => keptJoins.includes(joins.find(s => s.at.slice(0, 13) === h).id)) && keptJoins.length <= S.KEEP_JOIN + hours.size, [keptJoins, hours.size]);
check('after 40 take-ins the plan before the first is still listed', keptJoins.includes('j0'), keptJoins);
const old = newestFirst([...joins.map(s => ({ ...s, at: new Date(Date.parse(s.at) - 3 * 86400000).toISOString() }))]), stay = old.filter(s => !new Set(S.outgrown(old, NOW).map(x => x.id)).has(s.id));
check('three days on, only the newest 5 of them are left', stay.length === S.KEEP_JOIN && stay.every((s, i) => s.id === old[i].id), stay.map(s => s.id));
{ // a farm that saves itself: the start of each of 60 days, a take-in or an hour's start every half hour for four days, and 25 plans from before a whole plan was replaced
  const days = Array.from({ length: 60 }, (_, i) => ({ id: 'd' + i, auto: true, season: true, why: 'day:x' + i, at: at(300 + 1440 * i) })), half = Array.from({ length: 192 }, (_, i) => ({ id: 'h' + i, auto: true, join: true, season: true, at: at(5 + 30 * i) }));
  const whole = Array.from({ length: 25 }, (_, i) => ({ id: 'w' + i, auto: true, why: '', season: true, at: at(20 + i) })), old = { id: 'old', auto: true, season: true, why: 'day:old', at: at(1440 * 401) };
  const list = newestFirst([...days, ...half, ...whole, ...named, old]), went = new Set(S.outgrown(list, NOW).map(s => s.id)), hour = s => s.at.slice(0, 13), stay = half.filter(s => !went.has(s.id));
  check('on a farm that saves itself the start of every day stays all season, whatever else is kept', days.every(s => !went.has(s.id)) && went.has('old') && named.every(s => !went.has(s.id)) && whole.filter(s => !went.has(s.id)).length === S.KEEP_AUTO, [went.size]);
  check('and so does each hour of the last two days, and no older one', new Set(stay.map(hour)).size === 48 && stay.every(s => s.at >= at(48 * 60)), [new Set(stay.map(hour)).size, stay.length]);
  const plainly = list.map(({ season, ...s }) => s), left = days.concat(whole, old).filter(s => !new Set(S.outgrown(plainly, NOW).map(x => x.id)).has(s.id));
  check('the same versions on any other farm are thinned as before', left.length === S.KEEP_AUTO && plainly.filter(s => s.join && !new Set(S.outgrown(plainly, NOW).map(x => x.id)).has(s.id)).length <= S.KEEP_JOIN + 25, left.length);
  // the browser signs out, or into a farm at the root address, and goes on keeping versions there
  const later = Array.from({ length: 30 }, (_, i) => ({ id: 'r' + i, auto: true, why: 'day:r' + i, at: at(i + 1) })), mixed = newestFirst([...list, ...later]), out = new Set(S.outgrown(mixed, NOW).map(s => s.id));
  check('versions of a season stay when the browser is signed in elsewhere, and there the newest 20 stay as ever', days.every(s => !out.has(s.id)) && stay.every(s => !out.has(s.id)) && later.filter(s => !out.has(s.id)).map(s => s.id).join() === later.slice(0, S.KEEP_AUTO).map(s => s.id).join(), [out.size]);
}
// #404: snapshots stay scoped to the sync slot that took them, and partial snapshots never upload
const farmA = 'https://sync.example', friendB = 'https://sync.example/f/friend-b';
check('a named whole snapshot taken for this farm uploads to this farm only',
  S.canUpload({ id: 'n1', auto: false, cloud: false, key: 'abc123', space: farmA }, farmA) === true &&
  S.canUpload({ id: 'n1', auto: false, cloud: false, key: 'abc123', space: farmA }, friendB) === false);
check('a snapshot taken offline with no sync space or legacy untagged never uploads into another farm',
  S.canUpload({ id: 'n2', auto: false, cloud: false, key: 'abc123', space: '' }, friendB) === false &&
  S.canUpload({ id: 'n3', auto: false, cloud: false, key: 'abc123' }, friendB) === false &&
  S.canUpload({ id: 'n4', auto: false, cloud: false, key: 'abc123', space: farmA }, '') === false);
check('a partial snapshot never uploads even to the same farm, and auto or already-uploaded ones do not either',
  S.canUpload({ id: 'p1', auto: false, cloud: false, key: 'partial:abc123', space: farmA }, farmA) === false &&
  S.canUpload({ id: 'a1', auto: true, cloud: false, key: 'abc123', space: farmA }, farmA) === false &&
  S.canUpload({ id: 'c1', auto: false, cloud: true, key: 'abc123', space: farmA }, farmA) === false);
finished = true;
