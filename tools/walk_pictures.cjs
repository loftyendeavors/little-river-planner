// Illustrations in the farm walk. A grower's walk photos stay with their plan.
module.exports = [
  ...['tape', 'fitting', 'emitter', 'header'].map(name => 'pictures/r23-leak-' + name + '.webp'),
  ...[
    'full', 'cherry', 'cucumber', 'pepper', 'midday',
    'sign-curl', 'sign-pale', 'sign-shoot', 'sign-small', 'sign-pale2'
  ].map(name => 'pictures/look-' + name + '.webp'),
  ...['room', 'dusk', 'leak', 'house-tomato', 'house-cucumber'].map(name => 'pictures/walk-' + name + '.webp'),
  // A stem at each size on the wheel: sharp when it is the one chosen, soft beside it.
  ...[6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].flatMap(mm => ['pictures/walk-stem-' + mm + '.webp', 'pictures/walk-stem-' + mm + '-soft.webp'])
];
