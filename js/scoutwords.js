/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What Scout says out loud. The screen shows labels and figures side by side, and a label read aloud is no sentence: "Sow cabbage.
 * Dapple Brook, 26 rows of 6". So everything she says is written here, apart from the screen, by these rules:
 *   - the answer first, in whole sentences, as one grower would tell another
 *   - a day is "today", "tomorrow" or a weekday when it is near, and a bed is "bed 2 in House A"
 *   - a list is joined with "and", stops at three or four, and says how many are left
 *   - a date in the plan is what should happen, never proof that it did
 * Nothing is worked out here: each figure comes from the planner's own modules with what is to be said about it.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.LRFScoutWords = factory(root.LRFEngine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const n0 = v => Math.round(v).toLocaleString('en-US');
  const many = (n, one, more) => `${n0(n)} ${n === 1 ? one : more || one + 's'}`;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const join = (...parts) => parts.filter(Boolean).join(' ');
  const list = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  const ended = s => (!s || /[.!?]$/.test(s) ? s : s + '.');
  const amount = (n, unit) => (unit === 'g' ? `${n} ${n === 1 ? 'gram' : 'grams'}` : many(n, 'seed'));

  /** A day as it is said on `today`, with its "on" where it takes one. `on: false` leaves that out. */
  function when(day, today, { on = true } = {}) {
    const d = typeof day === 'string' ? E.s2d(day) : day, now = typeof today === 'string' ? E.s2d(today) : today;
    if (!E.validDate(d)) return '';
    const off = E.dayDiff(d, now);
    if (Math.abs(off) <= 1) return ['yesterday', 'today', 'tomorrow'][off + 1];
    const said = off > 1 && off < 7
      ? d.toLocaleDateString('en-US', { weekday: 'long' })
      : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
    return (on ? 'on ' : '') + said;
  }
  const numbered = name => /^\d/.test(name);
  const bed = (garden, name) => `${numbered(name) ? 'bed ' : ''}${name} in ${garden}`;
  /** Places as a record writes them ("House A bed 2, House A bed 3 and 4 more"), as they are said: "House A, beds 2 and 3, and 4 more". */
  function places(text) {
    const [, named, more] = /^(.*?)(?: and (\d+) more)?$/.exec(String(text || '').trim()), by = new Map(), odd = [];
    for (const one of named.split(', ').filter(Boolean)) {
      const [, garden, name] = /^(.+?),? bed (\S+)$/i.exec(one) || [];
      if (garden) by.set(garden, [...(by.get(garden) || []), name]);
      else odd.push(one);
    }
    const said = [...[...by].map(([garden, beds]) => `${garden}, bed${beds.length > 1 ? 's' : ''} ${list(beds)}`), ...odd];
    return said.length > 1 || more ? `${said.join(', ')}${more ? `, and ${more} more` : ''}` : said[0] || '';
  }
  /** One place inside a sentence that goes on after it: "bed 2 in House A". */
  function place(text) {
    const [, garden, name] = /^([^,]+?),? bed (\S+)$/i.exec(String(text || '')) || [];
    return garden ? bed(garden, name) : places(text);
  }
  /** A crop as it is said: without its bracketed kind, and with no capital unless the name has more than one. */
  const crop = name => String(name || '').replace(/\s*\([^)]*\)\s*$/, '').replace(/^([A-Z])(?=[^A-Z]*$)/, c => c.toLowerCase());
  /** "Dapple Brook cabbage", or the one word where the two names are the same. */
  const kind = (variety, name) => (!variety || crop(name).includes(variety.toLowerCase()) ? crop(name) : variety.toLowerCase().includes(crop(name)) ? variety : `${variety} ${crop(name)}`);

  // A job's title is its act and its crop. "To sow" fits every sentence a job stands in; the other two are for one that is done.
  const ACTS = {
    'Direct sow': ['sowed', 'sown'], Sow: ['sowed', 'sown'], 'Pot up': ['potted up', 'potted up'], 'Harden off': ['hardened off', 'hardened off'],
    'Plant out': ['planted out', 'planted out'], 'Move out': ['moved out', 'moved out'], 'Pull out': ['pulled out', 'pulled out']
  };
  function act(title) {
    const name = Object.keys(ACTS).find(a => String(title).startsWith(a + ' '));
    return name ? { verb: name.toLowerCase(), did: ACTS[name][0], done: ACTS[name][1], crop: title.slice(name.length + 1) } : null;
  }
  const small = s => String(s).replace(/^./, c => c.toLowerCase());
  const toDo = title => 'to ' + small(title);

  // ── the day ──
  /** "There's scallion, amaranth and chervil to sow, and basil to pot up." */
  function work(titles) {
    const all = [...new Set(titles)], acts = new Map(), odd = [];
    for (const t of all.slice(0, 4)) {
      const a = act(t);
      if (a) acts.set(a.verb, [...(acts.get(a.verb) || []), a.crop]);
      else odd.push(small(t));
    }
    const parts = [...[...acts].map(([verb, crops]) => `${list(crops)} to ${verb}`), ...odd];
    if (all.length > 4) return `there’s ${parts.join(', ')}, and more after that`;
    return `there’s ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}` : parts[0]}`;
  }
  /** The day at a glance. halves: [{ field, titles }], one job a title. */
  function day({ when: which, scope, halves, late, done }) {
    const n = halves.reduce((sum, x) => sum + x.titles.length, 0), inPlace = scope === 'all' ? '' : scope === 'field' ? ' in the field' : ' in the nursery';
    const left = late ? `You also have ${many(late, 'job')} left from earlier days.` : '';
    if (!n) return join(done ? `You’re all done${inPlace} for ${which}.` : `Nothing’s planned${inPlace} for ${which}.`, left);
    const where = x => (x.field ? 'in the field' : 'in the nursery');
    const head = `You have ${many(n, 'job')}${inPlace} ${which}`;
    if (halves.length === 1) return join(`${head}${inPlace || n === 1 ? '' : `, all ${where(halves[0])}`}.`, `${cap(work(halves[0].titles))}.`, left);
    return join(`${head}, ${halves.map(x => `${n0(x.titles.length)} ${where(x)}`).join(' and ')}.`, ...halves.map(x => `${cap(where(x))}, ${work(x.titles)}.`), left);
  }
  /** Jobs read one by one. rows: [{ title, it, where, plants, part }]; `more`: how many follow them. */
  function jobs(rows, { more = 0, from = 0 } = {}) {
    const said = rows.map((r, i) => {
      const a = act(r.title), lead = i ? 'Then ' : from ? 'Next, ' : rows.length + more > 1 ? 'First, ' : '';
      const what = `${lead}${a ? `${a.verb} ${r.it}` : small(r.title)}`;
      return cap(`${what}${r.plants ? `, ${many(r.plants, 'plant')},` : ''}${r.where ? ' ' + r.where : ''}.${r.part ? ' That one’s partly done.' : ''}`);
    });
    return join(...said, more ? `There ${more === 1 ? 'is one more' : `are ${n0(more)} more`} after that.` : '');
  }
  const next = (title, due, today) =>
    due < today ? `The next one up is ${toDo(title)}. It was due ${when(due, today)}.` : `Next up is ${toDo(title)}, ${when(due, today)}.`;

  // ── what needs the grower ──
  function needs({ list: items, lateCount, nextJob, today }) {
    const first = items.find(x => x.kind === 'late'), out = [];
    if (first) {
      out.push(lateCount === 1
        ? `One job is running late: ${toDo(first.title)}, which was due ${when(first.day, today)}.`
        : `${n0(lateCount)} jobs are running late. The oldest is ${toDo(first.title)}, which was due ${when(first.day, today)}.`);
    } else out.push(nextJob ? `Nothing’s late. ${next(nextJob.title, nextJob.due, today)}` : 'Nothing’s late, and there’s nothing waiting on you.');
    for (const x of items.filter(i => i !== first).slice(0, first ? 2 : 3)) out.push(need(x, today));
    return join(...out);
  }
  function need(x, today) {
    if (x.kind === 'settle') {
      return x.count === 1
        ? 'One spot on the map needs sorting out: a bed is booked twice, or a planting is longer than its bed.'
        : `${n0(x.count)} spots on the map need sorting out, where a bed is booked twice or a planting is longer than its bed.`;
    }
    if (x.kind === 'seed') {
      return `You’re ${amount(x.short, x.unit)} short of ${x.variety.name} for the sowing ${x.day < today ? 'that was due ' : ''}${when(x.day, today)}${x.onOrder ? `, with ${x.unit === 'g' ? amount(x.onOrder, x.unit) : n0(x.onOrder)} on order` : ''}.`;
    }
    if (x.kind === 'early') {
      return `In ${x.garden}, ${x.what} ${x.beds === 1 ? 'is' : 'are'} planned to go in ${many(x.days, 'day')} early, ${when(x.day, today)}. ${x.frost ? `The last frost there is ${when(x.to, today, { on: false })}` : `It’s safe there from ${when(x.to, today, { on: false })}`}.`;
    }
    return gaps({ count: x.count, longest: bed(x.garden, x.bed), days: x.longestDays, full: x.full, date: x.date }, today);
  }
  function gaps({ count, longest, days, full, date }, today) {
    if (!count) return 'No bed stands open for a month this summer.';
    const open = full ? 'open all summer' : `open for ${many(days, 'day')} from ${when(date, today, { on: false })}`;
    return count === 1
      ? `One bed has a gap this summer: ${longest}, ${open}.`
      : `${n0(count)} beds stand open for a month or more this summer. The longest is ${longest}, ${open}.`;
  }

  // ── one planting ──
  /** what: the planting, "Juniper Rose tomato"; first, last, field, sow: its dates in the plan, as days ("2027-06-18"). */
  function ready({ what, first, last, field, sow }, today) {
    if (!first || !last) return `There are no picking dates for the ${what} yet.`;
    const to = day => when(day, today, { on: false });
    if (last < today) return `By the plan, picking the ${what} finished ${when(last, today)}.`;
    if (first <= today) return `The ${what} should be ready now. The plan has you picking until ${to(last)}.`;
    const goes = field && field >= today ? (sow && sow >= today && sow < field ? `It gets sown ${when(sow, today)} and goes in ${when(field, today)}.` : `It goes in ${when(field, today)}.`) : '';
    return join(`The ${what} should be ready ${when(first, today)}, and you’ll be picking until ${to(last)}.`, goes);
  }
  const plants = ({ count, feet, apart }) =>
    `There ${count === 1 ? 'is' : 'are'} ${many(count, 'plant')}${feet ? ` in ${feet} feet of bed` : ''}${apart ? `${feet ? ',' : ''} ${apart} ${apart === 1 ? 'inch' : 'inches'} apart` : ''}.`;
  function after({ stays, until, next: then, day: goes, gap, free }, today) {
    const on = d => when(d, today), to = d => when(d, today, { on: false });
    if (stays) return join(`The ${stays} stays in that bed ${until ? `until ${to(until)}` : 'all season'}.`, then && `After that, ${then} goes in ${on(goes)}.`);
    if (then) return `${cap(then)} goes in next, ${on(goes)}. That’s ${many(gap, 'day')} after the last picking.`;
    return free ? `Nothing’s planned after it. The bed is free from ${to(free)}.` : 'Nothing’s planned after it.';
  }
  /** One variety's seed against its next sowing. row: { unit, onHand, onOrder, next: { day, need, short, unknown } }. */
  function seed(name, row, today, asked) {
    if (!row) return `I don’t have a seed count for ${name} yet.`;
    const { unit, onHand, onOrder, next: sowing } = row, order = onOrder ? `You have ${amount(onOrder, unit)} on order.` : '';
    const have = onHand ? `You have ${amount(onHand, unit)} of ${name}` : `You have no ${name} seed on hand`;
    if (!sowing) return join(asked && onHand ? 'Yes.' : '', `${have}, and no sowing is waiting for it.`, order);
    if (sowing.unknown) return join(`${have}, but I can’t tell what the next sowing needs. Take a look in Seed library.`, order);
    const needs = `the sowing ${sowing.day < today ? 'that was due ' : ''}${when(sowing.day, today)} needs ${unit === 'g' ? amount(sowing.need, unit) : n0(sowing.need)}`;
    if (sowing.short > 0) return join(asked ? 'Not quite.' : '', `${have}, and ${needs}, so you’re ${unit === 'g' ? amount(sowing.short, unit) : n0(sowing.short)} short.`, order);
    return join(asked ? 'Yes, you have enough.' : '', `${have}, and ${needs}${asked ? '' : ', so you’re covered'}.`, order);
  }
  /** What the seed records answer when it is not one variety's count. */
  function stock(reply, today) {
    const { status, variety, summary, choices } = reply;
    if (status === 'stock') return summary.length ? join(...summary.map(row => seed(variety, row, today))) : seed(variety, null, today);
    if (status === 'variety') return choices.length ? `Which one do you mean: ${choices.slice(0, 4).map(c => c.name).join(', ').replace(/, ([^,]+)$/, ' or $1')}?` : 'I don’t have that variety. Check the name and try me again.';
    if (status === 'check_lots') return `Something’s off in the lot records${variety ? ` for ${variety}` : ''}. Take a look in Seed library.`;
    if (status === 'material') return `${variety || 'That one'} isn’t grown from seed in the plan. Take a look in Seed library.`;
    return 'I can’t get to the seed counts right now.';
  }
  /** What a bed holds. crops: [{ name, plants, first, last }]. */
  function holds({ garden, name, crops, resting }, date, today) {
    const now = date === today, spot = bed(garden, name), on = now ? '' : `${cap(when(date, today))}, `;
    if (!crops.length) return cap(`${on}${spot} ${resting ? 'is turning over' : 'has nothing planned'}${now && !resting ? ' right now' : ''}.`);
    const picks = c => {
      if (!c.first || !c.last || c.last < today) return '';
      const to = when(c.last, today, { on: false });
      return `${crops.length > 1 ? `The ${c.name}` : 'It'} ${c.first <= today ? `should be ready to pick, until ${to}` : `should be ready ${when(c.first, today)}, with picking until ${to}`}.`;
    };
    return join(cap(`${on}${spot} has ${list(crops.map(c => (c.plants ? `${many(c.plants, 'plant')} of ` : '') + c.name))}.`), ...crops.slice(0, 2).map(picks));
  }
  /** What a house holds. beds: [{ bed, names }]. */
  function house(name, beds, date, today) {
    const each = beds.slice(0, 5).map(b => `${numbered(b.bed) ? 'bed ' : ''}${b.bed} has ${b.names.length > 3 ? `${b.names.slice(0, 2).join(', ')} and ${b.names.length - 2} more` : list(b.names)}`);
    return cap(`${date === today ? '' : `${when(date, today)}, `}in ${name}, ${each[0]}. ${each.slice(1).map(s => cap(s) + '.').join(' ')}${beds.length > 5 ? ` The other ${n0(beds.length - 5)} are on the screen.` : ''}`.trim());
  }

  // ── a change, before and after it is saved ──
  const ask = (said, warn) => join(ended(said), ended(warn), warn ? 'Do you still want me to save it?' : 'Want me to save it?');
  /** "8 lb" is left to clean(); a count takes its plural: "3 bunches of", "30 of the". */
  function lot(qty, what) {
    const [, n, unit] = /^(\S+) (.+)$/.exec(qty) || [], one = Number(n) === 1;
    if (unit === 'each') return one ? `one ${what}` : `${n} of the ${what}`;
    return `${!unit || one || /^(?:lb|oz|g|seeds)$|s$/.test(unit) ? qty : `${n} ${unit}${/(?:ch|sh|x)$/.test(unit) ? 'es' : 's'}`} of ${what}`;
  }
  /** What she asks when she can't tell which one is meant: the heading of the choices, as a question. */
  const which = heading => ({
    'Which task?': 'Which job do you mean?', 'Which planting?': 'Which planting do you mean?', 'Which variety?': 'Which variety do you mean?', 'Which lot?': 'Which lot did you count?', 'Which day?': 'Which day should it go in?',
    'Check the variety and unit': 'I couldn’t match that variety. Which one is it?'
  })[heading] || heading;
  const picked = ({ amount: qty, variety, product, where, day: on, warn }, today) =>
    ask(`That’s ${lot(qty, kind(variety, product))} from ${place(where)}${on && on !== today ? `, picked ${when(on, today)}` : ''}`, warn);
  /** A harvest put right: { name, where, day, from, to, culls }, its amount as it stands and as it should be. */
  const amended = ({ name, where, day: on, from, to, culls }, today) =>
    ask(`That changes the ${small(name)}${culls ? ' culls' : ''} from ${place(where)}${on !== today ? `, picked ${when(on, today)},` : ''} from ${from} to ${to}`, '');
  const counted = ({ amount: qty, variety, lot: number, warn }) => ask(`That makes ${qty} of ${variety} on hand${number ? `, in lot ${number}` : ''}`, warn);
  /** Work the grower says is done. where: the bed it is in, or `sow`: the bed it is for. */
  function finished({ title, name, where, sow, plantings, due, day: on, warn }, today) {
    const a = act(title), past = on && on !== today;
    const said = a ? `So ${past ? `you ${a.did}` : `you’ve ${a.done}`} the ${kind(name, a.crop)}` : `So this is done: ${small(title)}`;
    return ask(
      join(
        `${said}${where ? ` ${sow ? 'for' : 'in'} ${places(where)}` : ''}${plantings > 1 ? `, all ${plantings} plantings` : ''}${past ? `, ${when(on, today)}` : ''}.`,
        due && due !== today ? `That was planned for ${when(due, today, { on: false })}.` : ''
      ),
      warn
    );
  }
  /** A change that only a press can save. rows: what the review shows, as [label, value]. */
  function changed({ kind: change, heading, rows, warn }, today) {
    const has = Object.fromEntries(rows), [title = '', name = ''] = String(rows[0]?.[0] || '').split(' · '), a = act(title);
    const job = a ? `the job to ${a.verb} the ${kind(name, a.crop)}` : 'that job', at = has.Location ? ` in ${places(has.Location)}` : '';
    const day = label => (E.validDate(new Date(label)) ? when(new Date(label), today) : 'on ' + label);
    const moves = rows.filter(([, v]) => / → /.test(v)).map(([label, v]) => `the ${small(label)} from ${v.replace(' → ', ' to ')}`);
    const said = has['New due date'] ? `That moves ${job} to ${day(has['New due date']).replace(/^on /, '')}`
      : change === 'skipTask' ? `That takes ${job} off the list without marking it done`
      : has['New note'] ? `That puts a note on ${job}: ${has['New note']}`
      : has.Job ? `That puts a job on the walk for ${place(has.Bed)}, due ${day(has.Due)}: ${has.Job}`
      : has['New use'] ? `That marks the ${kind(title, rows[0][1])}${at} as ${has['New use']}`
      : has['Tape lines'] ? `That makes it ${many(+has['Tape lines'], 'line')} of tape${at}`
      : moves.length ? `That changes ${list(moves)}${at ? `,${at}` : ''}`
      : heading;
    return join(ended(said), ended(warn), 'Press Confirm if that’s right.');
  }
  /** A planting shown on another day, before the press. from, to: the day it goes in, before and after; was, first: its first picking, before and after. */
  function moves({ what, from, to, was, first, warn }, today) {
    const on = d => when(d, today, { on: false });
    const pick = !first ? '' : first === was ? `The first picking stays ${on(first)}.` : `The first picking moves to ${on(first)}.`;
    return join(`That moves the ${what} from ${on(from)} to ${on(to)}.`, pick, ...String(warn || '').split('\n').map(ended), 'Press Move it if that’s right.');
  }
  const saved = kind => ({
    move: 'Moved.',
    harvest: 'Saved. It’s in the harvest log.', amend: 'Saved. The harvest log has the new amount.', count: 'Saved. That’s your new seed count.', done: 'Got it, that one’s done.'
  })[kind] || 'Okay, that’s saved.';

  // ── showing a grower around (js/tour.js): on her card and aloud, the same sentence ──
  const tour = {
    offer: 'Want me to show you around? It’s five presses, and nothing you do is saved.',
    tick: 'These are today’s jobs. When you’ve done one, tick it off here.',
    undo: 'If you tick the wrong one, press Undo and it comes right back.',
    map: 'Now press Map, and you’ll see the whole farm.',
    garden: 'Press a garden to see its beds up close.',
    harvest: 'Last one. Press Harvest to see what you’ll be picking.',
    end: 'That’s what you’ll use every day. Pick a page and I’ll show you that one too.',
    another: 'Want to see another one? Pick a page, or stop here for today.',
    all: 'That’s everything I wanted to show you. Come back and look around any time.',
    planRows: 'This is your whole season. Every row is a bed, and every bar is a crop growing in it.',
    planBar: 'The dark end of a bar is when you’ll be picking.',
    planRoom: 'Open Ground finds the beds with room for one more crop.',
    nurseryDays: 'Pick a day, and you’ll see what there is to sow.',
    nurseryTray: 'Each tray tells you what goes in it, and how much seed it takes.',
    nurseryShort: 'If you’re going to run short of seed, I’ll tell you up here.',
    housesNow: 'Every house shows how warm it is inside right now.',
    housesNight: 'And here’s how cold each house should get tonight.',
    fieldMap: 'This is all your ground outside. Anything in orange needs water.',
    fieldFirst: 'The beds that need you most are at the top of the list.',
    waterStart: 'Start here. Pick the beds one valve waters, and I’ll work out the minutes with you.',
    waterGarden: 'Every garden shows how wet its soil is, and how the week should go.',
    waterWeek: 'When the minutes look right to you, approve the whole week here.',
    seedRow: 'Every variety has a bar that shows if you’ve got enough seed.',
    seedCount: 'When you’ve counted a packet, put the number in here.',
    seedShort: 'Press here to see only the seed you still need to buy.'
  };

  // ── figures, dates and signs as words ──
  const MONTHS = 'January February March April May June July August September October November December'.split(' ');
  const UNITS = [
    [/\brow-ft\b/gi, 'row feet'],
    [/\b(\d[\d,]*(?:\.\d+)?)\s*lbs?\b/gi, 'pound', 'pounds'],
    [/\b(\d[\d,]*(?:\.\d+)?)\s*ft\b/gi, 'foot', 'feet'],
    [/\b(\d[\d,]*(?:\.\d+)?)\s*oz\b/gi, 'ounce', 'ounces'],
    [/\b(\d[\d,]*(?:\.\d+)?)\s*g\b/g, 'gram', 'grams'],
    // "in" is inches only with its period, or before a word that measures: "7 in the nursery" is seven jobs
    [/\b(\d[\d,]*(?:\.\d+)?)\s*in(?:\.(?= [a-z]|[,;:)])|(?=\.?$|[,;:)]| (?:apart|wide|long|deep|tall|high|spacing)\b))/g, 'inch', 'inches']
  ];
  /** Text that was written for the screen, made fit to be said. */
  function clean(text, planYear) {
    let s = String(text ?? '').trim();
    s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y, mo, d) => (MONTHS[mo - 1] && +d >= 1 && +d <= 31 ? `${MONTHS[mo - 1]} ${+d}${planYear && +y !== planYear ? ', ' + y : ''}` : m));
    s = s.replace(/\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?\s+(\d{1,2})\b/g, (m, mon, d) => `${MONTHS.find(x => x.startsWith(mon.slice(0, 3)))} ${+d}`);
    for (const [sign, one, more] of UNITS) s = s.replace(sign, more ? (m, n) => `${n} ${+n === 1 ? one : more}` : one);
    return s
      .replace(/\s*°\s*F\b/gi, ' degrees')
      .replace(/\s*→\s*/g, ' to ')
      .replace(/(\d)\s*[–—]\s*(?=[A-Z]?[a-z]* ?\d)/g, '$1 to ')
      .replace(/\s*[–—]\s*/g, ', ')
      .replace(/\s*·\s*/g, ', ')
      .replace(/(\d)\s*×\s*(?=\d)/g, '$1 by ')
      .replace(/\s*\+\s*(\d+) more\b/g, ' and $1 more')
      .replace(/,\s*,+/g, ', ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  /** Lines written for the screen, one after another, as sentences: "Bed 1 · Held" is said "Bed 1: Held." */
  const lines = all => join(...all.map(line => ended(String(line).replace(' · ', ': '))));

  // Her voice takes this many characters at once (worker/lrf-plan-sync.js), and the device's own voice reads anything longer.
  const LIMIT = 480, REST = ' The rest is on the screen.';
  /** A list that is too long for her voice stops at the end of a sentence. What waits for a yes is never cut. */
  const short = say => (...args) => {
    const text = say(...args);
    return clean(text).length <= LIMIT ? text : text.slice(0, LIMIT - REST.length - 20).replace(/([.?])\s[^.?]*$/, '$1') + REST;
  };

  return { when, bed, places, place, crop, kind, list, day, next, jobs: short(jobs), needs: short(needs), holds: short(holds), house: short(house), lines: short(lines), gaps, ready, plants, after, seed, stock, which, picked, counted, amended, finished, changed, moves, saved, tour, clean };
});
