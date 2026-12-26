'use strict';
/* Crop guide checks (#495): js/cropguide.js is data only, every figure carries a source, review date and kind,
 * no figure is older than 18 months, nothing that can send to a controller accepts a starting value or opened: false
 * figure, no crop steering/climate/water-model figure table sits in any other file of js/, tomato advice matches the
 * Dec 16 guide while pepper and cucumber stay unchanged, and docs/crop-guide.md matches what tools/crop_guide_doc.cjs writes.
 * usage: node tests/cropguide_test.cjs <repo-or-app-dir> <plan.json> [doc-file]
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const [rootArg, planFile, docArg] = process.argv.slice(2);
const rootDir = path.resolve(rootArg || path.join(__dirname, '..'));
const docFile = path.resolve(docArg || path.join(rootDir, 'docs', 'crop-guide.md'));

const results = [];
let finished = false;
const t = (name, fn) => {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, detail: String((e && e.message) || e).slice(0, 400) });
  }
};
process.on('exit', () => {
  const failed = results.filter(r => !r.ok).map(r => ({ name: r.name, detail: r.detail }));
  const passed = results.length - failed.length;
  if (!finished) {
    failed.push({ name: 'the test ran to its end' });
  }
  console.log(JSON.stringify({ passed, of: results.length, failed }));
});

global.window = global;
const req = f => require(path.resolve(rootDir, 'js', f));
const G = req('cropguide.js');
const C = req('climate.js');
const Lib = req('library.js');
const E = req('engine.js');
const IO = req('planio.js');
const F = req('farmcore.js');
const K = req('walklog.js');
const docTool = require(path.resolve(__dirname, '..', 'tools', 'crop_guide_doc.cjs'));

const rawPlan = planFile ? JSON.parse(fs.readFileSync(planFile, 'utf8')) : null;
const plan = rawPlan ? (rawPlan.format ? IO.unpack(rawPlan) : IO.split(rawPlan).core) : null;
const eng = plan ? E.create(plan, Lib) : null;
const HA = 'g-house-a';
const HB = 'g-house-b';
const TUN = 'g-tunnel';
const DATE = '2027-05-13';

/* Strip JS line and block comments while keeping strings intact (same approach as glossary_test.cjs). */
function stripComments(text) {
  let out = '';
  let q = null;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const n = text[i + 1];
    if (q) {
      out += c;
      if (c === '\\') {
        out += n || '';
        i += 2;
        continue;
      }
      if (c === q || (c === '\n' && q !== '`')) {
        q = null;
      }
    } else if (c === '/' && n === '/') {
      while (i < text.length && text[i] !== '\n') {
        i++;
      }
      continue;
    } else if (c === '/' && n === '*') {
      const endIdx = text.indexOf('*/', i + 2);
      const end = endIdx < 0 ? text.length : endIdx + 2;
      out += text.slice(i, end).replace(/[^\n]/g, '');
      i = end;
      continue;
    } else {
      if (c === '"' || c === "'" || c === '`') {
        q = c;
      }
      out += c;
    }
    i++;
  }
  return out;
}

