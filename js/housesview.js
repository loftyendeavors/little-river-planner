/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Every house and the fields side by side, the first page of Houses (#1306): at the left what matters most now, what needs a yes, what is the grower's to do
 * and the night ahead; beside it a section for each question, Air, Doors, Water, Feed and Health (js/housesections.js), with every house in each. A
 * house's name opens its own page (js/housepage.js). It is made from the shared parts (js/parts.js, css/page-houses.css) and works nothing out: the
 * headline and what needs the grower are js/climateview.js's, what the rules would set is js/climateboard.js's.
 *
 * On a phone each question is a key that unfolds, under the houses' temperatures, with what needs a yes and the night behind two keys at the thumb.
 *
 * start(view) gives back { draw(), rest(), back(), shown(), focus(id) }. view: host, HOUSE, SET, BOARD, HAND, houses(), stands(h), said() (the headline: { said, away }),
 * dismiss(yes), needs() ({ open, done }) and settle(item, how), press(item), night() ({ low, rows }), high(), wind() ({ gust } or null), out(), read() (ask again),
 * note() (why there is nothing to read, or null), readWords(), signIn(), open(id, part), page(name), weather().
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, K = root.LRFClimateKit, C = root.LRFClimateCharts, H = root.LRFHouses, PIC = root.LRFHousePicture;
  const { SECTIONS, toWeek, named, plural, deg, listed, isOld, icon } = root.LRFHouseSections;
  const { h, s, num } = UI;
  const MINE = 3, NARROW = 1400, LONG = 44;   // LONG: a headline of more letters is set smaller, so that it keeps to a few lines
  const phone = () => document.body.classList.contains('phone');

  function start(view) {
    const { HOUSE, SET, BOARD } = view, { of } = HOUSE;
    const at = { part: '', sec: undefined, day: false, all: false, done: false };   // part: on a phone, '' the houses, 'yes' or 'night'. sec: the question unfolded there, '' for none. day: the window with every house's last day is open
    const page = h('div.np.np-ov', { tabIndex: -1, hidden: true, dataset: { hook: 'houses-page' } });
    view.host.append(page);
    let box = null;       // the window over the page
    let waiting = 0;      // the drawing put off while a door is slid
    const paints = [];    // [box, draw(box)], drawn once the page has its widths
    const walk = () => root.LRFWalkView.open();
    /** The last 24 hours of a house, on one scale for all of them. */
    function chart(x) {
      const el = h('div.np-ov-spark');
      paints.push([el, () => C.drawSpark(el, x)]);
      return el;
    }
    const ASKS = root.LRFHouseSections.start(view, { chart, draw: () => page.hidden || draw(), readKey: () => readKey(), showDay: () => {
      at.day = true;
      drawDay();
    } });

    // ── what matters most now, and what waits for the grower ──
    /** The key that brings the headline back stands where the one that put it away was. */
    function putAway(yes) {
      view.dismiss(yes);
      page.querySelector(`[data-at="${yes ? 'back' : 'away'}"]`)?.focus({ preventScroll: true });
    }
    const HILLS = ['M0 78C90 30 170 34 262 66s210 22 378-44v108H0z', 'M0 104C120 62 230 70 330 92s200 6 310-34v72H0z', 'M0 122C150 92 280 98 390 110s170 0 250-18v38H0z'];
    /** The headline on a card with low hills behind it: green for a thing to do, orange red for trouble, pale where all is well. */
    function lead() {
      const { said, away } = view.said(), { open } = view.needs();
      if (!said) return null;
      if (away) return h('section.np-card.np-ov-away', { 'aria-label': 'Put away' }, h('p', said.short || 'The headline is put away until tomorrow'), named(P.key('Show', () => putAway(false), { look: 'quiet' }), 'back', 'climate-headline-back'));
      const item = open.find(i => i.id === said.item && i.wx), id = said.takes.map(t => view.houses().find(x => t.startsWith(x.id + '-'))).find(Boolean)?.id;
      return h('section.np-ov-lead', { 'data-look': said.level, 'data-long': said.text.length > LONG, 'aria-label': 'What matters most now', dataset: { hook: 'climate-headline' } }, s('svg', { class: 'np-ov-hills', viewBox: '0 0 640 130', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, HILLS.map(d => s('path', { d }))), h('h2', { role: 'status', 'data-own': true }, said.text), said.more ? h('p', said.more) : null,
        h('div.np-ov-keys', said.takes.includes('all-silent') ? named(P.key('Read again', view.read, { look: 'white' }), 'lead.read') : item ? named(P.key('Done', () => view.settle(item, 'done'), { look: 'white', label: `Done: ${item.title}` }), 'lead.done') : id ? named(P.key(UI.own(K.viewName(view.houses().find(x => x.id === id)), 'Open '), () => view.open(id), { look: 'white' }), 'lead.open') : null,
          item && item.alerts ? named(P.key(item.alerts.length > 1 ? 'Read the notices' : 'Read the notice', () => view.press(item), { look: 'quiet' }), 'lead.notices') : null,
          named(P.key('Not today', () => putAway(true), { look: 'quiet', label: 'Not today. It comes back when something else matters more, or tomorrow.' }), 'away', 'climate-headline-away')));
    }
    const yesRow = (title, words, key, press) => h('div.np-ov-row', { dataset: { hook: 'houses-yes' } }, h(press ? 'button' : 'p', press ? { type: 'button', onclick: press, dataset: { at: 'open.yes.water' } } : {}, h('b', title), words ? h('small', words) : null), key);
    /** What can be answered with one press: the water's extra run and its week, and what the rules would set in each house. Nothing is sent before. */
    function yeses() {
      const out = [], w = ASKS.water() ? root.LRFWaterView.forToday() : null;
      if (w && w.extra) out.push(yesRow(w.extra.count > 1 ? plural(w.extra.count, 'zone') : w.name, `${w.extra.spread} min more ${w.extra.on === 'today' ? 'today' : `on ${w.extra.on}`}`, named(P.key(w.extra.count > 1 ? 'Approve all' : 'Approve', w.approve, { look: 'pale', shut: w.shut, label: 'Approve the extra run' }), 'yes.water', 'houses-approve-water'), toWeek));
      else if (w && w.week) out.push(yesRow('The week’s water', `${plural(w.week, 'zone')} to approve`, named(P.key('Open', toWeek), 'yes.week')));
      for (const x of view.houses()) {
        const asked = isOld(x) ? null : of.asks(x);
        if (!asked) continue;
        const { list, still, press } = asked, [m] = list, moves = m.to !== undefined && m.from !== undefined ? `, ${deg(m.from)} to ${deg(m.to)}` : '';
        out.push(h('div.np-ov-row', { dataset: { hook: 'climate-moves', house: x.id } }, h('button', { type: 'button', onclick: () => view.open(x.id), dataset: { at: 'open.yes.' + x.id } }, h('b', `${K.viewName(x)}: ${list.length > 1 ? plural(list.length, 'change') : m.title + moves}`), h('small', list.length > 1 ? list.map(q => q.title).join(', ') : `${m.why.split('. ')[0]}.`)),
          named(P.key('Leave', () => {
            asked.leave();
            draw();
          }, { look: 'quiet', label: `Leave it: ${K.viewName(x)}` }), 'leave.' + x.id), named(P.key('Accept', press, { look: 'pale', shut: still, label: `Accept for ${K.viewName(x)}` }), 'accept.' + x.id, 'climate-accept')));
      }
      return out;
    }
    const ring = (words, done, press, name) => named(h('button.np-ov-ring', { type: 'button', 'aria-label': words, 'aria-pressed': String(done), onclick: press }, done ? P.icon('tick') : null), name);
    /** What only the grower can do or check, each with a ring to tick; what the headline says is not said again here. */
    function todos() {
      const { open } = view.needs(), { said: s, away } = view.said(), led = s && !away ? s.takes : [];
      const rows = open.filter(i => !led.includes(i.id)).map(i => {
        const x = i.house && view.houses().find(q => q.id === i.house), title = (x && !i.title.includes(K.viewName(x)) ? `${K.viewName(x)}: ` : '') + i.title;
        return h('div.np-ov-row', { 'data-look': i.level === 'alert' ? 'hot' : null, dataset: { hook: 'climate-need' } }, ring(`Done: ${i.title}`, false, () => view.settle(i, 'done'), 'done.' + i.id), h(i.wx || i.house ? 'button' : 'p', i.wx || i.house ? { type: 'button', onclick: () => view.press(i), dataset: { at: 'open.' + i.id } } : {}, h('b', title), h('small', i.text.split(/(?<=[.!?]) /)[0])),
          named(P.key('Not today', () => view.settle(i, 'gone'), { look: 'quiet', label: `Not today: ${i.title}` }), 'gone.' + i.id));
      });
      return [...rows, ...(ASKS.water() ? root.LRFWaterView.emptyTanks() : []).map(t => h('div.np-ov-row', h('p', h('b', t.name), h('small', t.detail)), named(P.key('Open the fill', t.open), 'fill.' + t.id)))];
    }
    /** The first few of what is the grower's to do, and a key for the rest. */
    function some(rows) {
      if (at.all || rows.length <= MINE + 1) return rows;
      return [...rows.slice(0, MINE), named(P.key(`${num(rows.length - MINE)} more`, () => {
        at.all = true;
        draw();
      }, { look: 'quiet' }), 'more')];
    }
    function doneToday() {
      const { done } = view.needs();
      if (!done.length) return null;
      const fold = named(P.key(`Done today: ${num(done.length)}`, () => {
        at.done = !at.done;
        draw();
      }, { look: 'quiet' }), 'done', 'climate-done');
      fold.setAttribute('aria-expanded', String(at.done));
      return [fold, at.done ? done.map(i => h('div.np-ov-row', { 'data-done': true, dataset: { hook: 'climate-need' } }, ring(`Mark not done: ${i.title}`, true, () => view.settle(i, ''), 'undo.' + i.id), h('p', h('b', i.title)))) : null];
    }
    function waits() {
      const go = phone() || !ASKS.water() ? null : named(P.key('Start the walk', walk), 'walk'), yes = yeses(), mine = todos(), done = doneToday(), asks = yes.length || !(mine.length || done);
      return h('section.np-card.np-ov-waits', { 'aria-label': 'Needs a yes, and yours to do', dataset: { hook: 'climate-needs' } }, asks ? h('header', h('h3', 'Needs a yes'), h('span', yes.length ? 'nothing is sent before' : 'nothing now')) : null, yes, mine.length || done ? h('h3', 'Yours to do') : null, some(mine), done, phone() ? null : h('div.np-ov-foot', named(P.key('Autopilot', root.LRFAutopilotPage.open, { hook: 'houses-autopilot' }), 'autopilot'), go));
    }
    function night() {
      const { low, rows } = view.night(), warm = rows.filter(r => r.held), known = rows.filter(r => r.v !== null), says = !known.length ? 'No forecast covers tonight.' : !warm.length ? 'No house needs heat.' : warm.length === rows.length && rows.length > 1 ? 'Every house needs heat.' : `${listed(warm.map(r => r.name))} ${warm.length > 1 ? 'need' : 'needs'} heat.`;
      return h('section.np-card.np-ov-night', { 'aria-label': 'Tonight', dataset: { hook: 'climate-night' } }, h('header', h('h3', 'Tonight'), low ? h('span', `${deg(low.v)} outside, ${low.when}`) : null), h('p', says), known.length ? rows.map(r => h('div.np-ov-row', h('p', h('b', r.name), h('small', [r.by, r.from].filter(Boolean).join(' '))), h('strong', { 'data-look': r.v !== null && r.v <= 34 ? 'hot' : null }, r.v === null ? '–' : deg(r.v)))) : null,
        known.length ? h('small', 'The lowest inside, estimated from the forecast') : null);
    }
    /** What is changed in a house and not sent, with its Send: one bar a house, over the foot of the page. */
    const bars = () => h('div.np-ov-sends', view.houses().map(x => {
      const bar = h('section.np-hs-send', { 'aria-label': `${K.viewName(x)}: changed and not sent`, dataset: { hook: 'houses-send' } });
      if (!x.settings || !SET.offered() || !BOARD.send(x, bar)) return null;
      bar.prepend(h('b', K.viewName(x)));
      return bar;
    }).filter(Boolean));

    // ── the window over the page: every house's last day ──
    function days() {
      return view.houses().map(x => {
        const d = K.dayStats(x, Date.now()), last = K.lastDay(x, C.DAMP), v = K.valuesAt(x, Date.now()) || {}, old = isOld(x), figure = (words, n) => h('p', h('small', words), h('b', n));
        return h('section.np-ov-day', { 'aria-label': K.viewName(x) }, h('header', h('h3', { 'data-own': true }, K.viewName(x)), h('span', old ? (x.now ? `No reading since ${of.readAt(x)}` : 'No reading') : K.headline(x).text)),
          h('div.np-facts', old ? null : figure('Inside', deg(x.now.tempF)), d.max === null ? null : figure('High today', deg(d.max)), d.min === null ? null : figure('Low today', deg(d.min)), last ? figure('24-hour average', deg(last.meanF)) : null,
            !old && K.hasHum(x) && x.now.rh !== null ? figure('Humidity', `${Math.round(x.now.rh)}%`) : null, !old && v.dew !== null && v.dew !== undefined ? figure('Dew point', deg(v.dew)) : null,
            last && last.hours ? figure(`Over ${C.DAMP}% humidity`, `${num(last.damp)} of ${num(last.hours)} h`) : null, d.usd !== null && d.usd !== undefined ? figure('Gas today', K.money(d.usd)) : null), chart(x));
      });
    }
    function shutDay() {
      at.day = false;
      if (!box) return;
      box.close();
      box.remove();
      box = null;
    }
    /** The window, drawn again where it stands. */
    function drawDay() {
      if (!at.day) return;
      const body = h('div.np-ov-days', days());
      if (!box) {
        box = P.sheet('The last 24 hours', { note: h('small', 'Every house on one scale'), close: shutDay, hook: 'houses-air' }, body);
        box.classList.add('np-ov-sheet');
        document.body.append(box);
        box.showModal();
      } else {
        const was = box.querySelector('.np-ov-days'), stood = was.scrollTop;
        was.replaceWith(body);
        body.scrollTop = stood;
      }
      paint();
    }

    // ── the page ──
    function paint() {
      for (const [el, run] of paints.splice(0)) if (el.isConnected) run();
    }
    const readKey = () => {
      const { words, look } = view.readWords();
      return named(h('button.np-ov-read', { type: 'button', 'data-look': look, title: 'When the houses were last read. Press to look again.', onclick: view.read }, words), 'again', 'climate-read');
    };
    /** Why there is nothing to read, or why what is shown was read before. */
    function notice() {
      const n = view.note();
      return n ? h('section.np-card.np-ov-note', { role: 'status', dataset: { hook: 'climate-note' } }, h('p', n.text), n.act ? named(P.key(n.act === 'signin' ? 'Cloud sync…' : 'Try again', n.act === 'signin' ? view.signIn : view.read, { look: 'go' }), 'note') : null) : null;
    }
    function laptop() {
      if (!view.houses().length) return [P.head('Houses', {}), notice()];
      return [HOUSE.bar('all', 'now', id => id !== 'all' && view.open(id), part => part !== 'now' && view.page(part)), notice(),
        h('div.np-ov-page', { 'data-stacked': innerWidth < NARROW }, h('div.np-ov-side', lead(), waits(), night()), h('div.np-ov-secs', ASKS.shades(), ASKS.list().map(k => ASKS.el(k)), ASKS.resting() ? ASKS.rest() : null)), bars()];
    }
    /** The houses at the top of a phone, each with its temperature: the farm in one look. */
    const strip = () => h('div.np-ov-strip', ASKS.houses().map(({ id, x, name }) => {
      const old = !x || isOld(x), st = x && H.state(x, Date.now()), told = PIC.words(x, x && x.settings && x.settings.set);
      return named(h('button', { type: 'button', onclick: () => view.open(id), 'aria-label': `Open ${name}${old ? '' : `, ${deg(x.now.tempF)}`}${told ? `. ${told.main}. ${told.more}` : ''}` }, old ? h('small', { 'data-look': x ? 'hot' : null }, x ? 'no reading' : '') : h('strong', { 'data-look': st.level === 'ok' ? null : 'hot' }, deg(x.now.tempF)), PIC.draw(x) || P.houseOf(name), told && !old ? h('b', { 'data-look': told.look }, told.main) : null), 'strip.' + id);
    }));
    /** A question on a phone: a key with its first words, that unfolds every house under it. One is open at a time, at first the one that asks for something. */
    function tile(kind, open) {
      const { name, sign } = SECTIONS[kind], { say, look } = ASKS.head(kind);
      return h('div.np-ov-tile', named(h('button.np-ov-fold', { type: 'button', 'aria-expanded': String(open), onclick: () => {
        at.sec = open ? '' : kind;
        draw();
      } }, icon(sign), h('span', h('b', name), h('small', { 'data-look': look }, say)), P.icon('right')), 'fold.' + kind), open ? ASKS.el(kind, true) : null);
    }
    const goLine = (words, note, press, name, hook) => named(h('button.np-hs-go', { type: 'button', onclick: press }, h('span', h('b', words), h('small', note)), P.icon('right')), name, hook);
    function phonePage() {
      const any = view.houses().length > 0, back = () => turn(''), high = view.high(), asks = any ? yeses().length : 0, mine = any ? todos().length : 0;
      if (any && at.part) return [P.phoneHead(at.part === 'yes' ? 'Waits for you' : 'Tonight', { back }), h('div.np-hs-stack', at.part === 'yes' ? waits() : [ASKS.shades(), night(), h('section.np-card.np-ov-place', { 'aria-label': 'Outside' }, ASKS.outside())]), bars()];
      const top = [P.phoneHead('Houses', { note: any ? h('span', high === null ? null : `Outside to ${deg(high)} today. `, readKey()) : null })];
      if (!any) return [top, h('div.np-hs-stack', notice())];
      const keys = [[asks || !mine ? 'Needs a yes' : 'Yours to do', 'yes', asks + mine], ['Tonight', 'night', 0], ...(ASKS.water() ? [['Walk', 'walk', 0]] : [])].map(([words, part, n]) => named(P.key([words, n ? h('i.np-ov-count', num(n)) : null], () => (part === 'walk' ? walk() : turn(part)), { look: 'white', big: true }), 'part.' + part));
      const kinds = ASKS.list(), on = at.sec ?? (kinds.find(k => ASKS.head(k).look === 'hot') || kinds[0]);
      return [top, h('nav.np-topkeys', { 'aria-label': 'Of the houses' }, keys), strip(), h('div.np-hs-stack', ASKS.shades(), notice(), lead(), kinds.map(k => tile(k, k === on)), ASKS.resting() ? ASKS.rest() : null,
        goLine('Autopilot', 'Every suggestion on one page', root.LRFAutopilotPage.open, 'autopilot-line', 'houses-autopilot'), goLine('This season’s settings', 'Moved from last season’s record', () => view.page('season'), 'season', 'climate-page-season'), goLine('Set up', 'What each house has', () => view.page('setup'), 'setup', 'climate-page-setup')), bars()];
    }
    function turn(part) {
      at.part = part;
      draw();
      page.scrollTop = 0;
      page.focus({ preventScroll: true });
    }
    function draw() {
      if (page.querySelector('[data-held]')) {   // a door is slid under a finger: the page waits until it is let go
        clearTimeout(waiting);
        waiting = setTimeout(() => page.hidden || draw(), 400);
        return;
      }
      const stood = page.scrollTop, kept = document.activeElement && page.contains(document.activeElement) ? document.activeElement.dataset.at : '';
      page.hidden = false;
      page.toggleAttribute('data-phone', phone());
      paints.length = 0;
      ASKS.fresh();
      page.replaceChildren(...(phone() ? phonePage() : laptop()).flat(3).filter(Boolean));
      paint();
      page.scrollTop = stood;
      if (kept) page.querySelector(`[data-at="${CSS.escape(kept)}"]`)?.focus({ preventScroll: true });
      drawDay();
    }
    /** Another page stands in its place. */
    function rest() {
      page.hidden = true;
      page.replaceChildren();
      shutDay();
    }
    /** Escape on a phone: from what needs a yes or the night back to the houses. */
    function back() {
      if (page.hidden || !at.part) return false;
      turn('');
      return true;
    }
    SET.onDraw(() => {
      if (!page.hidden) draw();
    });
    let width = innerWidth;
    root.addEventListener('resize', () => {
      if (width === innerWidth || page.hidden) return;   // a phone's bars come and go with no change of width
      width = innerWidth;
      draw();
    });
    return { draw, rest, back, shown: () => !page.hidden, focus: id => page.querySelector(`[data-at="${CSS.escape((phone() ? 'strip.' : 'who.air.') + id)}"]`)?.focus({ preventScroll: true }) };
  }
  root.LRFHousesView = { start };
})(window);
