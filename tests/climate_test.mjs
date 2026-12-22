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
    lines.push([`${day} ${two(Math.floor(minute / 60))}:${two(minute % 60)}`, `${Math.floor(clock / 60)}:${two(clock % 60)}`, r.stage, r.alarm || '', r.temp, r.temp, 254, r.hum, r.set, 60, 255, '', '', r.vent || 0, 0, r.cool ? 1 : 0, 0, 0, 0, r.heat ? 1 : 0, 0, 0, 0, r.flux ?? '', r.light ?? '', 55, 60, ''].join(','));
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
  const blank = '05/04/2027 00:00,0:00,NITE,,254,254,254,0,255,60,255,,,0,0,0,0,0,0,0,0,0,0,,,55,60,', again = '05/04/2027 00:00,0:00,NITE,,61,61,254,70,60,60,255,,,0,0,0,0,0,0,0,0,0,0,,,55,60,';
  const odd = C.readLog([HEAD, blank, blank, again, 'not a date,,,,,'].join('\r\n'));
  assert.equal(odd.length, 2);                                 // a line that repeats whole is dropped; an hour that repeats when the clocks go back is kept
  assert.deepEqual([odd[0].temp, odd[0].hum, odd[0].set, odd[0].light], [null, null, null, null]);
  assert.deepEqual([odd[1].temp, odd[1].hum, odd[1].set], [61, 70, 60]);
  // dates are month/day/year: a log that writes the day first is refused whole, not misfiled
  assert.throws(() => C.readLog([HEAD, again, again.replace('05/04/2027', '25/04/2027')].join('\n')), /month\/day\/year/);
  // no light sensor is an empty column; 254 and 255 there are light like any other
  const lit = C.readLog([HEAD, again.replace(',0,0,,,55,60,', ',0,0,254,1200,55,60,'), again.replace('00:00,0:00', '00:02,0:02')].join('\n'));
  assert.deepEqual(lit.map(r => [r.flux, r.light]), [[254, 12], [null, null]]);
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
  const june = C.clearSky(45, '2027-06-21'), december = C.clearSky(45, '2027-12-21');
  assert.ok(june.light > 60 && june.light < 70, String(june.light));
  assert.ok(december.light > 12 && december.light < 20, String(december.light));
  assert.ok(Math.abs(june.dayHours - 15.6) < 0.2 && Math.abs(december.dayHours - 8.7) < 0.2, `${june.dayHours} ${december.dayHours}`);
  assert.ok(Math.abs(C.clearSky(-45, '2027-12-21').light - june.light) < 6);   // the sun is nearer in January
  assert.equal(C.clearSky(0, '2027-03-21').dayHours, 12);
  assert.throws(() => C.clearSky(80, '2027-06-21'));
  assert.throws(() => C.clearSky(45, 'June'));
});

test('brightness runs from 0 to 1 and says nothing without a reading', () => {
  const clear = C.clearSky(45, '2027-05-04').light;
  assert.equal(C.sunniness(clear, 45, '2027-05-04'), 1);
  assert.equal(C.sunniness(clear * 0.2, 45, '2027-05-04'), 0);
  assert.equal(C.sunniness(clear * 0.55, 45, '2027-05-04'), 0.5);
  assert.equal(C.sunniness(null, 45, '2027-05-04'), null);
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

test('tomato nights follow the light inside the published band, and day carries heat-to and vent-at targets without falling under the day floor', () => {
  const dull = C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings: held }), bright = C.advise({ crop: 'tomato', daysIn: 30, sun: 1, settings: held });
  assert.deepEqual([dull.targets.night, dull.targets.dayHeat, dull.targets.day, bright.targets.night, bright.targets.dayHeat, bright.targets.day], [62.5, 66, 70, 64.5, 70, 75]);
  assert.deepEqual([dull.targets.nightBand, dull.targets.mean24, dull.targets.dayAir], [[62, 63], [64, 65], [66, 70]]);
  assert.deepEqual([bright.targets.nightBand, bright.targets.mean24, bright.targets.dayAir], [[64, 65], [72, 75], [75, 80]]);
  // with h1t 5, c1t 3 (8 °F deadband > 4 °F dull day band), daysp1 holds 66 °F heat-to and flags day-band at 74 vs 70 vent
  assert.deepEqual(dull.set, { daysp1: 71, nitsp1: 68, difsp1: 68 });
  assert.deepEqual(dull.starts, { day: { heat: 66, cool: 74 }, night: { heat: 63, cool: 71 } });
  assert.deepEqual(dull.flags.find(f => f.code === 'day-band'), { code: 'day-band', low: 66, high: 74, vent: 70 });
  const tight = C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings: { ...held, h1t: 2, c1t: 2 } });
  assert.deepEqual(tight.starts.day, { heat: 66, cool: 70 });               // with 2 °F offsets, day heats to 66 and vents at 70
  assert.equal(tight.flags.some(f => f.code === 'day-band'), false);
  // bright day with 8 °F deadband > 5 °F band (70..75): daysp1 holds 70 °F heat-to and flags day-band
  assert.deepEqual(bright.set, { daysp1: 75, nitsp1: 70, difsp1: 70 });
  assert.deepEqual(bright.starts.day, { heat: 70, cool: 78 });
  assert.deepEqual(bright.flags.find(f => f.code === 'day-band'), { code: 'day-band', low: 70, high: 78, vent: 75 });
  const brightTight = C.advise({ crop: 'tomato', daysIn: 30, sun: 1, settings: { ...held, h1t: 2, c1t: 2 } });
  assert.deepEqual(brightTight.starts.day, { heat: 71, cool: 75 });
  assert.equal(brightTight.flags.some(f => f.code === 'day-band'), false);
  assert.deepEqual(dull.changes.map(c => [c.key, c.from, c.to, c.why]), [['daysp1', 60, 71, 'light'], ['nitsp1', 60, 68, 'light'], ['difsp1', 60, 68, 'light']]);
  assert.equal(dull.targets.mean, 65.3);                                    // 9 hours of day at 70, 15 of night at 62.5
  assert.equal(dull.canSend, false);                                        // opened: false tomato figures cannot send unattended
  assert.ok(dull.sources.every(url => url.startsWith('https://')));
  // across light, lean and offsets, tomato day heat start never drops under dayFloor (64 °F) or dayHeat
  for (const sun of [0, 0.5, 1]) {
    for (const tilt of [-3, 0, 3]) {
      for (const [h1t, c1t] of [[0, 0], [2, 2], [2.4, 3], [5, 3], [8, 4]]) {
        const a = C.advise({ crop: 'tomato', daysIn: 30, sun, lean: tilt, settings: { ...held, h1t, c1t } });
        assert.ok(a.starts.day.heat >= C.recipes.tomato.dayFloor, `sun=${sun} lean=${tilt} h1t=${h1t} heat=${a.starts.day.heat}`);
        if (Number.isInteger(h1t)) {
          assert.ok(a.starts.day.heat >= a.targets.dayHeat, `sun=${sun} lean=${tilt} h1t=${h1t} heat=${a.starts.day.heat} < dayHeat=${a.targets.dayHeat}`);
        }
      }
    }
  }
});

