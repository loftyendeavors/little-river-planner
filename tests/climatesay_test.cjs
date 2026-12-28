/* The sentence at the head of the Climate page (js/climatesay.js), from made-up facts: what leads, what follows it, and that nothing is said
 * which the facts do not hold.
 * usage: node climatesay_test.cjs <app dir>   (TZ is set here: the hours are the farm's)
 */
'use strict';
process.env.TZ = 'America/New_York';
const path = require('path');
const { say, named } = require(path.resolve(process.argv[2] || '.', 'js/climatesay.js'));
const HOUR = 3600000, at = (h, d = 16) => new Date(2026, 11, d, h).getTime(), NOW = at(9) + 33 * 60000;
const failed = [];
let passed = 0;
const check = (name, ok, detail) => { if (ok) passed += 1; else failed.push({ name, detail }); };
const house = (name, more) => ({ id: name, name, tempF: 57, setF: 38, heatOn: false, ventPct: 0, fansOn: false, ageMin: 4, silent: false, old: false, under: -19, alarm: null, stopped: false, sealed: false, peak: null, night: { by: '', ms: at(6, 17), lowF: 46 }, ...more });
const farm = (over, more) => ({ now: NOW, sunrise: at(7), sunset: at(16), houses: ['House A', 'House B', 'Glass GH'].map((n, i) => house(n, Array.isArray(over) ? over[i] : over)), wind: null, warnings: [], strays: [], low: { v: 48, ms: at(6, 17) }, day: { highF: 60, skyPct: 20 }, ...more });
const gale = { name: 'Wind Advisory', gust: 55, from: at(14), to: at(4, 17), item: 'wx-alerts' };
const t = (name, f, want, not) => {
  const s = say(f), all = s.text + ' ' + s.more;
  if (process.env.SHOW) console.log(`${name}\n   ${s.text}\n   ${s.more}\n`);
  check(name, want.every(w => all.includes(w)) && !(not || []).some(w => all.includes(w)), s);
  return s;
};

