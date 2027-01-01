/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Saving, backups, plan folder, snapshots, cloud sync, joining and the save indicator: extracted from js/app.js (#267). */
(function (root) {
  'use strict';

  /** Wire storage, backups, folders, snapshots, cloud sync, joining and save status against the host app state. */
  function create(ctx) {
    const {
      E,
      Lib,
      IO,
      UI,
      h,
      toast,
      day,
      state,
      shared,
      on,
      emit,
      elsewhere,
      rebuild,
      OWN_KEYS,
      contentKey,
      isSample,
      planYear,
      fileStem,
      bedLabel,
      cropLabel,
      adopt,
      withForecasts,
      mayNote,
      commit,
      undo,
      goBackTo,
      refuse,
      emptyExtras,
      takeCrew,
      crewSince,
      loadExtras,
      Thumbs,
      refreshRemote,
      keptPhotosRead,
      rebuildThumbs,
      photoGaps,
      importPhotos,
      digest,
      pictureType,
      addPhotos,
      SL,
      traysToMonday,
      waitingOne,
      tidy,
      defaultDate
    } = ctx;

    // ─────────────────────────── backup in / out ───────────────────────────
    const emptyAttic = () => ({ v: 1, rest: {}, varieties: {} });
    async function loadAttic() {
      if (state.attic) return state.attic;
      const source = (state.plan.lrfNext && state.plan.lrfNext.attic) || 'none';
      if (source === 'cloud') { const text = await shared.store.loadBlob('attic'); if (text) return (state.attic = JSON.parse(text)); throw new Error('The records that came with the loaded file are missing. Load it again before downloading a copy.'); }
      if (source === 'session') throw new Error('Some records that came with the loaded file were held only until the page closed. Load it again before downloading a copy.');
      return (state.attic = emptyAttic());
    }
    async function exportBackup() {
      try {
        const attic = await loadAttic(), extras = await loadExtras();
        const plan = withOwn(IO.join(state.plan, { ...attic, varieties: { ...(attic.varieties || {}), ...extras.varieties } }), new Date().toISOString()), text = JSON.stringify(plan);
        const filename = `${fileStem()}-${planYear()}-${E.d2s(new Date())}.json`;
        const downloads = root.claude && root.claude.use ? await root.claude.use('downloads') : null;
        const planOnly = !(state.plan.lrfNext && state.plan.lrfNext.attic === 'cloud');
        const done = planOnly ? 'Plan file saved. It holds the plan only: not the saved supplier pages or the photos.' : 'Copy saved.';
        const noted = () => adopt({ ...state.plan, lrfNext: { ...(state.plan.lrfNext || {}), lastExport: new Date().toISOString() } }, state.engine);
        if (downloads) { await downloads.save({ filename, data: new Blob([text], { type: 'application/json' }) }); noted(); toast(done); return true; }
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = h('a', { href: url, download: filename });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        noted(); toast('The copy is downloading.');
        return true;
      } catch (error) {
        if (error && error.code === 'declined') return false;
        toast(`Copy not saved: ${(error && error.message) || 'downloads are not available in this view'}`);
        return false;
      }
    }
    /** .zip (complete backup) or .json (plan only) -> { plan, image } */
    async function readBackupFile(file) {
      const bytes = new Uint8Array(await file.arrayBuffer()), Zip = root.LRFZip;
      if (!Zip.isZip(bytes)) return { plan: JSON.parse(new TextDecoder().decode(bytes)), image: null, zip: null };
      const entries = Zip.directory(bytes), planEntry = entries.get('plan.json');
      if (!planEntry) throw new Error('This zip has no plan.json. Use a copy made by the planner.');
      const plan = JSON.parse(new TextDecoder().decode(await Zip.read(bytes, planEntry))), ref = plan.map && plan.map.imageFile;
      const imageEntry = ref && ref.sha256 ? entries.get('files/' + ref.sha256) : null;
      const image = imageEntry ? { sha256: ref.sha256, mime: /^image\/(jpeg|png|webp)$/.test(ref.mime || '') ? ref.mime : 'image/jpeg', bytes: await Zip.read(bytes, imageEntry) } : null;
      return { plan, image, zip: { bytes, entries } };
    }
    const toBase64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
    const fromBase64 = text => { const s = atob(text), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
    function showMapImage(bytes, mime) {
      if (state.mapImageUrl.startsWith('blob:')) URL.revokeObjectURL(state.mapImageUrl);
      state.mapImageUrl = bytes ? URL.createObjectURL(new Blob([bytes], { type: mime })) : bundledImage();
    }
    /** The farm photo that ships with the page, when it is the one this plan was drawn on. */
    function bundledImage() {
      const ref = state.plan && state.plan.map && state.plan.map.imageFile, shipped = state.bundled && state.bundled.mapImage;
      return shipped && ref && ref.sha256 === shipped.sha256 ? shipped.src : '';
    }
    /** What kind of picture some bytes are, read from their first few. */
    const mimeOf = b => b && b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b && b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 ? 'image/webp' : b && b[0] === 0x47 && b[1] === 0x49 ? 'image/gif' : 'image/jpeg';
    async function restoreMapImage() {
      let info = state.plan.lrfNext && state.plan.lrfNext.mapImage;
      if (shared.store.backend === 'memory') return;
      try {
        const text = await shared.store.loadBlob('mapimage');
        if (!text) return;
        const bytes = fromBase64(text);
        if (!info) {
          // The plan has lost its note of the photo while the photo itself is still kept here (a plan opened from the cloud once
          // dropped it). Where the bytes are the very picture this plan was drawn on, the note is written again; any other picture is left alone.
          const ref = state.plan.map && state.plan.map.imageFile, hash = ref && ref.sha256 ? await digest(bytes) : null;
          if (!hash || hash !== ref.sha256) return;
          info = { mime: mimeOf(bytes), sha256: hash };
          state.plan = { ...state.plan, lrfNext: { ...(state.plan.lrfNext || {}), mapImage: info } };
          rebuild();
          shared.store.save(state.plan);
        }
        showMapImage(bytes, info.mime); emit('plan');
      } catch (_) { /* the plan is still usable without its photo */ }
    }
    let backupBusy = null, backupApplying = false;
    /**
     * The plan guard where a whole plan comes in (js/planshape.js gate): checked, counted under `where`, and { ok, why }. Notes
     * never stop a plan. Without js/planshape.js nothing can be checked, and nothing is opened as whole (as at start-up).
     */
    const guard = (plan, where) => (root.LRFPlanShape ? root.LRFPlanShape.gate(plan, where, { crops: Lib.crops }) : { ok: false, why: 'could not be checked (js/planshape.js is not loaded)' });
    const yearOf = p => +(p && p.settings && p.settings.year) || new Date().getFullYear();
    const farmOf = p => String((p && p.settings && p.settings.farm) || '').replace(/\s+/g, ' ').trim().toLowerCase();
    /** True when an incoming cloud plan belongs to the same farm and year as the one open here. */
    const sameFarmAndYear = (was, core) => sameFarm(was, core) && yearOf(was) === yearOf(core);
    /** True when two plans are of one farm: its name, and a bed they share. */
    function sameFarm(was, core) {
      if (!was || !core) return false;
      if (farmOf(was) !== farmOf(core)) return false;
      const had = new Set((was.beds || []).filter(b => b && b.id != null).map(b => b.id));
      if (!had.size) return !(core.beds || []).length;
      return (core.beds || []).some(b => b && had.has(b.id));
    }
    /** True when one of two plans goes back to the other, whatever the farm was called then: a planting's id is made up once. */
    function sharesPlanting(was, core) {
      const had = new Set(was.plantings.map(p => p.id));
      return core.plantings.some(p => had.has(p.id));
    }
    /** True when a bed still exists in the current plan, is active, and is not hidden by Features. */
    function bedStillShown(id) {
      const b = state.engine.bedOf(id);
      if (!b || b.active === false) return false;
      const g = state.engine.gardenOf(b);
      if (g && g.active === false) return false;
      const shows = root.LRFApp && root.LRFApp.shows ? root.LRFApp.shows(state.engine) : null;
      return !shows || (shows.bed(b) && shows.garden(g));
    }
    /** True when the current selection points to a record that is no longer present or shown. */
    function selectionGone() {
      const sel = state.sel;
      if (!sel) return false;
      if (sel.type === 'planting') {
        const p = state.engine.planting(sel.id);
        return !p || (!!p.bedId && !!state.engine.bedOf(p.bedId) && !bedStillShown(p.bedId));
      }
      if (sel.type === 'waiting') return !waitingOne(sel.id);
      if (sel.type === 'bed' || sel.type === 'opening') return !bedStillShown(sel.bedId || sel.id);
      return false;
    }
    async function loadBackup(file, extra = {}) {
      // Whole backups share the same photo and record storage. Apply them in order while ordinary edits can still be made.
      while (backupBusy) await backupBusy;
      let done;
      backupBusy = new Promise(resolve => { done = resolve; });
      try { return await applyBackup(file, extra); }
      finally {
        backupApplying = false; backupBusy = null; done();
        if (statusNow) showStatus(statusNow);
      }
    }
    /** When a plan was opened here as a whole one: noted in the plan, so it is stored with it, and a join leaves it as it was. */
    const openedAt = plan => (plan.lrfNext || {}).importedAt || (plan.lrfNext || {}).startedAt || '';
    const importBackup = async (file, extra) => !!(await loadBackup(file, extra));
    async function applyBackup(file, extra) {
      await keptPhotosRead();   // the photos kept here are carried over to the plan coming in, so they are read first
      while (joinBusy) await joinBusy;   // another device's changes are being taken in: a whole plan is loaded after that, never across it
      if (elsewhere()) return refuse(elsewhere());   // a whole plan is never loaded in a window that only shows the plan: nothing is kept, replaced or saved
      let parsed;
      try { parsed = await readBackupFile(file); IO.assertPlan(parsed.plan); } catch (error) { toast(`That file could not be read: ${error.message}`); return false; }
      // The plan guard (js/planshape.js), before anything is asked, kept or saved: a plan it holds is not opened, and the plan open
      // here stays as it was. extra.entry names the way it came in (a file, the folder, a snapshot, the cloud, a new plan).
      const checked = guard(parsed.plan, extra.entry || 'import');
      if (!checked.ok) { toast(`Not opened: the plan in ${file.name} ${checked.why}. Nothing here was changed.`); return false; }
      // A file this app saved carries a note of what was settled here; any other full backup has no such note.
      const own = parsed.plan.lrfNextKeep && typeof parsed.plan.lrfNextKeep === 'object' ? parsed.plan.lrfNextKeep : null;
      delete parsed.plan.lrfNextKeep;
      const partial = !!(own && own.partial), wasAttic = (state.plan.lrfNext && state.plan.lrfNext.attic) || 'none';   // a partial file (a snapshot kept while the records were out of reach) holds none of them
      const ownKeep = {};
      for (const key of OWN_KEYS) if (own && own.keep && own.keep[key] != null) ownKeep[key] = own.keep[key];
      if (extra.image && !parsed.image) parsed.image = extra.image;
      const split = IO.split(parsed.plan), attic = split.attic, info = IO.summary(split.core), replacing = !isSample();
      // The plan comes from the backup. What was established here about the farm is put back on it.
      // (Not for a snapshot or the cloud's plan: those are this app's own plan at another moment, and are opened exactly as they were.)
      // What sold here, and to whom, goes only into a plan of this farm.
      const ours = sameFarm(state.plan, split.core) || sharesPlanting(state.plan, split.core), { sales, saleItems, saleBuyers, saleApart, ...unsold } = state.plan.lrfNext || {};
      const from = ours ? state.plan : { ...state.plan, lrfNext: unsold };
      const carried = extra.exact ? { plan: split.core, keep: {}, notes: [], gone: [], replacedWater: null } : IO.carry(from, split.core, ownKeep);
      // A planner from before the houses' equipment, the weeks left empty on purpose, the answers to kitchens or the harvests to ask about were saved leaves them out of what it sends to the cloud: that says nothing of them.
      // Nor of who bought and the crops not compared with last year.
      if (extra.entry === 'cloud' && !isSample()) {
        for (const key of ['houses', 'gapsHidden', 'kitchenAnswers', ...(ours ? ['saleBuyers', 'saleApart'] : [])]) if (!ownKeep[key] && (state.plan.lrfNext || {})[key]) carried.keep[key] = state.plan.lrfNext[key];
        // Of the harvests to ask about, only those the cloud's plan still holds: it may be another plan, as after a backup was opened on the other device, and a harvest it doesn't have is not put into it.
        const list = new Set((ownKeep.harvestEntries || []).map(x => x.id)), beside = ownKeep.pickedTwice ? [] : Object.entries((state.plan.lrfNext || {}).pickedTwice || {}).filter(([id, x]) => list.has(x.kept) || list.has(id));
        if (beside.length) carried.keep.pickedTwice = Object.fromEntries(beside);
      }
      // A file this app saved says for itself what was waiting to be placed, even when that is nothing: the list open here does not ride over it.
      const leftBehind = own && carried.keep.waiting && !ownKeep.waiting ? carried.keep.waiting.length : 0;
      if (own && carried.keep.waiting) { delete carried.keep.waiting; carried.notes = carried.notes.filter(n => !/waiting to be placed$/.test(n)); }
      let core = carried.plan;
      const records = { harvests: attic.rest.harvests, fieldRecords: attic.rest.fieldRecords };
      const monday = carried.keep.trayStart === 'monday' ? traysToMonday(core, records) : { plan: core, moved: [] };
      core = monday.plan;
      const kept = [...carried.notes, ...monday.moved.map(m => `${m.name} opening on a Monday (${day(E.s2d(m.to))}, not ${day(E.s2d(m.from))})`)];
      const wasUnreadable = !!state.unreadable;
      if (state.unreadable) {
        const ok = await UI.confirm({ title: 'Replace what is stored here?', body: `The plan stored in this browser could not be opened. Loading this one (${info.plantings} plantings for ${info.year || 'an unknown year'}) puts it in that place, and what is stored now is gone for good. If it may hold work that is nowhere else, cancel and use “Download what is stored” first.`, confirmLabel: 'Replace it', danger: true });
        if (!ok) return false;
        shared.store.release(); state.unreadable = null;
      } else if (replacing && !extra.asked) {
        let waterWarning = '';
        if (carried.replacedWater && !extra.fresh) {
          const canSnap = !!(Snaps && typeof Snaps.available === 'function' && await Snaps.available().catch(() => false));
          const detail = carried.replacedWater.summary ? `: ${carried.replacedWater.summary}` : '';
          const snapNote = canSnap ? ' This plan is kept first, under Earlier versions.' : '';
          waterWarning = `This copy has its own water and feed records. They replace the ones on this device${detail}.${snapNote} `;
        }
        const ok = await UI.confirm({
          title: 'Replace the plan in this app?',
          body: `The copy holds ${info.plantings} plantings in ${info.beds} growing spaces across ${info.gardens} gardens for ${info.year || 'an unknown year'}. Plantings, tray demand and seed stock are replaced by the copy’s, including what was changed here. ${kept.length ? `Kept from this copy: ${kept.join('; ')}. ` : ''}${waterWarning}${leftBehind ? `The ${leftBehind} planting${leftBehind === 1 ? '' : 's'} still to place here ${leftBehind === 1 ? 'is' : 'are'} not in that file and will be gone. ` : ''}${!ours && (sales || []).length ? 'It isn’t read as this farm’s plan, so what sold here is not carried into it. ' : ''}${carried.gone.length ? `${carried.gone.length} variet${carried.gone.length === 1 ? 'y' : 'ies'} here ${carried.gone.length === 1 ? 'is' : 'are'} not in the backup and will be gone (${carried.gone.slice(0, 3).join(', ')}${carried.gone.length > 3 ? '…' : ''}). ` : ''}The file itself is not changed.`,
          confirmLabel: 'Replace plan', danger: true
        });
        if (!ok) return false;
      }
      // Whatever replaces a whole plan, the plan that was open is kept as a snapshot first, so it can be gone back to.
      // When it cannot be kept, nothing is replaced until the grower has a copy: the plan is downloaded first, or the load stops.
      // (Not when what was stored could not be opened: the grower has already agreed that it is gone.)
      // A plan that opens by itself (extra.may) may come many times a day: what it replaces is kept with the plans from before a
      // taking-in, so the start-of-day ones are not pushed out. Where it can't be kept, the plan is left to be asked for.
      if (replacing) state.lastAuto = await snapshot(extra.why || `Before loading ${file.name}`, { auto: true, skipSame: true, join: !!extra.may });
      // One the plan coming in was made from (extra.older) needs no keeping: a device with no room for a version still opens the newer plan.
      if (extra.may && replacing && !state.lastAuto && !extra.older) return false;
      if (replacing && !state.lastAuto && !wasUnreadable && !extra.older) {
        const go = await UI.confirm({ title: 'Keep a copy first?', body: `The plan open here could not be kept under Earlier versions, so it has not been replaced. Download a copy of it first, and ${file.name} is then loaded in its place.`, confirmLabel: 'Download, then load' });
        if (!go) { toast('Nothing was loaded. The plan here is as it was.'); return false; }
        if (!(await exportBackup())) { toast('The plan here was not downloaded, so nothing was loaded. It is as it was.'); return false; }
      }
      const cloud = shared.store.backend !== 'memory';   // somewhere durable to keep the photo and the rest of the backup
      // A file that holds the plan only brings no pictures. The ones already here stay with the varieties they belong to, and the
      // farm photo stays while the new plan was drawn on the same one, so loading a newer plan file does not strip the app bare.
      const planOnly = !parsed.zip && !extra.thumbs, was = replacing ? state.plan : null, wasInfo = (was && was.lrfNext) || {}, sameRef = (a, b) => !!(a && b && a.sha256 && a.sha256 === b.sha256);
      const keptIds = new Set(planOnly ? core.varieties.map(v => v.id) : []);
      const resolvedKeep = { ...carried.keep, ...ownKeep };
      if (!extra.exact && replacing) {
        for (const key of ['sales', 'saleItems', 'saleBuyers', 'saleApart', 'waterFeed']) {
          if (key in carried.keep) {
            resolvedKeep[key] = carried.keep[key];
          } else {
            delete resolvedKeep[key];
          }
        }
      }
      // What the file says was forecast comes with it, whichever water and feed book is kept. What was forecast here is put to it below, where it is of the same farm.
      const Log = root.LRFForecastLog;
      if (!extra.exact) resolvedKeep.waterFeed = Log.carry(ownKeep.waterFeed, Log.without(resolvedKeep.waterFeed));
      if (!resolvedKeep.waterFeed) delete resolvedKeep.waterFeed;
      // A photo the farm walk, a task or a look for pests names is no variety's (#451): it stays while the plan here or the one coming in names it,
      // whatever the file brings. Taken out here it would be taken out on every device at the next sync.
      const namedIn = own => [root.LRFWalkLog, root.LRFPestLog].flatMap(log => (log ? [...log.photoIds(own && own.waterFeed)] : []));
      const named = new Set([wasInfo, resolvedKeep].flatMap(own => [...namedIn(own)]));
      for (const id of named) keptIds.add(id);
      let carriedThumbs = {};
      if (was) for (const [id, uri] of Object.entries(Thumbs.all())) if (keptIds.has(id)) carriedThumbs[id] = uri;
      carriedThumbs = Thumbs.clean(carriedThumbs);
      // A file of pictures that lacks one of those: it has not been sent yet, and stays; or it was in the cloud's when the two were
      // last in step (extra.sentThumbs, js/sync.js) and was deleted on another device since, and goes.
      const sentThumbs = new Set(extra.sentThumbs || []);
      const unsentThumbs = Object.fromEntries(Object.entries(carriedThumbs).filter(([id]) => named.has(id) && !sentThumbs.has(id)));
      // The farm photo is kept on its own terms, whether or not variety photos came with the plan: a plan opened from the cloud
      // brings only the photos that changed there, and new variety photos must not cost the browser its farm photo.
      // A plan started in the planner names no photo it was drawn on. From the cloud (extra.sameMap) it keeps the one here, which is the one the cloud holds beside it.
      const drawnOn = plan => (plan && plan.map && plan.map.imageFile) || null;
      const keepMap = !parsed.zip && !parsed.image && !!wasInfo.mapImage && !!state.mapImageUrl && (sameRef(drawnOn(core), drawnOn(was)) || (!!extra.sameMap && !drawnOn(core)));
      core.lrfNext = extra.fresh ? { attic: cloud ? 'cloud' : 'session', source: 'new', startedAt: new Date().toISOString() }   // a plan started here from nothing (startPlan): it came from no file
        : { attic: cloud ? 'cloud' : 'session', importedAt: new Date().toISOString(), from: file.name, backup: (parsed.plan.backup && parsed.plan.backup.exportedAt) || parsed.plan._localUpdatedAt || null, ...resolvedKeep, ...(keepMap ? { mapImage: wasInfo.mapImage } : {}) };
      if (partial) core.lrfNext.attic = wasAttic;   // the records stored here stay where they are
      core = tidy(core);
      // such a planner may have put back in the list one that is kept beside it
      const settled = root.LRFRecording.settleTwice(core.lrfNext);
      if (settled !== core.lrfNext) core = { ...core, lrfNext: settled };
      // what is kept from this copy can change a bed's or a garden's use: the file's picks stay as the file reads them (#771)
      const picks = extra.exact ? null : root.LRFForecast.keptPicks({ ...split.core, lrfNext: ownKeep }, core);
      if (picks) core.lrfNext.harvestEntries = picks;
      const keepPlace = extra.entry === 'cloud' && replacing && !wasUnreadable && sameFarmAndYear(was, core);
      if (extra.may && !extra.may()) return false;   // nothing below waits: the plan replaced is the one just asked about
      const opened = { key: contentKey(core), at: openedAt(core), loads: ++shared.planLoads, unsentPhotos: Object.keys(unsentThumbs).length };
      // What the Forecast said here in weeks that have been stays, whatever plan of this farm is opened. A plan that is not the cloud's is the grower's own change: this week's is kept before it.
      if (replacing && !wasUnreadable && (sameFarm(state.plan, core) || sharesPlanting(state.plan, core))) {
        const here = extra.entry === 'cloud' ? state.plan : withForecasts(state.plan), has = core.lrfNext.waterFeed, book = Log.carry((here.lrfNext || {}).waterFeed, has);
        if (book !== has) core = { ...core, lrfNext: { ...core.lrfNext, waterFeed: book } };
      }
      backupApplying = cloud;
      if (backupApplying) showStatus({ backend: shared.store.backend, state: 'saving' });
      state.plan = core; state.attic = partial ? state.attic : attic; state.extras = partial ? state.extras : emptyExtras(); state.inventoryBase = null; state.inventoryAsked = null; state.inventoryRead = null; state.inventoryLoad = null; state.packsBase = {}; state.keptThumbs = carriedThumbs; Thumbs.set(carriedThumbs); refreshRemote(); shared.thumbsRev++; state.undo.length = 0; state.redo.length = 0;
      if (!keepPlace) {
        state.sel = null;
        delete document.body.dataset.sel;
      }
      if (!keepMap) showMapImage(parsed.image && parsed.image.bytes, parsed.image && parsed.image.mime);
      rebuild();
      const selGone = keepPlace && selectionGone();
      if (selGone) {
        state.sel = null;
        delete document.body.dataset.sel;
      }
      const keepDate = keepPlace && E.validDate(state.date) && state.date.getFullYear() === yearOf(core);
      if (!keepDate) state.date = defaultDate();
      if (!keepPlace) root.LRFMapPage.anew();
      emit('plan');
      if (!keepDate) emit('date');
      if (!keepPlace || selGone) emit('sel');
      const gaps = photoGaps(), lacking = planOnly ? [gaps.map ? 'no farm photo' : '', gaps.varieties ? `${gaps.varieties} variety photo${gaps.varieties === 1 ? '' : 's'} missing` : ''].filter(Boolean) : [];
      if (!extra.quiet) toast(`Loaded ${core.plantings.length} plantings in ${info.beds} growing spaces from ${file.name}${kept.length ? `. Kept from this copy: ${kept.join('; ')}` : ''}${lacking.length ? `. This file holds the plan only: ${lacking.join(', ')}. See the overview` : ''}`);
      const ownThumbs = async () => {
        if (!extra.thumbs) return;
        try {
          const kept = { ...unsentThumbs, ...Thumbs.clean(JSON.parse(extra.thumbs)) };
          state.keptThumbs = kept;
          Thumbs.set(kept);
          Thumbs.index(state.plan);
          emit('plan');
          if (shared.store.backend !== 'memory') await shared.store.saveBlob('thumbs', JSON.stringify(kept));
        } catch (_) { /* the plan is open without its small photos */ }
      };
      if (!cloud) { shared.store.save(core); await importPhotos(parsed, 'memory'); await ownThumbs(); rebuildThumbs(); if (sync) sync.touch(); return opened; }
      const where = shared.store.backend;
      if (!partial) try { await shared.store.clearBlob('attic-new'); } catch (_) { /* nothing was kept */ }
      // The plan itself is saved first; the bulky extras follow and may fail without harming it.
      try { await shared.store.saveNow(state.plan); } catch (error) {
        if (savesItself()) return opened;   // the bar's line says it, with its key
        if (shared.store.failing === shared.store.full) {
          toast(`The plan is open. ${shared.store.full}`, { label: 'Download a copy', run: () => exportBackup() });
        } else toast('The plan is open but could not be saved here yet. Use the save indicator to retry.');
        return opened;
      }
      const imported = {};
      try {
        if (!partial) await shared.store.saveBlob('attic', JSON.stringify(attic), (i, n) => showStatus({ backend: where, state: 'saving', label: `Storing records ${i}/${n}` }));
        if (parsed.image) {
          await shared.store.saveBlob('mapimage', toBase64(parsed.image.bytes), (i, n) => showStatus({ backend: where, state: 'saving', label: `Storing map photo ${i}/${n}` }));
          imported.mapImage = { mime: parsed.image.mime, sha256: parsed.image.sha256 };
        }
      } catch (error) {
        imported.attic = 'session';
        toast('The plan is saved, but the extra records that came with the file could not be stored here. Keep the file.');
      }
      await importPhotos(parsed, where);
      await ownThumbs();
      // Only carry over the import's storage notes. Plantings and other edits may have been saved while the photos were read.
      if (imported.mapImage && state.plan.lrfNext.mapImage !== core.lrfNext.mapImage) delete imported.mapImage;
      if (Object.keys(imported).length) {
        state.plan = { ...state.plan, lrfNext: { ...state.plan.lrfNext, ...imported } };
        rebuild();
      }
      shared.store.save(state.plan);
      folderSoon();
      if (sync) sync.touch();
      rebuildThumbs();
      return opened;
    }

    /** Files dropped on the page, sorted by what they are: pictures and photo files join the open plan; a plan or a backup replaces it, after asking. */
    async function openFiles(files) {
      const photos = [], plans = [];
      for (const file of [...(files || [])].filter(Boolean)) {
        let head = new Uint8Array(0);
        try { head = new Uint8Array(await file.slice(0, 400).arrayBuffer()); } catch (_) { /* importBackup says what is wrong with it */ }
        const text = pictureType(head) || root.LRFZip.isZip(head) ? '' : new TextDecoder().decode(head);
        if (pictureType(head) || /^\s*\{\s*"format"\s*:\s*"lrf-photos-1"/.test(text) || /^\s*\{\s*"[^"]+"\s*:\s*"data:image\//.test(text)) photos.push(file); else plans.push(file);
      }
      if (photos.length) await addPhotos(photos);
      if (plans.length) await importBackup(plans[0]);
    }

    // ───────────────────────────── the plan folder ─────────────────────────────
    // Where the browser allows it, the plan is also kept as a file in a folder the user chose, written a moment after every change.
    const Folder = root.LRFFolder;
    let folderTimer = 0, statusNow = null;
    /** The app's own record, added to a plan file so that opening the file here again loses nothing the app keeps beside the plan. */
    function withOwn(plan, savedAt, source = state.plan) {
      const mine = source.lrfNext || {}, keep = {};
      for (const key of OWN_KEYS) if (mine[key] != null) keep[key] = mine[key];
      plan.lrfNextKeep = { v: 1, savedAt, device: Folder ? Folder.device() : null, keep };
      return plan;
    }
    /** The whole plan as a file's text: what Backup downloads, what the folder, a snapshot and the cloud each hold. `plan` is taken as it stands at the call. */
    async function planText(plan = state.plan, o = {}) {
      // The records the planner does not edit travel in this text, and a device that takes it in keeps the records it holds. When
      // they cannot be read here, no text is made: sent with them left out, they would empty another device's records, or a snapshot's.
      // A snapshot (o.partial) still keeps the plan itself, marked partial: opening it leaves the records stored here as they are.
      let attic = null, partial = false;
      try { attic = 'attic' in o ? o.attic : await loadAttic(); if (!attic) throw new Error(''); } catch (error) {
        if (!o.partial) throw new Error(`The records kept beside the plan could not be read, so the plan was not sent or kept with them left out. ${(error && error.message) || ''}`.trim());
        attic = emptyAttic(); partial = true;
      }
      const extras = await loadExtras(), savedAt = new Date().toISOString();
      const file = withOwn(IO.join(plan, { ...attic, varieties: { ...(attic.varieties || {}), ...extras.varieties } }), savedAt, plan);
      if (partial) file.lrfNextKeep.partial = true;
      return { text: JSON.stringify(file), savedAt, partial };
    }
    /** The photos kept beside the plan: the farm photo and the small variety photos. */
    async function photoFiles(mine = state.plan.lrfNext || {}) {
      let map = null, thumbs = null;
      try { const b64 = mine.mapImage && shared.store.backend !== 'memory' ? await shared.store.loadBlob('mapimage') : null; if (b64) map = { bytes: fromBase64(b64), mime: mine.mapImage.mime || 'image/jpeg', at: mine.mapImage.at || '' }; } catch (_) { /* the plan is saved without its photo */ }
      try { const all = Thumbs.all(), list = all instanceof Map ? Object.fromEntries(all) : all; if (list && Object.keys(list).length) thumbs = JSON.stringify(list); } catch (_) { /* nor its thumbnails */ }
      return { map, thumbs };
    }
    /** What goes in the folder: the complete plan (what Backup downloads), and the photos when they have changed. */
    async function folderPayload() {
      const plan = state.plan, mine = plan.lrfNext || {}, made = await planText(plan);
      return { ...made, extrasKey: `${(mine.mapImage && mine.mapImage.sha256) || 'no-photo'}|${shared.thumbsRev}|${Thumbs.count ? Thumbs.count() : 0}`, extras: () => photoFiles(mine) };
    }
    const folderInfo = () => (Folder ? Folder.info() : { supported: false, connected: false });
    async function saveToFolder(options = {}) {
      clearTimeout(folderTimer);
      if (!Folder || isSample()) return { skipped: 'sample' };
      if (elsewhere()) return { skipped: 'window' };   // the folder is written by the window that holds the plan
      const done = await Folder.save(folderPayload, options);
      if (done.error) toast(`The plan folder could not be written: ${done.error}`);
      return done;
    }
    function folderSoon() {
      if (!Folder || !state.ready || isSample() || !folderInfo().connected) return;
      clearTimeout(folderTimer);
      folderTimer = setTimeout(() => { saveToFolder(); }, 1500);
    }
    const clock = iso => { const d = new Date(iso); return Number.isFinite(+d) ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''; };
    /** The manual save: into the folder at once where there is one, a downloaded backup file where there is not. */
    async function saveNow() {
      const f = folderInfo();
      if (state.unreadable) { toast('Not saved: the plan stored in this browser could not be opened and is kept as it is. The choices are at the top of the page.'); return null; }
      if (elsewhere()) { refuse(elsewhere()); return null; }
      if (isSample()) { toast('This is the sample plan. Load your own first.'); return null; }
      if (f.needsPermission) { await reconnectFolder(); return null; }
      if (f.conflict) { toast('The folder holds a different plan. Choose which to keep under Take a copy, on the farm’s page.'); return null; }
      const cloud = !!(sync && sync.info().configured);
      const backup = { label: 'Download a copy', run: () => exportBackup() };
      if (!f.connected && cloud) {
        // no folder, but a cloud: the manual save sends the plan there now
        let localFailed = false;
        try {
          await shared.store.saveNow(state.plan);
        } catch (_) {
          localFailed = true;
        }
        if (elsewhere()) {
          refuse(elsewhere());
          return null;
        }
        const c = await sync.run('save');
        if (elsewhere()) {
          refuse(elsewhere());
          return null;
        }
        const localSaved = !localFailed && !shared.store.failing && shared.store.backend !== 'memory';
        const localFull = shared.store.failing === shared.store.full;
        if (c.status === 'in-step') {
          if (localSaved) {
            toast(`Saved to the cloud at ${clock(c.savedAt)}`);
          } else if (localFull) {
            toast(`Saved to the cloud at ${clock(c.savedAt)}, but this browser has no room left so it is not saved here.`, backup);
          } else {
            toast(`Saved to the cloud at ${clock(c.savedAt)}, but it could not be saved in this browser.`, backup);
          }
        } else if (c.status === 'waiting') {
          if (localSaved) {
            toast('The cloud could not be reached. The plan is saved in this browser and is sent when there is a connection.');
          } else if (localFull) {
            toast('Not saved: the cloud could not be reached, and this browser has no room left. Download a copy now.', backup);
          } else {
            toast('Not saved: the cloud could not be reached, and the plan could not be saved in this browser. Download a copy now.', backup);
          }
        } else if (localSaved) {
          toast('Not sent to the cloud: see Devices and sync, on the farm’s page.');
        } else if (localFull) {
          toast('Not sent to the cloud (see Devices and sync, on the farm’s page), and this browser has no room left so the plan is not saved here. Download a copy now.', backup);
        } else {
          toast('Not sent to the cloud (see Devices and sync, on the farm’s page), and the plan could not be saved in this browser. Download a copy now.', backup);
        }
        return { cloud: c.status === 'in-step', local: localSaved };
      }
      if (!f.connected) { await exportBackup(); return { downloaded: true }; }
      let localFailed = false;
      try {
        await shared.store.saveNow(state.plan);
      } catch (_) {
        localFailed = true;
      }
      if (elsewhere()) {
        refuse(elsewhere());
        return null;
      }
      const done = await saveToFolder();
      if (elsewhere()) {
        refuse(elsewhere());
        return null;
      }
      if (cloud) sync.run('save');
      const localSaved = !localFailed && !shared.store.failing && shared.store.backend !== 'memory';
      const localFull = shared.store.failing === shared.store.full;
      if (done.saved) {
        if (localSaved) {
          toast(`Saved to the folder “${f.name}” at ${clock(done.savedAt)}`);
        } else if (localFull) {
          toast(`Saved to the folder “${f.name}” at ${clock(done.savedAt)}, but this browser has no room left so it is not saved here.`, backup);
        } else {
          toast(`Saved to the folder “${f.name}” at ${clock(done.savedAt)}, but it could not be saved in this browser.`, backup);
        }
      } else if (!localSaved) {
        const whyFolder = done.error ? `the plan folder could not be written (${done.error})` : done.conflict ? 'the folder holds a different plan' : 'the plan was not written to the folder';
        if (localFull) {
          toast(`Not saved: ${whyFolder}, and this browser has no room left. Download a copy now.`, backup);
        } else {
          toast(`Not saved: ${whyFolder}, and the plan could not be saved in this browser. Download a copy now.`, backup);
        }
      }
      return done;
    }
    /** Choose the folder the plan is kept in. Called from a click: the browser shows its own folder window. */
    async function chooseFolder() {
      if (!Folder || !Folder.supported()) { toast('This browser cannot write to a folder. Chrome and Edge on a computer can.'); return null; }
      let f;
      try { f = await Folder.choose(); } catch (error) { if (!error || error.name !== 'AbortError') toast(`That folder could not be used: ${(error && error.message) || 'the browser refused'}`); return null; }
      if (f.conflict) toast(`“${f.name}” already holds a plan. Choose which to keep under Take a copy, on the farm’s page.`);
      else if (!isSample()) { const done = await saveToFolder(); if (done.saved) toast(`The plan is now kept in “${f.name}” and saved there as you work.`); }
      else toast(`“${f.name}” is set. Your plan is saved there once it is loaded.`);
      return f;
    }
    async function reconnectFolder() {
      const f = await Folder.reconnect();
      if (f.needsPermission) toast('The browser did not allow the folder. Nothing is written there until it does.');
      else if (!f.conflict && !isSample()) { const done = await saveToFolder(); if (done.saved) toast(`Saving to “${f.name}” again.`); }
      return f;
    }
    /** Open the plan the folder holds, in place of the one open here. */
    async function openFolderPlan() {
      let data = null;
      try { data = await Folder.read(); } catch (error) { toast(`The folder could not be read: ${error.message}`); return false; }
      if (!data) { toast('The plan file in the folder cannot be read. It was left as it is.'); return false; }
      const sha256 = data.map ? await digest(data.map.bytes) : null;
      const ok = await importBackup(new File([data.text], Folder.PLAN, { type: 'application/json' }), { entry: 'folder', image: data.map ? { bytes: data.map.bytes, mime: data.map.mime, sha256 } : null, thumbs: data.thumbs });
      if (ok) { clearTimeout(folderTimer); await Folder.accept(); }
      return ok;
    }
    /**
     * From a browser that holds no plan: choose the folder a plan is kept in and open what it holds, photos and all. Saving then
     * carries on in that folder. Nothing is written until the plan is open, and a folder with no plan in it is let go again.
     */
    async function openMyFolder() {
      if (!Folder || !Folder.supported()) { toast('This browser cannot open a folder. Chrome and Edge on a computer can. Load a copy instead.'); return false; }
      if (!isSample() && !state.unreadable) { toast('A plan is already open here. The folder’s choices are under Take a copy, on the farm’s page.'); return false; }
      let f, held = null;
      try { f = await Folder.choose(); } catch (error) { if (!error || error.name !== 'AbortError') toast(`That folder could not be used: ${(error && error.message) || 'the browser refused'}`); return false; }
      try { held = await Folder.read(); } catch (_) { held = null; }
      if (held) { const ok = await openFolderPlan(); if (!ok && (isSample() || state.unreadable)) await Folder.forget(); return ok; }
      const name = f.name, broken = !!(f.conflict && f.conflict.broken);
      await Folder.forget();
      toast(broken ? `The plan file in “${name}” cannot be read. It was left as it is.` : `“${name}” holds no plan (no ${Folder.PLAN}). Nothing was changed. Choose the folder your plan is kept in, or load a copy.`);
      return false;
    }
    /** What is stored in this browser, exactly as it is, as a file: for a plan that would not open. */
    async function downloadStored() {
      const text = shared.store && shared.store.raw();
      if (text == null) { toast('There is nothing stored in this browser to download.'); return false; }
      const filename = `little-river-stored-plan-unreadable-${E.d2s(new Date())}.txt`, blob = new Blob([text], { type: 'text/plain' });
      try {
        const downloads = root.claude && root.claude.use ? await root.claude.use('downloads') : null;
        if (downloads) await downloads.save({ filename, data: blob });
        else { const url = URL.createObjectURL(blob), a = h('a', { href: url, download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
        toast('What was stored here is downloading, exactly as it is.');
        return true;
      } catch (error) { toast(`It could not be downloaded: ${(error && error.message) || 'the browser refused'}`); return false; }
    }
    /** Give up on the plan that would not open, and carry on from the one shown. Asked first: what is stored is replaced at the next save. */
    async function useShown() {
      if (!state.unreadable) return false;
      const ok = await UI.confirm({ title: 'Carry on from the plan shown?', body: 'The plan stored in this browser could not be opened. Carrying on saves the plan shown here in its place, and what is stored now is gone for good. If it may hold work that is nowhere else, cancel and use “Download what is stored” first.', confirmLabel: 'Replace it', danger: true });
      if (!ok) return false;
      shared.store.release(); state.unreadable = null;
      shared.store.save(state.plan); emit('plan');
      return true;
    }
    /** Keep the plan open here, and write it over the one in the folder. */
    const overwriteFolder = async () => { const done = await saveToFolder({ force: true }); if (done.saved) toast(`The folder “${folderInfo().name}” now holds this plan.`); return done; };
    const leaveFolder = async () => { clearTimeout(folderTimer); const name = folderInfo().name; await Folder.forget(); toast(`No longer saving to “${name}”. The files there are left as they are.`); };

    // ───────────────────────────── snapshots ─────────────────────────────
    // The whole plan as it stood at a moment, kept in this browser (and, when named, in the cloud) so it can be gone back to.
    const Snaps = (!(root.LRFPutAway && root.LRFPutAway.on) && root.LRFSnaps) || null, Sync = root.LRFSync || null;
    let sync = null, snapDay = '', snapHour = '', flushing = false;
    const recordKeys = new Map();
    let snapsAvailable = null;
    let snapQueue = Promise.resolve();
    const isPartialKey = k => String(k || '').startsWith('partial:');
    const bareKey = k => String(k || '').replace(/^partial:/, '');
    /** The year a snapshot stands as Plan of record for by planner reason (`why: 'record:<year>'`), or null. */
    function recordYearOf(s) {
      if (!s) return null;
      const byWhy = /^record:(\d{4})$/.exec(String(s.why || ''));
      return byWhy ? +byWhy[1] : null;
    }
    /** Legacy cloud rows uploaded by older builds before `meta.why` was sent. */
    function legacyRecordYearOf(s) {
      if (!s || s.here || s.why) return null;
      const byName = /^Plan of record (\d{4}) \(before the first work was recorded\)(?: \(plan only\))?$/.exec(String(s.name || ''));
      return byName ? +byName[1] : null;
    }
    /** A clear non-colliding name for an earlier Plan of record kept rather than deleted (#485). */
    function earlierRecordName(s, year) {
      const d = s && s.at ? new Date(s.at) : null;
      const when = d && Number.isFinite(+d) ? ` (${day(d)})` : '';
      const planOnly = /\(plan only\)$/.test(String((s && s.name) || '')) ? ' (plan only)' : '';
      return `Earlier plan of record ${year}${when}${planOnly}`;
    }
    function syncRecordKeys(list) {
      recordKeys.clear();
      for (const s of list || []) {
        const yr = recordYearOf(s);
        if (!yr) continue;
        const k = 'record:' + yr;
        const sk = String(s.key || '');
        const partial = isPartialKey(sk);
        const cur = recordKeys.get(k);
        if (!cur || (cur.partial && !partial)) {
          recordKeys.set(k, { key: sk, partial });
        }
      }
    }
    function refreshRecordKeys() {
      if (!Snaps) {
        snapsAvailable = false;
        return Promise.resolve();
      }
      return Snaps.list().then(list => {
        snapsAvailable = true;
        syncRecordKeys(list);
      }, () => {
        snapsAvailable = false;
      });
    }
    refreshRecordKeys();
    /** Whether recording first work now will actually create a new Plan of record snapshot (#485). */
    function willKeepRecord(plan, year) {
      if (!Snaps || snapsAvailable === false || !plan || (plan.lrfNext && plan.lrfNext.sample) || state.unreadable) return false;
      const yr = +year || +(plan.settings && plan.settings.year) || planYear();
      const cur = recordKeys.get('record:' + yr);
      if (!cur) return true;
      const atticReadable = !!(state.attic || ((plan.lrfNext && plan.lrfNext.attic) || 'none') !== 'session');
      if (!atticReadable && !cur.partial) return false;
      const key = contentKey(plan);
      if (cur.partial === !atticReadable && bareKey(cur.key) === key) return false;
      return true;
    }
    /**
     * Keep the plan as it stands now. @returns the snapshot's record, or null when there is nothing to keep or nowhere to keep it.
     * options: auto (taken by the planner, not asked for), skipSame (when the newest snapshot already holds this very plan, that one is returned),
     * daily (a day, 'YYYY-MM-DD': one of these is kept per day, however often the page is opened), supersede (for Plan of record: if an earlier
     * snapshot for the same reason holds a different plan, keep the older one under another name and save this one), plan.
     */
    function snapshot(name, options = {}) {
      const plan = options.plan || state.plan;
      if (!Snaps || !plan || (plan.lrfNext && plan.lrfNext.sample) || state.unreadable) return Promise.resolve(null);
      if (options.supersede && options.why) {
        const atticReadable = !!(state.attic || ((plan.lrfNext && plan.lrfNext.attic) || 'none') !== 'session');
        const cur = recordKeys.get(options.why);
        if (atticReadable || !cur || cur.partial) {
          const optKey = contentKey(plan);
          recordKeys.set(options.why, { key: atticReadable ? optKey : 'partial:' + optKey, partial: !atticReadable });
        }
      }
      const run = async () => {
        try {
          // Whole snapshots and partial ones (kept while the records beside the plan cannot be read; key "partial:…") are looked up
          // apart: a partial one never stands in for a whole one, and while the records stay out of reach, partial ones are not repeated.
          // the records are read once: what the lookup is told and what the snapshot holds cannot disagree
          let attic = null;
          try { attic = await loadAttic(); } catch (_) { attic = null; }
          const readable = !!attic;
          const planKey = contentKey(plan);
          const key = readable ? planKey : 'partial:' + planKey;
          const weeks = [root.LRFForecastLog, root.LRFAskLog].reduce((n, log) => n + log.read((plan.lrfNext || {}).waterFeed).length, 0);   // the key leaves out what was forecast and asked for each week: a plan with more of it is not the same one kept
          const season = savesItself();
          let superseded = [];
          let supersedeYear = null;
          if (options.skipSame || options.daily || options.why) {
            const allKept = await Snaps.list();
            snapsAvailable = true;
            const kept = allKept.filter(s => isPartialKey(s.key) === !readable);
            const today = options.daily ? kept.find(s => s.why === 'day:' + options.daily) : null;
            if (today) return today;
            if (options.why) {
              if (!options.supersede) {
                const same = kept.find(s => s.why === options.why);
                if (same) return same;
              } else {
                // Local Plans of record are matched strictly by `why` so grower-named snapshots are never touched (#485).
                const mine = allKept.filter(s => s.why === options.why);
                const whole = mine.find(s => !isPartialKey(s.key));
                // A partial (plan-only) snapshot never replaces or renames an existing whole Plan of record.
                if (!readable && whole) {
                  syncRecordKeys(allKept);
                  return whole;
                }
                const same = mine.find(s => bareKey(s.key) === planKey && isPartialKey(s.key) === !readable);
                if (same) {
                  syncRecordKeys(allKept);
                  return same;
                }
                supersedeYear = recordYearOf({ why: options.why }) || +(plan.settings && plan.settings.year) || planYear();
                superseded = mine.filter(old => readable || isPartialKey(old.key));
              }
            }
            // the start of a day stays all season, and that of an hour for two days: one that goes sooner doesn't stand in for it
            const hourly = /^hour:/.test(options.why || ''), hour = new Date().toISOString().slice(0, 13), stays = s => !season || !(options.daily || hourly) || !s.auto || /^day:/.test(s.why || '') || (hourly && !!s.join && String(s.at).slice(0, 13) === hour);
            if (options.skipSame && kept[0] && kept[0].key === key && (kept[0].weeks || 0) === weeks && stays(kept[0])) return kept[0];
          }
          const made = await planText(plan, { partial: true, attic });
          const space = sync ? sync.info().url : '';
          const finalKey = made.partial && !isPartialKey(key) ? 'partial:' + key : key;
          const record = await Snaps.add({ name: made.partial ? `${name} (plan only)` : name, auto: !!options.auto, join: !!options.join, why: options.daily ? 'day:' + options.daily : options.why || '', plantings: plan.plantings.length, waiting: ((plan.lrfNext || {}).waiting || []).length, year: +(plan.settings && plan.settings.year) || null, key: finalKey, weeks, device: Folder ? Folder.device() : '', at: made.savedAt, space, season }, made.text);
          // Rename earlier Plans of record only after the new snapshot is safely written (#485).
          const yr = supersedeYear;
          for (const old of superseded) {
            if (old.id !== record.id) {
              await Snaps.note(old.id, { name: earlierRecordName(old, yr), why: 'record-prior:' + yr });
            }
          }
          const recYr = recordYearOf(record);
          if (recYr) {
            recordKeys.set('record:' + recYr, { key: finalKey, partial: isPartialKey(finalKey) });
          }
          emit('snaps');
          if (!record.auto && !made.partial) sendSnapshot(record, made.text);   // kept here only: a device on an older build would take its empty records in
          return record;
        } catch (error) {
          refreshRecordKeys();
          if (!options.auto && !options.quiet) toast(`The version could not be kept: ${(error && error.message) || 'the browser refused'}`);
          return null;
        }
      };
      if (options.supersede) {
        const next = snapQueue.then(run, run);
        snapQueue = next.catch(() => null);
        return next;
      }
      return run();
    }
    /** A named snapshot goes to the cloud too, when there is one. One taken with no connection follows at the next sync. */
    async function sendSnapshot(record, text) {
      const space = sync && sync.info().configured ? sync.info().url : '';
      if (!space || !Snaps || !Snaps.canUpload(record, space)) return false;
      try {
        const body = text || await Snaps.text(record.id);
        if (!body) return false;
        await sync.putSnap(record.id, { name: record.name, savedAt: record.at, plantings: record.plantings, waiting: record.waiting, year: record.year, bytes: record.bytes, why: record.why || '' }, body);
        await Snaps.note(record.id, { cloud: true }); emit('snaps');
        return true;
      } catch (_) { return false; }
    }
    async function flushSnapshots() {
      const space = sync && sync.info().configured ? sync.info().url : '';
      if (flushing || !Snaps || !space) return;
      flushing = true;
      try {
        for (const s of await Snaps.list()) {
          if (Snaps.canUpload(s, space) && !(await sendSnapshot(s))) break;
        }
      } catch (_) { /* tried again at the next sync */ } finally { flushing = false; }
    }
    /** Before the first change of a day, and on a farm that saves itself of an hour, the plan as it stood is kept. */
    function startOfDay() {
      const now = new Date(), today = E.d2s(now), hour = `${today}T${String(now.getHours()).padStart(2, '0')}`;
      if (!state.ready || !Snaps || elsewhere()) return;
      const plan = state.plan, opening = snapDay === today ? null : snapshot(`Start of ${day(now)}`, { auto: true, skipSame: true, daily: today, plan });
      snapDay = today;
      if (snapHour === hour || !savesItself()) return;
      snapHour = hour;
      // once the day's is kept, which holds this very plan at the first change of the day and an older one on a page opened again later in it
      Promise.resolve(opening).then(() => snapshot('Start of the hour', { auto: true, join: true, skipSame: true, why: 'hour:' + hour, plan }));
    }
    /** Every snapshot there is to go back to: the ones in this browser, and the ones the cloud holds (its named ones, its own, and a copy of each earlier day). */
    async function snapshots() {
      const local = Snaps ? await Snaps.list().catch(() => []) : [];
      if (Snaps) syncRecordKeys(local);
      const rows = local.map(s => ({ ...s, kind: 'snap', here: true })), byId = new Map(rows.map(r => [r.id, r]));
      let cloudNote = '';
      if (sync && sync.info().configured) {
        try {
          const there = await sync.snaps(), ids = new Set(there.filter(c => c.kind === 'snap').map(c => c.id));
          for (const r of rows) r.cloud = ids.has(r.id);
          for (const c of there) {
            if (c.kind === 'snap' && byId.has(c.id)) continue;
            const m = c.meta || {}, d = c.kind === 'day' ? E.s2d(c.id) : null, own = c.kind !== 'snap';   // `own`: the service's own copies, of a day or an hour
            rows.push({ id: c.id, kind: c.kind, name: c.kind === 'day' ? `End of ${E.validDate(d) ? day(d) : c.id}` : c.kind === 'hour' ? 'End of the hour' : m.name || 'Kept version', at: m.savedAt || m.at || c.uploaded || '', auto: own || !!m.auto, why: m.why || '', plantings: m.plantings, waiting: m.waiting || 0, year: m.year || null, bytes: m.bytes || c.size, label: m.label || '', here: false, cloud: true });
          }
        } catch (error) { cloudNote = error.kind === 'offline' ? 'The cloud could not be reached, so only the versions on this device are listed.' : `The cloud’s versions could not be listed: ${error.message}`; }
      }
      rows.sort((a, b) => (String(a.at) < String(b.at) ? 1 : String(a.at) > String(b.at) ? -1 : String(a.id) < String(b.id) ? 1 : String(a.id) > String(b.id) ? -1 : 0));
      // Two devices can each keep a Plan of record for the same year: the newer stands on both, and any older one is shown under another name (#485).
      const seenRecord = new Set();
      for (const r of rows) {
        const yr = recordYearOf(r) || legacyRecordYearOf(r);
        if (!yr) continue;
        if (!seenRecord.has(yr)) {
          seenRecord.add(yr);
        } else {
          r.name = earlierRecordName(r, yr);
          if (r.why === 'record:' + yr) r.why = 'record-prior:' + yr;
        }
      }
      return { rows, cloudNote, available: !!Snaps && await Snaps.available() };
    }
    const snapshotText = row => (row.here ? Snaps.text(row.id) : sync.getSnap(row.kind, row.id));
    /** A plan's file taken apart, with what this device notes for itself about its own plan (when it was loaded, its photo) left as it is. */
    function openedCore(file, mine) {
      const own = (file.lrfNextKeep && file.lrfNextKeep.keep) || {}, { lrfNextKeep, ...rest } = file, note = {};
      IO.assertPlan(rest);
      const split = IO.split(rest);
      for (const key of Object.keys(mine)) if (!OWN_KEYS.includes(key)) note[key] = mine[key];
      for (const key of OWN_KEYS) if (own[key] != null) note[key] = own[key];
      return { attic: split.attic, core: tidy({ ...split.core, lrfNext: note }) };
    }
    /**
     * The plan open here gone back to a version as one step (js/merge.js, backTo): { plan: as it is now, back, attic, here, extras }. Null when
     * the version can only be opened as a whole plan: another farm's or year's, or one without the records kept beside the plan or with others.
     */
    async function wayBack(text) {
      const M = root.LRFMerge, plan = state.plan;
      try {
        const file = JSON.parse(text);
        if (!file.lrfNextKeep || file.lrfNextKeep.partial || !guard(file, 'snapshot').ok) return null;
        const { core: then, attic } = openedCore(file, plan.lrfNext || {}), here = await loadAttic(), extras = await loadExtras();
        if (!M.same(attic.rest || {}, here.rest || {}) || yearOf(plan) !== yearOf(then) || !(sameFarm(plan, then) || sharesPlanting(plan, then))) return null;
        const now = JSON.parse(JSON.stringify(plan)), back = M.backTo(then, now, { order: SL.DONE_ORDER });   // as a file holds it: an edit can leave a field that is there and says nothing
        return back.ok ? { plan, back, same: M.same(M.bare(back.plan), M.bare(now)), attic, here, extras } : null;
      } catch (_) { return null; }
    }
    /**
     * On a farm that saves itself, going back is a change like any other: the plan goes back to how it stood, as one step, so Undo takes it
     * back and the other devices join it. What was picked, sold, measured or sprayed since stays. @returns whether it is done.
     */
    async function goBack(row, text) {
      for (let turn = 0; turn < 4; turn++) {
        while (backupBusy || joinBusy) await (backupBusy || joinBusy);
        const way = await wayBack(text);
        if (!way) { toast('That version can’t be gone back to in one step any more, so nothing was changed.'); return false; }
        const { plan, back, attic, here, extras } = way;
        if (way.same) { toast(`The plan is already as it was at “${row.name}”.`); return true; }
        if (!wholeOf(await snapshot(`Before going back to “${row.name}”`, { why: 'back:' + contentKey(plan), quiet: true, plan }))) { toast('The plan as it is now could not be kept first, so nothing was changed.'); return false; }
        // the suppliers' pages of a variety that comes back come back with it
        const lost = Object.keys(attic.varieties || {}).filter(id => !(here.varieties || {})[id] && !extras.varieties[id]);
        if (lost.length) {
          for (const id of lost) extras.varieties[id] = attic.varieties[id];
          try { await shared.store.saveBlob('attic-new', JSON.stringify(extras)); } catch (_) { toast('The suppliers’ pages kept with that version could not be saved here, so nothing was changed.'); return false; }
        }
        if (elsewhere()) return refuse(elsewhere());
        if (state.plan !== plan || joinBusy || backupBusy) continue;   // changed meanwhile: what goes back is found again
        const step = goBackTo(`Went back to “${row.name}”`, back.plan, back.before), n = back.returned;
        toast(`The plan is as it was at “${row.name}”.${n ? ` ${UI.num(n)} harvest${n === 1 ? '' : 's'} taken back since ${n === 1 ? 'is' : 'are'} on record again.` : ''}`, { label: 'Undo', run: () => undo({ forStep: step }) });
        return true;
      }
      toast('The plan here kept changing, so nothing was put back. Try again.');
      return false;
    }
    /** Make the plan what it was at a snapshot. The plan as it is now is kept first. */
    async function restoreSnapshot(row, options = {}) {
      if (elsewhere()) return refuse(elsewhere());
      let text = null;
      try { text = await snapshotText(row); } catch (error) { toast(`That version could not be read: ${(error && error.message) || 'it is out of reach'}`); return false; }
      if (!text) { toast('That version is no longer kept.'); return false; }
      const own = savesItself(), step = own && !!(await wayBack(text));
      if (!options.asked) {
        const at = new Date(row.at), ok = await UI.confirm({ title: `Go back to “${row.name}”?`, body: `The plan becomes what it was ${Number.isFinite(+at) ? `on ${day(at)} at ${clock(row.at)}` : 'then'}${Number.isFinite(+row.plantings) ? `, with ${row.plantings} plantings` : ''}. The plan as it is now is kept first, so this can be taken back. ${step ? 'Harvests, sales and readings recorded since stay. Your other devices follow, and Undo takes it back.' : own ? 'The whole plan is opened, with that version’s own harvests, sales and readings. The undo list starts again.' : 'The undo list starts again.'}`, confirmLabel: 'Go back to it' });
        if (!ok) return false;
      }
      if (step) return goBack(row, text);
      const done = await importBackup(new File([text], `the version “${row.name}”`, { type: 'application/json' }), { exact: true, asked: true, quiet: true, why: `Before going back to “${row.name}”`, entry: 'snapshot' });
      if (!done) return false;
      const before = state.lastAuto;   // the plan as it was a moment ago, kept by importBackup
      if (options.asked) toast('Taken back: the plan is as it was before.');
      else toast(`The plan is as it was at “${row.name}”.`, before ? { label: 'Take it back', run: () => restoreSnapshot({ ...before, kind: 'snap', here: true }, { asked: true }) } : undefined);
      return true;
    }
    async function deleteSnapshot(row) {
      try {
        if (row.here && Snaps) await Snaps.remove(row.id);
        if (row.cloud && sync && sync.info().configured) await sync.dropSnap(row.kind, row.id);
      } catch (error) { toast(`It could not be deleted everywhere: ${(error && error.message) || 'the cloud is out of reach'}`); await refreshRecordKeys(); emit('snaps'); return false; }
      await refreshRecordKeys();
      emit('snaps');
      return true;
    }
    async function downloadSnapshot(row) {
      try {
        const text = await snapshotText(row);
        if (!text) throw new Error('it is no longer kept');
        const filename = `little-river-plan-${String(row.at).slice(0, 10)}-${String(row.name).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'snapshot'}.json`;
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = h('a', { href: url, download: filename });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        return true;
      } catch (error) { toast(`That version could not be downloaded: ${(error && error.message) || 'it is out of reach'}`); return false; }
    }

    // ───────────────────────────── cloud sync ─────────────────────────────
    // js/sync.js does the talking; this is what it may ask of the app.
    let photoMemo = { at: '', key: '' };
    const thumbList = () => { const all = Thumbs.all(); return (all instanceof Map ? Object.fromEntries(all) : all) || {}; };
    /** A fingerprint of the photos kept beside the plan, worked out again only when they have changed. Answers at once: js/sync.js asks in the turn a plan is swapped. */
    function extrasKey() {
      const mine = state.plan.lrfNext || {}, list = thumbList(), n = Object.keys(list).length, photo = (mine.mapImage && (mine.mapImage.sha256 || 'photo')) || 'none', at = `${photo}|${shared.thumbsRev}|${n}`;
      if (photoMemo.at !== at) {
        const text = JSON.stringify(list);
        let x = 2166136261;
        for (let i = 0; i < text.length; i++) x = Math.imul(x ^ text.charCodeAt(i), 16777619);
        photoMemo = { at, key: `${photo}|${n}|${(x >>> 0).toString(36)}` };
      }
      return photoMemo.key;
    }
    /** Photos that came from the cloud by themselves (another device added some): they replace the set kept here. The plan is not touched. */
    async function takePhotos({ image, thumbs }) {
      if (thumbs) {
        try {
          const kept = Thumbs.clean(JSON.parse(thumbs));
          state.keptThumbs = kept;
          Thumbs.set(kept);
          shared.thumbsRev++;
          refreshRemote();
          Thumbs.index(state.plan);
          if (shared.store.backend !== 'memory') await shared.store.saveBlob('thumbs', JSON.stringify(kept));
        } catch (_) { /* the ones here stay */ }
      }
      if (image && image.bytes) {
        showMapImage(image.bytes, image.mime);
        try { if (shared.store.backend !== 'memory') await shared.store.saveBlob('mapimage', toBase64(image.bytes)); } catch (_) { /* shown for this session */ }
        state.plan = { ...state.plan, lrfNext: { ...(state.plan.lrfNext || {}), mapImage: { mime: image.mime, sha256: image.sha256 } } };
        shared.store.save(state.plan);
      }
      emit('plan'); folderSoon();
    }
    // ───────────── another device's changes, taken in (js/sync.js says when and keeps the order; js/merge.js joins) ─────────────
    /**
     * Is something typed on the page that the plan has not been given yet? Drawing the page again would lose it: a form half
     * filled in, or a figure that waits for its button. It counts for as long as it is on the screen and says something else than
     * it did, wherever the cursor has gone, until the plan changes: what is still in its box after that is not lost by drawing.
     * A pick outside a form is given as it is made. A search, and the line to Scout, hold nothing the plan is owed.
     */
    const typed = new Set(), found = new WeakMap(), picked = el => el.matches('select, [type="checkbox"], [type="radio"], [type="range"]');
    const holds = el => (el.matches('[type="checkbox"], [type="radio"]') ? el.checked : el.value);
    const halfTyped = () => [...typed].some(el => el.getClientRects().length && holds(el) !== found.get(el));
    const boxOf = e => (e.target instanceof Element && e.target.matches('input, textarea, select') && !e.target.matches('[type="search"], [aria-label^="Find"], dialog *, #pbar *') ? e.target : null);
    root.addEventListener('focusin', e => { const el = boxOf(e); if (el && !typed.has(el)) found.set(el, holds(el)); }, true);
    root.addEventListener('input', e => { const el = boxOf(e); if (el && (el.form || !picked(el))) typed.add(el); }, true);
    on('plan', () => typed.clear());
    /** May another device's plan or changes be taken in now? Not in the middle of a drag or of typing, with a window open (but the one for syncing, which shows it), or within a moment of a change, a key or a press. */
    const idle = () => !document.body.classList.contains('dragging') && !document.querySelector('.np-map[data-hold]') && !document.querySelector('dialog[open]:not(#syncDlg)') && !halfTyped() && Date.now() - shared.lastTouch >= 1500;
    for (const type of ['keydown', 'input', 'pointerdown']) root.addEventListener(type, () => { shared.lastTouch = Date.now(); }, true);
    /** Pairs of plantings booked on the same ground at the same time, as the overview counts them. */
    function bookedTwice(eng) { const set = new Set(); for (const p of eng.plan.plantings) { const r = eng.calc(p); if (r) for (const o of eng.conflicts(p, r)) if (!o.rest) set.add([p.id, o.p.id].sort().join('|')); } return set.size; }
    /**
     * Join the plan here with the plan the cloud holds, from the plan the two started from, and take the result in: the plan that
     * was here is kept first (or nothing happens), the joined plan is saved in this browser (or nothing happens), and only then
     * is it the plan open here. Undo, and what is selected, are kept. What js/sync.js is told: see its `host.join`.
     */
    let joinBusy = null;   // while a join is writing: a whole plan is not loaded over it (importBackup waits), so the two never write the plan's records in turn
    async function joinPlans(startText, theirsText, o = {}) {
      while (joinBusy) await joinBusy;
      let done;
      joinBusy = new Promise(resolve => { done = resolve; });
      try { return await joinPlansNow(startText, theirsText, o); } finally { joinBusy = null; done(); }
    }
    async function joinPlansNow(startText, theirsText, o = {}) {
      const Merge = root.LRFMerge;
      if (!Merge || !Merge.joinTexts || elsewhere() || isSample() || state.unreadable) return { ok: false, why: '' };
      // The records the planner does not edit are part of the plan's file. If they cannot be read now, the file made below would
      // lack them, and the join would take that for this device having removed them: nothing is joined.
      try { await loadAttic(); if (!state.extras && shared.store.backend !== 'memory') await shared.store.loadBlob('attic-new'); await loadExtras(); } catch (error) { return { ok: false, why: `The records kept beside the plan could not be read (${(error && error.message) || 'the browser refused'}), so nothing was joined.` }; }
      const loads = shared.planLoads, loaded = () => (shared.planLoads !== loads ? { ok: false, why: 'A whole plan was loaded here while the two were being joined. Whole plans are not joined.' } : null);
      for (let turn = 0; turn < 4; turn++) {
        if (loaded()) return { ...loaded(), apart: true };   // the plan open now does not come from the plan the two devices shared
        const plan = state.plan, made = await planText(plan);
        if (state.plan !== plan) continue;   // changed while its text was made: join the plan as it stands now
        const r = Merge.joinTexts(startText, made.text, theirsText, { order: SL.DONE_ORDER });
        if (!r.ok) return { ok: false, apart: true, why: r.why };
        // the cloud's plan says nothing the plan here does not (it was sent again as it was, or with only its sender's own notes changed): there is nothing to take in
        if (r.same && !r.taken.any) return { ok: true, same: true, key: contentKey(plan), taken: r.taken, report: r.report, twice: 0 };
        let core, attic, same = r.same;
        try {
          ({ core, attic } = openedCore(JSON.parse(r.text), plan.lrfNext || {}));
          // extra trays follow the kitchens, which the other device may have changed: worked out again, the plan is no longer the cloud's and is sent
          const settled = root.LRFTrays.settle(core, { today: E.d2s(new Date()), records: { harvests: attic.rest.harvests, fieldRecords: attic.rest.fieldRecords } });
          if (settled !== core) { core = settled; same = false; }
        } catch (error) { return { ok: false, apart: true, why: `The joined plan could not be opened (${(error && error.message) || 'unreadable'}).` }; }
        // The first join of a device that was never asked: its plan is kept by name too, and goes to the cloud. Found again by its content when this is tried again.
        if (o.first && !wholeOf(await snapshot(`Before joining plans from two devices, ${day(new Date())}`, { why: 'first-join:' + contentKey(plan), quiet: true, plan }))) return { ok: false, why: 'The plan here could not be kept first (this browser gives the page no room for earlier versions), so nothing was taken in.' };
        const before = await snapshot(`Before taking in changes from ${o.from || 'another device'}`, { auto: true, join: true, plan });
        if (!before) return { ok: false, why: 'The plan here could not be kept first (this browser gives the page no room for earlier versions), so nothing was taken in.' };
        if (state.plan !== plan) continue;
        if (!idle()) return { ok: false, later: true, why: '' };   // a window was opened or a drag begun during the wait: at the next pause
        // The records the planner does not edit travel in the plan's file: where the joined file's differ from the ones kept here, they are kept first.
        // They are written before the plan, and put back as they were if the plan is then not saved or not swapped in: neither
        // a joined plan beside the old records nor the old plan beside the joined records is left behind.
        let newAttic = false, since = null, putBack = async () => true;
        try {
          const had = await loadAttic().catch(() => emptyAttic()), extras = await loadExtras(), text = JSON.stringify(attic);
          newAttic = text !== JSON.stringify({ ...had, varieties: { ...(had.varieties || {}), ...extras.varieties } });   // an attic the join left empty is a change too: kept, or the record the other device took out would come back from here
          if (newAttic && shared.store.backend !== 'memory') {
            const wasAttic = await shared.store.loadBlob('attic'), wasNew = await shared.store.loadBlob('attic-new');   // a read that fails stops the join here, before anything is written: it is never taken for "nothing was kept"
            putBack = async () => { try { if (wasAttic) await shared.store.saveBlob('attic', wasAttic); else await shared.store.clearBlob('attic'); if (wasNew) await shared.store.saveBlob('attic-new', wasNew); else await shared.store.clearBlob('attic-new'); return true; } catch (_) { return false; } };
            // What was kept since the plan was loaded ('attic-new') is read over the records above. It is set to what the join decided for the same
            // varieties, before anything else is written, and is not cleared: whichever of these writes a closed page or a refusing browser leaves
            // undone, what is read beside the plan is the joined record, never the one from before the join over it; and no clearing is left on its
            // way to take out a page record kept just after.
            since = { ...extras, varieties: Object.fromEntries(Object.keys(extras.varieties || {}).filter(id => attic.varieties && attic.varieties[id] !== undefined).map(id => [id, attic.varieties[id]])) };
            if (wasNew) await shared.store.saveBlob('attic-new', JSON.stringify(since));
            await shared.store.saveBlob('attic', text); core = { ...core, lrfNext: { ...core.lrfNext, attic: 'cloud' } };
          }
        } catch (error) { await putBack(); return { ok: false, stop: true, why: 'The records kept beside the plan could not be saved in this browser, so nothing was taken in.' }; }
        const lost = { ok: false, stop: true, why: 'The records kept beside the plan could not be put back as they were after a joined plan was not saved. Download a copy now, under Take a copy on the farm’s page.' };
        if (state.plan !== plan) { if (!(await putBack())) return lost; continue; }
        try { await shared.store.saveNow(core); }
        catch (error) { shared.store.save(state.plan); if (!(await putBack())) return lost; return { ok: false, stop: true, why: `The joined plan could not be saved in this browser (${(error && error.message) || 'the browser refused'}), so nothing was taken in.` }; }
        if (state.plan !== plan) { shared.store.save(state.plan); if (!(await putBack())) return lost; continue; }   // changed during the save: what is stored follows the plan open here, and the two are joined again
        if (loaded() || !idle()) { shared.store.save(state.plan); if (!(await putBack())) return lost; return (loaded() && { ...loaded(), apart: true }) || { ok: false, later: true, why: '' }; }   // asked once more before the plan is swapped: nothing is open over a record that is about to change
        const twiceBefore = bookedTwice(state.engine);
        state.plan = core; if (newAttic) { state.attic = attic; state.extras = since || emptyExtras(); }
        state.redo.length = 0; state.last = null;
        for (const step of state.undo) step.joined = true;   // made before these changes came in: its Undo has the extra trays worked out again (js/app.js, extrasSettled)
        rebuild(); Thumbs.index(state.plan);
        const selGone = selectionGone();
        if (selGone) {
          state.sel = null;
          delete document.body.dataset.sel;
        }
        folderSoon();
        emit('plan');
        if (selGone) emit('sel');
        return { ok: true, same, key: contentKey(core), taken: r.taken, report: r.report, kept: !!o.first, twice: Math.max(0, bookedTwice(state.engine) - twiceBefore) };
      }
      return { ok: false, why: 'The plan here kept changing while the two were being joined. It is tried again at the next look.' };
    }
    /** A version of the whole plan, or null: one kept while the records beside the plan were out of reach lacks them. */
    const wholeOf = record => (record && !isPartialKey(record.key) ? record : null);
    /** The plan open here, kept whole as a version named for this device, because it can't be joined with the cloud's. @returns its name, or null. */
    async function setAside() {
      const plan = state.plan, record = wholeOf(await snapshot(`${syncInfo().label || 'This device'}, not joined, ${day(new Date())}`, { why: 'aside:' + contentKey(plan), quiet: true, plan }));
      return record && record.name;
    }
    const WORDS = { seedInventory: 'seed on hand', assumptions: 'the assumptions', beds: 'the layout', gardens: 'the layout', map: 'the layout', containers: 'the layout', varieties: 'the crop library', crops: 'the crop library', cropUnits: 'the crop library',
      nursery: 'the nursery', liveTrayPlans: 'tray demand', settings: 'the farm’s settings', customers: 'customers', planningPreferences: 'planning settings', 'own.waiting': 'what waits to be placed', 'own.runs': 'successions', 'own.supplies': 'supplies', 'own.waterFeed': 'water and feed', 'own.harvestEntries': 'harvest records', 'own.pickedTwice': 'harvest records', 'own.houses': 'greenhouse equipment', 'own.sales': 'sales', 'own.saleItems': 'the items sold', 'own.saleBuyers': 'the names of buyers', 'own.saleApart': 'the crops not compared with last year', 'own.buyerDemand': 'buyer demand', 'own.crew': 'what the crew sent', 'own.kitchenAnswers': 'answers to kitchens' };
    /** What was taken in, as a line: "1 sowing recorded, 2 plantings changed". */
    function takenLine(t) {
      const parts = [], n = (count, one, many) => `${UI.num(count)} ${count === 1 ? one : many}`;
      if (!t) return '';
      for (const [kind, count] of Object.entries(t.recorded || {})) { const w = SL.DONE_WORD[kind] || 'job'; parts.push(`${n(count, w, w + 's')} recorded`); }
      for (const [kind, count] of Object.entries(t.takenBack || {})) { const w = SL.DONE_WORD[kind] || 'job'; parts.push(`${n(count, w, w + 's')} taken back`); }
      if (t.added) parts.push(`${n(t.added, 'planting', 'plantings')} added`);
      if (t.removed) parts.push(`${n(t.removed, 'planting', 'plantings')} taken out`);
      if (t.changed) parts.push(`${n(t.changed, 'planting', 'plantings')} changed`);
      const worked = Object.keys(t.recorded || {}).length || Object.keys(t.takenBack || {}).length;
      const other = [...new Set((t.lists || []).filter(k => k !== 'own.notes' && !(['seedInventory', 'own.crew'].includes(k) && worked)).map(k => WORDS[k] || (k.startsWith('own.') ? 'the planner’s notes' : 'other records')))];
      if (other.length) parts.push(`changes to ${other.join(', ')}`);
      return parts.join(', ');
    }
    /** One harvest that a join could not keep as each device left it, as the Cloud sync window says it; null where it is no single harvest. */
    function harvestSaid(x) {
      const on = r => (E.validDate(E.s2d(r.date)) ? UI.day(E.s2d(r.date)) : r.date), place = r => [r.name, UI.bedSaid(r.space)].filter(Boolean).join(', ');
      if (x.kind === 'kept') {
        const r = ((state.plan.lrfNext || {}).harvestEntries || []).find(y => y.id === x.id);
        return r ? { what: place(r), where: `harvest, ${on(r)}`, note: x.removedBy === 'mine' ? 'Taken back here and corrected on the other device: it stays, as corrected.' : 'Taken back on the other device and corrected here: it stays, as corrected.' } : null;
      }
      if (x.kind !== 'same-box' || ![x.mine, x.theirs].every(r => r && r.unit)) return null;
      const said = r => `${UI.num(r.marketable, 3)} marketable, ${UI.num(r.culls, 3)} culls`;
      return { what: place(x.theirs), where: `harvest, ${on(x.theirs)}, in ${x.theirs.unit}`, theirs: said(x.theirs), mine: said(x.mine), item: null };
    }
    /** What the last join could not keep as each device left it, for the Cloud sync window: one row a thing, with "Use mine" where this device's value can be put back by one change. */
    function differed(report) {
      const rows = [], keep = new Set(), items = ((report && report.items) || []).filter(x => !(Array.isArray(x.path) && x.path[0] === 'lrfNext'));   // a file says the planner's own record twice: once is enough
      const eng = state.engine, plantingName = id => { const p = eng.planting(id); return p ? `${cropLabel(p)}${eng.bedOf(p.bedId) ? ', ' + bedLabel(eng.bedOf(p.bedId)) : ''}` : 'a planting no longer in the plan'; };
      const short = v => { const text = v === undefined ? 'nothing' : typeof v === 'string' ? `“${v}”` : JSON.stringify(v); return text.length > 90 ? text.slice(0, 88) + '…' : text; };
      for (const x of items) {
        const path = Array.isArray(x.path) ? x.path : [], top = path[0] === 'lrfNextKeep' ? 'own.' + path[2] : path[0], id = String(path[1] || '').startsWith('#') ? path[1].slice(1) : x.id;
        const what = top === 'plantings' ? plantingName(id) : WORDS[top] || 'the plan';
        const key = JSON.stringify([x.kind, path, x.what]);
        if (keep.has(key)) continue; keep.add(key);
        const pick = top === 'own.harvestEntries' && harvestSaid(x), said = rows.length;
        if (pick) rows.push(pick);
        else if (x.kind === 'same-box') rows.push({ what, where: path.slice(top === 'plantings' ? 2 : 1).filter(s => !String(s).startsWith('#')).join(' · ') || 'the whole record', theirs: short(x.theirs), mine: short(x.mine), item: usable(x) ? x : null });
        else if (x.kind === 'move-not-applied') {
          if (x.what === 'tray-demand') rows.push({ what, where: 'its tray demand', note: x.whose === 'mine' ? 'This batch was sown on the other device, so the demand changes made here were not applied to it.' : 'This batch was sown here, so the demand changes made on the other device were not applied to it.' });
          else rows.push({ what, where: x.what === 'day' ? 'its day' : 'its place', note: x.whose === 'mine' ? 'Work was recorded on it on the other device, so the move made here was not applied.' : 'Work was recorded on it here, so the move made on the other device was not applied.' });
        }
        else if (x.kind === 'recorded-twice') rows.push({ what: plantingName(x.id), where: SL.DONE_WORD[x.job] || x.job, note: `Recorded on both devices${x.theirs ? ` (there on ${x.theirs}${x.mine ? `, here on ${x.mine}` : ''})` : ''}: the other device’s record stands, and seed was drawn once.` });
        else if (x.kind === 'failed-before-work') rows.push({ what: plantingName(x.id), where: x.whose === 'mine' ? 'marked failed' : SL.DONE_WORD[x.job] || x.job, note: x.whose === 'mine'
          ? `Marked failed here on ${x.on}, and ${SL.DONE_WORD[x.job] || x.job} on ${x.work} on the other device: the other device’s record stands, so it is not marked failed. Mark it again if it failed after that.`
          : `Marked failed on the other device on ${x.on}, and ${SL.DONE_WORD[x.job] || x.job} here on ${x.work}: the mark stands, so the work recorded here was not kept.` });
        else if (x.kind === 'kept') rows.push({ what, where: 'kept', note: x.removedBy === 'mine' ? 'Taken out here and changed on the other device: it stays, as changed.' : 'Taken out on the other device and changed here: it stays, as changed.' });
        else if (x.kind === 'seed-short') rows.push({ what: 'seed on hand', where: 'a lot ran short', note: `The two devices together drew ${UI.num(x.short)} more than the lot held. The lot is at zero, and that seed is counted as used without a counted lot.` });
        else if (x.kind === 'placed-and-waiting') rows.push({ what: plantingName(x.id), where: 'placed', note: 'Put on a bed on one device and changed while it waited on the other: it is on its bed.' });
        else if (x.kind === 'tray-batches') rows.push({ what: 'tray demand', where: 'weekly batches', note: x.whose === 'mine' ? 'A demand plan changed here was taken out on the other device: it stays as it is here, with its weekly batches.' : `A demand plan changed on both devices, or taken out here and changed there: the other device’s stands, with its weekly batches${(x.dropped || []).length ? ` (${UI.num(x.dropped.length)} made here went)` : ''}${(x.reset || []).length ? ` (${UI.num(x.reset.length)} changed here ${x.reset.length === 1 ? 'is' : 'are'} as the other device has ${x.reset.length === 1 ? 'it' : 'them'})` : ''}.` });
        else if (x.kind === 'tray-batch-twice') rows.push({ what: plantingName(x.id), where: 'one week of tray demand', note: x.conflict ? 'Each device made this week’s batch and recorded work on its own: both are kept, so the week shows twice the trays. Take the work back on the one that is not the true record, and remove it.' : 'Each device made this week’s batch: one is kept, the one with work recorded on it.' });
        else if (x.kind === 'picked-twice' && x.held) continue;   // asked in Loose ends, with its two answers
        else if (x.kind === 'picked-twice') {
          // each side's amounts as the harvest sheet says them, to the sheet's three places: the two may differ only in culls, by a tenth of a pound, or only in the rows picked
          const amounts = list => (list || []).map(a => `${UI.num(a.marketable, 3)} marketable, ${UI.num(a.culls, 3)} culls`).join(' and '), on = E.validDate(E.s2d(x.date)) ? UI.day(E.s2d(x.date)) : x.date;
          const here = amounts(x.mine), there = amounts(x.theirs), how = here === there ? `the same amounts in ${x.unit} (${here}) from different rows` : `different amounts in ${x.unit} (here ${here}; there ${there})`;
          rows.push({ what: plantingName(x.plantingId), where: `harvest, ${on}`, note: x.conflict
            ? `Recorded on both devices with ${how}: both are kept. If they are one picking, take one back under Tasks, Record harvest.`
            : 'Recorded on both devices with the same amounts: counted once. If they were two pickings, record the second again.' });
        }
        else if (x.kind === 'sowing-of-removed-planting') rows.push({ what: 'seed on hand', where: 'a sowing', note: 'A planting was sown on one device and then taken out there, and kept on the other: its seed stays used. If both devices recorded that one sowing, count the lot by hand.' });
        // what tells this row from another, and for a value, what stands in the plan now
        if (rows.length > said) Object.assign(rows[said], { key }, x.kind === 'same-box' ? { path, keys: x.keys, stands: plain(valueAt(path, x.keys)) } : null);
      }
      return rows;
    }
    const plain = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
    /** What the plan open here has at a report's `path`: '#id' finds a record of a list; `keys` are keys of the last record, read together. */
    function valueAt(path, keys) {
      const own = path[0] === 'lrfNextKeep', way = own ? path.slice(2) : path;
      let node = own ? state.plan.lrfNext : state.plan;
      for (const seg of keys ? way.slice(0, -1) : way) {
        if (node == null) return undefined;
        node = Array.isArray(node) ? node.find(x => x && String(x.id) === String(seg).slice(1)) : node[seg];
      }
      return keys && node ? Object.fromEntries(keys.filter(k => node[k] !== undefined).map(k => [k, node[k]])) : node;
    }
    // On a farm that saves itself, what two devices said differently waits in Loose ends for as long as it takes. It is kept in this browser and not in
    // the plan: the values set aside are this device's.
    const APART = 'lrf-next:apart', APART_MOST = 200;
    const savesItself = () => (sync ? !!sync.info().itself : syncNote().itself >= 1);
    /** A row as the plan stands now: open, or put back; null once the thing has been changed since, when neither value is the question any more. */
    function rowNow(r) {
      if (!r.path) return r;
      const now = plain(valueAt(r.path, r.keys)), same = root.LRFMerge.same;
      if (same(now, r.stands)) return r;
      return r.item && same(now, plain(r.item.mine)) ? { ...r, item: null, used: true } : null;
    }
    /** What was last taken in, with the rows not settled yet; null when nothing was. */
    function joined() {
      const j = state.joined;
      if (j && j.url && j.url !== syncInfo().url) return null;   // of the farm this browser was signed in to before
      return j && savesItself() ? { ...j, rows: j.rows.map(rowNow).filter(Boolean) } : j || null;
    }
    function keepApart() {
      if (elsewhere() || !savesItself()) return;
      const rows = joined().rows.filter(r => !r.used);
      try {
        if (rows.length) root.localStorage.setItem(APART, JSON.stringify({ url: syncInfo().url, rows }));
        else root.localStorage.removeItem(APART);
      } catch (_) { /* told while the page is open; the plan from before each join is under Earlier versions */ }
    }
    function readApart() {
      try {
        const kept = JSON.parse(root.localStorage.getItem(APART) || 'null');
        if (!kept || kept.url !== syncInfo().url || !kept.rows.length) return;
        state.joined = { url: kept.url, from: kept.rows[0].from, at: kept.rows[0].at, line: '', rows: kept.rows, twice: 0 };
        emit('joined');
      } catch (_) { /* none that can be read */ }
    }
    /** The rows of one taking-in, over those still open from before it: the newest first, and one row a thing. */
    function addApart(fresh, note) {
      const rows = fresh.map(r => ({ ...r, from: note.from, at: note.at })), had = savesItself() && joined() ? joined().rows.filter(r => !r.used && !rows.some(x => x.key === r.key)) : [];
      state.joined = { ...note, url: savesItself() ? syncInfo().url : '', rows: [...rows, ...had].slice(0, APART_MOST) };
      keepApart();
      emit('joined');
    }
    function doneJoined() {
      state.joined = null;
      if (!elsewhere()) try { root.localStorage.removeItem(APART); } catch (_) { /* nothing was kept */ }
      emit('joined');
    }
    /** Can this device's value be put back by one change? A box, or keys read together, of a planting, a bed, a garden, a variety, a crop, the assumptions, the settings or the nursery. */
    function usable(x) {
      const p = x.path || [], top = p[0];
      if (['plantings', 'beds', 'gardens', 'varieties', 'crops'].includes(top)) return String(p[1] || '').startsWith('#') && p.length >= 3;
      return ['assumptions', 'settings', 'nursery'].includes(top) && p.length >= 2;
    }
    /** `value` put at `path` in a copy of `node`: '#id' finds a record of a list; `keys` are keys of the last record, set (or taken away) together. */
    function putAt(node, path, i, value, keys) {
      if (i === path.length - (keys ? 1 : 0)) { if (!keys) return value; const out = { ...node }; for (const k of keys) { if (value && value[k] !== undefined) out[k] = value[k]; else delete out[k]; } return out; }
      const seg = path[i];
      if (Array.isArray(node)) { const id = String(seg).slice(1); if (!node.some(x => x && String(x.id) === id)) throw new Error('That record is no longer in the plan.'); return node.map(x => (x && String(x.id) === id ? putAt(x, path, i + 1, value, keys) : x)); }
      const out = { ...(node || {}) }, next = putAt(out[seg], path, i + 1, value, keys);
      if (next === undefined) delete out[seg]; else out[seg] = next;
      return out;
    }
    /** "Use mine": this device's value put back over the other device's, as one change of its own (undone like any other, and sent on). */
    function useMine(x) {
      if (!x || !usable(x)) return false;
      const top = x.path[0], kinds = { beds: 'bed', gardens: 'garden', varieties: 'variety', crops: 'crop' };
      let ops;
      try {
        const after = putAt(state.plan[top], x.path, 1, x.mine, Array.isArray(x.keys) ? x.keys : null);
        if (Array.isArray(state.plan[top])) { const id = String(x.path[1]).slice(1), was = state.plan[top].find(r => String(r.id) === id), now = after.find(r => String(r.id) === id); ops = [{ ...(kinds[top] ? { kind: kinds[top] } : {}), before: was, after: now }]; }
        else ops = [{ kind: top === 'assumptions' ? 'assume' : top, before: state.plan[top], after }];
      } catch (error) { return refuse(error.message); }
      const done = commit('Used this device’s value', ops);
      if (done && savesItself()) emit('joined');   // told by what the plan says now, so an Undo opens the row again
      else if (done && state.joined) { state.joined = { ...state.joined, rows: state.joined.rows.map(r => (r.item === x ? { ...r, item: null, used: true } : r)) }; emit('joined'); }
      return done;
    }
    /** js/sync.js says changes were taken in: said once in a toast, and kept for the Cloud sync window while anything in it could not be kept as left. */
    function sayTaken(info) {
      const who = info.from || 'another device', line = takenLine(info.taken), rows = differed(info.report), twice = info.twice || 0;
      addApart(rows, { from: who, at: Date.now(), line, twice });
      const twicePicked = ((info.report && info.report.items) || []).filter(x => x.held && x.path[0] !== 'lrfNext').length;
      const tail = `${twicePicked ? ` ${UI.num(twicePicked)} harvest${twicePicked === 1 ? ' was' : 's were'} recorded on both devices and counted once: see Loose ends.` : ''}${rows.length ? ` ${UI.num(rows.length)} thing${rows.length === 1 ? ' was' : 's were'} changed on both devices: see ${savesItself() ? 'Loose ends' : 'what differed'}.` : ''}${twice ? ` ${UI.num(twice)} more to settle: ground is booked twice.` : ''}`;
      if (line || rows.length || twice || twicePicked) toast(`Taken in from ${who}${line ? `: ${line}` : ''}.${tail}`);
    }
    /** js/sync.js says the plan here could not be joined: the cloud's is open, and this device's is kept as a version of that name. */
    function sayAside(info) {
      const who = info.from || 'another device';
      addApart([{ key: 'aside:' + info.name, what: 'This device’s whole plan', where: 'kept as an earlier version', note: `The two could not be joined, so the plan from ${who} is open. This device’s own is “${info.name}”.`, version: true }], { from: who, at: Date.now(), line: '', twice: 0 });
      toast(`The plan from ${who} is open here. This device’s changes could not be joined with it, so they are kept as an earlier version: see Loose ends.`);
    }
    /** Whether the plan open here is as far on as it can be known to be: with a cloud, once it has been looked at since the week began, or can't be; not while the plan folder holds another. */
    function upToDate() {
      if (folderInfo().conflict) return false;
      if (!sync) return !cloudMayHoldPlan();
      const c = sync.info();
      if (!c.configured) return true;
      if (c.busy || c.first) return false;
      return c.status === 'in-step' ? E.d2s(new Date(c.checkedAt)) >= E.d2s(root.LRFForecast.monday(new Date())) : ['waiting', 'signin', 'error', 'conflict'].includes(c.status);
    }
    let forecastSoon = 0;
    /**
     * What the Forecast says this week, kept once, at the first quiet moment with the plan open (js/forecastlog.js). It is no change of the
     * grower's: no step to undo, and nothing is sent or written to the plan folder for it, where another device would have to ask which plan to
     * keep. It goes there with the next change. A change made before that moment brings it along (js/app.js, adopt).
     */
    function keepForecast() {
      if (forecastSoon || !state.ready || !root.LRFForecastLog.owed((state.plan.lrfNext || {}).waterFeed, new Date()) || !upToDate()) return;
      forecastSoon = root.setTimeout(() => {
        forecastSoon = 0;
        if (!idle() || joinBusy || backupBusy || !upToDate()) return keepForecast();
        const plan = withForecasts(state.plan);
        if (plan === state.plan) return;
        state.plan.lrfNext = plan.lrfNext;   // in the very plan that is open: a box or a draft opened on it is still of this plan, and what is typed there is taken
        shared.store.save(state.plan);
      }, 2000);
    }
    let asksSoon = 0;
    /**
     * What kitchens ask for, kept week by week (js/asklog.js), once their plans have been read. It is saved as the forecast is, above: in the open
     * plan, no step to undo, and sent with the next change. read() gives the kitchens as js/kitchenasks.js reads them, or null; `at` is when their
     * plans were read. A reading that finds no quiet moment before its day is over is left to the next.
     */
    function keepAsks(read, at) {
      root.clearTimeout(asksSoon);
      const now = new Date(at);
      if (!mayNote() || E.d2s(now) !== E.d2s(new Date())) return;
      if (!idle() || joinBusy || backupBusy || !upToDate()) { asksSoon = root.setTimeout(() => keepAsks(read, at), 2000); return; }
      const { plan, engine: eng } = state, was = (plan.lrfNext || {}).waterFeed, Log = root.LRFAskLog, model = root.LRFForecast.kept(eng, { use: 'commercial' });
      let weeks = null;
      try { const kitchens = read(); weeks = kitchens && Log.rowsOf(kitchens, { plan, eng, model, now, book: was }); } catch (_) { /* asks that cannot be worked out never stand in the way of the Kitchens page: the record stays as it was */ }
      if (!weeks) return;
      const book = Log.keep(was, weeks, { now, year: model.year });
      if (book === was) return;
      plan.lrfNext = { ...(plan.lrfNext || {}), waterFeed: book };
      shared.store.save(plan);
    }
    on('plan', keepForecast);
    on('sync', keepForecast);
    on('folder', keepForecast);
    function startSync(photosReady) {
      if (!Sync || sync || (root.LRFPutAway && root.LRFPutAway.on)) return;   // a practice copy is never synced (js/putaway.js)
      let lastJoin = null;
      sync = Sync.create({
        idle, join: async (start, theirs, o) => { lastJoin = await joinPlans(start, theirs, o); return lastJoin; }, taken: info => sayTaken({ ...info, twice: lastJoin && lastJoin.twice }), aside: setAside, asided: sayAside,
        mode: () => (state.unreadable || elsewhere() ? 'held' : isSample() ? 'sample' : 'plan'),   // a window that only shows the plan sends and opens nothing by itself
        stored: () => (shared.store.backend === 'device' ? { n: shared.store.count, ok: !shared.store.pending } : null), readOnly: () => !!elsewhere(),
        opened: () => openedAt(state.plan), key: () => contentKey(), keyBefore: () => contentKey(state.plan, true),
        payload: async () => { const plan = state.plan, key = contentKey(plan), made = await planText(plan); return { ...made, key, plantings: plan.plantings.length, waiting: ((plan.lrfNext || {}).waiting || []).length, year: planYear() }; },
        extrasKey, extras: () => photoFiles(), photos: takePhotos,
        open: (text, o = {}) => loadBackup(new File([text], o.from || 'the cloud', { type: 'application/json' }), { exact: true, asked: true, quiet: true, why: o.why, may: o.may, older: o.older, image: o.image, thumbs: o.thumbs, sentThumbs: o.sentThumbs, sameMap: o.sameMap, entry: 'cloud' }),
        loads: () => shared.planLoads, device: () => (Folder ? Folder.device() : 'd-session'), say: message => toast(message),
        crew: {
          upTo: () => root.LRFCrewTake.upTo(state.plan),
          since: crewSince,
          take: takeCrew,
          copies: () => root.LRFCrew.copies(),
          ready: () => root.LRFCrew.ready()
        },
        farmday: root.LRFFarmDay,
        waterings: () => root.LRFWaterFeed.historyRows((state.plan.lrfNext || {}).waterFeed)
      });
      sync.on(info => { if (statusNow) showStatus(statusNow); emit('sync'); if (info.status === 'in-step') flushSnapshots(); });
      readApart();
      // the photos are counted into what is sent: wait until the ones kept here have been read
      Promise.resolve(photosReady).catch(() => {}).then(() => sync.start());
    }
    const syncInfo = () => (sync ? sync.info() : { supported: false, configured: false, status: 'off', url: '', label: '', paused: null });

    // Browser storage running out (js/store.js): said once a session as the plan nears the room a browser gives a site, and once
    // when a save is refused for room, with the way out. Not a standing notice (DESIGN.md rule 1).
    let roomSaid = false, fullSaid = false;
    function roomNote(info) {
      if (!shared.store || savesItself()) return;   // there the larger store takes over, and the bar's line says when neither has room
      if (info.state === 'error' && info.detail === shared.store.full) {
        if (fullSaid) return;
        fullSaid = true;
        toast(info.detail, { label: 'Download a copy', run: () => exportBackup() });
        return;
      }
      if (info.state !== 'saved' || info.backend !== 'device' || roomSaid || !(info.size > shared.store.room)) return;
      roomSaid = true;
      const millions = Math.round(info.size / 1e5) / 10;
      toast(`This browser may be close to full: the plan takes ${millions} million characters, and some browsers keep no more than about 2.5 million. Download a copy, then keep the plan in a folder or in the cloud.`, { label: 'Download a copy', run: () => exportBackup() });
    }
    /** The save indicator status reflected by the store itself: never reports "saved" while failing, pending, held or memory-only. */
    function storeStatus() {
      const st = shared.store;
      if (!st) return { backend: 'memory', state: 'unsaved' };
      if (st.held) return { backend: st.backend, state: 'held', detail: (state.unreadable && state.unreadable.why) || '' };
      if (st.backend === 'memory') return { backend: 'memory', state: 'unsaved' };
      if (st.failing) return { backend: st.backend, state: 'error', detail: st.failing };
      if (st.pending) return { backend: st.backend, state: 'pending' };
      return { backend: st.backend, state: isSample() ? 'sample' : 'saved' };
    }
    function refreshStatus() {
      showStatus(storeStatus());
    }
    /**
     * On a farm that saves itself the bar says three things: nothing, a calm line while the cloud can't be reached, and an orange one with one key
     * when something needs the grower. Null where the words are today's own: a stored plan that would not open, and a cloud that holds another plan.
     * "isn’t saved" is said only of what this device could not store, and "kept on this device" only of what it has.
     */
    const DAY = 24 * 3600 * 1000;
    let unreached = false;   // the cloud's last answer was none; a new try leaves it so until it is answered
    function ownLine(info) {
      const c = syncInfo(), st = storeStatus(), store = shared.store;
      if (c.status === 'waiting' || c.status === 'error') unreached = true;
      else if (!['checking', 'sending', 'receiving'].includes(c.status)) unreached = false;
      if (info.state === 'held' || st.state === 'held') return null;
      if (elsewhere()) return { quiet: true };   // the strip across the page says it, with its key
      if (store && !isSample() && info.state !== 'loading' && (store.failing || st.backend === 'memory')) {
        const sent = !!sync && sync.inStep();
        return { text: sent ? 'Your last change isn’t saved on this device' : 'Your last change isn’t saved', short: 'Not saved', key: 'Save it', title: sent ? 'It is in your account. This device has no room for it, or could not write it.' : 'This device has no room for it, or could not write it.' };
      }
      if (c.status === 'conflict') return null;
      if (c.status === 'signin') return { text: 'You’re signed out here', short: 'Signed out', key: 'Sign in', ask: 'cloud', title: 'What you change stays on this device until you sign in.' };
      if (c.unfit && !isSample()) return { text: 'Another device’s changes aren’t saved here', short: 'Not saved here', key: 'Try again', title: c.error };
      const kept = st.state === 'saved' ? ' · kept on this device' : '';
      if (c.paused !== null) return { text: `${c.paused ? `${c.paused} paused this farm` : 'This farm is paused'}${kept}`, short: 'Paused', title: c.error };
      if (!unreached || isSample()) return { quiet: true };
      if (Date.now() - Date.parse(c.failedAt || '') >= DAY) return { text: `Not reaching your account${kept}`, short: 'Not sent', key: 'Try again', title: c.error || 'It has not answered for a day.' };
      return { text: `No signal${kept}`, title: 'What you change is sent when there is a connection.' };
    }
    function showStatus(info) {
      const el = document.getElementById('saveState');
      if (!el) return;
      const { crew } = root.LRFApp;
      if (crew) {
        const { text, state: look, title } = crew.line();
        sayStatus(el, text, look, title, '', false);
        return;
      }
      if (shared.store && info.state === 'saved') {
        const real = storeStatus();
        if (real.state !== 'saved' && real.state !== 'sample') info = real;
      }
      statusNow = info;
      const own = savesItself() ? ownLine(info) : null;
      el.toggleAttribute('data-quiet', !!own && !!own.quiet);   // said on the farm's page only
      if (own && own.short) el.dataset.brief = own.short; else delete el.dataset.brief;
      if (own && !own.quiet) {
        sayStatus(el, own.text, own.key ? 'error' : 'waiting', own.title, own.ask || '', !!own.key, own.key);
        return;
      }
      if (backupApplying && info.state === 'saved') info = { ...info, state: 'saving' };
      // A window that only shows the plan says so here whatever was last reported: nothing is saved from it.
      if (elsewhere()) { sayStatus(el, 'Not saving in this window', 'error', elsewhere(), '', false); return; }
      const f = folderInfo(), where = info.backend === 'cloud' ? 'Saved' : info.backend === 'device' ? 'Saved on this device' : 'Not saved';
      let text = info.label || { saving: 'Saving…', pending: 'Saving…', saved: where, error: shared.store && info.detail === shared.store.full ? 'Browser full · not saved · click to retry' : 'Save failed · click to retry', unsaved: 'Not saved in this view', loading: 'Opening plan…', sample: 'Sample plan', held: 'Not saving · stored plan unreadable' }[info.state] || where;
      if (isSample() && info.state === 'saved') text = 'Sample plan';
      let state2 = info.state === 'held' ? 'error' : isSample() && info.state === 'saved' ? 'sample' : info.state, title = info.state === 'held' ? 'The plan stored in this browser could not be opened. It is kept as it is; nothing is saved over it until you choose. Click for the choices.' : info.detail || (info.backend === 'cloud' ? 'Synced to this page’s database' : info.backend === 'device' ? 'Kept in this browser only. Keep the plan in a folder, under Take a copy on the farm’s page, puts a file on the computer too.' : 'Storage is not available here');
      // With a plan folder, the indicator answers for the file as well as for the browser's own copy.
      if (info.state === 'saved' || info.state === 'sample') {
        if (f.needsPermission) { text = 'Folder needs reconnecting · click'; state2 = 'error'; title = `The browser has to be asked again before it writes to “${f.name}”.`; }
        else if (f.conflict) { text = 'Folder holds another plan'; state2 = 'error'; title = 'Saving to the folder is paused. Choose which plan to keep under Take a copy, on the farm’s page.'; }
        else if (f.error) { text = 'Folder save failed · click to retry'; state2 = 'error'; title = f.error; }
        else if (f.connected && f.busy) { text = 'Saving to folder…'; state2 = 'saving'; }
        else if (f.connected && f.savedAt && info.state === 'saved') { text = `Saved · ${f.name} ${clock(f.savedAt)}`; title = `Kept in this browser, and written to the folder “${f.name}” at ${clock(f.savedAt)}.`; }
      }
      // With cloud sync, it answers for the copy off this computer too. The folder's own trouble is said first.
      const c = syncInfo(), folderFine = state2 !== 'error' && state2 !== 'saving';
      let ask = '';
      if ((info.state === 'saved' || info.state === 'sample') && folderFine && c.status !== 'off' && (c.configured || c.status === 'signin')) {
        const filed = f.connected && f.savedAt && info.state === 'saved';
        if (c.status === 'conflict') { text = 'Cloud holds another plan · click'; state2 = 'error'; ask = 'cloud'; title = 'Nothing is sent to the cloud or replaced here until you choose which plan to keep.'; }
        else if (c.status === 'newer') { text = 'Newer plan in the cloud · click'; state2 = 'error'; ask = 'cloud'; title = 'Another device has saved a newer plan. Nothing here has changed since the last sync.'; }
        else if (c.status === 'signin') { text = 'Cloud needs the passphrase · click'; state2 = 'error'; ask = 'cloud'; title = 'The plan is saved in this browser. It is not sent to the cloud until the passphrase is typed again.'; }
        else if (c.status === 'error') { text = 'Cloud sync failed · click'; state2 = 'error'; ask = 'cloud'; title = c.error; }
        else if (c.status === 'sending') { text = 'Sending to the cloud…'; state2 = 'saving'; }
        else if (c.status === 'receiving') { text = 'Opening from the cloud…'; state2 = 'saving'; }
        else if (c.status === 'joining') { text = 'Taking in changes…'; state2 = 'saving'; title = 'Another device has saved. What it saved comes in here when you pause.'; }
        else if (c.status === 'waiting' && info.state === 'saved') { text = filed ? `Saved · ${f.name} · cloud waiting` : 'Saved here · cloud waiting'; title = 'The cloud could not be reached. The plan is saved in this browser and is sent when there is a connection.'; }
        else if (c.status === 'in-step' && info.state === 'saved' && c.savedAt) { text = filed ? `Saved · folder + cloud ${clock(c.savedAt)}` : `Saved · cloud ${clock(c.savedAt)}`; title = `Kept in this browser${filed ? `, written to the folder “${f.name}” at ${clock(f.savedAt)}` : ''}, and sent to the cloud at ${clock(c.savedAt)}.`; }
      }
      sayStatus(el, text, state2, title, ask, state2 === 'error' && !f.conflict && info.state !== 'held');
    }
    /**
     * The header's one control for saving (the status, and ▾ for the menu that Backup was). At rest it says "Saved" and leaves
     * where and when to the menu, which says the whole line first; saving, a sample, and every failure or question it says in
     * full, in its colour, as before. The words are the same either way: the rest of the line is kept, only not shown at rest.
     */
    function sayStatus(el, text, state2, title, ask, act, key) {
      if (ask) el.dataset.ask = ask; else delete el.dataset.ask;
      // only the plain line at rest, "Saved on this device", is said "Saved" (its rest is kept, said in the menu); every other line (the
      // cloud waiting, a folder's or the cloud's time, saving, a failure, a question) is said in the header in its own words, as before
      const rest = state2 === 'saved' && text === 'Saved on this device' ? text.slice(5) : '';
      el.replaceChildren(rest ? 'Saved' : text);
      if (rest) el.append(h('span.save-more', rest));
      if (key) el.append(' ', h('span.np-said-key', key));
      el.dataset.state = state2; el.title = title;
      const said = document.getElementById('saveSaid');
      if (said) said.replaceChildren(...[h('b.save-said-line', { dataset: { state: state2 } }, text), title ? h('small', title) : null,
        ask || act ? h('button.btn.small', { type: 'button', dataset: { saveAct: '1', hook: 'save-act' } }, key || (ask === 'cloud' ? 'Cloud sync…' : /reconnect/i.test(text) ? 'Reconnect the folder' : 'Retry')) : null].filter(Boolean));
    }

    /** The note js/sync.js keeps in this browser, for what is asked before it has started. */
    function syncNote() {
      try { return JSON.parse(root.localStorage.getItem('lrf-next:sync') || '{}') || {}; } catch (_) { return {}; }
    }
    /**
     * Is this device set up for Cloud sync with a cloud that holds a plan, or that has not yet said? Before sync has started, the
     * note it keeps in this browser answers (a service's address and its key are there); once it has, only a cloud it has found
     * empty says no. One found empty stays so while the next look can't reach it: a new farm is started with no signal too, and
     * the first save goes up only if no plan is there by then.
     */
    function cloudMayHoldPlan() {
      if (sync) {
        const c = sync.info(), unheard = c.status === 'waiting' || (c.status === 'error' && c.paused === null);
        return !!c.configured && c.status !== 'empty' && !(unheard && c.checkedAt && !c.cloud);
      }
      const note = syncNote();
      return !!(note.url && note.token);
    }

    /** The orange line's key, on a farm that saves itself: tried again, and where this device can't keep the plan a file of it goes to Downloads. */
    async function saveIt() {
      if (shared.store.failing || shared.store.backend === 'memory') {
        try { await shared.store.saveNow(state.plan); } catch (_) { /* told by failing */ }
        if (!shared.store.failing && shared.store.backend !== 'memory') return;
        if (await exportBackup()) toast('This device can’t keep your last change. The whole plan is in a file in Downloads.');
        return;
      }
      if (!sync) return;
      const now = await sync.run('save');
      if (now && (now.status === 'waiting' || now.status === 'error')) toast(now.error || 'Your account did not answer. It is tried again by itself.');
    }

    function retrySave() {
      if (elsewhere()) {
        refuse(elsewhere());
        return null;
      }
      if (state.unreadable) {
        toast('The plan stored in this browser could not be opened. The choices are at the top of the page.');
        return null;
      }
      if (savesItself()) return saveIt();
      const f = folderInfo();
      if (f.needsPermission) return reconnectFolder();
      if (f.error && f.connected) return saveToFolder();
      return shared.store && shared.store.retry();
    }

    function onFolderChange() {
      if (!Folder) return;
      Folder.on(() => {
        if (statusNow) showStatus(statusNow);
        emit('folder');
      });
    }

    function restoreFolder(tidied) {
      if (!Folder) return;
      Folder.restore().then(f => {
        if (f.connected && !f.conflict && !isSample() && (!f.savedAt || tidied)) saveToFolder();
      }).catch(() => {});
    }

    return {
      loadAttic,
      exportBackup,
      toBase64,
      fromBase64,
      showMapImage,
      bundledImage,
      restoreMapImage,
      guard,
      importBackup,
      openFiles,
      folderInfo,
      saveToFolder,
      folderSoon,
      saveNow,
      chooseFolder,
      reconnectFolder,
      openFolderPlan,
      openMyFolder,
      downloadStored,
      useShown,
      overwriteFolder,
      leaveFolder,
      keepAsks,
      snapshot,
      willKeepRecord,
      startOfDay,
      snapshots,
      restoreSnapshot,
      deleteSnapshot,
      downloadSnapshot,
      bookedTwice,
      useMine,
      joined,
      doneJoined,
      startSync,
      syncInfo,
      roomNote,
      refreshStatus,
      takePhotos,
      showStatus,
      savesItself,
      cloudMayHoldPlan,
      retrySave,
      snapsKept: () => !!Snaps,
      sync: () => sync,
      syncConfigured: () => !!(sync && sync.info().configured),
      linkService: () => (sync && sync.linkService ? sync.linkService() : null),
      touchSync: () => { if (sync) sync.touch(); },
      onStoreSaved: () => { if (sync) sync.saved(); },
      onStoreElsewhere: () => { if (sync) sync.run('window'); },
      onFolderChange,
      restoreFolder
    };
  }

  root.LRFAppSave = { create };
})(window);
