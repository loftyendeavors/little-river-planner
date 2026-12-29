// The controller's rules (js/hydrawise.js), without a browser: which zone a station is, a controller's run as a report of a
// watering, and which runs are offered. The controllers and zones here are made up.
const path = require('path');
const REPO = path.resolve(__dirname, '..');
const W = require(path.join(REPO, 'js/waterfeed.js')), H = require(path.join(REPO, 'js/hydrawise.js'));
const results = [], failed = [];
const check = (name, ok, detail) => { results.push(name); if (!ok) failed.push(detail === undefined ? name : { name, detail }); };
process.on('exit', () => console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed })));
process.on('uncaughtException', error => { check('the test ran to its end', false, String(error && error.stack || error).slice(0, 300)); process.exit(1); });

const zones = [{ id: 'z1', gardenId: 'g1', name: 'North zone', beds: ['b1'], rate: 4, controller: 'Barn Clock', station: 1 }, { id: 'z2', gardenId: 'g1', name: 'South zone', beds: [], rate: null, controller: 'Barn clock', station: 2 }, { id: 'z3', gardenId: 'g2', name: 'Hose', beds: [] }];
const status = { controllers: [{ id: 11, name: 'barn clock ', zones: [{ id: 101, relay: 1, name: 'N', running: true, left: 240, next: null, run: 0 }, { id: 102, relay: 2, name: 'S', running: false, left: 0, next: 1800000000, run: 480 }, { id: 103, relay: 3, name: 'Spare', running: false, left: 0, next: null, run: 0 }] }] };
let book = { zones: Object.fromEntries(zones.map(z => [z.id, z])), reports: {} };
const run = (id, relay, start, seconds, extra = {}) => ({ id, c: 11, cn: 'Barn clock', relay, zn: 'x', start, seconds, planned: 0, by: 'schedule', confirmed: true, ...extra });

const rows = H.stations(status, zones);
check('a station is the planner zone that names its controller and number, whatever the capitals', rows.length === 3 && rows[0].zone.id === 'z1' && rows[1].zone.id === 'z2' && rows[2].zone === null, rows.map(x => x.zone && x.zone.id));
check('a station of another controller with the same number is not that zone', H.stations({ controllers: [{ id: 22, name: 'Tunnel clock', zones: [{ id: 201, relay: 1, name: 'T' }] }] }, zones)[0].zone === null && H.pending(book, zones, [run('22:201:x', 1, '2026-07-15T10:00:00.000Z', 600, { cn: 'Tunnel clock' })]).unlinked.length === 1);
check('a zone finds its station, and a zone with no controller finds none', H.stationOf(status, zones[1]).station.id === 102 && H.stationOf(status, zones[2]) === null);
check('what a station is doing is said in a word', H.state(status.controllers[0].zones[0]).word === 'Running' && H.state(status.controllers[0].zones[0]).seconds === 240
  && H.state(status.controllers[0].zones[1]).word === 'Next' && H.state(status.controllers[0].zones[1]).seconds === 480 && H.state(status.controllers[0].zones[2]).word === 'Idle');

const a = run('11:101:1', 1, '2026-07-15T10:00:00.000Z', 600, { planned: 600 });
let r = H.report(zones[0], a, null, 't');
check('a run is a report of a watering: its zone, start, minutes, the controller as its source', r.id === 'hw:11:101:1:t' && r.kind === 'run' && r.zoneId === 'z1' && r.gardenId === 'g1' && r.at === a.start && r.elapsed === 10 && r.planned === 10
  && r.status === 'Completed' && r.source === 'Controller record' && r.controller === 'Barn Clock' && r.station === 1 && r.meter === null && r.entered === '2026-07-15T10:10:00.000Z', r);
