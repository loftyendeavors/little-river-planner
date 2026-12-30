'use strict';
/* Scout's figure for a crop that is missing one (js/gaps.js), with no browser. Every crop, variety and page here is made up.
 *   1. an offer changes nothing: the plan and every date in it are the same with the offers worked out
 *   2. where a figure comes from: relatives that agree, the farm's own before the crop list's, then the page of the variety planted
 *   3. two sources that disagree are both named, and the figure is never taken with others
 *   4. a figure refused stays refused until it is another one, and a kind can be stopped
 *   5. a figure kept is written with its source, and the source goes when the figure is changed
 *   6. what a figure moves is found, and the answers of two devices are joined
 *   7. a figure a new crop started with is asked about where a source says another, changes nothing until it is answered, and once typed or left is never asked about again
 *   8. a bed with no count of drip lines is offered that of the crop's other beds, and one no answers for all of them
 * usage: node --test tests/gaps_test.cjs
 */
const path = require('path'), test = require('node:test'), assert = require('node:assert/strict');
const app = process.env.LRF_APP || path.join(__dirname, '..'), at = f => require(path.resolve(app, 'js', f));
const Lib = at('library.js'), E = at('engine.js'), D = at('cropdata.js'), G = at('gaps.js'), Merge = at('merge.js'), Seeds = at('seedlib.js');

const crop = (id, name, more = {}) => ({ id, name, method: 'TP', plantingMaterial: 'seed', prop: 'plug', dtm: 60, hw: 28, inRow: 12, rowSp: 12, spc: 1, yield: 1, price: 2, unit: 'each', ...more });
const variety = (id, cropId, more = {}) => ({ id, cropId, name: id, supplier: 'Acme', url: `https://seeds.example/${id}`, ...more });
function farm(crops, varieties = [], plantings = [], settings = {}) {
  const plan = { settings: { year: 2027, ...settings }, gardens: [{ id: 'g', name: 'North', type: 'field' }], beds: [1, 2, 3].map(n => ({ id: `b${n}`, gardenId: 'g', name: String(n), length: 40, width: 48 })), varieties, crops, plantings: plantings.map(([id, cropId, varietyId, bedId = 'b1', date = '2027-06-01']) => ({ id, cropId, varietyId, bedId, date, ft: 10 })) };
  return E.create(plan, Lib);
}
const offer = (eng, id, field, pages) => G.offers(eng, D.crop(eng, id), { pages: new Map(Object.entries(pages || {})) }).find(o => o.field === field) || null;
const brief = o => o && [o.value, o.words, o.sure];
/** The plan after a list of steps on crops and settings. */
function after(eng, ops) {
  const plan = { ...eng.plan };
  for (const op of ops) {
    if (op.kind === 'settings') plan.settings = op.after;
    else plan.crops = [...plan.crops.filter(c => c.id !== op.after.id), op.after];
  }
  return E.create(plan, Lib);
}
const dated = eng => eng.plan.plantings.map(p => { const r = eng.calc(p); return [p.id, r.sow, r.start, r.first, r.last, r.seeds, r.plants].map(x => (x instanceof Date ? E.d2s(x) : x)); });
const WARM = 'Transplant: sow 4-6 weeks before planting out. Harden off and transplant out after danger of frost.';

test('working out the offers leaves the plan and every date in it as they were', () => {
  const eng = farm([crop('fig', 'Figleaf')], [variety('v', 'fig')], [['p', 'fig', 'v']]), was = JSON.stringify(eng.plan), dates = JSON.stringify(dated(eng));
  assert.deepEqual(brief(offer(eng, 'fig', 'nursery', { v: WARM })), [35, 'Acme page, 4 to 6 weeks', true]);
  assert.equal(JSON.stringify(eng.plan), was);
  assert.equal(JSON.stringify(dated(E.create(eng.plan, Lib))), dates);
  assert.equal(eng.calc(eng.planting('p')).sow, null, 'with the offer standing there it still has no sowing date');
});

