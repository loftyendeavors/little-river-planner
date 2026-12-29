/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A tower as it stands in the greenhouse, drawn on a canvas: the empty column, and a plant in each port that is planted. A tower of any number of
 * sections is put together from the slices of one picture (pictures/tower.webp, 11 sections), and the plants are cut-outs of real
 * ones (pictures/tower-plants.webp).
 *
 *   LRFTowerPic.draw({ total, high, plants, label })    a canvas `high` pixels tall; plants: a Map of port → { leaf, grown }
 *   LRFTowerPic.scale(total, high)                      where its sections stand: { wide, top, step, mid }, in the same pixels; cm: a centimeter
 *   LRFTowerPic.tall(total)                             how tall it is, in centimeters
 *   LRFTowerPic.leafOf(crop, variety)                   which cut-out stands for a variety
 *   LRFTowerPic.FILES                                   its two pictures, { name: address }
 *   LRFTowerPic.make()                                  what draws a tower into any canvas, also in the Map's painter's thread (js/mappaint.js), which has no page:
 *                                                       { WIDE, tall(sections), paint(g, { sections, per, high, plants }, pictures, dense) }
 *
 * Ports are numbered as in js/towers.js. grown: 1 half grown, 1.16 full, 1.6 a plant with twice the room.
 */
