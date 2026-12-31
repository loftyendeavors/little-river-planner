/* What a new farm's setup reads without a page (js/frostdays.js, js/farmfind.js): the weather station near a farm and its two frosts, what a
 * typed address becomes, and the farm's name from its road.     node farmsetup_test.cjs <app-dir> */
'use strict';
const fs = require('fs'), path = require('path');
const app = path.resolve(process.argv[2]), js = name => require(path.join(app, 'js', name));
const failed = [];
let of = 0;
function check(name, ok, detail) {
  of += 1;
  if (!ok) failed.push(detail === undefined ? name : `${name}: ${JSON.stringify(detail)}`);
}
const Frost = js('frostdays.js'), Find = js('farmfind.js'), text = fs.readFileSync(path.join(app, 'readers/frosts.txt'), 'utf8');

(async () => {
  const lines = text.trim().split('\n'), odd = lines.filter(l => !/^-?\d+ -?\d+ (-|!|(0[1-9]|1[0-2])[0-3]\d) (-|!|(0[1-9]|1[0-2])[0-3]\d) \S.*$/.test(l));
  check('every station in the list has a place, two days and a name', lines.length > 5000 && !odd.length, [lines.length, odd.slice(0, 3)]);
  const wrong = lines.filter(l => {
    const [, , last, first] = l.split(' ');
    return /^\d/.test(last) && /^\d/.test(first) && !(last < '0731' && first > '0731');
  });
  check('and its spring frost falls in the first half of the year, its fall frost in the second', !wrong.length, wrong.slice(0, 3));
  const dover = Frost.nearest(text, { lat: 39.1582, lon: -75.5244 });
  check('Dover, Delaware: early April and early November, from a station of its own', dover && dover.miles < 10 && /^04-/.test(dover.last) && /^1[01]-/.test(dover.first), dover);
  const made = '4000 -9050 0420 1010 West Station\n4000 -9000 0501 1001 North Station\n';
  check('of two stations the nearer is taken, with its name whole and its miles', JSON.stringify(Frost.nearest(made, { lat: 40, lon: -90.1 })) === '{"name":"North Station","miles":5,"last":"05-01","first":"10-01"}', Frost.nearest(made, { lat: 40, lon: -90.1 }));
  check('no station within 60 miles is none, and no day is made up', Frost.nearest(made, { lat: 45, lon: -90 }) === null);
  check('where it freezes in any month no day is given', Frost.nearest('4000 -9000 ! ! High Pass', { lat: 40, lon: -90 }).last === '');

  const said = [];
  globalThis.fetch = async url => {
    said.push(decodeURIComponent(String(url)));
    return { ok: true, json: async () => ({ features: [{ attributes: { gaz_name: 'Dover', state_alpha: 'DE', county_name: 'Kent' }, geometry: { points: [[-75.52, 39.16]] } }] }) };
  };
  const got = await Find.look('40 Hollow Oak Road, Dover, DE 19901', null);
  check('without the sync service an address goes as far as its town, and is said not to be the street', got.street === false && got.list.length === 1 && got.list[0].name === 'Dover, DE' && !got.why, got);
  check('and neither the street nor the ZIP code is sent', said.length > 0 && !/hollow|19901/i.test(said.join()), said);
  const before = said.length, bare = await Find.look('40 Hollow Oak Road', null);
  check('an address with no town is asked for one, and nothing is sent', !bare.list.length && /town and state/.test(bare.why) && said.length === before, bare);

  const road = await Find.look('Hollow Oak Rd., Dover, DE', 'a service');
  check('a road typed without a house number is no town either: only the town after it is sent', road.list.length === 1 && !/hollow/i.test(said.join()), said);

  said.length = 0;
  for (const town of ['Federal Way, WA', 'University Place, Washington 98466', 'Dover, DE 19901']) await Find.look(town, null);
  check('a town whose name ends like a road is asked for by its whole name, in its state', said.length === 6 && ['FEDERAL+WAY', 'UNIVERSITY+PLACE', 'DOVER'].every((name, i) => said.slice(i * 2, i * 2 + 2).every(url => url.includes(name) && url.includes(`state_alpha='${i < 2 ? 'WA' : 'DE'}'`))), said);

  const roads = { '40 Hollow Oak Road, Dover': 'Hollow Oak Farm', '7 N. cedar hill ln': 'Cedar Hill Farm', '12 Main Street, Dover, DE': '', '1200 County Road 12': '', 'Dover, DE': '', '9 O\'Hara Way': 'O\'Hara Farm', 'Park Place': '', 'Federal Way, WA': '' };
  const names = Object.keys(roads).filter(road => Find.farmOf(road) !== roads[road]).map(road => [road, Find.farmOf(road)]);
  check('a farm is named for its road, and not for a Main Street, a county road or a town', !names.length, names);
  console.log(JSON.stringify({ passed: of - failed.length, of, failed }));
  process.exit(failed.length ? 1 : 0);
})();