test('a crop follows its relatives where they agree, those typed on the farm first', () => {
  const kin = [crop('a', 'Moonfruit (Round)', { gh: 6, startDays: 42 }), crop('b', 'Moonfruit (Long)', { gh: 6, startDays: 42 })];
  assert.deepEqual(brief(offer(farm([crop('x', 'Moonfruits (Tiny)'), ...kin], [], [['p', 'a']]), 'x', 'nursery')), [42, 'as on Moonfruit (Round)', true], 'named by the one the farm grows');
  assert.equal(offer(farm([crop('x', 'Moonfruits (Tiny)'), kin[0], { ...kin[1], gh: 7, startDays: 49 }]), 'x', 'nursery'), null, 'relatives that disagree give no figure');
  assert.equal(offer(farm([crop('x', 'Moonfruits (Tiny)', { family: 'Aster' }), { ...kin[0], family: 'Rose' }]), 'x', 'nursery'), null, 'of another family it is another crop');
  // the library's pepper has its days from the crop list; a pepper of the farm's own has what was typed
  assert.deepEqual(brief(offer(farm([crop('x', 'Seasoning Pepper')]), 'x', 'nursery')), [56, 'as Pepper in the crop list', true]);
  assert.deepEqual(brief(offer(farm([crop('x', 'Seasoning Pepper'), crop('mine', 'Long Pepper', { gh: 9, startDays: 63 })]), 'x', 'nursery')), [63, 'as on Long Pepper', true]);
});

test('crops that share a word and not a habit give each other nothing', () => {
  const eng = farm([crop('x', 'Sweet Potato'), crop('y', 'Black-eyed Pea'), crop('z', 'Fava Bean')]);
  for (const id of ['x', 'y', 'z']) assert.equal(offer(eng, id, 'season'), null);
  assert.deepEqual(G.kinOf(eng, eng.crop('x')), []);
});

test('a page gives a season only where it says one, and a page for a hardy crop says none', () => {
  assert.deepEqual(G.pageSays(WARM), { apart: null, weeks: [4, 6], season: 'warm' });
  assert.equal(G.pageSays('Sow as soon as the soil can be worked.').season, 'cool');
  assert.equal(G.pageSays('Direct seed after danger of frost. Stock is a cool-weather crop.').season, null);
  assert.equal(G.pageSays('In early spring after last frost.').season, null);
  assert.equal(G.pageSays('Sow as soon as the soil can be worked, or after the last frost.').season, null);
  assert.equal(G.pageSays('Sow 2-3 weeks before planting out. For fall, 6-8 weeks before transplanting.').weeks, null, 'two spans are no answer');
  assert.equal(G.pageSays('Sow successions every 2-3 weeks. Blooms 8 weeks before others.').weeks, null);
  assert.deepEqual(G.pageSays('Sow 3 weeks prior to setting out.').weeks, [3, 3]);
  assert.equal(G.pageSays('Start indoors 6-8 weeks before last frost. Harden off 1 week before transplanting.').weeks, null, 'a week of hardening off is not the time in the tray');
  assert.equal(G.pageSays('Cultivate soil 2-4 weeks before planting to work in cover crops.').weeks, null, 'nor is what is done to the bed');
  for (const other of ['Harden off seedlings, starting 1-2 weeks before transplanting.', 'Prepare a fine seedbed 2-3 weeks before planting.', 'Work the seedbed 2-3 weeks before planting.', '2-3 weeks before transplanting, start hardening off.', 'Reduce water, starting 2 weeks before transplanting.', 'Start reducing water 2-3 weeks before transplanting.',
    '2 weeks before transplanting, sow a cover crop in the paths.', 'Sow a week early. Start feeding 3 weeks before planting out.',
    'Cold stratify seeds for 4-6 weeks before planting.', 'Place seeds in the refrigerator for 3 weeks before planting.', 'Work aged manure into the bed 2-3 weeks before planting seeds.', 'Sow in flats, then pot up 3-4 weeks before transplanting.']) assert.equal(G.pageSays(other).weeks, null, other);
  assert.equal(G.pageSays('Spacing: 6 in. Weeks: 6 weeks before transplanting.').weeks, null, 'a span that no word calls sowing is not enough by itself');
  assert.deepEqual(G.pageSays('Sow 5-6 weeks before transplanting, and harden off 1 week before planting out.').weeks, [5, 6]);
  assert.equal(G.pageSays('Seeds are sown 1 week before planting out.').weeks, null, 'nothing is ready to plant out in a week');
  for (const said of ['Sow seed in a cold frame, about 4-5 weeks before transplanting out.', 'Start transplants 4-5 weeks before planting date.', 'Starting seeds indoors 4-5 weeks before planting out is best.', 'Sow into 72-cell flats or preferred seedling container, 4-5 weeks before planting out.', 'Start indoors 4-5 weeks before transplanting, then harden off.']) assert.deepEqual(G.pageSays(said).weeks, [4, 5], said);
  assert.deepEqual(G.pageSays('About 5–6 weeks before transplanting, sow 1/4" deep.').weeks, [5, 6]);
});

