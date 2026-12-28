/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The pictures beside Scout's questions (#1259): what the job is, as the planner already shows it. A variety's photo, the trays it is
 * sown in, or its beds on the farm's own photo; each is a button to where it comes from. No figure is worked out here. */
(root => {
  'use strict';
  const A = root.LRFApp, G = root.LRFMapGeo, { h, s } = root.LRFUI;
  const PHOTOS = 4, TRAYS = 3;

  /** One picture and the few words under it. */
  function tile(kind, pic, name, detail, label, go) {
    return h(`button.sg-pic.${kind}`, { type: 'button', 'aria-label': label, title: label, dataset: { hook: 'guide-' + kind }, onclick: go },
      h('span.sg-frame', pic), h('span.sg-cap', h('b', name), detail ? h('small', detail) : null));
  }

  function photos(ts) {
    const eng = A.seenEngine(), seen = new Map();
    for (const { line } of ts) {
      const id = line.variety?.id || 'crop:' + line.crop.id;
      if (!seen.has(id)) seen.set(id, line);
    }
    const lines = [...seen.values()], few = lines.slice(0, PHOTOS), crops = [...new Set(ts.map(t => root.LRFScoutGuide.cropOf(t)))];
    const cap = text => text.charAt(0).toUpperCase() + text.slice(1);
    const pics = few.map((line, i) => h('span.sg-shot', root.LRFThumbs.el({ varietyId: line.variety?.id, cropId: line.crop.id, color: eng.cropColor(line.crop), label: line.name, size: 160 }),
      i === PHOTOS - 1 && lines.length > PHOTOS ? h('i', `+${lines.length - PHOTOS + 1}`) : null));
    const one = lines.length === 1 ? lines[0] : null, id = lines[0].variety?.id;
    const name = one ? one.variety?.name || cap(crops[0]) : crops.length <= 2 ? cap(crops.join(', ')) : `${lines.length} varieties`;
    const kind = h(`span.sg-shots`, { dataset: { n: String(few.length) } }, pics);
    return tile('photo', kind, name, one && one.variety && !one.variety.name.toLowerCase().includes(crops[0].toLowerCase()) ? cap(crops[0]) : !one && crops.length <= 2 ? `${lines.length} varieties` : '',
      `${name}: see it in Seed library`, () => {
        if (id) root.LRFSeeds?.showFound?.({ varietyId: id });
        root.LRFFind.riverGo('view:seeds');
      });
  }

  function trays(ts) {
    const got = root.LRFTrayMapView.traysFor(ts.map(t => t.key), TRAYS);
    if (!got) return null;
    const words = `${got.n} ${got.sheets ? 'sheet' : 'tray'}${got.n === 1 ? '' : 's'}`;
    return tile('trays', h('span.sg-trays', got.pics, got.n > got.pics.length ? h('i', `+${got.n - got.pics.length}`) : null), words, got.cells ? `${got.cells} cells` : '', `${words}: see the tray map`, () => {
      if (document.body.classList.contains('phone')) root.LRFSowView.leavePhone();
      got.open();
    });
  }

  /** The beds a job is in, on the farm's own photo: those beds in the crop's colour, the rest of the ground as it is. */
  function beds(ts) {
    const eng = A.seenEngine(), plan = A.state.plan, members = ts.flatMap(t => t.line.open), mine = new Map(members.map(m => [m.r.b.id, m]));
    const garden = root.LRFSowView.areaOf(ts[0]), names = [...new Set(members.map(m => String(m.r.b.bed)))];
    const all = root.LRFMap.places(plan.beds.filter(b => b.gardenId === garden.id && b.active !== false && !eng.isPool(b))), asked = all.filter(q => mine.has(q.id));
    if (!asked.length) return null;
    const pts = asked.flatMap(q => G.corners(q)), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], W = 340, H = 256;
    // enough ground round the beds to know the place by
    const scale = Math.max((Math.max(...xs) - Math.min(...xs)) * 1.5 / W, (Math.max(...ys) - Math.min(...ys)) * 1.5 / H, 40 / root.LRFMap.feetPerPx() / W);
    const w = W * scale, l = H * scale, url = A.state.mapImageUrl, imgW = plan.map?.imgW || 2000, imgH = plan.map?.imgH || 1200;
    const hold = (at, size, most) => (url && size < most ? Math.min(Math.max(at, 0), most - size) : at), x = hold(mid[0] - w / 2, w, imgW), y = hold(mid[1] - l / 2, l, imgH);
    const svg = s('svg', { viewBox: [x, y, w, l].map(v => v.toFixed(1)).join(' '), preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' });
    if (url) svg.append(s('image', { href: url, x: 0, y: 0, width: imgW, height: imgH, preserveAspectRatio: 'none' }));
    for (const q of [...all.filter(b => !mine.has(b.id)), ...asked]) {
      const m = mine.get(q.id), shape = q.round ? s('circle', { cx: q.x, cy: q.y, r: q.W / 2 }) : s('polygon', { points: G.corners(q).map(c => c.map(v => v.toFixed(1)).join()).join(' ') });
      shape.setAttribute('class', m ? 'sg-bed on' : 'sg-bed');
      if (m) shape.style.fill = eng.cropColor(m.r.c);
      svg.append(shape);
    }
    const many = names.length, first = members[0], bed = /^\d/.test(names[0]) ? `Bed ${names[0]}` : names[0];
    return tile('beds', svg, garden.name, many === 1 ? bed : `${many} beds`, `${garden.name}: see it on the Map`, () => {
      root.LRFFind.riverGo('view:map');
      A.setDate(first.r.field);
      A.select({ type: 'planting', id: first.p.id });
    });
  }

  /** A warning as figures: what, and from what to what. */
  const facts = list => h('div.sg-facts', list.map(([name, value]) => h('div', h('small', name), h('b', value))));
  const of = ts => h('div.sg-pics', photos(ts), ts[0].half === 'field' ? beds(ts) : ts[0].sow ? trays(ts) : null);
  root.LRFScoutPics = { of, facts };
})(window);
