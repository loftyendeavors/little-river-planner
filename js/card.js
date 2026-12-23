/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the card, part 1 (DESIGN.md, rules 2 and 3), tried beside the side panel.
 *
 * The default on the Map and the Timeline (his word, Dec 4, 2026). One tick, "Floating card", in the Map's "?", turns it off for the side panel; kept by this browser only (never in the plan).
 * Off, nothing here draws anything and every screen is as it was. On, on the Map and the Timeline, a bed or a planting picked
 * opens one floating card in place of the side panel: the head (what it is, "⋯", ×), one picture, one line of what it comes to,
 * the boxes changed most, a tick, then rows that open in place and show their figures while closed. With nothing picked there is
 * no panel. On, there is no side panel in any state of the Map or the Timeline (the owner's decision of Nov 30, #130): an
 * opening, a planting waiting for a bed and a live tray batch open in the card too, drawn by their own panel's code; a
 * planting's every box and record ("Planting details") is a row of its card; Edit layout's boxes stand in the card, and with
 * nothing picked its figures stand in its own bar; what to settle is walked on the bed's own card.
 *
 * Every change made here goes through the very function the side panel uses for it: LRFPanels.edit for a planting's own boxes,
 * App.setUse for whom it is grown for, App.sendToWait, App.removePlantings. The answer to an action taken
 * while the card is open (a drop, a change, an Undo) is said on the card, with Undo, and not in a toast as well (rule 3).
 * The right-click menu, the hint on a bar of the Timeline and the calendar are the same card, smaller.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine;
  const { h, clear, add, day, num, span } = UI;
  const KEY = 'lrf.tryCard', SAID_FOR = 8000, VIEWS = ['map', 'timeline'];
  // an answer that asks for a decision (more than one button) stands on the card at least as long as the page's toast would hold it
  const sayFor = s => (s && s.actions.length > 1 ? Math.max(SAID_FOR, UI.toastFor(s.actions.length)) : SAID_FOR);
  const NARROW = root.matchMedia('(max-width: 700px)');
  const fullHeight = () => NARROW.matches || root.innerHeight <= 500;
  const DOCKED = root.matchMedia('(min-width: 1200px)');   // the style sheet's docked card, on the Timeline only (css/app.css, "The card, part 1")
  const docked = () => DOCKED.matches && App.state.view === 'timeline';   // on the Map the card floats over a map that never changes size
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  let on = false;
  // the card is the default on the Map and the Timeline (his word, Dec 4): only an untick, kept as '0', brings the side panel back
  try { on = root.localStorage.getItem(KEY) !== '0'; } catch (_) { /* a browser that keeps nothing: the card, the default */ }
  // what to settle, walked on the bed's card from Loose ends: while it is walked, every bed with something to settle is ringed on the map
  let walking = false, walkAt = 0, ringsOf = null;
  let walkDate = null, walkMoving = false;   // the date to give back when the walk ends; whether the walk itself is moving the date now
  let layoutOn = false;  // Edit layout open, as last seen: closed during a walk, the walk goes on (#130)
  let said = null;         // the answer to the last action taken while the card was open: { text, actions, key, at }
  let seen = null, seenKey = '';
  // Whether what is being done now was done on the card: a press or a change on it (or its menu or calendar), or a drop that has
  // just picked what it planted. Only the answer to that is said on the card; any other word (a newer version ready, the plan
  // changed in another window, another device's changes taken in) stays in the toast, where it outlives the card (Codex on #66).
  let acting = false, actTimer = 0, planTick = false, tickTimer = 0;
  const mark = () => { acting = true; clearTimeout(actTimer); actTimer = setTimeout(() => { acting = false; }, 0); };
  // each press on the card (or its menu or calendar) is counted: an answer carries the press that made it, and goes with a pick only
  // when that same press made the pick (the planting an opening's Add planting added, the next bed of a walk after a mend; #130)
  let pressNo = 0;
  const pressed = () => { pressNo++; mark(); };
  const watchActs = el => { el.addEventListener('click', pressed, true); el.addEventListener('change', pressed, true); el.addEventListener('keydown', pressed, true); return el; };   // which card was open when the last change was first seen (as the panel's "Saved" line keeps it)
  let card = null, saidEl = null, menu = null, cal = null, hint = null, hintTimer = 0, hintBar = null;
  let shown = '', revealing = 0;   // the pick the card last stood for, and a reveal asked for the next frame
  const opened = new Set();   // the rows of a planting's card that are open, by name: they stay open as the card is drawn again
  let bedRow = null;
  let openingSource = null;
  let bedAdd = null;

  const keyOf = sel => (sel ? `${sel.type}:${sel.id}` : '');
  const inView = () => VIEWS.includes(App.state.view);
  const eng = () => App.state.engine;
  const money = UI.dollars;
  /** The days a planting is picked, short: "Jun 1 – 14" within a month. */
  const picked = r => (r.first.getMonth() === r.last.getMonth() ? `${day(r.first)} – ${r.last.getDate()}` : span(r.first, r.last));
  const plural = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
  const nameOf = ({ r }) => `${r.c.vname ? r.c.vname + ' ' : ''}${r.c.name.toLowerCase()}`;
  const bedSeasonOn = bed => bed && eng().isSoilBed(bed) && !NARROW.matches;

  /** What the card holds for what is picked: a bed, a planting, an opening, a planting waiting for a bed, a live tray batch, or a
   *  planting that cannot be worked out; null for nothing. */
  function held(sel = App.state.sel) {
    if (!sel) return null;
    const e = eng();
    const shows = App.shows(e);
    const seen = bed => Boolean(bed && shows.bed(bed) && shows.garden(e.gardenOf(bed)));
    if (sel.type === 'bed') { const bed = e.bedOf(sel.id); return seen(bed) ? { kind: 'bed', bed } : null; }
    if (sel.type === 'opening') { const bed = e.bedOf(sel.bedId); return seen(bed) ? { kind: 'opening', bed } : null; }
    if (sel.type === 'waiting') return App.waitingOne(sel.id) ? { kind: 'waiting' } : null;
    if (sel.type !== 'planting') return null;
    const p = e.planting(sel.id), r = p && e.calc(p);
    if (!p) return null;
    if (!r) return { kind: 'lost', p };
    if (!seen(r.b)) return null;
    return e.isPool(r.b) ? { kind: 'tray', p, r } : { kind: 'planting', p, r };
  }
  /** Whether the card stands in place of the side panel now: with the tick on, on the Map and the Timeline, always. With nothing
   *  picked there is no panel; Edit layout's boxes are the card's too. */
  function standing() {
    return !!(on && App.state.ready && inView());
  }
  function sync() {
    const yes = standing();
    if (yes) document.body.dataset.card = 'on'; else delete document.body.dataset.card;
    return yes;
  }

  // ── the answer to an action, on the card (rule 3) ──
  // A toast raised while the card is open is said on the card instead, for as long as the panel's "Saved" line would say it.
  // Held as a sibling overlay in .stage so showing or hiding it never shifts any field inside .lrf-card (#486).
  function ensureSaid(stage) {
    if (saidEl && saidEl.parentElement === stage) return saidEl;
    if (saidEl) saidEl.remove();
    saidEl = watchActs(h('p.card-said.card-said-float', { role: 'status', dataset: { hook: 'card-said' }, hidden: true }));
    stage.append(saidEl);
    return saidEl;
  }
  function hideSaid() {
    if (!saidEl) return;
    clearTimeout(saidEl.lrfTimer);
    saidEl.hidden = true;
    saidEl.dataset.state = 'idle';
    clear(saidEl);
  }
  function placeSaid() {
    if (!saidEl || saidEl.hidden || !card || !card.isConnected || card.classList.contains('leaving')) return;
    const stage = card.parentElement;
    const view = document.getElementById(App.state.view === 'map' ? 'mapView' : 'timelineView');
    if (!stage || !view) return;
    const s = stage.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    const v = view.getBoundingClientRect();
    const feet = App.state.view === 'map'
      ? ['mapBar', 'lePill'].map(id => document.getElementById(id)).filter(el => el && !el.hidden).map(el => el.getBoundingClientRect()).filter(r => r.height)
      : [];
    const foot = (fullHeight() ? root.innerHeight - 8 : feet.length ? Math.min(...feet.map(r => r.top)) - 8 : v.bottom - 12) - s.top;
    const hgt = saidEl.offsetHeight;
    const below = Math.round(c.bottom - s.top + 8);
    const top = Math.max(Math.round(c.top - s.top), Math.min(below, Math.round(foot - hgt)));
    saidEl.style.top = top + 'px';
  }
  function answer(text, actions) {
    if (!card || !card.isConnected || !standing() || !App.state.sel) return false;
    const last = App.lastChange(), refusedNow = last && last.kind === 'refused' && Date.now() - last.at < 50;   // a change the card asked for, turned down
    if (!acting && !refusedNow) return false;
    // the answer belongs to one step: the last one on the undo list as it is said (none, for a change turned down)
    said = { text, actions: actions || [], key: keyOf(App.state.sel), at: Date.now(), press: pressNo, step: App.state.undo[App.state.undo.length - 1] || null };
    draw();   // drawn again whole: after a drop the variety box is ringed when no variety came with it
    return true;
  }
  /** The change just made, and which card was open when it was made (none, when it was made in the side panel): it is said on
   *  that card only, never on the next one opened (Codex on #66). Heard as the plan changes; a change refused, which changes no
   *  plan, is noted when it is said. */
  function note() {
    const last = App.lastChange();
    if (last && last.at !== seen) {
      seen = last.at; seenKey = card && card.isConnected && standing() ? keyOf(App.state.sel) : '';
    }
  }
  /**
   * An answer belongs to one step and shows only while that step is the last change: once a later change is made or said, by any
   * route (a later step on the undo list, an undo or redo from anywhere, or a later change, refused or saved), it is gone for good and never comes back when the
   * later one's line runs out (the reviewer of #133, second reading).
   */
  function outlived() {
    const last = App.lastChange();
    return !!said && ((!!last && last.at > said.at + 50) || (App.state.undo[App.state.undo.length - 1] || null) !== said.step);
  }
  function fillSaid() {
    const stage = card && card.parentElement;
    if (!stage || !card.isConnected || card.dataset.kind === 'layout') {
      hideSaid();
      return;
    }
    const el = ensureSaid(stage);
    clearTimeout(el.lrfTimer);
    clear(el);
    note();
    const key = keyOf(App.state.sel), last = App.lastChange();
    if (outlived()) said = null;
    const mine = said && said.key === key && Date.now() - said.at < sayFor(said);
    const change = last && seenKey === key && Date.now() - last.at < SAID_FOR && (!said || last.at > said.at + 50);
    if (mine && !change) {
      el.dataset.state = 'said';
      // its buttons: the first (Undo) and, where the answer offers more (Take seed off stock, js/sowview.js), each after it, on a row
      // of their own under the words, so that a long answer is never covered by them
      const boundStep = said.step;
      const buttons = said.actions.map((run, i) => {
        const undoHere = run.run === App.undo;
        return h('button.btn.small', {
          type: 'button',
          dataset: i ? { hook: 'card-said-action' } : { hook: 'card-undo' },
          onclick: () => {
            if (said && said.step === boundStep) said = null;
            if (undoHere) {
              App.undo({ forStep: boundStep });
            } else {
              run.run();
            }
          }
        }, run.label);
      });
      add(el, h('span', { dataset: { hook: 'card-said-text' } }, said.text), buttons.length > 1 ? h('span.card-said-acts', buttons) : buttons);
    } else if (change) {
      el.dataset.state = last.kind === 'saved' && !last.stored ? 'unsaved' : last.kind;
      if (last.kind === 'saved') {
        const boundStep = last.canUndo ? App.state.undo[App.state.undo.length - 1] : null;
        add(el, h('span', { dataset: { hook: 'card-said-text' } }, h('b', last.stored ? 'Saved' : 'Changed, not saved'), ` · ${last.label}`), last.canUndo ? h('button.btn.small', { type: 'button', dataset: { hook: 'card-undo' }, onclick: () => App.undo({ forStep: boundStep }) }, 'Undo') : null);
      } else {
        add(el, h('span', { dataset: { hook: 'card-said-text' } }, h('b', 'Not changed'), ` · ${last.text}`));
      }
    } else { el.dataset.state = 'idle'; el.hidden = true; return; }
    el.hidden = false;
    placeSaid();
    const at = change ? last.at : said.at;
    el.lrfTimer = setTimeout(() => { if (el.isConnected) fillSaid(); }, (change ? SAID_FOR : sayFor(said)) - (Date.now() - at) + 30);
  }

  // ── the parts of a card ──
  function head(title, sub, thumb, more) {
    return h('header.card-head',
      thumb,
      h('div.card-title', h('h2', { dataset: { hook: 'card-title' } }, title), sub ? h('p.card-sub', sub) : null),
      dots(more), cross());
  }
  const dots = more => h('button.icon-btn.card-more', { type: 'button', 'aria-label': 'More', 'aria-haspopup': 'menu', title: 'More', dataset: { hook: 'card-more' }, onclick: e => openMenu(more(), e.currentTarget) }, '⋯');
  const cross = () => h('button.icon-btn.card-x', { type: 'button', 'aria-label': 'Close', dataset: { hook: 'card-close' }, onclick: () => App.select(null) }, '×');
  const bedLink = bed => h('button.link', { type: 'button', dataset: { hook: 'card-bed' }, title: 'Back to the bed', onclick: () => App.select({ type: 'bed', id: bed.id }) }, App.bedLabel(bed));
  /** From a row of the bed's season ("Planting details"), the bed's name goes back to that row, open, as the panel's does. */
  const backLink = bed => (App.state.sel && App.state.sel.fromBedSeason ? h('button.link', { type: 'button', dataset: { hook: 'bed-planting-back' }, title: 'Back to the bed', onclick: () => backToBed(bed.id) }, App.bedLabel(bed)) : bedLink(bed));
  /** A row that opens in place: its name and, closed, its figures; open, what changes them. */
  function fold(name, figures, body) {
    const open = opened.has(name);
    return h('section.card-row' + (open ? '.open' : ''), { dataset: { hook: 'card-row', row: name } },
      h('button.card-row-head', { type: 'button', 'aria-expanded': String(open), onclick: () => { if (open) opened.delete(name); else opened.add(name); draw(); } },
        h('span.card-row-name', ROW_NAMES[name]), h('span.card-row-figs', figures), h('i', { 'aria-hidden': 'true' }, '›')),
      open ? h('div.card-row-body', body()) : null);
  }
  const box = (label, control) => h('label.card-box', h('span', label), control);
  const LINES_BOX = (label, control, says) => {
    const note = !App.feature('water') && /^Not set\b/.test(says) ? 'Not set.' : says;
    return h('div.card-box', h('span', label), control, h('small.card-note', note));
  };
  const ROW_NAMES = { work: 'Work', share: 'Share of the bed', days: 'Days and yield', nursery: 'In the nursery', succession: 'Successions' }, ROWS = Object.keys(ROW_NAMES);

  /** The bar's growing and picking parts, in order: [kind, from, to (the day after)], from the windows it is picked in. */
  function segments(windows, field, pickEnd) {
    if (!windows.length) return [['grow', field, pickEnd]];
    const out = [['grow', field, windows[0][0]]];
    windows.forEach(([a, b], i) => { if (i) out.push(['grow', E.addDays(windows[i - 1][1], 1), a]); out.push(['pick', a, E.addDays(b, 1)]); });
    // picked for the last time before its own last picking (a short thing it is grown for alone): growing to the end, as the map says
    const end = E.addDays(windows[windows.length - 1][1], 1);
    if (end < pickEnd) out.push(['grow', end, pickEnd]);
    return out;
  }
  /** When a planting comes out and what is next in its ground (uses LRFWeek.nextHere; benches and containers never say what is next). */
  function comesOutInfo(e, p, r) {
    if (!p || !r || !e.removalOf) return null;
    const rem = e.removalOf(p, r);
    if (!rem || rem.kind === 'never-in-ground' || !E.validDate(rem.out)) return null;
    const next = root.LRFWeek && root.LRFWeek.nextHere ? root.LRFWeek.nextHere(e, p, r, { rem }) : '';
    const out = `Comes out ${day(rem.out)}`;
    return { rem, out, next, text: next ? `${out} · ${next}` : out };
  }
  /** Whether a soil bed stands open after this planting with nothing planned next and an opening from freeFrom. */
  function canFindCrop(e, bed, rem) {
    if (!bed || !e.isSoilBed(bed) || !rem || rem.follows || rem.crowded) return false;
    if (!E.validDate(rem.freeFrom) || rem.freeUntil !== null) return false;
    return !!(root.LRFOpenings && root.LRFOpenings.forBed(bed.id, rem.freeFrom).length > 0);
  }
  function findCropButton(bed, rem) {
    return h('button.btn.small.card-find-crop', {
      type: 'button',
      dataset: { hook: 'card-find-crop', bed: bed.id, from: E.d2s(rem.freeFrom) },
      onclick: () => root.LRFOpenings.open({ bedId: bed.id, from: rem.freeFrom })
    }, 'Find a crop for this bed');
  }
  /** A planting's life as one bar, drawn as the Timeline draws it: the nursery a thin line, growing a tint, picking in full, turnover hatched. */
  function lifeBar(p, r) {
    const e = eng(), color = e.cropColor(r.c), through = e.occupancyThrough(p, r), free = through === Infinity ? null : E.addDays(through, 1);
    const rem = e.removalOf ? e.removalOf(p, r) : null;
    const outDay = rem && rem.kind !== 'never-in-ground' && E.validDate(rem.out) ? rem.out : null;
    const sow = r.sow && r.sow < r.field ? r.sow : null, a = +(sow || r.field), z = +(free || E.addDays(outDay || r.last, 1)), w = Math.max(1, z - a);
    const at = (from, to) => ({ left: `${((+from - a) / w * 100).toFixed(2)}%`, width: `${(Math.max(0, +to - +from) / w * 100).toFixed(2)}%` });
    const pickEnd = E.addDays(outDay || r.last, 1);
    const items = [sow ? ['Sow', day(sow)] : null, [sow ? 'In' : 'Sown', day(r.field)], ['Pick', pickedSaid(p, r)], ['Free', free ? day(free) : 'stays']].filter(Boolean);
    return h('div.card-bar', { dataset: { hook: 'card-bar' }, style: { '--crop': color } },
      h('div.card-bar-track',
        sow ? h('i.cb-nursery', { style: at(sow, r.field) }) : null,
        // growing to the first picking, then picking in each window it is picked in (engine.pickWindows, as its Pick label says), a
        // gap between two, and any days after the last, drawn as growing; with no early product, one window, its harvest days, as before
        ...segments(e.pickWindows(p, r), r.field, pickEnd).map(([kind, from, to]) => h(`i.cb-${kind}`, { style: at(from, to), dataset: { ...BAR_PART[kind], from: E.d2s(from), to: E.d2s(E.addDays(to, -1)) } })),
        free ? h('i.cb-turn', { style: at(pickEnd, free) }) : null,
        outDay ? h('i.cb-out', { style: { left: `${((+E.addDays(outDay, 1) - a) / w * 100).toFixed(2)}%` } }) : null),
      h('div.card-bar-days', items.map(([k, v]) => h('span', { dataset: { day: k.toLowerCase() } }, k, h('b', v)))));
  }
  // each part of the life bar by its hook, written out so the checks can find who writes it (tests/hooks_test.cjs; #87)
  const BAR_PART = { grow: { hook: 'card-bar-grow' }, pick: { hook: 'card-bar-pick' } };
  /** Show the quantity with enough decimals that shown amount × price agrees with the rounded dollars (the figure itself never moves). */
  function shownAmount(F, units, unit, price, personal) {
    const base = F.amount(units, unit, 'produce');
    if (personal || !(price > 0) || !(units > 0)) return base;
    const dollars = Math.round(units * price);
    if (Math.round(F.shown(units) * price) === dollars) return base;
    for (const d of [1, 2, 3]) {
      const scale = 10 ** d;
      const v = Math.round(units * scale) / scale;
      if (Math.round(v * price) === dollars) {
        const w = F.unitWord(v, unit, 'produce');
        return `${num(v, d)}${w ? ' ' + w : ''}`;
      }
    }
    return base;
  }
  /** One line of what a planting comes to: its amount, its price and its worth, as the forecast counts them. */
  function comesTo(p, r) {
    const e = eng(), F = root.LRFForecast, y = e.yieldOf(p, r);
    if (!y) return e.isCoverCrop(r.c) ? 'A cover crop: nothing picked' : 'No yield is set for this crop';
    const personal = F.useOf(e, p).personal, parts = e.soldOf(p, r, y);
    const one = (units, unit, price) => `${shownAmount(F, units, unit, price, personal)}${!personal && price > 0 ? ` at $${num(price, 2)} · ${money(units * price)}` : ''}`;
    const text = parts ? parts.map(x => (x.thing ? `${x.name}: ` : '') + one(x.units, x.unit, x.price)).join('; ') : one(y.units, y.unit, y.price);
    return personal ? `${text} · personal use` : text;
  }

  // ── a planting's card ──
  // Every box and record of the planting's full panel is a row of its card, each the panel's own control or the very function it
  // calls (LRFPanels, App): Work (the jobs recorded and taken back, the sowing with the seed it used, the failure), Share of the
  // bed, Days and yield, In the nursery, Successions. Every date is picked on the one calendar, which says what a day would do first.
  function plantingCard(p, r) {
    const e = eng(), c = r.c, bed = r.b, color = e.cropColor(c), v = e.variety(p.varietyId), P = root.LRFPanels, Ed = P.edit, use = root.LRFForecast.useOf(e, p);
    const set = ed => { if (!ed || !App.updatePlanting(p.id, ...ed)) draw(); };
    const varieties = e.varietiesOf(p.cropId), justPlanted = said && said.key === keyOf(App.state.sel) && Date.now() - said.at < SAID_FOR && /^Plant /.test((App.lastChange() || {}).label || '');
    const variety = h('select', { dataset: { hook: 'card-variety' }, onchange: ev => set(Ed.variety(ev.target.value)) }, h('option', { value: '' }, 'No variety chosen'));
    if (v && !varieties.includes(v)) variety.append(h('option', { value: v.id, selected: true }, `${v.name} (retired)`));
    for (const x of varieties) variety.append(h('option', { value: x.id, selected: x.id === p.varietyId }, x.name));
    if (justPlanted && !p.varietyId && varieties.length) variety.classList.add('ask');
    const sowRec = App.sowingOf(p), dateLabel = c.method === 'TP' ? 'Transplant date' : sowRec && sowRec.kind === 'field' && sowRec.done ? 'Planned sowing date' : 'Sowing date';
    const date = h('button.card-date', { type: 'button', dataset: { hook: 'card-date' }, 'aria-haspopup': 'dialog', title: 'Pick a day: the calendar says what it would move first', onclick: ev => openCalendar(p, ev.currentTarget) }, day(E.s2d(p.date)));
    const sale = h('input', { type: 'checkbox', checked: !use.personal, dataset: { hook: 'card-sale' }, onchange: ev => { if (!App.setUse('planting', [p.id], ev.target.checked ? 'commercial' : 'personal')) draw(); } });
    const saleSays = use.by === 'planting' ? 'Set on this planting' : use.by === 'default' ? '' : `As ${use.by === 'bed' ? 'its bed' : `all of ${(e.gardenOf(bed) || {}).name || 'its garden'}`}`;
    const f = e.footprint(p, r), unit = e.capUnit(bed), lengthKey = r.rack ? 'trays' : 'ft', whole = !(p[lengthKey] > 0) || (!r.layout && r.physicalLength >= r.cap);
    const split = f && f.rows && f.rows.count < f.rows.total, totalRows = f ? (f.rows ? f.rows.total : r.rows) : 0;
    const shareFigs = r.tw ? App.bedLabel(bed) : `${whole ? `Whole ${r.ct ? 'group' : r.rack ? 'bench' : 'bed'} · ${num(r.cap, 1)} ${unit}` : `${num(r.physicalLength, 1)} of ${num(r.cap, 1)} ${unit}`}${split ? ` · ${f.rows.count} of ${f.rows.total} rows` : r.rows > 1 && !r.tw && !r.ct && !r.rack ? ` · ${num(r.rows)} rows` : ''}`;
    // closed, this planting's own seeds; where its trays are shared, it says it is a part of them, so it is never read as the open row's figure
    const sw = r.sowing, sb = sw && (sw.batch || sw), sg = sb && sb.trayGroup, tray = (sb && sb.medium === 'rockwool') || (sw && sw.medium === 'rockwool') ? 'sheet' : 'tray';
    const trays = sg ? `part of ${num(sg.trays)} shared ${tray}${sg.trays === 1 ? '' : 's'}` : sw && sw.shared && sb.trays ? `part of a batch of ${plural(sb.trays, tray)}` : plural(Math.ceil(r.trays), tray);
    const mat = r.bulbs ? e.startedFrom(p, r.c) : null;
    const matWord = mat === 'piece' ? 'seed piece' : mat === 'clove' ? 'clove' : 'bulb';
    const matLabel = mat === 'piece' ? 'Seed pieces' : mat === 'clove' ? 'Cloves' : 'Bulbs';
    const placedWhere = r.ct ? 'Planted in containers' : 'Planted in the bed';
    const nursery = r.cells
      ? `${num(r.seeds || 0)} seeds · ${r.trays ? trays : plural(r.cells, 'cell')}`
      : r.seeds
        ? `Sown in the bed · ${num(r.seeds)} seeds`
        : r.bulbs
          ? `${placedWhere} · ${plural(r.bulbs, matWord)}`
          : 'Planted out as it is';
    const canSeries = !!root.LRFSuccessions && root.LRFSuccessions.plans(e, e.crop(p.cropId), p);
    const space = spaceSelect(p, r);
    const stand = e.isPerennial(c) && !r.rack ? h('div.card-box', h('label.card-box', h('span', 'Stand planted in'), P.standBox(e, p, r, { name: 'card-stand', onFail: draw })), h('small.card-note', { dataset: { hook: 'stand-said' } }, P.standSays(e, p, r))) : null;
    const failedOn = p.failed && p.failed.on;
    const outInfo = comesOutInfo(e, p, r);
    const findCrop = outInfo && canFindCrop(e, bed, outInfo.rem);
    return [
      head(c.vname || c.name, [c.vname ? `${c.name} · ` : '', backLink(bed)], root.LRFThumbs.el({ varietyId: p.varietyId, cropId: p.cropId, color, label: c.vname || c.name, size: 40 }), () => plantingMenu(p)),
      failedOn ? h('div.card-failed', { dataset: { hook: 'card-failed' } }, h('p', h('b', `Failed ${UI.dayLong(E.s2d(failedOn)).replace(/, \d{4}$/, '')}`), ' · its bed is free from that day, nothing after it is picked, and its work is off Tasks.'),
        root.LRFPanels.failBuyerRiskNow(p),
        h('button.btn.small', { type: 'button', dataset: { hook: 'card-failed-back' }, onclick: () => {
          const done = App.markFailed(p.id, null);
          if (done) UI.toast(`${App.cropLabel(p)} is no longer marked failed${done.overlaps ? ` · it now overlaps ${done.overlaps === 1 ? 'another planting' : done.overlaps + ' plantings'}: see Loose ends` : ''}`, { label: 'Undo', run: App.undo });
        } }, 'Take the mark off')) : null,
      settlePart(bed.id),
      lifeBar(p, r),
      outInfo ? h('div.card-out', { dataset: { hook: 'card-out' } },
        h('p.card-out-text', outInfo.text),
        findCrop ? findCropButton(bed, outInfo.rem) : null) : null,
      h('p.card-sums', { dataset: { hook: 'card-sums' } }, comesTo(p, r)),
      P.seasonNotes(e, p, r, 'card-warn'),
      h('div.card-boxes', box(dateLabel, date), box('Variety', variety)),
      P.linesBox(e, p, LINES_BOX),   // H0: always shown on a planting in a soil bed; its Rows box is in Share of the bed, folded
      h('div.card-use', h('label.card-tick', sale, h('span', 'Grown for sale')),
        UI.help(null, null, root.LRFPanels.useWords, { label: 'What Grown for means', hook: 'use-help', card: { hook: 'use-help-card' } }),
        saleSays ? h('small', saleSays) : null),
      workRow(p, r),
      fold('share', shareFigs, () => [
        r.tw ? null : box(r.ct ? 'Containers' : r.rack ? 'Trays' : 'Length (ft)', h('input', { type: 'number', min: 1, max: r.cap, step: r.ct || r.rack ? 1 : 0.5, dataset: { hook: 'card-length' }, value: whole ? '' : +(+p[lengthKey]).toFixed(2), placeholder: `Whole · ${num(r.cap, 1)}`, onchange: ev => set(Ed.length(e, p, ev.target.value)) })),
        r.tw ? null : h('p.card-note', whole ? 'Shorten it to share the bed. Its ends can be dragged on the map.' : `Feet ${num(f ? f.a0 : 0, 1)}–${num(f ? Math.min(f.a1, r.cap) : r.len, 1)}. Empty the box for the whole bed.`),
        box('Growing space', space),
        f && totalRows >= 2 && totalRows <= 12 ? h('div.card-box', { dataset: { hook: 'card-rows' } }, h('span', 'Rows'), P.rowPicker(p, f, totalRows, (change, label) => { if (!App.updatePlanting(p.id, change, label)) draw(); }),
          h('small.card-note', split ? `Uses ${f.rows.count} of ${f.rows.total} rows. The others are free for another crop.` : 'Uses every row. Release some to grow another crop alongside.')) : null,
        e.isSoilBed(bed) ? P.matesBox(e, p) : null,
        P.severalPart(e, p, r, draw)]),
      fold('days', `${p.dtm > 0 ? 'Its own' : 'Crop data'}: ${num(c.dtm)} days · pick ${r.harvestMode === 'season' && !(p.hw > 0) ? 'to the season’s end' : plural(r.harvestDays, 'day')}`, () => [
        h('div.card-boxes',
          box('Days to harvest', h('input', { type: 'number', min: 1, max: 730, dataset: { hook: 'card-dtm' }, value: p.dtm > 0 ? p.dtm : '', placeholder: String(c.dtm), onchange: ev => set(Ed.dtm(p, ev.target.value)) })),
          box('Harvest days', h('input', { type: 'number', min: 0, max: 400, dataset: { hook: 'card-hw' }, value: p.hw != null && p.hw !== '' ? p.hw : '', placeholder: r.harvestMode === 'season' ? 'To season end' : String(c.hw), onchange: ev => set(Ed.hw(ev.target.value)) }))),
        h('p.card-note', { dataset: { hook: 'card-days-said' } }, P.daysSaid(e, p, r)),
        P.yieldLine(e, p, r),
        stand,
        P.givesPart(e, p, r)]),
      fold('nursery', nursery, () => [
        h('p.card-figs', { dataset: { hook: 'card-quantities' } }, [[r.tw ? 'Sites' : 'Plants', num(r.plants)], r.tw || r.rack || r.ct ? null : ['Rows', num(r.rows)], r.tw || r.rack || r.ct ? null : ['In-row spacing', `${num(r.inRow, 1)} in`],
          r.cells ? [r.sowing && r.sowing.medium === 'pots' ? 'Pots to sow' : 'Cells to sow', num(r.cells)] : r.seeds ? ['Seeds', num(r.seeds)] : r.bulbs ? [matLabel, num(r.bulbs)] : null].filter(Boolean).map(([k, x]) => h('span', `${k} `, h('b', x)))),
        P.sowingNote(r, p) || h('p.card-note', 'Nothing to sow in trays.')]),
      canSeries ? fold('succession', 'A succession, on its own page', () => [h('p.card-note', 'Plan the next plantings of this crop and variety from this planting.'),
        h('button.btn.quiet.small', { type: 'button', dataset: { hook: 'card-succession' }, onclick: () => App.openAhead({ mode: 'succession', sourceId: p.id }) }, 'Plan a succession of this…')]) : null,
      h('div.card-foot', h('button.link', { type: 'button', dataset: { hook: 'card-full' }, title: 'Every box and record of this planting, as rows of this card', onclick: () => openFull() }, 'Planting details'),
        h('button.link', { type: 'button', dataset: { hook: 'card-crop-data' }, title: `${r.c.name}: its price, days, yield and the rest, for every planting`, onclick: () => toCropData(p, r) }, 'Crop data'))];
  }

  /** The growing space it stands in: the panel's own list, a space of its kind in any garden. */
  function spaceSelect(p, r) {
    const e = eng(), bed = r.b, shows = App.shows(e);
    const space = h('select', { dataset: { hook: 'card-space' }, onchange: ev => { if (!App.place({ plantingId: p.id }, ev.target.value, E.s2d(p.date), { noSwap: true })) draw(); } });
    for (const garden of App.state.plan.gardens) {
      if (garden.active === false && garden.id !== bed.gardenId) continue;
      if (!shows.garden(garden) && garden.id !== bed.gardenId) continue;
      const options = App.state.plan.beds.filter(b => b.gardenId === garden.id && b.active !== false && (b.id === bed.id || (shows.bed(b) && e.spaceKind(b) === e.spaceKind(bed))));
      if (options.length) space.append(h('optgroup', { label: garden.name }, options.map(b => h('option', { value: b.id, selected: b.id === bed.id }, `${garden.name} · ${e.isTower(b) ? 'Tower ' : ''}${b.bed}`))));
    }
    return space;
  }

  /** The crop of a planting on Crop data, at the place it grows in; the way back there is this card. */
  function toCropData(p, r) {
    const e = eng();
    root.LRFCropView.open(p.cropId, { from: { env: e.isRack(r.b) ? 'tray' : e.envOf(r.b), label: App.bedLabel(r.b), view: App.state.view, sel: { ...App.state.sel } } });
  }

  // ── Work: the schedule's jobs, recorded on the day they were done; the sowing with the seed it used; the failure ──
  const JOB_WORDS = { potup: ['Pot up', 'Potted up'], harden: ['Harden off', 'Hardened off'], move: ['Move out', 'Moved out'], out: ['Pull out', 'Pulled out'] };
  const dayY = d => day(d) + (E.validDate(d) && d.getFullYear() !== App.planYear() ? `, ${d.getFullYear()}` : '');
  const qty = (n, unit) => `${num(n, unit === 'g' ? 1 : 0)} ${unit === 'g' ? 'g' : unit}`;
  function jobWords(p, r, st) {
    const sow = App.sowingOf(p), seedDirect = sow && sow.kind === 'field' && (sow.unit === 'seeds' || sow.unit === 'g');
    return st.kind === 'sow' ? ['Sow in nursery', 'Sown in nursery'] : st.kind === 'field' ? (r.c.method === 'TP' ? ['Transplant', 'Transplanted'] : seedDirect ? ['Direct sow', 'Direct sown'] : ['Plant', 'Planted']) : JOB_WORDS[st.kind] || [st.kind, st.kind];
  }
  /** What recording a job (or the sowing) on a day would do, said before the day is picked: against the plan's day, and what it pushes. */
  function workSays(p, items, value, planned) {
    // the record's own reckoning, as Tasks' calendar asks it (js/sowview.js): what goes out later, and whose first harvest moves (#155)
    const x = App.previewWork(items, { date: value }, { firsts: true }), by = E.dayDiff(E.s2d(value), planned), out = [];
    out.push(h('p', h('b', WD(E.s2d(value))), ` · ${by === 0 ? 'the day it is planned' : `${plural(Math.abs(by), 'day')} ${by > 0 ? 'late' : 'early'} (planned ${day(planned)})`}`));
    if (x.failed.length) out.push(h('p.card-cal-warn', x.failed[0].why));
    for (const m of x.moved) out.push(h('p', `it goes out ${plural(m.days, 'day')} later`));
    // a day that leaves nothing to pick (the frost first) is said as the Schedule says it, never with a first harvest day
    for (const f of x.firsts) out.push(h('p', f.none ? `no harvest · ${f.frost ? `frost ${day(E.s2d(f.frost))}` : `harvest ends ${day(E.s2d(f.last))}`}` : `first harvest ${day(E.s2d(f.from))} → ${day(E.s2d(f.to))}`));
    if (x.overlaps) out.push(h('p.card-cal-warn', `then overlaps ${x.overlaps === 1 ? 'another planting' : plural(x.overlaps, 'planting')}`));
    if (!x.moved.length && !x.firsts.length && !x.failed.length && by > 0) out.push(h('p', 'nothing after it moves'));
    // a later step closes a sowing never recorded: said before, as Tasks' calendar says it (js/sowview.js)
    const closes = x.failed.length ? null : root.LRFSowView.closesSowings(items.map(i => ({ ...i, date: value })));
    if (closes && closes.n) out.push(h('p', closes.ahead));
    return out;
  }
  function workRow(p, r) {
    const steps = root.LRFWeek.steps(eng(), p), failedOn = p.failed && p.failed.on;
    const next = steps.find(st => !st.done && !st.passed && !st.skipped), done = steps.filter(st => st.done).length;
    const figs = failedOn ? `Failed ${day(E.s2d(failedOn))}` : !steps.length ? 'Nothing to record' : next ? `${done ? `${done} of ${steps.length} done · ` : ''}${jobWords(p, r, next)[0]} ${day(next.planned)}` : `All ${num(steps.length)} done`;
    return fold('work', figs, () => workBody(p, r));
  }
  /** The steps of a planting, each recorded and taken back, the sowing with the seed it used, and the failure. */
  function workBody(p, r) {
    const e = eng(), steps = root.LRFWeek.steps(e, p), Week = root.LRFWeek;
    const today = App.today(), lowOf = planned => E.d2s(E.addDays(planned, 1 - root.LRFSeedLib.YEAR_DAYS));
    const line = st => {
      const w = jobWords(p, r, st);
      const late = st.done ? (st.lateUncertain ? 'planned day unknown' : st.late > 0 ? `${num(st.late)} d late` : st.late < 0 ? `${num(-st.late)} d early` : '') : '';
      const lateTitle = st.done && st.lateUncertain ? 'The original planned sowing day was not recorded for this older entry.' : null;
      const pushed = !st.done && st.kind !== 'sow' && st.kind !== 'potup' && (Week.pushed(p, 'sow') || Week.pushed(p, 'harden'));
      const record = ev => pickDay(ev.currentTarget, { title: `${w[1]} on`, sub: App.cropLabel(p), value: today, min: lowOf(st.planned), max: today,
        says: value => workSays(p, [{ id: p.id, kind: st.kind }], value, st.planned),
        pick: value => {
          // a later step closes a sowing never recorded: said, and its seed offered, as Tasks does (one reading: js/sowview.js)
          const closes = root.LRFSowView.closesSowings([{ id: p.id, kind: st.kind, date: value }]), x = App.recordWork([{ id: p.id, kind: st.kind }], { date: value }), sown = x && closes.after();
          if (x) UI.toast(`${App.cropLabel(p)}: ${w[1].toLowerCase()} ${dayY(E.s2d(value))}${sown.text ? ` · ${sown.text}` : ''}${x.moved.length ? ` · it goes out ${plural(x.moved[0].days, 'day')} later` : ''}${x.overlaps ? ` · it now overlaps ${x.overlaps === 1 ? 'another planting' : x.overlaps + ' plantings'}: see Loose ends` : ''}${x.planOfRecord ? ' · the plan as it stood is kept under Snapshots as the plan of record' : ''}`, sown.actions);
          else draw();
        } });
      return h('li' + (st.done ? '.done' : st.passed ? '.passed' : ''), { dataset: { hook: 'card-job', job: st.kind, state: st.done ? 'done' : st.passed ? 'passed' : 'open' } },
        h('span', st.done ? w[1] : w[0],
          st.kind === 'sow' && r.sowSet && !st.done ? h('button.btn.quiet.small.sow-own', { type: 'button', dataset: { hook: 'card-own-day' }, title: `You set this day. The plan works out ${day(r.sowDefault)}. Click to use the plan’s day.`, onclick: () => App.planSowings([p.id], null) }, 'your day') : null,
          late ? h('small.job-late', lateTitle ? { title: lateTitle } : null, late) : null,
          pushed ? h('small.job-late', { title: 'Its seedlings were sown or hardened off late, so the day moved with them. Change its date to choose another day.' }, `${num(pushed.days)} d later`) : null,
          st.passed ? h('small.job-late', 'no day recorded') : null,
          !st.done && !st.passed && !st.seed ? h('button.btn.small.job-tick', { type: 'button', dataset: { hook: 'card-job-record', job: st.kind }, 'aria-haspopup': 'dialog', onclick: record }, 'Record…') : null,
          st.done && !st.seed ? h('button.btn.quiet.small.job-tick', { type: 'button', dataset: { hook: 'card-job-back', job: st.kind }, onclick: () => {
            const x = App.takeBackWork([{ id: p.id, kind: st.kind }]);
            if (x) UI.toast(`${App.cropLabel(p)}: ${w[0].toLowerCase()} taken back${x.restored ? ' · back on the day first planned' : ''}`, { label: 'Undo', run: App.undo });
          } }, 'Take back') : null),
        h('b', day(st.done ? E.s2d(st.done) : st.planned)));
    };
    return [h('ol.schedule.card-work', steps.map(line)), sowPart(p), failPart(p)];
  }
  /** The sowing (or the planting out) that uses the seed: what was used and a way to take it back, or the seed used and the day. */
  function sowPart(p) {
    const s = App.sowingOf(p);
    if (!s || (s.failed && !s.done)) return null;
    const seed = s.unit === 'seeds' || s.unit === 'g', act = s.kind === 'sow' || seed ? 'Sown' : 'Planted', word = s.unit === 'g' ? 'g of seed' : s.unit;
    const part = h('div.card-sow', { dataset: { hook: 'card-sow', state: s.done ? 'done' : s.sown ? 'later' : 'open' } }, h('h3', s.kind === 'sow' || s.unit === 'seeds' ? 'Sowing' : 'Planting'));
    if (s.done) return add(part, h('p.sow-done', h('b', `✓ ${act} ${dayY(E.s2d(s.done))}`), h('span', root.LRFPanels.sownText(s))),
      h('button.btn.small', { type: 'button', dataset: { hook: 'card-sow-back' }, onclick: () => {
        const x = App.takeBackSowing(p.id);
        if (x) UI.toast(`${App.cropLabel(p)}: sowing taken back${x.returned ? ` · ${qty(x.returned, x.stockUnit)} returned to stock` : ''}${x.lost ? ` · ${qty(x.lost, x.stockUnit)} could not go back: that lot is gone` : ''}${x.restored ? ' · back on the day first planned' : ''}`, { label: 'Undo', run: App.undo });
      } }, 'Take it back'));
    if (s.sown) {
      // seed counted in seeds or grams, closed by later work and never recorded: its seed can still be taken off stock (#140), as on the panel
      const l = root.LRFSowView.laterSowing(p);
      if (!l) return add(part, h('p.card-note', 'Later work is already recorded for this planting, so its seed is no longer counted as still to sow.'));
      const V = root.LRFSowView, said = () => { const n = V.laterAmount(l, amount.value); return n == null ? V.laterRefused(l) : root.LRFPanels.onHandSays(s, n); };
      const note = h('p.card-note', { dataset: { hook: 'card-sow-later-note' } });
      const amount = h('input', { type: 'number', min: 0, step: l.stockUnit === 'g' ? 'any' : 1, value: l.estimate, dataset: { hook: 'card-sow-later-quantity' }, 'aria-label': `${word} used`, oninput: () => { note.textContent = said(); } });
      note.textContent = said();
      const used = () => { const n = V.laterAmount(l, amount.value); return n == null ? App.cropLabel(p) : `${App.cropLabel(p)} · ${qty(n, s.stockUnit)} used`; };
      const take = ev => pickDay(ev.currentTarget, { title: 'Sown on', sub: used(), value: l.day, max: l.max,
        min: E.d2s(E.addDays(E.s2d(l.planned), 1 - root.LRFSeedLib.YEAR_DAYS)), hook: 'card-sow-later-cal',
        says: value => [h('p', h('b', WD(E.s2d(value))), ` · ${value === l.planned ? 'the day it was planned' : value === l.day ? 'the day of the step that followed' : `planned ${day(E.s2d(l.planned))}`}`), h('p', said())],
        pick: value => V.takeSeedOn(p.id, value, amount.value) });
      // the plan's day, and where the later step came first, that step's day said as what it is: nothing here is recorded yet
      const when = `Planned ${day(E.s2d(l.planned))}` + (l.day !== l.planned ? ` · ${root.LRFSeedLib.DONE_WORD[l.byKind] || 'later work'} ${day(E.s2d(l.day))}` : '');
      return add(part, h('p.card-note', { dataset: { hook: 'card-sow-later-said' } }, root.LRFPanels.LATER_SAID),
        h('div.card-boxes', box(`${s.unit === 'g' ? 'Seed' : s.unit.charAt(0).toUpperCase() + s.unit.slice(1)} used${s.unit === 'g' ? ' (g)' : ''}`, amount),
          h('div.card-box', h('span', { dataset: { hook: 'card-sow-later-when' } }, when), h('button.btn.small', { type: 'button', dataset: { hook: 'card-sow-later-take' }, 'aria-haspopup': 'dialog', onclick: take }, 'Take off stock…'))), note);
    }
    const today = App.today(), SL = root.LRFSeedLib;
    const note = h('p.card-note', { dataset: { hook: 'card-sow-note' } });
    const used = h('input', { type: 'number', min: 0, step: s.stockUnit === 'g' ? 'any' : 1, value: s.estimate, dataset: { hook: 'card-sow-quantity' }, 'aria-label': `${word} used`, oninput: () => says() });
    const readUsed = () => SL.typedAmount(s, used.validity && used.validity.badInput ? 'NaN' : used.value);
    const planLabel = s.stockUnit === 'g' ? `${Math.round(s.estimate * 1e6) / 1e6} g` : String(Math.round(s.estimate));
    const planBtn = h('button.btn.quiet.small', { type: 'button', hidden: true, dataset: { hook: 'card-sow-planned' }, onclick: () => { used.value = String(s.estimate); says(); used.focus(); } }, `Use planned ${planLabel}`);
    const planned = s.planned;
    const record = ev => {
      const r = readUsed();
      if (!r.ok) { says(); return; }
      pickDay(ev.currentTarget, { title: `${act} on`, sub: `${App.cropLabel(p)} · ${qty(r.value, s.stockUnit)} used`, value: today,
        min: E.validDate(planned) ? E.d2s(E.addDays(planned, 1 - SL.YEAR_DAYS)) : undefined, max: today,
        says: value => [...workSays(p, [{ id: p.id, kind: s.kind, quantity: r.value }], value, planned), h('p', root.LRFPanels.onHandSays(s, r.value))],
        pick: value => {
          const cur = readUsed();
          if (!cur.ok) { says(); return; }
          const x = App.recordSowing(p.id, { date: value, quantity: cur.value });
          if (!x) { draw(); return; }
          const off = x.used.reduce((n, u) => n + u.quantity, 0);
          UI.toast(`${App.cropLabel(p)} ${act.toLowerCase()} ${dayY(E.s2d(value))} · ${off ? `${qty(off, x.stockUnit)} off stock` : 'nothing off stock'}${x.untracked ? ` · ${qty(x.untracked, x.stockUnit)} not from a counted lot` : ''}${x.moved ? ` · ${plural(x.moved.days, 'day')} late, so it goes out as much later` : ''}${x.overlaps ? ` · it now overlaps ${x.overlaps === 1 ? 'another planting' : x.overlaps + ' plantings'}: see Loose ends` : ''}`, { label: 'Undo', run: App.undo });
        } });
    };
    const recBtn = h('button.btn.small', { type: 'button', dataset: { hook: 'card-sow-record' }, 'aria-haspopup': 'dialog', onclick: record }, `${act === 'Sown' ? 'Sown' : 'Planted'} on…`);
    function says() {
      const r = readUsed();
      recBtn.disabled = !r.ok;
      planBtn.hidden = !r.blank;
      used.setAttribute('aria-invalid', String(!r.ok));
      note.textContent = r.ok ? root.LRFPanels.onHandSays(s, r.value) : r.why;
    }
    says();
    return add(part, h('div.card-boxes', box(`${s.unit === 'g' ? 'Seed' : s.unit.charAt(0).toUpperCase() + s.unit.slice(1)} used${s.unit === 'g' ? ' (g)' : ''}`, used),
      h('div.card-box', h('span', `Planned ${day(planned)}`), recBtn)), note, planBtn);
  }
  /** "Mark as failed…" at the foot of Work: the day it failed, on the calendar, which says what that day would do first. */
  function failPart(p) {
    if (p.failed && p.failed.on) return null;
    const range = App.failedRange(p);
    if (!range) return null;
    return h('div.card-foot.card-fail-way', h('button.btn.small', { type: 'button', dataset: { hook: 'card-fail' }, 'aria-haspopup': 'dialog', title: 'It failed: its bed is free from the day you choose, and its harvest comes off the forecast. It stays on record.', onclick: ev => markFailed(p, ev.currentTarget) }, 'Mark as failed…'));
  }
  function markFailed(p, anchor) {
    const range = App.failedRange(p);
    if (!range) return;
    pickDay(anchor, { title: 'Failed on', sub: App.cropLabel(p), value: range.hi, min: range.lo, max: range.hi, hook: 'card-fail-cal',
      says: value => [h('p', h('b', WD(E.s2d(value)))), h('p', { dataset: { hook: 'card-fail-says' } }, root.LRFPanels.failSays(p, value))].concat(root.LRFPanels.failBuyerRisk(p, value, { onReview: dismissCalendar }) || []),
      pick: value => {
        const x = App.markFailed(p.id, value);
        if (x) UI.toast(`${App.cropLabel(p)} marked failed ${day(E.s2d(x.date))} · its bed is free from then${x.units > 0 ? ` · ${root.LRFForecast.amount(x.units, x.unit, 'produce')} off the forecast` : ''}`, { label: 'Undo', run: App.undo });
        else draw();
      } });
  }
  function plantingMenu(p) {
    const e = eng(), r = e.calc(p), canFail = r && !e.isPool(r.b) && !(p.failed && p.failed.on) && !!App.failedRange(p);
    return {
      title: App.cropLabel(p), sub: r ? `${App.bedLabel(r.b)} · in ${day(r.field)}` : '',
      items: [
        ['open', 'Open', () => App.select({ type: 'planting', id: p.id })],
        ['date', 'Change the date…', () => { App.select({ type: 'planting', id: p.id }); requestAnimationFrame(() => { const b = card && card.querySelector('.card-date, [data-cell="plant"]'); if (b) b.click(); }); }],
        r && root.LRFSuccessions && root.LRFSuccessions.plans(e, e.crop(p.cropId), p) ? ['succession', 'Plan a succession of this…', () => App.openAhead({ mode: 'succession', sourceId: p.id })] : null,
        ['full', 'Planting details…', () => { App.select({ type: 'planting', id: p.id }); openFull(); }],
        canFail ? ['fail', 'Mark as failed…', () => { App.select({ type: 'planting', id: p.id }); opened.add('work'); root.LRFCropCard.show('work'); draw(); requestAnimationFrame(() => { const b = card && card.querySelector('.card-fail-way .btn'); if (b) { b.scrollIntoView({ block: 'nearest' }); markFailed(p, b); } }); }] : null,
        null,
        ['wait', 'Send to To place', () => toWait(p)],
        ['remove', 'Remove planting', () => App.removePlantings([p.id]), null, 'bad']]
    };
  }

  /** Send a planting to To place from its card: its bed's card takes its place first, as for a removal, so that what the step did
   *  (and its Undo) is said where it was done (Codex on #66). The step itself is the panel's: App.sendToWait. */
  function toWait(p) {
    const e = eng(), r = e.calc(p);
    // one that cannot go (recorded, standing for years, following weekly demand) keeps its card, and is told why there (Codex on #66)
    if (r && !e.isPool(r.b) && !root.LRFRails.fixed(e, { p })) App.select({ type: 'bed', id: r.b.id });
    App.sendToWait(p.id);
  }

  // ── a bed's card ──
  function failureDay(p, r) {
    return E.s2d(r.failed || (p.workflow?.outcome === 'failed' ? p.workflow.failureDate : ''));
  }

  /** The bed's year: a line for each length of it, plantings as bars, openings dashed, the planning date as an orange mark. */
  function bedYear(bed, all, openings) {
    const e = eng(), year = App.planYear(), a = +new Date(year, 0, 1), z = +new Date(year + 1, 0, 1), w = z - a, cap = e.capOf(bed) || 1;
    const x = (from, to) => { const s = Math.max(a, +from), t = Math.min(z, +to); return t > s ? { left: `${((s - a) / w * 100).toFixed(2)}%`, width: `${((t - s) / w * 100).toFixed(2)}%` } : null; };
    const y = (a0, a1) => ({ top: `${(Math.max(0, a0) / cap * 100).toFixed(2)}%`, height: `${(Math.max(0.04 * cap, Math.min(cap, a1) - Math.max(0, a0)) / cap * 100).toFixed(2)}%` });
    const bars = [];
    for (const { p, r } of all) {
      const f = e.footprint(p, r), from = e.occupancyFrom(p, r), through = e.occupancyThrough(p, r), end = through === Infinity ? new Date(z) : E.addDays(through, 1);
      const where = x(from, end);
      if (!where) continue;
      const ys = f ? y(f.a0, f.a1) : r.partial ? y(0, r.len) : y(0, cap);
      const failedOn = failureDay(p, r), failed = E.validDate(failedOn) && failedOn <= App.state.date;
      const title = failed ? `${App.cropLabel(p)} · Failed ${day(failedOn)}` : `${App.cropLabel(p)} · ${span(r.field, r.last)}`;
      bars.push(h('i.cy-bar' + (bedRow && bedRow.id === p.id ? '.on' : ''), { title, style: { ...where, ...ys, '--crop': failed ? 'var(--muted)' : e.cropColor(r.c) } }));
    }
    for (const o of openings) { const where = x(o.from, E.addDays(o.to, 1)); if (where) bars.push(h('i.cy-open', { style: { ...where, ...y(o.a0, o.a1) } })); }
    const date = App.state.date, mark = +date >= a && +date < z ? h('i.cy-now', { style: { left: `${((+date - a) / w * 100).toFixed(2)}%` } }) : null;
    return h('div.card-year', { dataset: { hook: 'card-year' } },
      h('div.cy-track', bars, mark),
      h('div.cy-months', UI.MONTHS.map(month => h('span', month))));
  }

  function openingsFor(e, bed) {
    const S = root.LRFSuccession, A = root.LRFAhead, mine = A.state.O.mine;
    if (!openingSource || openingSource.engine !== e || openingSource.bed !== bed || openingSource.mine !== mine) {
      const openings = S.openings(e, { bedId: bed.id, empty: true });
      openingSource = { engine: e, bed, mine, openings: openings.map(opening => ({ opening, fits: A.fitsIn(e, opening) })) };
    }
    return openingSource.openings;
  }

  /** A line of detail that breaks only between its parts, never inside a date or a range. */
  const parts = text => String(text).split(' · ').flatMap((s, i) => i ? [' · ', h('span.dpart', s)] : [h('span.dpart', s)]);
  function bedPlantingFields(p, r, redraw, readOnly, stood) {
    const e = eng(), Ed = root.LRFPanels.edit, varieties = e.varietiesOf(p.cropId), v = e.variety(p.varietyId), sow = App.sowingOf(p);
    const set = ed => { if (!ed || !App.updatePlanting(p.id, ...ed)) redraw(); };
    const label = r.c.method === 'TP' ? 'Transplant date' : sow && sow.kind === 'field' && sow.done ? 'Planned sowing date' : 'Sowing date';
    const date = h('button.card-date', { type: 'button', name: 'bed-date', disabled: readOnly, dataset: { hook: 'bed-planting-date' },
      'aria-label': `${label}, ${day(E.s2d(p.date))}`, 'aria-haspopup': 'dialog', title: 'See what a date moves before choosing it',
      onclick: ev => openCalendar(p, ev.currentTarget) }, day(E.s2d(p.date)));
    const variety = h('select', { name: 'bed-variety', disabled: readOnly, dataset: { hook: 'bed-planting-variety' },
      onchange: ev => set(Ed.variety(ev.target.value)) }, h('option', { value: '' }, 'No variety chosen'));
    if (v && !varieties.includes(v)) variety.append(h('option', { value: v.id, selected: true }, `${v.name} (retired)`));
    for (const item of varieties) variety.append(h('option', { value: item.id, selected: item.id === p.varietyId }, item.name));
    // what the row's head cannot hold: when it holds the bed (its head says when it is picked), and how it stands on the map's date
    const from = e.occupancyFrom(p, r), through = e.occupancyThrough(p, r);
    const held = through === Infinity ? `From ${day(from)}, standing` : E.validDate(through) ? span(from, through) : `From ${day(from)}`;
    return h('div.bed-planting-fields',
      h('dl.bed-planting-said', { dataset: { hook: 'bed-planting-said' } },
        h('dt', 'In the bed'), h('dd', { dataset: { hook: 'bed-planting-held' } }, held),
        h('dt', `On ${day(App.state.date)}`), h('dd', stood)),
      root.LRFPanels.seasonNotes(e, p, r, 'card-warn'),
      h('div.card-boxes', h('label.card-box', h('span', label), date), h('label.card-box', h('span', 'Variety'), variety), standCardBox(p, r, redraw, readOnly)),
      h('div.bed-planting-acts',
        h('button.btn.small', { type: 'button', dataset: { hook: 'bed-planting-full' }, onclick: () => App.select({ type: 'planting', id: p.id, fromBedSeason: true }) },
          'Planting details', h('span', { 'aria-hidden': 'true' }, ' ›')),
        readOnly ? null : h('button.btn.quiet.small.bed-planting-remove', { type: 'button', dataset: { hook: 'bed-planting-remove', planting: p.id },
          'aria-haspopup': recordedWork(p) ? 'menu' : null, title: recordedWork(p) ? 'Its work is recorded: choose whether it failed or goes' : 'Remove this planting. Undo brings it back.',
          onclick: ev => removeRow(p, ev.currentTarget) }, BIN(), recordedWork(p) ? 'Remove…' : 'Remove')));
  }

  /** A planting whose sowing, planting out or other step is recorded (or a stand already established): removing it would take
   *  that record with it, so its Remove asks first (the rails' own reading of "recorded"). */
  const recordedWork = p => root.LRFRails.fixed(eng(), { p }) === 'recorded';
  const BIN = () => UI.s('svg', { viewBox: '0 0 16 16', width: 15, height: 15, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'aria-hidden': 'true' },
    UI.s('path', { d: 'M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4' }));
  /** Remove from a bed's open row: in one step with Undo; one with recorded work asks first, offering Mark as failed (which keeps
   *  its record and frees the bed) before Remove anyway. */
  function removeRow(p, anchor) {
    if (!recordedWork(p)) { App.removePlantings([p.id]); return; }
    const e = eng(), r = e.calc(p), canFail = !!r && !e.isPool(r.b) && !(p.failed && p.failed.on) && !!App.failedRange(p);
    openMenu({ title: `Remove ${App.cropLabel(p)}?`, sub: 'Its work is recorded. Removing it takes that record with it; seed already used stays off stock.',
      items: [
        canFail ? ['fail', 'Mark as failed…', () => markFailed(p, anchor)] : null,
        ['remove', 'Remove anyway', () => App.removePlantings([p.id]), null, 'bad']].filter(Boolean) }, anchor);
  }
  /** The open row's planting, for the Delete key (js/main.js): only through that row's active Remove, so
   *  a key pressed during the card's exit or in a view or window without Remove leaves the plan alone. */
  function removeOpenRow() {
    const id = openRow(), p = id && eng().planting(id);
    const btn = p && [...document.querySelectorAll('.bed-planting-remove')].find(b => b.dataset.planting === p.id && b.getClientRects().length > 0 && !b.closest('[hidden], [inert]'));
    if (!btn) return false;
    removeRow(p, btn);
    return true;
  }

  // ── the year a cane stand was planted (E2c part 2): the panel's own box (LRFPanels.standBox), as a box of the row ──
  function standCardBox(p, r, redraw, readOnly) {
    const e = eng(), P = root.LRFPanels;
    if (!e.isPerennial(r.c) || r.rack) return null;
    return h('label.card-box', { title: P.standSays(e, p, r) }, h('span', 'Stand planted in'), P.standBox(e, p, r, { name: 'bed-stand', disabled: readOnly, onFail: redraw }));
  }
  /** The first day a row is picked: the earliest first picking of what it is grown for (a thing may start before its crop). */
  /** The days a planting is picked, as its windows (engine.pickWindows): a gap between two of what it sells is said as two. */
  const pickedSaid = (p, r) => { const w = eng().pickWindows(p, r); return w.length ? w.map(([first, last]) => picked({ first, last })).join(', ') : 'none'; };

  function bedPlantingRow(x, bed, status, date, readOnly, redraw) {
    const { p, r } = x, e = eng(), f = e.footprint(p, r), through = e.occupancyThrough(p, r);
    const failedOn = failureDay(p, r);
    const failed = E.validDate(failedOn) && failedOn <= date;
    const here = status.crops.some(item => item.planting.id === p.id);
    const turnover = status.resting && e.occupancyFrom(p, r) <= date && date <= through && E.validDate(through);
    const state = failed ? 'failed' : here ? (e.pickingOn(p, r, date) ? 'picking' : 'growing') : turnover ? 'turnover' : '';
    const word = { failed: 'Failed', growing: 'Growing', picking: 'Picking', turnover: turnover ? `Turnover · free ${day(E.addDays(through, 1))}` : '' }[state];
    const expanded = bedRow?.id === p.id, part = r.partial && f ? ` · ${num(f.a0, 1)}–${num(Math.min(f.a1, r.cap), 1)} ft` : '';
    const outInfo = comesOutInfo(e, p, r);
    const findCrop = outInfo && canFindCrop(e, bed, outInfo.rem);
    let press;
    const trigger = h('button.row.card-item.bed-planting-trigger', { type: 'button', 'aria-expanded': String(expanded), dataset: { hook: 'card-planting', planting: p.id },
      onpointerdown: ev => {
        press = { x: ev.clientX, y: ev.clientY };
        if (!readOnly && inView()) root.LRFDrag.watch(ev, { payload: { plantingId: p.id }, label: App.cropLabel(p), color: e.cropColor(r.c) });
      },
      onclick: ev => {
        if (ev.detail && press && Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 5) return;
        bedRow = expanded ? null : { bedId: bed.id, id: p.id };
        redraw();
        if (root.LRFTimeline && root.LRFTimeline.showPick) root.LRFTimeline.showPick();   // the Timeline rings the row opened (#88)
      } },
      root.LRFThumbs.el({ varietyId: p.varietyId, cropId: p.cropId, color: e.cropColor(r.c), label: r.c.vname || r.c.name, size: 40 }),
      h('span.bed-planting-copy',
        h('span.row-name', r.c.vname ? `${r.c.name} · ${r.c.vname}` : r.c.name),
        h('span.row-detail', parts(`${day(r.field)} · pick ${pickedSaid(p, r)}${part}`)),
        outInfo ? h('span.bed-planting-out', { dataset: { hook: 'bed-planting-out' } }, outInfo.text) : null),
      // open, the row's word moves down into it, beside the day it is said for, and the head keeps its line
      h('span.bed-planting-tail', word && !expanded ? h('span.row-word', { dataset: { hook: 'bed-planting-status', state } }, word) : null,
        h('span.bed-planting-chevron', { 'aria-hidden': 'true' }, '›')));
    const from = e.occupancyFrom(p, r);
    const stood = word ? h('span.row-word', { dataset: { hook: 'bed-planting-status', state } }, word) : h('span', { dataset: { hook: 'bed-planting-status', state: date < from ? 'ahead' : 'out' } }, date < from ? 'Not in yet' : 'Out of the bed');
    return h('div.bed-planting', { dataset: { state, hook: 'bed-planting-item', planting: p.id } },
      trigger,
      findCrop ? h('div.bed-planting-find', findCropButton(bed, outInfo.rem)) : null,
      expanded ? bedPlantingFields(p, r, redraw, readOnly, stood) : null);
  }

  function bedOpeningCard(bed, item, date) {
    const { opening: o, fits } = item, F = root.LRFForecast, groups = (App.state.plan.lrfNext || {}).groups;
    const next = o.after ? `, after the ${nameOf(o.after)}` : o.before ? `, before the ${nameOf(o.before)}` : '';
    const now = o.from <= date && date <= o.to;
    const range = `${span(o.from, o.to)}${o.whole ? '' : ` · ${num(o.length, 1)} ft`}`;
    const detail = next ? [next.slice(2).replace(/^./, s => s.toUpperCase()) + ' · ', ...parts(range)] : parts(range);
    return h('button.card-open.p-open.bed-opening', { type: 'button', dataset: { hook: 'card-opening', opening: o.id }, title: 'See what fits',
      onclick: () => App.select({ type: 'opening', id: o.id, bedId: bed.id, fromBedSeason: true }) },
      h('span.bed-opening-tile', { 'aria-hidden': 'true' }),
      h('span.bed-opening-copy',
        h('span.row-name', `Open ${plural(o.days, 'day')}`),
        h('span.row-detail', detail),
        fits.length ? h('span.bed-opening-fits', 'Fits ', fits.slice(0, 3).map((t, i) => [i ? ', ' : '', h('span.dpart', { dataset: { hook: 'bed-opening-fit' } }, h('b', t.crop.name),
          t.units > 0 ? ` ${(a => /\d$/.test(a) ? a + ' each' : a)(F.amount(t.units, t.unit, F.groupOf(t.crop, t.unit, groups)))}` : '')]),
        fits.length > 3 ? h('span', `, +${num(fits.length - 3)} more`) : null) : null),
      h('span.bed-planting-tail', now ? h('span.row-word', { dataset: { hook: 'bed-opening-now', state: 'open' } }, `Open on ${day(date)}`) : null, h('span.bed-planting-chevron', { 'aria-hidden': 'true' }, '›')));
  }

  function bedSeason(bed, all, status, sums) {
    const e = eng(), date = App.state.date, g = e.gardenOf(bed) || {}, readOnly = !!App.windowState();
    const use = root.LRFForecast.useOfBed(e, bed), panels = root.LRFPanels, items = openingsFor(e, bed);
    let body;
    const redraw = () => {
      const next = bedSeason(bed, all, status, sums);
      const restore = keepBedFocus(body);
      body.replaceWith(next);
      if (restore) restore(next);
    };
    const sale = h('input', { type: 'checkbox', name: 'bed-sale', checked: !use.personal, disabled: readOnly, dataset: { hook: 'card-sale' },
      onchange: ev => { if (!App.setUse('bed', [bed.id], ev.target.checked ? 'commercial' : 'personal')) ev.target.checked = !use.personal; } });
    const acts = h('div.card-foot.bed-season-foot',
        readOnly ? null : h('button.btn.small', { type: 'button', id: 'bedLayoutEdit', dataset: { hook: 'card-layout' },
          onclick: () => root.LRFMapEdit.open({ bedId: bed.id, returnToBed: true }) }, 'Edit layout'),
        readOnly ? null : (root.LRFSuccessions?.canStartHere(e, bed) ? h('button.btn.small', { type: 'button', id: 'bedSeries', dataset: { hook: 'card-succession' }, onclick: () => App.openAhead({ mode: 'succession', bedId: bed.id, from: E.d2s(App.state.date) }) }, 'Plan a succession here') : null));
    body = h('div.bed-season', { dataset: { hook: 'bed-season' } },
      bedYear(bed, all, items.map(item => item.opening)),
      sums ? h('p.card-sums', { dataset: { hook: 'card-sums' } }, sums) : null,
      h('div.bed-season-use', { id: 'bedUse', dataset: { use: use.use, by: use.by } },
        h('label.card-tick', sale, h('span', 'Grown for sale')),
        UI.help(null, null, panels.useWords, { label: 'What Grown for means', hook: 'use-help', card: { hook: 'use-help-card' } }),
        use.by === 'garden' ? h('small', `As all of ${g.name || 'its garden'}`) : null),
      readOnly ? h('p.card-note', 'Changes are made in the window working on this plan.') : null,
      all.length ? h('div.bed-plantings', all.map(x => bedPlantingRow(x, bed, status, date, readOnly, redraw))) : h('p.card-note', 'Nothing planted here this season.'),
      items.length ? h('section.bed-openings', { id: 'bedOpenings' }, h('h3', 'Openings'), h('div.bed-opening-list', items.map(item => bedOpeningCard(bed, item, date)))) : null,
      acts);
    return body;
  }

  function keepBedFocus(host) {
    const active = document.activeElement;
    if (!host.contains(active) || !active.closest('.bed-season')) return null;
    if (active.matches('.bed-planting-trigger')) {
      const id = active.dataset.planting;
      return next => {
        const row = [...next.querySelectorAll('.bed-planting-trigger')].find(el => el.dataset.planting === id);
        row?.focus({ preventScroll: true });
      };
    }
    const name = active.name;
    return ['bed-date', 'bed-variety', 'bed-sale', 'bed-stand'].includes(name) ? next => next.querySelector(`[name="${name}"]`)?.focus({ preventScroll: true }) : null;
  }

  /** The planting whose row is open in the bed's season, while that bed is the pick and its season is shown (on the card, or in
   *  the side panel with the card off): the Timeline rings its bar (#88). */
  function openRow() {
    const sel = App.state.sel, e = eng();
    if (!bedRow || !sel || sel.type !== 'bed' || sel.id !== bedRow.bedId || !bedSeasonOn(e.bedOf(sel.id))) return null;
    return e.planting(bedRow.id) ? bedRow.id : null;
  }

  function backToBed(id) {
    App.select({ type: 'bed', id });
    if (!bedRow) return;
    const row = [...document.querySelectorAll('.bed-planting-trigger')].find(el => el.dataset.planting === bedRow.id);
    row?.focus();
  }

  function openBedFromMap(bedId, plantingId) {
    if (on && plantingId) {
      App.select({ type: 'planting', id: plantingId });
      revealPicked();
      return;
    }
    bedRow = plantingId ? { bedId, id: plantingId } : null;
    App.select({ type: 'bed', id: bedId });
    if (plantingId) {
      const row = [...document.querySelectorAll('.bed-planting-trigger')].find(el => el.dataset.planting === plantingId);
      row?.scrollIntoView({ block: 'nearest' });
    }
    revealPicked();
  }

  const takesAdd = bed => App.state.view === 'map' && eng().isSoilBed(bed) && bed.active !== false && eng().gardenOf(bed)?.active !== false && !App.windowState() && !root.LRFMapEdit?.on();
  const canAddToBed = bed => App.state.sel?.type === 'bed' && App.state.sel.id === bed?.id && takesAdd(bed);

  function bedAddButton(bed) {
    if (!canAddToBed(bed)) return null;
    return h('button.btn.primary.small', { type: 'button', dataset: { hook: 'bed-add-open' }, onclick: () => {
      bedAdd = { bedId: bed.id, date: E.d2s(App.state.date), query: '', crop: null, part: '' };
      draw();
    } }, 'Add planting');
  }

  // Use the Library's placement rules for the entire time the crop holds the ground. This form only offers
  // full-width ground: shared rows and changes to existing plantings belong to the Map's separate sharing tool.
  function bedAddFit(bed, crop, date) {
    const e = eng(), at = E.s2d(date), type = e.crop(crop.cropId);
    if (!E.validDate(at) || at.getFullYear() !== App.planYear()) return { why: 'Choose a date in this plan’s year.' };
    if (!root.LRFSuccession.suits(e, type, bed) || !e.isSoilBed(bed) ||
      (crop.varietyId && !e.varietiesOf(crop.cropId).some(v => v.id === crop.varietyId))) return { why: 'This crop cannot be planned here.' };
    const fit = root.LRFRails.propose(e, crop, { bedId: bed.id, date: at });
    const why = fit.r && root.LRFSuccession.seasonTrouble(e, fit.p, fit.r);
    if (why) return { why: UI.plainDays(why) };
    if (fit.state === 'blocked' || fit.strip) return { why: 'No full-width ground fits on this date.' };
    return fit;
  }

  function bedAddNext(bed, crop, date) {
    const at = E.s2d(date), e = eng(), year = App.planYear(), type = e.crop(crop.cropId);
    if (!E.validDate(at) || at.getFullYear() !== year || !root.LRFSuccession.suits(e, type, bed)) return null;
    const from = E.addDays(at, 1), end = new Date(year, 11, 31);
    if (from > end) return null;
    // The first possible dates are tomorrow, a season opening and the first day after a booking.
    // Only the planting date is bounded by the plan year. The same fit check still looks through turnover,
    // including any ground held after New Year.
    const days = new Set([+from]);
    for (const open of [e.firstFieldDate(type, bed, year), e.fieldPlantingWindow(bed, year).from, e.gWindow(e.gardenOf(bed), year).open]) {
      if (open && open > from && open <= end) days.add(+open);
    }
    for (const { through } of e.holders(bed, from, end, null)) {
      if (through < end) days.add(+E.addDays(through, 1));
    }
    return [...days].sort((a, b) => a - b).map(d => new Date(d)).find(d => {
      const fit = bedAddFit(bed, crop, E.d2s(d));
      return fit.state === 'ok' && fit.r.harvestDays > 0;
    }) || null;
  }

  const bedAddKey = fit => fit?.rect ? JSON.stringify([fit.state, fit.p.date, fit.rect.a0, fit.rect.a1, fit.from, fit.through, fit.r.first, fit.r.last]) : '';

  /** Every crop the form may add, each followed by its varieties, narrowed by what is typed. Every word typed must be found in
   *  the crop's name or family, or in the variety's name with its crop's: "lettuce" keeps every lettuce crop with all its
   *  varieties, "red lettuce" the red ones. Nothing is cut off: the list scrolls (#178). */
  function bedAddChoices(query) {
    const e = eng(), words = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const has = text => words.every(w => text.includes(w)), byName = (a, b) => String(a.name).localeCompare(String(b.name));
    const found = [];
    for (const crop of e.crops().filter(c => !c.micro).sort(byName)) {
      const cropText = `${crop.name} ${crop.family || ''}`.toLowerCase(), varieties = e.varietiesOf(crop.id).slice().sort(byName);
      const cropHit = has(cropText), hits = cropHit ? varieties : varieties.filter(v => has(`${v.name} ${cropText}`.toLowerCase()));
      if (!cropHit && !hits.length) continue;
      found.push({ cropId: crop.id, name: crop.name, cropName: crop.name, count: varieties.length, hit: cropHit });
      for (const v of hits) found.push({ cropId: crop.id, varietyId: v.id, name: v.name, cropName: crop.name });
    }
    return found;
  }

  function bedAddForm(bed, draft) {
    const e = eng(), crop = draft.crop, type = crop && e.crop(crop.cropId);
    const fit = crop && bedAddFit(bed, crop, draft.date), key = bedAddKey(fit);
    const partial = fit?.state === 'partial', fits = fit?.state === 'ok' || (partial && key === draft.part);
    const next = crop && fit?.state !== 'ok' && bedAddNext(bed, crop, draft.date);
    const frost = fits && root.LRFSuccession.frostNote(e, fit.p, fit.r);
    const setDate = date => { draft.date = date; draft.part = ''; draw(); };
    const pick = choice => {
      draft.crop = { cropId: choice.cropId, ...(choice.varietyId ? { varietyId: choice.varietyId } : {}) };
      draft.query = ''; draft.part = ''; draft.at = -1; draw();
    };
    // The crop picker: every crop and variety listed at once under the box, narrowed as the grower types (#178).
    const results = h('div.bed-add-results', { id: 'bedAddList', role: 'listbox', 'aria-label': 'Crops and varieties', dataset: { hook: 'bed-add-results' } });
    let choices = [], at = -1;
    const mark = (i, scroll) => {
      at = i; draft.at = i;
      results.querySelectorAll('[role="option"]').forEach((el, n) => { el.setAttribute('aria-selected', String(n === i)); el.classList.toggle('on', n === i); });
      const el = results.querySelector(`#bedAddO${i}`);
      if (el) { input.setAttribute('aria-activedescendant', el.id); if (scroll) el.scrollIntoView({ block: 'nearest' }); }
      else input.removeAttribute('aria-activedescendant');
    };
    const renderMatches = (query, keep) => {
      choices = bedAddChoices(query);
      clear(results);
      add(results, choices.length ? choices.map((choice, i) =>
        h('button.btn.row' + (choice.varietyId ? '.bed-add-variety' : '.bed-add-crop'), { type: 'button', id: `bedAddO${i}`, role: 'option', 'aria-selected': 'false', tabIndex: -1,
          dataset: { hook: 'bed-add-choice', crop: choice.cropId, variety: choice.varietyId || '' }, onmousedown: event => event.preventDefault(), onclick: () => pick(choice) },
          root.LRFThumbs.el({ cropId: choice.cropId, varietyId: choice.varietyId, color: e.cropColor(e.crop(choice.cropId)), label: choice.name, size: choice.varietyId ? 24 : 32 }),
          h('span', h('span.row-name', choice.name), choice.varietyId ? null : h('span.row-detail', `Any variety${choice.count ? ` · ${num(choice.count)} ${choice.count === 1 ? 'variety' : 'varieties'}` : ''}`))))
        : h('p.card-note', 'No crop or variety matches.'));
      // What was typed is lit first: the crop row only when the crop itself matched, else the first variety that did (#179).
      const first = choices.findIndex(c => c.varietyId || c.hit);
      if (keep && draft.at >= 0 && draft.at < choices.length) { mark(draft.at, false); requestAnimationFrame(() => results.querySelector('.on')?.scrollIntoView({ block: 'nearest' })); }
      else { mark(query.trim() && choices.length ? first : -1, false); results.scrollTop = 0; }
    };
    const input = h('input', { type: 'text', id: 'bedAddCrop', autocomplete: 'off', spellcheck: false, value: draft.query, placeholder: 'Type to narrow, or pick below',
      role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'bedAddList', 'aria-autocomplete': 'list',
      dataset: { hook: 'bed-add-query' }, oninput: event => { draft.query = event.target.value; renderMatches(draft.query); },
      onkeydown: event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          if (choices.length) mark(event.key === 'ArrowDown' ? Math.min(choices.length - 1, at + 1) : Math.max(0, at - 1), true);
        } else if (event.key === 'Enter') {
          event.preventDefault();
          if (choices[at]) pick(choices[at]);
        } else if (event.key === 'Escape' && draft.query) {
          event.preventDefault(); event.stopPropagation();
          draft.query = ''; input.value = ''; renderMatches('');
        }
      } });
    if (!crop) renderMatches(draft.query, true);   // a redraw (a sync, a date, the window) keeps the row lit
    const date = UI.dateTyped(h('input', { type: 'date', id: 'bedAddDate', value: draft.date, min: `${App.planYear()}-01-01`, max: `${App.planYear()}-12-31`, dataset: { hook: 'bed-add-date' } }), setDate);
    const commit = () => {
      const current = eng().bedOf(draft.bedId);
      if (!fits || bedAdd !== draft || draft.crop !== crop || !canAddToBed(current)) return;
      const fresh = bedAddFit(current, crop, draft.date);
      if (bedAddKey(fresh) !== key) { draft.part = ''; draw(); App.refuse('The fit changed. Check it again before adding.'); return; }
      const p = { ...fresh.p, id: App.uid() };
      if (!App.addPlantings([p], `Add ${App.cropLabel(p)}`, { page: true })) return;
      bedAdd = null;
      UI.toast(`${App.cropLabel(p)} added · ${day(fresh.r.field)} · ${fresh.state === 'ok' ? 'Full bed' : UI.feet(fresh.r.physicalLength)}`, { label: 'Undo', run: App.undo });
    };
    return h('section.bed-add', { dataset: { hook: 'bed-add-form' }, 'aria-labelledby': 'bedAddTitle' },
      h('h3', { id: 'bedAddTitle' }, 'Add planting'),
      h('label.card-box', h('span', type ? (fit.r?.c.method || type.method) === 'TP' ? 'Transplant date' : 'Sowing date' : 'Planting date'), date),
      crop ? h('div.card-box', h('span', 'Crop or variety'), h('div.bed-add-chosen',
        h('b', e.variety(crop.varietyId) ? `${e.variety(crop.varietyId).name} · ${type?.name || ''}` : type?.name || 'Crop'),
        h('button.btn.quiet.small', { type: 'button', 'aria-label': 'Clear crop or variety', onclick: () => { draft.crop = null; draft.part = ''; draw(); document.getElementById('bedAddCrop')?.focus(); } }, '×')))
        : h('label.card-box', h('span', 'Crop or variety'), input),
      !crop ? results : null,
      crop ? h('div.bed-add-fit', { role: 'status', dataset: { hook: 'bed-add-fit', state: fits ? 'fits' : 'held' } },
        h('div.bed-add-line', h('b', fits ? 'Fits in this bed' : partial ? 'Full bed is booked' : fit.why),
          fits ? h('span', partial ? UI.feet(fit.r.physicalLength) : 'Full bed') : null),
        fits ? h('div.bed-add-length', { 'aria-hidden': 'true' }, h('i', { style: {
          left: `${100 * fit.rect.a0 / fit.r.cap}%`, width: `${100 * (fit.rect.a1 - fit.rect.a0) / fit.r.cap}%`
        } })) : null,
        fits ? h('div.bed-add-line', h('span', 'Estimated harvest'), h('b', fit.r.harvestDays > 0 ? span(fit.r.first, fit.r.last) : 'None')) : null,
        frost ? h('p.card-note', UI.plainDays(frost)) : null) : null,
      partial && !fits ? h('button.btn.small', { type: 'button', dataset: { hook: 'bed-add-part' }, onclick: () => { draft.part = key; draw(); } }, `Use ${UI.feet(fit.r.physicalLength)} on this date`) : null,
      next ? h('button.btn.small', { type: 'button', dataset: { hook: 'bed-add-next', date: E.d2s(next) }, onclick: () => setDate(E.d2s(next)) }, `Full bed on ${day(next)}`) : null,
      h('div.bed-add-actions', h('button.btn.quiet.small', { type: 'button', dataset: { hook: 'bed-add-cancel' }, onclick: () => { bedAdd = null; draw(); } }, 'Cancel'),
        h('button.btn.primary.small', { type: 'button', disabled: !fits, dataset: { hook: 'bed-add-save' }, onclick: commit }, 'Add planting')));
  }

  /** A bed free on the map's day and booked later: one press takes the map to that day, with the bed still picked (#252). */
  function nextChange(e, bed, status, date) {
    if (status.crops.length || e.isRack(bed) || e.isCt(bed)) return null;
    const next = e.nextPlanting(bed.id, date);
    if (!next) return null;
    const go = () => {
      const was = App.state.date;
      App.setDate(next.field);
      UI.toast(`The date is now ${day(App.state.date)} (was ${day(was)})`, { label: 'Undo', run: () => App.setDate(was) });
    };
    return h('button.btn.quiet.small.card-next', { type: 'button', dataset: { hook: 'card-next-change', date: E.d2s(next.field) }, onclick: go }, `Next: ${next.c.name} on ${day(next.field)} →`);
  }
  function bedCard(bed) {
    const e = eng(), date = App.state.date, status = e.bedStatus(bed, date), g = e.gardenOf(bed) || {}, unit = e.capUnit(bed), soil = e.isSoilBed(bed), pool = e.isPool(bed);
    const all = e.plantingsIn(bed.id).map(p => ({ p, r: e.calc(p) })).filter(x => x.r).sort((x, y) => x.r.field - y.r.field);
    const kind = { bed: 'Bed', tower: 'Tower', bench: 'Bench', containers: 'Containers' }[e.spaceKind(bed)] || 'Bed';
    const size = soil ? `${num(bed.w, 2)} × ${num(bed.l, 2)} ft · ${num(bed.w * bed.l)} sq ft` : `${num(status.cap)} ${unit}`;
    if (bedAdd?.bedId === bed.id && canAddToBed(bed)) return [
      head(`${kind} ${bed.bed}`, `${g.name || 'Garden'} · ${size}`, null, () => bedMenu(bed)), bedAddForm(bed, bedAdd)];
    if (bedSeasonOn(bed)) return [
      head(`${kind} ${bed.bed}`, `${g.name || 'Garden'} · ${size}`, null, () => bedMenu(bed)),
      bedAddButton(bed),
      settlePart(bed.id),
      root.LRFMapLens ? root.LRFMapLens.bedLine(bed) : null,   // the figure the map's colour stands for, in a lens other than Crop
      soil ? root.LRFPanels.bedLinesBox(e, bed, date, LINES_BOX) : null,   // H0: the lines of the planting in the ground on the map's day
      bedSeason(bed, all, status, `${plural(all.length, 'planting')} · ${status.crops.length ? `${num(status.used, 1)} of ${num(status.cap, 1)} ${unit} planted ${day(date)}` : status.resting ? `turning over ${day(date)}` : `free ${day(date)}`}`),
      nextChange(e, bed, status, date)];
    const S = root.LRFSuccession, openings = soil && S && all.length ? S.openings(e, { bedId: bed.id }) : [];
    const editable = root.LRFMapEdit && (soil || !pool), use = root.LRFForecast.useOfBed(e, bed);
    const sale = h('input', { type: 'checkbox', checked: !use.personal, dataset: { hook: 'card-sale' }, onchange: ev => { if (!App.setUse('bed', [bed.id], ev.target.checked ? 'commercial' : 'personal')) draw(); } });
    const now = status.crops.length ? `${num(status.used, 1)} of ${num(status.cap, 1)} ${unit} planted on ${day(date)}` : status.resting ? `turning over on ${day(date)}` : `free on ${day(date)}`;
    const inGround = x => e.occupancyFrom(x.p, x.r) <= date && date <= x.r.last;   // growing or being picked on the map's date
    const rowOf = x => {
      const f = e.footprint(x.p, x.r), here = inGround(x), part = x.r.partial ? ` · ${f ? `${num(f.a0, 1)}–${num(Math.min(f.a1, x.r.cap), 1)} ft` : `${num(x.r.len, 1)} ${unit}`}` : '';
      const outInfo = comesOutInfo(e, x.p, x.r);
      const findCrop = outInfo && canFindCrop(e, bed, outInfo.rem);
      const btn = h('button.row.card-item' + (here ? '.now' : ''), { type: 'button', dataset: { hook: 'card-planting', planting: x.p.id }, onclick: () => App.select({ type: 'planting', id: x.p.id }) },
        root.LRFThumbs.el({ varietyId: x.p.varietyId, cropId: x.p.cropId, color: e.cropColor(x.r.c), label: x.r.c.vname || x.r.c.name, size: 40 }),
        h('span.card-item-copy',
          h('span.row-name', x.r.c.vname ? `${x.r.c.vname} · ${x.r.c.name}` : x.r.c.name),
          h('span.row-detail', `${day(x.r.field)} · pick ${pickedSaid(x.p, x.r)}${part}`),
          outInfo ? h('span.bed-planting-out', { dataset: { hook: 'bed-planting-out' } }, outInfo.text) : null),
        h('span.row-word', here ? 'In now' : ''));
      return findCrop ? h('div.card-item-wrap', btn, h('div.card-item-find', findCropButton(bed, outInfo.rem))) : btn;
    };
    const openRow = o => {
      const n = S.fits(e, o).length, next = o.after ? `, after the ${nameOf(o.after)}` : o.before ? `, before the ${nameOf(o.before)}` : '';
      return h('button.card-open', { type: 'button', dataset: { hook: 'card-opening', opening: o.id }, title: 'See what fits', onclick: () => App.select({ type: 'opening', id: o.id, bedId: bed.id }) },
        h('b', `Open ${plural(o.days, 'day')}${next}`), h('small', `${span(o.from, o.to)}${o.whole ? '' : ` · ${num(o.length, 1)} ft`}${n ? ` · ${plural(n, 'crop')} fit` : ''}`));
    };
    // as the bed's panel said it ("Bed details…" no longer in "⋯"): its garden's kind, where the bed's season does not stand (a phone, a tower, a bench)
    const gkind = (e.lib.gardenTypeLabels || {})[g.type] || g.type || '';
    return [
      head(`${kind} ${bed.bed}`, `${g.name || 'Garden'}${gkind ? ` (${String(gkind).toLowerCase()})` : ''} · ${size}`, null, () => bedMenu(bed)),
      bedAddButton(bed),
      settlePart(bed.id),
      root.LRFMapLens ? root.LRFMapLens.bedLine(bed) : null,   // the figure the map's colour stands for, in a lens other than Crop
      soil ? root.LRFPanels.bedLinesBox(e, bed, date, LINES_BOX) : null,   // H0: the lines of the planting in the ground on the map's day
      editable || !e.isRack(bed) ? h('div.card-acts',
        editable ? h('button.btn.small', { type: 'button', dataset: { hook: 'card-layout' }, onclick: () => root.LRFMapEdit.open({ bedId: bed.id }) }, 'Edit layout') : null,
        !root.LRFSuccessions?.canStartHere(e, bed) ? null : h('button.btn.small', { type: 'button', dataset: { hook: 'card-succession' }, onclick: () => App.openAhead({ mode: 'succession', bedId: bed.id, from: E.d2s(App.state.date) }) }, 'Plan a succession here')) : null,
      soil ? bedYear(bed, all, openings) : null,
      h('p.card-sums', { dataset: { hook: 'card-sums' } }, `${plural(all.length, 'planting')} this season · ${now}`),
      nextChange(e, bed, status, date),
      editable ? h('label.card-tick', sale, h('span', 'Grown for sale'), use.by === 'garden' ? h('small', `As all of ${g.name || 'its garden'}`) : null) : null,
      all.length ? h('div.card-list', all.map(rowOf)) : h('p.card-note', 'Nothing planned here yet. Drag a crop onto this bed.'),
      openings.length ? h('div.card-list.card-opens', openings.map(openRow)) : null];
  }
  function bedMenu(bed) {
    const e = eng(), editable = root.LRFMapEdit && (e.isSoilBed(bed) || !e.isPool(bed));
    return {
      title: App.bedLabel(bed), sub: '',
      items: [
        ['open', 'Open', () => App.select({ type: 'bed', id: bed.id })],
        editable ? ['layout', 'Edit layout…', () => root.LRFMapEdit.open({ bedId: bed.id, returnToBed: bedSeasonOn(bed) })] : null,
        !root.LRFSuccessions?.canStartHere(e, bed) ? null : ['succession', 'Plan a succession here…', () => App.openAhead({ mode: 'succession', bedId: bed.id, from: E.d2s(App.state.date) })],
        // what the bed's panel offered beside the card's own parts
        e.gardenOf(bed) && App.state.plan.lrfNext?.waterFeed && root.LRFWaterView && root.LRFWaterView.on() ? ['water', 'Water and feed history…', () => root.LRFWaterView.gardenCard(bed.gardenId)] : null]
    };
  }

  /** "Planting details": every row of the planting's card opened in place. It opens them; it never closes them (a row's own head does). */
  function openFull() {
    for (const n of ROWS) opened.add(n);
    closePops(); draw();
    const first = card && card.querySelector('.card-row');
    if (first) first.scrollIntoView({ block: 'nearest' });
  }

  // ── what to settle, walked on the bed's own card (DESIGN.md, rule 4: a flag stands where it is mended) ──
  // The list is the side panel's own (LRFPanels.settleItems): the same sentence, the same mends and the same steps, with Undo.
  function settleList() { return root.LRFPanels.settleItems(App.seenEngine()); }
  /** The part under a bed's head (or a planting's) while its bed has something to settle: "To settle 1 of N", the sentence, the mends, ‹ ›. */
  function settleFor(bedId) {
    const items = settleList(), at = walking && items[walkAt] && items[walkAt].beds.includes(bedId) ? walkAt : items.findIndex(x => x.beds.includes(bedId));
    return at < 0 ? null : { items, at };
  }
  function settlePart(bedId) {
    const found = settleFor(bedId);
    if (!found) return null;
    const { items, at } = found, x = items[at];
    return h('section.card-settle', { dataset: { hook: 'card-settle' } },
      h('div.card-settle-head', h('b', { dataset: { hook: 'card-settle-count' } }, `To settle ${num(at + 1)} of ${num(items.length)}`),
        h('button.icon-btn', { type: 'button', 'aria-label': 'The one before', title: 'The one before', disabled: at === 0, dataset: { hook: 'card-settle-prev' }, onclick: () => walk(at - 1) }, '‹'),
        h('button.icon-btn', { type: 'button', 'aria-label': 'The next', title: 'The next', disabled: at >= items.length - 1, dataset: { hook: 'card-settle-next' }, onclick: () => walk(at + 1) }, '›')),
      h('p', { dataset: { hook: 'card-settle-says' } }, x.says),
      h('div.card-settle-mends', x.mends.map(m => h('button.fix-btn', { type: 'button', dataset: { hook: 'card-settle-mend' }, onclick: () => mend(at, m) }, h('b', m.label), m.detail ? h('small', m.detail) : null))));
  }
  /** Go to the thing to settle at `at`: the day the list shows it on, and the card of its planting, else of its bed. While walked, the map rings every bed with something to settle. */
  function walk(at) {
    const items = settleList();
    if (!items.length) { endWalk(); return; }
    walkAt = Math.max(0, Math.min(at, items.length - 1));
    const x = items[walkAt], was = walking;
    walking = true;
    // the date to give back when the walk ends: the one it found, or the last he set himself while it was walked (never the walk's own)
    if (!was) { ringsOf = null; walkDate = { give: E.d2s(App.state.date) }; if (root.LRFMap) root.LRFMap.repaint(); }
    if (E.validDate(x.date)) { walkMoving = true; try { App.setDate(x.date); } finally { walkMoving = false; } }
    App.select(x.planting && eng().planting(x.planting) ? { type: 'planting', id: x.planting } : { type: 'bed', id: x.beds[0] });
    // the answer to a mend goes with the card to what is next: said in the press that picks it, it goes with the pick (the 'sel' handler)
    revealPicked();
  }
  function endWalk() {
    if (!walking) return;
    walking = false; ringsOf = null;
    const back = walkDate; walkDate = null;
    // the date the walk found, or the last he chose himself while it was walked, is given back however the walk ends
    if (back && back.give && E.d2s(App.state.date) !== back.give) App.setDate(E.s2d(back.give));
    if (root.LRFMap) root.LRFMap.repaint();
  }
  /** Edit layout opened or closed (js/mapedit.js asks): closed while what to settle is walked, the walk goes on at what is next. */
  function layoutChanged() {
    const was = layoutOn;
    layoutOn = !!(root.LRFMapEdit && root.LRFMapEdit.on());
    // his own change of view wins: closed by going where the card does not stand, the walk ends there
    if (was && !layoutOn && walking) { if (settleList().length && inView()) walk(walkAt); else { draw(); endWalk(); } return; }
    draw();
  }
  /** A mend pressed: the list's own step, answered once on the card with Undo, and the card moves on to what is next. */
  let mendBed = null;   // the bed of the thing being mended, named in its answer
  function mend(at, m) {
    mendBed = (settleList()[at] || {}).bed || null;
    const before = App.lastChange();
    m.run();
    if (m.opens) { layoutOn = !!(root.LRFMapEdit && root.LRFMapEdit.on()); return; }   // it opens Edit layout with the beds picked: nothing changes until the length is set there; closed, the walk goes on (layoutChanged)
    const last = App.lastChange();
    if (!last || last === before || last.kind !== 'saved') return;
    const done = mendBed;
    const boundStep = said && said.step;
    const keep = said && { ...said, text: `${App.bedLabel(done)}: ${said.text}`, actions: [{ label: 'Undo', run: () => { if (App.undo({ forStep: boundStep })) walk(at); } }] };
    if (keep) { said = keep; draw(); }
    const items = settleList();
    if (!items.length) { endWalk(); return; }
    walk(at < items.length ? at : 0);   // a mend on a bed picked on the map starts the walk here, with the date it found
  }
  /** Whether a bed is ringed on the map: while what to settle is walked, every bed with something to settle. */
  function ringed(bedId) {
    if (!walking || !on) return false;
    const e = eng();
    if (!ringsOf || ringsOf.engine !== e) ringsOf = { engine: e, beds: new Set(settleList().flatMap(x => x.beds)) };
    return ringsOf.beds.has(bedId);
  }

  // ── the plan's figure, in the map's own key (#130, scope 4): the spaces planted on the planning date, or the season's plantings ──
  function keyFigure(season) {
    const bar = document.getElementById('mapBar'), title = bar && bar.querySelector('.bar-title');
    if (!title) return;
    // with the tick on, the figure stands under the key's title, so it takes as little of the key's width as the title itself (the
    // groups of the key keep their room beside the docked card); off, the title stands alone, as on main
    let head = title.parentElement.classList.contains('bar-head') ? title.parentElement : null, fig = bar.querySelector('.bar-fig');
    if (!fig) fig = h('span.bar-fig', { dataset: { hook: 'map-key-figure' }, hidden: true });
    fig.hidden = !on;
    if (!on) { if (head) { head.before(title); head.remove(); } fig.remove(); return; }
    if (!head) { head = h('span.bar-head'); title.before(head); }
    if (title.parentElement !== head || fig.parentElement !== head) head.append(title, fig);
    const e = eng(), spaces = App.state.plan.beds.filter(b => b.active !== false && !e.isPool(b) && App.shows(e).bed(b));
    fig.textContent = season ? plural(App.state.plan.plantings.length, 'planting')
      : `${num(spaces.filter(b => e.cropsAt(b.id, App.state.date).length).length)} of ${plural(spaces.length, 'space')}`;
    fig.title = season ? 'The plantings of the season' : `Growing spaces with something in the ground on ${day(App.state.date)}, of all of them`;
  }

  // ── an opening, a planting waiting for a bed, a live tray batch: drawn by their own panel's code, in the card's head and parts ──
  function hostedCard(render, more) {
    const body = h('div.card-hosted', { dataset: { hook: 'card-hosted' } });
    if (render(body) === false) return null;
    const hd = body.querySelector('header.insp-head');
    if (!hd) return [head('', '', null, more), body];
    const title = hd.querySelector('h2'), eyebrow = hd.querySelector('.eyebrow'), thumb = hd.querySelector('.thumb'), links = [...hd.querySelectorAll(':scope > .link')];
    if (thumb) { thumb.classList.remove('head'); thumb.style.setProperty('--thumb', '40px'); }
    const back = links.filter(l => l.classList.contains('insp-back')), other = links.filter(l => !back.includes(l));
    const top = head(title ? title.textContent : '', [eyebrow ? eyebrow.textContent : '', ...other.flatMap(l => [' · ', l])], thumb, more);
    top.prepend(...back);   // the way back first in its head, as its panel has it (L2)
    if (title && title.id) top.querySelector('h2').id = title.id;
    hd.remove();
    return [top, body];
  }
  function openingCard(bed) {
    const sel = App.state.sel;
    return hostedCard(host => root.LRFAhead.opening(host, sel, draw), () => ({ title: App.bedLabel(bed), sub: 'Opening', items: [
      ['bed', 'Back to the bed', () => (sel.fromBedSeason ? backToBed(bed.id) : App.select({ type: 'bed', id: bed.id }))],
      !root.LRFSuccessions?.canStartHere(eng(), bed) ? null : ['succession', 'Plan a succession here…', () => App.openAhead({ mode: 'succession', bedId: bed.id, from: E.d2s(App.state.date) })]] }));
  }
  function waitingCard() {
    const sel = App.state.sel, w = App.waitingOne(sel.id);
    return hostedCard(host => root.LRFSeries.waitingPanel(host, sel, draw), () => ({ title: App.cropLabel(w), sub: 'No bed yet', items: [['remove', 'Remove', () => App.removeWaiting([w.id]), null, 'bad']] }));
  }
  function trayCard(p, r) {
    return hostedCard(host => {
      root.LRFPanels.renderTrayBatch(host, p, r, draw);
      // its sowing on the one calendar, as a planting's Work has it: the panel's box with a date box gives way to the card's
      const box = host.querySelector('[data-sowing]'), part = box && sowPart(p);
      if (box && part) { const h3 = box.previousElementSibling; if (h3 && h3.tagName === 'H3') h3.remove(); box.replaceWith(part); }
    }, () => ({ title: App.cropLabel(p), sub: 'Live tray batch', items: [['trays', 'Open Live trays, in Nursery', () => root.LRFTraysView.open('live')]] }));
  }
  function lostCard(p) {
    return [head(App.cropLabel(p) || 'A planting', 'It cannot be worked out', null, () => ({ title: App.cropLabel(p), sub: '', items: [['remove', 'Remove planting', () => App.removePlantings([p.id]), null, 'bad']] })),
      h('p.card-note', 'This planting cannot be calculated. Its saved data is kept.'),
      h('div.card-foot', h('button.btn.small', { type: 'button', onclick: () => App.removePlantings([p.id]) }, 'Remove planting'))];
  }
  /** Edit layout's own panel, in the card while a space is picked, a new garden is drawn or a distance measured; back in its place
   *  in the side panel (unseen while the tick is on) otherwise, where Edit layout keeps it with the tick off. */
  const layoutPanel = () => document.getElementById('layoutPanel');
  function homeLayout(kind) {
    const panel = layoutPanel(), side = document.querySelector('.inspector');
    if (panel && side && kind !== 'layout' && panel.parentElement !== side) side.append(panel);
  }

  // ── drawing the card ──
  function place() {
    if (!card) return;
    const stage = card.parentElement, view = document.getElementById(App.state.view === 'map' ? 'mapView' : 'timelineView');
    const tools = view && view.querySelector(App.state.view === 'map' ? '.map-tools' : '.tl-tools');
    if (!stage || !view) return;
    if (docked()) {
      card.style.top = '';
      card.style.maxHeight = '';
      placeSaid();
      return;
    }   // docked beside the Timeline: the style sheet places it
    // floating: under the view's tools, and on the Map above its key, so nothing of either is under it
    const s = stage.getBoundingClientRect(), v = view.getBoundingClientRect(), t = tools ? tools.getBoundingClientRect() : v;
    // what stands at the map's foot: its key, or while the layout is edited the bar with Done (the key is hidden then)
    const feet = App.state.view === 'map' ? ['mapBar', 'lePill'].map(id => document.getElementById(id)).filter(el => el && !el.hidden).map(el => el.getBoundingClientRect()).filter(r => r.height) : [];
    const top = Math.round(Math.max(v.top, t.bottom) - s.top + 8);
    const foot = fullHeight() ? root.innerHeight - 8 : feet.length ? Math.min(...feet.map(r => r.top)) - 8 : v.bottom - 12;
    card.style.top = top + 'px';
    card.style.maxHeight = Math.max(160, Math.round(foot - s.top - top)) + 'px';
    placeSaid();
  }
  /** What the card is made of for what it holds: null where there is nothing to show (an opening or a waiting planting gone). */
  /** What the crop card (js/cropcard.js) asks of its host: the card's menus, calendar, walk and steps. */
  const host = {
    draw: () => draw(), dots, cross, openCalendar, pickDay, plantingMenu, bedMenu, workBody, toCropData, spaceSelect, settleFor, walk, mend, openBedFromMap,
    openings: bed => openingsFor(eng(), bed),
    canAdd: takesAdd,
    /** Today's form, on its own card. */
    startAdd: bed => {
      App.select({ type: 'bed', id: bed.id });
      bedAdd = { bedId: bed.id, date: E.d2s(App.state.date), query: '', crop: null, part: '' };
      draw();
    },
    toSeeds: variety => {
      App.setView('seeds');
      if (variety) root.LRFSeeds.openVariety(variety);
    },
    justPlanted: () => !!said && said.key === keyOf(App.state.sel) && Date.now() - said.at < SAID_FOR && /^Plant /.test((App.lastChange() || {}).label || ''),
  };
  function partsOf(what) {
    const adding = what.kind === 'bed' && bedAdd && bedAdd.bedId === what.bed.id;
    const crop = !adding && ['planting', 'bed', 'opening'].includes(what.kind) && root.LRFCropCard.parts(what, host);
    if (crop) return crop;
    if (what.kind === 'planting') return plantingCard(what.p, what.r);
    if (what.kind === 'bed') return bedCard(what.bed);
    if (what.kind === 'opening') return openingCard(what.bed) || bedCard(what.bed);   // an opening that has gone gives way to its bed
    if (what.kind === 'waiting') return waitingCard();
    if (what.kind === 'tray') return trayCard(what.p, what.r);
    if (what.kind === 'lost') return lostCard(what.p);
    return null;
  }
  function draw() {
    const standingNow = sync(), Edit = root.LRFMapEdit, layout = standingNow && Edit && Edit.on();
    const what = !standingNow ? null : layout ? (Edit.boxes() ? { kind: 'layout' } : null) : held();
    if (bedAdd && (what?.kind !== 'bed' || what.bed.id !== bedAdd.bedId || !canAddToBed(what.bed))) bedAdd = null;
    homeLayout(what && what.kind);
    if (layout) { if (!what) { if (card) { leave(card); card = null; } hideSaid(); shown = ''; closeCardPops(); return; } }
    if (what && what.kind === 'layout') {
      // Edit layout's own panel, moved into the card once and left there while it changes, so the box being typed in keeps the keyboard
      const stage = document.querySelector('.stage'), panel = layoutPanel();
      if (!card) card = freshCard(stage);
      card.dataset.kind = 'layout';
      if (card.firstChild !== panel || card.childNodes.length !== 1) { clear(card); card.append(panel); }
      hideSaid();
      place(); shown = 'layout';
      return;
    }
    const parts = what ? partsOf(what) : null;
    if (!parts) { if (card) { leave(card); card = null; } hideSaid(); shown = ''; closeCardPops(); return; }
    const stage = document.querySelector('.stage');
    if (!card) card = freshCard(stage);
    const controls = () => [...card.querySelectorAll('button, input, select')];
    const keep = card.scrollTop, focus = document.activeElement && card.contains(document.activeElement) ? controls().indexOf(document.activeElement) : -1;
    const restore = keepBedFocus(card);
    clear(card);
    card.dataset.kind = what.kind;
    add(card, parts);
    place();
    // over the map, a space just picked, a bench or a tower as much as a bed, is moved clear of the card as the card first comes or
    // turns to it, and as the Map is come back to with the card open (Codex on #85); a bed picked on the map asks the same itself
    // (openBedFromMap). The map moves only when the card would hide the space (js/map.js, reveal)
    const key = App.state.view + ' ' + keyOf(App.state.sel);
    if (key !== shown) revealPicked();
    card.scrollTop = key === shown ? keep : 0;   // another pick opens at its head
    shown = key;
    fillSaid();
    if (restore) restore(card);
    else if (focus >= 0) { const again = controls()[focus]; if (again) again.focus({ preventScroll: true }); }   // the box that was in use keeps the keyboard
  }
  /** The space picked, or the space of the planting picked, moved clear of the card in the next frame, once however often it is
   *  asked in this one: a window made larger or smaller, a pick the card comes for, a bed opened from the map (Codex on #85). */
  function revealPicked() {
    if (revealing) return;
    revealing = requestAnimationFrame(() => {
      revealing = 0;
      const sel = App.state.sel, p = sel && sel.type === 'planting' ? eng().planting(sel.id) : null, id = sel && sel.type === 'bed' ? sel.id : p && p.bedId;
      if (id && card && App.state.view === 'map') root.LRFMap.revealBed(id, p && p.id);
    });
  }

  /** The card, made when something is picked. One still on its way out is taken back instead, so a pick made while the last one
   *  leaves never puts two cards in the page. */
  // the card grown where it stands (a section opened, a bed's row opened, the window's height): a pick it now covers is moved clear,
  // as a new pick is (Codex on #146, 6f8c670: a space left below a short card was covered once the card grew)
  // The first report of a new card's size is not a change: the pick it comes for is kept clear when it comes, so only a later change asks again.
  const sizes = new WeakMap();
  const grown = root.ResizeObserver ? new ResizeObserver(list => {
    for (const x of list) {
      const was = sizes.get(x.target), now = Math.round(x.contentRect.height); sizes.set(x.target, now);
      if (x.target === card && !card.classList.contains('leaving')) placeSaid();
      if (was !== undefined && Math.abs(now - was) > 1 && x.target === card && !card.classList.contains('leaving') && !docked()) revealPicked();
    }
  }) : null;
  function freshCard(stage) {
    const old = stage.querySelector(':scope > .lrf-card.leaving');
    if (old) {
      clearTimeout(old.lrfGone); old.removeEventListener('animationend', old.lrfEnd);
      old.classList.remove('leaving'); old.inert = false; old.dataset.hook = 'card';
      return old;
    }
    const made = watchActs(h('aside.card.float.lrf-card', { role: 'dialog', 'aria-label': 'Details', dataset: { hook: 'card' } }));
    stage.append(made);
    if (grown) grown.observe(made);
    return made;
  }
  /** The card goes as it came: the same short slide, then out of the page. On its way it is inert and has no hook, so no press,
   *  key or check reaches it. With reduced motion it goes at once. */
  function leave(el) {
    hideSaid();
    const drop = () => {
      clearTimeout(el.lrfGone);
      if (el.lrfEnd) el.removeEventListener('animationend', el.lrfEnd);
      if (grown) grown.unobserve(el);
      el.remove();
    };
    if (root.matchMedia('(prefers-reduced-motion: reduce)').matches) { drop(); return; }
    el.inert = true; el.classList.add('leaving'); delete el.dataset.hook;
    el.lrfEnd = e => { if (e.target === el) drop(); };
    el.addEventListener('animationend', el.lrfEnd);
    el.lrfGone = setTimeout(drop, 400);   // a page in the background runs no animation: it goes all the same
  }

  // ── the menu: the card's "⋯", and a right-click on a bed or a planting ──
  function closePops() {
    if (menu) { menu.remove(); menu = null; }
    if (cal) { cal.remove(); cal = null; }
    hideHint();
  }
  /** With no card to show: the pops of a card go with it, and the calendar opened from the map's date (`#dateOpen`, which stands on no
   *  card) stays; any other calendar, a side panel's planting date among them, goes, for its anchor is drawn again and its day is stale
   *  (the card is drawn again, with nothing to show, on any change of the plan: a backup's save closed it under the grower's hand). */
  function closeCardPops() {
    const own = cal && cal.lrfAnchor && cal.lrfAnchor.id === 'dateOpen' && cal.lrfAnchor.isConnected;
    if (!own) { closePops(); return; }
    if (menu) { menu.remove(); menu = null; }
    hideHint();
  }
  function popAt(el, x, y) {
    if (!el.isConnected) document.body.append(el);
    const w = el.offsetWidth, hgt = el.offsetHeight;
    el.style.left = Math.round(Math.max(8, Math.min(x, root.innerWidth - w - 8))) + 'px';
    el.style.top = Math.round(Math.max(8, Math.min(y, root.innerHeight - hgt - 8))) + 'px';
  }
  function openMenu(spec, anchor, at) {
    const again = menu && anchor && menu.lrfAnchor === anchor;
    closePops();
    if (again) return;
    menu = watchActs(h('div.card-menu', { role: 'menu', dataset: { hook: 'card-menu' } },
      h('div.card-menu-head', h('b', spec.title), spec.sub ? h('small', spec.sub) : null),
      spec.items.map(item => item ? h('button.card-menu-item' + (item[4] === 'bad' ? '.bad' : ''), { type: 'button', role: 'menuitem', dataset: { hook: 'card-menu-item', act: item[0] }, onclick: () => { closePops(); item[2](); } },
        h('span', item[1]), item[3] ? h('kbd', item[3]) : null) : h('hr'))));
    menu.lrfAnchor = anchor || null;
    if (at) popAt(menu, at.x + 4, at.y + 4);
    else { const r = anchor.getBoundingClientRect(); popAt(menu, r.right - 236, r.bottom + 4); }
    const first = menu.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }
  function onContext(e) {
    if (!on || !inView()) return;
    const t = e.target;
    if (!t || !t.closest) return;
    const bar = t.closest('#tlBody .tl-bar[data-planting]'), fill = t.closest('#mapBeds [data-planting]'), bedEl = t.closest('#map [data-bed]'), row = t.closest('#tlBody .tl-row[data-bed]');
    const pid = (bar && bar.dataset.planting) || (fill && fill.dataset.planting), bedId = !pid && ((bedEl && bedEl.dataset.bed) || (row && !t.closest('.tl-bar') && row.dataset.bed));
    const p = pid ? eng().planting(pid) : null, bed = bedId ? eng().bedOf(bedId) : null;
    if (!p && !bed) return;
    e.preventDefault();
    App.select(p ? { type: 'planting', id: p.id } : { type: 'bed', id: bed.id });
    openMenu(p ? plantingMenu(p) : bedMenu(bed), null, { x: e.clientX, y: e.clientY });
  }
  function onKey(e) {
    if (e.key === 'Escape' && (menu || cal)) { e.stopPropagation(); if (cal) dismissCalendar(); else closePops(); return; }
    if (!menu) return;
    const items = [...menu.querySelectorAll('button')], i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = items.length; items[((i < 0 ? (e.key === 'ArrowDown' ? -1 : 0) : i) + (e.key === 'ArrowDown' ? 1 : n - 1)) % n].focus(); }
  }
  function onAway(e) {
    if (menu && !menu.contains(e.target) && !(menu.lrfAnchor && menu.lrfAnchor.contains(e.target))) { menu.remove(); menu = null; }
    if (cal && !cal.contains(e.target) && !(cal.lrfAnchor && cal.lrfAnchor.contains(e.target))) { cal.remove(); cal = null; }
  }

  // ── one calendar for a date: it says what a day would move before the day is picked ──
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const WD = d => `${UI.DAYS[d.getDay()]} ${day(d)}`;
  function moves(p, value) {
    const e = eng(), a = e.calc(p), q = { ...p, date: value };
    if (q.sowOn && !q.liveTray && value !== p.date) delete q.sowOn;   // as App.commit holds it: a sowing day set by hand belongs to the date it was set against (Codex on #66)
    const b = e.calc(q);
    if (!a || !b) return null;
    const free = (x, r) => { const t = e.occupancyThrough(x, r); return t === Infinity ? null : E.addDays(t, 1); };
    const by = E.dayDiff(E.s2d(value), E.s2d(p.date)), blockers = e.conflicts(q, b);
    const clash = blockers.filter(o => !o.rest && o.p && o.p.id !== p.id);
    return { by, a, b, freeA: free(p, a), freeB: free(q, b), clash, rest: blockers.find(o => o.rest), warns: e.dateWarnings(q, b) };
  }
  function dismissCalendar() {
    const anchor = cal?.lrfAnchor;
    closePops();
    if (anchor?.isConnected) anchor.focus({ preventScroll: true });
  }
  function openCalendar(p, anchor) {
    const r = eng().calc(p);
    const tell = value => {
      const m = moves(p, value);
      if (!m) return [h('span', 'That day cannot be worked out.')];
      const mv = (k, u, v) => h('span', `${k} ${day(u)} → `, h('b', v ? day(v) : 'stays'));
      return [h('p', h('b', WD(E.s2d(value))), ` · ${m.by === 0 ? 'the day it is on' : `${plural(Math.abs(m.by), 'day')} ${m.by > 0 ? 'later' : 'earlier'}`}`),
        m.a.sow && m.a.sow < m.a.field ? h('p', mv('sow', m.a.sow, m.b.sow)) : null,
        h('p', mv('first pick', m.a.first, m.b.first)),
        h('p', mv('ground free', m.freeA, m.freeB)),
        m.clash.length ? h('p.card-cal-warn', `Runs into ${m.clash.length === 1 ? `the ${App.cropLabel(m.clash[0].p)}` : plural(m.clash.length, 'planting')} in this bed`) : null,
        m.rest ? h('p.card-cal-warn', `The bed is resting until ${day(m.rest.through)}`) : null,
        ...m.warns.map(w => h('p.card-cal-warn', { dataset: { hook: 'card-cal-season', kind: w.k } }, UI.plainDays(w.t)))];
    };
    pickDay(anchor, { title: 'Move it to', sub: `${r.c.vname || r.c.name} · ${App.bedLabel(r.b)}`, value: p.date, says: tell,
      pick: value => { if (value === p.date) return; const ed = root.LRFPanels.edit.date(value); if (!ed || !App.updatePlanting(p.id, ...ed)) draw(); } });
  }
  /** The one calendar: a month of days, each saying what it would do while it is pointed at or has the keyboard, before it is
   *  picked. `value` is the day it opens on (marked), `min` and `max` the days that can be picked (others are greyed), `says(day)`
   *  what that day would do, `pick(day)` what picking it does. `above`: it opens over its anchor and not beside the card (the map's
   *  date, at the foot of the window). `field`: a box of the caller's own under the title (the map's date typed, js/season.js). */
  function pickDay(anchor, { title, sub, value, min, max, says: tellOf, pick, hook, above, field }) {
    const again = cal && cal.lrfAnchor === anchor;
    closePops();
    if (again) return;
    const was = E.s2d(value);
    let month = new Date(was.getFullYear(), was.getMonth(), 1);
    cal = watchActs(h('div.card.float.card-cal', { role: 'dialog', 'aria-label': title, dataset: { hook: 'card-cal', ...(hook ? { use: hook } : {}) } }));
    cal.lrfAnchor = anchor;
    const says = h('div.card-cal-says', { dataset: { hook: 'card-cal-says' } });
    const keepInView = () => {
      if (!cal.isConnected) return;
      const r = cal.getBoundingClientRect();
      if (above) { const t = anchor.getBoundingClientRect().top - 6 - r.height; if (Math.abs(r.top - t) > 0.5) popAt(cal, r.left, t); return; }   // it grows upward, clear of its anchor
      if (r.bottom > root.innerHeight - 8) popAt(cal, r.left, r.top);
    };
    says.addEventListener('toggle', keepInView, true);
    const tell = value => {
      clear(says);
      if (!value) add(says, h('span', 'Point at a day to see what it would do.'));
      else add(says, tellOf(value));
      keepInView();
    };
    const grid = h('div.card-cal-grid');
    const head = h('b');
    function fill() {
      clear(grid);
      head.textContent = `${MONTHS_LONG[month.getMonth()]} ${month.getFullYear()}`;
      for (const d of ['M', 'T', 'W', 'T', 'F', 'S', 'S']) grid.append(h('span.card-cal-wd', d));
      const blanks = (month.getDay() + 6) % 7, n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
      for (let i = 0; i < blanks; i++) grid.append(h('i'));
      for (let k = 1; k <= n; k++) {
        const d = new Date(month.getFullYear(), month.getMonth(), k), value = iso(d), cur = value === was_, out = (min && value < min) || (max && value > max);
        grid.append(h('button.card-cal-day' + (cur ? '.cur' : ''), { type: 'button', disabled: !!out, dataset: { hook: 'card-cal-day', day: value }, 'aria-label': WD(d), 'aria-current': cur ? 'date' : null,
          onpointerenter: () => tell(value), onfocus: () => tell(value),
          onclick: () => { dismissCalendar(); pick(value); } }, String(k)));
      }
    }
    const was_ = value;
    const step = n => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); fill(); tell(null); keepInView(); };
    add(cal,
      h('header.card-head', h('div.card-title', h('h2', title), sub ? h('p.card-sub', sub) : null),
        h('button.icon-btn.card-x', { type: 'button', 'aria-label': 'Close', onclick: dismissCalendar }, '×')),
      field || null,
      h('div.card-cal-month', head, h('button.icon-btn', { type: 'button', 'aria-label': 'The month before', onclick: () => step(-1) }, '‹'), h('button.icon-btn', { type: 'button', 'aria-label': 'The month after', onclick: () => step(1) }, '›')),
      grid, says);
    fill(); tell(null);
    const a = anchor.getBoundingClientRect(), c = card && !above ? card.getBoundingClientRect() : a;
    document.body.append(cal);
    const w = cal.offsetWidth, x = c.left - w - 12 >= 8 && !above ? c.left - w - 12 : Math.max(8, Math.min(a.left, root.innerWidth - w - 8));
    popAt(cal, x, above ? a.top - 6 - cal.offsetHeight : c.left - w - 12 >= 8 ? a.top - 40 : a.bottom + 6);
    const cur = cal.querySelector('.card-cal-day.cur:not(:disabled)') || cal.querySelector('.card-cal-day:not(:disabled)');
    if (cur) cur.focus({ preventScroll: true });
  }

  // ── the hint on a bar of the Timeline: what it is, in place of its hover text ──
  function hideHint() {
    clearTimeout(hintTimer);
    if (hint) { hint.remove(); hint = null; }
    if (hintBar) { if (hintBar.lrfTitle != null) hintBar.setAttribute('title', hintBar.lrfTitle); hintBar.lrfTitle = null; hintBar = null; }
  }
  function showHint(bar) {
    const e = eng(), p = e.planting(bar.dataset.planting), r = p && e.calc(p);
    if (!r || !bar.isConnected) return;
    const through = e.occupancyThrough(p, r), free = through === Infinity ? null : E.addDays(through, 1), v = e.variety(p.varietyId), sow = r.sow && r.sow < r.field;
    const outInfo = comesOutInfo(e, p, r);
    hint = h('div.card-hint', { role: 'tooltip', dataset: { hook: 'card-hint' } },
      h('div.card-hint-head', root.LRFThumbs.el({ varietyId: p.varietyId, cropId: p.cropId, color: e.cropColor(r.c), label: r.c.vname || r.c.name, size: 40 }),
        h('span', h('b', r.c.name), h('small', `${v ? v.name + ' · ' : ''}${App.bedLabel(r.b)}`))),
      h('p', sow ? ['Sow ', h('b', day(r.sow)), ' · '] : null, 'In ', h('b', day(r.field)), r.harvestDays ? [' · Pick ', h('b', day(r.first)), ' to ', h('b', day(r.last))] : null, ' · Free ', h('b', free ? day(free) : 'stays')),
      outInfo ? h('p.card-hint-out', { dataset: { hook: 'card-hint-out' } }, outInfo.text) : null,
      h('p', r.tw ? `${plural(r.plants, 'site')}` : r.rack ? plural(r.len, 'tray') : `${num(r.physicalLength || r.len, 1)} ${e.capUnit(r.b)} · ${plural(r.rows, 'row')} · ${plural(r.plants, 'plant')}`),
      ...e.dateWarnings(p, r).map(w => h('p.card-cal-warn', { dataset: { hook: 'card-hint-warn', kind: w.k } }, UI.plainDays(w.t))),
      h('p.card-hint-foot', 'Click to open · right-click for more'));
    document.body.append(hint);
    const b = bar.getBoundingClientRect(), w = hint.offsetWidth, below = b.bottom + 8 + hint.offsetHeight <= root.innerHeight - 8;
    hint.style.left = Math.round(Math.max(8, Math.min(b.left, root.innerWidth - w - 8))) + 'px';
    hint.style.top = Math.round(below ? b.bottom + 8 : Math.max(8, b.top - 8 - hint.offsetHeight)) + 'px';
  }
  function onOver(e) {
    if (!on || App.state.view !== 'timeline' || e.pointerType === 'touch') return;
    const bar = e.target.closest && e.target.closest('#tlBody .tl-bar[data-planting]');
    if (bar === hintBar) return;
    hideHint();
    if (!bar || document.body.classList.contains('dragging')) return;
    hintBar = bar; bar.lrfTitle = bar.getAttribute('title'); bar.removeAttribute('title');   // one hint, not the browser's as well
    hintTimer = setTimeout(() => showHint(bar), 350);
  }

  // ── the tick, under the Map's "?" ──
  function tick() {
    const box = h('input', { type: 'checkbox', checked: on, dataset: { hook: 'card-try' }, onchange: e => turn(e.target.checked) });
    return h('label.card-try', box, h('span', 'On the Map and the Timeline, a bed or a planting opens in a card over the view. Untick for the side panel instead; kept in this browser only.'));
  }
  function turn(yes) {
    on = !!yes;
    try { root.localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) { /* kept for this page only */ }
    endWalk(); walking = false; ringsOf = null;
    draw();
    root.LRFPanels.redraw();
    if (root.LRFMapEdit && root.LRFMapEdit.on()) root.LRFMapEdit.redrawBar();   // Edit layout's bar: its figures and "?" come and go with the tick
    root.LRFPanels.drawLoose();   // a newer plan and pictures missing are rows of Loose ends while it is on
    if (root.LRFMap && App.state.ready) root.LRFMap.repaint();   // the plan's figure in the map's key
  }

  function init() {
    UI.answerHere(answer);
    // a drop picks what it planted in the same breath as it plants it: its answer is the card's
    App.on('sel', () => { if (planTick) mark(); });
    App.on('sel', () => {
      const sel = App.state.sel;
      if (!sel && !(root.LRFMapEdit && root.LRFMapEdit.on())) endWalk();   // closed: the walk is over, and the map's rings go
      if (sel && sel.type === 'planting' && sel.fromBedSeason) for (const n of ROWS) opened.add(n);   // "Planting details" from a bed's row: its rows open
      if (said && said.key !== keyOf(sel)) {
        // said in the same press that now picks what it made (Add planting in an opening): it goes with the pick, with its Undo
        if (acting && sel && said.press === pressNo) said = { ...said, key: keyOf(sel) }; else said = null;
      }
      if (bedRow && !root.LRFMapEdit.on() && sel?.id !== bedRow.bedId && !sel?.fromBedSeason) bedRow = null;
      closePops();
      draw();
    });   // an answer belongs to the card it was said on
    // an undo or a redo made elsewhere (the header's arrows, Ctrl+Z on another page), or any other step, changes the last step on the
    // undo list: the answer on the card then speaks of a step that is no longer the last, and draw() lets it go (outlived), as the
    // page's toast is replaced by "Undid: …"
    App.on('plan', () => {
      planTick = true;
      clearTimeout(tickTimer);
      tickTimer = setTimeout(() => { planTick = false; }, 0);
      if (outlived()) said = null;
      note();
      draw();
    });
    App.on('date', () => { if (walking && walkDate && !walkMoving) walkDate.give = E.d2s(App.state.date); if (card) draw(); });   // a date he sets himself mid-walk is the one given back
    App.on('view', () => { closePops(); if (walking && !inView()) endWalk(); draw(); });   // a view where the card does not stand ends the walk
    App.on('photos', () => { if (card) draw(); });
    App.on('window', () => { if (card) draw(); });
    App.on('refused', () => { note(); if (card) fillSaid(); });
    App.on('stored', () => { if (card) fillSaid(); });
    document.addEventListener('contextmenu', onContext);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onAway, true);
    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerdown', () => { if (hint || hintBar) hideHint(); });
    document.addEventListener('wheel', () => { if (hint || hintBar) hideHint(); }, { passive: true });
    NARROW.addEventListener('change', () => { draw(); root.LRFPanels.redraw(); });
    // docked or floating: placed again, not drawn again, so a box being typed in keeps what is typed (Codex on #85); the Timeline makes
    // room or takes it back, and on the Map a space the card would hide is moved clear (Codex on #85)
    DOCKED.addEventListener('change', () => { place(); revealPicked(); });
    // the map's key opened or closed ("+3", "Less") changes how far down the card may reach: placed again, so the key stays clear (GPT Zoom Out on #146)
    if (root.ResizeObserver) { const feet = new ResizeObserver(() => { if (card && App.state.view === 'map') place(); }); for (const id of ['mapBar', 'lePill']) { const el = document.getElementById(id); if (el) feet.observe(el); } }
    root.addEventListener('resize', () => { if (card) place(); closePops(); });
    // Edit layout opened, changed and closed: it asks the card to draw again itself (LRFCard.layout, from js/mapedit.js)
    draw();
  }

  root.LRFCard = { init, tick, on: () => on, docked: () => !!card && docked(), turn, standing, bedSeasonOn, renderBedSeason: bedSeason, backToBed, openBedFromMap, keepBedFocus, openRow, removeOpenRow, menu: (spec, anchor) => openMenu(spec, anchor),
    walk, walking: () => walking, ringed, keyFigure, layout: layoutChanged, pickDay };
  init();
})(window);
