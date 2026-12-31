/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Today (#1299), on a computer and on a phone: the week as seven keys, the day's totals, and its jobs, late ones first. A total pressed
 * shows the jobs it adds up; a job pressed opens its card, with everything that can be done with it. What stands on the page, and what a
 * press records, is LRFSowView.desk's (js/sowview.js), as on the Nursery's This week: this file only draws. A key with `data-act` is
 * answered there, so a job reads and records the same on every page.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, Cards = root.LRFTodayCards, Farm = root.LRFTodayFarm, Arrange = root.LRFTodayArrange, PutOff = root.LRFTodayPutOff, T = root.LRFTrays;
  const { h, num, day } = UI;
  const Done = root.LRFTodayDone;
  const Desk = () => root.LRFSowView.desk;
  /** On a helper's own phone (js/crewapp.js) a job is said and recorded their way: js/crewtoday.js. Null in the grower's own planner. */
  const Crew = () => (App.crew ? root.LRFCrewToday : null);
  const pageNow = () => (App.crew ? Crew().page(Desk().page()) : Desk().page());
  const d = iso => E.s2d(iso);
  const plus = (iso, n) => E.d2s(E.addDays(d(iso), n));
  const diff = (a, b) => E.dayDiff(d(a), d(b));
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
  const jobs = n => plural(n, 'job');
  const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
  const whole = n => Math.ceil(n - 1e-9);
  const list = words => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);
  const phone = () => document.body.classList.contains('phone');
  /** A large screen has the whole farm on the day; a tablet has room for one card beside the jobs. */
  const large = () => !phone() && innerWidth >= 2400, tablet = () => !phone() && innerWidth < 1400;
  const isOpen = t => t.state === 'open' || t.state === 'part';
  const FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const weekday = iso => FULL[d(iso).getDay()];
  /** A day by its name within the week round today, else its weekday and date. */
  const dayWord = (iso, now) => (iso === plus(now, 1) ? 'tomorrow' : Math.abs(diff(iso, now)) < 7 ? weekday(iso) : `${UI.DAYS[d(iso).getDay()]}, ${day(d(iso))}`);
  /** A key answered by js/sowview.js, by its data. */
  const act = (words, data, opts) => {
    const key = P.key(words, null, opts);
    Object.assign(key.dataset, data);
    return key;
  };
  const withId = (el, id) => {
    el.id = id;
    return el;
  };

  const FULL_LIST = 8;    // jobs a laptop shows without scrolling; a shorter day goes on to the next ones
  const LATE_SHOWN = 4;   // more late jobs than this stand behind their total, so that today's own work stays in view

  // ── the kinds of work a day's totals add up ──
  /** id, what its figure counts (one, many), the words after the figure, and whether seed goes in. In the order they are drawn. */
  const WORK = [
    ['tray', 'tray', 'trays', 'to sow', true], ['sheet', 'sheet', 'sheets', 'to sow', true], ['potsow', 'pot', 'pots', 'to sow', true],
    ['pot', '', '', 'to pot up'], ['sun', 'crop', 'crops', 'to harden off'],
    ['out', 'bed', 'beds', 'to clear'],   // before planting: a bed is cleared before it is planted again
    ['plant', '', '', 'to plant out'], ['seed', 'bed', 'beds', 'to sow', true], ['move', 'container', 'containers', 'to move out']
  ];
  const WORK_OF = { live: 'tray', rockwool: 'sheet', potup: 'pot', harden: 'sun', plant: 'plant', direct: 'seed', move: 'move', out: 'out' };
  const workOf = t => WORK_OF[t.id] || (t.line.batch && t.line.batch.medium === 'pots' ? 'potsow' : 'tray');
  const groundKind = r => (r.tw ? 'tower' : r.ct ? 'container' : 'bed');
  const sum = (rows, of) => rows.reduce((n, t) => n + (of(t) || 0), 0);
  /** How much of one kind there is: [figure, words]. Trays shared by several sowings count once; what has no figure is counted in jobs. */
  function figureOf([id, one, many, words], rows) {
    const said = (n, a, b) => [n, [n === 1 ? a : b, words].filter(Boolean).join(' ')];
    if (id === 'seed' || id === 'out') {
      const ground = new Map(rows.flatMap(t => Desk().members(t)).map(m => [m.r.b.id, groundKind(m.r)])), kinds = [...new Set(ground.values())], word = kinds.length === 1 ? kinds[0] : 'place';
      if (ground.size) return said(ground.size, word, word + 's');
    }
    const fill = id === 'tray' || id === 'sheet' ? root.LRFSowView.fillFigures(rows) : null;
    const n = fill ? (id === 'tray' ? fill.trays : fill.sheets) : id === 'sun' ? new Set(rows.map(t => t.line.name)).size
      : id === 'move' ? root.LRFCrateJob.together(App.state.engine, rows.flatMap(t => Desk().members(t)))   // two crops moved on one day can stand in the same crates
      : whole(sum(rows, t => ({ potsow: t.line.batch && t.line.batch.cells, pot: t.line.pots, plant: t.line.plants }[id])));
    return n > 0 ? said(n, one, many) : said(rows.length, 'job', 'jobs');
  }
  const cropsOf = rows => [...new Set(rows.map(t => T.short(t.line.crop.name)))];
  const cropWords = rows => {
    const c = cropsOf(rows);
    return c.length < 3 ? c.join(' and ') : `${num(c.length)} crops`;
  };
  /** The day's totals, three at the most: what is late, each kind of work, what is done. What does not fit is one total, with its kinds named. */
  function sumsOf(m) {
    const kinds = WORK.map(w => ({ w, rows: m.own.filter(t => workOf(t) === w[0]) })).filter(x => x.rows.length)
      .map(({ w, rows }) => {
        const [n, words] = figureOf(w, rows);
        return { id: w[0], n, words, note: cropWords(rows), rows, look: w[4] ? 'sow' : null, verb: w[3].replace('to ', '') };
      });
    const late = m.late.length ? [{ id: 'late', n: m.late.length, words: m.late.length === 1 ? 'job late' : 'jobs late', note: `since ${diff(m.now, m.late[0].due) < 7 ? weekday(m.late[0].due) : day(d(m.late[0].due))}`, rows: m.late, look: 'late' }] : [];
    const all = [...late, ...kinds], left = m.own.length + m.house.filter(t => !t.done).length;
    if (all.length > 3) {
      const rest = all.splice(2), rows = rest.flatMap(x => x.rows);
      all.push({ id: 'rest', n: rows.length, words: 'more jobs', note: cap(rest.map(x => x.verb).join(', ')), rows });
    }
    if (m.done.length && all.length < 3) all.push({ id: 'done', n: m.done.length, words: m.done.length === 1 ? 'job done' : 'jobs done', note: left ? `${num(left)} left` : '', rows: m.done, look: 'done' });
    if (left || m.late.length || !(m.live || m.later)) return all;
    // nothing is left to do: the next days with work
    const days = [...new Set(m.next.map(t => t.due))].slice(0, 2);
    return [...all, ...days.map((k, i) => {
      const rows = m.next.filter(t => t.due === k);
      return { id: `day-${i}`, go: k, n: rows.length, words: `${rows.length === 1 ? 'job' : 'jobs'}${phone() ? ` ${dayWord(k, m.now)}` : ''}`, note: cap(dayWord(k, m.now)), rows };
    })].slice(0, 3);
  }

  // ── the head and the week ──
  function titleOf(m) {
    const at = d(m.day || m.week), year = at.getFullYear() === d(m.now).getFullYear() ? '' : `, ${at.getFullYear()}`;
    if (m.day) return `${phone() ? UI.DAYS[at.getDay()] : weekday(m.day)}, ${(phone() ? UI.MONTHS : MONTH)[at.getMonth()]} ${at.getDate()}${year}`;
    const end = d(plus(m.week, 6));
    return `${(phone() ? UI.MONTHS : MONTH)[at.getMonth()]} ${at.getDate()} to ${end.getMonth() === at.getMonth() ? '' : `${(phone() ? UI.MONTHS : MONTH)[end.getMonth()]} `}${end.getDate()}${year}`;
  }
  /** What the day or week on screen holds, in a few words: "4 left, 2 late". */
  function noteOf(m) {
    const left = m.own.length + m.house.filter(t => !t.done).length + (m.day && m.live ? root.LRFPestSay.jobs().length : 0), late = m.late.length;
    const words = !m.live && !m.later ? (m.done.length ? `${jobs(m.done.length)} done` : 'Nothing recorded') : left ? (m.done.length && m.live ? `${num(left)} left` : jobs(left)) : m.done.length ? 'All done' : 'No jobs';
    if (m.held?.length) return [words, late ? [', ', h('b.np-hot', `${num(late)} late`)] : '', `, ${num(m.held.length)} on hold`];
    return late ? [`${words}, `, h('b.np-hot', `${num(late)} late`)] : words;
  }
  const titleKey = m => h('button.np-title-key', { type: 'button', id: 'tkDate', 'aria-haspopup': 'dialog', title: 'Go to another day', dataset: { act: 'cal', hook: 'tasks-date' } }, titleOf(m), P.icon('down'));
  const stepKey = (m, by) => act('', { act: 'step', by: String(by), hook: 'tasks-step' }, { icon: by < 0 ? 'left' : 'right', look: 'white', label: `${by < 0 ? 'Back' : 'Forward'} one ${m.day ? 'day' : 'week'}` });
  const harvestKey = () => act('Record harvest', { act: 'harvest', hook: 'task-pick' }, { look: 'white', icon: 'harvest' });
  const moreKey = () => withId(act('', { act: 'more', hook: 'tasks-more' }, { look: 'white', icon: 'more', label: 'This season’s records' }), 'tkMore');
  /** How many cards that are not on the day ask for something. */
  function asksElsewhere(m) {
    const onDay = dayCards(m).map(c => c.id), away = id => !onDay.includes(id);
    return Farm.list(m.now).filter(c => c.needs && !onDay.includes(c.id)).length + (away('houses') && root.LRFClimateView.forToday()?.needs.length ? 1 : 0) + (away('water') && waterCard(m) ? 1 : 0);
  }
  // the day, what is done, the rest of the farm and the whole week are pages of Today, in the drawer (js/drawer.js). shown: which is on screen, whether the day has a page of what is done, and how much asks for something away from the day
  const shown = { view: 'day', done: true, need: 0 };
  function tell(m) {
    Object.assign(shown, { view: m.farm ? 'farm' : m.record && m.live ? 'done' : m.day ? 'day' : 'week', done: m.day === m.now && !App.crew, need: asksElsewhere(m) });
    root.LRFDrawer.draw();
  }
  root.LRFDrawer.own('today', () => ({
    tabs: [['day', 'The day'], shown.done ? ['done', 'Done'] : null, large() ? null : ['farm', 'Rest of the farm', { waits: shown.need ? String(shown.need) : '' }], ['week', 'Whole week']].filter(Boolean), view: shown.view,
    open: view => {
      if (Arrange.on()) {
        Arrange.stop();
        root.LRFSowView.render();
      }
      Desk().mode(view);
    }
  }));
  const arrangeKey = m => {
    const key = P.key('Arrange', () => Arrange.start(dayCards(m).map(c => c.id)), { look: 'white' });
    key.dataset.hook = 'arrange-open';
    key.id = 'tkArrange';
    return key;
  };
  const HELP = [
    ['tick', 'Finish a job', 'Press its circle', '[data-act="tick"]'],
    ['day', 'Put a job off', 'Press the three dots', '[data-act="open"] [data-icon="more"]'],
    ['harvest', 'Write down a harvest', 'Press Record Harvest', '[data-act="harvest"]'],
    ['clock', 'See another day', 'Press the day', '[data-act="day"]:not([aria-current]):not([aria-pressed="true"])'],
    ['arrange', 'Choose your widgets', 'Press Arrange', '#tkArrange']
  ];
  function headOf(m) {
    if (phone() && m.record) return P.phoneHead(titleKey(m), { note: Done.titleOf(m), back: () => Desk().show(m.now, T.monday(m.now)) });
    if (phone()) {
      const scout = App.crew ? (m.day === m.now ? Crew().addKey() : null) : m.day === m.now ? root.LRFScoutGuide.phoneKey(!!m.open) : root.LRFScoutGuide.markKey();
      return P.phoneHead(titleKey(m), { note: noteOf(m), scout, keys: act('Week', { act: 'mode', mode: m.day ? 'week' : 'day', hook: 'tasks-mode' }, { look: 'white', on: !m.day }) });
    }
    tell(m);
    return P.head([titleKey(m), root.LRFPageHelp.key('On Today', HELP)], {
      keys: m.farm ? (tablet() ? null : arrangeKey(m)) : [harvestKey(), m.framed ? null : withId(act('Print', { act: 'print' }, { look: 'white' }), 'wkPrint'), m.live && m.day && !m.record && !tablet() ? arrangeKey(m) : null, moreKey(),
        h('div.np-trio', stepKey(m, -1), withId(act('Today', { act: 'today' }, { look: 'white' }), 'wkToday'), stepKey(m, 1))] });
  }
  /** A day's jobs by the kind of work, in the order the totals have them: [[5, 'to sow'], [9, 'to plant out']]. Past two kinds, the largest and the rest. */
  function heldOf(rows) {
    const by = new Map();
    for (const w of WORK) for (const t of rows) if (workOf(t) === w[0]) by.set(w[3], (by.get(w[3]) || 0) + 1);
    const kinds = [...by].map(([words, n]) => [n, words]);
    if (kinds.length < 3) return kinds;
    const top = kinds.reduce((a, b) => (b[0] > a[0] ? b : a)), rest = rows.length - top[0];
    return [top, [rest, rest === 1 ? 'more job' : 'more jobs']];
  }
  /** The seven days: what each holds, in words. Today counts its own work; late work stands on the day it was due. */
  function stripOf(m) {
    return P.week('tkDays', m.cells.slice(0, large() && m.day ? 14 : 7).map(c => {
      const past = c.day < m.now, late = past && !!c.late, n = c.rows.length;
      const said = `${weekday(c.day)} ${day(d(c.day))}: ${past ? `${num(c.done)} done${c.late ? `, ${num(c.late)} late` : ''}` : `${num(c.open)} to do${c.done ? `, ${num(c.done)} done` : ''}`}`;
      if (m.record && m.live && c.today) {
        const { done, left } = Done.counts(m), held = [done ? [done, 'done'] : null, left ? [left, 'waiting'] : null].filter(Boolean);
        if (held.length) return { day: c.day, name: weekday(c.day), date: d(c.day).getDate(), held, brief: `${num(done)} done`, busy: n, pics: phone() ? null : tiles(c.rows, 3), said, now: true, on: true, data: { act: 'day', hook: 'tasks-day' } };
      }
      return { day: c.day, name: weekday(c.day), date: d(c.day).getDate(), held: late ? [[n, 'late']] : heldOf(c.rows), brief: late ? `${num(n)} late` : n ? jobs(n) : c.done ? `${num(c.done)} done` : 'No jobs',
        busy: n, pics: phone() ? null : tiles(c.rows, 3), said, late, none: !(n || c.done), now: c.today, on: c.day === m.day, data: { act: 'day', hook: 'tasks-day' } };
    }));
  }

  // ── the totals ──
  const thumb = l => ({ varietyId: l.variety && l.variety.id, cropId: l.crop.id, color: App.state.engine.cropColor(l.crop), label: l.name });
  function tiles(rows, most) {
    const seen = new Map();
    for (const t of rows) seen.set(t.line.variety ? t.line.variety.id : 'c:' + t.line.crop.id, t.line);
    return [...seen.values()].slice(0, most).map(l => P.tile(thumb(l)));
  }
  const stack = (rows, most) => h('span.np-stack', { 'aria-hidden': 'true' }, tiles(rows, most));
  /** opens: the total of what is done opens the page of it, where the day has one. */
  function sumsEl(sums, work, opens) {
    if (!sums.length) return null;
    return h('div.np-sums', { 'data-n': sums.length }, sums.map(x => h('button', { type: 'button', 'aria-pressed': x.go || (x.id === 'done' && opens) ? null : String(work === x.id), 'data-look': x.look,
      dataset: x.go ? { act: 'day', day: x.go, hook: 'tasks-next' } : x.id === 'done' && opens ? { act: 'mode', mode: 'done', hook: 'tasks-done-sum' } : x.id === 'late' ? { act: 'work', work: x.id, hook: 'tasks-late' } : { act: 'work', work: x.id, hook: 'tasks-sum' } },
      h('b', num(x.n)), h('span', h('span', x.words), x.note ? h('small', x.note) : null), phone() || x.id === 'rest' ? null : stack(x.rows, sums.length > 2 ? 2 : 3))));
  }

  // ── a job's line ──
  /** How much a job is: [figure, what it counts]. */
  function amountOf(t) {
    const l = t.line, mine = Desk().members(t), of = (n, one, many) => [num(n), n === 1 ? one : many || one + 's'];
    if (t.id === 'live') return of(whole(l.trays), 'tray');
    if (t.id === 'direct') {
      const ft = Math.round(sum(mine, m => (m.r.ct ? 0 : m.r.physicalLength))), crates = root.LRFCrateJob.together(App.state.engine, mine);
      return ft ? [num(ft), 'ft'] : crates ? of(crates, 'container') : of(sum(mine, m => m.r.plants), 'plant');
    }
    if (t.sow) {
      const b = l.batch;
      if (!b) return of(sum(mine, m => m.r.cells), 'cell');
      if (b.medium === 'pots') return of(l.state === 'part' ? l.openCells : b.cells, 'pot');
      if (l.group && l.groupLines.length > 1 && Number.isInteger(b.rowsSown)) return of(b.rowsSown - (l.rowsIn || 0), 'row');
      return of(whole(b.trays), l.kind === 'rockwool' ? 'sheet' : 'tray');
    }
    if (t.id === 'potup') return of(l.pots, 'pot');
    if (t.id === 'harden') {
      const load = Desk().carried(t);
      return load ? of(load.ids.length, load.word) : whole(l.trays) ? of(whole(l.trays), 'tray') : of(l.pots, 'pot');
    }
    if (t.id === 'move') return of(l.containers, 'container');
    if (t.id === 'out') {
      const ground = new Map(mine.map(m => [m.r.b.id, groundKind(m.r)])), kinds = [...new Set(ground.values())];
      return ground.size ? of(ground.size, kinds.length === 1 ? kinds[0] : 'place') : ['', ''];
    }
    const words = Desk().amountText(whole(l.plants), l.stock ? l.stock.unit : 'plants').split(' ');
    return [words[0], words.slice(1).join(' ')];
  }
  const nameOf = t => (t.id === 'out' ? t.title : `${Desk().verb(t)} ${t.line.variety ? t.line.name : T.short(t.line.crop.name)}`);
  const placeOf = t => Desk().place(t);
  const underOf = t => [t.id === 'out' ? '' : t.line.variety ? T.short(t.line.crop.name) : phone() ? '' : 'no variety chosen', placeOf(t)].filter(Boolean).join(', ');
  const lateOf = (t, m) => (isOpen(t) && t.due < m.now ? `${plural(diff(m.now, t.due), 'day')} late` : '');
  /**
   * The seed a job is short of: { short, have, need, unit, jobs, item }, or null. Jobs of one day that take the same seed are short together,
   * so each of them says what the day is short of. A variety with no seed entered at all is not called short; its card says so.
   */
  function shortOf(t, m) {
    const seed = isOpen(t) ? Desk().seed(t, m.stock) : null;
    if (!seed || !seed.entered) return null;
    const day = m.shorts.find(x => x.item.stockKey === t.line.stockKey && x.item.stockUnit === t.line.stockUnit && t.due === m.day), n = day ? m.own.filter(x => x.line.stockKey === t.line.stockKey).length : 1;
    if (day && n > 1) return { short: day.item.short, have: day.item.onHand, need: day.item.need, ordered: seed.ordered, unit: seed.unit, jobs: n };
    return seed.have + 1e-9 < seed.need ? { ...seed, short: seed.need - seed.have, jobs: 1 } : null;
  }
  const PART = /recorded|skipped|seeds sown/;   // the note that says how much of a job is done
  /** What sets a job apart, the most pressing first: { words, look, share }. `look`: hot needs the grower now, amb is worth a look. */
  function marksOf(t, m) {
    const out = [], says = Desk().says(t), short = shortOf(t, m), l = t.line;
    if (says.flag) out.push({ words: says.flag, look: says.full ? 'amb' : 'hot', full: says.full });
    if (short) out.push({ words: `${Desk().amountText(short.short, short.unit)} short${short.jobs > 1 ? ` for ${num(short.jobs)} jobs` : ''}`, look: 'hot', share: short.have / short.need });
    else if (!t.sow && Desk().short(t, m.stock)) out.push({ words: Desk().short(t, m.stock), look: 'hot' });
    if (l.state === 'part') {
      const done = l.members.length - l.open.length;
      out.push({ words: says.notes.find(x => PART.test(x)) || '', share: done / l.members.length });
    } else if (l.begun) out.push({ words: says.notes.find(x => PART.test(x)) || '', share: l.part / l.amount });
    if (t.sow && l.group && l.groupLines.length > 1) out.push({ words: Desk().slot(t) });
    const load = !t.sow && Desk().carried(t);
    if (load && / shared /.test(` ${load.text} `)) out.push({ words: load.text.split(' · ').pop() });
    for (const x of says.notes) if (!PART.test(x)) out.push({ words: x });
    if (says.note) out.push({ words: `“${says.note}”` });
    return out;
  }
  const bar = x => (x.share == null ? null : h('i', { 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.round(100 * Math.min(1, x.share))}%` } })));
  const markEl = x => h('span.np-do-mark', { 'data-look': x.look, title: x.full || null }, bar(x), x.words);
  const lateTag = words => h('span.np-late-tag', words);
  const ring = (t, checked) => h('button.np-ring', { type: 'button', role: 'checkbox', 'aria-checked': String(checked), 'aria-label': `${nameOf(t)}, ${underOf(t)}`, dataset: { act: 'tick', hook: 'tasks-tick' } }, h('i', P.icon('tick')));
  /**
   * On a phone a sowing in trays is told by its tray: its rows in the color of the crop, and those of the others it shares the tray with paler.
   * Null where nothing goes in a tray. A last tray that is only begun has its bare rows only where it is the one tray there is.
   */
  function trayOf(t) {
    const l = t.line, b = l.batch, own = App.state.engine.cropColor(l.crop);
    if (t.id === 'live') return P.trayPic([{ color: own, share: 1 }]);
    if (!t.sow || !b || b.medium === 'pots') return null;
    const rows = b.tray?.rows || 0, mates = l.group && l.groupLines.length > 1 ? l.groupLines : [l], least = 1 / 9;   // a sowing of a few cells still shows one row
    if (mates.length === 1 || !rows) return P.trayPic([{ color: own, share: rows && b.rowsSown < rows ? Math.max(least, b.rowsSown / rows) : 1 }]);
    const all = Math.max(rows, sum(mates, x => x.batch.rowsSown || 0));
    return P.trayPic(mates.map(x => ({ color: x.key === l.key ? own : `color-mix(in srgb, ${App.state.engine.cropColor(x.crop)} 45%, #fff)`, share: Math.max(least, (x.batch.rowsSown || 0) / all) })));
  }
  // ── the job Scout asks about, large ──
  /** The jobs she asks about now, on the day itself; none on another day or in the whole week. */
  const askedOf = m => (m.live && m.day && m.asked.size ? m.jobs.filter(t => m.asked.has(t.key) && isOpen(t)) : []);
  /** Is anything asked about now, a job or a picking (js/scoutpick.js)? */
  const asking = m => askedOf(m).length > 0 || (m.live && !!m.day && root.LRFScoutPick.up(m.asked));
  /** What several jobs come to: [figure, what it counts], or nothing where the title has it already. */
  function askedSum(ts) {
    const id = workOf(ts[0]), amounts = ts.map(amountOf), one = words => words.replace(/s$/, '');
    if (['tray', 'sheet', 'seed', 'out'].includes(id)) {   // trays and beds that several share count once
      const [n, words] = figureOf([...WORK.find(w => w[0] === id).slice(0, 3), ''], ts);
      return /^(?:job|container)/.test(words) ? [] : [num(n), words];
    }
    const unit = one(amounts[0][1]), n = amounts.every(a => one(a[1]) === unit) ? sum(amounts, a => Number(a[0].replace(/,/g, ''))) : 0;
    return n > 0 && unit !== 'container' ? [num(n), n === 1 ? unit : `${unit}s`] : [];
  }
  /** One bed by its name in full, "Shade House bed 2"; several as the list has them. */
  function askedPlace(t) {
    const beds = new Map(Desk().members(t).map(m => [m.r.b.id, m.r])), [r] = beds.values();
    return beds.size === 1 ? `${r.g.name}${/^\d/.test(r.b.bed) ? ' bed' : ''} ${r.b.bed}` : placeOf(t);
  }
  function askedEl(ts, m) {
    const [t] = ts, late = lateOf(t, m), short = x => T.short(x.line.crop.name);
    if (ts.length > 1) {
      const names = [...new Set(ts.map(x => (x.line.variety ? x.line.name : short(x))))], rest = names.length - 2;
      return root.LRFTodayAsked.block(ts, { title: `${Desk().verb(t)} ${root.LRFScoutGuide.about(ts).what}`, n: askedSum(ts).join(' '), where: rest > 1 ? `${names.slice(0, 2).join(', ')} and ${num(rest)} more` : list(names), late });
    }
    const crop = t.id === 'out' || !t.line.variety || t.line.name.toLowerCase().includes(short(t).toLowerCase()) ? '' : short(t), place = askedPlace(t);
    const cells = t.sow && t.id !== 'direct' ? root.LRFTrayMapView.traysFor([t.key], 0)?.cells : 0, beds = Desk().beds(t);
    return root.LRFTodayAsked.block(ts, { title: nameOf(t), n: amountOf(t).filter(Boolean).join(' '), of: cells ? `of ${num(cells)} cells` : crop ? `of ${root.LRFScoutGuide.cropOf(t)}` : '', where: cells && crop ? `${crop} for ${place}` : place, late, bed: beds.length === 1 ? beds[0] : null });
  }
  const lineData = t => ({ line: t.key, kind: t.id, state: t.state, due: t.due, hook: 'tasks-row' });
  function rowEl(t, m, next) {
    const on = m.open === t.key, late = lateOf(t, m), marks = next ? [] : marksOf(t, m), [n, unit] = amountOf(t), small = phone();
    const sub = App.crew ? Crew().under(t) : small && late ? h('small.np-hot', late) : small && marks[0] && marks[0].look ? h('small', { 'data-look': marks[0].look }, marks[0].words) : small && asking(m) ? null : h('small', underOf(t));
    return h('div.np-do', { dataset: { ...lineData(t), ...(next ? { next: '1' } : {}) }, 'data-on': on },
      next ? null : App.crew && !Crew().can(t, m.now) ? h('span.np-crew-noring') : ring(t, false),
      h('button.np-do-open', { type: 'button', 'aria-expanded': String(on), dataset: { act: 'open', hook: 'tasks-open' } }, (small && trayOf(t)) || P.tile(thumb(t.line)),
        h('span.np-do-name', h('b', nameOf(t)), sub), h('span.np-do-n', h('b', n), unit ? ` ${unit}` : ''),
        small ? (next ? h('span.np-do-how', cap(dayWord(t.due, m.now))) : null) : h('span.np-do-how', next ? cap(dayWord(t.due, m.now)) : [late ? lateTag(late) : null, marks.filter(x => !late || x.look).slice(0, 1).map(x => markEl(late ? { ...x, share: null } : x))]), small ? null : P.icon('more')),
      m.said && m.said.key === t.key ? h('p.np-hot', { role: 'status', dataset: { hook: 'tasks-said' } }, h('b', m.said.word), ` ${m.said.text}`) : null);
  }
  /** A done job: when, and the way back. `press`: one of the presses that recorded it, where there was more than one (pressesOf). */
  function doneEl(t, m, inDay, press) {
    const skipped = t.state === 'skipped', when = t.on === m.now ? 'today' : dayWord(t.on, m.now), by = root.LRFCrewToday.did(t, press), went = skipped ? null : Desk().wentIn(t, press), some = went ? `${num(went.n)} of ${num(went.of)} plants` : '';
    const says = by ? [press && press.place, some, byWords(by)].filter(Boolean).join(', ') : App.crew ? `${skipped ? 'Skipped, ' : ''}${Crew().where(t)}` : press ? [press.place, some].filter(Boolean).join(', ') : inDay ? `${skipped ? 'Skipped, ' : ''}${some ? `${some}, ` : ''}${underOf(t)}` : `${skipped ? 'Skipped' : cap(Desk().past(t))} ${when}${some ? `, ${some}` : ''}`;
    return h('div.np-do', { dataset: lineData(t) }, h('span.np-did', { 'data-skipped': skipped }, skipped ? null : P.icon('tick')),
      h('span.np-do-open', P.tile(thumb(t.line)), h('span.np-do-name', h('b', nameOf(t)), h('small', says))),
      App.crew && !by?.own ? null : act('Undo', press ? { act: 'back', ids: JSON.stringify(press.items.map(i => i.id)), hook: 'tasks-undo' } : { act: 'tick', hook: 'tasks-undo' }, { label: `Undo: ${nameOf(t)}${press ? `, ${press.place}` : ''}` }));
  }
  /** The lines of done jobs: one a job, and one a press where a job was recorded by several, so that each goes back by itself. */
  const doneEls = (list, m, inDay) => list.flatMap(t => Desk().pressesOf(t)?.map(x => doneEl(t, m, inDay, x)) || [doneEl(t, m, inDay)]);
  const byWords = x => `${x.own ? 'You' : x.name}, ${x.waits ? 'kept on this phone' : x.at}`;
  /** What stands where a crop's photo would, for a job of a house or a field: its own picture, or a sign of what it is. */
  function signOf(t) {
    const sign = h('span.np-tile.np-sign');
    if (t.picture) sign.append(h('img', { src: root.LRF_BUNDLED?.pictures?.[t.picture] || t.picture, alt: '' }));
    else if (t.icon) sign.append(P.icon(t.icon));
    else if (root.LRFCrewToday.addedBy(t)) sign.append(P.icon('pen'));
    else if (t.kind === 'house') sign.append(P.icon('houses'));
    else sign.innerHTML = root.LRFClimateSeason.iconOf(t.id, t.kind);
    return sign;
  }
  /** A job of a house or a field: the greenhouse season's, one a farm walk left, a leak to mend. One with `opens` is answered on a page of its own, or opens the page it speaks of. */
  function houseEl(t) {
    const sign = signOf(t), late = t.late ? `${plural(t.late, 'day')} late` : '', by = t.done ? root.LRFCrewToday.did(t) : null, added = root.LRFCrewToday.addedBy(t);
    const words = by ? [byWords(by)] : [late && phone() ? late : '', t.place, added], look = late && phone() && !by ? 'hot' : null, shut = App.crew && (t.done ? !by?.own : t.due > App.today());   // another day's job is to look at, and what somebody else did is theirs to take back
    return h('div.np-do', { dataset: { line: t.id, kind: 'house', state: t.done ? 'done' : 'open', due: t.due, hook: 'tasks-house' } },
      shut && !t.done ? h('span.np-crew-noring') : h('button.np-ring', { type: 'button', role: 'checkbox', disabled: !!shut, 'aria-checked': String(!!t.done), 'aria-label': t.text, 'aria-haspopup': t.opens && !t.tells && !t.house ? 'dialog' : null, dataset: { act: 'house', hook: 'tasks-house-tick' } }, h('i', P.icon('tick'))),
      h(t.opens ? 'button.np-do-open' : 'span.np-do-open', t.opens ? { type: 'button', dataset: { act: 'house', hook: 'tasks-house-open' } } : {}, sign, h('span.np-do-name', h('b', t.text), h('small', { 'data-look': look }, words.filter(Boolean).join(', '))), h('span.np-do-n'), phone() ? null : h('span.np-do-how', late ? lateTag(late) : null)));
  }

  // ── the list ──
  function noneWords(m) {
    if (!m.live && !m.later) return m.done.length ? '' : 'Nothing was recorded on this day.';
    if (m.own.length || m.held?.length || m.house.some(t => !t.done) || (m.live && root.LRFPestSay.jobs().length)) return '';
    const when = m.live ? 'today' : `on ${weekday(m.day)}`;
    if (m.late.length) return `Nothing is due ${when} but what is late.`;
    return m.done.length ? (m.skipped ? `Nothing is left for ${when}.` : `Everything for ${when} is done.`) : `Nothing is planned ${when}.`;
  }
  const restLine = words => h('p.np-do-rest', words);
  /** Field work of one kind by its area, each with one key for the jobs there that are free to do. */
  const areasEl = (rows, m) => Desk().areas(rows).map(a => [h('div.np-do-area', { dataset: { hook: 'tasks-area' } }, h('p', h('b', a.name), a.rows[0].due < m.now ? ` ${dayWord(a.rows[0].due, m.now)}` : ''),
    a.keys.filter(k => !App.crew || k.jobs.every(j => j.due <= m.now)).map(k => act(k.words, { act: 'area', jobs: JSON.stringify(k.jobs), hook: 'tasks-area-all' }))), a.rows.map(t => rowEl(t, m))]);
  /** What the list holds: { rows, foot }. */
  function listOf(m, sums, work) {
    const chosen = work && sums.find(x => x.id === work), many = m.late.length > LATE_SHOWN && m.own.length > 0, onTop = many ? [] : m.late, rows = [];
    if (work === 'done') rows.push(doneEls(m.done, m));
    else if (chosen) {
      const field = chosen.rows.filter(t => t.half === 'field');
      rows.push(chosen.rows.filter(t => t.half !== 'field').map(t => rowEl(t, m)), field.length ? areasEl(field, m) : null);
    }
    else {
      // while Scout goes through them, the job she asks about is over the list, and what the grower left for later stands together under the rest
      const asked = new Set(askedOf(m)), isLeft = m.live ? root.LRFScoutGuide.leftForLater() : () => false, left = [...m.late, ...m.own].filter(t => !asked.has(t) && isLeft(t)), stands = t => !asked.has(t) && !left.includes(t);
      const none = left.length || asking(m) ? '' : noneWords(m), house = m.house.filter(t => !t.done), n = onTop.length + m.own.length + house.length;
      if (none) rows.push(restLine(none));
      rows.push(onTop.filter(stands).map(t => rowEl(t, m)), m.own.filter(stands).map(t => rowEl(t, m)), house.map(houseEl));
      if (left.length) rows.push(h('p.np-do-rest', { dataset: { hook: 'tasks-left' } }, 'Left for later'), left.map(t => rowEl(t, m)));
      if (!m.live && !m.later) {
        rows.push(doneEls(m.done, m));
        if (m.unsown) rows.push(h('p.np-do-rest', { dataset: { hook: 'tasks-missed' } }, `${jobs(m.unsown)} of that day ${m.unsown === 1 ? 'was not done, and is' : 'were not done, and are'} on Today.`));
      } else {
        const [far] = large() ? weekOn(m) : [], next = m.next.filter(t => !far || t.due < far.due).slice(0, Math.max(0, FULL_LIST - n));   // next week's jobs have a card of their own under the list there
        if (next.length) rows.push(restLine('Next'), next.map(t => rowEl(t, m, true)));
        if (m.held?.length) rows.push(restLine('On hold'), m.held.map(t => rowEl(t, m)));
        const did = [...doneEls(m.done, m), ...m.house.filter(t => t.done).map(houseEl)], picked = m.live && !App.crew ? Done.pickedWords(m.now) : '';
        // on a phone this line is the only way to today's photos, so a watering alone, or culls alone, brings it too
        if (m.live && !App.crew) rows.push(Done.holds(m) ? h('button.np-do-fold', { type: 'button', dataset: { act: 'mode', mode: 'done', hook: 'tasks-done-open' } }, `${did.length ? `${num(did.length)} done today${picked}` : picked ? `Today${picked.replace(',', ':')}` : 'What got done today'}`, P.icon('right')) : null);
        else if (did.length) rows.push(h('button.np-do-fold', { type: 'button', 'aria-expanded': String(!!m.shown.day), dataset: { act: 'fold', half: 'day', hook: 'tasks-done-fold' } }, `${num(did.length)} done${m.live ? ' today' : ''}`, P.icon('down')), m.shown.day ? did : null);
      }
      if (m.earlier.length) rows.push(h('button.np-do-fold', { type: 'button', dataset: { act: 'earlier', hook: 'tasks-earlier' }, title: 'Work of plantings dated before this plan’s year, not recorded here. Open it to record it, skip it or leave it.' },
        `${plural(m.earlier.length, 'earlier job')} from ${list([...new Set(m.earlier.map(t => t.due.slice(0, 4)))].sort())}, not recorded`, P.icon('right')));
    }
    return { rows, foot: footOf(m, chosen, onTop) };
  }
  const PUT_MOST = 20;   // more late jobs than this are a season to look through, not a day to put off
  /** Every late job to tomorrow, in one press or after one question. */
  function putAll(rows, m) {
    if (App.crew || !m.live || rows.length < 2 || rows.length > PUT_MOST) return null;
    const key = P.key('All to tomorrow', () => PutOff.press(rows.map(t => t.key), plus(m.now, 1), true));
    key.dataset.hook = 'put-off-all';
    return key;
  }
  /** Under the list: what one press answers for several jobs, and the way back from a total to every job. */
  function footOf(m, chosen, onTop) {
    const rows = chosen ? (chosen.id === 'done' || (chosen.id !== 'late' && chosen.rows.some(t => t.half === 'field')) ? [] : chosen.rows) : onTop, free = rows.filter(t => (App.crew ? Crew().can(t, m.now) : !Desk().waits(t))), held = rows.length - free.length;
    const lead = free.length > 1 ? `${free.length === 2 ? 'Both' : `All ${num(free.length)}`}${rows[0].due < m.now ? ' late jobs' : ''} at once` : '';
    const later = chosen?.id === 'late' || rows === onTop ? putAll(rows, m) : null;
    const keys = [chosen ? act('Show every job', { act: 'work', work: chosen.id, hook: 'tasks-all-jobs' }, { look: lead ? 'quiet' : null }) : null,
      later, lead ? act('All done', { act: 'all', keys: JSON.stringify(free.map(t => t.key)), hook: 'tasks-mark-all' }) : null].filter(Boolean);
    return keys.length ? [later && PutOff.no(rows.map(t => t.key)), h('footer', { 'data-late': !!later }, h('p', lead ? h('b', lead) : null, lead && held && !App.crew ? h('small', `${held === 1 ? 'One waits' : `${num(held)} wait`} for ${held === 1 ? 'its' : 'their'} bed`) : null), keys)] : null;
  }
  /** A farm with beds and nothing planted in any season yet, and no other job for today: planting is what comes next. */
  const unplanted = m => m.live && !App.crew && !m.jobs.length && !m.house.length && !m.done.length && !App.state.plan.plantings.length && App.state.plan.beds.length > 0;
  /** What a new grower does after the first garden, in place of a day with no jobs. */
  const firstCard = () => h('section.np-card.np-none', { 'aria-label': 'What comes next', dataset: { hook: 'today-first' } }, h('p', h('b', 'Plant your first crop'), h('span', 'Choose a crop and a bed on the Map, and each job stands here on its day.')),
    P.key('Open the Map', async () => {
      root.LRFSowView.openPage('map');
      await root.LRFMapPage.crops();
    }, { look: 'go', hook: 'today-first-open' }));
  function workCard(m) {
    if (unplanted(m)) return firstCard();
    const sums = sumsOf(m), work = sums.some(x => x.id === m.work && !x.go) ? m.work : null, { rows, foot } = listOf(m, sums, work), asked = askedOf(m), large = asked.length ? askedEl(asked, m) : asking(m) ? root.LRFScoutPick.block(m.asked) : null;
    return [h('section.np-card.np-work', { 'aria-label': 'The day’s jobs', id: 'tkLists', 'data-asking': large ? '' : null }, large || sumsEl(sums, work, m.live && m.day && !App.crew), h('div.np-do-list', { id: 'tkRows' }, m.live && !work && !(large && phone()) ? root.LRFPestSay.jobs() : null, rows), foot),
      m.live && m.day && App.crew ? Crew().walkCard(false) : null];   // under a helper's jobs, once this week's walk is done
  }

  // ── a job's card ──
  const DONE = { potup: 'Potted up', harden: 'Out', plant: 'Planted out', move: 'Moved out', out: 'Pulled out' };
  const fact = (name, value, look) => h('div', h('small', name), h('b', { 'data-look': look }, value));
  function factsOf(t, m) {
    const [n, unit] = amountOf(t), seed = Desk().seed(t, m.stock), mine = Desk().members(t), late = t.due < m.now, out = [];
    if (n) out.push(fact(t.id === 'direct' && unit === 'ft' ? 'Bed' : cap(unit || 'Amount'), t.id === 'direct' ? `${n} ${unit}` : n));
    if (seed) out.push(fact(seed.unit === 'g' ? 'Seed' : 'Seeds', seed.unit === 'g' ? Desk().amountText(seed.need, 'g') : num(seed.need)));
    if (late) out.push(fact('Due', UI.DAYS[d(t.due).getDay()] + ' ' + day(d(t.due)), 'hot'));
    const first = (t.id === 'direct' || t.id === 'plant') && mine.map(x => x.r.first).filter(x => x && !Number.isNaN(+x)).sort((a, b) => a - b)[0];
    if (first) out.push(fact('First picked', day(first)));
    else if (t.sow) {
      const when = Desk().goesTo(t)[1].split(' '), moved = late ? Desk().outIfToday([t.key]) : null;
      out.push(fact(moved ? `If sown today, ${when[0]}` : cap(when[0]), moved ? day(d(moved.to)) : when.slice(1).join(' ')));
    }
    const wait = App.crew ? null : PutOff.wait(t, m.now);
    if (wait) out.push(fact(wait.name, wait.value, wait.look));
    return out.length ? h('div.np-facts', out) : null;
  }
  function placeEl(t) {
    const places = Desk().places(t.key), words = placeOf(t);
    if (!places.length) return { words };
    if (places.length === 1) return { words: h('button.np-link', { type: 'button', title: 'Show it on the Map', dataset: { act: 'map', hook: 'tasks-map' } }, words) };
    return { words, pick: h('div.np-to-map', h('select.np-input', { 'aria-label': 'Which bed to show on the Map', dataset: { mapPick: t.key, hook: 'tasks-map-pick' } }, places.map(x => h('option', { value: x.id, selected: x.id === m0(t, places) }, x.name))), act('Show on the Map', { act: 'map', hook: 'tasks-map' }, { look: 'quiet' })) };
  }
  const m0 = (t, places) => {
    const kept = Desk().picked(t.key);
    return places.some(x => x.id === kept) ? kept : places[0].id;
  };
  /** The beds of a planting-out job, each slid along to where its plants end; under them what they are expected to give, and from when. */
  function bedsEl(t, beds, go) {
    const typed = { ...(Desk().typed(t.key) || {}) }, first = Desk().members(t).map(x => x.r.first).filter(x => x && !Number.isNaN(+x)).sort((a, b) => a - b)[0], gives = h('b', { role: 'status', dataset: { hook: 'tasks-plants-gives' } }), words = go.querySelector('span') || go;
    const read = () => {
      const r = Desk().wentRead(t, typed);
      gives.textContent = r.gives;
      words.textContent = r.same ? DONE.plant : r.n ? `${num(r.n)} planted out` : 'None went in';
    };
    read();
    return h('div.np-job-beds', beds.map(x => root.LRFBedRow.control({ ...x, name: beds.length > 1 ? x.place : '', value: typed[x.id], change: n => {
      typed[x.id] = n;
      Desk().type(t.key, { ...typed });
      read();
    } })), h('p.np-bedrow-say', gives, first ? h('span', `first picked ${day(first)}`) : null));
  }
  /** Under More: a note, the seed used where it was not the plan's amount, and leaving the job out; and, where the card shows its bed instead, the season and the way to the Map. */
  function moreEl(t, m, go, { season, pick } = {}) {
    const amount = t.sow ? Desk().amount(t.key) : null, on = m.more === t.key, isOut = t.id === 'out';
    const door = h('button.np-more-line', { type: 'button', 'aria-expanded': String(on), dataset: { act: 'card-more', hook: 'tasks-card-more' } }, h('b', 'More'), h('span', isOut ? 'Add a note' : amount && amount.can ? 'Note, seed used, skip it' : season ? 'Its season, note, skip it' : 'Note, skip it'), P.icon(on ? 'up' : 'right'));
    if (!on) return door;
    const note = h('input.np-input', { type: 'text', maxLength: 400, placeholder: 'Add a note', value: Desk().says(t).note, 'aria-label': `Note for ${nameOf(t)}`, dataset: { note: t.key, hook: 'tasks-note' } });
    let used = null;
    if (amount && amount.can) {
      const typed = Desk().typed(t.key), words = h('small', { role: 'status', dataset: { hook: 'tasks-seed-note' } });
      const box = h('input.np-input', { type: 'number', min: 0, step: amount.stockUnit === 'g' ? 'any' : 1, value: typed == null ? String(amount.planned) : typed, 'aria-label': `Seed used, in ${amount.unit === 'g' ? 'grams' : amount.unit}`, dataset: { seedAdjustInput: '1', hook: 'tasks-seed-input' } });
      const read = () => {
        const r = amount.says(box.validity.badInput ? 'NaN' : box.value);
        go.disabled = !r.ok;
        box.setAttribute('aria-invalid', String(!r.ok));
        words.textContent = r.words;
      };
      box.addEventListener('input', () => {
        Desk().type(t.key, box.validity.badInput ? 'NaN' : box.value);
        read();
      });
      read();
      used = h('label.np-used', h('b', `Seed used${amount.unit === 'g' ? ', grams' : ''}`), box, words);
    }
    return [door, season, pick, note, Desk().shareEl(t, note), used, isOut ? null : act('Skip this job', { act: 'skip', hook: 'tasks-skip' })];
  }
  const saidHow = t => Desk().handling(t).filter(Boolean).join(', ').replace(/(\d)–(\d)/g, '$1 to $2').replace(/ · /g, ', ');
  const partsOf = t => ({ name: nameOf(t), tile: big => P.tile(thumb(t.line), big) });
  function cardEl(t, m) {
    if (App.crew) {
      return Crew().card(t, m, { ...partsOf(t), place: placeEl(t), facts: factsOf(t, m), how: [saidHow(t), t.id === 'out' ? Desk().after(t) : ''].filter(Boolean).join(', '),
        go: act(t.sow ? 'Sown' : DONE[t.id], { act: 'done', hook: 'tasks-card-done' }, { look: 'go', big: true }), close: act('', { act: 'open', hook: 'tasks-card-close' }, { icon: 'close', label: 'Close' }) });
    }
    const late = lateOf(t, m), says = Desk().says(t), load = !t.sow && Desk().carried(t), seed = Desk().seed(t, m.stock), short = shortOf(t, m), place = placeEl(t), small = phone(), l = t.line;
    const pics = t.sow && !small ? root.LRFTrayMapView.lineTrays(t.key, { live: true }) : null, beds = Desk().beds(t), isOut = t.id === 'out', next = isOut ? Desk().after(t) : '';
    const go = act(t.sow ? 'Sown' : DONE[t.id], { act: 'done', hook: 'tasks-card-done' }, { look: 'go', big: true });
    const marks = [says.full || says.flag, ...says.notes, short ? `${Desk().amountText(short.short, short.unit)} short${short.jobs > 1 ? ` for the day’s ${num(short.jobs)} jobs of it` : ''}: ${Desk().amountText(short.have, short.unit)} on hand${short.ordered > 0 ? `, ${Desk().amountText(short.ordered, short.unit)} on order` : ''}` : seed && !seed.entered ? 'No seed is entered for it' : t.sow ? '' : Desk().short(t, m.stock)].filter(Boolean);
    return h('section.np-card.np-job-card', { role: small ? 'dialog' : null, 'aria-modal': small ? 'true' : null, 'aria-label': nameOf(t), dataset: { ...lineData(t), card: '1', hook: 'tasks-card' } },
      h('header', P.tile(thumb(t.line), true), h('p', h('b', nameOf(t)), h('small', isOut ? null : t.line.variety ? `${T.short(t.line.crop.name)}, ` : 'no variety chosen, ', place.words)), act('', { act: 'open', hook: 'tasks-card-close' }, { icon: 'close', label: 'Close' })),
      late ? h('p.np-hot', h('b', cap(late))) : null,
      pics ? h('div.np-card-trays', pics, h('p', saidHow(t))) : beds.length ? bedsEl(t, beds, go) : h('p', [saidHow(t), next].filter(Boolean).join(', ')),
      beds.length ? null : [PutOff.bed(t), factsOf(t, m)],
      marks.map((x, i) => h('p', { 'data-look': i === 0 && says.flag ? (says.full ? 'amb' : 'hot') : /short|no seed/i.test(x) ? 'hot' : null }, cap(x))), load ? load.where.map(x => h('p.np-mut', x)) : null,
      says.note && m.more !== t.key ? h('p', `“${says.note}”`, Desk().shared(t).includes(says.note) ? h('small.np-mut', 'On the crew’s sheets') : null) : null,
      m.said && m.said.key === t.key ? h('p.np-hot', { role: 'status', dataset: { hook: 'tasks-said' } }, h('b', m.said.word), ` ${m.said.text}`) : null,
      short ? h('div.np-two', l.variety && !l.begun && root.LRFSwap.choices(App.state.engine, l.variety.id).length ? act('Could stand in', { act: 'short-swap', variety: l.variety.id, hook: 'tasks-seed-short-swap' }) : null,
        act('Look at the seed', { act: 'short-stock', variety: l.variety ? l.variety.id : '', query: l.name, hook: 'tasks-seed-short-stock' })) : null,
      root.LRFCrewNews.told(t), go, PutOff.keys(t, m, beds.length > 0), beds.length ? null : place.pick, h('div.np-card-more', moreEl(t, m, go, beds.length ? { season: PutOff.bed(t), pick: place.pick } : {})));
  }

  // ── beside the work ──
  /** A week by its dates: "Apr 19 to 25". */
  const datesOf = a => {
    const x = d(a), z = d(plus(a, 6));
    return `${day(x)} to ${x.getMonth() === z.getMonth() ? z.getDate() : day(z)}`;
  };
  /**
   * The sowings still to do that the seed on hand won't reach, each with whether any of it is left: seed is taken in the order of the sowings,
   * so a later one goes without where the ones before it use the packet up. Empty on a farm that keeps no seed in the planner.
   */
  function unseeded(all, stock) {
    const taken = new Map(), out = new Map();
    if (!Object.keys(stock || {}).length) return out;
    for (const t of all.filter(x => x.sow).sort((a, b) => a.due.localeCompare(b.due))) {
      const seed = Desk().seed(t, stock), key = t.line.stockKey + '|' + t.line.stockUnit;
      if (!seed) continue;
      const left = seed.have - (taken.get(key) || 0);
      taken.set(key, (taken.get(key) || 0) + seed.need);
      if (left + 1e-9 < seed.need) out.set(t.key, left > 1e-9);
    }
    return out;
  }
  /** The four weeks after the one on screen; each opens as a whole week. A sowing with no seed is said here, while there is time to order it. */
  function soonCard(m, few) {
    const from = m.week > T.monday(m.now) ? m.week : T.monday(m.now), all = root.LRFSowView.standing().filter(isOpen), without = unseeded(all, m.stock);
    const rows = (few ? [1, 2] : [1, 2, 3, 4]).map(i => {
      const a = plus(from, 7 * i), z = plus(a, 6), mine = all.filter(t => t.due >= a && t.due <= z), away = diff(a, T.monday(m.now)) / 7, by = new Map();
      for (const t of mine) {
        const w = Desk().verb(t).toLowerCase();
        by.set(w, (by.get(w) || 0) + 1);
      }
      const first = [...by].sort((x, y) => y[1] - x[1]).slice(0, 2).map(([w, n]) => `${num(n)} to ${w}`).join(', ');
      const bare = mine.filter(t => without.has(t.key)), seedless = bare.length ? `${bare.some(t => without.get(t.key)) ? 'Seed short' : 'No seed'} for ${num(bare.length)}` : '';
      return h('button', { type: 'button', dataset: { act: 'upweek', week: a, hook: 'tasks-upcoming-week' } }, h('span', h('b', away === 1 ? 'Next week' : `In ${num(away)} weeks`), h('small', datesOf(a))),
        h('span', h('b', mine.length ? jobs(mine.length) : 'No jobs'), first ? h('small', first) : null, seedless ? h('small.np-hot', { dataset: { hook: 'tasks-upcoming-seed' } }, seedless) : null), stack(mine, 3), P.icon('right'));
    });
    // four weeks with no job say nothing, so no card stands for them
    if (!all.some(t => t.due >= plus(from, 7) && t.due <= plus(from, 34))) return null;
    return h('section.np-card.np-soon', { 'aria-label': 'Coming up', dataset: { hook: 'tasks-upcoming', from } }, h('header', h('h3', 'Coming up')), h('div', rows));
  }
  /** What stands on the benches, this week and the ones after it, against the room there is. None while they stay empty, unless it is being arranged. */
  function benchCard(m, few, always) {
    if (!App.feature('nursery')) return null;
    const fig = root.LRFBench.figures(), poolOf = (kind, a) => {
      const wk = fig.weeks.find(w => w.week === a), x = wk && wk.pools ? wk.pools[kind] : null;
      return { used: x ? x.used : 0, cap: x ? x.cap : fig.pools[kind].cap, over: !!x && x.cap > 0 && x.over > 0.05 };
    };
    const kinds = fig.shown, weeks = [0, 1, 2, 3, 4, 5].slice(0, few ? Math.max(1, Math.floor(2 / Math.max(1, kinds.length))) : Math.max(2, Math.floor(6 / Math.max(1, kinds.length)))).map(i => plus(m.week, 7 * i));
    if (!always && !kinds.some(kind => weeks.some(a => poolOf(kind, a).used > 0))) return null;
    return h('section.np-card.np-bench-card', { 'aria-label': 'On the benches', id: 'bnLine' }, h('header', h('h3', 'On the benches')),
      kinds.length ? kinds.map(kind => h('div', h('p', root.LRFNursery.kindName(kind)), weeks.map(a => {
        const x = poolOf(kind, a), name = a === T.monday(m.now) ? 'This week' : datesOf(a), n = `${num(x.used, 0)}${x.cap ? ` of ${num(x.cap)}` : ''}`;
        return h('div', h('span', name), x.cap ? h('i', { 'aria-hidden': 'true', 'data-over': x.over }, h('i', { style: { width: `${Math.round(100 * Math.min(1, x.used / x.cap))}%` } })) : h('i'), h('b', { 'data-look': x.over ? 'hot' : null }, n));
      }))) : h('p.np-mut', 'Nothing stands on them.'),
      h('footer', h('p'), withId(P.key('Open the benches', () => root.LRFTraysView.open('benches')), 'bnLineGo')));
  }
  const waterCard = m => {
    const el = m.live ? root.LRFWaterView.tasks() : null;
    return el ? h('div.np-guest', el) : null;
  };

  // ── the whole week, on a phone ──
  /** What was recorded, with what was left out said apart: "4 done, 1 skipped". word: of one kind of work, "4 jobs sown". */
  const recorded = (rows, word) => {
    const out = rows.filter(t => t.state === 'skipped').length, n = rows.length - out;
    return [n ? (word ? `${jobs(n)} ${word}` : `${num(n)} done`) : '', out ? `${num(out)} skipped` : ''].filter(Boolean).join(', ');
  };
  const FEW = 2;   // this many jobs of one kind stand each on their own line; more are one line that opens
  /** A day's jobs by the kind of work, in the order the totals have them. A kind with several jobs is one line, with what they add up to. */
  function kindsEl(m, k, rows, did) {
    const lines = list => (did ? doneEls(list, m, did === 'day') : list.map(t => rowEl(t, m)));
    return WORK.map(w => [w, rows.filter(t => workOf(t) === w[0])]).filter(x => x[1].length).map(([w, mine]) => {
      if (mine.length <= FEW) return lines(mine);
      const id = `week|${k}|${w[0]}`, on = !!m.shown[id], [n, words] = w[0] === 'sun' ? [mine.length, w[3]] : figureOf(w, mine), field = did ? [] : mine.filter(t => t.half === 'field'), names = cropsOf(mine);
      return h('div.np-wk-kind', { 'data-open': on }, h('button', { type: 'button', 'aria-expanded': String(on), dataset: { act: 'fold', half: id, hook: 'tasks-week-kind' } },
        stack(mine, 2), h('span', h('b', did ? recorded(mine, Desk().past(mine[0]).toLowerCase()) : `${num(n)} ${words}`), h('small', names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${num(names.length - 2)} more` : list(names))), P.icon('down')),
        on ? h('div', lines(mine.filter(t => !field.includes(t))), field.length ? areasEl(field, m) : null) : null);
    });
  }
  /** One day of the week: its name opens it as a page. */
  function dayCard(m, k, rows, more) {
    const now = k === m.now, n = rows.length + more.length, gone = k < m.now;
    return h('section.np-wk-day', { 'aria-label': `${weekday(k)} ${day(d(k))}`, dataset: { day: k, hook: 'tasks-week-day' } },
      h('button.np-wk-name', { type: 'button', dataset: { act: 'day', day: k, hook: 'tasks-week-open' } }, h('b', now ? 'Today' : weekday(k)), h('span', now ? `${UI.DAYS[d(k).getDay()]} ${d(k).getDate()}` : String(d(k).getDate())), h('small', { 'data-look': gone ? 'hot' : null }, gone ? `${num(n)} late` : n ? jobs(n) : m.done.some(t => t.due === k || t.on === k) ? 'All done' : 'No jobs'), P.icon('right')),
      n ? h('div', kindsEl(m, k, rows), more.map(houseEl)) : null);
  }
  function weekEl(m) {
    const sums = sumsOf(m), work = sums.some(x => x.id === m.work && !x.go) ? m.work : null, job = m.open ? m.jobs.find(t => t.key === m.open) : null, over = Crew()?.over(m, partsOf) || PutOff.card(m, nameOf) || (job ? cardEl(job, m) : null), ahead = m.live || m.later;
    const days = Array.from({ length: 7 }, (_, i) => plus(m.week, i)), body = [];
    if (work) body.push(workCard(m));
    else {
      body.push(sums.length ? h('section.np-card.np-work', { 'aria-label': 'The week’s work' }, sumsEl(sums, null)) : null);
      for (const k of days) {
        if (!ahead) {
          const did = m.done.filter(t => t.on === k);
          if (did.length) body.push(h('section.np-wk-day', h('button.np-wk-name', { type: 'button', dataset: { act: 'day', day: k } }, h('b', weekday(k)), h('span', String(d(k).getDate())), h('small', recorded(did)), P.icon('right')), h('div', kindsEl(m, k, did, 'day'))));
          continue;
        }
        const rows = [...m.late, ...m.own].filter(t => t.due === k), more = k === m.now ? m.house.filter(t => !t.done) : [];
        if (rows.length || more.length || k === m.now) body.push(dayCard(m, k, rows, more));
      }
      const house = m.live ? m.house.filter(t => t.done) : [];
      if (ahead && m.done.length + house.length) body.push(h('section.np-wk-day', h('button.np-do-fold', { type: 'button', 'aria-expanded': String(!!m.shown.week), dataset: { act: 'fold', half: 'week', hook: 'tasks-done-fold' } }, `${recorded([...m.done, ...house])}${m.live ? ' this week' : ''}`, P.icon('down')), m.shown.week ? h('div', days.map(k => kindsEl(m, `did-${k}`, m.done.filter(t => t.on === k), true)), house.map(houseEl)) : null));
      if (body.length < 2) body.push(h('section.np-wk-day', h('p.np-do-rest', ahead ? 'Nothing is planned this week.' : 'Nothing was recorded this week.')));
    }
    return [headOf(m), stripOf(m), m.live ? root.LRFPestSay.outCards() : null, leadEl(m), missedEl(m), newsEl(m), body, h('div.np-farm-col', soonCard(m)), underEl(), over ? h('div.np-veil', { dataset: { act: 'shut' } }, over) : null];
  }

  // ── the page ──
  const yieldsEl = m => (m.live && !App.crew ? root.LRFYieldAsk.line() : null);   // what next year's plan counts on is the grower's to say
  const missedEl = m => (App.crew ? null : root.LRFTodayMissed.line(m));   // to drop one or give it a new day is the grower's
  const underEl = () => h('div.np-under', harvestKey(), App.crew ? null : act('This season’s records', { act: 'more', hook: 'tasks-more' }, { look: 'quiet' }));
  /** Climate's headline over the day while it calls for the grower now, a storm before all else: the work can wait, open vents cannot. */
  function leadEl(m) {
    const got = m.live && !App.crew ? root.LRFClimateView.leadToday() : null, setup = m.live && !got ? root.LRFFarmSetup.card() : null;
    if (setup) return h('div.np-lead', setup);
    return h('div.np-lead', got ? h('section.np-card', { 'aria-label': 'What matters most now', dataset: { hook: 'today-lead' } }, h('p', { role: 'status' }, h('b', got.text), got.more ? h('small', got.more) : null),
      P.key('Not today', got.away, { look: 'quiet', label: 'Not today. It comes back when something else matters more, or tomorrow.', hook: 'today-lead-away' }), P.key('Open Climate', () => root.LRFSowView.openPage('climate'), { look: 'white', hook: 'today-lead-open' })) : null);
  }
  const newsEl = m => (m.live ? root.LRFCrewNews.card() : null);
  /** Today's page Done, and a day gone by: what was recorded, in the place of the work. */
  function recordEl(m) {
    return [headOf(m), stripOf(m), m.live ? leadEl(m) : null, Done.page(m, PutOff.card(m, nameOf))];
  }
  function dayEl(m) {
    if (m.record) return recordEl(m);
    const job = m.open ? m.jobs.find(t => t.key === m.open) : null, put = Crew()?.over(m, partsOf) || PutOff.card(m, nameOf), over = put || (job ? cardEl(job, m) : null);
    const out = m.live ? root.LRFPestSay.outCards() : null;   // who may not go in stands before the work
    const busy = asking(m);   // a phone has room for the job she asks about and the next few, so the days, the crew's news and the totals wait till she is done
    if (phone()) return [headOf(m), busy ? null : stripOf(m), busy || !m.live ? null : root.LRFOutdoors.wayIn('sow'), out, leadEl(m), busy ? null : missedEl(m), m.live ? root.LRFScoutGuide.line() : null, busy ? null : newsEl(m), busy ? null : yieldsEl(m), workCard(m), underEl(), h('div.np-farm-col', dayCards(m).map(c => (c.small ? c.small() : c.el))), m.live && !App.crew ? linesOf(m) : null,
      over ? h('div.np-veil', { dataset: { act: 'shut' } }, over) : null];
    const scout = m.live ? root.LRFScoutGuide.line(!!job) : null;
    if (large()) return [headOf(m), stripOf(m), leadEl(m), missedEl(m), h('div.np-day.np-day-large', { 'data-cols': 3 }, h('div.np-day-col', scout, out, newsEl(m), yieldsEl(m), workCard(m), nextCard(m)), farmEl(m, over))];
    const beside = sidesOf(dayCards(m), over);
    return [headOf(m), stripOf(m), leadEl(m), missedEl(m), h('div.np-day', { 'data-cols': colsOf(beside) }, h('div.np-day-col', scout, out, newsEl(m), yieldsEl(m), workCard(m)), beside)];
  }
  const colsOf = beside => (beside.some(el => el.matches('.np-day-wide')) ? 3 : beside.length + 1);
  /** The columns beside the work. A card that wants two of them has both, with the others in a row under it, unless a job's card (over) has the first. */
  function sidesOf(cards, over) {
    const wide = over || tablet() ? null : cards.find(c => c.wide), rest = cards.filter(c => c !== wide), few = innerHeight < 1000 && cards.length > 2, el = c => (c.small && (c.wide || few) ? c.small() : c.el);
    if (wide) return [h('div.np-farm-col.np-day-wide', wide.el, rest.length ? h('div', rest.map(el)) : null)];
    return [over || cards.length ? h('div.np-day-col.np-farm-col', over || el(cards[0])) : null, cards.length > 1 ? h('div.np-day-col.np-farm-col', cards.slice(1).map(el)) : null].filter(Boolean);
  }
  /** The jobs of the week after this one still to do, the first due first. */
  const weekOn = m => m.jobs.filter(t => isOpen(t) && t.due >= plus(m.week, 7) && t.due <= plus(m.week, 13)).sort((p, q) => p.due.localeCompare(q.due));
  /** The jobs of the week after the one shown, which are a press away on a smaller screen. */
  function nextCard(m) {
    if (!m.live && !m.later) return null;   // a week gone by has only what was done in it
    const rows = weekOn(m);
    return rows.length ? h('section.np-card.np-weekon', { 'aria-label': 'Next', dataset: { hook: 'tasks-next-week' } }, h('header', h('h3', 'Next'), h('small', datesOf(plus(m.week, 7)))), h('div', rows.map(t => rowEl(t, m, true)))) : null;
  }
  /** The whole farm beside the work on a large screen: a job's card or the houses in a column, then every other card in two rows, the arranged ones first. */
  function farmEl(m, over) {
    const first = dayCards(m).map(c => c.id), at = c => (first.includes(c.id) ? first.indexOf(c.id) : first.length), all = (m.live ? everyCard(m, Farm.heightIn(2)) : [benchCard(m)].filter(Boolean).map(el => ({ id: 'benches', el }))).filter(c => c.id !== 'soon').sort((a, b) => at(a) - at(b));
    const lead = over ? { el: over } : all.find(c => c.id === 'houses'), rest = all.filter(c => c !== lead);
    return h('div.np-farm-col.np-farm-large', { 'data-lead': !!lead }, lead ? h('div.np-day-col', lead.el) : null, h('div.np-rest', Farm.rowsOf(rest, Math.ceil((rest.length + rest.filter(c => c.wide).length) / 2)).map(Farm.rowEl)));
  }
  /**
   * The cards beside the work, the middle column's first and up to two for the right one: { id, el, wide, small }. By the grower's own arrangement,
   * or what the farm needs today first, then the coming weeks and the benches; before the year's first picking, with no house that
   * needs the grower, what the season runs out of leads once its last day to sow is near: until then an empty week in August can wait. What finds no room here stands on Rest of the farm.
   */
  let led = false;   // does what runs out lead the cards as they were last worked out
  function cardsOf(m) {
    const make = { houses: () => Cards.houses(), night: few => Cards.night(few && !phone()), picking: () => Cards.picking(m), water: () => waterCard(m), soon: few => soonCard(m, few), benches: few => benchCard(m, few) }, chosen = m.live && !phone() ? Arrange.chosen() : null;
    const has = m.live ? { houses: make.houses(), night: make.night(), picking: make.picking(), water: make.water() } : {}, farm = new Map(m.live && !App.crew ? Farm.list(m.now).map(c => [c.id, c]) : []), early = !!farm.get('runout')?.needs && root.LRFTodaySeason.before(m.now) && !(has.houses && root.LRFClimateView.forToday().needs.length);
    led = early;
    const stands = id => (id === 'soon' ? !!soonCard(m) : id === 'benches' ? !!benchCard(m) : !!has[id]) || (id === 'zones' && !chosen ? !!farm.get(id)?.needs : farm.has(id));
    if (App.crew) return ['picking', 'soon'].filter(stands).map(id => ({ id, el: has[id] || make[id]() }));   // the rest is the grower's to weigh
    const usual = has.houses ? ['houses', 'night', 'picking', 'zones', 'water', 'soon', 'benches'] : ['soon', 'picking', 'zones', 'water', 'benches'];
    let ids = (chosen || (early && !tablet() ? ['runout', 'night', 'revenue', 'zones', 'soon'] : usual)).filter(stands);
    if (unplanted(m) && !chosen) ids = ids.filter(id => id !== 'soon' && id !== 'benches');   // four weeks of no jobs and an empty bench say nothing on a new farm
    if (phone()) ids = ['houses', 'night', early ? 'runout' : '', 'picking', 'water', unplanted(m) ? '' : 'soon'].filter(stands);
    else ids = ids.slice(0, tablet() ? 1 : !chosen && (ids[1] === 'water' || (ids[1] === 'night' && innerHeight < 1000 && ids[0] !== 'runout')) ? 2 : Arrange.MOST);   // the tanks to fill are a long list, and a night's chart is tall: each has the column to itself
    const few = innerHeight < 1000 && ids.length > 2;
    return ids.map((id, i) => {
      const card = has[id] || (id === 'benches' && !chosen) ? null : farm.get(id);
      return card || { id, el: (!(few && id === 'night') && has[id]) || make[id](few && i > 0) };
    });
  }
  const drawn = new WeakMap();
  /** The same cards for one drawing of the page: its head counts what is not on the day, and the page shows what is. */
  function dayCards(m) {
    if (!drawn.has(m)) drawn.set(m, cardsOf(m));
    return drawn.get(m);
  }
  const ICONS = { houses: 'houses', night: 'houses', picking: 'harvest', water: 'ends', soon: 'today', benches: 'tray' }, NAMES = { houses: 'Houses', night: 'Tonight', picking: 'Picking', water: 'Tanks', soon: 'Coming up', benches: 'Benches' };
  /** Every card there is something to show on today, wherever it stands: { id, name, title, icon, el }. high: the height one has, in points. */
  function everyCard(m, high) {
    const farm = Farm.list(m.now, high), day = [['houses', Cards.houses()], ['night', Cards.night()], ['picking', Cards.picking(m)], ['water', waterCard(m)], ['soon', soonCard(m, high ? high < 460 : innerHeight < 1000)]].filter(x => x[1]);
    return [...day.map(([id, el]) => ({ id, el, name: NAMES[id], icon: ICONS[id], title: el.matches('.np-card') ? el.querySelector('h3').textContent : 'Tanks to fill and meters to mark' })), ...farm];
  }
  /** The cards to arrange: the benches among them also while they are empty, because the day may have them to fill a column. */
  function toArrange(m) {
    const all = everyCard(m), el = all.some(c => c.id === 'benches') ? null : benchCard(m, false, true);
    return el ? [...all, { id: 'benches', el, name: NAMES.benches, icon: ICONS.benches, title: 'On the benches' }] : all;
  }
  /** What stands on Rest of the farm: every card that is not on the day. */
  function restOf(m, high) {
    const on = new Set(dayCards(m).map(c => c.id));
    return everyCard(m, high).filter(c => !on.has(c.id));
  }
  /** What stands beside the work, drawn again by itself: a reading of the houses has come in. A job's open card and the list are left alone. */
  function refresh() {
    const m = pageNow(), hosts = m.day ? [...document.querySelectorAll('#swWrap .np-farm-col')] : [];
    document.querySelector('#swWrap .np-lead')?.replaceWith(leadEl(m));
    if (Arrange.on()) return;
    asks();
    // Rest of the farm is drawn once. A water card that waited there for the forecast is drawn again when it comes.
    if (m.farm && !phone() && document.querySelector('#swWrap .np-zones[data-blind]') && !root.LRFWaterView.forToday()?.blind) root.LRFSowView.render();
    if (!hosts.length) return;
    if (phone()) {
      hosts[0].replaceChildren(...dayCards(m).map(c => (c.small ? c.small() : c.el)));
      return;
    }
    const job = !!hosts[0].querySelector('.np-job-card');
    if (large()) {
      if (!job) hosts[0].replaceWith(farmEl(m, null));
      return;
    }
    const next = sidesOf(dayCards(m), job && h('i'));
    if (next.length !== hosts.length || next[0]?.className !== hosts[0].className) {   // a card has come or gone, and the columns with it
      const day = hosts[0].parentElement;
      hosts.slice(job ? 1 : 0).forEach(host => host.remove());
      day.append(...next.slice(job ? 1 : 0));
      day.dataset.cols = colsOf(next);
      return;
    }
    hosts.forEach((host, i) => (job && !i ? null : host.replaceWith(next[i])));
  }
  const linesOf = m => Farm.lines(m.now, dayCards(m).map(c => c.id));
  /** What asks for something away from the day, said again: the number on its page in the drawer, or its lines at the foot of a phone. The last day to sow is known by now, and what runs out leads by it. */
  function asks() {
    if (App.crew) return;
    const was = led, m = Desk().page();
    dayCards(m);
    if (led !== was) refresh();
    const lines = document.querySelector('#swWrap .np-rest-lines');
    if (!phone()) tell(m);
    if (lines && phone()) lines.replaceWith(linesOf(m) || '');
  }
  /** Draw the day into `host`, or the head and the strip that stand over the whole week's lists. A list scrolled by hand stays where it was. */
  function draw(host) {
    const m = pageNow(), was = host.querySelector('#tkRows'), at = was ? was.scrollTop : 0, hold = Done.holding(host);
    root.LRFTodayAsked.before(host);
    UI.clear(host);
    if (large()) m.farm = false;
    if (!m.live || !m.day || phone()) Arrange.stop();
    if (!root.LRFTodayMissed.on() && ((!m.day && !phone()) || Arrange.on() || (m.farm && !phone()))) PutOff.drop();
    UI.add(host, h('div.np.np-today', { 'data-phone': phone(), 'data-week': !m.day }, Arrange.on() ? Arrange.page(toArrange(m)) : m.farm && !phone() ? [headOf(m), Farm.page(high => restOf(m, high))] : m.day ? dayEl(m) : phone() ? weekEl(m) : [headOf(m), stripOf(m), m.live ? root.LRFPestSay.outCards() : null, leadEl(m), root.LRFTodayMissed.line(m)]));
    const rows = host.querySelector('#tkRows');
    if (rows && !m.fresh) rows.scrollTop = at;
    if (m.record && !m.fresh) hold();
    root.LRFTodayMissed.refresh();
  }
  // a window made wider or narrower takes or gives a column
  for (const at of ['(min-width: 1400px)', '(min-width: 2400px)']) root.matchMedia?.(at).addEventListener('change', () => root.LRFSowView.render());
  root.LRFToday = { draw, refresh, asks, nameOf, amountOf, placeOf, thumb, ring, signOf };
})(window);
