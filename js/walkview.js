/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The water checks on the farm walk (#876). The route decides what to ask,
 * the model reads the answers and walklog keeps them with the house. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, F = root.LRFCore, K = root.LRFWalkLog;
  const Q = root.LRFEquipment, Thumbs = root.LRFThumbs;
  const { h, s, num } = UI;
  const book = () => F.waterFeedOf(App.state.engine);
  const zoneTime = () => Q.farmTimeZone(App.state.plan);
  const today = () => Q.farmDayOf(Date.now(), zoneTime());
  const stamp = () => new Date().toISOString();
  const when = (at, parts) => new Date(at).toLocaleString('en-US', { timeZone: zoneTime(), ...parts });
  const clock = at => when(at, { hour: 'numeric', minute: '2-digit' }).replace(':00', '').toLowerCase();
  const bed = id => 'Bed ' + (App.state.engine.bedOf(id)?.bed || id);
  const place = row => bed(row.bedId) + ', ' + row.spot;
  const text = (title, hint) => h('span', h('b', title), hint && h('span.walk-note', hint));
  const button = (style, onclick, ...body) => h('button.walk-' + style, { type: 'button', onclick }, body);
  const choice = (title, hint, click) => button('choice', click, text(title, hint));
  const asked = (why, leak) => h('div.walk-why' + (leak ? '.walk-red' : ''), h('b', 'Asked because '), why);
  const picture = name => {
    const path = 'pictures/r23-' + name + '.webp';
    return h('img', { src: root.LRF_BUNDLED?.pictures?.[path] || path, alt: '' });
  };
  const answers = {
    firm: ['Firm all day', 'Held out at 1 pm', 'firm'],
    flagged: ['Flagged, back by evening', 'Limp at 1 pm, firm by 7 pm', 'mid'],
    limp: ['Still limp by evening', 'Not back by 7 pm', 'limp']
  };

  // A controller link is not yet a saved setting. Match a unique ID or a
  // unique house name on this farm. Never substitute the outside weather.
  function houseAir() {
    const climate = root.LRFClimateView.walkDays();
    const out = {};
    if (!climate) return out;
    const gardens = App.state.plan.gardens.filter(g => g.active !== false);
    const name = house => house.name && root.LRFHouses.short(house).trim().toLowerCase();
    const houses = Object.values(climate.houses);
    for (const house of houses) {
      const same = g => name(house) === name(g);
      const match = gardens.find(g => g.id === house.id) ||
        (gardens.filter(same).length === 1 && houses.filter(same).length === 1 && gardens.find(same));
      if (match) out[match.id] = { days: climate.days[house.id] };
    }
    return out;
  }

  function route(day, gardenId) {
    const eng = App.state.engine;
    const shows = App.shows();
    const order = eng.plan.gardens.filter(g => g.active !== false && (!gardenId || g.id === gardenId) && shows.garden(g)).map(g => g.id);
    const leaks = F.leakReport(eng, day);
    const pastWater = {};
    // Pass the week's existing soil account in the units walkRoute takes.
    if (leaks.meters?.length) {
      for (const week of Object.values(root.LRFFarmWeek.farmWeek(eng, day).weeks)) {
        for (const { unitId, soil } of week.rows.water) {
          if (soil?.tawIn > 0) pastWater[unitId] = { pctFull: 100 * (1 - soil.drIn / soil.tawIn), dryLine: 100 * (1 - soil.p) };
        }
      }
    }
    return F.walkRoute(eng, day, { order, leaks, houseAir: houseAir(), pastWater }).stops;
  }

  function leakReason(item) {
    const why = [];
    const draw = item.signs.find(sign => sign.kind === 'draw');
    if (draw) why.push((draw.measured ? 'the flow meter read ' : draw.tank + ' drew ') + num(draw.percent, 1) + '%');
    const rise = item.signs.find(sign => sign.kind === 'rise');
    if (rise) {
      const zone = zoneTime();
      const overnight = Q.farmDayOf(rise.points[0].ms, zone) !== Q.farmDayOf(rise.points.at(-1).ms, zone);
      why.push(bed(rise.bedId).toLowerCase() + '’s meter rose ' + (overnight ? 'overnight' : 'without a run or rain'));
    }
    const weak = item.signs.find(sign => sign.kind === 'weak');
    if (weak) why.push(bed(weak.bedId).toLowerCase() + '’s meter barely rose after two runs');
    return why.slice(0, 2).join(' and ') + '.';
  }

  function middayReason(question) {
    const reasons = question.reasons.map(r => {
      if (r.kind === 'heat') {
        const day = root.LRFEngine.s2d(r.date).toLocaleDateString('en-US', { weekday: 'long' });
        return 'the house hit ' + num(r.highF, 1) + ' °F ' + day;
      }
      if (r.kind === 'dryBack') return 'a dry-back steer is on';
      if (r.kind === 'bands') return bed(r.meter.bedId).toLowerCase() + '’s meter disagrees with the balance';
      return 'there’s a leak to check on ' + book().zones[r.zoneId].name;
    });
    return [...new Set(reasons)].slice(0, 2).join(' and ') + '.';
  }

  // The crop gives a reading. Only the week's decision for its valve can
  // change a run, including when the leak is on another bed.
  function middayWater(result, row) {
    if (row?.status === 'as-approved') return 'Runs as approved';
    if (!result.reading) return result.action || 'No reading of its own';
    if (row?.call?.why === 'turgor') {
      if (row.call.action === 'Skip a run' && result.action === row.call.action) {
        return 'skip a run while ' + bed(result.meter.bedId).toLowerCase() + ' stays ' + result.meter.band + '.';
      }
      return row.call.action;
    }
    return result.roots ? '' : 'More water, one reading';
  }

  let active;
  function open(gardenId, item) {
    if (!App.feature('water')) return;
    active?.close();
    const day = today();
    const dialog = h('dialog.walk-view', { dataset: { hook: 'walk' }, 'aria-label': 'Walk', oncancel: e => {
      e.preventDefault();
      close();
    } });
    const error = h('div.walk-error', { hidden: true, role: 'alert' });
    const main = h('div.walk-content', { tabIndex: -1 });
    const actions = h('div.walk-actions');
    const date = when(Date.now(), { weekday: 'long', month: 'long', day: 'numeric' });
    dialog.append(h('header.walk-line', h('h2', 'Walk'), h('span.walk-note', date + ' · ' + clock(Date.now())), button('link', close, 'Done')),
      actions, main, error);
    let saved;
    let committing = false;
    let plan = App.state.plan;
    function close() {
      dialog.close();
      dialog.remove();
      if (active?.dialog === dialog) active = null;
    }
    active = { dialog, close, changed: () => {
      if (!committing && App.state.plan !== plan) close();
    } };
    document.body.append(dialog);
    dialog.showModal();

    function fail(message) {
      error.textContent = message;
      error.hidden = false;
      error.scrollIntoView({ block: 'nearest' });
    }
    function save(make, label, after) {
      if (!dialog.open) return;
      if (day !== today()) return fail('A new farm day has started. Reopen the walk to record this check.');
      try {
        const next = make();
        committing = true;
        if (!App.saveWaterFeed(next, label)) return;
        plan = App.state.plan;
        saved = App.state.undo.at(-1);
        after(next);
      } catch (ex) {
        fail(ex.message);
      } finally {
        committing = false;
      }
    }
    function show(back, ...content) {
      error.hidden = true;
      actions.replaceChildren();
      if (back) actions.append(button('link', back, 'Back'));
      if (saved && saved === App.state.undo.at(-1)) {
        const step = saved;
        actions.append(h('span.walk-note', step.label), button('link', () => App.undo({ forStep: step }), 'Undo'));
      }
      main.replaceChildren(...content);
      dialog.scrollTop = 0;
      main.focus({ preventScroll: true });
    }
    function question(stop, key, title, back, ...body) {
      const steps = stop.steps;
      const index = steps.indexOf(key);
      const progress = h('div.walk-progress', { 'aria-hidden': 'true' }, steps.map((_, i) => h(i <= index ? 'b' : 'i')));
      const line = stop.name + (index < 0 ? '' : ' · step ' + (index + 1) + ' of ' + steps.length);
      show(back, progress, h('section.walk-card', h('div.walk-kick', line), h('h3', title), body));
    }
    const kept = stop => book().walks?.[K.keyOf(stop.gardenId, day)];
    function list() {
      const stops = route(day, gardenId);
      // A root inspection stays on the bed after the question falls off the
      // route. A leak has its own repair card, with the same ID as its task.
      const repairs = new Set(K.walks(book()).flatMap(w => Object.keys(w.leaks || {})));
      const openBeds = K.tasks(book()).filter(t => t.bedId && !t.done && !repairs.has(t.id));
      const tasksAt = id => openBeds.filter(t => t.gardenId === id).map(task => {
        const done = () => save(() => K.tick(book(), task.id, day, stamp()), 'To do finished', list);
        return h('div.walk-line', { dataset: { task: task.id } },
          h('span', h('b', 'To do'), h('span.walk-note', task.text)), button('key', done, 'Mark done'));
      });
      const cards = stops.map(stop => {
        const record = kept(stop);
        const leaks = K.walks(book(), stop.gardenId).flatMap(w => Object.values(w.leaks || {}))
          .filter(r => r.result === 'found' && (!r.fixedAt || Q.farmDayOf(Date.parse(r.fixedAt), zoneTime()) === day));
        return h('section.walk-card', { dataset: { garden: stop.gardenId } }, h('h3', stop.name),
          stop.leaks.map(row => choice('Any leaks?', row.name + (row.zoneIds.every(id => record?.leaks?.['none|' + id]) ? ' · No leak' : ''), () => ask(stop, row))),
          leaks.map(row => choice(row.fixedAt ? 'Fixed' : 'To do', place(row) + ' · ' + F.LEAK_KINDS[row.kind]?.label, () => todo(row))),
          tasksAt(stop.gardenId),
          stop.turgor.map(q => {
            const answer = answers[record?.turgor?.[q.crop]?.answer];
            return choice('How do they hold up?', q.label + (answer ? ' · ' + answer[0] : ''), () => midday(stop, q));
          }),
          choice('Anything new?', 'Drip and water', () => anything(stop)));
      });
      // The last crop can leave the house while an inspection is still open.
      for (const garden of App.state.plan.gardens) {
        if (garden.active === false || (gardenId && garden.id !== gardenId) || stops.some(stop => stop.gardenId === garden.id)) continue;
        const tasks = tasksAt(garden.id);
        if (tasks.length && App.shows().garden(garden)) {
          cards.push(h('section.walk-card', { dataset: { garden: garden.id } }, h('h3', garden.name), tasks));
        }
      }
      show(null, ...(cards.length ? cards : [h('section.walk-card', 'No stops on the walk today.')]));
    }

    function ask(stop, row) {
      const clear = () => save(() => {
        let next = book();
        for (const zoneId of row.zoneIds) {
          next = K.leak(next, next.zones[zoneId].gardenId, day, { zoneId, result: 'none', at: stamp() });
        }
        return next;
      }, 'No leak found', list);
      question(stop, 'leaks', 'Any leaks?', list,
        asked(leakReason(row), true), h('span.walk-note', 'Check ' + row.name + ' and the header by the door for wet mulch, a spray or a puddle.'),
        choice('No leak', 'The next fill decides', clear),
        choice('Found one', 'Where, what kind, a photo', () => where(stop, row, {})));
    }

    function where(stop, row, draft) {
      const zones = (row?.zoneIds || stop.zones).map(id => book().zones?.[id]).filter(Boolean);
      const rise = row?.signs.find(sign => sign.kind === 'rise');
      const grid = h('div.walk-grid', h('span'), K.SPOTS.map(spot => h('span.walk-kick', spot)));
      const back = row ? () => ask(stop, row) : () => anything(stop);
      const next = button('key', () => kind(stop, row, draft), 'Next');
      const beds = zones.flatMap(z => z.beds || []);
      for (const zone of zones) {
        for (const bedId of zone.beds || []) {
          const label = bed(bedId);
          const shared = beds.indexOf(bedId) !== beds.lastIndexOf(bedId);
          const garden = App.state.engine.gardenOf(App.state.engine.bedOf(bedId));
          const name = [garden?.id !== stop.gardenId && garden?.name, label, shared && zone.name].filter(Boolean).join(' · ');
          grid.append(h('b', name));
          for (const spot of K.SPOTS) {
            const marked = rise?.bedId === bedId && rise.spot === spot;
            const pick = () => {
              Object.assign(draft, { bedId, spot, zoneId: zone.id });
              for (const other of grid.querySelectorAll('button')) {
                other.setAttribute('aria-pressed', String(other === cell));
              }
              next.disabled = false;
              next.textContent = 'Next · ' + place(draft).toLowerCase();
            };
            const cell = h('button', { type: 'button', onclick: pick, 'aria-label': name + ', ' + spot + (marked ? ', meter rose' : ''),
              'aria-pressed': 'false', dataset: { bed: bedId, spot } },
              s('svg', { viewBox: '0 0 12 14', width: 14, height: 16, 'aria-hidden': 'true' },
                s('path', { d: 'M6 0.6C6 0.6 1 6.4 1 9.2A5 5 0 0 0 11 9.2C11 6.4 6 0.6 6 0.6Z' })),
              marked && h('i.walk-meter'));
            grid.append(cell);
            if (draft.zoneId === zone.id && draft.bedId === bedId && draft.spot === spot) pick();
          }
        }
      }
      next.disabled = !draft.bedId;
      question(stop, row ? 'leaks' : 'look', 'Where?', back, grid,
        rise && h('span.walk-note.walk-line', h('i.walk-meter'), 'The meter that rose'),
        beds.length ? next : h('span.walk-note', 'Set up a water zone with beds in Irrigation first.'));
    }

    function kind(stop, row, draft) {
      const input = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
      const photo = button('photo', () => input.click());
      const tiles = h('div.walk-tiles');
      const submit = button('key', record, 'Add to To do');
      function refresh() {
        submit.disabled = !draft.kind;
        photo.replaceChildren();
        if (draft.uri) photo.append(h('img', { src: draft.uri, alt: 'Photo from the walk' }));
        photo.append(draft.uri ? text('Photo added', 'Retake') : text('Add a photo'));
        for (const el of tiles.children) el.setAttribute('aria-pressed', String(el.dataset.kind === draft.kind));
      }
      for (const [code, value] of Object.entries(F.LEAK_KINDS)) {
        const el = button('tile', () => {
          draft.kind = code;
          refresh();
        }, picture('leak-' + code), h('b', value.label));
        el.dataset.kind = code;
        tiles.append(el);
      }
      input.onchange = async () => {
        const file = input.files[0];
        if (!file) return;
        input.value = '';
        photo.disabled = submit.disabled = true;
        try {
          const uri = await Thumbs.make(file);
          if (!dialog.contains(input)) return;
          draft.uri = uri;
          error.hidden = true;
        } catch {
          if (dialog.contains(input)) fail('That picture could not be read. Take another photo.');
        } finally {
          photo.disabled = false;
          refresh();
        }
      };

      async function record() {
        const id = App.uid();
        const { bedId, spot, zoneId, kind } = draft;
        const garden = book().zones[zoneId].gardenId;
        const controls = dialog.querySelectorAll('button:enabled');
        const photoId = draft.uri ? 'walk-' + id : '';
        const found = () => K.leak(book(), garden, day, { id, zoneId, bedId, spot, kind, photo: photoId, result: 'found', at: stamp() });
        try {
          if (photoId) {
            // Only put a reference in the plan once the planner has kept the
            // picture. Don't finish a save on a different walk or after Back.
            for (const b of controls) b.disabled = true;
            const stored = await App.keepThumb(photoId, draft.uri);
            if (!dialog.contains(submit)) return;
            if (!stored) return fail('Could not keep the picture on this phone. Try saving it again.');
          }
          save(found, 'Leak added to To do', next => todo(next.walks[K.keyOf(garden, day)].leaks[id]));
        } catch (ex) {
          fail(ex.message);
        } finally {
          for (const b of controls) b.disabled = false;
        }
      }
      refresh();
      question(stop, row ? 'leaks' : 'look', 'What kind?', () => where(stop, row, draft), tiles, input, photo, submit);
    }

    function fix(row) {
      save(() => K.fixLeak(book(), row.id, day, stamp()), 'Leak marked fixed', next => {
        const fixed = K.walks(next).find(w => w.leaks?.[row.id]);
        todo(fixed.leaks[row.id]);
      });
    }
    function todo(row) {
      const kind = F.LEAK_KINDS[row.kind];
      const uri = Thumbs.get(row.photo);
      const another = row.fixedAt && F.leakReport(App.state.engine, day).states[row.zoneId]?.open;
      const found = when(row.foundAt, { weekday: 'long' }) + ' ' + clock(row.foundAt);
      show(list, h('section.walk-card', h('div.walk-line', h('b', 'To do'),
        h('span.walk-chip' + (row.fixedAt ? '.walk-green' : '.walk-red'), row.fixedAt ? 'Fixed' : 'Leak found')),
      h('div.walk-line', uri && h('img', { src: uri, alt: 'Photo from the walk', width: 104, height: 74 }),
        h('span', h('b', kind?.task || 'Mend the leak'), h('span', place(row), kind && ' · ' + kind.label.toLowerCase()), h('span.walk-note', found))),
      row.photo && !uri && h('span.walk-note', 'Photo unavailable on this device.'),
      row.fixedAt
        ? h('div.walk-why.walk-green', h('b', 'Fixed ' + clock(row.fixedAt) + '. '), another ? 'Another leak is open on this zone.' : 'Its water counts again from now.')
        : [h('span.walk-note', 'Until it’s mended its water isn’t counted. It runs as approved.'), button('key', () => fix(row), 'Mark fixed')]));
    }

    function anything(stop) {
      const tiles = h('div.walk-tiles',
        h('div.walk-choice', text('Pests', 'thrips, mites')),
        h('div.walk-choice', text('Leaves', 'spots, mildew')),
        h('div.walk-choice', text('Stem and fruit', 'end rot, cracks')),
        h('div.walk-choice.walk-current', text('Drip and water', 'leak, dry spot')));
      function water(code, title, hint) {
        const previous = kept(stop)?.problems?.[code + '|house'];
        return choice(title, previous ? 'Recorded' : hint, () => {
          if (previous) return;
          save(() => K.problem(book(), stop.gardenId, day, { code, at: stamp() }), title + ' recorded', () => anything(stop));
        });
      }
      const leak = choice('Leak', 'Where, what kind, a photo', () => where(stop, null, {}));
      leak.classList.add('walk-current');
      question(stop, 'look', 'Anything new?', list, tiles, h('div.walk-kick', 'Drip and water'), leak,
        water('drySpot', 'Dry spot', 'Not wetting'), water('puddle', 'Puddle', 'Standing after a run'));
    }

    function midday(stop, q) {
      const garden = stop.gardenId;
      const current = kept(stop)?.turgor?.[q.crop];
      const choices = F.TURGOR.map(answer => {
        const [title, hint, photo] = answers[answer];
        const el = button('choice', () => {
          if (current?.answer === answer) return;
          save(() => K.turgor(book(), garden, day, { ...q, answer, at: stamp() }), 'Midday check saved', () => midday(stop, q));
        }, picture('turgor-' + photo), text(title, hint));
        el.dataset.answer = answer;
        el.setAttribute('aria-pressed', String(current?.answer === answer));
        return el;
      });
      let roots;
      let note;
      if (current) {
        const result = F.turgorReading(current.answer, current);
        const week = root.LRFFarmWeek.farmWeek(App.state.engine, day).weeks[garden];
        const row = week?.rows.water.find(r => r.unitId === result.meter?.zoneId);
        const water = middayWater(result, row);
        if (result.roots) {
          const tasks = week?.tasks || [];
          const jobs = tasks.filter(t => t.kind === 'roots' && t.crop === q.crop);
          const keptTasks = K.tasks(book()).filter(t => t.gardenId === garden && (!t.done || t.done === day));
          const taskFor = job => keptTasks.find(t => t.bedId === job.bedId && t.text === job.text);
          const missing = jobs.filter(job => !taskFor(job));
          const add = () => save(() => {
            let next = book();
            for (const { text, bedId } of missing) {
              next = K.task(next, { id: App.uid(), text, bedId, gardenId: garden, date: day, at: stamp() });
            }
            return next;
          }, 'Root check added to To do', () => midday(stop, q));
          roots = h('section.walk-card.walk-roots', h('div.walk-kick', 'What it means'), h('h3', 'Roots, not thirst'),
            h('span.walk-chip' + (result.meter.band === 'Ideal' ? '.walk-green' : ''), bed(result.meter.bedId) + ' meter: ' + result.meter.band),
            h('span', 'Limp with wet ground: the roots aren’t taking water up. More water makes it worse.'),
            h('span.walk-note', h('b', 'Less water, one reading'), water && ' · ' + water),
            missing.length ? button('key', add, 'Add a To do: look at the roots') :
              jobs.map(job => h('span.walk-note', taskFor(job).done ? 'Done · ' : 'To do · ', job.text)));
        } else {
          note = result.agrees
            ? h('span', bed(result.meter.bedId) + ' meter: ' + result.meter.band + ' · ', h('b', water))
            : h('span.walk-note', water);
        }
      }
      question(stop, 'turgor', 'How do they hold up?', list,
        !current && asked(middayReason(q), false),
        !current && h('span.walk-note', q.label + ', the last three days. The top third, at 1 pm and 7 pm.'),
        h('div.walk-pictures' + (current ? '.walk-answered' : ''), choices), note);
      if (roots) main.append(roots);
    }

    if (item?.open) return todo(item.open);
    if (item) {
      const stop = route(day, gardenId)[0];
      if (stop) return ask(stop, item);
    }
    list();
  }

  App.on('view', () => active?.close());
  App.on('plan', () => active?.changed());
  root.addEventListener('lrf:leak-walk', event => {
    event.preventDefault();
    open(event.detail.gardenId, event.detail);
  });
  root.LRFWalkView = { open };
})(window);