check('its gallons are the zone\'s rated flow over its minutes, as an estimate', JSON.stringify(W.water({ chosen: r, reports: [r] })) === JSON.stringify({ gallons: 40, basis: 'Estimated' }));
r = H.report(zones[1], run('11:102:2', 2, '2026-07-15T11:00:00.000Z', 95), null, 't');
check('a zone with no flow gives minutes and unknown gallons, never a guess', r.elapsed === 1.6 && W.water({ chosen: r, reports: [r] }).gallons === null, r);
r = H.report(zones[0], run('11:101:3', 1, '2026-07-15T12:00:00.000Z', 200, { planned: 600, by: 'planner' }), null, 't');
check('a run stopped well short of its planned length is Interrupted', r.status === 'Interrupted' && r.planned === 10 && /started from the planner/.test(r.reference), r);
r = H.report(zones[0], a, { gpm: 2, beds: { b1: 2 } }, 't');
check('a flow worked for its day is stored on it', !!r.flow && r.flow.gpm === 2 && W.water({ chosen: r, reports: [r] }).gallons === 20);

let p = H.pending(book, zones, [a, run('11:103:4', 3, '2026-07-15T09:00:00.000Z', 300), run('11:102:5', 2, '2026-07-15T08:00:00.000Z', 300, { by: 'planner', confirmed: false }), { id: 'bad' }]);
check('runs are sorted: ready, on a station that is no zone yet, and started but never seen running', p.ready.length === 1 && p.ready[0].zone.id === 'z1' && p.unlinked.length === 1 && p.unseen.length === 1, p);
let added = H.add(book, p.ready, null, 'dev1');
check('adding gives one report a run', added.added.length === 1 && Object.keys(added.book.reports).length === 1 && W.groups(added.book, 'run').length === 1);
check('a run already in the plan is not offered again', H.pending(added.book, zones, [a]).ready.length === 0);
const twice = H.add(H.add(book, p.ready, null, 'dev1').book, H.pending(book, zones, [a]).ready, null, 'dev2');
check('two devices that add the same run hold a report each of one watering, counted once', Object.keys(twice.book.reports).length === 2 && (g => g.length === 1 && g[0].reports.length === 2 && g[0].unsettled.length === 0 && !g[0].workConflict && W.water(g[0]).gallons === 40)(W.groups(twice.book, 'run')), W.groups(twice.book, 'run'));
// device A adds the run and takes it back; device B adds the same run and keeps it; then the two books meet
const A = H.add(book, p.ready, null, 'devA').undo, B = H.add(book, p.ready, null, 'devB').book;
const met = { ...A, reports: { ...A.reports, ...B.reports }, voids: { ...A.voids, ...(B.voids || {}) } };
check('a run taken back on one device and kept on another is still a watering once they meet, counted once', (g => g.length === 1 && g[0].reports.length === 1 && g[0].chosen.id === 'hw:11:101:1:devB' && W.water(g[0]).gallons === 40)(W.groups(met, 'run')) && H.pending(met, zones, [a]).ready.length === 0, W.groups(met, 'run').map(g => g.reports.map(x => x.id)));
const back = added.undo;
check('Undo of a run added on its own takes it back, and it stays taken back', H.pending(back, zones, [a]).ready.length === 0 && W.groups(back, 'run').length === 0 && !back.cancelled, back.voids);

