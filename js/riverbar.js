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
    harvest: 'pick',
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
    ['Correct a harvest', 'The basil was 5 lb, not 3'],
    ['Count seed stock', 'Count '],
    ['Complete a task', 'I sowed '],
    ['Move a task', 'Delay sow '],
    ['Skip a task', 'Skip sow '],
    ['Add a task note', 'Task note sow '],
    ['Add a Walk job', 'Remind me to check '],
    ['Edit a planting', 'Set planting length in '],
    ['Move a planting', 'Move it a week later'],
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
  let lastPick = null;   // the harvest saved here last: what "it" is when an amount is put right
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
  let turnSeq = 0;
  let placing = false;

  const VOICE_CONFIRMABLE = new Set(['harvest', 'count', 'done', 'amend']);
  const SPOKEN_SMALL = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
  };
  const SPOKEN_TENS = {
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
  };
  const SPOKEN_NUMS = {
    zero: 0,
    ...SPOKEN_SMALL,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    ...SPOKEN_TENS,
  };
  const SMALL_RE = Object.keys(SPOKEN_SMALL).join('|');
  const ONES_RE = Object.keys(SPOKEN_NUMS)
    .filter(k => !Object.hasOwn(SPOKEN_TENS, k))
    .join('|');
  const TENS_RE = Object.keys(SPOKEN_TENS).join('|');
  const UNDER_100_RE = `(?:(?:${TENS_RE})(?:[\\s-]+(?:${SMALL_RE}))?|${ONES_RE})`;
  const CARDINAL_WORDS_RE = `(?:(?:a|${SMALL_RE})\\s+hundred(?:(?:\\s+and)?\\s+${UNDER_100_RE})?|${UNDER_100_RE})`;
  const CARDINAL_RE = `(?:${CARDINAL_WORDS_RE}|\\d+)`;
  const PRIOR_NUM_RE = new RegExp(
    `(?:^|[\\s,-])(?:\\d+|${Object.keys(SPOKEN_NUMS).join('|')}|hundred|thousand|million|dozen|couple|few|several|half|quarter)[\\s-]+$|\\d+\\.$`,
    'i'
  );
  const NEXT_NUM_RE = new RegExp(
    `^[\\s-]+(?:\\d+|${Object.keys(SPOKEN_NUMS).join('|')}|hundred|thousand|million|dozen|half|quarter)\\b`,
    'i'
  );
  const FRACTION_RE = new RegExp(`\\b(${CARDINAL_RE})\\s+and\\s+((?:a\\s+)?half|(?:a\\s+)?quarter|three\\s+quarters?)\\b`, 'gi');
  const HALF_UNIT_RE = /\b(?:a\s+)?half\s+(?:a\s+|an\s+)?(pound|lb|gram|g|pint|quart)\b/gi;
  const PRIOR_AND_RE = /\band[\s-]+$/i;

  function parseCardinal(phrase) {
    const s = String(phrase || '').trim().toLowerCase();
    if (/^\d+$/.test(s)) return Number(s);
    const m = s.match(new RegExp(`^(?:(a|${SMALL_RE})\\s+hundred(?:\\s+and)?(?:\\s+(.+))?|(.+))$`));
    if (!m) return NaN;
    let total = 0;
    if (m[1]) total += (m[1] === 'a' ? 1 : SPOKEN_SMALL[m[1]]) * 100;
    const rest = (m[2] || m[3] || '').trim();
    if (!rest) return m[1] ? total : NaN;
    if (Object.hasOwn(SPOKEN_NUMS, rest)) return total + SPOKEN_NUMS[rest];
    const parts = rest.split(/[\s-]+/).filter(Boolean);
    if (parts.length === 2 && Object.hasOwn(SPOKEN_TENS, parts[0]) && Object.hasOwn(SPOKEN_SMALL, parts[1])) {
      return total + SPOKEN_TENS[parts[0]] + SPOKEN_SMALL[parts[1]];
    }
    return NaN;
  }

  function spokenNumbers(text) {
    const src = String(text || '');
    const out = src
      .replace(FRACTION_RE, (match, numStr, frac, offset, whole) => {
        const before = whole.slice(0, offset);
        const after = whole.slice(offset + match.length);
        if (PRIOR_NUM_RE.test(before) || NEXT_NUM_RE.test(after)) return match;
        const base = parseCardinal(numStr);
        if (!Number.isFinite(base)) return match;
        const add = /three/i.test(frac) ? 0.75 : /quarter/i.test(frac) ? 0.25 : 0.5;
        return String(base + add);
      })
      .replace(HALF_UNIT_RE, (match, unit, offset, whole) => {
        const before = whole.slice(0, offset);
        if (PRIOR_NUM_RE.test(before) || PRIOR_AND_RE.test(before)) return match;
        return '0.5 ' + unit;
      });
    return out;
  }

  const isPhone = () => innerWidth <= 700 || document.body.classList.contains('phone');
  const todayDate = () => E.s2d(A.today());
  const day = d => (E.validDate(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
  const fullDate = d => (E.validDate(d) ? d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : '');
  const n0 = v => Math.round(v).toLocaleString('en-US');
  const many = (n, one, more) => `${n0(n)} ${n === 1 ? one : more || one + 's'}`;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const Say = root.LRFScoutWords;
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
    const cls = (opts.primary ? 'btn primary river-confirm' : opts.quiet ? 'btn quiet' : 'btn') + (opts.small ? ' small' : '');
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

  /** Once more when the page has drawn what was just picked: its card can open, close or change its width after Scout has heard of it. */
  function placeAfter() {
    place();
    requestAnimationFrame(place);
  }

  function revealOnMap(s) {
    if (!s?.b || !A.onMap() || isPhone()) return;
    place();
    root.LRFMapPage.reveal(s.b.id);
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
  /** The card of what is picked, standing open on the Timeline or the Map, or null. */
  function openCard() {
    if (A.state.view === 'timeline') return document.querySelector('.stage > .lrf-card:not(.leaving), #tlSide:not([hidden])');
    return root.LRFMapPage.showing() && root.LRFMapPage.acts()?.face() ? document.querySelector('.np-drawer') : null;
  }

  function place() {
    if (bar.hidden) return;
    if (isPhone()) {
      bar.style.right = '';
      bar.style.top = '';
      bar.style.maxHeight = '';
      return;
    }
    // Where the card comes to rest, not where it is while it slides in: its place in the page leaves the slide out.
    const open = innerWidth >= 820 && openCard(), frame = open && open.offsetParent;
    const left = frame ? frame.getBoundingClientRect().left + frame.clientLeft + open.offsetLeft : 0;
    bar.style.right = left ? Math.round(innerWidth - left + 12) + 'px' : '';
    const header = document.querySelector('header.np-bar');
    const top = header ? Math.max(56, Math.round(header.getBoundingClientRect().bottom + 12)) : 74;
    bar.style.top = top + 'px';
    bar.style.maxHeight = Math.max(200, innerHeight - top - 12) + 'px';
  }

  function openTasks() {
    return root.LRFSowView.standing()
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
      seedEngine: root.LRFSowView ? root.LRFSowView.sowingEngine() : eng,
      today,
      tasks: root.LRFSowView ? root.LRFSowView.standing() : [],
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

  /** The move offered for the planting at the top: to its first safe day where it goes in early, else a week later. */
  function movePill() {
    const eng = A.seenEngine(), { p, r } = subj;
    if (!E.validDate(r.field) || actions.staysPut(p, r, eng)) return 'How many plants?';
    const soon = root.LRFScoutNeeds.earlyOf(eng, p, r, A.today());
    const safe = soon && soon.day === E.d2s(r.field) ? E.s2d(soon.to) : null;
    return safe && safe.getFullYear() === A.planYear() ? `Move to ${day(safe)}` : 'A week later';
  }

  function pillList() {
    if (transient || (pending && !(pending.draft.kind === 'move' && pending.info.apply))) return [];
    const base = subj?.r
      ? ['When is it ready?', 'Enough seed?', 'What comes after?', movePill()]
      : turns.length
        ? ['What needs me?', 'Which beds are open?']
        : ['Which beds are open?', 'What’s next?'];
    const asked = turns.at(-1)?.q?.toLowerCase();
    return base.filter(p => p.toLowerCase() !== asked);
  }

  // Her own voice is made by the farm's service. A customer or a price never goes there: the device's voice says those.
  function aloud(text, opts) {
    const s = A.state.plan ? voice() : null;
    const whole = Array.isArray(text) ? text.map(p => p.own ?? p).join(' ') : text;
    root.LRFScoutDay.speak(text, { ...opts, service: s && !keptHere(whole) ? s : null });
  }

  function speakTurn(t, opts = {}) {
    if (!t?.speech || bar.hidden) return;
    stopVoice?.();
    aloud(t.speech, {
      control: t.listenBtn || null,
      token: t.id,
      quiet: opts.quiet !== false,
      onStart: opts.onStart,
      onDone: opts.onDone,
    });
  }

  function makeListenBtn(t) {
    if (!t?.speech) return null;
    const dayMod = root.LRFScoutDay;
    const active = dayMod.currentToken() === t.id;
    const btn = h(
      'button.btn.quiet.small.sc-listen',
      { type: 'button', dataset: { hook: 'scout-listen' } },
      active ? 'Stop' : 'Listen'
    );
    btn.onclick = () => {
      if (!btn.isConnected || bar.hidden) return;
      stopVoice?.();
      dayMod.prepare();
      if (dayMod.currentToken() === t.id) return dayMod.stop();
      if (t.onListen) return t.onListen(btn);
      aloud(t.speech, { control: btn, token: t.id, quiet: false });
    };
    t.listenBtn = btn;
    if (active) dayMod.setControl(t.id, btn);
    return btn;
  }

  function renderTurnOpen(t, cls) {
    const listenBtn = makeListenBtn(t);
    const foot = t.rests || listenBtn
      ? h('div.sc-foot', t.rests ? h('div.sc-rest', t.rests) : null, listenBtn)
      : null;
    return h(
      'div.' + cls,
      t.q ? h('div.sc-said', t.q) : null,
      h('div.sc-ans', t.nodes),
      foot
    );
  }

  /** "Moved." is read from the planner's own history: the step is there and last, there and no longer last, or taken back. */
  function readMoves() {
    for (const { moved } of turns) {
      if (!moved) continue;
      // Another device's change to the same planting is kept by an Undo, so the day it stands on says whether it went back.
      moved.end = A.state.undo.includes(moved.step) ? '' : moved.end || (moved.back() ? 'Put back.' : 'Another device has changed it since, so it stays.');
      moved.said.textContent = moved.end || 'Moved.';
      moved.undo.hidden = A.state.undo.at(-1) !== moved.step;
    }
  }

  function render(scrollToEnd = false) {
    if (bar.hidden) return;
    readMoves();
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
      t.nodes = t.nodes.filter(n => !n.classList?.contains('sc-stack') && !n.classList?.contains('sc-press'));
      t.kind = 'info';
    }
  }

  // Whatever takes a review's place on the screen ends it: a "yes" is only ever about the review on the screen.
  function pushTurn(q, nodes, opts = {}) {
    transient = null;
    if (opts.kind !== 'review') pending = null;
    disarmOldReviews();
    for (const t of turns) t.shut = true;
    const turn = {
      id: ++turnSeq,
      q: q || '',
      nodes: nodes.filter(Boolean),
      rests: opts.rests || '',
      speech: opts.speech || '',
      onListen: opts.onListen || null,
      listenBtn: null,
      shut: false,
      kind: opts.kind || 'info',
      asked: !!q && ANSWERED.has(opts.kind),   // settled here: a button in an older turn can write its answer over this one
      bed: opts.bed || null,
      moved: opts.moved || null,
    };
    turns.push(turn);
    if (turns.length > 4) turns = turns.slice(-4);
    render(true);
    if (opts.spoken && turn.speech) {
      speakTurn(turn, { quiet: true, onStart: opts.onSpeakStart, onDone: opts.onSpeakDone });
    }
    return turn;
  }

  function updateTurn(nodes, opts = {}) {
    transient = null;
    if (!turns.length) return pushTurn('', nodes, opts);
    if (opts.kind !== 'review') pending = null;
    const cur = turns.at(-1);
    cur.id = ++turnSeq;
    cur.nodes = nodes.filter(Boolean);
    cur.moved = opts.moved || null;
    if (opts.rests !== undefined) cur.rests = opts.rests;
    if (opts.speech !== undefined) cur.speech = opts.speech;
    if (opts.onListen !== undefined) cur.onListen = opts.onListen;
    if (opts.kind) cur.kind = opts.kind;
    if (opts.kind === 'review') cur.asked = false;   // a pick the AI helped to read is something told after all
    render(true);
    if (opts.spoken && cur.speech) {
      speakTurn(cur, { quiet: true, onStart: opts.onSpeakStart, onDone: opts.onSpeakDone });
    }
    return cur;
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
    const speech = opts.speech !== undefined ? opts.speech : note || title || '';
    const nextOpts = { ...opts, speech };
    if (q == null) updateTurn(nodes, nextOpts);
    else pushTurn(q, nodes, nextOpts);
  }

  function update() {
    get('send').hidden = !box.value.trim();
    get('mic').hidden = !get('send').hidden;
  }

  function open(viaKeyboard = false) {
    root.LRFScoutGuide.pause();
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
    if (subj?.b && A.onMap() && !isPhone()) revealOnMap(subj);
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
    bar.style.right = '';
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
          detail: service() && 'What the planner can’t answer goes to Anthropic, with your last two questions and only the farm records it needs.',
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
      (s.map === +A.state.date || s.draft?.kind === 'move') && // the map slides to the bed being moved, and a move doesn't read its day
      s.day === A.today() &&
      s.source === A.linkService()?.base &&
      A.state.ready &&
      !A.state.unreadable
    );
  }

  const stale = (q, opts = {}) =>
    sayInfo(q ?? null, 'The plan or date changed', 'Ask again to review the current values.', [], { ...opts, speech: 'The plan has changed since you asked. Ask me again.' });

  function rowValue(rows, key) {
    const hit = (rows || []).find(r => r[0] === key);
    return hit ? hit[1] : '';
  }

  function reviewSpeech(draft, info) {
    if (info.slot) {
      if (info.slot === 'bed') return { text: 'Which bed?', listenAfter: true, confirmable: false };
      if (info.slot === 'pick' && draft.kind === 'harvest' && info.choices?.length > 1) {
        const locs = new Set(info.choices.map(c => String(c.detail || '').split(' · ')[0]).filter(Boolean));
        if (locs.size > 1) return { text: 'Which bed?', listenAfter: true, confirmable: false };
      }
      return { text: Say.which(info.heading || 'Which one do you mean?'), listenAfter: true, confirmable: false };
    }
    if (!info.apply) {
      return { text: info.say || info.hint || info.heading || '', listenAfter: false, confirmable: false };
    }
    if (info.move) {
      const { from, to } = info.move, iso = d => (E.validDate(d) ? E.d2s(d) : ''), v = A.seenEngine().variety(to.planting.varietyId);
      const text = Say.moves({ what: Say.kind(v?.name, to.c.name), from: iso(from.field), to: iso(to.field), was: iso(from.first), first: iso(to.first), warn: info.warning }, A.today());
      return { text, listenAfter: false, confirmable: false };
    }
    if (info.amend) return { text: Say.amended(info.amend, A.today()), listenAfter: true, confirmable: true };
    const rows = info.rows || [], [first = [], second = [], third = []] = rows;
    const today = A.today(), warn = info.does ? root.LRFScoutGuide.warned(info).say : info.warning;
    const dayIn = label => (E.validDate(new Date(label)) ? E.d2s(new Date(label)) : '');
    const yes = text => ({ text, listenAfter: true, confirmable: true });
    if (draft.kind === 'harvest') {
      return yes(Say.picked({ amount: rowValue(rows, 'Marketable'), variety: first[0], product: first[1], where: rowValue(rows, 'Location'), day: dayIn(rowValue(rows, 'Picked')), warn }, today));
    }
    if (draft.kind === 'count') {
      // the count replaces one lot's figure, so a lot with a number is always named
      return yes(Say.counted({ amount: rowValue(rows, 'New count'), variety: first[0], lot: /^Lot /.test(first[1]) ? first[1].slice(4) : '', warn }));
    }
    if (draft.kind === 'done') {
      const [title, name = ''] = first[0].split(' · ');
      return yes(Say.finished({ title, name, where: third[1], sow: third[0] === 'For', plantings: parseInt(second[1], 10), due: dayIn(first[1]), day: dayIn(rowValue(rows, 'Completed')), warn: info.warning ? warn : '' }, today));
    }
    return { text: Say.changed({ kind: draft.kind, heading: info.heading, rows, warn }, today), listenAfter: false, confirmable: false };
  }

  const commitSpeech = (draft, storedFailed) =>
    storedFailed ? 'That’s in the planner, but this browser couldn’t save it. Check the farm’s page before you leave.' : Say.saved(draft.kind);

  function undo(step, opts = {}) {
    const q = opts.q ?? null;
    if (step && lastStep === step && A.undo({ forStep: step, quiet: true })) {
      lastStep = null;
      sayInfo(q, 'Change undone', '', [], { ...opts, speech: 'Okay, I’ve put it back the way it was.' });
    } else if (!step) {
      sayInfo(q, 'Nothing to undo', 'Ask Scout to save something first.', [], {
        ...opts,
        speech: 'I haven’t saved anything yet, so there’s nothing to undo.',
      });
    } else {
      sayInfo(q, 'Check Undo in the planner', 'This is no longer the last change.', [], {
        ...opts,
        speech: 'Something else has changed since then, so I can’t take that one back. You can still undo it in the planner.',
      });
    }
  }

  /** The two seasons, before and after, and the days that change (docs/design/scout-next/round-1). */
  function moveNodes(info) {
    const lines = info.rows.flatMap(([label, value]) => {
      const [was, now] = value.split(' → ');
      return [h('span', label), h('s', was), h('span', { role: 'img', 'aria-label': 'to' }, '→'), h('b', now)];
    });
    return [
      h('h2.sc-h', info.heading),
      h('div.sc-two', seasonBar(info.move.from), seasonBar(info.move.to)),
      h('div.sc-chg', lines),
      ...(info.warning ? info.warning.split('\n').map(line => h('p.sc-d', line)) : []),
    ];
  }

  /** One harvest, its amount before and after. */
  function amendNodes({ id, name, where, day: on, from, to, culls }) {
    const x = A.harvestEntries().find(e => e.id === id), eng = A.seenEngine(), of = eng.crop(x?.cropId);
    return [
      h('div.sc-pick', root.LRFThumbs.el({ varietyId: eng.planting(x?.plantingId)?.varietyId || undefined, cropId: of?.id, color: of && eng.cropColor(of), label: name, size: 112 }),
        h('div', h('h2.sc-h', name), h('p.sc-d', [where, culls ? 'culls' : '', on === A.today() ? '' : fullDate(E.s2d(on))].filter(Boolean).join(', ')),
          h('div.sc-amount', h('s', from), h('span', { role: 'img', 'aria-label': 'to' }, '→'), h('b', to)))),
    ];
  }

  function commit(previous, opts = {}) {
    // A move is shown again where it stood when anything changed since; pressed twice, the second press is nothing.
    const isMove = previous?.draft.kind === 'move';
    if (isMove && previous.consumed) return;
    if (isMove && box.value.trim()) return noteOnPending('There is more in the box. Press Enter to ask it, or clear it, then press Move it.');
    // Its card can come back after another question that was stopped, with another planting named at the top: it is asked again, under its own name.
    if (isMove && previous !== pending) return review(previous.draft, stamp(), null, opts);
    const again = () => (isMove ? review(previous.draft, stamp(), null, { ...opts, again: true }) : stale(null, opts));
    if (!previous || previous.consumed || previous !== pending || box.value.trim() || !fresh(previous)) {
      return again();
    }
    const { draft, info } = previous;
    const next = actions.plan(draft);
    if (
      !next.apply ||
      next.key !== info.key ||
      JSON.stringify(next.rows) !== JSON.stringify(info.rows) ||
      next.warning !== info.warning ||
      next.source !== info.source
    ) {
      return again();
    }
    previous.consumed = true;
    showTransient(infoNodes('Applying change…'));
    const before = A.state.undo.at(-1);
    try {
      placing = isMove;
      const result = next.apply();
      placing = false;
      const step = A.state.undo.at(-1);
      if (before === step) {
        return sayInfo(
          null,
          'Nothing changed',
          result?.refused || A.lastChange()?.text || 'Check this change in the planner.',
          [],
          { ...opts, speech: `That didn’t save. ${result?.refused || 'Take a look in the planner.'}` }
        );
      }
      if (!next.verify()) {
        return sayInfo(null, 'Check the change in the planner', 'Review the record before trying again.', [], { ...opts, speech: 'I’m not sure that saved. Check it in the planner before you try again.' });
      }
      lastStep = step;
      pending = null;
      if (isMove) {
        const said = h('b', 'Moved.'), key = makeBtn('Undo', () => A.undo({ forStep: step, quiet: true }) && render(false), { small: true });
        const back = () => A.state.engine.planting(draft.plant)?.date === step.ops[0].before.date;
        const unsaved = A.lastChange()?.stored === false;
        updateTurn([...moveNodes(info), h('div.sc-acts', said, key), unsaved && h('p.sc-d', 'Saving failed. Check the farm’s page before leaving.')], {
          kind: 'info',
          moved: { step, said, undo: key, back },
          spoken: !!opts.spoken,
          speech: commitSpeech(draft, unsaved),
        });
        return;
      }
      if (['harvest', 'amend'].includes(draft.kind)) lastPick = next.amend?.id || next.id;
      const acts = [makeBtn('Undo', () => undo(step), { small: true })];
      if (info.amend) {
        const unsaved = A.lastChange()?.stored === false;
        return updateTurn([...amendNodes(info.amend), h('div.sc-acts.sc-lead', h('b', '✓ Saved'), acts), unsaved && h('p.sc-d', 'Saving failed. Check the farm’s page before leaving.')], { kind: 'info', spoken: !!opts.spoken, speech: commitSpeech(draft, unsaved) });
      }
      const pageRoute = F.riverRoutes().find(r => r.id === 'view:' + next.page);
      if (pageRoute) acts.push(makeBtn(pageRoute.name, () => go(pageRoute.id), { small: true }));
      const storedFailed = A.lastChange()?.stored === false;
      const note = storedFailed ? 'Saving failed. Check the farm’s page before leaving.' : next.heading;
      updateTurn(infoNodes('Applied to the plan', note, [h('div.sc-acts', acts)]), {
        kind: 'info',
        spoken: !!opts.spoken,
        speech: commitSpeech(draft, storedFailed),
      });
    } catch (_) {
      placing = false;
      pending = null;
      sayInfo(null, 'Check the planner', 'I could not verify the change. Review the record before retrying.', [], { ...opts, speech: 'I’m not sure that saved. Check it in the planner before you try again.' });
    }
  }

  /** Takes the review on the screen away, with nothing changed. */
  function leaveReview() {
    pending = null;
    turns.pop();
    transient = null;
    root.LRFScoutDay.stop();
    render(false);
    box.focus();
  }

  function review(draft, state, q, opts = {}) {
    if (!fresh(state)) return stale(q, opts);
    // The planting a move is about is the one named at the top, also where it was picked from several.
    if (draft.plant && draft.kind === 'move' && subj?.p?.id !== draft.plant) {
      const eng = A.seenEngine();
      adoptSubj(subjOfPlanting(eng.planting(draft.plant), eng), true);
      state = stamp();
    }
    const info = actions.plan(draft);
    if (info.navigate) {
      close(false);
      info.navigate();
      return;
    }
    const rs = reviewSpeech(draft, info);
    pending = info.apply || info.slot
      ? { ...state, draft, info, voiceAsked: false, confirmable: rs.confirmable, consumed: false }
      : null;
    const current = pending;
    const nodes = info.move ? moveNodes(info) : info.amend ? amendNodes(info.amend) : infoNodes(info.heading, info.hint);
    if (info.move) {
      if (opts.again) nodes.splice(1, 0, h('p.sc-d', 'Something changed since you asked. This is how it stands now.'));
      nodes.push(
        h(
          'div.sc-press',
          h('div.sc-acts', makeBtn('Move it', () => commit(current), { primary: true, small: true }), makeBtn('Leave it', leaveReview, { quiet: true, small: true })),
          h('p.sc-d', 'Nothing changes until you press.')
        )
      );
    } else if (info.amend) {
      nodes.push(h('div.sc-acts.sc-lead', makeBtn(`Save ${info.amend.to}`, () => commit(current), { primary: true }), makeBtn('Leave it', leaveReview, { quiet: true })));
    } else {
      for (const [name, value] of info.rows || []) {
        nodes.push(h('div.sc-kv', h('span', name), h('b', value)));
      }
      if (info.source) nodes.push(h('div.sc-rest', info.source));
      if (info.warning) nodes.push(h('p.sc-d', info.warning));
    }
    const btns = [];
    for (const choice of info.choices || []) {
      btns.push(
        makeBtn(choice.label, () => review({ ...draft, [choice.field]: choice.value }, current, null), {
          detail: choice.detail,
        })
      );
    }
    if (info.apply && !info.move && !info.amend) {
      btns.push(makeBtn('Confirm · ' + info.heading, () => commit(current), { primary: true }));
    }
    if (current) {
      if (!info.move && !info.amend) btns.push(makeBtn('Cancel', leaveReview, { quiet: true }));
    } else {
      const page = draft.kind === 'move' ? info.page !== A.state.view && info.page : draft.kind === 'count' ? 'seeds' : draft.kind === 'planting' ? 'map' : ['harvest', 'amend'].includes(draft.kind) ? 'harvest' : 'sow';
      const fallback = routeBtn(F.riverRoutes().find(r => r.id === 'view:' + page));
      if (fallback) btns.push(fallback);
    }
    if (btns.length) nodes.push(h('div.sc-stack', btns));
    const turnOpts = {
      kind: current ? 'review' : 'info',
      speech: rs.text,
      spoken: !!opts.spoken,
      onSpeakDone: ok => {
        if (ok && current && pending === current) {
          if (rs.confirmable) current.voiceAsked = true;
          if (rs.listenAfter && !bar.hidden && !document.hidden) {
            listen({ followUp: true });
          }
        }
      },
    };
    if (q == null) updateTurn(nodes, turnOpts);
    else pushTurn(q, nodes, turnOpts);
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
          why: x.full ? 'Open all summer' : `${x.days} days from ${day(x.from)}`,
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
      const top = g[0];
      const speech = Say.gaps(
        top ? { count: g.length, longest: Say.bed(eng.gardenOf(top.b).name, String(top.b.bed)), days: top.days, full: top.full, date: top.from } : { count: 0 },
        A.today()
      );
      return { nodes: [h('h2.sc-h', head), rows.length ? h('div.sc-list', rows) : null], speech };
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
      const speech = list.length ? Say.next(list[0].t.title, list[0].t.due, A.today()) : 'There’s nothing left to do in the plan.';
      return { nodes: [h('h2.sc-h', head), rows.length ? h('div.sc-list', rows) : null, acts], speech };
    }
    if (!s?.r) {
      const msg = s ? `Nothing is planted in ${s.name}.` : 'Press a bed or a planting first, or name one.';
      return { nodes: [h('p.sc-d', msg)], speech: s ? `There’s nothing planted in ${Say.bed(eng.gardenOf(s.b).name, String(s.b.bed))}.` : 'Which bed do you mean? Press one, or tell me its name.' };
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
      const on = d => (E.validDate(d) ? E.d2s(d) : '');
      const speech = Say.ready({ what: Say.kind(v?.name, r.c.name), first: on(r.first), last: on(r.last), field: on(r.field), sow: on(r.sow) }, A.today());
      return { nodes: [h('h2.sc-h', head), seasonBar(r, true, T), det ? h('p.sc-d', det) : null], speech };
    }
    if (kind === 'plants') {
      const len = r.physicalLength || r.len || s.b.l;
      const inRow = r.inRow ?? r.c.inRow;
      const det = [len ? `${len} ft of bed` : '', inRow ? `${inRow} in. apart in the row` : ''].filter(Boolean).join(', ');
      const countTxt = many(r.plants || 0, 'plant');
      return {
        nodes: [h('h2.sc-h', countTxt), det ? h('p.sc-d', det + '.') : null],
        speech: Say.plants({ count: r.plants || 0, feet: len, apart: inRow }),
      };
    }
    if (kind === 'after') {
      if (!E.validDate(r.last)) {
        return {
          nodes: [h('h2.sc-h', 'Nothing yet'), h('p.sc-d', 'Nothing is planned after this.')],
          speech: 'Nothing’s planned after it.',
        };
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
        return {
          nodes: [
            h('h2.sc-h', `${stay.r.c.name} stays ${until}`),
            seasonBar(stay.r, true, T),
            h('p.sc-d', `In this bed from ${day(stay.r.field)}.${also}`),
          ],
          speech: Say.after({ stays: Say.crop(stay.r.c.name), until: stay.end === Infinity ? '' : stay.end, next: following[0] && Say.crop(following[0].r.c.name), day: following[0]?.r.field }, A.today()),
        };
      }
      const next = following[0];
      if (!next) {
        const free = `The bed is free from ${day(E.addDays(r.last, 1))}.`;
        return {
          nodes: [h('h2.sc-h', 'Nothing yet'), h('p.sc-d', free)],
          speech: Say.after({ free: E.addDays(r.last, 1) }, A.today()),
        };
      }
      const gap = Math.round((next.r.field - r.last) / 864e5);
      const det = `${many(gap, 'day')} after the last picking.`;
      return {
        nodes: [
          h('h2.sc-h', `${next.r.c.name}, in ${day(next.r.field)}`),
          seasonBar(next.r, true, T),
          h('p.sc-d', det),
        ],
        speech: Say.after({ next: Say.crop(next.r.c.name), day: next.r.field, gap }, A.today()),
      };
    }
    if (kind === 'seed') {
      if (!v) {
        const msg = 'No variety is chosen for this planting, so there is no seed to count.';
        return { nodes: [h('p.sc-d', msg)], speech: 'You haven’t picked a variety for that planting, so there’s no seed to count.' };
      }
      const reply = seedSummaryFor(v);
      if (reply.status === 'unavailable') {
        const msg = 'Seed counts aren’t available right now.';
        return { nodes: [h('h2.sc-h', msg)], speech: Say.stock(reply, A.today()) };
      }
      if (reply.status === 'check_lots') {
        const msg = `${v.name} has a lot record that needs attention.`;
        return { nodes: [h('h2.sc-h', 'Check the lot records in Seed library'), h('p.sc-d', msg)], speech: Say.stock({ ...reply, variety: v.name }, A.today()) };
      }
      if (reply.status !== 'stock' || !reply.summary.length) {
        const seedsAct = F.riverRoutes().some(x => x.id === 'view:seeds')
          ? h('div.sc-acts', makeBtn('Add a lot', () => go('view:seeds'), { small: true }))
          : null;
        const msg = `${v.name} has no lot in Seed library.`;
        return {
          nodes: [h('h2.sc-h', 'I don’t have a seed count for it'), h('p.sc-d', msg), seedsAct],
          speech: Say.seed(v.name, null, A.today()),
        };
      }
      const row = reply.summary.find(x => x.next && x.next.short > 0) || reply.summary.find(x => x.unit === 'seeds') || reply.summary[0];
      const speech = Say.seed(v.name, row, A.today(), true);
      const unitWord = n => (row.unit === 'g' ? `${n} g` : many(n, 'seed'));
      if (row.next && row.next.unknown) {
        const msg = `${unitWord(row.onHand)} of ${v.name} on hand.`;
        return {
          nodes: [h('h2.sc-h', 'Check the next sowing in Seed library'), h('p.sc-d', msg)],
          speech,
        };
      }
      if (row.next && row.next.short > 0) {
        const orderAct = F.riverRoutes().some(x => x.id === 'view:seeds')
          ? h('div.sc-acts', makeBtn('Order sheet', () => go('view:seeds'), { small: true }))
          : null;
        const needText = row.unit === 'g' ? `${row.next.need} g` : n0(row.next.need);
        const haveText = row.unit === 'g' ? `${row.onHand} g` : n0(row.onHand);
        const det = `${day(E.s2d(row.next.day))} needs ${needText}. You have ${haveText}.${row.onOrder ? ` ${unitWord(row.onOrder)} on order.` : ''}`;
        return {
          nodes: [
            h('h2.sc-h', `Not quite: ${unitWord(row.next.short)} short`),
            seedMeter(row.onHand, row.next.need),
            h('p.sc-d', det),
            orderAct,
          ],
          speech,
        };
      }
      const nextNote = row.next
        ? ` Next sowing ${day(E.s2d(row.next.day))} needs ${unitWord(row.next.need)}.`
        : '';
      const det = `${unitWord(row.onHand)} of ${v.name} on hand.${row.onOrder ? ` ${unitWord(row.onOrder)} on order.` : ''}${nextNote}`;
      return {
        nodes: [h('h2.sc-h', 'Yes, enough'), h('p.sc-d', det)],
        speech,
      };
    }
    return null;
  }

  // ── cloud AI (unchanged privacy and attribution rules) ──
  function service() {
    const s = A.linkService();
    return A.sync()?.riverEnabled?.() && /^https:\/\/lrf-plan-sync\.[a-z0-9-]+\.workers\.dev$/.test(s?.base) ? s : null;
  }
  /** Where Scout's voice is made and the grower's words are written down. In a practice copy that is all the service may be used for (js/putaway.js). */
  const voice = () => (root.LRFPutAway.on ? root.LRFPutAway.voice() : service());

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

  function searchBtn(query) {
    return makeBtn('Search the planner', () => {
      close(false);
      F.ask(query);
    });
  }

  // Kinds of a first answer to a question. What was told (a pick, a count, a note) or not understood is no question to go on from.
  const ANSWERED = new Set(['ai', 'local', 'walk', 'day', 'grow']);

  /** What a follow-up is about: the last two questions, and the bed or planting Scout is on. One that names a customer, a chef
   *  or a price stays here, as it would if it were asked now. */
  function goingOn() {
    const before = turns
      .filter(t => t.asked)
      .slice(-2)
      .map(t => t.q)
      .filter(q => !keptHere(q));
    const { b, p } = subj || {};
    const eng = A.seenEngine();
    // named the way a look-up names it, so the AI can ask for that bed's record
    const open = b ? eng.gardenOf(b).name + (/^\d/.test(b.bed) ? ' bed ' : ' ') + b.bed + (p ? ', ' + (eng.variety(p.varietyId)?.name || subj.r.c.name) : '') : '';
    return { ...(before.length ? { before } : {}), ...(open && open.length <= 80 && !keptHere(open) ? { open } : {}) };
  }

  /** "And bed 5?" after an answer from the AI goes on with that question, which the planner's own rules don't know. */
  const goesOn = q => turns.at(-1)?.kind === 'ai' && /^(?:and|what about|how about)\b/.test(q);

  /** The bed such a question names. A number alone, or "the next bed", is counted from the bed or garden last asked about, else from the open bed. */
  function onwardBed(text, eng, open) {
    const { spot } = root.LRFRiverWalk;
    let from = open;
    for (const t of [...turns].reverse()) {
      if (t.bed) {
        from = t.bed;
        break;
      }
      const q = ' ' + actions.norm(t.q) + ' ';
      const garden = eng.plan.gardens
        .filter(g => q.includes(' ' + actions.norm(g.name) + ' '))
        .sort((a, b) => b.name.length - a.name.length)[0];
      if (!garden) continue;
      const bed = spot(t.q, eng, null)?.bed;
      // with no bed named, any bed stands for its garden, but there is none for "the next bed" to follow
      from = (bed || (!/\b(?:next|previous|prior) bed\b/i.test(text) && eng.plan.beds.find(b => b.gardenId === garden.id && b.active !== false)))?.id || null;
      break;
    }
    return spot(text, eng, from)?.bed;
  }

  async function cloud(text, query, state, opts = {}) {
    const s = service();
    const spoken = !!opts.spoken;
    if (!fresh(state) || !s) return stale(text, { spoken });
    pending = null;
    showTransient(infoNodes('Scout is looking…'));
    const ctl = (request = new AbortController());
    const timer = setTimeout(() => ctl.abort(), 45000);
    const holdTimer = spoken
      ? setTimeout(() => {
          if (request === ctl && !ctl.signal.aborted && !bar.hidden) {
            aloud('Let me look.', { quiet: true });
          }
        }, 1000)
      : 0;
    const reads = [];
    let last = false;
    let older = false;
    let about = { ...goingOn(), steering: true };   // this page can look up a house's week; the service goes live before the page and offers it to no older one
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
          body: JSON.stringify({ text, ...about, today: state.day, reads, ...(last ? { last } : {}), ...(older ? { older } : {}) }),
        });
        data = await res.json();
        if (request !== ctl) return;
        if (ctl.signal.aborted) throw Error();
        if (!fresh(state) || service()?.base !== s.base) return stale(text, { spoken });
        if (res.status === 429) {
          return sayInfo(text, 'Daily AI limit reached', 'Local commands still work.', [h('div.sc-stack', searchBtn(query))], {
            spoken,
            speech: 'I’ve used up my AI answers for today, but I can still answer from the plan.',
          });
        }
        // A service that doesn't take what a follow-up is about refuses it before it counts a call: the question then goes alone.
        if (res.status === 400 && Object.keys(about).length) {
          about = {};
          continue;
        }
        if (!res.ok) throw Error();
        older = older || data.first === 'slow';
        if (!data.look || last) break;
        const got = await root.LRFScoutReads.read(data.look);
        if (request !== ctl) return;
        if (!fresh(state)) return stale(text, { spoken });
        if (!got) throw Error();
        if (reads.some(r => JSON.stringify(r) === JSON.stringify(got))) last = true;
        else reads.push(got);
        if (reads.length >= 3) last = true;
      }
      if (typeof data.answer !== 'string' || data.answer.length > 480) throw Error();
      const head = reads.some(r => !r.gap) ? 'Scout · From your records' : 'Scout · Advice only';
      const rests = data.model === SONNET ? '' : 'Answered by Scout’s backup AI';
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
      clearTimeout(holdTimer);
      pushTurn(text, [h('h2.sc-h', head), h('p.sc-d', data.answer), h('div.sc-stack', btns)], {
        rests,
        kind: 'ai',
        bed: opts.bed,
        speech: data.answer,
        spoken,
      });
    } catch (_) {
      if (request === ctl && !bar.hidden) {
        sayInfo(text, 'AI unavailable', 'Local commands still work.', [h('div.sc-stack', searchBtn(query))], {
          spoken,
          speech: 'I can’t think that one through right now, but I can still answer from the plan.',
        });
      }
    } finally {
      clearTimeout(timer);
      clearTimeout(holdTimer);
    }
  }

  function unfamiliar(text, query, state, routes, opts = {}) {
    const spoken = !!opts.spoken;
    const kept = service() && keptHere(text);
    if (service() && !kept && !/^(?:please )?(?:find|search|look up|go to|take me to)\b/.test(actions.norm(text))) {
      if (opts.bed) {
        adoptSubj(subjOfBed(opts.bed, A.seenEngine()), true);
        state = stamp();   // the map slides to the day that bed's crop stands on
      }
      return cloud(text, query, state, { spoken, bed: opts.bed?.id });
    }
    const stack = h('div.sc-stack', searchBtn(query), makeBtn('All actions', () => suggest(true)));
    const keptNote = 'Not sent to Scout’s AI: customers, their orders and prices stay in the planner.';
    const nodes = infoNodes('Find in the planner', text, [kept ? h('p.sc-d', keptNote) : null, stack]);
    pushTurn(text, nodes, {
      spoken,
      speech: kept ? 'That stays in the planner, so I didn’t send it anywhere. You can search for it here.' : 'I’m not sure what you mean. Try saying it another way, or search the planner.',
    });
    const ctl = (request = new AbortController());
    root.LRFRiverNav.suggest(root.LanguageModel, text, routes, ctl.signal).then(id => {
      if (id && !ctl.signal.aborted && fresh(state)) {
        const dest = routeBtn(routes.find(r => r.id === id));
        if (dest) stack.append(dest);
      }
    });
  }

  function briefing(opts, state, offset = 0, list = opts.list, q = null, spoken = false) {
    if (!fresh(state)) return stale(q, { spoken });
    const route = 'tasks:' + opts.when + ':' + opts.scope;
    if (!F.riverRoutes().some(r => r.id === route)) return sayInfo(q, 'Tasks are unavailable.', '', [], { spoken, speech: 'I can’t see your tasks on this farm.' });
    const dayMod = root.LRFScoutDay;
    const data = dayMod.read(opts);
    const page = dayMod.page(data, offset);
    const sub = data.count + (data.done ? ' · ' + data.done + ' done' : '') + (data.late ? ' · ' + data.late + ' earlier' : '');
    const nodes = infoNodes(data.heading, sub);
    const btns = [];
    if (list) {
      for (const item of page.items) {
        nodes.push(h('div.sc-row-main', h('b', item.title), h('div.sc-d', item.detail)));
      }
      if (page.more) btns.push(makeBtn('Next jobs', () => briefing(opts, state, offset + 3, true, null, false)));
      if (offset) btns.push(makeBtn('Previous jobs', () => briefing(opts, state, offset - 3, true, null, false)));
      if (opts.when !== 'today' || opts.scope !== 'all') {
        btns.push(makeBtn('Day at a glance', () => briefing(opts, state, 0, false, null, false)));
      }
    } else {
      for (const group of data.groups) {
        const label = group.id === 'field' ? 'Field' : LRFApp.nurseryWord('Nursery');
        btns.push(
          makeBtn(label + ' · ' + group.rows.length, () => briefing({ ...opts, scope: group.id }, state, 0, true, null, false), {
            detail: [...new Set(group.rows.map(t => t.title))].slice(0, 3).join(' · '),
          })
        );
      }
      if (data.rows.length) btns.push(makeBtn('Read my tasks', () => briefing(opts, state, 0, true, null, false)));
    }
    btns.push(makeBtn('Open Tasks', () => (fresh(state) ? go(route) : stale(null))));
    nodes.push(h('div.sc-stack', btns));
    pending = null;
    const speech = list && page.items.length ? page.speech : data.summary;
    const turnOpts = {
      kind: 'day',
      speech,
      spoken: !!spoken,
      onListen: btn => {
        if (!fresh(state)) return stale(null);
        const cur = turns.find(t => t.listenBtn === btn);
        aloud(speech, { control: btn, token: cur?.id || null, quiet: false });
      },
    };
    if (q == null) updateTurn(nodes, turnOpts);
    else pushTurn(q, nodes, turnOpts);
    box.blur();
  }

  async function grow(req, state, id, date, q = null, spoken = false) {
    if (!fresh(state)) return stale(q, { spoken });
    if (root.LRFScoutGrow.rests(req)) {   // a house's week goes by the forecast and how warm the house has been
      showTransient(infoNodes('Reading the houses…'));
      const ctl = (request = new AbortController());
      await root.LRFClimateReads.readNow().catch(() => null);   // unread, the answer says what is missing
      if (request !== ctl || ctl.signal.aborted) return;
      if (!fresh(state)) return stale(q, { spoken });
    }
    let data;
    try {
      data = root.LRFScoutGrow.read(req, A, id, date);
    } catch {
      return sayInfo(q, 'Check the crop plan', 'I could not read the house. Review the planting and try again.', [], { spoken, speech: 'I couldn’t make sense of that house. Take a look at its plantings and ask me again.' });
    }
    growing = true;
    pending = null;
    const nodes = [h('h2.sc-h', data.title)];
    for (const line of data.lines) nodes.push(h('p.sc-d', line));
    const btns = [];
    for (const opt of data.options || []) {
      btns.push(
        makeBtn(opt.label, () =>
          grow({ ...req, today: !opt.date && req.today, index: opt.index ?? req.index }, state, opt.id, opt.date, null, false)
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
    const turnOpts = { kind: 'grow', speech: data.speech || data.lines.join(' '), spoken: !!spoken };
    if (q == null) updateTurn(nodes, turnOpts);
    else pushTurn(q, nodes, turnOpts);
    box.blur();
  }

  const SPOKEN_YES = /^(?:yes|yeah|yep|yup|save it|save|thats right|that is right|correct|do it|go ahead)$/;
  const SPOKEN_NO = /^(?:no|nope|nah|cancel|dont save|do not save|leave it|never mind|nevermind)$/;
  const SPOKEN_UNDO = /^(?:undo|undo that|take that back|put it back)$/;
  const SPOKEN_PICK_PHRASE = new RegExp(
    `^(?:(?:hey )?scout[, ]+)?(?:\\d+(?:\\.\\d+)?|${CARDINAL_WORDS_RE})\\s*(?:pounds?|lbs?|bu|bunch(?:es)?|pints?|quarts?|heads?|stems?|clamshells?)\\b.+\\b(?:from|in)\\b`,
    'i'
  );
  const SPOKEN_NOT_PICK = /\b(?:wants?|wanted|needs?|needed|orders?|ordered|chefs?|restaurants?|customers?|dollars?|bucks)\b|\$/i;
  const REVISE_CARDINAL_RE = new RegExp(
    `^((?:actually|i meant|make it|change it to|no)[,:]?\\s+)?(${CARDINAL_WORDS_RE})(\\s+(?:pounds?|lbs?|seeds?|grams?|g|bunches|each|heads?|pints?|quarts?))?$`,
    'i'
  );

  function noteOnPending(msg, spoken = false) {
    transient = null;
    const cur = turns.at(-1);
    if (cur && cur.kind === 'review') {
      cur.nodes = cur.nodes.filter(n => n.dataset?.hook !== 'scout-voice-note');
      const note = h('p.sc-d', { dataset: { hook: 'scout-voice-note' } }, msg);
      const stackAt = cur.nodes.findIndex(n => n.classList?.contains('sc-stack') || n.classList?.contains('sc-press'));
      if (stackAt >= 0) cur.nodes.splice(stackAt, 0, note);
      else cur.nodes.push(note);
    }
    render(false);
    if (spoken && msg) aloud(msg, { quiet: true });
  }

  function parseDraftFor(text, spoken) {
    const clean = spoken ? spokenNumbers(text).replace(/[.!]+$/, '').trim() : text;
    let draft = actions.parse(clean);
    if (!draft && spoken && SPOKEN_PICK_PHRASE.test(clean) && !SPOKEN_NOT_PICK.test(clean)) {
      draft = actions.parse('I picked ' + clean.replace(/^(?:hey )?scout[, ]+/i, ''));
    }
    return draft;
  }

  function revisePending(previous, text, spoken) {
    let clean = spoken ? spokenNumbers(text).replace(/^(?:hey )?scout[, ]+/i, '').replace(/[.!?]+$/, '').trim() : text;
    if (spoken) {
      const m = clean.match(REVISE_CARDINAL_RE);
      if (m) {
        const val = parseCardinal(m[2]);
        if (Number.isFinite(val)) clean = (m[1] || '') + val + (m[3] || '');
      }
    }
    const rev = actions.revise(previous.draft, clean, previous.info);
    if (rev) return rev;
    if (['bed', 'pick'].includes(previous.info?.slot)) {
      const eng = A.seenEngine();
      const spotted = root.LRFRiverWalk.spot(clean, eng, anchor?.plan === A.state.plan ? anchor.id : null);
      if (spotted?.bed && spotted.only) return { ...previous.draft, bed: spotted.bed.id, pick: null, plant: null };
    }
    return null;
  }

  const THIS_ONE = /^(?:it|this|that|them|these|(?:this|that|the) (?:one|bed|crop|planting))?$/;
  /** A move asked for in words, with the planting it is about: the one at the top, or the one in a bed that is named. null: no such request. */
  function moveDraft(text, spoken, waiting) {
    const said = actions.moving(spoken ? spokenNumbers(text).replace(/[.!]+$/, '').trim() : text);
    if (!said) return null;
    const eng = A.seenEngine(), top = subj || seen(), wanted = said.what.replace(/^(?:the )?(?=bed \S+$)/, 'and ');
    if (THIS_ONE.test(said.what)) {
      if (waiting) return null;   // "make it Friday" is about the job or the pick that waits for its answer, not the planting behind it
      if (top?.p) return { ...said, plant: top.p.id };
      return said.verb || top ? { none: top ? `${top.name} has no planting in this season.` : 'Open a planting first, or name its bed, such as “Move House A 2 a week later”.' } : null;
    }
    const at = anchor?.plan === A.state.plan ? anchor.id : top?.b?.id || null, spotted = root.LRFRiverWalk.spot(wanted, eng, at);
    if (spotted?.gap) return said.verb ? { none: spotted.message } : null;
    const crop = (spotted ? spotted.rest : said.what).split(' ').filter(w => w && !/^(?:the|planting|crop|one|in)$/.test(w)).join(' ');
    if (!spotted?.bed) {
      if (top?.p && crop && matchesCropHint(eng, top.p, top.r, crop)) return { ...said, plant: top.p.id };
      return !said.verb || actions.verb(text) ? null : { ...said, lost: crop || said.what };
    }
    const inBed = eng.plantingsIn(spotted.bed.id).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && E.validDate(x.r.field) && !eng.neverInGround(x.p, x.r));
    const here = inBed.filter(x => matchesCropHint(eng, x.p, x.r, crop)).sort((a, b) => a.r.field - b.r.field), name = bedLabel(eng, spotted.bed);
    if (!here.length) return !said.verb && crop ? null : { none: inBed.length ? `No ${crop} is planned in ${name}.` : `${name} has no planting in this season.` };
    const open = here.find(x => x.p.id === top?.p?.id);
    return open || here.length === 1 ? { ...said, plant: (open || here[0]).p.id } : { ...said, among: here.map(x => x.p.id) };
  }

  const NEW_VOICE = /^(?:(?:change|pick|choose|try) (?:your|her|scouts|a|another|a different|a new) voices?|(?:your|scouts|other) voices?|(?:hear|try) (?:other|the) voices)$/;
  // The same work in every voice, so that the voice is all that differs: a greeting, crops, a bed, an amount and a question.
  const SAMPLE = 'Morning! You have 7 jobs today. There’s lettuce and basil to sow, and peppers to plant out in House A, beds 2 and 3. That’s 8 and a half pounds of tomatoes from bed 4. Want me to save it?';
  /** Hear Scout in each voice she can have, and keep one. Gives back whether this picker is still what the grower is looking at. */
  function pickVoice(q, heard = null, note = '') {
    const s = service();
    if (!s) return sayInfo(q, 'I can’t reach my other voices', 'This page isn’t connected to the farm’s cloud.', [], {});
    let shown = 0;
    // a sound or an answer can come late, and by then a change may be waiting for the grower's yes, which nothing here may take off the screen
    const there = () => turns.at(-1)?.id === shown && !transient && !stopVoice;
    const nodes = infoNodes('Which voice?', note || 'Press one to hear it. They all say the same thing.');
    const btns = root.LRFScoutVoice.VOICES.map(v =>
      makeBtn((v === heard ? '✓ ' : '') + v.name, () => {
        root.LRFScoutVoice.wake();
        const still = pickVoice(null, v);
        root.LRFScoutDay.speak(SAMPLE, { service: { ...s, voice: v.id }, onMiss: () => still?.() && pickVoice(null, null, `${v.name} didn’t come through. Press it once more.`) });
      }, { detail: v.kind })
    );
    if (heard) {
      btns.push(makeBtn('Keep ' + heard.name, async () => {
        const kept = await root.LRFScoutVoice.keep(s, heard.id);
        if (!there()) return;
        if (kept) sayInfo(null, heard.name + ' is Scout’s voice now', 'On every device.', [], { speech: 'Okay, this is me from now on.', spoken: true });
        else pickVoice(null, heard, 'That didn’t save. Try it again.');
      }, { primary: true }));
    }
    nodes.push(h('div.sc-stack', btns));
    const opts = { kind: 'info', speech: '' };
    shown = (q == null ? updateTurn(nodes, opts) : pushTurn(q, nodes, opts)).id;
    return there;
  }

  async function runQuery(raw, opts = {}) {
    const text = String(raw || '').trim();
    if (!text) return;
    const spoken = !!opts.spoken;
    let previous = pending;
    box.value = '';
    clearSuggestions();
    update();
    stopVoice?.();
    stopWork();
    if (!A.state.ready || A.state.unreadable) {
      return sayInfo(text, 'Open a readable plan first', '', [], { spoken, speech: 'I can’t read the plan yet. Open it and ask me again.' });
    }
    const state = stamp();
    const q = actions.norm(text);
    const qClean = q.replace(/^(?:hey )?scout /, '').replace(/^please /, '').replace(/ please$/, '');

    if (q === 'cancel' && !previous) return close();
    // A move that is only shown holds nothing back: what isn't an answer to it is a question of its own.
    if (previous?.draft.kind === 'move') {
      if (previous.info.apply && (SPOKEN_YES.test(qClean) || /^(?:ok|okay|(?:yes )?move it)$/.test(qClean))) return noteOnPending('Press Move it and I’ll move it.', spoken);
      if (SPOKEN_NO.test(qClean)) {
        leaveReview();
        if (spoken) aloud('Okay, I left it alone.', { quiet: true });
        return;
      }
      const revised = fresh(previous) && revisePending(previous, text, spoken);
      if (revised) return review(revised, previous, text, { spoken });
      previous = pending = null;
    }
    if (previous && !fresh(previous)) return stale(text, { spoken });

    if (previous && spoken) {
      const key = previous.info.amend ? 'Save' : 'Confirm';
      if (previous.info.apply) {
        if (SPOKEN_YES.test(qClean)) {
          if (previous.voiceAsked && previous.confirmable && VOICE_CONFIRMABLE.has(previous.draft.kind)) {
            return commit(previous, { spoken: true });
          }
          noteOnPending(`Press ${key} and I’ll save it.`, true);
          return;
        }
        if (SPOKEN_NO.test(qClean)) {
          pending = null;
          return sayInfo(text, 'Nothing saved', 'Left as it was.', [], {
            spoken: true,
            speech: 'Okay, I left it alone.',
          });
        }
        const revised = revisePending(previous, text, true);
        if (revised) return review(revised, previous, text, { spoken: true });
        const freshDraft = parseDraftFor(text, true);
        if (!freshDraft && previous.voiceAsked) {
          noteOnPending(
            `I didn’t catch a yes or a no, so nothing was saved. Press ${key} to save it, or tell me what to change.`,
            true
          );
          return;
        }
      } else if (previous.info.slot) {
        if (SPOKEN_NO.test(qClean)) {
          pending = null;
          return sayInfo(text, 'Nothing saved', 'Cancelled.', [], { spoken: true, speech: 'Okay, never mind.' });
        }
        const revised = revisePending(previous, text, true);
        if (revised) return review(revised, previous, text, { spoken: true });
      }
    }

    if (q === 'cancel') return close();
    if (previous && !spoken && /^(?:yes|confirm|save|ok|do it)$/.test(q)) return review(previous.draft, previous, null);
    if (!previous && spoken && SPOKEN_YES.test(qClean)) {
      return sayInfo(text, 'Nothing waiting to save', 'Ask a question or tell me a job first.', [], {
        spoken: true,
        speech: 'There’s nothing waiting to save.',
      });
    }

    const move = previous?.info.slot === 'text' ? null : moveDraft(text, spoken, !!previous);   // what a note should say is taken as it is
    if (move?.none) return sayInfo(text, 'Which planting?', move.none, [], { spoken });
    if (move) return review(move, state, text, { spoken });

    const amends = !previous && actions.amending(spoken ? spokenNumbers(text).replace(/[.!]+$/, '').trim() : text);
    if (amends && actions.isAmend(amends, lastPick)) return review({ ...amends, last: lastPick }, state, text, { spoken });

    // Local "what's next?" runs ahead of LRFScoutDay, which otherwise matches "whats next".
    if (!previous && /^(?:whats|what is) next$|^(?:next|upcoming) jobs?$/.test(qClean)) {
      const ans = answerLocal('next', subj);
      return pushTurn(text, ans.nodes, { rests: RESTS.next, kind: 'local', speech: ans.speech, spoken });
    }

    const insight = root.LRFScoutGrow.request(text);
    if (insight && !previous && root.LRFScoutGrow.offered(insight.index, A)) return grow(insight, state, undefined, undefined, text, spoken);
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
        if (!fresh(state)) return stale(text, { spoken });
        needsCache = null;
      }
      const k = needsNow();
      applyRing(k.hot);
      return pushTurn(text, renderNeeds(k), {
        rests: RESTS.needs,
        kind: 'local',
        speech: Say.needs(k),
        spoken,
      });
    }
    if (daily && !previous) return briefing(daily, state, 0, daily.list, text, spoken);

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
      return sayInfo(text, 'No action taken', 'Use the planner controls for this request.', dest ? [h('div.sc-stack', dest)] : [], {
        spoken,
        speech: 'I can’t do that one for you. You’ll need to do it yourself in the planner.',
      });
    }

    if (NEW_VOICE.test(qClean)) return pickVoice(text);

    if (actions.verb(text) === 'menu') {
      pending = null;
      suggest(true);
      return;
    }

    if (spoken && SPOKEN_UNDO.test(qClean)) {
      return undo(lastStep, { spoken: true, q: text });
    }
    if (['undo', 'redo'].includes(actions.verb(text))) {
      const undoBtn =
        q.startsWith('undo') && lastStep && A.state.undo.at(-1) === lastStep
          ? h('div.sc-stack', makeBtn('Undo ' + lastStep.label, () => undo(lastStep)))
          : null;
      return sayInfo(text, 'Recent changes', 'Use the planner’s history for other changes.', undoBtn ? [undoBtn] : [], { spoken, speech: undoBtn ? 'Press Undo and I’ll take that back.' : 'I can only take back what I saved. Undo is in the planner for the rest.' });
    }

    const read = root.LRFRiver.parse(text);
    let draft = parseDraftFor(text, spoken);
    if (!draft && previous && !read) draft = revisePending(previous, text, spoken);
    if (draft?.kind === 'done' || draft?.kind === 'count' || read?.name === 'seed_stock') {
      showTransient(infoNodes('Checking seed inventory…'));
      const ctl = (request = new AbortController());
      await A.loadInventory();
      if (ctl.signal.aborted) return;
      if (!fresh(state)) return stale(text, { spoken });
    }
    if (draft) return review(draft, state, text, { spoken });
    if (read?.name === 'seed_stock') {
      const reply = F.river.call(read.name, read.args);
      const rows = root.LRFRiver.results(reply);
      const nodes = [h('h2.sc-h', 'Seed stock')];
      for (const row of rows) {
        nodes.push(h('div.sc-row-main', h('b', row.name), h('div.sc-d', row.detail)));
      }
      return pushTurn(text, nodes, { rests: RESTS.seed, kind: 'local', speech: Say.stock(reply, A.today()), spoken });
    }

    // Subject follow-ups and local engine Q&A (Rules 2, 4, 5).
    const onward = goesOn(qClean);
    if (!previous && !onward) {
      const eng = A.seenEngine();
      const curAnchor = anchor?.plan === state.plan ? anchor.id : subj?.b?.id || null;
      const spotted = root.LRFRiverWalk.spot(text, eng, curAnchor);
      if (spotted?.gap) {
        return sayInfo(text, 'I don’t have that', spotted.message, [], { spoken });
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
              'Nothing by that name is planned in this bed.',
              [],
              { spoken, speech: `I don’t see any ${cropHint} planned for ${Say.bed(eng.gardenOf(spotted.bed).name, String(spotted.bed.bed))}.` }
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
            if (!fresh(state)) return stale(text, { spoken });
          }
          const ans = answerLocal(localKind, subject);
          if (ans) {
            return pushTurn(text, ans.nodes, {
              rests: RESTS[localKind] || '',
              kind: 'local',
              bed: subject?.b?.id,
              speech: ans.speech,
              spoken,
            });
          }
        }
      }
    }

    if (!onward && routes.some(r => r.id === 'view:map')) {
      const eng = A.seenEngine();
      const bed = root.LRFRiverWalk.resolve(text, eng, anchor?.plan === state.plan ? anchor.id : null, A.state.date);
      if (bed?.gap) return sayInfo(text, 'I don’t have that', bed.message, [], { spoken });
      if (bed?.gardens) {
        const btns = bed.gardens.map(name => makeBtn(name, () => runQuery(name + ' bed ' + bed.bed, { spoken })));
        return sayInfo(text, 'Which garden?', bed.message, [h('div.sc-stack', btns)], { spoken });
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
        return pushTurn(text, nodes, { rests: 'The plan for this bed', kind: 'walk', bed: bed.id, speech: bed.say(A.today()), spoken });
      }
    }

    unfamiliar(text, target.query, state, routes, { spoken, bed: onward && onwardBed(text, A.seenEngine(), subj?.b?.id || null) });
  }

  async function submit() {
    return runQuery(box.value, { spoken: false });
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

  function heard(text, cut = false) {
    const clean = String(text || '').trim();
    if (!clean) return;
    if (clean.length > box.maxLength) return meanwhile('Try a shorter request');
    if (cut) {
      stopWork();
      transient = null;
      clearSuggestions();
      box.value = clean;
      update();
      render(false);
      box.focus();
      if (box.scrollWidth > box.clientWidth) {
        meanwhile('Check the words, then send', clean);
      }
      return;
    }
    runQuery(clean, { spoken: true });
  }

  const SPOKEN = 'lrf-scout-clips';
  let agreed = false;
  let writing = null;

  const canSend = () => !!voice() && (root.LRFScoutVoice.canHear() || root.LRFRiverWalk.canRecord());
  const SENDS = 'This device can’t write down speech by itself. A recording of what you say goes to your farm’s own cloud account to be written down, and isn’t kept. Scout asks this once.';
  function hasAgreed() {
    try {
      agreed = agreed || root.localStorage.getItem(SPOKEN) === 'yes';
    } catch {}
    return agreed;
  }
  function agree() {
    agreed = true;
    try {
      root.localStorage.setItem(SPOKEN, 'yes');
    } catch {}
  }

  function speakAway(note, followUp = false) {
    if (!canSend()) {
      if (!followUp) meanwhile('On-device speech unavailable', note);
      return;
    }
    if (hasAgreed()) return record(followUp);
    if (followUp) return;
    const agreeBtn = makeBtn('Use the microphone', () => {
      root.LRFScoutDay.prepare();
      agree();
      record(false);
    });
    meanwhile('Speak to Scout on this device?', SENDS, [h('div.sc-stack', agreeBtn)]);
  }

  // ── Scout's voice and the grower's answer, for a run of questions (js/scoutguide.js): the same voice, microphone and consent, none of this card ──
  const Speech = () => root.SpeechRecognition || root.webkitSpeechRecognition;

  /** How an answer can be heard here: 'ready', 'ask' (the grower's consent is owed first: SENDS), or 'no'. Speech that Chrome can add is asked for. */
  async function hearing() {
    const ready = await root.LRFRiverWalk.state(Speech());
    if (ready === 'available') return 'ready';
    if (ready === 'downloadable' || ready === 'downloading') {
      root.LRFRiverWalk.install(Speech());   // a minute or so: the grower presses until then
      return 'no';
    }
    return !canSend() || root.navigator.onLine === false ? 'no' : hasAgreed() ? 'ready' : 'ask';
  }

  /**
   * Listen for one answer. Exactly one of these is called, once, and none after the returned function has stopped it:
   *   words(text)   what was said, whole
   *   nothing()     nothing was said, or half a sentence
   *   off(reason)   nothing can be heard: no microphone, no signal, or the day's limit
   * `soon(text)` is what has been said so far, and `began()` that the microphone is on. `patience`: milliseconds to wait for the first word.
   */
  function ear({ began, soon, words, nothing, off, patience = 6000 }) {
    const ctl = new AbortController();
    let over = false;
    let live = null;
    const tell = fn => (...args) => {
      if (over) return;
      over = true;
      fn(...args);
    };
    const said = tell(words), silent = tell(nothing), fail = tell(off);
    const whole = (text, cut) => (cut || !String(text || '').trim() ? silent() : said(String(text).trim()));
    const written = async (clip, cut) => {
      if (over) return;
      const s = voice();
      if (!s) return fail('');
      if (!clip.size) return silent();
      const timer = setTimeout(() => ctl.abort(), 20000);
      try {
        const res = await postClip(s, clip, ctl.signal);
        if (res.status === 429) return fail('That’s all I can hear today.');
        if (res.status === 413 || res.status === 422) return silent();
        if (!res.ok) return fail('');
        whole((await res.json()).text, cut);
      } catch (_) {
        fail('');
      } finally {
        clearTimeout(timer);
      }
    };
    const isOn = () => over || began();
    (async () => {
      const ready = await root.LRFRiverWalk.state(Speech());
      if (over) return;
      if (ready === 'available') {
        live = root.LRFRiverWalk.listen(
          Speech(),
          text => whole(text),
          reason => {
            if (reason === 'Listening stopped.') said('stop');   // the one word it keeps for itself
            else if (reason !== undefined) silent();
          },
          { followUp: true }
        );
        return isOn();
      }
      if (!canSend() || !hasAgreed()) return fail('');
      if (root.LRFScoutVoice.canHear()) {
        live = root.LRFScoutVoice.hear(voice(), {
          patience,
          began: isOn,
          words: text => over || soon(text),
          ended: (reason, more) => {
            if (more) return;
            if (reason) fail(reason);
            else silent();
          },
          heard: whole,
          clip: written,
        });
        return;
      }
      live = root.LRFRiverWalk.record(
        isOn,
        written,
        reason => {
          if (reason) fail(reason);
          else if (reason === '') silent();
        },
        { followUp: true }
      );
    })().catch(() => fail(''));
    return () => {
      if (over) return;
      over = true;
      ctl.abort();
      live?.();
    };
  }

  const comeBack = () => meanwhile('Speech is ready', 'Press the microphone to speak.');

  function record(followUp = false) {
    if (document.hidden) return followUp ? undefined : comeBack();
    if (!followUp) meanwhile('Starting the microphone…');
    micOn(true);
    if (root.LRFScoutVoice.canHear()) return hearLive(followUp);
    stopVoice = root.LRFRiverWalk.record(
      () => {
        if (!followUp) meanwhile('Listening…', 'Stop talking when done, or press the square. Up to 20 seconds.');
      },
      (clip, cut) => writeDown(clip, followUp, cut),
      reason => {
        stopVoice = null;
        micOn(false);
        if (reason) meanwhile('Microphone off', reason);
        else if (!followUp) resetBody();
      },
      { followUp }
    );
  }

  // The live line: the words come when the talking has stopped. After Scout's own question the review stays on the screen, and silence ends it.
  function hearLive(followUp) {
    let on = true;
    const over = () => {
      if (stopVoice === stop) stopVoice = null;
    };
    const live = root.LRFScoutVoice.hear(voice(), {
      patience: followUp ? 6000 : 0,
      began: () => {
        if (!followUp) meanwhile('Listening…', 'Stop talking when done, or press the square. Up to 20 seconds.');
      },
      words: text => {
        if (on && !followUp && text) meanwhile('Listening…', text);
      },
      ended: (reason, more) => {
        on = false;
        micOn(false);
        if (!more) over();
        if (followUp) return;
        if (reason) meanwhile('Microphone off', reason);
        else if (more) meanwhile('Writing it down…');
        else resetBody();
      },
      heard: (text, cut) => {
        over();
        heard(text, cut);
      },
      clip: (blob, cut) => {
        over();
        writeDown(blob, followUp, cut);
      },
    });
    const stop = reason => {
      const waiting = !on && stopVoice === stop;
      live(reason);
      over();
      if (!waiting) return;
      transient = null;                                // "Writing it down…", for words that are no longer wanted
      render(false);
    };
    stop.finish = live.finish;
    stopVoice = stop;
  }

  function failFollowUp() {
    if (pending?.info?.apply) {
      noteOnPending('I couldn’t hear that, so nothing was saved. Press Confirm to save it.', true);
    } else if (pending?.info?.slot) {
      noteOnPending('I couldn’t hear that. Press the microphone to try again, or type your answer.', true);
    } else {
      meanwhile('Speech unavailable', 'Type your request here, or try again in a moment.');
    }
  }

  // Typing takes over: the words still being written down are dropped, so that an earlier "yes" can't save over a correction.
  function dropWords() {
    if (!writing) return;
    const ctl = writing;
    if (request === ctl) request = null;
    writing = null;
    ctl.abort();
    transient = null;
    render(false);
  }

  const postClip = (s, clip, signal) =>
    fetch(s.base + '/listen', {
      method: 'POST',
      signal,
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: { Authorization: 'Bearer ' + s.key, 'Content-Type': clip.type },
      body: clip,
    });

  async function writeDown(clip, followUp = false, cut = false) {
    const s = voice();
    if (bar.hidden) return;
    if (!s) {
      return followUp ? failFollowUp() : meanwhile('Speech unavailable', 'Type your request here.');
    }
    if (!clip.size) {
      return followUp ? undefined : meanwhile('No words heard', 'Press the microphone to try again, or type your request.');
    }
    if (!followUp) meanwhile('Writing it down…');
    const ctl = (request = writing = new AbortController());
    const timer = setTimeout(() => ctl.abort(), 45000);
    try {
      const res = await postClip(s, clip, ctl.signal);
      if (request !== ctl) return;
      if (ctl.signal.aborted) throw Error();
      if (res.status === 429) {
        return followUp ? failFollowUp() : meanwhile('Daily AI limit reached', 'Type your request here.');
      }
      if (res.status === 413 || res.status === 422) {
        return followUp ? failFollowUp() : meanwhile('Try a shorter request');
      }
      if (!res.ok) throw Error();
      const data = await res.json();
      if (request !== ctl) return;
      if (ctl.signal.aborted || typeof data.text !== 'string') throw Error();
      if (!data.text) {
        return followUp ? undefined : meanwhile('No words heard', 'Press the microphone to try again, or type your request.');
      }
      heard(data.text, cut);
    } catch (_) {
      if (request === ctl && !bar.hidden) {
        if (followUp) failFollowUp();
        else meanwhile('Speech unavailable', 'Type your request here, or try again in a moment.');
      }
    } finally {
      clearTimeout(timer);
      if (writing === ctl) writing = null;
      if (request === ctl) request = null;
    }
  }

  async function listen(opts = {}) {
    const followUp = !!(opts && opts.followUp);
    if (!followUp) root.LRFScoutDay.prepare();
    root.LRFScoutDay.stop();
    if (stopVoice) return (stopVoice.finish || stopVoice)();
    if (request && request === writing) return;
    const Recognition = Speech();
    if (!followUp) {
      stopWork();
      if (voice()) root.LRFScoutVoice.warm(voice());
    }
    const ctl = (request = new AbortController());
    const ready = await root.LRFRiverWalk.state(Recognition);
    if (ctl.signal.aborted) return;
    if (ready === 'downloadable' || ready === 'downloading') {
      if (followUp) return;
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
    if (ready !== 'available') {
      return speakAway('Type your request here, or use your device’s own dictation.', followUp);
    }
    micOn(true);
    stopVoice = root.LRFRiverWalk.listen(
      Recognition,
      text => {
        stopVoice?.();
        heard(text);
      },
      reason => {
        stopVoice = null;
        micOn(false);
        if (reason && !(pending && reason === 'Listening stopped.')) meanwhile('Microphone off', reason);
      },
      { followUp }
    );
  }

  function init() {
    // A move is answered on Scout's own card, with its Undo: the page's message would be a second Undo over it.
    UI.answerHere(() => placing);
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
      root.LRFScoutDay.prepare();
      open(false);
      listen();
    };
    get('mic').onclick = () => listen();
    get('close').onclick = () => close(true);
    subjClear.onclick = () => {
      subj = null;
      intent = null;
      anchor = null;
      root.LRFScoutDay.stop();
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
    box.onkeydown = e => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete')) {
        root.LRFScoutDay.stop();
        stopVoice?.();
        dropWords();
      }
    };
    box.oninput = () => {
      root.LRFScoutDay.stop();
      stopVoice?.();
      dropWords();
      suggest();
    };
    get('bar').onsubmit = event => {
      event.preventDefault();
      submit();
    };
    document.addEventListener(
      'keydown',
      e => {
        if (e.altKey && e.key.toLowerCase() === 'k' && !A.crew && !document.querySelector('dialog[open]')) {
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
    const stopAll = () => {
      stopVoice?.();
      root.LRFScoutDay.stop();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopAll();
    });
    root.addEventListener('pagehide', stopAll);
    A.on('sel', () => {
      if (bar.hidden || selecting) return;
      const next = seen();
      if (!sameSubj(next, subj)) {
        stopAll();
        subj = next;
        anchor = subj?.b ? { plan: A.state.plan, id: subj.b.id } : null;
        turns = [];
        transient = null;
        pending = null;
        intent = null;
        clearSuggestions();
        render(false);
        if (subj?.b && A.onMap() && !isPhone()) revealOnMap(subj);
      }
      placeAfter();
    });
    A.on('plan', () => {
      stopAll();
      needsCache = null;
      const nextKey = planIdentity();
      const nextChangeAt = A.lastChange()?.at || 0;
      const changedHands =
        A.state.unreadable ||
        nextKey !== sessionPlanKey ||
        (A.state.plan !== lastPlan && nextChangeAt === lastChangeAt && !A.state.undo.length && !A.state.redo.length);   // a step taken back is there to redo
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
      stopAll();
      if (bar.hidden) return;
      if (growing) {
        growing = false;
        turns = turns.filter(t => t.kind !== 'grow');
        transient = null;
      }
      render(false);
    });
    A.on('view', () => {
      if (!bar.hidden) placeAfter();
    });
    root.addEventListener('resize', place);
    root.visualViewport?.addEventListener('resize', place);
    scheduleRing();
  }

  root.LRFRiverBar = {
    init, close,
    /** Whether a move is being made here, which this card answers by itself. */
    placing: () => placing,
    /** Opened with words, they stand in the box for the grower to finish the question. */
    open(words) {
      open(!!words);
      if (!words) return;
      box.value = `${words} `;
      suggest();
    },
    hearing, agree, ear,
    /** One reply, or its sentences: [text or { own: text }]. */
    say: (text, onDone) => aloud(text, { quiet: true, onDone }),
    /** Whether she can be heard here at all: in her own voice, or in one of this device's. */
    speaks: () => !!voice() || !!root.speechSynthesis?.getVoices().length,
    /** Sentences of hers that are the same every time, made now and kept on this device. */
    record: texts => voice() && root.LRFScoutVoice.record?.(voice(), texts),
    warm: () => voice() && root.LRFScoutVoice.warm(voice()),
  };
})(window);
