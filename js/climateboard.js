/* A house's manual controls on the Climate page (#505), in two places:
 *   the ground, under the houses: a stone for each thing the controller works, with what it is doing. Pressed, it opens across the ground
 *   with its switch, a timed run, and the temperature it comes on at;
 *   the board, in the open house: one scale of temperature with a line for each thing, filled where it runs. Its knobs move the
 *   temperatures, the stairs are the vents, and what is set once a season is behind each line and under them all.
 * Both change the same draft (js/climateset.js), which is checked and sent there. The rules are in js/housecontrols.js.
 *
 * A switch has two sides, Auto and Off, because the controller keeps only those. A run is a button with its minutes on it: it ends by itself.
 * start(view): set (js/climateset.js), ground and board (elements), houseOf, open (a house at its controls), here (is the page at now),
 * names (what outputs move, by house, as named here), keep (an output left off, and the day to be reminded).
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit, HC = root.LRFHouseControls, C = root.LRFClimateCharts, S = root.LRFClimateSet;
  const { clamp, clr, el, hourText, otherHeat, setText, sv, viewName } = K, { eqNow, ico } = C, { button, stepper, STAGE, FIELD } = S;
  const PAD = 10, SNAP = 10;

  function start(view) {
    const SET = view.set, AT = {};            // by house: { open: the stone that is open, stage, tune: lines unfolded, name: output being named, man: how far a run opens the vents, rest: rows unfolded }
    const of = id => (AT[id] = AT[id] || { open: '', stage: '', tune: new Set(), name: '', man: 25, rest: new Set() });
    const G = { id: null, ms: Date.now() }, B = { id: null };
    const namesOf = h => ({ ...h.drives, ...view.names(h.id) });
    const now = h => SET.settings(h).set, parts = h => HC.things(now(h), namesOf(h));
    const runOf = (h, t) => t.keys.map(k => (SET.settings(h).runs || {})[k]).find(r => r && r.until > Date.now()) || null;
    const left = r => {
      const s = Math.max(0, Math.round((r.until - Date.now()) / 1000));
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    };
    /** Off, or going back to off when the run in hand ends. */
    const restsOff = (h, t, set) => HC.isOff(t, set) || (runOf(h, t) || {}).then === 'OFF';
    /** The moment a thing left off is to be spoken of again, in ms; 0 with none set, or once it has passed. */
    const keptOf = (h, t) => {
      const day = (SET.settings(h).kept || {})[t.keys[0]], at = view.kept(h.id)[t.keys[0]] || (day ? Date.parse(day + 'T08:00') : 0);
      return at > Date.now() ? at : 0;
    };
    const till = at => (at - Date.now() > 30 * 864e5 ? 'for winter' : 'reminder ' + (new Date(at).getDate() === new Date().getDate() ? 'tonight' : new Date(at).toLocaleDateString([], { weekday: 'long' })));
    const spNow = h => (h.now && h.now.setF !== null ? h.now.setF : SET.value(h, 'prog1').daysp);
    const each = (h, t, fields) => t.keys.forEach(k => SET.edit(h, k, fields));
    const otherOf = h => {
      const o = otherHeat(h);
      return o && { atF: o.atF, name: o.name };
    };

    /** How a thing stands, in the fewest plain words. `look`: run, on, auto, off (left off), kept (off on purpose) */
    function standing(h, t) {
      const set = now(h), r = runOf(h, t), vent = t.kind === 'vent', going = vent ? h.now && h.now.ventPct > 0 : (h.outputs || {})[t.id];
      if (r) return { look: 'run', word: vent ? `${set[t.keys[0]].man}% open` : 'On', more: left(r) + ' left', r };
      if (HC.isOff(t, set)) {
        const kept = keptOf(h, t), word = vent ? 'Kept closed' : 'Switched off';
        return kept ? { look: 'kept', word, more: till(kept) } : { look: 'off', word, more: 'until you turn it on' };
      }
      const from = `${vent ? 'Opens' : 'Starts'} at ${HC.startsAt(t, set, spNow(h))}°`;
      return going ? { look: 'on', word: vent ? Math.round(h.now.ventPct) + '% open' : 'On now', more: 'Auto' } : { look: 'auto', word: from, more: 'Auto' };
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
      const plain = { alarm1l: ['Cold alarm', '°F'], alarm1h: ['Hot alarm', '°F'], hc_delay: ['Wait between heat and cooling', ' min'], on2auto: ['A run lasts', ' min'] }[key];
      if (plain) say(plain[0], was + '', v + plain[1]);
      else out.push({ float: 'Second cold alarm', temp: 'Set point', dry: 'Drying cycle', timer1: 'Timer 1', timer2: 'Timer 2', shade: 'Shade', clock: 'Controller clock set right' }[key] + (key === 'clock' ? '' : ' changed'));
      return out;
    }
    const modeWord = (m, vent) => (m === 'OFF' ? (vent ? 'Closed' : 'Off') : m === 'ON' ? 'On' : m === 'MAN' ? 'By hand' : 'Auto');

    // ── the parts both places use ──
    /** Auto or Off: the two a controller keeps. `tall` on the ground. */
    function toggle(h, t, after) {
      const set = SET.all(h), off = restsOff(h, t, set), seg = el('span', 'seg cl-mode'), no = HC.mayOff(t, set, namesOf(h));
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', t.name);
      for (const [word, yes, mode] of [['Auto', !off, HC.autoOf(t)], [t.kind === 'vent' ? 'Closed' : 'Off', off, 'OFF']]) {
        const b = seg.appendChild(el('button', mode === 'OFF' ? 'off' : '', word));
        b.type = 'button';
        b.dataset.at = t.id + word;
        b.setAttribute('aria-pressed', String(yes));
        b.disabled = SET.still(h) || !t.keys.every(k => SET.sendable(h, k)) || (mode === 'OFF' && !yes && !!no);
        if (b.disabled && no && mode === 'OFF') {
          b.title = no;
          b.prepend(ico('lock', 13));
        }
        b.addEventListener('click', () => {
          if (yes) return;
          each(h, t, { mode });
          if (after) after();
        });
      }
      return seg;
    }
    /** A run by hand: its minutes on the button, and while it lasts what is left of them, running out round the clock. */
    function runner(h, t, after) {
      const r = runOf(h, t), mins = now(h).on2auto, b = el('button', 'btn cl-runb' + (r ? ' on' : ''));
      b.type = 'button';
      b.dataset.at = t.id + 'run';
      const face = sv('svg', { viewBox: '0 0 24 24', width: 22, height: 22, 'aria-hidden': 'true', class: 'cl-clock' }, b), len = 2 * Math.PI * 9;
      sv('circle', { cx: 12, cy: 12, r: 9, class: 'tr' }, face);
      const share = r ? clamp((r.until - Date.now()) / (mins * 60000), 0, 1) : 1;
      sv('circle', { cx: 12, cy: 12, r: 9, class: 'in', 'stroke-dasharray': `${len * share} ${len}`, transform: 'rotate(-90 12 12)' }, face);
      b.append(r ? `Stop, ${left(r)} left` : `${t.kind === 'vent' ? 'Open' : 'Run'} ${mins} min`);
      b.disabled = SET.still(h) || !SET.settings(h).run;
      if (!SET.settings(h).run) b.title = 'The greenhouse service does not start runs yet. Do it in HeadGrower.';
      b.addEventListener('click', () => {
        if (r) each(h, t, { mode: r.then === 'OFF' ? 'OFF' : HC.autoOf(t) });
        else each(h, t, t.kind === 'vent' ? { mode: 'MAN', man: of(h.id).man } : { mode: 'ON' });
        if (after) after();
      });
      return b;
    }
    /** The vents by hand: how far, and for how long, as one thing. While they are open so, only the way to stop it. */
    function byHand(h, again, run) {
      const mine = of(h.id), box = el('span', 'cl-byhand');
      if (!run.classList.contains('on')) box.append(stepper({ key: 'man', text: mine.man + '%', still: SET.still(h), low: mine.man <= 5, high: mine.man >= 99, down: 'Open less', up: 'Open more', by: w => { mine.man = clamp(mine.man + w * 5, 5, 99); again(); } }));
      box.append(run);
      return box;
    }
    /** When to be reminded of something switched off: the controller never ends an Off. */
    function remind(h, box, left) {
      const keys = left || SET.changed(h).filter(k => (SET.value(h, k) || {}).mode === 'OFF' && SET.was(h, k).mode !== 'OFF');
      if (!keys.length) return;
      const d = new Date(), on = (y, m, day, hour) => new Date(y, m, day, hour).getTime(), y = d.getFullYear(), m = d.getMonth(), n = d.getDate(), next = on(y, m, n + 1, 8), old = view.kept(h.id);
      if (!left) keys.filter(k => !(old[k] > Date.now())).forEach(k => view.keep(h.id, k, next));   // one is always set
      const row = box.appendChild(el('div', 'cl-remind')), seg = el('span', 'seg'), kept = view.kept(h.id);
      row.append(el('span', null, 'Off does not end by itself. Remind me'), seg);
      for (const [word, date] of [...(d.getHours() < 20 ? [['tonight', on(y, m, n, 20)]] : []), ['tomorrow', next], ['March 15', on(y + (m > 1 ? 1 : 0), 2, 15, 8)]]) {
        const b = seg.appendChild(el('button', null, word));
        b.type = 'button';
        b.setAttribute('aria-pressed', String(kept[keys[0]] === date));
        b.addEventListener('click', () => {
          keys.forEach(k => view.keep(h.id, k, date));
          SET.draw(h);
        });
      }
    }

    // ── the ground ──
    const stone = (cls, press) => {
      const b = el('button', 'cl-stone ' + cls);
      b.type = 'button';
      b.addEventListener('click', press);
      return b;
    };
    const face = (b, ic, name, word, more) => b.append(ico(ic, 24), el('span', 'cl-stone-n', name), el('b', null, word), el('small', null, more || ''));
    function setStone(h, live, ms) {
      const d = el('div', 'cl-stone set'), key = SET.running(h) === 'day' ? 'day' : SET.running(h) || 'day', p = SET.value(h, 'prog1'), v = live && !(h.temporary && !SET.draft(h.id)) ? p[FIELD[key]] : h.now ? (ms ? K.setAt(h, ms) : h.now.setF) : null;
      const ends = SET.stages(h), i = ends.findIndex(q => q[2] === key), until = ends.length ? hourText(new Date(2000, 0, 1, 0, ends[(i + 1) % ends.length][0])) : '';
      d.append(el('span', 'cl-stone-n', viewName(h) + ' set point'));
      if (live) d.append(stepper({ key: 'g-sp', cls: 'big', text: v + '°F', still: SET.still(h), low: v <= 33, high: v >= 90, moved: SET.draft(h.id) && 'not sent yet', down: 'Lower the set point one degree', up: 'Raise the set point one degree', by: way => SET.nudge(view.houseOf(h.id), key, way) }));
      else d.append(el('b', 'cl-stone-v', v === null ? '–' : v + '°F'));
      d.append(el('small', null, ms ? 'at this hour' : h.temporary ? `Temporary${h.temporary.until ? ', until ' + SET.clockOfText(h.temporary.until) : ''}` : until ? `${STAGE[key]}, until ${until}` : ''));
      return d;
    }
    function ground(h, ms) {
      const box = view.ground, live = SET.ready(h), mine = of(h.id), here = Math.abs(ms - Date.now()) < 6 * 60000;
      if (G.id !== h.id) mine.open = '';
      Object.assign(G, { id: h.id, ms });
      clr(box);
      box.setAttribute('aria-label', h.name + ', controls');
      const full = !!SET.settings(h), list = full ? parts(h) : null, ask = SET.state(h.id), moved = SET.changed(h);
      const t = full && here && live && list.things.find(q => q.id === mine.open);
      const word = ask.said || ask.busy || ask.wait || moved.length;
      box.classList.toggle('open', !!(t || (word && !view.opened())));
      if (!view.opened() && (t || word) && here) {
        slab(box, h, t);
        return;
      }
      box.appendChild(setStone(h, live && here && !view.opened(), here ? 0 : ms));
      const e = eqNow(h, ms);
      if (!full || !here) {
        for (const [ic, name, w, on] of [['flame', 'Heat', e.unk ? '–' : e.heat ? 'On' : 'Not running', e.heat], ['vent', 'Vents', e.vent === null ? '–' : e.vent > 0 ? e.vent + '% open' : 'Closed', e.vent > 0], ['fan', 'Fans', e.fans === null ? '–' : e.fans ? 'On' : 'Not running', e.fans]]) {
          const d = box.appendChild(el('div', 'cl-stone read' + (on ? ' on' : '')));
          face(d, ic, name, w, here ? '' : e.est ? 'estimated' : 'as read');
        }
      } else {
        for (const q of list.things) {
          const st = standing(h, q), b = box.appendChild(stone(st.look, () => {
            if (view.opened()) toLine(h, q.id);
            else {
              mine.open = q.id;
              ground(view.houseOf(h.id), G.ms);
            }
          }));
          b.dataset.hook = 'climate-stone';
          b.dataset.id = q.id;
          face(b, q.icon, q.name, st.word, st.more);
          b.appendChild(el('i', 'cl-lamp'));
        }
        if (list.lost.length) {
          const b = box.appendChild(stone('lost', () => {
            view.open(h.id);
            toLine(h, 'lost');
          }));
          face(b, 'ask', `${list.lost.length} output${list.lost.length > 1 ? 's' : ''}`, 'Not named', 'switched off');
        }
      }
      const b = box.appendChild(stone('all', () => view.open(h.id)));
      b.dataset.hook = 'climate-controls';
      const hints = full && here ? ideas(h).length : 0;
      face(b, 'dial', 'All', full && live ? 'Controls' : 'Settings', hints ? `${hints} suggested` : '');
      b.classList.toggle('hinted', !!hints);
    }
    /** One thing opened across the ground: how it stands, its switch, its run, where it starts; then what a change comes to and its button. */
    function slab(box, h, t) {
      const mine = of(h.id), ask = SET.state(h.id), d = box.appendChild(el('div', 'cl-stone slab')), shut = () => {
        if (!ask.busy) {
          if (SET.changed(h).length) SET.put(h);
          ask.said = null;
        }
        mine.open = '';
        ground(view.houseOf(h.id), G.ms);
      };
      const again = () => ground(view.houseOf(h.id), G.ms), talk = ask.busy || ask.wait || ask.said;
      if (t) {
        const st = standing(h, t), who = d.appendChild(el('div', 'cl-slab-who ' + st.look));
        who.append(ico(t.icon, 32), el('b', null, t.name), el('span', null, st.look === 'auto' ? `Auto. ${st.word}F` : st.look === 'on' ? `${st.word}, in Auto` : `${st.word} ${st.more}`));
        if (!talk) {
          const go = d.appendChild(el('div', 'cl-slab-go'));
          go.append(toggle(h, t, () => auto(h)));
          if (t.kind === 'vent') go.appendChild(byHand(h, again, runner(h, t, () => auto(h))));
          else go.append(runner(h, t, () => auto(h)));
        }
      } else if (!talk) d.appendChild(setStone(h, true)).className = 'cl-slab-set';
      if (talk || SET.changed(h).length) {
        const say = d.appendChild(el('div', 'cl-set-act'));
        SET.act(h, say);
        if (ask.wait) remind(h, say);
        if (!t && SET.changed(h).length === 1) say.classList.add('plain');   // the figure beside it says what is changed
        d.classList.add('says');
      }
      if (t && !talk && standing(h, t).look === 'off') {
        remind(h, d, t.keys);
        d.classList.add('wraps');
      }
      const x = d.appendChild(el('button', 'icon-btn cl-slab-x', '×'));
      x.type = 'button';
      x.setAttribute('aria-label', 'Close');
      x.addEventListener('click', shut);
    }
    /** On the ground a press on a switch or a run is the whole change, so it is checked at once; the second press still sends it. */
    function auto(h) {
      if (SET.changed(h).length) SET.check(h);
    }

    // ── what the rules would set ──
    /** The suggestions for a house that the draft does not already hold. The crop and the light of the day ahead come with the house (h.crop). */
    function ideas(h) {
      if (!SET.settings(h) || !SET.ready(h)) return [];
      const set = now(h), prog = SET.was(h, 'prog1'), c = h.crop;
      const advise = c && root.LRFClimate && root.LRFClimate.recipes[c.key] ? over => {
        const s = { h1t: set.h1.offset, c1t: over, daysp1: prog.daysp, nitsp1: prog.nitsp, difsp1: prog.difsp, difst: prog.difst, dayst: prog.dayst, nitst: prog.nitst, alarm1l: set.alarm1l };
        return { ...root.LRFClimate.advise({ crop: c.key, sun: c.sun, settings: s }), sky: c.sky, crop: c.name };
      } : null;
      return HC.suggest({ set, prog, list: parts(h).things, advise });
    }
    const taken = (h, s) => {
      const v = SET.value(h, s.key);
      return typeof s.fields !== 'object' ? v === s.fields : Object.entries(s.fields).every(([k, x]) => v[k] === x);
    };
    function take(h, s) {
      for (const key of s.twin ? [s.key, s.twin] : [s.key]) SET.edit(h, key, s.fields);
    }
    /** The box over the board: what would change and why, one press for all of it, and then the same review as any change. */
    function advised(box, h, list) {
      const d = box.appendChild(el('section', 'cl-ideas')), rest = list.filter(s => !taken(h, s)), head = d.appendChild(el('header'));
      head.append(ico('spark', 24), el('b', 'row-name', 'Suggested settings'));
      if (!list.length) {
        d.classList.add('none');
        head.appendChild(el('span', 'cl-cap', h.crop ? 'Nothing to change today.' : 'Nothing to change. With no crop in the house, only settings that work against each other are looked for.'));
        return;
      }
      head.appendChild(el('span', 'cl-cap', rest.length ? `${list.length === 1 ? 'One change' : list.length + ' changes'}. Nothing is sent until you press Send.` : 'All in your changes, below.'));
      if (rest.length) {
        const all = head.appendChild(button(rest.length > 1 ? `Use all ${rest.length}` : 'Use it', 'main', () => {
          rest.forEach(s => take(view.houseOf(h.id), s));
          SET.check(view.houseOf(h.id));
        }));
        all.dataset.hook = 'climate-use-all';
        all.disabled = SET.still(h);
      }
      for (const s of list) {
        const r = d.appendChild(el('div', 'cl-idea' + (taken(h, s) ? ' taken' : ''))), go = r.appendChild(el('button', 'cl-idea-m'));
        go.type = 'button';
        go.append(el('b', null, s.title), el('span', 'cl-idea-v', s.from === undefined ? '' : `${s.from}° → ${s.to}°F`), el('span', 'row-detail', s.why + '.'));
        go.addEventListener('click', () => {
          if (s.stage) of(h.id).stage = s.stage;
          if (s.tune) of(h.id).tune.add(s.id);
          SET.draw(view.houseOf(h.id));
          toLine(h, s.id);
        });
        const use = r.appendChild(button(taken(h, s) ? 'Added' : 'Use', 'small', () => take(view.houseOf(h.id), s)));
        use.disabled = SET.still(h) || taken(h, s);
        use.setAttribute('aria-label', `Use: ${s.title}`);
      }
    }
    /** A suggestion drawn on its line: from where the knob is to where it would be, with a press to take it. */
    function ghost(l, h, P, s) {
      const t = l.appendChild(el('div', 'cl-ghost')), v = sv('svg', { width: B.w, height: 32, viewBox: `0 0 ${B.w} 32`, class: 'cl-chart', 'aria-hidden': 'true' }, t), a = P.X(s.from), b = P.X(s.to), way = Math.sign(b - a), right = b < B.w - 220;
      sv('path', { d: `M${a},2V16H${b - way * 5}`, class: 'go' }, v);
      sv('path', { d: `M${b - way * 7},11L${b},16L${b - way * 7},21`, class: 'tip' }, v);
      const use = t.appendChild(el('button', 'cl-ghost-b', `${s.to}° suggested`));
      use.type = 'button';
      use.disabled = SET.still(h);
      use.title = s.why;
      use.appendChild(el('span', null, 'Use'));
      use.style[right ? 'left' : 'right'] = (right ? Math.max(a, b) + 10 : B.w - Math.min(a, b) + 10) + 'px';
      use.addEventListener('click', () => take(view.houseOf(h.id), s));
    }

    // ── the board ──
    /** The set point the board is drawn for: the stage's, or the temporary one while that is in force. */
    const spOf = (h, stage) => (h.temporary && stage === SET.running(h) ? h.now.setF : SET.value(h, 'prog1')[FIELD[stage]]);
    const stageOf = h => of(h.id).stage || SET.running(h) || 'day';
    function scale(h) {
      const s = now(h), sp = h.temporary && stageOf(h) === SET.running(h) ? h.now.setF : SET.was(h, 'prog1')[FIELD[stageOf(h)]], lo = Math.floor((Math.min(s.alarm1l, sp - 8, h.now ? h.now.tempF : sp) - 4) / SNAP) * SNAP;
      const hi = Math.ceil((Math.max(s.alarm1h, sp + s.vent3.st * 5, h.now ? h.now.tempF : sp) + 4) / SNAP) * SNAP, w = B.w - 2 * PAD;
      return { lo, hi, X: f => PAD + ((clamp(f, lo, hi) - lo) / (hi - lo)) * w, F: x => lo + ((x - PAD) / w) * (hi - lo) };
    }
    function toLine(h, id) {
      const line = B.box && B.box.querySelector(`[data-line="${id}"]`);
      if (!line) return;
      line.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      line.classList.remove('here');
      void line.offsetWidth;
      line.classList.add('here');
    }
    /** Drags: by moves in px from where it was taken, so that the knob does not jump under the finger. */
    function drags(node, move) {
      node.addEventListener('pointerdown', e => {
        if (e.button > 0 || e.target.closest('button')) return;
        e.preventDefault();
        const x0 = e.clientX, y0 = e.clientY, to = q => move(q.clientX - x0, q.clientY - y0);
        const stop = () => {
          B.held = '';
          root.removeEventListener('pointermove', to);
          for (const event of ['pointerup', 'pointercancel']) root.removeEventListener(event, stop);
          if (B.house) SET.draw(view.houseOf(B.house.id));
        };
        B.held = node.dataset.at || 'x';
        root.addEventListener('pointermove', to);
        for (const event of ['pointerup', 'pointercancel']) root.addEventListener(event, stop);
      });
    }
    /** A knob on a line: drag it, or press − and + on it. o: at (id), f (where), say, put(f), low, high, cls, name */
    function knob(track, h, P, o) {
      const no = SET.still(h) || o.still, k = track.appendChild(el('div', 'cl-knob' + (o.cls ? ' ' + o.cls : '') + (o.moved ? ' moved' : '') + (no ? ' still' : '') + (B.held === o.at ? ' held' : '')));
      const x = P.X(o.f), half = o.wide ? 62 : 54;
      k.style.left = clamp(x, half, B.w - half) + 'px';
      k.style.setProperty('--tail', x - clamp(x, half, B.w - half) + 'px');
      k.dataset.at = o.at;
      const part = (sign, way) => {
        const b = k.appendChild(el('button', null, sign));
        b.type = 'button';
        b.dataset.at = o.at + way;
        b.disabled = no;
        b.setAttribute('aria-label', `${o.name}, one degree ${way < 0 ? 'lower' : 'higher'}`);
        b.addEventListener('pointerdown', e => e.stopPropagation());
        b.addEventListener('click', () => o.put(o.f + way));
      };
      part('−', -1);
      const v = k.appendChild(el('b', null, Math.round(o.f) + '°'));
      v.tabIndex = no ? -1 : 0;
      v.setAttribute('role', 'slider');
      v.setAttribute('aria-label', o.name);
      v.setAttribute('aria-valuenow', Math.round(o.f));
      v.setAttribute('aria-valuetext', Math.round(o.f) + ' degrees');
      v.dataset.at = o.at + 'v';
      v.addEventListener('keydown', e => {
        const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
        if (!way) return;
        e.preventDefault();
        e.stopPropagation();
        o.put(o.f + way);
      });
      part('+', 1);
      if (!no) drags(k, dx => o.put(P.F(x + dx)));
      return k;
    }
    function lineOf(box, h, id, icon, name, cls) {
      const l = box.appendChild(el('section', 'cl-line' + (cls ? ' ' + cls : ''))), head = l.appendChild(el('header'));
      l.dataset.line = id;
      const who = head.appendChild(el('div', 'cl-line-who'));
      who.append(ico(icon, 24), el('b', 'row-name', name));
      return { l, head, who, say: who.appendChild(el('span', 'cl-cap')), acts: head.appendChild(el('div', 'cl-line-acts')) };
    }
    /** A line's track: its trough, the set point and the air now standing through it. */
    function trackOf(l, h, P, height, sp) {
      const t = l.appendChild(el('div', 'cl-track')), s = sv('svg', { width: B.w, height, viewBox: `0 0 ${B.w} ${height}`, class: 'cl-chart', 'aria-hidden': 'true' }, t);
      t.style.height = height + 'px';
      return { t, s, over() {
        sv('line', { x1: P.X(sp), x2: P.X(sp), y1: 0, y2: height, class: 'cl-at-sp' }, s);
        if (h.now && B.nowOn) sv('line', { x1: P.X(h.now.tempF), x2: P.X(h.now.tempF), y1: 0, y2: height, class: 'cl-at-now' }, s);
      } };
    }
    const bar = (s, x0, x1, y, hgt, cls) => sv('rect', { x: Math.min(x0, x1), y, width: Math.max(0, Math.abs(x1 - x0)), height: hgt, rx: 8, class: cls }, s);
    const note = (l, text, bad) => l.appendChild(el('p', 'cl-clash' + (bad ? ' bad' : ''), text));
    const foldB = (h, id, words, box) => {
      const mine = of(h.id), b = el('button', 'icon-btn cl-tune');
      b.type = 'button';
      b.setAttribute('aria-label', words);
      b.title = words;
      b.setAttribute('aria-expanded', String(mine.tune.has(id)));
      b.dataset.at = id + 'tune';
      sv('path', { d: 'M4 6l4 4 4-4' }, sv('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, b));
      b.addEventListener('click', () => {
        if (!mine.tune.delete(id)) mine.tune.add(id);
        SET.draw(h);
      });
      box.appendChild(b);
      return mine.tune.has(id);
    };
    const figure = (h, key, o) => stepper({ key, text: o.text, still: SET.still(h) || !SET.sendable(h, o.of), low: o.v <= o.min, high: o.v >= o.max, moved: o.moved && 'not sent yet', down: o.name + ', less', up: o.name + ', more', by: way => o.put(clamp(o.v + way * (o.step || 1), o.min, o.max)) });

    function setLine(box, h, P, sp, stage) {
      const { l, who, say, acts } = lineOf(box, h, 'set', 'sun', 'Set point', 'first');
      setText(say, 'Move it and everything but the alarms moves with it.');
      const seg = acts.appendChild(el('span', 'seg'));
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', 'Which part of the day the board shows');
      for (const [key, word] of Object.entries(STAGE)) {
        const b = seg.appendChild(el('button', null, `${word} ${SET.value(h, 'prog1')[FIELD[key]]}°`));
        b.type = 'button';
        b.dataset.at = 'stage' + key;
        b.setAttribute('aria-pressed', String(key === stage));
        b.addEventListener('click', () => {
          of(h.id).stage = key;
          SET.draw(h);
        });
      }
      const { t, s } = trackOf(l, h, P, 80, sp), y = 42;
      bar(s, P.X(P.lo), P.X(P.hi), y - 3, 6, 'cl-rule');
      for (let f = P.lo; f <= P.hi; f += SNAP) {
        sv('line', { x1: P.X(f), x2: P.X(f), y1: y + 18, y2: y + 23, class: 'cl-tick' }, s);
        sv('text', { x: P.X(f), y: y + 35, 'text-anchor': f === P.lo ? 'start' : f === P.hi ? 'end' : 'middle', class: 'cl-st-h' }, s).textContent = f + '°';
      }
      if (h.now && B.nowOn) {
        const x = P.X(h.now.tempF), word = `${Math.round(h.now.tempF)}° inside now`;
        sv('line', { x1: x, x2: x, y1: 20, y2: 80, class: 'cl-at-now' }, s);
        const tag = t.appendChild(el('span', 'cl-nowtag', word));
        tag.style.left = clamp(x, 56, B.w - 56) + 'px';
      }
      const was = SET.was(h, 'prog1')[FIELD[stage]], brief = h.temporary && stage === SET.running(h);
      if (brief) setText(say, `${sp}°F for now${h.temporary.until ? ', until ' + SET.clockOfText(h.temporary.until) : ''}. After that ${was}°F, as every day.`);
      knob(t, h, P, { still: brief, at: 'k-sp', f: sp, name: STAGE[stage] + ' set point', cls: 'ink mid', moved: !brief && was !== sp, put: f => SET.setTo(view.houseOf(h.id), stage, f) });
      return who;
    }
    function heatOrCool(box, h, P, t, sp, clash) {
      const set = SET.all(h), off = restsOff(h, t, set), at = HC.startsAt(t, set, sp), heat = t.kind === 'heat', { l, say, acts } = lineOf(box, h, t.id, t.icon, t.name, standing(h, t).look);
      const st = standing(h, t);
      setText(say, st.look === 'run' ? `On, ${st.more}` : off ? `${st.word} ${st.more}` : st.look === 'on' ? `On now, in Auto` : `Auto. Runs ${heat ? 'below' : 'above'} ${at}°F`);
      if (!t.known) {
        const b = acts.appendChild(button('Name it', 'small', () => naming(h, t.id)));
        b.dataset.at = t.id + 'name';
      }
      acts.append(toggle(h, t), runner(h, t));
      const other = heat && t.id === 'h1' ? otherOf(h) : null, { t: track, s, over } = trackOf(l, h, P, other ? 68 : 44, sp);
      bar(s, P.X(P.lo), P.X(P.hi), 6, 32, 'cl-trough');
      bar(s, heat ? P.X(P.lo) : P.X(at), heat ? P.X(at) : P.X(P.hi), 6, 32, `cl-fill ${t.kind}${off ? ' off' : ''}`);
      over();
      if (other) {
        bar(s, P.X(P.lo), P.X(other.atF), 50, 10, 'cl-fill heat other');
        sv('text', { x: P.X(other.atF) + 8, y: 59, class: 'cl-other-t' }, s).textContent = `${other.name}, below ${other.atF}°${B.w < 560 ? '' : '. On its own thermostat, not on this controller'}`;
      }
      const was = now(h)[t.id];
      knob(track, h, P, { at: 'k-' + t.id, f: at, name: t.name + ' starts', cls: heat ? 'left' : 'right', moved: was.offset !== set[t.id].offset, still: !SET.sendable(h, t.id), put: f => each(view.houseOf(h.id), t, HC.startFields(t, SET.all(h), spOf(h, stageOf(h)), f, SET.settings(h))) });
      if (st.look === 'off' && !SET.still(h)) remind(h, l, t.keys);
      if (clash) note(l, clash);
      if (of(h.id).name === t.id) l.appendChild(nameBox(h, t.id));
    }
    /** The vents: five steps as a flight of stairs. The knob under it sets where the first opens, and the rest follow at the same distance; each tread is lifted for how far it opens. */
    function vents(box, h, P, t, sp, clash) {
      const set = SET.all(h), v = set.vent3, off = restsOff(h, t, set), { l, say, acts } = lineOf(box, h, 'vent', 'vent', 'Vents', standing(h, t).look), st = standing(h, t), list = HC.steps(v, sp);
      setText(say, st.look === 'run' ? `${st.word}, ${st.more}` : off ? `${st.word} ${st.more}` : st.look === 'on' ? `${st.word}, in Auto` : `Auto. Open from ${list[0].at}°F, a step every ${v.st}°`);
      acts.append(toggle(h, t), byHand(h, () => SET.draw(view.houseOf(h.id)), runner(h, t)));
      const open = foldB(h, 'vent', 'Rain, wind and travel time', acts), H = 136, base = 96, top = 20, Y = p => base - (p / 100) * (base - top), { t: track, s, over } = trackOf(l, h, P, H, sp);
      bar(s, P.X(P.lo), P.X(P.hi), top - 6, base - top + 6, 'cl-trough');
      const right = P.X(P.hi), d = list.map(q => `L${P.X(q.at)},${base}`.replace(/L.*/, `H${P.X(q.at)}V${Y(q.open)}`)).join('');
      sv('path', { d: `M${P.X(list[0].at)},${base}${d}H${right}V${base}Z`, class: 'cl-fill vent' + (off ? ' off' : '') }, s);
      over();
      list.forEach((q, i) => {
        const x0 = P.X(q.at), x1 = i < 4 ? P.X(list[i + 1].at) : right;
        if (q.at >= P.hi) return;
        const c = track.appendChild(el('button', 'cl-tread' + (now(h).vent3[q.p] !== v[q.p] ? ' moved' : ''), x1 - x0 > 40 || i === 4 ? q.open + '%' : ''));
        c.type = 'button';
        c.style.left = clamp((x0 + x1) / 2, 22, B.w - 24) + 'px';
        c.style.top = Y(q.open) + 'px';
        c.disabled = SET.still(h) || !SET.sendable(h, 'vent3');
        c.dataset.at = 'tread' + q.p;
        c.setAttribute('role', 'slider');
        c.setAttribute('aria-valuenow', q.open);
        c.setAttribute('aria-label', `Step ${i + 1}, from ${q.at}°F: how far the vents open`);
        const put = o => each(view.houseOf(h.id), t, HC.openFields(SET.all(h).vent3, q.p, o));
        c.addEventListener('keydown', e => {
          const way = { ArrowDown: -1, ArrowUp: 1 }[e.key];
          if (!way) return;
          e.preventDefault();
          put(q.open + way);
        });
        c.addEventListener('pointerdown', e => {
          if (c.disabled || e.button > 0) return;
          e.preventDefault();
          const y0 = e.clientY, move = m => put(q.open - ((m.clientY - y0) / (base - top)) * 100), stop = () => {
            root.removeEventListener('pointermove', move);
            for (const event of ['pointerup', 'pointercancel']) root.removeEventListener(event, stop);
          };
          root.addEventListener('pointermove', move);
          for (const event of ['pointerup', 'pointercancel']) root.addEventListener(event, stop);
        });
      });
      knob(track, h, P, { at: 'k-vent', f: list[0].at, name: 'Vents start to open', cls: 'low', moved: now(h).vent3.st !== v.st, still: !SET.sendable(h, 'vent3'), put: f => each(view.houseOf(h.id), t, HC.startFields(t, SET.all(h), spOf(h, stageOf(h)), f, SET.settings(h))) });
      if (st.look === 'off' && !SET.still(h)) remind(h, l, t.keys);
      if (clash) note(l, clash);
      if (open) ventTune(l, h, list);
    }
    function ventTune(l, h, list) {
      const set = SET.all(h), g = l.appendChild(el('div', 'cl-tuned')), row = (name, why, cell) => {
        const r = g.appendChild(el('div', 'cl-tuned-r'));
        r.append(el('span', 'row-name', name), el('span', 'row-detail', why));
        for (const key of HC.VENT) r.appendChild(cell(key));
      };
      const head = g.appendChild(el('div', 'cl-tuned-r head'));
      head.append(el('span'), el('span'), el('b', null, 'Vent C'), el('b', null, 'Vent D'));
      const tick = (field, name) => key => {
        const b = el('button', 'cl-flip');
        b.type = 'button';
        b.dataset.at = key + field;
        b.setAttribute('role', 'switch');
        b.setAttribute('aria-checked', String(!!set[key][field]));
        b.setAttribute('aria-label', `${HC.CODE[key]}: ${name}`);
        b.disabled = SET.still(h);
        b.addEventListener('click', () => SET.edit(h, key, { [field]: set[key][field] ? 0 : 1 }));
        return b;
      };
      row('Pulls back in rain', `to the first step, ${list[0].open}%`, tick('rainOR', 'pulls back in rain'));
      row('Pulls back in wind', 'at the weather station’s first wind alarm', tick('wind1OR', 'pulls back in wind'));
      row('Pulls back in high wind', 'at its second', tick('wind2OR', 'pulls back in high wind'));
      row('Time to open fully', 'closed to open, as timed at the house', key => figure(h, key + 'time', { of: key, v: set[key].openTime, text: set[key].openTime + ' s', name: HC.CODE[key] + ' travel time', min: 10, max: 600, step: 5, moved: set[key].openTime !== now(h)[key].openTime, put: n => SET.edit(h, key, { openTime: n }) }));
      row('Waits before it moves', 'so that a gust or a cloud does not work it', key => figure(h, key + 'wait', { of: key, v: set[key].threshold, text: set[key].threshold + ' min', name: HC.CODE[key] + ' wait', min: 0, max: 30, moved: set[key].threshold !== now(h)[key].threshold, put: n => SET.edit(h, key, { threshold: n }) }));
    }
    function alarms(box, h, P, sp, clash) {
      const set = SET.all(h), { l, say, acts } = lineOf(box, h, 'alarm', 'bell', 'Alarms', ''), open = foldB(h, 'alarm', 'A second cold alarm', acts), { t, s, over } = trackOf(l, h, P, 44, sp);
      setText(say, `Tells you under ${set.alarm1l}°F and over ${set.alarm1h}°F. They stay put when the set point moves.`);
      bar(s, P.X(P.lo), P.X(P.hi), 6, 32, 'cl-trough');
      bar(s, P.X(P.lo), P.X(set.alarm1l), 6, 32, 'cl-fill alarm cold');
      bar(s, P.X(set.alarm1h), P.X(P.hi), 6, 32, 'cl-fill alarm');
      over();
      const put = (key, low, high) => f => SET.edit(view.houseOf(h.id), key, clamp(Math.round(f), low, high));
      knob(t, h, P, { at: 'k-low', f: set.alarm1l, name: 'Cold alarm', cls: 'left', moved: set.alarm1l !== now(h).alarm1l, put: put('alarm1l', 20, set.alarm1h - 5) });
      knob(t, h, P, { at: 'k-high', f: set.alarm1h, name: 'Hot alarm', cls: 'right', moved: set.alarm1h !== now(h).alarm1h, put: put('alarm1h', set.alarm1l + 5, 131) });
      if (clash) note(l, clash);
      if (!open) return;
      const g = l.appendChild(el('div', 'cl-tuned two')), row = (name, why, part) => {
        const d = g.appendChild(el('div', 'cl-tuned-r'));
        d.append(el('span', 'row-name', name), el('span', 'row-detail', why), part);
      }, f = set.float, num = (k, name, unit, min, max) => figure(h, 'float' + k, { of: 'float', v: f[k], text: f[k] + unit, name, min, max, moved: f[k] !== now(h).float[k], put: n => SET.edit(h, 'float', { [k]: n }) });
      const b = el('button', 'cl-flip');
      b.type = 'button';
      b.dataset.at = 'floaton';
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-checked', String(!!f.on));
      b.setAttribute('aria-label', 'A second cold alarm that follows the set point');
      b.disabled = SET.still(h) || !SET.sendable(h, 'float');
      b.addEventListener('click', () => SET.edit(h, 'float', { on: f.on ? 0 : 1 }));
      row('A second cold alarm', 'follows the set point: tells you the heat is not keeping up', b);
      if (!f.on) return;
      const first = HC.startsAt({ kind: 'heat', keys: ['h1'] }, set, sp);
      row('Goes this far under the heat’s start', `so at ${first - f.under}°F now`, num('under', 'Degrees under the heat’s start', '°', 1, 20));
      row('After this long', '', num('wait', 'Minutes before it goes', ' min', 0, 60));
    }
    // what an output moves: found by running it and looking
    function naming(h, key) {
      of(h.id).name = of(h.id).name === key ? '' : key;
      SET.draw(h);
    }
    function nameBox(h, key) {
      const g = el('div', 'cl-naming'), t = { id: key, kind: key[0] === 'h' ? 'heat' : 'cool', keys: [key], name: HC.CODE[key] };
      const one = g.appendChild(el('div')), two = g.appendChild(el('div'));
      one.append(el('b', 'row-name', `1. Stand in the house and run ${HC.CODE[key]}`), runner(h, t));
      two.append(el('b', 'row-name', '2. Press what moved'));
      const row = two.appendChild(el('div', 'cl-movers'));
      for (const [as, m] of Object.entries(HC.MOVES)) {
        if ((as === 'heater') !== (t.kind === 'heat') && as !== 'none') continue;
        const b = row.appendChild(el('button', 'cl-mover'));
        b.type = 'button';
        b.append(ico(m.icon, 32), el('span', null, m.name));
        b.addEventListener('click', () => {
          of(h.id).name = '';
          view.name(h.id, key, { as, name: m.name });
        });
      }
      return g;
    }
    function lostLine(box, h, lost) {
      const { l, say } = lineOf(box, h, 'lost', 'ask', `${lost.length} output${lost.length > 1 ? 's' : ''} not named`, 'lost'), row = l.appendChild(el('div', 'cl-lost')), open = of(h.id).name;
      setText(say, 'Switched off. Nobody has written down what they move, so they have no switch yet.');
      for (const key of lost) {
        const b = row.appendChild(el('button', 'cl-chip-o', HC.CODE[key]));
        b.type = 'button';
        b.dataset.at = key + 'name';
        b.setAttribute('aria-expanded', String(open === key));
        b.addEventListener('click', () => naming(h, key));
      }
      if (lost.includes(open)) l.appendChild(nameBox(h, open));
    }

    // ── under the board: what is set once, or works by the clock ──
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
      fold('shade', 'shade', 'Shade', set.shade.mode === 'off' ? 'Off' : `Draws over ${set.shade.at}°F`, b => {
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
      const scroller = box.parentElement, stood = scroller.scrollTop;   // the lines are drawn anew: the page stays where it was
      B.house = h;
      const list = clr(box.querySelector('.cl-lines')), foot = box.querySelector('.cl-foot'), tail = clr(box.querySelector('.cl-under'));
      B.w = Math.max(280, list.clientWidth - 2);
      if (!SET.settings(h)) {
        list.appendChild(el('p', 'cl-none', h.now ? 'The greenhouse service does not give this house’s settings yet. They are in HeadGrower.' : 'No reading from this house.'));
        clr(foot);
        return;
      }
      const stage = stageOf(h), sp = spOf(h, stage), set = SET.all(h), { things, lost } = parts(h), P = B.held && B.P ? B.P : (B.P = scale(h)), clash = HC.clashes(things, set, sp, otherOf(h));
      B.nowOn = stage === SET.running(h);   // the air now says nothing of another part of the day
      const hints = ideas(h);
      advised(list, h, hints);
      setLine(list, h, P, sp, stage);
      for (const t of things) (t.kind === 'vent' ? vents : heatOrCool)(list, h, P, t, sp, clash[t.id]);
      alarms(list, h, P, sp, clash.alarm);
      if (lost.length) lostLine(list, h, lost);
      for (const s of hints) {
        const line = list.querySelector(`[data-line="${s.id}"]`);
        if (!line || taken(h, s) || s.to === undefined) continue;
        if (s.stage && s.stage !== stage) continue;
        const g = el('div');
        line.querySelector('.cl-track').after(g);
        ghost(g, h, P, s);
      }
      for (const b of list.querySelectorAll('[data-line=set] header .seg button')) b.classList.toggle('hinted', hints.some(s => s.stage && 'stage' + s.stage === b.dataset.at && !taken(h, s)));
      rest(tail, h);
      const says = SET.act(h, foot);
      if (says && SET.state(h.id).wait) remind(h, foot);
      const no = says ? '' : SET.gate(h);
      if (no) foot.appendChild(el('p', 'cl-cap', no));
      foot.classList.toggle('on', says || !!no);
      scroller.scrollTop = stood;
    }
    /** The board in an open house: its frame once, its lines at every change. */
    function mount(host) {
      B.box = host.appendChild(el('div', 'cl-board'));
      B.box.append(el('div', 'cl-lines'), el('div', 'cl-under'), el('div', 'cl-set-act cl-foot'));
      return B.box;
    }
    SET.onDraw(h => {
      if (B.box && B.box.isConnected && view.opened() === h.id) board(h);
      if (G.id === h.id) ground(h, G.ms);
    });
    /* while something runs by hand its minutes are counted down; nothing ticks otherwise */
    setInterval(() => {
      const h = view.ground.isConnected && G.id && view.houseOf(G.id);
      if (!h || document.hidden || B.held || !SET.settings(h)) return;
      const on = parts(h).things.some(t => runOf(h, t));
      if (on) SET.draw(h);
      else if (G.ran) view.reload();   // it has ended: what the controller did next is read, not supposed
      G.ran = on;
    }, 1000);
    return { ground, board, mount, words, toLine, things: h => (SET.settings(h) ? parts(h).things : []), standing };
  }
  root.LRFClimateBoard = { start };
})(window);