const typed = W.run(zones[0], { id: 'hand', at: '2026-07-15T10:03:00.000Z', entered: '2026-07-15T12:00:00.000Z', elapsed: 12, planned: '', meter: '', status: 'Completed', source: 'Grower observation' });
book = W.put(book, 'reports', typed);
added = H.add(book, H.pending(book, zones, [a]).ready, null, 'dev1');
let groups = W.groups(added.book, 'run');
check('a run within five minutes of a watering typed for that zone joins it as a second report, to be reviewed where they differ', groups.length === 1 && groups[0].reports.length === 2 && groups[0].unsettled.length === 1 && W.runSummary(groups).reviews.length === 1, groups.map(g => g.reports.length));
check('Undo of a run that joined a typed watering leaves that watering as it was', (g => g.length === 1 && g[0].reports.length === 1 && g[0].chosen.id === 'hand' && g[0].elapsed === 12)(W.groups(added.undo, 'run')) && !added.undo.cancelled, W.groups(added.undo, 'run').map(g => g.reports.map(x => x.id)));
// two devices: one has the typed watering when it adds the run, the other adds the run first and gets the typed watering by sync
const early = H.add({ ...book, reports: {} }, H.pending({ ...book, reports: {} }, zones, [a]).ready, null, 'dev2').book;
check('a run is the same report on a device that has the typed watering and on one that has not', JSON.stringify({ ...early.reports['hw:11:101:1:dev2'], id: '' }) === JSON.stringify({ ...added.book.reports['hw:11:101:1:dev1'], id: '' }));
for (const [name, met] of [['the first device\'s copy standing', { ...early, reports: { ...early.reports, hand: typed } }], ['the second\'s', { ...added.book, reports: { ...added.book.reports, ...early.reports } }]]) {
  groups = W.groups(met, 'run');
  check('once the two books meet the watering is one, counted once (' + name + ')', groups.length === 1 && groups[0].reports.some(x => x.id === 'hand') && groups[0].reports.filter(x => x.id.startsWith('hw:11:101:1:')).length >= 1 && W.runSummary(groups).reviews.length === 1, groups.map(g => [g.id, g.reports.map(x => x.id)]));
}
const kept = { ...added.book, cancelled: { [typed.job]: true } };
check('a typed watering taken back no longer takes the run with it: the run stands as a watering of its own', (g => g.length === 1 && g[0].reports.length === 1 && g[0].chosen.id === 'hw:11:101:1:dev1')(W.groups(kept, 'run')));
// a typed watering taken back writes cancelled[its job] (js/waterview.js report()); a controller's run that starts on the same minute has a job of its own
const seven = run('11:101:7', 1, '2026-07-15T11:00:00.000Z', 600, { planned: 600 });
const typedAt7 = W.run(zones[0], { id: 'hand7', at: '2026-07-15T11:00:00.000Z', entered: '2026-07-15T11:20:00.000Z', elapsed: 10, planned: '', meter: '', status: 'Completed', source: 'Grower observation' });
const takeBack = (b, row) => { const next = W.put(b, 'reports', row); return { ...next, voids: { ...next.voids, [row.id]: true }, ...(W.groups(b, 'run').some(g => g.id === row.job) ? {} : { cancelled: { ...next.cancelled, [row.job]: true } }) }; };
const plain = { zones: book.zones, reports: {} }, undone7 = takeBack(plain, typedAt7);
const after7 = H.add(undone7, H.pending(undone7, zones, [seven]).ready, null, 'dev1').book;
check('one device: a typed 07:00 watering taken back, then the 07:00:00 run added, is one watering with its gallons', (g => g.length === 1 && g[0].chosen.id === 'hw:11:101:7:dev1' && W.water(g[0]).gallons === 40)(W.groups(after7, 'run')), W.groups(after7, 'run').map(g => [g.id, g.reports.map(x => x.id)]));
// device A types the 07:00 watering, its Undo built then (a new watering: cancelled[its job]); device B adds the run of 07:00:00; the books meet
// (one watering, joined); then A presses Undo
const devA = W.put(plain, 'reports', typedAt7), devB = H.add(plain, H.pending(plain, zones, [seven]).ready, null, 'devB').book;
const meet = (x, y) => ({ ...x, reports: { ...x.reports, ...y.reports }, voids: { ...(x.voids || {}), ...(y.voids || {}) }, cancelled: { ...(x.cancelled || {}), ...(y.cancelled || {}) } });
const joined7 = meet(devA, devB), undoneA = meet(takeBack(plain, typedAt7), devB);
check('two devices: a typed 07:00 watering joined by the 07:00:00 run, then taken back on one device, leaves the run a watering with its gallons, on both', W.groups(joined7, 'run').length === 1 && W.groups(joined7, 'run')[0].reports.length === 2
  && (g => g.length === 1 && g[0].reports.length === 1 && g[0].chosen.id === 'hw:11:101:7:devB' && W.water(g[0]).gallons === 40)(W.groups(undoneA, 'run')) && H.pending(undoneA, zones, [seven]).ready.length === 0, W.groups(undoneA, 'run').map(g => [g.id, g.reports.map(x => x.id)]));
