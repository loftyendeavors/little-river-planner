'use strict';
// Fast checks for shared variety photo store matching, white side-band detection,
// square cropping, and grower-upload protection (js/thumbs.js, #753).
// usage: node thumbs_test.cjs <repo-dir>
const path = require('node:path');
const REPO = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const T = require(path.join(REPO, 'js/thumbs.js'));

const results = [];
const fail = [];
let finished = false;
let stopped = '';
process.on('uncaughtException', e => {
  stopped = String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ');
  process.exit(1);
});
process.on('exit', () => {
  if (!finished) {
    results.push(`FAIL (stopped early) ${stopped}`);
    fail.push('(stopped early)');
  }
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
});
function check(name, ok, detail) {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`);
  if (!ok) {
    fail.push(name);
    process.exitCode = 1;
  }
}

// 1. Variety name cleaning & slugging matches chef/fixture/make-fixture.cjs across tricky farm varieties.
const cases = [
  ['Kardinata', 'v_kardinata'],
  ['Katrina Mini Cucumber Seed | Non-Treated | Paramount', 'v_katrina'],
  ['Cucumber Snack F1 Seed', 'v_snack'],
  ['Cucumber Snack Seed', 'v_snack'],
  ['Deltastar F1 Mini Cucumber', 'v_deltastar'],
  ['Deltastar Mini Cucumber', 'v_deltastar'],
  ['Cucumber Sweet Success F1 Seed', 'v_sweet_success'],
  ['Bean Dawson Seed', 'v_dawson'],
  ['Aji Dulce 1 Pepper Seeds', 'v_aji_dulce'],
  ['Lisianthus - Macheriena White', 'v_macheriena_white'],
  ['Expertise Salanova® – Hydroponic Green Sweet Crisp', 'v_salanova_green_sweet_crisp'],
  ['Expertise Salanova – Hydroponic Green Sweet Crisp', 'v_salanova_green_sweet_crisp'],
  ['Renee Prospera® Active DMR', 'v_prospera_renee'],
  ['Renee Prospera Active DMR', 'v_prospera_renee'],
  ['Doron Prospera® Active DMR', 'v_prospera_doron'],
  ['Vincent®s Fresh DMR', 'v_vincent_s_fresh'],
  ['Vincents Fresh DMR', 'v_vincent_s_fresh'],
  ['Ouachita Thornless Blackberry', 'v_ouachita'],
  ['Prime-Ark® Freedom Primocane Blackberry', 'v_prime_ark_freedom'],
  ['Sweet-Ark™ Ponca Blackberry', 'v_sweet_ark_ponca'],
  ['Orange Sparky XSL F1', 'v_orange_sparky'],
  ['Orange Sparky XSL', 'v_orange_sparky'],
  ['Chameleon Kale', 'v_chameleon'],
  ['Nabai Spring Pak Choi', 'v_nabai'],
  ['Cuisse de Poulet Shallot', 'v_cuisse_de_poulet_shallot'],
  ['Rose\u0301', 'v_rose'],
  ['Ros\u00e9', 'v_rose'],
  ['Mini Napa #2', 'v_mini_napa_2'],
  ["Dragon's Tongue", 'v_dragon_s_tongue'],
  ['Super Sugar Snap', 'v_super_sugar_snap'],
  ['Bristol F1', 'v_bristol'],
  ['Oranos F1', 'v_oranos'],
  ['Mellow Star', 'v_mellow_star']
];
const mismatches = cases.filter(([name, want]) => T.storeIdFor(name) !== want).map(([name, want]) => ({ name, want, got: T.storeIdFor(name) }));
check('storeIdFor matches chef make-fixture tidy+slug across special and accented variety names', mismatches.length === 0, mismatches);

const longSlug = T.storeIdFor('A Very Long Variety Name Exceeding Forty Characters Easily Here');
check('storeIdFor caps slug at 40 characters after v_', longSlug.startsWith('v_') && longSlug.length === 42, longSlug);

// 2. Catalog lookup: v_ match, microgreen m_ fallback, 640 preferred over original, version query, unlisted refused.
const catalog = {
  photos: {
    v_kardinata: { 640: [640, 425], 1280: [1280, 850] },
    v_nabai: { original: [1222, 1222] },
    v_dawson: { original: [800, 800], 640: [640, 640] },
    v_only1280: { 1280: [1280, 850] },
    m_spicy_greens: { 640: [640, 425], 1280: [1280, 850] }
  },
  versions: {
    v_kardinata: { 640: 'etag-k1' },
    v_nabai: { original: 'etag-n1' }
  }
};
const fKard = T.storeFileFor(catalog, T.storeIdFor('Kardinata', { method: 'TP' }, catalog), 'https://photos.example');
check('storeFileFor picks 640 JPEG with version tag when indexed',
  !!fKard && fKard.size === '640' && fKard.url === 'https://photos.example/photos/v_kardinata-640.jpg?v=etag-k1',
  fKard);

const fDawson = T.storeFileFor(catalog, T.storeIdFor('Bean Dawson Seed', { method: 'DS' }, catalog), 'https://photos.example');
check('storeFileFor prefers 640 over original when both exist',
  !!fDawson && fDawson.size === '640' && fDawson.url === 'https://photos.example/photos/v_dawson-640.jpg',
  fDawson);

const fNabai = T.storeFileFor(catalog, T.storeIdFor('Nabai Spring Pak Choi', { method: 'TP' }, catalog), 'https://photos.example');
check('storeFileFor falls back to original route when 640 is absent',
  !!fNabai && fNabai.size === 'original' && fNabai.url === 'https://photos.example/photos/v_nabai-original?v=etag-n1',
  fNabai);

const microId = T.storeIdFor('Spicy Greens', { method: 'MICRO', name: 'Spicy Greens', unit: 'tray' }, catalog);
const nonMicroId = T.storeIdFor('Spicy Greens', { method: 'DS', name: 'Spicy Greens', unit: 'lb' }, catalog);
check('storeIdFor matches m_ ids for microgreens only', microId === 'm_spicy_greens' && nonMicroId === '', { microId, nonMicroId });

check('storeFileFor rejects unlisted ids and entries without 640 or original',
  T.storeFileFor(catalog, 'v_missing', 'https://photos.example') === null &&
  T.storeFileFor(catalog, 'v_only1280', 'https://photos.example') === null &&
  T.storeIdFor('__proto__', null, catalog) === '',
  { missing: T.storeFileFor(catalog, 'v_missing', 'https://photos.example'), only1280: T.storeFileFor(catalog, 'v_only1280', 'https://photos.example') });

// 3. White side-band detection (>97% near-white columns) and square-center crop box.
function makeRgba(w, h, fill) {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fill(x, y);
      const i = (y * w + x) * 4;
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = 255;
    }
  }
  return buf;
}
const fullBleed = makeRgba(64, 43, () => [180, 60, 40]);
check('detectBands returns [0, 0] for a full-bleed photo', JSON.stringify(T.detectBands(fullBleed, 64, 43)) === '[0,0]', T.detectBands(fullBleed, 64, 43));

const symPadded = makeRgba(64, 43, x => (x < 10 || x >= 54 ? [250, 250, 250] : [180, 50, 40]));
const symBands = T.detectBands(symPadded, 64, 43);
const symBox = T.cropBox(640, 425, symBands, true);
check('detectBands trims symmetric white side bands and centers square inside remaining image',
  symBands[0] > 0.15 && symBands[1] > 0.15 && symBox.sx >= 100 && symBox.sx + symBox.sw <= 540 && symBox.sw === symBox.sh,
  { symBands, symBox });

const asymPadded = makeRgba(64, 43, (x, y) => {
  if (x < 16 || x >= 51) return y === 0 ? [120, 120, 120] : [245, 245, 245];   // 1 speck out of 43 (<3%) still counts as white band
  return [40, 150, 60];
});
const asymBands = T.detectBands(asymPadded, 64, 43);
const asymBox = T.cropBox(640, 425, asymBands, true);
check('detectBands handles asymmetric white bands (>97% threshold) and keeps square inside narrower inner width',
  asymBands[0] > 0.24 && asymBands[1] > 0.18 && asymBox.sx >= 160 && asymBox.sx + asymBox.sw <= 510 && asymBox.sw === asymBox.sh && asymBox.sy > 0,
  { asymBands, asymBox });

const oneCol = makeRgba(64, 43, x => (x === 0 || x === 63 ? [255, 255, 255] : [80, 110, 60]));
check('detectBands ignores a 1-column white edge', JSON.stringify(T.detectBands(oneCol, 64, 43)) === '[0,0]', T.detectBands(oneCol, 64, 43));

const allWhite = makeRgba(64, 43, () => [255, 255, 255]);
const whiteBox = T.cropBox(640, 425, T.detectBands(allWhite, 64, 43), true);
check('detectBands caps at w/3 so an all-white image never collapses to zero width', whiteBox.sw >= 180 && whiteBox.sw === whiteBox.sh, whiteBox);

const sqBox = T.cropBox(600, 600, [0, 0], true);
check('cropBox preserves full square frame without cropping supplier marks',
  sqBox.sx === 0 && sqBox.sy === 0 && sqBox.sw === 600 && sqBox.sh === 600,
  sqBox);

// 4. Grower-upload protection and refresh decisions (canUseStore).
const uriA = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
const uriB = 'data:image/jpeg;base64,/9j/4AAQSkZJRgBBBBBBBBBBBBB/';
const sigA = T.thumbSig(uriA);
check('canUseStore fills a variety with no thumbnail', T.canUseStore('', null, fKard) === 'use');
check('canUseStore never overwrites an existing thumbnail with no origin record',
  T.canUseStore(uriA, null, fKard) === 'skip');
check('canUseStore never overwrites an existing thumbnail when origin record lacks a signature',
  T.canUseStore(uriA, { k: 'fetch', u: 'https://old.invalid/kardinata.jpg' }, fKard) === 'skip');
check('canUseStore never overwrites a grower-picked thumbnail even with a new rev',
  T.canUseStore(uriA, { k: 'own', s: sigA }, fKard) === 'skip');
check('canUseStore skips when current store photo matches id, size and rev',
  T.canUseStore(uriA, { k: 'store', id: 'v_kardinata', sz: '640', rev: 'etag-k1', s: sigA }, fKard) === 'skip');
check('canUseStore refreshes when store rev changes on an untouched store photo',
  T.canUseStore(uriA, { k: 'store', id: 'v_kardinata', sz: '640', rev: 'etag-old', s: sigA }, fKard) === 'use');
check('canUseStore upgrades when 640 becomes available over an untouched original',
  T.canUseStore(uriA, { k: 'store', id: 'v_dawson', sz: 'original', rev: '', s: sigA }, fDawson) === 'use');
check('canUseStore upgrades a prior supplier fetch with matching signature to the store photo',
  T.canUseStore(uriA, { k: 'fetch', u: 'https://old.example/x.jpg', s: sigA }, fKard) === 'use');
check('canUseStore detects an external replacement (synced grower upload) and protects it',
  T.canUseStore(uriB, { k: 'store', id: 'v_kardinata', sz: '640', rev: 'etag-old', s: sigA }, fKard) === 'protect');

// 5. A variety with no photo of its own shows its crop's, and the two are never mixed up.
const cropCat = { photos: { v_contessa: { 640: [640, 425] }, bok_choy: { 640: [640, 425] }, m_radish: { 640: [640, 425] }, v_donato: { 640: [640, 425] }, v_banana: { 640: [640, 425] }, nasturtium: { 640: [640, 425] } } };
const cropIds = [{ id: 'tomato', name: 'Heirlooms' }, { id: 'c_1', name: 'Tomato (Bush)' }, { id: 'c_2', name: 'Pak Choi' }, { id: 'mg_radish', name: 'Micro · Radish', method: 'MICRO' }, { id: 'c_3', name: 'Sweet potato' }, { id: 'c_4', name: 'Micro - Nasturtium', method: 'MICRO' }].map(c => T.cropStoreId(c, cropCat));
check('a crop finds its photo by id or by its whole name, and a microgreen never takes the grown plant\'s',
  JSON.stringify(cropIds) === JSON.stringify(['v_contessa', 'v_contessa', 'bok_choy', 'm_radish', '', '']), cropIds);
// The ids the shared store has, one a line. Its own list is chef/fixture/photos.txt on chef-link/stage-1: a photo is added there first, then here.
const stored = { photos: Object.fromEntries(require('node:fs').readFileSync(path.join(__dirname, 'photo-store-ids.txt'), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(id => [id, { 640: [640, 425] }])) };
const { crops: library } = require(path.join(REPO, 'js/library.js')), bare = library.filter(c => !T.cropStoreId(c, stored)).map(c => c.name);
check('every crop of the library has a photo in the store', library.length > 60 && !bare.length, bare);
const named = { 'Blueberry': 'blueberries', 'Radishes': 'v_donato', 'Cherry tomatoes': 'v_attracta', 'Poppy': 'poppies', 'Hot pepper': 'hot_peppers', 'Sweet potato': 'sweet_potatoes', 'Head lettuce': 'v_higgs_salanova_green_butter', 'Pea shoots': '' };
const found = Object.fromEntries(Object.keys(named).map(name => [name, T.cropStoreId({ id: 'c_9', name }, stored)]));
check('a crop the grower adds finds its photo, said as one or as many', JSON.stringify(found) === JSON.stringify(named), found);
T.set({ own: uriA });
T.setCrops({ tomato: uriB });
T.index({ varieties: [{ id: 'own', cropId: 'kale', name: 'Own' }, { id: 'bare', cropId: 'tomato', name: 'Bare' }, { id: 'none', cropId: 'okra', name: 'None' }], plantings: [] });
check('a variety with no photo shows its crop\'s, and is still known to have none of its own',
  T.pic('own') === uriA && T.pic('bare') === uriB && T.pic(T.varietyOf('tomato')) === uriB && T.pic('none') === '' && T.get('bare') === '' && !T.has('bare') && Object.keys(T.all()).join() === 'own',
  { bare: T.pic('bare') === uriB, all: Object.keys(T.all()) });

finished = true;
