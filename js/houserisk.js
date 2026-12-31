/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Disease risk on a house's own page (#1206): the diseases of the crops standing in it, in the order the grower fights them, each with its level, one
 * graph and one thing to do. The levels and figures are js/diseaserisk.js's; this reads the nights they rest on, words them for the grower and draws them.
 *
 * It speaks of last night, because the humidity ahead of a house is not known. A step (a warmer night, or Dehumidify) shows what it would have done to
 * that night, in the level, the figure and the graph at once. Nothing here is sent to a controller.
 *
 * start(view) gives back { card(id, x), brief(id, x), pick(id, disease) }: the card of house id, or its diseases in a few words for the page of every house; null where no
 * crop it knows stands. view: garden(id), name(id), chart(paint) (a box
 * painted once the page has its widths) and draw() (draws the page again).
 *
 * spells() is the leaf mold line for Today: one row for each house of tomatoes whose damp nights running call for it this morning.
 * suited(draw) are the last nights of those houses that stand at High, for the signs to look for on Pests (js/pestlooks.js).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, K = root.LRFWalkLog, H = root.LRFHouses, R = root.LRFDiseaseRisk;
  const { h, s, num, day } = UI;
  const DB = 'lrf-next-nights', STORE = 'nights', LATELY = 42, AT_ONCE = 14, KEEP = 400;   // days: what the two-week average needs to be drawn four weeks back; asked for at one time; kept on the device
  const phone = () => document.body.classList.contains('phone'), picture = name => root.LRF_BUNDLED?.pictures?.[`pictures/${name}.webp`] || `pictures/${name}.webp`;
  const shift = (iso, n) => E.d2s(E.addDays(E.s2d(iso), n)), dayOf = iso => day(E.s2d(iso)), today = () => H.dateKey(Date.now());
  /** The night the card speaks of: the one that ended this morning, or before dawn the one before it. */
  const lastNight = () => shift(today(), new Date(Date.now()).getHours() < 5 ? -2 : -1);
  /** The hour of this morning a night is counted to: the leaves stay wet a while after sunrise. */
  const endOf = night => Array.from({ length: 12 }, (_, i) => i + 1).find(hour => R.isDayFinished(night, E.s2d(today()).setHours(hour, 0, 0, 0)));
  /** The next Monday's walk, today's where today is one. */
  const monday = () => shift(today(), (8 - E.s2d(today()).getDay()) % 7);

  // ── the nights that are over, kept on the device: they do not change, so each is read once ──
  let opened = null;
  const database = () => opened || (opened = new Promise(resolve => {
    if (!root.indexedDB) {
      resolve(null);
      return;
    }
    let ask;
    try {
      ask = root.indexedDB.open(DB, 1);
    } catch {   // a browser that lets nothing be stored: the nights are asked for each time
      resolve(null);
      return;
    }
    ask.onupgradeneeded = () => ask.result.createObjectStore(STORE);
    ask.onerror = ask.onblocked = () => resolve(null);
    ask.onsuccess = () => resolve(ask.result);
  }));
  /** What a house's nights are kept under: its own sign-in's, so that one farm's are never read as another's. The sign-in itself is not written. */
  const drawerOf = id => `${id}@${[...root.LRFService.signIn()].reduce((sum, c) => Math.imul(sum ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261).toString(36)}`;
  /** What is kept of a house, by date; nothing where the browser keeps nothing. */
  async function keptOf(drawer) {
    const db = await database(), out = new Map();
    if (!db) return out;
    return new Promise(resolve => {
      let work;
      try {
        work = db.transaction(STORE, 'readwrite');
      } catch {   // the browser has closed it: opened again next time, and nothing kept is used now
        opened = null;
        resolve(out);
        return;
      }
      const walk = work.objectStore(STORE).openCursor(IDBKeyRange.bound(`${drawer}|`, `${drawer}|~`)), old = shift(today(), -KEEP);
      walk.onsuccess = () => {
        const at = walk.result;
        if (!at) return;
        const date = at.key.split('|')[1];
        if (date < old) at.delete();
        else out.set(date, at.value);
        at.continue();
      };
      work.oncomplete = work.onerror = work.onabort = () => resolve(out);
    });
  }
  const keep = (drawer, date, night) => database().then(db => db && db.transaction(STORE, 'readwrite').objectStore(STORE).put(night, `${drawer}|${date}`)).catch(() => {});

  /** A house's record as it is read: kept (its nights on the device), day(date) (a day of hours, asked for once), cache for js/diseaserisk.js, and how many days were answered and how many were not. */
  async function recordOf(id) {
    const drawer = drawerOf(id), kept = await keptOf(drawer), asks = new Map(), rec = { kept, answered: 0, unanswered: 0 };
    rec.cache = { get: (_, date, basis) => (kept.has(date) && kept.get(date).v === R.CACHE_VERSION && kept.get(date).basis === basis ? kept.get(date) : null), set: (_, date, night) => {
      kept.set(date, night);
      keep(drawer, date, night);
    } };
    rec.day = date => {
      if (!asks.has(date)) asks.set(date, root.LRFService.ask(`/houses/hours?house=${encodeURIComponent(id)}&date=${date}`, { what: 'the houses' }).then(rows => {
        rec.answered += 1;
        return rows;
      }, () => {
        rec.unanswered += 1;
        return null;
      }));
      return asks.get(date);
    };
    return rec;
  }

  // ── the grower's words for each disease ──
  const SPOTS = {   // where on the plant to look, by its picture (pictures/look-….webp), one plant of it 560 across and 900 high: x, y, how wide
    full: { low: [[120, 560, 84], [500, 690, 80]], lowest: [[115, 830, 64]], cut: [[348, 500, 34]], stem: [[352, 700, 40]], truss: [[306, 335, 50]] },
    cucumber: { low: [[180, 770, 110], [500, 600, 56]], bloom: [[406, 392, 40], [296, 585, 40]], cut: [[350, 772, 34]] },
    pepper: { low: [[130, 700, 90], [500, 700, 56]], fruit: [[400, 553, 38]], cut: [[384, 520, 30]] }
  };
  const PLANT = { tomato: 'full', cucumber: 'cucumber', pepper: 'pepper' };
  const SAID = { 'Weather suits it, none near': 'Weather suits it', 'Low, none near': 'Low', 'Low, too early to count': 'Too early to count' };   // no reports of what is near are read, so the page never says that none is
  const one = v => num(v, 1), hours = v => `${one(v)} wet hour${v === 1 ? '' : 's'}`, untold = 'Too much of last night was not read to tell what that would have done.';
  const NIGHT = { suits: n => `Last night was long enough for ${n} to start.`, partly: n => `Last night was nearly long enough for ${n}.`, no: n => `Last night was too short for ${n}.`, 'no-reading': () => 'Too little of last night was read to know its risk.' };
  const ABOUT = t => (t.answers.aboutState === 'found-here' ? 'Found here on the farm walk, and still open' : null);
  const gone = 'Reports of what is near are not read here, so ask';
  /** Whether a step would have left Septoria's season short of where it counts. Its figure is then the season's points, more than the 28 a week can hold; the level doesn't say so where Septoria was found here. */
  const uncounted = a => a.afterLevel.includes('too early') || a.afterFigure > 28;
  /** What Dehumidify would have done. Only its warming can be worked out: how damp the air let in was is not read, so the venting is said to be left out. */
  const dried = (t, a) => (a.afterFigure === null ? untold : a.moved ? `Warmed to ${a.toF}°F the leaves would have been wet for ${one(a.afterFigure)} hours. The venting may dry them further.` : `Warming to ${a.toF}°F alone would not have changed it. What the venting does is not known.`);
  /* say(t, after): the sentence over the graph, after being what a step would have made of it; act: what to do; weather, about, worse, next: the answers; look: what
   * to look for, a line for each place of the rules; pic: what it looks like; rests: how far the level can be trusted */
  const WORDS = {
    'tomato-powdery': { act: ['Look at the lower leaves', 'White patches on top, then on the stems. The fruit stays clean.'], pic: 'find-t-pm', say: (t, a) => (a ? 'A warmer night does nothing for powdery mildew.' : 'Drying the house doesn’t stop it. Look on Monday.'),
      look: ['Lower leaves, on top: white patches', 'Then the stems. The fruit stays clean'], weather: () => 'No line. Sources put the humidity it likes anywhere from under 80% to 99%', about: 'From midsummer', worse: 'High nitrogen, shade, old plants kept over winter', next: 'A new round takes as little as 7 days', rests: 'No level, because the sources disagree.' },
    'tomato-gray-mold': { pic: 'find-t-graystem', say: (t, a) => (a ? (a.afterFigure === null ? untold : a.moved ? `At ${a.toF}°F the leaves would have been wet for ${one(a.afterFigure)} hours.` : 'A warmer night would not have changed it.') : NIGHT[t.answers.weatherState]('gray mold')),
      act: ['Warm the night to 72°F', 'It dries the leaves. It costs gas, and it is 7° over the warmest night tomatoes want, so plants get thinner.'], quiet: ['Look at the cut stems', 'Gray fuzz on cuts and old flowers. Prune on a dry day.'],
      look: ['Cut stems: gray fuzz', 'Old flowers and fruit ends'], weather: t => `${hours(t.figure.value)} last night at 55 to 75°F. High from ${t.series.highLine}, Medium from ${t.series.mediumLine}`, about: 'Always', worse: 'Fresh pruning and picking cuts, open to it for about a day', next: 'It shows in about 3 to 5 days', rests: 'Not yet tested against dates of your own.' },
    'tomato-leaf-mold': { act: ['Take out old lower leaves', 'Crowded lower leaves hold the damp. Carry them out of the house, and look for yellow patches with olive fuzz under.'], pic: 'find-t-mold',
      say: (t, a) => (a ? (a.moved ? `A week of nights like that would bring it to ${one(a.afterFigure)}.` : 'A warmer night would not have changed it.') : { suits: 'Two damp weeks have put it over the line.', partly: 'Damp hours are building up.', no: 'The last two weeks were dry enough.' }[t.answers.weatherState] || 'Too few days were read in the last two weeks.'),
      look: ['Lower leaves first: yellow patches on top, olive fuzz under. Start in the middle of the house, where the air is stillest'], weather: t => `${one(t.figure.value)} damp hours a day over two weeks. High from ${t.series.highLine}, Medium from ${t.series.mediumLine}`, about: t => (t.answers.aboutState === 'here-last-year' ? 'It was in this house last year, from late August' : gone), worse: 'Old leaves left in the house, crowded lower leaves', next: 'A new round takes 10 to 12 days', rests: 'The line fits House A’s 2026 season.' },
    'bacterial-speck-spot': { act: ['Check the green fruit', 'Flat black specks, or raised brown scabs. Keep hands and tools off wet plants.'], pic: null, say: () => 'On a leaf they look the same. Check a green fruit.',
      look: ['Green fruit: tiny flat black specks, or raised brown scabs'], weather: () => 'No line. Speck likes it cool and wet, spot 75 to 86°F and wet', about: 'Not known. They come on seed, old plants and weeds', worse: 'Working wet plants, hand-watered plugs, one bad seed lot', next: 'A lab can tell which it is', rests: 'No rule is published. That isn’t the same as a low risk.' },
    'tomato-septoria': { act: ['Take off spotted lower leaves', 'Small round spots, gray with a dark edge, on the lowest leaves first. Bag them.'], pic: 'find-t-sept',
      say: (t, a, st) => (t.level === 'No reading' ? (st.left ? 'Its nights since planting are still being read.' : 'Too many nights were not read to count its points.') : t.answers.weatherState === 'too-early' ? `${num(t.figure.seasonPoints)} points so far this season. It counts from ${t.series.firstSeasonPoints}.` : a ? (a.afterFigure === null ? untold : uncounted(a) ? `Dry leaves would have kept the season under ${t.series.firstSeasonPoints} points, where it does not count yet.` : a.moved ? `Dry leaves would have kept the week at ${num(a.afterFigure)} points.` : 'Dry leaves would not have changed the week.') : `${t.figure.label.startsWith('at least') ? 'At least ' : ''}${num(t.figure.value)} points in the last seven nights.`),
      look: ['Lowest leaves first: many small round spots, gray with a dark edge and black dots'], weather: t => `${num(t.figure.sevenDayPoints)} points in the last seven nights, Medium from ${t.series.mediumLine}. It counts once the season has ${t.series.firstSeasonPoints} and the plants are five weeks in the ground`, about: 'You get some. No house or date is on record', worse: 'Old stakes and clips, the same bed as last year, splashing', next: 'Early blight counts the same points', rests: 'The points were made for early blight. No High line is set, so it never reads High from the weather alone.' },
    'cucumber-downy': { act: ['Turn on Dehumidify, nights', 'Over 85%. It vents, warms, and vents again. Set it at the controller.'], quiet: ['Ask if it is reported near', 'It blows in from farms south of here. Near means Massachusetts, Rhode Island, Connecticut or Long Island.'], pic: 'find-c-dm',
      say: (t, a) => (a ? dried(t, a) : SUITED[t.answers.weatherState] || NIGHT['no-reading']()),
      look: ['Angular yellow patches, gray fuzz under. Look early in the day'], weather: t => `${hours(t.figure.value)} last night${t.figure.neededHours ? `. It needs ${one(t.figure.neededHours)} at that temperature` : ''}`, about: gone, worse: 'A variety with no resistance', next: 'It shows 4 to 7 days after it lands', rests: 'Weather alone proves nothing. Once it is reported near, this is a good rule.' },
    'powdery-mildew': { act: ['Look at the older leaves', 'Cucumbers: white patches, both sides. Peppers: brownish powder under the leaf.'], pic: 'find-c-pm', say: (t, a) => (a ? 'Dehumidify does nothing for powdery mildew.' : 'It doesn’t need wet leaves. Look on Monday.'),
      look: ['Cucumbers: white patches on older leaves, both sides', 'Peppers: brownish powder under the leaf, faint yellow on top'], weather: () => 'No line for either crop', about: 'Cucumbers from early July, peppers from late June', worse: 'Crowding, shade, high nitrogen', next: 'On cucumbers a round takes 3 to 7 days', rests: 'No level, because no line is published for either crop.' },
    'gray-mold': { act: ['Turn on Dehumidify, nights', 'Over 85%. It vents, warms, and vents again. Set it at the controller.'], quiet: ['Look at the cuts', 'Gray fuzz where fruit was cut, and on fruit tips with the old flower on.'], pic: 'find-c-gray',
      say: (t, a) => (t.figure.value === null ? NIGHT['no-reading']() : a ? `${dried(t, a)} No line says how many matter.` : 'The wet hours are counted, but no line says how many matter.'),
      look: ['Cucumbers: fruit tips with the old flower on', 'Cucumbers: cut stems', 'Peppers: where fruit was cut'], weather: t => (t.figure.value === null ? 'Last night was not read' : `${hours(t.figure.value)} last night, with no line. The nearest advice is to keep humidity under 85%`), about: 'Always', worse: 'Old flowers left on the fruit, wounded stems', next: 'Your own dates would settle a line', rests: 'No rule is published for these crops. That isn’t the same as a low risk.' },
    'bacterial-spot': { act: ['Check the green peppers', 'Raised brown scabs on the fruit. Keep hands and tools off wet plants.'], pic: null, say: () => 'It likes 75 to 86°F and wet. No rule says when it is safe.',
      look: ['Green fruit: raised brown scabs'], weather: () => 'No line. It likes 75 to 86°F and wet, no hours given', about: 'Not known. It comes on seed, volunteers and old crop', worse: 'Working wet plants, hand-watered plugs', next: 'Look at green fruit once they set', rests: 'No rule is published. That isn’t the same as a low risk.' }
  };
  const SUITED = { suits: 'Last night suited it.', partly: 'Last night nearly suited it.', no: 'Last night was too short for it.' };
  const downy = (t, a) => (a && a.moved && a.afterFigure !== null ? `With the step the leaves would have been wet for ${one(a.afterFigure)} hours.` : SUITED[t.answers.weatherState] || NIGHT['no-reading']());
  Object.assign(WORDS, {
    'basil-downy': { act: ['Look under the basil leaves', 'Yellow between the veins on top, gray dust under.'], quiet: WORDS['cucumber-downy'].quiet, pic: null, say: downy, look: ['Yellow between the veins on top, gray dust under'],
      weather: t => `${hours(t.figure.value)} in a row last night. High from ${t.series.highLine}`, about: gone, worse: 'A variety with no resistance', next: 'It shows 5 to 10 days after it lands', rests: 'Weather alone proves nothing. Once it is reported near, this is a good rule.' },
    'lettuce-downy': { act: ['Look at the older lettuce leaves', 'Pale angular patches on top, white fuzz under.'], pic: null, say: downy, look: ['Pale angular patches on top, white fuzz under'],
      weather: t => `${hours(t.figure.value)} last night at 41 to 75°F. High from ${t.series.highLine}, Medium from ${t.series.mediumLine}`, about: 'Not known. Whether it lives over winter here is not settled', worse: 'A variety with no resistance to the races about', next: 'It shows 5 to 7 days after', rests: 'Low, until it is known if it is about.' },
    'flower-gray-mold': { act: ['Check the open blooms', 'Take off spent blooms, and look for tan flecks on the petals.'], pic: null, say: (t, a) => (a && a.moved && a.afterFigure !== null ? downy(t, a) : NIGHT[t.answers.weatherState]('gray mold')), look: ['Open blooms: tan flecks on the petals, spots on lilies'],
      weather: t => `${hours(t.figure.value)} last night at 55 to 65°F. High from ${t.series.highLine}`, about: 'Always', worse: 'Old blooms left on, crowding', next: 'Look at the open blooms on Monday', rests: 'Low. Nothing is measured beside the blooms.' },
    'flower-powdery': { act: ['Look at the lower leaves', 'White patches on the lower leaves first.'], pic: null, say: () => 'Powdery mildew is a weekly look.', look: ['Lower leaves: white patches'], weather: () => 'No line', about: 'On old plants', worse: 'Crowding and shade', next: 'A new round can show in 3 to 7 days', rests: 'No level, because no line is published.' },
    'flower-rust-downy': { act: ['Look under the leaves', 'Rusty bumps, or pale patches with fuzz under.'], pic: null, say: () => 'No rule says when either one is safe.', look: ['Under the leaves: rusty bumps, or pale patches with fuzz'], weather: () => 'No line. Both like wet leaves and humidity over 85%', about: 'Not known', worse: 'Wet leaves', next: 'Look under the leaves on Monday', rests: 'No rule is published. That isn’t the same as a low risk.' }
  });
  const PEPPERS = { pic: null, act: ['Look at the older leaves', 'Brownish powder under the leaf.'], look: ['Brownish powder under the leaf, faint yellow on top'] };
  Object.assign(WORDS, {
    'cucumber-powdery': { ...WORDS['powdery-mildew'], act: ['Look at the older leaves', 'White patches, both sides.'], look: WORDS['powdery-mildew'].look.slice(0, 1), about: 'From early July', next: 'A round takes 3 to 7 days', weather: () => 'No line', rests: 'No level, because no line is published.' },
    'pepper-powdery': { ...WORDS['powdery-mildew'], ...PEPPERS, about: 'From late June', next: 'Look each week', weather: () => 'No line', rests: 'No level, because no line is published.' },
    'cucumber-gray-mold': { ...WORDS['gray-mold'], look: WORDS['gray-mold'].look.slice(0, 2) },
    'pepper-gray-mold': { ...WORDS['gray-mold'], pic: null, quiet: ['Look at the cuts', 'Gray fuzz where fruit was cut.'], look: WORDS['gray-mold'].look.slice(2) }
  });
  /** A disease with no words of its own here says what the rules say. */
  const plain = t => ({ act: [t.action.title, t.action.detail], pic: null, say: (_, a) => (a ? a.sentence : t.sentence), look: t.lookFor.notes, weather: () => t.answers.weather, about: t.answers.about, worse: t.answers.defences.join(', '), next: t.answers.whatNext, rests: '' });
  const wordsOf = t => WORDS[t.id] || plain(t);
  /** A night that still has hours to run and could yet do more than it has: its figures are so far. ends: the hour it is counted to, or null once it is over. */
  const running = (t, ends) => ends !== null && ['nightbars', 'season', 'points'].includes(t.series?.kind) && ['no', 'partly', 'no-rule-yet'].includes(t.answers.weatherState);
  /** Such a night with no level to give yet. One already Medium or High can't fall again, so it stands. */
  const unended = (t, ends) => running(t, ends) && t.answers.weatherState !== 'no-rule-yet' && !['Medium', 'High'].includes(t.level);
  const LEVEL = { suits: { words: 'Weather suits it', tone: 'near' }, partly: { words: 'Partly suits it', tone: 'near' } };
  /** The word on a disease. Where nobody has read whether it is near, weather that partly suits it is no "Low". */
  function levelOf(t, ends) {
    if (unended(t, ends)) return { words: 'Not over yet', tone: 'none' };
    return (t.answers.aboutState === 'not-near' && LEVEL[t.answers.weatherState]) || { words: SAID[t.level] || t.level, tone: t.tone };
  }
  const TONE = { High: 'bad', Medium: 'warn', 'No reading': 'none', Low: 'ok', 'Low, too early to count': 'ok' };
  /** The word a step would have left on it, or null where it is the same. near: the step's effect worked out as if the disease were near, which tells apart what "none near" runs together. */
  function levelAfter(t, near) {
    const a = t.stepEffect;
    if (!a || !a.moved) return null;
    if (t.series?.kind === 'slope') {   // its figure is a week ahead: the step is credited only with what the same week without it would not have done
      const { highLine, mediumLine } = t.series, state = v => (v >= highLine ? 'suits' : v >= mediumLine ? 'partly' : 'no');
      if (state(a.asIsAhead) !== t.answers.weatherState || state(a.afterFigure) === t.answers.weatherState) return null;
    } else if (a.afterLevel === t.level && t.answers.aboutState !== 'not-near') return null;
    const to = t.answers.aboutState === 'not-near' ? LEVEL[{ High: 'suits', Medium: 'partly' }[near?.stepEffect?.afterLevel]] || (near?.stepEffect?.afterLevel === 'Low' ? { words: 'Low', tone: 'ok' } : { words: 'No reading', tone: 'none' }) : { words: SAID[a.afterLevel] || a.afterLevel, tone: TONE[a.afterLevel] || t.tone };
    return to.words === levelOf(t, null).words ? null : to;
  }
  /** What to do now: the rules' own step, or a look where last night gave no reason for it. { kind, title, detail, step } */
  function actionOf(t, ends) {
    const w = wordsOf(t), idle = w.quiet && (unended(t, ends) || (running(t, ends) && t.answers.weatherState === 'no-rule-yet') || t.action.kind === 'wait' || ['no', 'no-reading'].includes(t.answers.weatherState) || t.figure.value === null || (t.answers.weatherState === 'no-rule-yet' && !t.figure.value));
    const [title, detail] = idle ? w.quiet : w.act;
    return { kind: idle ? 'walk' : t.action.kind, title, detail, step: idle ? null : t.action.step };
  }
  const WHO = { walk: 'Monday’s walk', call: 'Tonight, your call', panel: 'Tonight, at the controller', wait: 'Waiting' };

  // ── what the farm walk found, by the rules' names ──
  const CROPS = [['tomato', /tomato/i], ['cucumber', /cucumber|\bcuke/i], ['pepper', /pepper|jalape|shishito|habaner|poblan/i], ['basil', /basil/i], ['lettuce', /lettuce|salad/i], ['flower', /lil(y|ies)|lisianthus|dahlia|zinnia|cosmos|snapdragon|gladiolus|flower/i]];
  const NAMES = { tomato: 'Tomatoes', cucumber: 'Cucumbers', pepper: 'Peppers', basil: 'Basil', lettuce: 'Lettuce', flower: 'Cut flowers' };
  const FOUND = { leafMold: () => 'leaf-mold', septoria: () => 'septoria', bactSpeck: () => 'bacterial-speck', bactSpot: () => 'bacterial-spot', bacterial: () => 'bacterial-spot',
    grayMold: c => (c === 'tomato' ? 'gray-mold' : `${c}-gray-mold`), grayMoldFruit: c => (c === 'tomato' ? 'gray-mold' : `${c}-gray-mold`), powderyMildew: c => `${c}-powdery`, downyMildew: c => `${c}-downy` };
  function findsIn(gardenId, standing) {
    const out = {}, cropsOf = bedId => [...new Set(standing.filter(o => !bedId || o.bedId === bedId).map(o => o.kind))];
    for (const f of K.openFinds(App.state.plan.lrfNext?.waterFeed, gardenId, shift(today(), 1))) {
      if (!FOUND[f.code]) continue;
      for (const bed of f.places.length ? f.places.map(p => p.bedId) : [null]) for (const crop of cropsOf(bed)) out[FOUND[f.code](crop)] = true;
    }
    return out;
  }

  /** What stands in a garden today, a line a bed: { bedId, planted, out, kind }. */
  function standingIn(g) {
    const eng = App.state.engine;
    return root.LRFCore.units(eng, g.id, today()).climate.occupants.map(o => ({ bedId: o.bedId, planted: o.planted || (Number.isFinite(o.ageDays) ? shift(today(), -Math.max(0, Math.round(o.ageDays))) : null), out: o.out, kind: (CROPS.find(([, name]) => name.test(`${o.crop || ''} ${eng.crop(o.cropId)?.name || ''}`)) || ['other'])[0] }));
  }

  // ── the leaf mold line on Today ──
  const LATER = 15 * 6e4, STILL = 1500, watched = {};   // LATER: before a record that could not be read is asked for again; STILL: with no press for this long the list may be drawn again
  let pressed = 0;
  document.addEventListener('pointerdown', () => {
    pressed = Date.now();
  }, { capture: true, passive: true });
  /** Draws a page again with what was read, once nothing on it is being pressed, typed in or answered: a line more in a list moves what is under it. */
  function whenStill(view, draw) {
    if (App.state.view !== view) return;   // it is drawn when it is next opened
    if (Date.now() - pressed < STILL || document.querySelector('dialog[open], #swWrap .np-job-card') || document.activeElement?.matches('input, textarea, select')) setTimeout(() => whenStill(view, draw), STILL);
    else draw();
  }
  const sayOnToday = () => whenStill('sow', () => root.LRFSowView.render());
  /** The houses with a controller where tomatoes stand today: { r, g, planted }, planted: the day the first of them went in. */
  const withTomatoes = () => root.LRFHousesData.filter(r => !r.offController).flatMap(r => {
    const g = root.LRFWaterSeason.resolveGarden(App.state.engine, r), planted = g && App.shows().garden(g) && standingIn(g).filter(o => o.kind === 'tomato').map(o => o.planted).filter(Boolean).sort()[0];
    return planted ? [{ r, g, planted }] : [];
  });
  /** Reads a house's nights back from the last one, as far as they were damp or to the day its tomatoes went in, and keeps in `st` what the rule says of them. */
  async function watch(place, st) {
    const rec = await recordOf(place.id), nights = new Map(), was = st.due;
    let alert = null, first = shift(st.night, 1);
    while (first > st.planted && (!alert || alert.streakNights === nights.size)) {
      const last = shift(first, -1), from = shift(last, nights.size ? -6 : 0);
      first = from < st.planted ? st.planted : from;
      for (let d = first; d <= last; d = shift(d, 1)) if (!rec.kept.has(d)) [d, shift(d, 1)].forEach(rec.day);
      for (const night of (await R.loadHistory(place, first, last, rec.day, { cache: rec.cache, nowMs: Date.now() })).days) nights.set(night.date, night);
      alert = R.leafMoldFiveNightAlert(nights, st.night, st.planted);
    }
    st.read = !alert || (alert.streakNights !== null && !rec.unanswered);   // a day that was not answered would end the run early, and say a wrong number of nights
    st.due = st.read && alert?.alertDue ? alert.streakNights : 0;
    if (watched[place.id] === st && st.due !== was) sayOnToday();
  }
  /** A row for each house of tomatoes whose damp nights running reached the line last night, or a whole number of weeks past it: { id, house, garden, text, act, pic }. What is not read yet is read, and Today drawn again. */
  function spells() {
    if (App.crew || !App.feature('pests') || !App.feature('water') || !root.LRFClimateView.on() || !root.LRFService.signIn()) return [];
    const night = lastNight(), over = R.isDayFinished(night, Date.now());
    return withTomatoes().flatMap(({ r, g, planted }) => {
      const key = [night, over ? '' : new Date(Date.now()).getHours(), planted, root.LRFService.signIn()].join('|'), was = watched[r.id];
      if (!was || was.key !== key || (!was.read && Date.now() - was.at > LATER)) {
        const st = watched[r.id] = { key, night, planted, at: Date.now(), read: false, due: was?.night === night ? was.due : 0 };
        watch({ ...r, name: g.name }, st).catch(() => {});   // read again after a while
      }
      const { due } = watched[r.id];
      return due ? [{ id: `damp-${g.id}-${night}`, house: r.id, garden: g, text: `${g.name}: ${num(due)} damp nights running, good for leaf mold`, act: WORDS['tomato-leaf-mold'].act[0], pic: `pictures/${WORDS['tomato-leaf-mold'].pic}.webp` }] : [];
    });
  }

  // ── the nights at High, for the signs on Pests ──
  const SHOWN = 14, WINDOW = 13;   // nights before the last that a sign can rest on (leaf mold's of eight days ago, and the week before it), and the further ones its two-week average reads
  const lately = {};
  let given = { parts: [], list: [] };
  /** Reads a house's nights up to the last one that is over, and keeps in `st` those at High by the weather alone: what was found there has a second look of its own. */
  async function lookBack({ r, g }, last, st, draw) {
    const farm = root.LRFService.signIn(), rec = await recordOf(r.id), place = { ...r, name: g.name }, from = shift(last, -SHOWN - WINDOW), history = [], high = [];
    for (let end = last; end >= from; end = shift(end, -AT_ONCE)) {
      if (lately[r.id] !== st || root.LRFService.signIn() !== farm) return;   // another farm was signed in to: its nights are not this one's
      const first = shift(end, 1 - AT_ONCE) < from ? from : shift(end, 1 - AT_ONCE);
      for (let d = first; d <= end; d = shift(d, 1)) if (!rec.kept.has(d)) [d, shift(d, 1)].forEach(rec.day);
      history.push(...(await R.loadHistory(place, first, end, rec.day, { cache: rec.cache, nowMs: Date.now() })).days);
    }
    for (let night = shift(last, -SHOWN); night <= last; night = shift(night, 1)) {
      const { threats } = R.threatsFor(place, night, { engine: App.state.engine, gardenId: g.id, planDate: today(), history, nowMs: Date.now() });
      high.push(...threats.filter(t => t.level === 'High').map(t => ({ gardenId: g.id, risk: t.id, night, value: t.figure.value })));
    }
    st.read = !rec.unanswered;
    if (lately[r.id] !== st || JSON.stringify(high) === JSON.stringify(st.high)) return;
    st.high = high;
    whenStill('pests', draw);
  }
  /**
   * The last nights at High of the houses where tomatoes stand: { gardenId, risk, night, value }, night: the day it began. The list is the same one until a night in it changes.
   * What is not read yet is read, and draw() called once it says something new. A house whose humidity is not read has none.
   */
  function suited(draw) {
    const on = !App.crew && App.feature('pests') && root.LRFClimateView.on() && root.LRFService.signIn(), night = lastNight(), last = R.isDayFinished(night, Date.now()) ? night : shift(night, -1);
    const parts = !on ? [] : withTomatoes().map(x => {
      const who = [x.g.id, x.planted, root.LRFService.signIn()].join('|'), key = `${last}|${who}`, was = lately[x.r.id];
      if (!was || was.key !== key || (!was.read && Date.now() - was.at > LATER)) {
        const st = lately[x.r.id] = { key, who, at: Date.now(), read: false, high: was?.who === who ? was.high : [] };
        lookBack(x, last, st, draw).catch(() => {});   // read again after a while
      }
      return lately[x.r.id].high;
    });
    if (parts.length !== given.parts.length || parts.some((p, i) => p !== given.parts[i])) given = { parts, list: parts.flat() };
    return given.list;
  }

  function start(view) {
    const houses = {}, first = {};   // by house: what is read of its nights, and what is pressed on its card; and the disease it is opened on from another page

    // ── reading the nights ──
    /** Reads a house's nights back from the last one, the newest first, and draws again once there is enough for all but the season's points, and at the end. */
    async function read(id, place, st, from) {
      const rec = await recordOf(id), raw = await Promise.all([rec.day(st.night), rec.day(shift(st.night, 1))]);
      st.missed = raw.includes(null);
      st.readings = raw.flatMap(rows => (Array.isArray(rows) ? rows : rows?.points || []));
      for (let last = st.night; last >= from && houses[id] === st; last = shift(last, -AT_ONCE)) {
        const first = shift(last, 1 - AT_ONCE) < from ? from : shift(last, 1 - AT_ONCE);
        for (let d = first; d <= last; d = shift(d, 1)) if (!rec.kept.has(d)) [d, shift(d, 1)].forEach(rec.day);
        const { days } = await R.loadHistory(place, first, last, rec.day, { cache: rec.cache, nowMs: Date.now() });
        if (houses[id] !== st) return;
        for (const night of days) st.days.set(night.date, night);
        st.left = first > from;
        if (!rec.answered) {   // the service gave nothing at all: what is kept is no word on last night
          st.failed = true;
          st.left = false;
        }
        if (!st.left || st.days.size === LATELY) view.draw();
        if (st.failed) return;
      }
    }
    /** What is known of a house's nights, asked for when it is first shown and again when there is a newer night. */
    function stateOf(id, x, standing) {
      const night = lastNight(), over = R.isDayFinished(night, Date.now()), sensor = !!x && root.LRFClimateKit.hasHum(x), planted = standing.map(o => o.planted).filter(Boolean).sort()[0] || night;
      const key = [night, over ? '' : new Date(Date.now()).getHours(), planted, sensor, root.LRFService.signIn()].join('|'), was = houses[id];
      if (was && was.key === key) return was;
      const st = houses[id] = { key, night, ends: over ? null : endOf(night), sensor, planted, days: new Map(), readings: null, left: sensor, failed: false, missed: false, picked: was?.picked || first[id] || '', step: '', why: was?.why || false };
      const near = shift(night, 1 - LATELY);
      if (sensor) read(id, { ...root.LRFHousesData.find(r => r.id === id), id, name: view.name(id) }, st, planted < near ? planted : near).catch(() => {
        st.failed = true;
        st.left = false;
        view.draw();
      });
      return st;
    }

    // ── the graphs ──
    const text = (x, y, words, a = {}) => s('text', { x, y, 'text-anchor': a.at || 'start', 'data-look': a.look || null, 'data-bold': !!a.bold }, words);
    const svg = (box, said, ...marks) => box.replaceChildren(s('svg', { width: box.clientWidth, height: box.clientHeight, role: 'img', 'aria-label': said }, marks));
    const line = points => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
    /** A line over what was read, broken where a day was not. */
    const runs = points => points.reduce((out, p) => {
      if (!p) out.push([]);
      else out.at(-1).push(p);
      return out;
    }, [[]]).filter(r => r.length);
    const FOOT = 24;
    /** Wet hours of each night for two weeks, on their lines; with a step, last night as it would have been before the one it was. */
    function nightBars(box, t, after) {
      const W = box.clientWidth, base = box.clientHeight - FOOT, { nights, highLine: high, mediumLine: medium } = t.series, left = high ? 72 : 0, gap = (W - left) / nights.length, most = Math.max(12, ...nights.map(n => n.value || 0)) * 1.12, y = v => base - (v / most) * (base - 8), wide = W >= 440;
      const look = v => (high && v >= high ? 'bad' : medium && v >= medium ? 'warn' : high ? null : 'wet');
      const bar = (i, v, kind) => s('rect', { x: left + gap * i + gap * 0.14, y: Math.min(y(v), base - 2), width: gap * 0.72, height: Math.max(2, base - y(v)), rx: 4, 'data-look': kind });
      const band = (from, to, kind) => s('rect', { x: left, y: y(to), width: W - left, height: y(from) - y(to), rx: 6, 'data-band': kind });
      const n = nights.length - 1, shown = after ? after.afterFigure : nights[n].value, part = (x, v) => x.incomplete && !(high && v >= high);   // half of a night was not read: its hours are the least it had
      svg(box, `${nights.map(x => `${dayOf(x.date)}: ${x.value === null ? 'not read' : (x.incomplete ? 'at least ' : '') + hours(x.value)}`).join(', ')}${after ? `. With the step, last night: ${shown === null ? 'not known' : hours(shown)}` : ''}`,
        high ? [band(high, most, 'bad'), text(0, y(high) + 4, `High ${high} h`), medium ? [band(medium, high, 'warn'), text(0, y(medium) + 4, `Med. ${medium} h`)] : null] : null,
        nights.map((x, i) => {
          const v = i === n ? shown : x.value, mid = left + gap * (i + 0.5);
          return [i === n && after && x.value !== null ? bar(i, x.value, 'was') : null, v === null ? text(mid, base - 6, '?', { at: 'middle' }) : bar(i, v, part(x, v) ? 'part' : look(v)), v !== null && (wide || i === n) ? text(mid, y(v) - 6, part(x, v) ? `${one(v)}+` : one(v), { at: 'middle', bold: true }) : null];
        }),
        nights.map((x, i) => (i === n || (i < n - (wide ? 2 : 4) && i % (wide ? 3 : 5) === 0) ? text(i === n ? W : i ? left + gap * (i + 0.5) : left, base + 18, i === n ? 'Last night' : dayOf(x.date), { at: i === n ? 'end' : i ? 'middle' : 'start', bold: i === n }) : null)));
    }
    /** Damp hours a day over two weeks, for the four weeks behind, and a week ahead if the nights go on so. */
    function slope(box, t, after) {
      const W = box.clientWidth, base = box.clientHeight - FOOT, { back, highLine: high, mediumLine: medium, aheadAsIs } = t.series, read = back.map(b => b.avg).filter(v => v !== null), most = Math.max(high + 4, ...read) + 0.5, least = Math.min(medium - 3, ...read), days = after?.moved && aheadAsIs !== null ? 36 : 29;
      const x = i => (i / (days - 1)) * (W - 8), y = v => base - ((v - least) / (most - least)) * base, now = back.at(-1).avg, band = (from, to, kind, words) => [s('rect', { x: 0, y: y(to), width: W, height: y(from) - y(to) - 2, rx: 6, 'data-band': kind }), text(8, y(from) - 8, words)];
      svg(box, `Damp hours a day over two weeks${now === null ? ' are not known' : `: ${one(now)} now`}. High from ${high}, Medium from ${medium}`, band(high, most, 'bad', 'High'), band(medium, high, 'warn', 'Medium'), band(least, medium, 'ok', 'Low'),
        runs(back.map((b, i) => (b.avg === null ? null : [x(i), y(b.avg)]))).map(r => s('path', { d: line(r), 'data-line': 'read' })),
        now !== null && days > 29 ? [s('path', { d: line([[x(28), y(now)], [x(35), y(aheadAsIs)]]), 'data-line': 'was' }), s('path', { d: line([[x(28), y(now)], [x(35), y(after.afterFigure)]]), 'data-line': 'go' }), text(W - 8, y(after.afterFigure) + (after.afterFigure < aheadAsIs ? 20 : -10), one(after.afterFigure), { at: 'end', bold: true })] : null,
        now !== null ? [s('circle', { cx: x(28), cy: y(now), r: 6 }), text(x(28) - 12, y(now) - 10, `${one(now)} h a day`, { at: 'end', bold: true })] : null,
        text(0, base + 18, dayOf(back[0].date)), W >= 440 ? text(x(14), base + 18, dayOf(back[14].date), { at: 'middle' }) : null, text(days > 29 ? x(28) : W, base + 18, 'Now', { at: days > 29 ? 'middle' : 'end', bold: true }), days > 29 && W >= 440 ? text(W, base + 18, 'In a week', { at: 'end' }) : null);
    }
    /** Septoria's points of the last seven nights since planting, and from when they count. */
    function points(box, t, after) {
      const W = box.clientWidth, base = box.clientHeight - FOOT, { points: list, mediumLine: medium, firstCountDate: from } = t.series, left = 72, x = i => left + (i / Math.max(1, list.length - 1)) * (W - left - 8), most = Math.max(16, ...list.map(p => p.sevenDayPoints || 0)), y = v => base - (v / most) * (base - 20);
      const begins = from ? list.findIndex(p => p.date === from) : list.length - 1, n = list.length - 1, unknown = t.answers.weatherState === 'no-reading', least = list[n].nightsNotRead > 0, v = unknown ? null : after && t.answers.weatherState !== 'too-early' && after.afterFigure !== null && !uncounted(after) ? after.afterFigure : list[n].sevenDayPoints, months = list.map((p, i) => [p.date, i]).filter(([d, i]) => i && d.endsWith('-01'));
      svg(box, `Points of the last seven nights${v === null ? ' are not known' : `: ${least ? 'at least ' : ''}${num(v)}`}. ${from ? `They count from ${dayOf(from)}` : 'It is too early to count them'}`,
        s('rect', { x: left, y: 0, width: Math.max(0, x(begins) - left), height: base, rx: 6, 'data-band': 'early' }), x(begins) - left > 120 ? text((left + x(begins)) / 2, 16, 'Too early to count', { at: 'middle' }) : null,
        s('path', { d: line([[left, y(medium)], [W, y(medium)]]), 'data-line': 'rule' }), text(0, y(medium) + 4, `Medium ${medium}`),
        runs(list.map((p, i) => (p.sevenDayPoints === null || p.nightsNotRead > 1 ? null : [x(i), y(p.sevenDayPoints)]))).map(r => s('path', { d: line(r), 'data-line': 'read' })),
        v === null ? null : [s('circle', { cx: x(n), cy: y(v), r: 6 }), text(W, y(v) - 12, `${least ? 'At least ' : ''}${num(v)} points`, { at: 'end', bold: true })],
        months.filter((_, i) => W >= 440 || i % 2 === 0).map(([d, i]) => text(x(i), base + 18, E.s2d(d).toLocaleDateString('en-US', { month: 'short' }), { at: 'middle' })));
    }
    /** A weekly look: today, the next two walks, and how soon a new round can show. */
    function weeks(box, t) {
      const W = box.clientWidth, now = today(), first = Math.round((E.s2d(monday()) - E.s2d(now)) / 864e5), n = first + 9, gap = W / n, r = Math.min(20, gap * 0.4), y = 76, mid = i => gap * (i + 0.5), fast = t.series.fastDays, held = (x, half) => Math.max(half, Math.min(W - half, x));
      svg(box, `A weekly look. The next is ${dayOf(monday())}. A new round can show in ${fast} days`, Array.from({ length: n }, (_, i) => {
        const look = i === first || i === first + 7;
        return [s('circle', { cx: mid(i), cy: y, r: look ? r : r * 0.6, 'data-look': look ? 'look' : i ? null : 'today' }), look ? [text(mid(i), y + 5, String(E.s2d(shift(now, i)).getDate()), { at: 'middle', look: 'on', bold: true }), text(held(mid(i), 52), y - r - 12, i ? `Look, ${dayOf(shift(now, i))}` : 'Look today', { at: 'middle', bold: true })] : i ? null : text(held(mid(0), 18), y + r + 16, 'Today', { at: 'middle' })];
      }), s('path', { d: line([[mid(first), y + r + 32], [mid(first + 7), y + r + 32]]), 'data-line': 'track' }), s('path', { d: line([[mid(first), y + r + 32], [mid(first + fast), y + r + 32]]), 'data-line': 'round' }),
      text(held((mid(first) + mid(first + 7)) / 2, 150), y + r + 60, fast < 7 ? `A new round can show in ${fast} days, inside the week` : 'A new round can show in as little as 7 days', { at: 'middle' }));
    }
    /** Cucumbers' downy mildew: how long they stand, which nights suited it, and when it is usually near. */
    function season(box, t, after, st) {
      const W = box.clientWidth, year = st.night.slice(0, 4), a = E.s2d(`${year}-04-01`), z = E.s2d(`${year}-11-01`), x = iso => Math.max(0, Math.min(1, (E.s2d(iso) - a) / (z - a))) * W, high = 20, rows = [28, 92, 156], bar = (i, from, to, kind) => s('rect', { x: x(from), y: rows[i], width: Math.max(4, x(to) - x(from)), height: high, rx: 10, 'data-bar': kind });
      const out = st.standing.filter(o => o.kind === 'cucumber').map(o => o.out).filter(Boolean).sort().at(-1) || `${year}-10-31`, suited = [...st.days.values()].filter(d => d.date >= st.planted && d.cucumberDowny?.level === 'bad'), now = after ? after.afterLevel : t.level, word = running(t, st.ends) ? 'So far' : 'Last night';
      svg(box, `The cucumbers stand until ${dayOf(out)}. ${num(suited.length)} nights suited downy mildew. It is usually near from mid August`, ['04', '05', '06', '07', '08', '09', '10'].map((m, i) => (W >= 440 || i % 2 === 0 ? [s('path', { d: line([[x(`${year}-${m}-01`), 0], [x(`${year}-${m}-01`), box.clientHeight - FOOT]]), 'data-line': 'grid' }), text(x(`${year}-${m}-01`) + 4, box.clientHeight - 6, E.s2d(`${year}-${m}-01`).toLocaleDateString('en-US', { month: 'short' }))] : null)),
        text(2, rows[0] - 8, `Cucumbers here until ${dayOf(out)}`), bar(0, st.standing.filter(o => o.kind === 'cucumber').map(o => o.planted).filter(Boolean).sort()[0] || st.planted, out, 'ok'),
        text(2, rows[1] - 8, 'Nights that suited it'), suited.map(d => s('rect', { x: x(d.date), y: rows[1], width: Math.max(2, W / 214 - 1), height: high, 'data-bar': 'wet' })), s('circle', { cx: x(st.night), cy: rows[1] + high / 2, r: 7, 'data-look': /suits|High/.test(now) ? 'wet' : 'open' }), text(Math.min(x(st.night) + 12, W - 64), rows[1] + high / 2 + 4, word, { bold: true }),
        text(W, rows[2] - 8, 'When it is usually near', { at: 'end' }), bar(2, `${year}-07-01`, `${year}-08-15`, 'maybe'), bar(2, `${year}-08-15`, `${year}-09-30`, 'near'));
    }
    /** Bacterial spot: the warmth it likes, against what the house had the day of last night. */
    function warmth(box, t) {
      const W = box.clientWidth, base = box.clientHeight - FOOT, [low, high] = t.series.warmthRangeF, x = v => ((Math.max(45, Math.min(100, v)) - 45) / 55) * W, { dayMinTempF: min, dayMaxTempF: max } = t.series;
      svg(box, `It likes ${low} to ${high} degrees and wet. The house was ${Math.round(min)} to ${Math.round(max)} degrees`, s('rect', { x: x(low), y: 0, width: x(high) - x(low), height: base, rx: 6, 'data-band': 'warn' }), text((x(low) + x(high)) / 2, 20, W >= 440 ? `It likes ${low} to ${high}°F, wet` : `Likes ${low}–${high}°F`, { at: 'middle', bold: true }),
        text(x(min), base / 2 - 8, 'The house, the day before last night'.slice(0, W >= 440 ? undefined : 9)), s('rect', { x: x(min), y: base / 2, width: Math.max(4, x(max) - x(min)), height: 28, rx: 14, 'data-bar': 'was' }), text(x(min) - 8, base / 2 + 19, `${Math.round(min)}°`, { at: 'end', bold: true }), text(x(max) + 8, base / 2 + 19, `${Math.round(max)}°`, { bold: true }),
        [50, 60, 70, 80, 90].map(v => text(x(v), base + 18, `${v}°F`, { at: 'middle' })));
    }
    const GRAPHS = { nightbars: nightBars, slope, points, weeks, season, warmth };
    /** The graph of a disease; where last night gives nothing to draw, what the disease looks like. */
    function graph(t, after, st) {
      const { series } = t, known = series && GRAPHS[series.kind] && (series.kind === 'weeks' || (st.sensor && !st.failed && (series.kind === 'nightbars' || series.kind === 'season' ? series.nights.some(n => n.value !== null) : series.kind === 'slope' ? series.back.some(b => b.avg !== null) : series.kind === 'points' ? series.points.length > 1 && !st.left : series.dayMinTempF !== null)));
      if (known) return view.chart(box => GRAPHS[series.kind](box, t, after, st), 'risk');
      if (series?.kind === 'fruits') return [h('div.np-rk-pair', [['find-t-speck', 'Speck', 'tiny, black and flat'], ['find-t-spot', 'Spot', 'brown scabs, raised']].map(([src, name, words]) => h('figure', h('img', { src: picture(src), alt: '' }), h('figcaption', h('b', name), h('small', words))))), h('small.np-rk-made', 'Illustrations')];
      return null;
    }

    // ── the card ──
    const pill = level => h('span.np-rk-level', { 'data-look': level.tone }, level.words);
    const same = (a, b) => a && b && a.kind === b.kind && a.targetTempF === b.targetTempF;
    const jobId = (g, t) => `risk-${g.id}-${t.id}-${monday()}`;
    const booked = (g, t) => K.tasks(App.state.plan.lrfNext?.waterFeed).find(job => job.id === jobId(g, t));
    /** A look, put on To do for Monday, or taken off it. */
    function book(g, t, act) {
      const old = App.state.plan.lrfNext?.waterFeed, there = booked(g, t);
      const next = there ? K.removeTask(old, jobId(g, t)) : K.task(old, { id: jobId(g, t), text: `${act.title}, ${g.name}: ${t.name.toLowerCase()}`, note: act.detail, gardenId: g.id, due: monday(), date: today(), at: new Date().toISOString() });
      if (App.saveWaterFeed(next, there ? 'A look taken off To do' : 'A look on To do')) UI.toast(there ? 'Taken off To do' : `On To do for ${dayOf(monday())}`, { label: 'Undo', run: App.undo });
      view.draw();
    }
    const at = (el, name) => {
      el.dataset.at = name;
      return el;
    };
    /** Where on the plant to look, ringed and numbered in the farm walk's own picture of one. */
    function plants(t, w) {
      const crops = [...new Set(t.lookFor.places.map(p => p.split(':')[0]))].filter(c => PLANT[c]);
      return crops.map(crop => {
        const places = t.lookFor.places.map((p, i) => [...p.split(':'), i]).filter(([c]) => c === crop);
        return h('figure.np-rk-plant', s('svg', { viewBox: '0 0 560 900', role: 'img', 'aria-label': 'Where on the plant to look' }, s('svg', { width: 560, height: 900, viewBox: '2800 0 560 900' }, s('image', { href: picture(`look-${PLANT[crop]}`), width: 11700, height: 900 })),
          places.flatMap(([, place, i]) => (SPOTS[PLANT[crop]][place] || []).map(([x, y, r]) => [s('circle', { cx: x, cy: y, r }), w.look.length > 1 ? s('g', s('circle', { cx: x + r * 0.72, cy: y - r * 0.72, r: 20, 'data-look': 'number' }), s('text', { x: x + r * 0.72, y: y - r * 0.72 + 11, 'text-anchor': 'middle' }, String(i + 1))) : null]))));
      });
    }
    /** Why it stands where it does, and where to look for it. */
    function why(t, w, st) {
      const read = t.level !== 'No reading' && t.answers.weatherState !== 'no-reading', said = v => (typeof v === 'function' ? v(t) : v), missed = st.sensor && !st.left ? [...st.days.values()].filter(d => d.date >= st.planted && (d.nightStatus === 'sensor-silent' || d.halfMissing)).length : 0;
      const rows = [['The weather', read ? said(w.weather) : 'Not read'], ['Is it about', ABOUT(t) || said(w.about)], ['Makes it worse', said(w.worse)], ['What next', said(w.next)], ['How sure', [w.rests, missed ? `${num(missed)} night${missed === 1 ? '' : 's'} since planting not read in full.` : ''].filter(Boolean).join(' ')]].filter(([, words]) => words);
      return h('div.np-rk-why', h('div.np-rk-where', plants(t, w), w.pic ? h('figure.np-rk-plant', h('img', { src: picture(w.pic), alt: 'What it looks like' }), h('figcaption', h('small', 'Illustration'))) : null), w.look.length > 1 ? h('ol', w.look.map(words => h('li', words))) : h('p', w.look[0]), h('dl', rows.map(([name, words]) => h('div', h('dt', name), h('dd', words)))));
    }
    /** The pressed disease: its sentence, its graph, and what to do about it. */
    function detail(g, t, st) {
      const w = wordsOf(t), act = actionOf(t, st.ends), after = t.stepEffect, job = booked(g, t), on = act.step ? !!after : !!job, missing = st.days.get(st.night)?.nightMissingHours, wide = innerWidth >= 2400 && !phone(), open = wide || st.why, effect = after && act.step && t.series?.kind !== 'slope' && Number.isFinite(after.afterFigure) && after.afterFigure !== after.beforeFigure;
      const go = act.step ? P.key(on ? 'As it was' : 'See what it does', () => {
        st.step = on ? '' : t.id;
        view.draw();
      }, { on }) : P.key(job?.done ? 'Done' : on ? 'On To do for Monday' : 'Add for Monday', () => book(g, t, act), { on, shut: !!job?.done, icon: on ? 'check' : 'plus' });
      const waits = running(t, st.ends) && !after ? `The night is counted until ${st.ends} am. ${t.series.kind === 'points' ? 'Its points so far are in.' : `${t.figure.value === null ? 'No hours' : hours(t.figure.value)} so far.`}` : '';
      const partly = !running(t, st.ends) && missing > 0 && ['nightbars', 'season'].includes(t.series?.kind) && ['no', 'partly', 'no-rule-yet'].includes(t.answers.weatherState) ? ` ${num(missing)} of its hours ${missing === 1 ? 'was' : 'were'} not read.` : '';
      const whyKey = P.key(open ? 'Hide why' : 'Why, and where', () => {
        st.why = !st.why;
        view.draw();
      }, { look: 'quiet' });
      whyKey.setAttribute('aria-expanded', String(open));
      return h('div.np-rk-one', h('h4', { 'data-own': true }, waits || w.say(t, after, st) + (running(t, st.ends) ? ' The night is not over yet.' : partly)), graph(t, after, st),
        h('div.np-rk-do', w.pic ? h('img', { src: picture(w.pic), alt: '' }) : null, h('p', h('small', WHO[act.kind]), h('b', act.title), h('span', act.detail), effect ? h('span.np-rk-effect', h('s', `${one(after.beforeFigure)} h`), ' ', h('b', `${one(after.afterFigure)} h`), ' wet last night') : null), h('div.np-hs-keys', at(go, 'risk.go'), wide ? null : at(whyKey, 'risk.why'))), open ? why(t, w, st) : null);
    }
    /** What the crops standing in a house are open to, or null where nothing it knows stands there: { g, st, place, ask, risk }. x: the house as it is read, or null where it has no controller. */
    function facing(id, x) {
      const g = view.garden(id), eng = App.state.engine;
      if (!g || !App.feature('pests')) return null;
      const standing = standingIn(g);
      if (!standing.length) return null;
      const st = stateOf(id, x, standing), place = { ...root.LRFHousesData.find(r => r.id === id), id, name: view.name(id) }, ask = { engine: eng, gardenId: g.id, planDate: today(), history: st.days, finds: findsIn(g.id, standing), nowMs: Date.now() };
      st.standing = standing;
      const risk = R.threatsFor(place, st.night, ask);
      return risk.threats.length ? { g, st, place, ask, risk } : null;
    }
    const isEarly = st => st.left && !st.days.size;   // none of its nights is read yet
    /** The card of a house, or null where nothing it knows stands there. */
    function card(id, x) {
      const f = facing(id, x);
      if (!f) return null;
      const { g, st, place, ask } = f, early = isEarly(st);
      let { risk } = f;
      /* a step is one crop's: what it would have done is said of that crop's diseases, and of no other that asks for a step of its own */
      const step = risk.threats.find(t => t.id === st.step && actionOf(t, st.ends).step)?.action.step;
      let near = [];
      if (step && st.readings) {
        const run = R.threatsFor(place, st.night, { ...ask, step, readings: st.readings }), reached = new Set(run.threats.filter(t => same(t.action.step, step)).flatMap(t => t.crops));
        risk = { ...run, threats: run.threats.map(t => (t.crops.some(c => reached.has(c)) && t.stepEffect && (!t.action.step || same(t.action.step, step)) && !unended(t, st.ends) ? { ...t, stepEffect: { ...t.stepEffect, toF: step.targetTempF } } : { ...t, stepEffect: null })) };
        near = R.threatsFor(place, st.night, { ...ask, step, readings: st.readings, reports: { 'leaf-mold': true, 'cucumber-downy': true, 'basil-downy': true } }).threats;
      }
      const list = risk.threats, one = list.find(t => t.id === st.picked) || R.sortThreatsBySeverity(list)[0], crops = [...new Set(list.flatMap(t => t.crops))];
      const note = !st.sensor ? 'No humidity sensor here, so only the weekly looks can be told' : st.failed ? 'The house’s record could not be read' : early ? 'Reading its last nights' : st.left ? 'Reading the nights since planting' : st.missed ? 'Last night could not be read whole' : st.ends !== null ? 'The night so far, in the order you gave' : 'Last night, in the order you gave';
      const row = t => {
        const act = actionOf(t, st.ends), on = t === one, was = levelOf(t, st.ends), changed = running(t, st.ends) ? null : levelAfter(t, near.find(o => o.id === t.id));   // what a step makes of half a night is no level
        return [at(h('button.np-rk-row', { type: 'button', 'aria-pressed': String(on), dataset: { risk: t.id }, onclick: () => {
          st.picked = t.id;
          view.draw();
        } }, h('span', h('b', list.some(o => o !== t && o.name === t.name) ? `${t.name}, ${t.crops.map(c => NAMES[c].toLowerCase()).join(' and ')}` : t.name), h('small', act.title)), h('span.np-rk-now', changed ? h('s', was.words) : null, pill(early && t.level === 'No reading' ? { words: 'Reading', tone: 'none' } : changed || was))), 'risk.' + t.id), on && phone() ? detail(g, t, st) : null];
      };
      return h('section.np-card.np-rk', { 'aria-label': 'Disease risk', dataset: { hook: 'house-risk' } }, h('header', h('div', h('h3', 'Disease risk, and what to do'), h('p', [crops.map(c => NAMES[c]).join(', '), note].join('. '))),
        st.failed || st.missed ? at(P.key('Read again', () => {
          delete houses[id];
          view.draw();
        }), 'risk.read') : null), h('div.np-rk-body', h('div.np-rk-list', { role: 'group', 'aria-label': `Diseases of the crops in ${view.name(id)}` }, list.map(row)), phone() ? null : detail(g, one, st)));
    }
    /** A house's diseases in a few words, the worst first: { air, list: [{ id, name, tone, pill, act, when, here, pic }], tells(code) }, or null as the card is. air: 'read' where every disease has its level, 'reading', 'running' while the night is not over, 'missed' where one has none for want of readings, or 'none' with no sensor. tells: whether a find of the farm walk is said by one of them. */
    function brief(id, x) {
      const f = facing(id, x);
      if (!f) return null;
      const { st } = f, { threats } = f.risk, unread = st.failed || st.missed || threats.some(t => t.level === 'No reading');
      return { air: !st.sensor ? 'none' : isEarly(st) || (st.left && unread) ? 'reading' : unread ? 'missed' : st.ends !== null ? 'running' : 'read', tells: code => !!FOUND[code] && threats.some(t => t.answers.aboutState === 'found-here' && Object.keys(NAMES).some(crop => t.threatIds.includes(FOUND[code](crop)))), list: R.sortThreatsBySeverity(threats).map(t => {
        const level = levelOf(t, st.ends), act = actionOf(t, st.ends), { pic } = wordsOf(t);
        return { id: t.id, name: t.name, tone: level.tone, pill: pill(isEarly(st) && t.level === 'No reading' ? { words: 'Reading', tone: 'none' } : level), act: act.title, when: WHO[act.kind], here: t.answers.aboutState === 'found-here', pic: pic ? picture(pic) : '' };
      }) };
    }
    /** The disease a house's card opens on, asked for from another page. */
    function pick(id, disease) {
      first[id] = disease;
      if (houses[id]) houses[id].picked = disease;
    }
    return { card, brief, pick };
  }
  root.LRFHouseRisk = { start, picture, spells, suited };
})(window);