const apart = { ...added.book, review: { 'hw:11:101:1:dev1': 'separate' } };
check('a run the grower sets apart from the typed watering stays apart', W.groups(apart, 'run').length === 2);
const two = W.put(book, 'reports', W.run(zones[0], { id: 'hand2', at: '2026-07-15T09:58:00.000Z', entered: '2026-07-15T12:01:00.000Z', elapsed: 9, planned: '', meter: '', status: 'Completed', source: 'Grower observation' }));
groups = W.groups(H.add(two, H.pending(two, zones, [a]).ready, null, 'dev1').book, 'run');
check('of two typed waterings near it, a run joins the nearer', groups.length === 2 && groups.find(g => g.chosen.id === 'hand2' || g.reports.some(x => x.id === 'hand2')).reports.length === 2 && groups.find(g => g.reports.some(x => x.id === 'hand')).reports.length === 1, groups.map(g => g.reports.map(x => x.id)));
const pair = H.add(book, H.pending(book, zones, [run('11:101:e', 1, '2026-07-15T10:00:00.000Z', 180), run('11:101:f', 1, '2026-07-15T10:06:00.000Z', 540)]).ready, null, 'dev1').book;
groups = W.groups(pair, 'run');
check('two runs near one typed watering: it takes the nearer alone, and the other is a watering of its own, with its gallons', groups.length === 2 && groups.find(g => g.reports.some(x => x.id === 'hand')).reports.map(x => x.id).sort().join() === 'hand,hw:11:101:e:dev1' && (g => g.reports.length === 1 && W.water(g).gallons === 36)(groups.find(g => g.chosen.id === 'hw:11:101:f:dev1')), groups.map(g => g.reports.map(x => x.id)));
check('a run the grower set apart takes no place by the typed watering: the other run near it joins instead', (g => g.length === 2 && g.find(x => x.reports.some(y => y.id === 'hand')).reports.map(y => y.id).sort().join() === 'hand,hw:11:101:f:dev1')(W.groups({ ...pair, review: { 'hw:11:101:e:dev1': 'separate' } }, 'run')));
const tie = H.add(book, H.pending(book, zones, [run('11:101:h', 1, '2026-07-15T10:01:00.000Z', 60), run('11:101:g', 1, '2026-07-15T10:05:00.000Z', 60)]).ready, null, 'dev1').book;
check('of two runs as near as each other, the same one is taken on every device', W.groups(tie, 'run').find(g => g.reports.some(x => x.id === 'hand')).reports.map(x => x.id).sort().join() === 'hand,hw:11:101:h:dev1' && W.groups({ ...tie, reports: Object.fromEntries(Object.entries(tie.reports).reverse()) }, 'run').find(g => g.reports.some(x => x.id === 'hand')).reports.length === 2);
const other = W.put({ ...book, reports: {} }, 'reports', { ...typed, id: 'hand3', zoneId: 'z2', job: JSON.stringify(['z2', typed.at]) });
check('a watering typed for another zone at that time is not joined', W.groups(H.add(other, H.pending(other, zones, [a]).ready, null, 'dev1').book, 'run').length === 2);
added = H.add(book, H.pending(book, zones, [run('11:101:9', 1, '2026-07-15T10:30:00.000Z', 600)]).ready, null, 'dev1');
check('a run half an hour later is a watering of its own', W.groups(added.book, 'run').length === 2);

