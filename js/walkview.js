/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The water checks on the farm walk (#876). The route decides what to ask,
 * the model reads the answers and walklog keeps them with the house. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, A = root.LRFAdviceLog;
  const F = root.LRFCore, K = root.LRFWalkLog, Q = root.LRFEquipment, Thumbs = root.LRFThumbs;
  const { h, s, num } = UI;
  const book = () => F.waterFeedOf(App.state.engine);
  const zoneTime = () => Q.farmTimeZone(App.state.plan);
  const today = () => Q.farmDayOf(Date.now(), zoneTime());
  const stamp = () => new Date().toISOString();
  const when = (at, parts) => new Date(at).toLocaleString('en-US', { timeZone: zoneTime(), ...parts });
  const clock = at => when(at, { hour: 'numeric', minute: '2-digit' }).replace(':00', '').toLowerCase();
  const daysBetween = (fromIso, toIso) => E.dayDiff(E.s2d(toIso), E.s2d(fromIso));
  const weekdayOf = iso => E.s2d(iso).toLocaleDateString('en-US', { weekday: 'long' });
  const bed = id => 'Bed ' + (App.state.engine.bedOf(id)?.bed || id);
  const place = row => bed(row.bedId) + ', ' + row.spot;
  const text = (title, hint) => h('span', h('b', title), hint && h('span.walk-note', hint));
  const button = (style, onclick, ...body) => h('button.walk-' + style, { type: 'button', onclick }, body);
  const choice = (title, hint, click) => button('choice', click, text(title, hint));
  const asked = (why, leak) => h('div.walk-why' + (leak ? '.walk-red' : ''), h('b', 'Asked because '), why);
  const pictureSrc = path => root.LRF_BUNDLED?.pictures?.[path] || path;
  const picture = name => h('img', { src: pictureSrc('pictures/r23-' + name + '.webp'), alt: '' });
  const answers = {
    firm: ['Firm all day', 'Held out at 1 pm', 'firm'],
    flagged: ['Flagged, back by evening', 'Limp at 1 pm, firm by 7 pm', 'mid'],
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
  const FAR = ['2 to 3 in.', 'about 3 in.', '3 to 5 in.', '5 to 6 in.', 'over 6 in.'];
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
        'Thick, bunched tip. Very big leaves, bending down.'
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
  const STEM_SIZES = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const STEM_DUE_DAYS = 12;
  const LAST_LOOK_DAYS = 14;
  const lerp3 = (a, b, c, u) => (u >= 0 ? b + (c - b) * u : b + (b - a) * u);
  const middleOf = list => [...list].sort((a, b) => a - b)[1];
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
    return [bed(target.bedId), varName, '6 in. below the tip'].filter(Boolean).join(' · ');
  }
  function signsFor(cropKey, look, lastLook) {
    if (!F.needsSigns(cropKey, look, lastLook)) return [];
    const list = F.SECOND_SIGNS.tomato?.[look > 0 ? 'bullish' : 'lean'] || [];
    return list.map(item => ({ id: item.id, label: SIGN_LABELS[item.id] || item.label }));
  }
  function paintPlant(canvas, svg, meta, u) {
    canvas._walkU = u;
    const stage = canvas.parentElement;
    if (!stage) return;
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    if (!W || !H) return;
    const dpr = Math.min(3, root.devicePixelRatio || 1);
    const side = Math.max(H, Math.min(W, H / 0.69));
    canvas.width = Math.max(1, Math.round(side * dpr));
    canvas.height = Math.max(1, Math.round(side * dpr));
    canvas.style.width = side + 'px';
    canvas.style.height = side + 'px';
    canvas.style.left = (W - side) / 2 + 'px';
    canvas.style.top = '0';
    const im = stripImage(meta.strip);
    if (!im.complete || !im.naturalWidth) {
      if (!canvas._walkWait) {
        canvas._walkWait = true;
        im.addEventListener('load', () => {
          canvas._walkWait = false;
          if (canvas.isConnected) paintPlant(canvas, svg, meta, canvas._walkU);
        }, { once: true });
      }
      return;
    }
    const frame = im.naturalHeight;
    const pos = Math.max(0, Math.min(12, (u + 2) * 3));
    const idx = Math.min(11, Math.floor(pos));
    const mix = pos - idx;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 1 - mix;
    ctx.drawImage(im, idx * frame, 0, frame, frame, 0, 0, canvas.width, canvas.height);
    if (mix > 0.001) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = mix;
      ctx.drawImage(im, (idx + 1) * frame, 0, frame, frame, 0, 0, canvas.width, canvas.height);
    }
    if (!svg) return;
    if (!meta.tomato) {
      svg.replaceChildren();
      return;
    }
    const left = (W - side) / 2;
    const top = side * 2.8 / 19;
    const bottom = side * (2.8 + lerp3(2.3, 4.4, 7.6, u / 2)) / 19;
    const center = left + side * 0.5;
    const x = center + meta.side * (Math.min(side, W) * 0.5 - 26);
    const midY = (top + bottom) / 2;
    const label = FAR[Math.round(u) + 2];
    const pillW = label.length * 6.8 + 16;
    const cx = Math.max(pillW / 2 + 6, Math.min(W - pillW / 2 - 6, x));
    svg.replaceChildren(
      s('g.walk-far-lines',
        s('path.walk-far-guide', { d: `M${center} ${top}H${x}M${center} ${bottom}H${x}` }),
        s('path.walk-far-bar', { d: `M${x} ${top}V${bottom}M${x - 4} ${top}h8M${x - 4} ${bottom}h8` })),
      s('rect.walk-far-pill', { x: cx - pillW / 2, y: midY - 11, width: pillW, height: 22, rx: 11 }),
      s('text.walk-far-text', { x: cx, y: midY + 4.5, 'text-anchor': 'middle' }, label));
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
  function checkMark() {
    return s('svg', { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', stroke: '#fff', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
      s('path', { d: 'M5 12.5l4.7 4.7L19 7.5' }));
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
      for (const week of Object.values(root.LRFFarmWeek.farmWeek(eng, day).weeks)) {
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

  // The crop gives a reading. Only the week's decision for its valve can
  // change a run, including when the leak is on another bed.
  function middayWater(result, row) {
    if (row?.status === 'as-approved') return 'Runs as approved';
    if (!result.reading) return result.action || 'No reading of its own';
    if (row?.call?.why === 'turgor') {
      if (row.call.action === 'Skip a run' && result.action === row.call.action) {
        return 'skip a run while ' + bed(result.meter.bedId).toLowerCase() + ' stays ' + result.meter.band + '.';
      }
      return row.call.action;
    }
    return result.roots ? '' : 'More water, one reading';
  }

  let active;
  function open(gardenId, item) {
    if (!App.feature('water')) return;
    active?.close();
    const day = today();
    const dialog = h('dialog.walk-view', { dataset: { hook: 'walk' }, 'aria-label': 'Walk', oncancel: e => {
      e.preventDefault();
      close();
    } });
    const error = h('div.walk-error', { hidden: true, role: 'alert' });
    const main = h('div.walk-content', { tabIndex: -1 });
    const actions = h('div.walk-actions');
    const date = when(Date.now(), { weekday: 'long', month: 'long', day: 'numeric' });
    dialog.append(h('header.walk-line', h('h2', 'Walk'), h('span.walk-note', date + ' · ' + clock(Date.now())), button('link', close, 'Done')),
      actions, main, error);
    let saved;
    let committing = false;
    let plan = App.state.plan;
    function close() {
      dialog.close();
      dialog.remove();
      if (active?.dialog === dialog) active = null;
    }
    active = { dialog, close, changed: () => {
      if (!committing && App.state.plan !== plan) close();
    } };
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
      dialog.classList.remove('walk-mode-plant');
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
      const row = h('button.walk-choice.walk-plants-row', {
        type: 'button',
        dataset: { hook: 'walk-plants' },
        onclick: () => plant(stop, crops, 0)
      }, h('span', h('b', 'How do the plants look?'), detail));
      return row;
    }

    function plant(stop, crops, idx) {
      const eng = App.state.engine;
      const wf = book();
      const crop = crops[idx];
      const record = kept(stop);
      const lastWalk = lastWalkLook(eng, wf, stop.gardenId, day, crop.key);
      const lastLook = lastWalk ? lastWalk.look : 0;
      const savedRead = lookFromWalk(record, crop.occupants);
      const isFull = crop.key === 'tomato';
      const stemDue = isFull ? isStemDue(wf, stop.gardenId, day) : false;
      const stemTarget = isFull ? pickStemTarget(eng, wf, stop.gardenId, day, crop.occupants) : null;
      const stemHint = stemTarget ? stemHintOf(eng, stemTarget, crop.allOccs) : '';
      const keptStemMm = isFull ? stemFromWalk(record, crop.occupants, stemTarget?.plantingId) : null;

      let u = savedRead.look ?? 0;
      let set = savedRead.look != null;
      let held = false;
      let signs = savedRead.look != null ? savedRead.signs.filter(id => signsFor(crop.key, savedRead.look, lastLook).some(s => s.id === id)) : [];
      let mm = [0, 0, 0];
      let ap = 0;

      const steps = stop.steps;
      const stepIndex = steps.indexOf('plants');
      const progress = h('div.walk-progress', { 'aria-hidden': 'true' }, steps.map((_, i) => h(i <= stepIndex ? 'b' : 'i')));
      const kickLine = stop.name + (stepIndex < 0 ? '' : ' · step ' + (stepIndex + 1) + ' of ' + steps.length);

      const canvas = h('canvas', { role: 'img', 'aria-label': crop.name + ', changing as you slide' });
      const stageSvg = s('svg.walk-stage-svg', { 'aria-hidden': 'true' });
      const stage = h('div.walk-stage', canvas, stageSvg);
      const wordEl = h('b');
      const lastEl = h('em.walk-last');
      const descEl = h('p.walk-note');
      const sayEl = h('div.walk-say', { 'aria-live': 'polite' }, wordEl, lastEl, descEl);
      const moreEl = h('div.walk-more', { hidden: true });
      const stmEl = isFull ? h('div.walk-stm', { hidden: true }) : null;

      const slider = h('input.walk-sl', {
        type: 'range',
        min: -2,
        max: 2,
        step: '0.01',
        value: String(u),
        'aria-label': crop.name,
        'aria-valuetext': WORDS[Math.round(u) + 2],
        dataset: { hook: 'walk-slider' }
      });
      const ticks = h('div.walk-sl-ticks', { 'aria-hidden': 'true' },
        [0, 1, 2, 3, 4].map(i => h('i', { style: { left: i * 25 + '%' } })));
      const wordButtons = WORDS.map((label, i) => {
        const val = i - 2;
        return h('button', { type: 'button', dataset: { word: String(val) }, onclick: () => settle(val) }, label);
      });
      const ctlEl = h('div.walk-ctl', h('div.walk-sl-wrap', ticks, slider), h('div.walk-wd', wordButtons));

      const backBtn = h('button.walk-back-key', {
        type: 'button',
        onclick: () => (idx > 0 ? plant(stop, crops, idx - 1) : list())
      }, 'Back');
      const nextBtn = h('button.walk-key.walk-next-key', {
        type: 'button',
        dataset: { hook: 'walk-next' },
        onclick: commit
      });
      const footEl = h('div.walk-foot', backBtn, nextBtn);

      const headEl = h('div.walk-plant-hd',
        h('div.walk-kick', kickLine),
        h('h3.walk-plant-title', crop.name, crop.where && h('small.walk-plant-where', ' · ' + crop.where)),
        h('p.walk-note.walk-plant-prompt', 'Slide until the picture matches most of them.'));
      const card = h('section.walk-card.walk-plant-card', { dataset: { crop: crop.key } },
        headEl, stage, sayEl, moreEl, stmEl, ctlEl, footEl);

      const stemOn = () => isFull && (stemDue || (set && Math.round(u) !== 0));
      const reducedMotion = () => root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const flashEl = el => {
        if (!el || reducedMotion()) return;
        el.classList.add('is-flash');
        setTimeout(() => {
          el.classList.remove('is-flash');
        }, 550);
      };

      function refreshFoot() {
        const st = stemOn();
        const count = mm.filter(Boolean).length;
        const z = set ? Math.round(u) : 0;
        const showingSigns = Boolean(set && z !== 0 && F.needsSigns(crop.key, z, lastLook));
        const none = showingSigns && signs.length === 0;
        const noStem = st && count === 0 && keptStemMm == null;
        nextBtn.disabled = st && count > 0 && count < 3;
        if (nextBtn.disabled) nextBtn.textContent = 'Measure all three';
        else if (!set) nextBtn.textContent = 'Looks balanced';
        else if (none) nextBtn.textContent = noStem ? 'None seen · no stems' : 'None of these';
        else nextBtn.textContent = noStem ? 'Next · no stems' : 'Next';
      }

      function refreshStem(flashedSlot, flashedMm) {
        if (!stmEl) {
          refreshFoot();
          return;
        }
        if (!stemOn()) {
          card.classList.remove('is-stem');
          if (!stmEl.hidden) {
            stmEl.replaceChildren();
            stmEl.hidden = true;
            if (!stemDue) {
              mm = [0, 0, 0];
              ap = 0;
            }
          }
          refreshFoot();
          return;
        }
        card.classList.add('is-stem');
        stmEl.hidden = false;
        const count = mm.filter(Boolean).length;
        const noteText = stemHint + (keptStemMm != null && count === 0 ? ' · kept ' + keptStemMm + ' mm' : '');
        const slotButtons = mm.map((val, i) => {
          const cls = 'walk-pl-btn' + (i === ap ? ' is-at' : '') + (val ? ' is-got' : '');
          return h('button.' + cls.replace(/ /g, '.'), {
            type: 'button',
            dataset: { plantSlot: String(i) },
            'aria-label': 'Plant ' + (i + 1) + (val ? ', ' + val + ' mm' : ''),
            'aria-pressed': String(i === ap),
            onclick: () => {
              ap = i;
              refreshStem();
            }
          }, h('small', i === ap && !val ? 'now' : 'plant ' + (i + 1)), h('b', val ? String(val) : '–'));
        });
        const sizeButtons = STEM_SIZES.map(v => {
          const who = mm.map((x, i) => (x === v ? i + 1 : 0)).filter(Boolean);
          const isOn = ap >= 0 && mm[ap] === v;
          const btn = h('button.walk-dk-btn' + (isOn ? '.is-on' : ''), {
            type: 'button',
            dataset: { mm: String(v) },
            'aria-label': v + ' mm',
            onclick: () => {
              if (ap < 0) return;
              const was = ap;
              mm[was] = v;
              ap = mm.findIndex(x => !x);
              refreshStem(was, v);
            }
          }, h('span', String(v)), h('i.walk-disc-dot', { style: { '--mm': String(v) }, 'aria-hidden': 'true' }), h('em', who.join(' ')));
          return btn;
        });
        stmEl.replaceChildren(
          h('div.walk-sth', h('span', h('b', 'Stem diameter'), h('span.walk-note', noteText)), h('span.walk-pl', slotButtons)),
          h('div.walk-dk', sizeButtons));
        if (flashedSlot != null) flashEl(slotButtons[flashedSlot]);
        if (flashedMm != null) flashEl(sizeButtons[STEM_SIZES.indexOf(flashedMm)]);
        refreshFoot();
      }

      function refreshSay() {
        const z = Math.round(u);
        paintPlant(canvas, stageSvg, crop, u);
        slider.value = String(u);
        slider.setAttribute('aria-valuetext', WORDS[z + 2]);
        wordEl.className = set || held ? wordClass(z) : 'walk-word-un';
        wordEl.textContent = WORDS[z + 2];
        lastEl.textContent = set && lastWalk ? 'last ' + weekdayOf(lastWalk.date) + ': ' + WORDS[lastWalk.look + 2] : '';
        descEl.textContent = crop.say[z + 2];
        for (const btn of wordButtons) {
          const activeWord = Number(btn.dataset.word) === z;
          btn.classList.toggle('is-on', activeWord);
          btn.setAttribute('aria-pressed', String(activeWord && (set || held)));
        }
      }

      function refreshMore() {
        const z = set ? Math.round(u) : 0;
        const available = signsFor(crop.key, z, lastLook);
        if (available.length) {
          signs = signs.filter(id => available.some(item => item.id === id));
          const buttons = available.map(item => {
            const on = signs.includes(item.id);
            const btn = h('button.walk-sign', {
              type: 'button',
              dataset: { sign: item.id },
              'aria-pressed': String(on),
              onclick: () => {
                const pos = signs.indexOf(item.id);
                if (pos < 0) signs.push(item.id);
                else signs.splice(pos, 1);
                btn.setAttribute('aria-pressed', String(pos < 0));
                refreshFoot();
              }
            },
            h('img', { src: pictureSrc('pictures/look-sign-' + item.id + '.webp'), alt: '' }),
            h('span', item.label),
            h('i.walk-sign-tick', { 'aria-hidden': 'true' }, checkMark()));
            return btn;
          });
          moreEl.replaceChildren(h('div.walk-sg', h('h4.walk-sg-title', 'Seeing any of these?'), h('div.walk-sgs', buttons)));
          moreEl.hidden = false;
        } else if (z !== 0) {
          signs = [];
          const again = Boolean(lastWalk && Math.sign(lastWalk.look) === Math.sign(z));
          moreEl.replaceChildren(h('p.walk-once',
            again ? [h('b', 'Two Mondays running.'), ' That is enough to steer on.']
              : [h('b', 'One Monday isn’t enough to steer on.'), ' The same again next Monday is.']));
          moreEl.hidden = false;
        } else {
          signs = [];
          moreEl.replaceChildren();
          moreEl.hidden = true;
        }
        card.classList.toggle('is-off', !moreEl.hidden);
        refreshStem();
        refreshSay();
      }

      function settle(val) {
        u = Math.max(-2, Math.min(2, Math.round(val)));
        set = true;
        refreshMore();
      }

      slider.addEventListener('pointerdown', () => {
        held = true;
        refreshSay();
      });
      slider.addEventListener('input', () => {
        u = Number(slider.value);
        if (!held) set = true;
        refreshSay();
      });
      const finishDrag = () => {
        if (!held) return;
        held = false;
        settle(Number(slider.value));
      };
      slider.addEventListener('pointerup', finishDrag);
      slider.addEventListener('pointercancel', finishDrag);
      slider.addEventListener('change', () => {
        held = false;
        settle(Number(slider.value));
      });
      slider.addEventListener('keydown', e => {
        const delta = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
        if (delta != null) {
          e.preventDefault();
          settle(Math.round(u) + delta);
        } else if (e.key === 'Home') {
          e.preventDefault();
          settle(-2);
        } else if (e.key === 'End') {
          e.preventDefault();
          settle(2);
        }
      });

      function commit() {
        const headScale = set ? Math.round(u) : 0;
        const validSigns = signsFor(crop.key, headScale, lastLook);
        const keepSigns = validSigns.length ? signs.filter(id => validSigns.some(item => item.id === id)) : [];
        const stemsReady = stemOn() && mm.every(Boolean);
        const clearStem = isFull && !stemDue && headScale === 0;
        save(() => {
          let next = book();
          const at = stamp();
          for (const occ of crop.occupants) {
            next = K.plant(next, stop.gardenId, day, {
              plantingId: occ.plantingId,
              varietyId: occ.varietyId,
              headScale,
              signs: keepSigns,
              at
            });
          }
          if (stemsReady && stemTarget) {
            next = K.plant(next, stop.gardenId, day, {
              plantingId: stemTarget.plantingId,
              varietyId: stemTarget.varietyId,
              plant: 2,
              headMm: middleOf(mm),
              at
            });
          } else if (clearStem) {
            const wk = next.walks?.[K.keyOf(stop.gardenId, day)];
            for (const occ of crop.occupants) {
              if (wk?.plants?.[occ.plantingId + '|2']) {
                next = K.remove(next, stop.gardenId, day, 'plants', occ.plantingId + '|2');
              }
            }
          }
          return next;
        }, crop.short + ' saved', () => {
          if (idx + 1 < crops.length) return plant(stop, crops, idx + 1);
          const freshStop = route(day, stop.gardenId)[0] || stop;
          const freshRec = kept(freshStop);
          const pendingMidday = freshStop.turgor.find(q => !freshRec?.turgor?.[q.crop]);
          if (pendingMidday) return midday(freshStop, pendingMidday);
          list();
        });
      }

      show(null, progress, card);
      dialog.classList.add('walk-mode-plant');
      refreshMore();
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => {
          if (!canvas.isConnected) {
            ro.disconnect();
            return;
          }
          requestAnimationFrame(() => {
            if (canvas.isConnected) paintPlant(canvas, stageSvg, crop, u);
          });
        });
        ro.observe(stage);
      }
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
          stop.leaks.map(row => choice('Any leaks?', row.name + (row.zoneIds.every(id => record?.leaks?.['none|' + id]) ? ' · No leak' : ''), () => ask(stop, row))),
          leaks.map(row => choice(row.fixedAt ? 'Fixed' : 'To do', place(row) + ' · ' + F.LEAK_KINDS[row.kind]?.label, () => todo(row))),
          tasksAt(stop.gardenId),
          stop.turgor.map(q => {
            const answer = answers[record?.turgor?.[q.crop]?.answer];
            return choice('How do they hold up?', q.label + (answer ? ' · ' + answer[0] : ''), () => midday(stop, q));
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

    function ask(stop, row) {
      const clear = () => save(() => {
        let next = book();
        for (const zoneId of row.zoneIds) {
          next = K.leak(next, next.zones[zoneId].gardenId, day, { zoneId, result: 'none', at: stamp() });
        }
        return next;
      }, 'No leak found', list);
      question(stop, 'leaks', 'Any leaks?', list,
        asked(leakReason(row), true), h('span.walk-note', 'Check ' + row.name + ' and the header by the door for wet mulch, a spray or a puddle.'),
        choice('No leak', 'The next fill decides', clear),
        choice('Found one', 'Where, what kind, a photo', () => where(stop, row, {})));
    }

    function where(stop, row, draft) {
      const zones = (row?.zoneIds || stop.zones).map(id => book().zones?.[id]).filter(Boolean);
      const rise = row?.signs.find(sign => sign.kind === 'rise');
      const grid = h('div.walk-grid', h('span'), K.SPOTS.map(spot => h('span.walk-kick', spot)));
      const back = row ? () => ask(stop, row) : () => anything(stop);
      const next = button('key', () => kind(stop, row, draft), 'Next');
      const beds = zones.flatMap(z => z.beds || []);
      for (const zone of zones) {
        for (const bedId of zone.beds || []) {
          const label = bed(bedId);
          const shared = beds.indexOf(bedId) !== beds.lastIndexOf(bedId);
          const garden = App.state.engine.gardenOf(App.state.engine.bedOf(bedId));
          const name = [garden?.id !== stop.gardenId && garden?.name, label, shared && zone.name].filter(Boolean).join(' · ');
          grid.append(h('b', name));
          for (const spot of K.SPOTS) {
            const marked = rise?.bedId === bedId && rise.spot === spot;
            const pick = () => {
              Object.assign(draft, { bedId, spot, zoneId: zone.id });
              for (const other of grid.querySelectorAll('button')) {
                other.setAttribute('aria-pressed', String(other === cell));
              }
              next.disabled = false;
              next.textContent = 'Next · ' + place(draft).toLowerCase();
            };
            const cell = h('button', { type: 'button', onclick: pick, 'aria-label': name + ', ' + spot + (marked ? ', meter rose' : ''),
              'aria-pressed': 'false', dataset: { bed: bedId, spot } },
              s('svg', { viewBox: '0 0 12 14', width: 14, height: 16, 'aria-hidden': 'true' },
                s('path', { d: 'M6 0.6C6 0.6 1 6.4 1 9.2A5 5 0 0 0 11 9.2C11 6.4 6 0.6 6 0.6Z' })),
              marked && h('i.walk-meter'));
            grid.append(cell);
            if (draft.zoneId === zone.id && draft.bedId === bedId && draft.spot === spot) pick();
          }
        }
      }
      next.disabled = !draft.bedId;
      question(stop, row ? 'leaks' : 'look', 'Where?', back, grid,
        rise && h('span.walk-note.walk-line', h('i.walk-meter'), 'The meter that rose'),
        beds.length ? next : h('span.walk-note', 'Set up a water zone with beds in Irrigation first.'));
    }

    function kind(stop, row, draft) {
      const input = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
      const photo = button('photo', () => input.click());
      const tiles = h('div.walk-tiles');
      const submit = button('key', record, 'Add to To do');
      function refresh() {
        submit.disabled = !draft.kind;
        photo.replaceChildren();
        if (draft.uri) photo.append(h('img', { src: draft.uri, alt: 'Photo from the walk' }));
        photo.append(draft.uri ? text('Photo added', 'Retake') : text('Add a photo'));
        for (const el of tiles.children) el.setAttribute('aria-pressed', String(el.dataset.kind === draft.kind));
      }
      for (const [code, value] of Object.entries(F.LEAK_KINDS)) {
        const el = button('tile', () => {
          draft.kind = code;
          refresh();
        }, picture('leak-' + code), h('b', value.label));
        el.dataset.kind = code;
        tiles.append(el);
      }
      input.onchange = async () => {
        const file = input.files[0];
        if (!file) return;
        input.value = '';
        photo.disabled = submit.disabled = true;
        try {
          const uri = await Thumbs.make(file);
          if (!dialog.contains(input)) return;
          draft.uri = uri;
          error.hidden = true;
        } catch {
          if (dialog.contains(input)) fail('That picture could not be read. Take another photo.');
        } finally {
          photo.disabled = false;
          refresh();
        }
      };

      async function record() {
        const id = App.uid();
        const { bedId, spot, zoneId, kind } = draft;
        const garden = book().zones[zoneId].gardenId;
        const controls = dialog.querySelectorAll('button:enabled');
        const photoId = draft.uri ? 'walk-' + id : '';
        const found = () => K.leak(book(), garden, day, { id, zoneId, bedId, spot, kind, photo: photoId, result: 'found', at: stamp() });
        try {
          if (photoId) {
            // Only put a reference in the plan once the planner has kept the
            // picture. Don't finish a save on a different walk or after Back.
            for (const b of controls) b.disabled = true;
            const stored = await App.keepThumb(photoId, draft.uri);
            if (!dialog.contains(submit)) return;
            if (!stored) return fail('Could not keep the picture on this phone. Try saving it again.');
          }
          save(found, 'Leak added to To do', next => todo(next.walks[K.keyOf(garden, day)].leaks[id]));
        } catch (ex) {
          fail(ex.message);
        } finally {
          for (const b of controls) b.disabled = false;
        }
      }
      refresh();
      question(stop, row ? 'leaks' : 'look', 'What kind?', () => where(stop, row, draft), tiles, input, photo, submit);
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
      const leak = choice('Leak', 'Where, what kind, a photo', () => where(stop, null, {}));
      leak.classList.add('walk-current');
      question(stop, 'look', 'Anything new?', list, tiles, h('div.walk-kick', 'Drip and water'), leak,
        water('drySpot', 'Dry spot', 'Not wetting'), water('puddle', 'Puddle', 'Standing after a run'));
    }

    function midday(stop, q) {
      const garden = stop.gardenId;
      const current = kept(stop)?.turgor?.[q.crop];
      const choices = F.TURGOR.map(answer => {
        const [title, hint, photo] = answers[answer];
        const el = button('choice', () => {
          if (current?.answer === answer) return;
          save(() => K.turgor(book(), garden, day, { ...q, answer, at: stamp() }), 'Midday check saved', () => midday(stop, q));
        }, picture('turgor-' + photo), text(title, hint));
        el.dataset.answer = answer;
        el.setAttribute('aria-pressed', String(current?.answer === answer));
        return el;
      });
      let roots;
      let note;
      if (current) {
        const result = F.turgorReading(current.answer, current);
        const week = root.LRFFarmWeek.farmWeek(App.state.engine, day).weeks[garden];
        const row = week?.rows.water.find(r => r.unitId === result.meter?.zoneId);
        const water = middayWater(result, row);
        if (result.roots) {
          const tasks = week?.tasks || [];
          const jobs = tasks.filter(t => t.kind === 'roots' && t.crop === q.crop);
          const keptTasks = K.tasks(book()).filter(t => t.gardenId === garden && (!t.done || t.done === day));
          const taskFor = job => keptTasks.find(t => t.bedId === job.bedId && t.text === job.text);
          const missing = jobs.filter(job => !taskFor(job));
          const add = () => save(() => {
            let next = book();
            for (const { text, bedId } of missing) {
              next = K.task(next, { id: App.uid(), text, bedId, gardenId: garden, date: day, at: stamp() });
            }
            return next;
          }, 'Root check added to To do', () => midday(stop, q));
          roots = h('section.walk-card.walk-roots', h('div.walk-kick', 'What it means'), h('h3', 'Roots, not thirst'),
            h('span.walk-chip' + (result.meter.band === 'Ideal' ? '.walk-green' : ''), bed(result.meter.bedId) + ' meter: ' + result.meter.band),
            h('span', 'Limp with wet ground: the roots aren’t taking water up. More water makes it worse.'),
            h('span.walk-note', h('b', 'Less water, one reading'), water && ' · ' + water),
            missing.length ? button('key', add, 'Add a To do: look at the roots') :
              jobs.map(job => h('span.walk-note', taskFor(job).done ? 'Done · ' : 'To do · ', job.text)));
        } else {
          note = result.agrees
            ? h('span', bed(result.meter.bedId) + ' meter: ' + result.meter.band + ' · ', h('b', water))
            : h('span.walk-note', water);
        }
      }
      question(stop, 'turgor', 'How do they hold up?', list,
        !current && asked(middayReason(q), false),
        !current && h('span.walk-note', q.label + ', the last three days. The top third, at 1 pm and 7 pm.'),
        h('div.walk-pictures' + (current ? '.walk-answered' : ''), choices), note);
      if (roots) main.append(roots);
    }

    if (item?.open) return todo(item.open);
    if (item) {
      const stop = route(day, gardenId)[0];
      if (stop) return ask(stop, item);
    }
    list();
  }

  App.on('view', () => active?.close());
  App.on('plan', () => active?.changed());
  root.addEventListener('lrf:leak-walk', event => {
    event.preventDefault();
    open(event.detail.gardenId, event.detail);
  });
  root.LRFWalkView = { open };
})(window);