function isRealDate(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return false;
  }
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/* Add calendar months, clamping to the target month's last day (e.g. Aug 31 + 18 months -> Feb 28/29). */
function addMonths(isoDate, months) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const totalMonths = y * 12 + (m - 1) + months;
  const ny = Math.floor(totalMonths / 12);
  const nm = totalMonths % 12;
  const lastDay = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  const nd = Math.min(d, lastDay);
  return `${String(ny).padStart(4, '0')}-${String(nm + 1).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
}

function isStale(checked, asOf) {
  if (!isRealDate(checked) || !isRealDate(asOf)) {
    return true;
  }
  return asOf > addMonths(checked, 18);
}

function todayIso() {
  if (process.env.LRF_CROP_GUIDE_AS_OF) {
    return process.env.LRF_CROP_GUIDE_AS_OF;
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

/* Collect every figure entry across crops, kcOnly, problems and work; also fail on any raw numeric value outside a figure entry. */
function collectEntries(guide) {
  const entries = [];
  const strayNumbers = [];
  const cropSections = ['climate', 'bounds', 'humidity', 'stages', 'plant', 'water', 'feed', 'levers', 'end'];
  const allowedPlainPlantKeys = new Set(['measure', 'paceField']);

  function scanGroup(prefix, group, isPlant) {
    if (!group || typeof group !== 'object') {
      return;
    }
    for (const [key, val] of Object.entries(group)) {
      const p = `${prefix}.${key}`;
      if (isPlant && allowedPlainPlantKeys.has(key)) {
        if (typeof val === 'number') {
          strayNumbers.push(p);
        }
        continue;
      }
      if (val && typeof val === 'object' && !Array.isArray(val) && 'value' in val) {
        entries.push({ path: p, entry: val, hasValue: true });
      } else if (typeof val === 'number' || (Array.isArray(val) && val.some(x => typeof x === 'number'))) {
        strayNumbers.push(p);
      } else if (val && typeof val === 'object') {
        strayNumbers.push(`${p} (object without figure metadata)`);
      }
    }
  }

  for (const [crop, obj] of Object.entries(guide.crops || {})) {
    for (const sec of cropSections) {
      scanGroup(`crops.${crop}.${sec}`, obj[sec], sec === 'plant');
    }
  }
  for (const [crop, obj] of Object.entries(guide.kcOnly || {})) {
    scanGroup(`kcOnly.${crop}.water`, obj.water, false);
  }
  for (const [code, obj] of Object.entries(guide.problems || {})) {
    entries.push({ path: `problems.${code}`, entry: obj, hasValue: false });
  }
  for (const [id, obj] of Object.entries(guide.work || {})) {
    entries.push({ path: `work.${id}`, entry: obj, hasValue: false });
  }
  return { entries, strayNumbers };
}

function validateEntry({ path: p, entry }) {
  const errs = [];
  const validKinds = Object.keys(G.KINDS || {});
  if (!validKinds.includes(entry.kind)) {
    errs.push(`${p}: invalid kind ${JSON.stringify(entry.kind)}`);
  }
  if (!isRealDate(entry.checked)) {
    errs.push(`${p}: missing or invalid checked date ${JSON.stringify(entry.checked)}`);
  }
  if (entry.kind === 'sourced') {
    if (!Array.isArray(entry.source) || !entry.source.length) {
      errs.push(`${p}: sourced entry needs a non-empty source key array`);
    } else {
      for (const k of entry.source) {
        const meta = G.SOURCES && G.SOURCES[k];
        if (!meta || typeof meta.name !== 'string' || !meta.name.trim()) {
          errs.push(`${p}: unknown or unnamed source key ${JSON.stringify(k)}`);
        }
      }
    }
    if (typeof entry.opened !== 'boolean') {
      errs.push(`${p}: sourced entry must carry boolean opened`);
    }
  } else {
    const okStr = typeof entry.source === 'string' && entry.source.trim().length > 0;
    const okArr = Array.isArray(entry.source) && entry.source.length > 0 && entry.source.every(k => G.SOURCES && G.SOURCES[k] && G.SOURCES[k].name);
    if (!okStr && !okArr) {
      errs.push(`${p}: missing source`);
    }
  }
  return errs;
}

// ── 1. Data-only invariant ──
t('js/cropguide.js is data only: no functions anywhere in its export', () => {
  const fns = [];
  const walk = (val, p) => {
    if (typeof val === 'function') {
      fns.push(p);
      return;
    }
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        walk(v, `${p}.${k}`);
      }
    }
  };
  walk(G, 'LRFCropGuide');
  assert.deepEqual(fns, []);
  assert.deepEqual(Object.keys(G.KINDS).sort(), ['learned', 'owner', 'sourced', 'starting']);
});

// ── 2. Every figure carries source, date, kind (and opened when sourced) ──
t('every figure in js/cropguide.js carries a valid kind, source and real review date, and sourced figures carry opened', () => {
  const { entries, strayNumbers } = collectEntries(G);
  assert.ok(entries.length >= 60, `expected >= 60 guide entries, got ${entries.length}`);
  assert.deepEqual(strayNumbers, [], `unwrapped values: ${strayNumbers.join(', ')}`);
  const errors = [];
  for (const item of entries) {
    errors.push(...validateEntry(item));
  }
  assert.deepEqual(errors, []);
});

// ── 3. 18-month review freshness ──
t('no figure in js/cropguide.js is older than 18 months, and the staleness check fails past 18 months', () => {
  const asOf = todayIso();
  const { entries } = collectEntries(G);
  const stale = entries.filter(({ entry }) => isStale(entry.checked, asOf)).map(({ path: p, entry }) => `${p} (${entry.checked})`);
  assert.deepEqual(stale, [], `stale entries as of ${asOf}: ${stale.join(', ')}`);
  assert.equal(isStale('2025-06-16', '2026-12-16'), false, 'exactly 18 months is still fresh');
  assert.equal(isStale('2025-06-15', '2026-12-16'), true, '18 months and 1 day is stale');
  assert.equal(isStale('2024-08-31', '2026-02-28'), false, 'Aug 31 + 18 months clamps to Feb 28');
  assert.equal(isStale('2024-08-31', '2026-03-01'), true, 'day after clamped 18 months is stale');
});

// ── 4. Dec 16 tomato figures and marks ──
t('every tomato figure from the Dec 16 guide carries kind sourced, checked 2026-12-15 and opened false', () => {
  const tom = G.crops.tomato;
  const required = [
    ['climate.mean24', tom.climate.mean24, { dull: [64, 65], bright: [72, 75] }],
    ['climate.night', tom.climate.night, { dull: [62, 63], bright: [64, 65] }],
    ['climate.dayHeat', tom.climate.dayHeat, { dull: 66, bright: 70 }],
    ['climate.dayVent', tom.climate.dayVent, { dull: 70, bright: 75 }],
    ['climate.dayAir', tom.climate.dayAir, { dull: [66, 70], bright: [75, 80] }],
    ['climate.leanStep', tom.climate.leanStep, 3],
    ['climate.paceStep', tom.climate.paceStep, [2, 3]],
    ['bounds.flowerFloor', tom.bounds.flowerFloor, 60],
    ['bounds.dayFloweringMin', tom.bounds.dayFloweringMin, 64],
    ['bounds.flowerDrop', tom.bounds.flowerDrop, [55, 95]],
    ['bounds.blossomSunInjury', tom.bounds.blossomSunInjury, 84],
    ['bounds.dayCeiling', tom.bounds.dayCeiling, 85],
    ['bounds.rootZone', tom.bounds.rootZone, { min: 61, best: [64, 70] }],
    ['humidity.aimRh', tom.humidity.aimRh, [75, 85]],
    ['humidity.aimHd', tom.humidity.aimHd, [3, 7]],
    ['humidity.minHd', tom.humidity.minHd, 3],
    ['humidity.maxRh', tom.humidity.maxRh, 90],
    ['stages.settle', tom.stages.settle, { start: [73, 77], holdDays: [1, 2], stepDownPerDay: 2, endTemp: 66 }],
    ['plant.stem', tom.plant.stem, [10, 12]],
    ['plant.paceTarget', tom.plant.paceTarget, { leavesPerWeek: 3, trussesPerWeek: 1 }],
    ['water.depletionP', tom.water.depletionP, { p: 0.40, refEtcMm: 5, slope: 0.04 }]
  ];
  for (const [label, fig, expectedVal] of required) {
    assert.ok(fig, `missing ${label}`);
    assert.deepEqual(fig.value, expectedVal, `${label} value`);
    assert.equal(fig.kind, 'sourced', `${label} kind`);
    assert.equal(fig.checked, '2026-12-15', `${label} checked`);
    assert.equal(fig.opened, false, `${label} opened`);
  }
  assert.equal(tom.fruitLoad, undefined, 'fruit load is out of scope');
  assert.equal(tom.leafTests, undefined, 'leaf tests are out of scope');
  assert.equal(tom.sap, undefined, 'sap is out of scope');
});

// ── 5. Controller send gate (opened: false and starting value refused) ──
t('nothing that can send to a controller accepts an opened: false or starting value figure', () => {
  assert.ok(C.sendBlocker('tomato', 'x', { kind: 'starting' }), 'starting value is blocked');
  assert.ok(C.sendBlocker('tomato', 'x', { kind: 'sourced', opened: false }), 'opened: false is blocked');
  assert.ok(C.sendBlocker('tomato', 'x', { kind: 'sourced' }), 'missing opened is blocked');
  assert.equal(C.sendBlocker('pepper', 'x', { kind: 'sourced', opened: true }), null, 'sourced + opened: true passes');
  assert.equal(C.sendBlocker('tomato', 'x', { kind: 'owner' }), null, 'owner figure passes');
  assert.equal(C.sendBlocker('tomato', 'x', { kind: 'learned' }), null, 'learned figure passes');

  const isBlocked = fig => !fig || fig.kind === 'starting' || (fig.kind === 'sourced' && fig.opened !== true);
  const unitFor = (crop, ageDays) => ({ id: `climate:${crop}`, occupants: [{ plantingId: 'p1', crop, weight: 100, ageDays, method: 'soil' }] });

  for (const crop of Object.keys(G.crops)) {
    const gc = G.crops[crop];
    for (const daysIn of [0, 3, 30]) {
      const settling = C.settleTemp(gc.stages.settle.value, daysIn) !== null;
      for (const sun of [0, 0.5, 1]) {
        for (const lean of [-2, 0, 2]) {
          const tilt = gc.climate.leanStep.value ? lean : 0;
          const adv = C.advise({ crop, daysIn, sun, lean });
          const advEntries = settling
            ? [gc.stages.settle]
            : [
                gc.climate.night,
                gc.climate.dayVent,
                ...(gc.climate.dayHeat ? [gc.climate.dayHeat] : []),
                gc.bounds.dayCeiling,
                ...(gc.bounds.dayFloweringMin ? [gc.bounds.dayFloweringMin] : []),
                ...(tilt ? [gc.climate.leanStep] : [])
              ];
          const advShouldBlock = advEntries.some(isBlocked);
          assert.equal(adv.canSend, !advShouldBlock, `advise.canSend mismatch for ${crop} daysIn=${daysIn} sun=${sun} lean=${lean}`);
          assert.equal(adv.blockedBy.length > 0, advShouldBlock, `advise.blockedBy mismatch for ${crop}`);

          // the week's move is refused by its own figure in the guide, whichever move it is
          for (const key of lean ? [] : [null, 'leanStep', 'paceStep', 'coolStep', 'nightStep', 'dayStep']) {
            if (key && !gc.climate[key]) {
              continue;
            }
            const step = key && { id: 'days', night: 0, day: 1, crop, path: `climate.${key}` };
            const clim = F.climateFor(unitFor(crop, daysIn), { sun, step });
            const fakeWeek = { gardenId: `g-${crop}`, date: DATE, move: { first: { lands: {} } }, envelope: F.climateEnvelope(unitFor(crop, daysIn), { step }), rows: { climate: clim } };
            const houses = F.toHouses(fakeWeek);
            const allEntries = [
              ...advEntries,
              gc.bounds.flowerFloor || gc.bounds.flowerDrop,
              gc.bounds.flowerDrop,
              ...(key ? [gc.climate[key]] : [])
            ];
            const shouldBlock = allEntries.some(isBlocked);
            assert.equal(clim.canSend, !shouldBlock, `climateFor.canSend mismatch for ${crop} daysIn=${daysIn} step=${key}`);
            assert.equal(houses.canSend, !shouldBlock, `toHouses.canSend mismatch for ${crop} daysIn=${daysIn} step=${key}`);
            assert.equal(houses.blockedBy.length > 0, shouldBlock, `toHouses.blockedBy mismatch for ${crop}`);
          }
        }
      }
    }
  }

  // Explicit spot assertions on tomato (opened: false) vs pepper/cucumber (starting paceStep)
  const tomAdv = C.advise({ crop: 'tomato', daysIn: 30, sun: 0 });
  assert.equal(tomAdv.canSend, false);
  assert.ok(tomAdv.blockedBy.every(b => b.opened === false));

  const pepPace0 = F.climateFor(unitFor('pepper', 30), { sun: 0.5 });
  const pepPace1 = F.climateFor(unitFor('pepper', 30), { sun: 0.5, step: { id: 'faster', night: 1, day: 1, crop: 'pepper', path: 'climate.paceStep' } });
  assert.equal(pepPace0.canSend, true);
  assert.equal(pepPace1.canSend, false);
  assert.ok(pepPace1.blockedBy.some(b => b.path === 'climate.paceStep' && b.kind === 'starting'));

  const mixedUnit = {
    id: 'climate:mix',
    occupants: [
      { plantingId: 'p1', crop: 'tomato', weight: 100, ageDays: 30, method: 'soil' },
      { plantingId: 'p2', crop: 'pepper', weight: 100, ageDays: 30, method: 'soil' }
    ]
  };
  assert.equal(F.climateFor(mixedUnit, { sun: 0.5 }).canSend, false);
});

// ── 6. No crop steering/climate/water-model figure table in any other js/ file ──
t('no crop steering, climate or water-model figure table sits in any other file of js/', () => {
  const jsDir = path.join(rootDir, 'js');
  const skipFiles = new Set([
    'cropguide.js',
    'library.js',    // planting spacing / DTM / yield library (not steering/climate)
    'guide.js',      // DTM published-guide check (not steering/climate)
    'waterfeed.js',  // fertility EC/pH crop targets (outside #495 scope)
    'built.js',
    'pwa.js',
    'reader.js',
    'zip.js'
  ]);
  const findings = [];
  const cropUrls = [
    'nevegetable.org',
    'alberta.ca',
    'purdue.edu',
    'extension.psu.edu',
    'missouristate.edu',
    'publications.gov.on.ca',
    'greenhousecanada.com',
    'uvm.edu',
    'issuu.com',
    'ars.usda.gov'
  ];

  const climateCode = stripComments(fs.readFileSync(path.join(jsDir, 'climate.js'), 'utf8'));
  for (const url of cropUrls) {
    if (climateCode.includes(url)) {
      findings.push(`js/climate.js still holds crop source URL ${url}`);
    }
  }
  if (/\bconst\s+recipes\s*=\s*\{\s*tomato\s*:/.test(climateCode) || /\bnight\s*:\s*\[\s*\d/.test(climateCode)) {
    findings.push('js/climate.js still holds inline crop recipe figures');
  }

  const farmcoreCode = stripComments(fs.readFileSync(path.join(jsDir, 'farmcore.js'), 'utf8'));
  if (/\bconst\s+PROFILES\s*=\s*\{\s*tomato\s*:/.test(farmcoreCode)) {
    findings.push('js/farmcore.js still holds inline PROFILES');
  }
  if (/\bconst\s+KC\s*=\s*\{\s*tomato\s*:/.test(farmcoreCode)) {
    findings.push('js/farmcore.js still holds inline KC');
  }
  if (/\bconst\s+DEPLETION_P\s*=\s*\{\s*tomato\s*:/.test(farmcoreCode)) {
    findings.push('js/farmcore.js still holds inline DEPLETION_P');
  }
  if (/\bconst\s+PROBLEMS\s*=\s*\{\s*edema\s*:/.test(farmcoreCode)) {
    findings.push('js/farmcore.js still holds inline PROBLEMS');
  }
  if (/\bconst\s+CROP_WORK\s*=\s*\{\s*thinClusters\s*:/.test(farmcoreCode)) {
    findings.push('js/farmcore.js still holds inline CROP_WORK');
  }
  if (/\bconst\s+size\s*=\s*\d/.test(farmcoreCode)) {
    findings.push('js/farmcore.js hardcodes the size of a climate move');
  }

  // Broad check across every other js/ file: no crop-keyed numeric table ({ tomato: ..., pepper: ... } or { tomato: ..., cucumber: ... })
  const cropTableRe = /\{\s*tomato\s*:\s*(?:\d|\.\d|\[|\{[^}]*\d)[\s\S]{0,600}?\b(?:pepper|cucumber)\s*:\s*(?:\d|\.\d|\[|\{[^}]*\d)/;
  for (const name of fs.readdirSync(jsDir).filter(f => f.endsWith('.js') && !skipFiles.has(f))) {
    const code = stripComments(fs.readFileSync(path.join(jsDir, name), 'utf8'));
    if (cropTableRe.test(code)) {
      findings.push(`js/${name} defines an inline crop figure table`);
    }
  }

  // index.html loads js/cropguide.js before js/climate.js and js/farmcore.js
  const htmlPath = path.join(rootDir, 'index.html');
  if (fs.existsSync(htmlPath)) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    const iGuide = html.indexOf('<script src="js/cropguide.js"></script>');
    const iClimate = html.indexOf('<script src="js/climate.js"></script>');
    const iCore = html.indexOf('<script src="js/farmcore.js"></script>');
    if (iGuide < 0 || iGuide > iClimate || iGuide > iCore) {
      findings.push('index.html must load js/cropguide.js before js/climate.js and js/farmcore.js');
    }
  }

  assert.deepEqual(findings, []);
});

// ── 7. Tomato advice follows Dec 16 guide ──
t('tomato advice matches the Dec 16 guide on dull, mixed and bright days, settling ramp, pace step and bounds', () => {
  const dull = C.advise({ crop: 'tomato', daysIn: 30, sun: 0 });
  const mixed = C.advise({ crop: 'tomato', daysIn: 30, sun: 0.5 });
  const bright = C.advise({ crop: 'tomato', daysIn: 30, sun: 1 });
  assert.deepEqual([dull.targets.night, dull.targets.dayHeat, dull.targets.day], [62.5, 66, 70]);
  assert.deepEqual([dull.targets.nightBand, dull.targets.mean24, dull.targets.dayAir], [[62, 63], [64, 65], [66, 70]]);
  assert.deepEqual([mixed.targets.night, mixed.targets.dayHeat, mixed.targets.day], [63.5, 68, 72.5]);
  assert.deepEqual([bright.targets.night, bright.targets.dayHeat, bright.targets.day], [64.5, 70, 75]);
  assert.deepEqual([bright.targets.nightBand, bright.targets.mean24, bright.targets.dayAir], [[64, 65], [72, 75], [75, 80]]);

  // Settling ramp: 75, 75, 73, 71, 69, 67, 66, then picking on day 7
  const ramp = [0, 1, 2, 3, 4, 5, 6].map(d => {
    const a = C.advise({ crop: 'tomato', daysIn: d, sun: 1 });
    assert.equal(a.settling, true);
    assert.equal(a.targets.night, a.targets.day);
    assert.equal(a.targets.dayHeat, a.targets.day);
    return a.targets.day;
  });
  assert.deepEqual(ramp, [75, 75, 73, 71, 69, 67, 66]);
  assert.equal(C.advise({ crop: 'tomato', daysIn: 7, sun: 1 }).settling, false);

  // Advised set point never lets day air drop under dayHeat or dayFloor (64 °F); wide offsets flag day-band
  const wideDull = C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings: { h1t: 5, c1t: 3 } });
  assert.equal(wideDull.set.daysp1, 71);
  assert.ok(wideDull.starts.day.heat >= C.recipes.tomato.dayFloor && wideDull.starts.day.heat >= wideDull.targets.dayHeat);
  assert.deepEqual(wideDull.flags.find(f => f.code === 'day-band'), { code: 'day-band', low: 66, high: 74, vent: 70 });
  const wideBright = C.advise({ crop: 'tomato', daysIn: 30, sun: 1, settings: { h1t: 5, c1t: 3 } });
  assert.equal(wideBright.set.daysp1, 75);
  assert.deepEqual(wideBright.starts.day, { heat: 70, cool: 78 });
  assert.deepEqual(wideBright.flags.find(f => f.code === 'day-band'), { code: 'day-band', low: 70, high: 78, vent: 75 });
  const tightDull = C.advise({ crop: 'tomato', daysIn: 30, sun: 0, settings: { h1t: 2, c1t: 2 } });
  assert.deepEqual(tightDull.starts.day, { heat: 66, cool: 70 });
  assert.equal(tightDull.flags.some(f => f.code === 'day-band'), false);

  // Farmcore pace step (2.5 °F = middle of 2–3 °F) and flower/flowering floors (60 / 64 °F)
  const tomUnit = { id: 'climate:t', occupants: [{ plantingId: 'p1', crop: 'tomato', weight: 100, ageDays: 30, method: 'soil' }] };
  const by = n => ({ id: 'faster', night: n, day: n, crop: 'tomato', path: 'climate.paceStep' });
  const pPlus = F.climateFor(tomUnit, { sun: 0, step: by(2.5) });
  assert.deepEqual([pPlus.night.target, pPlus.dayHeat.target, pPlus.day.target, pPlus.night.layers.move], [65, 68.5, 72.5, 2.5]);
  const pMinus2 = F.climateFor(tomUnit, { sun: 0, step: by(-5) });
  assert.deepEqual([pMinus2.night.target, pMinus2.dayHeat.target, pMinus2.day.target], [60, 64, 65]);
  assert.equal(pMinus2.night.layers.protection, 2.5);
  assert.equal(pMinus2.dayHeat.layers.protection, 3);
  assert.deepEqual(F.climateEnvelope(tomUnit, {}), { night: [62.5, 64.5], day: [70, 75], dayHeat: [66, 70] });

  if (eng) {
    const wA = F.weekPlan({ engine: eng, gardenId: HA, date: DATE, state: { lastCheckin: DATE }, forecast: { sun: 0 } });
    const hA = F.toHouses(wA);
    assert.deepEqual([hA.night, hA.dayHeat, hA.day, hA.canSend], [62.5, 66, 70, false]);
    assert.deepEqual(hA.limits, { floor: 60, dayFloor: 64, ceiling: 85 });
  }
});

// ── 8. Pepper and cucumber unchanged ──
t('pepper and cucumber targets, bounds, settling, pace step, depletionP and Kc stay unchanged', () => {
  const held = { difst: '6:00', dayst: '8:00', nitst: '17:00', difsp1: 60, daysp1: 60, nitsp1: 60, h1t: 5, c1t: 3, alarm1l: 40 };

  const pepDull = C.advise({ crop: 'pepper', daysIn: 30, sun: 0, settings: held });
  const pepBright = C.advise({ crop: 'pepper', daysIn: 30, sun: 1, settings: held });
  const pepSettle = C.advise({ crop: 'pepper', daysIn: 3, sun: 1, settings: held });
  assert.deepEqual([pepDull.targets.night, pepDull.targets.day, pepDull.targets.dayHeat], [61, 70, undefined]);
  assert.deepEqual([pepBright.targets.night, pepBright.targets.day, pepBright.targets.dayHeat], [63, 75, undefined]);
  assert.deepEqual(pepDull.set, { daysp1: 67, nitsp1: 66, difsp1: 66 });
  assert.deepEqual(pepBright.set, { daysp1: 72, nitsp1: 68, difsp1: 68 });
  assert.deepEqual([pepSettle.settling, pepSettle.targets.night, pepSettle.targets.day], [true, 69, 69]);

  const cukeDull = C.advise({ crop: 'cucumber', daysIn: 30, sun: 0, settings: held });
  const cukeBright = C.advise({ crop: 'cucumber', daysIn: 30, sun: 1, settings: held });
  const cukeSettle = C.advise({ crop: 'cucumber', daysIn: 3, sun: 1, settings: held });
  assert.deepEqual([cukeDull.targets.night, cukeDull.targets.day, cukeDull.targets.dayHeat], [65, 77, undefined]);
  assert.deepEqual([cukeBright.targets.night, cukeBright.targets.day, cukeBright.targets.dayHeat], [71, 84, undefined]);
  assert.deepEqual(cukeDull.set, { daysp1: 74, nitsp1: 70, difsp1: 70 });
  assert.deepEqual(cukeBright.set, { daysp1: 81, nitsp1: 76, difsp1: 76 });
  assert.deepEqual([cukeSettle.settling, cukeSettle.targets.night, cukeSettle.targets.day], [true, 75, 75]);

  assert.deepEqual([G.crops.pepper.climate.paceStep.value, G.crops.cucumber.climate.paceStep.value], [1, 1]);
  assert.deepEqual([F.depletionP('pepper', 5), F.depletionP('cucumber', 5)], [0.3, 0.5]);
  assert.deepEqual(F.KC.pepper, { ini: 0.6, mid: 1.05, trellisedMid: 1.15, end: 0.9, stages: [25, 35, 40, 20] });
  assert.deepEqual(F.KC.cucumber, { ini: 0.6, mid: 1.0, trellisedMid: 1.15, end: 0.75, stages: [20, 30, 40, 15] });
  assert.deepEqual(F.KC.lettuce, { ini: 0.7, mid: 1.0, end: 0.95, stages: [20, 30, 15, 10] });

  if (eng) {
    const wB = F.weekPlan({ engine: eng, gardenId: HB, date: DATE, state: { lastCheckin: DATE }, forecast: { sun: 0.5 } });
    const hB = F.toHouses(wB);
    assert.equal(hB.dayHeat, undefined);
    assert.deepEqual(hB.limits, { floor: 65, ceiling: 80 });
    assert.equal(hB.canSend, true);

    const wT = F.weekPlan({ engine: eng, gardenId: TUN, date: DATE, state: { lastCheckin: DATE }, forecast: { sun: 0 } });
    const hT = F.toHouses(wT);
    assert.deepEqual([hT.night, hT.day, hT.dayHeat, hT.canSend], [65, 77, undefined, true]);
  }
});

// ── 9. docs/crop-guide.md stays in sync with js/cropguide.js ──
t('docs/crop-guide.md matches what tools/crop_guide_doc.cjs writes from js/cropguide.js', () => {
  assert.ok(fs.existsSync(docFile), `missing ${docFile}`);
  const actual = fs.readFileSync(docFile, 'utf8');
  const expected = docTool.render(G);
  assert.equal(actual, expected, 'docs/crop-guide.md has drifted from js/cropguide.js; run node tools/crop_guide_doc.cjs');
});

// ── 10. Walk problem names (#1087) ──
t('walk problem names (#1087): all 25 pests, diseases, wilt and unknown can be recorded, legacy pests stays, and only ghostSpot and grayMoldFruit carry air or water signals', () => {
  const added = [
    ['thrips', 'pest', null],
    ['aphids', 'pest', null],
    ['mites', 'pest', null],
    ['whitefly', 'pest', null],
    ['russetMites', 'pest', ['tomato']],
    ['broadMites', 'pest', ['pepper']],
    ['leafminers', 'pest', ['tomato']],
    ['caterpillars', 'pest', null],
    ['fungusGnats', 'pest', ['cucumber', 'pepper']],
    ['septoria', 'disease', ['tomato']],
    ['earlyBlight', 'disease', ['tomato']],
    ['lateBlight', 'disease', ['tomato']],
    ['bacterial', 'disease', ['tomato']],
    ['bactSpeck', 'disease', ['tomato']],
    ['bactSpot', 'disease', ['tomato', 'pepper']],
    ['tswv', 'disease', ['tomato', 'pepper']],
    ['ghostSpot', 'disease', ['tomato']],
    ['grayMoldFruit', 'disease', null],
    ['bacterialCanker', 'disease', ['tomato']],
    ['pith', 'disease', ['tomato']],
    ['rootRot', 'disease', null],
    ['angularLeafSpot', 'disease', ['cucumber']],
    ['gummyStem', 'disease', ['cucumber']],
    ['wilt', 'disorder', null],
    ['unknown', 'other', null]
  ];
  assert.equal(added.length, 25);

  for (const [code, problemKind, crops] of added) {
    const entry = G.problems[code];
    assert.ok(entry, `missing problem ${code}`);
    assert.equal(entry.problemKind, problemKind, `${code} problemKind`);
    assert.deepEqual(entry.crops || null, crops, `${code} crops`);
    const recorded = K.problem({}, HA, '2027-06-28', { code, bedId: 'house-a-2', severity: 'few', at: '2027-06-28T09:00:00.000Z' });
    assert.equal(recorded.walks[`${HA}|2027-06-28`].problems[`${code}|house-a-2`].code, code, `walklog accepts ${code}`);

    const sig = F.problemSignals([{ code, severity: 'few' }]);
    if (code === 'ghostSpot') {
      assert.deepEqual([sig.airDrier, sig.soilDrier, sig.noLater, sig.steadier, sig.lab], [true, false, false, false, false], 'ghostSpot signals');
    } else if (code === 'grayMoldFruit') {
      assert.deepEqual([sig.airDrier, sig.soilDrier, sig.noLater, sig.steadier, sig.lab], [true, false, true, false, false], 'grayMoldFruit signals');
    } else {
      assert.deepEqual([sig.airDrier, sig.soilDrier, sig.noLater, sig.steadier, sig.lab], [false, false, false, false, false], `${code} carries no air, water or lab signal`);
    }
    if (code === 'unknown') {
      assert.equal(entry.kind, 'owner', 'unknown carries kind owner');
      assert.deepEqual(sig.tasks, [], 'unknown adds no task');
    } else {
      assert.equal(entry.kind, 'sourced', `${code} carries kind sourced`);
      assert.equal(sig.tasks.length, 1, `${code} adds one task`);
    }
  }

  // Legacy pests code remains intact and recordable
  assert.equal(G.problems.pests.problemKind, 'pest');
  assert.equal(G.problems.pests.label, 'Insects or mites');
  const oldWalk = K.problem({}, HA, '2027-06-28', { code: 'pests', bedId: 'house-a-1', severity: 'few', at: '2027-06-28T09:00:00.000Z' });
  assert.equal(oldWalk.walks[`${HA}|2027-06-28`].problems['pests|house-a-1'].code, 'pests');
});

// ── 11. Walk feeding signs and fruit/flower troubles (#1088) ──
t('walk feeding signs and fruit troubles (#1088): all 16 can be recorded as disorders with no air, soil, water or lab signal, and none of the 10 feeding signs changes the feed row', () => {
  const feeding = [
    ['nDef', null, 'N'],
    ['pDef', null, 'P'],
    ['kDef', null, 'K'],
    ['yellowLower', null, 'Mg'],
    ['feDef', null, 'Fe'],
    ['mnDef', ['tomato'], 'Mn'],
    ['bDef', ['tomato'], 'B'],
    ['caDef', null, 'Ca'],
    ['sDef', null, 'S'],
    ['paleTop', ['pepper'], null]
  ];
  const fruitFlower = [
    ['sunscald', ['tomato', 'pepper']],
    ['zipper', ['tomato']],
    ['puffy', ['tomato']],
    ['blossomDrop', null],
    ['crooked', ['cucumber']],
    ['fruitYellow', ['cucumber']]
  ];
  assert.equal(feeding.length + fruitFlower.length, 16);
  assert.equal(G.problems.flowerDrop, undefined, 'flowers dropping is saved as blossomDrop, not flowerDrop');

  for (const [code, crops, element] of feeding) {
    const entry = G.problems[code];
    assert.ok(entry, `missing feeding problem ${code}`);
    assert.equal(entry.problemKind, 'disorder', `${code} problemKind`);
    assert.deepEqual(entry.crops || null, crops, `${code} crops`);
    assert.equal(entry.element || null, element, `${code} element`);
    assert.equal(entry.balance, undefined, `${code} must not set balance`);
    const recorded = K.problem({}, HA, '2027-06-28', { code, bedId: 'house-a-2', severity: 'patches', at: '2027-06-28T09:00:00.000Z' });
    assert.equal(recorded.walks[`${HA}|2027-06-28`].problems[`${code}|house-a-2`].code, code, `walklog accepts ${code}`);

    const sig = F.problemSignals([{ code, crop: 'tomato', severity: 'patches' }]);
    assert.deepEqual([sig.airDrier, sig.soilDrier, sig.noLater, sig.steadier, sig.lab, sig.leafy], [false, false, false, false, false, []], `${code} carries no steering, air, water or lab signal`);
    assert.equal(sig.tasks.length, 1, `${code} adds one task`);
    assert.equal(sig.tasks[0].kind, 'problem', `${code} task is kind problem`);
  }

  for (const [code, crops] of fruitFlower) {
    const entry = G.problems[code];
    assert.ok(entry, `missing fruit/flower problem ${code}`);
    assert.equal(entry.problemKind, 'disorder', `${code} problemKind`);
    assert.deepEqual(entry.crops || null, crops, `${code} crops`);
    assert.equal(entry.balance, undefined, `${code} must not set balance`);
    const recorded = K.problem({}, HA, '2027-06-28', { code, bedId: 'house-a-2', severity: 'few', at: '2027-06-28T09:00:00.000Z' });
    assert.equal(recorded.walks[`${HA}|2027-06-28`].problems[`${code}|house-a-2`].code, code, `walklog accepts ${code}`);

    const sig = F.problemSignals([{ code, crop: 'tomato', severity: 'few' }]);
    assert.deepEqual([sig.airDrier, sig.soilDrier, sig.noLater, sig.steadier, sig.lab, sig.leafy], [false, false, false, false, false, []], `${code} carries no air, water, lab or leafy signal`);
    assert.equal(sig.tasks.length, 1, `${code} adds one task`);
  }

  // Running the week with and without each of the 10 feeding signs keeps the feed row identical
  if (eng) {
    const fedEng = E.create({
      ...plan,
      lrfNext: {
        ...(plan.lrfNext || {}),
        waterFeed: {
          ...((plan.lrfNext || {}).waterFeed || {}),
          cropTargets: { tomato_in_ground: { feedMin: 2.0, feedMax: 3.0 } },
          fedBy: { [`garden:${HA}`]: 'd1' },
          dosatrons: { d1: { id: 'd1', name: 'House A feed', ratio: 100, ec: 2.2, tanks: { a: { gallons: 5, pounds: 4 } } } }
        }
      }
    }, Lib);
    const occ = F.units(fedEng, HA, '2027-06-28').climate.occupants;
    const bed2 = occ.find(o => o.bedId === 'house-a-2') || occ[0];
    const entries = occ.map(o => ({ plantingId: o.plantingId, varietyId: o.varietyId, headMm: 11 }));
    const common = {
      engine: fedEng,
      gardenId: HA,
      date: '2027-06-28',
      links: { [HA]: { method: 'bag' } },
      levers: ['climate', 'water', 'feed'],
      state: { lastCheckin: '2027-06-21' },
      forecast: { sun: 0.5 },
      feedWeek: { d1: { ppmAtEtc: 150, etcIn: 1, plannedIn: 1, ppmNow: 150, ratioNow: 100 } }
    };
    const bare = F.weekPlan({ ...common, checkin: { date: '2027-06-28', gardenId: HA, entries, problems: [] } });
    assert.equal(bare.rows.feed[0].status, 'ok');
    assert.equal(bare.rows.feed[0].targetEC, 2.5);
    assert.equal(bare.rows.feed[0].layers.lean, 0);
    for (const [code] of feeding) {
      const withSign = F.weekPlan({
        ...common,
        checkin: {
          date: '2027-06-28',
          gardenId: HA,
          entries,
          problems: [{ code, plantingId: bed2.plantingId, bedId: bed2.bedId, severity: 'patches' }]
        }
      });
      assert.deepEqual(withSign.rows.feed, bare.rows.feed, `${code} must leave feed row identical`);
      assert.equal(withSign.tasks.some(x => x.kind === 'lab' && /potassium/i.test(x.text)), false, `${code} must not emit blotchy potassium lab task`);
    }
  }
});

// ── 12. Leaf disease flag (#1112) ──
t('roots on the stems dry the air and stop late watering, but never dry the soil: lack of water can cause them too', () => {
  const sig = F.problemSignals([{ code: 'aerialRoots' }]);
  assert.deepEqual([sig.airDrier, sig.soilDrier, sig.noLater, sig.steadier], [true, false, true, false]);
});

t('leaf disease flag (#1112): only leafMold, powderyMildew, downyMildew, septoria and earlyBlight carry leafDisease, and pests do not trigger removeAffected', () => {
  const expected = ['downyMildew', 'earlyBlight', 'leafMold', 'powderyMildew', 'septoria'];
  const guideFlagged = Object.keys(G.problems).filter(k => G.problems[k].leafDisease).sort();
  const coreFlagged = Object.keys(F.PROBLEMS).filter(k => F.PROBLEMS[k].leafDisease).sort();
  assert.deepEqual(guideFlagged, expected, 'only the five leaf diseases carry leafDisease in js/cropguide.js');
  assert.deepEqual(coreFlagged, expected, 'farmcore.PROBLEMS passes leafDisease through unchanged');
  for (const code of expected) {
    assert.equal(G.problems[code].leafDisease, true, `${code} leafDisease is true`);
    assert.equal(F.PROBLEMS[code].leafDisease, true, `PROBLEMS.${code}.leafDisease is true`);
  }
  for (const code of Object.keys(G.problems)) {
    if (!expected.includes(code)) {
      assert.equal(G.problems[code].leafDisease, undefined, `${code} must not carry leafDisease`);
      assert.equal(F.PROBLEMS[code].leafDisease, undefined, `PROBLEMS.${code} must not carry leafDisease`);
    }
  }
  const pestSig = F.problemSignals([{ code: 'thrips', crop: 'tomato', severity: 'few' }]);
  const pestJobs = F.cropWork({ read: { crops: [{ crop: 'tomato' }] }, state: {}, flags: [], problems: pestSig });
  assert.deepEqual(pestJobs.filter(j => j.id === 'removeAffected'), [], 'thrips must not suggest removeAffected');
});

finished = true;
