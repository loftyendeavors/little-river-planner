/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · problem pages: Anything new?, which one, the one pressed, how much of it, and where. What is listed comes from the crops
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
  if (!Walk || !App || !UI || !P || !F || !K || !G || !J) return;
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
        pics: [['powderyMildew', 'Powdery mildew', 'c-pm', 'Powdery'], ['downyMildew', 'Downy mildew', 'c-dm', 'Downy'], ['bactSpot', 'Pepper leaf spot', 'p-bact', 'Leaf spot']],
        more: [['angularLeafSpot', 'Angular leaf spot'], ['tswv', 'Spotted wilt, bronze spots'], ['edema', 'Blisters underneath']]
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
    puddle: 'Standing after a run.'
  };
  /** The names a find is added under, where the words on its photo are shorter or say only what is seen. */
  const NAMES = {
    mites: 'Spider mites', bacterial: 'Bacterial spot or speck', bactSpeck: 'Bacterial speck', bactSpot: 'Bacterial spot', septoria: 'Septoria leaf spot', earlyBlight: 'Early blight', tswv: 'Spotted wilt',
    grayMold: 'Gray mold on stems', grayMoldFruit: 'Gray mold on fruit', cracking: 'Cracked fruit', blossomEndRot: 'Blossom end rot', crooked: 'Crooked cucumbers', fruitYellow: 'Young cucumbers yellowing', bacterialCanker: 'Bacterial canker?',
    nDef: 'Looks like low nitrogen', pDef: 'Looks like low phosphorus', kDef: 'Looks like low potassium', yellowLower: 'Looks like low magnesium', feDef: 'Looks like low iron', bDef: 'Looks like low boron',
    caDef: 'Looks like low calcium', sDef: 'Looks like low sulfur', mnDef: 'Looks like low manganese', leak: 'Leak', drySpot: 'Dry spot', puddle: 'Puddle'
  };
  const MUCH = [['few', 'A few', 'One plant here, one there.'], ['patches', 'Patches', 'Several together, clean ones between.'], ['widespread', 'Most', 'Nearly every plant you look at.']];
  const findPic = name => pictureSrc('pictures/find-' + name + '.webp');
  const isWet = code => code === 'drySpot' || code === 'puddle';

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
          groups[id].pics.push({ code, pic, words: only && !both ? 'Between veins' : words, short: short || words });
        }
      }
    }
    for (const { id } of GROUPS) {
      for (const kind of kinds) {
        for (const [code, words, pic] of LISTS[kind][id].more) {
          if (!grows(code) || seen.has(code)) continue;
          seen.set(code, kind);
          groups[id].more.push({ code, words, pic: pic || '' });
        }
      }
    }
    return { kind: kinds[0] || 'A', groups };
  }

  const entriesOf = catalog => Object.values(catalog.groups).flatMap(g => [...g.pics, ...g.more]);
  const nameOf = (code, catalog) => NAMES[code] || entriesOf(catalog).find(x => x.code === code)?.words || F.PROBLEMS[code]?.label || code;
  const sayOf = (code, catalog) => (typeof SAY[code] === 'object' ? SAY[code][catalog.kind] : SAY[code]) || '';
  const groupOf = (code, catalog) => (isWet(code) ? 'water' : GROUPS.find(({ id }) => [...catalog.groups[id].pics, ...catalog.groups[id].more].some(x => x.code === code))?.id);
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

  /** Opens a find: the one already added today, the one being placed, or a new one. A leak has its own pages. */
  function openFind(ctx, { code, pic = '', group = '' }, to) {
    if (code === 'leak') {
      ctx.session.leakDraft = { from: 'new', returnTo: 'new', row: null, zoneId: null, bedId: null, spot: null, kind: null, uri: null };
      return ctx.go('lwhere');
    }
    if (ctx.session.find?.code !== code) {
      const had = findsOf(ctx).find(row => row.code === code);
      const photo = had?.photo || had?.photos?.[0] || '';
      ctx.session.find = {
        code,
        had: had || null,
        much: had?.severity || null,
        marks: stretches(K.placesOf(had)),
        sampled: Boolean(sampleKeyOf(ctx, had, code)),
        photo,
        uri: photo ? Thumbs.get(photo) : null,
        fresh: false
      };
    }
    Object.assign(ctx.session.find, { pic, group });
    if (to) ctx.go(to);
  }

  /** What a lab can say of a find: a tissue report for a feeding sign, a name for a disease. */
  const sampleKind = code => (G.problems?.[code]?.element ? 'tissue' : F.PROBLEMS[code]?.kind === 'disease' ? 'disease' : '');
  const sampleKeyOf = (ctx, had, code) => Object.entries(ctx.walk?.samples || {}).find(([, row]) => had && row?.find === had.key && row.kind === sampleKind(code))?.[0] || '';
  /** A find of today taken out of the book, with the samples that were taken for it. */
  function without(ctx, had) {
    const keys = Object.entries(ctx.walk?.samples || {}).filter(([, row]) => row?.find === had.key).map(([key]) => key);
    return keys.reduce((book, key) => K.remove(book, ctx.house.id, ctx.day, 'samples', key), K.remove(ctx.book, ctx.house.id, ctx.day, 'problems', had.key));
  }

  /** The white key that takes a find of today out again. */
  function takeOut(ctx, find, name) {
    if (!find.had) return null;
    const key = P.key('Take it out', () => ctx.save(() => without(ctx, find.had), name + ' taken out', () => {
      ctx.session.find = null;
      ctx.returnTo('new');
    }), { look: 'white', big: true });
    key.dataset.hook = 'walk-remove';
    return key;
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
      see: inside ? photosOf([...GROUPS.map(g => tile(g.id, g.words, findPic(g[catalog.kind]))), tile('water', 'Drip, water', pictureSrc('pictures/walk-leak.webp'))]) : waterSee(ctx),
      ask: ASK.new.ask,
      word: got.length ? ASK.new.more : ASK.new.word,
      line: got.length ? cap(got.map(code => low(nameOf(code, catalog)).replace('looks like ', '').replace('?', '')).join(', ')) + ' added.' : inside ? ASK.new.line : ASK.new.outside,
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
    const finds = findsOf(ctx);
    const tiles = pics.map(entry => {
      const tile = P.photo(entry.words, findPic(entry.pic), () => openFind(ctx, { ...entry, group: id }, 'find'), { on: finds.some(row => row.code === entry.code) });
      tile.dataset.problem = entry.code;
      return tile;
    });
    ctx.page({ fill: true, see: photosOf(tiles), ask: 'Press the one you see', word: group.ask, line: group.line || 'The photo opens large.', key: more.length ? 'Something else' : 'Press a photo', off: !more.length, look: more.length ? 'white' : 'go' });
    ctx.onNext(() => ctx.go('more:' + id));
  }

  function morePage(ctx, id) {
    const group = GROUPS.find(g => g.id === id);
    if (!group) return ctx.back();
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
      left.replaceChildren(...(out ? [out] : []));
      rows.forEach((row, i) => row.setAttribute('aria-pressed', String(i === at)));
      page.say(at < 0 ? { word: 'Something else', line: 'Press its name.' } : { word: nameOf(more[at].code, catalog), line: sayOf(more[at].code, catalog) });
      ctx.key(at < 0 ? 'Press a name above' : 'Next', at < 0);
    }
    show();
    ctx.onNext(() => ctx.go('much'));
  }

  /** The photo pressed, large, with its neighbors one press away where their names fit on the bar. */
  function findPage(ctx) {
    const catalog = catalogOf(ctx);
    const pics = catalog.groups[ctx.session.find?.group]?.pics || [];
    let at = pics.findIndex(entry => entry.pic === ctx.session.find?.pic);
    if (at < 0) return ctx.back();
    const { group } = ctx.session.find;
    const reel = h('div.np-walk-reel.np-walk-finds', pics.map(entry => h('img', { src: findPic(entry.pic), alt: entry.words })));
    const left = h('div.np-walk-left');
    const bar = pics.length > 1 && pics.length <= 4 ? P.scale('Which one', pics.map(entry => [entry.pic, entry.short]), { chosen: pics[at].pic, choose: pic => {
      at = pics.findIndex(entry => entry.pic === pic);
      openFind(ctx, { ...pics[at], group });
      show();
    } }) : null;
    const page = ctx.page({ see: reel, bar, left, ask: 'You see', key: 'Next' });
    function show() {
      const { code } = pics[at], name = nameOf(code, catalog), out = takeOut(ctx, ctx.session.find, name);
      if (bar) bar.set(pics[at].pic);
      left.replaceChildren(...(out ? [out] : []));
      reel.style.transform = `translateX(${-100 * at}%)`;
      page.say({ word: name, line: sayOf(code, catalog) });
    }
    show();
    ctx.onNext(() => ctx.go('much'));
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
    const page = ctx.page({
      see: [h('img.np-walk-cover' + (find.pic ? '.np-walk-find' : ''), { src: find.pic ? findPic(find.pic) : pictureSrc('pictures/walk-room.webp'), alt: '' }), plate],
      bar,
      ask: nameOf(find.code, catalog).replace('?', '') + '. How much of it?'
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
    const name = nameOf(find.code, catalog), wet = isWet(find.code);
    const rows = (ctx.engine.plan.beds || []).filter(b => b.gardenId === ctx.house.id && b.active !== false).map(b => bedRow(ctx, b.id));
    const others = findsOf(ctx).filter(row => row.code !== find.code).flatMap(row => stretches(K.placesOf(row)).map(m => ({ ...m, look: 'note', words: nameOf(row.code, catalog).replace('Looks like l', 'L') })));
    const list = P.beds(rows, SPOT_ORDER.map(spot => [spot, spotOf(spot)]), marks => {
      find.marks = marks;
      show();
    }, [...others, ...find.marks.map(m => ({ ...m, look: 'hot' }))]);
    /** The marks in words, in the beds' order; two marks in the same part of a bed are one place in the walk's record. */
    const places = () => [...new Map(rows.flatMap(row => find.marks.filter(m => m.id === row.id).map(m => [row.id + m.parts, { row, words: m.parts.length === SPOT_ORDER.length ? 'All of ' + low(bed(row.id)) : `${bed(row.id)}, ${stretchOf(m.parts)}` }]))).values()];
    const kind = sampleKind(find.code), kept = sampleKeyOf(ctx, find.had, find.code);
    const settled = kept && (ctx.walk.samples[kept].testId || ctx.walk.samples[kept].answer);

    let busy = false;
    const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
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
    if (sample) sample.dataset.hook = 'walk-sample';
    const page = ctx.page({
      fill: true,
      see: [rows.length ? list : h('p.np-walk-note', 'Draw this house’s beds on the Map to say where.'), file],
      left: wet ? takeOut(ctx, find, name) : sample ? h('div.np-walk-wide.np-walk-two', photo, sample) : photo,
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
      ctx.key(!ready ? ASK.where.key : find.had ? 'Save' : n > 1 ? 'Add them' : 'Add it', !ready || busy);
    }
    show();

    ctx.onNext(async () => {
      if (busy) return;
      const id = find.had ? find.had.id || find.had.key : App.uid();
      const fresh = !wet && find.fresh && find.uri;
      const photoId = fresh ? 'walk-' + (find.had ? App.uid() : id) : '';
      hold(true);
      try {
        // The plan names a photo only once the planner has kept it.
        if (fresh && !(await App.keepThumb(photoId, find.uri))) return ctx.fail('Could not keep the picture on this phone. Try saving it again.');
        if (!file.isConnected) return;
        const at = stamp();
        const spots = rows.flatMap(row => SPOT_ORDER.filter(spot => find.marks.some(m => m.id === row.id && m.parts.includes(spot))).map(spot => ({ bedId: row.id, spot })));
        const fields = { id, code: find.code, places: spots, at };
        if (!wet) fields.severity = find.much || 'few';
        if (find.had?.note) fields.note = find.had.note;
        if (photoId) fields.photo = photoId;
        ctx.save(() => {
          const book = K.problem(ctx.book, ctx.house.id, ctx.day, fields);
          if (!kind || settled || find.sampled === Boolean(kept)) return book;
          return find.sampled ? K.sample(book, ctx.house.id, ctx.day, { find: id, kind, at }) : K.remove(book, ctx.house.id, ctx.day, 'samples', kept);
        }, name.replace('?', '') + (find.had ? ' changed' : ' added'), () => {
          ctx.session.find = null;
          ctx.returnTo('new');
        });
      } finally {
        if (file.isConnected) hold(false);
      }
    });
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
  Walk.kit.whereOf = whereOf;
  /** A find's name and photo on the crops in this house, for the pages that list it. */
  Walk.kit.standOver = standOver;
  Walk.kit.findName = (ctx, code) => nameOf(code, catalogOf(ctx)).replace('?', '');
  Walk.kit.findPicture = (ctx, code) => {
    const pic = code && entriesOf(catalogOf(ctx)).find(entry => entry.code === code)?.pic;
    return pic ? findPic(pic) : '';
  };

  // ── is it better? A page for each problem still open from an earlier walk ──
  const openKeyOf = item => item.walk + '|' + item.find;
  const openOf = ctx => K.openFinds(ctx.book, ctx.house.id, ctx.day);

  function openPage(ctx, key) {
    const item = openOf(ctx).find(row => openKeyOf(row) === key);
    if (!item) return ctx.next();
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

    const plate = h('p.np-walk-tag', { 'data-foot': true }, [ASK.open.found(shortDate(item.date)), sample ? ASK.open.lab(sample.days) : ASK.open.said[Walk.kit.labSaid(ctx, item)]].filter(Boolean).join('. '));
    const result = Walk.kit.labWaits(ctx, item) ? P.key('Lab result', () => ctx.go('lab:' + key), { look: 'white', big: true }) : null;
    if (result) result.dataset.hook = 'walk-lab';
    const bar = P.scale(ASK.open.word, codes.map((code, i) => [code, words[i]]), { chosen: picked, tint: 'heat', choose: code => {
      picked = code;
      show();
    } });
    const page = ctx.page({
      see: [h('img.np-walk-cover' + (photo ? '.np-walk-find' : ''), { src: photo || pictureSrc('pictures/walk-room.webp'), alt: own ? 'Your photo, ' + shortDate(item.date) : photo ? name : '' }), plate],
      bar,
      left: result,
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

  Walk.register('open', { stage: 2, show: ctx => openOf(ctx).map(openKeyOf), render: openPage });
  Walk.register('new', { stage: 2, render: newPage });
  Walk.register('group', { stage: 2, render: groupPage });
  Walk.register('more', { stage: 2, render: morePage });
  Walk.register('find', { stage: 2, render: findPage });
  Walk.register('much', { stage: 2, render: muchPage });
  Walk.register('where', { stage: 2, render: wherePage });
})(window);
