/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Counting seed out loud: what Scout says at each step of the seed wall (js/seedwall.js), when she listens, and what an answer means.
 *
 * Her voice, the microphone and the consent for it are Scout's own (js/riverbar.js: say, ear, hearing, agree). Nothing is saved here: the
 * wall is told what was answered and does what the key for it does. Hands are full of seed and the phone stands an arm away, so she asks
 * by herself; she listens only where she has asked something, and gives up after a while, since every listen opens the microphone.
 */
(function (root) {
  'use strict';
  const PATIENT = 3;   // silences she waits through, and answers she can't use, before she leaves it to the keys

  // ── what the grower said ──
  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const plain = text => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/[’']/g, '').replace(/[^a-z0-9. ]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  /** "eighty four", "a hundred and twenty", "120": a whole number, or null for anything that isn't wholly one. */
  function number(text) {
    if (/^\d{1,6}$/.test(text)) return Number(text);
    let sum = 0, part = 0, last = 1000, any = false;
    const words = text.split(' ');
    for (let i = 0; i < words.length; i++) {
      const w = words[i], one = ONES.indexOf(w), ten = TENS.indexOf(w);
      if (one >= 0 || ten >= 0) {
        const size = ten >= 0 ? 10 : 1;
        if (size >= last || (last === 10 && (one < 1 || one > 9))) return null;   // "eighty ninety", "eighty twelve"
        part += ten >= 0 ? (ten + 2) * 10 : one;
        last = size;
      } else if (w === 'a' && /^(?:hundred|thousand)$/.test(words[i + 1])) {
        if (part) return null;
        part = 1;
      } else if (w === 'hundred') {
        if (part > 99) return null;
        part = (part || 1) * 100;
        last = 1000;
      } else if (w === 'thousand') {
        if (sum) return null;
        sum = (part || 1) * 1000;
        part = 0;
        last = 1000;
      } else if (w !== 'and' || !any || i === words.length - 1) return null;
      any = true;
    }
    return any ? sum + part : null;
  }
  const YES = '(?:yes|yeah|yep|yup|sure|correct|right|good|perfect|next|save it|sounds good|sounds right|thats right|that is right|looks right|looks good|looks about right|that looks right|that looks good|that looks about right|close enough|go ahead|do it|keep it|keep them|it does)';
  const SAYS = [
    ['undo', /^(?:undo(?: that| it| the last one)?|take (?:that|it) back|go back)$/],
    ['stop', /^(?:stop(?: there| now| here| for now)?|thats enough|quit|im done)$/],
    ['wait', /^(?:(?:just |please )?(?:wait|hold on|hang on|pause)(?: (?:a|one) (?:minute|moment|second|sec))?|(?:just |give me )?(?:a|one) (?:minute|moment|second|sec))$/],
    ['again', /^(?:no )?(?:(?:count|try|do|look at) (?:it |that |them |this )?again|recount|again|once more)$/],
    ['other', /^(?:no )?(?:(?:its |thats |this is |that is )?(?:another|a different|the wrong|not this|not that) lot|wrong lot)$/],
    ['skip', /^(?:skip(?: it| this(?: one)?| that(?: one)?)?|next photo)$/],
    ['done', /^(?:(?:the )?(?:bin|thats all|that is all|all)(?: is)? ?(?:done|finished)?|thats (?:all|it|the last(?: one)?))$/],
    ['have', /^(?:(?:no |yes )?(?:i |we )?(?:still )?have (?:it|that|some|that one)(?: still| here| somewhere)?|its here|keep it|leave it)$/],
    ['none', /^(?:no )?(?:none(?: left| of them| are| is)?(?: sealed)?|its gone|all gone|gone|nothing(?: left)?|its empty|empty)$/],
    ['full', /^(?:its )?(?:(?:still )?full|all of it)$/], ['most', /^(?:its )?(?:about )?(?:three|3) (?:quarters|fourths)(?: full| left)?$/],
    ['half', /^(?:its )?(?:about )?(?:a )?half(?: full| left)?$/], ['bit', /^(?:its )?(?:about )?(?:a |one )?(?:quarter|fourth)(?: full| left)?$/],
    ['yes', new RegExp(`^${YES}(?: ${YES})*$`)],
    ['no', /^(?:no|nope|nah|not (?:quite|right|really)|wrong|thats (?:wrong|not right)|(?:no )+)$/]
  ];
  const LEAD = /^(?:no |yes )?(?:(?:make (?:it|that)|its|it is|there are|there were|theres|say|call it|put(?: down)?|change (?:it|that) to|more like|about|around|maybe|i (?:see|count|counted|get|got)|only|just) )*/;
  /** A lot number is heard with its letters and figures apart: "T 7" is T7. */
  const tight = text => plain(text).replace(/ /g, '');
  /**
   * An answer: { word } for one of the words above, { number }, or { name } for one of `names`; null for anything else, as every word
   * has to be used. "Yes, all but ten" is none of them, so it is asked again and never saved as a yes.
   */
  function read(text, names = []) {
    const q = plain(text).replace(/^(?:(?:hey scout|scout|um+|uh+|oh|well|okay|ok|so) )+(?=.)/, '').replace(/(?: (?:please|scout|thanks|thank you))+$/, '');
    if (!q) return null;
    if (/^(?:ok|okay)$/.test(q)) return { word: 'yes' };
    const own = q.replace(/^(?:(?:the )?next (?:one|bin)? ?(?:is )?|its |this is |now )?(?:the )?/, '').replace(/ bin$/, ''), named = names.find(n => tight(n) === tight(own));
    if (named) return { name: named };
    const word = SAYS.find(([, rule]) => rule.test(q));
    if (word) return { word: word[0] };
    const n = number(q.replace(LEAD, '').replace(/ (?:seeds?|left|of them|in there)$/, ''));
    return n == null ? null : { number: n };
  }

  // ── the turns ──
  const Bar = () => root.LRFRiverBar;
  let on = false, deaf = false, turn = 0, now = null, ear = null, tell = () => {}, misses = 0;
  function hush() {
    turn++;
    const was = ear;
    ear = null;
    if (was) was();
    if (on) root.LRFScoutDay.stop();
    tell('');
  }
  function listen() {
    if (!on || !now || !now.hear || deaf || document.hidden) return;
    const mine = ++turn, still = fn => (...args) => {
      if (on && mine === turn) fn(...args);
    };
    tell('on');
    ear = Bar().ear({
      began: () => {},
      soon: still(text => tell('on', text)),
      words: still(text => {
        ear = null;
        tell('', text);
        answer(text);
      }),
      nothing: still(() => {
        ear = null;
        tell('');
        // the grower is looking: she waits a little longer, without a word
        if (++misses < PATIENT) listen();
      }),
      off: still(reason => {
        ear = null;
        deaf = true;
        tell('', reason || '');
      })
    });
  }
  function answer(text) {
    const said = read(text, now.names);
    if (said && said.word === 'wait') {
      say('Press me when you’re ready.', true);
      return;
    }
    const got = said ? now.hear(said) : false;
    if (typeof got === 'string') say(got);
    if (got !== false) return;
    if (++misses >= PATIENT) {
      tell('');
      return;
    }
    say(`Sorry, I didn’t get that. ${now.again || now.say}`);
  }
  /** still: she says it and leaves it there, until she is pressed. */
  function say(text, still) {
    hush();
    const mine = turn;
    Bar().say(text, () => {
      if (on && mine === turn && !still && !now.pressed) listen();
    });
  }
  /**
   * Where the page stands now: { id, say, hear, names, again }. A turn already said is not said again when the page is only drawn anew.
   * hear(answer) does what was answered, and gives false for one it has no use for, or what she asks next; without it nothing is listened for.
   * pressed: she listens only once she is pressed, as while seed is poured, where nothing is asked and any noise would be taken for a word.
   */
  function at(next) {
    if (!on || (now && next && now.id === next.id)) {
      if (now && next && now.id === next.id) now = next;
      return;
    }
    now = next;
    misses = 0;
    if (next && next.say) say(next.say);
    else hush();
  }
  /** Begin, inside the press: a page may make a sound only from one. show(mode, text): 'on' while she listens, and what she has heard. */
  function start(show) {
    root.LRFScoutDay.prepare();
    Bar().warm();
    tell = show;
    on = true;
    deaf = false;
    now = null;
  }
  function stop() {
    if (!on) return;
    hush();
    on = false;
    now = null;
  }
  /** The press on her: she stops, and listens. */
  function press() {
    if (!on || !now) return;
    root.LRFScoutDay.prepare();
    hush();
    deaf = false;
    misses = 0;
    listen();
  }

  // a phone put away or turned to another page hears nothing; on return the question still stands on the page, and she listens for its answer
  if (root.document) {
    root.document.addEventListener('visibilitychange', () => {
      if (!on) return;
      if (document.hidden) hush();
      else if (now && !now.pressed) listen();
    });
    root.addEventListener('pagehide', () => {
      if (on) hush();
    });
  }

  const api = { read, at, start, stop, press, isOn: () => on, hearing: () => Bar().hearing().catch(() => 'no'), agree: () => Bar().agree() };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFSeedTalk = api;
})(typeof window === 'undefined' ? globalThis : window);
