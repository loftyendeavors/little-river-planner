'use strict';
// The chef snapshot contract (js/chefsnap.js): a chef link can only ever carry its own restaurant's figures.
// usage: node tests/chefsnap_test.cjs
const path = require('node:path');
const Snap = require(path.join(__dirname, '..', 'js', 'chefsnap.js'));
const fail = [], check = (name, ok, detail) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail))); if (!ok) fail.push(name); };
const mondays = ['2027-05-03', '2027-05-10', '2027-05-17'];
const base = () => ({
  v: 1, updated: '2026-12-18', farm: { name: 'Little River Farm', grower: 'Joshua' }, restaurant: { id: 'wicked-oyster', name: 'Wicked Oyster' }, mondays,
  crops: [{ id: 'basil', name: 'Basil', unit: 'lb', price: 12, kind: 'veg', photo: 'basil', weekly: [1, 2.04, 0] }],
});

// What the farm side might hand over by mistake: the whole farm, other buyers, costs, notes.
const leaky = base();
Object.assign(leaky, { customers: [{ name: 'Pheasant Group', share: 30 }], buyerDemand: [{ buyer: 'Pheasant Group', amount: 4 }], token: 'secret' });
Object.assign(leaky.crops[0], { supply: [10, 20, 0], share: 40, cost: 3.1, notes: 'seed short', otherBuyers: ['Retail'] });
leaky.restaurant.passphrase = 'x';
const clean = Snap.clean(leaky);
check('a cleaned snapshot carries no field outside the contract', Snap.stray(clean).length === 0, Snap.stray(clean));
check('the leaky input did carry stray fields (the test can fail)', Snap.stray(leaky).length >= 8, Snap.stray(leaky));
check('no other buyer is named anywhere in a cleaned snapshot', !JSON.stringify(clean).includes('Pheasant') && !JSON.stringify(clean).includes('Retail'));
check('the restaurant\'s weekly amounts survive, to one decimal', JSON.stringify(clean.crops[0].weekly) === '[1,2,0]', clean.crops[0].weekly);

const noPrice = base(); noPrice.crops.push({ id: 'eggplant', name: 'Asian eggplant', unit: 'lb', price: 0, kind: 'veg', photo: 'eggplant', weekly: [1, 1, 1] });
check('a $0 price is read as not set: the crop is left off the link', !Snap.clean(noPrice).crops.some(c => c.id === 'eggplant'));
check('and the audit says so in plain words', Snap.audit(noPrice).some(p => p.startsWith('Asian eggplant: no price set')), Snap.audit(noPrice));

const unknownUnit = base(); unknownUnit.crops[0].unit = 'bu';
check('a crop in a unit a chef cannot order by is left off', Snap.clean(unknownUnit).crops.length === 0);

const notMonday = base(); notMonday.mondays = ['2027-05-04', '2027-05-11', '2027-05-18'];
check('weeks that do not start on a Monday are refused', Snap.clean(notMonday).mondays.length === 0 && Snap.audit(notMonday).includes('A week does not start on a Monday.'));
const gap = base(); gap.mondays = ['2027-05-03', '2027-05-17', '2027-05-24'];
check('weeks that skip a Monday are caught', Snap.audit(gap).some(p => p.startsWith('The weeks are not one week apart')));
const short = base(); short.crops[0].weekly = [1, 2];
check('a crop with fewer amounts than weeks is caught', Snap.audit(short).some(p => p.includes('2 weekly amounts for 3 weeks')));
const nothing = base(); nothing.crops[0].weekly = [0, 0, 0];
check('a crop with nothing for this restaurant is left off', Snap.clean(nothing).crops.length === 0);
check('a good snapshot passes the audit', Snap.audit(base()).length === 0, Snap.audit(base()));

const fixture = require(path.join(__dirname, '..', 'chef', 'fixture', 'wicked-oyster.json'));
check('the stage-1 fixture is marked as sample figures', fixture.sample === true);
check('the stage-1 fixture is already clean', JSON.stringify(Snap.clean(fixture)) === JSON.stringify(fixture));
// Owner's word, Dec 18, 5:14 pm: the farm chooses which kinds a restaurant is offered.
{ const s2 = base(); s2.crops.push({ id: 'dahlia', name: 'Dahlias', unit: 'stem', price: 1.5, kind: 'flower', photo: 'dahlia', weekly: [10, 10, 0] }); s2.trays = { mixes: [{ id: 'm_spicy', name: 'Spicy greens', photo: 'm_spicy', price: 24, weekly: [2, 2, 0] }] }; s2.kinds = ['veg'];
  check('microgreens offered keep each mix\'s price and trays a week', JSON.stringify(Snap.clean({ ...s2, kinds: ['veg', 'micro'] }).trays.mixes[0].weekly) === '[2,2,0]');
  const c2 = Snap.clean(s2); check('a restaurant offered vegetables only sees no flowers and no microgreens', c2.crops.every(c => c.kind === 'veg') && !c2.trays, c2); }
// Owner's word, Dec 18, ~7:00 pm: "Text Joshua" opens Messages with the farm's phone from the link's data, digits only.
{ const s3 = base(); s3.farm.phone = '(508) 555-0142 ext';
  check('the farm\'s phone survives as digits only', Snap.clean(s3).farm.phone === '5085550142', Snap.clean(s3).farm);
  s3.farm.phone = '555-01'; check('a number too short to dial is dropped', !('phone' in Snap.clean(s3).farm));
  check('no phone set means none on the link', !('phone' in Snap.clean(base()).farm)); }
if (fail.length) { console.error(fail.length + ' failed'); process.exit(1); }
console.log('all passed');
