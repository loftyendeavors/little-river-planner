/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Today on a helper's own phone (#482): what is said of a job there in place of the grower's words, and what their presses record. The page
 * itself is js/today.js, and its jobs are js/sowview.js's, as in the grower's planner; both ask here where `LRFApp.crew` is set.
 *
 *   LRFCrewToday.page(m)              the day without its jobs on hold among the ones to do: they stand in m.held
 *   LRFCrewToday.can(t, now)          may it be recorded: it is due, and its bed is free
 *   LRFCrewToday.where(t)             its crop and its bed
 *   LRFCrewToday.under(t)             the small lines under its name
 *   LRFCrewToday.did(t, press)        { name, at, own, waits } of a job that is recorded, null where nobody's name is on it
 *   LRFCrewToday.addedBy(t)           "added by Maya", '' for one of the grower's own To dos
 *   LRFCrewToday.card(t, m, parts)    a job's card
 *   LRFCrewToday.over(m)              the card that lies over the page: what is in the way of a job, or a job to add
 *   LRFCrewToday.walkCard(over)       "Walk the houses", over the jobs or under them
 *   LRFCrewToday.addKey()             "Add job"
 *   LRFCrewToday.shut()               that card closed; true where one was open
 *   LRFCrewToday.clock(at)            a moment as the page says it: 9:05
 *   LRFCrewToday.done(jobs, day, stays)  [{ t, items, day? }] recorded, and what of them stays to do in words; .tick(todo) and .back(t) likewise
 */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const P = root.LRFParts;
  const Take = root.LRFCrewTake;
  const Week = root.LRFWeek;
  const T = root.LRFTrays;
  const E = root.LRFEngine;
  const UI = root.LRFUI;
  const { h, num, toast } = UI;
  const Desk = () => root.LRFSowView.desk;
  const isOpen = t => t.state === 'open' || t.state === 'part';
  const clock = at => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/, '');
  const dayOf = iso => {
    const day = E.s2d(iso);
    return `${UI.DAYS[day.getDay()]} ${UI.day(day)}`;
  };
  const low = words => words.charAt(0).toLowerCase() + words.slice(1);
  const jobKey = t => t.key.slice(0, 200);
  const redraw = () => root.LRFSowView.render();

  // ── the day ──
  /** On hold: something else still stands in its bed on that day, today where none is said. A late job whose bed has come free since is not. */
  const held = (t, day = App.today()) => isOpen(t) && Desk().freeOn(t) > day;   // 'never' comes after every day
  const can = (t, now) => isOpen(t) && t.due <= now && !held(t);
  function page(m) {
    const day = { ...m, earlier: [], said: null, held: [] };
    if (!m.day) return day;   // the week has each day's jobs together, those on hold among them
    const waits = t => held(t, m.day > m.now ? m.day : m.now);
    const free = rows => rows.filter(t => !waits(t));
    return { ...day, late: free(m.late), own: free(m.own), held: [...m.late, ...m.own].filter(waits) };
  }
  /** What a job is and where. A tray sown for a customer says only that it goes out alive: whose it is stays with the grower. */
  function whereOf(t) {
    if (t.id === 'live') return 'Live trays';
    const crop = t.id !== 'out' && t.line.variety ? T.short(t.line.crop.name) : '';
    return [crop, Desk().place(t)].filter(Boolean).join(', ');
  }
  /** What the crew has said stands in the way of a job, the last of it. */
  function toldOf(t) {
    const ids = new Set(t.items().map(i => `${i.id}|${i.kind}`));
    return Take.open(App.state.plan, App.state.engine).filter(x => x.kind === 'cant' && (x.items || []).some(i => ids.has(`${i.id}|${i.kind}`))).pop() || null;
  }
  function toldWords(x) {
    const why = low(x.more || x.why);
    if (App.crew.waits(x.id)) return `Kept on this phone: ${why}`;
    return `${App.crew.mine(x.id) ? 'You' : x.who} told ${App.crew.owner()}: ${why}`;
  }
  const holds = t => (Desk().freeOn(t) === 'never' ? 'What is in its bed stays all season' : `Bed free ${dayOf(Desk().freeOn(t))}`);
  /** What the grower shared of a job's notes, in the grower's words. */
  const notesOf = t => Desk().shared(t).map(x => `“${x}”`);
  function under(t) {
    const told = isOpen(t) ? toldOf(t) : null;
    return [h('small', told ? toldWords(told) : whereOf(t)), held(t) ? h('small', holds(t)) : null, isOpen(t) ? notesOf(t).map(x => h('small', x)) : null];
  }

  // ── the walk ──
  /**
   * Its card, for whoever is let in to walk the houses: over the jobs while a house is still to be walked this week, under them after. Null where
   * this is not its place, or nothing stands in a house.
   */
  function walkCard(over) {
    if (!App.crew.walks()) return null;
    const today = App.today();
    const houses = root.LRFWalkView.houses(today);
    const { walks = {} } = (App.state.plan.lrfNext || {}).waterFeed || {};
    const ends = houses.map(stop => Object.values(walks).filter(w => w.gardenId === stop.gardenId && w.pages && w.pages.finish).map(w => w.date).sort().pop() || '');
    const { weekOf } = root.LRFAdviceLog;
    const due = ends.some(day => !day || weekOf(day) < weekOf(today));
    if (!houses.length || due !== over) return null;
    const last = ends.sort().pop();
    const { day: asked } = App.crew.asked() || {};
    const short = asked === today ? null : h('small', `Leaks, soil and wilting are asked once ${App.crew.owner()}’s planner has been open today`);
    const when = last ? `, last walked ${last === today ? 'today' : UI.day(E.s2d(last))}` : '';
    return h('section.np-card.np-crew-news.np-crew-walk', { 'aria-label': 'Walk the houses', dataset: { hook: 'crew-walk-card' } }, h('div.np-crew-line', h('p', h('b', 'Walk the houses'), h('small', `${num(houses.length)} ${houses.length === 1 ? 'house' : 'houses'}${when}`), short),
      P.key('Walk', () => root.LRFWalkView.open(), { look: due ? 'go' : 'white', hook: 'crew-walk' })));
  }

  // ── who and when ──
  /** The records a job that is done stands on, the last first; of one press of it (Desk's pressesOf), where that is given. */
  function recordsOf(t, press) {
    const kindOf = m => (t.sow ? m.s.kind : t.line.kind);
    return t.line.members.filter(m => !press || press.items.some(i => i.id === m.p.id)).map(m => Week.lastRecord(m.p, kindOf(m))).filter(Boolean).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  const said = x => (x && x.who ? { name: x.who, at: clock(x.at), own: !!App.crew && App.crew.mine(x.rec), waits: !!App.crew && App.crew.waits(x.rec) } : null);
  function did(t, press) {
    if (t.tick) return said(t.tick);
    if (!t.line || t.state === 'skipped') return null;
    const all = recordsOf(t, press);
    const last = said(all[0]);
    return last && { ...last, own: all.every(x => App.crew && App.crew.mine(x.rec)) };   // what another person did is theirs, or the grower's, to take back
  }
  const addedBy = t => (t.rec && t.who ? `added by ${App.crew && App.crew.mine(t.rec) ? 'you' : t.who}` : '');

  // ── the cards ──
  let open = null;   // { kind: 'cant', key, why, more } or { kind: 'add', text, gardenId }
  function shut() {
    const was = !!open;
    open = null;
    return was;
  }
  function close() {
    shut();
    redraw();
  }
  const head = (sign, title, note) => h('header', sign, h('p', h('b', title), h('small', note)), P.key('', close, { icon: 'close', label: 'Close' }));
  const sheet = (label, ...inside) => h('section.np-card.np-job-card.np-crew-card', { role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, inside);
  function card(t, m, { name, tile, place, facts, how, go, close: cross }) {
    const waits = held(t);
    const told = toldOf(t);
    return h('section.np-card.np-job-card', { role: 'dialog', 'aria-modal': 'true', 'aria-label': name, dataset: { line: t.key, kind: t.id, state: t.state, due: t.due, card: '1', hook: 'tasks-card' } },
      h('header', tile(true), h('p', h('b', name), h('small', t.id === 'live' ? 'Live trays' : [t.id !== 'out' && t.line.variety ? `${T.short(t.line.crop.name)}, ` : null, place.words])), cross),
      how ? h('p', how) : null,
      waits ? h('p', `On hold. ${holds(t)}.`) : null,
      isOpen(t) ? notesOf(t).map(x => h('p', x)) : null,
      facts,
      told ? h('p', `${toldWords(told)}.`) : null,
      can(t, m.now) ? [go, P.key(told ? `${App.crew.mine(told.id) ? 'You' : told.who} told ${App.crew.owner()}` : 'Can’t do it', () => {
        open = { kind: 'cant', key: t.key, why: '', more: '' };
        redraw();
      }, { big: true, shut: !!told, hook: 'crew-cant' })] : null,
      t.id === 'live' ? null : place.pick);
  }

  const WHY = ['The bed isn’t ready', 'Something ran out', 'No time today', 'Something else'];
  function cantCard(t, { name, tile }) {
    const say = h('input.np-input', { type: 'text', maxLength: 200, placeholder: 'Say more, if it helps', 'aria-label': 'Say more, if it helps', value: open.more, oninput: () => (open.more = say.value) });
    const go = P.key(UI.own(App.crew.owner(), 'Tell '), () => {
      const { why } = open;
      const more = open.more.trim();
      shut();
      Desk().shutJob();
      const ids = App.crew.record({ kind: 'cant', job: jobKey(t), data: { name, why, ...(more ? { more } : {}), items: t.items().map(({ id, kind }) => ({ id, kind })) } });
      toast(`${name}: ${App.crew.owner()} will see it`, { label: 'Undo', run: () => App.crew.takeBack(...ids) });
    }, { look: 'go', big: true, shut: !open.why, hook: 'crew-tell' });
    const rows = h('div.np-crew-why', { role: 'radiogroup', 'aria-label': 'What stands in the way' }, WHY.map(why => h('button', { type: 'button', role: 'radio', 'aria-checked': String(why === open.why), onclick: e => {
      open.why = why;
      for (const b of rows.children) b.setAttribute('aria-checked', String(b === e.currentTarget));
      go.disabled = false;
    } }, h('i', P.icon('tick')), why)));
    return sheet(`Can’t do it: ${name}`, head(tile(true), name, 'What’s in the way?'), rows, say, go);
  }
  function addCard() {
    const text = h('input.np-input', { type: 'text', maxLength: 200, placeholder: 'Fix the door on House B', value: open.text, oninput: () => {
      open.text = text.value;
      go.disabled = !text.value.trim();
    } });
    // A job in a garden the farm leaves out would stand on nobody's list, so only the gardens it shows are offered.
    const shows = App.shows();
    const where = h('select.np-input', { onchange: () => (open.gardenId = where.value) }, h('option', { value: '' }, 'Anywhere'),
      App.state.plan.gardens.filter(g => g.active !== false && shows.garden(g)).map(g => h('option', { value: g.id, selected: g.id === open.gardenId }, g.name)));
    const go = P.key('Add it', () => {
      const { gardenId } = open;
      const words = open.text.trim();
      shut();
      const ids = App.crew.record({ kind: 'job', data: { text: words, ...(gardenId ? { gardenId } : {}) } });
      toast(`${words}: added to today`, { label: 'Undo', run: () => App.crew.takeBack(...ids) });
    }, { look: 'go', big: true, shut: !open.text.trim(), hook: 'crew-add-it' });
    return sheet('Add a job', head(h('span.np-tile.np-sign', P.icon('pen')), 'Add a job', 'Everyone sees it on today’s list'), h('label.np-crew-field', h('b', 'What needs doing?'), text), h('label.np-crew-field', h('b', 'Where?'), where), go);
  }
  /** partsOf(t): a job's name and its tile, as the page has them. */
  function over(m, partsOf) {
    if (!open) return null;
    if (open.kind === 'add') return addCard();
    const t = m.jobs.find(x => x.key === open.key);
    if (t && can(t, m.now) && !toldOf(t)) return cantCard(t, partsOf(t));
    shut();   // it has been done, or said, on another phone meanwhile
    return null;
  }
  const addKey = () => P.key('Add job', () => {
    UI.hideToast();
    open = { kind: 'add', text: '', gardenId: '' };
    redraw();
  }, { look: 'white', label: 'Add a job', hook: 'crew-add' });

  // ── what a press records ──
  const jobs = n => `${num(n)} jobs`;
  function done(list, day, stays) {
    const { nameOf } = root.LRFToday;   // as the row says it, so that the grower who is told of it finds the same job
    const ids = App.crew.record(...list.map(({ t, items, day: own }) => ({ kind: 'done', day: own || day, job: jobKey(t), data: { name: nameOf(t), items: items.map(({ id, kind }) => ({ id, kind })) } })));
    toast([list.length === 1 ? `${nameOf(list[0].t)}: done` : `${jobs(list.length)} done`, stays].filter(Boolean).join(' · '), { label: 'Undo', run: () => App.crew.takeBack(...ids) });
    return true;
  }
  /** A To do of a house or a field. */
  function tick(todo) {
    if (todo.done) {
      if (todo.tick && App.crew.mine(todo.tick.rec)) App.crew.takeBack(todo.tick.rec);
      return;
    }
    const ids = App.crew.record({ kind: 'done', job: `task|${todo.id}`.slice(0, 200), data: { task: todo.id, name: todo.text } });
    toast(`${todo.text}: done`, { label: 'Undo', run: () => App.crew.takeBack(...ids) });
  }
  function back(t) {
    const ids = [...new Set(recordsOf(t).map(x => x.rec).filter(App.crew ? App.crew.mine : () => false))];
    if (!ids.length) return;
    App.crew.takeBack(...ids);
    toast(`${t.title}: taken back`);   // not "back on the list": a sowing over two weeks late has left it
  }

  root.LRFCrewToday = { page, can, where: whereOf, under, did, addedBy, card, over, walkCard, addKey, shut, done, tick, back, clock };
})(window);
