/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What is changed on the Climate page and not yet sent, and how it is sent (#505, #696); with the set points of a house's day,
 * in their block. An open house's controls (js/climateboard.js) and its set points share one draft per house.
 *
 * The grower's own change goes in one press: proposed to the greenhouse service and, if accepted, approved straight away with the
 * phrase the service returned; the service's words are shown with the result, not before. Autopilot's suggestions keep two presses
 * (proposed first, written out in the service's words, then sent on a second press). This file never says that something is done on
 * its own account: it gives the service's answer. Before any send, a reading older than 30 minutes or a service report that HeadGrower
 * did not answer sends nothing and says "<House> offline since <time>".
 *   GET  /houses/settings?house=                      -> js/housecontrols.js, at its head
 *        with prog1, the programme as the controller has it now: the reading's can be 15 minutes old
 *   POST /houses/propose { house, changes, reason }   -> { ok, say, confirm, change: { id } } or { ok: false, error }
 *        shut: true closes the house up for wind (the service keeps what each thing was on), open: true puts it back
 *   POST /houses/approve { id, confirm }              -> { ok, note, holding, part: some of it went and the rest did not, change: { status } }; Hold is id "hold", allowing changes again "clear", Autopilot off "pilot"
 * Until /houses/status says { changes: true } nothing here can be pressed and none is asked. What a house is set to comes with its reading
 * before that (js/climateview.js), and is then only to look at: look(h).
 *
 * start(view) gives back { fill, draft, ready } for the page, and for the board { act, all, apply, canPutBack, canUndo, changed, check,
 * clockOfText, draft, draw, drop, edit, failSafeF, gate, guard, historyOf, hourly, isBlocked, look, minSetF, needsReview, nudge, offered,
 * onDraw, pilot, put, putBack, read, ready, running, sendable, setTo, settings, stages, state, still, value, was, whole }.
 * view: oldRead (is a house's reading old), status (the service's last word on itself), ask (js/service.js), changed (draw what a draft
 * changes elsewhere on the page), reload (read the houses again), words (a change in words, from the board).
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit;
  const HC = root.LRFHouseControls;
  const { clamp, clr, el, heatTonight, hourText, setText, stagesOf, whenWords } = K;
  const DAY = 1440;
  const LEAST = 33;                          // °F: how far A/B buttons go; Glass GH stops at 50 °F via heatFloor
  const MOST = 90;
  const READ_IT = 1500;                      // ms the second button waits on two-press Autopilot suggestions
  const SENDING = 110000;                    // ms a send may take: the service waits for the controller to read it back
  const KEEPS = 14 * 60000;                  // how long the service keeps what it wrote out
  const HOURLY_LIMIT = 24;                   // Worker hxHourly cap: 24 settings a clock hour
  const WAS_KEY = 'lrf-next:climate-was';
  const HOUR_KEY = 'lrf-next:climate-hourly';
  /* a stage of the controller's day, as it is called here, in the order it is listed */
  const STAGE = { day: 'Day', nite: 'Night', dif: 'Pre-dawn' };
  const ORDER = Object.keys(STAGE);
  const FIELD = { day: 'daysp', nite: 'nitsp', dif: 'difsp' };
  const START = { day: 'dayst', nite: 'nitst', dif: 'difst' };
  const clock = minutes => hourText(new Date(2000, 0, 1, 0, minutes));
  const clockAt = ms => {
    const d = new Date(ms);
    const h = d.getHours() % 12 || 12;
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${h}:${m} ${d.getHours() < 12 ? 'am' : 'pm'}`;
  };
  const hourBucket = ms => new Date(ms).toISOString().slice(0, 13);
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
  function loadStore(key, fallback) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null');
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch {
      return fallback;
    }
  }
  function saveStore(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* a browser that keeps nothing: kept in memory until closed */
    }
  }

  function start(view) {
    const KEPT = {};         // by house: { d: { [key]: what it would be }, suggested: Set, wait, busy, arm, said, undo, blocked, as, hours, puttingBack }
    const of = id => (KEPT[id] = KEPT[id] || { d: {}, suggested: new Set(), wait: null, busy: '', arm: '', said: null, undo: null, blocked: null, as: '', hours: '', puttingBack: null });
    const DRAWN = { box: null, house: null };
    const AFTER = [];
    let WAS = loadStore(WAS_KEY, {});
    let LOCAL_HOUR = loadStore(HOUR_KEY, { hour: '', used: 0 });

    const historyOf = id => WAS[id] || {};
    function setHistory(id, stage, entry) {
      const next = { ...(WAS[id] || {}) };
      if (entry) {
        next[stage] = entry;
      } else {
        delete next[stage];
      }
      WAS = { ...WAS, [id]: next };
      saveStore(WAS_KEY, WAS);
    }
    function recordHourly(count) {
      const bucket = hourBucket(Date.now());
      const used = LOCAL_HOUR.hour === bucket ? (Number.isFinite(LOCAL_HOUR.used) ? LOCAL_HOUR.used : 0) : 0;
      LOCAL_HOUR = { hour: bucket, used: used + count };
      saveStore(HOUR_KEY, LOCAL_HOUR);
    }
    /** Settings remaining this clock hour: prefers the service's own hourly count when provided, else this browser's count for the current clock hour. */
    function hourly(h) {
      const svc = (settings(h) && settings(h).hourly) || (view.status() && view.status().hourly);
      if (svc && typeof svc === 'object') {
        const limit = Number.isFinite(svc.limit) ? svc.limit : HOURLY_LIMIT;
        if (Number.isFinite(svc.left)) {
          return { limit, left: Math.max(0, svc.left), used: Math.max(0, limit - svc.left), fromService: true };
        }
        if (Number.isFinite(svc.used)) {
          return { limit, left: Math.max(0, limit - svc.used), used: Math.max(0, svc.used), fromService: true };
        }
      }
      const bucket = hourBucket(Date.now());
      const used = LOCAL_HOUR.hour === bucket && Number.isFinite(LOCAL_HOUR.used) ? LOCAL_HOUR.used : 0;
      return { limit: HOURLY_LIMIT, left: Math.max(0, HOURLY_LIMIT - used), used, fromService: false };
    }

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
    const needsReview = h => of(h.id).suggested.size > 0 || 'pilot' in of(h.id).d;
    /** The set points a draft would give, for the charts and the estimate; null while none is moved. */
    function draft(id) {
      const p = of(id).d.prog1;
      return p ? { ...Object.fromEntries(ORDER.map(k => [k, p[FIELD[k]]])), start: Object.fromEntries(ORDER.map(k => [k, p[START[k]]])) } : null;
    }
    /** The lowest set point offered on a house's dials and steppers: the glass house must start heating at 50 °F or warmer, after offsets. */
    function minSetFor(h, set) {
      if (h.id !== 'glass') return LEAST;
      if (!set) return null;
      const floor = HC.heatFloor(h.id, settings(h));
      const offsets = [set.h1, set.h2].filter(x => x && x.mode === 'AUTO').map(x => x.offset);
      if (!offsets.every(x => Number.isInteger(x) && x >= 0 && x <= 31)) return null;
      return Math.max(50, Number.isFinite(floor) ? floor : 50) + Math.max(0, ...offsets);
    }
    const minSetF = h => minSetFor(h, settings(h) ? all(h) : null);
    /** The glass house's physical fail-safe thermostat temperature, if any. */
    function failSafeF(h) {
      const boiler = h.gear && h.gear.boiler;
      if (boiler && boiler.by === 'own' && Number.isFinite(boiler.atF)) {
        return boiler.atF;
      }
      return h.id === 'glass' ? 50 : null;
    }

    // ── what may be pressed ──
    const offered = () => (view.status() || {}).changes === true;
    /** A house whose settings are read while nothing can be sent: they are shown as they stand, with nothing to press. */
    const look = h => !offered() && !!settings(h);
    const isBlocked = h => h.stopped || of(h.id).blocked || null;
    const isOffline = h => root.LRFHouses.isOffline(h, Date.now());
    function offlineText(h) {
      const name = root.LRFHouses.short(h);
      const at = h.now ? Date.parse(h.now.at) : NaN;
      if (!Number.isFinite(at)) {
        return `${name} offline.`;
      }
      return `${name} offline since ${clockAt(at)}.`;
    }
    const isNoAnswer = said => {
      if (!said) return false;
      if (said.offline === true || said.unknown === true) return true;
      return /headgrower did not answer|did not answer|unreachable|offline|timed out|could not reach/i.test(String(said.error || ''));
    };
    const isUnconfirmed = (said, status, note) => {
      if (said.unknown || said.ok !== false) return true;
      if (['sending', 'unknown', 'unconfirmed'].includes(status)) return true;
      return /may or may not have (reached|arrived)/i.test(note);
    };
    /** Why nothing can be sent to a house just now; empty when it can. */
    function gate(h) {
      if (!h.now) return `${root.LRFHouses.short(h)} offline. No reading from this house, so nothing can be sent.`;
      if (!h.sends) return 'Changes are switched off at the greenhouse service.';
      const blocked = isBlocked(h);
      if (blocked) return `Changes to this house are stopped. ${blocked.why || ''}`.trim();
      if (h.hold) return 'Settings are locked: nothing can be sent to this house until you unlock them. It keeps running as it is.';
      if (isOffline(h)) return `${offlineText(h)} Nothing can be sent until it is read again.`;
      if (!settings(h)) return 'This house’s settings have not been read yet, so nothing can be sent.';
      if (minSetF(h) === null) return 'Heater offset not read. Read the glass house settings again before making changes.';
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
      const stages = stagesOf(h);
      const d = new Date();
      const m = d.getHours() * 60 + d.getMinutes();
      if (!stages.length) return '';
      return (stages.filter(q => q[0] <= m).pop() || stages[stages.length - 1])[2];
    }
    const ready = h => offered() && stagesOf(h).length === 3 && !gate(h);

    /** Changes fields of a setting in the draft. A setting back at what the controller has is not a change. */
    function edit(h, key, fields, opts) {
      const mine = of(h.id);
      const old = was(h, key);
      if (mine.busy || mine.wait || gate(h) || old === undefined || !sendable(h, key)) return false;
      const first = !changed(h).length;
      mine.as = '';
      mine.puttingBack = null;
      const now = fields !== null && typeof fields === 'object' ? { ...value(h, key), ...fields } : fields;
      if (HC.same(now, old)) {
        delete mine.d[key];
        mine.suggested.delete(key);
      } else {
        mine.d[key] = now;
        if (opts && opts.autopilot) {
          mine.suggested.add(key);
        }
      }
      mine.said = null;
      mine.undo = null;
      draw(h);
      if (key === 'prog1') view.changed(h, first && key in mine.d);
      return true;
    }
    /** A set point by whole degrees. Night takes the pre-dawn one with it while the two are equal, unless `alone`. */
    function setTo(h, key, degrees, alone) {
      const lo = minSetF(h);
      if (lo === null) return false;
      const v = clamp(Math.round(degrees), lo, MOST);
      const fields = { [FIELD[key]]: v };
      if (key === 'nite' && !alone && follows(h)) fields.difsp = v;
      if (key === 'dif' && !alone && follows(h)) fields.nitsp = v;
      return edit(h, 'prog1', fields);
    }
    const nudge = (h, key, by) => setTo(h, key, value(h, 'prog1')[FIELD[key]] + by);
    /** When a stage starts, to 15 minutes, kept between the ones beside it: the controller wants pre-dawn, day and night in that order. */
    function startTo(h, key, minutes) {
      const p = value(h, 'prog1');
      const order = ['dif', 'day', 'nite'];
      const i = order.indexOf(key);
      const low = i ? minutesOf(p[START[order[i - 1]]]) + 15 : 0;
      const high = i < 2 ? minutesOf(p[START[order[i + 1]]]) - 15 : DAY - 15;
      return edit(h, 'prog1', { [START[key]]: hhmm(clamp(Math.round(minutes / 15) * 15, low, high)) });
    }
    function drop(h, key) {
      const mine = of(h.id);
      const d = mine.d;
      const twin = { vent3: 'vent4', vent4: 'vent3' }[key];
      if (twin in d && HC.same(HC.moved(key, was(h, key), d[key]), HC.moved(twin, was(h, twin), d[twin]))) {
        delete d[twin];
        mine.suggested.delete(twin);
      }
      delete d[key];
      mine.suggested.delete(key);
      if (key === 'steer') {
        delete d.prog1;
        mine.suggested.delete('prog1');
      }
      mine.wait = null;
      draw(h);
      if (key === 'prog1') view.changed(h);
    }
    function put(h) {
      const mine = of(h.id);
      mine.suggested.clear();
      Object.assign(mine, { d: {}, wait: null, as: '', puttingBack: null });
      draw(h);
      view.changed(h);
    }
    /** A whole draft at once, sent in one press: as is 'shut' (closing up for wind) or 'open' (putting it back). */
    function whole(h, fields, as) {
      const mine = of(h.id);
      if (mine.busy || mine.wait) return;
      if (offlineGuard(h)) return;
      if (gate(h)) return;
      mine.suggested.clear();
      Object.assign(mine, { d: {}, said: null, undo: null, puttingBack: null });
      for (const [key, f] of Object.entries(fields)) edit(h, key, f);
      mine.as = as;
      apply(h);
    }

    // ── sending: one press for the grower's changes, two presses for Autopilot suggestions ──
    const answer = async (path, body, wait) => {
      try {
        return await view.ask(path, { body, ...(wait && { wait }) });
      } catch (e) {
        /* refused in words is an answer; anything else is not knowing, and is said as that */
        return { ok: false, error: e.message, unknown: e.status !== 400 && e.status !== 409 };
      }
    };
    function buildChanges(h) {
      const mine = of(h.id);
      return changed(h).map(key => {
        if (key === 'pilot') {
          return { key, value: 'auto', words: mine.limits };
        }
        return { key, value: HC.moved(key, was(h, key), mine.d[key]) };
      });
    }
    function reasonOf(mine) {
      if (mine.as === 'shut') return 'Closed up for wind';
      if (mine.as === 'open') return 'Opened up again';
      if (mine.d.steer) return 'Steering';
      return 'Set from the planner’s Climate page';
    }
    /** Never send when the house's last reading is older than 30 minutes (or missing). */
    function offlineGuard(h) {
      if (!isOffline(h)) return false;
      Object.assign(of(h.id), { wait: null, said: { bad: true, text: offlineText(h) } });
      draw(h);
      return true;
    }
    /** The last look before anything leaves: heat cannot be left without a known heater in Auto. */
    function cold(h) {
      const why = HC.coldAfter(settings(h).set, all(h), h.drives);
      if (!why) return false;
      Object.assign(of(h.id), { wait: null, said: { bad: true, text: 'Not sent. ' + why } });
      draw(h);
      return true;
    }
    /** Any change that touches heat (a stage set point or a heat stage offset/Auto mode) is checked against the full effective settings and house freeze floor. */
    function frozen(h) {
      const s = settings(h);
      const why = HC.freezeAfter(h.id, s.set, all(h), was(h, 'prog1'), value(h, 'prog1'), s);
      if (!why) return false;
      Object.assign(of(h.id), { wait: null, said: { bad: true, text: 'Not sent. ' + why } });
      draw(h);
      return true;
    }
    /** Never send to the glass house while an AUTO heater offset cannot be read. */
    function unreadOffset(h) {
      if (minSetF(h) !== null) return false;
      const why = gate(h) || 'Heater offset not read. Read the glass house settings again before making changes.';
      Object.assign(of(h.id), { wait: null, said: { bad: true, text: 'Not sent. ' + why } });
      draw(h);
      return true;
    }
    function preflight(h, changes) {
      const mine = of(h.id);
      if (!changes.length) return false;
      if (offlineGuard(h)) return false;
      if (stale(h)) {
        mine.said = { bad: true, text: 'Not sent. The house is still being read again after the last change. Try once more in a moment.' };
        draw(h);
        return false;
      }
      if (unreadOffset(h)) return false;
      if (cold(h)) return false;
      if (frozen(h)) return false;
      return true;
    }
    /** Two-press step 1 (Autopilot suggestions and Autopilot-on): checks with the service and writes it out; sends nothing. */
    async function check(h) {
      const mine = of(h.id);
      if (mine.busy) return;
      const changes = buildChanges(h);
      if (!preflight(h, changes)) return;
      mine.busy = 'Checking it against the controller…';
      draw(h);
      const said = await answer('/houses/propose', { house: h.id, changes, reason: reasonOf(mine), ...(mine.as && { [mine.as]: true }) });
      mine.busy = '';
      if (said.ok === true && said.confirm && said.change) {
        mine.wait = { id: said.change.id, confirm: said.confirm, words: String(said.say || said.confirm), count: changes.length, at: Date.now() };
      } else if (isNoAnswer(said)) {
        mine.said = { bad: true, text: `${offlineText(h)} ${String(said.error || 'HeadGrower did not answer.')}`.trim() };
      } else {
        mine.said = { bad: true, text: 'Not sent. ' + String(said.error || 'The greenhouse service refused it.') };
      }
      draw(h);
      if (mine.wait) setTimeout(() => draw(h), READ_IT);
    }
    /** One-press send for the grower's own change: proposes and, if accepted, approves straight away with the returned confirm phrase. */
    async function apply(h) {
      const mine = of(h.id);
      if (mine.busy || mine.wait) return;
      if (needsReview(h)) {
        await check(h);
        return;
      }
      const changes = buildChanges(h);
      if (!preflight(h, changes)) return;
      mine.busy = 'Checking it against the controller…';
      draw(h);
      const said = await answer('/houses/propose', { house: h.id, changes, reason: reasonOf(mine), ...(mine.as && { [mine.as]: true }) });
      if (said.ok !== true || !said.confirm || !said.change) {
        mine.busy = '';
        if (isNoAnswer(said)) {
          mine.said = { bad: true, text: `${offlineText(h)} ${String(said.error || 'HeadGrower did not answer.')}`.trim() };
        } else {
          mine.said = { bad: true, text: 'Not sent. ' + String(said.error || 'The greenhouse service refused it.') };
        }
        draw(h);
        return;
      }
      await finishSend(h, { id: said.change.id, confirm: said.confirm, words: String(said.say || said.confirm), count: changes.length }, false);
    }
    /** Two-press step 2: sends what the service wrote out for an Autopilot suggestion. */
    async function send(h) {
      const mine = of(h.id);
      const wait = mine.wait;
      if (!wait || mine.busy || Date.now() - wait.at < READ_IT) return;
      if (offlineGuard(h)) return;
      if (unreadOffset(h)) return;
      if (cold(h)) return;
      if (frozen(h)) return;
      mine.wait = null;
      if (Date.now() - wait.at > KEEPS) {
        mine.said = { bad: true, text: 'Not sent. Too long since it was checked: check it again.' };
        draw(h);
        return;
      }
      await finishSend(h, wait, true);
    }
    async function finishSend(h, wait, isAutopilot) {
      const mine = of(h.id);
      const keys = changed(h);
      const back = Object.fromEntries(keys.map(key => [key, was(h, key)]));
      const wasProg = was(h, 'prog1');
      const draftProg = mine.d.prog1 ? { ...mine.d.prog1 } : null;
      const runs = keys.some(key => ['ON', 'MAN'].includes((mine.d[key] || {}).mode));
      const as = mine.as;
      const puttingBack = mine.puttingBack;
      const count = wait.count || keys.length || 1;
      mine.busy = 'Sending to the controller… Keep this page open until it answers.';
      mine.sentAt = Infinity;
      draw(h);
      const said = await answer('/houses/approve', { id: wait.id, confirm: wait.confirm }, SENDING);
      const status = (said.change || {}).status;
      const note = String(said.note || said.error || '');
      mine.busy = '';
      mine.sentAt = Date.now();
      const unconfirmed = !said.part && !(said.ok === true && (status === 'done' || status === 'sent')) && isUnconfirmed(said, status, note);
      if (said.part === true || said.ok === true || unconfirmed) {
        recordHourly(count);
      }
      if (said.part === true) {
        mine.said = { bad: true, text: `Partly sent. ${note}` };
      } else if (said.ok === true && status === 'done') {
        if (said.holding) {
          mine.said = { bad: false, text: [wait.words, note].filter(Boolean).join(' ') };
        } else {
          const say = wait.words ? wait.words.replace(/\.$/, '') + ', done.' : 'Done.';
          mine.said = { bad: false, text: note ? `${say} ${note}` : say };
        }
        if (!isAutopilot && draftProg && wasProg) {
          if (puttingBack) {
            setHistory(h.id, puttingBack, null);
          } else {
            const movedStages = ORDER.filter(k => draftProg[FIELD[k]] !== wasProg[FIELD[k]]);
            const niteAndDif = movedStages.includes('nite') && movedStages.includes('dif') && wasProg.nitsp === wasProg.difsp && draftProg.nitsp === draftProg.difsp;
            const at = Date.now();
            for (const k of movedStages) {
              if (k === 'dif' && niteAndDif) {
                setHistory(h.id, 'dif', null);
                continue;
              }
              setHistory(h.id, k, { was: wasProg[FIELD[k]], to: draftProg[FIELD[k]], at, seen: false, tied: k === 'nite' && niteAndDif });
            }
          }
        }
      } else if (said.ok === true && status === 'sent') {
        mine.said = { bad: false, text: `Sent, not yet confirmed. ${wait.words ? wait.words + ' ' : ''}${note}`.trim() };
      } else if (unconfirmed) {
        /* `Not sent` is said only where the service says so: an answer that is not one of its own is not knowing */
        const detail = note || 'The change may or may not have reached HeadGrower.';
        mine.blocked = { why: detail, at: new Date().toISOString() };
        mine.said = { bad: true, text: `Not confirmed. ${detail} Changes to ${root.LRFHouses.short(h)} are stopped until you check HeadGrower and allow changes again.` };
      } else {
        mine.said = { bad: true, text: 'Not sent. ' + (note || 'The greenhouse service refused it.') };
      }
      const afterSet = all(h);
      const afterProg = draftProg || wasProg;
      const onlyProgSet = !isAutopilot && keys.length === 1 && keys[0] === 'prog1' && draftProg && ORDER.some(k => draftProg[FIELD[k]] !== wasProg[FIELD[k]]);
      const undoOk = status === 'done' && !said.part && !runs && !as && !('pilot' in back) && !onlyProgSet && !puttingBack && canUndo(h, back, afterSet, afterProg);
      mine.undo = undoOk ? back : null;
      mine.suggested.clear();
      Object.assign(mine, { d: {}, as: '', puttingBack: null, shut: as === 'shut' && status === 'done' && !said.part });
      draw(h);
      view.changed(h);
      view.reload();
    }
    /** Autopilot on: a change like any other, checked and then sent in two presses, in words that say how far it may go. */
    function pilot(h, words) {
      const mine = of(h.id);
      if (mine.busy || mine.wait || gate(h)) return;
      mine.suggested.clear();
      Object.assign(mine, { d: { pilot: 'auto' }, said: null, undo: null, as: '', puttingBack: null, limits: words });
      check(h);
    }
    /** Whether a recorded set point change can be put back without falling under the house's minimum or freeze floor. */
    function canPutBack(h, stageKey, rec) {
      const s = settings(h);
      const lo = minSetF(h);
      const setLo = minSetFor(h, s && s.set);
      if (!rec || !Number.isFinite(rec.was) || lo === null || setLo === null || rec.was < Math.max(lo, setLo)) {
        return false;
      }
      const cur = was(h, 'prog1');
      if (s && cur) {
        const base = Number.isFinite(rec.to)
          ? { ...cur, [FIELD[stageKey]]: rec.to, ...(rec.tied ? { difsp: rec.to } : {}) }
          : cur;
        const next = { ...cur, [FIELD[stageKey]]: rec.was, ...(rec.tied ? { difsp: rec.was } : {}) };
        if (HC.freezeAfter(h.id, s.set, s.set, base, next, s)) {
          return false;
        }
      }
      return true;
    }
    /** Whether undoing a just-sent draft is allowed under the house's minimum and freeze floor. */
    function canUndo(h, back, afterSet, afterProg) {
      if (!back) {
        return false;
      }
      const s = settings(h);
      const baseSet = afterSet || (s && s.set) || null;
      const undoSet = baseSet ? { ...baseSet, ...back } : null;
      const lo = minSetF(h);
      const undoLo = minSetFor(h, undoSet);
      if (lo === null || undoLo === null) {
        return false;
      }
      const floor = Math.max(lo, undoLo);
      if (back.prog1 && ORDER.some(k => FIELD[k] in back.prog1 && (!Number.isFinite(back.prog1[FIELD[k]]) || back.prog1[FIELD[k]] < floor))) {
        return false;
      }
      if (s && baseSet) {
        const undoProg = back.prog1 || afterProg;
        if (HC.freezeAfter(h.id, baseSet, undoSet, afterProg, undoProg, s)) {
          return false;
        }
      }
      return true;
    }
    /** Put a previously changed set point back in one press. */
    function putBack(h, stageKey) {
      const mine = of(h.id);
      const rec = historyOf(h.id)[stageKey];
      if (!rec || mine.busy || mine.wait) return;
      if (offlineGuard(h)) return;
      if (gate(h)) return;
      if (!canPutBack(h, stageKey, rec)) return;
      const cur = was(h, 'prog1');
      if (!cur) return;
      mine.suggested.clear();
      mine.d = { prog1: { ...cur, [FIELD[stageKey]]: rec.was, ...(rec.tied ? { difsp: rec.was } : {}) } };
      mine.puttingBack = stageKey;
      mine.said = null;
      mine.undo = null;
      view.changed(h);
      apply(h);
    }
    /** Back to what it was before the last change: checked against guards and sent in one press. */
    function undo(h) {
      const mine = of(h.id);
      if (!mine.undo || mine.busy || mine.wait) return;
      if (offlineGuard(h)) return;
      if (gate(h)) return;
      mine.suggested.clear();
      mine.d = { ...mine.undo };
      mine.undo = null;
      mine.said = null;
      mine.puttingBack = null;
      view.changed(h);
      apply(h);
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
      if (said.ok === true && id === 'clear') {
        mine.blocked = null;
      }
      mine.said = said.ok === true ? { bad: false, text: String(said.note || '') } : { bad: true, text: (said.unknown ? 'Not confirmed. ' : 'Not changed. ') + String(said.error || '') };
      draw(h);
      view.reload();
    }

    // ── drawing ──
    /** What a draft would do tonight, by the same estimate as the rest of the page. */
    function effect(h, d) {
      const before = heatTonight(h);
      const now = heatTonight(h, d);
      if (!before || !now) return 'No forecast covers tonight, so what it would do is not estimated.';
      const a = Math.round(before.lowF);
      const b = Math.round(now.lowF);
      const low = a === b ? `Lowest tonight stays about ${b}°F` : `Lowest tonight: about ${b}°F instead of ${a}°F`;
      const by = now.by === 'controller' ? `Main heat from ${whenWords(now.ms).replace(/^(tonight )?around /, 'about ')}.` : !now.other ? 'No heat needed.' : h.ownThermostatF !== null ? `The boiler’s own thermostat keeps it at ${now.other.atF}°F.` : `The backup heater starts at ${now.other.atF}°F, before the main heat.`;
      return `${low} (estimated). ${by}`;
    }
    /** Show what is left of the 24-setting hourly limit before a send that would pass it (or once settings have been spent / reported). */
    function hourlyLine(h, box, need) {
      const lim = hourly(h);
      if (need > lim.left) {
        const p = box.appendChild(el('p', 'cl-clash', `${lim.left} of ${lim.limit} settings left this hour; this change sends ${need}, which would pass the hourly limit.`));
        p.dataset.hook = 'climate-hourly';
        p.setAttribute('role', 'status');
      } else if (lim.left < lim.limit || lim.fromService) {
        const p = box.appendChild(el('p', 'cl-cap', `${lim.left} of ${lim.limit} settings left this hour.`));
        p.dataset.hook = 'climate-hourly';
      }
    }
    /** Button to clear a house's block after an unconfirmed send. */
    function clearButton(h) {
      const mine = of(h.id);
      const b = button(mine.arm === 'clear' ? 'Press again to allow changes' : 'I have checked HeadGrower. Allow changes again', 'small cl-clear', () => guard(h, 'clear', h.id, true));
      b.dataset.hook = 'climate-clear';
      return b;
    }
    /** What has been changed and its button, the service's words and theirs, or its answer. The same wherever a house is changed. */
    function act(h, box) {
      const mine = of(h.id);
      const list = changed(h);
      const runs = list.filter(k => ['ON', 'MAN'].includes((mine.d[k] || {}).mode) && was(h, k).mode === 'OFF');
      const line = (cls, text) => {
        const p = box.appendChild(el('p', cls, text));
        p.setAttribute('role', 'status');
        return p;
      };
      const pair = (...buttons) => box.appendChild(el('div', 'cl-set-go')).append(...buttons);
      clr(box);
      if (mine.busy) {
        line('cl-cap', mine.busy);
      } else if (mine.wait) {
        line('cl-cap', 'This is what will be sent:');
        line('cl-words', mine.wait.words);
        if (view.caution(h)) line('cl-clash', view.caution(h));
        hourlyLine(h, box, mine.wait.count || list.length || 1);
        if (runs.length) {
          const s = box.appendChild(el('div', 'cl-then'));
          const ends = new Date(Date.now() + settings(h).set.on2auto * 60000);
          s.append(el('b', 'on', 'On now'), el('i'), el('b', null, `Off again ${clockAt(ends.getTime())}`), el('span', null, 'One Send covers both'));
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
        if (mine.d.prog1) line('cl-cap', effect(h, draft(h.id)));
        if (mine.d.prog1 && !mine.d.steer && view.piloted(h)) line('cl-cap', 'Autopilot leaves the set points alone until tomorrow after a change of yours.');
        if (view.caution(h)) line('cl-clash', view.caution(h));
        hourlyLine(h, box, list.length);
        if (runs.length) {
          const s = box.appendChild(el('div', 'cl-then'));
          const ends = new Date(Date.now() + settings(h).set.on2auto * 60000);
          s.append(el('b', 'on', 'On now'), el('i'), el('b', null, `Off again ${clockAt(ends.getTime())}`), el('span', null, 'One Send covers both'));
        }
        if (mine.said) line('cl-said' + (mine.said.bad ? ' bad' : ''), mine.said.text);
        if (needsReview(h)) {
          const go = button('Review change' + (list.length > 1 ? 's' : ''), 'main', () => check(h));
          go.dataset.hook = 'climate-check';
          pair(button('Cancel', 'quiet', () => put(h)), go);
        } else {
          const go = button(`Send to ${root.LRFHouses.short(h)}`, 'main', () => apply(h));
          go.dataset.hook = 'climate-send';
          pair(button('Cancel', 'quiet', () => put(h)), go);
        }
      } else if (mine.said && mine.said.text) {
        line('cl-said' + (mine.said.bad ? ' bad' : ''), mine.said.text + (stale(h) ? ' Reading the house again…' : ''));
        const more = mine.shut ? view.alsoShut(h) : null;
        const ok = button('OK', 'small', () => { mine.said = null; mine.shut = false; draw(h); });
        if (isBlocked(h)) {
          pair(clearButton(h), ok);
        } else if (mine.undo && minSetF(h) !== null) {
          const back = button('Put it back', 'small', () => undo(h));
          back.disabled = still(h);
          pair(back, ok);
        } else if (more) {
          pair(ok, more);
        } else {
          pair(el('span'), ok);
        }
      }
      return !!box.firstChild;
    }
    /** Lock a house's settings, or let them go; after a change that failed, allow changes again. */
    function lock(h, box) {
      const mine = of(h.id);
      if (mine.busy || mine.wait || changed(h).length) return;
      if (isBlocked(h)) {
        if (!view.elsewhere() && !box.querySelector('.cl-clear')) {
          box.appendChild(clearButton(h));
        }
      } else if (h.sends) {
        const b = box.appendChild(button(!h.hold ? 'Lock settings' : mine.arm === 'hold' ? 'Press again to unlock' : 'Unlock settings', 'small', () => guard(h, 'hold', h.id + (h.hold ? ' off' : ' on'), h.hold)));
        b.title = 'Blocks every change sent from here. The house keeps running on the settings it has.';
        b.dataset.hook = 'climate-hold';
      }
    }
    /** What stands in the way of the programme, in words; nothing when the house runs as it is set. */
    function standing(h, live) {
      const out = [];
      if (!h.now) return [`${root.LRFHouses.short(h)} offline. No reading from this house.`];
      if (live) return gate(h) ? [...out, gate(h)] : out;
      if (h.hold) out.push('Settings are locked: nothing can be sent to this house.');
      if (isBlocked(h)) out.push('Changes to this house are stopped until you allow them on the Houses page.');
      return [...out, 'Set points are changed on the Houses page or in HeadGrower.'];
    }
    const FACE = { day: 'sun', nite: 'moon', dif: 'dawn' };
    /** The three set points of the day, a key for each: the one in force is raised. Its hours are pressed to move when it starts. */
    function block(h) {
      const live = offered() && stagesOf(h).length === 3;
      const body = clr(DRAWN.box.body);
      const stages = stagesOf(h, draft(h.id));
      const p = value(h, 'prog1');
      const old = was(h, 'prog1');
      const no = still(h);
      const mine = of(h.id);
      const lo = minSetF(h);
      const safe = failSafeF(h);
      const hist = historyOf(h.id);
      const ends = Object.fromEntries(stages.map(([, , key], i) => [key, stages[(i + 1) % stages.length][0]]));
      const ico = root.LRFClimateCharts.ico;
      if (safe !== null) {
        const fs = body.appendChild(el('p', 'cl-cap cl-failsafe', `Fail-safe holds ${safe} °F.`));
        fs.dataset.hook = 'climate-failsafe';
      }
      for (const [from, degrees, key] of [...stages].sort((a, b) => ORDER.indexOf(a[2]) - ORDER.indexOf(b[2]))) {
        const r = body.appendChild(el('div', 'cl-stage ' + key + (key === running(h) ? ' now' : '')));
        const x = r.appendChild(el('span', 'cl-stage-n'));
        const name = STAGE[key].toLowerCase();
        const tied = key === 'dif' && follows(h);
        const hours = `${clock(from)} to ${clock(ends[key])}`;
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
        } else {
          x.appendChild(el('span', 'row-detail', hours));
        }
        if (live && tied) {
          const b = r.appendChild(el('span', 'cl-tied', 'same as Night'));
          const apart = b.appendChild(el('button', 'btn small', 'Change'));
          apart.type = 'button';
          apart.setAttribute('aria-label', 'Give pre-dawn a set point of its own');
          apart.disabled = no;
          apart.addEventListener('click', () => setTo(h, 'dif', degrees + 1, true));
          r.appendChild(el('output', 'cl-set-v' + (p.difsp !== old.difsp ? ' moved' : ''), degrees + '°F')).hidden = true;
        } else if (live) {
          r.appendChild(stepper({ key: 'sp-' + key, cls: 'key', text: degrees + '°F', still: no, low: lo === null || degrees <= lo, high: lo === null || degrees >= MOST, moved: p[FIELD[key]] !== old[FIELD[key]] && `was ${old[FIELD[key]]}°F`,
            down: `One degree lower by ${name}`, up: `One degree higher by ${name}`, by: way => nudge(DRAWN.house, key, way) }));
        } else {
          r.appendChild(el('output', 'cl-set-v', degrees + '°F'));
        }
        if (live && mine.hours === key) {
          const s = body.appendChild(el('div', 'cl-starts'));
          s.append(el('span', null, `${STAGE[key]} starts at`), stepper({ key: 'st-' + key, text: clock(from), still: no, moved: p[START[key]] !== old[START[key]] && `was ${clockOfText(old[START[key]])}`, down: `${STAGE[key]} starts earlier`, up: `${STAGE[key]} starts later`, by: way => startTo(DRAWN.house, key, minutesOf(value(h, 'prog1')[START[key]]) + way * 15) }));
        }
        const rec = hist[key];
        if (live && rec && Number.isFinite(rec.was) && Number.isFinite(rec.to)) {
          const w = body.appendChild(el('div', 'cl-was'));
          w.dataset.hook = 'climate-was';
          w.append(el('span', null, `${STAGE[key]} set point ${rec.to} °F, was ${rec.was} until ${clockAt(rec.at)}`));
          if (canPutBack(h, key, rec)) {
            const back = w.appendChild(button('Put back', 'small', () => putBack(DRAWN.house, key)));
            back.dataset.hook = 'climate-put-back';
            back.disabled = no;
          }
        }
      }
      if (!stages.length && h.now && h.now.setF !== null) {
        body.appendChild(el('div', 'cl-set-r')).append(el('b', 'row-name', 'At the last reading'), el('b', 'cl-set-v', h.now.setF + '°F'));
      }
      if (live) {
        const foot = body.appendChild(el('div', 'cl-set-act'));
        if (!view.elsewhere()) act(h, foot);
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
      const mine = of(h.id);
      const key = JSON.stringify([h.controller, settings(h) && settings(h).set]);
      if (mine.from && mine.from !== key && !mine.busy) {
        mine.d = {};
        mine.suggested.clear();
        mine.wait = null;
      }
      mine.from = key;
      const hist = historyOf(h.id);
      const cur = was(h, 'prog1');
      if (cur && Object.keys(hist).length) {
        for (const [stage, rec] of Object.entries(hist)) {
          const nowVal = cur[FIELD[stage]];
          if (nowVal === rec.to && !rec.seen) {
            setHistory(h.id, stage, { ...rec, seen: true });
          } else if (rec.seen && nowVal !== rec.to && !stale(h)) {
            setHistory(h.id, stage, null);
          }
        }
      }
    }
    function fill(h, box) {
      setText(box.now, h.now && h.now.setF !== null && h.now.setF !== was(h, 'prog1')[FIELD[running(h) || 'day']] ? `${view.oldRead(h) ? 'was' : 'now'} ${h.now.setF}°F` : '');   // only where it is not the one in force
      Object.assign(DRAWN, { box, house: h });
      if (box.body.isConnected) draw(h);
      else requestAnimationFrame(() => draw(h));
    }
    return { act, all, apply, canPutBack, canUndo, changed, check, clearButton, clockAt, clockOfText, draft, draw, drop, edit, failSafeF, fill, gate, guard, historyOf, hourly, isBlocked, look, minSetF, needsReview, nudge, offered, onDraw: run => AFTER.push(run), pilot, put, putBack, read, ready, running, sendable, setTo, settings, stages: h => stagesOf(h, draft(h.id)), state: of, still, value, was, whole };
  }
  root.LRFClimateSet = { start, stepper, button, holding, STAGE, FIELD, START, HOURLY_LIMIT };
})(typeof window !== 'undefined' ? window : globalThis);