test('a lean to fruit raises the day, to 9 °F at most; a lean to leaf lowers it, never under the published day; neither moves the night', () => {
  const at = (tilt, sun = 0.5) => C.advise({ crop: 'tomato', daysIn: 30, sun, lean: tilt, settings: held });
  assert.deepEqual([-3, -1, 0, 1, 3, 9].map(t => at(t).targets.day), [70, 70, 72.5, 75.5, 81.5, 81.5]);
  assert.deepEqual([-3, -1, 0, 3].map(t => at(t, 1).targets.day), [70, 72, 75, 83]);   // 83 is 2 under the 85 ceiling
  assert.deepEqual([-3, 0, 3].map(t => at(t, 0).targets.day), [70, 70, 79]);          // a dull week has no day to give up
  assert.deepEqual([-3, 0, 3].map(t => at(t).targets.night), [63.5, 63.5, 63.5]);
  assert.deepEqual([-3, 0, 3].map(t => at(t).targets.dayHeat), [68, 68, 68]);
  assert.equal(at(1).changes[0].why, 'balance');
  assert.deepEqual([at(2).levers, at(-2).levers, at(0).levers], [['spread-wider', 'evening-drop', 'drier-air', 'vent-more'], ['day-lower', 'night-hold', 'damper-air', 'vent-less'], []]);
});

test('a crop whose source gives no step is not moved by the lean: what its source steers by is named instead', () => {
  for (const crop of ['pepper', 'cucumber']) {
    const even = C.advise({ crop, daysIn: 30, sun: 0.5, lean: 0, settings: held }), leaning = C.advise({ crop, daysIn: 30, sun: 0.5, lean: 3, settings: held });
    assert.deepEqual(leaning.targets, even.targets);
    assert.deepEqual(leaning.set, even.set);
    assert.deepEqual([leaning.lean, leaning.levers, even.levers], [0, ['fruit-load', 'average'], []]);
  }
  const cuke = C.advise({ crop: 'cucumber', daysIn: 30, sun: 1, settings: held });
  assert.deepEqual([cuke.targets.night, cuke.targets.day], [71, 84]);                 // the published day stands, though it is within 2 of the ceiling
  assert.equal(C.advise({ crop: 'cucumber', daysIn: 30, sun: 0, settings: held }).targets.night, 65);
  assert.deepEqual(cuke.set, { daysp1: 81, nitsp1: 76, difsp1: 76 });
  assert.ok(Object.values(C.recipes).every(r => r.sources.length && r.sources.every(url => Object.values(C.SOURCES).includes(url))));
});

test('a planting rooting in: every stage is set so the heater holds the one temperature, and the band the offsets leave above it is flagged', () => {
  const a = C.advise({ crop: 'pepper', daysIn: 3, sun: 1, lean: 2, settings: held });
  assert.deepEqual([a.settling, a.targets.day, a.targets.night, a.targets.spread], [true, 69, 69, 0]);
  assert.deepEqual(a.set, { daysp1: 74, nitsp1: 74, difsp1: 74 });       // the heater comes on 5 under: 69
  assert.deepEqual(a.flags.find(f => f.code === 'settle-band'), { code: 'settle-band', low: 69, high: 77 });   // cooling starts 3 over 74
  const tight = C.advise({ crop: 'pepper', daysIn: 3, sun: 1, settings: { ...held, h1t: 1, c1t: 2, alarm1l: 50 } });
  assert.deepEqual([tight.set, tight.flags], [{ daysp1: 70, nitsp1: 70, difsp1: 70 }, []]);
  assert.equal(C.advise({ crop: 'pepper', daysIn: 7, sun: 1, settings: held }).settling, false);
  // tomato Ontario 836C ramp: 75 °F for 2 days, then -2 °F/day down to 66 °F, day and night alike
  const tomRamp = [0, 1, 2, 3, 4, 5, 6].map(d => C.advise({ crop: 'tomato', daysIn: d, sun: 1, settings: held }).targets.day);
  assert.deepEqual(tomRamp, [75, 75, 73, 71, 69, 67, 66]);
  assert.deepEqual(C.advise({ crop: 'tomato', daysIn: 2, sun: 1, settings: held }).flags.find(f => f.code === 'settle-band'), { code: 'settle-band', low: 73, high: 81 });
  assert.equal(C.advise({ crop: 'tomato', daysIn: 7, sun: 1, settings: held }).settling, false);
});

