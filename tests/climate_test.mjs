import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../js/climate.js';

/* A made-up log in the controller's own columns. One reading every two minutes. */
const HEAD = 'createdAt,time,stage,alarm,ct1,ct2,ct3,hum,sp1,sp2,sp3,v1p,v2p,v3p,v4p,c1,c2,c3,c4,h1,h2,t1,t2,ll,dli,h1t,h2t,h3';
const two = n => String(n).padStart(2, '0');
function log(day, shape, lag = 0) {
  const lines = [];
  for (let minute = 0; minute < 1440; minute += 2) {
    const r = shape(minute), clock = (minute + lag + 1440) % 1440;
    lines.push([`${day} ${two(Math.floor(minute / 60))}:${two(minute % 60)}`, `${Math.floor(clock / 60)}:${two(clock % 60)}`, r.stage, r.alarm || '', r.temp, r.temp, 254, r.hum, r.set, 60, 255, '', '', r.vent || 0, 0, r.cool ? 1 : 0, 0, 0, 0, r.heat ? 1 : 0, 0, 0, 0, 7, r.light, 55, 60, ''].join(','));
  }
  return lines;
}
const stageAt = minute => minute < 360 ? 'NITE' : minute < 480 ? 'DIF' : minute < 1020 ? 'DAY' : 'NITE';
const plain = minute => { const stage = stageAt(minute); return { stage, temp: stage === 'DAY' ? 76 : 60, hum: stage === 'DAY' ? 60 : 92, set: stage === 'DAY' ? 74 : 65, heat: stage !== 'DAY', cool: stage === 'DAY' && minute >= 720 && minute < 840, vent: stage === 'DAY' ? 25 : 0, light: Math.round(Math.min(minute, 1020) * 1.2) }; };
const text = [HEAD, ...log('05/04/2027', plain)].join('\n');

test('air: the pull on a leaf and the dew point agree with the tables', () => {
  assert.equal(C.vpd(54, 72), 0.4);
  assert.equal(C.vpd(77, 60), 1.27);
  assert.equal(C.dewPoint(70, 50), 50.5);
  assert.equal(C.dewPoint(60, 100), 60);
  for (const bad of [[null, 50], [70, 0], [70, 101], [NaN, 50]]) { assert.equal(C.vpd(...bad), null); assert.equal(C.dewPoint(...bad), null); }
});

test('a log is read as written: no sensor is no figure, and what is not a log is refused', () => {
  const rows = C.readLog(text);
  assert.equal(rows.length, 720);
  assert.deepEqual([rows[0].temp, rows[0].hum, rows[0].set, rows[0].stage, rows[0].heat, rows[0].cool], [60, 92, 65, 'NITE', true, false]);
  assert.equal(rows[719].light, 12.24);
  const odd = C.readLog([HEAD, '05/04/2027 00:00,0:00,NITE,,254,254,254,0,255,60,255,,,0,0,0,0,0,0,0,0,0,0,,,55,60,', '05/04/2027 00:00,0:00,NITE,,61,61,254,70,60,60,255,,,0,0,0,0,0,0,0,0,0,0,,,55,60,', 'not a date,,,,,'].join('\r\n'));
  assert.equal(odd.length, 1);
  assert.deepEqual([odd[0].temp, odd[0].hum, odd[0].set, odd[0].light], [null, null, null, null]);
  for (const bad of ['', 'a,b,c\n1,2,3', HEAD, 42]) assert.throws(() => C.readLog(bad));
  assert.equal(C.readLog(text, { offsetMinutes: -300 })[0].time, C.readLog(text)[0].time - 300 * 60000);
});

test('a day: its averages weigh every minute, night is NITE and DIF together, and its totals are hours', () => {
  const [day] = C.days(C.readLog(text));
  assert.deepEqual([day.date, day.hours, day.complete], ['2027-05-04', 24, true]);
  assert.deepEqual([day.day, day.night, day.spread, day.low, day.high], [76, 60, 16, 60, 76]);
  assert.equal(day.mean, 66);                                  // 9 hours at 76 and 15 at 60
  assert.deepEqual([day.humidHours, day.wetHours], [15, 15]);
  assert.equal(day.vpd, C.vpd(76, 60));
  assert.deepEqual([day.heatHours, day.coolHours, day.vent, day.light], [15, 2, 25, 12.24]);
  assert.deepEqual(day.set, { DIF: 65, DAY: 74, NITE: 65 });
  assert.deepEqual(day.stageHours, { DIF: 2, DAY: 9, NITE: 13 });
  assert.equal(day.drift, 0);
});

