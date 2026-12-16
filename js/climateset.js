/* What is changed on the Climate page and not yet sent, and the two presses that send it (#505); with the set points of a house's day,
 * in their block. The ground's switches and the board of temperatures (js/climateboard.js) change the same draft, so a house has one list
 * of changes and one button, wherever they were made.
 *
 * A change takes two presses, as on the owner's Houses page. The first has the greenhouse service check it against the controller and
 * write it out in its own words; the second sends exactly that. This file never says that something is done on its own account: it
 * gives the service's answer. Its limits and its freeze guard are the service's too; what js/housecontrols.js holds back here is only so
 * that a knob does not go where the service would refuse it.
 *   GET  /houses/settings?house=                      -> js/housecontrols.js, at its head
 *   POST /houses/propose { house, changes, reason }   -> { ok, say, confirm, change: { id } } or { ok: false, error }
 *   POST /houses/approve { id, confirm }              -> { ok, note, holding, change: { status } }; Hold is id "hold", allowing changes again "clear"
 * None of the three is served yet. Until /houses/status says { changes: true } nothing here can be pressed and none is asked.
 *
 * start(view) gives back { fill, at, draft, ready } for the page, and for the board { gate, offered, settings, value, edit, drop, put,
 * changed, check, act, running, onDraw, stepper, said }.
 * view: oldRead (is a house's reading old), status (the service's last word on itself), ask (js/service.js), changed (draw what a draft
 * changes elsewhere on the page), reload (read the houses again), words (a change in words, from the board).
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit, HC = root.LRFHouseControls;
  const { clamp, clr, el, heatTonight, hourText, setText, stagesOf, sv, whenWords } = K;
  const DAY = 1440, LEAST = 33, MOST = 90;   // °F: how far the buttons go; what may be sent is the service's to say
  const READ_IT = 1500;                      // ms the second button waits, so that the words are read
  const KEEPS = 14 * 60000;                  // how long the service keeps what it wrote out
  /* a stage of the controller's day, as it is called here, in the order it is listed */
  const STAGE = { day: 'Day', nite: 'Night', dif: 'Pre-dawn' };
  const ORDER = Object.keys(STAGE);
  const FIELD = { day: 'daysp', nite: 'nitsp', dif: 'difsp' }, START = { day: 'dayst', nite: 'nitst', dif: 'difst' };
  const clock = minutes => hourText(new Date(2000, 0, 1, 0, minutes));
  const minutesOf = s => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(s || ''));
    return m ? +m[1] * 60 + +m[2] : null;
  };
  const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const clockOfText = s => (minutesOf(s) === null ? '' : clock(minutesOf(s)));
  const button = (words, kind, press) => {
    const b = el('button', 'btn' + (kind ? ' ' + kind : ''), words);
    b.type = 'button';
    b.addEventListener('click', press);
    return b;
  };
  /** Runs `step` at a press, and again and again while the press is held; the keyboard's press once. The button may be drawn anew under the finger. */
  function holding(b, step) {
    b.addEventListener('pointerdown', e => {
      if (e.button > 0 || b.disabled) return;
      let held = 0;
      const again = wait => { held = setTimeout(() => { step(); again(90); }, wait); };
      const stop = () => {
        clearTimeout(held);
        for (const event of ['pointerup', 'pointercancel', 'blur']) root.removeEventListener(event, stop, true);
      };
      for (const event of ['pointerup', 'pointercancel', 'blur']) root.addEventListener(event, stop, true);
      again(420);
      step();
    });
    b.addEventListener('click', e => { if (e.detail === 0) step(); });
    return b;
  }
  /** − value +. o: text, down and up (what each press does, said), by (step of one), low and high (nothing further), moved, key (to keep the keyboard's place) */
  function stepper(o) {
    const box = el('span', 'cl-stepper' + (o.cls ? ' ' + o.cls : ''));
    const press = (sign, words, way, stop) => {
      const b = box.appendChild(el('button', 'icon-btn', sign));
      b.type = 'button';
      b.setAttribute('aria-label', words);
      if (o.key) b.dataset.at = o.key + way;
      b.disabled = !!o.still || !!stop;
      return holding(b, () => o.by(way));
    };
    press('−', o.down, -1, o.low);
    const value = box.appendChild(el('output', 'cl-set-v' + (o.moved ? ' moved' : ''), o.text));
    if (o.moved) value.title = o.moved;
    press('+', o.up, 1, o.high);
    return box;
  }

  function start(view) {
    const KEPT = {};         // by house: { d: { [key]: what it would be }, wait, busy, arm, said, undo }
    const of = id => (KEPT[id] = KEPT[id] || { d: {}, wait: null, busy: '', arm: '', said: null, undo: null });
    const DRAWN = { box: null, house: null }, AFTER = [];
    let mark = null, hour = Date.now();

    // ── what a house is set to, and what it would be ──
    const settings = h => h.settings || null;
    /** As the controller has it; undefined where it was not given. */
    function was(h, key) {
      if (key !== 'prog1') return settings(h) ? settings(h).set[key] : undefined;
      const { set, stageStart } = h.controller;
      return Object.fromEntries(ORDER.flatMap(k => [[FIELD[k], set[k]], [START[k], stageStart[k]]]));
    }
    const value = (h, key) => (key in of(h.id).d ? of(h.id).d[key] : was(h, key));
    const all = h => ({ ...(settings(h) || { set: {} }).set, ...of(h.id).d });
    const changed = h => Object.keys(of(h.id).d);
    /** The set points a draft would give, for the charts and the estimate; null while none is moved. */
    function draft(id) {
      const p = of(id).d.prog1;
      return p ? { ...Object.fromEntries(ORDER.map(k => [k, p[FIELD[k]]])), start: Object.fromEntries(ORDER.map(k => [k, p[START[k]]])) } : null;
    }

    // ── what may be pressed ──
    const offered = () => (view.status() || {}).changes === true;
    /** Why nothing can be sent to a house just now; empty when it can. */
    function gate(h) {
      if (!h.now) return 'No reading from this house, so nothing can be sent.';
      if (!h.sends) return 'Changes are switched off at the greenhouse service.';
      if (h.stopped) return `Changes to this house are stopped. ${h.stopped.why}`.trim();
      if (h.hold) return 'Settings are locked: nothing can be sent to this house until you unlock them. It keeps running as it is.';
      if (view.oldRead(h)) return 'The reading is old, so nothing is sent until the house is read again.';
      return '';
    }
    const still = h => !offered() || !!gate(h) || !!of(h.id).busy || !!of(h.id).wait;
    /** Whether a setting can be sent from here at all: the service says which it knows how to write. */
    const sendable = (h, key) => key === 'prog1' || (!!settings(h) && settings(h).can.includes(key));
    const follows = h => value(h, 'prog1').difsp === value(h, 'prog1').nitsp;   // before day goes with the night while the two are equal
    /** The stage in force now. */
    function running(h) {
      const stages = stagesOf(h), d = new Date(), m = d.getHours() * 60 + d.getMinutes();
      if (!stages.length) return '';
      return (stages.filter(q => q[0] <= m).pop() || stages[stages.length - 1])[2];
    }
    /** Whether what is drafted is one figure, the set point in force now: that can be kept for every day, or only until the next stage. */
    function brief(h) {
      const d = of(h.id).d, key = FIELD[running(h)];
      if (!sendable(h, 'temp') || Object.keys(d).join() !== 'prog1') return false;
      return Object.entries(d.prog1).every(([k, v]) => k === key || v === was(h, 'prog1')[k] || (k === 'difsp' && key === 'nitsp' && v === d.prog1.nitsp));
    }
    const nextStart = h => {
      const all = stagesOf(h), i = all.findIndex(q => q[2] === running(h));
      return all.length ? clock(all[(i + 1) % all.length][0]) : '';
    };
    const ready = h => offered() && stagesOf(h).length === 3 && !gate(h);

    /** Changes fields of a setting in the draft. A setting back at what the controller has is not a change. */
    function edit(h, key, fields) {
      const mine = of(h.id), old = was(h, key);
      if (mine.busy || mine.wait || gate(h) || old === undefined || !sendable(h, key)) return false;
      const first = !changed(h).length, now = fields !== null && typeof fields === 'object' ? { ...value(h, key), ...fields } : fields;
      if (HC.same(now, old)) delete mine.d[key];
      else mine.d[key] = now;
      mine.said = null;
      mine.undo = null;
      draw(h);
      if (key === 'prog1') view.changed(h, first && key in mine.d);
      return true;
    }
    /** A set point by whole degrees. Night takes the pre-dawn one with it while the two are equal, unless `alone`. */
    function setTo(h, key, degrees, alone) {
      const v = clamp(Math.round(degrees), LEAST, MOST), fields = { [FIELD[key]]: v };
      if (key === 'nite' && !alone && follows(h)) fields.difsp = v;
      if (key === 'dif' && !alone && follows(h)) fields.nitsp = v;
      return edit(h, 'prog1', fields);
    }
    const nudge = (h, key, by) => setTo(h, key, value(h, 'prog1')[FIELD[key]] + by);
    /** When a stage starts, to 15 minutes, kept between the ones beside it: the controller wants pre-dawn, day and night in that order. */
    function startTo(h, key, minutes) {
      const p = value(h, 'prog1'), order = ['dif', 'day', 'nite'], i = order.indexOf(key);
      const low = i ? minutesOf(p[START[order[i - 1]]]) + 15 : 0, high = i < 2 ? minutesOf(p[START[order[i + 1]]]) - 15 : DAY - 15;
      return edit(h, 'prog1', { [START[key]]: hhmm(clamp(Math.round(minutes / 15) * 15, low, high)) });
    }
    function drop(h, key) {
      const d = of(h.id).d, twin = { vent3: 'vent4', vent4: 'vent3' }[key];
      if (twin in d && HC.same(HC.moved(key, was(h, key), d[key]), HC.moved(twin, was(h, twin), d[twin]))) delete d[twin];   // both vents, said as one
      delete d[key];
      of(h.id).wait = null;
      draw(h);
      if (key === 'prog1') view.changed(h);
    }
    function put(h) {
      const mine = of(h.id);
      mine.d = {};
      mine.wait = null;
      draw(h);
      view.changed(h);
    }

    // ── the two presses ──
    const answer = async (path, body) => {
      try {
        return await view.ask(path, { body });
      } catch (e) {
        /* refused in words is an answer; anything else is not knowing, and is said as that */
        return { ok: false, error: e.message, unknown: e.status !== 400 && e.status !== 409 };
      }
    };
    async function check(h) {
      const mine = of(h.id), changes = brief(h) && mine.once ? [{ key: 'temp', value: mine.d.prog1[FIELD[running(h)]] }] : changed(h).map(key => ({ key, value: key === 'temp' ? mine.d.temp : HC.moved(key, was(h, key), mine.d[key]) }));
      if (!changes.length) return;
      mine.busy = 'Checking it against the controller…';
      draw(h);
      const said = await answer('/houses/propose', { house: h.id, changes, reason: 'Set from the planner’s Climate page' });
      mine.busy = '';
      if (said.ok === true && said.confirm && said.change) mine.wait = { id: said.change.id, confirm: said.confirm, words: String(said.say || said.confirm), at: Date.now() };
      else mine.said = { bad: true, text: 'Not sent. ' + String(said.error || 'The greenhouse service refused it.') };
      draw(h);
      if (mine.wait) setTimeout(() => draw(h), READ_IT);
    }
    async function send(h) {
      const mine = of(h.id), wait = mine.wait;
      if (!wait || mine.busy || Date.now() - wait.at < READ_IT) return;
      mine.wait = null;
      if (Date.now() - wait.at > KEEPS) {
        mine.said = { bad: true, text: 'Not sent. Too long since it was checked: check it again.' };
        draw(h);
        return;
      }
      const back = Object.fromEntries(changed(h).map(key => [key, was(h, key)])), runs = changed(h).some(key => ['ON', 'MAN'].includes((mine.d[key] || {}).mode));
      mine.busy = 'Sending to the controller…';
      draw(h);
      const said = await answer('/houses/approve', { id: wait.id, confirm: wait.confirm }), status = (said.change || {}).status, note = String(said.note || said.error || '');
      mine.busy = '';
      if (said.ok === true && status === 'done') mine.said = { bad: false, text: said.holding ? note : 'Done. ' + note };
      else if (said.ok === true && status === 'sent') mine.said = { bad: false, text: 'Sent, not yet confirmed. ' + note };
      else if (said.unknown || ['sending', 'unknown', 'unconfirmed'].includes(status)) mine.said = { bad: true, text: `Not confirmed. ${note} Look at the controller in HeadGrower before trying again.` };
      else mine.said = { bad: true, text: 'Not sent. ' + (note || 'The greenhouse service refused it.') };
      mine.undo = status === 'done' && !runs && !mine.once ? back : null;
      mine.once = false;
      mine.d = {};
      draw(h);
      view.changed(h);
      view.reload();
    }
    /** Back to what it was before the last change: a change like any other, so it is checked and sent like one. */
    function undo(h) {
      const mine = of(h.id);
      mine.d = { ...mine.undo };
      mine.undo = null;
      mine.said = null;
      view.changed(h);
      check(h);
    }
    /** Hold a house, let it go, or allow changes again. Taking a guard away takes two presses. */
    async function guard(h, id, confirm, again) {
      const mine = of(h.id);
      if (again && mine.arm !== id) {
        mine.arm = id;
        draw(h);
        setTimeout(() => {
          if (mine.arm !== id) return;
          mine.arm = '';
          draw(h);
        }, 8000);
        return;
      }
      mine.arm = '';
      mine.busy = 'One moment…';
      draw(h);
      const said = await answer('/houses/approve', { id, confirm });
      mine.busy = '';
      mine.said = said.ok === true ? { bad: false, text: String(said.note || '') } : { bad: true, text: 'Not changed. ' + String(said.error || '') };
      draw(h);
      view.reload();
    }

    // ── drawing ──
    /** What a draft would do tonight, by the same estimate as the rest of the page. */
    function effect(h, d) {
      const before = heatTonight(h), now = heatTonight(h, d);
      if (!before || !now) return 'No forecast covers tonight, so what it would do is not estimated.';
      const a = Math.round(before.lowF), b = Math.round(now.lowF), low = a === b ? `Lowest tonight stays about ${b}°F` : `Lowest tonight: about ${b}°F instead of ${a}°F`;
      const by = now.by === 'controller' ? `Main heat from ${whenWords(now.ms).replace(/^(tonight )?around /, 'about ')}.` : !now.other ? 'No heat needed.' : h.ownThermostatF !== null ? `The boiler’s own thermostat keeps it at ${now.other.atF}°F.` : `The backup heater starts at ${now.other.atF}°F, before the main heat.`;
      return `${low} (estimated). ${by}`;
    }
    /** What has been changed and its button, the service's words and theirs, or its answer. The same wherever a house is changed. */
    function act(h, box) {
      const mine = of(h.id), list = changed(h), line = (cls, text) => {
        const p = box.appendChild(el('p', cls, text));
        p.setAttribute('role', 'status');
        return p;
      };
      const pair = (...buttons) => box.appendChild(el('div', 'cl-set-go')).append(...buttons);
      clr(box);
      box.classList.toggle('asks', !!mine.wait);
      if (mine.busy) line('cl-cap', mine.busy);
      else if (mine.wait) {
        line('cl-cap', 'This is what will be sent:');
        line('cl-words', mine.wait.words);
        const go = button(`Send to ${root.LRFHouses.short(h)}`, 'main', () => send(h));
        go.disabled = Date.now() - mine.wait.at < READ_IT - 50;
        go.dataset.hook = 'climate-send';
        pair(button('Go back', 'quiet', () => { mine.wait = null; draw(h); }), go);
      } else if (list.length) {
        const chips = box.appendChild(el('div', 'cl-moves'));
        for (const key of list) {
          for (const words of view.words(h, key, was(h, key), mine.d[key])) {
            const c = chips.appendChild(el('button', 'cl-move', words));
            c.type = 'button';
            c.title = 'Press to leave this as it was';
            c.addEventListener('click', () => drop(h, key));
          }
        }
        if (brief(h)) {
          const seg = box.appendChild(el('span', 'seg cl-once'));
          seg.setAttribute('role', 'group');
          seg.setAttribute('aria-label', 'For how long');
          for (const [once, word] of [[false, 'Every day'], [true, `Only until ${nextStart(h)}`]]) {
            const b = seg.appendChild(el('button', null, word));
            b.type = 'button';
            b.setAttribute('aria-pressed', String(!!mine.once === once));
            b.addEventListener('click', () => { mine.once = once; draw(h); });
          }
        }
        if (mine.d.prog1 && !(brief(h) && mine.once)) line('cl-cap', effect(h, draft(h.id)));
        if (mine.said) line('cl-said' + (mine.said.bad ? ' bad' : ''), mine.said.text);
        const go = button('Review change' + (list.length > 1 ? 's' : ''), 'main', () => check(h));
        go.dataset.hook = 'climate-check';
        pair(button('Cancel', 'quiet', () => put(h)), go);
      } else if (mine.said && mine.said.text) {
        line('cl-said' + (mine.said.bad ? ' bad' : ''), mine.said.text);
        if (mine.undo) pair(button('Put it back', 'small', () => undo(h)), button('OK', 'small', () => { mine.said = null; draw(h); }));
      }
      return !!box.firstChild;
    }
    /** Lock a house's settings, or let them go; after a change that failed, allow changes again. */
    function lock(h, box) {
      const mine = of(h.id);
      if (mine.busy || mine.wait || changed(h).length) return;
      if (h.stopped) box.appendChild(button(mine.arm === 'clear' ? 'Press again to allow changes' : 'I have checked HeadGrower. Allow changes again', 'small', () => guard(h, 'clear', h.id, true)));
      else if (h.sends) {
        const b = box.appendChild(button(!h.hold ? 'Lock settings' : mine.arm === 'hold' ? 'Press again to unlock' : 'Unlock settings', 'small', () => guard(h, 'hold', h.id + (h.hold ? ' off' : ' on'), h.hold)));
        b.title = 'Blocks every change sent from here. The house keeps running on the settings it has.';
        b.dataset.hook = 'climate-hold';
      }
    }
    /** The controller's day, midnight to midnight: each stage as high as its set point. Where changes are taken, its top is dragged for the temperature and its edge for the hour. */
    function strip(h, live) {
      const stages = stagesOf(h, draft(h.id)), W = 320, TOP = 24, FOOT = 72, box = el('div', 'cl-sched'), s = sv('svg', { viewBox: `0 0 ${W} 92`, class: 'cl-chart', role: 'img' }, box);
      const temps = stages.map(q => q[1]), low = Math.min(...temps, 40) - 4, high = Math.max(...temps, 60) + 2;
      const X = m => (m / DAY) * W, Y = f => FOOT - 8 - ((f - low) / (high - low)) * (FOOT - 8 - TOP);
      s.setAttribute('aria-label', stages.map(([from, f, key]) => `${STAGE[key]} from ${clock(from)}, ${f}°F`).join('; '));
      const parts = stages.flatMap(([from, f, key], i) => {
        const to = stages[(i + 1) % stages.length][0];
        return (to > from ? [[from, to]] : [[0, to], [from, DAY]]).map(([a, b]) => ({ a, b, f, key }));
      }).filter(p => p.b > p.a).sort((x, y) => x.a - y.a);
      const clip = sv('clipPath', { id: 'clSchedClip' }, s);
      sv('rect', { x: 0, y: 4, width: W, height: FOOT - 4, rx: 8 }, clip);
      const g = sv('g', { 'clip-path': 'url(#clSchedClip)' }, s);
      for (const p of parts) {
        sv('rect', { x: X(p.a), y: 4, width: X(p.b) - X(p.a), height: FOOT - 4, class: 'cl-st ' + p.key }, g);
        sv('rect', { x: X(p.a), y: Y(p.f), width: X(p.b) - X(p.a), height: FOOT - Y(p.f), class: 'cl-st-f ' + p.key }, g);
      }
      for (const p of parts) {
        if (p.b - p.a < 100) continue;
        const t = sv('text', { x: X((p.a + p.b) / 2), y: Y(p.f) - 6, 'text-anchor': 'middle', class: 'cl-st-t ' + p.key }, s);
        t.textContent = p.b - p.a > 280 ? `${STAGE[p.key]} ${p.f}°` : `${p.f}°`;
      }
      if (live) {
        for (const p of parts) sv('rect', { x: X(p.a), y: Y(p.f) - 10, width: X(p.b) - X(p.a), height: 20, class: 'cl-grab ns', 'data-st': p.key }, s);
        for (const [from, , key] of stages) {
          sv('rect', { x: X(from) - 1.5, y: FOOT - 30, width: 3, height: 22, rx: 1.5, class: 'cl-edge' }, s);
          sv('rect', { x: X(from) - 10, y: 4, width: 20, height: FOOT, class: 'cl-grab ew', 'data-sh': key }, s);
        }
        s.addEventListener('pointerdown', e => {
          const on = e.target.closest('[data-st], [data-sh]');
          if (!on || e.button > 0 || still(h)) return;
          e.preventDefault();
          const r = s.getBoundingClientRect(), k = W / r.width, { st, sh } = on.dataset, y0 = e.clientY, f0 = value(h, 'prog1')[FIELD[st || 'day']];
          const move = q => (sh ? startTo(DRAWN.house, sh, ((q.clientX - r.left) * k / W) * DAY) : setTo(DRAWN.house, st, f0 - (q.clientY - y0) / 4));
          const stop = () => {
            root.removeEventListener('pointermove', move);
            for (const event of ['pointerup', 'pointercancel']) root.removeEventListener(event, stop);
          };
          root.addEventListener('pointermove', move);
          for (const event of ['pointerup', 'pointercancel']) root.addEventListener(event, stop);
        });
      }
      mark = sv('line', { y1: 4, y2: FOOT, class: 'cl-st-now' }, s);
      for (const [m, word, anchor] of [[0, 'Midnight', 'start'], [360, '6 am', 'middle'], [720, 'Noon', 'middle'], [1080, '6 pm', 'middle'], [DAY, 'Midnight', 'end']]) sv('text', { x: X(m), y: 87, 'text-anchor': anchor, class: 'cl-st-h' }, s).textContent = word;
      at(hour);
      return box;
    }
    function at(ms) {
      hour = ms;
      if (!mark) return;
      const d = new Date(ms), x = ((d.getHours() * 60 + d.getMinutes()) / DAY) * 320;
      mark.setAttribute('x1', x);
      mark.setAttribute('x2', x);
    }
    /** What stands in the way of the programme, in words; nothing when the house runs as it is set. */
    function standing(h, live) {
      const out = [];
      if (h.temporary) {
        const until = clockOfText(h.temporary.until);
        out.push(`Running now: ${h.now.setF}°F, a temporary set point${until ? `, until ${until}` : ''}.`);
      }
      if (!h.now) return ['No reading from this house.'];
      if (live) return gate(h) ? [...out, gate(h)] : out;
      if (h.hold) out.push('Settings are locked: nothing can be sent to this house.');
      if (h.stopped) out.push('Changes to this house are stopped until you allow them on the Houses page.');
      return [...out, 'Set points are changed on the Houses page or in HeadGrower.'];
    }
    function block(h) {
      const live = offered() && stagesOf(h).length === 3, body = clr(DRAWN.box.body), stages = stagesOf(h, draft(h.id)), p = value(h, 'prog1'), old = was(h, 'prog1'), no = still(h);
      if (stages.length) body.appendChild(strip(h, live && !no));
      const ends = Object.fromEntries(stages.map(([, , key], i) => [key, stages[(i + 1) % stages.length][0]]));
      for (const [from, degrees, key] of [...stages].sort((a, b) => ORDER.indexOf(a[2]) - ORDER.indexOf(b[2]))) {
        const r = body.appendChild(el('div', 'cl-set-r')), x = r.appendChild(el('span')), name = STAGE[key].toLowerCase(), tied = key === 'dif' && follows(h);
        x.append(el('b', 'row-name', STAGE[key]), el('span', 'row-detail', clock(from) + ' to ' + clock(ends[key])));
        if (key === running(h)) x.appendChild(el('em', 'cl-now', 'now'));
        if (live && tied) {
          const b = r.appendChild(el('span', 'cl-tied', 'same as Night'));
          const apart = b.appendChild(el('button', 'cl-link', 'Change'));
          apart.type = 'button';
          apart.setAttribute('aria-label', 'Give pre-dawn a set point of its own');
          apart.disabled = no;
          apart.addEventListener('click', () => setTo(h, 'dif', degrees + 1, true));
          r.appendChild(el('output', 'cl-set-v' + (p.difsp !== old.difsp ? ' moved' : ''), degrees + '°F')).hidden = true;
        } else if (live) {
          r.appendChild(stepper({ key: 'sp-' + key, text: degrees + '°F', still: no, low: degrees <= LEAST, high: degrees >= MOST, moved: p[FIELD[key]] !== old[FIELD[key]] && `was ${old[FIELD[key]]}°F`,
            down: `One degree lower by ${name}`, up: `One degree higher by ${name}`, by: way => nudge(DRAWN.house, key, way) }));
        } else r.appendChild(el('output', 'cl-set-v', degrees + '°F'));
      }
      if (!stages.length && h.now && h.now.setF !== null) body.appendChild(el('div', 'cl-set-r')).append(el('b', 'row-name', 'At the last reading'), el('b', 'cl-set-v', h.now.setF + '°F'));
      if (live) {
        const foot = body.appendChild(el('div', 'cl-set-act'));
        if (!view.elsewhere()) act(h, foot);
        if (h.temporary && sendable(h, 'temp') && !no && !changed(h).length) {
          foot.appendChild(button('End the temporary set point', 'small', () => {
            of(h.id).d.temp = null;
            check(h);
          }));
        }
        lock(h, foot);
      }
      const words = standing(h, live).join(' ');
      setText(DRAWN.box.note, words);
      DRAWN.box.note.hidden = !words;
    }
    /** Draws a house's controls again wherever they stand, keeping the keyboard's place. */
    function draw(h) {
      const held = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.at : '';
      if (DRAWN.house && DRAWN.house.id === h.id && DRAWN.box && DRAWN.box.body.isConnected) block(h);
      for (const run of AFTER) run(h);
      if (!held) return;
      const again = [...document.querySelectorAll(`[data-at="${held}"]`)].find(b => b.getClientRects().length);
      if (again) again.focus({ preventScroll: true });
    }
    /** New readings: a draft that was made from something else is let go, and never sent as a different change than it was. */
    function read(h) {
      const mine = of(h.id), key = JSON.stringify([h.controller, settings(h) && settings(h).set]);
      if (mine.from && mine.from !== key && !mine.busy) {
        mine.d = {};
        mine.wait = null;
      }
      mine.from = key;
    }
    function fill(h, box) {
      setText(box.now, h.now && h.now.setF !== null ? `${view.oldRead(h) ? 'was' : 'now'} ${h.now.setF}°F` : '');
      Object.assign(DRAWN, { box, house: h });
      if (box.body.isConnected) draw(h);
      else requestAnimationFrame(() => draw(h));
    }
    return { act, all, at, changed, check, clockOfText, draft, draw, drop, edit, fill, gate, nudge, offered, onDraw: run => AFTER.push(run), put, read, ready, running, sendable, setTo, settings, still, stages: h => stagesOf(h, draft(h.id)), value, was, state: of };
  }
  root.LRFClimateSet = { start, stepper, button, STAGE, FIELD, START };
})(typeof window !== 'undefined' ? window : globalThis);
