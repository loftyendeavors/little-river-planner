/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout: one card for questions, open-bed context, folded history, voice and reviewed actions.
   A draft belongs to one plan revision and one day. Only an explicit press on the reviewed
   change can call a planner edit. */
(function (root) {
  'use strict';
  const A = root.LRFApp;
  const E = root.LRFEngine;
  const F = root.LRFFind;
  const UI = root.LRFUI;
  const actions = root.LRFRiverActions;
  const h = UI.h;

  const get = id => document.getElementById('p' + id);
  const box = get('input');
  const body = get('body');
  const bar = get('ocket');
  const card = get('card');
  const headDate = get('date');
  const crest = get('crest');
  const subjEl = get('subj');
  const subjColor = get('subjColor');
  const subjName = get('subjName');
  const subjClear = get('subjClear');
  const scrollEl = get('scroll');
  const histEl = get('hist');
  const pillsEl = get('pills');
  const suggestEl = get('suggest');

  const topics = {
    tasks: 'sow',
    harvest: 'sow',
    stock: 'seeds',
    forecast: 'harvest',
    orders: 'orders',
    map: 'map',
    nursery: 'trays',
    crops: 'assume',
    water: 'water',
    climate: 'climate',
  };
  const examples = [
    ['What needs me?', 'What needs me?'],
    ['House crop plan', 'Crop plan'],
    ['Crop fit', 'Crop fit'],
    ['Crop steering', 'Crop steering'],
    ['Why this week’s water plan?', 'Why this week’s water plan?'],
    ['Disease risk', 'Disease risk'],
    ['Feed links', 'Feed links'],
    ['Record a harvest', 'I picked '],
    ['Count seed stock', 'Count '],
    ['Complete a task', 'I sowed '],
    ['Move a task', 'Delay sow '],
    ['Skip a task', 'Skip sow '],
    ['Add a task note', 'Task note sow '],
    ['Add a Walk job', 'Remind me to check '],
    ['Edit a planting', 'Set planting length in '],
  ];
  const paths = {
    close: 'M6 6l12 12M18 6 6 18',
    mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4M9 22h6',
    send: 'M12 20V4m-7 7 7-7 7 7',
    stop: 'M6 6h12v12H6Z',
  };
  const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const RESTS = {
    needs: 'Seed counts, jobs and the season as planned',
    gaps: 'The season as planned',
    next: 'Tasks as planned',
    ready: 'This planting’s own dates',
    plants: 'This planting’s spacing',
    seed: 'Your seed count and that sowing',
    after: 'The plan for this bed',
  };

  function makeSvg(key) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', paths[key]);
    svg.append(path);
    return svg;
  }
  function icon(id, key) {
    get(id).replaceChildren(makeSvg(key));
  }

  let pending = null;
  let request = null;
  let stopVoice = null;
  let anchor = null;
  let lastStep = null;
  let growing = false;
  let subj = null;
  let intent = null;
  let turns = [];
  let transient = null;
  let selecting = false;
  let lastFocus = null;
  let lastPlan = null;
  let lastChangeAt = 0;
  let sessionPlanKey = '';
  let needsCache = null;
  let ringTimer = 0;
  let invLoadWatched = null;

  const isPhone = () => innerWidth <= 700 || document.body.classList.contains('phone');
  const todayDate = () => E.s2d(A.today());
  const day = d => (E.validDate(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
  const fullDate = d => (E.validDate(d) ? d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : '');
  const n0 = v => Math.round(v).toLocaleString('en-US');
  const many = (n, one, more) => `${n0(n)} ${n === 1 ? one : more || one + 's'}`;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const bedLabel = (eng, b) => `${eng.gardenOf(b).name}${/^\d/.test(b.bed) ? ' · ' : ', '}${b.bed}`;

  function planIdentity() {
    const p = A.state.plan;
    const info = p?.lrfNext || {};
    return [
      p?.settings?.farm || '',
      p?.settings?.year || '',
      info.source || '',
      info.startedAt || '',
      info.importedAt || '',
      info.backup || '',
      info.from || '',
      info.sample ? '1' : '0',
      A.linkService()?.base || '',
    ].join('\0');
  }

  function makeBtn(name, fn, opts = {}) {
    const cls = opts.primary
      ? 'btn primary river-confirm'
      : opts.quiet
        ? 'btn quiet' + (opts.small ? ' small' : '')
        : 'btn' + (opts.small ? ' small' : '');
    const node = h('button', { type: 'button', className: cls }, name);
    if (opts.detail) node.append(h('small', opts.detail));
    node.onclick = () => {
      if (!node.isConnected || bar.hidden || node.disabled) return;
      stopVoice?.();
      fn();
    };
    return node;
  }

  function thumb(c, v, mark) {
    if (c && root.LRFThumbs) {
      return root.LRFThumbs.el({
        varietyId: v?.id,
        cropId: c.id,
        color: A.seenEngine().cropColor(c),
        label: c.name,
        size: 40,
      });
    }
    return h('span.sc-row-mark', { 'aria-hidden': 'true' }, mark || '');
  }

  function yearAt(d, yr) {
    const y0 = new Date(yr, 0, 1);
    const y1 = new Date(yr + 1, 0, 1);
    return clamp(((d - y0) / (y1 - y0)) * 100, 0, 100);
  }

  function seasonBar(r, tall, now) {
    const yr = A.planYear();
    const eng = A.seenEngine();
    const col = eng.cropColor(r.c);
    const seg = (a, b, style, cls = '') => {
      if (!E.validDate(a) || !E.validDate(b) || b <= a) return null;
      const left = yearAt(a, yr);
      const width = Math.max(0.6, yearAt(b, yr) - left);
      return h('i' + cls, { style: { left: left + '%', width: width + '%', background: col, ...style } });
    };
    const every = isPhone() ? 2 : 1;
    const months = tall
      ? MON.map((m, i) => (i % every ? null : h('span.m', { style: { left: yearAt(new Date(yr, i, 15), yr) + '%' } }, m)))
      : null;
    const nowMark = E.validDate(now) && now.getFullYear() === yr
      ? h('i.now', { style: { left: yearAt(now, yr) + '%' } })
      : null;
    return h(
      'div.sc-bar' + (tall ? '.tall' : ''),
      { 'aria-hidden': 'true' },
      seg(r.sow, r.field, {}, '.line'),
      seg(r.field, r.first, { opacity: 0.4 }),
      seg(r.first, r.last, {}),
      nowMark,
      months
    );
  }

  function yearBar(eng, b) {
    const yr = A.planYear();
    const bars = eng
      .plantingsIn(b.id)
      .map(p => eng.calc(p))
      .filter(r => r && E.validDate(r.field) && E.validDate(r.last) && r.last > r.field)
      .map(r => {
        const left = yearAt(r.field, yr);
        const width = Math.max(1, yearAt(r.last, yr) - left);
        return h('i', { style: { left: left + '%', width: width + '%', background: eng.cropColor(r.c) } });
      });
    return bars.length ? h('div.sc-bar.gap', { 'aria-hidden': 'true' }, bars) : null;
  }

  function seedMeter(have, need) {
    const pct = clamp((have / Math.max(1, need)) * 100, 0, 100);
    return h(
      'div.sc-seed-meter',
      { role: 'img', 'aria-label': `${n0(have)} of ${n0(need)}` },
      h('i', { style: { width: pct + '%' } })
    );
  }

  function makeRow(o) {
    return h(
      'div.sc-row',
      thumb(o.c, o.v, o.mark),
      h(
        'div.sc-row-main',
        h('b', o.name),
        o.why ? h('div.sc-d' + (o.late ? '.sc-late' : ''), o.why) : null
      ),
      o.act ? makeBtn(o.act[0], o.act[1], { small: true }) : h('span'),
      o.pic ? h('div.sc-row-wide', o.pic) : null
    );
  }

  // ── open bed or planting (Rule 2 & 3) ──
  function subjOfPlanting(p, eng) {
    if (!p) return null;
    const r = eng.calc(p);
    const b = eng.bedOf(p.bedId);
    if (!r || !b || !eng.gardenOf(b)) return null;
    const v = eng.variety(p.varietyId);
    const name = `${bedLabel(eng, b)} · ${v ? v.name : r.c.name}`;
    return { p, r, b, color: eng.cropColor(r.c), name };
  }

  const GENERIC_SUBJECT = new Set(['crop', 'crops', 'bed', 'beds', 'planting', 'plantings', 'plant', 'plants']);

  function stemWord(w) {
    if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
    if (w.length > 4 && /(?:ch|sh|x|z|ss|o)es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
    return w;
  }

  function matchesCropHint(eng, p, r, hint) {
    const want = actions.norm(hint).split(' ').filter(Boolean).map(stemWord);
    if (!want.length) return true;
    const words = new Set(
      [r.c.name, r.c.group || '', eng.variety(p.varietyId)?.name || '']
        .flatMap(s => actions.norm(s).split(' '))
        .filter(Boolean)
        .map(stemWord)
    );
    return want.every(w => words.has(w));
  }

  function subjOfBed(b, eng, hint, strict = false) {
    if (!b || !eng.gardenOf(b)) return null;
    const d = A.state.date;
    const ps = eng
      .plantingsIn(b.id)
      .map(p => ({ p, r: eng.calc(p) }))
      .filter(x => x.r && !eng.neverInGround(x.p, x.r) && E.validDate(x.r.field) && E.validDate(x.r.last))
      .sort((a, b2) => a.r.field - b2.r.field);
    let pick = null;
    if (hint) {
      const matched = ps.filter(x => matchesCropHint(eng, x.p, x.r, hint));
      pick =
        matched.find(x => x.r.field <= d && x.r.last >= d) ||
        matched.find(x => x.r.field > d) ||
        matched.at(-1) ||
        null;
      if (strict && !pick) return null;
    }
    if (!pick) {
      pick = ps.find(x => x.r.field <= d && x.r.last >= d) || ps.find(x => x.r.field > d) || ps.at(-1);
    }
    return pick ? subjOfPlanting(pick.p, eng) : { p: null, r: null, b, color: 'var(--line)', name: bedLabel(eng, b) };
  }

  function seen() {
    const s = A.state.sel;
    if (!s || !A.state.ready) return null;
    const eng = A.seenEngine();
    const shows = A.shows(eng);
    if (s.type === 'planting') {
      const p = eng.planting(s.id);
      if (!p || !shows.planting(p)) return null;
      return subjOfPlanting(p, eng);
    }
    if (s.type === 'bed') {
      const b = eng.bedOf(s.id);
      if (!b || !shows.bed(b) || !shows.garden(eng.gardenOf(b))) return null;
      return subjOfBed(b, eng);
    }
    return null;
  }

  function sameSubj(a, b) {
    return (a?.p?.id || '') === (b?.p?.id || '') && (a?.b?.id || '') === (b?.b?.id || '');
  }

  function revealOnMap(s) {
    if (!s?.b || A.state.view !== 'map' || isPhone()) return;
    place();
    root.LRFMap?.revealBed(s.b.id, s.p?.id);
  }

  function adoptSubj(next, openOnMap) {
    subj = next;
    anchor = next?.b ? { plan: A.state.plan, id: next.b.id } : null;
    if (openOnMap && next?.b) {
      const target = next.p ? { type: 'planting', id: next.p.id } : { type: 'bed', id: next.b.id };
      const cur = A.state.sel;
      if (!cur || cur.type !== target.type || cur.id !== target.id) {
        selecting = true;
        try {
          A.select(target);
        } finally {
          selecting = false;
        }
      }
      revealOnMap(next);
    }
  }

  // ── placement & rendering ──
  function hasPlantingCard() {
    return !!(
      (A.state.view === 'map' || A.state.view === 'timeline') &&
      document.querySelector('.stage > .lrf-card:not(.leaving)')
    );
  }

  function place() {
    if (bar.hidden) return;
    if (isPhone()) {
      bar.classList.remove('scout-beside');
      bar.style.top = '';
      bar.style.maxHeight = '';
      return;
    }
    const beside = hasPlantingCard() && innerWidth >= 820;
    bar.classList.toggle('scout-beside', beside);
    const header = document.querySelector('header.top');
    const top = header ? Math.max(56, Math.round(header.getBoundingClientRect().bottom + 12)) : 74;
    bar.style.top = top + 'px';
    bar.style.maxHeight = Math.max(200, innerHeight - top - 12) + 'px';
  }

  function openTasks() {
    return root.LRFSowView.tasks()
      .filter(t => ['open', 'part'].includes(t.state) && t.items().length)
      .sort((a, b) => a.due.localeCompare(b.due));
  }

  function applyRing(hot) {
    get('mark').classList.toggle('scout-hot', !!hot);
    crest.classList.toggle('scout-hot', !!hot);
  }

  function needsNow() {
    if (!A.state.ready || A.state.unreadable) {
      return {
        today: A.today(),
        lead: 'Nothing is late.',
        list: [],
        hot: false,
        lateCount: 0,
        nextJob: null,
        missing: { seeds: false },
      };
    }
    const eng = A.seenEngine();
    const today = A.today();
    // Not A.stockBlock(): that starts a failed read again, and this runs after every failure, so it would ask without end.
    const stockRead = () => !!A.state.plan?.seedInventory || A.state.inventoryRead === 'ready';
    if (!stockRead() && A.state.inventoryRead !== 'failed') A.loadInventory().catch(() => {});
    const blocked = !stockRead();
    if (blocked && A.state.inventoryLoad && invLoadWatched !== A.state.inventoryLoad) {
      const load = (invLoadWatched = A.state.inventoryLoad);
      load.finally(() => {
        if (invLoadWatched !== load) return;
        needsCache = null;
        if (!bar.hidden) render(false);
        else scheduleRing();
      });
    }
    const invKey = blocked
      ? 'blocked:' + (A.state.inventoryRead || '')
      : A.state.plan?.seedInventory || A.state.inventoryBase || 'empty';
    if (
      needsCache &&
      needsCache.plan === A.state.plan &&
      needsCache.eng === eng &&
      needsCache.today === today &&
      needsCache.invKey === invKey
    ) {
      return needsCache.data;
    }
    const inv = blocked ? null : A.inventoryNow();
    const data = root.LRFScoutNeeds.read({
      engine: eng,
      today,
      tasks: root.LRFSowView ? root.LRFSowView.tasks() : [],
      settleCount: root.LRFPanels ? root.LRFPanels.settleCount(eng) : 0,
      inventory: inv,
      seedStock: args => F.river.call('seed_stock', args),
      shows: A.shows(eng),
    });
    needsCache = { plan: A.state.plan, eng, today, invKey, data };
    return data;
  }

  function syncRing() {
    ringTimer = 0;
    if (!A.state.ready || A.state.unreadable) {
      applyRing(false);
      return;
    }
    applyRing(needsNow().hot);
  }

  function scheduleRing() {
    needsCache = null;
    if (ringTimer) clearTimeout(ringTimer);
    if (!bar.hidden) {
      syncRing();
    } else {
      ringTimer = setTimeout(syncRing, 0);
    }
  }

  function runNeedsAction(act) {
    if (!act) return;
    if (act.kind === 'tasks') return go('view:sow');
    if (act.kind === 'settle') {
      close(false);
      root.LRFPanels?.showSettle();
      return;
    }
    if (act.kind === 'seeds') {
      if (act.varietyId && F.riverRoutes().some(r => r.id === 'view:seeds') && root.LRFSeeds?.showFound) {
        root.LRFSeeds.showFound({ varietyId: act.varietyId });
      }
      return go('view:seeds');
    }
    if (act.kind === 'planting') {
      if (isPhone()) close(false);
      A.setView('map');
      if (act.day && Number(act.day.slice(0, 4)) === A.planYear()) A.setDate(E.s2d(act.day));
      A.select({ type: 'planting', id: act.plantingId });
      return;
    }
    if (act.kind === 'bed') {
      if (isPhone()) close(false);
      A.setView('map');
      if (act.date && Number(act.date.slice(0, 4)) === A.planYear()) A.setDate(E.s2d(act.date));
      A.select({ type: 'bed', id: act.bedId });
    }
  }

  function renderNeeds(k) {
    const rows = k.list.slice(0, 3).map(item =>
      makeRow({
        c: item.crop,
        v: item.variety,
        mark: item.mark,
        name: item.name,
        why: item.why,
        late: item.late,
        pic: item.kind === 'seed' ? seedMeter(item.have, item.need) : null,
        act: item.action ? [item.action.label, () => runNeedsAction(item.action)] : null,
      })
    );
    const out = [h('h2.sc-h', k.lead)];
    if (rows.length) out.push(h('div.sc-list', { dataset: { hook: 'scout-needs' } }, rows));
    const rest = k.list.slice(3);
    if (rest.length) {
      const allLater =
        !rest.some(item => item.hot) &&
        rest.every(item => !item.day || !k.list[2].day || item.day > k.list[2].day);
      out.push(h('p.sc-d', allLater ? `${rest.length} more, all later.` : `${rest.length} more.`));
    }
    if (k.missing?.seeds && F.riverRoutes().some(r => r.id === 'view:seeds')) {
      const note =
        A.state.inventoryRead === 'failed'
          ? 'Seed counts could not be read.'
          : 'Seed counts aren’t loaded yet.';
      out.push(h('p.sc-d', note));
    }
    return out;
  }

  function openingNodes() {
    if (subj) {
      if (subj.r) {
        const eng = A.seenEngine();
        const r = subj.r;
        const T = todayDate();
        const heading = E.validDate(r.field)
          ? `${r.c.name}, ${r.field > T ? 'in ' + day(r.field) : 'in since ' + day(r.field)}`
          : r.c.name;
        const soon = root.LRFScoutNeeds.earlyOf(eng, subj.p, r, A.today());
        const warnRow = soon
          ? makeRow({
              mark: '!',
              late: true,
              name: `${many(soon.days, 'day')} early`,
              why: soon.frost
                ? `Last frost in ${eng.gardenOf(subj.b).name} is ${day(E.s2d(soon.to))}`
                : `Safe there from ${day(E.s2d(soon.to))}`,
            })
          : null;
        return [h('h2.sc-h', heading), seasonBar(r, true, T), warnRow].filter(Boolean);
      }
      return [h('h2.sc-h', 'Nothing planted here'), h('p.sc-d', `${subj.name} has no planting in this season.`)];
    }
    return renderNeeds(needsNow());
  }

  function pillList() {
    if (transient || pending) return [];
    const base = subj?.r
      ? ['When is it ready?', 'Enough seed?', 'What comes after?', 'How many plants?']
      : turns.length
        ? ['What needs me?', 'Which beds are open?']
        : ['Which beds are open?', 'What’s next?'];
    const asked = turns.at(-1)?.q?.toLowerCase();
    return base.filter(p => p.toLowerCase() !== asked);
  }

  function renderTurnOpen(t, cls) {
    return h(
      'div.' + cls,
      t.q ? h('div.sc-said', t.q) : null,
      h('div.sc-ans', t.nodes),
      t.rests ? h('div.sc-rest', t.rests) : null
    );
  }

  function render(scrollToEnd = false) {
    if (bar.hidden) return;
    headDate.textContent = fullDate(todayDate());
    applyRing(A.state.ready && !A.state.unreadable && needsNow().hot);
    if (subj) {
      subjEl.hidden = false;
      subjColor.style.background = subj.color;
      subjName.textContent = subj.name;
      box.placeholder = 'Ask, or say what to change';
    } else {
      subjEl.hidden = true;
      box.placeholder = 'Ask Scout';
    }

    const hist = transient ? turns : turns.slice(0, -1);
    if (hist.length) {
      histEl.hidden = false;
      histEl.replaceChildren(
        ...hist.map(t =>
          t.shut
            ? h(
                'button.sc-was',
                {
                  type: 'button',
                  onclick: () => {
                    t.shut = false;
                    render(false);
                  },
                },
                h('span', t.q || 'Earlier'),
                h('span', { 'aria-hidden': 'true' }, '›')
              )
            : renderTurnOpen(t, 'sc-hist-open')
        )
      );
    } else {
      histEl.hidden = true;
      histEl.replaceChildren();
    }

    if (transient) {
      body.replaceChildren(...transient.nodes);
    } else if (turns.length) {
      body.replaceChildren(renderTurnOpen(turns.at(-1), 'sc-turn'));
    } else {
      body.replaceChildren(...openingNodes());
    }

    const pills = pillList();
    if (pills.length) {
      pillsEl.hidden = false;
      pillsEl.replaceChildren(
        ...pills.map(label =>
          h(
            'button.sc-pill',
            {
              type: 'button',
              onclick: () => {
                if (bar.hidden) return;
                stopVoice?.();
                runQuery(label);
              },
            },
            label
          )
        )
      );
    } else {
      pillsEl.hidden = true;
      pillsEl.replaceChildren();
    }

    place();
    if (scrollToEnd) scrollEl.scrollTop = scrollEl.scrollHeight;
  }

  function disarmOldReviews() {
    for (const t of turns) {
      if (t.kind !== 'review') continue;
      t.nodes = t.nodes.filter(n => !n.classList?.contains('sc-stack'));
      t.kind = 'info';
    }
  }

  function pushTurn(q, nodes, opts = {}) {
    transient = null;
    if (opts.kind !== 'review-keep') disarmOldReviews();
    for (const t of turns) t.shut = true;
    turns.push({
      q: q || '',
      nodes: nodes.filter(Boolean),
      rests: opts.rests || '',
      shut: false,
      kind: opts.kind === 'review-keep' ? 'review' : opts.kind || 'info',
    });
    if (turns.length > 4) turns = turns.slice(-4);
    render(true);
  }

  function updateTurn(nodes, opts = {}) {
    transient = null;
    if (!turns.length) return pushTurn('', nodes, opts);
    const cur = turns.at(-1);
    cur.nodes = nodes.filter(Boolean);
    if (opts.rests !== undefined) cur.rests = opts.rests;
    if (opts.kind) cur.kind = opts.kind;
    render(true);
  }

  function showTransient(nodes) {
    transient = { nodes: nodes.filter(Boolean) };
    render(true);
  }

  function clearSuggestions() {
    suggestEl.hidden = true;
    suggestEl.replaceChildren();
  }

  function stopWork() {
    growing = false;
    root.LRFScoutDay.stop();
    request?.abort();
    request = null;
  }

  function resetBody() {
    stopWork();
    transient = null;
    clearSuggestions();
    render(false);
  }

  function infoNodes(title, note, extra = []) {
    const out = [];
    if (title) out.push(h('h2.sc-h', title));
    if (note) out.push(h('p.sc-d', note));
    for (const item of extra) {
      if (item) out.push(item);
    }
    return out;
  }

  function sayInfo(q, title, note, extra = [], opts = {}) {
    pending = null;
    const nodes = infoNodes(title, note, extra);
    if (q == null) updateTurn(nodes, opts);
    else pushTurn(q, nodes, opts);
  }

  function update() {
    get('send').hidden = !box.value.trim();
    get('mic').hidden = !get('send').hidden;
  }

  function open(viaKeyboard = false) {
    if (bar.hidden) {
      lastFocus = document.activeElement;
    }
    stopWork();
    turns = [];
    transient = null;
    pending = null;
    intent = null;
    clearSuggestions();
    lastPlan = A.state.plan;
    lastChangeAt = A.lastChange()?.at || 0;
    sessionPlanKey = planIdentity();
    subj = seen();
    anchor = subj?.b ? { plan: A.state.plan, id: subj.b.id } : null;
    bar.hidden = false;
    card.hidden = false;
    get('mark').setAttribute('aria-expanded', 'true');
    render(false);
    update();
    if (!isPhone() || viaKeyboard) box.focus();
    if (subj?.b && A.state.view === 'map' && !isPhone()) revealOnMap(subj);
  }

  function close(restoreFocus = true) {
    const wasOpen = !bar.hidden;
    stopVoice?.();
    stopWork();
    turns = [];
    transient = null;
    pending = null;
    intent = null;
    subj = null;
    clearSuggestions();
    box.value = '';
    bar.hidden = true;
    card.hidden = true;
    bar.classList.remove('scout-beside');
    get('mark').setAttribute('aria-expanded', 'false');
    if (wasOpen && restoreFocus) {
      const target =
        lastFocus &&
        lastFocus.isConnected &&
        lastFocus !== document.body &&
        !bar.contains(lastFocus) &&
        typeof lastFocus.focus === 'function'
          ? lastFocus
          : get('mark');
      target.focus({ preventScroll: true });
    }
    lastFocus = null;
  }

  function go(id) {
    close(false);
    if (!F.riverGo(id)) {
      open();
      sayInfo('', 'Unavailable', 'Check which features are enabled.');
    }
  }

  function routeBtn(route) {
    return route ? makeBtn(route.name, () => go(route.id)) : null;
  }

  function suggest(all = false) {
    update();
    const q = actions.norm(box.value);
    if (!q && !all) {
      clearSuggestions();
      return;
    }
    if (pending && !all) {
      suggestEl.hidden = false;
      suggestEl.replaceChildren(h('p.sc-d', 'Press Enter to review your correction.'));
      return;
    }
    const routes = F.riverRoutes();
    const target = root.LRFRiverNav.request(box.value);
    const items = examples.filter(([name, start]) => {
      if (!all && !actions.norm(name + ' ' + start).includes(q)) return false;
      const insight = root.LRFScoutGrow.request(start);
      return !insight || root.LRFScoutGrow.offered(insight.index, A);
    });
    const btns = [];
    for (const [name, start] of items.slice(0, all ? items.length : 2)) {
      btns.push(
        makeBtn(name, () => {
          clearSuggestions();
          box.value = start;
          update();
          box.focus();
        })
      );
    }
    for (const route of routes
      .filter(r => all || target.id === r.id || actions.norm(r.name).includes(q))
      .slice(0, all ? routes.length : 3)) {
      btns.push(routeBtn(route));
    }
    if (!btns.length) {
      btns.push(
        makeBtn('Ask Scout', () => submit(), {
          detail: service() && 'What the planner can’t answer goes to Anthropic, with only the farm records it needs.',
        })
      );
    }
    if (all) {
      clearSuggestions();
      pushTurn('All actions', [h('h2.sc-h', 'What Scout can do'), h('div.sc-stack', btns)]);
    } else {
      suggestEl.hidden = false;
      suggestEl.replaceChildren(...btns);
    }
  }

  function stamp() {
    return { plan: A.state.plan, map: +A.state.date, day: A.today(), source: A.linkService()?.base };
  }

  function fresh(s) {
    return (
      s.plan === A.state.plan &&
      s.map === +A.state.date &&
      s.day === A.today() &&
      s.source === A.linkService()?.base &&
      A.state.ready &&
      !A.state.unreadable
    );
  }

  const stale = q => sayInfo(q ?? null, 'The plan or date changed', 'Ask again to review the current values.');

  function undo(step) {
    if (step && lastStep === step && A.undo({ forStep: step, quiet: true })) {
      lastStep = null;
      sayInfo(null, 'Change undone');
    } else {
      sayInfo(null, 'Check Undo in the planner', 'This is no longer the last change.');
    }
  }

  function commit(previous) {
    if (previous !== pending || box.value.trim() || !fresh(previous)) return stale(null);
    const { draft, info } = previous;
    const next = actions.plan(draft);
    if (
      !next.apply ||
      next.key !== info.key ||
      JSON.stringify(next.rows) !== JSON.stringify(info.rows) ||
      next.warning !== info.warning ||
      next.source !== info.source
    ) {
      return stale(null);
    }
    showTransient(infoNodes('Applying change…'));
    const before = A.state.undo.at(-1);
    try {
      const result = next.apply();
      const step = A.state.undo.at(-1);
      if (before === step) {
        return sayInfo(null, 'Nothing changed', result?.refused || A.lastChange()?.text || 'Check this change in the planner.');
      }
      if (!next.verify()) {
        return sayInfo(null, 'Check the change in the planner', 'Review the record before trying again.');
      }
      lastStep = step;
      pending = null;
      const acts = [makeBtn('Undo', () => undo(step), { small: true })];
      const pageRoute = F.riverRoutes().find(r => r.id === 'view:' + next.page);
      if (pageRoute) acts.push(makeBtn(pageRoute.name, () => go(pageRoute.id), { small: true }));
      const note = A.lastChange()?.stored === false ? 'Saving failed. Check Backup before leaving.' : next.heading;
      updateTurn(infoNodes('Applied to the plan', note, [h('div.sc-acts', acts)]), { kind: 'info' });
    } catch (_) {
      sayInfo(null, 'Check the planner', 'I could not verify the change. Review the record before retrying.');
    }
  }

  function review(draft, state, q) {
    if (!fresh(state)) return stale(q);
    const info = actions.plan(draft);
    if (info.navigate) {
      close(false);
      info.navigate();
      return;
    }
    pending = info.apply || info.slot ? { ...state, draft, info } : null;
    const current = pending;
    const nodes = infoNodes(info.heading, info.hint);
    for (const [name, value] of info.rows || []) {
      nodes.push(h('div.sc-kv', h('span', name), h('b', value)));
    }
    if (info.source) nodes.push(h('div.sc-rest', info.source));
    if (info.warning) nodes.push(h('p.sc-d', info.warning));
    const btns = [];
    for (const choice of info.choices || []) {
      btns.push(
        makeBtn(choice.label, () => review({ ...draft, [choice.field]: choice.value }, current, null), {
          detail: choice.detail,
        })
      );
    }
    if (info.apply) {
      btns.push(makeBtn('Confirm · ' + info.heading, () => commit(current), { primary: true }));
    }
    if (current) {
      btns.push(
        makeBtn(
          'Cancel',
          () => {
            pending = null;
            turns.pop();
            transient = null;
            render(false);
            box.focus();
          },
          { quiet: true }
        )
      );
    } else {
      const page = draft.kind === 'count' ? 'seeds' : draft.kind === 'planting' ? 'map' : draft.kind === 'harvest' ? 'harvest' : 'sow';
      const fallback = routeBtn(F.riverRoutes().find(r => r.id === 'view:' + page));
      if (fallback) btns.push(fallback);
    }
    if (btns.length) nodes.push(h('div.sc-stack', btns));
    if (q == null) updateTurn(nodes, { kind: current ? 'review' : 'info' });
    else pushTurn(q, nodes, { kind: current ? 'review-keep' : 'info' });
  }

  // ── local engine answers (Rule 5) ──
  function summerGaps() {
    const eng = A.seenEngine();
    return root.LRFScoutNeeds.summerGaps(eng, A.today(), A.shows(eng));
  }

  function seedSummaryFor(v) {
    return F.river.call('seed_stock', { varietyId: v.id });
  }

  function isNeedsAsk(q) {
    return /^(?:what needs me|what needs my attention|what needs attention|anything need me|what should i (?:look at|do first)|daily briefing|morning briefing|briefing|check in)$/.test(
      q
    );
  }

  function matchLocalIntent(q) {
    if (/^(?:which|what) beds? (?:are |stand )?(?:open|empty|free)(?: (?:this summer|in summer|now|for a month|a month(?: or more)?))?$|^any (?:open|empty|free) beds?$/.test(q)) {
      return { kind: 'gaps', cropHint: '' };
    }
    if (/^(?:whats|what is) next$|^(?:next|upcoming) jobs?$/.test(q)) {
      return { kind: 'next', cropHint: '' };
    }
    if (/^(?:(?:do (?:i|we)|have (?:i|we)(?: got)?|is there) )?(?:have )?enough seeds?(?: (?:left|on hand|for (?:it|this|this planting|this bed|the next sowing|that)))?$/.test(q)) {
      return { kind: 'seed', cropHint: '' };
    }
    const readyM =
      /^when (?:is|are|will|does|do) (?:(?:it|this|this bed|this planting|they|the ([a-z ]+?)) )?(?:be )?(?:ready(?: to (?:pick|harvest))?|pick(?:ed)?|harvest(?:ed)?|finish(?:ed)?|done)(?: (?:picking|harvesting))?$|^when (?:can|do) (?:i|we) (?:pick|harvest)(?: (?:it|this|them|the ([a-z ]+?)))?$|^when (?:is|are) (?:first |last )?(?:pick|picking|harvest)$|^ready to pick$/.exec(
        q
      );
    if (readyM) {
      const rawHint = (readyM[1] || readyM[2] || '').trim();
      const cropHint = rawHint && !GENERIC_SUBJECT.has(rawHint) ? rawHint : '';
      return { kind: 'ready', cropHint };
    }
    if (/^what(?:s| is)? (?:comes? (?:after|next)|follows?|after(?: this| it)?|goes? in after(?: this| it)?)(?: (?:in (?:this bed|here)|this|it))?$/.test(q)) {
      return { kind: 'after', cropHint: '' };
    }
    const plantsM =
      /^how many (?:([a-z ]+?) )?plants(?: (?:are|do i have|have i got|fit))?(?: (?:in(?: (?:it|this|this bed|here))?|there))?$|^plant count$/.exec(
        q
      );
    if (plantsM) {
      const rawHint = (plantsM[1] || '').trim();
      const cropHint = rawHint && !GENERIC_SUBJECT.has(rawHint) ? rawHint : '';
      return { kind: 'plants', cropHint };
    }
    return null;
  }

  function answerLocal(kind, s) {
    const eng = A.seenEngine();
    const T = todayDate();
    if (kind === 'gaps') {
      const g = summerGaps();
      const head = g.length
        ? `${many(g.length, 'bed')} ${g.length === 1 ? 'stands' : 'stand'} open a month or more this summer`
        : 'No bed stands open a month this summer.';
      const rows = g.slice(0, 4).map(x =>
        makeRow({
          mark: String(x.b.bed),
          name: eng.gardenOf(x.b).name,
          why: x.days >= 120 ? 'Open all summer' : `${x.days} days from ${day(x.from)}`,
          pic: yearBar(eng, x.b),
          act: [
            'Show',
            () => {
              if (isPhone()) close(false);
              A.setView('map');
              A.setDate(x.from);
              A.select({ type: 'bed', id: x.b.id });
            },
          ],
        })
      );
      return [h('h2.sc-h', head), rows.length ? h('div.sc-list', rows) : null];
    }
    if (kind === 'next') {
      const by = new Map();
      for (const t of openTasks()) {
        const k = t.due + '|' + t.title;
        const o = by.get(k) || { t, n: 0 };
        o.n++;
        by.set(k, o);
      }
      const list = [...by.values()].slice(0, 5);
      const head = list.length ? `Next is ${day(E.s2d(list[0].t.due))}` : 'No jobs are planned.';
      const rows = list.map(o =>
        makeRow({
          c: o.t.line?.members?.[0]?.r?.c || o.t.items()[0]?.r?.c,
          v: o.t.line?.variety,
          mark: String(o.n),
          name: o.t.title,
          why: `${day(E.s2d(o.t.due))}${o.n > 1 ? `, ${o.n} sowings` : ''}`,
        })
      );
      const acts = F.riverRoutes().some(r => r.id === 'view:sow')
        ? h('div.sc-acts', makeBtn('Tasks', () => go('view:sow'), { small: true }))
        : null;
      return [h('h2.sc-h', head), rows.length ? h('div.sc-list', rows) : null, acts];
    }
    if (!s?.r) {
      return [
        h(
          'p.sc-d',
          s ? `Nothing is planted in ${s.name}.` : 'Press a bed or a planting first, or name one.'
        ),
      ];
    }
    const r = s.r;
    const v = eng.variety(s.p.varietyId);
    if (kind === 'ready') {
      const head = E.validDate(r.first) && E.validDate(r.last)
        ? `First picking ${day(r.first)}, until ${day(r.last)}`
        : `${r.c.name}: no harvest dates`;
      const det = E.validDate(r.field)
        ? `Goes in ${day(r.field)}${E.validDate(r.sow) && r.sow < r.field ? `, sown ${day(r.sow)}` : ''}.`
        : '';
      return [h('h2.sc-h', head), seasonBar(r, true, T), det ? h('p.sc-d', det) : null];
    }
    if (kind === 'plants') {
      const len = r.physicalLength || r.len || s.b.l;
      const inRow = r.inRow ?? r.c.inRow;
      const det = [len ? `${len} ft of bed` : '', inRow ? `${inRow} in. apart in the row` : ''].filter(Boolean).join(', ');
      return [h('h2.sc-h', many(r.plants || 0, 'plant')), det ? h('p.sc-d', det + '.') : null];
    }
    if (kind === 'after') {
      if (!E.validDate(r.last)) {
        return [h('h2.sc-h', 'Nothing yet'), h('p.sc-d', 'Nothing is planned after this.')];
      }
      const others = eng
        .plantingsIn(s.b.id)
        .filter(p => p.id !== s.p.id)
        .map(p => ({ p, r: eng.calc(p) }))
        .filter(x => x.r && !eng.neverInGround(x.p, x.r) && E.validDate(x.r.field))
        .map(x => ({ ...x, end: eng.standsThrough(x.p, x.r) }))
        .filter(x => x.end === Infinity || (E.validDate(x.end) && x.end > r.last));
      const staying = others
        .filter(x => x.r.field <= r.last)
        .sort((a, b2) => (b2.end === Infinity ? 1 : a.end === Infinity ? -1 : b2.end - a.end));
      const following = others.filter(x => x.r.field > r.last).sort((a, b2) => a.r.field - b2.r.field);
      if (staying.length) {
        const stay = staying[0];
        const until = stay.end === Infinity ? 'all season' : `until ${day(stay.end)}`;
        const also = following[0] ? ` ${following[0].r.c.name} goes in ${day(following[0].r.field)}.` : '';
        return [
          h('h2.sc-h', `${stay.r.c.name} stays ${until}`),
          seasonBar(stay.r, true, T),
          h('p.sc-d', `In this bed from ${day(stay.r.field)}.${also}`),
        ];
      }
      const next = following[0];
      if (!next) {
        return [h('h2.sc-h', 'Nothing yet'), h('p.sc-d', `The bed is free from ${day(E.addDays(r.last, 1))}.`)];
      }
      const gap = Math.round((next.r.field - r.last) / 864e5);
      return [
        h('h2.sc-h', `${next.r.c.name}, in ${day(next.r.field)}`),
        seasonBar(next.r, true, T),
        h('p.sc-d', `${many(gap, 'day')} after the last picking.`),
      ];
    }
    if (kind === 'seed') {
      if (!v) return [h('p.sc-d', 'No variety is chosen for this planting, so there is no seed to count.')];
      const reply = seedSummaryFor(v);
      if (reply.status === 'unavailable') {
        return [h('h2.sc-h', 'Seed counts aren’t available right now.')];
      }
      if (reply.status === 'check_lots') {
        return [
          h('h2.sc-h', 'Check the lot records in Seeds'),
          h('p.sc-d', `${v.name} has a lot record that needs attention.`),
        ];
      }
      if (reply.status !== 'stock' || !reply.summary.length) {
        const seedsAct = F.riverRoutes().some(x => x.id === 'view:seeds')
          ? h('div.sc-acts', makeBtn('Add a lot', () => go('view:seeds'), { small: true }))
          : null;
        return [
          h('h2.sc-h', 'I don’t have a seed count for it'),
          h('p.sc-d', `${v.name} has no lot on Seeds.`),
          seedsAct,
        ];
      }
      const row = reply.summary.find(x => x.next && x.next.short > 0) || reply.summary.find(x => x.unit === 'seeds') || reply.summary[0];
      const unitWord = n => (row.unit === 'g' ? `${n} g` : many(n, 'seed'));
      if (row.next && row.next.unknown) {
        return [
          h('h2.sc-h', 'Check the next sowing in Seeds'),
          h('p.sc-d', `${unitWord(row.onHand)} of ${v.name} on hand.`),
        ];
      }
      if (row.next && row.next.short > 0) {
        const orderAct = F.riverRoutes().some(x => x.id === 'view:seeds')
          ? h('div.sc-acts', makeBtn('Order sheet', () => go('view:seeds'), { small: true }))
          : null;
        const needText = row.unit === 'g' ? `${row.next.need} g` : n0(row.next.need);
        const haveText = row.unit === 'g' ? `${row.onHand} g` : n0(row.onHand);
        return [
          h('h2.sc-h', `Not quite: ${unitWord(row.next.short)} short`),
          seedMeter(row.onHand, row.next.need),
          h(
            'p.sc-d',
            `${day(E.s2d(row.next.day))} needs ${needText}. You have ${haveText}.${row.onOrder ? ` ${unitWord(row.onOrder)} on order.` : ''}`
          ),
          orderAct,
        ];
      }
      const nextNote = row.next
        ? ` Next sowing ${day(E.s2d(row.next.day))} needs ${unitWord(row.next.need)}.`
        : '';
      return [
        h('h2.sc-h', 'Yes, enough'),
        h(
          'p.sc-d',
          `${unitWord(row.onHand)} of ${v.name} on hand.${row.onOrder ? ` ${unitWord(row.onOrder)} on order.` : ''}${nextNote}`
        ),
      ];
    }
    return null;
  }

  // ── cloud AI (unchanged privacy and attribution rules) ──
  function service() {
    const s = A.linkService();
    return A.sync()?.riverEnabled?.() && /^https:\/\/lrf-plan-sync\.[a-z0-9-]+\.workers\.dev$/.test(s?.base) ? s : null;
  }

  const NUMBER = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)';
  const MONEY = new RegExp(
    '[$¢]|\\b(?:dollars?|bucks|cents)\\b|\\b' + NUMBER + ' ?(?:each|apiece|(?:an?|per|the|/) ?(?:lbs?|pounds?|heads?|bunch(?:es)?|cases?|box(?:es)?|pints?|quarts?|bags?|stems?|ounces?|oz)|/ ?(?:lbs?|pounds?|ea))\\b' +
      '|(?=.*\\b' + NUMBER + '\\b).*\\b(?:prices?|priced|pric(?:ey|ing)|charg(?:e|es|ed|ing)|sell(?:s|ing)?|sold|worth|pay(?:s|ing)?|paid|costs?|fair|owes?|owed)\\b',
    'i'
  );
  const COMMON = new Set(
    'the and restaurant restaurants group inn cafe bistro kitchen bar bars grill grille market markets club hotel resort house houses farm farms garden gardens field beach table food foods fresh local green water north south east west little big new old cape cod island river llc inc company catering private chef chefs'.split(' ')
  );

  function keptHere(text) {
    if (MONEY.test(text) || /\b(?:chef|restaurant|customer|buyer)s?\b/i.test(text)) return true;
    const plan = A.state.plan;
    const parts = name => actions.norm(name).split(' ').filter(Boolean);
    const said = parts(text);
    const saidWord = w => said.includes(w) || said.includes(w + 's');
    const eng = A.seenEngine();
    const own = new Set([...plan.gardens, ...plan.varieties, ...plan.varieties.map(v => eng.crop(v.cropId))].flatMap(x => parts(x?.name)));
    return [...(plan.customers || []).map(c => c?.name), ...(plan.lrfNext?.buyerDemand || []).map(d => d?.buyer)].some(name => {
      const words = parts(name);
      return (
        (words.length && (' ' + said.join(' ') + ' ').includes(' ' + words.join(' ') + ' ')) ||
        words.some(w => w.length > 2 && !COMMON.has(w) && !own.has(w) && !own.has(w.replace(/e?s$/, '')) && saidWord(w))
      );
    });
  }

  const SONNET = 'claude-sonnet-5.6';
  const sentTo = (sonnet, claude) =>
    sonnet
      ? 'Sent to Anthropic: '
      : 'Answered by Scout’s backup AI, gpt-oss-120b. ' + (claude ? 'Sent there and to Anthropic: ' : 'Sent there: ');

  function searchBtn(query) {
    return makeBtn('Search the planner', () => {
      close(false);
      F.ask(query);
    });
  }

  async function cloud(text, query, state) {
    const s = service();
    if (!fresh(state) || !s) return stale(text);
    pending = null;
    showTransient(infoNodes('Scout is looking…'));
    const ctl = (request = new AbortController());
    const timer = setTimeout(() => ctl.abort(), 45000);
    const reads = [];
    let last = false;
    let older = false;
    let claude = false;
    try {
      let data;
      for (;;) {
        const res = await fetch(s.base + '/river', {
          method: 'POST',
          signal: ctl.signal,
          redirect: 'error',
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          headers: { Authorization: 'Bearer ' + s.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, today: state.day, reads, ...(last ? { last } : {}), ...(older ? { older } : {}) }),
        });
        data = await res.json();
        if (request !== ctl) return;
        if (ctl.signal.aborted) throw Error();
        if (!fresh(state) || service()?.base !== s.base) return stale(text);
        if (res.status === 429) {
          return sayInfo(text, 'Daily AI limit reached', 'Local commands still work.', [h('div.sc-stack', searchBtn(query))]);
        }
        if (!res.ok) throw Error();
        older = older || data.first === 'slow';
        if (data.model === SONNET || (data.first && !['credits', 'budget'].includes(data.first))) claude = true;
        if (!data.look || last) break;
        const got = await root.LRFScoutReads.read(data.look);
        if (request !== ctl) return;
        if (!fresh(state)) return stale(text);
        if (!got) throw Error();
        if (reads.some(r => JSON.stringify(r) === JSON.stringify(got))) last = true;
        else reads.push(got);
        if (reads.length >= 3) last = true;
      }
      if (typeof data.answer !== 'string' || data.answer.length > 480) throw Error();
      const head = reads.some(r => !r.gap) ? 'Scout · From your records' : 'Scout · Advice only';
      const rests =
        sentTo(data.model === SONNET, claude) +
        (reads.length ? 'your question and ' + reads.map(root.LRFScoutReads.told).join(', ') : 'your question only') +
        '. Nothing was changed.';
      const btns = [];
      if (data.topic === 'recordHarvest' || data.topic === 'countSeeds') {
        const kind = data.topic === 'recordHarvest' ? 'harvest' : 'count';
        const draft = actions.told(text, kind) && actions.parse(text, kind);
        if (draft && draft.qty != null && !draft.invalid) {
          btns.push(
            makeBtn(kind === 'count' ? 'Review seed count' : 'Review harvest', async () => {
              showTransient(infoNodes('Checking the plan…'));
              const load = (request = new AbortController());
              if (kind === 'count') await A.loadInventory();
              if (!load.signal.aborted) review(draft, state, null);
            })
          );
        }
      }
      if (Object.hasOwn(topics, data.topic)) {
        const dest = routeBtn(F.riverRoutes().find(r => r.id === 'view:' + topics[data.topic]));
        if (dest) btns.push(dest);
      }
      btns.push(searchBtn(query));
      pushTurn(text, [h('h2.sc-h', head), h('p.sc-d', data.answer), h('div.sc-stack', btns)], { rests, kind: 'ai' });
    } catch (_) {
      if (request === ctl && !bar.hidden) {
        sayInfo(text, 'AI unavailable', 'Local commands still work.', [h('div.sc-stack', searchBtn(query))]);
      }
    } finally {
      clearTimeout(timer);
    }
  }

  function unfamiliar(text, query, state, routes) {
    const kept = service() && keptHere(text);
    if (service() && !kept && !/^(?:please )?(?:find|search|look up|go to|take me to)\b/.test(actions.norm(text))) {
      return cloud(text, query, state);
    }
    const stack = h('div.sc-stack', searchBtn(query), makeBtn('All actions', () => suggest(true)));
    const nodes = infoNodes('Find in the planner', text, [
      kept ? h('p.sc-d', 'Not sent to Scout’s AI: customers, their orders and prices stay in the planner.') : null,
      stack,
    ]);
    pushTurn(text, nodes);
    const ctl = (request = new AbortController());
    root.LRFRiverNav.suggest(root.LanguageModel, text, routes, ctl.signal).then(id => {
      if (id && !ctl.signal.aborted && fresh(state)) {
        const dest = routeBtn(routes.find(r => r.id === id));
        if (dest) stack.append(dest);
      }
    });
  }

  function briefing(opts, state, offset = 0, list = opts.list, q = null) {
    if (!fresh(state)) return stale(q);
    const route = 'tasks:' + opts.when + ':' + opts.scope;
    if (!F.riverRoutes().some(r => r.id === route)) return sayInfo(q, 'Tasks are unavailable.');
    const dayMod = root.LRFScoutDay;
    const data = dayMod.read(opts);
    const page = dayMod.page(data, offset);
    const sub = data.count + (data.done ? ' · ' + data.done + ' done' : '') + (data.late ? ' · ' + data.late + ' earlier' : '');
    const nodes = infoNodes(data.heading, sub);
    const btns = [];
    let speaking = null;
    const play = () => {
      if (!fresh(state)) return stale(null);
      if (speaking.textContent === 'Stop') return dayMod.stop();
      dayMod.speak(list && page.items.length ? page.speech : data.summary, speaking);
    };
    speaking = makeBtn('Listen', play);
    btns.push(speaking);
    if (list) {
      for (const item of page.items) {
        nodes.push(h('div.sc-row-main', h('b', item.title), h('div.sc-d', item.detail)));
      }
      if (page.more) btns.push(makeBtn('Next jobs', () => briefing(opts, state, offset + 3, true, null)));
      if (offset) btns.push(makeBtn('Previous jobs', () => briefing(opts, state, offset - 3, true, null)));
      if (opts.when !== 'today' || opts.scope !== 'all') {
        btns.push(makeBtn('Day at a glance', () => briefing(opts, state, 0, false, null)));
      }
    } else {
      for (const group of data.groups) {
        const label = group.id === 'field' ? 'Field' : 'Nursery';
        btns.push(
          makeBtn(label + ' · ' + group.rows.length, () => briefing({ ...opts, scope: group.id }, state, 0, true, null), {
            detail: [...new Set(group.rows.map(t => t.title))].slice(0, 3).join(' · '),
          })
        );
      }
      if (data.rows.length) btns.push(makeBtn('Read my tasks', () => briefing(opts, state, 0, true, null)));
    }
    btns.push(makeBtn('Open Tasks', () => (fresh(state) ? go(route) : stale(null))));
    nodes.push(h('div.sc-stack', btns));
    pending = null;
    if (q == null) updateTurn(nodes, { kind: 'day' });
    else pushTurn(q, nodes, { kind: 'day' });
    box.blur();
    play();
  }

  function grow(req, state, id, date, q = null) {
    if (!fresh(state)) return stale(q);
    let data;
    try {
      data = root.LRFScoutGrow.read(req, A, id, date);
    } catch {
      return sayInfo(q, 'Check the crop plan', 'I could not read the house. Review the planting and try again.');
    }
    growing = true;
    pending = null;
    const nodes = [h('h2.sc-h', data.title)];
    for (const line of data.lines) nodes.push(h('p.sc-d', line));
    const btns = [];
    for (const opt of data.options || []) {
      btns.push(
        makeBtn(opt.label, () =>
          grow({ ...req, today: !opt.date && req.today, index: opt.index ?? req.index }, state, opt.id, opt.date, null)
        )
      );
    }
    const route = F.riverRoutes().find(r => r.id === 'view:' + data.page);
    if (route) {
      const onMap = data.page === 'map' && data.day && data.day !== E.d2s(A.state.date);
      if (!onMap || Number(data.day.slice(0, 4)) === A.planYear()) {
        btns.push(
          makeBtn('Open ' + route.name + (onMap ? ' · ' + data.day : ''), () => {
            if (!fresh(state)) return stale(null);
            if (onMap) A.setDate(E.s2d(data.day));
            go(route.id);
          })
        );
      }
    }
    if (btns.length) nodes.push(h('div.sc-stack', btns));
    if (q == null) updateTurn(nodes, { kind: 'grow' });
    else pushTurn(q, nodes, { kind: 'grow' });
    box.blur();
  }

  async function runQuery(raw) {
    const text = String(raw || '').trim();
    if (!text) return;
    const previous = pending;
    box.value = '';
    clearSuggestions();
    update();
    stopVoice?.();
    stopWork();
    if (!A.state.ready || A.state.unreadable) {
      return sayInfo(text, 'Open a readable plan first');
    }
    const state = stamp();
    const q = actions.norm(text);
    if (q === 'cancel') return close();
    if (previous && !fresh(previous)) return stale(text);
    if (previous && /^(?:yes|confirm|save|ok|do it)$/.test(q)) return review(previous.draft, previous, null);

    // Local "what's next?" runs ahead of LRFScoutDay, which otherwise matches "whats next".
    const qClean = q.replace(/^(?:hey )?scout /, '').replace(/^please /, '').replace(/ please$/, '');
    if (!previous && /^(?:whats|what is) next$|^(?:next|upcoming) jobs?$/.test(qClean)) {
      const nodes = answerLocal('next', subj);
      return pushTurn(text, nodes, { rests: RESTS.next, kind: 'local' });
    }

    const insight = root.LRFScoutGrow.request(text);
    if (insight && !previous) return grow(insight, state, undefined, undefined, text);
    const daily = root.LRFScoutDay.request(text);
    if (
      !previous &&
      (isNeedsAsk(qClean) || (daily && daily.when === 'today' && daily.scope === 'all' && !daily.list))
    ) {
      if (A.stockBlock() && F.riverRoutes().some(r => r.id === 'view:seeds')) {
        showTransient(infoNodes('Checking seed inventory…'));
        const ctl = (request = new AbortController());
        await A.loadInventory();
        if (ctl.signal.aborted) return;
        if (!fresh(state)) return stale(text);
        needsCache = null;
      }
      const k = needsNow();
      applyRing(k.hot);
      return pushTurn(text, renderNeeds(k), { rests: RESTS.needs, kind: 'local' });
    }
    if (daily && !previous) return briefing(daily, state, 0, daily.list, text);

    const target = root.LRFRiverNav.request(text);
    const routes = F.riverRoutes();
    const route = routes.find(r => r.id === target.id || actions.norm(r.name) === actions.norm(target.query));
    if (route) return go(route.id);

    if (
      /\b(?:invoice|invoices|email|send|approve|charge|pay|turn on|turn off|pump|valve|controller|irrigate|run irrigation|start watering|delete|erase)\b/.test(
        q
      ) ||
      /^(?:text|message|call|phone|notify|tell) (?!me\b|us\b|out\b|the crew\b|my crew\b)/.test(q) ||
      /^(?:turn|crank|raise|lower|set|open|close|start|stop|run) .*\b(?:heat|heaters?|heating|vents?|fans?|louvers?|drip|thermostat|boiler)\b/.test(q) ||
      /^(?:turn|crank|raise|lower|set) (?:the )?(?:house|greenhouse|tunnel|glass house|plug house)\b.*\b(?:up|down|to \d+|\d+ ?(?:degrees?|f))\b/.test(q)
    ) {
      const dest = routeBtn(routes.find(r => r.id === (/water|valve|pump|irrigat|controller/.test(q) ? 'view:water' : 'view:orders')));
      return sayInfo(text, 'No action taken', 'Use the planner controls for this request.', dest ? [h('div.sc-stack', dest)] : []);
    }

    if (actions.verb(text) === 'menu') {
      pending = null;
      suggest(true);
      return;
    }

    if (['undo', 'redo'].includes(actions.verb(text))) {
      const undoBtn =
        q.startsWith('undo') && lastStep && A.state.undo.at(-1) === lastStep
          ? h('div.sc-stack', makeBtn('Undo ' + lastStep.label, () => undo(lastStep)))
          : null;
      return sayInfo(text, 'Recent changes', 'Use the planner’s history for other changes.', undoBtn ? [undoBtn] : []);
    }

    const read = root.LRFRiver.parse(text);
    let draft = actions.parse(text);
    if (!draft && previous && !read) draft = actions.revise(previous.draft, text, previous.info);
    if (draft?.kind === 'done' || draft?.kind === 'count' || read?.name === 'seed_stock') {
      showTransient(infoNodes('Checking seed inventory…'));
      const ctl = (request = new AbortController());
      await A.loadInventory();
      if (ctl.signal.aborted) return;
      if (!fresh(state)) return stale(text);
    }
    if (draft) return review(draft, state, text);
    if (read?.name === 'seed_stock') {
      const rows = root.LRFRiver.results(F.river.call(read.name, read.args));
      const nodes = [h('h2.sc-h', 'Seed stock')];
      for (const row of rows) {
        nodes.push(h('div.sc-row-main', h('b', row.name), h('div.sc-d', row.detail)));
      }
      return pushTurn(text, nodes, { rests: RESTS.seed, kind: 'local' });
    }

    // Subject follow-ups and local engine Q&A (Rules 2, 4, 5).
    if (!previous) {
      const eng = A.seenEngine();
      const curAnchor = anchor?.plan === state.plan ? anchor.id : subj?.b?.id || null;
      const spotted = root.LRFRiverWalk.spot(text, eng, curAnchor);
      if (spotted?.gap) {
        return sayInfo(text, 'I don’t have that', spotted.message);
      }
      const matched = spotted?.only
        ? { kind: intent || 'ready', cropHint: '' }
        : matchLocalIntent(spotted ? spotted.rest : qClean);
      if (matched) {
        const localKind = matched.kind;
        const cropHint = matched.cropHint;
        let subject = null;
        if (spotted?.bed) {
          subject = subjOfBed(spotted.bed, eng, cropHint, !!cropHint);
          if (!subject) {
            return sayInfo(
              text,
              `No ${cropHint} in ${bedLabel(eng, spotted.bed)}`,
              'Nothing by that name is planned in this bed.'
            );
          }
          adoptSubj(subject, true);
        } else {
          const openSubj = subj || seen();
          if (cropHint && !(openSubj?.r && matchesCropHint(eng, openSubj.p, openSubj.r, cropHint))) {
            subject = null;
          } else {
            subject = openSubj;
            if (subject && !subj) adoptSubj(subject, false);
          }
        }
        if (!cropHint || subject) {
          if (['ready', 'seed', 'after', 'plants'].includes(localKind)) intent = localKind;
          if (localKind === 'seed' && subject?.r) {
            showTransient(infoNodes('Checking seed inventory…'));
            const ctl = (request = new AbortController());
            await A.loadInventory();
            if (ctl.signal.aborted) return;
            if (!fresh(state)) return stale(text);
          }
          const nodes = answerLocal(localKind, subject);
          if (nodes) return pushTurn(text, nodes, { rests: RESTS[localKind] || '', kind: 'local' });
        }
      }
    }

    if (routes.some(r => r.id === 'view:map')) {
      const eng = A.seenEngine();
      const bed = root.LRFRiverWalk.resolve(text, eng, anchor?.plan === state.plan ? anchor.id : null, A.state.date);
      if (bed?.gap) return sayInfo(text, 'I don’t have that', bed.message);
      if (bed?.gardens) {
        const btns = bed.gardens.map(name => makeBtn(name, () => runQuery(name + ' bed ' + bed.bed)));
        return sayInfo(text, 'Which garden?', bed.message, [h('div.sc-stack', btns)]);
      }
      if (bed?.id) {
        const bedObj = eng.bedOf(bed.id);
        if (bedObj) adoptSubj(subjOfBed(bedObj, eng), true);
        const nodes = [h('h2.sc-h', bed.name), h('p.sc-d', bed.detail)];
        for (const line of bed.lines) nodes.push(h('p.sc-d', line));
        nodes.push(
          h(
            'div.sc-acts',
            makeBtn(
              'Show on Map',
              () => {
                if (!fresh(state)) return stale(null);
                go('view:map');
                root.LRFCard.openBedFromMap(bed.id);
              },
              { small: true }
            )
          )
        );
        return pushTurn(text, nodes, { rests: 'The plan for this bed', kind: 'walk' });
      }
    }

    unfamiliar(text, target.query, state, routes);
  }

  async function submit() {
    return runQuery(box.value);
  }

  // ── voice input (unchanged privacy & cancellation rules) ──
  function micOn(on) {
    icon('mic', on ? 'stop' : 'mic');
    get('mic').setAttribute('aria-pressed', String(on));
    get('mic').setAttribute('aria-label', on ? 'Stop listening' : 'Speak to Scout');
  }

  function meanwhile(title, note, extra = []) {
    stopWork();
    showTransient(infoNodes(title, note, extra));
  }

  function heard(text) {
    stopWork();
    transient = null;
    clearSuggestions();
    box.value = text;
    update();
    render(false);
    box.focus();
    if (box.scrollWidth > box.clientWidth) {
      meanwhile('Check the words, then send', text);
    }
  }

  const SPOKEN = 'lrf-scout-clips';
  let agreed = false;
  let writing = null;

  function speakAway(note) {
    if (!service() || !root.LRFRiverWalk.canRecord()) return meanwhile('On-device speech unavailable', note);
    try {
      agreed = agreed || root.localStorage.getItem(SPOKEN) === 'yes';
    } catch {}
    if (agreed) return record();
    const agreeBtn = makeBtn('Use the microphone', () => {
      agreed = true;
      try {
        root.localStorage.setItem(SPOKEN, 'yes');
      } catch {}
      record();
    });
    meanwhile(
      'Speak to Scout on this device?',
      'This device can’t write down speech by itself. A recording of what you say goes to your farm’s own cloud account to be written down, and isn’t kept. Scout asks this once.',
      [h('div.sc-stack', agreeBtn)]
    );
  }

  const comeBack = () => meanwhile('Speech is ready', 'Press the microphone to speak.');

  function record() {
    if (document.hidden) return comeBack();
    meanwhile('Starting the microphone…');
    micOn(true);
    stopVoice = root.LRFRiverWalk.record(
      () => meanwhile('Listening…', 'Press the square when you have finished. Up to 20 seconds.'),
      writeDown,
      reason => {
        stopVoice = null;
        micOn(false);
        if (reason) meanwhile('Microphone off', reason);
        else resetBody();
      }
    );
  }

  async function writeDown(clip) {
    const s = service();
    if (bar.hidden) return;
    if (!s) return meanwhile('Speech unavailable', 'Type your request here.');
    if (!clip.size) return meanwhile('No words heard', 'Press the microphone to try again, or type your request.');
    meanwhile('Writing it down…');
    const ctl = (request = writing = new AbortController());
    const timer = setTimeout(() => ctl.abort(), 45000);
    try {
      const res = await fetch(s.base + '/listen', {
        method: 'POST',
        signal: ctl.signal,
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        headers: { Authorization: 'Bearer ' + s.key, 'Content-Type': clip.type },
        body: clip,
      });
      const data = await res.json();
      if (request !== ctl) return;
      if (ctl.signal.aborted) throw Error();
      if (res.status === 429) return meanwhile('Daily AI limit reached', 'Type your request here.');
      if (res.status === 413 || res.status === 422) return meanwhile('Try a shorter request');
      if (!res.ok || typeof data.text !== 'string') throw Error();
      if (!data.text) return meanwhile('No words heard', 'Press the microphone to try again, or type your request.');
      heard(data.text);
    } catch (_) {
      if (request === ctl && !bar.hidden) {
        meanwhile('Speech unavailable', 'Type your request here, or try again in a moment.');
      }
    } finally {
      clearTimeout(timer);
    }
  }

  async function listen() {
    if (stopVoice) return (stopVoice.finish || stopVoice)();
    if (request && request === writing) return;
    const Recognition = root.SpeechRecognition || root.webkitSpeechRecognition;
    stopWork();
    const ctl = (request = new AbortController());
    const ready = await root.LRFRiverWalk.state(Recognition);
    if (ctl.signal.aborted) return;
    if (ready === 'downloadable' || ready === 'downloading') {
      meanwhile(
        'Getting speech ready…',
        'First time on this computer only. Chrome is adding English speech, so Scout can listen without sending anything.'
      );
      const wait = (request = new AbortController());
      const ok = await root.LRFRiverWalk.install(Recognition);
      if (wait.signal.aborted || bar.hidden) return;
      if (ok && document.hidden) return comeBack();
      return ok ? listen() : speakAway('Chrome could not add English speech. Type your request here, or use your computer’s own dictation.');
    }
    if (ready !== 'available') return speakAway('Type your request here, or use your device’s own dictation.');
    micOn(true);
    stopVoice = root.LRFRiverWalk.listen(
      Recognition,
      text => {
        stopVoice();
        if (text.length > box.maxLength) return meanwhile('Try a shorter request');
        heard(text);
      },
      reason => {
        stopVoice = null;
        micOn(false);
        if (reason) meanwhile('Microphone off', reason);
      }
    );
  }

  function init() {
    icon('voice', 'mic');
    icon('mic', 'mic');
    icon('send', 'send');
    icon('close', 'close');
    subjClear.replaceChildren(makeSvg('close'));
    const markSvg = get('mark').querySelector('svg');
    if (markSvg) {
      const clone = markSvg.cloneNode(true);
      clone.removeAttribute('width');
      clone.removeAttribute('height');
      crest.replaceChildren(clone);
    }
    get('mark').onclick = () => (bar.hidden ? open(false) : close(true));
    get('voice').onclick = () => {
      open(false);
      listen();
    };
    get('mic').onclick = listen;
    get('close').onclick = () => close(true);
    subjClear.onclick = () => {
      subj = null;
      intent = null;
      anchor = null;
      if (A.state.sel) {
        selecting = true;
        try {
          A.select(null);
        } finally {
          selecting = false;
        }
      }
      render(false);
    };
    box.oninput = () => {
      stopVoice?.();
      suggest();
    };
    get('bar').onsubmit = event => {
      event.preventDefault();
      submit();
    };
    document.addEventListener(
      'keydown',
      e => {
        if (e.altKey && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
          e.preventDefault();
          if (bar.hidden) open(true);
          else close(true);
        } else if (!bar.hidden && e.key === 'Escape' && !document.querySelector('dialog[open]')) {
          e.preventDefault();
          e.stopPropagation();
          close(true);
        }
      },
      true
    );
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopVoice?.();
        root.LRFScoutDay.stop();
      }
    });
    A.on('sel', () => {
      if (bar.hidden || selecting) return;
      const next = seen();
      if (!sameSubj(next, subj)) {
        subj = next;
        anchor = subj?.b ? { plan: A.state.plan, id: subj.b.id } : null;
        turns = [];
        transient = null;
        pending = null;
        intent = null;
        clearSuggestions();
        render(false);
        if (subj?.b && A.state.view === 'map' && !isPhone()) revealOnMap(subj);
      } else {
        place();
      }
    });
    A.on('plan', () => {
      root.LRFScoutDay.stop();
      needsCache = null;
      const nextKey = planIdentity();
      const nextChangeAt = A.lastChange()?.at || 0;
      const changedHands =
        A.state.unreadable ||
        nextKey !== sessionPlanKey ||
        (A.state.plan !== lastPlan && nextChangeAt === lastChangeAt && A.state.undo.length === 0);
      lastPlan = A.state.plan;
      lastChangeAt = nextChangeAt;
      sessionPlanKey = nextKey;
      if (bar.hidden) {
        scheduleRing();
        return;
      }
      if (changedHands) {
        turns = [];
        transient = null;
        pending = null;
        intent = null;
        anchor = null;
        growing = false;
        clearSuggestions();
        subj = seen();
        render(false);
        return;
      }
      if (growing) {
        growing = false;
        turns = turns.filter(t => t.kind !== 'grow');
        transient = null;
      }
      if (subj) {
        const eng = A.seenEngine();
        subj = subj.p ? subjOfPlanting(eng.planting(subj.p.id), eng) : subjOfBed(eng.bedOf(subj.b.id), eng);
      }
      render(false);
    });
    A.on('date', () => {
      root.LRFScoutDay.stop();
      if (bar.hidden) return;
      if (growing) {
        growing = false;
        turns = turns.filter(t => t.kind !== 'grow');
        transient = null;
      }
      render(false);
    });
    A.on('view', () => {
      if (!bar.hidden) place();
    });
    root.addEventListener('resize', place);
    root.visualViewport?.addEventListener('resize', place);
    scheduleRing();
  }

  root.LRFRiverBar = { init };
})(window);
