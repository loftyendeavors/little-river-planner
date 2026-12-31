/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · problem pages: Anything new?, which one, the one pressed, how much of it, and where; and photos of what the grower can't name,
 * kept to be named later or left unknown. They leave the planner only on "Send to Scout" (js/scoutlook.js), and a guess that comes back names
 * nothing until the grower does. What is listed comes from the crops
 * standing in the house, never from its name. A feeding sign is a sighting: it is kept with the walk and never changes the feed. */
(function (root) {
  'use strict';
  const Walk = root.LRFWalkView;
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const F = root.LRFCore;
  const K = root.LRFWalkLog;
  const G = root.LRFCropGuide;
  const P = root.LRFParts;
  const J = root.LRFWalkJobs;
  const Thumbs = root.LRFThumbs;
  const Look = root.LRFScoutLook;
  if (!Walk || !App || !UI || !P || !F || !K || !G || !J || !Look) return;
  const { h, s } = UI;
  const { ASK, SPOT_ORDER, pictureSrc, stamp, cap, low, bed, bedRow, bedsLabel, shortDate, spotOf, stretchOf, stretches, choice, overRoom, glider } = Walk.kit;

  /**
   * What each group shows, by the crops it is seen on: A tomatoes, B cucumbers and peppers. pics: [code, words, picture, the word on the bar,
   * the one crop it is for]; more: [code, words, picture] for what is seldom seen. Codes are the engine's (F.PROBLEMS), which also says which crops get each.
   */
  const LISTS = {
    A: {
      pests: {
        pics: [['thrips', 'Thrips', 't-thrips'], ['aphids', 'Aphids', 't-aphids'], ['mites', 'Mites', 't-mites'], ['whitefly', 'Whitefly', 't-whitefly']],
        more: [['russetMites', 'Russet mites'], ['leafminers', 'Leaf miners'], ['caterpillars', 'Caterpillars']]
      },
      leaves: {
        pics: [['septoria', 'Septoria', 't-sept'], ['bacterial', 'Bacterial spots', 't-bact', 'Bacterial'], ['leafMold', 'Leaf mold', 't-mold'], ['powderyMildew', 'Powdery mildew', 't-pm', 'Mildew']],
        more: [['earlyBlight', 'Early blight, target spots'], ['lateBlight', 'Late blight'], ['tswv', 'Spotted wilt, bronze spots'], ['edema', 'Blisters underneath'], ['leafRoll', 'Leaves rolling']]
      },
      feed: {
        pics: [['nDef', 'Pale all over', 't-ndef'], ['pDef', 'Purple beneath', 't-pdef'], ['kDef', 'Scorched edges', 't-kdef'], ['yellowLower', 'Between veins', 't-ylow'],
          ['feDef', 'Green net', 't-fedef'], ['bDef', 'Dying tip', 't-bdef']],
        more: [['caDef', 'Tip burn on new leaves'], ['sDef', 'Whole plant pale'], ['mnDef', 'Speckled new leaves']]
      },
      fruit: {
        pics: [['bactSpeck', 'Black specks', 't-speck'], ['bactSpot', 'Raised scabs', 't-spot'], ['ghostSpot', 'Ghost spots', 't-ghost'], ['cracking', 'Cracks', 't-crack'],
          ['blossomEndRot', 'End rot', 't-ber'], ['blossomDrop', 'Flowers dropping', 't-drop']],
        more: [['blotchy', 'Blotchy ripening', 't-blotchy'], ['catface', 'Catface'], ['sunscald', 'Sunscald'], ['grayMoldFruit', 'Gray mold on fruit'], ['zipper', 'Zipper scars'], ['puffy', 'Puffy fruit']]
      },
      stems: {
        pics: [['grayMold', 'Gray mold', 't-graystem'], ['wilt', 'Wilting plants', 't-wilt', 'Wilting'], ['aerialRoots', 'Roots on stems', 't-roots', 'Roots'], ['bacterialCanker', 'One side wilts', 't-canker', 'One side']],
        more: [['pith', 'Hollow or dark pith'], ['rootRot', 'Brown roots']]
      }
    },
    B: {
      pests: {
        pics: [['thrips', 'Thrips', 'p-thrips'], ['aphids', 'Aphids', 'p-aphids'], ['mites', 'Mites', 'c-mites'], ['broadMites', 'Broad mites', 'p-broad']],
        more: [['whitefly', 'Whitefly'], ['caterpillars', 'Caterpillars'], ['fungusGnats', 'Fungus gnats']]
      },
      leaves: {
        pics: [['powderyMildew', 'Powdery mildew', 'c-pm', 'Powdery'], ['downyMildew', 'Downy mildew', 'c-dm', 'Downy']],
        more: [['bactSpot', 'Pepper leaf spot', null, '', 'pepper'], ['angularLeafSpot', 'Angular leaf spot'], ['tswv', 'Spotted wilt, bronze spots'], ['edema', 'Blisters underneath']]
      },
      feed: {
        pics: [['nDef', 'Pale all over', 'c-ndef'], ['kDef', 'Scorched edges', 'c-kdef'], ['yellowLower', 'Between veins, cucumbers', 'c-ylow', '', 'cucumber'], ['yellowLower', 'Between veins, peppers', 'p-mg', '', 'pepper'],
          ['feDef', 'Green net', 'c-fedef'], ['caDef', 'Hooked tips', 'c-cadef'], ['paleTop', 'Pale new leaves', 'p-pale']],
        more: [['pDef', 'Dull, purplish leaves'], ['sDef', 'Whole plant pale']]
      },
      fruit: {
        pics: [['blossomEndRot', 'End rot', 'p-ber'], ['grayMoldFruit', 'Gray mold', 'c-gray'], ['crooked', 'Crooked, pinched', 'c-crooked'], ['fruitYellow', 'Yellowing young', 'c-abort'], ['sunscald', 'Sunscald', 'p-sunscald']],
        more: [['cracking', 'Cracked peppers'], ['blossomDrop', 'Flowers dropping']]
      },
      stems: {
        pics: [['wilt', 'Wilting plants', 'c-wilt', 'Wilting'], ['grayMold', 'Gray mold', 'c-stem']],
        more: [['gummyStem', 'Gummy stem blight'], ['rootRot', 'Brown roots']]
      }
    }
  };
  /** The groups: their words on the first page, that page's picture by crop, the question on their own page, and what "Something else" is headed. */
  const GROUPS = [
    { id: 'pests', words: 'Pests', A: 't-thrips', B: 'c-mites', ask: 'Which pest?', other: 'Other pests' },
    { id: 'leaves', words: 'Leaves', A: 't-sept', B: 'c-pm', ask: 'Which leaves?', other: 'Other leaf problems' },
    { id: 'feed', words: 'Feeding', A: 't-kdef', B: 'c-kdef', ask: 'Which leaves?', line: 'A sighting. It never changes the feed.', other: 'Other feeding signs' },
    { id: 'fruit', words: 'Fruit, flowers', A: 't-crack', B: 'c-crooked', ask: 'Which fruit?', other: 'Other fruit problems' },
    { id: 'stems', words: 'Stems, roots', A: 't-graystem', B: 'c-stem', ask: 'Which stems?', other: 'Other stem problems' }
  ];
  const WATER = [['leak', 'Leak', 'pictures/walk-leak.webp'], ['drySpot', 'Dry spot', 'pictures/find-s-spot.webp'], ['puddle', 'Puddle', 'pictures/find-puddle.webp', '20% 60%']];
  /** What to look for, and what tells it from its neighbor: a line for both crops, or one for tomatoes (A) and one for cucumbers and peppers (B). */
  const SAY = {
    thrips: 'Thin yellow or brown. Silver streaks.',
    aphids: 'Soft clusters, with white cast skins.',
    mites: 'Fine yellow speckling, then webbing.',
    whitefly: 'White flies that lift when you brush by.',
    broadMites: 'New leaves narrow, stiff and curled down.',
    russetMites: 'Stems and leaves go bronze and dry, from the bottom up.',
    leafminers: 'Pale winding trails inside the leaf.',
    caterpillars: 'Chewed leaves, dark droppings. Leave any that carry white cocoons.',
    fungusGnats: 'Small dark flies over the soil.',
    septoria: 'Gray centers with black dots. Lowest leaves first.',
    bacterial: 'Small greasy spots. A green fruit nearby tells speck from spot.',
    leafMold: 'Yellow on top, olive velvet underneath.',
    powderyMildew: { A: 'White powder on top that rubs off.', B: 'White powder that rubs off. Boxed in by veins would be downy.' },
    downyMildew: 'Yellow, boxed in by the veins. Gray-purple fuzz underneath.',
    earlyBlight: 'Rings inside each spot. Lower leaves first.',
    lateBlight: 'Large greasy blotches that spread in days. Act today.',
    angularLeafSpot: 'Small wet angles that dry tan and tear out.',
    tswv: 'Bronze spots on young leaves, rings on the fruit.',
    edema: 'Small blisters or corky bumps under the leaf.',
    leafRoll: 'Leaves roll up lengthwise.',
    bactSpeck: 'Tiny and flat. Raised scabs would be spot.',
    bactSpot: { A: 'Raised and rough. Flat specks would be speck.', B: 'Small greasy spots. Spotted leaves yellow and fall.' },
    ghostSpot: 'Pale flat rings. Look for gray mold nearby.',
    cracking: 'From the stem down, or in rings around it.',
    blossomEndRot: 'Dark, dry and sunken. Fuzz would be gray mold.',
    blossomDrop: 'Flowers yellow and fall before the fruit sets.',
    grayMoldFruit: 'Soft rot with gray fuzz, often from the old flower.',
    blotchy: 'Patches stay green or yellow, often at the shoulders.',
    catface: 'Scarred, misshapen fruit bottoms.',
    sunscald: 'Pale and papery on the side that faced the sun.',
    zipper: 'A thin brown scar down the side.',
    puffy: 'Light, angular fruit, hollow inside.',
    crooked: 'Curved, or pinched at one end.',
    fruitYellow: 'Small cucumbers yellow and shrivel.',
    grayMold: 'A tan canker with gray fuzz. Look at the pruning wounds near it.',
    wilt: 'A few wilt, the rest stand firm. Look at the roots before you water.',
    aerialRoots: 'Bumps or short white roots. Look inside a stem first.',
    bacterialCanker: 'One side wilts and browns. Only a lab can say.',
    gummyStem: 'Tan marks that ooze amber drops.',
    pith: 'The stem is hollow or brown inside.',
    rootRot: 'Roots brown and soft, not white.',
    nDef: 'Veins pale too, oldest leaves first. Look at the injector.',
    pDef: 'Dull and dark, purple underneath. Cold roots can bring it on.',
    kDef: 'Edges first. Magnesium starts between the veins.',
    yellowLower: 'Between the veins first. Potassium starts at the edges.',
    feDef: 'Newest leaves first. Look at the pH before adding iron.',
    bDef: 'The tip dies, young leaves thicken. Only a tissue test tells.',
    caDef: 'Newest leaves hook and burn. Look for end rot on the fruit.',
    sDef: 'Newest leaves as pale as the oldest.',
    mnDef: 'A faint mottle between the veins.',
    paleTop: 'Veins pale too. Low iron would keep them green.',
    drySpot: 'Not wetting when the rest does.',
    puddle: 'Standing after a run.',
    unknown: 'Hold it beside your photo.'
  };
  /** The names a find is added under, where the words on its photo are shorter or say only what is seen. */
  const NAMES = {
    mites: 'Spider mites', bacterial: 'Bacterial spot or speck', bactSpeck: 'Bacterial speck', bactSpot: 'Bacterial spot', septoria: 'Septoria leaf spot', earlyBlight: 'Early blight', tswv: 'Spotted wilt',
    grayMold: 'Gray mold on stems', grayMoldFruit: 'Gray mold on fruit', cracking: 'Cracked fruit', blossomEndRot: 'Blossom end rot', crooked: 'Crooked cucumbers', fruitYellow: 'Young cucumbers yellowing', bacterialCanker: 'Bacterial canker?',
    nDef: 'Looks like low nitrogen', pDef: 'Looks like low phosphorus', kDef: 'Looks like low potassium', yellowLower: 'Looks like low magnesium', feDef: 'Looks like low iron', bDef: 'Looks like low boron',
    caDef: 'Looks like low calcium', sDef: 'Looks like low sulfur', mnDef: 'Looks like low manganese', leak: 'Leak', drySpot: 'Dry spot', puddle: 'Puddle', unknown: 'Something unnamed'
  };
  const MUCH = [['few', 'A few', 'One plant here, one there.'], ['patches', 'Patches', 'Several together, clean ones between.'], ['widespread', 'Most', 'Nearly every plant you look at.']];
  const findPic = name => pictureSrc('pictures/find-' + name + '.webp');
  const isWet = code => code === 'drySpot' || code === 'puddle';
  const isUnnamed = find => find.code === 'unknown';
  /** The long side a photo is kept at: large enough to tell one spot from another, small enough that a season of them still syncs. */
  const SHOT_PX = 640;

  /** What this house can have: its groups with their photos and names, tomatoes' or cucumbers' and peppers' first by the ground each holds. */
  function catalogOf(ctx) {
    const ground = { A: 0, B: 0 };
    const present = new Set();
    for (const crop of ctx.house.crops) {
      present.add(crop.tomato ? 'tomato' : crop.key);
      for (const occ of crop.occupants) ground[crop.tomato ? 'A' : 'B'] += occ.weight > 0 ? occ.weight : 1;
    }
    const kinds = ['A', 'B'].filter(kind => ground[kind]).sort((a, b) => ground[b] - ground[a]);
    const grows = (code, only) => F.PROBLEMS[code] && (only ? present.has(only) : !F.PROBLEMS[code].crops?.length || F.PROBLEMS[code].crops.some(c => present.has(c)));
    const seen = new Map();
    const groups = {};
    for (const { id } of GROUPS) {
      groups[id] = { pics: [], more: [] };
      for (const kind of kinds) {
        for (const [code, words, pic, short, only] of LISTS[kind][id].pics) {
          // One photo a problem; only the yellow between the veins has one for cucumbers and one for peppers.
          if (!grows(code, only) || (seen.has(code) && !(only && seen.get(code) === kind))) continue;
          seen.set(code, kind);
          const both = present.has('cucumber') && present.has('pepper');
          groups[id].pics.push({ code, kind, pic, words: only && !both ? 'Between veins' : words, short: short || words });
        }
      }
    }
    for (const { id } of GROUPS) {
      for (const kind of kinds) {
        for (const [code, words, pic, , only] of LISTS[kind][id].more) {
          // A sign one crop alone shows stays by its name beside the other crop's picture of the same problem.
          if (!grows(code, only) || (seen.has(code) && !only)) continue;
          seen.set(code, kind);
          groups[id].more.push({ code, kind, words, pic: pic === null ? null : pic || '' });   // null: no true picture, so none is borrowed
        }
      }
    }
    return { kind: kinds[0] || 'A', groups };
  }

  /** Those with a picture first: a problem that stands in two groups is meant by its picture. */
  const entriesOf = catalog => ['pics', 'more'].flatMap(kept => Object.entries(catalog.groups).flatMap(([group, g]) => g[kept].map(x => ({ ...x, group }))));
  const nameOf = (code, catalog) => NAMES[code] || entriesOf(catalog).find(x => x.code === code)?.words || F.PROBLEMS[code]?.label || code;
  const sayOf = (code, catalog, kind = catalog.kind) => (typeof SAY[code] === 'object' ? SAY[code][kind] : SAY[code]) || '';
  const groupOf = (code, catalog) => (isWet(code) ? 'water' : entriesOf(catalog).find(x => x.code === code)?.group);
  const findsOf = ctx => Object.entries(ctx.walk?.problems || {}).filter(([, row]) => row?.code).map(([key, row]) => ({ key, ...row }));
  const leaksOf = ctx => Object.values(ctx.walk?.leaks || {}).filter(row => row?.result === 'found');

  /** Photos that fill the page: two side by side on a phone, and rows of up to four on a computer. */
  function photosOf(tiles) {
    const rows = tiles.length <= 3 ? 1 : Math.max(2, Math.ceil(tiles.length / 4));
    let at = 0;
    for (let row = 0; row < rows; row++) {
      const n = Math.ceil((tiles.length - at) / (rows - row));
      for (const tile of tiles.slice(at, at + n)) tile.style.setProperty('--np-span', 12 / n);
      at += n;
    }
    return h('div.np-walk-photos', tiles);
  }

  /** Says that a picture of a sign was made, not taken, so nobody holds a real leaf to it line for line. Never on the grower's own photo. */
  const made = many => h('p.np-walk-made', many ? 'Illustrations' : 'Illustration');

  /** Opens a find: the one already added today, the one being placed, or a new one. A leak has its own pages. */
  function openFind(ctx, { code, pic = '', group = '' }, to) {
    if (code === 'leak') {
      ctx.session.leakDraft = { from: 'new', returnTo: 'new', row: null, zoneId: null, bedId: null, spot: null, kind: null, uri: null };
      return ctx.go('lwhere');
    }
    if (ctx.session.find?.code !== code) {
      const had = ctx.session.naming ? null : findsOf(ctx).find(row => row.code === code);
      const photo = had?.photo || had?.photos?.[0] || '';
      ctx.session.find = {
        code,
        had: had || null,
        much: had?.severity || null,
        marks: stretches(had),
        sampled: Boolean(sampleKeyOf(ctx, had, code)),
        photo,
        uri: photo ? Thumbs.get(photo) : null,
        fresh: false
      };
    }
    Object.assign(ctx.session.find, { pic, group });
    if (to) ctx.go(to);
  }

  /** What a lab can say of a find: a tissue report for a feeding sign, a name for a disease or for what the grower can't name. Nothing on a helper's phone: the grower sends the sample and reads the report. */
  const sampleKind = code => (App.crew ? '' : G.problems?.[code]?.element ? 'tissue' : code === 'unknown' || F.PROBLEMS[code]?.kind === 'disease' ? 'disease' : '');
  const sampleKeyOf = (ctx, had, code) => Object.entries(ctx.walk?.samples || {}).find(([, row]) => had && row?.find === had.key && row.kind === sampleKind(code))?.[0] || '';
  /** A find of today taken out of the book, with the samples that were taken for it. */
  function without(ctx, had) {
    const keys = Object.entries(ctx.walk?.samples || {}).filter(([, row]) => row?.find === had.key).map(([key]) => key);
    return keys.reduce((book, key) => K.remove(book, ctx.house.id, ctx.day, 'samples', key), K.remove(ctx.book, ctx.house.id, ctx.day, 'problems', had.key));
  }

  /** The white key that takes a find of today out again. */
  function takeOut(ctx, find, name) {
    if (!find.had || (App.crew && !App.crew.mine(find.had.rec))) return null;   // a helper takes out only what they marked
    const key = P.key('Take it out', () => ctx.save(() => without(ctx, find.had), name + ' taken out', () => {
      ctx.session.find = null;
      ctx.returnTo('new');
    }), { look: 'white', big: true });
    key.dataset.hook = 'walk-remove';
    return key;
  }

  // ── photos of what the grower can't name ──
  const photoIdsOf = row => (row.photos?.length ? row.photos : [row.photo]).filter(Boolean);
  const unnamedToday = ctx => findsOf(ctx).filter(isUnnamed);

  /** Opens the photo page: on the photos being taken, on a find of today to change it, or on a new one. */
  function openShots(ctx, had = null) {
    ctx.session.naming = null;
    const { find } = ctx.session;
    if (!find || !isUnnamed(find) || find.had?.key !== had?.key) {
      const ids = had ? photoIdsOf(had) : [];
      ctx.session.find = {
        code: 'unknown',
        had,
        much: had?.severity || null,
        marks: stretches(had),
        sampled: Boolean(sampleKeyOf(ctx, had, 'unknown')),
        shots: ASK.photos.shots.map((_, i) => (ids[i] ? { id: ids[i], uri: Thumbs.get(ids[i]) } : null))
      };
    }
    ctx.go('photos');
  }

  /** The white key that leads to the photos: a new one, or first those of today, to change one of them. */
  function photoKey(ctx) {
    const key = P.key(ASK.photos.key, () => (unnamedToday(ctx).length ? ctx.go('unnamed:today') : openShots(ctx)), { look: 'white', big: true });
    Object.assign(key.dataset, { hook: 'walk-shots', does: 'photo' });
    return key;
  }

  /** A strip of small photos over the large one. cells: [{ uri, words, taken }]; press(i) makes one the large one. */
  function stripOf(cells, at, press) {
    return cells.map(({ uri, words, taken }, i) => h('button', { type: 'button', 'aria-pressed': String(i === at), 'aria-label': words || `Photo ${i + 1}`, dataset: { shot: i, taken: !!taken }, onclick: () => press(i) },
      h('span', uri ? h('img', { src: uri, alt: '' }) : null, taken ? P.icon('check') : null), words ? h('b', words) : null));
  }

  function photosPage(ctx) {
    const find = ctx.session.find;
    if (!find || !isUnnamed(find)) return ctx.back();
    const { shots } = find, words = ASK.photos;
    const free = () => shots.findIndex(shot => !shot);
    let at = free();   // the place the next photo is for, or -1 once all three are taken
    let busy = false;
    const cover = h('img.np-walk-cover', { alt: '' });
    const strip = h('div.np-walk-shots');
    const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
    const enough = P.key(words.enough, () => ctx.go('much'), { look: 'white', big: true });
    Object.assign(enough.dataset, { hook: 'walk-shots-done', does: 'photos-done' });
    const page = ctx.page({ see: [cover, strip, file], left: enough, ask: words.ask });
    file.onchange = async () => {
      const picked = file.files[0];
      if (!picked) return;
      file.value = '';
      busy = true;
      show();
      try {
        const uri = await Thumbs.make(picked, SHOT_PX);
        if (!file.isConnected) return;
        shots[at] = { uri };
        at = free();
        ctx.clearError();
      } catch {
        if (file.isConnected) ctx.fail('That picture could not be read. Take another photo.');
      } finally {
        busy = false;
        if (file.isConnected) show();
      }
    };
    function show() {
      const large = (shots[at] || shots.findLast(Boolean))?.uri;
      cover.src = large || pictureSrc('pictures/walk-room.webp');
      cover.classList.toggle('np-walk-find', Boolean(large));
      const held = strip.contains(document.activeElement);
      strip.replaceChildren(...stripOf(shots.map((shot, i) => ({ uri: shot?.uri, words: words.shots[i][0], taken: shot })), at, i => {
        at = i;
        show();
      }));
      if (held) strip.children[Math.max(0, at)].focus();
      page.say(at < 0 ? { word: words.word(shots.length), line: words.line } : { word: words.shots[at][0], line: words.shots[at][1] });
      enough.hidden = at < 0 || !shots.some(Boolean);
      enough.disabled = busy;
      for (const cell of strip.children) cell.disabled = busy;
      ctx.key(at < 0 ? 'Next' : shots[at] ? words.again : words.take(at + 1), busy);
    }
    show();
    page.fit(() => standOver(page, strip, 16));
    ctx.onNext(() => (at < 0 ? ctx.go('much') : file.click()));
  }

  // ── naming them later ──
  const itemKey = item => item.walk + '|' + item.find;
  const goneToday = (ctx, item) => Object.values(ctx.walk?.answers || {}).some(row => row?.answer === 'gone' && row.walk === item.walk && row.find === item.find);
  /** The unnamed finds of this house: those still open from earlier walks, then today's. */
  const unnamedOf = ctx => [
    ...openOf(ctx).filter(isUnnamed),
    ...unnamedToday(ctx).map(({ key, ...row }) => ({ walk: K.keyOf(ctx.house.id, ctx.day), find: key, date: ctx.day, code: row.code, places: K.placesOf(row), lastAnswer: null, row }))
  ];
  /** Those still asked about: one gone today can be named from its own page only. */
  const toName = ctx => unnamedOf(ctx).filter(item => !item.row.keptUnknown && !goneToday(ctx, item));
  /** Where a find stands with Scout. Nothing of it on a helper's phone. */
  const lookOf = (ctx, item) => (App.crew ? null : Look.stateOf(ctx.book, item));
  /** A guess's name. Gray mold is one problem in the book, on a stem or a leaf, and what Scout saw may be either. */
  const guessName = (code, catalog) => (code === 'grayMold' ? 'Gray mold' : nameOf(code, catalog).replace('?', ''));
  const isAnswered = (ctx, item) => lookOf(ctx, item)?.state === 'answered';
  /** A find is named from Scout's guesses where there are some, else from the walk's own lists. */
  const wayTo = (ctx, item) => (isAnswered(ctx, item) ? 'guess:' : 'names:') + itemKey(item);
  /** What Scout is asked about a find: its crop and the names listed for it. null where the crop can't be told. */
  function questionOf(ctx, day, places) {
    const crop = Look.cropOf(ctx.engine, ctx.house.id, day, [...new Set(places.map(x => x.bedId).filter(Boolean))]);
    const names = crop ? Look.namesFor(entriesOf(catalogOf(ctx)).filter((x, i, all) => all.findIndex(y => y.code === x.code) === i).map(({ code, words }) => ({ code, words })), crop) : [];
    return names.length ? { crop, names } : null;
  }
  /** The line on a house's card, where its photos are with Scout. */
  Walk.kit.scoutSays = ctx => {
    const states = toName(ctx).map(item => lookOf(ctx, item)?.state);
    return ['answered', 'looking', 'queued'].filter(state => states.includes(state)).map(state => ASK.names.scout[state])[0] || '';
  };
  /** Where "Name the photos" leads: the one find there is, or the choice between several. '' with none to name. */
  Walk.kit.namesAt = ctx => {
    const items = toName(ctx);
    return !items.length ? '' : items.length === 1 ? wayTo(ctx, items[0]) : 'unnamed:name';
  };

  /** Photos to press, one a find: today's to change one, or all that wait for a name. */
  function unnamedPage(ctx, why) {
    const naming = why === 'name';
    const items = naming ? toName(ctx) : unnamedToday(ctx).map(row => ({ walk: K.keyOf(ctx.house.id, ctx.day), find: row.key, row, places: K.placesOf(row) }));
    if (!items.length) return ctx.back();
    const { key, ...words } = naming ? ASK.names.which : ASK.photos.today;
    if (!naming && items.some(item => isAnswered(ctx, item))) words.line = words.guessed;
    ctx.page({ ...words, fill: true, key, off: naming, look: 'white', see: photosOf(items.map(item => {
      const look = lookOf(ctx, item), guessed = look?.state === 'answered';
      return P.photo(guessed ? ASK.names.scout.most(low(guessName(look.names[0].code, catalogOf(ctx)))) : ASK.names.scout.short[look?.state] || cap(whereOf(ctx, item.places)) || ctx.house.name,
        Thumbs.get(photoIdsOf(item.row)[0]) || pictureSrc('pictures/walk-room.webp'), () => {
          if (!naming && !guessed) return openShots(ctx, item.row);
          if (!naming) ctx.session.naming = { to: 'new' };
          ctx.go(wayTo(ctx, item));
        });
    })) });
    ctx.onNext(() => openShots(ctx));
  }

  /** The grower's own photos, and the groups a name is looked for in. */
  function namesPage(ctx, key, awaited = false) {
    const item = unnamedOf(ctx).find(row => itemKey(row) === key);
    if (!item) return ctx.back();
    const { session } = ctx;
    session.find = null;
    session.naming = { item, asked: session.naming?.asked === key ? key : '', to: session.naming?.to };
    const uris = photoIdsOf(item.row).map(id => Thumbs.get(id)).filter(Boolean);
    let at = 0;
    const cover = h('img.np-walk-cover' + (uris.length ? '.np-walk-find' : ''), { src: uris[0] || pictureSrc('pictures/walk-room.webp'), alt: uris.length ? 'Your photo, ' + shortDate(item.date) : '' });
    const strip = h('div.np-walk-shots', { dataset: { bare: true } });
    const { groups } = catalogOf(ctx);
    const left = h('div.np-walk-left');
    const page = ctx.page({
      see: [cover, uris.length > 1 ? strip : null],
      left,
      bar: h('div.np-walk-groups', GROUPS.filter(({ id }) => groups[id].pics.length || groups[id].more.length).map(({ id, words }) => {
        const go = P.key(words, () => ctx.go('group:' + id), { look: 'white' });
        go.dataset.group = id;
        return go;
      })),
      ask: ASK.names.ask(shortDate(item.date), whereOf(ctx, item.places)),
      word: ASK.names.word,
      line: uris.length ? ASK.names.line : 'Photo unavailable on this device.',
      key: ASK.names.leave,
      look: 'white'
    });
    function show() {
      cover.src = uris[at];
      const held = strip.contains(document.activeElement);
      strip.replaceChildren(...stripOf(uris.map(uri => ({ uri })), at, i => {
        at = i;
        show();
      }));
      if (held) strip.children[at].focus();
    }
    if (uris.length > 1) {
      show();
      page.fit(() => standOver(page, strip, 16));
    }
    /** What Scout says, and the key that sends the photos, or leads to what came back. */
    function scout() {
      const look = lookOf(ctx, item), words = ASK.names.scout, waits = ['looking', 'queued'].includes(look?.state);
      const question = Look.ready() && uris.length && !waits ? questionOf(ctx, item.date, item.places) : null;
      const key = look?.state === 'answered' ? P.key(words.see, () => ctx.go('guess:' + itemKey(item)), { look: 'white', big: true })
        : question ? P.key(ASK.photos.send, () => {
          const at = stamp();
          ctx.save(() => asked(ctx, ctx.book, item, at), 'Photos sent to Scout', () => {
            Look.ask(item, question, { at, photos: photoIdsOf(item.row) });
            ctx.redraw();
          });
        }, { look: 'white', big: true }) : null;
      if (key) key.dataset.hook = 'walk-scout';
      left.replaceChildren(...(key ? [key] : []));
      page.say({ line: !uris.length ? 'Photo unavailable on this device.' : look?.state === 'failed' ? look.check : words[look?.state] || ASK.names.line });
    }
    if (!App.crew) {
      scout();
      ctx.onCleanup(Look.on(() => (awaited && isAnswered(ctx, item) ? ctx.redraw() : scout())));   // asked from the guesses, it goes back to them
    }
    ctx.onNext(() => giveName(ctx, null));
  }

  /** The book with a find's photos on their way to Scout, so that every device says so. */
  const asked = (ctx, book, { walk, find }, at) => K.suggest(book, ctx.house.id, walk.split('|')[1], { find, state: 'waiting', askedAt: at, at });

  /** Scout's guesses for a find, the likeliest first, with the one check that would settle it. Each is a guess until the grower takes it. */
  function guessPage(ctx, key) {
    const item = unnamedOf(ctx).find(row => itemKey(row) === key), look = item && lookOf(ctx, item);
    if (!item) return ctx.back();
    if (look?.state !== 'answered') return namesPage(ctx, key, true);
    const { session } = ctx, words = ASK.guess, catalog = catalogOf(ctx);
    session.find = null;
    session.naming = { item, asked: session.naming?.asked === key ? key : '', to: session.naming?.to };
    const ids = photoIdsOf(item.row), uris = ids.map(id => Thumbs.get(id)).filter(Boolean);
    let picked = '';
    const rows = look.names.map(({ code, likely, why }) => {
      const src = Walk.kit.findPicture(ctx, code);
      return h('button.np-walk-choice.np-walk-guess', { type: 'button', dataset: { problem: code }, onclick: () => {
        picked = code;
        show();
      } }, src ? h('img', { src, alt: '' }) : null, h('span', h('small', cap(likely)), h('b', guessName(code, catalog)), why ? h('span', why) : null));
    });
    const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
    const speck = look.names.some(x => x.code === 'bacterial') && catalog.groups.fruit.pics.some(x => x.code === 'bactSpeck');
    const question = Look.ready() && ids.length && ids.length < ASK.photos.shots.length ? questionOf(ctx, item.date, item.places) : null;
    const more = question ? P.key(speck ? words.fruit : words.photo, () => file.click(), { look: 'white' }) : null;
    if (more) more.dataset.hook = 'walk-more';
    // Late blight is never acted on from a photo alone, so that stands with the page's own words, where it can't be rolled out of sight.
    const blight = look.names.some(x => x.code === 'lateBlight'), say = (blight ? (look.check || '').replace(Look.BLIGHT, '') : look.check || '').trim();
    const check = say || more ? h('div.np-walk-line.np-walk-check', say ? h('p', h('b', words.check), say) : null, more) : null;
    const isToday = item.walk === K.keyOf(ctx.house.id, ctx.day);
    const change = isToday ? P.key(words.change, () => openShots(ctx, { ...item.row, key: item.find }), { look: 'white', big: true }) : null;
    if (change) change.dataset.hook = 'walk-change';
    const other = P.key(words.other, () => ctx.go('names:' + key), { look: 'white', big: true });
    const leave = P.key(words.leave, () => giveName(ctx, null), { look: 'white', big: true });
    other.dataset.hook = 'walk-other';
    Object.assign(leave.dataset, { hook: 'walk-leave', does: 'leave-unknown' });
    overRoom(ctx, [
      uris.length ? h('div.np-walk-yours', { role: 'img', 'aria-label': words.yours }, uris.map(src => h('img', { src, alt: '' }))) : null,
      ...rows, check, rows.some(row => row.querySelector('img')) ? h('p.np-walk-note', words.made) : null, change, file
    ].filter(Boolean), { ask: ASK.names.ask(shortDate(item.date), whereOf(ctx, item.places)), word: words.word, line: blight ? Look.BLIGHT : words.line, left: h('div.np-walk-wide.np-walk-two', leave, other) });
    function show() {
      rows.forEach((row, i) => row.setAttribute('aria-pressed', String(look.names[i].code === picked)));
      ctx.key(picked ? words.key : words.off, !picked);
    }
    show();
    file.onchange = async () => {
      const taken = file.files[0];
      if (!taken) return;
      file.value = '';
      more.disabled = true;
      try {
        const uri = await Thumbs.make(taken, SHOT_PX), id = 'walk-' + App.uid();
        if (!file.isConnected) return;
        if (!(await App.keepThumb(id, uri))) return ctx.fail('Could not keep the picture on this phone. Try again.');
        if (!file.isConnected) return;
        const { photo, beds, spots, ...row } = item.row;   // its places say the beds and the spots
        // The guesses there are go into the plan with it, so that a second look that fails takes nothing away.
        ctx.save(() => K.problem(Look.settle(ctx.book, item), ctx.house.id, item.date, { ...row, id: row.id || item.find, photos: [...ids, id], at: stamp() }), 'Photo sent to Scout', () => {
          Look.ask(item, question, { photos: [...ids, id], more: true });
          ctx.redraw();
        });
      } catch {
        if (file.isConnected) ctx.fail('That picture could not be read. Take another photo.');
      } finally {
        more.disabled = false;
      }
    };
    ctx.onNext(() => picked && giveName(ctx, picked, 'scout'));
  }

  /**
   * Names the find, or with no code leaves it unknown. Either way "Name what's in the photos" is done. A walk already finished has its list, so the
   * job the name asks for is put on it here; a find named on its own page of a walk under way gets its job from the answer given there.
   */
  function giveName(ctx, code, by = 'grower') {
    const { item, asked, to } = ctx.session.naming;
    const house = ctx.house.id, id = item.row.id || item.find, at = stamp();
    const said = item.lastAnswer !== 'better' && !Object.values(ctx.walk?.answers || {}).some(row => row?.walk === item.walk && row.find === item.find && row.answer === 'better');
    ctx.save(() => {
      let book = K.name(Look.settle(ctx.book, item), house, ctx.day, item.find, { walk: item.walk, by, at, ...(code ? { code } : { keptUnknown: true }) });
      for (const task of K.tasks(book)) {
        if (task.gardenId === house && task.from?.key === 'name:' + id && !book.tasks[task.id].tick?.on) book = K.tick(book, task.id, ctx.day, at);
      }
      const job = code && !asked && said && K.passed(book, house, item.date).includes('finish')
        && J.jobsOf(book, house, item.date, { beds: ctx.engine.plan.beds }).find(row => row.key === 'find:' + id || row.key === 'sample:' + id);
      return job ? K.walkTask(book, { ...job, id: J.jobId(house, item.date, job.key, job.text), gardenId: house, date: ctx.day, from: { walk: item.walk, key: job.key }, at }) : book;
    }, code ? 'Photos named ' + low(nameOf(code, catalogOf(ctx)).replace('?', '')) : 'Photos left unknown', () => {
      Object.assign(ctx.session, { naming: null, find: null });
      ctx.returnTo(asked ? 'open:' + asked : to || (toName(ctx).length ? 'unnamed:name' : ''));
    });
  }

  const waterTiles = ctx => WATER.map(([code, words, pic, at]) => {
    const tile = P.photo(words, pictureSrc(pic), () => openFind(ctx, { code, group: 'water' }, 'where'), { at, on: code === 'leak' ? leaksOf(ctx).length > 0 : findsOf(ctx).some(row => row.code === code) });
    tile.dataset.problem = code;
    return tile;
  });
  /** Drip and water also carries what is still open there: leaks to mend and jobs in the beds. */
  function waterSee(ctx) {
    const jobs = ctx.openJobs(ctx.house.id, ctx.redraw).flat();
    return h('div.np-walk-stack', photosOf(waterTiles(ctx)), jobs.length ? h('div.np-walk-rows', jobs) : null);
  }

  function newPage(ctx) {
    if (ctx.session.naming) Object.assign(ctx.session, { naming: null, find: null });
    const catalog = catalogOf(ctx);
    const finds = findsOf(ctx), leaks = leaksOf(ctx);
    const got = [...new Set([...leaks.map(() => 'leak'), ...finds.map(row => row.code)])];
    const count = id => finds.filter(row => groupOf(row.code, catalog) === id).length + (id === 'water' ? leaks.length : 0);
    // Outside the houses only the drip and the water are asked about: the photos are of house crops.
    const inside = ctx.house.crops.length > 0;
    const tile = (id, words, src) => {
      const el = P.photo(words, src, () => ctx.go('group:' + id), { count: count(id) });
      el.dataset.group = id;
      return el;
    };
    ctx.page({
      fill: true,
      see: inside ? [photosOf([...GROUPS.map(g => tile(g.id, g.words, findPic(g[catalog.kind]))), tile('water', 'Drip, water', pictureSrc('pictures/walk-leak.webp'))]), made(true)] : waterSee(ctx),
      ask: ASK.new.ask,
      word: got.length ? ASK.new.more : ASK.new.word,
      line: !App.crew && unnamedToday(ctx).some(row => isAnswered(ctx, { walk: K.keyOf(ctx.house.id, ctx.day), find: row.key })) ? ASK.names.scout.answered : got.length ? cap(got.map(code => (code === 'unknown' ? 'photos' : low(nameOf(code, catalog))).replace('looks like ', '').replace('?', '')).join(', ')) + ' added.' : inside ? ASK.new.line : ASK.new.outside,
      left: inside ? photoKey(ctx) : null,
      key: got.length ? 'That’s all' : 'Nothing new'
    });
    ctx.onNext(() => {
      if (got.length || ctx.walk?.steps?.look) return ctx.next();
      ctx.save(() => K.step(ctx.book, ctx.house.id, ctx.day, 'look', { n: 1, at: stamp() }), 'Nothing new', ctx.next);
    });
  }

  function groupPage(ctx, id) {
    if (id === 'water') {
      ctx.page({ fill: true, see: waterSee(ctx), ask: 'Press the one you see', word: 'Drip, water', line: 'The photo leads to where it is.', key: 'Press a photo', off: true });
      return;
    }
    const group = GROUPS.find(g => g.id === id);
    if (!group) return ctx.back();
    const { pics, more } = catalogOf(ctx).groups[id];
    const naming = Boolean(ctx.session.naming);
    const finds = naming ? [] : findsOf(ctx);
    const tiles = pics.map(entry => {
      const tile = P.photo(entry.words, findPic(entry.pic), () => openFind(ctx, { ...entry, group: id }, 'find'), { on: finds.some(row => row.code === entry.code) });
      tile.dataset.problem = entry.code;
      return tile;
    });
    ctx.page({ fill: true, see: [photosOf(tiles), made(true)], ask: 'Press the one you see', word: group.ask, line: group.line || 'The one you press opens large.', key: more.length ? 'Something else' : 'Press a photo', off: !more.length, look: more.length ? 'white' : 'go', left: naming ? null : photoKey(ctx) });
    ctx.onNext(() => ctx.go('more:' + id));
  }

  function morePage(ctx, id) {
    const group = GROUPS.find(g => g.id === id);
    if (!group) return ctx.back();
    const naming = Boolean(ctx.session.naming);
    const catalog = catalogOf(ctx);
    const { more } = catalog.groups[id];
    const rows = more.map(entry => {
      const row = choice(entry.words, '', () => {
        openFind(ctx, { ...entry, group: id });
        show();
      }, { dataset: { problem: entry.code } });
      return row;
    });
    const left = h('div.np-walk-left');
    const page = overRoom(ctx, rows, { ask: group.other, left });
    function show() {
      const at = more.findIndex(entry => entry.code === ctx.session.find?.code);
      const out = at < 0 ? null : takeOut(ctx, ctx.session.find, nameOf(more[at].code, catalog));
      left.replaceChildren(...(out ? [out] : naming ? [] : [photoKey(ctx)]));
      rows.forEach((row, i) => row.setAttribute('aria-pressed', String(i === at)));
      page.say(at < 0 ? { word: 'Something else', line: 'Press its name.' } : { word: nameOf(more[at].code, catalog), line: sayOf(more[at].code, catalog, more[at].kind) });
      ctx.key(at < 0 ? 'Press a name above' : naming ? ASK.names.key : 'Next', at < 0);
    }
    show();
    ctx.onNext(() => (naming ? giveName(ctx, ctx.session.find.code) : ctx.go('much')));
  }

  /** The photo pressed, large, with its neighbors one press away where their names fit on the bar. */
  function findPage(ctx) {
    const catalog = catalogOf(ctx);
    const pics = catalog.groups[ctx.session.find?.group]?.pics || [];
    let at = pics.findIndex(entry => entry.pic === ctx.session.find?.pic);
    if (at < 0) return ctx.back();
    const { group } = ctx.session.find, naming = Boolean(ctx.session.naming);
    const reel = h('div.np-walk-reel.np-walk-finds', pics.map(entry => h('img', { src: findPic(entry.pic), alt: entry.words })));
    const left = h('div.np-walk-left');
    const bar = pics.length > 1 && pics.length <= 4 ? P.scale('Which one', pics.map(entry => [entry.pic, entry.short]), { chosen: pics[at].pic, choose: pic => {
      at = pics.findIndex(entry => entry.pic === pic);
      openFind(ctx, { ...pics[at], group });
      show();
    } }) : null;
    const page = ctx.page({ see: [reel, made()], bar, left, ask: 'You see', key: naming ? ASK.names.key : 'Next' });
    function show() {
      const { code } = pics[at], name = nameOf(code, catalog), out = takeOut(ctx, ctx.session.find, name);
      if (bar) bar.set(pics[at].pic);
      left.replaceChildren(...(out ? [out] : []));
      reel.style.transform = `translateX(${-100 * at}%)`;
      page.say({ word: name, line: sayOf(code, catalog, pics[at].kind) });
    }
    show();
    ctx.onNext(() => (naming ? giveName(ctx, pics[at].code) : ctx.go('much')));
  }

  /** Stands a plate at the foot of the picture: over the words on a phone. */
  function standOver(page, plate, gap = 24) {
    const { foot, phone } = page.room();
    plate.style.bottom = phone ? page.see.clientHeight - foot + gap + 'px' : gap + 'px';
  }

  /** Thirty plants from above, and the order they turn in as there is more of it: out from one spot, a little unevenly. */
  const DOTS = Array.from({ length: 30 }, (_, i) => [i % 10, Math.floor(i / 10)]);
  const TURN = DOTS.map(([x, y], i) => [Math.hypot((x - 6.2) * 0.8, (y - 0.9) * 1.3) + ((i * 7) % 5) * 0.12, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);

  function muchPage(ctx) {
    const find = ctx.session.find;
    if (!find) return ctx.back();
    const catalog = catalogOf(ctx);
    const dots = DOTS.map(([x, y]) => s('circle', { cx: 9 + x * 19.8, cy: 9 + y * 20, r: 6 }));
    const plate = h('div.np-walk-dots', s('svg', { viewBox: '0 0 196 58', 'aria-hidden': 'true' }, dots), h('p', 'Each dot is a plant'));
    const placeOf = code => Math.max(0, MUCH.findIndex(([value]) => value === code));
    const spread = glider(placeOf(find.much), at => {
      const sick = Math.round(at <= 1 ? 2 + at * 8 : 10 + (at - 1) * 16);
      TURN.forEach((dot, i) => dots[dot].toggleAttribute('data-on', i < sick));
    });
    const bar = P.scale('How much of it', MUCH.map(([value, words]) => [value, words]), { chosen: MUCH[placeOf(find.much)][0], tint: 'heat', choose: code => {
      find.much = code;
      show();
      spread.to(placeOf(code));
    }, slide: at => spread.set(at) });
    const picture = isUnnamed(find) ? find.shots.find(Boolean)?.uri : find.pic && findPic(find.pic);
    const page = ctx.page({
      see: [h('img.np-walk-cover' + (picture ? '.np-walk-find' : ''), { src: picture || pictureSrc('pictures/walk-room.webp'), alt: '' }), picture && !isUnnamed(find) ? made() : null, plate],
      bar,
      left: isUnnamed(find) ? takeOut(ctx, find, 'Photos') : null,
      ask: (isUnnamed(find) ? F.PROBLEMS.unknown.label : nameOf(find.code, catalog).replace('?', '')) + '. How much of it?'
    });
    function show() {
      const [value, words, line] = MUCH[placeOf(find.much)];
      bar.set(value);
      page.say({ word: words, line });
      ctx.key(find.much ? 'Next' : 'A few plants');
    }
    show();
    page.fit(() => {
      standOver(page, plate);
      spread.set(placeOf(find.much));
    });
    ctx.onCleanup(() => spread.stop());
    ctx.onNext(() => {
      find.much ||= 'few';
      ctx.go('where');
    });
  }

  function wherePage(ctx) {
    const find = ctx.session.find;
    if (!find) return ctx.back();
    const catalog = catalogOf(ctx);
    const wet = isWet(find.code), unnamed = isUnnamed(find), name = unnamed ? F.PROBLEMS.unknown.label : nameOf(find.code, catalog);
    const rows = (ctx.engine.plan.beds || []).filter(b => b.gardenId === ctx.house.id && b.active !== false).map(b => bedRow(ctx, b.id));
    const others = findsOf(ctx).filter(row => (unnamed ? row.key !== find.had?.key : row.code !== find.code)).flatMap(row => stretches(row).map(m => ({ ...m, look: 'note', words: nameOf(row.code, catalog).replace('Looks like l', 'L') })));
    const list = P.beds(rows, SPOT_ORDER.map(spot => [spot, spotOf(spot)]), marks => {
      find.marks = marks;
      show();
    }, [...others, ...find.marks.map(m => ({ ...m, look: 'hot' }))], { liesIn: K.spotsAlong });
    /** The marks in words, in the beds' order; two marks in the same part of a bed are said once. */
    const places = () => [...new Map(rows.flatMap(row => find.marks.filter(m => m.id === row.id).map(m => [row.id + m.parts, { row, words: m.parts.length === SPOT_ORDER.length ? 'All of ' + low(bed(row.id)) : `${bed(row.id)}, ${stretchOf(m.parts)}` }]))).values()];
    const kind = sampleKind(find.code), kept = sampleKeyOf(ctx, find.had, find.code);
    const settled = kept && (ctx.walk.samples[kept].testId || ctx.walk.samples[kept].answer);

    let busy = false;
    const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
    // Named from its photos, a find can hold all it can keep: one more would push out an earlier one.
    const full = unnamed || find.had?.photos?.length >= ASK.photos.shots.length;
    const photo = P.key(find.uri || find.photo ? 'Photo added' : 'Add a photo', () => file.click(), { look: 'white', big: true, on: Boolean(find.uri || find.photo) });
    photo.dataset.hook = 'walk-photo';
    file.onchange = async () => {
      const picked = file.files[0];
      if (!picked) return;
      file.value = '';
      hold(true);
      try {
        const uri = await Thumbs.make(picked);
        if (!file.isConnected) return;
        Object.assign(find, { uri, fresh: true });
        photo.textContent = 'Photo added';
        photo.setAttribute('aria-pressed', 'true');
        ctx.clearError();
      } catch {
        if (file.isConnected) ctx.fail('That picture could not be read. Take another photo.');
      } finally {
        if (file.isConnected) hold(false);
      }
    };
    const sample = kind && !settled ? P.key(ASK.where.sample[kind], () => {
      find.sampled = !find.sampled;
      show();
    }, { look: 'white', big: true }) : null;
    if (sample) Object.assign(sample.dataset, { hook: 'walk-sample', does: 'sample' });
    // New photos of what can't be named go to Scout on the green key, or are only kept on the white one beside it.
    let sending = null;
    const keepOnly = unnamed && !find.had && Look.ready() ? P.key(ASK.photos.keep, () => add(null), { look: 'white', big: true }) : null;
    if (keepOnly) Object.assign(keepOnly.dataset, { hook: 'walk-keep', does: 'photos-keep' });
    const page = ctx.page({
      fill: true,
      see: [rows.length ? list : h('p.np-walk-note', 'Draw this house’s beds on the Map to say where.'), file],
      left: wet ? takeOut(ctx, find, name) : full && keepOnly && sample ? h('div.np-walk-wide.np-walk-two', sample, keepOnly) : full ? keepOnly || sample : sample ? h('div.np-walk-wide.np-walk-two', photo, sample) : photo,
      ask: name.replace('?', '')
    });
    function hold(on) {
      busy = on;
      photo.disabled = on;
      show();
    }
    function show() {
      const at = places(), n = at.length;
      sample?.setAttribute('aria-pressed', String(find.sampled));
      const word = !rows.length ? name : !n ? ASK.where.word : n === 1 ? at[0].words : ASK.where.places(n);
      page.say({ word, line: !rows.length ? sayOf(find.code, catalog) : !n ? ASK.where.line : find.sampled && !settled ? ASK.where.asked : n === 1 ? ASK.where.again : n === 2 ? at.map(x => x.words + '.').join(' ') : cap(bedsLabel(ctx.engine, ctx.house.id, at.map(x => x.row.id))) + '.' });
      const ready = n > 0 || !rows.length;
      sending = keepOnly && ready ? questionOf(ctx, ctx.day, find.marks.map(m => ({ bedId: m.id }))) : null;
      if (keepOnly) {
        keepOnly.hidden = !sending;
        keepOnly.disabled = busy;
      }
      ctx.key(!ready ? ASK.where.key : find.had ? 'Save' : sending ? ASK.photos.send : unnamed ? ASK.photos.keep : n > 1 ? 'Add them' : 'Add it', !ready || busy);
    }
    show();

    ctx.onNext(() => add(sending));
    async function add(question) {
      if (busy) return;
      const id = find.had ? find.had.id || find.had.key : App.uid();
      const fresh = !wet && !unnamed && find.fresh && find.uri;
      const photoId = fresh ? 'walk-' + (find.had ? App.uid() : id) : '';
      hold(true);
      try {
        // The plan names a photo only once the planner has kept it. Of several, those kept already are not kept twice when it is tried again.
        const lost = 'Could not keep the picture on this phone. Try saving it again.';
        if (fresh && !(await App.keepThumb(photoId, find.uri))) return ctx.fail(lost);
        const shots = unnamed ? find.shots.filter(Boolean) : [];
        for (const shot of shots.filter(x => !x.id)) {
          const shotId = 'walk-' + App.uid();
          if (!(await App.keepThumb(shotId, shot.uri))) return ctx.fail(lost);
          shot.id = shotId;
        }
        if (!file.isConnected) return;
        const at = stamp();
        const marked = rows.flatMap(({ id: bedId }) => find.marks.filter(m => m.id === bedId).flatMap(m => (m.whole || m.from === undefined ? m.parts.map(spot => ({ bedId, spot })) : [{ bedId, from: m.from, to: m.to }])));
        const fields = { id, code: find.code, places: marked, at };
        if (!wet) fields.severity = find.much || 'few';
        if (find.had?.note) fields.note = find.had.note;
        if (unnamed) fields.photos = shots.map(shot => shot.id);
        else if (photoId && find.had?.photos) fields.photos = [photoId, ...find.had.photos];
        else if (photoId) fields.photo = photoId;
        // What Scout said of a photo that is gone goes with it, and photos that were changed on their way are not the ones that were sent.
        const said = unnamed && find.had ? ctx.walk.suggestions?.[find.had.key] : null, had = said ? photoIdsOf(find.had) : [];
        const isSwapped = said?.state === 'answered' ? had.some(id => !fields.photos.includes(id)) : said ? had.join() !== fields.photos.join() : false;
        ctx.save(() => {
          const item = { walk: K.keyOf(ctx.house.id, ctx.day), find: id }, noted = K.problem(ctx.book, ctx.house.id, ctx.day, fields);
          const book = question ? asked(ctx, noted, item, at) : isSwapped ? K.remove(noted, ctx.house.id, ctx.day, 'suggestions', find.had.key) : noted;
          if (!kind || settled || find.sampled === Boolean(kept)) return book;
          return find.sampled ? K.sample(book, ctx.house.id, ctx.day, { find: id, kind, at }) : K.remove(book, ctx.house.id, ctx.day, 'samples', kept);
        }, (unnamed ? 'Photos' : name.replace('?', '')) + (find.had ? ' changed' : question ? ' sent to Scout' : unnamed ? ' kept' : ' added'), () => {
          if (question) Look.ask({ walk: K.keyOf(ctx.house.id, ctx.day), find: id }, question, { at, photos: fields.photos });
          ctx.session.find = null;
          ctx.returnTo('new');
        });
      } finally {
        if (file.isConnected) hold(false);
      }
    }
  }

  /** Where a find is, in words: its beds, and the spot where there is only one. A bed taken off the Map since is left out. */
  function whereOf(ctx, places) {
    const beds = places.map(x => x.bedId).filter(id => ctx.engine.bedOf(id));
    const spot = beds.length && places.length === 1 && places[0].spot;
    return [bedsLabel(ctx.engine, ctx.house.id, beds), spot ? low(spotOf(spot)) : ''].filter(Boolean).join(', ');
  }

  /** What this house can have, one entry a problem, with its photo where there is one. */
  Walk.kit.findEntries = ctx => {
    const seen = new Set();
    return entriesOf(catalogOf(ctx)).filter(x => !seen.has(x.code) && seen.add(x.code)).map(x => ({ code: x.code, words: x.words, src: x.pic ? findPic(x.pic) : '' }));
  };
  Walk.kit.findSay = (ctx, code) => sayOf(code, catalogOf(ctx));
  Walk.kit.photosOf = photosOf;
  Walk.kit.made = made;
  Walk.kit.whereOf = whereOf;
  /** A find's name and photo on the crops in this house, for the pages that list it. */
  Walk.kit.standOver = standOver;
  Walk.kit.findName = (ctx, code) => nameOf(code, catalogOf(ctx)).replace('?', '');
  Walk.kit.findPicture = (ctx, code) => {
    const pic = code && entriesOf(catalogOf(ctx)).find(entry => entry.code === code)?.pic;
    return pic ? findPic(pic) : '';
  };

  // ── is it better? A page for each problem still open from an earlier walk ──
  const openOf = ctx => K.openFinds(ctx.book, ctx.house.id, ctx.day);

  const ROWS = 9, SLACK = 0.034, MOST_BEDS = 8;   // rows of plants drawn to a bed; how far outside a stretch a row still counts; more beds than fit a phone
  /** Where a mark lies on its bed, 0 at the north end and 1 at the south. One kept by its third fills the third, since nobody measured where in it. */
  const spanOf = m => (m.from === undefined ? [SPOT_ORDER.indexOf(m.parts[0]) / SPOT_ORDER.length, (SPOT_ORDER.indexOf(m.parts.at(-1)) + 1) / SPOT_ORDER.length] : [m.from, m.to]);
  /** The house's beds, small, with the plants marked in a find colored; only the marked beds in a big house. Null where no bed was marked, or too many to draw. */
  function foundBeds(ctx, row) {
    const marks = stretches(row), isMarked = b => marks.some(m => m.id === b.id);
    const inHouse = (ctx.engine.plan.beds || []).filter(b => b.gardenId === ctx.house.id && b.active !== false);
    const beds = inHouse.length > MOST_BEDS ? inHouse.filter(isMarked) : inHouse;
    if (beds.length > MOST_BEDS || !beds.some(isMarked)) return null;
    const rows = Array.from({ length: ROWS }, (_, i) => i);
    return h('div.np-walk-minis', { 'aria-hidden': 'true' }, beds.map(b => {   // the question under them says the same places in words
      const lit = new Set(marks.filter(m => m.id === b.id).flatMap(m => {
        const [from, to] = spanOf(m), at = i => (i + 0.5) / ROWS;
        const inIt = rows.filter(i => at(i) >= from - SLACK && at(i) <= to + SLACK);
        return inIt.length ? inIt : [Math.min(ROWS - 1, Math.floor((from + to) / 2 * ROWS))];
      }));
      return h('div', { 'data-on': isMarked(b) }, h('b', String(b.bed || b.id)), h('span', rows.map(i => [h('i', { 'data-on': lit.has(i) }), h('i', { 'data-on': lit.has(i) })])));
    }));
  }

  function openPage(ctx, key) {
    const item = openOf(ctx).find(row => itemKey(row) === key);
    if (!item) return ctx.next();
    if (ctx.session.naming) Object.assign(ctx.session, { naming: null, find: null });
    const { codes, words, say } = ASK.open;
    const catalog = catalogOf(ctx);
    const name = nameOf(item.code, catalog).replace('?', '');
    const same = row => row?.walk === item.walk && row.find === item.find;
    const where = whereOf(ctx, item.places);
    const sample = K.openSamples(ctx.book, ctx.day, ctx.house.id).find(same);
    const own = Thumbs.get(item.row.photo || item.row.photos?.[0]);
    const photo = own || Walk.kit.findPicture(ctx, item.code);
    const kept = Object.values(ctx.walk?.answers || {}).find(same)?.answer || null;
    let picked = kept;

    const answered = () => K.answer(ctx.book, ctx.house.id, ctx.day, { walk: item.walk, find: item.find, answer: picked, at: stamp() });
    // Whether a problem that is no better gets a job is the week's list to say: a feeding sign and a wilt a lab must name have none here.
    const hasJob = () => J.jobsOf(answered(), ctx.house.id, ctx.day, { beds: ctx.engine.plan.beds }).some(job => job.key === 'find:' + (item.row.id || item.find));
    const follows = () => (picked === 'gone' ? say.gone : hasJob() ? say.job : say.again);

    const said = [ASK.open.found(shortDate(item.date)), sample ? ASK.open.lab(sample.days) : ASK.open.said[Walk.kit.labSaid(ctx, item)]].filter(Boolean).join('. ');
    const beds = foundBeds(ctx, item.row);
    const plate = beds ? h('div.np-walk-tag.np-walk-found', { 'data-foot': true }, h('p', said), beds) : h('p.np-walk-tag', { 'data-foot': true }, said);
    const result = Walk.kit.labWaits(ctx, item) ? P.key('Lab result', () => ctx.go('lab:' + key), { look: 'white', big: true }) : null;
    if (result) result.dataset.hook = 'walk-lab';
    const nameIt = isUnnamed(item) && !App.crew ? P.key(ASK.names.own, () => {
      ctx.session.naming = { asked: key };
      ctx.go(wayTo(ctx, item));
    }, { look: 'white', big: true }) : null;
    if (nameIt) nameIt.dataset.hook = 'walk-name';
    const bar = P.scale(ASK.open.word, codes.map((code, i) => [code, words[i]]), { chosen: picked, tint: 'heat', choose: code => {
      picked = code;
      show();
    } });
    const page = ctx.page({
      see: [h('img.np-walk-cover' + (photo ? '.np-walk-find' : ''), { src: photo || pictureSrc('pictures/walk-room.webp'), alt: own ? 'Your photo, ' + shortDate(item.date) : photo ? name : '' }), photo && !own ? made() : null, plate],
      bar,
      left: nameIt && result ? h('div.np-walk-wide.np-walk-two', nameIt, result) : nameIt || result,
      ask: ASK.open.ask(name, where)
    });
    function show() {
      bar.set(picked);
      page.say(picked ? { word: words[codes.indexOf(picked)], line: follows() } : { word: ASK.open.word, line: sayOf(item.code, catalog) });
      ctx.key(picked ? 'Next' : 'Press a word above', !picked);
    }
    show();
    page.fit(() => standOver(page, plate));
    ctx.onNext(() => {
      if (!picked) return;
      if (picked === kept) return ctx.next();
      ctx.save(answered, name + ': ' + low(words[codes.indexOf(picked)]), ctx.next);
    });
  }

  /** The picture and the short words of every problem, whatever stands: for a find already written down (js/pestspage.js). */
  const KNOWN = Object.values(LISTS).flatMap(kind => Object.values(kind)).flatMap(g => [...g.pics, ...g.more]);
  const PICS = Object.fromEntries(KNOWN.filter(x => x[2]).reverse().map(([code, , pic]) => [code, pic]));
  const plainName = (code, catalog) => (catalog || NAMES[code] ? nameOf(code, catalog) : KNOWN.find(x => x[0] === code)?.[1] || F.PROBLEMS[code]?.label || code);
  root.LRFWalkFinds = { catalogOf, groupOf, nameOf: plainName, sayOf, findPic, PICS, SHOT_PX };

  Walk.register('open', { stage: 2, show: ctx => openOf(ctx).map(itemKey), render: openPage });
  Walk.register('new', { stage: 2, render: newPage });
  Walk.register('group', { stage: 2, render: groupPage });
  Walk.register('more', { stage: 2, render: morePage });
  Walk.register('find', { stage: 2, render: findPage });
  Walk.register('photos', { stage: 2, render: photosPage });
  Walk.register('unnamed', { stage: 2, render: unnamedPage });
  Walk.register('names', { stage: 2, render: namesPage });
  Walk.register('guess', { stage: 2, render: guessPage });
  Walk.register('much', { stage: 2, render: muchPage });
  Walk.register('where', { stage: 2, render: wherePage });
})(window);
