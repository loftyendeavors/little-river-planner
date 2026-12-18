/* What is changed on the Climate page and not yet sent, and the two presses that send it (#505); with the set points of a house's day,
 * in their block. The panel of switches and the open house's controls (js/climateboard.js) change the same draft, so a house has one list
 * of changes and one button, wherever they were made.
 *
 * A change takes two presses, as on the owner's Houses page. The first has the greenhouse service check it against the controller and
 * write it out in its own words; the second sends exactly that. This file never says that something is done on its own account: it
 * gives the service's answer. Its limits and its freeze guard are the service's too; what js/housecontrols.js holds back here is only so
 * that a knob does not go where the service would refuse it.
 *   GET  /houses/settings?house=                      -> js/housecontrols.js, at its head
 *        with prog1, the programme as the controller has it now: the reading's can be 15 minutes old
 *   POST /houses/propose { house, changes, reason }   -> { ok, say, confirm, change: { id } } or { ok: false, error }
 *        shut: true closes the house up for wind (the service keeps what each thing was on), open: true puts it back;
 *        a timed run is one change: what the service writes out covers the switching off after it, and it sends both
 *   POST /houses/approve { id, confirm }              -> { ok, note, holding, part: some of it went and the rest did not, change: { status } }; Hold is id "hold", allowing changes again "clear", Autopilot off "pilot"
 * Until /houses/status says { changes: true } nothing here can be pressed and none is asked. What a house is set to comes with its reading
 * before that (js/climateview.js), and is then only to look at: look(h).
 *
 * start(view) gives back { fill, draft, ready } for the page, and for the board { gate, offered, settings, value, edit, drop, put,
 * changed, check, act, running, onDraw, stepper, said }.
 * view: oldRead (is a house's reading old), status (the service's last word on itself), ask (js/service.js), changed (draw what a draft
 * changes elsewhere on the page), reload (read the houses again), words (a change in words, from the board).
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit, HC = root.LRFHouseControls;
  const { clamp, clr, el, heatTonight, hourText, setText, stagesOf, whenWords } = K;
  const DAY = 1440, LEAST = 33, MOST = 90;   // °F: how far the buttons go; what may be sent is the service's to say
  const READ_IT = 1500;                      // ms the second button waits, so that the words are read
  const SENDING = 110000;                    // ms a send may take: the service waits for the controller to read it back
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
    const of = id => (KEPT[id] = KEPT[id] || { d: {}, wait: null, busy: '', arm: '', said: null, undo: null, as: '', hours: '' });
    const DRAWN = { box: null, house: null }, AFTER = [];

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
    /** A house whose settings are read while nothing can be sent: they are shown as they stand, with nothing to press. */
    const look = h => !offered() && !!settings(h);
    /** Why nothing can be sent to a house just now; empty when it can. */
    function gate(h) {
      if (!h.now) return 'No reading from this house, so nothing can be sent.';
      if (!h.sends) return 'Changes are switched off at the greenhouse service.';
      if (h.stopped) return `Changes to this house are stopped. ${h.stopped.why}`.trim();
      if (h.hold) return 'Settings are locked: nothing can be sent to this house until you unlock them. It keeps running as it is.';
      if (view.oldRead(h)) return 'The reading is old, so nothing is sent until the house is read again.';
      if (!settings(h)) return 'This house’s settings have not been read yet, so nothing can be sent.';
      return '';
    }
    /** A change has gone out and the house has not been read again since: what is known of it is from before the change, so nothing is judged or sent by it. */
    const stale = h => !!of(h.id).sentAt && !((settings(h) || {}).askedAt >= of(h.id).sentAt);   // by when it was asked for: a reading begun before the change was answered can hold what it was
    const still = h => !offered() || !!gate(h) || stale(h) || !!of(h.id).busy || !!of(h.id).wait;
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
      const first = !changed(h).length;
      mine.as = '';
      const now = fields !== null && typeof fields === 'object' ? { ...value(h, key), ...fields } : fields;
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
      if (key === 'steer') delete d.prog1;   // the set points moved with the lever
      of(h.id).wait = null;
      draw(h);
      if (key === 'prog1') view.changed(h);
    }
    function put(h) {
      const mine = of(h.id);
      Object.assign(mine, { d: {}, wait: null, as: '' });
      draw(h);
      view.changed(h);
    }
    /** A whole draft at once, to be checked as one thing: as is 'shut' (closing up for wind) or 'open' (putting it back). */
    function whole(h, fields, as) {
      const mine = of(h.id);
      if (mine.busy || mine.wait || gate(h)) return;
      Object.assign(mine, { d: {}, said: null, undo: null });
      for (const [key, f] of Object.entries(fields)) edit(h, key, f);
      mine.as = as;
      check(h);
    }

    // ── the two presses ──
    const answer = async (path, body, wait) => {
      try {
        return await view.ask(path, { body, ...(wait && { wait }) });
      } catch (e) {
        /* refused in words is an answer; anything else is not knowing, and is said as that */
        return { ok: false, error: e.message, unknown: e.status !== 400 && e.status !== 409 };
      }
    };
    /** The last look before anything leaves: the switches hold the heat back, but a change can also come by undoing, by dropping a part of it, or after the equipment was changed. */
    function cold(h) {
      const why = HC.coldAfter(settings(h).set, all(h), h.drives);
      if (!why) return false;
      Object.assign(of(h.id), { wait: null, said: { bad: true, text: 'Not sent. ' + why } });
      draw(h);
      return true;
    }
    async function check(h) {
      const mine = of(h.id), changes = brief(h) && mine.once ? [{ key: 'temp', value: mine.d.prog1[FIELD[running(h)]] }] : changed(h).map(key => (key === 'pilot' ? { key, value: 'auto', words: mine.limits } : { key, value: key === 'temp' ? mine.d.temp : HC.moved(key, was(h, key), mine.d[key]) }));
      if (!changes.length) return;
      if (stale(h)) {
        mine.said = { bad: true, text: 'Not sent. The house is still being read again after the last change. Try once more in a moment.' };
        draw(h);
        return;
      }
      if (cold(h)) return;
      mine.busy = 'Checking it against the controller…';
      draw(h);
      const why = mine.as === 'shut' ? 'Closed up for wind' : mine.as === 'open' ? 'Opened up again' : mine.d.steer ? 'Steering' : 'Set from the planner’s Climate page';
      const said = await answer('/houses/propose', { house: h.id, changes, reason: why, ...(mine.as && { [mine.as]: true }) });
      mine.busy = '';
      if (said.ok === true && said.confirm && said.change) mine.wait = { id: said.change.id, confirm: said.confirm, words: String(said.say || said.confirm), at: Date.now() };
      else mine.said = { bad: true, text: 'Not sent. ' + String(said.error || 'The greenhouse service refused it.') };
      draw(h);
      if (mine.wait) setTimeout(() => draw(h), READ_IT);
    }
    async function send(h) {
      const mine = of(h.id), wait = mine.wait;
      if (!wait || mine.busy || Date.now() - wait.at < READ_IT) return;
      if (cold(h)) return;
      mine.wait = null;
      if (Date.now() - wait.at > KEEPS) {
        mine.said = { bad: true, text: 'Not sent. Too long since it was checked: check it again.' };
        draw(h);
        return;
      }
      const back = Object.fromEntries(changed(h).map(key => [key, was(h, key)])), runs = changed(h).some(key => ['ON', 'MAN'].includes((mine.d[key] || {}).mode));
      mine.busy = 'Sending to the controller… Keep this page open until it answers.';
      mine.sentAt = Infinity;
      draw(h);
      const said = await answer('/houses/approve', { id: wait.id, confirm: wait.confirm }, SENDING), status = (said.change || {}).status, note = String(said.note || said.error || '');
      mine.busy = '';
      mine.sentAt = Date.now();
      if (said.part === true) mine.said = { bad: true, text: `Partly sent. ${note}` };
      else if (said.ok === true && status === 'done') mine.said = { bad: false, text: said.holding ? note : 'Done. ' + note };
      else if (said.ok === true && status === 'sent') mine.said = { bad: false, text: 'Sent, not yet confirmed. ' + note };
      /* `Not sent` is said only where the service says so: an answer that is not one of its own is not knowing */
      else if (said.unknown || said.ok !== false || ['sending', 'unknown', 'unconfirmed'].includes(status)) mine.said = { bad: true, text: `Not confirmed. ${note} Look at the controller in HeadGrower before trying again.` };
      else mine.said = { bad: true, text: 'Not sent. ' + (note || 'The greenhouse service refused it.') };
      const as = mine.as;
      mine.undo = status === 'done' && !said.part && !runs && !mine.once && !as && !('pilot' in back) ? back : null;
      Object.assign(mine, { once: false, d: {}, as: '', shut: as === 'shut' && status === 'done' && !said.part });
      draw(h);
      view.changed(h);
      view.reload();
    }
    /** Autopilot on: a change like any other, checked and then sent, in words that say how far it may go. */
    function pilot(h, words) {
      const mine = of(h.id);
      if (mine.busy || mine.wait || gate(h)) return;
      Object.assign(mine, { d: { pilot: 'auto' }, said: null, undo: null, as: '', limits: words });
      check(h);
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
      mine.said = said.ok === true ? { bad: false, text: String(said.note || '') } : { bad: true, text: (said.unknown ? 'Not confirmed. ' : 'Not changed. ') + String(said.error || '') };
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
      const mine = of(h.id), list = changed(h), runs = list.filter(k => ['ON', 'MAN'].includes((mine.d[k] || {}).mode) && was(h, k).mode === 'OFF'), line = (cls, text) => {
        const p = box.appendChild(el('p', cls, text));
        p.setAttribute('role', 'status');
        return p;
      };
      const pair = (...buttons) => box.appendChild(el('div', 'cl-set-go')).append(...buttons);
      clr(box);
      if (mine.busy) line('cl-cap', mine.busy);
      else if (mine.wait) {
        line('cl-cap', 'This is what will be sent:');
        line('cl-words', mine.wait.words);
        if (view.caution(h)) line('cl-clash', view.caution(h));
        if (runs.length) {
          const s = box.appendChild(el('div', 'cl-then')), ends = new Date(Date.now() + settings(h).set.on2auto * 60000);
          s.append(el('b', 'on', 'On now'), el('i'), el('b', null, `Off again ${ends.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase()}`), el('span', null, 'One Send covers both'));
        }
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
        if (mine.d.prog1 && !mine.d.steer && view.piloted(h)) line('cl-cap', 'Autopilot leaves the set points alone until tomorrow after a change of yours.');
        if (mine.said) line('cl-said' + (mine.said.bad ? ' bad' : ''), mine.said.text);
        const go = button('Review change' + (list.length > 1 ? 's' : ''), 'main', () => check(h));
        go.dataset.hook = 'climate-check';
        pair(button('Cancel', 'quiet', () => put(h)), go);
      } else if (mine.said && mine.said.text) {
        line('cl-said' + (mine.said.bad ? ' bad' : ''), mine.said.text + (stale(h) ? ' Reading the house again…' : ''));
        const more = mine.shut ? view.alsoShut(h) : null, ok = button('OK', 'small', () => { mine.said = null; mine.shut = false; draw(h); });
        if (mine.undo) {
          const back = button('Put it back', 'small', () => undo(h));
          back.disabled = still(h);
          pair(back, ok);
        }
        else if (more) pair(ok, more);
        else pair(el('span'), ok);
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
    const FACE = { day: 'sun', nite: 'moon', dif: 'dawn' };
    /** The three set points of the day, a key for each: the one in force is raised. Its hours are pressed to move when it starts. */
    function block(h) {
      const live = offered() && stagesOf(h).length === 3, body = clr(DRAWN.box.body), stages = stagesOf(h, draft(h.id)), p = value(h, 'prog1'), old = was(h, 'prog1'), no = still(h), mine = of(h.id);
      const ends = Object.fromEntries(stages.map(([, , key], i) => [key, stages[(i + 1) % stages.length][0]])), ico = root.LRFClimateCharts.ico;
      for (const [from, degrees, key] of [...stages].sort((a, b) => ORDER.indexOf(a[2]) - ORDER.indexOf(b[2]))) {
        const r = body.appendChild(el('div', 'cl-stage ' + key + (key === running(h) ? ' now' : ''))), x = r.appendChild(el('span', 'cl-stage-n')), name = STAGE[key].toLowerCase(), tied = key === 'dif' && follows(h), hours = `${clock(from)} to ${clock(ends[key])}`;
        r.prepend(ico(FACE[key], 24));
        x.appendChild(el('b', 'row-name', STAGE[key]));
        if (key === running(h)) x.lastChild.append(' ', el('i', 'cl-now', 'now'));
        if (live) {
          const t = x.appendChild(el('button', 'cl-hoursb' + (p[START[key]] !== old[START[key]] ? ' moved' : ''), hours));
          t.type = 'button';
          t.dataset.at = 'hours' + key;
          t.title = 'Change when it starts';
          t.disabled = no;
          t.setAttribute('aria-expanded', String(mine.hours === key));
          t.addEventListener('click', () => {
            mine.hours = mine.hours === key ? '' : key;
            draw(h);
          });
        } else x.appendChild(el('span', 'row-detail', hours));
        if (live && tied) {
          const b = r.appendChild(el('span', 'cl-tied', 'same as Night'));
          const apart = b.appendChild(el('button', 'btn small', 'Change'));
          apart.type = 'button';
          apart.setAttribute('aria-label', 'Give pre-dawn a set point of its own');
          apart.disabled = no;
          apart.addEventListener('click', () => setTo(h, 'dif', degrees + 1, true));
          r.appendChild(el('output', 'cl-set-v' + (p.difsp !== old.difsp ? ' moved' : ''), degrees + '°F')).hidden = true;
        } else if (live) {
          r.appendChild(stepper({ key: 'sp-' + key, cls: 'key', text: degrees + '°F', still: no, low: degrees <= LEAST, high: degrees >= MOST, moved: p[FIELD[key]] !== old[FIELD[key]] && `was ${old[FIELD[key]]}°F`,
            down: `One degree lower by ${name}`, up: `One degree higher by ${name}`, by: way => nudge(DRAWN.house, key, way) }));
        } else r.appendChild(el('output', 'cl-set-v', degrees + '°F'));
        if (live && mine.hours === key) {
          const s = body.appendChild(el('div', 'cl-starts'));
          s.append(el('span', null, `${STAGE[key]} starts at`), stepper({ key: 'st-' + key, text: clock(from), still: no, moved: p[START[key]] !== old[START[key]] && `was ${clockOfText(old[START[key]])}`, down: `${STAGE[key]} starts earlier`, up: `${STAGE[key]} starts later`, by: way => startTo(DRAWN.house, key, minutesOf(value(h, 'prog1')[START[key]]) + way * 15) }));
        }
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
      setText(box.now, h.now && h.now.setF !== null && h.now.setF !== was(h, 'prog1')[FIELD[running(h) || 'day']] ? `${view.oldRead(h) ? 'was' : 'now'} ${h.now.setF}°F` : '');   // only where it is not the one in force
      Object.assign(DRAWN, { box, house: h });
      if (box.body.isConnected) draw(h);
      else requestAnimationFrame(() => draw(h));
    }
    return { act, all, changed, check, clockOfText, draft, draw, drop, edit, fill, gate, guard, look, nudge, offered, pilot, onDraw: run => AFTER.push(run), put, read, ready, running, sendable, setTo, settings, still, stages: h => stagesOf(h, draft(h.id)), value, was, whole, state: of };
  }
  root.LRFClimateSet = { start, stepper, button, holding, STAGE, FIELD, START };
})(typeof window !== 'undefined' ? window : globalThis);
