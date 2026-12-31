/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The farm walk by voice (#1217): Scout asks what the page on screen asks, and an answer presses that page's own keys. So a walk said and a
 * walk pressed leave one record, saved in one way, and either can go on where the other stopped. What she asks and which words count is in
 * js/walktalk.js; the bar, her voice and the microphone are the day's jobs' own (js/scoutguide.js, host). Nothing here writes to the plan.
 *
 * js/walkview.js tells of every page as it is drawn (page), of a page that changed by itself (moved), of a save that was refused (failed) and
 * of the walk's end (left). A page's step below is
 *   { facts(p)          what the page's question needs, beside the house's crops, beds and problems
 *     ahead(p)          answers from what was said earlier: true where it did
 *     answer(p, r, q)   presses what was said, says it back, and goes on }
 */
(root => {
  'use strict';
  const Walk = root.LRFWalkView, T = root.LRFWalkTalk, Finds = root.LRFWalkFinds, K = root.LRFWalkLog, App = root.LRFApp;
  const Guide = () => root.LRFScoutGuide, Bar = () => root.LRFRiverBar;
  const { kit } = Walk, { SAID } = T;
  const MISSES = 3, QUIET = 8;       // times she asks again what she didn't get; turns of nothing said, a quarter of a minute each, before she waits
  const PATIENCE = 15000;            // a grower looks at the plant first
  const FAR_MM = 3;                  // two stems of one crop seldom differ by more: said once more before it is taken
  const WATER = ['leak', 'drySpot', 'puddle'];

  let at = null;                     // the page on screen, kept while she is off as well: the press on her starts there
  let on = null;                     // the walk by voice, while it is on

  // ── the page's own keys ──
  const find = (sel, p = at) => p.el.querySelector(sel);
  const all = (sel, p = at) => [...p.el.querySelectorAll(sel)];
  const does = (name, p = at) => find(`[data-does="${name}"]`, p);
  const wordKey = v => find(`[data-word="${CSS.escape(String(v))}"]`);
  /** The key that goes on. Photos go to Scout only on a press of its own key, never on a word: said, they are kept. */
  const green = () => find('[data-does="photos-keep"]:not([hidden])') || does('next');
  const textOf = sel => find(sel)?.textContent.trim() || '';
  const said = { ask: () => textOf('.np-walk-words > p:first-child'), word: () => textOf('.np-walk-words h1'), line: () => textOf('.np-walk-words h1 + p') };
  const press = el => el && at.walk.press(el);
  const isOn = el => el.getAttribute('aria-pressed') === 'true';
  const set = (el, want = true) => el && isOn(el) !== want && press(el);

  // ── saying and hearing ──
  /** What answers the grower goes first in her next breath, and stands on the bar until then. */
  function tell(part) {
    on.told.push(part);
    on.note = (part.own ?? part).replace(/\.$/, '');
  }
  function say(parts, then) {
    const whole = [...on.told, ...parts].filter(Boolean);
    on.told = [];
    on.ctl.say(whole, on.note, then || (() => (on.deaf ? on.ctl.wait() : on.ctl.listen())));
  }
  function cantHear() {
    on.told.push(SAID.deaf);
    on.note = 'Can’t hear you here';
  }
  const wait = part => say([part], () => on.ctl.wait());
  const factsOf = p => ({ page: p.kind === 'page' ? p.name : p.kind, before: Boolean(on.turns.length || on.prev), ...house(p), ...(STEPS[p.kind === 'page' ? p.name : p.kind]?.facts?.(p) || {}) });
  function ask(q = factsOf(at)) {
    on.q = q;
    on.first = false;
    say(T.asks(q));
  }
  function again(...first) {
    if (on.q.change) on.q = { ...on.q, change: false };
    say([...first, ...T.asksAgain(on.q)]);
  }
  function miss() {
    on.note = 'Didn’t catch that';
    if (++on.misses < MISSES) return again(SAID.miss);
    on.misses = 0;
    wait(SAID.wait);
  }

  /** The house's crops, its beds with what stands in them, and what can be wrong there. The same for every page of it. */
  function house({ ctx }) {
    if (!ctx) return {};
    const crops = ctx.house.crops.map(c => c.key);
    return {
      crops, inside: crops.length > 0,
      beds: (ctx.engine.plan.beds || []).filter(b => b.gardenId === ctx.house.id && b.active !== false)
        .map(b => ({ id: b.id, label: String(b.bed || b.id), crops: ctx.house.crops.filter(c => c.occupants.some(o => o.bedId === b.id)).map(c => c.key) })),
      ids: [...(crops.length ? kit.findEntries(ctx).map(x => x.code) : []), ...WATER]
    };
  }
  const labelsOf = (ids, q) => q.beds.filter(b => ids.includes(b.id)).map(b => b.label);

  // ── from page to page ──
  /** Pages whose key leads on through the house: the last of them ends it, and is pressed only after the house was said back. */
  const LEADS_ON = ['look', 'signs', 'stem', 'leaks', 'mid', 'soil', 'open', 'new', 'lowered', 'lowrows', 'done', 'worked', 'set', 'move', 'ways', 'also'];
  /** Presses the key that keeps the answer. key() finds it when it is pressed, for a page can draw it anew. */
  function go(key = green) {
    const el = key();
    if (!el || el.disabled) return again(SAID.needs);
    if (at.whole && LEADS_ON.includes(at.name) && on.cur?.id === at.last && !on.reviewed) {
      on.finish = key;
      on.skim = new Set();
      return ask({ page: 'review', ...house(at), before: true, sum: sumOf(at.ctx) });
    }
    on.prev = { id: at.id, name: at.name, q: on.q, main: at.main };
    press(el);
  }

  /** The house as it was answered, in a few sentences: how the crops look, the stems, what was found, and the move. */
  function sumOf(ctx) {
    const { walk, house: { name, crops } } = ctx, out = [`${name}.`];
    for (const crop of crops) {
      const { look, signs } = kit.lookFromWalk(walk, crop.occupants), mm = crop.key === 'tomato' ? kit.stemFromWalk(walk, crop.occupants) : null;
      if (look == null) continue;
      out.push(T.lookOf(crop.key, look).slice(0, -1) + (signs.length ? `, with ${T.list(signs.map(id => T.SIGN_WORD[id]))}` : '') + (mm == null ? '.' : `, and the stem is ${T.sizeWord(mm)}.`));
    }
    const rows = [...Object.values(walk?.problems || {}).filter(row => row?.code).map(row => [row.code === 'unknown' ? 'something unnamed' : kit.findName(ctx, row.code), row.places || [row]]),
      ...Object.values(walk?.leaks || {}).filter(row => row?.result === 'found').map(row => ['a leak', [row]])];
    if (rows.length) out.push(`You found ${T.list(rows.map(([what, places]) => T.low(what) + (kit.whereOf(ctx, places) ? ' in ' + kit.whereOf(ctx, places) : '')))}.`);
    const way = kit.chosenWay(ctx);
    if (way) out.push(`The move is ${T.low(way.label)}.`);
    return out.join(' ');
  }

  /** The next thing to do on the page that has come: what was said ahead, or its question. */
  function turn() {
    if (!on || !at) return;
    on.ctl.hears(!on.deaf);
    if (on.ctl.paused()) return;
    const step = STEPS[at.kind === 'page' ? at.name : at.kind];
    if (!step) {                     // cards, and what stands outside: pressed, not asked
      on.q = null;
      return wait(SAID.hands);
    }
    const then = on.then?.id === at.id ? on.then : null;
    on.then = null;
    on.q = then?.q || factsOf(at);
    if (at.main) on.cur.q = on.q;
    if (then) return step.answer(at, then.r, then.q);
    if (on.skim.has(at.id) && at.ctx && at.main) {   // answered before the one that was put right
      on.skim.delete(at.id);
      on.cur.told = true;
      return at.ctx.advanceFrom(at.id);
    }
    if (step.ahead?.(at)) return;
    ask();
  }
  /** Soon, and once: one press can draw several pages on its way. */
  function later() {
    clearTimeout(on.due);
    on.due = setTimeout(turn, 0);
  }

  /** The pages answered, each with the place in the walk to come back to. */
  function follow(p) {
    if (p.kind !== 'page') return;
    if (p.way < 0 && !on.then) Object.assign(on, { find: null, leak: null });   // the grower went back to look, and is not led forward again
    const mark = p.walk.mark();
    const here = { id: p.id, name: p.name, house: p.house, mark, q: null, find: null, down: p.ctx ? countDown(p.ctx) : 0 };
    if (on.cur && on.cur.house !== p.house) leftOver();
    if (on.cur?.house !== p.house) Object.assign(on, { cur: p.main ? here : { ...here, id: '' }, turns: [], prev: null, reviewed: false, summed: false, first: true, looks: {}, signs: {}, skim: new Set(), touched: '', lastPut: {} });
    else if (!p.main) return;
    else if (mark.made > on.cur.mark.made || (p.way > 0 && p.id !== on.cur.id)) {
      if (on.cur.id) on.turns.push(on.cur);
      on.cur = here;
    } else if (p.id !== on.cur.id) {  // Back
      while (on.turns.length && on.turns.pop().id !== p.id);
      on.cur = here;
      Object.assign(on, { prev: null, reviewed: false, summed: false });
    }
  }

  // ── putting right ──
  /** The answer before this page. A page that only told something, or was passed over, kept none: taking that back would take back nothing. */
  const lastAsked = () => on.turns.findLast(x => !x.told);
  function rewindTo(turn, then) {
    on.turns.length = Math.max(0, on.turns.indexOf(turn));
    on.cur = turn;
    Object.assign(on, { find: null, leak: null, prev: null, skim: new Set(), reviewed: false, summed: false, touched: '', then });
    if (at.walk.rewind(turn.mark)) return true;
    on.then = null;
    say([SAID.unsaved]);
    return false;
  }
  function scratch() {
    if (at.kind !== 'page') return again(SAID.nothing);
    if (at.hands?.measured()) {
      at.hands.back();
      tell(SAID.scratch);
      return turn();
    }
    if (at.main && !lastAsked()) return again(SAID.nothing);
    tell(SAID.scratch);
    rewindTo(at.main ? lastAsked() : on.cur);
  }
  function back() {
    if (at.hands?.measured()) return scratch();
    const key = does('back');
    if (!key) return again();
    tell(SAID.back);
    Object.assign(on, { find: null, prev: null, skim: new Set(), reviewed: false, summed: false, touched: '' });
    press(key);
  }
  /** "No, lush": the answer before this one, given again, or else the last crop's word. False where the words are none to either. */
  const putRight = (text, sure) => keptAgain(text, sure) || findAgain(text) || lastAgain(text, sure) || cropAgain(text);
  /** What the grower's words are to another page of this house than the one that is open. */
  const hearAs = (page, text) => T.hear({ ...on.q, ...house(at), page, between: '', before: false }, text);
  const kindIn = text => [hearAs('lkind', text)].find(r => r?.do === 'answer')?.v;
  const placeIn = (text, page) => [hearAs(page, text)].find(r => r?.do === 'place' && r.only);
  /** The place something is moved to. One said with "also" is another place, and moves nothing. */
  const placeToMove = (text, page) => [placeIn(text, page)].find(r => r && !r.adds);
  /** "The leak is a fitting" is said of the one that is down. "A leaking emitter" is another. */
  const isThatLeak = text => /\b(?:the|that|this) leak(?:['’]?s| is| was| looks| (?:in|at|on|by) .{1,40}? (?:is|was))\b/i.test(text);
  /** What was said and waits for its page is not on record yet: put right, it is changed where it waits. on.kept is the one said last on this page. */
  function keptAgain(text, sure) {
    if (!at.ctx || !on.finds.length) return false;
    const r = hearAs('new', text), kept = on.finds.includes(on.kept) ? on.kept : null;
    let it = kept, where = {};
    if (r?.do === 'find' && r.codes.length === 1 && !(r.more || (r.adds && !sure))) {
      const [code] = r.codes, same = on.finds.findLast(x => x.code === code);
      if (!same && (!kept || (Object.keys(r.where).length && !sure))) return false;
      it = same || Object.assign(kept, waiting(at, code, kept.where, kept.home), { instead: null, rest: false });
      where = r.where;
    } else {
      const place = !r && kept && placeIn(text, kept.code === 'leak' ? 'lwhere' : 'where');
      if (!place) return false;
      if (place.adds) on.finds.push(it = { ...kept, where: { ...kept.where, spots: undefined, kind: undefined }, instead: null });
      where = place.where;
    }
    Object.assign(it.where, where);
    if (it.code === 'leak') it.where.kind = kindIn(text) || it.where.kind;
    on.kept = it;
    again(SAID.later);
    return true;
  }
  /** Where a problem, or a leak, is down today: [{ bedId, spot, much, kind, key, rec }], whether it was said or pressed. */
  const placesDown = (ctx, code) => (code === 'leak'
    ? Object.entries(ctx.walk?.leaks || {}).filter(([, row]) => row?.result === 'found').map(([key, row]) => ({ ...row, key }))
    : Object.values(ctx.walk?.problems || {}).filter(row => row?.code === code).flatMap(row => K.placesOf(row).map(x => ({ ...x, much: row.severity }))));
  const countDown = ctx => ['leak', ...new Set(Object.values(ctx.walk?.problems || {}).map(row => row?.code).filter(Boolean))].reduce((n, code) => n + placesDown(ctx, code).length, 0);
  /**
   * The place a problem that is down gets put right from: the last one said, or the only one there is. With several, and none of them said, nobody
   * can tell which was meant: then `wrong` is null and they all stand. rest: whether others stand beside it, which the grower is told.
   */
  function placeToChange(ctx, code) {
    const down = placesDown(ctx, code), last = on.lastPut[code];
    const isAt = where => where.beds && where.spots && where.beds.every(id => where.spots.every(spot => down.some(x => x.bedId === id && x.spot === spot)));
    if (last && isAt(last)) return { wrong: last, rest: down.length > last.beds.length * last.spots.length };
    const [only] = down;
    return down.length === 1 && only.bedId && only.spot ? { wrong: { beds: [only.bedId], spots: [only.spot], much: only.much, kind: only.kind }, rest: false } : { wrong: null, rest: down.length > 0 };
  }
  /** "No, the aphids are in bed 4", of a problem that is down: what was put down since stands, and this one's place is changed on its own page. */
  function findAgain(text) {
    if (!at.ctx) return false;
    const r = T.hear({ ...on.q, ...house(at), page: 'new', before: false }, text);
    if (r?.do !== 'find' || r.adds || r.codes.length > 1) return false;
    const [code] = r.codes, kind = code === 'leak' ? kindIn(text) : undefined, placed = r.where.beds || r.where.spots;
    if (!placed && !(kind && isThatLeak(text))) return false;
    const last = lastAsked(), midway = !at.main && (on.find || on.leak);
    if (!at.main && !midway) return false;
    if (midway ? (on.find?.code || 'leak') === code : (last?.find?.code || (last?.leak && 'leak')) === code) return false;   // the one just put down is taken back and given again
    if (code === 'leak' && on.q.page === 'leaks') return false;
    if (!placesDown(at.ctx, code).length) return false;
    const { wrong, rest } = placeToChange(at.ctx, code);
    if (!placed && !wrong) {                       // "the leak is a fitting", with two of them down
      again(SAID.miss);
      return true;
    }
    const change = { ...r, where: { ...wrong, ...r.where, kind: kind || wrong?.kind }, instead: wrong, rest };
    if (midway) {
      on.finds.push(on.kept = { ...waiting(at, code, change.where, homeOf(at)), instead: wrong, rest });
      again(SAID.later);
      return true;
    }
    putDown(change);
    return true;
  }
  /** What was found is put down on the problems' page: now where that page is open or behind, and else when the walk comes to it. */
  function putDown(r) {
    if (at.name === 'new' || isBehind('new')) {
      skimFrom('new');
      return found(at, r);
    }
    on.skim.delete('new');
    on.finds.push(...r.codes.map(code => ({ ...waiting(at, code, { ...r.where }, 'new'), instead: r.instead, rest: r.rest })));
    on.kept = on.finds.at(-1);
    on.q = factsOf(at);
    again(SAID.later);
  }
  function cropAgain(text) {
    const last = on.turns.findLast(x => x.name === 'look');
    const r = last?.q && T.hear({ ...last.q, before: false }, text);
    const looks = Object.entries(r?.v?.looks || {});
    return looks.length === 1 && lookAgain(...looks[0]);
  }
  function lastAgain(text, sure) {
    if (at.hands?.measured()) {
      const r = T.hear({ ...on.q, before: false }, text);
      if (r?.do !== 'answer' || typeof r.v !== 'number') return false;
      at.hands.back();
      STEPS.stem.answer(at, r, on.q);
      return true;
    }
    if (on.prev && !on.prev.main && !at.main) {
      const r = T.hear({ ...on.prev.q, before: false }, text);
      if (!fits(r, on.prev.q?.page) || (r.adds && !sure) || (r.do === 'place' && !r.only)) return false;
      on.then = { id: on.prev.id, q: on.prev.q, r };
      if (on.find && r.where) Object.assign(on.find.where, r.where);
      press(does('back'));
      return true;
    }
    const last = at.main ? lastAsked() : on.cur;
    if (!last?.q) return false;
    const q = { ...last.q, before: false };
    let r = T.hear(q, text);
    // another problem beside the one that is down already is put down after it, and never in its place
    const other = T.hear({ ...q, page: 'new' }, text);
    if (other?.do === 'which' || (other?.do === 'find' && isBeside(other, last, sure))) return false;
    if (oneMore(text)) return true;
    const down = last.find || last.leak;
    if (last.leak && q.page === 'new') {     // a leak put down with the problems
      const place = placeToMove(text, 'lwhere'), kind = T.hear({ ...q, page: 'lkind' }, text);
      const where = r?.do === 'find' ? r.where : place?.do === 'place' ? place.where : {};
      if (Object.keys(where).length || kind?.do === 'answer') r = { do: 'find', codes: ['leak'], where: { ...last.leak.where, ...where, kind: kind?.v || last.leak.kind } };
    } else if (last.find && !fits(r, q.page)) {     // "no, bed 3", of a problem already put down: the rest of it stands
      const place = placeToMove(text, 'where');
      r = place?.do === 'place' ? { do: 'find', codes: [last.find.code], where: { ...last.find.where, ...place.where } } : null;
    } else if (last.leak) {
      const place = placeToMove(text, 'lwhere'), kind = T.hear({ ...q, page: 'lkind' }, text);
      if (!fits(r, q.page) && (place?.do === 'place' || kind?.do === 'answer')) r = { do: 'answer', v: 'found', where: { ...last.leak.where, ...place?.where }, kind: kind?.v || last.leak.kind };
      else if (r?.v === 'found') r = { ...r, where: { ...last.leak.where, ...r.where }, kind: r.kind || last.leak.kind };
    } else if (last.find && r?.do === 'find') r = { ...r, where: { ...last.find.where, ...r.where } };
    if (!fits(r, q.page)) return false;
    if (r.do === 'find' && r.codes[0] === (last.find?.code || 'leak')) r = { ...r, instead: down?.instead, rest: down?.rest };   // moved once already: the place before that is wrong still
    rewindTo(last, { id: last.id, q: last.q, r });
    return true;
  }
  /** "Also in bed 4": the last one put down once more, in another place, and not the same moved. */
  function oneMore(text) {
    const last = at.main && at.ctx && lastAsked(), down = last?.find || last?.leak;
    const also = down && !hearAs('new', text) && placeIn(text, last.leak ? 'lwhere' : 'where');
    if (!also?.adds || !(also.where.beds || also.where.spots)) return false;
    putDown({ do: 'find', codes: [last.find?.code || 'leak'], where: { beds: down.where.beds, much: down.where.much, ...also.where }, adds: true });
    return true;
  }
  /** A problem named after one was put down stands beside it. In its place come the same one with its place put right, a bare name ("no, aphids"), and what the grower "meant". */
  function isBeside(r, { leak, find: down, down: before }, sure) {
    if (!leak && !down) return (r.more || !sure) && countDown(at.ctx) > before && (Boolean(r.adds) || Object.keys(r.where).length > 0);   // put down by pressing
    const same = r.codes.every(x => x === (leak ? 'leak' : down.code));
    if (leak && !same) return true;
    return Boolean(r.more) || !sure && (Boolean(r.adds) || (!same && Object.keys(r.where).length > 0));
  }
  /** Only what that page itself takes: a problem said there is kept for later, and is no answer to put in place of the one it had. */
  const fits = (r, page) => r && ['answer', 'find', 'place'].includes(r.do) && !(r.do === 'find' && T.EARLY.includes(page));
  /** Whether a page of this house stands before the one that is open. */
  function isBehind(id) {
    const ids = at.ctx.pages().map(p => p.id);
    return ids.includes(id) && ids.indexOf(id) < ids.indexOf(at.id);
  }
  /**
   * Back to one page that was answered: the ones between it and here keep their answers and are passed over, but for those in `asked`. The week's
   * move is asked again as well: it follows from the answers, and can be another one now.
   */
  function skimFrom(id, asked = []) {
    const pages = at.ctx.pages(), from = pages.findIndex(p => p.id === id), here = pages.findIndex(p => p.id === at.id);
    on.skim = new Set(from < 0 ? [] : pages.slice(from + 1, Math.max(from + 1, here)).filter(p => !asked.includes(p.id) && !['move', 'ways'].includes(p.name)).map(p => p.id));
    on.reviewed = on.summed = false;
  }
  /** A crop looked at earlier gets another word. Only that page is answered again: the answers since stand, and are passed over. */
  function lookAgain(crop, look) {
    const id = 'look:' + crop;
    if (!at.walk.reached(id)) return false;
    skimFrom(id, ['signs:' + crop, 'stem:' + crop]);
    on.then = { id, q: { ...house(at), page: 'look', crop }, r: { do: 'answer', v: { looks: { [crop]: look }, signs: [] } } };
    at.walk.returnTo(id);
    return true;
  }

  /**
   * "Next" keeps what the grower pressed, and never the answer a page is drawn with: that was seen by nobody who is only listening. The pages
   * that ask for nothing are left by it.
   */
  const answered = q => (on.touched === at.id && q.page !== 'stem') || ['also', 'photos'].includes(q.page) || (['move', 'ways'].includes(q.page) && !does('no-move') && !find('[data-way]'));
  document.addEventListener('click', e => {
    if (!on || !e.isTrusted || !at?.el?.contains(e.target)) return;
    if (e.target.closest('[data-does="back"]')) on.skim = new Set();
    if (e.target.closest('[data-word], [data-way], [data-row], [data-problem], [data-spot], [data-kind]')) on.touched = at.id;
  }, true);

  // ── what was said ──
  function heard(text, whole) {
    if (!on || !at) return;
    on.quiet = 0;
    const q = on.q;
    if (!q) return wait(SAID.hands);
    take(T.hear(q, text), text, whole);
  }
  function take(r, text, whole) {
    const { q } = on;
    if (!r) {                                        // "also in bed 4", of what was said last
      if ((q.page === 'new' && oneMore(text)) || (on.kept && placeIn(text, 'where')?.adds && keptAgain(text))) return;
      return miss();
    }
    if (r.do === 'find' && r.codes[0] === 'leak' && !r.fix && !r.adds && isThatLeak(text) && kindIn(text) && (on.finds.some(x => x.code === 'leak') || placesDown(at.ctx, 'leak').length) && putRight(text)) return;   // "the leak is a fitting", of the one that is down
    const word = {
      stop: () => finish(),
      wait: () => wait(SAID.time),
      unsure: () => wait(SAID.time),
      repeat: () => ask(q.change ? { ...q, change: false } : q),
      back,
      scratch,
      next: () => (q.page === 'review' || !green() || green().disabled || !at.main || !answered(q) ? again(SAID.needs) : go()),
      strange: () => {
        const photo = ['new', 'group', 'more'].includes(at.name) && does('photo');
        return photo ? press(photo) : miss();
      },
      what: () => again(r.say || (at.ctx ? T.tellProblem(kit.findName(at.ctx, r.code), kit.findSay(at.ctx, r.code)) : SAID.unknown)),
      fix: () => {
        if (putRight(r.text, r.sure)) return;
        const rest = r.mine ? null : T.hear({ ...q, before: false }, r.text);
        const mine = r.mine || (rest?.v === 'rows' ? null : rest);   // "no, they’re in bed 4" is no row lowered: its first words tell
        take(mine && { ...mine, fix: true }, text, whole);
      }
    }[r.do];
    if (word) return word();
    on.misses = 0;
    if (q.page === 'review' || q.page === 'also') {
      if (r.do === 'answer' && r.v === 'yes') {
        if (!whole) return again();                  // a yes from before she was through is to nothing the grower has heard
        on.reviewed = true;
        go(q.page === 'review' ? on.finish : green);
        on.reviewed = on.summed = false;             // one yes is for one house as it was said back: changed after, it is said again
        return;
      }
      if (r.do === 'answer' && r.v === 'no') {
        on.q = { ...q, change: true };
        return say([SAID.change]);
      }
      if (r.v?.looks) {
        const [[crop, look]] = Object.entries(r.v.looks);
        return lookAgain(crop, look) || miss();
      }
      if (r.do === 'find' || r.do === 'which') {
        if (r.do === 'find') skimFrom('new');
        return found(at, r);
      }
    }
    if (['find', 'which'].includes(r.do) && T.EARLY.includes(q.page)) {
      if (r.do === 'which') return isBehind('new') ? found(at, r) : ask({ ...q, between: r.of, where: r.where });
      return putDown({ ...r, where: { ...(q.between ? q.where : {}), ...r.where } });
    }
    const step = STEPS[q.page];
    if (!step) return miss();
    step.answer(at, r, q);
  }

  // ── each page ──
  /** A page of a few words: the word is pressed, said back, and the page left. */
  const oneWord = (page, facts) => ({ facts, answer: (p, r) => {
    press(wordKey(r.v));
    tell(T.word(page, r.v));
    go();
  } });
  const yesGoes = { answer: (p, r) => (r.v === 'yes' ? go() : finish()) };
  /** The problem that is being put down: one that was said, or one begun by pressing. */
  const finding = () => (on.find ||= { code: at.ctx.session.find?.code, where: {} });
  /** What was found is said back as soon as it is heard, and each part of it once: its name, how much, and where last. */
  function tellFind(p, place) {
    const find = finding(), { code, where } = find;
    const name = find.named ? '' : code === 'unknown' ? 'your photos' : kit.findName(p.ctx, code), much = find.sized === where.much ? '' : where.much;
    Object.assign(find, { named: true, sized: where.much });
    if (name || much || place) tell(T.foundWord(name, much, place));
  }
  const groupOf = (ctx, code) => (WATER.includes(code) ? 'water' : Finds.groupOf(code, Finds.catalogOf(ctx)));
  const problemKey = code => find(`[data-problem="${code}"]`);
  /** Where a problem named on this page is put down: among this walk's, or as the name of one that was photographed without one. */
  function homeOf(p) {
    const { item } = p.ctx.session.naming || {};
    return item ? `names:${item.walk}|${item.find}` : 'new';
  }
  const waiting = (p, code, where, home) => ({ code, where, home, name: T.low(kit.findName(p.ctx, code)) });
  /** The problems that were said and are not put down are named once, and let go: they belong to the house that is left. */
  function leftOver() {
    if (on.finds.length) tell(T.own(`I haven’t put down the ${T.list(on.finds.map(x => x.name))} yet.`));
    on.finds = [];
  }
  /** A problem was named: it is put down first, and the others said with it after it. */
  function found(p, r) {
    if (r.do === 'which') return ask({ ...on.q, between: r.of, where: r.where, adds: r.adds });
    const adds = r.adds || (on.q.between && on.q.adds), where = { ...(on.q.between ? on.q.where : {}), ...r.where }, home = homeOf(p), named = r.codes.map(code => ({ ...waiting(p, code, { ...where }, home), instead: r.instead, rest: r.rest }));
    const other = !r.fix && Object.keys(r.where).length > 0 && !r.codes.includes(on.find?.code);
    if (on.find && (adds || other)) {                         // seen beside the one that is being put down: that one first
      on.finds.push(...named);
      on.kept = named.at(-1);
      on.q = factsOf(p);
      return again(SAID.later);
    }
    on.finds.unshift(...named);
    on.find = null;
    if (p.id === home) return turn();
    on.prev = null;
    if (p.walk.reached(home)) p.ctx.returnTo(home);
    else if ((home === 'new' && isBehind(home)) || p.name === 'guess') p.ctx.go(home);   // the walk was taken up after it, or the name is none of Scout's guesses
    else turn();
  }
  /** On the way to the page of a problem that was said: the next key to press, or nothing to press here. */
  function toFind(p, key) {
    const next = on.find ? -1 : on.finds.findIndex(x => x.home === homeOf(p));
    if (next >= 0) [on.find] = on.finds.splice(next, 1);
    if (!on.find) return false;
    const el = key(on.find.code);
    if (!el) {
      on.find = null;
      tell(SAID.unknown);
      return false;
    }
    if (on.find.code === 'leak' && el.dataset.problem) {
      const { where, instead, rest } = on.find;
      on.leak = { where, kind: where.kind, instead, rest };
      on.find = null;
    }
    press(el);
    return true;
  }
  const chosenOnly = { ahead: p => toFind(p, code => problemKey(code) || (p.name === 'group' && !green().disabled ? green() : null)), answer: found };

  const spotKey = (id, spot) => find(`button[data-bed="${CSS.escape(id)}"][data-spot="${spot}"]`);
  /** Beds and their parts pressed where they are not yet. `instead`: the place it was put down at before, which was wrong. */
  function markBeds(ids, spots, instead) {
    if (instead) for (const id of instead.beds) for (const spot of instead.spots) if (!ids.includes(id) || !spots.includes(spot)) set(spotKey(id, spot), false);
    for (const id of ids) for (const spot of spots) set(spotKey(id, spot));
  }

  /** A leak put right: its page saves it in place of the one that was wrong. One that a helper may not take out stands, and that is said. */
  function moveLeak(ctx, leak) {
    const { instead, rest } = leak, wrong = instead && placesDown(ctx, 'leak').findLast(x => instead.beds.includes(x.bedId) && instead.spots.includes(x.spot));
    const free = wrong && (!App.crew || App.crew.mine(wrong.rec));
    if (free) ctx.session.leakDraft.instead = wrong.key;
    leak.stands = rest || Boolean(wrong && !free);
  }

  const STEPS = {
    look: {
      facts: p => ({ crop: p.arg, first: on.first }),
      ahead(p) {
        const look = on.looks[p.arg];
        if (look === undefined) return false;
        delete on.looks[p.arg];
        press(wordKey(look));
        go();
        return true;
      },
      answer(p, r) {
        const { looks, signs = [] } = r.v, mine = looks[p.arg], order = p.ctx.house.crops.map(c => c.key), here = order.indexOf(p.arg);
        for (const [crop, look] of Object.entries(looks)) {
          if (crop === p.arg) continue;
          if (order.indexOf(crop) < here) return lookAgain(crop, look) || miss();
          on.looks[crop] = look;
        }
        if (Object.keys(looks).length > 1 || mine === undefined) for (const [crop, look] of Object.entries(looks)) tell(T.lookOf(crop, look));
        else tell(T.lookWord(mine));
        if (mine === undefined) return ask({ ...on.q, first: true });
        on.signs[p.arg] = signs.length ? signs : null;
        press(wordKey(mine));
        go();
      }
    },
    signs: {
      facts: p => ({ crop: p.arg, look: kit.lookFromWalk(p.ctx.walk, p.ctx.house.crops.find(c => c.key === p.arg).occupants).look }),
      ahead(p) {
        const signs = on.signs[p.arg];
        on.signs[p.arg] = null;
        if (!signs) return false;
        this.answer(p, { v: signs });
        return true;
      },
      answer(p, r) {
        for (const key of all('[data-word]')) set(key, r.v.includes(key.dataset.word));
        tell(T.signList(r.v));
        go();
      }
    },
    stem: {
      facts: p => ({ n: p.hands.measured() }),
      ahead(p) {
        if (p.hands.measured() < 3) return false;
        tell(T.middleWord(p.hands.middle()));
        p.hands.settled();
        go();
        return true;
      },
      answer(p, r) {
        if (r.v === 'skip') {
          tell(SAID.skip);
          return p.ctx.advanceFrom(p.id);
        }
        const last = p.hands.last();
        if (last && Math.abs(r.v - last) > FAR_MM && on.far !== r.v) {
          on.far = r.v;
          return say([SAID.far]);
        }
        on.far = 0;
        tell(T.stemWord(r.v));
        on.acting = true;
        p.hands.give(r.v);
        on.acting = false;
        turn();
      }
    },
    leaks: {
      facts: () => ({ why: said.ask() }),
      answer(p, r) {
        press(wordKey(r.v));
        tell(T.word('leaks', r.v));
        on.leak = r.v === 'found' ? { where: r.where || {}, kind: r.kind } : null;
        go();
      }
    },
    lwhere: {
      facts() {
        const rows = new Set(all('button[data-bed]').map(el => el.dataset.bed.split('|')[1])), q = house(at);
        return { beds: q.beds.filter(b => rows.has(b.id)), bed: Boolean(on.leak?.where.beds) };
      },
      ahead(p) {
        const where = (on.leak ||= { where: {} }).where, beds = factsOf(p).beds;
        moveLeak(p.ctx, on.leak);
        if (!beds.length) {
          on.leak = null;
          tell(SAID.noValve);
          if (p.walk.reached('new')) p.ctx.returnTo('new');
          else press(does('back'));
          return true;
        }
        if (where.beds?.length > 1) delete where.beds;       // a leak is in one bed: which of them is asked
        if (where.spots?.length > 1) delete where.spots;
        if (where.beds && !where.beds.some(id => beds.some(b => b.id === id))) {
          delete where.beds;
          tell(SAID.dryBed);
        }
        return Boolean(where.beds && where.spots) && this.put(p, where, factsOf(p));
      },
      answer(p, r, q) {
        const where = Object.assign((on.leak ||= { where: {} }).where, r.where);
        if (where.beds?.length > 1) delete where.beds;
        if (where.spots?.length > 1) delete where.spots;
        if (where.beds && where.spots) return this.put(p, where, q);
        if (!where.beds && !where.spots) return miss();
        ask(where.beds ? factsOf(p) : { ...q, bed: false });
      },
      put(p, { beds: [bed], spots: [spot] }, q) {
        const keys = all(`button[data-spot="${spot}"]`).filter(el => el.dataset.bed.split('|')[1] === bed);
        on.q = q;
        if (keys.length !== 1) wait(keys.length ? SAID.twice : SAID.noBed);
        else {
          set(keys[0]);
          on.cur.leak = { where: { beds: [bed], spots: [spot] }, instead: on.leak.instead, rest: on.leak.rest };
          tell(T.own(T.cap(T.placeWord(labelsOf([bed], q), [spot])) + '.'));
          go();
        }
        return true;
      }
    },
    lkind: {
      ahead(p) {
        if (!on.leak?.kind) return false;
        this.answer(p, { v: on.leak.kind });
        return true;
      },
      answer(p, r) {
        press(find(`[data-kind="${r.v}"]`));
        tell(T.word('lkind', r.v));
        const { bedId, spot } = p.ctx.session.leakDraft;             // where it was pressed, too
        on.cur.leak = { where: { beds: [bedId], spots: [spot] }, kind: r.v, instead: on.leak?.instead, rest: on.leak?.rest };
        if (on.leak?.stands) tell(SAID.stands);
        on.lastPut.leak = { ...on.cur.leak.where, kind: r.v };
        on.leak = null;
        go();
      }
    },
    mid: oneWord('mid', p => ({ crop: p.arg, asked: said.ask() })),
    soil: oneWord('soil', () => ({ where: said.ask() })),
    open: oneWord('open', () => ({ what: T.low(said.ask()) })),
    new: {
      facts: () => ({ more: said.word() === kit.ASK.new.more }),
      ahead: p => toFind(p, code => find(`[data-group="${groupOf(p.ctx, code)}"]`) || problemKey(code)),
      answer(p, r, q) {
        if (r.do !== 'answer') return found(p, r);
        if (r.v === 'yes') return say(T.asks({ page: 'group' }));
        tell(T.word('new', q.more ? 'all' : 'none'));
        go();
      }
    },
    group: chosenOnly,
    more: { answer: found, ahead(p) {
      if (!on.find) return false;
      const key = problemKey(on.find.code);
      set(key);
      go();
      return true;
    } },
    find: { answer: (p, r) => (r.do === 'answer' ? go() : found(p, r)), ahead: () => Boolean(on.find && (go(), true)) },
    photos: {
      answer() {
        const done = does('photos-done');
        if (done && !done.hidden) return press(done);
        if (!all('[data-taken="false"]').length) return go();
        wait(SAID.photo);
      }
    },
    unnamed: { answer: (p) => (p.arg === 'today' ? go() : miss()) },
    guess: {
      facts: () => ({ blight: Boolean(problemKey('lateBlight')) }),
      /** A name Scout guessed is taken here; any other is looked for in the walk's own lists. */
      answer(p, r) {
        const key = r.codes?.length === 1 && !r.fix ? problemKey(r.codes[0]) : null;
        if (r.do === 'answer') {
          tell(T.word('names', 'unknown'));
          return go(() => does('leave-unknown') || green());
        }
        if (!key) return found(p, r);
        press(key);
        go();
      }
    },
    names: {
      ahead: p => toFind(p, code => find(`[data-group="${groupOf(p.ctx, code)}"]`)),
      answer(p, r) {
        if (r.do !== 'answer') return found(p, r);
        tell(T.word('names', 'unknown'));
        go();
      }
    },
    much: {
      facts: () => ({ bed: Boolean(on.find?.where.beds) }),
      ahead(p) {
        const { where } = finding();
        if (!where.much) {
          tellFind(p);
          return false;
        }
        press(wordKey(where.much));
        go();
        return true;
      },
      answer(p, r) {
        if (r.do !== 'place') return found(p, r);
        Object.assign(finding().where, r.where);
        this.ahead(p);
      }
    },
    where: {
      facts: () => ({ bed: Boolean(on.find?.where.beds) }),
      ahead(p) {
        const { where } = finding();
        if (where.beds && where.spots) return this.put(p, where);
        tellFind(p);
        return false;
      },
      answer(p, r, q) {
        if (r.do !== 'place') return found(p, r);
        const { where } = finding(), had = where.beds;
        Object.assign(where, r.where);
        if (had && r.where.beds && r.adds) where.beds = [...new Set([...had, ...r.where.beds])];
        if (where.beds && where.spots) return this.put(p, where, q);
        if (!where.beds && !where.spots) return miss();
        ask({ ...factsOf(p) });
      },
      put(p, where) {
        const { code, instead, rest } = finding(), q = factsOf(p);
        markBeds(where.beds, where.spots, instead);
        if (where.sample) set(does('sample'));
        tellFind(p, T.placeWord(labelsOf(where.beds, q), where.spots));
        if (rest) tell(SAID.stands);
        on.cur.find = { code, where: { ...where }, instead, rest };
        on.lastPut[code] = { ...where };
        on.find = null;
        go();
        return true;
      }
    },
    lowered: {
      facts: p => ({ rows: rowsOf(p) }),
      ahead(p) {
        if (does('lower-not')) return false;
        if (!passedBack(p)) {                        // every row is done already: there is nothing to ask
          on.cur.told = true;
          go();
        }
        return true;
      },
      answer(p, r) {
        if (r.v === 'yes' || r.v === 'no') {
          tell(T.word('lowered', r.v));
          return r.v === 'yes' ? go() : go(() => does('lower-not'));
        }
        const some = does('lower-some');
        if (!some) return miss();
        on.rows = r.rows || null;
        press(some);
      }
    },
    lowrows: {
      facts: p => ({ rows: rowsOf(p) }),
      ahead(p) {
        const { rows } = on;
        on.rows = null;
        if (!rows) return false;
        this.answer(p, { v: 'rows', rows });
        return true;
      },
      answer(p, r) {
        if (r.v === 'none') return back();
        const named = rowsOf(p).filter(row => r.rows.includes(row.key));
        for (const row of named) set(find(`[data-row="${CSS.escape(row.key)}"]`));
        const beds = [...new Set(named.map(row => row.bed))];
        const parts = named.some(row => row.of !== named.filter(x => x.bed === row.bed).length);
        tell(T.own(T.cap(!parts ? T.placeWord(beds) : T.list(beds.map(bed => {
          const here = named.filter(row => row.bed === bed), of = rowsOf(p).filter(row => row.bed === bed).length;
          return T.placeWord([bed]) + (here.length === of ? '' : of === 2 ? (here[0].row === 1 ? ' left' : ' right') : ` row${here.length > 1 ? 's' : ''} ${T.list(here.map(row => String(row.row)))}`);
        }))) + '.'));
        go();
      }
    },
    done: {
      facts() {
        const jobs = all('[data-does="done-job"]');
        on.job = on.jobPage === at.el ? on.job : 0;
        on.jobPage = at.el;
        return { n: jobs.length, first: on.job === 0, job: jobs[on.job].querySelector('b').textContent };
      },
      answer(p, r) {
        const jobs = all('[data-does="done-job"]');
        tell(T.word('done', r.v));
        if (r.v === 'all' || r.v === 'none') {
          for (const job of jobs) set(job, r.v === 'all');
          return go();
        }
        set(jobs[on.job], r.v === 'yes');
        if (++on.job < jobs.length) return ask();
        go();
      }
    },
    worked: oneWord('worked', () => ({ way: said.ask().replace(/\. Did last.*$/, '') })),
    set: oneWord('set'),
    move: {
      facts: p => ({ kind: does('no-move') ? 'move' : 'none', way: said.word(), word: said.word(), how: said.line(), line: said.line(), ways: kit.waysOf(p.ctx) }),
      ahead: p => shows(p),
      answer(p, r, q) {
        const way = r.v?.way;
        if (q.kind === 'none') return go();
        if (way && q.ways.find(w => w.id === way)?.label !== said.word()) {
          on.way = way;
          return press(does('other-ways'));
        }
        if (r.v === 'other') return does('other-ways') ? press(does('other-ways')) : again(SAID.unknown);
        tell(T.word('move', r.v === 'no' ? 'no' : 'yes'));
        go(r.v === 'no' ? () => does('no-move') : green);
      }
    },
    ways: {
      facts: () => ({ ways: all('[data-way]').map(el => ({ id: el.dataset.way, label: el.querySelector('b').textContent })), line: said.line() }),
      ahead(p) {
        if (!all('[data-way]').length) return shows(p, true);
        const { way } = on;
        on.way = null;
        if (!way) return false;
        this.answer(p, { v: { way } });
        return true;
      },
      answer(p, r) {
        if (!all('[data-way]').length) return go();
        if (r.v === 'no') {
          on.then = { id: 'move', q: on.q, r };
          return press(does('back'));
        }
        press(find(`[data-way="${r.v.way}"]`));
        tell(T.word('move', 'yes'));
        go();
      }
    },
    also: {
      facts: () => ({ jobs: all('[data-does="week-job"]').map(el => el.querySelector('b').textContent) }),
      ahead(p) {
        if (p.whole && !on.summed) on.told.push(T.own(sumOf(p.ctx)));
        on.summed = true;
        on.skim = new Set();
        return false;
      },
      answer: (p, r) => (r.v === 'add' ? press(does('add-job')) : miss())
    },
    todo: {
      facts: () => ({ text: does('job').value.trim() }),
      answer(p, r, q) {
        const field = does('job'), write = text => {
          field.value = text;
          field.dispatchEvent(new Event('input'));
        };
        if (r.v === 'text') write(r.text);
        else if (r.v === 'no') write('');
        else return go();                            // yes, or nothing to add after all
        ask(factsOf(p));
      }
    },
    end: {
      facts: p => ({ house: p.ctx.house.name, next: p.ctx.nextHouse()?.name || '' }),
      ahead(p) {
        const q = factsOf(p);
        if (q.next) return false;
        for (const part of T.tells(q)) tell(part);
        finish('');
        return true;
      },
      ...yesGoes
    },
    walked: { facts: () => ({ who: said.ask() }), ...yesGoes },
    lab: {
      facts: p => (does('figures') ? { kind: 'tissue', what: said.ask().replace(/\. What.*$/, '') } : { kind: 'disease', what: `Now the sample from ${p.ctx.house.name}` }),
      answer(p, r, q) {
        if (q.kind === 'tissue') {
          press(wordKey(r.v));
          tell(T.word('lab', r.v));
          return go();
        }
        if (r.do === 'which') return ask({ ...q, between: r.of, where: r.where });
        if (r.v === 'none') {
          if (!does('lab-clear')) return miss();
          press(does('lab-clear'));
          tell(T.word('lab', 'none'));
          return go();
        }
        const [code] = r.codes, key = problemKey(code);
        if (!key && !does('lab-other')) return miss();
        if (!key) {
          on.named = code;
          return press(does('lab-other'));
        }
        named(p, code, key);
      }
    },
    labname: {
      ahead(p) {
        const code = on.named, key = code && problemKey(code);
        on.named = null;
        if (key) named(p, code, key);
        else if (code) tell(SAID.unknown);
        return Boolean(key);
      },
      answer(p, r) {
        if (r.do === 'which') return ask({ ...on.q, between: r.of, where: r.where });
        const key = problemKey(r.codes[0]);
        if (key) named(p, r.codes[0], key);
        else again(SAID.unknown);
      }
    },
    labfig: {
      answer(p, r) {
        if (r.v !== 'none') {
          all('input').forEach((input, i) => {
            input.value = String(r.v[i]);
            input.dispatchEvent(new Event('input'));
          });
          tell(T.own(`${r.v[0]}, in a range from ${r.v[1]} to ${r.v[2]}.`));
        }
        go();
      }
    },
    labother: {
      answer(p, r) {
        if (r.do === 'which') return ask({ ...on.q, between: r.of, where: r.where });
        if (r.v === 'none') {
          tell(T.word('labother', 'none'));
          return go();
        }
        const key = problemKey(r.codes[0]);
        if (key) named(p, r.codes[0], key);
        else again(SAID.unknown);
      }
    },
    houses: {
      facts: () => ({ houses: all('section[data-garden]').map(el => ({ id: el.dataset.garden, name: el.querySelector('h2').textContent })) }),
      answer: (p, r) => press(find(`section[data-garden="${CSS.escape(r.v)}"] [data-does="walk"]`))
    },
    out: {
      facts: p => ({ what: p.words, other: p.other }),
      answer: (p, r) => (r.v === 'yes' ? press(does('other-house')) : wait(SAID.own))
    }
  };
  function named(p, code, key) {
    set(key);
    tell(T.own(`${T.cap(kit.findName(p.ctx, code))}.`));
    go();
  }
  /** A page with nothing to answer. On the way back it is passed over: going on from it would only lead to where the grower came from. */
  function passedBack(p) {
    const key = p.way < 0 && does('back');
    if (key) press(key);
    return Boolean(key);
  }
  /** What such a page shows is said, and the walk goes on. */
  function shows(p, always) {
    const q = factsOf(p);
    if (!always && q.kind === 'move') return false;
    if (passedBack(p)) return true;
    on.cur.told = true;
    on.q = q;
    say(T.tells(q), ok => (ok ? go() : on.ctl.wait()));
    return true;
  }
  const rowsOf = p => root.LRFWalkJobs.lowering(p.ctx.engine, p.ctx.book, p.ctx.house.id, p.ctx.day, !p.ctx.standalone).rows
    .map(row => ({ key: row.key, bed: String(p.ctx.engine.bedOf(row.bedId)?.bed || row.bedId), row: row.row, of: row.of }));

  // ── on and off ──
  const guest = {
    label: 'Scout walks the farm with you',
    patience: PATIENCE,
    share: () => at?.share || 0,
    ready() {
      if (on.deaf) cantHear();
      turn();
      Bar().record(T.stock().map(text => root.LRFScoutDay.formatSpeech(Guide().aloud(text))));
    },
    heard,
    silent() {
      if (++on.quiet < QUIET) return on.ctl.listen();
      on.quiet = 0;
      wait(SAID.wait);
    },
    deaf() {
      if (on.deaf) return;
      on.deaf = true;
      cantHear();
      say([]);
    },
    again: () => turn(),
    ended: () => off()
  };
  async function start() {
    root.LRFScoutDay.prepare();
    const mine = on = { ctl: null, told: [], note: '', turns: [], cur: null, prev: null, then: null, skim: new Set(), finds: [], kept: null, lastPut: {}, find: null, leak: null, rows: null, way: null, looks: {}, signs: {}, q: null, misses: 0, quiet: 0, first: true };
    lit();
    follow(at);
    const ears = await Bar().hearing().catch(() => 'no');
    if (on !== mine) return;
    on.deaf = ears === 'no';
    on.ctl = Guide().host(guest, ears);
    if (!on.ctl) {                   // she is going through the day's jobs: her own card says what can be done
      off();
      return Bar().open();
    }
    document.body.classList.add('walk-voice');
    bar = new ResizeObserver(([x]) => document.body.style.setProperty('--walk-voice', x.target.offsetHeight + 'px'));
    bar.observe(document.getElementById('pguide'));
    stay();
  }
  /** Her last word, and the bar is put away. A problem said and not reached yet is not lost in silence. */
  function finish(last = SAID.stop) {
    leftOver();
    const { ctl } = on;
    say([last], () => ctl.close());
  }
  /** What is left behind once the bar is gone. */
  function off() {
    if (!on) return;
    clearTimeout(on.due);
    on = null;
    letGo();
    bar?.disconnect();
    bar = null;
    document.body.classList.remove('walk-voice');
    lit();
  }
  /** Her mark on the page is lit while she walks along. */
  function lit() {
    const crest = at?.el && find('.np-walk-crest');
    if (!crest || !crest.hasAttribute('aria-pressed')) return;
    crest.setAttribute('aria-pressed', String(Boolean(on)));
    crest.setAttribute('aria-label', on ? 'Stop Scout' : 'Walk with Scout');
  }
  // A phone that locks itself can't listen, and the walk is made with nothing pressed for minutes on end.
  let lock = null, bar = null;
  async function stay() {
    lock = await root.navigator.wakeLock?.request('screen').catch(() => null) || null;
    if (!on) letGo();
  }
  function letGo() {
    lock?.release().catch(() => {});
    lock = null;
  }
  document.addEventListener('visibilitychange', () => on && !document.hidden && stay());
  root.addEventListener('online', async () => {
    if (on?.deaf && (await Bar().hearing().catch(() => 'no')) === 'ready' && on) on.deaf = false;
  });

  root.LRFWalkVoice = {
    on: () => Boolean(on),
    /** The press on her mark: she starts at the page that is open, or stops. False where she can neither speak nor stand on this page. */
    press() {
      if (on) {
        if (on.ctl) on.ctl.close();
        else off();
        return true;
      }
      if (at?.kind !== 'page' || !Bar().speaks()) return false;
      start();
      return true;
    },
    page(p) {
      if (on && (p.id !== at?.id || p.house !== at.house)) Object.assign(on, { touched: '', kept: null });
      at = p;
      if (!on) return;
      follow(p);
      if (on.ctl) later();
    },
    moved: () => on?.ctl && !on.acting && later(),
    failed: () => on?.ctl && !on.ctl.paused() && say([SAID.unsaved]),
    left() {
      at = null;
      if (on?.ctl) on.ctl.close();
      else off();
    },
    PAGES: Object.keys(STEPS)
  };
})(window);
