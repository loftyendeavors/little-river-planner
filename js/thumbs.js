/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — variety photos, small, wherever a crop or variety is named.
 *
 * One store of thumbnails keyed by variety (data: addresses, about 240 px on the long side), and
 * one element builder. A crop is pictured by its most-planted variety that has a photo. A variety
 * with no photo of its own shows a photo of its crop from the shared store (`crops`): kept apart from
 * the varieties' own, so it is never taken for one, saved in a backup or sent to another device. Where
 * the store has none either, the tile shows the first letter on the crop's colour, so rows still line up.
 *
 * A variety whose thumbnail is not kept here yet, but whose record says where its picture came
 * from, is shown straight from that address while the computer is online (`remote`). The app
 * replaces it with a kept thumbnail as soon as it can fetch one.
 */
(function (root) {
  'use strict';
  const h = root.LRFUI && root.LRFUI.h;
  let map = {}, best = {}, remote = {}, crops = {}, cropOf = {}, turn = 0;
  const listeners = [];
  const tell = () => { turn++; for (const fn of listeners) fn(); };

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
  /** The store's photo that stands for a crop: by the crop library's id, or by the name of a crop the grower added. */
  const CROP_PHOTO = {
    lettuce_head: 'v_higgs_salanova_green_butter', salanova: 'v_cook_salanova_hydroponic_green_oakleaf', little_gem: 'little_gem_lettuce', lettuce_mix: 'salad_mix_baby', spinach: 'spinach', arugula: 'arugula',
    kale: 'v_mamba', chard: 'swiss_chard', beet: 'v_zeppo', carrot: 'v_honeysnax', carrot_rainbow: 'v_glow_stix_sunrise_mix', radish: 'v_donato', turnip: 'v_hakurei', onion: 'v_red_long_of_tropea',
    scallion: 'scallion', leek: 'leek', garlic: 'garlic', tomato: 'v_contessa', tomato_cherry: 'v_attracta', pepper: 'v_cornito_rosso', eggplant: 'eggplant', eggplant_asian: 'v_turkish_delight',
    cucumber: 'v_katrina', cucumber_pickling: 'pickling_cucumber', summer_squash: 'summer_squash', winter_squash: 'winter_squash', bean_bush: 'v_affirmed', bean_pole: 'pole_bean', pea: 'v_super_sugar_snap',
    corn: 'sweet_corn', potato: 'v_banana', broccoli: 'broccoli', cauliflower: 'cauliflower', cabbage: 'v_caraflex', brussels: 'brussels_sprouts', kohlrabi: 'v_terek', fennel: 'v_dragon', celery: 'celery',
    basil: 'v_prospera_renee', cilantro: 'cilantro', dill: 'dill', parsley: 'v_laica', strawberry: 'strawberry_day_neutral', raspberry: 'v_joan_j', blackberry: 'v_ouachita', zinnia: 'v_birthday_party_mix',
    sunflower: 'v_vincent_s_fresh', dahlia: 'dahlias', snapdragon: 'v_potomac_mix_custom', stock: 'v_stox_rose_pink', cosmos: 'v_double_click_mix', mg_sunflower: 'm_sunflower_shoots', mg_pea: 'm_pea_shoots',
    mg_radish: 'm_radish', mg_broccoli: 'm_broccoli', mg_arugula: 'm_arugula', mg_mustard: 'm_mustard', mg_basil: 'm_basil', mg_cilantro: 'm_cilantro', mg_mix: 'm_brassica_mix', mg_wheatgrass: 'm_wheatgrass',
    lettuce: 'v_higgs_salanova_green_butter', pak_choi: 'bok_choy', shallot: 'v_cuisse_de_poulet_shallot', yarrow: 'v_flowerburst_red_shades', rudbeckia: 'v_prairie_sun', lisianthus: 'v_viviana_pink',
    marigold: 'v_coco_mix', strawflower: 'v_monstrosum_tall_mix',
    head_lettuce: 'v_higgs_salanova_green_butter', salad_mix: 'salad_mix_baby', microgreen: 'm_spicy_greens', hakurei_turnip: 'v_hakurei', rainbow_carrot: 'v_glow_stix_sunrise_mix', bush_bean: 'v_affirmed',
    snap_pea: 'v_super_sugar_snap', napa_cabbage: 'mini_napa', celery_root: 'celeriac', cherry_tomato: 'v_attracta', grape_tomato: 'v_amai', asian_eggplant: 'v_turkish_delight', sweet_pepper: 'v_cornito_rosso',
    seasoning_pepper: 'v_aji_dulce', cornflower: 'bachelor_s_buttons', bachelor_s_button: 'bachelor_s_buttons', lily: 'v_belvedere', gladiolus: 'v_charm', gladioli: 'v_charm'
  };
  /** A name as one and as many, since the store and the grower may each say either: berry and berries, radish and radishes. */
  const oneAndMany = n => [n, n.replace(/s$/, ''), n.replace(/es$/, ''), n.replace(/ies$/, 'y'), n + 's', n + 'es', n.replace(/y$/, 'ies')];
  /** A crop's photo id in the store, or ''. A name has to fit whole: "Sweet potato" is no potato. A microgreen never takes the grown plant's photo. */
  function cropStoreId(crop, catalog) {
    const photos = catalog && catalog.photos;
    if (!crop || !photos || typeof photos !== 'object') return '';
    const micro = isMicroCrop(crop), said = slugify(String(crop.name || '').replace(/\([^)]*\)/g, ' ').replace(/^\s*micro\b/i, ' '));
    const names = [...new Set(oneAndMany(said))].filter(n => n.length > 1);
    const ids = [CROP_PHOTO[crop.id], ...names.flatMap(n => (micro ? ['m_' + n, `m_${n}_shoots`] : [CROP_PHOTO[n], n]))];
    return ids.find(id => id && Object.hasOwn(photos, id) && (!micro || id.startsWith('m_'))) || '';
  }
  const validDim = d => Array.isArray(d) && d.length === 2 && Number(d[0]) > 0 && Number(d[1]) > 0;
  /** Resolve the best indexed file URL for an approved photo id: 640 JPEG first, else original. large: the 1280 JPEG or the original first. */
  function storeFileFor(catalog, id, origin, large) {
    if (!catalog || !catalog.photos || !id || !Object.hasOwn(catalog.photos, id)) return null;
    const sizes = catalog.photos[id];
    if (!sizes || typeof sizes !== 'object') return null;
    const size = (large ? ['1280', 'original', '640'] : ['640', 'original']).find(k => validDim(sizes[k])) || '';
    if (!size) return null;
    const dim = sizes[size];
    const versions = catalog.versions && Object.hasOwn(catalog.versions, id) ? catalog.versions[id] : null;
    const rev = versions && typeof versions[size] === 'string' ? versions[size] : '';
    const file = size === 'original' ? `${id}-original` : `${id}-${size}.jpg`;
    const base = String(origin || STORE_ORIGIN).replace(/\/+$/, '');
    const url = `${base}/photos/${file}${rev ? '?v=' + encodeURIComponent(rev) : ''}`;
    return { id, size, width: Number(dim[0]), height: Number(dim[1]), rev, url };
  }
  /** Who took a store photo, where its license asks for the name: { by, license, terms, page }, or null. */
  function creditFor(catalog, id) {
    const c = catalog && catalog.credits && id && Object.hasOwn(catalog.credits, id) ? catalog.credits[id] : null;
    if (!c || ![c.by, c.license].every(t => typeof t === 'string' && t) || ![c.terms, c.page].every(u => /^https:\/\/\S+$/.test(u))) return null;
    return { by: c.by, license: c.license, terms: c.terms, page: c.page };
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
    cropOf = Object.fromEntries(((plan && plan.varieties) || []).filter(v => v && v.id).map(v => [v.id, v.cropId]));
  }
  /** Every crop's photo from the store: { cropId: data address }. */
  function setCrops(next) {
    crops = clean(next);
    tell();
  }
  const CROP = 'crop:';
  const ofCrop = cropId => (cropId && Object.hasOwn(crops, cropId) ? crops[cropId] : '');
  /** What to show for a variety: its own photo, else its crop's. `get` answers for its own alone. */
  const pic = id => get(id) || ofCrop(cropIdOf(id));
  const forCrop = cropId => get(best[cropId]) || ofCrop(cropId);
  /** What pictures a crop, to be given to `pic` or `el`: a variety, or the crop's own photo. */
  const varietyOf = cropId => best[cropId] || (ofCrop(cropId) ? CROP + cropId : '');
  /** Is there a picture for this crop, kept here or to be shown from where it came? */
  const cropHas = cropId => has(best[cropId]) || !!ofCrop(cropId);
  /** The crop a picture's id stands for: the crop itself, or the variety's. */
  const cropIdOf = id => (String(id || '').startsWith(CROP) ? id.slice(CROP.length) : cropOf[id] || '');

  // A kept photo is 240 px, which is soft where a page draws it large. There the store's own file takes its place once it is in sight.
  const LARGE = 120, SAME = 12;
  const sharp = new Map(), inSight = new WeakMap();
  let sharpener = null, watch = null;
  /** fn(id) resolves to the sharp picture of what `pic` shows for an id, or '' where there is none; it rejects where it can't tell yet. */
  function setSharpener(fn) {
    sharpener = fn;
    sharp.clear();
  }
  let finder = null;
  /** fn(name, crop) resolves to the store's photo of a variety that is not in the plan, by its name, or '' where the store has none. */
  function setFinder(fn) {
    finder = fn;
  }
  const byName = async (name, crop) => (finder ? finder(name, crop) : '');
  function whenSeen(node, run) {
    if (!root.IntersectionObserver) return void run();
    watch = watch || new root.IntersectionObserver(list => {
      for (const { isIntersecting, target } of list) if (isIntersecting) {
        watch.unobserve(target);
        inSight.get(target)();
      }
    }, { rootMargin: '200px' });
    inSight.set(node, run);
    watch.observe(node);
  }
  function sharpen(img, id) {
    if (!sharpener) return;
    const from = pic(id);
    let one = sharp.get(id);
    if (!one || one.from !== from) sharp.set(id, one = { from, uri: '', job: null });   // the grower has changed the photo since
    if (one.uri) {
      img.src = one.uri;
      return;
    }
    whenSeen(img, async () => {
      one.job = one.job || sharpener(id);
      try { one.uri = await one.job; } catch (_) { one.job = null; }   // asked again when it is next drawn
      if (one.uri && sharp.get(id) === one) img.src = one.uri;
    });
  }
  const letter = (node, label) => { node.classList.add('none'); node.replaceChildren(h('span', String(label || '').trim().charAt(0).toUpperCase())); };

  /**
   * A thumbnail element. { varietyId?, cropId?, color?, label?, size?, cls? }
   * A variety shows its own photo, kept or from its supplier; then its crop's from the store; then a letter.
   */
  function el(o) {
    const id = o.varietyId || (o.cropId ? varietyOf(o.cropId) : ''), far = remoteOf(id), stand = pic(id) || ofCrop(o.cropId), uri = far ? '' : stand;
    const node = h('span.thumb' + (o.cls ? '.' + o.cls.split(' ').join('.') : ''), { style: { '--thumb': (o.size || 32) + 'px', '--thumb-c': o.color || 'var(--line)' } });
    if (uri && isThumb(uri)) {
      const img = h('img', { src: uri, alt: '', decoding: 'async', referrerPolicy: 'no-referrer', draggable: false });
      node.append(img);
      if (o.size >= LARGE || /\bfill\b/.test(o.cls || '')) sharpen(img, pic(id) ? id : CROP + o.cropId);
    }
    // from the supplier's own site: no referrer is sent, it loads when it scrolls into view, and offline its crop's photo or the letter stands in
    else if (far) node.append(h('img', { src: far, alt: '', decoding: 'async', loading: 'lazy', referrerPolicy: 'no-referrer', draggable: false, onerror: e => { if (stand && e.target.src !== stand) e.target.src = stand; else letter(node, o.label); } }));
    else letter(node, o.label);
    // A picture is never something to drag by itself: left to the browser, pressing on one starts dragging the image
    // and the planner's own drag (a crop onto a bed, a bar along the timeline) is cancelled.
    for (const img of node.querySelectorAll('img')) img.setAttribute('draggable', 'false');
    return node;
  }
  /** A picture file or blob, drawn no longer than max on a canvas. Optional { trimBands, square } for catalog shots. */
  async function drawn(blob, max, opts) {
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
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, box.sx, box.sy, box.sw, box.sh, 0, 0, w, ht);
      return canvas;
    } finally {
      if (bitmap.close) bitmap.close();
    }
  }
  /** A picture file or blob -> a small JPEG data: address. */
  const make = async (blob, max = 240, opts) => (await drawn(blob, max, opts)).toDataURL('image/jpeg', 0.74);
  /** Are two files the same photograph, whatever their size? Each is cut alike and its light and color compared on a grid of 12 by 12. */
  async function alike(a, b) {
    const [x, y] = await Promise.all([a, b].map(async blob => (await drawn(blob, 12, { trimBands: true, square: true })).getContext('2d').getImageData(0, 0, 12, 12).data));
    let off = 0;
    for (let i = 0; i < x.length; i++) off += Math.abs(x[i] - y[i]);
    return off / (x.length * 0.75) < SAME;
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
    creditFor,
    cropStoreId,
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
    pic,
    setCrops,
    turn: () => turn,
    has,
    cropHas,
    count,
    index,
    forCrop,
    varietyOf,
    el,
    make,
    alike,
    cropIdOf,
    setSharpener,
    setFinder,
    byName,
    setRemote,
    remoteOf,
    on: fn => listeners.push(fn),
    all: () => map
  };
  root.LRFThumbs = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
