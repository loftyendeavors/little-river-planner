/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · water pages: any leaks, where a leak is, what kind, how the plants held up at midday, and the soil by a meter that
 * disagrees with the others. */
(function (root) {
  'use strict';
  const Walk = root.LRFWalkView;
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const F = root.LRFCore;
  const K = root.LRFWalkLog;
  const J = root.LRFWalkJobs;
  const Q = root.LRFEquipment;
  const FW = root.LRFFarmWeek;
  const Thumbs = root.LRFThumbs;
  const P = root.LRFParts;
  if (!Walk || !App || !UI || !P || !F || !K || !J || !Q || !FW) return;

  const { h } = UI;
  const { ASK, SPOT_ORDER, CROPS, pictureSrc, stamp, cap, low, bed, bedRow, spotOf, paintStrip, glider, leakReason, middayReason } = Walk.kit;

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

    const rows = zones.flatMap(zone => (zone.beds || []).map(bedId => ({
      ...bedRow(ctx, bedId),
      id: zone.id + '|' + bedId,
      zone,
      bedId,
      note: allBeds.indexOf(bedId) !== allBeds.lastIndexOf(bedId) ? zone.name : ''
    })));
    // A bed two valves water stands once a valve, so the choice says which valve leaks.
    const riseRow = rise && rows.find(row => row.bedId === rise.bedId);
    const marks = () => [
      riseRow && { id: riseRow.id, ...(rise.spot ? { parts: [rise.spot] } : { from: 0, to: 1 }), look: 'blue', words: 'Meter' },
      draft.spot && { id: draft.zoneId + '|' + draft.bedId, parts: [draft.spot], ...draft.at, look: 'hot' }
    ].filter(Boolean);
    const list = P.beds(rows, SPOT_ORDER.map(spot => [spot, spotOf(spot)]), ([mark]) => {
      const row = rows.find(x => x.id === mark?.id);
      Object.assign(draft, { zoneId: row?.zone.id || null, bedId: row?.bedId || null, spot: mark?.parts[0] || null, at: mark && { from: mark.from, to: mark.to } });
      show();
    }, marks(), { one: true });
    const page = ctx.page({
      stage: draft.from === 'leaks' ? 1 : 2,
      fill: true,
      see: rows.length ? list : h('p.np-walk-note', 'Set up a water zone with beds in Irrigation first.'),
      ask: ASK.lwhere.ask
    });
    function show() {
      const row = rows.find(x => x.id === draft.zoneId + '|' + draft.bedId);
      const ready = Boolean(row && draft.spot);
      page.say(ready
        ? { word: `${bed(draft.bedId)}, ${low(spotOf(draft.spot))}`, line: [row.name, row.note].filter(Boolean).join(', ') }
        : { word: ASK.lwhere.word, line: riseRow ? ASK.lwhere.rose : ASK.lwhere.line });
      ctx.key(ready ? 'Next' : ASK.where.key, !ready);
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

  /** The root check a limp answer gives: the very row the end of the walk keeps, so it is one job however it was added. */
  function rootJobOf(ctx, q, book) {
    return J.jobsOf(book, ctx.house.id, ctx.day, { beds: ctx.engine.plan.beds }).find(job => job.key === 'roots:' + q.crop) || null;
  }

  const limpBook = (ctx, q) => (ctx.walk?.turgor?.[q.crop]?.answer === 'limp' ? ctx.book : K.turgor(ctx.book, ctx.house.id, ctx.day, { ...q, answer: 'limp', at: stamp() }));

  const rootTaskOf = (ctx, job) => K.tasks(ctx.book).find(t => t.from?.key === job.key && t.text === job.text && t.gardenId === ctx.house.id && (!t.done || t.done === ctx.day)) || null;

  function midShow(ctx) {
    return ctx.house.stop.turgor.map(q => q.crop);
  }

  function midPage(ctx, cropKey) {
    const q = ctx.house.stop.turgor.find(item => item.crop === cropKey);
    if (!q) return ctx.next();

    const saved = ctx.walk?.turgor?.[q.crop];
    let picked = saved?.answer || null;
    const rootJob = rootJobOf(ctx, q, limpBook(ctx, q));
    const rootKey = !rootJob ? null : P.key('Check the roots', () => {
      if (picked !== 'limp' || rootTaskOf(ctx, rootJob)) return;
      ctx.save(() => K.walkTask(limpBook(ctx, q), {
        ...rootJob,
        id: J.jobId(ctx.house.id, ctx.day, rootJob.key, rootJob.text),
        gardenId: ctx.house.id,
        date: ctx.day,
        from: { walk: K.keyOf(ctx.house.id, ctx.day), key: rootJob.key },
        at: stamp()
      }), 'Root check added to To do', () => show());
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
        const task = rootTaskOf(ctx, rootJob);
        rootKey.hidden = picked !== 'limp';
        rootKey.textContent = !task ? 'Check the roots' : task.done ? 'Roots checked' : 'On To do';
        rootKey.disabled = Boolean(task);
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

  /**
   * The one meter to check in this house. Its answer sets it aside, and then the farm week stops asking about it, so the question is read once
   * a walk. A walk opened again later finds its answer in the record, without the two figures.
   */
  function soilAsk(ctx) {
    const { session, house, engine, day } = ctx;
    if (session.soilAsk === undefined) session.soilAsk = FW.walkAsks(engine, house.id, day, FW.weekOpts(engine, day)).soil;
    const kept = Object.values(ctx.walk?.soil || {}).find(row => row.bedId && row.spot);
    // The jobs after a squeeze read the odd meter as the low one: dry soil proves it right, damp soil calls for a reseat. A meter above the others isn't asked about.
    const live = session.soilAsk?.pctFull < session.soilAsk?.others ? session.soilAsk : null;
    return kept && !(live && live.bedId === kept.bedId && live.spot === kept.spot) ? { bedId: kept.bedId, spot: kept.spot } : live;
  }

  function soilShow(ctx) {
    const ask = soilAsk(ctx);
    return ask ? [ask.bedId] : [];
  }

  function soilPage(ctx) {
    const ask = soilAsk(ctx);
    if (!ask) return ctx.next();
    const { codes, words, say } = ASK.soil;
    const at = { bedId: ask.bedId, spot: ask.spot };
    const kept = () => ctx.walk?.soil?.['bed:' + at.bedId + '|' + at.spot]?.feel || null;
    const metersOf = eq => Q.activePlacements(eq).filter(p => p.gardenId === ctx.house.id && p.bedId === at.bedId && p.endAt == null);
    let picked = codes.includes(kept()) ? kept() : null;
    let felt = false;   // a word pressed on this visit

    const reel = h('div.np-walk-reel.np-walk-soil', codes.map((code, i) =>
      h('img', { src: pictureSrc('pictures/walk-soil-' + code + '.webp'), alt: words[i] + ' soil in a hand. ' + say[i] })));
    const turn = place => {
      reel.style.transform = `translateX(${-100 * place}%)`;
    };
    const bar = P.scale(ASK.soil.word, codes.map((code, i) => [code, words[i]]), { chosen: picked, tint: 'soil', choose: code => {
      picked = code;
      felt = true;
      show();
    }, slide: place => {
      reel.setAttribute('data-held', '');
      turn(place);
    } });
    // A bed with meters in two places needs the place as well.
    const alone = new Set(metersOf(ctx.book).map(p => p.spot)).size < 2;
    const page = ctx.page({ see: reel, bar, ask: ASK.soil.ask(low(bed(at.bedId)), alone ? '' : low(spotOf(at.spot))) });
    function show() {
      const i = codes.indexOf(picked);
      bar.set(picked);
      reel.removeAttribute('data-held');
      turn(Math.max(0, i));
      page.say(i < 0 ? { word: ASK.soil.word, line: ask.others == null ? '' : ASK.soil.line(Math.round(ask.pctFull), Math.round(ask.others)) } : { word: words[i], line: say[i] });
      ctx.key(picked ? 'Next' : 'Press a word above', !picked);
    }
    show();

    ctx.onNext(() => {
      if (!picked) return;
      const before = kept();
      // The same word pressed again is a new squeeze with a time of its own: water run since then did not reach this spot.
      if (!felt && before === picked) return ctx.next();
      ctx.save(() => {
        let next = ctx.book;
        const now = stamp();
        // A meter set aside by today's first answer is judged again when dry becomes damp, or damp dry.
        if (before && (before === 'dry') !== (picked === 'dry')) {
          for (const p of metersOf(next)) if (p.spot === at.spot && p.steppedOut?.since === ctx.day) next = Q.reseatProbe(next, p.id, { now }).book;
        }
        const meter = ask.others == null ? undefined : { pctFull: ask.pctFull, dryLine: ask.dryLine };
        return K.soil(next, ctx.house.id, ctx.day, { ...at, feel: picked, meter, at: now });
      }, 'Soil check saved', () => ctx.next());
    });
  }

  Walk.register('leaks', { stage: 1, show: leakShow, render: leaksPage });
  Walk.register('lwhere', { stage: 1, render: leakWherePage });
  Walk.register('lkind', { stage: 1, render: leakKindPage });
  Walk.register('mid', { stage: 1, show: midShow, render: midPage });
  Walk.register('soil', { stage: 1, show: soilShow, render: soilPage });
})(window);
