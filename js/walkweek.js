/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · job pages: what got done last week, this week's jobs in the house, and a job of the grower's own. js/walkjobs.js decides which
 * jobs a walk gives; these pages show them, tick them and keep them. */
(function (root) {
  'use strict';
  const Walk = root.LRFWalkView;
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const A = root.LRFAdviceLog;
  const F = root.LRFCore;
  const K = root.LRFWalkLog;
  const J = root.LRFWalkJobs;
  const FW = root.LRFFarmWeek;
  const Q = root.LRFEquipment;
  const Thumbs = root.LRFThumbs;
  const P = root.LRFParts;
  if (!Walk || !App || !UI || !P || !A || !F || !K || !J || !FW) return;

  const { h } = UI;
  const { ASK, pictureSrc, stamp, shortDate, cap, low, place, overRoom, findPicture, findName } = Walk.kit;
  const MAX_LETTERS = 90;

  // ── what a job looks like ──
  /** The crops as the engine's jobs name them, for a job that would read the same in two crops. */
  const CROP_WORD = { tomato: 'Tomatoes', full: 'Full size', cherry: 'Cherry', cucumber: 'Cucumbers', cuke: 'Cucumbers', pepper: 'Peppers' };
  const kindOf = task => (task.from ? task.from.key.split(':')[0] : '');
  const cropOf = task => (['work', 'roots', 'set', 'drain', 'move'].includes(kindOf(task)) ? task.from.key.split(':').at(-1) : '');
  const leakOf = (book, task) => K.walks(book, task.gardenId).map(w => w.leaks?.[task.id]).find(row => row?.result === 'found') || null;
  /** The problem a job came from. One that is no better gives its job on a later walk than the one it was found on. */
  const problemOn = (walk, id) => Object.entries(walk?.problems || {}).find(([key, row]) => row?.id === id || key === id)?.[1];
  const findOf = (book, task) => {
    const [walk, id] = [task.from?.walk, task.from?.key.slice(kindOf(task).length + 1)];
    return problemOn(book.walks?.[walk], id) || K.walks(book, task.gardenId).map(w => problemOn(w, id)).findLast(Boolean) || null;
  };

  /** The picture beside a job: the grower's own photo first, then what the job is about, then the house's crop. A job in the grower's words has none. */
  function pictureOf(ctx, task) {
    const leak = leakOf(ctx.book, task);
    if (!task.from && !leak) return '';
    const own = Thumbs.get(task.photo || leak?.photo || findOf(ctx.book, task)?.photos?.[0]);
    if (own) return own;
    if (leak && F.LEAK_KINDS[leak.kind]) return pictureSrc('pictures/r23-leak-' + leak.kind + '.webp');
    const kind = kindOf(task);
    const find = kind === 'find' && findPicture(ctx, findOf(ctx.book, task)?.code);
    if (find) return find;
    if (kind === 'roots') return pictureSrc('pictures/look-midday.webp');
    if (kind === 'sign') return pictureSrc('pictures/look-sign-shoot.webp');
    if (kind === 'drain') return pictureSrc('pictures/walk-leak.webp');
    const crop = cropOf(task) || ctx.house.crops.find(c => c.occupants.some(o => o.bedId === task.bedId))?.key || ctx.house.crops[0]?.key || '';
    return pictureSrc('pictures/walk-house-' + (['tomato', 'full', 'cherry'].includes(crop) ? 'tomato' : 'cucumber') + '.webp');
  }

  /** The limp plant stands at the right of its picture. */
  function aim(row, task) {
    const img = row.querySelector('img');
    if (img && kindOf(task) === 'roots') img.dataset.aim = 'right';
    return row;
  }

  /** The gray line under a job: whose crop, where, and whether it was left from an earlier walk. */
  function noteOf(ctx, task, again) {
    const leak = leakOf(ctx.book, task);
    if (!task.from && !leak) return again || !task.created || task.created === ctx.day ? 'Yours' : 'Yours, added ' + shortDate(task.created);
    const parts = [kindOf(task) === 'work' ? CROP_WORD[cropOf(task)] : '', cap(task.note || '') || (leak ? place(leak) : '')];
    if (again) parts.push(again);
    return parts.filter(Boolean).join('. ');
  }

  /** A to-do with a day in a later week waits for that week. */
  const laterWeek = (task, day) => Boolean(task.due) && A.weekOf(task.due) > A.weekOf(day);

  // ── what got done last week ──
  const openLeakIds = book => new Set(K.walks(book).flatMap(w => Object.entries(w.leaks || {})
    .filter(([, leak]) => leak?.result === 'found' && !leak.fixedOn && !leak.fixedAt).map(([id]) => id)));

  /**
   * The jobs left from earlier walks and the grower's own from before today, not ticked yet. Once the page has been answered, the ones ticked
   * today stay on it, so that an answer can be changed.
   */
  function dueOf(ctx) {
    const { book, day, house, session } = ctx;
    const earlier = t => (t.from ? t.from.walk.slice(t.from.walk.lastIndexOf('|') + 1) < day : t.created < day) && !laterWeek(t, day);
    const due = J.dueJobs(book, house.id, day).filter(earlier);
    if (!session.doneSeen && !K.passed(book, house.id, day).includes('done')) return due;
    const leaks = new Set(K.walks(book).flatMap(w => Object.keys(w.leaks || {})));
    return K.tasks(book).filter(t => t.done === day && t.gardenId === house.id && !leaks.has(t.id) && earlier(t)).concat(due)
      .sort((a, b) => Boolean(b.from) - Boolean(a.from) || String(a.created).localeCompare(String(b.created)) || a.id.localeCompare(b.id));
  }

  /**
   * A meter that disagreed with the hand is left out of the week until "Reseat the soil meter" is ticked: from then on it counts again.
   * The tick taken off on the same walk sets it aside as it was.
   */
  function reseat(ctx, book, task, done, now) {
    const [bedId, spot] = task.from.key.slice('soil:'.length).split('|');
    if (book.walks?.[task.from.walk]?.soil?.['bed:' + bedId + '|' + spot]?.feel === 'dry') return book;
    const aside = ctx.session.aside ||= new Map();
    for (const p of Q.activePlacements(book).filter(p => p.gardenId === ctx.house.id && p.bedId === bedId && p.spot === spot && p.endAt == null)) {
      if (done && p.steppedOut) {
        aside.set(p.id, p.steppedOut);
        book = Q.reseatProbe(book, p.id, { now }).book;
      } else if (!done && !p.steppedOut && aside.has(p.id)) {
        book = Q.stepOutProbe(book, p.id, aside.get(p.id), { now }).book;
      }
    }
    return book;
  }

  function donePage(ctx) {
    const items = dueOf(ctx);
    ctx.session.doneSeen = true;
    const ticked = new Set(items.filter(t => t.done).map(t => t.id));
    const rows = items.map(task => {
      const row = P.tickRow(task.text, noteOf(ctx, task), pictureOf(ctx, task), on => {
        ticked[on ? 'add' : 'delete'](task.id);
        show();
      }, ticked.has(task.id));
      Object.assign(row.dataset, { hook: 'walk-done-item', taskId: task.id });
      return aim(row, task);
    });
    const page = overRoom(ctx, rows, { ask: ASK.done.ask });
    const withTicks = () => {
      const at = stamp();
      return items.filter(t => ticked.has(t.id) !== Boolean(t.done)).reduce((book, t) => {
        const done = ticked.has(t.id), next = K.tick(book, t.id, done ? ctx.day : null, at);
        return kindOf(t) === 'soil' ? reseat(ctx, next, t, done, at) : next;
      }, ctx.book);
    };
    // With every job ticked there may be no list for this week, and then this page ends the house.
    const last = () => !weekOf(ctx, withTicks()).open;
    function show() {
      const n = ticked.size, all = n === items.length;
      page.say({ word: !n ? ASK.done.word : all ? ASK.done.all : `${n} of ${items.length} done`, line: all ? ASK.done.allLine : ASK.done.line });
      ctx.key(last() ? 'Finish ' + ctx.house.name : n ? 'Next' : 'None of them yet');
    }
    show();

    ctx.onNext(() => {
      const next = withTicks();
      if (next === ctx.book) return ctx.next();
      if (last()) return ctx.finish(() => next, 'Done jobs saved');
      ctx.save(() => next, 'Done jobs saved', () => ctx.next());
    });
  }

  // ── this week in the house ──
  let week = {};
  function houseWeek(ctx, book) {
    // The week is worked out from the whole plan, and the frame asks which pages show at every press: worked out again only when either changed.
    if (week.book !== book || week.engine !== ctx.engine || week.day !== ctx.day) {
      week = { book, engine: ctx.engine, day: ctx.day, farm: FW.farmWeek(ctx.engine, ctx.day, FW.weekOpts(ctx.engine, ctx.day)) };
    }
    return week.farm.weeks[ctx.house.id] || null;
  }

  /**
   * The record as the end of the walk leaves it. keepJobs decides which earlier job stands and which gives way, and a problem answered gone
   * takes its open job with it, unless the grower has put the job in other words.
   */
  function keepWeek(ctx, book, jobs) {
    const gone = Object.values(ctx.walk?.answers || {}).filter(row => row?.answer === 'gone').map(row => problemOn(book.walks?.[row.walk], row.find)).filter(Boolean);
    return K.tasks(book).reduce((next, t) => {
      const over = t.gardenId === ctx.house.id && !t.done && ['find', 'sample', 'name'].includes(kindOf(t)) && gone.includes(findOf(book, t));
      return over && !K.walkJobReworded(next.tasks[t.id]) ? K.removeTask(next, t.id) : next;
    }, J.keepJobs(book, ctx.house.id, ctx.day, jobs, stamp()));
  }

  /** Today's jobs, the record they leave, and the rows of the list. It opens for a job that no longer applies too, so that taking it off is saved. */
  function weekOf(ctx, book = ctx.book) {
    const plan = houseWeek(ctx, ctx.book);
    // Thinning is the week's move, which has a page of its own; without that page it is not on the list.
    const jobs = J.jobsOf(book, ctx.house.id, ctx.day, {
      week: plan && { ...plan, jobs: plan.jobs.filter(job => !F.CROP_WORK[job.id]?.steer) },
      move: null,
      beds: ctx.engine.plan.beds
    });
    const kept = keepWeek(ctx, book, jobs);
    const order = new Map(jobs.map((job, i) => [job.key, i]));
    const leaks = openLeakIds(kept);
    const todays = ctx.walk?.leaks || {};
    const rank = t => (t.from ? order.get(t.from.key) ?? jobs.length : leaks.has(t.id) ? jobs.length + 1 : jobs.length + 2);
    const rows = K.tasks(kept).filter(t => t.gardenId === ctx.house.id && !t.done && t.created <= ctx.day && !laterWeek(t, ctx.day) && (!leaks.has(t.id) || todays[t.id]))
      .sort((a, b) => rank(a) - rank(b) || String(a.created).localeCompare(String(b.created)) || a.id.localeCompare(b.id));
    return { jobs, kept, rows, open: rows.length > 0 || K.tasks(book).some(t => t.gardenId === ctx.house.id && !kept.tasks[t.id]) };
  }

  function againOf(ctx, task) {
    if (!(task.created < ctx.day)) return '';
    return A.weekOf(task.created) < A.weekOf(ctx.day) ? 'Not done last week' : 'Not done yet';
  }

  function weekRow(ctx, task) {
    const again = againOf(ctx, task);
    const picture = pictureOf(ctx, task);
    return aim(h('div.np-walk-line', { dataset: { hook: 'walk-week-item', taskId: task.id, jobKey: task.from?.key || '' } },
      h('span.np-walk-thumb', picture ? h('img', { src: picture, alt: '' }) : P.icon('pen')),
      h('p', h('b', task.text), h('small', noteOf(ctx, task, again)))), task);
  }

  /** The problems the next walk asks about: those still open and not answered gone today, and today's. */
  function askAgainOf(ctx) {
    const gone = Object.values(ctx.walk?.answers || {}).filter(row => row?.answer === 'gone');
    const open = K.openFinds(ctx.book, ctx.house.id, ctx.day)
      .filter(item => !gone.some(row => row.walk === item.walk && (row.find === item.find || row.find === item.row?.id)));
    const todays = Object.values(ctx.walk?.problems || {}).filter(row => row?.code && row.code !== 'leak' && !K.NOT_ASKED_AGAIN.includes(row.code));
    return [...new Set([...open, ...todays].map(row => findName(ctx, row.code)))];
  }

  function weekPage(ctx) {
    const { jobs, kept, rows } = weekOf(ctx);
    const ask = askAgainOf(ctx);
    const add = P.key('Add one', () => ctx.go('todo'), { look: 'white', big: true });
    add.dataset.hook = 'walk-add-todo';
    overRoom(ctx, [
      ...rows.map(task => weekRow(ctx, task)),
      ask.length ? h('div.np-walk-line.np-walk-again', { dataset: { hook: 'walk-ask-again' } },
        h('p', h('b', ASK.also.again), h('small', ask.map((name, i) => (i ? low(name) : name)).join(', ')))) : null
    ], {
      ask: ASK.also.ask(ctx.house.name),
      word: !rows.length ? ASK.also.none : rows.length === 1 ? '1 job' : rows.length + ' jobs',
      line: rows.length ? ASK.also.line : ASK.also.off,
      left: add,
      key: 'Finish ' + ctx.house.name
    });
    ctx.onNext(() => {
      const before = ctx.book.tasks || {}, after = kept.tasks || {};
      const same = Object.keys(before).length === Object.keys(after).length && Object.keys(after).every(id => before[id] === after[id]);
      if (same) return ctx.next();
      ctx.finish(() => keepWeek(ctx, ctx.book, jobs), 'Walk jobs saved');
    });
  }

  // ── a job of the grower's own ──
  function ownPage(ctx) {
    const field = h('input', {
      name: 'todo',
      maxLength: MAX_LETTERS,
      autocomplete: 'off',
      enterKeyHint: 'done',
      placeholder: ASK.todo.field,
      'aria-label': ASK.todo.field,
      dataset: { hook: 'walk-todo-input' },
      oninput: () => show(),
      onfocus: () => hush(),
      onkeydown: e => {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        if (words()) add();
      }
    });
    const words = () => field.value.replace(/\s+/g, ' ').trim().slice(0, MAX_LETTERS);
    let stop = null;
    const mic = P.key('', () => (stop ? hush() : listen()), { icon: 'mic', look: 'white', big: true, label: 'Say the job', on: false });
    mic.hidden = true;

    const page = overRoom(ctx, [
      ...weekOf(ctx).rows.map(task => weekRow(ctx, task)),
      h('label.np-walk-line.np-walk-own', h('span.np-walk-thumb', P.icon('pen')), field)
    ], { ask: ASK.todo.ask(ctx.house.name), left: mic });
    page.el.dataset.slim = '';
    // The line to write on is the last one: in sight whatever the length of the list, and again as a keyboard takes its room.
    page.fit(() => {
      page.list.scrollTop = page.list.scrollHeight;
    });

    function show() {
      const said = words();
      page.say(said ? { word: ASK.todo.add, line: ASK.todo.addLine } : stop ? { word: ASK.todo.say, line: ASK.todo.sayLine } : { word: ASK.todo.word, line: ASK.todo.line });
      ctx.key(said ? 'Add it' : 'Back to the list');
      mic.setAttribute('aria-pressed', String(Boolean(stop)));
    }
    function hush() {
      const off = stop;
      stop = null;
      off?.();
      show();
    }
    /** What is heard stands on the line, to be read before it is added. Scout's own ear, with the grower's own answer about sending sound. */
    function listen() {
      const typed = field.value;
      const heard = text => {
        stop = null;
        if (text) field.value = cap(text).slice(0, MAX_LETTERS);
        else if (!words()) field.value = typed;
        show();
      };
      field.value = '';
      stop = root.LRFRiverBar.ear({
        began: () => {},
        soon: text => {
          field.value = cap(text).slice(0, MAX_LETTERS);
          show();
        },
        words: heard,
        nothing: () => heard(''),
        off: reason => {
          heard('');
          ctx.fail(reason || 'The microphone can’t be used now. Type the job.');
        }
      });
      show();
    }
    function add() {
      const text = words();
      ctx.save(() => K.task(ctx.book, { id: App.uid(), text, gardenId: ctx.house.id, due: null, date: ctx.day, at: stamp() }), 'Job added', () => ctx.back());
    }
    show();
    root.LRFRiverBar?.hearing().then(state => {
      if (mic.isConnected) mic.hidden = state !== 'ready';
    });
    ctx.onCleanup(() => {
      const off = stop;
      stop = null;
      off?.();
    });
    // A phone's keyboard would cover the list before it is read; there the line waits for a press.
    if (!ctx.onPhone()) field.focus({ preventScroll: true });
    ctx.onNext(() => (words() ? add() : ctx.back()));
  }

  Walk.register('done', { stage: 3, show: ctx => dueOf(ctx).length > 0, render: donePage });
  Walk.register('also', { stage: 4, show: ctx => weekOf(ctx).open, render: weekPage });
  Walk.register('todo', { stage: 4, render: ownPage });
})(window);