test('of several varieties planted the figure is one that all their pages allow', () => {
  const eng = farm([crop('fig', 'Figleaf')], ['v', 'w', 'z'].map(id => variety(id, 'fig')), [['p', 'fig', 'v'], ['q', 'fig', 'w', 'b2']]);
  const weeks = s => `Sow ${s} weeks before planting out.`;
  assert.equal(offer(eng, 'fig', 'nursery', { v: weeks('4-6'), w: weeks('5-7'), z: weeks('2') })?.value, 39, 'the page of a variety nobody planted is not read');
  assert.equal(offer(eng, 'fig', 'nursery', { v: weeks('2-3'), w: weeks('5-7') }), null);
});

test('a relative and a page that disagree are both named, and the figure stands by itself', () => {
  const eng = farm([crop('x', 'Moonfruit (Tiny)'), crop('a', 'Moonfruit (Round)', { gh: 8, startDays: 56 })], [variety('v', 'x')], [['p', 'x', 'v']]);
  assert.deepEqual(brief(offer(eng, 'x', 'nursery', { v: WARM })), [56, 'as on Moonfruit (Round). Acme page, 4 to 6 weeks', false]);
  assert.equal(offer(eng, 'x', 'nursery', { v: 'Sow 7-8 weeks before planting out.' }).sure, true, 'inside the weeks of the page they agree');
});

test('nothing is offered where the figure stands, or the crop does not need it', () => {
  const eng = farm([crop('a', 'Moonfruit (Round)', { gh: 6, startDays: 42, fieldSeason: 'warm', tapeLines: 2 }), crop('full', 'Moonfruit (Full)', { gh: 5, startDays: 35, fieldSeason: 'cool', tapeLines: 3 }),
    crop('sown', 'Moonfruit (Sown)', { method: 'DS' }), crop('years', 'Perennial Moonfruit', { perennial: true })]);
  assert.deepEqual(G.offers(eng, D.crop(eng, 'full')), []);
  assert.equal(G.blank(eng, D.crop(eng, 'sown'), 'nursery'), false, 'sown in the bed it has no nursery days');
  assert.equal(G.blank(eng, D.crop(eng, 'years'), 'season'), false);
  assert.equal(G.blank(eng, D.crop(eng, 'sown'), 'season'), true);
});

test('the days a new crop starts with are nobody’s word, so no relative borrows them', () => {
  const fresh = Seeds.newCrop({ name: 'Moonfruit (Long)', family: '', method: 'TP', material: 'seed' }, 'new');
  assert.equal(offer(farm([crop('x', 'Moonfruit (Tiny)'), fresh]), 'x', 'nursery'), null);
  assert.equal(offer(farm([crop('x', 'Moonfruit (Tiny)'), fresh, crop('a', 'Moonfruit (Round)', { gh: 8 })]), 'x', 'nursery')?.value, 56, 'days typed before days were kept apart from weeks still count');
  assert.equal(offer(farm([crop('x', 'Moonfruit (Tiny)'), { ...fresh, startDays: 28 }]), 'x', 'nursery')?.value, 28, 'the same days typed by the grower do');
});

