/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the sentence typed to Scout at the foot of the crop card (#1123).
 *
 * A pure reader: words in, one named change to this planting out, or null. No DOM, no engine, usable from Node. It never
 * guesses: the whole sentence must be one it knows, so anything with a word it does not read goes to Scout's bar as typed.
 */
(function (root) {
  'use strict';
  const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, couple: 2 };
  const N = '(\\d+(?:\\.\\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|couple)(?: of)?';
  const INCH = '(?:in|inch|inches)';
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const FILLER = /\b(?:please|can you|could you|scout|lets|let us|just|it|this|that|them|the)\b/g;

  const plain = text => String(text).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9.]+/g, ' ').replace(/\.(?!\d)/g, ' ').trim();
  const number = word => (Object.prototype.hasOwnProperty.call(NUMBERS, word) ? NUMBERS[word] : +word);
  const whole = (words, pattern) => words.match(new RegExp('^(?:' + pattern + ')$'));

  /** "a week later", "push back 3 days", "bring forward two weeks". */
  function shift(words) {
    let m = whole(words, `(?:(?:move|push|delay|hold|bring|pull|shift|plant|sow|put)(?: (?:back|off|out|forward|up))? (?:by )?)?${N} (day|week)s? (later|earlier|sooner|back|forward|after|before)`);
    if (m) {
      const early = /earlier|sooner|before|forward/.test(m[3]) || (/^(?:bring|pull)\b/.test(words) && m[3] !== 'later' && m[3] !== 'back');
      return { type: 'shift', days: number(m[1]) * (m[2] === 'week' ? 7 : 1) * (early ? -1 : 1) };
    }
    m = whole(words, `(push(?: back| off| out)?|delay|hold(?: off| back)?|bring forward|pull forward) (?:by )?${N} (day|week)s?`);
    if (!m) return null;
    return { type: 'shift', days: number(m[2]) * (m[3] === 'week' ? 7 : 1) * (/forward/.test(m[1]) ? -1 : 1) };
  }

  /** "plant May 20", "June 3rd". */
  function date(words) {
    const m = whole(words, `(?:(?:move|plant|sow|set|put|transplant)(?: out| in)? )?(?:to |on )?${MONTH} (\\d{1,2})(?:st|nd|rd|th)?`);
    if (!m) return null;
    const month = MONTHS.indexOf(m[1].slice(0, 3)), dayOf = +m[2];
    return dayOf >= 1 && dayOf <= 31 ? { type: 'date', month, day: dayOf } : null;
  }

  function harvest(words) {
    const m = whole(words, `(?:pick|harvest)(?:ed|ing)?(?: for)? ${N} (day|week)s?`);
    return m ? { type: 'harvestDays', days: Math.round(number(m[1]) * (m[2] === 'week' ? 7 : 1)) } : null;
  }

  /** "drip 3 in from rows", "3 drip lines". */
  function drip(words) {
    let m = whole(words, `(?:move )?(?:drip|tape)(?: lines?)? ${N} ${INCH}(?: (?:from|off)(?: each| its)? rows?)?`);
    if (m) return { type: 'dripOff', inches: number(m[1]) };
    m = whole(words, `(?:use |add |run )?${N} (?:drip lines?|drips?|tape lines?|tapes?|lines? of (?:drip|tape)|lines?)`);
    if (!m) return null;
    const count = number(m[1]);
    return Number.isInteger(count) && count >= 1 && count <= 6 ? { type: 'dripCount', count } : null;
  }

  function spacing(words) {
    let m = whole(words, `(?:set )?(?:rows?|row spacing|between rows)(?: spacing)? (?:to )?${N} ${INCH}(?: apart)?`) || whole(words, `${N} ${INCH} between rows`);
    if (m) return { type: 'rowSpacing', inches: number(m[1]) };
    m = whole(words, `(?:set )?(?:plants? |spacing )?${N} ${INCH} (?:apart(?: in (?:a )?row)?|in (?:a )?row)`) || whole(words, `(?:set )?in row(?: spacing)? (?:to )?${N} ${INCH}`);
    return m ? { type: 'inRow', inches: number(m[1]) } : null;
  }

  function room(words) {
    if (whole(words, '(?:use )?half(?: of)?(?: a)?(?: bed)?')) return { type: 'length', half: true };
    if (whole(words, '(?:use )?(?:whole|full|all)(?: of)? bed')) return { type: 'length', whole: true };
    let m = whole(words, `(?:use |make )?${N} (?:ft|feet|foot)(?: long)?`);
    if (m) return { type: 'length', feet: number(m[1]) };
    m = whole(words, `(?:use |plant |make )?${N} rows?`);
    if (!m) return null;
    const rows = number(m[1]);
    return Number.isInteger(rows) && rows >= 1 && rows <= 24 ? { type: 'rows', rows } : null;
  }

  /** A variety of this crop named whole, or by a first word of four letters or more that only one of them has. */
  function variety(words, list) {
    const m = whole(words, '(?:(?:change|switch|use|make|grow|plant|sow)(?: to)? )?(.+)');
    if (!m) return null;
    const bare = name => plain(name).replace(/ f1$/, ''), said = m[1].replace(/ f1$/, '');
    const exact = list.find(v => bare(v.name) === said);
    if (exact) return { type: 'variety', id: exact.id, name: exact.name };
    const first = list.filter(v => bare(v.name).split(' ')[0] === said && said.length > 3);
    return first.length === 1 ? { type: 'variety', id: first[0].id, name: first[0].name } : null;
  }

  /** What one sentence asks of this planting; null where it is not one this reads. `varieties`: [{ id, name }] of its crop. */
  function read(text, { varieties = [] } = {}) {
    const said = plain(text);
    if (/^(?:why|how come)\b/.test(said)) return { type: 'why' };
    const words = said.replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
    if (!words) return null;
    return shift(words) || date(words) || harvest(words) || drip(words) || spacing(words) || room(words) || variety(words, varieties);
  }

  const api = { read };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFCardSay = api;
})(typeof self !== 'undefined' ? self : globalThis);
