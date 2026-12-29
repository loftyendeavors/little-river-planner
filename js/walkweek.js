/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · the end of a house: what got done last week, whether last week's move worked, this week's move and the other ways, this week's
 * jobs, and a job of the grower's own. js/walkjobs.js decides which jobs a walk gives and js/farmcore.js the move; these pages show them and
 * keep what the grower answers. A move chosen here is only kept: nothing is sent to a controller, a valve or a tank. */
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
  const P = root.LRFParts;
  if (!Walk || !App || !UI || !P || !E || !A || !F || !K || !J || !FW) return;

  const { h } = UI;
  const { ASK, WORDS, CROPS, SPOT_ORDER, pictureSrc, stamp, shortDate, cap, low, place, bed, bedsLabel, spotOf, weekdayOf, choice, overRoom, paintStrip, plantBox, lookFromWalk,
    lastWalkLook, findPicture, findName } = Walk.kit;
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
    if (kind === 'lower') return Walk.kit.lowerPicture(!ctx.house.crops.some(c => c.key === 'tomato'));
    if (kind === 'roots') return pictureSrc('pictures/look-midday.webp');
    if (kind === 'sign') return pictureSrc('pictures/look-sign-shoot.webp');
    if (kind === 'drain') return pictureSrc('pictures/walk-leak.webp');
    // The middle of a crop's row of plants is the balanced one, which is what the move is for.
    if (kind === 'move') return pictureSrc('pictures/look-' + (CROPS[cropOf(task)] || CROPS.tomato).strip + '.webp');
    const crop = cropOf(task) || ctx.house.crops.find(c => c.occupants.some(o => o.bedId === task.bedId))?.key || ctx.house.crops[0]?.key || '';
    return pictureSrc('pictures/walk-house-' + (['tomato', 'full', 'cherry'].includes(crop) ? 'tomato' : 'cucumber') + '.webp');
  }

  /** The limp plant stands at the right of its picture, and a plant's top is what a small picture has room for. */
  function aim(row, task) {
    const img = row.querySelector('img');
    if (img && kindOf(task) === 'roots') img.dataset.aim = 'right';
    if (img && kindOf(task) === 'move') img.dataset.aim = 'top';
    return row;
  }

  /** The gray line under a job: whose crop, where, and whether it was left from an earlier walk. */
  function noteOf(ctx, task, again) {
    const leak = leakOf(ctx.book, task);
    if (!task.from && !leak) return again || !task.created || task.created === ctx.day ? 'Yours' : 'Yours, added ' + shortDate(task.created);
    // A move's job left from an earlier week is no longer this week's move.
    if (kindOf(task) === 'move' && A.weekOf(task.created) < A.weekOf(ctx.day)) return [CROP_WORD[cropOf(task)], again].filter(Boolean).join('. ');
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
      return items.filter(t => ticked.has(t.id) !== Boolean(t.done)).reduce((book, t) => K.tick(book, t.id, ticked.has(t.id) ? ctx.day : null, at), ctx.book);
    };
    // Where the farm week holds no plan for the house and every job is ticked, this page ends it.
    const last = () => !planOf(ctx) && !weekOf(ctx, withTicks()).open;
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

  // ── the week's plan ──
  let week = {};
  function farmOf(ctx) {
    // The week is worked out from the whole plan, and the frame asks which pages show at every press: worked out again only when either changed.
    if (week.book !== ctx.book || week.engine !== ctx.engine || week.day !== ctx.day) {
      const opts = FW.weekOpts(ctx.engine, ctx.day);
      week = { book: ctx.book, engine: ctx.engine, day: ctx.day, opts, farm: FW.farmWeek(ctx.engine, ctx.day, opts), asks: {} };
    }
    return week;
  }
  /** The house's week as Water and Climate read it, or null. */
  const planOf = ctx => (App.crew ? null : farmOf(ctx).farm.weeks[ctx.house.id] || null);   // the week's move is the grower's to pick
  /** What the week still asks of this house: last week's move with its two readings, and whether flowers are setting. */
  function asksOf(ctx) {
    if (App.crew) return {};
    const { asks, opts } = farmOf(ctx), id = ctx.house.id;
    return (asks[id] ||= FW.walkAsks(ctx.engine, id, ctx.day, opts));
  }
  const workedOf = ctx => asksOf(ctx).worked;
  /** The move the week offers the house, also after "Not this week": its ways can be chosen until Sunday. */
  const offerOf = ctx => {
    const move = planOf(ctx)?.move;
    return move?.declined || move;
  };
  const setCropOf = ctx => (asksOf(ctx).set && offerOf(ctx)?.lead?.crop) || null;

  /** The way kept on this walk, as the week's plan words it, or null: none was chosen, or it is no longer one of the week's open ways. */
  function chosenWay(ctx, book = ctx.book) {
    const pick = K.picksOf(book, ctx.house.id, ctx.day).way;
    const move = pick && offerOf(ctx);
    const way = move?.kind === 'move' && move.lead.crop === pick.crop && move.ways.find(w => w.id === pick.id && !w.ruledOut);
    return way ? { ...way, crop: pick.crop } : null;
  }

  /** The crop of a move as the walk shows it. A move for tomatoes can be for grape tomatoes, which the walk shows with the cherries. */
  const cropShown = (ctx, key) => ctx.house.crops.find(c => c.key === key) || ctx.house.crops.find(c => c.occupants.some(o => F.moveCropOf(ctx.engine, o) === key)) || CROPS[key];

  // ── did last week's move work ──
  function workedPage(ctx) {
    const asked = workedOf(ctx);
    if (!asked) return ctx.next();
    const { codes, words, line, pace } = ASK.worked;
    const crop = cropShown(ctx, asked.crop);
    const lastWeek = A.weekOf(E.d2s(E.addDays(E.s2d(ctx.day), -7)));
    const kept = K.picksOf(ctx.book, ctx.house.id, ctx.day).worked;
    const before = kept && kept.week === lastWeek && kept.id === asked.id && kept.crop === asked.crop ? kept.answer : null;
    let picked = before || asked.proposed;

    // After a move for the plants' speed the two readings are their pace, asked only where every crop reads balanced: the plants look balanced in both pictures.
    const byPace = [...F.MOVE_LEVERS.slow, ...F.MOVE_LEVERS.fast].some(way => way.id === asked.id);
    const said = (v, full) => (byPace ? pace[Math.sign(v)][full ? 1 : 0] : low(WORDS[v + 2]));
    const frame = v => (byPace ? 6 : (v + 2) * 3);
    const last = lastWalkLook(ctx.engine, ctx.book, ctx.house.id, ctx.day, crop.key);
    const now = h('canvas.np-walk-plant', { role: 'img', 'aria-label': `${crop.name} today, ${said(asked.now)}` });
    const then = h('canvas', { role: 'img', 'aria-label': `${crop.name} last week, ${said(asked.was)}` });
    const today = h('span.np-walk-tag', 'Today: ' + said(asked.now));
    const earlier = h('div.np-walk-evening', h('div', roomPicture(), then), h('span', `${last ? shortDate(last.date) : 'Last week'}: ${said(asked.was)}`));
    const bar = P.scale(ASK.worked.ask(F.moveWay(asked.id).label), codes.map((code, i) => [code, words[i]]), { chosen: picked, tint: 'heat', choose: code => {
      picked = code;
      show();
    } });
    const page = ctx.page({
      see: [roomPicture(), now, today, earlier],
      bar,
      ask: ASK.worked.ask(F.moveWay(asked.id).label),
      line: line(said(asked.was, true), said(asked.now, true), last ? 'last ' + weekdayOf(last.date) : 'last week'),
      key: 'Next'
    });
    function show() {
      bar.set(picked);
      page.say({ word: words[codes.indexOf(picked)] });
    }
    show();
    page.fit(() => {
      const { foot, phone } = page.room();
      layPlant(now, plantBox(page.room()), crop.strip, frame(asked.now));
      paintStrip(then, crop.strip, frame(asked.was), then.clientWidth);
      for (const el of [today, earlier]) el.style.bottom = phone ? page.see.clientHeight - foot + 24 + 'px' : '24px';
    });
    ctx.onNext(() => {
      if (picked === before) return ctx.next();
      ctx.save(() => K.pickWorked(ctx.book, ctx.house.id, ctx.day, { week: lastWeek, id: asked.id, crop: asked.crop, answer: picked, at: stamp() }),
        'Last week’s move answered', () => ctx.next());
    });
  }

  const roomPicture = () => h('img.np-walk-cover', { src: pictureSrc('pictures/walk-room.webp'), alt: '' });
  function layPlant(canvas, box, strip, frame) {
    Object.assign(canvas.style, { width: box.side + 'px', height: box.side + 'px', left: box.left + 'px', top: box.top + 'px' });
    paintStrip(canvas, strip, frame, box.side);
  }

  // ── are the flowers setting ──
  /** The hottest the house has been in the last week, or 0 where its days give no figure. */
  function highOf(ctx) {
    const days = farmOf(ctx).opts.houseAir?.[ctx.house.id]?.days || [];
    const from = E.d2s(E.addDays(E.s2d(ctx.day), -6));
    return Math.round(Math.max(0, ...(Array.isArray(days) ? days : Object.entries(days).map(([date, d]) => ({ date, ...d })))
      .filter(d => d?.date >= from && d.date <= ctx.day).map(d => Number(d.highF ?? d.maxF ?? d.high ?? d.max) || 0)));
  }
  /** Tomatoes are shown in their photos, any other crop by its own plant. */
  const clusterPhoto = name => h('img.np-walk-cover.np-walk-find', { src: pictureSrc('pictures/' + name + '.webp'), alt: '' });

  function setPage(ctx) {
    const crop = setCropOf(ctx);
    if (!crop) return ctx.next();
    const { codes, words, say } = ASK.set;
    const before = ctx.walk?.set?.[crop]?.answer || null;
    let picked = before;
    const photo = clusterPhoto('look-sign-shoot');
    const bar = P.scale(ASK.set.word, codes.map((code, i) => [code, words[i]]), { chosen: picked, tint: 'leak', choose: code => {
      picked = code;
      show();
    } });
    const page = ctx.page({ see: photo, bar, ask: ASK.set.ask(highOf(ctx)) });
    function show() {
      const at = codes.indexOf(picked);
      bar.set(picked);
      photo.src = pictureSrc(`pictures/${picked === 'dropping' ? 'find-t-drop' : 'look-sign-shoot'}.webp`);
      page.say(at < 0 ? { word: ASK.set.word, line: ASK.set.line } : { word: words[at], line: say[at] });
      ctx.key(at < 0 ? 'Press a word above' : 'Next', at < 0);
    }
    show();
    ctx.onNext(() => {
      if (!picked) return;
      if (picked === before) return ctx.next();
      ctx.save(() => K.setting(ctx.book, ctx.house.id, ctx.day, { crop, answer: picked, at: stamp() }), 'Flowers: ' + low(words[codes.indexOf(picked)]), () => ctx.next());
    });
  }

  // ── this week's move, and the other ways ──
  const theCrops = crops => crops.map((crop, i) => (i && i === crops.length - 1 ? ' and ' : i ? ', ' : '') + CROPS[crop].many).join('');
  /** "The cherries get it too.": the same air, tank or valve feeds them. */
  const alsoOf = way => (way.alsoReaches.length ? ASK.move.also(theCrops(way.alsoReaches) + (way.alsoReaches.join() === 'tomato' ? ' gets' : ' get')) : '');
  const sentences = (...parts) => parts.filter(Boolean).map(x => (/[.!?]$/.test(x) ? x : x + '.')).join(' ');

  /** How the crop of the move stands: "Full size, lush two Mondays running". */
  function standing(ctx, lead) {
    const crop = cropShown(ctx, lead.crop);
    if (lead.pace) return `${crop.short}, ${ASK.worked.pace[lead.dir][1]}`;
    const last = lastWalkLook(ctx.engine, ctx.book, ctx.house.id, ctx.day, crop.key);
    const twice = last && last.look === lead.look;
    const mondays = twice && [last.date, ctx.day].every(day => weekdayOf(day) === 'Monday');
    return `${crop.short}, ${low(WORDS[lead.look + 2])}${twice ? (mondays ? ' two Mondays running' : ' two weeks running') : ''}`;
  }

  /** The book with this way kept, or "Not this week" in its place. The job that a way chosen earlier in the week left gives way with it. */
  function withWay(ctx, way) {
    const { house, day } = ctx, thisWeek = A.weekOf(day);
    const key = way && `move:${way.id}:${way.crop}`;
    let book = ctx.book;
    for (const task of K.tasks(book)) {
      if (task.gardenId === house.id && kindOf(task) === 'move' && !task.done && task.created < day && A.weekOf(task.created) === thisWeek && task.from.key !== key) book = K.removeTask(book, task.id);
    }
    return K.pickWay(book, house.id, day, { ...(way ? { id: way.id, crop: way.crop } : { id: F.NO_MOVE, crop: offerOf(ctx).lead.crop }), at: stamp() });
  }

  /** Keeps the way, or none, and goes on from the move. With no job for the week that ends the house, in the same save. */
  function takeWay(ctx, way) {
    const had = K.picksOf(ctx.book, ctx.house.id, ctx.day).way;
    const next = way && had?.id === way.id && had.crop === way.crop ? ctx.book : withWay(ctx, way);
    const label = way ? 'This week’s move: ' + way.label : 'No move this week';
    if (next === ctx.book) return ctx.advanceFrom('move');
    if (weekOf(ctx, next).open) return ctx.save(() => next, label, () => ctx.advanceFrom('move'));
    ctx.session.passed.add('move');
    ctx.finish(() => next, label);
  }

  /** Why the week has no move. A house run by hand, one with no walk to go by, or stems that say other than the eye, in the week's own words. */
  function noMove(ctx, plan) {
    const { move } = plan, word = ASK.move.none;
    if (move.kind === 'stuck') return { word, line: ASK.move.stuck };
    const first = move.off.filter(x => {
      const last = lastWalkLook(ctx.engine, ctx.book, ctx.house.id, ctx.day, cropShown(ctx, x.crop).key);
      return !last || Math.sign(last.look) !== Math.sign(x.look);
    });
    if (move.off.length && first.length === move.off.length && !move.disagree.length) return { word, line: ASK.move.once(cap(WORDS[first[0].look + 2])) };
    if (move.kind === 'none' && Object.keys(move.looks).length) return { word, line: ASK.move.even };
    const { headline, say } = F.digest(plan);
    return { word: headline, line: sentences(say.plant, say.action === headline ? '' : say.action) };
  }

  function movePage(ctx) {
    const plan = planOf(ctx);
    if (!plan) return ctx.next();
    const { move } = plan;
    const lead = offerOf(ctx).lead || move.off[0] || move.disagree[0];
    const approved = A.approvalOf(ctx.book, ctx.day) ? ASK.move.approved : '';
    const crop = lead ? cropShown(ctx, lead.crop) : ctx.house.crops[0];
    const tomatoes = ctx.house.crops.some(c => c.tomato);
    const plant = h('canvas.np-walk-plant', { role: 'img', 'aria-label': crop.name });
    const frame = ((lead?.look || 0) + 2) * 3;
    let page;
    let plate = null;
    if (move.kind === 'move') {
      const way = { ...move.first, crop: lead.crop };
      plate = h('p.np-walk-tag', { 'data-foot': true }, standing(ctx, lead));
      const other = move.ways.length > 1 ? P.key(ASK.move.other, () => ctx.go('ways'), { look: 'white', big: true }) : null;
      if (other) {
        other.dataset.hook = 'walk-other-ways';
        other.classList.add('np-walk-wide');
      }
      const not = P.key(ASK.move.not, () => takeWay(ctx, null), { look: 'white', big: true });
      not.dataset.hook = 'walk-no-move';
      page = ctx.page({
        see: [roomPicture(), plant, plate],
        // A way chosen before an answer changed can be out by now: said here, so that another move does not take its place unseen.
        ask: move.dropped ? sentences(`${move.dropped.label}: ${low(move.dropped.why)}`) : ASK.move.ask,
        word: way.label,
        line: sentences(way.how, alsoOf(way), way.lever === 'hand' ? ASK.move.hand : approved || ASK.move.sent),
        left: [other, not],
        key: 'Use it',
        own: true
      });
      ctx.onNext(() => takeWay(ctx, way));
    } else if (move.declined) {
      const choose = P.key(ASK.move.choose, () => ctx.go('ways'), { look: 'white', big: true });
      choose.dataset.hook = 'walk-choose-move';
      page = ctx.page({
        see: [roomPicture(), plant],
        ask: ASK.move.ask,
        word: ASK.move.none,
        line: sentences(ASK.move.declined(move.declined.first.label), approved),
        left: choose,
        key: 'Next'
      });
      ctx.onNext(() => ctx.next());
    } else {
      const why = move.kind === 'stuck' && move.ways.length ? P.key(ASK.move.why, () => ctx.go('ways'), { look: 'white', big: true }) : null;
      if (why) why.dataset.hook = 'walk-why-not';
      page = ctx.page({
        see: tomatoes ? clusterPhoto('look-sign-shoot') : [roomPicture(), plant],
        ask: move.dropped ? sentences(`${move.dropped.label}: ${low(move.dropped.why)}`) : ASK.move.ask,
        ...noMove(ctx, plan),
        left: why,
        key: 'Next'
      });
      ctx.onNext(() => ctx.next());
      if (tomatoes) return;
    }
    page.fit(() => {
      const { foot, phone } = page.room();
      layPlant(plant, plantBox(page.room()), crop.strip, frame);
      if (plate) plate.style.bottom = phone ? page.see.clientHeight - foot + 24 + 'px' : '24px';
    });
  }

  /** The ways that are out this week, each with its reason: to read, not to press. */
  const outList = ways => h('div.np-walk-out', { dataset: { hook: 'walk-ways-out' } }, h('b', ASK.ways.out), ways.map(way => h('p', h('span', way.label), h('small', way.ruledOut))));
  function outPage(ctx, move) {
    overRoom(ctx, [outList(move.ways)], { ask: ASK.ways[move.lead.pace ? 'pace' : 'ask'](cropShown(ctx, move.lead.crop).many), word: ASK.move.none, line: ASK.move.stuck, key: 'Next' });
    ctx.onNext(() => ctx.advanceFrom('move'));
  }

  function waysPage(ctx) {
    const move = offerOf(ctx);
    if (move?.kind === 'stuck') return outPage(ctx, move);
    if (move?.kind !== 'move') return ctx.back();
    const { lead } = move;
    const open = move.ways.filter(w => !w.ruledOut), out = move.ways.filter(w => w.ruledOut);
    let picked = move.first;
    const rows = open.map(way => {
      const row = choice(way.label, way.how, () => {
        picked = way;
        show();
      });
      Object.assign(row.dataset, { hook: 'walk-way', way: way.id });
      return row;
    });
    const page = overRoom(ctx, [
      ...rows,
      out.length ? outList(out) : null
    ], { ask: ASK.ways[lead.pace ? 'pace' : 'ask'](cropShown(ctx, lead.crop).many), key: 'Use this' });
    function show() {
      rows.forEach((row, i) => row.setAttribute('aria-pressed', String(open[i].id === picked.id)));
      page.say({ word: picked.label, line: sentences(picked.why, alsoOf(picked)) });
    }
    show();
    ctx.onNext(() => takeWay(ctx, { ...picked, crop: lead.crop }));
  }

  // ── this week in the house ──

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

  /** Leaning and lowering as a line among the week's jobs, where rows are left once its question was asked on this walk. No task keeps it. */
  function lowerRow(ctx, book) {
    const { rows, waiting } = J.lowering(ctx.engine, book, ctx.house.id, ctx.day, ctx.session.passed.has('lowered'));
    return waiting.length ? { id: 'lower|' + ctx.house.id, gardenId: ctx.house.id, text: ASK.lowered.job, created: ctx.day, from: { key: 'lower' },
      note: waiting.length < rows.length ? ASK.lowered.words.left(waiting.length, rows.length).slice(0, -1) : ASK.lowered.words.all(rows.length) } : null;
  }

  /** Today's jobs, the record they leave, and the rows of the list. It opens for a job that no longer applies too, so that taking it off is saved. */
  function weekOf(ctx, book = ctx.book) {
    if (App.crew) return { rows: [], open: false };   // what a walk leaves to do is listed as the grower goes through it
    const plan = planOf(ctx), way = chosenWay(ctx, book);
    // Thinning fruit is a way to steer: it is a job only as the move the grower chose, with the count in the plan's own words.
    const jobs = J.jobsOf(book, ctx.house.id, ctx.day, {
      week: plan && { ...plan, jobs: plan.jobs.filter(job => !F.CROP_WORK[job.id]?.steer) },
      move: way && { id: way.id, lever: way.lever, crop: way.crop, cropLabel: CROPS[way.crop].many, text: ['more', 'fewer'].includes(way.id) ? way.how.replace(/\.$/, '') : '' },
      beds: ctx.engine.plan.beds
    });
    const kept = keepWeek(ctx, book, jobs);
    const order = new Map(jobs.map((job, i) => [job.key, i]));
    const leaks = openLeakIds(kept);
    const todays = ctx.walk?.leaks || {};
    const rank = t => (t.from ? order.get(t.from.key) ?? jobs.length : leaks.has(t.id) ? jobs.length + 1 : jobs.length + 2);
    const rows = K.tasks(kept).filter(t => t.gardenId === ctx.house.id && !t.done && t.created <= ctx.day && !laterWeek(t, ctx.day) && (!leaks.has(t.id) || todays[t.id]))
      .sort((a, b) => rank(a) - rank(b) || String(a.created).localeCompare(String(b.created)) || a.id.localeCompare(b.id));
    const lower = lowerRow(ctx, book);
    if (lower) rows.unshift(lower);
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

  /** The problems the next walk asks about, each with every spot it stands in: those still open and not answered gone today, and today's. */
  function askAgainOf(ctx) {
    const gone = Object.values(ctx.walk?.answers || {}).filter(row => row?.answer === 'gone');
    const open = K.openFinds(ctx.book, ctx.house.id, ctx.day)
      .filter(item => !gone.some(row => row.walk === item.walk && (row.find === item.find || row.find === item.row?.id)));
    const todays = Object.values(ctx.walk?.problems || {}).filter(row => row?.code && row.code !== 'leak' && !K.NOT_ASKED_AGAIN.includes(row.code));
    const finds = new Map();
    for (const row of [...open, ...todays]) {
      const find = finds.get(row.code) || { code: row.code, name: findName(ctx, row.code), places: [] };
      for (const at of K.placesOf(row)) if (!find.places.some(x => x.bedId === at.bedId && x.spot === at.spot)) find.places.push(at);
      finds.set(row.code, find);
    }
    return [...finds.values()];
  }

  function weekPage(ctx) {
    const { jobs, kept, rows } = weekOf(ctx);
    const ask = askAgainOf(ctx);
    const add = P.key('Add one', () => ctx.go('todo'), { look: 'white', big: true });
    add.dataset.hook = 'walk-add-todo';
    overRoom(ctx, [
      ...rows.map(task => weekRow(ctx, task)),
      ask.length ? h('div.np-walk-line.np-walk-again', { dataset: { hook: 'walk-ask-again' } },
        h('p', h('b', ASK.also.again), h('small', ask.map(({ name }, i) => (i ? low(name) : name)).join(', ')))) : null
    ], {
      ask: ASK.also.ask(ctx.house.name),
      word: !rows.length ? ASK.also.none : rows.length === 1 ? '1 job' : rows.length + ' jobs',
      line: rows.length ? ASK.also.line(rows.length) : ASK.also.off,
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

  // ── the end of a house ──
  /** Where a find stands, in one line: its bed and spots, or its beds where they are several. The numbers on the beds say the rest. */
  function whereOf(ctx, places) {
    const beds = [...new Set(places.map(x => x.bedId))];
    if (beds.length > 1) return cap(bedsLabel(ctx.engine, ctx.house.id, beds));
    const spots = SPOT_ORDER.filter(spot => places.some(x => x.spot === spot)).map(spot => low(spotOf(spot)));
    return beds.map(id => [bed(id), spots.length > 2 ? 'all along it' : spots.join(' and ')].filter(Boolean).join(', ')).join('');
  }

  /** The house's beds side by side as on the Map, north at the top, each cut where one planting ends and the next begins. */
  function bedsFigure(ctx, finds) {
    const eng = ctx.engine;
    const beds = (eng.plan.beds || []).filter(b => b.gardenId === ctx.house.id && b.active !== false);
    if (!beds.length) return null;
    const range = axis => Math.max(...beds.map(b => b.px[axis])) - Math.min(...beds.map(b => b.px[axis]));
    if (beds.every(b => Number.isFinite(b.px?.x) && Number.isFinite(b.px?.y)) && range('x') > range('y')) beds.sort((a, b) => a.px.x - b.px.x);
    return h('div.np-walk-beds', { 'aria-hidden': 'true', 'data-calm': finds.length < 2 }, beds.map(b => {
      const pieces = eng.cropsAt(b.id, E.s2d(ctx.day)).map(r => {
        const f = eng.footprint(r.planting, r);
        const [from, to] = f && r.cap > 0 ? [f.a0 / r.cap, Math.min(1, f.a1 / r.cap)] : [0, 1];
        // A bed is measured from the south end up, as the Map draws it.
        return h('i', { style: { bottom: 100 * from + '%', height: 100 * (to - from) + '%', left: 100 * (f ? f.x0 : 0) + '%', width: 100 * (f ? f.x1 - f.x0 : 1) + '%' } });
      });
      const spots = SPOT_ORDER.map(spot => h('span', finds.map((find, i) => (find.places.some(x => x.bedId === b.id && (x.spot || 'middle') === spot) ? h('em', String(i + 1)) : null))));
      return h('div', h('div', h('div.np-walk-bed', pieces), spots), h('b', /^\d+$/.test(b.bed) && beds.length < 6 ? bed(b.id) : String(b.bed || b.id)));
    }));
  }

  /** A house a helper walked, summed up as at the end of the grower's own walk, with the grower's part still to come. */
  function walkedPage(ctx) {
    const { who, at, day } = ctx.walked;
    const said = day === ctx.day ? 'at ' + root.LRFCrewToday.clock(at) : 'on ' + E.s2d(day).toLocaleDateString('en-US', { weekday: 'long' });
    const rest = ctx.pages().find(x => ['worked', 'set', 'move', 'also'].includes(x.name));
    summary(ctx, { ask: ASK.end.walked(who, said), word: ctx.house.name, part: 'Walked', line: rest ? ASK.end.waits : '', key: rest ? ASK.end.see : 'Finish ' + ctx.house.name });
    ctx.onNext(() => (rest ? ctx.go(rest) : ctx.finish(() => ctx.book, ctx.house.name + ' walked')));
  }
  function endPage(ctx) {
    const next = ctx.nextHouse();
    summary(ctx, {
      ask: E.s2d(ctx.day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
      word: ASK.end.word(ctx.house.name),
      line: App.crew ? ASK.end.left(App.crew.owner()) : ASK.end.jobs(weekOf(ctx).rows.length),
      key: next ? 'Walk ' + next.name : 'Finish the walk'
    });
    ctx.onNext(() => (next ? next.open() : ctx.close()));
  }
  function summary(ctx, words) {
    const finds = askAgainOf(ctx);
    const way = chosenWay(ctx);
    const walk = ctx.walked ? ctx.book.walks[K.keyOf(ctx.house.id, ctx.walked.day)] : ctx.walk;
    const lookOf = crop => {
      const { look } = lookFromWalk(walk, crop.occupants);
      return look == null ? '' : WORDS[look + 2];
    };
    const facts = ctx.house.crops.map(crop => [crop.short, lookOf(crop)]);
    if (way) facts.push([ASK.end.move, way.label]);
    const said = facts.filter(([, word]) => word);
    const change = P.key('Change', ctx.change, { look: 'white', big: true });
    change.dataset.hook = 'walk-change';
    overRoom(ctx, h('div.np-walk-sum', { dataset: { hook: 'walk-sum' } },
      said.length ? h('dl', said.map(([name, word]) => h('div', h('dt', name), h('dd', word)))) : null,
      bedsFigure(ctx, finds),
      h('h2', finds.length ? ASK.end.again : ASK.end.none),
      finds.length ? h('ol', finds.map((find, i) => h('li', h('em', String(i + 1)), h('p', h('b', find.name), find.places.length ? h('small', whereOf(ctx, find.places)) : null)))) : null), {
      part: 'Done',
      ...words,
      left: change
    });
  }

  Walk.register('done', { stage: 3, show: ctx => dueOf(ctx).length > 0, render: donePage });
  Walk.register('worked', { stage: 4, show: ctx => Boolean(workedOf(ctx)), render: workedPage });
  Walk.register('set', { stage: 4, show: ctx => Boolean(setCropOf(ctx)), render: setPage });
  Walk.register('move', { stage: 4, show: ctx => Boolean(planOf(ctx)), render: movePage });
  Walk.register('ways', { stage: 4, render: waysPage });
  Walk.register('also', { stage: 4, show: ctx => weekOf(ctx).open, count: ctx => weekOf(ctx).rows.length, render: weekPage });
  Walk.register('todo', { stage: 4, render: ownPage });
  Walk.register('end', { stage: 4, render: endPage });
  Walk.register('walked', { stage: 4, render: walkedPage });
  Walk.kit.chosenWay = chosenWay;
  /** Whether the house ends with this book: no job of last week to answer, no plan for its week, and nothing on its list. */
  Walk.kit.endsWith = (ctx, book) => !dueOf(ctx).length && !planOf(ctx) && !weekOf(ctx, book).open;
})(window);