test('nights that ran under where the set point should have held them raise it, by 3 °F at most; the same nights give the same advice, and warm nights move nothing', () => {
  const near = { ...held, nitsp1: 66, difsp1: 66 }, week = night => ({ days: 5, night, low: 58, high: 80, wetHours: 0, drift: 0 });
  const trim = (night, settings = near) => C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings, measured: week(night) });
  // set 66 with the heater 5 under should hold 61; dull tomato night 62.5 + 5 gives base set point 68
  assert.deepEqual([trim(58.5).set.nitsp1, trim(51).set.nitsp1, trim(62).set.nitsp1, trim(70).set.nitsp1, trim(60.6).set.nitsp1], [70, 71, 68, 68, 68]);
  assert.equal(trim(58.5).changes.find(c => c.key === 'nitsp1').why, 'trim');
  assert.equal(trim(55, held).set.nitsp1, 68);                             // set 60 held 55, as it should: nothing to mend
  assert.equal(C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings: near, measured: { ...week(55), days: 2 } }).set.nitsp1, 68);
  // a heater that cannot hold the night: the advice does not climb week on week, nor fall back; it is flagged
  const weeks = [66, 68, 69, 75].map(set => trim(55, { ...held, nitsp1: set, difsp1: set }));
  assert.deepEqual(weeks.map(a => a.set.nitsp1), [71, 71, 71, 71]);
  assert.deepEqual(weeks[2].flags.find(f => f.code === 'heater-short'), { code: 'heater-short', night: 55, expected: 64, set: 69 });
  assert.equal(trim(60.6).flags.some(f => f.code === 'heater-short'), false);
});

test('what needs the grower is flagged: a heater at its alarm, cold, heat, wet nights, a wrong clock, no light reading', () => {
  const codes = a => a.flags.map(f => f.code);
  const now = C.advise({ crop: 'tomato', daysIn: 30, sun: 0.5, settings: held });
  assert.deepEqual(codes(now), ['day-band', 'alarm-at-heat-now']);
  assert.deepEqual(now.flags.find(f => f.code === 'alarm-at-heat-now'), { code: 'alarm-at-heat-now', heatOn: 55, alarm: 55 });
  const high = C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings: { ...held, nitsp1: 70, alarm1l: 62 } });
  assert.deepEqual(high.flags, [{ code: 'day-band', low: 66, high: 74, vent: 70 }, { code: 'alarm-at-heat', heatOn: 63, alarm: 62, suggest: 60 }]);
  const week = { days: 4, night: 54, low: 53, high: 97, wetHours: 9, drift: 39 };
  assert.deepEqual(codes(C.advise({ crop: 'tomato', daysIn: 30, settings: { ...held, alarm1l: 50 }, measured: week })), ['no-light', 'day-band', 'too-cold', 'too-hot', 'humid', 'clock']);
  assert.deepEqual(codes(C.advise({ crop: 'tomato', daysIn: 30, sun: 1, settings: { ...held, alarm1l: 50 }, measured: { ...week, night: 61, low: 53, high: 88, wetHours: 7, drift: -8 } })), ['day-band', 'vent-late']);   // one cold reading is not a cold night
  // a house that holds what it was advised is not flagged cold, whatever its lowest reading; a night average under the limit is
  for (const crop of ['tomato', 'pepper', 'cucumber']) {
    const off = crop === 'tomato' ? { ...held, h1t: 2, c1t: 2, alarm1l: 40 } : { ...held, alarm1l: 40 };
    const a = C.advise({ crop, daysIn: 30, sun: 0, settings: off });
    const kept = C.advise({ crop, daysIn: 30, sun: 0, settings: { ...off, nitsp1: a.set.nitsp1 }, measured: { days: 7, night: a.targets.night, low: a.targets.night - 4, high: a.targets.day, wetHours: 0, drift: 0 } });
    assert.deepEqual(codes(kept), [], crop);
  }
  const pepper = high => codes(C.advise({ crop: 'pepper', daysIn: 30, sun: 0, settings: { ...held, alarm1l: 40, nitsp1: 66 }, measured: { days: 7, night: 59, low: 55, high, wetHours: 0, drift: 0 } }));
  assert.deepEqual([pepper(79), pepper(83), pepper(88)], [['too-cold'], ['too-cold', 'vent-late'], ['too-cold', 'too-hot']]);
  const cucumber = high => codes(C.advise({ crop: 'cucumber', daysIn: 30, sun: 0, settings: { ...held, alarm1l: 40, nitsp1: 70 }, measured: { days: 7, night: 66, low: 61, high, wetHours: 0, drift: 0 } }));
  assert.deepEqual([cucumber(84), cucumber(87), cucumber(92)], [[], ['vent-late'], ['too-hot']]);
  assert.throws(() => C.advise({ crop: 'lettuce' }));
});

