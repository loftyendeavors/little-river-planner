// Illustrations in the farm walk (PhoneWalk + plant reading + finds). A grower's walk photos stay with their plan.
module.exports = [
  ...[
    'leak-tape', 'leak-fitting', 'leak-emitter', 'leak-header',
    'turgor-firm', 'turgor-mid', 'turgor-limp'
  ].map(name => 'pictures/r23-' + name + '.webp'),
  ...[
    'full', 'cherry', 'cucumber', 'pepper',
    'sign-curl', 'sign-pale', 'sign-shoot', 'sign-small', 'sign-pale2'
  ].map(name => 'pictures/look-' + name + '.webp'),
  ...[6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(mm => 'pictures/stem-' + mm + '.webp'),
  ...[
    'c-abort', 'c-cadef', 'c-crooked', 'c-dm', 'c-fedef', 'c-gray', 'c-kdef',
    'c-mites', 'c-ndef', 'c-pm', 'c-stem', 'c-wilt', 'c-ylow',
    'leach',
    'p-aphids', 'p-bact', 'p-ber', 'p-broad', 'p-mg', 'p-pale', 'p-sunscald', 'p-thrips',
    'puddle', 's-spot',
    't-aphids', 't-bact', 't-bdef', 't-ber', 't-blotchy', 't-canker', 't-crack',
    't-drop', 't-fedef', 't-ghost', 't-graystem', 't-kdef', 't-mites', 't-mold',
    't-ndef', 't-pdef', 't-pm', 't-roots', 't-sept', 't-speck', 't-spot',
    't-thrips', 't-whitefly', 't-ylow'
  ].map(name => 'pictures/find-' + name + '.webp')
];
