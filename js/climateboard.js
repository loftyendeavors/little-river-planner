/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A house's controls on the Climate page (#505, #696):
 *   the Climate main page: Autopilot and the crop's steering levers for one house at a time;
 *   What comes on when, opened from a house's own page: the set point dial, switches for each thing the controller works, close-up-for-wind,
 *   the temperature each starts at in order as the house warms, and under them what is set once a season;
 *   and for the house's own page (js/housepage.js), the same switches, moves and close-up as rows(), moves() and closing().
 * Both change the same draft (js/climateset.js). The rules are in js/housecontrols.js.
 *
 * A switch has two sides, Auto and Off, because the controller keeps only those. Timed runs and Autopilot mode switching stay hidden
 * until the greenhouse service says it can send them.
 * start(view): set (js/climateset.js), pilot and ask (elements: main-page Autopilot, and the place of what is changed on it), houseOf,
 * houses, focus (show a house in Autopilot), opened (the open house), open(id, page), hidden(id) and hide(id, thing, yes) (switches put
 * away), keep and kept (an output left off, and the day to be reminded), wind() (the gusts ahead), gear(h), reload.
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit, HC = root.LRFHouseControls, C = root.LRFClimateCharts, S = root.LRFClimateSet;
  const { clamp, clr, el, hourText, otherHeat, setText, sv, viewName } = K, { ico } = C, { button, stepper, holding, STAGE, FIELD } = S;

  // ── the pictures of what a switch works: 80 by 60, flat, in the colours of the houses above ──
  const WALL = '#eef2ea', EDGE = '#5d7064', SHADE = '#cfd8ce', WARM = '#e3a23c', AIR = '#8fb9cf', DEEP = '#3f5248';
  const line = (s, d, o) => sv('path', { d, fill: 'none', stroke: EDGE, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...o }, s);
  const box = (s, x, y, width, height, fill, o) => sv('rect', { x, y, width, height, rx: 4, fill, stroke: EDGE, 'stroke-width': 2, ...o }, s);
  const blades = (s, x, y, r, n, fill, turn) => {
    for (let i = 0; i < n; i++) sv('path', { d: `M0,0C${r * 0.15},${-r * 0.5} ${r * 0.75},${-r * 0.95} ${r * 0.5},${-r * 0.98}C${r * 0.05},${-r} ${-r * 0.3},${-r * 0.6} 0,0Z`, fill, transform: `translate(${x} ${y}) rotate(${(360 / n) * i + turn})` }, s);
    sv('circle', { cx: x, cy: y, r: r * 0.16, fill: DEEP }, s);
  };
  const DRAW = {
    heater(s, { on }) {
      line(s, 'M24,4V14M56,4V14');
      box(s, 14, 14, 52, 30, WALL);
      for (const y of [21, 27, 33]) sv('rect', { x: 21, y, width: 30, height: 3, rx: 1.5, fill: on ? WARM : SHADE }, s);
      sv('circle', { cx: 59, cy: 22, r: 2.5, fill: on ? WARM : SHADE }, s);
      if (on) for (const x of [26, 36, 46]) line(s, `M${x},48q3,3 0,5q-3,2 0,5`, { stroke: WARM });
    },
    boiler(s, { on }) {
      box(s, 24, 8, 32, 44, WALL);
      sv('circle', { cx: 40, cy: 20, r: 6, fill: '#fff', stroke: EDGE, 'stroke-width': 2 }, s);
      line(s, 'M40,20L43,17');
      sv('rect', { x: 31, y: 34, width: 18, height: 10, rx: 3, fill: on ? WARM : SHADE }, s);
      line(s, 'M56,16H68V52M56,44H62V52');
    },
    /** A roof's own outline, its half at the right lifted from the ridge by as much as it is open. */
    ridge(s, { open = 0 }) {
      const turn = -Math.min(100, Math.max(0, open)) * 0.44 - (open > 0 ? 6 : 0);
      sv('path', { d: 'M12,56V36C12,22 26,12 40,8C54,12 68,22 68,36V56Z', fill: WALL }, s);
      line(s, 'M12,56V36C12,22 26,12 40,8M60,20.5C65,25 68,30 68,36V56M12,56H68');
      const g = sv('g', { transform: `rotate(${turn} 40 8)` }, s);
      line(g, 'M40,8C48,10.5 55,15 60,20.5', { stroke: open > 0 ? AIR : EDGE, 'stroke-width': 4 });
      if (open > 0) for (const x of [36, 44]) line(s, `M${x},42V30M${x - 4},34L${x},30L${x + 4},34`, { stroke: AIR });
    },
    louvers(s, { open = 0 }) {
      box(s, 16, 6, 48, 48, open > 0 ? '#dcebf2' : WALL);
      for (const y of [12, 20, 28, 36, 44]) {
        if (open > 0) line(s, `M22,${y + 7}L58,${y + 1}`, { stroke: DEEP, 'stroke-width': 2.5 });
        else sv('rect', { x: 21, y: y - 1, width: 38, height: 7, rx: 1.5, fill: '#fff', stroke: EDGE, 'stroke-width': 1.25 }, s);
      }
    },
    exhaust(s, { on }) {
      box(s, 16, 6, 48, 48, WALL);
      sv('circle', { cx: 40, cy: 30, r: 20, fill: on ? '#dcebf2' : '#fff', stroke: EDGE, 'stroke-width': 2 }, s);
      blades(s, 40, 30, 18, 4, on ? AIR : SHADE, on ? 22 : 0);
      if (on) line(s, 'M68,20H76M68,30H78M68,40H76', { stroke: AIR });
    },
    shutter(s, { on }) {
      box(s, 12, 6, 56, 48, WALL);
      for (const y of [14, 24, 34, 44]) line(s, `M18,${y}H62`, { stroke: SHADE });
      sv('circle', { cx: 40, cy: 30, r: 16, fill: '#fff', stroke: EDGE, 'stroke-width': 2 }, s);
      blades(s, 40, 30, 14, 3, on ? AIR : SHADE, 10);
    },
  };
  function pic(kind, state, size) {
    const w = size || 72, s = sv('svg', { viewBox: '0 0 80 60', width: w, height: w * 0.75, 'aria-hidden': 'true', class: 'cl-art' });
    (DRAW[kind] || DRAW.exhaust)(s, state || {});
    return s;
  }

  function start(view) {
    const SET = view.set, AT = {};            // by house: { stage, name: the output to look at, man: how far a run opens the vents, rest: rows unfolded, was: where each key stood and since when, took: suggestions taken }
    const of = id => (AT[id] = AT[id] || { stage: '', man: 25, rest: new Set(), was: {}, took: new Set() });
    const D = { id: null }, B = { box: null, order: null };
    const namesOf = h => h.drives;
    const now = h => SET.settings(h).set, parts = h => HC.things(now(h), namesOf(h));
    const runOf = (h, t) => t.keys.map(k => (SET.settings(h).runs || {})[k]).find(r => r && r.until > Date.now()) || null;
    const left = r => {
      const s = Math.max(0, Math.round((r.until - Date.now()) / 1000));
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    };
    /** Off, or going back to off when the run in hand ends. */
    const restsOff = (h, t, set) => HC.isOff(t, set) || (runOf(h, t) || {}).then === 'OFF' || (['ON', 'MAN'].includes(set[t.keys[0]].mode) && !runOf(h, t) && HC.isOff(t, now(h)));
    /** The moment a thing left off is to be spoken of again, in ms; 0 with none set, or once it has passed. */
    const keptOf = (h, t) => {
      const day = (SET.settings(h).kept || {})[t.keys[0]], at = Math.max(view.kept(h.id)[t.keys[0]] || 0, day ? Date.parse(day + 'T08:00') : 0);
      return at > Date.now() ? at : 0;
    };
    const till = at => (at - Date.now() > 30 * 864e5 ? 'for winter' : 'reminder ' + (new Date(at).getDate() === new Date().getDate() ? 'tonight' : new Date(at).toLocaleDateString([], { weekday: 'long' })));
    const each = (h, t, fields) => t.keys.forEach(k => SET.edit(h, k, fields));
    const spNow = h => (h.now && h.now.setF !== null ? h.now.setF : SET.value(h, 'prog1').daysp);
    const otherOf = h => {
      const o = otherHeat(h);
      return o && { atF: o.atF, name: o.name, setF: h.ownThermostatF !== null && h.gear.boiler ? h.gear.boiler.atF : o.atF };
    };

    /** How a thing stands, in the fewest plain words. `look`: run, on, auto, off (left off), kept (off on purpose), stray (a run that did not switch off again) */
    function standing(h, t) {
      const set = now(h), r = runOf(h, t), vent = t.kind === 'vent', hand = SET.look(h) && t.keys.find(k => ['ON', 'MAN'].includes(set[k].mode)), going = vent ? h.now && h.now.ventPct > 0 : (h.outputs || {})[t.id], cold = t.kind === 'heat';
      if (r) return { look: 'run', word: vent ? `${set[t.keys[0]].man}% open` : t.as === 'louvers' ? 'Open' : 'Running', more: 'by hand', r };
      if (hand) return { look: 'on', word: vent ? `${set[hand].man}% open` : t.as === 'louvers' ? 'Open' : 'On', more: 'by hand, in HeadGrower' };
      if (SET.look(h) && HC.isOff(t, set)) return { look: 'kept', word: vent || t.as === 'louvers' ? 'Closed' : 'Not running', more: 'until it is set to Auto' };
      if (HC.isOff(t, set)) {
        const kept = keptOf(h, t), shut = SET.settings(h).shut, word = vent || t.as === 'louvers' ? 'Kept closed' : 'Off';
        if (shut && t.keys[0] in shut.was) return { look: 'kept', word: vent || t.as === 'louvers' ? 'Closed' : 'Off', more: 'closed up for wind' };
        return kept ? { look: 'kept', word, more: till(kept) } : { look: 'off', word, more: 'until you turn it on' };
      }
      if ((SET.settings(h).strayed || {})[t.keys[0]]) return { look: 'stray', word: 'In Auto', more: 'should be off' };
      const from = `${vent || t.as === 'louvers' ? 'Opens' : 'Starts'} ${cold ? 'under' : 'over'} ${HC.startsAt(t, set, spNow(h))}°`;
      return going ? { look: 'on', word: vent ? Math.round(h.now.ventPct) + '% open' : t.as === 'louvers' ? 'Open' : 'On now', more: from.toLowerCase() } : { look: 'auto', word: t.as === 'louvers' || vent ? 'Closed' : 'Standing by', more: from.toLowerCase() };
    }
    /** A change, said in a few words for its chip. One change of both vents is said once. */
    function words(h, key, was, v) {
      const sp = spOf(h, stageOf(h)), t = parts(h).things.find(q => q.keys.includes(key)), name = t ? t.name : HC.CODE[key] || '';
      const out = [], say = (a, b, c) => out.push(`${a}: ${b} → ${c}`);
      if (key === 'prog1') {
        for (const k of Object.keys(STAGE)) {
          if (was[FIELD[k]] !== v[FIELD[k]]) say(STAGE[k], was[FIELD[k]] + '°', v[FIELD[k]] + '°F');
          if (was[S.START[k]] !== v[S.START[k]]) say(STAGE[k] + ' starts', SET.clockOfText(was[S.START[k]]), SET.clockOfText(v[S.START[k]]));
        }
        return out;
      }
      if (key === 'vent4' && HC.same(HC.moved('vent3', SET.was(h, 'vent3'), SET.value(h, 'vent3')), HC.moved(key, was, v))) return [];
      if (key === 'vent3' || key === 'vent4') {
        const both = HC.same(HC.moved('vent3', SET.was(h, 'vent3'), SET.value(h, 'vent3')), HC.moved('vent4', SET.was(h, 'vent4'), SET.value(h, 'vent4'))), who = both ? 'Vents' : HC.CODE[key];
        if (v.mode === 'MAN') return [`${who}: ${v.man}% open for ${SET.settings(h).set.on2auto} min`];
        if (was.mode !== v.mode) say(who, modeWord(was.mode, true), modeWord(v.mode, true));
        if (was.st !== v.st) say(who + ' open', sp + was.st + '°', sp + v.st + '°F');
        HC.OPENS.forEach((p, i) => { if (was[p] !== v[p]) say(`Step ${i + 1}`, was[p] + '%', v[p] + '%'); });
        if (was.openTime !== v.openTime) say(who + ' travel time', was.openTime + ' s', v.openTime + ' s');
        if (was.threshold !== v.threshold) say(who + ' wait', was.threshold + ' min', v.threshold + ' min');
        for (const [k, w] of [['rainOR', 'in rain'], ['wind1OR', 'in wind'], ['wind2OR', 'in high wind']]) if (was[k] !== v[k]) out.push(`${who} ${v[k] ? 'pull back' : 'stay as they are'} ${w}`);
        return out;
      }
      if (t) {
        if (v.mode === 'ON') return [`${name}: on for ${SET.settings(h).set.on2auto} min`];
        if (was.mode !== v.mode) say(name, modeWord(was.mode), modeWord(v.mode));
        if (was.offset !== v.offset) say(name + ' from', (t.kind === 'heat' ? sp - was.offset : sp + was.offset) + '°', (t.kind === 'heat' ? sp - v.offset : sp + v.offset) + '°F');
        return out;
      }
      if (key === 'steer') {
        const a = { lean: 0, speed: 0, ...was }, b = { lean: 0, speed: 0, ...v }, at = (n, x, y) => (n ? `${Math.abs(n)} ${n < 0 ? x : y}` : 'middle');
        if (a.lean !== b.lean) say('Balance', at(a.lean, 'to leaf', 'to fruit'), at(b.lean, 'to leaf', 'to fruit'));
        if (a.speed !== b.speed) say('Speed', at(a.speed, 'slower', 'faster'), at(b.speed, 'slower', 'faster'));
        if (!HC.same([a.night, a.day, a.pace], [b.night, b.day, b.pace])) out.push('Limits changed');
        return out;
      }
      const plain = { alarm1l: ['Cold alarm', '°F'], alarm1h: ['Hot alarm', '°F'], hc_delay: ['Wait between heat and cooling', ' min'], on2auto: ['A run lasts', ' min'] }[key];
      if (plain) say(plain[0], was + '', v + plain[1]);
      else out.push({ float: 'Second cold alarm', dry: 'Drying cycle', timer1: 'Timer 1', timer2: 'Timer 2', shade: 'Shade', clock: 'Controller clock set right', pilot: 'Autopilot on' }[key] + (['clock', 'pilot'].includes(key) ? '' : ' changed'));
      return out;
    }
    /** A key that stands elsewhere than when it was last drawn slides there. A press draws the panel more than once, so a slide goes on from
     * where it was. by: how many of its own widths it came from, to the right being more */
    const SLIDE = 120;
    function slides(h, at, now, key) {
      const was = of(h.id).was, old = was[at] || { now, from: now, t: -SLIDE }, t = performance.now();
      if (old.now !== now) Object.assign(old, { from: old.now, now, t });
      was[at] = old;
      if (t - old.t >= SLIDE || old.from === now) return;
      key.classList.add('slid');
      key.style.setProperty('--from', old.from - now);
      key.style.animationDelay = Math.round(old.t - t) + 'ms';
    }
    const modeWord = (m, vent) => (m === 'OFF' ? (vent ? 'Closed' : 'Off') : m === 'ON' ? 'On' : m === 'MAN' ? 'By hand' : 'Auto');

    // ── switches and controls for each house's page ──
    /** Auto or Off: the two a controller keeps, as one switch whose key slides. */
    function rocker(h, t, after) {
      const set = SET.all(h), off = restsOff(h, t, set), no = HC.mayOff(t, set, namesOf(h)), seg = el('div', 'cl-rock' + (off ? ' off' : ''));
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', t.name);
      slides(h, t.id, off ? 1 : 0, seg.appendChild(el('i', 'cl-rock-k')));
      for (const [word, yes, mode] of [['Auto', !off, HC.autoOf(t)], [t.kind === 'vent' || t.as === 'louvers' ? 'Closed' : 'Off', off, 'OFF']]) {
        const b = seg.appendChild(el('button', mode === 'OFF' ? 'off' : 'auto'));
        b.type = 'button';
        b.dataset.at = t.id + word;
        b.setAttribute('aria-pressed', String(yes));
        b.disabled = SET.still(h) || !t.keys.every(k => SET.sendable(h, k)) || (mode === 'OFF' && !yes && !!no);
        b.append(mode === 'OFF' ? (no ? ico('lock', 15) : '') : el('i', 'cl-lamp'), word);
        if (no && mode === 'OFF') b.title = no;
        b.addEventListener('click', () => {
          if (yes) return;
          each(h, t, { mode });
          if (after) after();
        });
      }
      return seg;
    }
    /** A run by hand: a round key with its minutes; while it lasts, what is left of them runs out round it. Hidden while the service cannot start runs. */
    function runner(h, t, after) {
      const r = runOf(h, t), mins = now(h).on2auto, b = el('button', 'cl-run' + (r ? ' on' : ['ON', 'MAN'].includes(SET.all(h)[t.keys[0]].mode) ? ' next' : '')), vent = t.kind === 'vent';
      b.type = 'button';
      b.dataset.at = t.id + 'run';
      const face = sv('svg', { viewBox: '0 0 36 36', width: 36, height: 36, 'aria-hidden': 'true' }, b), len = 2 * Math.PI * 15, share = r ? clamp((r.until - Date.now()) / (mins * 60000), 0, 1) : 0;
      sv('circle', { cx: 18, cy: 18, r: 15, class: 'tr' }, face);
      if (r) sv('circle', { cx: 18, cy: 18, r: 15, class: 'in', 'stroke-dasharray': `${len * share} ${len}`, transform: 'rotate(-90 18 18)' }, face);
      sv('path', { d: r ? 'M13.5 13.5h9v9h-9z' : 'M15 12.5v11l8.5-5.5z', class: 'gl' }, face);
      const x = b.appendChild(el('span'));
      x.append(el('b', null, r ? 'Stop' : vent ? `Open ${of(h.id).man}%` : `${t.as === 'louvers' ? 'Open' : 'Run'} ${mins} min`), el('small', null, r ? `${left(r)} left` : (vent ? `for ${mins} min` : restsOff(h, t, now(h)) ? 'then off again' : 'then Auto again')));
      b.disabled = SET.still(h) || !SET.settings(h).run;
      if (!SET.settings(h).run) b.title = 'The greenhouse service does not start runs yet. Do it in HeadGrower.';
      b.addEventListener('click', () => {
        if (r) each(h, t, { mode: r.then === 'OFF' ? 'OFF' : HC.autoOf(t) });
        else each(h, t, vent ? { mode: 'MAN', man: of(h.id).man } : { mode: 'ON' });
        if (after) after();
      });
      return b;
    }
    /** One thing the controller works: its picture as it stands, its switch, and (only when the service supports runs) its timed run. */
    function unit(h, t, o) {
      const st = standing(h, t), set = SET.all(h), off = restsOff(h, t, set), d = el('section', `cl-unit ${t.kind} ${st.look}`), vent = t.kind === 'vent', going = ['on', 'run'].includes(st.look), mine = of(h.id);
      d.dataset.hook = 'climate-unit';
      d.dataset.id = t.id;
      const head = d.appendChild(el('header'));
      head.appendChild(pic(t.as === 'heater' && view.gear(h).boiler && !view.gear(h).heater ? 'boiler' : t.as, { on: going, open: vent ? (st.look === 'run' ? now(h).vent3.man : h.now ? h.now.ventPct : 0) : going ? 60 : 0 }, 72));
      const x = head.appendChild(el('div'));
      x.append(el('b', 'cl-unit-n', t.name), el('span', 'cl-unit-s', st.word), el('small', null, st.more));
      if (SET.look(h)) {
        const m = modeWord(set[t.keys.find(k => set[k].mode !== 'OFF') || t.keys[0]].mode);
        head.appendChild(el('span', 'cl-mode' + (m === 'Auto' ? ' auto' : ''), m));
        if (o.full && !t.known) d.appendChild(button('Say what this is', 'small', () => view.equipment(h.id, t.id)));
        return d;
      }
      d.appendChild(rocker(h, t, o.at_once));
      if (SET.settings(h).run) {
        const row = d.appendChild(el('div', 'cl-unit-r'));
        row.appendChild(runner(h, t, o.at_once));
        if (vent && st.look !== 'run') row.appendChild(stepper({ key: 'man' + o.where, cls: 'bare', text: '', still: SET.still(h), low: mine.man <= 5, high: mine.man >= 99, down: 'Open less', up: 'Open more', by: w => { mine.man = clamp(mine.man + w * 5, 5, 99); SET.draw(view.houseOf(h.id)); } }));
      }
      if (o.full && !t.known) d.appendChild(button('Say what this is', 'small', () => view.equipment(h.id, t.id)));
      const no = t.kind === 'heat' && !off && HC.mayOff(t, set, namesOf(h));
      if (no && o.full) d.appendChild(el('p', 'cl-cap', no));
      if (st.look === 'stray') {
        const p = d.appendChild(el('div', 'cl-stray'));
        p.append(el('span', null, 'The run ended and the switching off after it did not go through.'), button('Switch it off', 'small main', () => {
          each(h, t, { mode: 'OFF' });
          SET.apply(view.houseOf(h.id));
        }));
      }
      if (st.look === 'off' && !SET.still(h)) remind(h, d, t.keys);
      return d;
    }
    /** A switch put away comes back by itself while its thing runs, did not switch off again, or is left off with nobody to be reminded. The main
     * heat cannot be put away. Nothing else changes: it is still in what comes on when, and closing the house up still closes it. */
    const keeps = (h, t) => t.kind === 'heat' && t.id === 'h1';
    const away = (h, t) => !!view.hidden(h.id)[t.id] && !keeps(h, t);
    const shownOf = h => parts(h).things.filter(t => !away(h, t) || ['on', 'run', 'stray', 'off'].includes(standing(h, t).look));
    /** A switch for each thing shown. On a phone they stand two abreast: the vents, with their two keys more, take the width, and so does the first where it would leave a gap. */
    function fill(units, h, o) {
      const list = shownOf(h), odd = list.filter(t => t.kind !== 'vent').length % 2;
      list.forEach((t, i) => {
        const u = units.appendChild(unit(h, t, o));
        u.classList.toggle('wide', t.kind === 'vent' || (i === 0 && !!odd));
      });
    }
    /** The way to put switches away and to bring them back: how many are, and a key for each. */
    function chooser(h) {
      const n = parts(h).things.filter(t => away(h, t)).length, mine = of(h.id), d = el('span', 'cl-chooser'), b = d.appendChild(button(n ? `${n} hidden` : 'Choose switches', '', () => {
        mine.choose = !mine.choose;
        mine.chosen = performance.now();
        SET.draw(h);
      }));
      b.dataset.at = 'choose';
      b.dataset.hook = 'climate-choose';
      b.title = 'Choose which switches to show';
      b.setAttribute('aria-expanded', String(!!mine.choose));
      if (mine.choose) d.appendChild(choices(h));
      return d;
    }
    /** The menu of switches is put away by Escape, or by a press anywhere beside it. */
    for (const event of ['keydown', 'pointerdown']) {
      document.addEventListener(event, e => {
        const menu = document.querySelector('.cl .cl-choose'), h = menu && view.houseOf(view.opened());
        if (!h || (event === 'keydown' ? e.key !== 'Escape' : menu.parentElement.contains(e.target))) return;
        const b = menu.parentElement.querySelector('[data-at=choose]');
        of(h.id).choose = false;
        menu.remove();   // not drawn anew: what is pressed beside it is pressed
        b.setAttribute('aria-expanded', 'false');
        if (event !== 'keydown') return;
        e.stopPropagation();
        b.focus({ preventScroll: true });
      }, true);
    }
    function choices(h) {
      const d = el('div', 'cl-choose menu-pop' + (performance.now() - of(h.id).chosen < 60 ? ' arrive' : ''));
      d.append(el('b', null, 'Switches to show'));
      for (const t of parts(h).things) {
        const gone = away(h, t), b = d.appendChild(el('button', 'cl-choice'));
        b.type = 'button';
        b.dataset.at = 'show' + t.id;
        b.disabled = keeps(h, t);
        b.setAttribute('aria-pressed', String(!gone));
        b.append(ico('done', 15), el('span', null, t.name), ...(gone ? [el('small', null, standing(h, t).look === 'kept' ? 'off' : 'still in Auto')] : keeps(h, t) ? [el('small', null, 'always')] : []));
        b.addEventListener('click', () => {
          view.hide(h.id, t.id, !gone);
          SET.draw(h);
        });
      }
      d.append(el('span', 'cl-cap', 'A hidden one still works, and shows itself while it runs or if something is wrong with it.'));
      return d;
    }
    /** When to be reminded of something switched off: the controller never ends an Off. */
    function remind(h, box, left) {
      const keys = left || SET.changed(h).filter(k => (SET.value(h, k) || {}).mode === 'OFF' && SET.was(h, k).mode !== 'OFF');
      if (!keys.length) return;
      const d = new Date(), on = (y, m, day, hour) => new Date(y, m, day, hour).getTime(), y = d.getFullYear(), m = d.getMonth(), n = d.getDate(), next = on(y, m, n + 1, 8), old = view.kept(h.id), wind = view.wind(), calm = !left && SET.state(h.id).as === 'shut' && wind && wind.calm;
      if (!left) keys.filter(k => !(old[k] > Date.now())).forEach(k => view.keep(h.id, k, calm || next));   // one is always set
      const row = box.appendChild(el('div', 'cl-remind')), seg = el('span', 'seg'), kept = view.kept(h.id), day = at => new Date(at).toLocaleDateString([], { weekday: 'short' }) + ' ' + hourText(new Date(at));
      row.append(el('span', null, left ? 'Remind me' : 'Off does not end by itself. Remind me'), seg);
      for (const [word, date] of [...(calm ? [[`when the wind drops, about ${day(calm)}`, calm]] : d.getHours() < 20 ? [['tonight', on(y, m, n, 20)]] : []), ...(calm === next ? [] : [['tomorrow', next]]), ['March 15', on(y + (m > 1 ? 1 : 0), 2, 15, 8)]]) {
        const b = seg.appendChild(el('button', null, word));
        b.type = 'button';
        b.setAttribute('aria-pressed', String(kept[keys[0]] === date));
        b.addEventListener('click', () => {
          keys.forEach(k => view.keep(h.id, k, date));
          SET.draw(h);
        });
      }
    }

    // ── closed up for wind ──
    /** What closing a house up would send: only what the service takes. What it does not is said (closer and caution), never left out without a word. */
    const shutting = h => Object.fromEntries(Object.entries(HC.closeUp(now(h))).filter(([key]) => SET.sendable(h, key)));
    const drying = h => 'dry' in HC.closeUp(now(h)) && !SET.sendable(h, 'dry');
    /** The one act that closes a house up for wind, or opens it again once it is: { state: 'open', 'shut' or 'done', word, note, windy, still, press }. A door
     * marked open is named, because nothing sent from here shuts it (#824). */
    function closing(h) {
      const set = now(h), fields = shutting(h), dry = drying(h), { shut } = SET.settings(h), wind = view.wind(), door = view.hand && view.hand.open(h.id), windy = !!wind && wind.gust >= 35;
      const runs = Object.keys(SET.settings(h).runs || {}).filter(k => k[0] !== 'h'), none = !Object.keys(fields).length, also = note => (door ? `${note}. Shut ${door} by hand` : note);
      if (shut && none) return { state: 'shut', word: 'Open up again', note: also('Closed up ' + hourText(new Date(shut.at)) + (dry ? '; drying cycle still on in HeadGrower' : '')), still: SET.still(h), press: () => SET.whole(h, HC.openUp(set, shut.was), 'open') };
      if (none && !runs.length) return { state: 'done', word: 'Closed up', note: door ? `${door[0].toUpperCase() + door.slice(1)} still open. Shut by hand` : dry ? 'Drying cycle still on; switch off in HeadGrower' : 'Nothing is open', still: true };
      return { state: 'open', windy, word: 'Close up the house', note: also((windy ? `Gusts to ${wind.gust} mph ahead` : 'Vents, louvers and fans') + (dry ? '; drying cycle stays on in HeadGrower' : '')), still: SET.still(h), press: () => SET.whole(h, shutting(view.houseOf(h.id)), 'shut') };
    }
    function closer(h) {
      const x = closing(h), b = el('button', 'cl-shut' + (x.state === 'open' ? '' : ' ' + x.state) + (x.windy ? ' windy' : ''));
      b.type = 'button';
      b.dataset.hook = 'climate-shut';
      b.append(ico(x.state === 'shut' ? 'vent' : 'closeup', 24), el('b', null, x.word), el('small', null, x.note));
      b.disabled = x.still;
      if (x.press) b.addEventListener('click', x.press);
      return b;
    }
    /** What a house's page says of each thing the controller works: { id, name, word, more, look, off, locked: why it stays in Auto, can: may it be switched here, turn(off) }. */
    const rows = h => shownOf(h).map(t => {
      const { look, word, more } = standing(h, t), set = SET.all(h), off = restsOff(h, t, set);
      return { id: t.id, name: t.name, kind: t.kind, word, more, look, off, offWord: t.kind === 'vent' || t.as === 'louvers' ? 'Closed' : 'Off', locked: off ? '' : HC.mayOff(t, set, namesOf(h)),
        can: !SET.look(h) && !SET.still(h) && t.keys.every(k => SET.sendable(h, k)), turn: shut => each(h, t, { mode: shut ? 'OFF' : HC.autoOf(t) }) };
    });

    /** Where each thing that cools a house starts, by the part of the day in force: { id, name, vent, at, was, moved, can: may it be moved here, by(way) }, one degree at a press. */
    const starts = h => parts(h).things.filter(t => t.kind !== 'heat' && !HC.isOff(t, SET.all(h))).map(t => {
      const stage = SET.running(h) || 'day', sp = spOf(h, stage), at = HC.startsAt(t, SET.all(h), sp), was = HC.startsAt(t, now(h), sp);
      return { id: t.id, name: t.name, vent: t.kind === 'vent' || t.as === 'louvers', at, was, moved: at !== was, can: !SET.look(h) && t.keys.every(k => SET.sendable(h, k)), by: way => {
        const hh = view.houseOf(h.id), all = SET.all(hh), to = spOf(hh, stage);
        each(hh, t, HC.startFields(t, all, to, HC.startsAt(t, all, to) + way, { ...SET.settings(hh), house: hh.id, least: lowest(hh) }));
      } };
    });

    /** What to know before it is sent: a closed house has no cooling, and a wind may still be on its way. */
    function caution(h) {
      const as = SET.state(h.id).as, wind = view.wind(), set = now(h);
      if (as === 'shut') return `Nothing cools the house while it is closed. The hot alarm tells you at ${set.alarm1h}°F.${drying(h) ? ' Its drying cycle is still on and can open it again: switch that off in HeadGrower.' : ''}`;
      const moved = SET.changed(h).includes('steer') && steerOf(h), old = steerOf(h, set);
      if (moved && old.at && (moved.lean !== old.lean || moved.speed !== old.speed) && Date.now() - Date.parse(old.at) < 6.5 * 864e5) return `You steered this house on ${new Date(old.at).toLocaleDateString([], { weekday: 'long' })}. Two moves in a week make it hard to tell which one worked.`;
      if (as === 'open' && wind && wind.gust >= 35) return `Gusts to ${wind.gust} mph are still forecast${wind.calm ? `, easing about ${new Date(wind.calm).toLocaleDateString([], { weekday: 'long' })} ${hourText(new Date(wind.calm))}` : ''}.`;
      return '';
    }
    /** After one house is closed up, the next one that is still open. */
    function alsoShut(h) {
      const next = view.houses().find(q => q.id !== h.id && SET.settings(q) && !SET.still(q) && Object.keys(shutting(q)).length);
      return next && button(`Close up ${viewName(next)} too`, 'main', () => {
        SET.state(h.id).said = null;
        SET.state(h.id).shut = false;
        view.open(next.id, 'controls');
        SET.whole(view.houseOf(next.id), shutting(next), 'shut');
      });
    }

    // ── what the rules would set, and Autopilot ──
    const MODE = { hand: 'By hand', suggest: 'Suggest', auto: 'Autopilot' };
    const pilotOf = h => (SET.settings(h) && SET.settings(h).pilot) || { mode: 'suggest', log: [] };
    const recipeOf = h => (h.crop && root.LRFClimate && root.LRFClimate.recipes[h.crop.key]) || null;
    const overOf = (h, set) => {
      const s = set || now(h), list = parts(h).things.filter(t => t.kind !== 'heat' && !HC.isOff(t, s)).map(t => (t.kind === 'vent' ? s.vent3.st : s[t.id].offset));
      return list.length ? Math.min(...list) : null;
    };
    const steerOf = (h, set) => ({ lean: 0, speed: 0, ...(set || SET.all(h)).steer });
    /** The bounds in force: the recipe's, with what the grower has set over them. */
    const boundsOf = (h, over, set) => {
      const minF = SET.minSetF(h);
      const curSet = set || SET.all(h);
      const h1Off = curSet.h1 && Number.isFinite(curSet.h1.offset) ? curSet.h1.offset : 0;
      const s = steerOf(h, set);
      const own = HC.limits(recipeOf(h), h1Off, over);
      const lift = pair => (minF === null ? pair : [Math.max(minF, pair[0]), Math.max(minF, pair[1])]);
      return { night: lift(s.night || own.night), day: lift(s.day || own.day), pace: s.pace || own.pace };
    };
    /** LRFClimate.advise() for the crop in this house: (over, lean). */
    const adviser = h => {
      const c = h.crop, set = now(h), prog = SET.was(h, 'prog1');
      return recipeOf(h) && ((over, lean) => ({ ...root.LRFClimate.advise({ crop: c.key, sun: c.sun, lean, settings: { h1t: set.h1.offset, c1t: over, daysp1: prog.daysp, nitsp1: prog.nitsp, difsp1: prog.difsp, difst: prog.difst, dayst: prog.dayst, nitst: prog.nitst, alarm1l: set.alarm1l } }), sky: c.sky, crop: c.name }));
    };
    /** Where the day and the night would stand at a steering; null for a house that is not steered. */
    const aimAt = (h, steer, set) => {
      const advise = adviser(h), over = advise && overOf(h, set);
      return advise && over ? HC.aim({ advise, over, steer, bounds: boundsOf(h, over) }) : null;
    };
    /** The suggestions for a house. The crop, the light of the day ahead and what the last walk asks for come with the house (h.crop). */
    function ideas(h) {
      if (!SET.settings(h) || !SET.ready(h) || pilotOf(h).mode === 'hand') return [];
      const set = now(h), list = HC.suggest({ set, prog: SET.was(h, 'prog1'), list: parts(h).things, advise: adviser(h), steer: steerOf(h, set), boundsAt: over => boundsOf(h, over, set), walk: h.crop && h.crop.walk });
      return pilotOf(h).mode === 'auto' ? list.filter(s => !HC.mayPilot(s)) : list;
    }
    /** Steers: the lever, and the set points by as much as the rules would move them for it. One change, sent as one. */
    function steerTo(h, fields, opts) {
      const lo = SET.minSetF(h);
      if (lo === null) return;
      const old = steerOf(h);
      const next = { ...old, ...fields };
      const set = SET.all(h);
      const a = aimAt(h, old, set);
      const b = aimAt(h, next, set);
      const p = SET.value(h, 'prog1');   // by the vents as this same change leaves them
      if (!SET.edit(h, 'steer', fields, opts) || !a) return;
      const night = Math.max(lo, p.nitsp + b.night - a.night);
      const day = Math.max(lo, p.daysp + b.day - a.day, night);
      SET.edit(h, 'prog1', { daysp: day, nitsp: night, ...(p.difsp === p.nitsp ? { difsp: night } : { difsp: Math.max(lo, p.difsp + b.night - a.night) }) }, opts);
    }
    const taken = (h, s) => {
      const v = SET.value(h, s.key);
      return typeof s.fields !== 'object' ? v === s.fields : Object.entries(s.fields).every(([k, x]) => v[k] === x);
    };
    function take(h, s) {
      if (s.kind === 'steer') return steerTo(h, s.fields, { autopilot: true });
      for (const key of s.twin ? [s.key, s.twin] : [s.key]) SET.edit(h, key, s.fields, { autopilot: true });
    }
    /** What the rules would change in a house now and is not in the draft: { list, press }. The press puts them all in and asks the service to write them out. */
    function moves(h) {
      const list = SET.look(h) ? [] : ideas(h).filter(s => !taken(h, s));
      return { list, still: SET.still(h), press() {
        list.forEach(s => take(view.houseOf(h.id), s));
        SET.check(view.houseOf(h.id));
      } };
    }
    /** What Autopilot keeps to in a house while it works by itself; '' while it only suggests. */
    function pilotSays(h) {
      const over = SET.settings(h) && pilotOf(h).mode === 'auto' && recipeOf(h) && overOf(h), lim = over && boundsOf(h, over);
      return lim ? `Autopilot keeps nights ${lim.night[0]} to ${lim.night[1]}°, days ${lim.day[0]} to ${lim.day[1]}°` : '';
    }
    /** The lever: by hand, suggest, Autopilot. Hidden while the service cannot send `pilot`. */
    function lever(h) {
      const p = pilotOf(h), seg = el('div', 'cl-lever ' + p.mode), r = recipeOf(h), over = r && overOf(h), lim = r && over ? boundsOf(h, over) : null;
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', 'Autopilot');
      slides(h, 'pilot', Object.keys(MODE).indexOf(p.mode), seg.appendChild(el('i')));
      for (const [m, word] of Object.entries(MODE)) {
        const b = seg.appendChild(el('button', m, word));
        b.type = 'button';
        b.dataset.at = 'pilot' + m;
        b.setAttribute('aria-pressed', String(p.mode === m));
        b.disabled = SET.still(h) || !SET.sendable(h, 'pilot') || (m === 'auto' && !lim);
        if (!SET.sendable(h, 'pilot')) b.title = 'The greenhouse service does not take this yet: it suggests, and you decide.';
        else if (m === 'auto' && !lim) b.title = r ? 'Vents, louvers and fans are all off, so there is nothing to steer the day with.' : 'There is no crop in this house to steer for.';
        b.addEventListener('click', () => {
          if (p.mode === m) return;
          if (m !== 'auto') SET.guard(h, 'pilot', `${h.id} ${m}`);
          else SET.pilot(h, `nights of ${lim.night[0]} to ${lim.night[1]}°F and days of ${lim.day[0]} to ${lim.day[1]}°F, ${lim.pace}° a day at most`);
        });
      }
      return { seg, lim };
    }
    /** Autopilot on one line: its lever (when sendable), what would change, two-press approval for suggestions, and the reasons under it when asked for. */
    function pilot(h, fold) {
      const p = pilotOf(h), d = el('section', 'cl-pilot ' + p.mode), head = d.appendChild(el('header')), list = ideas(h), rest = list.filter(s => !taken(h, s)), canPilot = SET.sendable(h, 'pilot'), { seg, lim } = lever(h), c = h.crop, mine = of(h.id);
      if (canPilot) {
        head.append(ico('spark', 24), el('b', 'cl-unit-n', 'Autopilot'), seg);
      } else {
        head.append(ico('spark', 24), el('b', 'cl-unit-n', 'Autopilot'), el('span', 'cl-mode', MODE[p.mode] || 'Suggest'));
      }
      const box = d.appendChild(el('div', 'cl-pilot-b')), go = d.appendChild(el('div', 'cl-pilot-go')), log = p.mode === 'auto' ? p.log : [];
      const say = (host, text) => host.appendChild(el('p', 'cl-cap', text));
      if (p.mode === 'hand') say(box, 'You set everything. Nothing is suggested.');
      else if (p.mode === 'auto' && lim) {
        const k = box.appendChild(el('p', 'cl-pilot-on'));
        k.append(el('i', 'cl-dot ok'), `Nights ${lim.night[0]} to ${lim.night[1]}°, days ${lim.day[0]} to ${lim.day[1]}°`);
        if (log[0]) box.appendChild(logged(h, log[0], true));
      } else if (!list.length) say(box, c && recipeOf(h) && !lim ? 'Vents, louvers and fans are all off, so the days cannot be steered.' : c ? 'Nothing to change today.' : 'No crop in this house, so there is nothing to steer.');
      for (const s of list) {
        const b = box.appendChild(el('button', 'cl-sug' + (taken(h, s) ? ' taken' : '')));
        b.type = 'button';
        b.append(...(taken(h, s) ? [ico('done', 15)] : []), el('span', null, s.brief || s.title), el('b', null, s.from === undefined ? '' : `${s.from}° → ${s.to}°`));
        b.title = `Add it to your changes. ${s.why}.`;
        b.dataset.hook = 'climate-suggestion';
        b.disabled = SET.still(h) || taken(h, s);
        b.addEventListener('click', () => take(view.houseOf(h.id), s));
      }
      const opens = (word, key) => {
        const b = go.appendChild(button(word, 'quiet', () => {
          mine[key] = !mine[key];
          SET.draw(h);
        }));
        b.dataset.at = key;
        b.setAttribute('aria-expanded', String(!!mine[key]));
      }, steers = lim && SET.sendable(h, 'steer');
      d.classList.toggle('brief', !list.length && !log.length);
      opens('Why', 'why');
      if (fold && steers) opens('Steer', 'steer');
      if (rest.length) {
        const all = go.appendChild(button(rest.length > 1 ? `Use all ${rest.length}` : 'Use it', 'main', moves(h).press));
        all.dataset.hook = 'climate-use-all';
        all.disabled = SET.still(h);
      }
      if (steers && (!fold || mine.steer)) d.appendChild(steering(h, lim));
      if (!mine.why) return d;
      const full = d.appendChild(el('div', 'cl-why'));
      for (const s of list) {
        const r = full.appendChild(el('div', 'cl-idea'));
        r.append(el('b', null, s.title), el('small', null, { light: 'follows the light', steer: 'this week’s steering', mend: 'works against itself' }[s.kind]), el('span', null, s.why + '.'));
      }
      for (const e of log) full.appendChild(logged(h, e));
      const rule = text => full.appendChild(el('p', 'cl-cap', text));
      if (lim) rule(`On Autopilot the day, night and pre-dawn set points follow the light by themselves: nights ${lim.night[0]} to ${lim.night[1]}°F, days ${lim.day[0]} to ${lim.day[1]}°F, ${lim.pace}° a day at most. The week’s steering move, the switches, the vents and the alarms always ask you.`);
      else if (!c) rule('With no crop, only settings that work against each other are looked for.');
      if (c && c.walk && lim && !list.some(s => s.kind === 'steer') && c.walk.lean !== steerOf(h).lean) rule('The walk asks for a steering move, but in this light the days are already at their limit. There is no room to steer by air.');
      return d;
    }
    /** A lever with stops: press one, or the arrows. o: name, ends, lo, hi, v, was, want (what the walk asks for), word, put(n), room(n): does a stop change anything */
    function stops(h, o) {
      const d = el('div', 'cl-stops ' + o.at), head = d.appendChild(el('header')), end = word => d.appendChild(el('small', null, word));
      head.append(el('b', null, o.name), el('span', o.v !== o.was ? 'moved' : '', o.no || o.word(o.v)));
      end(o.ends[0]);
      const track = d.appendChild(el('div', 'cl-stops-t' + (o.no ? ' shut' : '')));
      end(o.ends[1]);
      track.setAttribute('role', 'group');
      track.setAttribute('aria-label', o.name);
      track.style.setProperty('--n', o.hi - o.lo + 1);
      track.style.setProperty('--at', o.v - o.lo);
      slides(h, o.at, o.v, track.appendChild(el('i')));
      for (let n = o.lo; n <= o.hi; n += 1) {
        const b = track.appendChild(el('button', (n === 0 ? 'mid' : '') + (n === o.want && n !== o.v ? ' want' : '')));
        b.type = 'button';
        b.dataset.at = o.at + n;
        b.setAttribute('aria-label', `${o.name}: ${o.word(n)}${n === o.want ? ', as the walk asks' : ''}`);
        b.setAttribute('aria-pressed', String(n === o.v));
        b.disabled = SET.still(h) || !!o.no || (n !== o.v && !o.room(n));
        b.title = o.no || (n !== o.v && !o.room(n) ? 'Nothing more to gain in this light: the limit is reached.' : o.word(n));
        b.addEventListener('click', () => { if (n !== o.v) o.put(n); });
      }
      return d;
    }
    /** The crop's steering, always in reach: balance, speed, where they put the day and the night, and the bounds behind one press. */
    function steering(h, lim) {
      const s = steerOf(h), was = steerOf(h, now(h)), r = recipeOf(h), c = h.crop, mine = of(h.id), d = el('div', 'cl-steer'), set = el('b'), p = SET.value(h, 'prog1'), old = SET.was(h, 'prog1'), steps = (n, a, b) => `${Math.abs(n)} step${Math.abs(n) > 1 ? 's' : ''} ${n < 0 ? a : b}`;
      const differs = key => n => {
        const way = Math.sign(n - s[key]), last = aimAt(h, { ...s, [key]: n - way }), at = aimAt(h, { ...s, [key]: n });   // a stop beyond the last that moves anything is not offered
        return at.day !== last.day || at.night !== last.night || (key === 'lean' && n === 0) || (key === 'speed' && n === 0);
      };
      d.dataset.hook = 'climate-steering';
      d.appendChild(stops(h, { at: 'lean', name: 'Balance', ends: ['Leaf', 'Fruit'], lo: -HC.LEAN, hi: HC.LEAN, v: s.lean, was: was.lean, want: c.walk ? c.walk.lean : null, room: differs('lean'), no: r.step ? '' : `${c.name} steer by fruit left on`, word: n => (n ? steps(n, 'to leaf', 'to fruit') : 'Balanced'), put: n => steerTo(view.houseOf(h.id), { lean: n }) }));
      d.appendChild(stops(h, { at: 'speed', name: 'Speed', ends: ['Cooler', 'Warmer'], lo: -HC.FAST, hi: HC.FAST, v: s.speed, was: was.speed, want: null, room: differs('speed'), word: n => (n ? steps(n, 'slower', 'faster') : 'Follows the light'), put: n => steerTo(view.houseOf(h.id), { speed: n }) }));
      for (const [word, key] of [['Day ', 'daysp'], ['  Night ', 'nitsp']]) set.append(word, el('span', p[key] === old[key] ? '' : 'moved', p[key] + '°'));
      const x = d.appendChild(el('div', 'cl-steer-to'));
      set.title = `${c.name[0].toUpperCase() + c.name.slice(1)}. ${c.sky}`;
      x.append(set);
      const b = x.appendChild(button('Limits', 'small', () => {
        mine.limits = !mine.limits;
        SET.draw(view.houseOf(h.id));
      }));
      b.dataset.at = 'limits';
      b.dataset.hook = 'climate-limits';
      b.setAttribute('aria-expanded', String(!!mine.limits));
      if (mine.limits) d.appendChild(limitBox(h, lim, r));
      return d;
    }
    /** How far the set points may go, by the rules or by Autopilot; and back to the recipe's own. */
    function limitBox(h, lim, r) {
      const d = el('div', 'cl-limits');
      const s = steerOf(h);
      const old = boundsOf(h, overOf(h), now(h));
      const minF = SET.minSetF(h);
      const curSet = SET.all(h);
      const h1Off = curSet.h1 && Number.isFinite(curSet.h1.offset) ? curSet.h1.offset : null;
      const autoOffs = [curSet.h1, curSet.h2].filter(x => x && x.mode === 'AUTO').map(x => x.offset);
      const hf = HC.heatFloor(h.id, SET.settings(h));
      const heatFloorSet = Number.isFinite(hf) && autoOffs.every(Number.isFinite) ? hf + Math.max(0, ...autoOffs) : 0;
      const dropFloor = h1Off !== null ? Math.round(r.drop[0] + h1Off) : 0;
      const floor = minF === null ? null : Math.max(dropFloor, heatFloorSet, minF);
      const top = Math.round(r.drop[1] - overOf(h));
      const still = SET.still(h) || floor === null;
      const put = fields => {
        if (SET.minSetF(view.houseOf(h.id)) === null) return;
        SET.edit(view.houseOf(h.id), 'steer', fields);
      };
      const pair = (name, key) => {
        const g = d.appendChild(el('div'));
        g.append(el('b', null, name));
        [['no lower than', 0, floor, lim[key][1] - 1], ['no higher than', 1, lim[key][0] + 1, top]].forEach(([word, i, low, high]) => {
          const locked = still || low === null || low > high;
          g.append(el('span', null, word), stepper({ key: key + i, text: lim[key][i] + '°', still: locked, low: low === null || lim[key][i] <= low, high: lim[key][i] >= high, moved: lim[key][i] !== old[key][i] && `was ${old[key][i]}°`, down: `${name}, ${word}: one degree less`, up: `${name}, ${word}: one degree more`, by: w => {
            const hh = view.houseOf(h.id);
            const curMin = SET.minSetF(hh);
            if (curMin === null || low === null) return;
            const at = boundsOf(hh, overOf(hh))[key];
            const next = [...at];
            const lo = i === 0 ? Math.max(low, curMin) : at[0] + 1;
            const hi = i === 0 ? at[1] - 1 : high;
            if (lo > hi) return;
            next[i] = clamp(at[i] + w, lo, hi);
            put({ [key]: next });
          } }));
        });
      };
      pair('Nights', 'night');
      pair('Days', 'day');
      const g = d.appendChild(el('div'));
      g.append(el('b', null, 'Autopilot'), el('span', null, 'moves at most'), stepper({ key: 'pace', text: lim.pace + '° a day', still, low: lim.pace <= 1, high: lim.pace >= 5, moved: lim.pace !== old.pace && `was ${old.pace}°`, down: 'One degree a day less', up: 'One degree a day more', by: w => put({ pace: clamp(boundsOf(view.houseOf(h.id), overOf(h)).pace + w, 1, 5) }) }));
      if (s.night || s.day || s.pace) g.appendChild(button('The recipe’s own', 'small', () => put({ night: null, day: null, pace: null }))).disabled = still;
      return d;
    }
    /** One move Autopilot made, and a way to take today's back. */
    function logged(h, e, brief) {
      const r = el('div', 'cl-log');
      const at = new Date(e.at);
      const today = at.getDate() === new Date().getDate();
      r.append(el('small', null, (today ? '' : 'Yesterday ') + SET.clockAt(at.getTime())), el('span', null, brief ? e.say.split('. ')[0] : e.say + '.'));
      const lo = SET.minSetF(h);
      const cur = e.back && SET.was(h, 'prog1');
      const backOk = !!e.back && today && lo !== null
        && Object.values(FIELD).every(k => !(k in e.back) || (Number.isFinite(e.back[k]) && e.back[k] >= lo))
        && (!cur || !HC.freezeAfter(h.id, now(h), now(h), cur, { ...cur, ...e.back }, SET.settings(h)));
      if (backOk) {
        const b = r.appendChild(button('Take it back', 'small', () => {
          if (SET.edit(view.houseOf(h.id), 'prog1', e.back)) SET.apply(view.houseOf(h.id));
        }));
        b.disabled = SET.still(h);
      }
      return r;
    }

    // ── Climate main page: Autopilot and the crop's steering levers only (manual controls live on each house's page) ──
    /** Said where a house's settings are shown and cannot be changed yet, with the way to where they can. */
    function looking(h) {
      const p = el('p', 'cl-look'), a = el('a', 'btn small', 'Open HeadGrower');
      Object.assign(a, { href: 'https://headgrower.bartinst.com/', target: '_blank', rel: 'noopener' });
      p.dataset.hook = 'climate-look';
      p.append(ico('lock', 15), el('span', null, `As the controller was set at ${hourText(new Date(SET.settings(h).at))}. Changes can be sent from here once this house has passed its test. Until then, make them in HeadGrower.`), a);
      return p;
    }
    /** What is changed in a house and not sent, its Send, or the service's answer; with when to be reminded of what is switched off. */
    function send(h, box) {
      const says = SET.act(h, box);
      if (says && (SET.state(h.id).wait || SET.changed(h).length)) remind(h, box);
      return says;
    }
    /** What is changed on the Climate main page (Autopilot suggestions or steering) and not sent, where the bar of hours stands. */
    function ask(h, live) {
      const foot = view.ask, says = live && send(h, foot);
      if (says) foot.prepend(el('b', 'cl-ask-h', viewName(h)));
      foot.classList.toggle('arrive', !!says && foot.hidden);
      foot.hidden = !says;
    }
    function autopilot(h) {
      const box = view.pilot;
      const full = !!SET.settings(h);
      const live = SET.ready(h);
      const held = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.at : '';
      D.id = h.id;
      clr(box);
      const show = full && SET.offered();
      box.hidden = !show;
      if (show) {
        const hs = view.houses();
        if (hs.length > 1) {
          const head = box.appendChild(el('header', 'cl-autopilot-h'));
          const seg = head.appendChild(el('div', 'seg cl-autopilot-w'));
          seg.setAttribute('role', 'group');
          seg.setAttribute('aria-label', 'Which house Autopilot shows');
          for (const q of hs) {
            const b = seg.appendChild(el('button', null, viewName(q)));
            b.type = 'button';
            b.dataset.at = 'pilot-house-' + q.id;
            b.setAttribute('aria-pressed', String(q.id === h.id));
            b.addEventListener('click', () => view.focus(q.id));
          }
        }
        box.appendChild(pilot(h));
        if (!live && SET.gate(h)) {
          box.appendChild(el('p', 'cl-cap', SET.gate(h)));
        }
      }
      ask(h, full && !view.opened());
      const again = held && box.querySelector(`[data-at="${held}"]`);
      if (again) again.focus({ preventScroll: true });
    }

    // ── the Controls page of an open house ──
    /** The set point in force on a dial: turned by its knob, or by − and +. Warm: where the heat comes on. Blue: where the house is opened. */
    function dial(h, live) {
      const d = el('section', 'cl-turn');
      d.dataset.hook = 'climate-dial';
      const key = SET.running(h) || 'day';
      const sp = live ? SET.value(h, 'prog1')[FIELD[key]] : h.now ? h.now.setF : null;
      const minF = SET.minSetF(h);
      const LO = minF !== null && minF > 33 ? minF : 32;
      const HI = 92;
      const R = 74;
      const A0 = 140;
      const SWEEP = 260;
      const A = f => ((A0 + (SWEEP * (clamp(f, LO, HI) - LO)) / (HI - LO)) * Math.PI) / 180;
      const at = (f, r) => [100 + Math.cos(A(f)) * r, 92 + Math.sin(A(f)) * r];
      const arc = (a, b, r) => `M${at(a, r)}A${r},${r} 0 ${((b - a) / (HI - LO)) * SWEEP > 180 ? 1 : 0} 1 ${at(b, r)}`;
      const s = sv('svg', { viewBox: '0 0 200 160', class: 'cl-turn-f', role: 'img', 'aria-label': `Set point ${sp} degrees, inside ${h.now ? Math.round(h.now.tempF) : 'not known'}` }, d);
      sv('path', { d: arc(LO, HI, R), class: 'tr' }, s);
      if (SET.settings(h) && sp !== null) {
        const set = SET.all(h);
        const list = parts(h).things.filter(t => !HC.isOff(t, set));
        const heat = list.filter(t => t.kind === 'heat').map(t => HC.startsAt(t, set, sp)).filter(Number.isFinite);
        const cool = list.filter(t => t.kind !== 'heat').map(t => HC.startsAt(t, set, sp)).filter(Number.isFinite);
        if (heat.length && Math.max(...heat) > LO) sv('path', { d: arc(LO, Math.max(...heat), R), class: 'warm' }, s);
        if (cool.length && Math.min(...cool) < HI) sv('path', { d: arc(Math.min(...cool), HI, R), class: 'air' }, s);
      }
      const txt = (y, cls, t) => { sv('text', { x: 100, y, 'text-anchor': 'middle', class: cls }, s).textContent = t; };
      txt(62, 'l', `${STAGE[key]} set point`);
      txt(100, 'v' + (live && sp !== SET.was(h, 'prog1')[FIELD[key]] ? ' moved' : ''), sp === null ? '–' : sp + '°');
      txt(123, 'l', h.now ? `${Math.round(h.now.tempF)}° inside` : 'no reading');
      if (h.now) s.lastChild.setAttribute('x', 106);
      const can = live && !SET.still(h);
      if (sp !== null) {
        const [x, y] = at(sp, R);
        sv('circle', { cx: x, cy: y, r: 12, class: 'knob' + (can ? '' : ' still') }, s);
        if (can) {
          const k = sv('circle', { cx: x, cy: y, r: 24, class: 'grip' }, s);   // what a finger takes hold of
          k.addEventListener('pointerdown', e => {
            e.preventDefault();
            const move = q => {
              const turn = d.isConnected ? d : B.box && B.box.querySelector('.cl-turn');
              if (!turn) return;
              const b = turn.querySelector('svg').getBoundingClientRect();
              const u = 200 / b.width;
              const g = (Math.atan2((q.clientY - b.top) * u - 92, (q.clientX - b.left) * u - 100) * 180) / Math.PI;
              const t = (g - A0 + 720) % 360;
              SET.setTo(view.houseOf(h.id), key, LO + (clamp(t > SWEEP + 50 ? 0 : t, 0, SWEEP) / SWEEP) * (HI - LO));
            };
            const stop = () => {
              root.removeEventListener('pointermove', move);
              for (const event of ['pointerup', 'pointercancel']) root.removeEventListener(event, stop);
            };
            root.addEventListener('pointermove', move);
            for (const event of ['pointerup', 'pointercancel']) root.addEventListener(event, stop);
          });
        }
      }
      /* the air now: a dot on the ring, and the same dot beside its figure */
      if (h.now) {
        const [x, y] = at(h.now.tempF, R);
        const width = s.querySelectorAll('.l')[1].textContent.length * 6.3;
        sv('circle', { cx: x, cy: y, r: 6, class: 'now' }, s);
        sv('circle', { cx: 106 - width / 2 - 8, cy: 118.5, r: 4, class: 'now key' }, s);
      }
      if (live) {
        const row = d.appendChild(el('div', 'cl-turn-k'));
        for (const [sign, way, words, stop] of [['−', -1, 'Lower the set point one degree', minF === null || sp <= minF], ['+', 1, 'Raise the set point one degree', minF === null || sp >= 90]]) {
          const b = row.appendChild(el('button', 'cl-key', sign));
          b.type = 'button';
          b.dataset.at = 'g-sp' + way;
          b.setAttribute('aria-label', words);
          b.disabled = !can || stop;
          holding(b, () => SET.nudge(view.houseOf(h.id), key, way));
        }
      }
      const safe = SET.failSafeF(h);
      if (safe !== null) {
        d.appendChild(el('small', 'cl-failsafe', `Fail-safe holds ${safe} °F`));
      }
      const ends = SET.stages(h);
      const i = ends.findIndex(q => q[2] === key);
      const n = ends.length ? ends[(i + 1) % ends.length] : null;
      d.appendChild(el('small', null, n ? `${STAGE[n[2]]} ${n[1]}° from ${hourText(new Date(2000, 0, 1, 0, n[0]))}` : ''));
      return d;
    }
    /** The set point the page is drawn for: the stage's regular set point (no temporary set points). */
    const spOf = (h, stage) => SET.value(h, 'prog1')[FIELD[stage]];
    const lowest = h => Math.min(...Object.values(FIELD).map(k => SET.value(h, 'prog1')[k]));
    const stageOf = h => of(h.id).stage || SET.running(h) || 'day';
    /** What comes on at each temperature, one under the other with the warmest at the top, and where the house stands among them. While the
     * pointer is on it the order is kept, so that a key pressed again is the same key. */
    function ladder(h, hints) {
      const stage = stageOf(h), set = SET.all(h), sp = spOf(h, stage), { things } = parts(h), is = stage === SET.running(h), air = is && h.now ? Math.round(h.now.tempF) : null, clash = HC.clashes(things, set, sp, otherOf(h));
      const floor = HC.heatFloor(h.id, SET.settings(h));
      let rungs = HC.ladder({ list: things, set, sp, other: otherOf(h), now: air });
      const d = el('section', 'cl-blk cl-ladder'), head = d.appendChild(el('header', 'cl-panel-h'));
      head.append(el('h4', null, 'What comes on when'), el('small', null, 'warmest at the top'));
      const seg = d.appendChild(el('div', 'seg cl-ladder-s'));
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', 'Which part of the day');
      for (const [key, word] of Object.entries(STAGE)) {
        const b = seg.appendChild(el('button', null, word));
        b.type = 'button';
        b.dataset.at = 'stage' + key;
        b.setAttribute('aria-pressed', String(key === stage));
        b.addEventListener('click', () => {
          of(h.id).stage = key;
          B.order = null;
          SET.draw(h);
        });
      }
      if (B.order && B.over) rungs = [...rungs].sort((a, b) => (B.order.indexOf(a.id) + 1 || 99) - (B.order.indexOf(b.id) + 1 || 99));
      else B.order = rungs.map(r => r.id);
      const list = d.appendChild(el('ol', 'cl-rungs'));
      list.addEventListener('pointerenter', () => { B.over = true; });
      list.addEventListener('pointerleave', () => {
        B.over = false;
        const was = B.order;
        if (was && HC.ladder({ list: things, set: SET.all(h), sp, other: otherOf(h), now: air }).some((r, i) => r.id !== was[i])) SET.draw(view.houseOf(h.id));
      });
      const bound = { alarm1l: [20, set.alarm1h - 5], alarm1h: [set.alarm1l + 5, 131] };
      for (const r of rungs) {
        const li = list.appendChild(el('li', `cl-rung ${r.kind}`)), on = air !== null && (r.kind === 'heat' || r.kind === 'other' || r.kind === 'alarm cold' ? air <= r.at : r.kind !== 'set' && r.kind !== 'now' && air >= r.at);
        li.dataset.rung = r.id;
        li.classList.toggle('lit', on);
        li.append(el('i'), el('b', null, r.at + '°'));
        const x = li.appendChild(el('span'));
        x.append(el('em', null, r.name), el('small', null, r.says || ''));
        const key = r.thing ? r.thing.keys[0] : r.id;
        if (r.thing || bound[r.id]) {
          const moved = r.thing ? (r.thing.kind === 'vent' ? now(h)[key].st !== set[key].st : now(h)[key].offset !== set[key].offset) : now(h)[r.id] !== set[r.id];
          li.classList.toggle('moved', moved);
          const atFloor = !!r.thing && r.thing.kind === 'heat' && Number.isFinite(floor) && r.at <= floor;
          if (!SET.look(h) && SET.sendable(h, key)) {
            li.appendChild(stepper({ key: 'r-' + r.id, text: '', still: SET.still(h), low: (!!bound[r.id] && r.at <= bound[r.id][0]) || atFloor, high: !!bound[r.id] && r.at >= bound[r.id][1], down: `${r.name}, one degree lower`, up: `${r.name}, one degree higher`, by: w => {
              const hh = view.houseOf(h.id), s = SET.all(hh), sp2 = spOf(hh, stageOf(hh));
              if (!r.thing) SET.edit(hh, r.id, clamp(s[r.id] + w, ...bound[r.id]));
              else each(hh, r.thing, HC.startFields(r.thing, s, sp2, HC.startsAt(r.thing, s, sp2) + w, { ...SET.settings(hh), house: hh.id, least: lowest(hh) }));
            } }));
          }
        } else if (r.id === 'other') li.appendChild(button('Setup', 'small', () => view.equipment(h.id, '', view.gear(h).boiler ? 'boiler' : 'backup')));
        const s = hints.find(q => q.id === r.id && q.to !== undefined && !taken(h, q) && (!q.stage || q.stage === stage));
        if (s) {
          const g = li.appendChild(button(`${s.to}° suggested`, 'small cl-hint', () => take(view.houseOf(h.id), s)));
          g.prepend(ico('spark', 15));
          g.disabled = SET.still(h);
          g.title = s.why + '.';
        }
        const bad = r.id === 'ventfull' ? clash.vent : r.id === 'alarm1l' ? clash.alarm : r.thing && r.thing.kind !== 'vent' ? clash[r.id] : '';
        if (bad) li.appendChild(el('p', 'cl-clash', bad));
      }
      const off = things.filter(t => HC.isOff(t, set)).map(t => t.name.toLowerCase());
      if (off.length) d.appendChild(el('p', 'cl-cap', `Off, so not in the list: ${off.join(', ')}.`));
      return d;
    }
    const figure = (h, key, o) => (SET.look(h) || !SET.sendable(h, o.of) ? el('b', 'cl-set-v', o.text) : stepper({ key, text: o.text, still: SET.still(h), low: o.v <= o.min, high: o.v >= o.max, moved: o.moved && 'not sent yet', down: o.name + ', less', up: o.name + ', more', by: way => o.put(clamp(o.v + way * (o.step || 1), o.min, o.max)) }));
    const flip = (name, at, is, still, press) => {
      const b = el('button', 'cl-flip');
      b.type = 'button';
      b.dataset.at = at;
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-checked', String(!!is));
      b.setAttribute('aria-label', name);
      b.disabled = still;
      b.addEventListener('click', press);
      return b;
    };
    /** How far the vents open at each of their five steps: five sliders, each under the temperature it belongs to. */
    function faders(b, h) {
      const set = SET.all(h), sp = spOf(h, stageOf(h)), v = set.vent3, t = parts(h).things.find(q => q.kind === 'vent'), row = b.appendChild(el('div', 'cl-faders' + (SET.look(h) ? ' look' : ''))), no = SET.still(h) || !SET.sendable(h, 'vent3');
      for (const q of HC.steps(v, sp)) {
        const c = row.appendChild(el('div', 'cl-fader' + (now(h).vent3[q.p] !== v[q.p] ? ' moved' : ''))), i = el('input');
        Object.assign(i, { type: 'range', min: 0, max: HC.WIDEST, value: q.open, disabled: no });
        i.dataset.at = 'fader' + q.p;
        i.style.setProperty('--at', q.open + '%');
        i.setAttribute('aria-label', `How far the vents open at ${q.at} degrees`);
        i.addEventListener('input', () => {
          const f = HC.openFields(SET.all(h).vent3, q.p, +i.value);
          i.value = f[q.p];
          i.style.setProperty('--at', f[q.p] + '%');
          c.querySelector('b').textContent = f[q.p] + '%';
        });
        i.addEventListener('change', () => each(view.houseOf(h.id), t, HC.openFields(SET.all(h).vent3, q.p, +i.value)));
        c.append(el('b', null, q.open + '%'), i, el('span', null, `${q.at}°`));
      }
    }
    function ventTune(b, h) {
      const set = SET.all(h), g = b.appendChild(el('div', 'cl-tuned')), row = (name, why, cell) => {
        const r = g.appendChild(el('div', 'cl-tuned-r'));
        r.append(el('span', 'row-name', name), el('span', 'row-detail', why));
        for (const key of HC.VENT) r.appendChild(cell(key));
      };
      const head = g.appendChild(el('div', 'cl-tuned-r head'));
      head.append(el('span'), el('span'), el('b', null, 'Vent C'), el('b', null, 'Vent D'));
      const tick = (field, name) => key => (SET.look(h) || !SET.sendable(h, key) ? el('b', 'cl-set-v', set[key][field] ? 'Yes' : 'No') : flip(`${HC.CODE[key]}: ${name}`, key + field, set[key][field], SET.still(h), () => SET.edit(h, key, { [field]: set[key][field] ? 0 : 1 })));
      row('Pulls back in rain', `to the first step, ${set.vent3.p1}%, not shut`, tick('rainOR', 'pulls back in rain'));
      row('Pulls back in wind', 'to the first step, at the weather station’s first wind alarm', tick('wind1OR', 'pulls back in wind'));
      row('Pulls back in high wind', 'at its second', tick('wind2OR', 'pulls back in high wind'));
      row('Time to open fully', 'closed to open, as timed at the house', key => figure(h, key + 'time', { of: key, v: set[key].openTime, text: set[key].openTime + ' s', name: HC.CODE[key] + ' travel time', min: 10, max: 600, step: 5, moved: set[key].openTime !== now(h)[key].openTime, put: n => SET.edit(h, key, { openTime: n }) }));
      row('Waits before it moves', 'so that a gust or a cloud does not work it', key => figure(h, key + 'wait', { of: key, v: set[key].threshold, text: set[key].threshold + ' min', name: HC.CODE[key] + ' wait', min: 0, max: 30, moved: set[key].threshold !== now(h)[key].threshold, put: n => SET.edit(h, key, { threshold: n }) }));
    }

    // ── under the switches: what is set once, or works by the clock ──
    function rest(box, h) {
      const set = SET.all(h), mine = of(h.id), look = SET.look(h), wrap = box.appendChild(el('section', 'cl-rest'));
      const fold = (id, ic, name, says, fill) => {
        const open = mine.rest.has(id), d = wrap.appendChild(el('div', 'cl-fold' + (open ? ' open' : ''))), b = d.appendChild(el('button', 'cl-fold-h'));
        b.type = 'button';
        b.dataset.at = 'fold' + id;
        b.setAttribute('aria-expanded', String(open));
        b.append(ico(ic, 24), el('b', 'row-name', name), el('span', 'row-detail', says));
        sv('path', { d: 'M4 6l4 4 4-4' }, sv('svg', { viewBox: '0 0 16 16', class: 'cl-chev', 'aria-hidden': 'true' }, b));
        b.addEventListener('click', () => {
          if (!mine.rest.delete(id)) mine.rest.add(id);
          SET.draw(h);
        });
        if (open) fill(d.appendChild(el('div', 'cl-fold-b')));
      };
      const row = (b, name, why, part) => {
        const r = b.appendChild(el('div', 'cl-set-r')), x = r.appendChild(el('span'));
        x.append(el('b', 'row-name', name), el('span', 'row-detail', why || ''));
        r.appendChild(part);
      };
      const pick = (key, field, options, name) => {
        if (look || !SET.sendable(h, key)) {
          const found = options.find(([v]) => v === set[key][field]);
          return el('b', 'cl-set-v', found ? found[1] : String(set[key][field]));
        }
        const seg = el('span', 'seg');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', name);
        for (const [v, word] of options) {
          const b = seg.appendChild(el('button', null, word));
          b.type = 'button';
          b.dataset.at = key + field + v;
          b.setAttribute('aria-pressed', String(set[key][field] === v));
          b.disabled = SET.still(h);
          b.addEventListener('click', () => SET.edit(h, key, { [field]: v }));
        }
        return seg;
      };
      /* any of several: each on or off by itself */
      const many = (key, options) => {
        if (look || !SET.sendable(h, key)) {
          const on = options.filter(([field]) => !!set[key][field]).map(([, word]) => word);
          return el('b', 'cl-set-v', on.length ? on.join(', ') : 'None');
        }
        const s = el('span', 'cl-two');
        for (const [field, word] of options) {
          const b = s.appendChild(el('button', 'chip', word));
          b.type = 'button';
          b.dataset.at = key + field;
          b.setAttribute('aria-pressed', String(!!set[key][field]));
          b.disabled = SET.still(h);
          b.addEventListener('click', () => SET.edit(h, key, { [field]: set[key][field] ? 0 : 1 }));
        }
        return s;
      };
      const num = (key, field, name, unit, min, max, step) => figure(h, key + (field || ''), { of: key, v: field ? set[key][field] : set[key], text: (field ? set[key][field] : set[key]) + unit, name, min, max, step, moved: field ? set[key][field] !== now(h)[key][field] : set[key] !== now(h)[key], put: n => SET.edit(h, key, field ? { [field]: n } : n) });
      const time = (key, field, name) => {
        const m = /^(\d+):(\d+)/.exec(set[key][field]), v = +m[1] * 60 + +m[2];
        return figure(h, key + field, { of: key, v, text: SET.clockOfText(set[key][field]), name, min: 0, max: 1425, step: 15, moved: set[key][field] !== now(h)[key][field], put: n => SET.edit(h, key, { [field]: `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}` }) });
      };

      const v = set.vent3, wired = (...ports) => ports.some(p => Object.values(view.gear(h)).some(g => g && g.by === p)), idle = (b, text) => b.appendChild(el('p', 'cl-clash', text));
      fold('vents', 'vent', 'Vent steps, rain and wind', HC.OPENS.map(p => v[p] + '%').join(' · '), b => {
        faders(b, h);
        ventTune(b, h);
      });
      /* the service gives what it can read: what it does not give has no line here, and is spoken of under the list */
      const dry = !look && set.dry && set.dry.at ? set.dry : null, dryWord = dry && { off: 'Off', clock: `At ${SET.clockOfText(dry.at)}${dry.repeat ? ' every day' : ''}`, damp: `Over ${dry.rh}% humidity` }[dry.mode];
      if (dry) fold('dry', 'drop', 'Drying cycle', dryWord, b => {
        row(b, 'Starts', 'fans push the damp air out, the heat warms what came in, the fans push again', pick('dry', 'mode', [['off', 'Off'], ['clock', 'By the clock'], ['damp', 'By humidity']], 'Drying cycle starts'));
        if (dry.mode === 'damp' && !h.sensors.humidity) b.appendChild(el('p', 'cl-clash', 'No humidity reading comes from this house, so it would never start.'));
        if (dry.mode === 'clock') row(b, 'At', '', time('dry', 'at', 'Drying cycle start'));
        if (dry.mode === 'damp') row(b, 'Over', 'humidity', num('dry', 'rh', 'Humidity that starts it', '%', 50, 99));
        const whole = dry.fan1 + dry.heat + dry.fan2, strip = b.appendChild(el('div', 'cl-cycle' + (dry.mode === 'off' ? ' idle' : '')));
        for (const [k, word, ic, cls] of [['fan1', 'Fans', 'fan', 'air'], ['heat', 'Heat', 'flame', 'warm'], ['fan2', 'Fans', 'fan', 'air']]) {
          const c = strip.appendChild(el('div', cls));
          c.style.flexGrow = Math.max(dry[k] / whole, 0.24);
          c.append(ico(ic, 24), el('b', null, word), num('dry', k, word, ' min', 1, 99));
        }
        if (dry.mode === 'clock') row(b, 'Again', '', pick('dry', 'repeat', [[1, 'Every day'], [0, 'Just once']], 'Drying cycle repeats'));
        row(b, 'In which part of the day', '', many('dry', [['day', 'Day'], ['nite', 'Night'], ['dif', 'Pre-dawn']]));
        row(b, 'Uses', '', many('dry', [...parts(h).things.map(q => [q.id, q.name])]));
        row(b, 'Only between', 'outside these it stops, or does not start', (() => {
          const s = el('span', 'cl-two');
          s.append(num('dry', 'low', 'Coldest for drying', '°F', 33, 80), num('dry', 'high', 'Warmest for drying', '°F', 50, 110));
          return s;
        })());
      });
      const timers = ['timer1', 'timer2'].filter(k => !look && set[k]), on = timers.filter(k => set[k].mode !== 'off').length;
      if (timers.length) fold('timer', 'clock', 'Timers and misting', on ? `${on} on` : 'Off', b => {
        if (!wired('timer1', 'timer2')) idle(b, 'Nothing is joined to either timer, by this house’s equipment.');
        timers.forEach(k => {
          const t = set[k];
          row(b, `Timer ${k.slice(-1)}`, '', pick(k, 'mode', [['off', 'Off'], ['timer', 'By the clock'], ['mist', 'Misting']], `Timer ${k.slice(-1)}`));
          if (t.mode === 'off') return;
          if (t.mode === 'mist') {
            row(b, 'Mist for', '', num(k, 'sec', 'Seconds of mist', ' s', 1, 99));
            row(b, 'Every', '', num(k, 'every', 'Minutes between', ' min', 1, 99));
          }
          row(b, t.mode === 'mist' ? 'From' : 'On at', '', time(k, 'from', 'Start'));
          row(b, t.mode === 'mist' ? 'For' : 'Runs', '', num(k, 'min', 'Length', ' min', 5, 720, 5));
          row(b, 'A second time that day', '', pick(k, 'twice', [[0, 'No'], [1, 'Yes']], 'A second time that day'));
          if (t.twice) {
            row(b, 'At', '', time(k, 'from2', 'Second start'));
            row(b, 'For', '', num(k, 'min2', 'Second length', ' min', 5, 720, 5));
          }
        });
      });
      const f = look ? null : set.float, first = !f ? 0 : HC.startsAt({ kind: 'heat', keys: ['h1'] }, set, spOf(h, stageOf(h)));
      if (f) fold('alarm', 'bell', 'A second cold alarm', f.on ? `At ${first - f.under}°F now` : 'Off', b => {
        const flp = !SET.sendable(h, 'float') ? el('b', 'cl-set-v', f.on ? 'On' : 'Off') : flip('A second cold alarm that follows the set point', 'floaton', f.on, SET.still(h), () => SET.edit(h, 'float', { on: f.on ? 0 : 1 }));
        row(b, 'Follows the set point', 'tells you the heat is not keeping up, long before the fixed cold alarm', flp);
        if (!f.on) return;
        row(b, 'This far under the heat’s start', `so at ${first - f.under}°F now`, num('float', 'under', 'Degrees under the heat’s start', '°', 1, 20));
        row(b, 'After this long', '', num('float', 'wait', 'Minutes before it goes', ' min', 0, 60));
      });
      if (!look && set.shade) fold('shade', 'shade', 'Shade', set.shade.mode === 'off' ? 'Off' : `Draws over ${set.shade.at}°F`, b => {
        if (!wired('timer1')) idle(b, 'There is no shade curtain on Timer 1, by this house’s equipment.');
        row(b, 'Shade curtain', '', pick('shade', 'mode', [['off', 'Off'], ['on', 'Auto']], 'Shade curtain'));
        if (set.shade.mode === 'off') return;
        row(b, 'Draws over', '', num('shade', 'at', 'Shade temperature', '°F', 60, 120));
        row(b, 'Moves at a time', '', num('shade', 'step', 'Shade step', '%', 5, 100, 5));
        row(b, 'Pauses between', '', num('shade', 'pause', 'Shade pause', ' min', 0, 30));
        row(b, 'Time to draw fully', '', num('shade', 'time', 'Shade travel time', ' s', 10, 600, 10));
      });
      const has = key => set[key] !== undefined;
      fold('box', 'dial', 'The controller', has('on2auto') ? `A run lasts ${set.on2auto} min` : '', b => {
        if (has('on2auto')) row(b, 'A run lasts', 'then the controller goes back to Auto by itself', num('on2auto', '', 'Length of a run', ' min', 1, 60));
        if (has('hc_delay')) row(b, 'Waits between cooling and heat', '', num('hc_delay', '', 'Wait between cooling and heat', ' min', 0, 30));
        if (look || !SET.sendable(h, 'clock')) {
          if (has('clock')) row(b, 'Its clock', look ? `when the house was read, at ${hourText(new Date(SET.settings(h).at))}. Day and night start by it` : `reads ${SET.clockOfText(now(h).clock) || now(h).clock}. Day and night start by it`, el('b', 'cl-set-v', SET.clockOfText(set.clock) || set.clock));
          return;
        }
        const set1 = button('Set it right', 'small', () => SET.edit(h, 'clock', hourText(new Date())));
        set1.disabled = SET.still(h) || SET.changed(h).includes('clock');
        if (has('clock')) row(b, 'Its clock', `reads ${SET.clockOfText(now(h).clock) || now(h).clock}. Day and night start by it`, set1);
      });
      fold('keys', 'lock', 'Only at the controller’s own keypad', '4 settings', b => {
        for (const [name, why] of [['Humidity sensor code', 'Menu, Configuration, Humidity Cal'], ['Where light is read from', 'Menu, Configuration, Light Sensor Source'], ['What the heat does if the thermometer fails', 'on half the time, unless changed'], ['No cooling at night', 'also stops a drying cycle at night']]) row(b, name, why, el('span'));
      });
      if (look || !dry || !timers.length || !f || !set.shade) box.appendChild(el('p', 'cl-cap', `${set.dry && set.dry.mode !== 'off' ? 'A drying cycle is switched on. ' : ''}The drying cycle’s times, timers, shade and the second cold alarm are not read here yet. They are in HeadGrower.`));
    }

    function board(h) {
      const box = B.box;
      if (!box || !box.isConnected) return;
      const scroller = box.parentElement, stood = scroller.scrollTop;   // drawn anew: the page stays where it was
      const list = clr(box.querySelector('.cl-lines')), foot = box.querySelector('.cl-foot'), tail = clr(box.querySelector('.cl-under'));
      if (!SET.settings(h)) {
        list.appendChild(el('p', 'cl-none', h.now ? 'The greenhouse service does not give this house’s settings yet. They are in HeadGrower.' : 'No reading from this house.'));
        clr(foot);
        const no = SET.offered() ? SET.gate(h) : '';
        if (no) foot.appendChild(el('p', 'cl-cap', no));
        foot.classList.toggle('on', !!no);
        return;
      }
      const hints = ideas(h), { lost } = parts(h);
      const look = SET.look(h);
      list.appendChild(look ? looking(h) : pilot(h, true));
      const two = list.appendChild(el('div', 'cl-two-up'));
      const left = two.appendChild(el('div', 'cl-ctl-main'));
      left.appendChild(dial(h, !look && SET.stages(h).length === 3));
      const units = left.appendChild(el('div', 'cl-units' + (look ? ' look' : '')));
      fill(units, h, { full: true, where: 'c' });
      if (!look) {
        units.appendChild(chooser(h)).classList.add('cl-choose-b');
        units.appendChild(closer(h)).classList.add('wide');
      }
      two.appendChild(ladder(h, hints));
      if (lost.length) {
        const p = list.appendChild(el('div', 'cl-lost'));
        p.append(ico('ask', 24), el('span', null, `Nobody has said what ${lost.map(k => HC.CODE[k]).join(', ').replace(/, ([^,]*)$/, ' and $1')} work${lost.length > 1 ? '' : 's'}. Switched off.`), button('Say what it is', 'small', () => view.equipment(h.id, lost[0])));
      }
      rest(look && !document.body.classList.contains('phone') ? units : tail, h);   // with no keys on them the switches are short: what is set once stands under them
      const says = send(h, foot);
      const no = says || look ? '' : SET.gate(h);
      if (no) {
        foot.appendChild(el('p', 'cl-cap', no));
        if (SET.isBlocked(h) && !foot.querySelector('.cl-clear')) {
          foot.appendChild(SET.clearButton(h));
        }
      }
      foot.classList.toggle('on', says || !!no);
      scroller.scrollTop = stood;
    }
    /** The page in an open house: its frame once, its parts at every change. */
    function mount(host) {
      B.box = host.appendChild(el('div', 'cl-board'));
      B.box.append(el('div', 'cl-lines'), el('div', 'cl-under'), el('div', 'cl-set-act cl-foot'));
      return B.box;
    }
    SET.onDraw(h => {
      if (B.box && B.box.isConnected && view.opened() === h.id) board(h);
      if (view.opened()) view.ask.hidden = true;
      if (D.id === h.id && !view.opened()) autopilot(h);
    });
    /* while something runs by hand its minutes are counted down; nothing ticks otherwise */
    setInterval(() => {
      const id = view.opened() || D.id, h = view.pilot.isConnected && id && view.houseOf(id);
      if (!h || document.hidden || !SET.settings(h)) return;
      const on = parts(h).things.map(t => runOf(h, t)).filter(Boolean);
      for (const r of on) for (const s of document.querySelectorAll('.cl-run.on small')) if (on.length === 1) setText(s, left(r) + ' left');
      if (D.ran && !on.length) view.reload();   // it has ended: what the controller did next is read, not supposed
      D.ran = on.length > 0;
    }, 1000);
    return { autopilot, board, mount, words, alsoShut, caution, closing, moves, pilotSays, rows, send, starts, piloted: h => pilotOf(h).mode === 'auto', things: h => (SET.settings(h) ? parts(h).things : []), standing, sealed: h => !parts(h).things.some(t => t.kind !== 'heat' && !HC.isOff(t, now(h))) };
  }
  root.LRFClimateBoard = { start };
})(window);