test('a controller that was offline is not counted as holding its last reading, and a short day is not complete', () => {
  const lines = log('05/04/2027', plain).filter((_, i) => i < 180 || i >= 540);   // 06:00 to 18:00 missing
  const [day] = C.days(C.readLog([HEAD, ...lines].join('\n')));
  assert.equal(day.complete, false);
  assert.ok(day.hours > 12 && day.hours < 12.3, String(day.hours));
  assert.equal(C.week([day]), null);
});

test('a clock that is fast or slow is measured against the log, across midnight too', () => {
  for (const lag of [39, -27, 86]) assert.equal(C.days(C.readLog([HEAD, ...log('05/04/2027', plain, lag)].join('\n')))[0].drift, lag);
});

test('alarms are hours by name, and a week is the complete days only', () => {
  const cold = minute => ({ ...plain(minute), temp: stageAt(minute) === 'DAY' ? 76 : 53, alarm: minute < 120 ? 'LOW1' : '' });
  const list = C.days(C.readLog([HEAD, ...log('05/04/2027', plain), ...log('05/05/2027', cold), ...log('05/06/2027', plain).slice(0, 100)].join('\n')));
  assert.deepEqual(list.map(d => d.complete), [true, true, false]);
  assert.deepEqual(list[1].alarms, { LOW1: 2 });
  const w = C.week(list);
  assert.deepEqual([w.days, w.from, w.to, w.low, w.high, w.night, w.day], [2, '2027-05-04', '2027-05-05', 53, 76, 56.5, 76]);
  assert.deepEqual([w.wetHours, w.heatHours], [30, 30]);
});

test('a cloudless day: more light and longer in June than in December, the same either side of the equator', () => {
  const june = C.clearSky(41.7, '2027-06-21'), december = C.clearSky(41.7, '2027-12-21');
  assert.ok(june.light > 60 && june.light < 70, String(june.light));
  assert.ok(december.light > 15 && december.light < 22, String(december.light));
  assert.ok(Math.abs(june.dayHours - 15.1) < 0.2 && Math.abs(december.dayHours - 9.0) < 0.2, `${june.dayHours} ${december.dayHours}`);
  assert.ok(Math.abs(C.clearSky(-41.7, '2027-12-21').light - june.light) < 6);   // the sun is nearer in January
  assert.equal(C.clearSky(0, '2027-03-21').dayHours, 12);
  assert.throws(() => C.clearSky(80, '2027-06-21'));
  assert.throws(() => C.clearSky(41.7, 'June'));
});

test('brightness runs from 0 to 1 and says nothing without a reading', () => {
  const clear = C.clearSky(41.7, '2027-05-04').light;
  assert.equal(C.sunniness(clear, 41.7, '2027-05-04'), 1);
  assert.equal(C.sunniness(clear * 0.2, 41.7, '2027-05-04'), 0);
  assert.equal(C.sunniness(clear * 0.55, 41.7, '2027-05-04'), 0.5);
  assert.equal(C.sunniness(null, 41.7, '2027-05-04'), null);
});

test('a cover\'s share of the light is the middle of the days that have both readings', () => {
  assert.equal(C.lightFactor([{ indoor: 14, outdoor: 20 }, { indoor: 6, outdoor: 10 }, { indoor: 21, outdoor: 30 }, { indoor: 9, outdoor: 1 }]), 0.7);
  assert.equal(C.lightFactor([{ indoor: 14, outdoor: 20 }, { indoor: 6, outdoor: 10 }]), null);
  assert.equal(C.lightFactor([{ indoor: 30, outdoor: 20 }, { indoor: 30, outdoor: 20 }, { indoor: 30, outdoor: 20 }]), 1);
});

test('the lean moves a step a week, comes home when the plants are balanced, and stops at three', () => {
  assert.deepEqual([C.lean(0, 'leafy'), C.lean(3, 'leafy'), C.lean(0, 'fruity'), C.lean(-3, 'fruity'), C.lean(2, 'balanced'), C.lean(-1, 'balanced'), C.lean(0, 'balanced')], [1, 3, -1, -3, 1, 0, 0]);
  assert.throws(() => C.lean(0, 'fine'));
  assert.deepEqual([C.balanceFromStem('tomato', 8), C.balanceFromStem('tomato', 11), C.balanceFromStem('tomato', 14), C.balanceFromStem('pepper', 11), C.balanceFromStem('tomato', 0)], ['fruity', 'balanced', 'leafy', null, null]);
});

const held = { difst: '6:00', dayst: '8:00', nitst: '17:00', difsp1: 60, daysp1: 60, nitsp1: 60, h1t: 5, c1t: 3, alarm1l: 55 };

