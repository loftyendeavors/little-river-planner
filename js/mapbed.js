/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The one card a pressed bed of ground opens on the Map (#1622): the bed from above with its plants and drip lines, how it lies, its year, its
 * days, what it comes to, what there is to settle, and its keys. A line with nothing in it is not there. Several plantings in the bed share the
 * picture: each name lies on its own part, the pressed one is drawn full and the others pale, and every figure below is the pressed one's.
 *
 *   LRFMapBed.face(x, C, kit)    the card's parts for one planting x (LRFCardKit.read). kit: what the crop card (js/cropcard.js) does for both
 *
 * Where the bed has no count of drip lines, the one Scout would put there stands pale in its place, and its lines lie pale in the picture
 * (js/gaps.js, bedDrip). Pressed, it is this planting's count; its × is a no for the crop, and so for all its beds. Until then no water is worked out by it.
 *
 * Every figure and every change is the crop card's, which js/card.js draws; where rows and drip lines lie is js/bedlines.js, and the plants and
 * the lines are drawn by js/mapdrip.js. A tower, a crate and open ground have cards of their own.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, K = root.LRFCardKit, BL = root.LRFBedLines, G = root.LRFGaps, Parts = root.LRFParts, Light = root.LRFWinterLight, { h, clear, num } = UI;
  const TAG = 32;   // how high a name on the picture is

  const inches = v => `${num(v, 1)} in.`;
  const phone = () => Parts.onPhone();
  /** How wide the picture and the year are: the card without its margins. */
  const wide = () => (phone() ? root.innerWidth - 32 : 396);
  const tall = () => (phone() ? 126 : root.innerHeight < 780 ? 112 : 148);

  // ── the picture ──
  /** Every planting that stands in the bed with this one, itself among them, in the order they lie. */
  function together(x, card) {
    const others = (card && card.several || []).filter(s => s.id !== x.p.id).map(s => K.read(K.eng().planting(s.id))).filter(Boolean);
    return [x, ...others];
  }
  /** Its part of the bed: which rows, and from where to where along it (0 to 1). */
  function partOf(o, x, R) {
    const e = K.eng(), f = e.footprint(o.p, o.r) || { a0: 0, a1: 1, x0: 0, x1: 1 }, cap = e.capOf(x.r.b) || 1, whole = f.a1 - f.a0 > cap - 0.1;
    const own = o === x ? R : BL.rowsAcross(e, x.r.b, o.p, o.r), rows = o === x || f.x1 - f.x0 > 0.99 ? own.at.slice(own.from, own.from + own.count) : R.at.filter((_, i) => (i + 0.5) / R.n >= f.x0 && (i + 0.5) / R.n <= f.x1);
    return { at: rows.length ? rows : own.at.slice(own.from, own.from + own.count), from: whole ? 0 : Math.max(0, f.a0 / cap), to: whole ? 1 : Math.min(1, f.a1 / cap), inRow: o.r.inRow, rowSp: o.r.rowSp, pale: o !== x };
  }
  /** Names that would lie on each other are set one under the other. */
  function spread(tags, room) {
    const meet = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width;
    tags.sort((a, b) => a.top - b.top);
    tags.forEach((t, i) => {
      for (const u of tags.slice(0, i)) if (meet(t, u)) t.top = Math.max(t.top, u.top + TAG + 2);
    });
    const over = Math.max(0, ...tags.map(t => t.top + TAG + 4 - room));
    if (over) for (const t of tags) t.top = Math.max(4, t.top - over);
    return tags;
  }
  /** Its drip lines on the day of the card. A planting tried and not yet kept has them where it would have them. */
  function linesOf(x, y, date, places) {
    const T = y === x && date ? BL.tapeOf(K.eng(), x.p, { date }) : root.LRFCardBed.linesOf(x.r.b, x, y);
    return { ...T, R: T.R || BL.rowsAcross(K.eng(), x.r.b, y.p, y.r), n: T.n || 0, at: places || T.at || [] };
  }
  /**
   * With no count known, Scout's: { lines as usual, offer }. Not while a pull or a sentence tries the planting another way, nor where nothing can be kept:
   * a window only reading, or a planting that is out of the bed on the Map's day (no card).
   */
  function withOffer(T, x, y, card) {
    if (T.n || T.at.length || y !== x || !card || K.readOnly() || !T.R.n) return T;
    const e = K.eng(), offer = G.bedDrip(e, root.LRFCropData.crop(e, x.p.cropId, App.shows(e)), x.p, { most: root.LRFWaterFeed.MOST_LINES });
    return offer ? { ...T, offer, at: BL.laid(BL.usual(offer.value, T.R), T.R) } : T;
  }
  function picture(x, all, T, kit) {
    const { R } = T, W = wide(), H = tall(), k = H / R.W, parts = all.map(o => partOf(o, x, R));
    const box = h('div.np-bed-pic', root.LRFMapDrip.plot({ R, at: T.at, parts, pale: !!T.offer }, W, H));
    if (all.length < 2) return box;
    const cuts = new Set(parts.map(p => p.from).filter(v => v > 0.01));
    for (const v of cuts) box.append(h('i', { style: { left: `${v * 100}%` } }));
    const tags = spread(all.map((o, i) => {
      const p = parts[i], mid = p.at.reduce((n, v) => n + v, 0) / p.at.length * k;
      return { o, left: p.from * W + 8, width: (p.to - p.from) * W - 16, top: K.clamp(mid - TAG / 2, 8, H - TAG - 8) };
    }), H);
    for (const { o, left, width, top } of tags) {
      const name = K.niceName(o.r);
      box.append(h('button', { type: 'button', title: name, 'aria-label': name, 'aria-pressed': String(o === x), dataset: { hook: 'gc-mate', planting: o.p.id }, style: { left: `${left}px`, top: `${top}px`, maxWidth: `${width}px` }, onclick: () => o === x || kit.go(o.p.id) },
        root.LRFThumbs.el({ varietyId: o.p.varietyId, cropId: o.p.cropId, color: K.eng().cropColor(o.r.c), label: '', size: 24 }), width < 100 ? null : h('span', name)));
    }
    return box;
  }

  // ── its words ──
  /** Scout's count where the bed has none: pressed it is kept, and × leaves the crop's beds without one. */
  function offered(x, offer) {
    const crop = K.shortName(x.r.c), many = K.plural(offer.value, 'drip line');
    const keep = () => {
      const done = App.setLines(x.p.id, offer.value);
      if (done) UI.toast(done.label, { label: 'Undo', run: App.undo });
    };
    const refuse = () => {
      const label = `${crop}: drip lines left empty`;
      if (App.commit(label, G.refuseOps(App.state.plan, [offer]), { unchecked: true })) UI.toast(label, { label: 'Undo', run: App.undo });
    };
    return h('div.np-bed-pen', { dataset: { hook: 'map-drip-pen' } }, h('span.np-cr-crest', { 'aria-hidden': 'true' }, document.querySelector('#pmark svg').cloneNode(true)),
      h('button', { type: 'button', 'aria-label': `Keep ${many}, from Scout: ${offer.words}`, title: offer.words, dataset: { hook: 'map-drip-keep' }, onclick: keep }, h('b', many), h('small', offer.short)),
      h('button.np-cr-no', { type: 'button', 'aria-label': `Leave the drip lines of ${crop} empty`, title: 'Leave it empty', dataset: { hook: 'map-drip-no' }, onclick: refuse }, h('i', Parts.icon('close'))));
  }
  /** How it lies in the bed: three figures, each with what it says under it. Its drip lines are set on the bed as it stands on the Map's day, so not for a planting that is out of it (no card). */
  function lies(x, y, T, card, kit) {
    const e = K.eng(), R = y.r, live = y !== x, f = e.footprint(y.p, R), shared = f && f.rows, most = root.LRFWaterFeed.MOST_LINES, sure = T.n > 0 && T.n <= most;
    const rows = shared && f.rows.count < f.rows.total ? `${num(f.rows.count)} of ${K.plural(f.rows.total, 'row')}` : K.plural(R.rows, 'row');
    const apart = (shared ? f.rows.total : R.rows) > 1 ? `${inches(R.rowSp)} apart` : 'down the middle';
    const where = sure ? root.LRFMapDrip.where(T).replace(/^\w/, c => c.toLowerCase()) : T.n ? `${most} is the most` : 'drip lines';
    const drip = T.offer ? offered(x, T.offer) : K.cell(where, T.n ? K.plural(T.n, 'drip line') : K.readOnly() || !card ? 'Not set' : 'Say how many', { press: card ? () => root.LRFMapPage.acts().adjust() : null, warn: T.n > most, key: 'drip', title: 'Where the drip lines lie' });
    if (!T.offer) drip.dataset.hook = 'map-drip';
    return [kit.mark(K.cell(apart, rows, shared ? { press: () => kit.toggle('rows'), key: 'rows' } : { type: { value: R.rows, set: v => kit.typedLie(x, 'rowsPerBed', v, R.rows, 'Change rows') }, key: 'rows' }), live && (R.rows !== x.r.rows || R.rowSp !== x.r.rowSp)),
      kit.mark(K.cell('between plants', inches(R.inRow), { type: { value: R.inRow, set: v => kit.typedLie(x, 'inRow', v, R.inRow, 'Change spacing in the row') }, key: 'inRow' }), live && R.inRow !== x.r.inRow), drip];
  }
  const HILLS = '<svg viewBox="0 0 240 56" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40C40 22 78 18 122 30s78 6 118-14v40H0z" fill="#c4e0c9" opacity=".6"/><path d="M0 52C50 36 96 36 140 44s66 0 100-16v28H0z" fill="#aed3b6" opacity=".6"/></svg>';
  /** What it comes to, pressed for every other figure and step; beside it, the crop's sowing before and after. */
  function money(x, y, C, bedTotal, sowings, kit) {
    const w = K.worth(y.p, y.r), was = K.worth(x.p, x.r), moved = y !== x && w && was && (w.money !== was.money || w.amount !== was.amount);
    const [head, amount] = !w ? ['Nothing to pick', ''] : w.personal ? [w.amount, 'For your own use'] : [w.money, w.amount];
    return [K.art(HILLS, '.np-hills'), h('button.gc-worth', { type: 'button', title: 'Every figure and step', 'aria-expanded': String(C.open === 'work'), dataset: { hook: 'gc-worth' }, onclick: () => kit.toggle('work') },
      kit.mark(h('b', head), moved), h('span', amount ? h('em', amount) : null, bedTotal ? h('small', bedTotal) : null)), sowings];
  }

  /** The likely days pressed: the card turns to where they come from, with a way back. */
  function likely(x, light, where, C, kit) {
    const back = Parts.key('', () => kit.toggle('light'), { icon: 'left', label: 'Back to the bed' });
    return [h('header.gc-head', back, h('div.gc-title', h('h2', 'Likely First Pick'), h('p', `${K.niceName(x.r)}, ${where}`)), C.H.cross()), ...Light.why(light, x, wide())];
  }

  function face(x, C, kit) {
    const e = K.eng(), { p, r } = x, acts = root.LRFMapPage.acts(), now = acts.card(), card = now && now.planting === p.id ? now : null, all = together(x, card), several = all.length > 1, H = C.H;
    // the year is made before kit.liveOn says what a pull shows, so it asks for that at each pull
    const env = { ...kit.env, go: kit.go, live: (...now) => kit.env.live(...now) }, light = Light.of(x);
    if (light && C.open === 'light') return likely(x, light, App.bedLabel(r.b).replace(' · ', ' bed '), C, kit);
    const look = { plain: true, wide: wide(), nursery: !!light }, year = root.LRFCardYear.make(env, r.b, x, null, look);
    const pic = h('div', { dataset: { hook: 'gc-bed' } }), facts = h('div.np-bed-facts'), when = h('div.np-bed-days'), likelyDays = h('div'), band = h('div.np-bed-money'), bubble = h('span.gc-bubble', { hidden: true, role: 'status' });
    const total = now && now.total, bedTotal = total && total.startsWith('$') ? `Bed total ${total}` : '';
    let drawn = null;
    /** y: what is shown, the planting itself or what a pull or a sentence would make of it; places: its drip lines where a sentence has moved them. */
    const paint = (y, places) => {
      const T = withOffer(linesOf(x, y, card && card.date, places), x, y, card);
      if (y !== drawn || places) clear(pic).append(picture(y, [y, ...all.slice(1)], T, kit));
      drawn = places ? null : y;
      const ripe = light && Light.of(y);
      for (const [box, kids] of [[likelyDays, ripe && Light.row(ripe, y, year, () => kit.toggle('light'))], [facts, lies(x, y, T, card, kit)], [when, kit.whenCells(x, y, true)], [band, money(x, y, C, bedTotal, year.head, kit)]]) {
        clear(box);
        UI.add(box, kids);
      }
    };
    const live = kit.liveOn(x, year, { paint }, bubble);
    paint(x);
    const name = several ? h('h2', card.name) : h('button.gc-name', { type: 'button', 'aria-haspopup': 'menu', disabled: K.readOnly(), dataset: { hook: 'gc-name' }, title: 'Change the variety', onclick: ev => kit.varieties(p, ev.currentTarget) }, kit.nameWords(r.c.vname || r.c.name));
    const where = card ? card.sub : `${r.c.vname ? `${K.shortName(r.c)}, ` : ''}${App.bedLabel(r.b).replace(' · ', ' ')}`;
    const settle = root.LRFCardScout.make({ C, H, live, keep: kit.env.keep, keepPlaces: kit.env.keepPlaces, plain: true }, x), pick = kit.pickKey(x), may = !K.readOnly();
    const between = K.cell('Between rows', K.inch(r.rowSp), { type: { value: r.rowSp, set: v => kit.typedLie(x, 'rowSp', v, r.rowSp, 'Change row spacing') }, key: 'rowSp' });
    if (pick) pick.className = 'np-key';
    return [h('header.gc-head', several ? null : root.LRFThumbs.el({ varietyId: p.varietyId, cropId: p.cropId, color: e.cropColor(r.c), label: K.niceName(r), size: 48 }), h('div.gc-title', name, h('p', { dataset: { hook: 'gc-where' } }, where)), H.dots(() => kit.menu(x)), H.cross()),
      root.LRFPestSay.onBed(r.b), kit.failedPart(p), bubble, pic, facts, year.box, light ? likelyDays : null, when, root.LRFCropFeedView.planting(p), band, kit.extra(x), kit.jobs(x, [between]), settle,
      may || pick ? h('div.np-card-keys', pick, may ? Parts.key('Move to another bed', () => acts.move(p.id), { look: 'go' }) : null) : null];
  }
  /** Whether the card of a planting is this one: it stands in the ground, and the Map is on screen. */
  const takes = r => root.LRFMapPage.showing() && K.eng().isSoilBed(r.b) && !K.eng().isPool(r.b) && !K.eng().isRack(r.b);

  root.LRFMapBed = { face, takes };
})(window);
