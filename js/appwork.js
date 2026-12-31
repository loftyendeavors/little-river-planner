/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Seeds, photos, stock, sowing, tasks, failed markings, season take-back, live trays and nursery: extracted from js/app.js (#267). */
(function (root) {
  'use strict';

  /** Wire variety records, photos, seed stock, tasks, season take-back, live trays and nursery against the host app state. */
  function create(host) {
    const {
      E,
      Lib,
      toast,
      day,
      state,
      shared,
      emit,
      uid,
      elsewhere,
      isSample,
      planYear,
      cropLabel,
      bedLabel,
      withOps,
      adopt,
      commit,
      judge,
      refuse,
      Thumbs,
      SL,
      todayText,
      Trays,
      mods
    } = host;

    // ───────────────────────── seed library ─────────────────────────
    // A variety or crop record is, like the list above, a statement about the world: saving one is never
    // refused, and what it does to the plan is shown first. The long record of what a supplier's page said
    // is kept beside the plan, not in it, and rejoins it when a backup is downloaded.
    const emptyExtras = () => ({ v: 1, varieties: {} });
    async function loadExtras() {
      if (state.extras) return state.extras;
      let text = null;
      try { text = await shared.store.loadBlob('attic-new'); } catch (_) { /* nothing kept yet */ }
      let kept = null;
      try { kept = text ? JSON.parse(text) : null; } catch (_) { kept = null; }
      return (state.extras = kept && kept.varieties ? kept : emptyExtras());
    }
    /** The page record last kept for a variety: from this app, or from the full backup it came in with. */
    async function varietyRecord(id) {
      const extras = await loadExtras();
      if (extras.varieties[id]) return extras.varieties[id];
      try { const attic = await mods.save.loadAttic(); return (attic.varieties && attic.varieties[id]) || null; } catch (_) { return null; }
    }
    /** Keep a variety's page record. Resolves to false when this view has nowhere durable to keep it. */
    async function keepVarietyRecord(id, heavy) {
      const extras = await loadExtras();
      extras.varieties[id] = heavy;
      try { return await shared.store.saveBlob('attic-new', JSON.stringify(extras)); } catch (_) { return false; }
    }

    // ───────────────────────── photos and stock ─────────────────────────
    let photosRead = Promise.resolve();
    /** Resolves once the kept photos have been read. A whole plan waits for it, so the photos here can be carried over to it. */
    const keptPhotosRead = () => photosRead;
    // Thumbnails are kept beside the plan (never in it): the ones that ship with the page for the plan it
    // was drawn from, then whatever was read from a backup's photos or added here.
    async function loadThumbs() {
      const started = shared.planLoads;
      // The kept photos are read in the same queue that writes them. A photo added meanwhile waits its turn: written first, it
      // would be stored without the ones already here, and they would be gone.
      photosRead = queueThumbWrite(async () => {
        let kept = null;
        try { const text = shared.store.backend === 'memory' ? null : await shared.store.loadBlob('thumbs'); kept = text ? JSON.parse(text) : null; } catch (_) { kept = null; }
        state.keptThumbs = Thumbs.clean(kept);
        Thumbs.set(state.keptThumbs);
      });
      await photosRead;
      let base = {};
      if (state.plan.lrfNext && state.plan.lrfNext.source === 'bundled') {
        const inlined = root.LRF_BUNDLED && root.LRF_BUNDLED.thumbs, path = state.bundled && state.bundled.thumbs;
        try { base = inlined || (path ? await fetch(path).then(r => (r.ok ? r.json() : {})) : {}); } catch (_) { base = {}; }
      }
      if (shared.planLoads !== started) return;   // a plan opened meanwhile has brought its own photos
      Thumbs.set({ ...Thumbs.clean(base), ...state.keptThumbs });
      refreshRemote();
      Thumbs.index(state.plan);
      await loadCropPhotos();
      if (shared.planLoads !== started) return;
      emit('plan');
      rebuildThumbs();
    }
    const isFull = error => !!error && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED' || error.code === 22 || error.code === 1014);
    const FULL_PHOTO_WAY = 'Download a copy, then keep the plan in a folder or in the cloud';
    const backupAction = () => ({ label: 'Download a copy', run: () => mods.save.exportBackup() });
    let thumbSaveQueue = Promise.resolve();
    function queueThumbWrite(run) {
      const job = thumbSaveQueue.then(run, run);
      thumbSaveQueue = job.catch(() => {});
      return job;
    }
    async function saveThumbs(next = state.keptThumbs) {
      if (shared.store.backend === 'memory') return { ok: false, full: false, memory: true };
      try {
        const ok = !!(await shared.store.saveBlob('thumbs', JSON.stringify(next)));
        return { ok, full: false, memory: false };
      } catch (error) {
        return { ok: false, full: isFull(error), memory: false };
      }
    }

    // A variety's photo record says where its picture came from (a full backup has one; the importer here writes one). Where the small photo
    // itself is not kept in this browser, the app goes and gets it: through the grower's fetch service when that is set up, else
    // straight from the supplier when the supplier allows it. Until then the picture is shown from the supplier's site while online.
    const liveVariety = v => !!v && v.active !== false && !v.deleted;
    const photoSource = v => { const ph = v && v.photo && typeof v.photo === 'object' ? v.photo : null; for (const u of ph ? [ph.sourceUrl, ph.url] : []) if (typeof u === 'string' && /^https:\/\/[^\s]+$/i.test(u)) return u; return ''; };
    function refreshRemote() {
      const far = {};
      if (state.plan && !isSample()) for (const v of state.plan.varieties || []) if (liveVariety(v) && !Thumbs.get(v.id)) { const u = photoSource(v); if (u) far[v.id] = u; }
      Thumbs.setRemote(far);
    }
    const MISS_KEY = 'lrf-next:thumb-miss', MISS_DAYS = 7;
    const misses = value => { try { if (value === undefined) return JSON.parse(root.localStorage.getItem(MISS_KEY) || '{}') || {}; root.localStorage.setItem(MISS_KEY, JSON.stringify(value)); } catch (_) { /* then each visit simply tries again */ } return value || {}; };
    const ORIGIN_KEY = 'lrf-next:thumb-origin';
    const thumbOrigins = value => {
      try {
        if (value === undefined) return JSON.parse(root.localStorage.getItem(ORIGIN_KEY) || '{}') || {};
        root.localStorage.setItem(ORIGIN_KEY, JSON.stringify(value));
      } catch (_) { /* storage unavailable */ }
      return value || {};
    };
    const pendingOwn = new Set();
    const isGrowerOwned = id => {
      if (pendingOwn.has(id)) return true;
      const rec = thumbOrigins()[id];
      return !!(rec && rec.k === 'own');
    };
    function photoStoreOrigin() {
      const explicit = Thumbs.storeOrigin && Thumbs.storeOrigin();
      if (explicit !== null && explicit !== undefined) return explicit;
      const loc = root.location;
      if (!loc) return '';
      const syncObj = mods.save && mods.save.sync ? mods.save.sync() : null;
      const fromSync = syncObj && syncObj.chefOrigin ? syncObj.chefOrigin() : '';
      if (['https://loftyendeavors.github.io', 'https://planner.farmerjosh.com'].includes(loc.origin)) return fromSync || Thumbs.STORE_ORIGIN;
      if (loc.protocol === 'https:' && fromSync) return fromSync;
      return '';
    }
    let storeIndexCache = { origin: '', at: 0, catalog: null };
    async function loadStoreIndex(origin, force) {
      if (!origin) return null;
      if (!force && storeIndexCache.origin === origin && storeIndexCache.catalog && Date.now() - storeIndexCache.at < 300000) {
        return storeIndexCache.catalog;
      }
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 5000);
      try {
        const res = await fetch(origin + '/photos/index.json', {
          mode: 'cors',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-cache',
          signal: ac.signal
        });
        if (!res.ok) return storeIndexCache.origin === origin ? storeIndexCache.catalog : null;
        const data = await res.json();
        if (!data || !data.photos || typeof data.photos !== 'object' || Array.isArray(data.photos)) {
          return storeIndexCache.origin === origin ? storeIndexCache.catalog : null;
        }
        storeIndexCache = { origin, at: Date.now(), catalog: data };
        return data;
      } catch (_) {
        return storeIndexCache.origin === origin ? storeIndexCache.catalog : null;
      } finally {
        clearTimeout(timer);
      }
    }
    /** Photos of crops the plan may not have yet, shown from the store itself and not kept: { cropId: { url, credit } }. Empty where it can't be reached. */
    async function storePhotos(list) {
      const origin = photoStoreOrigin(), catalog = origin ? await loadStoreIndex(origin) : null;
      return Object.fromEntries(list.map(c => [c.id, catalog && Thumbs.storeFileFor(catalog, Thumbs.cropStoreId(c, catalog), origin)]).filter(x => x[1]).map(([id, file]) => [id, { url: file.url, credit: Thumbs.creditFor(catalog, file.id) }]));
    }
    async function fetchStorePhoto(url) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 15000);
      try {
        const res = await fetch(url, {
          mode: 'cors',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'force-cache',
          signal: ac.signal
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const blob = await res.blob();
        if (!/^image\//.test(blob.type || '')) throw new Error('not a picture');
        return blob;
      } finally {
        clearTimeout(timer);
      }
    }
    const fetchService = () => { const S = root.LRFSeeds; return S && S.serviceReady && S.serviceReady() ? S.service() : null; };
    async function fetchPhoto(url, service) {
      if (service) return root.LRFReader.fetchImage(url, service);
      const res = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'force-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const blob = await res.blob();
      if (!/^image\//.test(blob.type || '')) throw new Error('not a picture');
      return blob;
    }
    const photoWork = { running: false, again: false, fetched: 0, failed: 0, left: 0 };
    /**
     * Fetch and keep thumbnails from the shared photo store (trimming white side bands) or a supplier page.
     * Never overwrites a photo the grower uploaded. With ids, only those varieties are retried.
     */
    async function rebuildOwn(ids) {
      if (!state.ready || isSample() || (root.navigator && root.navigator.onLine === false)) return photoWork;
      if (photoWork.running) { photoWork.again = true; return photoWork; }
      const service = fetchService();
      const today = Math.floor(Date.now() / 86400000);
      const started = shared.planLoads;
      const origin = photoStoreOrigin();
      let catalog = null;
      let ran = false;
      try {
        if (origin) {
          photoWork.running = true;
          photoWork.again = false;
          ran = true;
          catalog = await loadStoreIndex(origin, !!ids);
          if (shared.planLoads !== started || !state.ready || isSample()) return photoWork;
        }
        const missed = misses();
        const origins = thumbOrigins();
        let originsDirty = false;
        const cropById = new Map((state.plan.crops || []).map(c => [c.id, c]));
        const want = [];
        for (const v of state.plan.varieties || []) {
          if (!liveVariety(v) || (ids && !ids.includes(v.id))) continue;
          const keptUri = Thumbs.get(v.id);
          const srcUrl = photoSource(v);
          const crop = cropById.get(v.cropId) || null;
          const storeId = catalog ? Thumbs.storeIdFor(v.name, crop, catalog) : '';
          const storeFile = storeId ? Thumbs.storeFileFor(catalog, storeId, origin) : null;
          const decision = storeFile ? Thumbs.canUseStore(keptUri, origins[v.id], storeFile) : 'skip';
          if (decision === 'protect') {
            origins[v.id] = { k: 'own', s: Thumbs.thumbSig(keptUri) };
            originsDirty = true;
            continue;
          }
          if (decision === 'use') {
            const m = missed[v.id];
            if (ids || !m || m.u !== storeFile.url || today - m.t >= MISS_DAYS) {
              want.push({ v, kind: 'store', url: storeFile.url, storeFile, fallback: !keptUri ? srcUrl : '' });
            }
            continue;
          }
          if (!keptUri && srcUrl) {
            const m = missed[v.id];
            if (ids || !m || m.u !== srcUrl || today - m.t >= MISS_DAYS || (service && !m.s)) {
              want.push({ v, kind: 'fetch', url: srcUrl, storeFile: null, fallback: '' });
            }
          }
        }
        if (originsDirty) thumbOrigins(origins);
        if (!want.length) return photoWork;
        Object.assign(photoWork, { running: true, again: false, left: want.length });
        ran = true;
        emit('photos');
        const got = {};
        const fresh = {};
        const freshOrigins = {};
        let next = 0;
        let since = 0;
        const flush = async last => {
          const allReady = Object.keys(fresh);
          if (!allReady.length || shared.planLoads !== started) return;
          const batch = {};
          const keptOrigins = thumbOrigins();
          let keptDirty = false;
          for (const id of allReady) {
            const uri = fresh[id];
            const meta = freshOrigins[id];
            delete fresh[id];
            delete freshOrigins[id];
            if (isGrowerOwned(id)) continue;
            batch[id] = uri;
            if (meta) {
              keptOrigins[id] = meta;
              keptDirty = true;
            }
          }
          const ready = Object.keys(batch);
          if (!ready.length) return;
          state.keptThumbs = { ...state.keptThumbs, ...batch };
          Thumbs.putAll(batch);
          if (keptDirty) thumbOrigins(keptOrigins);
          shared.thumbsRev++;
          refreshRemote();
          Thumbs.index(state.plan);
          emit('plan');
          if (last || (since += ready.length) >= 24) {
            since = 0;
            await queueThumbWrite(() => saveThumbs());
          }
        };
        const worker = async () => {
          while (next < want.length && shared.planLoads === started) {
            const item = want[next++];
            const v = item.v;
            if (isGrowerOwned(v.id)) {
              photoWork.left--;
              continue;
            }
            if (item.kind === 'store') {
              try {
                const blob = await fetchStorePhoto(item.url);
                const uri = await Thumbs.make(blob, 240, { trimBands: true, square: true });
                if (!isGrowerOwned(v.id)) {
                  got[v.id] = uri;
                  fresh[v.id] = uri;
                  freshOrigins[v.id] = {
                    k: 'store',
                    id: item.storeFile.id,
                    sz: item.storeFile.size,
                    rev: item.storeFile.rev || '',
                    s: Thumbs.thumbSig(uri)
                  };
                  delete missed[v.id];
                  photoWork.fetched++;
                }
              } catch (_) {
                if (item.fallback && !Thumbs.get(v.id) && !isGrowerOwned(v.id)) {
                  try {
                    const uri = await Thumbs.make(await fetchPhoto(item.fallback, service));
                    if (!isGrowerOwned(v.id)) {
                      got[v.id] = uri;
                      fresh[v.id] = uri;
                      freshOrigins[v.id] = { k: 'fetch', u: item.fallback, s: Thumbs.thumbSig(uri) };
                      missed[v.id] = { u: item.url, t: today, s: 0 };
                      photoWork.fetched++;
                    }
                  } catch (_) {
                    missed[v.id] = { u: item.url, t: today, s: 0 };
                    photoWork.failed++;
                  }
                } else {
                  missed[v.id] = { u: item.url, t: today, s: 0 };
                  photoWork.failed++;
                }
              }
            } else {
              try {
                const uri = await Thumbs.make(await fetchPhoto(item.url, service));
                if (!isGrowerOwned(v.id)) {
                  got[v.id] = uri;
                  fresh[v.id] = uri;
                  freshOrigins[v.id] = { k: 'fetch', u: item.url, s: Thumbs.thumbSig(uri) };
                  delete missed[v.id];
                  photoWork.fetched++;
                }
              } catch (_) {
                missed[v.id] = { u: item.url, t: today, s: service ? 1 : 0 };
                photoWork.failed++;
              }
            }
            photoWork.left--;
            if (Object.keys(fresh).length >= 8) await flush(false);
          }
        };
        await Promise.all([worker(), worker(), worker()]);
        await flush(true);
        misses(missed);
        if (Object.keys(got).length) mods.save.folderSoon();
      } finally {
        if (ran) {
          photoWork.running = false;
          photoWork.left = 0;
          emit('photos');
        }
      }
      if (photoWork.again) return rebuildOwn();
      return photoWork;
    }
    const rebuildThumbs = async ids => {
      const done = await rebuildOwn(ids);
      await cropPhotos();
      return done;
    };
    // A crop's photo, for its varieties that have none of their own: { cropId: { id, rev, uri } }, kept in this browser alone and
    // apart from the varieties' photos, because it comes from the shared store and can be fetched again. credit: who took it, where the license asks for that.
    let cropKept = null, cropWork = null;
    const wearCrops = () => Thumbs.setCrops(Object.fromEntries(Object.entries(cropKept || {}).map(([id, k]) => [id, k && k.uri])));
    async function loadCropPhotos() {
      if (cropKept) return;
      let read = null;
      try { read = shared.store.backend === 'device' ? JSON.parse(await shared.store.loadBlob('cropphotos') || 'null') : null; } catch (_) { /* fetched again */ }
      cropKept = read && typeof read === 'object' && !Array.isArray(read) ? read : {};
      wearCrops();
    }
    /** The crops the plan has with a variety, or a planting, that no photo shows. */
    function cropsBare() {
      const bare = new Set();
      for (const v of state.plan.varieties || []) if (liveVariety(v) && !Thumbs.get(v.id)) bare.add(v.cropId);
      for (const p of state.plan.plantings || []) if (!p.varietyId && !Thumbs.has(Thumbs.varietyOf(p.cropId))) bare.add(p.cropId);
      return [...bare].map(id => state.engine.crop(id)).filter(Boolean);
    }
    function cropPhotos() {
      cropWork = cropWork || fetchCropPhotos().catch(() => {}).finally(() => { cropWork = null; });
      return cropWork;
    }
    async function fetchCropPhotos() {
      const origin = photoStoreOrigin(), started = shared.planLoads;
      if (!origin || !state.ready || isSample() || (root.navigator && root.navigator.onLine === false)) return;
      await loadCropPhotos();
      const bare = cropsBare(), catalog = bare.length ? await loadStoreIndex(origin) : null;
      if (!catalog || shared.planLoads !== started) return;
      const found = bare.map(c => ({ crop: c.id, file: Thumbs.storeFileFor(catalog, Thumbs.cropStoreId(c, catalog), origin) }));
      // a photo the store no longer lists is not shown any more
      const gone = found.filter(({ crop, file }) => !file && cropKept[crop]).map(({ crop }) => crop);
      const want = found.filter(({ crop, file }) => file && !(cropKept[crop] && cropKept[crop].id === file.id && cropKept[crop].rev === file.rev && !!cropKept[crop].credit === !!Thumbs.creditFor(catalog, file.id)));
      if (!want.length && !gone.length) return;
      const got = {};
      let next = 0;
      const worker = async () => {
        while (next < want.length) {
          const { crop, file } = want[next++];
          // one that does not come is a letter until the next visit
          try { got[crop] = { id: file.id, rev: file.rev, credit: Thumbs.creditFor(catalog, file.id), uri: await Thumbs.make(await fetchStorePhoto(file.url), 240, { trimBands: true, square: true }) }; } catch (_) { /* as above */ }
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      if (!Object.keys(got).length && !gone.length) return;
      cropKept = Object.fromEntries(Object.entries({ ...cropKept, ...got }).filter(([crop]) => !gone.includes(crop)));
      wearCrops();
      emit('photos');
      if (shared.store.backend === 'device') try { await shared.store.saveBlob('cropphotos', JSON.stringify(cropKept)); } catch (_) { /* no room: shown now, fetched again next time */ }
    }
    /** The sharp picture of what is shown for a variety or a crop (Thumbs.setSharpener). The grower's own photo is never exchanged. */
    async function sharpPhoto(id) {
      const origin = photoStoreOrigin(), own = Thumbs.get(id);
      if (!origin || isSample()) return '';
      const from = own ? thumbOrigins()[id] : null, known = !own || (!!from && from.s === Thumbs.thumbSig(own));
      if (known && from && from.k === 'own') return '';
      const catalog = await loadStoreIndex(origin);
      if (!catalog) throw new Error('The photo store was not reached');
      const variety = own && state.plan.varieties.find(v => v.id === id), kept = own ? null : (cropKept || {})[Thumbs.cropIdOf(id)];
      const storeId = kept ? kept.id : !variety ? '' : known && from && from.k === 'store' ? from.id : Thumbs.storeIdFor(variety.name, state.engine.crop(variety.cropId), catalog);
      const file = Thumbs.storeFileFor(catalog, storeId, origin, true);
      if (!file) return '';
      const blob = await fetchStorePhoto(file.url);
      // a photo kept from a backup does not say where it came from, so it gives way only to the same photograph
      if (own && !(known && from.k === 'store') && !(await Thumbs.alike(await (await fetch(own)).blob(), blob))) return '';
      return Thumbs.make(blob, 640, { trimBands: true, square: true });
    }
    Thumbs.setSharpener(sharpPhoto);
    Thumbs.setFinder(async (name, crop) => {
      const origin = photoStoreOrigin();
      if (!origin || isSample()) return '';
      const catalog = await loadStoreIndex(origin);
      if (!catalog) throw new Error('The photo store was not reached');
      const file = Thumbs.storeFileFor(catalog, Thumbs.storeIdFor(name, crop, catalog), origin);
      return file ? Thumbs.make(await fetchStorePhoto(file.url), 640, { trimBands: true, square: true }) : '';
    });
    /** Who took the crop photos this plan shows, where the license asks for the name: [{ crops, by, license, terms, page }], a photo once. */
    function photoCredits() {
      const shown = new Set([...state.plan.varieties.filter(v => liveVariety(v) && !Thumbs.get(v.id)), ...state.plan.plantings.filter(p => !p.varietyId)].map(x => x.cropId));
      const photos = new Map();
      for (const [id, k] of Object.entries(cropKept || {})) if (k && k.credit && shown.has(id)) {
        if (!photos.has(k.id)) photos.set(k.id, { ...k.credit, crops: [] });
        photos.get(k.id).crops.push(state.engine.crop(id).name);
      }
      return [...photos.values()].sort((a, b) => a.crops[0].localeCompare(b.crops[0]));
    }
    /** What the plan should have pictures of and has not: the farm photo, and varieties whose photo record has no thumbnail kept here. */
    function photoGaps() {
      const plan = state.plan, ref = plan && plan.map && plan.map.imageFile;
      const waiting = plan && !isSample() ? plan.varieties.filter(v => liveVariety(v) && v.photo && !Thumbs.get(v.id)) : [];
      return { map: !!plan && !isSample() && !state.mapImageUrl && !!(ref && (ref.sha256 || ref.name)), varieties: waiting.length, shown: waiting.filter(v => photoSource(v)).length, working: photoWork.running, left: photoWork.left, service: !!fetchService() };
    }
    /** Keep (or with no picture, drop) one variety's thumbnail. */
    function keepThumb(id, uri) {
      const started = shared.planLoads;
      if (uri) pendingOwn.add(id);
      const recordOwn = () => {
        const origins = thumbOrigins();
        if (uri) origins[id] = { k: 'own', s: Thumbs.thumbSig(uri) };
        else delete origins[id];
        thumbOrigins(origins);
        if (uri) {
          const missed = misses();
          if (missed[id]) {
            delete missed[id];
            misses(missed);
          }
        }
      };
      return queueThumbWrite(async () => {
        try {
          if (shared.planLoads !== started) return false;
          const next = { ...state.keptThumbs };
          if (uri) next[id] = uri;
          else delete next[id];
          const saved = await saveThumbs(next);
          if (shared.planLoads !== started) return false;
          if (!saved.ok) {
            if (saved.memory) {
              const merged = { ...state.keptThumbs };
              if (uri) merged[id] = uri;
              else delete merged[id];
              state.keptThumbs = merged;
              Thumbs.put(id, uri);
              recordOwn();
              shared.thumbsRev++;
              refreshRemote();
              Thumbs.index(state.plan);
              emit('plan');
              return false;
            }
            const what = uri ? 'The photo' : 'The photo change';
            if (saved.full) {
              toast(`${what} could not be saved because this browser has no room left. ${FULL_PHOTO_WAY}.`, backupAction());
            } else {
              toast(`${what} could not be kept in this browser.`);
            }
            return false;
          }
          const merged = { ...state.keptThumbs };
          if (uri) merged[id] = uri;
          else delete merged[id];
          state.keptThumbs = merged;
          Thumbs.put(id, uri);
          recordOwn();
          shared.thumbsRev++;
          refreshRemote();
          Thumbs.index(state.plan);
          emit('plan');
          mods.save.folderSoon();
          return true;
        } finally {
          pendingOwn.delete(id);
        }
      });
    }
    /** Make thumbnails from the variety photos inside a full backup's zip file. */
    async function importPhotos(parsed, where) {
      const out = {}, zip = parsed.zip, Zip = root.LRFZip;
      const list = zip ? (parsed.plan.varieties || []).filter(v => v && v.photo && v.photo.sha256 && zip.entries.get('files/' + v.photo.sha256)) : [];
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        try { out[v.id] = await Thumbs.make(new Blob([await Zip.read(zip.bytes, zip.entries.get('files/' + v.photo.sha256))], { type: v.photo.mime || 'image/jpeg' })); } catch (_) { /* one unreadable photo does not stop the rest */ }
        if ((i + 1) % 20 === 0) mods.save.showStatus({ backend: where, state: 'saving', label: `Reading photos ${i + 1}/${list.length}` });
      }
      // pictures carried over from the plan this one replaces stay, under the backup's own
      state.keptThumbs = { ...state.keptThumbs, ...out }; Thumbs.set(state.keptThumbs); refreshRemote(); Thumbs.index(state.plan); emit('plan');
      await queueThumbWrite(() => saveThumbs());
      return list.length;
    }

    // ───────────────────────── photos added to the plan that is open ─────────────────────────
    const digest = async bytes => { try { const d = await root.crypto.subtle.digest('SHA-256', bytes); return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (_) { return null; } };
    const pictureType = b => b[0] === 0xFF && b[1] === 0xD8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E ? 'image/png' : b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 ? 'image/webp' : '';
    const isThumb = uri => Thumbs.isThumb(uri);
    /** Make a picture the farm photo of the plan that is open. The plan keeps its own scale and bed positions. */
    async function setMapPhoto(bytes, mime) {
      let size;
      try {
        const bitmap = await createImageBitmap(new Blob([bytes], { type: mime }));
        size = { w: bitmap.width, h: bitmap.height };
        if (bitmap.close) bitmap.close();
      } catch (_) {
        throw new Error('is not a picture this browser can read');
      }
      const hash = await digest(bytes);
      const map = { ...(state.plan.map || {}) };
      const ref = map.imageFile;
      const drawn = map.imgW > 0 && map.imgH > 0;
      const shape = drawn && Math.abs(size.w / size.h - map.imgW / map.imgH) > 0.02 * (map.imgW / map.imgH) ? { w: size.w, h: size.h, planW: map.imgW, planH: map.imgH } : null;
      const memory = shared.store.backend === 'memory';
      let kept = false;
      let full = false;
      if (!memory) {
        try {
          kept = !!(await shared.store.saveBlob('mapimage', mods.save.toBase64(bytes)));
        } catch (error) {
          kept = false;
          full = isFull(error);
        }
        if (!kept) {
          return { kept: false, memory: false, full, same: false, known: !!(ref && ref.sha256), shape: null };
        }
      }
      if (!drawn) {
        map.imgW = size.w;
        map.imgH = size.h;
      }
      mods.save.showMapImage(bytes, mime);
      if (memory) {
        adopt({ ...state.plan, map }, state.engine);
      } else {
        adopt({ ...state.plan, map, lrfNext: { ...(state.plan.lrfNext || {}), mapImage: { mime, sha256: hash, at: new Date().toISOString() } } }, state.engine);   // when: the same photo added again is a choice too (js/sync.js)
      }
      return { kept, memory, full: false, same: !!(ref && ref.sha256 && hash && ref.sha256 === hash), known: !!(ref && ref.sha256), shape };
    }
    /** Add small photos for varieties of the open plan. One already kept here stays as it is unless `replace`. */
    function addThumbs(found, options = {}) {
      const started = shared.planLoads;
      return queueThumbWrite(async () => {
        if (shared.planLoads !== started) return { added: 0, notKept: 0, session: 0, full: false, had: 0, strange: 0 };
        const ids = new Set(state.plan.varieties.map(v => v.id));
        const fresh = {};
        let had = 0;
        let strange = 0;
        for (const [id, uri] of Object.entries(found || {})) {
          if (!isThumb(uri)) continue;
          if (!ids.has(id)) strange++;
          else if (Thumbs.get(id) && !options.replace) had++;
          else fresh[id] = uri;
        }
        const count = Object.keys(fresh).length;
        if (!count) return { added: 0, notKept: 0, session: 0, full: false, had, strange };
        const next = { ...state.keptThumbs, ...fresh };
        const saved = await saveThumbs(next);
        if (shared.planLoads !== started) return { added: 0, notKept: 0, session: 0, full: false, had, strange };
        if (!saved.ok) {
          if (saved.memory) {
            state.keptThumbs = { ...state.keptThumbs, ...fresh };
            Thumbs.putAll(fresh);
            shared.thumbsRev++;
            refreshRemote();
            Thumbs.index(state.plan);
            emit('plan');
            return { added: 0, notKept: 0, session: count, full: false, had, strange };
          }
          return { added: 0, notKept: count, session: 0, full: saved.full, had, strange };
        }
        state.keptThumbs = { ...state.keptThumbs, ...fresh };
        Thumbs.putAll(fresh);
        shared.thumbsRev++;
        refreshRemote();
        Thumbs.index(state.plan);
        emit('plan');
        return { added: count, notKept: 0, session: 0, full: false, had, strange };
      });
    }
    /** The pictures inside a complete backup .zip, matched to the open plan's varieties: by record, else by crop and name. */
    async function zipPictures(bytes) {
      const Zip = root.LRFZip, entries = Zip.directory(bytes), planEntry = entries.get('plan.json');
      if (!planEntry) throw new Error('has no plan.json inside, so its pictures cannot be matched to varieties');
      const theirs = JSON.parse(new TextDecoder().decode(await Zip.read(bytes, planEntry))), mine = state.plan.varieties.filter(liveVariety);
      const byId = new Map(mine.map(v => [v.id, v])), byName = new Map(mine.map(v => [v.cropId + '|' + SL.varietyKey(v.name), v])), thumbs = {};
      const list = (theirs.varieties || []).filter(v => v && v.photo && v.photo.sha256 && entries.get('files/' + v.photo.sha256));
      for (let i = 0; i < list.length; i++) {
        const v = list[i], here = byId.get(v.id) || byName.get(v.cropId + '|' + SL.varietyKey(v.name));
        if (here && !Thumbs.get(here.id)) { try { thumbs[here.id] = await Thumbs.make(new Blob([await Zip.read(bytes, entries.get('files/' + v.photo.sha256))], { type: v.photo.mime || 'image/jpeg' })); } catch (_) { /* one unreadable photo does not stop the rest */ } }
        if ((i + 1) % 20 === 0 && !shared.store.failing && !shared.store.held) mods.save.showStatus({ backend: shared.store.backend, state: 'saving', label: `Reading photos ${i + 1}/${list.length}` });
      }
      const ref = theirs.map && theirs.map.imageFile, mapEntry = ref && ref.sha256 ? entries.get('files/' + ref.sha256) : null;
      return { thumbs, map: mapEntry ? await Zip.read(bytes, mapEntry) : null };
    }
    /**
     * Pictures for the plan that is open, from files. A picture is the farm photo. A thumbnails file (as the plan folder keeps
     * one), a photo file made for this plan, or a complete backup .zip gives variety photos, and the farm photo when it holds
     * one and none is shown yet. The plan itself is never replaced, and a variety photo already here is never written over.
     */
    async function addPhotos(files) {
      const list = [...(files || [])].filter(Boolean);
      if (!list.length) return null;
      if (isSample()) { toast('Load your plan first. Its photos can be added after that.'); return null; }
      if (elsewhere()) { refuse(elsewhere()); return null; }
      const out = { map: null, added: 0, notKept: 0, session: 0, thumbsFull: false, had: 0, strange: 0, problems: [] };
      const tally = r => {
        out.added += r.added;
        out.notKept += r.notKept || 0;
        out.session += r.session || 0;
        if (r.full) out.thumbsFull = true;
        out.had += r.had;
        out.strange += r.strange;
      };
      const mapFrom = async (bytes, mime, force) => { if (force || !state.mapImageUrl) out.map = await setMapPhoto(bytes, mime); };
      for (const file of list) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer()), mime = pictureType(bytes);
          if (mime) { await mapFrom(bytes, mime, true); continue; }
          if (root.LRFZip.isZip(bytes)) { const found = await zipPictures(bytes); if (found.map) await mapFrom(found.map, pictureType(found.map) || 'image/jpeg', false); tally(await addThumbs(found.thumbs)); continue; }
          let data;
          try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch (_) { throw new Error('is not a picture, a photo file or a copy of a plan'); }
          if (data && Array.isArray(data.plantings)) throw new Error('is a plan, not photos. To open it, use Take a copy, Load a copy, on the farm’s page');
          if (data && data.format === 'lrf-photos-1') { if (data.map && data.map.data) { const b = mods.save.fromBase64(data.map.data); await mapFrom(b, pictureType(b) || data.map.mime || 'image/jpeg', false); } tally(await addThumbs(data.thumbs)); continue; }
          if (!data || typeof data !== 'object' || !Object.values(data).some(isThumb)) throw new Error('holds no photos');
          tally(await addThumbs(data));
        } catch (error) { out.problems.push(`${file.name} ${(error && error.message) || 'could not be read'}`); }
      }
      mods.save.refreshStatus();
      const said = [];
      let action;
      let full = false;
      if (out.map) {
        if (!out.map.kept && out.map.memory) {
          said.push('The farm photo is set for this session, but this view has nowhere to keep it');
        } else if (!out.map.kept) {
          if (out.map.full) {
            full = true;
            said.push('The farm photo could not be saved because this browser has no room left');
          } else {
            said.push('The farm photo could not be kept in this browser');
          }
        } else {
          if (out.map.shape) {
            said.push(`The farm photo is set, but it is ${out.map.shape.w} × ${out.map.shape.h} and the plan was drawn on one ${out.map.shape.planW} × ${out.map.shape.planH}: beds may not sit where they should`);
          } else {
            said.push(`The farm photo is set${out.map.known && !out.map.same ? ' (it is not the same file the plan was drawn on)' : ''}`);
          }
          if (!out.map.same) {
            said.push('Set its scale with Measure in Edit layout so beds match the photo');
            action = {
              label: 'Measure…',
              run: () => {
                if (!root.LRFMapEdit) return;
                if (root.LRFApp && state.view !== 'map') root.LRFApp.setView('map');
                root.LRFMapEdit.open();
                if (root.LRFMapEdit.tool() !== 'tape') root.LRFMapEdit.setTool('tape');
              }
            };
          }
          if (shared.store.failing) {
            if (shared.store.failing === shared.store.full) {
              full = true;
              said.push('The plan itself is not saved in this browser because it has no room left');
            } else {
              said.push('The plan itself is not saved in this browser yet');
            }
          }
        }
      }
      if (out.added) said.push(`${out.added} variety photo${out.added === 1 ? '' : 's'} added`);
      if (out.session) {
        const one = out.session === 1;
        said.push(`${out.session} variety photo${one ? '' : 's'} set for this session, but this view has nowhere to keep ${one ? 'it' : 'them'}`);
      }
      if (out.notKept) {
        const one = out.notKept === 1;
        if (out.thumbsFull) {
          full = true;
          said.push(`${out.notKept} variety photo${one ? '' : 's'} could not be saved because this browser has no room left`);
        } else {
          said.push(`${out.notKept} variety photo${one ? '' : 's'} could not be kept in this browser`);
        }
      }
      if (out.had && !out.added && !out.notKept && !out.session) said.push(`all ${out.had} variety photo${out.had === 1 ? ' was' : 's were'} here already`);
      if (out.strange) said.push(`${out.strange} belong${out.strange === 1 ? 's' : ''} to varieties that are not in this plan`);
      if (full) {
        said.push(FULL_PHOTO_WAY);
        action = backupAction();
      }
      if (!out.map && !out.added && !out.notKept && !out.session && !out.had && !out.strange && !out.problems.length) said.push('No photos were found in that');
      toast([...said, ...out.problems].join('. ') + '.', action);
      if ((out.map && out.map.kept) || out.added) mods.save.folderSoon();
      return out;
    }
    // Seed stock. A plan loaded from a full backup carries its lots and their change log. A plan saved before stock
    // could be edited here does not, so its records are fetched once from where they were set aside (the page's own
    // copy, or the stored backup records) and join the plan with the first change made to them.
    const NO_LRFNEXT = {};
    /** What the page was shipped with, else its file. A fetch that fails or answers not ok throws: that read can be tried again. */
    async function bundledStock() {
      if (root.LRF_BUNDLED && root.LRF_BUNDLED.inventory) return root.LRF_BUNDLED.inventory;
      if (!(state.bundled && state.bundled.inventory)) return null;
      const reply = await fetch(state.bundled.inventory);
      if (!reply.ok) throw new Error('The stock file could not be fetched.');
      return reply.json();
    }
    /** The stored backup records. A plan that kept none (held for the session, or never had any) has no stock: that is not a failed read. */
    async function storedStock(asked) {
      let attic = state.attic;
      if (!attic && asked.attic === 'cloud') {
        const text = await shared.store.loadBlob('attic');
        attic = text ? JSON.parse(text) : null;
      }
      return (attic && attic.rest && attic.rest.seedInventory) || null;
    }
    /** The stock where nothing has to be waited for (inlined, held in memory, or none to read): settled at once. null when a read is needed. */
    function settleStock(asked) {
      let found;
      if (asked.source === 'bundled') {
        if (root.LRF_BUNDLED && root.LRF_BUNDLED.inventory) found = root.LRF_BUNDLED.inventory;
        else if (!(state.bundled && state.bundled.inventory)) found = null;
        else return null;
      } else if (state.attic) found = (state.attic.rest && state.attic.rest.seedInventory) || null;
      else if (asked.attic !== 'cloud') found = null;
      else return null;
      state.inventoryAsked = asked;
      state.inventoryBase = found && Array.isArray(found.lots) ? found : null;
      state.inventoryRead = 'ready';
      return !!state.inventoryBase;
    }
    /** Resolves true only when stock was found. state.inventoryRead: 'loading', 'ready' (even with none) or 'failed' (a read that could succeed later). */
    function loadInventory() {
      if (state.plan.seedInventory) return Promise.resolve(false);
      const asked = state.plan.lrfNext || NO_LRFNEXT;
      if (state.inventoryAsked === asked && state.inventoryLoad && state.inventoryRead === 'loading') return state.inventoryLoad;
      if (state.inventoryAsked === asked && state.inventoryRead !== 'failed') return Promise.resolve(false);
      const known = settleStock(asked);
      if (known !== null) return Promise.resolve(known);
      state.inventoryAsked = asked;
      if (state.inventoryRead !== 'ready') state.inventoryRead = 'loading';
      let load = null;
      const stale = () => state.inventoryLoad !== load;
      load = (asked.source === 'bundled' ? bundledStock() : storedStock(asked)).then(found => {
        if (stale()) return false;
        state.inventoryBase = found && Array.isArray(found.lots) ? found : null;
        state.inventoryRead = 'ready';
        return !!state.inventoryBase;
      }, () => {
        if (stale()) return false;
        if (state.inventoryRead !== 'ready') state.inventoryRead = 'failed';
        return false;
      });
      state.inventoryLoad = load;
      return load;
    }
    /** Why stock cannot be changed now, or an empty string. A failed read is started again, so a later press works. */
    function stockBlock() {
      if (state.plan.seedInventory || state.inventoryRead === 'ready') return '';
      const failed = state.inventoryRead === 'failed';
      if (state.inventoryRead !== 'loading') loadInventory().then(found => { if (found) emit('plan'); }).catch(() => {});
      if (state.inventoryRead === 'ready') return '';
      return failed ? 'Seed stock could not be read, so nothing was changed. Trying again now.' : 'Seed stock is still loading. Try again in a moment.';
    }
    const inventoryNow = () => state.plan.seedInventory || state.inventoryBase || SL.emptyInventory();
    const stockNow = () => SL.stock(inventoryNow());
    /** Change seed stock: `change(inventory, ctx)` returns the changed copy, or null for no change. One undoable step. */
    function editStock(label, change, name) {
      const block = stockBlock();
      if (block) { toast(block); return false; }
      const ctx = { now: new Date().toISOString(), today: todayText(), uid, year: planYear(), name: name || '' };   // today: the day here, which in the evening is not the day of `now`
      let after = null;
      try { after = change(inventoryNow(), ctx); } catch (error) { toast(error.message || 'That stock change could not be made.'); return false; }
      if (!after) return false;
      return commit(label, [{ kind: 'inventory', before: state.plan.seedInventory || null, after }], { unchecked: true });
    }

    // Vendor size lists. A plan loaded from a full backup carries each variety's own list. The plan that ships with this
    // page is the compact copy and does not, so its lists ship beside it and are read when the page opens.
    async function loadPacks() {
      state.packsBase = {};
      if (!(state.plan.lrfNext && state.plan.lrfNext.source === 'bundled')) return;
      const inlined = root.LRF_BUNDLED && root.LRF_BUNDLED.packs, path = state.bundled && state.bundled.packs;
      let found = null;
      try { found = inlined || (path ? await fetch(path).then(r => (r.ok ? r.json() : null)) : null); } catch (_) { found = null; }
      if (found && typeof found === 'object') { state.packsBase = found; emit('plan'); }
    }
    // A plan first saved by an early preview holds each variety's planning figures only. Supplier, product code, page
    // address and seed counts were added to the page's copy later; where a saved record lacks them, they are filled in
    // from that copy. Nothing the grower has set is touched: only fields the saved record does not have at all.
    const REFERENCE_FIELDS = ['source', 'supplier', 'sku', 'url', 'catalogDtmText', 'catalogHarvestStage', 'seedsPerPacket', 'seedsPerOz', 'seedsPerG', 'seedsPerLb'];
    async function topUpVarieties() {
      if (!(state.plan.lrfNext && state.plan.lrfNext.source === 'bundled') || !state.plan.varieties.some(v => v && v.source === undefined)) return false;
      const started = state.plan.lrfNext;
      let compact = null;
      try { compact = (root.LRF_BUNDLED && root.LRF_BUNDLED.plan) || (state.bundled ? await fetch('data/plan.json').then(r => (r.ok ? r.json() : null)) : null); } catch (_) { compact = null; }
      if (state.plan.lrfNext !== started) return false;   // another plan was loaded meanwhile
      const shipped = new Map(((compact && compact.varieties) || []).map(v => [v.id, v]));
      let filled = 0;
      const varieties = state.plan.varieties.map(v => {
        const from = shipped.get(v.id);
        let next = v;
        if (from) for (const key of REFERENCE_FIELDS) if (v[key] === undefined && from[key] !== undefined) { if (next === v) next = { ...v }; next[key] = from[key]; }
        if (next !== v) filled++;
        return next;
      });
      if (filled) adopt({ ...state.plan, varieties });
      return filled > 0;
    }
    /** The sizes a variety's vendor sells it in, and what covers an amount of it in those sizes. */
    const packsFor = v => SL.packs(v, v && state.packsBase[v.id]);
    const coverFor = (amount, unit, v) => SL.toCover(amount, unit, v, v && state.packsBase[v.id]);

    // Sowing. A planned sowing never touches stock; recording that it happened does. The date is a fact, so the guard
    // rails do not refuse it: if a late direct sowing now runs into the next crop, the overview lists the pair to settle.
    const sowingOf = p => SL.sowing(state.engine, p);
    function sowingStep(label, work) {
      const block = stockBlock();
      if (block) { toast(block); return null; }
      const ctx = { now: new Date().toISOString(), uid, year: planYear(), name: '', today: todayText() };
      let result;
      try { result = work(ctx); } catch (error) { toast(error.message || 'That could not be recorded.'); return null; }
      result.planting = state.engine.keepTraySlots([result.planting], ctx.now)[0];
      const ops = [{ before: result.before, after: result.planting }];
      if (result.inventory) ops.push({ kind: 'inventory', before: state.plan.seedInventory || null, after: result.inventory });
      const was = state.engine;
      if (!commit(label, ops, { unchecked: true })) return null;
      result.overlaps = mods.assume.impact(was, state.engine).overlaps;
      return result;
    }
    /** Record that a planting was sown (or planted): input { date, quantity?, note? }. One undoable step. */
    function recordSowing(id, input) {
      const p = state.engine.planting(id), s = p && sowingOf(p);
      if (!s) return null;
      const first = nothingRecorded(), before = state.plan;
      const done = sowingStep(`${cropLabel(p)}: sown ${day(E.s2d(input.date))}`, ctx => ({ before: p, ...Week.record(state.engine, inventoryNow(), p, s.kind, input, ctx) }));
      if (done && first) {
        const year = +(before.settings && before.settings.year) || planYear();
        if (mods.save.willKeepRecord(before, year)) done.planOfRecord = true;
        keepPlanOfRecord(before);
      }
      return done;
    }
    /** Take a recorded sowing back: the date is cleared and the seed goes back onto its lots. One undoable step. */
    function takeBackSowing(id) {
      const p = state.engine.planting(id), s = p && sowingOf(p);
      return s ? sowingStep(`${cropLabel(p)}: sowing taken back`, ctx => ({ before: p, ...Week.takeBack(state.engine, inventoryNow(), p, s.kind, ctx) })) : null;
    }
    /** Put right which variety a recorded sowing was sown from: the one the planting has now. One undoable step. */
    function correctSowing(id) {
      const p = state.engine.planting(id);
      return p ? sowingStep(`${cropLabel(p)}: sowing corrected`, ctx => ({ before: p, ...SL.correctSowing(state.engine, inventoryNow(), p, ctx) })) : null;
    }
    /** What correctSowing would do, with nothing saved: { ...its result, stock: the seed on hand after it }, or { why }. */
    function previewCorrection(id) {
      const p = state.engine.planting(id), why = stockBlock();
      if (!p || why) return { why };
      const ctx = { now: new Date().toISOString(), uid, year: planYear(), name: '', today: todayText() };
      try { const done = SL.correctSowing(state.engine, inventoryNow(), p, ctx); return { ...done, stock: SL.stock(done.inventory || inventoryNow()) }; } catch (error) { return { why: error.message }; }
    }
    /** More seed sown for a planting already sown, or one such taken back: input { date, quantity }. One undoable step each. */
    function sowAgain(id, input) {
      const p = state.engine.planting(id);
      return p ? sowingStep(`${cropLabel(p)}: more sown ${day(E.s2d(input.date))}`, ctx => ({ before: p, ...SL.sowAgain(state.engine, inventoryNow(), p, input, ctx) })) : null;
    }
    function takeBackAgain(id, batchId) {
      const p = state.engine.planting(id);
      return p ? sowingStep(`${cropLabel(p)}: more sown, taken back`, ctx => ({ before: p, ...SL.takeBackAgain(state.engine, inventoryNow(), p, batchId, ctx) })) : null;
    }
    /** Several jobs as one undoable step (js/recording.js): what it writes, with the seed they draw between them. */
    const Recording = root.LRFRecording;
    function workOps(items, work, stays, engine = state.engine) {
      const ctx = { now: new Date().toISOString(), uid, year: planYear(), name: '', today: todayText() };
      const { ops, done, failed, waiting, inventory } = Recording.jobs(engine, inventoryNow(), items, work, { ctx, label: cropLabel, stays });
      if (inventory) ops.push({ kind: 'inventory', before: state.plan.seedInventory || null, after: inventory });
      return { ops, done, failed, waiting };
    }
    function sowingSteps(label, items, work, stays) {
      const block = (items || []).some(item => { const p = state.engine.planting(item.id); return !!p && !!sowingOf(p); }) ? stockBlock() : '';
      if (block) { toast(block); return null; }
      const { ops, done, failed, waiting } = workOps(items, work, stays);
      if (!ops.length) { toast(failed.length ? failed[0].why : 'Nothing to record.'); return null; }
      const was = state.engine;
      if (!commit(label(done.length, waiting), ops, { unchecked: true })) return null;
      const total = key => Math.round(done.reduce((n, r) => n + (Array.isArray(r[key]) ? r[key].reduce((m, u) => m + u.quantity, 0) : Number(r[key]) || 0), 0) * 1e6) / 1e6;
      const overlaps = mods.assume.overlapsBetween ? mods.assume.overlapsBetween(was, state.engine) : mods.assume.impact(was, state.engine).overlaps;
      const seedSummary = SL.seedUseSummary(done);
      return { done, failed, waiting, overlaps, used: total('used'), untracked: total('untracked'), returned: total('returned'), lost: total('lost'), seedSummary,
        moved: done.filter(r => r.moved).map(r => ({ id: r.id, ...r.moved })), held: done.filter(r => r.held).length, restored: done.filter(r => r.restored).length };
    }
    /** Record several sowings on one date: items [{ id, quantity? }]. Quantities left out are the plan's own. */
    const recordSowings = (items, input) => recordWork((items || []).map(item => { const p = state.engine.planting(item.id), s = p && sowingOf(p); return s ? { ...item, kind: s.kind } : null; }).filter(Boolean), input);

    // The week's work. Sowing, potting up, hardening off, planting out and moving out are each ticked on the day they were
    // really done. A recorded day is a fact: it is never refused. A transplant sown or hardened off late goes out as many
    // days later, in the same step, unless `follow` is false; early work moves nothing after it.
    const Week = root.LRFWeek;
    const nothingRecorded = () => !state.plan.plantings.some(p => (p.done && typeof p.done === 'object' && Object.keys(p.done).length) || E.partsSown(p).length);
    /** The plan as it stood before the first work of its year was recorded, kept by name so plan and season can be compared later. */
    function keepPlanOfRecord(plan) {
      const year = +(plan.settings && plan.settings.year) || planYear();
      return mods.save.snapshot(`Plan of record ${year} (before the first work was recorded)`, { plan, why: 'record:' + year, supersede: true });
    }
    // What the crew recorded on their own phones (js/crewtake.js). It is their work, not a step of the grower's, so Undo is not offered it:
    // a job is taken back where it stands, as one recorded on another device is.
    const CrewTake = root.LRFCrewTake;
    const LATE_KEY = 'lrf-next:crew-photos', LATE_AGAIN = 10 * 60000;   // a photo weighs far more than a job, so one that could not be kept is not asked for at every look
    const latePhoto = value => {
      try {
        if (value === undefined) return JSON.parse(root.localStorage.getItem(LATE_KEY) || 'null');
        if (value === null) root.localStorage.removeItem(LATE_KEY);
        else root.localStorage.setItem(LATE_KEY, String(value));
      } catch (_) { /* storage unavailable */ }
      return null;
    };
    let lateAt = 0;
    /** The number the service's list is asked for from: lower than the plan's own while a photo of the crew's is still to be kept here. */
    function crewSince() {
      const from = CrewTake.since(state.plan), late = latePhoto();
      return Number.isInteger(late) && Date.now() - lateAt > LATE_AGAIN ? Math.min(from, late - 1) : from;
    }
    async function keepCrewPhotos(records, from) {
      const was = latePhoto();
      for (const r of records) {
        const x = r.kind === 'walk' && r.data && r.data.photo ? root.LRFCrewWalk.photo(r.data) : null;
        if (x && !Thumbs.get(x.id)) await keepThumb(x.id, x.uri);
      }
      const late = root.LRFCrewWalk.unkept(records, { book: (state.plan.lrfNext || {}).waterFeed, has: id => !!Thumbs.get(id), now: Date.now() });
      const left = [late, Number.isInteger(was) && was <= from ? was : null].filter(Number.isInteger);   // one that was not among these is still to come
      lateAt = Date.now();
      latePhoto(left.length ? Math.min(...left) : null);
    }
    /** Put the crew's records in the plan. `seq`: the number the service's list has come to, `from`: the one it was asked for from. True when the plan changed. */
    function takeCrew(records, seq, from) {
      const before = state.plan;
      const got = CrewTake.take(before, records, {
        engine: state.engine,
        make: plan => E.create(plan, Lib),
        today: todayText(),
        year: planYear(),
        stock: stockBlock() ? null : inventoryNow(),
        say: { crop: p => cropLabel(p), bed: b => bedLabel(b), day },
        asks: true,
        seq
      });
      if (got.plan === before) {
        keepCrewPhotos(records, from);
        return false;
      }
      state.redo.length = 0;
      adopt(got.plan);
      if (got.before) keepPlanOfRecord(got.before);
      keepCrewPhotos(records, from);
      return true;
    }
    /** What the crew sent that waits for the grower's answer, oldest first. */
    const crewOpen = () => CrewTake.open(state.plan, state.engine);
    /** One of those answered: it leaves the list, as one undoable step. */
    function answerCrew(id, label) {
      if (!crewOpen().some(x => x.id === id)) return false;
      return commit(label, [{ kind: 'own', key: 'crew', before: state.plan.lrfNext.crew, after: CrewTake.answered(state.plan, id) }], { page: true });
    }
    /** The name the crew knows the grower by, on their own phones. */
    function setCrewOwner(owner) {
      const { crew } = state.plan.lrfNext || {};
      if (!owner || (crew && crew.owner === owner)) return false;
      // undone, an empty record stays: a join with another device never takes away a key that both once held, so the name would come back
      return commit('Your name for the crew', [{ kind: 'own', key: 'crew', before: crew || {}, after: { ...crew, owner } }], { page: true });
    }
    const jobWork = (input, engine = state.engine) => Recording.jobWork(engine, input), jobStays = input => Recording.jobStays(state.engine, input);
    const seedJob = item => { const p = state.engine.planting(item.id), s = p && sowingOf(p); return !!s && s.kind === item.kind && (s.unit === 'seeds' || s.unit === 'g'); };
    /** Record jobs on one date, as one undoable step: items [{ id, kind, quantity? }], input { date, follow?, note?, together? }. */
    function recordWork(items, input) {
      items = items || [];
      // the step is named for what it records: jobs left open (waiting) are not among them
      const word = (n, waiting) => {
        const open = new Set(waiting.map(w => `${w.id}|${w.kind}`)), recorded = items.filter(i => !open.has(`${i.id}|${i.kind}`));
        return `${n} ${recorded.length > 0 && recorded.every(seedJob) ? 'sowing' : 'task'}${n === 1 ? '' : 's'}`;
      };
      const first = nothingRecorded(), before = state.plan;
      const done = sowingSteps((n, waiting) => `${word(n, waiting)} recorded ${day(E.s2d(input.date))}`, items, jobWork(input), jobStays(input));
      if (done && first) {
        const year = +(before.settings && before.settings.year) || planYear();
        if (mods.save.willKeepRecord(before, year)) done.planOfRecord = true;
        keepPlanOfRecord(before);
      }
      return done;
    }
    /**
     * What recording those jobs on that day would do, with nothing recorded: how many plantings it pushes and by how much,
     * how many it would push out of the plan's year (those stay), and how many new pairs it books into the same ground.
     */
    function previewWork(items, input, options = {}) {
      // Which rows of which tray a sowing takes moves no date and no bed, and working it out reads the whole plan again for every
      // sowing: a look ahead leaves it out, so that a page with many late sowings still opens at once.
      const seeing = Object.create(state.engine, { traySlotFor: { value: null }, keepTraySlots: { value: made => made } });
      const { ops, done, failed, waiting } = workOps(items, jobWork(input, seeing), jobStays(input), seeing);
      const moved = done.filter(r => r.moved).map(r => ({ id: r.id, ...r.moved })), held = done.filter(r => r.held).length, out = { n: done.length, moved, held, overlaps: 0, failed, waiting };
      // the plan as the record would leave it, worked out once for what is asked of it below
      let after = null;
      const worked = () => after || (after = E.create(withOps(state.plan, ops, 'do'), Lib));
      // asked for: whose first harvest the record moves (a planting put in its bed early or late is picked from that day)
      if (options.firsts) {
        out.firsts = [];
        // a planting with two of its jobs in the step is one first harvest (with nothing done, nothing is worked out)
        for (const id of new Set(done.map(r => r.id))) { const a = state.engine.calc(state.engine.planting(id)), b = worked().calc(worked().planting(id));
          if (!a || !b || !E.validDate(a.first) || !E.validDate(b.first)) continue;
          // a day the record leaves nothing to pick (the frost comes first) is said as that, never as a first harvest (#176)
          const none = !(b.harvestDays > 0), lost = none && a.harvestDays > 0;
          if (+a.first !== +b.first || lost) out.firsts.push({ id, from: E.d2s(a.first), to: E.d2s(b.first), ...(none ? { none: true, frost: b.frostCut ? E.d2s(b.frostCut.day) : null, last: E.d2s(b.last) } : {}) });
        }
      }
      // the ground is looked at only when something is pushed: a day recorded for planting is a fact, and its overlaps are said when it is recorded
      if (!ops.length || !moved.length || options.impact === false) return out;
      const pairs = eng => { const set = new Set(); for (const p of eng.plan.plantings) { const r = eng.calc(p); if (r) for (const o of eng.conflicts(p, r)) if (!o.rest) set.add([p.id, o.p.id].sort().join('|')); } return set; };
      const was = pairs(state.engine);
      out.overlaps = [...pairs(worked())].filter(k => !was.has(k)).length;
      return out;
    }
    /** Take recorded jobs back, as one step: items [{ id, kind }]. */
    const takeBackWork = items => sowingSteps(n => `${n} task${n === 1 ? '' : 's'} taken back`, items || [], (p, item, inventory, ctx) => Week.takeBack(state.engine, inventory, p, item.kind, ctx));
    /** Put right how many plants went in. One undoable step; null where nothing changed. */
    function recountPlants(id, plants) {
      const p = state.engine.planting(id), ctx = { now: new Date().toISOString(), today: todayText() };
      let made;
      try { made = Week.recount(state.engine, p, plants, ctx); } catch (error) { toast(error.message); return null; }
      if (made.was === made.now) return null;
      return commit(`${cropLabel(p)}: plants set out counted again`, [{ before: p, after: made.planting }], { unchecked: true }) ? made : null;
    }
    /** The step a delay of jobs to a day would be: items [{ id, kind }]. { ops, moved, failed, why } with no ops where nothing would move. */
    function delayStep(items, date) {
      const ops = [], moved = [], failed = [];
      let order = null;
      for (const id of new Set((items || []).map(i => i.id))) {
        const p = state.engine.planting(id);
        if (!p) continue;
        try { const r = Week.delayAll(state.engine, p, items.filter(i => i.id === id).map(i => i.kind), date); if (r.done.length) { ops.push({ before: p, after: r.planting }); moved.push(...r.done.map(x => ({ id, days: x.days, from: x.from, to: x.to, moves: x.moves }))); } }
        catch (error) { failed.push({ id: p.id, label: cropLabel(p), why: error.message || 'It could not be moved.' }); order = order || (error.order ? error.message : null); }
      }
      // potting up out of order with what follows it: none of the row moves, and the earliest day it has to fit is the one said
      const past = Week.pastPotUp(state.engine, items, date);
      if (past) order = Week.pastText(past);
      if (order) ops.length = 0;
      const why = ops.length ? '' : order || (failed.length ? `${failed[0].label}: ${failed[0].why}` : 'that is the day it is planned for already');
      return { ops, moved, failed, why };
    }
    /** The same step with the crops after it moved out of its way, or with no ops and the crop that cannot move: `no` is { kind, id, why }. */
    function follow(step, options) {
      if (!options.follow || !step.ops.length) return step;
      const room = Week.makeRoom(state.engine, step.ops, plan => E.create(plan, Lib, { sowing: false }));
      if (!room.no) return { ...step, ops: room.edits, moves: room.moves };
      const { id, kind, why } = room.no, name = id ? cropLabel(state.engine.planting(id)) : '';
      const said = { rest: 'The bed rests then.', planted: `${name} is in that ground and cannot move.`, before: `${name} still has that ground.`, year: `${name} would have to move too. ${why}` };
      return { ...step, ops: [], no: room.no, why: said[kind] };
    }
    /**
     * What delaying those jobs to that day would meet, asked and not done: the save's own step and its own checks (app.js judge).
     * { ok: true, engine, failed } with the plan as it would stand, or { ok: false, why, no?, engine? } as the save would refuse.
     * With options.follow the crops after them move as far as they must (Week.makeRoom), and `moves` says which: [{ id, days, from, to }].
     */
    function delayCheck(items, date, options = {}) {
      const step = follow(delayStep(items, date), options);
      if (!step.ops.length) return { ok: false, why: step.why, no: step.no };
      const got = judge(step.ops, { ask: true });
      return got.refused ? { ok: false, why: got.refused, no: got.no, engine: got.engine } : { ok: true, engine: got.engine, failed: step.failed, moves: step.moves || [] };
    }
    /**
     * Put jobs off to a day on purpose, as one step: items [{ id, kind }]. A change to the plan, so the guard rails have
     * their say. Returns { moved: [{ id, days, from, to, moves }], failed, overlaps }. With options.quiet a delay that is turned
     * down is not said in a message: it returns { refused: why, failed, moved: [] }, for the page to say where it was asked.
     * With options.follow the crops after them move out of the way in the same step, so one Undo takes it all back; `moves` says which.
     */
    function delayWork(items, date, options = {}) {
      const { ops, moved, failed, why, moves = [] } = follow(delayStep(items, date), options);
      if (!ops.length) { if (options.quiet) return { refused: why, failed, moved: [] }; toast(failed.length ? `Nothing moved: ${why}` : 'That is the day it is planned for already.'); return null; }
      const was = state.engine;
      shared.quietRefusal = null;
      if (!commit(`${moved.length} task${moved.length === 1 ? '' : 's'} put off to ${day(E.s2d(date))}`, ops, { quiet: !!options.quiet })) return options.quiet && shared.quietRefusal ? { refused: shared.quietRefusal, failed, moved: [] } : null;
      const overlaps = mods.assume.overlapsBetween ? mods.assume.overlapsBetween(was, state.engine) : mods.assume.impact(was, state.engine).overlaps;
      return { moved, failed, overlaps, moves };
    }
    /** Skip jobs, or with no day put them back on the list, as one step: items [{ id, kind }]. The plan itself does not change. */
    function skipWork(items, on) {
      const ops = [];
      try {
        for (const item of items || []) { const p = state.engine.planting(item.id); if (p && Week.skipOf(p, item.kind) !== (on || null)) ops.push({ before: p, after: Week.skip(p, item.kind, on || null) }); }
      } catch (error) { toast(error.message); return null; }
      if (!ops.length) return null;
      return commit(on ? `${ops.length} task${ops.length === 1 ? '' : 's'} skipped` : `${ops.length} task${ops.length === 1 ? '' : 's'} back on the list`, ops, { unchecked: true }) ? { n: ops.length } : null;
    }
    /** A note kept for jobs that are not done yet: items [{ id, kind }]. `share`: the note as it stands put on the crew's sheets and phones, or taken off them. */
    function noteWork(items, text, share) {
      if (share !== undefined) return shareNote(items, text, share);
      const note = String(text || '').trim().slice(0, 400), ops = [];
      for (const item of items || []) { const p = state.engine.planting(item.id); if (p && Week.noteOf(p, item.kind) !== note) ops.push({ before: p, after: Week.withNote(p, item.kind, note) }); }
      if (!ops.length) return null;
      return commit(note ? 'A note on a task' : 'A task’s note cleared', ops, { unchecked: true }) ? { n: ops.length } : null;
    }
    /** Another note among those jobs is not the one that was read, so it is never shared with it; taken off, all of them are. */
    function shareNote(items, text, on) {
      const ops = [];
      for (const item of items || []) {
        const p = state.engine.planting(item.id), after = p && (!on || (text && Week.noteOf(p, item.kind) === text)) ? Week.share(p, item.kind, on) : p;
        if (p && JSON.stringify(after.tasks) !== JSON.stringify(p.tasks)) ops.push({ before: p, after });
      }
      if (!ops.length) return null;
      return commit(on ? 'A note shared with the crew' : 'A note kept from the crew', ops, { unchecked: true }) ? { n: ops.length } : null;
    }
    // ── a planting that failed: its bed is free from that day, nothing more is picked, and it stays on record (js/engine.js failedOn) ──
    /** The days a planting can be marked failed on: from the day it was started (its sowing, or its day in the ground) to today. Null when it has not started. */
    function failedRange(p) {
      const r = p && state.engine.calc(p);
      if (!r || p.established === true) return null;
      // to today, or to the last day it held its ground where that came first: a failure after its bed was free frees nothing
      // from the day it was started, and never before the last work recorded on it: a recorded day is a fact, and it failed after it
      const parts = E.partsSown(p).map(x => x.date), days = Object.keys(p.done && typeof p.done === 'object' ? p.done : {}).map(k => SL.doneDate(p, k)).concat(parts).filter(Boolean).sort();
      const recorded = [...parts, SL.doneDate(p, 'sow'), SL.doneDate(p, 'field')].filter(Boolean).sort()[0] || null, planned = E.d2s(r.start), first = recorded && recorded < planned ? recorded : planned;
      const lo = days.length && days[days.length - 1] > first ? days[days.length - 1] : first;
      const held = state.engine.occupancyThrough(p, r), today = todayText(), hi = held !== Infinity && E.d2s(held) < today ? E.d2s(held) : today;
      // a pick is a fact too (#768): it failed that day or later, even where the forecast had freed its bed
      const pick = Week.lastPick(state.plan, p.id);
      if (pick && pick.date <= today && pick.date >= lo) return { lo: pick.date, hi: pick.date > hi ? pick.date : hi, pick };
      return lo <= hi ? { lo, hi } : null;
    }
    const pickSaid = x => `It was picked on ${day(E.s2d(x.date))} (${x.marketable} marketable, ${x.culls} culls, ${x.unit}).`;
    const failedTo = (p, date) => Week.fail(p, date, new Date().toISOString());
    /** Why a day cannot be the day a planting failed, in words; null when it can. */
    function failedRefusal(p, date) {
      const range = failedRange(p);
      if (!range) return 'It has not been started yet, so it cannot have failed. Remove it instead, or move it.';
      if (!SL.realDay(date)) return 'Choose a real calendar date.';
      if (date > range.hi) return range.hi < todayText() ? `Its bed was free after ${day(E.s2d(range.hi))}: choose that day or an earlier one.` : 'A failure is marked on the day it happened: today or an earlier day.';
      if (range.pick && date < range.lo) return `${pickSaid(range.pick)} Choose that day or later. If that entry is wrong, take it back first (Record harvest, on that day).`;
      if (date < range.lo) return `That is before ${SL.doneDate(p, 'sow') === range.lo || E.d2s(state.engine.calc(p).start) === range.lo ? 'it was started' : 'the last work recorded on it'} (${day(E.s2d(range.lo))}).`;
      return null;
    }
    const roundQty = n => Math.round(n * 1e6) / 1e6;
    const shortCropName = name => String(name || '').replace(/^micro\s*[·-]?\s*/i, '').trim() || String(name || '');
    const posQty = v => {
      if (v === null || v === undefined || v === '' || typeof v === 'boolean') return 0;
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? n : 0;
    };
    const INACTIVE_DEMAND_STATUS = new Set(['declined', 'withdrawn', 'cancelled', 'canceled', 'skipped', 'rejected']);
    const APPROVED_DEMAND_STATUS = new Set(['approved', 'allocated', 'planned', 'committed']);
    const APPROVED_DEMAND_KIND = new Set(['allocation', 'approval', 'approved']);
    function buyerSlotKey(entry, customers) {
      const rawId = entry && (entry.buyerId || entry.customerId) ? String(entry.buyerId || entry.customerId) : '';
      const name = entry && (entry.buyer || entry.buyerName), account = root.LRFForecast.accountOf(customers, rawId, name);
      if (account && account.id) return 'id:' + account.id;
      if (rawId && !rawId.startsWith('name/')) return 'id:' + rawId;
      return 'name:' + (root.LRFForecast.buyerKey(name) || rawId.replace(/^name\//, ''));
    }
    function commitmentRecords(plan) {
      const own = plan && plan.lrfNext;
      if (!own || typeof own !== 'object') return [];
      const out = [];
      for (const x of Array.isArray(own.buyerDemand) ? own.buyerDemand : []) {
        if (x && typeof x === 'object') out.push({ entry: x, fromAlloc: false });
      }
      for (const key of ['buyerAllocations', 'allocations']) {
        for (const x of Array.isArray(own[key]) ? own[key] : []) {
          if (x && typeof x === 'object') out.push({ entry: x, fromAlloc: true });
        }
      }
      return out;
    }
    function seenFor(plan, eng) {
      const v = mods.assume.shows(eng);
      if (v.all) return eng;
      if (eng === state.engine) return mods.assume.seenEngine();
      return E.create(root.LRFFeatures.seenPlan(plan, v), Lib);
    }
    function weeklyCommercialAvail(eng, productKey, unit, start, end, cache) {
      const F = root.LRFForecast;
      let total = 0;
      for (let year = start.getFullYear(); year <= end.getFullYear(); year++) {
        let model = cache.get(year);
        if (!model) {
          model = F.kept(eng, { year, use: 'commercial' });
          cache.set(year, model);
        }
        const stock = model.rows.find(row => row.key === productKey);
        if (!stock) continue;
        total += F.sum(stock.days, model.index(start), model.index(end));
      }
      return F.sendShown(total, unit);
    }
    function commercialHarvested(plan, eng, cropId, unit, thing, startStr, endStr) {
      const F = root.LRFForecast;
      const entries = plan && plan.lrfNext && Array.isArray(plan.lrfNext.harvestEntries) ? plan.lrfNext.harvestEntries : [];
      let total = 0;
      for (const entry of entries) {
        if (!entry || entry.cropId !== cropId || entry.unit !== unit) continue;
        if ((entry.thing || '') !== (thing || '')) continue;
        if (typeof entry.date !== 'string' || entry.date < startStr || entry.date > endStr) continue;
        if (F.pickUse(eng, entry) !== 'commercial') continue;
        total += posQty(entry.marketable);
      }
      return roundQty(total);
    }
    /** Weekly buyer commitments newly short or made shorter by losing planting `p` between two engines. Pure read. */
    function buyerRisksBetween(beforePlan, beforeEngine, afterPlan, afterEngine, p) {
      const F = root.LRFForecast;
      if (!F || !p) return [];
      if (F.useOf(beforeEngine, p).personal || !mods.assume.feature('restaurants')) return [];
      const records = commitmentRecords(beforePlan);
      if (!records.length) return [];
      const beforeSeen = seenFor(beforePlan, beforeEngine);
      const bp = beforeSeen.planting(p.id);
      const br = bp && beforeSeen.calc(bp);
      if (!br || br.b.active === false || br.g.active === false) return [];
      const y0 = beforeSeen.yieldOf(bp, br);
      if (!y0) return [];
      const parts = (beforeSeen.soldOf && beforeSeen.soldOf(bp, br, y0)) || [y0];
      const products = new Map();
      const ownGroups = (beforePlan.lrfNext && beforePlan.lrfNext.groups) || null;
      const crop = beforeSeen.crop(p.cropId) || br.c;
      for (const part of parts) {
        const key = p.cropId + '|' + part.unit + (part.thing ? '|' + part.thing : '');
        const name = shortCropName(crop.name || br.c.name || 'Crop') + (part.thing ? ' · ' + part.name : '');
        const group = F.groupOf(crop, part.thing ? beforeSeen.unitOf(crop) : part.unit, ownGroups);
        products.set(key, { key, cropId: p.cropId, name, unit: part.unit, thing: part.thing || '', group });
      }
      const customers = Array.isArray(beforePlan.customers) ? beforePlan.customers : [];
      const slots = new Map();
      for (const { entry, fromAlloc } of records) {
        const prodKey = entry.product || (entry.cropId && entry.unit ? entry.cropId + '|' + entry.unit + (entry.thing ? '|' + entry.thing : '') : '');
        const prod = products.get(prodKey);
        if (!prod) continue;
        const weekKey = entry.week;
        if (!SL.realDay(weekKey)) continue;
        const status = String(entry.status || '').trim().toLowerCase();
        if (INACTIVE_DEMAND_STATUS.has(status)) continue;
        const explicitApproved = posQty(entry.approvedAmount) || posQty(entry.allocatedAmount) || posQty(entry.allocation) || posQty(entry.approved) || posQty(entry.allocated);
        const explicitRequested = posQty(entry.requestedAmount) || posQty(entry.requested);
        const amt = posQty(entry.amount);
        const kind = String(entry.kind || '').trim().toLowerCase();
        const isApproved = fromAlloc || entry.approved === true || entry.allocated === true || APPROVED_DEMAND_STATUS.has(status) || APPROVED_DEMAND_KIND.has(kind);
        let appAdd = 0;
        let reqAdd = 0;
        if (explicitApproved > 0) {
          appAdd = explicitApproved;
          reqAdd = Math.max(explicitRequested, amt);
        } else if (isApproved) {
          appAdd = amt;
          reqAdd = explicitRequested;
        } else {
          reqAdd = Math.max(explicitRequested, amt);
        }
        if (!(appAdd > 0) && !(reqAdd > 0)) continue;
        const slotId = prodKey + '\0' + weekKey;
        let bucket = slots.get(slotId);
        if (!bucket) {
          bucket = { prod, week: weekKey, buyers: new Map() };
          slots.set(slotId, bucket);
        }
        const bKey = buyerSlotKey(entry, customers);
        let buyerRec = bucket.buyers.get(bKey);
        if (!buyerRec) {
          buyerRec = { demandApproved: 0, allocApproved: 0, requested: 0 };
          bucket.buyers.set(bKey, buyerRec);
        }
        if (fromAlloc) {
          buyerRec.allocApproved = roundQty(buyerRec.allocApproved + appAdd);
        } else {
          buyerRec.demandApproved = roundQty(buyerRec.demandApproved + appAdd);
        }
        buyerRec.requested = roundQty(buyerRec.requested + reqAdd);
      }
      if (!slots.size) return [];
      const afterSeen = seenFor(afterPlan, afterEngine);
      const beforeCache = new Map();
      const afterCache = new Map();
      const risks = [];
      for (const bucket of slots.values()) {
        let approved = 0;
        let requested = 0;
        let total = 0;
        for (const buyerRec of bucket.buyers.values()) {
          const bApp = Math.max(buyerRec.demandApproved, buyerRec.allocApproved);
          const bExtraReq = Math.max(0, roundQty(buyerRec.requested - bApp));
          approved = roundQty(approved + bApp);
          requested = roundQty(requested + bExtraReq);
          total = roundQty(total + Math.max(buyerRec.requested, bApp));
        }
        if (!(total > 1e-9)) continue;
        const start = E.s2d(bucket.week);
        const end = E.addDays(start, 6);
        const beforeAvail = weeklyCommercialAvail(beforeSeen, bucket.prod.key, bucket.prod.unit, start, end, beforeCache);
        const afterAvail = weeklyCommercialAvail(afterSeen, bucket.prod.key, bucket.prod.unit, start, end, afterCache);
        if (!(afterAvail < beforeAvail - 1e-9)) continue;
        const beforeGap = Math.max(0, roundQty(total - beforeAvail));
        const afterGap = Math.max(0, roundQty(total - afterAvail));
        if (!(afterGap > 1e-9 && afterGap > beforeGap + 1e-9)) continue;
        const beforeApprovedGap = Math.max(0, roundQty(approved - beforeAvail));
        const afterApprovedGap = Math.max(0, roundQty(approved - afterAvail));
        const endStr = E.d2s(end);
        const harvested = commercialHarvested(beforePlan, beforeEngine, bucket.prod.cropId, bucket.prod.unit, bucket.prod.thing, bucket.week, endStr);
        risks.push({
          product: bucket.prod.key,
          cropId: bucket.prod.cropId,
          name: bucket.prod.name,
          unit: bucket.prod.unit,
          thing: bucket.prod.thing,
          group: bucket.prod.group,
          week: bucket.week,
          end: endStr,
          total,
          approved,
          requested,
          beforeForecast: beforeAvail,
          forecast: afterAvail,
          beforeGap,
          gap: afterGap,
          approvedGap: afterApprovedGap,
          approvedLostCoverage: afterApprovedGap > 1e-9 && afterApprovedGap > beforeApprovedGap + 1e-9,
          harvested
        });
      }
      risks.sort((a, b) => a.week.localeCompare(b.week) || a.name.localeCompare(b.name));
      return risks;
    }
    let lastFailPreview = null;
    /**
     * What marking a planting failed on a day would do, with nothing changed: the day its bed is free (and the day it was free
     * before), what comes off the forecast (its amount and the season's worth), the tasks that leave the list, and any buyer
     * commitments that become newly short or shorter.
     */
    function previewFailed(id, date) {
      const p = state.engine.planting(id), why = p ? failedRefusal(p, date) : 'That planting is not in the plan.';
      if (why) return { why };
      const seen = mods.assume.seenEngine();
      if (lastFailPreview && lastFailPreview.plan === state.plan && lastFailPreview.seen === seen && lastFailPreview.id === id && lastFailPreview.date === date) {
        return lastFailPreview.result;
      }
      const r = state.engine.calc(p), after = failedTo(p, date);
      const afterPlan = withOps(state.plan, [{ before: p, after }], 'do');
      const engine = E.create(afterPlan, Lib), q = engine.planting(id), a = engine.calc(q);
      const was = state.engine.occupancyThrough(p, r), y0 = state.engine.yieldOf(p, r), y1 = engine.yieldOf(q, a), worth = mods.assume.impact(state.engine, engine).worth;
      const buyerRisks = buyerRisksBetween(state.plan, state.engine, afterPlan, engine, p);
      const result = {
        date,
        freeFrom: date,
        wasFree: was === Infinity ? null : E.d2s(E.addDays(was, 1)),
        unit: y0 ? y0.unit : null,
        units: y0 && y1 ? Math.max(0, y0.units - y1.units) : 0,
        worth: Math.max(0, worth[0] - worth[1]),
        tasks: Week.steps(state.engine, p).filter(st => !st.done && !st.skipped).length,
        lastPick: a.harvestDays > 0 ? E.d2s(a.last) : null,
        buyerRisks
      };
      lastFailPreview = { plan: state.plan, seen, id, date, result };
      return result;
    }
    /** Current buyer-commitment gaps created or worsened by an already-failed planting. Pure read. */
    function failedBuyerRisks(id) {
      const p = state.engine.planting(id);
      if (!p || !p.failed || !p.failed.on) return [];
      if (!commitmentRecords(state.plan).length) return [];
      const beforePlan = withOps(state.plan, [{ before: p, after: Week.fail(p, null) }], 'do');
      const beforeEngine = E.create(beforePlan, Lib);
      const bp = beforeEngine.planting(id);
      return buyerRisksBetween(beforePlan, beforeEngine, state.plan, state.engine, bp);
    }
    /** Mark a planting failed on a day, or with no day take the mark off: one step, with Undo. Taking it off puts it back in its bed, and says what that overlaps. */
    function markFailed(id, date) {
      const p = state.engine.planting(id);
      if (!p) return null;
      const was = state.engine;
      if (date == null) {
        if (!p.failed) return null;
        const after = Week.fail(p, null);
        return commit(`${cropLabel(p)}: no longer marked failed`, [{ before: p, after }], { unchecked: true }) ? { overlaps: mods.assume.impact(was, state.engine).overlaps } : null;
      }
      const why = failedRefusal(p, date);
      if (why) { toast(why); return null; }
      const shown = previewFailed(id, date);
      return commit(`${cropLabel(p)}: marked failed ${day(E.s2d(date))}`, [{ before: p, after: failedTo(p, date) }], { unchecked: true }) ? shown : null;
    }

    /**
     * What came of a planting marked failed: `plant`, the crop that goes in its bed, and the kitchens to tell, `who`, each with the day it
     * was told or without one, and the `words` to them. Where marking it was the step before, both become one step, so one Undo takes back
     * the failure with all that came of it. True where the plan holds it, also when there was nothing to add.
     */
    function finishFailed(id, { plant = null, who = [], words = '' } = {}) {
      const p = state.engine.planting(id), Tell = root.LRFTellKitchens;
      if (!p || !p.failed) { toast('That planting is no longer marked failed.'); return false; }
      const kept = Tell.keep(p, who, words), ops = [...(kept === p ? [] : [{ before: p, after: kept }]), ...(plant ? [{ before: null, after: plant }] : [])];
      if (!ops.length) return true;
      const marked = state.undo[state.undo.length - 1], own = !!marked && marked.ops.some(op => !op.kind && op.before && op.after && op.after.id === id && !op.before.failed && op.after.failed);
      if (!commit(`${cropLabel(p)}: marked failed${plant ? `, ${cropLabel(plant)} next` : ''}`, ops)) return false;
      if (own) joinSteps(marked, state.undo[state.undo.length - 1]);
      return true;
    }
    /** Two steps, one right after the other, as the later one: a record both touched goes from how the first found it to how the second left it. */
    function joinSteps(first, then) {
      const of = op => (op.kind ? `${op.kind}/${op.key || (op.after || op.before).id || ''}` : `/${(op.after || op.before).id}`), ops = new Map(first.ops.map(op => [of(op), op]));
      for (const op of then.ops) ops.set(of(op), ops.has(of(op)) ? { ...op, before: ops.get(of(op)).before } : op);
      then.ops = [...ops.values()];
      state.undo.splice(state.undo.indexOf(first), 1);
    }
    /** A kitchen told that a planting failed, on a day, in these words, or with no day not told after all. */
    function toldKitchen(id, kitchen, date, words) {
      const p = state.engine.planting(id), after = p && root.LRFTellKitchens.tick(p, kitchen, date, words), who = p && root.LRFTellKitchens.waiting({ plantings: [p] }).find(k => k.id === kitchen);
      return !!who && after !== p && commit(`${who.name} ${date ? 'told' : 'not told'}: ${cropLabel(p)} failed`, [{ before: p, after }], { unchecked: true });
    }

    // ── everything recorded in the season, taken back at once (Tasks, "⋯") ──
    const UNDO_ORDER = ['out', 'move', 'field', 'harden', 'potup', 'sow'];
    /** A sowing, as the sheet counts it: seed put in a tray or in the ground. Bulbs, canes and plants put in are counted with the other tasks. */
    const sownJob = (st, sow) => st.kind === 'sow' || (st.seed && !!sow && (sow.unit === 'seeds' || sow.unit === 'g'));
    /**
     * What "Take back everything recorded" would take back in the plan's year: the jobs recorded (sowings apart, with the seed
     * they took), what was put off and what was skipped. Notes are kept, and so is a planting marked failed.
     */
    function seasonRecords() {
      const year = planYear(), out = { sowings: 0, jobs: 0, delays: 0, skips: 0, notes: 0, failed: 0, seed: 0, plantings: 0 };
      for (const p of state.plan.plantings) {
        if (!SL.onTasks(state.engine, p, year)) continue;   // the plantings Tasks lists: the year's own and its season's (a December tray batch for January)
        const steps = Week.steps(state.engine, p), sow = sowingOf(p), t = p.tasks && typeof p.tasks === 'object' ? p.tasks : {};
        const jobs = steps.filter(st => st.done), delays = Object.keys(t.delay || {}).length, skips = Object.keys(t.skip || {}).length;
        for (const st of jobs) { if (sownJob(st, sow)) out.sowings++; else out.jobs++; }
        if (sow && sow.done) out.seed += sow.uses.filter(u => u && u.source === 'sowing' && u.lotId).reduce((n, u) => n + (+u.quantity || 0), 0);
        out.delays += delays; out.skips += skips; out.notes += Object.keys(t.note || {}).length; if (p.failed) out.failed++;
        if (jobs.length || delays || skips) out.plantings++;
      }
      return out;
    }
    /**
     * Take back everything recorded in the plan's year, as one step with Undo, after a snapshot of the plan as it stands.
     * Each planting's jobs go back last first, so seed returns to its lots and a planting pushed by late work returns to its
     * day; then what was put off goes back where it was, and skips are cleared. Notes stay.
     */
    /** What taking back everything recorded in the season would change, worked out on the plan as it stands now. */
    function seasonTakeBack() {
      const year = String(planYear()), ctx = { now: new Date().toISOString(), uid, year: planYear(), name: '', today: todayText() }, ops = [], failed = [];
      let inventory = inventoryNow(), touched = false, returned = 0, lost = 0, sowings = 0, jobs = 0, delays = 0, skips = 0;
      for (const p0 of state.plan.plantings) {
        if (!SL.onTasks(state.engine, p0, planYear())) continue;   // as seasonRecords: what Tasks lists
        // one planting at a time, its seed carried in a copy that is kept only when the whole planting went back. A planting marked
        // failed lists no work, so its work is undone with the mark set aside, and the mark put back after: failed marks stay
        let p = p0.failed ? Week.fail(p0, null) : p0, inv = inventory, back = { returned: 0, lost: 0, sowings: 0, jobs: 0, delays: 0, skips: 0, inv: false };
        try {
          // Work is undone last first, whatever kind it was: a put-off that still stands where it was put goes back by its days, and
          // otherwise the latest recorded job is taken back (a planting it pushed returns to its day). Each undo can let an earlier
          // one stand again, so the two are tried in turn until neither can go further.
          for (let guard = 0; guard < 40; guard++) {
            const standing = Object.keys(((p.tasks && typeof p.tasks === 'object' ? p.tasks : {}).delay) || {}).find(kind => { const st = Week.delayOf(p, kind) && Week.step(state.engine, p, kind); return !!(st && st.delayedFrom); });
            if (standing) {
              const put = Week.delayOf(p, standing);
              let moved = null;
              try { moved = Week.delay(state.engine, p, standing, put.from, true); } catch (_) { moved = null; }   // one that would leave the year keeps its day
              p = moved ? moved.planting : Week.withTask(p, 'delay', standing, null);
              back.delays++;
              continue;
            }
            const kind = UNDO_ORDER.find(k => { const st = Week.step(state.engine, p, k); return !!(st && st.done); });
            if (!kind) break;
            const st = Week.step(state.engine, p, kind), sown = sownJob(st, sowingOf(p)), result = Week.takeBack(state.engine, inv, p, kind, ctx);
            p = result.planting;
            if (result.inventory) { inv = result.inventory; back.inv = true; }
            back.returned += +result.returned || 0; back.lost += +result.lost || 0;
            if (sown) back.sowings++; else back.jobs++;
          }
          const t = p.tasks && typeof p.tasks === 'object' ? p.tasks : {};
          // what is left was put off from a day the planting no longer stands on (moved by hand since): its record goes, its day stays
          for (const kind of Object.keys(t.delay || {})) { p = Week.withTask(p, 'delay', kind, null); back.delays++; }
          for (const kind of Object.keys(t.skip || {})) { p = Week.withTask(p, 'skip', kind, null); back.skips++; }
        } catch (error) { failed.push({ id: p0.id, label: cropLabel(p0), why: error.message || 'It could not be taken back.' }); continue; }
        if (p0.failed) p = { ...p, failed: p0.failed };
        if (!(back.sowings + back.jobs + back.delays + back.skips)) p = p0;
        inventory = inv; if (back.inv) touched = true;
        returned += back.returned; lost += back.lost; sowings += back.sowings; jobs += back.jobs; delays += back.delays; skips += back.skips;
        if (p !== p0) ops.push({ before: p0, after: p });
      }
      if (touched) ops.push({ kind: 'inventory', before: state.plan.seedInventory || null, after: inventory });
      return { year, ops, failed, sowings, jobs, delays, skips, returned, lost };
    }
    async function takeBackSeason() {
      if (elsewhere()) return refuse(elsewhere());
      let plan = state.plan, w = seasonTakeBack();
      const none = x => { toast(x.failed.length ? `Nothing was taken back: ${x.failed[0].label}: ${x.failed[0].why}` : 'Nothing is recorded in this season.'); return null; };
      if (!w.ops.length) return none(w);
      const kept = await mods.save.snapshot(`Before everything recorded in ${w.year} was taken back`, { plan });
      if (!kept && mods.save.snapsKept() && !isSample()) { toast('The plan as it is could not be kept first, so nothing was taken back.'); return null; }
      // the plan may have changed while the snapshot was kept (an edit, or changes taken in from another device): what goes back is
      // worked out again on the plan as it is now, and the change made at once, with nothing awaited between the two
      if (state.plan !== plan) { if (elsewhere()) return refuse(elsewhere()); plan = state.plan; w = seasonTakeBack(); if (!w.ops.length) return none(w); }
      const was = state.engine;
      if (!commit(`Everything recorded in ${w.year} taken back`, w.ops, { unchecked: true })) return null;
      return { sowings: w.sowings, jobs: w.jobs, delays: w.delays, skips: w.skips, returned: Math.round(w.returned * 1e6) / 1e6, lost: Math.round(w.lost * 1e6) / 1e6, failed: w.failed, overlaps: mods.assume.impact(was, state.engine).overlaps, snapshot: kept ? kept.name : null };
    }

    /**
     * Set the day sowings are planned for, as one step. Nothing is marked sown and no seed leaves stock: this moves the plan.
     * A transplant keeps the day it goes out and is raised for longer or shorter. A tray batch keeps the day it is due.
     * Seed sown in the ground moves with its planting, so the guard rails have their say. With no date, the plan's own day is put back.
     */
    function planSowings(ids, date) {
      const ops = [], skipped = [], when = date ? E.s2d(date) : null;
      if (date && !E.validDate(when)) { toast('Choose a real calendar date.'); return null; }
      for (const id of ids || []) {
        const p = state.engine.planting(id), r = p && state.engine.calc(p);
        if (!r || p.established === true) continue;
        const skip = why => skipped.push({ id, label: cropLabel(p), why });
        if (r.rack) {
          if (date) {
            if (!(when < r.first)) { skip('that is not before the day the trays are due'); continue; }
            if (date !== p.date) ops.push({ before: p, after: { ...p, date, dtm: E.dayDiff(r.first, when), sowOn: date } });
          } else if (p.sowOn) {
            const demand = p.liveTray && (state.plan.liveTrayPlans || []).find(x => x.id === p.liveTray.planId), row = demand && demand.rows.find(x => x.id === p.liveTray.rowId);
            if (!row) { skip('its weekly demand is not in this plan'); continue; }
            const after = { ...p, date: E.d2s(E.addDays(r.first, -row.days)), dtm: row.days }; delete after.sowOn;
            ops.push({ before: p, after });
          }
        } else if (r.plannedSow) {
          if (date && !(when < r.planned)) { skip('that is not before the day it goes out'); continue; }
          const after = { ...p };
          if (date && date !== E.d2s(r.sowDefault)) after.sowOn = date; else delete after.sowOn;
          if (after.sowOn !== p.sowOn) ops.push({ before: p, after });
        } else if (date && date !== p.date) ops.push({ before: p, after: { ...p, date } });
      }
      if (!ops.length) { toast(skipped.length ? `Nothing moved: ${skipped[0].label}: ${skipped[0].why}.` : date ? 'Those are already planned for that day.' : 'Those are on the plan’s own day already.'); return null; }
      const was = state.engine;
      if (!commit(date ? `${ops.length} sowing${ops.length === 1 ? '' : 's'} planned for ${day(when)}` : `${ops.length} sowing${ops.length === 1 ? '' : 's'} put back on the plan’s day`, ops)) return null;
      return { moved: ops.length, skipped, overlaps: mods.assume.impact(was, state.engine).overlaps };
    }
    /** Take several recorded sowings back at once. */
    const takeBackSowings = ids => sowingSteps(n => `${n} sowing${n === 1 ? '' : 's'} taken back`, (ids || []).map(id => ({ id })),
      (p, item, inventory, ctx) => { const s = sowingOf(p); if (!s) throw new Error('No sowing is recorded for this planting.'); return Week.takeBack(state.engine, inventory, p, s.kind, ctx); });

    // ───────────────────────── live trays ─────────────────────────
    /** Harvest and pick records are among the records a full backup carries that the planner does not edit; a batch with any is history and stays as it is. */
    async function trayRecords() {
      try { const attic = await mods.save.loadAttic(); return { harvests: attic.rest.harvests, fieldRecords: attic.rest.fieldRecords }; } catch (_) { return {}; }
    }
    /** Save a weekly demand plan: its record, its crops and its batches change together, as one step that can be undone. */
    async function saveTrays(label, input) {
      const records = await trayRecords(), farm = state.plan;
      let result;
      try { result = Trays.apply(farm, input, { uid, now: new Date().toISOString(), today: todayText(), crop: id => state.engine.crop(id), records, keepRecorded: true }); } catch (error) { toast(error.message); return null; }
      return keepTrays(label, farm, result.plan, result);
    }
    /** How many extra trays of each crop to sow beside the kitchens' ({ cropId: trays }): the record and its batches, as one step. */
    async function saveExtraTrays(label, each) {
      const records = await trayRecords(), farm = state.plan;
      let next;
      try { next = Trays.setExtras(farm, planYear(), each, { now: new Date().toISOString(), today: todayText(), records }); } catch (error) { toast(error.message); return null; }
      return keepTrays(label, farm, next, {});
    }
    function keepTrays(label, farm, next, result) {
      const ops = Trays.ops(farm, next);
      // Saving the same demand again would only restamp the record: that is not a change, and not a step to undo.
      const bare = list => JSON.stringify((list || []).map(({ updatedAt, ...rest }) => rest));
      if (!ops.length || (ops.length === 1 && ops[0].kind === 'trays' && bare(ops[0].before) === bare(ops[0].after))) return { unchanged: true };
      if (!commit(label, ops, { unchecked: true })) return null;   // the shared benches have no guard rails: room there is shown, not refused
      return result;
    }
    async function removeTrays(id) {
      const records = await trayRecords(), farm = state.plan, plan = (farm.liveTrayPlans || []).find(p => p.id === id);
      if (!plan) return false;
      let next;
      try { next = Trays.remove(farm, id, records, { keepRecorded: true, today: todayText() }); } catch (error) { toast(error.message); return false; }
      return commit(`Delete ${plan.name}`, Trays.ops(farm, next), { unchecked: true });
    }
    /** A plan saved by an earlier preview kept its demand plans with the records the planner does not edit. Bring them into the plan. */
    async function adoptTrayPlans() {
      if (Array.isArray(state.plan.liveTrayPlans) || !state.plan.plantings.some(p => p.liveTray)) return;
      try { const attic = await mods.save.loadAttic(), kept = attic.rest.liveTrayPlans; if (Array.isArray(kept) && kept.length) { adopt({ ...state.plan, liveTrayPlans: kept }); } } catch (_) { /* the batches are still shown; the demand table says the plan record is missing */ }
    }

    /** One of this app's own settings (kept beside the plan, outside the plan's own records), as a step that can be undone. */
    function setOwn(key, value, label) {
      const before = (state.plan.lrfNext || {})[key];
      if ((before == null ? null : before) === (value == null ? null : value)) return false;
      return commit(label, [{ kind: 'own', key, before: before == null ? null : before, after: value == null ? null : value }], { unchecked: true });
    }
    function saveWaterFeed(after, label, undoBook) {
      const before = state.plan.lrfNext?.waterFeed || null;
      // Undo of a physical observation keeps its identity as void. A delayed upload cannot restore the debit.
      return commit(label, [{ kind: 'own', key: 'waterFeed', before: undoBook || before, after }], { unchecked: true });
    }
    // ───────────────────────── the nursery ─────────────────────────
    // The benches are a statement about the farm, like the list of assumptions: a change is never refused, it moves no
    // planting, and what it does to the room is said when it is made.
    const Nursery = root.LRFNursery;
    /**
     * One change to the benches, as a step that can be undone. `edit` is handed the nursery record as it stands and gives
     * back the changed one (or { nursery, … }). Returns null when it was refused (the reason is on the page),
     * { unchanged: true } when nothing differs, else the room on each kind of bench before and after.
     */
    function editNursery(label, edit) {
      const before = state.plan.nursery || null;
      let out;
      try { out = edit(before); } catch (error) { toast(error.message); return null; }
      const extra = out && out.nursery ? out : {}, changed = extra.nursery || out;
      if (JSON.stringify(changed) === JSON.stringify(before)) return { ...extra, unchanged: true };
      const after = { ...changed, lrfEdited: true };   // so that loading an older backup does not quietly take the benches back (IO.carry)
      const was = Nursery.roomOf(state.engine.benchList());
      if (!commit(label, [{ kind: 'nursery', before, after }], { unchecked: true })) return null;
      return { ...extra, was, now: Nursery.roomOf(state.engine.benchList()) };
    }
    /** What is on the shelf, the mix one tray, pot or crate takes, or the pots a carrying tray holds: the grower's own figures, kept beside the plan. */
    function setSupply(kind, id, value) {
      const before = (state.plan.lrfNext || {}).supplies || null;
      let after;
      try { after = Nursery.setSupply(before, kind, id, value); } catch (error) { toast(error.message); return null; }
      if (JSON.stringify(after) === JSON.stringify(before)) return { unchanged: true };
      const labels = { mix: 'Mix one takes', pockets: 'Pots a carrying tray holds', reuseTrays: 'Reuse plug trays & pots', bagCuFt: 'Potting mix bag size', bagName: 'Potting mix name' };
      return commit(labels[kind] || 'Supplies on hand', [{ kind: 'own', key: 'supplies', before, after }], { unchecked: true }) ? { changed: true } : null;
    }
    /**
     * How a live-tray crop is sown: in cells (cells a tray, seeds a cell) or broadcast in an open tray (grams a tray).
     * change: { how?: 'cells' | 'open', cells?, perCell?, grams? }; '' clears a figure. The figures of the way not in use are kept.
     */
    function setLiveSow(cropId, change) {
      const own = (state.plan.crops || []).find(c => c.id === cropId);
      if (!own || !own.micro) { toast('This crop comes with the planner. Add it to a demand plan to give it your own figures.'); return null; }
      const after = { ...own }, live = { ...(own.liveSow && typeof own.liveSow === 'object' ? own.liveSow : {}) };
      live.how = state.engine.liveSow(state.engine.crop(cropId)).how;   // the way it is counted now, said or not
      const figure = (value, what, lo, hi, whole) => { if (value == null || String(value).trim() === '') return null; const n = Number(value); if (!Number.isFinite(n) || n < lo || n > hi || (whole && !Number.isInteger(n))) throw Error(`${what}: ${whole ? 'a whole number' : 'a number'} from ${lo} to ${hi.toLocaleString('en-US')}.`); return n; };
      try {
        if ('how' in change) { if (!['cells', 'open'].includes(change.how)) throw Error('A live tray is sown in cells or in an open tray.'); live.how = change.how; }
        if ('cells' in change) { const n = figure(change.cells, 'Cells a tray', 1, 1000, true); if (n == null) delete live.cells; else live.cells = n; }
        if ('perCell' in change) { const n = figure(change.perCell, 'Seeds a cell', 0.1, 1000, false); if (n == null) delete live.perCell; else live.perCell = Math.round(n * 10) / 10; }
        if ('grams' in change) { const n = figure(change.grams, 'Grams of seed a tray', 0, 2000, false); after.seedG = n == null ? null : Math.round(n * 10) / 10; }
      } catch (error) { toast(error.message); return null; }
      after.liveSow = live;   // once the grower has touched it, the way a tray is sown is on the record and no longer follows a default
      if (JSON.stringify(after) === JSON.stringify(own)) return { unchanged: true };
      const name = String(own.name || '').replace(/^micro\s*[·-]?\s*/i, '').trim();
      if (!commit(`How ${name} trays are sown`, [{ kind: 'crop', before: own, after }], { unchecked: true })) return null;
      return { changed: true, name, sow: state.engine.liveSow(state.engine.crop(cropId)) };
    }
    /** Trays are wanted on Mondays: a demand window that opens mid-week is moved to the Monday on or after it. Returns the plan and what moved. */
    function traysToMonday(farm, records) {
      const moved = [];
      let plan = farm;
      for (const tray of (farm.liveTrayPlans || []).filter(t => !Trays.isExtra(t))) {
        let monday;
        try { monday = Trays.mondayOnOrAfter(tray.from); } catch (_) { continue; }
        if (monday === tray.from || monday > tray.through) continue;
        try { const eng = E.create(plan, Lib, { sowing: false }); plan = Trays.apply(plan, { ...tray, from: monday }, { uid, now: new Date().toISOString(), today: todayText(), crop: id => eng.crop(id), records, keepRecorded: true }).plan; moved.push({ name: tray.name, from: tray.from, to: monday }); } catch (_) { /* that plan stays as the backup has it */ }
      }
      return { plan, moved };
    }

    /** Turn on "trays open on a Monday" for this farm and move any demand window that opens mid-week, as one step. */
    async function applyTrayStart() {
      const records = await trayRecords(), farm = state.plan, result = traysToMonday(farm, records);
      const ops = Trays.ops(farm, result.plan);
      if ((farm.lrfNext || {}).trayStart !== 'monday') ops.push({ kind: 'own', key: 'trayStart', before: (farm.lrfNext || {}).trayStart || null, after: 'monday' });
      if (!ops.length) return [];
      commit('Trays open on a Monday', ops, { unchecked: true });
      return result.moved;
    }


    return {
      emptyExtras,
      loadExtras,
      varietyRecord,
      keepVarietyRecord,
      loadThumbs,
      keptPhotosRead,
      photoSource,
      refreshRemote,
      rebuildThumbs,
      photoGaps,
      photoCredits,
      storePhotos,
      keepThumb,
      importPhotos,
      digest,
      pictureType,
      addPhotos,
      loadInventory,
      inventoryNow,
      stockBlock,
      stockNow,
      editStock,
      loadPacks,
      topUpVarieties,
      packsFor,
      coverFor,
      sowingOf,
      recordSowing,
      takeBackSowing,
      correctSowing,
      previewCorrection,
      sowAgain,
      takeBackAgain,
      recordSowings,
      recordWork,
      previewWork,
      takeBackWork,
      recountPlants,
      delayCheck,
      delayWork,
      skipWork,
      noteWork,
      failedRange,
      previewFailed,
      failedBuyerRisks,
      markFailed,
      finishFailed,
      toldKitchen,
      seasonRecords,
      takeBackSeason,
      planSowings,
      takeBackSowings,
      takeCrew,
      crewSince,
      crewOpen,
      answerCrew,
      setCrewOwner,
      trayRecords,
      saveTrays,
      saveExtraTrays,
      removeTrays,
      adoptTrayPlans,
      setOwn,
      saveWaterFeed,
      editNursery,
      setSupply,
      setLiveSow,
      traysToMonday,
      applyTrayStart
    };
  }

  root.LRFAppWork = { create };
})(window);