test('a crop as often grown from a tuber gets no nursery days until the grower says it is from seed', () => {
  const kin = crop('a', 'Dahlia (Ball)', { gh: 6, startDays: 42, plantingMaterial: 'seed' }), eng = farm([crop('x', 'Dahlia (Tiny)', { plantingMaterial: undefined }), kin]);
  assert.equal(offer(eng, 'x', 'nursery'), null);
  assert.equal(offer(farm([crop('x', 'Dahlia (Tiny)', { plantingMaterial: 'seed' }), kin]), 'x', 'nursery')?.value, 42);
});

test('a figure refused stays refused until it is another one', () => {
  const crops = [crop('x', 'Moonfruit (Tiny)'), crop('a', 'Moonfruit (Round)', { tapeLines: 2 })], eng = farm(crops), o = offer(eng, 'x', 'drip');
  assert.equal(o.value, 2);
  assert.deepEqual(G.offers(eng, D.crop(eng, 'x'), { most: 1 }), [], 'more lines than a bed can have are not offered');
  const no = after(eng, G.refuseOps(eng.plan, [o]));
  assert.equal(offer(no, 'x', 'drip'), null);
  assert.equal(offer(after(no, D.cropOps(no, no.crop('a'), { tapeLines: 3 })), 'x', 'drip')?.value, 3, 'its relative was given another count, so there is something new to say');
  assert.deepEqual(no.plan.crops, eng.plan.crops, 'a refusal writes no figure');
});

test('a kind refused on two crops is asked about once, and stops where the answer is to stop', () => {
  const eng = farm([crop('x', 'Moonfruit (Tiny)'), crop('y', 'Moonfruit (Wide)'), crop('a', 'Moonfruit (Round)', { tapeLines: 2 })]), all = ['x', 'y'].map(id => offer(eng, id, 'drip'));
  const one = after(eng, G.refuseOps(eng.plan, all.slice(0, 1))), two = after(one, G.refuseOps(one.plan, all.slice(1)));
  assert.deepEqual([eng, one, two].map(e => G.toAsk(e.plan)), [null, null, 'drip']);
  const go = after(two, G.askOps(two.plan, 'drip', true)), stop = after(one, G.askOps(one.plan, 'drip', false));
  assert.equal(G.toAsk(go.plan), null);
  assert.equal(offer(stop, 'y', 'drip'), null);
  assert.equal(offer(after(stop, G.askOps(stop.plan, 'drip', true)), 'y', 'drip')?.value, 2);
});

test('a figure kept is written with its source and day, which go when the figure is changed', () => {
  const eng = farm([crop('x', 'Moonfruit (Tiny)'), crop('a', 'Moonfruit (Round)', { gh: 6, startDays: 42 })], [], [['p', 'x']]);
  const yes = after(eng, G.keepOps(eng, offer(eng, 'x', 'nursery'), '2026-12-29')), own = D.ownRec(yes.plan, 'x');
  assert.deepEqual([own.gh, own.startDays], [6, 42]);
  assert.equal(E.d2s(yes.calc(yes.planting('p')).sow), '2027-04-20', 'planted June 1 after 42 days in the tray');
  assert.deepEqual(G.taken(yes, yes.crop('x'), 'nursery'), { from: 'as on Moonfruit (Round)', short: 'as on Moonfruit (Round)', day: '2026-12-29' });
  assert.equal(offer(yes, 'x', 'nursery'), null);
  const elsewhere = after(yes, D.cropOps(yes, yes.crop('x'), { gh: 5, startDays: 35 }));
  assert.equal(G.taken(elsewhere, elsewhere.crop('x'), 'nursery'), null, 'changed by a page that knows nothing of the note');
  const typed = after(yes, [...D.cropOps(yes, yes.crop('x'), { gh: 5, startDays: 35 }), ...G.ownOps(yes.plan, 'x', 'nursery')]);
  assert.equal(G.taken(typed, typed.crop('x'), 'nursery'), null);
  assert.equal(typed.plan.settings.scoutGaps, undefined, 'nothing is left of the note');
  const back = after(typed, D.cropOps(typed, typed.crop('x'), { gh: 6, startDays: 42 }));
  assert.equal(G.taken(back, back.crop('x'), 'nursery'), null, 'the same days typed later are the grower’s own');
  const no = after(eng, G.refuseOps(eng.plan, [offer(eng, 'x', 'nursery')]));
  assert.deepEqual(G.ownOps(no.plan, 'x', 'nursery'), [], 'a refusal stands, whatever is typed');
});

