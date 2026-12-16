/* What a controller can be told (js/housecontrols.js): offsets as temperatures and back, what stops a knob, what may be left off, and what a
 * change sends. usage: node housecontrols_test.cjs [repository] */
'use strict';
const path = require('node:path'), HC = require(path.join(path.resolve(process.argv[2] || path.join(__dirname, '..')), 'js/housecontrols.js'));
const passed = [], failed = [];
const check = (name, ok, got) => (ok ? passed.push(name) : failed.push({ name, got }));
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), got);
const vent = { mode: '5-STEP', st: 3, p1: 7, p2: 15, p3: 25, p4: 50, p5: 99, threshold: 1, openTime: 90, rainOR: 1, wind1OR: 1, wind2OR: 0 };
const set = { h1: { mode: 'AUTO', offset: 2 }, h2: { mode: 'AUTO', offset: 5 }, c1: { mode: 'AUTO', offset: 8 }, c2: { mode: 'OFF', offset: 11 }, c3: { mode: 'OFF', offset: 14 }, c4: { mode: 'OFF', offset: 18 }, vent3: vent, vent4: { ...vent, openTime: 200 }, alarm1l: 55, alarm1h: 98 };
const names = { h1: { as: 'heater', name: 'Main heat' }, c1: { as: 'louvers', name: 'Louvers' } }, guard = { guardF: 34 };
const { things, lost } = HC.things(set, names), by = id => things.find(t => t.id === id);

same('an output in Auto is shown though nobody has named it, one that is off and not named has no switch', [things.map(t => t.name), lost], [['Main heat', 'Heat 2', 'Vents', 'Louvers'], ['c2', 'c3', 'c4']]);
same('an output with nothing joined to it is on no screen', HC.things(set, { ...names, c2: { as: 'none' } }).lost, ['c3', 'c4']);
same('at a set point of 75: heat under 73 and 70, vents from 78, louvers over 83', ['h1', 'h2', 'vent', 'c1'].map(id => HC.startsAt(by(id), set, 75)), [73, 70, 78, 83]);
same('a temperature goes back to the offset it came from', ['h1', 'h2', 'vent', 'c1'].map(id => Object.values(HC.startFields(by(id), set, 75, HC.startsAt(by(id), set, 75), guard))[0]), [2, 5, 3, 8]);
same('heat cannot be asked to wait for less than the freeze guard allows', HC.startFields(by('h1'), set, 38, 20, guard), { offset: 4 });
same('a cooling stage does not pass the next one', HC.startFields(by('c1'), set, 75, 99, guard), { offset: 11 });
same('a vent step does not pass the one after it', [HC.openFields(vent, 'p2', 60), HC.openFields(vent, 'p2', 0)], [{ p2: 25 }, { p2: 7 }]);
check('the one heat that is known to work stays on, though another stage is in Auto', HC.mayOff(by('h1'), set, names) !== '' && HC.mayOff(by('h2'), set, names) === '', null);
check('with both heats known, either may be off', HC.mayOff(by('h1'), set, { ...names, h2: { as: 'heater', name: 'Second heater' } }) === '', null);
check('and the last one in Auto may not', HC.mayOff(by('h1'), { ...set, h2: { mode: 'OFF', offset: 5 } }, { ...names, h2: { as: 'heater', name: 'x' } }) !== '', null);
check('a heater on its own thermostat that comes on first is said', /40°F/.test(HC.clashes(things, { ...set, alarm1l: 33 }, 38, { atF: 40, name: 'Backup heater' }).h1 || ''), null);
check('vents that are fully open only past the hot alarm are said, and not while they are kept closed', !!HC.clashes(things, set, 84, null).vent && !HC.clashes(things, { ...set, vent3: { ...vent, mode: 'OFF' }, vent4: { ...vent, mode: 'OFF' } }, 84, null).vent, HC.clashes(things, set, 84, null));
check('a cold alarm that goes before the heat is said', !!HC.clashes(things, set, 55, null).alarm && !HC.clashes(things, set, 62, null).alarm, null);
same('an output sends its mode and offset together; a vent only what moved', [HC.moved('c1', set.c1, { mode: 'OFF', offset: 8 }), HC.moved('vent3', vent, { ...vent, st: 4 }), HC.moved('alarm1h', 98, 99)], [{ mode: 'OFF', offset: 8 }, { st: 4 }, 99]);
const C = require(path.join(path.resolve(process.argv[2] || path.join(__dirname, '..')), 'js/climate.js'));
const prog = { daysp: 70, nitsp: 62, difsp: 65, dayst: '08:00', nitst: '19:00', difst: '04:00' };
const advise = s => over => ({ ...C.advise({ crop: 'tomato', sun: 1, settings: { h1t: 2, c1t: over, daysp1: prog.daysp, nitsp1: prog.nitsp, difsp1: prog.difsp, ...s } }), sky: 'Bright', crop: 'tomatoes' });
const ideas = HC.suggest({ set, prog, list: things, advise: advise() }), of = (list, t) => list.find(s => s.title === t);
same('a bright day for tomatoes: nights held at 65 and days let up to 80, through the offsets the controller has', [of(ideas, 'Night set point').to, of(ideas, 'Day set point').to], [67, 77]);
same('taken, the same rules have nothing more to say', HC.suggest({ set, prog: { ...prog, daysp: 77, nitsp: 67, difsp: 67 }, list: things, advise: advise({ daysp1: 77, nitsp1: 67, difsp1: 67 }) }), []);
same('a house with no crop and vents kept closed is told nothing', HC.suggest({ set: { ...set, alarm1l: 33, vent3: { ...vent, mode: 'OFF' }, vent4: { ...vent, mode: 'OFF', wind1OR: 0 } }, prog: { daysp: 38, nitsp: 45, difsp: 45 }, list: things, advise: null }).length, 0);
const wide = HC.suggest({ set: { ...set, vent3: { ...vent, st: 6 }, vent4: { ...vent, st: 6 } }, prog: { ...prog, daysp: 75 }, list: things, advise: null })[0];
check('vents fully open only past the hot alarm are given a step that opens them before it', wide.fields.st === 4 && 75 + 5 * wide.fields.st < set.alarm1h, wide);
console.log(JSON.stringify({ passed: passed.length, of: passed.length + failed.length, failed }));