// two devices each linked the same station to a different zone before they met
const both = [...zones.slice(0, 2), { ...zones[2], controller: 'barn clock', station: 1 }];
check('a station two zones name is neither: its row says which two, and its runs wait', H.zoneOf(both, 'Barn clock', 1) === null && H.stations(status, both)[0].clash.map(z => z.id).join() === 'z1,z3' && H.stations(status, both)[1].clash === null
  && (p => p.ready.length === 0 && p.unlinked.length === 1)(H.pending({ reports: {} }, both, [a])), H.stations(status, both)[0]);
check('and neither zone can be started from its garden', H.stationOf(status, both[0], both) === null && H.stationOf(status, both[2], both) === null && H.stationOf(status, both[1], both).station.id === 102);
const M = require(path.join(REPO, 'js/merge.js'));
check('a report is taken whole when two devices meet, its flow with it: gallons and bed shares are never joined from two', M.WHOLE.has('lrfNext.waterFeed.reports.*') && M.WHOLE.has('lrfNext.waterFeed.reports.*.flow') && M.WHOLE.has('lrfNext.waterFeed.zones.*'));
const now = Date.UTC(2026, 6, 15);
check('a command to run carries seconds', JSON.stringify(H.command('run', { id: 11 }, { id: 101 }, '12.5')) === JSON.stringify({ action: 'run', controller: 11, zone: 101, seconds: 750 }));
check('a suspension carries the day it ends', H.command('suspend', { id: 11 }, { id: 101 }, 3, now).until === now / 1000 + 3 * 86400 && H.command('suspendall', { id: 11 }, null, 1, now).zone === undefined);
const refused = fn => { try { fn(); return false; } catch (_) { return true; } };
check('minutes and days out of range are refused in a sentence', refused(() => H.command('run', { id: 11 }, { id: 101 }, 0.5)) && refused(() => H.command('run', { id: 11 }, { id: 101 }, 300)) && refused(() => H.command('suspend', { id: 11 }, { id: 101 }, 0)) && refused(() => H.command('run', { id: 11 }, { id: 101 }, '')));

// with a part of the farm left out, a zone of it does not show: here every zone of garden g2
const inHouse = [{ ...zones[0] }, { ...zones[1], gardenId: 'g2' }, { ...zones[2], controller: 'House clock', station: 1, gardenId: 'g2' }], shown = z => z.gardenId !== 'g2';
const two2 = { ...status, controllers: [{ ...status.controllers[0], waiting: [{ zone: 102 }, { relay: 1 }, { text: 'the whole clock' }] }, { id: 33, name: 'House clock', zones: [{ id: 301, relay: 1, name: 'H' }] }] };
const listed = H.seen(two2, inHouse, shown);
check('a clock lists its stations but those of a part left out, says how many those are, and holds back the changes waiting for them', listed.controllers.length === 1 && listed.controllers[0].zones.map(s => s.relay).join() === '1,3'
  && listed.controllers[0].leftOut === 1 && listed.controllers[0].waiting.map(w => w.relay || w.text).join() === '1,the whole clock', listed);
check('a clock left with no zone goes, read or not, and one with a station no zone names stays', H.seen({ controllers: [{ id: 33, name: 'House clock', zones: [] }] }, inHouse, shown).controllers.length === 0
  && H.seen({ controllers: [{ id: 33, name: 'House clock', zones: [{ id: 301, relay: 1 }, { id: 302, relay: 2 }] }] }, inHouse, shown).controllers[0].zones.map(s => s.id).join() === '302');
check('the runs of a station left out are not offered, and with every zone shown the status is the very one', H.seenRuns([run('s:1', 1, a.start, 60), run('s:2', 2, a.start, 60), run('s:3', 3, a.start, 60)], inHouse, shown).map(r => r.relay).join() === '1,3'
  && H.seen(two2, inHouse, () => true) === two2);