test('what a figure moves is found: a sowing date gained, a first picking, a bed booked twice', () => {
  const eng = farm([crop('x', 'Moonfruit (Tiny)'), crop('a', 'Moonfruit (Round)', { gh: 6, startDays: 42, tapeLines: 2 })], [], [['p', 'x']]);
  const kept = field => G.moves(eng, after(eng, G.keepOps(eng, offer(eng, 'x', field), '2026-12-29')));
  assert.deepEqual([kept('nursery').any, kept('nursery').sown], [true, 1]);
  assert.equal(kept('drip').any, false, 'drip lines move no date, seed or dollar');
  // the same crop twice in one bed: 30 of its 40 ft each, one after the other until the first stands longer
  const bed = farm([crop('x', 'Moonfruit')], [], [['p', 'x', undefined, 'b1', '2027-04-01'], ['q', 'x', undefined, 'b1', '2027-07-20']]);
  bed.plan.plantings.forEach(p => { p.ft = 30; });
  const a = E.create(bed.plan, Lib), longer = after(a, D.cropOps(a, a.crop('x'), { dtm: 100 })), got = G.moves(a, longer, eng => (eng === longer ? 90 : 100));
  assert.equal(got.booked, 1);
  assert.equal(got.dollars, -10);
  assert.equal(got.first, 40);
});

test('answers given on two devices are joined answer by answer, each taken whole', () => {
  const plan = farm([crop('x', 'Moonfruit')]).plan, withGaps = gaps => ({ ...plan, settings: { ...plan.settings, ...(gaps ? { scoutGaps: gaps } : {}) } });
  const join = (base, here, there) => { const got = Merge.merge(withGaps(base), withGaps(here), withGaps(there)); return [got.plan.settings.scoutGaps, got.report.items.length]; };
  const no = { no: 2 }, took = { took: 35, from: 'as on Moonfruit', short: 'as on Moonfruit', day: '2026-12-29' };
  assert.deepEqual(join(null, { 'x|drip': no }, { 'x|season': { no: 'warm' } }), [{ 'x|drip': no, 'x|season': { no: 'warm' } }, 0], 'also where neither had one before');
  assert.deepEqual(join({ 'x|nursery': took }, { 'x|nursery': took, 'y|drip': no }, null), [{ 'y|drip': no }, 0], 'the last note taken away there takes nothing else with it');
  assert.deepEqual(join({ 'x|nursery': took }, null, { 'x|nursery': took, 'ask|drip': 'off' }), [{ 'ask|drip': 'off' }, 0]);
  assert.deepEqual(join({ 'x|nursery': took }, null, null), [undefined, 0]);
  for (const [here, there] of [[{ no: 35 }, took], [took, { no: 35 }]]) assert.deepEqual(join(null, { 'x|nursery': here }, { 'x|nursery': there }), [{ 'x|nursery': took }, 1], 'kept here and refused there: the figure is in the plan, so its source stays with it, and it is said');
});

test('a refusal taken back is gone, also after another device answered', () => {
  const back = Merge.joinOne('settings', { scoutGaps: { 'x|drip': { no: 2 } } }, {}, { scoutGaps: { 'x|drip': { no: 2 }, 'y|drip': { no: 3 } } });
  assert.deepEqual(back.value.scoutGaps, { 'y|drip': { no: 3 } });
});

