/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Farm walk · water pages: leaks, where for a leak, leak kind, and midday check (#1180). */
(function (root) {
  'use strict';
  const Walk = root.LRFWalkView;
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const F = root.LRFCore;
  const K = root.LRFWalkLog;
  const Thumbs = root.LRFThumbs;
  if (!Walk || !App || !UI || !F || !K) return;

  const { h } = UI;
  const {
    pictureSrc,
    stamp,
    cap,
    bed,
    bedsLabel,
    tick,
    checkBadge,
    rowBtn,
    leakReason,
    middayReason
  } = Walk.kit;

  const PLACE = { door: 'by the door', middle: 'in the middle', back: 'at the back' };
  const MID = {
    firm: ['Firm all day', 'Held out at 1 pm', 'r23-turgor-firm'],
    flagged: ['Flagged, then back', 'Limp at 1 pm, firm by 7 pm', 'r23-turgor-mid'],
    limp: ['Still limp by evening', 'Not back by 7 pm', 'r23-turgor-limp']
  };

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

    const stage = h('div.w-stage',
      h('img', { src: pictureSrc('pictures/r23-leak-tape.webp'), alt: 'Water spraying from split drip tape' }));
    const capEl = h('p.w-cap',
      h('span', row.name + ', and the header by the door. Look for wet mulch, a spray or a puddle.'));
    const btns = [
      ['none', 'No leak'],
      ['found', 'Found one']
    ].map(([code, label]) => {
      const btn = h('button', {
        type: 'button',
        dataset: { leakAnswer: code },
        'aria-pressed': String(choice === code),
        onclick: () => {
          choice = code;
          ctx.session.leakAnswers[keyId] = code;
          if (code === 'none' && ctx.session.leakDraft?.from === 'leaks') {
            ctx.session.leakDraft = null;
          }
          for (const other of btns) {
            other.setAttribute('aria-pressed', String(other === btn));
          }
          ctx.key('Next', false);
        }
      }, label);
      return btn;
    });
    const ansEl = h('div.w-an.w-n2', ...btns);

    ctx.page({
      stage: 1,
      title: 'Any leaks?',
      note: cap(leakReason(row)),
      body: [stage, capEl, ansEl],
      key: choice ? 'Next' : 'Choose one',
      off: !choice
    });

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

    const rows = [];
    for (const zone of zones) {
      for (const bedId of zone.beds || []) {
        const shared = allBeds.indexOf(bedId) !== allBeds.lastIndexOf(bedId);
        rows.push({
          zone,
          bedId,
          label: bed(bedId),
          sub: bedSubLabel(ctx, zone, bedId, shared)
        });
      }
    }

    const cellBtns = [];
    const grid = h('div.w-grid', { style: { '--n': String(Math.max(1, rows.length)) } },
      h('b'), h('b', 'Door'), h('b', 'Middle'), h('b', 'Back'));

    function pick(zoneId, bedId, spot, targetBtn) {
      draft.zoneId = zoneId;
      draft.bedId = bedId;
      draft.spot = spot;
      for (const other of cellBtns) {
        other.setAttribute('aria-pressed', String(other === targetBtn));
      }
      ctx.key('Next', false);
    }

    for (const item of rows) {
      grid.append(h('span', item.label, item.sub && h('small', item.sub)));
      for (const spot of K.SPOTS) {
        const marked = Boolean(rise && rise.bedId === item.bedId && rise.spot === spot);
        const selected = draft.zoneId === item.zone.id && draft.bedId === item.bedId && draft.spot === spot;
        const aria = [item.label, item.sub, spot, marked && 'meter rose'].filter(Boolean).join(', ');
        const cell = h('button' + (marked ? '.w-dot' : ''), {
          type: 'button',
          dataset: { bed: item.bedId, spot, zone: item.zone.id },
          'aria-pressed': String(selected),
          'aria-label': aria,
          onclick: () => pick(item.zone.id, item.bedId, spot, cell)
        }, tick());
        cellBtns.push(cell);
        grid.append(cell);
      }
    }

    const ready = Boolean(draft.zoneId && draft.bedId && draft.spot);
    ctx.page({
      stage: draft.from === 'leaks' ? 1 : 2,
      title: 'Where is it?',
      note: rise ? 'The dot is the meter that rose.' : 'Leak. Press a spot.',
      body: rows.length
        ? grid
        : h('p.w-note', 'Set up a water zone with beds in Irrigation first.'),
      key: ready ? 'Next' : 'Press a spot',
      off: !ready || !rows.length
    });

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

    const tileBtns = Object.entries(F.LEAK_KINDS).map(([code, value]) => {
      const btn = h('button.w-t', {
        type: 'button',
        dataset: { kind: code },
        'aria-pressed': String(draft.kind === code),
        onclick: () => {
          draft.kind = code;
          for (const other of tileBtns) {
            other.setAttribute('aria-pressed', String(other === btn));
          }
          syncKey();
        }
      },
      h('img', { src: pictureSrc('pictures/r23-leak-' + code + '.webp'), alt: '' }),
      h('b', value.label),
      checkBadge());
      return btn;
    });
    const tilesEl = h('div.w-tiles', ...tileBtns);

    const photoBtn = h('button', {
      type: 'button',
      dataset: { hook: 'walk-photo', photo: '' },
      'aria-pressed': String(Boolean(draft.uri)),
      onclick: () => fileInput.click()
    }, draft.uri ? 'Photo added' : 'Add a photo');

    function syncKey() {
      const ready = Boolean(draft.kind) && !photoBusy && !saving;
      ctx.key(draft.kind ? 'Add to the jobs' : 'Choose one', !ready);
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

    const placeNote = cap(bed(draft.bedId) + ', ' + (PLACE[draft.spot] || draft.spot));
    ctx.page({
      stage: 1,
      title: 'What kind?',
      note: placeNote,
      body: [tilesEl, fileInput],
      extra: photoBtn,
      key: draft.kind ? 'Add to the jobs' : 'Choose one',
      off: !draft.kind
    });

    ctx.onNext(async () => {
      if (saving || photoBusy || !draft.kind) return;
      saving = true;
      const id = App.uid();
      const { bedId, spot, zoneId, kind } = draft;
      const garden = ctx.book.zones?.[zoneId]?.gardenId || ctx.house.id;
      const photoId = draft.uri ? 'walk-' + id : '';
      const controls = [...ctx.dialog.querySelectorAll('.w-pg button:enabled')];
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

    let rootBtn = null;
    function syncRootBtn() {
      if (!rootBtn) return;
      if (picked !== 'limp') {
        rootBtn.style.visibility = 'hidden';
        rootBtn.disabled = true;
        rootBtn.setAttribute('aria-hidden', 'true');
        return;
      }
      rootBtn.style.visibility = '';
      rootBtn.removeAttribute('aria-hidden');
      const missing = rootJobs.filter(job => !existingRootTask(ctx.book, ctx.house.id, ctx.day, job));
      if (missing.length) {
        rootBtn.textContent = 'Add a To do: look at the roots';
        rootBtn.setAttribute('aria-pressed', 'false');
        rootBtn.disabled = false;
      } else {
        const allDone = rootJobs.every(job => existingRootTask(ctx.book, ctx.house.id, ctx.day, job)?.done);
        rootBtn.textContent = allDone ? 'Root check done' : 'Root check on To do';
        rootBtn.setAttribute('aria-pressed', 'true');
        rootBtn.disabled = true;
      }
    }

    if (rootJobs.length) {
      rootBtn = h('button', {
        type: 'button',
        dataset: { hook: 'walk-roots-todo' },
        onclick: () => {
          if (picked !== 'limp') return;
          const missing = rootJobs.filter(job => !existingRootTask(ctx.book, ctx.house.id, ctx.day, job));
          if (!missing.length) return;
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
          }, 'Root check added to To do', () => syncRootBtn());
        }
      }, 'Add a To do: look at the roots');
    }

    const rowBtns = F.TURGOR.map(code => {
      const [title, sub, pic] = MID[code];
      const btn = rowBtn({
        pic: 'pictures/' + pic + '.webp',
        title,
        sub,
        pressed: picked === code,
        attrs: { dataset: { answer: code } },
        onclick: () => {
          picked = code;
          for (const other of rowBtns) {
            other.setAttribute('aria-pressed', String(other === btn));
          }
          syncRootBtn();
          ctx.key('Next', false);
        }
      });
      return btn;
    });

    ctx.page({
      stage: 1,
      crop: q.crop,
      title: 'How do they hold up?',
      note: q.label + ' at midday. ' + cap(middayReason(q)),
      body: h('div.w-rows', ...rowBtns),
      extra: rootBtn,
      key: picked ? 'Next' : 'Choose one',
      off: !picked
    });

    syncRootBtn();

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
