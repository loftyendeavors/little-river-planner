/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout goes through a list of questions with the grower, one at a time, out loud or by pressing (#1259).
 * Drawing and rules: docs/design/library/scout-guide-2/, and docs/PRODUCT.md for what replaced them. The job she means stands on the page
 * itself, large, with its pictures (js/todayasked.js); her card has the ring, the question and the keys.
 *
 * The runner knows nothing about farming. A question is
 *   { place, size, counts, mute, items, look(), save(view, date, sure, count), later() }
 *   size    how many jobs one question stands for; counts: false for one that is not about a job; items: the work it is about
 *   look()  what stands now, or { gone, done, said, note } where nothing is left to ask:
 *           lead, ask, again   what she says: whole sentences, for the ear
 *           title              what stands on her card: a short question, never a description or an explanation
 *           yes, no, rows, sig     the keys, the rows on the page, and what the question is about
 *           totals(unit)           the numbers that are all of it: of its trays, sheets, beds, containers or jobs, or with no unit
 *           hear, back, all        for a question that asks how much: hear(text) is what an answer means, { count, all, yes, date, none } or null; back(n, date) is
 *                                  that amount said back, for a yes, as { ask, title, yes, no }; all: the amount of the first key
 *           planned                the plants of the one bed it asks about: then "only 40 went in" is an answer, asked once more before it is saved
 *   save()  { said, note, step }              saved, or needed no saving
 *           { said, note, step, part }      saved, and some of it is still to do: it counts as left for later
 *           { warn, facts, ask, title, yes, date }  the grower has to hear this first; a second yes comes back with `sure`
 *           { refused, note, again }          not saved, and why; again: ask the same question once more
 *           { changed }                not what was asked about any more
 *           { stop }                   saving itself failed
 *   left    what she says to a "not now", where the work is not on Today's list
 *   later() the questions that a "not now" leaves out with this one
 * The day's jobs are the first list. A page that keeps its own questions, as the farm walk does (js/walkvoice.js), is a guest: host() lends it this bar,
 * her voice and the microphone, and what is asked and what is saved stays with that page.
 */
(root => {
  'use strict';
  const A = root.LRFApp, E = root.LRFEngine, R = root.LRFRiverActions, W = root.LRFWeek, S = root.LRFSowView, h = root.LRFUI.h;
  const Bar = () => root.LRFRiverBar;
  const calm = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const onPhone = () => document.body.classList.contains('phone');
  const cap = text => text.charAt(0).toUpperCase() + text.slice(1);
  const join = (...parts) => parts.filter(Boolean).join(' ');

  // ── figures as words ──
  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS = ' ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const MONTH = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec';
  function inWords(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
    if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + inWords(n % 100) : '');
    return inWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + inWords(n % 1000) : '');
  }
  // a decimal, and a day of the month, are left to the voice, which says "July 30" the way people do
  const aloud = text => text.replace(new RegExp(`\\b((?:${MONTH}) )?(\\d+\\.\\d+|\\d{1,3}(?:,\\d{3})+|\\d{1,5})\\b`, 'g'), (all, month, n) => (month || n.includes('.') ? all : inWords(+n.replace(/,/g, ''))));

  // ── what the grower said ──
  const COUNT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50 };
  const NUMBER = '\\d+|' + Object.keys(COUNT).reverse().join('|');
  const YES = /^(?:yes|yeah|yep|yup|save it|save|thats right|that is right|correct|do it|go ahead)\b/;   // rule 11 of #1210
  const NO = /^(?:no|nope|nah|not yet|not today|not now|later|skip(?: it| that| them)?|leave (?:it|them|that)|never ?mind|cancel|dont save|do not save|(?:i|we) (?:havent|didnt))(?: (?:no|not yet|yet|later|leave (?:it|them|that)|for now|today|(?:i|we) (?:havent|didnt)|(?:i|we)ll do (?:it|them|that)(?: later)?))*$/;
  const UNDO = /^(?:undo|undo (?:that|it)|take (?:that|it) back|put it back)$/;
  const STOP = /^(?:stop|stop (?:there|now|here)|thats enough|quit|end)$/;
  const WAIT = /^(?:hang on|hold on|wait|pause|(?:give me )?(?:one|a|just a) (?:second|sec|minute|moment))\b|\b(?:im|were|we are|i am) (?:just )?\w+ing\b.*\bnow$|^doing (?:it|them|that) (?:right )?now$|^(?:im|were) (?:doing|on) (?:it|them|that)$/;
  const PART = new RegExp(`\\b(?:only|just|some|part|partly|half|most|mostly|almost|nearly|except|but|not all|a few|a couple|${NUMBER})\\b`);
  const DAY = /\b(?:(?:the )?day before yesterday|yesterday|today|tomorrow|(?:on )?(?:this )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/g;
  const DID = new Set('yes yeah yep i we did do done have ive weve it them that those they its all of the is are got sown sowed potted planted transplanted moved pulled hardened finished up out off already this morning afternoon evening in'.split(' '));
  let spoken = null;   // each number to a thousand as it may be written down: "fifty four", "one hundred and four"
  function numberIn(words) {
    if (/^\d+$/.test(words)) return +words;
    if (!spoken) {
      spoken = new Map();
      for (let n = 0; n < 1000; n++) for (const said of [inWords(n), inWords(n).replace(' and ', ' ')]) spoken.set(said.replace('-', ' '), n);
    }
    return spoken.get(words);
  }
  const FIGURE = new RegExp(`\\b(?:\\d{1,5}|(?:${NUMBER}|sixty|seventy|eighty|ninety)(?: (?:${NUMBER}|sixty|seventy|eighty|ninety|hundred|and(?= \\w+)))*)\\b`, 'g');
  const SOME = new Set('yes yeah yep no well but we i were was it only just about around planted put got set did had transplanted of them those the plants plant went are is go made in out ground short missing fewer less all except today yesterday'.split(' '));
  /**
   * How many plants went in, of one bed: { count }, with `of` where the bed's own number was said beside it, or { short } where the grower says how many didn't: "I was five short", "all but six". Null
   * unless every word is used, for "40 trays" or "40 tomorrow" is something else.
   */
  function plantsSaid(q) {
    const all = q.match(FIGURE) || [], [n0, n1] = all.length === 2 ? all.map(numberIn) : [];
    if (n1 != null && n0 != null && new RegExp(`\\b${all[0]} (?:out )?of (?:the |all )?${all[1]}\\b`).test(q)) {   // "40 of the 60": the second is for the run to hold against its bed
      const one = plantsSaid(q.replace(new RegExp(` (?:out )?of (?:the |all )?${all[1]}\\b`), ''));
      return one && one.count != null ? { ...one, of: n1 } : null;
    }
    const none = /\bnone\b/.test(q), n = all.length === 1 ? numberIn(all[0]) : null, rest = q.replace(all[0] || 'none', ' ').split(' ').filter(Boolean), but = /\ball (?:of them )?(?:but|except)\b/.test(q);
    if (none ? all.length : n == null) return null;
    if (rest.some(w => !SOME.has(w)) || (rest.includes('all') && !but)) return null;
    if (none) return but ? null : { count: 0 };
    return but || rest.some(w => /^(?:short|missing|fewer|less)$/.test(w)) ? { short: n } : { count: n };
  }
  /**
   * An answer: { yes, date, all, unit }, { no }, { wait }, { undo }, { stop } or { part }; or null for anything else. A part may say how many plants it is: `count` or `short`, with its day, and `yes` where it began with one. Every word after a "yes" has
   * to be used, as everywhere in Scout: one that is skipped is how "yes, all but the basil" would be saved as all of it. `all` and
   * `unit` are the number the grower put to it ("all ten trays"), for the run to hold against its question.
   */
  function read(text) {
    const q = R.norm(text).replace(/^(?:(?:(?:hey )?scout|um+|uh+|oh|well|okay|ok|so|and) )+/, '').replace(/(?: (?:please|scout|thanks|thank you))+$/, '');
    if (UNDO.test(q)) return { undo: true };
    if (STOP.test(q)) return { stop: true };
    if (WAIT.test(q)) return { wait: true };
    if (NO.test(q)) return { no: true };
    const plants = plantsSaid(q.replace(DAY, ' ').replace(/ +/g, ' ').trim()), day = plants && R.dateOf(q.replace(FIGURE, ' '), true);
    if (plants && day !== 'invalid' && (q.match(DAY) || []).length < 2) return { part: true, ...(YES.test(q) ? { yes: true } : {}), ...plants, date: day || '' };
    if (PART.test(q.replace(/\bjust now\b/g, '').replace(new RegExp(`\\ball (?:of )?(?:the )?(?:${NUMBER})\\b`, 'g'), 'all'))) return { part: true };
    if (!YES.test(q)) return null;
    const [said, second] = q.matchAll(new RegExp(`\\ball (?:of )?(?:the )?(${NUMBER})(?: (tray|sheet|bed|container|job|kind)s?)?\\b`, 'g'));
    if (second) return null;
    const rest = q.replace(YES, '').replace(/\bjust now\b/g, '').replace(new RegExp(`\\ball (?:of )?(?:the )?(?:${NUMBER})(?: (?:trays?|sheets?|beds?|containers?|jobs?|kinds?))?\\b`, 'g'), 'all');
    const date = R.dateOf(rest, true);
    if (date === 'invalid' || (rest.match(DAY) || []).length > 1 || rest.replace(DAY, ' ').split(' ').some(w => w && !DID.has(w))) return null;
    return { yes: true, date: date || '', ...(said ? { all: COUNT[said[1]] || +said[1], unit: said[2] || '' } : {}) };
  }

  // ── the card ──
  const RING = 'http://www.w3.org/2000/svg';
  const el = {};
  let run = null, result = null;
  function build() {
    const crest = () => {
      const svg = document.querySelector('#pmark svg').cloneNode(true);
      svg.removeAttribute('width');
      svg.removeAttribute('height');
      return h('span.sg-crest', { 'aria-hidden': 'true' }, svg);
    };
    const ring = document.createElementNS(RING, 'svg');
    ring.setAttribute('viewBox', '0 0 100 100');
    for (const name of ['all', 'done', 'later']) {
      const arc = document.createElementNS(RING, 'circle');
      for (const [k, v] of Object.entries({ cx: 50, cy: 50, r: 45, pathLength: 100, class: 'sg-' + name })) arc.setAttribute(k, v);
      ring.append(arc);
      el[name] = arc;
    }
    const press = fn => e => {
      root.LRFScoutDay.prepare();
      fn(e);
    };
    const pic = path => {
      const svg = document.createElementNS(RING, 'svg'), line = document.createElementNS(RING, 'path');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      line.setAttribute('d', path);
      svg.append(line);
      return svg;
    };
    el.talk = h('button.sg-ring', { type: 'button', 'aria-label': 'Answer out loud', title: 'Answer out loud', onclick: press(talk) }, ring, crest());
    el.who = h('b.sg-who');
    el.count = h('small', { dataset: { hook: 'guide-count' } });
    el.pause = h('button.sg-pause', { type: 'button', 'aria-label': 'Wait for me', title: 'Wait for me', dataset: { hook: 'guide-pause' }, onclick: () => pause() }, pic('M9 6v12M15 6v12'));
    el.art = h('div.sg-art', { hidden: true });
    el.lead = h('p.sg-lead', { dataset: { hook: 'guide-lead' } });
    el.ask = h('p.sg-ask', { dataset: { hook: 'guide-ask' } });
    el.no = h('button.btn.sg-key', { type: 'button', dataset: { hook: 'guide-no' }, onkeydown: held, onclick: press(e => key(e, { no: true })) });
    el.yes = h('button.btn.primary.sg-key', { type: 'button', dataset: { hook: 'guide-yes' }, onkeydown: held, onclick: press(e => key(e, { yes: true, date: '' })) });
    el.heard = h('p.sg-heard', { hidden: true, dataset: { hook: 'guide-heard' } });
    el.name = h('small');
    el.wait = h('div.sg-wait', { hidden: true, dataset: { hook: 'guide-wait' } }, crest(), h('div', h('b', 'I’ll wait here'), el.name),
      h('button.btn.primary', { type: 'button', dataset: { hook: 'guide-go' }, onclick: press(goOn) }, 'Go on'),
      h('button.sg-end', { type: 'button', 'aria-label': 'Stop for now', title: 'Stop for now', dataset: { hook: 'guide-end' }, onclick: () => close() }, pic('M6 6l12 12M18 6 6 18')));
    el.card = h('div.sg-card', { tabIndex: -1 }, h('div.sg-head', el.talk, h('div.sg-say', h('div.sg-title', el.who, el.count, el.pause), h('div', { role: 'status' }, el.lead, el.ask))), el.art,
      h('div.sg-keys', el.no, el.yes, el.heard));
    el.box = h('aside', { id: 'pguide', 'aria-label': 'Scout goes through your jobs', hidden: true }, el.card, el.wait);
    document.body.append(el.box);
  }

  // ── the runner ──
  const WHO = { speaking: 'Scout', listening: 'Listening', heard: 'Listening', waiting: 'Scout', ended: 'Scout' };
  const counted = () => run.list.filter(q => q.counts !== false && run.marks.get(q) !== 'gone');
  const having = mark => counted().filter(q => run.marks.get(q) === mark);
  const tally = mark => having(mark).length;
  const jobsIn = list => list.reduce((n, q) => n + (q.size || 1), 0);
  function mode(name) {
    run.mode = name;
    el.box.dataset.mode = name;
    el.who.textContent = WHO[name] || '';
    el.card.hidden = name === 'paused';
    el.wait.hidden = name !== 'paused';
    const words = name === 'heard';
    el.heard.hidden = !words;
    el.no.hidden = words || !el.no.textContent;
    el.yes.hidden = words;
    el.pause.hidden = name === 'ended';
    if (run.guest && !run.q && !run.card) el.ask.textContent = words ? el.heard.textContent : name === 'waiting' ? (run.deaf ? 'Press your answer' : 'Press me to talk') : 'Say it, or press it';
  }
  function progress() {
    if (run.guest) {
      const share = 100 * run.guest.share();
      el.done.style.strokeDasharray = `${share} 100`;
      el.done.style.strokeDashoffset = '0';
      el.done.style.opacity = share ? '1' : '0';
      el.later.style.opacity = '0';
      el.count.textContent = el.name.textContent = '';
      el.talk.title = 'Answer out loud';
      return;
    }
    const all = counted().length, done = tally('done'), later = tally('later'), at = Math.min(all, done + later + 1);
    const share = n => (all ? (100 * n) / all : 0);
    const arc = (c, from, long) => {
      c.style.strokeDasharray = `${long} 100`;
      c.style.strokeDashoffset = String(-from);
      c.style.opacity = long ? '1' : '0';
    };
    arc(el.done, 0, share(done));
    arc(el.later, share(done), share(later));
    el.count.textContent = `${at} of ${all}`;
    el.talk.title = `${done} done, ${later} left for later`;
    el.name.textContent = `${at} of ${all}`;
  }
  /** Her voice and the microphone off, and whatever they still had to bring dropped. */
  function hush() {
    run.turn++;
    clearTimeout(run.timer);
    const ear = run.ear;
    run.ear = null;
    ear?.();
    root.LRFScoutDay.stop();
  }
  /** Say something. `then` runs when it has been said to its end; when it could not be, the words on the screen stand and wait for a press. */
  function say(text, then) {
    hush();
    const turn = run.turn;
    run.asked = run.cut = false;
    mode('speaking');
    Bar().say(aloud(text), ok => {
      if (!run || run.turn !== turn) return;
      if (ok) return then();
      run.cut = true;
      mode(run.over ? 'ended' : 'waiting');
      if (run.over) run.timer = setTimeout(close, 4000);
    });
  }
  function show(note, now) {
    el.lead.textContent = note || '';
    el.ask.textContent = now.title;
    el.yes.textContent = now.yes;
    el.no.textContent = now.no || '';
    if (now.facts) el.art.replaceChildren(root.LRFScoutPics.facts(now.facts));
    el.art.hidden = !now.facts;
    progress();
    unready();
  }
  /** A second tap, or a key held down, answers nothing: the next question stands where the last one was. */
  function unready() {
    run.fresh = true;
    el.box.dataset.ready = 'no';
    clearTimeout(run.opening);
    run.opening = setTimeout(() => {
      if (!run) return;
      run.fresh = false;
      el.box.dataset.ready = 'yes';
    }, 600);
  }
  // Enter held down presses a key again and again, long after the 600 ms
  const held = e => e.repeat && e.preventDefault();
  const key = (e, a) => run && !run.fresh && !(e.detail > 1) && (run.card ? run.guest.key(a.no ? 'no' : 'yes') : answer(a, true));
  /** Ask the question that is up. `lead` is what she says before it, `note` the word or two of it that the screen needs. */
  function put(lead, note) {
    const { view, sure, q } = run, now = sure || view;
    show(note, now);
    if (q.mute) {
      el.lead.textContent = q.note;
      hush();
      return mode('waiting');
    }
    say(join(lead, now.ask), () => {
      run.asked = true;
      listen();
    });
  }
  /** What was heard, once it has stood long enough to be read. */
  const take = text => (run.guest ? run.guest.heard(text, run.asked) : answer(meant(text)));
  /** Where she asked how much, a sentence is an amount, or one of the words that answer any question; a yes is one only to an amount said back. */
  function meant(text) {
    const a = read(text), { hear } = run.view || {};
    if (!hear || (a && (a.undo || a.stop || a.wait || a.no))) return a;
    const much = hear(text);
    return much ? (much.none ? { no: true } : much) : a && a.yes && a.all === undefined ? a : null;
  }
  function listen() {
    if (run.deaf || document.hidden) return mode('waiting');
    const turn = run.turn, mine = fn => (...args) => (run && run.turn === turn ? fn(...args) : undefined);
    mode('listening');
    run.ear = Bar().ear({
      ...(run.guest ? { patience: run.guest.patience } : {}),
      began: () => {},
      soon: mine(text => {
        if (!text) return;
        el.heard.textContent = text;
        mode('heard');
      }),
      words: mine(text => {
        run.ear = null;
        el.heard.textContent = text;
        mode('heard');
        run.timer = setTimeout(mine(() => take(text)), calm() ? 300 : 700);   // long enough to read what she heard
      }),
      nothing: mine(() => {
        run.ear = null;
        if (run.guest) run.guest.silent();
        else miss();
      }),
      off: mine(reason => {
        run.ear = null;
        run.deaf = true;
        mode('waiting');
        if (reason) el.lead.textContent = 'No microphone';
        run.guest?.deaf();
      })
    });
  }
  /** The press on her: she stops, and listens. With her question still being said, a yes to it does not count yet. */
  function talk() {
    if (!run || run.q?.mute || run.over) return;
    if (run.mode === 'listening') return;
    const heardAll = run.mode === 'waiting';           // said, or it has stood on the screen with nobody speaking
    hush();
    run.asked = heardAll;
    run.deaf = false;
    listen();
  }
  function miss() {
    if (++run.misses >= 3) {
      run.misses = 0;
      show('', run.sure || run.view);
      return say('I’ll wait. Press a key, or press me to talk.', () => {
        run.asked = true;
        mode('waiting');
      });
    }
    const now = run.sure || run.view;
    show('Didn’t catch that', now);
    say('Sorry, I didn’t get that. ' + (now.again || now.ask), () => {
      run.asked = true;
      listen();
    });
  }

  /** On to the first question that has no answer yet. `said` answers what Scout was just told. */
  function next(said, note) {
    for (const q of run.list) {
      if (run.marks.has(q)) continue;
      const view = q.look();
      if (view.gone) {
        run.marks.set(q, view.done ? 'done' : 'gone');
        said = join(said, view.said);
        note = view.note || note;
        continue;
      }
      return open(q, view, said, note);
    }
    finish(said);
  }
  function open(q, view, said, note) {
    const first = run.first;
    run.first = '';
    Object.assign(run, { q, view, sure: null, misses: 0 });
    q.rows = view.rows;
    const place = q.place && q.place !== run.place ? (run.place ? `On to ${q.place}.` : `We’ll start in ${q.place}.`) : '';
    if (q.place) run.place = q.place;
    run.busy = true;
    run.point(view.rows || []);
    run.busy = false;
    put(join(said, first, place, view.lead), note);
  }
  function answer(a, pressed) {
    if (!run || run.over || run.mode === 'paused') return run && run.over ? close() : undefined;
    const { q } = run, asked = run.asked || pressed;
    hush();
    if (!a) return miss();
    if (a.undo) return undo();
    if (a.stop) return finish('', true);
    if (run.view.back && !a.wait && !a.no) {
      const n = a.count ?? (a.all || (!run.sure && pressed) ? run.view.all : null);   // "all of it" is all that is asked for, whatever amount is up
      if (n != null && !(a.yes && asked && n === run.sure?.count)) return heardOf(n, a.date || run.sure?.date, asked);   // another amount is still for the day that was said
      if (!run.sure || !a.yes) return miss();          // "yes" is no amount
      a = { yes: true, date: a.date };
    }
    const all = !a.unit && a.all === (run.sure?.count ?? (run.view.planned || undefined));   // "all 60", of the plants of its one bed
    if (a.all !== undefined && !all && !(run.view.totals?.(a.unit) || []).includes(a.all)) a = { part: true };   // "all ten trays", of twelve
    if (a.part && run.view.planned && (a.count ?? a.short) != null) {
      const { planned } = run.view, n = a.count ?? planned - a.short;
      if ((a.of ?? planned) !== planned || n < 0 || n > 2 * planned) return miss();
      if (!(a.yes && asked && n === run.sure?.count)) return heardOf(n, a.date, asked);
      a = { yes: true, date: a.date };                 // "yes, 40", to "40 of the 60. Shall I save that?"
    }
    if (a.no && run.sure?.heard) {                     // she heard it wrong: the bed is full again, and the question stands
      run.sure = null;
      stood(null);
      return put('Okay.');
    }
    if (a.wait) return pause('Okay, I’ll wait here. Press Go on when you’re ready.');
    if (a.no || a.part) {
      const also = q.later ? q.later() : [];
      for (const x of [q, ...also]) run.marks.set(x, 'later');
      run.past.push({ q, also });
      return next(a.part ? 'Mark the part you did in Tasks. I’ll leave it on your list.' : q.counts === false ? 'Okay.' : q.left || 'Okay, it stays on your list.', a.part ? 'Mark the part in Tasks' : '');
    }
    if (!asked) return put('');                        // a yes from before the question was out is to nothing the grower has heard
    save(a.date || (run.sure ? run.sure.date : ''), a.date ? null : run.sure, run.sure?.count);
  }
  const heardCount = () => run?.sure?.count ?? null;
  const stood = n => root.LRFTodayAsked.stand(n);
  /** "Only 40 went in": shown on the bed, and asked once more, for a number is easily heard wrong. One put right keeps the day said with the one before. */
  function heardOf(n, day, asked) {
    const date = day || run.sure?.date || '';
    if (n === run.view.planned && asked && !run.sure) return save(date, null);
    askOf(n, date);
    put('');
  }
  function askOf(n, date) {
    if (run.view.back) {
      run.sure = { heard: true, count: n, date, ...run.view.back(n, date) };
      run.misses = 0;
      return;
    }
    const { planned } = run.view, now = A.today(), of = n > planned ? `${n}, with ${planned} planned` : n === planned ? `all ${n}` : n ? `${n} of the ${planned}` : `none of the ${planned}`;
    const says = of + (date && date !== now ? `, ${onDay(date, now)}` : '');
    run.sure = { heard: true, count: n, date, ask: `${cap(says)}. Shall I save that?`, title: `Save ${says}?`, yes: n ? `Yes, ${n} planted` : 'Yes, none', no: 'No' };
    run.misses = 0;
    stood(n);
  }
  function save(date, sure, count) {
    const { q, view } = run;
    let got;
    run.busy = true;
    try {
      got = q.save(view, date, sure, count === view.planned ? null : count);   // a full stand is recorded with no count
    } catch (_) {
      got = { refused: 'I couldn’t put that down. Check it in Tasks.', note: 'Not saved. Check Tasks' };
    }
    run.busy = false;
    if (got.stop) return finish(got.stop, true, got.note);
    if (got.changed) {
      const now = q.look();
      stood(null);
      return now.gone ? next('') : open(q, now, 'That one has changed.', 'This one changed');
    }
    if (got.warn) {
      run.sure = { ...got, count };
      run.misses = 0;
      return put(got.warn);
    }
    if (got.refused && got.again) {
      run.sure = null;
      if (count != null && !view.back) askOf(count, '');   // the day is refused, and not the number the bed shows; an amount to pick is asked for again, or a yes would put it on today
      return put(got.refused, got.note);
    }
    run.marks.set(q, got.refused || got.part ? 'later' : 'done');
    run.past.push({ q, step: got.step, also: [] });
    next(got.refused ? join(got.refused, 'I’ll leave it on your list.') : got.said, got.note);
  }
  function undo() {
    const last = run.past.pop();
    if (!last) return put('There’s nothing to take back yet.', 'Nothing to take back');
    if (last.step) {
      run.busy = true;
      const back = A.undo({ forStep: last.step, quiet: true });
      run.busy = false;
      if (!back) return put('That’s no longer the last change. Use Undo in the planner.', 'Use Undo in the planner');
    }
    reopen(last, 'I’ve taken that back.', 'Taken back');
  }
  function reopen({ q, also }, said, note) {
    for (const x of [q, ...(also || [])]) run.marks.delete(x);
    const view = q.look();
    if (view.gone) return next(said, note);
    run.place = q.place;                               // she is back where they were: the place isn't said again
    open(q, view, said, note);
  }
  /** Scout's bar becomes one line, and the page is the grower's. `said` is told only to somebody who asked for it by voice. */
  function pause(said) {
    if (!run || run.mode === 'paused' || run.over) return;
    hush();
    mode('paused');
    progress();
    run.point([]);
    if (said) Bar().say(said, () => {});
  }
  function goOn() {
    if (!run) return;
    if (run.day !== A.today()) return close();
    Bar().close(false);
    if (run.guest && !run.q) {
      mode('waiting');
      return run.guest.again();
    }
    if (run.phone && !onPhone()) S.toPhone();           // a picture led to a page that a phone shows whole
    const view = run.q.look();
    if (view.gone) {
      run.marks.set(run.q, view.done ? 'done' : 'gone');
      return next(view.said, view.note);
    }
    open(run.q, view, 'Welcome back.');
  }
  function finish(said, stopped, note) {
    if (run.guest) {                                   // the one question of this run's own is answered: the rest are the guest's
      run.q = null;
      el.box.dataset.guest = 'on';
      return run.guest.ready();
    }
    const done = jobsIn(having('done')), later = jobsIn(having('later')), open = jobsIn(counted()) - done - later;
    if (stopped && !said && !run.past.length) return close();
    run.over = true;
    run.busy = true;
    run.point([]);
    run.busy = false;
    const left = [later ? `${later} left for later` : '', open ? `${open} not asked` : ''].filter(Boolean).join(', ');
    const lead = join(said, stopped ? 'We’ll stop there.' : 'That’s everything.'), ask = `${done} job${done === 1 ? '' : 's'} done${left ? ', ' + left : ''}.`;
    run.view = null;
    show(note || cap(left), { title: `${done} job${done === 1 ? '' : 's'} done`, yes: 'Close' });
    el.count.textContent = '';
    say(join(lead, ask), () => {
      mode('ended');
      run.timer = setTimeout(close, 2500);
    });
    el.pause.hidden = true;
  }
  function close() {
    if (!run) return;
    const was = run, done = jobsIn(having('done')), later = jobsIn(having('later')), left = leftNow();
    hush();
    run.busy = true;
    run.point([]);
    run = null;
    el.box.hidden = true;
    document.body.classList.remove('guided');
    delete el.box.dataset.guest;
    was.ended({ done, later, left });
  }
  /** The work the grower left for later in this run, by its item keys. */
  const leftNow = () => new Set(having('later').flatMap(q => q.items || []));
  /** How the question about these jobs was answered: 'done', 'later', or undefined while it has no answer. */
  const answerOf = keys => (run ? run.marks.get(run.list.find(q => q.rows?.includes(keys[0]))) : undefined);
  /** Tells of a job whether it was left for later, in the run that is on or in the one that ended today. */
  function leftForLater() {
    const left = run ? leftNow() : result && result.day === A.today() ? result.left : new Set();
    return t => left.size > 0 && t.items().some(i => left.has(itemKey(i)));
  }
  /** Go through a list. `first` opens the whole run; `point(rows)` shows them on the page. */
  function start(list, { first, point = () => {}, ended = () => {} }) {
    if (run) return;
    run = { list, first, point, ended, marks: new Map(), past: [], place: '', turn: 0, day: A.today(), year: A.planYear(), phone: onPhone() };
    result = null;
    el.box.hidden = false;
    el.box.setAttribute('aria-label', 'Scout goes through your jobs');
    document.body.classList.add('guided');
    Bar().warm();
    next('');
    el.card.focus({ preventScroll: true });
  }

  /**
   * Lends the bar, her voice and the microphone to a page that keeps its own questions, or null while a run is on. The guest hears
   *   ready()                she can begin: the grower has said whether to answer out loud
   *   heard(text, whole)     an answer, `whole` where the question had been said to its end
   *   silent(), deaf()       nothing was said; nothing can be heard here any more
   *   again()                the grower pressed Go on
   *   ended()                the bar is put away
   *   key(which)             'no' or 'yes', of the two keys it put on her card
   * with label, share() (0 to 1 of the way done) and patience (milliseconds to wait for a first word). say(parts, note, then) says its sentences, note the word or
   * two of them the bar shows, and then runs then(ok), or listens. card({ title, no, yes }) puts its question on her card, large, with two keys, for a page whose own keys
   * are far from the thumb; without one the bar is a single line, and the page's keys answer.
   */
  function host(guest, ears) {
    if (run) return null;
    run = { guest, list: ears === 'ask' ? [consent()] : [], first: '', point: () => {}, ended: () => guest.ended(), marks: new Map(), past: [], place: '', turn: 0, day: A.today(), year: A.planYear(), phone: onPhone(), deaf: ears === 'no' };
    result = null;
    el.box.hidden = false;
    el.box.setAttribute('aria-label', guest.label);
    el.box.dataset.guest = 'ask';
    Bar().warm();
    const mine = run, on = fn => (...args) => (run === mine ? fn(...args) : undefined);
    const lent = {
      say: on((parts, note = '', then = listen) => {
        el.lead.textContent = note;
        progress();
        hush();
        const turn = run.turn;
        run.asked = false;
        mode('speaking');
        Bar().say(parts.map(p => (p.own ? { own: aloud(p.own) } : aloud(p))), ok => {
          if (run !== mine || run.turn !== turn) return;
          run.asked = !!ok;
          then(!!ok);
        });
      }),
      card: on(face => {
        run.card = face;
        el.box.dataset.guest = 'asks';
        el.ask.textContent = face.title;
        el.no.textContent = face.no;
        el.yes.textContent = face.yes;
        unready();
      }),
      listen: on(listen),
      wait: on(() => {
        hush();
        run.asked = true;
        mode('waiting');
      }),
      hears: on(can => {
        run.deaf = !can;
      }),
      paused: () => run === mine && run.mode === 'paused',
      close: on(close)
    };
    queueMicrotask(on(() => next('')));                // the guest has its bar in hand before it is told to begin
    return lent;
  }
  function planChanged() {
    if (!run || run.busy || run.over || run.guest) return;
    if (!A.state.ready || A.state.unreadable || A.planYear() !== run.year) return close();
    if (run.mode === 'paused') return;
    const last = run.past.at(-1);
    if (last && last.step && !A.state.undo.includes(last.step) && !last.q.look().gone) {   // Undo was pressed in the planner
      run.past.pop();
      return reopen(last, 'That’s back on your list.', 'Back on your list');
    }
    const view = run.q.look();
    if (view.gone) {
      run.marks.set(run.q, view.done ? 'done' : 'gone');
      return next(view.said, view.note);
    }
    if (view.sig !== run.view.sig) return open(run.q, view, 'That one has changed.', 'This one changed');
    if (run.cut) put('');                              // the change stopped her halfway
  }

  // ── today's jobs ──
  const dayName = (iso, now) => {
    const d = E.s2d(iso);
    if (iso === E.d2s(E.addDays(E.s2d(now), -1))) return 'yesterday';
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  };
  const onDay = (iso, now) => (dayName(iso, now) === 'yesterday' ? 'yesterday' : `on ${dayName(iso, now)}`);
  const dayOf = iso => E.s2d(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const longDay = iso => E.s2d(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  // the key's words, the question, and the question once more, shorter. {it} is what the job is about.
  const ACTS = {
    sow: { yes: 'Yes, sown', ask: 'Did you sow {it}?', again: 'Are they sown?' },
    direct: { yes: 'Yes, sown', ask: 'Did you sow {it}{in}?', again: 'Are they sown?' },
    potup: { yes: 'Yes, potted up', ask: 'Did you pot up {it}?', again: 'Are they potted up?' },
    harden: { yes: 'Yes, hardened off', ask: 'Did you harden off {it}?', again: 'Are they hardened off?' },
    plant: { yes: 'Yes, planted', ask: 'Did you plant out {it}{in}?', again: 'Are they planted out?' },
    move: { yes: 'Yes, moved', ask: 'Did you move out {it}{in}?', again: 'Are they moved out?' },
    out: { yes: 'Yes, out', ask: 'Did you pull out {it}{in}?', again: 'Are they out?' }
  };
  const actOf = t => (t.sow && t.id !== 'direct' ? 'sow' : t.id);
  const areaOf = t => (t.half === 'field' ? S.areaOf(t) : null);
  const placeOf = t => (t.half === 'field' ? areaOf(t).name : A.nurseryWord('the nursery'));
  /** The crop as a job's title has it. A pulling out names the crop as the plan writes it, with "plants" after it: here as in every other title. */
  function cropOf(t) {
    const crop = t.title.replace(/^(?:Direct sow|Sow|Pot up|Harden off|Plant out|Move out|Pull out) /, '');
    if (t.id !== 'out') return crop;
    const bare = crop.replace(/ plants$/, '');
    return /[A-Z]/.test(bare.slice(1)) ? bare : bare.charAt(0).toLowerCase() + bare.slice(1);
  }
  /** One of a crop, as it stands before "plants": "tomato" of "tomatoes". What ends in s by itself stays: cress, asparagus, cosmos, iris. */
  const oneOf = crop => (/(?:ss|us|os|is)$/i.test(crop) ? crop : crop.replace(/ies$/i, 'y').replace(/(o|ch|sh)es$/i, '$1').replace(/s$/i, ''));
  const itemKey = i => i.id + '|' + i.kind;
  const LATE_AT_ONCE = 10;

  const kindsOf = ts => new Set(ts.map(t => t.line.variety?.id || 'crop:' + t.line.crop.id)).size;
  /** How many containers these jobs are, where that is all they are: a job's line can hold a bed beside its crates. */
  const cratesOf = ts => (ts.every(t => t.line.containers > 0 && t.line.open.every(m => m.r.ct)) ? root.LRFCrateJob.together(A.state.engine, ts.flatMap(t => t.line.open)) : 0);

  /**
   * What a question is about: `it` for the ear, in words that make sense without the screen; `short` for her card, under the job itself;
   * `what` for the job's own name on the page, where it is several; `says` the numbers that are all of it. A variety sown two ways on one
   * day is one variety in all of them, but its count is all of it only where she says that count: "yes, one" of two sowings is a part.
   */
  function about(ts) {
    const act = actOf(ts[0]), crops = new Map(), growing = /^(?:potup|harden|out)$/.test(act);
    // a crop the plan writes two ways, "Tomato" and "Tomatoes", is named once
    for (const t of ts) {
      const one = oneOf(cropOf(t)), had = crops.get(one.toLowerCase());
      if (had) had.list.push(t);
      else crops.set(one.toLowerCase(), { crop: growing ? one : cropOf(t), list: [t] });
    }
    const named = [...crops.values()], plants = growing && !named.some(x => /plant$|^cover\b/i.test(x.crop)) ? ' plants' : '';
    if (ts.length === 1) {
      const [t] = ts, l = t.line, { crop } = named[0], v = (l.variety && l.variety.name) || '';
      const name = (v && !v.toLowerCase().includes(crop.toLowerCase()) ? v + ' ' + crop : v || crop) + plants;
      const b = l.batch, n = t.sow && t.id !== 'direct' && !l.group && t.state === 'open' ? Math.ceil(t.id === 'live' ? l.trays : (b && b.trays) || 0) : 0;
      const what = t.id === 'rockwool' ? 'sheet' : 'tray';
      return { it: n > 1 ? `the ${n} ${what}s of ${name}` : n === 1 ? `the ${what} of ${name}` : `the ${name}`, short: `the ${crop}${plants}`, says: n ? [n] : [], unit: what };
    }
    const crates = cratesOf(ts), kinds = kindsOf(ts), says = [...new Set([kinds, ts.length])], jobs = [ts.length], varieties = `${kinds} ${ts.every(t => t.line.variety) ? 'varieties' : 'crops'}`;
    const each = ({ crop, list }) => {
      const n = kindsOf(list);
      return n === 1 ? `the ${crop}${plants}` : n === 2 ? `both kinds of ${crop}` : `all ${n} kinds of ${crop}`;
    };
    if (named.length === 1) return { says: kinds === 1 ? jobs : says, it: each(named[0]), short: kinds === 1 ? `the ${named[0].crop}${plants}` : kinds === 2 ? 'both' : `all ${kinds}`, what: kinds === 1 ? ts[0].line.variety?.name || named[0].crop : varieties };
    if (named.length === 2) return { says: jobs, it: named.map(each).join(' and '), short: named.map(x => `the ${x.crop}`).join(' and '), what: named.map(x => x.crop).join(' and ') };
    const some = named.slice(0, 3).map(x => x.crop), more = named.length - some.length;
    return {
      says: crates ? [crates] : says, it: crates ? `all ${crates} containers` : `all ${kinds} kinds`, short: `all ${crates || kinds}`, what: crates ? `${crates} containers` : varieties,
      list: cap(more ? `${some.join(', ')} and ${more} more crop${more === 1 ? '' : 's'}.` : `${some.slice(0, -1).join(', ')} and ${some.at(-1)}.`)
    };
  }
  /** The number that is all of these jobs, by what was counted: none where they are not all of that kind, so "all ten trays" can't stand for a pot. */
  function totals(ts, unit, { says, unit: named }) {
    if (!unit) return says;
    if (unit === 'job') return [ts.length];
    if (unit === 'kind') return [kindsOf(ts)];
    if (unit === 'container') return [cratesOf(ts)];
    if (unit === 'bed') return ts.every(t => t.half === 'field') ? [new Set(ts.flatMap(t => t.line.open.map(m => m.r.b.id))).size] : [];
    if (named) return named === unit ? says : [];        // one sowing: the number she said
    const filled = keys => root.LRFTrayMapView.traysFor(keys, 0), got = ts.every(t => filled([t.key])?.sheets === (unit === 'sheet')) && filled(ts.map(t => t.key));
    return got ? [got.n] : [];
  }
  const isOpen = t => (t.state === 'open' || t.state === 'part') && t.items().length;
  const dueNow = now => S.standing().filter(t => isOpen(t) && !t.before && t.due <= now);

  /** What recording it would do to the rest of the plan: said as a person would, and as figures for the screen. */
  function warned(info) {
    const { flags, overlaps, moved, firsts } = info.does, say = [], facts = [];
    const days = list => [...new Set(list)].sort(), until = list => (list.length === 1 ? longDay(list[0]) : `${longDay(list[0])} to ${longDay(list.at(-1))}`);
    const shift = list => {
      const from = days(list.map(m => m.from)), to = days(list.map(m => m.to));
      return from.length === 1 && to.length === 1 ? `${dayOf(from[0])} → ${dayOf(to[0])}` : `${dayOf(to[0])} to ${dayOf(to.at(-1))}`;
    };
    const picks = firsts.filter(f => !f.none);
    if (moved.length) {
      say.push(`That moves planting out to ${until(days(moved.map(m => m.to)))}.`);
      facts.push(['Planting out', shift(moved)]);
    }
    if (picks.length && !moved.length) say.push(`That moves the first harvest to ${until(days(picks.map(m => m.to)))}.`);
    if (picks.length) facts.push(['First harvest', shift(picks)]);
    if (picks.length < firsts.length) {
      say.push('That leaves nothing to pick before frost.');
      facts.push(['Harvest', 'None before frost']);
    }
    if (overlaps) {
      say.push(overlaps === 1 ? 'It also puts two crops in one bed.' : `It also puts two crops in one bed in ${overlaps} places.`);
      facts.push(['Booked twice', `${overlaps} bed${overlaps === 1 ? '' : 's'}`]);
    }
    const lacks = flag => /^(?:Seed short|Short|Seed on order|On order)\b/.test(flag), short = flags.filter(lacks);
    if (short.length > 1) say.push('There isn’t enough on hand for all of it.');
    else if (short.length) say.push(`${short[0].replace(/^(?:Seed short|Short): (.+) of (.+)$/, 'You have $1 on hand of the $2 it takes').replace(/^(?:Seed on order|On order): 0 on hand$/, 'It’s still on order, with none on hand')}.`);
    if (short.length) facts.push([/^Seed/.test(short[0]) ? 'Seed on hand' : 'On hand', short.length > 1 ? `Short for ${short.length}` : /order/.test(short[0]) ? 'On order' : short[0].replace(/^.*?: /, '').replace(/ seeds?$/, '')]);
    for (const flag of flags.filter(f => !lacks(f))) {
      say.push(`${flag.replace(/^After (.+)$/, 'It was put off past $1').replace(/^Bed not free: /, 'The bed isn’t free: ').replace(/^Bed not free until \w+ /, 'The bed isn’t free until ')}.`);
      facts.push(/^After/.test(flag) ? ['Put off past', cap(flag.slice(6))] : ['Bed free', /until/.test(flag) ? flag.replace(/^.*until \w+ /, '') : 'Not this season']);
    }
    return { say: say.join(' ') || 'That changes other work.', facts: facts.length ? facts : null };
  }

  function question(items, late) {
    const mine = new Set(items.map(itemKey));
    const look = () => {
      const now = A.today(), ts = dueNow(now).filter(t => t.items().some(i => mine.has(itemKey(i))));
      if (!ts.length) {
        const eng = A.state.engine;
        const ticked = (p, kind) => !!p && !!W.step(eng, p, kind)?.done;
        const done = items.every(i => ticked(eng.planting(i.id), i.kind));
        return { gone: true, done, said: done ? 'That one’s ticked already.' : '', note: done ? 'Already ticked' : '' };
      }
      const what = about(ts), { it, short, list } = what, act = ACTS[actOf(ts[0])], due = ts[0].due, beds = ts.length === 1 ? S.desk.beds(ts[0]) : [], ask = act.ask.replace('{it}', it).replace('{in}', ts[0].half === 'field' ? ` in ${placeOf(ts[0])}` : '');
      const counts = t => (t.line.members || []).map(m => [m.p.id, m.r.b.id, m.r.plants, m.r.len]);
      return {
        lead: join(due < now ? `${ts.length > 1 ? 'These were' : 'This was'} planned for ${dayName(due, now)}.` : '', list),
        ask, again: act.again, yes: act.yes, no: 'Not yet',
        title: act.ask.replace('{it}', short).replace('{in}', ''),
        totals: unit => totals(ts, unit, what), rows: ts.map(t => t.key), planned: beds.length === 1 ? beds[0].planned : 0,
        // all that the question says or stands for: an amount, a day or a bed changed under it makes it another question
        sig: JSON.stringify([ask, ts.map(t => [t.key, t.due, t.line.amount, t.items().map(itemKey), counts(t)])])
      };
    };
    function save(view, day, sure, count) {
      const now = look(), today = A.today(), date = day || today;
      if (now.gone || now.sig !== view.sig) return { changed: true };
      if (date > today) return { refused: 'That day hasn’t come yet.', note: 'That day hasn’t come', again: true };
      const info = R.plan({ kind: 'done', tasks: now.rows, date, plants: count, query: '', raw: '' });
      if (!info.apply) return { refused: info.hint || 'I couldn’t put that down.', note: 'Not saved. Check Tasks' };
      const said = info.warning ? warned(info) : null;
      if (said && !(sure && sure.date === date && sure.key === info.warning))
        return { warn: said.say, facts: said.facts, key: info.warning, date, ask: 'Do you still want me to put it down?', title: 'Save it anyway?', yes: 'Yes, save it', no: 'No' };
      const before = A.state.undo.at(-1);
      info.apply();
      const step = A.state.undo.at(-1);
      if (step === before) return { refused: 'I couldn’t put that down.', note: 'Not saved. Check Tasks' };
      if (A.lastChange()?.stored === false) return { stop: 'This browser couldn’t save that. Check the farm’s page before you leave.', note: 'Not saved. See the farm’s page' };
      if (!info.verify()) {                            // all of it or none
        A.undo({ forStep: step, quiet: true });
        return { refused: 'I couldn’t put all of that down, so nothing was saved.', note: 'Not saved. Check Tasks' };
      }
      return { step, note: date === today ? '' : `Saved for ${dayName(date, today) === 'yesterday' ? 'yesterday' : dayOf(date)}`, said: date === today ? 'Got it.' : `Got it, done ${onDay(date, today)}.` };
    }
    return { look, save, late, items: [...mine] };
  }

  /** Today's questions, in the order she asks: late first, by the day they were due; then today's, one place after another. */
  function day() {
    const now = A.today(), open = dueNow(now), groups = [];
    const place = g => (g ? [1, g.order || 0, g.name, g.id] : [0]);
    const before = (a, b) => {
      const i = a.findIndex((x, n) => x !== b[n]);
      return i < 0 ? 0 : a[i] < b[i] ? -1 : 1;
    };
    const sorted = open.map((t, i) => ({ t, i, at: place(areaOf(t)) })).sort((a, b) => a.t.due.localeCompare(b.t.due) || before(a.at, b.at) || a.i - b.i).map(x => x.t);
    for (const t of sorted) {
      const id = [t.due, t.half === 'field' ? areaOf(t).id : '', actOf(t)].join('|'), g = groups.find(x => x.key === id);
      if (g) g.ts.push(t);
      else groups.push({ key: id, area: id.slice(0, id.lastIndexOf('|')), ts: [t] });
    }
    // a bed is pulled out before it is planted again, now that the jobs stand together by act
    for (const out of groups.filter(g => g.ts[0].id === 'out')) {
      const beds = g => new Set(g.ts.flatMap(t => t.line.open.map(m => m.r.b.id))), mine = beds(out);
      const at = groups.findIndex(g => g.area === out.area && g !== out && [...beds(g)].some(b => mine.has(b)));
      if (at >= 0 && at < groups.indexOf(out)) groups.splice(at, 0, ...groups.splice(groups.indexOf(out), 1));
    }
    const list = groups.map(g => Object.assign(question(g.ts.flatMap(t => t.items()), g.ts[0].due < now), { place: placeOf(g.ts[0]), size: g.ts.length }));
    // what is ordered is picked before anything else is done in its garden, so a bed is never pulled out first
    const picks = root.LRFScoutPick.questions(), gardens = new Map(A.state.plan.gardens.map(g => [g.id, g]));
    list.forEach((q, i) => {
      q.at = q.late ? null : place(areaOf(groups[i].ts[0]));
    });
    for (const pick of picks) {
      pick.at = place(gardens.get(pick.garden));
      const i = list.findIndex(q => q.at && (before(pick.at, q.at) < 0 || (!before(pick.at, q.at) && !q.garden)));
      list.splice(i < 0 ? list.length : i, 0, pick);
    }
    // many late: ten at a time, and "not now" goes on to today's
    const late = list.filter(q => q.late);
    for (let at = Math.floor((late.length - 1) / LATE_AT_ONCE) * LATE_AT_ONCE; at > 0; at -= LATE_AT_ONCE) {
      const rest = late.slice(at), one = rest.length === 1;
      list.splice(at, 0, {
        counts: false, later: () => rest,
        look: () => ({ lead: `${rest.length} more question${one ? ' is' : 's are'} about late jobs.`, ask: `Go on with ${one ? 'it' : 'those'}?`, title: `${rest.length} more late`, yes: 'Go on', no: 'Not now', sig: '' }),
        save: () => ({ said: 'Okay.' })
      });
    }
    return { list, jobs: open.length, picks: picks.length, late: open.filter(t => t.due < now).length, questions: list.filter(q => q.counts !== false).length };
  }

  const DAY_KEY = 'lrf-scout-guided';
  function ranToday() {
    try {
      return root.localStorage.getItem(DAY_KEY) === A.today();
    } catch {
      return false;
    }
  }
  function keepDay() {
    try {
      root.localStorage.setItem(DAY_KEY, A.today());
    } catch { /* the offer stands again after a reload */ }
  }
  const canRecord = () => A.state.ready && !A.state.unreadable && !A.isSample() && !A.windowState();
  const jobsWord = n => `${n} job${n === 1 ? '' : 's'}`;
  /** Asked once, before anything is heard on a device that can't write speech down by itself. */
  const consent = () => ({
    counts: false, mute: true, later: () => {
      run.deaf = true;
      return [];
    },
    look: () => ({ ask: '', title: 'Answer out loud?', yes: 'Use the microphone', no: 'No', sig: '' }), note: 'What you say goes to your farm’s own cloud to be written down. It isn’t kept.',
    save: () => {
      Bar().agree();
      return { said: '' };
    }
  });
  let starting = false;
  async function startDay() {
    if (run || starting) return;
    starting = true;
    root.LRFScoutDay.prepare();
    Bar().close(false);
    const ears = await Bar().hearing().catch(() => 'no');
    if (A.stockBlock()) await A.loadInventory().catch(() => {});
    // the orders say what to pick; on a weak signal she begins with them as they were last read
    await Promise.race([root.LRFHarvestPage.freshOrders(), new Promise(done => setTimeout(done, 4000))]).catch(() => {});
    starting = false;
    const { list, jobs, picks, late, questions } = day();
    if (run || !list.length) return S.render();
    if (ears === 'ask') list.unshift(consent());
    const say = n => (n > 12 ? String(n) : inWords(n)), lead = `${cap(say(jobs))} job${jobs === 1 ? '' : 's'}${late === jobs ? `, ${late === 1 ? 'and it’s' : 'all'} late` : late ? ` today, and ${say(late)} of them ${late === 1 ? 'is' : 'are'} late` : ' today'}.`;
    const toPick = picks ? `There ${picks === 1 ? 'is one crop' : `are ${say(picks)} crops`} to pick${jobs ? ' as well' : ''}.` : root.LRFScoutPick.unread() ? 'I couldn’t read the orders, so I’ll leave out the picking.' : '';
    start(list, {
      first: join(jobs ? lead : '', toPick, questions < jobs + picks ? `I’ll ask in ${questions} question${questions === 1 ? '' : 's'}.` : ''),
      point: S.point,
      ended: got => {
        if (got.done || got.later) {
          result = { ...got, day: A.today() };
          keepDay();
        }
        S.render();
        document.querySelector('.np-offer')?.scrollIntoView({ block: 'center' });
      }
    });
  }
  /** The run's first key: "Start" while there is a run to offer, or null. `pale` where something else on the page holds the page's main key. */
  function startKey(pale) {
    if (!canRecord() || run || ranToday()) return null;
    const { list, jobs, picks, late } = day();
    if (!list.length) return null;
    const go = root.LRFParts.key('Start', startDay, { look: pale ? 'pale' : 'go', label: onPhone() ? `Go through ${offered(jobs, picks, late)} with Scout` : null });
    go.dataset.hook = 'guide-start';
    return go;
  }
  /** What the run would go through: "5 jobs today and 2 crops to pick". */
  const offered = (jobs, picks, late) => [jobs ? `${jobsWord(jobs)} ${late === jobs ? 'late' : 'today'}` : '', picks ? cropsWord(picks) : ''].filter(Boolean).join(' and ');
  const cropsWord = n => `${n} crop${n === 1 ? '' : 's'} to pick`;
  /** A round key with Scout's own mark, for a page whose bar is not on screen. */
  function markKey() {
    if (A.crew) return null;   // Scout can speak of prices and change the plan
    const key = root.LRFParts.key('', () => root.LRFRiverBar.open(), { look: 'white', label: 'Ask Scout' });
    key.append(crest());
    key.classList.add('np-crest');
    return key;
  }
  const crest = () => document.querySelector('#pmark svg').cloneNode(true);
  /** For a phone's title line: Scout's mark on the key that starts the run, or alone where there is none to offer. */
  function phoneKey(pale) {
    if (A.crew) return null;
    const go = startKey(pale);
    if (!go) return markKey();
    go.prepend(crest());
    go.classList.add('np-offer-key');
    return go;
  }
  /** Today's line of Scout's: what the run got done, or, on a computer, its offer. */
  function line(pale) {
    const say = (words, keys) => h('section.np-card.np-offer', { dataset: { hook: 'guide-line' } }, crest(), h('p', words), keys);
    if (canRecord() && !run && result && result.day === A.today()) return say([h('b', `${jobsWord(result.done)} done`), result.later ? h('small', ` ${result.later} left for later`) : null]);
    const go = onPhone() ? null : startKey(pale);
    if (!go) return null;
    const { jobs, picks, late } = day();
    return say(h('b', !jobs ? cropsWord(picks) : [late === jobs ? `${jobsWord(jobs)} late` : [`${jobsWord(jobs - late)} today`, late ? [', ', h('span.np-hot', `${late} late`)] : null], picks ? `, ${cropsWord(picks)}` : ''], '. Shall we go through them?'), [root.LRFParts.key('Not now', notToday, { look: 'quiet' }), go]);
  }
  /** The offer, put away for the rest of the day. */
  function notToday() {
    keepDay();
    S.render();
  }

  function init() {
    build();
    A.on('plan', planChanged);
    A.on('view', () => run && !run.guest && !run.busy && A.state.view !== 'sow' && pause());
    document.addEventListener('visibilitychange', () => document.hidden && pause());
    document.addEventListener('keydown', e => e.key === 'Escape' && !document.querySelector('dialog[open]') && pause());
  }
  root.LRFScoutGuide = { init, start, host, cropOf, pause: () => pause(), line, phoneKey, markKey, day, read, aloud, about, warned, answerOf, leftForLater, heardCount };
})(window);
