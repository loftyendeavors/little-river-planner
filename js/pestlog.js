/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What was looked at, sprayed, released and covered on the farm (#1551), bed by bed. Rules only: it keeps and reads; no screen.
 *
 * Kept in the water and feed book (plan.lrfNext.waterFeed.pests), which every version of the planner carries whole, so a page still
 * on an older version cannot drop it from a saved file.
 *   log."<id>"   one thing done on one day, in one or more places: { kind, day, places: [{ gardenId, bedIds }], by, note, at }
 *                No beds named: the whole garden. Beside that, by its kind:
 *     look       code (the problem, by js/cropguide.js or a name typed), level, end, photos, again: the day to look again;
 *                or none: true. A look that found nothing is kept, because a quiet week and a week nobody looked must be told apart.
 *                With a code beside it, only that problem was looked for, and nothing is said of the others
 *     spray      product, name, epa, start and end ('08:55'), why (a problem's code or name), find (the look it answers), mixed and
 *                used ({ n, unit }), how, rei (hours to stay out) and phi (days to picking) as they stood that day: a label
 *                corrected later never changes an old record. A figure not entered is null, and is never guessed
 *     release    product, name, form (sachets or loose), count, came (alive or weak), why, find, weeks to the next (null: none),
 *                lead: days ahead it is ordered, ordered: the day the next was ordered
 *     cover      a row cover laid over the beds: why, the insect it keeps out
 *     gone       the day an entry was taken out. It stays, so that a phone that was offline cannot bring the entry back
 *   products."<id>"   what the farm uses, with the figures read off its own label: { name, kind, epa, rei, phi, off, at }
 * Two phones on one farm: js/merge.js takes each entry and each product whole, from the later time. A note written on one phone never
 * puts back the hours or days the other put right.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
  if (!A) throw Error('pestlog needs js/advicelog.js loaded first.');

  const KINDS = ['look', 'spray', 'release', 'cover'];
  const LEVELS = ['few', 'many', 'all'];
  const ENDS = ['north', 'middle', 'south'];
  const FORMS = ['sachets', 'loose'];
  const CAME = ['alive', 'weak'];
  const MAX_PHOTOS = 3;
  const HOUR = 3600000;

  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const given = x => x !== undefined && x !== null && x !== '';
  const text = x => (given(x) ? String(x).trim() : '');
  const mapOf = x => (isObj(x) ? x : {});
  const pestsOf = book => mapOf(mapOf(book).pests);
  /** A record with nothing kept under a key that was left empty. */
  const bare = row => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined && value !== ''));

  function need(raw, what) {
    const value = text(raw);
    if (!value) throw Error(`Choose ${what}.`);
    return value;
  }
  function word(raw, list, what) {
    if (!list.includes(raw)) throw Error(`Choose ${what}: ${list.join(', ')}.`);
    return raw;
  }
  const wordOr = (raw, list, what) => (given(raw) ? word(raw, list, what) : undefined);
  function number(raw, what, lo, hi, whole) {
    const n = typeof raw === 'string' ? Number(raw.trim() || NaN) : raw;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < lo || n > hi || (whole && !Number.isInteger(n))) throw Error(`Enter ${what} from ${lo} to ${hi}${whole ? ', a whole number' : ''}.`);
    return n;
  }
  /** A figure that may not be known: null, never a guess. */
  const figure = (raw, ...rest) => (given(raw) ? number(raw, ...rest) : null);
  function dayOf(raw, what) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(raw)), at = m && new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
    if (!m || at.getUTCMonth() !== m[2] - 1 || at.getUTCDate() !== +m[3]) throw Error(`Enter ${what} as a day.`);
    return m[0];
  }
  function clock(raw, what) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text(raw));
    if (!m) throw Error(`Enter ${what} as a time.`);
    return m[0];
  }
  /** So many days on, or '' from a day that does not read. */
  function plus(day, n) {
    const ms = Date.parse(`${day}T12:00:00Z`) + n * 24 * HOUR;
    return Number.isFinite(new Date(ms).getTime()) ? new Date(ms).toISOString().slice(0, 10) : '';
  }
  /** A day and a time on the farm's own clock, as an instant. The clock change is the device's to know. */
  function instant(day, time) {
    const [y, m, d] = String(day).split('-').map(Number), [h, min] = String(time).split(':').map(Number);
    return new Date(y, m - 1, d, h, min).getTime();
  }

  // ── writing ──
  function placesOf(raw) {
    const out = new Map();
    for (const place of Array.isArray(raw) ? raw : []) {
      const gardenId = need(place && place.gardenId, 'the place');
      const ids = [...new Set((Array.isArray(place.bedIds) ? place.bedIds : []).map(text).filter(Boolean))];
      const had = out.get(gardenId);
      // a garden named once whole is whole, whatever beds of it are named beside it
      out.set(gardenId, { gardenId, bedIds: had ? (had.bedIds.length && ids.length ? [...new Set([...had.bedIds, ...ids])] : []) : ids });
    }
    if (!out.size) throw Error('Choose where.');
    return [...out.values()];
  }
  function amount(raw, what) {
    if (!isObj(raw) || !given(raw.n)) return undefined;
    return { n: number(raw.n, what, 0, 100000), unit: need(raw.unit, `the unit of ${what}`) };
  }
  const PARTS = {
    look(f, day) {
      if (f.none) return { none: true, code: text(f.code) };
      const photos = [...new Set((Array.isArray(f.photos) ? f.photos : []).map(text).filter(Boolean))];
      if (photos.length > MAX_PHOTOS) throw Error(`Choose up to ${MAX_PHOTOS} photos.`);
      const again = given(f.again) ? dayOf(f.again, 'the day to look again') : undefined;
      if (again && again <= day) throw Error('Enter a day to look again that comes after the look.');
      return { code: need(f.code, 'what was seen'), level: wordOr(f.level, LEVELS, 'how many'), end: wordOr(f.end, ENDS, 'which end'), photos: photos.length ? photos : undefined, again };
    },
    spray(f) {
      return { product: need(f.product, 'what was sprayed'), name: need(f.name, 'what was sprayed'), epa: text(f.epa),
        start: clock(f.start, 'when the spray began'), end: clock(f.end, 'when the spray ended'), why: text(f.why), find: text(f.find),
        mixed: amount(f.mixed, 'how much was mixed'), used: amount(f.used, 'how much of the product was used'), how: text(f.how),
        rei: figure(f.rei, 'the hours to stay out', 0, 720), phi: figure(f.phi, 'the days to picking', 0, 365, true) };
    },
    release(f) {
      const weeks = figure(f.weeks, 'the weeks to the next one', 1, 26, true);
      return { product: need(f.product, 'what was released'), name: need(f.name, 'what was released'), form: word(f.form, FORMS, 'how they came'),
        count: figure(f.count, 'how many', 1, 10000000, true), came: wordOr(f.came, CAME, 'whether they came alive'), why: text(f.why), find: text(f.find),
        weeks, lead: weeks === null ? undefined : figure(f.lead, 'the days to order ahead', 0, 90, true), ordered: given(f.ordered) ? dayOf(f.ordered, 'the day it was ordered') : undefined };
    },
    cover: f => ({ why: text(f.why) })
  };
  const put = (book, part, id, row, at) => {
    const pests = pestsOf(book), was = mapOf(pests[part]);
    return { ...mapOf(book), pests: { ...pests, [part]: { ...was, [id]: { ...row, at: A.stampAfter(was[id], at) } } } };
  };
  /** The book with one entry written, or written again under the id it has. */
  function save(book, fields) {
    const id = need(fields.id, 'an id'), kind = word(fields.kind, KINDS, 'what was done'), day = dayOf(fields.day, 'the day');
    const had = mapOf(pestsOf(book).log)[id];
    if (had && had.kind !== kind) throw Error('Choose a new id: this one is another kind of entry.');
    return put(book, 'log', id, bare({ kind, day, places: placesOf(fields.places), by: text(fields.by), note: text(fields.note), ...PARTS[kind](fields, day) }), fields.at);
  }
  function rowOf(book, id) {
    const row = mapOf(pestsOf(book).log)[id];
    if (!isObj(row)) throw Error('Choose an entry that is there.');
    return row;
  }
  function remove(book, id, day, at) {
    return put(book, 'log', id, { ...rowOf(book, id), gone: dayOf(day, 'the day') }, at);
  }
  /** The next one of a release is ordered; day null takes that back. */
  function order(book, id, day, at) {
    const row = rowOf(book, id);
    if (row.kind !== 'release' || !row.weeks) throw Error('Choose a release that has a next one.');
    return put(book, 'log', id, bare({ ...row, ordered: given(day) ? dayOf(day, 'the day it was ordered') : undefined }), at);
  }
  /** A product the farm uses, with the figures of its own label. off: no longer offered. */
  function product(book, fields) {
    const kind = word(fields.kind, ['spray', 'release'], 'a spray or a release'), spray = kind === 'spray';
    return put(book, 'products', need(fields.id, 'an id'), bare({ name: need(fields.name, 'a name'), kind, epa: spray ? text(fields.epa) : undefined,
      rei: spray ? figure(fields.rei, 'the hours to stay out', 0, 720) : undefined, phi: spray ? figure(fields.phi, 'the days to picking', 0, 365, true) : undefined,
      off: fields.off ? true : undefined }), fields.at);
  }

  // ── reading ──
  const ofKind = (book, kind) => entries(book).filter(x => x.kind === kind);
  /** A figure of a label as it was saved, or null where there is none or it does not read: what can't be read holds, as what was never entered does. */
  const known = (x, hi) => (typeof x === 'number' && x >= 0 && x <= hi ? x : null);
  const products = book => Object.entries(mapOf(pestsOf(book).products)).filter(([, row]) => isObj(row)).map(([id, row]) => ({ id, ...row }));
  /** Every entry that stands, the newest day first and the last written first within a day. One whose places do not read has none, and is still told. */
  function entries(book) {
    return Object.entries(mapOf(pestsOf(book).log)).filter(([, row]) => isObj(row) && KINDS.includes(row.kind) && !row.gone)
      .map(([id, row]) => ({ id, ...row, places: (Array.isArray(row.places) ? row.places : []).filter(isObj).map(p => ({ ...p, bedIds: Array.isArray(p.bedIds) ? p.bedIds : [] })) })).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : String(b.at).localeCompare(String(a.at))));
  }
  /** Whether an entry covers a bed, or with no bed named, any of the garden. */
  function covers(row, gardenId, bedId) {
    return row.places.some(p => p.gardenId === gardenId && (!bedId || !p.bedIds.length || p.bedIds.includes(bedId)));
  }
  /** A spray's own hours: when it ended, and until when nobody goes in (null: its label was not entered). One that ends before it begins ran past midnight. */
  function hours(row) {
    const last = row.end < row.start ? plus(row.day, 1) : row.day, ended = instant(last, row.end), until = ended + (known(row.rei, 720) ?? NaN) * HOUR;
    return { last, ended, until: Number.isFinite(until) ? until : null };
  }
  /** The sprays nobody may go in after yet, the longest first: { id, row, until }. until null: its hours were never entered, which stands until they are. */
  function keepOut(book, now) {
    return ofKind(book, 'spray').map(row => ({ id: row.id, row, until: hours(row).until })).filter(x => x.until === null || x.until > now)
      .sort((a, b) => (b.until ?? Infinity) - (a.until ?? Infinity));
  }
  /** How one spray holds its beds on an instant, or null once it is over: { from: the first day of picking or '', until: the end of its hours or 0, unknown }. */
  function holding(row, now) {
    const { last, until } = hours(row), from = plus(last, (known(row.phi, 365) ?? NaN) + 1), days = from ? row.phi : null;
    const out = { from: days > 0 && from > localDay(now) ? from : '', until: until !== null && until > now ? until : 0, unknown: until === null || days === null };
    return out.from || out.until || out.unknown ? out : null;
  }
  /** The sprays that still keep people out of a bed or its crop from being picked. */
  const holds = (book, now) => ofKind(book, 'spray').filter(row => holding(row, now));
  /**
   * What a bed's sprays say of picking it, or null when nothing holds: { from, until, unknown, rows }.
   *   from      the first day it can be picked. A label's days are counted whole: one day from a spray on Sunday is Tuesday, since Monday
   *             morning is not yet a day after. No days: no wait
   *   until     the instant the hours to stay out end, where they still run: nobody picks a bed they may not go into
   *   unknown   a figure of the label was never entered
   */
  function picking(book, gardenId, bedId, now) {
    const out = { from: null, until: null, unknown: false, rows: [] };
    for (const row of ofKind(book, 'spray')) {
      if (!covers(row, gardenId, bedId)) continue;
      const got = holding(row, now);
      if (!got) continue;
      out.rows.push(row);
      if (got.from > (out.from || '')) out.from = got.from;
      if (got.until > (out.until || 0)) out.until = got.until;
      if (got.unknown) out.unknown = true;
    }
    return out.rows.length ? out : null;
  }
  function localDay(ms) {
    const d = new Date(ms), two = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  }
  /** The beds a place stands for: its own, or for a whole garden each of its beds and '' for the garden itself. */
  const partsOf = (place, beds) => (place.bedIds.length ? place.bedIds : ['', ...((beds && beds(place.gardenId)) || [])]);
  /**
   * The next release of each thing in each place, the soonest first: { gardenId, bedIds, product, name, form, count, due, orderBy, ordered, id }.
   * Only the last one of a thing in a place has a next: hanging it again is the answer to the one before. Sachets and loose ones are two
   * things: loose ones let go on an outbreak do not refill the sachets.
   * @param {(gardenId: string, bedIds: string[], day: string) => boolean} [grows]  whether a crop still stands there on the day; without one, none is due
   * @param {(gardenId: string) => string[]} [beds]  a garden's beds, so that one hung whole is answered bed by bed
   */
  function nextReleases(book, grows, beds) {
    const out = [], seen = new Set();
    for (const row of ofKind(book, 'release')) for (const place of row.places) {
      const key = `${row.product}|${row.form}|${place.gardenId}|`, parts = partsOf(place, beds), left = seen.has(key) ? [] : parts.filter(id => !seen.has(key + id));
      const whole = !place.bedIds.length && left.length === parts.length, bedIds = whole ? [] : left.filter(Boolean);
      for (const id of left) seen.add(key + id);
      if (!row.weeks || (!whole && !bedIds.length)) continue;
      const due = plus(row.day, row.weeks * 7);
      if (!due || (grows && !grows(place.gardenId, bedIds, due))) continue;
      out.push({ gardenId: place.gardenId, bedIds, product: row.product, name: row.name, form: row.form, count: row.count ?? null, due, orderBy: plus(due, -(row.lead || 0)), ordered: row.ordered || null, id: row.id });
    }
    return out.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  }
  /**
   * The finds to look at again, the soonest first. Later looks at the same place answer one, together where they took a bed each: at the
   * same problem, or that found nothing. One that looked for another problem and did not find it is no answer.
   * @param {(gardenId: string) => string[]} [beds]  a garden's beds, as for nextReleases
   */
  function looksAgain(book, beds) {
    const looks = ofKind(book, 'look');
    const after = (x, row) => x.id !== row.id && (x.day > row.day || (x.day === row.day && Date.parse(x.at) > Date.parse(row.at))) && (x.none ? !x.code || x.code === row.code : x.code === row.code);
    const answered = row => {
      const later = looks.filter(x => after(x, row)), wholly = p => later.some(x => x.places.some(q => q.gardenId === p.gardenId && !q.bedIds.length));
      return row.places.length > 0 && row.places.every(p => wholly(p) || (ids => ids.length > 0 && ids.every(id => later.some(x => covers(x, p.gardenId, id))))(partsOf(p, beds).filter(Boolean)));
    };
    return looks.filter(row => row.again && !answered(row))
      .sort((a, b) => (a.again < b.again ? -1 : a.again > b.again ? 1 : 0));
  }
  /** The photos the looks name, one taken out included: it can be brought back. */
  function photoIds(book) {
    return new Set(Object.values(mapOf(pestsOf(book).log)).flatMap(row => (isObj(row) && Array.isArray(row.photos) ? row.photos : [])).map(text).filter(Boolean));
  }

  const API = { KINDS, LEVELS, ENDS, FORMS, CAME, MAX_PHOTOS, save, remove, order, product, products, entries, covers, hours, keepOut, holds, picking, nextReleases, looksAgain, photoIds, plus };
  if (node) module.exports = API;
  root.LRFPestLog = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
