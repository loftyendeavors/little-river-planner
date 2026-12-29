/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Crates from above, to scale, with the net over them and each plant where it stands: a photo of its flower, or, once it is planted, a young plant.
 *
 *   LRFCratePic.draw(d, { faces, px, from, to, lit, planted, label, close })   d: from LRFCrateJob.drawing(); px: pixels to an inch
 *     faces     one for each flower of the set: { photo, leaf }
 *     from, to  the crates shown, `to` left out
 *     lit       (crate, flower) → false where a plant is drawn faint
 *     planted   (crate, flower) → true where a young plant stands for the photo
 *     close     a small drawing: the net thinner, the photos nearer to each other
 *   LRFCratePic.room(d, n)     how many inches `n` crates of it take: [across, down]
 *   LRFCratePic.leafOf(crop)   which young plant stands for a crop
 *
 * Crates that stand several abreast under one net are drawn with the run lying across the page, so that the row reads from left to right.
 */
(function (root) {
  'use strict';
  const { h, s } = root.LRFUI;
  const OVER = 1.4, STRING = 0.9, LEAVES = { stock: 0, snap: 1, lisi: 2 };   // inches of room around the crates, and how far the net reaches past them
  const picture = name => root.LRF_BUNDLED?.pictures?.[`pictures/${name}.webp`] || `pictures/${name}.webp`;   // the single offline file carries its pictures inside
  const leafOf = crop => (/snap/i.test(crop.name) ? 'snap' : /lisianthus/i.test(crop.name) ? 'lisi' : 'stock');
  /** How far apart the crates are, along the page and down it, and how they lie on it. */
  const laid = d => (d.runsOn ? { along: d.l, down: d.w, each: d.wide } : { along: d.w, down: d.l, each: 1 });
  const columns = (d, n) => Math.ceil(((d.runsOn ? d.at % d.wide : 0) + n) / laid(d).each);
  function room(d, n) {
    const { along, down, each } = laid(d), cols = columns(d, n);
    return [cols * (along + d.gap) - d.gap + 2 * OVER, each * (down + d.gap) - d.gap + 2 * OVER];
  }
  function draw(d, { faces, px, from = 0, to = d.crates.length, lit = () => true, planted = () => false, label, close = false }) {
    const { along, down, each } = laid(d), first = d.runsOn ? d.at % d.wide : 0, skip = Math.floor((first + from) / each), [wide, high] = [columns(d, to) - skip, each];
    const width = wide * (along + d.gap) - d.gap + 2 * OVER, height = high * (down + d.gap) - d.gap + 2 * OVER, at = n => `${(n * px).toFixed(2)}px`;
    const corner = k => [OVER + (Math.floor((first + k) / each) - skip) * (along + d.gap), OVER + ((first + k) % each) * (down + d.gap)], turned = (x, y) => (d.runsOn ? [y, x] : [x, y]);
    const box = [], plants = [], strings = [], r = close ? 4.6 : 4;
    for (let k = from; k < to; k++) {
      const crate = d.crates[k], [x, y] = corner(k);
      box.push(h('i.np-ct-box', { style: { left: at(x + along / 2), top: at(y + down / 2), width: at(d.w * 17 / 16), height: at(d.l * 25 / 24), backgroundImage: `url("${picture('crate')}")`, transform: `translate(-50%, -50%)${d.runsOn ? ' rotate(90deg)' : ''}` } }));
      crate.plants.forEach((p, i) => {
        const [px0, py0] = turned(p.x, p.y), face = faces[p.flower], near = p.square ? crate.plants.filter(q => q.square && q.square[0] === p.square[0] && q.square[1] === p.square[1]).length : 1;
        const shows = planted(k, p.flower), size = p.square ? (shows ? 5 : r) * (near > 2 ? 0.5 : near > 1 ? 0.62 : 1) : Math.min(r, 0.86 * Math.sqrt(d.w * d.l / crate.plants.length));   // counted by hand, no photo covers its neighbor
        const place = { left: at(x + px0), top: at(y + py0), width: at(size), height: at(size) }, faint = !lit(k, p.flower) && !shows;
        plants.push(shows
          ? h('i.np-ct-plant', { style: { ...place, backgroundImage: `url("${picture('crate-plants')}")`, backgroundPosition: `${((i * 3 + k) % 4) * 100 / 3}% ${LEAVES[face.leaf] * 50}%`, transform: `translate(-50%, -50%) rotate(${(k * 47 + i * 83) % 360}deg)` } })
          : h('span.np-ct-photo', { style: place, dataset: faint ? { faint: '' } : {} }, root.LRFThumbs.el({ ...face.photo, size: size * px })));
      });
      if (crate.net) {
        const { x: ups, y: overs } = crate.net, line = (a, b) => {
          const [x1, y1] = turned(...a), [x2, y2] = turned(...b);
          strings.push(`M${(x + x1).toFixed(2)} ${(y + y1).toFixed(2)}L${(x + x2).toFixed(2)} ${(y + y2).toFixed(2)}`);
        };
        for (const n of ups) line([n, -Math.max(STRING, d.gap / 2)], [n, d.l + Math.max(STRING, d.gap / 2)]);
        for (const n of overs) line([-Math.max(STRING, d.gap / 2), n], [d.w + Math.max(STRING, d.gap / 2), n]);
      }
    }
    const net = strings.length ? s('svg', { class: 'np-ct-net', viewBox: `0 0 ${width} ${height}`, width: width * px, height: height * px, 'aria-hidden': 'true' },
      close ? null : s('path', { d: strings.join(''), transform: 'translate(.16 .24)', stroke: '#000', 'stroke-opacity': 0.34, 'stroke-width': 0.13 }), s('path', { d: strings.join(''), stroke: '#fff', 'stroke-width': close ? 0.2 : 0.09 })) : null;
    return h('div.np-ct-pic', { ...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' }), style: { width: at(width), height: at(height) } }, box, plants, net);
  }
  root.LRFCratePic = { draw, room, leafOf, OVER };
})(window);
