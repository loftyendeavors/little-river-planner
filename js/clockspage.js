/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Water, Clocks (#1377): one row a zone, under the clock it is on. Left to right a row answers: did it run today, does it need more water
 * now, and how long it runs on the next three days. js/clocksview.js reads the clocks, sends what is pressed here and hands both over as S.
 * A clock tells its next run and no later one, so a later day is told from the runs of the last two weeks, or said to be not known.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, K = root.LRFWalkLog;
  const { h, s } = UI;
  const FULL = 60;    // the minutes a bar holds, the same for every zone, so that two zones compare at a glance
  const DAYS = [1, 2, 3];

  // ── what is open on the page ── open: the zone whose row asks for minutes. zone: the zone whose page a phone shows. setUp: the rows say what each zone is linked to.
  const at = { open: '', zone: '', setUp: false, top: 0 };
  const shut = () => Object.assign(at, { open: '', zone: '', setUp: false, top: 0 });

  // ── days and words ──
  const dayAt = (ref, n) => {
    const d = new Date(ref);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  };
  const dayWords = d => `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${d.getDate()}`;
  const monthWords = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const minutesOf = seconds => (seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0);
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  /** A clock named by a number alone reads as a figure, so it is called a clock. */
  const clockName = clock => (/^\d+$/.test(clock.name) ? `Clock ${clock.name}` : clock.name);
  const zoneName = item => item.station.name || item.zone?.name || `Station ${item.station.relay}`;

  function key(words, press, { hook, ...look }) {
    const el = P.key(words, press, look);
    el.dataset.hook = hook;
    return el;
  }

  // ── what a row says ──
  /** The runs the clock started by itself on a day `ahead` of today, or null where the last two weeks do not repeat: every day alike, or one week like the week before. */
  function usualRuns(x, ref, ahead) {
    const on = back => x.byDay.get(x.S.localDayKey(+dayAt(ref, -back))) || 0;
    const last = [1, 2, 3, 4, 5, 6, 7].map(on), alike = last[0] > 0 && last.every(n => n === last[0]);
    return alike || (last.some(Boolean) && last.every((n, i) => n === on(i + 8))) ? on(7 - ahead) : null;
  }
  /** Its minutes on a day to come: "13 min", "None", "Off" while it is suspended, or null where nothing says. */
  function minutesOn(x, ref, ahead) {
    const { clock, item, S } = x, day = S.localDayKey(+dayAt(ref, ahead)), next = item.station.next ? S.localDayKey(item.station.next * 1000) : '';
    if (item.suspend && S.localDayKey(item.suspend.untilSec * 1000) > day) return 'Off';
    const usual = usualRuns(x, ref, ahead), words = runs => (runs ? `${x.each * runs} min` : 'None');
    if (next === day) return x.each ? words(usual || 1) : null;
    if (next > day) return 'None';
    if (!next && !item.suspend && !clock.offline && !item.station.running) return 'None';
    return usual == null || !x.each ? null : words(usual);
  }
  /** Today: the minutes that ran, those set for the whole day, and its runs the same way. */
  function todayOf(x, ref) {
    const { clock, item, S } = x, byClock = item.runsToday.filter(r => r.by === 'schedule').length, usual = usualRuns(x, ref, 0);
    const toCome = !clock.offline && item.station.next && S.localDayKey(item.station.next * 1000) === S.localDayKey(ref) ? Math.max(1, (usual || 0) - byClock) : 0;
    const unheard = clock.offline && x.each && usual !== 0 ? Math.max(0, (usual || 1) - byClock) : 0;
    return { ran: item.todayMins, set: item.todayMins + (toCome + unheard) * x.each, runs: item.runsToday.length, of: item.runsToday.length + toCome + unheard, unheard: unheard > 0,
      ended: Math.max(0, ...item.runsToday.map(r => Date.parse(r.start) + (r.seconds || 0) * 1000)) };
  }
  /** Water on one scale: pale is set for the day, strong went out. */
  function bar(set, ran, words) {
    const wide = n => ({ width: `${Math.min(100, (n / FULL) * 100)}%` });
    return h('span.np-ck-bar', { role: 'img', 'aria-label': words }, set ? h('i', { style: wide(set) }) : null, ran ? h('i', { 'data-ran': true, style: wide(ran) }) : null);
  }
  const ran = words => h('small.np-ck-when', P.icon('tick'), words);
  const said = (words, tone) => h('small.np-ck-when', { 'data-tone': tone }, words);
  /** The bar, the minutes and what became of them. brief: a phone's row, where a tick's time needs no am or pm. */
  function todayParts(x, ref, brief) {
    const { clock, item, S } = x, t = todayOf(x, ref), time = ms => S.formatClockTime(ms);
    if (item.kind === 'run') {
      const all = Math.max(item.plannedMins || 0, item.leftMins);
      return [bar(all, all - item.leftMins, `${all - item.leftMins} of ${all} min has run`), h('b.np-ck-left', `${item.leftMins} of ${all} minutes left`)];
    }
    const minutes = t.ran && t.set > t.ran ? `${t.ran} of ${t.set} min` : t.set ? `${t.set} min` : 'None';
    const next = item.station.next ? new Date(item.station.next * 1000) : null;
    const what = item.kind === 'sent' ? said(item.pending?.unconfirmed ? 'Sent, not read back' : 'Sent, waiting')
      : item.kind === 'fault' ? said('High current', 'hot')
      : clock.offline ? (t.unheard || (!t.runs && !x.each) ? said('Not known', 'hot') : t.runs ? ran(time(t.ended)) : said(''))
      : t.runs && t.of > t.runs ? said(`${t.runs} of ${t.of} runs`)
      : t.runs ? ran(brief ? time(t.ended).replace(/ [ap]m$/, '') : time(t.ended))
      : item.suspend ? said(`Off until ${monthWords(new Date(item.suspend.untilSec * 1000))}`)
      : t.set ? said(time(+next))
      : said(next ? `Next ${dayWords(next)}` : '');
    return [bar(clock.offline ? t.ran : t.set, t.ran, minutes === 'None' ? 'No water today' : `${t.ran} of ${t.set} min has run`), h('b', { 'data-quiet': !t.ran }, minutes), what];
  }
  /** One line under a zone's name: a change that waits for its clock, or since when its soil is too dry. */
  function lineUnder(x) {
    const [wait] = x.item.waiting;
    if (wait) return h('small', `${waitWords(wait, zoneName(x.item))}, waiting`);
    if (!x.dry) return null;
    const from = root.LRFEngine.s2d(x.dry);
    return h('small', { 'data-tone': 'hot' }, x.S.localDayKey(+from) === x.S.localDayKey(x.S.nowMs()) ? 'Too dry today' : `Too dry since ${dayWords(from)}`);
  }
  /** What waits, in the clock's own words, without the zone's name where the row already says it. */
  function waitWords(wait, name) {
    const words = String(wait.summary || wait.label || wait.action || 'A change'), short = (name ? words.replace(name, '') : words).replace(/\s+/g, ' ').trim();
    return short || words;
  }

  // ── what runs now ──
  const TANK = { desk: 200, phone: 104 };   // px, the height of the soil as a tank
  /**
   * A running zone's soil: { now, end, dry, meter }, in percent, or null where its level is not known. The level is the one its day began with, or as read
   * today; on it come the runs since then, and of this run the minutes that have gone out.
   */
  function soilOf(x) {
    const { item, S, soil } = x, all = Math.max(item.plannedMins || 0, item.leftMins);
    if (!soil || !(soil.perMinute > 0)) return null;
    const began = S.nowMs() - (all - item.leftMins) * 60000, from = Math.max(began, soil.readAt || 0), went = Math.max(0, Math.min(all, (S.nowMs() - from) / 60000));
    // a level read today has the recorded runs in it already
    const before = soil.readAt ? x.unkept.filter(r => Date.parse(r.start) > soil.readAt).reduce((sum, r) => sum + minutesOf(r.seconds), 0) : item.todayMins;
    const at_ = minutes => Math.min(100, Math.round(soil.level + (before + minutes) * soil.perMinute));
    return { now: at_(went), end: at_(went + item.leftMins), dry: Math.round(soil.refill), meter: !!soil.readAt };
  }
  /** The soil as a tank: the water in it now, paler to where this run brings it, and a line where it is too dry. The two levels are named beside it, never on one another. */
  function tank(soil, tall) {
    const y = level => tall - level / 100 * tall, end = Math.max(8, Math.min(y(soil.end), tall - 32)), dry = Math.min(tall - 8, Math.max(y(soil.dry), end + 24));
    const wave = shut_ => `M0 0${'q24 -6 48 0t48 0'.repeat(26)}${shut_ ? `V${tall + 12}H0Z` : ''}`, water = (level, look) => s('g', { 'data-look': look, transform: `translate(-20 ${y(level).toFixed(1)})` }, s('path', { d: wave(true) }), look === 'now' ? s('path', { 'data-look': 'crest', d: wave(false) }) : null);
    const named = (level, words, top) => h('p', { style: { top: `${top}px` } }, h('b', `${level}%`), ` ${words}`);
    return h('div.np-ck-tank', { style: { height: `${tall}px` } },
      h('div', { role: 'img', 'aria-label': `The soil is ${soil.now}% full of usable water, ${soil.meter ? 'by the meter' : 'worked out'}. ${soil.end}% when this run is done. Under ${soil.dry}% it is too dry` },
        s('svg', { 'aria-hidden': 'true' }, s('defs', s('linearGradient', { id: 'np-ck-soil', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: tall }, s('stop'), s('stop', { offset: 1 }))),
          water(soil.end, 'end'), water(soil.now, 'now'), s('line', { x1: 0, x2: '100%', y1: y(soil.dry), y2: y(soil.dry) })),
        h('p', h('b', `${soil.now}%`), h('small', 'in the soil, ', h('span', soil.meter ? 'by the meter' : 'worked out')))),
      h('div', s('svg', { 'aria-hidden': 'true' }, s('path', { d: `M2 ${y(soil.end)}L10 ${end}M2 ${y(soil.dry)}L10 ${dry}` })), named(soil.end, 'when done', end), named(soil.dry, 'is dry', dry)));
  }
  /** A card for each zone that waters now, above the clocks: the minutes left, where, until when, and its Stop, which is its row's. */
  function runCards(v) {
    const on = v.clocks.filter(c => c.live && !c.offline).flatMap(clock => clock.items.map(item => v.of(clock, item))).filter(x => x.item.kind === 'run');
    return on.length ? h('div.np-ck-on', on.map(x => {
      const { clock, item, S } = x, name = zoneName(item), garden = App.state.plan.gardens.find(g => g.id === item.zone?.gardenId), place = garden ? root.LRFHouses.short(garden) : '';
      const [title, half] = !place || name.toLowerCase().includes(place.toLowerCase()) ? [name, clockName(clock)] : [place, name], soil = soilOf(x);
      return h('section', { 'aria-label': `Watering now: ${title}, ${half}`, dataset: { hook: 'ck-on', station: String(item.station.relay) } }, h('p.np-ck-min', h('b', String(item.leftMins)), ' min left'),
        h('p', h('b', title), h('small', half), h('small', `Done at ${S.formatClockTime(S.nowMs() + item.leftMins * 60000)}`)),
        key('Stop', () => S.sendCommand(clock, 'stop', item, null, `Stop ${name}`), { hook: 'ck-on-stop', look: 'white', label: `Stop ${title}, ${half}`, shut: x.shut }), soil ? tank(soil, v.phone ? TANK.phone : TANK.desk) : null);
    })) : null;
  }

  // ── what a press does ──
  const redraw = (x, more) => {
    Object.assign(at, more);
    x.S.draw();
  };
  /** Minutes to begin from: what Autopilot asks for, else the zone's own run, never over its longest. */
  function ask(x, more) {
    x.S.setRunMinutes(x.clock, x.item, x.more ? x.more.minutes : x.S.defaultRunMinutes(x.item));
    redraw(x, more);
  }
  /** A run of the minutes Autopilot asks for is its yes as well, so that the zone is never watered twice for one ask. It counts once the clock's service has taken the run. */
  function start(x) {
    const minutes = x.S.currentRunMinutes(x.clock, x.item);
    at.open = '';
    x.S.sendCommand(x.clock, 'run', x.item, minutes, `Run ${zoneName(x.item)} ${minutes} min`, x.more?.minutes === minutes ? x.more.take : null);
  }
  function minutesStep(x, name) {
    const minutes = x.S.currentRunMinutes(x.clock, x.item), most = x.item.maxMinutes || x.S.MAX_CONTROLLER_MINUTES;
    const by = way => {
      const near = way > 0 ? Math.floor(minutes / 5) * 5 + 5 : Math.ceil(minutes / 5) * 5 - 5;   // fives, and single minutes under five
      x.S.setRunMinutes(x.clock, x.item, minutes < 5 || near < 5 ? minutes + way : near);
      x.S.draw();
    };
    return { minutes, most, el: P.stepper(name, minutes, 'min', by, { least: 1, most }) };
  }
  const startKey = (x, minutes, big) => key(`Start ${minutes} min`, () => start(x), { hook: 'ck-start', look: 'go', big, shut: x.shut });
  const cancelWait = (x, wait) => key('Cancel', () => x.S.cancelWaiting(x.clock, wait), { hook: 'ck-wait-cancel', label: `Cancel ${wait.summary || 'the change that waits'}`, shut: x.shut });
  /** The one key of a zone. press: what Water does, which on a phone opens the zone's page. */
  function zoneKey(x, press) {
    const { clock, item, S } = x, name = zoneName(item);
    if (item.kind === 'run') return key('Stop', () => S.sendCommand(clock, 'stop', item, null, `Stop ${name}`), { hook: 'ck-stop', look: 'pale', label: `Stop ${name}`, shut: x.shut });
    if (item.kind === 'sent') return item.pending ? key('Cancel', () => S.cancelPending(clock, item), { hook: 'ck-sent-cancel', label: `Cancel what was sent to ${name}`, shut: x.shut }) : null;
    if (item.kind === 'fault') return key('See why', () => S.openClock(clock, item.station.id), { hook: 'ck-see-fault', label: `See why ${name} is off` });
    if (clock.offline) return item.waiting[0] ? cancelWait(x, item.waiting[0]) : null;
    return key(x.more ? `Water ${x.more.minutes} min` : 'Water', press, { hook: 'ck-water', look: x.first && !at.open ? 'go' : 'pale', icon: 'drop', label: `Water ${name}${x.more ? `, ${x.more.minutes} min` : ''}`, shut: x.shut });
  }

  // ── a computer ──
  const dayBoxes = (x, ref) => h('span.np-ck-days', DAYS.map(n => {
    const words = minutesOn(x, ref, n);
    return h('span', { 'data-quiet': !/min$/.test(words || ''), title: `${dayWords(dayAt(ref, n))}: ${words || 'not known yet, as the clock tells only its next run'}` }, words || '–');
  }));
  function row(x, ref) {
    const { item } = x, name = h('p', h('b', zoneName(item)), at.setUp ? null : lineUnder(x)), data = { dataset: { hook: 'ck-row', station: String(item.station.relay), kind: item.kind } };
    if (at.setUp) return setUpRow(x, data);
    if (!x.clock.live) return h('div.np-ck-row', data, name);
    if (at.open !== x.id || item.kind === 'run' || item.kind === 'sent' || x.clock.offline) return h('div.np-ck-row', data, name, todayParts(x, ref), zoneKey(x, () => ask(x, { open: x.id })) || h('span'), dayBoxes(x, ref));
    const { minutes, most, el } = minutesStep(x, `Minutes for ${zoneName(item)}`);
    return h('div.np-ck-row', { ...data, 'data-open': true }, name, h('span.np-ck-ask', el, startKey(x, minutes), h('small', item.maxMinutes && minutes >= most ? `${most} min is its longest run` : item.maxMinutes ? '' : 'Longest run not set'),
      key('', () => redraw(x, { open: '' }), { hook: 'ck-ask-close', icon: 'close', look: 'quiet', label: 'Close' })), dayBoxes(x, ref));
  }
  /** What a station is linked to, and the longest run it may have, with the way to change both. */
  function setUpRow(x, data) {
    const { clock, item } = x, most = item.maxMinutes ? `Longest run ${item.maxMinutes} min${item.maxRuns ? ` × ${item.maxRuns} runs` : ''}` : 'Longest run not set';
    return h('div.np-ck-row.np-ck-set', data, h('p', h('b', zoneName(item)), h('small', `Station ${item.station.relay}`)),
      h('span', { 'data-tone': item.clash ? 'hot' : null }, item.clash ? 'Two planner zones name it' : item.zone ? (item.zone.name.toLowerCase().includes(item.gardenLabel.toLowerCase()) ? item.zone.name : `${item.gardenLabel}, ${item.zone.name}`) : 'No zone yet'), h('span', { 'data-quiet': !item.maxMinutes }, most),
      clock.live ? key(item.clash ? 'Choose one' : item.zone ? 'Change' : 'Set up', () => root.LRFWaterView.setUpStation(clock.name, item.station.relay, item), { hook: 'ck-station-link', label: `Set up the zone of ${zoneName(item)}`, look: item.zone ? undefined : 'pale' }) : h('span'));
  }
  const offlineWords = (clock, S) => `Offline since ${clock.offlineSinceMs ? S.formatShortSlot(clock.offlineSinceMs, S.nowMs()) : 'before today'}`;
  /** The gardens a clock waters, the first few of them. */
  function placesOf(clock) {
    const names = [...new Set(clock.items.filter(it => it.zone).map(it => it.zone.gardenId))].map(id => App.state.plan.gardens.find(g => g.id === id)).filter(Boolean).map(g => root.LRFHouses.short(g));
    return names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', ');
  }
  const nameKey = (clock, S) => h('button.np-ck-name', { type: 'button', dataset: { hook: 'ck-open-clock', clock: clock.key }, onclick: () => S.openClock(clock, null) }, h('b', clockName(clock)), P.icon('right'));
  /** A clock that is offline is the grower's to go and see: a To do says so until it is ticked. Nothing is sent. */
  function lookKey(v, clock, big) {
    const text = `Look at ${clockName(clock)}: it is offline`, book = () => App.state.plan.lrfNext?.waterFeed || {};
    if (K.tasks(book()).some(t => !t.done && t.text === text)) return h('strong.np-ck-todo', P.icon('tick'), 'On To do');
    return key('I will go and look', () => v.ctx.save(K.task(book(), { id: App.uid(), text, gardenId: clock.items.find(it => it.zone)?.zone.gardenId || null, date: v.S.localDayKey(v.S.nowMs()), at: new Date().toISOString() }), 'Added a To do'), { hook: 'ck-go-look', look: 'pale', big, shut: v.shut });
  }
  function clockPart(v, clock) {
    const { S, ref } = v, whole = clock.waiting.filter(w => !clock.items.some(it => it.waiting.includes(w)));
    const under = clock.offline ? [h('small', { 'data-tone': 'hot' }, offlineWords(clock, S)), h('small', 'It runs on its own. Water it from here once it is back.')]
      : !clock.live ? h('small', 'Not connected') : clock.clockSuspend ? h('small', `Off until ${monthWords(new Date(clock.clockSuspend.untilSec * 1000))}`) : h('small', placesOf(clock));
    return h('section.np-ck-clock', { 'aria-label': clockName(clock), dataset: { hook: 'ck-clock', clock: clock.key, offline: String(clock.offline) } },
      h('div', nameKey(clock, S), under, clock.offline ? lookKey(v, clock) : null, whole.map(w => h('p.np-ck-wait', h('small', `${waitWords(w)}, waiting`), cancelWait({ S, clock, shut: v.shut }, w)))),
      h('div', clock.items.length ? clock.items.map(item => row(v.of(clock, item), ref)) : h('p.np-ck-none', 'No zone was read from this clock.'),
        at.setUp && clock.totalSlots ? h('p.np-ck-none', `Stations ${clock.read + 1} to ${clock.totalSlots} are free.`) : null));
  }
  const dayHeads = ref => h('div.np-ck-heads', h('span', h('b', `Today, ${dayWords(dayAt(ref, 0))}`), h('span', `${FULL} min`)), h('span.np-ck-days', DAYS.map(n => h('b', dayWords(dayAt(ref, n))))));
  const onWords = v => (n => (v.live.length ? `${n} of ${v.live.length} on` : ''))(v.live.filter(c => !c.offline).length);
  function desk(v) {
    const setUp = key(at.setUp ? 'Done' : 'Set up', () => {
      Object.assign(at, { setUp: !at.setUp, open: '' });
      v.S.draw();
    }, { hook: 'ck-set-up', look: 'white' });
    const more = v.week.extra ? key(`More water ${v.week.extra}?`, () => v.ctx.open('This week'), { hook: 'ck-more-water', icon: 'spark', look: 'white' }) : null;
    const off = v.clocks.filter(c => c.offline), rest = v.clocks.filter(c => !c.offline);
    return [P.head('Water', { tabs: v.ctx.tabs, view: 'Clocks', open: v.ctx.open, keys: [h('span', { dataset: { hook: 'ck-summary' } }, onWords(v)), more, v.clocks.length ? setUp : null] }), notes(v), at.setUp ? null : runCards(v),
      v.live.length || at.setUp ? [at.setUp ? null : dayHeads(v.ref), off.map(c => h('article.np-card.np-ck-card', { 'data-off': true }, clockPart(v, c))), rest.length ? h('article.np-card.np-ck-card', rest.map(c => clockPart(v, c))) : null, foot(v)] : empty(v)];
  }

  // ── both ──
  /** What went wrong, or what a test account would have sent. */
  function notes(v) {
    const { state } = v.S, words = v.hw.error || state.cmdError;
    return [words ? h('p.np-ck-note', { role: 'alert', dataset: { hook: 'ck-error' } }, words) : null, state.testNotice ? h('p.np-ck-note', { role: 'status', dataset: { hook: 'ck-test-notice' } }, state.testNotice) : null];
  }
  /** When the clocks were read, and the runs they made that the watering records do not hold. */
  function foot(v) {
    if (!v.connected) return null;
    const runs = v.pending.ready.length + v.pending.unlinked.length;
    return h('footer.np-ck-foot', runs ? [h('p', h('b', `${count(runs, 'run')} not in your records`)), key('Review and add', () => v.S.openRuns(v.pending), { hook: 'ck-pending-runs' })] : null,
      h('p', v.hw.busy ? 'Reading the clocks…' : v.hw.at ? `Read ${v.S.formatClockTime(v.hw.at)}` : ''), key('Read again', () => v.S.load(true), { hook: 'ck-refresh', shut: v.hw.busy }));
  }
  function empty(v) {
    const { hw } = v, say = (words, go) => h('section.np-empty', { dataset: { hook: 'ck-empty' } }, h('p', words), go || null);
    if (v.friend) return say('The clocks are kept on the owner’s farm.');
    if (hw.error) return say('The clocks can’t be read right now.', key('Read again', () => v.S.load(true), { hook: 'ck-refresh', look: 'go', big: v.phone }));
    if (v.reading) return say('Reading the clocks…');
    if (v.connected || hw.off) return say('No clock is set on your sync service yet.');
    return say('Sign in to Cloud sync to see your clocks here.', key('Cloud sync', () => root.LRFBackupUI.openSync(), { hook: 'ck-sign-in', look: 'go', big: v.phone }));
  }

  // ── a phone ── the clocks, their zones as rows, and a zone's own page
  const openZone = x => {
    at.top = document.getElementById('waterView').scrollTop;
    ask(x, { zone: x.id });
    document.getElementById('waterView').scrollTop = 0;
  };
  const closeZone = v => {
    at.zone = '';
    v.S.draw();
    document.getElementById('waterView').scrollTop = at.top;
  };
  function phoneRow(x, ref) {
    if (!x.clock.live) return h('div.np-ck-line', h('b', zoneName(x.item)));
    return h('div.np-ck-line', { dataset: { hook: 'ck-row', station: String(x.item.station.relay), kind: x.item.kind } }, h('button', { type: 'button', dataset: { hook: 'ck-zone' }, onclick: () => openZone(x) }, h('b', zoneName(x.item)), lineUnder(x), h('span', todayParts(x, ref, true))), zoneKey(x, () => openZone(x)));
  }
  function phoneClock(v, clock) {
    if (clock.offline) return h('section.np-card.np-ck-off', { 'data-off': true, 'aria-label': clockName(clock), dataset: { hook: 'ck-clock', clock: clock.key, offline: 'true' } },
      h('button', { type: 'button', dataset: { hook: 'ck-open-clock', clock: clock.key }, onclick: () => v.S.openClock(clock, null) }, P.icon('clock'), h('span', h('b', `${clockName(clock)} is offline`), h('small', `${offlineWords(clock, v.S).replace('Offline s', 'S')}.${clock.waiting.length ? ` ${count(clock.waiting.length, 'change')} ${clock.waiting.length === 1 ? 'waits' : 'wait'}` : ''}`)), P.icon('right')), lookKey(v, clock, true));
    return h('section.np-ck-group', { 'aria-label': clockName(clock), dataset: { hook: 'ck-clock', clock: clock.key, offline: 'false' } }, h('header', nameKey(clock, v.S), clock.live ? null : h('small', 'Not connected')),
      h('div.np-card', clock.items.length ? clock.items.map(item => phoneRow(v.of(clock, item), v.ref)) : h('p.np-ck-none', 'No zone was read from this clock.')));
  }
  function phonePage(v) {
    const x = at.zone && v.clocks.flatMap(clock => clock.items.map(item => v.of(clock, item))).find(z => z.id === at.zone);
    if (x) return zonePage(v, x);
    return [P.phoneHead('Water', { note: onWords(v) || null }), P.phoneSides('water'), P.phoneTabs('Water page', v.ctx.tabs, 'Clocks', v.ctx.open), notes(v), runCards(v),
      v.live.length ? [[...v.clocks.filter(c => c.offline), ...v.clocks.filter(c => !c.offline)].map(c => phoneClock(v, c)), foot(v), h('p.np-ck-end', 'Zones and longest runs are set up on a computer.')] : empty(v)];
  }
  const bigFigure = (words, under) => h('p.np-ck-big', h('b', words), h('span', under));
  /** The first card of a zone's page: its run now, or the minutes to give it, or why it can't be watered. */
  function nowCard(x) {
    const { clock, item, S } = x, name = clockName(clock), card = (title, ...body) => h('section.np-card.np-ck-now', { 'aria-label': title, dataset: { hook: 'ck-now' } }, h('h3', title), body);
    if (item.kind === 'run') {
      const all = Math.max(item.plannedMins || 0, item.leftMins);
      return card('Watering now', bigFigure(String(item.leftMins), `of ${all} minutes left. Done ${S.formatClockTime(S.nowMs() + item.leftMins * 60000)}`), bar(FULL, FULL * (all - item.leftMins) / all, `${all - item.leftMins} of ${all} min has run`),
        key('Stop', () => S.sendCommand(clock, 'stop', item, null, `Stop ${zoneName(item)}`), { hook: 'ck-stop', look: 'go', big: true, shut: x.shut }));
    }
    if (item.kind === 'sent') return card(item.pending?.unconfirmed ? 'Sent, not read back' : 'Sent', h('p', `It shows as done once ${name} reads it back, usually within a minute.`), zoneKey(x));
    if (item.kind === 'fault') return card('Off: high current', h('p', 'A short in the valve wire or a failing solenoid. It is not a leak.'), zoneKey(x));
    if (clock.offline) return card('Water it now', h('p', `${name} is offline. It can be watered from here once the clock is back.`), item.waiting.map(w => h('p.np-ck-wait', `${waitWords(w, zoneName(item))}, waiting`, cancelWait(x, w))));
    const { minutes, most, el } = minutesStep(x, `Minutes for ${zoneName(item)}`);
    return card('Water it now', el, h('p.np-ck-most', item.maxMinutes ? `minutes, ${most} at most` : 'minutes. Its longest run is not set'), startKey(x, minutes, true));
  }
  function zonePage(v, x) {
    const { item, S } = x, { ref } = v, line = (d, drawn, words, now) => h('div', { 'data-now': !!now }, h('b', dayWords(d)), drawn, h('span', { 'data-quiet': !/min$/.test(words) }, words));
    const past = [3, 2, 1].map(n => {
      const day = dayAt(ref, -n), key_ = S.localDayKey(+day), minutes = x.runs.filter(r => S.localDayKey(Date.parse(r.start)) === key_).reduce((sum, r) => sum + minutesOf(r.seconds), 0);
      return line(day, bar(minutes, minutes, `${minutes} min ran`), minutes ? `${minutes} min` : 'None');
    });
    const ahead = DAYS.map(n => {
      const words = minutesOn(x, ref, n), minutes = parseInt(words, 10) || 0;
      return line(dayAt(ref, n), bar(minutes, 0, words || 'Not known yet'), words || 'Not known');
    });
    return [P.phoneHead(root.LRFUI.own(zoneName(item)), { note: x.dry ? lineUnder({ ...x, item: { ...item, waiting: [] } }) : clockName(x.clock), back: () => closeZone(v) }), notes(v), nowCard(x),
      h('section.np-ck-group', { 'aria-label': 'Its week' }, h('header', h('b', 'Its week')), h('div.np-card.np-ck-week', past, h('div', { 'data-now': true }, h('b', dayWords(dayAt(ref, 0))), todayParts(x, ref, true)), ahead))];
  }

  /**
   * The page into its own ground. from: { clocks, pending, hw, ctx, S, phone, friend, connected }. What the week says of each zone, too dry
   * and what is asked for it, is This week's own reading (js/waterweekview.js), so the two pages never say two things.
   */
  function render(el, from) {
    const { S, clocks, hw } = from, ref = S.nowMs(), week = from.ctx.week(hw.status);
    const v = { ...from, ref, week, shut: !!App.windowState(), live: clocks.filter(c => c.live), reading: from.connected && !hw.status && !hw.error };
    const known = new Map();
    v.of = (clock, item) => known.get(item);
    for (const clock of clocks) for (const item of clock.items) {
      const said_ = week.zones.get(item.zone?.id) || {}, runs = clock.live ? hw.runs.filter(r => r && r.c === clock.id && r.relay === item.station.relay && r.start && r.confirmed !== false) : [], byDay = new Map();
      for (const r of runs) if (r.by === 'schedule') byDay.set(S.localDayKey(Date.parse(r.start)), (byDay.get(S.localDayKey(Date.parse(r.start))) || 0) + 1);
      const last = runs.filter(r => r.by === 'schedule').sort((a, b) => Date.parse(b.start) - Date.parse(a.start))[0];
      known.set(item, { S, clock, item, shut: v.shut, id: `${clock.key}:${item.station.id}`, runs, byDay, each: minutesOf(item.station.run) || minutesOf(last?.planned || last?.seconds), soil: said_.soil, unkept: [...from.pending.ready, ...from.pending.unlinked].map(p => p.run).filter(r => runs.includes(r)), dry: said_.dry, under: said_.under, answered: said_.answered, more: said_.ask || null });
    }
    // One solid key: the driest zone that a press can water and that nobody has answered for.
    const [first] = [...known.values()].filter(x => x.dry && !x.answered && x.clock.live && !x.clock.offline && !['run', 'sent', 'fault'].includes(x.item.kind)).sort((a, b) => a.under - b.under);
    if (first) first.first = true;
    const held = root.LRFDosatronView.focused(el);
    el.toggleAttribute('data-phone', from.phone);
    el.replaceChildren(...(from.phone ? phonePage(v) : desk(v)).flat(Infinity).filter(Boolean));
    held();
  }

  root.LRFClocksPage = { render, shut };
})(typeof window !== 'undefined' ? window : globalThis);
