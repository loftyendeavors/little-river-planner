/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A free photo from above that is moved under a pin that stays in the middle.
 *
 * Three layers, each over the one before: the government's tiles of the whole country (USGS, public domain, about 2 m a pixel at best),
 * a state's own sharper tiles where the state lets anyone use them, and elsewhere one sharp picture of the ground in view (USGS NAIP
 * Plus), which takes ten seconds or more and often fails: the tiles are always there first, and stay when it does not come.
 *
 * Places on the photo are counted as fractions of the world, 0 to 1 from the west and from the north (Web Mercator).
 */
(function (root) {
  'use strict';
  const TILE = 256, WORLD = 40075016.685578, LEAST = 4, MOST = 20, SHARP = 15.5;
  const COUNTRY = { max: 16, src: (z, x, y) => `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`, by: 'USGS' };
  const STATES = [{ box: [41.23, -73.52, 42.89, -69.92], max: 20, src: (z, x, y) => `https://tiles.arcgis.com/tiles/hGdibHYSPO59RG1h/arcgis/rest/services/Massachusetts_Aerial_Imagery_2025/MapServer/tile/${z}/${y}/${x}`, by: 'MassGIS, spring 2025' }];
  const SLOW = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage';

  const spot = ({ lat, lon }) => ({ x: (lon + 180) / 360, y: (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 });
  const place = ({ x, y }) => ({ lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI, lon: x * 360 - 180 });
  const stateOf = ({ lat, lon }) => STATES.find(({ box: [south, west, north, east] }) => lat >= south && lat <= north && lon >= west && lon <= east) || null;
  const within = (v, least, most) => Math.min(most, Math.max(least, v));

  /**
   * @param host   the element the photo fills
   * @param moving  called at every change
   * @param rested  called when the photo has come to rest: ({ lat, lon }, zoom)
   */
  function create(host, moving, rested) {
    const { h } = root.LRFUI, ground = h('div.np-photo-ground'), sharp = h('img.np-photo-sharp', { alt: '', hidden: true });
    host.append(ground, sharp);
    let at = spot({ lat: 39.5, lon: -96 }), zoom = LEAST, rest = 0, slow = 0, sharpAt = null;
    const tiles = new Map(), fingers = new Map();
    const size = () => TILE * 2 ** zoom;

    // a state's tiles end at its border: the country's show through
    const gone = e => {
      e.currentTarget.hidden = true;
    };
    function lay(layer, key, W, H, keep) {
      const z = Math.min(layer.max, Math.ceil(zoom - 0.3)), n = 2 ** z, side = size() / n, left = W / 2 - at.x * size(), top = H / 2 - at.y * size();
      for (let y = Math.max(0, Math.floor(-top / side)); y < n && top + y * side < H; y++) for (let x = Math.max(0, Math.floor(-left / side)); x < n && left + x * side < W; x++) {
        const name = `${key}/${z}/${x}/${y}`;
        let img = tiles.get(name);
        if (!img) {
          img = h('img', { alt: '', referrerPolicy: 'no-referrer', dataset: { layer: key }, onerror: gone });
          img.src = layer.src(z, x, y);
          tiles.set(name, img);
          ground.append(img);
        }
        // whole pixels, each tile up to the next one's edge: no seam
        const l = Math.round(left + x * side), t = Math.round(top + y * side);
        Object.assign(img.style, { left: `${l}px`, top: `${t}px`, width: `${Math.round(left + (x + 1) * side) - l}px`, height: `${Math.round(top + (y + 1) * side) - t}px` });
        keep.add(name);
      }
    }
    function laySharp(W, H) {
      if (!sharpAt) return;
      const side = sharpAt.w * size();
      Object.assign(sharp.style, { left: `${W / 2 + (sharpAt.x - at.x) * size()}px`, top: `${H / 2 + (sharpAt.y - at.y) * size()}px`, width: `${side}px`, height: `${side * sharpAt.h / sharpAt.w}px` });
    }
    function draw() {
      const W = host.clientWidth, H = host.clientHeight, keep = new Set();
      if (!W || !H) return;
      const state = stateOf(place(at));
      lay(COUNTRY, 'country', W, H, keep);
      if (state && zoom >= 9) lay(state, 'state', W, H, keep);
      for (const [name, img] of tiles) if (!keep.has(name)) {
        img.remove();
        tiles.delete(name);
      }
      laySharp(W, H);
    }
    /** One sharp picture of what is in view, asked for once the photo has lain still for a second. */
    function sharpen() {
      if (zoom < SHARP || stateOf(place(at))) return;
      const W = host.clientWidth, H = host.clientHeight, w = W / size(), high = H / size(), x = at.x - w / 2, y = at.y - high / 2, m = v => (v - 0.5) * WORLD;
      const next = new root.Image(), mine = { x, y, w, h: high };
      next.referrerPolicy = 'no-referrer';
      next.onload = () => {
        if (slow !== next) return;
        sharpAt = mine;
        sharp.src = next.src;
        sharp.hidden = false;
        laySharp(host.clientWidth, host.clientHeight);
      };
      slow = next;
      next.src = `${SLOW}?${new URLSearchParams({ bbox: [m(x), -m(y + high), m(x + w), -m(y)].join(','), bboxSR: 3857, imageSR: 3857, size: `${Math.min(1200, W * 2)},${Math.round(Math.min(1200, W * 2) * H / W)}`, format: 'jpg', f: 'image' })}`;
    }
    function still() {
      clearTimeout(rest);
      rest = setTimeout(() => {
        sharpen();
        rested(place(at), zoom);
      }, 700);
    }
    function change() {
      at = { x: within(at.x, 0, 1), y: within(at.y, 0, 1) };
      slow = 0;                                                               // a picture on its way is of ground no longer in view
      draw();
      moving();
      still();
    }
    /** Nearer or farther by `by` zooms, the ground at (px, py) from the middle held where it is. */
    function nearer(by, px = 0, py = 0) {
      const next = within(zoom + by, LEAST, MOST), was = size();
      zoom = next;
      at = { x: at.x + px / was - px / size(), y: at.y + py / was - py / size() };
      change();
    }

    const fromMiddle = e => {
      const box = host.getBoundingClientRect();
      return { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 };
    };
    const pinch = () => {
      const [a, b] = [...fingers.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
    };
    host.addEventListener('dragstart', e => e.preventDefault());               // the browser would carry a tile off by itself
    host.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      host.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, fromMiddle(e));
    });
    host.addEventListener('pointermove', e => {
      if (!fingers.has(e.pointerId)) return;
      const two = fingers.size === 2, was = two ? pinch() : fingers.get(e.pointerId);
      fingers.set(e.pointerId, fromMiddle(e));
      const now = two ? pinch() : fingers.get(e.pointerId);
      at = { x: at.x - (now.x - was.x) / size(), y: at.y - (now.y - was.y) / size() };
      if (two) nearer(Math.log2(now.far / was.far), now.x, now.y);
      change();
    });
    for (const end of ['pointerup', 'pointercancel']) host.addEventListener(end, e => fingers.delete(e.pointerId));
    host.addEventListener('wheel', e => {
      e.preventDefault();
      const p = fromMiddle(e);
      nearer(within(-e.deltaY / 240, -1, 1), p.x, p.y);
    }, { passive: false });
    host.addEventListener('keydown', e => {
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.target !== host || !by) return;
      e.preventDefault();
      at = { x: at.x + by[0] * 24 / size(), y: at.y + by[1] * 24 / size() };
      change();
    });

    return {
      /** Put a place under the pin. */
      go(to, near) {
        at = spot(to);
        zoom = near;
        sharp.hidden = true;
        sharpAt = null;
        change();
      },
      nearer: by => nearer(by),
      /** The ground at (px, py) from the middle, put under the pin. */
      to(px, py) {
        at = { x: at.x + px / size(), y: at.y + py / size() };
        change();
      },
      draw,
      stop() {
        clearTimeout(rest);
        slow = 0;
      },
      at: () => place(at),
      zoom: () => zoom,
      /** Whose photo it is, and its year where it is known. */
      by: () => {
        const state = zoom >= 9 && stateOf(place(at));
        return state ? state.by : `${COUNTRY.by}, often a few years old`;
      }
    };
  }

  const api = { create, spot, place, stateOf };
  root.LRFFarmPhoto = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