// ── a figure that looks wrong ──
const fresh = (id, name, more = {}) => ({ ...Seeds.newCrop({ name, family: '', method: 'TP', material: 'seed' }, id), ...more });
const asked = (eng, id, pages) => G.doubts(eng, D.crop(eng, id), { pages: new Map(Object.entries(pages || {})) });
const askedOf = (eng, id, field, pages) => asked(eng, id, pages).find(o => o.field === field) || null;
const told = o => o && [o.have, o.value, o.words];
const SPACED = 'Plant Spacing: 18-24".';

test('the figures a new crop starts with are asked about where a source says others, and until then nothing in the plan moves', () => {
  const eng = farm([fresh('x', 'Moonfruit (Tiny)'), crop('a', 'Moonfruit (Round)', { inRow: 16, rowSp: 20, dtm: 75 })], [variety('v', 'x')], [['p', 'x', 'v']]), was = JSON.stringify(eng.plan), dates = JSON.stringify(dated(eng));
  assert.deepEqual(asked(eng, 'x').map(o => [o.field, ...told(o)]), [['days', 60, 75, 'as on Moonfruit (Round)'], ['inRow', 12, 16, 'as on Moonfruit (Round)'], ['rowSp', 12, 20, 'as on Moonfruit (Round)']]);
  assert.equal(JSON.stringify(eng.plan), was);
  assert.equal(JSON.stringify(dated(E.create(eng.plan, Lib))), dates);
  assert.deepEqual(asked(farm([fresh('x', 'Moonfruit (Tiny)')]), 'x'), [], 'with no source there is nothing to ask');
  assert.deepEqual(asked(farm([fresh('x', 'Moonfruit (Tiny)'), fresh('y', 'Moonfruit (Wide)')]), 'x'), [], 'nor from another crop at the same start');
  assert.equal(askedOf(farm([fresh('x', 'Moonfruit (Tiny)'), fresh('y', 'Moonfruit (Wide)'), crop('a', 'Moonfruit (Round)', { inRow: 16 })]), 'x', 'inRow')?.value, 16, 'which doesn’t stand against one that has a figure either');
});

test('the seller’s page of the variety planted stands before a relative, and one whose span holds the figure ends the matter', () => {
  const eng = farm([fresh('x', 'Moonfruit (Tiny)'), crop('a', 'Moonfruit (Round)', { inRow: 6, rowSp: 9 })], [variety('v', 'x'), variety('w', 'x')], [['p', 'x', 'v']]);
  assert.deepEqual(told(askedOf(eng, 'x', 'inRow', { v: SPACED })), [12, 21, 'Acme page, 18 to 24 in']);
  assert.equal(askedOf(eng, 'x', 'rowSp', { v: SPACED }), null, 'a relative set closer than its page allows grows another way');
  assert.equal(askedOf(eng, 'x', 'inRow', { v: 'Plant spacing: 10-14 in.' }), null);
  assert.deepEqual(told(askedOf(eng, 'x', 'inRow', { w: SPACED })), [12, 6, 'as on Moonfruit (Round)'], 'the page of a variety nobody planted is not read');
  assert.equal(askedOf(farm([fresh('x', 'Moonfruit (Tiny)'), crop('a', 'Moonfruit (Round)', { inRow: 12 })]), 'x', 'inRow'), null, 'a relative that has the same agrees with it');
});

test('a page gives inches between plants only where it says them outright', () => {
  const says = text => G.pageSays(text).apart;
  for (const [text, span] of [['PLANT SPACING: 12-24". HARDINESS', [12, 24]], ['Plant Spacing : 10-20cm (4-8"")', [4, 8]], ['Spacing in Row: 2–4 in.', [2, 4]], ['When large enough, thin to 6-9" apart.', [6, 9]], ['Space plants 24" apart in rows 3-4 feet apart.', [24, 24]], ['Plant Spacing: 18" - 24"', [18, 24]], ['Plant spacing: 10 in. to 14 in.', [10, 14]]]) assert.deepEqual(says(text), span, text);
  for (const text of ['Row spacing: 18-36".', 'Space rows 18" apart.', 'Sow seeds 1/2" apart.', 'Plant spacing: 1-2 feet.', 'Thin to 1 plant every 6".', 'Plant spacing: 10-20 cm.', 'Thin to 4" apart. For large heads, thin to 12" apart.']) assert.equal(says(text), null, text);
  assert.deepEqual(says('Thin to 6-9" apart. PLANT SPACING: 2-9".'), [2, 9], 'the page’s own label stands over a sentence');
});