test('light is added up from the light as it falls, less what the sensor reads in the dark; a log with only a total uses the day\'s largest', () => {
  // dark 7 all night; 407 from 08:00 to 16:00: 400 µmol/m²/s for 8 hours is 11.52 mol. The controller's total says more.
  const shape = minute => ({ ...plain(minute), flux: minute >= 480 && minute < 960 ? 407 : 7, light: 1500 });
  const [day] = C.days(C.readLog([HEAD, ...log('05/04/2027', shape)].join('\n')));
  assert.equal(day.light, 11.52);
  assert.equal(C.days(C.readLog(text))[0].light, 12.24);
  const sparse = log('05/04/2027', shape).filter((_, i) => i % 2 === 0);     // a reading every 4 minutes gives the same day
  assert.equal(C.days(C.readLog([HEAD, ...sparse].join('\n')))[0].light, 11.52);
});

test('a sensor\'s clear day is learned from its own brightest days, and brightness is measured against it', () => {
  const dates = Array.from({ length: 12 }, (_, i) => `2027-12-${two(i + 1)}`);
  const list = dates.map((date, i) => ({ date, light: C.clearSky(45, date).light * (i % 3 ? 0.4 : 0.15) }));   // a shaded sensor: 40% on its clear days
  assert.equal(C.skyShare(list, 45), 0.4);
  assert.equal(C.skyShare(list.slice(0, 9), 45), null);
  const clear = C.clearSky(45, '2027-12-05').light;
  assert.equal(C.sunniness(clear * 0.4, 45, '2027-12-05'), 0.25);          // read against the whole sky, a clear day looks dull
  assert.equal(C.sunniness(clear * 0.4, 45, '2027-12-05', 0.4), 1);
  assert.equal(C.sunniness(clear * 0.4, 45, '2027-12-05', null), 0.25);
});

test('a heater and cooling taking turns are measured: the hours of cooling within 20 minutes of the heater, and how far the house coasts past its set point', () => {
  // every 16 minutes at night: the heater for 4, the house coasts to 67 against a set point of 60, then cooling for 4
  const turn = minute => { const p = plain(minute), at = minute % 16; return p.stage === 'DAY' ? { ...p, cool: false } : { ...p, set: 60, heat: at < 4, cool: at >= 6 && at < 10, temp: at < 4 ? 58 : at < 8 ? 67 : 61, alarm: 'LOW1' }; };
  const calm = minute => ({ ...plain(minute), cool: false });
  const list = C.days(C.readLog([HEAD, ...log('05/04/2027', turn), ...log('05/05/2027', turn), ...log('05/06/2027', turn), ...log('05/07/2027', calm)].join('\n')));
  assert.deepEqual([list[0].fightHours, list[0].overshoot, list[0].alarmHours], [3.7, 7, 15]);
  assert.deepEqual([list[3].fightHours, list[3].overshoot, list[3].alarmHours], [0, null, 0]);
  const w = C.week(list.slice(0, 3)), a = C.advise({ crop: 'tomato', daysIn: 30, sun: 0.5, settings: { ...held, h1t: 0, c1t: 0, alarm1l: 50, dhSp: 70 }, measured: w });
  assert.deepEqual(a.flags.find(f => f.code === 'heat-then-cool'), { code: 'heat-then-cool', hours: 11.1, days: 3, overshoot: 7, cool: 0, suggest: 8, dehumidify: 70 });
  assert.deepEqual(a.flags.find(f => f.code === 'alarm-standing'), { code: 'alarm-standing', name: 'LOW1', hours: 45, days: 3 });
  const quiet = C.advise({ crop: 'tomato', daysIn: 30, sun: 0.5, settings: { ...held, alarm1l: 50 }, measured: C.week(list.slice(3)) });
  assert.equal(quiet.flags.some(f => ['heat-then-cool', 'alarm-standing'].includes(f.code)), false);
});

function row15(md, hour, minute, opts = {}) {
  const temp = opts.temp ?? 60;
  const hum = opts.hum ?? 70;
  const heat = opts.heat ? 1 : 0;
  const cool = opts.cool ? 1 : 0;
  const stage = opts.stage || 'NITE';
  return [
    `${md} ${two(hour)}:${two(minute)}`,
    `${hour}:${two(minute)}`,
    stage, '', temp, temp, 254, hum, 60, 60, 255, '', '', 0, 0,
    cool, 0, 0, 0, heat, 0, 0, 0, '', '', 55, 60, ''
  ].join(',');
}

function dayLines15(md, { repeatHour = null, skipHour = null, shape = () => ({}) } = {}) {
  const lines = [];
  for (let h = 0; h < 24; h++) {
    if (h === skipHour) {
      continue;
    }
    const passes = h === repeatHour ? [0, 1] : [0];
    for (const pass of passes) {
      for (let m = 0; m < 60; m += 15) {
        lines.push(row15(md, h, m, shape(h, m, pass)));
      }
    }
  }
  return lines;
}

