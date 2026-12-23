/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · problem pages: open finds, Anything new?, feeding leaves, groups, more, severity, places and samples (#1102, #1103). */
(function (root) {
  'use strict';
  const Walk = root.LRFWalkView;
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const F = root.LRFCore;
  const K = root.LRFWalkLog;
  const Thumbs = root.LRFThumbs;
  if (!Walk || !App || !UI || !F || !K) return;

  const { h, s } = UI;
  const {
    pictureSrc,
    stamp,
    cap,
    low,
    bed,
    cropKeyOf,
    tick,
    checkBadge,
    rowBtn
  } = Walk.kit;

  // Kept round 7 catalog (docs/design/water-and-steering/walk-round-7/problems.js + app.js L61 & L65).
  // Codes match F.PROBLEMS (flowerDrop saved as blossomDrop).
  const PROB = {
    A: {
      pests: {
        n: 'Pests',
        pics: [
          ['thrips', 'Thrips', 't-thrips'],
          ['aphids', 'Aphids', 't-aphids'],
          ['mites', 'Spider mites', 't-mites'],
          ['whitefly', 'Whitefly', 't-whitefly']
        ],
        more: [
          ['russetMites', 'Russet mites'],
          ['leafminers', 'Leaf miners'],
          ['caterpillars', 'Caterpillars']
        ]
      },
      leaves: {
        n: 'Leaves',
        pics: [
          ['septoria', 'Septoria', 't-sept'],
          ['bacterial', 'Bacterial spots', 't-bact'],
          ['leafMold', 'Leaf mold', 't-mold'],
          ['powderyMildew', 'Powdery mildew', 't-pm']
        ],
        more: [
          ['earlyBlight', 'Target spots (early blight)'],
          ['lateBlight', 'Late blight'],
          ['tswv', 'Bronze spots, spotted wilt'],
          ['edema', 'Blisters underneath'],
          ['leafRoll', 'Leaves rolling']
        ]
      },
      fruit: {
        n: 'Fruit and flowers',
        pics: [
          ['bactSpeck', 'Black specks', 't-speck'],
          ['bactSpot', 'Raised scabs', 't-spot'],
          ['ghostSpot', 'Ghost spots', 't-ghost'],
          ['cracking', 'Cracks', 't-crack'],
          ['blossomEndRot', 'End rot', 't-ber'],
          ['blossomDrop', 'Flowers dropping', 't-drop']
        ],
        more: [
          ['blotchy', 'Blotchy ripening'],
          ['catface', 'Catface'],
          ['sunscald', 'Sunscald'],
          ['grayMoldFruit', 'Gray mold on fruit'],
          ['zipper', 'Zipper scars'],
          ['puffy', 'Puffy fruit']
        ]
      },
      stems: {
        n: 'Stems and roots',
        pics: [
          ['grayMold', 'Gray mold canker', 't-graystem'],
          ['wilt', 'Wilting plants', 'r23-turgor-limp'],
          ['aerialRoots', 'Roots on stems', 't-roots'],
          ['bacterialCanker', 'Wilting on one side', 't-canker']
        ],
        more: [
          ['pith', 'Hollow or dark pith'],
          ['rootRot', 'Brown roots']
        ]
      },
      feed: {
        n: 'Feeding',
        secs: [
          ['Older leaves first', [
            ['nDef', 'Pale all over', 't-ndef'],
            ['pDef', 'Purple underneath', 't-pdef'],
            ['kDef', 'Scorched edges', 't-kdef'],
            ['yellowLower', 'Yellow between veins', 't-ylow']
          ]],
          ['Newest leaves first', [
            ['feDef', 'Green net on new leaves', 't-fedef'],
            ['bDef', 'Dying tip, thick leaves', 't-bdef']
          ]]
        ],
        more: [
          ['caDef', 'Tip burn on new leaves'],
          ['sDef', 'Whole plant pale'],
          ['mnDef', 'Speckled new leaves']
        ]
      }
    },
    B: {
      pests: {
        n: 'Pests',
        pics: [
          ['thrips', 'Thrips', 'p-thrips'],
          ['aphids', 'Aphids', 'p-aphids'],
          ['mites', 'Spider mites', 'c-mites'],
          ['broadMites', 'Broad mites', 'p-broad']
        ],
        more: [
          ['whitefly', 'Whitefly'],
          ['caterpillars', 'Caterpillars'],
          ['fungusGnats', 'Fungus gnats']
        ]
      },
      leaves: {
        n: 'Leaves',
        pics: [
          ['powderyMildew', 'Powdery mildew', 'c-pm'],
          ['downyMildew', 'Downy mildew', 'c-dm'],
          ['bactSpot', 'Pepper leaf spot', 'p-bact']
        ],
        more: [
          ['angularLeafSpot', 'Angular leaf spot'],
          ['tswv', 'Bronze spots, spotted wilt'],
          ['edema', 'Blisters underneath']
        ]
      },
      fruit: {
        n: 'Fruit and flowers',
        pics: [
          ['blossomEndRot', 'End rot', 'p-ber'],
          ['grayMoldFruit', 'Gray mold on fruit', 'c-gray'],
          ['crooked', 'Crooked or pinched', 'c-crooked'],
          ['fruitYellow', 'Young cukes yellowing', 'c-abort'],
          ['sunscald', 'Sunscald', 'p-sunscald']
        ],
        more: [
          ['cracking', 'Cracked peppers'],
          ['blossomDrop', 'Flowers dropping']
        ]
      },
      stems: {
        n: 'Stems and roots',
        pics: [
          ['wilt', 'Wilting plants', 'c-wilt'],
          ['grayMold', 'Gray mold on stems', 'c-stem']
        ],
        more: [
          ['gummyStem', 'Gummy stem blight'],
          ['rootRot', 'Brown roots']
        ]
      },
      feed: {
        n: 'Feeding',
        secs: [
          ['Older leaves first', [
            ['nDef', 'Pale all over', 'c-ndef'],
            ['kDef', 'Scorched edges', 'c-kdef'],
            ['yellowLower', 'Between veins · cukes', 'c-ylow', 'cucumber'],
            ['yellowLower', 'Between veins · peppers', 'p-mg', 'pepper']
          ]],
          ['Newest leaves first', [
            ['feDef', 'Green net on new leaves', 'c-fedef'],
            ['caDef', 'Hooked, burnt new leaves', 'c-cadef'],
            ['paleTop', 'Pale new leaves', 'p-pale']
          ]]
        ],
        more: [
          ['pDef', 'Dull, purplish leaves'],
          ['sDef', 'Whole plant pale']
        ]
      }
    }
  };

  const LONG = {
    bacterial: 'Bacterial spot or speck',
    bactSpeck: 'Bacterial speck',
    bactSpot: 'Bacterial spot',
    septoria: 'Septoria leaf spot',
    ghostSpot: 'Ghost spots',
    grayMold: 'Gray mold on stems',
    grayMoldFruit: 'Gray mold on fruit',
    cracking: 'Cracked fruit',
    crooked: 'Crooked or pinched cucumbers',
    fruitYellow: 'Young cucumbers yellowing',
    earlyBlight: 'Early blight',
    bacterialCanker: 'Bacterial canker?',
    unknown: 'Not named yet',
    nDef: 'Looks like low nitrogen',
    pDef: 'Looks like low phosphorus',
    kDef: 'Looks like low potassium',
    yellowLower: 'Looks like low magnesium',
    feDef: 'Looks like low iron',
    bDef: 'Looks like low boron',
    caDef: 'Looks like low calcium',
    sDef: 'Looks like low sulfur',
    mnDef: 'Looks like low manganese',
    paleTop: 'Pale new leaves'
  };

  const PDESC = {
    thrips: 'tiny thin yellow or brown insects; silver streaks and black specks on leaves and flowers',
    aphids: 'soft pear-shaped insects in clusters under leaves and on the tips, with white cast skins',
    mites: 'fine yellow speckling on the leaves, tiny mites underneath, webbing when it’s bad',
    broadMites: 'new leaves narrow, stiff, curled down and bronzed; the mites are too small to see',
    russetMites: 'lower stems and leaves going bronze and dry, working up the plant',
    whitefly: 'tiny white flies that lift off when you brush the top leaves; flat scales under the leaves',
    caterpillars: 'chewed leaves or holes in fruit, with dark droppings',
    leafminers: 'pale winding trails inside the leaves',
    fungusGnats: 'small dark flies over the slabs; larvae in the root zone',
    septoria: 'small round spots with gray-white centers and dark edges, lowest leaves first',
    bacterial: 'small dark greasy spots, often with a yellow halo, thickest at the leaf edge',
    bactSpeck: 'tiny black specks on green fruit, smaller than a pinhead',
    bactSpot: {
      A: 'raised rough scabs on green fruit, up to 1/4 in.',
      B: 'small dark greasy spots on pepper leaves and scabs on the fruit; spotted leaves yellow and drop'
    },
    earlyBlight: 'brown spots with rings like a target, yellow around them, lower leaves first',
    lateBlight: 'large greasy gray-green blotches that spread fast; white fuzz underneath on damp mornings',
    angularLeafSpot: 'small angular spots that look wet, dry tan and tear out',
    leafMold: 'pale yellow patches on top of the leaf, olive-green velvet underneath',
    powderyMildew: 'white powdery spots on top of the leaves',
    downyMildew: 'angular yellow patches boxed in by the veins, gray-purple fuzz underneath',
    yellowLower: 'yellow between green veins on the older leaves; the edges stay green longest',
    paleTop: 'new leaves pale all over, veins too',
    tswv: 'bronze or dark spots on young leaves, rings on the fruit; thrips spread it',
    edema: 'small blisters or corky bumps under the leaves',
    leafRoll: 'leaves rolling up lengthwise',
    cracking: 'cracks running from the stem, or rings around it',
    blossomEndRot: 'a dark, dry, sunken patch at the blossom end',
    ghostSpot: 'pale rings on green fruit, a tiny dark dot in the middle',
    grayMoldFruit: 'soft rot with gray fuzz, often starting at the old flower',
    catface: 'scarred, misshapen fruit bottoms',
    blotchy: 'patches that stay green or yellow as the fruit ripens, often the shoulders',
    sunscald: 'a pale, papery patch on the side that faced the sun',
    zipper: 'a thin brown scar running down the side of the fruit',
    puffy: 'light, angular fruit, hollow inside',
    blossomDrop: 'flowers yellowing and falling before the fruit sets',
    crooked: 'curved cucumbers, or narrow pinched ends',
    fruitYellow: 'small cucumbers turning yellow and shrivelling',
    grayMold: 'a tan canker at a pruning wound or leaf scar, gray-brown fuzz on it',
    wilt: 'one plant or a few wilting while the rest stand firm',
    aerialRoots: 'bumps or short white roots on the stems',
    bacterialCanker: 'leaflets wilting and browning on one side of the plant, light streaks down the stem',
    pith: 'stem hollow or brown inside, often with roots on the stem',
    rootRot: 'roots brown and soft instead of white',
    gummyStem: 'tan stem lesions that ooze amber drops',
    unknown: 'photos go to Scout with where and how much',
    nDef: 'the oldest leaves pale all over, veins too, and it moves up the plant',
    pDef: 'dull dark leaves with purple undersides and veins, growth slow',
    kDef: 'the edges of older leaves yellow, then scorch brown; the center and veins stay green',
    feDef: 'the newest leaves yellow between the veins, every vein green, like a fine net',
    bDef: 'the growing tip stunted or dying, young leaves thick, small and misshapen, stems brittle',
    caDef: 'the newest leaves cup and hook, their edges burn; on fruit it shows as end rot',
    sDef: 'the whole plant pale, newest leaves as much as the oldest',
    mnDef: 'a faint mottle between the veins of the newer leaves'
  };

  const CK = {
    septoria: 'Black dots in the gray centers, under a hand lens.',
    bacterial: 'A green fruit nearby tells speck from spot.',
    bactSpeck: 'Tiny and flat. Raised scabs would be spot.',
    bactSpot: {
      A: 'Raised and rough. Flat specks would be speck.',
      B: 'Spotted leaves yellow and fall.'
    },
    leafMold: 'Turn it over: olive-green velvet underneath.',
    powderyMildew: {
      A: 'White powder that rubs off.',
      B: 'White powder that rubs off. Boxed in by veins would be downy.'
    },
    downyMildew: 'Turn it over early: gray-purple fuzz.',
    grayMold: 'Look at every pruning wound near it.',
    ghostSpot: 'Flat rings on sound fruit. Look for cankers nearby.',
    grayMoldFruit: 'Gray fuzz, not white.',
    earlyBlight: 'Rings inside each spot.',
    lateBlight: 'It spreads in days. Call it in today.',
    nDef: 'Veins pale too. Look at the injector and the tank first.',
    pDef: 'Cold roots can bring it on.',
    kDef: 'Edges first. Magnesium starts between the veins.',
    yellowLower: 'Between the veins first. Potassium starts at the edges.',
    feDef: 'Look at the pH before adding iron.',
    bDef: 'Calcium looks nearly the same. Only a tissue test tells.',
    caDef: {
      A: 'Look for end rot on the fruit.',
      B: 'Newest leaves only. End rot is the same shortage.'
    },
    sDef: 'Newest leaves pale too. Nitrogen starts on the oldest.',
    paleTop: 'Veins pale too. Iron would keep them green.',
    blossomEndRot: 'Dry, no fuzz. Fuzz would be gray mold.',
    bacterialCanker: 'Cut the stem low: a yellow-brown streak. Only a lab can say.',
    wilt: 'Look at the stem base and roots before you water.'
  };

  const WET = { leak: 'Leak', drySpot: 'Dry spot', puddle: 'Puddle' };
  const FEED = new Set(['nDef', 'pDef', 'kDef', 'yellowLower', 'feDef', 'bDef', 'caDef', 'sDef', 'mnDef', 'paleTop']);
  const LAB_DISEASE = new Set(['bacterialCanker', 'bacterial', 'unknown']);
  const PLACE = { door: 'by the door', middle: 'in the middle', back: 'at the back' };
  const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const OPEN_ANSWERS = [
    ['gone', 'Gone'],
    ['better', 'Better'],
    ['same', 'Same'],
    ['worse', 'Worse']
  ];
  const MUCH = [
    ['few', 'A few plants', 2],
    ['patches', 'Patches', 7],
    ['widespread', 'Most of it', 17]
  ];
  const DOTS_ORDER = [
    [2, 1], [2, 2], [3, 1], [3, 2], [2, 0], [1, 2], [1, 1], [3, 3],
    [2, 3], [4, 2], [1, 0], [0, 1], [4, 1], [5, 3], [0, 2], [5, 1],
    [3, 0], [4, 3], [5, 0], [0, 3], [1, 3], [4, 0], [5, 2], [0, 0]
  ];
  const CAT_PICS = {
    A: { pests: 't-thrips', leaves: 't-sept', feed: 't-kdef', fruit: 't-crack', stems: 't-graystem' },
    B: { pests: 'c-mites', leaves: 'c-pm', feed: 'c-kdef', fruit: 'c-crooked', stems: 'c-stem' }
  };
  const CATS = [
    ['pests', 'Pests'],
    ['leaves', 'Leaves'],
    ['feed', 'Feeding'],
    ['fruit', 'Fruit and flowers'],
    ['stems', 'Stems and roots'],
    ['water', 'Drip and water']
  ];
  const GROUP_KEYS = ['pests', 'leaves', 'feed', 'fruit', 'stems'];

  function sampleSpecOf(code) {
    if (FEED.has(code)) return { kind: 'tissue', label: 'Tissue sample taken' };
    if (LAB_DISEASE.has(code)) return { kind: 'disease', label: 'Sent to a lab' };
    return null;
  }

  function shortDate(isoDay) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDay || ''));
    if (!m) return String(isoDay || '');
    return MONTHS[Number(m[2]) - 1] + ' ' + Number(m[3]);
  }

  function whereWords(places) {
    const byBed = new Map();
    for (const p of places || []) {
      if (!p || !p.bedId) continue;
      if (!byBed.has(p.bedId)) byBed.set(p.bedId, []);
      if (p.spot && !byBed.get(p.bedId).includes(p.spot)) byBed.get(p.bedId).push(p.spot);
    }
    const parts = [];
    for (const [bedId, spots] of byBed) {
      const bedWord = low(bed(bedId));
      if (!spots.length) {
        parts.push(bedWord);
      } else if (spots.length >= 3) {
        parts.push(bedWord + ', all along');
      } else {
        parts.push(bedWord + ', ' + spots.map(sp => PLACE[sp] || sp).join(' and '));
      }
    }
    return parts.join('; ');
  }

  function openKeyOf(item) {
    return item.walk + '|' + item.find;
  }

  function findPic(name) {
    if (!name) return '';
    if (name.startsWith('r23-')) return pictureSrc('pictures/' + name + '.webp');
    return pictureSrc('pictures/find-' + name + '.webp');
  }

  function valOf(x, family) {
    if (x && typeof x === 'object') return x[family] ?? x.A ?? x.B ?? '';
    return x || '';
  }

  function dotsSvg(count) {
    const active = new Set(DOTS_ORDER.slice(0, count).map(pair => pair[0] + ',' + pair[1]));
    const circles = [];
    for (let i = 0; i < 24; i++) {
      const x = i % 6;
      const y = Math.floor(i / 6);
      circles.push(s('circle', {
        cx: 10 + x * 20,
        cy: 10 + y * 20,
        r: 7.2,
        fill: active.has(x + ',' + y) ? '#a8650f' : '#bcd3c1'
      }));
    }
    return s('svg.w-gx', {
      viewBox: '0 0 120 80',
      preserveAspectRatio: 'xMidYMid meet',
      'aria-hidden': 'true'
    }, ...circles);
  }

  function cropPresence(eng, gardenId, day) {
    const occs = F.units(eng, gardenId, day).climate.occupants;
    let wTom = 0;
    let wCuke = 0;
    let wPep = 0;
    for (const occ of occs) {
      const key = cropKeyOf(eng, occ);
      const w = occ.weight > 0 ? occ.weight : 1;
      if (key === 'tomato' || key === 'cherry') wTom += w;
      else if (key === 'cucumber') wCuke += w;
      else if (key === 'pepper') wPep += w;
    }
    const hasTom = wTom > 0;
    const hasCuke = wCuke > 0;
    const hasPep = wPep > 0;
    const hasB = hasCuke || hasPep;
    const present = new Set();
    if (hasTom) present.add('tomato');
    if (hasCuke) present.add('cucumber');
    if (hasPep) present.add('pepper');
    const families = hasTom && hasB
      ? (wTom >= wCuke + wPep ? ['A', 'B'] : ['B', 'A'])
      : hasB ? ['B'] : ['A'];
    return { hasTom, hasCuke, hasPep, hasB, present, families, primary: families[0] };
  }

  function houseCatalog(ctx) {
    const pres = cropPresence(ctx.engine, ctx.house.id, ctx.day);
    const { present, families, primary, hasCuke, hasPep } = pres;

    function allowed(code, onlyCrop) {
      if (onlyCrop && !present.has(onlyCrop)) return false;
      const spec = F.PROBLEMS[code];
      if (!spec) return false;
      if (!spec.crops || !spec.crops.length) return true;
      if (!present.size) return false;
      return spec.crops.some(c => present.has(c));
    }

    const seenPicCodes = new Set();
    const seenMoreCodes = new Set();
    const groups = {};

    function filterTile(entry) {
      const [code, label, pic, onlyCrop] = entry;
      if (!allowed(code, onlyCrop)) return null;
      const cleanLabel = code === 'yellowLower' && onlyCrop && !(hasCuke && hasPep)
        ? 'Yellow between veins'
        : label;
      return [code, cleanLabel, pic];
    }

    // Pass 1: picture tiles across all groups, primary family first, one tile per code
    // (with the single drawn exception: cucumber + pepper yellowLower in B).
    for (const g of GROUP_KEYS) {
      if (g === 'feed') {
        groups.feed = { n: 'Feeding', secs: [['Older leaves first', []], ['Newest leaves first', []]], pics: [], more: [] };
        for (const fam of families) {
          const src = PROB[fam].feed;
          for (let si = 0; si < 2; si++) {
            const addedYellowB = new Set();
            for (const entry of src.secs[si][1]) {
              const item = filterTile(entry);
              if (!item) continue;
              const code = item[0];
              const dualYellow = fam === 'B' && code === 'yellowLower' && hasCuke && hasPep && !seenPicCodes.has('yellowLower');
              if (dualYellow) {
                groups.feed.secs[si][1].push(item);
                addedYellowB.add('yellowLower');
                continue;
              }
              if (seenPicCodes.has(code)) continue;
              seenPicCodes.add(code);
              groups.feed.secs[si][1].push(item);
            }
            for (const code of addedYellowB) seenPicCodes.add(code);
          }
        }
        groups.feed.pics = groups.feed.secs.flatMap(sec => sec[1]);
      } else {
        groups[g] = { n: PROB[primary][g].n, pics: [], more: [] };
        for (const fam of families) {
          for (const entry of PROB[fam][g].pics) {
            const item = filterTile(entry);
            if (!item) continue;
            if (seenPicCodes.has(item[0])) continue;
            seenPicCodes.add(item[0]);
            groups[g].pics.push(item);
          }
        }
      }
    }

    // Pass 2: "Something else" words per group (never duplicating a picture tile or another more entry).
    for (const g of GROUP_KEYS) {
      for (const fam of families) {
        for (const entry of PROB[fam][g].more) {
          const [code, label] = entry;
          if (!allowed(code)) continue;
          if (seenPicCodes.has(code) || seenMoreCodes.has(code)) continue;
          seenMoreCodes.add(code);
          groups[g].more.push([code, label]);
        }
      }
    }

    return { ...pres, groups };
  }

  function everyEntry(catalog) {
    return GROUP_KEYS.flatMap(g => [...catalog.groups[g].pics, ...catalog.groups[g].more]);
  }

  function longName(code, catalog) {
    if (WET[code]) return WET[code];
    if (LONG[code]) return LONG[code];
    const hit = everyEntry(catalog).find(p => p[0] === code);
    if (hit) return hit[1];
    return F.PROBLEMS[code]?.label || code;
  }

  function picOf(code, catalog) {
    const hit = everyEntry(catalog).find(p => p[0] === code && p[2]);
    if (hit) return hit[2];
    for (const fam of catalog.families) {
      for (const g of GROUP_KEYS) {
        const list = PROB[fam][g].secs ? PROB[fam][g].secs.flatMap(sec => sec[1]) : PROB[fam][g].pics;
        const found = list.find(p => p[0] === code && p[2]);
        if (found) return found[2];
      }
    }
    return '';
  }

  function descOf(code, family) {
    const raw = valOf(PDESC[code], family);
    if (!raw) return '';
    return cap(String(raw).split(';')[0]) + '.';
  }

  function fullDescOf(code, family) {
    const raw = valOf(PDESC[code], family);
    if (!raw) return '';
    return cap(String(raw)) + '.';
  }

  function checkOf(code, family) {
    return valOf(CK[code], family);
  }

  function groupOf(code, catalog) {
    if (WET[code]) return 'water';
    for (const g of GROUP_KEYS) {
      const G = catalog.groups[g];
      if (G.pics.some(p => p[0] === code) || G.more.some(p => p[0] === code)) return g;
    }
    for (const fam of ['A', 'B']) {
      for (const g of GROUP_KEYS) {
        const G = PROB[fam][g];
        const all = [...(G.secs ? G.secs.flatMap(sec => sec[1]) : G.pics), ...G.more];
        if (all.some(p => p[0] === code)) return g;
      }
    }
    return 'unknown';
  }

  function todayProblems(ctx) {
    return Object.entries(ctx.walk?.problems || {})
      .filter(([, row]) => row && typeof row === 'object' && row.code)
      .map(([key, row]) => ({ key, ...row }));
  }

  function todayLeaks(ctx) {
    return Object.values(ctx.walk?.leaks || {}).filter(row => row && row.result === 'found');
  }

  function houseBeds(ctx) {
    const beds = (ctx.engine.plan.beds || []).filter(b => b.gardenId === ctx.house.id && b.active !== false);
    const occs = F.units(ctx.engine, ctx.house.id, ctx.day).climate.occupants;
    return beds.map(b => {
      const matched = ctx.house.crops
        .filter(c => c.occupants.some(o => o.bedId === b.id))
        .map(c => c.short);
      let sub = matched.join(', ');
      if (!sub) {
        const names = [...new Set(occs.filter(o => o.bedId === b.id).map(o => ctx.engine.crop(o.cropId)?.name).filter(Boolean))];
        sub = names.join(', ');
      }
      return { id: b.id, label: bed(b.id), sub };
    });
  }

  function openFind(ctx, code, tilePic) {
    if (code === 'leak') {
      ctx.session.leakDraft = {
        from: 'new',
        returnTo: 'new',
        row: null,
        zoneId: null,
        bedId: null,
        spot: null,
        kind: null,
        uri: null
      };
      ctx.go('lwhere');
      return;
    }
    const catalog = houseCatalog(ctx);
    const existing = todayProblems(ctx).find(p => p.code === code) || null;
    const places = existing ? K.placesOf(existing).filter(p => p.spot) : [];
    const photoId = existing?.photo || existing?.photos?.[0] || null;
    const existingSample = existing
      ? (ctx.walk?.samples?.[existing.key] || (existing.id ? ctx.walk?.samples?.[existing.id] : null) || null)
      : null;
    ctx.session.findDraft = {
      existingKey: existing ? existing.key : null,
      existingId: existing ? (existing.id || existing.key) : null,
      code,
      pic: tilePic || picOf(code, catalog),
      much: existing?.severity || null,
      places,
      note: existing?.note || '',
      photoId,
      uri: photoId && Thumbs ? Thumbs.get(photoId) : null,
      photoChanged: false,
      sampleTaken: Boolean(existingSample),
      hadSample: Boolean(existingSample)
    };
    ctx.go(WET[code] ? 'where' : 'find');
  }

  function newPage(ctx) {
    const catalog = houseCatalog(ctx);
    const found = todayProblems(ctx);
    const leaks = todayLeaks(ctx);
    const any = found.length > 0 || leaks.length > 0;
    const coverPics = CAT_PICS[catalog.primary];

    function countFor(g) {
      if (g === 'water') {
        return leaks.length + found.filter(f => f.code === 'drySpot' || f.code === 'puddle').length;
      }
      return found.filter(f => groupOf(f.code, catalog) === g).length;
    }

    const summaryNames = [
      ...leaks.map(() => 'leak'),
      ...found.map(f => low(longName(f.code, catalog)).replace(/^looks like /, ''))
    ];
    const note = any ? cap(summaryNames.join(', ')) : 'Press where you see it.';

    const tiles = CATS.map(([g, label]) => {
      const pic = g === 'water' ? 'r23-leak-emitter' : coverPics[g];
      const count = countFor(g);
      return h('button.w-t', {
        type: 'button',
        dataset: { group: g },
        onclick: () => ctx.go(g === 'feed' ? 'feedw' : 'group:' + g)
      },
      h('img', { src: findPic(pic), alt: '' }),
      h('b', label),
      count > 0 && h('i.w-n', String(count)));
    });

    ctx.page({
      stage: 2,
      title: 'Anything new?',
      note,
      body: h('div.w-tiles', ...tiles),
      key: any ? 'Next' : 'Nothing new'
    });

    ctx.onNext(() => {
      if (!any && !ctx.walk?.steps?.look) {
        ctx.save(() => K.step(ctx.book, ctx.house.id, ctx.day, 'look', { n: 1, at: stamp() }), 'Nothing new', () => ctx.next());
        return;
      }
      ctx.next();
    });
  }

  function feedWherePage(ctx) {
    const catalog = houseCatalog(ctx);
    const olderPic = catalog.primary === 'A'
      ? 't-ylow'
      : catalog.hasCuke ? 'c-ylow' : 'p-mg';
    const newerPic = catalog.primary === 'A'
      ? 't-fedef'
      : catalog.hasCuke ? 'c-fedef' : 'p-pale';

    const rows = [
      rowBtn({
        pic: findPic(olderPic),
        title: 'The older leaves',
        sub: 'Low on the plant',
        pressed: false,
        attrs: { dataset: { feedSide: '0' } },
        onclick: () => ctx.go('group:feed0')
      }),
      rowBtn({
        pic: findPic(newerPic),
        title: 'The newest leaves',
        sub: 'At the top',
        pressed: false,
        attrs: { dataset: { feedSide: '1' } },
        onclick: () => ctx.go('group:feed1')
      })
    ];

    ctx.page({
      stage: 2,
      title: 'Which leaves show it first?',
      note: 'Where it starts tells you most.',
      body: h('div.w-rows', ...rows),
      key: 'Choose one',
      off: true
    });
  }

  function groupPage(ctx, arg) {
    const g = String(arg || '');
    const catalog = houseCatalog(ctx);
    const isFeed = g.startsWith('feed');
    const isWater = g === 'water';
    const feedIdx = isFeed ? Number(g.slice(4)) : 0;
    const G = isWater ? null : catalog.groups[isFeed ? 'feed' : g];
    if (!isWater && !G) return ctx.returnTo('new');

    const found = todayProblems(ctx);
    const leaks = todayLeaks(ctx);
    const hasCode = code => (code === 'leak' ? leaks.length > 0 : found.some(f => f.code === code));

    // Bag drainage (#1176) stays out of Drip and water until #1176 has merged.
    const items = isWater
      ? [['leak', 'Leak', 'r23-leak-fitting'], ['drySpot', 'Dry spot', 's-spot'], ['puddle', 'Puddle', 'puddle']]
      : isFeed
        ? G.secs[feedIdx][1]
        : G.pics;

    const hasMore = !isWater && G.more.length > 0;
    const odd = items.length % 2 === 1;

    const tiles = items.map(([code, label, pic]) => h('button.w-t', {
      type: 'button',
      dataset: { code },
      'aria-pressed': String(hasCode(code)),
      onclick: () => openFind(ctx, code, pic)
    },
    h('img', { src: findPic(pic), alt: '' }),
    h('b', label),
    checkBadge()));

    if (hasMore && odd) {
      tiles.push(h('button.w-t.w-p', {
        type: 'button',
        dataset: { hook: 'walk-more', more: '' },
        onclick: () => ctx.go('more:' + g)
      }, h('b', 'Something else')));
    }

    const extra = hasMore && !odd
      ? h('button', {
        type: 'button',
        dataset: { hook: 'walk-more', more: '' },
        onclick: () => ctx.go('more:' + g)
      }, 'Something else')
      : null;

    const title = isWater
      ? 'Drip and water'
      : G.n + (isFeed ? (feedIdx === 0 ? ', older leaves' : ', newest leaves') : '');

    ctx.page({
      stage: 2,
      title,
      note: 'Press the one you see.',
      body: h('div.w-tiles', ...tiles),
      extra,
      key: 'Choose one',
      off: true
    });
  }

  function morePage(ctx, arg) {
    const g = String(arg || '');
    const catalog = houseCatalog(ctx);
    const isFeed = g.startsWith('feed');
    const G = catalog.groups[isFeed ? 'feed' : g];
    if (!G) return ctx.returnTo('new');

    const words = G.more.map(([code, label]) => h('button', {
      type: 'button',
      dataset: { code },
      onclick: () => openFind(ctx, code, '')
    }, label));

    ctx.page({
      stage: 2,
      title: 'Something else',
      note: G.n,
      body: h('div.w-words', ...words),
      key: 'Choose one',
      off: true
    });
  }

  function findPage(ctx) {
    const draft = ctx.session.findDraft;
    if (!draft || !draft.code) return ctx.returnTo('new');
    const catalog = houseCatalog(ctx);
    const title = longName(draft.code, catalog);
    const note = descOf(draft.code, catalog.primary);
    const chk = checkOf(draft.code, catalog.primary);
    const src = findPic(draft.pic);

    const stage = src
      ? h('div.w-stage', h('img', { src, alt: '' }))
      : h('div.w-stage', h('b.w-nop', title));
    const chkEl = chk ? h('p.w-cap.w-chk', h('span', h('b', 'Check'), ' ', chk)) : null;

    const muchBtns = MUCH.map(([code, label, dots]) => {
      const btn = h('button', {
        type: 'button',
        dataset: { severity: code },
        'aria-pressed': String(draft.much === code),
        onclick: () => {
          draft.much = code;
          for (const other of muchBtns) {
            other.setAttribute('aria-pressed', String(other === btn));
          }
          ctx.key('Next', false);
        }
      }, dotsSvg(dots), label);
      return btn;
    });
    const muchEl = h('div.w-an.w-n3.w-much', ...muchBtns);

    const removeBtn = draft.existingKey
      ? h('button', {
        type: 'button',
        dataset: { hook: 'walk-remove' },
        onclick: () => {
          ctx.save(
            () => {
              let nextBook = K.remove(ctx.book, ctx.house.id, ctx.day, 'problems', draft.existingKey);
              const sampleKey = ctx.walk?.samples?.[draft.existingKey]
                ? draft.existingKey
                : (draft.existingId && ctx.walk?.samples?.[draft.existingId] ? draft.existingId : null);
              if (sampleKey) {
                nextBook = K.remove(nextBook, ctx.house.id, ctx.day, 'samples', sampleKey);
              }
              return nextBook;
            },
            title + ' removed',
            () => {
              ctx.session.findDraft = null;
              ctx.returnTo('new');
            }
          );
        }
      }, 'Take it out')
      : null;

    ctx.page({
      stage: 2,
      title,
      note,
      body: [stage, chkEl, muchEl].filter(Boolean),
      extra: removeBtn,
      key: draft.much ? 'Next' : 'A few plants'
    });

    ctx.onNext(() => {
      if (!draft.much) draft.much = 'few';
      ctx.go('where');
    });
  }

  function wherePage(ctx) {
    const draft = ctx.session.findDraft;
    if (!draft || !draft.code) return ctx.returnTo('new');
    const catalog = houseCatalog(ctx);
    const title = longName(draft.code, catalog);
    const isWet = Boolean(WET[draft.code]);
    const sampleSpec = !isWet ? sampleSpecOf(draft.code) : null;
    const canSample = Boolean(sampleSpec && typeof K.sample === 'function');
    const beds = houseBeds(ctx);
    const bedOrder = new Map(beds.map((b, i) => [b.id, i]));
    const submitLabel = draft.existingKey ? 'Save' : 'Add it';

    const fileInput = !isWet && draft.code !== 'unknown'
      ? h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true })
      : null;
    let photoBusy = false;
    let saving = false;

    const hasSpot = (bedId, spot) => draft.places.some(p => p.bedId === bedId && p.spot === spot);
    const syncKey = () => {
      const ready = draft.places.length > 0 && beds.length > 0 && !photoBusy && !saving;
      ctx.key(draft.places.length ? submitLabel : 'Press a spot', !ready);
    };

    const grid = h('div.w-grid', { style: { '--n': String(Math.max(1, beds.length)) } },
      h('b'), h('b', 'Door'), h('b', 'Middle'), h('b', 'Back'));

    for (const b of beds) {
      grid.append(h('span', b.label, b.sub && h('small', b.sub)));
      for (const spot of K.SPOTS) {
        const cell = h('button', {
          type: 'button',
          dataset: { bed: b.id, spot },
          'aria-pressed': String(hasSpot(b.id, spot)),
          'aria-label': [b.label, b.sub, spot].filter(Boolean).join(', '),
          onclick: () => {
            const idx = draft.places.findIndex(p => p.bedId === b.id && p.spot === spot);
            if (idx < 0) draft.places.push({ bedId: b.id, spot });
            else draft.places.splice(idx, 1);
            draft.places.sort((a, c) =>
              (bedOrder.get(a.bedId) ?? 999) - (bedOrder.get(c.bedId) ?? 999) ||
              K.SPOTS.indexOf(a.spot) - K.SPOTS.indexOf(c.spot));
            cell.setAttribute('aria-pressed', String(idx < 0));
            syncKey();
          }
        }, tick());
        grid.append(cell);
      }
    }

    const extra = [];
    let photoBtn = null;
    if (!isWet && fileInput) {
      const hasPhoto = Boolean(draft.uri || draft.photoId);
      photoBtn = h('button', {
        type: 'button',
        dataset: { hook: 'walk-photo', photo: '' },
        'aria-pressed': String(hasPhoto),
        onclick: () => fileInput.click()
      }, hasPhoto ? 'Photo added' : 'Add a photo');
      extra.push(photoBtn);

      fileInput.onchange = async () => {
        const file = fileInput.files[0];
        if (!file) return;
        fileInput.value = '';
        photoBusy = true;
        photoBtn.disabled = true;
        syncKey();
        try {
          const uri = await Thumbs.make(file);
          if (!fileInput.isConnected) return;
          draft.uri = uri;
          draft.photoChanged = true;
          photoBtn.textContent = 'Photo added';
          photoBtn.setAttribute('aria-pressed', 'true');
          ctx.clearError();
        } catch {
          if (fileInput.isConnected) ctx.fail('That picture could not be read. Take another photo.');
        } finally {
          photoBusy = false;
          if (fileInput.isConnected) {
            photoBtn.disabled = false;
            syncKey();
          }
        }
      };
    } else if (isWet && draft.existingKey) {
      extra.push(h('button', {
        type: 'button',
        dataset: { hook: 'walk-remove' },
        onclick: () => {
          ctx.save(
            () => K.remove(ctx.book, ctx.house.id, ctx.day, 'problems', draft.existingKey),
            title + ' removed',
            () => {
              ctx.session.findDraft = null;
              ctx.returnTo('new');
            }
          );
        }
      }, 'Take it out'));
    }

    if (canSample) {
      const sampleBtn = h('button', {
        type: 'button',
        dataset: { hook: 'walk-sample', opt: '', sampleKind: sampleSpec.kind },
        'aria-pressed': String(Boolean(draft.sampleTaken)),
        onclick: () => {
          draft.sampleTaken = !draft.sampleTaken;
          sampleBtn.setAttribute('aria-pressed', String(draft.sampleTaken));
        }
      }, sampleSpec.label);
      extra.push(sampleBtn);
    }

    ctx.page({
      stage: 2,
      title: 'Where is it?',
      note: title + '. Press every spot.',
      body: beds.length ? [grid, fileInput].filter(Boolean) : h('p.w-note', 'Add beds to this house on the Map first.'),
      extra,
      key: draft.places.length ? submitLabel : 'Press a spot',
      off: !draft.places.length || !beds.length
    });

    ctx.onNext(async () => {
      if (saving || photoBusy || !draft.places.length) return;
      saving = true;
      const id = draft.existingId || App.uid();
      const newPhoto = Boolean(!isWet && draft.photoChanged && draft.uri);
      const photoId = newPhoto ? (draft.existingKey ? 'walk-' + App.uid() : 'walk-' + id) : '';
      const controls = [...ctx.dialog.querySelectorAll('.w-pg button:enabled')];
      try {
        if (newPhoto) {
          for (const b of controls) b.disabled = true;
          const stored = await App.keepThumb(photoId, draft.uri);
          if (fileInput && !fileInput.isConnected) return;
          if (!stored) {
            ctx.fail('Could not keep the picture on this phone. Try saving it again.');
            return;
          }
        }
        const at = stamp();
        const fields = {
          id,
          code: draft.code,
          places: draft.places.map(p => ({ bedId: p.bedId, spot: p.spot })),
          at
        };
        if (!isWet) fields.severity = draft.much || 'few';
        if (draft.note) fields.note = draft.note;
        if (newPhoto) fields.photo = photoId;
        const label = draft.existingKey ? title + ' updated' : title + ' added';
        ctx.save(() => {
          let nextBook = K.problem(ctx.book, ctx.house.id, ctx.day, fields);
          if (canSample) {
            if (draft.sampleTaken) {
              nextBook = K.sample(nextBook, ctx.house.id, ctx.day, {
                find: id,
                kind: sampleSpec.kind,
                takenOn: ctx.day,
                at
              });
            } else if (draft.hadSample) {
              const sampleKey = ctx.walk?.samples?.[draft.existingKey]
                ? draft.existingKey
                : (ctx.walk?.samples?.[id] ? id : null);
              if (sampleKey) {
                nextBook = K.remove(nextBook, ctx.house.id, ctx.day, 'samples', sampleKey);
              }
            }
          }
          return nextBook;
        }, label, () => {
          ctx.session.findDraft = null;
          ctx.returnTo('new');
        });
      } catch (ex) {
        ctx.fail(ex.message);
      } finally {
        saving = false;
        for (const b of controls) {
          if (b.isConnected) b.disabled = false;
        }
        if (grid.isConnected) syncKey();
      }
    });
  }

  function openShow(ctx) {
    if (typeof K.openFinds !== 'function') return [];
    return K.openFinds(ctx.book, ctx.house.id, ctx.day).map(openKeyOf);
  }

  function todayAnswerFor(ctx, item) {
    return Object.values(ctx.walk?.answers || {})
      .find(row => row && row.walk === item.walk && row.find === item.find)?.answer || null;
  }

  function openSampleFor(ctx, item) {
    if (typeof K.openSamples !== 'function') return null;
    return K.openSamples(ctx.book, ctx.day, ctx.house.id)
      .find(row => row && row.walk === item.walk && row.find === item.find) || null;
  }

  function openPage(ctx, arg) {
    if (typeof K.openFinds !== 'function') return ctx.next();
    const target = String(arg || '');
    const item = K.openFinds(ctx.book, ctx.house.id, ctx.day).find(row => openKeyOf(row) === target);
    if (!item) return ctx.next();

    const catalog = houseCatalog(ctx);
    const title = longName(item.code, catalog);
    const whereText = whereWords(item.places);
    const waitSample = openSampleFor(ctx, item);
    const waitText = waitSample
      ? (waitSample.days === 0 ? 'Sent today' : waitSample.days === 1 ? '1 day at the lab' : waitSample.days + ' days at the lab')
      : '';
    const note = waitText
      ? (whereText ? 'Is it better? ' + cap(whereText) + '. ' + waitText + '.' : 'Is it better? ' + waitText + '.')
      : (whereText ? 'Is it better? ' + cap(whereText) + ', ' + shortDate(item.date) + '.' : 'Is it better? Found ' + shortDate(item.date) + '.');

    const userPhotoId = item.row?.photo || item.row?.photos?.[0] || '';
    const userUri = userPhotoId && Thumbs ? Thumbs.get(userPhotoId) : '';
    const imgSrc = userUri || findPic(picOf(item.code, catalog));
    const stage = imgSrc
      ? h('div.w-stage', h('img', { src: imgSrc, alt: userUri ? 'Photo from ' + shortDate(item.date) : '' }))
      : h('div.w-stage', h('b.w-nop', title));

    const capText = fullDescOf(item.code, catalog.primary);
    const capEl = capText ? h('p.w-cap', h('span', capText)) : null;

    const savedAns = todayAnswerFor(ctx, item);
    let picked = savedAns;
    const ansBtns = OPEN_ANSWERS.map(([code, label]) => {
      const btn = h('button', {
        type: 'button',
        dataset: { answer: code },
        'aria-pressed': String(picked === code),
        onclick: () => {
          picked = code;
          for (const other of ansBtns) {
            other.setAttribute('aria-pressed', String(other === btn));
          }
          ctx.key('Next', false);
        }
      }, label);
      return btn;
    });
    const ansEl = h('div.w-an.w-n4', ...ansBtns);

    // "The lab result is back" belongs to #1184; leave extra empty until then.
    ctx.page({
      stage: 2,
      title,
      note,
      body: [stage, capEl, ansEl].filter(Boolean),
      key: picked ? 'Next' : 'Choose one',
      off: !picked
    });

    ctx.onNext(() => {
      if (!picked) return;
      if (picked === savedAns) return ctx.next();
      if (typeof K.answer !== 'function') return ctx.next();
      const ansLabel = OPEN_ANSWERS.find(([c]) => c === picked)?.[1] || picked;
      ctx.save(
        () => K.answer(ctx.book, ctx.house.id, ctx.day, {
          walk: item.walk,
          find: item.find,
          answer: picked,
          at: stamp()
        }),
        title + ': ' + low(ansLabel),
        () => ctx.next()
      );
    });
  }

  Walk.register('open', { stage: 2, show: openShow, render: openPage });
  Walk.register('new', { stage: 2, show: () => true, render: newPage });
  Walk.register('feedw', { stage: 2, render: feedWherePage });
  Walk.register('group', { stage: 2, render: groupPage });
  Walk.register('more', { stage: 2, render: morePage });
  Walk.register('find', { stage: 2, render: findPage });
  Walk.register('where', { stage: 2, render: wherePage });
})(window);
