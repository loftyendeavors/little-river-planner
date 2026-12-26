/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · problem pages. "Anything new?" takes a leak, a dry spot and a puddle, and lists the jobs still open in the place walked;
 * the pictures of pests, leaves and fruit come with #1102. */
(function (root) {
  'use strict';
  const Walk = root.LRFWalkView;
  const UI = root.LRFUI;
  const K = root.LRFWalkLog;
  if (!Walk || !UI || !K) return;
  const { h } = UI;
  const { ASK, stamp, choice } = Walk.kit;

  function newPage(ctx) {
    const id = ctx.house.id;
    const found = code => ctx.walk?.problems?.[code + '|house'];
    const water = (code, title, hint) => choice(title, hint, () => {
      const had = Boolean(found(code));
      ctx.save(() => (had ? K.remove(ctx.book, id, ctx.day, 'problems', code + '|house') : K.problem(ctx.book, id, ctx.day, { code, at: stamp() })),
        title + (had ? ' taken out' : ' recorded'), ctx.redraw);
    }, { 'aria-pressed': String(Boolean(found(code))), dataset: { problem: code } });
    const leaks = Object.values(ctx.walk?.leaks || {}).some(row => row.result === 'found');
    ctx.page({
      fill: true,
      see: h('div.np-walk-rows',
        choice('Leak', 'Where, what kind, a photo', () => {
          ctx.session.leakDraft = { from: 'new', returnTo: 'new', row: null, zoneId: null, bedId: null, spot: null, kind: null, uri: null };
          ctx.go('lwhere');
        }, { dataset: { problem: 'leak' } }),
        water('drySpot', 'Dry spot', 'Not wetting'),
        water('puddle', 'Puddle', 'Standing after a run'),
        ctx.openJobs(id, ctx.redraw)),
      ...ASK.new,
      key: leaks || found('drySpot') || found('puddle') ? 'Next' : 'Nothing new'
    });
    ctx.onNext(ctx.next);
  }

  Walk.register('new', { stage: 2, render: newPage });
})(window);