test('the day the clocks go back counts both repeated hours in full (100 readings, 25 hours, and both hours of heat)', () => {
  const ny = { timeZone: 'America/New_York' };
  const heatBothHours = (h, m) => ({ heat: h === 1 && (m === 15 || m === 30) });
  // Identical readings across both repeated 1:00 hours stay distinct and count 100 rows, 25 hours, and 1 hour of heat
  const identicalCsv = [HEAD, ...dayLines15('11/01/2026', { repeatHour: 1, shape: heatBothHours })].join('\n');
  const identicalRows = C.readLog(identicalCsv, ny);
  assert.equal(identicalRows.length, 100);
  assert.equal(identicalRows[8].time - identicalRows[4].time, 3600000);
  const [identicalDay] = C.days(identicalRows);
  assert.deepEqual([identicalDay.date, identicalDay.hours, identicalDay.complete, identicalDay.heatHours, identicalDay.drift], ['2026-11-01', 25, true, 1, 0]);
  // Passing plan.settings.timeZone resolves the same 100 rows and 25 hours
  const planRows = C.readLog(identicalCsv, { plan: { settings: { timeZone: 'America/New_York' } } });
  assert.equal(planRows.length, 100);
  assert.deepEqual([C.days(planRows)[0].date, C.days(planRows)[0].hours, C.days(planRows)[0].heatHours], ['2026-11-01', 25, 1]);
  // Distinct temperatures across the two repeated hours are never interleaved and both weigh into the day's average
  const distinctShape = (h, m, pass) => ({
    heat: h === 1 && (m === 15 || m === 30),
    temp: h === 1 ? (pass === 0 ? 50 : 70) : 60
  });
  const distinctCsv = [HEAD, ...dayLines15('11/01/2026', { repeatHour: 1, shape: distinctShape })].join('\n');
  const distinctRows = C.readLog(distinctCsv, ny);
  assert.equal(distinctRows.length, 100);
  assert.deepEqual(distinctRows.slice(4, 12).map(r => r.temp), [50, 50, 50, 50, 70, 70, 70, 70]);
  const [distinctDay] = C.days(distinctRows, { maxGapMinutes: 20 });
  assert.deepEqual([distinctDay.date, distinctDay.hours, distinctDay.heatHours, distinctDay.mean], ['2026-11-01', 25, 1, 60]);
  // Reverse-chronological export produces the same 100 rows and 25 hours
  const reversedCsv = [HEAD, ...dayLines15('11/01/2026', { repeatHour: 1, shape: distinctShape }).reverse()].join('\n');
  const reversedRows = C.readLog(reversedCsv, ny);
  assert.equal(reversedRows.length, 100);
  assert.deepEqual(reversedRows.slice(4, 12).map(r => r.temp), [50, 50, 50, 50, 70, 70, 70, 70]);
  assert.equal(C.days(reversedRows)[0].hours, 25);
  // Two overlapping downloads spanning the fall-back day deduplicate cleanly back to 100 rows
  const nov1Lines = dayLines15('11/01/2026', { repeatHour: 1, shape: heatBothHours });
  const overlapRows = C.readLog([HEAD, ...nov1Lines.slice(0, 20), ...nov1Lines].join('\n'), ny);
  assert.equal(overlapRows.length, 100);
  assert.equal(C.days(overlapRows)[0].hours, 25);
  // Non-US DST fall-back (Europe/Berlin Oct 25, 2026) counts 100 rows, 25 hours, and 1 hour of heat
  const berlinCsv = [HEAD, ...dayLines15('10/25/2026', { repeatHour: 2, shape: (h, m) => ({ heat: h === 2 && (m === 15 || m === 30) }) })].join('\n');
  const berlinRows = C.readLog(berlinCsv, { timeZone: 'Europe/Berlin' });
  assert.equal(berlinRows.length, 100);
  assert.deepEqual([C.days(berlinRows)[0].date, C.days(berlinRows)[0].hours, C.days(berlinRows)[0].heatHours], ['2026-10-25', 25, 1]);
  // Fight-hours window across the fall-back boundary uses real elapsed minutes (15 min counts, 45 min does not)
  const fightCsv = [HEAD, ...dayLines15('11/01/2026', {
    repeatHour: 1,
    shape: (h, m, pass) => ({
      heat: h === 1 && pass === 0 && m === 45,
      cool: h === 1 && pass === 1 && (m === 0 || m === 30)
    })
  })].join('\n');
  assert.equal(C.days(C.readLog(fightCsv, ny))[0].fightHours, 0.3);
});

