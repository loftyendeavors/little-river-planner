/* One record for a soil, tissue, plant sap or water test (#628, build 2 of #416): rules and saved shape only, no screen.
 *
 * Kept in the water and feed book (plan.lrfNext.waterFeed):
 *   labTests[]      [{ id, kind, date, lab, reportId, sampleName, gardenId, bedIds, baseline, note,
 *                      readings: [{ analyte, value, unit, method }] }].
 *                   A list of records joined by id, each test taken whole when two devices meet (js/merge.js WHOLE), so
 *                   two devices adding tests keep both, an edit against a removal keeps the edit, and concurrent edits to
 *                   one test never mix half of one device's readings or metadata with half of the other's.
 *   labSamples.<k>  { sampleName, gardenId, bedIds } — existing remembered sample-name links, shared with labReports.
 *
 * Each reading keeps value, unit and method as the lab printed them. Readings of different extraction methods or
 * incompatible units are never compared or averaged. "The house's baseline, due again after 12 months" is the `baseline`
 * mark on a test, not a second kind of record.
 *
 * Nothing old (waterFeed.labs, waterFeed.labReports, waterFeed.labSamples) is deleted or rewritten here. all(book) reads
 * saved labTests together with the two old places without mutating the book: the same report typed in both old places comes
 * back as one test with no reading lost and none counted twice; two reports that disagree on a figure stay two, and say so.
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

  function reading(raw) {
    if (!isObj(raw)) {
      throw Error('Each lab reading needs an analyte and a value.');
    }
    const analyte = reqText(raw.analyte, 'an analyte');
    let value;
    if (typeof raw.value === 'number') {
      if (!Number.isFinite(raw.value)) {
        throw Error('Enter a reading value as the lab printed it.');
      }
      value = String(raw.value);
    } else {
      value = reqText(raw.value, 'a reading value');
    }
    const unit = cleanText(raw.unit, 'the unit');
    const method = cleanText(raw.method, 'the extraction method or stage');
    return { analyte, value, unit, method };
  }

  function labTest(id, fields, plan) {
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
        if (!bed || bed.gardenId !== gardenId) {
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
        continue;
      }
      readings.push(item);
    }
    return { id: rowId, kind, date, lab, reportId, sampleName, gardenId, bedIds, baseline, note, readings };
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

  function save(book, id, fields, plan) {
    const rawGarden = isNonTextObj(fields?.gardenId) ? '' : String(fields?.gardenId || '').trim();
    const remembered = !rawGarden ? rememberedArea(book, fields?.sampleName) : null;
    const keepBeds = remembered && fields?.bedIds == null
      ? (Array.isArray(plan?.beds)
        ? remembered.bedIds.filter(bid => plan.beds.some(bed => bed && bed.id === bid && bed.gardenId === remembered.gardenId))
        : remembered.bedIds)
      : fields?.bedIds;
    const resolved = remembered ? { ...fields, gardenId: remembered.gardenId, bedIds: keepBeds } : (fields || {});
    const row = labTest(id, resolved, plan);
    const list = saved(book);
    const exists = list.some(x => x.id === row.id);
    const nextList = exists ? list.map(x => (x.id === row.id ? row : x)) : [...list, row];
    const nextBook = { ...(book || {}), labTests: nextList };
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
    if (!list.some(x => x.id === id)) {
      return book;
    }
    return { ...book, labTests: list.filter(x => x.id !== id) };
  }

  // ── reading saved tests together with legacy labReports and labs without mutating the book ──

  function copyReading(r) {
    return {
      analyte: isNonTextObj(r?.analyte) ? '' : String(r?.analyte == null ? '' : r.analyte).trim(),
      value: isNonTextObj(r?.value) ? '' : String(r?.value == null ? '' : r.value).trim(),
      unit: isNonTextObj(r?.unit) ? '' : String(r?.unit == null ? '' : r.unit).trim(),
      method: isNonTextObj(r?.method) ? '' : String(r?.method == null ? '' : r.method).trim(),
    };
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
      _src: src,
    };
  }

  function groupLegacyLabs(book) {
    const map = isObj(book?.labs) ? book.labs : {};
    const rows = Object.entries(map)
      .filter(([, r]) => isObj(r))
      .map(([k, r]) => ({ key: String(r.id != null ? r.id : k), row: r }))
      .sort((a, b) => a.key.localeCompare(b.key));
    const groups = new Map();
    for (const { key, row } of rows) {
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
          bucket.rowIds.push(key);
          placed = true;
          break;
        }
        if (sameValue(hit.value, item.value)) {
          bucket.rowIds.push(key);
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
          rowIds: [key],
          _src: src,
        });
      }
    }
    const out = [];
    for (const buckets of groups.values()) {
      for (const bucket of buckets) {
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
      _src: { lab, reportId, rawSource: reportId ? [lab, reportId].filter(Boolean).join(' ') : '' },
    };
  }

  /**
   * Every lab test the book holds: saved labTests together with legacy labReports and labs, reconciled read-only.
   * Same report typed in both old places -> one test with all readings and none counted twice.
   * Reports that disagree on a figure -> stay two tests, each listing the conflict in `disagrees`.
   */
  function all(book) {
    const savedList = saved(book).map(savedView);
    const savedIds = new Set(savedList.map(t => t.id));
    const reportList = (Array.isArray(book?.labReports) ? book.labReports : [])
      .filter(r => isObj(r) && r.id != null && String(r.id).trim() !== '')
      .map(fromLegacyReport);
    const labGroups = groupLegacyLabs(book);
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
        for (const li of chosen) {
          usedLabs.add(li);
          const grp = labGroups[li];
          readings = mergeReadings(readings, grp.readings);
          lab = grp.lab || lab;
          reportId = reportId || grp.reportId;
          rawSource = grp._src.rawSource || rawSource;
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

    for (const test of combined) {
      delete test._src;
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

  const api = {
    KINDS,
    RENEWAL_MONTHS,
    kindKey,
    validDate,
    addMonths,
    numeric,
    analyteKey,
    sampleKey,
    reading,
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
