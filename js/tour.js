/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout shows a grower around on the planner's own pages: five stops, then the other pages, a few stops each (#1296).
 * Drawing: docs/design/scout-tour/round-3/.
 *
 * It runs in a practice copy (js/putaway.js), so a press on the real control is harmless. A copy can store nothing: where the grower is
 * stands in the page's address (?tour=), which leaving the copy keeps, and the planner itself writes it down as it opens again.
 *
 * A stop is { view, say, at, row, press, before, when }:
 *   view    the page it is on. say: her line, in js/scoutwords.js
 *   at()    the thing she names, an element or { box, press } where it is drawn on a canvas; null while the page is still arriving
 *   row     from that element to the one that is lifted off the page
 *   press   the grower presses it and she goes on; without it she only points
 *   before  what has to be so first. when(): false leaves the stop out, on a farm without the thing
 */
(function (root) {
  'use strict';
  const { h, s, clear } = root.LRFUI, Parts = root.LRFParts, App = root.LRFApp, Away = root.LRFPutAway, Say = root.LRFScoutWords.tour;
  const KEPT = 'lrf-next:tour', AT = 'tour', footHigh = () => document.getElementById('phoneBar').offsetHeight + 16;   // the bar at a phone's foot, with its drawer when that is open, and a little air
  const phone = Parts.onPhone, seen = el => el.getClientRects().length > 0;
  const one = sel => [...document.querySelectorAll(sel)].find(seen) || null;
  const saying = (sel, words) => [...document.querySelectorAll(sel)].find(el => seen(el) && words.test(el.textContent)) || null;
  const tabOn = view => !document.querySelector(`[data-view-btn="${view}"]`).hidden;
  const word = name => one(phone() ? `#phoneBar [data-place="${name}"]` : `[data-word-btn="${name}"]`);

  // ── the stops ──
  let picked = '';   // the garden she points at, the same one while its stop lasts
  const span = garden => {
    const boxes = garden.beds.map(b => root.LRFMapPage.boxOf(b.id)).filter(Boolean);
    if (!boxes.length) return null;
    const x = Math.min(...boxes.map(b => b.left)) - 10, y = Math.min(...boxes.map(b => b.top)) - 38;
    return new DOMRect(x, y, Math.max(...boxes.map(b => b.right)) + 10 - x, Math.max(...boxes.map(b => b.bottom)) + 24 - y);
  };
  /** On a phone the first garden's tile; on a computer the largest garden that is whole on the screen. */
  function garden() {
    if (phone()) return one('.np-fm-tile[data-garden]');
    const page = root.LRFMapPage, lay = page.lay();
    if (!page.showing() || !lay || !one('#mapPage[data-ready]')) return null;
    const area = document.querySelector('.np-map').getBoundingClientRect(), all = lay.gardens.map(g => ({ id: g.id, box: span(g) })).filter(g => g.box);
    const whole = all.filter(({ box }) => box.left >= area.left && box.top >= area.top && box.right <= area.right && box.bottom <= area.bottom);
    const best = all.find(g => g.id === picked) || (whole.length ? whole : all).sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height)[0];
    if (!best) return null;
    picked = best.id;
    return { box: best.box, press: () => page.garden(best.id) };
  }
  const job = () => one('.np-do:not(.ticking) .np-ring');
  const MAIN = [
    { view: 'sow', say: Say.tick, at: job, row: el => el.closest('.np-do'), press: true, when: job },
    { view: 'sow', say: Say.undo, at: () => saying('.np-toast .toast-action', /^Undo$/) || one('#undoBtn:not(:disabled)'), press: true, when: job, instead: () => App.state.undo.length && App.undo() },
    { view: 'sow', say: Say.map, at: () => word('map'), press: true },
    { view: 'map', say: Say.garden, at: garden, press: true, before: () => {
      picked = '';
      const acts = root.LRFMapPage.acts();
      if (acts && acts.garden.now) acts.whole();   // one is open already, where she comes back to this stop
    }, when: () => App.state.plan.beds.some(App.shows().bed) },
    { say: Say.harvest, at: () => word('harvest'), press: true }];
  /** The other pages, in the order of the bar. view: the page, left out with its part of the farm. */
  const PAGES = [
    { id: 'plan', name: 'Plan', icon: 'season', view: 'timeline', stops: [
      { say: Say.planRows, at: () => one('main .np-tl-row[data-bed]') },
      { say: Say.planBar, at: () => one('main .np-tl-bar[data-planting]') },
      { say: Say.planRoom, at: () => saying('main .np-key', /^Open ground/) }] },
    { id: 'nursery', name: 'Nursery', icon: 'tray', view: 'trays', stops: [
      { say: Say.nurseryDays, at: () => one('#nuDays') },
      { say: Say.nurseryTray, at: () => one('main .np-nursery .np-group') },
      { say: Say.nurseryShort, at: () => saying('main .np-line-card', /short of/) }] },
    { id: 'houses', name: 'Houses', icon: 'house', view: 'climate', stops: [
      { say: Say.housesNow, at: () => one('.np-ov-strip') || one('main .np-ov-place') },
      { say: Say.housesNight, at: () => one('main .np-ov-night') || saying('.np-topkeys .np-key', /^Tonight/) }] },
    { id: 'field', name: 'Field', icon: 'field', view: 'fields', stops: [
      { say: Say.fieldMap, at: () => one('.np-fl-map') },
      { say: Say.fieldFirst, at: () => one('main :is(.np-fl-zone, .np-fl-tile button)') }] },
    { id: 'water', name: 'Water', icon: 'drop', view: 'water', stops: [
      { say: Say.waterStart, at: () => one('.np-ww-land .np-key') },
      { say: Say.waterGarden, at: () => one('main .np-ww-card') },
      { say: Say.waterWeek, at: () => one('main .np-ww-lead .np-key') }] },
    { id: 'seed', name: 'Seed', icon: 'packet', view: 'seeds', stops: [
      { say: Say.seedRow, at: () => one('main .np-sp-row') || one('#sdScroll .np-sd-r:not(.np-sd-hd)') },
      { say: Say.seedCount, at: () => saying('main #sdCount', /./) || saying('.np-sp-tools .np-key', /^Count seed$/) },
      { say: Say.seedShort, at: () => saying('#sdFilters button', /^Short/) || saying('.np-seedphone .np-tabs button', /^To order/), press: true }] }];
  const pages = () => PAGES.filter(p => tabOn(p.view));

  // ── where the grower is: { at: 0 to 4, or 'pages' once the five are done, been: pages seen, quiet } ──
  const words = note => [note.at, note.been.join('-'), note.quiet ? 'q' : ''].join('.');
  function read(text) {
    const [, at, been, quiet] = /^([0-4]|pages)\.([a-z-]*)\.(q?)$/.exec(text || '') || [];
    return at ? { at: at === 'pages' ? at : +at, been: been.split('-').filter(id => PAGES.some(p => p.id === id)), quiet: !!quiet } : null;
  }
  const address = () => new URL(root.location.href);
  const show = url => root.history.replaceState(root.history.state, '', url.href);
  function kept() {
    try {
      return read(root.localStorage.getItem(KEPT));
    } catch {
      return null;   // a browser that keeps nothing: each tour is a first one
    }
  }
  function keep(note) {
    try {
      root.localStorage.setItem(KEPT, words(note));
    } catch { /* the same */ }
  }
  let note = { at: 0, been: [], quiet: false };
  function mark(change) {
    note = { ...note, ...change };
    const url = address();
    url.searchParams.set(AT, words(note));
    show(url);
  }

  // ── her card ──
  let card = null, light = null, sound = null, run = null, i = 0, aim = null, lifted = null, due = 0, watch = 0, line = '', pressed = false;
  function build() {
    if (card) return;
    document.body.classList.add('np-touring');
    light = h('i.np-tour-light', { hidden: true });
    card = h('section.np-tour', { role: 'dialog', 'aria-label': 'Scout shows you around', tabindex: '-1', dataset: { hook: 'tour' }, onkeydown: e => {
      if (e.key === 'Enter' && e.target === card) card.querySelector('.np-tour-keys [data-look="go"]').click();
    } });
    document.body.append(light, card);
  }
  function takeDown() {
    if (!card) return;
    drop();
    hush();
    document.body.classList.remove('np-touring');
    light.remove();
    card.remove();
    card = light = run = null;
  }
  const crest = () => h('span.np-tour-crest', document.querySelector('#pmark svg').cloneNode(true));
  const ring = share => s('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' }, s('circle', { cx: 32, cy: 32, r: 28 }),
    share ? s('circle', { cx: 32, cy: 32, r: 28, 'data-done': '', pathLength: 100, 'stroke-dasharray': `${share * 100} 100` }) : null);
  const horn = () => s('svg', { class: 'np-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M4 10v4h3.5L12 18V6L7.5 10ZM15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10' }));
  function hush() {
    clearTimeout(sound);
    root.LRFScoutDay.stop();
  }
  function speak() {
    hush();
    if (note.quiet) return;
    // A browser that lets a page make sound only after a press keeps it waiting: the line is then read, not said late.
    const out = root.LRFScoutVoice.wake();
    sound = setTimeout(() => (!out || out.state === 'running') && root.LRFRiverBar.say(line), out && out.state !== 'running' ? 250 : 0);
  }
  function draw(share, head, text, keys, extra) {
    const mine = !document.activeElement || document.activeElement === document.body || card.contains(document.activeElement);
    line = text;
    const quiet = Parts.key([horn(), h('span', 'Quiet')], () => {
      mark({ quiet: !note.quiet });
      quiet.setAttribute('aria-pressed', String(note.quiet));
      speak();
    }, { look: 'pale', on: note.quiet, hook: 'tour-quiet' });
    clear(card).append(h('header', h('span.np-tour-ring', ring(share), crest()), h('p', h('b', 'Scout'), h('small', head)), Away.on ? quiet : null, Parts.key('', stop, { icon: 'close', look: 'pale', label: 'Stop the tour', hook: 'tour-stop' })),
      h('p.np-tour-say', { 'aria-live': 'polite' }, text), extra || '', h('div.np-tour-keys', keys));
    document.body.style.setProperty('--np-tour-tall', `${card.offsetHeight}px`);
    if (mine) card.focus({ preventScroll: true });
  }
  /** With nothing to point at, she stands at the right under the bar, or on a phone over the bar at the foot. */
  const rest = () => Object.assign(card.style, phone() ? { left: '', right: '', top: 'auto', bottom: `${footHigh()}px` } : { left: 'auto', right: '24px', top: '128px', bottom: 'auto' });

  // ── the thing she names comes up off the page, and her card stands beside it ──
  function drop() {
    clearTimeout(due);
    clearInterval(watch);
    if (lifted) lifted.classList.remove('np-tour-lift');
    lifted = aim = null;
    light.hidden = true;
  }
  function place() {
    const W = innerWidth, H = root.LRFUI.high(), all = lifted ? lifted.getBoundingClientRect() : aim.box;
    const x = Math.max(8, all.left), box = new DOMRect(x, all.top, Math.max(0, Math.min(W - 8, all.right) - x), all.height);   // a row of the season runs past both sides of the page
    const said = lifted && lifted.closest('.np-toast'), foot = lifted && lifted.closest('.np-foot'), pad = foot ? -3 : !lifted ? 4 : lifted.matches('.np-do') && phone() ? 6 : 0;
    light.hidden = !!said;   // the note after a tick is in the browser's top layer, over the light: its key carries the light itself
    light.toggleAttribute('data-foot', !!foot);
    Object.assign(light.style, { left: `${box.left - pad}px`, top: `${box.top - pad}px`, width: `${box.width + 2 * pad}px`, height: `${box.height + 2 * pad}px` });
    const w = card.offsetWidth, tall = card.offsetHeight;
    if (phone()) {
      rest();
      if (!said && !foot && box.bottom > H - footHigh() - tall - 8 && box.top - tall - 16 > 56) Object.assign(card.style, { bottom: `${H - box.top + 16}px` });
      return;
    }
    const by = said ? said.getBoundingClientRect() : box, low = H - tall - 24, right = box.right + 24 + w < W && box.top > 110 && !said;
    const left = right ? box.right + 24 : Math.max(24, Math.min(box.left + box.width / 2 - 64, W - w - 24));
    const top = right ? box.top + box.height / 2 - tall / 2 : by.bottom + 20 <= low ? by.bottom + 20 : by.top - tall - 20;
    Object.assign(card.style, { left: `${left}px`, right: 'auto', top: `${Math.max(120, Math.min(top, low))}px`, bottom: 'auto' });
  }
  const far = (a, b) => ['left', 'top', 'width', 'height'].some(k => Math.abs(a[k] - b[k]) > 1);
  function lift(tries) {
    const stop = run && run.stops[i], got = stop && stop.at();
    if (!got) {
      if (tries) due = setTimeout(lift, 120, tries - 1);
      return;
    }
    drop();
    aim = got;
    if (!got.box) {
      lifted = stop.row ? stop.row(got) : got;
      lifted.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (phone() && !lifted.closest('.np-foot, .np-toast') && lifted.getBoundingClientRect().bottom > root.LRFUI.high() - footHigh() - card.offsetHeight - 8) lifted.scrollIntoView({ block: 'center', inline: 'nearest' });
      lifted.classList.add('np-tour-lift');
    }
    place();
    // The page may be drawn again, scrolled, or still settling under her: the light goes where the thing is now.
    let was = lifted ? lifted.getBoundingClientRect() : aim.box;
    watch = setInterval(() => {
      const now = stop.at(), el = now && !now.box ? (stop.row ? stop.row(now) : now) : null;
      if (!now) {
        drop();
        lift(20);
      } else if (el !== lifted) lift(0);
      else {
        const box = el ? el.getBoundingClientRect() : now.box;
        aim = now;
        if (!far(box, was)) return;
        was = box;
        place();
      }
    }, 150);
  }

  // ── going on ──
  const COURSE = { id: '', name: '', stops: MAIN };
  const pause = ms => new Promise(done => setTimeout(done, ms));
  /** Open a page, and wait until what is on it can be seen, so that a stop this farm has no use for can be left out. */
  async function start(course, from = 0) {
    drop();
    const first = course.stops[0].view || course.view;
    root.LRFSowView.openPage(first);
    for (let n = 0; n < 25 && !(course.id ? course.stops.some(t => t.at()) : job()); n++) await pause(120);
    await pause(300);
    if (!card) return;
    const stops = course.stops.filter(t => (course.id ? t.at() : !t.when || t.when()));
    if (!stops.length) return void finish(course);
    run = { ...course, stops };
    go(Math.max(0, stops.indexOf(course.stops[from])));
  }
  function go(n) {
    if (n >= run.stops.length) return void finish(run);
    const stop = run.stops[i = n], view = stop.view || run.view, count = `${n + 1} of ${run.stops.length}`;
    drop();
    if (view && App.state.view !== view) root.LRFSowView.openPage(view);
    if (stop.before) stop.before();
    // the note that a tick can be taken back is gone by another day, so that stop is taken up from the tick
    if (!run.id) mark({ at: stop === MAIN[1] ? 0 : MAIN.indexOf(stop) });
    draw(n / run.stops.length, run.name ? `${run.name}, ${count}` : count, stop.say, [n ? Parts.key('Back', () => go(n - 1), { look: 'pale', hook: 'tour-back' }) : null, Parts.key('Next', next, { look: 'go', hook: 'tour-next' })]);
    rest();
    speak();
    due = setTimeout(lift, 420, 20);   // a page slides in, and what it holds is measured once it stands
  }
  /** Next presses the thing itself, so the page answers the same either way. */
  function next() {
    if (pressed) return;
    const stop = run.stops[i], got = stop.press ? aim = aim || stop.at() : null;
    if (got && got.click) return got.click();   // heard below, as the grower's own press is
    if (got) got.press();
    else if (stop.instead) stop.instead();
    go(i + 1);
  }
  document.addEventListener('click', e => {
    if (!card || !run || !aim || pressed || !run.stops[i].press || card.contains(e.target)) return;
    const { box } = aim, hit = box ? e.clientX > box.left && e.clientX < box.right && e.clientY > box.top && e.clientY < box.bottom && !!e.target.closest('.np-map') : aim.contains(e.target);
    if (!hit) return;
    const on = run, n = i;
    pressed = true;
    drop();   // the light must not move on to the next thing of the same kind meanwhile
    setTimeout(() => {   // the page answers first
      pressed = false;
      if (card && run === on && i === n) go(n + 1);
    }, 350);
  }, true);
  function finish(course) {
    drop();
    const main = !course || !course.id, been = main ? note.been : [...new Set([...note.been, course.id])];
    run = null;
    mark({ at: 'pages', been });
    const list = pages(), left = list.some(p => !been.includes(p.id));
    draw(1, main ? `All ${course ? course.stops.length : MAIN.length} done` : `${course.name} done`, !left ? Say.all : main ? Say.end : Say.another,
      [Parts.key('Start Again', () => start(COURSE), { look: 'pale', hook: 'tour-again' }), Parts.key('Done for Now', stop, { look: 'go', hook: 'tour-done' })],
      h('div.np-tour-pages', list.map(p => h('button', { type: 'button', dataset: { hook: 'tour-page', page: p.id }, 'aria-label': been.includes(p.id) ? `${p.name}, seen` : p.name, onclick: () => start(p) },
        Parts.icon(p.icon), h('b', p.name), been.includes(p.id) ? h('span', Parts.icon('check')) : null))));
    rest();
    speak();
  }
  /** Left at any stop: the copy is put away with the tour, so that no real work is ticked in it by mistake. */
  function stop() {
    if (Away.on) return void Away.leave();
    keep(note);
    takeDown();
  }

  // ── from the grower's own plan ──
  /**
   * The day she shows: the Monday in July of the practice week, when there is work and something to pick. A farm with no job that day is
   * shown the first day after it that has one, or else the first from today on.
   */
  function dayToShow() {
    const today = App.today(), july = Away.julyDay(), days = root.LRFSowView.tasks().filter(t => t.state === 'open' && !t.before && t.due >= today).map(t => t.due).sort();
    if (days.includes(july) && (tabOn('water') || tabOn('climate'))) return 'july';   // with the water and the houses filled in
    return days.find(d => d >= july) || days[0] || '';
  }
  const canOpen = () => !App.crew && Away.canOpen();
  const open = () => canOpen() && Away.open({ day: dayToShow(), tour: words(kept() || note) });
  /** What stands beside its line on the farm's page. */
  function standing() {
    const was = kept();
    return !was || !was.at ? 'Five presses, with Scout' : was.at === 'pages' ? 'The other pages' : `From stop ${was.at + 1} of ${MAIN.length}`;
  }
  /** Asked once, on Today, of a grower whose plan was started here and has its first job. Someone who brings a plan along knows the planner. */
  function offer() {
    const lrf = App.state.ready && App.state.plan.lrfNext, wanted = lrf && lrf.source === 'new' && App.state.view === 'sow' && canOpen() && !kept() && root.LRFSowView.tasks().some(t => t.state === 'open');
    if (!wanted) return takeDown();
    if (card) return;
    build();
    draw(0, 'New here?', Say.offer, [Parts.key('Not Now', stop, { look: 'pale', hook: 'tour-not-now' }), Parts.key('Show Me', open, { look: 'go', hook: 'tour-show' })]);
    rest();
  }

  /** Called once the plan, or the copy of it, stands (js/main.js). */
  function begin() {
    const url = address(), given = read(url.searchParams.get(AT));
    if (Away.on) {
      if (!given || !App.state.ready || App.state.unreadable) return;
      note = given;
      build();
      if (note.at === 'pages') finish(null);
      else start(COURSE, note.at);
      root.addEventListener('resize', () => (aim ? place() : rest()));
      return;
    }
    if (url.searchParams.has(AT)) {
      if (given) keep(given);
      url.searchParams.delete(AT);
      show(url);
    }
    for (const what of ['view', 'plan']) App.on(what, offer);
    offer();
  }
  root.LRFTour = { begin, open, canOpen, standing };
})(window);
