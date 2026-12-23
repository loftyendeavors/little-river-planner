/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · plant pages: look, signs and three stems (#1179). */
(function (root) {
  'use strict';
  const Walk = root.LRFWalkView;
  const UI = root.LRFUI;
  const F = root.LRFCore;
  const K = root.LRFWalkLog;
  if (!Walk || !UI || !F || !K) return;

  const { h, s, num } = UI;
  const {
    WORDS,
    pictureSrc,
    stamp,
    weekdayOf,
    cap,
    low,
    rowBtn,
    stripImage,
    lookFromWalk,
    stemFromWalk,
    lastWalkLook,
    isStemDue,
    pickStemTarget,
    stemHintOf,
    signsFor
  } = Walk.kit;

  const FAR = ['2 to 3 in.', 'about 3 in.', '3 to 5 in.', '5 to 6 in.', 'over 6 in.'];
  const STEM_SIZES = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const lerp3 = (a, b, c, u) => (u >= 0 ? b + (c - b) * u : b + (b - a) * u);
  const middleOf = list => [...list].sort((a, b) => a - b)[1];
  const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
  const reducedMotion = () => Boolean(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  function paintPlant(canvas, svg, meta, u) {
    canvas._walkU = u;
    const stage = canvas.parentElement;
    if (!stage) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(3, root.devicePixelRatio || 1);
    const side = Math.max(height, Math.min(width, height / 0.69));
    canvas.width = Math.max(1, Math.round(side * dpr));
    canvas.height = Math.max(1, Math.round(side * dpr));
    canvas.style.width = side + 'px';
    canvas.style.height = side + 'px';
    canvas.style.left = (width - side) / 2 + 'px';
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
    const left = (width - side) / 2;
    const top = side * 2.8 / 19;
    const bottom = side * (2.8 + lerp3(2.3, 4.4, 7.6, u / 2)) / 19;
    const center = left + side * 0.5;
    const x = center + meta.side * (Math.min(side, width) * 0.5 - 34);
    const midY = (top + bottom) / 2;
    const label = FAR[Math.round(u) + 2];
    const pillW = label.length * 6.8 + 20;
    const cx = Math.max(pillW / 2 + 8, Math.min(width - pillW / 2 - 8, x));
    svg.replaceChildren(
      s('g.w-far-lines',
        s('path.w-far-guide', { d: `M${center} ${top}H${x}M${center} ${bottom}H${x}` }),
        s('path.w-far-bar', { d: `M${x} ${top}V${bottom}M${x - 4} ${top}h8M${x - 4} ${bottom}h8` })),
      s('rect.w-far-pill', { x: cx - pillW / 2, y: midY - 13, width: pillW, height: 26, rx: 13 }),
      s('text.w-far-text', { x: cx, y: midY + 5, 'text-anchor': 'middle' }, label));
  }

  function paintStemOverlay(svg, mm) {
    const k = mm || 11;
    const r = k / 25.4 / 2 * 0.98775;
    const px = x => (x + 0.67) / 1.9 * 900;
    const left = px(-0.0048 - r);
    const right = px(-0.0048 + r);
    const y = 380;
    const center = (left + right) / 2;
    const label = mm ? mm + ' mm' : '? mm';
    const bw = label.length * 25 + 48;
    const txt = s('text', {
      x: center,
      y: y - 104,
      'text-anchor': 'middle',
      fill: mm ? '#fff' : '#13241c'
    }, label);
    txt.setAttribute('font-size', '48');
    txt.setAttribute('font-weight', '600');
    svg.replaceChildren(
      s('path', {
        d: `M${left} ${y - 60}V${y + 60}M${right} ${y - 60}V${y + 60}`,
        stroke: '#13241c',
        'stroke-width': 5,
        'stroke-linecap': 'round'
      }),
      s('path', {
        d: `M${left + 8} ${y}H${right - 8}`,
        stroke: '#fff',
        'stroke-width': 14,
        opacity: 0.8
      }),
      s('path', {
        d: `M${left + 8} ${y}H${right - 8}M${left + 30} ${y - 18}L${left + 7} ${y}L${left + 30} ${y + 18}M${right - 30} ${y - 18}L${right - 7} ${y}L${right - 30} ${y + 18}`,
        fill: 'none',
        stroke: '#13241c',
        'stroke-width': 7,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      }),
      s('rect', {
        x: center - bw / 2,
        y: y - 160,
        width: bw,
        height: 78,
        rx: 39,
        fill: mm ? '#13241c' : '#fff',
        stroke: '#13241c',
        'stroke-width': 4
      }),
      txt);
  }

  function findCrop(ctx, cropKey) {
    return ctx.house.crops.find(c => c.key === cropKey) || null;
  }

  function lookPage(ctx, cropKey) {
    const crop = findCrop(ctx, cropKey);
    if (!crop) return ctx.next();
    const savedRead = lookFromWalk(ctx.walk, crop.occupants);
    const lastWalk = lastWalkLook(ctx.engine, ctx.book, ctx.house.id, ctx.day, crop.key);
    const lastLook = lastWalk ? lastWalk.look : 0;
    const isFull = crop.key === 'tomato';
    const stemDue = isFull ? isStemDue(ctx.book, ctx.house.id, ctx.day) : false;

    let u = savedRead.look ?? 0;
    let z = u;
    let set = savedRead.look != null;
    let run = 0;

    const canvas = h('canvas', { role: 'img', 'aria-label': crop.name });
    const stageSvg = s('svg', { 'aria-hidden': 'true' });
    const stage = h('div.w-stage.w-plant', canvas, stageSvg);
    const wordEl = h('b');
    const lastEl = h('em');
    const descEl = h('p');
    const sayEl = h('div.w-say', { 'aria-live': 'polite' }, wordEl, lastEl, descEl);
    const wordBtns = WORDS.map((label, i) => {
      const value = i - 2;
      return h('button', {
        type: 'button',
        dataset: { word: String(value) },
        'aria-pressed': 'false',
        onclick: () => choose(value)
      }, label);
    });
    const answersEl = h('div.w-an.w-n5', ...wordBtns);

    ctx.page({
      stage: 0,
      crop: crop.key,
      title: crop.name,
      note: 'How do most of them look?' + (crop.where ? ' ' + cap(crop.where) + '.' : ''),
      body: [stage, sayEl, answersEl],
      key: ''
    });

    function show() {
      for (const btn of wordBtns) {
        btn.setAttribute('aria-pressed', String(set && Number(btn.dataset.word) === z));
      }
      wordEl.textContent = WORDS[z + 2];
      wordEl.className = set ? 'w-c' + Math.abs(z) : '';
      descEl.textContent = crop.say[z + 2];
      lastEl.textContent = set && lastWalk
        ? 'Last ' + weekdayOf(lastWalk.date) + ': ' + WORDS[lastWalk.look + 2]
        : '';
      ctx.key(set ? 'Next' : 'Looks balanced');
    }

    function glide(to) {
      const from = u;
      const token = ++run;
      const started = performance.now();
      const duration = reducedMotion() ? 1 : 240;
      const step = now => {
        if (token !== run || !canvas.isConnected) return;
        const q = Math.min(1, (now - started) / duration);
        u = from + (to - from) * (1 - (1 - q) ** 3);
        paintPlant(canvas, stageSvg, crop, q === 1 ? to : u);
        if (q < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }

    function choose(val) {
      z = Math.max(-2, Math.min(2, Math.round(val)));
      set = true;
      show();
      glide(z);
    }

    // The picture slides under a thumb from where it is: a finger landing on it moves nothing.
    let x0 = null;
    let u0 = 0;
    stage.onpointerdown = e => {
      if (e.button && e.button !== 0) return;
      x0 = e.clientX;
      u0 = u;
      run++;
      try {
        stage.setPointerCapture?.(e.pointerId);
      } catch (_) {
        // Synthetic pointer events may have no active pointer to capture.
      }
    };
    stage.onpointermove = e => {
      if (x0 == null) return;
      u = Math.max(-2, Math.min(2, u0 + (e.clientX - x0) / 72));
      paintPlant(canvas, stageSvg, crop, u);
    };
    const endDrag = e => {
      if (x0 == null) return;
      const far = Math.abs(e.clientX - x0) > 12;
      x0 = null;
      if (far) choose(Math.round(u));
      else glide(z);
    };
    stage.onpointerup = endDrag;
    stage.onpointercancel = endDrag;

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => {
        if (canvas.isConnected) {
          requestAnimationFrame(() => {
            if (canvas.isConnected) paintPlant(canvas, stageSvg, crop, u);
          });
        }
      });
      ro.observe(stage);
      ctx.onCleanup(() => {
        run++;
        ro.disconnect();
      });
    } else {
      ctx.onCleanup(() => {
        run++;
      });
    }

    paintPlant(canvas, stageSvg, crop, u);
    show();

    ctx.onNext(() => {
      const headScale = set ? z : 0;
      const changed = savedRead.look !== headScale;
      const validSigns = signsFor(crop.key, headScale, lastLook);
      const keepSigns = !changed && validSigns.length
        ? savedRead.signs.filter(id => validSigns.some(item => item.id === id))
        : [];
      const clearStem = isFull && !stemDue && headScale === 0;
      const existingPlants = ctx.walk?.plants || {};
      const hasStemToClear = clearStem && crop.occupants.some(occ => Boolean(existingPlants[occ.plantingId + '|2']));
      const allOccsSame = !changed && crop.occupants.every(occ => {
        const row = existingPlants[occ.plantingId + '|1'];
        if (!row || row.headScale !== headScale) return false;
        const rowSigns = Array.isArray(row.signs) ? row.signs : [];
        return sameSet(rowSigns, keepSigns);
      });

      if (isFull && changed) {
        ctx.session.noStem = false;
        if (headScale === 0 && !stemDue) {
          ctx.session.mm = [0, 0, 0];
          ctx.session.mmFill = false;
        }
      }

      if (allOccsSame && !hasStemToClear) {
        return ctx.next();
      }

      ctx.save(() => {
        let next = ctx.book;
        const at = stamp();
        for (const occ of crop.occupants) {
          next = K.plant(next, ctx.house.id, ctx.day, {
            plantingId: occ.plantingId,
            varietyId: occ.varietyId,
            headScale,
            signs: keepSigns,
            at
          });
        }
        if (clearStem) {
          const wk = next.walks?.[K.keyOf(ctx.house.id, ctx.day)];
          for (const occ of crop.occupants) {
            if (wk?.plants?.[occ.plantingId + '|2']) {
              next = K.remove(next, ctx.house.id, ctx.day, 'plants', occ.plantingId + '|2');
            }
          }
        }
        return next;
      }, crop.short + ' saved', () => ctx.next());
    });
  }

  function signsShow(ctx, crop) {
    const read = lookFromWalk(ctx.walk, crop.occupants);
    const z = read.look || 0;
    const lastWalk = lastWalkLook(ctx.engine, ctx.book, ctx.house.id, ctx.day, crop.key);
    const lastLook = lastWalk ? lastWalk.look : 0;
    return F.needsSigns(crop.key, z, lastLook);
  }

  function signsPage(ctx, cropKey) {
    const crop = findCrop(ctx, cropKey);
    if (!crop) return ctx.next();
    const savedRead = lookFromWalk(ctx.walk, crop.occupants);
    const z = savedRead.look || 0;
    const lastWalk = lastWalkLook(ctx.engine, ctx.book, ctx.house.id, ctx.day, crop.key);
    const lastLook = lastWalk ? lastWalk.look : 0;
    const available = signsFor(crop.key, z, lastLook);
    if (!available.length) return ctx.next();

    const validIds = new Set(available.map(item => item.id));
    const initial = savedRead.signs.filter(id => validIds.has(id));
    const got = [...initial];

    const rows = available.map(item => {
      const btn = rowBtn({
        pic: 'pictures/look-sign-' + item.id + '.webp',
        title: item.label,
        pressed: got.includes(item.id),
        attrs: { dataset: { sign: item.id } },
        onclick: () => {
          const idx = got.indexOf(item.id);
          if (idx < 0) got.push(item.id);
          else got.splice(idx, 1);
          btn.setAttribute('aria-pressed', String(idx < 0));
          ctx.key(got.length ? 'Next' : 'None of these');
        }
      });
      return btn;
    });

    ctx.page({
      stage: 0,
      crop: crop.key,
      title: 'Any of these on them?',
      note: crop.short + ', ' + low(WORDS[z + 2]) + '. Press each one you see.',
      body: h('div.w-rows', ...rows),
      key: got.length ? 'Next' : 'None of these'
    });

    ctx.onNext(() => {
      const existingPlants = ctx.walk?.plants || {};
      const unchanged = sameSet(got, initial) && crop.occupants.every(occ => {
        const row = existingPlants[occ.plantingId + '|1'];
        if (!row || row.headScale !== z) return false;
        const rowSigns = Array.isArray(row.signs) ? row.signs : [];
        return sameSet(rowSigns, got);
      });
      if (unchanged) return ctx.next();
      ctx.save(() => {
        let next = ctx.book;
        const at = stamp();
        for (const occ of crop.occupants) {
          next = K.plant(next, ctx.house.id, ctx.day, {
            plantingId: occ.plantingId,
            varietyId: occ.varietyId,
            headScale: z,
            signs: got,
            at
          });
        }
        return next;
      }, crop.short + ' signs saved', () => ctx.next());
    });
  }

  function stemShow(ctx, crop) {
    if (crop.key !== 'tomato') return [];
    const read = lookFromWalk(ctx.walk, crop.occupants);
    const z = read.look || 0;
    const due = isStemDue(ctx.book, ctx.house.id, ctx.day);
    if (!z && !due) return [];
    const target = pickStemTarget(ctx.engine, ctx.book, ctx.house.id, ctx.day, crop.occupants);
    if (!target) return [];
    return ctx.session.noStem ? [0] : [0, 1, 2];
  }

  function stemPage(ctx, idx) {
    const i = Number(idx);
    const crop = findCrop(ctx, 'tomato');
    if (!crop) return ctx.next();
    const target = pickStemTarget(ctx.engine, ctx.book, ctx.house.id, ctx.day, crop.occupants);
    if (!target) return ctx.next();
    const hint = stemHintOf(ctx.engine, target, crop.allOccs);
    const keptMm = stemFromWalk(ctx.walk, crop.occupants, target.plantingId);
    const keptText = keptMm != null ? num(keptMm, 1) + ' mm' : '';
    const skipLabel = keptText ? 'Keep ' + keptText : 'Skip the stems';

    const img = h('img', { alt: 'A tomato stem, close up' });
    const stageSvg = s('svg', { viewBox: '0 0 900 675', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' });
    const stage = h('div.w-stage', img, stageSvg);
    const capText = keptText
      ? 'Saved middle: ' + keptText + '. The dots show each size, cut across.'
      : 'The dots show each size, cut across.';
    const capEl = h('p.w-cap', h('span', capText));
    const sizeBtns = STEM_SIZES.map(v => h('button', {
      type: 'button',
      dataset: { mm: String(v) },
      'aria-label': v + ' mm',
      'aria-pressed': 'false',
      onclick: () => pickSize(v)
    }, String(v), h('i', { style: { '--mm': String(v) }, 'aria-hidden': 'true' })));
    const gridEl = h('div.w-an.w-n5.w-mm', ...sizeBtns);

    ctx.page({
      stage: 0,
      crop: 'tomato',
      title: 'Stem, plant ' + (i + 1) + ' of 3',
      note: hint,
      body: [stage, capEl, gridEl],
      key: ''
    });

    function show() {
      const mm = ctx.session.mm[i];
      const k = mm || 11;
      img.src = pictureSrc('pictures/stem-' + k + '.webp');
      paintStemOverlay(stageSvg, mm);
      for (const btn of sizeBtns) {
        btn.setAttribute('aria-pressed', String(Number(btn.dataset.mm) === mm));
      }
      ctx.key(mm ? 'Next' : skipLabel, false);
    }

    function pickSize(v) {
      if (ctx.session.mm[i] === v) {
        ctx.session.mm[i] = 0;
      } else {
        ctx.session.mm[i] = v;
        ctx.session.noStem = false;
      }
      show();
    }

    function afterStems(fromSkip) {
      const list = ctx.pages();
      let lastStem = -1;
      for (let j = 0; j < list.length; j++) {
        if (list[j].name === 'stem') lastStem = j;
      }
      const nextPage = lastStem >= 0 ? list[lastStem + 1] : null;
      const opts = fromSkip && i > 0 ? { from: 'stem:0' } : undefined;
      if (nextPage) ctx.go(nextPage, opts);
      else ctx.go(null);
    }

    function skipStems() {
      ctx.session.noStem = true;
      ctx.session.mm = [0, 0, 0];
      ctx.session.mmFill = false;
      afterStems(true);
    }

    show();

    ctx.onNext(() => {
      const mm = ctx.session.mm[i];
      if (!mm) return skipStems();
      if (i < 2 && !ctx.session.mmFill) {
        return ctx.go('stem:' + (i + 1));
      }
      const missing = ctx.session.mm.findIndex(v => !v);
      if (missing >= 0) {
        ctx.session.mmFill = true;
        return ctx.go('stem:' + missing);
      }
      ctx.session.mmFill = false;
      const middle = middleOf(ctx.session.mm);
      const savedTargetMm = ctx.walk?.plants?.[target.plantingId + '|2']?.headMm;
      if (savedTargetMm === middle) {
        return afterStems(false);
      }
      ctx.save(() => K.plant(ctx.book, ctx.house.id, ctx.day, {
        plantingId: target.plantingId,
        varietyId: target.varietyId,
        plant: 2,
        headMm: middle,
        at: stamp()
      }), 'Stem saved', () => afterStems(false));
    });
  }

  Walk.register('look', { stage: 0, show: () => true, render: lookPage });
  Walk.register('signs', { stage: 0, show: signsShow, render: signsPage });
  Walk.register('stem', { stage: 0, show: stemShow, render: stemPage });
})(window);
