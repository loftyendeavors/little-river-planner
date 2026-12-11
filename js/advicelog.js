/* The season's record of advice (#317): for each house and each week, what the planner advised, what was done and what the
 * readings showed after. Rules only; the list is drawn by js/waterview.js.
 *
 * The record is kept in the water and feed book (plan.lrfNext.waterFeed.weeks), so it travels with the plan, its backups and the
 * cloud, and is hidden with the rest of Water and feed when that part is off (js/features.js). One record per house (garden) per
 * week, keyed "<gardenId>|<ISO week>" ("g-house-a|2027-W22"). Inside it each day keeps, apart from one another so that two
 * devices that each wrote a part of one day both keep theirs (js/merge.js joins a week key by key):
 *   advised  the watering suggestion as it was given: minutes and the kind of day (bright, mixed, dull)       taken whole
 *   ran      the minutes that were run                                                                           taken whole
 *   after    what the probe showed after: right (back to its full line), short, over, or unread              taken whole
 *   links    each of the four links of the house that said something that day: its status word               each taken whole
 * Nothing here carries a yield or a price: no figure is attached to any advice until a season of readings backs it (owner,
 * Dec 10, 2026). The daily suggestion (#316) and the four links (#315) write here; this file only keeps and reads.
 */
(function (root) {
  'use strict';
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const LIGHT = ['bright', 'mixed', 'dull'];
  const VERDICT = ['right', 'short', 'over', 'unread'];
  /** The four links of a house (#315), in their order, by the key the record keeps and the name the grower reads. */
  const LINKS = [
    { key: 'disease', name: 'Disease weather' },
    { key: 'roots', name: 'Roots against air' },
    { key: 'salt', name: 'Salt against feed and drain' },
    { key: 'light', name: 'Water against light' }
  ];
  /** A link's word: look (it tripped), fine, short (not enough readings), baseline (a pre-season lab result only). */
  const STATUS = ['look', 'fine', 'short', 'baseline'];
  /** The most minutes a day's watering can be: a whole day. */
  const MAX_MINUTES = 1440;

  /** "2027-05-27" as a day, or null. */
  function dayOf(text) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ''));
    if (!m) return null;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    const real = d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
    return real ? d : null;
  }
  /** The ISO week a day is in: "2027-W22". Weeks start on Monday; week 1 holds the year's first Thursday. */
  function weekOf(text) {
    const d = dayOf(text);
    if (!d) throw Error('Enter the day as year-month-day.');
    const thursday = new Date(+d);
    thursday.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
    const year = thursday.getUTCFullYear();
    const first = Date.UTC(year, 0, 1);
    const n = 1 + Math.floor((+thursday - first) / 86400000 / 7);
    return year + '-W' + String(n).padStart(2, '0');
  }
  /** The record's key: one per house per week. */
  function keyOf(gardenId, day) {
    if (typeof gardenId !== 'string' || !gardenId) throw Error('Choose the house.');
    return gardenId + '|' + weekOf(day);
  }
  function minutes(raw) {
    const n = Number(raw);
    if (raw == null || raw === '' || !Number.isFinite(n) || n < 0 || n > MAX_MINUTES) throw Error('Enter minutes from 0 to ' + MAX_MINUTES + '.');
    return n;
  }
  function word(raw, list, what) {
    if (!list.includes(raw)) throw Error('Choose ' + what + ': ' + list.join(', ') + '.');
    return raw;
  }
  function stamp(raw) {
    const text = raw == null ? new Date().toISOString() : String(raw);
    if (!Number.isFinite(Date.parse(text))) throw Error('Enter when it happened.');
    return text;
  }
  const note = raw => (raw == null ? '' : String(raw).trim());

  /** The book with one part of one day of one week's record set; every other part, day and week as it was. */
  function keep(book, gardenId, day, set) {
    const key = keyOf(gardenId, day);
    const all = isObj(book && book.weeks) ? book.weeks : {};
    const was = isObj(all[key]) ? all[key] : {};
    const days = isObj(was.days) ? was.days : {};
    const today = isObj(days[day]) ? days[day] : {};
    const week = { ...was, gardenId, week: weekOf(day), days: { ...days, [day]: set(today) } };
    return { ...(book || {}), weeks: { ...all, [key]: week } };
  }
  /** What was advised: minutes on a bright, mixed or dull day. */
  function advise(book, gardenId, day, fields) {
    const row = { minutes: minutes(fields.minutes), light: word(fields.light, LIGHT, 'the kind of day'), at: stamp(fields.at) };
    return keep(book, gardenId, day, today => ({ ...today, advised: row }));
  }
  /** What was done: the minutes run that day. */
  function ran(book, gardenId, day, fields) {
    const row = { minutes: minutes(fields.minutes), at: stamp(fields.at) };
    return keep(book, gardenId, day, today => ({ ...today, ran: row }));
  }
  /** What happened: the probe's verdict after, and a line in words ("back to its full line by noon"). */
  function after(book, gardenId, day, fields) {
    const row = { verdict: word(fields.verdict, VERDICT, 'what the probe showed'), note: note(fields.note), at: stamp(fields.at) };
    return keep(book, gardenId, day, today => ({ ...today, after: row }));
  }
  /** One of the four links, as it stood that day. */
  function link(book, gardenId, day, key, fields) {
    word(key, LINKS.map(l => l.key), 'a link');
    const row = { status: word(fields.status, STATUS, 'the link’s word'), note: note(fields.note), at: stamp(fields.at) };
    return keep(book, gardenId, day, today => ({ ...today, links: { ...(isObj(today.links) ? today.links : {}), [key]: row } }));
  }

  const num = x => (isObj(x) && Number.isFinite(x.minutes) ? x.minutes : null);
  /**
   * The kept weeks, newest first: for each, its days in order and what they add up to. gardenId and year narrow it (a week is
   * in a year when one of its kept days is).
   */
  function weeks(book, opts = {}) {
    const all = isObj(book && book.weeks) ? book.weeks : {};
    const out = [];
    for (const [key, rec] of Object.entries(all)) {
      if (!isObj(rec) || typeof rec.gardenId !== 'string') continue;
      if (opts.gardenId && rec.gardenId !== opts.gardenId) continue;
      const days = Object.entries(isObj(rec.days) ? rec.days : {}).filter(([d, x]) => dayOf(d) && isObj(x)).sort(([a], [b]) => a.localeCompare(b));
      if (opts.year && !days.some(([d]) => d.startsWith(String(opts.year)))) continue;
      const sum = { key, gardenId: rec.gardenId, week: String(rec.week || key.split('|').pop()), days: [], advised: 0, advisedMinutes: 0, ranMinutes: 0, ranDays: 0, verdicts: { right: 0, short: 0, over: 0, unread: 0 }, tripped: [] };
      const tripped = new Set();
      for (const [d, x] of days) {
        const row = { day: d, advised: isObj(x.advised) ? x.advised : null, ran: isObj(x.ran) ? x.ran : null, after: isObj(x.after) ? x.after : null, links: {} };
        if (num(row.advised) != null) { sum.advised++; sum.advisedMinutes += row.advised.minutes; }
        if (num(row.ran) != null) { sum.ranDays++; sum.ranMinutes += row.ran.minutes; }
        if (row.after && VERDICT.includes(row.after.verdict)) sum.verdicts[row.after.verdict]++;
        for (const l of LINKS) {
          const got = isObj(x.links) && isObj(x.links[l.key]) ? x.links[l.key] : null;
          if (!got) continue;
          row.links[l.key] = got;
          if (got.status === 'look') tripped.add(l.key);
        }
        sum.days.push(row);
      }
      sum.tripped = LINKS.filter(l => tripped.has(l.key)).map(l => l.key);
      out.push(sum);
    }
    return out.sort((a, b) => b.week.localeCompare(a.week) || a.gardenId.localeCompare(b.gardenId));
  }
  /** The season in counts: weeks kept, days advised, and how the advice came out. */
  function tally(book, opts = {}) {
    const list = weeks(book, opts);
    const out = { weeks: list.length, advised: 0, right: 0, short: 0, over: 0, unread: 0, tripped: 0 };
    for (const w of list) {
      out.advised += w.advised;
      for (const v of VERDICT) out[v] += w.verdicts[v];
      out.tripped += w.tripped.length;
    }
    return out;
  }
  const linkName = key => (LINKS.find(l => l.key === key) || { name: key }).name;

  const api = { LIGHT, VERDICT, LINKS, STATUS, MAX_MINUTES, weekOf, keyOf, advise, ran, after, link, weeks, tally, linkName };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.LRFAdviceLog = api;
})(typeof self !== 'undefined' ? self : globalThis);
