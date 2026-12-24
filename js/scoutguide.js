/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout goes through a list of questions with the grower, one at a time, out loud or by pressing (#1259).
 * Drawing and rules: docs/design/library/scout-guide-2/.
 *
 * The runner knows nothing about farming. A question is
 *   { place, size, counts, mute, look(), save(view, date, sure), later() }
 *   size    how many jobs one question stands for; counts: false for one that is not about a job
 *   look()  what stands now: { lead, ask, again, yes, no, name, rows, sig }, or { gone, done, said } where nothing is left to ask
 *   save()  { said, step }             saved, or needed no saving
 *           { warn, ask, yes, date }   he has to hear this first; a second yes comes back with `sure`
 *           { refused, again }         not saved, and why; again: ask the same question once more
 *           { changed }                not what was asked about any more
 *           { stop }                   saving itself failed
 *   later() the questions that a "not now" leaves out with this one
 * The day's jobs are the first list. The walk (#1217) and the seed count (#1262) can bring their own.
 */
(root => {
  'use strict';
  const A = root.LRFApp, E = root.LRFEngine, R = root.LRFRiverActions, W = root.LRFWeek, S = root.LRFSowView, h = root.LRFUI.h;
  const Bar = () => root.LRFRiverBar;
  const calm = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cap = text => text.charAt(0).toUpperCase() + text.slice(1);
  const join = (...parts) => parts.filter(Boolean).join(' ');

  // ── figures as words ──
  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS = ' ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const MONTH = 'January|February|March|April|May|June|July|August|September|October|November|December';
  function inWords(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
    if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + inWords(n % 100) : '');
    return inWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + inWords(n % 1000) : '');
  }
  // a day of the month is left to the voice, which says "July 30" the way people do
  const aloud = text => text.replace(new RegExp(`\\b((?:${MONTH}) )?(\\d{1,3}(?:,\\d{3})+|\\d{1,5})\\b`, 'g'), (all, month, n) => (month ? all : inWords(+n.replace(/,/g, ''))));

  // ── what he said ──
  const NUMBER = '\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty';
  const YES = /^(?:yes|yeah|yep|yup|save it|save|thats right|that is right|correct|do it|go ahead)\b/;   // rule 11 of #1210
  const NO = /^(?:no|nope|nah|not yet|not today|not now|later|skip(?: it| that| them)?|leave (?:it|them|that)|never ?mind|cancel|dont save|do not save|(?:i|we) (?:havent|didnt))(?: (?:no|not yet|yet|later|leave (?:it|them|that)|for now|today|(?:i|we) (?:havent|didnt)|(?:i|we)ll do (?:it|them|that)(?: later)?))*$/;
  const UNDO = /^(?:undo|undo (?:that|it)|take (?:that|it) back|put it back)$/;
  const STOP = /^(?:stop|stop (?:there|now|here)|thats enough|quit|end)$/;
  const WAIT = /^(?:hang on|hold on|wait|pause|(?:give me )?(?:one|a|just a) (?:second|sec|minute|moment))\b|\b(?:im|were|we are|i am) (?:just )?\w+ing\b.*\bnow$|^doing (?:it|them|that) (?:right )?now$|^(?:im|were) (?:doing|on) (?:it|them|that)$/;
  const PART = new RegExp(`\\b(?:only|just|some|part|partly|half|most|mostly|almost|nearly|except|but|not all|a few|a couple|${NUMBER})\\b`);
  const DAY = /\b(?:(?:the )?day before yesterday|yesterday|today|tomorrow|(?:on )?(?:this )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/g;
  const DID = new Set('yes yeah yep i we did do done have ive weve it them that those they its all of the is are got sown sowed potted planted transplanted moved pulled hardened finished up out off already this morning afternoon evening in'.split(' '));
  /**
   * An answer: { yes, date }, { no }, { wait }, { undo }, { stop } or { part }; or null for anything else. Every word after a "yes" has
   * to be used, as everywhere in Scout: one that is skipped is how "yes, all but the basil" would be saved as all of it.
   */
  function read(text) {
    const q = R.norm(text).replace(/^(?:(?:(?:hey )?scout|um+|uh+|oh|well|okay|ok|so|and) )+/, '').replace(/(?: (?:please|scout|thanks|thank you))+$/, '');
    if (UNDO.test(q)) return { undo: true };
    if (STOP.test(q)) return { stop: true };
    if (WAIT.test(q)) return { wait: true };
    if (NO.test(q)) return { no: true };
    if (PART.test(q.replace(/\bjust now\b/g, '').replace(new RegExp(`\\ball (?:of )?(?:the )?(?:${NUMBER})\\b`, 'g'), 'all'))) return { part: true };
    if (!YES.test(q)) return null;
    const rest = q.replace(YES, '').replace(/\bjust now\b/g, '').replace(new RegExp(`\\ball (?:of )?(?:the )?(?:${NUMBER})(?: (?:trays?|sheets?|beds?|containers?|jobs?))?\\b`, 'g'), 'all');
    const date = R.dateOf(rest, true);
    if (date === 'invalid' || (rest.match(DAY) || []).length > 1 || rest.replace(DAY, ' ').split(' ').some(w => w && !DID.has(w))) return null;
    return { yes: true, date: date || '' };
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
    const press = fn => () => {
      root.LRFScoutDay.prepare();
      fn();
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
    el.count = h('small.sg-count', { dataset: { hook: 'guide-count' } });
    el.pause = h('button.sg-pause', { type: 'button', 'aria-label': 'Wait for me', title: 'Wait for me', dataset: { hook: 'guide-pause' }, onclick: () => pause() }, pic('M9 6v12M15 6v12'));
    el.lead = h('p.sg-lead', { dataset: { hook: 'guide-lead' } });
    el.ask = h('p.sg-ask', { dataset: { hook: 'guide-ask' } });
    el.no = h('button.btn.sg-key', { type: 'button', dataset: { hook: 'guide-no' }, onclick: press(() => answer({ no: true })) });
    el.yes = h('button.btn.primary.sg-key', { type: 'button', dataset: { hook: 'guide-yes' }, onclick: press(() => answer({ yes: true, date: '' }, true)) });
    el.heard = h('p.sg-heard', { hidden: true, dataset: { hook: 'guide-heard' } });
    el.name = h('small');
    el.wait = h('div.sg-wait', { hidden: true, dataset: { hook: 'guide-wait' } }, crest(), h('div', h('b', 'I’ll wait here'), el.name),
      h('button.btn.primary', { type: 'button', dataset: { hook: 'guide-go' }, onclick: press(goOn) }, 'Go on'),
      h('button.sg-end', { type: 'button', 'aria-label': 'Stop for now', title: 'Stop for now', dataset: { hook: 'guide-end' }, onclick: () => close() }, pic('M6 6l12 12M18 6 6 18')));
    el.card = h('div.sg-card', { tabIndex: -1 }, h('div.sg-head', el.talk, h('div.sg-title', el.who, el.count), el.pause),
      h('div.sg-text', { role: 'status' }, el.lead, el.ask), h('div.sg-keys', el.no, el.yes, el.heard));
    el.box = h('aside', { id: 'pguide', 'aria-label': 'Scout goes through your jobs', hidden: true }, el.card, el.wait);
    document.body.append(el.box);
  }

  // ── the runner ──
  const WHO = { speaking: 'Scout', listening: 'Listening', heard: 'Listening', waiting: 'Your turn', ended: 'Scout' };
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
  }
  function progress() {
    const all = counted().length, done = tally('done'), later = tally('later'), at = Math.min(all, done + later + 1);
    const share = n => (all ? (100 * n) / all : 0);
    const arc = (c, from, long) => {
      c.style.strokeDasharray = `${long} 100`;
      c.style.strokeDashoffset = String(-from);
      c.style.opacity = long ? '1' : '0';
    };
    arc(el.done, 0, share(done));
    arc(el.later, share(done), share(later));
    el.count.textContent = `${run.unit} ${at} of ${all}${later ? `, ${later} left for later` : ''}`;
    el.name.textContent = `${run.unit} ${at} of ${all}${run.view && run.view.name ? ', ' + run.view.name : ''}`;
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
  /** Say something. `then` runs when it has been said to its end; when it could not be, the words on the screen stand and he presses. */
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
  function show(lead, ask, keys) {
    el.lead.textContent = lead;
    el.ask.textContent = ask;
    el.yes.textContent = keys.yes;
    el.no.textContent = keys.no || '';
    progress();
  }
  /** Ask the question that is up. `lead` is what she says before it. */
  function put(lead) {
    const { view, sure, q } = run, now = sure || view;
    show(lead, now.ask, { yes: now.yes, no: now.no || view.no });
    if (q.mute) {
      hush();
      return mode('waiting');
    }
    say(join(lead, now.ask), () => {
      run.asked = true;
      listen();
    });
  }
  function listen() {
    if (run.deaf || document.hidden) return mode('waiting');
    const turn = run.turn, mine = fn => (...args) => (run && run.turn === turn ? fn(...args) : undefined);
    mode('listening');
    run.ear = Bar().ear({
      began: () => {},
      soon: mine(text => {
        if (!text) return;
        mode('heard');
        el.heard.textContent = text;
      }),
      words: mine(text => {
        run.ear = null;
        mode('heard');
        el.heard.textContent = text;
        run.timer = setTimeout(mine(() => answer(read(text))), calm() ? 300 : 700);   // long enough to read what she heard
      }),
      nothing: mine(() => {
        run.ear = null;
        miss();
      }),
      off: mine(reason => {
        run.ear = null;
        run.deaf = true;
        mode('waiting');
        if (reason) el.lead.textContent = reason + ' Press a key to answer.';
      })
    });
  }
  /** The press on her: she stops, and listens. With her question still being said, a yes to it does not count yet. */
  function talk() {
    if (!run || run.q.mute || run.over) return;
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
      const lead = 'I’ll wait. Press a key, or press me to talk.', now = run.sure || run.view;
      show(lead, now.ask, { yes: now.yes, no: now.no || run.view.no });
      return say(lead, () => {
        run.asked = true;
        mode('waiting');
      });
    }
    const now = run.sure || run.view;
    show('Sorry, I didn’t get that.', now.again || now.ask, { yes: now.yes, no: now.no || run.view.no });
    say('Sorry, I didn’t get that. ' + (now.again || now.ask), () => {
      run.asked = true;
      listen();
    });
  }

  /** On to the first question that has no answer yet. `said` answers what he just told her. */
  function next(said) {
    for (const q of run.list) {
      if (run.marks.has(q)) continue;
      const view = q.look();
      if (view.gone) {
        run.marks.set(q, view.done ? 'done' : 'gone');
        said = join(said, view.said);
        continue;
      }
      return open(q, view, said);
    }
    finish(said);
  }
  function open(q, view, said) {
    const first = run.first;
    run.first = '';
    Object.assign(run, { q, view, sure: null, misses: 0 });
    const place = q.place && q.place !== run.place ? (run.place ? `On to ${q.place}.` : `We’ll start in ${q.place}.`) : '';
    if (q.place) run.place = q.place;
    run.busy = true;
    run.point(view.rows || []);
    run.busy = false;
    put(join(said, first, place, view.lead));
  }
  function answer(a, pressed) {
    if (!run || run.over || run.mode === 'paused') return run && run.over ? close() : undefined;
    const { q } = run, asked = run.asked || pressed;
    hush();
    if (!a) return miss();
    if (a.undo) return undo();
    if (a.stop) return finish('', true);
    if (a.wait) return pause('Okay, I’ll wait here. Press Go on when you’re ready.');
    if (a.no || a.part) {
      const also = q.later ? q.later() : [];
      for (const x of [q, ...also]) run.marks.set(x, 'later');
      run.past.push({ q, also });
      return next(a.part ? 'Mark the part you did in Tasks. I’ll leave it on your list.' : q.counts === false ? 'Okay.' : 'Okay, it stays on your list.');
    }
    if (!asked) return put('');                        // a yes from before the question was out is to nothing he has heard
    save(a.date || (run.sure ? run.sure.date : ''), a.date ? null : run.sure);
  }
  function save(date, sure) {
    const { q, view } = run;
    let got;
    run.busy = true;
    try {
      got = q.save(view, date, sure);
    } catch (_) {
      got = { refused: 'I couldn’t put that down. Check it in Tasks.' };
    }
    run.busy = false;
    if (got.stop) return finish(got.stop, true);
    if (got.changed) {
      const now = q.look();
      return now.gone ? next('') : open(q, now, 'That one has changed.');
    }
    if (got.warn) {
      run.sure = got;
      run.misses = 0;
      return put(got.warn);
    }
    if (got.refused && got.again) {
      run.sure = null;
      return put(got.refused);
    }
    run.marks.set(q, got.refused ? 'later' : 'done');
    run.past.push({ q, step: got.step, also: [] });
    next(got.refused ? join(got.refused, 'I’ll leave it on your list.') : got.said);
  }
  function undo() {
    const last = run.past.pop();
    if (!last) return put('There’s nothing to take back yet.');
    if (last.step) {
      run.busy = true;
      const back = A.undo({ forStep: last.step, quiet: true });
      run.busy = false;
      if (!back) return put('That’s no longer the last change. Use Undo in the planner.');
    }
    reopen(last, 'I’ve taken that back.');
  }
  function reopen({ q, also }, said) {
    for (const x of [q, ...(also || [])]) run.marks.delete(x);
    const view = q.look();
    if (view.gone) return next(said);
    run.place = q.place;                               // she is back where they were: the place isn't said again
    open(q, view, said);
  }
  /** Her bar becomes one line, and the page is his. `said` is told only to somebody who asked for it by voice. */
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
    const view = run.q.look();
    if (view.gone) {
      run.marks.set(run.q, view.done ? 'done' : 'gone');
      return next(view.said);
    }
    open(run.q, view, 'Welcome back.');
  }
  function finish(said, stopped) {
    const done = jobsIn(having('done')), later = jobsIn(having('later')), open = jobsIn(counted()) - done - later;
    if (stopped && !said && !run.past.length) return close();
    run.over = true;
    run.busy = true;
    run.point([]);
    run.busy = false;
    const left = [later ? `${later} left for later` : '', open ? `${open} not asked` : ''].filter(Boolean).join(', ');
    const lead = join(said, stopped ? 'We’ll stop there.' : 'That’s everything.'), ask = `${done} job${done === 1 ? '' : 's'} done${left ? ', ' + left : ''}.`;
    show(lead, ask, { yes: 'Close' });
    el.count.textContent = '';
    say(join(lead, ask), () => {
      mode('ended');
      run.timer = setTimeout(close, 2500);
    });
    el.pause.hidden = true;
  }
  function close() {
    if (!run) return;
    const was = run, done = jobsIn(having('done')), later = jobsIn(having('later'));
    hush();
    run.busy = true;
    run.point([]);
    run = null;
    el.box.hidden = true;
    document.body.classList.remove('guided');
    was.ended({ done, later });
  }
  /** Go through a list. `first` opens the whole run; `unit` is what one question is called; `point(rows)` rings them on the page. */
  function start(list, { first, unit = 'Job', point = () => {}, ended = () => {} }) {
    if (run) return;
    run = { list, first, unit, point, ended, marks: new Map(), past: [], place: '', turn: 0, day: A.today(), year: A.planYear() };
    result = null;
    el.box.hidden = false;
    document.body.classList.add('guided');
    Bar().warm();
    next('');
    el.card.focus({ preventScroll: true });
  }

  function planChanged() {
    if (!run || run.busy || run.over) return;
    if (!A.state.ready || A.state.unreadable || A.planYear() !== run.year) return close();
    if (run.mode === 'paused') return;
    const last = run.past.at(-1);
    if (last && last.step && !A.state.undo.includes(last.step) && !last.q.look().gone) {   // he pressed Undo in the planner
      run.past.pop();
      return reopen(last, 'That’s back on your list.');
    }
    const view = run.q.look();
    if (view.gone) {
      run.marks.set(run.q, view.done ? 'done' : 'gone');
      return next(view.said);
    }
    if (view.sig !== run.view.sig) return open(run.q, view, 'That one has changed.');
    if (run.cut) put('');                              // the change stopped her halfway
  }

  // ── today's jobs ──
  const dayName = (iso, now) => {
    const d = E.s2d(iso);
    if (iso === E.d2s(E.addDays(E.s2d(now), -1))) return 'yesterday';
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  };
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
  const placeOf = t => (t.half === 'field' ? areaOf(t).name : 'the nursery');
  const cropOf = t => t.title.replace(/^(?:Direct sow|Sow|Pot up|Harden off|Plant out|Move out|Pull out) /, '');
  const itemKey = i => i.id + '|' + i.kind;
  const LATE_AT_ONCE = 10;

  /** What a question is about, in words that make sense without the screen: never more than two crops by name. */
  function about(ts) {
    const act = actOf(ts[0]), crops = new Map();
    for (const t of ts) crops.set(cropOf(t), [...(crops.get(cropOf(t)) || []), t]);
    const plants = /^(?:potup|harden)$/.test(act) ? ' plants' : '';
    if (ts.length === 1) {
      const [t] = ts, l = t.line, crop = cropOf(t), v = (l.variety && l.variety.name) || '';
      const name = (v && !v.toLowerCase().includes(crop.toLowerCase()) ? v + ' ' + crop : v || crop) + plants;
      const b = l.batch, n = t.sow && t.id !== 'direct' && !l.group && t.state === 'open' ? Math.ceil(t.id === 'live' ? l.trays : (b && b.trays) || 0) : 0;
      const what = t.id === 'rockwool' ? 'sheet' : 'tray';
      return { it: n > 1 ? `the ${n} ${what}s of ${name}` : n === 1 ? `the ${what} of ${name}` : `the ${name}`, name: 'the ' + crop };
    }
    const crates = ts.every(t => t.line.containers > 0) ? ts.reduce((n, t) => n + t.line.containers, 0) : 0;
    const each = ([crop, list]) => (list.length === 1 ? `the ${crop}${plants}` : list.length === 2 ? `both kinds of ${crop}` : `all ${list.length} kinds of ${crop}`);
    const named = [...crops];
    if (named.length <= 2) return { it: named.map(each).join(' and '), name: named.map(([crop]) => crop).join(' and ') };
    const some = named.slice(0, 3).map(([crop]) => crop), more = named.length - some.length;
    return {
      it: crates ? `all ${crates} containers` : `all ${ts.length} kinds`, name: `${ts.length} jobs`,
      list: cap(more ? `${some.join(', ')} and ${more} more crop${more === 1 ? '' : 's'}.` : `${some.slice(0, -1).join(', ')} and ${some.at(-1)}.`)
    };
  }
  const isOpen = t => (t.state === 'open' || t.state === 'part') && t.items().length;
  const dueNow = now => S.tasks().filter(t => isOpen(t) && !t.before && t.due <= now);

  /** What recording it would do to the rest of the plan, said as a person would. */
  function warned(info) {
    const { flags, overlaps, moved, firsts } = info.does, out = [];
    const to = [...new Set(moved.map(m => m.to))].sort(), pick = [...new Set(firsts.filter(f => !f.none).map(f => f.to))].sort(), none = firsts.filter(f => f.none).length;
    const until = days => (days.length === 1 ? longDay(days[0]) : `${longDay(days[0])} to ${longDay(days.at(-1))}`);
    if (to.length) out.push(`That moves planting out to ${until(to)}.`);
    if (pick.length && !to.length) out.push(`That moves the first harvest to ${until(pick)}.`);
    if (none) out.push('That leaves nothing to pick before frost.');
    if (overlaps) out.push(overlaps === 1 ? 'It also puts two crops in one bed.' : `It also puts two crops in one bed in ${overlaps} places.`);
    const lacks = flag => /^(?:Seed short|Short|Seed on order|On order)\b/.test(flag), short = flags.filter(lacks);
    if (short.length > 1) out.push('There isn’t enough on hand for all of it.');
    else if (short.length) out.push(`${short[0].replace(/^(?:Seed short|Short): (.+) of (.+)$/, 'You have $1 on hand of the $2 it takes').replace(/^(?:Seed on order|On order): 0 on hand$/, 'It’s still on order, with none on hand')}.`);
    for (const flag of flags) if (!lacks(flag)) out.push(`${flag.replace(/^After (.+)$/, 'It was put off past $1').replace(/^Bed not free: /, 'The bed isn’t free: ').replace(/^Bed not free/, 'The bed isn’t free')}.`);
    return out.join(' ') || 'That changes other work.';
  }

  function question(items, late) {
    const mine = new Set(items.map(itemKey));
    const look = () => {
      const now = A.today(), ts = dueNow(now).filter(t => t.items().some(i => mine.has(itemKey(i))));
      if (!ts.length) {
        const eng = A.state.engine;
        const ticked = (p, kind) => !!p && !!W.step(eng, p, kind)?.done;
        const done = items.every(i => ticked(eng.planting(i.id), i.kind));
        return { gone: true, done, said: done ? 'That one’s ticked already.' : '' };
      }
      const { it, name, list } = about(ts), act = ACTS[actOf(ts[0])], due = ts[0].due;
      return {
        lead: join(due < now ? `${ts.length > 1 ? 'These were' : 'This was'} planned for ${dayName(due, now)}.` : '', list),
        ask: act.ask.replace('{it}', it).replace('{in}', ts[0].half === 'field' ? ` in ${placeOf(ts[0])}` : ''),
        again: act.again, yes: act.yes, no: 'Not yet', name,
        rows: ts.map(t => t.key), sig: ts.flatMap(t => t.items().map(itemKey)).sort().join(' ')
      };
    };
    function save(view, day, sure) {
      const now = look(), today = A.today(), date = day || today;
      if (now.gone || now.sig !== view.sig) return { changed: true };
      if (date > today) return { refused: 'That day hasn’t come yet.', again: true };
      const info = R.plan({ kind: 'done', tasks: now.rows, date, query: '', raw: '' });
      if (!info.apply) return { refused: info.hint || 'I couldn’t put that down.' };
      if (info.warning && !(sure && sure.date === date && sure.key === info.warning))
        return { warn: warned(info), key: info.warning, date, ask: 'Shall I still put it down?', yes: 'Yes, put it down', no: 'No, leave it' };
      const before = A.state.undo.at(-1);
      info.apply();
      const step = A.state.undo.at(-1);
      if (step === before) return { refused: 'I couldn’t put that down.' };
      if (A.lastChange()?.stored === false) return { stop: 'This browser couldn’t save that. Check Backup before you leave the page.' };
      if (!info.verify()) {                            // all of it or none
        A.undo({ forStep: step, quiet: true });
        return { refused: 'I couldn’t put all of that down, so nothing was saved.' };
      }
      return { step, said: date === today ? 'Got it.' : `Got it, done ${date === E.d2s(E.addDays(E.s2d(today), -1)) ? 'yesterday' : 'on ' + dayName(date, today)}.` };
    }
    return { look, save, late };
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
    // many late: ten at a time, and "not now" goes on to today's
    const late = list.filter(q => q.late);
    for (let at = Math.floor((late.length - 1) / LATE_AT_ONCE) * LATE_AT_ONCE; at > 0; at -= LATE_AT_ONCE) {
      const rest = late.slice(at), one = rest.length === 1;
      list.splice(at, 0, {
        counts: false, later: () => rest,
        look: () => ({ lead: `${rest.length} more question${one ? ' is' : 's are'} about late jobs.`, ask: `Go on with ${one ? 'it' : 'those'}?`, yes: 'Yes, go on', no: 'Not now', sig: '' }),
        save: () => ({ said: 'Okay.' })
      });
    }
    return { list, jobs: open.length, late: open.filter(t => t.due < now).length, questions: list.filter(q => q.counts !== false).length };
  }

  const DAY_KEY = 'lrf-scout-guided';
  function ranToday() {
    try {
      return root.localStorage.getItem(DAY_KEY) === A.today();
    } catch {
      return false;
    }
  }
  const canRecord = () => A.state.ready && !A.state.unreadable && !A.isSample() && !A.windowState();
  const jobsWord = n => `${n} job${n === 1 ? '' : 's'}`;
  let starting = false;
  async function startDay() {
    if (run || starting) return;
    starting = true;
    root.LRFScoutDay.prepare();
    Bar().close(false);
    const ears = await Bar().hearing().catch(() => 'no');
    if (A.stockBlock()) await A.loadInventory().catch(() => {});
    starting = false;
    const { list, jobs, late, questions } = day();
    if (run || !list.length) return S.render();
    if (ears === 'ask') {
      list.unshift({
        counts: false, mute: true, later: () => {
          run.deaf = true;
          return [];
        },
        look: () => ({ lead: Bar().SENDS, ask: 'Can I listen for your answers?', yes: 'Use the microphone', no: 'No, I’ll press', sig: '' }),
        save: () => {
          Bar().agree();
          return { said: '' };
        }
      });
    }
    const say = n => (n > 12 ? String(n) : inWords(n)), lead = `${cap(say(jobs))} job${jobs === 1 ? '' : 's'}${late === jobs ? `, ${late === 1 ? 'and it’s' : 'all'} late` : late ? ` today, and ${say(late)} of them ${late === 1 ? 'is' : 'are'} late` : ' today'}.`;
    start(list, {
      first: questions < jobs ? `${lead} I’ll ask in ${questions} question${questions === 1 ? '' : 's'}.` : lead,
      unit: questions < jobs ? 'Question' : 'Job',
      point: S.point,
      ended: got => {
        if (got.done || got.later) {
          result = { ...got, day: A.today() };
          try {
            root.localStorage.setItem(DAY_KEY, A.today());
          } catch { /* she offers again after a reload */ }
        }
        S.render();
        document.querySelector('.sg-line')?.scrollIntoView({ block: 'center' });
      }
    });
  }
  /** The one line on today's list: her offer, or how the run went. She never speaks before the press. */
  function line() {
    if (!canRecord() || run) return null;
    const crest = document.querySelector('#pmark svg').cloneNode(true);
    if (result && result.day === A.today())
      return h('div.sg-line', { dataset: { hook: 'guide-line' } }, h('span.sg-crest', { 'aria-hidden': 'true' }, crest),
        h('div', h('b', `${jobsWord(result.done)} done`), result.later ? h('small', `${result.later} left for later`) : null));
    if (ranToday()) return null;
    const { list, jobs, late, questions } = day();
    if (!list.length) return null;
    return h('div.sg-line', { dataset: { hook: 'guide-line' } }, h('span.sg-crest', { 'aria-hidden': 'true' }, crest),
      h('div', h('b', late === jobs ? `${jobsWord(jobs)} late` : `${jobsWord(jobs)} today${late ? `, ${late} late` : ''}`), h('small', questions < jobs ? `Go through them in ${questions} question${questions === 1 ? '' : 's'}?` : jobs === 1 ? 'Go through it?' : 'Go through them?')),
      h('button.btn.primary', { type: 'button', dataset: { hook: 'guide-start' }, onclick: startDay }, 'Start'));
  }

  function init() {
    build();
    A.on('plan', planChanged);
    A.on('view', () => run && !run.busy && A.state.view !== 'sow' && pause());
    document.addEventListener('visibilitychange', () => document.hidden && pause());
    document.addEventListener('keydown', e => e.key === 'Escape' && !document.querySelector('dialog[open]') && pause());
  }
  root.LRFScoutGuide = { init, start, pause: () => pause(), line, day, read, aloud };
})(window);