test('the day the clocks go forward counts 92 readings and 23 hours, and blank limits fall back to defaults', () => {
  const ny = { timeZone: 'America/New_York' };
  const mar14Csv = [HEAD, ...dayLines15('03/14/2027', { skipHour: 2 })].join('\n');
  const mar14Rows = C.readLog(mar14Csv, ny);
  assert.equal(mar14Rows.length, 92);
  assert.equal(mar14Rows[8].time - mar14Rows[7].time, 15 * 60000);
  const [mar14Default] = C.days(mar14Rows);
  const [mar14Gap20] = C.days(mar14Rows, { maxGapMinutes: 20 });
  const [mar14Gap60] = C.days(mar14Rows, { maxGapMinutes: 60 });
  assert.deepEqual([mar14Default.date, mar14Default.hours, mar14Default.complete, mar14Default.drift], ['2027-03-14', 23, true, 0]);
  assert.equal(mar14Gap20.hours, 23);
  assert.equal(mar14Gap60.hours, 23);
  // Non-US spring-forward (Europe/Berlin Mar 28, 2027) counts 92 readings and 23 hours
  const berlinSpringCsv = [HEAD, ...dayLines15('03/28/2027', { skipHour: 2 })].join('\n');
  const berlinSpringRows = C.readLog(berlinSpringCsv, { timeZone: 'Europe/Berlin' });
  assert.equal(berlinSpringRows.length, 92);
  assert.deepEqual([C.days(berlinSpringRows)[0].date, C.days(berlinSpringRows)[0].hours], ['2027-03-28', 23]);
  assert.equal(C.days(berlinSpringRows, { maxGapMinutes: 20 })[0].hours, 23);
  // Multi-day spans across both transitions give 24, 25, 24 and 24, 23, 24
  const fallSpan = C.days(C.readLog([
    HEAD,
    ...dayLines15('10/31/2026'),
    ...dayLines15('11/01/2026', { repeatHour: 1 }),
    ...dayLines15('11/02/2026')
  ].join('\n'), ny));
  assert.deepEqual(fallSpan.map(d => [d.date, d.hours]), [['2026-10-31', 24], ['2026-11-01', 25], ['2026-11-02', 24]]);
  const springSpan = C.days(C.readLog([
    HEAD,
    ...dayLines15('03/13/2027'),
    ...dayLines15('03/14/2027', { skipHour: 2 }),
    ...dayLines15('03/15/2027')
  ].join('\n'), ny));
  assert.deepEqual(springSpan.map(d => [d.date, d.hours]), [['2027-03-13', 24], ['2027-03-14', 23], ['2027-03-15', 24]]);
  // Blank limits in days() and advise() use their defaults instead of coercing to 0
  const [blankDay] = C.days(mar14Rows, { humid: '', wet: '', maxGapMinutes: '' });
  assert.deepEqual([blankDay.hours, blankDay.humidHours, blankDay.wetHours], [23, 0, 0]);
  const calmWeek = { days: 5, night: 64, low: 61, high: 74, wetHours: 1, drift: 0 };
  const blankAdvise = C.advise({ crop: 'tomato', daysIn: 30, sun: 0.5, settings: { ...held, h1t: 2, c1t: 2, alarm1l: 45 }, measured: calmWeek, wetLimit: '' });
  assert.equal(blankAdvise.flags.some(f => f.code === 'humid'), false);
  // Invalid timeZone values are refused clearly; blank timeZone means no zone
  assert.throws(() => C.readLog(mar14Csv, { timeZone: 'Mars/Olympus' }), /IANA time zone/);
  assert.throws(() => C.readLog(mar14Csv, { timeZone: 123 }), /IANA time zone/);
});

test('a log without timeZone stays on wall time so non-US farms are not misread on US clock-change days', () => {
  // Central European farm on 03/14/2027: full 24-hour day including 02:00..02:45, never interleaved with 03:00..03:45
  const euMar14Csv = [HEAD, ...dayLines15('03/14/2027', {
    shape: h => ({
      temp: h === 2 ? 52 : h === 3 ? 68 : 60,
      heat: h === 2
    })
  })].join('\n');
  const unzonedMar14 = C.readLog(euMar14Csv);
  assert.equal(unzonedMar14.length, 96);
  assert.equal(unzonedMar14[0].timeZone, undefined);
  assert.deepEqual(unzonedMar14.slice(8, 16).map(r => r.temp), [52, 52, 52, 52, 68, 68, 68, 68]);
  const [unzonedMar14Day] = C.days(unzonedMar14);
  assert.deepEqual([unzonedMar14Day.date, unzonedMar14Day.hours, unzonedMar14Day.complete, unzonedMar14Day.heatHours, unzonedMar14Day.mean, unzonedMar14Day.drift], ['2027-03-14', 24, true, 1, 60, 0]);
  // Central European farm on 11/01/2026: full 24-hour day with no repeated hour, never stretched past 24 hours
  const euNov1Csv = [HEAD, ...dayLines15('11/01/2026')].join('\n');
  const unzonedNov1 = C.readLog(euNov1Csv);
  assert.equal(unzonedNov1.length, 96);
  const [unzonedNov1Day] = C.days(unzonedNov1);
  assert.deepEqual([unzonedNov1Day.date, unzonedNov1Day.hours, unzonedNov1Day.complete, unzonedNov1Day.drift], ['2026-11-01', 24, true, 0]);
  // Same non-US logs with Europe/Berlin explicitly passed also read 96 readings and 24 hours
  const berlinMar14 = C.readLog(euMar14Csv, { timeZone: 'Europe/Berlin' });
  assert.deepEqual(berlinMar14.slice(8, 16).map(r => r.temp), [52, 52, 52, 52, 68, 68, 68, 68]);
  assert.deepEqual([C.days(berlinMar14)[0].date, C.days(berlinMar14)[0].hours, C.days(berlinMar14)[0].heatHours], ['2027-03-14', 24, 1]);
  const berlinNov1 = C.readLog(euNov1Csv, { timeZone: 'Europe/Berlin' });
  assert.deepEqual([C.days(berlinNov1)[0].date, C.days(berlinNov1)[0].hours], ['2026-11-01', 24]);
});

test('count the actual Heat 1 call from night through DIF and DAY to the minute of sunrise', () => {
  const date = '2026-07-03', zero = Date.parse(date + 'T04:00Z'), rise = zero + 375 * 60000;
  const log = Array.from({ length: 250 }, (_,i) => ({
    createdAt: zero + i*120000, time:'01:23', stage:i<120?'NITE':i<180?'DIF':'DAY', ct1:66, h1:1
  }));
  const day = (rows, sunrise = rise, asOf = zero + 8 * 3600000) => C.sampleDay(rows,date,asOf,'America/New_York',sunrise);
  const r = day(log);
  assert.deepEqual([r.preheatHours,r.earlyHeatHours],[2.25,1.25]);
  assert.equal(day(log.map(x=>({...x,stage:x.stage==='DIF'?'DAY':x.stage}))).preheatHours,2.25);
  assert.equal(day(log,zero+200*60000).preheatHours,0);
  assert.equal(day(log.slice(121)).preheatHours,null);
  assert.equal(day(log.filter((_,i)=>i!==138)).preheatHours,null);
  assert.equal(day(log.map((x,i)=>i===145?{...x,h1:null}:x)).preheatHours,null);
  assert.equal(day(log,rise+86400000).preheatHours,null);
  assert.equal(day(log,rise,rise-1000).preheatHours,null);
  const actual = C.sampleDay(log,date,zero+8*3600000);
  assert.ok(actual.preheatHours>1.1 && actual.preheatHours<1.4);
});

