/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The seed count by voice: what a sentence said over a packet means, and what Scout says to it (#1262). Only words. js/countvoice.js holds the turns,
 * and js/seedcount.js keeps the list and saves.
 *   - a sentence means something only when every word in it is used: a name on this count, how much, a year, or a word that says nothing.
 *     One word too many and it is null, and she asks again. A saved figure stands in the farm's stock, and nobody may look at it for weeks
 *   - a name is held only against the packets of this count, by how it sounds, for a voice writes "Ouachita" as "Wachida". What two of them
 *     could be is asked about, never picked
 *   - a row here is view()'s: what of a row of the count (js/seedlib.js, countList) a sentence can be about
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LRFCountTalk = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const own = text => ({ own: text });

  // ── the words, made plain ──
  const FRACTION = { '½': 'half', '¼': 'quarter', '¾': 'three quarters', '1/2': 'half', '1/4': 'quarter', '3/4': 'three quarters', '2/4': 'half' };
  const PART = /(\b\d{1,2})?\s*(½|¼|¾|\b[123]\/[24]\b)/g;
  /** Small letters and figures only, a pause kept as " , ": "one, thirty" is no hundred and thirty. */
  function plain(text) {
    const t = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'‘`]/g, '')
      .replace(/\b([123]) (quarters?|fourths?)\b/g, (_, n, q) => `${n === '1' ? 'a' : ONES[n]} ${q}`)
      .replace(PART, (_, n, f) => ` ${n ? n + ' and ' : ''}${FRACTION[f]} `)
      .replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/\b((?:19|20))[-–](\d\d)\b/g, '$1$2').replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
      .replace(/\bat (?=quarter\b)/g, 'a ').replace(/\b(?:fall|fool)(?= and a (?:half|quarter)\b)/g, 'full').replace(/(\d) grounds\b/g, '$1 grams')   // as a voice is written down
      .replace(/#/g, ' number ').replace(/&/g, ' and ').replace(/-/g, ' ').replace(/[,;:!?]+|\.(?!\d)/g, ' , ').replace(/[^a-z0-9., ]+/g, ' ');
    return figures(t.replace(/\s+/g, ' ').trim()).replace(/(?:^| ),(?: ,)*(?= |$)/g, ' ,').replace(/^[ ,]+|[ ,]+$/g, '');
  }
  /** Numbers said in words, as figures: "a hundred and thirty", "two fifty", "twenty twenty five". What is not wholly a number is left as it was said, and '' where it could be two. */
  function figures(text) {
    const w = text.split(' '), out = [];
    const small = x => (/^\d{1,2}$/.test(x) ? Number(x) : ONES.indexOf(x) >= 0 ? ONES.indexOf(x) : TENS.indexOf(x) >= 0 ? (TENS.indexOf(x) + 2) * 10 : -1);
    /** One number under a hundred from i on: [its value, the words it took]. */
    const two = i => {
      const a = small(w[i]), b = small(w[i + 1]);
      if (a < 0) return null;
      return TENS.includes(w[i]) && b > 0 && b < 10 && !/^\d/.test(w[i + 1]) ? [a + b, 2] : [a, 1];
    };
    for (let i = 0; i < w.length;) {
      const a = w[i] === 'a' && /^(?:hundred|thousand)$/.test(w[i + 1]) ? [1, 1] : /^\d{3,}$/.test(w[i]) && w[i + 1] === 'thousand' ? [Number(w[i]), 1] : two(i);
      if (!a) {
        out.push(w[i++]);
        continue;
      }
      if (a[1] === 1 && /^(?:quarters?|fourths?|half)$/.test(w[i + 1] || '')) {   // "three quarters" is a word of its own
        out.push(w[i++]);
        continue;
      }
      let [n, k] = a, big = false;
      const rest = under => {                                   // "and thirty", "thirty"
        const at = i + k + (w[i + k] === 'and' ? 1 : 0), more = two(at);
        if (more && more[0] < under && more[0] > 0 && !/^(?:quarters?|half|fourths?)$/.test(w[at + more[1]] || '')) {
          n += more[0];
          k = at + more[1] - i;
        }
      };
      if (w[i + k] === 'hundred') {
        n *= 100;
        k++;
        big = true;
        rest(100);
      }
      if (w[i + k] === 'thousand') {
        n *= 1000;
        k++;
        big = true;
        const h = two(i + k);
        if (h && h[0] < 10 && w[i + k + h[1]] === 'hundred') {
          n += h[0] * 100;
          k += h[1] + 1;
        }
        rest(100);
      }
      if (!big) {
        const next = two(i + k);
        if (next && next[0] >= 10 && n >= 1 && n < 100 && (n < 10 || n === 19 || n === 20)) {     // "two fifty"; "twenty twenty five"
          const year = n === 19 || n === 20;
          n = n * 100 + next[0];
          k += next[1];
          if (year && two(i + k) && !/^(?:quarters?|fourths?|half)$/.test(w[i + k + 1] || '')) return '';      // "twenty twenty twenty five" is 20 of 2025, or 25 of 2020
        } else if (n === 20 && /^(?:oh|o)$/.test(w[i + k] || '') && two(i + k + 1)?.[0] < 10) {
          n = 2000 + two(i + k + 1)[0];
          k += 2;
        }
      }
      const point = w[i + k] === 'point' && /^\d+$/.test(w[i + k + 1] || '') ? w[i + k + 1] : w[i + k] === 'point' && small(w[i + k + 1]) >= 0 && small(w[i + k + 1]) < 10 ? small(w[i + k + 1]) : null;
      if (point != null) {
        n = `${n}.${point}`;
        k += 2;
      }
      out.push(String(n));
      i += k;
    }
    return out.join(' ');
  }

  // ── how a name sounds ──
  const VOWEL = /[aeiouy]/;
  /** The same few thousand words are asked about for every sentence, and a phone has to answer before the grower wonders: each is worked out once. */
  function once(work) {
    const kept = new Map();
    return text => {
      if (kept.size > 9000) kept.clear();
      if (!kept.has(text)) kept.set(text, work(text));
      return kept.get(text);
    };
  }
  const sound = once(text => plain(text).replace(/ ,/g, '').replace(/\b(?:number|hash|no) (?=\d)/g, '').replace(/\biii\b/g, '3').replace(/\bii\b/g, '2')
    .replace(/([a-z])\1/g, '$1').replace(/\bwh/g, 'w').replace(/\bou(?=[aeiou])/g, 'w').replace(/ph/g, 'f').replace(/tch|sch|ch|sh/g, 'S').replace(/ck/g, 'k').replace(/gh\b/g, '')
    .replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/\bj\b/g, 'jay').replace(/au\b/g, 'o').split(' ').map(w => w.replace(/([a-z])\1/g, '$1')).join(' '));
  const weigh = once(c => (VOWEL.test(c) ? 0.35 : c === 'h' ? 0.4 : /\d/.test(c) ? 2 : 1));
  const weight = once(s => [...s].reduce((n, c) => n + weigh(c), 0));
  const LIKE = ['dt', 'bp', 'gk', 'vf', 'mn', 'sS', 'jS', 'vb', 'lr', 'jg'];
  const swap = once(([a, b]) => (a === b ? 0 : VOWEL.test(a) && VOWEL.test(b) ? 0.15 : LIKE.some(p => p.includes(a) && p.includes(b)) ? 0.4 : (VOWEL.test(a) && b === 'w') || (VOWEL.test(b) && a === 'w') ? 0.4 : Math.max(weigh(a), weigh(b))));
  /** How alike two names sound, 0 to 1: what it would take to make one of the other, against the longer of them. The figures in both have to be the same. */
  function alike(a, b) {
    if (a === b) return 1;
    const wa = weight(a.replace(/ /g, '')), wb = weight(b.replace(/ /g, '')), long = Math.max(wa, wb);
    if (Math.abs(wa - wb) > long / 2 || a.replace(/\D+/g, ' ').trim() !== b.replace(/\D+/g, ' ').trim()) return 0;
    const x = a.replace(/ /g, ''), y = b.replace(/ /g, '');
    let row = [0];
    for (const c of y) row.push(row.at(-1) + weigh(c));
    for (const c of x) {
      const next = [row[0] + weigh(c)];
      for (let j = 1; j <= y.length; j++) next.push(Math.min(row[j] + weigh(c), next[j - 1] + weigh(y[j - 1]), row[j - 1] + swap(c + y[j - 1])));
      row = next;
      if (Math.min(...row) > long / 2) return 0;      // nothing alike any more, and a phone has better to do
    }
    return long ? Math.max(0, 1 - row.at(-1) / long) : 0;
  }
  /** Two names word for word: "Renee Prospera" is no "Doron Prospera", for all that they share. */
  function likeness(a, b) {
    const x = a.split(' '), y = b.split(' '), whole = alike(a, b);
    return whole < 0.5 || whole === 1 || x.length !== y.length ? whole : Math.min(whole, (whole + Math.min(...x.map((w, i) => alike(w, y[i])))) / 2);
  }
  /** Words of a name that a grower leaves out: its crop, "F1", "Mix". */
  const LOOSE = new Set(['f1', 'miks', 'hybrid', 'organic', 'series']);
  const single = w => w.replace(/ies$/, 'y').replace(/(o|S|s)es$/, '$1').replace(/s$/, '');
  const SURE = 0.8, PARTLY = 0.06, MAYBE = 0.64, APART = 0.08;
  const kept = new Map();
  /** The ways one variety is said: [[how it sounds, what it loses against its whole name], …]. */
  function waysOf(name, crop) {
    const id = `${name}|${crop}`;
    if (kept.has(id)) return kept.get(id);
    const whole = sound(name), ways = new Map([[whole, 0]]), put = (s, off) => s && !ways.has(s) && ways.set(s, off);
    const words = whole.replace(/\bf 1\b/g, 'f1').split(' '), of = new Set(sound(crop || '').split(' ').map(single));
    const core = words.filter(w => !LOOSE.has(w) && !of.has(single(w)));
    put(words.filter(w => w !== 'f1').join(' '), 0.01);
    put(core.join(' '), 0.02);
    for (let from = 0; from < core.length; from++) for (let to = from + 1; to <= core.length; to++) {
      const some = core.slice(from, to).join(' ');
      if (some.replace(/[^a-zS]/g, '').length >= 3) put(some, PARTLY);
    }
    kept.set(id, [...ways]);
    return kept.get(id);
  }
  /** The varieties a few words could be: { names, sure }, or null. Several names where they are too close to tell apart. */
  function nameOf(words, rows) {
    const said = sound(words);
    if (!said.replace(/[^a-zS]/g, '')) return null;
    const heard = said.replace(/\bf 1\b/g, 'f1'), bare = heard.split(' ').filter(w => !LOOSE.has(w)).join(' ') || heard, ids = new Map(rows.map(r => [`${r.name}|${r.crop}`, r])), all = [];
    for (const r of ids.values()) {
      let best = 0;
      for (const [way, off] of waysOf(r.name, r.crop)) {
        const as = Math.max(likeness(heard, way), likeness(bare, way) - 0.01);
        best = Math.max(best, (off < PARTLY || as > 0.97 ? as : Math.min(as, SURE)) - off);   // half a name, and that half unclear, is asked about
      }
      all.push({ name: r.name, crop: r.crop, score: best });
    }
    all.sort((a, b) => b.score - a.score);
    const [top] = all, short = weight(said) < 4, need = short ? 0.9 : SURE;   // a short name is soon like any word
    if (!top || top.score < (weight(said) < 2.5 ? 0.85 : MAYBE)) return null;
    const near = top.score >= 0.999 ? all.filter(x => x.score >= 0.999) : all.filter(x => x.score > top.score - APART);
    if (near.length > 1 && top.score < SURE) return null;            // like several, and like none of them enough
    return { score: top.score, sure: top.score >= need, of: near };
  }

  // ── how much, and the year ──
  const LEFT = '(?: (?:left|full|of it|of them|of a packet|of the packet|of one|a packet|packet))*';
  const ITEMS = [
    ['noYear', /^(?:(?:the )?year )?(?:i )?(?:cant|cannot|can not|couldnt) (?:tell|read it|see it|say)(?: the year)?|^(?:theres )?(?:no|not a) (?:year|date)(?: on it)?|^(?:the )?(?:year|date)(?: is)? (?:unknown|missing|gone)|^unknown year/, () => ({ noYear: true })],
    ['near', /^(?:(?:just |a (?:bit|little) |slightly )?(?:under|over|below|above|less than|more than)|almost|nearly|not quite|between)\b/, () => ({ near: true })],
    ['heavy', /^(?:\d[\d.]* |half |quarter |an? )*(?:ounces?|oz|pounds?|lbs?|kilos?|kg)\b/, () => ({ heavy: true })],
    ['grams', /^(\d+(?:\.\d+)?) (?:grams?|g)\b(?: left)?/, m => ({ grams: Number(m[1]) })],
    ['grams', /^(?:half a|a half) gram\b/, () => ({ grams: 0.5 })],
    ['left', new RegExp(`^(?:all|both)(?: of (?:them|the packets))?(?: (?:are|is))?(?: \\d+)? (?:full|unopened|sealed)`), () => ({ all: true })],
    ['left', /^(\d{1,2}|a|the) (?:(?:is|are) )?(?:full|unopened|sealed|whole|new)(?: (?:1|ones?|packets?))?(?: ,)?(?: (?:and|plus))? (?:(?:the )?other (?:one )?(?:is )?|one (?:is )?|an? (?:open )?(?:one )?(?:thats )?)?(three quarters|half|quarter)\b(?: (?:full|left|open|packet|one|of another|of one))*/, m => ({ full: Number(m[1]) || 1, level: LEVEL[m[2]] })],
    ['left', /^(?:full|unopened) and a (three quarters|half|quarter)\b/, m => ({ full: 1, level: LEVEL[m[1]] })],
    ['left', /^(\d{1,2}) and (?:an? )?(three quarters|half|quarter)\b(?: (?:packets?|full|left))*/, m => ({ full: Number(m[1]), level: LEVEL[m[2]] })],
    ['left', /^(\d{1,2}) (?:(?:is|are) )?(?:full|unopened|sealed|whole|new)(?: (?:1|ones?|packets?))?|^(\d{1,2}) packets?(?: (?:full|unopened|left))?/, m => ({ full: Number(m[1] ?? m[2]) })],
    ['left', new RegExp(`^(?:about )?(?:a )?(three quarters?|three fourths?|half|one half|quarter|one quarter|a? ?fourth)\\b${LEFT}`), m => ({ level: LEVEL[m[1].trim()] })],
    ['left', new RegExp(`^(?:none left|nothing left|nothing|(?:all |both )?empty|all gone|gone|used up|all used|finished|its out|ran out|run out)\\b`), m => ({ level: 0, all: true, ...(/^(?:all|both) empty/.test(m[0]) ? { them: true } : {}) })],
    ['left', /^none\b(?: (?:of it|of them|unopened|at all))?/, m => ({ level: 0, ...(/ (?:of it|of them|at all)$/.test(m[0]) ? { all: true } : {}), ...(/ of them$/.test(m[0]) ? { them: true } : {}) })],
    ['left', /^(?:a |the |still )?(?:completely |totally )?(?:full|unopened|sealed|never opened|not opened|whole|brand new)\b(?: (?:1|one|packet))?/, () => ({ level: 1 })],
    ['size', /^(?:its )?(?:a )?(?:full )?(?:packets?|pack) (?:of|is|holds|has) (\d+)\b(?: seeds?)?/, m => ({ size: Number(m[1]) })],
    ['size', /^(\d+) (?:seeds? )?(?:in|to|per) (?:a|the|each) (?:full |whole )?(?:packet|pack|one|1)\b/, m => ({ size: Number(m[1]) })],
    ['year', /^(?:(?:its |theyre |packed |dated |the year is |year |from |for |its from |packed for |sell by )*)((?:19|20)\d\d)\b(?! seeds)/, m => ({ year: Number(m[1]) })],
    ['seeds', /^(\d+(?:\.\d+)?)\b(?: (seeds?))?(?: left)?/, m => ({ number: Number(m[1]), ...(m[2] ? { seeds: true } : {}) })]
  ];
  const LEVEL = { 'three quarters': 0.75, 'three quarter': 0.75, 'three fourths': 0.75, 'three fourth': 0.75, half: 0.5, 'one half': 0.5, quarter: 0.25, 'one quarter': 0.25, fourth: 0.25, 'a fourth': 0.25 };
  /** Words that say nothing by themselves. "And" is none of them: "Anne, none" can be written down as "and none", and would empty the wrong packet. */
  const IDLE = /^(?:its|it is|it has|thats|that is|that one is|this one is|this is|this one|that one|ive got|i have|i got|we have|weve got|there is|there are|theres|about|around|roughly|maybe|say|only|just|still|got|the packet is|the packet|packet|left|in it|on it|is|are|has|so|well|the|of|an?(?! none))\b/;
  /**
   * Everything a few words say of a packet, each thing once, or null where a word is left over. `tell(rest)` may take a word of the list's own
   * from the front: a supplier or a crop. gap: something was said between the two parts, so that no figure is read across them.
   */
  function amounts(text, tell = () => null) {
    let t = text.replace(/^[ ,]+/, '');
    const got = {};
    while (t) {
      let hit = null;
      for (const [kind, rule, make] of ITEMS) {
        const m = rule.exec(t);
        if (m && m[0]) {
          hit = [kind, make(m), m[0].length];
          break;
        }
      }
      if (hit) {
        const [kind, says, long] = hit;
        if (says.near) return { ...got, near: true };
        const slot = { noYear: 'year', grams: 'left', seeds: 'left' }[kind] || kind;
        if (got[slot]) {
          if (slot !== 'left' || !(got.number != null && kind === 'left')) return null;
        }
        got[slot] = true;
        Object.assign(got, says);
        t = t.slice(long);
      } else {
        const word = tell(t), idle = word ? null : IDLE.exec(t);
        if (word) {
          for (const k of Object.keys(word.says)) if (got[k] && got[k] !== word.says[k]) return null;
          Object.assign(got, word.says);
          t = t.slice(word.long);
        } else if (idle) t = t.slice(idle[0].length);
        else if (/^(?:and|with|from|by|plus)\b/.test(t) && Object.keys(got).length) t = t.replace(/^\w+/, '');
        else return null;
      }
      if (t && t[0] !== ' ') return null;
      t = t.replace(/^[ ,]+/, '');
    }
    return got;
  }

  // ── a whole sentence ──
  const LEAD = /^(?:(?:(?:hey |ok |okay )?scout|um+|uh+|oh|well|okay|ok|alright|so|next up|now|then|yeah|yes)(?: ,)? )+(?=\S)/, TAIL = /(?:(?: ,)? (?:please|scout|thanks|thank you|okay|ok))+$/;
  const ORDERS = [
    ['undo', /^(?:no ,? ?)?(?:undo(?: that| it| the last one| the last)?|scratch (?:that|it)|take (?:that|it)(?: one)? (?:back|off)|go back(?: one)?|back|put it back)$/],
    ['stop', /^(?:stop(?: there| now| here| scout| counting| for now)?|thats enough|enough for now|quit|end|im done|were done|thats all|thats it|finish|finished counting)$/],
    ['wait', /^(?:(?:just |please )?(?:wait|hold on|hang on|pause)(?: (?:for )?(?:a|1|just a) (?:minute|moment|second|sec))?(?: for me)?|(?:just |give me )?(?:a|1|just a) (?:minute|moment|second|sec))$/],
    ['skip', /^(?:skip(?: it| this(?: 1)?| that(?: 1)?| for now)?|next(?: 1| packet)?|pass|later|not now|leave (?:it|that)(?: for now| for later)?)$/],
    ['repeat', /^(?:(?:say|ask) (?:that|it)? ?again|again|repeat(?: that)?|what|what was that|sorry|pardon|say again|come again|which (?:1|packet)(?: is it| was it)?)$/],
    ['short', /^(?:whats|what is|what am i|what are we|whats still|tell me whats|anything) (?:short|short now|missing|short of|running short)$/],
    ['yes', /^(?:yes|yeah|yep|yup|sure|correct|right|thats right|that is right|thats it|it is|it was|i did|do it|go ahead|please do|exactly)(?: (?:yes|please|thats right|it is|i did))*$/],
    ['no', /^(?:no|nope|nah|wrong|thats wrong|thats not right|not that(?: 1)?|no it isnt|no it wasnt|i didnt)(?:(?: ,)? (?:no|nope|thats wrong|not that(?: 1)?|wrong(?: 1)?))*$/]
  ];
  const FIX = /^(?!no (?:year|date)\b)(?:(?:no|nope|nah|wait|sorry|actually|i mean|i meant|make (?:it|that)|change (?:it|that) to|its not that its|scratch that)(?: ,)? )+(?=\S)/;
  const NTH = [/^(?:the )?(?:1st|first|1 st|top|upper)(?: 1| packet)?$/, /^(?:the )?(?:2nd|second|2 nd|other|bottom|lower|last|latter)(?: 1| packet)?$/, /^(?:the )?(?:3rd|third|3 rd)(?: 1| packet)?$/];
  const firstWord = supplier => sound(supplier || '').split(' ')[0];
  /** A supplier or a crop said beside the name, from the front of what is left: { says, long }. */
  function besides(rows) {
    const suppliers = [...new Set(rows.map(r => r.supplier).filter(Boolean))], crops = [...new Set(rows.map(r => r.crop).filter(Boolean))];
    return text => {
      const by = /^from /.exec(text)?.[0].length || 0, words = text.slice(by).split(' ');
      for (const s of suppliers) {
        const [head, ...more] = sound(s).split(' ');
        for (const n of [2, 1]) {
          const said = words.slice(0, n);
          if (said.length < n || said.includes(',') || head.length < 3 || alike(sound(said.join('')), head) < 0.88) continue;
          let k = n;
          while (words[k] && (/^(?:seeds?|selected|company|co|farms?|packet|1)$/.test(words[k]) || more.includes(sound(words[k])))) k++;
          return { says: { supplier: head }, long: by + words.slice(0, k).join(' ').length };
        }
      }
      for (const c of crops) {
        const as = sound(c).split(' ').map(single), said = words.slice(0, as.length);
        if (!said.includes(',') && said.map(w => single(sound(w))).join(' ') === as.join(' ')) return { says: { crop: c }, long: said.join(' ').length };
      }
      return null;
    };
  }
  /** Years a packet on the shelf can carry. A number outside them is a number. */
  const onPacket = (year, planYear) => year >= planYear - 15 && year <= planYear + 1;
  const isSaying = got => Object.keys(got).some(k => k !== 'supplier' && k !== 'crop');
  /**
   * What was said of a packet, as the open question has it: a bare number is a year where the year was asked, a packet's size where that was, and
   * packets where those were. other: it was said of another packet than the one asked about, and answers nothing.
   */
  function tidy(got, q, other) {
    const s = { ...got }, page = other ? '' : q.page, alone = s.level == null && s.full == null && !s.all, bare = s.number != null && !s.seeds && alone;
    if (page === 'open' && s.them) return null;       // the open one, or every one of them
    delete s.left;
    delete s.them;
    if (typeof s.year !== 'number') delete s.year;
    if (typeof s.size !== 'number') delete s.size;
    if (s.year != null && (page === 'size' && alone && s.grams == null ? s.number == null && s.size == null : !onPacket(s.year, q.planYear))) {
      if (s.number != null) return null;
      s.number = s.year;
      delete s.year;
    }
    if (page === 'year' && bare) {
      if (!onPacket(2000 + s.number, q.planYear)) return null;
      s.year = 2000 + s.number;
      delete s.number;
    }
    if (page === 'seeds' && bare && q.row.unit !== 'g') s.seeds = true;
    if (page === 'size' && s.grams != null && q.row.unit === 'g') {
      s.number = s.grams;
      delete s.grams;
    }
    if (page === 'size' && s.number != null) {
      if (s.size != null || (q.row.unit !== 'g' && !Number.isInteger(s.number))) return null;
      s.size = s.number;
      delete s.number;
      delete s.seeds;
    }
    if (page === 'full') {
      if (s.level === 0 && !s.all && s.full == null) {   // "none", to how many are unopened: the open one is asked next
        s.full = 0;
        delete s.level;
      } else if (bare && s.number <= Math.max(12, 2 * q.row.packet.packs)) {   // nobody asked for seeds, and a few more than there can be is asked about
        s.full = s.number;
        delete s.number;
      }
    }
    return s;
  }
  /**
   * What the grower said, to the question that is open: { do, … } or null.
   *   do: 'undo' | 'stop' | 'wait' | 'skip' | 'repeat' | 'short' | 'yes' | 'no'
   *   do: 'count'   what was said of a packet: { rows: the ones it can be, or none where none was named, sure, named, fix, … }
   *                 with level 0 to 1, full, all, number, seeds, grams, size, year, noYear, near or heavy
   *   do: 'name'    a packet by a name that isn't on the count: the rest of it was understood, and is kept
   * q: { page, planYear, rows: every row of the count, of: the rows a question is between, by: what tells those apart }
   */
  function hear(q, text) {
    let t = plain(text).replace(LEAD, '').replace(TAIL, '');
    if (!t) return /^\W*(?:yes|yeah|ok|okay)\W*$/i.test(text) ? { do: 'yes' } : null;
    const order = ORDERS.find(([, rule]) => rule.test(t));
    if (order) return { do: order[0] };
    const fix = FIX.exec(t);
    if (fix) t = t.slice(fix[0].length);
    if (q.page === 'which') {
      const nth = NTH.findIndex(rule => rule.test(t));
      if (nth >= 0) return q.of[nth] ? { do: 'count', rows: [q.of[nth]], sure: true, named: true } : null;
    }
    const got = said(q, t);
    return got && { ...got, ...(fix ? { fix: true } : {}) };
  }
  /** Words that turn a sentence round, and are short enough to pass for a badly heard end of a name: "if Pink Button", "Pink Button or". */
  const TURNS = /\b(?:if|or|no(?! \d)|not|never|buy|bought|need|order|ordered|why|how|was|were|should|but|except|isnt|arent|wasnt|dont|doesnt|didnt)\b/g;
  /** Before an amount these make another thing of it: "not half", "Pink Button half and Red Button none". Then the amount isn't kept while the name is asked again. */
  const MORE = / (?:\d+|half|quarters?|full|none|empty|unopened|not|isnt|arent|wasnt|dont|doesnt|didnt|never|if|was|were|used to|should|than|and|or|but) /;
  function said(q, t) {
    const tell = besides(q.rows), bare = amounts(t, tell), words = t.split(' ');
    const heard = new Map(), named = name => heard.get(name) || heard.set(name, { is: nameOf(name, q.rows) }).get(name);
    const turns = name => (name.match(TURNS) || []).some(w => !q.rows.some(r => plain(r.name).split(' ').includes(w)));
    let best = null;
    for (let from = 0; from < words.length; from++) for (let to = from + 1; to <= Math.min(words.length, from + 8); to++) {
      const name = words.slice(from, to).join(' ').replace(/ ,/g, '');
      if (words[from] === ',' || words[to - 1] === ',' || !/[a-z]/.test(name) || turns(name)) continue;
      const rest = amounts([...words.slice(0, from), ',', ...words.slice(to)].join(' '), tell);
      if (!rest) continue;
      const hit = named(name).is;
      if (hit && (!best || hit.score > best.hit.score + 1e-9 || (hit.score > best.hit.score - 1e-9 && to - from > best.long))) best = { hit, rest, long: to - from };
    }
    if (bare && !(best && (best.hit.score >= 0.999 || (best.hit.sure && (bare.crop || bare.supplier))))) {   // no word is left for a name
      const kin = bare.supplier || bare.crop ? narrowed(q.page === 'which' ? q.of : q.rows, bare) : null, s = tidy(bare, q, Boolean(kin && q.row && !kin.some(r => r.key === q.row.key)));
      if (!s) return null;
      const by = q.page === 'which' && { size: s.number ?? s.size, year: s.year }[q.by], one = by ? q.of.filter(r => (q.by === 'size' ? r.packet.size : r.year) === by) : [];
      if (one.length === 1) {
        for (const k of q.by === 'size' ? ['number', 'size', 'seeds'] : ['year']) delete s[k];
        return { do: 'count', rows: one, sure: true, named: true, ...s };
      }
      if (!kin) return isSaying(s) ? { do: 'count', rows: [], sure: true, named: false, ...s } : null;
      return kin.length && (q.page === 'which' || s.crop) ? { do: 'count', rows: kin, sure: true, named: true, ...s } : null;
    }
    if (best) {
      const all = q.rows.filter(r => best.hit.of.some(x => x.name === r.name && x.crop === r.crop)), rows = narrowed(all, best.rest), s = tidy(best.rest, q, !q.row || !rows.some(r => r.key === q.row.key));
      if (!s) return null;
      return rows.length ? { do: 'count', rows, sure: best.hit.sure, named: true, ...s } : null;
    }
    // the amount is clear and stands after the name: only the name is asked again
    for (let from = 1; from < words.length && from <= 6; from++) {
      const rest = amounts(words.slice(from).join(' '), tell), s = rest && isSaying(rest) && tidy(rest, q);
      if (!s || !(s.level != null || s.full != null || s.number > 1 || s.grams != null)) continue;
      return MORE.test(` ${words.slice(0, from).join(' ')} `) ? null : { do: 'name', ...s };
    }
    return null;
  }
  const narrowed = (rows, s) => rows.filter(r => (!s.supplier || firstWord(r.supplier) === s.supplier) && (!s.crop || r.crop === s.crop));

  // ── a row, for the ear ──
  const TRADE = / (?:selected |organic |garden |farm )*(?:seeds?|seed (?:co|company)|company|co|farms?|inc|llc)\b.*$/i;
  const shop = supplier => String(supplier || '').replace(TRADE, '') || String(supplier || '');
  /** What a sentence can be about, of a row of the count. size: what a full packet holds, where the grower has said it and no lot knows. */
  const view = (r, size = 0) => ({ key: r.key, stockKey: r.stockKey, name: r.name, crop: r.crop ? r.crop.name : '', supplier: r.supplier || '', lot: Boolean(r.lot), year: r.lot?.year || null, unit: r.unit,
    packet: r.packet || { size, packs: 1, grams: null, rate: null, unit: r.unit }, counted: r.counted, asksYear: r.asksYear });
  /** What tells packets apart that a sentence fits: { by, words }, in their order. */
  function apart(rows) {
    const all = pick => {
      const words = rows.map(pick);
      return words.every(Boolean) && new Set(words).size === words.length && words;
    };
    for (const [by, pick] of [['name', r => r.name], ['supplier', r => shop(r.supplier)], ['size', r => r.packet.size && `The ${r.packet.packs > 1 ? `${r.packet.packs} of ` : ''}${r.packet.size}`], ['year', r => r.year && String(r.year)]]) {
      const words = all(pick);
      if (words && (by !== 'size' || new Set(rows.map(r => r.packet.size)).size === rows.length)) return { by, words };
    }
    return { by: 'order', words: ['The first', 'The second', 'The third'].slice(0, rows.length) };
  }
  /** A packet's name, with what tells it from another of the same variety. */
  function label(v, rows) {
    const same = rows.filter(r => r.name === v.name && r.crop === v.crop);
    if (same.length < 2) return v.name;
    const { by, words } = apart(same), i = same.findIndex(r => r.key === v.key);
    return by === 'order' || i < 0 ? v.name : by === 'name' ? v.name : `${v.name}, ${words[i].replace(/^The /, 'the ')}`;
  }
  /**
   * Which packet a name means, of those it fits: { one }, or { of } where the grower is asked. A variety with one packet still to count means that one. A year said with it tells two apart where
   * each has its own on record.
   */
  function pick(rows, s) {
    const one = rows.length > 1 && new Set(rows.map(r => r.name + '|' + r.crop)).size === 1;
    if (rows.length === 1) return { one: rows[0] };
    const open = one ? rows.filter(r => !r.counted) : rows, of = open.length ? open : rows;
    if (of.length === 1) return { one: of[0] };
    const told = s.size ? of.filter(r => r.packet.size === s.size) : s.year && of.every(r => r.year) ? of.filter(r => r.year === s.year) : [];
    return one && told.length === 1 ? { one: told[0] } : { of };
  }
  /** What was said before and what is said now, of one packet. A new amount takes the old one's place, but where she asked for the rest of it. */
  const HOW = ['level', 'full', 'all', 'number', 'seeds', 'grams', 'near', 'heavy'];
  function joined(page, was, s) {
    const old = { ...was }, now = Object.fromEntries(Object.entries(s).filter(([k]) => HOW.includes(k) || k === 'size' || k === 'year' || k === 'noYear'));
    if (!['full', 'open', 'size'].includes(page) && HOW.some(k => k in now)) for (const k of HOW) delete old[k];
    if (page === 'full' && now.number != null) delete old.level;
    if ('year' in now) delete old.noYear;
    if ('noYear' in now) delete old.year;
    delete old.near;
    delete old.heavy;
    if (page === 'open') delete now.all;                // "empty" is said of the open one, and the unopened ones are still there
    return { ...old, ...now };
  }
  /**
   * What is left in a packet by what was said: { quantity }, or { ask } where it isn't told yet: 'size' of a full one, how many are 'full', how much is in the 'open' one,
   * 'how' much at all, how many 'seeds' where nobody knows a full one, 'grams'; or 'near', 'heavy', 'weight', 'differs' and 'far', where what was said can't be taken as it is.
   * SL: js/seedlib.js, whose figures these are. size: a full packet, as it was said of one that isn't entered.
   */
  function left(v, s, SL) {
    const p = v.lot ? v.packet : { ...v.packet, size: s.size || v.packet.size || 0 }, { level, full } = s, n = s.number, part = level != null || full != null;
    if (s.near) return { ask: 'near' };
    if (s.heavy) return { ask: 'heavy' };
    if (v.lot && s.size && s.size !== p.size) return { ask: 'differs' };
    const far = quantity => (v.lot && p.size > 0 && quantity > p.size * p.packs && !s.sure ? { ask: 'far', quantity } : { quantity, ...(!v.lot && p.size > 0 ? { size: p.size } : {}) });
    if (s.grams != null) {
      if (n != null || part) return { ask: 'how' };
      if (p.unit === 'g') return far(s.grams);
      return p.rate ? far(SL.readLeft(`${s.grams} g`, p).quantity) : { ask: 'weight' };
    }
    if (n != null && part) return v.lot || p.size ? { ask: 'how' } : left(v, { ...s, number: undefined, size: n }, SL);   // "a thousand, and it’s half", of a packet nobody has entered
    if (n === 0 || (level === 0 && s.all) || (level === 0 && full == null)) return { quantity: 0 };
    if (n != null) {
      if (p.unit === 'g') return s.seeds ? { ask: 'grams' } : far(n);
      if (!Number.isInteger(n)) return { ask: 'how' };
      if (!s.seeds && p.packs > 1 && n <= p.packs) return n === p.packs ? { quantity: SL.packetsHold(p, n) } : { ask: 'open', full: n };
      return !s.seeds && n <= 3 ? { ask: 'how' } : far(n);   // "one" is one seed or one packet, and "three" soon the half of "three quarters"
    }
    if (!part && !s.all) return { ask: v.lot && p.packs > 1 ? 'full' : v.lot && !(p.size > 0) ? 'seeds' : 'how' };
    if (!(p.size > 0)) return { ask: v.lot ? 'seeds' : 'size' };
    if (p.packs > 1) {
      if (s.all) return { quantity: SL.packetsHold(p, p.packs) };
      if (full == null) return { ask: 'full' };
      if (level == null) return full >= p.packs ? far(SL.packetsHold(p, full)) : { ask: 'open' };
      return level === 1 ? { ask: 'open' } : far(SL.packetsHold(p, full + level));
    }
    return far(SL.packetsHold(p, (full ?? 0) + (level ?? (s.all ? 1 : 0))));
  }

  // ── what she says ──
  const yearWord = y => {
    const words = n => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10) - 2] + (n % 10 ? '-' + ONES[n % 10] : '')), end = y % 100, start = Math.floor(y / 100);
    return end > 9 ? `${words(start)} ${words(end)}` : start === 20 ? `two thousand${end ? ' ' + words(end) : ''}` : String(y);
  };
  const LEVEL_WORD = { 1: 'full', 0.75: 'three quarters', 0.5: 'half', 0.25: 'a quarter', 0: 'none' };
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const figure = (q, unit) => `${unit === 'g' && q < 10 ? Math.round(q * 10) / 10 : Math.round(q)}${unit === 'g' ? (q === 1 ? ' gram' : ' grams') : ''}`;
  /** Is there enough, in a word or two; nothing where it can't be told yet. r: the row as it stands once it is saved. */
  function verdict(r) {
    if (r.short == null) return '';
    if (r.short > 0) return `${figure(r.short, r.unit)} short${r.onOrder ? `, with ${figure(r.onOrder, r.unit)} on order` : ''}.`;
    return r.have >= 2 * r.toSow ? 'Plenty.' : 'Enough.';
  }
  /** One saved packet said back, or its year where that is all that was asked (dated): "Pink Button, a quarter, 2025. Plenty.", "75. 30 short." */
  function tells(v, s, r, name, dated) {
    if (dated) return own(`${s.year ? cap(yearWord(s.year)) : 'No year'}. ${verdict(r)}`.trim());
    const quantity = r.lot ? Number(r.lot.quantity) : 0, as = s.level != null && s.full == null && v.packet.packs === 1 ? LEVEL_WORD[s.level] : s.full === 1 && s.level == null && v.packet.packs === 1 ? 'full' : quantity ? figure(quantity, r.unit) : 'none';
    const parts = [name, as, s.year ? yearWord(s.year) : s.noYear ? 'no year' : ''].filter(Boolean).join(', ');
    return own(`${cap(parts)}. ${verdict(r)}`.trim());
  }
  const SAID = {
    miss: 'Sorry, I didn’t get that.', wait: 'I’ll wait. Press me to talk.', time: 'Take your time. Press me to talk.', deaf: 'I can’t hear you here. Press the pictures, and I’ll keep up.',
    undone: 'Taken back.', nothing: 'There’s nothing to take back yet.', later: 'That’s no longer the last change. Use Undo.', stop: 'We’ll stop there.', hand: 'Find that one by hand, and go on with the next.',
    none: 'Say none if it’s empty, or skip.', whose: 'If that’s the last packet, say its name.', near: 'The nearest quarter will do.', heavy: 'I can only take a weight in grams.', weight: 'I don’t know what a full one weighs.',
    grams: 'That one is kept in grams.', differs: 'The one on the list is another size. Find that one by hand.', order: 'The green key opens it.', unsaved: 'I couldn’t save that. Check the page.', okay: 'Okay.', all: 'That’s all of them.'
  };
  const LINES = {
    open: ['And the open one?', 'How full is the open one?'], size: ['How many seeds are in a full one?', 'How many seeds does a full packet hold?'], sizeg: ['How many grams are in a full one?', 'How many grams does a full packet hold?'],
    how: ['How full is it?', 'Is it full, three quarters, half, a quarter or none?'], year: ['What year?', 'What year is on the packet? You can say can’t tell.'], seeds: ['How many seeds are left?', 'How many seeds are left in it?'],
    seedsg: ['How many grams are left?', 'How many grams are left in it?'], name: ['Which packet was that?', 'Say its name once more.'], many: ['Which one?', 'Say the rest of its name, or press it.'], end: ['Do you want to see the order sheet?', 'The green key opens the order sheet.']
  };
  /** A question: { title: what stands on her card, asks, again: what she says, no, yes: the words of its keys }. */
  function question(q) {
    const g = q.row?.unit === 'g' ? 'g' : '', fixed = (page, title, no, yes) => ({ title, asks: LINES[page][0], again: LINES[page][1], no, yes });
    const spoken = (title, says, again, no, yes) => ({ title, asks: own(says), again: own(again), no, yes });
    const name = q.row && label(q.row, q.rows);
    switch (q.page) {
      case 'row': return spoken(`${name}?`, `${name}?`, `How full is ${name}? Or say another one.`, 'Undo', 'Skip');
      case 'full': return spoken(`${name}, unopened?`, `${name}, unopened?`, `How many packets of ${name} are unopened?`, 'None', 'Type a number');
      case 'open': return fixed('open', 'The open one?', 'None', 'Type a number');
      case 'size': return fixed('size' + g, g ? 'Grams in a full one?' : 'Seeds in a full one?', 'None', 'Type a number');
      case 'how': return fixed('how', 'How full is it?', 'None', 'Type a number');
      case 'seeds': return fixed('seeds' + g, g ? 'Grams left?' : 'Seeds left?', 'None', 'Type a number');
      case 'year': return q.just ? fixed('year', 'What year?', 'Can’t tell', 'Type a year')
        : spoken(`${name}, what year?`, `${name}, what year?`, `What year is on the packet of ${name}? You can say can’t tell.`, 'Can’t tell', 'Type a year');
      case 'name': return fixed('name', 'Which packet?', 'Undo', 'Skip');
      case 'maybe': return spoken(`${name}?`, `Did you say ${name}?`, `Was it ${name}? Yes, or no.`, 'No', 'Yes');
      case 'far': return spoken(`${figure(q.quantity, q.row.unit)} left?`, `That’s more than it came with. ${cap(figure(q.quantity, q.row.unit))}?`, `Shall I put down ${figure(q.quantity, q.row.unit)}? Yes, or no.`, 'No', 'Yes');
      case 'back': return spoken(`Take back ${q.last}?`, `Shall I take back ${q.last}?`, `Was ${q.last} wrong? Yes, or no.`, 'No', 'Yes');
      case 'end': return fixed('end', 'See the order sheet?', 'Not now', 'Open the order sheet');
      default: {                                       // between packets that a name fits
        if (q.of.length > 2) return fixed('many', 'Which one?', 'Undo', 'Skip');
        const { words: [a, b] } = apart(q.of), title = `${a} or ${b.replace(/^The /, 'the ')}?`;
        return spoken(title, title, title, b, a);
      }
    }
  }
  /** Before a question between packets of one variety: why it is asked. */
  function lead(q) {
    if (q.page === 'size') return own(`${q.row.name} isn’t in the planner yet.`);
    if (q.page !== 'which' || new Set(q.of.map(r => r.name)).size > 1) return null;
    const { by } = apart(q.of), n = q.of.length === 2 ? 'two' : String(q.of.length);
    return own(by === 'supplier' ? `You have ${q.of[0].name} from ${n} suppliers.` : `You have ${n} packets of ${q.of[0].name}.`);
  }
  /** The end of a count, or how it stands: { rows, counted } and SL.countShort()'s own list. day: how a date is said. */
  function sums(list, short, day) {
    const n = short.length, far = list.counted < list.rows.length ? ' so far' : '', out = [list.counted === list.rows.length ? SAID.all : own(`${list.counted} of ${list.rows.length} counted.`)];
    if (!n) return [...out, own(`Nothing is short${far}.`)];
    const first = short[0].first, soon = first ? short.filter(r => r.first && +r.first === +first).length : 0;
    return [...out, own(`${n === 1 ? 'One variety is' : `${n} varieties are`} short${far}${!soon ? '' : n === 1 ? `, for ${day(first)}` : soon === n ? `, all for ${day(first)}` : `, and ${soon} ${soon === 1 ? 'is' : 'are'} for ${day(first)}`}.`)];
  }
  /** Every sentence of hers that is the same each time, for the phone to keep: they are said with no signal, too. */
  const stock = () => [...new Set([...Object.values(SAID), ...Object.values(LINES).flat()])];

  return { hear, view, pick, joined, left, label, apart, question, lead, tells, verdict, sums, stock, shop, SAID, plain, nameOf };
});
