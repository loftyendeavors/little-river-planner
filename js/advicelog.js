/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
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
 * Beside its days a week keeps what the farm walk led to (#451), each part with its own time (js/merge.js, joinByTime):
 *   read     how the house read when the advice was worked out: the walk, how many plants, the score       the later stands
 *   call     the grower's own call for the week, made before the advice is shown                           the earlier stands
 *   intent   the week's plan: its one move (id, lever, crop, dir; null for a week with none), and the state it
 *            leaves for the next week. A week kept before #1011 has a lean, a lever and a pace instead      the later stands
 *   changes  each figure: what was proposed, and apart from it what was answered and for which figure      the later of each
 *            (a new feed recipe, "feed|recipe|<Dosatron>|<day>": its answer keeps that recipe and what it rested on)
 *   houses   each set point as Houses holds it, read back                                                  the later stands
 * The whole farm's water for a week is one decision, so it is one record of its own, under FARM ("farm|2027-W26"):
 *   approval the zones with their figures, the forecast they were sized on, and what stood before, for Undo  taken whole, the later stands
 * A yes to a one-off between Mondays is a change of the zone's own garden: "water|one-off|<zone>|<reason>|<the day it runs>".
 * Nothing here carries a yield or a price: no figure is attached to any advice until a season of readings backs it.
 * The daily suggestion (#316) and the four links (#315) write here; this file only keeps and reads.
 */
(function (root) {
  'use strict';
  const WEEK = /^\d{4}-W\d{2}$/;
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
  /** The Monday a week starts on: "2027-W22" is "2027-05-31". */
  function mondayOf(week) {
    const [year, n] = week.split('-W').map(Number);
    const jan4 = new Date(Date.UTC(year, 0, 4));
    jan4.setUTCDate(4 - ((jan4.getUTCDay() + 6) % 7) + (n - 1) * 7);
    return jan4.toISOString().slice(0, 10);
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

  /** The week's record with some of its parts set; the house and the week it is for always stand on it. */
  function keepWeek(book, gardenId, day, set) {
    const key = keyOf(gardenId, day);
    const all = isObj(book && book.weeks) ? book.weeks : {};
    const was = isObj(all[key]) ? all[key] : {};
    const week = { ...was, gardenId, week: weekOf(day), ...set(was) };
    return { ...(book || {}), weeks: { ...all, [key]: week } };
  }
  /** The book with one part of one day of one week's record set; every other part, day and week as it was. */
  function keep(book, gardenId, day, set) {
    return keepWeek(book, gardenId, day, was => {
      const days = isObj(was.days) ? was.days : {};
      const today = isObj(days[day]) ? days[day] : {};
      return { days: { ...days, [day]: set(today) } };
    });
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

  // ── what the farm walk led to that week (#451) ──
  const MODES = ['guard', 'follow', 'lean', 'hand'];
  const LEVERS = ['climate', 'water', 'feed'];
  const MOVE_LEVERS = [...LEVERS, 'hand'];
  const CALLS = ['leaf', 'hold', 'fruit'];
  const ANSWERS = ['approved', 'declined', 'held', 'open'];   // open: an answer taken back, so the change is only proposed again
  /** When a reading was taken, as an ISO time. One that replaces another is stamped after it, even where this device's clock runs behind the one that took the first. */
  function stampAfter(was, raw) {
    const ms = Date.parse(stamp(raw));
    const before = isObj(was) ? Date.parse(was.at) : NaN;
    return new Date(Number.isFinite(before) && before >= ms ? before + 1 : ms).toISOString();
  }
  const figure = raw => (typeof raw === 'number' && Number.isFinite(raw) ? raw : null);
  const oneOf = (raw, list, what) => (raw == null ? null : word(raw, list, what));
  /** How the house read when the week's advice was worked out (farmcore's readHouse): evidence for the advice. The walk's plants stay the truth. */
  function readWeek(book, gardenId, day, fields) {
    return keepWeek(book, gardenId, day, was => ({
      read: {
        walk: String(fields.walk || ''),
        plants: figure(fields.plants) || 0,
        score: figure(fields.score),
        balance: oneOf(fields.balance, ['fruity', 'balanced', 'leafy'], 'how the plants look'),
        paceScore: figure(fields.paceScore),
        pace: oneOf(fields.pace, ['slow', 'on', 'fast'], 'the pace'),
        at: stampAfter(was.read, fields.at)
      }
    }));
  }
  /** The grower's own call, before the advice is shown. Its time is never moved: of two, the earlier stands. */
  function callWeek(book, gardenId, day, fields) {
    const row = { lean: word(fields.lean, CALLS, 'your call'), note: note(fields.note), at: new Date(stamp(fields.at)).toISOString() };
    return keepWeek(book, gardenId, day, () => ({ call: row }));
  }
  /** The move a week keeps: which one, never its words, which are looked up from the id (farmcore.moveWay). Null where nothing acts. */
  function moveKept(move) {
    if (!isObj(move) || move.kind !== 'move') return null;
    const id = note(move.first.id), crop = note(move.lead.crop);
    if (!id || !crop) throw Error('Choose the move and its crop.');
    return { id, lever: word(move.first.lever, MOVE_LEVERS, 'the lever'), crop, dir: word(move.lead.dir, [1, -1], 'the direction') };
  }
  /** The kept moves of some weeks' records, each with the Monday of its week, oldest first. */
  function movesOf(records) {
    return records.filter(rec => isObj(rec) && WEEK.test(rec.week) && isObj(rec.intent) && isObj(rec.intent.move))
      .map(rec => ({ ...rec.intent.move, week: rec.week, date: mondayOf(rec.week) })).sort((a, b) => a.week.localeCompare(b.week));
  }
  /** The week's plan for the house (farmcore's weekPlan), with the state it leaves for the week after. */
  function intendWeek(book, gardenId, day, plan) {
    const state = isObj(plan.state) ? plan.state : {};
    return keepWeek(book, gardenId, day, was => ({
      intent: {
        mode: word(plan.mode, MODES, 'the mode'),
        move: moveKept(plan.move),
        state: {
          mode: word(state.mode || plan.mode, MODES, 'the mode'),
          until: state.until || null,
          lastCheckin: state.lastCheckin || null
        },
        at: stampAfter(was.intent, plan.at)
      }
    }));
  }
  /** The last week before this one that has a plan, or null: the one a week's plan starts from. Never this week's own. */
  function weekBefore(book, gardenId, day) {
    const before = weekOf(day);
    const kept = Object.values(isObj(book && book.weeks) ? book.weeks : {})
      .filter(rec => isObj(rec) && rec.gardenId === gardenId && isObj(rec.intent) && !rec.intent.none && WEEK.test(rec.week) && rec.week < before);
    return kept.sort((a, b) => b.week.localeCompare(a.week))[0] || null;
  }

  // ── the farm's water for a week, approved as one (#702) ──
  const FARM = 'farm';
  const isApproval = x => isObj(x) && isObj(x.zones);
  const approvalIn = (book, key) => (isObj(book?.weeks) && isObj(book.weeks[key]) ? book.weeks[key].approval : null);
  /** The week's approval as it stands: { at, by, zones, days, was }, or null where none was given or it was taken back. */
  function approvalOf(book, day) {
    const kept = approvalIn(book, keyOf(FARM, day));
    return isApproval(kept) ? kept : null;
  }
  const DAY_FIGURES = ['sun', 'highF', 'lowF', 'tmaxF', 'tminF', 'dewF', 'et0In', 'et0Mm', 'etcIn', 'rainIn'];
  const dayKept = d => ({ date: String(d.date), ...Object.fromEntries(DAY_FIGURES.filter(k => figure(d[k]) !== null).map(k => [k, d[k]])), ...(LIGHT.includes(d.light) ? { light: d.light } : {}) });
  function zoneKept(row) {
    const kept = { minutesADay: minutes(row.minutesADay), minutesARun: row.minutesARun == null ? null : minutes(row.minutesARun),
      runsADay: figure(row.runsADay), state: note(row.state), startLevel: figure(row.startLevel) };
    if (row.starts?.length) kept.starts = row.starts.map(String);
    if (row.skipDays?.length) kept.skipDays = row.skipDays.map(String);
    if (figure(row.wanted) !== null) kept.wanted = row.wanted;
    return kept;
  }
  /**
   * The whole farm's week approved in one press (farmweek.weekWater's result). For every house beside it: how it read and the
   * week's move, whatever its lever, so a later walk can judge it; a farm with no zone worked out keeps those alone. What stood
   * before is kept for Undo. Nothing is sent.
   */
  function approveWeek(book, day, { zones, days = [], houses = {}, by = '', at } = {}) {
    if (!isObj(zones) || !(Object.keys(zones).length || Object.keys(houses).length)) throw Error('There is nothing to approve for this week.');
    const before = approvalIn(book, keyOf(FARM, day));
    const intents = Object.fromEntries(Object.keys(houses).map(id => [id, book?.weeks?.[keyOf(id, day)]?.intent || null]));
    let next = keepWeek(book, FARM, day, () => ({
      approval: { zones: Object.fromEntries(Object.entries(zones).map(([id, row]) => [id, zoneKept(row)])), days: days.map(dayKept), by: note(by),
        was: { approval: isApproval(before) ? before : null, intents }, at: stampAfter(before, at) }
    }));
    for (const [id, { read, plan }] of Object.entries(houses)) {
      if (read) next = readWeek(next, id, day, { ...read, at });
      next = intendWeek(next, id, day, { ...plan, at });
    }
    return next;
  }
  /** The approval taken back: the one before it, and each house's move before it, stand again. Written with a later time and never
   *  deleted, or a device that still held them would bring them back. How a house read stays: it is what the walk found. */
  function undoApproval(book, day, { at } = {}) {
    const kept = approvalOf(book, day);
    if (!kept) throw Error('This week is not approved.');
    const { approval = null, intents = {} } = isObj(kept.was) ? kept.was : {};
    let next = keepWeek(book, FARM, day, () => ({ approval: { ...(approval || { zones: null }), at: stampAfter(kept, at) } }));
    for (const [id, intent] of Object.entries(intents)) {
      next = keepWeek(next, id, day, was => ({ intent: { ...(intent || { none: true, move: null }), at: stampAfter(was.intent, at) } }));
    }
    return next;
  }
  /** The figures last approved for a zone in an earlier week: the schedule it still runs where no watering of it is known. */
  function approvedBefore(book, day, zoneId) {
    const week = weekOf(day);
    const kept = Object.values(isObj(book?.weeks) ? book.weeks : {})
      .filter(rec => isObj(rec) && rec.gardenId === FARM && WEEK.test(rec.week) && rec.week < week && isApproval(rec.approval) && isObj(rec.approval.zones[zoneId]));
    return kept.sort((a, b) => b.week.localeCompare(a.week))[0]?.approval.zones[zoneId] || null;
  }
  /** Last week's asks already answered on Needs you ("hand|ask|<task>": held is To do, declined is Not doing it), by the task's id. */
  const asksAnswered = book => new Set(Object.values(isObj(book?.weeks) ? book.weeks : {}).flatMap(rec => Object.entries(isObj(rec?.changes) ? rec.changes : {}))
    .filter(([key, change]) => key.startsWith('hand|ask|') && fateOf(change) !== 'proposed').map(([key]) => key.slice('hand|ask|'.length)));
  /** Every answer to a one-off kept in one week's record, the latest first. */
  function oneOffAnswers(rec) {
    return Object.entries(isObj(rec?.changes) ? rec.changes : {}).flatMap(([key, change]) => {
      const [module, what, zoneId, reason, on] = key.split('|');
      const answer = change?.answer;
      return module === 'water' && what === 'one-off' && dayOf(on) && isObj(answer)
        ? [{ zoneId, reason, on, fate: answer.fate, minutes: figure(answer.to), at: answer.at }] : [];
    }).sort((a, b) => String(b.at).localeCompare(String(a.at)) || b.reason.localeCompare(a.reason));
  }
  const sameRun = (a, b) => a.zoneId === b.zoneId && a.on === b.on;
  /**
   * The answers to one-offs that stand in one week's record: [{ zoneId, reason, on, fate, minutes, at }]. A zone has one extra run
   * a day, so its latest answer for a day decides it, whatever reason each device gave; a zone left alone stays so for its reason.
   */
  function oneOffsIn(rec) {
    const all = oneOffAnswers(rec);
    return all.filter(a => a.fate !== 'open' && (a.fate !== 'approved' || all.find(b => sameRun(a, b)) === a));
  }
  /** The answers to one-offs that stand in the week of a day. */
  function oneOffsOf(book, day) {
    const week = weekOf(day);
    return Object.values(isObj(book?.weeks) ? book.weeks : {}).filter(rec => isObj(rec) && rec.week === week).flatMap(oneOffsIn);
  }
  /** The answer to one zone's one-off: approved, declined (Leave it) or open (taken back). reason is what brought the ask on, on the day the water runs. */
  function answerOneOff(book, gardenId, day, { zoneId, reason, on, fate, minutes: length, at }) {
    if (!note(zoneId) || !note(reason) || !dayOf(on)) throw Error('Choose the zone, the reason and the day.');
    const last = oneOffAnswers(book?.weeks?.[keyOf(gardenId, day)]).find(a => sameRun(a, { zoneId, on }));
    return answerChange(book, gardenId, day, { module: 'water', what: 'one-off', unitId: [zoneId, reason, on].join('|'), fate, to: minutes(length), at: stampAfter(last, at) });
  }

  /** One figure the week changes: "climate|night", "water|last run|<zone>", "hand|move". */
  function changeKey(fields) {
    const what = note(fields.what);
    if (!what) throw Error('Enter what changes.');
    return [word(fields.module, MOVE_LEVERS, 'the lever'), what].concat(fields.unitId ? [String(fields.unitId)] : []).join('|');
  }
  function plainValue(raw) {
    if (raw == null) return null;
    if (typeof raw === 'string' || figure(raw) !== null) return raw;
    throw Error('Enter the figure as a number or in words.');
  }
  function setChange(book, gardenId, day, fields, part, row) {
    const key = changeKey(fields);
    return keepWeek(book, gardenId, day, was => {
      const changes = isObj(was.changes) ? was.changes : {};
      const change = isObj(changes[key]) ? changes[key] : {};
      return { changes: { ...changes, [key]: { ...change, [part]: { ...row, at: stampAfter(change[part], fields.at) } } } };
    });
  }
  /** What the planner proposes for one figure. An answer already given stays beside it. */
  const propose = (book, gardenId, day, fields) => setChange(book, gardenId, day, fields, 'proposal', { from: plainValue(fields.from), to: plainValue(fields.to) });
  /** The answer, with the figure it was given for. */
  const answerChange = (book, gardenId, day, fields) => setChange(book, gardenId, day, fields, 'answer', { fate: word(fields.fate, ANSWERS, 'an answer'), to: plainValue(fields.to) });

  // ── a new recipe suggested for a Dosatron’s fill ──
  /** What a recipe rested on: one reading, readings that agree, or the soil test and the water of a crop in the ground. */
  const FEED_BASIS = ['one', 'agree', 'soil'];
  /** Pounds a gallon at 1:200 by product, for the tanks the recipe changes. */
  function recipeKept(raw) {
    const tanks = Object.entries(isObj(raw) ? raw : {});
    const good = ([slot, rate]) => ['a', 'b'].includes(slot) && isObj(rate) && Object.values(rate).every(lb => figure(lb) !== null && lb >= 0);
    if (!tanks.length || !tanks.every(good)) throw Error('Enter the pounds a gallon of the recipe that was suggested.');
    return Object.fromEntries(tanks.map(([slot, rate]) => [slot, { ...rate }]));
  }
  /**
   * The answer to a suggested recipe, with the whole of what was suggested: { from, to } in words, recipe and basis. The recipe is kept
   * and not the change, so that weighing by it twice adds nothing twice. seen: the readings on record then, by name: only one that is
   * not among them can bring a denied recipe back, or stand beside one that was said yes to. formulaAt: the Dosatron's, so that a yes
   * does not outlive the formula it was given over.
   */
  function answerFeed(book, gardenId, day, { dosatronId, fate, from, to, recipe, basis, seen = [], formulaAt, at }) {
    if (!note(dosatronId) || !dayOf(day)) throw Error('Choose the Dosatron and the day.');
    const change = { module: 'feed', what: 'recipe', unitId: dosatronId + '|' + day, at };
    return setChange(propose(book, gardenId, day, { ...change, from, to }), gardenId, day, change, 'answer',
      { fate: word(fate, ANSWERS, 'an answer'), to: plainValue(to), recipe: recipeKept(recipe), basis: word(basis, FEED_BASIS, 'what it rests on'), seen: seen.map(String), ...(formulaAt ? { formulaAt: String(formulaAt) } : {}) });
  }
  /** Every answer to a recipe suggested for one Dosatron, oldest first: [{ day, fate, from, to, recipe, basis, seen, at }]. */
  function feedAnswers(book, dosatronId) {
    const start = 'feed|recipe|' + dosatronId + '|';
    return Object.values(isObj(book?.weeks) ? book.weeks : {}).flatMap(rec => Object.entries(isObj(rec?.changes) ? rec.changes : {}))
      .filter(([key, change]) => key.startsWith(start) && dayOf(key.slice(start.length)) && isObj(change?.answer) && Number.isFinite(Date.parse(change.answer.at)))
      .map(([key, change]) => ({ ...change.answer, day: key.slice(start.length), from: change.proposal?.from ?? null }))
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  }
  /** The one that stands: the last, unless it was taken back. */
  function feedAnswer(book, dosatronId) {
    const last = feedAnswers(book, dosatronId).at(-1);
    return last && last.fate !== 'open' ? last : null;
  }
  // A dismissal is an answer to a specific reading. Use the existing per-change
  // merge and backup rules, keeping each source and reading separate.
  function notALeak(book, item, day, at) {
    if (!item?.gardenId || !item.source || !['Possible', 'Likely'].includes(item.verdict)) throw Error('Choose a suspected leak.');
    const percent = item.draw?.high ? item.draw.percent : 0;
    const evidence = item.draw?.high ? item.draw : item.signs?.[0];
    const observed = Date.parse(evidence?.at);
    if (!Number.isFinite(observed)) throw Error('Choose a dated leak reading.');
    const unitId = observed + '|' + (evidence.kind || 'draw') + '|' + item.source;
    return answerChange(book, item.gardenId, day, { module: 'water', what: 'leak', unitId,
      fate: 'declined', to: percent, at });
  }
  function leakAnswers(book) {
    const answers = [];
    for (const week of Object.values(book?.weeks || {})) {
      for (const [key, change] of Object.entries(week?.changes || {})) {
        const a = change?.answer;
        if (!key.startsWith('water|leak|') || a?.fate !== 'declined' || !Number.isFinite(Date.parse(a.at))) {
          continue;
        }
        const parts = key.split('|');
        const source = parts.slice(4).join('|');
        if (!source) {
          continue;
        }
        const rawObserved = parts[2].trim() !== '' ? Number(parts[2]) : NaN;
        const observed = Number.isFinite(rawObserved) ? rawObserved : null;
        const kind = parts[3] || null;
        answers.push({ source, ms: Date.parse(a.at), observed, kind, percent: figure(a.to) || 0 });
      }
    }
    return answers;
  }

  /** How a change stands: the grower's answer, where it was given for the figure now proposed; else it is only proposed. */
  function fateOf(change) {
    if (!isObj(change) || !isObj(change.answer)) return 'proposed';
    if (change.answer.fate === 'open') return 'proposed';
    if (isObj(change.proposal) && change.proposal.to !== change.answer.to) return 'proposed';
    return change.answer.fate;
  }
  /** A set point as Houses holds it, read back: "night", 62. */
  function readBack(book, gardenId, day, what, fields) {
    const key = note(what);
    if (!key || figure(fields.value) === null) throw Error('Enter which set point, and its figure.');
    return keepWeek(book, gardenId, day, was => {
      const houses = isObj(was.houses) ? was.houses : {};
      return { houses: { ...houses, [key]: { value: fields.value, at: stampAfter(houses[key], fields.at) } } };
    });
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
      if (!days.length) continue;   // a week that holds only what the walk led to has no line of watering advice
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

  const api = { notALeak, leakAnswers, LIGHT, VERDICT, LINKS, STATUS, MAX_MINUTES, dayOf, weekOf, keyOf, advise, ran, after, link, weeks, tally, linkName,
    CALLS, ANSWERS, stampAfter, readWeek, callWeek, intendWeek, movesOf, weekBefore, propose, answerChange, answerFeed, feedAnswers, feedAnswer, fateOf, readBack,
    FARM, approvalOf, approveWeek, undoApproval, approvedBefore, asksAnswered, answerOneOff, oneOffsIn, oneOffsOf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.LRFAdviceLog = api;
})(typeof self !== 'undefined' ? self : globalThis);
