/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The sprays and beneficials the planner knows by name (#1551), with the figures published for each. Rules only.
 *
 * A published figure is a start and never a record: it stands in the form in gray until the grower has read it off the label in hand, and what
 * they save is kept as the farm's own (js/pestlog.js, products). rei: hours to stay out. phi: days to picking. null: none was found, or the
 * label says it differs, so nothing is offered. Where each comes from: docs/design/pests-and-diseases/page/README.md, "Sources".
 *   place     'field' or 'cover', where the label for the one is not the label for the other: two rows, so that neither's figures reach the other
 *   byCrop    its days to picking differ from crop to crop: they are asked for each time and never carried over
 *   flowers   its label is for flowers and ornamentals: not offered where food stands
 *   not       crops it does not suit, by the crop's key in js/cropguide.js
 *   treats    problem codes of js/cropguide.js, so that a find already written down is offered as the reason
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const SPRAYS = [
    { id: 'oso', name: 'OSO', use: 'Leaf mold, gray mold', rei: 4, phi: 0, treats: ['leafMold', 'grayMold', 'grayMoldFruit', 'powderyMildew'] },
    { id: 'cease', name: 'Cease', use: 'Gray mold, mildew', rei: 4, phi: 0, treats: ['grayMold', 'grayMoldFruit', 'powderyMildew', 'bacterial', 'bactSpeck', 'bactSpot'] },
    { id: 'milstop', name: 'MilStop', use: 'Mildew, gray mold', rei: 4, phi: 0, treats: ['powderyMildew', 'grayMold', 'grayMoldFruit', 'septoria'] },
    { id: 'botanigard', name: 'BotaniGard 22WP', use: 'Thrips, aphids, whitefly', rei: 4, phi: 0, treats: ['thrips', 'aphids', 'whitefly'] },
    { id: 'agriphage', name: 'AgriPhage', use: 'Speck and spot', rei: 4, phi: 0, treats: ['bactSpeck', 'bactSpot', 'bacterial'] },
    { id: 'dipel', name: 'DiPel', use: 'Caterpillars', rei: 4, phi: 0, treats: ['caterpillars'] },
    { id: 'pyganic', name: 'PyGanic 5.0', use: 'Most insects, on contact', rei: 12, phi: 0, treats: ['aphids', 'thrips', 'whitefly'] },
    { id: 'kocide', name: 'Kocide 3000', use: 'Speck and spot', rei: 48, phi: 0, treats: ['bactSpeck', 'bactSpot', 'bacterial'] },
    { id: 'radiant', name: 'Radiant', use: 'Thrips, caterpillars', rei: 4, phi: null, place: 'field', byCrop: true, treats: ['thrips', 'caterpillars'] },
    { id: 'radiant-cover', name: 'Radiant', use: 'Thrips, under cover', rei: null, phi: null, place: 'cover', byCrop: true, treats: ['thrips', 'caterpillars'] },
    { id: 'conserve', name: 'Conserve', use: 'Thrips, on flowers', rei: 4, phi: null, flowers: true, treats: ['thrips'] },
    { id: 'endeavor', name: 'Endeavor', use: 'Aphids and whitefly, on flowers', rei: 12, phi: null, flowers: true, treats: ['aphids', 'whitefly'] }
  ];
  const RELEASES = [
    { id: 'swirskii', name: 'Swirskii', use: 'Thrips, on peppers and cucumbers', form: 'sachets', weeks: 4, not: ['tomato'], treats: ['thrips', 'whitefly'] },
    { id: 'cucumeris', name: 'Cucumeris', use: 'Thrips, in cooler weeks', form: 'sachets', weeks: 4, treats: ['thrips'] },
    { id: 'orius', name: 'Orius', use: 'Thrips, on crops in flower', form: 'loose', not: ['tomato'], treats: ['thrips'] },
    { id: 'aphidoletes', name: 'Aphidoletes', use: 'Aphids, on a find', form: 'loose', treats: ['aphids'] }
  ];
  const LEAD = 7;   // days ahead a box of beneficials is ordered, until the grower says another

  /**
   * What is offered for a place: { offered, left }. place: { covered, food, only }: under cover or not; whether any food crop stands there; the one
   * crop's key where all of it is one crop. own: the farm's products (LRFPestLog.products). A row's `seen` says which of
   * its figures the grower has read off the label, and `own` is true where that is all of them.
   */
  function offer(kind, own, place) {
    const known = kind === 'spray' ? SPRAYS : RELEASES, mine = own.filter(x => x.kind === kind), rows = [];
    for (const x of known.filter(k => !k.place || k.place === (place.covered ? 'cover' : 'field'))) {
      const had = mine.find(p => p.id === x.id);
      if (had && had.off) continue;
      // each figure is the farm's own only where the grower has read that one; the other stays the published one, and is said to be
      const seen = { rei: had?.rei != null, phi: !x.byCrop && had?.phi != null };
      rows.push({ ...x, ...(had && { name: had.name, epa: had.epa }), rei: seen.rei ? had.rei : x.rei, phi: seen.phi ? had.phi : x.phi, seen, own: seen.rei && (seen.phi || !!x.byCrop) });
    }
    for (const x of mine) if (!x.off && !known.some(k => k.id === x.id)) rows.push({ use: '', treats: [], ...x, rei: x.rei ?? null, phi: x.phi ?? null, seen: { rei: true, phi: true }, own: true });
    const out = x => (x.flowers ? place.food : !!x.not && x.not.includes(place.only));
    return { offered: rows.filter(x => !out(x)), left: rows.filter(out) };
  }
  const API = { SPRAYS, RELEASES, LEAD, offer };
  if (node) module.exports = API;
  root.LRFPestProducts = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
