/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* "Worked by hand" (#824): the doors of each greenhouse, marked by the grower on a house's Controls and said in one line on All houses.
 * The kept drawing: docs/design/proposals/1046-824 on design/climate-setup-and-by-hand. Nothing here is sent to a controller, and no
 * door is ever supposed to have moved. What a door does to cooling, gas and damp is #1118. The shade cloth's line (#1117) goes under the
 * doors' in card(), and its changes go in the same record with kind 'cloth'.
 *
 * The record is plan.lrfNext.houses[house].log = { [id]: { at, kind: 'door', end, far, by: 'hand' } }, far 0, 0.5 or 1: his presses, every
 * one, and nothing else. One key a press, so two devices keep both (js/merge.js). What the usual door day says is worked out from Setup
 * whenever it is read and never written, so a guess can never stand in the record against his word. Which of the two a door stands by is
 * settled in one place, LRFCore.doorContext.
 *
 * start(view): { card(house), lines(house, host, go), open(house) }. view: App, saved() (plan.lrfNext.houses), write(houses, label),
 * record(id) (js/housecontrols.js), name(house), wind() ({ gust } or null), low() ({ v } or null), high() (today's high outside, or
 * null), setup(house).
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const Core = () => (node ? require('./farmcore.js') : root.LRFCore);
  const KEPT = 500;   // presses a door, the newest: about two seasons of them. By door, so that one never pushes out the other's last word
  const GUST = 35, COLD = 40;
  const FAR = [[0, 'Shut'], [0.5, 'Half'], [1, 'Open']];
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

  const day = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const atHour = (ms, h, back = 0) => { const d = new Date(ms); d.setDate(d.getDate() - back); d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0); return d.getTime(); };

  /** The doors a house has, by end: two where Setup counts two, else the one at the south. */
  const endsOf = r => (r && r.gear && r.gear.doors && r.gear.doors.n === 1 ? ['south'] : ['north', 'south']);
  const netted = r => !!(r && r.gear && r.gear.net && r.gear.net.by !== 'none');
  const sized = r => { const d = r && r.gear && r.gear.doors; return !!d && Number.isFinite(d.wide) && Number.isFinite(d.high); };

  /** The presses in the record that can be read, each with its id, the newest first. Two in one instant: the wider open. */
  const pressesOf = log => Object.entries(isObj(log) ? log : {}).filter(([, c]) => isObj(c) && c.kind === 'door' && c.by === 'hand' && Number.isFinite(Date.parse(c.at)) && FAR.some(f => f[0] === c.far))
    .map(([id, c]) => ({ end: c.end, far: c.far, at: Date.parse(c.at), id })).sort((a, b) => b.at - a.at || b.far - a.far || (a.id < b.id ? 1 : -1));

  /** The last change the usual door day makes to a door by `now`: { at, far }, or null where it says nothing. It opens on a day known to be
   * over its heat, and its shut hour comes every day. In its open hours, on a day not known to be warm or cool, it says nothing. */
  function usualSays(usual, end, now, high, known) {
    if (!usual || usual.set !== true || !(usual.c > usual.o) || (usual.which !== 'Both' && String(usual.which).toLowerCase() !== end)) return null;
    const open = atHour(now, usual.o), shut = atHour(now, usual.c);
    if (now >= shut) return { at: shut, far: 0 };
    if (now < open) return { at: atHour(now, usual.c, 1), far: 0 };
    if (high > usual.t) return { at: open, far: usual.far === 'Half' ? 0.5 : 1 };
    return known && Number.isFinite(high) ? { at: atHour(now, usual.c, 1), far: 0 } : null;
  }

  /** Each door as it stands, by the farm model's rule (LRFCore.doorContext). record: the house as Setup has it; log: its record; high, low,
   * gust: today's high and tonight's low outside and the strongest gust of the next day, each null where it is not known. */
  function read(record, log, { now, high, low, gust }) {
    const ends = endsOf(record), presses = pressesOf(log), known = Number.isFinite(low) && Number.isFinite(gust), changes = [];
    const windy = Number.isFinite(gust) && gust >= GUST, cold = Number.isFinite(low) && low < COLD;
    for (const end of ends) {
      const hand = presses.find(c => c.end === end), usual = usualSays(record.gear && record.gear.usual, end, now, high, known);
      if (hand) changes.push({ ...hand, at: Math.min(hand.at, now), house: record.id, source: 'manual' });   // another device's clock may run ahead
      if (usual) changes.push({ ...usual, end, house: record.id, source: 'schedule' });
    }
    const context = Core().doorContext({ house: record.id, ends, at: now, windWarning: windy, lowF: cold ? low : undefined, forecast: known, changes });
    const doors = context.states.map(s => ({ end: s.end, known: s.open !== null, far: s.open === null ? 0 : s.far, by: s.source === 'manual' ? 'hand' : s.source ? 'usual' : '', since: s.since, id: s.id, counted: !!s.override }));
    return { doors, known: doors.some(d => d.known), open: doors.filter(d => d.far > 0).map(d => d.end), held: doors.filter(d => d.counted).map(d => d.end), windy, cold };
  }

  const names = (list, all) => (list.length > 1 ? 'both doors' : all === 1 ? 'the door' : `the ${list[0]} door`);
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const state = f => (f === 1 ? 'open' : f ? 'half open' : 'shut');

  /** What to do about the doors, or null: only where one is marked open and wind or a cold night is forecast. */
  function advice(seen, { low, gust }) {
    if (!seen.open.length || !(seen.windy || seen.cold)) return null;
    const why = [seen.cold ? `${Math.round(low)} °F forecast tonight.` : '', seen.windy ? `Gusts to ${Math.round(gust)} mph forecast.` : ''].filter(Boolean).join(' ');
    return { ends: seen.open, say: 'Shut ' + names(seen.open, seen.doors.length), why, figure: seen.cold ? 'Gas' : 'Wind', effect: seen.cold ? 'the house can hold its heat' : 'stays out of the house' };
  }

  /** The doors in a few words, for All houses. */
  function words(seen) {
    const d = seen.doors;
    if (d.length === 1) return `Door: ${d[0].known ? state(d[0].far) : 'not marked'}`;
    if (d.every(x => x.known && x.far === d[0].far)) return 'Doors: both ' + state(d[0].far);
    return 'Doors: ' + d.map(x => `${x.end} ${x.known ? state(x.far) : 'not marked'}`).join(', ');
  }

  /** The record with a press in it, after every press on that door it holds. The newest KEPT of each door stay. */
  function pressed(log, end, far, now, id) {
    const before = pressesOf(log).filter(c => c.end === end), out = { ...(isObj(log) ? log : {}) };
    out[id] = { at: new Date(before.length ? Math.max(now, before[0].at + 1) : now).toISOString(), kind: 'door', end, far, by: 'hand' };
    for (const c of before.slice(KEPT - 1)) delete out[c.id];
    return out;
  }

  // ───────────────────────────── on the page ─────────────────────────────
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const nb = s => s.replace(/(\d) (°F|am|pm|mph)/g, '$1\u00a0$2');
  const clock = ms => { const d = new Date(ms), h = d.getHours(), m = d.getMinutes(); return ((h + 11) % 12 + 1) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? ' am' : ' pm'); };
  const since = (d, now) => (!d.known ? 'not marked' : `${d.by === 'hand' ? 'you' : 'usual day'}, ${day(d.since) === day(now) ? clock(d.since) : MON[new Date(d.since).getMonth()] + ' ' + new Date(d.since).getDate()}`);

  const line = (d, w) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const ICON = { door: line('M10 12H38', 3.4) + line('M13 17H21V37H13ZM27 17H35V37H27Z', 3), net: line('M13 13H35V35H13ZM20.3 13V35M27.7 13V35M13 20.3H35M13 27.7H35', 2.4) };
  const icon = n => `<svg class="cs-ic" viewBox="0 0 48 48" aria-hidden="true">${ICON[n]}</svg>`;
  const DOWN = `<svg class="cs-way" viewBox="0 0 19 21" aria-hidden="true">${line('M9.5 2V18M2.5 11.5L9.5 18.5L16.5 11.5', 4)}</svg>`;
  const ARCH = 'M3 20V10C5 6 8 4 12 3C16 4 19 6 21 10V20M3 20H21';
  const eqIcon = open => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" class="cl-ico"><path d="${ARCH}${open ? 'M8 20V11H5.5M16 20V11H18.5' : 'M8 20V11H16V20M12 11V20'}"/></svg>`;
  const PLANT = 'M-7 0C-7 -22 -4 -34 0 -42C4 -34 7 -22 7 0Z';

  /** A doorway with its leaf or leaves, --o of the way open. to: how far the arrows ask it to go, where they do. */
  function picture(leaves, o, to, green) {
    const W = 36.8, arrow = (x, left) => `<path class="dw-ar" d="M${x + (left ? 9 : -9)} 52H${x + (left ? -9 : 9)}M${x + (left ? -3 : 3)} 46L${x + (left ? -9 : 9)} 52L${x + (left ? -3 : 3)} 58"/>`;
    const leaf = s => {
      const x = s < 0 ? 80 - W : 80;
      return `<g class="dw-leaf ${s < 0 ? 'l' : 'r'}"><rect x="${x}" y="15" width="${W}" height="73" fill="#fbfdfc" stroke="#97a59e" stroke-width="1.2"/><path d="M${x + 6} 22H${x + W - 6}V54H${x + 6}Z" fill="#e3ebee"/><path d="M${s < 0 ? 76 : 84} 60v9" stroke="#6b7d7a" stroke-width="2" stroke-linecap="round"/>${to !== null && to !== o ? arrow(x + W / 2, to > o ? s < 0 : s > 0) : ''}</g>`;
    };
    const beyond = green ? [-24, 0, 24].map(x => `<path d="${PLANT}" transform="translate(${80 + x} 88)" fill="#4f8a5c"/>`).join('') : '<path d="M43 80H117" stroke="#b7a67f" stroke-width="3"/>';
    return `<svg viewBox="0 0 160 92" aria-hidden="true"><rect width="160" height="92" fill="#d7e1ee"/><path d="M22 0V88M138 0V88" stroke="#b4c2d2"/><rect y="80" width="160" height="8" fill="#c98f4a"/><rect x="43.2" y="15" width="73.6" height="73" fill="${green ? '#86ad8c' : '#cdbf9f'}"/>${beyond}${leaves > 1 ? leaf(-1) + leaf(1) : leaf(-1) + `<rect x="80" y="15" width="${W}" height="73" fill="#fbfdfc" stroke="#97a59e" stroke-width="1.2"/>`}<path d="M4 12H156" stroke="#7c8a86" stroke-width="3" stroke-linecap="round"/><rect y="88" width="160" height="4" fill="#e2cf9f"/></svg>`;
  }

  function start(view) {
    const { App } = view;
    const mine = new Set(), drawn = {};   // mine: the presses made on this page, which Undo takes back
    let drag = null, pressedByDrag = false;
    const now = () => Date.now();
    const logOf = id => (((view.saved() || {})[id]) || {}).log;
    const outside = () => ({ now: now(), high: view.high(), low: (view.low() || {}).v, gust: (view.wind() || {}).gust });
    function seen(id) {
      const r = view.record(id);
      if (!r || !r.gear || !r.gear.doors) return null;
      const at = outside();
      return { r, at, net: netted(r), ...read(r, logOf(id), at) };
    }
    const put = (id, log, label) => {
      const all = view.saved() || {};
      return view.write({ ...all, [id]: { ...all[id], log } }, label);
    };
    /** A press: always kept, also where the usual day says the same, for only his own word stands against the usual day. */
    function mark(id, end, far) {
      const s = seen(id);
      if (!s || s.net || !s.doors.some(x => x.end === end)) return;
      const key = 'h' + now().toString(36) + Math.random().toString(36).slice(2, 6);
      mine.add(key);
      put(id, pressed(logOf(id), end, far, now(), key), `${view.name(id)}: ${end} door ${state(far)}`);
    }
    function takeBack(id, end, key) {
      const log = { ...logOf(id) };
      delete log[key];
      put(id, log, `${view.name(id)}: ${end} door mark taken back`);
    }

    const el = (tag, cls, html) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (html) e.innerHTML = html;
      return e;
    };
    const press = (cls, word, at, run) => {
      const b = el('button', cls);
      b.type = 'button';
      b.textContent = word;
      b.dataset.at = at;
      b.addEventListener('click', run);
      return b;
    };
    const words2 = (say, why, dot) => `<b>${dot ? '<i class="cl-dot watch"></i>' : ''}${nb(say)}</b><span>${nb(why)}</span>`;

    /** One door: its picture to press or slide, and Shut, Half, Open. */
    function doorway(id, d, s, to) {
      const word = s.doors.length === 1 ? 'Door' : cap(d.end) + ' door', box = el('section', 'dw');
      box.dataset.end = d.end;
      const head = box.appendChild(el('header'));
      head.appendChild(el('b')).textContent = word;
      head.appendChild(el('span')).textContent = nb(since(d, s.at.now));
      if (mine.has(d.id)) head.appendChild(press('cl-link', 'Undo', `${d.end}.undo`, () => takeBack(id, d.end, d.id)));
      const frame = box.appendChild(el('div', 'dw-box')), pic = frame.appendChild(el('button', 'dw-pic'));
      pic.type = 'button';
      pic.dataset.at = d.end + '.picture';
      pic.setAttribute('aria-label', `${word}, ${d.known ? state(d.far) : 'not marked'}. Press to mark it ${d.far ? 'shut' : 'open'}, or slide it`);
      const month = new Date(s.at.now).getMonth();
      pic.innerHTML = picture(s.r.gear.doors.kind === 'Slides' && s.doors.length > 1 ? 2 : 1, d.far, to, month > 2 && month < 10);
      const key = id + d.end, was = drawn[key];
      pic.style.setProperty('--o', was === undefined ? d.far : was);
      drawn[key] = d.far;
      if (was !== undefined && was !== d.far) requestAnimationFrame(() => { pic.getBoundingClientRect(); pic.style.setProperty('--o', d.far); });
      pic.addEventListener('click', () => {
        if (pressedByDrag) { pressedByDrag = false; return; }
        mark(id, d.end, d.far ? 0 : 1);
      });
      pic.addEventListener('keydown', e => {
        const step = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[e.key];
        if (!step) return;
        e.preventDefault();
        const far = Math.max(0, Math.min(1, d.far + step));
        if (!e.repeat || far !== d.far) mark(id, d.end, far);   // a key held down at the end of its way says nothing more
      });
      pic.addEventListener('pointerdown', e => {
        const r = pic.getBoundingClientRect();
        pressedByDrag = false;
        if (e.button !== 0) return;
        const g = drag = { x: e.clientX, y: e.clientY, side: e.clientX < r.left + r.width / 2 ? -1 : 1, unit: r.width * 0.23, from: d.far, to: null };
        /* let go anywhere, the press is over: before it moves sideways the picture does not hold the pointer */
        const over = () => { removeEventListener('pointerup', over); removeEventListener('pointercancel', over); if (drag === g) drag = null; };
        addEventListener('pointerup', over);
        addEventListener('pointercancel', over);
      });
      pic.addEventListener('pointermove', e => {
        if (!drag) return;
        if (!e.buttons) { drag = null; return; }
        const dx = e.clientX - drag.x;
        if (drag.to === null) {
          if (Math.abs(dx) <= 6 || Math.abs(dx) <= Math.abs(e.clientY - drag.y)) return;
          pic.classList.add('held');
          pic.setPointerCapture(e.pointerId);
        }
        drag.to = Math.max(0, Math.min(1, drag.from + dx * drag.side / drag.unit));
        pic.style.setProperty('--o', drag.to);
      });
      const let_go = () => {
        const g = drag;
        drag = null;
        if (!g || g.to === null) return;
        pic.classList.remove('held');
        pressedByDrag = true;
        const far = Math.round(g.to * 2) / 2;
        pic.style.setProperty('--o', far);
        drawn[key] = far;
        mark(id, d.end, far);
      };
      pic.addEventListener('pointerup', let_go);
      pic.addEventListener('pointercancel', () => { drag = null; pic.classList.remove('held'); pic.style.setProperty('--o', d.far); });
      const group = frame.appendChild(el('div', 'dw-w'));
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', word);
      for (const [far, name] of FAR) {
        const b = group.appendChild(press(to === far && d.far !== far ? 'go' : '', name, `${d.end}.${far}`, () => mark(id, d.end, far)));
        b.setAttribute('aria-pressed', String(d.known && d.far === far));
      }
      return box;
    }

    const cards = {};
    /** The card on a house's Controls; null where the house has no door written down. */
    function card(id) {
      if (drag && drag.to !== null && cards[id]) return cards[id];   // not drawn anew under the finger
      const s = seen(id);
      if (!s) return null;
      const box = el('section', 'cs hb', `<header class="cs-grp"><h3>Worked by hand</h3><span>Mark what you did. Nothing here moves by itself</span></header>`);
      box.setAttribute('aria-label', 'Worked by hand');
      box.dataset.hook = 'climate-hand';
      box.firstChild.appendChild(press('cl-link', 'Setup', 'setup', () => view.setup(id)));
      cards[id] = box;
      if (s.net) {
        box.appendChild(el('div', 'hb-r one', `${icon('net')}<div class="cs-nt">${words2('The doors stay shut', 'This house has a bug net.')}</div>`));
        return box;
      }
      if (!sized(s.r)) {
        const row = box.appendChild(el('div', 'hb-r one', `${icon('door')}<div class="cs-nt">${words2('Its door is not measured yet', 'With its size and how it opens, you can mark it here.')}</div>`));
        row.appendChild(press('btn', 'Say its size', 'size', () => view.setup(id)));
        return box;
      }
      const tip = advice(s, s.at), one = s.doors.length === 1;
      let say, why;
      if (tip) ({ say, why } = tip);
      else if (s.held.length) { say = 'The usual door day counts as shut'; why = s.windy ? `Gusts to ${Math.round(s.at.gust)} mph forecast.` : `${Math.round(s.at.low)} °F forecast tonight.`; }
      else if (!s.known) { say = one ? 'The door is not marked' : 'The doors are not marked'; why = one ? 'Press it when you open or shut it.' : 'Press a door when you open or shut it.'; }
      else { say = words(s).replace(/^(Doors?): (.*)$/, (m, w, rest) => cap(rest.startsWith('both') ? rest.replace('both', 'both doors') : one ? 'door ' + rest : rest)); why = 'Its effect on heat, cooling and damp is not worked out yet.'; }
      const row = box.appendChild(el('div', 'hb-r', `${icon('door')}<div class="cs-nt">${words2(say, why, !!tip)}</div>`));
      const two = row.appendChild(el('div', 'dw-two' + (one ? ' single' : '')));
      for (const d of s.doors) two.appendChild(doorway(id, d, s, tip && tip.ends.includes(d.end) ? 0 : null));
      row.appendChild(el('div', 'cs-im', tip ? `<span class="cs-eff less">${DOWN}<b>${tip.figure}</b><em>${tip.effect}</em></span>` : ''));
      return box;
    }

    /** One line on a house's card under All houses: how its doors are, and what to do if anything. Nothing where nothing is known. */
    function lines(id, host, go) {
      host.querySelectorAll('.hand, .do1').forEach(e => e.remove());
      const s = seen(id);
      if (!s || s.net || !s.known) return;
      const eq = host.appendChild(el('div', 'cl-eqs hand')), b = eq.appendChild(el('button', 'cl-eq' + (s.open.length ? ' on' : ''), eqIcon(s.open.length)));
      b.type = 'button';
      b.append(words(s));
      b.addEventListener('click', e => { e.stopPropagation(); go(); });
      const tip = advice(s, s.at);
      if (!tip) return;
      const p = host.appendChild(el('p', 'cl-clash do1'));
      p.appendChild(press('cl-link', tip.say, 'do', e => { e.stopPropagation(); go(); }));
    }

    /** The doors marked open, in words ("the north door"), for Close up the house: what it sends shuts none of them. */
    function open(id) {
      const s = seen(id);
      return s && !s.net && s.open.length ? names(s.open, s.doors.length) : '';
    }
    return { card, lines, open };
  }

  const api = { endsOf, usualSays, read, advice, words, pressed, picture, start, KEPT };
  if (node) module.exports = api; else root.LRFClimateHand = api;
})(typeof window !== 'undefined' ? window : globalThis);