(function (root) {
  'use strict';
  const Towers = root.LRFTowers, { h } = root.LRFUI;
  function make() {
    'use strict';
    // the picture in centimeters: how wide and tall it is, its middle, where the first section ends, how tall a section is, and how many it has
    const WIDE = 99.92, TALL = 269.5, MID = 49.96, HEAD = 30.5, STEP = 18.77, SECTIONS = 11;
    // where the ports of a section stand, from its first port: [across from the middle, down from the top, turned from the front by so many degrees]
    const PORTS = [[[5.28, 15.28, 22.5], [12.74, 12.46, 112.5], [-5.28, 11.3, -157.5], [-12.74, 14.11, -67.5]], [[12.74, 14.11, 67.5], [5.28, 11.3, 157.5], [-12.74, 12.46, -112.5], [-5.28, 15.28, -22.5]]];
    // on the sheet of cut-outs: width, height, where its stem is, how wide it is in centimeters when half grown
    const CELL = 200, LEAVES = { expertise: [0, 200, 161, 0.5, 0.7, 19], cook: [1, 200, 189, 0.5, 0.66, 20], codex: [2, 200, 196, 0.46, 0.62, 19], cecelia: [3, 200, 185, 0.52, 0.66, 19.5], romaine: [4, 189, 200, 0.47, 0.7, 18], basil: [5, 128, 200, 0.55, 0.62, 13] };
    // the front lip of a pocket, over the foot of the plant in it, by how the pocket is turned
    const LIPS = { 22.5: [0, 102, 90, -5.48, -2.12], '-67.5': [106, 92, 93, -4.47, -2.09], 67.5: [202, 92, 93, -5.07, -2.1], '-22.5': [298, 102, 90, -5.09, -2.12] }, LIP_CM = 9.6475;
    const tall = sections => TALL + (sections - SECTIONS) * STEP;
    function column(ctx, k, img) {
      const at = img.height / TALL, slice = (from, tall, to) => ctx.drawImage(img, 0, from * at, img.width, tall * at, 0, to, WIDE, tall + 0.12);   // a hair over, so that no line shows between two
      slice(0, HEAD, 0);
      for (let s = 1; s < k.sections; s++) slice(HEAD + (s % 2 ? 0 : STEP), STEP, HEAD + (s - 1) * STEP);
      slice(HEAD + (SECTIONS - 1) * STEP, TALL - HEAD - (SECTIONS - 1) * STEP, HEAD + (k.sections - 1) * STEP);
    }
    /** The plants of a tower, each with its place. A section of 8 ports is drawn with the 4 a picture can show. */
    function places(k, plants) {
      const out = [];
      for (const [n, plant] of plants) {
        const s = Math.floor(n / k.per), p = Math.floor((n % k.per) / (k.per / 4)), [x, y, turn] = PORTS[s % 2][p];
        if (k.per > 4 && plants.has(n - 1) && n % (k.per / 4)) continue;   // its neighbor stands for both
        out.push({ ...plant, s, p, x: MID + x, y: y + s * STEP, turn, back: Math.abs(turn) > 90 });
      }
      return out;
    }
    function plant(ctx, q, cutouts) {
      const [cell, w, tall, ax, ay, cm] = LEAVES[q.leaf], side = Math.abs(q.turn) > 45, grown = q.grown || 1, size = cm * grown / w;
      const lean = (side ? q.turn * 0.42 : q.turn * 0.2) * (q.back ? 0.55 : 1) * Math.PI / 180;
      ctx.save();
      ctx.translate(q.x, q.y + (grown > 1.15 ? 1.2 : 0.2));
      ctx.rotate(lean);
      ctx.scale(size * (side ? 0.84 : 1) * ((q.s * 3 + q.p) % 2 ? -1 : 1), size);
      if (!q.back) {
        ctx.shadowColor = 'rgba(20, 40, 28, 0.32)';
        ctx.shadowBlur = 2.4 * ctx.lrfCm;
        ctx.shadowOffsetX = ctx.lrfCm;
        ctx.shadowOffsetY = 1.8 * ctx.lrfCm;
      }
      ctx.filter = q.back ? 'brightness(0.72) saturate(0.8)' : 'none';
      ctx.drawImage(cutouts, cell * CELL, 0, w, tall, -ax * w, -ay * tall, w, tall);
      ctx.restore();
      const lip = !q.back && grown < 1.3 && LIPS[q.turn];
      if (lip) ctx.drawImage(cutouts, lip[0], CELL, lip[1], lip[2], q.x + lip[3], q.y + lip[4], lip[1] / LIP_CM, lip[2] / LIP_CM);
    }
    /** A tower `high` tall, its left upper corner at 0, 0. pictures: { tower, 'tower-plants' }; dense: how many pixels of the canvas stand for one. */
    function paint(ctx, { sections, per, high, plants }, pictures, dense) {
      const k = { sections, per }, cm = high / tall(sections), all = places(k, plants), cutouts = pictures['tower-plants'];
      ctx.lrfCm = cm * dense;
      ctx.imageSmoothingQuality = 'high';
      ctx.scale(cm * dense, cm * dense);
      for (const q of all) if (q.back) plant(ctx, q, cutouts);
      column(ctx, k, pictures.tower);
      // the lowest first, so that each hangs over the one below; in a section, those at the side before those in front
      for (const q of all.filter(q => !q.back).sort((a, b) => b.s - a.s || Math.abs(b.turn) - Math.abs(a.turn))) plant(ctx, q, cutouts);
    }
    return { WIDE, MID, HEAD, STEP, CELL, LEAVES, tall, paint };
  }
  const { WIDE, MID, HEAD, STEP, CELL, LEAVES, tall, paint: put } = make(), pictures = {};
  const FILES = Object.fromEntries(['tower', 'tower-plants'].map(name => [name, root.LRF_BUNDLED?.pictures?.[`pictures/${name}.webp`] || `pictures/${name}.webp`]));   // the single offline file carries its pictures inside
  let wait = null;
  /** Both pictures, read once. */
  function ready() {
    const read = name => new Promise((done, failed) => {
      const img = new Image();
      img.onload = () => done(pictures[name] = img);
      img.onerror = failed;
      img.src = FILES[name];
    });
    wait = wait || Promise.all([read('tower'), read('tower-plants')]).catch(() => {
      wait = null;   // off line and not kept yet: the next drawing asks again
      throw new Error('The tower’s picture could not be read');
    });
    return wait;
  }
  const kindOf = total => {
    const k = Towers.kindOf(total);
    return { ...k, tall: tall(k.sections) };
  };
  /** Where the sections stand in a drawing so many pixels tall. */
  function scale(total, high) {
    const k = kindOf(total), cm = high / k.tall;
    return { wide: WIDE * cm, mid: MID * cm, top: (HEAD - STEP - 5.6) * cm, step: STEP * cm, cm, sections: k.sections };
  }

  function paint(canvas, total, high, plants) {
    const k = kindOf(total), dense = Math.min(3, Math.max(2, root.devicePixelRatio || 1)), cm = high / k.tall;
    canvas.width = Math.round(WIDE * cm * dense);
    canvas.height = Math.round(high * dense);
    put(canvas.getContext('2d'), { sections: k.sections, per: k.per, high, plants }, pictures, dense);
    canvas.dataset.drawn = '';
  }
  function draw({ total, high, plants, label }) {
    const canvas = h('canvas.np-tower-pic', { role: 'img', 'aria-label': label, style: { width: `${scale(total, high).wide}px`, height: `${high}px` } });
    if (pictures.tower && pictures['tower-plants']) paint(canvas, total, high, plants);
    else ready().then(() => paint(canvas, total, high, plants), () => {});   // the names, the ports and the counts beside it are words of the page
    return canvas;
  }
  const LETTUCE = /lettuce|salanova|little_gem/, GREEN = ['cook', 'cecelia', 'cook', 'expertise'];
  function leafOf(crop, variety) {
    const id = String(crop && crop.id || ''), name = `${variety && variety.name || ''} ${crop && crop.name || ''}`.toLowerCase();
    if (/basil/.test(id + name)) return 'basil';
    if (/romaine|\bcos\b|little.?gem/.test(id + name)) return 'romaine';
    if (/\bred\b|codex|cherokee|merlot|ruby|purple|rouge/.test(name)) return 'codex';
    if (/butter|bibb|boston|cecelia|rex\b/.test(name)) return 'cecelia';
    if (/expertise|crisp/.test(name)) return 'expertise';
    if (/oak|cook|frill|lollo|bergam|salanova/.test(name)) return 'cook';
    // a name that tells no kind takes one of the green ones, always the same for that name, so that neighbors are told apart
    return LETTUCE.test(id) ? GREEN[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 4] : 'cook';
  }
  /** One cut-out alone, for a key beside a name. */
  function leaf(name, size = 44) {
    const [cell, w, tall] = LEAVES[name], el = h('canvas.np-tower-leaf', { 'aria-hidden': 'true', width: size * 2, height: size * 2, style: { width: `${size}px`, height: `${size}px` } });
    ready().then(() => {
      const k = size * 2 / Math.max(w, tall);
      el.getContext('2d').drawImage(pictures['tower-plants'], cell * CELL, 0, w, tall, size - w * k / 2, size - tall * k / 2, w * k, tall * k);
    }, () => {});
    return el;
  }
  root.LRFTowerPic = { draw, scale, tall: total => kindOf(total).tall, leafOf, leaf, ready, make, FILES };
})(window);
