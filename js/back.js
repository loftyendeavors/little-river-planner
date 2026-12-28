/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * The browser's Back and Forward, and a phone's Back, inside the planner. It is one web page, so without this the first Back leaves it.
 *
 * A place is what a grower would call "where I was": { view, at, over, word }
 *   view   the page (App.state.view)
 *   at     what is open within it: a garden on the Map, a house in Climate, a tab of the Nursery, Water or Crops
 *   over   something lies over that: a bed's card on the Map, a job's card on a phone. It is closed by going back, and not opened again
 *   word   the word of the bar Water was opened under
 * Each new place is one entry in the browser's history, which holds { place, before, n }: `before` is the place of the entry under it, and
 * `n` counts the entries, so that a Back that is refused (something typed waits for Save) can be put right.
 *
 * The page is asked where it stands after every press; no page has to say that it moved.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, Parts = root.LRFParts, history = root.history;
  const Farm = root.LRFMapPage, Sow = root.LRFSowView, Garden = root.LRFGardenWaterView;
  const LISTS = ['find', 'crops', 'garden'];   // what the Map's drawer shows without a bed having been pressed

  const waterTabs = () => [...document.querySelectorAll('#waterView :is([aria-label="Water"], [aria-label="Water page"]) button')].filter(b => b.checkVisibility());
  const pressed = button => button.getAttribute('aria-pressed') === 'true' || button.getAttribute('aria-current') === 'page';
  const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

  /** What is open within a page: at(), over(), go(at), which says false where there is no such thing now, and shut(), one step out of it. */
  const inside = {
    map: {
      at: () => Farm.acts()?.garden.now?.garden.id,
      over: () => {
        const acts = Farm.acts();
        return !!acts && !!(acts.face() || acts.tool() || LISTS.includes(acts.mode()));
      },
      go: id => {
        const room = Farm.lay()?.rooms.find(g => g.id === id);
        if (!room) return false;
        Farm.garden(room.ids[0]);
        return true;
      },
      shut: () => Farm.acts().esc()
    },
    climate: { at: () => root.LRFClimateView.houseAt(), go: id => root.LRFClimateView.openAt(id), shut: () => root.LRFClimateView.closeHouse() },
    trays: { at: () => root.LRFTraysView.tab(), go: tab => root.LRFTraysView.setTab(tab) },
    assume: { at: () => (root.LRFCropView.state.table ? 'one' : 'assume'), go: tab => root.LRFCropView.goTo(tab) },
    water: {
      at: () => (Garden.isOpen() ? 'garden' : waterTabs().find(pressed)?.textContent),   // what one garden got has the whole page
      go: words => {
        if (Garden.isOpen()) {
          Garden.shut();
          root.LRFWaterView.render();
        }
        const tab = waterTabs().find(b => b.textContent === words);
        if (tab && !pressed(tab)) tab.click();
        return !!tab;
      }
    }
  };
  inside.sow = { over: () => Parts.onPhone() && !!(Sow.where().open || Sow.where().pop), shut: escape };

  function placeNow() {
    const { view } = App.state, part = inside[view] || {};
    return { view, at: part.at?.() || '', over: !!part.over?.(), word: view === 'water' ? root.LRFWaterView.wordNow() || '' : '' };
  }
  const same = (a, b) => !!a && !!b && a.view === b.view && a.at === b.at && a.over === b.over && a.word === b.word;

  let cur = null, moving = false, waiting = 0;
  const stamp = () => history.replaceState(cur, '');
  /** The history is asked to move, and answers later: until then nothing new is written into it. */
  function step(by) {
    moving = true;
    history.go(by);
  }
  /** After a press: another place is another entry. What was opened on this page and is shut again goes back to the entry before it. */
  function note() {
    if (!cur || moving) return;
    const place = placeNow();
    if (same(place, cur.place)) return;
    if (cur.before && place.view === cur.place.view && same(place, cur.before)) {
      step(-1);
      return;
    }
    cur = { place, before: cur.place, n: cur.n + 1 };
    history.pushState(cur, '');
  }
  /** The press is heard first by the page it is for. */
  function soon() {
    clearTimeout(waiting);
    waiting = setTimeout(note);
  }

  /** The planner at a place it was in before. False: the page has asked about something not saved, and stands where it stood. */
  function go(to) {
    const from = placeNow(), part = () => inside[App.state.view] || {};
    let there = true;
    if (to.word) App.state.waterWord = to.word;
    if (to.view !== from.view) {
      const way = from.view === 'map' && Sow.wayBack();   // the job the Map was opened from, with its week and its place in the list
      if (way) way.go();
      if (App.state.view !== to.view) Sow.openPage(to.view);
      if (App.state.view !== to.view) return !same(from, placeNow());
    } else if (to.word !== from.word) App.emit('view');
    if (to.at && (part().at?.() || '') !== to.at) there = part().go(to.at) !== false;
    for (let i = 0; i < 6; i++) {   // a card, then what lies under it, a step at a time as Escape takes them
      const now = placeNow();
      if ((to.at || !part().shut || !now.at) && (to.over || !now.over)) break;
      part().shut();
    }
    return !there || same(from, to) || !same(from, placeNow());
  }
  /** A window over the page is what Back closes, as Escape does. */
  function closeWindow() {
    const top = (root.__lrfTopModal && root.__lrfTopModal()) || document.querySelector('dialog:modal');
    if (!top) return false;
    if (top.dispatchEvent(new Event('cancel', { cancelable: true })) && top.open) top.close();
    return true;
  }
  function moved(e) {
    const to = e.state, was = cur, asked = moving;
    moving = false;
    if (!cur) return;
    if (!to || !to.place) {   // a link with a # was followed: the same page under another entry
      cur = { place: placeNow(), before: cur.place, n: cur.n + 1 };
      stamp();
      return;
    }
    const still = !asked && to.n < was.n && same(placeNow(), to.place);
    cur = to;
    if (asked) {
      soon();
      return;
    }
    if (closeWindow() || !go(to.place)) {
      cur = was;
      step(was.n - to.n);
      return;
    }
    if (still && to.n) history.back();   // a card that was not opened again leaves two entries of one place: one press goes past both
  }

  function init() {
    root.addEventListener('popstate', moved);
    App.on('view', () => {
      if (!cur && App.state.ready) {
        cur = { place: placeNow(), before: null, n: 0, ...(history.state?.place ? { n: history.state.n, before: history.state.before } : null) };
        stamp();
      } else soon();
    });
    App.on('sel', soon);
    // what a page opened a moment after its press is written down before the next press goes on from it
    document.addEventListener('click', () => {
      note();
      soon();
    }, true);
    document.addEventListener('keydown', soon, true);
  }
  root.LRFBack = { init };
})(window);
