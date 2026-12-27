/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What lies behind the Map, and "Behind the Map", where the grower chooses it: the farm's own land in two greens or as terraced fields, their photo, fields, or nothing.
 *
 * It is a backdrop and never a measure: it stays where it is while the Map moves, and the gardens are neither at its scale nor in their true
 * places on it. js/mapland.js and js/mapterrace.js paint it once, away from the page's own work, and again only when the choice, the page's size or the gardens'
 * names change. What the gardens lie on is chosen here too (js/mapdraw.js draws it). The choices are this device's own, not the plan's; a photo is kept beside the plan (js/store.js, blob "backphoto").
 *
 *   const back = LRFMapBack.create({ page, view, studio });
 *   back.dress()     what the gardens lie on is chosen for the land under them, before they are painted
 *   back.farm()      the gardens stand, or the page has another size: what lies behind is brought up to them
 *   back.open()      the choices, over the foot of the Map; back.close()
 *   LRFMapBack.word()                 what is chosen, in a word, for the farm's page
 *   LRFMapBack.quiet()                the farm's own land behind every other page, and on a phone behind the Map as well, very faint (css/parts.css, .np-quiet)
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, Parts = root.LRFParts, { h } = UI;
  const KEY = 'lrf-next:behind-map', FIRST = { look: '', lines: true, water: true, wide: false, strength: 0.6, gardens: 'glass' };
  const LOOKS = [['rich', 'Rich green'], ['deep', 'Deep green'], ['terraces', 'Terraced fields'], ['photo', 'Your photo'], ['fields', 'Fields'], ['plain', 'Plain']];
  const GARDENS = [['glass', 'Green glass'], ['soil', 'Soil brown']];
  const LARGEST = 2400, MOST = 6.6e6, MOST_FIELDS = 4e6;                      // a photo's longest side; the most points a picture of the land has, and of the terraces, which take twice as long a point
  const green = look => look === 'rich' || look === 'deep', onLand = look => green(look) || look === 'terraces';

  function read() {
    try {
      const kept = JSON.parse(root.localStorage.getItem(KEY)) || {};
      return Object.fromEntries(Object.entries(FIRST).map(([k, v]) => [k, typeof kept[k] === typeof v ? kept[k] : v]));
    } catch (_) { return { ...FIRST }; }
  }
  let want = read(), grid = null, asked = null, reading = null, without = '', photo = null;   // the heights and the photo as they are known now; asked: the place the heights are for; without: a place that has none, or can't be asked about now
  function set(change) {
    want = { ...want, ...change };
    try {
      root.localStorage.setItem(KEY, JSON.stringify(want));
    } catch (_) { /* a browser that keeps nothing: chosen for this page only */ }
  }
  /** What is shown: the greens and the terraces need the land's heights, and a photo has to be there. */
  function shown() {
    if (Parts.onPhone()) return 'plain';
    const look = LOOKS.some(([key]) => key === want.look) ? want.look : 'rich';
    return (onLand(look) && !grid) || (look === 'photo' && !photo) ? 'fields' : look;
  }
  /** The ground the gardens get on a look: lighter or darker with the land under it. */
  const ground = look => `${GARDENS.some(([key]) => key === want.gardens) ? want.gardens : 'glass'}-${look === 'deep' || look === 'terraces' ? 'dark' : look === 'rich' ? 'light' : 'plain'}`;
  /** The look that is on its way: the gardens are painted for it before the land's heights are here, and not twice. */
  function coming() {
    if (Parts.onPhone()) return 'plain';
    const place = App.state.plan.settings?.place, look = want.look || (place ? 'rich' : 'fields');
    return onLand(look) && !grid && (!place || without === JSON.stringify(place)) ? 'fields' : look;
  }
  const word = () => {
    const look = LOOKS.find(([key]) => key === want.look);
    return look ? look[1] : App.state.plan.settings?.place ? 'Rich green' : 'Fields';
  };
  /** The heights of the farm's place, read once for each place. Without an answer the farm stands on fields. */
  function heights() {
    const place = JSON.stringify(App.state.plan.settings?.place || null);
    if (asked === place) return reading;
    asked = place;
    reading = App.land().catch(() => undefined).then(got => {
      if (asked !== place) return heights();
      grid = got || null;
      without = grid ? '' : place;
      if (got === undefined) asked = null;                                    // out of reach: asked again the next time the Map is drawn
    });
    return reading;
  }
  async function kept() {
    if (photo) return;
    const text = await App.backPhoto().catch(() => null);
    if (text && !photo) photo = await root.createImageBitmap(await (await fetch(text)).blob()).catch(() => null);
  }

  /** How much land a page shows: about 2,100 feet across on a laptop, 3,800 when wider; a small screen shows less of it, at a smaller scale. */
  const across = (W, wide) => (wide ? 1150 : 640) * Math.sqrt(W / 1707);

  // ── behind every other page ──
  let far = null, farStands = '';
  /** The farm's own land behind every page but the Map, and behind the Map too on a phone, where its lists cover most of what could lie there: always the light green with its lines, whatever lies behind the Map. Painted once for a place and a size of the window (its height in steps, because a phone's changes with its address bar), by a thread that ends with it. */
  async function quiet() {
    const place = App.state.plan?.settings?.place, W = root.innerWidth, H = Math.ceil(root.innerHeight / 200) * 200, now = place ? JSON.stringify([place, W, H]) : '';
    if (now === farStands) return;
    farStands = now;
    if (place) await heights();
    if (now !== farStands) return;
    if (!place || !grid) {
      if (far) far.remove();
      far = null;
      if (place && asked === null) farStands = '';                            // out of reach: asked again at the next page
      return;
    }
    const made = await root.LRFMapPaint.once({ what: 'land', look: 'rich', W, H, dpr: Math.min(1.5, root.devicePixelRatio || 1, Math.sqrt(MOST / W / H)), grid, lines: true, water: true, span: across(W, false), want: W < 600 ? 12 : 14, calm: [] });
    if (!made || now !== farStands) return;
    const pictures = [made.picture, ...(made.pieces || []).map(p => p.c)], was = far;
    far = h('div.np-quiet', { 'aria-hidden': 'true' }, pictures.map(c => h('canvas', { width: c.width, height: c.height })));
    pictures.forEach((c, i) => far.children[i].getContext('2d').drawImage(c, 0, 0));
    document.body.prepend(far);
    if (was) was.remove();
    else if (!root.LRFSpring.still()) far.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: 'ease-out' });
  }

  function create({ page, view, studio, changed }) {
    const el = h('div.np-behind', { 'aria-hidden': 'true' });
    document.body.prepend(el);
    let stands = '', turn = 0, box = null, own = null, dressed = false, step = 0;              // step: feet from one height line to the next

    /** Where words stand on the land with the whole farm in sight: what is drawn on the land steps back there. */
    function calm() {
      const at = view.host.getBoundingClientRect(), { s, x, y } = view.home(), out = [];
      for (const { g, text, w } of view.names.values()) if (text) out.push([at.left + (g.sheet[0] - x) * s + view.w / 2, at.top + (g.sheet[1] - y) * s + view.h / 2 - 24, w, 18]);
      for (const words of page.querySelectorAll('.np-head > h1, .np-map-day')) {
        const r = words.getBoundingClientRect();
        if (r.width) out.push([r.left, r.top, r.width, r.height]);
      }
      return out.map(q => q.map(Math.round));
    }
    function job(look, W, H, dpr) {
      const { lines, water, wide } = want;
      if (look === 'terraces') return { what: 'terraces', W, H, dpr: Math.min(dpr, Math.sqrt(MOST_FIELDS / W / H)), grid, span: across(W, wide) * 1.625 };   // terraces are wider than the layers between height lines: they need more land to be seen on
      return { what: 'land', look, W, H, dpr, ...(green(look) ? { grid, lines, water, span: across(W, wide), want: wide ? 9 : W < 600 ? 12 : 14 } : look === 'photo' ? { photo } : {}) };
    }
    const fade = () => {
      const now = el.lastElementChild;
      if (now) now.lastElementChild.style.opacity = want.strength;
    };
    /** A finished picture comes over the last one, which goes when it is covered. */
    function comes(pictures) {
      const next = h('div', pictures.map(c => h('canvas', { width: c.width, height: c.height })));
      pictures.forEach((c, i) => next.children[i].getContext('2d').drawImage(c, 0, 0));   // a canvas or a bitmap: whichever the painter gives
      el.append(next);
      fade();
      const was = [...el.children].slice(0, -1), gone = () => was.forEach(x => x.remove());
      if (root.LRFSpring.still()) gone();
      else next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' }).finished.then(gone, gone);
    }
    /** True: the gardens have another ground, and are to be painted again. */
    function dress() {
      const now = ground(coming());
      if (studio.ground === now && dressed) return false;
      dressed = true;
      studio.ground = now;
      const css = root.LRFMapDraw.groundCss(now);
      for (const [name, value] of Object.entries(css)) page.style.setProperty(`--np-ground-${name}`, value);
      return true;
    }
    async function farm() {
      const mine = ++turn;
      await (want.look === 'photo' ? kept() : want.look === '' || onLand(want.look) ? heights() : 0);
      if (mine !== turn || page.hidden || !view.w) return;
      if (dress()) {
        view.refresh();
        changed();
      }
      const look = shown(), W = root.innerWidth, H = root.innerHeight, dpr = Math.min(2, root.devicePixelRatio || 1, Math.sqrt(MOST / W / H));
      if (box && box.open) draw();
      if (look === 'plain') {
        page.removeAttribute('data-land');
        el.replaceChildren();
        stands = '';
        changed();
        return;
      }
      if (onLand(look) && !view.arena) own = calm();
      const { grid: _, photo: __, ...said } = job(look, W, H, dpr), now = JSON.stringify([said, onLand(look) ? [asked, own] : look === 'photo' ? photo.at : 0]);
      if (now === stands) return;
      stands = now;
      studio.ask('behind the Map', { ...job(look, W, H, dpr), calm: own || [] }, 9, (picture, facts, pieces) => {
        if (stands !== now) return;
        page.dataset.land = look === 'terraces' ? 'deep' : look;              // the terraces are as dark as Deep green; the words change their color with the ground, never before it
        comes([picture, ...(pieces || []).map(p => p.c)]);
        changed();
        every(facts.every);
      });
    }

    // ── the choices ──
    const small = new Map();                                                  // each look as its button shows it
    function thumb(look, host) {
      if (look === 'plain' || (look === 'photo' && !photo)) return;
      const W = 240, H = 120, key = JSON.stringify([look, asked, want.lines, want.water, want.wide, photo && look === 'photo' ? photo.at : 0]), had = small.get(look);
      const lay = c => {
        host.replaceChildren(c);
        c.style.opacity = '';
      };
      if (had && had.key === key) {
        lay(had.c);
        return;
      }
      studio.ask(`a small ${look}`, { ...job(look, W, H, 1), ...(green(look) ? { span: across(1707, want.wide) / 2.4, want: 8 } : look === 'terraces' ? { W: 3 * W, H: 3 * H, dpr: 1 / 3 } : {}) }, 10, (picture, facts, pieces) => {
        const c = h('canvas', { width: W, height: H }), g = c.getContext('2d');
        g.fillStyle = root.getComputedStyle(page).getPropertyValue('--np-map-ground');
        g.fillRect(0, 0, W, H);
        if (!pieces) g.globalAlpha = FIRST.strength;
        g.drawImage(picture, 0, 0);
        g.globalAlpha = FIRST.strength;
        for (const p of pieces || []) g.drawImage(p.c, 0, 0);
        small.set(look, { key, c });
        lay(c);
      });
    }
    /** A few small gardens, to see each choice as it looks under them. */
    const gardens = () => h('span.np-behind-gardens', [4, 4, 2, 5].map(n => h('i', Array.from({ length: n }, () => h('u')))));
    const parts = {};
    function choose(change) {
      set(change);
      draw();
      farm();
    }
    const row = (key, name, note) => {
      const said = h('small', note), side = Parts.toggle(name, () => choose({ [key]: !want[key] }));
      parts[key] = { side, said };
      return h('div.np-behind-row', h('span', h('b', name), said), side);
    };
    const every = feet => {
      step = feet || step;
      if (box && step) parts.lines.said.textContent = `One line every ${step < 1 ? `${step * 12} in` : `${step} ft`}`;
    };
    /** The grower's own picture, made no larger than a screen needs, and kept on this device alone. */
    async function take(file) {
      const picture = file && await root.createImageBitmap(file).catch(() => null);
      if (!file) return;
      if (!picture) {
        UI.toast('This picture can’t be opened here. A JPEG or a PNG can.');
        return;
      }
      const f = Math.min(1, LARGEST / Math.max(picture.width, picture.height)), c = h('canvas', { width: Math.round(picture.width * f), height: Math.round(picture.height * f) });
      c.getContext('2d').drawImage(picture, 0, 0, c.width, c.height);
      photo = await root.createImageBitmap(c);
      photo.at = Date.now();
      choose({ look: 'photo' });
      if (!await App.backPhoto(c.toDataURL('image/jpeg', 0.86)).catch(() => false)) UI.toast('This browser can’t keep the photo. It is here until the page is closed.');
    }
    function make() {
      parts.file = h('input', { type: 'file', accept: 'image/*', hidden: true, dataset: { hook: 'behind-photo' }, onchange: () => {
        take(parts.file.files[0]);
        parts.file.value = '';
      } });
      parts.looks = new Map(LOOKS.map(([key, name]) => {
        const picture = h('span.np-behind-picture'), button = h('button', { type: 'button', dataset: { look: key }, onclick: () => (key === 'photo' && !photo ? parts.file.click() : choose({ look: key })) }, h('span.np-behind-thumb', picture, gardens()), h('b', name));
        return [key, { button, picture }];
      }));
      parts.shows = h('div.np-behind-shows', h('h3', 'Show on your land'), h('div', row('lines', 'Height lines', ' '), row('water', 'Water', 'Ponds and shoreline')));
      parts.grounds = new Map(GARDENS.map(([key, name]) => [key, h('button', { type: 'button', dataset: { ground: key }, onclick: () => choose({ gardens: key }) }, h('i', Array.from({ length: 5 }, () => h('u'))), name)]));
      parts.gardens = h('div.np-behind-grounds', h('h3', { id: 'behindGardens' }, 'Gardens'), h('div', { role: 'group', 'aria-labelledby': 'behindGardens' }, [...parts.grounds.values()]));
      parts.scale = h('div.np-behind-scale');
      parts.much = h('output');
      parts.slide = h('input', { type: 'range', min: 0, max: 100, step: 1, 'aria-label': 'Strength', dataset: { hook: 'behind-strength' }, oninput: () => {
        set({ strength: parts.slide.valueAsNumber / 100 });
        strong();
        fade();
      } });
      parts.strength = h('label.np-behind-strength', h('b', 'Strength'), parts.slide, parts.much);
      parts.swap = Parts.key('Change photo', () => parts.file.click());
      parts.note = h('p');
      parts.where = h('p.np-behind-where', 'Your own land can lie here, in two greens or as terraced fields.', Parts.key('Say where your farm is', () => {
        close();
        root.LRFSowView.openPage('farm');
        root.LRFFarmPlace.open(UI.$('farmPlace'));
      }));
      box = h('dialog.np-behind-choices', { 'aria-labelledby': 'behindMap', dataset: { hook: 'behind-map' }, onkeydown: e => {
        if (e.key !== 'Escape') return;
        close();
        e.stopPropagation();
      } }, h('header', h('h2', { id: 'behindMap' }, 'Behind the Map'), Parts.key('', close, { icon: 'close', look: 'white', label: 'Close' })), h('div.np-behind-looks', { role: 'group', 'aria-label': 'Behind the Map' }, [...parts.looks.values()].map(x => x.button)), parts.where, parts.shows, parts.gardens, h('footer', parts.scale, parts.strength, parts.swap), parts.note, parts.file);
      page.append(box);
    }
    function strong() {
      const n = Math.round(want.strength * 100);
      parts.slide.value = n;
      parts.slide.style.setProperty('--np-at', `${n}%`);
      parts.much.textContent = `${n}%`;
    }
    function draw() {
      const look = shown();
      for (const [key, { button, picture }] of parts.looks) {
        button.hidden = onLand(key) && !grid;
        button.setAttribute('aria-pressed', String(key === look));
        button.toggleAttribute('data-none', key === 'photo' && !photo);
        button.style.setProperty('--np-ground-ground', root.LRFMapDraw.groundCss(ground(key)).ground);
        if (!button.hidden) thumb(key, picture);
      }
      for (const [key, button] of parts.grounds) {
        const css = root.LRFMapDraw.groundCss(`${key}-plain`);
        button.setAttribute('aria-pressed', String(ground(look).startsWith(key)));
        Object.assign(button.firstChild.style, { background: css.ground, boxShadow: css.glow });
      }
      for (const key of ['lines', 'water']) parts[key].side.setAttribute('aria-checked', String(want[key]));
      parts.where.hidden = !!grid || !!App.state.plan.settings?.place;
      parts.shows.hidden = !green(look);
      parts.scale.hidden = !onLand(look);
      parts.strength.hidden = look === 'plain';
      parts.swap.hidden = look !== 'photo';
      parts.scale.replaceChildren(Parts.segment('How much land', [[false, 'Closer'], [true, 'Wider']], want.wide, wide => choose({ wide })));
      parts.note.textContent = look === 'photo' ? 'Kept on this device. Use a picture you took, or one you may use; Google’s maps don’t allow it.' : '';
      strong();
      every();
    }
    function open() {
      if (!box) make();
      draw();
      if (!box.open) box.show();
      box.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      Promise.all([heights(), kept()]).then(draw);                            // on a new device the heights can take a few seconds to come
    }
    function close() {
      if (box) box.close();
    }
    return { dress, farm, open, close };
  }
  let soon = 0;
  /** Once the page has done its own work, and never while a computer's Map is open: it paints for itself. */
  const later = () => {
    root.clearTimeout(soon);
    soon = root.setTimeout(() => {
      if (App.state.ready && (Parts.onPhone() || !App.onMap())) quiet();
    }, 400);
  };
  App.on('plan', later);
  App.on('view', later);
  App.on('phone', later);
  root.addEventListener('resize', later);
  root.LRFMapBack = { create, word, quiet };
})(window);
