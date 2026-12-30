/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · plant pages: how a crop looks, the signs that go with it, and three stems on the wheel. */
(function (root) {
  'use strict';
  const Walk = root.LRFWalkView;
  const UI = root.LRFUI;
  const P = root.LRFParts;
  const F = root.LRFCore;
  const K = root.LRFWalkLog;
  if (!Walk || !UI || !P || !F || !K) return;

  const { h, s, num } = UI;
  const { WORDS, ASK, pictureSrc, plantBox, stamp, weekdayOf, cap, low, paintStrip, glider, stillMotion, lookFromWalk, stemFromWalk, lastWalkLook, isStemDue, pickStemTarget, stemHintOf, signsFor } = Walk.kit;

  const FAR = ['2 to 3 in.', 'about 3 in.', '3 to 5 in.', '5 to 6 in.', 'over 6 in.'];
  const lerp3 = (a, b, c, u) => (u >= 0 ? b + (c - b) * u : b + (b - a) * u);
  const middleOf = list => [...list].sort((a, b) => a - b)[1];
  const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));

  /** The room behind a plant, blurred. */
  const roomPicture = () => h('img.np-walk-cover', { src: pictureSrc('pictures/walk-room.webp'), alt: '' });

  function layPlant(canvas, box) {
    canvas.style.cssText = `width:${box.side}px;height:${box.side}px;left:${box.left}px;top:${box.top}px`;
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

    let z = savedRead.look ?? 0;
    let set = savedRead.look != null;
    let box = null;

    const canvas = h('canvas.np-walk-plant', { role: 'img', 'aria-label': crop.name });
    const lines = s('svg', { class: 'np-walk-gap', 'aria-hidden': 'true' });
    const far = h('span.np-walk-tag', { 'aria-hidden': 'true' });
    // How far the first open flower stands below the tip, on tomatoes: it moves with the plant.
    function mark(place) {
      if (!crop.tomato) return;
      const u = place / 3 - 2;
      const top = box.top + box.side * 2.8 / 19 + 4;
      const end = box.top + box.side * (2.8 + lerp3(2.3, 4.4, 7.6, u / 2)) / 19 - 8;
      const x = box.left + box.side / 2 - 11;
      const d = `M${x} ${top}V${end}M${x - 6} ${top}h12M${x - 6} ${end}h12`;
      lines.replaceChildren(s('path', { d }), s('path', { d }));
      far.textContent = FAR[Math.max(0, Math.min(4, Math.round(u) + 2))];
      far.style.right = `calc(100% - ${x - 16}px)`;
      far.style.top = (top + end) / 2 - 16 + 'px';
    }
    const plant = glider((z + 2) * 3, place => {
      if (!box || !canvas.isConnected) return;
      paintStrip(canvas, crop.strip, place, box.side);
      mark(place);
    });
    const bar = P.scale(crop.name, WORDS.map((word, i) => [i - 2, word]), { chosen: z, tint: 'growth', choose, slide: u => {
      plant.set(u * 3);
      tell(Math.round(u) - 2);
    } });
    const page = ctx.page({ stage: 0, crop: crop.key, see: [roomPicture(), canvas, crop.tomato ? [lines, far] : null], bar });

    const tell = look => page.say({ word: WORDS[look + 2], line: ASK.look.say[crop.key][look + 2] });
    function show() {
      bar.set(z);
      tell(z);
      page.say({
        ask: set && lastWalk ? `Last ${weekdayOf(lastWalk.date)}: ${low(WORDS[lastWalk.look + 2])}` : ASK.look.ask(crop)
      });
      ctx.key(set ? 'Next' : 'Looks balanced');
    }

    function choose(val) {
      z = Math.max(-2, Math.min(2, Math.round(val)));
      set = true;
      show();
      plant.to((z + 2) * 3);
    }

    // The picture slides under a thumb from where it is: a finger landing on it moves nothing.
    let from = null;
    let began = 0;
    page.see.onpointerdown = e => {
      if (e.button) return;
      from = e.clientX;
      began = plant.at;
      plant.stop();
      page.see.setPointerCapture(e.pointerId);
    };
    page.see.onpointermove = e => {
      if (from != null) plant.set(Math.max(0, Math.min(12, began + (e.clientX - from) / 24)));
    };
    const endDrag = e => {
      if (from == null) return;
      const moved = Math.abs(e.clientX - from) > 12;
      from = null;
      if (moved && e.type === 'pointerup') choose(plant.at / 3 - 2);
      else plant.to((z + 2) * 3);
    };
    page.see.onpointerup = endDrag;
    page.see.onpointercancel = endDrag;
    ctx.onCleanup(() => plant.stop());

    show();
    page.fit(() => {
      box = plantBox(page.room());
      layPlant(canvas, box);
      plant.set((z + 2) * 3);
    });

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

    let seen = Math.max(0, available.findIndex(item => got.includes(item.id)));
    const reel = h('div.np-walk-reel', available.map(item => h('img', { src: pictureSrc('pictures/look-sign-' + item.id + '.webp'), alt: item.label })));
    const bar = P.scale('Signs', available.map(item => [item.id, item.label]), { chosen: got, many: true, choose: id => {
      const idx = got.indexOf(id);
      if (idx < 0) got.push(id);
      else got.splice(idx, 1);
      seen = available.findIndex(item => item.id === id);
      show();
    } });
    const page = ctx.page({ stage: 0, crop: crop.key, see: reel, bar, ask: ASK.signs.ask(crop) });
    function show() {
      bar.set(got);
      reel.style.transform = `translateX(${-100 * seen}%)`;
      page.say({ word: available[seen].label, line: available[seen].say });
      ctx.key(got.length ? 'Next' : 'None of these');
    }
    show();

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
    if (crop.key !== 'tomato') return false;
    const read = lookFromWalk(ctx.walk, crop.occupants);
    if (!read.look && !isStemDue(ctx.book, ctx.house.id, ctx.day)) return false;
    return Boolean(pickStemTarget(ctx.engine, ctx.book, ctx.house.id, ctx.day, crop.occupants));
  }

  // ── the wheel of stems ── each size is drawn at its own width, 6.04 px a millimeter; the one in the middle is sharp and its size stands under it
  const LEAST = 6;
  const MOST = 16;
  const PX_MM = 6.04;
  const PICTURE = [988, 1672];
  /** In each picture, how wide the stem is and where its middle stands. */
  const STEMS = { 6: [88, 483.5], 7: [103, 487], 8: [118, 482.5], 9: [133, 486.2], 10: [148, 500.5], 11: [163, 491], 12: [178, 484.2], 13: [193, 483], 14: [208, 502.5], 15: [223, 504], 16: [238, 482.5] };
  const SIZES = Object.keys(STEMS).map(Number);
  const EDGES = [7.5, 9.5, 12.5, 14.5];
  const wordOf = mm => (mm < 8 ? 0 : mm < 10 ? 1 : mm <= 12 ? 2 : mm < 15 ? 3 : 4);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const onWheel = mm => clamp(Math.round(mm), LEAST, MOST);
  const smooth = v => {
    const q = clamp(v, 0, 1);
    return q * q * (3 - 2 * q);
  };

  function stemPicture(mm) {
    const [wide, middle] = STEMS[mm];
    const q = mm * PX_MM / wide;
    const style = { left: -middle * q + 'px', width: PICTURE[0] * q + 'px' };
    const soft = h('img', { src: pictureSrc(`pictures/walk-stem-${mm}-soft.webp`), alt: '', draggable: false, style });
    const sharp = h('img', { src: pictureSrc(`pictures/walk-stem-${mm}.webp`), alt: '', draggable: false, style });
    return { el: h('div.np-stem', { 'aria-hidden': 'true' }, soft, sharp), soft, sharp, mm };
  }

  function stemPage(ctx, cropKey) {
    const crop = findCrop(ctx, cropKey);
    const target = crop && pickStemTarget(ctx.engine, ctx.book, ctx.house.id, ctx.day, crop.occupants);
    if (!target) return ctx.next();
    const keptMm = stemFromWalk(ctx.walk, crop.occupants, target.plantingId);
    const last = K.walks(ctx.book, ctx.house.id).filter(w => w.date < ctx.day).map(w => [w.date, stemFromWalk(w, crop.occupants, target.plantingId)]).filter(([, mm]) => mm != null).at(-1);

    const sizes = [0, 0, 0];
    let plant = 0;
    let all = false;       // the three are measured, and the middle one is shown
    let touched = false;
    let typing = false;
    let typed = 0;         // a caliper reading that is no size on the wheel, such as 11.4
    let x = onWheel(keptMm || 11);
    let goal = x;          // the size the wheel is turning to, which is what counts while it still moves
    let turned = 0;        // when the green key last changed what it does
    let near = 0;          // 0 on the wheel, 1 with the three plants side by side
    let shape = null;
    let run = 0;
    const now = () => typed || goal;

    const stems = SIZES.map(stemPicture);
    const figures = SIZES.map(mm => {
      const b = h('b', String(mm)), unit = h('small', 'mm');
      return { mm, b, unit, el: h('div.np-stem-mm', { 'aria-hidden': 'true' }, b, unit) };
    });
    const words = WORDS.map(word => h('div.np-stem-word', { 'aria-hidden': 'true' }, word));
    const trio = h('div');
    let three = [];
    const fade = h('div.np-stem-fade');
    const wheel = h('div.np-wheel', { role: 'slider', tabIndex: 0, 'aria-label': 'Stem size', 'aria-valuemin': String(LEAST), 'aria-valuemax': String(MOST) },
      stems.map(x => x.el), trio, fade, figures.map(x => x.el), words);

    const plants = P.scale('Plants', [0, 1, 2].map(j => [j, h('span', `Plant ${j + 1}`, h('b'))]), { choose: toPlant });
    const rows = h('div.np-walk-facts');
    const left = h('div.np-walk-left');
    const page = ctx.page({ stage: 0, crop: 'tomato', see: wheel, bar: [h('div.np-stem-room'), plants, rows], left, word: 'Stem size' });
    page.el.dataset.wheel = '';

    // ── where things stand ──
    const size = () => {
      const { w, h: tall, foot, phone } = page.room();
      const wide = !phone && w >= 1000;
      const base = wide ? tall - 132 : phone ? foot - 10 : tall - 160;
      const gap = wide ? (w - 148) / 10 : Math.max(20.5 * PX_MM, Math.min(w * 0.335, 200));
      // The stems are 675 px tall as drawn; a taller page draws them larger, so they still run off its top.
      const larger = Math.max(1, (base + 24) / 675);
      shape = { w, wide, base, gap, larger, middle: w / 2, top: Math.max(wide ? -64 : -52, base - 675 * larger), number: wide ? base + 20 : base + 46, word: wide ? base + 76 : base + 114 };
      const deep = wide ? 130 : 112;
      fade.style.top = base - deep + 'px';
      fade.style.setProperty('--np-solid', deep + 'px');
      wheel.toggleAttribute('data-wide', wide);
      for (const f of figures) f.width = f.b.offsetWidth;
      paint();
    };
    const at = mm => (shape.wide ? shape.middle + (mm - 11) * shape.gap : shape.middle + (mm - x) * shape.gap);
    const cell = j => 16 + (shape.w - 32) * (j + 0.5) / 3;
    const lit = away => smooth(1 - Math.abs(away) * 1.25);
    function paint() {
      if (!shape) return;
      const { w, wide, middle, top } = shape;
      for (const st of stems) {
        const l = lit(st.mm - x), left = at(st.mm);
        st.el.style.transform = `translate(${left}px, ${top}px) scale(${shape.larger})`;
        st.sharp.style.opacity = l;
        st.soft.style.opacity = 1 - l * l;
        st.el.style.zIndex = l > 0.5 ? 2 : 1;
        st.el.style.opacity = wide || !near ? 1 : (three.some(t => t.mm === st.mm) ? 0 : 1) * (1 - near);
        st.el.style.visibility = left < -190 || left > w + 190 ? 'hidden' : 'visible';
      }
      three.forEach((st, j) => {
        const l = lit(st.mm - x) * (1 - near) + (j === st.lead ? near : 0);
        st.el.style.transform = `translate(${at(st.mm) * (1 - near) + cell(j) * near}px, ${top}px) scale(${shape.larger})`;
        st.sharp.style.opacity = l;
        st.soft.style.opacity = 1 - l * l;
        st.el.style.zIndex = l > 0.5 ? 2 : 1;
      });
      for (const f of figures) {
        const l = lit(f.mm - x), left = at(f.mm) - l * 19, scale = wide ? 0.4167 + 0.5833 * l : 0.4688 + 0.5312 * l;
        f.el.style.transform = `translate(${left}px, ${shape.number}px) scale(${scale})`;
        f.el.style.opacity = (0.6 + 0.4 * l) * (wide ? 1 : 1 - near * (1 - l));
        f.unit.style.opacity = smooth((l - 0.45) / 0.55);
        f.unit.style.left = 80 + f.width / 2 + 8 + 'px';
        f.el.style.visibility = left < -18 || left > w + 18 ? 'hidden' : 'visible';
      }
      const own = typed ? wordOf(typed) : -1;
      words.forEach((el, i) => {
        const a = i ? smooth((x - EDGES[i - 1]) / 0.16) : 1, b = i < 4 ? 1 - smooth((x - EDGES[i] + 0.16) / 0.16) : 1;
        el.style.opacity = own < 0 ? a * b : Number(own === i);
        el.style.transform = `translate(${wide ? at(clamp(x, LEAST, MOST)) : middle}px, ${shape.word}px)`;
      });
      wheel.setAttribute('aria-valuenow', String(goal));
      wheel.setAttribute('aria-valuetext', `${now()} millimeters, ${WORDS[wordOf(now())]}`);
    }

    // ── the figures and keys under it ──
    function show() {
      const chosen = all ? sizes.indexOf(middleOf(sizes)) : plant;
      plants.set(chosen);
      plants.querySelectorAll('b').forEach((b, j) => {
        b.textContent = sizes[j] && (all || j !== plant) ? String(sizes[j]) : '';
      });
      page.say({ ask: all ? ASK.stem.all : cap(stemHintOf(ctx.engine, target, crop.allOccs)) });
      const mm = all ? middleOf(sizes) : 0;
      rows.replaceChildren(...(mm ? [last && ['Last time', num(last[1], 1) + ' mm'], ['Counts toward', mm < 8 ? 'More leaf' : mm > 12 ? 'More fruit' : 'No change']].filter(Boolean).map(([a, b]) => h('p', h('span', a), h('b', b))) : []));
      if (typing) {
        const input = h('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', 'aria-label': 'Millimeters', onkeydown: e => {
          if (e.key === 'Enter') useTyped();
        } });
        left.replaceChildren(h('label.np-walk-field', input, h('small', 'mm')));
        input.focus();
        return ctx.key('Use it');
      }
      left.replaceChildren(...(all ? [] : [P.key(ctx.onPhone() ? 'Type it' : 'Type a caliper reading', () => {
        typing = true;
        show();
      }, { look: 'white', big: true })]));
      const rest = sizes.some((v, j) => j !== plant && !v);
      ctx.key(all ? 'Next' : !touched && !sizes.some(Boolean) ? (keptMm != null ? `Keep ${num(keptMm, 1)} mm` : 'Skip the stems') : rest ? 'Next plant' : 'Done');
    }
    function useTyped() {
      const mm = Math.round(parseFloat(left.querySelector('input').value.replace(',', '.')) * 10) / 10;
      typing = false;
      turned = performance.now();
      if (mm >= 4 && mm <= 20) go(mm);
      show();
    }
    function name(mm) {
      typed = Number.isInteger(mm) && mm >= LEAST && mm <= MOST ? 0 : mm;
      for (const f of figures) {
        f.b.textContent = typed && f.mm === onWheel(mm) ? String(mm) : String(f.mm);
        f.width = f.b.offsetWidth;
      }
    }
    /** Turns the wheel to a size: a spring that keeps the finger's speed and never passes the size it lands on. */
    function glide(to, speed = 0, time = 0.42) {
      goal = to;
      const me = ++run, end = all && !shape.wide ? 1 : 0;
      const off = x - to, spread = near - end;
      const w = clamp(Math.max(6.6 / time, off ? -speed / off : 0), 0, 34);
      const push = (off && -speed / off > w ? -w * off : speed) + w * off;
      let began = 0;
      const rest = () => {
        x = to;
        near = end;
        if (!near) side();
        paint();
      };
      if (stillMotion()) return rest();
      requestAnimationFrame(function step(t) {
        if (me !== run || !wheel.isConnected) return;
        if (!began) began = t - 1000 / 60;
        const sec = (t - began) / 1000, e = Math.exp(-w * sec);
        x = to + (off + push * sec) * e;
        near = end + spread * (1 + w * sec) * e;
        if (Math.abs(x - to) < 0.002 && Math.abs(near - end) < 0.002) return rest();
        paint();
        requestAnimationFrame(step);
      });
    }
    function go(mm, time) {
      touched = true;
      name(mm);
      glide(onWheel(mm), 0, time);
    }
    /** The three plants beside each other, once all are measured. */
    function side() {
      const lead = sizes.indexOf(middleOf(sizes));
      three = all && !shape.wide ? sizes.map(mm => ({ ...stemPicture(onWheel(mm)), lead })) : [];
      trio.replaceChildren(...three.map(st => st.el));
    }
    function toPlant(j) {
      if (typing) typing = false;
      if (!all) {
        if (j === plant) return show();
        if (touched || sizes[plant]) sizes[plant] = now();
      }
      all = false;
      plant = j;
      show();
      if (sizes[j]) go(sizes[j], 0.5);
      else glide(goal);
    }
    function nextPlant() {
      turned = performance.now();
      sizes[plant] = now();
      const open = [1, 2].map(d => (plant + d) % 3).find(j => !sizes[j]);
      if (open != null) {
        plant = open;
        show();
        return ctx.moved();
      }
      all = true;
      side();
      show();
      go(middleOf(sizes), 0.6);
      ctx.moved();
    }

    let held = null;
    wheel.onpointerdown = e => {
      if (held || e.button) return;
      if (typing) {
        typing = false;
        show();
      }
      run++;
      held = { id: e.pointerId, from: e.clientX, x, moved: false, trail: [[e.timeStamp, e.clientX]] };
      wheel.setPointerCapture(e.pointerId);
    };
    wheel.onpointermove = e => {
      if (!held || e.pointerId !== held.id) return;
      const far = e.clientX - held.from;
      if (!held.moved) {
        if (Math.abs(far) < 5) return;
        held.moved = touched = true;
        held.from += Math.sign(far) * 5;
        if (typed) name(onWheel(x));
        if (all) {
          plant = sizes.indexOf(middleOf(sizes));
          all = false;
          near = 0;
          side();
        }
        show();
      }
      held.trail.push([e.timeStamp, e.clientX]);
      while (held.trail.length > 2 && e.timeStamp - held.trail[0][0] > 80) held.trail.shift();
      const to = held.x + (e.clientX - held.from) / shape.gap * (shape.wide ? 1 : -1), give = v => 0.5 * v / (1 + 0.7 * v);
      x = to < LEAST ? LEAST - give(LEAST - to) : to > MOST ? MOST + give(to - MOST) : to;
      goal = onWheel(x);
      paint();
    };
    const drop = e => {
      if (!held || e.pointerId !== held.id) return;
      const was = held;
      held = null;
      if (!was.moved) {
        if (e.type !== 'pointerup') return glide(onWheel(x), 0, 0.3);
        const px = e.clientX - wheel.getBoundingClientRect().left;
        if (all) return toPlant(shape.wide ? sizes.indexOf(middleOf(sizes)) : clamp(Math.floor((px - 16) / (shape.w - 32) * 3), 0, 2));
        go(onWheel(shape.wide ? 11 + (px - shape.middle) / shape.gap : x + (px - shape.middle) / shape.gap), 0.38);
        return show();
      }
      const a = was.trail[0], b = was.trail.at(-1), ms = b[0] - a[0];
      const speed = ms > 8 && e.timeStamp - b[0] < 60 && x >= LEAST && x <= MOST ? clamp((b[1] - a[1]) / ms * 1000 / shape.gap * (shape.wide ? 1 : -1), -30, 30) : 0;
      const to = onWheel(x + speed * 0.2);
      glide(to, speed, clamp(0.36 + 0.05 * Math.abs(to - x), 0.36, 0.62));
    };
    wheel.onpointerup = drop;
    wheel.onpointercancel = drop;
    wheel.onkeydown = e => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!by || all) return;
      e.preventDefault();
      go(clamp(goal + by, LEAST, MOST), 0.3);
      show();
    };
    ctx.onCleanup(() => {
      run++;
    });

    // Stems said out loud: one size at a time, and a size put right that was said before.
    ctx.hands({
      measured: () => (all ? sizes.length : sizes.filter(Boolean).length),
      last: () => (all ? sizes.at(-1) : sizes.findLast(Boolean) || 0),
      middle: () => middleOf(sizes),
      /** The size of the plant the page is at; the page goes on to the next, and after the third to the middle one. */
      give(mm) {
        if (all) return;
        typing = false;
        go(mm);
        nextPlant();
        turned = 0;                                  // a size said is no press made twice
      },
      /** Scout goes on herself after the third plant, so the key pressed for it a moment ago holds nothing up. */
      settled: () => { turned = 0; },
      /** Takes the last size out again, and stands at its plant. */
      back() {
        const j = all ? plant : sizes.findLastIndex(Boolean);
        all = false;
        side();
        plant = j;
        sizes[j] = 0;
        show();
        glide(goal);
      }
    });

    if (keptMm != null) name(keptMm);
    show();
    page.fit(size);

    ctx.onNext(() => {
      // The three plants share a page, so a second press of the same key must not answer for the next plant.
      if (performance.now() - turned < 300) return;
      if (typing) return useTyped();
      if (!all) {
        if (!touched && !sizes.some(Boolean)) return ctx.next();
        return nextPlant();
      }
      const middle = middleOf(sizes);
      if (ctx.walk?.plants?.[target.plantingId + '|2']?.headMm === middle) return ctx.next();
      ctx.save(() => K.plant(ctx.book, ctx.house.id, ctx.day, {
        plantingId: target.plantingId,
        varietyId: target.varietyId,
        plant: 2,
        headMm: middle,
        at: stamp()
      }), 'Stem saved', () => ctx.next());
    });
  }

  Walk.register('look', { stage: 0, show: () => true, render: lookPage });
  Walk.register('signs', { stage: 0, show: signsShow, render: signsPage });
  Walk.register('stem', { stage: 0, show: stemShow, render: stemPage });
})(window);
