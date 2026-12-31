/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What each kitchen asks for this season, week by week against what the farm has, and the answers it is given.
 *
 * An ask is read from what the kitchen sent: the amounts on its live harvest page, or its Season Planning list, which comes as a
 * note. The answers are saved in the plan (lrfNext.kitchenAnswers), an answer an ask. An answer is a word to the chef: it reserves
 * no harvest, and no order, planting or forecast figure moves with it.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const F = node ? require('./forecast.js') : root.LRFForecast;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const Promised = node ? require('./promise.js') : root.LRFPromise;
  const SHORT = (node ? require('./asked.js') : root.LRFAsked).SHORT;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const UNIT = { heads: 'head', bunches: 'bunch', pints: 'pint', flats: 'flat', trays: 'tray', stems: 'stem' };
  const norm = s => String(s || '').trim().toLowerCase();
  // The planner counts a flower with no unit of its own by the stem (js/forecast.js, unitWord), and a chef asks for stems.
  const unitOf = r => (r.group === 'flower' && r.unit === 'each' ? 'stem' : r.unit);
  const counts = (r, unit) => unit === r.unit || unit === unitOf(r);
  const code = r => r.cropId + (r.thing ? '_' + r.thing : '');
  const runsOf = (list, next = n => n + 1) => list.reduce((runs, n) => {
    const last = runs[runs.length - 1];
    if (last && next(last[1]) === n) last[1] = n;
    else runs.push([n, n]);
    return runs;
  }, []);

  // The chef's page names a crop as food, not as the seed library does, and its list comes back in those names (chef/src/names.js there).
  const FOOD = { 'asian eggplant': 'Asian eggplant', 'mini cucumber': 'Mini cucumbers', 'pickling cucumber': 'Pickling cucumbers', 'pole bean': 'Pole beans',
    'hakurei turnip': 'Hakurei turnips', leek: 'Leeks', scallion: 'Scallions', tomatillo: 'Tomatillos', 'strawberry (day-neutral)': 'Strawberries',
    'salad mix (baby)': 'Baby salad mix', 'rainbow carrots (bunched)': 'Rainbow carrots' };
  function foodName(name, kind) {
    const plain = String(name || '').replace(/^micro\s*[-·–]\s*/i, '').replace(/\s+/g, ' ').trim(), food = FOOD[plain.toLowerCase()] || plain;
    return kind === 'micro' && !/shoots|wheatgrass/i.test(food) ? food + ' microgreens' : food;
  }

  const isList = n => n.side === 'chef' && n.planning && /^Season planning · /.test(n.text);
  /** One line of the list: the crop, then the amount, the months and the chef's own words, any of them missing. */
  function lineOf(text) {
    const [food, ...parts] = text.split(' · ');
    const amount = /^(\d+(?:\.\d+)?) (\S+) a week$/.exec(parts[0] || '');
    if (amount) parts.shift();
    const runs = (parts[0] || '').split(', ').map(run => run.split(' – ').map(m => MON.indexOf(m)));
    const dated = runs.every(run => run.length < 3 && run.every(m => m >= 0));
    if (dated) parts.shift();
    return { food, amount: amount ? +amount[1] : 0, unit: amount ? UNIT[amount[2]] || amount[2] : '',
      months: dated ? runs.flatMap(([a, b = a]) => Array.from({ length: b - a + 1 }, (_, k) => a + k)) : [], words: parts.join(' · ') };
  }
  /** The kitchen's latest whole list, or null: { at, lines, note }. A long list comes in parts, and one with a part missing is not read. */
  function listOf(notes) {
    const sent = (notes || []).filter(isList);
    for (let end = sent.length - 1; end >= 0; end--) {
      const [, i, n] = /^[^\n]* · part (\d+) of (\d+)(?:\n|$)/.exec(sent[end].text) || [0, 1, 1];
      const set = sent.slice(Math.max(0, end - n + 1), end + 1);
      if (+i !== +n || set.length !== +n || !set.every((t, k) => +n === 1 || t.text.split('\n')[0].endsWith(` · part ${k + 1} of ${n}`))) continue;
      const body = set.flatMap(t => t.text.split('\n').slice(1)).join('\n'), quote = /(?:^|\n)“([\s\S]*)”$/.exec(body);
      return { at: sent[end].at || '', lines: (quote ? body.slice(0, quote.index) : body).split('\n').filter(Boolean).map(lineOf), note: quote ? quote[1].replace(/”\n“/g, '\n') : '' };
    }
    return null;
  }
  /** What the kitchen wrote last, its list's closing words or a note of its own. */
  function wordsOf(notes, list) {
    const own = (notes || []).filter(n => n.side === 'chef' && !isList(n)).pop();
    return own && (!list || !list.note || (own.at || '') > list.at) ? own.text : list ? list.note : '';
  }

  const kitchensOf = plan => (plan.customers || []).filter(x => x && x.id && x.name && !x.retail && x.kind !== 'retail' && x.active !== false);
  const answersOf = plan => (plan.lrfNext || {}).kitchenAnswers || {};

  /** The asks of a plan a kitchen sent from its live page: a crop each, with the amount of every week it named. */
  function fromPlan(batch, rows) {
    const asks = new Map();
    for (const item of batch.items) {
      if (item.kind === 'suggest') {
        asks.set('word/' + norm(item.text), { id: 'word/' + norm(item.text), name: item.text, unit: '', amounts: {}, row: null, crop: '', words: '' });
        continue;
      }
      const fits = rows.filter(r => r.unit === item.unit && code(r) === item.row);
      const row = (fits.length ? fits : rows.filter(r => r.unit === item.unit && code(r) + '__' + r.unit === item.row))[0] || null;
      const id = (row ? code(row) : item.row) + '|' + item.unit;
      if (!asks.has(id)) asks.set(id, { id, name: item.name || item.row, unit: item.unit, parts: new Map(), row, crop: row ? row.cropId : '', names: new Set() });
      const ask = asks.get(id);
      if (item.variantName) ask.names.add(item.variantName);
      for (const date of item.dates) {
        if (!ask.parts.has(date)) ask.parts.set(date, new Map());
        const parts = ask.parts.get(date), part = parts.get(item.variant) || { amount: 0, more: 0 };
        parts.set(item.variant, { ...part, [item.kind]: item.amount, asked: part.asked || item.kind === 'more' });
      }
    }
    // Asked for more with no figure: 0 on its own is any amount, and beside an amount the chef has still to say how much (ask.more).
    const asksMore = parts => [...parts.values()].some(p => p.asked && !p.more);
    // "Want more?" is the whole amount wanted, not an addition; on the crop as a whole it holds every named variety too (js/chefinbox.js).
    for (const ask of asks.values()) {
      if (!ask.parts) continue;
      ask.amounts = Object.fromEntries([...ask.parts].sort(([a], [b]) => a.localeCompare(b)).map(([date, parts]) => [date,
        Math.max([...parts].reduce((n, [id, p]) => n + (id ? Math.max(p.amount, p.more) : p.amount), 0), parts.get('')?.more || 0)]).filter(([date, n]) => n > 0 || asksMore(ask.parts.get(date))));
      ask.more = [...ask.parts.values()].some(asksMore);
      ask.words = [...ask.names].join(', ');
    }
    return [...asks.values()].filter(a => !a.parts || Object.keys(a.amounts).length);
  }
  /** The asks of a Season Planning list: a crop each, with one amount a week and its months. */
  function fromList(list, rows, crops) {
    const known = new Map();
    for (const c of crops) {
      const food = foodName(c.name, c.kind), had = known.get(food);
      if (!had || (!had.scheduled && c.scheduled)) known.set(food, c);
    }
    return list.lines.map(line => {
      const crop = known.get(line.food), mine = crop ? rows.filter(r => r.cropId === crop.id) : [];
      const row = mine.find(r => unitOf(r) === line.unit && !r.thing) || mine.find(r => unitOf(r) === line.unit) || mine.find(r => !r.thing) || mine[0] || null;
      return { id: crop ? crop.id + '|' + (line.unit || 'any') : 'word/' + norm(line.food), name: line.food, unit: line.unit, amount: line.amount, months: line.months, row, crop: crop ? crop.id : '', words: line.words };
    });
  }
  /** What was asked, in short. An answer stands for as long as the ask reads the same. */
  function signOf(ask) {
    if (!ask.amounts) return [ask.amount, ask.unit, ask.months.join(' '), ask.words].join('|');
    const runs = [];
    for (const [date, n] of Object.entries(ask.amounts)) {
      const last = runs[runs.length - 1];
      if (last && last.n === n && E.dayDiff(E.s2d(date), E.s2d(last.to)) === 7) last.to = date;
      else runs.push({ from: date, to: date, n });
    }
    return [...runs.map(r => `${r.from} ${r.to} ${r.n}`), ask.unit, ask.words, ...(ask.more ? ['more'] : [])].join('|');
  }

  /**
   * inbox: what the chef links hold ({ batches, conversations }). pages: which kitchens have a page, and how it is set (js/cheflinks.js). crops: the farm's seed library as the chef's page lists it
   * (js/cheflinks.js, catalog). model: the commercial forecast. today: 'YYYY-MM-DD'; a week that is over is not asked for any more.
   *
   * Gives every kitchen as { id, name, note, stale, sent, listed, open, held, asks }, `stale` where its plan is of an older page and is not read, `sent`
   * when it sent the one that is, `listed` when it sent its list, `open` where its page can be asked from. `held`: what the service keeps back and has still, 'page' (the plan
   * it sent, while its page is for Season Planning) or 'all' (its list too, while its page is paused). An ask:
   * { key, name, crop, row, unit, group, amount, varies, weeks, words, sign, answer, was }. `weeks`: [{ key, asked, have, short, likely }];
   * a week that is only `likely` to the kitchen, because the crop isn't promised so far ahead, is never short: what it wants there is no promise yet.
   * `asked` 0 is any amount. `each`: what a list asks for a week, whichever weeks there is some.
   * `answer` is the one that stands; `was`, one given before the kitchen changed its ask.
   * `more`: they want more than they gave a figure for. `apart`: the farm counts the crop another way (bunches for pounds), so its amounts can't be held against the ask.
   */
  function read({ inbox, pages = [], crops, plan, eng, model, today }) {
    const year = String(model.year), saved = answersOf(plan), periods = F.periods(model, 'week').map(w => ({ key: w.key, end: E.d2s(E.addDays(E.s2d(w.key), 6)) }));
    const rows = model.rows.filter(r => ['micro', 'produce', 'flower'].includes(r.group)), ofYear = x => String(x.year) === year;
    const kitchens = kitchensOf(plan).map(buyer => {
      const mine = x => x.restaurant.id === buyer.id && ofYear(x);
      const entry = (inbox.batches || []).filter(mine).sort((a, b) => b.batch.at.localeCompare(a.batch.at))[0];
      const page = pages.find(p => p.account === buyer.id && ofYear(p)), open = !!page && !page.paused && (page.setup?.mode || 'live') === 'live';
      const { notes = [] } = (inbox.conversations || []).find(mine) || {}, list = listOf(notes);
      const sent = entry && entry.current ? fromPlan(entry.batch, rows) : [];
      // A crop on both is asked for as the live page has it: those amounts are for weeks the farm offered.
      const listed = list ? fromList(list, rows, crops).filter(a => !a.crop || !sent.some(b => b.crop === a.crop)) : [];
      const asks = [...sent, ...listed].map(a => {
        const key = [year, buyer.id, a.id].join('/'), sign = signOf(a), had = Object.hasOwn(saved, key) ? saved[key] : null;
        return { ...a, key, sign, each: a.amount || 0, kitchen: buyer.id, group: a.row ? a.row.group : '', apart: !!(a.row && a.unit && !counts(a.row, a.unit)),
          answer: had && had.asked === sign ? had : null, was: had && had.asked !== sign ? had : null };
      });
      return { id: buyer.id, name: buyer.name, note: wordsOf(notes, list), stale: !!(entry && !entry.current), read: entry ? entry.current : !!list, listed: list ? list.at : '',
        sent: entry ? entry.batch.at : '', open, held: !page || open || entry ? '' : page.paused ? 'all' : 'page', asks };
    });

    /**
     * What a kitchen was told yes to, for a crop and a week, from the answers as they are saved: one whose page is paused or withdrawn
     * asks for nothing here and still expects it. Where its asks can be read, each that stands with its answer counts. Where they can't,
     * or in another season, the last answer about the crop is the one that holds; of two given on one day, the larger.
     */
    function yesOf(k, row, week) {
      const seasons = new Map();
      for (const [key, x] of Object.entries(saved)) {
        const [of, who] = key.split('/');
        if (who !== k.id || x.product !== row.key) continue;
        const n = x.answer === 'yes' && (!x.unit || counts(row, x.unit)) ? +x.weeks?.[week] || 0 : 0, day = x.told || x.at || '', had = seasons.get(of) || { day: '', n: 0 };
        if (of === year && k.read) {
          if (k.asks.some(a => a.key === key && a.answer)) seasons.set(of, { day, n: had.n + n });
        } else if (day >= had.day) seasons.set(of, { day, n: day === had.day ? Math.max(had.n, n) : n });
      }
      return Math.max(0, ...[...seasons.values()].map(x => x.n));   // a week at the turn of the year is in two seasons' forecasts
    }
    /** What the other kitchens were told yes to and what they ordered, for a crop and a week: the larger of the two for each. */
    function promised(row, week, id) {
      const each = new Map();
      for (const x of (plan.lrfNext || {}).buyerDemand || []) {
        if (x.product !== row.key || x.week !== week) continue;
        const who = F.accountOf(plan.customers, x.buyerId, x.buyer)?.id || 'name/' + F.buyerKey(x.buyer);
        if (who === id) continue;
        each.set(who, (each.get(who) || 0) + (+x.amount || 0));
      }
      for (const k of kitchens) {
        if (k.id === id) continue;
        const yes = yesOf(k, row, week);
        if (yes) each.set(k.id, Math.max(each.get(k.id) || 0, yes));
      }
      return [...each.values()].reduce((n, x) => n + x, 0);
    }
    const haveOf = (row, week, id) => F.sendShown(Math.max(0, F.weekSupply(model, eng, row.key, week, { use: 'commercial' }).available - promised(row, week, id)), row.unit);
    for (const k of kitchens) for (const a of k.asks) {
      const weeks = periods.filter(w => w.end >= today);
      const named = a.amounts ? weeks.filter(w => a.amounts[w.key] != null) : a.months?.length ? weeks.filter(w => w.key.startsWith(year) && a.months.includes(+w.key.slice(5, 7) - 1)) : null;
      const ahead = a.row ? Promised.ahead(plan, eng, a.row) : 0;
      a.weeks = (named || (a.row ? weeks : [])).map(w => {
        const asked = a.amounts ? a.amounts[w.key] : a.amount || 0, have = a.row ? haveOf(a.row, w.key, k.id) : 0;
        const likely = have > 0 && Promised.likely(ahead, w.key, today);
        return { key: w.key, asked, have, short: !likely && (asked && !a.apart ? have < asked * SHORT : !(have > 0)), ...(likely ? { likely } : {}) };
      }).filter(w => named || !w.short || a.answer?.weeks?.[w.key] != null);   // "any week" is every week there is something of it
      a.over = !(named || weeks).length;
      const amounts = [...new Set(a.weeks.map(w => w.asked))];
      a.amount = Math.max(0, ...amounts);
      a.varies = amounts.length > 1;
    }
    for (const k of kitchens) {
      // An ask for weeks that are over is done with; one with nothing left for it still waits for its answer. A yes never sent whose own weeks are over says nothing any more: what is left is asked again.
      k.asks = k.asks.filter(a => !a.over || !a.row);
      for (const a of k.asks) if (a.answer?.answer === 'yes' && !a.answer.told && !a.weeks.some(w => a.answer.weeks?.[w.key] != null)) a.answer = null;
    }
    return kitchens;
  }

  /** The weeks of an ask the farm can fill and has promised. */
  const canOf = ask => ask.weeks.filter(w => !w.short && !w.likely).map(w => w.key);
  /**
   * The answers with one more: say 'yes', 'hold' or 'no'. weeks: the Mondays a yes is for, those the farm can fill unless given.
   * amount: one figure for every week in place of what was asked. One told before is kept beside the new one until that is sent,
   * so that taking the new one back leaves what the kitchen was told.
   */
  function give(answers, ask, say, { weeks = canOf(ask), amount = 0, today = '' } = {}) {
    if (!['yes', 'hold', 'no'].includes(say)) throw new Error('Not an answer.');
    if (say === 'yes' && !(ask.row && weeks.length)) throw new Error('A yes needs a week.');
    const had = Object.hasOwn(answers, ask.key) ? answers[ask.key] : null, told = had && (had.told ? bare(had) : had.was);
    return { ...answers, [ask.key]: { answer: say, name: ask.name, unit: ask.unit || '', product: ask.row ? ask.row.key : '', asked: ask.sign, at: today,
      ...(say === 'yes' ? { weeks: Object.fromEntries(ask.weeks.filter(w => weeks.includes(w.key)).map(w => [w.key, amount || w.asked])) } : {}), ...(told ? { was: told } : {}) } };
  }
  const bare = ({ was, ...rest }) => rest;
  const untold = asks => asks.filter(a => a.answer && !a.answer.told);
  /** Every answer to these asks that was not sent, taken back. */
  function takeBack(answers, asks) {
    const after = { ...answers };
    for (const a of untold(asks)) {
      const was = after[a.key]?.was;
      if (was) after[a.key] = was;
      else delete after[a.key];
    }
    return after;
  }
  /** The same answers, sent on this day. */
  function sent(answers, asks, today) {
    const after = { ...answers };
    for (const a of untold(asks)) if (after[a.key]) after[a.key] = { ...bare(after[a.key]), told: today };
    return after;
  }

  function dayWords(key) {
    const d = E.s2d(key);
    return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  }
  const endWords = key => dayWords(E.d2s(E.addDays(E.s2d(key), 6)));
  const and = names => (names.length < 2 ? names[0] || '' : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]);
  /** Months as they are said, in the order they come: "June and August", and with their year where they run into another. */
  function monthWords(keys) {
    const at = [...new Set(keys.map(key => +key.slice(0, 4) * 12 + +key.slice(5, 7) - 1))].sort((a, b) => a - b), years = new Set(at.map(n => Math.floor(n / 12)));
    const word = n => MONTHS[n % 12] + (years.size > 1 ? ` ${Math.floor(n / 12)}` : '');
    return and(runsOf(at).map(([a, b]) => (a === b ? word(a) : `${word(a)} to ${word(b)}`)));
  }
  /** The months an ask is for, "June to August"; of a plan with its own dates, the months those fall in. */
  const spanWords = ask => (ask.months?.length ? monthWords(ask.months.map(m => `2000-${String(m + 1).padStart(2, '0')}`)) : ask.amounts && ask.weeks.length ? monthWords(ask.weeks.map(w => w.key)) : '');
  const weekAfter = key => E.d2s(E.addDays(E.s2d(key), 7));
  /**
   * The weeks of a yes as they are said: "June to August" for all of them, "until August 1", "July 5 to July 18", or the few left out.
   * Weeks with others between them that were not asked for, or have no harvest, are said apart: the chef reads "to" as every week.
   */
  function weekWords(ask, weeks) {
    const all = ask.weeks.map(w => w.key), yes = all.filter(key => weeks.includes(key)), runs = runsOf(yes, weekAfter), whole = runsOf(all, weekAfter).length === 1;
    if (!yes.length) return '';
    if (ask.months?.length && yes.length === all.length) return spanWords(ask);
    if (runs.length === 1 && yes.length < all.length) {
      const [a, b] = runs[0];
      return a === all[0] ? `until ${endWords(b)}` : b === all[all.length - 1] ? `from ${dayWords(a)}` : `${dayWords(a)} to ${endWords(b)}`;
    }
    const out = all.filter(key => !yes.includes(key)).map(dayWords);
    if (runs.length > 2 && out.length && out.length <= 4 && (whole || ask.months?.length)) return [spanWords(ask), `all but the ${out.length === 1 ? 'week' : 'weeks'} of ${and(out)}`].filter(Boolean).join(', ');
    return and(runs.map(([a, b]) => `${dayWords(a)} to ${endWords(b)}`));
  }
  /** "10 lb a week", "up to 20 heads a week", or '' for any amount. */
  function amountWords(amounts, unit, group) {
    const most = Math.max(0, ...amounts);
    return most ? `${amounts.some(n => n !== most) ? 'up to ' : ''}${[most, F.unitWord(most, unit, group)].filter(Boolean).join(' ')} a week` : '';
  }
  /** What the kitchen is told: every answer not sent yet, a line each for a yes. */
  function letter(asks) {
    const list = untold(asks), low = s => s.charAt(0).toLowerCase() + s.slice(1), of = say => list.filter(a => a.answer.answer === say).map(a => low(a.name));
    const yes = list.filter(a => a.answer.answer === 'yes').map(a => {
      const weeks = a.weeks.map(w => w.key).filter(key => a.answer.weeks?.[key] != null), sure = weeks.filter(key => a.answer.weeks[key] > 0), open = weeks.filter(key => !sure.includes(key));
      // a week with no figure holds none, so it is said apart from those with one, and is not promised all there is
      const parts = [sure, open].filter(part => part.length).map(part => `${amountWords(part.map(key => a.answer.weeks[key]), a.unit, a.group) || 'as much as we have'}, ${weekWords(a, part)}`);
      return `${a.name}: yes, ${parts.join(', and ')}.`;
    });
    const hold = of('hold'), no = of('no');
    return [...yes, hold.length ? `I’ll let you know about ${and(hold)}.` : '', no.length ? `No ${and(no)} this season.` : ''].filter(Boolean).join('\n');
  }

  const api = { read, canOf, give, takeBack, sent, untold, letter, amountWords, spanWords, weekWords, listOf, foodName, answersOf };
  if (node) module.exports = api;
  else root.LRFKitchenAsks = api;
})(typeof window === 'undefined' ? globalThis : window);
