/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * The browser's Back and Forward, and a phone's Back, inside the planner. It is one web page, so without this the first Back leaves it.
 *
 * A place is what a grower would call "where I was": { view, at, over, word }
 *   view   the page (App.state.view)
 *   at     what is open within it: a garden on the Map, a house in Climate, a tab of the Nursery, Water or Crops, a kitchen
 *   over   something lies over that: a bed's card on the Map, a job's card or a tower on a phone. It is closed by going back, and not opened again:
 *          its entry becomes one of the page under it, and a press goes past two entries of one place
 *   word   the word of the bar Water or Equipment was opened under
 * Each new place is one entry in the browser's history, which holds { place, before, n }: `before` is the place of the entry under it, and
 * `n` counts the entries, so that a Back that is refused (something typed waits for Save) can be put right.
 *
 * The page is asked where it stands after every press; no page has to say that it moved.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, Parts = root.LRFParts, history = root.history;
  const Farm = root.LRFMapPage, Sow = root.LRFSowView;
  const LISTS = ['find', 'crops', 'garden'];   // what the Map's drawer shows without a bed having been pressed

  const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

  /**
   * What is open within a page: at(), over(), go(at), which opens it, shut(), one step out of it, and unsaved(), whether something typed there
   * would be lost by that.
   */
  const inside = {
    map: {
      at: () => (root.LRFMapEdit.on() ? '' : Farm.acts()?.garden.now?.garden.id),   // the layout is edited over a garden that stays open under it
      over: () => {
        const acts = Farm.acts();
        return !!acts && !!(acts.face() || acts.tool() || LISTS.includes(acts.mode()));
      },
      go: id => {
        const room = Farm.lay()?.rooms.find(g => g.id === id);
        if (room) Farm.garden(room.ids[0]);
      },
      shut: () => Farm.acts().esc(),
      unsaved: () => !!Farm.acts()?.waits()
    },
    climate: { at: () => root.LRFClimateView.houseAt(), go: id => root.LRFClimateView.openAt(id), shut: () => root.LRFClimateView.closeHouse() },
    trays: { at: () => root.LRFTraysView.tab(), go: tab => root.LRFTraysView.setTab(tab) },
    assume: {
      at: () => (root.LRFCropView.state.next ? 'next' : root.LRFCropView.state.table ? 'one' : 'assume'), go: tab => root.LRFCropView.goTo(tab),
      // what lies over the page: a crop's varieties, and on a phone a crop of next year
      over: () => root.LRFKindsPage.on() || (root.LRFCropView.state.next && !!root.LRFNextYearPage.opened()),
      shut: () => (root.LRFKindsPage.on() ? root.LRFKindsPage.shut() : root.LRFNextYearPage.close())
    },
    water: { at: () => root.LRFWaterView.pageNow(), go: page => root.LRFWaterView.turnTo(page) }
  };
  inside.kitchens = { at: () => root.LRFKitchenPage.id(), go: id => root.LRFKitchensPage.visit(id), shut: () => (root.LRFKitchenPage.popped() ? root.LRFKitchenPage.shut() : root.LRFKitchenPage.close()) };
  inside.towers = { over: () => root.LRFTowersPage.inTower(), shut: () => root.LRFTowersPage.toList() };   // on a phone a tower stands over their list, and the next one takes its place
  inside.sowings = { at: () => root.LRFSowingsPage.list(), go: () => root.LRFSowingsPage.toOthers(), over: () => root.LRFSowingsPage.inCrop(), shut: () => root.LRFSowingsPage.toList() };   // on a phone a crop lies over the list
  const Outdoors = root.LRFOutdoors;   // it lies over Today or Harvest, the page it was opened from
  const onCard = () => !!(Sow.where().open || Sow.where().pop);
  inside.sow = { at: () => (Sow.where().done ? 'done' : ''), go: () => Sow.desk.toRecord(App.today(), ''), over: () => Outdoors.on() || (Parts.onPhone() && onCard()),
    shut: () => (Outdoors.on() ? Outdoors.close() : onCard() ? escape() : Sow.show(App.today())) };
  inside.pick = { over: Outdoors.on, shut: Outdoors.close };

  function placeNow() {
    const { view } = App.state, part = inside[view] || {};
    return { view, at: part.at?.() || '', over: !!part.over?.(), word: Parts.SHARED.includes(view) ? Parts.wordOf(view) || '' : '' };
  }
  const same = (a, b) => !!a && !!b && a.view === b.view && a.at === b.at && a.over === b.over && a.word === b.word;

  // cur: the entry the browser is on. coming: { from, to }, a garden that Back has asked for and that opens a moment later. refused: the entry
  // whose page waits for an answer about something not saved
  let cur = null, coming = null, refused = null, moving = false, waiting = 0;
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
    if (coming && place.view === cur.place.view && ['', coming.from].includes(place.at) && coming.to !== place.at) return;
    coming = null;
    if (same(place, cur.place)) return;
    const back = refused && same(place, refused.place) ? refused.n - cur.n : cur.before && place.view === cur.place.view && same(place, cur.before) ? -1 : 0;
    refused = null;
    if (back) {
      step(back);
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
    const from = placeNow(), part = inside[to.view] || {};
    if (to.word) App.state.waterWord = to.word;
    if (to.view !== from.view) {
      const way = from.view === 'map' && Sow.wayBack();   // the job the Map was opened from, with its week and its place in the list
      if (way) way.go();
      if (App.state.view !== to.view) Sow.openPage(to.view);
      if (App.state.view !== to.view) return false;
    } else if (to.word !== from.word) App.emit('view');
    const at = () => part.at?.() || '';
    if (to.at && at() !== to.at) {
      const was = at();
      part.go(to.at);
      if (to.view === 'assume' && at() !== to.at) return false;
      if (to.view === 'map' && at() !== to.at) coming = { from: was, to: to.at };
    }
    for (let i = 0; i < 6; i++) {   // a card, then what lies under it, a step at a time as Escape takes them
      if (!part.shut || part.unsaved?.() || ((to.at || !at()) && (to.over || !part.over?.()))) break;
      part.shut();
    }
    return true;
  }
  /** A window over the page is what Back closes, as Escape does. */
  function closeWindow() {
    const top = (root.__lrfTopModal && root.__lrfTopModal()) || document.querySelector('dialog:modal');
    if (!top) return false;
    if (top.dispatchEvent(new Event('cancel', { cancelable: true })) && top.open) top.close();
    return true;
  }
  /** Something typed on this page would go with what Back shuts: the grower says whether it may. */
  async function askFirst(by) {
    const part = inside[App.state.view];
    if (!await UI.confirm({ title: 'Leave without saving?', body: 'What you changed here is not in the plan yet.', confirmLabel: 'Leave without saving' })) return;
    for (let i = 0; i < 3 && part.unsaved(); i++) part.shut();
    history.go(by);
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
    cur = to;
    if (asked) {
      soon();
      return;
    }
    const here = placeNow(), by = Math.sign(to.n - was.n), typed = to.place.view === here.view && inside[here.view]?.unsaved?.();
    if (closeWindow() || typed || !go(to.place)) {
      cur = was;
      refused = App.state.view === to.place.view ? null : to;
      step(was.n - to.n);
      if (typed) askFirst(to.n - was.n);
      return;
    }
    refused = null;
    const over = placeNow().over, place = { ...to.place, over };
    if (!same(place, to.place)) {
      cur = { ...to, place };
      stamp();
    }
    if (same(here, place) && (by > 0 || to.n)) history.go(by);
    else if (by < 0 && same(place, to.before)) step(-1);   // the page stands on the lower of two entries of one place, so that what is shut there leads on down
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
