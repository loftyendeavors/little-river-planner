/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A garden's settings on the Map (#1415): what is true for the whole garden, opened from its name. What a change moves is said here before it is
 * saved; until then it is a draft, and Save writes it as one step.
 *
 *   const card = LRFGardenCard.create({ again, close, changed })   again: the card is to be drawn once more, or put away where its garden has gone;
 *                                                                  close: it is put away; changed: something waits for Save, or no longer does
 *   card.open(garden)        the card for a garden of the Map (js/maplay.js); false where the plan has no garden of its own for it
 *   card.parts()             what stands in the drawer; null: the garden is no longer in the plan
 *   card.plan()              another plan stands: the card says it, and what is being typed stays under the hand
 *   card.waits()             a change waits for Save
 *   card.esc()               one step back inside the card: its open list, then what waits; false when there was neither
 *   card.end()               the card goes, and what was not saved with it
 *
 * No figure is worked out here: js/gardenset.js tries the change on the plan, through App.gardenPreview.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, GS = root.LRFGardenSet, FD = root.LRFFarmDates, Parts = root.LRFParts, Lib = root.LRFLibrary, { h } = UI;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const kind = type => GS.KINDS.find(k => k.type === type);
  const days = n => `${UI.num(n)} day${Math.abs(n) === 1 ? '' : 's'}`;
  /** A day of the plan, its year said only where it isn't the plan's own. */
  const said = iso => {
    const d = E.s2d(iso);
    return `${UI.day(d)}${d.getFullYear() === App.planYear() ? '' : `, ${d.getFullYear()}`}`;
  };

  // ── what the change moves, in the grower's words ──
  const stopped = ({ stops: { length: n } }) => `${plural(n, 'planting')} ${n === 1 ? 'is' : 'are'} no longer picked`;
  const started = ({ starts: { length: n } }) => `${n} more ${n === 1 ? 'planting is' : 'plantings are'} picked`;
  /** The one line that leads: how many plantings pick otherwise, and by how much. */
  function lead(m) {
    const n = m.picks.length, pick = `${plural(n, 'planting')} ${n === 1 ? 'picks' : 'pick'}`;
    if (!n) return m.stops.length ? stopped(m) : m.starts.length ? started(m) : 'No picking moves';
    if (m.shifted) return `${pick} ${days(Math.abs(m.shifted))} ${m.shifted > 0 ? 'later' : 'sooner'}`;
    if (!m.longer) return `${pick} on other days`;
    const least = Math.abs(m.longer.least), most = Math.abs(m.longer.most);
    return `${pick} ${least === most ? days(most) : `${least} to ${days(most)}`} ${m.longer.most > 0 ? 'longer' : 'less'}`;
  }
  function lines(m, view) {
    const out = [], one = (n, a, b) => `${plural(n, 'planting')} ${n === 1 ? a : b}`, { before, after } = view, from = GS.ownFrost(before, Lib), to = GS.read(after);
    if (m.last) out.push(`Last pick ${said(m.last[1])}, not ${said(m.last[0])}`);
    if (m.first) out.push(`First pick ${said(m.first[1])}, not ${said(m.first[0])}`);
    if (m.stops.length && m.picks.length) out.push(stopped(m));
    if (m.starts.length && (m.picks.length || m.stops.length)) out.push(started(m));
    if (m.sown) out.push(m.sown === m.picks.length + m.stops.length + m.starts.length ? `${m.sown === 1 ? 'It is' : 'All are'} already sown, and ${m.sown === 1 ? 'keeps its' : 'keep their'} sowing day` : `${m.sown} of them ${m.sown === 1 ? 'is already sown, and keeps its' : 'are already sown, and keep their'} sowing day`);
    if (m.sowings) out.push(`${one(m.sowings, 'is', 'are')} sown or set out on another day`);
    if (m.held) out.push(`${one(m.held, 'leaves its', 'leave their')} ground on another day`);
    if (m.fresh) out.push(`${plural(m.fresh, 'new double booking')}, under Loose ends`);
    if (m.settled) out.push(`${plural(m.settled, 'double booking')} settled`);
    if (m.fits) out.push(`${one(m.fits, 'fits', 'fit')} the garden’s days again`);
    if (from != null && to.type !== before.type && !(to.frost && to.days === from)) out.push(to.frost ? `Your ${days(from)} of frost held off ${from === 1 ? 'becomes' : 'become'} ${days(to.days)}` : `Your ${days(from)} of frost held off no longer count${from === 1 ? 's' : ''}: frost is kept out`);
    if (m.worth && Math.abs(m.worth[1] - m.worth[0]) >= 0.5) out.push(`Projected revenue ${UI.dollars(m.worth[1])}, not ${UI.dollars(m.worth[0])}`);
    return out;
  }
  /** The plantings that no longer fit the garden's days, each by its name and bed with the reason. They stay where they are. */
  function unfit(m, open, press) {
    const n = m.unfit.length, eng = App.state.engine, soil = b => (eng.isTower(b) ? 'tower' : eng.isCt(b) ? '' : 'bed');
    if (!n) return null;
    const rows = m.unfit.map(({ id, why }) => {
      const p = eng.planting(id), b = eng.bedOf(p.bedId);
      return h('li', h('b', `${App.cropLabel(p)}, ${b ? `${soil(b)} ${b.bed}`.trim() : ''}`), h('small', UI.plainDays(why)));
    });
    return h('details', { open }, h('summary', { onclick: e => press(!e.currentTarget.parentNode.open) }, `${plural(n, 'planting')} ${n === 1 ? 'doesn’t' : 'don’t'} fit these days`), h('ul', rows));
  }

  function create({ again, close, changed }) {
    let at = null;   // { ids, id, was, change, list, unfit }: the garden in hand; was: its settings as the draft began from them; list: which of its lists is open
    let drawn = null;   // the engine the card's words are from
    let body = null;    // { el, fill, keys }: the card in the drawer
    function plan() {
      const g = record();
      if (g && body && body.el.isConnected && stands(g) === at.was) body.fill();
      else again();
    }
    const record = () => at && App.state.plan.gardens.find(g => g.id === at.id);
    const alone = () => at.ids.length === 1;
    const stands = g => JSON.stringify(GS.read(g));
    const waits = () => {
      const g = record();
      return !!g && GS.after(g, at.change, Lib) !== g;
    };
    function take(id) {
      Object.assign(at, { id, was: stands(App.state.plan.gardens.find(g => g.id === id)), change: {}, list: '', unfit: null });
    }

    // ── the rows ──
    const row = (name, ...held) => h('div.np-set-row', h('span', name), held);
    const fact = (name, words) => row(name, h('b', words));
    function beds(g) {
      const eng = App.state.engine, all = App.state.plan.beds.filter(b => b.gardenId === g.id && b.active !== false), same = of => (new Set(all.map(of)).size === 1 && of(all[0]) > 0 ? of(all[0]) : 0);
      if (all.every(b => eng.isTower(b))) return fact('Towers', String(all.length));
      if (all.some(b => eng.isCt(b))) return fact('Crates and pots', plural(all.length, 'group'));
      const long = same(b => +b.l), wide = same(b => Math.round(b.w * 12));
      return fact('Beds', [all.length, long && `${UI.num(long)} ft long`, wide && `${wide} in. wide`].filter(Boolean).join(', '));
    }
    /** The clocks that water it, where Water is on and a clock is known. */
    function clocks(g) {
      const zones = Object.values(((App.state.plan.lrfNext || {}).waterFeed || {}).zones || {}), names = [...new Set(zones.filter(z => z && z.gardenId === g.id && z.controller).map(z => String(z.controller).trim()))];
      return App.feature('water') && names.length ? fact('Watered by', names.join(', ')) : null;
    }

    function parts() {
      const g = record(), may = !App.windowState();
      if (!g) return null;
      if (stands(g) !== at.was) take(at.id);   // it was changed elsewhere: another device's change, or an Undo
      const el = h('div.np-garden-set'), rows = h('div.np-set-rows'), foot = h('div.np-set-foot', { role: 'status' }), keys = h('div.np-card-keys'), listKeys = {};   // listKeys: the key of each list, by its name, as it stands now
      const input = h('input', { type: 'text', value: at.change.name ?? g.name, maxlength: 60, spellcheck: false, autocomplete: 'off', 'aria-label': 'Name', readonly: !may, oninput: () => {
        at.change.name = input.value;
        say();
      }, onkeydown: e => {
        if (e.key === 'Enter') save();
      } });
      const now = () => GS.read(GS.after(record(), at.change, Lib));
      const nameOf = b => b.getAttribute('aria-label') || b.textContent;
      /** The card says something else now, and the keyboard stays where it was. */
      function fill(focus) {
        const typing = document.activeElement === input && [input.selectionStart, input.selectionEnd];
        const held = focus || (!typing && rows.contains(document.activeElement) && nameOf(document.activeElement));
        const x = now(), known = kind(x.type), open = x.open || x.close ? (x.open && x.close ? `${FD.word(x.open)} to ${FD.word(x.close)}` : x.open ? `From ${FD.word(x.open)}` : `Until ${FD.word(x.close)}`) : 'All year';
        rows.replaceChildren(...[
          at.ids.length > 1 ? row('Garden', list('garden', 'Garden', g.name, at.ids.map(id => [id, App.state.plan.gardens.find(o => o.id === id)?.name, id === at.id]), id => {
            take(id);
            again();
          })) : null,
          row('Name', h('label.np-set-name', input)),
          known ? may ? row('Kind', list('kind', 'Kind', known.name, GS.KINDS.filter(k => k.type === 'field' || k.type === x.type || App.shows().greenhouses).map(k => [k.type, k.name, k.type === x.type]), type => {
            delete at.change.days;   // its own days of frost come with a kind
            at.change.type = type;
          })) : fact('Kind', known.name) : null,
          may ? row('Days open', list('days', 'Days open', open, [['year', 'All year', !x.open && !x.close], ['open', x.open ? `Opens ${FD.word(x.open)}` : 'Opens on a day', !!x.open], ['close', x.close ? `Closes ${FD.word(x.close)}` : 'Closes on a day', !!x.close]], pickDays)) : fact('Days open', open),
          !x.frost ? fact('Frost', 'Kept out') : may ? row('Frost held off', frost(x.days)) : fact('Frost held off', days(x.days)),
          beds(g), clocks(g),
          App.feature('water') ? h('button.np-set-more', { type: 'button', dataset: { hook: 'garden-soil' }, onclick: () => root.LRFWaterView.gardenSoil(at.id) }, h('b', 'Soil test and floor'), Parts.icon('right')) : null
        ].filter(Boolean));
        say();
        const next = held && [...rows.querySelectorAll('button')].find(b => nameOf(b) === held && !b.disabled);
        if (next) next.focus({ preventScroll: true });
        else if (typing) {
          input.focus({ preventScroll: true });
          input.setSelectionRange(...typing);
        }
      }
      /** A key that says what is chosen, and its list under it. */
      function list(name, label, words, sides, choose) {
        const on = at.list === name, key = Parts.key(words, () => {
          at.list = on ? '' : name;
          fill(`${label}: ${words}`);
        }, { label: `${label}: ${words}` });
        key.append(Parts.icon('down'));
        key.setAttribute('aria-expanded', String(on));
        key.dataset.hook = `garden-${name}`;
        listKeys[name] = key;
        return h('div.np-set-choice', key, on ? h('div.np-pop', { role: 'group', 'aria-label': label }, sides.map(([value, side, chosen]) => h('button', { type: 'button', 'aria-pressed': String(!!chosen), dataset: { value }, onclick: () => {
          at.list = '';
          choose(value, key);
          if (at && el.isConnected) fill();
          if (listKeys[name].isConnected) listKeys[name].focus({ preventScroll: true });
        } }, side))) : null);
      }
      function pickDays(end) {
        if (end === 'year') {
          Object.assign(at.change, { open: '', close: '' });
          return;
        }
        // the calendar hangs from the key, which stands again once the list has gone
        root.queueMicrotask(() => {
          const x = now(), Y = App.planYear(), iso = md => `${Y}-${md}`, next = (md, by) => E.d2s(E.addDays(E.s2d(iso(md)), by)), opens = end === 'open', anchor = listKeys.days;
          if (!anchor.isConnected) return;
          root.LRFCard.pickDay(anchor, { title: opens ? 'Opens on' : 'Closes on', value: iso(x[end] || (opens ? '01-01' : '12-31')), min: opens || !x.open ? iso('01-01') : next(x.open, 1), max: opens && x.close ? next(x.close, -1) : iso('12-31'), hook: 'garden-day',
            says: value => (opens ? `Planting starts here on ${said(value)}.` : `The last day here is ${said(value)}.`),
            pick: value => {
              // while the calendar was open another device's plan may have set the card out anew, or taken the garden away
              if (!record()) return;
              const md = value.slice(5);
              at.change[end] = md === (opens ? '01-01' : '12-31') ? '' : md;
              if (el.isConnected) fill();
              else again();
              body.keys.days.focus({ preventScroll: true });
            } });
        });
      }
      function frost(v) {
        const box = Parts.stepper('Frost held off', days(v), '', way => {
          at.change.days = v + way;
          fill();
        }), [less, more] = box.querySelectorAll('button');
        less.disabled = v <= GS.LEAST;
        more.disabled = v >= GS.MOST;
        return box;
      }

      /** What the change moves, and the two keys, while something waits. */
      function say() {
        const view = App.gardenPreview(at.id, at.change, alone()), waiting = !!view && view.after !== view.before;
        drawn = App.state.engine;
        const words = !waiting ? [] : view.wrong ? [h('b', view.wrong)] : [h('b', lead(view.moves)), ...lines(view.moves, view).map(text => h('small', text)), unfit(view.moves, at.unfit ?? view.moves.unfit.length <= 3, on => {
          at.unfit = on;
        })];
        foot.replaceChildren(...(waiting ? [h('div.np-set-says', { dataset: { hook: 'garden-says' } }, words)] : []));
        const want = waiting ? 'waits' : Parts.onPhone() ? 'close' : '';
        if (keys.dataset.of !== want) {
          keys.dataset.of = want;
          keys.replaceChildren(...(want === 'waits' ? [Parts.key('Cancel', cancel), Parts.key('Save', save, { look: 'go' })] : want ? [Parts.key('Close', close)] : []));
          keys.hidden = !want;
          changed();
        }
        if (want === 'waits') keys.lastChild.disabled = !!view.wrong;
      }
      function cancel() {
        at.change = {};
        again();
      }
      function save() {
        if (!waits() || App.gardenPreview(at.id, at.change, alone()).wrong) return;
        if (drawn !== App.state.engine || stands(record()) !== at.was) {   // the plan has changed under the card: what it says is worked out again first
          again();
          return;
        }
        if (!App.setGarden(at.id, at.change, alone())) return;
        take(at.id);
        again();
      }
      el.addEventListener('pointerdown', e => {
        if (!at.list || e.target.closest('.np-set-choice')) return;
        at.list = '';
        fill();
      });
      body = { el, fill: () => fill(), keys: listKeys };
      fill();
      el.append(h('header.np-drawer-head', h('p', h('b', 'Garden settings')), Parts.onPhone() ? null : root.LRFMapCard.close(close)), rows, foot, keys);
      return [el];
    }

    return {
      open(garden) {
        const ids = garden.ids.filter(id => App.state.plan.gardens.some(g => g.id === id));
        if (!ids.length) return false;
        at = { ids };
        take(ids[0]);
        return true;
      },
      parts: () => (at ? parts() : null),
      plan, waits,
      esc() {
        if (!at || !(at.list || waits())) return false;
        if (at.list) at.list = '';
        else at.change = {};
        again();
        return true;
      },
      end() {
        at = body = null;
      }
    };
  }
  root.LRFGardenCard = { create, lead, lines };
})(window);
