/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Crops as they stand in a bed, seen from above, for the harvest sheet's beds (js/harvestbed.js). Everywhere else a crop is shown by its photo.
 * The pictures are made by tools/bed-plants/: three plants of a kind side by side, pictures/bed-….webp, all in light from the upper left, so a plant
 * is never turned far. tools/walk_pictures.cjs lists them for the build.
 *
 *   LRFBedPlants.KINDS                   the kinds there are, each with the names it stands for
 *   LRFBedPlants.kindOf(crop, variety)   which of them stands for a crop: by its id and its name, for a grower's own crops have no family
 *   LRFBedPlants.plant(kind, then)       draw(g, look, size) once the picture is here: one of its plants around 0, 0. Until then nothing, and `then` is
 *                                        called when it has come
 */
(function (root) {
  'use strict';
  const SIDE = 160, MANY = 3, TURN = 0.16;   // a picture's height in pixels, the plants in it, and the furthest a plant is turned
  const KINDS = [
    ['redleaf', /(?=.*(lettuce|salanova|little.?gem)).*\b(red|ruby|rouge|cherokee|merlot)|radicchio/], ['oakleaf', /salanova|(?=.*lettuce).*\boak/], ['romaine', /romaine|little.?gem|\bcos\b|endive|escarole/], ['lettuce', /lettuce|salad/],
    ['broccoli', /broccoli/], ['cauliflower', /cauliflower/], ['cabbage', /cabbage|brussels/], ['lacinato', /lacinato|dinosaur|toscano|black magic|nero/], ['kale', /kale|collard/], ['chard', /chard/],
    ['beet', /\bbeet/], ['radish', /radish/], ['turnip', /turnip|rutabaga/], ['carrot', /carrot|parsnip/], ['fernleaf', /fennel|dill|yarrow|chervil/], ['parsley', /parsley|cilantro|celer|thyme|oregano/],
    ['onion', /scallion|onion|leek|garlic|shallot|chive|\bcorn\b|tulip/], ['cherry', /(?=.*tomato).*(cherry|grape|sun ?gold)/], ['tomato', /tomato/], ['pepper', /pepper(?!mint)/], ['eggplant', /eggplant|aubergine/],
    ['cucumber', /cucumber/], ['pumpkin', /pumpkin|winter.squash/], ['squash', /squash|zucchini/], ['bean', /\bbean|\bpea\b|edamame/], ['strawberry', /strawberr/], ['spinach', /spinach|arugula|choi|mizuna|tatsoi/],
    ['basil', /basil|\bmint|peppermint/], ['sunflower', /sunflower/], ['flower', /zinnia|dahlia|cosmos|calendula|marigold|strawflower/]
  ];
  function kindOf(crop, variety) {
    const says = `${crop.id} ${crop.name} ${variety ? variety.name : ''}`.replace(/_/g, ' ').toLowerCase(), own = KINDS.find(([, test]) => test.test(says));
    return own ? own[0] : 'bush';
  }
  const kept = new Map();
  function plant(kind, then) {
    if (!kept.has(kind)) {
      const file = `pictures/bed-${kind}.webp`, image = new root.Image();
      image.src = root.LRF_BUNDLED?.pictures?.[file] || file;   // the single offline file carries its pictures inside
      kept.set(kind, image);
    }
    const image = kept.get(kind);
    if (!image.complete) image.addEventListener('load', then, { once: true });
    if (!image.naturalWidth) return null;
    return (g, look, size) => {
      g.imageSmoothingQuality = 'high';
      g.rotate((look % 5 / 2 - 1) * TURN);
      g.drawImage(image, look % MANY * SIDE, 0, SIDE, SIDE, -size / 2, -size / 2, size, size);
    };
  }
  root.LRFBedPlants = { KINDS, kindOf, plant };
})(window);
