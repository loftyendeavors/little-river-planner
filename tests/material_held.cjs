'use strict';
/* #662: crops planted as bulbs, cloves or pieces (js/engine.js startFixed, calcRaw) count exact
 * non-seed units without germination markup (bulbs = Math.ceil(plants), seeds = 0). A build before
 * #662 still counted cloves, pieces, and plantingMaterial-only bulbs as seeds divided by germination.
 * Comparisons against an older build normalize ONLY that known old calc bug on non-seed plantings
 * (leaving every planting in the plan so dates, yield, forecast, bench room, and seed crops stay
 * verified bit for bit). Once the older build knows #662, normalizeOld() is a no-op.
 */
const NON_SEED = ['bulb', 'clove', 'piece'];

const knows = old => !!old && typeof old.startFixed === 'function' && old.startFixed({ plantingMaterial: 'piece', method: 'DS' }) === 'planted';

const isNonSeed = c => !!c && NON_SEED.includes(c.plantingMaterial || (c.material === 'bulb' ? 'bulb' : 'seed'));

/** Return an older build's calc result adjusted only for the pre-#662 non-seed seeds/bulbs bug. */
function normalizeOld(old, p, r) {
  if (!r || !old || knows(old)) return r;
  if (r.tw || r.rack || p.established === true || !isNonSeed(r.c)) return r;
  return { ...r, bulbs: Math.ceil(r.plants), seeds: 0, seedG: 0, cells: 0, trays: 0, sow: null, plannedSow: null, sowing: null };
}

module.exports = { knows, isNonSeed, normalizeOld };
