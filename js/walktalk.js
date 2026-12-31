/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The farm walk by voice: what Scout asks on each of its pages, and what an answer to that page means (#1217). Only words. The pages are
 * drawn and saved where they always were, and js/walkvoice.js presses their own keys with what is heard here.
 *   - only words that fit the open question count: anything else is null, and is asked again. It never guesses
 *   - every answer is said back in the next breath, as short as it was given
 *   - what she says is a list of whole sentences. A sentence of her own is the same words every time, so it can be recorded once and said with
 *     no signal (stock() lists them all); one that holds a bed, a figure or a name of the grower's is { own: '…' }, and is made on the spot
 *   - the ends of a bed are said as south and north. A house can have a door at each end
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LRFWalkTalk = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const low = s => s.charAt(0).toLowerCase() + s.slice(1);
  const list = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  const ended = s => (!s || /[.!?]$/.test(s) ? s : s + '.');
  const own = text => ({ own: text.replace(/\b1°/g, '1 degree').replace(/°/g, ' degrees').replace(/%/g, ' percent') });
  const flip = map => Object.fromEntries(Object.entries(map).map(([a, b]) => [b, a]));

  // ── the words of an answer ──
  const LOOK = { spindly: -2, lean: -1, balanced: 0, lush: 1, bullish: 2 };
  const LOOK_WORD = flip(LOOK);
  /** How each word is written down when it is said among fans, beside itself. */
  const LOOK_AS = {
    spindly: ['spindly', 'spindley', 'spindle', 'spindles', 'spinly', 'spin lee'],
    lean: ['lean', 'leen', 'lien', 'leaning', 'leaned'],
    balanced: ['balanced', 'balance', 'balances'],
    lush: ['lush', 'lash', 'lushed'],
    bullish: ['bullish', 'bulish', 'bull ish', 'boolish', 'bullishly']
  };
  const SIGN_AS = {
    curl: ['curled tops', 'curled top', 'curl', 'curled', 'curling', 'curly', 'kirled'],
    pale: ['big pale flowers', 'pale flowers', 'pale', 'pail', 'big flowers', 'large flowers', 'big flower'],
    shoot: ['suckers', 'sucker', 'shoots'],
    small: ['small flowers', 'weak flowers', 'little flowers', 'small', 'weak', 'tiny'],
    pale2: ['pale new leaves', 'pale leaves', 'light leaves', 'new leaves', 'pale', 'pail']
  };
  const SIGN_WORD = { curl: 'curled tops', pale: 'pale flowers', shoot: 'suckers', small: 'small flowers', pale2: 'pale new leaves' };
  const TOMATO_AS = ['full size tomatoes', 'full sized tomatoes', 'full size', 'fullsize', 'full sized', 'big tomatoes', 'beefsteaks', 'slicers', 'tomatoes'];
  const CROP_AS = {
    tomato: TOMATO_AS,
    cherry: ['cherry tomatoes', 'cherries', 'cherry', 'grape tomatoes', 'grape'],
    cucumber: ['cucumbers', 'cucumber', 'cukes', 'cuke'],
    pepper: ['peppers', 'pepper']
  };
  const CROP_WORD = { tomato: 'full-size tomatoes', cherry: 'cherries', cucumber: 'cucumbers', pepper: 'peppers' };
  const CROPS = Object.keys(CROP_WORD);

  /** What can be seen on a walk, as it is said. The longest words are tried first, and each is used once. */
  const PROBLEM_AS = {
    thrips: ['thrips', 'thrip', 'trips'],
    aphids: ['aphids', 'aphid', 'green fly', 'greenfly'],
    mites: ['spider mites', 'spider mite', 'mites', 'mite', 'webbing'],
    broadMites: ['broad mites', 'broad mite', 'cyclamen mites'],
    russetMites: ['russet mites', 'russet mite', 'russeting', 'bronzed stems'],
    whitefly: ['whitefly', 'whiteflies', 'white fly', 'white flies'],
    caterpillars: ['caterpillars', 'caterpillar', 'hornworms', 'hornworm', 'loopers', 'looper', 'fruitworms', 'fruitworm'],
    leafminers: ['leaf miners', 'leafminers', 'leaf miner', 'leafminer', 'miner trails'],
    fungusGnats: ['fungus gnats', 'fungus gnat', 'gnats'],
    septoria: ['septoria leaf spot', 'septoria spots', 'septoria'],
    bacterial: ['bacterial spot or speck', 'bacterial spots', 'bacterial', 'bacteria'],
    bactSpeck: ['bacterial speck', 'black specks', 'specks', 'speck'],
    bactSpot: ['bacterial spot', 'pepper leaf spot', 'raised scabs', 'scabby spots', 'scabs'],
    earlyBlight: ['early blight', 'target spots', 'target spot', 'target rings'],
    lateBlight: ['late blight'],
    angularLeafSpot: ['angular leaf spot', 'angular spots'],
    leafMold: ['leaf mold', 'leaf mould', 'leafmold'],
    powderyMildew: ['powdery mildew', 'powdery', 'white powder'],
    downyMildew: ['downy mildew', 'downy'],
    mildew: ['mildew'],
    yellowLower: ['yellow lower leaves', 'yellowing lower leaves', 'lower leaves yellow', 'lower leaves yellowing', 'yellow bottom leaves', 'yellow leaves', 'yellowing leaves'],
    paleTop: ['pale new leaves', 'pale top leaves', 'pale tops', 'yellow tops', 'yellow top'],
    tswv: ['spotted wilt', 'bronze spots', 'bronzing', 'bronze', 'virus', 'ring spots', 'ringspots'],
    edema: ['blisters', 'blister', 'edema'],
    leafRoll: ['leaf roll', 'leaves rolling', 'rolling leaves'],
    cracking: ['split fruit', 'cracked fruit', 'splits', 'split', 'cracking', 'cracks', 'cracked', 'crack'],
    blossomEndRot: ['blossom end rot', 'end rot', 'bottom rot', 'blossom end'],
    grayMold: ['gray mold on the stems', 'gray mold on the stem', 'gray mold on stems', 'gray mold canker', 'stem canker', 'botrytis on the stem', 'stem botrytis'],
    grayMoldFruit: ['gray mold on the fruit', 'gray mold on fruit', 'gray mold on the cucumbers', 'gray mold on the cukes', 'botrytis on the fruit', 'moldy fruit', 'fruit rot'],
    graymold: ['gray mold', 'botrytis'],
    ghostSpot: ['ghost spots', 'ghost spot', 'ghost rings', 'ghosting', 'white rings'],
    wilt: ['wilting plants', 'wilting plant', 'plants wilting', 'plant wilting', 'wilted plants', 'wilted plant', 'plant collapsing', 'collapsed plant'],
    catface: ['catfacing', 'catface', 'cat face'],
    blotchy: ['blotchy ripening', 'blotchy', 'uneven ripening', 'yellow shoulders', 'green shoulders'],
    sunscald: ['sunscald', 'sun scald', 'sunscalded', 'sunburn', 'sunburnt', 'sunburned'],
    zipper: ['zipper scars', 'zipper scar', 'zippering', 'zipper'],
    puffy: ['puffy fruit', 'puffiness', 'puffy', 'hollow fruit'],
    aerialRoots: ['roots on the stems', 'roots on stems', 'aerial roots', 'stem roots'],
    blossomDrop: ['flowers dropping', 'dropping flowers', 'flower drop', 'blossom drop', 'flowers falling', 'blossoms dropping'],
    bacterialCanker: ['bacterial canker', 'one sided wilt', 'one side wilts', 'wilting on one side'],
    pith: ['pith necrosis', 'hollow stems', 'hollow stem', 'dark pith'],
    rootRot: ['root rot', 'brown roots', 'rotting roots'],
    gummyStem: ['gummy stem blight', 'gummy stem'],
    nDef: ['low nitrogen', 'nitrogen deficiency', 'nitrogen', 'pale all over', 'light green all over'],
    pDef: ['low phosphorus', 'phosphorus deficiency', 'phosphorus', 'purple underneath', 'purple beneath', 'purple leaves', 'purpling'],
    kDef: ['low potassium', 'potassium deficiency', 'potassium', 'low potash', 'potash', 'scorched edges', 'scorched leaf edges', 'leaf scorch', 'burnt edges', 'burned edges', 'marginal burn'],
    mgName: ['low magnesium', 'magnesium deficiency', 'magnesium'],
    interveinal: ['yellow between the veins', 'yellowing between the veins', 'between the veins', 'between veins', 'interveinal chlorosis', 'interveinal'],
    feDef: ['low iron', 'iron deficiency', 'iron', 'green net'],
    bDef: ['low boron', 'boron deficiency', 'boron', 'dying tip', 'dead tip', 'tip dieback', 'brittle stems'],
    caDef: ['low calcium', 'calcium deficiency', 'calcium', 'tip burn', 'tipburn', 'burnt new leaves', 'burned new leaves', 'hooked leaves', 'hooked tips'],
    sDef: ['low sulfur', 'sulfur deficiency', 'sulfur', 'sulphur', 'whole plant pale'],
    mnDef: ['low manganese', 'manganese deficiency', 'manganese'],
    crooked: ['crooked cucumbers', 'crooked', 'curved cucumbers', 'pinched ends', 'pinched', 'crooks'],
    fruitYellow: ['young cucumbers yellowing', 'young cucumbers turning yellow', 'small cucumbers yellowing', 'baby cucumbers yellowing', 'young cukes yellowing', 'fruit yellowing', 'aborting'],
    drySpot: ['dry spots', 'dry spot', 'dry patch'],
    puddle: ['puddles', 'puddle', 'standing water'],
    leak: ['leaks', 'leak', 'leaking']
  };
  /** A name that fits more than one thing in this house is asked about, never picked. */
  const EITHER = { mildew: ['powderyMildew', 'downyMildew'], graymold: ['grayMold', 'grayMoldFruit'], interveinal: ['yellowLower', 'feDef'] };
  const ALSO = { bacterial: 'bactSpot', mgName: 'yellowLower' };
  /** The question between two, and the short answers that are heard only while it is open. */
  const BETWEEN = {
    mildew: { ask: 'Powdery, or downy?', as: { powderyMildew: ['powdery', 'powder', 'white'], downyMildew: ['downy', 'boxed in', 'yellow'] } },
    graymold: { ask: 'On the stems, or on the fruit?', as: { grayMold: ['on the stems', 'the stems', 'stems', 'stem', 'canker'], grayMoldFruit: ['on the fruit', 'the fruit', 'fruits', 'fruit'] } },
    interveinal: {
      ask: 'On the older leaves, or the newest?', as: {
        yellowLower: ['the older leaves', 'older leaves', 'old leaves', 'the lower leaves', 'lower leaves', 'bottom leaves', 'the bottom', 'older', 'old ones'],
        feDef: ['the newest leaves', 'the newest', 'newest leaves', 'new leaves', 'the new ones', 'young leaves', 'the top', 'newest', 'new ones']
      }
    }
  };
  /** The record says door, middle or back for a bed's south end, middle and north end. */
  const SPOT_AS = {
    door: ['at the south end', 'the south end', 'south end', 'the south', 'south', 'by the door', 'the door', 'door', 'front', 'entrance', 'near end'],
    middle: ['in the middle', 'the middle', 'middle', 'center', 'centre', 'halfway'],
    back: ['at the north end', 'the north end', 'north end', 'the north', 'north', 'at the back', 'the back', 'back', 'far end', 'rear', 'end wall']
  };
  const SPOTS = Object.keys(SPOT_AS);
  const SPOT_WORD = { door: 'south', middle: 'middle', back: 'north' };
  const MUCH_AS = {
    few: ['not many', 'not too many', 'just a few plants', 'just a few', 'a few plants', 'a few', 'few', 'one plant', 'a plant', 'two plants', 'a couple of plants', 'a couple', 'couple', 'a little', 'one or two'],
    patches: ['in patches', 'patches', 'patchy', 'a patch', 'several'],
    widespread: ['most of the house', 'most of the plants', 'most of them', 'most', 'everywhere', 'all over', 'lots', 'loads', 'widespread', 'the whole house']
  };
  const MUCH_WORD = { few: 'a few plants', patches: 'patches', widespread: 'most of them' };
  const KIND_AS = {
    tape: ['drip tape', 'the tape', 'tape', 'the line', 'line'],
    fitting: ['a fitting', 'the fitting', 'fitting', 'fittings', 'connector', 'coupling', 'joint'],
    emitter: ['an emitter', 'the emitter', 'emitter', 'emitters', 'dripper'],
    header: ['the header', 'header', 'manifold', 'main line']
  };
  const KIND_WORD = { tape: 'The tape.', fitting: 'A fitting.', emitter: 'An emitter.', header: 'The header.' };
  /** One word out of a few, for the pages that have only those. A sentence that fits two of them fits none. */
  const ONE_OF = {
    mid: {
      limp: ['still limp', 'not back', 'didnt recover', 'didnt come back', 'stayed limp', 'still down', 'collapsed', 'limp'],
      flagged: ['flagged', 'flagging', 'flag', 'drooped', 'drooping', 'droop', 'sagged', 'sagging', 'sag', 'back by evening', 'came back', 'recovered', 'wilted', 'wilting', 'a bit soft'],
      firm: ['firm', 'fine', 'held up', 'held', 'stood up', 'no wilt', 'no wilting', 'good', 'strong', 'perfect']
    },
    soil: {
      dry: ['bone dry', 'falls apart', 'fell apart', 'crumbles', 'crumbly', 'dry'],
      moist: ['holds a ball', 'held a ball', 'just right', 'moist', 'damp', 'good'],
      wet: ['water runs out', 'soaking', 'soaked', 'sopping', 'dripping', 'soggy', 'wet']
    },
    open: {
      gone: ['all gone', 'gone', 'clean', 'cleared up', 'cleared', 'clear', 'none left', 'disappeared'],
      worse: ['getting worse', 'worse', 'spreading', 'spread'],
      better: ['getting better', 'better', 'improving', 'improved', 'smaller', 'drying up'],
      same: ['about the same', 'the same', 'same', 'no change', 'still there', 'unchanged']
    },
    worked: {
      didnt: ['didnt work', 'did not work', 'it didnt', 'didnt', 'did not', 'not really', 'not at all', 'no'],
      partly: ['only partly', 'partly', 'a little', 'a bit', 'some', 'somewhat', 'sort of', 'kind of', 'half'],
      worked: ['it worked', 'worked', 'it did', 'yes', 'yeah', 'yep']
    },
    set: { setting: ['setting', 'set', 'small fruit', 'they are', 'yes'], dropping: ['dropping', 'dropped', 'falling', 'fell', 'bare'] },
    lab: { low: ['too low', 'low', 'short', 'deficient'], 'in-range': ['in range', 'in the range', 'normal', 'sufficient', 'fine'], high: ['too high', 'high'] }
  };

  const SMALL = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
  const NUMBER = { ...Object.fromEntries(SMALL.map((word, n) => [word, n])), oh: 0 };
  /** What a number is taken for where only a number can stand: after "bed", and as the size of a stem. */
  const BED_AS = { won: 1, to: 2, too: 2, tree: 3, for: 4 };
  const STEM_AS = { 'for teen': 14, 'fort een': 14, ate: 8, tin: 10 };

  const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  /** The words with their pauses kept as " , ": "no, suckers" puts right what "no suckers" denies, and "twenty, one" is two numbers. */
  const paced = text => ' ' + String(text).toLowerCase().replace(/[’'‘]/g, '').replace(/([a-z])-([a-z])/g, '$1 $2').replace(/(\d*)½/g, (_, n) => (n ? n + ' and' : '') + ' a half ').replace(/[¼¾]/g, ' quarter ').replace(/(\d) ?[-–] ?(?=\d)/g, '$1 to ').replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(new RegExp(`\\b(${Object.keys(TENS).join('|')})(?: +(${SMALL.slice(1, 10).join('|')}))?\\b`, 'g'), (_, ten, one) => TENS[ten] + (one ? NUMBER[one] : 0))
    .replace(/[^a-z0-9. ]+/g, ' , ').replace(/\.(?!\d)/g, ' , ').replace(/\bgrey\b/g, 'gray').replace(/\bmould\b/g, 'mold').replace(/\s+/g, ' ').replace(/(?: ,)+(?= |$)/g, ' ,').replace(/^[ ,]+|[ ,]+$/g, '') + ' ';
  const unpaced = p => p.replace(/ ,(?= )/g, '');
  const clean = text => unpaced(paced(text));
  const bareOf = t => t.trim().replace(/^(?:(?:hey|ok|okay) )?(?:scout )?/, '').replace(/^(?:(?:uh|um|oh|well|yeah|so|okay|ok|alright|all right(?! (?:rows?|sides?))) )+(?=\S)/, '').replace(/ (?:please|scout|thanks|thank you)$/, '');
  /** Every phrase of a table that is said, each once and the longest first, with what is left over marked "#" where one was. */
  function phrases(t, map, keys = Object.keys(map)) {
    let rest = t;
    const out = [];
    for (const [p, k] of keys.flatMap(k => map[k].map(p => [p, k])).sort((a, b) => b[0].length - a[0].length)) {
      while (rest.includes(` ${p} `)) {
        rest = rest.replace(` ${p} `, ' # ');
        if (!out.includes(k)) out.push(k);
      }
    }
    return { out, rest };
  }

  // Words that carry nothing by themselves. More than a few others that no question knows, and it was talk beside the walk.
  const FILL = new Set(('a an the and or of in on at by to is are its it they theyre their them these those this that there theres we i im ive we ve got have has some see saw seeing just very pretty kind sort little bit so really quite maybe about around with ' +
    'look looks looking looked like say think guess would said mostly all both one most much more now today still my our plants plant leaves leaf bed beds house row rows here for from up down out over near again also too yes yeah no not be been was were do does did done get gets getting okay ok well right left hundred point half range between').split(' '));
  const KNOWN = [LOOK_AS, SIGN_AS, CROP_AS, PROBLEM_AS, SPOT_AS, MUCH_AS, KIND_AS, ...Object.values(ONE_OF)];
  function beside(t) {
    let rest = t;
    for (const map of KNOWN) rest = phrases(rest, map).rest;
    return rest.split(' ').filter(w => w && w !== '#' && !FILL.has(w) && !(w in NUMBER) && !/^[\d.]+$/.test(w)).length > 3;
  }
  const REFUSE = 'not|isnt|arent|dont|doesnt|didnt|havent|hasnt|wasnt|werent|wont|cant|couldnt|never|hardly|barely|almost|nearly|without|used to|last week|last monday|if|should be|want';
  const NOT = new RegExp(` (?:${REFUSE}|less|more) `), NEG = new RegExp(` (?:no|${REFUSE}) `);
  /** Something was named to say that it is not there. A "no" with a pause after it only opens the sentence; "not many" is a few. */
  const denied = p => NEG.test(unpaced(p.replace(/^ (?:no|nope|nah) , /, ' ')).replace(/ (?:not (?:too |very )?(?:many|much|bad|a lot)|no more than|(?:almost|nearly)(?= (?:all|every|everywhere|the whole))) /g, ' '));
  /** It was there and is dealt with: nothing to put down today. */
  const OVER = / (?:gone|fixed|mended|repaired|patched|replaced|treated|sprayed|cleared|cleaned) /;
  /** Named as a thing to do or to watch for, and not as seen: "order more thrips cards". */
  const NOT_SEEN = / (?:need to|have to|going to|watch(?:ing)? for|check(?:ing)? for|worried about|order|ordered|release|released) /;
  /** A problem beside the one that was named before it, not a better name for it. */
  const ADDS = /^ and | (?:see|seeing|saw|seen|found|got|have|also|too|as well|another|other|but|plus|extra|additional|one more|some more|theres|there are) | (?:more|second) # /;
  /** A place said with no problem named, beside the one before: "also in bed 4". "I saw it in bed 4" and "the other end" put that one right. */
  const ADDS_PLACE = /^ and | (?:also|too|as well|another|plus|extra|one more|some more|more (?:in|on|at) (?:beds?|#)) /;
  /** Adding words, looked for in what is left once the beds are read: "bed too" is a bed, and "bed 2 too" one more. */
  const adding = (words, t, q) => words.test(bedsIn(t, q.beds || [])?.rest ?? t);
  const NAMES = [...Object.values(SIGN_AS), ...Object.values(PROBLEM_AS)].flat();
  /** "No thrips", "no longer limp": what follows a "no" without a pause is denied by it, and is not a word put right. */
  const NO_THING = new RegExp(` no (?:(?:more|new|real|big|signs? of|other) )*(?:longer|better|worse|more|less|good|different|idea|problems?|issues?|signs?|${NAMES.join('|')}) `);

  // ── numbers ──
  /**
   * Every number said, in order: "twelve and a half", "one point two", "three hundred and ten", "13". Null where a part of one was not understood, or
   * two stand together with no pause ("two fifty"): a figure that is half read would be a wrong one.
   */
  function numbers(p) {
    let u = p.replace(/ (?:mm|millimet(?:er|re)s?|percent) /g, ' ');
    for (const [as, n] of Object.entries(STEM_AS)) u = u.replaceAll(` ${as} `, ` ${n} `);
    if (/ (?:thousand|million|dozen|quarter|third|minus|negative) /.test(u)) return null;
    u = u.split(' ').map(w => (w in NUMBER ? String(NUMBER[w]) : w)).join(' ')
      .replace(/ point((?: \d)+)(?= )/g, (_, digits) => ' point ' + digits.replace(/ /g, '')).replace(/ (\d+) point (\d+)(?= )/g, ' $1.$2').replace(/ point (\d+)(?= )/g, ' 0.$1')
      .replace(/ a hundred /g, ' 1 hundred ')
      .replace(/ ([1-9]) hundred(?: (?:and )?(\d{1,2})(?! hundred))?(?= )/g, (_, h, rest) => ` ${h * 100 + Number(rest || 0)}`)
      .replace(/ (\d+) and a half(?= )/g, ' $1.5');
    if (/ (?:hundred|point|half) /.test(u) || / [\d.]+ (?=\d)/.test(u)) return null;
    const all = (u.match(/ (?=\d)[\d.]+(?= )/g) || []).map(Number);
    return all.some(Number.isNaN) ? null : all;
  }
  /** The size of one stem in millimeters, or null: "thirty", "two" and "twelve thirteen" are none. */
  function size(p) {
    if (/(?<! (?:just|little|bit|slightly|hair)) (?:under|over|above|below|less than|more than) /.test(p)) return null;
    const all = numbers(p);
    return all?.length === 1 && all[0] >= 4 && all[0] <= 20 ? all[0] : null;
  }
  /** A size as it is said: "thirteen", "twelve and a half", "11.4". */
  const sizeWord = mm => (Number.isInteger(mm) && SMALL[mm] ? SMALL[mm] : Number.isInteger(mm - 0.5) && SMALL[mm - 0.5] ? SMALL[mm - 0.5] + ' and a half' : String(mm));

  // ── places ──
  const numberOf = w => (/^\d+$/.test(w) ? Number(w) : w in NUMBER ? NUMBER[w] : BED_AS[w] ?? null);
  /** The beds named, by their ids, and what is left of the sentence. A bed the house does not have makes it null: it was heard wrong. */
  function bedsIn(t, beds) {
    const ids = [];
    let rest = t, wrong = false;
    for (const b of beds.filter(b => !/^\d+$/.test(b.label))) {
      const name = clean(b.label);
      if (rest.includes(name)) {
        rest = rest.replace(name, ' # ');
        ids.push(b.id);
      }
    }
    const plain = `\\d+|${Object.keys(NUMBER).join('|')}`, alike = `(?:${Object.keys(BED_AS).join('|')})(?! (?:the|sure|a|some|now|that|this|me|us))`;
    const word = `(?:${plain}|${alike})`;                                  // "bed for" is bed 4, and "bed 3 too" and "bed 3 to the south" are bed 3
    const add = n => {
      const bed = beds.find(b => b.label === String(n));
      if (!bed) wrong = true;
      else if (!ids.includes(bed.id)) ids.push(bed.id);
    };
    rest = rest.replace(new RegExp(` beds? (${word})(?: (?:through|to|thru) (${word}))(?= )`, 'g'), (all, a, b) => {
      const [from, to] = [numberOf(a), numberOf(b)];
      if (!(from < to) || to - from > 40) return all;
      for (let n = from; n <= to; n++) add(n);
      return ' #';
    });
    // a number without "and" is a bed only after "beds": "bed 3, one or two plants" is one bed, and how many plants
    const isCount = `(?! (?:(?:or|to) (?:${plain}) )?(?:plants?|leaf|leaves|percent|rows?|of|spots?|patch|patches|fruits?|days?|weeks?|more|(?:in|on|at) (?:the )?beds?) )`;
    const bare = `(?: (?:${plain})(?! or )${isCount})`, more = `(?: (?:bed (?:${plain})|(?:and|or) (?:beds? )?(?!one (?:by|at|near|in|on|down|up) )${word})${isCount.replace('patch|patches|', '')})`;
    rest = rest.replace(new RegExp(` (?:beds (?:${word})${bare}*|bed (?:${word})(?:${bare}+(?= and (?:${plain}) ))?)${more}*(?= )`, 'g'), all => {
      if (/ or /.test(all)) wrong = true;            // "bed 2 or 3": the grower is not sure
      for (const w of all.split(' ')) if (w && numberOf(w) !== null) add(numberOf(w));
      return ' @';
    });
    if (new RegExp(` @(?:${bare}| (?:and|or) (?!one )(?:${plain}))(?= )`).test(rest)) wrong = true;   // "bed 2 3", "bed 2 and 3 plants": one bed, or two
    rest = rest.replace(/ @(?= )/g, ' #');
    return wrong ? null : { ids, rest };
  }
  const LAB = / (?:tissue sample|tissue test|took a sample|take a sample|sample taken|sample sent|send a sample|sent a sample|lab sample|lab test|sent to a lab)(?: taken| sent)? /;
  const LESS = / (?=(?:but|except|besides|apart from|other than) )/, LESS_WORD = /^(?:but|except|besides|apart from|other than)/;
  const words = list => new Set(list.split(' ')), BOTH_ENDS = / (?:both ends|either end) /, ENDS = / (?:both ends|either end|all along|the whole bed|whole bed|end to end) /;
  const BY_BED = words('# in on at of for the and my our this here again too also leaves plants fruit rows row a'), IS_CLEAN = words('is are looks look was thats that one ones its clean clear fine good ok okay');
  /**
   * What "everywhere" and "all over" are said of, { beds, spots, much, isHere }: the bed, the crop or the end of the beds they are said with, or the house, without
   * what is named after "but". null where neither was said. A sentence that tells more of a bed than that ("everywhere, bed 2 is the worst") has no
   * beds: it can be meant in several ways, and what is guessed here would be saved for a whole house. It is asked again.
   */
  function widely(t, beds) {
    const said = / (?:everywhere|all over|the whole house) /.exec(t);
    if (!said) return null;
    if (/ else /.test(t)) return { beds: [] };       // "bed 2 is clean, but everywhere else": the beds named are the ones left out, or have it too
    const read = part => {
      const named = bedsIn(part, beds), crops = phrases(named?.rest ?? part, CROP_AS), ends = phrases(crops.rest, SPOT_AS), ids = named?.ids || [];
      const ofCrops = beds.filter(b => b.crops?.some(crop => crops.out.includes(crop))).map(b => b.id);
      return {
        ids: ids.length ? ids : ofCrops, spots: SPOTS.filter(s => ends.out.includes(s)), named: ids.length + crops.out.length + ends.out.length > 0,
        isOut: / (?:but|except|besides|clean|clear|fine|good|ok|okay) /.test(part), clear: !(ids.length && ofCrops.length && ids.some(id => !ofCrops.includes(id))), next: / # and (?!#)/.test(named?.rest ?? ''), more: ends.rest.split(' ').filter(w => w && !BY_BED.has(w)),
        ofHouse: phrases(ends.rest, PROBLEM_AS).rest.replace(EVERY_BED, ' ').split(' ').every(w => !w || OF_HOUSE.has(w))
      };
    };
    const [after, ...less] = t.slice(said.index + said[0].length - 1).split(LESS), next = ` ${after.trim()} `;
    const by = read(next), before = read(t.slice(0, said.index + 1)), but = less.length ? read(less.join(' ').replace(LESS_WORD, '') + ' ') : null;
    const isLoose = by.named && (!by.clear || by.more.length > 0 || (said[0] === ' everywhere ' && /^ beds? /.test(next)));
    if (isLoose || before.next || (before.named && before.isOut) || (by.ids.length && before.ids.length) || less.length > 1 || (but?.named && (!but.clear || but.more.some(w => !IS_CLEAN.has(w)) || (but.ids.length && but.spots.length)))) return { beds: [] };
    if (!by.named && !before.named && !(by.ofHouse && before.ofHouse)) return { beds: [] };   // "all over one plant" is not the house
    const of = by.named ? by : before, much = phrases(t, MUCH_AS, ['few', 'patches']).out;
    return {
      beds: (of.ids.length ? of.ids : beds.map(b => b.id)).filter(id => !but?.ids.includes(id)),
      spots: (of.spots.length ? of.spots : SPOTS).filter(s => !but?.spots.includes(s)),
      much: much.length === 1 ? much[0] : 'widespread',
      isHere: !by.ids.length && !before.ids.length && !but?.ids.length && !/ (?:house|greenhouse|beds?) /.test(t)
    };
  }
  const EVERY_BED = / (?:every|each|all|all of|all four) (?:(?:of )?(?:the|my|our) )?(?:single )?beds? /;
  const OF_HOUSE = words('# in on of for the and my our this here again too also a almost nearly i see saw seeing seen found there theres is are its it we weve ive have has got them they theyre house greenhouse place whole now today really very pretty just some lot lots of bunch bad all over everywhere yes so well new more crops little few only');
  /** What may stand between two beds, or two problems, that are named together. With any other word there, each may have a story of its own. */
  const JOINS = words('and in on at the my our also too plus as well both bed beds again with has have got a one there theres is are i see saw found some leaf leaves plant plants fruit row rows'), BESIDE = words('just only today now here this that these those them they theyre it its very really bad pretty we weve ive im think new so much around about to of yes yeah okay ok actually sorry meant mean no or lower upper top tops bottom older old newest under underside undersides each uh um im seeing starting started does do near by noticed spotted morning bit'), joined = (part, also) => part.split(' ').every(w => !w || w === '#' || JOINS.has(w) || also?.has(w));
  /** A place named to leave it out, or to say it is clean: "every bed but bed 2", "bed 2 is clean". What is meant is asked, not guessed. */
  const LEFT_OUT = / (?:(?:but|except|besides|apart from|other than) (?:(?:in|on|at|for|not|the) )*# |# (?:.* )?(?:clean|clear|fine|good|ok|okay|healthy|none|nothing|moved) )/;
  /**
   * Where, and how much of it: { beds, spots, much, sample }, each only where it was said, or null where a bed was named that is not here.
   * q.beds: [{ id, label, crops }]. A crop that stands in one bed names that bed.
   */
  function place(t, q, whole = t) {
    const beds = q.beds || [], got = {};
    if (LAB.test(t)) {
      got.sample = true;
      t = t.replace(LAB, ' ');
    }
    const named = bedsIn(t, beds);
    if (!named) return null;
    const all = widely(q.bed ? whole.replace(/ (?:the|this|that) bed (?!#|\d)/, ' ') : whole, beds);
    if (all) {
      const { isHere, ...where } = all;
      if (!where.beds.length || !where.spots.length) return null;
      if (isHere && q.bed) delete where.beds;                                       // of the bed that is being asked about, and not of the house
      if (q.page === 'where' && where.much === 'widespread') delete where.much;     // how many plants was asked before
      return { ...got, ...where };
    }
    const placed = bedsIn(t.replace(/ #(?= )/g, ''), beds), crops = phrases(placed.rest, CROP_AS), marks = crops.out.length > 1 ? crops.rest : placed.rest;
    if (LEFT_OUT.test(phrases(crops.rest, SPOT_AS).rest)) return null;
    if (!marks.split('#').slice(1, -1).every(part => joined(part))) return null;     // "bed 2 south and bed 3 north" too: an end for each bed
    if (named.ids.length > 1 || crops.out.length > 1) {
      const about = [PROBLEM_AS, KIND_AS, CROP_AS, SPOT_AS, MUCH_AS].reduce((left, as) => phrases(left, as).rest, crops.rest.replace(ENDS, ' '));
      if (/ (?:okay|ok) (?:in|on|at|for) /.test(t) || / # .*(?:actually|sorry|meant?) /.test(crops.rest)) return null;   // "bed 2, bed 3 I mean": the second in place of the first
      if (!joined(about, BESIDE) || / @ .*# .*@ /.test(phrases(crops.rest.replace(/#/g, '%'), SPOT_AS).rest.replace(/#/g, '@').replace(/%/g, '#'))) return null;
    }
    let { ids, rest } = named;
    // a crop names the bed it stands in. Where it stands in several, or in none of the beds named, she asks which bed
    const standing = phrases(ids.length ? t : whole, CROP_AS).out.map(crop => beds.filter(b => b.crops?.includes(crop)).map(b => b.id)).filter(of => of.length);
    if (ids.length) ids = standing.every(of => of.some(id => ids.includes(id))) ? ids : [];
    else if (standing.every(of => of.length === 1)) ids = [...new Set(standing.flat())];
    if (standing.length && !ids.length && phrases(rest, SPOT_AS).out.length > 1) return null;
    if (ids.length) got.beds = ids;
    if (BOTH_ENDS.test(rest)) got.spots = ['door', 'back'];
    else if (ENDS.test(rest)) got.spots = [...SPOTS];
    else {
      const spots = phrases(rest, SPOT_AS);
      if (spots.out.length) got.spots = SPOTS.filter(s => spots.out.includes(s));
      rest = spots.rest;
    }
    const much = phrases(rest, MUCH_AS).out;
    if (much.length === 1) got.much = much[0];
    return got;
  }
  /** A problem named in one breath: what, and as much of where and how much as was said. q.ids: what this house can have. */
  function problem(t, q, p = t) {
    if (denied(p) || OVER.test(t)) return null;
    const todo = NOT_SEEN.exec(t), ids = q.ids || [], said = phrases(t, PROBLEM_AS), codes = [], either = [];
    if (todo && todo.index < Math.min(...said.out.flatMap(x => PROBLEM_AS[x] || []).map(as => t.indexOf(` ${as} `)).filter(i => i >= 0), t.length)) return null;   // "I need to spray for mites", and not "mites, I need to spray"
    for (const k of said.out) {
      if (EITHER[k]) {
        const open = EITHER[k].filter(id => ids.includes(id));
        if (open.some(id => said.out.includes(id))) continue;   // "powdery mildew" is both words
        if (open.length > 1) either.push(k);
        else if (open.length) codes.push(open[0]);
        else return null;
      } else if (ids.includes(k)) codes.push(k);
      else if (ids.includes(ALSO[k])) codes.push(ALSO[k]);
      else return null;                                // named, and not on this house's list: asked again, never left out
    }
    if (!codes.length && !either.length) return null;
    if (codes.length + either.length > 1) {          // "thrips in bed 2 and aphids in bed 3": each has a place of its own, and one sentence puts down one
      const parts = said.rest.split('#'), here = part => bedsIn(` ${part} `, q.beds || [])?.ids.length !== 0;
      if (!parts.slice(1, -1).every(part => joined(part)) || here(parts.slice(1, -1).join(' ')) || (here(parts[0]) && here(parts.at(-1)))) return null;
    }
    const where = place(said.rest, q, t), more = adding(ADDS_PLACE, t, q), adds = more || adding(ADDS, t, q) || adding(ADDS, said.rest, q);
    if (!where) return null;
    if (either.length) return either.length === 1 && !codes.length ? { do: 'which', of: either[0], where, adds, more } : null;
    return { do: 'find', codes: [...new Set(codes)], where, adds, more };
  }

  // ── one page at a time ──
  const looksIn = t => phrases(t, LOOK_AS).out;
  const YES = /^(?:yes|yep|yeah|yup|sure|okay|ok|right|correct|do it|go ahead|please do|yes please|sounds good|thats right|yes it is|yes they are|yes it does|yes we did|yes i did|we did|i did|use it|yes use it|lets use it|lets do it)$/;
  const SAVE = /^(?:(?:yes )?(?:please )?(?:save|save it|save that|finish|finish it|finish house \w+|save house \w+))$/;
  const NO = /^(?:no|nope|nah|no thanks|not yet|not now|not today|we didnt|i didnt|we havent|i havent|no we didnt|no i didnt|no not yet|no not today|havent done it)$/;
  const NONE = /^(?:no|nope|none|nothing|nothing new|nothing else|nothing today|none of (?:these|them|those)|neither|no signs|no more|no (?:new |other )?(?:problems?|issues?|pests?)|thats it|thats all|thats everything|thats all for here|all good|all clear|looks good|clean|no thanks|done|next)$/;
  const only = v => ({ do: 'answer', v });

  /** A crop's word, or two crops with a word each: "full size lush, cherries balanced". */
  function readLook(t, q, bare, p) {
    const words = looksIn(t), crops = phrases(t, CROP_AS, CROPS.filter(c => q.crops.includes(c))).out;
    if (!words.length || NOT.test(t)) return null;
    const signs = words.length === 1 && !denied(p) ? signsIn(t, LOOK[words[0]]) : [];
    if (words.length === 1) {
      const v = LOOK[words[0]];
      if (/^(?:both|all|everythings?|theyre (?:all|both)|they are (?:all|both))\b/.test(bare)) return only({ looks: Object.fromEntries(q.crops.map(c => [c, v])) });
      if (crops.length) return only({ looks: Object.fromEntries(crops.map(c => [c, v])), signs });
      return only({ looks: { [q.crop]: v }, signs });
    }
    if (words.length !== crops.length) return null;
    // a crop, its word, the next crop, its word: any other order could be read two ways
    const at = [...crops.map(c => [firstOf(t, CROP_AS[c]), c, true]), ...words.map(w => [firstOf(t, LOOK_AS[w]), w, false])].sort((a, b) => a[0] - b[0]);
    if (!at.every((x, i) => x[2] === (i % 2 === 0))) return null;
    return only({ looks: Object.fromEntries(crops.map((_, i) => [at[2 * i][1], LOOK[at[2 * i + 1][1]]])), signs });
  }
  const firstOf = (t, as) => Math.min(...as.map(p => t.indexOf(` ${p} `)).filter(i => i >= 0));
  function signsIn(t, look) {
    const ids = look > 0 ? ['curl', 'pale', 'shoot'] : look < 0 ? ['small', 'pale2'] : [], { out } = phrases(t, SIGN_AS, ids);
    return ids.filter(id => out.includes(id));
  }
  /** A "not" that is no part of the phrase itself ("didn’t recover") takes the word back. */
  const oneOf = (name, t) => {
    const { out, rest } = phrases(t, ONE_OF[name]);
    return out.length === 1 && !NEG.test(rest) ? only(out[0]) : null;
  };
  /** The rows of plants named: "bed 2 left and bed 3", "row 4", "all but bed 3". q.rows: [{ key, bed, row, of }]. */
  const DID = / (?:did|done|do|finished|lean|leaned|lower|lowered|lowering|clipped) /, ROW_FILL = new Set('some only just not but except besides both every everything finished lean leaned leaning lower lowered lowering clipped side sides actually sorry meant mean already weve far earlier morning yesterday week monday tuesday wednesday thursday friday saturday sunday'.split(' '));
  /** Rows that are not done yet, or half done: "I have bed 3 left to do", "just bed 3 left". None of them is one that was lowered. */
  const TO_DO = / (?:still|to do|to go|to be done|have to|has to|need|needs|remaining|half|part of|some of|most|mostly|almost|nearly|(?<!rows? )(?:one|a) row) /, LEFT_TO_DO = / (?:just|only|theres|there is|is|are|got|have|ive) (?:.* )?(?<!(?:the|on) )left $/;
  /** "Bed 2 done and bed 3 left": the left row of bed 3, or all of bed 3 still to do. */
  const BED_LEFT = /^ (?:the )?beds? (?!.* (?:left|right) .* left $)(?:\w+ )+left $/;
  const LEFT_OR_TO_DO = /^(?!.* (?:left|right) .* left $).* (?:and|but|except|besides|done|finished|all|both|everything|every one|beds? .*) (?:them |of them |it )?beds? (?:\w+ )+left $/;
  /** "The left side of bed 2" as "bed 2 left". */
  const sidesLast = t => t.replace(/ all right (?!rows? |sides? )/, ' ').replace(/ (left|right)(?: rows?| side)? (?:of|in|on) (?:the )?bed (\w+)(?= )/g, ' bed $2 $1').replace(/ (rows? \w+(?: and \w+)?) (?:of|in|on) (?:the )?bed (\w+)(?= )/g, ' bed $2 $1');
  /** Whether a sentence tells of rows and nothing more. "Bed 4 looks dry" is no row lowered, nor is "it was bed 4", of a problem put down before. */
  function onlyRows(t, q) {
    const did = / (?:did|done|finished|leaned|lowered) /.test(t), plain = t.replace(/ left (?:now|today|for now|yet|over) $/, ' left ');
    if (TO_DO.test(t) || LEFT_TO_DO.test(plain) || LEFT_OR_TO_DO.test(plain) || (q.page === 'lowered' && BED_LEFT.test(plain)) || / beds? \w+ (?:\w+ )*no | no (?:on|for|to|in) |^(?=.* yes ).* no /.test(t)) return false;
    if (/ (?:left|right)(?: rows?| side)? (?:of|in|on) (?:the )?bed \w+ (?:and|bed) (?!.* (?:left|right|all|both) )/.test(t)) return false;   // "the left row of bed 2 and bed 3": of one, or of both
    if (q.page === 'lowered' && !did && / (?:in|at) beds? /.test(sidesLast(t)) && !/ (?:rows?|left|right) /.test(t)) return false;   // "in bed 4" is where something is
    const named = bedsIn(sidesLast(t), [...new Set(q.rows.map(r => r.bed))].map(label => ({ id: label, label }))), rest = phrases(named?.rest ?? t, CROP_AS).rest;
    return named !== null && !rest.split(' ').some(w => w && w !== '#' && !(w in NUMBER) && !/^\d+$/.test(w) && !FILL.has(w) && !ROW_FILL.has(w))
      && (q.page === 'lowrows' || DID.test(t) || !(/ (?:it|its|they|theyre|them|that|was|were|has|have|see|need) /.test(t) && !/ (?:just|only) /.test(t)) && !(adding(ADDS_PLACE, t, q) && !(named?.ids.length > 1)));
  }
  function rowsIn(t, q) {
    t = sidesLast(t);
    const but = / (?:but|except|besides) /.exec(t);
    if (but) {
      if (bedsIn(t.slice(0, but.index + 1), q.rows.map(r => ({ id: r.bed, label: r.bed })))?.ids.length !== 0) return null;   // "beds 2 and 3, but only the left row in bed 3"
      const not = rowsIn(t.slice(but.index + but[0].length - 1), q);
      return not && not.length < q.rows.length ? q.rows.map(r => r.key).filter(key => !not.includes(key)) : null;
    }
    if (/ (?:all|both|every|everything|the whole house) /.test(t) && !/ beds? | rows? \d/.test(t)) {
      const side = / left /.test(t) === / right /.test(t) ? 0 : / left /.test(t) ? 1 : 2;   // "all the left rows", "all done on the left"
      if (side && !/ (?:rows?|sides?|on|on the) (?:left|right) | (?:left|right) (?:rows?|sides?|ones|in|on|of) /.test(t)) return null;
      return q.rows.filter(r => !side || r.row === side).map(r => r.key);
    }
    const beds = [...new Set(q.rows.map(r => r.bed))].map(label => ({ id: label, label })), out = new Set();
    for (const part of t.split(/ (?=beds? )/).map(x => ` ${x.trim()} `)) {
      const named = bedsIn(part, beds);
      if (!named) return null;
      const sides = [/ left /.test(named.rest) && 1, / right /.test(named.rest) && 2].filter(Boolean);
      const at = / rows? ((?:\w+ )+)/.exec(named.rest), nums = at ? at[1].split(' ').map(numberOf).filter(n => n !== null) : [];
      const which = [...sides, ...nums];
      if (!named.ids.length && !which.length) continue;
      const mine = q.rows.filter(r => (named.ids.length ? named.ids.includes(r.bed) : beds.length === 1) && (!which.length || which.includes(r.row)));
      if (!mine.length) return null;
      for (const r of mine) out.add(r.key);
    }
    return out.size ? [...out] : null;
  }
  /** The way to steer that was named, out of the ones offered. */
  function wayIn(t, ways) {
    const hits = ways.filter(w => clean(w.label).trim().split(' ').every(word => t.includes(` ${word} `)));
    return hits.length === 1 ? hits[0].id : null;
  }
  const findOnly = (t, q, bare, p) => problem(t, q, p);
  const PLACE_FILL = new Set('another plus extra well as found seen thats sorry actually mean meant ends end along whole'.split(' '));
  /** Whether a sentence is a place and nothing more: "the south end of bed 4 is too dry" and "the cherries are lush" tell something else. */
  function onlyPlace(t, q) {
    const rest = [SPOT_AS, MUCH_AS, CROP_AS].reduce((left, map) => phrases(left, map).rest, bedsIn(t, q.beds || [])?.rest ?? t);
    return !rest.split(' ').some(w => w && w !== '#' && !FILL.has(w) && !PLACE_FILL.has(w));
  }
  const placeOf = (t, q, bare, p) => {
    const got = denied(p) ? null : place(t, q);
    return got && (got.beds || got.spots || got.much || got.sample) ? { do: 'place', where: got, adds: adding(ADDS_PLACE, t, q), only: onlyPlace(t, q) } : null;
  };
  const yesNo = bare => (YES.test(bare) || SAVE.test(bare) ? only('yes') : NO.test(bare) ? only('no') : null);

  const PLAIN = new Set('its it is theyre they are thats that the them has have been all completely totally entirely now today i think yes yeah'.split(' '));
  /** The sentence names something, and not what the open question is about. */
  const isOther = (named, fits) => named.length > 0 && !named.some(fits);
  const GONE = new RegExp('^(?:none|(?:theres |there are |i see )?(?:no more(?: of (?:it|them))?|no (?:signs?|trace)(?: of (?:it|them))?|none(?: of (?:it|them))?)|(?:i )?(?:dont|didnt|cant|couldnt) (?:see|find) (?:it|them|any|one|any of (?:it|them))|' +
    '(?:its |it is |theyre |they are |it |they )?(?:not|isnt|arent|no longer) (?:there|here))(?: (?:any ?more|now|today|at all|left))*$');
  /** What each page takes as its answer, beside the words every page knows: (t, q, bare, p) => the answer, or null; p is t with its pauses. */
  const READ = {
    look: readLook,
    signs(t, q, bare, p) {
      if (/^(?:next|done)$/.test(bare)) return { do: 'next' };   // the ones already pressed stand
      if (NONE.test(bare)) return only([]);
      const got = signsIn(t, q.look);
      return got.length && !NOT.test(t) && !denied(p) ? only(got) : null;
    },
    stem(t, q, bare, p) {
      if (/ (?:beds?|rows?) /.test(t)) return null;
      if (/^(?:skip|skip it|skip (?:the )?stems?|skip this week|no stems)$/.test(bare)) return only('skip');
      const mm = NOT.test(t.replace(/ (?:almost|nearly) /, ' ')) ? null : size(p);
      return mm === null ? null : only(mm);
    },
    leaks(t, q, bare, p) {
      if (/^(?:no|nope|none|nothing|no i dont|no its (?:dry|fine)|all (?:dry|good|clear)|its (?:dry|fine)|looks (?:dry|good|fine))$/.test(bare)) return only('none');
      const { out: kind, rest } = phrases(t, KIND_AS), where = place(t, q);
      if (!where) return null;
      if (denied(p) || / (?:nothing|none) /.test(t)) {   // said of one bed, or with a "but", it is no answer for the house
        if (where.beds || where.spots || kind.length || / (?:but|except) /.test(t)) return null;
        return / (?:no (?:\w+ )?leaks?|(?:not|isnt|arent|nothings?|nothing is) (?:\w+ )?leaking|(?:dont|didnt|cant|couldnt|havent) (?:\w+ )?(?:see|seen|find|found|spot|have) (?:\w+ )?(?:one|any|leaks?|leaking|anything)|(?:found|see|saw) (?:nothing|none)) /.test(t) ? only('none') : null;
      }
      if (NOT.test(t) || OVER.test(t) || / (?:was|were|had|good|fine|dry|ok|okay|clear|clean) /.test(` ${bare.replace(/^(?:ok|okay)$/, '')} `)) return null;   // a mended one, or "the drip looks good"
      if (where.beds?.length > 1 && (kind.length > 1 || (/ puddles? /.test(rest) && / leak(?:s|ing)? /.test(rest)))) return null;   // two leaks, and a bed for each
      if (phrases(t, PROBLEM_AS).out.some(k => !['leak', 'drySpot', 'puddle'].includes(k))) return null;                          // a leak, and something else seen
      if (YES.test(bare) || / (?:leak|leaks|leaking|spray|spraying|drip|dripping|puddle|found|yes|yeah) /.test(rest) || (where.beds && kind.length === 1)) return { do: 'answer', v: 'found', where, kind: kind.length === 1 ? kind[0] : '' };
      return null;
    },
    lwhere: placeOf,
    lkind(t) {
      const kind = phrases(t, KIND_AS).out;
      return kind.length === 1 && !NOT.test(t) ? only(kind[0]) : null;
    },
    mid: (t, q) => (q.crop && isOther(phrases(t, CROP_AS).out, k => k === q.crop) ? null : oneOf('mid', t.replace(/ (?:by|at|in the) (?:noon|evening|night|morning) /, ' '))),
    soil: t => (NOT.test(t) ? null : oneOf('soil', t)),
    open(t, q, bare) {
      const what = q.what && clean(q.what);
      if (what && isOther(phrases(t, PROBLEM_AS).out, k => PROBLEM_AS[k].some(p => what.includes(` ${p} `)))) return null;
      if (GONE.test(bare)) return only('gone');
      // "more" of a problem is worse and "less" is better, where nothing takes it back
      const got = oneOf('open', t.replace(/ more or less | than (?:last week|last monday|before) /g, ' ').replace(/ more /, ' worse ').replace(/ less /, ' better '));
      // gone closes it for good, so nothing may stand beside it: "pretty much gone" is not gone
      return got?.v === 'gone' && phrases(phrases(t, ONE_OF.open).rest, PROBLEM_AS).rest.split(' ').some(w => w && w !== '#' && !PLAIN.has(w)) ? null : got;
    },
    new(t, q, bare, p) {
      if (NONE.test(bare)) return only('none');
      if (/^(?:yes|yeah|yep|yes i did|i did)$/.test(bare)) return only('yes');
      return findOnly(t, q, bare, p);
    },
    group: findOnly,
    more: findOnly,
    find: (t, q, bare, p) => (YES.test(bare) || /^(?:next|thats it)$/.test(bare) ? only('yes') : findOnly(t, q, bare, p)),
    photos: (t, q, bare) => (/^(?:thats all|thats enough|enough|done|next|no more|thats it|im done)$/.test(bare) ? only('done') : null),
    unnamed: (t, q, bare) => (/^(?:new|new photos|take new photos|a new one)$/.test(bare) ? only('new') : null),
    guess: (t, q, bare, p) => READ.names(t, q, bare, p),
    names: (t, q, bare, p) => (/^(?:unknown|leave it unknown|leave it|keep it unknown|i dont know|not sure|no idea|skip|skip it)$/.test(bare) ? only('unknown') : findOnly(t, q, bare, p)),
    much(t, q, bare, p) {
      const got = findOnly(t, q, bare, p);
      return got || (place(t, q)?.much ? placeOf(t, q, bare, p) : null);
    },
    where: (t, q, bare, p) => findOnly(t, q, bare, p) || placeOf(t, q, bare, p),
    lowered(t, q, bare) {
      if (phrases(t, PROBLEM_AS).out.length) return null;   // "whitefly in bed 1" names a bed, and no rows that were lowered
      if (/^(?:only some|some|some of them|some rows|just some|part|partly|only some rows|not all|not all of them)$/.test(bare)) return only('some');
      const but = / (?:but|except) /.test(t), rows = / beds? | rows? | left | right /.test(t) || but ? onlyRows(t, q) && rowsIn(t, q) : null;
      if (rows) return NOT.test(t) ? null : { do: 'answer', v: 'rows', rows };
      if (/^(?:(?:yes )?(?:all|both|all of them|both of them|every row|all the rows|both rows|all done|done))$/.test(bare)) return only('yes');
      return yesNo(bare);
    },
    lowrows(t, q, bare) {
      if (phrases(t, PROBLEM_AS).out.length) return null;
      if (/^(?:none|no|nothing)$/.test(bare)) return only('none');
      const rows = NOT.test(t) || !onlyRows(t, q) ? null : rowsIn(t, q);
      return rows ? { do: 'answer', v: 'rows', rows } : null;
    },
    done(t, q, bare) {
      if (/^(?:all|all done|all of them|theyre all done|they are all done|both|both done|everything|yes all of them)$/.test(bare)) return only('all');
      if (/^(?:none|none of them|none of them yet|nothing|neither)$/.test(bare)) return only('none');
      if (/^(?:done|its done|thats done|yes its done|yes done|finished|it is)$/.test(bare)) return only('yes');
      return yesNo(bare);
    },
    worked: t => oneOf('worked', t.replace(/ last week(?:s move)? /, ' ')),
    set: (t, q, bare) => (/^(?:no|nope)$/.test(bare) || / (?:not setting|arent setting) /.test(t) ? null : oneOf('set', t)),
    move(t, q, bare) {
      if (q.kind !== 'move') return yesNo(bare);
      if (/ (?:other ways?|another way|something else|other options|what else) /.test(t)) return only('other');
      if (/^(?:no )?(?:not this week|no move|skip it|skip|leave it|leave it as it is)$/.test(bare)) return only('no');
      return yesNo(bare) || (refused(t) ? null : wayOf(t, q));
    },
    ways(t, q, bare) {
      if (/^(?:none|none of them|no|not this week|no move|neither)$/.test(bare)) return only('no');
      return refused(t) ? null : wayOf(t, q);
    },
    also: (t, q, bare, p) => (/^(?:add (?:a|one|another)(?: job| one)?|add|one more|another(?: one)?|i have (?:a|another) job)$/.test(bare) ? only('add') : readReview(t, q, bare, p)),
    todo(t, q, bare) {
      if (q.text) return yesNo(bare);
      return /^(?:nothing|never mind|nevermind|no|cancel|go back|back|none)$/.test(bare) ? only('back') : null;   // any other words are the job
    },
    end: (t, q, bare) => (/^(?:next|next house|go on|lets go|walk it|ready|im ready|im here)$/.test(bare) || (q.next && t.includes(clean(q.next))) ? only('yes') : yesNo(bare)),
    walked: (t, q, bare) => (/^(?:next|go on|see the move)$/.test(bare) ? only('yes') : yesNo(bare)),
    lab(t, q, bare, p) {
      if (q.kind !== 'disease') return NOT.test(t) ? null : oneOf('lab', t);
      if (/^(?:nothing|nothing clear|none|no|they found nothing|inconclusive)$/.test(bare)) return only('none');
      return findOnly(t, q, bare, p);
    },
    labfig(t, q, bare, p) {
      if (/^(?:none|no figures|leave them out|skip|skip them)$/.test(bare)) return only('none');
      const all = / (?:less|more|under|over|below|above) /.test(t) ? null : numbers(p);
      return all?.length === 3 && all[2] > all[1] ? only(all) : null;
    },
    labother: (t, q, bare, p) => (NONE.test(bare) ? only('none') : findOnly(t, q, bare, p)),
    labname: findOnly,
    houses(t, q) {
      const hits = q.houses.filter(x => t.includes(clean(x.name)) || t.includes(clean(x.name.replace(/ b$/i, ' be'))));
      return hits.length === 1 ? only(hits[0].id) : null;
    },
    out: (t, q, bare) => (q.other && t.includes(clean(q.other)) ? only('yes') : yesNo(bare)),
    review: readReview
  };
  const refused = t => NOT.test(t.replace(/ (?:more|less) /g, ' '));   // "more fruit" is a way to steer
  const wayOf = (t, q) => {
    const id = wayIn(t, q.ways || []);
    return id ? only({ way: id }) : null;
  };
  /** The whole house said back: a yes or a save keeps it, and a crop with another word changes that crop. */
  function readReview(t, q, bare, p) {
    if (SAVE.test(bare) || (YES.test(bare) && !q.change)) return only('yes');   // "What should I change?" is no question for a yes
    if (NO.test(bare)) return only('no');
    return phrases(t, CROP_AS, q.crops || []).out.length ? readLook(t, q, bare, p) : null;
  }

  // ── what every page knows ──
  const STOP = /^(?:stop|stop listening|stop talking|stop there|thats enough|quit|end|be quiet|quiet)$/;
  const WAIT = /^(?:wait|wait a (?:second|sec|minute)|hold on|hang on|pause|(?:give me |just )?(?:one|a) (?:second|sec|minute|moment))$/;
  const REPEAT = /^(?:repeat|repeat that|say (?:that|it) again|again|what|pardon|come again|what did you say|sorry what)$/;
  const BACK = /^(?:back|go back|previous|previous question)$/;
  const SCRATCH = /^(?:scratch (?:that|it)|undo|undo (?:that|it)|take (?:that|it) (?:back|out|off)|delete that|cancel that|forget that)$/;
  const NEXT = /^(?:next|go on|carry on|keep going|next (?:one|page|question)|move on)$/;
  const UNSURE = /^(?:not sure|im not sure|i dont know|dunno|no idea|hard to say|cant tell|i cant tell|let me (?:look|see|check)|im (?:looking|checking)|unknown)$/;
  const STRANGE = /^(?:(?:whats|what is) (?:this|that|it)|i dont know what (?:this|it) is|(?:not sure|no idea) what (?:this|it) is|something (?:else|weird|strange)|photo|photos|(?:take )?a photo|take a picture|a picture)$/;
  const ASKS = /^(?:whats|what is|what are|what does|what do|describe|tell me|how does|define)\b/;
  const FIX = /^(?:no|nope|actually|sorry|wait|make that|make it|change that to|change it to|change that|i said|i meant|i mean)\b ?(?:no |wait |i said |i meant |i mean |make that |make it |its |theyre )*/;

  /** The pages that keep a problem for later: it is no answer to them. */
  const EARLY = ['look', 'signs', 'stem', 'mid', 'open', 'soil', 'lowered', 'done', 'review', 'also'];
  /** This page's own "no": it answers the open question, and puts nothing right. */
  const isNo = r => r?.do === 'answer' && (['no', 'none'].includes(r.v) || (Array.isArray(r.v) && !r.v.length));
  const opensNo = (page, bare) => Object.values(ONE_OF[page] || {}).flat().some(as => as.startsWith('no ') && (bare + ' ').startsWith(as + ' '));
  /** What was said from its nth word on, with its pauses. */
  function fromWord(p, n) {
    const words = p.trim().split(' ');
    let i = 0;
    for (; i < words.length && (n > 0 || words[i] === ','); i++) if (words[i] !== ',') n--;
    return words.slice(i).join(' ');
  }

  /**
   * What was said to an open question q ({ page, … } with that page's facts), or null where it does not fit:
   *   { do: 'answer', v, … }          an answer to this page
   *   { do: 'find', codes, where }    a problem, with as much of where and how much as was said; { do: 'which', of, where } a name that fits two
   *   { do: 'place', where }          only the place, or how much
   *   { do: 'stop' | 'wait' | 'repeat' | 'back' | 'scratch' | 'next' | 'unsure' | 'strange' }
   *   { do: 'what', say }             "what's lush?": the sentence that answers it, or { code } for a problem's own words
   *   { do: 'fix', text, sure }       "no, lush": to the question before this one, for whoever holds that question to read; sure where the grower
   *                                   said so ("I meant …")
   */
  function hear(q, text) {
    const p = paced(text), t = unpaced(p), bare = bareOf(t);
    if (!bare) return null;
    if (STOP.test(bare)) return { do: 'stop' };
    if (WAIT.test(bare)) return { do: 'wait' };
    if (q.page === 'todo') return READ.todo(t, q, bare) || (q.text ? null : { do: 'answer', v: 'text', text: cap(String(text).replace(/\s+/g, ' ').trim().replace(/[.!]$/, '')) });
    if (REPEAT.test(bare)) return { do: 'repeat' };
    if (/^(?:the back|at the back|back)$/.test(bare) && /^l?where$/.test(q.page)) return { do: 'place', where: { spots: ['back'] } };
    if (BACK.test(bare)) return { do: 'back' };
    if (SCRATCH.test(bare)) return { do: 'scratch' };
    if (q.between) {
      q = { ...q, bed: q.bed || Boolean(q.where?.beds) };
      const { out, rest } = phrases(t, BETWEEN[q.between].as);
      return out.length === 1 && !denied(p) ? { do: 'find', codes: out, where: place(rest, q, t) || {} } : problem(t, q, p);
    }
    if (ASKS.test(bare) && !STRANGE.test(bare)) return tell(t, q);
    // "the tape looks good" is said of the watering, and is no word for the plants, the soil or a problem; "moist under the tape" is one
    const part = ['open', 'mid', 'soil'].includes(q.page) ? Object.values(KIND_AS).flat().map(as => t.indexOf(` ${as} `)).filter(i => i >= 0) : [];
    const aside = beside(t) || (part.length > 0 && !oneOf(q.page, t.slice(0, Math.min(...part) + 1)));
    const mine = aside ? null : READ[q.page]?.(t, q, bare, p) || null;
    const fix = q.before && FIX.exec(bare), after = fix ? bare.slice(fix[0].length) : '';
    // "No, it's worse" is a sentence of its own, and answers a question that gave the words; "no, worse" puts right the one before
    if (after && ['open', 'mid', 'soil'].includes(q.page) && /^(?:no|nope) (?:its?|theyre|they|theyve|still|the|those|that|thats)\b/.test(bare)) {
      const plain = hear({ ...q, before: false }, bare.replace(/^(?:no|nope) /, ''));
      if (plain?.do === 'answer') return plain;
    }
    const didnt = q.page === 'worked' && mine?.v === 'didnt' && READ.worked(` ${after} `)?.v === 'didnt';   // "no, it didn't", and not "no, balanced"
    if (after && !didnt && !NO_THING.test(p) && !isNo(mine) && !NONE.test(bare) && !UNSURE.test(bare) && !STRANGE.test(bare) && !opensNo(q.page, bare)) {
      if (YES.test(after)) return /^no/.test(bare) ? null : hear({ ...q, before: false }, after);
      if (NO.test(after) || NONE.test(after)) return hear({ ...q, before: false }, after);   // "actually, no" is to the question that is open
      return { do: 'fix', text: fromWord(p, t.slice(0, t.indexOf(bare) + fix[0].length).trim().split(' ').length), sure: / (?:said|meant?|make|change) /.test(` ${fix[0]} `), mine };
    }
    if (mine) return mine;
    if (STRANGE.test(bare)) return { do: 'strange' };
    if (UNSURE.test(bare)) return { do: 'unsure' };
    if (NEXT.test(bare)) return { do: 'next' };
    if (beside(t)) return null;
    // a problem seen before its page is reached is kept for it; a crop looked at early the same
    return EARLY.includes(q.page) ? problem(t, q, p) : null;
  }

  // ── what she says ──
  /** The same words and stem sizes as the page shows: the figures the planner steers by are in the crop guide. */
  const TOMATO_TELL = ['Spindly is small, pale leaves, and a stem under 8 millimeters.', 'Lean is flowers up near the tip, and a stem of 8 or 9 millimeters.', 'Balanced is leaves that open by noon, and a stem of 10 to 12 millimeters.',
    'Lush is when the top’s starting to curl, and the stem’s 13 or 14 millimeters.', 'Bullish is a top curled tight, and a stem of 15 millimeters or more.'];
  const LOOK_TELL = {
    tomato: TOMATO_TELL,
    cherry: ['Spindly is a thin stem, and small, pale leaves.', 'Lean is a stem that’s a little thin, with flowers near the tip.', 'Balanced is leaves that open by noon, and a top that isn’t curled.',
      'Lush is a stem getting thicker, and a top starting to curl.', 'Bullish is a thick stem, and a top curled tight.'],
    cucumber: ['Spindly is a thin tip, with long gaps between the leaves.', 'Lean is a tip that’s a little thin, and gaps a little long.', 'Balanced is even gaps, and strong tendrils.',
      'Lush is a tip getting thicker, and gaps getting short.', 'Bullish is a thick, bunched tip, and very big leaves.'],
    pepper: ['Spindly is small leaves, and small, weak flowers.', 'Lean is leaves a little small, and a thin stem.', 'Balanced is even leaves, and strong white flowers.',
      'Lush is leaves getting big, and a stem getting thicker.', 'Bullish is big, dark leaves, and large flowers.']
  };
  const SIGN_TELL = {
    curl: 'Curled tops are leaves at the tip that roll in and stay rolled.', pale: 'Pale flowers are larger and paler than the ones below them.', shoot: 'A sucker here is a leafy shoot growing out of a cluster.',
    small: 'Small flowers are weak, with only a few to a cluster.', pale2: 'Pale new leaves are when the newest leaves are the palest.'
  };
  const WORD_TELL = {
    mid: { firm: 'Firm is when they held out at one o’clock.', flagged: 'Flagged is limp at one o’clock, and firm again by seven.', limp: 'Limp is limp at one o’clock, and not back by seven.' },
    soil: { dry: 'Dry is when it falls apart in your hand.', moist: 'Moist is when it holds a ball.', wet: 'Wet is when water runs out of it.' },
    much: { few: 'A few is one plant here, and one there.', patches: 'Patches is several together, with clean ones between.', widespread: 'Most is nearly every plant you look at.' }
  };
  function tell(t, q) {
    const look = looksIn(t);
    if (look.length === 1) {
      const crop = phrases(t, CROP_AS).out[0] || (CROPS.includes(q.crop) ? q.crop : 'tomato');
      return { do: 'what', say: LOOK_TELL[crop][LOOK[look[0]] + 2] };
    }
    const signs = q.page === 'signs' ? signsIn(t, q.look) : [];
    if (signs.length === 1) return { do: 'what', say: SIGN_TELL[signs[0]] };
    for (const [page, as] of [['mid', ONE_OF.mid], ['soil', ONE_OF.soil], ['much', MUCH_AS]]) {
      const got = q.page === page ? phrases(t, as).out : [];
      if (got.length === 1) return { do: 'what', say: WORD_TELL[page][got[0]] };
    }
    const got = problem(t, q);
    return got?.do === 'find' && got.codes.length === 1 ? { do: 'what', code: got.codes[0] } : null;
  }
  /** A problem's own words on its page, as sentences: "Thrips. Thin yellow or brown. Silver streaks." */
  const tellProblem = (name, line) => `${ended(cap(name))} ${line}`.trim();

  const LOOKS = 'Spindly, lean, balanced, lush or bullish?';
  const SIGNS = { 1: 'Do you see curled tops, pale flowers or suckers?', '-1': 'Do you see small flowers or pale new leaves?' };
  const SIGNS_AGAIN = { 1: 'Curled tops, pale flowers, suckers, or none?', '-1': 'Small flowers, pale new leaves, or neither?' };
  const STEMS = ['Now three stems, six inches below the tip. How thick is the first one?', 'And the second?', 'And the third?'];
  /**
   * What she asks on each page: ask(q) gives the sentences, and again(q) the same, once shorter. A page with no question of its own only says what
   * it shows (`tells`), and goes on.
   */
  const ASK = {
    look: { ask: q => (q.first ? [`How do the ${CROP_WORD[q.crop]} look?`, LOOKS] : [`And the ${CROP_WORD[q.crop]}?`]), again: () => [LOOKS] },
    signs: { ask: q => [SIGNS[Math.sign(q.look)]], again: q => [SIGNS_AGAIN[Math.sign(q.look)]] },
    stem: { ask: q => [STEMS[q.n]], again: () => ['How many millimeters?'] },
    leaks: { ask: q => [q.why && own(ended(q.why)), 'Do you see a leak?'], again: () => ['A leak, or no leak?'] },
    lwhere: { ask: q => [q.bed ? 'South, middle or north?' : 'Which bed is it in, and is that south, middle or north?'], again: q => [q.bed ? 'South, middle or north?' : 'Which bed, and south, middle or north?'] },
    lkind: { ask: () => ['Is it the tape, a fitting, an emitter or the header?'], again: () => ['Tape, fitting, emitter or header?'] },
    mid: { ask: q => [CROP_WORD[q.crop] ? `How did the ${CROP_WORD[q.crop]} hold up in the heat?` : own(ended(q.asked)), 'Firm, flagged or limp?'], again: () => ['Firm, flagged or limp?'] },
    soil: { ask: q => [own(ended(q.where)), 'Is it dry, moist or wet?'], again: () => ['Dry, moist or wet?'] },
    open: { ask: q => [own(`You had ${q.what}.`), 'Is it gone, better, the same or worse?'], again: () => ['Gone, better, the same or worse?'] },
    new: { ask: q => [q.more ? 'Anything else?' : q.inside ? 'Did you see anything new?' : 'Is there a leak, a dry spot or a puddle?'], again: () => ['Say what you saw, or say nothing.'] },
    group: { ask: () => ['What did you see?'], again: () => ['Say its name.'] },
    more: { ask: () => ['What did you see?'], again: () => ['Say its name.'] },
    find: { ask: () => ['Is this the one?'], again: () => ['Yes, or say its name.'] },
    photos: { ask: () => ['Press the green key for each photo. Say that’s all when you’re done.'], again: () => ['Press the green key for a photo, or say that’s all.'] },
    unnamed: { ask: () => ['Press the photo you mean.'], again: () => ['Press the photo you mean.'] },
    guess: { ask: q => ['Scout has guesses for your photos.', q.blight ? 'It could be late blight. Have a lab confirm that before you pull or spray anything.' : null, 'Which one is it? Say its name, or keep it unknown.'], again: () => ['Say its name, or say unknown.'] },
    names: { ask: () => ['What is it? Say its name, or leave it unknown.'], again: () => ['Say its name, or say unknown.'] },
    much: { ask: () => ['A few plants, patches, or most of them?'], again: () => ['A few, patches or most?'] },
    where: { ask: q => [q.bed ? 'South, middle or north?' : 'Which bed, and is it south, middle or north?'], again: q => [q.bed ? 'South, middle or north?' : 'Which bed, and south, middle or north?'] },
    lowered: { ask: () => ['Did you lean and lower the tomatoes?'], again: () => ['All the rows, some, or not today?'] },
    lowrows: { ask: () => ['Which rows did you do?'], again: () => ['Say the bed, and left or right.'] },
    done: { ask: q => [q.first ? (q.n === 1 ? 'There’s one job from last week.' : 'Now last week’s jobs.') : null, own(ended(q.job)), 'Is that done?'], again: () => ['Is that done, yes or no?'] },
    worked: { ask: q => [own(`Last week’s move was ${low(q.way)}.`), 'Did it work, partly work, or not?'], again: () => ['It worked, partly, or it didn’t?'] },
    set: { ask: () => ['Look at the newest clusters. Are the flowers setting, or dropping?'], again: () => ['Setting, or dropping?'] },
    move: { ask: q => [own(`This week’s move is ${low(q.way)}.`), q.how && own(ended(q.how)), 'Shall we use it?'], again: () => ['Shall we use it, yes or no?'], tells: q => [own(ended(q.word)), q.line && own(ended(q.line))] },
    ways: { ask: q => [own(`There’s ${list(q.ways.map(w => low(w.label)))}.`), 'Which one?'], again: () => ['Which one, or not this week?'], tells: q => [own(ended(q.line))] },
    also: { ask: q => [q.jobs.length ? own(`${q.jobs.length === 1 ? 'One job goes' : `${cap(SMALL[q.jobs.length] || String(q.jobs.length))} jobs go`} on Today. ${q.jobs.map(ended).join(' ')}`) : 'There are no jobs this week.', 'Shall I save it?'], again: () => ['Shall I save it, yes or no?'] },
    todo: { ask: q => (q.text ? [own(ended(q.text)), 'Shall I add it?'] : ['What’s the job?']), again: q => (q.text ? ['Shall I add it, yes or no?'] : ['Say the job, or say never mind.']) },
    end: { ask: q => [own(`${q.house} is done.`), own(`Shall we walk ${q.next}?`)], again: q => [own(`Walk ${q.next}, yes or no?`)], tells: q => [own(`${q.house} is done.`), 'That’s the whole walk.'] },
    walked: { ask: q => [own(ended(q.who)), 'Shall we go on to the move?'], again: () => ['Go on, yes or no?'] },
    lab: { ask: q => [own(ended(q.what)), q.kind === 'disease' ? 'What did the lab find?' : 'Does the report say low, in range or high?'], again: q => [q.kind === 'disease' ? 'Say the name, or say nothing clear.' : 'Low, in range or high?'] },
    labfig: { ask: () => ['What does your sample read, and what’s the range, from and to?'], again: () => ['Three figures, or say none.'] },
    labother: { ask: () => ['On the same report, is anything else low?'], again: () => ['Say which one, or say none.'] },
    labname: { ask: () => ['What did the lab name?'], again: () => ['Say its name.'] },
    houses: { ask: () => ['Which house shall we walk?'], again: () => ['Which house?'] },
    out: { ask: q => [own(ended(q.what)), own(q.other ? `Shall we walk ${q.other} instead?` : 'Shall we go back to the walk?')], again: q => [own(q.other ? `Walk ${q.other}, yes or no?` : 'Go back, yes or no?')] },
    review: { ask: q => [own(q.sum), 'Shall I save it?'], again: () => ['Shall I save it, yes or no?'] }
  };
  const asks = q => (q.between ? [BETWEEN[q.between].ask] : ASK[q.page].ask(q)).filter(Boolean);
  const asksAgain = q => (q.between ? [BETWEEN[q.between].ask] : ASK[q.page].again(q)).filter(Boolean);
  const tells = q => ASK[q.page].tells(q).filter(Boolean);

  // ── an answer said back ──
  const signList = ids => (ids.length ? `${cap(list(ids.map(id => SIGN_WORD[id])))}.` : 'None of those.');
  const WORDS = {
    mid: { firm: 'Firm.', flagged: 'Flagged.', limp: 'Limp.' }, soil: { dry: 'Dry.', moist: 'Moist.', wet: 'Wet.' }, open: { gone: 'Gone.', better: 'Better.', same: 'The same.', worse: 'Worse.' },
    worked: { worked: 'It worked.', partly: 'Partly.', didnt: 'It didn’t work.' }, set: { setting: 'Setting.', dropping: 'Dropping.' }, leaks: { none: 'No leak.', found: 'A leak.' }, lkind: KIND_WORD,
    lab: { low: 'Low.', 'in-range': 'In range.', high: 'High.', none: 'Nothing clear.' }, new: { none: 'Nothing new.', all: 'That’s all of them.' }, lowered: { yes: 'All leaned and lowered.', no: 'Not today.' },
    done: { yes: 'Done.', no: 'Not yet.', all: 'All done.', none: 'None of them yet.' }, move: { yes: 'Okay, we’ll use it.', no: 'Okay, not this week.' }, names: { unknown: 'We’ll leave it unknown.' }, labother: { none: 'Nothing else.' }
  };
  const word = (page, v) => WORDS[page][v];
  const lookWord = look => `${cap(LOOK_WORD[look])}.`;
  const lookOf = (crop, look) => `The ${CROP_WORD[crop]} are ${LOOK_WORD[look]}.`;
  const stemWord = mm => (sizeWord(mm) === String(mm) ? own(`${mm}.`) : `${cap(sizeWord(mm))}.`);
  const middleWord = mm => (sizeWord(mm) === String(mm) ? own(`The middle one is ${mm}.`) : `The middle one is ${sizeWord(mm)}.`);
  /** Beds and their parts as they are said: "bed 2, south", "beds 2 and 3, middle and north". */
  function placeWord(labels, spots = []) {
    const beds = labels.every(x => /^\d+$/.test(x)) ? `${labels.length > 1 ? 'beds' : 'bed'} ${list(labels)}` : list(labels);
    return [labels.length ? beds : '', spots.length === SPOTS.length ? 'from end to end' : list(SPOTS.filter(s => spots.includes(s)).map(s => SPOT_WORD[s]))].filter(Boolean).join(', ');
  }
  const foundWord = (name, much, where) => own(`${cap([name, much && MUCH_WORD[much], where].filter(Boolean).join(', '))}.`);

  const SAID = {
    miss: 'Sorry, I didn’t get that.', wait: 'I’ll wait. Press me to talk, or press an answer.', time: 'Take your time. Press me when you’re ready.', deaf: 'I can’t hear you here, so press the answers. I’ll keep asking.', stop: 'We’ll stop there.', saved: 'Saved.',
    back: 'Okay, back one.', skip: 'No stems, then.', scratch: 'I’ve taken that back.', nothing: 'There’s nothing to take back yet.', needs: 'That one needs an answer first.', unsaved: 'That isn’t saved yet. Look at the page.', later: 'Got it. I’ll put that down with the problems.',
    photo: 'I’ll need a photo for that.', unknown: 'I don’t know that one here.', change: 'What should I change? Say a crop and its word, or go back.', twice: 'Two valves water that bed. Press the one that leaks.', far: 'That’s a long way from the last one. Say it once more.', offer: 'Press the rows you did.',
    noBed: 'That bed isn’t in this house.', dryBed: 'No valve here waters that bed.', noValve: 'I can’t put down a leak here. No valve waters these beds yet.', stands: 'What was down before stands as well.', hands: 'Press what you need.', own: 'Going in needs a press.'
  };

  const STEM_SIZES = Array.from({ length: 33 }, (_, i) => 4 + i / 2);
  /** Every sentence that is the same words each time, once: what is recorded beforehand. What a problem looks like is left out: it is kept the first time it is asked. */
  function stock() {
    const out = new Set(Object.values(SAID)), add = parts => parts.forEach(p => typeof p === 'string' && p && out.add(p));
    for (const crop of CROPS) {
      add([...ASK.look.ask({ crop, first: true }), ...ASK.look.ask({ crop }), ...ASK.mid.ask({ crop }), ...LOOK_TELL[crop]]);
      for (const look of Object.values(LOOK)) add([lookWord(look), lookOf(crop, look)]);
    }
    for (const look of [1, -1]) {
      add([SIGNS[look], SIGNS_AGAIN[look]]);
      const ids = look > 0 ? ['curl', 'pale', 'shoot'] : ['small', 'pale2'];
      for (let bits = 0; bits < 1 << ids.length; bits++) add([signList(ids.filter((_, i) => bits & (1 << i)))]);
    }
    add([...STEMS, ...STEM_SIZES.flatMap(mm => [stemWord(mm), middleWord(mm)])]);
    // each page's other sentences, by the facts that change them
    const facts = { n: 1, look: 1, crop: 'tomato', jobs: [], ways: [], houses: [], what: '-', way: '-', word: '-', where: '-', job: '-', sum: '-', house: '-', who: '-' };
    for (const page of Object.keys(ASK)) {
      for (const more of [{}, { first: true }, { first: true, n: 2 }, { more: true }, { inside: true }, { bed: true }, { text: '-' }, { kind: 'disease' }, { next: '-' }]) add([...ASK[page].ask({ ...facts, ...more }), ...ASK[page].again({ ...facts, ...more })]);
      if (ASK[page].tells) add(ASK[page].tells({ ...facts, line: '-' }));
    }
    for (const page of Object.values(WORDS)) add(Object.values(page));
    for (const page of Object.values(WORD_TELL)) add(Object.values(page));
    add([...Object.values(SIGN_TELL), ...Object.values(BETWEEN).map(x => x.ask)]);
    return [...out];
  }

  return {
    PAGES: Object.keys(ASK), EARLY, SPOTS, SAID, hear, asks, asksAgain, tells, tellProblem, stock, word, lookWord, lookOf, signList, stemWord, middleWord, placeWord, foundWord, sizeWord, own, cap, low, list, ended,
    LOOK_WORD, SIGN_WORD, CROP_WORD, SMALL
  };
});
