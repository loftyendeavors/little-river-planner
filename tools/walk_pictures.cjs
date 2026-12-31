// Illustrations in the farm walk, in the walk through the year, on Water, on Towers and on Crates. A grower's own photos stay with their plan.
module.exports = [
  // the walk through the year: its four lands with what moves in each, Scout in pieces and whole, who else passes by, and its door
  ...['winter', 'spring', 'summer', 'fall'].flatMap(land => ['pictures/year-' + land + '.webp', 'pictures/year-' + land + '-moves.webp']),
  ...['body', 'head', 'drum', 'shank', 'foot'].map(part => 'pictures/year-scout-' + part + '.webp'),
  ...['scout-stands', 'osprey', 'bass', 'tuna', 'door'].map(name => 'pictures/year-' + name + '.webp'),
  // the empty column of a tower, and the plants that stand in it
  'pictures/tower.webp', 'pictures/tower-plants.webp',
  // an empty crate from above, and the young plants that stand in it
  'pictures/crate.webp', 'pictures/crate-plants.webp',
  // the plants that stand in the harvest sheet's beds
  ...['basil', 'bean', 'beet', 'broccoli', 'bush', 'cabbage', 'carrot', 'cauliflower', 'chard', 'cherry', 'cucumber', 'eggplant', 'fernleaf', 'flower', 'kale', 'lacinato', 'lettuce', 'oakleaf', 'onion', 'parsley', 'pepper', 'pumpkin', 'radish', 'redleaf', 'romaine', 'spinach', 'squash', 'strawberry', 'sunflower', 'tomato', 'turnip'].map(name => 'pictures/bed-' + name + '.webp'),
  'pictures/meter-wh52.webp',
  // The two ways Scout sees the seed on a table.
  'pictures/seed-eye-phone.webp', 'pictures/seed-eye-glasses.webp',
  // A fertilizer bag, full and started: its light, and the part of it that takes its kind's color.
  ...['full', 'open'].flatMap(name => ['pictures/bag-' + name + '.webp', 'pictures/bag-' + name + '-color.webp']),
  ...['tape', 'fitting', 'emitter', 'header'].map(name => 'pictures/r23-leak-' + name + '.webp'),
  ...[
    'full', 'cherry', 'cucumber', 'pepper', 'midday',
    'sign-curl', 'sign-pale', 'sign-shoot', 'sign-small', 'sign-pale2'
  ].map(name => 'pictures/look-' + name + '.webp'),
  ...['room', 'dusk', 'leak', 'house-tomato', 'house-cucumber', 'soil-dry', 'soil-moist', 'soil-wet', 'lower-full', 'lower-cherry'].map(name => 'pictures/walk-' + name + '.webp'),
  // What a find looks like: on tomatoes, cucumbers and peppers, and in the drip and the soil.
  ...[
    't-aphids', 't-bact', 't-bdef', 't-ber', 't-blotchy', 't-canker', 't-crack', 't-drop', 't-fedef', 't-ghost', 't-graystem', 't-kdef', 't-mites', 't-mold', 't-ndef', 't-pdef', 't-pm', 't-roots', 't-sept', 't-speck', 't-spot', 't-thrips', 't-whitefly', 't-wilt', 't-ylow',
    'c-abort', 'c-cadef', 'c-crooked', 'c-dm', 'c-fedef', 'c-gray', 'c-kdef', 'c-mites', 'c-ndef', 'c-pm', 'c-stem', 'c-wilt', 'c-ylow',
    'p-aphids', 'p-bact', 'p-ber', 'p-broad', 'p-mg', 'p-pale', 'p-sunscald', 'p-thrips',
    // the signs of field insects and of basil's mildew, for the looks of the Pests page
    'b-maggot', 'k-beetle', 'n-downy', 'o-leafminer', 'o-maggot', 'p-borer', 's-maggot',
    'puddle', 's-spot'
  ].map(name => 'pictures/find-' + name + '.webp'),
  // A stem at each size on the wheel: sharp when it is the one chosen, soft beside it.
  ...[6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].flatMap(mm => ['pictures/walk-stem-' + mm + '.webp', 'pictures/walk-stem-' + mm + '-soft.webp'])
];
