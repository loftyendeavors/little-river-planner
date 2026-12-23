// Illustrations in the farm walk (PhoneWalk + plant reading). A grower's walk photos stay with their plan.
module.exports = [
  ...[
    'leak-tape', 'leak-fitting', 'leak-emitter', 'leak-header',
    'turgor-firm', 'turgor-mid', 'turgor-limp'
  ].map(name => 'pictures/r23-' + name + '.webp'),
  ...[
    'full', 'cherry', 'cucumber', 'pepper',
    'sign-curl', 'sign-pale', 'sign-shoot', 'sign-small', 'sign-pale2'
  ].map(name => 'pictures/look-' + name + '.webp'),
  ...[6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(mm => 'pictures/stem-' + mm + '.webp')
];
