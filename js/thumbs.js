/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — variety photos, small, wherever a crop or variety is named.
 *
 * One store of thumbnails keyed by variety (data: addresses, about 240 px on the long side), and
 * one element builder. A crop is pictured by its most-planted variety that has a photo. Where
 * there is no photo the tile shows the first letter on the crop's colour, so rows still line up.
 *
 * A variety whose thumbnail is not kept here yet, but whose record says where its picture came
 * from, is shown straight from that address while the computer is online (`remote`). The app
 * replaces it with a kept thumbnail as soon as it can fetch one.
 */
(function (root) {
  'use strict';
  const h = root.LRFUI && root.LRFUI.h;
  let map = {}, best = {}, remote = {};
  const listeners = [];
  const tell = () => { for (const fn of listeners) fn(); };

  const STORE_ORIGIN = 'https://lrf-chef-link.thelittleriverfarmcapecod.workers.dev';
  let customStore = null;
  function setStoreOrigin(url) {
    if (url == null) {
      customStore = null;
      return;
    }
    const cleanUrl = String(url).trim().replace(/\/+$/, '');
    customStore = cleanUrl;
  }
  const storeOrigin = () => customStore;

  // Kept in lockstep with chef/fixture/make-fixture.cjs on chef-link/stage-1 (verified by tests/thumbs_test.cjs).
  const VARIETY_NAMES = {
    'Katrina Mini Cucumber Seed | Non-Treated | Paramount': 'Katrina',
    'Cucumber Snack F1 Seed': 'Snack',
    'Deltastar F1 Mini Cucumber': 'Deltastar',
    'Cucumber Sweet Success F1 Seed': 'Sweet Success',
    'Bean Dawson Seed': 'Dawson',
    'Aji Dulce 1 Pepper Seeds': 'Aji Dulce',
    'Lisianthus - Macheriena White': 'Macheriena White',
    'Expertise Salanova® – Hydroponic Green Sweet Crisp': 'Salanova Green Sweet Crisp',
    'Renee Prospera® Active DMR': 'Prospera Renee',
    'Doron Prospera® Active DMR': 'Prospera Doron',
    'Vincent®s Fresh DMR': 'Vincent’s Fresh',
    'Ouachita Thornless Blackberry': 'Ouachita',
    'Prime-Ark® Freedom Primocane Blackberry': 'Prime-Ark Freedom',
    'Sweet-Ark™ Ponca Blackberry': 'Sweet-Ark Ponca',
    'Orange Sparky XSL F1': 'Orange Sparky',
    'Chameleon Kale': 'Chameleon',
    'Nabai Spring Pak Choi': 'Nabai',
    'Cuisse de Poulet Shallot': 'Cuisse de Poulet shallot',
  };
  const stripMarks = s => String(s || '').replace(/[®™]/g, '').replace(/\s+F1\b/g, '').replace(/\s+/g, ' ').trim();
  const VARIETY_ALIASES = Object.fromEntries(
    Object.entries(VARIETY_NAMES).map(([raw, cleanName]) => [stripMarks(raw.normalize('NFC')), cleanName])
  );
  function tidyName(name) {
    const nfc = String(name || '').normalize('NFC').trim();
    if (!nfc) return '';
    if (Object.hasOwn(VARIETY_NAMES, nfc)) return stripMarks(VARIETY_NAMES[nfc]);
    const stripped = stripMarks(nfc);
    if (Object.hasOwn(VARIETY_ALIASES, stripped)) return stripMarks(VARIETY_ALIASES[stripped]);
    return stripped;
  }
  function slugify(name) {
    return String(name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40);
  }
  const isMicroCrop = crop => !!crop && (crop.method === 'MICRO' || crop.group === 'micro' || crop.unit === 'tray');
  /** Match a planner variety to an id in the shared photo store index (or its v_<slug> id when no catalog is given). */
  function storeIdFor(name, crop, catalog) {
    const s = slugify(tidyName(name));
    const vId = s ? 'v_' + s : '';
    if (!catalog) return vId;
    const photos = catalog.photos;
    if (!photos || typeof photos !== 'object') return '';
    if (vId && Object.hasOwn(photos, vId)) return vId;
    if (isMicroCrop(crop)) {
      const mVar = s ? 'm_' + s : '';
      if (mVar && Object.hasOwn(photos, mVar)) return mVar;
      const cs = slugify(tidyName(crop.name));
      const mCrop = cs ? 'm_' + cs : '';
      if (mCrop && Object.hasOwn(photos, mCrop)) return mCrop;
    }
    return '';
  }
  const validDim = d => Array.isArray(d) && d.length === 2 && Number(d[0]) > 0 && Number(d[1]) > 0;
  /** Resolve the best indexed file URL for an approved photo id: 640 JPEG first, else original. */
  function storeFileFor(catalog, id, origin) {
    if (!catalog || !catalog.photos || !id || !Object.hasOwn(catalog.photos, id)) return null;
    const sizes = catalog.photos[id];
    if (!sizes || typeof sizes !== 'object') return null;
    const size = validDim(sizes['640']) ? '640' : (validDim(sizes.original) ? 'original' : '');
    if (!size) return null;
    const dim = sizes[size];
    const versions = catalog.versions && Object.hasOwn(catalog.versions, id) ? catalog.versions[id] : null;
    const rev = versions && typeof versions[size] === 'string' ? versions[size] : '';
    const file = size === 'original' ? `${id}-original` : `${id}-${size}.jpg`;
    const base = String(origin || STORE_ORIGIN).replace(/\/+$/, '');
    const url = `${base}/photos/${file}${rev ? '?v=' + encodeURIComponent(rev) : ''}`;
    return { id, size, width: Number(dim[0]), height: Number(dim[1]), rev, url };
  }
  /** Detect near-white side bands (>97% pixels >235 in R, G and B), matching chef/src/app.tsx bandsOf. */
  function detectBands(rgba, w, h) {
    if (!rgba || w < 4 || h < 1) return [0, 0];
    const isWhite = x => {
      let n = 0;
      for (let y = 0; y < h; y++) {
        const i = (y * w + x) * 4;
        if (rgba[i] > 235 && rgba[i + 1] > 235 && rgba[i + 2] > 235) n++;
      }
      return n / h > 0.97;
    };
    let l = 0;
    while (l < w / 3 && isWhite(l)) l++;
    let r = 0;
    while (r < w / 3 && isWhite(w - 1 - r)) r++;
    return [l > 1 ? (l + 1) / w : 0, r > 1 ? (r + 1) / w : 0];
  }
  /** Compute the source crop rectangle after trimming side bands and optionally cutting the square center. */
  function cropBox(bw, bh, bands, square) {
    const lf = bands && bands[0] > 0 ? Math.min(0.45, bands[0]) : 0;
    const rf = bands && bands[1] > 0 ? Math.min(0.45, bands[1]) : 0;
    const left = Math.round(lf * bw);
    const right = Math.round(rf * bw);
    const inner = Math.max(1, bw - left - right);
    if (!square) return { sx: left, sy: 0, sw: inner, sh: bh };
    const side = Math.max(1, Math.min(inner, bh));
    const sx = left + Math.floor((inner - side) / 2);
    const sy = Math.floor((bh - side) / 2);
    return { sx, sy, sw: side, sh: side };
  }
  function bandsOfBitmap(bitmap) {
    const bw = bitmap.width;
    const bh = bitmap.height;
    const sw = 64;
    const sh = Math.max(1, Math.round((sw * bh) / bw));
    const probe = document.createElement('canvas');
    probe.width = sw;
    probe.height = sh;
    const ctx = probe.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [0, 0];
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sw, sh);
    ctx.drawImage(bitmap, 0, 0, sw, sh);
    return detectBands(ctx.getImageData(0, 0, sw, sh).data, sw, sh);
  }
  /** Compact fingerprint of a thumbnail data URI for provenance checks (never overwrites grower uploads). */
  function thumbSig(uri) {
    if (typeof uri !== 'string' || !uri) return '';
    let hash = 2166136261;
    for (let i = 0; i < uri.length; i++) {
      hash ^= uri.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return uri.length + ':' + (hash >>> 0).toString(36);
  }
  /** Decide whether a variety may take a store photo ('use'), stay as-is ('skip'), or be marked grower-owned ('protect'). */
  function canUseStore(keptUri, originRec, storeFile) {
    if (!storeFile) return 'skip';
    if (!keptUri) return 'use';
    if (!originRec || originRec.k === 'own') return 'skip';
    const sig = thumbSig(keptUri);
    if (!originRec.s) return 'skip';
    if (originRec.s !== sig) return 'protect';
    if (originRec.k === 'store') {
      const same = originRec.id === storeFile.id && originRec.sz === storeFile.size && (originRec.rev || '') === (storeFile.rev || '');
      return same ? 'skip' : 'use';
    }
    if (originRec.k === 'fetch') return 'use';
    return 'skip';
  }

  const isThumb = uri => typeof uri === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(uri);
  function clean(next) {
    const out = {};
    if (!next || typeof next !== 'object') return out;
    for (const [id, uri] of Object.entries(next)) {
      if (id === '__proto__' || id === 'constructor' || id === 'prototype') continue;
      if (isThumb(uri)) out[id] = uri;
    }
    return out;
  }

  /** Replace every thumbnail. */
  function set(next) {
    map = clean(next);
    tell();
  }
  function put(id, uri) {
    if (uri && !isThumb(uri)) return;
    if (uri) map = { ...map, [id]: uri };
    else { const { [id]: gone, ...rest } = map; map = rest; }
    tell();
  }
  const get = id => (id && map[id]) || '';
  const count = () => Object.keys(map).length;
  /** Where to show a picture from while no thumbnail is kept: { varietyId: https address }. */
  function setRemote(next) { const was = JSON.stringify(remote); remote = next && typeof next === 'object' ? next : {}; if (JSON.stringify(remote) !== was) tell(); }
  const remoteOf = id => (id && !map[id] && remote[id]) || '';
  const has = id => !!(id && (map[id] || remote[id]));
  /** Choose the variety that pictures each crop: the one planted most, then the first by name. */
  function index(plan) {
    const used = new Map(), next = {};
    for (const p of (plan && plan.plantings) || []) if (p.varietyId) used.set(p.varietyId, (used.get(p.varietyId) || 0) + 1);
    const live = ((plan && plan.varieties) || []).filter(v => v && v.active !== false && !v.deleted && has(v.id));
    // a picture kept here comes before one that has to be fetched each time
    live.sort((a, b) => (map[a.id] ? 0 : 1) - (map[b.id] ? 0 : 1) || (used.get(b.id) || 0) - (used.get(a.id) || 0) || String(a.name).localeCompare(String(b.name)));
    for (const v of live) if (!next[v.cropId]) next[v.cropId] = v.id;
    best = next;
  }
  const forCrop = cropId => get(best[cropId]);
  /** The variety that pictures a crop. */
  const varietyOf = cropId => best[cropId] || '';
  /** Is there a picture for this crop, kept here or to be shown from where it came? */
  const cropHas = cropId => has(best[cropId]);
  const letter = (node, label) => { node.classList.add('none'); node.replaceChildren(h('span', String(label || '').trim().charAt(0).toUpperCase())); };

  /**
   * A thumbnail element. { varietyId?, cropId?, color?, label?, size?, cls? }
   * A planting with a variety shows that variety's photo or none; one without shows its crop's.
   */
  function el(o) {
    const id = o.varietyId || (o.cropId ? best[o.cropId] : ''), uri = get(id), far = uri ? '' : remoteOf(id);
    const node = h('span.thumb' + (o.cls ? '.' + o.cls.split(' ').join('.') : ''), { style: { '--thumb': (o.size || 32) + 'px', '--thumb-c': o.color || 'var(--line)' } });
    if (uri && isThumb(uri)) node.append(h('img', { src: uri, alt: '', decoding: 'async', referrerPolicy: 'no-referrer', draggable: false }));
    // from the supplier's own site: no referrer is sent, it loads when it scrolls into view, and offline the letter stands in
    else if (far) node.append(h('img', { src: far, alt: '', decoding: 'async', loading: 'lazy', referrerPolicy: 'no-referrer', draggable: false, onerror: () => letter(node, o.label) }));
    else letter(node, o.label);
    // A picture is never something to drag by itself: left to the browser, pressing on one starts dragging the image
    // and the planner's own drag (a crop onto a bed, a bar along the timeline) is cancelled.
    for (const img of node.querySelectorAll('img')) img.setAttribute('draggable', 'false');
    return node;
  }
  /** A picture file or blob -> a small JPEG data: address. Optional { trimBands, square } for catalog shots. */
  async function make(blob, max = 240, opts) {
    const bitmap = await createImageBitmap(blob);
    try {
      const bw = bitmap.width;
      const bh = bitmap.height;
      let box = { sx: 0, sy: 0, sw: bw, sh: bh };
      if (opts && opts.trimBands && bw > bh * 1.05) {
        box = cropBox(bw, bh, bandsOfBitmap(bitmap), !!opts.square);
      } else if (opts && opts.square) {
        box = cropBox(bw, bh, [0, 0], true);
      }
      const k = Math.min(1, max / Math.max(box.sw, box.sh));
      const w = Math.max(1, Math.round(box.sw * k));
      const ht = Math.max(1, Math.round(box.sh * k));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = ht;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, ht);
      ctx.drawImage(bitmap, box.sx, box.sy, box.sw, box.sh, 0, 0, w, ht);
      return canvas.toDataURL('image/jpeg', 0.74);
    } finally {
      if (bitmap.close) bitmap.close();
    }
  }
  /** Several thumbnails at once, with one notice to the views. */
  function putAll(more) {
    map = { ...map, ...clean(more) };
    tell();
  }
  const api = {
    STORE_ORIGIN,
    setStoreOrigin,
    storeOrigin,
    tidyName,
    slugify,
    storeIdFor,
    storeFileFor,
    detectBands,
    cropBox,
    thumbSig,
    canUseStore,
    isThumb,
    clean,
    set,
    put,
    putAll,
    get,
    has,
    cropHas,
    count,
    index,
    forCrop,
    varietyOf,
    el,
    make,
    setRemote,
    remoteOf,
    on: fn => listeners.push(fn),
    all: () => map
  };
  root.LRFThumbs = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
