// #1383: the common crops the library has no figures for (js/commoncrops.js): that every figure has its source and every missing one is
// named, how a figure is chosen from its sources, that each crop can be planted by the engine as it stands, and its photo.
// usage: node commoncrops_test.cjs <app> <tests-dir>   prints {"passed":N,"of":M,"failed":[...]}
const path = require('path'), fs = require('fs');
const [app, tests] = process.argv.slice(2), req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'); global.LRFLibrary = global.LRFLibrary || Lib;
req('guide.js');
const E = req('engine.js'), IO = req('planio.js'), T = req('thumbs.js'), C = req('commoncrops.js');
const failed = []; let of = 0, finished = false;
const check = (name, ok, got) => { of++; if (!ok) failed.push(name + (got === undefined ? '' : ': ' + JSON.stringify(got).slice(0, 400))); };
process.on('exit', () => { if (!finished) failed.push('the test did not reach its end'); console.log(JSON.stringify({ passed: of - failed.length, of, failed })); });

const ids = C.list.map(c => c.id), library = new Map(Lib.crops.map(c => [c.id, c])), names = new Set(Lib.crops.map(c => c.name.toLowerCase()));
const walls = C.wall.flatMap(g => g.crops), bad = f => ids.filter(f), figures = id => C.sources(id).figures;

check('the wall shows the 154 crops drawn, a hundred of them from here', walls.length === 154 && ids.length === 100, [walls.length, ids.length]);
check('no crop stands on the wall twice', new Set(walls.map(c => c.id)).size === walls.length && new Set(walls.map(c => c.name)).size === walls.length);
check('one the wall calls known is in the library, and one of these is not', walls.every(c => library.has(c.id) === c.known) && C.list.every(c => !names.has(c.name.toLowerCase())), walls.filter(c => library.has(c.id) !== c.known).map(c => c.id));
check('a crop that isn’t here has no record', C.record('tomato') === null && C.sources('tomato') === null && C.gaps('tomato') === null);

// ── every figure has its source, and every missing one is named ──
const GROWN = ['dtm', 'hw', 'inRow', 'rowSp', 'gh', 'tray', 'seedsFt', 'yield'], MARKS = ['id', 'name', 'family', 'method', 'plantingMaterial', 'perennial', 'baseUnit', 'yBasis', 'fieldSeason', 'frostTender'];
check('every crop has a spacing or its days from a source', !bad(id => !['inRow', 'dtm'].some(f => C.record(id)[f] > 0)).length, bad(id => !['inRow', 'dtm'].some(f => C.record(id)[f] > 0)));
check('a record holds nothing but what is grown and how', !bad(id => Object.keys(C.record(id)).some(k => !GROWN.includes(k) && !MARKS.includes(k))).length);
const unsourced = bad(id => GROWN.concat('frostTender').some(f => { const v = C.record(id)[f], w = figures(id)[f]; return v !== undefined && !(w && w.value === v && (w.how === 'one' || w.said.some(s => s.used && /^https:\/\/\S+$/.test(s.source.url) && s.source.name))); }));
check('every figure in a record has a source that was used for it', !unsourced.length, unsourced);
check('a figure is a number above nothing', !bad(id => GROWN.some(f => { const v = C.record(id)[f]; return v !== undefined && !(Number.isFinite(v) && v > 0); })).length);
check('a figure is either in the record or among the gaps', !bad(id => C.gaps(id).some(f => C.record(id)[f] !== undefined)).length && !bad(id => { const r = C.record(id), g = C.gaps(id); return ['dtm', 'hw', 'inRow', 'rowSp', 'yield', 'frostTender'].concat(r.plantingMaterial ? [] : r.method === 'TP' ? ['gh', 'tray'] : ['seedsFt']).some(f => r[f] === undefined && !g.includes(f)); }).length);
check('what a crop sells for is never given', !bad(id => !C.gaps(id).includes('price') || 'price' in C.record(id)).length);
const said = ids.flatMap(id => Object.entries(figures(id)).flatMap(([f, w]) => w.said.map(s => [id, f, s])));
check('a source set aside says why', said.every(([, , s]) => s.used || (s.why && s.why.length > 10)), said.filter(([, , s]) => !s.used && !s.why).map(x => x.slice(0, 2)));
check('a figure nobody was found to publish is left off, and a stand first picked in its third year has no days', !('dtm' in C.record('blueberries')) && !figures('blueberries').dtm && C.gaps('blueberries').includes('dtm') && C.sources('blueberries').firstYear.year === 3);
check('a source set aside moves no figure', figures('edamame').dtm.said.some(s => s.low === 180 && !s.used) && C.record('edamame').dtm < 90, figures('edamame').dtm);
check('no range runs backwards', said.every(([, f, s]) => f === 'frostTender' || (s.low > 0 && s.low <= s.high)), said.filter(([, f, s]) => f !== 'frostTender' && !(s.low > 0 && s.low <= s.high)).map(x => x.slice(0, 2)));

