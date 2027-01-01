/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The farm walk: opening and saving, the frame every page stands in, which page comes next, the start, and the cards for what
 * stands outside the houses. The pages themselves are in walkplants, walkwater, walkfinds and walkweek. */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const E = root.LRFEngine;
  const A = root.LRFAdviceLog;
  const F = root.LRFCore;
  const K = root.LRFWalkLog;
  const Q = root.LRFEquipment;
  const Thumbs = root.LRFThumbs;
  const P = root.LRFParts;
  /** Scout asks the same pages out loud (js/walkvoice.js): it is told of each page as it is drawn, and presses that page's own keys. */
  const Voice = () => root.LRFWalkVoice;
  const { h, num } = UI;

  const book = () => F.waterFeedOf(App.state.engine);
  /** The book with the guesses Scout has sent back that the plan does not hold yet. */
  const heard = (of = book()) => (root.LRFScoutLook ? root.LRFScoutLook.settle(of) : of);
  const zoneTime = () => Q.farmTimeZone(App.state.plan);
  const today = () => Q.farmDayOf(Date.now(), zoneTime());
  const stamp = () => new Date().toISOString();
  const when = (at, parts) => new Date(at).toLocaleString('en-US', { timeZone: zoneTime(), ...parts });
  const clock = at => when(at, { hour: 'numeric', minute: '2-digit' }).replace(':00', '').toLowerCase();
  const daysBetween = (fromIso, toIso) => E.dayDiff(E.s2d(toIso), E.s2d(fromIso));
  const shortDate = iso => (A.dayOf(iso) ? E.s2d(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : '');
  const weekdayOf = iso => E.s2d(iso).toLocaleDateString('en-US', { weekday: 'long' });
  const cap = str => (str ? str[0].toUpperCase() + str.slice(1) : '');
  const low = str => (str ? str[0].toLowerCase() + str.slice(1) : '');
  const bed = id => 'Bed ' + (App.state.engine.bedOf(id)?.bed || id);
  /** The record says door, middle or back; the page says south, middle or north. `door` always means the south end: a house can have a door at each end. */
  const SPOT_WORDS = { door: 'South', middle: 'Middle', back: 'North' };
  const SPOT_ORDER = ['back', 'middle', 'door'];
  const spotOf = spot => SPOT_WORDS[spot] || cap(String(spot || ''));
  const place = row => bed(row.bedId) + ', ' + low(spotOf(row.spot));
  const stillMotion = () => Boolean(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const choice = (title, hint, press, more) => h('button.np-walk-choice', { type: 'button', onclick: press, ...(more || {}) }, h('b', title), hint ? h('small', hint) : null);
  const pictureSrc = path => root.LRF_BUNDLED?.pictures?.[path] || path;

  const GUARD_MS = 300;
  const STAGES = ['Plants', 'Water', 'Problems', 'Jobs', 'The move'];
  const STAGE = {
    look: 0,
    signs: 0,
    stem: 0,
    leaks: 1,
    lwhere: 1,
    lkind: 1,
    mid: 1,
    soil: 1,
    drain: 1,
    open: 2,
    new: 2,
    group: 2,
    more: 2,
    find: 2,
    much: 2,
    where: 2,
    photos: 2,
    lowered: 3,
    lowrows: 3,
    done: 3,
    worked: 4,
    set: 4,
    move: 4,
    ways: 4,
    also: 4,
    todo: 4,
    end: 4
  };
  const CROP_PAGES = ['look', 'signs', 'stem'];
  const HOUSE_PAGES = ['leaks', 'mid', 'soil', 'open', 'new', 'lowered', 'done', 'worked', 'set', 'move', 'also'];
  // On a helper's phone the walk is what they read in the house. The week's move, its answer and the week's jobs are the grower's.
  const CREW_PAGES = ['leaks', 'mid', 'soil', 'open', 'new', 'lowered', 'done'];
  const registry = new Map();

  function register(name, def) {
    if (!name || !def || typeof def.render !== 'function') {
      throw Error('Walk page needs a name and a render function.');
    }
    registry.set(name, def);
  }

  function has(name) {
    return registry.has(name);
  }
  const names = () => [...registry.keys()];

  const WORDS = ['Spindly', 'Lean', 'Balanced', 'Lush', 'Bullish'];
  const CROP_ORDER = ['tomato', 'cherry', 'cucumber', 'pepper'];
  const CROPS = {
    tomato: { key: 'tomato', name: 'Full-size tomatoes', short: 'Full size', many: 'full size', strip: 'full', tomato: true },
    cherry: { key: 'cherry', name: 'Cherry tomatoes', short: 'Cherry', many: 'cherries', strip: 'cherry', tomato: true },
    cucumber: { key: 'cucumber', name: 'Cucumbers', short: 'Cucumbers', many: 'cucumbers', strip: 'cucumber', tomato: false },
    pepper: { key: 'pepper', name: 'Peppers', short: 'Peppers', many: 'peppers', strip: 'pepper', tomato: false }
  };
  /** Words to look for only: the figures the planner steers by are in the crop guide. */
  const TOMATO_SAY = ['Small, pale leaves. Stem under 8 mm.', 'Flowers near the tip. Stem 8 to 9 mm.', 'Leaves open by noon. Stem 10 to 12 mm.', 'Top starting to curl. Stem 13 or 14 mm.', 'Top curled tight. Stem 15 mm or more.'];
  const daysAgo = n => (n === 0 ? 'today' : n === 1 ? '1 day ago' : n + ' days ago');
  /** Every question's words in one place: the pages show them, and Scout can say them (#1217). */
  const ASK = {
    look: {
      ask: crop => `How do most ${crop.name.toLowerCase()} look?`,
      say: {
        tomato: TOMATO_SAY,
        cherry: ['Thin stem. Small, pale leaves.', 'Stem a little thin. Flowers near the tip.', 'Leaves open by noon. Top not curled.', 'Stem thickening. Top starting to curl.', 'Thick stem. Top curled tight.'],
        cucumber: ['Thin tip. Long gaps between leaves.', 'Tip a little thin. Gaps a little long.', 'Even gaps. Strong tendrils.', 'Tip thickening. Gaps getting short.', 'Thick, bunched tip. Very big leaves.'],
        pepper: ['Small leaves. Small, weak flowers.', 'Leaves a little small. Thin stem.', 'Even leaves. Strong white flowers.', 'Leaves getting big. Stem thickening.', 'Big, dark leaves. Large flowers.']
      }
    },
    signs: {
      ask: crop => `Press any you see on the ${crop.many}`,
      signs: {
        curl: ['Curled tops', 'Leaves at the tip roll in and stay rolled.'],
        pale: ['Pale flowers', 'Larger and paler than the ones below.'],
        shoot: ['Suckers', 'A leafy shoot growing out of a cluster.'],
        small: ['Small flowers', 'Small, weak, few to a cluster.'],
        pale2: ['Pale new leaves', 'The newest leaves are the palest.']
      }
    },
    stem: { ask: '6 in. below the tip', all: 'The middle of the three' },
    leaks: { word: 'Any leaks?', line: 'Look for a spray, a drip or a puddle.', words: ['No leak', 'Found one'] },
    lwhere: { ask: 'Where is the leak?', word: 'Touch the spot', line: 'Anywhere on your beds.', rose: 'Blue is where the meter rose.' },
    where: {
      word: 'Where is it?',
      line: 'Slide along a bed for a longer stretch.',
      again: 'Touch it again to take it off.',
      key: 'Touch the spot above',
      places: n => n + ' places',
      sample: { tissue: 'Tissue sample taken', disease: 'Sent to a lab' },
      asked: 'Asked about until the result is back.'
    },
    lkind: { word: 'What kind?', line: 'Press the one it looks like.' },
    mid: {
      ask: crop => `How do the ${crop} hold up in the heat?`,
      word: 'How were they?',
      codes: ['firm', 'flagged', 'limp'],
      words: ['Firm', 'Flagged', 'Limp'],
      say: ['Held out at 1 pm.', 'Limp at 1 pm, firm again by 7 pm.', 'Limp at 1 pm, not back by 7 pm.']
    },
    soil: {
      ask: (bedName, spotName) => `Squeeze the soil by the ${spotName ? 'meter in ' + bedName + ', ' + spotName : bedName + ' meter'}`,
      word: 'Dry or wet?',
      line: (reads, others) => `Its meter reads ${reads}%, the others near ${others}%.`,
      codes: ['dry', 'moist', 'wet'],
      words: ['Dry', 'Moist', 'Wet'],
      say: ['Falls apart.', 'Holds a ball.', 'Water runs out.']
    },
    open: {
      ask: (name, where) => name + (where ? ' in ' + where : ''),
      word: 'Is it better?',
      codes: ['gone', 'better', 'same', 'worse'],
      words: ['Gone', 'Better', 'Same', 'Worse'],
      say: { gone: 'Asked no more after today.', again: 'Asked again next Monday.', job: 'It gets a job this week.' },
      found: day => 'Found ' + day,
      lab: days => (days > 1 ? days + ' days at the lab' : days ? '1 day at the lab' : 'Sent to the lab today'),
      said: { low: 'The lab says low', 'in-range': 'The lab says in range', high: 'The lab says high', named: 'Named by the lab', none: 'The lab found nothing clear' }
    },
    lab: {
      ask: where => `Tissue sample${where ? ', ' + where : ''}. What does it say?`,
      line: 'The report prints the word beside it.',
      codes: ['low', 'in-range', 'high'],
      words: ['Low', 'In range', 'High'],
      say: [() => 'The feed is unchanged.', cause => `Then something else ${cause}.`, () => 'Not short of it. Something else.'],
      cause: {
        nDef: 'pales the leaves', pDef: 'turns the leaves purple', kDef: 'scorches the edges', yellowLower: 'yellows the leaves', feDef: 'pales the new leaves',
        mnDef: 'mottles the leaves', bDef: 'kills the tips', caDef: 'burns the new leaves', sDef: 'pales the new leaves'
      },
      fig: {
        ask: (name, percent) => `${name} on the report, ${percent ? 'percent' : 'ppm'}`,
        word: 'Three figures',
        line: 'Press a box and type it.',
        boxes: ['Your sample', 'Range from', 'Range to'],
        read: 'Read from your three figures.',
        turned: 'The range runs from its low figure to its high one.',
        much: figure => figure + '%?',
        meant: (name, figure) => `Not likely for ${name.toLowerCase()}. Did you mean ${figure}?`
      },
      other: {
        ask: 'On the same report, is one of these low?',
        none: 'None of these',
        line: { 'in-range': name => name + ' is in range.', high: name => name + ' is high.' },
        key: name => name + ' is low'
      },
      found: {
        ask: where => `What did the lab find${where ? ' in ' + where : ''}?`,
        word: 'What is it?',
        thought: name => `You thought it was ${name}.`,
        saw: name => `You saw ${name}.`,
        unnamed: 'You left it without a name.',
        same: 'The lab says what you thought.',
        key: name => 'Name it ' + name,
        clear: 'Nothing clear',
        clearLine: 'It keeps the name you gave it.'
      },
      named: { ask: where => `What did the lab name${where ? ' in ' + where : ''}?`, word: 'Another name', line: 'Press its name.' },
      act: { lateBlight: 'It spreads in days. Call it in today.' },
      card: {
        tissue: where => `Tissue sample from ${where}.`,
        disease: where => `Sample from ${where}.`,
        back: where => `Back from the lab. ${where}.`,
        not: name => 'Not ' + name,
        change: 'Change the result'
      }
    },
    next: { word: 'Next walk', now: 'Walk now', due: 'This week’s, not walked yet' },
    photos: {
      key: 'Photo',
      ask: 'Something you can’t name',
      shots: [['Close up', 'Fill the frame.'], ['Whole leaf', 'Or the fruit, from an arm’s length.'], ['Underneath', 'Turn the leaf over.']],
      take: n => 'Take photo ' + n,
      again: 'Take it again',
      enough: 'That’s all',
      word: n => n + ' photos',
      line: 'You can name it later, or leave it unknown.',
      keep: 'Keep the photos',
      send: 'Send to Scout',
      today: { ask: 'Not named yet', word: 'Your photos', line: 'Press one to change it.', guessed: 'Press it for Scout’s guesses.', key: 'Take new photos' }
    },
    names: {
      open: 'Name the photos',
      own: 'Name it',
      which: { ask: 'Not named yet', word: 'Which one?', line: 'Press the photo you can name.', key: 'Press a photo' },
      ask: (day, where) => cap([where, 'found ' + day].filter(Boolean).join(', ')),
      word: 'What is it?',
      line: 'Press where you saw it.',
      leave: 'Leave it unknown',
      key: 'Name it that',
      scout: {
        looking: 'Scout is looking at your photos.',
        queued: 'Waiting for signal. They go to Scout by themselves.',
        away: 'Sent to Scout. No answer has come yet.',
        answered: 'Scout has guesses for your photos.',
        see: 'See the guesses',
        most: name => 'Scout: ' + name,
        short: { looking: 'Scout is looking', queued: 'Waiting for signal', failed: 'Scout couldn’t say' }
      }
    },
    guess: {
      word: 'Scout’s best guesses',
      line: 'Nothing is named until you press “That’s it”.',
      yours: 'Your photos',
      change: 'Change the photos or the bed',
      made: 'The pictures beside the names are illustrations.',
      check: 'Check',
      photo: 'Send Scout another photo',
      fruit: 'Send Scout a green fruit',
      other: 'Another name',
      leave: 'Keep it unknown',
      off: 'Press a name above',
      key: 'That’s it'
    },
    new: { ask: 'Press where you see it', word: 'Anything new?', more: 'Anything else?', line: 'Pests, spots, a leak, a dry spot.', outside: 'A leak, a dry spot, a puddle.' },
    lowered: {
      part: 'Lean and lower',
      job: 'Lean and lower',
      cover: cherry => `pictures/walk-lower-${cherry ? 'cherry' : 'full'}.webp`,
      words: {
        ask: 'Leaned and lowered?',
        done: 'Leaned and lowered',
        alt: { full: 'A row of full-size tomatoes, leaned and lowered', cherry: 'A row of cherry tomatoes, leaned and lowered' },
        today: day => 'Today, ' + day,
        some: 'Only some rows',
        change: 'Change the rows',
        not: 'Not today',
        all: n => (n === 1 ? 'The one row' : n === 2 ? 'Both rows' : `All ${n} rows`),
        yes: n => (n === 1 ? 'Yes' : n === 2 ? 'Yes, both rows' : `Yes, all ${n} rows`),
        rest: n => (n === 1 ? 'Yes, the last row' : `Yes, the other ${n} rows`),
        left: (n, of) => `${n} of ${of} rows left.`,
        /** The days since each row was lowered, null for a row with none: most rows' first, then the ones that differ. */
        last: days => {
          const known = days.filter(d => d != null), never = days.length - known.length;
          if (!known.length) return 'No day written down yet.';
          const groups = [...new Set(known)].map(d => [d, known.filter(x => x === d).length]).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
          const count = n => (n === 1 ? 'One row' : n + ' rows');
          const said = groups.length > 2 ? `Last done ${Math.min(...known)} to ${Math.max(...known)} days ago.`
            : `Last done ${daysAgo(groups[0][0])}.` + (groups[1] ? ` ${count(groups[1][1])}, ${groups[1][0]}.` : '');
          return said + (never ? ` ${count(never)}, no day yet.` : '');
        },
        /** With nothing left to do: the rows by the day each was lowered, the newest first. */
        when: days => {
          const groups = [...new Set(days)].sort((a, b) => a - b).map(d => [d, days.filter(x => x === d).length]);
          return groups.length === 1 ? `${ASK.lowered.words.all(days.length)}, ${daysAgo(groups[0][0])}.` : groups.map(([d, n]) => `${n === 1 ? '1 row' : n + ' rows'} ${daysAgo(d)}`).join(', ') + '.';
        },
        sides: ['Left', 'Right'],
        row: n => 'Row ' + n,
        which: 'Which rows did you lean and lower?',
        touch: 'Touch a row',
        was: days => {
          const known = days.filter(d => d != null), from = Math.min(...known), to = Math.max(...known);
          return !known.length ? 'No day written down yet.' : from === to ? `It was ${daysAgo(from)}.` : `It was ${from} ${to - from === 1 ? 'or' : 'to'} ${to} days ago.`;
        },
        of: (n, all) => `${n} of ${all} rows`,
        line: 'Touch a row when it’s done.',
        off: 'Touch one to take it off.',
        clear: 'Clear all',
        save: (n, all) => (n === 1 ? 'Save 1 row' : n === all && n > 2 ? `Save all ${n} rows` : `Save ${n} rows`),
        none: 'Save, none today',
        now: 'Today',
        ago: days => (days == null ? 'No day yet' : daysAgo(days)),
        saved: n => (n === 1 ? '1 row' : n + ' rows') + ' leaned and lowered',
        taken: n => (n === 1 ? '1 row' : n + ' rows') + ' not lowered today'
      }
    },
    done: { ask: 'What got done last week?', word: 'Press what’s done', line: 'The rest come back this week.', all: 'All done', allLine: 'Nothing comes back.' },
    worked: {
      ask: way => `${way}. Did last week’s move work?`,
      codes: ['worked', 'partly', 'didnt'],
      words: ['Worked', 'Partly', 'Didn’t'],
      pace: { 1: ['slow', 'growing slowly'], 0: ['on pace', 'on pace'], '-1': ['fast', 'growing fast'] },
      line: (was, now, since) => `${cap(was)} ${since}, and ${now} today.`
    },
    set: {
      ask: high => (high ? `The house reached ${high} °F. Are flowers setting?` : 'The house has been hot. Are flowers setting?'),
      word: 'The flowers',
      line: 'Look at the newest clusters.',
      codes: ['setting', 'dropping'],
      words: ['Setting', 'Dropping'],
      say: ['Small fruit behind the flowers.', 'Bare stalks and dry flowers.']
    },
    move: {
      none: 'No move',
      even: 'Everything looks balanced. Leave the house as it is.',
      once: looks => `${looks} for the first time. Two Mondays the same call for a move.`,
      stuck: 'Every way is ruled out this week.',
      why: 'Why not',
      ask: 'This week’s move',
      other: 'Other ways',
      not: 'Not this week',
      declined: way => `You said not this week. It would be: ${way}.`,
      choose: 'Choose a move',
      hand: 'A job by hand.',
      sent: 'Nothing is sent until you approve the week.',
      approved: 'This week’s water is approved already and stays as approved.',
      also: crops => `The ${crops} it too.`,
      chosen: way => `This week’s move: ${way}.`
    },
    ways: { ask: crop => `To bring the ${crop} back to balanced`, pace: crop => `To bring the ${crop} back to pace`, out: 'Not this week' },
    also: { ask: house => 'This week in ' + house, line: n => (n === 1 ? 'It goes' : 'They go') + ' on Today when you finish.', none: 'No jobs', off: 'What no longer applies is off the list.', again: 'Asked again next Monday' },
    todo: {
      ask: house => 'A job of your own in ' + house,
      word: 'Type the job',
      line: 'Press the white line.',
      say: 'Say the job',
      sayLine: 'Or press the white line and type.',
      add: 'Add this?',
      addLine: 'It goes on Today with the others.',
      field: 'Your job'
    },
    out: {
      part: 'Sprayed',
      until: time => 'Keep Out Until ' + time,
      unread: 'Keep Out Until Its Label Is Read',
      back: 'Back to the walk'
    },
    end: {
      word: house => house + ' done',
      jobs: n => (n ? `${n} ${n === 1 ? 'job is' : 'jobs are'} on Today.` : 'No jobs this week.'),
      again: 'Asked again next Monday',
      none: 'Nothing to ask again.',
      move: 'The move',
      left: owner => `${owner} has it, and picks the week’s move.`,
      walked: (who, when) => `${who} walked it ${when}`,
      waits: 'The move waits for you.',
      see: 'See the move'
    }
  };
  /** "You stopped at …", by page. */
  const STOPPED = { stem: 'stems', leaks: 'leaks', mid: 'midday', soil: 'soil', open: 'open problems', new: 'new problems', lowered: 'leaning and lowering', done: 'last week’s jobs', worked: 'last week’s move', set: 'fruit set', move: 'the move', also: 'this week’s list' };
  const STEM_DUE_DAYS = 12;
  const LAST_LOOK_DAYS = 14;
  const strips = {};

  function stripImage(name) {
    if (!strips[name]) {
      const im = new Image();
      im.src = pictureSrc('pictures/look-' + name + '.webp');
      strips[name] = im;
    }
    return strips[name];
  }

  function isGrapeTomato(eng, occ) {
    if (!occ || occ.crop !== 'tomato') return false;
    const crop = eng.crop(occ.cropId);
    const raw = (occ.cropId || '') + ' ' + (crop?.id || '') + ' ' + (crop?.name || '');
    return /grape/i.test(raw);
  }

  function cropKeyOf(eng, occ) {
    const key = F.moveCropOf(eng, occ);
    if (!key) return null;
    if (key === 'tomato' && isGrapeTomato(eng, occ)) return 'cherry';
    return key;
  }

  function bedOrderOf(eng, gardenId) {
    return new Map((eng.plan.beds || []).filter(b => b.gardenId === gardenId).map((b, i) => [b.id, i]));
  }

  function bedsLabel(eng, gardenId, bedIds) {
    const order = bedOrderOf(eng, gardenId);
    const ids = [...new Set(bedIds || [])].sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999));
    if (!ids.length) return '';
    const labels = ids.map(id => {
      const row = eng.bedOf(id);
      const raw = row && row.bed != null && String(row.bed).trim() !== '' ? String(row.bed).trim() : (row?.name || id);
      return { raw, numeric: /^\d+$/.test(raw) };
    });
    if (labels.every(x => x.numeric)) {
      const nums = labels.map(x => Number(x.raw)).sort((a, b) => a - b);
      if (nums.length === 1) return 'bed ' + nums[0];
      if (nums.length === 2) return 'beds ' + nums[0] + ' and ' + nums[1];
      if (nums.every((n, i) => i === 0 || n === nums[i - 1] + 1)) return 'beds ' + nums[0] + ' to ' + nums.at(-1);
      return 'beds ' + nums.slice(0, -1).join(', ') + ' and ' + nums.at(-1);
    }
    const names = labels.map(x => x.raw);
    if (names.length === 1) return names[0];
    if (names.length === 2) return names[0] + ' and ' + names[1];
    return names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
  }

  function houseCrops(eng, gardenId, day) {
    const allOccs = F.units(eng, gardenId, day).climate.occupants;
    const grouped = new Map();
    let hasGrape = false;
    for (const occ of allOccs) {
      const key = cropKeyOf(eng, occ);
      if (!key) continue;
      if (isGrapeTomato(eng, occ)) hasGrape = true;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(occ);
    }
    const list = [];
    for (const key of CROP_ORDER) {
      const occupants = grouped.get(key);
      if (!occupants?.length) continue;
      const whereBase = bedsLabel(eng, gardenId, occupants.map(o => o.bedId));
      const where = key === 'cherry' && hasGrape ? (whereBase ? whereBase + ', with grape' : 'with grape') : whereBase;
      list.push({ ...CROPS[key], occupants, where, allOccs });
    }
    return list;
  }

  function snapLook(entries) {
    let sum = 0;
    let total = 0;
    for (const { value, weight } of entries) {
      const w = weight > 0 ? weight : 1;
      sum += value * w;
      total += w;
    }
    if (!total) return null;
    const mean = sum / total;
    if (Math.abs(mean) < 0.34) return 0;
    return Math.sign(mean) * (Math.abs(mean) >= 1.5 ? 2 : 1);
  }

  function lookFromWalk(walk, occupants) {
    const plants = walk?.plants || {};
    const entries = [];
    const signs = new Set();
    for (const occ of occupants) {
      const row = plants[occ.plantingId + '|1'];
      if (!row || Number(row.plant || 1) !== 1 || !Number.isFinite(row.headScale)) continue;
      entries.push({ value: Math.max(-2, Math.min(2, Math.round(row.headScale))), weight: occ.weight });
      for (const id of Array.isArray(row.signs) ? row.signs : []) {
        signs.add(id);
      }
    }
    return entries.length ? { look: snapLook(entries), signs: [...signs] } : { look: null, signs: [] };
  }

  function stemFromWalk(walk, occupants, preferredId) {
    const plants = walk?.plants || {};
    if (preferredId) {
      const row = plants[preferredId + '|2'];
      if (row && Number.isFinite(row.headMm)) return row.headMm;
    }
    let best = null;
    for (const occ of occupants) {
      const row = plants[occ.plantingId + '|2'];
      if (!row || !Number.isFinite(row.headMm)) continue;
      if (!best || String(row.at || '') > String(best.at || '')) best = row;
    }
    return best ? best.headMm : null;
  }

  function lastWalkLook(eng, wf, gardenId, day, cropKey) {
    const thisWeek = A.weekOf(day);
    const prior = K.walks(wf, gardenId).filter(w => {
      if (w.date >= day) return false;
      if (A.weekOf(w.date) >= thisWeek) return false;
      const diff = daysBetween(w.date, day);
      return diff > 0 && diff <= LAST_LOOK_DAYS;
    });
    for (let i = prior.length - 1; i >= 0; i--) {
      const walk = prior[i];
      const occs = F.units(eng, gardenId, walk.date).climate.occupants.filter(o => cropKeyOf(eng, o) === cropKey);
      if (!occs.length) continue;
      const read = lookFromWalk(walk, occs);
      if (read.look != null) return { look: read.look, date: walk.date };
    }
    return null;
  }

  function isStemDue(wf, gardenId, day) {
    const prior = K.walks(wf, gardenId).filter(w => w.date < day);
    let lastStem = null;
    let firstPlant = null;
    for (const walk of prior) {
      const rows = Object.values(walk.plants || {});
      if (rows.some(r => Number.isFinite(r?.headMm))) lastStem = walk.date;
      if (!firstPlant && rows.some(r => Number.isFinite(r?.headScale))) firstPlant = walk.date;
    }
    const since = lastStem || firstPlant;
    return since ? daysBetween(since, day) >= STEM_DUE_DAYS : false;
  }

  function pickStemTarget(eng, wf, gardenId, day, fullOccs) {
    const order = bedOrderOf(eng, gardenId);
    const bedKey = bedId => {
      const row = eng.bedOf(bedId);
      const raw = row && row.bed != null ? String(row.bed).trim() : '';
      return { num: /^\d+$/.test(raw) ? Number(raw) : Infinity, idx: order.get(bedId) ?? 999, raw };
    };
    const pickBest = list => [...list].sort((a, b) => {
      const dw = (b.weight || 0) - (a.weight || 0);
      if (dw) return dw;
      const ba = bedKey(a.bedId);
      const bb = bedKey(b.bedId);
      if (ba.num !== bb.num) return ba.num - bb.num;
      if (ba.idx !== bb.idx) return ba.idx - bb.idx;
      return String(a.plantingId).localeCompare(String(b.plantingId));
    })[0];
    const walks = K.walks(wf, gardenId).filter(w => w.date <= day);
    for (let i = walks.length - 1; i >= 0; i--) {
      const stems = Object.values(walks[i].plants || {})
        .filter(r => Number.isFinite(r?.headMm))
        .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
      if (!stems.length) continue;
      const latest = stems[0];
      const samePlanting = fullOccs.find(o => o.plantingId === latest.plantingId);
      if (samePlanting) return samePlanting;
      const varId = latest.varietyId || eng.planting(latest.plantingId)?.varietyId;
      const sameVariety = varId ? fullOccs.filter(o => o.varietyId === varId) : [];
      if (sameVariety.length) return pickBest(sameVariety);
      break;
    }
    return pickBest(fullOccs);
  }

  function stemHintOf(eng, target, allOccs) {
    const inBed = allOccs.filter(o => o.bedId === target.bedId);
    const multi = inBed.length > 1 || new Set(inBed.map(o => o.varietyId || o.plantingId)).size > 1;
    const varName = multi && target.varietyId ? eng.variety(target.varietyId)?.name : '';
    return [bed(target.bedId), varName, '6 in. below the tip'].filter(Boolean).join(', ');
  }

  /** One bed as the pages show it: its number, what stands in it, and that crop's tile. A bed of another garden is named by its garden. */
  /** A mark along a bed in words: "south", or "middle to south". */
  const stretchOf = parts => [...new Set([parts[0], parts.at(-1)])].map(spot => low(spotOf(spot))).join(' to ');
  /** A find's places as marks on the beds: each stretch as it was marked, and whole parts of a bed that touch as one. */
  function stretches(row) {
    const places = K.marksOf(row), out = [];
    for (const { bedId, spot } of places.filter(x => x.spot).toSorted((a, b) => SPOT_ORDER.indexOf(a.spot) - SPOT_ORDER.indexOf(b.spot))) {
      const last = out.findLast(m => m.id === bedId);
      if (last && SPOT_ORDER.indexOf(last.parts.at(-1)) + 1 === SPOT_ORDER.indexOf(spot)) last.parts.push(spot);
      else if (!last?.parts.includes(spot)) out.push({ id: bedId, parts: [spot] });
    }
    return [...out, ...places.filter(x => x.from !== undefined).map(({ bedId, from, to }) => ({ id: bedId, from, to, parts: K.spotsAlong(from, to) }))];
  }

  function bedRow(ctx, bedId) {
    const eng = ctx.engine, garden = eng.gardenOf(eng.bedOf(bedId));
    const occs = garden ? F.units(eng, garden.id, ctx.day).climate.occupants.filter(o => o.bedId === bedId) : [];
    const crop = occs[0] && eng.crop(occs[0].cropId);
    const groups = ctx.house.crops.filter(c => c.occupants.some(o => o.bedId === bedId)).map(c => c.short);
    const names = groups.length ? groups : [...new Set(occs.map(o => eng.crop(o.cropId)?.name).filter(Boolean))];
    return {
      id: bedId,
      bed: String(eng.bedOf(bedId)?.bed || bedId),
      name: (garden && garden.id !== ctx.house.id ? garden.name : names.join(', ')) || 'Open',
      tile: crop ? P.tile({ varietyId: occs[0].varietyId, cropId: crop.id, color: eng.cropColor(crop), label: crop.name }) : null
    };
  }

  function signsFor(cropKey, look, lastLook) {
    if (!F.needsSigns(cropKey, look, lastLook)) return [];
    const list = F.SECOND_SIGNS.tomato?.[look > 0 ? 'bullish' : 'lean'] || [];
    return list.map(item => ({ id: item.id, label: ASK.signs.signs[item.id]?.[0] || item.label, say: ASK.signs.signs[item.id]?.[1] || '' }));
  }

  /** Draws one crop's picture at a place between its frames, mixing the two beside it. */
  function paintStrip(canvas, name, place, side) {
    canvas._at = place;
    const im = stripImage(name);
    if (!im.complete || !im.naturalWidth) {
      if (!canvas._waits) {
        canvas._waits = true;
        im.addEventListener('load', () => {
          canvas._waits = false;
          if (canvas.isConnected) paintStrip(canvas, name, canvas._at, canvas.clientWidth);
        }, { once: true });
      }
      return;
    }
    const frame = im.naturalHeight;
    const last = Math.round(im.naturalWidth / frame) - 1;
    const px = Math.max(1, Math.round(side * Math.min(3, root.devicePixelRatio || 1)));
    if (canvas.width !== px) canvas.width = canvas.height = px;
    const at = Math.max(0, Math.min(last, place));
    const idx = Math.min(last - 1, Math.floor(at));
    const mix = at - idx;
    const ctx = canvas.getContext('2d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, px, px);
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 1 - mix;
    ctx.drawImage(im, idx * frame, 0, frame, frame, 0, 0, px, px);
    if (mix > 0.001) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = mix;
      ctx.drawImage(im, (idx + 1) * frame, 0, frame, frame, 0, 0, px, px);
    }
  }

  /** A list over the blurred room: the whole pane on a computer, and between the top row and the words on a phone. */
  function overRoom(ctx, rows, words) {
    const list = h('div.np-walk-jobs', rows);
    const page = ctx.page({ ...words, see: [h('img.np-walk-cover', { src: pictureSrc('pictures/walk-room.webp'), alt: '' }), list] });
    page.fit(() => {
      const { top, foot, phone } = page.room();
      if (!phone) return;
      page.el.style.setProperty('--np-walk-from', top + 8 + 'px');
      page.el.style.setProperty('--np-walk-upto', page.see.clientHeight - foot + 'px');
    });
    return { ...page, list };
  }

  /** Glides from one place on a picture to another; draw(place) paints it. Returns { to, set, stop }. */
  function glider(from, draw) {
    let at = from;
    let run = 0;
    return {
      get at() {
        return at;
      },
      set(place) {
        run++;
        at = place;
        draw(at);
      },
      to(place) {
        const token = ++run, start = at, began = performance.now(), time = stillMotion() ? 0 : 220 + 60 * Math.min(3, Math.abs(place - at));
        const step = now => {
          if (token !== run) return;
          const q = time ? Math.min(1, (now - began) / time) : 1;
          at = q === 1 ? place : start + (place - start) * (1 - (1 - q) ** 3);
          draw(at);
          if (q < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      },
      stop() {
        run++;
      }
    };
  }

  /** Where the plant stands in the part of the picture in sight: its square's side and its corner. */
  function plantBox({ w, h: tall, top, foot, phone }) {
    if (!phone) {
      const side = Math.round(tall * 1.33);
      return { side, left: Math.round(w * (w > 900 ? 0.607 : 0.5) - side / 2), top: -10 };
    }
    const side = Math.round(Math.max(w, Math.min(w * 1.43, foot - top + 64)));
    return { side, left: Math.round((w - side) / 2), top: top - 24 };
  }

  // A controller link is not yet a saved setting. Match a unique ID or a
  // unique house name on this farm. Never substitute the outside weather.
  function houseAir() {
    const climate = root.LRFClimateView.walkDays();
    const out = {};
    if (!climate) return out;
    const gardens = App.state.plan.gardens.filter(g => g.active !== false);
    const name = house => house.name && root.LRFHouses.short(house).trim().toLowerCase();
    const houses = Object.values(climate.houses);
    for (const house of houses) {
      const same = g => name(house) === name(g);
      const match = gardens.find(g => g.id === house.id) ||
        (gardens.filter(same).length === 1 && houses.filter(same).length === 1 && gardens.find(same));
      if (match) out[match.id] = { days: climate.days[house.id] };
    }
    return out;
  }

  function route(day, gardenId) {
    const eng = App.state.engine;
    const shows = App.shows();
    const order = eng.plan.gardens.filter(g => g.active !== false && (!gardenId || g.id === gardenId) && shows.garden(g)).map(g => g.id);
    if (App.crew) {
      // what the farm's meters and clocks ask of a house is worked out where they are read, and comes with the copy of the plan (asks)
      const asked = App.crew.walk(day);
      return F.walkRoute(eng, day, { order, leaks: { items: [], tasks: [], states: {}, meters: [], unmarkedMeters: [] } }).stops.map(stop => ({ leaks: [], turgor: [], soil: null, ...asked[stop.gardenId], ...without(stop, ['leaks', 'turgor']) }));
    }
    const leaks = F.leakReport(eng, day);
    const pastWater = {};
    // Pass the week's existing soil account in the units walkRoute takes.
    if (leaks.meters?.length) {
      for (const week of Object.values(root.LRFFarmWeek.farmWeek(eng, day, root.LRFFarmWeek.weekOpts(eng, day)).weeks)) {
        for (const { unitId, soil } of week.rows.water) {
          if (soil?.tawIn > 0) pastWater[unitId] = { pctFull: 100 * (1 - soil.drIn / soil.tawIn), dryLine: 100 * (1 - soil.p) };
        }
      }
    }
    return F.walkRoute(eng, day, { order, leaks, houseAir: houseAir(), pastWater }).stops;
  }

  const without = (row, keys) => Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));
  /** What the readings of a day make the walk ask in each house, for a helper's phone, which holds none of them: { gardenId: { leaks, turgor, soil } }. */
  function asks(day) {
    const eng = App.state.engine;
    const opts = root.LRFFarmWeek.weekOpts(eng, day);
    return Object.fromEntries(route(day).map(stop => [stop.gardenId, {
      leaks: stop.leaks.map(item => ({ name: item.name, zoneIds: item.zoneIds, why: leakReason(item), signs: (item.signs || []).filter(x => x.kind === 'rise').map(({ kind, bedId }) => ({ kind, bedId })) })),
      turgor: stop.turgor.map(({ crop, label, hot, meters, ...q }) => ({ crop, label, hot, meters, why: middayReason({ ...q, meters }) })),
      soil: root.LRFFarmWeek.walkAsks(eng, stop.gardenId, day, opts).soil
    }]).filter(([, ask]) => ask.leaks.length || ask.turgor.length || ask.soil));
  }
  function leakReason(item) {
    if (item.why) return item.why;
    const why = [];
    const draw = item.signs.find(sign => sign.kind === 'draw');
    if (draw) why.push((draw.measured ? 'the flow meter read ' : draw.tank + ' drew ') + num(draw.percent, 1) + '%');
    const rise = item.signs.find(sign => sign.kind === 'rise');
    if (rise) {
      const zone = zoneTime();
      const overnight = Q.farmDayOf(rise.points[0].ms, zone) !== Q.farmDayOf(rise.points.at(-1).ms, zone);
      why.push(bed(rise.bedId).toLowerCase() + '’s meter rose ' + (overnight ? 'overnight' : 'without a run or rain'));
    }
    const weak = item.signs.find(sign => sign.kind === 'weak');
    if (weak) why.push(bed(weak.bedId).toLowerCase() + '’s meter barely rose after two runs');
    return why.slice(0, 2).join(' and ') + '.';
  }

  function middayReason(question) {
    if (question.why) return question.why;
    const reasons = question.reasons.map(r => {
      if (r.kind === 'heat') {
        const day = root.LRFEngine.s2d(r.date).toLocaleDateString('en-US', { weekday: 'long' });
        return 'the house hit ' + num(r.highF, 1) + ' °F ' + day;
      }
      if (r.kind === 'dryBack') return 'a dry-back steer is on';
      if (r.kind === 'bands') return bed(r.meter.bedId).toLowerCase() + '’s meter disagrees with the balance';
      return 'there’s a leak to check on ' + book().zones[r.zoneId].name;
    });
    return [...new Set(reasons)].slice(0, 2).join(' and ') + '.';
  }

  /** The houses there are to walk on a day, in the order they are walked. */
  const houses = day => route(day).filter(stop => isPlanted(stop, day));
  const isPlanted = (stop, day) => stop.steps.includes('plants') && houseCrops(App.state.engine, stop.gardenId, day).length > 0;

  /**
   * The sprays that still keep people out of a house or field, the one that holds longest first. A helper's phone holds a newer copy
   * back while a walk is open, so it is asked for the newest one it has.
   */
  function keptOut(gardenId) {
    const latest = App.crew ? App.crew.newestBook() : book();
    return root.LRFPestLog.keepOut(latest, Date.now()).filter(x => x.row.places.some(p => p.gardenId === gardenId));
  }
  const outWords = held => (held[0].until === null ? ASK.out.unread : ASK.out.until(root.LRFPestsPage.until(held[0].until)));
  /** A keep out where the walk names a house or field, or nothing. */
  const outLine = gardenId => {
    const held = keptOut(gardenId);
    return held.length ? h('p.np-walk-held', { dataset: { hook: 'walk-held' } }, outWords(held)) : null;
  };
  /** Pages answered without going in. */
  const FROM_AFAR = ['lab', 'names', 'guess', 'end'];

  let active;
  function open(gardenId, item) {
    if (App.crew ? !App.crew.walks() : !App.feature('water')) return;
    active?.close();
    const day = today();
    const dialog = h('dialog.np.np-walk', { dataset: { hook: 'walk' }, 'aria-label': 'Walk' });
    const error = h('div.np-walk-error', { hidden: true, role: 'alert' });
    const host = h('div.np-walk-host', { tabIndex: -1 });
    dialog.append(host, error);
    let saved;
    let committing = false;
    let plan = App.state.plan;
    const made = [];   // this walk's own steps, in order: what "scratch that" can take back
    let pageCleanups = [];
    let atHouse = null;
    let drawnAt = 0;
    const sessions = new Map();
    const onPhone = () => document.body.classList.contains('phone');

    // The walk covers the page, and the bar over it stays in use on a computer. It isn't a modal dialog: Scout opens over it.
    const pocket = document.getElementById('pocket');
    const bar = document.querySelector('header.np-bar');
    const covered = [];
    function cover() {
      if (bar && !onPhone()) dialog.style.setProperty('--np-walk-top', Math.round(bar.getBoundingClientRect().bottom + 12) + 'px');
      for (const el of document.body.children) {
        if (el === dialog || el === pocket || el.id === 'pguide' || el.inert || el.matches('script, .toast') || (el === bar && !onPhone())) continue;
        el.inert = true;
        covered.push(el);
      }
    }
    function uncover() {
      for (const el of covered.splice(0)) el.inert = false;
    }
    // A phone turned on its side can get the computer's bar, and a window made narrow can lose it.
    const recover = () => {
      uncover();
      cover();
    };
    // Anything in the bar but Scout and Undo leads away from the walk, or opens under it.
    const leaveByBar = e => {
      if (e.target.closest('button') && !e.target.closest('.np-scout, [data-sign="undo"], [data-sign="redo"]')) close();
    };
    function stepOut() {
      if (pocket && !pocket.hidden) root.LRFRiverBar.close();
      else close();
    }
    const onEscape = e => {
      if (e.key !== 'Escape' || !dialog.open || (document.querySelector('dialog:modal') && !dialog.contains(e.target))) return;
      e.preventDefault();
      e.stopPropagation();
      stepOut();
    };
    // The phone's own back is a close request, as it is on a modal dialog.
    let watcher = null;
    function watch() {
      if (typeof root.CloseWatcher !== 'function') return;
      watcher = new root.CloseWatcher();
      watcher.onclose = () => {
        watcher = null;
        stepOut();
        if (dialog.open) watch();
      };
    }

    function clearPageCleanups() {
      const fns = pageCleanups;
      pageCleanups = [];
      for (const fn of fns) {
        try {
          fn();
        } catch (_) {
          // Tear down remaining listeners even if one fails.
        }
      }
    }

    function close() {
      if (!dialog.open) return;
      if (atHouse) keepPlace(atHouse);
      clearPageCleanups();
      document.removeEventListener('keydown', onEscape, true);
      bar?.removeEventListener('click', leaveByBar, true);
      const w = watcher;
      watcher = null;
      w?.destroy();
      uncover();
      root.removeEventListener('resize', recover);
      Voice()?.left();
      dialog.close();
      dialog.remove();
      if (active?.dialog === dialog) active = null;
      root.dispatchEvent(new CustomEvent('lrf:walk-closed'));
    }

    active = {
      dialog,
      close,
      changed: () => {
        if (committing || App.state.plan === plan) return;
        atHouse = null;   // the plan changed under the walk: nothing of this one is written over it
        close();
      }
    };
    document.body.append(dialog);
    cover();
    dialog.show();
    watch();
    document.addEventListener('keydown', onEscape, true);
    bar?.addEventListener('click', leaveByBar, true);
    root.addEventListener('resize', recover);
    // One press can't answer two pages: a page that has just come takes no press for 0.3 seconds. Close always works.
    let spoken = false;
    /** Presses a key of the page for an answer that was said. It was meant for this page, however new the page is. */
    function press(el) {
      spoken = true;
      try {
        el.click();
      } finally {
        spoken = false;
      }
    }
    const early = e => {
      if (spoken || performance.now() - drawnAt >= GUARD_MS || e.target.closest('.np-walk-close')) return;
      e.preventDefault();
      e.stopPropagation();
    };
    host.addEventListener('click', early, true);
    host.addEventListener('pointerdown', e => e.target.closest('.np-beds') && early(e), true);   // a bed is marked as it is touched

    function clearError() {
      error.hidden = true;
    }

    function fail(message) {
      error.textContent = message;
      error.hidden = false;
      Voice()?.failed();
    }

    /** One save and one Undo. The pages passed since the last save go with it. */
    function save(make, label, after) {
      if (!dialog.open) return;
      if (day !== today()) return fail('A new farm day has started. Reopen the walk to record this check.');
      try {
        const next = atHouse ? withPassed(atHouse, make()) : make();
        const before = App.state.undo.at(-1), raw = book(), was = heard(raw);
        committing = true;
        if (!App.saveWaterFeed(next, label, was === raw ? undefined : was)) return;
        plan = App.state.plan;
        saved = App.state.undo.at(-1);
        if (saved !== before) made.push(saved);
        after(next);
      } catch (ex) {
        fail(ex.message);
      } finally {
        committing = false;
      }
    }

    const kept = stop => book().walks?.[K.keyOf(stop.gardenId, day)];
    /** The pages passed on this house today. A helper's end of it is not the grower's: theirs comes with the move. */
    const passedOf = (stop, of = book()) => K.passed(of, stop.gardenId, day).filter(name => App.crew || name !== 'finish' || !of.walks[K.keyOf(stop.gardenId, day)].pages.finish.rec);

    function sessionFor(stop) {
      if (!sessions.has(stop.gardenId)) {
        sessions.set(stop.gardenId, { leakAnswers: {}, leakDraft: null, passed: new Set(), reopen: false, told: new Set() });
      }
      return sessions.get(stop.gardenId);
    }

    /** The book with the pages passed, so that Carry on opens at the next question on any device. */
    function withPassed(stop, next) {
      const session = sessionFor(stop);
      const at = stamp();
      let out = session.reopen ? K.reopen(next, stop.gardenId, day) : next;
      const had = new Set(passedOf(stop, out));
      for (const name of session.passed) {
        if (!had.has(name)) out = K.page(out, stop.gardenId, day, name, at);
      }
      session.reopen = false;
      session.passed.clear();
      return out;
    }

    /** Pages passed with nothing to save on them are kept when the grower leaves the house. */
    function keepPlace(stop) {
      const session = sessionFor(stop);
      const had = new Set(passedOf(stop));
      if (day !== today() || ![...session.passed].some(name => session.reopen || !had.has(name))) return;
      if ([...session.passed].every(name => had.has(name))) return;
      save(() => heard(), session.passed.has('finish') ? stop.name + ' walked' : 'Walk in ' + stop.name, () => {});
    }

    /** Puts a page on the screen. way: 1 from the right, -1 from the left, 0 with no movement. */
    function put(el, way) {
      drawnAt = performance.now();
      error.hidden = true;
      const old = [...host.children].filter(x => !x.hasAttribute('data-gone'));
      if (!way || !old.length || stillMotion()) {
        host.replaceChildren(el);
      } else {
        for (const x of [...host.children]) if (x.hasAttribute('data-gone')) x.remove();
        const far = onPhone() ? '100%' : '32px';
        const move = { duration: 300, easing: 'cubic-bezier(.3, 0, .1, 1)' };
        const parts = x => [...x.children].filter(c => !c.matches('.np-walk-top'));
        const from = (way > 0 ? '' : '-') + far, to = (way > 0 ? '-' : '') + far, dim = onPhone() ? 1 : 0;
        for (const x of old) {
          x.setAttribute('data-gone', '');
          delete x.dataset.page;
          x.inert = true;
          for (const c of parts(x)) c.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${to})`, opacity: dim }], { ...move, fill: 'forwards' });
          setTimeout(() => x.remove(), 300);
        }
        host.append(el);
        for (const c of parts(el)) c.animate([{ transform: `translateX(${from})`, opacity: dim }, { transform: 'none', opacity: 1 }], move);
      }
      host.focus({ preventScroll: true });
    }

    // `does` names a key by what it does, for Scout to press on a walk by voice (js/walkvoice.js); `hook` is for the checks alone
    const tagged = (el, data) => {
      Object.assign(el.dataset, data);
      return el;
    };

    /** The top row of every page: back, the place, the part reached, Scout, close. */
    function topRow({ name, part, stage, parts, back }) {
      const scoutMark = document.getElementById('priver');
      let crest = null;
      if (scoutMark && !scoutMark.hidden && root.LRFRiverBar && !App.crew) {
        const on = Voice()?.on(), walks = stage != null || on;   // on a house's own pages she asks them; on the others she is asked
        crest = P.key('', () => (walks && Voice()?.press()) || root.LRFRiverBar.open(), { look: 'white', label: !walks ? 'Ask Scout' : on ? 'Stop Scout' : 'Walk with Scout', on: walks ? Boolean(on) : undefined });
        crest.append(document.getElementById('pmark').querySelector('svg').cloneNode(true));
        crest.classList.add('np-walk-crest');
        crest.dataset.hook = 'walk-crest';
      }
      const shut = tagged(P.key('', close, { icon: 'close', look: 'white', label: 'Close' }), { hook: 'walk-close' });
      shut.classList.add('np-walk-close');
      return h('header.np-walk-top',
        back ? tagged(P.key('', back, { icon: 'left', look: 'white', label: 'Back' }), { hook: 'walk-back', does: 'back' }) : null,
        h('div.np-walk-plate', h('p', h('b', onPhone() ? root.LRFHouses.short({ name }) : name), part ? h('span', part) : null),
          stage == null ? null : h('div.np-walk-marks', { role: 'img', 'aria-label': `Part ${parts.indexOf(stage) + 1} of ${parts.length}` }, parts.map(i => h('i', { 'data-on': i <= stage })))),
        crest,
        shut);
    }

    /** A page of cards: what stands outside the houses, and one leak to mend. */
    function cardsPage({ name, part, back }, ...cards) {
      clearPageCleanups();
      const step = saved && saved === App.state.undo.at(-1) ? saved : null;
      put(h('div.np-walk-page', { dataset: { kind: 'cards' } }, topRow({ name, part, back }),
        h('div.np-walk-cards', step ? h('div.np-walk-undo', h('span', step.label), P.key('Undo', () => App.undo({ forStep: step }), { look: 'quiet', icon: 'undo' })) : null, cards)), 0);
      Voice()?.page({ kind: 'cards', el: host.lastElementChild, walk: { press } });
    }

    /**
     * Said before the walker goes into a house or field that is kept out of, and again where a spray is written down while the walk is
     * in it. It stops nothing: another house is offered first.
     */
    function keepOutPage(stop, held, { goIn, leave, goTo }) {
      const other = route(day).filter(isHouse).find(x => x.gardenId !== stop.gardenId && !keptOut(x.gardenId).length && !houseState(x).done);
      cardsPage({ name: stop.name, part: ASK.out.part, back: leave },
        h('div.np-walk-kept', { dataset: { hook: 'walk-kept' } },
          root.LRFPestsPage.keepOut({ now: Date.now(), today: App.today(), out: held }, { keys: false }),
          other ? tagged(P.key(UI.own(other.name, 'Walk '), () => goTo(other), { look: 'go', big: true }), { hook: 'walk-other', does: 'other-house' })
            : tagged(P.key(ASK.out.back, leave, { look: 'go', big: true }), { hook: 'walk-other', does: 'other-house' }),
          tagged(P.key(UI.own(stop.name, 'Walk ', ' anyway'), goIn, { look: 'white', big: true }), { hook: 'walk-anyway' })));
      Voice()?.page({ kind: 'out', id: 'out', house: stop.gardenId, el: host.lastElementChild, walk: { press }, words: `${stop.name}: ${low(outWords(held))}`, other: other?.name || '' });
    }

    function makeContext(stop, nav) {
      const crops = houseCrops(App.state.engine, stop.gardenId, stop.asOf || day);
      return {
        house: { id: stop.gardenId, name: stop.name, stop, crops },
        day,
        dialog,
        get walk() {
          return heard().walks?.[K.keyOf(stop.gardenId, day)];
        },
        get book() {
          return heard();
        },
        get engine() {
          return App.state.engine;
        },
        session: sessionFor(stop),
        save,
        fail,
        clearError,
        close,
        onPhone,
        list: start,
        todo,
        ...(nav || {})
      };
    }

    function pagesOf(stop) {
      const ctx = makeContext(stop);
      const listOut = [];
      for (const crop of ctx.house.crops) {
        for (const name of CROP_PAGES) {
          const def = registry.get(name);
          if (def && (def.show ? def.show(ctx, crop) : true)) listOut.push({ name, arg: crop.key, id: name + ':' + crop.key });
        }
      }
      for (const name of App.crew ? CREW_PAGES : HOUSE_PAGES) {
        const def = registry.get(name);
        if (!def) continue;
        const shown = def.show ? def.show(ctx) : true;
        if (Array.isArray(shown)) {
          for (const sub of shown) {
            listOut.push({ name, arg: sub, id: name + ':' + sub });
          }
        } else if (shown) {
          listOut.push({ name, arg: undefined, id: name });
        }
      }
      return listOut;
    }

    /** The name a page is kept under: a page a crop and a page a problem by themselves, the rest once a house. */
    const recordName = page => (K.isPageName(page.id) ? page.id : page.name);

    /**
     * firstId: the page to open at, or the first. opts.whole: the house is walked, so the pages passed are kept and the last one ends it;
     * without it one question was opened by itself. opts.onExit: where Back from the first page and the last page lead.
     */
    function openWalk(stop, firstId, opts = {}) {
      const hist = [];
      let cur = null;
      // The parts this house has pages for: a house with nothing to ask about water is a walk of four parts, not one that skips
      // from the first to the third. A part once counted stays, so that the count never shrinks under the grower.
      const had = new Set();
      const partsOf = stage => {
        for (const p of pagesOf(stop)) had.add(registry.get(p.name)?.stage ?? STAGE[p.name]);
        had.add(stage);
        return [...had].sort((a, b) => a - b);
      };
      let way = 1;
      let nextBtn = null;
      let nextHandler = null;
      let draws = 0;
      let hands = null;
      const session = sessionFor(stop);
      const whole = Boolean(opts.whole);
      atHouse = whole ? stop : null;

      function leave() {
        if (whole) keepPlace(stop);
        atHouse = null;
        (opts.onExit || start)();
      }

      /** The house is walked and kept: the page that sums it up. A save that was refused leads back to the start, where the house still says Carry on. */
      function end() {
        keepPlace(stop);
        if (!passedOf(stop).includes('finish')) return leave();
        if (cur) hist.push(cur);
        show({ name: 'end', arg: undefined, id: 'end' }, 1);
      }
      const goOn = () => (whole && session.passed.has('finish') ? end() : leave());

      /** The last page's key says that it ends the house; own keeps the key's own words, where it also takes what the page offers. */
      function key(label, off, own) {
        if (!nextBtn) return;
        if (whole && !off && !own && pagesOf(stop).at(-1)?.id === cur.id) label = 'Finish ' + stop.name;
        nextBtn.disabled = Boolean(off);
        nextBtn.replaceChildren(UI.units(UI.named(label, [stop.name, nextHouse(stop)?.name])));
      }

      function onNext(fn) {
        nextHandler = fn;
      }

      function onCleanup(fn) {
        if (typeof fn === 'function') pageCleanups.push(fn);
      }

      function pass(page, listNow) {
        if (!whole || !page) return;
        const name = recordName(page);
        const idx = listNow.findIndex(p => p.id === page.id);
        if (idx < 0 || !K.isPageName(name) || listNow.slice(idx + 1).some(p => recordName(p) === name)) return;
        session.passed.add(name);
      }

      function show(entry, direction) {
        cur = entry;
        way = direction;
        drawPage();
      }

      function back() {
        const prev = hist.pop();
        if (prev) show(prev, -1);
        else leave();
      }

      function go(target) {
        const entry = typeof target === 'string' ? parsePageId(target) : target;
        if (!entry) return goOn();
        if (cur) hist.push(cur);
        show(entry, 1);
      }

      function after(pageId, listNow) {
        const idx = listNow.findIndex(p => p.id === pageId);
        const following = idx >= 0 ? listNow[idx + 1] : null;
        if (following && (whole || !opts.single)) return following;
        if (whole && idx >= 0) session.passed.add('finish');
        return null;
      }

      function next() {
        const listNow = pagesOf(stop);
        pass(cur, listNow);
        go(after(cur?.id, listNow));
      }

      /** The last page's save ends the house as well, so that one Undo takes back both. */
      function finish(make, label) {
        pass(cur, pagesOf(stop));
        if (whole) session.passed.add('finish');
        save(make, label, whole ? end : leave);
        session.passed.delete('finish');   // still there only where the save was refused
      }

      /** Goes on from a page already left, such as "Any leaks?" once the leak is placed. */
      function advanceFrom(pageId) {
        const listNow = pagesOf(stop);
        if (cur?.id === pageId) hist.push(cur);
        const histIdx = hist.map(p => p.id).lastIndexOf(pageId);
        if (histIdx >= 0) hist.length = histIdx + 1;
        pass(listNow.find(p => p.id === pageId), listNow);
        const following = after(pageId, listNow);
        if (following) show(following, 1);
        else goOn();
      }

      function returnTo(pageId) {
        const histIdx = hist.map(p => p.id).lastIndexOf(pageId);
        if (histIdx < 0) return leave();
        const entry = hist[histIdx];
        hist.length = histIdx;
        show(entry, -1);
      }

      /** Where the walk stands now, to come back to: the page, how it was reached, and what had been kept by then. */
      const mark = () => ({ entry: cur, hist: [...hist], made: made.length, passed: new Set(session.passed), reopen: session.reopen, leakAnswers: { ...session.leakAnswers }, doneSeen: session.doneSeen });
      /** Takes back what was kept since a mark, newest first and only this walk's own, and shows its page again. False where a step can't be taken back any more. */
      function rewind(to) {
        committing = true;
        let back = true;
        try {
          while (back && made.length > to.made) {
            back = App.undo({ forStep: made.at(-1), quiet: true });
            if (back) made.pop();
          }
        } finally {
          committing = false;
          plan = App.state.plan;
          saved = App.state.undo.at(-1);
        }
        if (!back) return false;
        Object.assign(session, { passed: new Set(to.passed), reopen: to.reopen, leakAnswers: { ...to.leakAnswers }, doneSeen: to.doneSeen, leakDraft: null, find: null, naming: null, lab: null });
        hist.splice(0, hist.length, ...to.hist);
        atHouse = whole ? stop : null;
        show(to.entry, -1);
        return true;
      }

      function parsePageId(id) {
        const sep = id.indexOf(':');
        if (sep < 0) return { name: id, arg: undefined, id };
        const raw = id.slice(sep + 1);
        return { name: id.slice(0, sep), arg: /^\d+$/.test(raw) ? Number(raw) : raw, id };
      }

      /**
       * Draws one page in the walk's frame. see: what stands in the picture (a list or photos with fill). ask, word, line: the small line, the
       * large word and the line under it. part: the words beside the house's name, where they are not the part reached. bar: the answers. left: a white
       * key beside the green one. key, off: the green key's words, and shut; own: those words stand on the house's last page too; look 'white' where the
       * key only leads to more to choose from.
       */
      function page(o) {
        const stage = o.stage ?? registry.get(cur?.name)?.stage ?? STAGE[cur?.name] ?? 0;
        const ask = h('p'), word = h('h1'), line = h('p');
        nextBtn = tagged(P.key(' ', () => nextHandler && nextHandler(), { look: o.look || 'go', big: true }), { hook: 'walk-next', does: 'next' });
        const see = h('div.np-walk-see', { 'data-fill': !!o.fill }, o.see);
        const words = h('section.np-walk-say', h('div.np-walk-words', { 'aria-live': 'polite' }, ask, word, line), o.bar || null,
          h('footer.np-walk-keys', o.left || null, nextBtn));
        const el = h('div.np-walk-page', { dataset: { page: cur ? cur.id : '', kind: o.fill ? 'list' : 'picture' } },
          topRow({ name: stop.name, part: o.part || STAGES[stage], stage, parts: partsOf(stage), back: o.onBack || back }), see, words);
        if (o.crop) el.dataset.crop = o.crop;
        function say(t) {
          if ('ask' in t) ask.textContent = t.ask || '';
          if ('word' in t) {
            word.replaceChildren(UI.units(UI.named(String(t.word ?? ''), [stop.name])));
            word.toggleAttribute('data-long', String(t.word).length > 14);
          }
          if ('line' in t) line.textContent = t.line || '';
        }
        say({ ask: o.ask, word: o.word, line: o.line });
        put(el, way);
        // On a phone the picture fades out behind the words, however tall they are.
        if (typeof ResizeObserver === 'function') {
          const tall = new ResizeObserver(() => el.style.setProperty('--np-say', words.offsetHeight + 'px'));
          tall.observe(words);
          onCleanup(() => tall.disconnect());
        }
        key(o.key || '', o.off, o.own);
        /** The part of the picture in sight: under the top row and over the words on a phone, the whole of it on a computer. */
        const room = () => {
          const w = see.clientWidth, tall = see.clientHeight;
          return onPhone() ? { w, h: tall, top: el.firstChild.offsetTop + el.firstChild.offsetHeight, foot: words.offsetTop, phone: true } : { w, h: tall, top: 0, foot: tall, phone: false };
        };
        /** Runs now and at every change of size, until the page is left. */
        function fit(draw) {
          draw();
          if (typeof ResizeObserver !== 'function') return;
          const ro = new ResizeObserver(() => requestAnimationFrame(() => el.isConnected && draw()));
          ro.observe(see);
          ro.observe(words);
          onCleanup(() => ro.disconnect());
        }
        return { el, see, say, room, fit };
      }

      function drawPage() {
        clearPageCleanups();
        nextBtn = null;
        nextHandler = null;
        hands = null;
        if (!cur) return leave();
        const def = registry.get(cur.name);
        if (!def) return next();
        const said = x => x.id + '|' + x.until;
        const held = opts.walked || FROM_AFAR.includes(cur.name) ? [] : keptOut(stop.gardenId);
        if (held.some(x => !session.told.has(said(x)))) {
          return keepOutPage(stop, held, {
            leave,
            goIn: () => {
              for (const x of held) session.told.add(said(x));
              drawPage();
            },
            goTo: other => {
              if (whole) keepPlace(stop);
              walkHouse(other);
            }
          });
        }
        // A page still on its way out can finish a save. It must not write on the next page's key.
        const drawn = ++draws;
        const ctx = makeContext(stop, {
          page,
          key: (label, off, own) => drawn === draws && key(label, off, own),
          onNext,
          onCleanup,
          go,
          next,
          finish,
          back,
          redraw: () => show(cur, 0),
          openJobs,
          advanceFrom,
          returnTo,
          standalone: Boolean(opts.standalone),
          leakItem: opts.leakItem || null,
          walked: opts.walked || null,
          onLeakSaved: opts.onLeakSaved || null,
          pages: () => pagesOf(stop),
          change: () => (opts.walked ? openWalk(stop, undefined, { whole: true, way: -1 }) : walkHouse(stop, -1)),
          nextHouse: () => nextHouse(stop),
          /** What a spoken answer can't press: a page hands it over as it is drawn, and says when it changed by itself. */
          hands: x => {
            hands = x;
          },
          moved: () => drawn === draws && Voice()?.moved()
        });
        def.render(ctx, cur.arg);
        if (drawn !== draws || !dialog.open) return;   // it led straight on to another page, which has told of itself
        const inHouse = pagesOf(stop);
        Voice()?.page({
          kind: 'page', ...cur, way, whole, house: stop.gardenId, el: host.lastElementChild, ctx, hands,
          main: cur.name === 'end' || cur.name === 'walked' || inHouse.some(p => p.id === cur.id), last: inHouse.at(-1)?.id,
          share: Math.max(0, inHouse.findIndex(p => p.id === cur.id)) / Math.max(1, inHouse.length),
          walk: { press, mark, rewind, reached: id => hist.some(p => p.id === id), returnTo }
        });
      }

      show(firstId ? parsePageId(firstId) : pagesOf(stop)[0] || null, opts.still ? 0 : opts.way || 1);
    }

    // ── the start ──
    const isHouse = stop => isPlanted(stop, day);
    // A root inspection stays on the bed after its question falls off the route. A leak has its own repair, with the same id as its task.
    function openTasks(id) {
      const repairs = new Set(K.walks(book()).flatMap(w => Object.keys(w.leaks || {})));
      return K.tasks(book()).filter(t => t.bedId && !t.done && !repairs.has(t.id) && t.gardenId === id);
    }
    const repairsAt = id => K.walks(book(), id).flatMap(w => Object.values(w.leaks || {}))
      .filter(r => r.result === 'found' && (!r.fixedAt || Q.farmDayOf(Date.parse(r.fixedAt), zoneTime()) === day));

    /** How much of a house is walked today, and what its card on the start says. */
    function houseState(stop) {
      const id = stop.gardenId;
      const passed = passedOf(stop);
      const { finish } = kept(stop)?.pages || {};
      if (!App.crew && finish && !passed.includes('finish')) return { at: 'walked', walked: { who: finish.who, at: finish.at, day }, lines: [ASK.end.walked(finish.who, 'at ' + root.LRFCrewToday.clock(finish.at)) + '.', ASK.end.waits] };
      const pages = pagesOf(stop);
      const resume = K.resumeAt(passed, [...new Set(pages.map(recordName))]);
      if (passed.length && !resume) {
        const jobs = registry.get('also')?.count(makeContext(stop)) || 0;
        const way = root.LRFWalkView.kit.chosenWay?.(makeContext(stop));
        return { done: true, lines: ['Walked today.' + (jobs ? ' ' + ASK.end.jobs(jobs) : ''), way ? ASK.move.chosen(way.label) : ''].filter(Boolean) };
      }
      if (passed.length) {
        const at = pages.find(p => recordName(p) === resume);
        const crop = CROPS[at.arg];
        return { at: at.id, lines: [`You stopped at ${crop && at.name !== 'stem' && at.name !== 'mid' ? crop.short.toLowerCase() : STOPPED[at.name] || STAGES[STAGE[at.name] ?? 0].toLowerCase()}.`] };
      }
      const finds = K.openFinds(book(), id, day);
      const where = finds.length === 1 ? bedsLabel(App.state.engine, id, finds[0].places.map(x => x.bedId).filter(Boolean)) : '';
      const open = !finds.length ? 'No problems open.' : finds.length === 1
        ? `${kit.findName?.(makeContext(stop), finds[0].code) || 'A problem'}${where ? ' in ' + where : ''} is still open.` : `${finds.length} problems still open.`;
      const rise = stop.leaks.length === 1 && stop.leaks[0].signs?.find(sign => sign.kind === 'rise');
      const soil = pages.find(p => p.name === 'soil');
      const also = [stop.leaks.length > 0 && (rise ? 'a leak check in ' + bed(rise.bedId).toLowerCase() : 'leaks'), stop.turgor.length > 0 && has('mid') && 'midday',
        soil && 'soil in ' + low(bed(soil.arg)), isStemDue(book(), id, day) && 'stems'].filter(Boolean);
      const atLab = labCards(stop).filter(card => !card.done).length;
      return { lines: [open + (atLab ? ` ${atLab === 1 ? 'A sample is' : atLab + ' samples are'} at the lab.` : ''), also.length ? `Also today: ${also.length > 1 ? also.slice(0, -1).join(', ') + ' and ' : ''}${also.at(-1)}.` : ''].filter(Boolean) };
    }

    /** What a house has at the lab, and what came back since it was last walked. */
    const labCards = stop => root.LRFWalkView.kit.labCards?.(makeContext(stop), K.walks(book(), stop.gardenId).filter(w => w.date <= day && K.passed(book(), stop.gardenId, w.date).length).at(-1)?.date || '') || [];

    /**
     * Every sample at the lab or just back, with the place it was taken in as it stood that day: a crop can be out before its report comes, and the
     * report is read against that crop. A place with nothing left to walk keeps its answered samples until the day ends.
     */
    function labSamples(houses) {
      const empty = App.state.plan.gardens.filter(g => g.active !== false && (!gardenId || g.id === gardenId) && !houses.some(stop => stop.gardenId === g.id))
        .map(g => ({ gardenId: g.id, name: g.name, steps: [], leaks: [], turgor: [], zones: [] }));
      return [...houses, ...empty].flatMap(stop => {
        const days = new Set(labCards(stop).map(card => card.key.split('|')[1]));
        return [...days].flatMap(asOf => {
          const then = { ...stop, asOf };
          return labCards(then).filter(card => card.key.split('|')[1] === asOf && (stop.steps.length || !card.done || card.on === day)).map(card => ({ ...card, stop: then }));
        }).sort((a, b) => b.done - a.done);
      });
    }

    function outsideStops() {
      const stops = route(day, gardenId);
      const shown = stops.filter(stop => !isHouse(stop)).map(stop => ({ id: stop.gardenId, name: stop.name, stop }));
      // The last crop can leave a house while an inspection is still open.
      for (const garden of App.state.plan.gardens) {
        if (garden.active === false || (gardenId && garden.id !== gardenId) || stops.some(stop => stop.gardenId === garden.id)) continue;
        if (openTasks(garden.id).length && App.shows().garden(garden)) shown.push({ id: garden.id, name: garden.name, stop: null });
      }
      return shown;
    }

    /** The leaks to mend and the jobs still open in one garden, as rows. */
    const openJobs = (id, again) => [repairsAt(id).map(row => repairRow(row, again)), openTasks(id).map(task => taskRow(task, again))];

    /** Opens a house where its card on the start leads: at the first page, at the question it stopped at, or, once walked, at the first page with every answer there. */
    function walkHouse(stop, way) {
      const state = houseState(stop);
      if (state.done) sessionFor(stop).reopen = true;
      openWalk(stop, state.at, { whole: true, way, walked: state.walked });
    }

    /** The house to walk once this one is done: the next one not finished, or null. */
    function nextHouse(stop) {
      const houses = route(day, gardenId).filter(isHouse);
      const at = houses.findIndex(x => x.gardenId === stop.gardenId);
      const left = [...houses.slice(at + 1), ...houses.slice(0, Math.max(at, 0))].filter(x => !houseState(x).done);
      const next = left.find(x => !keptOut(x.gardenId).length) || left[0];
      if (!next) return null;
      const held = keptOut(next.gardenId);
      return { name: next.name, out: held.length ? outWords(held) : '', open: () => walkHouse(next) };
    }

    /** The first page. Between two walks, with a sample at the lab or just back, that leads; on a Monday, and once a house is begun, the houses do. */
    function start() {
      clearPageCleanups();
      atHouse = null;
      const houses = route(day, gardenId).filter(isHouse);
      if (!houses.length || (weekdayOf(day) !== 'Monday' && !houses.some(stop => K.passed(book(), stop.gardenId, day).length))) {
        const cards = labSamples(houses);
        if (cards.length) return labStart(houses, cards);
      }
      housesPage(houses);
    }

    const startTop = back => topRow({ name: 'Walk', part: when(Date.now(), { weekday: 'long', month: 'long', day: 'numeric' }), back });

    function labStart(houses, cards) {
      const first = cards.find(card => !card.done);
      const walked = houses.every(stop => K.walks(book(), stop.gardenId).some(w => A.weekOf(w.date) === A.weekOf(day) && K.passed(book(), stop.gardenId, w.date).length));
      let monday = E.addDays(E.s2d(day), 1);
      while (monday.getDay() !== 1) monday = E.addDays(monday, 1);
      put(h('div.np-walk-page', { dataset: { kind: 'start', start: 'lab' } }, startTop(),
        h('div.np-walk-houses', cards.map(card => h('section.np-walk-house', { dataset: { sample: card.key } },
          h('img', { src: card.src, alt: '' }), card.sign ? kit.made() : null,
          h('div', h('h2', { 'data-long': true }, card.name), card.lines.map(line => h('p', line)),
            tagged(P.key(card.done ? ASK.lab.card.change : 'Lab result', () => openWalk(card.stop, 'lab:' + card.key, { single: true }), { look: card === first ? 'go' : 'white', big: true }), { hook: 'walk-lab' }))))),
        h('div.np-walk-outside', h('p', h('b', ASK.next.word), h('small', walked ? monday.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : ASK.next.due)),
          tagged(P.key(ASK.next.now, () => housesPage(houses, start), { look: 'white', big: true }), { hook: 'walk-now' }))), 0);
      Voice()?.page({ kind: 'cards', el: host.lastElementChild, walk: { press } });
    }

    function housesPage(houses, back) {
      clearPageCleanups();
      const outside = outsideStops();
      if (!houses.length) return outsidePage(outside);
      let first = true;
      // a house that is kept out of stands after the ones that can be gone into
      const order = houses.toSorted((a, b) => Boolean(keptOut(a.gardenId).length) - Boolean(keptOut(b.gardenId).length));
      const cards = order.map(stop => {
        const state = houseState(stop);
        const out = outLine(stop.gardenId);
        const lead = !state.done && !out && first;
        if (lead) first = false;
        const main = houseCrops(App.state.engine, stop.gardenId, day)[0];
        const names = state.at || App.crew ? '' : kit.namesAt?.(makeContext(stop));   // naming a find from its photos is the grower's
        return h('section.np-walk-house', { dataset: { garden: stop.gardenId } },
          h('img', { src: pictureSrc('pictures/walk-house-' + (main.tomato ? 'tomato' : 'cucumber') + '.webp'), alt: '' }),
          h('div', h('h2', { 'data-own': true, 'data-long': stop.name.length > 12 }, stop.name), out, state.lines.map(line => h('p', line)), names && kit.scoutSays?.(makeContext(stop)) ? h('p', kit.scoutSays(makeContext(stop))) : null,
            tagged(P.key(state.done ? 'Change an answer' : state.at ? 'Carry on' : UI.own(stop.name, 'Walk '), () => walkHouse(stop), { look: lead ? 'go' : 'white', big: true }), { hook: 'walk-house', does: 'walk' }),
            // Not on a house half walked: its own pages ask about the photos still to come.
            names ? tagged(P.key(ASK.names.open, () => openWalk(stop, names, { single: true, onExit: () => housesPage(route(day, gardenId).filter(isHouse), back) }), { look: 'white', big: true }), { hook: 'walk-name' }) : null));
      });
      const names = outside.map(x => x.name);
      const shut = outside.find(x => keptOut(x.id).length);
      put(h('div.np-walk-page', { dataset: { kind: 'start' } },
        startTop(back),
        h('div.np-walk-houses', cards),
        outside.length ? h('div.np-walk-outside', h('p', h('b', 'Outside'), shut ? h('small', { dataset: { hot: '' } }, `${shut.name}: ${outWords(keptOut(shut.id))}`)
          : h('small', names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', '))),
          tagged(P.key('Look', () => outsidePage(outsideStops(), () => housesPage(houses, back)), { look: 'white', big: true }), { hook: 'walk-outside' })) : null), 0);
      Voice()?.page({ kind: 'houses', id: 'houses', el: host.lastElementChild, walk: { press } });
    }

    function taskRow(task, again) {
      const done = () => save(() => K.tick(heard(), task.id, day, stamp()), 'To do finished', again);
      return h('div.np-walk-line', { dataset: { task: task.id } }, h('p', h('b', task.text), h('small', bed(task.bedId))), P.key('Mark done', done));
    }

    /** Fields, and houses with no plants: what each is asked today. */
    function outsidePage(rows, back) {
      const again = () => outsidePage(outsideStops(), back);
      const single = { single: true, onExit: again };
      const cards = rows.map(({ id, name, stop }) => P.card({
        title: name,
        body: h('div.np-walk-rows', { dataset: { garden: id } },
          outLine(id),
          (stop?.leaks || []).map((row, idx) => {
            const clear = row.zoneIds.every(zone => book().walks?.[K.keyOf(book().zones?.[zone]?.gardenId || id, day)]?.leaks?.['none|' + zone]);
            return choice('Any leaks?', row.name + (clear ? '. No leak' : ''), () => openWalk(stop, 'leaks:' + idx, single));
          }),
          openJobs(id, again),
          (stop?.turgor || []).map(q => {
            const answer = ASK.mid.words[ASK.mid.codes.indexOf(kept(stop)?.turgor?.[q.crop]?.answer)];
            return choice('How do they hold up?', q.label + (answer ? '. ' + answer : ''), () => openWalk(stop, 'mid:' + q.crop, single));
          }),
          stop ? choice('Anything new?', 'A leak, a dry spot, a puddle', () => openWalk(stop, 'new', single)) : null)
      }));
      cardsPage({ name: rows.length ? 'Outside' : 'Walk', back }, cards.length ? cards : P.card({ body: h('p', 'No stops on the walk today.') }));
    }

    const repairRow = (row, again) => choice(row.fixedAt ? 'Fixed' : F.LEAK_KINDS[row.kind]?.task || 'Mend the leak', place(row), () => todo(row, again));

    function todo(row, back = start) {
      const kind = F.LEAK_KINDS[row.kind];
      const uri = Thumbs.get(row.photo);
      const another = row.fixedAt && F.leakReport(App.state.engine, day).states[row.zoneId]?.open;
      const garden = App.state.engine.gardenOf(App.state.engine.bedOf(row.bedId));
      const fix = () => save(() => K.fixLeak(heard(), row.id, day, stamp()), 'Leak marked fixed', next => {
        todo(K.walks(next).find(w => w.leaks?.[row.id]).leaks[row.id], back);
      });
      cardsPage({ name: 'To do', part: row.fixedAt ? 'Fixed' : 'Leak found', back }, P.card({
        title: kind?.task || 'Mend the leak',
        body: [
          row.fixedAt || !garden ? null : outLine(garden.id),
          h('div.np-walk-line', uri ? h('img', { src: uri, alt: 'Photo from the walk' }) : null,
            h('p', h('b', place(row)), h('small', [kind?.label, when(row.foundAt, { weekday: 'long' }) + ' ' + clock(row.foundAt)].filter(Boolean).join(', ')))),
          row.photo && !uri ? h('p.np-walk-note', 'Photo unavailable on this device.') : null,
          h('p.np-walk-note', row.fixedAt ? `Fixed ${clock(row.fixedAt)}. ${another ? 'Another leak is open on this zone.' : 'Its water counts again from now.'}` : 'Until it’s mended its water isn’t counted. It runs as approved.'),
          row.fixedAt ? null : P.key('Mark fixed', fix, { look: 'go', big: true })
        ]
      }));
    }

    if (item?.open) return todo(item.open);
    if (item?.walked) {   // a house a helper walked: their answers can be changed, and the move is picked
      const [stop] = route(day, gardenId).filter(isHouse);
      return stop ? openWalk(stop, 'walked', { whole: true, still: true, walked: item.walked, onExit: close }) : start();
    }
    if (item?.page) {
      const stop = route(day, gardenId)[0];
      if (!stop) return close();
      return openWalk(stop, item.page, { standalone: true, single: true, still: true, onExit: close });
    }
    if (item) {
      const stop = route(day, gardenId)[0];
      if (stop) {
        const matchIdx = stop.leaks.findIndex(r =>
          r.zoneIds.length === (item.zoneIds || []).length && r.zoneIds.every((id, i) => id === item.zoneIds[i]));
        return openWalk(stop, 'leaks:' + (matchIdx >= 0 ? matchIdx : 'item'), {
          standalone: true,
          single: true,
          still: true,
          leakItem: item,
          onLeakSaved: todo
        });
      }
    }
    start();
  }

  App.on('view', () => active?.close());
  App.on('plan', () => active?.changed());
  root.addEventListener('lrf:leak-walk', event => {
    event.preventDefault();
    open(event.detail.gardenId, event.detail);
  });

  const kit = {
    WORDS, CROPS, ASK, SPOT_ORDER, pictureSrc, stamp, weekdayOf, shortDate, cap, low, bed, bedRow, bedsLabel, spotOf, stretchOf, stretches, place, choice, overRoom,
    paintStrip, glider, plantBox, stillMotion, lookFromWalk, stemFromWalk, lastWalkLook, isStemDue, pickStemTarget, stemHintOf, signsFor, leakReason, middayReason
  };

  root.LRFWalkView = { open, isOpen: () => Boolean(active), asks, houses, register, has, names, kit };
})(window);
