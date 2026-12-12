// The benches on one day (js/nursery.js, floor and benchGrid): a day's load set out bench by bench for the drawing on Bench room.
// usage: node tests/benchfloor_test.cjs [repo]
const path = require('node:path');
const N = require(path.join(process.argv[2] || path.join(__dirname, '..'), 'js', 'nursery.js'));
const failed = []; let count = 0;
const check = (name, ok, detail) => { count++; if (!ok) { failed.push(name); console.error('FAIL ' + name, detail === undefined ? '' : JSON.stringify(detail)); } };
const bench = (id, kind, cap, more = {}) => ({ id, name: id, kind, cap, w: 3, l: 8, active: true, ...more });
const pool = (used, parts = {}) => ({ cap: 0, used, over: 0, live: 0, tray: 0, rockwool: 0, pot: 0, crate: 0, ...parts });
const none = pool(0);

const benches = [bench('a', 'heated', 14), bench('b', 'heated', 14), bench('out', 'outside', 10), bench('c', 'heated', 14), bench('off', 'heated', 20, { active: false })];
const day = N.floor(benches, { heated: pool(23.4, { live: 6, tray: 15.4, rockwool: 2 }), unheated: none, outside: pool(4, { tray: 4 }) });
const by = id => day.benches.find(b => b.id === id);
check('benches of a kind fill in the order of the list', by('a').used === 14 && by('b').used === 9 && by('c').used === 0, day.benches.map(b => [b.id, b.used]));
check('the count is to the whole space, as the page says it elsewhere', day.kinds.heated.used === 23);
check('what stands there keeps its order, live trays first', JSON.stringify(by('a').parts.map(x => x.slice(0, 2))) === '[["live",6],["tray",8]]' && by('b').parts[by('b').parts.length - 1][0] === 'rockwool', [by('a').parts, by('b').parts]);
check('the spaces drawn add up to the day’s count for the kind', day.benches.filter(b => b.kind === 'heated').reduce((n, b) => n + b.used, 0) === 23);
check('a bench out of use takes nothing and gives no room', by('off').used === 0 && by('off').free === 0 && day.kinds.heated.cap === 42 && day.kinds.heated.benches === 3);
check('each kind of bench is filled from its own count', by('out').used === 4 && day.kinds.outside.free === 6);
check('the benches come back in the order of the list', day.benches.map(b => b.id).join() === 'a,b,out,c,off');

const full = N.floor([bench('a', 'heated', 14), bench('b', 'heated', 6)], { heated: pool(31, { tray: 25, pot: 6 }), unheated: none, outside: none });
check('what the benches cannot take is said, not drawn', full.kinds.heated.over === 11 && full.kinds.heated.free === 0 && full.benches.every(b => b.used === b.cap), full.kinds.heated);
const nowhere = N.floor([], { heated: pool(5, { tray: 5 }), unheated: none, outside: none });
check('with no bench listed the whole count has no bench', nowhere.kinds.heated.over === 5 && nowhere.benches.length === 0);

const crops = N.floor([bench('a', 'heated', 14)], { heated: pool(10, { tray: 7, pot: 3 }), unheated: none, outside: none }, { heated: [{ stand: 'pot', key: 'basil', n: 3 }, { stand: 'tray', key: 'leek', n: 2.4 }, { stand: 'tray', key: 'lettuce', n: 4.6 }] });
check('told what the count is made of, a bench shows each crop, trays before pots and the larger lot first, adding up to the count', JSON.stringify(crops.benches[0].parts) === '[["tray",5,"lettuce"],["tray",2,"leek"],["pot",3,"basil"]]', crops.benches[0].parts);
const g = N.benchGrid(4, 10, 24);
check('a bench is drawn in real 10 × 20 trays where its count fits', g.exact && g.across * g.along >= 24 && g.across * g.sw <= 4 + 1e-9 && g.along * g.sl <= 10 + 1e-9, g);
const few = N.benchGrid(4, 30, 6);
check('a bench that holds few draws only the columns it needs', few.exact && few.across * few.along >= 6 && few.across * (few.along - 1) < 6, few);
const packed = N.benchGrid(3, 8, 40);
check('a count of his own that real trays cannot reach is still drawn, every space inside the bench', !packed.exact && packed.across * packed.along >= 40 && packed.across * packed.sw <= 3 + 1e-9 && packed.along * packed.sl <= 8 + 1e-9, packed);
check('a bench that holds nothing has no grid', N.benchGrid(3, 8, 0).across === 0);
// the scale: floors of benches { feet, min } in a row 1000 wide, 24 round a bench top and 24 between
const roomy = [[{ feet: 12 }, { feet: 12 }, { feet: 12 }]];
check('a floor that fits one row large is drawn in one row', N.benchScale(roomy, 1000, 24, 24) >= 18 && 36 * N.benchScale(roomy, 1000, 24, 24) + 3 * 24 + 2 * 24 <= 1000);
const crowded = [[3, 6, 4, 4, 4, 4, 12, 12, 6, 6, 6, 6].map(feet => ({ feet }))];
const big = N.benchScale(crowded, 1000, 24, 24);
check('a floor of many benches goes to two rows, not to benches too small to read', big >= 14 && 71 * big + 12 * 24 + 11 * 24 > 1000, big);
const three = feet => [[{ feet, min: 0 }, { feet, min: 0 }, { feet, min: 0 }]];
const named = [[{ feet: 20, min: 600 }, { feet: 20, min: 600 }, { feet: 20, min: 600 }]];
check('a bench is never counted narrower than the name over it: long names send three benches to three rows', N.benchScale(three(20), 1000, 24, 24) === 23 && N.benchScale(named, 1000, 24, 24) === 24, [N.benchScale(three(20), 1000, 24, 24), N.benchScale(named, 1000, 24, 24)]);
check('the scale stays between 6 and 24 px a foot', N.benchScale([[{ feet: 2 }]], 1000, 24, 24) === 24 && N.benchScale([[{ feet: 900 }]], 1000, 24, 24) === 6);
console.log(JSON.stringify({ passed: count - failed.length, of: count, failed }));