test('a 150 second cadence counts elapsed minutes up to sunrise and longer outages stay unknown', () => {
  const date = '2026-07-03', zero = Date.parse(date + 'T04:00Z'), rise = zero+375*60000;
  const log = Array.from({length:151}, (_,i) => ({createdAt:zero+i*150000,stage:i<96?'NITE':'DAY',h1:1}));
  const read = rows => C.sampleDay(rows,date,rise,'America/New_York',rise);
  const seen = read(log);
  assert.deepEqual([seen.preheatHours,seen.earlyHeatHours],[2.25,1.25]);
  assert.equal(read(log.filter((_,i)=>i!==110)).preheatHours,null);
  assert.equal(read(log.slice(0,-2)).preheatHours,null);
});

test('the repeated hour counts both real passages before sunrise', () => {
  const log = samples.map((x,i)=>({...x,stage:i<30?'NITE':'DAY'}));
  const d = C.sampleDay(log,'2026-11-01',start+8*3600000,'America/New_York',start+7*3600000);
  assert.deepEqual([d.preheatHours,d.earlyHeatHours],[6,5]);
});

test('tomato starting mean clips at both ends and keeps a hundredth for the three-degree threshold', () => {
  assert.deepEqual([null, -1, 3, 5, 28.3, 50].map(C.tomatoMean), [null, null, 64.4, 64.4, 72.79, 75.2]);
  const month = { date: '2026-04-01', sunrise_h: 6.3, heat1_pct: Array(24).fill(50) };
  const days = [3, 3, 5].map(dawnHr => ({ dawnHr, date: '2026-04-02' }));
  assert.equal(C.dawnProfile(days, [month])[0].hours, 4.5);
});

const start = Date.parse('2026-11-01T04:00Z');
const samples = Array.from({length:240}, (_,i) => ({createdAt:start+i*120000,ct1:60,hum:95,h1:1}));
test('two 1 am hours count once each, never bridge a dropped sample or turn a dead probe into zero', () => {
  const read = s => C.sampleDay(s, '2026-11-01', start + 8 * 3600000);
  const wet = read([...samples, samples[0]].reverse());
  assert.deepEqual([wet.observedHours,wet.lmrun,wet.gmwet,wet.h1h], [8,8,8,8]);
  assert.equal(read(samples.filter((_,i)=>i!==119)).lmrun, 4);
  const blind = read(samples.map(x=>({...x,ct1:254,h1:null})));
  assert.deepEqual([blind.mean,blind.gmwet,blind.h1h,blind.gt90], [null,null,null,null]);
  assert.equal(read(samples.map(x=>({...x,ct1:90}))).gt90,0);
  assert.equal(read(samples.slice(0,-2)).leaf,0);
});

const record = Array.from({length:70},(_,i) => {
  const gap = (i * 3) % 10;
  return {house:'a', date:new Date(Date.UTC(2026,0,5+i)).toISOString().slice(0,10), sp:60, omean:60-gap, h1h:gap/2};
});
test('the forward gate beats yesterday on equal dates, withholds ties and ignores later weeks and neighbours', () => {
  const fit = rows => C.climateModel(rows, 'a', 'heat', '2026-03-16');
  const model = fit(record);
  assert.ok(model.usable && model.ahead.every(a => a.beats && a.mae < 0.01));
  const day = {date:'2026-03-16',sp:60,omean:54};
  assert.deepEqual(fit([...record,{...day,house:'a',h1h:24},{...record[2],house:'b',h1h:24}]),model);
  assert.equal(C.climateEstimate(model,'a',day),3);
  assert.equal(C.climateEstimate(model,'b',day),null);
  assert.equal(C.climateEstimate(model,'a',{...day,omean:null}),null);
  assert.equal(C.climateEstimate(model,'a',{...day,omean:20}),null);
  assert.equal(fit(record.map(d=>({...d,h1h:4}))).usable,false);
  // One odd cold day gives a slope, and every steady day after it does better on yesterday alone.
  const steady = fit(record.map((d,i)=>({...d,h1h:i===3?14:4})));
  assert.ok(steady.slope > 0 && steady.usable === false);
  assert.equal(fit(record.filter((_,i)=>i%2===0)).ahead[0].n,0);
  assert.throws(()=>fit([...record,record[0]]));
});

test('a coming day starts from the last whole day, and each day ahead is scored and refused by itself', () => {
  // The same house with its heat creeping up a tenth of an hour a day: an average over the season would sit hours low.
  const creeping = record.map((d,i) => ({...d,h1h:d.h1h+i/10}));
  const wed = '2026-03-18', now = [...creeping,
    {house:'a',date:'2026-03-16',sp:60,omean:54,h1h:10},{house:'a',date:'2026-03-17',sp:60,omean:54,h1h:12}];
  const model = C.climateModel(now,'a','heat',wed);
  const at = (date,omean) => C.climateEstimate(model,'a',{date,sp:60,omean});
  // Tuesday ran 12 h. Wednesday comes 2 °F colder, and this house runs half an hour more for each degree.
  assert.ok(Math.abs(at(wed,52)-13) < 0.05);
  assert.deepEqual([C.climateSkill(model,{date:wed}).days,C.climateSkill(model,{date:'2026-03-24'}).days],[1,7]);
  assert.equal(at('2026-03-25',52),null);
  assert.equal(at('2026-03-17',52),null);
  // This week's odd days move where the estimate starts, never the slope or the score.
  const before = C.climateModel(creeping,'a','heat',wed);
  assert.deepEqual([model.slope,model.ahead],[before.slope,before.ahead]);
  const lost = {...model,ahead:model.ahead.map(a => ({...a,beats:a.days !== 3}))};
  assert.deepEqual(['2026-03-19','2026-03-20','2026-03-21'].map(date => C.climateEstimate(lost,'a',{date,sp:60,omean:54}) === null),[false,true,false]);
});