// ── how a figure is chosen ──
const okra = C.record('okra'), days = figures('okra').dtm;
check('okra is as its sources have it: 15 inches, 56 days, six weeks of picking', okra.inRow === 15 && okra.dtm === 56 && okra.hw === 42 && okra.frostTender === true, okra);
check('days with no start said, or from sowing with nothing to take off, are kept and not used for a transplant', days.said.filter(s => s.used).length === 1 && days.said.filter(s => s.from === 'unsaid' || s.from === 'sown').every(s => !s.used && s.why), days);
check('days from sowing are used for a transplant where a source says what to take off', figures('melons').dtm.said.some(s => s.from === 'sown' && s.used && s.off === 10 && s.days[0] === s.low - 10 && s.offBy.url));
// in trays only: lisianthus and gomphrena, 12 to 13 and 6 to 8 weeks of them
const trayed = ['lisianthus', 'gomphrena'].map(id => [id, figures(id).dtm.said.find(s => s.off), figures(id).gh.said]);
check('or, for a crop its source says not to sow in open ground, the weeks that source has it in trays', trayed.every(([, s, gh]) => s && gh.some(w => w.source.by === s.source.by && (w.low + w.high) / 2 * 7 === s.off)), trayed);
check('and for no other: a flower that may be sown either way keeps its count from sowing unused', ids.filter(id => { const w = figures(id).dtm; return w && w.said.some(s => s.off > 14); }).join() === 'lisianthus,gomphrena' && !('dtm' in C.record('asters')) && figures('asters').dtm.said.every(s => !s.used && s.why));
check('days counted from the bed have nothing taken off', said.every(([, f, s]) => f !== 'dtm' || s.from !== 'bed' || (s.used && !s.off && s.days[0] === s.low && s.days[1] === s.high)), said.filter(([, f, s]) => f === 'dtm' && s.from === 'bed' && s.off).map(x => x[0]));
check('a crop sown in its bed counts the days as they are given', figures('dry_beans').dtm.said.every(s => s.used && s.days[0] === s.low) && C.record('dry_beans').dtm === 95, C.record('dry_beans').dtm);
check('sources that share a stretch give its middle', figures('okra').inRow.how === 'shared' && figures('okra').inRow.said.length === 3);
check('one source far from the rest does not pull a figure', figures('pumpkins').inRow.how === 'middle' && figures('pumpkins').inRow.said.some(s => s.high === 12) && C.record('pumpkins').inRow === 48, figures('pumpkins').inRow.value);
// melons: two pages of Johnny's, 2 to 3 weeks and 4, beside two other publishers
const trays = figures('melons').gh, by = trays.said.map(s => s.source.by);
check('two pages of one publisher count once', new Set(by).size < by.length && trays.value === 3, trays);
check('a yield by the foot of row is by the plant at the spacing given', C.record('popcorn').yBasis === 'plant' && Math.abs(C.record('popcorn').yield - 0.12 * C.record('popcorn').inRow / 12) < 0.001, C.record('popcorn'));
check('a tender crop is of the warm season, a hardy one of the cool, and a stand that lives through the winter of none', !bad(id => { const r = C.record(id); return r.fieldSeason !== (r.frostTender === undefined ? undefined : r.frostTender ? 'warm' : r.perennial ? 'none' : 'cool'); }).length && okra.fieldSeason === 'warm' && C.record('parsnips').fieldSeason === 'cool' && C.record('rhubarb').fieldSeason === 'none');
check('a stand that lives through the winter says so', ['asparagus', 'rhubarb', 'sorrel', 'blueberries', 'mint', 'thyme', 'yarrow', 'peonies'].every(id => C.record(id).perennial === true) && !['okra', 'parsnips', 'statice'].some(id => 'perennial' in C.record(id)));
check('a crop cut for its head gives one a plant', !bad(id => C.record(id).baseUnit === 'head' && C.record(id).yield !== 1).length && C.record('romanesco').baseUnit === 'head');
check('a tray is one that a source names', !bad(id => { const w = figures(id).tray; return w && !w.said.some(s => s.sizes.includes(w.value)); }).length);
const wide = C.apart();
check('crops whose sources differ by a week or more in days are listed', wide.length > 0 && wide.every(x => x.days >= 7 && figures(x.id).dtm.said.filter(s => s.used).length > 1) && wide.some(x => x.id === 'fava_beans') && !wide.some(x => x.id === 'okra'), wide);
const mine = C.record('okra'); mine.dtm = 1; C.sources('okra').figures.dtm.value = 1; C.gaps('okra').push('dtm');
check('a record is a new one each time', C.record('okra').dtm === 56 && figures('okra').dtm.value === 56 && !C.gaps('okra').includes('dtm'));

