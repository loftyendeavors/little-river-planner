/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The farm walk (#876, #1179). Keeps opening, saving, the six-row page frame,
 * page registration and order, the first page, and the earlier water/leak/midday
 * cards until their own issues replace them. */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const E = root.LRFEngine;
  const A = root.LRFAdviceLog;
  const F = root.LRFCore;
  const K = root.LRFWalkLog;
  const Q = root.LRFEquipment;
  const Thumbs = root.LRFThumbs;
  const { h, s, num } = UI;

  const book = () => F.waterFeedOf(App.state.engine);
  const zoneTime = () => Q.farmTimeZone(App.state.plan);
  const today = () => Q.farmDayOf(Date.now(), zoneTime());
  const stamp = () => new Date().toISOString();
  const when = (at, parts) => new Date(at).toLocaleString('en-US', { timeZone: zoneTime(), ...parts });
  const clock = at => when(at, { hour: 'numeric', minute: '2-digit' }).replace(':00', '').toLowerCase();
  const daysBetween = (fromIso, toIso) => E.dayDiff(E.s2d(toIso), E.s2d(fromIso));
  const weekdayOf = iso => E.s2d(iso).toLocaleDateString('en-US', { weekday: 'long' });
  const cap = str => (str ? str[0].toUpperCase() + str.slice(1) : '');
  const low = str => (str ? str[0].toLowerCase() + str.slice(1) : '');
  const bed = id => 'Bed ' + (App.state.engine.bedOf(id)?.bed || id);
  const place = row => bed(row.bedId) + ', ' + row.spot;
  const text = (title, hint) => h('span', h('b', title), hint && h('span.walk-note', hint));
  const button = (style, onclick, ...body) => h('button.walk-' + style, { type: 'button', onclick }, body);
  const choice = (title, hint, click) => button('choice', click, text(title, hint));
  const pictureSrc = path => root.LRF_BUNDLED?.pictures?.[path] || path;

  const GUARD_MS = 300;
  const STAGES = ['Plants', 'Water', 'Problems', 'Jobs', 'The move'];
  const STAGE = {
    look: 0,
    signs: 0,
    stem: 0,
    leaks: 1,
    lwhere: 1,
    lkind: 1,
    mid: 1,
    soil: 1,
    drain: 1,
    open: 2,
    new: 2,
    group: 2,
    more: 2,
    feedw: 2,
    find: 2,
    where: 2,
    photos: 2,
    done: 3,
    worked: 4,
    set: 4,
    move: 4,
    ways: 4,
    also: 4,
    todo: 4
  };
  const CROP_PAGES = ['look', 'signs', 'stem'];
  const HOUSE_PAGES = ['leaks', 'mid', 'soil', 'open', 'new', 'done', 'worked', 'set', 'move', 'also'];
  const registry = new Map();

  function register(name, def) {
    if (!name || !def || typeof def.render !== 'function') {
      throw Error('Walk page needs a name and a render function.');
    }
    registry.set(name, def);
  }

  function has(name) {
    return registry.has(name);
  }

  function tick() {
    return s('svg', {
      width: 18,
      height: 18,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: '#fff',
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
    }, s('path', { d: 'M5 12.500l4.700 4.700L19 7.500' }));
  }

  function checkBadge() {
    return h('i.w-ck', { 'aria-hidden': 'true' }, tick());
  }

  function rowBtn({ pic, title, sub, pressed, attrs, onclick }) {
    const cls = pic ? 'button.w-r' : 'button.w-r.w-txt';
    const media = typeof pic === 'string'
      ? h('img', { src: pictureSrc(pic), alt: '' })
      : pic || null;
    return h(cls, {
      type: 'button',
      'aria-pressed': String(Boolean(pressed)),
      ...(attrs || {}),
      onclick
    }, media, h('span', h('b', title), sub && h('small', sub)), checkBadge());
  }

  const answers = {
    firm: ['Firm all day', 'Held out at 1 pm', 'firm'],
    flagged: ['Flagged, then back', 'Limp at 1 pm, firm by 7 pm', 'mid'],
    limp: ['Still limp by evening', 'Not back by 7 pm', 'limp']
  };
  const WORDS = ['Spindly', 'Lean', 'Balanced', 'Lush', 'Bullish'];
  const TOM_SAY = [
    'Thin stem, small pale leaves, flowers near the tip.',
    'Stem a little thin, flowers near the tip.',
    'Leaves open by noon, top not curled.',
    'Stem thickening, top starting to curl.',
    'Thick stem, top curled tight, flowers far down.'
  ];
  const CROP_ORDER = ['tomato', 'cherry', 'cucumber', 'pepper'];
  const CROPS = {
    tomato: { key: 'tomato', name: 'Full-size tomatoes', short: 'Full size', strip: 'full', say: TOM_SAY, tomato: true, side: 1 },
    cherry: { key: 'cherry', name: 'Cherry tomatoes', short: 'Cherry', strip: 'cherry', say: TOM_SAY, tomato: true, side: -1 },
    cucumber: {
      key: 'cucumber',
      name: 'Cucumbers',
      short: 'Cucumbers',
      strip: 'cucumber',
      tomato: false,
      say: [
        'Thin tip. Long gaps between leaves.',
        'Tip a little thin. Gaps a little long.',
        'Even gaps between leaves. Strong tendrils.',
        'Tip thickening. Gaps getting short.',
        'Thick, bunched tip. Very big, drooping leaves.'
      ]
    },
    pepper: {
      key: 'pepper',
      name: 'Peppers',
      short: 'Peppers',
      strip: 'pepper',
      tomato: false,
      say: [
        'Small leaves. Small, weak flowers.',
        'Leaves a little small. Stem a little thin.',
        'Even leaves. Strong white flowers.',
        'Leaves getting big. Stem thickening.',
        'Big, dark leaves. Large flowers on thick stalks.'
      ]
    }
  };
  const SIGN_LABELS = { pale: 'Big pale flowers' };
  const STEM_DUE_DAYS = 12;
  const LAST_LOOK_DAYS = 14;
  const wordClass = z => 'walk-word-' + Math.abs(z);
  const strips = {};

  function stripImage(name) {
    if (!strips[name]) {
      const im = new Image();
      im.src = pictureSrc('pictures/look-' + name + '.webp');
      strips[name] = im;
    }
    return strips[name];
  }

  function isGrapeTomato(eng, occ) {
    if (!occ || occ.crop !== 'tomato') return false;
    const crop = eng.crop(occ.cropId);
    const raw = (occ.cropId || '') + ' ' + (crop?.id || '') + ' ' + (crop?.name || '');
    return /grape/i.test(raw);
  }

  function cropKeyOf(eng, occ) {
    const key = F.moveCropOf(eng, occ);
    if (!key) return null;
    if (key === 'tomato' && isGrapeTomato(eng, occ)) return 'cherry';
    return key;
  }

  function bedOrderOf(eng, gardenId) {
    return new Map((eng.plan.beds || []).filter(b => b.gardenId === gardenId).map((b, i) => [b.id, i]));
  }

  function bedsLabel(eng, gardenId, bedIds) {
    const order = bedOrderOf(eng, gardenId);
    const ids = [...new Set(bedIds || [])].sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999));
    if (!ids.length) return '';
    const labels = ids.map(id => {
      const row = eng.bedOf(id);
      const raw = row && row.bed != null && String(row.bed).trim() !== '' ? String(row.bed).trim() : (row?.name || id);
      return { raw, numeric: /^\d+$/.test(raw) };
    });
    if (labels.every(x => x.numeric)) {
      const nums = labels.map(x => Number(x.raw)).sort((a, b) => a - b);
      if (nums.length === 1) return 'bed ' + nums[0];
      if (nums.length === 2) return 'beds ' + nums[0] + ' and ' + nums[1];
      if (nums.every((n, i) => i === 0 || n === nums[i - 1] + 1)) return 'beds ' + nums[0] + ' to ' + nums.at(-1);
      return 'beds ' + nums.slice(0, -1).join(', ') + ' and ' + nums.at(-1);
    }
    const names = labels.map(x => x.raw);
    if (names.length === 1) return names[0];
    if (names.length === 2) return names[0] + ' and ' + names[1];
    return names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
  }

  function houseCrops(eng, gardenId, day) {
    const allOccs = F.units(eng, gardenId, day).climate.occupants;
    const grouped = new Map();
    let hasGrape = false;
    for (const occ of allOccs) {
      const key = cropKeyOf(eng, occ);
      if (!key) continue;
      if (isGrapeTomato(eng, occ)) hasGrape = true;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(occ);
    }
    const list = [];
    for (const key of CROP_ORDER) {
      const occupants = grouped.get(key);
      if (!occupants?.length) continue;
      const whereBase = bedsLabel(eng, gardenId, occupants.map(o => o.bedId));
      const where = key === 'cherry' && hasGrape ? (whereBase ? whereBase + ', with grape' : 'with grape') : whereBase;
      list.push({ ...CROPS[key], occupants, where, allOccs });
    }
    return list;
  }

  function snapLook(entries) {
    let sum = 0;
    let total = 0;
    for (const { value, weight } of entries) {
      const w = weight > 0 ? weight : 1;
      sum += value * w;
      total += w;
    }
    if (!total) return null;
    const mean = sum / total;
    if (Math.abs(mean) < 0.34) return 0;
    return Math.sign(mean) * (Math.abs(mean) >= 1.5 ? 2 : 1);
  }

  function lookFromWalk(walk, occupants) {
    const plants = walk?.plants || {};
    const entries = [];
    const signs = new Set();
    for (const occ of occupants) {
      const row = plants[occ.plantingId + '|1'];
      if (!row || Number(row.plant || 1) !== 1 || !Number.isFinite(row.headScale)) continue;
      entries.push({ value: Math.max(-2, Math.min(2, Math.round(row.headScale))), weight: occ.weight });
      for (const id of Array.isArray(row.signs) ? row.signs : []) {
        signs.add(id);
      }
    }
    return entries.length ? { look: snapLook(entries), signs: [...signs] } : { look: null, signs: [] };
  }

  function stemFromWalk(walk, occupants, preferredId) {
    const plants = walk?.plants || {};
    if (preferredId) {
      const row = plants[preferredId + '|2'];
      if (row && Number.isFinite(row.headMm)) return row.headMm;
    }
    let best = null;
    for (const occ of occupants) {
      const row = plants[occ.plantingId + '|2'];
      if (!row || !Number.isFinite(row.headMm)) continue;
      if (!best || String(row.at || '') > String(best.at || '')) best = row;
    }
    return best ? best.headMm : null;
  }

  function lastWalkLook(eng, wf, gardenId, day, cropKey) {
    const thisWeek = A.weekOf(day);
    const prior = K.walks(wf, gardenId).filter(w => {
      if (w.date >= day) return false;
      if (A.weekOf(w.date) >= thisWeek) return false;
      const diff = daysBetween(w.date, day);
      return diff > 0 && diff <= LAST_LOOK_DAYS;
    });
    for (let i = prior.length - 1; i >= 0; i--) {
      const walk = prior[i];
      const occs = F.units(eng, gardenId, walk.date).climate.occupants.filter(o => cropKeyOf(eng, o) === cropKey);
      if (!occs.length) continue;
      const read = lookFromWalk(walk, occs);
      if (read.look != null) return { look: read.look, date: walk.date };
    }
    return null;
  }

  function isStemDue(wf, gardenId, day) {
    const prior = K.walks(wf, gardenId).filter(w => w.date < day);
    let lastStem = null;
    let firstPlant = null;
    for (const walk of prior) {
      const rows = Object.values(walk.plants || {});
      if (rows.some(r => Number.isFinite(r?.headMm))) lastStem = walk.date;
      if (!firstPlant && rows.some(r => Number.isFinite(r?.headScale))) firstPlant = walk.date;
    }
    const since = lastStem || firstPlant;
    return since ? daysBetween(since, day) >= STEM_DUE_DAYS : false;
  }

  function pickStemTarget(eng, wf, gardenId, day, fullOccs) {
    const order = bedOrderOf(eng, gardenId);
    const bedKey = bedId => {
      const row = eng.bedOf(bedId);
      const raw = row && row.bed != null ? String(row.bed).trim() : '';
      return { num: /^\d+$/.test(raw) ? Number(raw) : Infinity, idx: order.get(bedId) ?? 999, raw };
    };
    const pickBest = list => [...list].sort((a, b) => {
      const dw = (b.weight || 0) - (a.weight || 0);
      if (dw) return dw;
      const ba = bedKey(a.bedId);
      const bb = bedKey(b.bedId);
      if (ba.num !== bb.num) return ba.num - bb.num;
      if (ba.idx !== bb.idx) return ba.idx - bb.idx;
      return String(a.plantingId).localeCompare(String(b.plantingId));
    })[0];
    const walks = K.walks(wf, gardenId).filter(w => w.date <= day);
    for (let i = walks.length - 1; i >= 0; i--) {
      const stems = Object.values(walks[i].plants || {})
        .filter(r => Number.isFinite(r?.headMm))
        .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
      if (!stems.length) continue;
      const latest = stems[0];
      const samePlanting = fullOccs.find(o => o.plantingId === latest.plantingId);
      if (samePlanting) return samePlanting;
      const varId = latest.varietyId || eng.planting(latest.plantingId)?.varietyId;
      const sameVariety = varId ? fullOccs.filter(o => o.varietyId === varId) : [];
      if (sameVariety.length) return pickBest(sameVariety);
      break;
    }
    return pickBest(fullOccs);
  }

  function stemHintOf(eng, target, allOccs) {
    const inBed = allOccs.filter(o => o.bedId === target.bedId);
    const multi = inBed.length > 1 || new Set(inBed.map(o => o.varietyId || o.plantingId)).size > 1;
    const varName = multi && target.varietyId ? eng.variety(target.varietyId)?.name : '';
    return [bed(target.bedId), varName, '6 in. below the tip'].filter(Boolean).join(', ');
  }

  function signsFor(cropKey, look, lastLook) {
    if (!F.needsSigns(cropKey, look, lastLook)) return [];
    const list = F.SECOND_SIGNS.tomato?.[look > 0 ? 'bullish' : 'lean'] || [];
    return list.map(item => ({ id: item.id, label: SIGN_LABELS[item.id] || item.label }));
  }

  function paintThumb(canvas, stripName, look) {
    const im = stripImage(stripName);
    const draw = () => {
      if (!canvas.isConnected || !im.naturalWidth) return;
      const cw = canvas.clientWidth;
      if (!cw) return;
      const frame = im.naturalHeight;
      const w = Math.max(1, Math.round(cw * 3));
      const hPx = 78 * 3;
      canvas.width = w;
      canvas.height = hPx;
      const ctx = canvas.getContext('2d');
      const scale = hPx / (frame * 0.66);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(im, (look + 2) * 3 * frame, 0, frame, frame, (w - frame * scale) / 2, 0, frame * scale, frame * scale);
    };
    if (im.complete && im.naturalWidth) requestAnimationFrame(draw);
    else im.addEventListener('load', () => requestAnimationFrame(draw), { once: true });
  }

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
      for (const week of Object.values(root.LRFFarmWeek.farmWeek(eng, day, root.LRFFarmWeek.weekOpts(eng, day)).weeks)) {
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

  let active;
  function open(gardenId, item) {
    if (!App.feature('water')) return;
    active?.close();
    const day = today();
    const dialog = h('dialog.walk-view', {
      dataset: { hook: 'walk' },
      'aria-label': 'Walk',
      oncancel: e => {
        e.preventDefault();
        close();
      }
    });
    const error = h('div.walk-error', { hidden: true, role: 'alert' });
    const main = h('div.walk-content', { tabIndex: -1 });
    const actions = h('div.walk-actions');
    const host = h('div.w-walk', { tabIndex: -1, hidden: true });
    const date = when(Date.now(), { weekday: 'long', month: 'long', day: 'numeric' });
    dialog.append(
      h('header.walk-line', h('h2', 'Walk'), h('span.walk-note', date + ' · ' + clock(Date.now())), button('link', close, 'Done')),
      actions,
      main,
      host,
      error
    );
    let saved;
    let committing = false;
    let plan = App.state.plan;
    let pageCleanups = [];
    const sessions = new Map();

    function clearPageCleanups() {
      const fns = pageCleanups;
      pageCleanups = [];
      for (const fn of fns) {
        try {
          fn();
        } catch (_) {
          // Tear down remaining listeners even if one fails.
        }
      }
    }

    function close() {
      clearPageCleanups();
      dialog.close();
      dialog.remove();
      if (active?.dialog === dialog) active = null;
    }

    active = {
      dialog,
      close,
      changed: () => {
        if (!committing && App.state.plan !== plan) close();
      }
    };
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
      clearPageCleanups();
      dialog.classList.remove('walk-mode-page');
      host.hidden = true;
      host.replaceChildren();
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

    function clearError() {
      error.hidden = true;
    }

    function sessionFor(stop) {
      if (!sessions.has(stop.gardenId)) {
        sessions.set(stop.gardenId, {
          mm: [0, 0, 0],
          noStem: false,
          mmFill: false,
          leakAnswers: {},
          leakDraft: null
        });
      }
      return sessions.get(stop.gardenId);
    }

    function makeContext(stop, nav) {
      const crops = houseCrops(App.state.engine, stop.gardenId, day);
      return {
        house: { id: stop.gardenId, name: stop.name, stop, crops },
        day,
        dialog,
        get walk() {
          return kept(stop);
        },
        get book() {
          return book();
        },
        get engine() {
          return App.state.engine;
        },
        session: sessionFor(stop),
        save,
        fail,
        clearError,
        close,
        list,
        todo,
        ...(nav || {})
      };
    }

    function pagesOf(stop) {
      const ctx = makeContext(stop);
      const listOut = [];
      for (const crop of ctx.house.crops) {
        for (const name of CROP_PAGES) {
          const def = registry.get(name);
          if (!def) continue;
          const shown = def.show ? def.show(ctx, crop) : true;
          if (Array.isArray(shown)) {
            for (const sub of shown) {
              listOut.push({ name, arg: sub, id: name + ':' + sub });
            }
          } else if (shown) {
            listOut.push({ name, arg: crop.key, id: name + ':' + crop.key });
          }
        }
      }
      for (const name of HOUSE_PAGES) {
        const def = registry.get(name);
        if (!def) continue;
        const shown = def.show ? def.show(ctx) : true;
        if (Array.isArray(shown)) {
          for (const sub of shown) {
            listOut.push({ name, arg: sub, id: name + ':' + sub });
          }
        } else if (shown) {
          listOut.push({ name, arg: undefined, id: name });
        }
      }
      return listOut;
    }

    function openWalk(stop, firstId, walkOpts) {
      const hist = [];
      let cur = null;
      let t0 = 0;
      let nextBtn = null;
      let nextHandler = null;
      const onExit = walkOpts?.onExit || list;

      function guarded(fn) {
        return () => {
          if (performance.now() - t0 < GUARD_MS) return;
          if (fn) fn();
        };
      }

      function key(label, off) {
        if (!nextBtn) return;
        nextBtn.disabled = Boolean(off);
        nextBtn.textContent = label;
      }

      function onNext(fn) {
        nextHandler = fn;
      }

      function onCleanup(fn) {
        if (typeof fn === 'function') pageCleanups.push(fn);
      }

      function back() {
        const prev = hist.pop();
        if (prev) {
          cur = prev;
          drawPage();
        } else {
          onExit();
        }
      }

      function go(target, opts) {
        const entry = typeof target === 'string' ? parsePageId(target) : target;
        if (!entry) return onExit();
        if (opts?.from) {
          let j = hist.length - 1;
          while (j >= 0 && hist[j].id !== opts.from) {
            j--;
          }
          if (j >= 0) hist.length = j + 1;
          else if (!opts?.replace && cur) hist.push(cur);
        } else if (!opts?.replace && cur) {
          hist.push(cur);
        }
        cur = entry;
        drawPage();
      }

      function next() {
        const listNow = pagesOf(stop);
        const idx = cur ? listNow.findIndex(p => p.id === cur.id) : -1;
        const after = idx >= 0 ? listNow[idx + 1] : null;
        if (after) {
          go(after);
        } else {
          onExit();
        }
      }

      function advanceFrom(pageId) {
        const listNow = pagesOf(stop);
        const idx = listNow.findIndex(p => p.id === pageId);
        const histIdx = hist.map(p => p.id).lastIndexOf(pageId);
        if (histIdx >= 0) hist.length = histIdx + 1;
        const after = idx >= 0 ? listNow[idx + 1] : null;
        if (after) {
          cur = after;
          drawPage();
        } else {
          onExit();
        }
      }

      function returnTo(pageId) {
        const histIdx = hist.map(p => p.id).lastIndexOf(pageId);
        if (histIdx >= 0) {
          cur = hist[histIdx];
          hist.length = histIdx;
          drawPage();
        } else {
          onExit();
        }
      }

      function parsePageId(id) {
        const sep = id.indexOf(':');
        if (sep < 0) return { name: id, arg: undefined, id };
        const name = id.slice(0, sep);
        const raw = id.slice(sep + 1);
        const arg = /^\d+$/.test(raw) ? Number(raw) : raw;
        return { name, arg, id };
      }

      function page(opts) {
        const name = cur ? cur.name : '';
        const stage = opts.stage ?? registry.get(name)?.stage ?? STAGE[name] ?? 0;
        const where = opts.where
          ? h('b', opts.where)
          : h('b', stop.name, ' ', h('i', STAGES[stage]));
        const closeBtn = h('button.w-close', {
          type: 'button',
          dataset: { hook: 'walk-close' },
          onclick: close
        }, 'Close');
        const topEl = h('header.w-top', where, closeBtn);
        const barEl = h('div.w-bar', { 'aria-hidden': 'true' },
          opts.where ? [] : [0, 1, 2, 3, 4].map(i => h(i <= stage ? 'i.w-on' : 'i')));
        const qEl = h('div.w-q', h('h1', opts.title), opts.note ? h('p', opts.note) : null);
        const bodyNodes = Array.isArray(opts.body) ? opts.body : opts.body ? [opts.body] : [];
        const bdEl = h('div.w-bd', ...bodyNodes);
        const extraNodes = Array.isArray(opts.extra) ? opts.extra : opts.extra ? [opts.extra] : [];
        const exEl = h('div.w-ex', ...extraNodes);
        const backBtn = h('button.w-k', {
          type: 'button',
          dataset: { hook: 'walk-back' },
          onclick: guarded(opts.onBack || back)
        }, 'Back');
        nextBtn = h('button.w-k.w-go', {
          type: 'button',
          dataset: { hook: 'walk-next' },
          onclick: guarded(() => nextHandler && nextHandler())
        });
        const ftEl = h('footer.w-ft', backBtn, nextBtn);
        const pgAttrs = { dataset: { page: cur ? cur.id : '' } };
        if (opts.crop) pgAttrs.dataset.crop = opts.crop;
        const pgEl = h('div.w-pg', pgAttrs, topEl, barEl, qEl, bdEl, exEl, ftEl);
        host.replaceChildren(pgEl);
        key(opts.key || '', opts.off);
        return pgEl;
      }

      function drawPage() {
        clearPageCleanups();
        nextBtn = null;
        nextHandler = null;
        error.hidden = true;
        if (!cur) return onExit();
        const def = registry.get(cur.name);
        if (!def) return next();
        t0 = performance.now();
        dialog.classList.add('walk-mode-page');
        host.hidden = false;
        const ctx = makeContext(stop, {
          page,
          key,
          onNext,
          onCleanup,
          go,
          next,
          back,
          advanceFrom,
          returnTo,
          standalone: Boolean(walkOpts?.standalone),
          leakItem: walkOpts?.leakItem || null,
          onLeakSaved: walkOpts?.onLeakSaved || null,
          pages: () => pagesOf(stop)
        });
        def.render(ctx, cur.arg);
        host.focus({ preventScroll: true });
      }

      const initialList = pagesOf(stop);
      if (firstId) {
        cur = parsePageId(firstId);
      } else {
        cur = initialList[0] || null;
      }
      if (!cur) return onExit();
      drawPage();
    }

    function plantsRow(stop, record, crops) {
      const readings = crops.map(crop => ({ crop, ...lookFromWalk(record, crop.occupants) }));
      const anyRead = readings.some(r => r.look != null);
      const fullCrop = crops.find(c => c.key === 'tomato');
      const stemTarget = fullCrop ? pickStemTarget(App.state.engine, book(), stop.gardenId, day, fullCrop.occupants) : null;
      const stemMm = fullCrop ? stemFromWalk(record, fullCrop.occupants, stemTarget?.plantingId) : null;
      const hint = crops.map((c, i) => (i ? c.short.toLowerCase() : c.short)).join(', ');
      let detail;
      if (anyRead || stemMm != null) {
        const tiles = readings.map(({ crop, look }) => {
          if (look == null) {
            return h('span.walk-pp-item', h('span.walk-pp-empty', { 'aria-hidden': 'true' }), crop.short, h('strong.walk-word-un', 'Not read'));
          }
          const cv = h('canvas.walk-pp-cv', { 'aria-hidden': 'true' });
          paintThumb(cv, crop.strip, look);
          return h('span.walk-pp-item', cv, crop.short, h('strong.' + wordClass(look), WORDS[look + 2]));
        });
        if (stemMm != null) {
          const stemClass = stemMm > 12 || stemMm < 8 ? 'walk-word-1' : 'walk-word-0';
          tiles.push(h('span.walk-pp-item',
            h('span.walk-disc', { style: { '--mm': String(stemMm) }, 'aria-hidden': 'true' }, h('i')),
            'Stem',
            h('strong.' + stemClass, stemMm + ' mm')));
        }
        detail = h('span.walk-pp', tiles);
      } else {
        detail = h('span.walk-note', hint);
      }
      return h('button.walk-choice.walk-plants-row', {
        type: 'button',
        dataset: { hook: 'walk-plants' },
        onclick: () => openWalk(stop)
      }, h('span', h('b', 'How do the plants look?'), detail));
    }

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
        const crops = stop.steps.includes('plants') ? houseCrops(App.state.engine, stop.gardenId, day) : [];
        const leaks = K.walks(book(), stop.gardenId).flatMap(w => Object.values(w.leaks || {}))
          .filter(r => r.result === 'found' && (!r.fixedAt || Q.farmDayOf(Date.parse(r.fixedAt), zoneTime()) === day));
        return h('section.walk-card', { dataset: { garden: stop.gardenId } }, h('h3', stop.name),
          crops.length > 0 && plantsRow(stop, record, crops),
          stop.leaks.map((row, idx) => choice('Any leaks?', row.name + (row.zoneIds.every(id => book().walks?.[K.keyOf(book().zones?.[id]?.gardenId || stop.gardenId, day)]?.leaks?.['none|' + id]) ? ' · No leak' : ''), () => openWalk(stop, 'leaks:' + idx))),
          leaks.map(row => choice(row.fixedAt ? 'Fixed' : 'To do', place(row) + ' · ' + F.LEAK_KINDS[row.kind]?.label, () => todo(row))),
          tasksAt(stop.gardenId),
          stop.turgor.map(q => {
            const answer = answers[record?.turgor?.[q.crop]?.answer];
            return choice('How do they hold up?', q.label + (answer ? ' · ' + answer[0] : ''), () => openWalk(stop, 'mid:' + q.crop));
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
      const leak = choice('Leak', 'Where, what kind, a photo', () => {
        sessionFor(stop).leakDraft = {
          from: 'anything',
          row: null,
          zoneId: null,
          bedId: null,
          spot: null,
          kind: null,
          uri: null,
          onSaved: todo
        };
        openWalk(stop, 'lwhere', { onExit: () => anything(stop) });
      });
      leak.classList.add('walk-current');
      question(stop, 'look', 'Anything new?', list, tiles, h('div.walk-kick', 'Drip and water'), leak,
        water('drySpot', 'Dry spot', 'Not wetting'), water('puddle', 'Puddle', 'Standing after a run'));
    }

    if (item?.open) return todo(item.open);
    if (item) {
      const stop = route(day, gardenId)[0];
      if (stop) {
        const matchIdx = stop.leaks.findIndex(r =>
          r.zoneIds.length === (item.zoneIds || []).length && r.zoneIds.every((id, i) => id === item.zoneIds[i]));
        return openWalk(stop, 'leaks:' + (matchIdx >= 0 ? matchIdx : 'item'), {
          standalone: true,
          leakItem: item,
          onLeakSaved: todo
        });
      }
    }
    list();
  }

  App.on('view', () => active?.close());
  App.on('plan', () => active?.changed());
  root.addEventListener('lrf:leak-walk', event => {
    event.preventDefault();
    open(event.detail.gardenId, event.detail);
  });

  const kit = {
    WORDS,
    CROPS,
    CROP_ORDER,
    pictureSrc,
    stamp,
    weekdayOf,
    daysBetween,
    cap,
    low,
    bed,
    bedsLabel,
    cropKeyOf,
    place,
    zoneTime,
    tick,
    checkBadge,
    rowBtn,
    stripImage,
    houseCrops,
    lookFromWalk,
    stemFromWalk,
    lastWalkLook,
    isStemDue,
    pickStemTarget,
    stemHintOf,
    signsFor,
    leakReason,
    middayReason
  };

  root.LRFWalkView = { open, register, has, kit };
})(window);