test('a slope learned from a later week never reaches an earlier score', () => {
  // Nine weeks at half an hour a degree, then a last week the other way round: only that week may lose by it.
  const turned = record.map((d,i) => ({...d,h1h:i < 63 ? d.h1h : 5-d.h1h}));
  const [next] = C.climateModel(turned,'a','heat','2026-03-16').ahead;
  const lost = turned.slice(63).reduce((sum,d,k) => {
    const y = turned[62+k];
    return sum+Math.abs(Math.min(24,Math.max(0,y.h1h+(y.omean-d.omean)/2))-d.h1h);
  },0);
  assert.ok(lost > 5 && Math.abs(next.mae*next.n-lost) < 1e-6);
});

test('weather received by the decision time only, requiring a whole farm day even when the clocks change', () => {
  const hours = Array.from({length:25}, (_,i) => ({ms:start+i*3600000,tempF:i+40,dewF:34,skyPct:75}));
  const input = {house:'b',hours,date:'2026-11-01',received:start,issued:start-60000,asOf:start};
  const result = C.houseWeather(input);
  assert.equal(result.length,1);
  const [d] = result;
  assert.deepEqual([d.lowF,d.omax,d.omean,d.dewF,d.sun,d.mj], [40,64,52,34,0.25,null]);
  assert.deepEqual(C.houseWeather({...input,hours:hours.slice(1)}),[]);
  assert.deepEqual(C.houseWeather({...input,received:start+1}),[]);
  assert.deepEqual(C.houseWeather({...input,issued:start-13*3600000}),[]);
});

test('passive lift needs both heat channels, closed-door records and a separate earlier signature', () => {
  const quiet = {...record[0], h1h:0, night:50, onight:44};
  assert.equal(C.nightEvidence(quiet).passive,null);
  assert.equal(C.nightEvidence({...quiet,h2h:0}).passive,6);
  const list = record.map(({date})=>({...quiet, date, h2h:0}));
  list[0].doors = 1;
  list[0].night = 80;
  const sig = C.nightSignature(list,'a',record[12].date);
  assert.deepEqual([sig.passiveMean,sig.unheated,sig.passiveUpper],[6,11,6]);
  assert.equal(C.nightEvidence({...quiet,heatNight:3}).perHour,2);
});

test('sudden change requires both sensors and unchanged outputs throughout the approach to outside air', () => {
  const series = [70,69,69,68,65,65].map((ct1,i) => ({ house:'a', createdAt:start+120000*i,
    ct1, hum:60+i, outF:54, outRH:80, h1:1, h2:0, c1:0, c2:0, c3:0, c4:0, v3p:20, v4p:0 }));
  const detect = xs => C.doorSwings('a',xs);
  const swings = detect(series);
  assert.equal(swings.length,1);
  assert.deepEqual([swings[0].open,swings[0].delta,swings[0].canSend],[true,-5,false]);
  assert.equal(detect(series.map((r,i)=>({...r,ct1:65+i,hum:65-i})))[0].open,false);
  for (const field of ['h1','c4','v3p','v4p']) {
    const changed = series.map((r,i)=>i===3 ? {...r,[field]:1-r[field]} : r);
    assert.deepEqual(detect(changed),[]);
  }
  assert.deepEqual(detect(series.filter((_,i)=>i!==3)),[]);
  assert.deepEqual(detect(series.map((r,i)=>i ? {...r,v3p:40} : r)),[]);
  assert.deepEqual(detect(series.map(r=>({...r,hum:61}))),[]);
  assert.deepEqual(detect(series.map(r=>({...r,outF:63}))),[]);
  assert.deepEqual(detect(series.map(r=>({...r,v3p:null}))),[]);
  assert.deepEqual(C.doorSwings('b',series),[]);
});

test('unlabelled history, missed changes, false alarms and future confirmations cannot validate a door swing', () => {
  const log = Array.from({length:5},(_,i)=>({house:'a',source:'manual',at:start+i*3600000,open:i%2===0}));
  const guesses = log.slice(0,4).map(x=>({house:x.house,at:x.at+120000,open:x.open}));
  const score = (changes, candidates=guesses) => C.doorAccuracy('a',candidates,changes,start,start+5*3600000);
  assert.strictEqual(score([]).ratio,null);
  assert.equal(score(log.slice(0,4)).qualified,false);
  assert.equal(score(log.map(c=>({...c,source:'schedule'}))).qualified,false);
  assert.equal(score([...log,{...log[0],at:start+6*3600000}]).ratio,0.8);
  assert.equal(score(log).qualified,true);
  const duplicate = score(log,[...guesses,guesses[0]]);
  assert.deepEqual([duplicate.hits, duplicate.missed, duplicate.extra, duplicate.qualified],[4,1,1,false]);
});