test('growing days are asked about where the crop’s own count, against its varieties before a relative', () => {
  const kin = crop('a', 'Moonfruit (Round)', { dtm: 75 }), days = (varieties, plantings) => told(askedOf(farm([fresh('x', 'Moonfruit (Tiny)'), kin], varieties, plantings), 'x', 'days'));
  const own = [variety('v', 'x'), variety('w', 'x', { dtm: 80 }), variety('z', 'x', { dtm: 100 })];
  assert.deepEqual(days(own, [['p', 'x', 'v']]), [60, 90, 'its varieties take 80 to 100']);
  assert.deepEqual(days(own.slice(0, 1), [['p', 'x', 'v']]), [60, 75, 'as on Moonfruit (Round)']);
  assert.equal(days([...own, variety('u', 'x', { dtm: 50 })], [['p', 'x', 'v']]), null, 'among the days of its varieties 60 is no surprise');
  assert.equal(days(own, [['p', 'x', 'w']]), null, 'with every planting on days of its variety the crop’s count for nothing');
  assert.equal(told(askedOf(farm([fresh('x', 'Moonfruit (Tiny)'), { ...kin, method: 'DS' }], [], [['p', 'x']]), 'x', 'days')), null, 'days from sowing in the bed are not days after planting out');
});

test('a spacing typed ten times too large is asked about, and any other typed figure never', () => {
  const at = inRow => told(askedOf(farm([crop('x', 'Moonfruit (Tiny)', { inRow }), crop('a', 'Moonfruit (Round)', { inRow: 16 })]), 'x', 'inRow'));
  assert.deepEqual([at(180), at(24), at(8), at(1.5)], [[180, 16, 'as on Moonfruit (Round)'], null, null, [1.5, 16, 'as on Moonfruit (Round)']]);
  const lib = farm([]), c = lib.crops().find(x => x.inRow >= 6 && !x.micro && !lib.isCoverCrop(x)), wide = after(lib, D.cropOps(lib, c, { inRow: c.inRow * 10 }));
  assert.deepEqual(told(askedOf(wide, c.id, 'inRow')), [c.inRow * 10, c.inRow, 'from the crop list']);
  assert.deepEqual(asked(lib, c.id), [], 'the list’s own figures are not');
});

test('a figure left as it is, or typed as the very one a new crop starts with, is never asked about until it is another', () => {
  const eng = farm([fresh('x', 'Moonfruit (Tiny)'), crop('a', 'Moonfruit (Round)', { inRow: 16, dtm: 75 })], [], [['p', 'x']]);
  for (const field of ['inRow', 'days']) {
    const o = askedOf(eng, 'x', field), left = after(eng, G.leaveOps(eng.plan, o));
    assert.equal(askedOf(left, 'x', field), null, field);
    assert.deepEqual([left.plan.crops, dated(left)], [eng.plan.crops, dated(eng)], 'and nothing moved');
    assert.equal(G.toAsk(left.plan), null);
  }
  const left = after(eng, G.leaveOps(eng.plan, askedOf(eng, 'x', 'inRow')));
  const type = (e, n) => after(e, [...D.cropOps(e, e.crop('x'), { inRow: n }), ...G.typedOps(e, 'x', 'inRow', n)]);
  assert.equal(type(left, 14).plan.settings.scoutGaps, undefined, 'changed, the word to leave it goes');
  assert.equal(askedOf(type(type(eng, 14), 12), 'x', 'inRow'), null, '12 typed by the grower is the grower’s');
  assert.deepEqual(told(askedOf(type(left, 160), 'x', 'inRow')), [160, 16, 'as on Moonfruit (Round)'], 'a zero too many is another figure');
  const wide = type(eng, 160), early = after(eng, G.leaveOps(eng.plan, askedOf(wide, 'x', 'inRow')));   // left while the 160 waits for Save, which types it again over the plan with the answer in it
  assert.equal(askedOf(type(early, 160), 'x', 'inRow'), null);
});

