/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · week pages: what got done, this week in the house, and your to do (#1182). */
(function (root) {
  'use strict';
  const Walk = root.LRFWalkView;
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const E = root.LRFEngine;
  const A = root.LRFAdviceLog;
  const F = root.LRFCore;
  const K = root.LRFWalkLog;
  const J = root.LRFWalkJobs;
  const FW = root.LRFFarmWeek;
  const Thumbs = root.LRFThumbs;
  if (!Walk || !App || !UI || !E || !F || !K || !J) {
    return;
  }

  const { h } = UI;
  const {
    pictureSrc,
    stamp,
    cap,
    low,
    bed,
    tick
  } = Walk.kit;

  const MAX_TODO = 90;
  const PLACE = {
    door: 'by the door',
    middle: 'in the middle',
    back: 'at the back'
  };
  const PROBLEM_NAMES = {
    leafMold: 'Leaf mold',
    powderyMildew: 'Powdery mildew',
    downyMildew: 'Downy mildew',
    grayMold: 'Gray mold on stems',
    blossomEndRot: 'Blossom end rot',
    cracking: 'Cracked fruit',
    aerialRoots: 'Roots on stems',
    edema: 'Blisters underneath',
    leafRoll: 'Leaves rolling',
    catface: 'Catface',
    blotchy: 'Blotchy ripening',
    pests: 'Pests'
  };
  const FEED_ELEMENTS = {
    nDef: 'nitrogen',
    pDef: 'phosphorus',
    kDef: 'potassium',
    yellowLower: 'magnesium',
    feDef: 'iron',
    mnDef: 'manganese',
    bDef: 'boron',
    caDef: 'calcium',
    sDef: 'sulfur'
  };
  const NOT_ASKED = new Set(Array.isArray(K.NOT_ASKED_AGAIN) ? K.NOT_ASKED_AGAIN : []);

  function shortDate(iso) {
    if (typeof iso !== 'string' || !A || !A.dayOf(iso)) {
      return '';
    }
    return E.s2d(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  }

  function exitWalk(ctx) {
    ctx.session.doneIds = null;
    if (typeof ctx.list === 'function') {
      return ctx.list();
    }
    return ctx.go(null);
  }

  function houseWeekOf(ctx) {
    if (!FW || typeof FW.farmWeek !== 'function') {
      return null;
    }
    try {
      return FW.farmWeek(ctx.engine, ctx.day, FW.weekOpts(ctx.engine, ctx.day))?.weeks?.[ctx.house.id] || null;
    } catch (_) {
      return null;
    }
  }

  function openLeakIdsOf(book, gardenId) {
    const out = new Set();
    for (const w of K.walks(book, gardenId)) {
      for (const [id, leak] of Object.entries(w.leaks || {})) {
        if (leak && leak.result === 'found' && !leak.fixedOn && !leak.fixedAt) {
          out.add(id);
        }
      }
    }
    return out;
  }

  function todayLeakMap(walk) {
    const out = new Map();
    for (const [id, leak] of Object.entries(walk?.leaks || {})) {
      if (leak && leak.result === 'found' && !leak.fixedOn && !leak.fixedAt) {
        out.set(id, leak);
      }
    }
    return out;
  }

  function freshDueTasks(ctx) {
    return J.dueJobs(ctx.book, ctx.house.id, ctx.day)
      .filter(t => Boolean(t.from) || !t.created || t.created < ctx.day);
  }

  function doneItemsFor(ctx) {
    const fresh = freshDueTasks(ctx);
    const savedIds = ctx.session.doneIds;
    if (!Array.isArray(savedIds) || !savedIds.length) {
      return fresh;
    }
    const byId = new Map(K.tasks(ctx.book).map(t => [t.id, t]));
    const out = [];
    const seen = new Set();
    for (const id of savedIds) {
      const task = byId.get(id);
      if (task) {
        out.push(task);
        seen.add(id);
      }
    }
    for (const t of fresh) {
      if (!seen.has(t.id)) {
        out.push(t);
        seen.add(t.id);
      }
    }
    return out;
  }

  function doneShow(ctx) {
    return doneItemsFor(ctx).length > 0;
  }

  function doneSubOf(task) {
    if (task.note) {
      return task.note;
    }
    if (!task.from) {
      const when = shortDate(task.created);
      return when ? 'Yours, added ' + when : 'Yours';
    }
    if (task.bedId) {
      return bed(task.bedId);
    }
    return '';
  }

  function donePage(ctx) {
    const items = doneItemsFor(ctx);
    if (!items.length) {
      return ctx.next();
    }
    ctx.session.doneIds = items.map(t => t.id);

    const wasDone = new Map();
    const checked = new Map();
    for (const t of items) {
      const done = Boolean(t.done);
      wasDone.set(t.id, done);
      checked.set(t.id, done);
    }

    function keyLabel() {
      let count = 0;
      for (const t of items) {
        if (checked.get(t.id)) {
          count += 1;
        }
      }
      if (count === 0) {
        return 'None of them yet';
      }
      if (count === items.length) {
        return 'All done';
      }
      return 'Next';
    }

    const rowBtns = items.map(task => {
      const sub = doneSubOf(task);
      const btn = h('button.w-tk', {
        type: 'button',
        dataset: { hook: 'walk-done-item', taskId: task.id },
        'aria-pressed': String(checked.get(task.id)),
        onclick: () => {
          const nextVal = !checked.get(task.id);
          checked.set(task.id, nextVal);
          btn.setAttribute('aria-pressed', String(nextVal));
          ctx.key(keyLabel(), false);
        }
      },
      h('i', { 'aria-hidden': 'true' }, tick()),
      h('span', h('b', task.text), sub && h('small', sub)));
      return btn;
    });

    ctx.page({
      stage: 3,
      title: 'What got done?',
      note: 'Last week’s jobs you haven’t ticked. The rest come back this week.',
      body: h('div.w-ticks', ...rowBtns),
      key: keyLabel(),
      onBack: () => {
        ctx.session.doneIds = null;
        ctx.back();
      }
    });

    function advanceFromDone() {
      const listNow = ctx.pages();
      const idx = listNow.findIndex(p => p.id === 'done');
      if (idx < 0 || idx === listNow.length - 1) {
        ctx.session.doneIds = null;
      }
      return ctx.next();
    }

    ctx.onNext(() => {
      const changed = items.filter(t => checked.get(t.id) !== wasDone.get(t.id));
      if (!changed.length) {
        return advanceFromDone();
      }
      ctx.save(() => {
        let next = ctx.book;
        const at = stamp();
        for (const task of changed) {
          next = K.tick(next, task.id, checked.get(task.id) ? ctx.day : null, at);
        }
        return next;
      }, 'Done jobs saved', advanceFromDone);
    });
  }

  function walkJobsOf(ctx) {
    // Until #1183 builds the move page, no hand move is passed here.
    return J.jobsOf(ctx.book, ctx.house.id, ctx.day, {
      week: houseWeekOf(ctx),
      move: null,
      beds: ctx.engine.plan.beds
    });
  }

  // The record as Finish will leave it: keepJobs decides which earlier job stands, which gives way and which stays beside a new one.
  function keptBook(ctx, walkJobs) {
    return J.keepJobs(ctx.book, ctx.house.id, ctx.day, walkJobs, stamp());
  }

  function walkDayOf(task, gardenId) {
    const prefix = gardenId + '|';
    return task.from.walk.startsWith(prefix) ? task.from.walk.slice(prefix.length) : '';
  }

  function displayJobsOf(ctx) {
    const walkJobs = walkJobsOf(ctx);
    const openLeaks = openLeakIdsOf(ctx.book, ctx.house.id);
    const todayLeaks = todayLeakMap(ctx.walk);
    const open = K.tasks(keptBook(ctx, walkJobs)).filter(t => !t.done);
    const orderOf = new Map(walkJobs.map((job, i) => [job.key, i]));
    const rank = t => (orderOf.has(t.from.key) ? orderOf.get(t.from.key) : walkJobs.length);

    const rows = [];
    const shownIds = new Set();

    const fromWalks = open
      .filter(t => {
        if (!t.from || openLeaks.has(t.id)) {
          return false;
        }
        const day = walkDayOf(t, ctx.house.id);
        return day ? day <= ctx.day : t.gardenId === ctx.house.id;
      })
      .sort((a, b) => rank(a) - rank(b)
        || walkDayOf(a, ctx.house.id).localeCompare(walkDayOf(b, ctx.house.id))
        || a.id.localeCompare(b.id));

    for (const t of fromWalks) {
      const earlier = walkDayOf(t, ctx.house.id) !== ctx.day;
      const again = 'Again: not ticked last week';
      rows.push({
        id: t.id,
        key: t.from.key,
        text: t.text,
        sub: earlier ? (orderOf.has(t.from.key) && t.note) || again : t.note || '',
        bedId: t.bedId || null,
        photo: t.photo || null,
        fromWalk: true
      });
      shownIds.add(t.id);
    }

    const byId = new Map(open.map(t => [t.id, t]));
    for (const [leakId, leak] of todayLeaks.entries()) {
      const t = byId.get(leakId);
      if (!t || shownIds.has(leakId)) {
        continue;
      }
      const where = leak.bedId
        ? cap(bed(leak.bedId) + (leak.spot ? ', ' + (PLACE[leak.spot] || leak.spot) : ''))
        : '';
      rows.push({
        id: t.id,
        key: 'leak:' + leakId,
        text: t.text,
        sub: t.note || where,
        bedId: t.bedId || leak.bedId || null,
        photo: t.photo || leak.photo || null,
        leakKind: leak.kind || '',
        fromWalk: true
      });
      shownIds.add(t.id);
    }

    const ownTasks = open
      .filter(t => !t.from && t.gardenId === ctx.house.id
        && !openLeaks.has(t.id) && !shownIds.has(t.id)
        && (!t.created || t.created <= ctx.day))
      .sort((a, b) => String(a.created || '').localeCompare(String(b.created || '')) || a.id.localeCompare(b.id));

    for (const t of ownTasks) {
      rows.push({
        id: t.id,
        key: '',
        text: t.text,
        sub: t.note || (t.created === ctx.day ? 'Yours, added today' : 'Yours'),
        bedId: t.bedId || null,
        photo: t.photo || null,
        fromWalk: false
      });
      shownIds.add(t.id);
    }

    return { walkJobs, rows };
  }

  function answerTodayFor(walk, openFind) {
    for (const ans of Object.values(walk?.answers || {})) {
      if (!ans || typeof ans !== 'object') {
        continue;
      }
      if (ans.walk !== openFind.walk) {
        continue;
      }
      if (ans.find === openFind.find || (openFind.row?.id && ans.find === openFind.row.id)) {
        return ans.answer || null;
      }
    }
    return null;
  }

  function findLabelOf(row, code) {
    if (code === 'unknown') {
      return 'The photos';
    }
    if (row && row.namedBy === 'lab') {
      if (code === 'bacterialCanker') {
        return 'Bacterial canker';
      }
      if (FEED_ELEMENTS[code]) {
        return 'Low ' + FEED_ELEMENTS[code] + ' in the leaf';
      }
    }
    return PROBLEM_NAMES[code] || (F.PROBLEMS && F.PROBLEMS[code] && F.PROBLEMS[code].label) || code;
  }

  function askAgainOf(ctx) {
    const names = [];
    for (const item of K.openFinds(ctx.book, ctx.house.id, ctx.day)) {
      if (answerTodayFor(ctx.walk, item) === 'gone') {
        continue;
      }
      names.push(findLabelOf(item.row, item.code));
    }
    const todayEntries = Object.entries(ctx.walk?.problems || {})
      .filter(([, row]) => row && typeof row === 'object' && row.code)
      .sort(([ka, a], [kb, b]) => {
        const ta = typeof a.at === 'string' ? Date.parse(a.at) : NaN;
        const tb = typeof b.at === 'string' ? Date.parse(b.at) : NaN;
        if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) {
          return ta - tb;
        }
        return ka.localeCompare(kb);
      });
    for (const [, row] of todayEntries) {
      if (row.code === 'leak' || NOT_ASKED.has(row.code)) {
        continue;
      }
      names.push(findLabelOf(row, row.code));
    }
    return names;
  }

  function cropKeyFromJobKey(key) {
    if (!key) {
      return '';
    }
    const parts = key.split(':');
    const tail = parts[parts.length - 1];
    if (tail === 'cuke') {
      return 'cucumber';
    }
    if (tail === 'full') {
      return 'tomato';
    }
    return tail;
  }

  function jobThumb(ctx, item) {
    const uri = item.photo && Thumbs ? Thumbs.get(item.photo) : '';
    if (uri) {
      return h('img', { src: uri, alt: '' });
    }
    if (item.leakKind && F.LEAK_KINDS && F.LEAK_KINDS[item.leakKind]) {
      return h('img', { src: pictureSrc('pictures/r23-leak-' + item.leakKind + '.webp'), alt: '' });
    }
    if (item.key === 'sign:shoot') {
      return h('img', { src: pictureSrc('pictures/look-sign-shoot.webp'), alt: '' });
    }
    if (item.key.startsWith('roots:')) {
      return h('img', { src: pictureSrc('pictures/r23-turgor-limp.webp'), alt: '' });
    }
    if (!item.fromWalk && !item.bedId) {
      return null;
    }
    const allOccs = F.units(ctx.engine, ctx.house.id, ctx.day).climate.occupants;
    let occ = item.bedId ? allOccs.find(o => o.bedId === item.bedId) : null;
    if (!occ && item.key) {
      const ck = cropKeyFromJobKey(item.key);
      const cropGroup = ctx.house.crops.find(c => c.key === ck);
      occ = cropGroup?.occupants?.[0] || null;
    }
    if (!occ) {
      occ = ctx.house.crops[0]?.occupants?.[0] || allOccs[0] || null;
    }
    if (!occ || !Thumbs || typeof Thumbs.el !== 'function') {
      return null;
    }
    const cropObj = ctx.engine.crop(occ.cropId);
    return Thumbs.el({
      varietyId: occ.varietyId,
      cropId: occ.cropId,
      color: cropObj ? ctx.engine.cropColor(cropObj) : '',
      label: (cropObj && cropObj.name) || ctx.house.name,
      size: 40
    });
  }

  function alsoShow(ctx) {
    return displayJobsOf(ctx).rows.length > 0;
  }

  function keepChangesTasks(bookBefore, bookAfter) {
    if (!bookAfter || bookBefore === bookAfter) {
      return false;
    }
    const before = bookBefore?.tasks || {};
    const after = bookAfter?.tasks || {};
    const bKeys = Object.keys(before);
    const aKeys = Object.keys(after);
    if (bKeys.length !== aKeys.length) {
      return true;
    }
    return aKeys.some(id => !Object.hasOwn(before, id) || before[id] !== after[id]);
  }

  function alsoPage(ctx) {
    const { walkJobs, rows } = displayJobsOf(ctx);
    const ask = askAgainOf(ctx);

    const jobNodes = rows.map(item => {
      const thumb = jobThumb(ctx, item);
      const cls = thumb ? 'div.row' : 'div.row.w-row-text';
      return h(cls, {
        dataset: {
          hook: 'walk-week-item',
          taskId: item.id,
          jobKey: item.key
        }
      },
      thumb,
      h('span',
        h('b.row-name', item.text),
        item.sub && h('span.row-detail', item.sub)));
    });

    const listBody = [];
    if (jobNodes.length) {
      listBody.push(h('div.card', ...jobNodes));
    }
    if (ask.length) {
      const formatted = ask.map((name, i) => (i ? low(name) : name)).join(', ') + '.';
      listBody.push(h('p.w-note', { dataset: { hook: 'walk-ask-again' } },
        h('b', 'Asked again Monday:'), ' ', formatted));
    }

    const addBtn = h('button', {
      type: 'button',
      dataset: { hook: 'walk-add-todo' },
      onclick: () => ctx.go('todo')
    }, 'Add a to do of your own');

    ctx.page({
      stage: 4,
      title: 'This week in ' + ctx.house.name,
      note: rows.length ? 'These go to To do.' : 'No jobs from this walk.',
      body: h('div.w-ticks', ...listBody),
      extra: addBtn,
      key: 'Finish ' + ctx.house.name
    });

    ctx.onNext(() => {
      if (!keepChangesTasks(ctx.book, keptBook(ctx, walkJobs))) {
        return exitWalk(ctx);
      }
      ctx.save(() => keptBook(ctx, walkJobs),
        'Walk jobs saved', () => exitWalk(ctx));
    });
  }

  function todoPage(ctx) {
    const field = h('textarea', {
      id: 'walkTodoText',
      name: 'todo',
      maxLength: MAX_TODO,
      placeholder: 'Fix the clip on the back vent',
      enterKeyHint: 'done',
      'aria-label': 'Your to do',
      dataset: { hook: 'walk-todo-input' },
      oninput: () => {
        ctx.key('Add', !field.value.trim());
      }
    });

    ctx.page({
      stage: 4,
      title: 'Your to do',
      note: ctx.house.name,
      body: field,
      key: 'Add',
      off: true
    });

    let active = true;
    ctx.onCleanup(() => {
      active = false;
    });
    requestAnimationFrame(() => {
      if (active && field.isConnected) {
        field.focus({ preventScroll: true });
      }
    });

    ctx.onNext(() => {
      const clean = field.value.replace(/\s+/g, ' ').trim().slice(0, MAX_TODO);
      if (!clean) {
        return;
      }
      ctx.save(() => K.task(ctx.book, {
        id: App.uid(),
        text: clean,
        gardenId: ctx.house.id,
        due: null,
        date: ctx.day,
        at: stamp()
      }), 'To do added', () => ctx.back());
    });
  }

  Walk.register('done', { stage: 3, show: doneShow, render: donePage });
  Walk.register('also', { stage: 4, show: alsoShow, render: alsoPage });
  Walk.register('todo', { stage: 4, render: todoPage });
})(window);
