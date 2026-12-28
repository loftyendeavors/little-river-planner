/* A drawing for issue #482, not part of the planner. It is laid over the running planner (shots.cjs) and draws what a helper's phone shows, and what comes
 * back to the grower. Nothing here is saved. Every key it adds is pressed as it would be in the planner; every page under it is the planner's own.
 *   LRFCrew.as('Maya')   the phone of one of the crew
 *   LRFCrew.as(null)     the grower's own
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, P = root.LRFParts, { h, num } = root.LRFUI;
  const OWNER = 'Joshua';
  const crew = [
    { name: 'Maya', walks: true, seen: 'Today, 9:22' },
    { name: 'Sam', walks: false, seen: 'Today, 9:05' },
  ];
  let me = null;
  const S = { did: new Map(), cant: new Map(), added: [], notes: new Map(), picked: new Map(), walked: null, open: null, waits: false };
  const redraw = () => root.LRFSowView.render();
  const person = name => crew.find(p => p.name === name);
  const may = p => (p.walks ? 'Jobs and the walk' : 'Jobs');
  const face = name => h('span.np-crew-face', { 'aria-hidden': 'true' }, name[0]);
  const bareName = el => el.querySelector('.np-do-name b').textContent;

  // ── a card that comes up from the foot, as a job's does ──
  function up(label, ...inside) {
    const veil = h('div.np-veil.np-crew-veil', { onclick: e => e.target === veil && shut() }, h('section.np-card.np-job-card', { role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, inside));
    return veil;
  }
  const shut = () => {
    S.open = null;
    redraw();
  };
  const cardHead = (sign, title, note, close = shut) => h('header', sign, h('p', h('b', title), note ? h('small', note) : null), P.key('', close, { icon: 'close', label: 'Close' }));

  // ── "Can't do it" ──
  const WHY = [['bed', 'The bed isn’t ready'], ['short', 'Something ran out'], ['time', 'No time today'], ['other', 'Something else']];
  const low = x => x[0].toLowerCase() + x.slice(1);
  /** What was said: the words typed, else the reason pressed. */
  const toldOf = cant => low(cant.more || cant.why);
  function cantCard(job) {
    let why = S.why || null;
    const words = h('input.np-input', { type: 'text', maxLength: 200, placeholder: 'Say more, if it helps', 'aria-label': 'Say more, if it helps', value: S.more || '', oninput: () => (S.more = words.value) });
    const go = P.key(`Tell ${OWNER}`, () => {
      S.cant.set(job.key, { name: job.name, why: WHY.find(w => w[0] === why)[1], more: words.value.trim(), who: me, at: '9:40' });
      S.why = S.more = null;
      root.LRFSowView.desk.shutJob?.();
      shut();
    }, { look: 'go', big: true, shut: !why });
    const rows = h('div.np-crew-why', { role: 'radiogroup', 'aria-label': 'What stands in the way' }, WHY.map(([id, said]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(id === why), onclick: e => {
      why = S.why = id;
      for (const b of rows.children) b.setAttribute('aria-checked', String(b === e.currentTarget));
      go.disabled = false;
    } }, h('i', P.icon('tick')), said)));
    return up(`Can’t do it: ${job.name}`, cardHead(job.tile, job.name, 'What’s in the way?', () => {
      S.why = S.more = null;
      shut();
    }), rows, words, go);
  }

  // ── "Add a job" ──
  function addCard() {
    const what = h('input.np-input', { type: 'text', maxLength: 120, placeholder: 'Fix the door on House B', 'aria-label': 'What needs doing', value: S.what || '', oninput: () => {
      S.what = what.value;
      go.disabled = !what.value.trim();
    } });
    const where = h('select.np-input', { 'aria-label': 'Where' }, h('option', { value: '' }, 'Anywhere'), App.state.plan.gardens.map(g => h('option', { value: g.name, selected: g.name === S.where }, g.name)));
    where.addEventListener('change', () => (S.where = where.value));
    const go = P.key('Add it', () => {
      S.added.push({ text: what.value.trim(), where: where.value, who: me || OWNER });
      S.what = S.where = '';
      shut();
    }, { look: 'go', big: true, shut: !S.what });
    return up('Add a job', cardHead(h('span.np-tile.np-sign', P.icon('pen')), 'Add a job', 'Everyone sees it on today’s list'), h('label.np-crew-field', h('b', 'What needs doing?'), what), h('label.np-crew-field', h('b', 'Where?'), where), go);
  }

  // ── the walk, on Today ──
  /** On the day the houses are walked it stands over the jobs and is the one thing to do; on other days it is under them. */
  const walkCard = first => h('section.np-card.np-crew-walk', { 'aria-label': 'Walk the houses' }, h('p', h('b', 'Walk the houses'), h('small', '3 houses, last walked Jun 21')), P.key('Walk', () => root.LRFWalkView.open(), { look: first ? 'go' : null }));
  /** The grower's own: what the crew has left for the grower to answer, over the day's jobs. It is gone when nothing waits. */
  function newsCard() {
    const rows = [...S.cant.entries()].map(([key, x]) => [x.who, `${x.who} can’t ${low(x.name)}`, x.more || x.why, () => document.querySelector(`.np-do[data-line="${CSS.escape(key)}"] .np-do-open`)?.click()]);
    if (S.waits) rows.push([S.walked.who, `${S.walked.who} walked House A`, 'The move waits for you', () => S.see?.()]);
    return rows.length ? h('section.np-card.np-crew-news', { 'aria-label': 'From the crew' }, rows.map(([who, title, note, run]) => h('div.np-crew-walk', face(who), h('p', h('b', title), h('small', note)), P.key('See it', run, { look: 'pale' })))) : null;
  }

  // ── Today ──
  const jobOf = key => root.LRFSowView.tasks().find(t => t.key === key);
  /** What a job is and where: its crop and its bed. A tray sown for a customer's order says only that it goes out alive: whose it is stays with the grower. */
  function whereOf(t) {
    const place = root.LRFSowView.desk.place(t), crop = root.LRFTrays.short(t.line.crop.name);
    return t.id === 'live' ? 'Live trays' : [t.line.variety ? crop : '', place].filter(Boolean).join(', ');
  }
  function rowsOf(host) {
    const held = [];
    for (const row of host.querySelectorAll('.np-do[data-line]')) {
      const key = row.dataset.line, name = row.querySelector('.np-do-name'), sub = name?.querySelector('small'), done = !!row.querySelector('.np-did'), cant = S.cant.get(key), t = jobOf(key);
      if (!sub) continue;
      if (done) {
        const did = S.did.get(bareName(row));
        if (did) sub.textContent = `${did.who === me ? 'You' : did.who}, ${did.at}`;
        // what another person did is theirs, or the grower's, to take back
        if (me && did?.who !== me) row.querySelector('[data-hook="tasks-undo"]')?.remove();
        continue;
      }
      const note = S.notes.get(bareName(row));
      if (me && t) {
        const free = /^Bed not free until (.+)$/.exec(sub.textContent);
        sub.textContent = whereOf(t);
        delete sub.dataset.look;
        sub.classList.remove('np-hot');
        if (free) {
          name.append(h('small', `Bed free ${free[1]}`));
          held.push(row);
        }
        if (free || t.due > App.today()) row.querySelector('.np-ring').replaceWith(h('span.np-crew-noring'));   // another day's jobs are to look at
      }
      if (note) name.append(h('small.np-crew-note', `“${note}”`));
      if (cant && me) sub.textContent = `${cant.who === me ? 'You' : cant.who} told ${OWNER}: ${toldOf(cant)}`;   // the grower's own page says it once, over the list
    }
    return held;
  }
  /** Jobs that wait for their bed stand under the ones to do, and are not counted with them. */
  function holdRows(host, held) {
    const list = host.querySelector('.np-do-list'), fold = list?.querySelector('.np-do-fold');
    if (!held.length || !list) return;
    const all = [h('p.np-do-rest', 'On hold'), ...held];
    if (fold) fold.before(...all);
    else list.append(...all);
    const note = host.querySelector('.np-top h1 small'), left = /^(\d+)/.exec(note.textContent);
    if (left) note.textContent = `${left[1] - held.length} left, ${held.length} on hold`;
    const plants = held.reduce((n, row) => n + Number(row.querySelector('.np-do-n b').textContent.replace(/,/g, '')), 0), sum = [...host.querySelectorAll('.np-sums button')].find(x => /plant out/.test(x.textContent))?.querySelector('b');
    if (sum) sum.textContent = num(Number(sum.textContent.replace(/,/g, '')) - plants);
  }
  function addedRows(host) {
    const list = host.querySelector('.np-do-list'), fold = list?.querySelector('.np-do-fold');
    for (const job of S.added) {
      const row = h('div.np-do', h('button.np-ring', { type: 'button', role: 'checkbox', 'aria-checked': 'false', 'aria-label': job.text }, h('i', P.icon('tick'))),
        h('span.np-do-open', h('span.np-tile.np-sign', P.icon('pen')), h('span.np-do-name', h('b', job.text), h('small', [job.where, `added by ${job.who === me ? 'you' : job.who}`].filter(Boolean).join(', '))), h('span.np-do-n')));
      if (fold) fold.before(row);
      else list?.append(row);
    }
  }
  function jobCard(host) {
    const card = host.querySelector('.np-veil > .np-job-card[data-line]');
    if (!card) return;
    const key = card.dataset.line, title = card.querySelector('header b').textContent, held = /Bed not free/.test(card.textContent), t = jobOf(key), go = card.querySelector('[data-hook="tasks-card-done"]'), cant = S.cant.get(key), note = S.notes.get(title);
    if (note) go.before(h('p.np-crew-note', `“${note}”`));
    if (!me) {
      if (cant) go.before(h('p.np-crew-told', face(cant.who), h('span', h('b', `${cant.who} can’t do it`), h('small', `${cant.more || cant.why}, ${cant.at}`))));
      return;
    }
    if (t?.id === 'live') card.querySelector('header small').textContent = 'Live trays';
    // what changes the plan is the grower's: other days, leaving a job out, another variety, the seed order
    for (const el of card.querySelectorAll('.np-off, .np-off-bed, [data-hook="tasks-skip"], .np-two')) el.remove();
    for (const x of card.querySelectorAll('p')) if (/^No seed is entered/.test(x.textContent)) x.remove();   // the seed shelf is the grower's to keep
    for (const x of card.querySelectorAll('.np-facts > div')) if (/Can wait/.test(x.textContent)) x.remove();
    card.querySelector('.np-card-more')?.remove();   // the seed used and the grower's own notes
    for (const p of card.querySelectorAll('p[data-look]')) delete p.dataset.look;
    if (held || t?.due > App.today()) {
      go.remove();
      for (const p of card.querySelectorAll('p')) if (/^Bed not free/.test(p.textContent)) p.textContent = `On hold. ${p.textContent}.`;
      return;
    }
    const tile = card.querySelector('header .np-tile').cloneNode(true);
    go.after(P.key(cant ? `You told ${OWNER}` : 'Can’t do it', () => {
      S.open = { kind: 'cant', key, name: title, tile };
      redraw();
    }, { big: true, shut: !!cant }));
  }
  function today(host) {
    const page = host.querySelector('.np-today[data-phone="true"], .np-today[data-phone]');
    if (!page || !document.body.classList.contains('phone')) return;
    const held = rowsOf(host);
    addedRows(host);
    holdRows(host, held);
    jobCard(host);
    const work = page.querySelector('.np-work');
    if (!me) {
      const news = newsCard();
      if (news) work?.before(news);
      return;
    }
    const head = page.querySelector('.np-top');
    head.lastElementChild.remove();   // Scout
    head.append(P.key('Add job', () => {
      S.open = { kind: 'add' };
      redraw();
    }, { look: 'white', label: 'Add a job', hook: 'crew-add' }));
    if (person(me).walks) S.walkDay ? work.before(walkCard(true)) : page.querySelector('.np-under').after(walkCard());
    page.querySelector('.np-under [data-act="more"]')?.remove();
    for (const el of page.querySelectorAll('.np-farm-col .np-guest, .np-rest-lines')) el.remove();
    for (const el of page.querySelectorAll('.np-farm-col .np-card, .np-farm-col > *')) if (/Water and feed/.test(el.textContent.slice(0, 40))) el.remove();
    if (S.open) page.append(S.open.kind === 'add' ? addCard() : cantCard(S.open));
  }

  // ── the other pages ──
  function harvest() {
    const page = document.getElementById('pickView');
    const top = page?.querySelector('.np-top');
    if (!top || page.hidden || top.dataset.crew) return;
    top.dataset.crew = '1';
    if (me) crewHarvest(page, top);
    for (const row of page.querySelectorAll('.np-hv-row1')) {
      const did = S.picked.get(row.querySelector('b').textContent);
      if (did && row.querySelector('.np-hv-pin[data-state="done"]')) row.querySelector('.np-hv-where, small').replaceWith(h('small', `${did.who === me ? 'You' : did.who}, ${did.at}`));
    }
  }
  function crewHarvest(page, top) {
    page.querySelector('.np-sides')?.remove();
    top.querySelector('[data-hook="pick-more-menu"]')?.remove();
    if (top.lastElementChild.matches('button')) top.lastElementChild.remove();   // Scout
    const left = page.querySelectorAll('.np-hv-row1').length, note = top.querySelector('small');
    if (left && !top.querySelector('[aria-label="Back"]')) note.textContent = `${note.textContent}, ${left} to pick`;
  }
  /** The Map, to look at: what stands where, and what is to do there. Moving, planting and the open beds are the grower's. */
  function map() {
    if (!me) return;
    const view = document.querySelector('.np-map');
    if (!view || view.hidden) return;
    for (const k of view.querySelectorAll('.np-keys > [aria-label="Find"], .np-keys > .np-crest, .np-keys > .np-map-ask, .np-map-three, .np-map-where ~ .np-key, .np-way ~ .np-key')) k.remove();
  }

  // ── the grower's own: the crew on Your farm ──
  const row = p => h('button.np-farm-row.np-crew-row', { type: 'button', onclick: () => personSheet(p) }, face(p.name), h('span', h('b', p.name), h('small', may(p))), h('small', p.seen || 'Link not opened yet'), P.icon('right'));
  function farmCard() {
    return h('section.np-card.np-farm-card.np-crew-card', { 'aria-label': 'Crew' }, h('header', h('h2', 'Crew'), h('small', 'Each on their own phone')),
      h('div', h('div.np-farm-row.np-crew-row', face(OWNER), h('span', h('b', OWNER), h('small', 'You say yes to each week')), h('small', 'You')), crew.map(row),
        h('button.np-farm-row.np-crew-row', { type: 'button', onclick: () => personSheet(null) }, h('span.np-crew-face', { 'data-add': true }, P.icon('plus')), h('b', 'Add someone'), P.icon('right'))));
  }
  function show(box) {
    box.classList.add('np-crew-sheet');
    box.addEventListener('close', () => box.remove(), { once: true });
    document.body.append(box);
    box.showModal();
    document.activeElement?.blur();
  }
  function personSheet(p) {
    let walks = p ? p.walks : !!S.newWalks;
    const name = h('input.np-input', { type: 'text', maxLength: 40, value: p ? p.name : S.newName || '', placeholder: 'First name', 'aria-label': 'Name' });
    const sees = h('p.np-crew-sees');
    const say = () => {
      sees.replaceChildren(h('span', walks ? 'Sees today’s jobs, what to pick and the Map. Walks the houses, and the week’s move waits for you.' : 'Sees today’s jobs, what to pick and the Map.'), h('span', 'Never sees prices, revenue, orders or your own notes. Never moves a job, a crop or a house’s climate.'));
    };
    const seg = h('div');
    const draw = () => {
      seg.replaceChildren(P.segment('What they can do', [[false, 'Jobs'], [true, 'Jobs and the walk']], walks, v => {
        walks = v;
        draw();
      }));
      say();
    };
    draw();
    const box = P.sheet(p ? p.name : 'Add someone', { note: p ? h('small', p.seen ? `Last on ${p.seen.toLowerCase()}` : 'The link is not opened yet') : null, close: () => box.close() },
      p ? null : h('label.np-crew-field', h('b', 'Name'), name), h('div.np-crew-field', p ? null : h('b', 'What they can do'), seg), sees,
      p ? h('div.np-two', P.key('Send a new link', () => sent(p, box)), P.key(`Take ${p.name} off`, () => box.close(), { look: 'warn' }))
        : P.key(document.body.classList.contains('phone') ? 'Text the link' : 'Copy the link', () => sent({ name: name.value || 'Maya', walks }, box), { look: 'go', big: true }),
      p ? h('p.np-crew-small', `${p.name}’s phone is shut out at once. What ${p.name} did stays.`) : h('p.np-crew-small', `Send it only to ${name.value || 'them'}. It works until you take them off.`));
    show(box);
    return box;
  }
  const sent = (p, box) => box.close();
  function farm() {
    const page = document.getElementById('farmView');
    page.querySelector('.np-crew-card')?.remove();
    page.querySelector('.np-crew-col')?.replaceWith(...page.querySelector('.np-crew-col').children);
    if (me || page.hidden) return;
    page.querySelector('#syncBtn small').textContent = 'On';   // a crew needs it
    const parts = page.querySelector('[data-hook="farm-parts"]');
    if (document.body.classList.contains('phone')) parts.after(farmCard());
    else {
      const col = h('div.np-crew-col');
      parts.before(col);
      col.append(parts, farmCard());
    }
  }

  // ── the first time a link is opened ──
  function welcome(name) {
    const p = person(name) || { name, walks: false };
    const el = h('div.np.np-crew-hello', { role: 'dialog', 'aria-label': 'Welcome' }, h('img', { src: root.LRF_BUNDLED?.pictures?.['pictures/walk-house-tomato.webp'] || 'pictures/walk-house-tomato.webp', alt: '' }),
      h('section', h('p', 'Example Farm'), h('h1', `Hello, ${p.name}`), h('p', p.walks ? `${OWNER} added you. Here you’ll find each day’s jobs, what to pick, and the walk through the houses.` : `${OWNER} added you. Here you’ll find each day’s jobs and what to pick.`),
        P.key('Start', () => el.remove(), { look: 'go', big: true })));
    document.body.append(el);
  }

  // ── over the planner's own pages ──
  const draw = root.LRFToday.draw;
  root.LRFToday.draw = host => {
    draw(host);
    today(host);
  };
  /** The walk is the planner's own, page for page. What the grower says yes to is not asked here: did last week's move work, this week's move, the other ways. */
  function walkFor(name) {
    if (!name && !S.review) return;
    for (const page of ['worked', 'move']) root.LRFWalkView.register(page, { stage: 4, show: () => false, render: ctx => ctx.next() });
  }
  function walk() {
    const w = document.querySelector('[data-hook="walk"]');
    if (!me && S.review && w?.querySelector('.np-walk-page[data-page^="end"]')) {   // the grower sees what was found before saying yes to the move
      const words = w.querySelector('.np-walk-words'), said = `${S.walked.who} walked it at ${S.walked.at}`;
      if (words.firstElementChild.textContent !== said) {
        words.firstElementChild.textContent = said;
        words.querySelector('h1').textContent = 'House A';
        words.querySelector('h1 + p').textContent = 'The move waits for you.';
        w.querySelector('[data-hook="walk-next"]').textContent = 'See the move';
        w.querySelector('.np-walk-plate p span').textContent = 'Walked';
      }
    }
    if (!me || !w) return;
    for (const k of w.querySelectorAll('.np-walk-crest')) k.remove();
    const part = w.querySelector('.np-walk-plate p span'), page = w.querySelector('.np-walk-page');
    if (part?.textContent === 'The move') part.textContent = 'Jobs';
    if (/^end/.test(page?.dataset.page || '')) {
      for (const x of w.querySelectorAll('.np-walk-sum h2')) if (/Nothing to ask again/.test(x.textContent)) x.remove();
      const line = page.querySelector('.np-walk-words h1 + p'), said = `${OWNER} has it, and picks the week’s move.`;
      if (line.textContent !== said) line.textContent = said;
    }
  }
  let busy = false;
  new MutationObserver(() => {
    if (busy) return;
    busy = true;
    harvest();
    walk();
    map();
    for (const k of me ? document.querySelectorAll('#toast button') : []) if (/Review/.test(k.textContent)) k.remove();   // the seed shelf is the grower's
    queueMicrotask(() => (busy = false));
  }).observe(document.body, { childList: true, subtree: true });
  App.on('view', farm);

  root.LRFCrew = { state: S, crew, welcome, personSheet, farm,
    as(name) {
      me = name;
      document.body.classList.toggle('crew', !!name);
      walkFor(name);
      farm();
      redraw();
      harvest();
    },
    num };
})(window);