test('tomato nights follow the light inside the published band, and the day is set so cooling starts at its target', () => {
  const dull = C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings: held }), bright = C.advise({ crop: 'tomato', daysIn: 30, sun: 1, settings: held });
  assert.deepEqual([dull.targets.night, dull.targets.day, bright.targets.night, bright.targets.day], [60, 75, 65, 80]);
  assert.deepEqual(dull.set, { daysp1: 72, nitsp1: 65, difsp1: 65 });       // the heater comes on 5 under: 60. Cooling starts 3 over: 75
  assert.deepEqual(bright.set, { daysp1: 77, nitsp1: 70, difsp1: 70 });
  assert.deepEqual(dull.changes.map(c => [c.key, c.from, c.to, c.why]), [['daysp1', 60, 72, 'light'], ['nitsp1', 60, 65, 'light'], ['difsp1', 60, 65, 'light']]);
  assert.equal(dull.targets.mean, 65.6);                                    // 9 hours of day at 75, 15 of night at 60
  assert.ok(dull.sources.every(url => url.startsWith('https://')));
});

test('a lean to fruit raises the day and a lean to leaf lowers it; neither moves the night; the crop\'s limits hold', () => {
  const at = tilt => C.advise({ crop: 'tomato', daysIn: 30, sun: 0.5, lean: tilt, settings: held }).targets;
  assert.deepEqual([-3, -1, 0, 1, 3, 9].map(t => at(t).day), [68.5, 74.5, 77.5, 80.5, 83, 83]);
  assert.deepEqual([-3, 0, 3].map(t => at(t).night), [62.5, 62.5, 62.5]);
  assert.equal(C.advise({ crop: 'pepper', daysIn: 30, sun: 0, lean: -3, settings: held }).targets.day, 63);   // never under the night plus 2
  assert.equal(C.advise({ crop: 'tomato', daysIn: 30, sun: 0.5, lean: 1, settings: held }).changes[0].why, 'balance');
});

test('a planting rooting in is held at one temperature day and night', () => {
  const a = C.advise({ crop: 'pepper', daysIn: 3, sun: 1, lean: 2, settings: held });
  assert.deepEqual([a.settling, a.targets.day, a.targets.night, a.targets.spread], [true, 69, 69, 0]);
  assert.deepEqual(a.set, { daysp1: 74, nitsp1: 74, difsp1: 74 });
  assert.equal(C.advise({ crop: 'pepper', daysIn: 7, sun: 1, settings: held }).settling, false);
});

test('measured nights trim a night set point that is already near, by 3 °F at most, and leave one that is far to the recipe', () => {
  const near = { ...held, nitsp1: 66, difsp1: 66 }, week = night => ({ days: 5, night, low: 58, high: 80, wetHours: 0, drift: 0 });
  const trim = night => C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings: near, measured: week(night) });
  assert.deepEqual([trim(58.5).set.nitsp1, trim(51).set.nitsp1, trim(62).set.nitsp1, trim(59.6).set.nitsp1], [68, 69, 64, 65]);
  assert.equal(trim(58.5).changes.find(c => c.key === 'nitsp1').why, 'trim');
  assert.equal(C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings: held, measured: week(55) }).set.nitsp1, 65);
  assert.equal(C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings: near, measured: { ...week(55), days: 2 } }).set.nitsp1, 65);
});

test('what needs the grower is flagged: a heater at its alarm, cold, heat, wet nights, a wrong clock, no light reading', () => {
  const codes = a => a.flags.map(f => f.code);
  const now = C.advise({ crop: 'tomato', daysIn: 30, sun: 0.5, settings: held });
  assert.deepEqual(codes(now), ['alarm-at-heat-now']);
  assert.deepEqual(now.flags[0], { code: 'alarm-at-heat-now', heatOn: 55, alarm: 55 });
  const high = C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings: { ...held, nitsp1: 70, alarm1l: 59 } });
  assert.deepEqual(high.flags, [{ code: 'alarm-at-heat', heatOn: 60, alarm: 59, suggest: 57 }]);
  const week = { days: 4, night: 61, low: 53, high: 97, wetHours: 9, drift: 39 };
  assert.deepEqual(codes(C.advise({ crop: 'tomato', daysIn: 30, settings: { ...held, alarm1l: 50 }, measured: week })), ['no-light', 'too-cold', 'too-hot', 'humid', 'clock']);
  assert.deepEqual(codes(C.advise({ crop: 'tomato', daysIn: 30, sun: 1, settings: { ...held, alarm1l: 50 }, measured: { ...week, low: 60, high: 88, wetHours: 7, drift: -8 } })), ['vent-late']);
  assert.throws(() => C.advise({ crop: 'lettuce' }));
});
