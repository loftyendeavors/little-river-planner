/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A picking said to Scout (#1256): what a sentence means where she asked how much was picked, and what she says about it. Only words.
 * js/scoutpick.js asks and saves.
 *   - an amount counts only when every word of the sentence is used: a number, the unit the crop is sold by, its name, a day, or a word that says
 *     nothing. "All but three" and "22 of the 30" are not amounts, and she asks again
 *   - a crop is asked for in the one unit it is sold by, and another unit is not worked over into it
 *   - she says how much, of what and from where, and never for whom
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./forecast.js') : root.LRFForecast, node ? () => require('./counttalk.js') : () => root.LRFCountTalk, node ? require('./scoutwords.js') : root.LRFScoutWords);
  if (node) module.exports = api;
  else root.LRFPickTalk = api;
})(typeof self !== 'undefined' ? self : this, function (F, Count, Words) {
  'use strict';
  // a weighed unit as it is said: the screen has it short
  const SPOKEN = { lb: ['pound', 'pounds'], oz: ['ounce', 'ounces'], kg: ['kilo', 'kilos'], g: ['gram', 'grams'], bu: ['bushel', 'bushels'] };
  const ALSO = { lb: ['lb', 'lbs'], oz: ['oz'], kg: ['kg', 'kilogram', 'kilograms'], g: ['g'], bu: ['bu'], each: ['each', 'piece', 'pieces'] };
  const words = x => SPOKEN[x.unit] || [F.unitWord(1, x.unit, x.group), F.unitWord(2, x.unit, x.group)];
  const figure = n => Math.round(n * 100) / 100, say = n => figure(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const crop = x => Words.crop(x.name), single = name => name.replace(/ies$/, 'y').replace(/(o|ch|sh)es$/, '$1').replace(/s$/, '');
  /** "22 pounds of tomatoes"; "12 melons" where they are sold singly. more: "22 more pounds of tomatoes". */
  function lot(x, n, more) {
    const [one, many] = words(x), unit = n === 1 ? one : many;
    return [say(n), more ? 'more' : '', unit, unit ? `of ${crop(x)}` : n === 1 ? single(crop(x)) : crop(x)].filter(Boolean).join(' ');
  }

  const PART = { half: 0.5, quarter: 0.25, quarters: 0.25, fourth: 0.25, fourths: 0.25 };
  const DAYS = /\b(?:(?:the )?day before yesterday|yesterday|today|tomorrow|(?:on )?(?:this )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/g;
  const PLAIN = new Set('yes yeah yep yup no well okay so we i got picked pulled cut dug have ive weve had it was thats its about around just only of them the in total altogether morning afternoon evening this'.split(' '));
  /**
   * An amount in words: { n, rest }, `rest` the words that are no part of it; or null where there is none, or more than one. "12.5", "12 and a half
   * pounds", "a pound and a half", "three quarters of a pound".
   */
  function amountIn(list, unit) {
    let n = null, rest = [];
    const isUnit = w => unit.has(w), part = i => {                  // a share of one from i on: [its value, the words it took]
      let at = i, times = 1;
      if (list[at] === 'a' || list[at] === 'one') at++;
      else if (list[at] === 'three') [times, at] = [3, at + 1];
      return PART[list[at]] && (times === 1 || /^(?:quarter|fourth)s$/.test(list[at])) ? [times * PART[list[at]], at + 1 - i] : null;
    };
    for (let i = 0; i < list.length;) {
      const alone = part(i), whole = /^\d+(?:\.\d+)?$/.test(list[i]) ? Number(list[i]) : (list[i] === 'a' || list[i] === 'an') && isUnit(list[i + 1]) ? 1 : null;
      if (!alone && whole === null) {
        rest.push(list[i++]);
        continue;
      }
      if (n !== null) return null;
      if (alone) {
        n = alone[0];
        i += alone[1];
        if (list[i] === 'of') i++;
        if (list[i] === 'a' || list[i] === 'an') i++;
        if (!isUnit(list[i++])) return null;                       // "half of it" is half of something else
        continue;
      }
      n = whole;
      i++;
      if (isUnit(list[i])) i++;
      const more = list[i] === 'and' ? part(i + 1) : null;
      if (more) {
        n += more[0];
        i += 1 + more[1];
        if (isUnit(list[i])) i++;
      }
    }
    return n === null ? null : { n, rest };
  }
  /**
   * A sentence where she asked how much of x was picked: { count, date, yes }, { all, date, yes } for all that is asked for, { none } or null.
   * x: { name, unit, group, need }, need: what is still asked for. dayOf(words): the day in them as "2027-06-14", '' for none, or 'invalid' (js/riveractions.js, dateOf).
   */
  function hear(text, x, dayOf) {
    const t = Count().plain(text).replace(/,/g, ' ').replace(/ +/g, ' ').trim().replace(/^(?:(?:hey|scout|um+|uh+|oh) )+/, '').replace(/(?: (?:please|scout|thanks|thank you))+$/, '');
    if (!t || /(?:^|\s)[-−–]\s*\d/.test(text)) return null;
    const days = t.match(DAYS) || [], date = days.length ? dayOf(days[0]) : '';
    if (days.length > 1 || date === 'invalid') return null;
    const unit = new Set([...words(x), ...(ALSO[x.unit] || [])].filter(Boolean)), names = new Set(crop(x).toLowerCase().split(/[^a-z]+/).flatMap(w => [w, w.replace(/s$/, ''), w.replace(/es$/, '')]));
    const list = t.replace(DAYS, ' ').split(' ').filter(Boolean), nothing = w => PLAIN.has(w) || names.has(w), yes = /^(?:yes|yeah|yep|yup)$/.test(list[0]) ? { yes: true } : {};
    if (list.some(w => /^(?:none|nothing)$/.test(w))) return list.every(w => /^(?:none|nothing|yet)$/.test(w) || nothing(w)) ? { none: true } : null;
    const got = amountIn(list, unit);
    // "all 20 pounds" holds only where 20 is all of it
    if (got) return got.n === 0 ? { none: true } : got.rest.every(w => nothing(w) || (w === 'all' && got.n === x.need)) && (!F.counted(x.unit) || Number.isInteger(got.n)) ? { count: figure(got.n), date, ...yes } : null;
    return list.includes('all') && list.every(w => w === 'all' || unit.has(w) || nothing(w)) ? { all: true, date, ...yes } : null;
  }

  // ── what she says: whole sentences for the ear, and beside each what stands on her card ──
  /** by: the day it is needed by, as it is said: "today", "tomorrow", "Friday". */
  const lead = (x, by) => `You need ${lot(x, x.need, x.have > 0)} ${by === 'today' ? 'today' : `by ${by}`}.`;
  const ask = x => (words(x)[1] ? `How many ${words(x)[1]} did you pick?` : 'How many did you pick?');
  const title = x => (words(x)[1] ? `How many ${words(x)[1]}?` : 'How many?');
  /** when: "yesterday", "on Sunday, June 13", or '' for today. */
  const back = (x, n, garden, when) => `${lot(x, n)}, picked ${when ? when + ' ' : ''}in ${garden}. Is that right?`;
  const saved = (x, n, left, when) => {
    const [one, many] = words(x), unit = n === 1 ? one : many;
    return `Got it, ${say(n)}${unit ? ` ${unit}` : ''}${when ? ` ${when}` : ''}.${left > 0 ? ` That leaves ${say(left)} to go.` : ''}`;
  };
  return { hear, lead, ask, title, back, saved };
});
