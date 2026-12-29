/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* One record for a soil, tissue, plant sap or water test (#628, #636, build 2 of #416).
 *
 * Kept in the water and feed book (plan.lrfNext.waterFeed):
 *   labTests[]      [{ id, kind, date, lab, reportId, sampleName, gardenId, bedIds, baseline, note,
 *                      readings: [{ analyte, value, unit, method }], replaces?: [...] }].
 *                   A list of records joined by id, each test taken whole when two devices meet (js/merge.js WHOLE), so
 *                   two devices adding tests keep both, an edit against a removal keeps the edit, and concurrent edits to
 *                   one test never mix half of one device's readings or metadata with half of the other's.
 *   labSamples.<k>  { sampleName, gardenId, bedIds } — remembered sample-name links.
 *
 * Each reading keeps value, unit and method as the lab printed them. Readings of different extraction methods or
 * incompatible units are never compared or averaged. "The house's baseline, due again after 12 months" is the `baseline`
 * mark on a test, not a second kind of record.
 *
 * Nothing old (waterFeed.labs, waterFeed.labReports) is rewritten when a plan opens. all(book) reads saved labTests
 * together with legacy rows without mutating the book: the same report typed in both old places comes back as one test
 * with no reading lost and none counted twice; two reports that disagree on a figure stay two, and say so.
 * When the grower saves an edit to an old test, save() moves it into labTests[], removes the moved legacy rows and
 * records their identities in `replaces` so another device still holding the old rows never brings it back twice.
 */
(function (root) {
  'use strict';

  const KINDS = Object.freeze({
    soil: 'Soil',
    'soil-extract': 'Soil extract',
    tissue: 'Tissue',
    sap: 'Plant sap',
    water: 'Water',
  });
  const KIND_ALIASES = Object.freeze({
    soil: 'soil',
    'soil-extract': 'soil-extract',
    'soil extract': 'soil-extract',
    soil_extract: 'soil-extract',
    tissue: 'tissue',
    sap: 'sap',
    'plant sap': 'sap',
    'plant-sap': 'sap',
    plant_sap: 'sap',
    water: 'water',
  });
  const RENEWAL_MONTHS = 12;
  const OWN_METHOD = 'My meter';
  const READING_WORDS = Object.freeze({
    low: 'Low',
    'in-range': 'In range',
    high: 'High',
  });
  const WORD_ALIASES = Object.freeze({
    low: 'low',
    'in-range': 'in-range',
    'in range': 'in-range',
    in_range: 'in-range',
    ok: 'in-range',
    high: 'high',
  });

  const ANALYTE_ALIASES = Object.freeze({
    ph: 'ph',
    'soil ph': 'ph',
    'soluble salts': 'soluble-salts',
    'soluble salt': 'soluble-salts',
    salts: 'soluble-salts',
    ec: 'soluble-salts',
    'electrical conductivity': 'soluble-salts',
    conductivity: 'soluble-salts',
    'nitrate-n': 'nitrate',
    nitrate: 'nitrate',
    'no3-n': 'nitrate',
    no3: 'nitrate',
    'nitrate nitrogen': 'nitrate',
    'ammonium-n': 'ammonium',
    ammonium: 'ammonium',
    'nh4-n': 'ammonium',
    nh4: 'ammonium',
    'ammonium nitrogen': 'ammonium',
    'organic matter': 'organic-matter',
    om: 'organic-matter',
    som: 'organic-matter',
    'soil organic matter': 'organic-matter',
  });
  const PH_UNITS = new Set(['', 'ph', 'su', 's.u.', 'ph units', 'units', '-', 'none']);
  const EC_UNITS = new Set(['mmhos/cm', 'ms/cm', 'ds/m']);
  const PCT_UNITS = new Set(['%', 'pct', 'percent']);
  const LEGACY_FIELDS = [
    ['solubleSalts', 'Soluble salts', 'mmhos/cm'],
    ['nitrate', 'Nitrate-N', 'ppm'],
    ['ammonium', 'Ammonium-N', 'ppm'],
    ['ph', 'pH', ''],
    ['organicMatter', 'Organic matter', '%'],
  ];

  const isObj = x => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
  const isNonTextObj = x => x !== null && typeof x === 'object';
  const normText = raw => String(raw == null ? '' : raw).trim().toLowerCase().replace(/\s+/g, ' ');
  const normId = raw => normText(raw).replace(/^#\s*/, '');
  const sampleKey = raw => normText(raw);

  function cleanText(raw, what) {
    if (isNonTextObj(raw)) {
      throw Error(`Enter ${what} as text.`);
    }
    return raw == null ? '' : String(raw).trim();
  }

  function reqText(raw, what) {
    const text = cleanText(raw, what);
    if (!text) {
      throw Error(`Enter ${what}.`);
    }
    return text;
  }

  function cleanIds(list) {
    if (!Array.isArray(list)) {
      return [];
    }
    const items = list.map(x => String(x == null ? '' : x).trim()).filter(Boolean);
    return [...new Set(items)].sort();
  }

  function sameIds(a, b) {
    if (a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        return false;
      }
    }
    return true;
  }

  function kindKey(raw) {
    if (isNonTextObj(raw)) {
      return '';
    }
    return KIND_ALIASES[normText(raw)] || '';
  }

  function isSoilFamily(kind) {
    return kind === 'soil' || kind === 'soil-extract';
  }

  function validDate(raw) {
    if (isNonTextObj(raw)) {
      return null;
    }
    const text = String(raw == null ? '' : raw).trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!m) {
      return null;
    }
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (y < 2000 || y > 2099 || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
      return null;
    }
    return text;
  }

  function requireDate(raw) {
    const text = cleanText(raw, 'the sample date (YYYY-MM-DD)');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      throw Error('Enter the sample date (YYYY-MM-DD).');
    }
    const clean = validDate(text);
    if (!clean) {
      throw Error('Enter a valid calendar date for the sample.');
    }
    return clean;
  }

  function addMonths(isoDate, months) {
    const clean = requireDate(isoDate);
    const y = Number(clean.slice(0, 4));
    const m = Number(clean.slice(5, 7));
    const d = Number(clean.slice(8, 10));
    const total = y * 12 + (m - 1) + months;
    const ny = Math.floor(total / 12);
    const nm = (total % 12) + 1;
    const maxDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    const nd = Math.min(d, maxDay);
    return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
  }

  /** Numeric value of a printed reading when it parses cleanly as a finite number, else null (e.g. '< 5' or 'ND'). */
  function numeric(raw) {
    if (typeof raw === 'number') {
      return Number.isFinite(raw) ? raw : null;
    }
    if (typeof raw !== 'string') {
      return null;
    }
    const text = raw.trim();
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text)) {
      const value = Number(text);
      return Number.isFinite(value) ? value : null;
    }
    if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text)) {
      const value = Number(text.replace(/,/g, ''));
      return Number.isFinite(value) ? value : null;
    }
    return null;
  }

  function analyteKey(raw) {
    const key = normText(raw);
    return ANALYTE_ALIASES[key] || key;
  }

  /** The feed element a reading tells of, by the many ways labs print it: 'K' for "Potassium" or "K2O"; '' for anything else. */
  const ELEMENTS = [
    ['N', /nitrogen|nitrate|ammoni|\bno3\b|\bnh4\b|\btotal n\b|^n$/i], ['P', /phosphor|\bpo4\b|\bp2o5\b|^p$/i], ['K', /potass|\bk2o\b|^k$/i],
    ['Ca', /calcium|^ca$/i], ['Mg', /magnes|^mg$/i], ['S', /sulf|sulph|\bso4\b|^s$/i]
  ];
  function elementOf(analyte) {
    const label = normText(analyte);
    return ELEMENTS.find(([, names]) => names.test(label))?.[0] || '';
  }

  function unitKey(unit, aKey) {
    const u = normText(unit);
    if (aKey === 'ph' && PH_UNITS.has(u)) {
      return 'ph';
    }
    if (EC_UNITS.has(u)) {
      return 'ms/cm';
    }
    if (PCT_UNITS.has(u)) {
      return '%';
    }
    return u;
  }

  function sameValue(a, b) {
    const na = numeric(a);
    const nb = numeric(b);
    if (na !== null && nb !== null) {
      return Math.abs(na - nb) <= 1e-6;
    }
    return normText(a) === normText(b);
  }

  /** Split a legacy single-box lab/report string ("UMass #L-408", "L-408", "UMass Soil Lab") without losing text. */
  function splitSource(raw) {
    const text = isNonTextObj(raw) ? '' : String(raw == null ? '' : raw).trim();
    if (!text) {
      return { lab: '', reportId: '', rawSource: '' };
    }
    const hashOnly = /^#\s*(.+)$/.exec(text);
    if (hashOnly) {
      return { lab: '', reportId: hashOnly[1].trim(), rawSource: text };
    }
    const separated = /^(.+?)\s*(?:#|·|—|:)\s*(.+)$/.exec(text);
    if (separated) {
      return { lab: separated[1].trim(), reportId: separated[2].trim(), rawSource: text };
    }
    const spaced = /^(.+?)\s+(\S+)$/.exec(text);
    if (spaced && /\d/.test(spaced[2])) {
      return { lab: spaced[1].trim(), reportId: spaced[2].trim(), rawSource: text };
    }
    if (/\d/.test(text)) {
      return { lab: '', reportId: text, rawSource: text };
    }
    return { lab: text, reportId: '', rawSource: text };
  }

  function sameReportId(a, b) {
    const aRaw = normId(a?.rawSource);
    const bRaw = normId(b?.rawSource);
    if (!aRaw || !bRaw) {
      return false;
    }
    if (aRaw === bRaw) {
      return true;
    }
    const aId = normId(a?.reportId);
    const bId = normId(b?.reportId);
    if (!aId || !bId || aId !== bId) {
      return false;
    }
    const aLab = normText(a?.lab);
    const bLab = normText(b?.lab);
    if (aLab && bLab && aLab !== bLab) {
      return false;
    }
    return true;
  }

  function wordKey(raw) {
    if (isNonTextObj(raw)) {
      return '';
    }
    return WORD_ALIASES[normText(raw)] || '';
  }

  function cleanRange(raw) {
    if (raw == null) {
      return null;
    }
    let loRaw;
    let hiRaw;
    if (Array.isArray(raw)) {
      if (raw.length !== 2) {
        throw Error('Enter the lab range as low and high numbers, low below high.');
      }
      loRaw = raw[0];
      hiRaw = raw[1];
    } else if (isObj(raw)) {
      loRaw = raw.low;
      hiRaw = raw.high;
    } else {
      throw Error('Enter the lab range as low and high numbers, low below high.');
    }
    const lo = numeric(loRaw);
    const hi = numeric(hiRaw);
    if (lo === null || hi === null || lo < 0 || hi <= lo) {
      throw Error('Enter the lab range as low and high numbers, low below high.');
    }
    return [lo, hi];
  }

  function sameRange(a, b) {
    if (!a && !b) {
      return true;
    }
    if (!a || !b) {
      return false;
    }
    return Math.abs(a[0] - b[0]) <= 1e-6 && Math.abs(a[1] - b[1]) <= 1e-6;
  }

  function readingWord(r) {
    if (!isObj(r)) {
      return '';
    }
    if (Array.isArray(r.range) && r.range.length === 2) {
      const lo = numeric(r.range[0]);
      const hi = numeric(r.range[1]);
      const n = numeric(r.value);
      if (lo !== null && hi !== null && lo >= 0 && hi > lo && n !== null) {
        return n < lo ? 'low' : n > hi ? 'high' : 'in-range';
      }
    }
    return wordKey(r.word);
  }

  function reading(raw) {
    if (!isObj(raw)) {
      throw Error('Each lab reading needs what was tested and a value.');
    }
    const analyte = reqText(raw.analyte, 'what was tested');
    const rawWord = raw.word == null ? '' : cleanText(raw.word, 'the lab word');
    const word = rawWord ? wordKey(rawWord) : '';
    if (rawWord && !word) {
      throw Error('Choose the lab word: low, in range or high.');
    }
    const range = cleanRange(raw.range);
    let value;
    if (typeof raw.value === 'number') {
      if (!Number.isFinite(raw.value)) {
        throw Error('Enter a reading value as the lab printed it.');
      }
      value = String(raw.value);
    } else if (raw.value == null || (typeof raw.value === 'string' && raw.value.trim() === '')) {
      if (!word) {
        throw Error('Enter a reading value.');
      }
      value = '';
    } else {
      value = reqText(raw.value, 'a reading value');
    }
    if (range && word) {
      const n = numeric(value);
      if (n !== null) {
        const fromRange = n < range[0] ? 'low' : n > range[1] ? 'high' : 'in-range';
        if (fromRange !== word) {
          throw Error('Choose a lab word that agrees with the value and range.');
        }
      }
    }
    const unit = cleanText(raw.unit, 'the unit');
    const method = cleanText(raw.method, 'the extraction method or stage');
    const out = { analyte, value, unit, method };
    if (range) {
      out.range = range;
    }
    if (word) {
      out.word = word;
    }
    return out;
  }

  function cleanReplaces(raw) {
    if (raw == null) {
      return [];
    }
    if (!Array.isArray(raw)) {
      throw Error('Replaced lab records must be a list.');
    }
    const items = [];
    for (const entry of raw) {
      const text = cleanText(entry, 'replaced lab record');
      if (text) {
        items.push(text);
      }
    }
    return [...new Set(items)].sort();
  }

  function parsePastedReadings(text) {
    const raw = cleanText(text, 'pasted readings');
    if (!raw) {
      return [];
    }
    const lines = raw.split(/\r?\n/).filter(line => line.trim() !== '');
    return lines.map(line => {
      const cols = line.split('\t').map(cell => cell.trim());
      if (cols.length < 2 || cols.length > 6 || cols.length === 5) {
        throw Error('Each row needs what was tested and its number, then, if the report has them, unit, method, and the low and high of its range.');
      }
      const range = cols[4] || cols[5] ? [cols[4], cols[5]] : null;
      return reading({ analyte: cols[0], value: cols[1], unit: cols[2] || '', method: cols[3] || '', range });
    });
  }

  /** held: the beds the test already names, which it keeps once they are off the Map. */
  function labTest(id, fields, plan, held = []) {
    const rowId = reqText(id != null ? id : fields?.id, 'a lab test identity');
    const kind = kindKey(fields?.kind);
    if (!kind || !KINDS[kind]) {
      throw Error('Choose the sample kind: soil, soil extract, tissue, plant sap or water.');
    }
    const date = requireDate(fields?.date);
    const lab = cleanText(fields?.lab, 'the lab name');
    const reportId = cleanText(fields?.reportId, 'the lab report ID');
    const sampleName = cleanText(fields?.sampleName, 'the sample name');
    const gardenId = cleanText(fields?.gardenId, 'the house or growing area');
    if (!gardenId && kind !== 'water') {
      throw Error('Choose the house or growing area for this sample.');
    }
    if (gardenId && Array.isArray(plan?.gardens) && !plan.gardens.some(g => g && g.id === gardenId)) {
      throw Error('Choose a valid house or growing area.');
    }
    if (fields?.bedIds != null && !Array.isArray(fields.bedIds)) {
      throw Error('Choose beds as a list.');
    }
    const bedIds = cleanIds(fields?.bedIds);
    if (bedIds.length && !gardenId) {
      throw Error('Choose the house or growing area for these beds.');
    }
    if (bedIds.length && Array.isArray(plan?.beds)) {
      for (const bid of bedIds) {
        const bed = plan.beds.find(b => b && b.id === bid);
        if (bed ? bed.gardenId !== gardenId : !held.includes(bid)) {
          throw Error('Choose beds belonging to that house or area.');
        }
      }
    }
    const baseline = Boolean(fields?.baseline);
    const note = cleanText(fields?.note, 'the note');
    if (!Array.isArray(fields?.readings) || !fields.readings.length) {
      throw Error('Enter at least one lab reading.');
    }
    const readings = [];
    for (const raw of fields.readings) {
      const item = reading(raw);
      if (item.value === '' && kind !== 'tissue' && kind !== 'sap') {
        throw Error('Enter a reading value.');
      }
      const aKey = analyteKey(item.analyte);
      const uKey = unitKey(item.unit, aKey);
      const mKey = normText(item.method);
      const existing = readings.find(x => {
        const xKey = analyteKey(x.analyte);
        return xKey === aKey && unitKey(x.unit, xKey) === uKey && normText(x.method) === mKey;
      });
      if (existing) {
        if (!sameValue(existing.value, item.value)) {
          throw Error(`Two readings in the same test disagree on ${item.analyte} (${existing.value} vs ${item.value}).`);
        }
        if ((existing.word || '') !== (item.word || '') || !sameRange(existing.range, item.range)) {
          throw Error(`Two readings in the same test disagree on ${item.analyte}.`);
        }
        continue;
      }
      readings.push(item);
    }
    const replaces = cleanReplaces(fields?.replaces);
    return { id: rowId, kind, date, lab, reportId, sampleName, gardenId, bedIds, baseline, note, readings, ...(replaces.length ? { replaces } : {}) };
  }

  function saved(book) {
    if (!Array.isArray(book?.labTests)) {
      return [];
    }
    return book.labTests.filter(x => isObj(x) && x.id != null && String(x.id).trim() !== '');
  }

  function labSamples(book) {
    return isObj(book?.labSamples) ? book.labSamples : {};
  }

  function rememberedArea(book, sampleName) {
    const key = sampleKey(sampleName);
    if (!key) {
      return null;
    }
    const remembered = labSamples(book)[key];
    if (isObj(remembered) && remembered.gardenId) {
      return {
        sampleName: remembered.sampleName || String(sampleName || '').trim(),
        gardenId: remembered.gardenId,
        bedIds: cleanIds(remembered.bedIds),
      };
    }
    const savedMatches = saved(book)
      .filter(t => sampleKey(t.sampleName) === key && t.gardenId)
      .slice()
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const latestSaved = savedMatches.at(-1);
    if (latestSaved) {
      return {
        sampleName: latestSaved.sampleName,
        gardenId: latestSaved.gardenId,
        bedIds: cleanIds(latestSaved.bedIds),
      };
    }
    const legacyReports = Array.isArray(book?.labReports) ? book.labReports : [];
    const legacyMatches = legacyReports
      .filter(r => isObj(r) && sampleKey(r.sampleName) === key && r.gardenId)
      .slice()
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const latestLegacy = legacyMatches.at(-1);
    if (!latestLegacy) {
      return null;
    }
    return {
      sampleName: latestLegacy.sampleName,
      gardenId: latestLegacy.gardenId,
      bedIds: cleanIds(latestLegacy.bedIds),
    };
  }

  function stripLegacyRows(book, nextBook, reportIds, labKeys) {
    if (reportIds.size && Array.isArray(book?.labReports)) {
      const kept = book.labReports.filter(r => !(isObj(r) && reportIds.has(String(r.id))));
      if (kept.length !== book.labReports.length) {
        nextBook.labReports = kept;
      }
    }
    if (labKeys.size && isObj(book?.labs)) {
      let dropped = false;
      const nextLabs = { ...book.labs };
      for (const [k, r] of Object.entries(book.labs)) {
        if (labKeys.has(k) || (isObj(r) && r.id != null && labKeys.has(String(r.id)))) {
          delete nextLabs[k];
          dropped = true;
        }
      }
      if (dropped) {
        nextBook.labs = nextLabs;
      }
    }
  }

  function save(book, id, fields, plan) {
    const rawGarden = isNonTextObj(fields?.gardenId) ? '' : String(fields?.gardenId || '').trim();
    const isWater = kindKey(fields?.kind) === 'water';
    const remembered = !rawGarden && !isWater ? rememberedArea(book, fields?.sampleName) : null;
    const keepBeds = remembered && fields?.bedIds == null
      ? (Array.isArray(plan?.beds)
        ? remembered.bedIds.filter(bid => plan.beds.some(bed => bed && bed.id === bid && bed.gardenId === remembered.gardenId))
        : remembered.bedIds)
      : fields?.bedIds;
    const list = saved(book);
    const rawId = id != null ? id : fields?.id;
    const cleanId = isNonTextObj(rawId) ? '' : String(rawId == null ? '' : rawId).trim();
    const prevSaved = cleanId ? list.find(x => x.id === cleanId) : null;
    const legacy = cleanId && !prevSaved ? legacySources(book, cleanId) : { reportIds: [], labKeys: [] };
    const prevReplaces = Array.isArray(prevSaved?.replaces) ? prevSaved.replaces : [];
    const fieldReplaces = fields?.replaces != null ? cleanReplaces(fields.replaces) : [];
    const movedReplaces = [
      ...legacy.reportIds.map(x => `labReports:${x}`),
      ...legacy.labKeys.map(x => `labs:${x}`),
    ];
    const mergedReplaces = cleanReplaces([...prevReplaces, ...fieldReplaces, ...movedReplaces]);
    const baseFields = remembered ? { ...fields, gardenId: remembered.gardenId, bedIds: keepBeds } : (fields || {});
    const resolved = mergedReplaces.length ? { ...baseFields, replaces: mergedReplaces } : baseFields;
    const row = labTest(id, resolved, plan, cleanId ? one(book, cleanId)?.bedIds : []);
    const exists = Boolean(prevSaved);
    const nextList = exists ? list.map(x => (x.id === row.id ? row : x)) : [...list, row];
    const nextBook = { ...(book || {}), labTests: nextList };
    const dropReports = new Set(legacy.reportIds);
    const dropLabs = new Set(legacy.labKeys);
    for (const ref of mergedReplaces) {
      if (ref.startsWith('labReports:')) {
        dropReports.add(ref.slice('labReports:'.length));
      } else if (ref.startsWith('labs:')) {
        dropLabs.add(ref.slice('labs:'.length));
      }
    }
    stripLegacyRows(book, nextBook, dropReports, dropLabs);
    if (row.sampleName && row.gardenId) {
      const key = sampleKey(row.sampleName);
      nextBook.labSamples = {
        ...labSamples(book),
        [key]: { sampleName: row.sampleName, gardenId: row.gardenId, bedIds: row.bedIds },
      };
    }
    return nextBook;
  }

  function remove(book, id) {
    const list = saved(book);
    const prevSaved = list.find(x => x.id === id) || null;
    const inSaved = Boolean(prevSaved);
    const legacy = legacySources(book, id);
    const dropReports = new Set(legacy.reportIds);
    const dropLabs = new Set(legacy.labKeys);
    if (Array.isArray(prevSaved?.replaces)) {
      for (const ref of prevSaved.replaces) {
        if (typeof ref !== 'string') {
          continue;
        }
        if (ref.startsWith('labReports:')) {
          dropReports.add(ref.slice('labReports:'.length));
        } else if (ref.startsWith('labs:')) {
          dropLabs.add(ref.slice('labs:'.length));
        }
      }
    }
    if (!inSaved && !dropReports.size && !dropLabs.size) {
      return book;
    }
    const nextBook = { ...book };
    if (inSaved) {
      nextBook.labTests = list.filter(x => x.id !== id);
    }
    stripLegacyRows(book, nextBook, dropReports, dropLabs);
    return nextBook;
  }

  // ── reading saved tests together with legacy labReports and labs without mutating the book ──

  function copyReading(r) {
    const out = {
      analyte: isNonTextObj(r?.analyte) ? '' : String(r?.analyte == null ? '' : r.analyte).trim(),
      value: isNonTextObj(r?.value) ? '' : String(r?.value == null ? '' : r.value).trim(),
      unit: isNonTextObj(r?.unit) ? '' : String(r?.unit == null ? '' : r.unit).trim(),
      method: isNonTextObj(r?.method) ? '' : String(r?.method == null ? '' : r.method).trim(),
    };
    if (Array.isArray(r?.range) && r.range.length === 2) {
      const lo = numeric(r.range[0]);
      const hi = numeric(r.range[1]);
      if (lo !== null && hi !== null && lo >= 0 && hi > lo) {
        out.range = [lo, hi];
      }
    }
    const word = wordKey(r?.word);
    if (word) {
      out.word = word;
    }
    return out;
  }

  function readingMatchesForReconcile(a, b) {
    const aKey = analyteKey(a.analyte);
    const bKey = analyteKey(b.analyte);
    if (!aKey || aKey !== bKey) {
      return false;
    }
    if (unitKey(a.unit, aKey) !== unitKey(b.unit, bKey)) {
      return false;
    }
    const ma = normText(a.method);
    const mb = normText(b.method);
    return !ma || !mb || ma === mb;
  }

  function compareReadings(aReadings, bReadings) {
    const conflicts = [];
    const seen = new Set();
    const record = (ra, rb) => {
      const aKey = analyteKey(ra.analyte);
      const uKey = unitKey(ra.unit, aKey);
      const mKey = normText(ra.method) || normText(rb.method);
      const sig = `${aKey}|${uKey}|${mKey}`;
      if (seen.has(sig)) {
        return;
      }
      seen.add(sig);
      conflicts.push({
        analyte: ra.analyte || rb.analyte,
        here: ra.value,
        there: rb.value,
        unit: ra.unit || rb.unit,
        method: ra.method || rb.method,
      });
    };
    const sameAnalyteUnit = (x, y) => {
      const xKey = analyteKey(x.analyte);
      const yKey = analyteKey(y.analyte);
      return Boolean(xKey) && xKey === yKey && unitKey(x.unit, xKey) === unitKey(y.unit, yKey);
    };
    for (const ra of aReadings) {
      const ma = normText(ra.method);
      if (!ma) {
        const matches = bReadings.filter(rb => sameAnalyteUnit(ra, rb));
        if (matches.length && !matches.some(rb => sameValue(ra.value, rb.value))) {
          record(ra, matches[0]);
        }
        continue;
      }
      const sameMethod = bReadings.filter(rb => sameAnalyteUnit(ra, rb) && normText(rb.method) === ma);
      if (sameMethod.length && !sameMethod.some(rb => sameValue(ra.value, rb.value))) {
        record(ra, sameMethod[0]);
      }
      const blankMethod = bReadings.filter(rb => sameAnalyteUnit(ra, rb) && !normText(rb.method));
      for (const rb of blankMethod) {
        const anyAgrees = aReadings.some(other => sameAnalyteUnit(other, rb) && sameValue(other.value, rb.value));
        if (!anyAgrees) {
          record(ra, rb);
        }
      }
    }
    return { conflicts };
  }

  function mergeReadings(aReadings, bReadings) {
    const merged = [];
    const usedB = new Set();
    for (const ra of aReadings) {
      const ma = normText(ra.method);
      let idx = bReadings.findIndex((rb, i) => !usedB.has(i) && readingMatchesForReconcile(ra, rb) && normText(rb.method) === ma && sameValue(ra.value, rb.value));
      if (idx < 0) {
        idx = bReadings.findIndex((rb, i) => !usedB.has(i) && readingMatchesForReconcile(ra, rb) && sameValue(ra.value, rb.value));
      }
      if (idx >= 0) {
        usedB.add(idx);
        const rb = bReadings[idx];
        const preferB = (!ma && Boolean(normText(rb.method))) || (!normText(ra.unit) && Boolean(normText(rb.unit)));
        merged.push(copyReading(preferB ? rb : ra));
      } else {
        merged.push(copyReading(ra));
      }
    }
    for (let i = 0; i < bReadings.length; i++) {
      if (!usedB.has(i)) {
        merged.push(copyReading(bReadings[i]));
      }
    }
    return merged;
  }

  function fromLegacyReport(r) {
    const readings = [];
    for (const [field, analyte, unit] of LEGACY_FIELDS) {
      const val = r[field];
      if (val === undefined || val === null || val === '') {
        continue;
      }
      if (typeof val === 'number' && !Number.isFinite(val)) {
        continue;
      }
      readings.push({ analyte, value: String(val).trim(), unit, method: '' });
    }
    const src = splitSource(r.labNumber);
    return {
      id: String(r.id),
      kind: 'soil',
      date: isNonTextObj(r.date) ? '' : String(r.date || '').trim(),
      lab: src.lab,
      reportId: src.reportId,
      sampleName: isNonTextObj(r.sampleName) ? '' : String(r.sampleName || '').trim(),
      gardenId: isNonTextObj(r.gardenId) ? '' : String(r.gardenId || '').trim(),
      bedIds: cleanIds(r.bedIds),
      baseline: true,
      note: '',
      readings,
      from: ['labReports'],
      _legacyReports: [String(r.id)],
      _legacyLabs: [],
      _src: src,
    };
  }

  function groupLegacyLabs(book, replacedLabs = new Set()) {
    const map = isObj(book?.labs) ? book.labs : {};
    const rows = Object.entries(map)
      .filter(([k, r]) => isObj(r) && !replacedLabs.has(k) && !(r.id != null && replacedLabs.has(String(r.id))))
      .map(([k, r]) => ({ mapKey: k, key: String(r.id != null ? r.id : k), row: r }))
      .sort((a, b) => a.key.localeCompare(b.key) || a.mapKey.localeCompare(b.mapKey));
    const groups = new Map();
    for (const { mapKey, key, row } of rows) {
      const kind = kindKey(row.kind) || 'soil';
      const gardenId = isNonTextObj(row.gardenId) ? '' : String(row.gardenId || '').trim();
      const date = isNonTextObj(row.date) ? '' : String(row.date || '').trim();
      const bedIds = cleanIds(row.beds);
      const src = splitSource(row.source);
      const srcKey = `${normText(src.lab)}|${normId(src.reportId || src.rawSource)}`;
      const gKey = JSON.stringify([gardenId, date, kind, bedIds, srcKey]);
      const item = copyReading(row);
      if (!groups.has(gKey)) {
        groups.set(gKey, []);
      }
      const buckets = groups.get(gKey);
      const aKey = analyteKey(item.analyte);
      const uKey = unitKey(item.unit, aKey);
      const mKey = normText(item.method);
      let placed = false;
      for (const bucket of buckets) {
        const hit = bucket.readings.find(x => {
          const xKey = analyteKey(x.analyte);
          return xKey === aKey && unitKey(x.unit, xKey) === uKey && normText(x.method) === mKey;
        });
        if (!hit) {
          bucket.readings.push(item);
          bucket.rowIds.push(mapKey);
          placed = true;
          break;
        }
        if (sameValue(hit.value, item.value)) {
          bucket.rowIds.push(mapKey);
          placed = true;
          break;
        }
      }
      if (!placed) {
        buckets.push({
          id: `labs:${key}`,
          kind,
          date,
          lab: src.lab,
          reportId: src.reportId,
          sampleName: '',
          gardenId,
          bedIds,
          baseline: false,
          note: '',
          readings: [item],
          from: ['labs'],
          rowIds: [mapKey],
          _src: src,
        });
      }
    }
    const out = [];
    for (const buckets of groups.values()) {
      for (const bucket of buckets) {
        bucket._legacyReports = [];
        bucket._legacyLabs = cleanIds(bucket.rowIds);
        delete bucket.rowIds;
        out.push(bucket);
      }
    }
    return out;
  }

  function sameReportScope(a, b) {
    const kindMatch = a.kind === b.kind || (isSoilFamily(a.kind) && isSoilFamily(b.kind));
    if (!kindMatch) {
      return false;
    }
    if (a.gardenId !== b.gardenId || a.date !== b.date || !sameIds(a.bedIds, b.bedIds)) {
      return false;
    }
    const sa = sampleKey(a.sampleName);
    const sb = sampleKey(b.sampleName);
    if (sa && sb && sa !== sb) {
      return false;
    }
    return sameReportId(a._src, b._src);
  }

  function savedView(t) {
    const lab = isNonTextObj(t.lab) ? '' : String(t.lab || '').trim();
    const reportId = isNonTextObj(t.reportId) ? '' : String(t.reportId || '').trim();
    return {
      id: String(t.id),
      kind: kindKey(t.kind) || (isNonTextObj(t.kind) ? '' : String(t.kind || '').trim()),
      date: isNonTextObj(t.date) ? '' : String(t.date || '').trim(),
      lab,
      reportId,
      sampleName: isNonTextObj(t.sampleName) ? '' : String(t.sampleName || '').trim(),
      gardenId: isNonTextObj(t.gardenId) ? '' : String(t.gardenId || '').trim(),
      bedIds: cleanIds(t.bedIds),
      baseline: Boolean(t.baseline),
      note: isNonTextObj(t.note) ? '' : String(t.note || '').trim(),
      readings: Array.isArray(t.readings) ? t.readings.filter(isObj).map(copyReading) : [],
      from: ['labTests'],
      _legacyReports: [],
      _legacyLabs: [],
      _src: { lab, reportId, rawSource: reportId ? [lab, reportId].filter(Boolean).join(' ') : '' },
    };
  }

  function replacedLegacyOwners(savedRaw, savedList) {
    const reports = new Map();
    const labs = new Map();
    for (let i = 0; i < savedRaw.length; i++) {
      const raw = savedRaw[i];
      const view = savedList[i];
      if (!Array.isArray(raw.replaces)) {
        continue;
      }
      for (const ref of raw.replaces) {
        if (typeof ref !== 'string') {
          continue;
        }
        if (ref.startsWith('labReports:')) {
          const rid = ref.slice('labReports:'.length);
          if (!reports.has(rid)) {
            reports.set(rid, view);
          }
        } else if (ref.startsWith('labs:')) {
          const lkey = ref.slice('labs:'.length);
          if (!labs.has(lkey)) {
            labs.set(lkey, view);
          }
        }
      }
    }
    return { reports, labs };
  }

  function reconcileAll(book) {
    const savedRaw = saved(book);
    const savedList = savedRaw.map(savedView);
    const savedIds = new Set(savedList.map(t => t.id));
    const owners = replacedLegacyOwners(savedRaw, savedList);
    const keptLegacy = new Map();
    const noteKept = (owner, entry) => {
      if (!keptLegacy.has(owner)) {
        keptLegacy.set(owner, []);
      }
      keptLegacy.get(owner).push(entry);
    };
    const reportList = [];
    for (const r of Array.isArray(book?.labReports) ? book.labReports : []) {
      if (!isObj(r) || r.id == null || String(r.id).trim() === '') {
        continue;
      }
      const rid = String(r.id);
      const owner = owners.reports.get(rid);
      if (owner) {
        const parsed = fromLegacyReport(r);
        noteKept(owner, { withId: `labReports:${rid}`, date: parsed.date, readings: parsed.readings });
        continue;
      }
      reportList.push(fromLegacyReport(r));
    }
    const labGroups = groupLegacyLabs(book, new Set(owners.labs.keys()));
    const labMap = isObj(book?.labs) ? book.labs : {};
    for (const [k, r] of Object.entries(labMap)) {
      if (!isObj(r)) {
        continue;
      }
      const rid = r.id != null ? String(r.id) : '';
      const owner = owners.labs.get(k) || (rid ? owners.labs.get(rid) : null);
      if (owner) {
        const date = isNonTextObj(r.date) ? '' : String(r.date || '').trim();
        noteKept(owner, { withId: `labs:${k}`, date, readings: [copyReading(r)] });
      }
    }
    const usedLabs = new Set();
    const reconciledLegacy = [];

    for (let ri = 0; ri < reportList.length; ri++) {
      const rep = reportList[ri];
      const candidates = [];
      for (let li = 0; li < labGroups.length; li++) {
        if (usedLabs.has(li)) {
          continue;
        }
        const grp = labGroups[li];
        if (!sameReportScope(rep, grp)) {
          continue;
        }
        if (compareReadings(rep.readings, grp.readings).conflicts.length === 0) {
          candidates.push(li);
        }
      }
      const chosen = candidates.filter(li => {
        const grp = labGroups[li];
        const otherAgreeingReports = reportList.filter((other, oi) => oi !== ri && sameReportScope(other, grp) && compareReadings(other.readings, grp.readings).conflicts.length === 0);
        return otherAgreeingReports.length === 0;
      });
      let groupsAgree = chosen.length > 0;
      for (let a = 0; a < chosen.length && groupsAgree; a++) {
        for (let b = a + 1; b < chosen.length && groupsAgree; b++) {
          if (compareReadings(labGroups[chosen[a]].readings, labGroups[chosen[b]].readings).conflicts.length > 0) {
            groupsAgree = false;
          }
        }
      }
      if (groupsAgree) {
        let readings = rep.readings;
        let lab = rep.lab;
        let reportId = rep.reportId;
        let rawSource = rep._src.rawSource;
        let kind = rep.kind;
        const legacyLabs = [];
        for (const li of chosen) {
          usedLabs.add(li);
          const grp = labGroups[li];
          readings = mergeReadings(readings, grp.readings);
          lab = grp.lab || lab;
          reportId = reportId || grp.reportId;
          rawSource = grp._src.rawSource || rawSource;
          legacyLabs.push(...grp._legacyLabs);
          if (chosen.length === 1) {
            kind = grp.kind;
          }
        }
        reconciledLegacy.push({
          id: rep.id,
          kind,
          date: rep.date,
          lab,
          reportId,
          sampleName: rep.sampleName,
          gardenId: rep.gardenId,
          bedIds: rep.bedIds,
          baseline: true,
          note: '',
          readings,
          from: ['labReports', 'labs'],
          _legacyReports: [rep.id],
          _legacyLabs: cleanIds(legacyLabs),
          _src: { lab, reportId, rawSource },
        });
      } else {
        reconciledLegacy.push(rep);
      }
    }

    for (let li = 0; li < labGroups.length; li++) {
      if (!usedLabs.has(li)) {
        reconciledLegacy.push(labGroups[li]);
      }
    }

    const combined = [...savedList, ...reconciledLegacy.filter(t => !savedIds.has(t.id))];
    for (const test of combined) {
      test.disagrees = [];
    }
    for (const [owner, legacyEntries] of keptLegacy.entries()) {
      const seen = new Set();
      const pushUnique = item => {
        const ak = analyteKey(item.analyte);
        const dk = [ak, unitKey(item.unit, ak), normText(item.method), item.here, item.there].join('|');
        if (seen.has(dk)) {
          return;
        }
        seen.add(dk);
        owner.disagrees.push(item);
      };
      for (const leg of legacyEntries) {
        if (leg.date && owner.date && leg.date !== owner.date) {
          pushUnique({ withId: leg.withId, analyte: 'Sample date', here: owner.date, there: leg.date, unit: '', method: '' });
        }
        const { conflicts } = compareReadings(owner.readings, leg.readings);
        for (const c of conflicts) {
          pushUnique({ withId: leg.withId, analyte: c.analyte, here: c.here, there: c.there, unit: c.unit, method: c.method });
        }
        for (const lr of leg.readings) {
          if (!lr.analyte) {
            continue;
          }
          const present = owner.readings.some(or => readingMatchesForReconcile(or, lr));
          if (!present) {
            pushUnique({ withId: leg.withId, analyte: lr.analyte, here: 'not listed', there: lr.value, unit: lr.unit, method: lr.method });
          }
        }
      }
    }
    for (let i = 0; i < combined.length; i++) {
      for (let j = i + 1; j < combined.length; j++) {
        const a = combined[i];
        const b = combined[j];
        if (!sameReportScope(a, b)) {
          continue;
        }
        const { conflicts } = compareReadings(a.readings, b.readings);
        for (const c of conflicts) {
          a.disagrees.push({ withId: b.id, analyte: c.analyte, here: c.here, there: c.there, unit: c.unit, method: c.method });
          b.disagrees.push({ withId: a.id, analyte: c.analyte, here: c.there, there: c.here, unit: c.unit, method: c.method });
        }
      }
    }

    combined.sort((a, b) => {
      const aValid = Boolean(validDate(a.date));
      const bValid = Boolean(validDate(b.date));
      if (aValid !== bValid) {
        return bValid ? 1 : -1;
      }
      return String(b.date || '').localeCompare(String(a.date || '')) || String(a.id).localeCompare(String(b.id));
    });
    return combined;
  }

  function legacySources(book, id) {
    if (!id) {
      return { reportIds: [], labKeys: [] };
    }
    const hit = reconcileAll(book).find(t => t.id === id);
    if (!hit) {
      return { reportIds: [], labKeys: [] };
    }
    return { reportIds: [...hit._legacyReports], labKeys: [...hit._legacyLabs] };
  }

  /**
   * Every lab test the book holds: saved labTests together with legacy labReports and labs, reconciled read-only.
   * Same report typed in both old places -> one test with all readings and none counted twice.
   * Reports that disagree on a figure -> stay two tests, each listing the conflict in `disagrees`.
   */
  function all(book) {
    const combined = reconcileAll(book);
    for (const test of combined) {
      delete test._src;
      delete test._legacyReports;
      delete test._legacyLabs;
    }
    return combined;
  }

  function one(book, id) {
    if (!id) {
      return null;
    }
    return all(book).find(t => t.id === id) || null;
  }

  function forGarden(book, gardenId, opts = {}) {
    const bedId = opts.bedId || '';
    const wantKind = opts.kind ? kindKey(opts.kind) : '';
    return all(book).filter(t => {
      if (gardenId != null && gardenId !== '' && t.gardenId !== gardenId) {
        return false;
      }
      if (bedId && t.bedIds.length && !t.bedIds.includes(bedId)) {
        return false;
      }
      if (wantKind && t.kind !== wantKind) {
        return false;
      }
      return true;
    });
  }

  // ── baseline due dates and reading comparison ──

  function dueOn(test) {
    if (!test || !test.baseline || !validDate(test.date)) {
      return null;
    }
    return addMonths(test.date, RENEWAL_MONTHS);
  }

  function isOverdue(test, asOf) {
    const due = dueOn(test);
    if (!due || !validDate(asOf)) {
      return false;
    }
    return String(asOf).trim() > due;
  }

  function houseBaseline(book, gardenId, opts = {}) {
    if (!gardenId) {
      return { test: null, dueOn: null, overdue: false, tests: [] };
    }
    const bedId = opts.bedId || '';
    const tests = forGarden(book, gardenId, { bedId }).filter(t => t.baseline);
    const latest = tests.find(t => Boolean(validDate(t.date))) || tests[0] || null;
    const due = latest ? dueOn(latest) : null;
    const overdue = Boolean(latest && opts.asOf && isOverdue(latest, opts.asOf));
    return { test: latest, dueOn: due, overdue, tests };
  }

  /**
   * Whether two readings may be compared or averaged: same sample kind (when given), same canonical analyte,
   * compatible printed unit, and exact same normalized extraction method or stage.
   */
  function comparable(a, b) {
    if (!isObj(a) || !isObj(b)) {
      return false;
    }
    if (a.kind || b.kind) {
      const ka = kindKey(a.kind);
      const kb = kindKey(b.kind);
      if (!ka || ka !== kb) {
        return false;
      }
    }
    const aKey = analyteKey(a.analyte);
    const bKey = analyteKey(b.analyte);
    if (!aKey || aKey !== bKey) {
      return false;
    }
    if (unitKey(a.unit, aKey) !== unitKey(b.unit, bKey)) {
      return false;
    }
    return normText(a.method) === normText(b.method);
  }

  /** Average of comparable numeric readings; null if empty, non-numeric, or mixed methods/units/analytes/kinds. */
  function average(readings) {
    if (!Array.isArray(readings) || !readings.length) {
      return null;
    }
    let sum = 0;
    const first = readings[0];
    for (const r of readings) {
      if (!comparable(first, r)) {
        return null;
      }
      const n = numeric(r.value);
      if (n === null) {
        return null;
      }
      sum += n;
    }
    return sum / readings.length;
  }

  /** All readings of an analyte on one test (optionally narrowed by extraction method). */
  function readingsOf(test, analyte, opts = {}) {
    if (!isObj(test) || !Array.isArray(test.readings)) {
      return [];
    }
    const want = analyteKey(analyte);
    const hasMethod = opts.method !== undefined;
    const wantMethod = hasMethod ? normText(opts.method) : '';
    return test.readings.filter(r => {
      if (!isObj(r)) {
        return false;
      }
      if (analyteKey(r.analyte) !== want) {
        return false;
      }
      if (hasMethod && normText(r.method) !== wantMethod) {
        return false;
      }
      return true;
    });
  }

  /** One reading of an analyte on a test; null if absent or ambiguous across different extraction methods. */
  function readingOf(test, analyte, opts = {}) {
    const hits = readingsOf(test, analyte, opts);
    return hits.length === 1 ? hits[0] : null;
  }

  /**
   * Comparable reading series from a list of tests, grouped strictly by (kind, analyte, method, unit) so different
   * extraction methods or units are never mixed on one line. Points are sorted oldest date first.
   */
  function series(tests, query = {}) {
    const wantGarden = query.gardenId || '';
    const wantBed = query.bedId || '';
    const wantKind = query.kind ? kindKey(query.kind) : '';
    const wantAnalyte = query.analyte ? analyteKey(query.analyte) : '';
    const hasMethod = query.method !== undefined;
    const wantMethod = hasMethod ? normText(query.method) : '';
    const groups = new Map();
    for (const t of Array.isArray(tests) ? tests : []) {
      if (!isObj(t) || !Array.isArray(t.readings)) {
        continue;
      }
      const beds = Array.isArray(t.bedIds) ? t.bedIds : [];
      if (wantGarden && t.gardenId !== wantGarden) {
        continue;
      }
      if (wantBed && beds.length && !beds.includes(wantBed)) {
        continue;
      }
      if (wantKind && t.kind !== wantKind) {
        continue;
      }
      for (const r of t.readings) {
        if (!isObj(r)) {
          continue;
        }
        const aKey = analyteKey(r.analyte);
        if (wantAnalyte && aKey !== wantAnalyte) {
          continue;
        }
        const mKey = normText(r.method);
        if (hasMethod && mKey !== wantMethod) {
          continue;
        }
        const uKey = unitKey(r.unit, aKey);
        const key = JSON.stringify([t.kind, aKey, mKey, uKey]);
        if (!groups.has(key)) {
          groups.set(key, { kind: t.kind, analyte: r.analyte, method: r.method, unit: r.unit, points: [] });
        }
        groups.get(key).points.push({
          testId: t.id,
          date: t.date,
          lab: t.lab || '',
          reportId: t.reportId || '',
          sampleName: t.sampleName,
          gardenId: t.gardenId,
          bedIds: [...beds],
          value: r.value,
          num: numeric(r.value),
          unit: r.unit,
          method: r.method,
          baseline: Boolean(t.baseline),
        });
      }
    }
    const out = [...groups.values()];
    for (const g of out) {
      g.points.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.testId).localeCompare(String(b.testId)));
    }
    return out;
  }

  /** Read with the grower's own meter and not by a lab. It is no stand-in for a lab's: it tells one number, by another method. */
  function byHand(test) {
    return isObj(test) && Array.isArray(test.readings) && test.readings.length > 0 && test.readings.every(r => normText(r.method) === normText(OWN_METHOD));
  }

  function isSoil(test) {
    return isObj(test) && isSoilFamily(kindKey(test.kind)) && !byHand(test);
  }

  /**
   * Read the five standard soil baseline figures from a unified test (or bare legacy report) without mixing methods or
   * units. Non-soil tests return nulls so tissue, sap or water EC never stands in for soil salts.
   */
  function soilFigures(test) {
    const empty = { solubleSalts: null, nitrate: null, ammonium: null, ph: null, organicMatter: null, saltsMethod: '' };
    if (!isObj(test)) {
      return empty;
    }
    if (test.kind != null && String(test.kind).trim() !== '' && !isSoilFamily(kindKey(test.kind))) {
      return empty;
    }
    if (!Array.isArray(test.readings)) {
      const optNum = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
      return {
        solubleSalts: optNum(test.solubleSalts),
        nitrate: optNum(test.nitrate),
        ammonium: optNum(test.ammonium),
        ph: optNum(test.ph),
        organicMatter: optNum(test.organicMatter),
        saltsMethod: '',
      };
    }
    const readOne = (analyte, wantUnit) => {
      const hit = readingOf(test, analyte);
      if (!hit) {
        return { value: null, method: '' };
      }
      const aKey = analyteKey(hit.analyte);
      if (unitKey(hit.unit, aKey) !== wantUnit) {
        return { value: null, method: '' };
      }
      const val = numeric(hit.value);
      return { value: val, method: val === null ? '' : hit.method };
    };
    const salts = readOne('Soluble salts', 'ms/cm');
    const nit = readOne('Nitrate-N', 'ppm');
    const amm = readOne('Ammonium-N', 'ppm');
    const phR = readOne('pH', 'ph');
    const om = readOne('Organic matter', '%');
    return {
      solubleSalts: salts.value,
      nitrate: nit.value,
      ammonium: amm.value,
      ph: phR.value,
      organicMatter: om.value,
      saltsMethod: salts.method,
    };
  }

  const api = {
    KINDS,
    RENEWAL_MONTHS,
    OWN_METHOD,
    READING_WORDS,
    kindKey,
    wordKey,
    readingWord,
    isSoil,
    byHand,
    validDate,
    addMonths,
    numeric,
    analyteKey,
    elementOf,
    sampleKey,
    reading,
    parsePastedReadings,
    labTest,
    saved,
    all,
    one,
    forGarden,
    save,
    remove,
    rememberedArea,
    dueOn,
    isOverdue,
    houseBaseline,
    soilFigures,
    comparable,
    average,
    readingsOf,
    readingOf,
    series,
  };
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.LRFLabTests = api;
  }
})(typeof self !== 'undefined' ? self : this);