t('open vents before a wind: what to do, by when, and why', farm({ ventPct: 25 }, { wind: gale }), ['Close up before 2 pm', '55 mph', 'vents open in every house', 'until 4 am']);
t('one house open: that one is named, and only that one', farm([{ ventPct: 25 }, {}, {}], { wind: gale }), ['Close up House A before 2 pm', 'its vents are open'], ['every house']);
t('shut vents: no call to close what is closed', farm({}, { wind: gale }), ['Gusts to 55 mph from 2 pm', 'check the doors'], ['Close up']);
t('vents that are not known are never called shut', farm([{}, { ventPct: null }, {}], { wind: gale }), ['Check the vents of House B'], ['vents are shut']);
t('an old reading does not know its vents either', farm({ old: true, ageMin: 50, ventPct: 0 }, { wind: gale }), ['Check that the vents are shut'], ['The vents are shut']);
t('in the wind: now, and until when', farm({ ventPct: 25 }, { wind: gale, now: at(20) }), ['Close up now']);
t('in the wind, with no end given: no end is made up', farm({}, { wind: { ...gale, from: at(8), to: null } }), ['Gusts to 55 mph now', 'check the doors'], ['until']);
const flood = { name: 'Coastal Flood Advisory', title: 'Coastal Flood Advisory, 11 am to 5 pm', item: 'wx-alerts' }, sea = { name: 'Gale Warning', title: 'Gale Warning, 9 am to 9 pm', item: 'wx-alerts' };
t('the other notices of a storm are named in one breath after the wind', farm({ ventPct: 25 }, { wind: gale, warnings: [flood, sea] }), ['Close up before 2 pm', 'Coastal Flood Advisory and Gale Warning.']);
t('with no wind the first notice leads with its hours, and the rest are not left out', farm({}, { warnings: [flood, sea] }), ['Coastal Flood Advisory, 11 am to 5 pm.', 'Gale Warning too.']);
t('a light wind does not lead', farm({}, { wind: { ...gale, gust: 28 } }), [], ['mph']);
const cold = t('a house under its set point comes before the wind, and the wind follows it', farm([{ tempF: 32, setF: 38, under: 6 }, {}, {}], { wind: gale }), ['House A is 6° below its set point, and the heat is off', 'Gusts to 55 mph from 2 pm']);
check('the lead is the house', cold.key === 'under' && cold.level === 'alert' && cold.text.startsWith('House A'), cold);
t('three degrees under is a heater cycling, not a danger', farm({ under: 3, heatOn: true }), [], ['below']);
t('a house that is not read comes first of all, and nothing is said of how it stands', farm([{ silent: true, ageMin: 250, tempF: 57 }, {}, {}], {}), ['No reading from House A for 4 hours', 'HeadGrower'], ['every house', 'Every house']);
t('no house read', farm({ silent: true, ageMin: 250 }, { low: null, day: null }), ['No reading from any house'], ['set point']);
t('an alarm', farm([{ alarm: 'LOW TEMP', tempF: 31 }, {}, {}]), ['The alarm is on in House A: LOW TEMP']);
t('winter: who holds the houses', farm([{ night: { by: 'other', ms: at(1, 17), lowF: 40 } }, { night: { by: 'other', ms: at(1, 17), lowF: 40 } }, { night: { by: 'other', ms: at(1, 17), lowF: 56, boiler: true } }], { low: { v: 35, ms: at(7, 17) } }), ['A cold night ahead: the backup heaters should hold Houses A and B at about 40°F', '35°F outside about 7 am', 'The boiler should keep Glass GH near 56°F']);
t('spring: when the heat comes on, and where first', farm([0, 22, 0].map(h => ({ night: { by: 'controller', ms: h ? at(h) : at(0, 17), lowF: 61 } })), { low: { v: 35, ms: at(7, 17) } }), ['come on in every house, first in House B about 10 pm']);
t('frost', farm({ night: { by: 'controller', ms: at(20), lowF: 40 } }, { low: { v: 27, ms: at(6, 17) } }), ['Frost tonight', 'about 8 pm', '27°F outside']);
t('a house that could freeze says so before anything kind', farm([{ night: { by: '', ms: at(6, 17), lowF: 33 } }, {}, {}], { low: { v: 24, ms: at(6, 17) } }), ['House A could get down to 33°F tonight']);
const mild = farm({ night: { by: 'controller', ms: at(3, 17), lowF: 60 }, tempF: 70, setF: 72, under: 2 }, { low: { v: 52, ms: at(6, 17) } });
check('a mild night waits for the afternoon: the day leads before noon', say(mild).key === 'day' && say({ ...mild, now: at(13) }).key === 'night', [say(mild), say({ ...mild, now: at(13) })]);
t('everything shut under a strong sun', farm([{ sealed: true, peak: { v: 96, ms: at(13) } }, {}, {}], {}), ['House A could reach 96°F about 1 pm']);
t('heat let out of the vents', farm([{ heatOn: true, ventPct: 20 }, {}, {}]), ['House A is heating with the vents open']);
t('a dull day with nothing in it reads well', farm({}, { day: null }), ['Every house is at or above its set point', 'no heat should be needed tonight']);
t('a degree under is not said to be at or above', farm({ tempF: 37, setF: 38, under: 1 }, { day: null }), ['close to its set point'], ['at or above']);
t('with no forecast nothing is said of the night', farm({ night: null }, { low: null, day: null }), ['Every house'], ['tonight', 'heat']);
t('noon and midnight are said as such', farm({ ventPct: 25 }, { wind: { ...gale, from: at(12) } }), ['before noon'], ['12 pm']);
check('houses are named as they are spoken of', named([{ name: 'House A' }, { name: 'House B' }]) === 'Houses A and B' && named([{ name: 'House A' }, { name: 'House B' }, { name: 'Glass GH' }]) === 'Houses A, B and Glass GH', named([{ name: 'House A' }, { name: 'House B' }, { name: 'Glass GH' }]));
console.log(JSON.stringify({ passed, of: passed + failed.length, failed: failed.map(f => f.name), details: failed }, null, 1));
process.exit(failed.length ? 1 : 0);