test('Scout’s figure taken is written with its source, and no longer asked about', () => {
  const eng = farm([fresh('x', 'Moonfruit (Tiny)'), crop('a', 'Moonfruit (Round)', { inRow: 16, rowSp: 20, dtm: 75 })], [], [['p', 'x']]);
  for (const [field, key, value] of [['inRow', 'inRow', 16], ['rowSp', 'rowSp', 20]]) {
    const yes = after(eng, G.keepOps(eng, askedOf(eng, 'x', field), '2026-12-30'));
    assert.equal(D.ownRec(yes.plan, 'x')[key], value);
    assert.equal(askedOf(yes, 'x', field), null);
    assert.equal(G.taken(yes, yes.crop('x'), field)?.short, 'as on Moonfruit (Round)');
  }
  const o = askedOf(eng, 'x', 'days'), there = G.withDays(eng, o);
  assert.deepEqual([there.timingFor('x', null, o.env).bed, askedOf(there, 'x', 'days'), G.moves(eng, there).first], [75, null, 15], 'the days are typed for their place');
});

test('left on one device and taken on the other: the figure in the plan keeps its source', () => {
  const plan = farm([crop('x', 'Moonfruit')]).plan, withGaps = gaps => ({ ...plan, settings: { ...plan.settings, scoutGaps: gaps } }), took = { took: 16, from: 'as on Moonfruit', short: 'as on Moonfruit', day: '2026-12-30' };
  assert.deepEqual(Merge.merge(plan, withGaps({ 'x|inRow': { left: 12 } }), withGaps({ 'x|inRow': took })).plan.settings.scoutGaps, { 'x|inRow': took });
});

test('taken on one device and typed as 12 on the other: whichever figure the join keeps, it is not asked about', () => {
  const eng = farm([fresh('x', 'Moonfruit (Tiny)', { inRow: 160 }), crop('a', 'Moonfruit (Round)', { inRow: 16 })]);
  const took = after(eng, G.keepOps(eng, askedOf(eng, 'x', 'inRow'), '2026-12-30')), typed = after(eng, [...D.cropOps(eng, eng.crop('x'), { inRow: 12 }), ...G.typedOps(eng, 'x', 'inRow', 12)]);
  for (const [mine, theirs, n] of [[took, typed, 12], [typed, took, 16]]) {
    const joined = E.create(Merge.merge(eng.plan, mine.plan, theirs.plan).plan, Lib);
    assert.equal(joined.crop('x').inRow, n);
    assert.equal(askedOf(joined, 'x', 'inRow'), null);
  }
});

test('a bed with no count is offered the lines of the crop’s other beds, and one no is for all of them', () => {
  const lined = (counts, more = {}) => { const eng = farm([crop('x', 'Moonfruit (Tiny)'), crop('a', 'Moonfruit (Round)', more)], [], [['p', 'x'], ['q', 'x', undefined, 'b2'], ['r', 'x', undefined, 'b3']]); eng.plan.plantings.forEach((p, i) => { if (counts[i]) p.tapeLines = counts[i]; }); return E.create(eng.plan, Lib); };
  const lines = (eng, id, options) => G.bedDrip(eng, D.crop(eng, 'x'), eng.planting(id), options);
  assert.deepEqual(brief(lines(lined([0, 2, 2], { tapeLines: 3 }), 'p')), [2, 'as in its other beds', true]);
  assert.equal(lines(lined([0, 2, 3]), 'p'), null, 'beds that differ give no count');
  assert.deepEqual(brief(lines(lined([], { tapeLines: 3 }), 'p')), [3, 'as on Moonfruit (Round)', true]);
  assert.equal(lines(lined([0, 4, 4]), 'p', { most: 3 }), null);
  const eng = lined([0, 0, 2]), no = after(eng, G.refuseOps(eng.plan, [lines(eng, 'p')]));
  assert.deepEqual([lines(no, 'p'), lines(no, 'q')], [null, null]);
});
