/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · water pages: any leaks, where a leak is, what kind, and how the plants held up at midday. */
(function (root) {
  'use strict';
  const Walk = root.LRFWalkView;
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const F = root.LRFCore;
  const K = root.LRFWalkLog;
  const Thumbs = root.LRFThumbs;
  const P = root.LRFParts;
  if (!Walk || !App || !UI || !P || !F || !K) return;

  const { h } = UI;
  const { ASK, SPOT_ORDER, CROPS, pictureSrc, stamp, cap, low, bed, bedsLabel, spotOf, paintStrip, glider, leakReason, middayReason } = Walk.kit;

  function leakKeyOf(row) {
    return (row?.zoneIds || []).join(',');
  }

  function allClearOn(book, gardenId, day, row) {
    return Boolean(row?.zoneIds?.length) && row.zoneIds.every(id => {
      const gid = book.zones?.[id]?.gardenId || gardenId;
      return Boolean(book.walks?.[K.keyOf(gid, day)]?.leaks?.['none|' + id]);
    });
  }

  function leakItemFor(ctx, arg) {
    if (arg === 'item') return ctx.leakItem || null;
    const idx = Number(arg);
    if (Number.isInteger(idx) && ctx.house.stop.leaks[idx]) return ctx.house.stop.leaks[idx];
    return ctx.leakItem || null;
  }

  function leakShow(ctx) {
    return ctx.house.stop.leaks.map((_, i) => i);
  }

  function leaksPage(ctx, arg) {
    const row = leakItemFor(ctx, arg);
    if (!row) return ctx.next();
    const keyId = leakKeyOf(row);
    const savedNone = allClearOn(ctx.book, ctx.house.id, ctx.day, row);
    let choice = ctx.session.leakAnswers[keyId] || (savedNone ? 'none' : null);

    const bar = P.scale(ASK.leaks.word, [['none', ASK.leaks.words[0]], ['found', ASK.leaks.words[1]]], { chosen: choice, tint: 'leak', choose: code => {
      choice = code;
      ctx.session.leakAnswers[keyId] = code;
      if (code === 'none' && ctx.session.leakDraft?.from === 'leaks') ctx.session.leakDraft = null;
      show();
    } });
    const page = ctx.page({
      stage: 1,
      see: h('img.np-walk-cover', { src: pictureSrc('pictures/walk-leak.webp'), alt: 'Water spraying from a drip line', style: { objectPosition: '62% 30%' } }),
      bar,
      ask: cap(leakReason(row)).replace(/\.$/, ''),
      line: `${row.name}. ${ASK.leaks.line}`
    });
    function show() {
      bar.set(choice);
      page.say({ word: choice ? ASK.leaks.words[choice === 'none' ? 0 : 1] : ASK.leaks.word });
      ctx.key(choice ? 'Next' : 'Press a word above', !choice);
    }
    show();

    ctx.onNext(() => {
      if (!choice) return;
      if (choice === 'found') {
        const prev = ctx.session.leakDraft;
        const keep = prev && prev.from === 'leaks' && prev.leakKey === keyId;
        ctx.session.leakDraft = keep ? prev : {
          from: 'leaks',
          leakArg: arg,
          leakKey: keyId,
          row,
          zoneId: null,
          bedId: null,
          spot: null,
          kind: null,
          uri: null,
          onSaved: ctx.onLeakSaved || null
        };
        ctx.go('lwhere');
        return;
      }
      const finishNone = () => (ctx.standalone ? ctx.list() : ctx.next());
      if (allClearOn(ctx.book, ctx.house.id, ctx.day, row)) {
        return finishNone();
      }
      ctx.save(() => {
        let next = ctx.book;
        const at = stamp();
        for (const zoneId of row.zoneIds) {
          const gid = next.zones?.[zoneId]?.gardenId || ctx.house.id;
          next = K.leak(next, gid, ctx.day, { zoneId, result: 'none', at });
        }
        return next;
      }, 'No leak found', finishNone);
    });
  }

  function bedSubLabel(ctx, zone, bedId, shared) {
    const garden = ctx.engine.gardenOf(ctx.engine.bedOf(bedId));
    if (garden && garden.id !== ctx.house.id) {
      return shared ? garden.name + ' · ' + zone.name : garden.name;
    }
    if (shared) return zone.name;
    const matched = ctx.house.crops
      .filter(c => c.occupants.some(o => o.bedId === bedId))
      .map(c => c.short);
    if (matched.length) return matched.join(', ');
    const occs = F.units(ctx.engine, ctx.house.id, ctx.day).climate.occupants.filter(o => o.bedId === bedId);
    const names = [...new Set(occs.map(o => ctx.engine.crop(o.cropId)?.name).filter(Boolean))];
    if (names.length) return names.join(', ');
    return '';
  }

  function leakWherePage(ctx) {
    const draft = ctx.session.leakDraft || (ctx.session.leakDraft = {
      from: 'new',
      returnTo: 'new',
      row: null,
      zoneId: null,
      bedId: null,
      spot: null,
      kind: null,
      uri: null
    });
    const zoneIds = draft.row?.zoneIds || ctx.house.stop.zones || [];
    const zones = zoneIds.map(id => ctx.book.zones?.[id]).filter(Boolean);
    const rise = draft.row?.signs?.find(sign => sign.kind === 'rise') || null;
    const allBeds = zones.flatMap(z => z.beds || []);

    const eng = ctx.engine;
    const rows = zones.flatMap(zone => (zone.beds || []).map(bedId => {
      const shared = allBeds.indexOf(bedId) !== allBeds.lastIndexOf(bedId);
      const garden = eng.gardenOf(eng.bedOf(bedId));
      const occs = garden ? F.units(eng, garden.id, ctx.day).climate.occupants.filter(o => o.bedId === bedId) : [];
      const first = occs[0] && eng.crop(occs[0].cropId);
      return {
        id: zone.id + '|' + bedId,
        zone,
        bedId,
        bed: String(eng.bedOf(bedId)?.bed || bedId),
        name: bedSubLabel(ctx, zone, bedId, false) || 'Open',
        note: shared ? zone.name : '',
        tile: first ? P.tile({ varietyId: occs[0].varietyId, cropId: first.id, color: eng.cropColor(first), label: first.name }) : null
      };
    }));
    // A bed two valves water stands once a valve, so the choice says which valve leaks.
    const riseRow = rise && rows.find(row => row.bedId === rise.bedId);
    const marks = () => [
      riseRow && { id: riseRow.id, part: rise.spot, look: 'blue', words: 'Meter' },
      draft.spot && { id: draft.zoneId + '|' + draft.bedId, part: draft.spot, look: 'hot', words: 'Leak' }
    ].filter(Boolean);
    const list = P.beds(rows, SPOT_ORDER.map(spot => [spot, spotOf(spot)]), (id, spot) => {
      const row = rows.find(x => x.id === id);
      Object.assign(draft, { zoneId: row.zone.id, bedId: row.bedId, spot });
      show();
    }, marks());
    const page = ctx.page({
      stage: draft.from === 'leaks' ? 1 : 2,
      fill: true,
      see: rows.length ? list : h('p.np-walk-note', 'Set up a water zone with beds in Irrigation first.'),
      ask: ASK.lwhere.ask
    });
    function show() {
      const row = rows.find(x => x.id === draft.zoneId + '|' + draft.bedId);
      const ready = Boolean(row && draft.spot);
      list.mark(marks());
      page.say(ready
        ? { word: `${bed(draft.bedId)}, ${low(spotOf(draft.spot))}`, line: [row.name, row.note].filter(Boolean).join(', ') }
        : { word: ASK.lwhere.word, line: riseRow ? ASK.lwhere.rose : ASK.lwhere.line });
      ctx.key(ready ? 'Next' : 'Press a bed above', !ready);
    }
    show();

    ctx.onNext(() => {
      if (!draft.zoneId || !draft.bedId || !draft.spot) return;
      ctx.go('lkind');
    });
  }

  function leakKindPage(ctx) {
    const draft = ctx.session.leakDraft;
    if (!draft || !draft.zoneId || !draft.bedId || !draft.spot) return ctx.back();

    const fileInput = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
    let photoBusy = false;
    let saving = false;

    const tiles = Object.entries(F.LEAK_KINDS).map(([code, value]) => {
      const tile = P.photo(value.label, pictureSrc('pictures/r23-leak-' + code + '.webp'), () => {
        draft.kind = code;
        for (const other of tiles) other.setAttribute('aria-pressed', String(other === tile));
        syncKey();
      }, { on: draft.kind === code });
      tile.dataset.kind = code;
      return tile;
    });
    const photoBtn = P.key(draft.uri ? 'Photo added' : 'Add a photo', () => fileInput.click(), { look: 'white', big: true, on: Boolean(draft.uri) });
    photoBtn.dataset.hook = 'walk-photo';

    function syncKey() {
      const ready = Boolean(draft.kind) && !photoBusy && !saving;
      ctx.key(draft.kind ? 'Add to the jobs' : 'Press a photo', !ready);
    }

    fileInput.onchange = async () => {
      const file = fileInput.files[0];
      if (!file) return;
      fileInput.value = '';
      photoBusy = true;
      photoBtn.disabled = true;
      syncKey();
      try {
        const uri = await Thumbs.make(file);
        if (!fileInput.isConnected) return;
        draft.uri = uri;
        photoBtn.textContent = 'Photo added';
        photoBtn.setAttribute('aria-pressed', 'true');
        ctx.clearError();
      } catch {
        if (fileInput.isConnected) ctx.fail('That picture could not be read. Take another photo.');
      } finally {
        photoBusy = false;
        if (fileInput.isConnected) {
          photoBtn.disabled = false;
          syncKey();
        }
      }
    };

    ctx.page({
      stage: 1,
      fill: true,
      see: [h('div.np-walk-photos', tiles), fileInput],
      ask: `${bed(draft.bedId)}, ${low(spotOf(draft.spot))}`,
      word: ASK.lkind.word,
      line: ASK.lkind.line,
      left: photoBtn
    });
    syncKey();

    ctx.onNext(async () => {
      if (saving || photoBusy || !draft.kind) return;
      saving = true;
      const id = App.uid();
      const { bedId, spot, zoneId, kind } = draft;
      const garden = ctx.book.zones?.[zoneId]?.gardenId || ctx.house.id;
      const photoId = draft.uri ? 'walk-' + id : '';
      const controls = [...ctx.dialog.querySelectorAll('button:enabled')];
      const found = () => K.leak(ctx.book, garden, ctx.day, {
        id,
        zoneId,
        bedId,
        spot,
        kind,
        photo: photoId,
        result: 'found',
        at: stamp()
      });
      try {
        if (photoId) {
          // Only put a reference in the plan once the planner has kept the
          // picture. Don't finish a save on a different walk or after Back.
          for (const b of controls) b.disabled = true;
          const stored = await App.keepThumb(photoId, draft.uri);
          if (!fileInput.isConnected) return;
          if (!stored) {
            ctx.fail('Could not keep the picture on this phone. Try saving it again.');
            return;
          }
        }
        ctx.save(found, 'Leak added to To do', nextBook => {
          const savedRow = nextBook.walks?.[K.keyOf(garden, ctx.day)]?.leaks?.[id];
          const onSaved = draft.onSaved;
          const from = draft.from;
          const leakArg = draft.leakArg;
          const returnTo = draft.returnTo;
          ctx.session.leakDraft = null;
          if (onSaved && savedRow) return onSaved(savedRow);
          if (from === 'leaks') return ctx.advanceFrom('leaks:' + leakArg);
          ctx.returnTo(returnTo || 'new');
        });
      } catch (ex) {
        ctx.fail(ex.message);
      } finally {
        saving = false;
        for (const b of controls) {
          if (b.isConnected) b.disabled = false;
        }
        if (fileInput.isConnected) syncKey();
      }
    });
  }

  function rootJobsFor(ctx, q) {
    const out = [];
    const seen = new Set();
    const meters = q.meters?.length ? q.meters : q.meter ? [q.meter] : [];
    for (const meter of meters) {
      const res = F.turgorReading('limp', { crop: q.crop, hot: q.hot, meter });
      if (!res.roots || !meter.bedId || seen.has(meter.bedId)) continue;
      seen.add(meter.bedId);
      out.push({
        bedId: meter.bedId,
        text: 'Pull one limp plant at the end of ' + bedsLabel(ctx.engine, ctx.house.id, [meter.bedId]) + ' and look at the roots.'
      });
    }
    return out;
  }

  function existingRootTask(bookNow, gardenId, day, job) {
    return K.tasks(bookNow).find(t =>
      t.gardenId === gardenId && (!t.done || t.done === day) && t.bedId === job.bedId && t.text === job.text
    ) || null;
  }

  function midShow(ctx) {
    return ctx.house.stop.turgor.map(q => q.crop);
  }

  function midPage(ctx, cropKey) {
    const q = ctx.house.stop.turgor.find(item => item.crop === cropKey);
    if (!q) return ctx.next();

    const saved = ctx.walk?.turgor?.[q.crop];
    let picked = saved?.answer || null;
    const rootJobs = rootJobsFor(ctx, q);

    const rootKey = !rootJobs.length ? null : P.key('Check the roots', () => {
      const missing = rootJobs.filter(job => !existingRootTask(ctx.book, ctx.house.id, ctx.day, job));
      if (picked !== 'limp' || !missing.length) return;
      ctx.save(() => {
        let next = ctx.book;
        const at = stamp();
        if (ctx.walk?.turgor?.[q.crop]?.answer !== 'limp') {
          next = K.turgor(next, ctx.house.id, ctx.day, { ...q, answer: 'limp', at });
        }
        for (const job of missing) {
          next = K.task(next, {
            id: App.uid(),
            text: job.text,
            bedId: job.bedId,
            gardenId: ctx.house.id,
            date: ctx.day,
            at
          });
        }
        return next;
      }, 'Root check added to To do', () => show());
    }, { look: 'white', big: true });
    if (rootKey) rootKey.dataset.hook = 'walk-roots-todo';

    // The plant at 1 pm fills the page; the small one is the same plant at 7 pm.
    const codes = ASK.mid.codes;
    const noon = h('canvas.np-walk-plant', { role: 'img', 'aria-label': 'The plant at 1 pm' });
    const dusk = h('canvas', { role: 'img', 'aria-label': 'The plant at 7 pm' });
    const evening = h('div.np-walk-evening', h('div', h('img.np-walk-cover', { src: pictureSrc('pictures/walk-dusk.webp'), alt: '' }), dusk), h('span', '7 pm'));
    const hour = h('span.np-walk-tag', '1 pm');
    let box = null;
    const plant = glider(Math.max(0, codes.indexOf(picked)), at => {
      if (!box || !noon.isConnected) return;
      paintStrip(noon, 'midday', at, box.side);
      paintStrip(dusk, 'midday', at <= 1 ? 0 : (at - 1) * 2, 144);
    });
    const bar = P.scale(ASK.mid.word, codes.map((code, i) => [code, ASK.mid.words[i]]), { chosen: picked, tint: 'heat', choose: code => {
      picked = code;
      show();
      plant.to(codes.indexOf(code));
    }, slide: at => plant.set(at) });
    const page = ctx.page({
      stage: 1,
      crop: q.crop,
      see: [h('img.np-walk-cover', { src: pictureSrc('pictures/walk-room.webp'), alt: '' }), noon, hour, evening],
      bar,
      left: rootKey,
      ask: ASK.mid.ask(CROPS[q.crop]?.many || q.label.toLowerCase())
    });
    function show() {
      bar.set(picked);
      const i = codes.indexOf(picked);
      page.say(i < 0 ? { word: ASK.mid.word, line: cap(middayReason(q)) } : { word: ASK.mid.words[i], line: ASK.mid.say[i] });
      if (rootKey) {
        const open = rootJobs.some(job => !existingRootTask(ctx.book, ctx.house.id, ctx.day, job));
        const allDone = rootJobs.every(job => existingRootTask(ctx.book, ctx.house.id, ctx.day, job)?.done);
        rootKey.hidden = picked !== 'limp';
        rootKey.textContent = open ? 'Check the roots' : allDone ? 'Roots checked' : 'On To do';
        rootKey.disabled = !open;
      }
      ctx.key(picked ? 'Next' : 'Press a word above', !picked);
    }
    show();
    page.fit(() => {
      box = Walk.kit.plantBox(page.room());
      Object.assign(noon.style, { width: box.side + 'px', height: box.side + 'px', left: box.left + 'px', top: box.top + 'px' });
      const { foot, phone } = page.room();
      for (const el of [hour, evening]) el.style.bottom = phone ? page.see.clientHeight - foot + 24 + 'px' : '24px';
      plant.set(Math.max(0, codes.indexOf(picked)));
    });
    ctx.onCleanup(() => plant.stop());

    ctx.onNext(() => {
      if (!picked) return;
      if (ctx.walk?.turgor?.[q.crop]?.answer === picked) {
        return ctx.next();
      }
      ctx.save(() => K.turgor(ctx.book, ctx.house.id, ctx.day, {
        ...q,
        answer: picked,
        at: stamp()
      }), 'Midday check saved', () => ctx.next());
    });
  }

  Walk.register('leaks', { stage: 1, show: leakShow, render: leaksPage });
  Walk.register('lwhere', { stage: 1, render: leakWherePage });
  Walk.register('lkind', { stage: 1, render: leakKindPage });
  Walk.register('mid', { stage: 1, show: midShow, render: midPage });
})(window);
