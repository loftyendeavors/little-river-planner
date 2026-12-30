/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · whether the tomatoes were leaned and lowered: the question beside a picture of a lowered row, and the rows one by one where only
 * some were done. js/walkjobs.js (lowering) says which rows a house has and which are left. A row not done stays open on Today, and opens these
 * two pages from there. */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const Walk = root.LRFWalkView;
  const UI = root.LRFUI;
  const E = root.LRFEngine;
  const K = root.LRFWalkLog;
  const J = root.LRFWalkJobs;
  const P = root.LRFParts;
  if (!Walk || !UI || !E || !K || !J || !P) return;

  const { h } = UI;
  const { ASK, CROPS, pictureSrc, stamp, bed } = Walk.kit;
  const PAGE = 'lowered';
  const { words: WORDS } = ASK.lowered;

  const pictureOf = cherry => pictureSrc(ASK.lowered.cover(cherry));
  /** In the picture 1200 wide and 674 tall: how far in each plant's hook hangs, and how far left of it the lowered vine stands. */
  const HOOKS = [166, 332, 497, 657, 820, 980, 1143], WIDE = 1200, TALL = 674, LEAN = 34;
  /** On a phone a row is a low bar with one stretch of its plants: the hooks that read best there, and where the fruit hangs. */
  const BAR_HOOKS = [332, 497, 657, 820, 980], BAR_SCALE = 0.6, BAR_TOP = 394;

  /** On a walk the question stands for the whole house; opened from Today, for the rows the last walk left. */
  const lowering = ctx => J.lowering(ctx.engine, ctx.book, ctx.house.id, ctx.day, !ctx.standalone);
  const rowName = row => (row.of === 1 ? '' : row.of === 2 ? WORDS.sides[row.row - 1] : WORDS.row(row.row));

  /** Keeps the rows, or goes on where nothing changed. In both, the question counts as asked, which leaves the other rows open on Today. */
  function leave(ctx, { rows = [], off = [] }) {
    const { passed } = ctx.session;
    if (!ctx.standalone) passed.add(PAGE);
    if (!rows.length && !off.length) return ctx.advanceFrom(PAGE);
    const make = () => K.lower(ctx.book, ctx.house.id, ctx.day, { rows, off, at: stamp() });
    const label = rows.length ? WORDS.saved(rows.length) : WORDS.taken(off.length);
    if (!ctx.standalone && Walk.kit.endsWith(ctx, make())) ctx.finish(make, label);
    else ctx.save(make, label, () => ctx.advanceFrom(PAGE));
    if (ctx.walk?.pages?.[PAGE]) return;
    passed.delete(PAGE);   // the save was refused
  }

  function askPage(ctx) {
    const { rows, waiting } = lowering(ctx);
    if (!rows.length) return ctx.next();
    const left = waiting.length, some = P.key(left ? WORDS.some : WORDS.change, () => ctx.go('lowrows'), { big: true });
    Object.assign(some.dataset, { hook: 'walk-lower-some', does: 'lower-some' });
    const not = P.key(WORDS.not, () => leave(ctx, {}), { big: true });
    Object.assign(not.dataset, { hook: 'walk-lower-not', does: 'lower-not' });
    const cherry = rows.every(row => row.cherry);
    ctx.page({
      fill: true,
      part: ASK.lowered.part,
      see: h('img.np-walk-cover', { src: pictureOf(cherry), alt: WORDS.alt[cherry ? 'cherry' : 'full'] }),
      ask: ctx.onPhone() ? '' : WORDS.today(E.s2d(ctx.day).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })),
      word: left ? WORDS.ask : WORDS.done,
      line: left ? [left < rows.length ? WORDS.left(left, rows.length) : '', WORDS.last(waiting.map(row => row.days))].filter(Boolean).join(' ') : WORDS.when(rows.map(row => row.days)),
      left: [left ? not : null, rows.length > 1 || !left ? some : null],
      key: !left ? (ctx.standalone ? 'Close' : 'Next') : left < rows.length ? WORDS.rest(left) : WORDS.yes(rows.length),
      own: left > 0,
      look: left ? 'white' : null   // the three answers look alike: none of them proposes that the rows were done
    });
    ctx.onNext(() => leave(ctx, { rows: waiting }));
  }

  function rowsPage(ctx) {
    const { rows } = lowering(ctx);
    if (!rows.length) return ctx.back();
    const before = new Set(rows.filter(row => row.last === ctx.day).map(row => row.key)), on = new Set(before);
    const theirs = new Set([...before].filter(key => App.crew && !App.crew.mine(ctx.walk?.lowered?.[key]?.rec)));   // a row somebody else wrote down today is not a helper's to take off
    const beds = [...new Set(rows.map(row => row.bedId))].map(id => [id, rows.filter(row => row.bedId === id)]);
    const strips = [];
    const card = h('div.np-walk-lower', beds.map(([bedId, list], b) => h('section', { style: `--np-rows:${list.length}` },
      h('h2', String(ctx.engine.bedOf(bedId)?.bed || bedId), h('small', [...new Set(list.map(row => CROPS[row.cherry ? 'cherry' : 'tomato'].short))].join(', '))),
      h('div', list.map((row, i) => {
        const pic = h('i'), foot = h('b'), name = rowName(row);
        const el = h('button', { type: 'button', disabled: theirs.has(row.key), dataset: { hook: 'walk-lower-row', row: row.key }, onclick: () => {
          on[on.has(row.key) ? 'delete' : 'add'](row.key);
          show();
        } }, pic, h('span', name), foot);
        strips.push({ row, el, pic, foot, name: [bed(bedId), name].filter(Boolean).join(', '), at: b * 2 + i });
        return el;
      })))));
    const all = P.key(' ', () => {
      const all = on.size === rows.length;
      for (const { key } of rows) if (!theirs.has(key)) on[all ? 'delete' : 'add'](key);
      show();
    }, { big: true });
    all.dataset.hook = 'walk-lower-all';
    all.disabled = theirs.size === rows.length;
    const page = ctx.page({ fill: true, part: ASK.lowered.part, see: card, ask: WORDS.which, left: all, own: true });

    function show() {
      const n = on.size, whole = n === rows.length;
      for (const { row, el, foot, name } of strips) {
        const done = on.has(row.key), when = done ? WORDS.now : WORDS.ago(row.before);
        el.setAttribute('aria-pressed', String(done));
        el.setAttribute('aria-label', `${name}, ${when}`);
        foot.replaceChildren(...(done ? [P.icon('tick')] : []), when);
      }
      page.say({ word: !n ? WORDS.touch : whole ? WORDS.all(n) : WORDS.of(n, rows.length), line: !n ? WORDS.was(rows.map(row => row.before)) : whole ? WORDS.off : WORDS.line });
      all.textContent = whole ? WORDS.clear : WORDS.all(rows.length);
      ctx.key(n ? WORDS.save(n, rows.length) : before.size ? WORDS.none : 'Save', !n && !before.size, true);
    }
    show();
    // One picture stands behind every strip, moved along so that each shows a plant of its own.
    page.fit(() => {
      const phone = ctx.onPhone();
      for (const { row, pic, at } of strips) {
        const hooks = phone ? BAR_HOOKS : HOOKS, k = phone ? BAR_SCALE : pic.clientHeight / TALL;
        Object.assign(pic.style, {
          backgroundImage: `url("${pictureOf(row.cherry)}")`,
          backgroundSize: `${WIDE * k}px ${TALL * k}px`,
          backgroundPosition: `${Math.min(0, pic.clientWidth / 2 - (hooks[at % hooks.length] - LEAN) * k)}px ${phone ? -BAR_TOP * k : 0}px`
        });
      }
    });
    ctx.onNext(() => leave(ctx, { rows: rows.filter(row => on.has(row.key) && !before.has(row.key)), off: rows.filter(row => before.has(row.key) && !on.has(row.key)) }));
  }

  Walk.register(PAGE, { stage: 3, show: ctx => lowering(ctx).rows.length > 0, render: askPage });
  Walk.register('lowrows', { stage: 3, render: rowsPage });
  Walk.kit.lowerPicture = pictureOf;
})(window);
