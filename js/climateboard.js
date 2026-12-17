/* A house's manual controls on the Climate page (#505), in two places:
 *   the panel under the picture: one house at a time. Its set point on a dial, a switch for each thing the controller works, Autopilot, and
 *   one press to close the house up for wind;
 *   the Controls page of an open house: the same switches with the temperature each starts at, the order things come on in as the house
 *   warms, and under them what is set once a season.
 * Both change the same draft (js/climateset.js), which is checked and sent there. The rules are in js/housecontrols.js, the pictures in
 * js/climategear.js.
 *
 * A switch has two sides, Auto and Off, because the controller keeps only those. A run is a button with its minutes on it: it ends by itself,
 * and one approval covers the switching off after it.
 * start(view): set (js/climateset.js), deck and ask (elements: the panel, and the place of what is changed on it), houseOf, houses, focus (show a house in the panel), opened (the open house), open(id,
 * page), hidden(id) and hide(id, thing, yes) (switches put away), keep and kept (an output left off, and the day to be reminded), wind() (the gusts ahead),
 * gear(h), steer and steerAt() (the place of crop steering at the head of the page, and what it stands in), reload.
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit, HC = root.LRFHouseControls, C = root.LRFClimateCharts, S = root.LRFClimateSet, GR = root.LRFClimateGear;
  const { clamp, clr, el, hourText, otherHeat, setText, sv, viewName } = K, { ico } = C, { button, stepper, holding, STAGE, FIELD } = S, { pic } = GR;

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
      const set = now(h), r = runOf(h, t), vent = t.kind === 'vent', going = vent ? h.now && h.now.ventPct > 0 : (h.outputs || {})[t.id], cold = t.kind === 'heat';
      if (r) return { look: 'run', word: vent ? `${set[t.keys[0]].man}% open` : t.as === 'louvers' ? 'Open' : 'Running', more: 'by hand', r };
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
      else out.push({ float: 'Second cold alarm', temp: 'Set point', dry: 'Drying cycle', timer1: 'Timer 1', timer2: 'Timer 2', shade: 'Shade', clock: 'Controller clock set right', pilot: 'Autopilot on' }[key] + (['clock', 'pilot'].includes(key) ? '' : ' changed'));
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

    // ── the parts both places use ──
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
    /** A run by hand: a round key with its minutes; while it lasts, what is left of them runs out round it. */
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
    /** One thing the controller works: its picture as it stands, its switch, its run; on the Controls page also where it starts. */
    function unit(h, t, o) {
      const st = standing(h, t), set = SET.all(h), off = restsOff(h, t, set), d = el('section', `cl-unit ${t.kind} ${st.look}`), vent = t.kind === 'vent', going = ['on', 'run'].includes(st.look), mine = of(h.id);
      d.dataset.hook = 'climate-unit';
      d.dataset.id = t.id;
      const head = d.appendChild(el('header'));
      head.appendChild(pic(t.as === 'heater' && view.gear(h).boiler && !view.gear(h).heater ? 'boiler' : t.as, { on: going, open: vent ? (st.look === 'run' ? now(h).vent3.man : h.now ? h.now.ventPct : 0) : going ? 60 : 0 }, 72));
      const x = head.appendChild(el('div'));
      x.append(el('b', 'cl-unit-n', t.name), el('span', 'cl-unit-s', st.word), el('small', null, st.more));
      d.appendChild(rocker(h, t, o.at_once));
      const row = d.appendChild(el('div', 'cl-unit-r'));
      row.appendChild(runner(h, t, o.at_once));
      if (vent && st.look !== 'run') row.appendChild(stepper({ key: 'man' + o.where, cls: 'bare', text: '', still: SET.still(h), low: mine.man <= 5, high: mine.man >= 99, down: 'Open less', up: 'Open more', by: w => { mine.man = clamp(mine.man + w * 5, 5, 99); SET.draw(view.houseOf(h.id)); } }));
      if (o.full && !t.known) d.appendChild(button('Say what this is', 'small', () => view.equipment(h.id, t.id)));
      const no = t.kind === 'heat' && !off && HC.mayOff(t, set, namesOf(h));
      if (no && o.full) d.appendChild(el('p', 'cl-cap', no));
      if (st.look === 'stray') {
        const p = d.appendChild(el('div', 'cl-stray'));
        p.append(el('span', null, 'The run ended and the switching off after it did not go through.'), button('Switch it off', 'small main', () => {
          each(h, t, { mode: 'OFF' });
          SET.check(view.houseOf(h.id));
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
        const menu = document.querySelector('.cl .cl-choose'), h = menu && view.houseOf(view.opened() || D.id);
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
    /** On the panel a press on a switch or a run is the whole change, so it is checked at once; the second press still sends it. */
    const auto = h => () => { if (SET.changed(h).length) SET.check(h); };

    // ── closed up for wind ──
    /** One key: close the house up; once it is, open it again. Says so when there is nothing to close. */
    function closer(h) {
      const set = now(h), fields = HC.closeUp(set), shut = SET.settings(h).shut, wind = view.wind(), b = el('button', 'cl-shut');
      b.type = 'button';
      b.dataset.hook = 'climate-shut';
      const say = (a, c) => b.append(ico(shut ? 'vent' : 'closeup', 24), el('b', null, a), el('small', null, c));
      const runs = Object.keys(SET.settings(h).runs || {}).filter(k => k[0] !== 'h');
      if (shut && !Object.keys(fields).length) {
        say('Open up again', 'Closed up ' + hourText(new Date(shut.at)));
        b.classList.add('shut');
        b.addEventListener('click', () => SET.whole(h, HC.openUp(set, shut.was), 'open'));
      } else if (!Object.keys(fields).length && !runs.length) {
        say('Closed up', 'Nothing is open');
        b.classList.add('done');
        b.disabled = true;
        return b;
      } else {
        say('Close up the house', wind && wind.gust >= 35 ? `Gusts to ${wind.gust} mph ahead` : 'Vents, louvers and fans');
        b.classList.toggle('windy', !!wind && wind.gust >= 35);
        b.addEventListener('click', () => SET.whole(h, HC.closeUp(now(view.houseOf(h.id))), 'shut'));
      }
      b.disabled = SET.still(h);
      return b;
    }
    /** What to know before it is sent: a closed house has no cooling, and a wind may still be on its way. */
    function caution(h) {
      const as = SET.state(h.id).as, wind = view.wind(), set = now(h);
      if (as === 'shut') return `Nothing cools the house while it is closed. The hot alarm tells you at ${set.alarm1h}°F.`;
      const moved = SET.changed(h).includes('steer') && steerOf(h), old = steerOf(h, set);
      if (moved && old.at && (moved.lean !== old.lean || moved.speed !== old.speed) && Date.now() - Date.parse(old.at) < 6.5 * 864e5) return `You steered this house on ${new Date(old.at).toLocaleDateString([], { weekday: 'long' })}. Two moves in a week make it hard to tell which one worked.`;
      if (as === 'open' && wind && wind.gust >= 35) return `Gusts to ${wind.gust} mph are still forecast${wind.calm ? `, easing about ${new Date(wind.calm).toLocaleDateString([], { weekday: 'long' })} ${hourText(new Date(wind.calm))}` : ''}.`;
      return '';
    }
    /** After one house is closed up, the next one that is still open. */
    function alsoShut(h) {
      const next = view.houses().find(q => q.id !== h.id && SET.settings(q) && !SET.still(q) && Object.keys(HC.closeUp(now(q))).length);
      return next && button(`Close up ${viewName(next)} too`, 'main', () => {
        SET.state(h.id).said = null;
        SET.state(h.id).shut = false;
        if (view.opened()) view.open(next.id, 'controls');
        else view.focus(next.id);
        SET.whole(view.houseOf(next.id), HC.closeUp(now(next)), 'shut');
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
      const s = steerOf(h, set), own = HC.limits(recipeOf(h), now(h).h1.offset, over);
      return { night: s.night || own.night, day: s.day || own.day, pace: s.pace || own.pace };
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
    function steerTo(h, fields) {
      const old = steerOf(h), next = { ...old, ...fields }, set = SET.all(h), a = aimAt(h, old, set), b = aimAt(h, next, set), p = SET.value(h, 'prog1');   // by the vents as this same change leaves them
      if (!SET.edit(h, 'steer', fields) || !a) return;
      const night = p.nitsp + b.night - a.night, day = Math.max(p.daysp + b.day - a.day, night);
      SET.edit(h, 'prog1', { daysp: day, nitsp: night, ...(p.difsp === p.nitsp ? { difsp: night } : { difsp: p.difsp + b.night - a.night }) });
    }
    const taken = (h, s) => {
      const v = SET.value(h, s.key);
      return typeof s.fields !== 'object' ? v === s.fields : Object.entries(s.fields).every(([k, x]) => v[k] === x);
    };
    function take(h, s) {
      if (s.kind === 'steer') return steerTo(h, s.fields);
      for (const key of s.twin ? [s.key, s.twin] : [s.key]) SET.edit(h, key, s.fields);
    }
    /** The lever: by hand, suggest, Autopilot. Autopilot on is approved like any change; off takes one press. */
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
        b.disabled = SET.still(h) || (m === 'auto' && !lim);
        if (m === 'auto' && !lim) b.title = r ? 'Vents, louvers and fans are all off, so there is nothing to steer the day with.' : 'There is no crop in this house to steer for.';
        b.addEventListener('click', () => {
          if (p.mode === m) return;
          if (m !== 'auto') SET.guard(h, 'pilot', `${h.id} ${m}`);
          else SET.pilot(h, `nights of ${lim.night[0]} to ${lim.night[1]}°F and days of ${lim.day[0]} to ${lim.day[1]}°F, ${lim.pace}° a day at most`);
        });
      }
      return { seg, lim };
    }
    /** Autopilot on one line: its lever, what would change, one press for all of it, and the reasons under it when they are asked for. */
    function pilot(h, fold) {
      const p = pilotOf(h), d = el('section', 'cl-pilot ' + p.mode), head = d.appendChild(el('header')), list = ideas(h), rest = list.filter(s => !taken(h, s)), { seg, lim } = lever(h), c = h.crop, mine = of(h.id);
      head.append(ico('spark', 24), el('b', 'cl-unit-n', 'Autopilot'), seg);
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
        const all = go.appendChild(button(rest.length > 1 ? `Use all ${rest.length}` : 'Use it', 'main', () => {
          rest.forEach(s => take(view.houseOf(h.id), s));
          SET.check(view.houseOf(h.id));
        }));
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
    const steps = (n, a, b) => `${Math.abs(n)} step${Math.abs(n) > 1 ? 's' : ''} ${n < 0 ? a : b}`;
    /** The two levers of a house's crop. first: what to do before a move, where they stand apart from the panel (bring the house into it). */
    function levers(h, first = () => {}) {
      const s = steerOf(h), was = steerOf(h, now(h)), r = recipeOf(h), c = h.crop, put = fields => {
        first();
        steerTo(view.houseOf(h.id), fields);
      };
      const differs = key => n => {
        const way = Math.sign(n - s[key]), last = aimAt(h, { ...s, [key]: n - way }), at = aimAt(h, { ...s, [key]: n });   // a stop beyond the last that moves anything is not offered
        return at.day !== last.day || at.night !== last.night || (key === 'lean' && n === 0) || (key === 'speed' && n === 0);
      };
      return [
        stops(h, { at: 'lean', name: 'Balance', ends: ['Leaf', 'Fruit'], lo: -HC.LEAN, hi: HC.LEAN, v: s.lean, was: was.lean, want: c.walk ? c.walk.lean : null, room: differs('lean'), no: r.step ? '' : `${c.name} steer by fruit left on`, word: n => (n ? steps(n, 'to leaf', 'to fruit') : 'Balanced'), put: n => put({ lean: n }) }),
        stops(h, { at: 'speed', name: 'Speed', ends: ['Cooler', 'Warmer'], lo: -HC.FAST, hi: HC.FAST, v: s.speed, was: was.speed, want: null, room: differs('speed'), word: n => (n ? steps(n, 'slower', 'faster') : 'Follows the light'), put: n => put({ speed: n }) })
      ];
    }
    /** Where the levers put the day and the night. */
    function aimed(h) {
      const set = el('b'), p = SET.value(h, 'prog1'), old = SET.was(h, 'prog1');
      for (const [word, key] of [['Day ', 'daysp'], ['  Night ', 'nitsp']]) set.append(word, el('span', p[key] === old[key] ? '' : 'moved', p[key] + '°'));
      set.title = `${big(h.crop.name)}. ${h.crop.sky}`;
      return set;
    }
    const big = s => s[0].toUpperCase() + s.slice(1);
    function steering(h, lim) {
      const mine = of(h.id), d = el('div', 'cl-steer');
      d.dataset.hook = 'climate-steering';
      d.append(...levers(h));
      const x = d.appendChild(el('div', 'cl-steer-to'));
      x.append(aimed(h));
      const b = x.appendChild(button('Limits', 'small', () => {
        mine.limits = !mine.limits;
        SET.draw(view.houseOf(h.id));
      }));
      b.dataset.at = 'limits';
      b.dataset.hook = 'climate-limits';
      b.setAttribute('aria-expanded', String(!!mine.limits));
      if (mine.limits) d.appendChild(limitBox(h, lim, recipeOf(h)));
      return d;
    }
    /** How far the set points may go, by the rules or by Autopilot; and back to the recipe's own. */
    function limitBox(h, lim, r) {
      const d = el('div', 'cl-limits'), s = steerOf(h), old = boundsOf(h, overOf(h), now(h)), floor = Math.round(r.drop[0] + now(h).h1.offset), top = Math.round(r.drop[1] - overOf(h)), put = fields => SET.edit(view.houseOf(h.id), 'steer', fields);
      const pair = (name, key) => {
        const g = d.appendChild(el('div'));
        g.append(el('b', null, name));
        [['no lower than', 0, floor, lim[key][1] - 1], ['no higher than', 1, lim[key][0] + 1, top]].forEach(([word, i, low, high]) => {
          g.append(el('span', null, word), stepper({ key: key + i, text: lim[key][i] + '°', still: SET.still(h), low: lim[key][i] <= low, high: lim[key][i] >= high, moved: lim[key][i] !== old[key][i] && `was ${old[key][i]}°`, down: `${name}, ${word}: one degree less`, up: `${name}, ${word}: one degree more`, by: w => {
            const at = boundsOf(view.houseOf(h.id), overOf(h))[key], next = [...at];
            next[i] = clamp(at[i] + w, low, high);
            put({ [key]: next });
          } }));
        });
      };
      pair('Nights', 'night');
      pair('Days', 'day');
      const g = d.appendChild(el('div'));
      g.append(el('b', null, 'Autopilot'), el('span', null, 'moves at most'), stepper({ key: 'pace', text: lim.pace + '° a day', still: SET.still(h), low: lim.pace <= 1, high: lim.pace >= 5, moved: lim.pace !== old.pace && `was ${old.pace}°`, down: 'One degree a day less', up: 'One degree a day more', by: w => put({ pace: clamp(boundsOf(view.houseOf(h.id), overOf(h)).pace + w, 1, 5) }) }));
      if (s.night || s.day || s.pace) g.appendChild(button('The recipe’s own', 'small', () => put({ night: null, day: null, pace: null }))).disabled = SET.still(h);
      return d;
    }
    /** One move Autopilot made, and a way to take today's back. */
    function logged(h, e, brief) {
      const r = el('div', 'cl-log'), at = new Date(e.at), today = at.getDate() === new Date().getDate();
      r.append(el('small', null, (today ? '' : 'Yesterday ') + at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase()), el('span', null, brief ? e.say.split('. ')[0] : e.say + '.'));
      if (e.back && today) {
        const b = r.appendChild(button('Take it back', 'small', () => {
          SET.edit(h, 'prog1', e.back);
          SET.check(view.houseOf(h.id));
        }));
        b.disabled = SET.still(h);
      }
      return r;
    }

    // ── crop steering, at the head of the page ──
    const ST = { open: false, at: 0 }, named = list => root.LRFClimateSay.named(list.map(h => ({ name: viewName(h) })));
    const steered = () => view.houses().filter(h => SET.ready(h) && SET.settings(h) && SET.sendable(h, 'steer') && aimAt(h, steerOf(h)));
    /** Every crop's steering in one place: the same levers as on the panel, a house under a house. It is there only while there is a crop to steer. */
    function steerMenu() {
      const box = view.steer, hs = view.opened() ? [] : steered(), held = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.at : '', at = view.steerAt();
      if (box.parentElement !== at) at.insertBefore(box, at.querySelector('.cl-figs + *, .cl-read'));
      clr(box);
      box.hidden = !hs.length;
      if (!hs.length) {
        ST.open = false;
        return;
      }
      const asks = hs.filter(h => ideas(h).some(s => s.kind === 'steer' && !taken(h, s))), moved = hs.filter(h => steerOf(h, now(h)).lean || steerOf(h, now(h)).speed), draft = hs.filter(h => SET.changed(h).includes('steer'));
      const said = draft.length ? `${named(draft)}: not sent yet` : asks.length ? `${asks.length === 1 ? viewName(asks[0]) + ': a move' : asks.length + ' moves'} suggested` : moved.length ? named(moved) + ' steered' : 'following the light';
      const b = box.appendChild(button('', 'cl-steer-b', () => {
        ST.open = !ST.open;
        ST.at = performance.now();
        steerMenu();
      }));
      b.append(ico('dial', 18), el('b', null, 'Crop steering'), el('span', null, said));
      b.dataset.at = 'steer-menu';
      b.dataset.hook = 'climate-steer-menu';
      b.setAttribute('aria-expanded', String(ST.open));
      if (ST.open) {
        const menu = box.appendChild(el('div', 'cl-steer-m menu-pop' + (performance.now() - ST.at < 60 ? ' arrive' : '')));
        for (const h of hs) {
          const d = menu.appendChild(el('section')), head = d.appendChild(el('header')), walk = h.crop.walk;
          head.append(el('b', null, viewName(h)), el('span', null, `${big(h.crop.name)}. ${h.crop.sky}.`), aimed(h));
          d.append(...levers(h, () => view.focus(h.id)));
          d.querySelectorAll('[data-at]').forEach(q => { q.dataset.at = h.id + '-' + q.dataset.at; });
          if (walk && walk.lean !== steerOf(h).lean) d.appendChild(el('p', 'cl-cap', `${walk.saw}. The ring is the move it asks for.`));
        }
        menu.appendChild(el('p', 'cl-cap', 'A move is drafted at the foot of the page, for you to check and send.'));
      }
      const again = held && box.querySelector(`[data-at="${held}"]`);
      if (again) again.focus({ preventScroll: true });
    }
    for (const event of ['keydown', 'pointerdown']) {
      document.addEventListener(event, e => {
        if (!ST.open || (event === 'keydown' ? e.key !== 'Escape' : view.steer.contains(e.target) || view.ask.contains(e.target))) return;
        ST.open = false;
        steerMenu();
        if (event !== 'keydown') return;
        e.stopPropagation();
        view.steer.querySelector('[data-at=steer-menu]').focus({ preventScroll: true });
      }, true);
    }

    // ── the panel under the picture ──
    /** The set point in force on a dial: turned by its knob, or by − and +. Warm: where the heat comes on. Blue: where the house is opened. */
    function dial(h, live) {
      const d = el('section', 'cl-turn'), key = SET.running(h) || 'day', brief = h.temporary && !SET.draft(h.id), sp = live && !brief ? SET.value(h, 'prog1')[FIELD[key]] : h.now ? h.now.setF : null, LO = 32, HI = 92, R = 74, A0 = 140, SWEEP = 260;
      const A = f => ((A0 + (SWEEP * (clamp(f, LO, HI) - LO)) / (HI - LO)) * Math.PI) / 180, at = (f, r) => [100 + Math.cos(A(f)) * r, 92 + Math.sin(A(f)) * r], arc = (a, b, r) => `M${at(a, r)}A${r},${r} 0 ${((b - a) / (HI - LO)) * SWEEP > 180 ? 1 : 0} 1 ${at(b, r)}`;
      const s = sv('svg', { viewBox: '0 0 200 160', class: 'cl-turn-f', role: 'img', 'aria-label': `Set point ${sp} degrees, inside ${h.now ? Math.round(h.now.tempF) : 'not known'}` }, d);
      sv('path', { d: arc(LO, HI, R), class: 'tr' }, s);
      if (SET.settings(h) && sp !== null) {
        const set = SET.all(h), list = parts(h).things.filter(t => !HC.isOff(t, set)), heat = list.filter(t => t.kind === 'heat').map(t => HC.startsAt(t, set, sp)), cool = list.filter(t => t.kind !== 'heat').map(t => HC.startsAt(t, set, sp));
        if (heat.length && Math.max(...heat) > LO) sv('path', { d: arc(LO, Math.max(...heat), R), class: 'warm' }, s);
        if (cool.length && Math.min(...cool) < HI) sv('path', { d: arc(Math.min(...cool), HI, R), class: 'air' }, s);
      }
      const txt = (y, cls, t) => { sv('text', { x: 100, y, 'text-anchor': 'middle', class: cls }, s).textContent = t; };
      txt(62, 'l', brief ? 'Temporary set point' : `${STAGE[key]} set point`);
      txt(100, 'v' + (live && !brief && sp !== SET.was(h, 'prog1')[FIELD[key]] ? ' moved' : ''), sp === null ? '–' : sp + '°');
      txt(123, 'l', h.now ? `${Math.round(h.now.tempF)}° inside` : 'no reading');
      if (h.now) s.lastChild.setAttribute('x', 106);
      const can = live && !brief && !SET.still(h);
      if (sp !== null) {
        const [x, y] = at(sp, R);
        sv('circle', { cx: x, cy: y, r: 12, class: 'knob' + (can ? '' : ' still') }, s);
        if (can) {
          const k = sv('circle', { cx: x, cy: y, r: 24, class: 'grip' }, s);   // what a finger takes hold of
          k.addEventListener('pointerdown', e => {
            e.preventDefault();
            const move = q => {
              const b = (d.isConnected ? d : view.deck.querySelector('.cl-turn')).querySelector('svg').getBoundingClientRect(), u = 200 / b.width, g = (Math.atan2((q.clientY - b.top) * u - 92, (q.clientX - b.left) * u - 100) * 180) / Math.PI, t = (g - A0 + 720) % 360;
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
        const [x, y] = at(h.now.tempF, R), width = s.querySelectorAll('.l')[1].textContent.length * 6.3;
        sv('circle', { cx: x, cy: y, r: 6, class: 'now' }, s);
        sv('circle', { cx: 106 - width / 2 - 8, cy: 118.5, r: 4, class: 'now key' }, s);
      }
      if (live && !brief) {
        const row = d.appendChild(el('div', 'cl-turn-k'));
        for (const [sign, way, words, stop] of [['−', -1, 'Lower the set point one degree', sp <= 33], ['+', 1, 'Raise the set point one degree', sp >= 90]]) {
          const b = row.appendChild(el('button', 'cl-key', sign));
          b.type = 'button';
          b.dataset.at = 'g-sp' + way;
          b.setAttribute('aria-label', words);
          b.disabled = !can || stop;
          holding(b, () => SET.nudge(view.houseOf(h.id), key, way));
        }
      }
      const ends = SET.stages(h), i = ends.findIndex(q => q[2] === key), n = ends.length ? ends[(i + 1) % ends.length] : null;
      d.appendChild(el('small', null, n ? `${STAGE[n[2]]} ${n[1]}° from ${hourText(new Date(2000, 0, 1, 0, n[0]))}` : ''));
      return d;
    }
    /** What is changed on the panel and not sent, where the bar of hours stands: in sight wherever the page is, and over none of the switches. */
    function ask(h, live) {
      const foot = view.ask, says = live && SET.act(h, foot);
      if (says && SET.state(h.id).wait) remind(h, foot);
      if (says) foot.prepend(el('b', 'cl-ask-h', viewName(h)));
      foot.classList.toggle('arrive', !!says && foot.hidden);
      foot.hidden = !says;
    }
    function deck(h) {
      const box = view.deck, live = SET.ready(h), full = !!SET.settings(h), held = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.at : '';
      D.id = h.id;
      clr(box);
      const head = box.appendChild(el('header', 'cl-deck-h'));
      head.appendChild(el('h3', null, 'Controls'));
      const seg = head.appendChild(el('div', 'seg cl-deck-w'));
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', 'Which house the panel works');
      for (const q of view.houses()) {
        const b = seg.appendChild(el('button', null, viewName(q)));
        b.type = 'button';
        b.dataset.at = 'deck' + q.id;
        b.dataset.hook = 'climate-deck-house';
        b.setAttribute('aria-pressed', String(q.id === h.id));
        b.addEventListener('click', () => view.focus(q.id));
      }
      const links = head.appendChild(el('div', 'cl-deck-l'));
      for (const [page, word] of [['controls', full && live ? 'All controls' : 'All settings'], ['gear', 'Equipment']]) {
        const b = links.appendChild(button(word, '', () => view.open(h.id, page)));
        b.dataset.hook = 'climate-' + (page === 'gear' ? 'equipment' : 'controls');
      }
      if (full && live) {
        links.prepend(chooser(h));
        head.appendChild(closer(h));
      }
      const row = box.appendChild(el('div', 'cl-deck-b'));
      row.appendChild(dial(h, live));
      if (full && live) {
        const units = row.appendChild(el('div', 'cl-units'));
        fill(units, h, { at_once: auto(h), where: 'd' });
        box.appendChild(pilot(h));
      } else row.appendChild(el('p', 'cl-cap', SET.offered() ? SET.gate(h) || 'The greenhouse service does not give this house’s settings yet. They are in HeadGrower.' : 'Switches show here once the greenhouse service takes changes. Until then they are in HeadGrower.'));
      ask(h, full && !view.opened());
      steerMenu();
      const menu = box.querySelector('.cl-choose.arrive'), again = held && box.querySelector(`[data-at="${held}"]`);
      if (menu) menu.scrollIntoView({ block: 'nearest' });
      if (again) again.focus({ preventScroll: true });
    }

    // ── the Controls page ──
    /** The set point the page is drawn for: the stage's, or the temporary one while that is in force. */
    const spOf = (h, stage) => (h.temporary && stage === SET.running(h) ? h.now.setF : SET.value(h, 'prog1')[FIELD[stage]]);
    const lowest = h => Math.min(...Object.values(FIELD).map(k => SET.value(h, 'prog1')[k]));
    const stageOf = h => of(h.id).stage || SET.running(h) || 'day';
    /** What comes on at each temperature, one under the other with the warmest at the top, and where the house stands among them. While the
     * pointer is on it the order is kept, so that a key pressed again is the same key. */
    function ladder(h, hints) {
      const stage = stageOf(h), set = SET.all(h), sp = spOf(h, stage), { things } = parts(h), is = stage === SET.running(h), air = is && h.now ? Math.round(h.now.tempF) : null, clash = HC.clashes(things, set, sp, otherOf(h));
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
          li.appendChild(stepper({ key: 'r-' + r.id, text: '', still: SET.still(h) || !SET.sendable(h, key), low: !!bound[r.id] && r.at <= bound[r.id][0], high: !!bound[r.id] && r.at >= bound[r.id][1], down: `${r.name}, one degree lower`, up: `${r.name}, one degree higher`, by: w => {
            const hh = view.houseOf(h.id), s = SET.all(hh), sp2 = spOf(hh, stageOf(hh));
            if (!r.thing) SET.edit(hh, r.id, clamp(s[r.id] + w, ...bound[r.id]));
            else each(hh, r.thing, HC.startFields(r.thing, s, sp2, HC.startsAt(r.thing, s, sp2) + w, { ...SET.settings(hh), least: lowest(hh) }));
          } }));
        } else if (r.id === 'other') li.appendChild(button('Equipment', 'small', () => view.equipment(h.id)));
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
    const figure = (h, key, o) => stepper({ key, text: o.text, still: SET.still(h) || !SET.sendable(h, o.of), low: o.v <= o.min, high: o.v >= o.max, moved: o.moved && 'not sent yet', down: o.name + ', less', up: o.name + ', more', by: way => o.put(clamp(o.v + way * (o.step || 1), o.min, o.max)) });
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
      const set = SET.all(h), sp = spOf(h, stageOf(h)), v = set.vent3, t = parts(h).things.find(q => q.kind === 'vent'), row = b.appendChild(el('div', 'cl-faders')), no = SET.still(h) || !SET.sendable(h, 'vent3');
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
      const tick = (field, name) => key => flip(`${HC.CODE[key]}: ${name}`, key + field, set[key][field], SET.still(h), () => SET.edit(h, key, { [field]: set[key][field] ? 0 : 1 }));
      row('Pulls back in rain', `to the first step, ${set.vent3.p1}%, not shut`, tick('rainOR', 'pulls back in rain'));
      row('Pulls back in wind', 'to the first step, at the weather station’s first wind alarm', tick('wind1OR', 'pulls back in wind'));
      row('Pulls back in high wind', 'at its second', tick('wind2OR', 'pulls back in high wind'));
      row('Time to open fully', 'closed to open, as timed at the house', key => figure(h, key + 'time', { of: key, v: set[key].openTime, text: set[key].openTime + ' s', name: HC.CODE[key] + ' travel time', min: 10, max: 600, step: 5, moved: set[key].openTime !== now(h)[key].openTime, put: n => SET.edit(h, key, { openTime: n }) }));
      row('Waits before it moves', 'so that a gust or a cloud does not work it', key => figure(h, key + 'wait', { of: key, v: set[key].threshold, text: set[key].threshold + ' min', name: HC.CODE[key] + ' wait', min: 0, max: 30, moved: set[key].threshold !== now(h)[key].threshold, put: n => SET.edit(h, key, { threshold: n }) }));
    }

    // ── under the switches: what is set once, or works by the clock ──
    function rest(box, h) {
      const set = SET.all(h), mine = of(h.id), wrap = box.appendChild(el('section', 'cl-rest'));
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
        const seg = el('span', 'seg');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', name);
        for (const [v, word] of options) {
          const b = seg.appendChild(el('button', null, word));
          b.type = 'button';
          b.dataset.at = key + field + v;
          b.setAttribute('aria-pressed', String(set[key][field] === v));
          b.disabled = SET.still(h) || !SET.sendable(h, key);
          b.addEventListener('click', () => SET.edit(h, key, { [field]: v }));
        }
        return seg;
      };
      /* any of several: each on or off by itself */
      const many = (key, options) => {
        const s = el('span', 'cl-two');
        for (const [field, word] of options) {
          const b = s.appendChild(el('button', 'chip', word));
          b.type = 'button';
          b.dataset.at = key + field;
          b.setAttribute('aria-pressed', String(!!set[key][field]));
          b.disabled = SET.still(h) || !SET.sendable(h, key);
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
      const dry = set.dry, dryWord = { off: 'Off', clock: `At ${SET.clockOfText(dry.at)}${dry.repeat ? ' every day' : ''}`, damp: `Over ${dry.rh}% humidity` }[dry.mode];
      fold('dry', 'drop', 'Drying cycle', dryWord, b => {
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
      const timers = ['timer1', 'timer2'], on = timers.filter(k => set[k].mode !== 'off').length;
      fold('timer', 'clock', 'Timers and misting', on ? `${on} on` : 'Off', b => {
        if (!wired('timer1', 'timer2')) idle(b, 'Nothing is joined to either timer, by this house’s equipment.');
        timers.forEach((k, i) => {
          const t = set[k];
          row(b, `Timer ${i + 1}`, '', pick(k, 'mode', [['off', 'Off'], ['timer', 'By the clock'], ['mist', 'Misting']], `Timer ${i + 1}`));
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
      const f = set.float, first = HC.startsAt({ kind: 'heat', keys: ['h1'] }, set, spOf(h, stageOf(h)));
      fold('alarm', 'bell', 'A second cold alarm', f.on ? `At ${first - f.under}°F now` : 'Off', b => {
        row(b, 'Follows the set point', 'tells you the heat is not keeping up, long before the fixed cold alarm', flip('A second cold alarm that follows the set point', 'floaton', f.on, SET.still(h) || !SET.sendable(h, 'float'), () => SET.edit(h, 'float', { on: f.on ? 0 : 1 })));
        if (!f.on) return;
        row(b, 'This far under the heat’s start', `so at ${first - f.under}°F now`, num('float', 'under', 'Degrees under the heat’s start', '°', 1, 20));
        row(b, 'After this long', '', num('float', 'wait', 'Minutes before it goes', ' min', 0, 60));
      });
      fold('shade', 'shade', 'Shade', set.shade.mode === 'off' ? 'Off' : `Draws over ${set.shade.at}°F`, b => {
        if (!wired('timer1')) idle(b, 'There is no shade curtain on Timer 1, by this house’s equipment.');
        row(b, 'Shade curtain', '', pick('shade', 'mode', [['off', 'Off'], ['on', 'Auto']], 'Shade curtain'));
        if (set.shade.mode === 'off') return;
        row(b, 'Draws over', '', num('shade', 'at', 'Shade temperature', '°F', 60, 120));
        row(b, 'Moves at a time', '', num('shade', 'step', 'Shade step', '%', 5, 100, 5));
        row(b, 'Pauses between', '', num('shade', 'pause', 'Shade pause', ' min', 0, 30));
        row(b, 'Time to draw fully', '', num('shade', 'time', 'Shade travel time', ' s', 10, 600, 10));
      });
      fold('box', 'dial', 'The controller', `A run lasts ${set.on2auto} min`, b => {
        row(b, 'A run lasts', 'then the controller goes back to Auto by itself', num('on2auto', '', 'Length of a run', ' min', 1, 60));
        row(b, 'Waits between cooling and heat', '', num('hc_delay', '', 'Wait between cooling and heat', ' min', 0, 30));
        const set1 = button('Set it right', 'small', () => SET.edit(h, 'clock', hourText(new Date())));
        set1.disabled = SET.still(h) || SET.changed(h).includes('clock');
        row(b, 'Its clock', `reads ${now(h).clock}. Day and night start by it`, set1);
      });
      fold('keys', 'lock', 'Only at the controller’s own keypad', '4 settings', b => {
        for (const [name, why] of [['Humidity sensor code', 'Menu, Configuration, Humidity Cal'], ['Where light is read from', 'Menu, Configuration, Light Sensor Source'], ['What the heat does if the thermometer fails', 'on half the time, unless changed'], ['No cooling at night', 'also stops a drying cycle at night']]) row(b, name, why, el('span'));
      });
    }

    function board(h) {
      const box = B.box;
      if (!box || !box.isConnected) return;
      const scroller = box.parentElement, stood = scroller.scrollTop;   // drawn anew: the page stays where it was
      const list = clr(box.querySelector('.cl-lines')), foot = box.querySelector('.cl-foot'), tail = clr(box.querySelector('.cl-under'));
      if (!SET.settings(h) || !SET.offered()) {
        list.appendChild(el('p', 'cl-none', h.now ? 'The greenhouse service does not give this house’s settings yet. They are in HeadGrower.' : 'No reading from this house.'));
        clr(foot);
        return;
      }
      const hints = ideas(h), { things, lost } = parts(h);
      list.appendChild(pilot(h, true));
      const two = list.appendChild(el('div', 'cl-two-up')), units = two.appendChild(el('div', 'cl-units'));
      fill(units, h, { full: true, where: 'c' });
      const pick = units.appendChild(chooser(h));
      pick.classList.add('cl-choose-b');
      const c = units.appendChild(closer(h));
      c.classList.add('wide');
      two.appendChild(ladder(h, hints));
      if (lost.length) {
        const p = list.appendChild(el('div', 'cl-lost'));
        p.append(ico('ask', 24), el('span', null, `Nobody has said what ${lost.map(k => HC.CODE[k]).join(', ').replace(/, ([^,]*)$/, ' and $1')} work${lost.length > 1 ? '' : 's'}. Switched off.`), button('Say what it is', 'small', () => view.equipment(h.id, lost[0])));
      }
      rest(tail, h);
      const says = SET.act(h, foot);
      if (says && SET.state(h.id).wait) remind(h, foot);
      const no = says ? '' : SET.gate(h);
      if (no) foot.appendChild(el('p', 'cl-cap', no));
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
      if (D.id === h.id && !view.opened()) deck(h);
    });
    /* while something runs by hand its minutes are counted down; nothing ticks otherwise */
    setInterval(() => {
      const id = view.opened() || D.id, h = view.deck.isConnected && id && view.houseOf(id);
      if (!h || document.hidden || !SET.settings(h)) return;
      const on = parts(h).things.map(t => runOf(h, t)).filter(Boolean);
      for (const r of on) for (const s of document.querySelectorAll('.cl-run.on small')) if (on.length === 1) setText(s, left(r) + ' left');
      if (D.ran && !on.length) view.reload();   // it has ended: what the controller did next is read, not supposed
      D.ran = on.length > 0;
    }, 1000);
    return { deck, board, mount, words, runner, alsoShut, caution, piloted: h => pilotOf(h).mode === 'auto', things: h => (SET.settings(h) ? parts(h).things : []), standing, sealed: h => !parts(h).things.some(t => t.kind !== 'heat' && !HC.isOff(t, now(h))) };
  }
  root.LRFClimateBoard = { start };
})(window);
