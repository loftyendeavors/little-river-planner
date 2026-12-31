/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — common crops the built-in library has no figures for, with published growing figures.
 *
 * They stand apart from js/library.js on purpose. Every crop of the library is in every list the planner offers, and a crop's shade on
 * the Map depends on how many crops there are, so a hundred more there would change a plan that uses none of them. A crop from here
 * joins a plan only when its record is saved into that plan.
 *
 *   wall          [{ group, crops: [{ id, name, known }] }]: the common crops in order, the best known first in each group. `known`: the
 *                 id is one of js/library.js. "Microgreens" stands for all of the library's trays.
 *   list          [{ id, name, group, photo }]: the crops of this file. photo: its id in the shared photo store, '' where there is none.
 *   record(id)    a new crop record, with js/library.js's field names, or null. It holds only what a source gives: a figure nobody was
 *                 found to publish is left off, never filled in.
 *   gaps(id)      the names of the figures left off. A crop whose gaps include 'dtm' can't be given a picking date. 'price' is always
 *                 one: what a crop sells for is the grower's own.
 *   sources(id)   { figures: { field: { value, unit, how, said: [{ low, high, from, used, why, source }] } }, note, firstYear }
 *   apart()       [{ id, days }]: crops whose sources put the first picking a week or more apart, of the sources that were used.
 *
 * How a figure is chosen (`figure`), the same way for every crop, from the low and high each source gives:
 *   - where all the sources share a stretch, the middle of that stretch; otherwise the middle one of the sources' own middles, so that one
 *     source far from the rest does not pull it
 *   - days are counted from the day the crop is in its bed, as everywhere in the planner. Days a source counts from sowing are turned
 *     into days in the bed only by what a source says to take off for a transplant, or, for a crop
 *     it says not to sow in open ground, by the weeks it has it in trays, unless those run too wide to give a day. A plant set out loses
 *     time, so for any other crop the weeks in trays taken off would put the first picking too early. Where a source gives days for a transplanted crop and
 *     not where they start, they are kept to read and not used
 *   - a yield by the foot of row becomes a yield a plant, at the spacing given here, because the engine's yield by the foot is by the foot
 *     of bed and does not know how many rows the source had
 *   - a source set aside stays in `said` with the reason in `why`
 * The figures are planting averages for market gardens in the northeastern US where there were any. The planner still takes off its usual
 * share for what can't be sold (engine.js, yieldOf).
 * No DOM and no storage in this file.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFCommonCrops = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const JOHNNYS = 'https://www.johnnyseeds.com/growers-library/', JSS_FILE = 'https://www.johnnyseeds.com/on/demandware.static/-/Library-Sites-JSSSharedLibrary/default/';
  // `by`: who publishes it. Two pages of one publisher are one source.
  const SOURCES = {
    neg: { by: 'New England Vegetable Management Guide', name: 'New England Vegetable Management Guide (the New England universities)', url: 'https://nevegetable.org/crops/' },
    sare: { by: 'SARE', name: 'Northeast Crop Production and Harvest Manual (Northeast SARE)', url: 'https://www.sare.org/publications/northeast-crop-production-harvest-manual/', end: '/' },
    tmu: { by: 'Toronto Metropolitan University', name: 'Crop planning chart of the Toronto Metropolitan University urban farm', url: 'https://www.torontomu.ca/university-business-services/urban-farm/resources/crop-reference-chart-crop-planning/' },
    ts: { by: 'Territorial Seed', name: 'Territorial Seed Company’s planting chart, kept by Washington State University Extension', url: 'https://wpcdn.web.wsu.edu/extension/uploads/sites/68/2015/09/TS-plantingchart.pdf' },
    jtp: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, transplanted vegetables: plants and yields', url: JOHNNYS + 'vegetables/vegetables-transplanted-crop-plant-quantity-yield-chart.html' },
    jds: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, direct-seeded vegetables: seed and yields', url: JSS_FILE + 'dwfaed60b0/assets/information/vegetables-direct-seeded-crop-seed-quantity-yield-chart.pdf' },
    jv: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, key growing information', url: JOHNNYS + 'vegetables/', end: '-key-growing-information.html' },
    jvp: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, seed page', url: 'https://www.johnnyseeds.com/vegetables/', end: '.html' },
    jhp: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, seed page', url: 'https://www.johnnyseeds.com/herbs/', end: '.html' },
    jgom: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, seed page', url: 'https://www.johnnyseeds.com/featured/multi/qis-formula-mix-gomphrena-seed-1737.html' },
    uasals: { by: 'University of Arkansas', name: 'University of Arkansas Extension, home gardening: salsify (FSA6094)', url: 'https://www.uaex.uada.edu/publications/PDF/FSA-6094.pdf' },
    uahorse: { by: 'University of Arkansas', name: 'University of Arkansas Extension, home gardening: horseradish (FSA6087)', url: 'https://www.uaex.uada.edu/publications/PDF/FSA-6087.pdf' },
    jh: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, key growing information', url: JOHNNYS + 'herbs/', end: '-key-growing-information.html' },
    jhc: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, herb growing chart', url: JSS_FILE + 'dw73614216/assets/information/herb-growing-guide-comparison-chart.pdf' },
    jfc: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, flower growing guide', url: JSS_FILE + 'dweed6cbb6/assets/information/flower-growing-guide.pdf' },
    jf: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, seed page', url: 'https://www.johnnyseeds.com/flowers/', end: '.html' },
    jcp: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, cut-flower garden planner', url: JSS_FILE + 'dw92f406f2/assets/information/easy-cut-flower-garden-set-planner.pdf' },
    jlark: { by: 'Johnny’s', name: 'Johnny’s Selected Seeds, seed page', url: 'https://www.johnnyseeds.com/featured/annual-seeds-plants/annual-flowers/qis-larkspur-formula-mix-larkspur-seed-3350.html' },
    usw: { by: 'Utah State University', name: 'Utah State University Extension, strawflower cut flower production', url: 'https://extension.usu.edu/productionhort/research/strawflower-cut-flower-production-in-utah' },
    usyard: { by: 'Utah State University', name: 'Utah State University Extension, yard and garden', url: 'https://extension.usu.edu/yardandgarden/research/', end: '.php' },
    tamu: { by: 'Texas A&M', name: 'Texas A&M AgriLife Extension, growing herbs (E-561)', url: 'https://aggie-horticulture.tamu.edu/vegetable/files/2010/10/E-561_growing_herbs_texas.pdf' },
    usupeony: { by: 'Utah State University', name: 'Utah State University Extension, high tunnel peony costs and yields', url: 'https://extension.usu.edu/productionhort/files/Peony-Cut-Flower-Production.pdf' },
    gacalla: { by: 'University of Georgia', name: 'Southeastern Floriculture (1999), calla lilies, kept by North Carolina State University', url: 'https://hortscans.ces.ncsu.edu/uploads/c/a/calla_li_51e4153fc38d4.pdf' },
    ball: { by: 'Ednie', name: 'Ednie Flower Bulb, cut calla catalog for 2023 (Ball Seed)', url: 'https://www.ballseed.com/PDF/Catalogs/Ednie-2023-Calla-CutFlowers-Catalog.pdf' },
    umdlily: { by: 'University of Maryland', name: 'University of Maryland Extension, hybrid lilies as cut flowers', url: 'https://www.extension.umd.edu/resource/production-hybrid-lilies-cut-flowers' },
    ny: { by: 'Cornell Cooperative Extension', name: 'Cornell Cooperative Extension, spacing and expected yield for New York gardens', url: 'https://dlc.cce.cornell.edu/pluginfile.php/376627/mod_resource/content/1/Recommended%20Spacing%20and%20Expected%20Yield%20for%20Garden%20Vegetables%20in%20NY.pdf' },
    rock: { by: 'Cornell Cooperative Extension', name: 'Cornell Cooperative Extension of Rockland County, vegetable planting guide', url: 'https://dlc.cce.cornell.edu/pluginfile.php/376567/mod_resource/content/1/Vegetable%20Planting%20Guide%20-%20CCE%20Rockland.pdf' },
    umcut: { by: 'UMass Extension', name: 'UMass Extension, field-grown annuals for cut flowers', url: 'https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/fact-sheets/field-grown-annuals-for-cut-flowers' },
    umblue: { by: 'UMass Extension', name: 'New England Small Fruit Management Guide, highbush blueberries', url: 'https://www.umass.edu/agriculture-food-environment/fruit/ne-small-fruit-management-guide/highbush-blueberries' },
    ks: { by: 'Kansas State University', name: 'Kansas State University, commercial specialty cut flower production (MF1034)', url: 'https://bookstore.ksre.ksu.edu/pubs/MF1034.PDF' },
    usu: { by: 'Utah State University', name: 'Utah State University Extension, cut flower production', url: 'https://digitalcommons.usu.edu/cgi/viewcontent.cgi?article=', end: '&context=extension_curall' },
    usark: { by: 'Utah State University', name: 'Utah State University Extension, larkspur cut flower production', url: 'https://projects.sare.org/media/pdf/L/a/r/Larkspur-Cut-Flower-Production-in-Utah.pdf' },
    mo: { by: 'University of Missouri', name: 'University of Missouri Extension, gladiolus (G6620)', url: 'https://extension.missouri.edu/publications/g6620' },
    ms: { by: 'Mississippi State University', name: 'Mississippi State University Extension', url: 'https://extension.msstate.edu/publications/' },
    me: { by: 'University of Maine', name: 'University of Maine Cooperative Extension, highbush blueberries (2253)', url: 'https://extension.umaine.edu/publications/2253e/' },
    nh: { by: 'University of New Hampshire', name: 'University of New Hampshire Extension, highbush blueberries', url: 'https://extension.unh.edu/resource/growing-fruit-highbush-blueberries-fact-sheet' },
    gin: { by: 'SARE', name: 'Rustic Roots Farm, Maine: ginger in a high tunnel (Northeast SARE, FNE23-048)', url: 'https://projects.sare.org/project-reports/fne23-048/' },
    psu: { by: 'Penn State', name: 'Penn State Extension, specialty and novel vegetables', url: 'https://extension.psu.edu/production-and-marketing-of-specialty-or-novel-vegetables' },
    um: { by: 'University of Minnesota', name: 'University of Minnesota Extension', url: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/' },
    wih: { by: 'University of Wisconsin', name: 'University of Wisconsin, Wisconsin Horticulture', url: 'https://hort.extension.wisc.edu/articles/', end: '/' },
    ps: { by: 'Penn State', name: 'Penn State Extension, Master Gardeners', url: 'https://extension.psu.edu/' },
    wi: { by: 'University of Wisconsin', name: 'University of Wisconsin, Jerusalem artichoke', url: 'https://corn.agronomy.wisc.edu/Crops/JerusalemArtichoke.aspx' },
    on: { by: 'Ontario Ministry of Agriculture', name: 'Ontario Ministry of Agriculture', url: 'https://www.omafra.gov.on.ca/CropOp/en/', end: '.html' },
    ky: { by: 'University of Kentucky', name: 'University of Kentucky, root crops (CCD-CP-117)', url: 'https://ccd.uky.edu/sites/default/files/2024-11/ccd-cp-117_root-crops.pdf' },
    fedco: { by: 'Fedco Seeds', name: 'Fedco Seeds, flower planting guide', url: 'https://fedcoseeds.com/forms/flower_chart.pdf' },
  };
  const sourceOf = key => {
    const [id, ...page] = key.split('/'), s = SOURCES[id];
    if (!s) throw new Error('No such source: ' + key);
    return { id, by: s.by, name: s.name, url: s.url + (page.length ? page.join('/') + (s.end || '') : '') };
  };

  // Each crop: how it is started and grown, then what each source says, as [low, high, source] or, for days, [low, high, from, source].
  //   from: 'bed' from transplanting, or from sowing where the crop is sown in its bed · 'sown' from sowing, for a crop raised in trays ·
  //         'unsaid' the source does not say
  //   sown: days to take off a count from sowing for a transplant, as [days, source]. For a crop the source says
  //         not to sow in open ground it is the middle of its weeks in trays
  //   gh weeks in the nursery · tray [[cells…], source] · seedsFt seeds a foot of row · weeks weeks of picking
  //   frost: ['tender' or 'hardy', source]
  //   crop: [unit, ...[low, high, per, source]], per 'plant', 'ft' (a foot of row), '10ft' or '100ft'
  //   aside: [field, low, high, source, why]
  const CROPS = [
    // ── greens and stalks ──
    { id: 'bok_choy', name: 'Bok choy', family: 'Brassica', photo: 'bok_choy', method: 'TP', frost: ['hardy', 'neg/salad-mix-and-microgreens'],
      inRow: [[10, 12, 'sare/bok-choy-and-chinese-cabbage'], [12, 18, 'um/growing-chinese-cabbage-and-bok-choy']], rowSp: [[12, 18, 'jv/greens/pac-choi']], gh: [[2, 4, 'jv/greens/pac-choi']], tray: [[[72, 98, 128], 'sare/bok-choy-and-chinese-cabbage'], [[72, 128], 'jv/greens/pac-choi']],
      days: [[35, 35, 'bed', 'tmu'], [40, 50, 'unsaid', 'rock']], weeks: [[3, 3, 'tmu']], crop: ['head', [1, 1, 'ft', 'sare/bok-choy-and-chinese-cabbage']] },
    { id: 'collards', name: 'Collards', family: 'Brassica', photo: 'collards', method: 'DS', frost: ['hardy', 'um/growing-collards-and-kale'],
      inRow: [[12, 18, 'jv/collards/collards'], [18, 24, 'ts'], [8, 12, 'um/growing-collards-and-kale']], rowSp: [[18, 36, 'jv/collards/collards'], [24, 48, 'ts'], [18, 30, 'um/growing-collards-and-kale']], seedsFt: [[2, 4, 'jv/collards/collards']],
      days: [[60, 60, 'bed', 'jv/collards/collards'], [55, 60, 'unsaid', 'ts']], crop: ['lb', [75, 75, '100ft', 'jds'], [50, 50, '100ft', 'ts']], note: 'Raised in trays for 4 to 6 weeks instead, it is picked about 14 days sooner after it is set out (Johnny’s).' },
    { id: 'asparagus', name: 'Asparagus', family: 'Asparagaceae', photo: 'asparagus', method: 'TP', material: 'plant', perennial: true, frost: ['hardy', 'neg/asparagus'],
      inRow: [[12, 12, 'neg/asparagus'], [10, 15, 'ts'], [12, 18, 'ny']], rowSp: [[54, 60, 'neg/asparagus'], [48, 48, 'ny']], weeks: [[6, 8, 'neg/asparagus']], firstYear: [2, 'neg/asparagus'],
      aside: [['dtm', 365, 365, 'ts', 'A year, for a crop that is picked in spring whatever day it was planted']], crop: ['lb', [5, 8, '10ft', 'ny']], note: 'Planted as crowns. Picked twice in its second year, then a little longer each spring up to 6 to 8 weeks.' },
    { id: 'mustard_greens', name: 'Mustard greens', family: 'Brassica', photo: 'mustard_greens', method: 'DS', frost: ['hardy', 'neg/salad-mix-and-microgreens'],
      inRow: [[6, 12, 'ts']], rowSp: [[18, 24, 'ts'], [18, 24, 'jv/greens/mustard']], seedsFt: [[16, 16, 'jds'], [15, 15, 'jv/greens/mustard']], days: [[30, 50, 'unsaid', 'ts'], [40, 50, 'unsaid', 'rock']],
      aside: [['dtm', 21, 21, 'tmu', 'Cut small for a salad mix']], crop: ['lb', [100, 100, '100ft', 'ts'], [100, 100, '100ft', 'jds']] },
    { id: 'rhubarb', name: 'Rhubarb', family: 'Polygonaceae', photo: 'rhubarb', method: 'TP', material: 'plant', perennial: true, frost: ['hardy', 'neg/rhubarb'],
      inRow: [[24, 36, 'neg/rhubarb'], [36, 48, 'ts']], rowSp: [[48, 72, 'neg/rhubarb'], [36, 48, 'ts']], weeks: [[6, 7, 'neg/rhubarb']], firstYear: [2, 'neg/rhubarb'],
      aside: [['dtm', 365, 365, 'ts', 'A year, for a crop that is picked in spring whatever day it was planted']], crop: ['lb', [150, 150, '100ft', 'ts'], [12000 * 3 * 6 / 43560, 12000 * 3 * 6 / 43560, 'plant', 'neg/rhubarb']], note: 'Planted as crowns, not picked in its first year. The New England guide’s yield is 6 tons an acre at 3 by 6 feet.' },
    { id: 'tatsoi', name: 'Tatsoi', family: 'Brassica', photo: 'tatsoi', method: 'DS', frost: ['hardy', 'on/spec_veg/brassicas/taht'],
      inRow: [[5, 7, 'sare/tatsoi'], [8, 8, 'on/spec_veg/brassicas/taht']], rowSp: [[12, 18, 'jv/greens/asian-greens'], [18, 24, 'on/spec_veg/brassicas/taht']], seedsFt: [[15, 15, 'jv/greens/asian-greens']],
      days: [[45, 45, 'bed', 'jvp/greens/asian-greens/tatsoi-organic-asian-green-seed-2897'], [25, 45, 'unsaid', 'on/spec_veg/brassicas/taht']], crop: ['lb', [0.2, 0.2, 'ft', 'sare/tatsoi']], note: 'For a full-sized plant, counted from when the seedlings are up. Cut small it takes 25 days. Northeast SARE raises it in trays of 128 for 4 to 5 weeks.' },
    { id: 'endive', name: 'Endive', family: 'Aster', photo: 'endive', method: 'TP', frost: ['hardy', 'jv/chicory/chicory-endive-escarole'],
      inRow: [[12, 18, 'neg/lettuce-endive-and-escarole'], [10, 16, 'ts'], [10, 12, 'um/growing-lettuce-endive-and-radicchio'], [8, 10, 'jv/chicory/chicory-endive-escarole']], rowSp: [[12, 24, 'neg/lettuce-endive-and-escarole'], [16, 18, 'ts'], [18, 30, 'um/growing-lettuce-endive-and-radicchio'], [12, 18, 'jv/chicory/chicory-endive-escarole']], gh: [[3, 4, 'neg/lettuce-endive-and-escarole'], [4, 4, 'um/growing-lettuce-endive-and-radicchio'], [3, 4, 'jv/chicory/chicory-endive-escarole']],
      days: [[65, 65, 'unsaid', 'ts'], [65, 85, 'unsaid', 'rock'], [52, 52, 'bed', 'jvp/chicory/endive/curlesi-endive-seed-3448']], crop: ['head', [80, 80, '100ft', 'jds'], [80, 80, '100ft', 'ts']] },
    { id: 'escarole', name: 'Escarole', family: 'Aster', photo: 'escarole', method: 'TP', frost: ['hardy', 'jv/chicory/chicory-endive-escarole'],
      inRow: [[12, 18, 'neg/lettuce-endive-and-escarole'], [9, 9, 'sare/escarole'], [8, 10, 'jv/chicory/chicory-endive-escarole']], rowSp: [[12, 24, 'neg/lettuce-endive-and-escarole'], [12, 18, 'jv/chicory/chicory-endive-escarole']], gh: [[3, 4, 'neg/lettuce-endive-and-escarole'], [4, 4, 'sare/escarole'], [3, 4, 'jv/chicory/chicory-endive-escarole']], tray: [[[72, 98, 128], 'sare/escarole']],
      days: [[45, 50, 'unsaid', 'rock'], [45, 45, 'bed', 'jvp/chicory/escarole/eros-organic-escarole-seed-2811G']], unit: 'head' },
    { id: 'artichokes', name: 'Artichokes', family: 'Aster', photo: 'artichokes', method: 'TP',
      inRow: [[24, 24, 'neg/globe-artichoke'], [36, 36, 'ts']], rowSp: [[72, 72, 'neg/globe-artichoke'], [60, 72, 'ts']], gh: [[8, 12, 'neg/globe-artichoke'], [8, 12, 'jtp'], [6, 8, 'ts']], tray: [[[50], 'neg/globe-artichoke']],
      days: [[85, 100, 'bed', 'jtp']], aside: [['dtm', 365, 365, 'ts', 'The second year of a stand kept over winter'], ['yield', 35, 35, 'ts', '35 or more heads from 100 feet of row, about a tenth of what the New England guide gives']], crop: ['each', [10, 20, 'plant', 'neg/globe-artichoke']] },
    { id: 'chicory', name: 'Chicory', family: 'Aster', photo: 'chicory', method: 'DS', frost: ['hardy', 'jv/chicory/chicory-endive-escarole'],
      inRow: [[8, 8, 'jv/chicory/chicory-endive-escarole'], [10, 16, 'ts']], rowSp: [[12, 18, 'jv/chicory/chicory-endive-escarole'], [16, 18, 'ts']], seedsFt: [[6, 6, 'jv/chicory/chicory-endive-escarole']], days: [[65, 65, 'unsaid', 'ts']], crop: ['head', [80, 80, '100ft', 'ts']] },
    { id: 'mache', name: 'Mâche', family: 'Caprifoliaceae', photo: 'mache', method: 'DS',
      inRow: [[3, 3, 'jv/greens/mache']], rowSp: [[4, 18, 'jv/greens/mache']], seedsFt: [[36, 36, 'jv/greens/mache']], days: [[50, 50, 'unsaid', 'ts']], aside: [['inRow', 10, 16, 'ts', 'One spacing for eight small greens, lettuce among them, and not this crop’s own'], ['rowSp', 16, 18, 'ts', 'One spacing for eight small greens, lettuce among them, and not this crop’s own']], crop: ['lb', [40, 40, '100ft', 'ts']] },
    { id: 'cress', name: 'Cress', family: 'Brassica', photo: 'cress', method: 'DS',
      inRow: [[4, 6, 'jv/greens/cress']], rowSp: [[16, 18, 'ts']], seedsFt: [[15, 15, 'jv/greens/cress']], aside: [['dtm', 15, 60, 'ts', 'Too wide to say anything: it is for cress of every kind, the low end cut small'], ['inRow', 10, 16, 'ts', 'One spacing for eight small greens, lettuce among them, and not this crop’s own']], crop: ['lb', [35, 35, '100ft', 'ts']], note: 'Upland cress, grown to full size.' },
    { id: 'sorrel', name: 'Sorrel', family: 'Polygonaceae', photo: 'sorrel', method: 'DS', perennial: true, frost: ['hardy', 'um/growing-sorrel'],
      inRow: [[12, 12, 'um/growing-sorrel'], [8, 8, 'jv/greens/sorrel']], rowSp: [[12, 18, 'jv/greens/sorrel'], [16, 18, 'ts']], days: [[60, 60, 'unsaid', 'ts']], aside: [['inRow', 10, 16, 'ts', 'One spacing for eight small greens, lettuce among them, and not this crop’s own']], crop: ['lb', [40, 40, '100ft', 'ts']] },
    { id: 'dandelion_greens', name: 'Dandelion greens', family: 'Aster', photo: 'dandelion_greens', method: 'DS', frost: ['hardy', 'jh/dandelion/dandelion'],
      inRow: [[4, 6, 'jh/dandelion/dandelion'], [5, 5, 'sare/dandelion-greens']], rowSp: [[12, 18, 'jh/dandelion/dandelion']], seedsFt: [[12, 20, 'sare/dandelion-greens'], [12, 12, 'jh/dandelion/dandelion']], days: [[95, 95, 'sown', 'jhp/herbs-for-salad-mix/dandelion-herb-seed-951']], unit: 'bunch' },
    { id: 'purslane', name: 'Purslane', family: 'Portulacaceae', photo: 'purslane', method: 'DS', frost: ['tender', 'jv/greens/purslane'],
      inRow: [[4, 6, 'jv/greens/purslane']], rowSp: [[16, 18, 'ts']], days: [[50, 50, 'unsaid', 'ts']], aside: [['inRow', 10, 16, 'ts', 'One spacing for eight small greens, lettuce among them, and not this crop’s own']], crop: ['lb', [40, 40, '100ft', 'ts']] },
    { id: 'amaranth_greens', name: 'Amaranth greens', family: 'Amaranth', photo: 'amaranth_greens', method: 'DS', frost: ['tender', 'fedco'],
      inRow: [[6, 6, 'jv/greens/vegetable-amaranth']], rowSp: [[18, 18, 'jv/greens/vegetable-amaranth']], seedsFt: [[12, 15, 'jv/greens/vegetable-amaranth']], days: [[56, 56, 'bed', 'tmu']], aside: [['dtm', 80, 100, 'rock', 'More than three weeks after the first cutting other growers give']], weeks: [[3, 4, 'tmu']], unit: 'bunch' },
    { id: 'radicchio', name: 'Radicchio', family: 'Aster', photo: 'radicchio', method: 'TP', frost: ['hardy', 'um/growing-lettuce-endive-and-radicchio'], inRow: [[10, 12, 'um/growing-lettuce-endive-and-radicchio'], [8, 8, 'jv/chicory/radicchio']], rowSp: [[18, 30, 'um/growing-lettuce-endive-and-radicchio'], [18, 18, 'jv/chicory/radicchio']], gh: [[4, 4, 'um/growing-lettuce-endive-and-radicchio'], [3, 4, 'jv/chicory/radicchio']], days: [[60, 70, 'unsaid', 'um/growing-lettuce-endive-and-radicchio'], [65, 65, 'bed', 'jvp/chicory/radicchio/leonardo-f1-radicchio-seed-2555']], unit: 'head', note: 'The 65 days are for Leonardo. Johnny’s counts radicchio from transplanting.' },
    { id: 'mizuna', name: 'Mizuna', family: 'Brassica', photo: 'mizuna', method: 'DS', frost: ['hardy', 'neg/salad-mix-and-microgreens'], rowSp: [[12, 18, 'jv/greens/asian-greens']], seedsFt: [[15, 15, 'jv/greens/asian-greens']], days: [[40, 40, 'bed', 'jvp/greens/asian-greens/mizuna-organic-asian-green-seed-2883']], unit: 'lb', note: 'For a full-sized plant, counted from when the seedlings are up. Cut small it takes 18 days. No source was found for how far apart full-sized plants stand.' },
    { id: 'claytonia', name: 'Claytonia', family: 'Montiaceae', photo: 'claytonia', method: 'DS', frost: ['hardy', 'jv/greens/claytonia'], inRow: [[4, 6, 'jv/greens/claytonia']], rowSp: [[4, 6, 'jv/greens/claytonia']], unit: 'lb', note: 'Grown for its rosettes. Sown thick and cut young for a salad mix, the rows stand 2 inches or more apart.' },
    { id: 'cardoon', name: 'Cardoon', family: 'Aster', photo: 'cardoon', method: 'TP', frost: ['tender', 'jv/cardoon/cardoon'], inRow: [[24, 36, 'jv/cardoon/cardoon']], rowSp: [[36, 72, 'jv/cardoon/cardoon']], gh: [[6, 8, 'wih/cardoon-cynara-cardunculus'], [6, 8, 'jv/cardoon/cardoon']], tray: [[[50], 'jv/cardoon/cardoon']], days: [[100, 110, 'bed', 'wih/cardoon-cynara-cardunculus']], unit: 'each', note: 'The stalks are tied up and covered to blanch them for the last 3 or 4 weeks (Johnny’s).' },    // ── roots and bulbs ──
    { id: 'shallot', name: 'Shallots', family: 'Allium', photo: 'v_cuisse_de_poulet_shallot', method: 'TP',
      inRow: [[3, 4, 'neg/onion-scallion-and-shallot'], [2, 3, 'ts']], rowSp: [[9, 18, 'neg/onion-scallion-and-shallot'], [12, 24, 'ts']], gh: [[10, 12, 'neg/onion-scallion-and-shallot']],
      days: [[120, 120, 'unsaid', 'ts'], [110, 110, 'sown', 'jvp/shallots/innovator-f1-shallot-seed-4674']], sown: [12.5, 'jvp/shallots/innovator-f1-shallot-seed-4674'], aside: [['dtm', 90, 150, 'rock', 'Grown from sets, not from seed']], crop: ['lb', [25, 50, '100ft', 'ts']] },
    { id: 'sweet_potatoes', name: 'Sweet potatoes', family: 'Convolvulaceae', photo: 'sweet_potatoes', method: 'TP', material: 'plant', frost: ['tender', 'neg/sweet-potato'],
      inRow: [[8, 12, 'neg/sweet-potato'], [12, 12, 'sare/sweet-potatoes'], [12, 18, 'ny']], rowSp: [[32, 42, 'neg/sweet-potato'], [30, 36, 'sare/sweet-potatoes'], [36, 36, 'ny']],
      days: [[90, 150, 'bed', 'neg/sweet-potato'], [90, 150, 'bed', 'rock']], crop: ['lb', [1.2, 1.2, 'ft', 'sare/sweet-potatoes'], [15, 20, '10ft', 'ny']], note: 'Planted as slips (rooted cuttings).' },
    { id: 'turnip_storage', name: 'Turnips', family: 'Brassica', photo: '', method: 'DS', frost: ['hardy', 'um/growing-turnips-and-rutabagas'],
      inRow: [[2, 3, 'neg/rutabaga-and-turnip'], [3, 8, 'ts'], [3, 3, 'ny'], [3, 6, 'um/growing-turnips-and-rutabagas']], rowSp: [[14, 18, 'neg/rutabaga-and-turnip'], [12, 16, 'ts'], [18, 18, 'ny'], [18, 30, 'um/growing-turnips-and-rutabagas']], seedsFt: [[12, 35, 'sare/turnips'], [6, 12, 'um/growing-turnips-and-rutabagas']],
      days: [[45, 70, 'bed', 'neg/rutabaga-and-turnip'], [42, 42, 'bed', 'tmu'], [45, 65, 'unsaid', 'ts'], [40, 60, 'unsaid', 'rock']], weeks: [[2, 2, 'tmu']], crop: ['lb', [50, 50, '100ft', 'jds'], [40, 40, '100ft', 'ts'], [15, 20, '10ft', 'ny']], note: 'The storage kind. The New England guide gives 35 to 50 days for a small salad turnip.' },
    { id: 'parsnips', name: 'Parsnips', family: 'Umbel', photo: 'parsnips', method: 'DS', frost: ['hardy', 'neg/carrot-and-parsnip'],
      inRow: [[12 / 10, 12 / 8, 'neg/carrot-and-parsnip'], [3, 4, 'ts'], [4, 4, 'ny'], [2, 4, 'um/growing-carrots-and-parsnips']], rowSp: [[12, 18, 'ts'], [18, 18, 'ny']], seedsFt: [[15, 25, 'sare/parsnips'], [20, 20, 'jds']],
      days: [[110, 130, 'bed', 'neg/carrot-and-parsnip'], [110, 120, 'unsaid', 'ts'], [90, 120, 'unsaid', 'rock']], crop: ['lb', [0.83, 0.83, 'ft', 'sare/parsnips'], [75, 75, '100ft', 'jds'], [75, 75, '100ft', 'ts'], [10, 15, '10ft', 'ny']], note: 'It can stay in the ground over winter and be dug in spring (New England guide).' },
    { id: 'daikon', name: 'Daikon', family: 'Brassica', photo: 'daikon', method: 'DS', frost: ['hardy', 'on/spec_veg/root_tuber_veg/orad'],
      inRow: [[4, 6, 'um/growing-radishes'], [2, 8, 'on/spec_veg/root_tuber_veg/orad']], rowSp: [[8, 15, 'neg/radish'], [12, 16, 'on/spec_veg/root_tuber_veg/orad']], seedsFt: [[3, 3, 'sare/daikon']],
      days: [[60, 60, 'bed', 'neg/radish'], [49, 49, 'bed', 'tmu'], [30, 60, 'unsaid', 'rock'], [50, 80, 'unsaid', 'on/spec_veg/root_tuber_veg/orad']], weeks: [[2, 2, 'tmu']], crop: ['lb', [200, 200, '100ft', 'jds']], note: 'Rows are the New England guide’s for radishes of every kind.' },
    { id: 'rutabagas', name: 'Rutabagas', family: 'Brassica', photo: 'rutabagas', method: 'DS', frost: ['hardy', 'um/growing-turnips-and-rutabagas'],
      inRow: [[4, 8, 'neg/rutabaga-and-turnip'], [3, 8, 'ts'], [9, 9, 'sare/rutabagas'], [4, 4, 'ny'], [8, 8, 'um/growing-turnips-and-rutabagas']], rowSp: [[30, 30, 'neg/rutabaga-and-turnip'], [12, 16, 'ts'], [18, 18, 'ny'], [18, 30, 'um/growing-turnips-and-rutabagas']], seedsFt: [[3, 6, 'sare/rutabagas'], [6, 6, 'jds'], [6, 12, 'um/growing-turnips-and-rutabagas']],
      days: [[90, 100, 'bed', 'neg/rutabaga-and-turnip'], [85, 95, 'unsaid', 'ts']], aside: [['dtm', 28, 100, 'rock', 'Too wide to say anything: the low end is for the leaves']], crop: ['lb', [2.55, 2.55, 'ft', 'sare/rutabagas'], [150, 150, '100ft', 'jds'], [150, 150, '100ft', 'ts'], [20, 20, '10ft', 'ny']] },
    { id: 'celery_root', name: 'Celery root', family: 'Umbel', photo: 'celeriac', method: 'TP',
      inRow: [[12, 12, 'sare/celeriac'], [6, 12, 'neg/celery-and-celeriac']], rowSp: [[18, 36, 'neg/celery-and-celeriac'], [18, 18, 'ny']], gh: [[10, 12, 'sare/celeriac'], [10, 12, 'neg/celery-and-celeriac'], [10, 12, 'jtp']], tray: [[[72, 98, 128], 'sare/celeriac']],
      days: [[80, 90, 'bed', 'neg/celery-and-celeriac'], [100, 120, 'bed', 'jtp']], crop: ['lb', [0.66, 1.32, 'ft', 'sare/celeriac'], [60, 60, '100ft', 'jtp']], note: 'Set out in June, after the last frost (New England guide). Rows, and one of the two spacings, are given for celery.' },
    { id: 'ginger', name: 'Ginger', family: 'Zingiberaceae', photo: '', method: 'DS', material: 'piece', frost: ['tender', 'gin'],
      inRow: [[12, 12, 'psu'], [4, 8, 'gin']], rowSp: [[24, 30, 'psu'], [8, 8, 'gin']], days: [[116, 138, 'bed', 'gin'], [124, 169, 'bed', 'psu']], unit: 'lb',
      note: 'Grown in a high tunnel. The pieces are sprouted warm for six weeks or more before they go in, and that time is not in these days, which are counted from the planting and digging dates the two sources give.' },
    { id: 'sunchokes', name: 'Sunchokes', family: 'Aster', photo: '', method: 'DS', material: 'piece', perennial: true, frost: ['hardy', 'on/indus_misc/pharm/ja'],
      inRow: [[12, 24, 'wi'], [12, 24, 'on/indus_misc/pharm/ja']], rowSp: [[30, 36, 'wi'], [18, 47, 'on/indus_misc/pharm/ja']], days: [[125, 125, 'unsaid', 'on/indus_misc/pharm/ja']], crop: ['lb', [3, 6, 'plant', 'wi']], note: 'Dug after the tops are killed by frost. Tubers left behind grow again.' },
    { id: 'horseradish', name: 'Horseradish', family: 'Brassica', photo: 'horseradish', method: 'DS', material: 'piece', perennial: true, frost: ['hardy', 'uahorse'], inRow: [[12, 12, 'usyard/horseradish-in-the-garden'], [18, 24, 'uahorse']], days: [[180, 180, 'unsaid', 'uahorse']], unit: 'lb', note: 'Planted as pieces of root in early spring and dug once the tops are frozen back. Utah State gives 3 to 7 pounds from a square yard, and not how far apart the rows are.' },
    { id: 'salsify', name: 'Salsify', family: 'Aster', photo: 'salsify', method: 'DS', frost: ['hardy', 'uasals'], inRow: [[2, 3, 'jv/salsify/scorzonera-salsify'], [2, 4, 'uasals']], rowSp: [[18, 24, 'jv/salsify/scorzonera-salsify'], [18, 24, 'uasals']], seedsFt: [[20, 20, 'jv/salsify/scorzonera-salsify'], [10, 12, 'uasals']], days: [[90, 120, 'unsaid', 'uasals']], crop: ['lb', [60, 60, '100ft', 'jds']], note: 'Dug in late fall (Johnny’s).' },
    { id: 'burdock', name: 'Burdock', family: 'Aster', photo: 'burdock', method: 'DS', frost: ['hardy', 'on/spec_veg/root_tuber_veg/gobo'], inRow: [[2, 3, 'jv/burdock/burdock'], [6, 12, 'on/spec_veg/root_tuber_veg/gobo']], rowSp: [[24, 24, 'jv/burdock/burdock'], [24, 35, 'on/spec_veg/root_tuber_veg/gobo']], seedsFt: [[7, 7, 'jv/burdock/burdock']], days: [[90, 120, 'unsaid', 'on/spec_veg/root_tuber_veg/gobo']], crop: ['lb', [60, 60, '100ft', 'jds']], note: 'Left in the ground past 120 days the roots turn woody (Ontario).' },    // ── beans, corn and the cabbage family ──
    { id: 'napa_cabbage', name: 'Napa cabbage', family: 'Brassica', photo: 'mini_napa', method: 'TP', frost: ['hardy', 'um/growing-chinese-cabbage-and-bok-choy'],
      inRow: [[12, 15, 'sare/bok-choy-and-chinese-cabbage'], [12, 18, 'jv/chinese-cabbage/chinese-cabbage'], [12, 24, 'ts'], [12, 18, 'um/growing-chinese-cabbage-and-bok-choy']], rowSp: [[18, 30, 'jv/chinese-cabbage/chinese-cabbage'], [36, 36, 'ts']], gh: [[3, 5, 'jv/chinese-cabbage/chinese-cabbage']], tray: [[[72, 98, 128], 'sare/bok-choy-and-chinese-cabbage'], [[72], 'jv/chinese-cabbage/chinese-cabbage']],
      days: [[75, 80, 'unsaid', 'ts'], [40, 50, 'unsaid', 'rock'], [57, 57, 'bed', 'jvp/chinese-cabbage/bilko-organic-f1-chinese-cabbage-seed-2814G']], sown: null, crop: ['head', [60, 60, '100ft', 'jds'], [60, 60, '100ft', 'ts']], note: 'Johnny’s counts from transplanting, and adds 14 to 21 days for a crop sown in its bed.' },
    { id: 'snow_peas', name: 'Snow peas', family: 'Legume', photo: 'snow_peas', method: 'DS', frost: ['hardy', 'um/growing-peas'],
      inRow: [[1.5, 2, 'neg/pea'], [2, 2, 'ny']], rowSp: [[18, 36, 'neg/pea'], [18, 24, 'ts'], [18, 36, 'sare/peas'], [12, 12, 'ny']], seedsFt: [[6, 25, 'sare/peas'], [6, 8, 'neg/pea']],
      days: [[60, 61, 'bed', 'neg/pea'], [58, 72, 'unsaid', 'rock']], weeks: [[3, 4, 'tmu']], crop: ['lb', [25, 25, '100ft', 'jds'], [20, 20, '100ft', 'ts'], [10, 10, '10ft', 'ny']], note: 'Yields and weeks of picking are given for peas of every kind. Northeast SARE says snow peas give about 30% less than snap peas.' },
    { id: 'shelling_peas', name: 'Shelling peas', family: 'Legume', photo: 'shelling_peas', method: 'DS', frost: ['hardy', 'um/growing-peas'],
      inRow: [[1.5, 2, 'neg/pea'], [2, 2, 'ny']], rowSp: [[18, 36, 'neg/pea'], [18, 24, 'ts'], [18, 36, 'sare/peas'], [12, 12, 'ny']], seedsFt: [[6, 25, 'sare/peas'], [6, 8, 'neg/pea']],
      days: [[49, 65, 'bed', 'neg/pea'], [55, 75, 'unsaid', 'ts'], [60, 80, 'unsaid', 'rock'], [63, 63, 'bed', 'tmu'], [60, 60, 'unsaid', 'um/growing-peas']], weeks: [[3, 4, 'tmu']], crop: ['lb', [25, 25, '100ft', 'jds'], [20, 20, '100ft', 'ts'], [10, 10, '10ft', 'ny']], note: 'Yields and weeks of picking are given for peas of every kind.' },
    { id: 'mini_broccoli', name: 'Mini broccoli', family: 'Brassica', photo: 'mini_broccoli', method: 'TP', frost: ['hardy', 'um/growing-broccoli'],
      inRow: [[6, 12, 'jv/broccoli/mini-broccoli']], rowSp: [[18, 36, 'jv/broccoli/mini-broccoli']], gh: [[3, 4, 'jv/broccoli/mini-broccoli']], tray: [[[72], 'jv/broccoli/mini-broccoli']], days: [[28, 28, 'bed', 'tmu']], weeks: [[4, 4, 'tmu']], unit: 'bunch' },
    { id: 'romanesco', name: 'Romanesco', family: 'Brassica', photo: 'romanesco', method: 'TP',
      inRow: [[15, 18, 'neg/cabbage-broccoli-cauliflower-and-other-brassica-crops'], [18, 18, 'jv/cauliflower/cauliflower'], [18, 18, 'ny']], rowSp: [[30, 36, 'neg/cabbage-broccoli-cauliflower-and-other-brassica-crops'], [24, 36, 'jv/cauliflower/cauliflower'], [24, 24, 'ny']], gh: [[4, 6, 'jv/cauliflower/cauliflower']], tray: [[[72], 'jv/cauliflower/cauliflower']],
      days: [[55, 95, 'bed', 'neg/cabbage-broccoli-cauliflower-and-other-brassica-crops'], [45, 80, 'bed', 'jtp']], crop: ['head', [60, 60, '100ft', 'jtp']], note: 'Given for cauliflower of every kind, romanesco among them.' },
    { id: 'edamame', name: 'Edamame', family: 'Legume', photo: 'edamame', method: 'DS', frost: ['tender', 'neg/bean-snap-lima-and-dry'],
      inRow: [[2, 2, 'neg/bean-snap-lima-and-dry'], [2, 2, 'jv/beans/soybean'], [4, 4, 'ts']], rowSp: [[15, 30, 'neg/bean-snap-lima-and-dry'], [15, 30, 'jv/beans/soybean'], [18, 36, 'ts']], seedsFt: [[8, 8, 'jv/beans/soybean']],
      days: [[78, 85, 'bed', 'neg/bean-snap-lima-and-dry'], [65, 85, 'unsaid', 'rock']], aside: [['dtm', 180, 180, 'ts', 'Three months longer than the other sources']], crop: ['lb', [20, 20, '100ft', 'jds'], [20, 20, '100ft', 'ts']] },
    { id: 'dry_beans', name: 'Dry beans', family: 'Legume', photo: 'dry_beans', method: 'DS', frost: ['tender', 'neg/bean-snap-lima-and-dry'],
      inRow: [[2, 3, 'neg/bean-snap-lima-and-dry'], [2, 4, 'ts'], [2, 2, 'jv/beans/fresh-shell-bean']], rowSp: [[28, 36, 'neg/bean-snap-lima-and-dry'], [18, 36, 'ts'], [20, 36, 'jv/beans/fresh-shell-bean']], seedsFt: [[6, 6, 'jv/beans/fresh-shell-bean']],
      days: [[90, 100, 'bed', 'neg/bean-snap-lima-and-dry'], [80, 100, 'unsaid', 'ts']], crop: ['lb', [8, 8, '100ft', 'ts'], [8, 8, '100ft', 'jds']] },
    { id: 'broccoli_raab', name: 'Broccoli raab', family: 'Brassica', photo: 'broccoli_raab', method: 'DS', frost: ['hardy', 'jv/broccoli/broccoli-raab'],
      inRow: [[4, 4, 'sare/broccoli-rabe'], [4, 6, 'jv/broccoli/broccoli-raab']], rowSp: [[18, 24, 'jv/broccoli/broccoli-raab']], seedsFt: [[6, 30, 'sare/broccoli-rabe'], [6, 6, 'jv/broccoli/broccoli-raab']],
      days: [[42, 42, 'bed', 'tmu']], weeks: [[2, 4, 'jv/broccoli/broccoli-raab'], [1, 1, 'tmu']], crop: ['bunch', [0.5, 0.5, 'ft', 'sare/broccoli-rabe']] },
    { id: 'fava_beans', name: 'Fava beans', family: 'Legume', photo: 'fava_beans', method: 'DS', frost: ['hardy', 'jv/beans/fava-bean'],
      inRow: [[4, 6, 'neg/bean-snap-lima-and-dry'], [4, 6, 'jv/beans/fava-bean'], [3, 6, 'ts']], rowSp: [[18, 36, 'neg/bean-snap-lima-and-dry'], [18, 36, 'jv/beans/fava-bean'], [12, 30, 'ts']], seedsFt: [[2, 3, 'jv/beans/fava-bean']],
      days: [[75, 85, 'bed', 'neg/bean-snap-lima-and-dry'], [70, 180, 'unsaid', 'ts']], crop: ['lb', [20, 20, '100ft', 'ts']] },
    { id: 'lima_beans', name: 'Lima beans', family: 'Legume', photo: 'lima_beans', method: 'DS', frost: ['tender', 'neg/bean-snap-lima-and-dry'],
      inRow: [[4, 6, 'neg/bean-snap-lima-and-dry'], [3, 3, 'jv/beans/lima-bean'], [2, 3, 'ts']], rowSp: [[18, 36, 'neg/bean-snap-lima-and-dry'], [18, 36, 'jv/beans/lima-bean'], [18, 36, 'ts']], seedsFt: [[4, 4, 'jv/beans/lima-bean']],
      days: [[70, 85, 'bed', 'neg/bean-snap-lima-and-dry'], [75, 75, 'unsaid', 'ts']], crop: ['lb', [17, 17, '100ft', 'jds'], [12, 12, '100ft', 'ts']] },
    { id: 'popcorn', name: 'Popcorn', family: 'Grass', photo: 'popcorn', method: 'DS',
      inRow: [[8, 12, 'ts'], [9, 10, 'neg/corn-ornamental-and-popcorn'], [6, 9, 'jv/corn/corn-ornamental-dry-field'], [8, 8, 'um/growing-popcorn']], rowSp: [[24, 30, 'ts'], [30, 36, 'neg/corn-ornamental-and-popcorn'], [30, 36, 'jv/corn/corn-ornamental-dry-field'], [18, 24, 'um/growing-popcorn']], seedsFt: [[2, 2, 'jv/corn/corn-ornamental-dry-field']],
      days: [[85, 105, 'unsaid', 'ts'], [90, 120, 'unsaid', 'um/growing-popcorn']], crop: ['lb', [10, 15, '100ft', 'ts'], [12, 12, '100ft', 'jds']], note: 'The New England guide’s and Johnny’s figures are for ornamental corn, which is also dried on the stalk.' },
    // ── tomatoes, peppers and the squash family ──
    { id: 'hot_peppers', name: 'Hot peppers', family: 'Solanaceae', photo: 'hot_peppers', method: 'TP', frost: ['tender', 'neg/pepper'],
      inRow: [[12, 18, 'neg/pepper'], [12, 12, 'sare/peppers'], [12, 18, 'ts'], [18, 18, 'ny'], [18, 18, 'um/growing-peppers']], rowSp: [[36, 36, 'neg/pepper'], [24, 30, 'ts'], [36, 36, 'ny'], [30, 36, 'um/growing-peppers']], gh: [[8, 8, 'neg/pepper'], [6, 8, 'jtp'], [6, 8, 'ts'], [8, 8, 'um/growing-peppers']], tray: [[[72], 'neg/pepper']],
      days: [[70, 70, 'bed', 'tmu'], [50, 70, 'bed', 'jtp'], [55, 100, 'unsaid', 'ts'], [65, 80, 'unsaid', 'rock']], weeks: [[10, 10, 'tmu']], unit: 'lb', note: 'Spacing is given for peppers of every kind. Yields found were too, by weight, which says little of a small hot pepper, so there is none here.' },
    { id: 'seasoning_pepper', name: 'Seasoning peppers', family: 'Solanaceae', photo: 'v_aji_dulce', method: 'TP', frost: ['tender', 'neg/pepper'],
      inRow: [[12, 18, 'neg/pepper'], [12, 12, 'sare/peppers'], [12, 18, 'ts'], [18, 18, 'ny'], [18, 18, 'um/growing-peppers']], rowSp: [[36, 36, 'neg/pepper'], [24, 30, 'ts'], [36, 36, 'ny'], [30, 36, 'um/growing-peppers']], gh: [[8, 8, 'neg/pepper'], [6, 8, 'jtp'], [6, 8, 'ts'], [8, 8, 'um/growing-peppers']], tray: [[[72], 'neg/pepper']], unit: 'lb', note: 'Spacing is given for peppers of every kind. No source was found for the days a seasoning pepper takes.' },
    { id: 'melons', name: 'Melons', family: 'Cucurbit', photo: 'melons', method: 'TP', frost: ['tender', 'neg/cucumber-muskmelon-and-watermelon'],
      inRow: [[24, 24, 'neg/cucumber-muskmelon-and-watermelon'], [24, 36, 'jv/melons/melons'], [12, 12, 'sare/melons'], [36, 48, 'ts'], [36, 36, 'ny'], [24, 24, 'um/growing-melons-in-the-home-garden']], rowSp: [[72, 72, 'neg/cucumber-muskmelon-and-watermelon'], [72, 72, 'jv/melons/melons'], [60, 72, 'ts'], [60, 60, 'ny'], [60, 60, 'um/growing-melons-in-the-home-garden']], gh: [[3, 3, 'neg/cucumber-muskmelon-and-watermelon'], [2, 3, 'jtp'], [4, 4, 'jv/melons/melons'], [4, 4, 'sare/melons']], tray: [[[24, 38], 'sare/melons'], [[50], 'jv/melons/melons']],
      days: [[70, 85, 'bed', 'jtp'], [68, 80, 'sown', 'neg/cucumber-muskmelon-and-watermelon'], [65, 90, 'unsaid', 'ts'], [70, 80, 'unsaid', 'rock']], sown: [10, 'jv/melons/melons'], weeks: [[2, 2, 'sare/melons']], crop: ['each', [1, 1, 'ft', 'sare/melons'], [100, 100, '100ft', 'jtp'], [10, 10, '10ft', 'ny']] },
    { id: 'pumpkins', name: 'Pumpkins', family: 'Cucurbit', photo: 'pumpkins', method: 'DS', frost: ['tender', 'neg/pumpkin-squash-and-gourds'],
      inRow: [[36, 60, 'ts'], [48, 48, 'ny'], [12, 12, 'sare/pumpkins']], rowSp: [[72, 120, 'ts'], [60, 60, 'ny'], [120, 144, 'sare/pumpkins']], seedsFt: [[1, 1, 'sare/pumpkins'], [2, 2, 'jds']],
      days: [[95, 115, 'unsaid', 'ts'], [100, 120, 'unsaid', 'rock']], crop: ['lb', [300, 300, '100ft', 'ts'], [300, 300, '100ft', 'jds']] },
    { id: 'paste_tomatoes', name: 'Paste tomatoes', family: 'Solanaceae', photo: 'paste_tomatoes', method: 'TP', frost: ['tender', 'neg/tomato-outdoor'],
      inRow: [[12, 24, 'neg/tomato-outdoor'], [24, 24, 'sare/tomatoes'], [18, 24, 'ts'], [18, 18, 'ny']], rowSp: [[60, 72, 'neg/tomato-outdoor'], [36, 48, 'ts'], [48, 48, 'ny']], gh: [[5, 8, 'neg/tomato-outdoor'], [5, 8, 'jtp'], [6, 8, 'ts']],
      days: [[50, 85, 'bed', 'jtp'], [55, 100, 'unsaid', 'ts'], [70, 90, 'unsaid', 'rock']], crop: ['lb', [5, 5, 'ft', 'sare/tomatoes'], [150, 150, '100ft', 'jtp'], [150, 150, '100ft', 'ts'], [70, 140, '10ft', 'ny']], note: 'Only Northeast SARE’s yield, in a high tunnel, is for a paste tomato. The rest is given for field tomatoes of every kind.' },
    { id: 'grape_tomato', name: 'Grape tomatoes', family: 'Solanaceae', photo: 'v_amai', method: 'TP', frost: ['tender', 'neg/tomato-outdoor'],
      inRow: [[12, 24, 'neg/tomato-outdoor'], [24, 24, 'sare/tomatoes'], [18, 24, 'ts'], [18, 18, 'ny']], rowSp: [[60, 72, 'neg/tomato-outdoor'], [36, 48, 'ts'], [48, 48, 'ny']], gh: [[5, 8, 'neg/tomato-outdoor'], [5, 8, 'jtp'], [6, 8, 'ts']],
      days: [[63, 63, 'bed', 'tmu'], [50, 85, 'bed', 'jtp'], [55, 100, 'unsaid', 'ts']], weeks: [[10, 10, 'tmu']], crop: ['pint', [4, 4, 'ft', 'sare/tomatoes']], note: 'Days, weeks of picking and yield are given for cherry tomatoes, the yield in a high tunnel. Spacing is for tomatoes of every kind.' },
    { id: 'watermelons', name: 'Watermelons', family: 'Cucurbit', photo: 'watermelons', method: 'TP', frost: ['tender', 'neg/cucumber-muskmelon-and-watermelon'],
      inRow: [[24, 24, 'neg/cucumber-muskmelon-and-watermelon'], [12, 12, 'sare/watermelons'], [36, 48, 'ts'], [36, 36, 'ny']], rowSp: [[72, 72, 'neg/cucumber-muskmelon-and-watermelon'], [60, 72, 'ts'], [60, 60, 'ny']], gh: [[3, 3, 'neg/cucumber-muskmelon-and-watermelon'], [3, 4, 'jtp'], [3, 3, 'sare/watermelons']], tray: [[[24, 38], 'sare/watermelons']],
      days: [[70, 85, 'bed', 'jtp'], [80, 88, 'sown', 'neg/cucumber-muskmelon-and-watermelon'], [76, 90, 'unsaid', 'ts'], [80, 90, 'unsaid', 'rock']], crop: ['each', [0.8, 0.8, 'ft', 'sare/watermelons'], [70, 70, '100ft', 'jtp'], [6, 10, '10ft', 'ny']] },
    { id: 'okra', name: 'Okra', family: 'Mallow', photo: 'okra', method: 'TP', frost: ['tender', 'jv/okra/okra'],
      inRow: [[8, 24, 'neg/okra'], [12, 18, 'jv/okra/okra'], [12, 18, 'ts']], rowSp: [[28, 38, 'neg/okra'], [36, 36, 'jv/okra/okra'], [36, 36, 'ts']], gh: [[4, 5, 'jv/okra/okra'], [4, 6, 'ts']],
      days: [[56, 56, 'bed', 'tmu'], [50, 60, 'sown', 'neg/okra'], [70, 80, 'unsaid', 'ts'], [50, 80, 'unsaid', 'rock']], weeks: [[6, 6, 'tmu']], crop: ['each', [300, 300, '100ft', 'ts']], note: 'Territorial gives 300 pods or more from 100 feet of row, so the yield is a low one.' },
    { id: 'tomatillo', name: 'Tomatillos', family: 'Solanaceae', photo: 'tomatillo', method: 'TP', frost: ['tender', 'um/growing-tomatillos-and-ground-cherries'], inRow: [[36, 36, 'um/growing-tomatillos-and-ground-cherries'], [36, 36, 'ps/unusual-vegetables-for-the-home-garden'], [24, 36, 'jv/tomatillos/tomatillo'], [14, 24, 'on/spec_veg/fruit_veg/toma'], [24, 24, 'usyard/tomatillos-in-the-garden']], rowSp: [[36, 36, 'um/growing-tomatillos-and-ground-cherries'], [36, 36, 'ps/unusual-vegetables-for-the-home-garden'], [16, 30, 'on/spec_veg/fruit_veg/toma'], [36, 36, 'usyard/tomatillos-in-the-garden']], gh: [[4, 5, 'um/growing-tomatillos-and-ground-cherries'], [4, 5, 'ps/unusual-vegetables-for-the-home-garden'], [4, 5, 'jv/tomatillos/tomatillo'], [6, 8, 'usyard/tomatillos-in-the-garden']], tray: [[[50], 'jv/tomatillos/tomatillo']], days: [[80, 100, 'bed', 'on/spec_veg/fruit_veg/toma'], [60, 75, 'bed', 'usyard/tomatillos-in-the-garden']], crop: ['lb', [2, 3, 'plant', 'usyard/tomatillos-in-the-garden']], note: 'Picked until frost.' },
    { id: 'ground_cherries', name: 'Ground cherries', family: 'Solanaceae', photo: 'ground_cherries', method: 'TP', frost: ['tender', 'jv/husk-cherry/husk-cherry'],
      inRow: [[18, 24, 'jv/husk-cherry/husk-cherry'], [18, 24, 'um/growing-tomatillos-and-ground-cherries'], [48, 48, 'ps/growing-ground-cherries']], rowSp: [[18, 24, 'um/growing-tomatillos-and-ground-cherries'], [48, 48, 'ps/growing-ground-cherries']], gh: [[6, 7, 'jv/husk-cherry/husk-cherry'], [6, 7, 'um/growing-tomatillos-and-ground-cherries']], tray: [[[50], 'jv/husk-cherry/husk-cherry']], days: [[77, 77, 'bed', 'tmu']], weeks: [[6, 6, 'tmu']], unit: 'pint' },
    { id: 'gourds', name: 'Gourds', family: 'Cucurbit', photo: 'gourds', method: 'TP', frost: ['tender', 'jv/gourds/ornamental-gourds'],
      inRow: [[18, 48, 'jv/gourds/ornamental-gourds']], rowSp: [[72, 144, 'jv/gourds/ornamental-gourds']], gh: [[3, 3, 'jv/gourds/ornamental-gourds']], unit: 'each', note: 'Ornamental gourds: 18 to 24 inches apart for small ones, 36 to 48 for large.' },
    // ── herbs and berries ──
    { id: 'mint', name: 'Mint', family: 'Lamiaceae', photo: 'mint', method: 'TP', perennial: true, frost: ['hardy', 'jhc'], inRow: [[12, 18, 'jh/mint/mint'], [8, 10, 'tamu']], rowSp: [[18, 18, 'jh/mint/mint']], gh: [[6, 8, 'jh/mint/mint']], days: [[70, 80, 'sown', 'jhp/mint/common-mint-herb-seed-831']], unit: 'bunch' },
    { id: 'chives', name: 'Chives', family: 'Allium', photo: 'chives', method: 'TP', perennial: true, frost: ['hardy', 'jhc'], inRow: [[2, 8, 'jh/chives/chives'], [6, 12, 'um/growing-chives'], [12, 20, 'wih/chives-allium-schoenoprasum'], [5, 5, 'tamu'], [4, 12, 'on/herbs/culinary/chive']], rowSp: [[18, 18, 'jh/chives/chives'], [12, 20, 'on/herbs/culinary/chive']], gh: [[6, 8, 'jh/chives/chives']], days: [[42, 56, 'unsaid', 'on/herbs/culinary/chive']], unit: 'bunch', note: 'Cut three or four times a year (Johnny’s).' },
    { id: 'thyme', name: 'Thyme', family: 'Lamiaceae', photo: 'thyme', method: 'TP', perennial: true, frost: ['hardy', 'jh/thyme/thyme'], inRow: [[6, 8, 'jh/thyme/thyme'], [10, 12, 'tamu'], [6, 8, 'on/herbs/culinary/thym']], rowSp: [[12, 18, 'jh/thyme/thyme'], [12, 16, 'on/herbs/culinary/thym']], gh: [[8, 10, 'jh/thyme/thyme']], days: [[105, 105, 'unsaid', 'on/herbs/culinary/thym'], [90, 95, 'sown', 'jhp/thyme/summer-thyme-seed-2250']], unit: 'bunch', note: 'Only a few stems are cut the first year, so that the plants last the winter (Johnny’s).' },
    { id: 'blueberries', name: 'Blueberries', family: 'Ericaceae', photo: 'blueberries', method: 'TP', material: 'plant', perennial: true, frost: ['hardy', 'me'],
      inRow: [[60, 84, 'me'], [60, 60, 'nh'], [48, 72, 'umblue']], rowSp: [[96, 120, 'me'], [96, 120, 'nh'], [96, 144, 'umblue']], firstYear: [3, 'me'], unit: 'pint', note: 'Planted as two- or three-year-old bushes. A small crop in the third year, a full one four or five years after planting. Picked for several weeks from mid July.' },
    { id: 'oregano', name: 'Oregano', family: 'Lamiaceae', photo: 'oregano', method: 'TP', perennial: true, frost: ['hardy', 'jhc'], inRow: [[12, 12, 'jh/oregano/oregano-greek'], [8, 10, 'tamu'], [18, 18, 'on/herbs/culinary/orega']], rowSp: [[18, 18, 'jh/oregano/oregano-greek'], [24, 35, 'on/herbs/culinary/orega']], gh: [[8, 10, 'jh/oregano/oregano-greek']], days: [[45, 45, 'bed', 'on/herbs/culinary/orega']], unit: 'bunch', note: 'Cut back two to six times in a season (Johnny’s).' },
    { id: 'rosemary', name: 'Rosemary', family: 'Lamiaceae', photo: 'rosemary', method: 'TP', frost: ['tender', 'jh/rosemary/rosemary'], inRow: [[8, 10, 'jh/rosemary/rosemary'], [12, 20, 'on/herbs/culinary/rose']], rowSp: [[18, 36, 'jh/rosemary/rosemary'], [28, 39, 'on/herbs/culinary/rose']], gh: [[10, 12, 'jh/rosemary/rosemary']],
      days: [[80, 100, 'bed', 'jh/rosemary/rosemary'], [100, 100, 'bed', 'on/herbs/culinary/rose']], unit: 'bunch', note: 'As an annual, picked as stem tips. Bunches take 120 to 180 days. Where it lives through the winter it stands 24 to 36 inches apart.' },
    { id: 'sage', name: 'Sage', family: 'Lamiaceae', photo: 'sage', method: 'TP', perennial: true, frost: ['hardy', 'jhc'], inRow: [[12, 12, 'jh/sage/sage'], [18, 24, 'wih/sage-salvia-officinalis'], [30, 30, 'tamu'], [10, 16, 'on/herbs/culinary/sage']], rowSp: [[18, 18, 'jh/sage/sage'], [28, 39, 'on/herbs/culinary/sage']], gh: [[6, 8, 'jh/sage/sage'], [6, 8, 'wih/sage-salvia-officinalis']], days: [[75, 75, 'bed', 'wih/sage-salvia-officinalis'], [60, 90, 'unsaid', 'on/herbs/culinary/sage']], unit: 'bunch' },
    { id: 'tarragon', name: 'Tarragon', family: 'Aster', photo: '', method: 'TP', material: 'plant', perennial: true, frost: ['hardy', 'on/herbs/culinary/tarr'], inRow: [[24, 24, 'usyard/french-tarragon-in-the-garden'], [12, 12, 'on/herbs/culinary/tarr'], [12, 12, 'tamu']], rowSp: [[24, 35, 'on/herbs/culinary/tarr']], days: [[60, 80, 'unsaid', 'on/herbs/culinary/tarr']], unit: 'bunch', note: 'French tarragon, planted as rooted cuttings or divisions: it does not come from seed. Cut twice a year (Ontario).' },
    { id: 'lavender', name: 'Lavender', family: 'Lamiaceae', photo: 'lavender', method: 'TP', perennial: true, frost: ['hardy', 'jhc'], inRow: [[12, 18, 'jh/lavender/lavender'], [18, 18, 'tamu']], rowSp: [[24, 36, 'jh/lavender/lavender']], gh: [[8, 10, 'jh/lavender/lavender']], unit: 'bunch' },
    { id: 'chervil', name: 'Chervil', family: 'Umbel', photo: 'chervil', method: 'DS', frost: ['hardy', 'jh/chervil/chervil'], inRow: [[6, 6, 'jh/chervil/chervil'], [6, 6, 'tamu']], rowSp: [[12, 12, 'jh/chervil/chervil']], seedsFt: [[12, 24, 'jh/chervil/chervil']], days: [[60, 60, 'sown', 'jhp/herbs-for-salad-mix/vertissimo-chervil-seed-2441']], unit: 'bunch' },
    { id: 'marjoram', name: 'Marjoram', family: 'Lamiaceae', photo: 'marjoram', method: 'TP', frost: ['tender', 'jh/marjoram/marjoram'], inRow: [[6, 8, 'jh/marjoram/marjoram'], [8, 10, 'tamu'], [18, 18, 'on/herbs/culinary/orega']], rowSp: [[18, 18, 'jh/marjoram/marjoram'], [24, 35, 'on/herbs/culinary/orega']], gh: [[8, 10, 'jh/marjoram/marjoram']], days: [[45, 45, 'bed', 'on/herbs/culinary/orega']], unit: 'bunch', note: 'Ontario’s figures are given for oregano and marjoram together.' },
    { id: 'chamomile', name: 'Chamomile', family: 'Aster', photo: 'chamomile', method: 'TP', frost: ['hardy', 'jh/chamomile/chamomile'], inRow: [[8, 8, 'jh/chamomile/chamomile'], [4, 6, 'tamu']], rowSp: [[18, 18, 'jh/chamomile/chamomile']], gh: [[4, 6, 'jh/chamomile/chamomile'], [6, 8, 'wih/chamomile-matricaria-chamomilla']], days: [[60, 65, 'sown', 'jhp/chamomile/common-chamomile-herb-seed-914']], unit: 'oz', note: 'Three or four cuttings in a season (Johnny’s).' },
    { id: 'shiso', name: 'Shiso', family: 'Lamiaceae', photo: 'shiso', method: 'DS', frost: ['tender', 'jh/shiso/shiso'], inRow: [[6, 12, 'jh/shiso/shiso'], [6, 12, 'on/herbs/culinary/peril']], rowSp: [[18, 18, 'jh/shiso/shiso'], [12, 18, 'on/herbs/culinary/peril']], seedsFt: [[12, 24, 'jh/shiso/shiso']], days: [[80, 85, 'sown', 'jhp/shiso/red-shiso-herb-seed-937']], aside: [['dtm', 60, 60, 'on/herbs/culinary/peril', 'It does not say where the days start, and has the crop set out as often as sown']], unit: 'bunch' },
    { id: 'lemon_balm', name: 'Lemon balm', family: 'Lamiaceae', photo: 'lemon_balm', method: 'TP', perennial: true, frost: ['hardy', 'jhc'], inRow: [[12, 12, 'jh/lemon-balm/lemon-balm'], [16, 18, 'wih/lemon-balm-melissa-officinalis'], [12, 12, 'tamu'], [12, 24, 'on/herbs/culinary/lemba']], rowSp: [[24, 24, 'jh/lemon-balm/lemon-balm'], [20, 30, 'on/herbs/culinary/lemba']], gh: [[6, 8, 'jh/lemon-balm/lemon-balm'], [4, 6, 'wih/lemon-balm-melissa-officinalis']], days: [[70, 70, 'sown', 'jhp/lemon-balm/lemon-balm-herb-seed-766'], [60, 60, 'unsaid', 'on/herbs/culinary/lemba']], unit: 'bunch', note: 'Two cuttings in its first year (Johnny’s).' },
    { id: 'savory', name: 'Savory', family: 'Lamiaceae', photo: 'savory', method: 'DS', frost: ['tender', 'jh/savory/summer-savory'], inRow: [[8, 8, 'jh/savory/summer-savory'], [6, 9, 'tamu'], [12, 18, 'on/herbs/culinary/ssav']], rowSp: [[18, 18, 'jh/savory/summer-savory'], [24, 31, 'on/herbs/culinary/ssav']], seedsFt: [[12, 24, 'jh/savory/summer-savory']], days: [[70, 70, 'bed', 'on/herbs/culinary/ssav']], unit: 'bunch', note: 'Summer savory, an annual. Ontario calls it frost tolerant; Johnny’s does not, and the later planting is the safer one.' },
    { id: 'lemongrass', name: 'Lemongrass', family: 'Grass', photo: 'lemongrass', method: 'TP', frost: ['tender', 'jh/lemon-grass/lemon-grass'], inRow: [[8, 12, 'jh/lemon-grass/lemon-grass']], rowSp: [[18, 18, 'jh/lemon-grass/lemon-grass']], unit: 'each' },
    { id: 'garlic_chives', name: 'Garlic chives', family: 'Allium', photo: 'garlic_chives', method: 'DS', perennial: true, frost: ['hardy', 'jhc'], inRow: [[2, 8, 'jh/chives/chinese-leeks-garlic-chives'], [5, 5, 'tamu']], rowSp: [[18, 18, 'jh/chives/chinese-leeks-garlic-chives']], seedsFt: [[12, 24, 'jh/chives/chinese-leeks-garlic-chives']],
      days: [[80, 80, 'unsaid', 'rock']], unit: 'bunch', note: 'Cut three or four times a year (Johnny’s).' },
    // ── flowers
    { id: 'lisianthus', name: 'Lisianthus', family: 'Gentianaceae', photo: 'v_viviana_pink', method: 'TP', inRow: [[4, 8, 'jfc'], [6, 6, 'usu/3312'], [4, 6, 'ks']], rowSp: [[6, 8, 'ks']], gh: [[12, 13, 'jfc'], [12, 18, 'usu/3312']], tray: [[[288], 'jfc']], days: [[140, 150, 'sown', 'jf/lisianthus/solo-white-pelleted-f1-lisianthus-seed-5337P'], [56, 70, 'bed', 'usu/3312']], sown: [87.5, 'jf/lisianthus/solo-white-pelleted-f1-lisianthus-seed-5337P'], crop: ['stem', [1, 3, 'plant', 'usu/3312']], note: 'A plant that is pinched gives 4 to 5 stems (Utah State).' },
    { id: 'marigold', name: 'Marigolds', family: 'Aster', photo: 'v_coco_mix', method: 'TP', frost: ['tender', 'jfc'], inRow: [[8, 18, 'jfc'], [12, 12, 'umcut']], rowSp: [[12, 12, 'umcut']], gh: [[4, 6, 'jfc'], [8, 8, 'wih/marigolds']], tray: [[[72], 'jfc']], unit: 'stem' },
    { id: 'strawflower', name: 'Strawflowers', family: 'Aster', photo: 'v_monstrosum_tall_mix', method: 'TP', frost: ['tender', 'jfc'], inRow: [[10, 12, 'jfc'], [9, 12, 'usw']], gh: [[4, 6, 'jfc'], [4, 6, 'usw']], tray: [[[72], 'jfc']], days: [[49, 56, 'bed', 'usw']], crop: ['stem', [5, 6, 'plant', 'usw']], note: 'Cut from early July until the first frost in Utah. Utah State’s own field gave 2 to 19 stems a plant from one year to the next; 5 to 6 is from its other farms.' },
    { id: 'peonies', name: 'Peonies', family: 'Paeoniaceae', photo: '', method: 'TP', material: 'plant', perennial: true, inRow: [[36, 36, 'ks']], rowSp: [[24, 24, 'ks'], [60, 60, 'usupeony']], weeks: [[3, 3, 'usupeony']], firstYear: [4, 'usupeony'], crop: ['stem', [520 / 54, 520 / 54, 'plant', 'usupeony']], note: 'Planted as roots in fall and cut in full from the fourth year, for up to three weeks. The yield is 520 stems from 54 plants in a high tunnel (Utah State).' },
    { id: 'statice', name: 'Statice', family: 'Plumbaginaceae', photo: 'statice', method: 'TP', inRow: [[8, 12, 'jfc'], [8, 12, 'usu/3568']], gh: [[5, 6, 'jfc'], [6, 6, 'usu/3568']], tray: [[[50], 'jfc']], days: [[70, 90, 'bed', 'usu/3568']], weeks: [[10, 12, 'usu/3568']], crop: ['stem', [10, 15, 'plant', 'usu/3568']], note: 'Its weeks are worked out from the first and last cutting dates Utah State gives.' },
    { id: 'sweet_peas', name: 'Sweet peas', family: 'Legume', photo: 'sweet_peas', method: 'TP', frost: ['hardy', 'jfc'], inRow: [[4, 8, 'jfc'], [8, 12, 'usu/3079']], rowSp: [[60, 96, 'usu/3079']], gh: [[4, 5, 'jfc'], [4, 6, 'usu/3079']], days: [[63, 63, 'bed', 'usu/3079'], [75, 85, 'sown', 'jf/mars-sweet-pea-seed-3430']], weeks: [[36 / 7, 36 / 7, 'usu/3079']], crop: ['stem', [80, 80, 'ft', 'usu/3079']], note: 'Utah State grows it on a trellis between two rows 8 to 12 inches apart, with 5 to 8 feet to the next pair. Its stems are read as cut from a foot of trellis, planned here as one row; a pair has twice the plants, each giving half as many.' },
    { id: 'lily', name: 'Lilies', family: 'Liliaceae', photo: 'v_belvedere', method: 'DS', material: 'bulb', frost: ['hardy', 'ms/la-hybrid-lilies-lilium-longiflorum-x-lilium-asiatic-for-the-farmer-florist'], inRow: [[6, 7, 'ms/la-hybrid-lilies-lilium-longiflorum-x-lilium-asiatic-for-the-farmer-florist']], rowSp: [[6, 7, 'ms/la-hybrid-lilies-lilium-longiflorum-x-lilium-asiatic-for-the-farmer-florist']], aside: [['dtm', 70, 100, 'umdlily', 'Counted in a greenhouse kept at 50 to 55°F, not in open ground']], unit: 'stem', note: 'LA hybrids. Mississippi State plants 27 to 36 bulbs to the square yard, which is 6 to 7 inches each way.' },
    { id: 'ranunculus', name: 'Ranunculus', family: 'Ranunculaceae', photo: 'ranunculus', method: 'DS', material: 'bulb', frost: ['hardy', 'usu/3354'], inRow: [[6, 6, 'usu/3354']], rowSp: [[6, 6, 'usu/3354']], days: [[91, 152, 'bed', 'usu/3354']], weeks: [[6, 6, 'usu/3354']], crop: ['stem', [1, 2, 'plant', 'usu/3354']], note: 'In open ground. In a high tunnel it is cut for up to 10 weeks and gives 3 to 7 stems a plant. It lives down to 26°F.' },
    { id: 'anemone', name: 'Anemones', family: 'Ranunculaceae', photo: '', method: 'DS', material: 'bulb', frost: ['hardy', 'usu/3353'], inRow: [[6, 6, 'usu/3353']], rowSp: [[6, 6, 'usu/3353']], days: [[91, 152, 'bed', 'usu/3353']], weeks: [[10, 10, 'usu/3353']], crop: ['stem', [1, 4, 'plant', 'usu/3353']], note: 'In open ground. In a high tunnel it is cut for up to 14 weeks and gives 2 to 7 stems a plant. It lives down to 26°F.' },
    { id: 'gladiolus', name: 'Gladiolus', family: 'Iridaceae', photo: 'v_charm', method: 'DS', material: 'bulb', inRow: [[2, 3, 'mo'], [4, 6, 'ms/gladiolus-for-the-farmer-florist']], rowSp: [[20, 36, 'mo'], [12, 36, 'ms/gladiolus-for-the-farmer-florist']], days: [[70, 90, 'bed', 'mo']], unit: 'stem', note: 'Planted from a month before the last frost to early July (Missouri).' },
    { id: 'cornflower', name: 'Cornflowers', family: 'Aster', photo: 'bachelor_s_buttons', method: 'DS', inRow: [[2, 9, 'jfc'], [4, 6, 'ks']], rowSp: [[6, 8, 'ks']], days: [[65, 75, 'bed', 'jf/centaurea-bachelors-button/red-button-centaurea-seed-5582']], unit: 'stem' },
    { id: 'rudbeckia', name: 'Rudbeckia', family: 'Aster', photo: 'v_prairie_sun', method: 'TP', inRow: [[12, 18, 'jfc'], [12, 24, 'wih/prairie-sun-black-eyed-susan-rudbeckia-hirta']], gh: [[5, 7, 'jfc']], days: [[90, 100, 'sown', 'jf/rudbeckia-black-eyed-susan/rudbeckia-triloba-organic-flower-seed-1969G.11'], [100, 120, 'sown', 'jcp']], unit: 'stem' },
    { id: 'yarrow', name: 'Yarrow', family: 'Aster', photo: 'v_flowerburst_red_shades', method: 'TP', perennial: true, frost: ['hardy', 'jfc'], inRow: [[12, 24, 'jfc'], [12, 12, 'ks']], rowSp: [[12, 12, 'ks']], gh: [[8, 10, 'jfc']], days: [[120, 130, 'sown', 'jf/yarrow/flowerburst-red-shades-yarrow-seed-4327']], unit: 'stem' },
    { id: 'scabiosa', name: 'Scabiosa', family: 'Caprifoliaceae', photo: 'scabiosa', method: 'TP', inRow: [[9, 15, 'jfc'], [12, 12, 'umcut']], rowSp: [[24, 24, 'umcut']], gh: [[4, 6, 'jfc']], days: [[90, 100, 'sown', 'jf/scabiosa-pincushion-flower/salmon-rose-scabiosa-seed-3716']], unit: 'stem' },
    { id: 'ammi', name: 'Ammi', family: 'Umbel', photo: 'ammi', method: 'DS', inRow: [[3, 12, 'jfc'], [4, 6, 'ks']], rowSp: [[6, 8, 'ks']], days: [[65, 75, 'bed', 'jf/ammi-false-queen-annes-lace/white-dill-ammi-seed-1034']], unit: 'stem' },
    { id: 'daucus', name: 'Daucus', family: 'Umbel', photo: 'daucus', method: 'DS', inRow: [[3, 12, 'jfc'], [4, 6, 'ks']], rowSp: [[6, 8, 'ks']], days: [[75, 85, 'bed', 'jf/daucus-queen-annes-lace/purple-kisses-daucus-seed-4954.51']], crop: ['stem', [7, 15, 'plant', 'jf/daucus-queen-annes-lace/purple-kisses-daucus-seed-4954.51']] },
    { id: 'gomphrena', name: 'Gomphrena', family: 'Amaranth', photo: 'gomphrena', method: 'TP', frost: ['tender', 'jfc'], inRow: [[6, 12, 'jfc'], [6, 8, 'wih/globe-amaranth-gomphrena-globosa'], [6, 9, 'usu/3632'], [4, 6, 'ks']], rowSp: [[6, 8, 'ks']], gh: [[6, 8, 'jfc'], [6, 8, 'wih/globe-amaranth-gomphrena-globosa'], [6, 8, 'usu/3632'], [6, 8, 'jgom']], tray: [[[72], 'jfc']], days: [[85, 100, 'sown', 'jgom']], sown: [49, 'jgom'], crop: ['stem', [6, 19, 'plant', 'usu/3632']], note: 'Utah State’s fields gave from 6 to 19 stems a plant.' },
    { id: 'eucalyptus', name: 'Eucalyptus', family: 'Myrtaceae', photo: 'eucalyptus', method: 'TP', inRow: [[12, 24, 'jfc']], gh: [[8, 10, 'jfc']], tray: [[[128], 'jfc']], unit: 'stem' },
    { id: 'larkspur', name: 'Larkspur', family: 'Ranunculaceae', photo: 'larkspur', method: 'DS', frost: ['hardy', 'usark'], inRow: [[4, 6, 'jfc'], [5, 6, 'usark']], rowSp: [[5, 6, 'usark']], days: [[80, 90, 'bed', 'jlark']], weeks: [[4, 5, 'usark']], crop: ['stem', [1.5, 1.5, 'plant', 'usark']], note: 'In open ground. In a high tunnel Utah State cut 2.3 stems a plant.' },
    { id: 'delphinium', name: 'Delphinium', family: 'Ranunculaceae', photo: 'delphinium', method: 'TP', perennial: true, frost: ['hardy', 'jfc'], inRow: [[12, 18, 'jfc'], [12, 12, 'ks']], rowSp: [[12, 12, 'ks']], gh: [[10, 16, 'jfc']], days: [[130, 135, 'sown', 'jf/delphinium/belladonna-mix-delphinium-seed-1136']], unit: 'stem', note: 'Johnny’s 130 to 135 days are counted from sowing, 10 to 16 weeks of them in trays, so they leave anything from 18 to 65 days for the field.' },
    { id: 'foxglove', name: 'Foxglove', family: 'Plantaginaceae', photo: 'foxglove', method: 'TP', frost: ['hardy', 'jfc'], inRow: [[9, 12, 'jfc'], [18, 18, 'wih/common-foxglove-digitalis-purpurea'], [12, 12, 'ks']], rowSp: [[12, 12, 'ks']], gh: [[10, 12, 'jfc']], firstYear: [2, 'jf/digitalis-foxglove/pink-gin-digitalis-seed-3543'], crop: ['stem', [4, 7, 'plant', 'jf/digitalis-foxglove/pink-gin-digitalis-seed-3543']], note: 'Two or three shorter stems follow the tall ones counted here (Johnny’s).' },
    { id: 'dianthus', name: 'Dianthus', family: 'Caryophyllaceae', photo: 'dianthus', method: 'TP', frost: ['hardy', 'jfc'], inRow: [[6, 6, 'jfc'], [4, 6, 'ks']], rowSp: [[6, 8, 'ks']], gh: [[6, 8, 'jfc']], days: [[105, 120, 'sown', 'jf/dianthus-sweet-william/amazon-rose-magic-f1-dianthus-seed-1748']], crop: ['stem', [5, 7, 'plant', 'jf/dianthus-sweet-william/amazon-rose-magic-f1-dianthus-seed-1748']] },
    { id: 'nigella', name: 'Nigella', family: 'Ranunculaceae', photo: 'nigella', method: 'DS', frost: ['hardy', 'wih/love-in-a-mist-nigella-damascena'], inRow: [[2, 9, 'jfc'], [4, 6, 'ks'], [8, 10, 'wih/love-in-a-mist-nigella-damascena']], rowSp: [[6, 8, 'ks']], days: [[90, 90, 'bed', 'wih/love-in-a-mist-nigella-damascena']], weeks: [[4, 9, 'wih/love-in-a-mist-nigella-damascena']], unit: 'stem', note: 'Wisconsin gives about three months from sowing to the first flowers, and a month or two of bloom.' },
    { id: 'calendula', name: 'Calendula', family: 'Aster', photo: 'calendula', method: 'DS', inRow: [[6, 12, 'jfc'], [4, 6, 'ks']], rowSp: [[6, 8, 'ks']], days: [[50, 55, 'unsaid', 'jcp']], unit: 'stem' },
    { id: 'nasturtium', name: 'Nasturtiums', family: 'Tropaeolaceae', photo: 'nasturtium', method: 'DS', frost: ['tender', 'fedco'], inRow: [[8, 12, 'jfc'], [10, 12, 'wih/nasturtium-tropaeolum-majus']], unit: 'each' },
    { id: 'poppies', name: 'Poppies', family: 'Papaveraceae', photo: 'poppies', method: 'TP', frost: ['hardy', 'jfc'], inRow: [[6, 12, 'jfc'], [4, 6, 'ks']], rowSp: [[6, 8, 'ks']], gh: [[6, 8, 'jfc']], tray: [[[128], 'jfc']], unit: 'stem', note: 'Iceland poppies, the kind grown for cutting.' },
    { id: 'asters', name: 'Asters', family: 'Aster', photo: 'asters', method: 'TP', frost: ['tender', 'fedco'], inRow: [[6, 12, 'jfc'], [12, 12, 'umcut']], rowSp: [[12, 12, 'umcut']], gh: [[6, 8, 'jfc']], days: [[110, 120, 'sown', 'jf/aster/tower-custom-mix-china-aster-seed-1833']], crop: ['stem', [13, 20, 'plant', 'jf/aster/tower-custom-mix-china-aster-seed-1833']], note: 'China asters. UMass gives about 14 weeks for ‘Serene’ and not where they start.' },
    { id: 'phlox', name: 'Phlox', family: 'Polemoniaceae', photo: 'phlox', method: 'DS', frost: ['hardy', 'jfc'], inRow: [[8, 12, 'jfc']], unit: 'stem', note: 'Annual phlox.' },
    { id: 'callas', name: 'Callas', family: 'Araceae', photo: '', method: 'DS', material: 'bulb', frost: ['tender', 'um/calla-and-canna-lilies'], inRow: [[12, 24, 'um/calla-and-canna-lilies'], [8, 8, 'gacalla']], rowSp: [[12, 12, 'gacalla']], days: [[77, 77, 'bed', 'gacalla'], [56, 77, 'bed', 'ball']], weeks: [[4, 4, 'ball']], unit: 'stem', note: 'Tubers, planted again each spring and lifted before winter in the north. Four weeks of cutting is the least the grower’s catalog gives.' },  ];

  const byId = new Map(CROPS.map(c => [c.id, c]));
  const round = (v, step) => Math.round(v / step + 1e-9) * step, tidy = v => +v.toPrecision(3);
  const middle = list => {
    const m = list.slice().sort((a, b) => a - b), n = m.length;
    return n % 2 ? m[(n - 1) / 2] : (m[n / 2 - 1] + m[n / 2]) / 2;
  };
  /** One figure from the ranges the sources give: { v, shared }. `keys`: their sources. Pages of one publisher speak once, for all they span. */
  function choose(all, keys) {
    const spoken = new Map();
    all.forEach(([a, b], i) => {
      const by = sourceOf(keys[i]).by, had = spoken.get(by) || [a, b];
      spoken.set(by, [Math.min(had[0], a), Math.max(had[1], b)]);
    });
    const ranges = [...spoken.values()];
    const low = Math.max(...ranges.map(r => r[0])), high = Math.min(...ranges.map(r => r[1]));
    return low <= high ? { v: (low + high) / 2, shared: true } : { v: middle(ranges.map(r => (r[0] + r[1]) / 2)), shared: false };
  }
  const PER = { plant: null, ft: 1, '10ft': 10, '100ft': 100 };
  // the nearest half inch under six inches, a whole inch above: closer than a spacing is ever measured
  const inches = v => v < 6 ? round(v, 0.5) : Math.round(v);
  const UNITS = { inRow: 'in', rowSp: 'in', dtm: 'days', gh: 'weeks', tray: 'cells', seedsFt: 'a foot', hw: 'days' };

  const worked = new Map();
  function work(id) {
    if (worked.has(id)) return worked.get(id);
    const c = byId.get(id);
    if (!c) return null;
    const figures = {}, transplant = c.method === 'TP';
    const put = (field, said, value, unit, how) => {
      if (said.length) figures[field] = { value, unit, how, said };
    };
    const line = ([low, high, key], more) => ({ low, high, used: true, ...more, source: sourceOf(key) });
    const aside = field => (c.aside || []).filter(a => a[0] === field).map(([, low, high, key, why]) => ({ low, high, used: false, why, source: sourceOf(key) }));
    const plain = (field, list, turn) => {
      const said = (list || []).map(r => line(r)), got = list && list.length ? choose(list, list.map(x => x[2])) : null;
      put(field, said.concat(aside(field)), got ? turn(got.v) : null, UNITS[field], got ? got.shared ? 'shared' : 'middle' : 'none');
    };
    plain('inRow', c.inRow, inches);
    plain('rowSp', c.rowSp, inches);
    // days in the bed
    const days = (c.days || []).map(([low, high, from, key]) => {
      const off = from === 'sown' && transplant ? c.sown && c.sown[0] : 0, ok = !(transplant && (from === 'unsaid' || (from === 'sown' && off == null)));
      return line([low, high, key], { from, used: ok, ...(ok ? { days: [low - (off || 0), high - (off || 0)] } : { why: from === 'unsaid' ? 'It does not say where the days start' : 'It counts from sowing, and no source says what to take off for a transplant' }), ...(off && ok ? { off, offBy: sourceOf(c.sown[1]) } : {}) });
    });
    const counted = (c.days || []).filter((d, i) => days[i].used), dtm = counted.length ? choose(days.filter(d => d.used).map(d => d.days), counted.map(d => d[3])) : null;
    put('dtm', days.concat(aside('dtm')), dtm ? Math.round(dtm.v) : null, 'days', dtm ? dtm.shared ? 'shared' : 'middle' : 'none');
    if (transplant) {
      plain('gh', c.gh, v => Math.round(v));
      if (c.tray) {
        // a tray is one that exists: the size most sources name, and of several the middle one
        const times = new Map();
        for (const [sizes] of c.tray) for (const n of sizes) times.set(n, (times.get(n) || 0) + 1);
        const most = Math.max(...times.values()), sizes = [...times].filter(x => x[1] === most).map(x => x[0]).sort((a, b) => a - b);
        put('tray', c.tray.map(([s, key]) => line([Math.min(...s), Math.max(...s), key], { sizes: s })), sizes[Math.floor((sizes.length - 1) / 2)], 'cells', 'named');
      }
    } else plain('seedsFt', c.seedsFt, v => v < 3 ? round(v, 0.5) : Math.round(v));
    if (c.weeks) {
      const got = choose(c.weeks, c.weeks.map(x => x[2]));
      put('hw', c.weeks.map(r => line(r, { weeks: true })), Math.round(got.v * 7), 'days', got.shared ? 'shared' : 'middle');
    }
    if (c.crop) {
      const [unit, ...rest] = c.crop, inRow = figures.inRow && figures.inRow.value, said = rest.map(([low, high, per, key]) => line([low, high, key], { per }));
      const held = rest.filter(x => PER[x[2]] == null || inRow);
      const each = held.map(([low, high, per]) => PER[per] == null ? [low, high] : [low, high].map(v => v / PER[per] * inRow / 12));
      const got = each.length ? choose(each, held.map(x => x[3])) : null;
      put('yield', said.concat(aside('yield')), got ? tidy(got.v) : null, unit + ' a plant', got ? got.shared ? 'shared' : 'middle' : 'none');
    }
    // a plant cut for its head gives one, whatever a source counts from a row; what is lost is the engine's to take off
    const one = (c.crop ? c.crop[0] : c.unit) === 'head';
    if (one) figures.yield = { value: 1, unit: 'head a plant', how: 'one', said: figures.yield ? figures.yield.said : [] };
    const record = { id: c.id, name: c.name, family: c.family, method: c.method };
    if (c.material) record.plantingMaterial = c.material;
    if (c.perennial) record.perennial = true;
    for (const field of ['inRow', 'rowSp', 'seedsFt', 'gh', 'tray', 'dtm', 'hw']) if (figures[field] && figures[field].value != null) record[field] = figures[field].value;
    if (figures.yield && figures.yield.value != null) Object.assign(record, { yBasis: 'plant', yield: figures.yield.value });
    record.baseUnit = c.crop ? c.crop[0] : c.unit;
    // the season follows from the frost: a tender crop waits for warm ground, a hardy one is of the cool season, and a stand that lives
    // through the winter has none
    if (c.frost) {
      const tender = c.frost[0] === 'tender';
      Object.assign(record, { frostTender: tender, fieldSeason: tender ? 'warm' : c.perennial ? 'none' : 'cool' });
      figures.frostTender = { value: tender, unit: '', how: 'said', said: [{ used: true, source: sourceOf(c.frost[1]) }] };
    }
    // bought as plants, or planted as a bulb or a piece: there is no tray and no seed to have a figure for
    const seed = !c.material, wanted = ['dtm', 'hw', 'inRow', 'rowSp', ...(!seed ? [] : transplant ? ['gh', 'tray'] : ['seedsFt']), 'yield', 'frostTender', 'price'];
    const out = { record, figures, gaps: wanted.filter(f => !Object.hasOwn(record, f)), note: c.note || '', firstYear: c.firstYear ? { year: c.firstYear[0], source: sourceOf(c.firstYear[1]) } : null };
    worked.set(id, out);
    return out;
  }
  const copy = v => JSON.parse(JSON.stringify(v));
  // each asker gets its own copy, so that a figure changed on a page is never changed here
  const read = (id, part) => {
    const w = work(id);
    return w ? copy(part(w)) : null;
  };
  const record = id => read(id, w => w.record), gaps = id => read(id, w => w.gaps);
  const sources = id => read(id, w => ({ figures: w.figures, note: w.note, firstYear: w.firstYear }));
  const apart = () => CROPS.map(c => {
    const at = (work(c.id).figures.dtm || { said: [] }).said.filter(s => s.used).map(s => (s.days[0] + s.days[1]) / 2);
    return { id: c.id, days: at.length > 1 ? tidy(Math.max(...at) - Math.min(...at)) : 0 };
  }).filter(x => x.days >= 7);

  // '=id' a crop of js/library.js, by the name the wall gives it
  const WALL = [
    ['Greens, stalks', 'Head lettuce=lettuce_head; Kale=kale; Salad mix=lettuce_mix; Spinach=spinach; Arugula=arugula; Swiss chard=chard; Salanova=salanova; Little Gem=little_gem; bok_choy; Celery=celery; collards; Microgreens=mg_mix; asparagus; mustard_greens; radicchio; rhubarb; mizuna; tatsoi; endive; escarole; artichokes; chicory; mache; cress; claytonia; sorrel; dandelion_greens; purslane; amaranth_greens; cardoon'],
    ['Roots, bulbs', 'Carrots=carrot; Onions=onion; Radishes=radish; Beets=beet; Potatoes=potato; Garlic=garlic; Scallions=scallion; Hakurei turnips=turnip; Leeks=leek; Fennel=fennel; shallot; sweet_potatoes; Rainbow carrots=carrot_rainbow; turnip_storage; parsnips; daikon; rutabagas; celery_root; ginger; sunchokes; horseradish; salsify; burdock'],
    ['Beans, corn, cabbages', 'Bush beans=bean_bush; Broccoli=broccoli; Cabbage=cabbage; Sweet corn=corn; Snap peas=pea; Cauliflower=cauliflower; Kohlrabi=kohlrabi; Brussels sprouts=brussels; Pole beans=bean_pole; napa_cabbage; snow_peas; shelling_peas; mini_broccoli; romanesco; edamame; dry_beans; broccoli_raab; fava_beans; lima_beans; popcorn'],
    ['Tomatoes, squash', 'Tomatoes=tomato; Cherry tomatoes=tomato_cherry; Peppers=pepper; Cucumbers=cucumber; Summer squash=summer_squash; Winter squash=winter_squash; Eggplants=eggplant; hot_peppers; melons; pumpkins; paste_tomatoes; Pickling cucumbers=cucumber_pickling; grape_tomato; watermelons; Asian eggplants=eggplant_asian; okra; tomatillo; ground_cherries; seasoning_pepper; gourds'],
    ['Herbs, berries', 'Basil=basil; Cilantro=cilantro; Parsley=parsley; Dill=dill; Strawberries=strawberry; Raspberries=raspberry; mint; chives; thyme; blueberries; Blackberries=blackberry; oregano; rosemary; sage; tarragon; lavender; chervil; marjoram; chamomile; shiso; lemon_balm; savory; lemongrass; garlic_chives'],
    ['Flowers', 'Zinnias=zinnia; Sunflowers=sunflower; Dahlias=dahlia; Snapdragons=snapdragon; Tulips=tulip; Cosmos=cosmos; lisianthus; Stock=stock; Celosia=celosia; marigold; strawflower; peonies; statice; sweet_peas; lily; ranunculus; anemone; gladiolus; cornflower; rudbeckia; yarrow; scabiosa; ammi; daucus; gomphrena; eucalyptus; larkspur; delphinium; foxglove; dianthus; nigella; calendula; nasturtium; poppies; asters; phlox; callas']
  ];
  const wall = WALL.map(([group, names]) => ({ group, crops: names.split('; ').map(n => {
    if (byId.has(n)) return { id: n, name: byId.get(n).name, known: false };
    const [name, id] = n.split('=');
    return { id, name, known: true };
  }) }));
  const list = wall.flatMap(g => g.crops.filter(c => !c.known).map(c => ({ id: c.id, name: c.name, group: g.group, photo: byId.get(c.id).photo || '' })));
  return { wall, list, record, gaps, sources, apart };
});
