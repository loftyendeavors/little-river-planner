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
check('a heat known to move nothing is not spoken of as a second one', /only heat/.test(HC.mayOff(by('h1'), { ...set, h2: { mode: 'AUTO', offset: 4 } }, { ...names, h2: { as: 'none' } })), null);
check('with both heats known, either may be off', HC.mayOff(by('h1'), set, { ...names, h2: { as: 'heater', name: 'Second heater' } }) === '', null);
check('and the last one in Auto may not', HC.mayOff(by('h1'), { ...set, h2: { mode: 'OFF', offset: 5 } }, { ...names, h2: { as: 'heater', name: 'x' } }) !== '', null);
check('a heater on its own thermostat that comes on first is said', /40°F/.test(HC.clashes(things, { ...set, alarm1l: 33 }, 38, { atF: 40, name: 'Backup heater' }).h1 || ''), null);
check('vents that are fully open only past the hot alarm are said, and not while they are kept closed', !!HC.clashes(things, set, 84, null).vent && !HC.clashes(things, { ...set, vent3: { ...vent, mode: 'OFF' }, vent4: { ...vent, mode: 'OFF' } }, 84, null).vent, HC.clashes(things, set, 84, null));
check('a cold alarm that goes before the heat is said', !!HC.clashes(things, set, 55, null).alarm && !HC.clashes(things, set, 62, null).alarm, null);
same('an output sends its mode and offset together; a vent only what moved', [HC.moved('c1', set.c1, { mode: 'OFF', offset: 8 }), HC.moved('vent3', vent, { ...vent, st: 4 }), HC.moved('alarm1h', 98, 99)], [{ mode: 'OFF', offset: 8 }, { st: 4 }, 99]);
{
  const start = { id: 'a', gear: { backup: { by: 'own', atF: 40 } }, drives: {} }, at = d => new Date(2026, 11, d, 12).toISOString();
  const one = HC.putThing(start, undefined, 'backup', { atF: 45 }, at(20));
  const two = HC.putThing(start, one, 'backup', { atF: 46 }, at(20)), three = HC.putThing(start, two, 'backup', { atF: 42 }, at(22));
  same('a backup thermostat’s earlier settings are kept, each with the day it was changed, one a day (#1133)', three.gear.backup.was, [{ to: '2026-12-20', atF: 40 }, { to: '2026-12-22', atF: 46 }]);
  const out = HC.putThing(start, one, 'backup', { by: 'none' }, at(22)), back = HC.putThing(start, out, 'backup', { by: 'own' }, at(23));
same('a backup taken out and put back keeps its earlier settings, and the one it was taken out at (#1133)', [out.gear.backup.gone, out.gear.backup.was, back.gear.backup.was],
  [true, [{ to: '2026-12-20', atF: 40 }], [{ to: '2026-12-20', atF: 40 }, { to: '2026-12-23', atF: 45 }]]);
check('a change of its size keeps no earlier setting', HC.putThing(start, undefined, 'backup', { btu: 100000 }, at(20)).gear.backup.was === undefined, null);
}
const C = require(path.join(path.resolve(process.argv[2] || path.join(__dirname, '..')), 'js/climate.js'));
const prog = { daysp: 70, nitsp: 62, difsp: 65, dayst: '08:00', nitst: '19:00', difst: '04:00' };
const advise = s => (over, lean = 0) => ({ ...C.advise({ crop: 'tomato', sun: 1, lean, settings: { h1t: 2, c1t: over, daysp1: prog.daysp, nitsp1: prog.nitsp, difsp1: prog.difsp, ...s } }), sky: 'Bright', crop: 'tomatoes' });
const ideas = HC.suggest({ set, prog, list: things, advise: advise() }), of = (list, t) => list.find(s => s.title === t);
same('a bright day for tomatoes: nights held at 65 and days let up to 75, by the crop guide, through the offsets the controller has', [of(ideas, 'Night set point').to, of(ideas, 'Day set point').to], [67, 72]);
same('taken, the same rules have nothing more to say', HC.suggest({ set, prog: { ...prog, daysp: 72, nitsp: 67, difsp: 67 }, list: things, advise: advise({ daysp1: 72, nitsp1: 67, difsp1: 67 }) }), []);
same('a house with no crop and vents kept closed is told nothing', HC.suggest({ set: { ...set, alarm1l: 33, vent3: { ...vent, mode: 'OFF' }, vent4: { ...vent, mode: 'OFF', wind1OR: 0 } }, prog: { daysp: 38, nitsp: 45, difsp: 45 }, list: things, advise: null }).length, 0);
const wide = HC.suggest({ set: { ...set, vent3: { ...vent, st: 6 }, vent4: { ...vent, st: 6 } }, prog: { ...prog, daysp: 75 }, list: things, advise: null })[0];
check('vents fully open only past the hot alarm are given a step that opens them before it', wide.fields.st === 4 && 75 + 5 * wide.fields.st < set.alarm1h, wide);
const bounds = over => HC.limits(C.recipes.tomato, 2, over), walk = { lean: 1, saw: 'x' }, at = (daysp, lean) => HC.suggest({ set, prog: { ...prog, daysp, nitsp: 67, difsp: 67 }, list: things, advise: advise(), boundsAt: bounds, steer: { lean, speed: 0 }, walk }).filter(q => q.id === 'set').map(q => [q.kind, q.from, q.to]);
same('the walk asks for a step to fruit: it is told apart from the light', at(72, 0), [['steer', 72, 75]]);
same('taken, it stays: the light does not take it back, and it is not asked for again', at(75, 1), []);
check('Autopilot may follow the light and nothing else', HC.suggest({ set: { ...set, vent3: { ...vent, st: 6 } }, prog, list: things, advise: advise(), boundsAt: bounds, walk }).every(q => HC.mayPilot(q) === (q.kind === 'light')), null);
same('and no further than the recipe, in whole degrees though the guide has halves: tomato nights 65 to 69, days 65 to 80, 3 a day', bounds(3), { night: [65, 69], day: [65, 80], pace: 3 });
const aim = (lean, speed, b) => Object.values(HC.aim({ advise: advise(), over: 3, steer: { lean, speed }, bounds: b || bounds(3) }));
same('balance moves the day alone, speed moves day and night together, and neither leaves the bounds', [aim(0, 0), aim(1, 0), aim(-1, 0), aim(0, -2), aim(0, 1), aim(3, 2), aim(0, 0, { night: [60, 64], day: [60, 70] })], [[67, 72], [67, 75], [67, 72], [65, 70], [68, 73], [69, 80], [64, 70]]);
const wrong = [];
for (const [crop, recipe] of Object.entries(C.recipes)) {
  for (const over of [0, 3, 8, 25]) {
    const b = HC.limits(recipe, 2, over), whole = x => Number.isInteger(x);
    for (const sun of [0, 2, 20]) {
      for (const lean of [-3, 0, 3]) {
        for (const speed of [-2, 0, 2]) {
          const a = HC.aim({ advise: (o, l) => C.advise({ crop, sun, lean: l, settings: { h1t: 2, c1t: o, daysp1: 70, nitsp1: 62, difsp1: 65 } }), over, steer: { lean, speed }, bounds: b });
          const inside = a.night >= b.night[0] && a.night <= b.night[1] && a.day >= b.day[0] && a.day <= b.day[1];
          if (![...b.night, ...b.day, a.night, a.day].every(whole) || !inside || a.day < a.night) wrong.push([crop, over, sun, lean, speed, b, a]);
        }
      }
    }
  }
}
same('every crop is held to whole degrees inside its limits, the day never under the night, wherever the cooling starts', wrong.slice(0, 3), []);
const heat = (h1, h2) => ({ ...set, h1: { mode: h1, offset: 2 }, h2: { mode: h2, offset: 4 } }), one = { h1: { as: 'heater' } }, both = { ...one, h2: { as: 'heater' } };
same('heat is not switched off, by any way, unless one known to work a heater stays in Auto', [HC.coldAfter(heat('AUTO', 'AUTO'), heat('OFF', 'AUTO'), one), HC.coldAfter(heat('AUTO', 'OFF'), heat('OFF', 'OFF'), both), HC.coldAfter(heat('AUTO', 'AUTO'), heat('OFF', 'AUTO'), both), HC.coldAfter(heat('AUTO', 'AUTO'), heat('AUTO', 'OFF'), one), HC.coldAfter(heat('OFF', 'AUTO'), heat('OFF', 'AUTO'), one)].map(Boolean), [true, true, false, false, false]);
const h1 = things.find(t => t.id === 'h1');
same('the start of the heat is held to the freeze guard at the lowest set point of the day, not at the one on show', [HC.startFields(h1, set, 65, 20, { guardF: 34, least: 45 }).offset, HC.startFields(h1, set, 65, 20, { guardF: 34, least: 65 }).offset], [11, 31]);
const windy = { ...set, c1: { mode: 'AUTO', offset: 8 }, c3: { mode: 'ON', offset: 14 }, dry: { mode: 'damp' } }, shut = HC.closeUp(windy);
same('closing up takes every vent and cooling output that is not off, named or not, and the drying cycle; never the heat', shut, { vent3: { mode: 'OFF' }, vent4: { mode: 'OFF' }, c1: { mode: 'OFF' }, c3: { mode: 'OFF' }, dry: { mode: 'off' } });
const closed = { ...windy, vent3: { ...vent, mode: 'OFF' }, vent4: { ...vent, mode: 'OFF' }, c1: { mode: 'OFF', offset: 8 }, c3: { mode: 'OFF', offset: 14 }, dry: { mode: 'off' } };
same('a house that is closed up has nothing to close', HC.closeUp(closed), {});
same('opening up puts back what it was, and leaves what has been set since', HC.openUp({ ...closed, c1: { mode: 'AUTO', offset: 8 } }, { vent3: '5-STEP', vent4: 'OFF', c1: 'AUTO', dry: 'damp' }), { vent3: { mode: '5-STEP' }, dry: { mode: 'damp' } });
same('what comes on when, the warmest first, and what is off has no place in it', HC.ladder({ list: things, set: { ...set, c1: { mode: 'OFF', offset: 8 } }, sp: 75, other: { atF: 40, name: 'Backup heater' }, now: 76 }).map(r => r.id + r.at), ['alarm1h98', 'ventfull90', 'vent78', 'now76', 'set75', 'h173', 'h270', 'alarm1l55', 'other40']);
const fan = HC.things({ ...set, c2: { mode: 'AUTO', offset: 11 } }, { ...names, c2: { as: 'exhaust', name: 'Exhaust fan' } }).things, still = { ...set, c1: { mode: 'OFF', offset: 8 }, c2: { mode: 'AUTO', offset: 11 }, vent3: { ...vent, mode: 'OFF' }, vent4: { ...vent, mode: 'OFF' } };
check('a fan in Auto with the louvers and the vents off is said, and not once either can open', !!HC.clashes(fan, still, 75, null).c2 && !HC.clashes(fan, { ...still, c1: set.c1 }, 75, null).c2, null);
check('every terminal takes something that is known, and every output of the controls has a terminal', HC.PORTS.every(p => p.takes.every(k => HC.GEAR[k])) && [...HC.HEAT, ...HC.COOL, ...HC.VENT].every(k => HC.PORTS.some(p => p.key === k)), null);
check('a house whose settings are not all there is not drawn from them', HC.whole({ ...set, alarm1l: 33, alarm1h: 95 }) && !HC.whole({ ...set, alarm1l: 33, alarm1h: 95, c3: undefined }) && !HC.whole(undefined), null);
same('the glass house floor is 50 F even if the service still reports 38, and heat-start controls stop at 50', [HC.heatFloor('glass', { guardF: 38 }), HC.startFields(h1, set, 60, 40, { house: 'glass', guardF: 38, least: 52 }).offset], [50, 2]);
const glassSet = { ...set, h1: { mode: 'AUTO', offset: 2 }, h2: { mode: 'OFF', offset: 4 } };
const glassProg40 = { daysp: 40, nitsp: 40, difsp: 40, dayst: '06:00', nitst: '18:00', difst: '04:00' };
const glassProg52 = { daysp: 60, nitsp: 52, difsp: 56, dayst: '06:00', nitst: '18:00', difst: '04:00' };
check('on Glass GH at 40 F, a non-heat change (vents or cooling) goes through while a partial set-point edit leaving heat under 50 F is refused',
  HC.freezeAfter('glass', glassSet, { ...glassSet, c1: { mode: 'OFF', offset: 8 } }, glassProg40, glassProg40, { guardF: 38 }) === ''
  && HC.freezeAfter('glass', glassSet, glassSet, glassProg40, { ...glassProg40, dayst: '07:00' }, { guardF: 38 }) === ''
  && HC.freezeAfter('glass', glassSet, glassSet, glassProg40, { ...glassProg40, daysp: 60 }, { guardF: 38 }) !== ''
  && HC.freezeAfter('glass', glassSet, glassSet, glassProg52, { ...glassProg52, nitsp: 51 }, { guardF: 38 }) !== ''
  && HC.freezeAfter('glass', glassSet, glassSet, glassProg52, { ...glassProg52, nitsp: 52 }, { guardF: 38 }) === ''
  && HC.freezeAfter('glass', glassSet, { ...glassSet, h2: { mode: 'AUTO', offset: 4 } }, glassProg52, glassProg52, { guardF: 38 }) !== ''
  && HC.freezeAfter('glass', glassSet, glassSet, { daysp: 60 }, { daysp: 62 }, { guardF: 38 }) !== '',
  null);
{
  /* one change for everything that has to move with a start temperature: 74 by day, 71 by night, heat 6 under, louvers 4 over, a vent step every 4, hot alarm at 98 */
  const v = st => ({ ...vent, st }), out = offset => ({ mode: 'OFF', offset }), house = (st, more) => ({ ...set, h1: { mode: 'AUTO', offset: 6 }, h2: out(9), c1: { mode: 'AUTO', offset: 4 }, vent3: v(st), vent4: v(st), alarm1l: 50, ...more });
  const day = { daysp: 74, nitsp: 71, difsp: 71 }, all = { ...names, c2: { as: 'exhaust', name: 'Exhaust fan' } };
  const move = (s, prog, id, stage, wanted, where = 'a') => HC.moveStart({ settings: { set: s, guardF: HC.FLOORS[where] }, prog, list: HC.things(s, all).things, house: where }, id, stage, wanted);
  const after = (s, prog, a) => [Object.fromEntries(Object.entries(s).map(([k, x]) => [k, a.fields[k] === undefined ? x : typeof x === 'object' ? { ...x, ...a.fields[k] } : a.fields[k]])), { ...prog, ...a.fields.prog1 }];
  const at = (a, stage, ...ids) => ids.map(id => a.stages[stage].rungs.find(r => r.id === id)?.at);
  const row = a => [at(a, 'day', 'h1', 'vent', 'ventfull'), at(a, 'nite', 'h1', 'vent'), a.stages.day.clashes.vent || ''], late = full => `Fully open only at ${full}°F. The hot alarm goes first, at 98°F.`;
  same('before: heat 68 and 65, vents 78 and 75, fully open at 94, no clash', row(move(house(4), day, 'vent', 'day', 78)), [[68, 78, 94], [65, 75], '']);
  const grown = house(HC.startFields(by('vent'), house(4), 74, 80, guard).st);
  same('by the vent step alone, vents at 80 are fully open at 104, after the hot alarm', row(move(grown, day, 'vent', 'day', 80)), [[68, 80, 104], [65, 77], late(104)]);
  const up = move(house(4), day, 'vent', 'day', 80), [set80, prog80] = after(house(4), day, up);
  same('vents asked to open at 80 by day: set points up 2 day and night, heat 8 under so that it stays, fully open at 96, no clash', [up.fields, row(up), up.at, up.why], [{ prog1: { daysp: 76, nitsp: 73, difsp: 73 }, h1: { offset: 8 } }, [[68, 80, 96], [65, 77], ''], 80, '']);
  same('and at 83 fully open at 99, and it says that the alarm goes first', row(move(house(4), day, 'vent', 'day', 83)), [[68, 83, 99], [65, 80], late(99)]);
  const night = move(set80, prog80, 'vent', 'nite', 76);
  same('the night’s vents from 77 to 76: heat at night 65 to 64, before dawn with it, and the day as it was', [night.fields, row(night)], [{ prog1: { nitsp: 72, difsp: 72 } }, [[68, 80, 96], [64, 76], '']]);
  same('a before dawn of its own stays when the night moves', move(set80, { ...prog80, difsp: 75 }, 'h1', 'nite', 64).fields, { prog1: { nitsp: 72 } });
  const warm = move(set80, prog80, 'h1', 'day', 69);
  same('heat from 68 to 69 by day: its distance alone, so the night’s goes from 65 to 66', [warm.fields, row(warm)], [{ h1: { offset: 7 } }, [[69, 80, 96], [66, 77], '']]);
  const glass = { daysp: 62, nitsp: 58, difsp: 58 }, held = ['day', 'nite'].map(stage => move(house(4), glass, 'h1', stage, 45, 'glass'));
  same('the glass house stops at heat from 50, asked by day or by night, and says so', held.map(a => [a.fields, a.at, at(a, 'nite', 'h1')[0], /50 °F freeze floor/.test(a.why)]), [[{ h1: { offset: 8 } }, 54, 50, true], [{ prog1: { nitsp: 56, difsp: 56 } }, 50, 50, true]]);
  same('a Heat 2 on by hand counts at the start it goes back to: the glass house’s night stops at 50 for both', [58, 59].map(nitsp => move(house(4, { h1: { mode: 'AUTO', offset: 6 }, h2: { mode: 'ON', offset: 8 } }), { ...glass, nitsp }, 'vent', 'nite', nitsp + 3, 'glass')).map(a => [a.fields, /50 °F/.test(a.why)]), [[{}, true], [{ prog1: { nitsp: 58 } }, false]]);
  const apart = house(6, { h2: { mode: 'AUTO', offset: 9 }, c2: { mode: 'AUTO', offset: 11 } }), two = move(apart, day, 'c1', 'day', 80);
  same('louvers and roof vent that start apart stay as far apart, and both heats stay', [two.fields, at(two, 'day', 'h1', 'h2', 'c1', 'vent')], [{ prog1: { daysp: 76, nitsp: 73, difsp: 73 }, h1: { offset: 8 }, h2: { offset: 11 } }, [68, 65, 80, 82]]);
  same('an alarm moves alone', move(house(4), day, 'alarm1h', 'day', 100).fields, { alarm1h: 100 });
  same('an alarm stops where the greenhouse service would refuse it, and 5 from the other alarm', [['alarm1l', 97], ['alarm1l', 20], ['alarm1h', 140], ['alarm1h', 40]].map(([id, t]) => move(house(4), day, id, 'day', t)).map(a => [a.at, /cold alarm goes|hot alarm goes|5° apart/.exec(a.why)?.[0]]), [[60, 'cold alarm goes'], [32, 'cold alarm goes'], [131, 'hot alarm goes'], [55, '5° apart']]);
  same('a fan is not guessed at, and a thing that is off or not there is in no answer', [['c2', apart], ['c2', house(4)], ['h2', house(4)]].map(([id, s]) => move(s, day, id, 'day', 80)).map(a => [a.fields, / not moved here| off, |nothing by that name/.exec(a.why)?.[0]]), [[{}, ' not moved here'], [{}, ' off, '], [{}, 'nothing by that name']]);
  /* the greenhouse service takes a set point or a heat only while Heat 1 is in Auto, and never sends an output that is on by hand */
  const heats = (h1, h2) => house(4, { h1: { mode: h1, offset: 6 }, h2: { mode: h2, offset: 9 } });
  same('no set point and no heat moves while Heat 1 is on by hand or off, by day or by night, and it says which', [['ON', 'OFF'], ['ON', 'AUTO'], ['OFF', 'AUTO']].flatMap(m => [['day', 80], ['nite', 76]].map(([stage, t]) => move(heats(...m), day, 'vent', stage, t)).map(a => [a.fields, a.at, /^Heat 1 is (on by hand|off)/.exec(a.why)?.[1]])), ['on by hand', 'on by hand', 'off'].flatMap(why => [[{}, 78, why], [{}, 75, why]]));
  same('Heat 2 on by hand holds only the moves that change its own distance; an alarm waits for neither', [['vent', 'day', 80], ['h2', 'day', 66], ['h1', 'day', 69], ['vent', 'nite', 76], ['alarm1h', 'day', 100]].map(([id, stage, t]) => move(heats('AUTO', 'ON'), day, id, stage, t)).map(a => [a.fields, a.why.slice(0, 20)]), [[{}, 'Heat 2 is on by hand'], [{}, 'Heat 2 is on by hand'], [{ h1: { offset: 5 } }, ''], [{ prog1: { nitsp: 72, difsp: 72 } }, ''], [{ alarm1h: 100 }, '']]);
  same('it stops with a heat 31 under the set point, the most the controller holds', [move(house(4, { h1: { mode: 'AUTO', offset: 30 } }), { daysp: 80, nitsp: 80, difsp: 80 }, 'vent', 'day', 88)].map(a => [a.at, a.fields.h1, /more than 31°/.test(a.why)]), [[85, { offset: 31 }, true]]);
  same('one vent off beside one that is not: the vents start by the one that opens', [move(house(4, { vent3: { ...v(9), mode: 'OFF' } }), day, 'vent', 'day', 80)].map(a => [a.at, a.fields.prog1.daysp, at(a, 'day', 'vent', 'ventfull')]), [[80, 76, [80, 96]]]);
  same('it stops at a set point of 90, at heat on the set point, and at a cooling order already broken, and says which', [[house(4), 99], [house(4), 60], [house(4, { c2: { mode: 'AUTO', offset: 3 } }), 80]].map(([s, t]) => move(s, day, 'vent', 'day', t)).map(a => [a.at, /90°F|over the set point|Cool 2/.exec(a.why)?.[0]]), [[94, '90°F'], [72, 'over the set point'], [78, 'Cool 2']]);
  /* Autopilot, by the two ways to the same start temperatures: every distance over the set point grown, and moveStart(). The grower's own limits are kept as set points */
  const own = { night: [68, 70], day: [70, 74] };
  same('the grower’s own Autopilot limits move with the set points, only those that are set, and stay when only the night moves', [move(house(4, { steer: { lean: 1, ...own } }), day, 'vent', 'day', 80).fields.steer, move(house(4, { steer: { night: null, day: own.day } }), day, 'vent', 'day', 80).fields.steer, move(house(4, { steer: own }), day, 'vent', 'nite', 76).fields.steer], [{ night: [70, 72], day: [72, 76] }, { day: [72, 76] }, undefined]);
  const says = (s, prog, crop, sun, lean) => {
    const under = s.h1.offset, first = s.vent3.mode === 'OFF' ? s.c1.offset : s.vent3.st, steer = { lean, speed: 0, ...s.steer };
    const told = (over, l) => ({ ...C.advise({ crop, sun, lean: l, settings: { h1t: under, c1t: over, daysp1: prog.daysp, nitsp1: prog.nitsp, difsp1: prog.difsp } }), sky: '', crop: '' });
    const boundsAt = over => ({ ...HC.limits(C.recipes[crop], under, over), ...s.steer });   // as boundsOf() in js/climateboard.js
    return HC.suggest({ set: s, prog, list: HC.things(s, names).things, advise: told, steer, boundsAt, walk: { lean: 1, saw: '' } }).map(q => [q.kind, q.stage, q.id === 'set' ? q.to + (q.stage === 'day' ? first : -under) : q.to]);   // as temperatures
  };
  const differ = [];
  let pairs = 0;
  for (const crop of Object.keys(C.recipes)) for (const steer of [undefined, own, { night: own.night }, { day: own.day }]) for (const shut of [false, true]) for (const h of [2, 6, 10]) for (const st of [3, 5]) for (const d of [-2, 1, 2, 5]) for (const sun of [0, 0.5, 1]) for (const lean of [-1, 0, 2]) {
    const off = shut ? { mode: 'OFF' } : {}, of = (step, over) => house(4, { h1: { mode: 'AUTO', offset: h }, c1: { mode: 'AUTO', offset: over }, vent3: { ...v(step), ...off }, vent4: { ...v(step), ...off }, alarm1h: 131, ...(steer && { steer }) });
    const s = of(st, st + 1), id = shut ? 'c1' : 'vent', a = move(s, day, id, 'day', day.daysp + st + (shut ? 1 : 0) + d), [x, y] = [says(of(st + d, st + 1 + d), day, crop, sun, lean), says(...after(s, day, a), crop, sun, lean)];
    pairs += 1;
    if (a.why || JSON.stringify(x) !== JSON.stringify(y)) differ.push([crop, steer, shut, h, st, d, sun, lean, x, y, a.why]);
  }
  same(`Autopilot suggests the same temperatures either way, by the recipe’s limits and by the grower’s own (${pairs} pairs)`, [differ.length, differ.slice(0, 2)], [0, []]);
}
console.log(JSON.stringify({ passed: passed.length, of: passed.length + failed.length, failed }));
