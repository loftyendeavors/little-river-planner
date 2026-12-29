/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Sowings never done, more than two weeks late: they leave Today's jobs and stand as one line under the days. The line opens them, to drop or to give a new day. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, T = root.LRFTrays;
  const { h, num, day } = UI, Desk = () => root.LRFSowView.desk, d = iso => E.s2d(iso), diff = (a, b) => E.dayDiff(d(a), d(b));
  // a batch of a weekly demand stays among the late jobs: it can't be dropped by itself (js/trays.js removable), only skipped; so does work of an earlier year, which has a line of its own
  const weekly = t => t.items().some(i => (App.state.engine.planting(i.id) || {}).liveTray);
  // what has been picked was sown, though nobody ticked it
  const picked = () => new Set(((App.state.plan.lrfNext || {}).harvestEntries || []).map(x => x.plantingId));
  const isMissed = (t, now) => !!t.sow && !t.before && (t.state === 'open' || t.state === 'part') && diff(now, t.due) > API.wait && !weekly(t);
  const sowings = n => `${num(n)} sowing${n === 1 ? '' : 's'}`;
  const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
  let dialog = null, moving = null, said = null;   // said: the answer to the last press here, { text, actions, step }: a message on the page can't be pressed while a window stands over it
  const lastStep = () => App.state.undo.at(-1) || null;
  const API = { wait: 14 };   // days a sowing stays among the late jobs: after them the day it was for is gone
  let cut = null;
  /** Of every job of the plan, those of sowings missed: the sowings themselves, first due first, and the later work of the same plantings, which can't be done until they are sown (`gone`, both together). */
  function split(jobs, now) {
    if (cut && cut.jobs === jobs && cut.now === now && cut.wait === API.wait) return cut;
    const had = picked(), missed = jobs.filter(t => isMissed(t, now) && !t.items().some(i => had.has(i.id))).sort((a, b) => a.due.localeCompare(b.due)), ids = new Set(missed.flatMap(t => t.items().map(i => i.id)));
    const waits = t => (t.state === 'open' || t.state === 'part') && !!t.items().length && t.items().every(i => ids.has(i.id));
    return cut = { jobs, now, wait: API.wait, missed, gone: ids.size ? new Set(jobs.filter(t => missed.includes(t) || waits(t))) : new Set() };
  }
  const tile = t => P.tile({ varietyId: t.line.variety && t.line.variety.id, cropId: t.line.crop.id, color: App.state.engine.cropColor(t.line.crop), label: t.line.name });
  /** The next sowing of the same crop after a missed one: done already, or still to come. One that is late itself may never be sown, so it stands for nothing here. */
  const nextOf = (t, m) => m.jobs.filter(x => x.sow && x.line.crop.id === t.line.crop.id && x.due > t.due && (x.state === 'done' || (x.state !== 'skipped' && x.due >= m.now))).sort((a, b) => a.due.localeCompare(b.due))[0] || null;
  function line(m) {
    if (!m.live || !m.missed.length) return null;
    const n = m.missed.length, seen = new Map(m.missed.map(t => [t.line.crop.id, t]));
    return h('button.np-missed', { type: 'button', 'aria-haspopup': 'dialog', dataset: { hook: 'tasks-missed-line' }, onclick: () => open() }, h('b.np-missed-n', num(n)),
      h('span', h('b', n === 1 ? 'sowing was never done' : 'sowings were never done'), h('small', `over two weeks late, since ${day(d(m.missed[0].due))}`)),
      h('span.np-stack', { 'aria-hidden': 'true' }, [...seen.values()].slice(0, 5).map(tile)), h('span.np-missed-go', 'Drop or Move'), P.icon('right'));
  }
  const page = () => Desk().page();
  function drop(rows) {
    moving = null;
    App.removePlantings([...new Set(rows.flatMap(t => t.items().map(i => i.id)))], `${sowings(rows.length)} dropped`);
    fill();
  }
  function rowEl(t, m) {
    const next = nextOf(t, m), name = t.line.variety ? t.line.name : T.short(t.line.crop.name), on = moving === t.key, places = Desk().place(t);
    const says = next ? (next.state === 'done' ? `sown again ${day(d(next.on))}` : `next sowing ${day(d(next.due))}`) : '';
    const key = (words, run, look) => {
      const el = P.key(words, run, look ? { look } : {});
      el.setAttribute('aria-label', `${words} ${name}`);
      return el;
    };
    const wasSown = () => {
      shut();
      Desk().record([t.key]);
    };
    const move = () => {
      moving = on ? null : t.key;
      root.LRFTodayPutOff.drop();
      fill();
    };
    return h('div.np-missed-row', { 'data-on': on }, h('button.np-ring', { type: 'button', role: 'checkbox', 'aria-checked': 'false', 'aria-label': `${name} was sown`, onclick: wasSown }, h('i', P.icon('tick'))), tile(t), h('p', h('b', name), h('small', [t.line.variety ? T.short(t.line.crop.name) : '', places].filter(Boolean).join(', ')), says ? h('small', cap(says)) : null), h('span.np-missed-age', h('b', num(diff(m.now, t.due))), ' days late'),
      h('div.np-two', key('Drop', () => drop([t])), key('Move', move, on ? 'pale' : null)),
      on ? root.LRFTodayPutOff.inWindow(t, m) : null);
  }
  const saidEl = () => (said ? h('p', { role: 'status' }, h('span', said.text), said.actions.map(a => P.key(a.label, () => {
    const { step } = said;
    said = null;
    if (a.run === App.undo) App.undo({ forStep: step });
    else a.run();
    fill();
  }, { look: 'pale' }))) : null);
  /** Drawn again after a press here, an Undo or another device's change, with the keyboard kept on the same key, else on the row that took its place. */
  function fill() {
    if (!dialog) return;
    const m = page(), again = m.missed.filter(t => nextOf(t, m)), last = m.missed.filter(t => !nextOf(t, m)), list = dialog.querySelector('.np-missed-list');
    if (!m.missed.length) return shut();
    if (moving && !m.missed.some(t => t.key === moving)) {
      moving = null;
      root.LRFTodayPutOff.drop();
    }
    if (said && said.actions.length && said.step !== lastStep()) said = null;
    const name = b => [b.dataset.day, b.getAttribute('aria-label') || b.textContent].join('|'), keys = () => [...dialog.querySelectorAll('.np-missed-body button')].filter(b => !b.disabled), was = keys().indexOf(document.activeElement), held = was < 0 ? '' : name(document.activeElement), at = dialog.scrollTop;
    const group = (rows, title, small, all) => (rows.length ? h('section', h('header', h('div', h('h3', title), h('p', small)), all && rows.length > 1 ? P.key(all, () => drop(rows), { look: 'pale' }) : null), rows.map(t => rowEl(t, m))) : null);
    list.replaceChildren(...[
      group(last, 'No Later Sowing', 'No sowing of the crop after these is done, or planned from today on'),
      group(again, 'Sown Again Later', 'A later sowing of the same crop is done or planned', `Drop ${again.length === 2 ? 'Both' : `All ${num(again.length)}`}`)].filter(Boolean));
    dialog.querySelector('.np-missed-said').replaceChildren(...[saidEl()].filter(Boolean));
    dialog.querySelector('h2').textContent = `${num(m.missed.length)} Sowing${m.missed.length === 1 ? '' : 's'} Never Done`;
    dialog.scrollTop = at;
    if (was >= 0) (keys().find(b => name(b) === held) || list.querySelector('.np-off [data-first]') || list.querySelector('.np-off button') || keys()[Math.min(was, keys().length - 1)])?.focus({ preventScroll: true });
  }
  function shut() {
    if (!dialog) return;
    const el = dialog, left = said;
    dialog = moving = said = null;
    root.LRFTodayPutOff.drop();
    el.close();
    el.remove();
    if (left && left.actions.length && left.step === lastStep()) UI.toast(left.text, left.actions);   // its Undo is still wanted when the last sowing is gone
    (document.querySelector('#swWrap .np-missed') || document.querySelector('#tkRows button'))?.focus({ preventScroll: true });
  }
  function open() {
    shut();
    Desk().shutJob();
    root.LRFSowView.render();
    dialog = P.sheet('Sowings never done', { note: h('small', 'Sown after all? Press its ring. Dropped, its bed is free and its harvest leaves the forecast.'), close: shut, hook: 'tasks-missed-window' }, h('div.np-missed-body', h('div.np-missed-list'), h('div.np-missed-said')));
    dialog.classList.add('np-missed-window');
    document.body.append(dialog);
    fill();
    dialog.showModal();
  }
  UI.answerHere((text, actions) => {
    if (!dialog) return false;
    said = { text, actions, step: lastStep() };
    fill();
    return true;
  });
  root.LRFTodayMissed = Object.assign(API, { split, line, open, refresh: fill, on: () => !!dialog });
})(window);
