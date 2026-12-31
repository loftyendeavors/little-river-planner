/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · lab results. A tissue report: the word printed beside the element a sample was taken for, its three figures where the grower has
 * them, and another element that is low. A disease lab: the name it gave. A result closes its sample, never the problem, and changes no feed. */
(function (root) {
  'use strict';
  const Walk = root.LRFWalkView;
  const UI = root.LRFUI;
  const G = root.LRFCropGuide;
  const K = root.LRFWalkLog;
  const F = root.LRFCore;
  const L = root.LRFLabTests;
  const P = root.LRFParts;
  if (!Walk || !UI || !G || !K || !F || !L || !P) return;

  const { h } = UI;
  const { ASK, cap, low, stamp, choice, overRoom, pictureSrc, findName, findPicture, findSay, findEntries, photosOf, made, whereOf, standOver } = Walk.kit;
  /** What a report prints in parts per million; the rest it prints in percent of the dry leaf. */
  const PPM = ['Fe', 'Mn', 'Zn', 'B', 'Cu', 'Mo'];
  const MOST_PERCENT = 10;   // more of one element than a dry leaf holds: most likely a decimal point left out

  /** Names a lab gives, shorter than a find's own. */
  const SHORT = { bacterialCanker: 'Canker', grayMold: 'Gray mold', grayMoldFruit: 'Gray mold', septoria: 'Septoria' };
  /** The diseases shown as photos, the likeliest to be sent to a lab first, and the names listed behind "Another name". Which crops get each is the crop guide's to say. */
  const PHOTOS = ['bacterialCanker', 'grayMold', 'bactSpot', 'septoria', 'powderyMildew', 'downyMildew', 'leafMold', 'bactSpeck'];
  const NAMES = ['bactSpeck', 'lateBlight', 'earlyBlight', 'tswv', 'pith', 'rootRot', 'angularLeafSpot', 'gummyStem', 'leafMold', 'powderyMildew', 'downyMildew', 'grayMold', 'bactSpot', 'septoria', 'bacterialCanker'];
  const MOST_PHOTOS = 4;

  const elementOf = code => G.problems?.[code]?.element || '';
  const elementName = (ctx, code) => cap(low(findName(ctx, code)).replace(/^(looks like )?low /, ''));
  const shortOf = (ctx, code) => SHORT[code] || findName(ctx, code);
  const isDisease = code => F.PROBLEMS[code]?.kind === 'disease';
  const keyOf = row => row.walk + '|' + row.find;
  const answers = row => row.kind === 'disease' || Boolean(elementOf(row.code));

  /** The samples of a house a page can take a result for: those still waiting, and those answered with their result. */
  const waitingIn = ctx => K.openSamples(ctx.book, ctx.day, ctx.house.id).filter(answers);
  function answeredIn(ctx) {
    const open = new Set(K.openSamples(ctx.book, ctx.day, ctx.house.id).map(row => keyOf(row) + row.kind));
    return K.walks(ctx.book, ctx.house.id).flatMap(walk => Object.values(walk.samples || {}).flatMap(sample => {
      const at = Object.entries(walk.problems || {}).find(([id, row]) => id === sample.find || row?.id === sample.find);
      const test = sample.kind === 'tissue' && sample.testId ? L.one(ctx.book, sample.testId) : null;
      const on = test?.date || sample.answer?.on || '';
      if (!at || !(test || sample.answer) || on > ctx.day) return [];
      const row = { walk: walk.gardenId + '|' + walk.date, find: at[0], kind: sample.kind, code: at[1].code, named: at[1].namedBy === 'lab', places: K.placesOf(at[1]), lab: sample.lab, sampleName: sample.sampleName, on, test, answer: sample.answer };
      return open.has(keyOf(row) + row.kind) || !answers(row) ? [] : [row];
    }));
  }
  const isAt = (row, find) => row.walk === find.walk && row.find === find.find;
  const waiting = (ctx, find) => waitingIn(ctx).find(row => isAt(row, find));

  const isOf = (reading, name) => low(reading.analyte) === low(name);
  const readingOf = (test, name) => test.readings.find(r => isOf(r, name));
  /** What the lab said of a problem, once its report is in: the word for its element, 'named', or 'none' where a disease lab found nothing. */
  function resultOf(ctx, find) {
    const rows = answeredIn(ctx).filter(row => isAt(row, find));
    const told = rows.find(row => row.answer);
    if (told) return told.answer.code === 'none' ? 'none' : told.named ? 'named' : '';
    const reading = rows[0]?.test && readingOf(rows[0].test, elementName(ctx, rows[0].code));
    return reading ? L.readingWord(reading) : '';
  }

  /** The sample a page was opened for: the one waiting, or the one whose result is being changed. */
  const sampleOf = (ctx, key) => waitingIn(ctx).find(row => keyOf(row) === key) || answeredIn(ctx).find(row => keyOf(row) === key);
  /** The element a sample was taken for. A report that named another element renamed the problem, so an answered sample goes by its first reading. */
  const askedOf = (ctx, sample) => (sample.test && findEntries(ctx).find(x => elementOf(x.code) && low(elementName(ctx, x.code)) === low(sample.test.readings[0].analyte))?.code) || sample.code;

  /** The answer being given on a sample: empty, or what is already kept. */
  function draftOf(ctx, key, sample) {
    if (ctx.session.lab?.key !== key) {
      const [reading, ...rest] = sample.test?.readings || [], other = rest.find(r => L.readingWord(r) === 'low');
      ctx.session.lab = {
        key,
        word: reading ? L.readingWord(reading) : null,
        figures: reading?.range ? [reading.value, ...reading.range].map(String) : ['', '', ''],
        other: other ? findEntries(ctx).find(x => elementOf(x.code) && low(elementName(ctx, x.code)) === low(other.analyte))?.code || null : null,
        found: sample.answer?.code || null
      };
    }
    return ctx.session.lab;
  }
  /** Back to the problem's page, or to where the result was opened. */
  const leave = (ctx, key) => () => {
    ctx.session.lab = null;
    ctx.returnTo('open:' + key);
  };
  const numbersOf = draft => draft.figures.map(x => parseFloat(x));

  /** The word three figures give, or '' while one is missing or the range is upside down. */
  function wordOf(draft) {
    const [value, from, to] = numbersOf(draft);
    return value >= 0 && from >= 0 && to > from ? L.readingWord({ value, range: [from, to] }) : '';
  }

  const picture = (ctx, code) => {
    const src = findPicture(ctx, code);
    return [h('img.np-walk-cover' + (src ? '.np-walk-find' : ''), { src: src || pictureSrc('pictures/walk-room.webp'), alt: findName(ctx, code) }), src ? made() : null];
  };

  function labPage(ctx, key) {
    const sample = sampleOf(ctx, key);
    if (!sample) return ctx.back();
    if (sample.kind === 'disease') return foundPage(ctx, key, sample);
    const draft = draftOf(ctx, key, sample);
    const { words, codes, say } = ASK.lab;
    const code = askedOf(ctx, sample), name = elementName(ctx, code);
    const bar = P.scale(name, codes.map((value, i) => [value, words[i]]), { chosen: draft.word, tint: 'range', choose: value => {
      // The word pressed stands over figures that say another.
      if (wordOf(draft) !== value) draft.figures = ['', '', ''];
      draft.word = value;
      show();
    } });
    const figures = P.key('Figures', () => ctx.go('labfig:' + key), { look: 'white', big: true });
    Object.assign(figures.dataset, { hook: 'walk-figures', does: 'figures' });
    const page = ctx.page({ see: picture(ctx, code), bar, left: figures, ask: ASK.lab.ask(low(whereOf(ctx, sample.places))) });
    const others = othersOf(ctx, code);
    function show() {
      const at = codes.indexOf(draft.word);
      bar.set(draft.word);
      figures.setAttribute('aria-pressed', String(Boolean(wordOf(draft))));
      page.say(at < 0 ? { word: name, line: ASK.lab.line } : { word: words[at], line: say[at](ASK.lab.cause[code]) });
      ctx.key(at < 0 ? 'Press a word above' : draft.word === 'low' || !others.length ? 'Save' : 'Next', at < 0);
    }
    show();
    ctx.onNext(() => {
      if (!draft.word) return;
      if (draft.word !== 'low' && others.length) return ctx.go('labother:' + key);
      draft.other = null;
      keepReport(ctx, key, sample, draft);
    });
  }

  /** The other feeding signs of the crops in this house that have a photo: the report has their figures too. */
  const othersOf = (ctx, code) => findEntries(ctx).filter(x => x.src && elementOf(x.code) && x.code !== code);

  /** One save, so that one Undo takes back the report, its link to the sample and the problem's new name. */
  function keepReport(ctx, key, sample, draft) {
    const { words, codes } = ASK.lab;
    const code = askedOf(ctx, sample), name = elementName(ctx, code), at = stamp(), id = 'walk-tissue-' + sample.walk + '-' + sample.find;
    const [value, from, to] = numbersOf(draft), read = Boolean(wordOf(draft));
    const lowOne = draft.word === 'low' ? code : draft.other;
    // A bed can be taken off the Map while its sample is at the lab.
    const beds = [...new Set(sample.places.map(x => x.bedId))].filter(bedId => ctx.engine.plan.beds.some(b => b.id === bedId && b.gardenId === ctx.house.id));
    ctx.save(() => {
      // The rest of a report filled in on Water, its number, its lab and its other elements, stays as it is.
      const had = L.one(ctx.book, id), was = had && readingOf(had, name), other = draft.other && elementName(ctx, draft.other);
      const figures = read ? { value, range: [from, to], unit: unitOf(code) } : was && !was.range ? { value: was.value, unit: was.unit, method: was.method } : {};
      const rest = (had?.readings || []).filter(r => !isOf(r, name) && (r.value !== '' || L.readingWord(r) !== 'low') && !(other && isOf(r, other) && L.readingWord(r) !== 'low'));
      const tested = L.save(ctx.book, id, {
        kind: 'tissue', date: ctx.day, lab: sample.lab, sampleName: sample.sampleName, gardenId: ctx.house.id, ...had, bedIds: beds,
        readings: [{ analyte: name, word: draft.word, ...figures }, ...(other && !rest.some(r => isOf(r, other)) ? [{ analyte: other, word: 'low' }] : []), ...rest]
      }, ctx.engine.plan);
      const linked = K.linkSample(tested, ctx.house.id, ctx.day, sample.find, id, { walk: sample.walk, at });
      const named = lowOne || code;   // with nothing low, a problem an earlier result renamed takes its own name back
      return named === sample.code ? linked : K.name(linked, ctx.house.id, ctx.day, sample.find, { walk: sample.walk, code: named, by: lowOne ? 'lab' : 'grower', at });
    }, draft.other ? `${elementName(ctx, draft.other)}: low` : `${name}: ${low(words[codes.indexOf(draft.word)])}`, leave(ctx, key));
  }

  function otherPage(ctx, key) {
    const sample = sampleOf(ctx, key);
    if (!sample || sample.kind !== 'tissue') return ctx.back();
    const draft = draftOf(ctx, key, sample);
    const { other: ask } = ASK.lab;
    const code = askedOf(ctx, sample);
    const others = othersOf(ctx, code);
    const tiles = others.map(x => {
      const tile = P.photo(x.words, x.src, () => {
        draft.other = draft.other === x.code ? null : x.code;
        show();
      });
      tile.dataset.problem = x.code;
      return tile;
    });
    const page = ctx.page({ fill: true, see: [photosOf(tiles), made(true)], ask: ask.ask });
    function show() {
      tiles.forEach((tile, i) => tile.setAttribute('aria-pressed', String(others[i].code === draft.other)));
      const name = draft.other && elementName(ctx, draft.other);
      page.say(name ? { word: name, line: findSay(ctx, draft.other) } : { word: ask.none, line: ask.line[draft.word]?.(elementName(ctx, code)) || '' });
      ctx.key(name ? ask.key(name) : ask.none);
    }
    show();
    ctx.onNext(() => keepReport(ctx, key, sample, draft));
  }

  // ── a disease lab: the name it gave ──
  function namesOf(ctx, sample) {
    const here = new Map(findEntries(ctx).map(x => [x.code, x]));
    // A lab names the mold, not the part of the plant: gray mold found on the fruit stays there.
    const onFruit = [sample.code, sample.answer?.note].includes('grayMoldFruit');
    const [shown, listed] = [PHOTOS, NAMES].map(codes => codes.map(code => (onFruit && code === 'grayMold' ? 'grayMoldFruit' : code)));
    const photos = [...new Set([sample.code, ...shown])].filter(code => shown.includes(code) && here.get(code)?.src).slice(0, MOST_PHOTOS).map(code => here.get(code));
    return { photos, rest: listed.filter(code => here.has(code) && !photos.some(x => x.code === code)) };
  }
  const lineOf = (ctx, sample, code) => (code === sample.code && !sample.named ? ASK.lab.found.same : ASK.lab.act[code] || findSay(ctx, code));

  /** The problem takes the lab's name only here, when the green key is pressed. The answer's note holds the name it had, for a result that is changed to nothing. */
  function keepName(ctx, key, sample, code) {
    const at = stamp(), first = sample.answer?.note || sample.code, named = code !== 'none';
    ctx.save(() => {
      const told = K.sampleAnswer(ctx.book, ctx.house.id, ctx.day, sample.find, { walk: sample.walk, code, on: ctx.day, note: first, at });
      if (named) return K.name(told, ctx.house.id, ctx.day, sample.find, { walk: sample.walk, code, by: 'lab', at });
      return first === sample.code || !F.PROBLEMS[first] ? told : K.name(told, ctx.house.id, ctx.day, sample.find, { walk: sample.walk, code: first, by: 'grower', at });
    }, named ? shortOf(ctx, code) + ', named by the lab' : ASK.open.said.none, leave(ctx, key));
  }

  function foundPage(ctx, key, sample) {
    const draft = draftOf(ctx, key, sample);
    const { found } = ASK.lab;
    const { photos, rest } = namesOf(ctx, sample);
    const tiles = photos.map(x => {
      const tile = P.photo(shortOf(ctx, x.code), x.src, () => {
        draft.found = x.code;
        show();
      });
      tile.dataset.problem = x.code;
      return tile;
    });
    const other = P.key(ASK.lab.named.word, () => ctx.go('labname:' + key), { look: 'white', big: true });
    Object.assign(other.dataset, { hook: 'walk-lab-other', does: 'lab-other' });
    // A problem that had no name before the lab gave it one cannot go back to none.
    const clear = sample.answer?.note === 'unknown' ? null : P.key(found.clear, () => {
      draft.found = 'none';
      show();
    }, { look: 'white', big: true });
    if (clear) Object.assign(clear.dataset, { hook: 'walk-lab-clear', does: 'lab-clear' });
    const page = ctx.page({ fill: true, see: [photosOf(tiles), made(true)], left: h('div.np-walk-wide.np-walk-two', rest.length ? other : null, clear), ask: found.ask(low(whereOf(ctx, sample.places))) });
    const was = sample.answer?.note || sample.code;
    const thought = !F.PROBLEMS[was] || was === 'unknown' ? found.unnamed : (isDisease(was) ? found.thought : found.saw)(low(shortOf(ctx, was)));
    function show() {
      const code = draft.found;
      tiles.forEach((tile, i) => tile.setAttribute('aria-pressed', String(photos[i].code === code)));
      other.setAttribute('aria-pressed', String(rest.includes(code)));
      clear?.setAttribute('aria-pressed', String(code === 'none'));
      page.say(!code ? { word: found.word, line: thought } : code === 'none' ? { word: found.clear, line: found.clearLine } : { word: shortOf(ctx, code), line: lineOf(ctx, sample, code) });
      ctx.key(!code ? 'Press a photo' : code === 'none' ? 'Save' : found.key(low(shortOf(ctx, code))), !code);
    }
    show();
    ctx.onNext(() => draft.found && keepName(ctx, key, sample, draft.found));
  }

  function namePage(ctx, key) {
    const sample = sampleOf(ctx, key);
    if (!sample || sample.kind !== 'disease') return ctx.back();
    const draft = draftOf(ctx, key, sample);
    const { named, found } = ASK.lab;
    const { rest } = namesOf(ctx, sample);
    const rows = rest.map(code => choice(shortOf(ctx, code), '', () => {
      draft.found = code;
      show();
    }, { dataset: { problem: code } }));
    const page = overRoom(ctx, rows, { ask: named.ask(low(whereOf(ctx, sample.places))) });
    function show() {
      const code = rest.includes(draft.found) ? draft.found : '';
      rows.forEach((row, i) => row.setAttribute('aria-pressed', String(rest[i] === code)));
      page.say(code ? { word: shortOf(ctx, code), line: lineOf(ctx, sample, code) } : { word: named.word, line: named.line });
      ctx.key(code ? found.key(low(shortOf(ctx, code))) : 'Press a name above', !code);
    }
    show();
    ctx.onNext(() => rest.includes(draft.found) && keepName(ctx, key, sample, draft.found));
  }

  // ── the start between two walks ──
  /** A card a sample: those at the lab, and those that came back since the house was last walked. */
  function cardsOf(ctx, lastWalk) {
    const { card } = ASK.lab;
    const place = row => [ctx.house.name, low(whereOf(ctx, row.places))].filter(Boolean).join(', ');
    const nameOf = row => (row.kind === 'disease' ? shortOf(ctx, row.code) : 'Low ' + low(elementName(ctx, row.code)));
    const sign = row => !!findPicture(ctx, row.code);
    const src = row => findPicture(ctx, row.code) || pictureSrc('pictures/walk-house-' + (ctx.house.crops[0]?.tomato ? 'tomato' : 'cucumber') + '.webp');
    const at = waitingIn(ctx).map(row => ({ key: keyOf(row), src: src(row), sign: sign(row), name: nameOf(row) + '?', done: false, lines: [card[row.kind](place(row)), ASK.open.lab(row.days) + '.'] }));
    const back = answeredIn(ctx).filter(row => row.on >= lastWalk).map(row => {
      const said = resultOf(ctx, row);
      const name = said === 'low' || said === 'named' ? nameOf(row) : ['in-range', 'high'].includes(said) ? card.not(low(nameOf(row))) : nameOf(row) + '?';
      return { key: keyOf(row), src: src(row), sign: sign(row), name, done: true, on: row.on, lines: [card.back(place(row)), row.kind === 'disease' ? ASK.open.said[said || 'none'] + '.' : ASK.lab.say[0]()] };
    });
    return [...back, ...at];
  }

  const unitOf = code => (PPM.includes(elementOf(code)) ? 'ppm' : '%');

  function figuresPage(ctx, key) {
    const sample = sampleOf(ctx, key);
    if (!sample || sample.kind !== 'tissue') return ctx.back();
    const draft = draftOf(ctx, key, sample);
    const { words, codes, fig } = ASK.lab;
    const code = askedOf(ctx, sample), name = elementName(ctx, code), percent = unitOf(code) === '%';
    const typed = [...draft.figures];
    const boxes = fig.boxes.map((label, i) => {
      const input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: 6, value: typed[i], placeholder: '–', 'aria-label': label });
      input.addEventListener('input', () => {
        input.value = input.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
        typed[i] = input.value;
        show();
      });
      input.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const following = boxes[i + 1]?.querySelector('input');
        if (following && !following.value) following.focus();
        else input.blur();
      });
      return h('label', h('small', label), input);
    });
    const strip = h('div.np-walk-figures', { dataset: { hook: 'walk-lab-figures' } }, boxes);
    const page = ctx.page({ see: [picture(ctx, code), strip], ask: fig.ask(name, percent) });
    const said = () => wordOf({ figures: typed });
    const large = () => (percent ? typed.find(x => parseFloat(x) > MOST_PERCENT) : null);
    function show() {
      const much = large(), word = said(), turned = parseFloat(typed[2]) <= parseFloat(typed[1]);
      const none = typed.every(x => !x);
      page.say(much ? { word: fig.much(much), line: fig.meant(name, +(parseFloat(much) / 10).toFixed(2)) }
        : word ? { word: words[codes.indexOf(word)], line: fig.read }
          : { word: fig.word, line: turned ? fig.turned : fig.line });
      ctx.key(none ? 'Leave them out' : 'Use it', Boolean(!none && (much || !word)));
    }
    show();
    page.fit(() => standOver(page, strip, 16));
    ctx.onNext(() => {
      draft.figures = typed;
      if (said()) draft.word = said();
      ctx.back();
    });
  }

  Walk.kit.labWaits = waiting;
  Walk.kit.labSaid = resultOf;
  Walk.kit.labCards = cardsOf;
  Walk.register('lab', { stage: 2, render: labPage });
  Walk.register('labfig', { stage: 2, render: figuresPage });
  Walk.register('labother', { stage: 2, render: otherPage });
  Walk.register('labname', { stage: 2, render: namePage });
})(window);
