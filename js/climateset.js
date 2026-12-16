/* A house's set point on the Climate page: the controller's day as a strip with each stage under it, as last read (#505), and, where
 * the greenhouse service takes changes from the planner, the day and night set points to step up and down.
 *
 * A change takes two presses, as on the owner's Houses page. The first has the greenhouse service check it against the controller and
 * write it out in its own words; the second sends exactly that. This file never says that something is done on its own account: it
 * gives the service's answer. Its limits and its freeze guard are the service's too, never worked out here.
 *   POST /houses/propose { house, changes, reason }   -> { ok, say, confirm, change: { id } } or { ok: false, error }
 *   POST /houses/approve { id, confirm }              -> { ok, note, holding, change: { status } }; Hold is id "hold", allowing changes again "clear"
 * Neither route is served yet. Until /houses/status says { changes: true } nothing here can be pressed and neither is asked.
 *
 * start(view) gives back { fill(h, box), at(ms), draft(id), nudge(h, by), ready(h) }: nudge steps the set point in force now, ready says whether
 * that can be pressed, fill draws a house into its block, at() puts the mark at the hour the page
 * stands at, draft() is what has been stepped and not sent ({ day, nite, dif }, or null).
 * view: oldRead (is a house's reading old), status (the service's last word on itself), ask (js/service.js), changed (draw what a draft
 * changes elsewhere on the page), reload (read the houses again).
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit;
  const { clamp, clr, el, heatTonight, hourText, setText, stagesOf, whenWords } = K;
  const DAY = 1440, LEAST = 33, MOST = 90;   // °F: how far the buttons go; what may be sent is the service's to say
  const READ_IT = 1500;                      // ms the second button waits, so that the words are read
  const KEEPS = 14 * 60000;                  // how long the service keeps what it wrote out
  /* a stage of the controller's day, as it is called here, in the order it is listed */
  const STAGE = { day: 'Day', nite: 'Night', dif: 'Pre-dawn (DIF)' };
  const ORDER = Object.keys(STAGE);
  const FIELD = { day: 'daysp', nite: 'nitsp', dif: 'difsp' };
  const clock = minutes => hourText(new Date(2000, 0, 1, 0, minutes));
  const clockOfText = s => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(s || ''));
    return m ? clock(+m[1] * 60 + +m[2]) : '';
  };
  const button = (words, kind, press) => {
    const b = el('button', 'btn' + (kind ? ' ' + kind : ''), words);
    b.type = 'button';
    b.addEventListener('click', press);
    return b;
  };

  function start(view) {
    const KEPT = {};         // by house: { draft, wait, busy, arm, said }
    const of = id => (KEPT[id] = KEPT[id] || { draft: null, wait: null, busy: '', arm: '', said: null });
    let mark = null, hour = Date.now();
    const DRAWN = { box: null, key: '', values: {} };

    /** When each set point is in force, midnight to midnight, named and with the hours under it. The figures are in the rows below. */
    function strip(stages) {
      const whole = el('div', 'cl-sched'), box = whole.appendChild(el('div', 'cl-stages')), hours = whole.appendChild(el('div', 'cl-hoursline'));
      whole.setAttribute('aria-hidden', 'true');
      stages.forEach(([from, , key], i) => {
        const to = stages[(i + 1) % stages.length][0];
        for (const [a, b] of to > from ? [[from, to]] : [[from, DAY], [0, to]]) {
          if (b <= a) continue;
          const seg = box.appendChild(el('i', key, b - a > 200 ? STAGE[key] : ''));
          seg.style.left = (a / DAY) * 100 + '%';
          seg.style.width = ((b - a) / DAY) * 100 + '%';
        }
      });
      for (const word of ['Midnight', '6 am', 'Noon', '6 pm', 'Midnight']) hours.appendChild(el('span', null, word));
      mark = box.appendChild(el('b'));
      at(hour);
      return whole;
    }
    function at(ms) {
      hour = ms;
      if (!mark) return;
      const d = new Date(ms);
      mark.style.left = ((d.getHours() * 60 + d.getMinutes()) / DAY) * 100 + '%';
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
    const follows = h => h.controller.set.dif === h.controller.set.nite;   // before day goes with the night while the two are equal
    const draft = id => of(id).draft;
    /** The stage in force now; the pre-dawn one counts as the night while the two go together. */
    function running(h) {
      const stages = stagesOf(h), d = new Date(), m = d.getHours() * 60 + d.getMinutes();
      if (!stages.length) return '';
      return (stages.filter(q => q[0] <= m).pop() || stages[stages.length - 1])[2];
    }
    /** One degree on the set point in force now, pressed on the picture's ground. */
    const nudge = (h, by) => step(h, running(h) === 'day' ? 'day' : 'nite', by);
    const ready = h => offered() && stagesOf(h).length === 3 && !gate(h);
    function step(h, key, by) {
      const mine = of(h.id), set = h.controller.set;
      if (mine.busy || mine.wait || gate(h)) return;
      const next = { ...set, ...mine.draft }, first = !mine.draft;
      next[key] = clamp(next[key] + by, LEAST, MOST);
      if (key === 'nite' && follows(h)) next.dif = next.nite;
      mine.draft = ORDER.some(k => next[k] !== set[k]) ? next : null;
      mine.said = null;
      draw(h);
      view.changed(h, first && !!mine.draft);
    }
    function put(h) {
      const mine = of(h.id);
      mine.draft = mine.wait = null;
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
      const mine = of(h.id), set = h.controller.set, value = {};
      for (const k of ORDER) if (mine.draft[k] !== set[k]) value[FIELD[k]] = mine.draft[k];
      mine.busy = 'Checking it against the controller…';
      draw(h);
      const said = await answer('/houses/propose', { house: h.id, changes: [{ key: 'prog1', value }], reason: 'Set from the planner’s Climate page' });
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
      mine.busy = 'Sending to the controller…';
      draw(h);
      const said = await answer('/houses/approve', { id: wait.id, confirm: wait.confirm }), status = (said.change || {}).status, note = String(said.note || said.error || '');
      mine.busy = '';
      if (said.ok === true && status === 'done') mine.said = { bad: false, text: said.holding ? note : 'Done. ' + note };
      else if (said.ok === true && status === 'sent') mine.said = { bad: false, text: 'Sent, not yet confirmed. ' + note };
      else if (said.unknown || ['sending', 'unknown', 'unconfirmed'].includes(status)) mine.said = { bad: true, text: `Not confirmed. ${note} Look at the controller in HeadGrower before trying again.` };
      else mine.said = { bad: true, text: 'Not sent. ' + (note || 'The greenhouse service refused it.') };
      mine.draft = null;
      draw(h);
      view.changed(h);
      view.reload();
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
      const was = heatTonight(h), now = heatTonight(h, d);
      if (!was || !now) return 'No forecast covers tonight, so what it would do is not estimated.';
      const a = Math.round(was.lowF), b = Math.round(now.lowF), low = a === b ? `Lowest tonight stays about ${b}°F` : `Lowest tonight: about ${b}°F instead of ${a}°F`;
      const by = now.by === 'controller' ? `Main heat from ${whenWords(now.ms).replace(/^(tonight )?around /, 'about ')}.` : !now.other ? 'No heat needed.' : h.ownThermostatF !== null ? `The boiler’s own thermostat keeps it at ${now.other.atF}°F.` : `The backup heater starts at ${now.other.atF}°F, before the main heat.`;
      return `${low} (estimated). ${by}`;
    }
    function stepper(h, key) {
      const box = el('span', 'cl-stepper'), name = STAGE[key].toLowerCase();
      const press = (words, sign, by) => {
        const b = box.appendChild(el('button', 'icon-btn', sign));
        b.type = 'button';
        b.setAttribute('aria-label', words);
        let held = 0;
        const stop = () => clearTimeout(held);
        const again = wait => { held = setTimeout(() => { step(DRAWN.house, key, by); again(90); }, wait); };
        b.addEventListener('pointerdown', e => {
          if (e.button > 0) return;
          step(DRAWN.house, key, by);
          stop();
          again(420);
        });
        for (const event of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(event, stop);
        b.addEventListener('click', e => { if (e.detail === 0) step(DRAWN.house, key, by); });   // the keyboard's press
        return b;
      };
      const down = press(`One degree lower by ${name}`, '−', -1), value = el('output', 'cl-set-v'), up = press(`One degree higher by ${name}`, '+', 1);
      down.after(value);
      DRAWN.values[key] = { value, down, up };
      return box;
    }
    function rows(h, stages, live) {
      const body = DRAWN.box.body;
      clr(body);
      DRAWN.values = {};
      DRAWN.strip = body.appendChild(el('div'));
      const ends = Object.fromEntries(stages.map(([, , key], i) => [key, stages[(i + 1) % stages.length][0]]));
      for (const [from, , key] of [...stages].sort((a, b) => ORDER.indexOf(a[2]) - ORDER.indexOf(b[2]))) {
        const r = body.appendChild(el('div', 'cl-set-r')), x = r.appendChild(el('span'));
        x.append(el('b', 'row-name', STAGE[key]), el('span', 'row-detail', clock(from) + ' to ' + clock(ends[key]) + (live && key === 'dif' && follows(h) ? ', same as Night' : '')));
        if (key === running(h)) x.appendChild(el('em', 'cl-now', 'now'));
        if (live && key !== 'dif') r.appendChild(stepper(h, key));
        else DRAWN.values[key] = { value: r.appendChild(el('output', 'cl-set-v')) };
      }
      if (!stages.length && h.now && h.now.setF !== null) {
        const r = body.appendChild(el('div', 'cl-set-r'));
        r.append(el('b', 'row-name', 'At the last reading'), el('b', 'cl-set-v', h.now.setF + '°F'));
      }
      DRAWN.act = body.appendChild(el('div', 'cl-set-act'));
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
    /** The foot of the block: what the step just made would do and its button, the service's words and theirs, or Hold. */
    function act(h) {
      const mine = of(h.id), box = clr(DRAWN.act), line = (cls, text) => {
        const p = box.appendChild(el('p', cls, text));
        p.setAttribute('role', 'status');
        return p;
      };
      const pair = (...buttons) => box.appendChild(el('div', 'cl-set-go')).append(...buttons);
      if (mine.busy) line('cl-cap', mine.busy);
      else if (mine.wait) {
        line('cl-cap', 'This is what will be sent:');
        line('cl-words', mine.wait.words);
        const go = button(`Send to ${root.LRFHouses.short(h)}`, 'main', () => send(h));
        go.disabled = Date.now() - mine.wait.at < READ_IT - 50;
        go.dataset.hook = 'climate-send';
        pair(button('Go back', 'quiet', () => { mine.wait = null; draw(h); }), go);
      } else if (mine.draft) {
        line('cl-cap', effect(h, mine.draft));
        if (mine.said) line('cl-said' + (mine.said.bad ? ' bad' : ''), mine.said.text);
        const go = button('Review change', 'main', () => check(h));
        go.dataset.hook = 'climate-check';
        pair(button('Cancel', 'quiet', () => put(h)), go);
      } else {
        if (mine.said && mine.said.text) line('cl-said' + (mine.said.bad ? ' bad' : ''), mine.said.text);
        if (h.stopped) box.appendChild(button(mine.arm === 'clear' ? 'Press again to allow changes' : 'I have checked HeadGrower. Allow changes again', 'small', () => guard(h, 'clear', h.id, true)));
        else if (h.sends) {
          const b = box.appendChild(button(!h.hold ? 'Lock settings' : mine.arm === 'hold' ? 'Press again to unlock' : 'Unlock settings', 'small', () => guard(h, 'hold', h.id + (h.hold ? ' off' : ' on'), h.hold)));
          b.title = 'Blocks every change sent from here. The house keeps running on the settings it has.';
          b.dataset.hook = 'climate-hold';
        }
      }
    }
    function draw(h) {
      if (DRAWN.house === undefined || DRAWN.house.id !== h.id || !DRAWN.box.body.isConnected) return;
      const live = offered(), mine = of(h.id), set = h.controller.set, shows = { ...set, ...mine.draft }, stages = stagesOf(h, mine.draft);
      if (stages.length) clr(DRAWN.strip).appendChild(strip(stages));
      const still = !live || !!gate(h) || !!mine.busy || !!mine.wait;
      for (const [key, { value, down, up }] of Object.entries(DRAWN.values)) {
        setText(value, shows[key] + '°F');
        value.classList.toggle('moved', shows[key] !== set[key]);
        value.title = shows[key] === set[key] ? '' : `was ${set[key]}°F`;
        if (!down) continue;
        down.disabled = still || shows[key] <= LEAST;
        up.disabled = still || shows[key] >= MOST;
      }
      if (live) act(h);
      const words = standing(h, live).join(' ');
      setText(DRAWN.box.note, words);
      DRAWN.box.note.hidden = !words;
    }
    function fill(h, box) {
      const live = offered() && stagesOf(h).length === 3, key = [h.id, live, JSON.stringify(h.controller), running(h)].join(), mine = of(h.id);
      setText(box.now, h.now && h.now.setF !== null ? `${view.oldRead(h) ? 'was' : 'now'} ${h.now.setF}°F` : '');
      /* the programme was read anew and is not what the draft was stepped from: the draft is let go, and never sent as something else */
      const was = DRAWN.sets && DRAWN.sets[h.id];
      if (was && was !== JSON.stringify(h.controller.set) && !mine.busy) mine.draft = mine.wait = null;
      DRAWN.sets = { ...DRAWN.sets, [h.id]: JSON.stringify(h.controller.set) };
      DRAWN.house = h;
      if (DRAWN.box !== box || DRAWN.key !== key) {
        Object.assign(DRAWN, { box, key });
        mark = null;
        rows(h, stagesOf(h), live);
      }
      if (box.body.isConnected) draw(h);
      else requestAnimationFrame(() => draw(h));
    }
    return { fill, at, draft, nudge, ready };
  }
  root.LRFClimateSet = { start };
})(typeof window !== 'undefined' ? window : globalThis);
