/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Feed: the Dosatrons' tanks. The one to fill leads: the gallons of water to add to each tank, and under them the pounds to weigh, large.
 * Beside it the others stand by the day they run out. On a phone one tank fills the screen, and "All" is the list.
 *
 * What it reads of a Dosatron, and what a press writes down, is js/feedview.js; the rules are js/dosatrons.js. A tank is always mixed by
 * hand: a press here is a note of what was done, and nothing is sent. Either tank of a pair may go first.
 *
 * How full a tank is comes from the grower's own marks: the days since its last fill, out of the days a fill usually lasts. So the gallons
 * stand as a starting figure, and the pounds follow whatever is set or typed.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, W = root.LRFWaterFeed, D = root.LRFDosatrons, F = root.LRFFeedView, K = root.LRFWalkLog, E = root.LRFEngine;
  const { h, s, num } = UI;
  const TRIP = 3;   // days after the first Dosatron runs out in which others are worth filling on the same trip
  const PLAN = 'feedtrip|';
  const WIDE = root.matchMedia('(min-width: 2400px)');   // where the next one to fill stands open too
  const start = () => ({ id: '', slot: '', face: '', from: '', done: '', order: null, gallons: {} });
  /** What is on screen. id: the Dosatron picked. done: the one just filled. order: the rows as they stood, so that an answer in one does not move the next from under a thumb. */
  let at = start();
  const notYet = {};   // by Dosatron: the day "Not yet" was pressed, which asks no more until tomorrow

  const book = () => App.state.plan?.lrfNext?.waterFeed || {};
  const list = L => (L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} and ${L[L.length - 1]}`);
  const midnight = () => E.s2d(App.today());
  const dayIn = n => E.addDays(midnight(), n);
  const weekday = (d, how) => d.toLocaleDateString('en-US', { weekday: how });
  const short = d => `${weekday(d, 'short')} ${d.getDate()}`;
  const dated = stamp => new Date(stamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const clock = stamp => new Date(stamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  const inDays = n => (n === 1 ? '1 day' : `${num(n)} days`);
  /** A name inside a sentence. A brand's keeps its capital, and so does the salt named after Epsom. */
  const inLine = name => (/^(?!Epsom)[A-Z][a-z]\D*$/.test(name) ? name[0].toLowerCase() + name.slice(1) : name);
  const tenth = n => Math.round(n * 10) / 10;
  /** Pounds as the scale is set: to a twentieth, and to a hundredth where so little is weighed that a twentieth would show. */
  const pounds = lb => String(+(lb < 2 ? Math.round(lb * 100) / 100 : Math.round(lb * 20) / 20).toFixed(2));
  const sum = L => L.reduce((total, x) => total + x, 0);

  // ── what a tank asks for ──
  const size = t => t.tank.gallons;
  const filledToday = t => t.state === 'full' && E.d2s(new Date(t.at)) === App.today();
  const isFull = m => m.tankStates.every(filledToday);
  const half = m => m.tankStates.some(filledToday) && !isFull(m);
  const brimming = t => t.share > 0.995;
  /** The gallons that fill it. A tank whose level nobody knows is taken as empty, and so is one that must be tipped out first. */
  const room = t => (F.holdsOldMix(t) ? size(t) : t.room);
  /** The least water that may go in: a gallon, or what brings the stock that is left down to a new recipe. */
  const least = t => Math.min(room(t), Math.max(1, Math.ceil((t.least || 0) * 10) / 10));
  const keyOf = (m, t) => `${m.d.id}|${t.slot}`;
  const gallons = (m, t) => (F.holdsOldMix(t) ? size(t) : Math.max(least(t), at.gallons[keyOf(m, t)] ?? room(t)));
  /** What the tank holds once that much water is in it. */
  const holds = (t, water) => (F.holdsOldMix(t) || t.pct == null ? size(t) : Math.min(size(t), size(t) - room(t) + water));
  const weighed = items => Object.values(items || {}).filter(x => x.lb > 0).map(x => ({ name: x.name, lb: x.lb }));
  /** What goes in with that much water: its own mix, or what brings all it then holds to the recipe the grower has said yes to. */
  function weights(m, t, water) {
    const all = holds(t, water);
    return weighed(D.weigh(book(), m.d, t.slot, Math.max(0, Math.round((all - water) * 100) / 100), all));
  }
  const changes = (suggestion, t) => suggestion.recipe.some(x => F.suggestedSlot(x) === t.slot);
  /** What its last fill put in: the water, and the pounds off the shelf. */
  function lastFill(t) {
    const fill = W.lastMix(book(), t.tank.id)?.chosen;
    return fill ? { water: tenth(D.wentIn(fill)), items: weighed(fill.items) } : null;
  }

  // ── which one leads, and the order of the rest ──
  const rank = m => (!m.hasStrength ? 1e6 : m.emptySlots.length ? -1 : m.daysToFill == null ? 1e5 : m.daysToFill);
  function read(ctx) {
    const all = D.seen(book(), App.state.plan, App.shows()).map(F.model), ids = all.map(m => m.d.id);
    if (!at.order || at.order.length !== ids.length || at.order.some(id => !ids.includes(id))) at.order = all.slice().sort((x, y) => rank(x) - rank(y)).map(m => m.d.id);
    const models = at.order.map(id => all.find(m => m.d.id === id)), free = models.filter(m => m.d.id !== at.done && m.hasStrength);
    const lead = models.find(m => m.d.id === at.id) || free.find(half) || free[0] || models[0] || null;
    const done = models.find(m => m.d.id === at.done && m !== lead && isFull(m)) || null;
    const phone = P.onPhone(), next = (WIDE.matches && !phone && models.find(m => m !== lead && m.hasStrength && !isFull(m) && !asksFilled(m))) || null;
    return { ctx, models, lead, next, done, rest: models.filter(m => m !== lead && m !== next), shut: !!App.windowState(), phone };
  }
  /** Its days have run out by the count, but nobody has said that it is empty: filled and not marked, or near its end. */
  const asksFilled = m => m.hasStrength && !m.emptySlots.length && m.tankStates.some(t => t.daysToFill === 0) && !half(m) && notYet[m.d.id] !== App.today() && !m.tankStates.some(F.holdsOldMix);

  // ── words ──
  /** What stands in the beds it feeds today: "Peppers, in bags"; '' where nothing does. */
  function crops(m, most) {
    const eng = App.state.engine, today = midnight(), beds = m.feeds.beds.map(b => ({ b, rows: eng.cropsAt(b.id, today) })).filter(x => x.rows.length);
    const names = [...new Set(beds.flatMap(x => x.rows.map(r => UI.cropName(eng.crop(r.planting.cropId).name))))];
    if (!names.length) return '';
    return `${names.length > most ? `${num(names.length)} crops` : list(names.map((x, i) => (i ? inLine(x) : x)))}${beds.every(x => root.LRFCore.methodOf(x.b) === 'bag') ? ', in bags' : ''}`;
  }
  const stock = m => (m.pair ? crops(m, 2) || D.FORMULAS[m.d.formula]?.name || '' : book().products?.[m.d.productId]?.name || '');
  const todo = m => m.tankStates.filter(t => !filledToday(t));
  const dueIn = m => (half(m) ? 0 : m.daysToFill);
  const by = n => (n === 0 ? 'today' : n === 1 ? 'by tomorrow' : `by ${weekday(dayIn(n), 'long')}`);
  const SOON = 2;
  function title(m) {
    const left = todo(m), n = dueIn(m), name = m.d.name;
    if (!m.hasStrength) return name;
    if (!left.length) return `${m.pair ? `Both ${name} tanks are` : `${name} is`} ${m.tankStates.every(brimming) ? 'full' : 'filled'}`;
    return n == null || n > SOON ? name : `Fill ${!m.pair ? name : left.length > 1 ? `both ${name} tanks` : `${name} tank ${left[0].index}`} ${by(n)}`;
  }
  /** When it runs out, in the words of a row: null where its days are not known, with why. */
  function when(m) {
    if (!m.hasStrength) return { why: 'Strength not set' };
    if (m.emptySlots.length) return { days: m.emptySlots.length < m.tankStates.length ? `Tank ${m.emptySlots[0] === 'a' ? 1 : 2} is empty` : 'Empty', on: '' };
    if (m.daysToFill == null) {
      const marked = m.tankStates.map(t => t.at).filter(Boolean).sort();
      return { why: marked.length ? `Filled ${dated(marked[0])}` : 'Not filled yet' };
    }
    return { days: m.daysToFill ? inDays(m.daysToFill) : 'Today', on: m.daysToFill ? short(dayIn(m.daysToFill)) : '' };
  }
  /** What the crop goes without while a tank stands empty; '' while none does. */
  function missing(m) {
    if (!m.emptySlots.length) return '';
    if (m.emptySlots.length === m.tankStates.length) return 'Plain water goes out until it is filled.';
    if (m.emptySlots[0] === 'b') return 'No potassium, phosphorus or magnesium until tank 2 is filled.';
    const share = D.nitrogenWithout(book(), m.d, 'a');
    return `No calcium${share == null ? '' : `, and only ${Math.round(share * 100)}% of the nitrogen,`} until tank 1 is filled.`;
  }
  /** Under the name of the one that leads: why it leads or when it is due, then what it feeds. */
  function about(m) {
    const lacks = missing(m), n = dueIn(m), grows = crops(m, 3) || m.feeds.text, w = when(m);
    const due = lacks ? h('b', { 'data-tone': 'hot' }, lacks) : !todo(m).length || (n != null && n <= SOON) ? null : w.days ? `Runs out in about ${w.days}, on ${w.on}.` : !m.hasStrength ? null
      : w.why === 'Not filled yet' ? 'Not marked filled yet. Mark it when you fill it, and its days are counted from there.'
      : `${w.why}. How long a tank lasts is known after its next fill, or once it is marked empty.`;
    return [due, due ? ' ' : null, grows];
  }

  // ── what a press does ──
  const go = more => {
    Object.assign(at, more);
    at.order = null;
  };
  function pick(v, id) {
    go({ id, slot: '', from: at.face === 'all' ? 'all' : '', face: 'fill', done: '' });
    v.ctx.redraw();
    document.getElementById('waterView').scrollTop = 0;
  }
  function filled(v, m, t) {
    const water = gallons(m, t), was = { ...at, gallons: { ...at.gallons } };
    const rest = todo(m).filter(x => x !== t);
    delete at.gallons[keyOf(m, t)];
    const id = m === v.next ? v.lead.d.id : rest.length ? m.d.id : '';
    go({ id, slot: rest[0]?.slot || '', done: rest.length ? '' : m.d.id });
    const how = F.holdsOldMix(t) ? { left: { [t.slot]: 0 } } : { water: { [t.slot]: { added: water, byDays: t.pct == null ? null : size(t) - room(t) } } };
    if (!F.fill(m, [t.slot], how)) at = was;
    v.ctx.redraw();
  }
  function undo(v, m, t) {
    go({ id: m.d.id, slot: t.slot, done: '', face: 'fill' });
    F.unfill(m, [t.slot]);
    v.ctx.redraw();
  }
  /** The tank filled last, which is the one an Undo of the whole takes back first. */
  const latest = m => m.tankStates.slice().sort((x, y) => String(y.at).localeCompare(String(x.at)))[0];
  const line = (words, press, more) => P.key(words, press, { look: 'line', ...more });

  // ── one tank ──
  /** bare: too small to carry words. */
  function drawn(m, t, tall, bare) {
    const words = t.pct == null ? '–' : t.pct < 100 ? `${t.pct}%` : 'full';
    return F.unit({ width: tall * 74 / 206, pct: t.pct, words: bare ? '' : words, size: 20 * 206 / tall, liquidColor: F.liquid(m, t),
      ariaLabel: `${m.d.name}${m.pair ? `, tank ${t.index}` : ''}: ${t.pct == null ? 'level not known' : words}` });
  }
  /** A tank by itself, small. A pair's two stand side by side, so each is narrower. */
  function pail(m, t, wide, pct = t.pct) {
    const y = 50 - 46 * (pct || 0) / 100, k = (50 - y) * 3.5 / 50;
    return s('svg', { viewBox: '0 0 44 54', width: wide, 'aria-hidden': 'true' }, s('path', { d: 'M2 3H42L38 51H6Z', fill: '#eef2ef', stroke: '#a9b5ae' }),
      pct > 0 ? s('path', { d: `M${6 - k} ${y}H${38 + k}L37.5 50H6.5Z`, fill: F.liquid(m, { ...t, pct }) }) : null);
  }
  const pails = m => h('span.np-w-pails', m.tankStates.map(t => pail(m, t, m.pair ? 20 : 26)));
  /**
   * The gallons and the pounds of one tank, which are worked out again as the figure is set, with nothing drawn afresh under the thumb.
   * Gives { value, box (minus, figure, plus), says (what those gallons do), rows (the pounds), key(…) (its fill), full, use }.
   */
  function mixing(v, m, t) {
    const label = m.pair ? `Water for tank ${t.index}` : 'Water to add', most = size(t), fewest = least(t), usual = room(t), old = F.holdsOldMix(t);
    let water = gallons(m, t);
    const says = h('p.np-w-said'), rows = h('div.np-w-lbs'), after = h('span.np-w-after', { 'aria-hidden': 'true' });
    const use = P.key('Use', () => input.blur(), { look: 'go', hook: 'tk-use' });
    const known = t.pct != null || t.state === 'empty';
    function show() {
      const to = Math.round(((t.pct || 0) / 100 + water / most) * 100);
      says.textContent = `${v.phone ? 'of water' : 'Water to add'}, ${!old && known ? `fills it${to < 100 ? ` to ${to}%` : ''}` : water < most ? `in a tank of ${num(most, 1)}` : 'a full tank'}`;
      const was = water === usual ? [] : weights(m, t, usual);
      const before = name => was.find(x => x.name === name);
      rows.replaceChildren(...weights(m, t, water).map(x => h('p', { dataset: { hook: 'tk-weight', product: x.name } }, h('b', x.name), h('strong', pounds(x.lb), h('small', 'lb'), before(x.name) ? h('i', `was ${pounds(before(x.name).lb)}`) : null))));
      after.replaceChildren(pail(m, { ...t, state: 'full' }, 68, Math.min(100, to)));
      use.textContent = `Use ${num(water, 2)} gal`;
      minus.disabled = v.shut || old || water <= fewest;
      plus.disabled = v.shut || old || water >= most;
      if (m === v.lead) v.asked?.(t, water);
    }
    function set(n) {
      water = Math.max(fewest, Math.min(most, n));
      if (water === usual) delete at.gallons[keyOf(m, t)];
      else at.gallons[keyOf(m, t)] = water;
      show();
    }
    const write = () => {
      input.value = String(+water.toFixed(2));
      input.dispatchEvent(new Event('input'));
    };
    const step = way => {
      set(tenth(water + way));
      write();
    };
    const minus = P.key('', () => step(-1), { icon: 'minus', look: 'line', big: true, label: `Less: ${label}` }), plus = P.key('', () => step(1), { icon: 'plus', look: 'line', big: true, label: `More: ${label}` });
    const figure = P.figure(label, +water.toFixed(2), 'gal', { set: () => write(), hint: '0' }), input = figure.querySelector('input');
    input.dataset.hook = 'tk-gallons';
    input.disabled = v.shut || old;
    input.addEventListener('input', () => {
      if (Number(input.value) > 0) set(Number(input.value));
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') input.blur();
    });
    const full = line('Full tank', () => {
      set(known && !old ? usual : most);
      write();
      input.blur();
    }, { hook: 'tk-full' });
    // the figure stays in hand until the key is let go, or the page would close up under the press
    for (const key of [full, use]) key.addEventListener('pointerdown', e => e.preventDefault());
    show();
    const turn = t.oldRatio && t.oldRatio !== m.d.ratio ? `Turn its scale from 1:${num(t.oldRatio)} to 1:${num(m.d.ratio)} as you fill it.` : '';
    const words = old ? 'Tipped out and filled' : m.pair ? `Tank ${t.index} is filled` : 'It is filled';
    return { box: h('div.np-w-gal', { role: 'group', 'aria-label': label }, minus, figure, plus), says, rows, after, full, use,
      old: old || turn ? h('p.np-w-old', { dataset: { hook: 'tk-old' } }, [old ? `${t.oldRatio ? 'It holds another mix.' : 'What is left is too strong for the new recipe.'} Use it up or tip it out first.` : '', turn].filter(Boolean).join(' ')) : null,
      key: look => P.key(words, () => filled(v, m, t), { look, big: true, shut: v.shut, hook: 'tk-filled' }) };
  }
  /** What shows best how long a tank lasts. A mark just made can be taken back where it was made. */
  function dryKey(v, m, t) {
    if (t.state === 'unknown') return null;
    if (t.state === 'empty') return F.undoes(`Empty · ${m.d.name}${m.pair ? `, tank ${t.index}` : ''}`) ? P.key('Undo', () => App.undo(), { look: 'quiet', hook: 'tk-undo-empty' }) : null;
    return P.key('Mark empty', () => {
      go({ id: m.d.id, slot: t.slot });
      F.markEmpty(m, t.slot);
      v.ctx.redraw();
    }, { look: 'quiet', shut: v.shut, hook: 'tk-empty', label: `Mark ${m.pair ? `tank ${t.index}` : m.d.name} empty` });
  }
  const tick = () => h('i.np-w-tick', P.icon('tick'));
  const undoKey = (v, m, t, more) => line('Undo', () => undo(v, m, t), { shut: v.shut, hook: 'tk-undo', label: `Undo: ${m.pair ? `tank ${t.index}` : m.d.name} is filled`, ...more });

  // ── a computer's page ──
  function pan(v, m, t, main) {
    const done = filledToday(t), mix = done ? null : mixing(v, m, t), last = done ? lastFill(t) : null;
    return h('div.np-w-pan', { dataset: { hook: 'tk-tank', slot: t.slot }, 'data-one': !m.pair },
      h('header', m.pair ? h('h3', `Tank ${t.index}`) : null, done ? null : dryKey(v, m, t)),
      h('div.np-w-mix', drawn(m, t, v.done ? 320 : 366), done
        ? h('div', h('p.np-w-said', 'Water added'), h('p.np-w-added', `${num(last.water, 1)} `, h('small', 'gal')), h('div.np-w-lbs', last.items.map(x => h('p', h('b', x.name), h('strong', pounds(x.lb), h('small', 'lb'))))))
        : h('div', mix.says, mix.box, mix.old, mix.rows)),
      done ? h('footer.np-w-is-full', tick(), h('b', `Filled at ${clock(t.at)}`), undoKey(v, m, t)) : h('footer', mix.key(main ? 'go' : 'line')));
  }
  /** Whether a recipe only adds to what is weighed now, or takes something down. */
  const adds = sug => sug.recipe.every(x => x.lbPerGal > 0);
  /** Scout's question stands beside the fill and never holds it up: refused in one press, as it is taken. */
  function asked(v, m) {
    const sug = m.pendingSuggestion, crest = document.querySelector('#pmark svg')?.cloneNode(true) || null;
    const box = (words, note, keys) => h('section.np-card.np-w-scout', { 'aria-label': 'Scout', dataset: { hook: 'tk-scout' } }, crest, h('p', h('b', words), note ? h('small', note) : null), h('div', keys));
    if (!sug) {
      const fresh = ['approved', 'declined'].find(fate => F.undoes(F.answerLabel(m, fate))), said = m.acceptedSuggestion ? 'approved' : fresh === 'declined' ? fresh : '';
      if (!said) return null;
      return box(said !== 'approved' ? 'Left out of this fill' : adds(m.acceptedSuggestion) ? 'Added to what you weigh' : 'You weigh by the new recipe', '', line(fresh ? 'Undo' : 'Leave it out', () => {
        if (fresh) App.undo();
        else F.answer(m, 'declined');
        v.ctx.redraw();
      }, { shut: v.shut, hook: 'tk-scout-undo' }));
    }
    const slots = [...new Set(sug.recipe.map(F.suggestedSlot))], words = h('span');
    // where one of its tanks was filled today nothing is to be added there now, so the question is put for a full tank
    const more = adds(sug) && !m.tankStates.some(t => slots.includes(t.slot) && filledToday(t));
    const full = Object.fromEntries(m.tankStates.map(t => [t.slot, holds(t, gallons(m, t))]));
    const tankOf = x => m.d.tanks[F.suggestedSlot(x)].gallons;
    const say = () => {
      words.textContent = more ? `Add ${list(sug.recipe.map(x => `${inLine(x.product)}, ${pounds(x.lbPerGal * full[F.suggestedSlot(x)])} lb`))}?`
        : `Change ${list(sug.recipe.map(x => `${inLine(x.product)} from ${pounds(x.from * tankOf(x))} to ${pounds(x.to * tankOf(x))} lb`))} in a full tank?`;
    };
    v.asked = (t, now) => {
      full[t.slot] = holds(t, now);
      say();
    };
    say();
    const answer = fate => {
      F.answer(m, fate);
      v.ctx.redraw();
    };
    return box(words, [m.pair ? `Tank ${slots.map(slot => (slot === 'a' ? 1 : 2)).join(' and ')}.` : '', sug.backsIt].filter(Boolean).join(' '),
      [P.key('Not now', () => answer('declined'), { shut: v.shut, hook: 'tk-scout-no' }), line(more ? 'Add it' : 'Change it', () => answer('approved'), { shut: v.shut, hook: 'tk-scout-yes' })]);
  }
  /** One of the others: when it runs out, and a press puts it in the lead. One whose days have run out asks instead. */
  function row(v, m, first) {
    const w = when(m), name = h('span', h('b', m.d.name), ' ');
    if (asksFilled(m) && !first) {
      const ask = h('small', { 'data-tone': 'hot' }, v.phone ? 'Filled?' : 'Did you fill it?');
      name.append(ask);
      return h('li.np-w-out', { dataset: { hook: 'tk-row', dosatron: m.d.id } }, pails(m), name, h('div.np-w-answers',
        line('Not yet', () => {
          notYet[m.d.id] = App.today();
          v.ctx.redraw();
        }, { hook: 'tk-not-yet', label: `Not yet: ${m.d.name}` }),
        line('Yes', () => {
          F.fill(m, m.tankStates.filter(t => t.daysToFill === 0).map(t => t.slot), { water: Object.fromEntries(m.tankStates.map(t => [t.slot, { added: size(t), byDays: 0 }])) });
          v.ctx.redraw();
        }, { shut: v.shut, hook: 'tk-yes', label: `Yes, ${m.d.name} is filled` })));
    }
    if (first) name.append(h('small', first));
    else if (stock(m)) name.append(h('small', stock(m)));
    if (first) return h('li.np-w-out', { dataset: { hook: 'tk-row', dosatron: m.d.id } }, pails(m), name, P.key('Fill', () => pick(v, m.d.id), { look: 'go', hook: 'tk-lead', label: `Fill ${m.d.name}` }));
    return h('li', { dataset: { hook: 'tk-row', dosatron: m.d.id } }, h('button.np-w-out', { type: 'button', onclick: () => pick(v, m.d.id) }, pails(m), name,
      h('span.np-w-when', w.days ? [h('b', { 'data-tone': m.emptySlots.length ? 'hot' : null }, w.days), w.on ? h('small', w.on) : null] : h('small', w.why)), P.icon('right')));
  }
  /** Over the other ones: what puts them in their order, once any tank has been marked. */
  const others = L => (L.some(m => m.daysToFill != null) ? 'Runs out next' : 'The others');
  const rows = (v, L, lead) => h('ul.np-w-out-rows', { 'aria-label': others(L) }, L.map((m, i) => row(v, m, i === 0 ? lead : '')));

  /** The Dosatrons that run out within a few days of each other, filled on one trip: what to bring for them on that day. */
  function trip(v) {
    const due = v.models.filter(m => m.hasStrength && !m.emptySlots.length && m.daysToFill > 0), first = Math.min(...due.map(m => m.daysToFill)), go = due.filter(m => m.daysToFill <= first + TRIP);
    if (go.length < 2) return null;
    const bring = {};
    for (const m of go) for (const t of m.tankStates) {
      const then = t.usual ? Math.max(0, t.share - (t.elapsed + first) / t.usual) : 0;
      const left = D.leastWater(book(), m.d, t.slot, size(t) * then) === null ? 0 : size(t) * then;
      if (then < 1) for (const x of weighed(D.weigh(book(), m.d, t.slot, left))) bring[x.name] = (bring[x.name] || 0) + x.lb;
    }
    const day = dayIn(first), loads = Object.entries(bring).sort((x, y) => y[1] - x[1]).map(([name, lb]) => `${num(Math.ceil(lb - 1e-9))} lb of ${inLine(name)}`);
    const own = K.tasks(book()).filter(x => x.id.startsWith(PLAN)), there = own.find(x => !x.done), date = E.d2s(day);
    const text = `Fill ${list(go.map(m => m.d.name))}. Bring ${list(loads)}.`, id = there ? there.id : `${PLAN}${own.length + 1}`;
    const keep = () => v.ctx.save(K.task(book(), { id, text, date: App.today(), due: date, at: new Date().toISOString() }), `On To do: ${text}`);
    const COUNT = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    return h('footer', { dataset: { hook: 'tk-trip' } }, h('p', h('b', `${short(day)}, ${COUNT[go.length] || num(go.length)} in one trip`), h('small', loads.map((x, i) => [i ? (i < loads.length - 1 ? ', ' : ' and ') : '', h('span.np-w-load', x)]), ' to bring')),
      there?.text === text && there.due === date ? h('strong.np-w-ok', P.icon('tick'), 'On To do') : line(there ? 'Change it on To do' : 'Plan it', keep, { shut: v.shut, hook: 'tk-plan' }));
  }
  /** The day it is due again once it is full, by its usual days; '' while those are not known. */
  function nextFill(m) {
    const days = m.tankStates.map(t => t.days);
    return days.every(Boolean) ? short(E.addDays(new Date(latest(m).at), Math.min(...days))) : '';
  }
  const offShelf = m => `${pounds(sum(m.tankStates.filter(filledToday).flatMap(t => lastFill(t).items.map(x => x.lb))))} lb`;

  const tanksWords = v => {
    const ratios = new Set(v.models.map(m => m.d.ratio)), sizes = new Set(v.models.flatMap(m => m.tankStates.map(size))), n = v.models.length;
    return `${num(n)} ${n === 1 ? 'Dosatron' : 'Dosatrons'}${ratios.size === 1 ? ` at 1:${num([...ratios][0])}` : ''}${sizes.size === 1 ? `, ${num([...sizes][0], 1)} gallon tanks` : ''}`;
  };
  const recipesKey = (v, look) => P.key('Recipes and stock', () => v.ctx.recipes(v.lead?.d.id), { look, hook: 'tk-recipes' });
  const unset = (v, m) => h('div.np-w-unset', { dataset: { hook: 'tk-unset' } }, drawn(m, m.tankStates[0], v.phone ? 200 : 300), h('p', 'Its strength is not set, so there is nothing to weigh yet.'),
    v.phone ? h('p.np-w-said', 'Set it on a computer, on Feed.') : P.key('Set it up', () => v.ctx.setup(m.d.id), { look: 'go', big: true, shut: v.shut, hook: 'tk-setup' }));
  function none(v) {
    return h('section.np-card.np-w-none-yet', { dataset: { hook: 'tk-none' } }, h('p', v.phone ? 'No Dosatron is set up yet. Set one up on a computer, on Feed.' : 'No Dosatron is set up yet. Once one is, what to weigh for each tank stands here.'),
      v.phone ? null : P.key('Set up a Dosatron', () => v.ctx.first(), { look: 'go', big: true, shut: v.shut, hook: 'dv-first' }));
  }
  function desk(v) {
    const m = v.lead, head = P.head('Water', { tabs: v.ctx.tabs, view: 'Feed', open: v.ctx.open, keys: m ? [h('span', tanksWords(v)), recipesKey(v, 'white')] : null });
    if (!m) return [head, none(v)];
    const trips = trip(v), scout = m.hasStrength ? asked(v, m) : null;
    const card = (x, main) => h('section.np-card.np-w-fill', { 'aria-label': title(x), dataset: { hook: 'tk-lead-card', dosatron: x.d.id } }, h('header', h('h2', UI.named(title(x), [x.d.name])), h('p', about(x))),
      x.hasStrength ? h('div.np-w-pans', x.tankStates.map(t => pan(v, x, t, t === main))) : unset(v, x));
    return [head,
      v.done ? h('section.np-card.np-w-both', { dataset: { hook: 'tk-both' } }, h('div', v.done.tankStates.map(t => drawn(v.done, t, 92, true))),
        h('p', h('b', title(v.done)), h('small', [nextFill(v.done) ? `Next fill about ${nextFill(v.done)}.` : '', `${offShelf(v.done)} taken off the shelf.`].filter(Boolean).join(' '))), undoKey(v, v.done, latest(v.done), { big: true })) : null,
      h('div.np-w-feed', { 'data-alone': !v.rest.length && !scout, 'data-two': !!v.next },
        card(m, todo(m)[0]), v.next ? card(v.next) : null,
        h('div.np-w-feed-side', scout, v.rest.length ? h('section.np-card.np-w-outs', { 'aria-label': others(v.rest) }, h('header', h('h3', others(v.rest))), rows(v, v.rest), trips) : null))];
  }

  // ── a phone's: the tank in hand fills the screen ──
  /** Back to the list from a tank opened there, back to the tank from the list opened over it, and else to Water. */
  const back = v => () => {
    if (at.face === 'fill' && at.from === 'all') go({ face: 'all', from: '', id: '', done: '' });
    else if (at.face === 'all' && at.from) go({ face: 'fill', id: at.from, from: '' });
    else return v.ctx.open('This week');
    v.ctx.redraw();
  };
  const allKey = (v, m) => (v.models.length > 1 ? P.key(`All ${num(v.models.length)}`, () => {
    go({ face: 'all', from: at.from === 'all' ? '' : m.d.id, id: '', done: '' });
    v.ctx.redraw();
  }, { look: 'white', hook: 'tk-all' }) : null);
  /** What to do, under the name in the head. */
  function doing(m) {
    const n = dueIn(m), left = todo(m), w = when(m);
    if (!left.length) return `Filled at ${clock(latest(m).at)}`;
    return n != null && n <= SOON ? `Fill ${!m.pair ? 'it' : left.length > 1 ? 'both tanks' : `tank ${left[0].index}`} ${by(n)}` : w.days ? `Runs out in about ${w.days}, ${w.on}` : w.why;
  }
  function phoneAll(v) {
    const m = v.lead, lead = !m.hasStrength || !todo(m).length ? '' : doing(m).replace(' tanks', ''), trips = trip(v);
    return [P.phoneHead(v.models.length > 1 ? `All ${num(v.models.length)} Dosatrons` : UI.own(m.d.name), { note: others(v.models) === 'The others' ? 'None marked filled yet' : 'the first to run out on top', back: back(v) }),
      h('section.np-card.np-w-outs', { 'aria-label': 'Every Dosatron' }, rows(v, [m, ...v.rest], lead), trips), recipesKey(v, 'white')];
  }
  function phoneDone(v, m) {
    const rest = v.models.filter(x => x !== m);
    return [P.phoneHead(UI.own(m.d.name), { note: doing(m), back: back(v), keys: allKey(v, m) }),
      h('section.np-card.np-w-both', { dataset: { hook: 'tk-both' } }, h('div', m.tankStates.map(t => drawn(m, t, 200))), h('div', h('p', h('b', `${m.pair ? 'Both are' : 'It is'} ${m.tankStates.every(brimming) ? 'full' : 'filled'}`), nextFill(m) ? h('small', `Next about ${nextFill(m)}`) : null), undoKey(v, m, latest(m), { big: true }))),
      h('section.np-card.np-w-off-shelf', h('p', 'Taken off the shelf'), h('b', offShelf(m))),
      rest.length ? [h('h3.np-w-said', others(rest)), h('section.np-card.np-w-outs', rows(v, rest))] : recipesKey(v, 'white')];
  }
  function phoneFill(v) {
    const m = v.lead, head = P.phoneHead(UI.own(m.d.name), { note: m.hasStrength ? doing(m) : 'Strength not set', back: back(v), keys: allKey(v, m) });
    if (!m.hasStrength) return [head, h('section.np-card', unset(v, m)), v.models.length > 1 ? null : recipesKey(v, 'white')];
    const t = m.tankStates.find(x => x.slot === at.slot) || todo(m)[0] || m.tankStates[0], done = filledToday(t), last = done ? lastFill(t) : null, scout = m.pendingSuggestion && !changes(m.pendingSuggestion, t) ? null : asked(v, m), mix = done ? null : mixing(v, m, t), lacks = missing(m);
    const tabs = m.pair ? P.segment(m.d.name, m.tankStates.map(x => [x.slot, [filledToday(x) ? tick() : null, `Tank ${x.index}`]]), t.slot, slot => {
      at.id = m.d.id;
      at.slot = slot;
      v.ctx.redraw();
    }) : null;
    const lines = done ? last.items.length : weights(m, t, room(t)).length;
    return [head, tabs, lacks ? h('p.np-w-lacks', { 'data-tone': 'hot' }, lacks) : null,
      h('section.np-card.np-w-hand-tank', { 'aria-label': m.pair ? `Tank ${t.index}` : m.d.name, 'data-snug': !!scout || lines > 2, dataset: { hook: 'tk-tank', slot: t.slot } }, drawn(m, t, scout || lines > 2 ? 228 : lines > 1 ? 260 : 300), mix?.after || null,
        h('div', mix?.old, done ? h('div.np-w-lbs', last.items.map(x => h('p', h('b', x.name), h('strong', pounds(x.lb), h('small', 'lb'))))) : mix.rows)),
      scout,
      done ? h('section.np-card.np-w-is-full', tick(), h('b', `Filled at ${clock(t.at)}`), undoKey(v, m, t)) : h('section.np-card.np-w-hand-gal', mix.box, mix.says, h('div.np-w-gal-keys', mix.full, mix.use)),
      h('div.np-w-dry', done ? null : dryKey(v, m, t), v.models.length > 1 ? null : recipesKey(v, 'quiet')),
      done ? null : h('div.np-w-foot', mix.key('go'))];
  }
  function phonePage(v) {
    if (!v.lead) return [P.phoneHead('Feed', { back: back(v) }), none(v)];
    if (!at.face) at.face = v.lead.hasStrength && (dueIn(v.lead) ?? 9) <= 0 ? 'fill' : 'all';
    if (at.face === 'all') return phoneAll(v);
    const done = v.models.find(m => m.d.id === at.done && isFull(m));
    return done ? phoneDone(v, done) : phoneFill(v);
  }

  /** ctx: { tabs, open(page), recipes(id), setup(id), first(), redraw(), save(book, label) }. */
  function render(host, ctx) {
    const v = read(ctx), held = root.LRFDosatronView.focused(host);
    host.toggleAttribute('data-phone', v.phone);
    host.replaceChildren(h('div.np-w-tanks', v.phone ? phonePage(v) : desk(v)));
    held();
  }
  /** The Dosatron another page names is the one that leads. */
  function select(id) {
    at = { ...start(), id: id || '', face: id ? 'fill' : '' };
  }
  App.on('view', () => {
    if (App.state.view !== 'water') at = start();
  });
  WIDE.addEventListener('change', () => {
    if (App.state.view === 'water') root.LRFWaterView.render();
  });

  root.LRFTanksView = { render, select };
})(window);