// ── each can be planted by the engine as it stands ──
const base = IO.sample(Lib), bed = base.beds.find(b => b.id === 'long-field-1');
const at = E.create({ ...base, crops: ids.map(C.record), plantings: ids.map((id, i) => ({ id: 'x' + i, cropId: id, bedId: bed.id, date: '2027-06-01', ft: 10 })) }, Lib, { today: '2027-01-01' });
const wrong = [];
ids.forEach((id, i) => {
  const p = at.plan.plantings.find(q => q.id === 'x' + i), r = p && at.calc(p), c = C.record(id), w = r && at.yieldOf(p, r);
  if (!r) return wrong.push([id, 'not planted']);
  const dated = c.dtm === undefined || E.dayDiff(r.first, r.field) === c.dtm, sown = c.plantingMaterial || c.method === 'DS' || c.gh === undefined || E.dayDiff(r.field, r.sow || r.gh) === c.gh * 7;
  if (![r.rows, r.plants, r.seeds, r.trays, w.units].every(Number.isFinite) || !(r.plants > 0) || !dated || !sown || (c.inRow && r.inRow !== c.inRow) || (c.rowSp && r.rowSp !== c.rowSp) || w.set !== (c.yield !== undefined) || w.price) wrong.push([id, r.plants, c.dtm, E.dayDiff(r.first, r.field), dated, sown, w.units]);
});
check('each is planted, sown and first picked as its record says', !wrong.length, wrong);

// ── photos ──
const store = fs.readFileSync(path.join(tests, 'photo-store-ids.txt'), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')), catalog = { photos: Object.fromEntries(store.map(id => [id, {}])) };
// The store has no photo of these yet. One that gets a photo is taken off this list.
const WAITING = ['ginger', 'sunchokes', 'turnip_storage', 'tarragon', 'peonies', 'anemone', 'callas'];
const none = C.list.filter(c => !c.photo).map(c => c.id);
check('every crop has a photo in the store, but for those known to wait for one', JSON.stringify(none.slice().sort()) === JSON.stringify(WAITING.slice().sort()), none);
check('a photo is one the store has', C.list.every(c => !c.photo || store.includes(c.photo)), C.list.filter(c => c.photo && !store.includes(c.photo)));
check('and the one the planner finds for the crop once it is in a plan', C.list.every(c => !c.photo || T.cropStoreId(c, catalog) === c.photo), C.list.filter(c => c.photo && T.cropStoreId(c, catalog) !== c.photo).map(c => [c.id, c.photo, T.cropStoreId(c, catalog)]));
finished = true;
