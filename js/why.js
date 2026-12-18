/* Little River Farm Planner — why a Forecast figure is what it is, and which figures to check first (#639).
 *
 * Read only: moves no figure and saves nothing. Every number in a chain is read straight from the engine
 * (engine.yieldOf, engine.soldOf, engine.harvestFor) and the forecast model (forecast.build / kept), never
 * worked out a second time. If the engine's own parts do not multiply to the Forecast figure, that is
 * returned as a finding.
 *
 * Provenance uses only what the plan really records. Where a figure lives on a record without recording
 * who set it (a crop record outside Crop data's assumptions, a planting's own yield, or a frozen copy
 * kept on a planting), it says "not recorded".
 *
 * No DOM and no storage in this file. It runs in the browser and in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./engine.js'), require('./forecast.js'), require('./cropdata.js'));
  } else {
    root.LRFWhy = factory(root.LRFEngine, root.LRFForecast, root.LRFCropData);
  }
})(typeof self !== 'undefined' ? self : this, function (E, F, D) {
  'use strict';

  const EPS_UNIT = 1e-6;
  const EPS_MONEY = 0.01;
  const ENV_NAME = {
    field: 'Field',
    tunnel: 'Unheated tunnel',
    heated: 'Heated greenhouse',
    tower: 'Towers',
    tray: 'Live trays',
  };
  const ENV_SHORT = {
    field: 'field',
    tunnel: 'tunnel',
    heated: 'heated greenhouse',
    tower: 'towers',
    tray: 'live trays',
  };
  const BASIS_WORD = {
    plant: ['plant', 'plants'],
    ft: ['bed-foot', 'bed-feet'],
    tray: ['tray', 'trays'],
    container: ['container', 'containers'],
    site: ['site', 'sites'],
  };

  /** Whole-number or clean decimal formatter for labels inside rules (keeps precision, no currency rounding). */
  function fmtNum(n, maxDigits = 3) {
    if (!Number.isFinite(n)) return '—';
    const rounded = Math.abs(n) < 1e-12 ? 0 : n;
    return Number(rounded.toFixed(maxDigits)).toLocaleString('en-US', { maximumFractionDigits: maxDigits });
  }

  function fmtPct(ratio) {
    if (!Number.isFinite(ratio)) return '—';
    return `${fmtNum(ratio * 100, 1)}%`;
  }

  function fmtPrice(n) {
    if (!Number.isFinite(n)) return '—';
    return Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function perUnitWord(unit, group) {
    if (group === 'flower' && /^(each|stems?)$/i.test(String(unit || ''))) return 'stem';
    return unit === 'each' || !unit ? 'each' : String(unit);
  }

  function basisKind(ep, r) {
    if (ep.basis === 'plant' && r && r.tw) return 'site';
    return ep.basis || 'plant';
  }

  function basisWord(kind, n) {
    const pair = BASIS_WORD[kind] || BASIS_WORD.plant;
    return Math.abs(n - 1) < 1e-9 ? pair[0] : pair[1];
  }

  function ownCropRecord(plan, cropId) {
    return (plan.crops || []).find(c => c && c.id === cropId) || null;
  }

  function libCropRecord(eng, cropId) {
    return ((eng.lib && eng.lib.crops) || []).find(c => c && c.id === cropId) || null;
  }

  function frozenCropField(p, key) {
    const snap = p && p.growingDefaults;
    if (!snap || snap.v !== 1 || snap.cropId !== p.cropId) return null;
    const fields = snap.crop;
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return null;
    const entry = fields[key];
    return entry && typeof entry === 'object' ? entry : null;
  }

  function cropPriceFocusKey(eng, cropId) {
    const hasHarvestThing = eng.thingsOf(cropId).some(t => t.from === 'harvest');
    return hasHarvestThing ? `sold|${cropId}|price` : `sheet|${cropId}|price`;
  }

  /** Where a planting's bed/plant/tray count came from, reading only what the plan records. */
  function countSource(eng, p, r, ep) {
    const kind = basisKind(ep, r);
    const cropId = p.cropId;
    if (kind === 'tray') {
      if (p.liveTray) {
        return { code: 'tray-plan', label: 'Live tray plan', confirmed: true, where: { view: 'trays', tab: 'live', cropId } };
      }
      if (p.trays != null && p.trays !== '') {
        return { code: 'planting', label: 'Planting’s own · not recorded', confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
      }
      return { code: 'layout', label: 'Bench layout', confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
    }
    if (kind === 'site') {
      if (p.towerUsedSites != null && p.towerUsedSites !== '') {
        return { code: 'planting', label: 'Planting’s own · not recorded', confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
      }
      return { code: 'layout', label: 'Tower layout', confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
    }
    if (kind === 'container') {
      if (p.ft != null && p.ft !== '') {
        return { code: 'planting', label: 'Planting’s own · not recorded', confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
      }
      return { code: 'layout', label: 'Container layout', confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
    }
    if (kind === 'ft') {
      if (p.ft != null && p.ft !== '') {
        return { code: 'planting', label: 'Planting’s own bed length', confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
      }
      return { code: 'layout', label: 'Bed layout', confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
    }
    if (r && r.ct) {
      if (p.perC != null && p.perC !== '') {
        return { code: 'planting', label: 'Planting’s own · not recorded', confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
      }
      return { code: 'layout', label: 'Container layout', confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
    }
    if (p.inRow != null || p.rowsPerBed != null || p.rowSp != null || (r && r.layout && Object.prototype.hasOwnProperty.call(r.layout, 'plantCount'))) {
      return { code: 'planting', label: 'Bed + planting’s own spacing', confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
    }
    if (frozenCropField(p, 'inRow') || frozenCropField(p, 'rowsPerBed') || frozenCropField(p, 'rowSp')) {
      return { code: 'planting-copy', label: 'Bed + planting’s own copy · not recorded', confirmed: true, where: { view: 'assume', cropId, focus: `sheet|${cropId}|inRow` } };
    }
    const own = ownCropRecord(eng.plan, cropId);
    const lib = libCropRecord(eng, cropId);
    const ownSpacing = own && (
      (own.inRow != null && (!lib || Number(own.inRow) !== Number(lib.inRow))) ||
      (own.rowsPerBed != null && (!lib || Number(own.rowsPerBed) !== Number(lib.rowsPerBed))) ||
      (own.rowSp != null && (!lib || Number(own.rowSp) !== Number(lib.rowSp)))
    );
    if (ownSpacing) {
      return { code: 'not-recorded', label: 'Bed + crop record (not recorded)', confirmed: true, where: { view: 'assume', cropId, focus: `sheet|${cropId}|inRow` } };
    }
    return { code: 'library', label: 'Bed + library spacing', confirmed: true, where: { view: 'assume', cropId, focus: `sheet|${cropId}|inRow` } };
  }

  /** Where a planting's yield figure came from, using only what the plan records. */
  function yieldSource(eng, p, r, y0, ep, hc) {
    const cropId = p.cropId;
    const liveTray = !!(r && r.rack && r.c && r.c.micro);
    if (liveTray) {
      return { code: 'tray-plan', label: 'Live tray (1 per tray)', confirmed: true, env: 'tray', where: { view: 'trays', tab: 'live', cropId } };
    }
    if (ep.from === 'bed' || ep.from === 'place') {
      return {
        code: 'crop-line',
        label: 'Crop’s line (typed)',
        confirmed: true,
        env: eng.envOf(r.b) || '',
        where: { view: 'assume', cropId, focus: `thing|${ep.thing}|yield` },
      };
    }
    const env = eng.envOf(r.b) || '';
    if (y0.by === 'own') {
      return {
        code: 'planting',
        label: 'Planting’s own · not recorded',
        confirmed: true,
        env,
        where: { view: 'map', plantingId: p.id, cropId },
      };
    }
    if (y0.by === 'variety') {
      return {
        code: 'variety-line',
        label: 'Variety’s line (typed)',
        confirmed: true,
        env,
        where: { view: 'assume', cropId, varietyId: p.varietyId || '', focus: `v|${p.varietyId}|yield|${env}` },
      };
    }
    if (y0.by === 'crop') {
      return {
        code: 'crop-line',
        label: 'Crop’s line (typed)',
        confirmed: true,
        env,
        where: { view: 'assume', cropId, focus: `strip|${cropId}|${env}|yield` },
      };
    }
    const where = { view: 'assume', cropId, focus: env ? `strip|${cropId}|${env}|yield` : null };
    const snap = frozenCropField(p, 'yield');
    if (snap && snap.present === true) {
      return { code: 'planting-copy', label: 'Planting’s own copy · not recorded', confirmed: false, env, where };
    }
    const own = ownCropRecord(eng.plan, cropId);
    const lib = libCropRecord(eng, cropId);
    if (hc && hc.open && hc.open.yield) {
      return { code: 'not-recorded', label: 'Starting value (not recorded)', confirmed: false, env, where };
    }
    if (own && own.yield != null && own.yield !== '' && (!lib || Number(own.yield) !== Number(lib.yield))) {
      return { code: 'not-recorded', label: 'Not recorded (crop record)', confirmed: false, env, where };
    }
    if (lib && lib.yield != null && lib.yield !== '') {
      return { code: 'library', label: 'Library', confirmed: false, env, where };
    }
    return { code: 'not-recorded', label: 'Not recorded', confirmed: false, env, where };
  }

  /** Where a planting's sold share (mk) came from, using only what the plan records. */
  function shareSource(eng, p, r, hc) {
    const cropId = p.cropId;
    if (r && r.rack && r.c && r.c.micro) {
      return { code: 'tray-plan', label: 'Live tray (100%)', confirmed: true, where: { view: 'trays', tab: 'live', cropId } };
    }
    if (eng.settings && eng.settings.houseKeeps === false) {
      return { code: 'farm-setting', label: 'Every crop (farm setting)', confirmed: true, where: { view: 'assume', cropId: 'farm', focus: 'farm|house' } };
    }
    const rule = eng.sellRule(cropId);
    if (rule && rule.share != null) {
      return { code: 'crop-line', label: 'Crop’s line (typed)', confirmed: true, where: { view: 'assume', cropId, focus: `home|${cropId}` } };
    }
    const where = { view: 'assume', cropId, focus: `home|${cropId}` };
    const snap = frozenCropField(p, 'mk');
    if (snap && snap.present === true) {
      return { code: 'planting-copy', label: 'Planting’s own copy · not recorded', confirmed: false, where };
    }
    const own = ownCropRecord(eng.plan, cropId);
    const lib = libCropRecord(eng, cropId);
    if (own && own.mk != null && own.mk !== '' && (!lib || Number(own.mk) !== Number(lib.mk))) {
      return { code: 'not-recorded', label: 'Not recorded (crop record)', confirmed: false, where };
    }
    if (lib && lib.mk != null && lib.mk !== '') {
      return { code: 'library', label: 'Library', confirmed: false, where };
    }
    return { code: 'not-recorded', label: 'Default 90% (not recorded)', confirmed: false, where };
  }

  /** Where a planting's unit price came from, using only what the plan records. */
  function priceSource(eng, p, r, ep, hc, year) {
    const cropId = p.cropId;
    const use = F.useOf(eng, p);
    if (use && use.personal) {
      const byWord = use.by === 'bed' ? 'bed' : use.by === 'garden' ? 'garden' : 'planting';
      return {
        code: 'personal',
        label: `Personal use (${byWord})`,
        confirmed: true,
        where: { view: 'map', plantingId: p.id, cropId },
      };
    }
    if (ep.by === 'thing' && ep.thing) {
      const focus = ep.from === 'harvest' ? `sold|${cropId}|${ep.thing}|price` : `thing|${ep.thing}|price`;
      return {
        code: 'crop-line',
        label: 'Crop’s line (typed)',
        confirmed: true,
        where: { view: 'assume', cropId, focus },
      };
    }
    if (p.price != null && p.price !== '') {
      if (p.liveTray) {
        return {
          code: 'tray-plan',
          label: 'Live tray plan',
          confirmed: true,
          where: { view: 'trays', tab: 'live', cropId },
        };
      }
      return {
        code: 'planting',
        label: 'Planting’s own · not recorded',
        confirmed: false,
        where: { view: 'map', plantingId: p.id, cropId },
      };
    }
    const savedV = eng.variety(p.varietyId);
    const v = savedV && savedV.cropId === cropId ? savedV : null;
    if (v && eng.sellVRule(v.id).price != null) {
      return {
        code: 'variety-line',
        label: 'Variety’s line (typed)',
        confirmed: true,
        where: { view: 'assume', cropId, varietyId: v.id, focus: `v|${v.id}|price` },
      };
    }
    const focus = cropPriceFocusKey(eng, cropId);
    const where = { view: 'assume', cropId, focus };
    const rule = eng.sellRule(cropId);
    if (rule && rule.price != null) {
      if (hc && hc.looked === 0) {
        return { code: 'crop-line', label: 'Crop’s line (unit changed · unconfirmed)', confirmed: false, where };
      }
      return { code: 'crop-line', label: 'Crop’s line (typed)', confirmed: true, where };
    }
    const confirmed = !!(hc && D.priceConfirmed(hc, year));
    const snap = frozenCropField(p, 'price');
    if (snap && snap.present === true) {
      return {
        code: 'planting-copy',
        label: 'Planting’s own copy · not recorded',
        confirmed: false,
        where,
      };
    }
    const own = ownCropRecord(eng.plan, cropId);
    const lib = libCropRecord(eng, cropId);
    if (own && own.price != null && own.price !== '' && (!lib || Number(own.price) !== Number(lib.price))) {
      return {
        code: 'not-recorded',
        label: confirmed ? `Crop record · confirmed for ${year}` : 'Not recorded (crop record)',
        confirmed,
        where,
      };
    }
    if (lib && lib.price != null && lib.price !== '') {
      return {
        code: 'library',
        label: confirmed ? `Library · confirmed for ${year}` : 'Library',
        confirmed,
        where,
      };
    }
    return { code: 'not-recorded', label: 'Not set', confirmed: false, where };
  }

  /** Where a young perennial stand's yield share came from. */
  function youngSource(eng, p, ep) {
    if (!ep.age || ep.age.season >= 3) return null;
    const cropId = p.cropId;
    if (ep.age.season === 0) {
      return { code: 'planting', label: `Planted ${ep.age.year}`, confirmed: true, where: { view: 'map', plantingId: p.id, cropId } };
    }
    const idx = ep.age.season - 1;
    const cells = eng.youngFor(cropId) || [];
    const cell = cells[idx];
    const where = { view: 'assume', cropId, focus: `young|${cropId}|${idx}` };
    if (cell && cell.mine != null) {
      return { code: 'crop-line', label: 'Crop’s line (typed)', confirmed: true, where };
    }
    if (cell && cell.fallback != null) {
      return { code: 'guide', label: 'Published guide', confirmed: false, where };
    }
    return { code: 'not-recorded', label: 'Not recorded', confirmed: true, where };
  }

  function sumArray(arr) {
    let total = 0;
    for (let i = 0; i < arr.length; i++) {
      total += arr[i];
    }
    return total;
  }

  /**
   * Explain one Forecast row (or one period / carried slice of it) strictly from the engine's own numbers.
   * Never recomputes yield formulas; multiplies the engine's returned factors and checks them against
   * both engine units and Forecast shown amounts and dollars. Any mismatch is reported in `findings`.
   */
  function explainRow(eng, model, row, options = {}) {
    const picked = !!options.picked;
    const part = options.part === 'own' || options.part === 'carried' ? options.part : undefined;
    const hasWindow = options.i0 != null && options.i1 != null;
    const i0 = hasWindow ? options.i0 : 0;
    const i1 = hasWindow ? options.i1 : model.days - 1;
    const dollarsOnly = !!options.dollarsOnly;
    const hc = eng.harvestFor(row.cropId);
    const findings = [];
    const entries = [];

    for (const x of row.plantings || []) {
      let shownAmount;
      if (hasWindow) {
        shownAmount = F.share(x, i0, i1, picked, part);
      } else if (picked) {
        shownAmount = F.share(x, 0, model.days - 1, true);
      } else if (part === 'carried') {
        shownAmount = x.carried || 0;
      } else if (part === 'own') {
        shownAmount = (x.inYear || 0) - (x.carried || 0);
      } else {
        shownAmount = x.inYear || 0;
      }
      const shownDollars = picked ? 0 : shownAmount * (x.price || 0);
      if (!(shownAmount > 1e-9)) continue;
      if (dollarsOnly && !(shownDollars > 1e-9)) continue;

      const r = x.r || eng.calc(x.p);
      const y0 = r ? eng.yieldOf(x.p, r) : null;
      const parts = y0 && eng.soldOf ? eng.soldOf(x.p, r, y0) || [y0] : y0 ? [y0] : [];
      const ep = parts.find(q => (q.thing || '') === (row.thing || '') && q.unit === row.unit);
      if (!r || !y0 || !ep) {
        findings.push(`Planting ${x.p.id}: engine returned no matching part for ${row.name}.`);
        continue;
      }

      const bKind = basisKind(ep, r);
      const cSrc = countSource(eng, x.p, r, ep);
      const ySrc = yieldSource(eng, x.p, r, y0, ep, hc);
      const sSrc = shareSource(eng, x.p, r, hc);
      const pSrc = priceSource(eng, x.p, r, ep, hc, model.year);
      const aSrc = youngSource(eng, x.p, ep);

      // Weekly pattern: on a packed second unit, soldOf clears ep.perWeek while keeping ep.per from y0.
      const isWeekly = (ep.pattern === 'weekly' && ep.perWeek != null) || (!!ep.packed && y0.pattern === 'weekly' && y0.perWeek != null);
      const perWeek = isWeekly ? (ep.perWeek != null ? ep.perWeek : y0.perWeek) : null;
      const harvestDays = isWeekly
        ? (ep.first && ep.last && !ep.packed ? E.dayDiff(ep.last, ep.first) + 1 : r.harvestDays)
        : null;
      const harvestWeeks = isWeekly ? harvestDays / 7 : null;
      const yieldFactor = isWeekly ? perWeek * harvestWeeks : ep.per;

      if (isWeekly && Math.abs(yieldFactor - ep.per) > EPS_UNIT * Math.max(1, Math.abs(ep.per))) {
        findings.push(`Planting ${x.p.id}: weekly yield ${fmtNum(perWeek)} × ${fmtNum(harvestWeeks, 2)} wk = ${fmtNum(yieldFactor)}, but engine gave ${fmtNum(ep.per)}.`);
      }

      const mk = ep.mk;
      const harvestPart = ep.part == null ? 1 : ep.part;
      const young = ep.age ? ep.age.share / 100 : 1;
      const scale = ep.scale == null ? 1 : ep.scale;
      const lineSlice = !ep.thing && ep.slice != null ? ep.slice : 1;
      const packLeft = ep.packed ? ep.packed.left : 1;
      const packShare = ep.packed ? ep.packed.share / 100 : 1;
      const packConv = ep.packed ? (ep.packed.way === 'weighs' ? ep.packed.n : 1 / ep.packed.n) : 1;

      const engineUnits = ep.count * yieldFactor * mk * harvestPart * young * scale * lineSlice * packLeft * packShare * packConv;

      if (Math.abs(engineUnits - ep.units) > EPS_UNIT * Math.max(1, Math.abs(ep.units))) {
        findings.push(`Planting ${x.p.id}: engine parts multiply to ${fmtNum(engineUnits, 4)}, but engine units is ${fmtNum(ep.units, 4)}.`);
      }
      if (Math.abs(engineUnits - x.units) > EPS_UNIT * Math.max(1, Math.abs(x.units))) {
        findings.push(`Planting ${x.p.id}: engine units (${fmtNum(engineUnits, 4)}) differs from forecast planting units (${fmtNum(x.units, 4)}).`);
      }

      const availSum = x.avail ? sumArray(x.avail) : x.units;
      if (x.avail && Math.abs(availSum - x.units) > EPS_UNIT * Math.max(1, Math.abs(x.units))) {
        findings.push(`Planting ${x.p.id}: daily availability sums to ${fmtNum(availSum, 4)}, but planting units is ${fmtNum(x.units, 4)}.`);
      }

      const crossesYear = x.avail ? (x.lo < 0 || x.lo + x.avail.length > model.days) : false;
      const needsWindow = hasWindow || crossesYear || part === 'carried' || (part === 'own' && (x.carried || 0) > 1e-9) || picked;
      let windowFactor = 1;
      let windowReason = '';
      if (needsWindow) {
        const seriesSum = x.avail ? F.share(x, i0, i1, picked, part) : shownAmount;
        const denom = picked && x.out ? sumArray(x.out) : availSum;
        windowFactor = denom > 0 ? seriesSum / denom : 0;
        if (Math.abs(windowFactor - 1) <= 1e-9) {
          windowFactor = 1;
        } else if (hasWindow) {
          windowReason = x.keep > 0 ? `in period (keeps ${fmtNum(x.keep, 1)} wk)` : 'in period';
        } else if (part === 'carried' || (x.lo < 0 && Math.abs(seriesSum - (x.carried || 0)) <= EPS_UNIT)) {
          windowReason = x.keep > 0 ? `carried in (keeps ${fmtNum(x.keep, 1)} wk)` : 'carried in';
        } else if (x.lo + (x.avail ? x.avail.length : 0) > model.days) {
          windowReason = x.keep > 0
            ? `in ${model.year} (keeps ${fmtNum(x.keep, 1)} wk; rest in ${model.year + 1})`
            : `in ${model.year} (rest in ${model.year + 1})`;
        } else if (x.lo < 0) {
          windowReason = `in ${model.year}`;
        }
      }

      const chainUnits = engineUnits * windowFactor;
      const expectedPrice = x.personal ? 0 : ep.price;
      if (Math.abs(expectedPrice - (x.price || 0)) > 1e-9) {
        findings.push(`Planting ${x.p.id}: engine price (${fmtPrice(expectedPrice)}) differs from forecast price (${fmtPrice(x.price || 0)}).`);
      }
      const price = expectedPrice;
      const chainDollars = picked ? 0 : chainUnits * price;

      if (Math.abs(chainUnits - shownAmount) > EPS_UNIT * Math.max(1, Math.abs(shownAmount))) {
        findings.push(`Planting ${x.p.id}: chain gives ${fmtNum(chainUnits, 4)} ${row.unit}, Forecast shows ${fmtNum(shownAmount, 4)}.`);
      }
      if (!picked && Math.abs(chainDollars - shownDollars) > EPS_MONEY * Math.max(1, Math.abs(shownDollars) / 1000)) {
        findings.push(`Planting ${x.p.id}: chain gives ${fmtPrice(chainDollars)}, Forecast shows ${fmtPrice(shownDollars)}.`);
      }

      const adjustments = [];
      if (isWeekly) {
        adjustments.push({
          kind: 'weeks',
          label: `${fmtNum(harvestWeeks, 2)} wk (${harvestDays} d)`,
          factor: harvestWeeks,
          source: 'Harvest window',
        });
      }
      if (Math.abs(scale - 1) > 1e-9) {
        const scaleLabel = ep.rowsFor
          ? `${r.totalRows} of ${ep.rowsFor} rows`
          : ep.inRowFor
            ? `${fmtNum(r.inRow, 1)} in vs ${fmtNum(ep.inRowFor, 1)} in`
            : `× ${fmtNum(scale, 3)}`;
        adjustments.push({ kind: 'scale', label: scaleLabel, factor: scale, source: 'Crop’s line (typed)' });
      }
      if (Math.abs(harvestPart - 1) > 1e-9) {
        const whyCut = r.frostCut ? 'first frost' : r.failed ? 'marked failed' : r.actualClear ? 'cleared early' : 'season end';
        adjustments.push({
          kind: 'part',
          label: `${fmtPct(harvestPart)} (${r.harvestDays} of ${r.expectedHarvestDays} d · ${whyCut})`,
          factor: harvestPart,
          source: 'Harvest period',
        });
      }
      if (ep.age && ep.age.season < 3) {
        adjustments.push({
          kind: 'young',
          label: `${fmtPct(young)} (${ep.age.season === 0 ? 'before planted' : ep.age.season === 1 ? '1st season' : '2nd season'})`,
          factor: young,
          source: aSrc ? aSrc.label : 'Stand age',
          where: aSrc ? aSrc.where : null,
          confirmed: aSrc ? aSrc.confirmed : true,
        });
      }
      if (Math.abs(lineSlice - 1) > 1e-9) {
        adjustments.push({
          kind: 'slice',
          label: `${fmtPct(lineSlice)} kept as ${perUnitWord(row.unit, row.group)}`,
          factor: lineSlice,
          source: 'Crop’s line (typed)',
          where: { view: 'assume', cropId: row.cropId, focus: `sold|${row.cropId}|first|share` },
        });
      }
      if (ep.packed) {
        if (Math.abs(packLeft - 1) > 1e-9) {
          adjustments.push({ kind: 'bed-left', label: `${fmtPct(packLeft)} of bed`, factor: packLeft, source: 'Crop’s line (typed)' });
        }
        adjustments.push({
          kind: 'pack-share',
          label: `${fmtNum(ep.packed.share, 1)}% of harvest`,
          factor: packShare,
          source: 'Crop’s line (typed)',
          where: { view: 'assume', cropId: row.cropId, focus: `sold|${row.cropId}|${ep.thing}|share` },
        });
        const convLabel = ep.packed.way === 'weighs'
          ? `× ${fmtNum(ep.packed.n, 3)} ${perUnitWord(row.unit, row.group)}/${perUnitWord(ep.packed.of, row.group)}`
          : `÷ ${fmtNum(ep.packed.n, 3)} ${perUnitWord(ep.packed.of, row.group)}/${perUnitWord(row.unit, row.group)}`;
        adjustments.push({
          kind: 'pack-conv',
          label: convLabel,
          factor: packConv,
          source: 'Crop’s line (typed)',
          where: { view: 'assume', cropId: row.cropId, focus: `sold|${row.cropId}|${ep.thing}|helper` },
        });
      }
      if (Math.abs(windowFactor - 1) > 1e-9) {
        adjustments.push({
          kind: 'window',
          label: `${fmtPct(windowFactor)} ${windowReason}`.trim(),
          factor: windowFactor,
          source: x.keep > 0 ? 'Storage drawdown' : 'Year boundary',
        });
      }

      entries.push({
        plantingId: x.p.id,
        bedId: x.p.bedId,
        varietyId: x.p.varietyId || '',
        env: eng.isRack(r.b) ? 'tray' : eng.envOf(r.b) || '',
        basis: bKind,
        count: ep.count,
        bedSlice: ep.from === 'bed' && ep.slice != null && Math.abs(ep.slice - 1) > 1e-9 ? ep.slice : null,
        fullCount: y0.count,
        countSource: cSrc,
        pattern: isWeekly ? 'weekly' : ep.pattern,
        yieldUnit: ep.packed ? ep.packed.of : row.unit,
        yieldRate: isWeekly ? perWeek : ep.per,
        isWeekly,
        harvestDays,
        harvestWeeks,
        yieldTotalPer: yieldFactor,
        yieldSource: ySrc,
        mk,
        shareSource: sSrc,
        harvestPart,
        young,
        scale,
        lineSlice,
        packed: ep.packed || null,
        windowFactor,
        windowReason,
        keep: x.keep || 0,
        adjustments,
        engineUnits,
        chainUnits,
        shownAmount,
        price,
        priceSource: pSrc,
        personal: !!x.personal,
        chainDollars,
        shownDollars,
      });
    }

    // Group plantings that share identical multipliers and provenances; by distributivity the grouped line still multiplies exactly.
    const groups = new Map();
    for (const e of entries) {
      const adjKey = e.adjustments.map(a => `${a.kind}:${a.label}:${a.factor.toFixed(9)}:${a.source}`).join('|');
      const key = JSON.stringify([
        e.basis,
        e.bedSlice,
        e.countSource.code,
        e.countSource.label,
        e.yieldUnit,
        e.yieldRate,
        e.isWeekly,
        e.harvestDays,
        e.yieldSource.code,
        e.yieldSource.label,
        e.yieldSource.env || '',
        e.mk,
        e.shareSource.code,
        e.shareSource.label,
        e.price,
        e.priceSource.code,
        e.priceSource.label,
        e.personal,
        e.keep,
        adjKey,
      ]);
      let line = groups.get(key);
      if (!line) {
        line = {
          plantings: 0,
          plantingIds: [],
          basis: e.basis,
          count: 0,
          bedSlice: e.bedSlice,
          countSource: e.countSource,
          pattern: e.pattern,
          yieldUnit: e.yieldUnit,
          yieldRate: e.yieldRate,
          isWeekly: e.isWeekly,
          harvestDays: e.harvestDays,
          harvestWeeks: e.harvestWeeks,
          yieldTotalPer: e.yieldTotalPer,
          yieldSource: e.yieldSource,
          mk: e.mk,
          shareSource: e.shareSource,
          adjustments: e.adjustments,
          keep: e.keep,
          price: e.price,
          priceSource: e.priceSource,
          personal: e.personal,
          amount: 0,
          dollars: 0,
          shownAmount: 0,
          shownDollars: 0,
          envs: new Set(),
        };
        groups.set(key, line);
      }
      line.plantings += 1;
      line.plantingIds.push(e.plantingId);
      line.count += e.count;
      line.shownAmount += e.shownAmount;
      line.shownDollars += e.shownDollars;
      if (e.env) line.envs.add(e.env);
    }

    const lines = [];
    for (const line of groups.values()) {
      let mult = line.yieldRate * line.mk;
      for (const adj of line.adjustments) {
        mult *= adj.factor;
      }
      line.amount = line.count * mult;
      line.dollars = picked ? 0 : line.amount * line.price;
      line.envs = [...line.envs];
      if (Math.abs(line.amount - line.shownAmount) > EPS_UNIT * Math.max(1, Math.abs(line.shownAmount))) {
        findings.push(`Grouped line (${line.plantings} plantings): parts multiply to ${fmtNum(line.amount, 4)}, Forecast sums to ${fmtNum(line.shownAmount, 4)}.`);
      }
      if (!picked && Math.abs(line.dollars - line.shownDollars) > EPS_MONEY * Math.max(1, Math.abs(line.shownDollars) / 1000)) {
        findings.push(`Grouped line (${line.plantings} plantings): parts multiply to ${fmtPrice(line.dollars)}, Forecast sums to ${fmtPrice(line.shownDollars)}.`);
      }
      lines.push(line);
    }
    lines.sort((a, b) => b.dollars - a.dollars || b.amount - a.amount || b.plantings - a.plantings);

    const computedAmount = lines.reduce((sum, l) => sum + l.amount, 0);
    const computedDollars = lines.reduce((sum, l) => sum + l.dollars, 0);

    // Target figure from the Forecast row itself.
    let targetAmount;
    let targetDollars;
    if (hasWindow) {
      if (picked) {
        targetAmount = F.sum(row.picked, i0, i1);
        targetDollars = 0;
      } else if (part === 'carried') {
        targetAmount = F.sum(row.carried, i0, i1);
        targetDollars = F.sum(row.carriedValue, i0, i1);
      } else if (part === 'own') {
        targetAmount = F.sum(row.days, i0, i1) - F.sum(row.carried, i0, i1);
        targetDollars = F.sum(row.value, i0, i1) - F.sum(row.carriedValue, i0, i1);
      } else {
        targetAmount = F.sum(row.days, i0, i1);
        targetDollars = F.sum(row.value, i0, i1);
      }
    } else if (picked) {
      targetAmount = row.pickedTotal;
      targetDollars = 0;
    } else if (part === 'carried') {
      targetAmount = row.carriedTotal;
      targetDollars = row.carriedWorth;
    } else if (part === 'own') {
      targetAmount = row.total - row.carriedTotal;
      targetDollars = row.worth - row.carriedWorth;
    } else {
      targetAmount = row.total;
      targetDollars = row.worth;
    }
    if (dollarsOnly) {
      targetAmount = entries.reduce((sum, e) => sum + e.shownAmount, 0);
      targetDollars = entries.reduce((sum, e) => sum + e.shownDollars, 0);
    }

    const amountDiff = Math.abs(computedAmount - targetAmount);
    const dollarsDiff = Math.abs(computedDollars - targetDollars);
    if (amountDiff > 1e-5 * Math.max(1, Math.abs(targetAmount))) {
      findings.push(`Total amount from parts (${fmtNum(computedAmount, 4)} ${row.unit}) differs from Forecast (${fmtNum(targetAmount, 4)} ${row.unit}).`);
    }
    if (!picked && dollarsDiff > EPS_MONEY * Math.max(1, Math.abs(targetDollars) / 1000)) {
      findings.push(`Total revenue from parts (${fmtPrice(computedDollars)}) differs from Forecast (${fmtPrice(targetDollars)}).`);
    }

    const hasAdjustments = lines.some(l => l.adjustments.length > 0);
    const keeps = row.keeps || lines.reduce((k, l) => Math.max(k, l.keep || 0), 0);

    return {
      row,
      cropId: row.cropId,
      name: row.name,
      unit: row.unit,
      group: row.group,
      thing: row.thing || '',
      picked,
      part: part || 'all',
      keeps,
      plantings: entries.length,
      entries,
      lines,
      hasAdjustments,
      computedAmount,
      targetAmount,
      amountDiff,
      computedDollars,
      targetDollars,
      dollarsDiff,
      matches: findings.length === 0,
      findings,
    };
  }

  /**
   * Unconfirmed figures across the Forecast, sorted by dollars resting on each figure (highest first).
   * One line per unconfirmed editable figure, up to `limit` (default 10).
   * Rule #5: one crop's dollars resting on two unconfirmed figures are never added twice in any total.
   */
  function checkFirst(eng, model, options = {}) {
    const limit = options.limit == null ? 10 : Math.max(0, options.limit);
    const figures = new Map();
    const allExposed = new Map();
    let totalRevenue = 0;

    function addFigure(key, meta, contribKey, dollars, sampleValue, sourceLabel) {
      let item = figures.get(key);
      if (!item) {
        item = {
          key,
          kind: meta.kind,
          cropId: meta.cropId,
          cropName: meta.cropName,
          env: meta.env || '',
          what: meta.what,
          where: meta.where,
          dollars: 0,
          plantings: 0,
          contribs: new Map(),
          values: new Set(),
          sources: new Set(),
        };
        figures.set(key, item);
      }
      if (!item.contribs.has(contribKey)) {
        item.contribs.set(contribKey, dollars);
        item.dollars += dollars;
        item.plantings += 1;
      }
      if (sampleValue) item.values.add(sampleValue);
      if (sourceLabel) item.sources.add(sourceLabel);
    }

    for (const row of model.rows || []) {
      const hc = eng.harvestFor(row.cropId);
      const crop = eng.crop(row.cropId);
      const cropName = crop ? crop.name : row.name;
      for (const x of row.plantings || []) {
        const dollars = (x.inYear || 0) * (x.price || 0);
        if (!(dollars > 0) || x.personal) continue;
        totalRevenue += dollars;
        const r = x.r || eng.calc(x.p);
        const y0 = r ? eng.yieldOf(x.p, r) : null;
        if (!r || !y0) continue;
        const parts = eng.soldOf ? eng.soldOf(x.p, r, y0) || [y0] : [y0];
        const ep = parts.find(q => (q.thing || '') === (row.thing || '') && q.unit === row.unit);
        if (!ep) continue;

        const contribKey = `${row.key}|${x.p.id}`;
        let exposed = false;

        // 1. Unconfirmed price
        const pSrc = priceSource(eng, x.p, r, ep, hc, model.year);
        if (!pSrc.confirmed) {
          exposed = true;
          const uWord = perUnitWord(row.unit, row.group);
          const valLabel = `${fmtPrice(x.price)}/${uWord}`;
          if (pSrc.code === 'planting') {
            addFigure(
              `planting-price|${x.p.id}`,
              { kind: 'price', cropId: row.cropId, cropName, what: 'Price (planting)', where: pSrc.where },
              contribKey,
              dollars,
              valLabel,
              pSrc.label
            );
          } else {
            addFigure(
              `price|${row.cropId}`,
              { kind: 'price', cropId: row.cropId, cropName, what: 'Price', where: pSrc.where },
              contribKey,
              dollars,
              valLabel,
              pSrc.label
            );
          }
        }

        // 2. Unconfirmed yield (per crop and growing place)
        const ySrc = yieldSource(eng, x.p, r, y0, ep, hc);
        if (!ySrc.confirmed) {
          exposed = true;
          const env = ySrc.env || '';
          const envShort = ENV_SHORT[env] || env;
          const bKind = basisKind(ep, r);
          const yUnit = ep.packed ? ep.packed.of : row.unit;
          const isWeekly = y0.pattern === 'weekly' && y0.perWeek != null;
          const rate = isWeekly ? y0.perWeek : y0.per;
          const rateUnit = F.unitWord(rate, yUnit, row.group) || perUnitWord(yUnit, row.group);
          const valLabel = `${fmtNum(rate, 2)} ${rateUnit}/${basisWord(bKind, 1)}${isWeekly ? '/wk' : ''}`;
          addFigure(
            `yield|${row.cropId}|${env}`,
            {
              kind: 'yield',
              cropId: row.cropId,
              cropName,
              env,
              what: envShort ? `Yield · ${envShort}` : 'Yield',
              where: ySrc.where,
            },
            contribKey,
            dollars,
            valLabel,
            ySrc.label
          );
        }

        // 3. Unconfirmed young-stand share (when a perennial uses a published share nobody typed)
        const aSrc = youngSource(eng, x.p, ep);
        if (aSrc && !aSrc.confirmed && ep.age) {
          exposed = true;
          const yrLabel = ep.age.season === 1 ? '1st-year yield' : '2nd-year yield';
          addFigure(
            `young|${row.cropId}|${ep.age.season - 1}`,
            { kind: 'young', cropId: row.cropId, cropName, what: yrLabel, where: aSrc.where },
            contribKey,
            dollars,
            `${fmtNum(ep.age.share, 1)}%`,
            aSrc.label
          );
        }

        if (exposed && !allExposed.has(contribKey)) {
          allExposed.set(contribKey, dollars);
        }
      }
    }

    const kindRank = { price: 0, yield: 1, young: 2 };
    const all = [...figures.values()]
      .sort((a, b) => (b.dollars - a.dollars) || (kindRank[a.kind] - kindRank[b.kind]) || a.cropName.localeCompare(b.cropName) || a.what.localeCompare(b.what))
      .map(item => {
        const vals = [...item.values];
        const srcs = [...item.sources];
        return {
          key: item.key,
          kind: item.kind,
          cropId: item.cropId,
          cropName: item.cropName,
          env: item.env,
          what: item.what,
          where: item.where,
          dollars: item.dollars,
          plantings: item.plantings,
          valueText: vals.length <= 2 ? vals.join(', ') : `${vals[0]} + ${vals.length - 1} more`,
          sourceText: srcs.length === 1 ? srcs[0] : srcs.join(', '),
          _contribs: item.contribs,
        };
      });

    const items = all.slice(0, limit);
    const shownExposed = new Map();
    for (const item of items) {
      for (const [k, d] of item._contribs) {
        if (!shownExposed.has(k)) shownExposed.set(k, d);
      }
    }

    const cleanItems = items.map(({ _contribs, ...rest }) => rest);
    const unconfirmedDollars = [...allExposed.values()].reduce((s, d) => s + d, 0);
    const shownDollars = [...shownExposed.values()].reduce((s, d) => s + d, 0);
    const unconfirmedPrices = all.filter(item => item.kind === 'price').length;

    return {
      items: cleanItems,
      totalItems: all.length,
      totalRevenue,
      unconfirmedDollars,
      shownDollars,
      unconfirmedPrices,
    };
  }

  /**
   * Explain a rolled-up projected revenue total (whole season, one kind, or one period)
   * by listing its contributing Forecast rows and verifying every row's chain.
   */
  function explainTotal(eng, model, options = {}) {
    const group = options.group || null;
    const hasWindow = options.i0 != null && options.i1 != null;
    const i0 = hasWindow ? options.i0 : 0;
    const i1 = hasWindow ? options.i1 : model.days - 1;
    const sourceRows = (options.rows || model.rows || []).filter(r => (!group || r.group === group) && r.total > 0);
    const rows = [];
    const findings = [];
    let computedDollars = 0;
    let targetDollars = 0;

    for (const row of sourceRows) {
      const worth = hasWindow ? F.sum(row.value, i0, i1) : row.worth;
      const amount = hasWindow ? F.sum(row.days, i0, i1) : row.total;
      if (!(worth > 1e-9)) continue;
      const explained = explainRow(eng, model, row, hasWindow ? { i0, i1 } : {});
      if (!explained.matches) {
        for (const f of explained.findings) {
          findings.push(`${row.name}: ${f}`);
        }
      }
      const unconfKinds = new Set();
      let unconfDollars = 0;
      for (const e of explained.entries) {
        if (!(e.shownDollars > 0) || e.personal) continue;
        let hit = false;
        if (!e.priceSource.confirmed) {
          unconfKinds.add('price');
          hit = true;
        }
        if (!e.yieldSource.confirmed) {
          unconfKinds.add('yield');
          hit = true;
        }
        if (e.adjustments.some(a => a.kind === 'young' && a.confirmed === false)) {
          unconfKinds.add('young-stand share');
          hit = true;
        }
        if (hit) unconfDollars += e.shownDollars;
      }
      computedDollars += explained.computedDollars;
      targetDollars += worth;
      rows.push({
        row,
        cropId: row.cropId,
        name: row.name,
        unit: row.unit,
        group: row.group,
        amount,
        dollars: worth,
        computedDollars: explained.computedDollars,
        unconfirmedDollars: unconfDollars,
        unconfirmedKinds: [...unconfKinds],
        matches: explained.matches,
      });
    }

    rows.sort((a, b) => b.dollars - a.dollars || a.name.localeCompare(b.name));
    const unconfirmedDollars = rows.reduce((s, r) => s + r.unconfirmedDollars, 0);
    const dollarsDiff = Math.abs(computedDollars - targetDollars);
    if (dollarsDiff > EPS_MONEY * Math.max(1, rows.length)) {
      findings.push(`Sum of crop chains (${fmtPrice(computedDollars)}) differs from Forecast total (${fmtPrice(targetDollars)}).`);
    }

    return {
      rows,
      computedDollars,
      targetDollars,
      unconfirmedDollars,
      dollarsDiff,
      matches: findings.length === 0,
      findings,
    };
  }

  return {
    ENV_NAME,
    ENV_SHORT,
    fmtNum,
    fmtPct,
    fmtPrice,
    basisWord,
    perUnitWord,
    explainRow,
    explainTotal,
    checkFirst,
  };
});
