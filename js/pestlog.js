/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What was looked at, sprayed and released on the farm (#1551), bed by bed. Rules only: it keeps and reads; no screen.
 *
 * Kept in the water and feed book (plan.lrfNext.waterFeed.pests), which every version of the planner carries whole, so a page still
 * on an older version cannot drop it from a saved file.
 *   log."<id>"   one thing done on one day, in one or more places: { kind, day, places: [{ gardenId, bedIds }], by, note, at }
 *                No beds named: the whole garden. Beside that, by its kind:
 *     look       code (the problem, by js/cropguide.js or a name typed), level, end, photos, again: the day to look again;
 *                or none: true. A look that found nothing is kept, because a quiet week and a week nobody looked must be told apart
 *     spray      product, name, epa, start and end ('08:55'), why (a problem's code or name), find (the look it answers), mixed and
 *                used ({ n, unit }), how, rei (hours to stay out) and phi (days to picking) as they stood that day: a label
 *                corrected later never changes an old record. A figure not entered is null, and is never guessed
 *     release    product, name, form (sachets or loose), count, came (alive or weak), why, find, weeks to the next (null: none),
 *                lead: days ahead it is ordered, ordered: the day the next was ordered
 *     gone       the day an entry was taken out. It stays, so that a phone that was offline cannot bring the entry back
 *   products."<id>"   what the farm uses, with the figures read off its own label: { name, kind, epa, rei, phi, off, at }
 * Two phones on one farm: js/merge.js takes each entry and each product whole, from the later time.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
  if (!A) throw Error('pestlog needs js/advicelog.js loaded first.');

  const KINDS = ['look', 'spray', 'release'];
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
    return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : '';
  }
  /** A day and a time on the farm's own clock, as an instant. The clock change is the device's to know. */
  function instant(day, time) {
    const [y, m, d] = day.split('-').map(Number), [h, min] = time.split(':').map(Number);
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
      if (f.none) return { none: true };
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
    }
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
  const products = book => Object.entries(mapOf(pestsOf(book).products)).filter(([, row]) => isObj(row)).map(([id, row]) => ({ id, ...row }));
  /** Every entry that stands, the newest day first and the last written first within a day. */
  function entries(book) {
    return Object.entries(mapOf(pestsOf(book).log)).filter(([, row]) => isObj(row) && KINDS.includes(row.kind) && !row.gone && Array.isArray(row.places))
      .map(([id, row]) => ({ id, ...row, places: row.places.filter(isObj).map(p => ({ ...p, bedIds: Array.isArray(p.bedIds) ? p.bedIds : [] })) })).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : String(b.at).localeCompare(String(a.at))));
  }
  /** Whether an entry covers a bed, or with no bed named, any of the garden. */
  function covers(row, gardenId, bedId) {
    return row.places.some(p => p.gardenId === gardenId && (!bedId || !p.bedIds.length || p.bedIds.includes(bedId)));
  }
  /** A spray's own hours: when it ended, and until when nobody goes in (null: its label was not entered). One that ends before it begins ran past midnight. */
  function hours(row) {
    const last = row.end < row.start ? plus(row.day, 1) : row.day, ended = instant(last, String(row.end)), until = ended + (row.rei ?? NaN) * HOUR;
    return { last, ended, until: Number.isFinite(until) ? until : null };
  }
  /** The sprays nobody may go in after yet, the longest first: { id, row, until }. until null: its hours were never entered, which stands until they are. */
  function keepOut(book, now) {
    return ofKind(book, 'spray').map(row => ({ id: row.id, row, until: hours(row).until })).filter(x => x.until === null || x.until > now)
      .sort((a, b) => (b.until ?? Infinity) - (a.until ?? Infinity));
  }
  /**
   * What a bed's sprays say of picking it, or null when nothing holds: { from, until, unknown, rows }.
   *   from      the first day it can be picked. A label's days are counted whole: one day from a spray on Sunday is Tuesday, since Monday
   *             morning is not yet a day after. No days: no wait
   *   until     the instant the hours to stay out end, where they still run: nobody picks a bed they may not go into
   *   unknown   a figure of the label was never entered
   */
  function picking(book, gardenId, bedId, now) {
    const today = localDay(now), out = { from: null, until: null, unknown: false, rows: [] };
    for (const row of ofKind(book, 'spray')) {
      if (!covers(row, gardenId, bedId)) continue;
      const { last, until } = hours(row), days = row.phi ?? null, from = days ? plus(last, days + 1) : null;
      const holds = [from !== null && from > today, until !== null && until > now, until === null || days === null];
      if (!holds.some(Boolean)) continue;
      out.rows.push(row);
      if (holds[0] && (!out.from || from > out.from)) out.from = from;
      if (holds[1] && until > (out.until || 0)) out.until = until;
      if (holds[2]) out.unknown = true;
    }
    return out.rows.length ? out : null;
  }
  function localDay(ms) {
    const d = new Date(ms), two = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  }
  /**
   * The next release of each thing in each place, the soonest first: { gardenId, bedIds, product, name, form, count, due, orderBy, ordered, id }.
   * Only the last one of a thing in a place has a next: hanging it again is the answer to the one before.
   * @param {(gardenId: string, bedIds: string[], day: string) => boolean} [grows]  whether a crop still stands there on the day; without one, none is due
   */
  function nextReleases(book, grows) {
    const out = [], seen = new Set();
    for (const row of ofKind(book, 'release')) for (const place of row.places) {
      const parts = place.bedIds.length ? place.bedIds : [''];
      const bedIds = parts.filter(id => !seen.has(`${row.product}|${place.gardenId}|${id}`) && !seen.has(`${row.product}|${place.gardenId}|`));
      if (!bedIds.length) continue;
      for (const id of bedIds) seen.add(`${row.product}|${place.gardenId}|${id}`);
      if (!row.weeks) continue;
      const due = plus(row.day, row.weeks * 7), beds = bedIds.filter(Boolean);
      if (!due || (grows && !grows(place.gardenId, beds, due))) continue;
      out.push({ gardenId: place.gardenId, bedIds: beds, product: row.product, name: row.name, form: row.form, count: row.count ?? null, due, orderBy: plus(due, -(row.lead || 0)), ordered: row.ordered || null, id: row.id });
    }
    return out.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  }
  /** The finds to look at again, the soonest first. A later look at the same place answers one: at the same problem, or one that found nothing. */
  function looksAgain(book) {
    const looks = ofKind(book, 'look');
    return looks.filter(row => row.again && !looks.some(x => x.id !== row.id && (x.day > row.day || (x.day === row.day && Date.parse(x.at) > Date.parse(row.at))) && (x.none || x.code === row.code)
      && row.places.every(p => (p.bedIds.length ? p.bedIds : ['']).every(id => x.places.some(q => q.gardenId === p.gardenId && (!q.bedIds.length || (id && q.bedIds.includes(id))))))))
      .sort((a, b) => (a.again < b.again ? -1 : a.again > b.again ? 1 : 0));
  }
  /** The photos the looks name, one taken out included: it can be brought back. */
  function photoIds(book) {
    return new Set(Object.values(mapOf(pestsOf(book).log)).flatMap(row => (isObj(row) && Array.isArray(row.photos) ? row.photos : [])).map(text).filter(Boolean));
  }

  const API = { KINDS, LEVELS, ENDS, FORMS, CAME, MAX_PHOTOS, save, remove, order, product, products, entries, covers, hours, keepOut, picking, nextReleases, looksAgain, photoIds, plus };
  if (node) module.exports = API;
  root.LRFPestLog = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
